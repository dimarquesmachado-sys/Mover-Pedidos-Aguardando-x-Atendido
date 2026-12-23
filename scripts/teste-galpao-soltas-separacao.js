'use strict';
/* scripts/teste-galpao-soltas-separacao.js — 23/12/2026 — A LISTA DE SEPARAÇÃO NA POSIÇÃO COM 📦 CAIXAS FECHADAS E SOLTAS do produto
   (lib/galpao-separacao + lib/galpao-estoque, em arquivos temporários; a tela pela função de produção) — o passo 6g4c do
   docs/NORTE-ESTOQUE-INTELIGENTE.md (D22 — o dono: "pede pra colocar junto sim, é melhor"; 05/12: "a separação tira primeiro da unidade
   solta").
     A  o ACEITE do norte: 3 peças numa posição com 3 caixas de 10 + 2 soltas → a lista manda 2 soltas + 1 de uma caixa aberta; ficam 2
        caixas + 9 soltas, com a marca — e NADA fica "caixa aberta esperando fechar" (a lista conclui);
     B  só as soltas cobrem: a lista manda só elas ("não abra caixa"), a posição continua de caixas, sem caixa aberta;
     C  a solta não cobre: as caixas inteiras que cabem, a solta no resto (o dono, 05/12: "pegar 1 cxa fechada + 2 soltas"); a contagem
        tira o que a LISTA mandou (a caixa inteira é caixa: 3 caixas + 25 soltas, 30 pedidas → saem as 3 caixas, ficam as 25 soltas);
     D  bipes em partes (a caixa primeiro, a solta depois, e ao contrário): nunca uma caixa aberta falsa;
     E  duas listas na mesma posição: a 2ª não conta com as soltas que a 1ª reservou;
     F  o bipe em andamento que não terminou (o acerto) dá no mesmo;
     G  sem soltas, NADA muda: a caixa aberta na posição só de caixas continua esperando fechar;
     H  a tela (caixaTxt, a função de produção): "🧩 2 soltas + 📦 …" e "(não abra caixa)". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-soltas-separacao: terminou sem chegar ao fim'); process.exitCode = 1; } });
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soltas-sep-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');
let t = Date.UTC(2026, 11, 23, 13, 0, 0), n = 0;
const agora = () => (t += 1000);
const envio = () => 'bip-sol-' + String(++n).padStart(6, '0');
const M = { l: 40, a: 30, p: 20 };
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const novo = (nome) => {
  const e = GE.criar({ arquivo: path.join(dir, nome + '-estoque.json') }), s = GS.criar({ arquivo: path.join(dir, nome + '-separacao.json'), estoque: e, ehDefeito: () => false });
  const conta = (end, qtd, extra) => ok(e.definir(Object.assign({ endereco: end, sku: 'P1', qtd, quem: 'ana', agora: agora() }, extra || {})));
  const mista = (end, caixas, soltas) => conta(end, caixas * 10 + soltas, { master: true, por_caixa: 10, medida: M, soltas });
  const item = (end) => { const d = JSON.parse(fs.readFileSync(path.join(dir, nome + '-estoque.json'), 'utf8')), it = d.itens[end] && d.itens[end][GE.chaveSku('P1')]; return it ? [it.qtd, it.master, it.por_caixa, it.soltas] : null; };   /* (o item como está no arquivo) */
  const lista = (id, q, quem) => ok(s.criarLista({ pedidos: [{ id, numero: 'N' + id, marketplace: 'ml', itens: [{ sku: 'P1', qtd: q }] }], quem: quem || 'lu', agora: agora() })).lista;
  const bip = (L, end, q, extra) => s.bipar(Object.assign({ id: L.id, sku: 'P1', endereco: end, qtd: q, quem: 'lu', agora: agora(), envio: envio() }, extra || {}));
  return { e, s, conta, mista, item, lista, bip };
};
const plano = (L) => L.linhas[0].pegar.map((p) => [p.endereco, p.qtd, p.por_caixa, p.soltas, p.soltas_resta, p.caixa_aberta ? 'ABERTA' : undefined]);

/* ═══ A — o aceite do norte ═══ */
{ const x = novo('a'); x.mista('B-01-01-01', 3, 2);
  let L = x.lista(1, 3);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 3, 10, 2, 2, undefined]], 'A — 3 peças: 2 soltas + 1 de uma caixa (a mesma posição, uma parada)');
  const r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.mista, r.lista.aberta, r.lista.caixas_abertas, plano(r.lista)], [[29, true, 10, 9], true, false, 0, [['B-01-01-01', 3, 10, 2, undefined, undefined]]],
    'ficam 2 caixas + 9 soltas, com a marca; nenhuma caixa aberta esperando — a lista conclui'); }

/* ═══ B — só as soltas ═══ */
{ const x = novo('b'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 2);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 2, undefined, 2, 2, undefined]], 'B — as soltas cobrem: só elas (a posição da lista nem é de caixa)');
  const r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[30, true, 10, undefined], false, 0], 'as 3 caixas continuam fechadas, sem `soltas`'); }
/* a solta de OUTRA posição e a daqui: a que tem menos primeiro, como sempre */
{ const x = novo('b2'); x.mista('B-01-01-01', 3, 2); x.conta('A-01-01-01', 5, { master: false });
  assert.deepStrictEqual(plano(x.lista(1, 6)), [['B-01-01-01', 2, undefined, 2, 2, undefined], ['A-01-01-01', 4, undefined, undefined, undefined, undefined]], 'as soltas somadas cobrem (2 + 5): nenhuma caixa aberta'); }

/* ═══ C — a solta não cobre: as caixas inteiras que cabem, a solta no resto ═══ */
{ const x = novo('c'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 12);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 12, 10, 2, 2, undefined]], 'C — 12: 1 caixa fechada + 2 soltas');
  const r = ok(x.bip(L, 'B-01-01-01', 12));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[20, true, 10, undefined], false, 0], 'ficam 2 caixas fechadas'); }
{ const x = novo('c2'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 10);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 10, 10, undefined, undefined, undefined]], '10: a caixa inteira (as soltas ficam)');
  const r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[22, true, 10, 2], false, 0], 'ficam 2 caixas + as 2 soltas'); }
/* a contagem tira o que a LISTA mandou: 3 caixas + 25 soltas, 30 pedidas → as 3 caixas inteiras; ficam as 25 soltas (posição de solta) */
{ const x = novo('c3'); x.mista('B-01-01-01', 3, 25);
  const L = x.lista(1, 30);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 30, 10, undefined, undefined, undefined]], '30 com 25 soltas: as 3 caixas inteiras (a solta não cobre)');
  const r = ok(x.bip(L, 'B-01-01-01', 30));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[25, false, undefined, undefined], false, 0], 'saíram as CAIXAS: ficam as 25 soltas, sem a marca (não "2 caixas + 5 soltas")'); }

/* mais do que a posição tem (1 caixa + 2 soltas = 12, pedidas 14): as 12 dali (as soltas não contam duas vezes) e 2 sem posição */
{ const x = novo('c4'); x.mista('B-01-01-01', 1, 2);
  const L = x.lista(1, 14);
  assert.deepStrictEqual([plano(L), L.linhas[0].sem_posicao], [[['B-01-01-01', 12, 10, 2, 2, undefined]], 2], 'a posição inteira, e o que falta fica sem posição'); }

/* ═══ D — em partes ═══ */
{ const x = novo('d'); x.mista('B-01-01-01', 1, 2);   /* 1 caixa + 2 soltas = 12 */
  let L = x.lista(1, 12);
  /* a caixa primeiro (10), a solta depois (2): a lista manda as 2 soltas primeiro — o 1º bipe de 10 leva as 2 soltas e 8 da caixa na
     conta dela; sobram 2 (da caixa aberta, agora soltas): a posição vira de solta e a lista não espera caixa nenhuma */
  let r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.caixas_abertas, r.lista.aberta], [[2, false, undefined, undefined], 0, true]);
  r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.caixas_abertas, r.lista.aberta], [null, 0, false], 'D — 10 e depois 2: nenhuma caixa aberta falsa, a lista conclui'); }
{ const x = novo('d2'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 13);   /* 1 caixa + 2 soltas + 1 de uma aberta */
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 13, 10, 2, 2, undefined]]);
  let r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), plano(r.lista), r.lista.caixas_abertas], [[30, true, 10, undefined], [['B-01-01-01', 13, 10, 2, undefined, undefined]], 0], 'as 2 soltas primeiro: a posição fica só de caixas');
  r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.caixas_abertas], [[20, true, 10, undefined], 0], 'a caixa inteira');
  /* a última (1 de uma caixa aberta) é numa posição que JÁ NÃO tem soltas: a regra de sempre — a caixa aberta espera fechar */
  r = ok(x.bip(L, 'B-01-01-01', 1));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.mista, r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0][5]], [[19, false, undefined, undefined], undefined, 1, true, 'ABERTA'], 'sem soltas na hora: a caixa aberta de sempre (falta fechar)'); }

/* ═══ E — duas listas ═══ */
{ const x = novo('e'); x.mista('B-01-01-01', 3, 2);
  const L1 = x.lista(1, 2, 'lu'), L2 = x.lista(2, 3, 'bia');
  assert.deepStrictEqual([plano(L1), plano(L2)], [[['B-01-01-01', 2, undefined, 2, 2, undefined]], [['B-01-01-01', 3, 10, undefined, undefined, undefined]]], 'E — as 2 soltas são da 1ª; a 2ª abre caixa (não conta com as soltas reservadas)'); }

/* ═══ F — o bipe em andamento que não terminou ═══ */
{ const x = novo('f'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 3), env = envio();
  /* a contagem tira (como o bipar faria) e a lista fica com o em andamento: a próxima entrada acerta */
  ok(x.e.separar({ endereco: 'B-01-01-01', sku: 'P1', qtd: 3, quem: 'lu', envio: env, lista: L.id, agora: agora(), das_soltas: 2, defeito: false }));
  const arq = path.join(dir, 'f-separacao.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  d.listas[L.id].linhas[0].pegar[0].pendentes = [{ e: env, q: 3, quem: 'lu', em: new Date(t).toISOString() }];
  fs.writeFileSync(arq, JSON.stringify(d));
  const v = ok(x.s.ver({ id: L.id, agora: agora() })).lista;
  assert.deepStrictEqual([plano(v), v.aberta, v.caixas_abertas, x.item('B-01-01-01')], [[['B-01-01-01', 3, 10, 2, undefined, undefined]], false, 0, [29, true, 10, 9]], 'F — o acerto: pego, sem caixa aberta, a lista conclui'); }

/* ═══ G — sem soltas, nada muda ═══ */
{ const x = novo('g'); x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  const L = x.lista(1, 3);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 3, 10, undefined, undefined, undefined]]);
  const r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.mista, r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0][5]], [[27, false, undefined, undefined], undefined, 1, true, 'ABERTA'], 'G — a caixa aberta na posição só de caixas espera fechar, como sempre'); }
/* a contagem com `das_soltas` na posição sem soltas: ignorado (a regra de sempre) */
{ const x = novo('g2'); x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  ok(x.e.separar({ endereco: 'B-01-01-01', sku: 'P1', qtd: 10, quem: 'lu', agora: agora(), das_soltas: 5 }));
  assert.deepStrictEqual(x.item('B-01-01-01'), [20, true, 10, undefined]);
  /* e na mista: mais soltas pedidas do que há → as que há; mais caixa do que há → o resto das soltas */
  x.mista('C-01-01-01', 1, 4);
  ok(x.e.separar({ endereco: 'C-01-01-01', sku: 'P1', qtd: 6, quem: 'lu', agora: agora(), das_soltas: 9 }));   /* 4 soltas + 2 da caixa → sem caixa fechada: 8 soltas */
  assert.deepStrictEqual(x.item('C-01-01-01'), [8, false, undefined, undefined]);
  x.mista('D-01-01-01', 1, 4);
  ok(x.e.separar({ endereco: 'D-01-01-01', sku: 'P1', qtd: 12, quem: 'lu', agora: agora(), das_soltas: 0 }));   /* 10 da caixa (toda) + 2 soltas → ficam 2 soltas */
  assert.deepStrictEqual(x.item('D-01-01-01'), [2, false, undefined, undefined]); }

/* ═══ H — a tela ═══ */
{ const html = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/separar.html'), 'utf8');
  const i = html.indexOf('function caixaTxt(p){'), j = html.indexOf('\n}\n', i);
  assert.ok(i > 0 && j > i, 'a função caixaTxt está na tela');
  const caixaTxt = new Function(html.slice(i, j + 2) + '\nreturn caixaTxt;')();
  assert.deepStrictEqual([caixaTxt({ resta: 3, por_caixa: 10, soltas_resta: 2 }), caixaTxt({ resta: 12, por_caixa: 10, soltas_resta: 2 }), caixaTxt({ resta: 13, por_caixa: 10, soltas_resta: 2 }), caixaTxt({ resta: 2, soltas_resta: 2 }), caixaTxt({ resta: 1, por_caixa: 10, soltas_resta: 1 })],
    ['🧩 2 soltas + 📦 abrir 1 caixa de 10 e separar 1', '🧩 2 soltas + 📦 1 caixa fechada de 10', '🧩 2 soltas + 📦 1 fechada de 10 + abrir 1 e separar 1', '🧩 2 soltas (não abra caixa)', '🧩 1 solta (não abra caixa)'], 'H — a solta primeiro');
  assert.deepStrictEqual([caixaTxt({ resta: 3, por_caixa: 10 }), caixaTxt({ resta: 20, por_caixa: 10 }), caixaTxt({ resta: 2 }), caixaTxt({ resta: 0, por_caixa: 10, soltas_resta: 2 })], ['📦 abrir 1 caixa de 10 e separar 3', '📦 2 caixas fechadas de 10', '', ''], 'sem soltas: o texto de sempre'); }

_fim = true;
console.log('ok — 🧩+📦 a lista de separação na posição com caixas fechadas e soltas: a solta primeiro, as caixas inteiras que cabem, nenhuma caixa aberta falsa; sem soltas, nada muda');
