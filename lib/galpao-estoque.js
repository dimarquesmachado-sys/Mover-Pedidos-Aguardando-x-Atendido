'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-estoque.js — O QUE TEM EM CADA ENDEREÇO DO GALPÃO (30/11/2026, contagem que começa em 01/12)

   O dono: "uma área pro estoquista conferir por localização: digitando ou bipando a localização, ver tudo que tem lá de
   produtos, EAN, SKU, título, imagem e quantidade, e conseguir editar também… e se ele quiser mover de um lugar pra
   outro, um De → Para". E: "pode ter um mesmo item em vários lugares", "hoje ele contou a estante 1, amanhã acha o mesmo
   item na estante 3 — tem que somar".

   POR EMPRESA (o produto e o saldo são de cada Bling; o ENDEREÇO é do galpão, lib/galpao-enderecos). Cada endereço guarda
   os SKUs com a quantidade CONTADA ali (quem e quando). O total do produto é a SOMA dos endereços (resumo()). NÃO é
   WMS: a separação continua pegando de qualquer lugar, então o número de cada endereço vale como foto da contagem, não
   como saldo vivo (o dono foi avisado disso).

   Tudo síncrono (ler → mudar → gravar inteiro, com troca atômica): no Node não há duas gravações intercaladas.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const MAX_QTD = 999999;
/* 30/11 — produto que o ADMIN está lançando no Bling agora (rotas-galpao-aprovar): enquanto a aprovação dele está no ar,
   a contagem desse produto não muda (Codex #1021 — senão o Bling receberia a diferença de um número que já não vale).
   Por processo, chave = arquivo da empresa + SKU. */
const _travas = new Set();
const MAX_MOV = 5000;      /* o histórico de movimentos guarda os últimos 5000 */

function chaveSku(sku) { return String(sku == null ? '' : sku).trim().toUpperCase(); }
/* só número inteiro de verdade: Number('') e Number(null) são 0, e 0 TIRA o produto do endereço — campo vazio não pode apagar */
function qtdValida(q) {
  if (typeof q === 'number') return Number.isInteger(q) && q >= 0 && q <= MAX_QTD ? q : null;
  if (typeof q === 'string' && /^\s*\d{1,7}\s*$/.test(q)) { const n = Number(q); return n <= MAX_QTD ? n : null; }
  return null;
}
function texto(v, max) { return v == null ? null : String(v).slice(0, max) || null; }

function criar(opcoes) {
  const arquivo = opcoes && opcoes.arquivo;
  if (!arquivo) throw new Error('galpao-estoque: falta o arquivo');
  const agoraPadrao = () => Date.now();

  function ler() {
    try {
      if (!fs.existsSync(arquivo)) return { itens: {}, mov: [], zerados: {} };
      const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      if (!d || typeof d.itens !== 'object' || !Array.isArray(d.mov)) return null;
      if (!d.zerados || typeof d.zerados !== 'object') d.zerados = {};   /* arquivo de antes do "contado zero" */
      return d;
    } catch (e) { return null; }   /* ilegível NÃO é vazio: quem grava recusa, pra não apagar a contagem */
  }
  function gravar(d) {
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      const tmp = arquivo + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(d));
      fs.renameSync(tmp, arquivo);
      return true;
    } catch (e) { return false; }
  }
  const ERRO_LER = { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' };
  const ERRO_GRAVAR = { ok: false, erro: 'não consegui gravar a contagem do galpão' };

  function locaisDe(d, k) {
    const l = [];
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it.qtd > 0) l.push({ endereco: end, qtd: it.qtd, contado_em: it.contado_em, contado_por: it.contado_por }); }
    return l.sort((a, b) => (a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0));
  }
  /* nome/EAN/foto/id do produto: o que veio agora; senão o que este endereço já tinha; senão o de outro endereço do
     mesmo produto (ele é o mesmo produto em qualquer lugar) */
  const CAMPOS_PRODUTO = [['nome', 200], ['ean', 20], ['img', 500], ['id', 20]];
  function dadosDoProduto(d, k, novo, velho) {
    const r = {};
    for (const [c, max] of CAMPOS_PRODUTO) {
      r[c] = texto(novo && novo[c], max) || (velho && velho[c]) || null;
      if (!r[c]) for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it[c]) { r[c] = it[c]; break; } }
    }
    return r;
  }
  /* o SKU como já está escrito em qualquer endereço do produto: o 1º lançamento vem da busca (o código do Bling, que
     diferencia caixa) e não é trocado por um digitado em outra caixa depois */
  function codigoJa(d, k) {
    for (const end of Object.keys(d.itens)) { const it = d.itens[end][k]; if (it && it.sku) return it.sku; }
    return null;
  }
  function registrarMov(d, m) { d.mov.push(m); if (d.mov.length > MAX_MOV) d.mov.splice(0, d.mov.length - MAX_MOV); }

  const travaDe = (k) => arquivo + '|' + k;
  const TRAVADO = { ok: false, travado: true, erro: 'o admin está lançando este produto no Bling agora — espere uns segundos e lance de novo' };
  /* a aprovação trava o produto enquanto lê, confere e lança; → true se travou (false = já está travado) */
  function travar(sku) { const c = travaDe(chaveSku(sku)); if (_travas.has(c)) return false; _travas.add(c); return true; }
  function soltar(sku) { _travas.delete(travaDe(chaveSku(sku))); }

  /* o estoquista contou `qtd` do produto no endereço (0 = não está lá) → { ok, item|null, de, locais } */
  function definir(o) {
    const endereco = String(o && o.endereco || ''), k = chaveSku(o && o.sku), q = qtdValida(o && o.qtd);
    if (!endereco) return { ok: false, erro: 'falta o endereço' };
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    if (q == null) return { ok: false, erro: 'quantidade inválida (número inteiro de 0 a ' + MAX_QTD + ')' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString();
    const lugar = d.itens[endereco] || (d.itens[endereco] = {});
    const antes = lugar[k] ? lugar[k].qtd : 0;
    const codigo = codigoJa(d, k) || (d.zerados[k] && d.zerados[k].sku) || String(o.sku).trim();
    const dados = dadosDoProduto(d, k, o.produto, lugar[k] || d.zerados[k]);
    if (q === 0) delete lugar[k];
    else lugar[k] = Object.assign({ sku: codigo, qtd: q }, dados, { contado_em: quando, contado_por: texto(o.quem, 60) });
    if (!Object.keys(lugar).length) delete d.itens[endereco];
    /* CONTADO ZERO (Codex #1021): o produto que fica sem nenhum lugar por um "0" do estoquista não some da contagem — vira
       "contado 0", diferente de "nunca contado", pra o admin poder aprovar a baixa até zero. Contou de novo em algum
       lugar, deixa de ser zero. */
    if (q > 0) delete d.zerados[k];
    else if (!locaisDe(d, k).length) d.zerados[k] = Object.assign({ sku: codigo }, dados, { contado_em: quando, contado_por: texto(o.quem, 60), em: endereco });
    registrarMov(d, { tipo: 'contagem', endereco, sku: k, de: antes, para: q, quem: texto(o.quem, 60), quando });
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, item: q ? Object.assign({ endereco }, d.itens[endereco][k]) : null, de: antes, locais: locaisDe(d, k) };
  }

  /* De → Para: `qtd` (ou tudo, sem qtd) do produto sai de um endereço e entra no outro → { ok, de, para, locais } */
  function mover(o) {
    const de = String(o && o.de || ''), para = String(o && o.para || ''), k = chaveSku(o && o.sku);
    if (!de || !para) return { ok: false, erro: 'falta o endereço de origem ou o de destino' };
    if (de === para) return { ok: false, erro: 'origem e destino são o mesmo endereço' };
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    if (_travas.has(travaDe(k))) return TRAVADO;
    const d = ler(); if (!d) return ERRO_LER;
    const origem = d.itens[de] && d.itens[de][k];
    if (!origem) return { ok: false, erro: 'esse produto não está contado em ' + de };
    const q = (o.qtd == null || o.qtd === '') ? origem.qtd : qtdValida(o.qtd);
    if (q == null || q < 1) return { ok: false, erro: 'quantidade inválida' };
    if (q > origem.qtd) return { ok: false, erro: 'em ' + de + ' estão contados ' + origem.qtd + ' — não dá pra mover ' + q };
    const quando = new Date(o.agora == null ? agoraPadrao() : o.agora).toISOString(), quem = texto(o.quem, 60);
    const destino = d.itens[para] || (d.itens[para] = {});
    const ja = destino[k] ? destino[k].qtd : 0;
    if (ja + q > MAX_QTD) return { ok: false, erro: 'a quantidade no destino passaria de ' + MAX_QTD };
    destino[k] = Object.assign({ sku: (destino[k] || origem).sku, qtd: ja + q }, dadosDoProduto(d, k, origem, destino[k]), { contado_em: quando, contado_por: quem });
    if (origem.qtd - q === 0) delete d.itens[de][k];
    else d.itens[de][k] = Object.assign({}, origem, { qtd: origem.qtd - q, contado_em: quando, contado_por: quem });
    if (!Object.keys(d.itens[de]).length) delete d.itens[de];
    registrarMov(d, { tipo: 'mover', de, para, sku: k, qtd: q, quem, quando });
    if (!gravar(d)) return ERRO_GRAVAR;
    return { ok: true, de: { endereco: de, qtd: origem.qtd - q }, para: { endereco: para, qtd: ja + q }, locais: locaisDe(d, k) };
  }

  /* o que está contado num endereço → { ok, itens:[{sku, qtd, nome, ean, img, id, contado_em, contado_por}] } */
  function doEndereco(endereco) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const lugar = d.itens[String(endereco || '')] || {};
    const itens = Object.keys(lugar).map((k) => Object.assign({}, lugar[k]))
      .sort((a, b) => String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'));
    return { ok: true, itens };
  }

  /* onde o produto está contado → { ok, sku, codigo, locais:[{endereco, qtd…}], total }
     (`sku` é a chave, em maiúsculas; `codigo` é o SKU como o Bling escreve — o Bling diferencia caixa no código) */
  function ondeEsta(sku) {
    const k = chaveSku(sku);
    if (!k) return { ok: false, erro: 'falta o SKU do produto' };
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const locais = locaisDe(d, k);
    return { ok: true, sku: k, codigo: codigoJa(d, k), locais, total: locais.reduce((s, l) => s + l.qtd, 0) };
  }

  /* por produto, a soma de todos os endereços (a base da aprovação do admin) */
  function resumo() {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const m = {};
    /* contado ZERO: entra com total 0 e sem lugar (o último "0" diz onde e quem) */
    for (const k of Object.keys(d.zerados)) {
      const z = d.zerados[k];
      m[k] = { sku: z.sku, nome: z.nome, ean: z.ean, img: z.img, id: z.id, total: 0, locais: [], ultimo_em: z.contado_em, zerado: { em: z.em, por: z.contado_por } };
    }
    for (const end of Object.keys(d.itens)) for (const k of Object.keys(d.itens[end])) {
      const it = d.itens[end][k]; if (!(it.qtd > 0)) continue;
      const r = m[k] || (m[k] = { sku: it.sku, nome: it.nome, ean: it.ean, img: it.img, id: it.id, total: 0, locais: [], ultimo_em: null });
      r.total += it.qtd; r.locais.push({ endereco: end, qtd: it.qtd, contado_em: it.contado_em, contado_por: it.contado_por });
      if (!r.ultimo_em || it.contado_em > r.ultimo_em) r.ultimo_em = it.contado_em;
      for (const c of ['nome', 'ean', 'img', 'id']) if (!r[c] && it[c]) r[c] = it[c];
    }
    return { ok: true, produtos: Object.keys(m).sort().map((k) => Object.assign(m[k], { chave: k })) };
  }

  function movimentos(limite) {
    const d = ler(); if (!d) return { ok: false, erro: 'não consegui ler a contagem do galpão' };
    const n = Math.max(1, Math.min(MAX_MOV, Number(limite) || 200));
    return { ok: true, mov: d.mov.slice(-n).reverse() };
  }

  return { definir, mover, doEndereco, ondeEsta, resumo, movimentos, travar, soltar };
}

module.exports = { criar, chaveSku, MAX_QTD, MAX_MOV };
