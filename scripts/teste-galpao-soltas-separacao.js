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
/* (01/01/2027, GPT GW05) a lista agora acerta a caixa da posição toda vez que é lida (acertarCaixas); quando a contagem não lê nessa hora, quem acerta é
   o próprio bipe (aposTirar, o de antes). Este teste roda DUAS vezes: como é hoje, e só com o bipe — a mesma resposta nas duas */
const SO_O_BIPE = process.env.SOLTAS_SO_O_BIPE === '1';
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const novo = (nome) => {
  const e = GE.criar({ arquivo: path.join(dir, nome + '-estoque.json') }), s = GS.criar({ arquivo: path.join(dir, nome + '-separacao.json'), estoque: SO_O_BIPE ? Object.assign({}, e, { ondeEstao: undefined }) : e, ehDefeito: () => false });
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
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.aberta, r.lista.caixas_abertas, plano(r.lista)], [[29, true, 10, 9], 'mista', false, 0, [['B-01-01-01', 3, 10, 2, undefined, undefined]]],
    'ficam 2 caixas + 9 soltas, com a marca; nenhuma caixa aberta esperando — a lista conclui'); }

/* ═══ B — só as soltas ═══ */
{ const x = novo('b'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 2);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 2, 10, 2, 2, undefined]], 'B — as soltas cobrem: só elas (a posição da lista continua de caixa: leva as peças por caixa)');
  const r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[30, true, 10, undefined], false, 0], 'as 3 caixas continuam fechadas, sem `soltas`'); }
/* a solta de OUTRA posição e a daqui: a que tem menos primeiro, como sempre */
{ const x = novo('b2'); x.mista('B-01-01-01', 3, 2); x.conta('A-01-01-01', 5, { master: false });
  assert.deepStrictEqual(plano(x.lista(1, 6)), [['B-01-01-01', 2, 10, 2, 2, undefined], ['A-01-01-01', 4, undefined, undefined, undefined, undefined]], 'as soltas somadas cobrem (2 + 5): nenhuma caixa aberta'); }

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
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0].slice(1, 3)], [[2, false, undefined, undefined], 0, true, [12, undefined]], 'não sobrou caixa fechada: a posição da lista deixa de ser de caixa (a tela não manda abrir caixa pras 2 que faltam)');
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
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0][5]], [[19, false, undefined, undefined], 'master', 1, true, 'ABERTA'], 'sem soltas na hora: a caixa aberta de sempre (falta fechar)'); }

/* ═══ E — duas listas ═══ */
{ const x = novo('e'); x.mista('B-01-01-01', 3, 2);
  const L1 = x.lista(1, 2, 'lu'), L2 = x.lista(2, 3, 'bia');
  assert.deepStrictEqual([plano(L1), plano(L2)], [[['B-01-01-01', 2, 10, 2, 2, undefined]], [['B-01-01-01', 3, 10, undefined, undefined, undefined]]], 'E — as 2 soltas são da 1ª; a 2ª abre caixa (não conta com as soltas reservadas)'); }

/* (Codex #1625) a CAIXA INTEIRA que outra lista reservou não gasta as soltas: 3 caixas + 2 soltas; a 1ª lista leva 10 (a caixa), a 2ª
   pede 22 → 2 caixas + as 2 soltas (não 22 "de caixa", abrindo a caixa da 1ª) */
{ const x = novo('e2'); x.mista('B-01-01-01', 3, 2);
  const L1 = x.lista(1, 10, 'lu'), L2 = x.lista(2, 22, 'bia');
  assert.deepStrictEqual([plano(L1), plano(L2)], [[['B-01-01-01', 10, 10, undefined, undefined, undefined]], [['B-01-01-01', 22, 10, 2, 2, undefined]]], 'a 2ª: 20 em caixa + as 2 soltas');
  let r = ok(x.s.bipar({ id: L2.id, sku: 'P1', endereco: 'B-01-01-01', qtd: 22, quem: 'bia', agora: agora(), envio: envio() }));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[10, true, 10, undefined], false, 0], 'fica a caixa fechada da 1ª lista');
  r = ok(x.bip(L1, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [null, false, 0]); }
/* (Codex #1625) o "NÃO TEM AQUI" leva embora as soltas que faltava pegar ali: a posição recontada e escolhida de novo não soma em dobro */
{ const x = novo('e3'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 3);
  let r = ok(x.s.naoTem({ id: L.id, endereco: 'B-01-01-01', sku: 'P1', quem: 'lu', agora: agora() }));
  assert.deepStrictEqual([plano(r.lista), r.lista.linhas[0].sem_posicao], [[['B-01-01-01', 3, 10, undefined, undefined, undefined]], 3], 'não tem aqui: as soltas da lista saem junto, o resto fica sem posição');
  x.mista('B-01-01-01', 3, 2);   /* (recontada, igual) */
  r = ok(x.s.realocar({ id: L.id, sku: 'P1', agora: agora() }));
  const p = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([p.endereco, p.qtd, p.falta, p.resta, p.soltas, p.soltas_resta], ['B-01-01-01', 6, 3, 3, 2, 2], 'de novo na mesma posição: 2 soltas (as que há), não 4');
  r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[29, true, 10, 9], false, 0]); }
/* (Codex #1625) a posição da lista que DEIXOU de ser de caixa e volta a ser: o que já saiu dali não vira caixa aberta. B: 1 caixa + 2
   soltas; A: 10 soltas. A lista de 12 manda 10 de A e as 2 soltas de B; pegas as 2 de B, o "não tem" em A manda as 10 pra caixa de B */
{ const x = novo('e4'); x.mista('B-01-01-01', 3, 2); x.conta('A-01-01-01', 10, { master: false });
  const L = x.lista(1, 12);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 2, 10, 2, 2, undefined], ['A-01-01-01', 10, undefined, undefined, undefined, undefined]]);
  let r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual(x.item('B-01-01-01'), [30, true, 10, undefined]);
  r = ok(x.s.naoTem({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', quem: 'lu', agora: agora() }));
  assert.deepStrictEqual(plano(r.lista).find((q) => q[0] === 'B-01-01-01').slice(0, 3), ['B-01-01-01', 12, 10], 'as 10 vão pra caixa de B');
  r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[20, true, 10, undefined], false, 0], 'saiu a caixa inteira: nenhuma caixa aberta inventada pelas 2 soltas de antes'); }
/* a posição da lista que NÃO era de caixa (peça solta) e passa a ser (recontada em caixas fechadas): o que já saiu dali não foi de caixa
   aberta — a conta começa dali. B: 5 soltas; A: 10 soltas. A lista de 12: 5 de B, 7 de A. Saem 2 de B; B é recontada (3 caixas de 10); o
   "não tem" em A manda as 7 pra B: faltam 10 em B — a caixa inteira */
{ const x = novo('e5'); x.conta('B-01-01-01', 5, { master: false }); x.conta('A-01-01-01', 10, { master: false });
  const L = x.lista(1, 12);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 5, undefined, undefined, undefined, undefined], ['A-01-01-01', 7, undefined, undefined, undefined, undefined]]);
  ok(x.bip(L, 'B-01-01-01', 2));
  x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  let r = ok(x.s.naoTem({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', quem: 'lu', agora: agora() }));
  const pb = r.lista.linhas[0].pegar.find((q) => q.endereco === 'B-01-01-01');
  assert.deepStrictEqual([pb.qtd, pb.por_caixa, pb.resta], [12, 10, 10], 'B passa a ser de caixa na lista, com 10 por pegar');
  r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[20, true, 10, undefined], false, 0], 'a caixa inteira de agora: as 2 de antes não viram caixa aberta'); }
/* o mesmo pelo CONTAR NA HORA (realocar): B tinha 5 soltas (a lista de 8: 5 dali e 3 fora do WMS); saem 2; B é recontada em caixas de 10 e
   o que faltava vai pra lá — as 6 que saem agora são de UMA caixa aberta (tirado: 6, não 8) */
{ const x = novo('e7'); x.conta('B-01-01-01', 5, { master: false });
  const L = x.lista(1, 8);
  assert.deepStrictEqual([plano(L), L.linhas[0].sem_posicao], [[['B-01-01-01', 5, undefined, undefined, undefined, undefined]], 3]);
  ok(x.bip(L, 'B-01-01-01', 2));
  x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  let r = ok(x.s.realocar({ id: L.id, sku: 'P1', agora: agora() }));
  r = ok(x.bip(L, 'B-01-01-01', 6));
  const pb = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([pb.qtd, pb.pegou, pb.caixa_aberta && pb.caixa_aberta.tirado, r.lista.caixas_abertas], [8, 8, 6, 1], 'a caixa aberta de verdade: 6 tiradas dela (as 2 soltas de antes não contam)'); }
/* a posição mista que não fecha (arquivo torto: 33 = caixas de 10 + 2 soltas): segue como caixa master de sempre (sem "soltas" na lista) */
{ const x = novo('e6'); x.mista('B-01-01-01', 3, 2);
  const arqE = path.join(dir, 'e6-estoque.json'), d = JSON.parse(fs.readFileSync(arqE, 'utf8'));
  d.itens['B-01-01-01'][GE.chaveSku('P1')].qtd = 33; fs.writeFileSync(arqE, JSON.stringify(d));
  assert.deepStrictEqual(plano(x.lista(1, 2)), [['B-01-01-01', 2, 10, undefined, undefined, undefined]], 'a que não fecha: sem soltas na lista'); }

/* (Codex #1625, 2ª) OUTRA LISTA TIROU AS CAIXAS antes: a posição já é de peça solta quando esta pega as soltas dela — nada de caixa aberta
   inventada. 3 caixas + 2 soltas; a lista A manda as 2 soltas, a B as 3 caixas (30); a B pega primeiro */
{ const x = novo('e8'); x.mista('B-01-01-01', 3, 2);
  const LA = x.lista(1, 2, 'lu'), LB = x.lista(2, 30, 'bia');
  assert.deepStrictEqual([plano(LA), plano(LB)], [[['B-01-01-01', 2, 10, 2, 2, undefined]], [['B-01-01-01', 30, 10, undefined, undefined, undefined]]]);
  let r = ok(x.s.bipar({ id: LB.id, sku: 'P1', endereco: 'B-01-01-01', qtd: 30, quem: 'bia', agora: agora(), envio: envio() }));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[2, false, undefined, undefined], false, 0], 'saíram as 3 caixas: ficam as 2 soltas');
  r = ok(x.bip(LA, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.aberta, r.lista.caixas_abertas], [null, 'solta', false, 0], 'as 2 soltas da lista A: nenhuma caixa aberta, a lista conclui'); }
/* (Codex #1625, 3ª) outra lista abriu a ÚLTIMA caixa: o que esta pega depois é tudo peça solta, também a parte que ela tinha planejado
   tirar de caixa. 3 caixas + 2 soltas; a lista A manda 3 (2 soltas + 1 de uma aberta), a B 29; a B pega primeiro — ficam 3 soltas */
{ const x = novo('e13'); x.mista('B-01-01-01', 3, 2);
  const LA = x.lista(1, 3, 'lu'), LB = x.lista(2, 29, 'bia');
  let r = ok(x.s.bipar({ id: LB.id, sku: 'P1', endereco: 'B-01-01-01', qtd: 29, quem: 'bia', agora: agora(), envio: envio() }));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[3, false, undefined, undefined], false, 0]);
  r = ok(x.bip(LA, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.aberta, r.lista.caixas_abertas], [null, 'solta', false, 0], 'as 3 eram soltas: nenhuma caixa aberta que esta lista não abriu'); }
/* (Codex #1625, 4ª) o mesmo, bipando só 1 das 3: as 2 que faltam são peça solta — a tela não manda pegar "1 solta e abrir uma caixa" */
{ const x = novo('e15'); x.mista('B-01-01-01', 3, 2);
  const LA = x.lista(1, 3, 'lu'), LB = x.lista(2, 29, 'bia');
  ok(x.s.bipar({ id: LB.id, sku: 'P1', endereco: 'B-01-01-01', qtd: 29, quem: 'bia', agora: agora(), envio: envio() }));
  let r = ok(x.bip(LA, 'B-01-01-01', 1));
  const p = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([x.item('B-01-01-01'), p.resta, p.por_caixa, p.soltas_resta, r.lista.caixas_abertas], [[2, false, undefined, undefined], 2, undefined, undefined, 0], 'faltam 2, peça solta: sem peças por caixa nem soltas "junto das caixas" na posição da lista');
  r = ok(x.bip(LA, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [null, false, 0]); }
/* (Codex #1625, 5ª) a posição que deixou de ser de caixa na lista e é RECONTADA em caixas fechadas no meio: o bipe seguinte abre caixa de
   verdade — a lista volta a contar, do que sai dali em diante. 1 caixa + 2 soltas, a lista de 12; bipadas 5 (ficam 7 soltas); recontada:
   2 caixas de 10; as 7 que faltam saem de UMA caixa aberta (tirado: 7 — as 5 de antes não contam), que espera fechar */
{ const x = novo('e16'); x.mista('B-01-01-01', 1, 2);
  const L = x.lista(1, 12);
  let r = ok(x.bip(L, 'B-01-01-01', 5));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.linhas[0].pegar[0].por_caixa], [[7, false, undefined, undefined], undefined]);
  x.conta('B-01-01-01', 20, { master: true, por_caixa: 10, medida: M });
  r = ok(x.bip(L, 'B-01-01-01', 7));
  const p = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.por_caixa_antes, p.por_caixa, p.caixa_aberta && p.caixa_aberta.tirado, r.lista.caixas_abertas, r.lista.aberta], [[13, false, undefined, undefined], 'master', 10, 10, 7, 1, true], 'abriu caixa de verdade: 7 tiradas dela, esperando fechar'); }
/* (Codex #1625, 6ª) a posição de peça solta recontada como MISTA no meio: a lista volta a tê-la como de caixa (a tela diz as caixas do que
   falta). 30 soltas, a lista de 23; bipada 1; recontada: 3 caixas de 10 + 2 soltas; bipadas 2 (as soltas); faltam 20: 2 caixas */
{ const x = novo('e18'); x.conta('B-01-01-01', 30, { master: false });
  const L = x.lista(1, 23);
  ok(x.bip(L, 'B-01-01-01', 1));
  x.mista('B-01-01-01', 3, 2);
  let r = ok(x.bip(L, 'B-01-01-01', 2));
  const p = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([r.forma, p.resta, p.por_caixa, p.soltas_resta, r.lista.caixas_abertas, x.item('B-01-01-01')], ['mista', 20, 10, undefined, 0, [30, true, 10, undefined]], 'a contagem levou 2 soltas (a solta primeiro: a lista não tinha plano de soltas); faltam 20, de caixa');
  r = ok(x.bip(L, 'B-01-01-01', 20));
  assert.deepStrictEqual([r.forma, r.lista.caixas_abertas, r.lista.aberta, x.item('B-01-01-01')], ['master', 0, false, [10, true, 10, undefined]], 'as 2 caixas inteiras: nenhuma caixa aberta (as 3 de antes ficam fora da conta)'); }
/* o mesmo na posição que a lista tinha como de peça solta desde o começo: 12 soltas, a lista de 12; bipadas 5; recontada em 2 caixas de
   10; as 7 que faltam saem de uma caixa aberta (tirado: 7, não 12 − 10) */
{ const x = novo('e17'); x.conta('B-01-01-01', 12, { master: false });
  const L = x.lista(1, 12);
  ok(x.bip(L, 'B-01-01-01', 5));
  x.conta('B-01-01-01', 20, { master: true, por_caixa: 10, medida: M });
  const r = ok(x.bip(L, 'B-01-01-01', 7)), p = r.lista.linhas[0].pegar[0];
  assert.deepStrictEqual([p.por_caixa, p.caixa_aberta && p.caixa_aberta.tirado, r.lista.caixas_abertas], [10, 7, 1], 'as 5 soltas de antes não entram na conta da caixa aberta'); }
/* e a caixa que ESTA lista abriu (a posição só de caixas) continua esperando fechar enquanto ela pega o resto dali, peça solta agora:
   3 caixas de 10, a lista de 12; bipadas 3 (abre a caixa), depois 9 — a conta de sempre: 12 tiradas, 2 além de uma caixa inteira */
{ const x = novo('e14'); x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  const L = x.lista(1, 12);
  let r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([r.forma, r.lista.linhas[0].pegar[0].caixa_aberta, x.item('B-01-01-01')], ['master', undefined, [27, false, undefined, undefined]], 'no meio: ainda falta pegar ali');
  r = ok(x.bip(L, 'B-01-01-01', 9));
  assert.deepStrictEqual([r.forma, r.lista.linhas[0].pegar[0].caixa_aberta.tirado, r.lista.caixas_abertas, r.lista.aberta], ['solta', 2, 1, true], 'a caixa que ela abriu continua na conta (como sempre: 12 tiradas → 2 de uma aberta)'); }
/* (Codex #1625, 2ª) O BIPE PARCIAL: as soltas que SOBRAM na posição depois dele entram no que falta — o próximo bipe não abre outra caixa.
   3 caixas + 2 soltas, a lista de 12 (1 caixa + 2 soltas); bipadas 10 primeiro: a conta leva as 2 soltas e 8 de uma caixa — ficam 2 caixas
   + 2 soltas; as 2 que faltam são SOLTAS */
{ const x = novo('e9'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 12);
  let r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), plano(r.lista), r.lista.caixas_abertas], [[22, true, 10, 2], [['B-01-01-01', 12, 10, 4, 2, undefined]], 0], 'faltam 2: as 2 soltas que ficaram (não abrir caixa)');
  r = ok(x.bip(L, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[20, true, 10, undefined], false, 0], 'ficam 2 caixas fechadas — igual a bipar as 12 de uma vez'); }
/* o bipe parcial que deixa soltas, mas o que falta é uma CAIXA INTEIRA: a lista manda a caixa (a regra de 05/12), não as soltas.
   3 caixas + 2 soltas, a lista de 13; bipadas 3 (2 soltas + 1 de uma caixa aberta → 2 caixas + 9 soltas); faltam 10: a caixa */
{ const x = novo('e10'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 13);
  let r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), plano(r.lista), r.lista.caixas_abertas], [[29, true, 10, 9], [['B-01-01-01', 13, 10, 2, undefined, undefined]], 0], 'faltam 10 e há 9 soltas: a solta não cobre — a caixa inteira');
  r = ok(x.bip(L, 'B-01-01-01', 10));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta, r.lista.caixas_abertas], [[19, true, 10, 9], false, 0], 'saiu a caixa: 1 caixa + 9 soltas'); }
/* as soltas que sobram são de OUTRA lista: esta não conta com elas. 3 caixas + 2 soltas; a lista A manda as 2 soltas; a B, 11 (1 caixa +
   1 de uma aberta); a B bipa 1 primeiro (de caixa: ficam 2 caixas + 9... a conta leva o que a lista mandou) e o que falta são 10: a caixa */
{ const x = novo('e11'); x.mista('B-01-01-01', 3, 2);
  const LA = x.lista(1, 2, 'lu'), LB = x.lista(2, 11, 'bia');
  assert.deepStrictEqual(plano(LB), [['B-01-01-01', 11, 10, undefined, undefined, undefined]]);
  let r = ok(x.s.bipar({ id: LB.id, sku: 'P1', endereco: 'B-01-01-01', qtd: 1, quem: 'bia', agora: agora(), envio: envio() }));
  assert.deepStrictEqual([x.item('B-01-01-01'), plano(r.lista)], [[31, true, 10, 11], [['B-01-01-01', 11, 10, undefined, undefined, undefined]]], 'abriu uma caixa (ficam 2 + 11 soltas); as 10 que faltam: a caixa inteira (9 soltas livres não cobrem — 2 são da lista A)');
  r = ok(x.bip(LA, 'B-01-01-01', 2));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.lista.aberta], [[29, true, 10, 9], false]); }
/* a posição que a lista planejou com soltas e que, na hora, é SÓ de caixas (alguém levou as soltas pelo ➡️ Mover): a contagem diz
   'master' — a caixa aberta de verdade espera fechar, e a lista não manda mais pegar solta ali */
{ const x = novo('e12'); x.mista('B-01-01-01', 3, 2);
  const L = x.lista(1, 3);
  ok(x.e.mover({ de: 'B-01-01-01', para: 'A-05-01-01', sku: 'P1', qtd: 2, forma: 'soltas', quem: 'ana', agora: agora() }));
  let r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0].slice(3)], [[27, false, undefined, undefined], 'master', 1, true, [undefined, undefined, 'ABERTA']], 'abriu caixa de verdade: espera fechar (as 3 tiradas dela)');
  assert.strictEqual(r.lista.linhas[0].pegar[0].caixa_aberta.tirado, 3); }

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

/* o bipe em andamento de ANTES desta regra (a contagem guardou a resposta sem `forma`): como era — a caixa aberta espera fechar */
{ const x = novo('f2'); x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  const L = x.lista(1, 3), env = envio();
  ok(x.e.separar({ endereco: 'B-01-01-01', sku: 'P1', qtd: 3, quem: 'lu', envio: env, lista: L.id, agora: agora(), defeito: false }));
  const arqE = path.join(dir, 'f2-estoque.json'), de = JSON.parse(fs.readFileSync(arqE, 'utf8'));
  assert.strictEqual(de.separando[env].r.forma, 'master', 'a contagem guarda a forma com o envio');
  delete de.separando[env].r.forma; fs.writeFileSync(arqE, JSON.stringify(de));
  const arq = path.join(dir, 'f2-separacao.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  d.listas[L.id].linhas[0].pegar[0].pendentes = [{ e: env, q: 3, quem: 'lu', em: new Date(t).toISOString() }];
  fs.writeFileSync(arq, JSON.stringify(d));
  const v = ok(x.s.ver({ id: L.id, agora: agora() })).lista;
  assert.deepStrictEqual([v.aberta, v.caixas_abertas, v.linhas[0].pegar[0].caixa_aberta.tirado], [true, 1, 3], 'sem a forma: a conta de sempre'); }

/* ═══ G — sem soltas, nada muda ═══ */
{ const x = novo('g'); x.conta('B-01-01-01', 30, { master: true, por_caixa: 10, medida: M });
  const L = x.lista(1, 3);
  assert.deepStrictEqual(plano(L), [['B-01-01-01', 3, 10, undefined, undefined, undefined]]);
  const r = ok(x.bip(L, 'B-01-01-01', 3));
  assert.deepStrictEqual([x.item('B-01-01-01'), r.forma, r.lista.caixas_abertas, r.lista.aberta, plano(r.lista)[0][5]], [[27, false, undefined, undefined], 'master', 1, true, 'ABERTA'], 'G — a caixa aberta na posição só de caixas espera fechar, como sempre'); }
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

if (!SO_O_BIPE) { const r = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { SOLTAS_SO_O_BIPE: '1' }), encoding: 'utf8' }); assert.strictEqual(r.status, 0, 'só com o bipe: ' + String(r.stderr).slice(0, 1500)); }
_fim = true;
console.log('ok — 🧩+📦 a lista de separação na posição com caixas fechadas e soltas: a solta primeiro, as caixas inteiras que cabem, nenhuma caixa aberta falsa; sem soltas, nada muda');
