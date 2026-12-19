'use strict';
/* 19/12 — 🔢 A CONTAGEM CÍCLICA: A CONTA (passo 8b4a do docs/NORTE-ESTOQUE-INTELIGENTE.md), pela peça de produção
   (lib/galpao-ciclica › propor): pela classe (D9: A 30 dias, B 60, C 90; sem classe = B), pela recontagem que mudou o número
   (7 dias depois, se ninguém contou), a quase vazia (até 3 peças, sem contar há uma semana); a ordem (divergência, classe pelo atraso
   relativo, barata), o limite, a posição excluída (uma tarefa por posição) e a entrada torta. */
const assert = require('assert');
const C = require('../lib/galpao-ciclica');

const DIA = 86400000;
const AG = Date.UTC(2026, 11, 19, 12, 0, 0);
const dias = (n) => new Date(AG - n * DIA).toISOString();
const it = (sku, qtd, d) => ({ sku, qtd, contado_em: d === null ? null : dias(d) });
const curto = (r) => r.contar.map((t) => [t.codigo, t.motivo]);
/* o item com a marca da contagem que mudou o número (sem `m`: a marca é a da contagem dele) */
const dv = (sku, qtd, d, m) => Object.assign(it(sku, qtd, d), { divergiu_em: m === undefined ? dias(d) : m });

/* ═══ 1. pela classe (D9) ═══ */
{ const classes = { LUM: 'A', FITA: 'B', COLA: 'C' };
  const r = C.propor({ agora: AG, classes, posicoes: {
    'A-01': [it('LUM', 10, 30)], 'A-02': [it('LUM', 10, 29)],      /* (o A: 30 dias) */
    'B-01': [it('FITA', 10, 60)], 'B-02': [it('FITA', 10, 59)],    /* (o B: 60) */
    'C-01': [it('COLA', 10, 90)], 'C-02': [it('COLA', 10, 89)],    /* (o C: 90) */
  } });
  assert.deepStrictEqual(curto(r).sort(), [['A-01', 'classe'], ['B-01', 'classe'], ['C-01', 'classe']]);
  assert.deepStrictEqual(r.contar.find((t) => t.codigo === 'A-01'), { codigo: 'A-01', motivo: 'classe', classe: 'A', dias: 30, skus: ['LUM'], pecas: 10 });
  assert.deepStrictEqual(r.resumo, { divergencia: 0, classe: 3, barata: 0, total: 3 }); }
/* o sem classe (fora do giro, ou com classe torta) vale B */
{ const r = C.propor({ agora: AG, classes: { X: null, Y: 'Z' }, posicoes: { P1: [it('X', 9, 60)], P2: [it('Y', 9, 60)], P3: [it('W', 9, 60)], P4: [it('W', 9, 59)] } });
  assert.deepStrictEqual(r.contar.map((t) => [t.codigo, t.classe]).sort(), [['P1', 'B'], ['P2', 'B'], ['P3', 'B']]);
  assert.deepStrictEqual(C.propor({ agora: AG, posicoes: { P: [it('W', 9, 60)] } }).contar.length, 1, 'sem o giro: todos B'); }
/* a posição com vários produtos: vence pelo que vencer primeiro; a classe dela é a mais exigente */
{ const r = C.propor({ agora: AG, classes: { LUM: 'A', COLA: 'C' }, posicoes: { P: [it('COLA', 5, 10), it('LUM', 5, 31)], Q: [it('COLA', 5, 91), it('LUM', 5, 1)], S: [it('COLA', 5, 80), it('LUM', 5, 20)] } });
  /* (P: o A passou 1 dia de 30 — 3,3%; Q: o C passou 1 de 90 — 1,1%: a P primeiro) */
  assert.deepStrictEqual(r.contar.map((t) => [t.codigo, t.classe, t.dias, t.skus, t.pecas]), [['P', 'A', 31, ['COLA', 'LUM'], 10], ['Q', 'A', 91, ['COLA', 'LUM'], 10]]); }
/* a contagem sem data: nunca contada — vence */
{ const r = C.propor({ agora: AG, classes: { LUM: 'C' }, posicoes: { P: [it('LUM', 9, null)], Q: [{ sku: 'LUM', qtd: 9, contado_em: 'ontem' }], R: [{ sku: 'LUM', qtd: 9 }] } });
  assert.deepStrictEqual(r.contar.map((t) => [t.codigo, t.dias]), [['P', null], ['Q', null], ['R', null]]); }

/* ═══ 2. a contagem que mudou o número (a marca do item — divergiu_em): de novo 7 dias depois, se ninguém contou o produto ═══ */
{ const classes = { LUM: 'C', COLA: 'C' };
  const r = C.propor({ agora: AG, classes, posicoes: { P: [dv('LUM', 9, 7)], Q: [dv('LUM', 9, 6)], S: [dv('LUM', 9, 2, dias(9))], T: [dv('LUM', 9, 7, 'torta')] } });
  assert.deepStrictEqual(curto(r), [['P', 'divergencia']], 'a de 6 dias espera; a contada depois sai; a data torta não conta');
  assert.deepStrictEqual(r.resumo, { divergencia: 1, classe: 0, barata: 0, total: 1 });
  /* (a contagem do mesmo segundo é a própria divergência; contada um segundo e pouco depois: saiu) */
  const td = AG - 8 * DIA;
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { P: [{ sku: 'LUM', qtd: 9, divergiu_em: new Date(td).toISOString(), contado_em: new Date(td + 1000).toISOString() }] } })), [['P', 'divergencia']]);
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { P: [{ sku: 'LUM', qtd: 9, divergiu_em: new Date(td).toISOString(), contado_em: new Date(td + 1001).toISOString() }] } })), []);
  /* (sem a data da contagem: a marca vale) */
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { P: [{ sku: 'LUM', qtd: 9, divergiu_em: dias(8) }] } })), [['P', 'divergencia']]);
  /* cada produto com a marca dele: o OUTRO produto contado depois não tira */
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { P: [dv('LUM', 9, 8), it('COLA', 2, 1)] } })), [['P', 'divergencia']]);
  /* dois marcados na posição: vale a mais velha (a P, de 20 dias, antes da Q, de 10) */
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { Q: [dv('LUM', 9, 10)], P: [dv('LUM', 9, 8), dv('COLA', 9, 20)] } })), [['P', 'divergencia'], ['Q', 'divergencia']]);
  /* a divergência vem antes da classe, mesmo vencida */
  const r2 = C.propor({ agora: AG, classes: { LUM: 'A' }, posicoes: { P: [dv('LUM', 9, 40)] } });
  assert.deepStrictEqual([curto(r2), r2.resumo], [[['P', 'divergencia']], { divergencia: 1, classe: 0, barata: 0, total: 1 }]); }

/* ═══ 3. a barata: quase vazia (até 3 peças no total), sem contar há uma semana ═══ */
{ const classes = { LUM: 'C' };
  const r = C.propor({ agora: AG, classes, posicoes: { P: [it('LUM', 3, 7)], Q: [it('LUM', 4, 7)], R: [it('LUM', 3, 6)], S: [it('LUM', 1, 10), it('COLA', 2, 8)], T: [it('LUM', 1, 10), it('COLA', 1, 6)] } });
  assert.deepStrictEqual(curto(r), [['S', 'barata'], ['P', 'barata']], 'a mais antiga primeiro; 4 peças não; contada há 6 dias não');
  assert.deepStrictEqual(r.resumo, { divergencia: 0, classe: 0, barata: 2, total: 2 }); }

/* ═══ 4. a ordem e o limite ═══ */
{ const classes = { A1: 'A', B1: 'B', C1: 'C' };
  const r = C.propor({ agora: AG, classes, posicoes: {
    D1: [dv('C1', 9, 20)], D2: [dv('C1', 9, 10)],
    A: [it('A1', 9, 45)],      /* (50% atrasado) */
    B: [it('B1', 9, 120)],     /* (100% atrasado) */
    C: [it('C1', 9, 99)],      /* (10%) */
    X: [it('C1', 2, 30)], Y: [it('C1', 1, 40)],
  } });
  assert.deepStrictEqual(curto(r), [['D1', 'divergencia'], ['D2', 'divergencia'], ['B', 'classe'], ['A', 'classe'], ['C', 'classe'], ['Y', 'barata'], ['X', 'barata']]);
  const r2 = C.propor({ agora: AG, classes, limite: 3, posicoes: { D1: [dv('C1', 9, 20)], D2: [dv('C1', 9, 10)], A: [it('A1', 9, 45)], B: [it('B1', 9, 120)], X: [it('C1', 2, 30)] } });
  assert.deepStrictEqual([curto(r2), r2.resumo], [[['D1', 'divergencia'], ['D2', 'divergencia'], ['B', 'classe']], { divergencia: 2, classe: 2, barata: 1, total: 5 }], 'o resumo conta todas');
  /* o padrão: 10 */
  const muitas = {};
  for (let i = 0; i < 15; i++) muitas['P' + String(i).padStart(2, '0')] = [it('A1', 9, 31 + i)];
  const r3 = C.propor({ agora: AG, classes, posicoes: muitas });
  assert.deepStrictEqual([r3.contar.length, r3.contar[0].codigo, r3.contar[9].codigo, r3.resumo.total, C.LIMITE], [10, 'P14', 'P05', 15, 10]);
  for (const lim of [0, -1, 1.5, '3', null]) assert.strictEqual(C.propor({ agora: AG, classes, posicoes: muitas, limite: lim }).contar.length, 10, String(lim));
  /* o atraso é pelo TAMANHO do prazo: o A com 15 dias a mais (50%) antes do C com 20 a mais (22%) */
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { A: [it('A1', 9, 45)], C: [it('C1', 9, 110)] } })), [['A', 'classe'], ['C', 'classe']]);
  /* o empate: pela posição */
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { Z: [it('A1', 9, 40)], M: [it('A1', 9, 40)] } })), [['M', 'classe'], ['Z', 'classe']]);
  assert.deepStrictEqual(curto(C.propor({ agora: AG, classes, posicoes: { Z: [it('A1', 9, null)], M: [it('A1', 9, null)], K: [it('A1', 9, 40)] } })), [['M', 'classe'], ['Z', 'classe'], ['K', 'classe']], 'a nunca contada primeiro'); }

/* ═══ 5. a posição excluída (a que já tem o recontar do "não tem aqui") ═══ */
{ const p = { P: [it('LUM', 9, 100)], Q: [it('LUM', 9, 100)] };
  assert.deepStrictEqual(curto(C.propor({ agora: AG, posicoes: p, excluir: ['P'] })), [['Q', 'classe']]);
  assert.deepStrictEqual(curto(C.propor({ agora: AG, posicoes: p, excluir: new Set(['Q']) })), [['P', 'classe']]); }

/* ═══ 6. a entrada torta ═══ */
assert.deepStrictEqual(C.propor(undefined), { contar: [], resumo: { divergencia: 0, classe: 0, barata: 0, total: 0 } });
assert.deepStrictEqual(C.propor({ agora: 'x', posicoes: { P: [it('LUM', 9, 100)], Q: [it('LUM', 9, null)] } }).contar, [], 'sem a hora: nada (nem a sem data)');
assert.deepStrictEqual(curto(C.propor({ agora: AG, posicoes: { P: [null, { sku: '', qtd: 9 }, { sku: 'X', qtd: 0, contado_em: null }, { sku: 'Y', qtd: -2 }], Q: 'x', R: [] } })), []);
assert.deepStrictEqual(C.propor({ agora: AG, posicoes: { P: [null, it('LUM', 2, 100)] } }).contar[0].pecas, 2, 'o item torto não conta');
assert.deepStrictEqual([C.INTERVALO, C.SEM_CLASSE, C.DIVERGENCIA_DIAS, C.BARATA_PECAS, C.BARATA_DIAS], [{ A: 30, B: 60, C: 90 }, 'B', 7, 3, 7]);

/* ═══ 6b. (8b4c) o porquê, em palavras do galpão (o mesmo na 📋 fila e na ⬇️ reposição) ═══ */
assert.deepStrictEqual([
  C.porque({ motivo: 'divergencia', dias: 8 }), C.porque({ motivo: 'divergencia', dias: 1 }), C.porque({ motivo: 'barata', pecas: 1, dias: 0 }),
  C.porque({ motivo: 'barata', pecas: 3, dias: null }), C.porque({ motivo: 'classe', classe: 'C', dias: 95 }), C.porque({ motivo: 'classe', classe: 'B', dias: null }),
  C.porque({ motivo: 'classe', classe: 'X', dias: 2 })], [
  'a última contagem daqui mudou o número — conte de novo pra confirmar (contada há 8 dias)',
  'a última contagem daqui mudou o número — conte de novo pra confirmar (contada há 1 dia)',
  'quase vazia (1 peça): contar é rápido (contada hoje)',
  'quase vazia (3 peças): contar é rápido (sem data da última contagem)',
  'contagem de rotina: produto C (o C é a cada 90 dias), contada há 95 dias',
  'contagem de rotina: produto B (o B é a cada 60 dias), sem data da última contagem',
  'contagem de rotina: produto X (o X é a cada ? dias), contada há 2 dias']);
assert.strictEqual(typeof C.porque(undefined), 'string', 'a entrada torta não quebra');

/* ═══ 7. (8b4b) a fila que não se embaralha — o D21: contou uma, entra a próxima ═══ */
{ const t = (c) => ({ codigo: c, motivo: 'classe' });
  const M = (contar, fila, limite) => { const r = C.manter({ contar: contar.map(t), fila, limite }); return [r.contar.map((x) => x.codigo), r.fila]; };
  assert.deepStrictEqual(M(['A', 'B', 'C', 'D'], [], 2), [['A', 'B'], ['A', 'B']], 'sem fila: as primeiras da ordem');
  assert.deepStrictEqual(M(['N', 'A', 'B', 'C'], ['A', 'B'], 2), [['A', 'B'], ['A', 'B']], 'a nova mais urgente não toma a vaga de quem está na fila');
  assert.deepStrictEqual(M(['N', 'A', 'C'], ['A', 'B'], 2), [['N', 'A'], ['N', 'A']], 'B contada (não precisa mais): a vaga é da próxima da ordem — e a lista sai na ordem de agora');
  assert.deepStrictEqual(M(['A', 'B'], ['X', 'A', 'B', 'C'], 2), [['A', 'B'], ['A', 'B']], 'quem saiu da conta (contada, defeito, recontar) sai da fila');
  assert.deepStrictEqual(M(['C', 'B', 'A'], ['A', 'B', 'C'], 2), [['B', 'A'], ['B', 'A']], 'fila maior que o limite (o limite baixou): ficam as primeiras dela');
  assert.deepStrictEqual(M(['A', 'B', 'C'], ['A', 'A'], 3), [['A', 'B', 'C'], ['A', 'B', 'C']], 'repetida na fila conta uma vez');
  assert.strictEqual(C.manter({ contar: Array.from({ length: 12 }, (x, i) => t('P' + i)), fila: [] }).contar.length, C.LIMITE, 'sem limite: o LIMITE');
  assert.deepStrictEqual(C.manter(undefined), { contar: [], fila: [] });
  assert.deepStrictEqual(M(['A'], 'x', 2), [['A'], ['A']]);
  assert.deepStrictEqual(C.manter({ contar: [null, { codigo: '' }, t('A')], fila: [] }).fila, ['A'], 'a torta não entra'); }

/* ═══ 8. (8b4b) o arquivo da fila ═══ */
{ const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-ciclica-'));
  try {
    const arq = path.join(dir, 'sub', C.ARQUIVO);
    assert.deepStrictEqual(C.lerFila(arq), { ok: true, fila: [] }, 'sem o arquivo: fila vazia');
    assert.deepStrictEqual(C.gravarFila(arq, ['A-01', 'B-02'], '2026-12-19T12:00:00.000Z'), { ok: true });
    assert.deepStrictEqual(C.lerFila(arq), { ok: true, fila: ['A-01', 'B-02'] });
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(arq, 'utf8')).em, '2026-12-19T12:00:00.000Z');
    fs.writeFileSync(arq, '{estragado');
    const r = C.lerFila(arq);
    assert.deepStrictEqual([r.ok, r.fila, /estragado/.test(r.erro)], [false, [], true], 'estragado: o erro, e fila vazia (só reordena)');
    fs.writeFileSync(arq, JSON.stringify({ em: null, fila: 'x' }));
    assert.strictEqual(C.lerFila(arq).ok, false, 'sem a fila: estragado');
    fs.writeFileSync(arq, JSON.stringify({ fila: ['A', 3, null, '', 'B'] }));
    assert.deepStrictEqual(C.lerFila(arq).fila, ['A', 'B'], 'o código torto não entra');
    fs.mkdirSync(path.join(dir, 'pasta.json'));
    const g = C.gravarFila(path.join(dir, 'pasta.json'), ['A'], null);
    assert.deepStrictEqual([g.ok, /não gravou/.test(g.erro), fs.readdirSync(dir).filter((f) => /\.tmp-/.test(f))], [false, true, []], 'não gravou: o erro, e o temporário apagado');
    const l = C.lerFila(path.join(dir, 'pasta.json'));
    assert.deepStrictEqual([l.ok, /não consegui ler/.test(l.erro)], [false, true], 'não leu (não é o "não existe"): o erro');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); } }

console.log('ok — 🔢 a contagem cíclica, a conta: pela classe (A 30 dias, B 60, C 90; sem classe = B; a posição vence pelo primeiro produto), a recontagem que mudou o número (7 dias depois, se ninguém contou), a quase vazia (até 3 peças, uma semana sem contar); a ordem (divergência, classe pelo atraso relativo, barata), o limite de 10, a posição excluída e a entrada torta; (8b4b) a fila que não se embaralha (quem está fica até ser contada, a vaga é da próxima) e o arquivo dela');
