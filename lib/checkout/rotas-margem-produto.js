'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-margem-produto.js — A MARGEM DE CONTRIBUIÇÃO DE UM PRODUTO NUM PREÇO (25/12/2026)

   O passo 3 da calculadora da Esteira (o dono, 24/12/2026: "lá mesmo mostrasse a MC em R$ e %"). A conta é de
   lib/margem-do-produto; aqui a rota junta o que é DA EMPRESA e só lê:
       · o custo: o do dashboard (o vigente hoje; sem faixa, o atual do `_custos.json`); sem ele, o "Preço de custo" da planilha
       de produtos do Bling;
     · o peso: o "Peso bruto (Kg)" da planilha de produtos do Bling guardada (lib/galpao-catalogo) — sem gastar cota do Bling;
     · a alíquota do mês: `_config-fiscal.json` (lib/agente-preco-margem);
     · o Mercado Livre: o GET com o token da loja (anúncio do SKU, tarifa no preço, reputação).

     GET <prefixo>/margem-do-produto?sku=…[&ml=100][&shopee=90][&tiktok=80][&magalu=120]      (só o admin)
       → { ok, empresa, sku, custo: { valor, fonte }, peso_g: { valor, fonte }, aliquota: { valor, fonte, mes }, canais: { … } }
     Cada canal: { ok, preco, mc, mc_pct, componentes, nao_inclui, avisos } ou { ok: false, falta: [...] } — nunca um
     número pela metade. O ML traz `classico` e `premium`. Nenhum dado de cliente, nenhuma credencial.
   ═══════════════════════════════════════════════════════════════════════════════ */
const MARGEM = require('../margem-do-produto');
const { lerAliquota, mesSP } = require('../agente-preco-margem');
const CATALOGO = require('../galpao-catalogo');

const ML = 'https://api.mercadolibre.com';
const PRAZO_MS = 12000;
const CANAIS = ['ml', 'shopee', 'tiktok', 'magalu'];
const semAcento = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/* "1,250" / "1.250,5" / 1.25 → número (> 0) | null */
function numeroBr(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  const s = String(v).trim();
  const n = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-margem-produto: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o;
  const ROTA = PREFIXO + '/margem-do-produto';
  const agora = o.agora || (() => Date.now());
  let calc = null;

  /* o GET no ML com o token da loja → { corpo } | { erro } */
  function pedirML(D) {
    const fetch = D.fetch || globalThis.fetch;
    return async (caminho) => {
      let token = null;
      try { token = typeof D.garantirTokenML === 'function' ? await D.garantirTokenML() : null; }
      catch (e) { return { erro: 'o acesso ao Mercado Livre não está disponível (' + String((e && e.message) || e).slice(0, 100) + ')' }; }
      if (!token) return { erro: 'esta loja está sem acesso ao Mercado Livre agora' };
      let r;
      try { r = await fetch(ML + caminho, { method: 'GET', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(PRAZO_MS) }); }
      catch (e) { return { erro: 'o Mercado Livre não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }; }
      if (!r || !r.ok) return { erro: 'o Mercado Livre respondeu HTTP ' + (r ? r.status : '?') };
      let d = null; try { d = await r.json(); } catch (e) { d = null; }
      return d && typeof d === 'object' ? { corpo: d } : { erro: 'o Mercado Livre respondeu sem JSON' };
    };
  }

  /* o custo e o peso do SKU, com a fonte de cada um (o que não há fica nulo, com o porquê) */
  function doCadastro(D, sku, hoje) {
    let custo = { valor: null, fonte: null }, peso = { valor: null, fonte: null };
    let c = null;
    try { c = typeof D.custoVigenteEm === 'function' ? D.custoVigenteEm(sku, hoje) : null; } catch (e) { c = null; }
    if (numeroBr(c) != null) custo = { valor: Math.round(numeroBr(c) * 100) / 100, fonte: 'o custo do dashboard, hoje' };
    if (custo.valor == null) {   /* sem faixa na linha do tempo que cubra hoje: o custo atual do dashboard (`_custos.json`), como o histórico faz */
      let atual = null;
      try { const cc = typeof D.readJson === 'function' ? D.readJson(require('path').join(D.CACHE_DIR, '_custos.json'), {}) : {}; atual = cc && cc[sku] ? cc[sku].custo : null; } catch (e) { atual = null; }
      if (numeroBr(atual) != null) custo = { valor: Math.round(numeroBr(atual) * 100) / 100, fonte: 'o custo atual do dashboard' };
    }
    let p = null;
    try { p = CATALOGO.produto(D.CACHE_DIR, sku); } catch (e) { p = { ok: false, erro: String((e && e.message) || e) }; }
    const linha = p && p.ok && p.produto ? p.produto : null;
    const col = (nome) => { if (!linha) return null; const k = Object.keys(linha).find((x) => semAcento(x) === nome); return k ? linha[k] : null; };
    if (custo.valor == null && numeroBr(col('preco de custo')) != null) custo = { valor: Math.round(numeroBr(col('preco de custo')) * 100) / 100, fonte: 'o Preço de custo da planilha de produtos do Bling' + (p.exportada_em ? ' (exportada em ' + String(p.exportada_em).slice(0, 10) + ')' : '') };
    const kg = numeroBr(col('peso bruto (kg)'));
    if (kg != null) peso = { valor: Math.round(kg * 1000), fonte: 'o Peso bruto da planilha de produtos do Bling' + (p.exportada_em ? ' (exportada em ' + String(p.exportada_em).slice(0, 10) + ')' : '') };
    else peso.motivo = !p || !p.ok ? 'a planilha de produtos do Bling não pôde ser lida' : (!linha ? 'o SKU não está na planilha de produtos do Bling guardada (⚙️ Configurações do WMS)' : 'o produto está sem o Peso bruto no Bling');
    if (custo.valor == null) custo.motivo = 'sem custo no dashboard nem na planilha de produtos do Bling';
    return { custo, peso };
  }

  return async function rotaMargemProduto(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {};
    const k = lerChaveAdmin(req, urlObj);
    const s = validarSessao(req.headers && req.headers.cookie);
    const admin = (process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s));
    if (!admin) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'a margem do produto: só GET' }); return true; }
    const q = urlObj.searchParams;
    const sku = String(q.get('sku') || '').trim();
    if (!sku || sku.length > 80) { json(res, 400, { ok: false, erro: 'passe &sku= (o código do produto)' }); return true; }
    const precos = {};
    for (const c of CANAIS) if (q.get(c) != null && q.get(c) !== '') precos[c] = q.get(c);
    if (!Object.keys(precos).length) { json(res, 400, { ok: false, erro: 'passe o preço de pelo menos um canal: &ml= &shopee= &tiktok= &magalu=' }); return true; }
    const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const mes = mesSP(agora());
    const al = lerAliquota(D.CACHE_DIR, mes);
    const cad = doCadastro(D, sku, hoje);
    if (!calc) calc = MARGEM.criar({ pedirML: typeof D.garantirTokenML === 'function' ? pedirML(D) : null, agora });
    let r;
    try { r = await calc.doProduto({ sku, precos, custo: cad.custo.valor, pesoG: cad.peso.valor, aliquota: al, dia: hoje }); }
    catch (e) { json(res, 200, { ok: false, empresa: EMPRESA, sku, erro: 'a conta não fechou (' + String((e && e.message) || e).slice(0, 120) + ')' }); return true; }
    json(res, 200, { ok: true, empresa: EMPRESA, sku, custo: cad.custo, peso_g: cad.peso, aliquota: { valor: al.valor, fonte: al.fonte, mes }, canais: r.canais,
      leia: 'A margem de contribuição de UMA unidade no preço pedido: preço − custo − tarifa do canal − frete do envio pelo marketplace − imposto do mês. "falta" diz o que impediu a conta (aí não há número). "nao_inclui" diz o que fica de fora: afiliado, campanha, cupom, Ads e o motoboy do Flex.' });
    return true;
  };
}

module.exports = { criar, numeroBr };
