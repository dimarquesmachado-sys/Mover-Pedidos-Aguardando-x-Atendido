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
  custos: 3600, ads: 300, ia: 0, pedidos_ads: 30, unidades_ads: 30, receita_ads: 3000, cliques: 600, visitas: 3000, pedidos: 60, base_mc: 2000,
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
  /* 28/12 (Codex A136): 60 pedidos com 60 unidades, e o Ads com 30 pedidos e 50 unidades: sobrariam 10 unidades pra 30 pedidos. A divisão é
     impossível: conciliar, sem subir a verba (subia de R$ 10 pra R$ 18) */
  const L = (m) => porSku(plano([linha('S1', m)], {}, { params: { concentracao_max_pct: 1 } })).S1;
  assert.strictEqual(L({ unidades_ads: 50, receita_ads: 5000 }), 'REVISAR:ATRIBUICAO:10');
  assert.strictEqual(L({ unidades_ads: 31, receita_ads: 3100 }), 'REVISAR:ATRIBUICAO:10', 'uma unidade a menos do que os pedidos que sobram já não fecha');
  assert.strictEqual(L({}), 'AUMENTAR:OK:18', '30 unidades em 30 pedidos do Ads, 30 em 30 fora: fecha');
  assert.strictEqual(L({ unidades: 90, unidades_ads: 60, receita: 9000, custos: 5400, receita_ads: 6000 }), 'AUMENTAR:OK:18', 'pedido com duas unidades no Ads: sobram 30 em 30');
  assert.strictEqual(L({ pedidos: 30 }), 'REVISAR:ATRIBUICAO:10', 'todos os pedidos são do Ads e sobram 30 unidades sem pedido');
  assert.strictEqual(L({ pedidos: 30, unidades_ads: 60, receita_ads: 6000 }), 'AUMENTAR:OK:18', 'todos os pedidos e todas as unidades do Ads: nada sobra');
  assert.strictEqual(L({ unidades_ads: undefined }), 'SEM_EXPANSAO:MARGEM_PAGA_DESCONHECIDA:10', 'sem as unidades do Ads não há divisão pra conferir');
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
  const r = plano([linha('S1', { pedidos_ads: 60, unidades_ads: 60, ads: 600, receita_ads: 5000, pedidos: 60 }), linha('S2')], {}, { params: { concentracao_max_pct: 0.4 } });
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
  const t5 = plano([linha('S1'), linha('A0', { pedidos_ads: 2, unidades_ads: 2, receita_ads: 200 })], { teto_dia: 5 });
  assert.deepStrictEqual(porSku(t5), { A0: 'REDUZIR:TETO_DO_AGENTE:0', S1: 'REDUZIR:TETO_DO_AGENTE:5' });
  const t10 = plano([linha('S1'), linha('A0', { pedidos_ads: 2, unidades_ads: 2, receita_ads: 200 })], { teto_dia: 10 });
  assert.deepStrictEqual(porSku(t10), { A0: 'REDUZIR:TETO_DO_AGENTE:0', S1: 'SEM_EXPANSAO:SEM_VERBA_NOVA:10' });
  assert.ok(/sem evidência \(amostra paga insuficiente/.test(t10.propostas.find((p) => p.sku === 'A0').motivo));
  /* sem teto, quem está em revisão fica com o orçamento de hoje */
  assert.deepStrictEqual(porSku(plano([linha('A0', { pedidos_ads: 2, unidades_ads: 2, receita_ads: 200 })])), { A0: 'REVISAR:AMOSTRA:10' });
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
    linha('F0', { custo_un: 75, custos: 5700, receita: 6000, ads: 0, pedidos_ads: 0, unidades_ads: 0, receita_ads: 0 }),   /* preço não deixa folga */
    linha('P0', { custos: 5400 }),                                                 /* margem do período abaixo do piso */
    linha('C0', { ads: 1000 }),                                                    /* Ads por pedido pago acima da folga */
    linha('A0', { pedidos_ads: 2, unidades_ads: 2, receita_ads: 200 }),            /* amostra pequena: não mexe no dinheiro */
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

/* ═══ D — a revisão do ChatGPT no #1301 (13/12): os critérios de aceite dele, com os números dele ═══
   (o roteiro dele foi rodado antes, sem mudar uma linha: os dois casos de margem davam AUMENTAR; o lançamento virava de
   REVISAR pra PAUSAR com R$ 0,10 de IA.) Aqui ficam os critérios — não as saídas problemáticas. */
{
  const GPT = (m) => Object.assign({
    ciclo: 'SIM-REV-01', agente: 'Alfa', curva: 'A', sku: 'SIM-LUZ', anuncio: 'SIM-AN', familia: 'SIM-FA', campanha: 'SIM-CP',
    preco: 100, custo_un: 40, taxa_pct: 0.20, ia_un: 0, estoque: 100, dias_repor: 10, dias: 30, unidades: 60, receita: 4800,
    custos: 3360, ads: 300, ia: 0, pedidos_ads: 30, receita_ads: 1800, cliques: 600, visitas: 3000, pedidos: 60, base_mc: 1000,
    preco_ref: 100, orcamento_atual: 10,
  }, m || {});
  const um = (linhaX, lim, extra) => plano([linhaX], lim, extra).propostas[0];

  /* 1. a margem da venda paga — A: −60 depois do Ads → não expande, pede revisão; B: +900 → pode expandir */
  const A = um(GPT({ unidades_ads: 30 }));
  assert.deepStrictEqual([A.acao, A.codigo, A.ads_dia], ['REVISAR', 'MARGEM_PAGA_ABAIXO_DO_PISO', 10]);
  assert.ok(A.motivo.includes('R$ -60') && /preço do período, descontos e promoções/.test(A.motivo), A.motivo);
  const B = um(GPT({ unidades_ads: 30, receita_ads: 3000 }));
  assert.ok(B.acao === 'AUMENTAR' && B.ads_dia > 10, B.acao + ' ' + B.ads_dia);
  /* sem as unidades reais do Ads, nada de "1 por pedido": margem paga desconhecida, não expande */
  for (const r of [1800, 3000]) {
    const q = um(GPT({ receita_ads: r }));
    assert.deepStrictEqual([q.acao, q.codigo, q.ads_dia], ['SEM_EXPANSAO', 'MARGEM_PAGA_DESCONHECIDA', 10], 'receita_ads ' + r);
  }
  assert.throws(() => um(GPT({ unidades_ads: 20 })), /unidades_ads inválido/, 'menos unidades que pedidos do Ads');

  /* 2. verba adicional: zero preserva a campanha rentável; R$ 3 restantes (1.500 − 1.495 − 2) limitam o aumento */
  const sem = plano([GPT({ unidades_ads: 30, receita_ads: 3000 })], { dia: 0, mes: 0 });
  assert.deepStrictEqual([sem.propostas[0].acao, sem.propostas[0].ads_dia, sem.agentes.Alfa.saldo], ['SEM_EXPANSAO', 10, 0]);
  const tres = plano([GPT({ unidades_ads: 30, receita_ads: 3000 })], { usado_mes: 1495, reservado: 2 });
  assert.deepStrictEqual([tres.agentes.Alfa.saldo, tres.propostas[0].acao, tres.propostas[0].codigo, tres.propostas[0].ads_dia], [3, 'AUMENTAR', 'AUMENTO_LIMITADO', 11.5]);
  /* os totais à vista: atual + aumentos − reduções = total, por agente e na carteira; sem teto total = dito */
  for (const [lims, semTeto] of [[copia(LOTE.limites), ['Alfa', 'Beta', 'Delta', 'Gama', 'Omega']], [copia(LOTE.limites).map((l) => Object.assign(l, { teto_dia: 50 })), []]]) {
    const r = O.planejar({ empresa: 'girassol', linhas: copia(LOTE.dados), limites: lims });
    for (const a of Object.values(r.agentes).concat([r.carteira])) {
      assert.strictEqual(Math.round((a.orcamento_atual + a.aumentos - a.reducoes) * 100), Math.round(a.total * 100), JSON.stringify(a));
    }
    assert.deepStrictEqual(r.carteira.sem_teto_total, semTeto);
    if (!semTeto.length) assert.ok(Object.values(r.agentes).every((a) => a.total <= 50) && r.carteira.total <= 250);
  }

  /* 3. lançamento: sem venda nenhuma, os R$ 0,10 de IA ficam como custo — e a decisão NÃO vira por causa deles */
  const SEMHIST = { unidades: 0, receita: 0, pedidos: 0, custos: 0, ads: 0, cliques: 0, visitas: 0, pedidos_ads: 0, receita_ads: 0, base_mc: 0 };
  const AGORA_T = Date.parse('2026-12-13T15:00:00Z');
  const ia0 = um(GPT(Object.assign({}, SEMHIST, { ia: 0 })), {}, { agora: AGORA_T });
  const ia1 = um(GPT(Object.assign({}, SEMHIST, { ia: 0.1 })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([ia0.acao, ia0.codigo, ia0.ads_dia], ['REVISAR', 'LANCAMENTO_SEM_AUTORIZACAO', 10]);
  assert.deepStrictEqual([ia1.acao, ia1.codigo, ia1.ads_dia], [ia0.acao, ia0.codigo, ia0.ads_dia]);
  const TESTE = { autorizado_ate: '2026-12-31', teto_dia: 15, perda_maxima: 100, cliques_max: 300 };
  const aut = um(GPT(Object.assign({}, SEMHIST, { lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([aut.acao, aut.codigo, aut.ads_dia], ['AUMENTAR', 'TESTE_AUTORIZADO', 15]);
  const vencido = um(GPT(Object.assign({}, SEMHIST, { lancamento: Object.assign({}, TESTE, { autorizado_ate: '2026-12-01' }) })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([vencido.acao, vencido.codigo, vencido.ads_dia], ['REVISAR', 'LANCAMENTO_SEM_AUTORIZACAO', 10]);
  assert.ok(/venceu em 2026-12-01/.test(vencido.motivo));
  /* 28/12 (Codex A137): data que não existe não autoriza nada — "2026-13-40", comparada como texto, valia até o fim do ano */
  for (const autorizado_ate of ['2026-13-40', '2026-12-32', '2026-02-30', '2027-02-29', '2026-00-10', '0000-12-31', '2026-12-31T23:59', ' 2026-12-31', 20261231, null]) {
    assert.throws(() => um(GPT(Object.assign({}, SEMHIST, { lancamento: Object.assign({}, TESTE, { autorizado_ate }) })), {}, { agora: AGORA_T }), /autorizado_ate \(AAAA-MM-DD, um dia que existe\)/, String(autorizado_ate));
  }
  /* o último dia autorizado (o de São Paulo) ainda vale, e 29/02 de ano bissexto existe */
  for (const [autorizado_ate, agora] of [['2026-12-13', AGORA_T], ['2026-12-13', Date.parse('2026-12-14T02:59:00Z')], ['2028-02-29', AGORA_T]]) assert.strictEqual(um(GPT(Object.assign({}, SEMHIST, { lancamento: Object.assign({}, TESTE, { autorizado_ate }) })), {}, { agora }).codigo, 'TESTE_AUTORIZADO', autorizado_ate);
  assert.strictEqual(um(GPT(Object.assign({}, SEMHIST, { lancamento: Object.assign({}, TESTE, { autorizado_ate: '2026-12-13' }) })), {}, { agora: Date.parse('2026-12-14T03:00:00Z') }).codigo, 'LANCAMENTO_SEM_AUTORIZACAO', 'passou da meia-noite de São Paulo: venceu');
  /* muitos cliques, nenhuma venda, perda máxima atingida → para, com amostra pequena ou não */
  const perda = um(GPT(Object.assign({}, SEMHIST, { ads: 120, cliques: 400, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([perda.acao, perda.codigo, perda.ads_dia], ['PAUSAR', 'TESTE_PERDA_MAXIMA', 0]);
  const cliques = um(GPT(Object.assign({}, SEMHIST, { ads: 50, cliques: 300, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([cliques.acao, cliques.codigo], ['PAUSAR', 'TESTE_SEM_VENDA']);
  const gastou = um(GPT(Object.assign({}, SEMHIST, { ads: 50, cliques: 100 })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([gastou.acao, gastou.codigo, gastou.ads_dia], ['PAUSAR', 'LANCAMENTO_GASTO_SEM_TESTE', 0]);
  /* margem por unidade inviável no preço de hoje é prova — essa pausa vale mesmo sem histórico */
  const inviavel = um(GPT(Object.assign({}, SEMHIST, { custo_un: 90, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([inviavel.acao, inviavel.codigo], ['PAUSAR', 'SEM_FOLGA']);
  /* (Codex #1307) o orçamento do teste nunca passa da perda que ainda resta: R$ 99 gastos de 100 → R$ 1/dia */
  const quase = um(GPT(Object.assign({}, SEMHIST, { ads: 99, cliques: 100, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([quase.acao, quase.codigo, quase.ads_dia], ['REDUZIR', 'TETO_DO_TESTE', 1]);
  assert.ok(/só restam R\$ 1 da perda máxima/.test(quase.motivo), quase.motivo);
  const restam12 = um(GPT(Object.assign({}, SEMHIST, { ads: 88, cliques: 100, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([restam12.acao, restam12.ads_dia], ['AUMENTAR', 12], 'sobe só até os R$ 12 que restam, não até o teto de 15');
  /* (Codex #1307) venda paga sem venda (receita do Ads sem pedido) é contraditório: não financia o teste */
  const contra = um(GPT(Object.assign({}, SEMHIST, { ads: 10, cliques: 50, receita_ads: 100, lancamento: TESTE })), {}, { agora: AGORA_T });
  assert.deepStrictEqual([contra.acao, contra.codigo, contra.ads_dia], ['REVISAR', 'ATRIBUICAO', 10]);
  /* o teste autorizado respeita a verba adicional do agente */
  const curto = um(GPT(Object.assign({}, SEMHIST, { lancamento: TESTE })), { dia: 2, mes: 2 }, { agora: AGORA_T, params: { concentracao_max_pct: 1 } });
  assert.deepStrictEqual([curto.acao, curto.codigo, curto.ads_dia], ['AUMENTAR', 'TESTE_LIMITADO', 12]);
  /* dois testes autorizados dividindo R$ 6 de verba adicional: o primeiro pela ordem do SKU leva 5, o outro o que sobra */
  const LAN = (sku) => GPT(Object.assign({}, SEMHIST, { sku, anuncio: 'AN-' + sku, familia: 'FA-' + sku, campanha: 'CP-' + sku, lancamento: TESTE }));
  for (const lista of [[LAN('L1'), LAN('L2')], [LAN('L2'), LAN('L1')]]) {
    const r = plano(lista, { dia: 6, mes: 6 }, { agora: AGORA_T, params: { concentracao_max_pct: 1 } });
    assert.deepStrictEqual(porSku(r), { L1: 'AUMENTAR:TESTE_AUTORIZADO:15', L2: 'AUMENTAR:TESTE_LIMITADO:11' });
    assert.strictEqual(r.agentes.Alfa.aumentos, 6);
  }
}

/* ── revisão consolidada do ChatGPT (14/12) ── */
{
  const G = require('../lib/ads-gaiola');
  const um = (linhaX, lim, extra) => plano([linhaX], lim, extra).propostas[0];
  const fs = require('fs'), os = require('os');
  /* GPT 07 — o gasto de hoje chega na proposta (desconhecido = null, nunca zero) */
  const comGasto = plano([linha('S1', { gasto_hoje: 8 })]).propostas[0];
  const semGasto = plano([linha('S1')]).propostas[0];
  assert.deepStrictEqual([comGasto.gasto_hoje, semGasto.gasto_hoje], [8, null]);
  assert.throws(() => plano([linha('S1', { gasto_hoje: -1 })]), /gasto_hoje inválido/);
  /* … e a gaiola usa o retorno VERDADEIRO do otimizador: orçamento R$ 10 com R$ 8 gastos; o teto do dia é o gasto + o que a
     proposta expõe — com o gasto passado adiante cabe tudo, sem ele seria contenção falsa */
  const AG = Date.parse('2026-12-14T15:00:00Z');
  const pr = O.planejar({ empresa: 'girassol', linhas: [linha('S1', { gasto_hoje: 8 })], limites: [limite()], agora: AG });
  const alvo = pr.propostas[0].ads_dia;
  assert.ok(alvo > 10, 'o otimizador aumenta: ' + alvo);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'otim-gaiola-'));
  const ent = (plano_) => ({ empresa: 'girassol', dir, plano: plano_, agora: AG, fora_do_piloto: { orcamento_dia: 0 },
    limites: { da_empresa: 'girassol', empresa: { dia: alvo, mes: 30000 }, agentes: { Alfa: { dia: alvo, mes: 30000 } } },
    consumo: { da_empresa: 'girassol', coletado_em: AG, empresa: { dia: 8, mes: 8 }, agentes: { Alfa: { dia: 8, mes: 8 } } } });
  (async () => {
    const g = await G.conferir(ent(pr));
    assert.deepStrictEqual([g.decisao, g.propostas[0].ads_dia], ['ACEITA', alvo]);
    const semG = Object.assign({}, pr, { propostas: pr.propostas.map((p) => Object.assign({}, p, { gasto_hoje: null })) });
    const g2 = await G.conferir(Object.assign(ent(semG), { rodada: 'sem-gasto' }));
    assert.strictEqual(g2.decisao, 'CONTER', 'sem o gasto de hoje, o orçamento inteiro conta e passa do teto');
    fs.rmSync(dir, { recursive: true, force: true });
  })().catch((e) => { console.error('FALHOU (07 integrado):', e && e.stack || e); process.exit(1); });

  /* 5.1 — o teste de lançamento aberto continua mandando com venda ORGÂNICA: perda R$ 25 gasta, 50 cliques, 0 venda paga,
     1 venda orgânica (R$ 100, custo R$ 60) → PAUSAR, não REVISAR com R$ 5/dia */
  const T51 = { autorizado_ate: '2026-12-31', teto_dia: 5, perda_maxima: 25, cliques_max: 50 };
  const org = { unidades: 1, receita: 100, pedidos: 1, custos: 60, base_mc: 15, pedidos_ads: 0, unidades_ads: 0, receita_ads: 0, visitas: 200, orcamento_atual: 5 };
  const p51 = um(linha('L1', Object.assign({}, org, { ads: 25, cliques: 50, lancamento: T51 })), {}, { agora: AG });
  assert.deepStrictEqual([p51.acao, p51.codigo, p51.ads_dia], ['PAUSAR', 'TESTE_PERDA_MAXIMA', 0]);
  const c51 = um(linha('L1', Object.assign({}, org, { ads: 20, cliques: 50, lancamento: T51 })), {}, { agora: AG });
  assert.deepStrictEqual([c51.acao, c51.codigo, c51.ads_dia], ['PAUSAR', 'TESTE_SEM_VENDA', 0]);
  /* com venda PAGA, os cliques não param o teste, mas a perda máxima sim */
  const pago = um(linha('L1', Object.assign({}, org, { ads: 20, cliques: 60, pedidos_ads: 1, unidades_ads: 1, receita_ads: 100, lancamento: T51 })), {}, { agora: AG });
  assert.strictEqual(pago.codigo === 'TESTE_SEM_VENDA', false);
  const pagoPerda = um(linha('L1', Object.assign({}, org, { ads: 25, cliques: 60, pedidos_ads: 1, unidades_ads: 1, receita_ads: 100, lancamento: T51 })), {}, { agora: AG });
  assert.deepStrictEqual([pagoPerda.acao, pagoPerda.codigo], ['PAUSAR', 'TESTE_PERDA_MAXIMA']);
  /* teste vencido: volta à regra de sempre (com venda orgânica, a situação normal decide) */
  const venc = um(linha('L1', Object.assign({}, org, { ads: 25, cliques: 50, lancamento: Object.assign({}, T51, { autorizado_ate: '2026-12-01' }) })), {}, { agora: AG });
  assert.notStrictEqual(venc.codigo, 'TESTE_PERDA_MAXIMA');

  /* (Codex #1318) o teste aberto não desliga as outras proteções do produto com histórico: 60 vendidos em 30 dias, 1 em
     estoque, reposição em 10 dias, teto do teste R$ 20 → ruptura, sem verba nova; e a margem abaixo do piso pausa */
  const TL = { autorizado_ate: '2026-12-31', teto_dia: 20, perda_maxima: 5000, cliques_max: 5000 };
  const pf = (m) => { const q = O.planejar({ empresa: 'girassol', linhas: [linha('L', m)], limites: [limite()], agora: AG }).propostas[0]; return q.acao + ':' + q.codigo + ':' + q.ads_dia; };
  assert.strictEqual(pf({ estoque: 1, lancamento: TL }), 'SEM_EXPANSAO:RUPTURA:10');
  assert.strictEqual(pf({ ads: 2000, lancamento: TL }), 'PAUSAR:ABAIXO_DO_PISO:0');
  /* margem da venda paga desconhecida (sem `unidades_ads`): o teste não ganha verba nova */
  assert.strictEqual(pf({ unidades_ads: undefined, lancamento: TL }), 'SEM_EXPANSAO:MARGEM_PAGA_DESCONHECIDA:10');
  /* amostra paga pequena não barra o teste (é pra isso que ele existe) */
  assert.strictEqual(pf({ pedidos_ads: 2, unidades_ads: 2, receita_ads: 200, cliques: 40, ads: 20, lancamento: TL }), 'AUMENTAR:TESTE_AUTORIZADO:20');

  /* 09 / 5.4 — linha travada pelo chamador: fica com o que tem e a verba vai pros próximos da fila */
  const tres = (trava) => plano([linha('S1', trava ? { travar_expansao: 'o preço muda neste ciclo' } : {}), linha('S2', { ads: 330 }), linha('S3', { ads: 360 })], { dia: 20, mes: 600 });
  const solto = tres(false), preso = tres(true);
  assert.deepStrictEqual(porSku(solto), { S1: 'AUMENTAR:OK:18', S2: 'AUMENTAR:OK:18', S3: 'AUMENTAR:AUMENTO_LIMITADO:14' });
  assert.deepStrictEqual(porSku(preso), { S1: 'SEM_EXPANSAO:EXPANSAO_TRAVADA:10', S2: 'AUMENTAR:OK:18', S3: 'AUMENTAR:OK:18' });
  assert.deepStrictEqual([preso.carteira.aumentos, preso.carteira.ociosa, preso.carteira.total], [16, 4, 46]);
  assert.throws(() => plano([linha('S1', { travar_expansao: '  ' })]), /travar_expansao/);
  /* o lançamento travado também não ganha verba nova */
  const lt = um(linha('L1', Object.assign({}, org, { ads: 0, cliques: 0, orcamento_atual: 2, lancamento: T51, travar_expansao: 'anúncio pausado' })), {}, { agora: AG });
  assert.deepStrictEqual([lt.acao, lt.ads_dia], ['SEM_EXPANSAO', 2]);
}

console.log('ok — otimizador de Ads: as contas do pacote, a mesma resposta em 100 ordens, verba nova zerada sem pausar lucrativa, ordem pelo retorno com desempate pelo SKU, verba parada, concentração, teto do agente, freio, controle e cada motivo de pausa/revisão; e os critérios da revisão do ChatGPT (margem da venda paga, verba adicional e totais, lançamento com teste autorizado)');
