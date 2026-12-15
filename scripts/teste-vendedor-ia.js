'use strict';
/* Teste da IA híbrida DESLIGADA do Vendedor Piloto (lib/vendedor-ia.js, 15/12/2026) — Etapa 4 da revisão consolidada do
   ChatGPT (14/12): a chave (ambiente + orçamento aprovado), só simulado, o orçamento conferido ANTES de chamar, o livro
   de custos (modelo, instruções, produto, vendedor; nunca zero), o formato fixo da proposta e o placar separado. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const IA = require('../lib/vendedor-ia');
const D = require('../lib/vendedor-diario');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-ia-'));
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const AGORA = Date.parse('2026-12-15T15:00:00Z');
const CFG = { modelo: 'modelo-ficticio', versao_instrucoes: 'v1', custo_estimado_chamada: 0.05,
  orcamento_ia: { dia: 0.12, mes: 1, aprovado_por: 'dono', aprovado_em: '2026-12-15' } };
const LIGADA = { VENDEDOR_IA: 'ligada' };
const BOA = { sku: 'C01', estrategia: 'AUMENTAR_ADS', hipotese: 'margem paga folgada', confianca: 'media', justificativa: 'ROAS 4 com margem 30%' };
const resp = (m) => async () => Object.assign({ propostas: [BOA], custo: 0.03 }, m || {});
const cria = (dir, m) => IA.criar(Object.assign({ empresa: 'gira', dir, config: CFG, env: LIGADA, modo: 'simulado', transporte: resp() }, m || {}));
const pede = (c, m) => c.propor(Object.assign({ sku: 'C01', skus_permitidos: ['C01', 'C02'], entrada: { preco: 120 }, agora: AGORA }, m || {}));

(async () => {
  /* 1. a trava da fase e a chave */
  for (const modo of [undefined, 'real', 'producao']) assert.throws(() => cria(pasta('m'), { modo }), /só o modo SIMULADO/);
  assert.throws(() => cria(pasta('m'), { empresa: 'xpto' }), /fora do cadastro/);
  assert.deepStrictEqual(IA.estado(CFG, {}).ligada, false);
  assert.deepStrictEqual(IA.estado(CFG, { VENDEDOR_IA: 'sim' }).ligada, false);
  assert.strictEqual(IA.estado(CFG, LIGADA).ligada, true);
  for (const o of [null, { dia: 1, mes: 5 }, { dia: 1, mes: 5, aprovado_por: 'dono' }, { dia: 1, mes: 5, aprovado_em: '2026-12-15' }, { dia: 1, mes: 5, aprovado_por: '  ', aprovado_em: '2026-12-15' }, { dia: 0, mes: 5, aprovado_por: 'dono', aprovado_em: '2026-12-15' },
    { dia: 6, mes: 5, aprovado_por: 'dono', aprovado_em: '2026-12-15' }]) assert.strictEqual(IA.estado(Object.assign({}, CFG, { orcamento_ia: o }), LIGADA).ligada, false, JSON.stringify(o));
  assert.strictEqual(IA.estado(Object.assign({}, CFG, { versao_instrucoes: '' }), LIGADA).ligada, false);
  /* desligada: não chama, não gasta, não grava */
  {
    const dir = pasta('desligada');
    let chamou = 0;
    const r = await pede(cria(dir, { env: {}, transporte: async () => { chamou++; return { propostas: [BOA] }; } }));
    assert.deepStrictEqual([r.chamou, chamou, r.custo, fs.existsSync(IA.arquivoCustos(dir))], [false, 0, 0, false]);
  }

  /* 2. ligada (simulado): a proposta conferida, o custo no livro com modelo, instruções, produto e vendedor */
  {
    const dir = pasta('ligada');
    const r = await pede(cria(dir));
    assert.deepStrictEqual([r.chamou, r.propostas.length, r.propostas[0].origem, r.custo], [true, 1, 'ia', 0.03]);
    const l = JSON.parse(fs.readFileSync(IA.arquivoCustos(dir), 'utf8').trim());
    assert.deepStrictEqual([l.empresa, l.sku, l.vendedor, l.modelo, l.versao_instrucoes, l.custo, l.estimado], ['girassol', 'C01', 'Piloto', 'modelo-ficticio', 'v1', 0.03, false]);
    /* sem o custo real na resposta, vale o ESTIMADO — nunca zero */
    await pede(cria(dir, { transporte: resp({ custo: undefined }) }), { sku: 'C02' });
    assert.deepStrictEqual(IA.gasto(dir, AGORA), { dia: 0.08, mes: 0.08, desconhecido: false });
    /* o orçamento é conferido ANTES: R$ 0,08 + R$ 0,05 estimado passa do teto de R$ 0,12 → não chama */
    let chamou = 0;
    const r3 = await pede(cria(dir, { transporte: async () => { chamou++; return { propostas: [BOA], custo: 0.01 }; } }));
    assert.deepStrictEqual([r3.chamou, chamou], [false, 0]);
    assert.ok(/sem folga no orçamento/.test(r3.motivo));
    /* no dia seguinte o dia zera, o mês continua */
    const amanha = AGORA + 86400000;
    assert.deepStrictEqual(IA.gasto(dir, amanha), { dia: 0, mes: 0.08, desconhecido: false });
    assert.strictEqual((await pede(cria(dir), { agora: amanha })).chamou, true);
    /* os custos por produto e por vendedor */
    assert.deepStrictEqual(IA.custos(dir), { chamadas: 3, total: 0.11, por_sku: { C01: 0.06, C02: 0.05 }, por_vendedor: { Piloto: 0.11 } });
  }
  /* 3. o teto do MÊS também segura */
  {
    const dir = pasta('mes');
    fs.mkdirSync(path.dirname(IA.arquivoCustos(dir)), { recursive: true });
    fs.writeFileSync(IA.arquivoCustos(dir), JSON.stringify({ dia: '2026-12-01', custo: 0.97 }) + '\n');
    assert.strictEqual((await pede(cria(dir))).chamou, false);
  }
  /* 4. livro com linha ilegível: o custo desconhecido não vira zero — não chama até conferir */
  {
    const dir = pasta('ilegivel');
    fs.mkdirSync(path.dirname(IA.arquivoCustos(dir)), { recursive: true });
    fs.writeFileSync(IA.arquivoCustos(dir), '{"dia":"2026-12-15","custo":"muito"}\n');
    const r = await pede(cria(dir));
    assert.deepStrictEqual([r.chamou, /linha ilegível/.test(r.motivo), IA.custos(dir).total], [false, true, null]);
  }
  /* (Codex #1326) JSON cortado no livro também trava (não some da conta) */
  {
    const dir = pasta('cortada');
    fs.mkdirSync(path.dirname(IA.arquivoCustos(dir)), { recursive: true });
    fs.writeFileSync(IA.arquivoCustos(dir), '{"dia":"2026-12-15","custo":0.1\n');
    assert.deepStrictEqual([IA.gasto(dir, AGORA).desconhecido, (await pede(cria(dir))).chamou], [true, false]);
    fs.writeFileSync(IA.arquivoCustos(dir), JSON.stringify({ dia: '2026-12-15', custo: 0 }) + '\n');
    assert.strictEqual(IA.gasto(dir, AGORA).desconhecido, true, 'custo zero no livro é estragado');
    for (const dia of ['', '15/12/2026', '2026-12']) {
      fs.writeFileSync(IA.arquivoCustos(dir), JSON.stringify({ dia, custo: 1 }) + '\n');
      assert.strictEqual(IA.gasto(dir, AGORA).desconhecido, true, 'data estragada: ' + JSON.stringify(dia));
    }
    /* custos pequenos somados: arredonda só no fim */
    fs.writeFileSync(IA.arquivoCustos(dir), Array.from({ length: 1000 }, () => JSON.stringify({ dia: '2026-12-15', custo: 0.00004, sku: 'C01', vendedor: 'Piloto' })).join('\n') + '\n');
    const cc = IA.custos(dir);
    assert.deepStrictEqual([cc.por_sku.C01, cc.por_vendedor.Piloto], [0.04, 0.04]);
  }
  /* (Codex #1326) resposta com custo ZERO vale o estimado: o orçamento anda */
  {
    const dir = pasta('zero');
    const r = await pede(cria(dir, { transporte: resp({ custo: 0 }) }));
    const l = JSON.parse(fs.readFileSync(IA.arquivoCustos(dir), 'utf8').trim());
    assert.deepStrictEqual([r.custo, l.custo, l.estimado], [0.05, 0.05, true]);
  }
  /* (Codex #1326) o teto exato cabe: R$ 0,10 por chamada, teto de R$ 0,30 → três chamadas, a quarta não */
  {
    const dir = pasta('exato');
    const c = cria(dir, { config: Object.assign({}, CFG, { custo_estimado_chamada: 0.1, orcamento_ia: Object.assign({}, CFG.orcamento_ia, { dia: 0.3 }) }), transporte: resp({ custo: 0.1 }) });
    const r = [];
    for (let i = 0; i < 4; i++) r.push((await pede(c)).chamou);
    assert.deepStrictEqual(r, [true, true, true, false]);
  }
  /* 5. erro da IA: o custo estimado é gravado mesmo assim, e nada é proposto */
  {
    const dir = pasta('erro');
    const r = await pede(cria(dir, { transporte: async () => { throw new Error('timeout'); } }));
    assert.deepStrictEqual([r.chamou, r.propostas.length, r.custo, IA.gasto(dir, AGORA).dia], [true, 0, 0.05, 0.05]);
  }
  /* 6. duas chamadas juntas não usam a mesma folga (fila por empresa) */
  {
    const dir = pasta('fila');
    const c = cria(dir, { config: Object.assign({}, CFG, { orcamento_ia: Object.assign({}, CFG.orcamento_ia, { dia: 0.06 }) }), transporte: resp({ custo: 0.05 }) });
    const [a, b] = await Promise.all([pede(c), pede(c, { sku: 'C02' })]);
    assert.deepStrictEqual([a.chamou, b.chamou].sort(), [false, true]);
  }
  /* 7. o formato fixo: número de preço/verba, SKU fora da lista, estratégia inventada — descartados */
  {
    const P = ['C01'];
    assert.strictEqual(IA.conferirProposta(BOA, P).ok, true);
    for (const [ruim, re] of [[Object.assign({}, BOA, { preco: 99 }), /campo fora do formato/], [Object.assign({}, BOA, { ads_dia: 50 }), /campo fora do formato/],
      [Object.assign({}, BOA, { sku: 'C09' }), /SKU fora/], [Object.assign({}, BOA, { estrategia: 'DOBRAR_TUDO' }), /estratégia fora/],
      [Object.assign({}, BOA, { estrategia: 'FALTAM_DADOS' }), /estratégia fora/], [Object.assign({}, BOA, { confianca: 'total' }), /confiança/],
      [Object.assign({}, BOA, { hipotese: '' }), /hipotese/], [Object.assign({}, BOA, { justificativa: 'x'.repeat(601) }), /justificativa/], ['texto', /formato/], [[BOA], /formato/]]) {
      const c = IA.conferirProposta(ruim, P);
      assert.ok(!c.ok && re.test(c.motivo), JSON.stringify(ruim).slice(0, 60) + ' → ' + c.motivo);
    }
    const r = await pede(cria(pasta('mistas'), { transporte: resp({ propostas: [BOA, Object.assign({}, BOA, { preco: 1 })] }) }));
    assert.deepStrictEqual([r.propostas.length, r.descartadas.length], [1, 1]);
    const sem = await pede(cria(pasta('sem-lista'), { transporte: resp({ propostas: 'nada' }) }));
    assert.deepStrictEqual([sem.propostas.length, sem.descartadas.map((d) => d.motivo)], [0, ['resposta sem a lista de propostas']]);
  }
  /* 8. o placar da IA fica separado do algoritmo no diário */
  {
    const dir = pasta('placar');
    const card = { sku: 'C01', estrategia: 'AUMENTAR_ADS', preco: {}, ads: {}, contribuicao_adicional: {}, modo: 'sombra', confianca: { nivel: 'alta' } };
    const alg = D.registrar(dir, D.daCartao(card, { empresa: 'girassol' }), { agora: AGORA });
    const ia = D.registrar(dir, D.daCartao(card, { empresa: 'girassol', origem: 'ia' }), { agora: AGORA });
    assert.throws(() => D.registrar(dir, D.daCartao(card, { empresa: 'girassol', origem: 'chute' }), { agora: AGORA }), /origem desconhecida/);
    D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: alg.id, classificacao: 'SIMULACAO', direcao_observada: 'MELHORA' }, { agora: AGORA });
    D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ia.id, classificacao: 'SIMULACAO', direcao_observada: 'PIORA' }, { agora: AGORA });
    const p = D.placar(dir, { empresa: 'girassol' }).por_origem;
    assert.deepStrictEqual([p.algoritmo.acerto_direcao_pct, p.ia.acerto_direcao_pct, p.ia.recomendacoes], [100, 0, 1]);
    /* a calibração da "alta" separada por origem (no geral daria 50%) */
    assert.deepStrictEqual([p.algoritmo.calibracao.alta.acerto_pct, p.ia.calibracao.alta.acerto_pct], [100, 0]);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — IA do vendedor desligada: chave (ambiente + orçamento aprovado), só simulado, orçamento conferido antes de chamar (dia e mês), custo nunca zero no livro, fila por empresa, formato fixo sem número e placar separado do algoritmo');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
