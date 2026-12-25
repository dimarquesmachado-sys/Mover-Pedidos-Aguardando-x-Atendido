'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-peso-medida-admin.js — ⚖️ PESO E MEDIDA: O ADMIN CONFERE E MANDA PRO BLING (24/12/2026)

   O estoquista informa o que o Bling não tem (rotas-produto-peso-medida); aqui o admin vê a lista, corrige, apaga (o próximo bipe pede
   de novo) ou manda pro Bling (lib/checkout/peso-medida-bling). SÓ ADMIN — a regra da aprovação da contagem. Cada empresa, a dela.

     GET  <prefixo>/peso-medida             a tela
     GET  <prefixo>/peso-medida-lista       { ok, itens: [{ sku, nome, img, kg?, medida?, por, em, estranho?, bling? }] }
       (+ `nao_coube`: [{ sku, nome, img, medida, por, em, estranho?, bling?, no_bling? }] — 24/12, 3ª parte do "não coube": a medida tirada no
       checkout do produto que não coube no carrinho (lib/produto-nao-coube). `no_bling`: a do Bling na tabela guardada aqui (null: sem medida
       lá; sem o campo: não se sabe). O registro que não lê: `nao_coube_erro`)
     Os três POST abaixo com `qual: 'nao_coube'` são desse produto; o -bling manda também `era` (a do Bling que a tela mostrou) e TROCA a de lá —
     409 com `tem` se a de lá já é outra; o -corrigir, só a medida.
     POST <prefixo>/peso-medida-bling       { sku, em } → { ok, sku, o_que, foi, aviso? } | 404/409 `mudou` | 502
     POST <prefixo>/peso-medida-corrigir    { sku, em, kg?, medida?, confirmo? } → { ok, … } | 409 { confirmar }
     POST <prefixo>/peso-medida-apagar      { sku, em } → { ok }
   ═══════════════════════════════════════════════════════════════════════════════ */
const PPM = require('../produto-peso-medida'), NC = require('../produto-nao-coube');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'souAdmin', 'CACHE_DIR', 'blingGet', 'blingWrite']) if (!o || !o[n]) throw new Error('rotas-peso-medida-admin: falta ' + n);
  const { prefixo, json, readBody, validarSessao, marca, souAdmin, CACHE_DIR } = o, agora = o.agora || (() => Date.now());
  const bling = require('./peso-medida-bling').criar({ CACHE_DIR, blingGet: o.blingGet, blingWrite: o.blingWrite, agora });
  const R = { tela: prefixo + '/peso-medida', lista: prefixo + '/peso-medida-lista', bling: prefixo + '/peso-medida-bling', corrigir: prefixo + '/peso-medida-corrigir', apagar: prefixo + '/peso-medida-apagar' };
  const TODAS = Object.keys(R).map((k) => R[k]);

  /* o nome e a foto, do índice do catálogo desta empresa (só o arquivo — nada de Bling) */
  function doIndice() {
    const m = new Map();
    try { const idx = (typeof o.lerIndiceEan === 'function' && o.lerIndiceEan()) || {}; for (const c of Object.keys(idx)) { const x = idx[c]; if (x && x.sku) m.set(String(x.sku).trim().toUpperCase(), x); } } catch (e) { /* sem o índice: só o SKU */ }
    return m;
  }
  return async function rotasPesoMedidaAdmin(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (TODAS.indexOf(p) < 0) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method === 'GET' && p === R.tela) {
      let tela;
      try { tela = require('./painel/peso-medida-admin').renderizar(marca); } catch (e) { json(res, 500, { ok: false, erro: 'tela do peso e medida: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === R.lista) {
      const l = PPM.lista(CACHE_DIR);
      if (!l.ok) { json(res, 500, { ok: false, erro: l.erro }); return true; }
      const nc = NC.lista(CACHE_DIR), idx = l.itens.length || (nc.ok && nc.itens.length) ? doIndice() : new Map();
      const comNome = (x) => { const i = idx.get(x.sku); return Object.assign({}, x, { sku_bling: (i && i.sku) || x.sku, nome: (i && i.nome) || null, img: (i && i.img) || null }); };
      json(res, 200, Object.assign({ ok: true, itens: l.itens.map(comNome) }, nc.ok ? { nao_coube: nc.itens.map((x) => { const y = comNome(x), m = x.bling ? undefined : require('../galpao-catalogo').medidaNaTabela(CACHE_DIR, y.sku_bling); return m === undefined ? y : Object.assign(y, { no_bling: m }); }) }
        : { nao_coube: [], nao_coube_erro: nc.erro }));
      return true;
    }
    if (method !== 'POST' || p === R.tela || p === R.lista) { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    if (typeof body !== 'object' || Array.isArray(body)) body = {};
    let r;
    if (p !== R.bling && bling.mandando(body.sku)) { json(res, 409, { ok: false, erro: 'esse produto está indo pro Bling agora — espere um instante', mudou: true }); return true; }
    if (body.qual === 'nao_coube') {
      if (p === R.bling) { const i = doIndice().get(String(body.sku == null ? '' : body.sku).trim().toUpperCase()); r = await bling.trocarMedida(body.sku, body.em, body.era, quem, i && i.sku); }
      else if (p === R.apagar) r = NC.medirDeNovo(CACHE_DIR, body.sku, body.em, quem, agora());
      else {
        const GP = require('../galpao-pesos'), pz = GP.lerArquivo(CACHE_DIR), kg = pz.ok ? GP.kgDaPeca(pz.skus[String(body.sku == null ? '' : body.sku).trim().toUpperCase()], null) : null;
        r = NC.corrigir(CACHE_DIR, body.sku, body.em, { medida: body.medida, confirmo: body.confirmo === true, kg }, quem, agora());
      }
    } else if (p === R.bling) r = await bling.enviar(body.sku, body.em, quem);
    else if (p === R.apagar) r = PPM.apagar(CACHE_DIR, body.sku, body.em, quem, agora());
    else {
      const d = PPM.daLista(CACHE_DIR, body.sku, body.em);
      if (d.recusa) r = d.recusa;
      else {
        /* (Codex #1698) falta uma das metades aqui (o Bling já tinha a outra): a conferência é contra a de lá, como no 📍 Mapeamento */
        let tem = null;
        if ((d.x.kg == null && body.kg == null) || (!d.x.medida && body.medida == null)) {
          const b = await bling.doBling(d.k, d.x.id);
          if (b.erro) { json(res, 502, { ok: false, erro: 'não deu pra conferir com o que está no Bling (' + b.erro + ') — nada foi mudado, tente de novo' }); return true; }
          tem = b.tem;
        }
        const d2 = PPM.daLista(CACHE_DIR, body.sku, body.em);   /* (a espera do Bling: pode ter mudado) */
        r = d2.recusa || PPM.definir(CACHE_DIR, d2.k, { id: d2.x.id, kg: body.kg, medida: body.medida, bling: tem, confirmo: body.confirmo === true }, quem, agora());
      }
    }
    if (!r.ok) { json(res, r.st || 400, Object.assign({ ok: false, erro: r.erro }, r.mudou ? { mudou: true } : {}, r.tem ? { tem: r.tem } : {}, r.confirmar ? { confirmar: r.confirmar } : {})); return true; }
    if (p === R.bling) console.log('[PESO] ' + quem + ' mandou pro Bling o peso/medida do ' + r.sku + ' (' + r.o_que + ')' + (r.aviso ? ' · ⚠️ ' + r.aviso : ''));
    json(res, 200, r);
    return true;
  };
}

module.exports = { criar };
