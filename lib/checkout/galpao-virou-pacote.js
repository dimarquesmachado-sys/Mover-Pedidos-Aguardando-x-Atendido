'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/galpao-virou-pacote.js — 📦 O PRODUTO CONTADO NO GALPÃO QUE DEPOIS VIROU PACOTE NO BLING (31/12/2026)

   O dono tinha as lixas folha contadas no SKU de 100 ("100-225x275-SECO-G40", 200 em A-09-03-01, lançadas pelo estoquista). Pra vender no marketplace ele criou o pacote de 5
   ("5x225x275-SECO-G40") e fez do de 100 um kit de 20 × o de 5. No WMS o kit de UM produto é pacote (28/12: bipa-se o pacote e o que se grava são as peças do produto —
   painel/inventario-galpao › kitDeUm), então a busca passou a levar pro de 5… que não tinha nada contado: a contagem de antes ficou presa no código do pacote, a separação
   procura o produto dele e não acha lugar, e o que está no código do pacote nunca baixa. Ele: "Tem q fazer essa passagem sim acontecer, senão some com o q o Adriano contou e
   local".

   Então o ADMIN passa a contagem do pacote pro produto dele, na MESMA posição:
     · quem está nessa situação: o contado com peça que o índice de produtos diz que é kit (o formato da listagem que a varredura já lê: nenhuma chamada ao Bling) — `lista`;
       o que o índice ainda não sabe, o admin digita;
     · antes de mostrar e antes de passar, o Bling é perguntado de novo (`ver`, `passar`): o contado tem cadastro ativo e é kit de UM produto só, com a quantidade dita
       (inteira, de 1 pra cima), e esse produto está ativo e não é kit nem pai. Kit de vários produtos, pai de grade ou o que não é kit: não passa por aqui, e a tela diz;
     · QUANTAS do produto vale cada unidade contada, quem diz é o admin (`vezes`), com a conta à vista e o saldo do Bling ao lado. O Bling sugere (1 pacote = 20), mas a
       contagem pode ter sido feita em outra unidade: o Adriano lançou 200 (de 10 em 10 lixas), não 20 — ali cada unidade contada vale 2 do pacote de 5, não 20. Número
       errado é pior que número ausente: nada é multiplicado sem o admin confirmar;
     · a passagem é a de lib/galpao-estoque › passarPara (tudo ou nada, o histórico "virou", a foto do Bling refeita, e a tarefa 🏷️ de trocar a etiqueta em cada posição: a
       que está nas peças é a do pacote);
     · o Bling que não respondeu não é "não é kit": nada muda, e a tela pede pra tentar de novo.

   criar({ blingGet, CACHE_DIR, lerIndiceEan, agora? }) → {
     lista() → { ok, itens: [{ sku, nome, img, total, locais: [{ endereco, qtd }] }] } | { ok: false, erro }
     ver(sku) → { ok, pacote: { sku, nome, total, locais }, produto: { sku, nome, ean, img, contado }, por_pacote, bling: saldo | null } | { ok: false, st, erro }
     passar({ sku, total: o que a tela mostrou, vezes, quem }) → { ok, para, qtd, de_qtd, posicoes } | { ok: false, st, erro } }
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const GE = require('../galpao-estoque'), { resolverProdutoPorSku } = require('./produto-ativo');

const chave = GE.chaveSku, MAX_VEZES = 10000;
const FORA = 'o Bling não respondeu direito agora — nada mudou, tente de novo em um minuto';
const MUDOU = 'a contagem dele mudou depois que a tela abriu — confira e passe de novo';
const nao = (st, erro) => ({ ok: false, st, erro });
const curto = (e) => String((e && e.message) || e).slice(0, 160);
const maiusc = (v) => String(v == null ? '' : v).trim().toUpperCase();
/* os produtos de um kit, como o Bling os chama (a mesma leitura de lib/checkout/rotas-catalogo › componentesDe) */
function componentesDe(prod) {
  const c = (prod && ((prod.estrutura && (prod.estrutura.componentes || prod.estrutura.itens)) || prod.composicao || prod.componentes)) || [];
  return Array.isArray(c) ? c : [];
}

function criar(o) {
  for (const n of ['blingGet', 'CACHE_DIR', 'lerIndiceEan']) if (!o || !o[n]) throw new Error('lib/checkout/galpao-virou-pacote: falta ' + n);
  const { blingGet, CACHE_DIR, lerIndiceEan } = o, agora = o.agora || Date.now;
  /* uma coisa de cada vez nesta empresa: entre perguntar ao Bling e gravar, outra passagem do mesmo produto não entra no meio */
  let fila = Promise.resolve();
  const naFila = (f) => { const r = fila.then(f, f); fila = r.catch(() => {}); return r; };
  const contagem = () => GE.criar({ arquivo: path.join(CACHE_DIR, 'galpao-estoque.json') });

  /* os contados com peça → Map(SKU → { sku, nome, img, total, locais }). A caixa 2 em diante de um produto em volumes não é produto do Bling: fica de fora */
  function contados() {
    const r = contagem().resumo(); if (!r.ok) throw new Error(r.erro);
    const V = require('../galpao-volume'), m = new Map();
    for (const p of r.produtos) if (p.total > 0 && !V.parte(CACHE_DIR, p.sku)) m.set(chave(p.sku), { sku: p.sku, nome: p.nome || null, img: p.img || null, total: p.total, locais: p.locais.map((l) => ({ endereco: l.endereco, qtd: l.qtd })) });
    return m;
  }
  /* os SKUs que o índice de produtos diz que são kit (ou pai): o que a varredura já leu, sem perguntar nada ao Bling */
  function kitsDoIndice() {
    const idx = lerIndiceEan(), s = new Set();
    if (!idx || typeof idx !== 'object') throw new Error('não consegui ler o índice de produtos');
    for (const k of Object.keys(idx)) { const v = idx[k]; if (v && v.kit === true && v.sku) s.add(chave(v.sku)); }
    return s;
  }
  const fotoDe = (id) => { try { const i = lerIndiceEan() || {}, c = Object.keys(i).find((x) => i[x] && String(i[x].id) === String(id) && i[x].img); return c ? i[c].img : null; } catch (e) { return null; } };

  function lista() {
    try { const c = contados(), kits = kitsDoIndice(); return { ok: true, itens: [...c.keys()].filter((k) => kits.has(k)).map((k) => c.get(k)).sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0)) }; }
    catch (e) { return { ok: false, erro: curto(e) }; }
  }

  /* o cadastro inteiro de um produto, pelo id → o detalhe | null (não respondeu, ou respondeu outro) */
  async function detalhe(id) {
    let r = null; try { r = await blingGet('/produtos/' + encodeURIComponent(id)); } catch (e) { r = null; }
    const q = r && r.ok && r.data && r.data.data;
    return q && String(q.id) === String(id) ? q : null;
  }
  /* o saldo do produto no Bling agora → número | null (não deu pra ler: nunca zero) */
  async function saldoDe(id) {
    try {
      const r = await blingGet('/estoques/saldos?idsProdutos[]=' + encodeURIComponent(id)), arr = (r && r.ok && r.data && r.data.data) || [];
      const e = Array.isArray(arr) ? arr.find((y) => y && y.produto && String(y.produto.id) === String(id)) : null, sv = e && (e.saldoVirtualTotal != null ? e.saldoVirtualTotal : e.saldoFisicoTotal);
      return sv != null && sv !== '' && Number.isFinite(Number(sv)) ? Number(sv) : null;
    } catch (e) { return null; }
  }

  /* o que o Bling diz AGORA do SKU contado → { ok, x: o contado, n: quantos vão no pacote, comp: o cadastro do produto dele } | { ok: false, st, erro } */
  async function olhar(sku) {
    const k = chave(sku); if (!k) return nao(400, 'falta o produto');
    const x = contados().get(k);
    if (!x) return nao(409, 'esse produto não está contado no galpão');
    const r = await resolverProdutoPorSku(x.sku, blingGet);
    if (!r.ativo) return r.inconclusivo ? nao(502, FORA) : nao(409, r.produto ? x.sku + ' está inativo no Bling' : 'não achei ' + x.sku + ' no Bling');
    const q = await detalhe(r.produto.id);
    if (!q || chave(q.codigo) !== k) return nao(502, FORA);
    if (maiusc(q.formato) === 'V') return nao(409, x.sku + ' é produto pai (grade) no Bling: o estoque é das variações — conte cada uma na posição e 🗑️ apague este');
    const cs = componentesDe(q);
    if (!cs.length) return nao(409, x.sku + (maiusc(q.formato) === 'E' ? ' é kit no Bling, mas sem nenhum produto na composição: preencha a composição dele lá' : ' não é kit no Bling: a contagem dele está certa onde está'));
    if (cs.length !== 1) return nao(409, x.sku + ' é um kit de ' + cs.length + ' produtos diferentes: a contagem dele não passa sozinha — conte cada produto na posição e 🗑️ apague o kit');
    const c = cs[0] || {}, idC = (c.produto && c.produto.id) || c.idProduto || c.id, n = Number(c.quantidade || c.qtd);
    if (!idC || !(Number.isInteger(n) && n > 0)) return nao(409, 'o Bling não diz quantos vão no ' + x.sku + ' (um número inteiro): confira a composição dele lá');
    const d = await detalhe(idC);
    if (!d) return nao(502, FORA);
    const cod = String(d.codigo == null ? '' : d.codigo).trim();
    if (!cod) return nao(409, 'o produto do ' + x.sku + ' está sem código (SKU) no Bling: preencha lá primeiro');
    if (chave(cod) === k) return nao(409, x.sku + ' aparece como produto dele mesmo no Bling: confira a composição lá');
    if (maiusc(d.situacao) !== 'A') return nao(409, cod + ' não está ativo no Bling');
    if (['E', 'V'].includes(maiusc(d.formato)) || componentesDe(d).length) return nao(409, cod + ' também é kit ou produto pai no Bling: a contagem não passa pra ele');
    return { ok: true, x, n, comp: Object.assign({}, d, { codigo: cod }) };
  }
  const eanDe = (d) => { const e = String(d.gtin == null ? '' : d.gtin).trim(); return /^\d{8,14}$/.test(e) ? e : null; };

  const ver = (sku) => naFila(async () => {
    try {
      const v = await olhar(sku); if (!v.ok) return v;
      const ja = contados().get(chave(v.comp.codigo));
      return { ok: true, pacote: v.x, produto: { sku: v.comp.codigo, nome: v.comp.nome || null, ean: eanDe(v.comp), img: fotoDe(v.comp.id), contado: ja ? ja.total : 0 }, por_pacote: v.n, bling: await saldoDe(v.comp.id) };
    } catch (e) { return nao(500, curto(e)); }
  });

  const passar = (a) => naFila(async () => {
    try {
      const vezes = a && a.vezes;
      if (!Number.isInteger(vezes) || vezes < 1 || vezes > MAX_VEZES) return nao(400, 'diga quantas do produto vale cada unidade contada (um número inteiro, de 1 a ' + MAX_VEZES + ')');
      const v = await olhar(a.sku); if (!v.ok) return v;
      const y = contados().get(chave(a.sku)); if (!y || y.total !== a.total) return nao(409, MUDOU);   /* (a espera do Bling) */
      const g = contagem().passarPara({ de: v.x.sku, para: { sku: v.comp.codigo, id: String(v.comp.id), nome: v.comp.nome, ean: eanDe(v.comp), img: fotoDe(v.comp.id) }, vezes,
        porque: 'contado antes de virar pacote de ' + v.n + ' × ' + v.comp.codigo, quem: a.quem, agora: agora() });
      return g.ok ? g : nao(g.travado ? 423 : 409, g.erro);
    } catch (e) { return nao(500, curto(e)); }
  });

  return { lista, ver, passar };
}

module.exports = { criar, componentesDe, MAX_VEZES };
