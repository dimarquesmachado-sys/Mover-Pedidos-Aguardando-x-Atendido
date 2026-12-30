'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS VENDAS DO TIKTOK E DA SHOPEE QUE TIVERAM DINHEIRO DEVOLVIDO AO COMPRADOR (30/12/2026, peça única, as três empresas).

   O 2º passo das devoluções no financeiro (o dono: "Tem.q ser no centavo, real, com prova e conferência" … "Mlivre shopee tiktok magalu sao os
   principais canais de venda … e ja tem api. Descobre e puxa tudo de la o q precisar"). O 1º foi o Mercado Livre (lib/checkout/devolvidos-ml-extrato);
   este entrega à conferência das notas (lib/checkout/notas-cancelados-mkt) as vendas dos outros dois, pra cada uma ter a nota conferida: cancelada,
   devolvida ou ainda valendo.

   NÃO COLETA NADA: lê o que as coletas de cada noite já guardam, sem rede.
   · TIKTOK — o financeiro por pedido (lib/tiktok-financeiro, `_tiktok_financeiro_<conta>.json`): `reembolso_cliente` é a soma do que o extrato do
     TikTok diz que devolveu ao comprador (`customer_refund_amount`). Maior que zero, a venda entra, com o dia da compra (`criado_em`). O registro que
     só existe como ajuste (`so_ajuste`: a venda é mais velha que o extrato lido) entra SEM o número: a 1ª parte do reembolso pode não ter sido somada.
   · SHOPEE — as devoluções (lib/shopee-devolucoes, `_shopee_devolucoes.json`) e a carteira (`_shopee_carteira.json`). A devolução entra quando o
     dinheiro saiu de fato: o estado dela é REFUND_PAID, ou a carteira tem o débito dela (`custoDasDevolucoes`). Cancelada e em andamento não entram.
     O devolvido é o `refund_amount` da própria Shopee (o que o comprador recebeu), somado por pedido; sem valor = sem número (null), nunca zero.
     O dia da compra é o começo do número do pedido (AAMMDD, o formato que lib/checkout/descobrir-ids já usa); o que não for uma data vai sem dia.

   Arquivo que não existe = a empresa não tem aquele canal (ou ainda não coletou): nada, sem aviso. Arquivo estragado = AVISO, nunca "nenhuma".
   Nenhum dado do comprador é lido.

   ler({ empresa, cacheDir, tiktokConta?, tiktokDir? }) → { pedidos: [{ marketplace: 'tiktok' | 'shopee', codigo, numeros, dia, devolvido (reais | null) }], avisos }
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { custoDasDevolucoes } = require('../shopee-devolucoes');

const reais = (v) => (typeof v === 'number' && isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v)) ? Number(v) : null));
const cent = (v) => Math.round(v * 100);
const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/* → o conteúdo; null = não existe; LANÇA no que existe e não se lê */
function abrir(arq) {
  let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return null; throw e; }
  const d = JSON.parse(t); if (!objeto(d)) throw new Error('formato inesperado'); return d;
}

/* o instante (segundos ou milissegundos) → o dia de Brasília */
function diaDe(x) {
  const n = Number(x); if (!(n > 0)) return null;
  const t = new Date(n < 1e11 ? n * 1000 : n); if (isNaN(t.getTime())) return null;
  return t.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
}

/* o dia que o número do pedido da Shopee traz na frente (AAMMDD); o que não for uma data de verdade = null */
function diaDoPedidoShopee(sn) {
  const m = /^(\d{2})(\d{2})(\d{2})(?=[A-Z0-9]*[A-Z])[A-Z0-9]{4,}$/i.exec(String(sn || '')); if (!m) return null;
  const d = '20' + m[1] + '-' + m[2] + '-' + m[3], t = new Date(d + 'T12:00:00Z');
  return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d ? d : null;
}

function doTiktok(fin) {
  if (!objeto(fin.pedidos)) throw new Error('sem a lista de pedidos');
  const pedidos = [];
  for (const [sn, p] of Object.entries(fin.pedidos)) {
    if (!objeto(p)) continue;
    const r = reais(p.reembolso_cliente); if (!(r > 0)) continue;
    pedidos.push({ marketplace: 'tiktok', codigo: String(sn), numeros: [String(sn)], dia: diaDe(p.criado_em), devolvido: p.so_ajuste ? null : cent(r) / 100 });
  }
  return pedidos;
}

function daShopee(dev, car) {
  if (!objeto(dev.devolucoes)) throw new Error('sem a lista de devoluções');
  const comDebito = car && objeto(car.transacoes) ? custoDasDevolucoes(dev.devolucoes, car.transacoes).porDevolucao : new Map(), porPedido = new Map();
  for (const d of Object.values(dev.devolucoes)) {
    if (!objeto(d) || !d.order_sn || !d.return_sn) continue;
    const st = String(d.status || '').toUpperCase();   /* a cancelada não é REFUND_PAID, e `custoDasDevolucoes` não dá débito a ela */
    if (st !== 'REFUND_PAID' && !(comDebito.get(String(d.return_sn).trim()) > 0)) continue;
    const sn = String(d.order_sn).trim(), g = porPedido.get(sn) || { c: 0 }, v = reais(d.refund_amount);
    g.c = g.c === null || !(v > 0) ? null : g.c + cent(v);
    porPedido.set(sn, g);
  }
  return [...porPedido].map(([sn, g]) => ({ marketplace: 'shopee', codigo: sn, numeros: [sn], dia: diaDoPedidoShopee(sn), devolvido: g.c === null ? null : g.c / 100 }));
}

function ler(o) {
  if (!o || !o.empresa || !o.cacheDir) throw new Error('lib/checkout/devolvidos-tiktok-shopee: falta empresa/cacheDir');
  const pedidos = [], avisos = [], porque = (e) => String((e && e.message) || e).slice(0, 100);
  try { const fin = abrir(path.join(o.tiktokDir || process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + (o.tiktokConta || o.empresa) + '.json')); if (fin) pedidos.push(...doTiktok(fin)); }
  catch (e) { avisos.push('TikTok: não consegui ler o financeiro guardado, as vendas com dinheiro devolvido não entraram (' + porque(e) + ')'); }
  try {
    const dev = abrir(path.join(String(o.cacheDir), '_shopee_devolucoes.json'));
    if (dev) {
      let car = null; try { car = abrir(path.join(String(o.cacheDir), '_shopee_carteira.json')); } catch (e) { avisos.push('Shopee: não consegui ler a carteira guardada, só entraram as devoluções que a Shopee já marca como pagas (' + porque(e) + ')'); }
      pedidos.push(...daShopee(dev, car));
    }
  } catch (e) { avisos.push('Shopee: não consegui ler as devoluções guardadas, as vendas com dinheiro devolvido não entraram (' + porque(e) + ')'); }
  return { pedidos, avisos };
}

module.exports = { ler, diaDoPedidoShopee };
