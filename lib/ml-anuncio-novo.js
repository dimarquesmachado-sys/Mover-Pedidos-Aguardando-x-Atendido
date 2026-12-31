'use strict';
/* lib/ml-anuncio-novo.js — O QUE A ESTEIRA PRECISA PRA CADASTRAR UM ANÚNCIO NOVO DO MERCADO LIVRE (28/12/2026, todas as empresas). Só lê.
   O dono: "tem como tb cadastrar usando a esteira, anúncio ml? Definindo titulo pro classico/premium, valor q ja pega da grade, categoria, ate exportação?". Quem publica é ele, na tela
   "Criar anúncios" do Bling, subindo a planilha que a Esteira monta (toolbox-extensao/ct-esteira-ml-novo.js). Daqui saem as três leituras:
     fichaDoProduto(bling, id)  → o cadastro no Bling: SKU, descrição, marca, EAN, medidas, peso, fotos e as variações;
     fichaDaCategoria(pedir, c) → o caminho, o limite do título, quantas fotos cabem e a ficha técnica que o ML pede;
     acharCategorias(pedir, t)  → as que o ML sugere pra um texto. É palpite: quem escolhe é a pessoa ("o Bling é ruim demais de escolher").
   30/12 — custoDoEnvio(pedir, { pesoG, precos }) → quanto a loja paga de envio por venda em cada preço, COM e SEM o frete grátis. O dono: "da pra escolher qdo abaixo de 79 reais,
     se o frete é pago pelo vendedor ou se sem frete grátis" · "é bom deixar … deixa a gente escolher". Pra escolher, a pessoa precisa ver o que custa: a tela mostra os dois números
     ao lado da opção. A conta é a da casa (lib/ml-margem-no-preco › freteDaTabela: a tabela oficial do Custo dos Envios, pelo peso da embalagem e pela reputação da conta, lida
     agora no Mercado Livre). Abaixo de R$ 79, com o frete grátis ligado a loja paga a coluna de R$ 79 a R$ 99,99 — e nas categorias que o Mercado Livre chama de especiais essa
     coluna é mais cara. Antes da 1ª venda não se sabe em qual tabela a categoria cai (lib/ml-anuncios-margem prova pelas vendas): quando as duas dão valores diferentes vêm os
     DOIS (`com_especial`, `sem_especial`), nunca a média nem o mais barato.
   Não ler é erro dito, nunca campo vazio que parece "não tem". */
const CAT = /^MLB\d{1,12}$/, MAX_VARIACOES = 60, MAX_VALORES = 2000, MAX_PRECOS = 30;
/* sem anúncio ainda, a conta é a do envio pelo Mercado Envios: Coleta, Agências e Full pagam a mesma tabela (lib/margem-do-produto › LOGISTICA_SEM_ANUNCIO) */
const LOGISTICA_DO_ENVIO = 'cross_docking';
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
/* → { peso_g, reputacao: 'verde' | 'amarela' | 'laranja', linhas: [{ preco, sem, com, sem_especial?, com_especial? }], avisos }. `sem`/`com`: o envio por venda sem e com o frete
   grátis (de R$ 79 pra cima os dois são iguais: lá ele é obrigatório). O que não dá pra saber (a reputação que o Mercado Livre não disse, o peso fora da tabela) é erro dito */
async function custoDoEnvio(pedir, o) {
  const MLM = require('./ml-margem-no-preco'), x = o || {}, peso = pos(x.pesoG), precos = [...new Set((Array.isArray(x.precos) ? x.precos : []).map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN)))];
  if (!peso || peso >= 1e6) throw new Error('falta o peso da embalagem'); if (!precos.length || precos.length > MAX_PRECOS || precos.some((v) => !(v > 0 && v < 1e6))) throw new Error('mande de 1 a ' + MAX_PRECOS + ' preços');
  const eu = await pedir('/users/me'), rep = eu && eu.seller_reputation && typeof eu.seller_reputation === 'object' ? eu.seller_reputation : null, nivel = rep && typeof rep.level_id === 'string' ? rep.level_id : '';
  /* sem o nível NÃO se sabe a tabela: não se presume "loja nova", que pagaria a verde (lib/margem-do-produto › lojaML) */
  if (!Object.prototype.hasOwnProperty.call(MLM.NIVEL_NA_TABELA, nivel) || nivel === 'sem_reputacao') throw new Error('o Mercado Livre não disse a reputação da conta, e é ela que escolhe a tabela do envio');
  const avisos = new Set(), um = (preco, rapido, especial) => { const r = MLM.freteDaTabela({ pesoG: peso, preco, nivel, especial, logistica: LOGISTICA_DO_ENVIO, rapido }); if (!r.ok) throw new Error('a tabela do envio não tem este caso (' + r.motivo + ')'); r.avisos.forEach((a) => avisos.add(a)); return r.valor; };
  const linhas = precos.map((preco) => { const sem = um(preco, false, false), com = um(preco, true, false), semE = um(preco, false, true), comE = um(preco, true, true); return Object.assign({ preco, sem, com }, semE !== sem ? { sem_especial: semE } : null, comE !== com ? { com_especial: comE } : null); });
  return { peso_g: peso, reputacao: MLM.NIVEL_NA_TABELA[nivel], linhas, avisos: [...avisos] };
}
module.exports = { fichaDoProduto, fichaDaCategoria, acharCategorias, custoDoEnvio, opcoesDe, tituloDaVariacao, MAX_VARIACOES, MAX_PRECOS };
