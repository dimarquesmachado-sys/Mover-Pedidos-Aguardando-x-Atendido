'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 30/11 — LOCALIZAÇÃO (a contagem do galpão que começa em 01/12). Prova, com as peças de produção:
   A. o que tem em cada endereço (lib/galpao-estoque): lança, troca (não soma), tira, o mesmo produto em vários lugares
      soma no total, SKU sem diferença de caixa, De → Para parcial e total, as recusas, o histórico, o resumo por produto,
      e o arquivo ilegível NÃO vira vazio (recusa e não apaga);
   A2. a REFERÊNCIA da contagem (revisão de 30/11): cada contagem — e cada "não está aqui" — guarda o saldo do Bling e a
      fila DAQUELA hora (nasce pendente, a foto entra uma vez e só na contagem dela); mover leva junto (mesmo saldo junta,
      outro vira misto); aprovado fixa no número aprovado; o ambíguo que entrou desloca só as de antes; a rota tira a foto
      depois de gravar (id guardado = 1 chamada; sem depósito, Bling fora ou parado: o motivo; não espera Bling parado);
   B. a fila de pedidos de cada produto: ATENDIDO pelo manifesto do checkout (fora conferido, Full e sem snapshot; kit
      explode), AGUARDANDO pelo Bling (só a situação certa, kit pelo cache de kits ou pelo detalhe do produto, o pedido que
      ainda está no manifesto conta uma vez só), lista no máximo a cada 5 min, detalhe lido uma vez, teto de 25 por vez, o
      que falhou fica marcado "incompleto", e o bipe não espera o Bling mais que 4 s;
   C. as rotas: sessão, a tela com a marca das três, endereço tem que estar cadastrado, a trava de kit na 1ª vez do SKU,
      quem contou vem da sessão, De → Para, onde está o produto, 404 e fora do prefixo; cada empresa na pasta DELA;
   D. a tela: o leitor bipando no campo da quantidade (+1 por bipe do mesmo produto; código de outro produto recusado;
      número grande pede confirmação), o texto da fila e a foto — o código da página, rodado aqui;
   E. a montagem: rotas-operacao liga a peça com a trava de kit da contagem e a situação AGUARDANDO da empresa; a barra
      leva cada empresa pra tela dela; o cache de kits que a fila lê é o mesmo arquivo do checkout das três. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-loc-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-01T10:00:00Z');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const grava = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };

(async () => {
  /* ═══ A ═══ */
  const arqA = path.join(tmp, 'a', 'est.json'), est = GE.criar({ arquivo: arqA });
  assert.throws(() => GE.criar({}), /falta o arquivo/);
  assert.deepStrictEqual(est.doEndereco('A-01-01-01'), { ok: true, itens: [] }, 'sem arquivo = nada contado');
  let r = est.definir({ endereco: 'A-01-01-01', sku: ' abc-1 ', qtd: 5, produto: { nome: 'Lixa 125', ean: '7891234567895', img: 'https://x/i.png', id: 11 }, quem: 'joao', agora: T0 });
  const item1 = { endereco: 'A-01-01-01', sku: 'abc-1', qtd: 5, nome: 'Lixa 125', ean: '7891234567895', img: 'https://x/i.png', id: '11', contado_em: '2026-12-01T10:00:00.000Z', contado_por: 'joao' };
  /* a contagem nasce com a referência PENDENTE (a foto do Bling que a rota tira depois), ligada pelo id */
  assert.deepStrictEqual([r.referencia.sku, r.referencia.produto_id, r.item.ref.pendente, r.item.ref.id === r.referencia.id, r.item.ref.em], ['abc-1', '11', true, true, item1.contado_em]);
  /* 01/12 — e leva o LANÇAMENTO (o que a tela mostra no ↩️ Desfazer e o histórico guarda): o id é o da contagem */
  assert.deepStrictEqual(r.lancamento, { id: r.referencia.id, tipo: 'contagem', quando: item1.contado_em, quem: 'joao', sku: 'abc-1', nome: 'Lixa 125', celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 5 }] });
  delete r.referencia; delete r.item.ref; delete r.lancamento;
  assert.deepStrictEqual(r, { ok: true, item: item1, de: 0, locais: [{ endereco: 'A-01-01-01', qtd: 5, contado_em: item1.contado_em, contado_por: 'joao' }] });
  /* o mesmo produto (caixa diferente) no mesmo lugar: o número SUBSTITUI, e o que não veio do produto fica */
  r = est.definir({ endereco: 'A-01-01-01', sku: 'ABC-1', qtd: 3, quem: 'maria', agora: T0 + 1000 });
  assert.deepStrictEqual([r.de, r.item.qtd, r.item.nome, r.item.ean, r.item.contado_por], [5, 3, 'Lixa 125', '7891234567895', 'maria'], 'troca, não soma');
  /* "hoje contou a estante 1, amanhã acha o mesmo item na estante 3": soma no total */
  est.definir({ endereco: 'E-05-03-01', sku: 'abc-1', qtd: 4, quem: 'joao', agora: T0 + 86400000 });
  r = est.ondeEsta('Abc-1');
  assert.deepStrictEqual([r.ok, r.sku, r.codigo, r.total, r.locais.map((l) => [l.endereco, l.qtd])], [true, 'ABC-1', 'abc-1', 7, [['A-01-01-01', 3], ['E-05-03-01', 4]]]);
  assert.deepStrictEqual(est.ondeEsta('nunca'), { ok: true, sku: 'NUNCA', codigo: null, locais: [], total: 0 });
  for (const [q, oq] of [[-1, 'negativo'], [1.5, 'fração'], ['', 'vazio'], ['x', 'texto'], [GE.MAX_QTD + 1, 'acima do teto'], [null, 'nulo']]) {
    assert.ok(/quantidade inválida/.test(est.definir({ endereco: 'A-01-01-01', sku: 'abc-1', qtd: q }).erro), 'aceitou quantidade ' + oq);
  }
  assert.deepStrictEqual(est.definir({ endereco: 'A-01-01-01', sku: '  ', qtd: 1 }), { ok: false, erro: 'falta o SKU do produto' });
  assert.deepStrictEqual(est.definir({ endereco: '', sku: 'x', qtd: 1 }), { ok: false, erro: 'falta o endereço' });
  /* 02/12 — SKU comprido demais (um bipe que juntou vários códigos, um texto colado): recusado, nunca cortado — no lançar e
     no mover. O teto (120, o mesmo da rota do plano de compras) conta depois de tirar os espaços das pontas */
  { const SKU_LONGO = 'A'.repeat(GE.MAX_SKU + 1), ERRO = 'SKU inválido: mais de 120 caracteres (confira o que foi bipado)';
    assert.deepStrictEqual([GE.MAX_SKU, GE.erroDoSku('A'.repeat(120)), GE.erroDoSku('  ' + 'A'.repeat(120) + '  '), GE.erroDoSku(SKU_LONGO), GE.erroDoSku(' '), GE.erroDoSku(undefined)],
      [120, null, null, ERRO, 'falta o SKU do produto', 'falta o SKU do produto']);
    assert.deepStrictEqual(est.definir({ endereco: 'A-01-01-01', sku: SKU_LONGO, qtd: 1, agora: T0 + 1500 }), { ok: false, erro: ERRO });
    assert.deepStrictEqual(est.mover({ de: 'E-05-03-01', para: 'A-01-01-01', sku: 'abc-1' + 'x'.repeat(120), qtd: 1 }), { ok: false, erro: ERRO });
    assert.deepStrictEqual(est.mover({ de: 'E-05-03-01', para: 'A-01-01-01', sku: ' ', qtd: 1 }), { ok: false, erro: 'falta o SKU do produto' });
    assert.deepStrictEqual(est.ondeEsta(SKU_LONGO).total, 0, 'o comprido não entrou');
    /* exatamente 120 entra e move normal (num arquivo à parte, pra não mexer no resto deste teste) */
    const e120 = GE.criar({ arquivo: path.join(tmp, 'sku120', 'est.json') }), SKU_120 = ' ' + 'B'.repeat(120) + ' ';
    assert.deepStrictEqual([e120.definir({ endereco: 'A-01-01-01', sku: SKU_120, qtd: 2, agora: T0 }).ok, e120.mover({ de: 'A-01-01-01', para: 'E-05-03-01', sku: SKU_120, qtd: 1, agora: T0 + 1 }).ok, e120.ondeEsta(SKU_120).total], [true, true, 2]); }
  assert.strictEqual(est.ondeEsta('abc-1').total, 7, 'as recusas não gravaram nada');
  /* De → Para */
  r = est.mover({ de: 'E-05-03-01', para: 'A-01-01-01', sku: 'abc-1', qtd: 1, quem: 'ana', agora: T0 + 2000 });
  assert.deepStrictEqual([r.ok, r.de, r.para, r.locais.map((l) => [l.endereco, l.qtd])], [true, { endereco: 'E-05-03-01', qtd: 3 }, { endereco: 'A-01-01-01', qtd: 4 }, [['A-01-01-01', 4], ['E-05-03-01', 3]]]);
  assert.strictEqual(est.ondeEsta('abc-1').total, 7, 'mover não muda o total');
  assert.deepStrictEqual(est.mover({ de: 'E-05-03-01', para: 'A-01-01-01', sku: 'abc-1', qtd: 4 }), { ok: false, erro: 'em E-05-03-01 estão contados 3 — não dá pra mover 4' });
  assert.deepStrictEqual(est.mover({ de: 'E-05-03-01', para: 'E-05-03-01', sku: 'abc-1' }), { ok: false, erro: 'origem e destino são o mesmo endereço' });
  assert.deepStrictEqual(est.mover({ de: 'B-01-01-01', para: 'E-05-03-01', sku: 'abc-1' }), { ok: false, erro: 'esse produto não está contado em B-01-01-01' });
  assert.deepStrictEqual(est.mover({ de: 'E-05-03-01', para: 'A-01-01-01', sku: 'abc-1', qtd: 0 }), { ok: false, erro: 'quantidade inválida' });
  r = est.mover({ de: 'E-05-03-01', para: 'B-02-01-01', sku: 'abc-1', quem: 'ana', agora: T0 + 3000 });   /* sem qtd = tudo */
  assert.deepStrictEqual([r.de.qtd, r.para.qtd, est.doEndereco('E-05-03-01').itens, est.doEndereco('B-02-01-01').itens[0].nome], [0, 3, [], 'Lixa 125'], 'leva tudo e os dados do produto');
  assert.ok(!('E-05-03-01' in readJson(arqA).itens), 'endereço vazio sai do arquivo');
  { const d = readJson(arqA); d.itens['B-02-01-01'].ABC = Object.assign({}, d.itens['B-02-01-01']['ABC-1'], { sku: 'ABC', qtd: GE.MAX_QTD }); grava(arqA, d);
    est.definir({ endereco: 'A-01-01-02', sku: 'abc', qtd: 1 });
    assert.ok(/passaria de/.test(est.mover({ de: 'A-01-01-02', para: 'B-02-01-01', sku: 'abc' }).erro), 'teto no destino');
    est.definir({ endereco: 'A-01-01-02', sku: 'abc', qtd: 0 }); est.definir({ endereco: 'B-02-01-01', sku: 'abc', qtd: 0 }); }
  /* tirar (0) */
  r = est.definir({ endereco: 'B-02-01-01', sku: 'abc-1', qtd: 0, quem: 'ana', agora: T0 + 4000 });
  assert.deepStrictEqual([r.ok, r.item, r.de, r.locais.map((l) => l.endereco)], [true, null, 3, ['A-01-01-01']]);
  /* o resumo por produto (a base da aprovação) e o histórico, do mais novo pro mais velho */
  est.definir({ endereco: 'E-05-03-01', sku: 'p2', qtd: 2, produto: { nome: 'Parafuso' }, quem: 'joao', agora: T0 + 5000 });
  r = est.resumo();
  /* o ABC foi zerado no último lugar: fica como "contado 0" (a aprovação precisa poder baixar até zero) */
  assert.deepStrictEqual(r.produtos.map((p) => [p.chave, p.total, p.locais.length, p.nome]), [['ABC', 0, 0, 'Lixa 125'], ['ABC-1', 4, 1, 'Lixa 125'], ['P2', 2, 1, 'Parafuso']]);
  assert.strictEqual(r.produtos.find((p) => p.chave === 'ABC-1').ultimo_em, '2026-12-01T10:00:02.000Z');
  /* 01/12 — o histórico (scripts/teste-galpao-desfazer.js prova ele inteiro): uma linha por lançamento, a mais nova
     primeiro, com a posição, o que tinha e quanto ficou; o registro curto de dentro da contagem (`mov`) parou de crescer */
  const mv = est.historico({ limite: 3 });
  assert.deepStrictEqual([mv.ok, mv.mais, mv.linhas.map((m) => [m.tipo, m.sku, m.celulas[0].endereco, m.celulas[0].antes, m.celulas[0].depois])],
    [true, true, [['contagem', 'p2', 'E-05-03-01', 0, 2], ['contagem', 'abc-1', 'B-02-01-01', 3, 0], ['contagem', 'ABC', 'B-02-01-01', GE.MAX_QTD, 0]]]);
  assert.deepStrictEqual(est.historico({ limite: 50 }).linhas.filter((m) => m.tipo === 'mover').map((m) => [m.celulas.map((c) => [c.endereco, c.antes, c.depois]), m.qtd, m.quem]),
    [[[['E-05-03-01', 3, 0], ['B-02-01-01', 0, 3]], 3, 'ana'], [[['E-05-03-01', 4, 3], ['A-01-01-01', 3, 4]], 1, 'ana']]);
  assert.deepStrictEqual(readJson(arqA).mov, [], 'o registro curto de dentro da contagem não cresce mais');
  est.definir({ endereco: 'E-05-03-01', sku: 'p2', qtd: 3 });
  /* ilegível: recusa e não apaga */
  const antesA = fs.readFileSync(arqA, 'utf8');
  fs.writeFileSync(arqA, '{quebrado');
  assert.deepStrictEqual(est.definir({ endereco: 'A-01-01-01', sku: 'abc-1', qtd: 1 }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
  assert.deepStrictEqual(est.mover({ de: 'A-01-01-01', para: 'E-05-03-01', sku: 'abc-1' }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
  assert.strictEqual(fs.readFileSync(arqA, 'utf8'), '{quebrado', 'não apagou a contagem');
  for (const f of [() => est.doEndereco('A-01-01-01'), () => est.ondeEsta('abc-1'), () => est.resumo(), () => est.historico(), () => est.ultimoDe('joao')]) assert.strictEqual(f().ok, false);
  assert.deepStrictEqual(est.desfazer({ quem: 'joao', id: 'x' }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
  fs.writeFileSync(arqA, antesA);

  /* ═══ A2 — a REFERÊNCIA da contagem (revisão de 30/11): o saldo do Bling e a fila da HORA em que cada endereço foi
     contado; o "não está aqui" também; mover leva junto; a aprovação fixa; o ambíguo que entrou desloca as de antes ═══ */
  { const arq = path.join(tmp, 'ref', 'est.json'), e = GE.criar({ arquivo: arq });
    const refs = (k) => (e.resumo().produtos.find((p) => p.chave === k) || {}).refs;
    const sem = (l) => l.map((r) => { const o = Object.assign({}, r); delete o.id; return o; });
    let a = e.definir({ endereco: 'A-01-01-01', sku: 'r1', qtd: 5, produto: { id: 77 }, quem: 'joao', agora: T0 });
    assert.deepStrictEqual(sem(refs('R1')), [{ endereco: 'A-01-01-01', em: new Date(T0).toISOString(), pendente: true }], 'nasce pendente');
    assert.deepStrictEqual(e.referencia({ sku: 'R1', id: 'outro', bling: 3 }), { ok: true, achou: 0 }, 'foto de outra contagem não entra');
    assert.deepStrictEqual(e.referencia({ sku: 'r1', id: a.referencia.id, bling: '4', fila: { atendido: 2, aguardando: -1, aguardando_incompleto: 1 } }), { ok: true, achou: 1 });
    assert.deepStrictEqual(sem(refs('R1')), [{ endereco: 'A-01-01-01', em: new Date(T0).toISOString(), bling: 4, fila: { atendido: 2, aguardando: 0, incompleto: true } }], 'a foto: saldo e fila da hora');
    assert.deepStrictEqual(e.referencia({ sku: 'r1', id: a.referencia.id, bling: 9 }), { ok: true, achou: 0 }, 'a foto entra uma vez só');
    /* contou de novo antes da foto chegar: a foto velha não cai na contagem nova */
    const velha = e.definir({ endereco: 'A-01-01-02', sku: 'r1', qtd: 2, agora: T0 + 1 }).referencia.id;
    const nova = e.definir({ endereco: 'A-01-01-02', sku: 'r1', qtd: 3, agora: T0 + 2 }).referencia.id;
    assert.deepStrictEqual([e.referencia({ sku: 'r1', id: velha, bling: 1 }).achou, e.referencia({ sku: 'r1', id: nova, bling: null, erro: 'HTTP 503' }).achou], [0, 1]);
    assert.deepStrictEqual(sem(refs('R1'))[1], { endereco: 'A-01-01-02', em: new Date(T0 + 2).toISOString(), bling: null, fila: null, erro: 'HTTP 503' }, 'sem saldo: o motivo fica');
    e.referencia({ sku: 'r1', id: e.definir({ endereco: 'A-01-01-02', sku: 'r1', qtd: 3, agora: T0 + 3 }).referencia.id });
    assert.strictEqual(sem(refs('R1'))[1].erro, 'sem o saldo do Bling', 'sem saldo e sem motivo: um motivo');
    e.referencia({ sku: 'r1', id: e.definir({ endereco: 'A-01-01-02', sku: 'r1', qtd: 3, agora: T0 + 4 }).referencia.id, bling: 4 });
    /* o "não está aqui" também é contagem: guarda a foto dele */
    const z = e.definir({ endereco: 'E-05-03-01', sku: 'r1', qtd: 0, agora: T0 + 5 });
    assert.deepStrictEqual(sem(refs('R1')).map((r) => [r.endereco, r.zero, r.pendente, r.bling]), [['A-01-01-01', undefined, undefined, 4], ['A-01-01-02', undefined, undefined, 4], ['E-05-03-01', true, true, undefined]]);
    e.referencia({ sku: 'r1', id: z.referencia.id, bling: 4 });
    assert.deepStrictEqual(refs('R1').map((r) => r.bling), [4, 4, 4]);
    /* contar o endereço de novo substitui o "não está aqui" DELE (Codex #1024); o de outro endereço fica */
    { const z1 = e.definir({ endereco: 'Z-01-01-01', sku: 'r4', qtd: 0, agora: T0 + 5 }).referencia.id; e.referencia({ sku: 'r4', id: z1, bling: 5 });
      const z2 = e.definir({ endereco: 'Z-01-02-01', sku: 'r4', qtd: 0, agora: T0 + 5 }).referencia.id; e.referencia({ sku: 'r4', id: z2, bling: 5 });
      const z3 = e.definir({ endereco: 'Z-01-01-01', sku: 'r4', qtd: 0, agora: T0 + 6 }).referencia.id; e.referencia({ sku: 'r4', id: z3, bling: 4 });
      assert.deepStrictEqual(refs('R4').map((r) => [r.endereco, r.bling]), [['Z-01-02-01', 5], ['Z-01-01-01', 4]], 'zerar de novo: fica só o último daquele endereço');
      const c = e.definir({ endereco: 'Z-01-02-01', sku: 'r4', qtd: 3, agora: T0 + 7 }).referencia.id; e.referencia({ sku: 'r4', id: c, bling: 4 });
      assert.deepStrictEqual(refs('R4').map((r) => [r.endereco, r.bling, !!r.zero]), [['Z-01-02-01', 4, false], ['Z-01-01-01', 4, true]], 'contou onde tinha zerado: a contagem substitui o zero'); }
    /* mover leva a foto (não é contagem nova): pro endereço vazio, a mesma; pro que tem o MESMO saldo, junta; outro saldo = misto */
    e.mover({ de: 'A-01-01-01', para: 'B-01-01-01', sku: 'r1', qtd: 2, agora: T0 + 6 });
    assert.deepStrictEqual(sem(refs('R1')).filter((r) => !r.zero).map((r) => [r.endereco, r.bling, r.em]), [['A-01-01-01', 4, new Date(T0).toISOString()], ['A-01-01-02', 4, new Date(T0 + 4).toISOString()], ['B-01-01-01', 4, new Date(T0).toISOString()]]);
    e.mover({ de: 'B-01-01-01', para: 'A-01-01-02', sku: 'r1', qtd: 1, agora: T0 + 7 });
    const ja = refs('R1').find((r) => r.endereco === 'A-01-01-02');
    assert.deepStrictEqual([ja.bling, ja.em, ja.fila, ja.misto], [4, new Date(T0 + 4).toISOString(), { atendido: 2, aguardando: 0, incompleto: true }, undefined], 'mesmo saldo: junta (a hora mais nova, a fila maior)');
    /* (25/12, A009) juntar duas fotos não perde o "não deu pra ler" de uma delas */
    for (const [end, fl] of [['Y-01-01-01', { atendido_incompleto: 'o pedido 7' }], ['Y-01-01-02', {}]]) e.referencia({ sku: 'r9', id: e.definir({ endereco: end, sku: 'r9', qtd: 1, agora: T0 + 8 }).referencia.id, bling: 4, fila: fl });
    e.mover({ de: 'Y-01-01-01', para: 'Y-01-01-02', sku: 'r9', qtd: 1, agora: T0 + 9 });
    assert.deepStrictEqual(refs('R9').find((r) => r.endereco === 'Y-01-01-02').fila, { atendido: 0, aguardando: 0, incompleto: true, atendido_incompleto: 'o pedido 7' });
    e.referencia({ sku: 'r1', id: e.definir({ endereco: 'C-01-01-01', sku: 'r1', qtd: 1, agora: T0 + 8 }).referencia.id, bling: 6 });
    e.mover({ de: 'C-01-01-01', para: 'A-01-01-02', sku: 'r1', agora: T0 + 9 });
    assert.deepStrictEqual(sem(refs('R1')).find((r) => r.endereco === 'A-01-01-02'), { endereco: 'A-01-01-02', em: new Date(T0 + 9).toISOString(), misto: true, bling: null }, 'saldos diferentes no mesmo lugar: misto');
    /* foto ainda pendente que vai junto no mover: chega nos dois */
    const pend = e.definir({ endereco: 'D-01-01-01', sku: 'r2', qtd: 4, agora: T0 + 10 }).referencia.id;
    e.mover({ de: 'D-01-01-01', para: 'D-01-02-01', sku: 'r2', qtd: 1, agora: T0 + 11 });
    assert.deepStrictEqual(e.referencia({ sku: 'r2', id: pend, bling: 8 }).achou, 2);
    assert.deepStrictEqual(refs('R2').map((r) => [r.endereco, r.bling]), [['D-01-01-01', 8], ['D-01-02-01', 8]]);
    /* (12/12, revisão do Codex de 11/12) a foto guarda DE QUAL depósito do Bling é o saldo (sem saldo, não); o mesmo saldo de
       OUTRO depósito não junta no mover (misto); o aprovado guarda o depósito em que foi lançado */
    { const c1 = e.definir({ endereco: 'F-01-01-01', sku: 'r5', qtd: 2, agora: T0 + 12 }).referencia.id; e.referencia({ sku: 'r5', id: c1, bling: 3, deposito: '555' });
      const c2 = e.definir({ endereco: 'F-01-02-01', sku: 'r5', qtd: 1, agora: T0 + 13 }).referencia.id; e.referencia({ sku: 'r5', id: c2, bling: 3, deposito: '556' });
      const c3 = e.definir({ endereco: 'F-01-03-01', sku: 'r5', qtd: 1, agora: T0 + 14 }).referencia.id; e.referencia({ sku: 'r5', id: c3, bling: null, erro: 'HTTP 503', deposito: '555' });
      assert.deepStrictEqual(refs('R5').map((r) => [r.endereco, r.bling, r.deposito]), [['F-01-01-01', 3, '555'], ['F-01-02-01', 3, '556'], ['F-01-03-01', null, undefined]], 'o depósito da foto (sem o saldo, sem o depósito)');
      e.mover({ de: 'F-01-02-01', para: 'F-01-01-01', sku: 'r5', agora: T0 + 15 });
      assert.deepStrictEqual(refs('R5').filter((r) => r.endereco === 'F-01-01-01').map((r) => [r.misto, r.bling]), [[true, null]], 'o mesmo saldo de OUTRO depósito não junta: misto');
      assert.deepStrictEqual(e.fixarReferencias('R5', 3, T0 + 16, null, '556'), { ok: true });
      assert.deepStrictEqual(refs('R5').map((r) => [r.bling, r.aprovado, r.deposito]), [[3, true, '556'], [3, true, '556']], 'o aprovado guarda o depósito em que foi lançado'); }
    /* aprovado: todas viram o número aprovado; os "não está aqui" somem */
    assert.deepStrictEqual(e.fixarReferencias('R1', 6, T0 + 20), { ok: true });
    assert.deepStrictEqual(sem(refs('R1')).map((r) => [r.endereco, r.bling, r.aprovado, r.em]), [['A-01-01-01', 6, true, new Date(T0 + 20).toISOString()], ['A-01-01-02', 6, true, new Date(T0 + 20).toISOString()], ['B-01-01-01', 6, true, new Date(T0 + 20).toISOString()]]);
    /* contado ZERO aprovado: fica um só, no zero */
    e.definir({ endereco: 'D-01-03-01', sku: 'r3', qtd: 0, agora: T0 + 21 }); e.definir({ endereco: 'D-01-04-01', sku: 'r3', qtd: 0, agora: T0 + 22 });
    e.fixarReferencias('r3', 0, T0 + 23);
    assert.deepStrictEqual(sem(refs('R3')), [{ zero: true, endereco: 'D-01-04-01', em: new Date(T0 + 23).toISOString(), bling: 0, aprovado: true }]);
    assert.deepStrictEqual([e.fixarReferencias('', 1).ok, e.fixarReferencias('r1', 'x').ok], [false, false]);
    /* o ambíguo que ENTROU: as fotos de antes dele ganham a diferença; as de depois, a pendente e o misto não */
    e.referencia({ sku: 'r2', id: e.definir({ endereco: 'D-01-05-01', sku: 'r2', qtd: 1, agora: T0 + 40 }).referencia.id, bling: 10 });
    e.definir({ endereco: 'D-01-06-01', sku: 'r2', qtd: 1, agora: T0 + 41 });
    assert.deepStrictEqual(e.deslocarReferencias('r2', 2, new Date(T0 + 30).toISOString()), { ok: true });
    assert.deepStrictEqual(refs('R2').map((r) => [r.endereco, r.bling, !!r.pendente]), [['D-01-01-01', 10, false], ['D-01-02-01', 10, false], ['D-01-05-01', 10, false], ['D-01-06-01', undefined, true]]);
    assert.deepStrictEqual([e.deslocarReferencias('r2', 'x', 'y').ok, e.deslocarReferencias('r2', 1, '').ok], [false, false]);
    /* o pedido mal formado e o arquivo ilegível */
    assert.deepStrictEqual(e.referencia({ sku: '', id: 'x' }), { ok: false, erro: 'falta o produto ou a contagem' });
    const salvo = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '{x');
    assert.deepStrictEqual([e.referencia({ sku: 'r1', id: 'x', bling: 1 }).ok, e.fixarReferencias('r1', 1).ok, e.deslocarReferencias('r1', 1, 'z').ok, fs.readFileSync(arq, 'utf8')], [false, false, false, '{x']);
    fs.writeFileSync(arq, salvo);
    /* arquivo de antes da referência: lê, e a contagem antiga sai "sem" */
    fs.writeFileSync(path.join(tmp, 'ref', 'velho.json'), JSON.stringify({ itens: { 'A-01-01-01': { X: { sku: 'x', qtd: 1 } } }, mov: [], zerados: {} }));
    const v = GE.criar({ arquivo: path.join(tmp, 'ref', 'velho.json') });
    assert.deepStrictEqual(v.resumo().produtos[0].refs, [{ endereco: 'A-01-01-01', sem: true }]);
    assert.strictEqual(v.definir({ endereco: 'A-01-01-02', sku: 'x', qtd: 0 }).ok, true, 'e grava normal'); }

  /* ═══ B e C ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 5, nivelDe: 1, nivelAte: 6 }).enderecos, 'x');
  const SIT = 745122;
  function mundo(pasta, opcoes) {
    const o = opcoes || {};
    const cache = o.dir || path.join(tmp, pasta);
    const relogio = { t: T0 };
    const chamadas = [], kit = [], locBling = [];
    const bling = o.bling || {};
    const gravar = { atraso: null, falha: null, nunca: false, sinais: [] };
    const ctx = {
      prefixo: '/' + pasta, marca: require(path.join(raiz, pasta, 'painel-marca.js')), readJson: o.readJson || readJson, CACHE_DIR: cache,
      MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
      readBody: async (req) => { if (req.corpo === 'quebrado') throw new Error('json'); return req.corpo; },
      validarSessao: o.sessao || ((c) => (c === 'ok' ? { nome: 'joao' } : null)),
      json: (res, st, obj) => { res.st = st; res.o = obj; }, empresaId: o.empresaId,
      agora: () => relogio.t, sleep: async () => {}, PAUSA_MS: 0, sitAguardando: o.sem ? null : SIT,
      ehKitNoBling: async (sku) => { kit.push(sku); if (o.kitEspera) await o.kitEspera(sku); return (o.kits || {})[sku.toUpperCase()] || { kit: false, sabido: true }; },
      blingGet: async (p, tentativas, sinal) => { chamadas.push(p); const f = bling[p.split('?')[0].replace(/\/\d+$/, '/:id')]; return f ? f(p, sinal) : { ok: false, status: 404 }; },
      produtoDetalhe: async (id) => { chamadas.push('produto ' + id); return (o.produtos || {})[id] || null; },
      salvarLocalizacao: o.semGravar ? undefined : async (sku, loc, op, signal) => {
        gravar.sinais.push(signal);
        if (gravar.nunca) { gravar.nunca = false; return new Promise(() => {}); }   /* um Bling que nunca responde */
        if (gravar.atraso) await gravar.atraso();
        locBling.push([sku, loc, op]);
        return gravar.falha ? { ok: false, erro: gravar.falha } : { ok: true, sku, localizacao: loc };
      },
      blingEsperaMs: 300, blingPrazoMs: o.prazo || 2000, envDeposito: o.env, refEsperaMs: o.refEspera, refPrazoMs: o.refPrazo,
      envDepositoDefeito: o.envDef, depListaMs: o.depLista,
    };
    const h = R.criar(ctx);
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie: cookie === undefined ? 'ok' : cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return Object.assign(res, { tratou });
    };
    return { ctx, chama, relogio, chamadas, kit, cache, locBling, gravar };
  }
  assert.throws(() => R.criar({ prefixo: '/x' }), /falta json/);
  /* 04/12 — a versão do WMS no ar (o Mapeamento se atualiza sozinho quando ela muda): com sessão, a de agora (o número e a marca
     dos arquivos), sem tocar no Bling; sem sessão, o 401 de sempre */
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline']) {
    const M = mundo(pasta, { dir: path.join(tmp, 'versao-' + pasta) });
    let r = await M.chama('GET', '/' + pasta + '/localizacao-versao');
    assert.deepStrictEqual([r.st, r.o, M.chamadas.length], [200, { ok: true, versao: require('../lib/checkout/painel/atalhos-galpao').versaoId() }, 0], pasta + ': a versão no ar, sem o Bling');
    assert.ok(/^[0-9a-f]{12}$/.test(r.o.versao), r.o.versao);   /* (11/12: a marca — a versão automática) */
    r = await M.chama('GET', '/' + pasta + '/localizacao-versao', 'x');
    assert.deepStrictEqual([r.st, r.o && r.o.versao], [401, undefined], pasta + ': sem sessão, o 401 (e nada da versão)');
  }
  /* 04/12 — 👤 QUEM MAIS ESTÁ NESTA POSIÇÃO (lib/galpao-presenca; o dono: "se o Lucas for contar o A-01-01-01 e tiver com a
     posição aberta, e o Adriano depois for tb contar essa posição, mostra pro Adriano q o Lucas tá lá"). O Lucas na tela da
     Girassol, o Adriano na da GOOD: o galpão é um só, os dois se veem. Só aviso: não toca no Bling nem na contagem */
  { require('../lib/galpao-presenca')._zerar();
    const sessao = (c) => (/^quem=/.test(c || '') ? { nome: c.slice(5) } : null);
    const Gi = mundo('girassol-backup-offline', { dir: path.join(tmp, 'pres-gi'), sessao, empresaId: 'girassol' });
    const Go = mundo('good-checkout-offline', { dir: path.join(tmp, 'pres-go'), sessao, empresaId: 'good' });
    const pres = (M, pasta, quem, corpo) => M.chama('POST', '/' + pasta + '/localizacao-presenca', 'quem=' + quem, corpo);
    let r = await pres(Gi, 'girassol-backup-offline', 'Lucas', { codigo: 'a-01-01-01' });
    assert.deepStrictEqual([r.st, r.o], [200, { ok: true, codigo: 'A-01-01-01', outros: [], dono: true, dono_quem: null, tirado_por: null, mudou_por: null }], 'o Lucas abriu: ninguém mais (e é dele, pra lançar)');
    Go.relogio.t = T0 + 90000;
    r = await pres(Go, 'good-checkout-offline', 'Adriano', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual([r.st, r.o.outros], [200, [{ quem: 'Lucas', ha_min: 1 }]], 'o Adriano (GOOD) vê o Lucas (Girassol), aberto há 1 min');
    Gi.relogio.t = T0 + 90000;   /* (o mesmo relógio nas duas) */
    r = await pres(Gi, 'girassol-backup-offline', 'Lucas', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual(r.o.outros, [{ quem: 'Adriano', ha_min: 0 }], 'e o Lucas vê o Adriano');
    r = await pres(Go, 'good-checkout-offline', 'Adriano', { sair: true });
    assert.deepStrictEqual([r.st, r.o], [200, { ok: true }], 'o Adriano saiu');
    r = await pres(Gi, 'girassol-backup-offline', 'Lucas', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual(r.o.outros, [], 'o Lucas sozinho de novo');
    /* posição que não está cadastrada (ou nem é posição): recusa, sem guardar */
    r = await pres(Gi, 'girassol-backup-offline', 'Bia', { codigo: 'Z-99-01-01' });
    assert.deepStrictEqual([r.st, r.o.ok, /não está cadastrado/.test(r.o.erro)], [400, false, true], 'não cadastrada: recusa');
    r = await pres(Gi, 'girassol-backup-offline', 'Bia', { codigo: '<x>' });
    assert.deepStrictEqual([r.st, r.o.ok], [400, false], 'lixo: recusa');
    r = await pres(Go, 'good-checkout-offline', 'Adriano', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual(r.o.outros.map((x) => x.quem), ['Lucas'], 'a Bia (recusada) não ficou em lugar nenhum');
    /* sem sessão: o 401 (e nada guardado); e nada do Bling */
    r = await Gi.chama('POST', '/girassol-backup-offline/localizacao-presenca', 'x', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual([r.st, Gi.chamadas.length, Go.chamadas.length], [401, 0, 0], 'sem sessão: 401; e o Bling nem foi chamado');

    /* 04/12 (2) — A POSSE (o dono: "pra lançar, aí um tem q tirar o outro"; o Mover da busca e o ↩️ Desfazer perguntam também).
       A A-01-01-01 é do Lucas (chegou primeiro); o Adriano está nela também */
    r = await pres(Go, 'good-checkout-offline', 'Adriano', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual([r.o.dono, r.o.dono_quem], [false, 'Lucas'], 'o Adriano vê que ela é do Lucas');
    const gravar = (M, pasta, quem, rota, corpo) => M.chama('POST', '/' + pasta + rota, 'quem=' + quem, corpo);
    const GO = 'good-checkout-offline', GI = 'girassol-backup-offline';
    /* o Adriano conta nela: recusado, sem gravar nada (nem o Bling) */
    const loc0 = Go.locBling.length;
    let w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'LOC-A-01-01-01', sku: 'P1', qtd: 3 });
    assert.deepStrictEqual([w.st, w.o.ok, w.o.ocupada, w.o.erro], [409, false, [{ codigo: 'A-01-01-01', quem: 'Lucas', empresa: 'girassol' }], 'A-01-01-01 está com Lucas — pra lançar, tire ele da posição (nada foi gravado)'], 'o Adriano esbarra no Lucas');
    w = await Go.chama('GET', '/' + GO + '/localizacao-ver?codigo=A-01-01-01', 'quem=Adriano');
    assert.deepStrictEqual([w.o.itens.length, Go.locBling.length - loc0], [0, 0], 'nada gravado, nada no Bling');
    /* confirmando OUTRA pessoa (a tela velha): recusa de novo */
    w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'P1', qtd: 3, tirar: [{ codigo: 'A-01-01-01', quem: 'Bia', empresa: 'girassol' }] });
    assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-01-01', quem: 'Lucas', empresa: 'girassol' }]], 'confirmou tirar outra pessoa: pergunta de novo');
    /* confirmou tirar o Lucas: grava; a posição passa pro Adriano; o Lucas recebe o aviso */
    w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'P1', qtd: 3, tirar: [{ codigo: 'a-01-01-01', quem: 'LUCAS', empresa: 'girassol' }] });
    assert.deepStrictEqual([w.st, w.o.item.endereco, w.o.item.qtd], [200, 'A-01-01-01', 3], 'tirou o Lucas: gravou');
    r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-01-01' });
    assert.deepStrictEqual([r.o.dono, r.o.dono_quem, r.o.tirado_por], [false, 'Adriano', 'Adriano'], 'o Lucas: o Adriano tirou ele');
    /* agora é o Lucas que esbarra: contar, mover (a origem; o destino livre não conta) e desfazer */
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'Q1', qtd: 1 });
    assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-01-01', quem: 'Adriano', empresa: 'good' }]], 'o Lucas esbarra no Adriano');
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-mover', { de: 'A-01-01-02', para: 'A-01-01-01', sku: 'Q1', qtd: 1 });
    assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-01-01', quem: 'Adriano', empresa: 'good' }]], 'o Mover pro destino que está com o Adriano (pela busca do produto, sem estar nela): pergunta também');
    /* o desfazer: o lançamento do Lucas na A-01-02-01 (livre) passa; depois de o Adriano pegar ela, pergunta */
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'Q2', qtd: 4 });
    assert.strictEqual(w.st, 200, 'a posição livre (ninguém nela): grava sem perguntar');
    const idQ2 = w.o.lancamento.id;
    r = await pres(Go, GO, 'Adriano', { codigo: 'A-01-02-01' });
    assert.strictEqual(r.o.dono, true, 'o Adriano foi pra A-01-02-01 (livre): é dele');
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-desfazer', { id: idQ2 });
    assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-02-01', quem: 'Adriano', empresa: 'good' }]], 'o ↩️ Desfazer numa posição que está com o Adriano: pergunta também');
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-desfazer', { id: idQ2, tirar: [{ codigo: 'A-01-02-01', quem: 'Adriano', empresa: 'good' }] });
    assert.deepStrictEqual([w.st, w.o.ok], [200, true], 'confirmou: desfez');
    r = await pres(Go, GO, 'Adriano', { codigo: 'A-01-02-01' });
    assert.deepStrictEqual([r.o.dono, r.o.tirado_por], [true, 'Lucas'], 'tirou pelo desfazer sem estar nela: a posição fica livre e volta pro Adriano, que sabe quem mexeu');
    /* o Adriano saiu da A-01-01-01 (foi pra A-01-02-01): o Lucas lança nela sem perguntar */
    w = await gravar(Gi, GI, 'Lucas', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'Q1', qtd: 1 });
    assert.strictEqual(w.st, 200, 'o Adriano saiu dela: livre');
    /* Codex #1130 — a pergunta de kit ao Bling (o produto que entra no galpão pela 1ª vez) espera. Se NESSE MEIO outra pessoa
       pegou a posição (e gravou), o lançamento que estava esperando é recusado na hora de gravar — nada por cima do dela */
    { let soltarKit = null;
      const Gk = mundo(GI, { dir: path.join(tmp, 'pres-kit'), sessao, empresaId: 'girassol', kitEspera: () => new Promise((ok) => { soltarKit = ok; }) });
      await pres(Gk, GI, 'Lucas', { codigo: 'A-01-02-02' });
      await pres(Go, GO, 'Adriano', { codigo: 'A-01-02-02' });
      const pendente = gravar(Gk, GI, 'Lucas', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'NOVO-K', qtd: 2 });
      for (let i = 0; i < 20 && !soltarKit; i++) await new Promise((ok) => setImmediate(ok));
      assert.ok(soltarKit, 'o lançamento do Lucas está esperando o Bling (a pergunta de kit)');
      w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'P9', qtd: 1, tirar: [{ codigo: 'A-01-02-02', quem: 'Lucas', empresa: 'girassol' }] });
      assert.strictEqual(w.st, 200, 'nesse meio, o Adriano tirou o Lucas e gravou');
      soltarKit();
      w = await pendente;
      assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-02-02', quem: 'Adriano', empresa: 'good' }]], 'o do Lucas, que esperava: recusado na hora de gravar');
      w = await Gk.chama('GET', '/' + GI + '/localizacao-ver?codigo=A-01-02-02', 'quem=Lucas');
      assert.deepStrictEqual(w.o.itens.map((x) => x.sku), [], 'e nada dele foi gravado'); }
    /* Codex #1130 (2) — o aviso de que os números mudaram sai DEPOIS da gravação: o Adriano tira o Lucas lançando um produto
       que espera a pergunta de kit; o Lucas avisa nesse meio (recebe "tirou" e atualiza — ainda os números de antes) e, depois
       que gravou, o próximo aviso dele traz o "mudou" (a atualização de verdade) */
    { let soltarKit = null;
      const Gk2 = mundo(GO, { dir: path.join(tmp, 'pres-kit2'), sessao, empresaId: 'good', kitEspera: () => new Promise((ok) => { soltarKit = ok; }) });
      require('../lib/galpao-presenca')._zerar();
      await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      await pres(Gk2, GO, 'Adriano', { codigo: 'A-01-02-02' });
      const pendente = gravar(Gk2, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'NOVO-K2', qtd: 4, tirar: [{ codigo: 'A-01-02-02', quem: 'Lucas', empresa: 'girassol' }] });
      for (let i = 0; i < 20 && !soltarKit; i++) await new Promise((ok) => setImmediate(ok));
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.deepStrictEqual([r.o.tirado_por, r.o.mudou_por], ['Adriano', null], 'no meio da espera: o Lucas sabe que foi tirado, mas nada mudou ainda');
      soltarKit();
      w = await pendente;
      assert.strictEqual(w.st, 200, 'o do Adriano gravou');
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.deepStrictEqual([r.o.tirado_por, r.o.mudou_por], [null, 'Adriano'], 'gravou: o próximo aviso do Lucas traz que os números mudaram');
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.strictEqual(r.o.mudou_por, null, 'uma vez só');
      /* o mover e o desfazer avisam também */
      w = await gravar(Gk2, GO, 'Adriano', '/localizacao-mover', { de: 'A-01-02-02', para: 'A-01-01-02', sku: 'NOVO-K2', qtd: 1 });
      assert.strictEqual(w.st, 200);
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.strictEqual(r.o.mudou_por, 'Adriano', 'o mover avisa');
      w = await gravar(Gk2, GO, 'Adriano', '/localizacao-desfazer', { id: w.o.lancamento.id });
      assert.strictEqual(w.st, 200);
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.strictEqual(r.o.mudou_por, 'Adriano', 'o desfazer avisa');
      /* o que não gravou (recusado) não avisa */
      w = await gravar(Gk2, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'NOVO-K2', qtd: -1 });
      assert.strictEqual(w.st, 400);
      r = await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-02' });
      assert.strictEqual(r.o.mudou_por, null, 'recusado: nada mudou, nada a avisar'); }
    /* Codex #1130 (3) — a confirmação é da PESSOA (nome + empresa): confirmou tirar o Lucas da Girassol, mas quem está com a
       posição agora é o Lucas da GOOD → pergunta de novo */
    { require('../lib/galpao-presenca')._zerar();
      await pres(Gi, GI, 'Lucas', { codigo: 'A-01-02-01' });
      await pres(Go, GO, 'Adriano', { codigo: 'A-01-02-01' });
      w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'P1', qtd: 2 });
      assert.deepStrictEqual(w.o.ocupada, [{ codigo: 'A-01-02-01', quem: 'Lucas', empresa: 'girassol' }], 'com o Lucas da Girassol');
      await pres(Gi, GI, 'Lucas', { sair: true });
      Go.relogio.t += 1000;
      r = await pres(Go, GO, 'Lucas', { codigo: 'A-01-02-01' });
      w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'P1', qtd: 2 });
      assert.deepStrictEqual(w.o.ocupada, [{ codigo: 'A-01-02-01', quem: 'Lucas', empresa: 'good' }], 'agora com o Lucas da GOOD (o da Girassol saiu e o Adriano não estava com ela)');
      w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'P1', qtd: 2, tirar: [{ codigo: 'A-01-02-01', quem: 'Lucas', empresa: 'girassol' }] });
      assert.deepStrictEqual([w.st, w.o.ocupada], [409, [{ codigo: 'A-01-02-01', quem: 'Lucas', empresa: 'good' }]], 'a confirmação do Lucas da Girassol não tira o Lucas da GOOD');
      w = await gravar(Go, GO, 'Adriano', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'P1', qtd: 2, tirar: [{ codigo: 'A-01-02-01', quem: 'Lucas', empresa: 'good' }] });
      assert.strictEqual(w.st, 200, 'confirmou o Lucas da GOOD: gravou'); }
    require('../lib/galpao-presenca')._zerar(); }

  /* B — a fila */
  { const pasta = 'girassol-backup-offline', cache = path.join(tmp, pasta);
    grava(path.join(cache, 'manifest.json'), { 101: { numero: 1 }, 102: { aguardando_disp: true }, 103: { full_ml: true }, 104: {}, 105: {}, 201: {} });
    grava(path.join(cache, 'conferidos.json'), { 104: { em: 'x' } });
    grava(path.join(cache, '101', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 2, tipo: 'simples' }, { sku: 'KIT', qtd: 2, tipo: 'kit', componentes: [{ sku: 'ABC-1', qtd: 4 }, { sku: 'P2', qtd: 2 }] }] });
    grava(path.join(cache, '102', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 1 }] });
    grava(path.join(cache, '103', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 50 }] });
    grava(path.join(cache, '104', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 60 }] });
    grava(path.join(cache, '201', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 1 }] });
    grava(path.join(cache, '105', 'pedido.json'), { itens: [{ sku: 'outro', qtd: 9 }] });   /* (sem o pedido.json: a A009, abaixo) */
    grava(path.join(cache, 'kit-estrutura.json'), { _schema: 5, kits: { 900: [{ sku: 'abc-1', qtd: 3 }] } });
    let lista = [{ id: 201, situacao: { id: SIT } }, { id: 301, situacao: { id: SIT } }, { id: 302, situacao: { id: SIT } }, { id: 303, situacao: { id: 9 } }];
    const detalhe = { 201: [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }], 301: [{ codigo: 'KITX', quantidade: 2, produto: { id: 900 } }],
      302: [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }, { codigo: 'KITY', quantidade: 1, produto: { id: 600 } }],
      303: [{ codigo: 'abc-1', quantidade: 70, produto: { id: 500 } }] };
    let falha302 = false, listaFalha = false;
    const M = mundo(pasta, {
      bling: {
        '/pedidos/vendas': () => (listaFalha ? { ok: false, status: 503 } : { ok: true, data: { data: lista } }),
        '/pedidos/vendas/:id': (p) => { const id = p.split('/').pop(); return falha302 && id === '302' ? { ok: false, status: 429 } : { ok: true, data: { data: { id, itens: detalhe[id] } } }; },
      },
      produtos: { 500: { codigo: 'abc-1' }, 600: { codigo: 'KITY', estrutura: { componentes: [{ produto: { id: 501 }, quantidade: 2 }] } }, 501: { codigo: 'P2' } },
    });
    M.ctx.blingGet.toString();
    let x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    /* ATENDIDO: 101 (2 + 4 do kit) + 102 (o "aguardando o ML" ainda é ATENDIDO no Bling) + 201 = 8 em 3 pedidos;
       AGUARDANDO: 301 (kit do cache: 3 × 2 = 6) + 302 (1) = 7; o 201 está nos dois → conta uma vez; o 303 é de outra situação */
    assert.deepStrictEqual([x.st, x.o.total, x.o.fila], [200, 0, { atendido: 8, aguardando: 7, pedidos: 5 }], JSON.stringify(x.o));
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=P2');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 2, pedidos: 2 }, 'kit fora do cache explode pelo detalhe do produto');
    const listas = M.chamadas.filter((c) => c.indexOf('/pedidos/vendas?') === 0);
    assert.deepStrictEqual(listas, ['/pedidos/vendas?idSituacao=745122&dataInicial=2026-10-02&dataFinal=2026-12-02&limite=100&pagina=1'], 'uma lista, a situação e a janela certas');
    assert.deepStrictEqual(M.chamadas.filter((c) => /^\/pedidos\/vendas\/\d/.test(c)).sort(), ['/pedidos/vendas/201', '/pedidos/vendas/301', '/pedidos/vendas/302']);
    /* dentro de 5 min: nem a lista de novo */
    M.relogio.t += 4 * 60000; const n0 = M.chamadas.length;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual([M.chamadas.length, x.o.fila.aguardando], [n0, 7], 'cache da lista');
    /* depois de 5 min: a lista de novo, mas o detalhe de quem já foi lido não; quem saiu do aguardando sai da conta */
    M.relogio.t += 2 * 60000; lista = lista.filter((p) => p.id !== 301);
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual([M.chamadas.slice(n0), x.o.fila], [['/pedidos/vendas?idSituacao=745122&dataInicial=2026-10-02&dataFinal=2026-12-02&limite=100&pagina=1'], { atendido: 8, aguardando: 1, pedidos: 4 }]);
    /* detalhe que falhou: o pedido fica de fora e a fila sai marcada incompleta — tenta de novo na próxima lista */
    lista.push({ id: 302 }); lista = [{ id: 302, situacao: { id: SIT } }, { id: 304, situacao: { id: SIT } }];
    detalhe[304] = [{ codigo: 'abc-1', quantidade: 2, produto: { id: 900 } }];
    M.relogio.t += 6 * 60000; falha302 = true;
    const M304 = M.chamadas.length;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 8, aguardando: 7, pedidos: 5 }, '302 já lido segue; 304 entra (kit 3 × 2)');
    assert.ok(!M.chamadas.slice(M304).includes('/pedidos/vendas/302'), 'o detalhe já lido não é pedido de novo');
    /* fila do ATENDIDO lê o manifesto de novo depois de 30 s */
    grava(path.join(cache, 'conferidos.json'), { 104: {}, 101: {} });
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.strictEqual(x.o.fila.atendido, 8, 'cache de 30 s');
    M.relogio.t += 31000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.strictEqual(x.o.fila.atendido, 2, 'conferido sai da fila');
    /* um detalhe que falha: incompleto */
    lista = [{ id: 302, situacao: { id: SIT } }, { id: 304, situacao: { id: SIT } }, { id: 305, situacao: { id: SIT } }];
    M.relogio.t += 6 * 60000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 7, pedidos: 4, aguardando_incompleto: true }, 'o 305 sem detalhe: não conta e avisa');
    /* incompleta tenta de novo em 1 min (não em 5) — o 305 entra */
    detalhe[305] = [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }];
    M.relogio.t += 61000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 8, pedidos: 5 }, 'refez em 1 min');
    /* a LISTA que falha não apaga o que já se sabia: segue contando, marcado incompleto */
    M.relogio.t += 6 * 60000; listaFalha = true;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 8, pedidos: 5, aguardando_incompleto: true }, 'lista que falhou mantém o que já se sabia');
    listaFalha = false; lista = [{ id: 302, situacao: { id: SIT } }];
    M.relogio.t += 61000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 1, pedidos: 3 }, 'lista inteira de novo: quem saiu sai');
  }
  /* 25/12 (auditoria do Codex A009) O PEDIDO ATENDIDO QUE NÃO LÊ não some: a fila diz que falta, a foto da contagem guarda, e com o
     detalhe de volta a venda volta a contar */
  { const pasta = 'girassol-backup-offline', cache = fs.mkdtempSync(path.join(tmp, 'a009-')), CC = path.join(cache, 'conferidos.json'), MM = path.join(cache, 'manifest.json');
    const P5 = path.join(cache, '501', 'pedido.json'), man = { 501: { numero: 77501 }, 502: { numero: 77502 } };
    grava(MM, man); grava(path.join(cache, '502', 'pedido.json'), { itens: [{ sku: 'A9', qtd: 1 }] });
    process.env.GIRASSOL_DEPOSITO_GERAL = process.env.GIRASSOL_DEPOSITO_GERAL || '555';
    const M = mundo(pasta, { bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) }, produtos: {} });
    M.ctx.CACHE_DIR = cache; M.ctx.MANIFEST_FILE = MM; M.ctx.CONFERIDOS_FILE = CC;
    const R = require('../lib/checkout/rotas-galpao-local').criar(M.ctx), f = async (sku) => { M.relogio.t += 31000; return R.filaDe(sku); };
    const F0 = { atendido: 0, aguardando: 0, pedidos: 0 }, F1 = { atendido: 1, aguardando: 0, pedidos: 1 };
    assert.deepStrictEqual([await f('A9'), await f('Z9')], [Object.assign({}, F1, { atendido_incompleto: 'o pedido 77501' }), Object.assign({}, F0, { atendido_incompleto: 'o pedido 77501' })],
      '⚠️ sem o pedido.json: todo produto pode ter venda nele (não se sabe quais)');
    for (const [nome, txt] of [['estragado', '{ torto'], ['sem os itens', '{"id":501}'], ['null', 'null']]) {
      fs.mkdirSync(path.dirname(P5), { recursive: true }); fs.writeFileSync(P5, txt);
      assert.strictEqual((await f('Z9')).atendido_incompleto, 'o pedido 77501', nome); }
    /* o manifesto diz o que pegar nele (o mesmo ciclo grava os dois): vale — se disser TUDO */
    const pick = (e) => { man[501] = Object.assign({ numero: 77501 }, e); grava(MM, man); };
    pick({ itens: 1, skus: ['KIT9'], pick: [{ sku: 'a9', qtd: 4 }, { sku: 'z9', qtd: 2 }] });
    assert.deepStrictEqual([await f('A9'), await f('Z9')], [{ atendido: 5, aguardando: 0, pedidos: 2 }, { atendido: 2, aguardando: 0, pedidos: 1 }], 'o pick do manifesto, com o kit nos componentes');
    for (const [nome, e] of [['um item sem SKU', { itens: 2, skus: ['a9'], pick: [{ sku: 'a9', qtd: 4 }] }], ['sem a quantidade', { itens: 1, skus: ['a9'], pick: [{ sku: 'a9' }] }], ['vazio', { itens: 0, skus: [], pick: [] }], ['componente sem SKU', { itens: 1, skus: ['a9'], pick: [{ sku: '', qtd: 1 }] }]]) {
      pick(e); assert.deepStrictEqual(await f('A9'), Object.assign({}, F1, { atendido_incompleto: 'o pedido 77501' }), 'o pick pela metade não vale: ' + nome); }
    /* aceite: o detalhe voltou — a venda volta a contar, sem marca */
    grava(P5, { itens: [{ sku: 'a9', qtd: 1 }] });
    assert.deepStrictEqual([await f('A9'), await f('Z9')], [{ atendido: 2, aguardando: 0, pedidos: 2 }, F0], '⚠️ recuperado: conta de novo');
    /* o finalizado e o Full sem o pedido.json não são problema */
    fs.unlinkSync(P5); grava(CC, { 501: {} }); assert.deepStrictEqual(await f('Z9'), F0, 'finalizado');
    grava(CC, {}); man[501] = { full_ml: true }; grava(MM, man); assert.deepStrictEqual(await f('Z9'), F0, 'Full');
    /* o manifesto e a lista de finalizados que não leem */
    fs.writeFileSync(CC, '[]'); assert.strictEqual((await f('Z9')).atendido_incompleto, 'a lista de pedidos finalizados');
    fs.writeFileSync(MM, '{ torto'); assert.deepStrictEqual(await f('A9'), Object.assign({}, F0, { atendido_incompleto: 'a fila de pedidos do checkout, a lista de pedidos finalizados' }));
    fs.unlinkSync(MM); fs.unlinkSync(CC); assert.deepStrictEqual(await f('A9'), F0, 'os arquivos que ainda não existem: a fila nova, vazia');
    /* muitos: diz 3 e quantos faltam; e não relê a fila a cada produto da lista (30 s) */
    grava(MM, { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} }); assert.strictEqual((await f('A9')).atendido_incompleto, 'o pedido 1, o pedido 2, o pedido 3 e mais 2');
    { let n = 0; const rf = fs.readFileSync; fs.readFileSync = function (a) { if (a === MM) n++; return rf.apply(this, arguments); };
      M.relogio.t += 31000; for (const s of ['q1', 'q2', 'q3']) await R.filaDe(s); fs.readFileSync = rf; assert.strictEqual(n, 1, 'leu o manifesto ' + n + ' vezes'); }
  }
  /* teto de 25 detalhes por vez, e o bipe não espera o Bling mais que 4 s */
  { const pasta = 'amb-checkout-offline';
    let soltar = null, travado = true;
    const lista = []; for (let i = 1; i <= 30; i++) lista.push({ id: 7000 + i, situacao: { id: SIT } });
    const M = mundo(pasta, {
      bling: {
        '/pedidos/vendas': async () => { if (travado) await new Promise((ok) => { soltar = ok; }); return { ok: true, data: { data: lista } }; },
        '/pedidos/vendas/:id': () => ({ ok: true, data: { data: { itens: [{ codigo: 'Q1', quantidade: 1 }] } } }),
      },
    });
    const t0 = Date.now();
    let x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    const dt = Date.now() - t0;
    assert.ok(dt >= 3900 && dt < 6000, 'esperou ' + dt + ' ms');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true }, 'Bling lento: responde sem o aguardando e avisa');
    { const t1 = Date.now(); x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
      assert.ok(Date.now() - t1 < 1000 && x.o.fila.aguardando_incompleto, 'quem chega com o Bling já sendo lido não espera de novo (' + (Date.now() - t1) + ' ms)'); }
    travado = false; soltar();
    await new Promise((ok) => setTimeout(ok, 50));
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 25, pedidos: 25, aguardando_incompleto: true }, 'só 25 detalhes por vez');
    M.relogio.t += 6 * 60000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 30, pedidos: 30 }, 'na próxima lista, o resto');
  }
  /* o SKU do item do aguardando como o ciclo resolve, e o kit INTEIRO (Codex #1020) */
  { const prods = { 510: { codigo: 'SEMCOD' }, 511: { nome: 'sem código no detalhe' }, 600: { codigo: 'KIT13', estrutura: { componentes: [] } } };
    for (let i = 1; i <= 13; i++) { prods[700 + i] = { codigo: 'K' + i }; prods[600].estrutura.componentes.push({ produto: { id: 700 + i }, quantidade: i === 13 ? 2 : 1 }); }
    const det = { 801: [{ quantidade: 2, produto: { id: 510 } }], 802: [{ quantidade: 1, produto: { id: 511, codigo: 'SOPROD' } }], 803: [{ quantidade: 1 }],
      804: [{ codigo: 'KIT13', quantidade: 3, produto: { id: 600 } }] };
    const M = mundo('good-checkout-offline', { produtos: prods, bling: {
      '/pedidos/vendas': () => ({ ok: true, data: { data: [801, 802, 803, 804].map((id) => ({ id, situacao: { id: SIT } })) } }),
      '/pedidos/vendas/:id': (p) => ({ ok: true, data: { data: { itens: det[p.split('/').pop()] } } }) } });
    const f = async (s) => (await M.chama('GET', '/good-checkout-offline/localizacao-produto?sku=' + s)).o.fila;
    assert.deepStrictEqual(await f('semcod'), { atendido: 0, aguardando: 2, pedidos: 1, aguardando_incompleto: true }, 'sem código no item: o do produto lido');
    assert.deepStrictEqual((await f('soprod')).aguardando, 1, 'nem no produto lido: o do produto no item');
    assert.deepStrictEqual([(await f('k13')).aguardando, (await f('k1')).aguardando], [6, 3], 'o 13º componente também (2 × 3 kits)');
    /* o 803 não tem SKU nenhum: fica incompleto (a marca acima), nunca lido com a unidade sumida */
  }

  /* sem a situação configurada: nada do Bling, e a fila avisa que o aguardando faltou */
  { const lidos = [], rfs = fs.readFileSync; fs.readFileSync = function (f) { lidos.push(f); return rfs.apply(this, arguments); };
    const M = mundo('good-checkout-offline', { sem: true });
    let x = await M.chama('GET', '/good-checkout-offline/localizacao-produto?sku=q1');
    assert.deepStrictEqual([x.o.fila, M.chamadas], [{ atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true }, []]);
    /* fila INCOMPLETA (aqui, sempre): não relê o manifesto a cada produto — a lista da aprovação pergunta centenas
       (revisão de 30/11); refaz quando chega coisa nova do Bling (o teste do teto, acima) ou passados 30 s */
    const manifestos = () => lidos.filter((f) => f === M.ctx.MANIFEST_FILE).length;
    for (const sku of ['q2', 'q3', 'q4']) x = await M.chama('GET', '/good-checkout-offline/localizacao-produto?sku=' + sku);
    assert.deepStrictEqual([manifestos(), x.o.fila.aguardando_incompleto], [1, true], 'leu o manifesto ' + manifestos() + ' vezes');
    M.relogio.t += 31000;
    await M.chama('GET', '/good-checkout-offline/localizacao-produto?sku=q1');
    assert.strictEqual(manifestos(), 2, 'passados 30 s, lê de novo'); fs.readFileSync = rfs; }

  /* C — as rotas, nas três empresas */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const P = '/' + pasta;
    const M = mundo(pasta, {
      bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) },
      kits: { KIT1: { kit: true, sabido: true, motivo: 'composicao', componentes: [{ sku: 'C1' }, { codigo: 'C2' }] },
              PAI1: { kit: true, sabido: true, motivo: 'pai-de-variacao', componentes: [] }, NOVO: { kit: false, sabido: false } },
    });
    for (const [m, c] of [['GET', '/localizacao'], ['GET', '/localizacao-ver?codigo=A-01-01-01'], ['GET', '/localizacao-produto?sku=x'], ['POST', '/localizacao-definir'], ['POST', '/localizacao-mover']]) {
      const x = await M.chama(m, P + c, null);
      assert.deepStrictEqual([x.tratou, x.st, x.o && x.o.erro], [true, 401, 'precisa estar logado'], pasta + ': sem sessão em ' + c);
    }
    let x = await M.chama('GET', P + '/localizacao');
    assert.strictEqual(x.st, 200);
    assert.ok(x.corpo.includes("const MOD = '" + P + "'") && x.corpo.includes(M.ctx.marca.NOME) && !/\{\{[A-Z_]+\}\}/.test(x.corpo), pasta + ': a tela com a marca');
    x = await M.chama('GET', P + '/localizacao-ver?codigo=torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'endereço inválido (ex.: A-03-02-01)']);
    x = await M.chama('GET', P + '/localizacao-ver?codigo=LOC-A03-2-1');
    assert.deepStrictEqual([x.st, /formato antigo.*reimprima/.test(x.o.erro)], [400, true], 'etiqueta de antes de 30/11: reimprimir');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A01-0-1', sku: 'X1', qtd: 1 });
    assert.deepStrictEqual([x.st, /formato antigo/.test(x.o.erro)], [400, true], 'lançar na etiqueta antiga');
    x = await M.chama('GET', P + '/localizacao-ver?codigo=Z-09-09-01');
    assert.deepStrictEqual([x.st, x.o], [200, { ok: true, endereco: null, codigo: 'Z-09-09-01', itens: [] }], 'não cadastrado');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'Z-09-09-01', sku: 'X1', qtd: 1 });
    assert.deepStrictEqual([x.st, /Z-09-09-01 não está cadastrado/.test(x.o.erro)], [400, true], 'lançar em endereço não cadastrado');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', 'quebrado');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido']);
    /* kit: recusado com o que contar; pai de variação também */
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'LOC-A-01-01-01', sku: 'kit1', qtd: 2 });
    assert.deepStrictEqual([x.st, x.o.kit, x.o.erro], [400, true, 'kit1 é kit — o estoque é dos componentes: conte C1, C2']);
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'PAI1', qtd: 2 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'PAI1 é pai de variação (grade) — o estoque é dos produtos da grade']);
    /* não deu pra saber: entra, marcado; e a trava só pergunta na 1ª vez do SKU no galpão (e nunca pra tirar) */
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'a-1-1-1', sku: 'novo', qtd: 2, produto: { nome: 'Novo', ean: '789', img: 'https://i/x.png', id: 9 } });
    assert.deepStrictEqual([x.st, x.o.kit_nao_conferido, x.o.item.endereco, x.o.item.contado_por, x.o.item.nome], [200, true, 'A-01-01-01', 'joao', 'Novo']);
    assert.deepStrictEqual([x.o.bling, M.locBling], [{ ok: true, localizacao: 'A-01-01-01' }, [['novo', 'A-01-01-01', 'joao']]], 'a localização sobe do servidor, com quem lançou');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'NOVO', qtd: 5 });
    assert.deepStrictEqual([x.st, 'kit_nao_conferido' in x.o, x.o.locais.map((l) => [l.endereco, l.qtd])], [200, false, [['A-01-01-01', 2], ['A-01-02-02', 5]]]);
    assert.deepStrictEqual(M.locBling[1], ['novo', 'A-01-01-01/A-01-02-02', 'joao'], 'com o código como o Bling escreve (o do 1º lançamento) e TODOS os lugares, separados por "/" (12/12)');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'outro', qtd: 0 });
    /* 12/12 (o dono: "Se zerou em todos lugares, aí sim, limpa a localização no Bling … ou alguma sinalização SEM ESTOQUE"): o
       produto que ficou sem lugar contado grava "SEM ESTOQUE" (antes, o Bling ficava com a posição velha) */
    assert.deepStrictEqual([x.st, x.o.bling, M.locBling.length, M.locBling[2]], [200, { ok: true, localizacao: 'SEM ESTOQUE' }, 3, ['outro', 'SEM ESTOQUE', 'joao']], 'sem lugar contado: SEM ESTOQUE no Bling');
    /* (Codex #1275) o que o WMS NUNCA contou (o "Tentar de novo" de um SKU qualquer): o Bling não é mexido — a localização de antes fica */
    x = await M.chama('POST', P + '/localizacao-bling', 'ok', { sku: 'nunca-contado' });
    assert.deepStrictEqual([x.st, x.o.bling, M.locBling.length], [200, { ok: true, mantida: true }, 3], 'nunca contado: o Bling não é mexido');
    assert.deepStrictEqual(M.kit, ['kit1', 'PAI1', 'novo'], pasta + ': a trava de kit perguntou além da 1ª vez');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'novo', qtd: -2 });
    assert.deepStrictEqual([x.st, /quantidade inválida/.test(x.o.erro)], [400, true]);
    /* 02/12 — SKU comprido demais: 400 ANTES de perguntar ao Bling se é kit, e nada sobe pro Bling (lançar, mover, tentar de novo) */
    { const longo = 'Z'.repeat(121), kit0 = M.kit.length, loc0 = M.locBling.length, ERRO = 'SKU inválido: mais de 120 caracteres (confira o que foi bipado)';
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: longo, qtd: 3 });
      assert.deepStrictEqual([x.st, x.o, M.kit.length - kit0, M.locBling.length - loc0], [400, { ok: false, erro: ERRO }, 0, 0], pasta + ': o comprido foi ao Bling');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'E-05-03-01', sku: longo, qtd: 1 });
      assert.deepStrictEqual([x.st, x.o.erro, M.locBling.length - loc0], [400, ERRO, 0]);
      x = await M.chama('POST', P + '/localizacao-bling', 'ok', { sku: longo });
      assert.deepStrictEqual([x.st, x.o.erro, M.locBling.length - loc0], [400, ERRO, 0]);
      x = await M.chama('GET', P + '/localizacao-produto?sku=' + longo);
      assert.deepStrictEqual([x.st, x.o.total], [200, 0], 'ler não grava nem chama o Bling: segue como sempre'); }
    /* ver a posição: o que tem, com a fila */
    x = await M.chama('GET', P + '/localizacao-ver?codigo=LOC-A-01-01-01');
    assert.deepStrictEqual([x.st, x.o.endereco.codigo, x.o.itens.map((i) => [i.sku, i.qtd, i.ean, i.fila])], [200, 'A-01-01-01', [['novo', 2, '789', { atendido: 0, aguardando: 0, pedidos: 0 }]]]);
    /* De → Para */
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'Z-09-09-01', sku: 'novo' });
    assert.deepStrictEqual([x.st, /Z-09-09-01 não está cadastrado/.test(x.o.erro)], [400, true]);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'E-05-03-01', sku: 'novo', qtd: 9 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'em A-01-01-01 estão contados 2 — não dá pra mover 9']);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'LOC-A-01-01-01', para: 'e-05-03-01', sku: 'novo', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.de, x.o.para, x.o.bling], [200, { endereco: 'A-01-01-01', qtd: 1 }, { endereco: 'E-05-03-01', qtd: 1 }, { ok: true, localizacao: 'A-01-01-01/A-01-02-02/E-05-03-01' }]);
    /* 23/12 (6g4a2 — D22) — o ➡️ Mover da posição com 📦 caixas fechadas E soltas, pela rota: sem dizer o que vai, 400 com o que a posição
       tem (`tem`, pra tela perguntar); com a `forma`, move. (Nenhuma tela grava soltas ainda: a posição mista é posta no arquivo.) Ao
       fim, o produto sai da contagem (o resto do teste não o conhece) */
    { /* (23/12, 6g4b) a contagem pela rota leva as `soltas` (o campo "soltas junto"); a que não fecha é recusada */
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'sol-1', qtd: 32, master: true, por_caixa: 10, soltas: 3, medida: { l: 40, a: 30, p: 20 } });
      assert.deepStrictEqual([x.st, /32 peças menos as 3 soltas não fecham caixas de 10/.test(x.o.erro)], [400, true], JSON.stringify(x.o).slice(0, 200));
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'sol-1', qtd: 32, master: true, por_caixa: 10, soltas: 2, medida: { l: 40, a: 30, p: 20 } });
      assert.strictEqual(x.st, 200, JSON.stringify(x.o).slice(0, 200));
      const arqS = path.join(M.cache, 'galpao-estoque.json'), dS = JSON.parse(fs.readFileSync(arqS, 'utf8'));
      assert.deepStrictEqual([dS.itens['A-01-02-02'][GE.chaveSku('sol-1')].qtd, dS.itens['A-01-02-02'][GE.chaveSku('sol-1')].soltas], [32, 2], 'a rota gravou as soltas');
      x = await M.chama('GET', P + '/localizacao-ver?codigo=A-01-02-02');
      assert.strictEqual(x.o.itens.find((i) => String(i.sku).toLowerCase() === 'sol-1').soltas, 2, 'a posição lida leva as soltas (a tela mostra e o Mover pergunta)');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'sol-1', qtd: 10 });
      assert.deepStrictEqual([x.st, x.o.ok, x.o.tem, /diga o que vai: caixas fechadas ou soltas/.test(x.o.erro)], [400, false, { caixas: 3, por_caixa: 10, soltas: 2 }, true], 'sem dizer o que vai: ' + JSON.stringify(x.o).slice(0, 200));
      const envS = 'tela-sol1a2b3c4d5';
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'sol-1', qtd: 2, forma: 'soltas', envio: envS });
      assert.deepStrictEqual([x.st, x.o.de, x.o.para], [200, { endereco: 'A-01-02-02', qtd: 30 }, { endereco: 'E-05-02-01', qtd: 2 }], 'as soltas: ' + JSON.stringify(x.o).slice(0, 200));
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'sol-1', qtd: 2, forma: 'soltas', envio: envS });
      assert.deepStrictEqual([x.st, x.o.repetido, x.o.de], [200, true, { endereco: 'A-01-02-02', qtd: 30 }], 'a repetição, com a forma, devolve o de antes');
      const itS = JSON.parse(fs.readFileSync(arqS, 'utf8')).itens['A-01-02-02'][GE.chaveSku('sol-1')];
      assert.deepStrictEqual([itS.qtd, itS.master, itS.soltas], [30, true, undefined], 'na origem ficam só as caixas');
      for (const c of ['A-01-02-02', 'E-05-02-01']) assert.strictEqual((await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: c, sku: 'sol-1', qtd: 0 })).st, 200); }
    /* 05/12 — O MOVER NÃO SE REPETE (achado da revisão do GPT: a resposta se perdeu, a tela mandou de novo e moveu outra vez).
       O mesmo `envio` com o mesmo movimento devolve o de antes (repetido) e não move; com outro movimento, recusa; vale depois
       de reiniciar (está no arquivo); sem envio, como sempre */
    { x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'env-1', qtd: 5 });
      assert.strictEqual(x.st, 200);
      const env = 'tela-k3j9x0a1b2c3';
      const onde = async () => (await M.chama('GET', P + '/localizacao-produto?sku=env-1')).o.locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 2, envio: env });
      assert.deepStrictEqual([x.st, x.o.repetido, x.o.de, x.o.para, await onde()], [200, undefined, { endereco: 'A-01-02-02', qtd: 3 }, { endereco: 'E-05-02-01', qtd: 2 }, 'A-01-02-02:3 E-05-02-01:2'], 'o 1º move');
      const lanc = x.o.lancamento;
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'loc-a-01-02-02', para: 'e-05-02-01', sku: 'ENV-1', qtd: 2, envio: env });
      assert.deepStrictEqual([x.st, x.o.repetido, x.o.de, x.o.para, x.o.lancamento, x.o.bling.ok, await onde()], [200, true, { endereco: 'A-01-02-02', qtd: 3 }, { endereco: 'E-05-02-01', qtd: 2 }, lanc, true, 'A-01-02-02:3 E-05-02-01:2'],
        'a repetição (com o código escrito de outro jeito) devolve o de antes e não move');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 1, envio: env });
      assert.deepStrictEqual([x.st, x.o.erro, await onde()], [400, 'este envio já foi usado em outro movimento — atualize a tela e mova de novo', 'A-01-02-02:3 E-05-02-01:2'], 'o mesmo envio pra outro movimento: recusa');
      /* a repetição responde ANTES de conferir a planta de novo: com a planta ilegível agora (o mover novo fica parado), o que JÁ
         foi feito continua respondendo o que fez */
      { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE, ruim = path.join(tmp, 'planta-ruim-envio.json');
        fs.writeFileSync(ruim, '{x'); process.env.GALPAO_PLANTA_FILE = ruim; PL.recarregar();
        try {
          x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 2, envio: env });
          assert.deepStrictEqual([x.st, x.o.repetido, await onde()], [200, true, 'A-01-02-02:3 E-05-02-01:2'], 'planta ilegível: a repetição responde o de antes');
          x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 1, envio: 'tela-novo-0000001' });
          assert.deepStrictEqual([x.st, await onde()], [409, 'A-01-02-02:3 E-05-02-01:2'], '(o movimento novo continua parado)');
        } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); } }
      /* reiniciou o servidor: a peça nova lê o arquivo e reconhece */
      const M2 = R.criar(M.ctx), res2 = { writeHead() {}, end() {} };
      await M2({ headers: { cookie: 'ok' }, corpo: { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 2, envio: env } }, res2, new URL('http://x' + P + '/localizacao-mover'), 'POST');
      assert.deepStrictEqual([res2.st, res2.o.repetido, await onde()], [200, true, 'A-01-02-02:3 E-05-02-01:2'], 'depois de reiniciar, ainda reconhece');
      /* a repetição responde mesmo que a origem tenha mudado depois (contaram de novo): o que ELE fez, sem mexer */
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'env-1', qtd: 0 });
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 2, envio: env });
      assert.deepStrictEqual([x.st, x.o.repetido, await onde()], [200, true, 'E-05-02-01:2'], 'origem zerada depois: a repetição não vira erro nem movimento');
      /* outro envio = outro movimento; sem envio, como sempre; envio torto, recusa */
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'E-05-02-01', para: 'A-01-02-02', sku: 'env-1', qtd: 1, envio: 'tela-outro-0001' });
      assert.deepStrictEqual([x.st, x.o.repetido, await onde()], [200, undefined, 'A-01-02-02:1 E-05-02-01:1']);
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'E-05-02-01', para: 'A-01-02-02', sku: 'env-1', qtd: 1 });
      assert.deepStrictEqual([x.st, await onde()], [200, 'A-01-02-02:2']);
      for (const torto of ['curto', 'tem espaço aqui', { a: 1 }, 'x'.repeat(65)]) {
        x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-02', para: 'E-05-02-01', sku: 'env-1', qtd: 1, envio: torto });
        assert.deepStrictEqual([x.st, x.o.erro, await onde()], [400, 'envio inválido', 'A-01-02-02:2'], JSON.stringify(torto));
      } }
    /* dois estoquistas no mesmo produto (Codex #1020): a escrita que chega por último é a do estado MAIS NOVO */
    { const n0 = M.locBling.length;
      let soltar; M.gravar.atraso = () => new Promise((ok) => { soltar = ok; });
      const a = M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-01', sku: 'novo', qtd: 1 });
      await new Promise((ok) => setTimeout(ok, 20));
      const b = M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-01-01', sku: 'novo', qtd: 1 });
      const c = M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-02-01', sku: 'novo', qtd: 1 });
      await new Promise((ok) => setTimeout(ok, 20));
      M.gravar.atraso = null; soltar();
      const [ra, rb, rc] = await Promise.all([a, b, c]);
      assert.deepStrictEqual(M.locBling.slice(n0).map((l) => l[1]), ['A-01-01-01/A-01-02-01/A-01-02-02/E-05-03-01', 'A-01-01-01/A-01-02-01/A-01-02-02/E-05-01-01/+2'],
        'uma escrita por vez; a que esperava leu o estado de agora, e o 3º pedido pegou a mesma escrita');
      assert.deepStrictEqual([ra.o.bling.ok, rb.o.bling.localizacao, rc.o.bling.localizacao], [true, 'A-01-01-01/A-01-02-01/A-01-02-02/E-05-01-01/+2', 'A-01-01-01/A-01-02-01/A-01-02-02/E-05-01-01/+2']);
      for (const e of ['A-01-02-01', 'E-05-01-01', 'E-05-02-01']) await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: e, sku: 'novo', qtd: 0 }); }
    /* o Bling recusou / demorou: a tela fica sabendo, e "tentar de novo" sobe o estado de agora */
    M.gravar.falha = 'erro Bling 422';
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'novo', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.bling], [200, { ok: false, erro: 'erro Bling 422' }]);
    M.gravar.falha = null;
    { let soltar; M.gravar.atraso = () => new Promise((ok) => { soltar = ok; });
      x = await M.chama('POST', P + '/localizacao-bling', 'ok', { sku: 'NOVO' });
      assert.deepStrictEqual([x.st, x.o.bling.ok, x.o.bling.pendente], [200, false, true], 'Bling lento: responde e segue subindo');
      M.gravar.atraso = null; soltar(); await new Promise((ok) => setTimeout(ok, 20)); }
    x = await M.chama('POST', P + '/localizacao-bling', 'ok', { sku: 'NOVO' });
    assert.deepStrictEqual(x.o, { ok: true, bling: { ok: true, localizacao: 'A-01-01-01/A-01-02-02/E-05-03-01' } });
    x = await M.chama('POST', P + '/localizacao-bling', 'ok', {});
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'falta o SKU do produto']);
    x = await M.chama('POST', P + '/localizacao-bling', null, { sku: 'NOVO' });
    assert.strictEqual(x.st, 401);
    x = await M.chama('GET', P + '/localizacao-produto?sku=NOVO');
    assert.deepStrictEqual([x.st, x.o.total, x.o.locais.map((l) => l.endereco)], [200, 7, ['A-01-01-01', 'A-01-02-02', 'E-05-03-01']]);
    x = await M.chama('GET', P + '/localizacao-produto?sku=');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'falta o SKU do produto']);
    x = await M.chama('GET', P + '/localizacao-nada');
    assert.strictEqual(x.st, 404);
    x = await M.chama('GET', P + '/localizacaox');
    assert.strictEqual(x.tratou, false, 'só /localizacao e /localizacao-*');
    x = await M.chama('GET', P + '/enderecos');
    assert.strictEqual(x.tratou, false);
    assert.ok(fs.existsSync(path.join(M.cache, 'galpao-estoque.json')), pasta + ': a contagem fica na pasta da empresa');
    /* contagem ilegível: 500, e não apaga */
    const arq = path.join(M.cache, 'galpao-estoque.json'), salvo = fs.readFileSync(arq, 'utf8');
    fs.writeFileSync(arq, '{x');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'novo', qtd: 1 });
    assert.deepStrictEqual([x.st, fs.readFileSync(arq, 'utf8')], [500, '{x']);
    x = await M.chama('GET', P + '/localizacao-ver?codigo=E-05-03-01');
    assert.strictEqual(x.st, 500);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'E-05-03-01', sku: 'novo', qtd: 1 });
    assert.strictEqual(x.st, 500);
    fs.writeFileSync(arq, salvo);
    /* cadastro de ENDEREÇOS ilegível: é do servidor (500), não "endereço errado" (400) */
    { const ce = process.env.GALPAO_ENDERECOS_FILE, sc = fs.readFileSync(ce, 'utf8');
      fs.writeFileSync(ce, '{x');
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'novo', qtd: 1 });
      assert.deepStrictEqual([x.st, x.o.erro], [500, 'não consegui ler o cadastro de endereços']);
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'E-05-03-01', sku: 'novo' });
      assert.strictEqual(x.st, 500);
      fs.writeFileSync(ce, sc); }
  }
  /* um Bling que nunca responde não prende a fila (Codex #1020): passado o prazo, cancela e o próximo produto sobe */
  { const M = mundo('amb-checkout-offline', { prazo: 100, bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) } });
    M.gravar.nunca = true;
    let x = await M.chama('POST', '/amb-checkout-offline/localizacao-definir', 'ok', { codigo: 'E-05-04-01', sku: 'trava-1', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.bling.ok, /não respondeu/.test(x.o.bling.erro), M.gravar.sinais[0].aborted], [200, false, true, true], 'prazo: cancelou e respondeu');
    x = await M.chama('POST', '/amb-checkout-offline/localizacao-definir', 'ok', { codigo: 'E-05-04-01', sku: 'trava-2', qtd: 1 });
    assert.deepStrictEqual([x.o.bling, M.locBling.map((l) => l[0])], [{ ok: true, localizacao: 'E-05-04-01' }, ['trava-2']], 'a fila andou'); }
  /* a gravação do rotas-separacao leva o prazo até a consulta e a gravação no Bling; a rota segue sem prazo */
  { const vistos = [];
    const Sx = require('../lib/checkout/rotas-separacao').criar({ prefixo: '/g', tag: 'T', json: () => {}, readBody: async () => ({}), readJson: () => [], writeJson: () => {},
      blingGet: async (...a) => { vistos.push(['get', a.length, a[2]]); return { ok: true, data: { data: [{ id: 9, codigo: 'ABC' }] } }; },
      blingWrite: async (...a) => { vistos.push(['write', a.length, a[3] && a[3].signal]); return { ok: true }; },
      lerReservas: () => ({}), locCache: () => ({}), localizacaoDeProduto: () => '', salvarLoc: () => {}, montarSeparacao: () => ({}), montarSeparacaoPorPedido: () => ({}),
      RESERVAS_FILE: '/x', LOC_LOG_FILE: path.join(tmp, 'loclog.json') });
    const log0 = console.log; console.log = () => {};
    const ctl = new AbortController();
    let r;
    try { r = await Sx.salvarLocalizacao('ABC', 'A-01-01-01', 'joao', ctl.signal); await Sx.salvarLocalizacao('ABC', 'A-01-01-01', 'joao'); } finally { console.log = log0; }
    assert.deepStrictEqual([r.ok, vistos], [true, [['get', 3, ctl.signal], ['write', 4, ctl.signal], ['get', 1, undefined], ['write', 3, undefined]]]); }

  /* empresa sem a gravação ligada: lança, e diz que a localização não subiu */
  { const M = mundo('good-checkout-offline', { semGravar: true, bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) } });
    const x = await M.chama('POST', '/good-checkout-offline/localizacao-definir', 'ok', { codigo: 'E-05-04-01', sku: 'sem-gravar', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.bling], [200, { ok: false, erro: 'a gravação da localização no Bling não está ligada nesta empresa' }]); }
  /* 03/12 — o saldo do produto POR DEPÓSITO (o card de lançar: "Bling GERAL" em verde, o DEFEITO noutra cor): o FÍSICO do
     GERAL (a env da contagem) e o do DEFEITO (a env dele); sem a env, o depósito do Bling com esse NOME — um só: nenhum, ou
     dois, é "sem o depósito" (null), nunca um chute; a lista dos depósitos fica guardada um tempo; os motivos ditos */
  { const ENV = 'TESTE_SALDO_GERAL', ENVD = 'TESTE_SALDO_DEFEITO', dir = path.join(tmp, 'saldo-dep');
    const deps = { lista: [{ id: 11, descricao: 'Geral' }, { id: 22, descricao: ' defeitos ' }, { id: 33, descricao: 'Defeitos antigos' }], falha: false };
    const saldo = { 11: { 70: 184 }, 22: { 70: 3 }, 99: { 70: 8 }, 44: { 70: 0 } }, est = { falha: false, parado: false };
    const M = mundo('girassol-backup-offline', { dir, env: ENV, envDef: ENVD, refPrazo: 400, depLista: 60000,
      bling: {
        '/produtos': (p) => { const c = decodeURIComponent(/codigo=([^&]+)/.exec(p)[1]).toUpperCase(); return { ok: true, data: { data: c === 'LAMINA-13' ? [{ id: 70, codigo: 'LAMINA-13' }] : [] } }; },
        '/depositos': (p, sinal) => (deps.parado ? new Promise((ok, nao) => { deps.esperando = true; if (sinal) sinal.addEventListener('abort', () => { deps.abortado = true; nao(new Error('abortado')); }); })
          : deps.falha ? { ok: false, status: 503 } : { ok: true, data: { data: deps.lista } }),
        '/estoques/saldos/:id': (p) => { if (est.parado) return new Promise(() => {}); if (est.falha) return { ok: false, status: 503 };
          const s2 = saldo[/\/estoques\/saldos\/(\d+)/.exec(p)[1]] || {};
          return { ok: true, data: { data: Object.keys(s2).filter((id) => p.endsWith('idsProdutos[]=' + id)).map((id) => ({ produto: { id: Number(id) }, saldoFisicoTotal: s2[id] })) } }; },
      } });
    const P = '/girassol-backup-offline', ler = async (sku) => (await M.chama('GET', P + '/localizacao-saldo?sku=' + encodeURIComponent(sku))).o;
    const lidas = () => M.chamadas.filter((c) => /^\/(estoques|depositos|produtos\?)/.test(c));
    delete process.env[ENV]; delete process.env[ENVD];
    assert.deepStrictEqual(await ler('lamina-13'), { ok: true, sku: 'lamina-13', geral: { nome: 'GERAL', saldo: 184 }, defeito: { nome: 'DEFEITOS', saldo: 3 } }, 'sem as envs: os depósitos do Bling pelo nome (o dono: GERAL e DEFEITOS; sem diferença de maiúscula e espaço; "Defeitos antigos" não é o DEFEITOS)');
    assert.deepStrictEqual(lidas(), ['/produtos?codigo=lamina-13&limite=100&pagina=1', '/depositos?limite=100', '/estoques/saldos/11?idsProdutos[]=70', '/estoques/saldos/22?idsProdutos[]=70'], 'o produto, a lista dos depósitos, o saldo em cada um');
    M.chamadas.length = 0; await ler('LAMINA-13');
    assert.deepStrictEqual(lidas().filter((c) => c.startsWith('/depositos')), [], 'a lista dos depósitos ficou guardada');
    /* com as envs: os depósitos delas (o GERAL é o MESMO da contagem e da aprovação); zero é saldo */
    process.env[ENV] = '99'; process.env[ENVD] = '44'; M.chamadas.length = 0;
    assert.deepStrictEqual(await ler('lamina-13'), { ok: true, sku: 'lamina-13', geral: { nome: 'GERAL', saldo: 8 }, defeito: { nome: 'DEFEITOS', saldo: 0 } });
    assert.deepStrictEqual(lidas(), ['/produtos?codigo=lamina-13&limite=100&pagina=1', '/estoques/saldos/99?idsProdutos[]=70', '/estoques/saldos/44?idsProdutos[]=70'], 'com as envs a lista dos depósitos nem é lida');
    /* passou o tempo: a lista é lida de novo — dois DEFEITO (ou nenhum GERAL) não viram chute */
    delete process.env[ENV]; delete process.env[ENVD];
    deps.lista = [{ id: 22, descricao: 'DEFEITOS' }, { id: 23, descricao: 'Defeito' }, { id: 12, descricao: 'Geral 2' }]; M.relogio.t += 60001;
    assert.deepStrictEqual(await ler('lamina-13'), { ok: true, sku: 'lamina-13', geral: null, defeito: null }, 'sem o depósito: null, nunca o primeiro que achou (o DEFEITOS e um DEFEITO no singular: dois)');
    /* a lista dos depósitos não veio: o motivo (o da env continua lido) */
    process.env[ENV] = '99'; deps.falha = true; M.relogio.t += 60001;
    assert.deepStrictEqual(await ler('lamina-13'), { ok: true, sku: 'lamina-13', geral: { nome: 'GERAL', saldo: 8 }, defeito: { nome: 'DEFEITOS', saldo: null, erro: 'não consegui ler os depósitos do Bling' } });
    /* sem o saldo do produto no depósito; o Bling fora; o produto que o Bling não tem; sem o SKU; o Bling parado */
    deps.falha = false; deps.lista = [{ id: 22, descricao: 'Defeito' }]; saldo[22] = {}; M.relogio.t += 60001;
    assert.deepStrictEqual((await ler('lamina-13')).defeito, { nome: 'DEFEITOS', saldo: null, erro: 'sem o saldo deste produto no depósito' }, 'o DEFEITO no singular também vale');
    est.falha = true;
    assert.deepStrictEqual((await ler('lamina-13')).geral, { nome: 'GERAL', saldo: null, erro: 'não consegui ler o saldo no Bling (HTTP 503)' });
    est.falha = false;
    const nx = await ler('nao-tem');
    assert.ok(nx.ok === false && /não encontrado no Bling/.test(nx.erro), JSON.stringify(nx));
    const sx = await M.chama('GET', P + '/localizacao-saldo?sku=%20');
    assert.deepStrictEqual([sx.st, sx.o], [400, { ok: false, erro: 'falta o SKU' }]);
    est.parado = true;
    const px = await ler('lamina-13');
    assert.deepStrictEqual(px, { ok: false, erro: 'o Bling não respondeu em 0 s' }, 'o Bling parado não segura a tela: o prazo');
    est.parado = false;
    /* (Codex #1096) a lista dos depósitos parada: o prazo cancela a consulta (não fica pendurada) e a próxima tenta de novo */
    delete process.env[ENV]; delete process.env[ENVD]; deps.parado = true; M.relogio.t += 60001;
    assert.deepStrictEqual(await ler('lamina-13'), { ok: false, erro: 'o Bling não respondeu em 0 s' });
    await new Promise((ok) => setTimeout(ok, 5));
    assert.deepStrictEqual([deps.esperando, deps.abortado], [true, true], 'a consulta da lista foi cancelada no prazo');
    deps.parado = false; deps.lista = [{ id: 11, descricao: 'GERAL' }]; saldo[11] = { 70: 9 };
    assert.deepStrictEqual((await ler('lamina-13')).geral, { nome: 'GERAL', saldo: 9 }, 'e a próxima lê a lista de novo'); }
  /* 03/12 — o saldo de TODOS os produtos da posição de uma vez (o dono, com o print da lista "Já está nesta posição": "aqui q
     me referi a também mostrar o estoque do Bling"): o id do Bling guardado na contagem (sem buscar), o sem id pela busca do
     código, o que o Bling não acha com o erro DELE (não derruba os outros); UMA leitura por depósito pra todos; a posição
     vazia não lê o Bling; sem a posição, 400; o Bling parado, o prazo */
  { const ENV = 'TESTE_SALDOS_GERAL', ENVD = 'TESTE_SALDOS_DEFEITO', est = { parado: false };
    const M = mundo('girassol-backup-offline', { dir: path.join(tmp, 'saldos-posicao'), env: ENV, envDef: ENVD, refPrazo: 400,
      bling: {
        '/produtos': (p) => { const c = decodeURIComponent(/codigo=([^&]+)/.exec(p)[1]).toUpperCase(); return { ok: true, data: { data: c === 'SEM-ID' ? [{ id: 71, codigo: 'SEM-ID' }] : [] } }; },
        '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }),
        '/estoques/saldos/:id': (p) => { if (est.parado) return new Promise(() => {});
          const dep = /\/estoques\/saldos\/(\d+)/.exec(p)[1], s2 = Object.assign({}, { 11: { 70: 184, 71: 5 }, 22: { 70: 3 } }[dep] || {});
          const ids = (p.match(/idsProdutos\[\]=\d+/g) || []).map((x) => x.split('=')[1]);
          if (dep === '11') for (const id of ids) if (Number(id) >= 100) s2[id] = Number(id);   /* (a posição cheia: o saldo é o próprio id) */
          return { ok: true, data: { data: ids.filter((id) => s2[id] != null).map((id) => ({ produto: { id: Number(id) }, saldoFisicoTotal: s2[id] })) } }; },
      } });
    const P = '/girassol-backup-offline';
    delete process.env[ENV]; delete process.env[ENVD];
    for (const [sku, produto] of [['COM-ID', { id: '70', nome: 'Com id' }], ['SEM-ID', { nome: 'Sem id' }], ['NAO-TEM', { nome: 'Nao tem' }]]) {
      const d = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-04-01', sku, qtd: 2, produto });
      assert.strictEqual(d.st, 200, JSON.stringify(d.o));
    }
    await new Promise((ok) => setTimeout(ok, 5));
    process.env[ENV] = '11'; process.env[ENVD] = '22'; M.chamadas.length = 0;
    const r = await M.chama('GET', P + '/localizacao-saldos?endereco=E-05-04-01');
    assert.ok(r.st === 200 && r.o.ok === true && /não encontrado no Bling/.test(r.o.saldos['NAO-TEM'].erro), JSON.stringify(r.o));
    assert.deepStrictEqual([r.o.saldos['COM-ID'], r.o.saldos['SEM-ID'], Object.keys(r.o.saldos).sort()], [
      { geral: { nome: 'GERAL', saldo: 184 }, defeito: { nome: 'DEFEITOS', saldo: 3 } },
      { geral: { nome: 'GERAL', saldo: 5 }, defeito: { nome: 'DEFEITOS', saldo: null, erro: 'sem o saldo deste produto no depósito' } },
      ['COM-ID', 'NAO-TEM', 'SEM-ID']], 'cada produto com o dele');
    const lidas = M.chamadas.filter((c) => /^\/(estoques|produtos\?)/.test(c));
    assert.deepStrictEqual([lidas.filter((c) => c.startsWith('/estoques')), lidas.some((c) => /codigo=COM-ID/i.test(c)), lidas.some((c) => /codigo=SEM-ID/i.test(c))],
      [['/estoques/saldos/11?idsProdutos[]=70&idsProdutos[]=71', '/estoques/saldos/22?idsProdutos[]=70&idsProdutos[]=71'], false, true], 'uma leitura por depósito pra todos; o id guardado não busca');
    M.chamadas.length = 0;
    const v = await M.chama('GET', P + '/localizacao-saldos?endereco=E-05-04-02');
    assert.deepStrictEqual([v.st, v.o, M.chamadas], [200, { ok: true, saldos: {} }, []], 'posição vazia: nada lido');
    const sx = await M.chama('GET', P + '/localizacao-saldos?endereco=%20');
    assert.deepStrictEqual([sx.st, sx.o], [400, { ok: false, erro: 'falta a posição' }]);
    /* (Codex #1098) a posição com MUITOS produtos: todos vêm (o 31º não fica sem número), o saldo em lotes de 40 */
    { const GEp = GE.criar({ arquivo: path.join(tmp, 'saldos-posicao', 'galpao-estoque.json') });
      for (let n = 0; n < 45; n++) assert.ok(GEp.definir({ endereco: 'E-05-04-03', sku: 'P' + n, qtd: 1, produto: { id: String(100 + n), nome: 'P' + n }, quem: 'x' }).ok);
      M.chamadas.length = 0;
      const ch = await M.chama('GET', P + '/localizacao-saldos?endereco=E-05-04-03');
      assert.deepStrictEqual([ch.st, Object.keys(ch.o.saldos).length, ch.o.saldos.P44.geral, ch.o.saldos.P30.geral, ch.o.saldos.P0.geral],
        [200, 45, { nome: 'GERAL', saldo: 144 }, { nome: 'GERAL', saldo: 130 }, { nome: 'GERAL', saldo: 100 }], 'todos os 45');
      assert.deepStrictEqual(M.chamadas.filter((c) => c.startsWith('/estoques')).map((c) => c.split('?')[0] + ' ' + (c.match(/idsProdutos/g) || []).length),
        ['/estoques/saldos/11 40', '/estoques/saldos/11 5', '/estoques/saldos/22 40', '/estoques/saldos/22 5'], 'em lotes de 40, sem busca nenhuma');
      assert.strictEqual(M.chamadas.some((c) => c.startsWith('/produtos')), false); }
    est.parado = true;
    assert.deepStrictEqual((await M.chama('GET', P + '/localizacao-saldos?endereco=E-05-04-01')).o, { ok: false, erro: 'o Bling não respondeu em 0 s' }, 'o Bling parado: o prazo');
    est.parado = false; delete process.env[ENV]; delete process.env[ENVD]; }
  /* a FOTO do Bling na hora da contagem (revisão de 30/11): depois de gravar, o saldo no depósito da empresa e a fila
     de pedidos daquela hora ficam na contagem — pelo id guardado (1 chamada) ou achando pelo código; sem depósito, Bling
     fora ou parado, o motivo fica; a resposta não espera um Bling parado; kit recusado e mover não leem o Bling */
  { const ENV = 'TESTE_LOC_DEPOSITO', dir = path.join(tmp, 'foto');
    const saldo = { 41: 7 }, est = { parado: false, falha: false };
    grava(path.join(dir, 'manifest.json'), { 601: {} });
    grava(path.join(dir, '601', 'pedido.json'), { itens: [{ sku: 'foto-1', qtd: 2 }] });
    const M = mundo('girassol-backup-offline', { dir, env: ENV, refEspera: 150, refPrazo: 400,
      kits: { 'KIT-F': { kit: true, sabido: true, motivo: 'composicao', componentes: [] } },
      bling: {
        '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }),
        '/produtos': (p) => { const c = decodeURIComponent(/codigo=([^&]+)/.exec(p)[1]).toUpperCase(); return { ok: true, data: { data: c === 'FOTO-2' ? [{ id: 42, codigo: 'FOTO-2' }] : [] } }; },
        '/estoques/saldos/:id': (p) => (est.parado ? new Promise(() => {}) : est.falha ? { ok: false, status: 503 }
          : { ok: true, data: { data: Object.keys(saldo).filter((id) => p.includes('idsProdutos[]=' + id + '&') || p.endsWith('idsProdutos[]=' + id)).map((id) => ({ produto: { id: Number(id) }, saldoFisicoTotal: saldo[id] })) } }),
      } });
    const P = '/girassol-backup-offline';
    const ref = (sku, end) => { const pr = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).resumo().produtos.find((x) => x.chave === sku.toUpperCase()); const r = pr && pr.refs.find((y) => y.endereco === end && !y.zero); return r ? (delete r.id, r) : r; };
    const refZero = (sku) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).resumo().produtos.find((x) => x.chave === sku.toUpperCase()).refs.filter((y) => y.zero).map((y) => { delete y.id; return y; });
    const saldos = () => M.chamadas.filter((c) => /^\/(estoques|produtos\?)/.test(c));
    delete process.env[ENV];
    let x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 3, produto: { id: 41 } });
    assert.deepStrictEqual([x.st, 'referencia' in x.o, ref('foto-1', 'A-01-01-01').erro, saldos()], [200, false, 'depósito desta empresa não configurado (' + ENV + ')', []], 'sem depósito: o motivo, sem ler o Bling');
    process.env[ENV] = '555';
    M.relogio.t += 1000;
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 3, produto: { id: 41 } });
    assert.deepStrictEqual(ref('foto-1', 'A-01-01-01'), { endereco: 'A-01-01-01', em: new Date(M.relogio.t).toISOString(), bling: 7, fila: { atendido: 2, aguardando: 0, incompleto: false }, deposito: '555', produto_id: '41' }, 'o saldo do depósito (e qual — 12/12), de qual CADASTRO do Bling ele é (19/12, A008) e a fila DAQUELA hora');
    assert.deepStrictEqual(saldos(), ['/estoques/saldos/555?idsProdutos[]=41'], 'com o id guardado: 1 chamada');
    /* (06/12) o que a 📦 separação pela posição já tirou pro pedido que ainda está na fila: a foto leva só o atendido que ainda
       pode estar na PRATELEIRA (a peça tirada pela lista é contagem nova — com o pedido dela na fila, o produto ficava "com
       pedido em aberto" na aprovação); a fila de agora diz o separado à parte, e a tela do Mapeamento continua com a de sempre */
    { const arqS = path.join(dir, 'galpao-separacao.json');
      grava(arqS, { listas: { L1: { id: 'L1', estado: 'aberta', pedidos: [{ id: '601' }], linhas: [{ chave: 'FOTO-1', sku: 'foto-1', qtd: 2, por_pedido: { 601: 2 }, pegar: [{ endereco: 'B-01-01-01', qtd: 2, pegou: 1, falta: 0, envios: [{ e: 'bip-foto-0001', q: 1, em: new Date(M.relogio.t).toISOString() }] }] }] } }, recontar: {} });
      M.relogio.t += 1000; M.chamadas.length = 0;
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 3, produto: { id: 41 } });
      assert.deepStrictEqual(ref('foto-1', 'A-01-01-01').fila, { atendido: 1, aguardando: 0, incompleto: false }, 'a foto: 2 no pedido, 1 já tirado pela lista');
      x = await M.chama('GET', P + '/localizacao-produto?sku=foto-1');
      assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 0, pedidos: 1, separado: 1 }, 'a fila de agora: o separado à parte');
      /* (Codex #1155, 2ª) o mesmo bipe, mas na posição recontada DEPOIS dele: a contagem já diz o que está lá — o bipe não
         desconta mais (a foto leva a fila inteira) */
      { const d = JSON.parse(fs.readFileSync(arqS, 'utf8')); d.listas.L1.linhas[0].pegar[0].endereco = 'A-01-01-01'; d.listas.L1.linhas[0].pegar[0].envios[0].em = new Date(M.relogio.t).toISOString(); grava(arqS, d); }
      M.relogio.t += 1000;
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 3, produto: { id: 41 } });
      assert.deepStrictEqual(ref('foto-1', 'A-01-01-01').fila, { atendido: 2, aguardando: 0, incompleto: false }, 'a posição do bipe recontada depois dele: a fila inteira');
      x = await M.chama('GET', P + '/localizacao-produto?sku=foto-1');
      assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 0, pedidos: 1 }, 'e a de agora, sem o separado');
      /* (Codex #1155, 3ª) e o ➡️ Mover que leva tudo da posição recontada não traz o bipe de volta (a recontagem fica lembrada) */
      M.relogio.t += 1000;
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'A-01-01-02', sku: 'foto-1', qtd: 3 });
      assert.strictEqual(x.st, 200, JSON.stringify(x.o));
      x = await M.chama('GET', P + '/localizacao-produto?sku=foto-1');
      assert.deepStrictEqual([x.o.locais.map((l) => l.endereco), x.o.fila], [['A-01-01-02'], { atendido: 2, aguardando: 0, pedidos: 1 }], 'levou tudo da recontada: continua sem o separado');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-02', para: 'A-01-01-01', sku: 'foto-1', qtd: 3 });
      assert.strictEqual(x.st, 200, JSON.stringify(x.o));
      fs.unlinkSync(arqS);
      M.relogio.t += 1000;
      x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 3, produto: { id: 41 } });
      assert.deepStrictEqual(ref('foto-1', 'A-01-01-01').fila, { atendido: 2, aguardando: 0, incompleto: false }, 'sem lista: a fila inteira, como sempre'); }
    saldo[41] = 5;   /* vendeu depois: a foto da contagem não muda */
    assert.strictEqual(ref('foto-1', 'A-01-01-01').bling, 7);
    /* a fila da foto é a de AGORA, não a guardada há segundos (Codex #1024): pedido que entrou no manifesto logo depois de
       uma consulta já baixou o Bling — a foto tem que levar o pedido junto */
    saldo[43] = 3; M.chamadas.length = 0;
    x = await M.chama('GET', P + '/localizacao-produto?sku=foto-3');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 0, pedidos: 0 });
    grava(path.join(dir, 'manifest.json'), { 601: {}, 602: {} });
    grava(path.join(dir, '602', 'pedido.json'), { itens: [{ sku: 'FOTO-3', qtd: 2 }] });
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'foto-3', qtd: 5, produto: { id: 43 } });
    assert.deepStrictEqual([ref('foto-3', 'A-01-02-02').bling, ref('foto-3', 'A-01-02-02').fila], [3, { atendido: 2, aguardando: 0, incompleto: false }], 'o pedido de 2 segundos atrás está na foto');
    /* (25/12, auditoria do Codex A009) o pedido da fila que não lê na hora da contagem: a foto guarda qual */
    grava(path.join(dir, 'manifest.json'), { 601: {}, 602: {}, 603: { numero: 9603 } });
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'foto-3', qtd: 5, produto: { id: 43 } });
    assert.deepStrictEqual(ref('foto-3', 'A-01-02-02').fila, { atendido: 2, aguardando: 0, incompleto: true, atendido_incompleto: 'o pedido 9603' });
    grava(path.join(dir, 'manifest.json'), { 601: {}, 602: {} });
    /* sem o id: acha pelo código exato; sem saldo no depósito, diz */
    M.chamadas.length = 0;
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-02', sku: 'foto-2', qtd: 1 });
    assert.deepStrictEqual([saldos(), ref('foto-2', 'A-01-01-02').erro], [['/produtos?codigo=foto-2&limite=100&pagina=1', '/estoques/saldos/555?idsProdutos[]=42'], 'sem o saldo deste produto no depósito']);
    saldo[42] = 0;
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-02', sku: 'foto-2', qtd: 1 });
    assert.strictEqual(ref('foto-2', 'A-01-01-02').bling, 0, 'zero é saldo (não é ausência)');
    /* (19/12, auditoria A008) sem o id na contagem, a foto guarda o cadastro que ELA achou pelo código — a aprovação só grava nele;
       a foto sem saldo não guarda cadastro nenhum */
    assert.strictEqual(ref('foto-2', 'A-01-01-02').produto_id, '42', 'de qual cadastro do Bling é o saldo: ' + JSON.stringify(ref('foto-2', 'A-01-01-02')));
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-01', sku: 'foto-9', qtd: 1 });
    assert.ok(/não encontrado no Bling/.test(ref('foto-9', 'A-01-02-01').erro), 'produto que o Bling não tem: o motivo');
    assert.strictEqual('produto_id' in ref('foto-9', 'A-01-02-01'), false, 'sem saldo, a foto não diz cadastro');
    est.falha = true;
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 4 });
    assert.strictEqual(ref('foto-1', 'A-01-01-01').erro, 'não consegui ler o saldo no Bling (HTTP 503)', 'Bling fora: o motivo');
    est.falha = false;
    /* "não está aqui": a foto dele também */
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E-05-03-01', sku: 'foto-1', qtd: 0 });
    assert.deepStrictEqual(refZero('foto-1').map((r) => [r.endereco, r.bling]), [['E-05-03-01', 5]]);
    /* Bling PARADO: a contagem responde sem esperar; a foto fica pendente e, no prazo, guarda o motivo */
    est.parado = true;
    const t0 = Date.now();
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'foto-1', qtd: 6 });
    assert.ok(x.st === 200 && Date.now() - t0 < 380, 'esperou ' + (Date.now() - t0) + ' ms');
    assert.strictEqual(ref('foto-1', 'A-01-01-01').pendente, true);
    await new Promise((ok) => setTimeout(ok, 450));
    assert.deepStrictEqual([ref('foto-1', 'A-01-01-01').pendente, ref('foto-1', 'A-01-01-01').erro], [undefined, 'o Bling não respondeu em 0 s']);
    est.parado = false;
    /* kit recusado e mover: nada de foto nova */
    M.chamadas.length = 0;
    await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'kit-f', qtd: 1 });
    await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-02', para: 'A-01-02-02', sku: 'foto-2' });
    assert.deepStrictEqual([saldos(), ref('foto-2', 'A-01-02-02').bling], [[], 0], 'mover leva a foto, não tira outra');
    delete process.env[ENV]; }

  /* 01/12 — o INVENTÁRIO da tela (GET /localizacao-tudo): o que está contado e onde, igual à soma da contagem; sem o
     "contado zero" (não está em lugar nenhum), sem a referência da aprovação; com sessão; cada empresa a sua */
  { const P = '/girassol-backup-offline', M = mundo('girassol-backup-offline', { bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) } });
    let x = await M.chama('GET', P + '/localizacao-tudo', null);
    assert.deepStrictEqual([x.st, x.o.ok], [401, false], 'sem sessão');
    x = await M.chama('GET', P + '/localizacao-tudo');
    const base = GE.criar({ arquivo: path.join(tmp, 'girassol-backup-offline', 'galpao-estoque.json') }).resumo().produtos;
    assert.ok(base.some((b) => b.total === 0) && base.some((b) => b.total > 0) && base.some((b) => b.refs && b.refs.length), 'o teste precisa de contado zero e de referência pra provar algo');
    assert.deepStrictEqual(x.o.produtos.map((p) => [p.sku, p.total, p.locais.map((l) => l.endereco + '=' + l.qtd).join(',')]),
      base.filter((b) => b.total > 0).map((b) => [b.sku, b.total, b.locais.map((l) => l.endereco + '=' + l.qtd).join(',')]), 'o mesmo da contagem, sem o contado zero');
    assert.deepStrictEqual([...new Set(x.o.produtos.map((p) => Object.keys(p).join(',')))], ['sku,nome,ean,img,total,locais,kg,m3'], 'só o que a tela mostra (o custo, só pro admin)');
    /* 12/12 — o PESO de uma peça (lib/galpao-pesos): sem pesos guardados, todos "sem peso" (null — nunca 0); com eles, o bruto
       (senão o líquido); o de OUTRO cadastro (o id da contagem não bate) não vale; os pesos que não leram: sem `kg` nenhum, e o
       erro dito (a tela não mostra peso) */
    assert.ok(x.o.produtos.length >= 2 && x.o.produtos.every((p) => p.kg === null) && !('pesos_erro' in x.o), 'sem pesos guardados: sem peso');
    { const arqP = path.join(tmp, 'girassol-backup-offline', 'galpao-pesos.json'), [p1, p2] = base.filter((b) => b.total > 0);
      const skus = {}; skus[p1.chave] = { id: p1.id, bruto: 2.5, liquido: 2, em: '2026-12-12T10:00:00.000Z' }; skus[p2.chave] = { id: 'outro-cadastro', bruto: 9, liquido: 9, em: '2026-12-12T10:00:00.000Z' };
      fs.writeFileSync(arqP, JSON.stringify({ skus }));
      x = await M.chama('GET', P + '/localizacao-tudo');
      const kg = (sku) => x.o.produtos.find((p) => p.sku === sku).kg;
      assert.ok(p2.id, 'o teste precisa do id da contagem pra provar o outro cadastro');
      assert.deepStrictEqual([kg(p1.sku), kg(p2.sku)], [2.5, null], 'o bruto; o de outro cadastro não vale');
      fs.writeFileSync(arqP, '{ torto');
      x = await M.chama('GET', P + '/localizacao-tudo');
      assert.deepStrictEqual([x.o.ok, x.o.produtos.some((p) => 'kg' in p), x.o.pesos_erro], [true, false, 'não consegui ler os pesos guardados'], 'os pesos que não leram: nenhum peso, o erro dito');
      fs.unlinkSync(arqP); }
    /* 12/12 — o VOLUME e o CUSTO de uma peça (lib/galpao-catalogo › porId — o dono: "Faz tudo"), pelo ID da contagem: sem a tabela,
       sem medida (null); o custo só pro ADMIN; com a tabela, o volume na unidade do Bling; o de outro cadastro não vale; a tabela
       torta: nenhum dos dois, o erro dito (o mapa não mostra volume nem valor) */
    { const CAT = require('../lib/galpao-catalogo'), vivos = base.filter((b) => b.total > 0), p1 = vivos.find((b) => b.id), p2 = vivos.find((b) => b !== p1), dirC = path.join(tmp, 'girassol-backup-offline');
      x = await M.chama('GET', P + '/localizacao-tudo');
      assert.ok(x.o.produtos.every((p) => p.m3 === null && !('custo' in p)) && !('tabela_erro' in x.o), 'sem a tabela: sem medida; o custo nem vem (não é admin)');
      assert.ok(p1 && p2, 'o teste precisa de um produto com o id da contagem e de outro');
      assert.strictEqual(CAT.importar(dirC, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'],
        [p1.id, p1.sku, '20,00', '30,00', '40,00', 'Centímetro', '12,50'], ['99999', p2.sku, '1', '1', '1', 'Metros', '5']], { quando: Date.now() - 1000 }).ok, true);
      x = await M.chama('GET', P + '/localizacao-tudo');
      const de = (sku) => x.o.produtos.find((p) => p.sku === sku);
      assert.deepStrictEqual([de(p1.sku).m3, 'custo' in de(p1.sku), de(p2.sku).m3], [0.024, false, null], 'o volume (20 × 30 × 40 cm); o de outro cadastro (o ID não bate) não vale; o custo não vem');
      M.ctx.souAdmin = (q) => q === 'joao';
      x = await M.chama('GET', P + '/localizacao-tudo');
      assert.deepStrictEqual([de(p1.sku).custo, de(p2.sku).custo, de(p1.sku).m3], [12.5, null, 0.024], 'o admin: o custo de uma peça');
      /* (12/12, o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto unitario") cada lugar leva o volume do que
         está nele: o solto pela peça; a 📦 caixa master pela 📏 dela (sem precisar da peça na tabela) */
      assert.deepStrictEqual(de(p1.sku).locais.map((l) => l.volume), de(p1.sku).locais.map((l) => ({ m3: Math.round(l.qtd * 0.024 * 1e6) / 1e6, falta: false })), 'o solto: quantas × a peça');
      assert.ok(de(p2.sku).locais.every((l) => l.volume.m3 === 0 && l.volume.falta === true), 'sem a peça (outro cadastro): falta');
      { const arqE = path.join(dirC, 'galpao-estoque.json'), antes = fs.readFileSync(arqE);
        { const rd = GE.criar({ arquivo: arqE }).definir({ endereco: 'A-02-05-01', sku: 'CX-MASTER-T', qtd: 375, quem: 'joao', produto: { id: '777', nome: 'Na caixa' }, master: true, por_caixa: 25, medida: { l: 40, a: 30, p: 30 } }); assert.ok(rd.ok, JSON.stringify(rd)); }
        x = await M.chama('GET', P + '/localizacao-tudo');
        assert.deepStrictEqual(de('CX-MASTER-T').locais.map((l) => [l.endereco, l.volume]), [['A-02-05-01', { m3: 0.54, falta: false }]], 'a caixa master: as 15 caixas pela 📏 (40 × 30 × 30 cm) — sem a peça na tabela');
        assert.ok(!('master' in de('CX-MASTER-T').locais[0]) && !('medida' in de('CX-MASTER-T').locais[0]), 'a caixa do lugar não vai pra tela (só o volume)');
        fs.writeFileSync(arqE, antes); }
      fs.writeFileSync(path.join(dirC, CAT.ARQUIVO), '{ torto');
      x = await M.chama('GET', P + '/localizacao-tudo');
      assert.deepStrictEqual([x.o.ok, x.o.produtos.some((p) => 'm3' in p || 'custo' in p), x.o.tabela_erro, x.o.produtos.every((p) => 'kg' in p)], [true, false, 'não consegui ler a tabela guardada', true], 'a tabela que não lê: nenhum dos dois, o erro dito (o peso fica)');
      delete M.ctx.souAdmin; fs.unlinkSync(path.join(dirC, CAT.ARQUIVO)); }
    assert.deepStrictEqual([...new Set(x.o.produtos.flatMap((p) => p.locais.map((l) => Object.keys(l).join(','))))], ['endereco,qtd,contado_em,contado_por']);
    assert.ok(!/"refs?"|"bling"|"zerado"/.test(JSON.stringify(x.o)), 'nada da referência da aprovação');
    const amb = await mundo('amb-checkout-offline', { bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) } }).chama('GET', '/amb-checkout-offline/localizacao-tudo');
    const baseAmb = GE.criar({ arquivo: path.join(tmp, 'amb-checkout-offline', 'galpao-estoque.json') }).resumo().produtos.filter((b) => b.total > 0);
    assert.deepStrictEqual([amb.st, amb.o.produtos.map((p) => p.sku + '=' + p.total)], [200, baseAmb.map((b) => b.sku + '=' + b.total)], 'a AMB vê a contagem DELA');
    assert.notDeepStrictEqual(amb.o.produtos, x.o.produtos, 'e não a da Girassol'); }

  /* cada empresa no arquivo DELA: o que a Girassol contou não aparece na AMB */
  assert.deepStrictEqual(GE.criar({ arquivo: path.join(tmp, 'girassol-backup-offline', 'galpao-estoque.json') }).ondeEsta('novo').total, 7);
  { const d = readJson(path.join(tmp, 'amb-checkout-offline', 'galpao-estoque.json')); assert.ok(d && !JSON.stringify(d).includes('ABC-1')); }

  /* ═══ D — a tela, o código dela rodado aqui ═══ */
  const html = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  /* 01/12: o mapa e o inventário entram antes, inteiros (os arquivos de produção); o da tela é o que tem o MOD */
  assert.deepStrictEqual([blocos.length, blocos.filter((b) => b.includes('raiz.MapaGalpao = api')).length, blocos.filter((b) => b.includes('raiz.InventarioGalpao = api')).length, blocos.filter((b) => b.includes('raiz.EtiquetaEndereco = api')).length, blocos.filter((b) => b.includes('function botaoCamera(campo, opc){')).length, blocos.filter((b) => b.includes('function somBipe(ok){')).length, blocos.filter((b) => b.includes('raiz.EanBling = api')).length, blocos.filter((b) => b.includes('raiz.MedidaCaixa = api')).length, blocos.filter((b) => b.includes('raiz.Etiquetar = api0')).length, blocos.filter((b) => b.includes('raiz.SemEan = api0')).length, blocos.filter((b) => b.includes('raiz.Pendente = api0')).length, blocos.filter((b) => b.includes('raiz.OcupacaoMapa = api')).length, blocos.filter((b) => b.includes('raiz.OQueVai = api0')).length, blocos.filter((b) => b.includes('raiz.MedidaPeca = api0')).length, blocos.filter((b) => b.includes('raiz.AcertarCaixas = api0')).length, blocos.filter((b) => b.includes('raiz.CaixaCabe = api0')).length], [17, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);   /* (01/01/2027: a 📏 da peça solta — medida-peca-galpao.js) */   /* (11/12: e a 🥛/🎨 ocupação do 🗺️ Mapa — ocupacao-mapa-galpao.js) */   /* (11/12, Codex: o 🔖 cadastro pendente — cadastro-pendente-galpao.js) */   /* (03/12: e a câmera do celular — camera-galpao.js; 06/12: o som do bipe — som-bipe.js; 07/12, v120: o EAN que a expedição aceita — ean-bling-galpao.js; 09/12, v138: a 📏 da caixa master — caixa-medida-galpao.js; 11/12, v153: o 🏷️ Etiquetar — etiquetar-caixas-galpao.js; v155: o 🏷️ sem etiqueta EAN — sem-etiqueta-ean-galpao.js) */   /* (23/12, 6g4: o "o que vai" do ➡️ Mover — soltas-mover-galpao.js) */
  const scripts = blocos.filter((b) => b.includes("const MOD = '"));
  assert.strictEqual(scripts.length, 1);
  const el = () => ({ addEventListener() {}, focus() {}, select() { this.sel = true; }, setSelectionRange(a, b) { this.sel = a === 0 && b > 0 && b === this.value.length; },
    dataset: {}, style: {}, value: '', textContent: '', className: '', innerHTML: '', classList: { toggle() {} }, setAttribute() {}, appendChild(c) { c.parentNode = this; }, clientWidth: 0,
    getBoundingClientRect: () => ({ top: 0 }), scrollIntoView() {} });   /* (04/12: a busca desce até o produto achado — aqui ele já está à vista) */
  const elems = {};
  for (const id of ['caixa', 'caixaSim', 'caixaNao', 'fIr']) elems[id] = Object.assign(el(), { ouv: {}, attrs: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });   /* (01/12 (9): os ouvintes e os atributos destes ficam guardados) */
  const doc = { getElementById: (id) => elems[id] || (elems[id] = el()), addEventListener() {}, querySelectorAll: () => [], querySelector: () => null,
    documentElement: { style: { setProperty() {} } } };   /* (04/12: a folga da barra grudada — sem barra aqui) */
  const janela = { MapaGalpao: require('../lib/checkout/painel/mapa-galpao'), InventarioGalpao: require('../lib/checkout/painel/inventario-galpao'), innerWidth: 1280, addEventListener() {}, location: { search: '' } };
  let respostaFetch = async () => ({ ok: true, status: 200, json: async () => ({}) });
  const SONS = [];   /* (06/12: o som do bipe que a tela pediu — true o lido, false o com erro; o som mesmo: scripts/teste-galpao-som-bipe.js) */
  const F = new Function('document', 'fetch', 'window', 'localStorage', 'somBipe', 'EanBling', 'MedidaCaixa', 'Etiquetar', 'SemEan', 'Pendente', 'OcupacaoMapa', 'OQueVai', 'PesoMedida', 'MedidaPeca', 'AcertarCaixas', 'CaixaCabe', scripts[0] + '\nreturn { campoQtd, textoFila, avisoAguardando, foto, RE_END, ehPosicao, saldoAoVivo, saldoDepositos, abrirLocal, abrirMover, abrirContar, salvarMover, escolher, lancar, fecharCaixa, tirar, gravarContei, ir, buscarProduto, caberNoCampo, escolherDaLista };')(doc, (...a) => respostaFetch(...a), janela, { getItem: () => null, setItem() {} }, (v) => SONS.push(v), require('../lib/checkout/painel/ean-bling-galpao'), require('../lib/checkout/painel/caixa-medida-galpao'), require('../lib/checkout/painel/etiquetar-caixas-galpao'), require('../lib/checkout/painel/sem-etiqueta-ean-galpao'), require('../lib/checkout/painel/cadastro-pendente-galpao'), require('../lib/checkout/painel/ocupacao-mapa-galpao'), require('../lib/checkout/painel/soltas-mover-galpao'), { html: () => '', card: () => '', ler() {}, pendente: () => false }, require('../lib/checkout/painel/medida-peca-galpao'), require('../lib/checkout/painel/acertar-caixas-galpao'), require('../lib/checkout/painel/caixa-cabe-galpao'));   /* (24/12: o peso e a medida que faltam no Bling — scripts/teste-produto-peso-medida.js) */   /* (11/12, v153: o 🏷️ Etiquetar — a peça de produção) */   /* (07/12, v120: o EAN que a expedição aceita — a peça de produção; 09/12, v138: a 📏 da caixa master) */
  const campo = (v, p) => { const q = Object.assign(el(), { value: v }), m = el(); let salvou = 0; F.campoQtd(q, p, m, () => { salvou++; }); return { q, m, salvou: () => salvou }; };
  const prod = { ean: '7891234567895', sku: 'ABC-1' };
  let c = campo('7891234567895', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['1', 'msg ok', 0], '1º bipe = 1');
  c = campo('4' + '7891234567895', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['5', 0], 'bipe depois do número soma 1');
  c = campo('abc-1', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['1', 0], 'bipe do SKU com letra');
  c = campo('12', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['12', 1], 'número digitado lança');
  /* (07/12, v121: o produto sem o EAN do Bling — o da posição — pergunta ao Bling o de agora antes: scripts/teste-galpao-inventario.js;
     com o EAN do Bling já sabido, o código de outro produto dá o erro na hora) */
  c = campo('7899999999999', Object.assign({ ean_bling: prod.ean }, prod));
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['', 'msg erro', 0], 'código de outro produto não vira quantidade');
  c = campo('12a', prod);
  assert.deepStrictEqual([c.m.className, c.salvou()], ['msg erro', 0]);
  c = campo('1500', prod);
  assert.deepStrictEqual([c.m.className, c.salvou()], ['msg erro', 0], 'mil ou mais pede confirmação');
  F.campoQtd(c.q, prod, c.m, () => { c.ok = true; });
  assert.strictEqual(c.ok, true, 'o 2º Enter confirma');
  /* bipou a etiqueta da próxima posição sem lançar esta: o número fica, e avisa (revisão de 30/11) */
  c = campo('5LOC-A-03-02-01', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, /etiqueta de uma posição/.test(c.m.textContent), c.salvou()], ['5', 'msg erro', true, 0]);
  c = campo('loc-e-05-03-01', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['', 'msg erro', 0]);
  c = campo('7LOC-A03-2-1', prod);   /* a etiqueta antiga também é etiqueta */
  assert.deepStrictEqual([c.q.value, /etiqueta de uma posição/.test(c.m.textContent), c.salvou()], ['7', true, 0]);
  /* (06/12) o som do bipe na quantidade: o bipe que somou, o lido; o código de outro produto, a etiqueta e o que não é número, o com
     erro; o número digitado que lança (e o "mil ou mais?"), nenhum */
  { const som = (v) => { SONS.length = 0; campo(v, Object.assign({ ean_bling: prod.ean }, prod)); return SONS.slice(); };   /* (v121: com o EAN do Bling já sabido — sem, pergunta ao Bling antes) */
    assert.deepStrictEqual([som('7891234567895'), som('4' + '7891234567895'), som('abc-1')], [[true], [true], [true]], 'somou: o lido');
    assert.deepStrictEqual([som('7899999999999'), som('12a'), som('5LOC-A-03-02-01'), som('x7891234567895')], [[false], [false], [false], [false]], 'não somou: o com erro');
    assert.deepStrictEqual([som('12'), som('1500')], [[], []], 'o número digitado: nenhum'); }
  c = campo('loc-e05-3', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['', 'msg erro', 0]);
  c = campo('4LOC-G030201', prod);   /* 01/12: a etiqueta pequena da bandeja (código curto) também é etiqueta */
  assert.deepStrictEqual([c.q.value, /etiqueta de uma posição/.test(c.m.textContent), c.salvou()], ['4', true, 0]);
  c = campo('4512', { sku: '4512' });
  assert.deepStrictEqual([c.q.value, c.salvou()], ['4512', 0], 'SKU curto só de dígitos não é bipe — e como número grande pede confirmação');
  assert.strictEqual(F.textoFila({ atendido: 2, aguardando: 1, pedidos: 2 }), '🛒 em pedidos: 3 (2 atendido · 1 aguardando — 2 pedidos)');
  assert.strictEqual(F.textoFila({ atendido: 0, aguardando: 1, pedidos: 1, aguardando_incompleto: true }), '🛒 em pedidos: 1 (1 aguardando — 1 pedido) · ainda conferindo o aguardando no Bling, pode ter mais');
  assert.strictEqual(F.textoFila({ atendido: 0, aguardando: 0, pedidos: 0 }), '');
  /* 03/12 — o aviso não pede nada ao estoquista ("isso nao faz sentido. Fala pra bipar de novo depois"): a tela completa sozinha */
  assert.strictEqual(F.avisoAguardando([{}, { aguardando_incompleto: true }]), '<div class="quem aviso-ag">⏳ conferindo no Bling os pedidos em AGUARDANDO — o "em pedidos" se atualiza sozinho</div>');
  assert.strictEqual(F.avisoAguardando([{}]), '');
  assert.strictEqual(F.avisoAguardando([{}, { atendido_incompleto: 'o pedido <1>' }]), '<div class="quem">⚠️ não deu pra ler o pedido &lt;1&gt; — o "em pedidos" pode estar faltando algum</div>', '(25/12, A009)');
  assert.ok(!html.includes('pra ver completo</div>') && !html.includes("'⏳ os pedidos no AGUARDANDO"), 'o aviso antigo ("bipe de novo daqui a pouco") saiu');
  assert.ok(F.foto('javascript:alert(1)').includes('vazia') && !F.foto('javascript:alert(1)').includes('javascript'), 'só http(s) vira foto');
  assert.ok(!/url\(&quot;[^&]*"/.test(F.foto('https://x/a"b.png')) && F.foto('https://x/a"b.png').includes('%22'), 'aspas na URL não fecham o estilo');
  /* o leitor digitando: o que está selecionado é SUBSTITUÍDO, senão o código entra depois — 3 bipes = 3 (Codex #1020) */
  { const q = el(), m = el(); let salvou = 0;
    const bipar = (cod) => { q.value = q.sel ? cod : q.value + cod; q.sel = false; F.campoQtd(q, prod, m, () => { salvou++; }); };
    bipar('7891234567895'); bipar('7891234567895'); bipar('7891234567895');
    assert.deepStrictEqual([q.value, salvou], ['3', 0], 'cada bipe soma 1');
    F.campoQtd(q, prod, m, () => { salvou++; });
    assert.strictEqual(salvou, 1, 'Enter sem bipe lança os 3'); }
  /* "Bling agora" é o saldo ao vivo; resposta de um produto não escreve na tela de outro */
  { respostaFetch = async (u) => ({ ok: true, status: 200, json: async () => ({ ok: true, saldo: /sku=A/.test(u) ? 7 : 9 }) });
    await F.saldoAoVivo('A', 'saldoX');
    assert.strictEqual(elems.saldoX.textContent, '7');
    assert.ok(/\/contagem-saldo\?sku=A$/.test(await new Promise((ok) => { respostaFetch = async (u) => { ok(u); return { ok: true, status: 200, json: async () => ({ ok: true, saldo: 1 }) }; }; F.saldoAoVivo('A', 'saldoY'); })));
    let soltar; respostaFetch = () => new Promise((ok) => { soltar = () => ok({ ok: true, status: 200, json: async () => ({ ok: true, saldo: 5 }) }); });
    const p1 = F.saldoAoVivo('A', 'saldoZ');
    await new Promise((ok) => setTimeout(ok, 5));
    elems.saldoZ.dataset.sku = 'B';   /* a tela trocou de produto enquanto o Bling respondia */
    soltar(); await p1;
    assert.strictEqual(elems.saldoZ.textContent, '…', 'não escreveu o saldo de A na tela de B');
    respostaFetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: false, erro: 'x' }) });
    await F.saldoAoVivo('C', 'saldoW');
    assert.strictEqual(elems.saldoW.textContent, '—', 'sem saldo: traço, nunca número velho'); }
  /* 03/12 — o saldo POR DEPÓSITO no card de lançar: a resposta de um produto não escreve no card de outro (o mesmo SKU da
     vizinha é OUTRO produto); sem o número, traço com o motivo; empresa sem o DEFEITO, a parte dele some */
  { for (const k of ['saldoGeral', 'saldoDefeito', 'linhaDefeito']) elems[k] = el();
    const fila = []; respostaFetch = (u) => new Promise((ok) => fila.push({ u: String(u), soltar: (j) => ok({ ok: true, status: 200, json: async () => j }) }));
    const pG = F.saldoDepositos({ sku: 'D1', empresa: 'good' }), pL = F.saldoDepositos({ sku: 'D1' });
    await new Promise((ok) => setTimeout(ok, 5));
    assert.deepStrictEqual(fila.map((x) => x.u.replace(/^\/[a-z-]+/, '')), ['/localizacao-saldo?sku=D1&empresa=good', '/localizacao-saldo?sku=D1']);
    fila[1].soltar({ ok: true, geral: { saldo: 5 }, defeito: { saldo: 0 } }); await pL;
    fila[0].soltar({ ok: true, geral: { saldo: 99 }, defeito: null }); await pG;
    assert.deepStrictEqual([elems.saldoGeral.textContent, elems.saldoDefeito.textContent, elems.linhaDefeito.hidden], ['5', '0', false], 'a resposta do D1 da GOOD não escreveu no card do D1 da Girassol (e zero é saldo)');
    respostaFetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, geral: { nome: 'GERAL', saldo: null, erro: 'sem o saldo deste produto no depósito' }, defeito: null }) });
    await F.saldoDepositos({ sku: 'D2' });
    assert.deepStrictEqual([elems.saldoGeral.textContent, elems.saldoGeral.title, elems.linhaDefeito.hidden], ['—', 'sem o saldo deste produto no depósito', true]);
    respostaFetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: false, erro: 'o Bling não respondeu em 20 s' }) });
    await F.saldoDepositos({ sku: 'D3' });
    assert.deepStrictEqual([elems.saldoGeral.textContent, elems.saldoGeral.title, elems.linhaDefeito.hidden], ['—', '⚠️ o Bling não respondeu em 20 s', true], 'o Bling fora: traço, e o motivo');
    respostaFetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, geral: null, defeito: { nome: 'DEFEITOS', saldo: 3 } }) });
    await F.saldoDepositos({ sku: 'D4' });
    assert.deepStrictEqual([elems.saldoGeral.textContent, elems.saldoGeral.title, elems.saldoDefeito.textContent, elems.linhaDefeito.hidden], ['—', 'esta empresa não tem o depósito GERAL no Bling', '3', false]); }
  /* um envio por vez (Codex #1020): mover 2 de 10 com dois cliques antes da resposta NÃO move 4 */
  { const partes = {}, subEl = Object.assign(el(), { querySelector: (s) => partes[s] || (partes[s] = el()) });
    elems.local = Object.assign(el(), { querySelector: () => subEl });
    const pedidos = []; let soltar = [], tudo = 0;
    respostaFetch = async (u, o) => {
      const caminho = String(u).replace(/\?.*/, '');
      /* 01/12: depois de cada lançamento/movimento a tela recarrega o inventário (o prédio de frente, a planta) */
      if (caminho.endsWith('/localizacao-tudo')) { tudo++; return { ok: true, status: 200, json: async () => ({ ok: true, produtos: [] }) }; }
      if (caminho.endsWith('/localizacao-ver')) return { ok: true, status: 200, json: async () => ({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 0, apto: 1 }, itens: [{ sku: 'X1', qtd: 10, fila: {} }] }) };
      /* 03/12: a posição aberta pede o saldo no Bling dos produtos dela (saldosDaPosicao) — não é envio */
      if (caminho.endsWith('/localizacao-saldos')) return { ok: true, status: 200, json: async () => ({ ok: true, saldos: {} }) };
      if (caminho.endsWith('/localizacao-presenca')) return { ok: true, status: 200, json: async () => ({ ok: true, outros: [] }) };   /* (04/12: o 👤 quem mais está na posição — não é envio) */
      if (caminho.endsWith('/localizacao-ocupacao')) return { ok: true, status: 200, json: async () => ({ ok: true, posicoes: null }) };   /* (22/12: a ocupação por medida, pro mapa — leitura, não envio) */
      /* 03/12: antes de lançar, a tela confere o Bling e onde mais o produto está (acimaDoBling) — leitura, não envio */
      if (/\/localizacao-(produto|saldo)$/.test(caminho)) return { ok: true, status: 200, json: async () => ({ ok: true, locais: [] }) };
      pedidos.push(caminho);
      await new Promise((ok) => soltar.push(ok));
      return { ok: true, status: 200, json: async () => ({ ok: true, de: { endereco: 'A-01-01-01', qtd: 8 }, para: { endereco: 'A-01-01-02', qtd: 2 }, item: {}, locais: [], bling: { ok: true, localizacao: 'A-01-01-01' } }) };
    };
    await F.abrirLocal('A-01-01-01');
    const tudoAntes = tudo;   /* (04/12: abrir a posição já pede o estoque contado de agora — conta daqui pra frente) */
    /* 01/12: o Mover de cada produto nasce FECHADO (um botão); o toque monta o formulário — o campo da quantidade é o .qm */
    assert.ok(elems.local.innerHTML.includes('<button class="bt-mover" data-acao="abrirm">➡️ Mover</button>') && elems.local.innerHTML.includes('<div class="forma mv" hidden></div>') && !/class="(para|qm)"/.test(elems.local.innerHTML), 'o Mover fechado');
    F.abrirMover(0);
    assert.ok(/<input class="para" /.test(partes['.mv'].innerHTML) && partes['.mv'].innerHTML.includes('<label class="quem qtd-mover"><span>Quantidade total a ser movida:</span><input class="qm" inputmode="numeric" autocomplete="off" placeholder="digite"></label>') && partes['.mv'].hidden === false && partes['.bt-mover'].hidden === true, 'aberto no toque; o Quantas vazio (05/12: o rótulo só "Quantidade total a ser movida:")');
    subEl.querySelector('.para').value = 'A-01-01-02'; subEl.querySelector('.qm').value = '2';
    /* 01/12 (9) — o Mover PERGUNTA antes (a caixa por cima da tela): pedir não manda nada; quem manda é o "Sim" */
    F.salvarMover(0);
    await new Promise((ok) => setTimeout(ok, 10));
    assert.deepStrictEqual([pedidos, elems.caixa.hidden, elems.caixa.className, elems.caixaTit.textContent, elems.caixaSim.textContent], [[], false, 'caixa atencao', '➡️ Mover este produto?', '➡️ Sim, mover 2'], 'o Mover pergunta antes de mandar');
    assert.ok(elems.caixaTxt.innerHTML.includes('<p>Vai tirar <b>2 un.</b> de <b>A-01-01-01</b> (ficam 8) e pôr em <b>A-01-01-02</b>.</p>') && !/SEM este produto/.test(elems.caixaTxt.innerHTML), elems.caixaTxt.innerHTML);
    /* "Sim" duas vezes seguidas (e pedir de novo no meio) é UM movimento */
    const m1 = F.fecharCaixa(true), nada = F.fecharCaixa(true);
    F.salvarMover(0); const m2 = F.fecharCaixa(true);
    await new Promise((ok) => setTimeout(ok, 10));
    assert.deepStrictEqual([pedidos, nada, elems.caixa.hidden], [['/girassol-backup-offline/localizacao-mover'], undefined, true], 'o 2º clique não mandou de novo');
    soltar.forEach((s) => s()); soltar = []; await Promise.all([m1, m2]);
    assert.strictEqual(tudo - tudoAntes, 1, 'moveu: o inventário da tela recarrega');
    /* depois da resposta, um novo mover vai */
    partes['.para'].value = 'A-01-01-02'; partes['.qm'].value = '1';
    F.salvarMover(0);
    /* cancelar não manda (e a caixa some) */
    assert.strictEqual(F.fecharCaixa(false), undefined); await new Promise((ok) => setTimeout(ok, 10));
    assert.deepStrictEqual([pedidos.length, elems.caixa.hidden, elems.caixaTxt.innerHTML], [1, true, ''], 'Cancelar: nada mandado');
    F.salvarMover(0); const m3 = F.fecharCaixa(true); await new Promise((ok) => setTimeout(ok, 10));
    assert.strictEqual(pedidos.length, 2, 'acabou o envio, libera');
    soltar.forEach((s) => s()); soltar = []; await m3;
    /* o lançar também */
    F.escolher({ sku: 'X1', ean: '7890000000001' }); elems.fMasterN.checked = true; elems.fQtd.value = '3';   /* (passo 3b: a resposta obrigatória) */
    const l1 = F.lancar(), l2 = F.lancar(); await new Promise((ok) => setTimeout(ok, 10));
    assert.deepStrictEqual(pedidos.slice(2).filter((p) => !p.endsWith('/localizacao-saldo')), ['/girassol-backup-offline/localizacao-definir'], 'Enter duas vezes, um lançamento');
    soltar.forEach((s) => s()); await Promise.all([l1, l2]); }
  /* 23/12 (6g4 — D22) — O ➡️ MOVER DA POSIÇÃO COM 📦 CAIXAS FECHADAS E SOLTAS: o quadro pergunta O QUE VAI (lib/checkout/painel/
     soltas-mover-galpao, a peça de produção); sem escolher, não pergunta nem manda; as caixas e as soltas vão com a `forma`; "tudo"
     vai com a quantidade da posição e SEM `forma`; a recusa do servidor de quem mudou (`tem`) recarrega a posição */
  { const partes = {}, subEl = Object.assign(el(), { querySelector: (s) => partes[s] || (partes[s] = el()) });
    elems.local = Object.assign(el(), { querySelector: () => subEl });
    const env = []; let item = { sku: 'X1', qtd: 32, master: true, por_caixa: 10, soltas: 2, fila: {} }, recusa = null, vistas = 0;
    respostaFetch = async (u, o) => {
      const caminho = String(u).replace(/\?.*/, '').replace(/^\/[a-z-]+/, ''), r = (x, st) => ({ ok: !st, status: st || 200, json: async () => x });
      if (caminho === '/localizacao-ver') { vistas++; return r({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [item] }); }
      if (caminho === '/localizacao-mover') { env.push(JSON.parse(o.body)); if (recusa) return r(recusa, 400); return r({ ok: true, de: { endereco: 'A-01-01-01', qtd: 1 }, para: { endereco: 'A-01-01-02', qtd: 1 }, locais: [], bling: { ok: true, mantida: true } }); }
      return r({ ok: true, produtos: [], itens: [], locais: [], saldos: {}, outros: [], posicoes: null });
    };
    const espera = () => new Promise((ok) => setTimeout(ok, 5));
    const mover = async (oque, qtd, sim) => { partes['.para'].value = 'A-01-01-02'; partes['.oque'].value = oque; partes['.qm'].value = qtd; env.length = 0; elems.caixaTxt.innerHTML = ''; F.salvarMover(0); await espera(); if (sim && !elems.caixa.hidden) { await F.fecharCaixa(true); await espera(); } else if (!elems.caixa.hidden) F.fecharCaixa(false); };
    await F.abrirLocal('A-01-01-01'); F.abrirMover(0);
    assert.ok(partes['.mv'].innerHTML.includes('<label class="quem oque-mover"><span>O que vai:</span><select class="oque"') && partes['.mv'].innerHTML.includes('<option value="caixas">📦 caixas (3 de 10)</option><option value="soltas">🧩 soltas (2)</option><option value="tudo">tudo (32)</option>') &&
      partes['.mv'].innerHTML.indexOf('class="oque"') < partes['.mv'].innerHTML.indexOf('class="qm"'), 'a posição mista: o "O que vai" antes da quantidade — ' + partes['.mv'].innerHTML.slice(0, 900));
    /* sem escolher: o aviso, nada perguntado nem mandado */
    await mover('', '10', true);
    assert.deepStrictEqual([env, elems.caixa.hidden, /escolha o que vai: 📦 caixas fechadas, 🧩 soltas ou tudo \(aqui são 3 caixas de 10 e 2 soltas\)/.test(partes['[data-mm]'].textContent)], [[], true, true], partes['[data-mm]'].textContent);
    /* o que não vale de cada um: avisa, não manda */
    for (const [o, q, re] of [['soltas', '3', /digite quantas soltas vai mover \(1 a 2\)/], ['caixas', '15', /caixa fechada vai inteira: digite as peças em caixas de 10 \(10 a 30, de 10 em 10\)/], ['caixas', '40', /caixa fechada vai inteira/], ['tudo', '10', /"tudo" são as 32 peças da posição/]]) {
      await mover(o, q, true);
      assert.deepStrictEqual([env, re.test(partes['[data-mm]'].textContent)], [[], true], o + ' ' + q + ': ' + partes['[data-mm]'].textContent);
    }
    /* as soltas: a pergunta diz o que vai, e o pedido leva a forma */
    partes['.para'].value = 'A-01-01-02'; partes['.oque'].value = 'soltas'; partes['.qm'].value = '2'; env.length = 0; F.salvarMover(0); await espera();
    assert.ok(elems.caixaTxt.innerHTML.includes('<p>Vai tirar <b>2 un.</b> (🧩 2 soltas) de <b>A-01-01-01</b> (ficam 30) e pôr em <b>A-01-01-02</b>.</p>') && elems.caixaSim.textContent === '➡️ Sim, mover 2', elems.caixaTxt.innerHTML);
    await F.fecharCaixa(true); await espera();
    assert.deepStrictEqual(env.map((b) => [b.de, b.para, b.sku, b.qtd, b.forma, typeof b.envio]), [['A-01-01-01', 'A-01-01-02', 'X1', 2, 'soltas', 'string']], 'as soltas: com a forma');
    assert.ok(/✅ 2 de X1 \(🧩 2 soltas\): A-01-01-01 → A-01-01-02/.test(elems.msgAdd.textContent), elems.msgAdd.textContent);
    const envSoltas = env[0].envio;
    /* as caixas: outra forma, outro envio (não é o mesmo movimento) */
    F.abrirMover(0); await mover('caixas', '20', true);
    assert.deepStrictEqual([env.map((b) => [b.qtd, b.forma]), env[0].envio !== envSoltas], [[[20, 'caixas']], true], 'as caixas: com a forma');
    F.abrirMover(0); partes['.para'].value = 'A-01-01-02'; partes['.oque'].value = 'caixas'; partes['.qm'].value = '10'; F.salvarMover(0); await espera();
    assert.ok(elems.caixaTxt.innerHTML.includes('<b>10 un.</b> (📦 1 caixa de 10) de <b>A-01-01-01</b>'), elems.caixaTxt.innerHTML); F.fecharCaixa(false);
    /* tudo: a quantidade é a da posição (mesmo com o campo vazio) e NÃO vai a forma */
    F.abrirMover(0); await mover('tudo', '', true);
    assert.deepStrictEqual(env.map((b) => [b.qtd, 'forma' in b]), [[32, false]], 'tudo: sem a forma');
    /* a tela atrasada: a posição NÃO era mista na tela e o servidor diz que é (`tem`) — a posição recarrega (o quadro reabre com a pergunta) */
    item = { sku: 'X1', qtd: 32, fila: {} }; await F.abrirLocal('A-01-01-01'); F.abrirMover(0);
    assert.ok(!partes['.mv'].innerHTML.includes('class="oque"'), 'a posição de sempre: sem o "O que vai"');
    recusa = { ok: false, erro: 'em A-01-01-01 este produto está em 3 📦 caixa(s) fechada(s) de 10 e 2 solta(s) — diga o que vai: caixas fechadas ou soltas (ou mova tudo)', tem: { caixas: 3, por_caixa: 10, soltas: 2 } };
    item = { sku: 'X1', qtd: 32, master: true, por_caixa: 10, soltas: 2, fila: {} };
    const v0 = vistas; partes['.para'].value = 'A-01-01-02'; partes['.qm'].value = '10'; env.length = 0; F.salvarMover(0); await espera(); await F.fecharCaixa(true); await espera(); await espera();
    assert.deepStrictEqual([env.map((b) => [b.qtd, 'forma' in b]), vistas - v0, /⚠️ X1: em A-01-01-01 este produto está em 3 📦 caixa\(s\)/.test(elems.msgAdd.textContent)], [[[10, false]], 1, true], 'a recusa com `tem`: a posição de novo, com o aviso — ' + elems.msgAdd.textContent);
    recusa = null; }
  /* 03/12 — ACIMA DO BLING, PERGUNTA ANTES (o dono: "testei aqui no sku dizia Bling 184. aí testei inserir 200 e deixou mesmo
     assim. Nesse caso, é legal aparecer uma mensagem pra confirmar, pedir um OK"): o Lançar e a ✏️ Contagem Total comparam o
     TOTAL do produto no WMS (esta posição + as outras, fora da área de defeito) com o Bling GERAL; passou, a caixa pergunta e
     o "sim" vai junto ({ acima: { bling, total } }); o "não" não manda nada. Igual ao Bling, abaixo, sem o saldo do Bling, ou
     na área de defeito ("Só defeitos q tanto faz … deixa eles lançarem livremente"): lança direto, como sempre */
  { const partes = {}, subEl = Object.assign(el(), { querySelector: (s) => partes[s] || (partes[s] = el()) });
    elems.local = Object.assign(el(), { querySelector: () => subEl });
    const env = []; let defeito = false, saldoG = { nome: 'GERAL', saldo: 184 };
    const locais = [{ endereco: 'B-01-01-01', qtd: 50 }, { endereco: 'J-13-01-01', qtd: 9, defeito: true }, { endereco: 'A-01-01-01', qtd: 3 }];
    respostaFetch = async (u, o) => {
      const caminho = String(u).replace(/\?.*/, '').replace(/^\/[a-z-]+/, ''), r = (x) => ({ ok: true, status: 200, json: async () => x });
      if (caminho === '/localizacao-ver') return r({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [{ sku: 'X1', qtd: 3, fila: {} }], defeito });
      if (caminho === '/localizacao-saldo') { env.push('saldo ' + String(u).split('?')[1]); return r({ ok: true, geral: saldoG, defeito: null }); }
      if (caminho === '/localizacao-produto') { env.push('produto ' + String(u).split('?')[1]); return r({ ok: true, locais }); }
      if (caminho === '/localizacao-definir') { env.push(JSON.parse(o.body)); return r({ ok: true, item: null, locais: [], bling: { ok: true, mantida: true } }); }
      return r({ ok: true, produtos: [], itens: [] });
    };
    const espera = () => new Promise((ok) => setTimeout(ok, 5));
    const lancarCom = async (p, v) => { F.escolher(p); await espera(); elems.fMasterN.checked = true; elems.fQtd.value = v; env.length = 0; await F.lancar(); await espera(); };
    await F.abrirLocal('A-01-01-01');
    /* 140 aqui + 50 no B-01 (o J-13 é área de defeito: fora) = 190, o Bling em 184: pergunta; o saldo já lido pelo card vale */
    await lancarCom({ sku: 'X1', nome: 'Lixa' }, '140');
    assert.deepStrictEqual([env, elems.caixa.hidden, elems.caixa.className, elems.caixaTit.textContent, elems.caixaSim.textContent], [['produto sku=X1'], false, 'caixa atencao', '⚠️ Mais do que tem no Bling', '✅ Sim, confirmo 140'], 'pergunta antes');
    assert.ok(elems.caixaTxt.innerHTML.includes('<p>O estoque do <b>Bling GERAL</b> é de <b>184 un.</b> Você está lançando <b>140</b> em <b>A-01-01-01</b> e o WMS já tem <b>50</b> em outras posições: fica com <b>190</b> — <b>6 a mais</b> que o Bling.</p><p><b>Você confirma a inclusão?</b></p>'), elems.caixaTxt.innerHTML);
    F.fecharCaixa(false); await espera();
    assert.deepStrictEqual([env.length, elems.caixa.hidden], [1, true], 'o "não": nada mandado');
    await lancarCom({ sku: 'X1', nome: 'Lixa' }, '140');
    await F.fecharCaixa(true); await espera();
    assert.deepStrictEqual(env.filter((x) => typeof x === 'object'), [{ codigo: 'A-01-01-01', sku: 'X1', qtd: 140, produto: { nome: 'Lixa' }, acima: { bling: 184, total: 190 }, master: false }], 'o "sim" vai junto do lançamento');
    assert.ok(/acima do Bling — confirmado/.test(elems.msgAdd.textContent), elems.msgAdd.textContent);
    /* igual ao Bling (134 + 50 = 184) e abaixo: direto, sem o "acima" */
    for (const v of ['134', '10']) {
      await lancarCom({ sku: 'X1', nome: 'Lixa' }, v);
      assert.deepStrictEqual([elems.caixa.hidden, env.filter((x) => typeof x === 'object')], [true, [{ codigo: 'A-01-01-01', sku: 'X1', qtd: Number(v), produto: { nome: 'Lixa' }, master: false }]], v);
    }
    /* sem o saldo do Bling: não dá pra saber — direto (nunca um número chutado) */
    saldoG = { nome: 'GERAL', saldo: null, erro: 'sem o saldo deste produto no depósito' };
    await lancarCom({ sku: 'X2', nome: 'Outro' }, '999');
    assert.deepStrictEqual([elems.caixa.hidden, env.filter((x) => typeof x === 'object').map((x) => [x.sku, x.qtd, 'acima' in x])], [true, [['X2', 999, false]]], 'sem o Bling: direto');
    /* a vizinha: o saldo e a contagem DELA */
    saldoG = { nome: 'GERAL', saldo: 10 };
    env.length = 0; F.escolher({ sku: 'X3', nome: 'Da GOOD', empresa: 'good', empresa_nome: 'GOOD' }); await espera(); elems.fMasterN.checked = true; elems.fQtd.value = '20'; await F.lancar(); await espera();
    assert.deepStrictEqual(env.filter((x) => typeof x === 'string'), ['saldo sku=X3&empresa=good', 'produto sku=X3&empresa=good'], 'no Bling e na contagem da dona (o saldo, o do card)');
    await F.fecharCaixa(true); await espera();
    assert.deepStrictEqual(env.filter((x) => typeof x === 'object').map((x) => [x.empresa, x.acima]), [['good', { bling: 10, total: 70 }]]);
    /* a ✏️ Contagem Total também pergunta */
    saldoG = { nome: 'GERAL', saldo: 184 };
    partes['.qc'] = Object.assign(el(), { value: '200' }); partes['.qmasterN'] = Object.assign(el(), { checked: true }); env.length = 0;
    await F.gravarContei(0); await espera();
    assert.deepStrictEqual([elems.caixa.hidden, elems.caixaSim.textContent, env.filter((x) => typeof x === 'object').length], [false, '✅ Sim, confirmo 200', 0], 'a Contagem Total pergunta');
    await F.fecharCaixa(true); await espera();
    assert.deepStrictEqual(env.filter((x) => typeof x === 'object'), [{ codigo: 'A-01-01-01', sku: 'X1', qtd: 200, acima: { bling: 184, total: 250 }, master: false }]);
    /* a tela mudou com a caixa aberta: o "sim" não manda — e diz que não foi */
    partes['.qc'].value = '300'; env.length = 0;
    await F.gravarContei(0); await espera();
    await F.abrirLocal('A-01-01-01'); await F.fecharCaixa(true); await espera();
    assert.deepStrictEqual([env.filter((x) => typeof x === 'object').length, /X1 NÃO foi lançado em A-01-01-01/.test(elems.msgIr.textContent)], [0, true], elems.msgIr.textContent);
    /* na área de defeito: nem pergunta, nem olha o Bling */
    defeito = true; await F.abrirLocal('A-01-01-01');
    await lancarCom({ sku: 'X1', nome: 'Lixa' }, '999');
    assert.deepStrictEqual([elems.caixa.hidden, env.filter((x) => typeof x === 'string').filter((x) => /^produto/.test(x)), env.filter((x) => typeof x === 'object').map((x) => [x.qtd, 'acima' in x])], [true, [], [[999, false]]], 'área de defeito: direto'); }
  /* 03/12 — O BIPADO FICA NO CAMPO e o erro de rede vira frase (o dono: "o ideal era aparecer o código ali no campinho da
     busca, o funcionário ter certeza de que o texto tá batendo com o que ele bipou. E se tiver algum erro, aparecer alguma
     mensagenzinha de erro ali também na tela" — ele tinha visto "failed to fetch"): o código lido fica no campo, selecionado
     (o próximo bipe entra no lugar); se o leitor escreveu DEPOIS do que estava (a seleção se perdeu), o que estava sai; sem
     resposta do servidor, a frase em português — e nunca "não achei" quando nem deu pra perguntar */
  { const ped = []; let rede = true, cai = null;   /* `cai`: só essa rota fica sem resposta (a rede que oscila no meio) */
    respostaFetch = async (u) => {
      if (!rede || (cai && cai.test(String(u)))) throw new TypeError('Failed to fetch');
      const url = String(u).replace(/^\/[a-z-]+/, ''), caminho = url.replace(/\?.*/, ''), r = (x) => ({ ok: true, status: 200, json: async () => x });
      if (caminho !== '/localizacao-tudo') ped.push(url);   /* (o estoque contado que cada busca também pede — 04/12 — não é o assunto daqui) */
      if (caminho === '/buscar-produto') return r({ ok: true, produto: /7890000000001/.test(url) ? { sku: 'X1', nome: 'Lixa', ean: '7890000000001' } : null });
      if (caminho === '/buscar-produto-nome') return r({ ok: true, itens: [] });
      if (caminho === '/localizacao-produto') return r({ ok: true, sku: 'X1', locais: [], total: 0, fila: {} });
      if (caminho === '/localizacao-ver') return r({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [] });
      return r({ ok: true, itens: [], produtos: [] });
    };
    const espera = () => new Promise((ok) => setTimeout(ok, 5));
    /* o campo de cima: o EAN bipado fica lá, selecionado (com o foco nele) */
    doc.activeElement = elems.fIr; elems.fIr.sel = false;
    elems.fIr.value = '7890000000001'; await F.ir(); await espera();
    assert.deepStrictEqual([elems.fIr.value, elems.fIr.dataset.lido, ped[0], elems.fIr.sel], ['7890000000001', '7890000000001', '/buscar-produto?vizinha=1&q=7890000000001', true], 'o EAN fica no campo, selecionado');
    assert.deepStrictEqual(SONS.slice(-1), [true], '(06/12) o produto que o Bling achou: o som do bipe lido');
    doc.activeElement = null;
    /* o leitor escreveu DEPOIS do que estava (a 1ª letra entrou com o cursor no fim, nada selecionado): lê só o novo (a
       posição abre), e o campo fica com ele */
    const letra = (c, de, ate) => { c.selectionStart = de; c.selectionEnd = ate; c.ouv.beforeinput({ inputType: 'insertText' }); };
    letra(elems.fIr, 13, 13); elems.fIr.value = '7890000000001L'; letra(elems.fIr, 14, 14);   /* (as letras seguintes não mudam a decisão) */
    ped.length = 0; elems.fIr.value = '7890000000001LOC-A-01-01-01'; await F.ir(); await espera();
    assert.deepStrictEqual([elems.fIr.value, ped.filter((x) => /localizacao-ver/.test(x))], ['LOC-A-01-01-01', ['/localizacao-ver?codigo=LOC-A-01-01-01']], 'nunca "789…LOC-…"');
    /* a seleção valeu (o bipe entrou NO LUGAR): o que está no campo é o que vale */
    letra(elems.fIr, 0, 14);
    ped.length = 0; elems.fIr.value = 'LOC-A-01'; await F.ir(); await espera();
    assert.strictEqual(elems.fIr.value, 'LOC-A-01');
    /* (Codex #1101) trocou o selecionado por um texto que COMEÇA igual — a rua "A" pelo prédio "A-02", o "LIXA" pelo "LIXA-80":
       é texto novo, inteiro (não "-02" nem "-80") */
    elems.fIr.value = 'LIXA'; await F.ir(); await espera();
    letra(elems.fIr, 0, 4);
    ped.length = 0; elems.fIr.value = 'LIXA-80'; await F.ir(); await espera();
    assert.deepStrictEqual([elems.fIr.value, ped[0]], ['LIXA-80', '/buscar-produto?vizinha=1&q=LIXA-80'], 'trocou: o texto inteiro');
    /* a pessoa pôs o cursor no MEIO e escreveu: é dela, inteiro */
    letra(elems.fIr, 4, 4);
    ped.length = 0; elems.fIr.value = 'LIXA-80X'; await F.ir(); await espera();
    assert.strictEqual(ped[0], '/buscar-produto?vizinha=1&q=LIXA-80X', 'escreveu no meio: o texto inteiro');
    /* a câmera troca o valor inteiro, sem letra nenhuma: o texto inteiro */
    ped.length = 0; elems.fIr.value = 'LIXA-80X-2'; await F.ir(); await espera();
    assert.strictEqual(ped[0], '/buscar-produto?vizinha=1&q=LIXA-80X-2', 'a câmera: o texto inteiro');
    /* apagar não decide: a 1ª LETRA que entra decide (apagou do fim e escreveu → não é mais o guardado: texto inteiro) */
    elems.fIr.ouv.beforeinput({ inputType: 'deleteContentBackward' });
    assert.strictEqual(elems.fIr.dataset.emendou, '', 'apagar não decide');
    /* nem o Enter que manda a busca (no navegador ele chega DEPOIS do bipe guardado, com o texto selecionado) */
    elems.fIr.selectionStart = 0; elems.fIr.selectionEnd = elems.fIr.value.length; elems.fIr.ouv.beforeinput({ inputType: 'insertLineBreak' });
    assert.strictEqual(elems.fIr.dataset.emendou, '', 'o Enter não decide');
    /* 04/12 — o código que o Bling NÃO achou: o card é só o código (o que está contado com ele), sem o selo da dona — o dono,
       com o print de um EAN de produto novo: "Pq mostra q nao achou, mas embaixo mostra o produto?!". O achado leva o selo
       (com o galpão dividido, a casa posta) */
    janela.InventarioGalpao.casa({ id: 'girassol', nome: 'GIRASSOL' });
    elems.fIr.value = '7890000000001'; await F.ir(); await espera();
    const achado = elems.produto.innerHTML;
    elems.fIr.value = '7908840144843'; await F.ir(); await espera();
    const soCodigo = elems.produto.innerHTML, aviso = elems.msgIr.textContent;
    assert.deepStrictEqual(SONS.slice(-2), [true, false], '(06/12) o achado, o lido; o código que o Bling não achou, o com erro');
    /* (04/12 — o dono: "esse logo tag da girassol deixa abaixo da imagem, pois tem espaço sobrando, o da Good tb": o selo vai
       EMBAIXO DA FOTO, não mais na linha do SKU — no card da busca e nos da posição) */
    const SELO_FOTO = /<div class="col-foto"><div class="foto vazia"><\/div><span class="selo-emp" data-emp="girassol" title="produto da GIRASSOL">GIRASSOL<\/span><\/div><div class="info">/;
    /* os produtos da posição também: a foto com o selo embaixo, a linha do SKU sem ele, e o botão "✏️ Total" */
    const _rf = respostaFetch;
    respostaFetch = async (u, o) => (/\/localizacao-ver\?/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [{ sku: 'X1', nome: 'Lixa', qtd: 3, fila: {} }] }) } : _rf(u, o));
    await F.abrirLocal('A-01-01-01'); await espera();
    const posicao = elems.local.innerHTML;
    respostaFetch = _rf;
    janela.InventarioGalpao.casa(null);
    assert.deepStrictEqual([SELO_FOTO.test(achado), /<div class="ids">SKU X1 · <span class="ean-cod">EAN 7890000000001<\/span><\/div>/.test(achado), /selo-emp|col-foto/.test(soCodigo), /<div class="ids">SKU 7908840144843<\/div>/.test(soCodigo), aviso],
      [true, true, false, true, '⚠️ não achei "7908840144843" no Bling — mostrando o que está contado com esse SKU'], 'o achado com o selo embaixo da foto; o não achado, só o código: ' + soCodigo.slice(0, 300));
    assert.deepStrictEqual([/<div class="item com-formas" data-i="0"><div class="col-foto"><div class="foto vazia"><\/div><span class="selo-emp" data-emp="girassol" title="produto da GIRASSOL">GIRASSOL<\/span><\/div><div class="info">/.test(posicao),
      (posicao.match(/selo-emp/g) || []).length, /<div class="ids">SKU X1&nbsp;·/.test(posicao), posicao.includes('<button class="bt-contar" data-acao="abrirc" title="Contagem Total" aria-label="Contagem Total">✏️ Total</button>')],
      [true, 1, true, true], 'o produto da posição: o selo embaixo da foto (um só), a linha do SKU sem ele, o "✏️ Total": ' + posicao.slice(0, 400));
    /* o estilo (04/12): a coluna da foto com o selo; na grade da tela larga ela é a coluna 1 e o selo passa um pouco pros lados
       (a coluna é de 56 px); no celular, a ✏️ Contagem Total com o 📷 sem espremer o rótulo e o campo (o print do dono: "ESTOQUE /
       TOTAL / NESTA / POSIÇÃO" uma palavra por linha) — o rótulo e o campo com a linha menos o 📷, o Salvar e o Fechar embaixo */
    { const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
      assert.ok(css.includes('  .col-foto{flex:none;display:flex;flex-direction:column;align-items:center;gap:6px}\n  .col-foto>.selo-emp{max-width:100%;overflow:hidden;text-overflow:ellipsis}\n'), 'a coluna da foto');
      const d = css.indexOf('  @media (min-width:901px){'), dFim = css.indexOf('\n  }\n', d);
      const k = css.indexOf('    .item.com-formas .col-foto{grid-column:1;grid-row:1/4;align-self:start}\n    .item.com-formas .col-foto>.selo-emp{max-width:calc(100% + 14px);letter-spacing:0}\n', d);
      assert.ok(d > 0 && k > d && k < dFim, 'na grade da tela larga');
      const c = css.lastIndexOf('  @media (max-width:600px){'), cFim = css.indexOf('\n  }\n', c);
      const kc = css.indexOf('    .forma.ct label.quem{flex:1 1 calc(100% - 62px)}\n    .forma.ct>button[data-acao]{flex:1 1 0}\n', c);
      assert.ok(c > 0 && kc > c && kc < cFim && css.indexOf('.forma label{flex:1}') < kc, 'no celular, depois do ".forma label{flex:1}" de antes'); }
    /* sem resposta do servidor: a frase em português, e não "não achei"; o produto da busca anterior SAI de baixo do aviso */
    elems.fIr.value = '7890000000001'; await F.ir(); await espera();
    assert.strictEqual(elems.produto.hidden, false, '(o achado está na tela)');
    rede = false; elems.fIr.value = '7890000000001'; await F.ir(); await espera();
    assert.strictEqual(elems.produto.hidden, true, 'o resultado velho não fica embaixo do aviso');
    assert.deepStrictEqual([elems.msgIr.textContent, elems.msgIr.className, elems.fIr.value], ['⚠️ sem resposta do servidor — confira a internet do celular e tente de novo', 'msg erro', '7890000000001'], elems.msgIr.textContent);
    assert.deepStrictEqual(SONS.slice(-1), [false], '(06/12) sem resposta: o com erro');
    /* a rede oscilou SÓ na busca do produto (o resto respondeu): não é "não achei no Bling" — é sem resposta */
    rede = true; cai = /buscar-produto/; elems.fIr.value = 'ABC-9'; await F.ir(); await espera();
    assert.strictEqual(elems.msgIr.textContent, '⚠️ sem resposta do servidor — confira a internet do celular e tente de novo', 'oscilou na busca');
    cai = null;
    /* o campo da posição aberta: igual (um campo que guarda os ouvintes — os do semTeclado) */
    elems.fAdd = Object.assign(el(), { ouv: {}, attrs: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });
    rede = false; assert.strictEqual(await F.abrirLocal('A-01-01-01'), false, '(06/12) a posição sem resposta: false (o bipe com erro)'); await espera();
    rede = true; assert.strictEqual(await F.abrirLocal('A-01-01-01'), true, '(06/12) a posição que abriu: true (o bipe valeu)'); await espera();
    SONS.length = 0; ped.length = 0; elems.fAdd.value = '7890000000001'; elems.fAdd.dataset.lido = ''; await F.buscarProduto(); await espera();
    assert.deepStrictEqual([elems.fAdd.value, ped, SONS], ['7890000000001', ['/buscar-produto?vizinha=1&q=7890000000001', '/localizacao-saldo?sku=X1'], [true]], 'o produto achado: o EAN fica no campo (e o som do bipe lido)');
    /* o leitor escreveu DEPOIS do que estava no campo da posição: busca só o novo */
    letra(elems.fAdd, 13, 13);
    ped.length = 0; elems.fAdd.value = '78900000000017890000000003'; await F.buscarProduto(); await espera();
    assert.deepStrictEqual([elems.fAdd.value, ped[0]], ['7890000000003', '/buscar-produto?vizinha=1&q=7890000000003'], 'nunca dois EAN grudados');
    rede = false; SONS.length = 0; elems.fAdd.value = '7890000000002'; await F.buscarProduto(); await espera();
    assert.deepStrictEqual([elems.msgAdd.textContent, elems.fAdd.value, SONS.slice(-1)], ['⚠️ sem resposta do servidor — confira a internet do celular e tente de novo', '7890000000002', [false]], 'sem rede não é "nada encontrado" (o som: o com erro)');
    assert.strictEqual(SONS.length, 1, '(um som só)');
    rede = true; cai = /buscar-produto\?/; elems.fAdd.value = 'ABC-9'; await F.buscarProduto(); await espera();
    assert.strictEqual(elems.msgAdd.textContent, '⚠️ sem resposta do servidor — confira a internet do celular e tente de novo', 'oscilou só na busca: não é "nada encontrado"');
    cai = null;
    rede = true; ped.length = 0; SONS.length = 0; elems.fAdd.value = '7890000000002'; await F.buscarProduto(); await espera();
    assert.strictEqual(elems.msgAdd.textContent, '⚠️ nada encontrado p/ "7890000000002"', 'com rede, o não achado é dito como sempre');
    assert.deepStrictEqual(SONS, [false], '(06/12) o não achado: o com erro');
    /* 10/12 (WMS v139) — O PRODUTO PAI (o dono: "Já avisa antes ESTE É PRODUTO PAI, NÃO PODE TER LANÇAMENTO … De repente se digitar o
       produto pai, dar as opções da grade pro funcionário escolher"): bipou/digitou o pai → o aviso e os filhos pra tocar, nada
       escolhido (o Lançar não manda nada), o som do com erro; tocou no filho → o lançamento de sempre. No 🔎 Onde está, o aviso com
       os SKUs dos filhos e sem a 🏷️ etiqueta do pai */
    { const _rf = respostaFetch;
      const PAI = { sku: 'JZDW-5', nome: 'Luminária', pai: true, grade_total: 1, grade: [{ sku: 'JZDW-5A', nome: 'Luminária Cor: Âmbar', ean: '7898680300908', ean_bling: '7898680300908', caixa: [] }] };
      respostaFetch = async (u, o) => (/\/buscar-produto\?vizinha=1&q=JZDW-5$/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, produto: PAI }) } : _rf(u, o));
      SONS.length = 0; ped.length = 0; elems.fAdd.value = 'JZDW-5'; await F.buscarProduto(); await espera();
      assert.deepStrictEqual([elems.msgAdd.textContent, elems.msgAdd.className, (elems.escolha.resultados || []).map((x) => x.sku), SONS],
        ['⛔ JZDW-5 É PRODUTO PAI — NÃO PODE TER LANÇAMENTO nem etiqueta. Toque na variação:', 'msg erro', ['JZDW-5A'], [false]], 'o pai: o aviso, os filhos pra tocar e o som do com erro');
      assert.ok(!/data-acao="lancar"/.test(elems.escolha.innerHTML) && /data-acao="escolher" data-r="0"/.test(elems.escolha.innerHTML) && /data-sku="JZDW-5A"/.test(elems.escolha.innerHTML) && !/data-sku="JZDW-5"/.test(elems.escolha.innerHTML),
        'os filhos pra tocar (cada um com a etiqueta dele), sem o Lançar e sem a etiqueta do pai: ' + elems.escolha.innerHTML);
      elems.fQtd = Object.assign(el(), { value: '3' }); await F.lancar(); await espera();
      assert.ok(!ped.some((u) => /localizacao-definir/.test(u)), 'o pai não é lançado: ' + ped.join(' '));
      F.escolherDaLista(0); await espera();
      assert.ok(/data-acao="lancar"/.test(elems.escolha.innerHTML) && /SKU JZDW-5A/.test(elems.escolha.innerHTML) && elems.msgAdd.textContent === '', 'tocou no filho: o lançamento de sempre');
      /* Codex #1213 — o pai de SKU numérico (ou achado pelo EAN): o filho tocado abre o lançamento — o código lido era o do PAI, não
         se confere com o EAN do filho (antes: a tela de "código diferente do Bling" e o lançamento nunca abria) */
      { const NUM = { sku: '12345678', nome: 'Pai numérico', pai: true, grade_total: 1, grade: [{ sku: '12345678-A', nome: 'Filho A', ean: '7891234567895', ean_bling: '7891234567895', caixa: [] }] };
        respostaFetch = async (u, o) => (/\/buscar-produto\?vizinha=1(&fresco=1)?&q=12345678(&|$)/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, produto: NUM }) } : _rf(u, o));
        elems.fAdd.value = '12345678'; await F.buscarProduto(); await espera();
        assert.deepStrictEqual((elems.escolha.resultados || []).map((x) => [x.sku, x.grade_de]), [['12345678-A', '12345678']], 'a grade do pai numérico');
        ped.length = 0; F.escolherDaLista(0); await espera();
        assert.ok(/data-acao="lancar"/.test(elems.escolha.innerHTML) && /SKU 12345678-A/.test(elems.escolha.innerHTML) && elems.msgAdd.textContent === '' && !ped.some((u) => /buscar-produto/.test(u)),
          'o filho do pai numérico abre o lançamento, sem conferir com o código do pai: ' + elems.msgAdd.textContent + ' ' + ped.join(' '));
        respostaFetch = async (u, o) => (/\/buscar-produto\?vizinha=1&q=JZDW-5$/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, produto: PAI }) } : _rf(u, o));
        elems.fAdd.value = 'JZDW-5'; }
      /* o pai sem filho legível: o aviso manda digitar o SKU da variação, sem lista */
      PAI.grade = []; await F.buscarProduto(); await espera();
      assert.deepStrictEqual([elems.msgAdd.textContent, elems.escolha.innerHTML, elems.escolha.resultados], ['⛔ JZDW-5 É PRODUTO PAI — NÃO PODE TER LANÇAMENTO nem etiqueta. Digite o SKU da variação.', '', []]);
      /* 🔎 Onde está */
      PAI.grade = [{ sku: 'JZDW-5A', nome: 'Âmbar' }, { sku: 'JZDW-5B', nome: 'Preta' }];
      elems.fIr.value = 'JZDW-5'; await F.ir(); await espera();
      assert.deepStrictEqual([elems.msgIr.textContent, elems.msgIr.className], ['⛔ JZDW-5 É PRODUTO PAI (grade) — o estoque e a etiqueta são das variações: JZDW-5A, JZDW-5B', 'msg erro'], 'Onde está: o aviso com os filhos');
      assert.ok(!/data-acao="etiqueta"/.test(elems.produto.innerHTML), 'Onde está: sem a etiqueta do pai');
      /* 10/12 (WMS v141) — O KIT, do mesmo jeito (o dono: "Mas nunca 1 kit no WMS"): bipou/digitou o kit → o aviso com quantos de
         cada produto vão nele e os produtos pra tocar; o Lançar não manda nada; tocou no produto → o lançamento de sempre. No 🔎 Onde
         está, o aviso com os produtos e sem a 🏷️ do kit */
      const KIT = { sku: 'KIT-100', nome: 'Kit 100 lixas', ean_bling: '7890000000101', kit: true, grade_total: 2, grade: [{ sku: '10-G40', nome: '10 lixas grão 40', ean: '7890000000118', ean_bling: '7890000000118', caixa: [], qtd_no_kit: 10 },
        { sku: 'LAMP', nome: 'Lâmpada', ean: '7890000000125', ean_bling: '7890000000125', caixa: [], qtd_no_kit: 1 }] };
      respostaFetch = async (u, o) => (/\/buscar-produto\?vizinha=1&q=KIT-100$/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, produto: KIT }) } : _rf(u, o));
      assert.strictEqual(await F.abrirLocal('A-01-01-01'), true, '(a posição aberta de novo: o 🔎 Onde está fechou a de antes)'); await espera();
      SONS.length = 0; ped.length = 0; elems.fAdd.value = 'KIT-100'; await F.buscarProduto(); await espera();
      assert.deepStrictEqual([elems.msgAdd.textContent, elems.msgAdd.className, (elems.escolha.resultados || []).map((x) => [x.sku, x.grade_de]), SONS],
        ['⛔ KIT-100 É KIT — NÃO PODE TER LANÇAMENTO nem etiqueta. No kit: 10× 10-G40, 1× LAMP. Toque no produto:', 'msg erro', [['10-G40', 'KIT-100'], ['LAMP', 'KIT-100']], [false]], 'o kit: o aviso, os produtos pra tocar e o som do com erro');
      assert.ok(!/data-acao="lancar"/.test(elems.escolha.innerHTML) && /data-sku="10-G40"/.test(elems.escolha.innerHTML) && !/data-sku="KIT-100"/.test(elems.escolha.innerHTML), 'os produtos pra tocar, sem o Lançar e sem a etiqueta do kit');
      assert.ok(/^<div class="caixa-prod">.*SKU KIT-100 · <span class="ean-cod">EAN 7890000000101<\/span>/.test(elems.escolha.innerHTML), 'o kit em cima, com a foto, o SKU e o EAN (o dono: "mostra do q é composto o kit, e seu SKU e EAN, imagem")');
      elems.fQtd = Object.assign(el(), { value: '1' }); await F.lancar(); await espera();
      assert.ok(!ped.some((u) => /localizacao-definir/.test(u)), 'o kit não é lançado: ' + ped.join(' '));
      F.escolherDaLista(0); await espera();
      assert.ok(/data-acao="lancar"/.test(elems.escolha.innerHTML) && /SKU 10-G40/.test(elems.escolha.innerHTML) && elems.msgAdd.textContent === '', 'tocou no produto do kit: o lançamento de sempre');
      /* o Lançar do produto do kit pede o OK: "o item a ser cadastrado é o X, SKU tal, EAN tal. e nao o KIT" — o Cancelar não manda nada */
      elems.fMasterN.checked = true; elems.fQtd.value = '5'; ped.length = 0; await F.lancar(); await espera();
      assert.deepStrictEqual([elems.caixa.hidden, elems.caixaTit.textContent, ped.some((u) => /localizacao-definir/.test(u))], [false, '📦 Confere o produto', false], 'o OK antes de lançar');
      assert.ok(elems.caixaTxt.innerHTML.includes('SKU 10-G40 · <span class="ean-cod">EAN 7890000000118</span>') &&
        elems.caixaTxt.innerHTML.includes('<p>O item a ser cadastrado é <b>10 lixas grão 40</b> — SKU <b>10-G40</b>, EAN <b>7890000000118</b>. <b>Não o kit KIT-100.</b></p>'), elems.caixaTxt.innerHTML);
      F.fecharCaixa(false); await espera();
      assert.ok(!ped.some((u) => /localizacao-definir/.test(u)), 'Cancelar: nada lançado');
      await F.lancar(); await espera(); await F.fecharCaixa(true); await espera();
      assert.ok(ped.some((u) => /localizacao-definir/.test(u)), 'OK: lança o produto do kit');
      elems.fIr.value = 'KIT-100'; await F.ir(); await espera();
      assert.deepStrictEqual([elems.msgIr.textContent, elems.msgIr.className], ['⛔ KIT-100 É KIT — o estoque e a etiqueta são dos produtos dele: 10× 10-G40, 1× LAMP', 'msg erro'], 'Onde está: o aviso do kit');
      assert.ok(!/data-acao="etiqueta"/.test(elems.produto.innerHTML), 'Onde está: sem a etiqueta do kit');
      /* 28/12 — O KIT DE UM PRODUTO SÓ CONTA EM PACOTES (o dono: "libera de poder bipar kit"; "tem caixas com 500 peças, Bipar 1 por 1 vai matar de
         demorado"; "pra depois enviar pro BLING, precisa ser o produto origem pai, não pode ser o kit"): grava as PEÇAS do produto dele */
      { const UM = { sku: '500-PA', nome: '500 Panos', ean: '7890000000500', ean_bling: '7890000000500', kit: true, grade_total: 1, grade: [{ sku: '1x-PA', nome: '1 Pano', ean: '7890000000001', ean_bling: '7890000000001', caixa: [], qtd_no_kit: 500 }] };
        const corpos = []; let kit = UM; respostaFetch = async (u, o) => { if (/\/localizacao-definir/.test(String(u))) corpos.push(JSON.parse(o.body)); return /\/buscar-produto\?vizinha=1&(fresco=1&)?q=(7890000000500|500-PA)$/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, produto: kit }) } : _rf(u, o); };
        const bipa = async () => { await F.abrirLocal('A-01-01-01'); await espera(); elems.fQtd = Object.assign(el(), { value: '', ouv: {}, addEventListener(tp, f) { this.ouv[tp] = f; } }); SONS.length = 0; elems.fAdd.value = '7890000000500'; await F.buscarProduto(); await espera(); };
        await bipa();
        assert.deepStrictEqual([elems.msgAdd.className, elems.msgAdd.textContent, SONS], ['msg ok', '📦 KIT bipado: 500-PA = 500× 1x-PA. Conte os KITS: o sistema grava as peças do 1x-PA.', [true]], 'o kit bipado abre no produto dele');
        assert.ok(/data-acao="lancar"/.test(elems.escolha.innerHTML) && elems.escolha.innerHTML.includes('Quantos <b>KITS</b> nesta posição') && /SKU 1x-PA/.test(elems.escolha.innerHTML) && /data-acao="kit-pecas"/.test(elems.escolha.innerHTML), elems.escolha.innerHTML);
        /* 31/12 — o KIT na cara (o dono: "vc vai confundir o estoquista … Tem q ser mais similar ao checkout offline qdo tem kit"): a faixa do kit EM CIMA do produto dele, com o nome, o SKU
           e o EAN do kit; e a conta do que está no campo, na hora — digitando ou bipando */
        assert.ok(elems.escolha.innerHTML.startsWith('<div class="kit-bipado"><div class="kb-kit">') && elems.escolha.innerHTML.includes('<span class="ktag">KIT</span>500 Panos<div class="ids">SKU 500-PA · <span class="ean-cod">EAN 7890000000500</span></div>') && elems.escolha.innerHTML.includes('1 kit = <b>500 × 1x-PA</b>') && elems.escolha.innerHTML.indexOf('kit-bipado') < elems.escolha.innerHTML.indexOf('lancar-prod') && elems.escolha.innerHTML.includes('<div id="contaKit" class="conta-kit"></div><div id="msgQtd"'), elems.escolha.innerHTML.slice(0, 900));
        assert.strictEqual(elems.contaKit.textContent, 'Cada kit vale 500 do 1x-PA.', 'campo vazio: a tela já diz quanto vale cada kit');
        elems.fQtd.value = '3'; elems.fQtd.ouv.input(); assert.strictEqual(elems.contaKit.textContent, '3 kits × 500 = 1500 peças do 1x-PA', 'digitou: a conta aparece'); elems.fQtd.value = ''; elems.fQtd.ouv.input(); assert.strictEqual(elems.contaKit.textContent, 'Cada kit vale 500 do 1x-PA.');
        /* cada bipe do pacote soma 1; o código da peça solta não conta como pacote */
        const q = elems.fQtd, enter = async () => { q.ouv.keydown({ key: 'Enter', preventDefault() {} }); await espera(); };
        q.value = '7890000000500'; await enter(); assert.strictEqual(elems.contaKit.textContent, '1 kit × 500 = 500 peças do 1x-PA', 'bipou o kit: a conta acompanha'); q.value += '7890000000500'; await enter(); assert.deepStrictEqual([q.value, elems.contaKit.textContent], ['2', '2 kits × 500 = 1000 peças do 1x-PA'], 'dois bipes do pacote');
        q.value = '7890000000001'; await enter(); assert.deepStrictEqual([q.value, /não é deste produto/.test(elems.msgQtd.textContent)], ['', true], 'a peça solta não vira pacote');
        elems.fMasterN.checked = true; q.value = '2'; await F.lancar(); await espera();
        assert.ok(!corpos.length && elems.caixaTxt.innerHTML.includes('<p><b>2 kits × 500 = 1000 peças</b></p>') && elems.caixaTxt.innerHTML.includes('Não o kit 500-PA.'), 'a conta à vista antes de gravar: ' + elems.caixaTxt.innerHTML);
        await F.fecharCaixa(true); await espera();
        assert.deepStrictEqual(corpos.map((c) => [c.sku, c.qtd, c.produto.ean_bling]), [['1x-PA', 1000, '7890000000001']], 'grava as peças do produto, nunca o kit');
        /* o número absurdo de pacotes não vai */
        await bipa(); elems.fMasterN.checked = true; elems.fQtd.value = '2001'; corpos.length = 0; await F.lancar(); await espera(); assert.deepStrictEqual([corpos.length, elems.msgQtd.textContent], [0, '⚠️ 2001 kits dão 1000500 peças: confira o número']);
        /* 🔎 Onde está: mostra o produto dele, com a etiqueta do produto */
        elems.fIr.value = '500-PA'; await F.ir(); await espera();
        assert.deepStrictEqual([elems.msgIr.textContent, /data-sku="1x-PA"/.test(elems.produto.innerHTML), /data-sku="500-PA"/.test(elems.produto.innerHTML)], ['📦 500-PA é KIT de 500× 1x-PA: o estoque fica no 1x-PA (abaixo), em peças.', true, false]);
        assert.ok(elems.produto.innerHTML.startsWith('<div class="kit-bipado">') && elems.produto.innerHTML.includes('<span class="ktag">KIT</span>500 Panos<div class="ids">SKU 500-PA · <span class="ean-cod">EAN 7890000000500</span>') && elems.produto.innerHTML.indexOf('kit-bipado') < elems.produto.innerHTML.indexOf('class="item"'), '🔎 Onde está: a faixa do KIT em cima do produto dele: ' + elems.produto.innerHTML.slice(0, 500));
        /* o produto comum não ganha faixa nem a linha da conta — nem o kit que a pessoa mandou contar "Em peças" */
        await bipa(); elems.escolha.resultados = null; F.escolher(Object.assign({}, UM.grade[0])); assert.ok(!/kit-bipado|contaKit|KITS/.test(elems.escolha.innerHTML) && elems.escolha.innerHTML.includes('Qtd. nesta posição'), 'o produto comum fica como era');
        /* sem o Bling dizer quantas vão nele: não multiplica, segue no toque */
        kit = Object.assign({}, UM, { grade: [Object.assign({}, UM.grade[0], { qtd_no_kit: 1, qtd_no_kit_nao_dita: true })] }); await bipa();
        assert.deepStrictEqual([elems.msgAdd.className, /data-acao="lancar"/.test(elems.escolha.innerHTML)], ['msg erro', false], 'a quantidade que o Bling não disse não vira conta'); }
      respostaFetch = _rf; }
    /* (v125, Codex #1193) A BUSCA PELO NOME COM O PAR DA OUTRA EMPRESA: o par (`contraparte` — o mesmo SKU lá, com outro nome) não
       tira o lugar de quem casou. 25 "Parafuso" daqui e o par de cada um na GOOD ("Arruela", que vem antes na ordem): a tela mostra
       os 20 primeiros que casaram e o par de cada um — antes, os 20 primeiros da lista eram só as Arruelas */
    { const _rf = respostaFetch, nn = (i) => String(i).padStart(2, '0');
      const casou = Array.from({ length: 25 }, (_, i) => ({ sku: 'P-' + nn(i + 1), nome: 'Parafuso ' + nn(i + 1) }));
      const par = casou.map((x) => ({ sku: x.sku, nome: 'Arruela ' + x.sku.slice(2), empresa: 'good', empresa_nome: 'GOOD', contraparte: true }));
      respostaFetch = async (u, o) => (/\/buscar-produto-nome\?/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, itens: par.concat(casou) }) } : _rf(u, o));
      elems.fAdd.value = 'parafuso'; await F.buscarProduto(); await espera();
      const vis = elems.escolha.resultados || [];
      assert.deepStrictEqual([vis.filter((x) => !x.contraparte).map((x) => x.sku), vis.filter((x) => x.contraparte).map((x) => x.sku), elems.nAdd.textContent],
        [casou.slice(0, 20).map((x) => x.sku), casou.slice(0, 20).map((x) => x.sku), '50 resultados'], 'os 20 que casaram e o par de cada um');
      assert.deepStrictEqual(vis.slice(0, 4).map((x) => x.nome), ['Parafuso 01', 'Arruela 01', 'Parafuso 02', 'Arruela 02'], 'quem casou primeiro, o par logo embaixo');
      respostaFetch = _rf; }
    /* (06/12) a posição bipada no campo do produto abre — o som dela; a que não está cadastrada, o com erro */
    { const _rf = respostaFetch;
      respostaFetch = async (u, o) => (/\/localizacao-ver\?/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ ok: true, endereco: null, codigo: 'A-09-09-09' }) } : _rf(u, o));
      SONS.length = 0; elems.fAdd.value = 'LOC-A-09-09-09'; await F.buscarProduto(); await espera();
      assert.deepStrictEqual([SONS, elems.msgIr.className], [[false], 'msg erro'], 'não cadastrada');
      respostaFetch = _rf;
      SONS.length = 0; elems.fAdd.value = 'LOC-A-01-01-01'; await F.buscarProduto(); await espera();
      assert.deepStrictEqual(SONS, [true], 'abriu'); }
    /* voltou pro campo com o último bipado nele: seleciona tudo (o próximo bipe entra no lugar) */
    elems.fIr.value = 'LOC-A-01'; elems.fIr.dataset.lido = 'LOC-A-01'; elems.fIr.sel = false; doc.activeElement = elems.fIr;
    elems.fIr.ouv.focus(); await espera();
    assert.strictEqual(elems.fIr.sel, true, 'selecionado ao voltar');
    elems.fIr.value = 'LOC-A-01X'; elems.fIr.sel = false; elems.fIr.ouv.focus(); await espera();
    assert.strictEqual(elems.fIr.sel, false, 'editado pela pessoa: não seleciona por cima');
    doc.activeElement = null;
    /* o código INTEIRO à vista: a letra diminui até caber (até 11px); tocar pra digitar volta ao normal */
    { const antes = global.getComputedStyle;
      global.getComputedStyle = () => ({ fontSize: '16px' });
      const campo = (txt, larg) => ({ value: txt, style: {}, clientWidth: larg, get scrollWidth() { return Math.ceil(this.value.length * (parseFloat(this.style.fontSize) || 16) * 0.6); } });
      const a = campo('7898693940160', 110); F.caberNoCampo(a);
      const b = campo('LOC-D-03-04-02', 300); F.caberNoCampo(b);
      const c = campo('LOC-D-03-04-02-XXXXXXXXXXXXXXXX', 60); F.caberNoCampo(c);
      const z = campo('7898693940160', 0); F.caberNoCampo(z);
      assert.deepStrictEqual([a.style.fontSize, a.scrollWidth <= a.clientWidth, b.style.fontSize, c.style.fontSize, z.style.fontSize], ['14px', true, '', '11px', ''], 'cabe: 14px; já cabia: nada; nem pequeno: para em 11; campo escondido: nada');
      /* e o bipe no campo de cima passa por ela */
      elems.fIr.clientWidth = 110; Object.defineProperty(elems.fIr, 'scrollWidth', { configurable: true, get() { return Math.ceil(this.value.length * (parseFloat(this.style.fontSize) || 16) * 0.6); } });
      elems.fIr.style.fontSize = ''; elems.fIr.value = '7898693940160'; elems.fIr.dataset.lido = ''; await F.ir(); await espera();
      assert.strictEqual(elems.fIr.style.fontSize, '14px', 'o bipado cabe no campo');
      delete elems.fIr.scrollWidth; elems.fIr.clientWidth = 0;
      global.getComputedStyle = antes; }
    elems.fIr.style.fontSize = '11px'; elems.fIr.ouv.pointerdown();
    assert.strictEqual(elems.fIr.style.fontSize, '', 'tocou pra digitar: o tamanho de sempre');
    elems.fIr.ouv.blur(); elems.fIr.dataset.lido = ''; elems.fIr.value = ''; elems.msgIr.textContent = ''; }   /* (o campo volta como nasceu) */
  /* moveu, mas a posição não recarregou: os números velhos saem da tela com o formulário — Enter de novo não move de novo;
     o inventário recarrega mesmo assim (Codex #1034) */
  { const partes = {}, subEl = Object.assign(el(), { querySelector: (s) => partes[s] || (partes[s] = el()) });
    elems.local = Object.assign(el(), { querySelector: () => subEl });
    const pedidos = []; let ver = 0, tudo = 0;
    respostaFetch = async (u) => {
      const caminho = String(u).replace(/\?.*/, '');
      if (caminho.endsWith('/localizacao-tudo')) { tudo++; return { ok: true, status: 200, json: async () => ({ ok: true, produtos: [] }) }; }
      if (caminho.endsWith('/localizacao-ver')) {
        return ++ver === 1 ? { ok: true, status: 200, json: async () => ({ ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [{ sku: 'X1', qtd: 10, fila: {} }] }) }
          : { ok: false, status: 502, json: async () => ({ ok: false, erro: 'caiu a rede' }) };
      }
      if (caminho.endsWith('/localizacao-saldos')) return { ok: true, status: 200, json: async () => ({ ok: true, saldos: {} }) };
      if (caminho.endsWith('/localizacao-presenca')) return { ok: true, status: 200, json: async () => ({ ok: true, outros: [] }) };   /* (04/12: o 👤 quem mais está na posição — não é envio) */
      if (caminho.endsWith('/localizacao-ocupacao')) return { ok: true, status: 200, json: async () => ({ ok: true, posicoes: null }) };   /* (22/12: a ocupação por medida, pro mapa — leitura, não envio) */
      pedidos.push(caminho);
      return { ok: true, status: 200, json: async () => ({ ok: true, de: { endereco: 'A-01-01-01', qtd: 8 }, para: { endereco: 'A-01-01-02', qtd: 2 }, bling: { ok: true, localizacao: 'A-01-01-01' } }) };
    };
    await F.abrirLocal('A-01-01-01'); F.abrirMover(0);
    const tudoAntes = tudo;   /* (04/12: o do abrir a posição não conta) */
    subEl.querySelector('.para').value = 'A-01-01-02'; subEl.querySelector('.qm').value = '2';
    F.salvarMover(0); await F.fecharCaixa(true);
    assert.deepStrictEqual([pedidos.length, elems.local.hidden, elems.local.innerHTML, /^✅ 2 de X1: A-01-01-01 → A-01-01-02 · ⚠️ não consegui recarregar a posição \(caiu a rede\)/.test(elems.msgIr.textContent), tudo - tudoAntes],
      [1, true, '', true, 1], elems.msgIr.textContent);
    await F.salvarMover(0);
    assert.deepStrictEqual([pedidos.length, F.fecharCaixa(true), elems.caixa.hidden], [1, undefined, true], 'Enter de novo no formulário velho não move de novo (nem abre a caixa)'); }
  /* 01/12 (9) — o 🗑️ pergunta numa caixa VERMELHA, dizendo o que vai apagar; só o "Sim" apaga, e apaga o que estava na
     tela quando a pessoa tocou (o dono: "dá um aviso diferente de alerta mais claro, algum vermelho diferente na tela,
     dizendo que vai apagar toda quantidade do produto naquela posição") */
  { const subEl = el(); elems.local = Object.assign(el(), { querySelector: () => subEl });
    const pedidos = [];
    let itens = [{ sku: 'X<1', nome: 'Lixa <b>80</b>', qtd: 10, fila: {} }, { sku: 'UM', qtd: 1, fila: {} }];
    respostaFetch = async (u, o) => {
      const caminho = String(u).replace(/\?.*/, '');
      if (caminho.endsWith('/localizacao-tudo')) return { ok: true, status: 200, json: async () => ({ ok: true, produtos: [] }) };
      if (caminho.endsWith('/localizacao-ver')) return { ok: true, status: 200, json: async () => ({ ok: true, endereco: { codigo: /A-01-01-02/.test(u) ? 'A-01-01-02' : 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens }) };
      if (caminho.endsWith('/localizacao-saldos')) return { ok: true, status: 200, json: async () => ({ ok: true, saldos: {} }) };
      if (caminho.endsWith('/localizacao-presenca')) return { ok: true, status: 200, json: async () => ({ ok: true, outros: [] }) };   /* (04/12: o 👤 quem mais está na posição — não é envio) */
      if (caminho.endsWith('/localizacao-ocupacao')) return { ok: true, status: 200, json: async () => ({ ok: true, posicoes: null }) };   /* (22/12: a ocupação por medida, pro mapa — leitura, não envio) */
      pedidos.push(caminho.replace(/^\/[a-z-]+/, '') + ' ' + (o && o.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, item: null, locais: [], bling: { ok: true, mantida: true } }) };
    };
    const focos = []; elems.caixaNao.focus = () => focos.push('nao'); elems.caixaSim.focus = () => focos.push('sim');
    await F.abrirLocal('A-01-01-01');
    assert.ok(elems.local.innerHTML.includes('<button class="perigo bt-tirar" data-acao="tirar" title="Não está aqui (deletar)">🗑️ Deletar</button>'));
    F.tirar(0);
    assert.deepStrictEqual([pedidos, elems.caixa.hidden, elems.caixa.className, elems.caixaTit.textContent, elems.caixaSim.textContent, focos], [[], false, 'caixa perigo', '🗑️ Apagar TUDO deste produto nesta posição?', '🗑️ Sim, apagar as 10 un.', ['nao']], 'tocou no 🗑️: a caixa vermelha, nada apagado, o foco no Cancelar');
    assert.ok(elems.caixaTxt.innerHTML.includes('<span>Lixa &lt;b&gt;80&lt;/b&gt;<span class="ids">SKU X&lt;1</span></span></div><p>Vai apagar <b>toda a quantidade — 10 un.</b> — deste produto contada em <b>A-01-01-01</b>. A posição fica <b>sem este produto</b>.</p>') && !/<b>80<\/b>/.test(elems.caixaTxt.innerHTML), 'a caixa diz o produto (escapado), a quantidade e a posição: ' + elems.caixaTxt.innerHTML);
    F.fecharCaixa(false); await new Promise((ok) => setTimeout(ok, 5));
    assert.deepStrictEqual([pedidos, elems.caixa.hidden], [[], true], 'Cancelar não apaga');
    /* o que vai é o que a caixa mostrou: a lista mudou por trás (outro lançamento recarregou a tela), a caixa era do X<1 */
    F.tirar(0); itens = [{ sku: 'OUTRO', qtd: 3, fila: {} }];
    await F.fecharCaixa(true);
    assert.deepStrictEqual(pedidos, ['/localizacao-definir {"codigo":"A-01-01-01","sku":"X<1","qtd":0}'], 'o "Sim" apaga o produto e a posição que a caixa mostrou');
    assert.strictEqual(F.fecharCaixa(true), undefined, 'a caixa já fechou: outro "Sim" não faz nada');
    /* 1 unidade: no singular */
    itens = [{ sku: 'X<1', qtd: 10, fila: {} }, { sku: 'UM', qtd: 1, fila: {} }]; await F.abrirLocal('A-01-01-01');
    F.tirar(1);
    assert.deepStrictEqual([elems.caixaSim.textContent, /toda a quantidade — 1 un\./.test(elems.caixaTxt.innerHTML)], ['🗑️ Sim, apagar a 1 un.', true]);
    /* a tela mudou com a caixa aberta (abriu outra posição): o "Sim" não apaga o que não está mais à vista */
    pedidos.length = 0;
    await F.abrirLocal('A-01-01-02'); await F.fecharCaixa(true);
    assert.deepStrictEqual(pedidos, [], 'a tela mudou com a caixa aberta: não apaga');
    /* produto que não existe na lista: nem abre */
    F.tirar(7);
    assert.strictEqual(elems.caixa.hidden, true);
    /* a caixa em si: os dois botões, o Esc, o toque fora do quadro e o Tab (que fica entre os dois botões); cancelar devolve
       o foco pra onde ele estava; confirmar, não */
    pedidos.length = 0; focos.length = 0;
    const deOnde = Object.assign(el(), { focus() { focos.push('volta'); } });
    const abre = () => { doc.activeElement = deOnde; F.tirar(1); assert.strictEqual(elems.caixa.hidden, false); doc.activeElement = elems.caixaNao; };
    abre(); elems.caixaNao.ouv.click();
    assert.deepStrictEqual([elems.caixa.hidden, focos, pedidos], [true, ['nao', 'volta'], []], 'o botão Cancelar fecha e devolve o foco');
    let parou = 0; const tecla = (key) => elems.caixa.ouv.keydown({ key, preventDefault() { parou++; } });
    abre(); tecla('a'); tecla('Enter');
    assert.deepStrictEqual([elems.caixa.hidden, parou], [false, 0], 'outra tecla não é com a caixa (o Enter é do botão que está com o foco)');
    tecla('Escape');
    assert.deepStrictEqual([elems.caixa.hidden, parou, pedidos], [true, 1, []], 'Esc cancela');
    abre(); focos.length = 0; parou = 0;
    tecla('Tab'); doc.activeElement = elems.caixaSim; tecla('Tab'); doc.activeElement = elems.caixaNao; tecla('Tab');
    assert.deepStrictEqual([focos, parou, elems.caixa.hidden], [['sim', 'nao', 'sim'], 3, false], 'o Tab fica entre os dois botões');
    elems.caixa.ouv.click({ target: elems.caixaTxt });
    assert.strictEqual(elems.caixa.hidden, false, 'toque DENTRO do quadro não fecha');
    elems.caixa.ouv.click({ target: elems.caixa });
    assert.deepStrictEqual([elems.caixa.hidden, pedidos], [true, []], 'toque fora do quadro cancela');
    abre(); focos.length = 0;
    await elems.caixaSim.ouv.click();
    assert.deepStrictEqual([elems.caixa.hidden, focos, pedidos], [true, [], ['/localizacao-definir {"codigo":"A-01-01-02","sku":"UM","qtd":0}']], 'o botão Sim apaga (e o foco não volta pro botão que sumiu)');
    doc.activeElement = null; }
  /* 01/12 (9) — CELULAR: o foco que a TELA põe no campo de bipar não chama o teclado (inputmode none); o toque da pessoa
     pede o teclado; saindo do campo, volta. O dono: "tem como cair na busca sem chamar o teclado do celular?" */
  { const c = elems.fIr;
    assert.deepStrictEqual([c.attrs.inputmode, c.dataset.semTeclado, typeof c.ouv.pointerdown, typeof c.ouv.blur], ['none', '1', 'function', 'function'], 'a busca de cima nasce sem chamar o teclado');
    let borrou = 0, focou = 0; c.blur = () => { borrou++; c.ouv.blur(); }; c.focus = () => { focou++; };
    doc.activeElement = null; c.ouv.pointerdown();
    assert.deepStrictEqual([c.attrs.inputmode, borrou, focou], ['text', 0, 0], 'a pessoa tocou no campo: pede o teclado');
    c.ouv.blur();
    assert.strictEqual(c.attrs.inputmode, 'none', 'saiu do campo: volta a não chamar');
    /* o campo JÁ estava com o foco (posto pela tela, sem teclado): o toque solta e pega de novo, pedindo o teclado */
    doc.activeElement = c; c.ouv.pointerdown();
    assert.deepStrictEqual([c.attrs.inputmode, borrou, focou], ['text', 1, 1], 'com o foco da tela: solta, pede o teclado e pega de novo');
    /* 03/12 — o dono, no computador, depois do Enter: "to tentando clicar na palavra pra corrigir o texto e não deixa, só fica
       todo o texto selecionado". O 2º toque (o teclado já pedido) não solta nem pega de novo — soltar e pegar seleciona tudo
       outra vez (o 'focus') */
    c.ouv.pointerdown({ pointerType: 'touch' });
    assert.deepStrictEqual([c.attrs.inputmode, borrou, focou], ['text', 1, 1], 'o 2º toque não solta nem pega de novo (não seleciona tudo outra vez)');
    /* o MOUSE nunca solta nem pega de novo (não tem teclado da tela pra pedir), nem no 1º clique; a letra volta ao normal */
    c.ouv.blur(); c.style = { fontSize: '11px' };
    c.ouv.pointerdown({ pointerType: 'mouse' });
    assert.deepStrictEqual([c.attrs.inputmode, borrou, focou, c.style.fontSize], ['none', 1, 1, ''], 'o clique do mouse: o cursor onde clicou');
    c.ouv.pointerdown({ pointerType: 'pen' });
    assert.deepStrictEqual([c.attrs.inputmode, borrou, focou], ['text', 2, 2], 'a caneta é como o toque');
    doc.activeElement = null; c.ouv.blur();
    /* o campo de bipar o produto (na posição aberta) e o "Para" do Mover também; os de quantidade ficam com o numérico */
    const partes = {}, subEl = Object.assign(el(), { querySelector: (s) => partes[s] || (partes[s] = Object.assign(el(), { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } })) });
    elems.local = Object.assign(el(), { querySelector: () => subEl });
    elems.fAdd = Object.assign(el(), { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });
    respostaFetch = async (u) => ({ ok: true, status: 200, json: async () => (/localizacao-ver/.test(u) ? { ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [{ sku: 'X1', qtd: 10, fila: {} }] } : { ok: true, produtos: [] }) });
    await F.abrirLocal('A-01-01-01'); F.abrirMover(0);
    assert.deepStrictEqual([elems.fAdd.attrs.inputmode, partes['.para'].attrs.inputmode, partes['.qm'].attrs.inputmode, partes['.qm'].dataset.semTeclado], ['none', 'none', undefined, undefined], 'bipar o produto e o Para: sem teclado; a quantidade não é mexida');
    const mvAberto = partes['.mv'].innerHTML;
    F.abrirContar(0);   /* 01/12 (12): a Contagem Total também abre no toque */
    assert.ok(partes['.ct'].innerHTML.includes('<input class="qc" inputmode="numeric"') && mvAberto.includes('<input class="qm" inputmode="numeric"') && !/id="fAdd"[^>]*inputmode/.test(elems.local.innerHTML), 'os campos de quantidade pedem o teclado numérico, no próprio HTML'); }
  for (const t of ['A-03-02-01', 'loc-a-03-02-01', 'E-5-3-1', 'AB-12-01-09']) assert.ok(F.RE_END.test(t) && F.ehPosicao(t), t);
  for (const t of ['A03-2-1', 'loc-a03-2-1', 'E05-3', 'AB12-0-9']) assert.ok(!F.RE_END.test(t) && F.ehPosicao(t), 'a etiqueta antiga vai pro servidor (que diz reimprimir): ' + t);
  for (const t of ['7891234567895', 'ABC-1', 'A3-2-1', 'A03-2-0', 'A-03-02', 'A-03-02-01-01', 'ABC-01-01-01']) assert.ok(!F.ehPosicao(t), t);
  /* 01/12 — o código CURTO da etiqueta pequena da bandeja (4×2,5): só com o LOC- na frente; sem ele é SKU */
  for (const t of ['LOC-G030201', 'loc-ab120304']) assert.ok(F.RE_END.test(t) && F.ehPosicao(t), t);
  for (const t of ['G030201', 'AB123456', 'LOC-G03020', 'LOC-G0302011', 'LOC-ABC030201']) assert.ok(!F.ehPosicao(t), 'não é posição: ' + t);

  /* ═══ E — a montagem ═══ */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(ro.includes('if (await _rotasEnderecos(req, res, urlObj, method)) return true;\n    if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;\n'), 'a rota não está montada');
  { /* a peça de verdade, com a peça de localização trocada por um dublê que guarda o que recebeu */
    const k = require.resolve('../lib/checkout/rotas-galpao-local'), salvo = require.cache[k];
    const recebeu = [];
    require.cache[k] = { id: k, filename: k, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return Object.assign(async () => false, { filaDe: async () => ({}) }); } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
    const P = {}; for (const n of PECAS) P[n] = () => {};
    Object.assign(P, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {} });
    const env0 = process.env.AMB_SITUACAO_AGUARDANDO;
    process.env.AMB_SITUACAO_AGUARDANDO = '999';
    /* 01/12 — o WMS é por FICHA da empresa (config-empresa: galpao). A AMB está desligada (o estoque dela não fica neste
       galpão): a peça da Localização NÃO é montada pra ela. Mas a lib segue das três — RELIGADA (a ficha sem o
       `galpao: false`), a ligação dela é a de sempre, com o prefixo, a situação e o depósito DELA */
    const CE = require('../lib/checkout/config-empresa'), cfgReal = CE.configCheckout;
    let comAFichaDeHoje = -1;
    try {
      for (const emp of ['girassol', 'amb', 'good']) criar(emp, P);
      comAFichaDeHoje = recebeu.length;
      CE.configCheckout = (e, o) => Object.assign({}, cfgReal(e, o), { galpao: true });
      criar('amb', P);
    }
    finally { CE.configCheckout = cfgReal; if (env0 === undefined) delete process.env.AMB_SITUACAO_AGUARDANDO; else process.env.AMB_SITUACAO_AGUARDANDO = env0; require.cache[k] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual([comAFichaDeHoje, recebeu.slice(0, 2).map((c) => c.prefixo)], [2, ['/girassol-backup-offline', '/good-checkout-offline']], 'com a ficha de hoje a Localização só é montada pra Girassol e pra GOOD (a AMB está com o galpão desligado)');
    assert.ok(recebeu.every((c) => typeof c.salvarLocalizacao === 'function'), 'a gravação da localização é a do rotas-separacao');
    assert.ok(/salvarLocalizacao: _rotasSeparacao\.salvarLocalizacao,/.test(ro), 'a MESMA gravação do /salvar-localizacao');
    assert.deepStrictEqual(recebeu.map((c) => [c.prefixo, c.sitAguardando, typeof c.ehKitNoBling, c.blingGet === P.blingGet, c.produtoDetalhe === P.produtoDetalhe, c.CACHE_DIR, c.MANIFEST_FILE, c.CONFERIDOS_FILE, c.PAUSA_MS, c.envDeposito, c.envDepositoDefeito]),
      [['/girassol-backup-offline', 745122, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7, 'GIRABKP_DEPOSITO_GERAL', 'GIRABKP_DEPOSITO_DEFEITOS'], ['/good-checkout-offline', 745122, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7, 'GOODBKP_DEPOSITO_GERAL', 'GOODBKP_DEPOSITO_DEFEITOS'],
       ['/amb-checkout-offline', 999, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7, 'AMBBKP_DEPOSITO_GERAL', 'AMBBKP_DEPOSITO_DEFEITOS']], 'a ligação (a foto do saldo é do MESMO depósito da aprovação; o DEFEITO de cada empresa, no card de lançar) — a da AMB, religada');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    /* 01/12 — a barra segue a FICHA da empresa: com o galpão desligado (a AMB), a linha dela não leva pra Localização */
    const ligado = require('../lib/checkout/config-empresa').configCheckout(pasta.split('-')[0]).galpao;
    /* 01/12 (8): o item se chama 🏭 Gestão de Estoque (WMS) e cai no inventário já na 🗺️ Planta (o ?aba=planta) */
    assert.strictEqual(new RegExp("indexOf\\('/" + pasta + "'\\) === 0\\) return \\[[^\\n]*\\['🏭 Gestão de Estoque \\(WMS\\)', '/" + pasta + "/localizacao\\?aba=planta'\\]\\];").test(ie), ligado, 'a barra de ' + pasta + (ligado ? ' não leva pro inventário DELA (na Planta)' : ' leva pro inventário com o galpão dela DESLIGADO'));
    /* a fila lê o cache de kits do checkout da empresa: o mesmo arquivo que o base dela declara */
    assert.ok(fs.readFileSync(path.join(raiz, pasta, 'base.js'), 'utf8').includes("const KIT_CACHE_FILE  = path.join(CACHE_DIR, 'kit-estrutura.json');"), pasta + ': o cache de kits mudou de lugar');
  }
  /* ═══ 02/12 — a ÁREA DE DEFEITO (o J-13 da planta, lib/galpao-planta › ehDefeito): a posição diz que é, o lugar do produto
     vem marcado, e mover entre ela e o estoque bom é recusado (mudaria a conta — conte lá e apague aqui); dentro dela, move ═══ */
  { G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'J', predioDe: 13, nivelDe: 1, nivelAte: 2, aptos: 3 }).enderecos, 'x');
    const M = mundo('girassol-backup-offline', { dir: path.join(tmp, 'defeito') }), P = '/girassol-backup-offline';
    let x = await M.chama('GET', P + '/localizacao-ver?codigo=J-13-01-01');
    assert.deepStrictEqual([x.st, x.o.ok, x.o.defeito], [200, true, true], 'a posição do J-13 é área de defeito');
    x = await M.chama('GET', P + '/localizacao-ver?codigo=A-01-01-01');
    assert.deepStrictEqual([x.st, 'defeito' in x.o], [200, false], 'a do estoque bom, não');
    x = await M.chama('GET', P + '/localizacao-ver?codigo=J-13-02-03');
    assert.strictEqual(x.o.defeito, true, 'todo o prédio');
    assert.strictEqual((await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'J-13-01-01', sku: 'DEF-9', qtd: 2 })).o.ok, true);
    assert.strictEqual((await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'DEF-9', qtd: 1 })).o.ok, true);
    /* 03/12 — o "acima do Bling" confirmado (a tela perguntou antes) chega na contagem com quem e quando — menos na área de
       defeito, onde ninguém pergunta ("Só defeitos q tanto faz, nao precisa confirmar deixa eles lançarem livremente") */
    { const GEd = GE.criar({ arquivo: path.join(tmp, 'defeito', 'galpao-estoque.json') }), acimaEm = (end) => (GEd.doEndereco(end).itens.find((i) => i.sku === 'AC-1') || {}).acima;
      assert.strictEqual((await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-02', sku: 'AC-1', qtd: 20, acima: { bling: 15, total: 20 } })).o.ok, true);
      assert.deepStrictEqual(acimaEm('A-01-01-02'), { bling: 15, total: 20, quem: 'joao', quando: new Date(M.relogio.t).toISOString() }, 'no estoque bom, guardado');
      assert.strictEqual((await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'J-13-01-03', sku: 'AC-1', qtd: 20, acima: { bling: 15, total: 40 } })).o.ok, true);
      assert.strictEqual(acimaEm('J-13-01-03'), undefined, 'na área de defeito, não'); }
    x = await M.chama('GET', P + '/localizacao-produto?sku=DEF-9');
    assert.deepStrictEqual(x.o.locais.map((l) => [l.endereco, l.qtd, l.defeito]).sort(), [['A-01-01-01', 1, undefined], ['J-13-01-01', 2, true]], 'o lugar que é área de defeito vem marcado');
    x = await M.chama('GET', P + '/localizacao-tudo');
    assert.deepStrictEqual(x.o.produtos.find((p) => p.sku === 'DEF-9').locais.map((l) => [l.endereco, l.defeito]).sort(), [['A-01-01-01', undefined], ['J-13-01-01', true]], 'na lista de tudo também');
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'J-13-01-02', sku: 'DEF-9', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.defeito, x.o.erro], [400, false, true, 'J-13-01-02 é área de DEFEITO — entre ela e o estoque bom não dá pra mover: conte o produto em J-13-01-02 e apague (🗑️) em A-01-01-01'], 'do bom pro defeito: recusado');
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'J-13-01-01', para: 'A-01-01-02', sku: 'DEF-9', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'J-13-01-01 é área de DEFEITO — entre ela e o estoque bom não dá pra mover: conte o produto em A-01-01-02 e apague (🗑️) em J-13-01-01'], 'do defeito pro bom: recusado');
    x = await M.chama('GET', P + '/localizacao-produto?sku=DEF-9');
    assert.deepStrictEqual(x.o.locais.map((l) => [l.endereco, l.qtd]).sort(), [['A-01-01-01', 1], ['J-13-01-01', 2]], 'recusado não mexe em nada');
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'J-13-01-01', para: 'J-13-02-01', sku: 'DEF-9', qtd: 1 });
    assert.strictEqual(x.o.ok, true, 'dentro da área de defeito, move');
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'DEF-9', qtd: 1 });
    assert.strictEqual(x.o.ok, true, 'no estoque bom, como sempre');
    /* Codex #1094 (P1): a planta mudada pelo painel ilegível volta à do código (sem as áreas que o admin marcou): mover fica
       parado, com o motivo — nada muda de lugar */
    { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE, ruim = path.join(tmp, 'planta-ruim.json');
      fs.writeFileSync(ruim, '{ quebrado');
      process.env.GALPAO_PLANTA_FILE = ruim; PL.recarregar();
      try {
        x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-01', para: 'A-01-01-01', sku: 'DEF-9', qtd: 1 });
        assert.ok(x.st === 409 && /^a planta do galpão não pôde ser lida \(a planta mudada pelo painel está ilegível \(.+\)\) — sem saber o que é área de defeito, mover fica parado; chame o suporte$/.test(x.o.erro), JSON.stringify(x.o));
      } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); }
      x = await M.chama('GET', P + '/localizacao-produto?sku=DEF-9');
      assert.deepStrictEqual(x.o.locais.map((l) => [l.endereco, l.qtd]).sort(), [['A-01-02-01', 1], ['J-13-01-01', 1], ['J-13-02-01', 1]], 'nada mudou de lugar');
      x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A-01-02-01', para: 'A-01-01-01', sku: 'DEF-9', qtd: 1 });
      assert.strictEqual(x.o.ok, true, 'a planta lida de novo: move'); }
    /* Codex #1094 (4ª): apagou o contado da área de defeito pra esvaziar o J-13 e o admin desligou o defeito — o ↩️ Desfazer
       daquele apagar NÃO devolve o de defeito direto pro GERAL; o lançamento de depois da mudança desfaz como sempre; com a
       planta ilegível, o desfazer fica parado */
    { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE;
      process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-desfazer.json'); PL.recarregar();
      try {
        await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'J-13-02-02', sku: 'DEF-7', qtd: 5 });
        M.relogio.t += 1000;
        x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'J-13-02-02', sku: 'DEF-7', qtd: 0 });
        const apagou = x.o.lancamento.id;
        /* (5ª) o "não está aqui" na área de defeito nasce com a CONTA dela (fica nela mesmo que o defeito do prédio mude) */
        const arqEst = () => JSON.parse(fs.readFileSync(path.join(tmp, 'defeito', 'galpao-estoque.json'), 'utf8'));
        assert.deepStrictEqual([arqEst().refZero['DEF-7'].map((z) => z.defeito), arqEst().zerados['DEF-7'].defeito], [[true], true], 'o zero da área de defeito com a conta dela');
        M.relogio.t += 1000;
        x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'DEF-4', qtd: 3 });
        const outroPredio = x.o.lancamento.id;   /* de antes da mudança, mas noutro prédio */
        M.relogio.t += 1000;
        assert.strictEqual(PL.mudar({ acao: 'defeito', codigo: 'J-13', defeito: false }, 'diego', M.relogio.t).ok, true);
        M.relogio.t += 1000;
        x = await M.chama('POST', P + '/localizacao-desfazer', 'ok', { id: apagou });
        assert.deepStrictEqual([x.st, x.o.erro], [409, 'J-13-02-02 mudou de conta (a área de defeito do prédio) depois do seu lançamento — não dá mais pra desfazer (lance a correção)'], 'o caso do Codex');
        x = await M.chama('GET', P + '/localizacao-produto?sku=DEF-7');
        assert.deepStrictEqual(x.o.locais, [], 'nada voltou pro J-13');
        x = await M.chama('POST', P + '/localizacao-desfazer', 'ok', { id: outroPredio });
        assert.strictEqual(x.o.ok, true, 'a mudança do J-13 não barra o desfazer de outro prédio');
        x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'J-13-02-01', sku: 'DEF-6', qtd: 1 });
        const depois = x.o.lancamento.id; M.relogio.t += 1000;
        x = await M.chama('POST', P + '/localizacao-desfazer', 'ok', { id: depois });
        assert.strictEqual(x.o.ok, true, 'o lançamento de depois da mudança (no mesmo prédio) desfaz como sempre');
        x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-01', sku: 'DEF-5', qtd: 1 });
        const fora = x.o.lancamento.id; M.relogio.t += 1000;
        await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-01-02', sku: 'DEF-3', qtd: 0 });
        assert.deepStrictEqual(arqEst().refZero['DEF-3'].map((z) => z.defeito), [false], 'o zero no estoque bom com a conta do GERAL');
        fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, '{ quebrado'); PL.recarregar();
        await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A-01-02-02', sku: 'DEF-2', qtd: 0 });
        assert.deepStrictEqual(arqEst().refZero['DEF-2'].map((z) => 'defeito' in z), [false], 'com a planta ilegível, o zero nasce sem a conta (segue o endereço) — nunca uma conta chutada');
        x = await M.chama('POST', P + '/localizacao-desfazer', 'ok', { id: fora });
        assert.ok(x.st === 409 && /^a planta do galpão não pôde ser lida \(.+\) — sem saber o que é área de defeito, o desfazer fica parado; chame o suporte$/.test(x.o.erro), JSON.stringify(x.o));
      } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); } } }
  _fim = true;
  console.log('ok — localização: o que tem em cada endereço (lança, troca, tira, soma entre lugares, De → Para, recusa sem apagar); fila de pedidos por produto (ATENDIDO do manifesto, AGUARDANDO do Bling com cache, teto e prazo); rotas com sessão e trava de kit nas três; a tela bipando quantidade');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
