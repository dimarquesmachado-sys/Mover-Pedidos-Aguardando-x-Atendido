'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   A TARIFA DO CANAL PELA REGRA OFICIAL, NUM PREÇO (24/12/2026) — Shopee e TikTok Shop.

   O dono, pedindo a calculadora de margem na grade da Esteira ("mostrasse qual seria a depender do preço de venda … em R$
   e %"): "Acessa as páginas oficiais de comissão ué. E se baseia no dashboard pra ver se batem. Era pra vc ter isso já".
   E a regra dele de 23/12: margem de anúncio NUNCA por média — "se vc não fizer a lição de casa completa, vai nos trazer
   prejuízos!".

   O QUE É: quanto o canal desconta de UM pedido com N unidades de um item a um preço, pela tabela publicada — a parcela
   "tarifa" da margem (lib/agente-preco-margem.js: preço − custo − tarifa − frete − imposto). Conta pura, em centavos.

   DE ONDE VEIO CADA NÚMERO, E COMO FOI CONFERIDO (vendas da AMBTotal de 01 a 20/12/2026, pelo conector de leitura):
   · SHOPEE — "Política de Comissão para vendedores CNPJ e CPF" (seller.shopee.com.br/edu/article/26839): por faixa do
     preço do ITEM — até R$ 79,99: 20% + R$ 4,50 por item (era R$ 4,00 até 30/09/2026); R$ 80 a 99,99: 14% + R$ 16;
     R$ 100 a 199,99: 14% + R$ 20; de R$ 200 em diante: 14% + R$ 26; abaixo de R$ 9 o fixo é metade do preço.
     Nas vendas da AMBTotal aparece MAIS R$ 0,49 POR PEDIDO (uma vez, não por item): é o SEGURO DE ENVIO DO VENDEDOR
     (`shipping_seller_protection_fee_amount` do repasse — lib/shopee-escrow.js, 06/08: "Na Girassol esse campo vem
     SEMPRE zero"). É DA LOJA, não do canal: só entra quando quem chama diz que a loja tem (`seguro_envio: true`);
     sem isso fica fora e a resposta lista em `nao_inclui`. Com ele, 139 de 159 pedidos de um SKU só bateram AO
     CENTAVO; os outros 20 pagaram a mais (~3,4% ou ~11,4% do valor — afiliado/campanha/rebate, que o repasse traz em
     campos próprios; não estão nesta conta e a resposta diz).
   · TIKTOK SHOP — "Comissões e taxas do TikTok Shop" (seller.tiktok.com/br, desde 15/07/2026): preço do item (depois do
     desconto do vendedor) abaixo de R$ 50: 10% + R$ 4 por item; de R$ 50 em diante: 6% + R$ 6 por item. E o Programa de
     Taxas de Envio: 6% do preço (todo vendedor entra sozinho). Com os 6%, 9 de 11 vendas com tarifa real bateram ao
     centavo; as outras 2 pagaram mais 9,5% (afiliado). O teto de R$ 50 por item da taxa de envio vem de fonte não
     oficial e nenhuma venda chegou nele (só pesa acima de R$ 833): quando ele decide o número, a resposta avisa.
     É a mesma regra que a leitura do histórico usa como provisória (lib/checkout/historico.js › _tkTarifaPedido).

   O QUE NÃO ESTÁ AQUI — de propósito, "sem dado" não vira número:
   · Mercado Livre: a comissão é por categoria e tipo de anúncio (Clássico × Premium) e a tarifa fixa por faixa — quem
     responde é o próprio ML no preço (`/sites/MLB/listing_prices`); o envio é lib/ml-custo-envios.js.
   · Magalu: a tabela é por categoria e não é pública; em dez/2026 as 73 vendas da AMBTotal estavam todas com a comissão
     ESTIMADA pelo sistema — não há venda real pra conferir uma regra.
   · Afiliado, cupom do vendedor, campanha, Ads: não são da tabela; `nao_inclui` lista.
   · Data anterior à vigência conhecida: null (a tabela antiga não foi conferida).

   Mudou a tabela de um canal: vigência NOVA em REGRAS (a antiga fica — venda passada se confere com a regra do dia dela),
   com a fonte e a conferência no comentário, e o teste ganha os pares reais de preço × tarifa.
   ───────────────────────────────────────────────────────────────────────────── */

const _c = (v) => Math.round(v * 100);          /* reais → centavos inteiros */
const _r = (c) => c / 100;

/* faixas: a 1ª em que o preço do item fica ABAIXO de `abaixo_de` (null = sem teto). Valores em reais. */
const REGRAS = {
  shopee: [{
    desde: '2026-10-01',
    fonte: 'Shopee — Política de Comissão para vendedores CNPJ e CPF (seller.shopee.com.br/edu/article/26839)',
    conferida: '139 de 159 pedidos de um SKU da AMBTotal (01 a 20/12/2026) ao centavo',
    faixas: [
      { abaixo_de: 80, pct: 20, fixo_item: 4.5, frete_ate: 20 },
      { abaixo_de: 100, pct: 14, fixo_item: 16, frete_ate: 30 },
      { abaixo_de: 200, pct: 14, fixo_item: 20, frete_ate: 30 },
      { abaixo_de: null, pct: 14, fixo_item: 26, frete_ate: 40 }
    ],   /* frete_ate: o frete do comprador que a Shopee cobre (o cupom do programa, da mesma Política de Comissão): já está na taxa, desde 03/2026 pra todo vendedor */
    fixo_metade_abaixo_de: 9,      /* abaixo de R$ 9 o fixo por item é metade do preço (da página; nenhuma venda conferiu) */
    seguro_envio_por_pedido: 0.49, /* o seguro de envio do vendedor — só da loja que tem (a AMBTotal tem; a Girassol não): entra com `seguro_envio: true` */
    nao_inclui: ['comissão de afiliado e campanha (≈3,4% ou ≈11,4% do valor em 20 de 159 vendas)', 'cupom do vendedor', 'Ads']
  }],
  tiktok: [{
    desde: '2026-07-15',
    fonte: 'TikTok Shop — Comissões e taxas (seller.tiktok.com/br), tabela desde 15/07/2026',
    conferida: '9 de 11 vendas com tarifa real da AMBTotal (01 a 20/12/2026) ao centavo',
    faixas: [
      { abaixo_de: 50, pct: 10, fixo_item: 4 },
      { abaixo_de: null, pct: 6, fixo_item: 6 }
    ],
    envio_pct: 6,                  /* Programa de Taxas de Envio: 6% do preço */
    envio_teto_item: 50,           /* teto por item — fonte não oficial, nenhuma venda chegou nele */
    nao_inclui: ['comissão de afiliado (≈9,5% do valor em 2 de 11 vendas)', 'cupom do vendedor', 'Ads']
  }]
};

/* a faixa de preço que valeu, escrita: a regra muda no meio do caminho, e quem compara dois preços precisa ver por quê */
function textoDaFaixa(faixas, f) {
  const rs = (v) => 'R$ ' + v.toFixed(2).replace('.', ','), i = faixas.indexOf(f), de = i > 0 ? faixas[i - 1].abaixo_de : null, ate = f.abaixo_de == null ? null : _r(_c(f.abaixo_de) - 1);
  return de == null ? (ate == null ? 'qualquer preço' : 'até ' + rs(ate)) : ate == null ? 'de ' + rs(de) + ' pra cima' : rs(de) + ' a ' + rs(ate);
}

function canais() { return Object.keys(REGRAS); }

/** A vigência que vale num dia (AAAA-MM-DD): a mais recente que já começou. null = canal sem regra ou dia anterior a todas. */
function regraDoDia(canal, dia) {
  const lista = REGRAS[String(canal || '').toLowerCase()];
  if (!lista) return null;
  const d = String(dia || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  let achada = null;
  for (const r of lista) if (r.desde <= d && (!achada || r.desde > achada.desde)) achada = r;
  return achada;
}

/**
 * o: { canal: 'shopee' | 'tiktok', preco (do item, em reais, já com o desconto do vendedor), unidades (do pedido; padrão 1), dia: 'AAAA-MM-DD',
 *      seguro_envio: true quando a LOJA tem o seguro de envio do vendedor da Shopee (R$ 0,49 por pedido) — sem isso ele fica fora }
 * → { ok: true, valor (a tarifa do pedido, em reais), por_unidade, pct_do_valor, partes: [{ nome, valor }], faixa ('R$ 100,00 a R$ 199,99'), frete_texto (o frete que já está na taxa), preco_ref, unidades,
 *     fonte, conferida, desde, nao_inclui: [...], avisos: [...] }
 * → { ok: false, motivo } quando não há número (canal sem regra, dia sem vigência, preço ou unidades inválidos). Nunca zero no lugar.
 */
function tarifaPelaRegra(o) {
  const x = o || {};
  const canal = String(x.canal || '').toLowerCase();
  if (!REGRAS[canal]) return { ok: false, motivo: 'canal_sem_regra' };
  const preco = (typeof x.preco === 'number' && isFinite(x.preco)) ? x.preco : null;
  if (preco == null || !(preco > 0)) return { ok: false, motivo: 'preco_invalido' };
  const un = x.unidades == null ? 1 : x.unidades;
  if (!Number.isInteger(un) || un < 1) return { ok: false, motivo: 'unidades_invalidas' };
  const r = regraDoDia(canal, x.dia);
  if (!r) return { ok: false, motivo: 'sem_regra_nesse_dia' };

  const pc = _c(preco);                                   /* o preço do item, em centavos */
  const faixa = r.faixas.find((f) => f.abaixo_de == null || pc < _c(f.abaixo_de));
  const total = pc * un;                                  /* o valor dos produtos do pedido */
  const partes = [], avisos = [];
  const pctC = Math.round(total * faixa.pct / 100);       /* o percentual é sobre o valor do pedido (confere com as vendas de 2+ unidades) */
  partes.push({ nome: 'comissão ' + faixa.pct + '%', valor: _r(pctC) });
  let fixoItemC = _c(faixa.fixo_item);
  if (r.fixo_metade_abaixo_de != null && pc < _c(r.fixo_metade_abaixo_de)) {
    fixoItemC = Math.round(pc / 2);
    avisos.push('abaixo de R$ ' + r.fixo_metade_abaixo_de + ' o fixo por item é metade do preço — regra da página, nenhuma venda conferiu');
  }
  partes.push({ nome: 'fixo por item', valor: _r(fixoItemC * un) });
  let soma = pctC + fixoItemC * un;
  /* o frete que já está dentro da taxa, escrito (o dono, 25/12: "diz q tá incluso já. mas era legal mostrar ali o frete") */
  const rs = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
  let freteTexto = faixa.frete_ate > 0 ? 'cobre até ' + rs(faixa.frete_ate) + ' do frete do comprador' : null;
  if (r.envio_pct != null) {
    let envC = Math.round(total * r.envio_pct / 100);
    const tetoC = r.envio_teto_item != null ? _c(r.envio_teto_item) * un : null;
    if (tetoC != null && envC > tetoC) { envC = tetoC; avisos.push('taxa de envio limitada ao teto de R$ ' + r.envio_teto_item + ' por item — o teto vem de fonte não oficial e nenhuma venda conferiu'); }
    partes.push({ nome: 'programa de envio ' + r.envio_pct + '%', valor: _r(envC) }); freteTexto = rs(_r(envC)) + ' do programa de envio';
    soma += envC;
  }
  const naoInclui = r.nao_inclui.slice();
  if (r.seguro_envio_por_pedido != null) {
    if (x.seguro_envio === true) { partes.push({ nome: 'seguro de envio do vendedor (por pedido)', valor: r.seguro_envio_por_pedido }); soma += _c(r.seguro_envio_por_pedido); }
    else naoInclui.push('seguro de envio do vendedor (R$ ' + String(r.seguro_envio_por_pedido).replace('.', ',') + ' por pedido, só na loja que tem)');
  }

  return {
    ok: true, valor: _r(soma), por_unidade: _r(Math.round(soma / un)), pct_do_valor: Math.round(soma / total * 1000) / 10,
    partes, faixa: textoDaFaixa(r.faixas, faixa), preco_ref: _r(pc), unidades: un, fonte: r.fonte, conferida: r.conferida, desde: r.desde,
    frete_texto: freteTexto, nao_inclui: naoInclui, avisos
  };
}

module.exports = { tarifaPelaRegra, regraDoDia, canais, REGRAS };
