'use strict';
/* 19/12 — 📈 O RESULTADO DE CADA DIA (passo 10e1 do docs/NORTE-ESTOQUE-INTELIGENTE.md), a peça de produção (lib/galpao-resultado):
   o dia de São Paulo; as visitas da separação por zona; as descidas (a mesma lista na mesma posição aérea é UMA; o Mover que tira do
   alto); as reposições pela cor; o guardado fora da sugestão e os motivos; as recontagens (a 1ª contagem não; a que mudou o número);
   o desfeito fora; os pedidos conferidos (o Full fora; sem os conferidos: null); o dia que o histórico não cobre inteiro fica de fora;
   o arquivo (ler, gravar, juntar — os velhos saem) e a linha da madrugada. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = require('../lib/galpao-resultado');

const DIA = '2026-12-18';
const em = (hhmm) => new Date(Date.parse(DIA + 'T' + hhmm + ':00-03:00')).toISOString();   /* (a hora de São Paulo) */
const ZONA = { 'A-01': 'ouro', 'A-02': 'mao', 'B-01': 'escada', 'C-01': 'empilhadeira', 'C-02': 'fora', 'D-01': null };
const zonaDe = (c) => (c in ZONA ? ZONA[c] : null);
const sep = (id, e, quando, lista) => Object.assign({ id, tipo: 'separacao', quando: quando || em('10:00'), celulas: [{ endereco: e, antes: 5, depois: 4 }], qtd: 1 }, lista ? { lista } : {});
const mov = (id, de, para, extra) => Object.assign({ id, tipo: 'mover', quando: em('11:00'), celulas: [{ endereco: de, antes: 10, depois: 0 }, { endereco: para, antes: 0, depois: 10 }], qtd: 10 }, extra || {});
const ent = (id, motivo) => Object.assign({ id, tipo: 'entrada', quando: em('09:00'), celulas: [{ endereco: 'A-01', antes: 0, depois: 3 }], qtd: 3 }, motivo ? { motivo } : {});
const cnt = (id, antes, depois) => ({ id, tipo: 'contagem', quando: em('15:00'), celulas: [{ endereco: 'A-01', antes, depois }] });

/* ═══ 1. o dia de São Paulo ═══ */
assert.deepStrictEqual([R.diaSP(Date.parse('2026-12-19T02:59:00Z')), R.diaSP(Date.parse('2026-12-19T03:00:00Z'))], ['2026-12-18', '2026-12-19'], 'a meia-noite de São Paulo é 03:00 UTC');
assert.strictEqual(R.inicioDoDia('2026-12-18'), '2026-12-18T03:00:00.000Z');

/* ═══ 2. o dia ═══ */
{ const linhas = [
    sep('s1', 'A-01'), sep('s2', 'A-02'), sep('s3', 'B-01'), sep('s4', 'C-01', null, 'L1'), sep('s5', 'C-01', null, 'L1'),   /* (a mesma lista na mesma aérea: UMA descida) */
    sep('s6', 'C-01', null, 'L2'), sep('s7', 'C-02'), sep('s8', 'D-01'), sep('s9', 'Z-99'),   /* (outra lista: outra descida; sem lista: uma cada; sem zona) */
    sep('s10', 'A-01', em('23:59')), sep('fora1', 'A-01', '2026-12-19T03:00:00.000Z'), sep('fora2', 'A-01', '2026-12-18T02:59:59.000Z'),   /* (o fim do dia; os de outro dia fora) */
    sep('desf', 'C-01'),   /* (desfeita: fora) */
    { id: 'semcel', tipo: 'separacao', quando: em('10:00') },
    mov('m1', 'C-01', 'A-01', { motivo: '⬇️ reposição: 📦 caixa CXM-000001 aberta na casa', prioridade: 'vermelha' }),
    mov('m2', 'C-01', 'A-02', { motivo: '⬇️ reposição: 📦 caixa master aberta na casa', prioridade: 'amarela' }),
    mov('m3', 'B-01', 'A-01', { motivo: '⬇️ reposição: 📦 caixa master aberta na casa' }),   /* (a de antes: sem cor) */
    mov('m6', 'B-01', 'A-01', { motivo: '⬇️ reposição: 📦 caixa master aberta na casa', prioridade: 'roxa' }),   /* (a cor torta: sem cor) */
    mov('m4', 'A-01', 'C-01'), mov('m5', 'C-02', 'A-02', { motivo: 'junta' }),   /* (sobe: não é descida; tira do fora: é) */
    mov('m7', 'C-01', 'A-02', { motivo: 'sobra da 📦 caixa CXM-000001 aberta na separação' }), mov('m8', 'C-01', 'A-02', { motivo: 'sobra da caixa master aberta' }),   /* (o Codex, #1424: a sobra da caixa aberta na separação — a descida é a da separação) */
    ent('e1'), ent('e2', 'fora da sugestão (A-01, A-02): estava ocupada'), ent('e3', 'fora da sugestão: estava ocupada'), ent('e4', 'fora da sugestão (A-01): não coube'),
    ent('e5', 'outra coisa'), ent('e6', 'fora da sugestão'),
    cnt('c1', 0, 5), cnt('c2', 5, 5), cnt('c3', 5, 3), cnt('c4', 2, 0), cnt('c5', null, 4), cnt('c6', 5, null),
    Object.assign(cnt('c7', 12, 10), { motivo: 'a caixa master aberta tinha 10' }),   /* (o Codex, #1424: o acerto da caixa aberta não é recontagem) */
    { id: 'd1', tipo: 'desfazer', quando: em('16:00'), desfez: { id: 'desf' } }, null, 'x'];
  const r = R.doDia({ dia: DIA, linhas, desfeitas: ['desf'], zonaDe, pedidos: 40 });
  assert.deepStrictEqual(r, { dia: DIA,
    visitas: { total: 10, ouro: 2, mao: 1, escada: 1, empilhadeira: 3, fora: 1, sem_zona: 2 },
    descidas: 2 + 1 + 3,   /* (L1 e L2 na C-01; a C-02 sem lista; e os Mover que tiram do alto: m1, m2, m5) */
    pedidos: 40,
    reposicoes: { total: 4, vermelha: 1, amarela: 1, sem_cor: 2 },
    guardadas: { total: 6, fora_da_sugestao: 4, motivos: { 'estava ocupada': 2, 'não coube': 1, 'sem o porquê': 1 } },
    recontagens: { total: 3, mudou: 2 },
    viagens: { total: 0, trocas: 0, voltas: 0, ignoradas: 10 } }, JSON.stringify(r));   /* (as posições curtas do teste não são do caminho: contadas, não somem) */
  /* (os desfeitos num Set também; a zona que quebra vira sem zona; os pedidos tortos: null) */
  const r2 = R.doDia({ dia: DIA, linhas: [sep('a', 'A-01'), sep('b', 'A-02')], desfeitas: new Set(['b']), zonaDe: () => { throw new Error('x'); }, pedidos: -1 });
  assert.deepStrictEqual([r2.visitas.total, r2.visitas.sem_zona, r2.pedidos], [1, 1, null]);
  assert.deepStrictEqual(R.doDia({ dia: DIA, linhas: [sep('a', 'A-01')], zonaDe: () => 'lua' }).visitas.sem_zona, 1, 'a zona que não existe: sem zona');
  assert.deepStrictEqual(R.doDia({ dia: DIA, linhas: [sep('a', 'A-01')] }).visitas.sem_zona, 1, 'sem a conta da zona: sem zona');
  assert.deepStrictEqual(R.doDia({ dia: DIA, pedidos: 1.5 }).pedidos, null);
  assert.deepStrictEqual(R.doDia(undefined).visitas.total, 0); }

/* ═══ 2b. (10e2) o 🚶 caminho do dia: as viagens, as trocas de rua e as voltas (a mesma conta do relatório 🚶) ═══ */
{ const b = (id, quem, lista, e, hhmm) => ({ id, tipo: 'separacao', quando: em(hhmm), quem, lista, celulas: [{ endereco: e, antes: 5, depois: 4 }], qtd: 1 });
  const r = R.doDia({ dia: DIA, zonaDe, linhas: [
    b('v1', 'ana', 'L9', 'A-02-01-01', '10:00'), b('v2', 'ana', 'L9', 'B-03-01-01', '10:05'), b('v3', 'ana', 'L9', 'A-02-02-01', '10:10'),   /* A → B → A: 2 trocas, 1 volta */
    b('v4', 'bia', '', 'C-01-01-01', '10:00'), b('v5', 'bia', '', 'C-02-01-01', '10:02'),   /* só a C: 0 trocas */
    b('v6', 'ana', 'L9', 'B-03-01-01', '11:00'),   /* (mais de 30 min parada: outra viagem) */
    b('v7', 'ana', 'L9', 'D-01-01-01', '10:20'),   /* (a 1ª viagem segue: A → B → A → D — 3 trocas, 1 volta) */
    Object.assign(b('v9', 'ana', 'L9', 'E-01-01-01', '10:30'), { quando: '2026-12-19T13:00:00.000Z' }),   /* (de outro dia: fora) */
    b('v10', 'ana', 'L9', 'E-01-01-01', '10:40')], desfeitas: ['v10'] });   /* (desfeita: fora) */
  assert.deepStrictEqual(r.viagens, { total: 3, trocas: 3, voltas: 1, ignoradas: 0 }, JSON.stringify(r.viagens)); }

/* ═══ 2c. (10e2) a foto do espaço: as do galpão (do retrato das duas) e o produto desta empresa em 3+ posições ═══ */
{ const it = (endereco, sku) => ({ endereco, sku });
  const itens = [it('A', 'p'), it('B', 'P '), it('C', 'p'), it('C', 'q'), it('E', 'q'), it('C', 'q'), null, it('F', ''), it('', 'q'), it('G', 'r'), it('H', 'r')];
  assert.deepStrictEqual(R.espacoDe({ retrato: { posicoes: 10, com_conta: 8, mal_usadas: [1, 2], vizinha_ok: true }, itens }),
    { posicoes: 10, com_conta: 8, mal_usadas: 2, espalhados: 1, ocupacao: null, ocupacao_rua: null }, 'o p em A, B e C (a caixa do SKU não separa); o q em C e E (a C duas vezes é uma); o r em 2');
  assert.deepStrictEqual(R.espacoDe({ retrato: { posicoes: 10, com_conta: 8, mal_usadas: [1], vizinha_ok: false }, itens }).mal_usadas, null, 'sem a vizinha: o mal usada não se diz');
  assert.deepStrictEqual(R.espacoDe({ retrato: null, itens }), { posicoes: null, com_conta: null, mal_usadas: null, espalhados: 1, ocupacao: null, ocupacao_rua: null });
  assert.deepStrictEqual(R.espacoDe({ retrato: { posicoes: -1, com_conta: 'x', mal_usadas: 'x', vizinha_ok: true } }), { posicoes: null, com_conta: null, mal_usadas: null, espalhados: null, ocupacao: null, ocupacao_rua: null });
  /* (20/12, 10e4) a ocupação das posições contadas: do galpão e por rua — só com a vizinha; fora de 0 a 1, ou a rua estranha, não entra */
  const oc = { posicoes: 10, com_conta: 8, mal_usadas: [], vizinha_ok: true, ocupacao: 0.625, ocupacao_rua: { A: 0.5, B: 1, C: 1.2, D: -0.1, 'a b': 0.3, E: 'x' } };
  assert.deepStrictEqual([R.espacoDe({ retrato: oc }).ocupacao, R.espacoDe({ retrato: oc }).ocupacao_rua], [0.625, { A: 0.5, B: 1 }]);
  assert.deepStrictEqual([R.espacoDe({ retrato: Object.assign({}, oc, { vizinha_ok: false }) }).ocupacao, R.espacoDe({ retrato: Object.assign({}, oc, { vizinha_ok: false }) }).ocupacao_rua], [null, null], 'sem a vizinha: não se diz');
  for (const v of [1.01, -0.2, '0.5', null]) assert.strictEqual(R.espacoDe({ retrato: Object.assign({}, oc, { ocupacao: v }) }).ocupacao, null, String(v));
  assert.strictEqual(R.ESPALHADO, 3); }

/* ═══ 3. os pedidos conferidos do dia (o Full fora; sem os conferidos: null) ═══ */
assert.strictEqual(R.pedidosDoDia({ a: { conferido_em: em('08:00') }, b: { conferido_em: em('23:00') }, c: { conferido_em: '2026-12-19T04:00:00Z' },
  d: { conferido_em: em('09:00'), full_ml: true }, e: { conferido_em: em('09:00'), sync_resolvido: 'full-ml-despachado' }, f: { conferido_em: 'x' }, g: null }, DIA), 2);
assert.deepStrictEqual([R.pedidosDoDia(null, DIA), R.pedidosDoDia([], DIA), R.pedidosDoDia({}, DIA)], [null, null, 0]);

/* ═══ 4. calcular: o desfeito em qualquer dia; o dia que o histórico não cobre inteiro fica de fora ═══ */
{ const linhas = [sep('a', 'A-01', '2026-12-17T15:00:00.000Z'), sep('b', 'A-01'), sep('c', 'C-01'), { id: 'u', tipo: 'desfazer', quando: '2026-12-19T12:00:00.000Z', desfez: { id: 'c' } }];
  const conferidos = { p1: { conferido_em: em('10:00') } };
  let r = R.calcular({ dias: ['2026-12-17', DIA, 'torto'], linhas, inteiro: true, antiga: null, zonaDe, conferidos });
  assert.deepStrictEqual([Object.keys(r.dias), r.dias[DIA].visitas.total, r.dias[DIA].visitas.empilhadeira, r.dias[DIA].pedidos, r.dias['2026-12-17'].pedidos, r.faltou],
    [['2026-12-17', DIA], 1, 0, 1, 0, []], 'o desfazer do dia seguinte tira a de ontem');
  r = R.calcular({ dias: ['2026-12-17', DIA], linhas, inteiro: false, antiga: '2026-12-17T15:00:00.000Z', zonaDe, conferidos });
  assert.deepStrictEqual([Object.keys(r.dias), r.faltou.map((f) => f.dia), /não chega no começo do dia/.test(r.faltou[0].motivo)], [[DIA], ['2026-12-17'], true], 'o fim lido começa depois da meia-noite de 17: fica de fora');
  r = R.calcular({ dias: [DIA], linhas, inteiro: false, antiga: R.inicioDoDia(DIA), zonaDe, conferidos });
  assert.deepStrictEqual(Object.keys(r.dias), [DIA], 'começa na meia-noite: inteiro');
  r = R.calcular({ dias: [DIA], linhas, inteiro: false, antiga: null, zonaDe, conferidos });
  assert.deepStrictEqual([Object.keys(r.dias), r.faltou.length], [[], 1], 'sem nada lido: de fora');
  assert.deepStrictEqual(R.calcular(undefined), { dias: {}, faltou: [] }); }

/* ═══ 5. o arquivo; juntar (o refeito vale; os mais velhos que MAX_DIAS saem); a linha da madrugada ═══ */
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-resultado-'));
  try {
    const arq = path.join(dir, 'sub', R.ARQUIVO);
    assert.deepStrictEqual(R.ler(arq), { ok: true, dados: { em: null, dias: {} } }, 'sem o arquivo: vazio');
    assert.deepStrictEqual(R.gravar(arq, { em: 'x', dias: { [DIA]: { dia: DIA } } }), { ok: true });
    assert.deepStrictEqual(R.ler(arq).dados.dias[DIA], { dia: DIA });
    fs.writeFileSync(arq, '{estr');
    assert.deepStrictEqual([R.ler(arq).ok, /estragado/.test(R.ler(arq).erro)], [false, true]);
    fs.writeFileSync(arq, JSON.stringify({ dias: [] }));
    assert.strictEqual(R.ler(arq).ok, false, 'sem os dias: estragado');
    fs.mkdirSync(path.join(dir, 'pasta.json'));
    assert.deepStrictEqual([R.ler(path.join(dir, 'pasta.json')).ok, /não consegui ler/.test(R.ler(path.join(dir, 'pasta.json')).erro)], [false, true]);
    const g = R.gravar(path.join(dir, 'pasta.json'), {});
    assert.deepStrictEqual([g.ok, /não gravou/.test(g.erro), fs.readdirSync(dir).filter((f) => /\.tmp-/.test(f))], [false, true, []]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const agora = Date.parse('2026-12-19T09:00:00Z');
  const velho = R.diaSP(agora - R.MAX_DIAS * 86400000), limite = R.diaSP(agora - (R.MAX_DIAS - 1) * 86400000);
  const j = R.juntar({ dias: { [velho]: 'v', [limite]: 'l', [DIA]: 'antes' } }, { [DIA]: 'novo', '2026-12-17': 'n17' }, agora);
  assert.deepStrictEqual([j.em, Object.keys(j.dias).sort(), j.dias[DIA]], ['2026-12-19T09:00:00.000Z', [limite, '2026-12-17', DIA].sort(), 'novo'], 'o refeito vale; o de mais de MAX_DIAS sai');
  assert.deepStrictEqual(R.juntar(null, null, agora).dias, {});
  /* (10e2) o dia refeito sem a foto do espaço fica com a que tinha; com foto (mesmo null), vale a nova */
  const jj = R.juntar({ dias: { [DIA]: { dia: DIA, v: 1, espaco: { espalhados: 4 } }, '2026-12-17': { dia: '2026-12-17', espaco: null, espaco_erro: 'caiu' } } },
    { [DIA]: { dia: DIA, v: 2 }, '2026-12-17': { dia: '2026-12-17', espaco: { espalhados: 1 } }, '2026-12-16': { dia: '2026-12-16' } }, agora);
  assert.deepStrictEqual([jj.dias[DIA], jj.dias['2026-12-17'], jj.dias['2026-12-16']], [{ dia: DIA, v: 2, espaco: { espalhados: 4 } }, { dia: '2026-12-17', espaco: { espalhados: 1 } }, { dia: '2026-12-16' }]);
  const j3 = R.juntar({ dias: { [DIA]: { dia: DIA, espaco: null, espaco_erro: 'caiu' } } }, { [DIA]: { dia: DIA, v: 3 } }, agora);
  assert.deepStrictEqual(j3.dias[DIA], { dia: DIA, v: 3, espaco: null, espaco_erro: 'caiu' }, 'a foto que não saiu também fica (com o porquê)');
  const reg = (v, d, rp) => ({ visitas: { total: v }, descidas: d, reposicoes: { total: rp } });
  assert.strictEqual(R.texto({ ok: true, gravados: { [DIA]: reg(1, 1, 1), '2026-12-17': reg(10, 2, 0) }, faltou: [] }),
    'gravado: 2026-12-17 (10 visitas, 2 descidas, 0 reposições) · 2026-12-18 (1 visita, 1 descida, 1 reposição)');
  assert.strictEqual(R.texto({ ok: true, gravados: {}, faltou: [{ dia: '2026-12-17', motivo: 'não chega' }] }), 'nenhum dia gravado · ficou de fora: 2026-12-17 — não chega');
  assert.strictEqual(R.texto({ ok: false, erro: 'caiu' }), 'o resultado do dia não foi gravado: caiu');
  assert.strictEqual(R.texto({ ok: true, gravados: {}, faltou: [], espaco_erro: 'o espaço das posições não leu (x)' }), 'nenhum dia gravado · sem a foto do espaço: o espaço das posições não leu (x)');
  assert.strictEqual(R.texto(null), 'o resultado do dia não foi gravado: erro desconhecido'); }

console.log('ok — 📈 o resultado de cada dia: o dia de São Paulo; as visitas por zona; as descidas (a mesma lista na mesma aérea é uma; o Mover que tira do alto); as reposições pela cor; o guardado fora da sugestão e os motivos; as recontagens; o desfeito fora; os pedidos (o Full fora; sem conferidos, null); o dia sem o histórico inteiro de fora; o arquivo e a linha da madrugada');
