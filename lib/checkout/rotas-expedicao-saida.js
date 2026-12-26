'use strict';
/* lib/checkout/rotas-expedicao-saida.js — GET <prefixo>/expedicao-saida (26/12/2026; só o admin: o estoquista recebe 404). A conta é de
   lib/checkout/expedicao-saida-dia; a linha na tela, de lib/checkout/painel/painel-saida-expedicao.js (o checkout e o dashboard).
     → { ok, empresa, usa: false }                                     a empresa não tem o app de Expedição: a tela não mostra nada
     → { ok, empresa, usa: true, ligada: false, nivel: 'nao_sei', texto } a ficha diz que tem, mas falta a variável no Render (só o NOME dela)
     → { ok, empresa, usa: true, ligada: true, em, hoje, nivel, texto, dias: [{ dia, fechado, conferidos, sairam, lote_aberto, faltam, retidos,
          incertos, por_canal: { <canal>: sem saída }, pendentes: [{ numero, canal, lote_aberto }] (vazia quando são muitos) }] }
   Nenhum dado de cliente, nenhuma credencial. A resposta vale 5 min (1 min quando a Expedição não respondeu de algum pedido); pedidos ao mesmo tempo dividem a mesma conta. */
const S = require('./expedicao-saida-dia');
const VALE_MS = 5 * 60 * 1000, FALHA_MS = 60 * 1000;

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-expedicao-saida: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, expedicao } = o, ROTA = PREFIXO + '/expedicao-saida', agora = o.agora || (() => Date.now());
  const env = o.env || process.env, sufixo = String(EMPRESA).toUpperCase();
  let guardado = null, emVoo = null;
  async function calcular(D) {
    const t = agora(), r = await S.medir({ conferidos: D.lerConferidos(), tratados: D.lerTratados(), consultar: (ids, semResposta) => expedicao.consultar(ids, { loteFechado: true, semResposta }), agora: t });
    return Object.assign({ ok: true, empresa: EMPRESA, usa: true, ligada: true, em: new Date(t).toISOString() }, r);
  }
  function resposta(D) {
    if (guardado && agora() - guardado.ts < (guardado.val.dias.some((d) => d.incertos) ? FALHA_MS : VALE_MS)) return Promise.resolve(guardado.val);
    if (!emVoo) emVoo = calcular(D).then((val) => { guardado = { ts: agora(), val }; emVoo = null; return val; }, (e) => { emVoo = null; throw e; });
    return emVoo;
  }
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie);
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
    if (!expedicao) {
      if (!o.temExpedicao || o.temExpedicao() !== true) { json(res, 200, { ok: true, empresa: EMPRESA, usa: false }); return true; }
      const nomes = ['EXPEDICAO_URL_' + sufixo, 'EXPEDICAO_KEY_' + sufixo], faltam = nomes.filter((n) => !String(env[n] || '').trim());
      json(res, 200, { ok: true, empresa: EMPRESA, usa: true, ligada: false, nivel: 'nao_sei', dias: [], texto: 'Não dá pra saber se a saída foi registrada na Expedição: no Render, serviço Mover-Pedidos-Aguardando-x-Atendido, aba Environment, '
        + (faltam.length ? (faltam.length === 1 ? 'falta a variável ' : 'faltam as variáveis ') + faltam.join(' e ') + '.' : 'o endereço em ' + nomes[0] + ' não é válido.') });
      return true;
    }
    try { json(res, 200, await resposta(D)); }
    catch (e) { console.error('[expedicao-saida] ' + EMPRESA + ': ' + String((e && e.message) || e).slice(0, 160)); json(res, 500, { ok: false, empresa: EMPRESA, erro: 'não consegui conferir a saída na Expedição' }); }
    return true;
  };
}
module.exports = { criar };
