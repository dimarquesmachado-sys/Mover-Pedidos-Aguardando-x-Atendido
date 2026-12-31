'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-sem-cadastro.js — 🚫 SEM CADASTRO NO BLING: O QUE O ADMIN VÊ E CONFERE (30/12/2026)

   O produto com peça no galpão que foi excluído no Bling (lib/checkout/cadastro-excluido descobre e avisa). O dono: "Se tem caixa no WMS, tem q sinalizar. Algum erro. Ou o Bling excluído
   errado. Ou no WMS precisa ser reetiquetado". SÓ ADMIN. Cada empresa, a dela.
     GET  <prefixo>/sem-cadastro             a tela
     GET  <prefixo>/sem-cadastro-lista       { ok, itens: [{ sku, nome, img, motivo, desde, total, quantos: por extenso, locais: [{ endereco, qtd, caixa? }] }] }
     POST <prefixo>/sem-cadastro-conferir    { sku } → { ok, situacao: 'livre' | 'marcado' } | 502 (o Bling não respondeu)
     POST <prefixo>/sem-cadastro-reetiquetar { sku, para: o SKU certo, total: o que a tela mostrou } → { ok, para, qtd, posicoes } — "é outro produto": a contagem passa pro certo e vira tarefa
                                             de reetiquetar em cada posição | 409 (mudou, o certo não serve) | 502 (o Bling não respondeu)
   31/12 — 📦 O CONTADO ANTES DE VIRAR PACOTE, na mesma tela (lib/checkout/galpao-virou-pacote — `pacote`: o dono, "Tem q fazer essa passagem sim acontecer, senão some com o q o
   Adriano contou e local"). Sem `pacote` (a empresa montada sem ele), essas três respondem 404:
     GET  <prefixo>/virou-pacote-lista       { ok, itens: [{ sku, nome, img, total, locais }] } — o contado que o índice de produtos diz que é kit (nenhuma chamada ao Bling)
     POST <prefixo>/virou-pacote-ver         { sku } → { ok, pacote, produto, por_pacote, bling } — o que o Bling diz agora | 409 (não é pacote de um produto só) | 502
     POST <prefixo>/virou-pacote-passar      { sku, total: o que a tela mostrou, vezes: quantas do produto vale cada unidade contada } → { ok, para, qtd, de_qtd, posicoes } | 409 | 502
   ═══════════════════════════════════════════════════════════════════════════════ */
function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'souAdmin', 'CACHE_DIR', 'empresa']) if (!o || !o[n]) throw new Error('rotas-sem-cadastro: falta ' + n);
  const { prefixo, json, readBody, validarSessao, marca, souAdmin, CACHE_DIR, empresa } = o, C = require('./cadastro-excluido'), PC = o.pacote || null;
  const R = { tela: prefixo + '/sem-cadastro', lista: prefixo + '/sem-cadastro-lista', conferir: prefixo + '/sem-cadastro-conferir', reetiquetar: prefixo + '/sem-cadastro-reetiquetar',
    pcLista: prefixo + '/virou-pacote-lista', pcVer: prefixo + '/virou-pacote-ver', pcPassar: prefixo + '/virou-pacote-passar' }, TODAS = Object.keys(R).map((k) => R[k]);
  const SO_POST = [R.conferir, R.reetiquetar, R.pcVer, R.pcPassar], DO_PACOTE = [R.pcLista, R.pcVer, R.pcPassar];
  return async function rotasSemCadastro(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (TODAS.indexOf(p) < 0) return false;
    const nao = (st, erro) => { json(res, st, { ok: false, erro }); return true; };
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) return nao(401, 'precisa estar logado');
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) return nao(403, 'só admin');
    if (method !== (SO_POST.indexOf(p) >= 0 ? 'POST' : 'GET')) return nao(405, 'método não aceito');
    if (DO_PACOTE.indexOf(p) >= 0 && !PC) return nao(404, 'esta empresa não tem a passagem do pacote ligada');
    if (p === R.tela) {
      let tela; try { tela = require('./painel/sem-cadastro').renderizar(marca); } catch (e) { return nao(500, 'a tela não montou: ' + e.message); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(tela); return true;
    }
    if (p === R.lista) { const l = C.lista(CACHE_DIR); json(res, l.ok ? 200 : 500, l); return true; }
    if (p === R.pcLista) { const l = PC.lista(); json(res, l.ok ? 200 : 500, l); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrf) return nao(403, csrf);
    let body; try { body = (await readBody(req)) || {}; } catch (e) { return nao(400, 'corpo inválido'); }
    if (typeof body.sku !== 'string' || !body.sku.trim()) return nao(400, 'falta o produto');
    if (p === R.pcVer || p === R.pcPassar) {
      if (p === R.pcPassar && (!Number.isInteger(body.total) || !Number.isInteger(body.vezes))) return nao(400, 'falta quantas do produto vale cada unidade contada');
      const t = p === R.pcVer ? await PC.ver(body.sku) : await PC.passar({ sku: body.sku, total: body.total, vezes: body.vezes, quem });
      if (t.ok && p === R.pcPassar) console.log('[WMS] ' + quem + ' passou ' + t.de_qtd + ' do ' + body.sku.trim().slice(0, 80) + ' (contado antes de virar pacote) pra ' + t.qtd + ' do ' + t.para + ' (× ' + body.vezes + ')');
      json(res, t.ok ? 200 : t.st || 500, t.ok ? t : { ok: false, erro: t.erro });
      return true;
    }
    if (p === R.reetiquetar) {
      if (typeof body.para !== 'string' || !body.para.trim() || !Number.isInteger(body.total)) return nao(400, 'falta o produto certo');
      const t = await C.reetiquetar(empresa, { sku: body.sku, para: body.para, total: body.total, quem });
      if (t.ok) console.log('[WMS] ' + quem + ' passou ' + t.qtd + ' peça(s) do ' + body.sku.trim().slice(0, 80) + ' (sem cadastro no Bling) pro ' + t.para);
      json(res, t.ok ? 200 : t.st || 500, t.ok ? t : { ok: false, erro: t.erro });
      return true;
    }
    const r = await C.conferir(empresa, body.sku);
    if (r.ok) console.log('[WMS] ' + quem + ' conferiu no Bling o cadastro do ' + body.sku.trim().slice(0, 80) + ': ' + r.situacao);
    json(res, r.ok ? 200 : r.st || 500, r.ok ? r : { ok: false, erro: r.erro });
    return true;
  };
}

module.exports = { criar };
