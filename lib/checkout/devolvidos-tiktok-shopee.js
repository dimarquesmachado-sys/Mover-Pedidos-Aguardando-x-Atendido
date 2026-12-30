'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS VENDAS DO TIKTOK E DA SHOPEE QUE TIVERAM DINHEIRO DEVOLVIDO AO COMPRADOR (30/12/2026, peça única, as três empresas).

   O 2º passo das devoluções no financeiro (o dono: "Tem.q ser no centavo, real, com prova e conferência" … "Mlivre shopee tiktok magalu sao os
   principais canais de venda … e ja tem api. Descobre e puxa tudo de la o q precisar"). O 1º foi o Mercado Livre (lib/checkout/devolvidos-ml-extrato);
   este entrega à conferência das notas (lib/checkout/notas-cancelados-mkt) as vendas dos outros dois, pra cada uma ter a nota conferida: cancelada,
   devolvida ou ainda valendo.

   NÃO COLETA NADA: lê o que as coletas de cada noite já guardam, sem rede.
   · TIKTOK — o financeiro por pedido (lib/tiktok-financeiro, `_tiktok_financeiro_<conta>.json`): `reembolso_cliente` é a soma do que o extrato do
     TikTok diz que devolveu ao comprador (`customer_refund_amount`). Maior que zero, a venda entra, com o dia da compra (`criado_em`).
     Do FORMATO 3 da coleta em diante (cada linha do extrato guardada no pedido) o número é inteiro. A venda de que o extrato tirou receita depois
     (`receita_estornada`) sem dizer o reembolso na linha também entra, SEM número: foi desfeita, e o valor que voltou pro comprador não está escrito.
     Com uma linha dizendo e outra não (`reembolso_incompleto`), também SEM número: a soma seria só um pedaço (Codex #2580).
     O que foi guardado pela regra de ANTES (o arquivo que ainda não foi reconstruído, ou o pedido marcado `formato_antigo`) não é a conta inteira
     (Codex #2569): entra SEM o número; e o registro só de ajuste com dinheiro saindo e nenhum reembolso guardado NÃO SE SABE se foi devolução: fica
     fora, contado num aviso.
   · SHOPEE — as devoluções (lib/shopee-devolucoes, `_shopee_devolucoes.json`) e a carteira (`_shopee_carteira.json`). A devolução está PROVADA quando o
     estado dela é REFUND_PAID, ou a carteira tem um débito de devolução com o número DELA (`refund_sn`), ou o débito é do pedido e o pedido só tem
     essa devolução válida. O débito do pedido com mais de uma válida não diz de qual é (Codex #2569): o pedido entra, e SEM número enquanto alguma
     delas não estiver provada. Cancelada não conta. O devolvido é o `refund_amount` da própria Shopee (o que o comprador recebeu), somado por pedido
     só das provadas; sem valor = sem número (null), nunca zero.
     O dia da compra é o começo do número do pedido (AAMMDD, o formato que lib/checkout/descobrir-ids já usa); o que não for uma data vai sem dia.

   A carteira guardada cobre só os dias que a coleta dela leu: o débito mais velho que isso não está lá, e a devolução dele só entra se a Shopee a marca como paga.

   Arquivo que não existe = a empresa não tem aquele canal (ou ainda não coletou): nada, sem aviso. Arquivo estragado = AVISO, nunca "nenhuma"; e a Shopee com
   as devoluções guardadas e sem a carteira (ou com ela sem a lista) também avisa.
   Nenhum dado do comprador é lido.

   ler({ empresa, cacheDir, tiktokConta?, tiktokDir? }) → { pedidos: [{ marketplace: 'tiktok' | 'shopee', codigo, numeros, dia, devolvido (reais | null) }], avisos }
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { TIPO_DEVOLUCAO } = require('../shopee-devolucoes');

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
  const pedidos = [], inteiro = Number(fin.formato) >= 3; let naoSei = 0;
  for (const [sn, p] of Object.entries(fin.pedidos)) {
    if (!objeto(p)) continue;
    const r = reais(p.reembolso_cliente), incompleto = !inteiro || !!p.formato_antigo, desfeita = reais(p.receita_estornada) > 0;   /* só existe quando veio de linha lida (formato 3), mesmo num pedido que ainda tem parte da regra de antes (Codex #2580) */
    if (!(r > 0) && !desfeita) { if (incompleto && p.so_ajuste && reais(p.ajustes_depois) < 0) naoSei++; continue; }
    pedidos.push({ marketplace: 'tiktok', codigo: String(sn), numeros: [String(sn)], dia: diaDe(p.criado_em), devolvido: incompleto || !(r > 0) || p.reembolso_incompleto ? null : cent(r) / 100 });
  }
  return { pedidos, naoSei };
}

function daShopee(dev, car) {
  if (!objeto(dev.devolucoes)) throw new Error('sem a lista de devoluções');
  const txt = (v) => String(v == null ? '' : v).trim(), daDevolucao = new Set(), doPedido = new Set(), porPedido = new Map();
  /* os débitos de devolução da carteira: com o número da devolução, ou só com o do pedido */
  for (const x of Object.values(car ? car.transacoes : {})) {
    if (!objeto(x) || !TIPO_DEVOLUCAO.test(String(x.tipo || '').toUpperCase()) || !(reais(x.valor) < 0)) continue;
    if (txt(x.refund_sn)) daDevolucao.add(txt(x.refund_sn)); else if (txt(x.order_sn)) doPedido.add(txt(x.order_sn));
  }
  for (const d of Object.values(dev.devolucoes)) {
    if (!objeto(d) || !txt(d.order_sn) || !txt(d.return_sn) || String(d.status || '').toUpperCase() === 'CANCELLED') continue;
    porPedido.set(txt(d.order_sn), (porPedido.get(txt(d.order_sn)) || []).concat(d));
  }
  const pedidos = [];
  for (const [sn, validas] of porPedido) {
    const solto = doPedido.has(sn), provada = (d) => String(d.status || '').toUpperCase() === 'REFUND_PAID' || daDevolucao.has(txt(d.return_sn)) || (solto && validas.length === 1);
    const provadas = validas.filter(provada); if (!provadas.length && !solto) continue;
    let c = solto && provadas.length < validas.length ? null : 0;   /* o débito do pedido não diz de qual das devoluções é: sem número */
    for (const d of provadas) { const v = reais(d.refund_amount); c = c === null || !(v > 0) ? null : c + cent(v); }
    pedidos.push({ marketplace: 'shopee', codigo: sn, numeros: [sn], dia: diaDoPedidoShopee(sn), devolvido: c === null ? null : c / 100 });
  }
  return pedidos;
}

function ler(o) {
  if (!o || !o.empresa || !o.cacheDir) throw new Error('lib/checkout/devolvidos-tiktok-shopee: falta empresa/cacheDir');
  const pedidos = [], avisos = [], porque = (e) => String((e && e.message) || e).slice(0, 100);
  try { const fin = abrir(path.join(o.tiktokDir || process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + (o.tiktokConta || o.empresa) + '.json')); if (fin) { const t = doTiktok(fin); pedidos.push(...t.pedidos); if (t.naoSei) avisos.push('TikTok: ' + t.naoSei + ' venda(s) antiga(s) com débito no extrato e sem a venda lida: não dá pra saber se o dinheiro voltou pro comprador, ficaram fora da conferência'); } }
  catch (e) { avisos.push('TikTok: não consegui ler o financeiro guardado, as vendas com dinheiro devolvido não entraram (' + porque(e) + ')'); }
  try {
    const dev = abrir(path.join(String(o.cacheDir), '_shopee_devolucoes.json'));
    if (dev) {
      /* a carteira que falta, não se lê ou não traz a lista (Codex #2569) é a prova que falta: diz, e segue só com as que a Shopee marca como pagas */
      let car = null; try { car = abrir(path.join(String(o.cacheDir), '_shopee_carteira.json')); if (!car) throw new Error('ainda não foi guardada'); if (!objeto(car.transacoes)) throw new Error('sem a lista de lançamentos'); }
      catch (e) { car = null; avisos.push('Shopee: não consegui ler a carteira guardada, só entraram as devoluções que a Shopee já marca como pagas (' + porque(e) + ')'); }
      pedidos.push(...daShopee(dev, car));
    }
  } catch (e) { avisos.push('Shopee: não consegui ler as devoluções guardadas, as vendas com dinheiro devolvido não entraram (' + porque(e) + ')'); }
  return { pedidos, avisos };
}

module.exports = { ler, diaDoPedidoShopee };
