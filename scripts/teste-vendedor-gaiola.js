'use strict';
/* Teste da gaiola UNIFICADA do Vendedor Piloto (lib/vendedor-gaiola.js, 15/12/2026) — Etapa 2 da revisão consolidada do
   ChatGPT (14/12): a porta única entre o que o vendedor recomenda e o que o dono vê. O fluxo inteiro com as peças de
   produção: fichas fictícias → vendedor → gaiola unificada (combinação + verba) → reserva → diário → placar, e os valores
   iguais em todas as etapas. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GU = require('../lib/vendedor-gaiola');
const V = require('../lib/vendedor-piloto');
const D = require('../lib/vendedor-diario');
const AG = require('../lib/ads-gaiola');
const CFG = require('../lib/agente-preco-config');
const FIX = require(path.join(__dirname, 'fixtures', 'vendedor-piloto', 'cenarios.json'));
const { medirMargem } = require('./fixtures/vendedor-piloto/tarifa-ficticia');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-gaiola-'));
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const AGORA = Date.parse('2026-12-15T15:00:00Z');
const copia = (x) => JSON.parse(JSON.stringify(x));
const cfgDir = pasta('cfg');
const SKUS = FIX.cenarios.map((c) => c.ficha.sku);
fs.writeFileSync(path.join(cfgDir, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }));
const CONF = CFG.carregar(cfgDir, { empresa: 'girassol', env: {} });
const analise = V.analisar({ empresa: 'girassol', config: CONF, fichas: FIX.cenarios.map((c) => copia(c.ficha)), medirMargem,
  ads_limite: { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 },
  experimental: { teto_dia: 10, teto_total: 150, prazo_dias: 14, cliques_max: 300, teto_carteira: 300 }, historico: [], acoes_hoje: 0, agora: AGORA });
const atualTotal = analise.cartoes.filter((c) => c.estrategia !== 'VERBA_EXPERIMENTAL').reduce((t, c) => t + (c.ads.atual || 0), 0);
const LIM = (dia) => ({ da_empresa: 'girassol', empresa: { dia, mes: 100000 }, agentes: { Piloto: { dia, mes: 100000 } } });
const CONS = { da_empresa: 'girassol', coletado_em: AGORA, empresa: { dia: 0, mes: 0 }, agentes: { Piloto: { dia: 0, mes: 0 } } };
const ent = (dir, m) => Object.assign({ empresa: 'girassol', dir, analise, limites: LIM(1000), consumo: CONS, fora_do_piloto: { orcamento_dia: 0 }, agora: AGORA }, m || {});
const por = (r) => Object.fromEntries(r.cartoes.map((c) => [c.sku, c.estrategia + ':' + c.ads.sugerido]));

(async () => {
  /* 1. folga larga: nada muda; a reserva é exatamente o que os cartões aumentam; diário com o id da reserva */
  {
    const dir = pasta('larga');
    const r = await GU.conferir(ent(dir, { rodada: 'R1' }));
    assert.strictEqual(r.decisao, 'ACEITA', r.motivo);
    assert.deepStrictEqual(por(r), Object.fromEntries(analise.cartoes.map((c) => [c.sku, c.estrategia + ':' + c.ads.sugerido])));
    const aumentos = Math.round(analise.cartoes.filter((c) => c.estrategia !== 'VERBA_EXPERIMENTAL').reduce((t, c) => t + Math.max(0, c.ads.sugerido - c.ads.atual), 0) * 100) / 100;
    assert.strictEqual(r.verba.reserva.dia, aumentos, 'a reserva é o que os cartões FINAIS aumentam');
    assert.strictEqual(r.reserva_id, 'R1');
    /* 28/12 (Codex A130): o id e a VERSÃO da reserva vão juntos até o diário e a proposta — sem ela não dá pra soltar a reserva */
    assert.ok(typeof r.reserva_versao === 'string' && r.reserva_versao === r.verba.reserva.versao && r.proposta.reserva_versao === r.reserva_versao, JSON.stringify([r.reserva_versao, r.proposta]));
    /* o diário leva os mesmos números e o id da reserva; o placar conta todas */
    for (const c of r.cartoes) {
      const ev = D.registrar(dir, D.daCartao(c, { empresa: 'girassol', reserva_id: r.reserva_id, reserva_versao: r.reserva_versao, rodada: 'R1' }), { agora: AGORA });
      assert.strictEqual(ev.reserva_versao, r.reserva_versao);
      assert.deepStrictEqual([ev.reserva_id, ev.previsao.ads.sugerido], ['R1', c.ads.sugerido]);
    }
    assert.strictEqual(D.placar(dir, { empresa: 'girassol' }).recomendacoes, r.cartoes.length);
  }
  /* 2. teto apertado: a gaiola corta o aumento e o CARTÃO acompanha — texto, ação e risco com o valor autorizado */
  {
    const teto = atualTotal + 5;
    const r = await GU.conferir(ent(pasta('apertada'), { limites: LIM(teto) }));
    const c01 = r.cartoes.find((c) => c.sku === 'C01'), c03 = r.cartoes.find((c) => c.sku === 'C03');
    const aum = r.cartoes.filter((c) => c.estrategia !== 'VERBA_EXPERIMENTAL').reduce((t, c) => t + Math.max(0, c.ads.sugerido - c.ads.atual), 0);
    assert.ok(Math.round(aum * 100) / 100 <= 5, 'o total aumentado cabe no teto: ' + aum);
    for (const c of [c01, c03]) {
      if (c.ads.sugerido > c.ads.atual) {
        assert.strictEqual(c.estrategia, 'AUMENTAR_ADS');
        assert.ok(c.estrategia_texto.includes('R$ ' + c.ads.sugerido + '/dia'), c.estrategia_texto);
        assert.strictEqual(c.risco.perda_maxima_mes, Math.round((c.ads.sugerido - c.ads.atual) * 30 * 100) / 100);
      } else {
        assert.deepStrictEqual([c.estrategia, c.acoes.ads, c.contribuicao_adicional.texto], ['MANTER_CAMPANHA', 'SEM_EXPANSAO', 'nada muda']);
      }
      assert.strictEqual(c.gaiola.verba.autorizado, c.ads.sugerido);
    }
    assert.ok([c01, c03].some((c) => c.gaiola.verba.codigo === 'GAIOLA_FOLGA'), 'ao menos um foi cortado pela folga');
    /* a análise original não foi alterada (os cartões são cópias) */
    assert.strictEqual(analise.cartoes.find((c) => c.sku === 'C01').ads.sugerido, 21.49);
  }
  /* 3. teto menor que o que já roda: CONTER, nenhum aumento */
  {
    const r = await GU.conferir(ent(pasta('conter'), { limites: LIM(atualTotal - 1) }));
    assert.strictEqual(r.decisao, 'CONTER');
    assert.ok(r.cartoes.every((c) => c.estrategia === 'VERBA_EXPERIMENTAL' || c.ads.sugerido <= c.ads.atual), JSON.stringify(por(r)));
    assert.ok(r.verba.excesso.length > 0);
  }
  /* 4. combinação: preço que muda + verba a mais no mesmo cartão → a verba a mais cai */
  {
    const a = copia(analise);
    const c = a.cartoes.find((k) => k.sku === 'C01');
    c.preco.sugerido = 123.6;
    const r = await GU.conferir(ent(pasta('combina'), { analise: a }));
    const k = r.cartoes.find((x) => x.sku === 'C01');
    assert.deepStrictEqual([k.ads.sugerido, k.acoes.ads], [10, 'SEM_EXPANSAO']);
    assert.deepStrictEqual(r.combinacoes.map((x) => x.sku + ':' + x.codigo), ['C01:UMA_MUDANCA_POR_VEZ']);
  }
  /* (Codex #1320) manchete de preço/estoque com Ads a mais (EVITAR_BAIXAR: estoque parado e o teto de mudanças do dia
     batido): a gaiola corta o Ads pra R$ 12 — a manchete fica, mas contribuição, risco e parada são refeitos com os R$ 12 */
  {
    const f = copia(FIX.cenarios[0].ficha); f.estoque = { galpao: 2000, full: 0 };
    const an = V.analisar({ empresa: 'girassol', config: CONF, fichas: [f], medirMargem, ads_limite: { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 }, historico: [], acoes_hoje: 99, agora: AGORA });
    assert.deepStrictEqual([an.cartoes[0].estrategia, an.cartoes[0].ads.sugerido, an.cartoes[0].risco.perda_maxima_mes], ['EVITAR_BAIXAR', 21.49, 344.7]);
    const r = await GU.conferir(ent(pasta('combinado'), { analise: an, limites: LIM(12) }));
    const k = r.cartoes[0];
    assert.deepStrictEqual([k.estrategia, k.ads.sugerido, k.acoes.ads, k.risco.perda_maxima_mes], ['EVITAR_BAIXAR', 12, 'AUMENTAR', 60]);
    assert.ok(k.contribuicao_adicional.texto.includes('R$ 10 → R$ 12/dia') && !k.contribuicao_adicional.texto.includes('21.49'), k.contribuicao_adicional.texto);
    assert.ok(!k.risco.texto.includes('344') && k.risco.texto.includes('R$ 60/mês'), k.risco.texto);
    /* e a parada não repete a cláusula do Ads */
    assert.strictEqual(k.condicao_parada.split('Ads:').length, 2, k.condicao_parada);
  }
  /* 5. o que a porta recusa */
  {
    const dir = pasta('recusa');
    /* a análise da Girassol com os limites e o consumo da GOOD: a porta recusa antes da verba */
    const outra = await GU.conferir(ent(dir, { empresa: 'good', limites: Object.assign(LIM(1000), { da_empresa: 'good' }), consumo: Object.assign({}, CONS, { da_empresa: 'good' }) }));
    assert.deepStrictEqual([outra.decisao, outra.codigo], ['RECUSADA', 'EMPRESA_DIVERGENTE']);
    assert.ok(/análise é de outra empresa/.test(outra.motivo), outra.motivo);
    assert.strictEqual((await GU.conferir(ent(dir, { empresa: 'xpto' }))).decisao, 'RECUSADA');
    assert.strictEqual((await GU.conferir(ent(dir, { analise: Object.assign(copia(analise), { modo: 'executar' }) }))).decisao, 'RECUSADA');
    assert.strictEqual((await GU.conferir(ent(dir, { analise: Object.assign(copia(analise), { ia: 'ligada' }) }))).decisao, 'RECUSADA');
    assert.strictEqual((await GU.conferir(ent(dir, { analise: { empresa: 'girassol', modo: 'sombra', ia: 'desligada', rodou: false, motivo: 'grupo controle', cartoes: [] } }))).decisao, 'RECUSADA');
    assert.strictEqual((await GU.conferir(ent(dir, { analise: null }))).decisao, 'RECUSADA');
    /* limites de outra empresa: a gaiola da verba recusa e a porta também */
    const g = await GU.conferir(ent(dir, { limites: Object.assign(LIM(1000), { da_empresa: 'good' }) }));
    assert.deepStrictEqual([g.decisao, g.codigo, g.cartoes.length], ['RECUSADA', 'EMPRESA_DIVERGENTE', 0]);
    /* consumo velho: nenhuma verba a mais em cartão nenhum */
    const v = await GU.conferir(ent(pasta('velho'), { consumo: Object.assign({}, CONS, { coletado_em: AGORA - AG.CONSUMO_VALIDADE_MS - 1 }) }));
    assert.strictEqual(v.codigo, 'CONSUMO_INCONSISTENTE');
    assert.ok(v.cartoes.every((c) => c.estrategia === 'VERBA_EXPERIMENTAL' || c.ads.sugerido <= c.ads.atual));
  }
  /* 6. (GPT 03, a parte do executor) a proposta tem id, validade e a foto da base; antes de aplicar, é reconferida */
  {
    const r = await GU.conferir(ent(pasta('proposta'), { rodada: 'RP' }));
    const p = r.proposta;
    assert.ok(/^girassol-/.test(p.id) && p.reserva_id === 'RP');
    assert.strictEqual(Date.parse(p.valida_ate) - Date.parse(p.criada_em), GU.VALIDADE_PADRAO_H * 3600000);
    const c01 = p.itens.find((i) => i.sku === 'C01');
    assert.deepStrictEqual([c01.base.ads, c01.alvo.ads], [10, 21.49]);
    /* só os produtos que mudam entram; o pedido de verba experimental não (vai à parte, pro dono) */
    const mudam = r.cartoes.filter((c) => c.estrategia !== 'VERBA_EXPERIMENTAL' && !['FORA_DA_LISTA', 'FALTAM_DADOS'].includes(c.estrategia) && (c.preco.sugerido !== c.preco.atual || c.ads.sugerido !== c.ads.atual)).map((c) => c.sku).sort();
    assert.deepStrictEqual(p.itens.map((i) => i.sku).sort(), mudam);
    assert.ok(!p.itens.some((i) => analise.cartoes.find((c) => c.sku === i.sku).estrategia === 'VERBA_EXPERIMENTAL'));
    /* (28/12, Codex #2437) o teste que já roda: a redução entra na proposta e é reconferida com a foto; a parada também; começar e retomar vão à parte */
    {
      const novo = (sku, ads) => Object.assign(copia(FIX.cenarios[9].ficha), { sku, anuncio: 'MLB' + sku }, ads ? { ads: Object.assign({ cliques: 200, pedidos: 0, receita: 0, unidades: 0 }, ads) } : {});
      const sku = (k) => FIX.cenarios[k].ficha.sku, an = V.analisar({ empresa: 'girassol', config: CONF, medirMargem, historico: [], acoes_hoje: 0, agora: AGORA,
        fichas: [novo(sku(0), { orcamento_dia: 15, gasto: 140 }), novo(sku(1), { orcamento_dia: 15, gasto: 150 }), novo(sku(2), { orcamento_dia: 0, gasto: 20 }), novo(sku(3)), novo(sku(4), { orcamento_dia: 5, gasto: 20 })],
        experimental: { teto_dia: 10, teto_total: 150, prazo_dias: 14, cliques_max: 300, teto_carteira: 3000 } });
      assert.deepStrictEqual(an.cartoes.map((c) => [c.estrategia, c.ads.atual, c.ads.sugerido]), [['VERBA_EXPERIMENTAL', 15, 10], ['CORTAR_DESPERDICIO', 15, 0], ['VERBA_EXPERIMENTAL', 0, 10], ['VERBA_EXPERIMENTAL', 0, 10], ['VERBA_EXPERIMENTAL', 5, 5]]);
      const pr = (await GU.conferir(ent(pasta('teste-reduz'), { analise: an }))).proposta; assert.deepStrictEqual(pr.itens.map((i) => [i.sku, i.base.ads, i.alvo.ads]), [[sku(0), 15, 10], [sku(1), 15, 0]]);
      const est = (v) => pr.itens.map((i, n) => ({ sku: i.sku, preco: i.base.preco, ads: n ? i.base.ads : v })); assert.deepStrictEqual([15, 12].map((v) => GU.reconferir({ proposta: pr, atual: est(v), agora: AGORA }).codigo), ['OK', 'BASE_MUDOU']);
    }
    /* o estado de agora igual à foto: OK */
    const atual = p.itens.map((i) => ({ sku: i.sku, preco: i.base.preco, ads: i.base.ads }));
    assert.deepStrictEqual([GU.reconferir({ proposta: p, atual, agora: AGORA + 3600000 }).ok, GU.reconferir({ proposta: p, atual, agora: AGORA }).codigo], [true, 'OK']);
    /* o orçamento de C01 caiu pra R$ 5 antes de aplicar: BASE_MUDOU, não aplica (aplicar levaria de 5 a 21,49) */
    const mudou = atual.map((a) => (a.sku === 'C01' ? Object.assign({}, a, { ads: 5 }) : a));
    const b = GU.reconferir({ proposta: p, atual: mudou, agora: AGORA });
    assert.deepStrictEqual([b.ok, b.codigo, b.itens.find((i) => i.sku === 'C01').codigo], [false, 'BASE_MUDOU', 'BASE_MUDOU']);
    /* o preço mudou também derruba */
    const precoMudou = atual.map((a, k) => (k === 0 ? Object.assign({}, a, { preco: (a.preco || 0) + 1 }) : a));
    assert.strictEqual(GU.reconferir({ proposta: p, atual: precoMudou, agora: AGORA }).codigo, 'BASE_MUDOU');
    /* já aplicado: nada a fazer, e não derruba os outros */
    const jaFoi = atual.map((a) => (a.sku === 'C01' ? Object.assign({}, a, { ads: 21.49 }) : a));
    const j = GU.reconferir({ proposta: p, atual: jaFoi, agora: AGORA });
    assert.deepStrictEqual([j.ok, j.itens.find((i) => i.sku === 'C01').codigo], [true, 'JA_APLICADO']);
    /* venceu: EXPIRADA, mesmo com a base igual */
    const v = GU.reconferir({ proposta: p, atual, agora: AGORA + GU.VALIDADE_PADRAO_H * 3600000 + 1 });
    assert.deepStrictEqual([v.ok, v.codigo], [false, 'EXPIRADA']);
    /* o estado de agora de um produto não veio (ou veio sem o número): NAO_SEI, não aplica */
    assert.strictEqual(GU.reconferir({ proposta: p, atual: atual.slice(1), agora: AGORA }).codigo, 'NAO_SEI');
    assert.strictEqual(GU.reconferir({ proposta: p, atual: atual.map((a, k) => (k === 0 ? { sku: a.sku } : a)), agora: AGORA }).codigo, 'NAO_SEI');
    /* proposta estragada */
    for (const ruim of [null, {}, Object.assign({}, p, { valida_ate: 'amanhã' }), Object.assign({}, p, { itens: [{ sku: 'C01' }] })]) assert.strictEqual(GU.reconferir({ proposta: ruim, atual }).codigo, 'INVALIDA');
    /* a validade pedida respeita o teto */
    const curta = (await GU.conferir(ent(pasta('validade'), { validade_horas: 2 }))).proposta;
    const longa = (await GU.conferir(ent(pasta('validade2'), { validade_horas: 500 }))).proposta;
    assert.deepStrictEqual([Date.parse(curta.valida_ate) - AGORA, Date.parse(longa.valida_ate) - AGORA], [2 * 3600000, GU.VALIDADE_MAX_H * 3600000]);
    /* o diário guarda o id da proposta */
    const ev = D.registrar(pasta('proposta-diario'), D.daCartao(r.cartoes[0], { empresa: 'girassol', reserva_id: r.reserva_id, proposta_id: p.id }), { agora: AGORA });
    assert.strictEqual(ev.proposta_id, p.id);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — gaiola unificada do vendedor: o fluxo vendedor → gaiola (combinação + verba) → reserva → diário → placar com os mesmos números, o corte da verba volta pro cartão (texto, ação e risco), contenção, uma mudança por vez e as recusas');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
