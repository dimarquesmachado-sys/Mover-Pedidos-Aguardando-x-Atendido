'use strict';
/* scripts/teste-galpao-soltas-mover.js — 23/12/2026 — O ➡️ MOVER DA POSIÇÃO COM CAIXAS FECHADAS E SOLTAS do produto (lib/galpao-estoque ›
   levar, num arquivo) — o passo 6g4a2 do docs/NORTE-ESTOQUE-INTELIGENTE.md (a decisão D22 do dono: "pede pra colocar junto sim, é
   melhor"). Quem move diz O QUE vai (`forma`: 'caixas' | 'soltas'); sem dizer, só vai tudo. O mover mantém a posição mista e nunca cria
   uma onde não havia NO ALTO (`junto: false`); embaixo, a solta junta (01/01/2027, GW07: scripts/teste-galpao-mover-solta-junto.js).
     A  a ORIGEM mista: uma parte sem dizer o que → recusa com o que a posição tem; as soltas (até as que há); as caixas (inteiras, até as
        que há); tudo, sem dizer → a posição inteira muda de lugar, igual;
     B  o que FICA na origem: saíram as soltas → só caixas; saíram todas as caixas → só peça solta ("não");
     C  o DESTINO: sem o produto, de peça solta, pendente, de caixas fechadas (a solta lá é recusada: criaria a mistura), misto (soma);
     D  o destino MISTO recebendo de uma origem de sempre: caixa inteira não mexe nas soltas; peça solta soma; outra capacidade, recusada;
     E  `forma` numa origem que não é mista (a tela está atrasada): recusa, nada muda; `forma` que não existe: recusa;
     F  o envio repetido: o mesmo movimento responde o de antes; o mesmo envio com outra `forma` é outro movimento (recusado);
     G  o ↩️ Desfazer volta as duas posições, com as soltas;
     H  a posição mista que não fecha (não se sabe quantas caixas há) não entra no mover, nem de origem nem de destino. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-soltas-mover: terminou sem chegar ao fim'); process.exitCode = 1; } });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'soltas-mover-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const arq = path.join(tmp, 'galpao-estoque.json'), e = GE.criar({ arquivo: arq });
let t = Date.parse('2026-12-23T12:00:00Z');
const agora = () => (t += 60000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
const nao = (r, re) => { assert.ok(r && r.ok === false && re.test(r.erro), JSON.stringify(r).slice(0, 300)); return r; };
const cru = (end, sku) => { const d = JSON.parse(fs.readFileSync(arq, 'utf8')); return (d.itens[end] && d.itens[end][GE.chaveSku(sku)]) || null; };
const item = (end, sku) => { const it = cru(end, sku); return it ? [it.qtd, it.master, it.por_caixa, it.soltas] : null; };
const conta = (end, sku, qtd, extra) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'lucas', agora: agora() }, extra || {})));
const mista = (end, sku) => conta(end, sku, 32, { master: true, por_caixa: 10, soltas: 2 });   /* (3 caixas de 10 + 2 soltas) */
const mv = (de, para, sku, qtd, forma, extra) => e.mover(Object.assign({ de, para, sku, quem: 'lucas', agora: agora() }, qtd == null ? {} : { qtd }, forma ? { forma } : {}, extra || {}));
const MED = { l: 40, a: 30, p: 20 };

/* ═══ A — a origem mista ═══ */
mista('A-02-01-01', 'LUM');
{ const antes = fs.readFileSync(arq, 'utf8');
  const r = nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 10), /^em A-02-01-01 este produto está em 3 📦 caixa\(s\) fechada\(s\) de 10 e 2 solta\(s\) — diga o que vai: caixas fechadas ou soltas \(ou mova tudo\)$/);
  assert.deepStrictEqual(r.tem, { caixas: 3, por_caixa: 10, soltas: 2 }, 'A — a recusa leva o que a posição tem (a tela pergunta com isso)');
  nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 3, 'soltas'), /^em A-02-01-01 são 2 solta\(s\) deste produto — não dá pra mover 3 soltas$/);
  nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 15, 'caixas'), /^15 peças não fecham caixas de 10 — caixa fechada se move inteira$/);
  nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 40, 'caixas'), /estão contados 32/);
  nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 32, 'caixas'), /^em A-02-01-01 são 3 📦 caixa\(s\) fechada\(s\) \(30 peças\) — não dá pra mover 32 em caixa$/);
  nao(mv('A-02-01-01', 'A-02-02-01', 'LUM', 10, 'tudo'), /^diga o que vai: as 📦 caixas fechadas ou as peças soltas$/);
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'nenhuma recusa grava'); }
/* as soltas passam de uma caixa (3 caixas de 10 + 12 soltas): 40 "em caixa" fecha em caixas de 10, mas são só 3 caixas fechadas */
{ conta('A-04-01-01', 'LUM', 42, { master: true, por_caixa: 10, soltas: 12 });
  nao(mv('A-04-01-01', 'A-04-02-01', 'LUM', 40, 'caixas'), /^em A-04-01-01 são 3 📦 caixa\(s\) fechada\(s\) \(30 peças\) — não dá pra mover 40 em caixa$/);
  assert.deepStrictEqual(item('A-04-01-01', 'LUM'), [42, true, 10, 12]);
  ok(mv('A-04-01-01', 'A-04-02-01', 'LUM', 10, 'soltas'));
  assert.deepStrictEqual([item('A-04-01-01', 'LUM'), item('A-04-02-01', 'LUM')], [[32, true, 10, 2], [10, false, undefined, undefined]], 'dez SOLTAS (não a caixa de 10): chegam como peça solta, sem a marca'); }
/* as soltas: chegam como peça solta; na origem ficam só as caixas */
{ const r = ok(mv('A-02-01-01', 'A-02-02-01', 'LUM', 2, 'soltas'));
  assert.deepStrictEqual([r.de.qtd, r.para.qtd], [30, 2]);
  assert.deepStrictEqual([item('A-02-01-01', 'LUM'), item('A-02-02-01', 'LUM')], [[30, true, 10, undefined], [2, false, undefined, undefined]], 'B — saíram as soltas: a origem só de caixas (sem `soltas`); o destino, peça solta');
  assert.ok(!Object.prototype.hasOwnProperty.call(cru('A-02-01-01', 'LUM'), 'soltas'), 'o campo sai (não fica 0)'); }
/* uma parte das soltas: a origem continua mista */
{ conta('A-02-01-01', 'LUM', 35, { master: true, por_caixa: 10, soltas: 5, medida: MED });
  ok(mv('A-02-01-01', 'A-02-02-01', 'LUM', 2, 'soltas'));
  assert.deepStrictEqual([item('A-02-01-01', 'LUM'), item('A-02-02-01', 'LUM')], [[33, true, 10, 3], [4, false, undefined, undefined]], 'parte das soltas: a origem continua com as caixas e as que restaram');
  /* as caixas: a marca (e a medida) vão com elas; as soltas ficam */
  ok(mv('A-02-01-01', 'A-02-03-01', 'LUM', 20, 'caixas'));
  assert.deepStrictEqual([item('A-02-01-01', 'LUM'), item('A-02-03-01', 'LUM'), cru('A-02-03-01', 'LUM').medida], [[13, true, 10, 3], [20, true, 10, undefined], MED], 'as caixas levam a marca e a 📏, sem as soltas; a origem fica com 1 caixa + 3 soltas');
  /* a última caixa sai: a origem vira de peça solta */
  ok(mv('A-02-01-01', 'A-02-03-01', 'LUM', 10, 'caixas'));
  assert.deepStrictEqual([item('A-02-01-01', 'LUM'), item('A-02-03-01', 'LUM'), cru('A-02-01-01', 'LUM').medida], [[3, false, undefined, undefined], [30, true, 10, undefined], undefined], 'B — saíram todas as caixas: a origem é de peça solta ("não"), sem peças por caixa nem 📏'); }
/* tudo, sem dizer: a posição inteira muda de lugar, igual */
{ conta('B-02-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2, medida: MED });
  ok(mv('B-02-01-01', 'B-02-02-01', 'LUM'));
  assert.deepStrictEqual([item('B-02-01-01', 'LUM'), item('B-02-02-01', 'LUM'), cru('B-02-02-01', 'LUM').medida], [null, [32, true, 10, 2], MED], 'A — tudo: a posição mista inteira no destino sem o produto, com a marca, a 📏 e as soltas');
  ok(mv('B-02-02-01', 'B-02-01-01', 'LUM', 32));
  assert.deepStrictEqual(item('B-02-01-01', 'LUM'), [32, true, 10, 2], 'tudo, com a quantidade inteira dita'); }

/* ═══ C — o destino ═══ */
/* de caixas fechadas (sem soltas): a solta que chegaria lá criaria a mistura — recusado (o 6g4d); as caixas entram */
{ conta('B-04-01-01', 'LUM', 20, { master: true, por_caixa: 10, medida: MED });
  const antes = fs.readFileSync(arq, 'utf8');
  nao(mv('B-02-01-01', 'B-04-01-01', 'LUM', 2, 'soltas', { junto: false }), /^B-04-01-01 é de 📦 caixa fechada deste produto e fica no alto: peça solta fica embaixo, fácil de pegar$/);
  nao(mv('B-02-01-01', 'B-04-01-01', 'LUM', null, null, { junto: false }), /^B-04-01-01 é de 📦 caixa fechada deste produto e fica no alto: peça solta fica embaixo, fácil de pegar — leve só as caixas fechadas pra lá$/);
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'C — a recusa não grava');
  ok(mv('B-02-01-01', 'B-04-01-01', 'LUM', 10, 'caixas'));
  assert.deepStrictEqual([item('B-02-01-01', 'LUM'), item('B-04-01-01', 'LUM')], [[22, true, 10, 2], [30, true, 10, undefined]], 'as caixas entram na posição de caixas (sem soltas lá)'); }
/* de peça solta: as caixas que chegam lá viram peça solta (a regra de sempre); as soltas somam */
{ conta('B-06-01-01', 'LUM', 4, { master: false });
  ok(mv('B-02-01-01', 'B-06-01-01', 'LUM', 1, 'soltas'));
  assert.deepStrictEqual([item('B-02-01-01', 'LUM'), item('B-06-01-01', 'LUM')], [[21, true, 10, 1], [5, false, undefined, undefined]], 'C — a solta na posição de peça solta');
  ok(mv('B-02-01-01', 'B-06-01-01', 'LUM', 10, 'caixas'));
  assert.deepStrictEqual([item('B-02-01-01', 'LUM'), item('B-06-01-01', 'LUM')], [[11, true, 10, 1], [15, false, undefined, undefined]], 'a caixa na posição de peça solta: lá é tudo solto, como sempre (sem `soltas`)');
  ok(mv('B-02-01-01', 'B-06-01-01', 'LUM'));
  assert.deepStrictEqual([item('B-02-01-01', 'LUM'), item('B-06-01-01', 'LUM')], [null, [26, false, undefined, undefined]], 'tudo pra posição de peça solta: tudo solto'); }
/* misto → misto: as caixas somam às caixas, as soltas às soltas */
{ mista('C-01-01-01', 'LUM'); conta('C-01-02-01', 'LUM', 14, { master: true, por_caixa: 10, soltas: 4 });
  ok(mv('C-01-01-01', 'C-01-02-01', 'LUM', 1, 'soltas'));
  assert.deepStrictEqual([item('C-01-01-01', 'LUM'), item('C-01-02-01', 'LUM')], [[31, true, 10, 1], [15, true, 10, 5]], 'C — a solta no destino misto soma às soltas de lá (a marca fica)');
  ok(mv('C-01-01-01', 'C-01-02-01', 'LUM', 20, 'caixas'));
  assert.deepStrictEqual([item('C-01-01-01', 'LUM'), item('C-01-02-01', 'LUM')], [[11, true, 10, 1], [35, true, 10, 5]], 'as caixas no destino misto: as soltas de lá não mudam');
  ok(mv('C-01-01-01', 'C-01-02-01', 'LUM'));
  assert.deepStrictEqual([item('C-01-01-01', 'LUM'), item('C-01-02-01', 'LUM')], [null, [46, true, 10, 6]], 'tudo: 1 caixa + 1 solta chegam — 4 caixas + 6 soltas'); }

/* ═══ D — o destino misto recebendo de uma origem de sempre ═══ */
{ conta('C-03-01-01', 'LUM', 20, { master: true, por_caixa: 10 }); conta('C-03-02-01', 'LUM', 3, { master: false }); conta('C-03-03-01', 'LUM', 24, { master: true, por_caixa: 12 });
  ok(mv('C-03-01-01', 'C-01-02-01', 'LUM', 10));
  assert.deepStrictEqual(item('C-01-02-01', 'LUM'), [56, true, 10, 6], 'D — a caixa inteira que chega não mexe nas soltas');
  ok(mv('C-03-02-01', 'C-01-02-01', 'LUM', 2));
  assert.deepStrictEqual([item('C-03-02-01', 'LUM'), item('C-01-02-01', 'LUM')], [[1, false, undefined, undefined], [58, true, 10, 8]], 'a peça solta que chega soma às soltas (a marca das caixas fica)');
  /* a caixa aberta da origem de caixas (3 de uma caixa de 10): chegam soltas; na origem, a regra de sempre ("não") */
  ok(mv('C-03-01-01', 'C-01-02-01', 'LUM', 3));
  assert.deepStrictEqual([item('C-03-01-01', 'LUM'), item('C-01-02-01', 'LUM')], [[7, false, undefined, undefined], [61, true, 10, 11]], 'a meia caixa chega como soltas');
  nao(mv('C-03-03-01', 'C-01-02-01', 'LUM', 12), /cada capacidade numa posição/);
  assert.deepStrictEqual(item('C-01-02-01', 'LUM'), [61, true, 10, 11]); }

/* ═══ E — a `forma` numa origem que não é mista ═══ */
{ conta('D-02-01-01', 'LUM', 20, { master: true, por_caixa: 10 });
  const antes = fs.readFileSync(arq, 'utf8');
  nao(mv('D-02-01-01', 'D-02-02-01', 'LUM', 10, 'caixas'), /^em D-02-01-01 este produto não está mais em 📦 caixas fechadas e soltas juntas — atualize a tela e mova de novo$/);
  nao(mv('D-02-01-01', 'D-02-02-01', 'LUM', 2, 'soltas'), /não está mais em 📦 caixas fechadas e soltas juntas/);
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'E — nada muda'); }

/* ═══ F — o envio repetido ═══ */
{ mista('D-04-01-01', 'LUM');
  const env = 'solmov-0000001';
  const r1 = ok(mv('D-04-01-01', 'D-04-02-01', 'LUM', 10, 'caixas', { envio: env }));
  const r2 = ok(mv('D-04-01-01', 'D-04-02-01', 'LUM', 10, 'caixas', { envio: env }));
  assert.deepStrictEqual([r2.repetido, r2.de.qtd, r1.de.qtd, item('D-04-01-01', 'LUM')], [true, 22, 22, [22, true, 10, 2]], 'F — o mesmo envio não move de novo');
  assert.ok(ok(e.moverJaFeito({ de: 'D-04-01-01', para: 'D-04-02-01', sku: 'LUM', qtd: 10, forma: 'caixas', envio: env })).repetido, 'a pergunta de antes (moverJaFeito) reconhece o movimento com a forma');
  nao(mv('D-04-01-01', 'D-04-02-01', 'LUM', 10, 'soltas', { envio: env }), /este envio já foi usado em outro movimento/);
  assert.deepStrictEqual(item('D-04-01-01', 'LUM'), [22, true, 10, 2]); }

/* ═══ G — o ↩️ Desfazer ═══ */
{ mista('D-06-01-01', 'LUM'); conta('D-06-02-01', 'LUM', 14, { master: true, por_caixa: 10, soltas: 4 });
  const r = ok(mv('D-06-01-01', 'D-06-02-01', 'LUM', 2, 'soltas'));
  assert.deepStrictEqual([item('D-06-01-01', 'LUM'), item('D-06-02-01', 'LUM')], [[30, true, 10, undefined], [16, true, 10, 6]]);
  ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
  assert.deepStrictEqual([item('D-06-01-01', 'LUM'), item('D-06-02-01', 'LUM')], [[32, true, 10, 2], [14, true, 10, 4]], 'G — o ↩️ Desfazer volta as duas posições, com as soltas de antes'); }

/* ═══ H — a posição mista que NÃO FECHA (arquivo mexido à mão: 33 peças, caixas de 10, 2 soltas): não se sabe quantas caixas há — não move
   dela nem pra ela, até contarem de novo ═══ */
{ conta('E-02-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2 }); conta('E-02-02-01', 'LUM', 20, { master: true, por_caixa: 10 });
  const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  d.itens['E-02-01-01'][GE.chaveSku('LUM')].qtd = 33;
  fs.writeFileSync(arq, JSON.stringify(d));
  const antes = fs.readFileSync(arq, 'utf8');
  nao(mv('E-02-01-01', 'E-02-03-01', 'LUM'), /^em E-02-01-01 as caixas e as soltas deste produto não fecham — conte a posição de novo \(✏️\) antes de mover$/);
  nao(mv('E-02-01-01', 'E-02-03-01', 'LUM', 2, 'soltas'), /não fecham — conte a posição de novo/);
  nao(mv('E-02-02-01', 'E-02-01-01', 'LUM', 10), /^em E-02-01-01 as caixas e as soltas deste produto não fecham — conte a posição de novo \(✏️\) antes de mover pra lá$/);
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'H — nada muda'); }

/* ═══ H — (24/12, 6g4e) o 🕘 Histórico diz o que foi: a linha do mover leva a `forma`, e a frase e o título dizem ═══ */
{ const INV = require('../lib/checkout/painel/inventario-galpao');
  mista('H-01-01-01', 'HIS');
  const rc = ok(mv('H-01-01-01', 'H-01-02-01', 'HIS', 10, 'caixas')), rs = ok(mv('H-01-01-01', 'H-01-03-01', 'HIS', 2, 'soltas'));
  assert.deepStrictEqual([rc.lancamento.forma, rs.lancamento.forma], ['caixas', 'soltas'], 'a resposta do mover leva a forma');
  const hs = e.historico({ limite: 2 }).linhas;
  assert.deepStrictEqual(hs.map((l) => [l.tipo, l.qtd, l.forma]), [['mover', 2, 'soltas'], ['mover', 10, 'caixas']], 'e a linha do histórico');
  assert.deepStrictEqual([INV.fraseLancamento(rc.lancamento), INV.fraseLancamento(rs.lancamento)],
    ['➡️ Mover 10 (📦 em caixa fechada) de HIS: H-01-01-01 → H-01-02-01', '➡️ Mover 2 (🧩 soltas) de HIS: H-01-01-01 → H-01-03-01']);
  { const h = INV.historicoHtml(hs, {});
    assert.ok(h.includes('<span class="hi-tipo">➡️ Mover 2 un. (🧩 soltas)</span>') && h.includes('<span class="hi-tipo">➡️ Mover 10 un. (📦 em caixa fechada)</span>'), 'o título da linha do 🕘 Histórico diz o que foi: ' + h.slice(0, 400)); }
  /* o mover de sempre (a posição que não é mista): sem a forma, a frase de sempre */
  conta('H-02-01-01', 'HIS2', 7, { master: false });
  const r0 = ok(mv('H-02-01-01', 'H-02-02-01', 'HIS2', 3));
  assert.deepStrictEqual(['forma' in r0.lancamento, INV.fraseLancamento(r0.lancamento)], [false, '➡️ Mover 3 de HIS2: H-02-01-01 → H-02-02-01']); }

_fim = true;
console.log('ok — ➡️ o mover da posição com caixas fechadas e soltas: diz o que vai (caixas ou soltas), mantém a posição mista e não cria uma no alto');
