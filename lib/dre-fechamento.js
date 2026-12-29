'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-fechamento.js — FECHAR O MÊS DO DRE: os números ficam guardados como foram pra contabilidade (24/12/2026 — D8b de docs/NORTE-DRE.md)

   O dono: "descobriu q o desconto entrou no dia 23/12 mas era relativo a uma venda de 10/11 … tem q pensar contabilmente". O mês mandado não pode mudar sozinho
   depois. Fechado, a tela e a planilha mostram a FOTO dos números daquele dia. O que mudar na origem (estorno que chegou, custo corrigido, percentual editado) não mexe
   nela: aparece à parte, linha a linha, o que era e o que seria hoje (`mudou`). Reabrir é do admin, com o motivo, e fechar de novo é outra versão: nada se apaga.

   <cache>/dre-fechados/AAAA-MM.json   { versoes: [{ em, por, d, lancado: { lancamentos, categorias, socios }, reaberto: { em, por, motivo } | null }] }
   O arquivo que não abre é ERRO, nunca "mês aberto": mostrar o número de hoje como se fosse o mandado é o que isto existe pra evitar.

     ler(CACHE_DIR, mes) → { ok, versao: a que vale (com `n`) | null, versoes: quantas } | { ok:false, erro }
     fechar(CACHE_DIR, mes, { visto, d, lancado, mesDeAgora }, quem, agora) → { ok, n } | { ok:false, status, erro }     visto: a `conferencia` do mês que a pessoa tinha na tela
     conferencia(d, lancamentos) → a impressão digital de tudo o que se confere antes de fechar: cada linha, os impostos, as guias, os ajustes, os avisos e os lançamentos. Só o
       lucro não bastava: o frete caía R$ 500, os Ads subiam R$ 500 e o mês fechava com números que ninguém viu (auditoria 25/12, item 03). Fica de fora o que muda sem mexer
       em número: até que dia a fatura foi lida, a revisão geral dos apurados e os anexos
     reabrir(CACHE_DIR, mes, { n, motivo }, quem, agora) → { ok } | { ok:false, status, erro }
     comPagos(conta, pagos | null, difalML: o que a fatura do ML diz hoje | null: não veio | undefined: não se aplica) → a conta-corrente dos impostos do fechamento, com o que foi pago até hoje (lib/dre-conta-imposto › pagos)
     comAnexos(lancamentos, osDeHoje) → os do fechamento, com os anexos e as guias de hoje
     mudou(d, hoje) → [{ nome, era, agora }] | null (hoje falta dado: não dá pra comparar)          d e hoje: respostas do lib/dre-mes › ler
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { gravarAtomico } = require('./escrita-atomica');
const { linhasDoMes } = require('./dre-linhas');
const MAX_VERSOES = 50;
const ehMes = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const arquivo = (CACHE_DIR, mes) => path.join(CACHE_DIR, 'dre-fechados', mes + '.json');
const boa = (v, mes, i, l) => ehObj(v) && typeof v.em === 'string' && typeof v.por === 'string' && ehObj(v.d) && v.d.ok === true && v.d.mes === mes && Array.isArray(v.d.linhas) && ehObj(v.d.resultado) && ehObj(v.lancado) && ['lancamentos', 'categorias', 'socios'].every((k) => Array.isArray(v.lancado[k])) &&
  (v.d.ajustes === undefined || (Array.isArray(v.d.ajustes) && v.d.ajustes.every((x) => ehObj(x) && ehMes(x.mes) && Number.isSafeInteger(x.valor)))) &&
  (v.reaberto === null ? i === l.length - 1 : ehObj(v.reaberto) && typeof v.reaberto.motivo === 'string');

function abrir(CACHE_DIR, mes) {
  let t; try { t = fs.readFileSync(arquivo(CACHE_DIR, mes), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return { ok: true, versoes: [] }; return { ok: false, erro: 'não consegui ler o fechamento deste mês (' + ((e && e.code) || 'disco') + ')' }; }
  let d; try { d = JSON.parse(t); } catch (e) { d = null; }
  if (!ehObj(d) || !Array.isArray(d.versoes) || !d.versoes.length || !d.versoes.every((v, i, l) => boa(v, mes, i, l))) return { ok: false, erro: 'o arquivo do fechamento deste mês está estragado' };
  return { ok: true, versoes: d.versoes };
}
function ler(CACHE_DIR, mes) {
  if (!ehMes(mes)) return { ok: true, versao: null, versoes: 0 };   /* (quem recusa o mês inválido é a leitura do mês) */
  const r = abrir(CACHE_DIR, mes); if (!r.ok) return r;
  const v = r.versoes[r.versoes.length - 1];
  return { ok: true, versao: v && !v.reaberto ? Object.assign({ n: r.versoes.length }, v) : null, versoes: r.versoes.length };
}
const nao = (erro, status) => ({ ok: false, status: status || 400, erro });
const gravar = (CACHE_DIR, mes, versoes) => { try { fs.mkdirSync(path.join(CACHE_DIR, 'dre-fechados'), { recursive: true }); gravarAtomico(arquivo(CACHE_DIR, mes), JSON.stringify({ versoes }), { sincronizar: true }); return null; } catch (e) { return nao('não gravou (' + ((e && e.code) || 'disco') + ') — nada foi mudado', 500); } };

function conferencia(d, lancamentos) {
  const p = d.presumido && Object.assign({}, d.presumido, { revisao: undefined }), fontes = Object.entries(d.fontes || {}).map(([k, f]) => [k, f.estado]);
  const visto = [d.mes, d.pedidos, d.linhas, d.informativo, d.imposto, d.margem_pedidos, d.margem_contribuicao, d.completa, fontes, d.avisos, d.ajustes, d.resultado, p,
    lancamentos.map((l) => [l.id, l.rev, l.categoria, l.socio, l.centavos, l.status, l.descricao, l.fornecedor])];
  return crypto.createHash('sha256').update(JSON.stringify(visto)).digest('hex').slice(0, 24);
}
function fechar(CACHE_DIR, mes, o, quem, agora) {
  if (!ehMes(mes)) return nao('mês inválido');
  if (mes >= o.mesDeAgora) return nao('este mês ainda não acabou');
  const r = abrir(CACHE_DIR, mes); if (!r.ok) return nao(r.erro + ' — nada foi mudado', 500);
  const u = r.versoes[r.versoes.length - 1]; if (u && !u.reaberto) return nao('este mês já está fechado', 409);
  if (r.versoes.length >= MAX_VERSOES) return nao('este mês já foi fechado e reaberto vezes demais', 500);
  const d = o.d, linhas = d.resultado ? linhasDoMes(d, 'confirmado') : [];
  if (!linhas.length || linhas.some((l) => l.v === null)) return nao('este mês ainda tem número sem dado: ' + (linhas.filter((l) => l.v === null && !l.total).map((l) => l.nome).join(', ') || 'os lançamentos') + '. Resolva antes de fechar', 409);
  if (typeof o.visto !== 'string' || o.visto !== conferencia(d, o.lancado.lancamentos)) return nao('os números mudaram desde que a tela abriu: confira de novo antes de fechar', 409);
  const falha = gravar(CACHE_DIR, mes, r.versoes.concat({ em: new Date(agora).toISOString(), por: String(quem || ''), d, lancado: o.lancado, reaberto: null }));
  return falha || { ok: true, n: r.versoes.length + 1 };
}
function reabrir(CACHE_DIR, mes, o, quem, agora) {
  if (!ehMes(mes)) return nao('mês inválido');
  const motivo = typeof o.motivo === 'string' ? o.motivo.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  if (!motivo || motivo.length > 200) return nao('diga o motivo (até 200 letras): ele fica no registro');
  const r = abrir(CACHE_DIR, mes); if (!r.ok) return nao(r.erro + ' — nada foi mudado', 500);
  const u = r.versoes[r.versoes.length - 1]; if (!u || u.reaberto) return nao('este mês não está fechado', 409);
  if (o.n !== r.versoes.length) return nao('outra pessoa mexeu no fechamento deste mês — recarregue', 409);
  return gravar(CACHE_DIR, mes, r.versoes.slice(0, -1).concat(Object.assign({}, u, { reaberto: { em: new Date(agora).toISOString(), por: String(quem || ''), motivo } }))) || { ok: true };
}
/* ── OS AJUSTES DE MESES ANTERIORES (25/12/2026). O que mudou num mês fechado entra, pelo lucro confirmado, no 1º mês AINDA ABERTO depois dele: quando esse fecha, o
   ajuste fica guardado na foto dele, e o que mudar depois vai pro próximo. Não precisa de registro à parte, porque a conta é sempre a mesma:
     ajuste = lucro de hoje − lucro mostrado no fechamento − o que já entrou em outros meses fechados
   Mês reaberto mostra o de hoje: se o ajuste dele já tinha entrado num mês fechado, volta com o sinal trocado. Assim a soma dos meses é sempre a de hoje.
     origens(CACHE_DIR, mes) → { ok, meses: [{ mes, era (o lucro próprio do fechamento; null = reaberto), levado }] } | { ok:false, erro }   os que ajustam o `mes`
     comAjustes(d, [{ mes, valor | null: não deu pra ler }]) → o mês com eles no lucro líquido, em `ajustes` · proprio(d) → o mês sem eles */
const mesAntes = (m) => (m.slice(5) === '01' ? (+m.slice(0, 4) - 1) + '-12' : m.slice(0, 5) + String(+m.slice(5) - 1).padStart(2, '0'));
function origens(CACHE_DIR, mes) {
  let nomes; try { nomes = fs.readdirSync(path.join(CACHE_DIR, 'dre-fechados')); } catch (e) { if (e && e.code === 'ENOENT') return { ok: true, meses: [] }; return { ok: false, erro: 'não consegui ler os meses fechados (' + ((e && e.code) || 'disco') + ')' }; }
  const vale = new Map(), levado = new Map();
  for (const m of nomes.map((n) => n.replace(/\.json$/, '')).filter(ehMes)) {
    const f = ler(CACHE_DIR, m); if (!f.ok) return { ok: false, erro: f.erro + ' (' + m.slice(5) + '/' + m.slice(0, 4) + ')' };
    if (f.versao) { vale.set(m, f.versao.d); for (const a of f.versao.d.ajustes || []) levado.set(a.mes, (levado.get(a.mes) || 0) + a.valor); }
  }
  const meses = [], menor = [...vale.keys(), ...levado.keys()].sort()[0];
  for (let m = mesAntes(mes); menor && m >= menor; m = mesAntes(m)) {
    const d = vale.get(m); if (d) { meses.push({ mes: m, era: proprio(d).resultado.confirmado.lucro_liquido, levado: levado.get(m) || 0 }); continue; }
    if (levado.get(m)) meses.push({ mes: m, era: null, levado: levado.get(m) });
    break;   /* mês aberto: o que mudou antes dele entra nele, não aqui */
  }
  return { ok: true, meses: meses.reverse() };
}
function somar(d, quanto) {
  const rec = (d.linhas.find((l) => l.id === 'receita_bruta') || {}).centavos;
  const k = (c) => { const v = c.lucro_liquido === null || quanto === null ? null : c.lucro_liquido + quanto; return Object.assign({}, c, { lucro_liquido: v, lucro_liquido_pct: v === null || !(rec > 0) ? null : Math.round(v / rec * 10000) / 100 }); };
  return Object.assign({}, d, { resultado: Object.assign({}, d.resultado, { confirmado: k(d.resultado.confirmado), com_previsto: k(d.resultado.com_previsto) }) });
}
function comAjustes(d, ajustes) {
  const l = ajustes.filter((a) => a.valor !== 0); if (!l.length || !d.ok || !d.resultado) return d;
  return Object.assign(somar(d, l.some((a) => a.valor === null) ? null : l.reduce((s, a) => s + a.valor, 0)), { ajustes: l });
}
function proprio(d) { if (!d.ajustes || !d.resultado) return d; const r = somar(d, -d.ajustes.reduce((s, a) => s + a.valor, 0)); delete r.ajustes; return r; }

/* a comparação é no confirmado e no que é do próprio mês: o previsto muda por natureza, e o ajuste é de outro */
function mudou(d0, hoje) {
  const d = proprio(d0);
  if (!hoje || !hoje.ok || !hoje.resultado) return null;
  const a = linhasDoMes(d, 'confirmado'), b = linhasDoMes(hoje, 'confirmado'); if (b.some((l) => l.v === null)) return null;
  const fora = [], tira = (n) => n.replace(/ \((apurado|provisão)\)$/, '');
  for (const l of a) { const x = b.find((y) => y.id === l.id), v = x ? x.v : 0; if (v !== l.v) fora.push({ nome: tira(l.nome), era: l.v, agora: v }); }
  for (const l of b) if (l.v && !a.some((y) => y.id === l.id)) fora.push({ nome: tira(l.nome), era: 0, agora: l.v });
  return fora;
}
/* da conta de cada imposto, só o PAGO é o de hoje: o débito, o crédito e o a recolher são os do fechamento, e o que falta é contado em cima deles (Codex #1749).
   Não leu as guias de hoje: o pago e o que falta ficam sem dado, nunca os de antes como se fossem de agora */
function comPagos(conta, pagos, difalML) {
  const r = {};
  for (const id of Object.keys(conta)) {
    const c = conta[id], h = pagos && pagos[id], ml = id === 'difal' && difalML !== undefined ? difalML : c.pago_ml;   /* (o DIFAL que o ML recolhe também é pagamento) */
    r[id] = h ? Object.assign({}, c, { pago: h.pago, a_pagar_previsto: h.a_pagar_previsto, pago_ml: ml, falta: c.a_recolher === null || ml === null ? null : c.a_recolher - h.pago - ml - (c.retido || 0) }, ml === null ? { motivo: 'a fatura do Mercado Livre não veio completa: não sei quanto de DIFAL ele já recolheu' } : {})
      : Object.assign({}, c, { pago: null, a_pagar_previsto: null, falta: null, motivo: 'não consegui ler as guias pagas' });
  }
  return r;
}
/* os lançamentos do fechamento com os anexos e as guias de hoje. O número do lançamento vale primeiro; a despesa que se repete só ganha número quando alguém mexe nela, e aí
   é achada pelo modelo e pelo mês. O que tem anexo e não casou com ninguém (o modelo trocado, o que entrou por outro caminho) vai no fim, dito: anexo não some calado (Codex #1749) */
const ehGuia = (l) => String((l && l.categoria) || '').startsWith('fiscal:guia-');
const DEPOIS = 'Não está nos números do fechamento';
function comAnexos(foto, hoje) {
  const vez = (l) => (l.recorrente && l.ocorre ? l.recorrente + '@' + l.ocorre : null), sobra = new Set(hoje.filter((l) => !ehGuia(l)));
  const acha = (f) => { for (const l of sobra) if (f(l)) { sobra.delete(l); return l; } return null; }, minhas = foto.filter((l) => !ehGuia(l)), par = new Map();
  for (const l of minhas) { const x = acha((h) => h.id === l.id); if (x) par.set(l, x); }
  for (const l of minhas) if (!par.has(l) && vez(l)) { const x = acha((h) => vez(h) === vez(l)); if (x) par.set(l, x); }
  return minhas.map((l) => Object.assign({}, l, { anexos: par.has(l) ? par.get(l).anexos : l.anexos }))
    .concat([...sobra].filter((l) => l.anexos.length).map((l) => Object.assign({}, l, { depois: true, obs: DEPOIS + (l.obs ? ': ' + l.obs : '') })), hoje.filter(ehGuia));
}
module.exports = { conferencia, origens, comAjustes, proprio, comPagos, comAnexos, ehGuia, ler, fechar, reabrir, mudou, arquivo };
