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
     POST <prefixo>/produto-volumes-caixa  { sku, parte, kg?, medida?: { l, a, p }, empresa? }
       + confere?: true, confirmo?: true — (24/12) o 📍 Mapeamento, que agora pede a caixa sem peso ou medida antes de lançar: o valor
         impossível é recusado (400) e o estranho volta com `confirmar` (409) até vir com `confirmo` (lib/produto-peso-medida › conferir)
       → { ok, sku, parte, caixa: { kg?, medida? } | null, igual? } | 400/401/403/409/500 { ok:false, erro }
       (22/12 — o PESO e a MEDIDA de cada caixa do produto de 2+ volumes, lib/produto-volumes-caixas. O dono, perguntado se quem
       informa é o estoquista no 📍 Mapeamento ou o admin na busca do produto: "Os dois … Entao os 2 podem." QUALQUER pessoa logada
       grava — é a única rota daqui que não é só do admin. `kg`/`medida` ausentes = não mexe; null ou vazio = apaga. `empresa` = o
       produto é da empresa que divide o galpão (o 📍 Mapeamento conta os das duas): grava no registro DELA, pela vizinha
       — só a vizinha de verdade, com o WMS ligado nas duas.)
   Só o admin (a mesma regra do ✅ Aprovar: a lista de admins configurada e o nome nela). Vale pras três empresas — o WMS desligado
   não muda nada aqui (o checkout da AMBTotal também bipa volume). Regras do arquivo: lib/produto-volumes; o porquê inteiro:
   docs/PRODUTO-VOLUMES.md.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const VOL = require('../produto-volumes');
const PVC = require('../produto-volumes-caixas');
const PPM = require('../produto-peso-medida');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-produto-volumes: falta ' + n);
  const { prefixo, json, readBody, validarSessao, souAdmin, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now());
  const ROTA = prefixo + '/produto-volumes', ROTA_CAIXA = prefixo + '/produto-volumes-caixa';
  let EU = o.empresa || null;
  if (!EU) { try { const CE = require('./config-empresa'); EU = Object.keys(CE.HISTORICO).find((id) => CE.prefixoDe(id) === prefixo) || null; } catch (e) { EU = null; } }
  const enxuta = (c) => (c ? PVC.paraTela({ 1: c })[1] : null);

  /* 22/12 — o peso e a medida de UMA caixa: qualquer pessoa logada (o estoquista e o admin) */
  async function caixa(req, res, method) {
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado pra informar o peso e a medida da caixa' }); return true; }
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'o peso e a medida da caixa: só POST' }); return true; }
    const csrfCx = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrfCx) { json(res, 403, { ok: false, erro: csrfCx }); return true; }
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido (o peso e a medida da caixa)' }); return true; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    const quem = String((sess && sess.nome) || sess || '');
    const dados = Object.assign({}, 'kg' in body ? { kg: body.kg } : {}, 'medida' in body ? { medida: body.medida } : {});
    const dona = body.empresa == null || body.empresa === '' ? null : String(body.empresa);
    if (body.confere === true) {
      const kg = PVC.kgValido(body.kg), medida = require('../galpao-estoque').medidaValida(body.medida);   /* (o inválido: quem diz é o definir, abaixo) */
      /* Codex #1700: o que a caixa JÁ tem (da empresa dona) entra como 2º argumento — quem manda só o peso é conferido contra a medida gravada, e vice-versa */
      let ja = null;
      try {
        if (!dona || dona === EU) { const cs = PVC.caixasDe(CACHE_DIR, body.sku); ja = cs.ok && cs.caixas ? cs.caixas[Number(body.parte)] || null : null; }
        else { const vz = EU ? require('./galpao-vizinha').de(EU) : null; ja = vz && vz.id === dona && vz.catalogo && typeof vz.catalogo.caixaGravada === 'function' ? vz.catalogo.caixaGravada(body.sku, body.parte) : null; }
      } catch (e) { ja = null; }
      const c = PPM.conferir({ kg, medida }, ja, PVC.kgValido);
      if (c.erro) { json(res, 400, { ok: false, erro: c.erro }); return true; }
      if (c.estranho.length && body.confirmo !== true) { json(res, 409, { ok: false, erro: 'confira antes de gravar: ' + c.estranho.join('; '), confirmar: c.estranho }); return true; }
    }
    let r;
    if (dona && dona !== EU) {
      let viz = null;
      try { viz = EU ? require('./galpao-vizinha').de(EU) : null; } catch (e) { viz = null; }
      if (!viz || viz.id !== dona || !viz.catalogo || typeof viz.catalogo.definirCaixa !== 'function') { json(res, 409, { ok: false, erro: 'esse produto é de outra empresa, e ela não divide o galpão com esta — nada foi gravado' }); return true; }
      try { r = viz.catalogo.definirCaixa(body.sku, body.parte, dados, quem, agora()); } catch (e) { r = { ok: false, st: 500, erro: 'não deu pra gravar na outra empresa (' + String((e && e.message) || e).slice(0, 120) + ') — nada foi gravado' }; }
    } else r = PVC.definir(CACHE_DIR, body.sku, body.parte, dados, quem, agora());
    if (!r || !r.ok) { json(res, (r && r.st) || 400, { ok: false, erro: (r && r.erro) || 'não gravou' }); return true; }
    json(res, 200, Object.assign({ ok: true, sku: r.sku, parte: r.parte, caixa: enxuta(r.caixa) }, r.igual ? { igual: true } : {}));
    return true;
  }

  return async function rotasProdutoVolumes(req, res, urlObj, method) {
    if (urlObj && urlObj.pathname === ROTA_CAIXA) return caixa(req, res, method);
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
