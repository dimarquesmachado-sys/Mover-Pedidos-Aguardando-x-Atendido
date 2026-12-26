'use strict';
/* lib/magalu-apuracao.js — A APURAÇÃO DO "DESPACHO NO PRAZO" DO MAGALU (25/12/2026).

   O dono: "tem q sempre tá consultando tb a reputação da loja pra pegar ali o frete … tem q ver do momento atual ali" · "não tem como criar algo na toolbox q
   sinalize no checkout ou dashboard, e suba um botão, a gente clica, vai pra esse site da reputação Magalu, e já pega lá?" · "usa isso pra tudo, até
   dashboard, comparar se tão batendo as vendas, os valores".

   Todo dia 21 o Magalu apura o despacho no prazo dos pedidos do dia 21 do mês anterior ao dia 20, e o resultado vale pro MÊS SEGUINTE
   (https://seller.magalu.com/frete/politica-de-frete): acima de 97%, 50% de desconto na coparticipação de frete. A API não traz isso; a página
   https://seller.magalu.com/reputacao diz, e a Toolbox a lê quando uma pessoa a abre (toolbox-extensao/ct-magalu-apuracao.js).

   Quem manda, num mês: 1º o que o Magalu COBROU nas vendas dele (lib/magalu-margem › condicoesDaLoja); 2º a apuração lida; 3º o mês anterior.
   Quando 1º e 2º existem e não batem, `confere` diz — é o aviso do dashboard. */
const ARQUIVO = '_magalu-apuracao.json', DIA_DA_APURACAO = 21, NIVEIS = ['sem', '25', '50'], GUARDAR = 24;
const URL_DA_PAGINA = 'https://seller.magalu.com/reputacao';
const ehDia = (d) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d || '')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
const somaMes = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 15)).toISOString().slice(0, 7); };
/* o mês em que a apuração feita neste dia vale */
const valeNo = (apuradaEm) => somaMes(apuradaEm.slice(0, 7), 1);

/** o que a Toolbox mandou → { ok, registro } | { ok: false, erro }. hoje: AAAA-MM-DD de Brasília */
function validar(x, hoje) {
  const v = x && typeof x === 'object' ? x : {}, apurada = String(v.apurada_em || ''), desconto = String(v.desconto == null ? '' : v.desconto);
  if (!ehDia(apurada)) return { ok: false, erro: 'a data da apuração não veio' };
  if (apurada > hoje) return { ok: false, erro: 'a data da apuração está no futuro' };
  if (valeNo(apurada) < hoje.slice(0, 7)) return { ok: false, erro: 'esta apuração já não vale mais (é de ' + apurada + ')' };
  if (!NIVEIS.includes(desconto)) return { ok: false, erro: 'não entendi o desconto de frete da página' };
  const p = v.pct == null || v.pct === '' ? null : Number(v.pct);
  return { ok: true, registro: { apurada_em: apurada, desconto, pct: Number.isFinite(p) && p >= 0 && p <= 100 ? p : null } };
}

const caminho = (dir) => require('path').join(dir, ARQUIVO);
function ler(o) { try { const d = o.readJson(caminho(o.CACHE_DIR), {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch (e) { return {}; } }
/** a apuração que vale no mês (AAAA-MM) → { desconto, apurada_em, pct, lida_em } | null */
function doMes(o, mes) { const r = ler(o)[mes]; return r && NIVEIS.includes(r.desconto) && ehDia(r.apurada_em) && valeNo(r.apurada_em) === mes ? r : null; }

/** grava a leitura. → { ok, mes, novo: true|false } — a mesma leitura de novo não reescreve. Não gravou: estoura (o writeJson do checkout engole o erro do disco e
 *  devolve false — Codex #1950); quem chama responde a falha, e a Toolbox não diz "guardei" */
function guardar(o, registro, agoraIso) {
  const d = ler(o), mes = valeNo(registro.apurada_em), antes = d[mes];
  if (antes && antes.apurada_em === registro.apurada_em && antes.desconto === registro.desconto && antes.pct === registro.pct) return { ok: true, mes, novo: false };
  /* a página pode ficar aberta de um mês pro outro: uma apuração mais velha não passa por cima da mais nova do mesmo mês */
  if (antes && antes.apurada_em > registro.apurada_em) return { ok: true, mes, novo: false };
  d[mes] = Object.assign({}, registro, { lida_em: agoraIso });
  for (const k of Object.keys(d).sort().slice(0, -GUARDAR)) delete d[k];
  if (o.writeJson(caminho(o.CACHE_DIR), d) === false) throw new Error('o disco recusou a gravação');
  return { ok: true, mes, novo: true };
}

/** o que falta ler e se bate com o cobrado. o: { CACHE_DIR, readJson, hoje, medidoNoMes(mes) → 'sem'|'25'|'50'|null }
 *  → { atual: { mes, lida, cobrado, confere }, proxima: { mes, lida } | null, falta: 'AAAA-MM' (o mês da apuração) | null, url } */
function situacao(o) {
  const mes = o.hoje.slice(0, 7), dia = Number(o.hoje.slice(8, 10)), lida = doMes(o, mes), cobrado = o.medidoNoMes(mes) || null, jaApurou = dia >= DIA_DA_APURACAO;
  const prox = somaMes(mes, 1), lidaProx = jaApurou ? doMes(o, prox) : null;
  /* do dia 21 em diante falta a do mês (vale no próximo); antes, só faz falta a do mês passado se nenhuma venda deste mês mostrou o nível */
  const falta = jaApurou ? (lidaProx ? null : mes) : (lida || cobrado ? null : somaMes(mes, -1));
  return { atual: { mes, lida, cobrado, confere: lida && cobrado ? lida.desconto === cobrado : null }, proxima: jaApurou ? { mes: prox, lida: lidaProx } : null, falta, url: URL_DA_PAGINA };
}

module.exports = { validar, guardar, doMes, situacao, valeNo, somaMes, URL_DA_PAGINA, DIA_DA_APURACAO };
