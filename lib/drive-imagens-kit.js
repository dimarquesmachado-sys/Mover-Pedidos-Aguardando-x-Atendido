'use strict';
/* lib/drive-imagens-kit.js — cria no Bling os KITS de um produto base (amb-drive-imagens e good-drive-imagens).

   O dono, 27/12/2026: "K5G é como vem da fabrica ja, é o produto inicial … Se vc fizer o K10G, terá que montá-lo como
   composição, sendo a estrutura 2 unidades do K5G" … "Como é kit 2, pelo dobro". Então:
     · o kit é uma COMPOSIÇÃO do produto base (nunca kit de kit): K25G = 5 × K5G; quantidade que não fecha no pacote é recusada;
     · preço = o do base × os pacotes, terminando em ,90, sempre pra cima (regra dele de 25/12) — ele confere antes de criar;
     · peso = o do base × os pacotes; a medida da caixa vem a do base pra ele corrigir (não cresce na conta exata);
     · o EAN NUNCA é copiado (o do base é de outro produto); fotos também não vão daqui;
     · SKU que já existe não é criado de novo. Resposta que se perdeu no caminho: procura o SKU antes de dizer qualquer coisa,
       e sem conseguir procurar diz que NÃO SABE (não é "não criou");
     · depois de criar, lê o produto de volta e confere a composição: criado sem ela é aviso, não sucesso.
   A empresa entra por parâmetro (o cliente do Bling e a sessão dela). */

const fs = require('fs');
const path = require('path');

const MAX_KITS = 10;
const num = (v) => { const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v); return Number.isFinite(n) ? n : null; };
const cent = (n) => Math.round(n * 100) / 100;
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** O preço do kit: base × pacotes, terminando em ,90, sempre pra cima. */
function precoKit(precoBase, pacotes) {
  const t = Math.round(num(precoBase) * 100) * pacotes;
  if (!(t > 0)) return null;
  return (Math.floor((t + 9) / 100) * 100 + 90) / 100;
}

/** "Kit 5 Ganchos … K5G" → a palavra que a quantidade conta ("Ganchos"); sem ela, null. */
function palavraContada(nome, pecasBase) {
  const m = new RegExp('(?:^|[^\\d.,])' + pecasBase + '\\s+([A-Za-zÀ-ÿ]{3,})', 'i').exec(String(nome || ''));
  return m ? m[1] : null;
}

/** Troca a quantidade (só quando conta a mesma palavra do título) e o SKU num texto. */
function trocarTexto(texto, { pecasBase, pecas, palavra, skuBase, sku }) {
  let t = String(texto == null ? '' : texto);
  if (palavra) t = t.replace(new RegExp('(^|[^\\d.,])' + pecasBase + '(\\s+' + escRe(palavra) + ')', 'gi'), (_, a, b) => a + pecas + b);
  return t.replace(new RegExp('(^|[^A-Za-z0-9-])' + escRe(skuBase) + '(?![A-Za-z0-9-])', 'g'), (_, a) => a + sku);
}

function skuKit(skuBase, pecasBase, pecas) {
  const re = new RegExp('(^|\\D)' + pecasBase + '(?!\\d)', 'g');
  const vezes = (String(skuBase).match(re) || []).length;
  return pecasBase > 1 && vezes === 1 ? String(skuBase).replace(re, (_, a) => a + pecas) : pecas + 'x' + skuBase;
}

function nomeKit(nomeBase, d) {
  const troca = trocarTexto(nomeBase, d);
  return d.palavra ? troca : 'Kit ' + d.pecas + ' ' + troca;
}

/* composição: o formato E ou, em cadastro mais velho, o simples que TEM componentes (como em rotas-catalogo › ehKit) */
const componentesDe = (p) => (p && ((p.estrutura && (p.estrutura.componentes || p.estrutura.itens)) || p.composicao || p.componentes)) || [];

/** A medida do base em CENTÍMETROS (é o que a tela mostra e o que se grava). 1 = centímetro, a única vista; outra unidade não
    se adivinha (como em amazon-frete › pesoDaMedida): fica em branco pra pessoa preencher. */
function medidasCm(base) {
  const d = base.dimensoes || {};
  const emCm = d.unidadeMedida == null || Number(d.unidadeMedida) === 1;
  const cm = (v) => { const n = num(v); return emCm && n > 0 ? n : null; };
  return { altura: cm(d.altura), largura: cm(d.largura), profundidade: cm(d.profundidade) };
}

/** Por que este produto não serve de base (ou null). */
function motivoBaseNaoServe(p) {
  if (!p || !p.id) return 'produto base não encontrado no Bling';
  if (p.formato === 'E' || componentesDe(p).length) return 'este SKU já é um kit: use o produto base dele';
  if (p.formato !== 'S') return 'o produto base tem que ser simples (este tem variação)';
  if (p.situacao && p.situacao !== 'A') return 'o produto base está inativo no Bling';
  return null;
}

/** A sugestão de cada kit, pra tela. */
function sugerir(base, pecasBase, quantidades) {
  const palavra = palavraContada(base.nome, pecasBase);
  const cm = medidasCm(base);
  return quantidades.map((pecas) => {
    const pacotes = pecas / pecasBase;
    if (!Number.isInteger(pecas) || !Number.isInteger(pacotes) || pacotes < 2) {
      return { pecas, erro: pecas + ' não fecha: o ' + base.codigo + ' vem com ' + pecasBase + ' — use ' + pecasBase * 2 + ', ' + pecasBase * 3 + '…' };
    }
    const sku = skuKit(base.codigo, pecasBase, pecas);
    const d = { pecasBase, pecas, palavra, skuBase: base.codigo, sku };
    const peso = num(base.pesoBruto);
    return { pecas, pacotes, sku, nome: nomeKit(base.nome, d), preco: precoKit(base.preco, pacotes),
      peso: peso > 0 ? Math.round(peso * pacotes * 1000) / 1000 : null,
      altura: cm.altura, largura: cm.largura, profundidade: cm.profundidade };
  });
}

const TRIBUTO_FORA = new Set(['gtin', 'ean', 'id']);
function limparTributacao(t) {
  const o = {};
  for (const [k, v] of Object.entries(t || {})) {
    if (TRIBUTO_FORA.has(k) || v === '' || v == null) continue;
    if (typeof v === 'object') { if (v.id) o[k] = { id: v.id }; continue; }
    o[k] = v;
  }
  return o;
}

/** O corpo do POST /produtos. `k` = o que a pessoa confirmou na tela. */
function montarCorpo(base, pecasBase, k) {
  const pacotes = k.pecas / pecasBase;
  const d = { pecasBase, pecas: k.pecas, palavra: palavraContada(base.nome, pecasBase), skuBase: base.codigo, sku: k.sku };
  const liq = num(base.pesoLiquido);
  const corpo = {
    nome: k.nome, codigo: k.sku, preco: k.preco, tipo: 'P', situacao: 'A', formato: 'E',
    unidade: base.unidade || 'UN', condicao: base.condicao || 0, freteGratis: !!base.freteGratis, marca: base.marca || '',
    descricaoCurta: trocarTexto(base.descricaoCurta, d), descricaoComplementar: trocarTexto(base.descricaoComplementar, d),
    volumes: 1, tributacao: limparTributacao(base.tributacao),
    /* `produto` é o nome na leitura; `componente` é o que a gravação das fotos já provou aceitar (blingProdutos) */
    estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: base.id }, componente: { id: base.id }, quantidade: pacotes }] },
  };
  if (k.peso > 0) { corpo.pesoBruto = k.peso; corpo.pesoLiquido = liq > 0 ? Math.min(k.peso, Math.round(liq * pacotes * 1000) / 1000) : k.peso; }
  if (k.altura > 0 && k.largura > 0 && k.profundidade > 0) {
    corpo.dimensoes = { altura: k.altura, largura: k.largura, profundidade: k.profundidade, unidadeMedida: 1 };
  }
  for (const c of ['categoria', 'linhaProduto']) if (base[c] && base[c].id) corpo[c] = { id: base[c].id };
  return corpo;
}

/** Confere o que voltou do Bling. Devolve a lista do que não bate. */
function conferir(p, base, k, pacotes) {
  if (!p) return ['o Bling não devolveu o produto criado'];
  const faltas = [];
  if (p.formato !== 'E') faltas.push('ficou sem o formato de composição');
  const comps = componentesDe(p);
  const c = comps.find((x) => String(((x.produto || x.componente) || {}).id) === String(base.id));
  if (comps.length !== 1 || !c || num(c.quantidade) !== pacotes) faltas.push('a composição não ficou ' + pacotes + ' x ' + base.codigo);
  if (cent(num(p.preco) || 0) !== k.preco) faltas.push('o preço gravado é outro (' + p.preco + ')');
  return faltas;
}

function validar(k, pecasBase, codigoBase) {
  const o = { pecas: num(k && k.pecas), sku: String((k && k.sku) || '').trim(), nome: String((k && k.nome) || '').trim(), preco: num(k && k.preco),
    peso: num(k && k.peso), altura: num(k && k.altura), largura: num(k && k.largura), profundidade: num(k && k.profundidade) };
  const pac = o.pecas / pecasBase;
  if (!Number.isInteger(o.pecas) || !Number.isInteger(pac) || pac < 2) return { erro: 'a quantidade não fecha com o pacote de ' + pecasBase };
  if (!o.sku || /[\s/\\]/.test(o.sku)) return { erro: 'SKU vazio, com espaço ou com barra' };
  if (o.sku.toUpperCase() === String(codigoBase).toUpperCase()) return { erro: 'o SKU do kit não pode ser o do produto base' };
  if (!o.nome || o.nome.length > 120) return { erro: 'o título tem que ter de 1 a 120 letras' };
  if (!(o.preco > 0)) return { erro: 'falta o preço' };
  o.preco = cent(o.preco);
  return { kit: o, pacotes: pac };
}

/** @param {{ bling: { buscarProdutoPorCodigo, buscarProdutoPorId, blingReq }, rotulo: string }} emp */
function criar({ bling, rotulo }) {
  const emCurso = new Set();   /* SKU sendo criado agora: dois cliques não viram dois produtos */

  async function lerBase(sku) {
    const r = await bling.buscarProdutoPorCodigo(String(sku || '').trim());
    if (!r.encontrado) return { erro: 'o SKU "' + sku + '" não existe no Bling' + (r.parecido ? ' (tem "' + r.parecido + '")' : '') };
    const base = await bling.buscarProdutoPorId(r.id);
    const erro = motivoBaseNaoServe(base);
    return erro ? { erro } : { base };
  }

  async function previa({ skuBase, pecasBase, quantidades }) {
    const pb = num(pecasBase);
    if (!Number.isInteger(pb) || pb < 1) return { erro: 'diga quantas peças vêm no produto base' };
    const qs = [...new Set((Array.isArray(quantidades) ? quantidades : []).map(num).filter((n) => n != null))];
    if (!qs.length) return { erro: 'diga as quantidades dos kits' };
    if (qs.length > MAX_KITS) return { erro: 'no máximo ' + MAX_KITS + ' kits por vez' };
    const { base, erro } = await lerBase(skuBase);
    if (erro) return { erro };
    const kits = sugerir(base, pb, qs);
    for (const k of kits) if (!k.erro) k.jaExiste = (await bling.buscarProdutoPorCodigo(k.sku)).encontrado;
    return { base: { sku: base.codigo, nome: base.nome, preco: num(base.preco), pecas: pb }, kits };
  }

  async function criarUm(base, pecasBase, pedido, quem) {
    const v = validar(pedido, pecasBase, base.codigo);
    if (v.erro) return { erro: v.erro };
    const k = v.kit; const chave = k.sku.toUpperCase();
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo criado agora' };
    emCurso.add(chave);
    try {
      if ((await bling.buscarProdutoPorCodigo(k.sku)).encontrado) return { jaExiste: true, erro: 'já existe no Bling — não mexi nele' };
      let id = null;
      try {
        const r = await bling.blingReq('POST', '/produtos', montarCorpo(base, pecasBase, k));
        id = r && r.data && r.data.id;
      } catch (e) {
        if (/ 4(?!08)\d\d[: ]/.test(e.message)) return { erro: 'o Bling recusou: ' + e.message.slice(0, 260) };
        console.error('[' + rotulo + ' KIT] ' + k.sku + ': resposta perdida — ' + e.message);
      }
      if (!id) {
        let achado;
        try { achado = await bling.buscarProdutoPorCodigo(k.sku); }
        catch (e) { return { incerto: true, erro: 'o Bling não respondeu: não sei se foi criado. Procure o SKU no Bling antes de tentar de novo' }; }
        if (!achado.encontrado) return { incerto: true, erro: 'o Bling não confirmou a criação e o SKU não aparece lá. Procure de novo em alguns minutos antes de repetir' };
        id = achado.id;
      }
      console.log('[' + rotulo + ' KIT] ' + quem + ' criou ' + k.sku + ' (id ' + id + ') = ' + v.pacotes + ' x ' + base.codigo);
      let faltas;
      try { faltas = conferir(await bling.buscarProdutoPorId(id), base, k, v.pacotes); }
      catch (e) { faltas = ['não consegui ler de volta pra conferir (' + e.message.slice(0, 80) + ')']; }
      return { ok: !faltas.length, criado: true, id, sku: k.sku, faltas };
    } catch (e) { return { erro: 'nada foi criado: ' + e.message.slice(0, 200) };
    } finally { emCurso.delete(chave); }
  }

  async function criarKits({ skuBase, pecasBase, kits }, quem) {
    const pb = num(pecasBase);
    if (!Number.isInteger(pb) || pb < 1) return { erro: 'diga quantas peças vêm no produto base' };
    if (!Array.isArray(kits) || !kits.length || kits.length > MAX_KITS) return { erro: 'escolha de 1 a ' + MAX_KITS + ' kits' };
    const { base, erro } = await lerBase(skuBase);
    if (erro) return { erro };
    const resultados = [];
    for (const k of kits) resultados.push(Object.assign({ sku: String((k && k.sku) || '') }, await criarUm(base, pb, k, quem)));
    return { resultados };
  }

  /** As rotas (já com a sessão conferida pelo módulo). Devolve true se respondeu. */
  async function rota({ metodo, sub, corpo, quem, json, res }) {
    if (metodo !== 'POST' || (sub !== 'kit-previa' && sub !== 'kit-criar')) return false;
    try {
      const r = sub === 'kit-previa' ? await previa(corpo || {}) : await criarKits(corpo || {}, quem);
      json(res, r.erro ? 400 : 200, r);
    } catch (e) { json(res, 502, { erro: 'o Bling não respondeu direito: ' + e.message.slice(0, 200) }); }
    return true;
  }
  return { previa, criarKits, rota };
}

/** A tela, com a pasta, a chave da sessão e o nome da empresa. */
function tela({ pasta, sessao, empresa }) {
  return fs.readFileSync(path.join(__dirname, 'drive-imagens-kit-tela.html'), 'utf8')
    .split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(empresa);
}

module.exports = { criar, tela, precoKit, sugerir, montarCorpo };
