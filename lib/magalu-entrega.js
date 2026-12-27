'use strict';
/* lib/magalu-entrega.js — COMO CADA PEDIDO DO MAGALU VAI SER ENTREGUE (26/12/2026).

   O frete previsto contava todo pedido como Agência, e a entrega muda tudo: num produto de tabela R$ 50,90, a Agência cobra 50,90 (ou 25,45), o Full
   12,73 e o Vapt nada (o dono, 25/12: "O que falta no previsto: a MODALIDADE DE ENTREGA"). Em 26/12 o conector mostrou que o pedido na API do Magalu diz
   qual é, em `deliveries[].shipping.provider.extras.shipping_type`: "Agência Magalu", "VAPT" ou "Magalu Entregas - Fulfillment". Conferido com o que o Magalu
   cobrou em 593 pedidos das três lojas: 45 de 45 Vapt fechados com zero, 235 de 235 Full nos 25% da tabela (ou 3% abaixo de R$ 79).

   A lista de pedidos que a venda do dia já lê do Magalu (magalu-oauth › /magalu/pedidos-do-dia, os 300 mais novos) traz o campo: aqui ele é guardado, por
   empresa, em <pasta do Magalu>/entregas/<empresa>.json — só o número do pedido, o id dele (o Bling às vezes grava o id no lugar), o dia e a forma de entrega.
   Nenhum dado do comprador. É lido por quem calcula o previsto (lib/checkout/magalu-frete-pacote). Sem o pedido aqui, o previsto continua contando como Agência.

     tipoDoPedido(pedido da API) → 'VAPT' | null (não diz, ou o pedido tem entregas de formas diferentes)
     anotar(empresa, [pedidos da API]) → { novos } — lança se não der pra ler ou gravar (quem chama registra e segue)
     tipoDe(empresa, número ou id do pedido) → 'VAPT' | null — nunca lança: sem saber, null */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const EMPRESA_OK = /^[a-z0-9_-]{1,40}$/, TIPO_OK = /^\p{L}[\p{L} –-]{2,48}$/u, GUARDA_DIAS = 400;   /* o rótulo é só letras: número ou endereço nunca entra */
const pasta = () => path.join(String(process.env.MAGALU_DATA_DIR || '/data/magalu'), 'entregas');
const codigoDe = (v) => { const s = String(v == null ? '' : v).trim().replace(/^LU-/i, ''); return /^\d{6,25}$/.test(s) ? s : null; };
const idDe = (v) => { const s = String(v == null ? '' : v).trim().toLowerCase(); return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s) ? s : null; };
const abertos = new Map();   /* arquivo → { mtimeMs, size, pedidos, porId } — relido quando muda */

function tipoDoPedido(p) {
  const l = new Set();
  for (const d of (p && Array.isArray(p.deliveries) ? p.deliveries : [])) {
    const x = d && d.shipping && d.shipping.provider && d.shipping.provider.extras, t = x && typeof x.shipping_type === 'string' ? x.shipping_type.trim() : '';
    if (!TIPO_OK.test(t)) return null;
    l.add(t);
  }
  return l.size === 1 ? Array.from(l)[0] : null;
}

/* ausente = nenhum pedido ainda; estragado = recomeça (a próxima leitura do Magalu traz os 300 mais novos de volta); disco que falha LANÇA */
function abrir(empresa) {
  const e = String(empresa || '').toLowerCase().trim(); if (!EMPRESA_OK.test(e)) throw new Error('magalu-entrega: empresa inválida');
  const arq = path.join(pasta(), e + '.json'); let st = null;
  try { st = fs.statSync(arq); } catch (err) { if (err && err.code === 'ENOENT') { abertos.delete(arq); return { arq, pedidos: {}, porId: new Map() }; } throw err; }
  const c = abertos.get(arq); if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c;
  const cru = fs.readFileSync(arq, 'utf8'); let pedidos = null;
  try { const j = JSON.parse(cru); pedidos = j && j.pedidos && typeof j.pedidos === 'object' && !Array.isArray(j.pedidos) ? j.pedidos : null; } catch (err) { pedidos = null; }
  if (!pedidos) { console.error('[magalu-entrega] ' + e + ': o arquivo das entregas estava estragado — recomeçando'); pedidos = {}; }
  const novo = { arq, mtimeMs: st.mtimeMs, size: st.size, pedidos, porId: new Map(Object.keys(pedidos).filter((k) => pedidos[k] && pedidos[k].id).map((k) => [pedidos[k].id, k])) };
  abertos.set(arq, novo); return novo;
}

function anotar(empresa, lista, agora) {
  const g = abrir(empresa), pedidos = Object.assign({}, g.pedidos); let novos = 0;
  for (const p of Array.isArray(lista) ? lista : []) {
    const k = codigoDe(p && (p.code || p.order_code)), t = tipoDoPedido(p); if (!k || !t) continue;
    const dia = String(p.purchased_at || p.created_at || '').slice(0, 10), r = { t, dia: /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null, id: idDe(p.id) }, a = pedidos[k];
    if (a && a.t === r.t && a.dia === r.dia && a.id === r.id) continue;
    pedidos[k] = r; novos++;
  }
  if (!novos) return { novos };
  const corte = new Date((agora || Date.now()) - GUARDA_DIAS * 86400000).toISOString().slice(0, 10);
  for (const k of Object.keys(pedidos)) if (pedidos[k].dia && pedidos[k].dia < corte) delete pedidos[k];
  fs.mkdirSync(path.dirname(g.arq), { recursive: true });
  gravarAtomico(g.arq, JSON.stringify({ pedidos })); abertos.delete(g.arq);
  return { novos };
}

function tipoDe(empresa, numero) {
  try { const g = abrir(empresa), k = codigoDe(numero) || g.porId.get(idDe(numero)), r = k && g.pedidos[k]; return (r && r.t) || null; } catch (e) { return null; }
}
module.exports = { tipoDoPedido, anotar, tipoDe };
