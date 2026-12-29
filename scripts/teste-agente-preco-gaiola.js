'use strict';
/* 13/12/2026 — AGENTES DE PREÇO: A CONFIGURAÇÃO, A MARGEM E A GAIOLA (docs/AGENTES-PRECO.md).
   O dono: "ter essa gaiola aí … Qualquer errinho aí gera prejuízo." Este teste exercita as peças DE PRODUÇÃO
   (lib/agente-preco-config, lib/agente-preco-margem, lib/agente-preco-gaiola) e prova:
   A  a configuração: ausente = desligado; qualquer erro (piso sem escrever, número fora da faixa, campo desconhecido,
      arquivo de outra empresa, lista vazia) = recusada inteira e desligada — nunca "encostada" no limite; o freio da env;
   B  a margem: cada parcela tem que ter sido medida NESTE preço; faltou uma = sem margem (nunca zero); conta em centavos;
      a alíquota do mês com a mesma origem do dashboard (painel > apurada > não sei);
   C  a gaiola: CADA código da matriz de saídas sai de um caso daqui (a lista de códigos é conferida contra os casos — código
      novo sem caso derruba o teste), a decisão por modo, a exceção "abaixo do piso mas melhora" e o piso pós-Ads. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const CFG = require('../lib/agente-preco-config');
const MG = require('../lib/agente-preco-margem');
const G = require('../lib/agente-preco-gaiola');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agente-preco-gaiola-'));

/* ═══ A — a configuração ═══ */
const BOA = {
  modo: 'sombra', empresa: 'amb', regime: 'simples', piso_margem_pct: 12, piso_margem_rs: 5,
  skus: ['KP16', 'LX-80'], prazo_dias_padrao: 60,
};
{
  const v = CFG.validar(BOA, { empresa: 'ambtotal' });
  assert.deepStrictEqual(v.erros, []);
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual([v.cfg.empresa, v.cfg.variacao_max_pct, v.cfg.intervalo_min_horas, v.cfg.acoes_max_dia, v.cfg.folga_imposto_pp, v.cfg.canais, v.cfg.acoes, v.cfg.estrategia],
    ['ambtotal', 5, 24, 20, 0, ['mercado_livre'], ['preco'], 'cobertura'], 'os padrões de trava e o id canônico');
  assert.deepStrictEqual(CFG.validar(null, { empresa: 'amb' }), { ok: true, cfg: { modo: 'desligado' }, erros: [], origem: 'ausente' }, 'sem arquivo = desligado');
  assert.deepStrictEqual(CFG.validar({ modo: 'desligado' }, { empresa: 'amb' }).cfg, { modo: 'desligado' });

  const recusa = (mudar, trecho) => {
    const b = Object.assign({}, BOA, mudar);
    for (const k of Object.keys(mudar)) if (mudar[k] === undefined) delete b[k];
    const r = CFG.validar(b, { empresa: 'amb' });
    assert.strictEqual(r.ok, false, 'devia recusar: ' + JSON.stringify(mudar));
    assert.strictEqual(r.cfg, null, 'configuração recusada não devolve meia configuração');
    assert.ok(r.erros.some((e) => e.includes(trecho)), 'o erro diz o que foi: ' + trecho + ' em ' + JSON.stringify(r.erros));
  };
  recusa({ piso_margem_pct: undefined }, 'piso_margem_pct: obrigatório');
  recusa({ piso_margem_rs: undefined }, 'piso_margem_rs: obrigatório');
  recusa({ piso_margem_pct: 95 }, 'fora da faixa');
  recusa({ piso_margem_pct: '12' }, 'tem que ser número');
  recusa({ variacao_max_pct: 40 }, 'variacao_max_pct: 40 está fora da faixa');
  recusa({ intervalo_min_horas: 0 }, 'intervalo_min_horas');
  recusa({ acoes_max_dia: 2.5 }, 'inteiro');
  recusa({ modo: 'turbo' }, 'não é um modo conhecido');
  recusa({ regime: 'real' }, 'regime');
  recusa({ regime: 'presumido' }, 'folga_imposto_pp: obrigatório');
  recusa({ teto_receita_mes: 300000, regime: 'presumido', folga_imposto_pp: 1 }, 'teto de receita é trava do Simples');
  recusa({ skus: [] }, 'skus');
  recusa({ skus: ['KP16', ''] }, 'item vazio');
  recusa({ canais: ['amazon'] }, '"amazon" não é um valor conhecido');
  recusa({ acoes: ['promocao_entrar'] }, '"promocao_entrar" não é um valor conhecido');
  recusa({ estrategia: 'ia_livre' }, 'estrategia');
  recusa({ piso_margem: 12 }, 'piso_margem: campo desconhecido');
  recusa({ empresa: undefined }, 'tem que dizer de qual empresa');
  recusa({ empresa: 'girassol' }, 'está na pasta da "amb"');
  recusa({ empresa: 'acme' }, 'não é uma empresa do contrato');
  recusa({ prazo_dias_padrao: undefined }, 'a estratégia cobertura precisa do prazo');
  recusa({ prazo_por_sku: { OUTRO: 30 } }, 'não está na lista de skus');
  assert.strictEqual(CFG.validar(Object.assign({}, BOA, { prazo_dias_padrao: undefined, prazo_por_sku: { KP16: 30, 'LX-80': 180 } }), { empresa: 'amb' }).ok, true, 'prazo por SKU de todos dispensa o padrão');
  assert.strictEqual(CFG.validar(Object.assign({}, BOA, { regime: 'presumido', folga_imposto_pp: 0 }), { empresa: 'amb' }).ok, true, 'folga 0 ESCRITA vale no Presumido');
  const comTeto = CFG.validar(Object.assign({}, BOA, { teto_receita_mes: 380000 }), { empresa: 'amb' });
  assert.deepStrictEqual([comTeto.ok, comTeto.cfg.limiar_teto_pct], [true, 90]);

  /* o freio */
  assert.strictEqual(CFG.freado('amb', {}), false);
  for (const v of ['1', 'todas', 'TRUE']) assert.strictEqual(CFG.freado('girassol', { AGENTES_PRECO_DESLIGAR: v }), true, v);
  assert.strictEqual(CFG.freado('ambtotal', { AGENTES_PRECO_DESLIGAR: 'amb' }), true, 'apelido na lista freia o id canônico');
  assert.strictEqual(CFG.freado('amb', { AGENTES_PRECO_DESLIGAR: 'girassol, ambtotal' }), true);
  assert.strictEqual(CFG.freado('good', { AGENTES_PRECO_DESLIGAR: 'girassol,amb' }), false);

  /* carregar do disco */
  const d = path.join(tmp, 'amb'); fs.mkdirSync(d);
  assert.deepStrictEqual([CFG.carregar(d, { empresa: 'amb', env: {} }).modo_efetivo, CFG.carregar(d, { empresa: 'amb', env: {} }).desligado_por], ['desligado', 'sem configuração']);
  fs.writeFileSync(path.join(d, CFG.ARQUIVO), JSON.stringify(BOA));
  assert.strictEqual(CFG.carregar(d, { empresa: 'amb', env: {} }).modo_efetivo, 'sombra');
  const fr = CFG.carregar(d, { empresa: 'amb', env: { AGENTES_PRECO_DESLIGAR: 'amb' } });
  assert.deepStrictEqual([fr.modo_efetivo, fr.desligado_por, fr.ok], ['desligado', 'freio AGENTES_PRECO_DESLIGAR', true]);
  fs.writeFileSync(path.join(d, CFG.ARQUIVO), '{"modo": "sombra", ');
  const quebrado = CFG.carregar(d, { empresa: 'amb', env: {} });
  assert.deepStrictEqual([quebrado.ok, quebrado.modo_efetivo, quebrado.desligado_por], [false, 'desligado', 'arquivo ilegível']);
  fs.writeFileSync(path.join(d, CFG.ARQUIVO), JSON.stringify(Object.assign({}, BOA, { piso_margem_pct: -1 })));
  const ruim = CFG.carregar(d, { empresa: 'amb', env: {} });
  assert.deepStrictEqual([ruim.ok, ruim.modo_efetivo, ruim.desligado_por], [false, 'desligado', 'configuração recusada']);
}

/* ═══ B — a margem ═══ */
const MED = (valor, preco, fonte) => ({ valor, preco_ref: preco, fonte: fonte || 'teste' });
const ENTRADA = (preco, extra) => Object.assign({ preco, custo: 30, tarifa: MED(preco * 0.165, preco, 'listing_prices'), frete: MED(12.35, preco, 'shipping_options'),
  aliquota: { valor: 10, fonte: 'painel' }, folga_imposto_pp: 0 }, extra || {});
{
  const m = MG.margemUnitaria(ENTRADA(100));
  /* 100 − 30 − 16,50 − 12,35 − 10,00 = 31,15 */
  assert.deepStrictEqual([m.ok, m.mc, m.mc_pct, m.componentes.imposto, m.componentes.tarifa, m.pos_ads], [true, 31.15, 31.15, 10, 16.5, null]);
  const comAds = MG.margemUnitaria(ENTRADA(100, { ads_un: 4.2, folga_imposto_pp: 1.5 }));
  assert.deepStrictEqual([comAds.mc, comAds.componentes.imposto, comAds.pos_ads], [29.65, 11.5, { ads_un: 4.2, mc: 25.45, mc_pct: 25.45 }]);
  /* centavos: 0,1 + 0,2 não vira 0,30000000000000004 numa margem */
  const cent = MG.margemUnitaria({ preco: 0.3, custo: 0.1, tarifa: MED(0.1, 0.3), frete: MED(0, 0.3), aliquota: { valor: 0.01, fonte: 'apurada' }, folga_imposto_pp: 0 });
  assert.deepStrictEqual([cent.ok, cent.mc], [true, 0.1]);

  const falta = (extra, esperado) => {
    const r = MG.margemUnitaria(ENTRADA(100, extra));
    assert.strictEqual(r.ok, false, JSON.stringify(extra));
    assert.ok(r.mc === undefined, 'sem margem não tem número de margem');
    assert.ok(r.falta.includes(esperado), esperado + ' em ' + JSON.stringify(r.falta));
  };
  falta({ custo: null }, 'custo');
  falta({ custo: 0 }, 'custo');
  falta({ tarifa: null }, 'tarifa');
  falta({ tarifa: MED(16.5, 89.9) }, 'tarifa_neste_preco');
  falta({ frete: MED(12.35, 100.01) }, 'frete_neste_preco');
  falta({ frete: { valor: 0, preco_ref: 100 } }, 'frete (sem a fonte)');
  falta({ frete: MED(-1, 100) }, 'frete');
  falta({ aliquota: { valor: null, fonte: 'padrao' } }, 'aliquota_do_mes');
  falta({ aliquota: { valor: 15, fonte: 'padrao' } }, 'aliquota_do_mes');
  falta({ aliquota: { valor: 0, fonte: 'painel' } }, 'aliquota_do_mes');
  falta({ folga_imposto_pp: undefined }, 'folga_imposto_pp');
  falta({ ads_un: -2 }, 'ads_un');
  assert.deepStrictEqual(MG.margemUnitaria({ preco: 0 }), { ok: false, preco: 0, falta: ['preco'] });

  /* a alíquota do mês: a mesma origem do dashboard */
  const fiscal = { aliquotas: { '2026-12': 14.9, '2026-11': 0 } };
  assert.deepStrictEqual(MG.aliquotaDoMes(fiscal, '2026-12', {}), { valor: 14.9, fonte: 'painel' });
  assert.deepStrictEqual(MG.aliquotaDoMes(fiscal, '2026-11', { '2026-11': 13.2 }), { valor: 13.2, fonte: 'apurada' }, '0% no painel é campo em branco: cai na apurada');
  assert.deepStrictEqual(MG.aliquotaDoMes(fiscal, '2027-01', {}), { valor: null, fonte: 'padrao' }, 'mês sem alíquota = não sei');
  const dF = path.join(tmp, 'fiscal'); fs.mkdirSync(dF);
  assert.deepStrictEqual(MG.lerAliquota(dF, '2026-12'), { valor: null, fonte: 'padrao' }, 'sem arquivo = não sei');
  fs.writeFileSync(path.join(dF, '_config-fiscal.json'), JSON.stringify(fiscal));
  assert.deepStrictEqual(MG.lerAliquota(dF, '2026-12'), { valor: 14.9, fonte: 'painel' });
  assert.strictEqual(MG.mesSP(Date.parse('2027-01-01T02:00:00Z')), '2026-12', 'o mês é o de São Paulo (23h do dia 31)');
}

/* ═══ C — a gaiola ═══ */
const AGORA = Date.parse('2026-12-13T15:00:00Z');
const CONF = (mudar, modo) => {
  const v = CFG.validar(Object.assign({}, BOA, mudar || {}), { empresa: 'amb' });
  assert.ok(v.ok, JSON.stringify(v.erros));
  return { ok: true, cfg: v.cfg, erros: [], modo_efetivo: modo || v.cfg.modo, desligado_por: null };
};
const PROP = (mudar) => Object.assign({ empresa: 'amb', sku: 'KP16', canal: 'mercado_livre', anuncio: 'MLB1', acao: 'preco', preco_atual: 100, preco_novo: 97 }, mudar || {});
const margemEm = (preco, extra) => MG.margemUnitaria(ENTRADA(preco, extra));
const CTX = (mudar) => Object.assign({ config: CONF(), anuncio: { status: 'active', automatizado: false, promocao_ativa: false },
  historico: [], acoes_hoje: 0, estoque_saldo: 40, receita_mes: 100000, margem: margemEm(97), margem_atual: margemEm(100), agora: AGORA }, mudar || {});
const vistos = new Set();
const espera = (codigo, decisao, prop, ctx, msg) => {
  const r = G.avaliar(prop, ctx);
  assert.deepStrictEqual([r.codigo, r.decisao], [codigo, decisao], (msg || codigo) + ' → ' + JSON.stringify(r));
  assert.ok(typeof r.motivo === 'string' && r.motivo.length > 10, 'toda saída explica o porquê');
  vistos.add(codigo);
  return r;
};
{
  /* passou: a decisão sai do modo */
  espera('OK', 'sombra', PROP(), CTX());
  espera('OK', 'aprovar', PROP(), CTX({ config: CONF({ modo: 'aprovacao' }) }));
  espera('OK', 'executar', PROP(), CTX({ config: CONF({ modo: 'autonomo' }) }));
  espera('OK', 'sombra', PROP({ canal: 'shopee' }), CTX({ config: CONF({ canais: ['mercado_livre', 'shopee'] }), anuncio: { status: 'active', promocao_ativa: false } }),
    'na Shopee não existe a automatização do ML — não é exigida');

  /* 1 — modo e configuração */
  espera('DESLIGADO', 'recusar', PROP(), CTX({ config: { ok: true, cfg: null, modo_efetivo: 'desligado', desligado_por: 'freio' } }));
  espera('DESLIGADO', 'recusar', PROP(), CTX({ config: { ok: true, cfg: CONF().cfg, modo_efetivo: 'turbo' } }), 'modo efetivo estranho = desligado');
  espera('CONFIG_INVALIDA', 'recusar', PROP(), CTX({ config: { ok: false, cfg: null, erros: ['x'], modo_efetivo: 'desligado' } }));
  espera('CONFIG_INVALIDA', 'recusar', PROP(), CTX({ config: { ok: false, cfg: null, modo_efetivo: 'sombra' } }));

  /* 2 — forma, empresa, lista */
  espera('PROPOSTA_MALFORMADA', 'recusar', PROP({ anuncio: '' }), CTX());
  espera('PROPOSTA_MALFORMADA', 'recusar', PROP({ preco_novo: 97.123 }), CTX(), 'preço fora dos centavos');
  espera('PROPOSTA_MALFORMADA', 'recusar', PROP({ preco_novo: -3 }), CTX());
  espera('EMPRESA_ERRADA', 'recusar', PROP({ empresa: 'girassol' }), CTX());
  assert.strictEqual(G.avaliar(PROP({ empresa: 'ambtotal' }), CTX()).codigo, 'OK', 'apelido e id canônico são a mesma empresa');
  espera('ACAO_FORA', 'recusar', PROP({ acao: 'promocao_entrar' }), CTX());
  espera('CANAL_FORA', 'recusar', PROP({ canal: 'shopee' }), CTX());
  espera('SKU_FORA_DA_LISTA', 'recusar', PROP({ sku: 'OUTRO' }), CTX());

  /* 3 — preços */
  espera('PRECO_ATUAL_DESCONHECIDO', 'adiar', PROP({ preco_atual: null }), CTX());
  espera('SEM_MUDANCA', 'nada', PROP({ preco_novo: 100 }), CTX());
  espera('VARIACAO_ACIMA', 'recusar', PROP({ preco_novo: 94.99 }), CTX({ margem: margemEm(94.99) }), '5,01% passa dos 5%');
  assert.strictEqual(G.avaliar(PROP({ preco_novo: 95 }), CTX({ margem: margemEm(95) })).codigo, 'OK', '5% exatos passam');
  /* 28/12 (Codex A147): um centavo além do máximo é recusado, pra cima e pra baixo, mesmo quando o percentual arredonda pro máximo; e a recusa não diz "5% passa de 5%" */
  for (const [novo, codigo] of [[1050, 'OK'], [1050.01, 'VARIACAO_ACIMA'], [950, 'OK'], [949.99, 'VARIACAO_ACIMA']]) {
    const v = G.avaliar(PROP({ preco_atual: 1000, preco_novo: novo }), CTX({ margem: { ok: true, preco: novo, mc: 300, mc_pct: 30 }, margem_atual: null }));
    assert.deepStrictEqual([v.codigo, v.detalhes.variacao_pct], [codigo, codigo === 'OK' ? 5 : 5.01], String(novo));
  }

  /* 4 — o anúncio */
  espera('NAO_SEI_ANUNCIO', 'adiar', PROP(), CTX({ anuncio: undefined }));
  espera('NAO_SEI_ANUNCIO', 'adiar', PROP(), CTX({ anuncio: { status: 'active', promocao_ativa: false } }), 'no ML, automatização desconhecida = não sei');
  espera('NAO_SEI_ANUNCIO', 'adiar', PROP(), CTX({ anuncio: { status: 'active', automatizado: false } }), 'promoção desconhecida = não sei');
  espera('NAO_SEI_ANUNCIO', 'adiar', PROP(), CTX({ anuncio: { status: 'active', automatizado: 'false', promocao_ativa: false } }), 'texto não é sim/não');
  espera('ANUNCIO_INATIVO', 'recusar', PROP(), CTX({ anuncio: { status: 'paused', automatizado: false, promocao_ativa: false } }));
  espera('AUTOMATIZACAO_ML', 'recusar', PROP(), CTX({ anuncio: { status: 'active', automatizado: true, promocao_ativa: false } }));
  espera('EM_PROMOCAO', 'recusar', PROP(), CTX({ anuncio: { status: 'active', automatizado: false, promocao_ativa: true } }));
  espera('EM_PROMOCAO', 'recusar', PROP({ preco_novo: 103 }), CTX({ anuncio: { status: 'active', automatizado: false, promocao_ativa: true }, margem: margemEm(103) }), 'nem subindo');

  /* 5 — frequência */
  const h = (anuncio, horasAtras, efeito) => ({ anuncio, em: new Date(AGORA - horasAtras * 3600e3).toISOString(), efeito });
  espera('NAO_SEI_HISTORICO', 'adiar', PROP(), CTX({ historico: null }));
  espera('NAO_SEI_HISTORICO', 'adiar', PROP(), CTX({ agora: undefined }));
  espera('NAO_SEI_HISTORICO', 'adiar', PROP(), CTX({ historico: [{ anuncio: 'MLB1', em: 'ontem', efeito: 'executada' }] }));
  espera('INTERVALO', 'adiar', PROP(), CTX({ historico: [h('MLB1', 23, 'simulada')] }), 'a sombra de 23h atrás conta');
  espera('INTERVALO', 'adiar', PROP(), CTX({ historico: [h('MLB1', 30, 'executada'), h('MLB1', 2, 'executada')] }), 'vale a MAIS RECENTE');
  assert.strictEqual(G.avaliar(PROP(), CTX({ historico: [h('MLB1', 25, 'executada'), h('MLB2', 1, 'executada'), h('MLB1', 1, 'pendente_aprovacao'), h('MLB1', 1, 'falhou')] })).codigo, 'OK',
    '25h atrás passa; outro anúncio, pendente e falha não contam');
  espera('NAO_SEI_TETO_DIA', 'adiar', PROP(), CTX({ acoes_hoje: null }));
  espera('TETO_DIA', 'adiar', PROP(), CTX({ acoes_hoje: 20 }));
  assert.strictEqual(G.avaliar(PROP(), CTX({ acoes_hoje: 19 })).codigo, 'OK');

  /* 6 — estoque e teto do Simples: só quando BAIXA */
  espera('NAO_SEI_ESTOQUE', 'adiar', PROP(), CTX({ estoque_saldo: null }));
  espera('SEM_ESTOQUE', 'recusar', PROP(), CTX({ estoque_saldo: 0 }));
  assert.strictEqual(G.avaliar(PROP({ preco_novo: 103 }), CTX({ estoque_saldo: null, margem: margemEm(103) })).codigo, 'OK', 'subir não exige estoque');
  const SIMPLES_TETO = CONF({ teto_receita_mes: 400000 });
  espera('NAO_SEI_RECEITA', 'adiar', PROP(), CTX({ config: SIMPLES_TETO, receita_mes: undefined }));
  espera('TETO_RECEITA', 'recusar', PROP(), CTX({ config: SIMPLES_TETO, receita_mes: 360000 }), '90% do teto');
  assert.strictEqual(G.avaliar(PROP(), CTX({ config: SIMPLES_TETO, receita_mes: 359999 })).codigo, 'OK');
  assert.strictEqual(G.avaliar(PROP({ preco_novo: 103 }), CTX({ config: SIMPLES_TETO, receita_mes: 399000, margem: margemEm(103) })).codigo, 'OK', 'subir perto do teto passa');
  assert.strictEqual(G.avaliar(PROP(), CTX({ config: CONF({ regime: 'presumido', folga_imposto_pp: 1 }), receita_mes: undefined })).codigo, 'OK', 'no Presumido não há teto');

  /* 7 — a margem */
  espera('MARGEM_DESCONHECIDA', 'adiar', PROP(), CTX({ margem: margemEm(97, { custo: null }) }));
  espera('MARGEM_DESCONHECIDA', 'adiar', PROP(), CTX({ margem: undefined }));
  /* 28/12 (Codex A145): "ok" sem os valores não é margem */
  for (const m of [{}, { mc: 30 }, { mc_pct: 30 }, { mc: NaN, mc_pct: 30 }, { mc: '30', mc_pct: 30 }, { mc: 30, mc_pct: null }, { mc: Infinity, mc_pct: 30 }]) espera('MARGEM_DESCONHECIDA', 'adiar', PROP(), CTX({ margem: Object.assign({ ok: true, preco: 97 }, m) }), JSON.stringify(m));
  espera('ABAIXO_DO_PISO', 'recusar', PROP({ preco_novo: 103 }), CTX({ margem: margemEm(103, { custo: 60 }), margem_atual: { ok: true, preco: 100 } }), 'a de hoje sem valor não serve pra dizer que melhorou');
  espera('MARGEM_DE_OUTRO_PRECO', 'adiar', PROP(), CTX({ margem: margemEm(98) }));
  /* custo 60 a 97: 97 − 60 − 16,01 − 12,35 − 9,70 = −1,06 → abaixo do piso */
  const r = espera('ABAIXO_DO_PISO', 'recusar', PROP(), CTX({ margem: margemEm(97, { custo: 60 }), margem_atual: margemEm(100, { custo: 60 }) }));
  assert.deepStrictEqual([r.detalhes.mc, r.detalhes.piso_rs, r.detalhes.piso_pct], [-1.06, 5, 12]);
  espera('ABAIXO_DO_PISO', 'recusar', PROP(), CTX({ config: CONF({ piso_margem_pct: 0, piso_margem_rs: 30 }) }), 'o piso em R$ vale sozinho');
  /* SUBIR um preço que já está abaixo do piso: melhora → passa, e diz que passou por melhorar */
  const sobe = G.avaliar(PROP({ preco_novo: 103 }), CTX({ margem: margemEm(103, { custo: 60 }), margem_atual: margemEm(100, { custo: 60 }) }));
  assert.deepStrictEqual([sobe.codigo, sobe.detalhes.abaixo_do_piso_mas_melhora], ['OK', true]);
  espera('ABAIXO_DO_PISO', 'recusar', PROP({ preco_novo: 103 }), CTX({ margem: margemEm(103, { custo: 60 }), margem_atual: null }), 'sem medir a de hoje não há "melhora"');
  espera('ABAIXO_DO_PISO', 'recusar', PROP({ preco_novo: 103 }), CTX({ margem: margemEm(103, { custo: 60, frete: MED(20, 103) }), margem_atual: margemEm(100, { custo: 60 }) }),
    'subir e PIORAR (frete grátis que passa a valer acima da faixa) não é melhora');
  espera('ABAIXO_DO_PISO', 'recusar', PROP({ preco_novo: 103 }), CTX({ margem: margemEm(103, { custo: 60 }), margem_atual: margemEm(99, { custo: 60 }) }),
    'margem "de hoje" medida em OUTRO preço não vale como comparação');
  const POS = CONF({ piso_pos_ads_pct: 25 });
  espera('NAO_SEI_ADS', 'adiar', PROP(), CTX({ config: POS }));
  for (const pos of [{}, { mc: 5 }, { mc_pct: 40 }, { mc: 5, mc_pct: NaN }]) espera('NAO_SEI_ADS', 'adiar', PROP(), CTX({ config: POS, margem: Object.assign({}, margemEm(97), { pos_ads: pos }) }), JSON.stringify(pos));
  espera('ABAIXO_DO_PISO_POS_ADS', 'recusar', PROP(), CTX({ config: POS, margem: margemEm(97, { ads_un: 8 }), margem_atual: margemEm(100, { ads_un: 8 }) }));
  assert.strictEqual(G.avaliar(PROP(), CTX({ config: POS, margem: margemEm(97, { ads_un: 1 }), margem_atual: margemEm(100, { ads_un: 1 }) })).codigo, 'OK');

  /* nunca lança: lixo vira decisão */
  for (const lixo of [undefined, null, 42, 'x', {}]) assert.ok(['recusar', 'adiar'].includes(G.avaliar(lixo, lixo).decisao));
  assert.strictEqual(G.avaliar(PROP(), undefined).codigo, 'DESLIGADO');

  /* a matriz de saídas inteira tem caso aqui: código novo na gaiola sem caso derruba o teste */
  assert.deepStrictEqual(Object.keys(G.CODIGOS).filter((k) => !vistos.has(k)), [], 'código da gaiola sem caso no teste');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok — agentes de preço: configuração recusada inteira no erro (e o freio), margem só com cada parcela medida no preço novo, e a gaiola com os ' +
  Object.keys(G.CODIGOS).length + ' códigos da matriz cobertos');
