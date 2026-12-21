'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-produto-volumes.js — O ADMIN MARCA QUANTOS VOLUMES UM PRODUTO TEM (21/12/2026)

   O dono: "na tela do Produtos, dentro do checkout e no WMS … pesquisando tal item que identifique ser 2 ou mais volumes, lá e
   marcando que se tratam de 2 volumes ou mais". O Volumes do cadastro do Bling já entra sozinho (lib/produto-volumes › doBling, na
   busca do produto); aqui o admin marca por cima — quando o Bling está sem, ou errado (inclusive 1).

     POST <prefixo>/produto-volumes  { sku, volumes }  → { ok, sku, volumes, igual? } | 400/401/403/409/500 { ok:false, erro }
     GET  <prefixo>/produto-volumes?skus=A,B,C     → { ok: true, volumes: { A: 2, B: 1, … } } | 409 { ok:false, erro, nao_sei: true }
       (21/12, parte 4: quem pergunta é o Devoluções, pela ponte — a mesma chave do /buscar-produto; o operador logado também).
       Só do registro, nunca do Bling (rápido e sem cota); até 50 SKUs; 1 = um volume (o normal). O registro ilegível = 409, "não sei"
       — nunca a lista toda com 1.
   Só o admin (a mesma regra do ✅ Aprovar: a lista de admins configurada e o nome nela). Vale pras três empresas — o WMS desligado
   não muda nada aqui (o checkout da AMBTotal também bipa volume). Regras do arquivo: lib/produto-volumes; o porquê inteiro:
   docs/PRODUTO-VOLUMES.md.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const VOL = require('../produto-volumes');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-produto-volumes: falta ' + n);
  const { prefixo, json, readBody, validarSessao, souAdmin, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now());
  const ROTA = prefixo + '/produto-volumes';

  return async function rotasProdutoVolumes(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== ROTA) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (method === 'GET') {
      /* (a leitura: o portão da empresa já deixou passar a sessão ou a chave de admin — `req._op` —; aqui, de novo, por garantia) */
      if (!sess && !(req && req._admKey === true)) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
      const lista = String(urlObj.searchParams.get('skus') || '').split(',').map((x) => x.trim()).filter(Boolean);
      if (!lista.length || lista.length > 50 || lista.some((x) => x.length > 60)) { json(res, 400, { ok: false, erro: 'skus: de 1 a 50, separados por vírgula' }); return true; }
      const reg = VOL.ler(CACHE_DIR);
      if (!reg.ok) { json(res, 409, { ok: false, erro: reg.erro, nao_sei: true }); return true; }
      const volumes = {};
      for (const sku of lista) { const v = reg.skus[sku.toUpperCase()]; volumes[sku] = v ? v.volumes : 1; }
      json(res, 200, { ok: true, volumes });
      return true;
    }
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só o admin marca os volumes de um produto' }); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    const r = VOL.marcar(CACHE_DIR, body.sku, body.volumes, quem, agora());
    if (!r.ok) { json(res, r.st || 400, { ok: false, erro: r.erro }); return true; }
    json(res, 200, r);
    return true;
  };
}

module.exports = { criar };
