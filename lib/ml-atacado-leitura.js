'use strict';
/* lib/ml-atacado-leitura.js — O PREÇO DE ATACADO DE CADA ANÚNCIO DO MERCADO LIVRE (27/12/2026).

   O dono: "Sim alguns anúncios tem preço atacado ativado. Chegamos a tomar prejuízo em alguns sim". É o preço menor, a partir de N unidades, pro comprador com perfil de negócio;
   o próprio ML pode criar e mudar. Aqui só se LÊ (GET, com o token da empresa) e se guarda na foto do dia; a conta do pedido é de lib/ml-margem-atacado, e quem junta é
   lib/ml-anuncios-margem.
     GET /items/{id}/prices?display_version=true (cabeçalho show-all-prices)   as faixas. O ML tem dois formatos, e o antigo parou de aceitar cadastro novo em 27/10/2026:
          price_per_quantity[] = porcentagem de desconto SOBRE O PREÇO VIGENTE (a documentação: 100, com promoção 90, 5% → 85,50) · prices[] 'standard' com min_purchase_unit = valor em reais
     GET /items/{id}/sale_price?context=channel_marketplace,user_type_business&quantity=N   o preço que esse comprador paga levando N: é o que vale
     GET listing_prices no preço de cada faixa                                a tarifa, na logística do anúncio e no Flex
   Sem a resposta do sale_price (ou se ele responder o preço comum, como se não tivesse olhado a quantidade), vale o da faixa, e ela vai marcada `conferido: false`.
   O preço LÍQUIDO (amount_tax_inclusion_type) não é o que o comprador paga: sem o sale_price, fica sem preço. O desconto por quantidade aberto a todo comprador (B2C, hoje só pneus)
   tem outra regra de frete: não entra, e a foto diz (`atacado_outros`). Parou no meio: vale o que foi lido, e `atacado_erro` diz. */
const { transporteML } = require('./ads-coleta');
const API = 'https://api.mercadolibre.com', TETO = 800, MAX_FAIXAS = 10;
const reais = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e6 ? Math.round(v * 100) / 100 : null);
const daConta = (st) => st == null || [401, 403, 429].includes(st) || st >= 500;

/** As faixas de atacado da resposta do /prices. hoje: o preço de 1 unidade agora → { faixas: [{ min, previsto | null }], outros } — a de menor quantidade primeiro */
function faixasDe(corpo, hoje, agora) {
  const c = corpo && typeof corpo === 'object' ? corpo : {}, porMin = new Map(); let outros = 0;
  const vale = (q) => { const a = q.start_time ? Date.parse(q.start_time) : null, b = q.end_time ? Date.parse(q.end_time) : null; return !(a > agora) && !(b != null && b <= agora); };
  /* 01/01/2027: a faixa em reais (o formato antigo) não acompanha quando o preço do anúncio muda; a em porcentagem acompanha. A foto diz qual é (`fixo`; `atacado_formato`: esta leitura já olhou): a conta do atacado no preço novo precisa saber */
  const fixos = new Set(), poe = (x, previsto, fixo) => {
    const q = (x && x.conditions) || {}, min = q.min_purchase_unit, onde = Array.isArray(q.context_restrictions) ? q.context_restrictions : [];
    if (!Number.isInteger(min) || min < 1 || min > 10000 || !vale(q)) return;
    if (!onde.includes('user_type_business')) { if (min > 1) outros++; return; }
    if (onde.some((k) => /^channel_/.test(k)) && !onde.includes('channel_marketplace')) return;
    const p = previsto(x), ja = porMin.get(min); if (ja === undefined || (p != null && (ja == null || p < ja))) { porMin.set(min, p); if (fixo) fixos.add(min); }
  };
  for (const x of Array.isArray(c.price_per_quantity) ? c.price_per_quantity : []) poe(x, (y) => (y.type === 'discount_percentage' && y.percentage > 0 && y.percentage < 100 ? reais(hoje * (1 - y.percentage / 100)) : null));
  for (const x of Array.isArray(c.prices) ? c.prices : []) if (x && x.type === 'standard' && x.conditions && x.conditions.min_purchase_unit != null) poe(x, (y) => (y.amount_tax_inclusion_type === 'net' || (y.currency_id != null && y.currency_id !== 'BRL') ? null : reais(y.amount)), true);
  return { faixas: [...porMin].sort((a, b) => a[0] - b[0]).slice(0, MAX_FAIXAS).map(([min, previsto]) => Object.assign({ min, previsto }, fixos.has(min) ? { fixo: true } : {})), outros };
}
/** O preço da faixa: o que o ML diz pra N unidades; se ele respondeu o preço comum, ou nada, o da faixa → { min, preco | null, conferido } | null (a faixa não baixa o preço de hoje) */
function precoDaFaixa(f, dito, hoje) {
  if (dito != null && dito < hoje) return { min: f.min, preco: dito, conferido: true };
  if (f.previsto != null && f.previsto >= hoje) return null;
  return { min: f.min, preco: f.previsto, conferido: false };
}

/** o: { foto, gravar(), garantirTokenML, fetch, agora?, dorme?, pausaMs? } → quantas chamadas fez. Não lança. Grava foto.atacado = { ITEM: [{ min, preco, conferido }] } (o lido sem atacado: []) */
async function completar(o) {
  const { umaTarifa } = require('./ml-tarifas-do-preco-novo'), { foto } = o, agora = typeof o.agora === 'number' ? o.agora : Date.now(), get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs }); let n = 0;
  const conta = () => { if (++n > TETO) throw new Error('passou de ' + TETO + ' consultas de atacado'); };
  const pedir = async (caminho, cabecalhos) => { conta(); const r = await get({ metodo: 'GET', url: API + caminho, cabecalhos }); if (r.status === 200) return r.body; if (daConta(r.status)) throw new Error('o ML respondeu ' + (r.status == null ? 'nada' : r.status)); return null; };
  foto.atacado = {}; foto.atacado_formato = true; foto.atacado_outros = []; foto.atacado_nao_lidos = 0;
  try {
    for (const a of foto.anuncios) {
      if (!(a.preco > 0)) continue;
      const corpo = await pedir('/items/' + a.id + '/prices?display_version=true', { 'show-all-prices': 'true' }); if (!corpo) { foto.atacado_nao_lidos++; continue; }   /* este não respondeu: não é "sem atacado", e a tela diz quantos */
      const { faixas, outros } = faixasDe(corpo, a.preco, agora), l = []; if (outros) foto.atacado_outros.push(a.id);
      for (const f of faixas) {
        const v = await pedir('/items/' + a.id + '/sale_price?context=channel_marketplace,user_type_business&quantity=' + f.min), x = precoDaFaixa(f, v && (v.currency_id == null || v.currency_id === 'BRL') ? reais(v.amount) : null, a.preco); if (!x) continue; if (f.fixo) x.fixo = true;
        if (x.preco != null) await umaTarifa({ get, foto, a, preco: x.preco, conta });
        l.push(x);
      }
      foto.atacado[a.id] = l;
    }
  } catch (e) { foto.atacado_erro = String((e && e.message) || e).slice(0, 200); }
  o.gravar(); return n;
}
module.exports = { completar, faixasDe, precoDaFaixa, TETO };
