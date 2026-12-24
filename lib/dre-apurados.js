'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-apurados.js — O QUE A CONTABILIDADE APUROU DE CADA IMPOSTO, POR EMPRESA (24/12/2026 — P4 de docs/NORTE-DRE-PRESUMIDO.md)

   Enquanto o sistema não lê as notas, é por aqui que o mês do Lucro Presumido fecha: alguém informa o ICMS, o DIFAL… que a contabilidade
   apurou, e o DRE usa no lugar do "sem dado" (ou do estimado, no IRPJ e na CSLL). Também depois das notas: o apurado manda.

   DOIS NÚMEROS, QUE NÃO SÃO O MESMO: `debito` = o imposto sobre as vendas do período, é ele que sai da margem; `recolher` = o que sobrou pra
   pagar depois dos créditos e das retenções (null: não informado, e a conta de lib/dre-conta-imposto o calcula). O pedido do dono: "Não usar automaticamente o valor líquido da guia como
   dedução das vendas". Nada aqui é pagamento: a guia paga é um lançamento e só dá baixa.

   COMPETÊNCIA: 'AAAA-MM' nos mensais; 'AAAA-T1'…'T4' no IRPJ e na CSLL (a apuração é do trimestre). Só de período que já acabou: o número de
   meio mês pareceria o do mês. Zero é zero dito por alguém. Só em mês do Lucro Presumido, e só de tributo que se aplica nele.
   Cada mudança é uma linha a mais (quem, quando, o que ficou), nunca por cima da outra; vale a última. `debito: null` apaga: volta ao estimado.

   ler(arquivo) → { ok, estado: { revisao, mudancas } } | { ok:false, erro }
   de(estado, competencia) → { id: { debito, recolher, obs, por, em } }          competenciaDe(tributo, mes) → 'AAAA-MM' | 'AAAA-Tn'
   gravar(arquivo, config, tributosDe, { revisao, tributo, competencia, debito, recolher?, obs? }, quem, agora) → { ok, mudanca } | { ok:false, status, erro }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const { regimeDoMes } = require('./dre-config');
const { cadastro } = require('./dre-tributos');

const DO_LUCRO = ['irpj', 'csll'];
const IDS = new Map(cadastro().filter((t) => t.grupo === 'venda' || DO_LUCRO.includes(t.id)).map((t) => [t.id, t.nome]));
const MAX_CENTAVOS = 1e11;
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-apurados.json');
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const valor = (v) => Number.isSafeInteger(v) && v >= 0 && v <= MAX_CENTAVOS;
const mesDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 7);   /* o mês em São Paulo */
const competenciaDe = (tributo, mes) => (DO_LUCRO.includes(tributo) ? mes.slice(0, 5) + 'T' + Math.ceil(+mes.slice(5) / 3) : mes);
/* os meses de uma competência, ou null se ela não é do tipo do tributo */
function mesesDe(tributo, c) {
  if (typeof c !== 'string') return null;
  if (!DO_LUCRO.includes(tributo)) return /^20\d\d-(0[1-9]|1[0-2])$/.test(c) ? [c] : null;
  const m = /^(20\d\d)-T([1-4])$/.exec(c);
  return m ? [2, 1, 0].map((k) => m[1] + '-' + String(m[2] * 3 - k).padStart(2, '0')) : null;
}
const nomeDa = (c) => (c[5] === 'T' ? c[6] + 'º trimestre de ' + c.slice(0, 4) : c.slice(5) + '/' + c.slice(0, 4));

function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, estado: { revisao: 0, mudancas: [] } };
    return { ok: false, erro: 'não consegui ler os impostos apurados (' + ((e && e.code) || 'erro de disco') + ')' };
  }
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  const boa = (x) => ehObj(x) && IDS.has(x.tributo) && !!mesesDe(x.tributo, x.competencia) && (x.debito === null || valor(x.debito)) && (x.recolher === null || valor(x.recolher)) &&
    typeof x.obs === 'string' && typeof x.por === 'string' && typeof x.em === 'string';
  if (!ehObj(d) || !Array.isArray(d.mudancas) || d.revisao !== d.mudancas.length || !d.mudancas.every(boa)) return { ok: false, erro: 'o arquivo dos impostos apurados está estragado' };
  return { ok: true, estado: { revisao: d.revisao, mudancas: d.mudancas } };
}
function de(estado, competencia) {
  const r = {};
  for (const x of estado.mudancas) if (x.competencia === competencia) { if (x.debito === null) delete r[x.tributo]; else r[x.tributo] = { debito: x.debito, recolher: x.recolher, obs: x.obs, por: x.por, em: x.em }; }
  return r;
}

function gravar(arq, config, tributosDe, pedido, quem, agora) {
  const nao = (erro, status) => ({ ok: false, status: status || 400, erro });
  const lido = ler(arq);
  if (!lido.ok) return nao(lido.erro + ' — nada foi mudado', 500);
  const e = lido.estado, q = ehObj(pedido) ? pedido : {}, ms = agora == null ? Date.now() : agora;
  if (!Number.isSafeInteger(q.revisao)) return nao('falta a revisão — recarregue a tela');
  if (q.revisao !== e.revisao) return nao('outra pessoa informou um imposto enquanto a tela estava aberta — recarregue', 409);
  if (e.mudancas.length >= 5000) return nao('chegou ao limite de mudanças', 500);
  if (!IDS.has(q.tributo)) return nao('imposto desconhecido — recarregue a tela');
  const nome = IDS.get(q.tributo), meses = mesesDe(q.tributo, q.competencia);
  if (!meses) return nao(DO_LUCRO.includes(q.tributo) ? nome + ' é por trimestre' : 'de que mês?');
  const outro = meses.find((m) => { const g = regimeDoMes(config, m); return !g.ok || g.regime !== 'presumido'; });
  if (outro) return nao('em ' + nomeDa(outro) + ' o regime não é o Lucro Presumido');
  if (meses[meses.length - 1] >= mesDe(ms)) return nao('o ' + (meses.length > 1 ? 'trimestre' : 'mês') + ' ainda não acabou: o apurado é do período inteiro');
  const jaTem = de(e, q.competencia)[q.tributo], apaga = q.debito === null;
  if (apaga && !jaTem) return nao('não há valor informado pra tirar');
  if (!apaga) {
    if (!valor(q.debito)) return nao('o imposto do período tem que ser um valor em reais (zero vale, se for zero mesmo)');
    if (q.recolher !== undefined && q.recolher !== null && !valor(q.recolher)) return nao('o valor a recolher é inválido');
    const t = tributosDe(meses[meses.length - 1]);
    if (!t) return nao('não li os tributos — nada foi mudado', 500);
    if (t[q.tributo].modo === 'teste') return nao(nome + ' em ' + nomeDa(q.competencia) + ' é só teste: não conta');
    if (t[q.tributo].modo === 'fora') return nao(nome + ' não se aplica em ' + nomeDa(q.competencia) + ' — se passou a valer, ligue na Configuração');
  }
  const obs = typeof q.obs === 'string' ? q.obs.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  if (obs.length > 200) return nao('observação: até 200 letras');
  const x = { tributo: q.tributo, competencia: q.competencia, debito: apaga ? null : q.debito, recolher: apaga || q.recolher === undefined ? null : q.recolher, obs, por: String(quem || ''), em: new Date(ms).toISOString() };
  if (jaTem && !apaga && jaTem.debito === x.debito && jaTem.recolher === x.recolher && jaTem.obs === x.obs) return nao('nada mudou');
  e.mudancas.push(x); e.revisao += 1;
  try { gravarAtomico(arq, JSON.stringify(e), { sincronizar: true }); } catch (err) { return nao('não gravou (' + ((err && err.code) || 'erro de disco') + ') — nada foi mudado', 500); }
  return { ok: true, mudanca: x, revisao: e.revisao };
}

module.exports = { arquivo, ler, de, gravar, competenciaDe };
