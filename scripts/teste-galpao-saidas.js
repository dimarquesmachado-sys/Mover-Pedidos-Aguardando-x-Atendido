'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10b: O QUE MAIS SAI — o lado do SERVIDOR. O dono: "mapa de onde as caixas q mais saem … pense td q
   da pra bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios".

   As saídas são as separações do WMS: uma linha 'separacao' no histórico da empresa dona do produto. Aqui, com o código de produção:
     A  lib/galpao-historico › varrer: TODAS as linhas dos tipos pedidos de uma data pra cá (a de antes fica de fora; a do instante
        entra), na ordem do arquivo, sem página; `antiga` é a mais antiga LIDA (de qualquer tipo); o arquivo maior que o que se lê
        (`inteiro` false); o arquivo que não dá pra ler (erro, não lista vazia); o que não existe (vazio de verdade);
     B  lib/galpao-estoque › lancamentosDesde: a separação DE VERDADE (definir + separar) vira a linha que o relatório lê;
     C  lib/galpao-saidas: o dia de Brasília, o começo do período (a meia-noite de Brasília), a soma por produto e posição (as vezes
        e as unidades; a quantidade que falta vem do antes − depois; a linha que não dá pra ler fica de fora e é CONTADA; o nome mais
        novo; as listas; o carimbo da dona) e a junção das empresas (a ordem; os dias sem buraco, o parado com zero);
     D  a rota GET <prefixo>/galpao-relatorios-saidas: SÓ ADMIN, só GET; o período (dias); as duas empresas somadas (a da vizinha
        carimbada); a vizinha fora do ar não esconde o que é daqui — e é DITA; o histórico daqui que não leu é erro (500), não
        "não saiu nada"; `completo` / `lido_desde` quando a leitura cortou antes do começo do período; o nome de quem separou NÃO vai;
     E  a ligação de verdade (lib/checkout/rotas-operacao): Girassol ↔ GOOD (cada uma soma o histórico das duas, do arquivo de
        verdade de cada uma), a AMB (WMS desligado) responde "desligado". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-saidas-'));
const H = require('../lib/galpao-historico');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-saidas');
const RR = require('../lib/checkout/rotas-galpao-relatorios');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
/* uma linha do histórico, como a contagem grava */
const sep = (quando, sku, endereco, qtd, extra) => Object.assign({ id: 'x' + quando + sku, tipo: 'separacao', quando, quem: 'lucas', sku, chave: String(sku).toUpperCase(), nome: 'Produto ' + sku,
  celulas: [{ endereco, antes: 50, depois: 50 - (qtd || 0) }] }, qtd == null ? {} : { qtd }, extra);

(async () => {
  /* ═══ A — o histórico: varrer ═══ */
  { const arq = path.join(tmp, 'a.jsonl'), h = H.criar({ arquivo: arq });
    assert.deepStrictEqual(h.varrer({ tipos: ['separacao'] }), { ok: true, linhas: [], inteiro: true, antiga: null, descartadas: 0 }, 'o arquivo que ainda não existe: vazio de verdade');
    h.registrar({ id: '1', tipo: 'contagem', quando: '2026-12-01T10:00:00.000Z', sku: 'A', celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 9 }] });
    h.registrar(sep('2026-12-05T10:00:00.000Z', 'A', 'A-01-01-01', 2));
    h.registrar({ id: '3', tipo: 'mover', quando: '2026-12-06T10:00:00.000Z', sku: 'A', qtd: 1, celulas: [{ endereco: 'A-01-01-01', antes: 7, depois: 6 }, { endereco: 'B-01-01-01', antes: 0, depois: 1 }] });
    h.registrar(sep('2026-12-07T10:00:00.000Z', 'A', 'A-01-01-01', 1));
    h.registrar(sep('2026-12-09T10:00:00.000Z', 'B', 'B-01-01-01', 4));
    const ids = (r) => r.linhas.map((l) => l.quando.slice(8, 10) + l.tipo[0]);
    let r = h.varrer({ tipos: ['separacao'] });
    assert.deepStrictEqual([r.ok, ids(r), r.inteiro, r.antiga], [true, ['05s', '07s', '09s'], true, '2026-12-01T10:00:00.000Z'], 'só o tipo pedido, na ordem do arquivo; a mais antiga LIDA é de qualquer tipo');
    assert.deepStrictEqual(ids(h.varrer({ tipos: ['separacao', 'mover'] })), ['05s', '06m', '07s', '09s'], 'vários tipos');
    assert.deepStrictEqual([ids(h.varrer({ tipos: ['separacao'], desde: '2026-12-07T10:00:00.000Z' })), ids(h.varrer({ tipos: ['separacao'], desde: '2026-12-07T10:00:00.001Z' })), ids(h.varrer({ tipos: ['separacao'], desde: '2027-01-01T00:00:00.000Z' }))],
      [['07s', '09s'], ['09s'], []], 'de uma data pra cá: a do instante entra, a de antes não');
    assert.deepStrictEqual([ids(h.varrer({})), ids(h.varrer()), ids(h.varrer({ tipos: 'separacao' })), ids(h.varrer({ tipos: [] }))], [[], [], [], []], 'sem dizer o tipo, nenhuma linha (nunca "todas" por engano)');
    assert.strictEqual(h.varrer({ tipos: ['separacao'], desde: null }).linhas.length, 3, 'sem data: desde o começo do que foi lido');
    /* não é página: passa do limite do ler() */
    const arqG = path.join(tmp, 'a-grande.jsonl'), hg = H.criar({ arquivo: arqG });
    for (let i = 0; i < H.LIMITE_MAX + 50; i++) hg.registrar(sep(new Date(Date.UTC(2026, 11, 5, 0, 0, i)).toISOString(), 'A', 'A-01-01-01', 1));
    assert.strictEqual(hg.varrer({ tipos: ['separacao'] }).linhas.length, H.LIMITE_MAX + 50, 'todas as linhas, sem o teto de página do ler()');
    assert.strictEqual(hg.ler({ limite: 99999 }).linhas.length, H.LIMITE_MAX, '(o ler() continua com a página dele)');
    /* o arquivo maior do que se lê: só o fim — `inteiro` false e a mais antiga LIDA */
    const hc = H.criar({ arquivo: arqG, maxLer: 2000 });
    r = hc.varrer({ tipos: ['separacao'] });
    assert.ok(r.ok && r.inteiro === false && r.linhas.length > 0 && r.linhas.length < 50 && r.antiga === r.linhas[0].quando && r.antiga > '2026-12-05T00:00:00.000Z', 'cortado: ' + JSON.stringify([r.inteiro, r.linhas.length, r.antiga]));
    /* não dá pra ler (o caminho é uma pasta): ERRO — não "nenhuma linha" */
    fs.mkdirSync(path.join(tmp, 'pasta.jsonl'));
    assert.deepStrictEqual(H.criar({ arquivo: path.join(tmp, 'pasta.jsonl') }).varrer({ tipos: ['separacao'] }), { ok: false, erro: 'não consegui ler o histórico do galpão' });
    /* a linha estragada no meio não derruba; a linha sem data não entra num período */
    fs.appendFileSync(arq, '{"estragada":\n' + JSON.stringify({ id: '9', tipo: 'separacao', sku: 'Z', qtd: 1, celulas: [{ endereco: 'A-01-01-01' }] }) + '\n');
    assert.deepStrictEqual([h.varrer({ tipos: ['separacao'] }).linhas.length, h.varrer({ tipos: ['separacao'], desde: '2026-12-01T00:00:00.000Z' }).linhas.length, h.varrer({ tipos: ['separacao'] }).antiga], [4, 3, '2026-12-01T10:00:00.000Z']); }

  /* ═══ B — a contagem: a separação de verdade vira a linha ═══ */
  { const e = GE.criar({ arquivo: path.join(tmp, 'b', 'galpao-estoque.json') });
    const t = (d, h) => Date.UTC(2026, 11, d, h, 0, 0);
    assert.ok(e.definir({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 10, quem: 'ana', agora: t(10, 12), produto: { id: 1, nome: 'Lixa 80', codigo: 'KJ-1' } }).ok);
    assert.ok(e.separar({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 3, quem: 'lu', agora: t(11, 12), lista: 'L1' }).ok);
    assert.ok(e.separar({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 2, quem: 'lu', agora: t(12, 12) }).ok);
    const r = e.lancamentosDesde({ tipos: ['separacao'] });
    assert.deepStrictEqual([r.ok, r.inteiro, r.antiga, r.linhas.map((l) => [l.tipo, l.quando, l.sku, l.chave, l.nome, l.qtd, l.lista || null, l.celulas])],
      [true, true, '2026-12-10T12:00:00.000Z', [['separacao', '2026-12-11T12:00:00.000Z', 'KJ-1', 'KJ-1', 'Lixa 80', 3, 'L1', [{ endereco: 'D-01-01-01', antes: 10, depois: 7 }]],
        ['separacao', '2026-12-12T12:00:00.000Z', 'KJ-1', 'KJ-1', 'Lixa 80', 2, null, [{ endereco: 'D-01-01-01', antes: 7, depois: 5 }]]]], 'a separação de verdade, como o relatório lê');
    assert.deepStrictEqual(e.lancamentosDesde({ tipos: ['separacao'], desde: '2026-12-12T00:00:00.000Z' }).linhas.map((l) => l.qtd), [2]);
    /* e a soma dela */
    const s = G.somar(r.linhas, null);
    assert.deepStrictEqual([s.saidas, s.por_dia, s.listas, s.sem_lista, s.ignoradas], [[{ sku: 'KJ-1', nome: 'Lixa 80', endereco: 'D-01-01-01', vezes: 2, unidades: 5, ultima: '2026-12-12T12:00:00.000Z' }],
      { '2026-12-11': { vezes: 1, unidades: 3 }, '2026-12-12': { vezes: 1, unidades: 2 } }, 1, 1, 0]); }

  /* ═══ C — a conta ═══ */
  { /* o dia de Brasília: 03:00 UTC é a meia-noite de lá */
    assert.deepStrictEqual([G.diaDe('2026-12-13T02:59:59.999Z'), G.diaDe('2026-12-13T03:00:00.000Z'), G.diaDe('2026-01-01T01:00:00.000Z'), G.diaDe(Date.parse('2026-12-13T12:00:00.000Z')), G.diaDe('ontem'), G.diaDe(null), G.diaDe(''),
      G.diaDe(8.64e15), G.diaDe(-8.64e15), G.diaDe('+275760-09-13T00:00:00.000Z'), G.diaDe('0999-06-01T12:00:00.000Z'), G.diaDe(NaN), G.diaDe(Infinity)],
      ['2026-12-12', '2026-12-13', '2025-12-31', '2026-12-13', '', '', '', '', '', '', '0999-06-01', '', ''],
      'o que não é data não é dia — nem a data na beira do que o relógio conta (menos 3 h não é data: não estoura) nem o ano de 6 algarismos');
    assert.deepStrictEqual([G.diasDe('7'), G.diasDe(30), G.diasDe('7.9'), G.diasDe(1), G.diasDe(0), G.diasDe('-3'), G.diasDe('x'), G.diasDe(null), G.diasDe(undefined), G.diasDe(99999), G.diasDe(G.DIAS_MAX)],
      [7, 30, 7, 1, null, null, null, null, null, G.DIAS_MAX, G.DIAS_MAX], 'os dias pedidos: de 1 ao teto; o resto é "desde o começo"');
    const agora = Date.parse('2026-12-13T14:30:00.000Z');   /* 11:30 em Brasília */
    assert.deepStrictEqual([G.desdeDe(1, agora), G.desdeDe(7, agora), G.desdeDe(30, agora), G.desdeDe(0, agora), G.desdeDe('x', agora), G.desdeDe(7, NaN)],
      ['2026-12-13T03:00:00.000Z', '2026-12-07T03:00:00.000Z', '2026-11-14T03:00:00.000Z', null, null, null], '"hoje" começa na meia-noite de Brasília; 7 dias contam com hoje');
    /* tarde da noite em UTC ainda é o MESMO dia em Brasília; de madrugada em UTC ainda é o dia ANTERIOR lá */
    assert.deepStrictEqual([G.desdeDe(1, Date.parse('2026-12-14T02:00:00.000Z')), G.desdeDe(1, Date.parse('2026-12-14T03:00:00.000Z'))], ['2026-12-13T03:00:00.000Z', '2026-12-14T03:00:00.000Z']);

    const L = [
      sep('2026-12-12T15:00:00.000Z', 'kj-1', ' d-01-01-01 ', 2, { lista: 'L1', nome: 'Lixa velha' }),
      sep('2026-12-13T01:00:00.000Z', 'KJ-1', 'D-01-01-01', 3, { lista: 'L2', nome: 'Lixa nova' }),             /* 12/12 22:00 em Brasília: ainda é dia 12 */
      sep('2026-12-13T12:00:00.000Z', 'KJ-1', 'D-03-01-01', 4, { lista: 'L2', nome: 'Lixa nova' }),             /* o mesmo produto, de outra posição: outra linha */
      sep('2026-12-13T13:00:00.000Z', 'KJ-2', 'A-01-01-01', null, { nome: 'Disco' }),                           /* sem o `qtd`: o que a posição perdeu… */
      sep('2026-12-13T13:00:00.000Z', 'KJ-3', 'A-01-01-01', null, { celulas: [{ endereco: 'A-01-01-01' }] }),   /* …que aqui não dá pra saber: fora, contada */
      sep('2026-12-13T13:00:00.000Z', 'KJ-4', '', 5),                                                           /* sem posição: fora, contada */
      sep('sem data', 'KJ-5', 'A-01-01-01', 5),                                                                 /* sem data: fora, contada */
      Object.assign(sep('2026-12-13T13:00:00.000Z', '', 'A-01-01-01', 5), { chave: '' }),                       /* sem produto: fora, contada */
      sep('2026-12-13T13:00:00.000Z', 'KJ-6', 'A-01-01-01', -2, { celulas: [{ endereco: 'A-01-01-01', antes: 3, depois: 9 }] }),   /* quantidade negativa e a posição que "ganhou": fora, contada */
      { tipo: 'mover', quando: '2026-12-13T13:00:00.000Z', sku: 'KJ-1', chave: 'KJ-1', qtd: 99, celulas: [{ endereco: 'D-01-01-01', antes: 99, depois: 0 }] },   /* não é saída: nem conta, nem é "ignorada" */
      null, 'texto',
    ];
    L[3].celulas = [{ endereco: 'A-01-01-01', antes: 8, depois: 5 }];
    const a = G.somar(L, null);
    assert.deepStrictEqual(a.saidas, [
      { sku: 'KJ-1', nome: 'Lixa nova', endereco: 'D-01-01-01', vezes: 2, unidades: 5, ultima: '2026-12-13T01:00:00.000Z' },
      { sku: 'KJ-1', nome: 'Lixa nova', endereco: 'D-03-01-01', vezes: 1, unidades: 4, ultima: '2026-12-13T12:00:00.000Z' },
      { sku: 'KJ-2', nome: 'Disco', endereco: 'A-01-01-01', vezes: 1, unidades: 3, ultima: '2026-12-13T13:00:00.000Z' },
    ], 'por produto e posição (a posição e o SKU sem diferença de caixa nem de espaço; o nome e o SKU da saída mais nova); a quantidade que faltou veio do antes − depois');
    assert.deepStrictEqual([a.por_dia, a.listas, a.sem_lista, a.ignoradas], [{ '2026-12-12': { vezes: 2, unidades: 5 }, '2026-12-13': { vezes: 2, unidades: 7 } }, 2, 1, 5],
      'os dias são os de Brasília; 2 listas diferentes e 1 saída sem lista; 5 linhas que não dão pra ler ficam fora — e são contadas');
    assert.ok(!JSON.stringify(a).includes('lucas'), 'o nome de quem separou não entra na soma');
    /* o nome que só a saída mais velha tinha fica */
    assert.strictEqual(G.somar([sep('2026-12-12T15:00:00.000Z', 'N', 'A-01-01-01', 1, { nome: 'Com nome' }), sep('2026-12-13T15:00:00.000Z', 'N', 'A-01-01-01', 1, { nome: '' })], null).saidas[0].nome, 'Com nome');
    assert.strictEqual(G.somar([sep('2026-12-13T15:00:00.000Z', 'N', 'A-01-01-01', 1, { nome: '' }), sep('2026-12-12T15:00:00.000Z', 'N', 'A-01-01-01', 1, { nome: 'Da velha' })], null).saidas[0].nome, 'Da velha');
    /* o carimbo da dona (o produto da vizinha, como no /localizacao-tudo) */
    const b = G.somar([L[0]], { id: 'good', nome: 'GOOD' });
    assert.deepStrictEqual(b.saidas, [{ sku: 'kj-1', nome: 'Lixa velha', endereco: 'D-01-01-01', vezes: 1, unidades: 2, ultima: '2026-12-12T15:00:00.000Z', empresa: 'good', empresa_nome: 'GOOD' }]);
    assert.deepStrictEqual([G.somar([L[0]], { id: 'good' }).saidas[0].empresa_nome, 'empresa' in G.somar([L[0]], {}).saidas[0], G.somar(null, null), G.somar('x', null).saidas],
      ['good', false, { saidas: [], por_dia: {}, listas: 0, sem_lista: 0, ignoradas: 0 }, []], 'sem o nome, o id; sem dona, sem carimbo; sem linhas, nada');

    /* o "tudo" (sem `de`) não corta o fim da série (Codex, 13/12/2026) */
    { const t = G.juntar([{ saidas: [], por_dia: { '2026-12-05': { vezes: 1, unidades: 1 }, '2028-01-01': { vezes: 1, unidades: 1 } } }], null, null).por_dia;
      assert.deepStrictEqual([t[0].dia, t[t.length - 1].dia, t.length], ['2026-12-05', '2028-01-01', 393]); }
    /* a junção: mais vezes primeiro (no empate, mais unidades; depois a posição e o produto); os dias em ordem e SEM buraco */
    const j = G.juntar([a, b, null], '2026-12-10', '2026-12-14');
    assert.deepStrictEqual(j.saidas.map((s) => [s.sku, s.endereco, s.empresa || '', s.vezes, s.unidades]),
      [['KJ-1', 'D-01-01-01', '', 2, 5], ['KJ-1', 'D-03-01-01', '', 1, 4], ['KJ-2', 'A-01-01-01', '', 1, 3], ['kj-1', 'D-01-01-01', 'good', 1, 2]]);
    assert.deepStrictEqual(j.por_dia, [{ dia: '2026-12-10', vezes: 0, unidades: 0 }, { dia: '2026-12-11', vezes: 0, unidades: 0 }, { dia: '2026-12-12', vezes: 3, unidades: 7 }, { dia: '2026-12-13', vezes: 2, unidades: 7 }, { dia: '2026-12-14', vezes: 0, unidades: 0 }],
      'o dia parado entra com zero; o das duas empresas somado');
    assert.deepStrictEqual([j.listas, j.sem_lista, j.ignoradas], [3, 1, 5]);
    assert.deepStrictEqual([G.juntar([a], null, null).por_dia.map((d) => d.dia), G.juntar([a], 'x', '2026-12-13').por_dia.length, G.juntar([], null, null), G.juntar(null, '2026-12-12', '2026-12-13').por_dia.length, G.juntar([], '2026-12-14', '2026-12-10').por_dia,
      G.juntar([], '2026-13-45', '2026-12-10').por_dia, G.juntar([a], '2026-13-45', '2026-12-14').por_dia.map((d) => d.dia)],
      [['2026-12-12', '2026-12-13'], 2, { saidas: [], por_dia: [], listas: 0, sem_lista: 0, ignoradas: 0 }, 2, [], [], ['2026-12-12', '2026-12-13', '2026-12-14']],
      'sem o período: do 1º ao último dia com saída; o período ao contrário (e sem saída): nenhum dia; o dia que não existe não é dia (sem começo e sem saída, nenhum dia; com saída, do 1º dia dela)');
    /* (Codex #1287) A SÉRIE NUNCA CORTA UM DIA QUE TEM SAÍDA: o "tudo" de mais de um ano vai até o último dia (o teto de 367 dias deixava
       os mais novos de fora — a média, o pico e o período da tela não batiam com o total) */
    { const longo = G.somar([sep('2026-12-05T15:00:00.000Z', 'A', 'A-01-01-01', 2), sep('2028-01-01T15:00:00.000Z', 'A', 'A-01-01-01', 3)], null), jl = G.juntar([longo], null, '2028-01-01');
      const soma = (s, campo) => s.reduce((n, d) => n + d[campo], 0);
      assert.deepStrictEqual([jl.por_dia.length, jl.por_dia[0], jl.por_dia[392], soma(jl.por_dia, 'vezes'), soma(jl.por_dia, 'unidades'), jl.por_dia[26].dia, jl.por_dia[27].dia, jl.por_dia[391].dia],
        [393, { dia: '2026-12-05', vezes: 1, unidades: 2 }, { dia: '2028-01-01', vezes: 1, unidades: 3 }, 2, 5, '2026-12-31', '2027-01-01', '2027-12-31'], 'de 05/12/2026 a 01/01/2028: 393 dias seguidos, as duas saídas dentro');
      /* a saída de DEPOIS do fim pedido e a de ANTES do começo pedido abrem a série — também com o período ao contrário */
      const dd = (x) => x.por_dia.map((d) => d.dia).join(' ');
      assert.deepStrictEqual([dd(G.juntar([a], '2026-12-13', '2026-12-13')), dd(G.juntar([a], '2026-12-10', '2026-12-12')), dd(G.juntar([a], '2026-12-14', '2026-12-10')), dd(G.juntar([a], '2026-12-13', null)), dd(G.juntar([a], null, '2026-12-12'))],
        ['2026-12-12 2026-12-13', '2026-12-10 2026-12-11 2026-12-12 2026-12-13', '2026-12-12 2026-12-13', '2026-12-12 2026-12-13', '2026-12-12 2026-12-13']);
      /* o dia que NÃO EXISTE não abre nem fecha o período (o mês 00 não é data — a série sairia vazia, com saída; o 31 de novembro o motor
         lê como 1º de dezembro — a série começaria num dia que ninguém pediu): vale o 1º e o último dia com saída */
      assert.deepStrictEqual(['2026-00-10', '2026-11-31', '2026-02-30', '2026-12-1', '12/12/2026', 20261210].map((de) => dd(G.juntar([a], de, '2026-12-13'))), Array(6).fill('2026-12-12 2026-12-13'));
      assert.deepStrictEqual(['2026-12-32', '2027-02-30', '2026-13-01', 'amanhã'].map((ate) => dd(G.juntar([a], '2026-12-12', ate))), Array(4).fill('2026-12-12 2026-12-13'));
      /* a DATA ABSURDA (o relógio errado gravado numa linha — a trava de 100 anos do conserto automático): a série não vira um laço de
         milhões de dias e NÃO é cortada — sai só com os dias que têm saída (sem o zero dos parados); até 100 anos, dia por dia */
      const dia0 = Date.parse('2026-01-01T00:00:00.000Z'), mais = (n) => new Date(dia0 + n * 86400000).toISOString().slice(0, 10), pd = (dias) => ({ saidas: [], por_dia: Object.fromEntries(dias.map((d, i) => [d, { vezes: i + 1, unidades: 10 * (i + 1) }])) });
      const velha = G.juntar([pd(['1800-01-01', '2026-12-13'])], null, '2026-12-14');
      /* (o tamanho primeiro, e só as pontas: comparar duas listas de dezenas de milhares de dias inteiras estoura a memória do teste) */
      assert.deepStrictEqual([velha.por_dia.length, velha.por_dia[0], velha.por_dia[velha.por_dia.length - 1]], [2, { dia: '1800-01-01', vezes: 1, unidades: 10 }, { dia: '2026-12-13', vezes: 2, unidades: 20 }],
        'de 1800 pra cá: os dois dias com saída, nada cortado (o dia pedido sem saída não entra)');
      const naTrava = G.juntar([pd(['2026-01-01', mais(36599)])], null, null).por_dia, passou = G.juntar([pd(['2026-01-01', mais(36600)])], null, null).por_dia;
      assert.deepStrictEqual([naTrava.length, naTrava[0].vezes, naTrava[1].vezes, naTrava[naTrava.length - 1], passou.length, passou[0], passou[passou.length - 1]],
        [36600, 1, 0, { dia: mais(36599), vezes: 2, unidades: 20 }, 2, { dia: '2026-01-01', vezes: 1, unidades: 10 }, { dia: mais(36600), vezes: 2, unidades: 20 }], '36.600 dias: ainda dia por dia; um a mais: só os dias com saída');
      for (const x of [G.juntar([a], '2026-12-13', '2026-12-13'), G.juntar([a, b], '2026-12-14', '2026-12-10'), G.juntar([a, b], null, null)])
        assert.deepStrictEqual([soma(x.por_dia, 'vezes'), soma(x.por_dia, 'unidades')], [soma(x.saidas, 'vezes'), soma(x.saidas, 'unidades')], 'a soma da série é a das saídas'); }
    /* quem manda na ordem são as VEZES (o de mais unidades com menos vezes vem depois) */
    assert.deepStrictEqual(G.juntar([{ saidas: [{ sku: 'POUCAS', endereco: 'A-01-01-01', vezes: 1, unidades: 100 }, { sku: 'MUITAS', endereco: 'B-01-01-01', vezes: 5, unidades: 5 }], por_dia: {} }]).saidas.map((s) => s.sku), ['MUITAS', 'POUCAS']);
    /* o empate é sempre igual (a ordem não muda de uma leitura pra outra) */
    const e1 = { saidas: [{ sku: 'B', endereco: 'B-01-01-01', vezes: 1, unidades: 1 }, { sku: 'A', endereco: 'B-01-01-01', vezes: 1, unidades: 1 }, { sku: 'Z', endereco: 'A-01-01-01', vezes: 1, unidades: 1 }, { sku: 'C', endereco: 'C-01-01-01', vezes: 1, unidades: 9 }], por_dia: {} };
    assert.deepStrictEqual(G.juntar([e1]).saidas.map((s) => s.sku), ['C', 'Z', 'A', 'B']);
    assert.deepStrictEqual(G.juntar([{ saidas: e1.saidas.slice().reverse(), por_dia: {} }]).saidas.map((s) => s.sku), ['C', 'Z', 'A', 'B']); }

  /* ═══ D — a rota ═══ */
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const AGORA = Date.parse('2026-12-13T14:30:00.000Z');
  const criarRota = (extra) => RR.criar(Object.assign({ prefixo: '/g', json, validarSessao: (c) => c || null, marca, souAdmin: (n) => n === 'chefe', agora: () => AGORA, empresaId: 'girassol', empresaNome: 'Girassol' }, extra));
  const chamar = async (h, method, rota, quem) => { const res = { writeHead(st) { this.st = st; }, end(b) { this.html = b; } }; const atendeu = await h({ headers: { cookie: quem } }, res, new URL('http://x/g' + rota), method); return Object.assign(res, { atendeu }); };
  const MEU = [sep('2026-12-06T12:00:00.000Z', 'KJ-1', 'D-01-01-01', 2, { lista: 'L1' }), sep('2026-12-12T12:00:00.000Z', 'KJ-1', 'D-01-01-01', 3, { lista: 'L2' }), sep('2026-12-13T12:00:00.000Z', 'KJ-2', 'A-01-01-01', 1)];
  const DELA = [sep('2026-12-12T13:00:00.000Z', 'GD-1', 'D-01-01-01', 7, { lista: 'L1' }), sep('2026-11-20T13:00:00.000Z', 'GD-2', 'B-01-01-01', 4)];
  const leitor = (linhas, extra) => { const pedidos = []; const f = (o) => { pedidos.push(JSON.parse(JSON.stringify(o))); return Object.assign({ ok: true, linhas: linhas.filter((l) => o.tipos.indexOf(l.tipo) >= 0 && (!o.desde || l.quando >= o.desde)), inteiro: true, antiga: linhas.length ? linhas[0].quando : null }, extra); }; f.pedidos = pedidos; return f; };
  { const meu = leitor(MEU), dela = leitor(DELA);
    const h = criarRota({ lancamentosDesde: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: dela } }) });
    /* só admin, só GET — e o que não é dela não é com ela */
    assert.deepStrictEqual([(await chamar(h, 'GET', '/galpao-relatorios-saidas', '')).st, (await chamar(h, 'GET', '/galpao-relatorios-saidas', 'lucas')).st, (await chamar(h, 'GET', '/galpao-relatorios-saidas', 'lucas')).corpo,
      (await chamar(h, 'POST', '/galpao-relatorios-saidas', 'chefe')).st, (await chamar(h, 'POST', '/galpao-relatorios-saidas', 'lucas')).st], [401, 403, { ok: false, erro: 'só admin' }, 405, 403]);
    assert.strictEqual(meu.pedidos.length + dela.pedidos.length, 0, 'quem não é admin (ou o método errado) nem chega a ler o histórico');
    for (const rota of ['/galpao-relatorios-saida', '/galpao-relatorios-saidas-x', '/galpao-relatorios-saidas/', '/galpao-relatorios-x']) assert.strictEqual((await chamar(h, 'GET', rota, 'chefe')).atendeu, false, rota + ': não é com ela');
    assert.strictEqual((await chamar(criarRota({ lancamentosDesde: meu, souAdmin: () => 'sim' }), 'GET', '/galpao-relatorios-saidas', 'chefe')).st, 403, 'admin é o `true` da regra');
    /* os últimos 7 dias: a meia-noite de Brasília de 07/12 pra cá, das duas empresas (a da vizinha carimbada) */
    let x = await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=7', 'chefe');
    assert.deepStrictEqual([x.atendeu, x.st, meu.pedidos, dela.pedidos], [true, 200, [{ tipos: ['separacao'], desde: '2026-12-07T03:00:00.000Z' }], [{ tipos: ['separacao'], desde: '2026-12-07T03:00:00.000Z' }]], 'as duas leem as separações do mesmo período');
    assert.deepStrictEqual(x.corpo, { ok: true, dias: 7, desde: '2026-12-07T03:00:00.000Z', ate: '2026-12-13T14:30:00.000Z', completo: true, lido_desde: null,
      saidas: [{ sku: 'GD-1', nome: 'Produto GD-1', endereco: 'D-01-01-01', vezes: 1, unidades: 7, ultima: '2026-12-12T13:00:00.000Z', empresa: 'good', empresa_nome: 'GOOD' },
        { sku: 'KJ-1', nome: 'Produto KJ-1', endereco: 'D-01-01-01', vezes: 1, unidades: 3, ultima: '2026-12-12T12:00:00.000Z' },
        { sku: 'KJ-2', nome: 'Produto KJ-2', endereco: 'A-01-01-01', vezes: 1, unidades: 1, ultima: '2026-12-13T12:00:00.000Z' }],
      por_dia: ['07', '08', '09', '10', '11'].map((d) => ({ dia: '2026-12-' + d, vezes: 0, unidades: 0 })).concat([{ dia: '2026-12-12', vezes: 2, unidades: 10 }, { dia: '2026-12-13', vezes: 1, unidades: 1 }]),
      listas: 2, sem_lista: 1, ignoradas: 0, leituras: [{ id: 'girassol', nome: 'Girassol', propria: true, completo: true, lido_desde: null, ignoradas: 0, listas: 1 }, { id: 'good', nome: 'GOOD', completo: true, lido_desde: null, ignoradas: 0, listas: 1 }], vizinha: { id: 'good', nome: 'GOOD' } }, 'a resposta inteira: o período, as saídas das duas (mais vezes/unidades primeiro), cada dia do período e a vizinha');
    assert.ok(!JSON.stringify(x.corpo).includes('lucas') && !/"quem"/.test(JSON.stringify(x.corpo)), 'o nome de quem separou não vai');
    /* sem os dias (ou com um valor que não é número): desde o começo — e os dias vão do 1º com saída até hoje */
    for (const q of ['', '?dias=', '?dias=0', '?dias=abc', '?dias=-5', '?outra=7']) {
      x = await chamar(h, 'GET', '/galpao-relatorios-saidas' + q, 'chefe');
      assert.deepStrictEqual([x.st, x.corpo.dias, x.corpo.desde, x.corpo.saidas.length, x.corpo.por_dia[0].dia, x.corpo.por_dia[x.corpo.por_dia.length - 1].dia, x.corpo.por_dia.length, meu.pedidos[meu.pedidos.length - 1].desde],
        [200, null, null, 4, '2026-11-20', '2026-12-13', 24, null], q + ': desde o começo');
    }
    x = await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=1', 'chefe');
    assert.deepStrictEqual([x.corpo.dias, x.corpo.desde, x.corpo.saidas.map((s) => s.sku), x.corpo.por_dia], [1, '2026-12-13T03:00:00.000Z', ['KJ-2'], [{ dia: '2026-12-13', vezes: 1, unidades: 1 }]], 'hoje');
    assert.deepStrictEqual([(await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=99999', 'chefe')).corpo.dias, (await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=7.9', 'chefe')).corpo.dias], [G.DIAS_MAX, 7]);
    /* nada no período: é ZERO de verdade (as duas leram) */
    x = await chamar(criarRota({ lancamentosDesde: leitor([]), vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor([]) } }) }), 'GET', '/galpao-relatorios-saidas?dias=2', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.saidas, x.corpo.por_dia, x.corpo.completo, x.corpo.vizinha], [200, [], [{ dia: '2026-12-12', vezes: 0, unidades: 0 }, { dia: '2026-12-13', vezes: 0, unidades: 0 }], true, { id: 'good', nome: 'GOOD' }]); }
  { /* (Codex #1287) o "tudo" de MAIS DE UM ANO: a série vai do 1º dia com saída até hoje, inteira (com o teto de 367 dias os dias mais novos
       ficavam de fora — e a média, o pico e o período da tela não batiam com o total das saídas) */
    const soma = (l, campo) => l.reduce((n, d) => n + d[campo], 0);
    const velho = leitor([sep('2026-12-05T12:00:00.000Z', 'KJ-1', 'D-01-01-01', 2)]), novo = leitor([sep('2028-01-01T12:00:00.000Z', 'GD-1', 'D-01-01-01', 3)]);
    const h = criarRota({ lancamentosDesde: velho, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: novo } }), agora: () => Date.parse('2028-01-01T18:00:00.000Z') });
    let x = await chamar(h, 'GET', '/galpao-relatorios-saidas', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.saidas.length, x.corpo.por_dia.length, x.corpo.por_dia[0], x.corpo.por_dia[392], soma(x.corpo.por_dia, 'vezes'), soma(x.corpo.por_dia, 'unidades'), soma(x.corpo.saidas, 'vezes'), soma(x.corpo.saidas, 'unidades')],
      [200, 2, 393, { dia: '2026-12-05', vezes: 1, unidades: 2 }, { dia: '2028-01-01', vezes: 1, unidades: 3 }, 2, 5, 2, 5]);
    /* o período pedido (366 dias, o teto) continua do tamanho dele */
    x = await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=99999', 'chefe');
    assert.deepStrictEqual([x.corpo.dias, x.corpo.por_dia.length, x.corpo.por_dia[0].dia, x.corpo.por_dia[365].dia, x.corpo.saidas.map((s) => s.sku)], [366, 366, '2027-01-01', '2028-01-01', ['GD-1']]);
    /* a saída com a data DEPOIS de agora (o relógio que andou) não fica fora da série: ela abre até o dia dela */
    const h2 = criarRota({ lancamentosDesde: leitor([sep('2026-12-13T12:00:00.000Z', 'KJ-1', 'D-01-01-01', 2), sep('2026-12-15T12:00:00.000Z', 'KJ-1', 'D-01-01-01', 4)]) });
    x = await chamar(h2, 'GET', '/galpao-relatorios-saidas?dias=2', 'chefe');
    assert.deepStrictEqual([x.corpo.por_dia.map((d) => d.dia + ' ' + d.vezes), soma(x.corpo.por_dia, 'unidades'), soma(x.corpo.saidas, 'unidades')], [['2026-12-12 0', '2026-12-13 1', '2026-12-14 0', '2026-12-15 1'], 6, 6]); }
  { /* a VIZINHA fora do ar não esconde o que é daqui — e a resposta DIZ */
    const meu = leitor(MEU);
    for (const [v, erro] of [[{ id: 'good', nome: 'GOOD' }, 'o WMS da GOOD não está no ar'], [{ id: 'good', nome: 'GOOD', local: {} }, 'o WMS da GOOD não está no ar'], [{ id: 'good', local: { lancamentosDesde: () => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }) } }, 'não consegui ler o histórico do galpão'],
      [{ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => { throw new Error('caiu'); } } }, 'caiu'], [{ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => null } }, 'sem resposta'], [{ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => ({ ok: true }) } }, 'sem resposta']]) {
      const x = await chamar(criarRota({ lancamentosDesde: meu, vizinha: () => v }), 'GET', '/galpao-relatorios-saidas?dias=7', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo.ok, x.corpo.saidas.map((s) => s.sku), x.corpo.vizinha], [200, true, ['KJ-1', 'KJ-2'], { id: 'good', nome: v.nome || 'good', erro }], 'a vizinha que não respondeu: ' + erro);
    }
    /* sem vizinha (o galpão de uma empresa só), a que estoura ao ser pedida e a "vizinha" que é a própria empresa: só o daqui, sem o campo */
    for (const viz of [undefined, () => null, () => { throw new Error('x'); }, () => ({ id: 'girassol', nome: 'Girassol', local: { lancamentosDesde: leitor(DELA) } }), () => ({ nome: 'sem id' })]) {
      const x = await chamar(criarRota({ lancamentosDesde: meu, vizinha: viz }), 'GET', '/galpao-relatorios-saidas', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo.saidas.length, 'vizinha' in x.corpo], [200, 2, false]);
    }
    /* o histórico DAQUI que não leu é erro — não "não saiu nada" */
    for (const [f, erro] of [[undefined, 'os relatórios estão sem o histórico do galpão'], [() => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }), 'não consegui ler o histórico do galpão'], [() => { throw new Error('disco'); }, 'disco'],
      [() => ({ ok: true, linhas: 'x' }), 'sem resposta'], [() => undefined, 'sem resposta']]) {
      const x = await chamar(criarRota({ lancamentosDesde: f, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor(DELA) } }) }), 'GET', '/galpao-relatorios-saidas', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo], [500, { ok: false, erro }], 'o daqui não leu: ' + erro);
    } }
  { /* a leitura que CORTOU (o arquivo é maior do que se lê): `completo` só quando o período começa depois do corte */
    const corte = '2026-12-10T00:00:00.000Z';
    const casos = [
      /* [o daqui, o da vizinha, dias] → [completo, lido_desde] */
      [[{ inteiro: false, antiga: corte }, {}, 3], [true, corte]],                          /* 11/12 03:00 pra cá: depois do corte */
      [[{ inteiro: false, antiga: corte }, {}, 7], [false, corte]],                         /* 07/12 pra cá: antes do corte */
      [[{ inteiro: false, antiga: corte }, {}, ''], [false, corte]],                        /* desde o começo */
      [[{}, { inteiro: false, antiga: corte }, 7], [false, corte]],                         /* quem cortou foi a vizinha */
      [[{ inteiro: false, antiga: '2026-12-08T00:00:00.000Z' }, { inteiro: false, antiga: corte }, 5], [false, corte]],   /* as duas: vale o corte mais NOVO (09/12 pra cá ainda pega antes dele) */
      [[{ inteiro: false, antiga: '2026-12-08T00:00:00.000Z' }, { inteiro: false, antiga: corte }, 3], [true, corte]],
      [[{ inteiro: false, antiga: null }, {}, 3], [false, null]],                           /* cortou e não se sabe onde: não dá pra garantir */
      [[{}, {}, 7], [true, null]],
    ];
    for (const [[m, d, dias], esperado] of casos) {
      const x = await chamar(criarRota({ lancamentosDesde: leitor(MEU, m), vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor(DELA, d) } }) }), 'GET', '/galpao-relatorios-saidas' + (dias ? '?dias=' + dias : ''), 'chefe');
      assert.deepStrictEqual([x.corpo.completo, x.corpo.lido_desde], esperado, JSON.stringify([m, d, dias]));
    }
    /* a vizinha que não respondeu não entra nessa conta (ela já é dita em `vizinha.erro`) */
    const x = await chamar(criarRota({ lancamentosDesde: leitor(MEU), vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => ({ ok: false, erro: 'fora' }) } }) }), 'GET', '/galpao-relatorios-saidas', 'chefe');
    assert.deepStrictEqual([x.corpo.completo, x.corpo.lido_desde, x.corpo.vizinha.erro], [true, null, 'fora']); }
  { /* sem o relógio dado, o de verdade */
    const x = await chamar(RR.criar({ prefixo: '/g', json, validarSessao: (c) => c || null, marca, souAdmin: () => true, lancamentosDesde: leitor([]) }), 'GET', '/galpao-relatorios-saidas?dias=1', 'chefe');
    assert.ok(x.st === 200 && Math.abs(Date.parse(x.corpo.ate) - Date.now()) < 60000 && x.corpo.desde === G.desdeDe(1, Date.now()) && x.corpo.por_dia.length === 1); }

  /* ═══ E — a ligação de verdade ═══ */
  { process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json'); process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
    const { criar: criarOp, PECAS } = require('../lib/checkout/rotas-operacao');
    const V = require('../lib/checkout/galpao-vizinha'); V._limpar();
    const Pc = (id, pasta) => {
      const pecas = {}; for (const n of PECAS) pecas[n] = () => {};
      return Object.assign(pecas, { tag: id.toUpperCase(), marca: require(path.join(raiz, pasta, 'painel-marca.js')),
        PAUSA_MS: 0, CACHE_DIR: path.join(tmp, 'op-' + id), locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: path.join(tmp, 'op-' + id, 'conf.json'),
        statusValores: {}, statusDetalhes: {}, statusMlSync: {}, ehAdmin: (n) => n === 'chefe', lerAdmins: () => ['chefe'],
        validarSessao: (c) => c || null, readBody: async (req) => req.corpo, json: (res, st, o) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(o)); },
        readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } },
        montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }) });
    };
    const ops = { girassol: criarOp('girassol', Pc('girassol', 'girassol-backup-offline')), good: criarOp('good', Pc('good', 'good-checkout-offline')), amb: criarOp('ambtotal', Pc('amb', 'amb-checkout-offline')) };
    const pref = { girassol: '/girassol-backup-offline', good: '/good-checkout-offline', amb: '/amb-checkout-offline' };
    const op = async (emp, method, rota, quem) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } }; await ops[emp]({ headers: { cookie: quem } }, res, new URL('http://x' + pref[emp] + rota), method); return res; };
    /* a separação de verdade em cada empresa, no arquivo que o WMS dela usa (a contagem dela, com o histórico ao lado) */
    const hoje = Date.now();
    const eG = GE.criar({ arquivo: path.join(tmp, 'op-girassol', 'galpao-estoque.json') }), eO = GE.criar({ arquivo: path.join(tmp, 'op-good', 'galpao-estoque.json') });
    assert.ok(eG.definir({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 10, quem: 'ana', agora: hoje - 5000, produto: { id: 1, nome: 'Lixa 80', codigo: 'KJ-1' } }).ok);
    assert.ok(eG.separar({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 3, quem: 'lu', agora: hoje - 4000, lista: 'L1' }).ok);
    assert.ok(eO.definir({ endereco: 'D-01-02-01', sku: 'GD-1', qtd: 20, quem: 'bia', agora: hoje - 3000, produto: { id: 2, nome: 'Disco', codigo: 'GD-1' } }).ok);
    assert.ok(eO.separar({ endereco: 'D-01-02-01', sku: 'GD-1', qtd: 8, quem: 'bia', agora: hoje - 2000 }).ok);
    assert.ok(eO.separar({ endereco: 'D-01-02-01', sku: 'GD-1', qtd: 1, quem: 'bia', agora: hoje - 1000 }).ok);
    for (const [emp, minha, dela] of [['girassol', ['KJ-1', 1, 3], ['GD-1', 2, 9, 'good']], ['good', ['GD-1', 2, 9], ['KJ-1', 1, 3, 'girassol']]]) {
      const x = await op(emp, 'GET', '/galpao-relatorios-saidas?dias=1', 'chefe');
      assert.ok(x.st === 200 && x.corpo.ok === true, emp + ': HTTP ' + x.st + ' ' + JSON.stringify(x.corpo).slice(0, 200));
      const de = (sku) => { const s = x.corpo.saidas.find((q) => q.sku === sku); return s ? [s.sku, s.vezes, s.unidades].concat(s.empresa ? [s.empresa] : []) : null; };
      assert.deepStrictEqual([de(minha[0]), de(dela[0]), x.corpo.saidas.length, x.corpo.completo, x.corpo.vizinha.erro, x.corpo.listas, x.corpo.sem_lista], [minha, dela, 2, true, undefined, 1, 2],
        emp + ': a tela de cada empresa soma as saídas das DUAS, do histórico de verdade de cada uma (a da vizinha com o nome dela)');
      assert.deepStrictEqual([(await op(emp, 'GET', '/galpao-relatorios-saidas', 'ana')).st, (await op(emp, 'GET', '/galpao-relatorios-saidas', '')).st, (await op(emp, 'POST', '/galpao-relatorios-saidas', 'chefe')).st], [403, 401, 405], emp + ': só o admin, só GET');
    }
    /* a AMB (o WMS desligado na ficha): "desligado" — nem lê histórico */
    const x = await op('amb', 'GET', '/galpao-relatorios-saidas', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo && x.corpo.ok, x.corpo && x.corpo.desligado], [404, false, true], 'a AMB: desligado — ' + JSON.stringify(x.corpo));
    /* a peça da empresa se apresenta à vizinha com os lançamentos dela */
    assert.ok(typeof V.de('girassol').local.lancamentosDesde === 'function' && typeof V.de('good').local.lancamentosDesde === 'function');
    assert.ok(require('../lib/galpao-versao').arquivos().map((a) => String(a.arquivo || a).split(path.sep).join('/')).some((q) => q.endsWith('lib/galpao-saidas.js')), 'lib/galpao-saidas.js na conta da versão do WMS');
    V._limpar(); }

  _fim = true;
  console.log('ok — 📊 o que mais sai (servidor): o histórico varrido por tipo e por data (sem página; o corte e o erro ditos), a separação de verdade lida, a soma por produto e posição (o que não dá pra ler fica fora e é contado), o período pela meia-noite de Brasília, a rota só admin com as duas empresas (a vizinha fora do ar é dita; o daqui que não leu é erro), `completo` quando a leitura cortou, e a ligação de verdade nas três empresas');
})().catch((er) => { console.error(er); process.exit(1); });
