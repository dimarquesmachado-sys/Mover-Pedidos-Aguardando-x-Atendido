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

fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok — vendedor piloto: os 12 cenários do dono com a decisão esperada, a carteira de 10 com os 14 campos, "não é possível estimar" onde não há como, a mesma resposta em 50 ordens, Ads sem gasto em dobro e o pote experimental pela ordem do SKU');
