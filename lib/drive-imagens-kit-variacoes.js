'use strict';
/* lib/drive-imagens-kit-variacoes.js — o kit de um produto pai COM VARIAÇÕES (tela Criar kits, todas as empresas).
   O dono, 28/12/2026: "Tenho 1 produto pai, de 1 unidade, mas tem variações. Queria criar agora o mesmo, um kit, porém com 250 unidades. tem como?"
     · o kit nasce com as MESMAS variações, e cada uma é uma composição: N da variação igual do pai (o Bling aceita variação de formato E). Assim o estoque de cada
       cor/tamanho do kit sai do estoque certo;
     · preço, peso e fornecedor de cada variação: os da variação do pai × N; o que ela não tem (fornecedor), o do produto pai;
     · a caixa é uma só pro kit. Empilhado na menor medida, como no kit simples; passou de LADO_MAX, vai em branco (250 empilhados dá metros: número errado é pior que
       número ausente) e a tela pede a medida;
     · SKU: o que começa com "1x" troca o 1 ("1x-ABC" → "250x-ABC"); os outros seguem a regra do kit simples;
     · o kit que JÁ existe não é recriado; o que se corrige nele é o fornecedor de cada variação (`corrigir`), só nas que são mesmo N da variação do pai;
     · SKU que já existe, do kit ou de qualquer variação: nada é criado. Variação inativa não entra. Depois de criar, cada variação é lida e conferida.
   A conta de cada item é a do kit simples (lib/drive-imagens-kit), passada em `K`. */
const FORN = require('./drive-imagens-kit-fornecedor'), FOTOS = require('./drive-imagens-kit-fotos');
const MAX_VARIACOES = 40, LADO_MAX = 100;
const filhas = (base) => (base && base.formato === 'V' && Array.isArray(base.variacoes) ? base.variacoes : []);
const nomeDaVariacao = (v) => String(((v && v.variacao) || {}).nome || '').trim();

/** O título da variação: o do kit e o que ela é ("Cor:Azul"), dentro das 120 letras do Bling (quem encurta é o título, nunca a variação). */
function tituloDaVariacao(nomeKit, v) { const q = nomeDaVariacao(v); return (String(nomeKit).slice(0, Math.max(0, 119 - q.length)).trim() + ' ' + q).trim(); }

/** O fornecedor da variação; sem um próprio, o do pai. Não ler, ter sem custo ou ter vários sem padrão não é não ter: aí não vai nenhum, e fica dito (Codex #2410). */
const fornecedorDe = (dela, doPai) => (dela.semNenhum ? doPai : dela);

/** @param {{ bling: any, rotulo: string, K: any }} o */
function criar({ bling, rotulo, K }) {
  /* o cadastro inteiro de cada variação ativa → { vs } | { erro } */
  async function ler(base) {
    const l = filhas(base).filter((v) => v && v.id); if (!l.length) return { erro: 'o ' + base.codigo + ' é um produto com variações, e o Bling não devolveu nenhuma' };
    if (l.length > MAX_VARIACOES) return { erro: 'o ' + base.codigo + ' tem ' + l.length + ' variações: aqui vão até ' + MAX_VARIACOES };
    const vs = [];
    for (const f of l) {
      const v = await bling.buscarProdutoPorId(f.id); if (!v) return { erro: 'o Bling não devolveu a variação ' + (f.codigo || f.id) };
      if (!nomeDaVariacao(v)) v.variacao = f.variacao; if (v.situacao && v.situacao !== 'A') continue;
      if (!String(v.codigo || '').trim()) return { erro: 'a variação "' + (nomeDaVariacao(v) || v.id) + '" está sem código (SKU) no Bling: preencha primeiro' };
      if (!nomeDaVariacao(v)) return { erro: 'não consegui ler que variação é a ' + v.codigo };
      if (v.formato === 'E' || K.componentesDe(v).length) return { erro: 'a variação ' + v.codigo + ' já é um kit: use o produto pai dela' };
      vs.push(v);
    }
    return vs.length ? { vs } : { erro: 'todas as variações do ' + base.codigo + ' estão inativas no Bling' };
  }
  const caixaDe = (base, vs, vezes) => {
    const chave = (p) => JSON.stringify(K.medidasCm(p)), cheia = (p) => { const c = K.medidasCm(p); return c.altura > 0 && c.largura > 0 && c.profundidade > 0; };
    const alguma = (p) => { const c = K.medidasCm(p); return c.altura > 0 || c.largura > 0 || c.profundidade > 0; };
    /* as variações com a mesma medida: vale a delas; sem nenhuma, a do pai; diferentes entre si, ou com medida pela metade: não dá pra saber */
    const com = vs.filter(alguma), quem = com.length ? (cheia(com[0]) && com.every((v) => chave(v) === chave(com[0])) ? com[0] : null) : cheia(base) ? base : null; if (!quem) return {};
    const c = K.empilhar(K.medidasCm(quem), vezes); return Math.max(c.altura, c.largura, c.profundidade) > LADO_MAX ? {} : c;
  };

  async function previa(base, vezesLista) {
    const { vs, erro } = await ler(base); if (erro) return { erro };
    const doPai = await FORN.doPai(bling, base), forn = new Map(); for (const v of vs) { forn.set(v.id, fornecedorDe(await FORN.doPai(bling, v), doPai)); }
    const kits = [];
    for (const s of K.sugerir(base, vezesLista)) {
      if (s.erro) { kits.push(s); continue; }
      const cx = caixaDe(base, vs, s.vezes), k = Object.assign(s, { altura: cx.altura || null, largura: cx.largura || null, profundidade: cx.profundidade || null, peso: null, custo: null, semCaixa: !cx.altura });
      k.variacoes = vs.map((v) => { const x = K.sugerir(Object.assign({}, v, { nome: base.nome }), [s.vezes])[0], f = forn.get(v.id); return { id: v.id, nome: nomeDaVariacao(v), doPai: v.codigo, sku: x.sku, preco: x.preco, peso: x.peso, custo: f.motivo ? null : FORN.totalDoKit(f, s.vezes) }; });
      const kit = await bling.buscarProdutoPorCodigo(k.sku);
      if (kit.encontrado) { const a = await doKitQueExiste(kit.id, base, vs, forn, s.vezes); Object.assign(k, { jaExiste: true, acertar: a.mudar || [], naoAcerta: a.erro || null, aviso: a.aviso || null }, a.fotos); kits.push(k); continue; }
      const tem = []; for (const sku of k.variacoes.map((v) => v.sku)) if ((await bling.buscarProdutoPorCodigo(sku)).encontrado) tem.push(sku);
      if (tem.length) { k.jaExiste = true; k.acertar = []; k.naoAcerta = 'Já existe no Bling: ' + tem.join(', ') + '. O kit ' + k.sku + ' não existe, e não crio com esses SKUs já usados: troque o SKU ou apague o que existe.'; }
      kits.push(k);
    }
    const semForn = [...forn.values()].find((f) => f.motivo);
    return { base: { sku: base.codigo, nome: base.nome, preco: K.num(base.preco), variacoes: vs.length, fornecedor: null, semFornecedor: semForn ? semForn.motivo : null, fotos: FOTOS.origem([base, ...vs]) }, kits };
  }

  /** O fornecedor de cada variação do kit que já existe → { planos: [{ id, qual, pl }], mudar: [texto], aviso } | { erro } */
  async function doKitQueExiste(idKit, base, vs, forn, vezes) {
    const kit = await bling.buscarProdutoPorId(idKit); if (!kit) return { erro: 'o Bling não devolveu o kit que já existe: aperte "Ver os kits" de novo' };
    if (!filhas(kit).length) return { erro: 'o ' + kit.codigo + ' já existe no Bling, e não é um kit com variações: não mexo nele' };
    const planos = [], avisos = [], achou = new Set(), dele = [];
    for (const f of filhas(kit)) {
      const x = await bling.buscarProdutoPorId(f.id), qual = nomeDaVariacao(x) || nomeDaVariacao(f) || f.codigo; if (!x) { avisos.push([qual, 'não consegui ler no Bling', true]); continue; }
      dele.push([!!FOTOS.variacaoDe(K, x, base, vezes), !FOTOS.quantas(x)]);
      const cs = K.componentesDe(x), c = cs[0], v = cs.length === 1 && vs.find((y) => String(y.id) === String(((c.produto || c.componente) || {}).id));
      if (!v || K.num(c.quantidade) !== vezes) { avisos.push([qual, 'não é ' + vezes + ' x uma variação ativa do produto pai: não mexo']); continue; }
      achou.add(v.id); const pai = forn.get(v.id); let linhas = [];
      if (!pai.motivo) try { linhas = await FORN.linhasDoKit(bling, x.id, pai.id); } catch (e) { avisos.push([qual, 'não consegui ler o fornecedor no Bling', true]); continue; }
      const pl = FORN.plano({ linhas, pai, sku: x.codigo, skuPai: v.codigo, vezes });
      if (pl.mudar) planos.push({ id: x.id, qual, pl }); else if (pl.aviso) avisos.push([qual, pl.aviso, pl.naoLeu]);
    }
    const faltam = vs.filter((v) => !achou.has(v.id)); if (faltam.length && !avisos.length) avisos.push([faltam.map(nomeDaVariacao).join(', '), 'não está no kit']);
    /* o que a cópia das fotos vai poder mexer: as que são do pai; e o pai do kit, só se todas são (lib/drive-imagens-kit-fotos) */
    const boas = dele.filter((d) => d[0]), pai = boas.length === filhas(kit).length ? 1 : 0, fotos = { produtos: pai + boas.length, semFotos: (pai && !FOTOS.quantas(kit) ? 1 : 0) + boas.filter((d) => d[1]).length };
    const n = planos.length, texto = (l) => l.map(([q, t]) => q + ': ' + t).join('; ') || null;
    return { planos, fotos, aviso: texto(avisos), naoLeu: texto(avisos.filter((a) => a[2])),
      mudar: n ? ['Fornecedor de ' + (n === 1 ? '1 variação' : n + ' variações') + ' (' + planos.map((p) => p.qual).join(', ') + '): o do produto de origem, custo e compra ' + vezes + ' × o dele, código e descrição iguais ao SKU, garantia ' + FORN.GARANTIA] : [] };
  }

  /** Acerta o fornecedor das variações do kit que já existe: lê de novo, grava só onde falta e confere. */
  async function corrigir(base, sku, vezes, quem) {
    const { vs, erro } = await ler(base); if (erro) return { erro };
    const r = await bling.buscarProdutoPorCodigo(sku); if (!r.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
    const doPai = await FORN.doPai(bling, base), forn = new Map(); for (const v of vs) forn.set(v.id, fornecedorDe(await FORN.doPai(bling, v), doPai));
    const a = await doKitQueExiste(r.id, base, vs, forn, vezes); if (a.erro) return { erro: a.erro };
    const resta = a.naoLeu ? [a.naoLeu] : [];
    if (a.planos.length) console.log('[' + rotulo + ' KIT] ' + quem + ' pôs o fornecedor em ' + a.planos.length + ' variações do ' + sku);
    for (const p of a.planos) resta.push(...(await FORN.gravar(bling, p.id, p.pl)).map((t) => p.qual + ': ' + t));
    return { ok: !resta.length, mudou: a.mudar, resta, aviso: a.naoLeu ? null : a.aviso };
  }

  /* o que a tela mandou → { k, itens: [{ v, k }] } | { erro } */
  function conferirPedido(base, vs, pedido) {
    const linhas = Array.isArray(pedido && pedido.variacoes) ? pedido.variacoes : []; if (!linhas.length) return { erro: 'escolha pelo menos uma variação' };
    const nome = String(pedido.nome || '').trim(), itens = [], skus = new Set(), eans = new Set(), precos = [];
    for (const l of linhas) {
      const v = vs.find((x) => String(x.id) === String(l && l.id)); if (!v) return { erro: 'as variações do ' + base.codigo + ' mudaram no Bling: aperte "Ver os kits" de novo' };
      const r = K.validar({ vezes: pedido.vezes, sku: l.sku, nome: tituloDaVariacao(nome, v), preco: l.preco, peso: l.peso, altura: pedido.altura, largura: pedido.largura, profundidade: pedido.profundidade, ean: l.ean }, v.codigo), ruim = r.erro || K.motivoEan(r.kit.ean, v);
      if (ruim) return { erro: nomeDaVariacao(v) + ': ' + ruim };
      if (skus.has(r.kit.sku.toUpperCase())) return { erro: 'duas variações com o mesmo SKU: ' + r.kit.sku }; skus.add(r.kit.sku.toUpperCase());
      if (r.kit.ean) { if (eans.has(r.kit.ean)) return { erro: 'duas variações com o mesmo código de barras: ' + r.kit.ean }; eans.add(r.kit.ean); }
      precos.push(r.kit.preco); itens.push({ v, k: r.kit });
    }
    if (new Set(itens.map((i) => i.v.id)).size !== itens.length) return { erro: 'a mesma variação veio duas vezes' };
    /* o que se corrige depois é só o fornecedor: tem que nascer com todas as que o pai tem AGORA */
    if (itens.length !== vs.length) return { erro: 'as variações do ' + base.codigo + ' mudaram no Bling (agora são ' + vs.length + '): aperte "Ver os kits" de novo' };
    const p = K.validar({ vezes: pedido.vezes, sku: pedido.sku, nome, preco: Math.min(...precos), altura: pedido.altura, largura: pedido.largura, profundidade: pedido.profundidade }, base.codigo); if (p.erro) return { erro: p.erro };
    if (skus.has(p.kit.sku.toUpperCase())) return { erro: 'o SKU do kit não pode ser igual ao de uma variação' };
    return { k: p.kit, itens };
  }

  function corpoDe(base, k, itens) {
    const c = K.montarCorpo(base, k); delete c.estrutura; c.formato = 'V';
    c.variacoes = itens.map(({ v, k: x }, i) => Object.assign(K.montarCorpo(Object.assign({}, v, { nome: base.nome, tributacao: v.tributacao || base.tributacao, marca: v.marca || base.marca, categoria: (v.categoria && v.categoria.id) ? v.categoria : base.categoria }), x),
      { variacao: { nome: nomeDaVariacao(v), ordem: i + 1, produtoPai: { cloneInfo: false } } }));
    return c;
  }

  async function criarUm(base, pedido, quem, emCurso) {
    const { vs, erro } = await ler(base); if (erro) return { erro };
    const q = conferirPedido(base, vs, pedido); if (q.erro) return { erro: q.erro };
    const { k, itens } = q, chaves = [k.sku, ...itens.map((i) => i.k.sku)].map((s) => s.toUpperCase());
    if (chaves.some((c) => emCurso.has(c))) return { erro: 'este SKU já está sendo criado agora' }; chaves.forEach((c) => emCurso.add(c));
    try {
      for (const s of [k.sku, ...itens.map((i) => i.k.sku)]) if ((await bling.buscarProdutoPorCodigo(s)).encontrado) return { jaExiste: true, erro: 'o ' + s + ' já existe no Bling — não criei nada' };
      const corpo = corpoDe(base, k, itens); let id = null;
      try { const r = await bling.blingReq('POST', '/produtos', corpo); id = r && r.data && r.data.id; }
      catch (e) { if (/ 4(?!08)\d\d[: ]/.test(e.message)) return { erro: 'o Bling recusou, e nada foi criado: ' + e.message.slice(0, 260) }; console.error('[' + rotulo + ' KIT] ' + k.sku + ': resposta perdida — ' + e.message); }
      if (!id) {
        let a; try { a = await bling.buscarProdutoPorCodigo(k.sku); } catch (e) { a = null; }
        if (!a || !a.encontrado) return { incerto: true, erro: 'o Bling não confirmou: não sei se foi criado. Procure o ' + k.sku + ' no Bling antes de tentar de novo' };
        id = a.id;
      }
      console.log('[' + rotulo + ' KIT] ' + quem + ' criou ' + k.sku + ' (id ' + id + ') com ' + itens.length + ' variações, cada uma ' + k.vezes + ' x a do ' + base.codigo);
      return Object.assign({ criado: true, id, sku: k.sku }, await conferirCriado(id, base, k, itens, corpo));
    } catch (e) { return { erro: 'nada foi criado: ' + e.message.slice(0, 200) }; }
    finally { chaves.forEach((c) => emCurso.delete(c)); }
  }

  async function conferirCriado(id, base, k, itens, corpo) {
    const faltas = []; let p;
    try { p = await bling.buscarProdutoPorId(id); if (!p) throw new Error('vazio'); } catch (e) { return { ok: false, faltas: ['não consegui ler de volta pra conferir (' + e.message.slice(0, 80) + ')'] }; }
    const dele = filhas(p), doPai = await FORN.doPai(bling, base);
    if (dele.length !== itens.length) faltas.push('ficou com ' + dele.length + ' variações, e não ' + itens.length);
    for (let i = 0; i < itens.length; i++) {
      const { v, k: x } = itens[i], qual = nomeDaVariacao(v) + ': ';
      try {
        const f = dele.find((y) => String(y.codigo || '').toUpperCase() === x.sku.toUpperCase()); if (!f || !f.id) { faltas.push(qual + 'não achei a ' + x.sku + ' no kit criado'); continue; }
        faltas.push(...K.conferir(await bling.buscarProdutoPorId(f.id), v, x, corpo.variacoes[i]).map((t) => qual + t));
        const forn = fornecedorDe(await FORN.doPai(bling, v), doPai);
        const pl = FORN.plano({ linhas: forn.motivo ? [] : await FORN.linhasDoKit(bling, f.id, forn.id), pai: forn, sku: x.sku, skuPai: v.codigo, vezes: x.vezes });
        if (pl.mudar) faltas.push(...(await FORN.gravar(bling, f.id, pl)).map((t) => qual + t)); else if (pl.aviso) faltas.push(qual + pl.aviso);
      } catch (e) { faltas.push(qual + 'não consegui conferir (' + String(e.message).slice(0, 80) + ')'); }
    }
    return { ok: !faltas.length, faltas };
  }
  return { previa, criarUm, corrigir };
}
module.exports = { criar, tituloDaVariacao, MAX_VARIACOES, LADO_MAX };
