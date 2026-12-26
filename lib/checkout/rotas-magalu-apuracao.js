'use strict';
/* lib/checkout/rotas-magalu-apuracao.js — GET e POST <prefixo>/magalu-apuracao (25/12/2026; só o admin). A regra é de lib/magalu-apuracao.
     POST { apurada_em, desconto, pct } — da Toolbox, quando alguém abre a página de reputação do Magalu → { ok, mes, novo }
     GET → { ok, usa, atual: { mes, lida, cobrado, confere }, proxima, falta, url } — o aviso do dashboard. `usa: false`: a empresa não vende no Magalu
       (nenhuma venda no cofre), e não há o que avisar. Nenhum dado de comprador, nenhuma credencial. */
const AP = require('../magalu-apuracao');
const { condicoesDaLoja } = require('../magalu-margem');

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-magalu-apuracao: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/magalu-apuracao', agora = o.agora || (() => Date.now());
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie);
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), base = { CACHE_DIR: D.CACHE_DIR, readJson: D.readJson, writeJson: D.writeJson };
    if (method === 'POST') {
      let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
      const v = AP.validar(b, hoje); if (!v.ok) { json(res, 400, { ok: false, empresa: EMPRESA, erro: v.erro }); return true; }
      try { json(res, 200, Object.assign({ empresa: EMPRESA }, AP.guardar(base, v.registro, new Date(agora()).toISOString()))); }
      catch (e) { console.error('[magalu-apuracao] ' + EMPRESA + ': não gravou: ' + String((e && e.message) || e).slice(0, 120)); json(res, 500, { ok: false, empresa: EMPRESA, erro: 'não consegui gravar a apuração' }); }
      return true;
    }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'a apuração do Magalu: só GET e POST' }); return true; }
    let regs = null; try { regs = (D.cofreMagalu || require('../magalu-financeiro-cofre').criarCofre()).registros(EMPRESA) || []; } catch (e) { regs = null; }
    const medidoNoMes = (mes) => { const n = regs ? condicoesDaLoja(regs, hoje).nivel : null; return n && n.mes === mes ? n.valor : null; };
    const usa = regs ? regs.length > 0 : null;   /* cofre ilegível: não se sabe (null) — o aviso não aparece, e também não se diz que está em dia */
    json(res, 200, Object.assign({ ok: true, empresa: EMPRESA, hoje, usa }, AP.situacao(Object.assign({ hoje, medidoNoMes }, base))));
    return true;
  };
}
module.exports = { criar };
