'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS VENDAS DO MERCADO LIVRE QUE TIVERAM DINHEIRO DEVOLVIDO, PELO EXTRATO DO MERCADO PAGO (30/12/2026, peça única, as três empresas).

   O dono, sobre as devoluções no financeiro: "Nao da pra fazer no achismo. Tem.q ser no centavo, real, com prova e conferência" … "Mlivre shopee
   tiktok magalu sao os principais canais de venda … e ja tem api. Descobre e puxa tudo de la o q precisar."

   Medido numa das empresas (extrato de 01/10 a 23/12, venda a venda): de cada 100 vendas com dinheiro devolvido em reclamação, o dashboard já tira
   96 da receita (as outras são devolução de parte da venda); o que ninguém conferia é a NOTA de cada uma — a que segue valendo paga imposto de venda desfeita. A conferência das
   notas (lib/checkout/notas-cancelados-mkt) só recebia os cancelados do Magalu: esta peça entrega a ela as vendas do Mercado Livre.

   A PROVA É O LANÇAMENTO: no relatório de Liberações (lib/checkout/chat-extrato-mp), a reclamação que devolve o dinheiro ao comprador é o lançamento
   `mediation` (um débito, o valor da venda devolvido); se o ML volta atrás, `mediation_cancel` (o crédito de volta). O devolvido da venda é um menos o
   outro, em centavos. A tarifa que o ML devolve (`refund`) e as reservas (`reserve_for_*`) não entram: não são dinheiro do comprador.
   Venda cancelada ANTES de o dinheiro ser liberado não tem lançamento nenhum aqui: quem a vê é a vigia dos cancelados do Bling.

   O LIVRO (devolvidos-ml.json, na pasta da empresa): cada lançamento visto fica guardado por venda. O extrato é lido dos últimos 120 dias; a venda
   mais antiga que isso continua no livro com o que já se viu dela. O dia da compra e o carrinho vêm do Mercado Livre (GET /orders/{venda}), uma vez
   por venda, com teto por rodada. Nenhum dado do comprador é lido nem guardado.

   NÃO SEI ≠ NÃO HOUVE: sem o acesso ao Mercado Pago, relatório que falhou, dia sem relatório ou o ML sem responder viram AVISO, e o livro segue
   valendo. Valor que não se lê deixa o devolvido da venda sem número (null), nunca zero. A venda sem o dia da compra vai sem dia (a conferência
   conta e não procura no Bling). A venda em que o ML voltou atrás por inteiro vai marcada `desfeito`: a conferência a tira da lista.

   criar({ empresa, cacheDir (texto ou função), fetch, tokenML() → token, tokenMP?, agora?, dias?, tetoML?, dorme? })
     → { ler() → { pedidos: [{ marketplace: 'ml', codigo, numeros, dia, devolvido (reais | null) } | { marketplace: 'ml', codigo, desfeito: true }], avisos }, ARQ }
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { gravarAtomico } = require('../escrita-atomica');
const EXT = require('./chat-extrato-mp');
const { diaSP } = require('./dia-venda-ml');

const ARQ = 'devolvidos-ml.json';
const DIAS = 120, JANELA_DIAS = 30, TETO_ML = 150, TENTATIVAS_ML = 3, PAUSA_MS = 150, PRAZO_ML_MS = 20000;
const DEVOLVE = new Set(['mediation', 'mediation_cancel']);   /* o débito − crédito destes lançamentos é o dinheiro devolvido ao comprador (o que volta atrás é crédito: diminui) */
const VENDA = /^\d{6,20}$/;
const maisDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/* o livro; não existe = vazio; ilegível LANÇA (nunca vira "nenhuma devolução") */
function lerLivro(dir) {
  let t; try { t = fs.readFileSync(path.join(String(dir), ARQ), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return { vendas: {} }; throw e; }
  const d = JSON.parse(t);
  if (!d || typeof d !== 'object' || !d.vendas || typeof d.vendas !== 'object' || Array.isArray(d.vendas)) throw new Error('o livro das devoluções do Mercado Livre está estragado');
  return d;
}

/* o devolvido de uma venda, em centavos: a soma dos lançamentos guardados; algum sem valor legível = null */
function centavos(v) {
  let s = 0;
  for (const l of Object.values(v.lanc || {})) { if (l.c == null) return null; s += l.c; }
  return s;
}

function criar(o) {
  if (!o || !o.empresa || !o.cacheDir) throw new Error('lib/checkout/devolvidos-ml-extrato: falta empresa/cacheDir');
  for (const k of ['fetch', 'tokenML']) if (typeof o[k] !== 'function') throw new Error('lib/checkout/devolvidos-ml-extrato (' + o.empresa + '): falta ' + k);
  const agora = o.agora || (() => Date.now()), dir = () => (typeof o.cacheDir === 'function' ? o.cacheDir() : o.cacheDir);
  const dorme = o.dorme || ((ms) => new Promise((r) => setTimeout(r, ms)));

  /* 1. o extrato → o livro. Devolve os avisos do que não deu pra ler */
  async function doExtrato(livro, hoje) {
    const token = o.tokenMP != null ? o.tokenMP : process.env['MP_ACCESS_TOKEN_' + String(o.empresa).toUpperCase()];
    if (!token) return ['Mercado Livre: sem o acesso ao Mercado Pago desta empresa, as vendas com dinheiro devolvido não foram procuradas'];
    const de = maisDias(hoje, -(Number(o.dias) > 0 ? Number(o.dias) : DIAS)), linhas = [], sem = new Set();
    let faltou = 0, semDia = 0, ultimo = '', primeiro = '';
    for (let d = de; d <= hoje; d = maisDias(d, JANELA_DIAS)) {
      const z = maisDias(d, JANELA_DIAS - 1);
      const a = await EXT.lancamentos({ empresa: o.empresa, CACHE_DIR: dir(), fetch: o.fetch, token, agora }, { de: d, ate: z < hoje ? z : hoje });
      if (a.erro) return ['Mercado Livre: o extrato do Mercado Pago não abriu (' + String(a.erro).slice(0, 120) + ')'];
      for (const x of a.linhas) linhas.push(x);
      faltou += a.falharam.length + a.semTempo + a.naoLidos; semDia += a.semDia;
      for (const s of a.sem.concat(a.parciais)) sem.add(s);
      for (const u of a.usados) { if (u.ate > ultimo) ultimo = u.ate; if (!primeiro || u.de < primeiro) primeiro = u.de; }
    }
    EXT.ligarPelaRemessa(linhas);   /* de novo, com tudo junto: o lançamento que só traz o envio pode estar noutra janela */
    /* a mesma linha 2× é 2 lançamentos: a posição entre as iguais entra na impressão dela */
    const vez = new Map(); let semVenda = 0;
    for (const x of linhas) {
      if (!DEVOLVE.has(x.descricao)) continue;
      if (!x.venda || !VENDA.test(x.venda)) { semVenda++; continue; }
      const n = (vez.get(x._id) || 0) + 1; vez.set(x._id, n);
      const id = crypto.createHash('sha1').update(x._id + '\u0001' + n).digest('hex').slice(0, 16);
      const v = livro.vendas[x.venda] || (livro.vendas[x.venda] = { lanc: {} });
      v.lanc[id] = { d: x.dia, c: x.credito == null || x.debito == null ? null : x.debito - x.credito };
    }
    /* buraco é o que falta NO MEIO: antes do 1º relatório a conta ainda não os gerava (o extrato começa em 01/10/2026), e depois do último é o que ainda não foi publicado */
    const buracos = [...sem].filter((d) => d > primeiro && d < ultimo).sort(), av = [];
    if (!ultimo) av.push('Mercado Livre: nenhum relatório do Mercado Pago cobre os últimos dias, as vendas com dinheiro devolvido não foram procuradas');
    if (faltou) av.push('Mercado Livre: ' + faltou + ' relatório(s) do Mercado Pago não foram lidos, pode haver venda devolvida fora da lista');
    if (buracos.length) av.push('Mercado Livre: ' + buracos.length + ' dia(s) sem relatório do Mercado Pago (' + buracos[0] + (buracos.length > 1 ? ' … ' + buracos[buracos.length - 1] : '') + '), pode haver venda devolvida fora da lista');
    if (semDia) av.push('Mercado Livre: ' + semDia + ' lançamento(s) do extrato sem data legível');
    if (semVenda) av.push('Mercado Livre: ' + semVenda + ' devolução(ões) de dinheiro no extrato sem o número da venda');
    return av;
  }

  /* 2. o dia da compra e o carrinho, do Mercado Livre: uma vez por venda */
  async function doML(livro) {
    const faltam = Object.keys(livro.vendas).filter((k) => !livro.vendas[k].dia && !((livro.vendas[k].nao_achei || 0) >= TENTATIVAS_ML)).sort();
    const av = [], desistidas = () => { const n = Object.keys(livro.vendas).filter((k) => !livro.vendas[k].dia && (livro.vendas[k].nao_achei || 0) >= TENTATIVAS_ML).length; if (n) av.push('Mercado Livre: ' + n + ' venda(s) com dinheiro devolvido que o Mercado Livre não mostra mais, sem o dia da compra'); return av; };
    if (!faltam.length) return desistidas();
    let token = null; try { token = await o.tokenML(); } catch (e) { /* dito abaixo */ }
    if (!token) { av.push('Mercado Livre: sem o acesso à conta, ' + faltam.length + ' venda(s) com dinheiro devolvido ficaram sem o dia da compra'); return desistidas(); }
    const teto = Number(o.tetoML) > 0 ? Number(o.tetoML) : TETO_ML; let feitas = 0, parou = null;
    for (const k of faltam) {
      if (feitas >= teto) { parou = 'o teto da rodada'; break; }
      feitas++;
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), PRAZO_ML_MS); let r = null, j = null;
      try { r = await o.fetch('https://api.mercadolibre.com/orders/' + k, { headers: { Authorization: 'Bearer ' + token }, signal: ac.signal }); j = r && r.ok ? await r.json().catch(() => null) : null; }
      catch (e) { r = null; } finally { clearTimeout(tm); }
      const v = livro.vendas[k];
      if (r && (r.status === 404 || r.status === 403)) { v.nao_achei = (v.nao_achei || 0) + 1; continue; }
      const dia = j && String(j.id) === k ? diaSP(j.date_created) : null;
      if (!dia) { parou = 'o Mercado Livre respondeu ' + ((r && r.status) || 'nada'); break; }   /* 429, 5xx, corpo ilegível: para, e a próxima rodada continua */
      v.dia = dia; v.pacote = j.pack_id ? String(j.pack_id) : null; delete v.nao_achei;
      await dorme(PAUSA_MS);
    }
    const ainda = Object.keys(livro.vendas).filter((k) => !livro.vendas[k].dia && !((livro.vendas[k].nao_achei || 0) >= TENTATIVAS_ML)).length;
    if (ainda) av.push('Mercado Livre: ' + ainda + ' venda(s) com dinheiro devolvido ainda sem o dia da compra (' + (parou || 'o Mercado Livre não achou') + '), continuam na próxima rodada');
    return desistidas();
  }

  /* 3. o livro → os pedidos da conferência: o carrinho é um pedido só no Bling, com uma nota */
  function pedidos(livro) {
    const grupos = new Map();
    for (const k of Object.keys(livro.vendas).sort()) {
      const v = livro.vendas[k], cod = v.dia && v.pacote ? v.pacote : k, g = grupos.get(cod) || { codigo: cod, vendas: [], dia: null, cent: 0 };
      g.vendas.push(k); if (v.dia && (!g.dia || v.dia < g.dia)) g.dia = v.dia;
      const c = centavos(v); g.cent = g.cent === null || c === null ? null : g.cent + c;
      grupos.set(cod, g);
    }
    return [...grupos.values()].map((g) => (g.cent !== null && g.cent <= 0
      ? { marketplace: 'ml', codigo: g.codigo, desfeito: true }
      : { marketplace: 'ml', codigo: g.codigo, numeros: [...new Set([g.codigo].concat(g.vendas))], dia: g.dia, devolvido: g.cent === null ? null : g.cent / 100 }));
  }

  async function ler() {
    const livro = lerLivro(dir()), t0 = agora(), hoje = new Date(t0 - 3 * 3600 * 1000).toISOString().slice(0, 10);
    const avisos = await doExtrato(livro, hoje);
    avisos.push(...await doML(livro));
    livro.lido_em = new Date(t0).toISOString();
    gravarAtomico(path.join(String(dir()), ARQ), JSON.stringify(livro));
    return { pedidos: pedidos(livro), avisos };
  }

  return { ler, ARQ };
}

module.exports = { criar, ARQ, lerLivro, DIAS, TETO_ML };
