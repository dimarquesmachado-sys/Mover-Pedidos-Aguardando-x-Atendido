'use strict';
/* 19/12 — 📊 RELATÓRIOS · 📈 O RESULTADO (passo 10e3a do docs/NORTE-ESTOQUE-INTELIGENTE.md), com as peças de produção:
     A. a conta da semana (lib/checkout/painel/relatorio-resultado-galpao): esta semana são os 7 dias até ontem, a anterior os 7 de
        antes; só o dia que TODAS as empresas da conta gravaram vale; a % é soma ÷ soma; o "por dia" é soma ÷ dias; a medida que um dia
        não tem, ou sem de onde dividir: "—"; o 🔴 com reposição sem cor: "—"; a foto do espaço (as mal usadas do galpão, os
        espalhados somados); melhor/pior pelo "bom é"; a empresa que não respondeu (as duas: nada; escolhida a outra: a dela); o HTML
        (a tabela, as notas escapadas, o motivo mais comum);
     B. a rota GET <prefixo>/galpao-relatorios-resultado (lib/checkout/rotas-galpao-relatorios): só admin, só GET; o guardado das duas
        empresas (a vizinha fora: `dias` null e o erro); o daqui que não lê: 500; o dia de hoje de São Paulo; e o fio (rotas-operacao). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const RR = require('../lib/checkout/painel/relatorio-resultado-galpao');
const Rotas = require('../lib/checkout/rotas-galpao-relatorios');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* um dia gravado (lib/galpao-resultado › doDia, com a foto) */
const dia = (o) => Object.assign({ visitas: { total: 10, ouro: 6, mao: 2, escada: 0, empilhadeira: 1, fora: 0, sem_zona: 1 }, descidas: 2, pedidos: 20,
  reposicoes: { total: 3, vermelha: 1, amarela: 2, sem_cor: 0 }, guardadas: { total: 4, fora_da_sugestao: 1, motivos: { 'estava ocupada': 1 } },
  recontagens: { total: 5, mudou: 1 }, viagens: { total: 4, trocas: 6, voltas: 2, ignoradas: 0 }, espaco: { posicoes: 50, com_conta: 40, mal_usadas: 7, espalhados: 3 } }, o || {});
const val = (m, id) => { const l = m.linhas.find((x) => x.id === id); return [l.atual, l.anterior, l.tendencia]; };

(async () => {
  /* ═══ A — a conta ═══ */
  assert.deepStrictEqual(RR.semanas('2026-12-19'), { atual: ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'],
    anterior: ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'] });
  assert.deepStrictEqual(RR.semanas('2027-01-02').atual[0], '2026-12-26', 'virando o ano');
  assert.deepStrictEqual([RR.semanas('x'), RR.semanas(null), RR.semanas('2026-13-45')], [null, null, null]);
  assert.deepStrictEqual([RR.montar(null), RR.montar({ ok: false }), RR.montar({ ok: true, hoje: 'x', empresas: [] }), RR.montar({ ok: true, hoje: '2026-12-19' })], [null, null, null, null]);

  { const gira = { '2026-12-18': dia(), '2026-12-17': dia({ descidas: 4, espaco: { posicoes: 50, com_conta: 40, mal_usadas: 9, espalhados: 3 } }), '2026-12-16': dia(),
      '2026-12-11': dia({ visitas: { total: 10, ouro: 3, mao: 1, escada: 0, empilhadeira: 5, fora: 0, sem_zona: 0 }, descidas: 8, pedidos: 10, espaco: { posicoes: 50, com_conta: 40, mal_usadas: 7, espalhados: 3 } }),
      '2026-12-19': dia({ descidas: 999 }), '2026-12-04': dia({ descidas: 999 }) };   /* (hoje e o de antes da anterior: fora) */
    const good = { '2026-12-18': dia({ espaco: { posicoes: 50, com_conta: 40, mal_usadas: 7, espalhados: 2 } }), '2026-12-17': dia({ espaco: null, espaco_erro: 'caiu' }),
      '2026-12-11': dia({ visitas: { total: 10, ouro: 3, mao: 1, escada: 0, empilhadeira: 5, fora: 0, sem_zona: 0 }, descidas: 8, pedidos: 10, espaco: null }) };   /* (o 16 a GOOD não gravou: o 16 não vale; o 11 sem a foto) */
    const resp = { ok: true, hoje: '2026-12-19', empresas: [{ id: 'girassol', nome: 'Girassol', dias: gira }, { id: 'good', nome: 'GOOD', dias: good }] };
    const m = RR.montar(resp, null);
    assert.deepStrictEqual([m.atual.dias, m.atual.quais, m.anterior.dias, m.falta], [2, ['2026-12-17', '2026-12-18'], 1, []], 'só os dias que as duas gravaram');
    assert.deepStrictEqual(val(m, 'perto'), [32 / 36, 8 / 20, 'melhor'], '% = soma ÷ soma (sem a zona não sabida)');
    assert.deepStrictEqual(val(m, 'descidas_dia'), [(2 + 4 + 2 + 2) / 2, 16, 'melhor'], 'as duas empresas somadas, por dia');
    assert.deepStrictEqual(val(m, 'descidas_100'), [10 / 80 * 100, 16 / 20 * 100, 'melhor']);
    assert.deepStrictEqual(val(m, 'rep_vermelha'), [4 / 2, 2, 'igual']);
    assert.deepStrictEqual(val(m, 'rep_total'), [12 / 2, 6, 'igual']);
    assert.deepStrictEqual(val(m, 'trocas'), [24 / 16, 12 / 8, 'igual']);
    assert.deepStrictEqual(val(m, 'voltas'), [8 / 16, 4 / 8, 'igual']);
    assert.deepStrictEqual(val(m, 'fora_sugestao'), [4 / 16, 2 / 8, 'igual']);
    assert.deepStrictEqual(val(m, 'contagem_dif'), [4 / 20, 2 / 10, 'igual']);
    assert.deepStrictEqual([val(m, 'mal_usadas'), val(m, 'espalhados'), m.atual.foto.dia], [[7, null, null], [5, null, null], '2026-12-18'],
      'a foto do dia mais novo em que as duas têm (o 17 a GOOD não tirou); mal usadas do galpão (a 1ª), espalhados somados; a anterior: a GOOD sem foto no 11');
    assert.deepStrictEqual(m.motivo, { texto: 'estava ocupada', vezes: 4 });
    assert.deepStrictEqual(m.linhas.map((l) => l.id), RR.MEDIDAS.map((x) => x.id));
    assert.strictEqual(m.linhas.find((l) => l.id === 'perto').meta, 0.9);
    /* a pior: mais descidas (bom é cair) */
    const piorou = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'girassol', nome: 'G', dias: { '2026-12-18': dia({ descidas: 9 }), '2026-12-11': dia({ descidas: 1 }) } }] });
    assert.deepStrictEqual(val(piorou, 'descidas_dia'), [9, 1, 'pior']);
    assert.deepStrictEqual(val(piorou, 'perto'), [8 / 9, 8 / 9, 'igual']);
    /* escolhida uma empresa: só a dela (o 16 da Girassol vale) */
    const sóG = RR.montar(resp, 'girassol');
    assert.deepStrictEqual([sóG.atual.dias, val(sóG, 'descidas_dia')[0], val(sóG, 'espalhados')[0]], [3, 8 / 3, 3]);
    /* a GOOD que não respondeu: as duas — nada se diz (dito); escolhida a Girassol — a dela */
    const semGood = { ok: true, hoje: '2026-12-19', empresas: [resp.empresas[0], { id: 'good', nome: 'GOOD <b>', dias: null, erro: 'fora do ar' }] };
    const m2 = RR.montar(semGood, null);
    assert.deepStrictEqual([m2.falta, m2.atual.dias, m2.linhas.every((l) => l.atual === null && l.anterior === null && l.tendencia === null), m2.empresas[1]],
      [['GOOD <b>'], 0, true, { id: 'good', nome: 'GOOD <b>', erro: 'fora do ar' }]);
    assert.ok(RR.notasHtml(m2).includes('⚠️ O resultado da GOOD &lt;b&gt; não carregou — sem ele, o do galpão não se diz. Escolha uma empresa pra ver a dela.'), RR.notasHtml(m2));
    assert.strictEqual(RR.montar(semGood, 'girassol').atual.dias, 3);
    assert.strictEqual(RR.montar(resp, 'amb').atual.dias, 0, 'a empresa que não está na resposta: nenhum dia');
    /* a medida que um dia não tem (o registro de antes dela) e o 🔴 com reposição sem a cor: "—" naquela semana */
    const velho = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: {
      '2026-12-18': dia(), '2026-12-17': Object.assign(dia({ reposicoes: { total: 2, vermelha: 0, amarela: 0, sem_cor: 2 } }), { viagens: undefined }),
      '2026-12-11': dia({ visitas: { total: 0, ouro: 0, mao: 0, escada: 0, empilhadeira: 0, fora: 0, sem_zona: 0 }, guardadas: { total: 0, fora_da_sugestao: 0, motivos: {} }, recontagens: { total: 0, mudou: 0 }, viagens: { total: 0, trocas: 0, voltas: 0 }, pedidos: null }) } }] });
    assert.deepStrictEqual([val(velho, 'trocas'), val(velho, 'rep_vermelha'), val(velho, 'rep_total')[0]], [[null, null, null], [null, 1, null], 5 / 2], 'sem o campo / sem a cor: não se sabe');
    assert.deepStrictEqual([val(velho, 'perto')[1], val(velho, 'fora_sugestao')[1], val(velho, 'contagem_dif')[1], val(velho, 'descidas_100')[1], val(velho, 'descidas_dia')[1]], [null, null, null, null, 2], 'sem de onde dividir: "—" (os pedidos sem dado não entram)');
    assert.ok(RR.notasHtml(velho).includes('a cor da hora só é guardada desde 19/12'));
    /* um dia com o campo e outro sem: a semana fica "—" (a soma de um dia só seria a semana pela metade); os pedidos sem dado de um
       dia não entram no "por 100 pedidos" (nem as descidas dele) */
    const meio = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: {
      '2026-12-18': dia({ descidas: 4, pedidos: 10 }), '2026-12-17': Object.assign(dia({ descidas: 6, pedidos: null }), { guardadas: undefined, recontagens: undefined, visitas: undefined }) } }] });
    assert.deepStrictEqual(['fora_sugestao', 'contagem_dif', 'perto'].map((id) => val(meio, id)[0]), [null, null, null]);
    assert.deepStrictEqual([val(meio, 'descidas_100')[0], val(meio, 'descidas_dia')[0]], [40, 5], 'por 100 pedidos: só o dia que tem os pedidos');
    /* o motivo mais comum: o de mais vezes */
    const dois = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: { '2026-12-18': dia({ guardadas: { total: 9, fora_da_sugestao: 5, motivos: { 'não coube': 1, 'estava ocupada': 3, 'outro motivo': 1 } } }) } }] });
    assert.deepStrictEqual(dois.motivo, { texto: 'estava ocupada', vezes: 3 });
    /* os tortos de um registro: o campo vira "não se sabe" (nunca zero) */
    const torto = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: { '2026-12-18': dia({ descidas: -1, visitas: 'x', guardadas: { total: 'x' }, recontagens: null, reposicoes: { total: 1 } }) } }] });
    assert.deepStrictEqual(['descidas_dia', 'perto', 'fora_sugestao', 'contagem_dif', 'rep_total'].map((id) => val(torto, id)[0]), [null, null, null, null, null]);

    /* ═══ o HTML ═══ */
    assert.deepStrictEqual([RR.numero(0.8888, 'pct'), RR.numero(1234, 'int'), RR.numero(2.25, 'dec'), RR.numero(1.5, 'dec2'), RR.numero(null, 'pct'), RR.numero(NaN, 'dec')], ['89%', '1.234', '2,3', '1,50', '—', '—']);
    const t = RR.tabelaHtml(m);
    assert.ok(t.startsWith('<table class="rr-tab"><thead><tr><th>Medida</th><th>Esta semana</th><th>A anterior</th></tr></thead><tbody>'), t.slice(0, 200));
    assert.ok(t.includes('<tr><td>🟢🟡 Visitas da separação embaixo e perto<small>bom é subir · meta 90%</small></td><td><b>89%</b> <span class="rr-t rr-melhor">▲ melhor</span></td><td>40%</td></tr>'), t);
    assert.ok(t.includes('<tr><td>📉 Posições com menos de 20% do que cabe<small>bom é cair</small></td><td><b>7</b></td><td>—</td></tr>'), 'sem comparar, sem seta');
    assert.ok(t.includes('<span class="rr-t rr-igual">= igual</span>'));
    assert.ok(RR.tabelaHtml(piorou).includes('<span class="rr-t rr-pior">▼ pior</span>'));
    assert.strictEqual(RR.tabelaHtml(null), '');
    const n = RR.notasHtml(m);
    assert.ok(n.includes('Esta semana (12/12 a 18/12): 2 de 7 dias gravados · a anterior (05/12 a 11/12): 1 de 7 dias gravados. O dia conta quando as empresas do galpão gravaram ele (de madrugada).'), n);
    assert.ok(n.includes('O motivo mais comum de guardar fora da sugestão nesta semana: estava ocupada (4 vezes).'));
    assert.ok(n.includes('📦, 📉 e 🧩: a foto do espaço da madrugada de 18/12.'));
    assert.ok(n.includes('Ainda não medido: o peso perto do limite') && !n.includes('ocupação por volume do galpão (passo próprio)'));
    assert.ok(n.includes('a que falta contar não é vazia'), 'a ocupação: só as contadas');
    assert.ok(!n.includes('📦 Por rua'), 'sem a ocupação por rua na foto: nenhuma linha');
    assert.ok(RR.notasHtml(sóG).includes('(a ocupação e as posições mal usadas são do galpão: as duas empresas)') && RR.notasHtml(sóG).includes('quando a empresa gravou ele'));
    /* (20/12, 10e4) a ocupação: do galpão (a 1ª que tem), por rua nas notas, e acima do teto de 85% subir é pior */
    { const esp = (ocupacao, rua) => ({ posicoes: 50, com_conta: 40, mal_usadas: 7, espalhados: 3, ocupacao, ocupacao_rua: rua });
      const oc = (a, b, rua) => RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: { '2026-12-18': dia({ espaco: esp(a, rua) }), '2026-12-11': dia({ espaco: esp(b, null) }) } },
        { id: 'o', nome: 'O', dias: { '2026-12-18': dia({ espaco: esp(0.1, null) }), '2026-12-11': dia({ espaco: esp(null, null) }) } }] });
      assert.deepStrictEqual(val(oc(0.6, 0.5, null), 'ocupacao'), [0.6, 0.5, 'melhor'], 'subiu até o teto: melhor (vale a da 1ª empresa)');
      assert.deepStrictEqual(val(oc(0.4, 0.5, null), 'ocupacao'), [0.4, 0.5, 'pior']);
      assert.deepStrictEqual(val(oc(0.95, 0.9, null), 'ocupacao'), [0.95, 0.9, 'pior'], 'acima de 85%, subir é pior');
      assert.deepStrictEqual(val(oc(0.88, 0.95, null), 'ocupacao'), [0.88, 0.95, 'melhor'], 'acima de 85%, descer é melhor');
      /* Codex #1433: chegar no teto vindo de cima é melhor; cruzar o teto pra cima é pior; descer pra baixo do teto, vindo de cima, é melhor */
      assert.deepStrictEqual(val(oc(0.85, 0.95, null), 'ocupacao'), [0.85, 0.95, 'melhor'], '95% → 85%');
      assert.deepStrictEqual(val(oc(0.80, 0.95, null), 'ocupacao'), [0.8, 0.95, 'melhor'], '95% → 80%');
      assert.deepStrictEqual(val(oc(0.90, 0.80, null), 'ocupacao'), [0.9, 0.8, 'pior'], '80% → 90%: passou do teto');
      assert.deepStrictEqual(val(oc(0.85, 0.80, null), 'ocupacao'), [0.85, 0.8, 'melhor'], '80% → 85%: chegou no teto');
      assert.deepStrictEqual(val(oc(1.2, 0.5, null), 'ocupacao')[0], 0.1, 'fora de 0 a 1 não vale: a da outra');
      assert.ok(RR.tabelaHtml(oc(0.6, 0.5, null)).includes('bom é subir até 85%'));
      const nr = RR.notasHtml(oc(0.6, 0.5, { B: 0.5, A: 0.725, C: 1.4, D: 'x' }));
      assert.ok(nr.includes('📦 Por rua: A 73% · B 50%.'), nr); }
    const mot = RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: { '2026-12-18': dia({ guardadas: { total: 2, fora_da_sugestao: 1, motivos: { '<i>x</i>': 1 } } }) } }] });
    assert.ok(RR.notasHtml(mot).includes('&lt;i&gt;x&lt;/i&gt; (1 vez)'), 'o motivo escapado');
    assert.ok(RR.notasHtml(RR.montar({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'g', nome: 'G', dias: {} }] })).includes('nenhum dia gravado ainda'));
    assert.strictEqual(RR.notasHtml(null), ''); }

  /* ═══ B — a rota ═══ */
  const json = (res, st, o) => { res.st = st; res.corpo = o; };
  const marca = require(path.join(__dirname, '..', 'girassol-backup-offline', 'painel-marca.js'));
  const AGORA = Date.parse('2026-12-19T02:30:00Z');   /* (23:30 do dia 18 em São Paulo) */
  const criar = (extra) => Rotas.criar(Object.assign({ prefixo: '/g', json, validarSessao: (c) => c || null, marca, souAdmin: (n) => n === 'chefe', agora: () => AGORA, empresaId: 'girassol', empresaNome: 'Girassol' }, extra));
  const chamar = async (h, method, rota, quem) => { const res = { writeHead(st) { this.st = st; }, end(b) { this.html = b; } }; const atendeu = await h({ headers: { cookie: quem } }, res, new URL('http://x/g' + rota), method); return Object.assign(res, { atendeu }); };
  const DIAS = { '2026-12-17': dia() }, DELA = { '2026-12-17': dia({ descidas: 5 }) };
  let leu = 0;
  const meu = () => { leu++; return { ok: true, dados: { em: null, dias: DIAS } }; };
  const h = criar({ resultadoGuardado: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { resultadoGuardado: () => ({ ok: true, dados: { dias: DELA } }) } }) });
  const R = '/galpao-relatorios-resultado';
  assert.deepStrictEqual([(await chamar(h, 'GET', R, '')).st, (await chamar(h, 'GET', R, 'lu')).st, (await chamar(h, 'POST', R, 'chefe')).st, leu], [401, 403, 405, 0], 'só admin, só GET — e sem ler');
  for (const rota of [R + 'x', R + '/', '/galpao-relatorios-resultad']) assert.strictEqual((await chamar(h, 'GET', rota, 'chefe')).atendeu, false, rota);
  let x = await chamar(h, 'GET', R, 'chefe');
  assert.deepStrictEqual([x.atendeu, x.st, x.corpo], [true, 200, { ok: true, hoje: '2026-12-18', empresas: [{ id: 'girassol', nome: 'Girassol', dias: DIAS }, { id: 'good', nome: 'GOOD', dias: DELA }] }], 'hoje em São Paulo');
  /* a vizinha fora do ar / o arquivo dela que não lê / torto: dias null e o erro */
  for (const [local, erro] of [[{}, 'o WMS da GOOD não está no ar'], [{ resultadoGuardado: () => ({ ok: false, erro: 'o arquivo do resultado está estragado' }) }, 'o arquivo do resultado está estragado'],
    [{ resultadoGuardado: () => { throw new Error('caiu'); } }, 'caiu'], [{ resultadoGuardado: () => ({ ok: true, dados: { dias: [] } }) }, 'sem resposta']]) {
    x = await chamar(criar({ resultadoGuardado: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local }) }), 'GET', R, 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.empresas[1]], [200, { id: 'good', nome: 'GOOD', dias: null, erro }], erro);
  }
  /* sem vizinha: só a daqui; a vizinha que é ela mesma não conta */
  x = await chamar(criar({ resultadoGuardado: meu }), 'GET', R, 'chefe');
  assert.deepStrictEqual(x.corpo.empresas.map((e) => e.id), ['girassol']);
  x = await chamar(criar({ resultadoGuardado: meu, vizinha: () => ({ id: 'girassol', nome: 'Girassol' }) }), 'GET', R, 'chefe');
  assert.deepStrictEqual(x.corpo.empresas.map((e) => e.id), ['girassol']);
  /* o daqui que não lê: 500 */
  for (const [f, erro] of [[undefined, 'os relatórios estão sem o resultado guardado do galpão'], [() => ({ ok: false, erro: 'o arquivo do resultado está estragado' }), 'o arquivo do resultado está estragado'], [() => ({ ok: true, dados: {} }), 'sem resposta']]) {
    x = await chamar(criar({ resultadoGuardado: f }), 'GET', R, 'chefe');
    assert.deepStrictEqual([x.st, x.corpo], [500, { ok: false, erro }], erro);
  }
  /* o fio: as três empresas entregam o guardado (a rota dos relatórios e a peça da vizinha) */
  const op = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
  assert.ok(op.includes('resultadoGuardado: () => _rotasGalpaoLocal.resultadoGuardado(),') && op.includes('resultadoGuardado: _rotasGalpaoLocal.resultadoGuardado, conferirPesoGuardar: _rotasGalpaoLocal.conferirPesoGuardar });'), 'o fio do resultado guardado');
  /* a peça do WMS lê o arquivo da empresa (lib/galpao-resultado › ler) */
  { const os = require('os'), GRES = require('../lib/galpao-resultado'), L = require('../lib/checkout/rotas-galpao-local');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-resultado-rota-'));
    try {
      const hL = L.criar({ prefixo: '/girassol', marca, CACHE_DIR: dir, empresaId: 'girassol', empresaNome: 'Girassol', readJson: () => null, MANIFEST_FILE: path.join(dir, 'm.json'), CONFERIDOS_FILE: path.join(dir, 'c.json'),
        readBody: async () => ({}), validarSessao: () => null, souAdmin: () => false, json, agora: () => AGORA, ehDefeito: () => false, vizinha: () => null });
      assert.deepStrictEqual(hL.resultadoGuardado(), { ok: true, dados: { em: null, dias: {} } });
      GRES.gravar(path.join(dir, GRES.ARQUIVO), { em: 'x', dias: DIAS });
      assert.deepStrictEqual(hL.resultadoGuardado().dados.dias, DIAS);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); } }

  _fim = true;
  console.log('ok — 📈 o resultado: a semana até ontem contra a anterior (só o dia que todas gravaram; % soma ÷ soma; por dia; "—" sem dado; o 🔴 sem cor; a foto do espaço; melhor/pior pelo "bom é"; a empresa que não respondeu); o HTML; a rota (só admin, as duas empresas, a vizinha fora com o erro, o daqui que não lê: 500, hoje em São Paulo) e o fio');
})().catch((e) => { console.error(e); process.exit(1); });
