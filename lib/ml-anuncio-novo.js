'use strict';
/* lib/ml-anuncio-novo.js — O QUE A ESTEIRA PRECISA PRA CADASTRAR UM ANÚNCIO NOVO DO MERCADO LIVRE (28/12/2026, todas as empresas). Só lê.
   O dono: "tem como tb cadastrar usando a esteira, anúncio ml? Definindo titulo pro classico/premium, valor q ja pega da grade, categoria, ate exportação?". Quem publica é ele, na tela
   "Criar anúncios" do Bling, subindo a planilha que a Esteira monta (toolbox-extensao/ct-esteira-ml-novo.js). Daqui saem as três leituras:
     fichaDoProduto(bling, id)  → o cadastro no Bling: SKU, descrição, marca, EAN, medidas, peso, fotos e as variações;
     fichaDaCategoria(pedir, c) → o caminho, o limite do título, quantas fotos cabem e a ficha técnica que o ML pede;
     acharCategorias(pedir, t)  → as que o ML sugere pra um texto. É palpite: quem escolhe é a pessoa ("o Bling é ruim demais de escolher").
   Não ler é erro dito, nunca campo vazio que parece "não tem". */
const CAT = /^MLB\d{1,12}$/, MAX_VARIACOES = 60, MAX_VALORES = 2000;
const txt = (v) => String(v == null ? '' : v).trim(), pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

/* as medidas do cadastro em cm; outra unidade não se adivinha (lib/checkout/magalu-frete-pacote) */
function medidas(p) {
  const d = (p && p.dimensoes) || {}, cm = d.unidadeMedida == null || Number(d.unidadeMedida) === 1, kg = pos(p && p.pesoBruto) || pos(p && p.pesoLiquido);
  return { largura: cm ? pos(d.largura) : null, altura: cm ? pos(d.altura) : null, profundidade: cm ? pos(d.profundidade) : null, peso_g: kg ? Math.round(kg * 1000) : null };
}
const fotosDe = (p) => { const i = (p && p.midia && p.midia.imagens) || {}; return { links: (i.externas || []).map((x) => txt(x && x.link)).filter((l) => /^https?:\/\//.test(l)), dentro: (i.internas || []).length }; };
/* "GRÃO:40;Cor:Azul" → [{ nome, valor }] */
const opcoesDe = (v) => txt(((v && v.variacao) || {}).nome).split(';').map((x) => { const i = x.indexOf(':'); return i > 0 ? { nome: x.slice(0, i).trim(), valor: x.slice(i + 1).trim() } : null; }).filter((x) => x && x.nome && x.valor);

/* "título - 40", no limite da categoria, sem cortar palavra (a mesma conta da Esteira, ct-esteira-ml-novo › tituloDaVar) */
function tituloDaVariacao(titulo, valor, max) {
  const fim = ' - ' + valor, cabe = Math.max(0, max - fim.length); if (titulo.length <= cabe) return titulo + fim;
  const c = titulo.slice(0, cabe + 1), i = c.lastIndexOf(' '); return ((i > 0 ? c.slice(0, i) : titulo.slice(0, cabe)).trim() + fim).slice(0, max);
}
async function fichaDoProduto(bling, id) {
  const p = await bling.buscarProdutoPorId(id); if (!p) throw new Error('o Bling não devolveu o produto');
  const sku = txt(p.codigo); if (!sku) throw new Error('o produto está sem SKU no Bling');
  const filhas = p.formato === 'V' ? (Array.isArray(p.variacoes) ? p.variacoes : []) : [];
  if (p.formato === 'V' && !filhas.length) throw new Error('é um produto com variações, e o Bling não devolveu nenhuma');
  if (filhas.length > MAX_VARIACOES) throw new Error('tem ' + filhas.length + ' variações: aqui vão até ' + MAX_VARIACOES);
  const variacoes = [];
  for (const f of filhas) {
    const v = await bling.buscarProdutoPorId(f.id); if (!v) throw new Error('o Bling não devolveu a variação ' + (f.codigo || f.id));
    if (v.situacao && v.situacao !== 'A') continue;
    const s = txt(v.codigo), op = opcoesDe(v).length ? opcoesDe(v) : opcoesDe(f);
    if (!s) throw new Error('uma variação está sem SKU no Bling'); if (!op.length) throw new Error('não consegui ler que variação é a ' + s);
    variacoes.push({ id: String(f.id), sku: s, opcoes: op, gtin: txt(v.gtin), fotos: fotosDe(v), estoque: v.estoque && Number.isFinite(Number(v.estoque.saldoVirtualTotal)) ? Number(v.estoque.saldoVirtualTotal) : null });
  }
  if (filhas.length && !variacoes.length) throw new Error('todas as variações estão inativas no Bling');
  return { id: String(p.id || id), sku, nome: txt(p.nome), descricao: txt(p.descricaoCurta), marca: txt(p.marca), gtin: txt(p.gtin), medidas: medidas(p), fotos: fotosDe(p), variacoes };
}

/* os campos que o ML não deixa o vendedor preencher, ou que já têm coluna própria na planilha do Bling */
const FORA = new Set(['SELLER_PACKAGE_HEIGHT', 'SELLER_PACKAGE_WIDTH', 'SELLER_PACKAGE_LENGTH', 'SELLER_PACKAGE_WEIGHT', 'SELLER_PACKAGE_TYPE', 'PACKAGE_HEIGHT', 'PACKAGE_WIDTH', 'PACKAGE_LENGTH', 'PACKAGE_WEIGHT', 'SELLER_SKU', 'ITEM_CONDITION', 'PRODUCT_DATA_SOURCE']);
function campo(a) {
  const t = a.tags || {}; if (!a.id || !a.name || FORA.has(a.id) || t.hidden || t.read_only || t.fixed || t.inferred) return null;
  const vs = (Array.isArray(a.values) ? a.values : []).filter((v) => txt(v && v.name)).slice(0, MAX_VALORES), valores = vs.map((v) => txt(v.name));
  return { id: a.id, nome: txt(a.name), tipo: a.value_type || 'string', obrigatorio: !!(t.required || t.catalog_required || t.new_required), pode_ser: !!t.conditional_required, variacao: !!t.allow_variations, varia: !!t.variation_attribute,
    so_da_lista: a.value_type === 'list' || a.value_type === 'boolean', valores, ids: a.value_type === 'list' || a.value_type === 'boolean' ? vs.map((v) => txt(v.id)) : [], unidades: (a.allowed_units || []).map((u) => txt(u && u.name)).filter(Boolean), unidade: a.default_unit || null, max: pos(a.value_max_length) };
}
async function fichaDaCategoria(pedir, id) {
  if (!CAT.test(id)) throw new Error('o código da categoria está errado');
  const c = await pedir('/categories/' + id); if (!c || c.id !== id) throw new Error('o Mercado Livre não devolveu a categoria');
  const caminho = (c.path_from_root || []).map((x) => txt(x && x.name)).filter(Boolean), s = c.settings || {};
  if (Array.isArray(c.children_categories) && c.children_categories.length) return { id, nome: txt(c.name), caminho, folha: false };
  if (s.listing_allowed === false) throw new Error('o Mercado Livre não aceita anúncio nesta categoria');
  const l = await pedir('/categories/' + id + '/attributes'); if (!Array.isArray(l)) throw new Error('o Mercado Livre não devolveu a ficha técnica da categoria');
  return { id, nome: txt(c.name), caminho, folha: true, titulo_max: pos(s.max_title_length), fotos_max: pos(s.max_pictures_per_item), campos: l.map(campo).filter(Boolean) };
}
async function acharCategorias(pedir, texto) {
  const q = txt(texto).slice(0, 120); if (q.length < 3) throw new Error('escreva pelo menos 3 letras');
  const l = await pedir('/sites/MLB/domain_discovery/search?limit=8&q=' + encodeURIComponent(q)); if (!Array.isArray(l)) throw new Error('o Mercado Livre não respondeu a busca');
  const ids = [...new Set(l.map((x) => txt(x && x.category_id)).filter((x) => CAT.test(x)))].slice(0, 6), out = [];
  for (const id of ids) { const c = await pedir('/categories/' + id); out.push({ id, caminho: ((c && c.path_from_root) || []).map((x) => txt(x && x.name)).filter(Boolean) }); }
  return out.filter((x) => x.caminho.length);
}
module.exports = { fichaDoProduto, fichaDaCategoria, acharCategorias, opcoesDe, tituloDaVariacao, MAX_VARIACOES };
