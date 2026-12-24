'use strict';
/* scripts/teste-galpao-abrir-caixa.js — ⬇️ A CAIXA ABERTA NA CASA (17/12/2026 — passo 8b1c do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   A reposição desce UMA caixa master da reserva e a ABRE na casa do produto: as peças dela entram soltas ali. Com a peça de produção
   (lib/galpao-estoque › abrirCaixa, arquivos temporários):
     A. a 📦 com código: as peças são as DA CAIXA (o registro, não a média); a de outro produto é recusada; a que não está ali, a que
        já saiu e a em branco, também; a posição de origem fica com as caixas que ficam (a última leva a posição); a etiqueta acaba
        (guardar e abrir de novo, recusados); o 🕘 Histórico; o envio repetido não abre duas vezes; o ↩️ Desfazer devolve tudo (a
        caixa volta a valer); a conta das caixas que não fecha, recusada;
     B. a casa: soma às soltas (o caso normal); a casa nova; a pendente fica pendente; a de caixas fechadas (D11) e a das caixas com
        código recusam;
     C. a master SEM código: uma caixa pelas peças por caixa (a posição continua de caixas inteiras); a posição das com código pede o
        bipe; a peça solta, a pendente e a sem as peças por caixa, recusadas; a trava da aprovação; o ↩️ Desfazer. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-abrir-caixa-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 17, 13, 0, 0);
const agora = () => (t += 1000);
const M = { l: 40, a: 30, p: 20 };
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const nao = (r, msg) => { assert.ok(r && r.ok === false, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };

const arq = path.join(dir, 'estoque.json');
const e = GE.criar({ arquivo: arq });
const gc = (cx, end, pecas, sku) => ok(e.guardarCaixa({ caixa: cx, endereco: end, de: '', conteudo: { sku: sku || 'P1', pecas, medida: M }, quem: 'ana', agora: agora() }));
/* o item como está gravado (o "não" respondido da 📦 não sai no ondeEsta: só o "sim") */
const loc = (end, sku) => { const d = JSON.parse(fs.readFileSync(arq, 'utf8')); return (d.itens[end] && d.itens[end][sku || 'P1']) || null; };
const so = (l) => (l ? [l.qtd, l.master === undefined ? 'pendente' : l.master, l.lpn || null, l.por_caixa || null, l.medida ? 'medida' : null] : null);

/* ═══ A — a 📦 com código ═══ */
gc('CXM-000001', 'B-05-03-01', 12); gc('CXM-000002', 'B-05-03-01', 10);
gc('CXM-000009', 'B-05-04-01', 8, 'P2');
ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 5, master: false, quem: 'ana', agora: agora() }));
const casa = (extra) => Object.assign({ de: 'B-05-03-01', para: 'A-01-01-01', sku: 'p1', caixa: 'cxm-000001', quem: 'lucas', agora: agora() }, extra || {});
/* as recusas antes de mexer em qualquer coisa */
let r = nao(e.abrirCaixa(casa({ caixa: 'CXM-000009' })));
assert.deepStrictEqual([r.outro_produto, r.erro], [true, 'CXM-000009 é de P2, não deste produto — bipe a caixa do produto da casa'], 'a caixa de outro produto');
assert.strictEqual(nao(e.abrirCaixa(casa({ de: 'B-05-04-01', caixa: 'CXM-000009' }))).outro_produto, true, 'mesmo onde ela está');
assert.strictEqual(nao(e.abrirCaixa(casa({ caixa: 'CXM-1' }))).erro, 'código de caixa inválido (é CXM- e 6 números)');
assert.strictEqual(nao(e.abrirCaixa(casa({ caixa: 'CXM-000077' }))).erro, 'CXM-000077 está em branco — não é uma caixa deste produto');
assert.strictEqual(nao(e.abrirCaixa(casa({ para: 'B-05-03-01' }))).erro, 'a caixa e a casa são a mesma posição');
assert.strictEqual(nao(e.abrirCaixa(casa({ para: '' }))).erro, 'falta a posição da caixa ou a casa');
assert.strictEqual(nao(e.abrirCaixa(casa({ sku: '' }))).ok, false);
assert.strictEqual(nao(e.abrirCaixa(casa({ envio: 'x y' }))).erro, 'envio inválido');
gc('CXM-000003', 'B-05-05-01', 6);
r = nao(e.abrirCaixa(casa({ caixa: 'CXM-000003' })));
assert.deepStrictEqual([r.mudou, r.erro], [true, 'CXM-000003 está em B-05-05-01 — não em B-05-03-01'], 'a caixa que não está ali');
assert.deepStrictEqual(nao(e.abrirCaixa(casa({ de: 'B-09-01-01' }))).erro, 'esse produto não está contado em B-09-01-01');
assert.deepStrictEqual([so(loc('B-05-03-01')), so(loc('A-01-01-01'))], [[22, true, ['CXM-000001', 'CXM-000002'], null, null], [5, false, null, null, null]], 'nada mudou');

/* ABRIR a CXM-000001 (12 peças — as DELA) na casa (5 soltas): a casa 17, soltas; a origem 10, com a CXM-000002 */
r = ok(e.abrirCaixa(casa({ envio: 'abr-0000000001' })));
assert.deepStrictEqual([r.de, r.para, r.pecas, r.caixa], [{ endereco: 'B-05-03-01', qtd: 10 }, { endereco: 'A-01-01-01', qtd: 17 }, 12, 'CXM-000001']);
assert.deepStrictEqual([so(loc('B-05-03-01')), so(loc('A-01-01-01'))], [[10, true, ['CXM-000002'], null, null], [17, false, null, null, null]], 'a casa soma às soltas; a origem com a que ficou');
const l1 = r.lancamento;
assert.deepStrictEqual([l1.tipo, l1.qtd, l1.motivo, l1.cxm, l1.celulas], ['mover', 12, '⬇️ reposição: 📦 caixa CXM-000001 aberta na casa', 'CXM-000001',
  [{ endereco: 'B-05-03-01', antes: 22, depois: 10 }, { endereco: 'A-01-01-01', antes: 5, depois: 17 }]], JSON.stringify(l1));
assert.ok(e.historico({}).linhas.some((x) => x.id === l1.id && x.motivo === l1.motivo), 'no 🕘 Histórico');
/* a caixa acabou: a etiqueta não vale mais */
const v1 = ok(e.verCaixa('CXM-000001')).caixa;
assert.deepStrictEqual([v1.endereco, v1.saiu.reposicao, v1.pecas, v1.sku], [null, { casa: 'A-01-01-01' }, 12, 'P1']);
r = nao(e.guardarCaixa({ caixa: 'CXM-000001', endereco: 'B-05-06-01', de: '', quem: 'ana', agora: agora() }));
assert.deepStrictEqual([r.saiu, r.erro], [true, 'CXM-000001 foi aberta na casa A-01-01-01 (⬇️ reposição) — esta etiqueta não vale mais: cole uma etiqueta nova na caixa']);
r = nao(e.abrirCaixa(casa()));
assert.deepStrictEqual([r.saiu, r.erro], [true, 'CXM-000001 já saiu (foi aberta na casa A-01-01-01) — esta etiqueta não vale mais']);
/* o mesmo envio de novo: o de antes, nada abre duas vezes; o envio num outro movimento, recusado */
r = ok(e.abrirCaixa(casa({ envio: 'abr-0000000001' })));
assert.deepStrictEqual([r.repetido, r.para, so(loc('A-01-01-01'))[0]], [true, { endereco: 'A-01-01-01', qtd: 17 }, 17]);
assert.strictEqual(nao(e.abrirCaixa(casa({ caixa: 'CXM-000002', envio: 'abr-0000000001' }))).erro, 'este envio já foi usado em outro movimento — atualize a tela e mova de novo');
/* ↩️ DESFAZER: as duas posições como estavam, e a caixa volta a valer (o registro de antes, sem o "saiu") */
const lista = ok(e.desfaziveisDe('lucas')).lista;
assert.deepStrictEqual([lista.length, lista[0].id, lista[0].motivo], [1, l1.id, '⬇️ reposição: 📦 caixa CXM-000001 aberta na casa']);
ok(e.desfazer({ quem: 'lucas', id: l1.id, agora: agora() }));
assert.deepStrictEqual([so(loc('B-05-03-01')), so(loc('A-01-01-01'))], [[22, true, ['CXM-000001', 'CXM-000002'], null, null], [5, false, null, null, null]]);
const v2 = ok(e.verCaixa('CXM-000001')).caixa;
assert.deepStrictEqual([v2.endereco, 'saiu' in v2, v2.pecas], ['B-05-03-01', false, 12]);
/* as duas: a última leva a posição (a reserva fica sem o produto) — a casa com as 22 + 5 */
ok(e.abrirCaixa(casa({ caixa: 'CXM-000002' })));
r = ok(e.abrirCaixa(casa()));
assert.deepStrictEqual([r.de, loc('B-05-03-01'), so(loc('A-01-01-01'))], [{ endereco: 'B-05-03-01', qtd: 0 }, null, [27, false, null, null, null]]);
assert.ok(ok(e.verCaixa('CXM-000002')).caixa.saiu && ok(e.verCaixa('CXM-000001')).caixa.saiu, 'as duas acabaram');
/* desfazer a última: só ela volta (a do outro lançamento do produto já não dá — o desfazer é do mais novo de cada produto) */
ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
assert.deepStrictEqual([so(loc('B-05-03-01')), so(loc('A-01-01-01'))], [[12, true, ['CXM-000001'], null, null], [15, false, null, null, null]]);
/* a conta das caixas que não fecha (o registro mexido por fora): recusada, nada muda */
{ gc('CXM-000004', 'B-05-03-01', 7); gc('CXM-000005', 'B-05-03-01', 7);
  const d2 = JSON.parse(fs.readFileSync(arq, 'utf8'));
  d2.lpn['CXM-000005'].pecas = 9;   /* (a posição contou 7; o registro diz 9) */
  fs.writeFileSync(arq, JSON.stringify(d2));
  r = nao(e.abrirCaixa(casa({ caixa: 'CXM-000004' })));
  assert.strictEqual(r.erro, 'a contagem das caixas de B-05-03-01 não fecha com as peças de cada uma — conte a posição de novo antes');
  d2.lpn['CXM-000005'].pecas = 7; fs.writeFileSync(arq, JSON.stringify(d2)); }

/* ═══ B — a casa ═══ */
/* a casa nova (sem o produto): nasce solta ("não", respondido) */
r = ok(e.abrirCaixa(casa({ caixa: 'CXM-000004', para: 'A-01-01-03' })));
assert.deepStrictEqual(so(loc('A-01-01-03')), [7, false, null, null, null]);
/* a casa pendente (contada antes da pergunta da 📦): fica pendente — a peça que chegou solta não responde pelas de lá */
ok(e.definir({ endereco: 'A-01-01-04', sku: 'P1', qtd: 3, quem: 'ana', agora: agora() }));
ok(e.abrirCaixa(casa({ caixa: 'CXM-000005', para: 'A-01-01-04' })));
assert.deepStrictEqual(so(loc('A-01-01-04')), [10, 'pendente', null, null, null]);
/* a casa de CAIXAS FECHADAS (D11: a caixa vai fechada, pelo ➡️ Mover) e a das caixas com código: recusam */
ok(e.definir({ endereco: 'D-01-01-01', sku: 'P1', qtd: 20, master: true, por_caixa: 10, medida: M, quem: 'ana', agora: agora() }));
assert.strictEqual(nao(e.abrirCaixa(casa({ para: 'D-01-01-01' }))).erro, 'D-01-01-01 é de 📦 caixa master fechada desse produto (a casa de caixas fechadas) — a caixa vai fechada, pelo ➡️ Mover');
r = nao(e.abrirCaixa(casa({ para: 'B-05-05-01' })));
assert.deepStrictEqual([r.com_codigo, r.erro], [true, 'em B-05-05-01 estão as caixas com código deste produto — a casa recebe as peças soltas']);
assert.deepStrictEqual(so(loc('B-05-03-01')), [12, true, ['CXM-000001'], null, null], 'nada saiu');

/* ═══ C — a master SEM código ═══ */
ok(e.definir({ endereco: 'B-06-01-01', sku: 'P3', qtd: 30, master: true, por_caixa: 10, medida: M, quem: 'ana', agora: agora() }));
ok(e.definir({ endereco: 'A-02-01-01', sku: 'P3', qtd: 2, master: false, quem: 'ana', agora: agora() }));
const sem = (extra) => Object.assign({ de: 'B-06-01-01', para: 'A-02-01-01', sku: 'P3', quem: 'lucas', agora: agora() }, extra || {});
r = ok(e.abrirCaixa(sem()));
assert.deepStrictEqual([r.pecas, r.caixa, r.lancamento.motivo, 'cxm' in r.lancamento], [10, null, '⬇️ reposição: 📦 caixa master aberta na casa', false]);
assert.deepStrictEqual([so(loc('B-06-01-01', 'P3')), so(loc('A-02-01-01', 'P3'))], [[20, true, null, 10, 'medida'], [12, false, null, null, null]], 'a reserva continua de caixas inteiras (com a medida); a casa, solta (sem a medida da caixa)');
ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
assert.deepStrictEqual([so(loc('B-06-01-01', 'P3')), so(loc('A-02-01-01', 'P3'))], [[30, true, null, 10, 'medida'], [2, false, null, null, null]], 'o ↩️ Desfazer');
/* a posição das caixas com código pede o bipe da caixa */
r = nao(e.abrirCaixa(casa({ caixa: null })));
assert.deepStrictEqual([r.com_codigo, r.erro], [true, 'em B-05-03-01 as peças de P1 estão nas 📦 caixas com código (CXM-000001) — bipe a etiqueta da caixa (CXM)']);
/* a peça solta, a pendente e a master sem as peças por caixa: recusadas */
assert.strictEqual(nao(e.abrirCaixa(sem({ de: 'A-02-01-01', para: 'A-02-01-02' }))).erro, 'em A-02-01-01 o produto não está em 📦 caixa master fechada — a reposição abre caixa fechada (a peça solta vai pelo ➡️ Mover)');
ok(e.definir({ endereco: 'B-06-02-01', sku: 'P3', qtd: 40, quem: 'ana', agora: agora() }));
assert.strictEqual(nao(e.abrirCaixa(sem({ de: 'B-06-02-01' }))).erro, 'em B-06-02-01 o produto não está em 📦 caixa master fechada — a reposição abre caixa fechada (a peça solta vai pelo ➡️ Mover)');
ok(e.definir({ endereco: 'B-06-03-01', sku: 'P3', qtd: 40, master: true, quem: 'ana', agora: agora() }));
assert.strictEqual(nao(e.abrirCaixa(sem({ de: 'B-06-03-01' }))).erro, 'não sei quantas peças tem cada caixa master em B-06-03-01 — responda na 🗃️ Caixa master pendente antes');
/* a master que não fecha uma caixa (o arquivo mexido por fora): recusada */
{ const d2 = JSON.parse(fs.readFileSync(arq, 'utf8'));
  d2.itens['B-06-04-01'] = { P3: Object.assign({}, d2.itens['B-06-01-01'].P3, { qtd: 5 }) };
  fs.writeFileSync(arq, JSON.stringify(d2));
  r = nao(e.abrirCaixa(sem({ de: 'B-06-04-01' })));
  assert.deepStrictEqual([r.mudou, r.erro], [true, 'em B-06-04-01 estão contados 5 — não fecha uma caixa de 10']); }
/* a trava da aprovação (o admin lançando o produto no Bling) */
assert.ok(e.travar('P3'));
assert.strictEqual(nao(e.abrirCaixa(sem())).travado, true);
e.soltar('P3');
ok(e.abrirCaixa(sem()));

/* ═══ 24/12 (6g4e — D22) a RESERVA COM SOLTAS junto das caixas (3 caixas de 10 + 2 soltas): desce UMA caixa fechada de cada vez (sem perguntar
   "caixas ou soltas?"), as soltas ficam onde estão; sem caixa fechada sobrando, a reposição não abre peça solta ═══ */
{ const forma = (end) => { const it = loc(end, 'PM'); return it ? [it.qtd, it.master, it.por_caixa, it.soltas] : null; };
  ok(e.definir({ endereco: 'M-01-03-01', sku: 'PM', qtd: 32, master: true, por_caixa: 10, soltas: 2, medida: M, quem: 'ana', agora: agora() }));
  ok(e.definir({ endereco: 'M-01-01-01', sku: 'PM', qtd: 5, master: false, quem: 'ana', agora: agora() }));
  const ab = (n) => e.abrirCaixa({ de: 'M-01-03-01', para: 'M-01-01-01', sku: 'PM', envio: 'abm-000000' + n, quem: 'lucas', agora: agora() });
  let r = ok(ab(1));
  assert.deepStrictEqual([r.pecas, forma('M-01-03-01'), forma('M-01-01-01').slice(0, 2)], [10, [22, true, 10, 2], [15, false]], 'uma caixa de 10 desceu; as 2 soltas ficaram na reserva');
  ok(ab(2)); ok(ab(3));
  assert.deepStrictEqual([forma('M-01-03-01').slice(0, 2), forma('M-01-01-01').slice(0, 2)], [[2, false], [35, false]], 'sem caixa fechada, a reserva fica de peça solta (as 2)');
  assert.ok(/não está em 📦 caixa master fechada/.test(nao(ab(4)).erro), 'peça solta não desce como caixa'); }

_fim = true;
console.log('ok — ⬇️ a caixa aberta na casa (8b1c): a com código pelas peças DELA (a de outro produto recusada; a etiqueta acaba; a origem com as que ficam), a master sem código pelas peças por caixa, a casa soma às soltas (nova, pendente; a de caixas fechadas e a das com código recusam), o 🕘 Histórico, o envio repetido e o ↩️ Desfazer');
