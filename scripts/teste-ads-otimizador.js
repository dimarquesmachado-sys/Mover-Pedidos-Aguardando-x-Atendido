'use strict';
/* Teste do otimizador de verba de Ads (lib/ads-otimizador.js — piloto Girassol Ads, etapa 13, 13/12/2026).
   Exercita o código de produção com:
     · a carteira fictícia do pacote (90 anúncios SIM-, scripts/fixtures/ads/lote-simulado.json) — 100 embaralhamentos e a
       ordem invertida dão a MESMA resposta; verba nova zerada não pausa campanha lucrativa;
     · carteiras pequenas montadas aqui, uma por regra (ordem pelo retorno, desempate pelo SKU, verba parada, concentração,
       teto do agente, freio, controle, e cada motivo de pausa/revisão). */

const assert = require('assert');
const path = require('path');
const O = require('../lib/ads-otimizador');

const LOTE = require(path.join(__dirname, 'fixtures', 'ads', 'lote-simulado.json'));
const copia = (x) => JSON.parse(JSON.stringify(x));
const porSku = (r) => Object.fromEntries(r.propostas.map((p) => [p.sku, p.acao + ':' + p.codigo + ':' + p.ads_dia]));
/* toda proposta passa pela conferência de que o total do agente é a soma do que foi proposto a ele (Codex #1301: um corte
   escondido atrás de outra ação descasava os dois) */
const somaBate = (r) => {
  for (const [ag, a] of Object.entries(r.agentes)) {
    const soma = r.propostas.filter((p) => p.agente === ag).reduce((t, p) => t + Math.round(p.ads_dia * 100), 0) / 100;
    assert.strictEqual(soma, a.total, 'o total do ' + ag + ' é a soma das propostas');
  }
  for (const p of r.propostas) {
    if (p.ads_dia < p.orcamento_atual) assert.ok(['REDUZIR', 'PAUSAR', 'EMERGENCIA'].includes(p.acao), p.sku + ': cortou dinheiro com ' + p.acao);
    if (p.ads_dia > p.orcamento_atual) assert.strictEqual(p.acao, 'AUMENTAR', p.sku);
    if (p.ads_dia === p.orcamento_atual) assert.ok(!['REDUZIR', 'AUMENTAR'].includes(p.acao), p.sku);
  }
  return r;
};

/* ═══ A — a carteira fictícia do pacote ═══ */
{
  /* as contas são as do pacote: SIM-001 com preço mínimo 150,15 e folga -0,10 (resultado.json do pacote) */
  const d1 = LOTE.dados.find((d) => d.sku === 'SIM-001');
  const l1 = LOTE.limites.find((l) => l.agente === d1.agente);
  const m1 = O.medir(d1, l1, d1.preco);
  assert.deepStrictEqual([m1.preco_min, m1.limite_ads_un, m1.mc_reais], [150.15, -0.1, 747.5]);

  const ref = somaBate(O.planejar({ empresa: 'girassol', linhas: copia(LOTE.dados), limites: copia(LOTE.limites) }));
  assert.strictEqual(ref.propostas.length, 90);
  assert.ok(ref.propostas.some((p) => p.acao === 'AUMENTAR') && ref.propostas.some((p) => p.codigo === 'SEM_VERBA_NOVA'),
    'a carteira do pacote aperta a verba (senão a ordem não teria o que decidir)');

  /* a ordem das linhas não decide nada: invertida e 100 embaralhamentos */
  const inv = O.planejar({ empresa: 'girassol', linhas: copia(LOTE.dados).reverse(), limites: copia(LOTE.limites).reverse() });
  assert.deepStrictEqual(inv, ref, 'ordem invertida');
  let semente = 13;
  const sorteio = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
  for (let i = 0; i < 100; i++) {
    const linhas = copia(LOTE.dados);
    for (let j = linhas.length - 1; j > 0; j--) { const k = Math.floor(sorteio() * (j + 1)); [linhas[j], linhas[k]] = [linhas[k], linhas[j]]; }
    assert.deepStrictEqual(O.planejar({ empresa: 'girassol', linhas, limites: copia(LOTE.limites) }), ref, 'embaralhamento ' + i);
  }

  /* verba NOVA zerada: nenhuma campanha lucrativa vira pausa — as pausas são as mesmas, com o mesmo motivo */
  const zero = somaBate(O.planejar({ empresa: 'girassol', linhas: copia(LOTE.dados), limites: copia(LOTE.limites).map((l) => Object.assign(l, { dia: 0, mes: 0 })) }));
  /* (Codex #1301) teto zerado no agente: corta tudo dele — e a ação diz que foi o teto, nunca um REVISAR que esconde */
  const tetoZero = somaBate(O.planejar({ empresa: 'girassol', linhas: copia(LOTE.dados), limites: copia(LOTE.limites).map((l) => Object.assign(l, { teto_dia: 0 })) }));
  assert.ok(tetoZero.propostas.every((p) => p.ads_dia === 0));
  assert.ok(tetoZero.propostas.filter((p) => p.orcamento_atual > 0 && !['PAUSAR'].includes(p.acao)).every((p) => p.acao === 'REDUZIR' && p.codigo === 'TETO_DO_AGENTE'));
  const pausasRef = ref.propostas.filter((p) => p.acao === 'PAUSAR').map((p) => p.sku + ':' + p.codigo);
  const pausasZero = zero.propostas.filter((p) => p.acao === 'PAUSAR').map((p) => p.sku + ':' + p.codigo);
  assert.deepStrictEqual(pausasZero, pausasRef, 'sem verba nova, só pausa quem já pausaria');
  for (const p of zero.propostas) {
    const r = ref.propostas.find((q) => q.sku === p.sku);
    if (r.acao === 'AUMENTAR' || r.acao === 'SEM_EXPANSAO' || r.acao === 'MANTER') {
      assert.ok(['SEM_EXPANSAO', 'MANTER'].includes(p.acao) && p.ads_dia === p.orcamento_atual, p.sku + ' ' + p.acao + ' ' + p.ads_dia);
    }
  }
  assert.ok(zero.propostas.filter((p) => p.codigo === 'SEM_VERBA_NOVA').length > ref.propostas.filter((p) => p.codigo === 'SEM_VERBA_NOVA').length);
  assert.ok(Object.values(zero.agentes).every((a) => a.aumentos === 0 && a.ociosa === 0));
}

/* ═══ B — carteiras pequenas, uma regra de cada vez ═══
   A linha base: preço 100, custo 40, tarifa 20%, piso 10% → folga de 30 por pedido pago; 30 pedidos pagos em 30 dias →
   a margem aguenta 30/dia de Ads. Gastou `ads` no período → retorno = 900 ÷ ads. Orçamento de hoje: 10/dia. */
const linha = (sku, m) => Object.assign({
  ciclo: 'SIM-T', agente: 'Alfa', curva: 'A', sku, anuncio: 'MLB' + sku, familia: 'F' + sku, campanha: 'C' + sku,
  preco: 100, custo_un: 40, taxa_pct: 0.2, ia_un: 0, estoque: 100, dias_repor: 10, dias: 30, unidades: 60, receita: 6000,
  custos: 3600, ads: 300, ia: 0, pedidos_ads: 30, receita_ads: 3000, cliques: 600, visitas: 3000, pedidos: 60, base_mc: 2000,
  preco_ref: 100, orcamento_atual: 10,
}, m || {});
const limite = (m) => Object.assign({ agente: 'Alfa', margem_pct: 0.1, piso_reais: 2, dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 }, m || {});
const plano = (linhas, lim, extra) => somaBate(O.planejar(Object.assign({ empresa: 'girassol', linhas, limites: [limite(lim)] }, extra || {})));

{
  /* o melhor retorno leva a verba primeiro, chegue ele onde chegar na lista (Alfa quer 30 × 0,6 = 18/dia) */
  const tres = () => [linha('S3', { ads: 600 }), linha('S1', { ads: 300 }), linha('S2', { ads: 450 })];   /* retorno 1,5 · 3 · 2 */
  for (const lista of [tres(), tres().reverse()]) {
    const r = porSku(plano(lista, { dia: 10, mes: 10 }, { params: { concentracao_max_pct: 1 } }));
    assert.deepStrictEqual(r, { S1: 'AUMENTAR:OK:18', S2: 'AUMENTAR:AUMENTO_LIMITADO:12', S3: 'SEM_EXPANSAO:SEM_VERBA_NOVA:10' });
  }
  /* empate no retorno: desempata o SKU, nunca a posição */
  for (const lista of [[linha('B'), linha('A')], [linha('A'), linha('B')]]) {
    assert.deepStrictEqual(porSku(plano(lista, { dia: 5, mes: 5 }, { params: { concentracao_max_pct: 1 } })),
      { A: 'AUMENTAR:AUMENTO_LIMITADO:15', B: 'SEM_EXPANSAO:SEM_VERBA_NOVA:10' });
  }
}
{
  /* verba parada: abaixo do retorno mínimo ninguém ganha verba nova, e a sobra é dita */
  const r = plano([linha('S1'), linha('S2', { ads: 450 })], {}, { params: { retorno_min: 5 } });
  assert.deepStrictEqual(porSku(r), { S1: 'MANTER:RETORNO_BAIXO:10', S2: 'MANTER:RETORNO_BAIXO:10' });
  assert.deepStrictEqual([r.agentes.Alfa.aumentos, r.agentes.Alfa.ociosa], [0, 50]);
  /* e com o mínimo padrão (1) o mesmo par recebe */
  assert.ok(plano([linha('S1'), linha('S2', { ads: 450 })]).propostas.every((p) => p.acao === 'AUMENTAR'));
}
{
  /* concentração: nenhum leva mais de 40% da verba nova (50 → 20) */
  const r = plano([linha('S1', { pedidos_ads: 60, ads: 600, receita_ads: 4000, pedidos: 60 }), linha('S2')], {}, { params: { concentracao_max_pct: 0.4 } });
  const s1 = r.propostas.find((p) => p.sku === 'S1');
  assert.deepStrictEqual([s1.acao, s1.codigo, s1.ads_dia], ['AUMENTAR', 'AUMENTO_LIMITADO', 30], 'queria 36, parou em 10 + 20');
  assert.ok(r.propostas.every((p) => p.ads_dia - p.orcamento_atual <= 20));
}
{
  /* teto do agente: o total de hoje (30) não cabe em 15 → corta das MENOS rentáveis; ninguém aumenta */
  const r = plano([linha('S1', { ads: 300 }), linha('S2', { ads: 450 }), linha('S3', { ads: 600 })], { teto_dia: 15 });
  assert.deepStrictEqual(porSku(r), { S1: 'SEM_EXPANSAO:SEM_VERBA_NOVA:10', S2: 'REDUZIR:TETO_DO_AGENTE:5', S3: 'REDUZIR:TETO_DO_AGENTE:0' });
  assert.strictEqual(r.agentes.Alfa.total, 15);
  /* (Codex #1301) o que está em REVISÃO, sob o teto, é cortado primeiro (sem evidência) — e aparece como corte do teto */
  const t5 = plano([linha('S1'), linha('A0', { pedidos_ads: 2, receita_ads: 200 })], { teto_dia: 5 });
  assert.deepStrictEqual(porSku(t5), { A0: 'REDUZIR:TETO_DO_AGENTE:0', S1: 'REDUZIR:TETO_DO_AGENTE:5' });
  const t10 = plano([linha('S1'), linha('A0', { pedidos_ads: 2, receita_ads: 200 })], { teto_dia: 10 });
  assert.deepStrictEqual(porSku(t10), { A0: 'REDUZIR:TETO_DO_AGENTE:0', S1: 'SEM_EXPANSAO:SEM_VERBA_NOVA:10' });
  assert.ok(/sem evidência \(amostra paga insuficiente/.test(t10.propostas.find((p) => p.sku === 'A0').motivo));
  /* sem teto, quem está em revisão fica com o orçamento de hoje */
  assert.deepStrictEqual(porSku(plano([linha('A0', { pedidos_ads: 2, receita_ads: 200 })])), { A0: 'REVISAR:AMOSTRA:10' });
}
{
  /* teto que não cabe: REVISAR não é cortado (não mexe no dinheiro) e o teto inviável é dito (apontamento do Codex, #1301) */
  const r = plano([linha('S1', { pedidos_ads: 2, receita_ads: 200 })], { teto_dia: 0 });
  const p = r.propostas[0];
  assert.deepStrictEqual([p.acao, p.codigo, p.ads_dia, p.orcamento_atual], ['REVISAR', 'AMOSTRA', p.orcamento_atual, p.orcamento_atual]);
  assert.ok(p.ads_dia > 0);
  assert.strictEqual(r.agentes.Alfa.teto_inviavel, true);
  assert.strictEqual(r.agentes.Alfa.total, p.ads_dia);
  assert.strictEqual(plano([linha('S1')], { teto_dia: 100 }).agentes.Alfa.teto_inviavel, false);
}
{
  /* freio: tudo a zero — menos o controle, que não é do sistema */
  const r = somaBate(O.planejar({ empresa: 'girassol', emergencia: true, linhas: [linha('S1'), linha('K1', { agente: 'Controle', ads: 5000 })], limites: [limite()] }));
  assert.deepStrictEqual(porSku(r), { K1: 'MANTER:CONTROLE:10', S1: 'EMERGENCIA:FREIO:0' });
  assert.strictEqual(r.agentes.Alfa.total, 0);
}
{
  /* o controle segue como está, mesmo com conta que pausaria — e não precisa de limite */
  const r = O.planejar({ empresa: 'girassol', linhas: [linha('K1', { agente: 'Controle', custo_un: 90 })], limites: [] });
  assert.deepStrictEqual(porSku(r), { K1: 'MANTER:CONTROLE:10' });
}
{
  /* cada motivo, com o dinheiro que ele implica */
  const r = porSku(plano([
    linha('E0', { estoque: 0 }),                                                   /* sem estoque, com orçamento → pausa */
    linha('E1', { estoque: 0, orcamento_atual: 0 }),                               /* sem estoque, sem orçamento → revisa */
    linha('F0', { custo_un: 75, custos: 5700, receita: 6000, ads: 0, pedidos_ads: 0, receita_ads: 0 }),   /* preço não deixa folga */
    linha('P0', { custos: 5400 }),                                                 /* margem do período abaixo do piso */
    linha('C0', { ads: 1000 }),                                                    /* Ads por pedido pago acima da folga */
    linha('A0', { pedidos_ads: 2, receita_ads: 200 }),                             /* amostra pequena: não mexe no dinheiro */
    linha('T0', { ads: 0, receita_ads: 3000 }),                                    /* venda paga sem gasto: atribuição incoerente */
    linha('R0', { estoque: 10 }),                                                  /* cobre 5 dias pra uma reposição de 10 */
    linha('X0', { orcamento_atual: 40 }),                                          /* hoje 40/dia, a margem aguenta 30 */
  ], {}, { params: { concentracao_max_pct: 1 } }));
  assert.deepStrictEqual(r, {
    A0: 'REVISAR:AMOSTRA:10', C0: 'PAUSAR:CUSTO_POR_PEDIDO:0', E0: 'PAUSAR:SEM_ESTOQUE:0', E1: 'REVISAR:SEM_ESTOQUE:0',
    F0: 'PAUSAR:SEM_FOLGA:0', P0: 'PAUSAR:ABAIXO_DO_PISO:0', R0: 'SEM_EXPANSAO:RUPTURA:10', T0: 'REVISAR:ATRIBUICAO:10',
    X0: 'REDUZIR:ACIMA_DA_FOLGA:30',
  });
}
{
  /* entrada que não fecha: recusada inteira */
  assert.throws(() => plano([linha('S1', { preco: 0 })]), /curva, dias, preço ou taxa/);
  assert.throws(() => plano([linha('S1'), linha('S1', { anuncio: 'X', familia: 'Y', campanha: 'Z' })]), /duplicidade em sku/);
  assert.throws(() => plano([linha('S1', { campanha: 'C' }), linha('S2', { campanha: 'C' })]), /duplicidade em campanha/);
  assert.throws(() => O.planejar({ empresa: 'girassol', linhas: [linha('S1')], limites: [] }), /limites ausentes para Alfa/);
  assert.throws(() => plano([linha('S1', { custos: 1e11 })]), /custos ausente ou inválido/);
  assert.throws(() => plano([linha('S1')], {}, { params: { concentracao_max_pct: 0 } }), /concentracao_max_pct/);
  assert.throws(() => O.planejar({ linhas: [linha('S1')], limites: [limite()] }), /informe a empresa/);
}

console.log('ok — otimizador de Ads: as contas do pacote, a mesma resposta em 100 ordens, verba nova zerada sem pausar lucrativa, ordem pelo retorno com desempate pelo SKU, verba parada, concentração, teto do agente, freio, controle e cada motivo de pausa/revisão');
