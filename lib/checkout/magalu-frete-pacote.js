'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   FRETE PREVISTO DO PACOTE DA MAGALU — a regra ÚNICA (03/11/2026).

   Enquanto o pedido da Magalu não liquida, o frete real (a coparticipação) não vem pela API e o histórico grava um frete
   PREVISTO: a média do frete real do banco por SKU (_magalu_frete_sku.json — cada média é a do PACOTE inteiro). Até
   aqui a regra era "o 1º SKU, em ordem alfabética, que tem banco" — num pedido com um item PEQUENO e um GRANDE ela
   pegava o pequeno. Caso real (Girassol, pedido 124275, Magalu LU #1583470110317513): tosquiadeira de 1200 W + kit de
   lâminas; o '9-dentes-reta' vem antes do 'TAF-PRO-220v' na ordem e o previsto saiu R$ 17,95, contra R$ 181,80 de
   coparticipação no repasse da Magalu — a margem do dashboard ficou R$ 163,85 alta.

   A regra nova: entre os SKUs do pacote que têm banco, vale a MAIOR média — o item maior é quem define o frete do
   pacote. Determinística (empate: o primeiro em ordem alfabética) e independente da ordem dos itens. Usada pelos
   QUATRO lugares que decidem o previsto (o leitor do histórico, o provisório da venda do dia, a caça da Magalu e o
   backfill) — assim o mesmo pedido mostra o mesmo frete no dia, no Mês e no Ano. Sem banco nenhum, devolve null
   (quem chama segue pra tabela por dimensão, como antes).

   maiorMediaDoPacote(skus, mediaDe) → { media, sku } | null — mediaDe(sku) devolve a média (> 0) ou null. */
function maiorMediaDoPacote(skus, mediaDe) {
  const lista = Array.from(new Set((skus || []).map((s) => String(s || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  let melhor = null;
  for (const sku of lista) {
    let m = null;
    try { m = mediaDe(sku); } catch (e) { m = null; }
    m = Number(m);
    if (!(m > 0)) continue;
    if (!melhor || m > melhor.media) melhor = { media: Math.round(m * 100) / 100, sku };
  }
  return melhor;
}

/* ─────────────────────────────────────────────────────────────────────────────
   O PREVISTO PELA REGRA DO MAGALU (25/12/2026 — itens 6 e 8 de docs/MAGALU-COBRANCAS.md).

   A média do banco acima não é o frete de mês nenhum: mistura preços, quantidades e meses com níveis de desconto diferentes; e a
   tabela por dimensão usava os valores velhos, com 50% de desconto fixo, até em item barato (quase trinta vezes o que o Magalu cobra).
   Agora, por LINHA do pedido, com o preço da venda (lib/magalu-cobrancas):
     · 26/12/2026: pela FORMA DE ENTREGA do pedido (lib/magalu-entrega: o Magalu a diz na lista de pedidos). "VAPT": zero, em qualquer preço. Full: 3% abaixo de
       R$ 79 e 25% (ou 30%) da tabela, sem o nível do mês. Agência, ou sem saber a entrega: como abaixo;
     · abaixo de R$ 79: 4% da linha (zero até 30/06/2026);
     · de R$ 79 pra cima: o valor cheio da faixa de peso × o nível de despacho DO MÊS DA VENDA. A faixa sai (1º) do último frete real de
       UMA unidade daquele produto — a balança do Magalu — e (2º) do peso e das medidas do cadastro × a quantidade.
   A média do banco só entra quando nada disso dá (`mediaSeNaoDer`). Sem nada, não há previsto: ausente, nunca zero. */
const M = require('../magalu-cobrancas');
const TABELA = M.TABELA_OFICIAL, AGENCIA = 'Agência Magalu';
const cheioDaFaixa = (i, preco, dia) => (preco > 199 && dia >= M.TABELA_NOVA_DESDE ? TABELA.acima_de_199 : TABELA.de_79_a_199)[i];
const ehDia = (d) => /^\d{4}-\d{2}-\d{2}/.test(String(d || ''));

/* medida: { dim: { largura, altura, profundidade } em cm, peso: kg } × unidades → a faixa da tabela | -1 */
function faixaDaMedida(medida, unidades) {
  const d = (medida && medida.dim) || {}, u = d.unidadeMedida; if (u != null && Number(u) !== 1) return -1;   /* 1 = centímetro, a única vista; outra, não se adivinha */
  const cm3 = Number(d.largura) * Number(d.altura) * Number(d.profundidade), kg = Number(medida && medida.peso);
  if (!(cm3 > 0)) return -1;   /* só o peso não basta: a caixa grande sobe de faixa */
  const peso = M.pesoConsiderado({ pesoG: kg > 0 ? kg * 1000 * unidades : null, cm3: cm3 * unidades });
  return TABELA.ate_kg.findIndex((t) => peso <= t + 1e-9);
}
/* un1: { valor, dia, preco, entrega? } — o último frete REAL de um pedido de uma unidade → a faixa que o explica | -1 (o do Full é 25% ou 30% da tabela; os outros, os níveis). Em cada coluna, nenhum valor × nível se
   repete em duas faixas: o valor cobrado diz a faixa sozinho (scripts/teste-magalu-frete-previsto confere) */
function faixaDoReal(un1) {
  if (!un1 || !(un1.valor > 0) || !(un1.preco >= M.PISO_DA_TABELA) || !ehDia(un1.dia)) return -1;
  const dia = String(un1.dia).slice(0, 10), base = { precoUnitario: un1.preco, unidades: 1, dia, entrega: un1.entrega || AGENCIA };
  return TABELA.ate_kg.findIndex((_, i) => (M.ehFull(un1.entrega) ? ['sem'] : Object.keys(M.NIVEIS)).some((nivel) => { const c = M.coparticipacaoDaLinha(Object.assign({ cheio: cheioDaFaixa(i, un1.preco, dia), nivel }, base)); return c.ok && Math.round(c.valor * 100) === Math.round(un1.valor * 100); }));
}

/** o: { dia, itens: [{ sku, qtd, valor (o total da linha) }], bancoDe(sku) → { media, un1 } | null, medidaDe(sku) → medida | null, nivelDoDia(dia) → 'sem'|'25'|'50', entrega? (como o Magalu a chama; sem ela, Agência) }
 *  → { ok: true, valor, sku (a linha que mais pesa), via: 'regra' | 'vapt' } | { ok: false, motivo, sem_medida: [sku] } — `sem_medida`: com a medida destes, dá */
function previstoPelaRegra(o) {
  const x = o || {}, itens = (Array.isArray(x.itens) ? x.itens : []).filter(Boolean), semMedida = [];
  if (!ehDia(x.dia)) return { ok: false, motivo: 'sem_o_dia', sem_medida: [] };
  if (!itens.length) return { ok: false, motivo: 'sem_itens', sem_medida: [] };
  if (M.ehVapt(x.entrega)) return { ok: true, valor: 0, sku: String(itens[0].sku || '').trim(), via: 'vapt' };   /* zero é o que se sabe, não falta de dado */
  const dia = String(x.dia).slice(0, 10), entrega = String(x.entrega || '').trim() || AGENCIA; let total = 0, maior = null, motivo = null;
  for (const it of itens) {
    const sku = String(it.sku || '').trim(), qtd = Number(it.qtd), valor = Number(it.valor);
    if (!Number.isInteger(qtd) || qtd < 1 || !(valor > 0)) return { ok: false, motivo: 'sem_o_preco', sem_medida: [] };
    const linha = { precoUnitario: Math.round(valor / qtd * 100) / 100, unidades: qtd, dia, entrega };
    if (linha.precoUnitario >= M.PISO_DA_TABELA) {
      if (!sku) return { ok: false, motivo: 'sem_o_sku', sem_medida: [] };
      const b = x.bancoDe(sku); let i = qtd === 1 ? faixaDoReal(b && b.un1) : -1;
      if (i < 0) i = faixaDaMedida(x.medidaDe(sku), qtd);
      if (i < 0) { semMedida.push(sku); motivo = 'sem_a_medida'; continue; }
      linha.cheio = cheioDaFaixa(i, linha.precoUnitario, dia); linha.nivel = x.nivelDoDia(dia);
    }
    const c = M.coparticipacaoDaLinha(linha);
    if (!c.ok) return { ok: false, motivo: c.motivo, sem_medida: [] };
    total += Math.round(c.valor * 100);
    if (!maior || c.valor > maior.valor || (c.valor === maior.valor && sku.localeCompare(maior.sku) < 0)) maior = { valor: c.valor, sku };
  }
  return semMedida.length ? { ok: false, motivo, sem_medida: semMedida } : { ok: true, valor: total / 100, sku: maior.sku, via: 'regra' };
}

/** a regra e, se ela não der, a maior média do banco (a do pacote inteiro). → { valor, sku, via: 'regra' | 'vapt' | 'media' } | null */
function mediaSeNaoDer(o) {
  const r = previstoPelaRegra(o);
  if (r.ok) return { valor: r.valor, sku: r.sku, via: r.via };
  const m = maiorMediaDoPacote((o.itens || []).map((it) => it && it.sku), (s) => { const b = o.bancoDe(s); return b && Number(b.media); });
  return m ? { valor: m.media, sku: m.sku, via: 'media' } : null;
}

/* ── O QUE É DE CADA EMPRESA: o nível do mês, o banco e as medidas guardadas ──
   O nível é MEDIDO nas vendas da loja (o cofre: lib/magalu-margem › condicoesDaLoja), no mês da venda. Mês em que nenhuma venda o mostra ainda: a apuração
   que a Toolbox leu na página do Magalu (lib/magalu-apuracao); sem ela, o mês mais novo antes dele. Sem venda que o
   mostre, vale o salvo no ⚙️; sem nenhum dos dois, sem desconto (não prometer margem que não se sabe). */
const ultimoDoMes = (dia) => { const [a, m] = dia.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
function nivelDaLoja(o) {
  let regs = null; const memo = {}, cond = {};
  const salvo = () => { try { const n = (o.readJson(require('path').join(o.CACHE_DIR, '_config-frete-magalu.json'), {}) || {}).nivel_desconto; return ['sem', '25', '50'].includes(n) ? n : null; } catch (e) { return null; } };
  /* o percentual, a tarifa e o nível medidos até o fim do mês do dia (lib/magalu-margem) | null */
  const condicoesNoDia = (dia) => {
    const mes = String(dia || '').slice(0, 7); if (mes in cond) return cond[mes];
    if (!regs) { try { regs = (o.registros || ((e) => require('../magalu-financeiro-cofre').criarCofre().registros(e)))(o.empresa) || []; } catch (e) { regs = []; } }
    try { return (cond[mes] = ehDia(dia) ? require('../magalu-margem').condicoesDaLoja(regs, ultimoDoMes(String(dia).slice(0, 10))) : null); } catch (e) { return (cond[mes] = null); }
  };
  const noDia = (dia) => {
    const mes = String(dia || '').slice(0, 7); if (memo[mes]) return memo[mes];
    const c = condicoesNoDia(dia); let medido = c && c.nivel;
    const ap = medido && medido.mes === mes ? null : require('../magalu-apuracao').doMes(o, mes);
    if (ap) return (memo[mes] = { nivel: ap.desconto, fonte: 'apuracao', mes });
    const s = medido ? null : salvo();
    return (memo[mes] = medido ? { nivel: medido.valor, fonte: 'medido', mes: medido.mes } : { nivel: s || 'sem', fonte: s ? 'config' : 'nao_sei', mes: null });
  };
  return { noDia, condicoesNoDia, nivelDoDia: (dia) => noDia(dia).nivel };
}

/* a forma de entrega do pedido, como o Magalu a disse | null (não se sabe: conta como Agência) */
const entregaDe = (empresa, numero) => (numero ? require('../magalu-entrega').tipoDe(empresa, numero) : null);

/** pra quem não pode esperar o Bling (o backfill e a caça): o banco e as medidas que já estão no disco. → (dia, itens, número do pedido no Magalu) → { valor, sku, via } | null */
function previstoDoDisco(o) {
  const path = require('path'), ler = (n) => { try { return o.readJson(path.join(o.CACHE_DIR, n), {}) || {}; } catch (e) { return {}; } };
  const porCaixa = (m) => { const idx = {}; for (const k of Object.keys(m)) { const K = k.toUpperCase(); if (!(K in idx)) idx[K] = k; } return (s) => m[s] || m[idx[String(s).toUpperCase()]] || null; };
  const banco = porCaixa((o.lerBanco ? o.lerBanco() : ler('_magalu_frete_sku.json')) || {}), medidas = porCaixa(ler('_magalu_dim_sku_v2.json')), n = nivelDaLoja(o);
  return (dia, itens, numero) => mediaSeNaoDer({ dia, itens, entrega: entregaDe(o.empresa, numero), bancoDe: banco, medidaDe: medidas, nivelDoDia: n.nivelDoDia });
}

module.exports = { maiorMediaDoPacote, previstoPelaRegra, mediaSeNaoDer, nivelDaLoja, entregaDe, previstoDoDisco, faixaDaMedida, faixaDoReal };
