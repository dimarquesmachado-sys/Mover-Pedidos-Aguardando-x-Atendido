'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AGENTES DE PREÇO — A MARGEM DE CONTRIBUIÇÃO DE UMA UNIDADE A UM PREÇO (13/12/2026). Desenho: docs/AGENTES-PRECO.md.

   A pergunta que a gaiola faz antes de qualquer mudança: "a ESTE preço novo, quanto sobra por unidade?".
     margem = preço − custo − tarifa do canal − frete do vendedor − imposto     (e, se houver, − Ads por unidade)

   A REGRA QUE DEFINE A PEÇA — CADA PARCELA TEM QUE TER SIDO MEDIDA NESTE PREÇO, OU NÃO HÁ MARGEM.
     · faltou qualquer parcela → { ok:false, falta:[…] }. Nunca um zero no lugar: "não sei a tarifa" virando tarifa 0
       é a margem inflada que aprova um preço de prejuízo;
     · a TARIFA e o FRETE carregam o preço em que foram medidos (`preco_ref`). Tarifa medida a R$ 89,90 não vale pra
       R$ 74,90: no Mercado Livre a taxa fixa e o frete grátis mudam por faixa de preço e por tipo de logística (desde
       02/03/2026 o `fixed_fee` depende da logística do vendedor — doc "Custos por vender"). Quem chama simula no preço
       novo (`/sites/MLB/listing_prices?price=…`) ou não tem margem;
     · o IMPOSTO é a alíquota do MÊS da empresa, lida do MESMO `_config-fiscal.json` que o dashboard usa, com a mesma
       regra de origem do lib/checkout/historico.js (`_aliqL`): a do painel (> 0) vale; senão a apurada da tabela da
       empresa (> 0); senão NÃO SEI. Diferença de propósito: o dashboard, sem alíquota, cai no padrão da empresa pra
       mostrar um número com aviso; aqui sem alíquota do mês não há margem — e sem margem a gaiola não deixa mexer;
     · `folga_imposto_pp` soma pontos percentuais por segurança (obrigatória no Presumido: o imposto lá varia com o
       destino da venda, e em 2027 a CBS entra no lugar do PIS/Cofins — docs/AGENTES-PRECO.md, "Regime");
     · conta em centavos inteiros, pra soma de parcelas não errar na terceira casa.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const FONTES_ALIQUOTA_VALIDAS = ['painel', 'apurada', 'presumido'];   /* 01/01/2027: 'presumido' = a média dos estados pra onde a loja vende (lib/checkout/imposto-medio) */

function _n(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
const _c = (v) => Math.round(v * 100);          /* reais → centavos inteiros */
const _r = (c) => c / 100;                      /* centavos → reais */

/** O mês (AAAA-MM) no fuso de São Paulo — o mês da alíquota é o do calendário da empresa, não o do servidor. */
function mesSP(agora) { return new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7); }

/** A alíquota do mês: { valor, fonte: 'painel' | 'apurada' | 'padrao' }. `padrao` = não sei (valor null). */
function aliquotaDoMes(cfgFiscal, mes, apuradas) {
  const a = cfgFiscal && cfgFiscal.aliquotas && cfgFiscal.aliquotas[mes];
  /* mês salvo como 0% é campo em branco gravado por engano (historico.js, 19/08) — zero não é alíquota */
  if (a != null && isFinite(Number(a)) && Number(a) > 0) return { valor: Number(a), fonte: 'painel' };
  const b = apuradas && apuradas[mes];
  if (b != null && isFinite(Number(b)) && Number(b) > 0) return { valor: Number(b), fonte: 'apurada' };
  return { valor: null, fonte: 'padrao' };
}

/** Lê o `_config-fiscal.json` da pasta da empresa e devolve a alíquota do mês (arquivo ilegível = não sei). */
function lerAliquota(dir, mes, apuradas) {
  let cfg = null;
  try { cfg = JSON.parse(fs.readFileSync(path.join(String(dir || ''), '_config-fiscal.json'), 'utf8')); } catch (e) { cfg = null; }
  return aliquotaDoMes(cfg, mes, apuradas);
}

/* uma parcela medida (tarifa, frete): { valor ≥ 0, preco_ref (o preço em que foi medida), fonte } */
function _parcela(nome, p, preco, falta) {
  if (!p || typeof p !== 'object') { falta.push(nome); return null; }
  const v = _n(p.valor), ref = _n(p.preco_ref);
  if (v == null || v < 0) { falta.push(nome); return null; }
  if (typeof p.fonte !== 'string' || !p.fonte.trim()) { falta.push(nome + ' (sem a fonte)'); return null; }
  if (ref == null || _c(ref) !== _c(preco)) { falta.push(nome + '_neste_preco'); return null; }
  return { centavos: _c(v), fonte: p.fonte.trim() };
}

/**
 * A margem de UMA unidade ao `preco`.
 * Entrada: { preco, custo, tarifa:{valor,preco_ref,fonte}, frete:{valor,preco_ref,fonte}, aliquota:{valor,fonte},
 *            folga_imposto_pp, ads_un? }
 * Saída:   { ok:true, preco, mc, mc_pct, componentes, pos_ads|null }  |  { ok:false, preco, falta:[…] }
 */
function margemUnitaria(e) {
  const x = e || {};
  const falta = [];
  const preco = _n(x.preco);
  if (preco == null || preco <= 0) return { ok: false, preco: x.preco == null ? null : x.preco, falta: ['preco'] };
  const custo = _n(x.custo);
  if (custo == null || custo <= 0) falta.push('custo');
  const tarifa = _parcela('tarifa', x.tarifa, preco, falta);
  const frete = _parcela('frete', x.frete, preco, falta);
  const al = x.aliquota || {};
  const aliq = _n(al.valor);
  if (aliq == null || aliq <= 0 || !FONTES_ALIQUOTA_VALIDAS.includes(al.fonte)) falta.push('aliquota_do_mes');
  const folga = _n(x.folga_imposto_pp);
  if (folga == null || folga < 0) falta.push('folga_imposto_pp');
  let ads = null;
  if (x.ads_un !== undefined && x.ads_un !== null) { ads = _n(x.ads_un); if (ads == null || ads < 0) { falta.push('ads_un'); ads = null; } }
  if (falta.length) return { ok: false, preco, falta };

  const pc = _c(preco);
  const impostoC = Math.round(pc * (aliq + folga) / 100);
  const mcC = pc - _c(custo) - tarifa.centavos - frete.centavos - impostoC;
  const pct = (c) => Math.round((c / pc) * 10000) / 100;
  const out = {
    ok: true, preco: _r(pc), mc: _r(mcC), mc_pct: pct(mcC),
    componentes: {
      custo: _r(_c(custo)), tarifa: _r(tarifa.centavos), frete: _r(frete.centavos), imposto: _r(impostoC),
      aliquota_pct: aliq, folga_imposto_pp: folga, fonte_aliquota: al.fonte, fonte_tarifa: tarifa.fonte, fonte_frete: frete.fonte,
    },
    pos_ads: null,
  };
  if (ads != null) { const m2 = mcC - _c(ads); out.pos_ads = { ads_un: _r(_c(ads)), mc: _r(m2), mc_pct: pct(m2) }; }
  return out;
}

/* 01/01/2027: a alíquota da entrega Flex. No Lucro Presumido o imposto é o do estado do cliente, e o motoboy só entrega na região da loja: vale o de SP, não a média */
const doFlex = (al) => (al && al.no_flex != null ? Object.assign({}, al, { valor: al.no_flex }) : al);

module.exports = { margemUnitaria, doFlex, aliquotaDoMes, lerAliquota, mesSP, FONTES_ALIQUOTA_VALIDAS };
