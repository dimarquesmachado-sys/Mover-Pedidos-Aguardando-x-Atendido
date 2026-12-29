'use strict';
/* Teste do Vendedor Piloto 01 (lib/vendedor-piloto.js, 13/12/2026) — a PROVA DE INTELIGÊNCIA pedida pelo dono:
   "Criar cenários específicos para verificar se ele sabe: quando aumentar publicidade … quando não fazer absolutamente
   nada". Cada um dos 12 cenários (scripts/fixtures/vendedor-piloto/cenarios.json, dados fictícios) tem a decisão
   esperada; se o vendedor errar, o teste falha. E a carteira de 10 produtos (3 A, 3 B, 3 C, 1 novo): todo cartão com os
   14 campos, "não é possível estimar" onde não há como, a mesma resposta em qualquer ordem, e o Ads sem gasto em dobro. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const V = require('../lib/vendedor-piloto');
const CFG = require('../lib/agente-preco-config');

const FIX = require(path.join(__dirname, 'fixtures', 'vendedor-piloto', 'cenarios.json'));
const AGORA = Date.parse('2026-12-13T15:00:00Z');
const copia = (x) => JSON.parse(JSON.stringify(x));

/* tarifa, frete e imposto FICTÍCIOS (o mesmo módulo da rodada de demonstração) — a margem é a peça de produção */
const { medirMargem } = require('./fixtures/vendedor-piloto/tarifa-ficticia');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-piloto-'));
const SKUS = FIX.cenarios.map((c) => c.ficha.sku).concat(FIX.carteira.map((f) => f.sku), ['N8', 'N9']);
fs.writeFileSync(path.join(tmp, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples',
  piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }));
const CONF = CFG.carregar(tmp, { empresa: 'girassol', env: {} });
assert.strictEqual(CONF.modo_efetivo, 'sombra', JSON.stringify(CONF.erros));

const ADS = { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 };
const EXP = { teto_dia: 10, teto_total: 150, prazo_dias: 14, cliques_max: 300, teto_carteira: 300 };
const roda = (fichas, extra) => V.analisar(Object.assign({ empresa: 'girassol', config: CONF, fichas, medirMargem, ads_limite: ADS, experimental: EXP,
  historico: [], acoes_hoje: 0, agora: AGORA }, extra || {}));

const CAMPOS = ['diagnostico', 'problemas', 'oportunidades', 'estrategia', 'justificativa', 'preco', 'ads', 'margem',
  'contribuicao_adicional', 'risco', 'confianca', 'prazo_avaliacao_dias', 'condicao_parada', 'gaiola'];

/* ═══ A — os 12 cenários: cada um com a decisão esperada ═══ */
assert.strictEqual(FIX.cenarios.length, 12);
for (const c of FIX.cenarios) {
  const r = roda([copia(c.ficha)], c.ads_limite ? { ads_limite: c.ads_limite } : {});
  const card = r.cartoes[0];
  assert.strictEqual(card.estrategia, c.esperado.estrategia, c.nome + ' → ' + card.estrategia + ' (' + card.estrategia_texto + ')');
  for (const [k, v] of Object.entries(c.esperado.acoes || {})) assert.strictEqual(card.acoes[k], v, c.nome + ' / ação ' + k);
  if (c.esperado.gaiola_preco) assert.strictEqual(card.gaiola.preco && card.gaiola.preco.codigo, c.esperado.gaiola_preco, c.nome);
  assert.ok(card.justificativa.length >= 1, c.nome + ': sem justificativa');
  assert.strictEqual(card.executado, false);
}

/* os números de alguns cenários, conferidos à mão (margem medida: 120 − 50 − 15,60 − 18 − 7,20 = 29,20) */
{
  const nada = roda([copia(FIX.cenarios[11].ficha)]).cartoes[0];
  assert.deepStrictEqual([nada.margem.atual.un, nada.contribuicao_adicional.valor_mes, nada.risco.perda_maxima_mes, nada.preco.sugerido], [29.2, 0, 0, 120]);
  /* subir 3% (123,60): nada de número inventado na contribuição — só "se as vendas ficassem iguais" */
  const sobe = roda([copia(FIX.cenarios[4].ficha)]).cartoes[0];
  assert.strictEqual(sobe.preco.sugerido, 123.6);
  assert.strictEqual(sobe.contribuicao_adicional.valor_mes, null);
  assert.ok(sobe.contribuicao_adicional.texto.startsWith(V.NAO_ESTIMA));
  assert.ok(sobe.contribuicao_adicional.se_vendas_iguais > 0);
  /* promoção a R$ 110: margem 110 − 50 − 14,30 − 18 − 6,60 = 21,10; o risco é a margem a menos se não vender mais */
  const promo = roda([copia(FIX.cenarios[6].ficha)]).cartoes[0];
  assert.deepStrictEqual([promo.preco.sugerido, promo.margem.projetada.un, promo.risco.perda_maxima_mes], [110, 21.1, 486]);
  /* verba experimental: pedida ao dono, com teto, prazo, cliques e parada */
  const novo = roda([copia(FIX.cenarios[9].ficha)]).cartoes[0];
  assert.deepStrictEqual([novo.gaiola.experimental.codigo, novo.ads.sugerido, novo.risco.perda_maxima_mes, novo.prazo_avaliacao_dias], ['PRECISA_APROVACAO_DO_DONO', 10, 150, 14]);
  assert.ok(/300 cliques sem venda/.test(novo.condicao_parada));
  /* sem os limites da verba experimental definidos, o vendedor pede — mas não inventa valor */
  const semLim = V.analisar({ empresa: 'girassol', config: CONF, fichas: [copia(FIX.cenarios[9].ficha)], medirMargem, ads_limite: ADS, agora: AGORA }).cartoes[0];
  assert.deepStrictEqual([semLim.estrategia, semLim.gaiola.experimental.codigo, semLim.ads.sugerido], ['VERBA_EXPERIMENTAL', 'SEM_LIMITES_DEFINIDOS', 0]);
  /* faltam dados: diz o quê, não estima nada, não propõe nada */
  const falta = roda([copia(FIX.cenarios[10].ficha)]).cartoes[0];
  assert.ok(falta.problemas[0].includes('margem: custo'), falta.problemas[0]);
  assert.deepStrictEqual([falta.contribuicao_adicional.valor_mes, falta.confianca.nivel, falta.preco.sugerido], [null, 'nenhuma', 120]);
  /* a importação que chega dentro da reposição conta: 20 em estoque (10 dias) + 80 chegando em 8 dias = 50 dias de
     cobertura, sem buraco até a chegada */
  const imp = roda([Object.assign(copia(FIX.cenarios[7].ficha), { promocao: null, importacao: { unidades: 80, chega_em_dias: 8 } })]).cartoes[0];
  assert.strictEqual(imp.estrategia, 'NADA_A_FAZER', imp.estrategia_texto);
  /* (Codex #1302) mas se o físico não chega até a importação (10 dias de estoque, ela chega em 15), é ruptura */
  const buraco = roda([Object.assign(copia(FIX.cenarios[7].ficha), { promocao: null, importacao: { unidades: 80, chega_em_dias: 15 } })]).cartoes[0];
  assert.strictEqual(buraco.estrategia, 'PRESERVAR_ESTOQUE', buraco.estrategia_texto);
  assert.ok(/chega em 15 \(a importação\)/.test(buraco.problemas[0]), buraco.problemas[0]);
  /* promoção que fura o piso: não participa, e diz por quê */
  const ruim = roda([Object.assign(copia(FIX.cenarios[11].ficha), { promocao: { preco: 85 } })]).cartoes[0];
  assert.deepStrictEqual([ruim.estrategia, ruim.acoes.promocao, ruim.gaiola.promocao.codigo], ['NADA_A_FAZER', 'NAO_PARTICIPAR', 'ABAIXO_DO_PISO']);
  /* anúncio com automatização de preço do ML: a gaiola barra a mudança, o vendedor não insiste */
  const auto = roda([Object.assign(copia(FIX.cenarios[8].ficha), { anuncio_info: { status: 'active', automatizado: true, promocao_ativa: false } })]).cartoes[0];
  assert.deepStrictEqual([auto.estrategia, auto.gaiola.preco.codigo, auto.preco.sugerido], ['EVITAR_BAIXAR', 'AUTOMATIZACAO_ML', 120]);
}

/* ═══ B — a carteira de 10 (3 A, 3 B, 3 C, 1 novo) ═══ */
{
  const curvas = FIX.carteira.map((f) => f.curva).sort();
  assert.deepStrictEqual(curvas, ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'C', 'NOVO']);
  const ref = roda(copia(FIX.carteira));
  assert.strictEqual(ref.cartoes.length, 10);
  for (const c of ref.cartoes) {
    for (const k of CAMPOS) assert.ok(c[k] !== undefined && c[k] !== '', c.sku + ': campo ' + k + ' vazio');
    assert.ok(V.ESTRATEGIAS.includes(c.estrategia), c.sku);
    /* número só onde é exato; onde não é, o texto diz */
    if (c.contribuicao_adicional.valor_mes == null) assert.ok(c.contribuicao_adicional.texto.startsWith(V.NAO_ESTIMA), c.sku);
    else assert.strictEqual(c.contribuicao_adicional.valor_mes, 0, c.sku + ': contribuição com número que não é "nada muda"');
  }
  const por = Object.fromEntries(ref.cartoes.map((c) => [c.sku, c.estrategia]));
  assert.deepStrictEqual(por, {
    A1: 'AUMENTAR_ADS', A2: 'PRESERVAR_ESTOQUE', A3: 'SUBIR_PRECO', B1: 'CORTAR_DESPERDICIO', B2: 'PARTICIPAR_PROMOCAO',
    B3: 'FALTAM_DADOS', C1: 'ACELERAR_GIRO', C2: 'EVITAR_BAIXAR', C3: 'NADA_A_FAZER', N1: 'VERBA_EXPERIMENTAL',
  });

  /* a ordem dos produtos não influencia: 50 embaralhamentos, a mesma resposta */
  let semente = 21;
  const sorteio = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
  for (let i = 0; i < 50; i++) {
    const lista = copia(FIX.carteira);
    for (let j = lista.length - 1; j > 0; j--) { const k = Math.floor(sorteio() * (j + 1)); [lista[j], lista[k]] = [lista[k], lista[j]]; }
    assert.deepStrictEqual(roda(lista), ref, 'embaralhamento ' + i);
  }

  /* sem gasto em dobro: o Ads proposto aos produtos do otimizador é o total do plano dele, e a verba experimental sai
     de um pote separado que não passa do teto da carteira */
  const doOtimizador = ref.cartoes.filter((c) => c.gaiola.ads && c.gaiola.ads.acao);
  const soma = Math.round(doOtimizador.reduce((t, c) => t + (c.gaiola.ads.revalidado ? c.gaiola.ads.revalidado.otimizador_sugeriu : c.ads.sugerido) * 100, 0)) / 100;
  assert.strictEqual(soma, ref.ads.plano.total, 'o que o otimizador sugeriu fecha com o total dele');
  assert.ok(doOtimizador.every((c) => c.ads.sugerido <= (c.gaiola.ads.revalidado ? c.gaiola.ads.revalidado.otimizador_sugeriu : c.ads.sugerido)), 'o preço final só tira verba, nunca põe');
  assert.ok(ref.experimental.comprometido <= ref.experimental.pote);
  /* dois lançamentos com pote pra um só: o segundo (pela ordem do SKU) fica na fila — nunca a ordem de chegada */
  const dois = (ordem) => roda(ordem.map((s) => Object.assign(copia(FIX.cenarios[9].ficha), { sku: s, anuncio: 'MLB' + s })), { experimental: Object.assign({}, EXP, { teto_carteira: 150 }) });
  for (const ordem of [['N8', 'N9'], ['N9', 'N8']]) {
    assert.deepStrictEqual(dois(ordem).cartoes.map((c) => c.sku + ':' + c.gaiola.experimental.codigo), ['N8:PRECISA_APROVACAO_DO_DONO', 'N9:POTE_ESGOTADO']);
  }
}

/* ═══ C — o que não se negocia ═══ */
{
  assert.throws(() => V.analisar({ empresa: 'girassol', config: { ok: false }, fichas: [], medirMargem }), /configuração da empresa recusada/);
  assert.throws(() => V.analisar({ empresa: 'girassol', config: CONF, fichas: [] }), /mede a margem/);
  assert.throws(() => V.analisar({ config: CONF, fichas: [], medirMargem }), /informe a empresa/);
  /* um produto sem dado não derruba os outros */
  const r = roda([copia(FIX.cenarios[10].ficha), copia(FIX.cenarios[11].ficha)]);
  assert.deepStrictEqual(r.cartoes.map((c) => c.estrategia), ['FALTAM_DADOS', 'NADA_A_FAZER']);
  /* sem limite de Ads informado, ninguém ganha verba nova (o padrão é zero, nunca "à vontade") */
  const semLimite = V.analisar({ empresa: 'girassol', config: CONF, fichas: [copia(FIX.cenarios[0].ficha)], medirMargem, agora: AGORA }).cartoes[0];
  assert.deepStrictEqual([semLimite.estrategia, semLimite.ads.sugerido], ['MANTER_CAMPANHA', 10]);
}

/* ═══ D — a revisão do Codex no #1302 ═══ */
{
  const C01 = () => copia(FIX.cenarios[0].ficha);
  /* 1. promoção a R$ 100 + Ads: margem 100 − 50 − 13 − 18 − 6 = 13, piso 10 → folga 3 por pedido pago; 50 pedidos pagos
        em 30 dias → aguenta R$ 5/dia. O Ads não expande com o preço mudando, e cai pro que a margem nova aguenta */
  const pr = roda([Object.assign(C01(), { promocao: { preco: 100 } })]).cartoes[0];
  assert.deepStrictEqual([pr.estrategia, pr.acoes.ads, pr.ads.sugerido, pr.gaiola.ads.revalidado && pr.gaiola.ads.revalidado.aguenta_por_dia], ['PARTICIPAR_PROMOCAO', 'REDUZIR', 5, 5]);
  /* 2. preço barrado (automação) + Ads a mais: a contribuição não é mais "exata", o risco soma o Ads, a parada fala dele */
  const ev = roda([Object.assign(C01(), { estoque: { galpao: 400, full: 0 }, anuncio_info: { status: 'active', automatizado: true, promocao_ativa: false } })]).cartoes[0];
  assert.deepStrictEqual([ev.estrategia, ev.acoes.ads, ev.contribuicao_adicional.valor_mes], ['EVITAR_BAIXAR', 'AUMENTAR', null]);
  assert.strictEqual(ev.risco.perda_maxima_mes, Math.round((ev.ads.sugerido - ev.ads.atual) * 30 * 100) / 100);
  assert.ok(/^Ads: voltar ao orçamento de hoje/.test(ev.condicao_parada), ev.condicao_parada);
  assert.ok(ev.prazo_avaliacao_dias >= 21, 'o prazo cobre a avaliação do Ads (14 dias de atribuição + 7)');
  /* 3. verba experimental com limite faltando: nada reservado, nada sugerido, nenhum "undefined" no texto */
  for (const falta of ['prazo_dias', 'cliques_max', 'teto_carteira']) {
    const exp = Object.assign({}, EXP); delete exp[falta];
    const r = roda([copia(FIX.cenarios[9].ficha)], { experimental: exp });
    const c = r.cartoes[0];
    assert.deepStrictEqual([c.gaiola.experimental.codigo, c.ads.sugerido, r.experimental.comprometido], ['SEM_LIMITES_DEFINIDOS', 0, 0], falta);
    assert.ok(!JSON.stringify(c).includes('undefined'), falta);
  }
  assert.strictEqual(roda([copia(FIX.cenarios[9].ficha)], { experimental: Object.assign({}, EXP, { teto_dia: -1 }) }).cartoes[0].gaiola.experimental.codigo, 'SEM_LIMITES_DEFINIDOS');
  /* 4. o teto de mudanças do dia vale pra carteira: com 1 por dia, só a primeira (pela ordem do SKU) muda o preço */
  const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-piloto-teto-'));
  fs.writeFileSync(path.join(tmp1, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60, acoes_max_dia: 1 }));
  const conf1 = CFG.carregar(tmp1, { empresa: 'girassol', env: {} });
  for (const lista of [[copia(FIX.cenarios[4].ficha), copia(FIX.cenarios[8].ficha)], [copia(FIX.cenarios[8].ficha), copia(FIX.cenarios[4].ficha)]]) {
    const r = roda(lista, { config: conf1 });
    assert.deepStrictEqual(r.cartoes.map((c) => c.sku + ':' + c.acoes.preco + ':' + (c.gaiola.preco && c.gaiola.preco.codigo)), ['C05:SUBIR:OK', 'C09:MANTER:TETO_DIA']);
  }
  /* sem a contagem do dia nem o histórico, a gaiola diz "não sei" — nunca vira zero */
  const naoSei = V.analisar({ empresa: 'girassol', config: CONF, fichas: [copia(FIX.cenarios[4].ficha)], medirMargem, ads_limite: ADS, agora: AGORA }).cartoes[0];
  assert.deepStrictEqual([naoSei.acoes.preco, naoSei.gaiola.preco.codigo], ['MANTER', 'NAO_SEI_HISTORICO']);
  const naoSeiDia = V.analisar({ empresa: 'girassol', config: CONF, fichas: [copia(FIX.cenarios[4].ficha)], medirMargem, ads_limite: ADS, historico: [], agora: AGORA }).cartoes[0];
  assert.deepStrictEqual([naoSeiDia.acoes.preco, naoSeiDia.gaiola.preco.codigo], ['MANTER', 'NAO_SEI_TETO_DIA']);
  fs.rmSync(tmp1, { recursive: true, force: true });
  /* 5. a configuração de OUTRA empresa não julga esta */
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-piloto-amb-'));
  fs.writeFileSync(path.join(tmp2, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'amb', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }));
  const amb = CFG.carregar(tmp2, { empresa: 'amb', env: {} });
  assert.strictEqual(amb.modo_efetivo, 'sombra');
  assert.throws(() => roda([C01()], { config: amb }), /configuração é de outra empresa \(ambtotal\)/);
  assert.strictEqual(roda([C01()], { config: amb, empresa: 'ambtotal' }).cartoes.length, 1, 'a mesma configuração vale pra AMB');
  fs.rmSync(tmp2, { recursive: true, force: true });
  /* 6. sem estoque físico, Ads não sobe só porque uma importação vem aí (nada pra vender por 29 dias) */
  const semFisico = roda([Object.assign(C01(), { estoque: { galpao: 0, full: 0 }, importacao: { unidades: 120, chega_em_dias: 29 } })]).cartoes[0];
  assert.deepStrictEqual([semFisico.acoes.ads, semFisico.ads.sugerido <= semFisico.ads.atual], ['PAUSAR', true]);
  assert.notStrictEqual(semFisico.estrategia, 'AUMENTAR_ADS');
  /* 7. o freio do dono e o modo desligado: nenhuma recomendação sai */
  const freada = roda([C01()], { env: { AGENTES_PRECO_DESLIGAR: '1' } });
  assert.deepStrictEqual([freada.rodou, freada.cartoes.length], [false, 0]);
  const desligada = roda([C01()], { config: CFG.carregar(tmp, { empresa: 'girassol', env: { AGENTES_PRECO_DESLIGAR: '1' } }) });
  assert.deepStrictEqual([desligada.rodou, desligada.cartoes.length], [false, 0]);
  /* 8. a carteira de Ads não fechou (janelas misturadas): todos os que dependiam dela viram "não sei", não "nada a fazer" */
  const C02 = copia(FIX.cenarios[1].ficha); C02.vendas.dias = 29;
  const mist = roda([C01(), C02]);
  assert.deepStrictEqual(mist.cartoes.map((c) => c.estrategia), ['FALTAM_DADOS', 'FALTAM_DADOS']);
  assert.ok(mist.cartoes.every((c) => /ciclos ou janelas misturados/.test(c.problemas[0]) && c.risco.perda_maxima_mes == null), JSON.stringify(mist.cartoes[0].problemas));
  /* 9. SKU fora da lista liberada: nenhuma recomendação, e não entra na verba da carteira */
  const tmp3 = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-piloto-escopo-'));
  fs.writeFileSync(path.join(tmp3, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS.filter((k) => k !== 'C01'), prazo_dias_padrao: 60 }));
  const fora = roda([C01(), copia(FIX.cenarios[1].ficha)], { config: CFG.carregar(tmp3, { empresa: 'girassol', env: {} }) });
  const c1 = fora.cartoes.find((c) => c.sku === 'C01');
  assert.deepStrictEqual([c1.estrategia, c1.ads.sugerido, c1.acoes.ads], ['FORA_DA_LISTA', 10, 'MANTER']);
  assert.strictEqual(fora.ads.plano.total, fora.cartoes.find((c) => c.sku === 'C02').ads.sugerido, 'só o C02 (liberado) entrou na carteira de Ads');
  fs.rmSync(tmp3, { recursive: true, force: true });
  /* 10. piso da empresa abaixo de 10% é válido: a análise roda, e o Ads usa o mínimo do pacote (10%) */
  const tmp4 = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-piloto-piso5-'));
  fs.writeFileSync(path.join(tmp4, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 5, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }));
  const p5 = roda([C01()], { config: CFG.carregar(tmp4, { empresa: 'girassol', env: {} }) }).cartoes[0];
  assert.deepStrictEqual([p5.estrategia, p5.gaiola.ads && p5.gaiola.ads.codigo], ['AUMENTAR_ADS', 'OK']);
  /* 11. piso pós-Ads de 20%: R$ 21,49/dia deixaria 15,38%; cabe (1.752 − 20% de 7.200) ÷ 30 = R$ 10,40/dia */
  fs.writeFileSync(path.join(tmp4, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, piso_pos_ads_pct: 20, skus: SKUS, prazo_dias_padrao: 60 }));
  const pos = roda([C01()], { config: CFG.carregar(tmp4, { empresa: 'girassol', env: {} }) }).cartoes[0];
  assert.deepStrictEqual([pos.ads.sugerido, pos.acoes.ads, pos.gaiola.ads.pos_ads && pos.gaiola.ads.pos_ads.cabe_por_dia], [10.4, 'AUMENTAR', 10.4]);
  assert.ok((29.2 * 60 - pos.ads.sugerido * 30) / 7200 >= 0.20, 'a margem do mês depois do Ads fica no piso');
  /* com 30% nem o orçamento de hoje cabe (1.752 < 30% de 7.200): o aumento vira corte, e a manchete diz isso */
  fs.writeFileSync(path.join(tmp4, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, piso_pos_ads_pct: 30, skus: SKUS, prazo_dias_padrao: 60 }));
  const pos30 = roda([C01()], { config: CFG.carregar(tmp4, { empresa: 'girassol', env: {} }) }).cartoes[0];
  assert.deepStrictEqual([pos30.estrategia, pos30.acoes.ads, pos30.ads.sugerido], ['REDUZIR_ADS', 'REDUZIR', 0]);
  /* 12. promoção que fura o piso PÓS-ADS (20%): R$ 110 deixa 19,18%, mesmo sem campanha → não participa */
  fs.writeFileSync(path.join(tmp4, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, piso_pos_ads_pct: 20, skus: SKUS, prazo_dias_padrao: 60 }));
  const promoPos = roda([copia(FIX.cenarios[6].ficha)], { config: CFG.carregar(tmp4, { empresa: 'girassol', env: {} }) }).cartoes[0];
  assert.deepStrictEqual([promoPos.estrategia, promoPos.acoes.promocao, promoPos.gaiola.promocao.codigo, promoPos.gaiola.promocao.pos_ads_pct], ['NADA_A_FAZER', 'NAO_PARTICIPAR', 'ABAIXO_DO_PISO_POS_ADS', 19.18]);
  fs.rmSync(tmp4, { recursive: true, force: true });
  /* 13. campanha sem o orçamento de hoje: não sei — nada de "R$ 0" inventado */
  const semOrc = C01(); delete semOrc.ads.orcamento_dia;
  const so = roda([semOrc]).cartoes[0];
  assert.deepStrictEqual([so.estrategia, so.problemas[0]], ['FALTAM_DADOS', 'faltam: Ads: orçamento de hoje']);
  /* 14. uma ficha com Ads que o otimizador recusa (gasto com 3 casas decimais) vira "não sei" só pra ela; a outra segue */
  const ruimAds = Object.assign(copia(FIX.cenarios[11].ficha), { sku: 'C11', anuncio: 'MLBC11', custo_un: 50, ads: { orcamento_dia: 5, gasto: 100.123, pedidos: 10, unidades: 10, receita: 1200, cliques: 400 } });
  const iso = roda([ruimAds, C01()]);
  assert.deepStrictEqual(iso.cartoes.map((c) => c.sku + ':' + c.estrategia), ['C01:AUMENTAR_ADS', 'C11:FALTAM_DADOS']);
  assert.ok(/dados de Ads/.test(iso.cartoes[1].problemas[0]), iso.cartoes[1].problemas[0]);
}

/* ═══ E — a revisão do ChatGPT no #1301, no vendedor: sem as unidades reais do Ads, a campanha fica e não expande ═══ */
{
  const semUn = copia(FIX.cenarios[0].ficha); delete semUn.ads.unidades;
  const c = roda([semUn]).cartoes[0];
  assert.deepStrictEqual([c.estrategia, c.acoes.ads, c.gaiola.ads.codigo, c.ads.sugerido], ['MANTER_CAMPANHA', 'SEM_EXPANSAO', 'MARGEM_PAGA_DESCONHECIDA', 10]);
}

/* ═══ F — a rodada de demonstração (scripts/vendedor-piloto-rodada.js) roda e fecha a tabela dos 10 ═══ */
{
  const rodada = require('./vendedor-piloto-rodada');
  const r = rodada.rodar();
  const linhas = rodada.tabela(r).split('\n').filter((l) => /^\| [A-Z]\d /.test(l));
  assert.strictEqual(linhas.length, 10);
  assert.strictEqual(r.ads.sugerido, r.ads.plano.total, 'o proposto dos cartões (sem a experimental) é o total do otimizador');
  assert.ok(/sem teto total/.test(rodada.totais(r)));
}

/* ═══ E — a revisão consolidada do ChatGPT (14/12) ═══ */
{
  const cfgCom = (extra) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-gpt-'));
    fs.writeFileSync(path.join(d, CFG.ARQUIVO), JSON.stringify(Object.assign({ modo: 'sombra', empresa: 'girassol', regime: 'simples',
      piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }, extra)));
    const c = CFG.carregar(d, { empresa: 'girassol', env: {} });
    assert.strictEqual(c.ok, true, JSON.stringify(c.erros));
    return c;
  };
  const C = (i) => copia(FIX.cenarios[i].ficha);
  /* 09 — a verba que a decisão de preço libera vai pro próximo da fila: C01 e C02 entram em promoção (o Ads deles não
     expande), C03 recebe a verba; R$ 20 de verba nova, concentração 50% → A 10, B 10, C 20, total 40, ociosa 10 */
  {
    const mk = (sku, promo, ads) => { const f = C(0); f.sku = sku; f.anuncio = 'MLB' + sku; if (promo) f.promocao = C(6).promocao; if (ads) Object.assign(f.ads, ads); return f; };
    const r = roda([mk('C01', true), mk('C02', true, { gasto: 260 }), mk('C03', false, { gasto: 280 })], { ads_limite: { dia: 20, mes: 600, usado_dia: 0, usado_mes: 0, reservado: 0 } });
    const v = Object.fromEntries(r.cartoes.map((k) => [k.sku, k.estrategia + ':' + k.ads.sugerido]));
    assert.deepStrictEqual(v, { C01: 'PARTICIPAR_PROMOCAO:10', C02: 'PARTICIPAR_PROMOCAO:10', C03: 'AUMENTAR_ADS:20' });
    assert.deepStrictEqual(r.ads.final, { atual: 30, sugerido: 40, aumentos: 10, reducoes: 0, verba_nova: 20, ociosa: 10 });
    assert.strictEqual(r.cartoes[0].gaiola.ads.codigo, 'EXPANSAO_TRAVADA');
  }
  /* 5.2 — carteira em CONTROLE: o vendedor não propõe nada (nem o preço de C05, nem o Ads de C01) */
  {
    const r = V.analisar({ empresa: 'girassol', config: cfgCom({ estrategia: 'controle' }), fichas: [C(4), C(0)], medirMargem, ads_limite: ADS, historico: [], acoes_hoje: 0, agora: AGORA });
    assert.deepStrictEqual([r.rodou, r.cartoes.length], [false, 0]);
  }
  /* 5.3 — o cartão sai do valor FINAL: piso pós-Ads 18% → "aumentar pra R$ 15.2" (o otimizador propôs 21,49, guardado à
     parte); piso 21% sem verba nova → REDUZIR pra R$ 8, nunca "manter / nada muda" */
  {
    const ra = V.analisar({ empresa: 'girassol', config: cfgCom({ piso_pos_ads_pct: 18 }), fichas: [C(0)], medirMargem, ads_limite: ADS, historico: [], acoes_hoje: 0, agora: AGORA });
    const a = ra.cartoes[0];
    /* os totais da carteira saem do FINAL (R$ 5,20 a mais), não da proposta do otimizador (R$ 11,49) */
    assert.deepStrictEqual([ra.ads.plano.aumentos, ra.ads.final.aumentos, ra.ads.final.sugerido], [11.49, 5.2, 15.2]);
    assert.deepStrictEqual([a.estrategia, a.acoes.ads, a.ads.sugerido, a.ads.otimizador], ['AUMENTAR_ADS', 'AUMENTAR', 15.2, 21.49]);
    assert.ok(a.estrategia_texto.includes('15.2') && !a.estrategia_texto.includes('21.49'), a.estrategia_texto);
    assert.strictEqual(a.risco.perda_maxima_mes, 156);
    const b = V.analisar({ empresa: 'girassol', config: cfgCom({ piso_pos_ads_pct: 21 }), fichas: [C(0)], medirMargem, ads_limite: { dia: 0, mes: 0, usado_dia: 0, usado_mes: 0, reservado: 0 }, historico: [], acoes_hoje: 0, agora: AGORA }).cartoes[0];
    assert.deepStrictEqual([b.estrategia, b.acoes.ads, b.ads.sugerido], ['REDUZIR_ADS', 'REDUZIR', 8]);
    assert.ok(b.estrategia_texto.includes('R$ 8/dia'), b.estrategia_texto);
    assert.notStrictEqual(b.contribuicao_adicional.texto, 'nada muda');
    assert.strictEqual(b.contribuicao_adicional.economia_bruta_mes, 60);
  }
  /* 5.4 — anúncio sem situação conhecida não ganha verba nova; anúncio pausado não entra em promoção */
  {
    const semInfo = C(0); semInfo.anuncio_info = null;
    const k = roda([semInfo]).cartoes[0];
    assert.ok(k.ads.sugerido <= k.ads.atual && k.estrategia !== 'AUMENTAR_ADS', k.estrategia + ' ' + k.ads.sugerido);
    assert.ok(k.problemas.some((t) => /situação do anúncio é desconhecida/.test(t)));
    const pausado = C(6); pausado.anuncio_info = Object.assign({}, pausado.anuncio_info, { status: 'paused' });
    const p = roda([pausado]).cartoes[0];
    assert.notStrictEqual(p.estrategia, 'PARTICIPAR_PROMOCAO');
    assert.strictEqual(p.gaiola.promocao.codigo, 'ANUNCIO_INATIVO');
    assert.strictEqual(p.preco.sugerido, 120);
    /* o produto novo com anúncio desconhecido não pede verba experimental */
    const novo = C(9); novo.anuncio_info = null;
    assert.strictEqual(roda([novo]).cartoes[0].estrategia, 'NADA_A_FAZER');
  }
  /* 07 — o gasto de hoje da ficha chega na proposta do otimizador (e daí na gaiola) */
  {
    const f = C(0); f.ads.gasto_hoje = 7;
    const r = roda([f]);
    assert.strictEqual(r.cartoes[0].estrategia, 'AUMENTAR_ADS');
    assert.strictEqual(r.ads.plano_otimizador.propostas[0].gasto_hoje, 7);
    assert.strictEqual(roda([C(0)]).ads.plano_otimizador.propostas[0].gasto_hoje, null, 'sem o gasto, NÃO SEI (null), nunca zero');
  }
}

/* ═══ 28/12/2026 — a auditoria do Codex de dezembro (A139 a A143) ═══ */
{
  const C = (i, m) => Object.assign(copia(FIX.cenarios[i].ficha), m || {});
  const um = (f, extra) => roda([f], extra).cartoes[0];
  const comPiso = (pct) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-a139-')); fs.writeFileSync(path.join(d, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: pct, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 })); const c = CFG.carregar(d, { empresa: 'girassol', env: {} }); fs.rmSync(d, { recursive: true, force: true }); assert.ok(c.ok); return c; };
  /* A139 — o limite da verba não afrouxa o piso da empresa (nem troca o agente); se trouxer piso, só aperta */
  {
    const p40 = comPiso(40), ref = um(C(0), { config: p40 });
    assert.deepStrictEqual([ref.estrategia, ref.ads.sugerido], ['CORTAR_DESPERDICIO', 0]);
    for (const extra of [{ margem_pct: 0.10 }, { piso_reais: 1 }, { margem_pct: 0.10, piso_reais: 1, agente: 'Alfa' }]) { const k = um(C(0), { config: p40, ads_limite: Object.assign({}, ADS, extra) }); assert.deepStrictEqual([k.estrategia, k.ads.sugerido], ['CORTAR_DESPERDICIO', 0], JSON.stringify(extra)); }
    assert.strictEqual(um(C(0)).estrategia, 'AUMENTAR_ADS');
    for (const aperta of [{ margem_pct: 0.40 }, { piso_reais: 40 }]) assert.deepStrictEqual([um(C(0), { ads_limite: Object.assign({}, ADS, aperta) }).ads.sugerido], [0], 'o limite mais apertado vale: ' + JSON.stringify(aperta));
    /* os valores da verba, o teto do agente entre eles, continuam chegando */
    assert.strictEqual(um(C(0), { ads_limite: Object.assign({}, ADS, { teto_dia: 6 }) }).ads.sugerido, 6);
  }
  /* A140 — o produto novo com o teste rodando (C10: teto de R$ 150, 300 cliques, R$ 10 por dia) */
  {
    const ads = (m) => ({ ads: Object.assign({ orcamento_dia: 15, gasto: 140, cliques: 200, pedidos: 0, receita: 0, unidades: 0 }, m || {}) });
    const T = (m, extra) => um(C(9, ads(m)), extra), E20 = { experimental: Object.assign({}, EXP, { teto_dia: 20 }) };
    const v = (k) => [k.estrategia, k.ads.atual + '→' + k.ads.sugerido, k.acoes.ads, k.acoes.experimental, k.gaiola.experimental.codigo, k.risco.perda_maxima_mes];
    assert.deepStrictEqual(v(T({ cliques: 400 }, E20)), ['CORTAR_DESPERDICIO', '15→0', 'PAUSAR', 'PARAR', 'TESTE_SEM_VENDA', null], '400 cliques sem venda: para');
    assert.deepStrictEqual(v(T({ cliques: 300 }, E20)).slice(0, 2), ['CORTAR_DESPERDICIO', '15→0'], 'no limite exato também');
    assert.deepStrictEqual(v(T({ cliques: 400, pedidos: 5, unidades: 5 }, E20)), ['VERBA_EXPERIMENTAL', '15→10', 'REDUZIR', 'CONTINUAR', 'TESTE_EM_ANDAMENTO', 10], 'já vendeu: a parada dos cliques sem venda não vale, a do dinheiro sim');
    const cont = T({}, E20); assert.deepStrictEqual(v(cont), ['VERBA_EXPERIMENTAL', '15→10', 'REDUZIR', 'CONTINUAR', 'TESTE_EM_ANDAMENTO', 10], 'gastou 140 de 150: restam R$ 10, não um pedido novo de R$ 150');
    assert.ok(/já gastou R\$ 140 de R\$ 150, restam R\$ 10/.test(cont.estrategia_texto) && /já tem 200/.test(cont.condicao_parada), cont.estrategia_texto);
    assert.deepStrictEqual(v(T({ gasto: 20, orcamento_dia: 5 }, E20)), ['VERBA_EXPERIMENTAL', '5→5', 'MANTER', 'CONTINUAR', 'TESTE_EM_ANDAMENTO', 130], 'rodando com menos que o teto: não sobe sozinho');
    for (const gasto of [150, 151]) assert.deepStrictEqual(v(T({ gasto }))[4], 'TESTE_PERDA_MAXIMA', 'R$ ' + gasto);
    /* parada com saldo: retomar é pedido ao dono, só com o que resta; esgotada: não retomar */
    assert.deepStrictEqual(v(T({ orcamento_dia: 0, gasto: 145 })), ['VERBA_EXPERIMENTAL', '0→5', 'AUMENTAR', 'PEDIR_AO_DONO', 'PRECISA_APROVACAO_DO_DONO', 5]);
    assert.deepStrictEqual([T({ orcamento_dia: 0, gasto: 150 }).estrategia, T({ orcamento_dia: 0, gasto: 150 }).ads.sugerido], ['NADA_A_FAZER', 0]);
    /* anúncio pausado não retoma nem sobe; sem estoque ou sem margem, a campanha que roda para */
    const inativo = um(C(9, Object.assign(ads({ orcamento_dia: 0 }), { anuncio_info: { status: 'paused' } }))); assert.deepStrictEqual([inativo.ads.sugerido, inativo.problemas.some((t) => /o anúncio está paused/.test(t))], [0, true]);
    assert.deepStrictEqual(v(um(C(9, Object.assign(ads(), { estoque: { galpao: 0, full: 0 } })))).slice(0, 5), ['CORTAR_DESPERDICIO', '15→0', 'PAUSAR', 'PARAR', 'SEM_ESTOQUE']);
    assert.strictEqual(v(um(C(9, Object.assign(ads(), { custo_un: 110 }))))[4], 'ABAIXO_DO_PISO');
    /* sem os limites definidos o vendedor não inventa valor: diz que roda sem limite */
    const sem = T({}, { experimental: null }); assert.deepStrictEqual([sem.gaiola.experimental.codigo, sem.ads.sugerido, sem.risco.perda_maxima_mes], ['SEM_LIMITES_DEFINIDOS', 15, 450]); assert.ok(/sem limites definidos/.test(sem.estrategia_texto));
    /* falta número da campanha: não decidir */
    for (const k of ['orcamento_dia', 'gasto', 'cliques', 'pedidos']) { const f = T({ [k]: null }); assert.deepStrictEqual([f.estrategia, /Ads: /.test(f.problemas[0])], ['FALTAM_DADOS', true], k); }
    /* campanha criada e nunca ligada (tudo zero) é pedido novo, como sempre */
    assert.deepStrictEqual(v(T({ orcamento_dia: 0, gasto: 0, cliques: 0 })), ['VERBA_EXPERIMENTAL', '0→10', 'MANTER', 'PEDIR_AO_DONO', 'PRECISA_APROVACAO_DO_DONO', 150]);
    /* o pote (R$ 300 = dois testes): o que já roda ocupa primeiro, mesmo vindo depois na ordem do SKU */
    const novo = (sku, m) => Object.assign(C(9, m), { sku, anuncio: 'MLB' + sku });
    const r = roda([novo('C10'), novo('N8'), novo('N9', ads({ gasto: 20, orcamento_dia: 10 }))]);
    assert.deepStrictEqual(r.cartoes.map((k) => [k.sku, k.gaiola.experimental.codigo, k.ads.sugerido]), [['C10', 'PRECISA_APROVACAO_DO_DONO', 10], ['N8', 'POTE_ESGOTADO', 0], ['N9', 'TESTE_EM_ANDAMENTO', 10]]);
    assert.strictEqual(r.experimental.comprometido, 300);
    const cheio = roda([novo('N8', ads({ gasto: 20, orcamento_dia: 0 }))], { experimental: Object.assign({}, EXP, { teto_carteira: 100 }) }).cartoes[0]; assert.deepStrictEqual([cheio.gaiola.experimental.codigo, cheio.ads.sugerido], ['POTE_ESGOTADO', 0], 'sem pote não retoma');
  }
  /* (28/12, Codex #2437) a venda paga que custa mais que a margem dela (R$ 29,20) para o teste; e o cartão que continua diz essa parada */
  {
    const ads = (m) => ({ ads: Object.assign({ orcamento_dia: 10, gasto: 140, cliques: 200, pedidos: 0, receita: 0, unidades: 0 }, m || {}) });
    const T = (m, extra) => um(C(9, ads(m)), extra), cod = (k) => [k.estrategia, k.gaiola.experimental.codigo, k.ads.sugerido];
    const cara = T({ pedidos: 1, unidades: 1 }); assert.deepStrictEqual(cod(cara), ['CORTAR_DESPERDICIO', 'TESTE_VENDA_CARA', 0]); assert.ok(/custou R\$ 140 e a margem por unidade é R\$ 29\.2/.test(cara.estrategia_texto), cara.estrategia_texto);
    assert.deepStrictEqual(cod(T({ gasto: 29.2, pedidos: 1, unidades: 1 })), ['VERBA_EXPERIMENTAL', 'TESTE_EM_ANDAMENTO', 10], 'no limite exato continua');
    assert.deepStrictEqual(cod(T({ gasto: 29.21, pedidos: 1, unidades: null }))[1], 'TESTE_VENDA_CARA', 'um centavo acima para; sem as unidades, conta o pedido');
    assert.deepStrictEqual(cod(T({ gasto: 80, pedidos: 1, unidades: 3 }))[1], 'TESTE_EM_ANDAMENTO', 'um pedido de 3 unidades paga 3 margens');
    assert.deepStrictEqual(cod(T({ orcamento_dia: 0, pedidos: 1, unidades: 1 })), ['NADA_A_FAZER', 'TESTE_VENDA_CARA', 0], 'parada não retoma');
    assert.deepStrictEqual(cod(T({ pedidos: 1, unidades: 1 }, { experimental: null })), ['CORTAR_DESPERDICIO', 'TESTE_VENDA_CARA', 0], 'sem limites também');
    for (const [k, re] of [[T({}), /ou se o custo por venda paga passar da margem por unidade \(R\$ 29\.2\)$/], [T({ pedidos: 5, unidades: 5 }), /\(R\$ 29\.2; hoje R\$ 28\)$/], [T({}, { experimental: null }), /^definir os limites; até lá, parar se o custo por venda paga/]]) assert.ok(re.test(k.condicao_parada), k.condicao_parada);
  }
  /* (28/12, Codex #2437) o pote: a campanha parada que não volta ocupa só o que gastou; a que volta reserva o resto; a que roda, o teto inteiro até parar */
  {
    const ads = (m) => ({ ads: Object.assign({ orcamento_dia: 0, gasto: 20, cliques: 50, pedidos: 0, receita: 0, unidades: 0 }, m || {}) });
    const novo = (sku, m) => Object.assign(C(9, m), { sku, anuncio: 'MLB' + sku }), POTE = (n) => ({ experimental: Object.assign({}, EXP, { teto_carteira: n }) });
    const cods = (r) => r.cartoes.map((k) => k.gaiola.experimental && k.gaiola.experimental.codigo), SEM = { estoque: { galpao: 0, full: 0 } };
    const PEDE = 'PRECISA_APROVACAO_DO_DONO', FORA = 'POTE_ESGOTADO';
    const par = (m, pote) => { const r = roda([novo('C10', m), novo('N8'), novo('N9')], POTE(pote)); return cods(r).concat(r.experimental.comprometido); };
    assert.deepStrictEqual(par(Object.assign(ads(), SEM), 320), ['SEM_ESTOQUE', PEDE, PEDE, 320], 'sem estoque e parada: R$ 20 + dois testes de R$ 150');
    assert.deepStrictEqual(par(Object.assign(ads(), SEM), 319), ['SEM_ESTOQUE', PEDE, FORA, 170], 'o que já foi gasto não some do pote');
    assert.deepStrictEqual(par(Object.assign(ads({ orcamento_dia: 5 }), SEM), 320), ['SEM_ESTOQUE', PEDE, FORA, 300], 'ainda rodando: o teto fica reservado até parar de verdade');
    assert.deepStrictEqual(par(ads(), 320), [PEDE, PEDE, FORA, 300], 'dá pra retomar: reserva o resto do teto');
    assert.deepStrictEqual(par(Object.assign(ads(), { anuncio_info: { status: 'paused' } }), 320).slice(1), [PEDE, PEDE, 320], 'anúncio parado não retoma');
    assert.deepStrictEqual(par(ads({ gasto: 400, orcamento_dia: 5 }), 300), ['TESTE_PERDA_MAXIMA', FORA, FORA, 300], 'gastou mais que o pote inteiro: não sobra verba pra pedido novo');
    /* o produto sem dado pra julgar: a campanha dele que roda ocupa o teto; a parada, o que gastou; o gasto que não se sabe, o teto */
    const semCusto = (m) => Object.assign(ads(m), { custo_un: null });
    assert.deepStrictEqual([par(semCusto({ orcamento_dia: 5 }), 320), par(semCusto(), 320), par(semCusto({ gasto: null }), 320), par(semCusto({ orcamento_dia: null }), 320)].map((l) => l.slice(1)), [[PEDE, FORA, 300], [PEDE, PEDE, 320], [PEDE, FORA, 300], [PEDE, FORA, 300]]);
    /* rodando sem caber no pote: segue, sem subir, e o cartão diz */
    const dois = roda([novo('N8', ads({ orcamento_dia: 5 })), novo('N9', ads({ orcamento_dia: 5 }))], POTE(200)).cartoes; assert.deepStrictEqual(dois.map((k) => [k.gaiola.experimental.codigo, k.ads.sugerido, k.problemas.some((t) => /não cobre este teste/.test(t))]), [['TESTE_EM_ANDAMENTO', 5, false], [FORA, 5, true]]);
  }
  /* A141 — ficha que diz ser de outra empresa fica fora do cartão, da verba e dos totais; o apelido da mesma empresa vale */
  {
    const r = roda([C(0, { empresa: 'amb' }), C(4)]);
    assert.deepStrictEqual([r.cartoes.map((k) => k.sku), r.recusadas, r.ads.atual], [['C05'], [{ sku: 'C01', empresa: 'amb' }], roda([C(4)]).ads.atual]);
    assert.strictEqual(r.ads.plano_otimizador ? r.ads.plano_otimizador.propostas.some((p) => p.sku === 'C01') : false, false);
    assert.deepStrictEqual([roda([C(0, { empresa: 'gira' })]).cartoes.length, roda([C(0, { empresa: 'girassol' })]).recusadas, roda([C(0)]).recusadas, roda([C(0, { empresa: 'nao-existe' })]).cartoes.length], [1, [], [], 0]);
  }
  /* A142 — a medição que falha num produto (ou num preço) é daquele cartão; margem "ok" sem valor também não é margem */
  for (const [como, ruim] of [['lança', () => { throw new Error('caiu'); }], ['nulo', () => null], ['ok sem valor', (f, p) => ({ ok: true, preco: p })], ['promessa', () => Promise.resolve({})], ['recusa sem dizer', () => ({ ok: false })]]) {
    const r = roda([C(0), C(9)], { medirMargem: (f, p) => (f.sku === 'C10' ? ruim(f, p) : medirMargem(f, p)) });
    assert.deepStrictEqual(r.cartoes.map((k) => [k.sku, k.estrategia]), [['C01', 'AUMENTAR_ADS'], ['C10', 'FALTAM_DADOS']], como); assert.ok(/margem: /.test(r.cartoes[1].problemas[0]), como);
    /* só o preço da OFERTA não mede: o cartão sai, sem participar */
    const k = roda([C(6)], { medirMargem: (f, p) => (p === 110 ? ruim(f, p) : medirMargem(f, p)) }).cartoes[0]; assert.deepStrictEqual([k.estrategia === 'PARTICIPAR_PROMOCAO', k.gaiola.promocao.codigo, k.margem.atual.un], [false, 'MARGEM_DESCONHECIDA', 29.2], como);
    /* só o preço PROPOSTO não mede: a mudança de preço é adiada, o resto do cartão fica */
    const s = roda([C(4)], { medirMargem: (f, p) => (p === 123.6 ? ruim(f, p) : medirMargem(f, p)) }).cartoes[0]; assert.deepStrictEqual([s.preco.sugerido, s.gaiola.preco.codigo], [120, 'MARGEM_DESCONHECIDA'], como);
  }
  /* A143 — oferta que não baixa o preço de hoje não é desconto; e perda máxima nunca é negativa */
  {
    for (const preco of [140, 120]) { const k = um(C(6, { promocao: { preco, dias: 7 } })); assert.deepStrictEqual([k.estrategia === 'PARTICIPAR_PROMOCAO', k.gaiola.promocao.codigo, k.preco.sugerido, k.risco.perda_maxima_mes >= 0], [false, 'OFERTA_NAO_BAIXA_O_PRECO', 120, true], String(preco)); assert.ok(k.problemas.some((t) => /não é menor que o preço de hoje/.test(t))); }
    assert.strictEqual(um(C(6, { promocao: { preco: 119.99, dias: 7 } })).estrategia, 'PARTICIPAR_PROMOCAO');
    /* a oferta (R$ 110) que deixa MAIS margem que o preço de hoje (a tarifa mudou de faixa): perda zero, não negativa */
    const melhor = um(C(6), { medirMargem: (f, p) => (p === 110 ? { ok: true, preco: p, mc: 35, mc_pct: 31.8 } : medirMargem(f, p)) }); assert.deepStrictEqual([melhor.estrategia, melhor.risco.perda_maxima_mes], ['PARTICIPAR_PROMOCAO', 0]);
    const lento = FIX.cenarios.findIndex((c) => c.esperado.estrategia === 'ACELERAR_GIRO'); assert.ok(lento >= 0);
    const baixa = um(C(lento), { medirMargem: (f, p) => (p < f.preco ? { ok: true, preco: p, mc: 40, mc_pct: 34 } : medirMargem(f, p)) }); assert.deepStrictEqual([baixa.estrategia, baixa.risco.perda_maxima_mes], ['ACELERAR_GIRO', 0]);
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok — vendedor piloto: os 12 cenários do dono com a decisão esperada, a carteira de 10 com os 14 campos, "não é possível estimar" onde não há como, a mesma resposta em 50 ordens, Ads sem gasto em dobro e o pote experimental pela ordem do SKU');
