'use strict';
/* 🤖 O VENDEDOR PILOTO EM SIMULAÇÃO — as ações da aba Propostas (27/12/2026; a regra: lib/vendedor-simulacao). Só admin, só da própria tela, só disco: nada vai pro
   Mercado Livre. Entra em lib/checkout/rotas-agentes (é de lá a conferência do admin).
     POST <prefixo>/agentes-simular                                  roda agora com as leituras guardadas → { ok, simulacao }
     POST <prefixo>/agentes-proposta?chave=…&de=…&para=…&resposta=sim|nao|outro|[&valor=279.9|15%][&nota=…]   grava a resposta do dono (vazia desfaz) → { ok, simulacao } | 400 | 403 | 409 | 500 */
/*   POST <prefixo>/agentes-proposta-conta?anuncio=…&valor=279.9|15%   quanto sobra no que ele sugere, sem gravar → { ok, conta } | 400 */
const V = require('../vendedor-simulacao');

/** o: { prefixo, json, empresa, CACHE_DIR, readJson, agora? } → (req, res, urlObj, method, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const { prefixo, json, empresa, CACHE_DIR, readJson } = o, SIMULAR = prefixo + '/agentes-simular', RESPONDER = prefixo + '/agentes-proposta', CONTA = prefixo + '/agentes-proposta-conta';
  return function rota(req, res, urlObj, method, quem) {
    const p = urlObj.pathname; if (method !== 'POST' || ![SIMULAR, RESPONDER, CONTA].includes(p)) return false;
    if (!quem.adm) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, method); if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    const base = { empresa, CACHE_DIR, readJson, agora: o.agora ? o.agora() : undefined }, v = (k) => String(urlObj.searchParams.get(k) || ''), preco = (k) => (/^\d{1,6}(\.\d{1,2})?$/.test(v(k)) ? Number(v(k)) : null);
    if (!V.autorizada(empresa)) { json(res, 403, { ok: false, erro: 'a simulação começou pela AMBTotal; aqui ainda não está liberada' }); return true; }
    try { if (p === CONTA) { json(res, 200, { ok: true, conta: V.contaDaSugestao(Object.assign({ anuncio: v('anuncio'), valor: v('valor') }, base)) }); return true; } if (p === SIMULAR) V.rodar(base); json(res, 200, { ok: true, simulacao: p === SIMULAR ? V.paraTela(base) : V.responder(Object.assign({ chave: v('chave'), de: preco('de'), para: preco('para'), resposta: v('resposta'), valor: v('valor'), nota: v('nota'), quem: quem.nome }, base)) }); }
    catch (e) { console.error('[' + empresa + ' vendedor em simulação]', e && e.message); json(res, e.status || 500, { ok: false, erro: e.status ? e.message : 'não consegui agora' }); }
    return true;
  };
}
module.exports = { criar };
