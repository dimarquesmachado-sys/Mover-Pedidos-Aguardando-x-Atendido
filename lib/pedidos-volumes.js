'use strict';
/* lib/pedidos-volumes.js — 22/12/2026 — AS CAIXAS DE CADA PEDIDO (o produto em mais de um volume — docs/PRODUTO-VOLUMES.md).

   O dono (21/12): "Pra Expedição = é precisa pedir 2 fotos então pra o pedido com 2 volumes. 3 fotos ser forem 3 volumes, do mesmo
   pedido, e assim vai". A Expedição conta os volumes pelo transporte do pedido no Bling — e o pedido de 1 GH1T (1 item, 2 caixas)
   pode vir com 1 volume. A lista de pedidos do Bling não traz os itens, e ler o detalhe de todo pedido lá gastaria a cota da conta.
   Quem JÁ lê os itens de cada pedido é o checkout daqui (o ciclo, ao guardar o pedido): ele anota neste registro, por empresa,
   quantas CAIXAS o pedido tem por causa dos produtos de mais de um volume — e a Expedição só consulta (lib/pedidos-volumes-servico).

   caixas = Σ (unidades × volumes) dos produtos de 2+ volumes (o item simples, e cada componente do kit). É o MÍNIMO de volumes do
   pedido: os outros itens podem ir juntos ou em mais caixas — isso o registro não sabe (a Expedição usa o maior entre isto e o Bling).
   O pedido sem produto de 2+ volumes não entra (e sai, se já esteve). Sem conseguir ler os volumes dos produtos: "não sei" — o que
   estava anotado fica como estava.

   Arquivo: <CACHE_DIR>/pedidos-volumes.json → { pedidos: { "<id do pedido no Bling>": { caixas, numero, em } } }; a anotação com
   mais de 60 dias sai na gravação seguinte.

     caixasDosItens(dir, itens)             → N (0 = nenhum produto de 2+ volumes) | null (não deu pra saber)
     registrarDoPedido(dir, ped, agora?)    → { ok, mudou, caixas } | { ok: false, erro } | { ok: true, nao_sei: true }
     ler(dir)                               → { ok: true, pedidos: { id: { caixas, numero, em } } } | { ok: false, erro } */
const fs = require('fs');
const path = require('path');
const VOL = require('./produto-volumes');

const NOME = 'pedidos-volumes.json';
const VALIDADE_MS = 60 * 24 * 3600 * 1000;
const MAX_CAIXAS = 999;

const arquivo = (dir) => path.join(String(dir), NOME);

function caixasDosItens(dir, itens) {
  const reg = VOL.ler(dir);
  if (!reg.ok) return null;
  const volumesDe = (sku) => { const v = reg.skus[String(sku == null ? '' : sku).trim().toUpperCase()]; return v ? v.volumes : 1; };
  let caixas = 0;
  const soma = (sku, qtd) => { const v = volumesDe(sku), q = Number(qtd); if (sku && v >= 2 && Number.isFinite(q) && q > 0) caixas += Math.ceil(q) * v; };
  for (const it of (Array.isArray(itens) ? itens : [])) {
    if (!it || typeof it !== 'object') continue;
    if (Array.isArray(it.componentes) && it.componentes.length) { for (const c of it.componentes) if (c && typeof c === 'object') soma(c.sku, c.qtd); }   /* (a qtd do componente já vem × a do kit) */
    else soma(it.sku, it.qtd);
  }
  return caixas;
}

function ler(dir) {
  let txt;
  try { txt = fs.readFileSync(arquivo(dir), 'utf8'); } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, pedidos: {} };
    return { ok: false, erro: 'não deu pra ler as caixas dos pedidos (' + (e && e.message) + ')' };
  }
  let j;
  try { j = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo das caixas dos pedidos está ilegível (' + e.message + ')' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || !j.pedidos || typeof j.pedidos !== 'object' || Array.isArray(j.pedidos)) return { ok: false, erro: 'o arquivo das caixas dos pedidos está num formato que eu não conheço' };
  const pedidos = {};
  for (const k of Object.keys(j.pedidos)) {
    const v = j.pedidos[k];
    if (!/^\d{1,20}$/.test(k) || !v || !Number.isInteger(v.caixas) || v.caixas < 2 || v.caixas > MAX_CAIXAS) return { ok: false, erro: 'o arquivo das caixas dos pedidos tem um pedido inválido: ' + String(k).slice(0, 20) };
    pedidos[k] = { caixas: v.caixas, numero: v.numero != null ? String(v.numero).slice(0, 30) : null, em: Number(v.em) || 0 };
  }
  return { ok: true, pedidos };
}

function registrarDoPedido(dir, ped, agora) {
  const id = String(ped && ped.id != null ? ped.id : '');
  if (!/^\d{1,20}$/.test(id)) return { ok: false, erro: 'pedido sem id' };
  const caixas = caixasDosItens(dir, ped.itens);
  if (caixas === null) return { ok: true, nao_sei: true };
  const l = ler(dir);
  if (!l.ok) return { ok: false, erro: l.erro };   /* o ilegível não é sobrescrito */
  const at = l.pedidos[id], t = Number(agora) || Date.now();
  const vale = caixas >= 2 ? Math.min(caixas, MAX_CAIXAS) : 0;
  if ((at ? at.caixas : 0) === vale) return { ok: true, mudou: false, caixas: vale };
  if (vale) l.pedidos[id] = { caixas: vale, numero: ped.numero != null ? String(ped.numero).slice(0, 30) : null, em: t };
  else delete l.pedidos[id];
  for (const k of Object.keys(l.pedidos)) if (t - l.pedidos[k].em > VALIDADE_MS) delete l.pedidos[k];
  try { require('./escrita-atomica').gravarAtomico(arquivo(dir), JSON.stringify({ pedidos: l.pedidos })); }
  catch (e) { return { ok: false, erro: 'não deu pra gravar as caixas dos pedidos (' + (e && e.message) + ')' }; }
  return { ok: true, mudou: true, caixas: vale };
}

module.exports = { arquivo, caixasDosItens, registrarDoPedido, ler, NOME, VALIDADE_MS };
