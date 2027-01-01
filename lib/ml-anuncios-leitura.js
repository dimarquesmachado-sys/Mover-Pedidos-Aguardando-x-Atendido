'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-anuncios-leitura.js — OS ANÚNCIOS ATIVOS DO ML, COM O QUE A MARGEM PRECISA (25/12/2026; docs/NORTE-INDICADORES-ML.md, passos 1 e 2).

   Uma foto por leitura: cada anúncio ativo com o preço de HOJE (com a promoção), o SKU, a categoria, o tipo (Clássico × Premium), a logística e
   a tarifa de venda que o PRÓPRIO ML responde naquele preço — nunca por média (o dono, 23/12: "se vc não fizer a lição de casa completa, vai nos
   trazer prejuízos!"). A conta é de lib/ml-anuncios-margem; aqui só se lê.

     GET /users/me                                         a conta, o site e a reputação (a tabela do frete depende dela)
     GET /users/{id}/items/search?status=active            os ids (até 1.000: acima disso a API pede outro jeito, e a leitura diz)
     GET /items/bulk?ids=…&attributes=body.…               20 por vez (com campos escolhidos a linha vem sem o status: vale o id do corpo)
     GET /items/{id}/sale_price?context=channel_marketplace   `amount` = o preço que o comprador paga; `regular_amount` = o cheio
     GET /sites/{site}/listing_prices?…                    a tarifa, uma vez por preço + tipo + categoria + logística (e a do Flex, no anúncio
                                                            que também entrega por ele: é outra, com uma fixa por unidade abaixo de R$ 79)

     GET /users/{id}/shipping_options/free?item_id=…&item_price=…&free_shipping=true   o frete que a loja paga (26/12, o dono: "no MLivre sabe-se de antemão, antes
                                                            de vender"): o valor e o peso cobrado. Sem `free_shipping` ele responde outro número (a sonda de
                                                            23/12). Só vale o que bate, no centavo, com a tabela oficial (`freteDoML`)

   E O PESO QUE O ML COBRA: pelas vendas, e pelo que ele responde do anúncio. O frete da venda real de 1 unidade, na coluna do preço dela, cai em UMA linha da tabela oficial
   (lib/ml-custo-envios). Medido na AMBTotal (25/11 a 24/12): 301 de 303 vendas batem no centavo, e cada SKU cai sempre na mesma faixa.
   São DUAS tabelas, a comum e a da categoria especial (o ML não diz na API qual é): iguais abaixo de R$ 79, diferentes daí pra cima. A venda de R$ 79
   ou mais prova qual vale pro SKU (`tabela`); só com venda mais barata não se sabe, e a margem num preço em que as duas diferem não sai (Codex #1833).

   REGRAS (as da leitura de Ads): só GET, com o token da empresa; pausa entre as chamadas; teto de chamadas; para no 1º erro que é da conta (sem
   foto pela metade). O anúncio que não respondeu fica na foto, dito. Só nas empresas de `AUTORIZADAS`; `ML_ANUNCIOS_LEITURA=desligada` desliga.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { transporteML } = require('./ads-coleta');
const EMPRESAS = require('./empresas');
const MLM = require('./ml-margem-no-preco');
const TABELA = require('./ml-custo-envios-tabela.json');

const PASTA = path.join('agentes-preco', 'anuncios-ml');
const AUTORIZADAS = ['ambtotal'];      /* o piloto (o dono): as outras entram quando ele mandar */
const TETO_CHAMADAS = 600, MAX_ANUNCIOS = 1000, POR_PAGINA = 100, POR_LOTE = 20, RETENCAO_DIAS = 396;
const PISO_FRETE_GRATIS = 79, METADE_ATE = 19;
const DIAS_DE_VENDA = 180, VENDAS_POR_SKU = 10;
const REPETIR_MS = 10 * 60000;         /* "ler agora" não relê antes disso */
const API = 'https://api.mercadolibre.com';
const ITEM = /^[A-Z]{3}\d{5,15}$/;
const CAMPOS = ['id', 'title', 'status', 'category_id', 'listing_type_id', 'shipping', 'thumbnail', 'seller_custom_field', 'attributes', 'variations', 'available_quantity', 'date_created'];
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const preco = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e6 ? Math.round(v * 100) / 100 : null);
const texto = (v, n) => (typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : null);

function autorizada(empresa) { const c = empresa ? EMPRESAS.canonico(String(empresa)) : null; return !!c && AUTORIZADAS.includes(c) && process.env.ML_ANUNCIOS_LEITURA !== 'desligada'; }

/* o SKU de cada coisa que o anúncio vende: das variações, se ele tem; senão, o do anúncio (o atributo; depois o campo antigo) */
function skusDe(b) {
  const de = (x) => { const a = (Array.isArray(x.attributes) ? x.attributes : []).find((y) => y && y.id === 'SELLER_SKU'); return texto(a && a.value_name, 80) || texto(x.seller_custom_field, 80); };
  const vs = Array.isArray(b.variations) ? b.variations.filter((v) => v && typeof v === 'object') : [];
  if (!vs.length) { const s = de(b); return { skus: s ? [s] : [], sem_sku: s ? 0 : 1 }; }
  const l = vs.map((v) => de(v) || (vs.length === 1 ? de(b) : null));
  return { skus: [...new Set(l.filter(Boolean))], sem_sku: l.filter((x) => !x).length };
}
function anuncioDe(b) {
  const s = b.shipping && typeof b.shipping === 'object' ? b.shipping : {}, k = skusDe(b);
  const nasceu = typeof b.date_created === 'string' ? Date.parse(b.date_created) : NaN;   /* 27/12: o anúncio novo tem outra tática (lib/ml-perfil-anuncio) */
  return { ...(isFinite(nasceu) ? { criado_em: diaSP(nasceu) } : {}), id: b.id, titulo: texto(b.title, 120), categoria: /^[A-Z]{3}\d+$/.test(String(b.category_id)) ? String(b.category_id) : null, tipo: texto(b.listing_type_id, 30),
    logistica: /^[a-z_]{2,30}$/.test(String(s.logistic_type)) ? String(s.logistic_type) : null, frete_gratis: typeof s.free_shipping === 'boolean' ? s.free_shipping : null,
    flex: Array.isArray(s.tags) ? s.tags.includes('self_service_in') : null, foto: /^https?:\/\/[a-z0-9.-]+\.mlstatic\.com\//.test(String(b.thumbnail)) ? String(b.thumbnail).replace(/^http:/, 'https:').slice(0, 200) : null, skus: k.skus, sem_sku: k.sem_sku,
    estoque: Number.isInteger(b.available_quantity) && b.available_quantity >= 0 ? b.available_quantity : null };   /* 26/12: o que está à venda no ML (no Full, o de lá) */
}

/* o peso cobrado de cada SKU, pelas vendas reais. linhas: as do histórico { numero_pedido, numero_loja, sku, quantidade, valor_produto, frete_vendedor, frete_fonte,
   canal, data_venda } · nivel: a reputação da conta → { SKU: { peso_g, vendas, de_acordo, tabela: 'comum' | 'especial' | null } } — só pedido de 1 unidade, com o frete real */
function pesosPelasVendas(linhas, nivel) {
  const rep = MLM.NIVEL_NA_TABELA[nivel], F = TABELA.faixas_de_preco, pedidos = new Map(), porSku = new Map(), out = {};
  if (!rep) return out;
  for (const l of linhas || []) {
    /* o frete tem que ser o de UM envio com 1 unidade. O pedido buscado direto no ML ("ML-…") pode trazer só a PARTE dele num envio dividido
       (lib/checkout/venda-direta-ml › fretesDoEnvio): fica fora. E o carrinho em vários pedidos divide o número da loja (o pacote) — Codex #1833 */
    if (!l || l.canal !== 'ml' || !l.numero_pedido || /^ML-/.test(String(l.numero_pedido))) continue;
    const k = String(l.numero_loja || l.numero_pedido), g = pedidos.get(k) || []; g.push(l); pedidos.set(k, g);
  }
  for (const g of pedidos.values()) {
    const l = g[0], v = Number(l.valor_produto), f = Math.round(Number(l.frete_vendedor) * 100);
    if (g.length !== 1 || !l.sku || Number(l.quantidade) !== 1 || l.frete_fonte !== 'real' || !(v > 0) || !(f > 0)) continue;
    /* abaixo de R$ 79 com o frete grátis rápido a venda paga a coluna de R$ 79 (a venda guardada não diz se foi): vale o peso que serve nas duas leituras
       ou só numa. E abaixo de R$ 19 o ML limita o frete à metade do preço: no limite, o valor não diz o peso (Codex #1833) */
    if (v < METADE_ATE && f >= Math.round(v * 50)) continue;
    const cols = [F.findIndex((x) => x == null || v <= x)]; if (v < PISO_FRETE_GRATIS) cols.push(F.findIndex((x) => PISO_FRETE_GRATIS <= x));
    const em = (t) => TABELA[t][rep].filter((x) => x[0] != null && cols.some((col) => Math.round(x[col + 1] * 100) === f)).map((x) => x[0]), c = em('comum'), e = em('especial'), cabe = [...new Set(c.concat(e))];
    if (cabe.length !== 1) continue;   /* não é um valor da tabela, ou é de mais de uma faixa: não diz o peso */
    const k = String(l.sku).trim().toUpperCase(), a = porSku.get(k) || []; a.push({ dia: String(l.data_venda || ''), g: Math.round(cabe[0] * 1000), t: c.length && e.length ? null : c.length ? 'comum' : 'especial' }); porSku.set(k, a);
  }
  for (const [k, a] of porSku) {
    const u = a.sort((x, y) => (x.dia < y.dia ? 1 : -1)).slice(0, VENDAS_POR_SKU), n = new Map();
    for (const x of u) n.set(x.g, (n.get(x.g) || 0) + 1);
    const [g, q] = [...n].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0];   /* a faixa que mais aparece nas últimas; empatou, a mais pesada */
    const ts = [...new Set(u.map((x) => x.t).filter(Boolean))];   /* as duas aparecem: não se sabe qual vale hoje */
    out[k] = { peso_g: g, vendas: u.length, de_acordo: q, tabela: ts.length === 1 ? ts[0] : null };
  }
  return out;
}

/** O frete que o ML responde pro anúncio, conferido com a tabela oficial. → { valor, peso_g, tabela } — `peso_g: null` = respondeu, mas não bate com a tabela · null = sem resposta que sirva */
function freteDoML(corpo, a, nivel) {
  const x = corpo && corpo.coverage && corpo.coverage.all_country, rep = MLM.NIVEL_NA_TABELA[nivel], F = TABELA.faixas_de_preco, coluna = (p) => F.findIndex((y) => y == null || p <= y);
  if (!x || !(typeof x.list_cost === 'number' && x.list_cost > 0) || (x.currency_id != null && x.currency_id !== 'BRL')) return null;
  const c = Math.round(x.list_cost * 100), nada = { valor: c / 100, peso_g: null, tabela: null }, g = typeof x.billable_weight === 'number' && x.billable_weight > 0 ? x.billable_weight : null;
  /* a MESMA coluna que a conta vai usar (lib/ml-custo-envios): quem oferece frete grátis abaixo de R$ 79 paga a de R$ 79, e o limite da metade do preço não vale pra ele (Codex #1974) */
  const rapido = a.frete_gratis === true && a.preco < PISO_FRETE_GRATIS, k = coluna(rapido ? PISO_FRETE_GRATIS : a.preco);
  if (!rep || (!rapido && a.preco < METADE_ATE && c >= Math.round(a.preco * 50))) return nada;   /* limitado à metade do preço: não diz o peso */
  const em = (t) => TABELA[t][rep].filter((l, i, q) => (g == null ? l[0] != null : i === q.findIndex((y) => y[0] == null || g <= y[0] * 1000)) && Math.round(l[k + 1] * 100) === c).map((l) => (g == null ? Math.round(l[0] * 1000) : g));
  const comum = em('comum'), especial = em('especial'), cabe = [...new Set(comum.concat(especial))];
  return cabe.length !== 1 ? nada : Object.assign({ valor: c / 100, peso_g: cabe[0], tabela: comum.length && especial.length ? null : comum.length ? 'comum' : 'especial' }, g == null ? {} : { exato: true });   /* exato: o ML disse o peso; sem ele, é onde a faixa termina */
}

/* 25/12 — a última venda de cada produto no ML (o dono: "Adiciona uma só informação … a data, dia/mes/ano"), dentro dos DIAS_DE_VENDA → { SKU: 'AAAA-MM-DD' } */
function ultimasVendas(linhas) {
  const u = {};
  for (const l of linhas || []) { const d = l && l.canal === 'ml' && l.sku ? String(l.data_venda || '').slice(0, 10) : '', k = d ? String(l.sku).trim().toUpperCase() : ''; if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !(u[k] >= d)) u[k] = d; }
  return u;
}

/* sem acesso, no limite ou fora do ar: insistir nos outros anúncios não adianta. 403 dentro do multiget é de um anúncio só */
const daConta = (st) => st == null || [401, 403, 429].includes(st) || st >= 500;
/* os dois lados dos R$ 79, onde mudam a tarifa do Flex e o frete: a resposta do ML num deles vale pra porcentagem dos preços do mesmo lado */
const BORDAS = [78.9, 79.9];
const chaveTarifa = (a, logistica) => [a.preco, a.tipo, a.categoria, logistica || a.logistica].join('|');
/* só o que a conta lê da resposta do listing_prices */
function tarifaDe(corpo, tipo) { const x = Array.isArray(corpo) ? corpo.find((y) => y && y.listing_type_id === tipo) : corpo, d = (x && x.sale_fee_details) || {}; return x ? { listing_type_id: x.listing_type_id, sale_fee_amount: x.sale_fee_amount, sale_fee_details: { percentage_fee: d.percentage_fee, fixed_fee: d.fixed_fee } } : null; }
/** Lê tudo e devolve a foto (sem gravar). o: { empresa, garantirTokenML, fetch, agora?, dorme?, pausaMs?, vendas(de, ate) → { ok, linhas } | { ok: false, erro } } */
async function ler(o) {
  const agora = typeof o.agora === 'number' ? o.agora : Date.now(), get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs });
  let chamadas = 0;
  const pedir = async (caminho) => {
    if (++chamadas > TETO_CHAMADAS) throw new Error('passou de ' + TETO_CHAMADAS + ' chamadas — parei');
    const r = await get({ metodo: 'GET', url: API + caminho });
    if (r.status === 200 && r.body && typeof r.body === 'object') return { corpo: r.body };
    if (daConta(r.status)) throw new Error('GET ' + caminho.split('?')[0] + ' respondeu ' + (r.status == null ? 'sem resposta' : r.status));
    return { erro: 'o ML respondeu ' + r.status };
  };
  const eu = (await pedir('/users/me')).corpo || {}, uid = /^\d+$/.test(String(eu.id)) ? String(eu.id) : null, site = /^[A-Z]{3}$/.test(String(eu.site_id)) ? String(eu.site_id) : null;
  if (!uid || !site) throw new Error('o ML não disse de quem é a conta');
  const nivel = eu.seller_reputation && typeof eu.seller_reputation.level_id === 'string' ? eu.seller_reputation.level_id : null;
  const ids = [];
  for (let off = 0, total = 1; off < total; off += POR_PAGINA) {
    const p = (await pedir('/users/' + uid + '/items/search?status=active&limit=' + POR_PAGINA + '&offset=' + off)).corpo;
    if (!p || !Array.isArray(p.results) || !p.paging || typeof p.paging.total !== 'number') throw new Error('a lista dos anúncios veio sem os ids ou sem o total');
    total = p.paging.total; if (total > MAX_ANUNCIOS) throw new Error(total + ' anúncios ativos: mais do que esta leitura alcança (' + MAX_ANUNCIOS + ')');
    if (!p.results.length && off < total) throw new Error('a lista dos anúncios parou em ' + ids.length + ' de ' + total);
    for (const x of p.results) if (ITEM.test(String(x)) && !ids.includes(x)) ids.push(x);
  }
  const anuncios = [], tarifas = {}, naoLidos = [];
  for (let i = 0; i < ids.length; i += POR_LOTE) {
    const lote = ids.slice(i, i + POR_LOTE), r = await pedir('/items/bulk?ids=' + lote.join(',') + '&attributes=' + CAMPOS.map((c) => 'body.' + c).join(',') + '&include_attributes=all');
    if (!Array.isArray(r.corpo)) throw new Error('o detalhe dos anúncios não veio (' + (r.erro || 'a resposta não é uma lista') + ')');
    /* o multiget responde 200 com o erro DENTRO da linha: o da conta para a leitura aqui também (Codex #1833) */
    const ruim = r.corpo.map((x) => Number(x && (x.status_code != null ? x.status_code : x.body && x.body.status))).find((st) => Number.isFinite(st) && st !== 403 && daConta(st));
    if (ruim) throw new Error('GET /items/bulk respondeu ' + ruim + ' pros anúncios');
    const porId = new Map(r.corpo.filter((x) => x && x.body && typeof x.body === 'object' && (x.status_code == null || x.status_code === 200)).map((x) => [x.body.id, x.body]));
    for (const id of lote) if (porId.has(id)) anuncios.push(anuncioDe(porId.get(id))); else naoLidos.push(id);
  }
  for (const a of anuncios) {
    const p = await pedir('/items/' + a.id + '/sale_price?context=channel_marketplace'), c = p.corpo || {};
    a.preco = c.currency_id == null || c.currency_id === 'BRL' ? preco(c.amount) : null; a.preco_cheio = preco(c.regular_amount);
    if (a.preco == null) { a.sem_preco = p.erro || 'a resposta veio sem o preço'; continue; }
    for (const logistica of a.flex === true && a.logistica !== 'self_service' ? [a.logistica, 'self_service'] : [a.logistica]) {
    const q = MLM.consultaDaTarifa({ site, categoria: a.categoria, tipo: a.tipo, preco: a.preco, logistica }), k = chaveTarifa(a, logistica);
    if (!q || k in tarifas) continue;
    tarifas[k] = tarifaDe((await pedir(q.caminho + '?' + q.consulta)).corpo, a.tipo);
    }
  }
  const hoje = diaSP(agora), v = await o.vendas(diaSP(agora - DIAS_DE_VENDA * 86400000), hoje);
  if (!v || !v.ok) throw new Error('as vendas não puderam ser lidas (' + ((v && v.erro) || 'sem resposta') + '): sem elas não há o peso cobrado');
  const pesos = pesosPelasVendas(v.linhas, nivel), fretes = {}; let frete_erro = null;
  /* o frete que o ML já diz de cada anúncio: primeiro os que nenhuma venda explica. Parou no meio? A foto vale com o que veio, e diz (as vendas cobrem os outros) */
  const semVenda = (a) => a.skus.some((s) => !pesos[s.toUpperCase()]);
  try {
    for (const a of anuncios.filter((x) => x.preco != null && MLM.LOGISTICAS_DA_TABELA[x.logistica]).sort((x, y) => semVenda(y) - semVenda(x))) {
      const r = await pedir('/users/' + uid + '/shipping_options/free?item_id=' + a.id + '&item_price=' + a.preco + '&free_shipping=' + (a.frete_gratis === true || a.preco >= PISO_FRETE_GRATIS) + '&verbose=true');
      fretes[a.id] = freteDoML(r.corpo, a, nivel);
    }
  } catch (e) { frete_erro = String((e && e.message) || e).slice(0, 200); }
  return { dia: hoje, lido_em: new Date(agora).toISOString(), site, nivel, chamadas, anuncios, tarifas, pesos, fretes, frete_erro, ultimas: ultimasVendas(v.linhas), nao_lidos: naoLidos };
}

const dirDe = (cache) => path.join(cache, PASTA);
function gravar(arq, x) { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(x)); fs.renameSync(arq + '.tmp', arq); }
/** A última foto e a última tentativa → { foto | null, tentativa: { inicio, erro } | null } */
function estado(cache) {
  const ler1 = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dirDe(cache), f), 'utf8')); } catch (e) { return null; } };
  let l = []; try { l = fs.readdirSync(dirDe(cache)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse(); } catch (e) { l = []; }
  let foto = null; for (const f of l) { const x = ler1(f); if (x && Array.isArray(x.anuncios) && x.tarifas && x.pesos) { foto = x; break; } }
  return { foto, tentativa: ler1('_tentativa.json') };
}
/** A última leitura foi cortada no meio (o serviço reiniciou): começou, não disse erro e não deixou foto. Quem pede de novo não espera (26/12) */
function cortada(cache) { const e = estado(cache), t = e.tentativa; return !!t && !t.erro && !rodando(cache) && (t.aberta === true || !(e.foto && Date.parse(e.foto.lido_em) >= Date.parse(t.inicio))); }
/* 01/01/2027: o "Ler agora" das 10:17 morreu num deploy e, seis horas depois, a aba Margem ainda era a das 05:12. O dono (26/12): "se cair ou tiver deploy reinicia automático". Depois do reinício ela recomeça sozinha
   (lib/checkout/noturna-empresa › retomar, a cada 10 minutos), do começo: as chamadas são poucas. No máximo 3 vezes, e só a de até 12 horas: a mais velha a madrugada refaz. `aberta`: a tentativa que ainda não
   chegou ao fim. A foto é gravada ANTES do atacado e das propostas, então a data dela não prova que acabou */
const RETOMAR_ATE_MS = 12 * 3600000, MAX_RETOMADAS = 3;
function vaiRetomar(cache, agora) { const t = estado(cache).tentativa, idade = (agora == null ? Date.now() : agora) - Date.parse((t || {}).pedida_em || (t || {}).inicio); return cortada(cache) && idade >= 0 && idade < RETOMAR_ATE_MS && (t.retomadas || 0) < MAX_RETOMADAS; }
/** Recomeça a cortada. Devolve a promessa da leitura, ou null (nada pra retomar). o: o mesmo de fotoDoDia */
function retomar(o) {
  if (!autorizada(o.empresa) || !vaiRetomar(o.CACHE_DIR, o.agora)) return null;
  const t = estado(o.CACHE_DIR).tentativa; return fotoDoDia(Object.assign({}, o, { retomada: { retomadas: (t.retomadas || 0) + 1, pedida_em: t.pedida_em || t.inicio } }));
}
const _rodando = new Set();
const rodando = (cache) => _rodando.has(cache);
/** A foto do dia e, depois dela, o diário (as visitas e as vendas de cada anúncio: lib/ml-diario). O diário falhar não derruba a foto: a tela dele diz o erro. */
async function fotoDoDia(o) {
  const texto = await soAFoto(o), DIARIO = require('./ml-diario'), f = estado(o.CACHE_DIR).foto;
  const historico = o.historico || ((de, ate) => require('./galpao-vendas').lerVendas({ empresa: require('./checkout/config-empresa').configCheckout(o.empresa).loja, de, ate, campos: ['canal', 'numero_loja', 'sku', 'quantidade', 'margem'] }));
  /* o Ads de ontem ainda não fechou: o relatório usa o parcial (três chamadas). Sem ele, o gasto fica "sem dado" e entra quando o ML fechar */
  const relatorio = async () => { try { await require('./ads-coleta').lerParciais(o); } catch (e) { console.error('[' + o.empresa + ' Ads de ontem] ✗ ' + ((e && e.message) || e)); } try { return ' | ' + await require('./ml-relatorio-dia').gerar({ CACHE_DIR: o.CACHE_DIR, agora: typeof o.agora === 'number' ? o.agora : undefined }); } catch (e) { console.error('[' + o.empresa + ' relatório do dia] ✗ ' + ((e && e.stack) || e)); return ' | relatório: ' + String((e && e.message) || e).slice(0, 200); } };
  try { return texto + ' | diário ' + await DIARIO.ler(Object.assign({}, o, { historico, anuncios: f.anuncios.map((a) => a.id) })) + await relatorio(); } catch (e) { console.error('[' + o.empresa + ' diário dos anúncios] ✗ ' + ((e && e.message) || e)); return texto + ' | diário: ' + String((e && e.message) || e).slice(0, 200) + await relatorio(); }
}
/** Lê e grava a foto do dia (a última do dia vence) → o texto. Lança se não leu; a foto anterior fica. */
async function soAFoto(o) {
  if (!autorizada(o.empresa)) throw new Error('a leitura dos anúncios não está liberada pra esta empresa');
  if (rodando(o.CACHE_DIR)) throw new Error('a leitura já está rodando');
  o = Object.assign({}, o, { fetch: require('./ml-insiste').insistir({ fetch: o.fetch, dorme: o.dorme }) });   /* 30/12: um 502 parou a leitura do atacado e as propostas sumiram. Aqui tudo é consulta */
  const agora = typeof o.agora === 'number' ? o.agora : Date.now(), dir = dirDe(o.CACHE_DIR), marcar = (erro, aberta) => gravar(path.join(dir, '_tentativa.json'), Object.assign({ inicio: new Date(agora).toISOString(), erro }, aberta && { aberta: true }, o.retomada));
  _rodando.add(o.CACHE_DIR);
  try {
    marcar(null, true);
    const f = await ler(Object.assign({ vendas: (de, ate) => require('./galpao-vendas').lerVendas({ empresa: require('./checkout/config-empresa').configCheckout(o.empresa).loja, de, ate, campos: ['numero_pedido', 'numero_loja', 'sku', 'quantidade', 'valor_produto', 'frete_vendedor', 'frete_fonte', 'canal', 'data_venda'] }) }, o, { agora }));
    gravar(path.join(dir, f.dia + '.json'), f);
    /* 27/12: o preço de atacado de cada anúncio (lib/ml-atacado-leitura). Parar no meio não derruba a leitura: a foto diz */
    f.chamadas += await require('./ml-atacado-leitura').completar(Object.assign({}, o, { foto: f, agora, gravar: () => gravar(path.join(dir, f.dia + '.json'), f) }));
    /* 27/12: o atacado que o ML recomenda (lib/ml-atacado-recomendado), só consulta */
    f.chamadas += await require('./ml-atacado-recomendado').completar(Object.assign({}, o, { foto: f, gravar: () => gravar(path.join(dir, f.dia + '.json'), f) }));
    /* 27/12: com a foto nova, o Vendedor Piloto em simulação refaz as propostas. Antes, a tarifa que o ML cobra nos preços que ele vai propor. Falhar aqui não derruba a leitura */
    try { const V = require('./vendedor-simulacao'); if (V.autorizada(o.empresa)) { const ctx = { empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: (a, pad) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return pad; } }, agora: typeof o.agora === 'number' ? o.agora : undefined };
      f.chamadas += await require('./ml-tarifas-do-preco-novo').completar(Object.assign({}, o, ctx, { foto: f, gravar: () => gravar(path.join(dir, f.dia + '.json'), f), propostas: () => { const s = V.pensar(ctx); return s.propostas.concat(s.conferir); } })); V.rodar(ctx); } } catch (e) { console.error('[' + o.empresa + ' vendedor em simulação] ✗ ' + ((e && e.message) || e)); }
    const corte = diaSP(agora - RETENCAO_DIAS * 86400000);
    for (const x of fs.readdirSync(dir)) if (/^\d{4}-\d{2}-\d{2}\.json$/.test(x) && x.slice(0, 10) < corte) fs.unlinkSync(path.join(dir, x));
    marcar(null);
    return f.dia + ': ' + f.anuncios.length + ' anúncio(s) ativo(s), ' + Object.keys(f.pesos).length + ' SKU(s) com o peso das vendas, ' + Object.values(f.fretes).filter((x) => x && x.peso_g).length + ' de ' + Object.keys(f.fretes).length + ' com o frete do ML' + (f.frete_erro ? ' (parou: ' + f.frete_erro + ')' : '') + (f.nao_lidos.length ? ', ' + f.nao_lidos.length + ' não lido(s)' : '') + ' · ' + f.chamadas + ' chamada(s)';
  } catch (e) { try { marcar(String((e && e.message) || e).slice(0, 300)); } catch (e2) { /* o disco recusou: o erro de cima é o que conta */ } throw e; }
  finally { _rodando.delete(o.CACHE_DIR); }
}

module.exports = { BORDAS, CAMPOS, anuncioDe, tarifaDe, cortada, vaiRetomar, retomar, RETOMAR_ATE_MS, MAX_RETOMADAS, freteDoML, ultimasVendas, DIAS_DE_VENDA, ler, fotoDoDia, estado, rodando, autorizada, pesosPelasVendas, skusDe, chaveTarifa, PASTA, AUTORIZADAS, REPETIR_MS, MAX_ANUNCIOS };
