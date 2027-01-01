'use strict';
/* lib/drive-imagens-kit-variacoes.js — o kit de um produto pai COM VARIAÇÕES (tela Criar kits, todas as empresas).
   O dono, 28/12/2026: "Tenho 1 produto pai, de 1 unidade, mas tem variações. Queria criar agora o mesmo, um kit, porém com 250 unidades. tem como?"
     · o kit nasce com as MESMAS variações, e cada uma é uma composição: N da variação igual do pai (o Bling aceita variação de formato E). Assim o estoque de cada
       cor/tamanho do kit sai do estoque certo;
     · preço, peso e fornecedor de cada variação: os da variação do pai × N; o que ela não tem (fornecedor), o do produto pai;
     · a caixa é uma só pro kit. Empilhado na menor medida, como no kit simples; passou de LADO_MAX, vai em branco (250 empilhados dá metros: número errado é pior que
       número ausente) e a tela pede a medida;
     · SKU: o que começa com "1x" troca o 1 ("1x-ABC" → "250x-ABC"); os outros seguem a regra do kit simples; (31/12) a variação que é um GRÃO, no kit que termina em
       -PAI, leva o SKU do kit sem o -PAI + "-G" + o grão ("40xAE-8f-225mm-G100" — `skuDoGrao`);
     · o kit que JÁ existe não é recriado; o que se corrige nele é o fornecedor de cada variação (`corrigir`), só nas que são mesmo N da variação do pai;
     · SKU que já existe, do kit ou de qualquer variação: nada é criado. Variação inativa não entra. Depois de criar, cada variação é lida e conferida;
     · (31/12) a VARIAÇÃO EXTRA, sem composição (a "A COMBINAR" das lixas), quando a pessoa pede: lib/drive-imagens-kit-extra. No kit que já existe ela não é aviso;
     · (31/12) a extra que se chama "A COMBINAR" avisa o ROBÔ DAS LIXAS (o catálogo dele), na empresa que o tem: lib/drive-imagens-kit-robo. Só depois de o kit nascer.
   A conta de cada item é a do kit simples (lib/drive-imagens-kit), passada em `K`. */
const FORN = require('./drive-imagens-kit-fornecedor'), FOTOS = require('./drive-imagens-kit-fotos'), EXTRA = require('./drive-imagens-kit-extra'), ROBO = require('./drive-imagens-kit-robo');
const MAX_VARIACOES = 40, LADO_MAX = 100;
const filhas = (base) => (base && base.formato === 'V' && Array.isArray(base.variacoes) ? base.variacoes : []);
const nomeDaVariacao = (v) => String(((v && v.variacao) || {}).nome || '').trim();

/** (31/12) O SKU da variação do kit, no padrão do dono: "-PAI eu uso só no produto pai … As variações eu tiro o -PAI do final", "sempre coloco G40, G60 ou G80 no SKU da
    variação sinalizando qual o grão q é", "total x código da lixa: 40xAE-8f-225mm-G100" → o SKU do KIT sem o -PAI + "-G" + o grão. A variação do pai dele é
    "10-AE-8f-g100-225mm" (o grão no meio): só trocar o número da frente daria "40xAE-8f-g100-225mm", fora do padrão ("no criar Kits, a gente já sai com o padrão
    configurado"). Só quando se sabe: a variação é UM grão em número ("GRÃO:100") e o kit termina em -PAI; no resto fica o `sugerido` (a regra do kit simples sobre o SKU da
    variação do pai). */
function skuDoGrao(skuDoKit, v, sugerido) { const g = /^GRAO ?: ?(\d{1,5})$/.exec(EXTRA.igual(nomeDaVariacao(v))); return g && /.-PAI$/i.test(skuDoKit) ? String(skuDoKit).replace(/-PAI$/i, '') + '-G' + g[1] : sugerido; }

/** O título da variação: o do kit e o que ela é ("Cor:Azul"), dentro das 120 letras do Bling (quem encurta é o título, nunca a variação). */
function tituloDaVariacao(nomeKit, v) { const q = nomeDaVariacao(v); return (String(nomeKit).slice(0, Math.max(0, 119 - q.length)).trim() + ' ' + q).trim(); }

/** (31/12) O que dá pra acertar no fornecedor das variações, dizendo o que está HOJE no Bling e como VAI FICAR — o dono, vendo "Fornecedor de 16 variações (…): o do produto
    de origem, custo e compra 3 × o dele, código e descrição iguais ao SKU, garantia 3": "podia dizer o q tá hj no Bling, e pelo q vai alterar, pra eu conferir". Cada variação
    traz as partes dela (lib/drive-imagens-kit-fornecedor › `partes`); as que mudam IGUAL saem juntas numa linha só (16 grãos com o mesmo custo = 1 linha), e aí o que é o SKU
    de cada uma é dito assim, sem escolher o de uma. `planos`: [{ qual, sku, pl }] → [texto] */
function oQueMuda(planos) {
  const grupos = new Map(), semSku = (p, troca) => p.pl.partes.map(([r, tem, vai, ehSku]) => [r, tem, ehSku && String(vai) === String(p.sku) ? troca(tem) : vai]);
  for (const p of planos) { const chave = JSON.stringify(semSku(p, () => 0)); grupos.set(chave, (grupos.get(chave) || []).concat([p])); }
  return [...grupos.values()].map((g) => (g.length === 1 ? 'Fornecedor da ' + g[0].qual + ': ' + FORN.emTexto(g[0].pl.partes)
    : 'Fornecedor de ' + g.length + ' variações (' + g.map((p) => p.qual).join(', ') + '): ' + FORN.emTexto(semSku(g[0], (tem) => (tem == null ? 'iguais ao SKU de cada uma' : 'o SKU de cada uma')))));
}

/** O fornecedor da variação; sem um próprio, o do pai. Não ler, ter sem custo ou ter vários sem padrão não é não ter: aí não vai nenhum, e fica dito (Codex #2410). */
const fornecedorDe = (dela, doPai) => (dela.semNenhum ? doPai : dela);

/** @param {{ bling: any, rotulo: string, K: any, conta?: string }} o */
function criar({ bling, rotulo, K, conta }) {
  /* o que o robô das lixas precisa saber deste pai, pra prévia, pro pedido e pro kit que já existe */
  const paraORobo = (perfil, base, vs, vezes) => ({ conta, perfil, base, vs, vezes, itens: K.itensDoPai(base.nome) });
  /* o cadastro inteiro de cada variação ativa → { vs, nomes } | { erro }. `nomes`: o de TODAS as variações do pai (as inativas também), resolvido como em
     `drive-imagens-kit-extra › nomesDoPai` (o da lista do produto; faltando, o do cadastro lido; sem nenhum, vazio) — é com eles que se diz quem é extra */
  async function ler(base) {
    const l = filhas(base).filter((v) => v && v.id); if (!l.length) return { erro: 'o ' + base.codigo + ' é um produto com variações, e o Bling não devolveu nenhuma' };
    if (l.length > MAX_VARIACOES) return { erro: 'o ' + base.codigo + ' tem ' + l.length + ' variações: aqui vão até ' + MAX_VARIACOES };
    const vs = [], nomes = [];
    for (const f of l) {
      const v = await bling.buscarProdutoPorId(f.id); if (!v) return { erro: 'o Bling não devolveu a variação ' + (f.codigo || f.id) };
      nomes.push(nomeDaVariacao(f) || nomeDaVariacao(v));
      if (!nomeDaVariacao(v)) v.variacao = f.variacao; if (v.situacao && v.situacao !== 'A') continue;
      if (!String(v.codigo || '').trim()) return { erro: 'a variação "' + (nomeDaVariacao(v) || v.id) + '" está sem código (SKU) no Bling: preencha primeiro' };
      if (!nomeDaVariacao(v)) return { erro: 'não consegui ler que variação é a ' + v.codigo };
      if (v.formato === 'E' || K.componentesDe(v).length) return { erro: 'a variação ' + v.codigo + ' já é um kit: use o produto pai dela' };
      vs.push(v);
    }
    return vs.length ? { vs, nomes } : { erro: 'todas as variações do ' + base.codigo + ' estão inativas no Bling' };
  }
  const caixaDe = (base, vs, vezes) => {
    const chave = (p) => JSON.stringify(K.medidasCm(p)), cheia = (p) => { const c = K.medidasCm(p); return c.altura > 0 && c.largura > 0 && c.profundidade > 0; };
    const alguma = (p) => { const c = K.medidasCm(p); return c.altura > 0 || c.largura > 0 || c.profundidade > 0; };
    /* as variações com a mesma medida: vale a delas; sem nenhuma, a do pai; diferentes entre si, ou com medida pela metade: não dá pra saber */
    const com = vs.filter(alguma), quem = com.length ? (cheia(com[0]) && com.every((v) => chave(v) === chave(com[0])) ? com[0] : null) : cheia(base) ? base : null; if (!quem) return {};
    const c = K.empilhar(K.medidasCm(quem), vezes); return Math.max(c.altura, c.largura, c.profundidade) > LADO_MAX ? {} : c;
  };

  async function previa(base, vezesLista, perfil) {
    const { vs, nomes, erro } = await ler(base); if (erro) return { erro };
    const doPai = await FORN.doPai(bling, base), forn = new Map(); for (const v of vs) { forn.set(v.id, fornecedorDe(await FORN.doPai(bling, v), doPai)); }
    const kits = [];
    for (const s of K.sugerir(base, vezesLista)) {
      if (s.erro) { kits.push(s); continue; }
      const cx = caixaDe(base, vs, s.vezes), k = Object.assign(s, { altura: cx.altura || null, largura: cx.largura || null, profundidade: cx.profundidade || null, peso: null, custo: null, semCaixa: !cx.altura });
      k.variacoes = vs.map((v) => { const x = K.sugerir(Object.assign({}, v, { nome: base.nome }), [s.vezes])[0], f = forn.get(v.id); return { id: v.id, nome: nomeDaVariacao(v), doPai: v.codigo, sku: skuDoGrao(s.sku, v, x.sku), preco: x.preco, peso: x.peso, custo: f.motivo ? null : FORN.totalDoKit(f, s.vezes) }; });
      const kit = await bling.buscarProdutoPorCodigo(k.sku); let a = kit.encontrado ? await doKitQueExiste(kit.id, base, vs, forn, s.vezes, nomes) : null;
      /* (31/12) o kit que nasceu com o SKU que uma regra de antes sugeria (de manhã de 31/12 a tela sugeriu "20-…-PAI"; antes disso, "2x10-…-PAI"; hoje, "20x…-PAI"), ou digitado com o total na frente do SKU do pai ("20x10-…-PAI"): vale quando é mesmo deste pai (alguma variação é N x a do pai), e
         a tela passa a tratar dele por esse SKU — senão ela deixava de reconhecê-lo e oferecia criar outro igual. Achou o SKU e não conseguiu ler (o kit, ou alguma variação
         dele): não sabe se é o kit — não oferece criar outro, e a tela diz o que não leu */
      if (!a) for (const antes of K.skusDeAntes(base, s.vezes)) { const ka = await bling.buscarProdutoPorCodigo(antes), aa = ka.encontrado ? await doKitQueExiste(ka.id, base, vs, forn, s.vezes, nomes) : null; if (aa && (aa.naoLeu || (!aa.erro && aa.casadas))) { a = aa; k.sku = antes; break; } }
      if (a) { Object.assign(k, { jaExiste: true, acertar: a.mudar || [], naoAcerta: a.erro || null, aviso: a.aviso || null, extras: a.extras || [], comComposicao: a.comComposicao || [] }, a.fotos);
        /* o robô das lixas: só no kit que é mesmo deste pai (alguma variação é N x a do pai) */
        const rb = a.erro || !a.casadas ? null : ROBO.doKit(paraORobo(perfil, base, vs, s.vezes), a.extrasInfo); if (rb) k.robo = rb; kits.push(k); continue; }
      const tem = []; for (const sku of k.variacoes.map((v) => v.sku)) if ((await bling.buscarProdutoPorCodigo(sku)).encontrado) tem.push(sku);
      if (tem.length) { k.jaExiste = true; k.acertar = []; k.naoAcerta = 'Já existe no Bling: ' + tem.join(', ') + '. O kit ' + k.sku + ' não existe, e não crio com esses SKUs já usados: troque o SKU ou apague o que existe.'; }
      /* a variação extra, sem composição, que a pessoa pode pedir neste kit (o custo: o das variações, quando é um só) */
      else { const f = EXTRA.fornecedor(vs.map((v) => forn.get(v.id))); k.extra = Object.assign(EXTRA.sugerir(k, vs.map(nomeDaVariacao), nomes), { custo: f.motivo ? null : FORN.totalDoKit(f, s.vezes) }); }
      /* o robô das lixas, na extra que pode nascer (só na empresa dele: lib/drive-imagens-kit-robo) */
      if (k.extra && k.extra.pode) { const rb = ROBO.doNovo(paraORobo(perfil, base, vs, s.vezes)); if (rb) k.extra.robo = rb; }
      kits.push(k);
    }
    const semForn = [...forn.values()].find((f) => f.motivo);
    return { base: { sku: base.codigo, nome: base.nome, preco: K.num(base.preco), variacoes: vs.length, fornecedor: null, semFornecedor: semForn ? semForn.motivo : null, fotos: FOTOS.origem([base, ...vs]) }, kits };
  }

  /** O fornecedor de cada variação do kit que já existe → { planos: [{ id, qual, sku, pl }], mudar: [texto], aviso } | { erro } */
  async function doKitQueExiste(idKit, base, vs, forn, vezes, nomes) {
    const kit = await bling.buscarProdutoPorId(idKit); if (!kit) return { erro: 'o Bling não devolveu o kit que já existe: aperte "Ver os kits" de novo', naoLeu: true };
    if (!filhas(kit).length) return { erro: 'o ' + kit.codigo + ' já existe no Bling, e não é um kit com variações: não mexo nele' };
    const planos = [], avisos = [], comComposicao = [], achou = new Set(), dele = [], extras = [], extrasInfo = [];
    for (const f of filhas(kit)) {
      const x = await bling.buscarProdutoPorId(f.id), qual = nomeDaVariacao(x) || nomeDaVariacao(f) || f.codigo; if (!x) { avisos.push([qual, 'não consegui ler no Bling', true]); continue; }
      /* a variação extra, sem composição: é do kit, não tem fornecedor da estrutura pra acertar, e as fotos dela são as do produto pai */
      if (EXTRA.ehExtra(K, x, nomeDaVariacao(x) || nomeDaVariacao(f), nomes)) { extras.push(qual); extrasInfo.push({ nome: nomeDaVariacao(x) || nomeDaVariacao(f), sku: String(x.codigo || f.codigo || '').trim() }); dele.push([true, !FOTOS.quantas(x)]); continue; }
      dele.push([!!FOTOS.variacaoDe(K, x, base, vezes), !FOTOS.quantas(x)]);
      const cs = K.componentesDe(x), c = cs[0], v = cs.length === 1 && vs.find((y) => String(y.id) === String(((c.produto || c.componente) || {}).id));
      if (!v || K.num(c.quantidade) !== vezes) { avisos.push([qual, 'não é ' + vezes + ' x uma variação ativa do produto pai: não mexo']); continue; }
      achou.add(v.id); comComposicao.push(qual); const pai = forn.get(v.id); let linhas = [];
      if (!pai.motivo) try { linhas = await FORN.linhasDoKit(bling, x.id, pai.id); } catch (e) { avisos.push([qual, 'não consegui ler o fornecedor no Bling', true]); continue; }
      const pl = FORN.plano({ linhas, pai, sku: x.codigo, skuPai: v.codigo, vezes, origem: 'o da variação igual do ' + base.codigo });
      if (pl.mudar) planos.push({ id: x.id, qual, sku: x.codigo, pl }); else if (pl.aviso) avisos.push([qual, pl.aviso, pl.naoLeu]);
    }
    const faltam = vs.filter((v) => !achou.has(v.id)); if (faltam.length && !avisos.length) avisos.push([faltam.map(nomeDaVariacao).join(', '), 'não está no kit']);
    /* o que a cópia das fotos vai poder mexer: as que são do pai; e o pai do kit, só se todas são (lib/drive-imagens-kit-fotos) */
    const boas = dele.filter((d) => d[0]), pai = boas.length === filhas(kit).length ? 1 : 0, fotos = { produtos: pai + boas.length, semFotos: (pai && !FOTOS.quantas(kit) ? 1 : 0) + boas.filter((d) => d[1]).length };
    const texto = (l) => l.map(([q, t]) => q + ': ' + t).join('; ') || null;
    return { planos, fotos, extras, comComposicao, extrasInfo, casadas: achou.size, aviso: texto(avisos), naoLeu: texto(avisos.filter((a) => a[2])), mudar: oQueMuda(planos) };
  }

  /** Acerta o fornecedor das variações do kit que já existe: lê de novo, grava só onde falta e confere. */
  async function corrigir(base, sku, vezes, quem) {
    const { vs, nomes, erro } = await ler(base); if (erro) return { erro };
    const r = await bling.buscarProdutoPorCodigo(sku); if (!r.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
    const doPai = await FORN.doPai(bling, base), forn = new Map(); for (const v of vs) forn.set(v.id, fornecedorDe(await FORN.doPai(bling, v), doPai));
    const a = await doKitQueExiste(r.id, base, vs, forn, vezes, nomes); if (a.erro) return { erro: a.erro };
    const resta = a.naoLeu ? [a.naoLeu] : [];
    if (a.planos.length) console.log('[' + rotulo + ' KIT] ' + quem + ' pôs o fornecedor em ' + a.planos.length + ' variações do ' + sku);
    for (const p of a.planos) resta.push(...(await FORN.gravar(bling, p.id, p.pl)).map((t) => p.qual + ': ' + t));
    return { ok: !resta.length, mudou: a.mudar, resta, aviso: a.naoLeu ? null : a.aviso };
  }

  /** Desliga o robô das lixas pro SKU da "A COMBINAR" → { ok: true, sku } | { erro }. Não vai ao Bling (lib/drive-imagens-kit-robo diz por quê). */
  const desligarRobo = (skuDaExtra, quem, perfil) => { const r = ROBO.desligar({ conta, perfil }, skuDaExtra, quem); if (r.ok) console.log('[' + rotulo + ' KIT] ' + quem + ' desligou o robô das lixas pra ' + r.sku); return r; };

  /** Liga o robô das lixas na "A COMBINAR" do kit que já existe → { ok: true, robo } | { erro }. O kit é lido do Bling agora: o SKU da variação vem de lá. */
  async function ligarRobo(base, sku, vezes, pedido, quem, perfil) {
    const { vs, nomes, erro } = await ler(base); if (erro) return { erro };
    const kit = await bling.buscarProdutoPorCodigo(sku); if (!kit.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
    const semForn = new Map(vs.map((v) => [v.id, { motivo: 'não lido' }]));   /* aqui o fornecedor não interessa: nada dele é lido nem gravado */
    const a = await doKitQueExiste(kit.id, base, vs, semForn, vezes, nomes); if (a.erro) return { erro: a.erro };
    if (!a.casadas) return { erro: 'o ' + sku + ' do Bling não é ' + vezes + ' x nenhuma variação do ' + base.codigo + ': não mexo no robô por ele' };
    const o = paraORobo(perfil, base, vs, vezes), m = ROBO.ligar(o, a.extrasInfo, pedido, quem); if (m.erro) return { erro: m.erro };
    console.log('[' + rotulo + ' KIT] ' + quem + ' ligou o robô das lixas no ' + sku);
    return { ok: true, robo: ROBO.doKit(o, a.extrasInfo) };
  }

  /* o que a tela mandou → { k, itens: [{ v, k }], extra?, robo? } | { erro } */
  function conferirPedido(base, vs, pedido, nomes, perfil) {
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
    /* a variação extra, sem composição: a mesma régua das outras, e nem o SKU nem o código de barras de nenhuma delas */
    const x = EXTRA.doPedido({ K, base, vs, nomes, titulo: (v) => tituloDaVariacao(nome, v) }, pedido); if (x.erro) return { erro: x.erro };
    if (x.extra) {
      if (skus.has(x.extra.k.sku.toUpperCase())) return { erro: 'a variação extra não pode ter o SKU de outra variação: ' + x.extra.k.sku }; skus.add(x.extra.k.sku.toUpperCase());
      if (x.extra.k.ean && eans.has(x.extra.k.ean)) return { erro: 'duas variações com o mesmo código de barras: ' + x.extra.k.ean };
      precos.push(x.extra.k.preco);
    }
    const p = K.validar({ vezes: pedido.vezes, sku: pedido.sku, nome, preco: Math.min(...precos), altura: pedido.altura, largura: pedido.largura, profundidade: pedido.profundidade }, base.codigo); if (p.erro) return { erro: p.erro };
    if (skus.has(p.kit.sku.toUpperCase())) return { erro: 'o SKU do kit não pode ser igual ao de uma variação' };
    /* avisar o robô das lixas da "A COMBINAR": o que dá pra conferir, conferido ANTES de criar o kit */
    const rb = ROBO.doPedido(paraORobo(perfil, base, vs, p.kit.vezes), x.extra || null, x.extra ? pedido.extra.robo : undefined); if (rb.erro) return { erro: rb.erro };
    return { k: p.kit, itens, extra: x.extra || null, robo: rb.robo || null };
  }

  function corpoDe(base, k, itens, extra) {
    const c = K.montarCorpo(base, k); delete c.estrutura; c.formato = 'V';
    c.variacoes = itens.map(({ v, k: x }, i) => Object.assign(K.montarCorpo(Object.assign({}, v, { nome: base.nome, tributacao: v.tributacao || base.tributacao, marca: v.marca || base.marca, categoria: (v.categoria && v.categoria.id) ? v.categoria : base.categoria }), x),
      { variacao: { nome: nomeDaVariacao(v), ordem: i + 1, produtoPai: { cloneInfo: false } } }));
    /* a extra vai por último, com a descrição do produto pai e o cadastro fiscal das irmãs (o da 1ª variação) */
    if (extra) { const v = itens[0].v; c.variacoes.push(EXTRA.corpo(K, Object.assign({}, base, { tributacao: v.tributacao || base.tributacao, marca: v.marca || base.marca, categoria: (v.categoria && v.categoria.id) ? v.categoria : base.categoria }), extra, itens.length + 1)); }
    return c;
  }

  async function criarUm(base, pedido, quem, emCurso, perfil) {
    const { vs, nomes, erro } = await ler(base); if (erro) return { erro };
    const q = conferirPedido(base, vs, pedido, nomes, perfil); if (q.erro) return { erro: q.erro };
    const { k, itens, extra } = q, todos = [k.sku, ...itens.map((i) => i.k.sku), ...(extra ? [extra.k.sku] : [])], chaves = todos.map((s) => s.toUpperCase());
    if (chaves.some((c) => emCurso.has(c))) return { erro: 'este SKU já está sendo criado agora' }; chaves.forEach((c) => emCurso.add(c));
    try {
      for (const s of todos) if ((await bling.buscarProdutoPorCodigo(s)).encontrado) return { jaExiste: true, erro: 'o ' + s + ' já existe no Bling — não criei nada' };
      const corpo = corpoDe(base, k, itens, extra); let id = null;
      try { const r = await bling.blingReq('POST', '/produtos', corpo); id = r && r.data && r.data.id; }
      catch (e) { if (/ 4(?!08)\d\d[: ]/.test(e.message)) return { erro: 'o Bling recusou, e nada foi criado: ' + e.message.slice(0, 260) }; console.error('[' + rotulo + ' KIT] ' + k.sku + ': resposta perdida — ' + e.message); }
      if (!id) {
        let a; try { a = await bling.buscarProdutoPorCodigo(k.sku); } catch (e) { a = null; }
        if (!a || !a.encontrado) return { incerto: true, erro: 'o Bling não confirmou: não sei se foi criado. Procure o ' + k.sku + ' no Bling antes de tentar de novo' };
        id = a.id;
      }
      console.log('[' + rotulo + ' KIT] ' + quem + ' criou ' + k.sku + ' (id ' + id + ') com ' + itens.length + ' variações, cada uma ' + k.vezes + ' x a do ' + base.codigo + (extra ? ', e a extra "' + extra.nome + '" (' + extra.k.sku + '), sem composição' : ''));
      const r = await conferirCriado(id, base, k, itens, corpo, extra), noBling = r.extraSku; delete r.extraSku;
      if (q.robo) {
        /* o kit JÁ nasceu: o que der errado daqui pra frente é falta de conferência, nunca "nada foi criado" */
        let a; try { a = noBling ? ROBO.avisar(q.robo, noBling, quem) : { erro: 'não consegui confirmar a variação "' + extra.nome + '" no kit criado' }; } catch (e) { a = { erro: String(e.message).slice(0, 120) }; }
        if (a.erro) { r.ok = false; r.faltas.push('o robô das lixas NÃO foi avisado: ' + a.erro + '. Aperte "Ver os kits": o kit que já existe tem o botão de ligar'); } else r.robo = a.texto;
      }
      return Object.assign({ criado: true, id, sku: k.sku }, r);
    } catch (e) { return { erro: 'nada foi criado: ' + e.message.slice(0, 200) }; }
    finally { chaves.forEach((c) => emCurso.delete(c)); }
  }

  async function conferirCriado(id, base, k, itens, corpo, extra) {
    const faltas = [], forns = [], avisos = [], esperadas = itens.length + (extra ? 1 : 0); let p, extraSku = null;
    try { p = await bling.buscarProdutoPorId(id); if (!p) throw new Error('vazio'); } catch (e) { return { ok: false, faltas: ['não consegui ler de volta pra conferir (' + e.message.slice(0, 80) + ')'] }; }
    const dele = filhas(p), doPai = await FORN.doPai(bling, base);
    if (dele.length !== esperadas) faltas.push('ficou com ' + dele.length + ' variações, e não ' + esperadas);
    for (let i = 0; i < itens.length; i++) {
      const { v, k: x } = itens[i], qual = nomeDaVariacao(v) + ': ';
      try {
        const f = dele.find((y) => String(y.codigo || '').toUpperCase() === x.sku.toUpperCase()); if (!f || !f.id) { faltas.push(qual + 'não achei a ' + x.sku + ' no kit criado'); continue; }
        faltas.push(...K.conferir(await bling.buscarProdutoPorId(f.id), v, x, corpo.variacoes[i]).map((t) => qual + t));
        const forn = fornecedorDe(await FORN.doPai(bling, v), doPai); forns[i] = forn;
        const pl = FORN.plano({ linhas: forn.motivo ? [] : await FORN.linhasDoKit(bling, f.id, forn.id), pai: forn, sku: x.sku, skuPai: v.codigo, vezes: x.vezes });
        if (pl.mudar) faltas.push(...(await FORN.gravar(bling, f.id, pl)).map((t) => qual + t)); else if (pl.aviso) faltas.push(qual + pl.aviso);
      } catch (e) { faltas.push(qual + 'não consegui conferir (' + String(e.message).slice(0, 80) + ')'); }
    }
    if (extra) {
      /* a extra: sem composição, com o nome e o preço pedidos; o fornecedor das irmãs, quando é um só (lib/drive-imagens-kit-extra) */
      const qual = extra.nome + ': ';
      try {
        const f = dele.find((y) => String(y.codigo || '').toUpperCase() === extra.k.sku.toUpperCase());
        if (!f || !f.id) faltas.push(qual + 'não achei a ' + extra.k.sku + ' no kit criado');
        else {
          extraSku = String(f.codigo).trim();   /* como o Bling gravou: é o SKU que vai chegar na venda */
          const x = await bling.buscarProdutoPorId(f.id); faltas.push(...EXTRA.conferirCriada(K, x, nomeDaVariacao(x) || nomeDaVariacao(f), extra, corpo.variacoes[itens.length]).map((t) => qual + t));
          for (let i = 0; i < itens.length; i++) if (!forns[i]) forns[i] = fornecedorDe(await FORN.doPai(bling, itens[i].v), doPai);   /* a que não chegou a ser lida acima */
          const forn = EXTRA.fornecedor(forns);
          if (forn.motivo) avisos.push('A variação "' + extra.nome + '" ficou sem fornecedor: ' + forn.motivo + '.');
          else { const pl = FORN.plano({ linhas: await FORN.linhasDoKit(bling, f.id, forn.id), pai: forn, sku: extra.k.sku, skuPai: base.codigo, vezes: extra.k.vezes }); if (pl.mudar) faltas.push(...(await FORN.gravar(bling, f.id, pl)).map((t) => qual + t)); else if (pl.aviso) faltas.push(qual + pl.aviso); }
        }
      } catch (e) { faltas.push(qual + 'não consegui conferir (' + String(e.message).slice(0, 80) + ')'); }
    }
    return extra ? { ok: !faltas.length, faltas, avisos, extraSku } : { ok: !faltas.length, faltas };
  }
  return { previa, criarUm, corrigir, ligarRobo, desligarRobo };
}
module.exports = { criar, tituloDaVariacao, oQueMuda, MAX_VARIACOES, LADO_MAX };
