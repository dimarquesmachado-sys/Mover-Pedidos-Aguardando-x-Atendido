'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-margem-produto.js — A MARGEM DE CONTRIBUIÇÃO DE UM PRODUTO NUM PREÇO (25/12/2026)

   O passo 3 da calculadora da Esteira (o dono, 24/12/2026: "lá mesmo mostrasse a MC em R$ e %"). A conta é de
   lib/margem-do-produto; aqui a rota junta o que é DA EMPRESA e só lê:
       · o custo: o do dashboard (o vigente hoje; sem faixa, o atual do `_custos.json`); sem ele, o "Preço de custo" da planilha
       de produtos do Bling; o kit novo, sem nenhum dos dois: a soma dos componentes (lib/checkout/custo-do-kit-na-hora);
     · o peso: o "Peso bruto (Kg)" da planilha de produtos do Bling guardada (lib/galpao-catalogo) — sem gastar cota do Bling;
     · a alíquota do mês: `_config-fiscal.json` (lib/agente-preco-margem);
     · o Mercado Livre: o GET com o token da loja (anúncio do SKU, tarifa no preço, reputação).

     GET <prefixo>/margem-do-produto?sku=…[&ml=100][&shopee=90][&tiktok=80][&magalu=120][&amazon=110]      (só o admin)
       → { ok, empresa, sku, custo: { valor, fonte }, peso_g: { valor, fonte }, aliquota: { valor, fonte, mes }, canais: { … } }
     GET <prefixo>/preco-pela-margem?sku=&alvo=30[&em=rs]&canais=ml,shopee,tiktok,magalu,amazon[&custo=…]   (só o admin) → o menor preço ,90 que dá esse lucro (% ou R$), e o De
     GET <prefixo>/custo-do-produto?sku=…   (só o admin) → { ok, empresa, sku, custo: { valor, fonte } | { valor: null, motivo } } — o mesmo custo das duas acima (a coluna Custo da grade)
     GET <prefixo>/categorias-ml[?novo=1]   (só o admin) → { ok, categorias: [{ id, loja, nome, codigo }] } | { ok: false, erro }
     Cada canal: { ok, preco, mc, mc_pct, componentes, nao_inclui, avisos } ou { ok: false, falta: [...] } — nunca um
     número pela metade. O ML traz `classico` e `premium`. Nenhum dado de cliente, nenhuma credencial.
   ═══════════════════════════════════════════════════════════════════════════════ */
const MARGEM = require('../margem-do-produto');
const { mesSP } = require('../agente-preco-margem'), IMPOSTO = require('./imposto-medio');
const CATALOGO = require('../galpao-catalogo');
const { condicoesDaLoja } = require('../magalu-margem');
const { doMes } = require('../magalu-apuracao');
const { alvoOk } = require('../preco-pela-margem');
const { motoboyDe } = require('../margem-no-flex');
const { criarCofre } = require('../magalu-financeiro-cofre');
const CATEGORIAS = require('./categorias-ml-bling');
const KIT = require('./custo-do-kit-na-hora');

const ML = 'https://api.mercadolibre.com';
const PRAZO_MS = 12000;
const CANAIS = ['ml', 'shopee', 'tiktok', 'magalu', 'amazon'];
const semAcento = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/* "1,250" / "1.250,5" / 1.25 → número (> 0) | null */
function numeroBr(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  const s = String(v).trim();
  const n = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/* "falta custo" vira "falta custo (o componente X do kit está sem custo…)": a grade mostra o texto da falta como vem */
function dizerPorque(x, motivo) {
  if (!x || typeof x !== 'object') return;
  if (Array.isArray(x.falta)) x.falta = x.falta.map((f) => (f === 'custo' ? 'custo (' + motivo + ')' : f));
  for (const k of Object.keys(x)) if (k !== 'falta') dizerPorque(x[k], motivo);
}

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-margem-produto: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o;
  const ROTA = PREFIXO + '/margem-do-produto', ROTA_CATEGORIAS = PREFIXO + '/categorias-ml', ROTA_PRECO = PREFIXO + '/preco-pela-margem', ROTA_CUSTO = PREFIXO + '/custo-do-produto';
  const agora = o.agora || (() => Date.now());
  const prazoMs = Number(o.prazoMs) > 0 ? Number(o.prazoMs) : PRAZO_MS;
  const categorias = CATEGORIAS.criarGuarda(agora), kit = KIT.criar({ agora, prazoMs: o.prazoDoKitMs });
  let calc = null, ficha = {};
  try { ficha = require('./config-empresa').configCheckout(EMPRESA); } catch (e) { ficha = {}; }
  const seguroShopee = ficha.seguroShopee === true;
  /* o que é da loja no Magalu (contrato, tarifa, nível do mês), medido no cofre do financeiro. O percentual do contrato é o da ficha da empresa
     (config-empresa › magaluPct); sem ele e com o cofre vazio ou ilegível, a calculadora diz o que falta, não presume */
  function lojaMagalu(D, hoje) {
    const contrato = ficha.magaluPct || null, mes = hoje.slice(0, 7); let c = {};
    try { c = condicoesDaLoja((D.cofreMagalu || criarCofre()).registros(EMPRESA), hoje); } catch (e) { c = {}; }
    /* sem venda DESTE mês que mostre o nível, a apuração que a Toolbox leu no Magalu (o dono, 25/12: "tem q ver do momento atual ali") */
    const ap = c.nivel && c.nivel.mes === mes ? null : doMes(D, mes);
    return Object.assign({}, c, ap ? { nivel: { valor: ap.desconto, mes, apurada_em: ap.apurada_em } } : {}, { contrato });
  }
  /* o motoboy da loja por marketplace (⚙️ do dashboard) — a conta do Flex */
  function motoboys(D) {
    let f = null; try { f = typeof D.readJson === 'function' ? (D.readJson(require('path').join(D.CACHE_DIR, '_config-fiscal.json'), {}) || {}).flex : null; } catch (e) { f = null; }
    return { ml: motoboyDe(f, 'ml'), shopee: motoboyDe(f, 'shopee'), magalu: motoboyDe(f, 'magalu') };
  }

  /* o GET no ML com o token da loja → { corpo } | { erro } */
  function pedirML(D) {
    const fetch = D.fetch || globalThis.fetch;
    return async (caminho) => {
      /* (Codex, #1777) a renovação do token do ML não tem prazo de propósito (lib/fiscal/ml-token-manager: o token
         rodado ainda precisa ser gravado) — quem ESPERA aqui tem: passou do prazo, este pedido falha e a renovação
         segue no fundo */
      let token = null, relogio = null;
      try {
        token = typeof D.garantirTokenML !== 'function' ? null : await Promise.race([
          Promise.resolve().then(() => D.garantirTokenML()),
          new Promise((_, nao) => { relogio = setTimeout(() => nao(new Error('a renovação do token não respondeu no prazo')), prazoMs); })]);
      } catch (e) { return { erro: 'o acesso ao Mercado Livre não está disponível (' + String((e && e.message) || e).slice(0, 100) + ')' }; }
      finally { if (relogio) clearTimeout(relogio); }
      if (!token) return { erro: 'esta loja está sem acesso ao Mercado Livre agora' };
      let r;
      try { r = await fetch(ML + caminho, { method: 'GET', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(prazoMs) }); }
      catch (e) { return { erro: 'o Mercado Livre não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }; }
      if (!r || !r.ok) return { erro: 'o Mercado Livre respondeu HTTP ' + (r ? r.status : '?') };
      let d = null; try { d = await r.json(); } catch (e) { d = null; }
      return d && typeof d === 'object' ? { corpo: d } : { erro: 'o Mercado Livre respondeu sem JSON' };
    };
  }

  /* (Codex, #1777) a linha do SKU na planilha de produtos — pelo CÓDIGO, nunca pelo ID do Bling: o `produto()` do catálogo
     procura o ID antes do código, e o SKU "123" devolveria o produto de ID 123 (outro produto: outro peso, outro custo).
     → { linha, exportada_em } | { motivo } */
  function linhaDoSku(D, sku) {
    let t = null;
    try { t = CATALOGO.ler(D.CACHE_DIR); } catch (e) { t = null; }
    if (!t || !t.ok) return { motivo: 'a planilha de produtos do Bling não pôde ser lida' };
    const iCod = t.colunas.map(semAcento).indexOf('codigo'), K = sku.toUpperCase();
    const ids = iCod < 0 ? [] : Object.keys(t.produtos).filter((id) => { const y = t.produtos[id]; return y && Array.isArray(y.v) && String(y.v[iCod] == null ? '' : y.v[iCod]).trim().toUpperCase() === K; });
    if (!ids.length) return { motivo: 'o SKU não está na planilha de produtos do Bling guardada (⚙️ Configurações do WMS)' };
    if (ids.length > 1) return { motivo: 'há ' + ids.length + ' produtos com este código na planilha de produtos do Bling — não sei qual é' };
    const y = t.produtos[ids[0]], linha = {};
    t.colunas.forEach((c, k) => { if (y.v[k] != null) linha[semAcento(c)] = y.v[k]; });
    return { linha, exportada_em: Number(y.em) > 0 ? new Date(Number(y.em)).toISOString().slice(0, 10) : null };
  }

  /* o custo do dashboard pro SKU: o vigente hoje (a linha do tempo); sem faixa, o atual — o `_custos.json` JUNTO dos custos
     lançados à mão e do de-para (`comCustosManuais`, a mesma junção que o dashboard e o histórico usam) → { valor, fonte } | null */
  function mapaDeCustos(D) {
    let mapa = null;
    try {
      mapa = typeof D.readJson === 'function' ? (D.readJson(require('path').join(D.CACHE_DIR, '_custos.json'), {}) || {}) : {};
      if (typeof D.comCustosManuais === 'function') mapa = D.comCustosManuais(mapa) || mapa;
    } catch (e) { mapa = null; }
    return mapa;
  }
  const doisDec = (c) => c && { valor: Math.round(c.valor * 100) / 100, fonte: c.fonte };
  /* sem arredondar: o componente de R$ 0,0375 vezes 100 é R$ 3,75, não R$ 4,00 */
  function custoDoDashboard(D, sku, hoje, lido) {
    let c = null;
    try { c = typeof D.custoVigenteEm === 'function' ? D.custoVigenteEm(sku, hoje) : null; } catch (e) { c = null; }
    if (numeroBr(c) != null) return { valor: numeroBr(c), fonte: 'o custo do dashboard, hoje' };
    const mapa = lido || mapaDeCustos(D);
    if (!mapa || typeof mapa !== 'object') return null;
    const chave = Object.prototype.hasOwnProperty.call(mapa, sku) ? sku : Object.keys(mapa).find((k) => String(k).toUpperCase() === sku.toUpperCase());
    const reg = chave != null ? mapa[chave] : null;
    if (!reg || numeroBr(reg.custo) == null) return null;
    return { valor: numeroBr(reg.custo), fonte: reg.manual ? 'o custo lançado à mão no dashboard' : (reg.depara_de ? 'o custo atual do dashboard (do ' + reg.depara_de + ', pelo de-para)' : 'o custo atual do dashboard') };
  }

  /* o custo e o peso do SKU, com a fonte de cada um (o que não há fica nulo, com o porquê) */
  function doCadastro(D, sku, hoje) {
    let custo = doisDec(custoDoDashboard(D, sku, hoje)) || { valor: null, fonte: null };
    const peso = { valor: null, fonte: null };
    const p = linhaDoSku(D, sku);
    const quando = p.exportada_em ? ' (exportada em ' + p.exportada_em + ')' : '';
    if (p.linha) {
      if (custo.valor == null && numeroBr(p.linha['preco de custo']) != null) custo = { valor: Math.round(numeroBr(p.linha['preco de custo']) * 100) / 100, fonte: 'o Preço de custo da planilha de produtos do Bling' + quando };
      const kg = numeroBr(p.linha['peso bruto (kg)']);
      if (kg != null) { peso.valor = Math.round(kg * 1000); peso.fonte = 'o Peso bruto da planilha de produtos do Bling' + quando; }
      else peso.motivo = 'o produto está sem o Peso bruto no Bling';
    } else peso.motivo = p.motivo;
    if (custo.valor == null) custo.motivo = 'sem custo no dashboard nem na planilha de produtos do Bling';
    /* o NOME do produto (a coluna Descrição da planilha): sem anúncio no ML, é por ele que o ML prevê a categoria */
    const nome = p.linha && typeof p.linha.descricao === 'string' ? p.linha.descricao.trim() : '';
    return { custo, peso, nome };
  }

  async function custoDoKit(D, sku, hoje, cad) {
    if (cad.custo.valor != null) return;
    const mapa = mapaDeCustos(D) || {}, c = await kit.deSku({ sku, blingGet: D.blingGet, banco: mapa, custoDe: (s) => (custoDoDashboard(D, s, hoje, mapa) || {}).valor });
    if (c && c.valor > 0) cad.custo = { valor: c.valor, fonte: c.fonte }; else if (c && c.motivo) Object.assign(cad.custo, { motivo: c.motivo, do_kit: true });
  }

  return async function rotaMargemProduto(req, res, p, method, urlObj) {
    if (p !== ROTA && p !== ROTA_CATEGORIAS && p !== ROTA_PRECO && p !== ROTA_CUSTO) return false;
    const D = o.deps() || {};
    const k = lerChaveAdmin(req, urlObj);
    const s = validarSessao(req.headers && req.headers.cookie);
    const admin = (process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s));
    if (!admin) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'a margem do produto: só GET' }); return true; }
    const q = urlObj.searchParams;
    if (p === ROTA_CATEGORIAS) {   /* os vínculos de categoria com o Mercado Livre (lib/checkout/categorias-ml-bling) */
      const c = await categorias(D.blingGet, q.get('novo') === '1', o.categoriasOpc);
      json(res, 200, Object.assign({ empresa: EMPRESA }, c)); return true;
    }
    const sku = String(q.get('sku') || '').trim();
    if (!sku || sku.length > 80) { json(res, 400, { ok: false, erro: 'passe &sku= (o código do produto)' }); return true; }
    const precos = {}, canais = String(q.get('canais') || '').split(',').filter((c) => CANAIS.includes(c));
    for (const c of CANAIS) if (q.get(c) != null && q.get(c) !== '') precos[c] = q.get(c);
    if (p === ROTA_PRECO && (alvoOk(q.get('alvo'), q.get('em') || 'pct') == null || !canais.length)) { json(res, 400, { ok: false, erro: 'passe &alvo= (o lucro em %, de 1 a 99; com &em=rs, em reais por unidade) e &canais=ml,shopee,tiktok,magalu,amazon' }); return true; }
    if (p === ROTA && !Object.keys(precos).length) { json(res, 400, { ok: false, erro: 'passe o preço de pelo menos um canal: &ml= &shopee= &tiktok= &magalu= &amazon=' }); return true; }
    const hoje = new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    if (p === ROTA_CUSTO) {
      const c = doCadastro(D, sku, hoje); await custoDoKit(D, sku, hoje, c);
      json(res, 200, { ok: true, empresa: EMPRESA, sku, custo: c.custo.valor != null ? { valor: c.custo.valor, fonte: c.custo.fonte } : { valor: null, motivo: c.custo.motivo } }); return true;
    }
    const mes = mesSP(agora());
    /* 25/12/2026 — o dono: "O Imposto a gente tem no dashboard e dá pra usar o do último mês salvo". Sem a alíquota do mês
       lançada (todo dia 1º é assim), vale a do mês mais recente que tem — até 12 meses pra trás — e a resposta DIZ de
       qual mês veio. Sem nenhuma, falta (não há número). 01/01/2027: no Lucro Presumido, a média dos estados pra onde a loja vende, e no Flex o de
       SP (./imposto-medio) */
    const al = IMPOSTO.deAgora(D.CACHE_DIR, agora()), mesDaAliquota = al.mes || mes, presumido = IMPOSTO.emPalavras(al);
    const cad = doCadastro(D, sku, hoje);
    /* 25/12/2026 (Toolbox 2.1.40) — a grade manda o que leu AGORA no cadastro do Bling: o produto novo não está na planilha
       guardada aqui, e saía sem custo e sem peso. O custo do dashboard continua mandando (é o que o dono acerta lá); o do
       cadastro só cobre a falta. O peso e o nome do cadastro são mais novos que os da planilha: valem eles. */
    const custoQ = numeroBr(q.get('custo')), pesoQ = numeroBr(q.get('peso_g')), nomeQ = String(q.get('nome') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (cad.custo.valor == null && custoQ != null && custoQ < 1e6) cad.custo = { valor: Math.round(custoQ * 100) / 100, fonte: 'o custo do fornecedor no cadastro do Bling' };
    /* 28/12: o kit novo não tem custo em lugar nenhum, os componentes têm */
    await custoDoKit(D, sku, hoje, cad);
    if (pesoQ != null && pesoQ >= 1 && pesoQ < 1e6) cad.peso = { valor: Math.round(pesoQ), fonte: 'o Peso bruto do cadastro do Bling' };
    if (nomeQ) cad.nome = nomeQ;
    /* &categoria_ml=MLB1234 — a categoria do ML marcada no cadastro do produto (quem pergunta a conhece): só vale pro produto
       SEM anúncio; com anúncio, a categoria é a do anúncio. Torta = recusada (não se faz conta com categoria inventada). */
    const catML = q.get('categoria_ml');
    if (catML != null && catML !== '' && !/^[A-Z]{3}\d{1,12}$/.test(catML)) { json(res, 400, { ok: false, erro: 'a &categoria_ml= é o código da categoria no Mercado Livre (ex.: MLB1234)' }); return true; }
    if (!calc) calc = MARGEM.criar({ pedirML: typeof D.garantirTokenML === 'function' ? pedirML(D) : null, agora });
    let r;
    const dados = { sku, titulo: cad.nome, categoriaML: catML, custo: cad.custo.valor, pesoG: cad.peso.valor, aliquota: al, dia: hoje,
      seguroShopee, amazonVantagens: ficha.amazonVantagens, cm3: numeroBr(q.get('cm3')), lojaMagalu: precos.magalu != null || (p === ROTA_PRECO && canais.includes('magalu')) ? lojaMagalu(D, hoje) : null,
      magaluCom50: q.get('magalu50') === '1' };   /* 28/12: a Esteira conta com os 50% de desconto no frete do Magalu */
    try { r = p === ROTA_PRECO ? await calc.precoPelaMargem(Object.assign({ alvo: q.get('alvo'), em: q.get('em') || 'pct', canais }, dados)) : await calc.doProduto(Object.assign({ precos, motoboy: motoboys(D) }, dados)); }
    catch (e) { json(res, 200, { ok: false, empresa: EMPRESA, sku, erro: 'a conta não fechou (' + String((e && e.message) || e).slice(0, 120) + ')' }); return true; }
    if (cad.custo.do_kit) dizerPorque(r.canais, cad.custo.motivo);
    delete cad.custo.do_kit; json(res, 200, { ok: true, empresa: EMPRESA, sku, custo: cad.custo, peso_g: cad.peso, aliquota: Object.assign({ valor: al.valor, fonte: al.fonte, mes }, al.valor != null && mesDaAliquota !== mes ? { usada_de: mesDaAliquota, aviso: 'a alíquota de ' + mes + ' não foi lançada: usei a de ' + mesDaAliquota } : presumido ? { aviso: presumido, no_flex: al.no_flex } : {}), canais: r.canais, em: r.em,
      leia: 'A margem de contribuição de UMA unidade no preço pedido: preço − custo − tarifa do canal − frete do envio pelo marketplace − imposto (o do mês; no Lucro Presumido, a média dos estados pra onde a loja vende e, no Flex, o de SP). "falta" diz o que impediu a conta (aí não há número). "nao_inclui" diz o que fica de fora: afiliado, campanha, cupom e Ads. "flex" (Mercado Livre, Shopee e Magalu) é o lucro se quem entrega é o motoboy da loja: dois números = de … a …, conforme a distância. "sem50" (Magalu, com &magalu50=1): a conta principal usa os 50% de desconto no frete, e aqui vai o lucro com o frete que a loja paga. "full" (Amazon) é o lucro se a peça está no FBA. "sem_anuncio": o SKU ainda não tem anúncio no ML — a categoria é a do cadastro (&categoria_ml=) ou a que o ML PREVÊ pelo nome do produto ("categoria_prevista": confira).' });
    return true;
  };
}

module.exports = { criar, numeroBr };
