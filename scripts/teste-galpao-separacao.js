'use strict';
/* scripts/teste-galpao-separacao.js — SEPARAR PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, docs/NORTE-WMS.md)

   O dono: a lista de separação "precisa começar a vir com a localização exata de onde tirar o produto … pegar de onde tem
   menos primeiro … nunca pegar da área defeito … não deixa 2 pessoas pegarem coisas da mesma lista ao mesmo tempo. Ok
   reservando na posição". Com as peças de produção (lib/galpao-estoque e lib/galpao-separacao, arquivos temporários):
     A. o `separar` da contagem: a peça sai da posição como uma CONTAGEM dela (foto nova do Bling, 🕘 Histórico); NÃO entra
        no ↩️ Desfazer (Codex #1137 — a lista continuaria contando a peça que voltou); nunca mais do que tem; a repetição do
        envio não tira duas vezes;
     B. a lista: de onde tem MENOS, fora a área de defeito, menos o reservado por outra lista; o que não couber, sem posição;
        o pedido entra numa lista uma vez só; planta que não lê não faz lista;
     C. o bipe: só a posição da linha, no máximo o que falta ali; a repetição não conta duas vezes; a lista fecha sozinha;
     D. "não tem aqui": vai pra próxima posição e marca a posição pra recontar (até contarem de novo);
     E. cancelar (nada pego) e encerrar (o que faltou deixa de ser reservado; os pedidos continuam presos);
     F. arquivo que não lê não vira "sem listas". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-sep-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const T0 = Date.UTC(2026, 11, 5, 13, 0, 0);
let t = T0;
const agora = () => (t += 1000);
const arqE = path.join(dir, 'galpao-estoque.json'), arqS = path.join(dir, 'galpao-separacao.json');
const e = GE.criar({ arquivo: arqE });
const defeitos = new Set(['J-13-01-01']);
let plantaRuim = false;
const ehDefeito = (end) => { if (plantaRuim) throw new Error('planta ilegível'); return defeitos.has(end); };
const s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito });
const onde = (sku) => e.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };

/* ═══ A — o separar da contagem ═══ */
ok(e.definir({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 5, quem: 'joao', agora: agora(), produto: { nome: 'Lixa 80' } }));
let r = ok(e.separar({ endereco: 'A-01-01-01', sku: 'LIXA-80', qtd: 2, quem: 'maria', agora: agora(), lista: 'L1', envio: 'sep-aaaa-0001' }));
assert.deepStrictEqual([r.separado, r.de, r.item.qtd, r.item.contado_por, r.item.nome, r.lancamento.tipo, r.lancamento.qtd, r.lancamento.lista, r.lancamento.celulas, onde('LIXA-80')],
  [2, 5, 3, 'maria', 'Lixa 80', 'separacao', 2, 'L1', [{ endereco: 'A-01-01-01', antes: 5, depois: 3 }], 'A-01-01-01:3'], 'saiu como uma contagem da posição');
assert.ok(r.referencia && r.referencia.id && r.item.ref.pendente, 'a foto do Bling desta hora vem depois (a referência nasce pendente, como em toda contagem)');
{ const h = e.historico({}).linhas[0];
  assert.deepStrictEqual([h.tipo, h.qtd, h.lista, h.quem, h.celulas], ['separacao', 2, 'L1', 'maria', [{ endereco: 'A-01-01-01', antes: 5, depois: 3 }]], 'o 🕘 Histórico'); }
/* a repetição: o de antes, sem tirar de novo; o mesmo envio pra outra coisa, recusado */
r = e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 2, quem: 'maria', agora: agora(), lista: 'L1', envio: 'sep-aaaa-0001' });
assert.deepStrictEqual([r.ok, r.repetido, r.separado, onde('LIXA-80')], [true, true, 2, 'A-01-01-01:3'], 'não tira duas vezes');
r = e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 1, quem: 'maria', agora: agora(), lista: 'L1', envio: 'sep-aaaa-0001' });
assert.deepStrictEqual([r.ok, /já foi usado/.test(r.erro), onde('LIXA-80')], [false, true, 'A-01-01-01:3']);
/* nunca mais do que tem; posição sem o produto; quantidade torta; envio torto */
r = e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 4, quem: 'maria', agora: agora() });
assert.deepStrictEqual([r.ok, r.falta, r.tem, r.erro, onde('LIXA-80')], [false, true, 3, 'em A-01-01-01 estão contados 3 — não dá pra separar 4', 'A-01-01-01:3']);
r = e.separar({ endereco: 'A-01-01-02', sku: 'lixa-80', qtd: 1, quem: 'maria', agora: agora() });
assert.deepStrictEqual([r.ok, r.falta, r.tem, r.erro], [false, true, 0, 'esse produto não está contado em A-01-01-02']);
for (const q of [0, -1, 1.5, 'x', '', null]) assert.strictEqual(e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: q, quem: 'maria' }).ok, false, 'qtd ' + q);
for (const v of ['curto', 'com espaço', 123456789]) assert.deepStrictEqual(e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 1, quem: 'maria', envio: v }).erro, 'envio inválido');
assert.deepStrictEqual([e.separar({ sku: 'lixa-80', qtd: 1 }).erro, e.separar({ endereco: 'A-01-01-01', qtd: 1 }).erro], ['falta a posição', 'falta o SKU do produto']);
assert.strictEqual(onde('LIXA-80'), 'A-01-01-01:3', 'nada disso mexeu');
/* a aprovação travando o produto: não separa */
assert.strictEqual(e.travar('lixa-80'), true);
try { assert.strictEqual(e.separar({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 1, quem: 'maria' }).travado, true); } finally { e.soltar('lixa-80'); }
/* NÃO entra no ↩️ Desfazer (Codex #1137: desfazer só a contagem devolveria a peça com a lista contando ela como pega) — e,
   como todo lançamento no produto, encerra o desfazer guardado dele (a contagem do joao) */
assert.deepStrictEqual([e.desfaziveisDe('maria').lista, e.desfaziveisDe('joao').lista.filter((x) => /lixa/i.test(x.sku))], [[], []]);
{ const id = e.historico({}).linhas.find((x) => x.tipo === 'separacao').id;
  assert.strictEqual(e.desfazer({ quem: 'maria', id, agora: agora() }).ok, false, 'nem pelo id'); }
/* a correção de um bipe errado é contar a posição de novo */
ok(e.definir({ endereco: 'A-01-01-01', sku: 'lixa-80', qtd: 5, quem: 'joao', agora: agora() }));
assert.strictEqual(onde('LIXA-80'), 'A-01-01-01:5');
/* tirou tudo: a posição fica sem o produto, como um "não está aqui" (contado zero, com a foto da hora) */
ok(e.definir({ endereco: 'A-01-01-02', sku: 'disco', qtd: 2, quem: 'joao', agora: agora() }));
r = ok(e.separar({ endereco: 'A-01-01-02', sku: 'disco', qtd: 2, quem: 'maria', agora: agora() }));
{ const d = JSON.parse(fs.readFileSync(arqE, 'utf8'));
  assert.deepStrictEqual([r.item, onde('DISCO'), d.zerados.DISCO && d.zerados.DISCO.em, (d.refZero.DISCO || []).map((z) => z.endereco)], [null, '', 'A-01-01-02', ['A-01-01-02']]); }

/* ═══ B — a lista: de onde tirar ═══ */
const contar = (end, sku, q) => ok(e.definir({ endereco: end, sku, qtd: q, quem: 'joao', agora: agora() }));
contar('B-01-01-01', 'P1', 5); contar('B-01-01-02', 'P1', 2); contar('C-01-01-01', 'P1', 10); contar('J-13-01-01', 'P1', 1);   /* (o J-13-01-01 é área de defeito) */
contar('B-01-02-01', 'P2', 3);
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
let L1 = ok(s.criarLista({ pedidos: [ped(101, [{ sku: 'p1', qtd: 4, descricao: 'Produto 1', ean: '789' }, { sku: 'P2', qtd: 1 }]), ped(102, [{ sku: 'P1', qtd: '2' }, { sku: 'NAO-CONTADO', qtd: 3 }, { sku: '', qtd: 1 }])], quem: 'maria', mkt: 'ml', agora: agora() })).lista;
const pegar = (l, sku) => l.linhas.find((x) => x.sku === sku).pegar.map((p) => p.endereco + ':' + p.qtd).join(' ');
assert.deepStrictEqual([pegar(L1, 'p1'), pegar(L1, 'P2'), L1.linhas.find((x) => x.sku === 'p1').qtd, L1.linhas.find((x) => x.sku === 'p1').descricao],
  ['B-01-01-02:2 B-01-01-01:4', 'B-01-02-01:1', 6, 'Produto 1'], 'de onde tem MENOS (2, depois 5); nunca a área de defeito');
assert.deepStrictEqual([L1.linhas.find((x) => x.sku === 'NAO-CONTADO').sem_posicao, L1.linhas.find((x) => x.sku === '(sem SKU)').sem_posicao, L1.estado, L1.aberta, L1.a_pegar, L1.pedidos.map((p) => p.id)],
  [3, 1, 'aberta', true, 7, ['101', '102']], 'o não contado e o sem SKU: sem posição');
assert.deepStrictEqual(L1.linhas.map((x) => x.sku), ['p1', 'P2', '(sem SKU)', 'NAO-CONTADO'], 'a ordem de andar: pela primeira posição; os sem posição no fim');
assert.deepStrictEqual(s.reservas().reservas, { 'B-01-01-02|P1': 2, 'B-01-01-01|P1': 4, 'B-01-02-01|P2': 1 }, 'a reserva');
/* outra lista: o reservado não conta (B-01-01-01 tem 1 livre); os pedidos da primeira não entram */
let L2 = ok(s.criarLista({ pedidos: [ped(101, [{ sku: 'P1', qtd: 4 }]), ped(103, [{ sku: 'P1', qtd: 3 }])], quem: 'joao', agora: agora() })).lista;
assert.deepStrictEqual([L2.pedidos.map((p) => p.id), pegar(L2, 'P1')], [['103'], 'B-01-01-01:1 C-01-01-01:2'], 'o pedido 101 já está numa lista; o reservado fica de fora');
r = s.criarLista({ pedidos: [ped(101, [{ sku: 'P1', qtd: 1 }])], quem: 'joao', agora: agora() });
assert.deepStrictEqual([r.ok, r.vazio, r.erro], [false, true, 'os pedidos da fila já estão em outra lista']);
assert.deepStrictEqual([s.criarLista({ pedidos: [], quem: 'joao' }).erro, s.criarLista({ pedidos: [ped(104, [{ sku: 'X', qtd: 0 }])], quem: 'joao' }).erro], ['nenhum pedido pra separar', 'os pedidos não têm itens pra separar']);
/* a planta que não lê: a lista não sai (nunca "nenhuma é defeito") */
plantaRuim = true;
try { r = s.criarLista({ pedidos: [ped(105, [{ sku: 'P1', qtd: 1 }])], quem: 'joao', agora: agora() }); } finally { plantaRuim = false; }
assert.deepStrictEqual([r.ok, r.planta, /planta do galpão não pôde ser lida/.test(r.erro)], [false, true, true]);
assert.strictEqual(s.listas().listas.length, 2, 'a recusada não gravou nada');

/* ═══ C — o bipe ═══ */
const bip = (o) => s.bipar(Object.assign({ id: L1.id, quem: 'maria', agora: agora() }, o));
r = bip({ endereco: 'C-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-l1-00001' });
assert.deepStrictEqual([r.ok, r.st, r.fora_da_lista, r.erro], [false, 400, true, 'a lista não manda tirar p1 de C-01-01-01 — as posições dele: B-01-01-02, B-01-01-01'], 'só a posição da linha');
r = bip({ endereco: 'B-01-01-02', sku: 'NADA', qtd: 1, envio: 'bip-l1-00001' });
assert.deepStrictEqual([r.ok, r.erro], [false, 'esse produto não está nesta lista']);
r = bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 3, envio: 'bip-l1-00001' });
assert.deepStrictEqual([r.ok, r.erro, onde('P1')], [false, 'nesta posição a lista manda tirar 2 — não 3', 'B-01-01-01:5 B-01-01-02:2 C-01-01-01:10 J-13-01-01:1']);
assert.deepStrictEqual([bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 1 }).erro, bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 0, envio: 'bip-l1-00001' }).erro], ['envio inválido', 'quantidade inválida (número inteiro, pelo menos 1)'], 'o envio é obrigatório');
r = ok(bip({ endereco: 'B-01-01-02', sku: 'p1', qtd: 2, envio: 'bip-l1-00001' }));
assert.deepStrictEqual([r.separado, r.lancamento.lista, onde('P1'), r.lista.a_pegar, r.lista.linhas[0].pegar.map((p) => p.pegou + '/' + p.resta)], [2, L1.id, 'B-01-01-01:5 C-01-01-01:10 J-13-01-01:1', 5, ['2/0', '0/4']]);
assert.ok(!('envios' in r.lista.linhas[0].pegar[0]), 'os envios lembrados não saem');
/* a resposta se perdeu: o mesmo bipe de novo não tira nem conta de novo */
r = ok(bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 2, envio: 'bip-l1-00001' }));
assert.deepStrictEqual([r.repetido, r.separado, onde('P1'), r.lista.a_pegar], [true, 2, 'B-01-01-01:5 C-01-01-01:10 J-13-01-01:1', 5]);
/* Codex #1137 (P1): a memória de envios da contagem é mais curta que a da lista — passada ela, o bipe que a lista já contou
   continua sem tirar de novo (a lista responde, sem passar pela contagem); o mesmo envio com outra quantidade é recusado */
{ const dE = JSON.parse(fs.readFileSync(arqE, 'utf8')); dE.envios = {}; fs.writeFileSync(arqE, JSON.stringify(dE)); }
r = ok(bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 2, envio: 'bip-l1-00001' }));
assert.deepStrictEqual([r.repetido, onde('P1'), r.lista.a_pegar, (r.locais || []).length], [true, 'B-01-01-01:5 C-01-01-01:10 J-13-01-01:1', 5, 3], 'a contagem esqueceu: a lista lembra');
assert.deepStrictEqual(bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 1, envio: 'bip-l1-00001' }).erro, 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo');
assert.deepStrictEqual(bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 1, envio: 'bip-l1-00002' }).erro, 'desta posição já foi tudo o que a lista mandava');
/* a contagem mudou depois da lista (recontaram 1 onde a lista manda tirar 4): a contagem recusa, a lista não conta */
contar('B-01-01-01', 'P1', 1);
r = bip({ endereco: 'B-01-01-01', sku: 'P1', qtd: 4, envio: 'bip-l1-00003' });
assert.deepStrictEqual([r.ok, r.falta, r.tem, r.st, s.ver({ id: L1.id }).lista.linhas[0].pegar[1].pegou], [false, true, 1, 409, 0]);

/* ═══ D — "não tem aqui" ═══ */
r = ok(s.naoTem({ id: L1.id, endereco: 'B-01-01-01', sku: 'P1', quem: 'maria', agora: agora() }));
{ const ln = r.lista.linhas[0];
  /* o que faltava (4) vai pra próxima livre: C-01-01-01 tem 10, menos os 2 da outra lista = 8 */
  assert.deepStrictEqual([r.recontar, ln.pegar.map((p) => p.endereco + ':' + p.qtd + '/' + p.pegou + '/' + p.falta), ln.sem_posicao, r.lista.a_pegar], ['B-01-01-01', ['B-01-01-02:2/2/0', 'B-01-01-01:4/0/4', 'C-01-01-01:4/0/0'], 0, 5]); }
assert.deepStrictEqual(s.reservas().reservas, { 'B-01-02-01|P2': 1, 'C-01-01-01|P1': 6, 'B-01-01-01|P1': 1 }, 'a reserva acompanha');
/* a posição marcada fica fora da lista nova até alguém contar de novo */
let L3 = ok(s.criarLista({ pedidos: [ped(106, [{ sku: 'P1', qtd: 20 }])], quem: 'ana', agora: agora() })).lista;
assert.deepStrictEqual([pegar(L3, 'P1'), L3.linhas[0].sem_posicao], ['C-01-01-01:4', 16], 'o B-01-01-01 (marcado) e a área de defeito de fora');
ok(s.cancelar({ id: L3.id, quem: 'ana', agora: agora() }));
contar('B-01-01-01', 'P1', 3);
L3 = ok(s.criarLista({ pedidos: [ped(107, [{ sku: 'P1', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
assert.strictEqual(pegar(L3, 'P1'), 'B-01-01-01:2', 'recontado: volta a valer (o que a lista L2 reservou ali, 1, fica de fora)');
ok(s.cancelar({ id: L3.id, quem: 'ana', agora: agora() }));
assert.deepStrictEqual([s.naoTem({ id: L1.id, endereco: 'B-01-01-02', sku: 'P1', quem: 'maria' }).erro], ['desta posição já foi tudo o que a lista mandava']);
/* a marca vale mesmo com peça livre na posição: o D-01-01-02 (1, o que tem menos) deu "não tem aqui" — a próxima lista vai
   pro D-01-01-01, não pra ele, até ele ser contado de novo */
contar('D-01-01-01', 'P3', 5); contar('D-01-01-02', 'P3', 1);
{ const LX = ok(s.criarLista({ pedidos: [ped(201, [{ sku: 'P3', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LX, 'P3'), 'D-01-01-02:1');
  r = ok(s.naoTem({ id: LX.id, endereco: 'D-01-01-02', sku: 'P3', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(r.outras, [{ endereco: 'D-01-01-01', qtd: 1 }], 'a próxima: nunca a mesma');
  const LY = ok(s.criarLista({ pedidos: [ped(202, [{ sku: 'P3', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LY, 'P3'), 'D-01-01-01:1', 'a marcada fica de fora');
  ok(s.cancelar({ id: LY.id, quem: 'ana', agora: agora() })); ok(s.cancelar({ id: LX.id, quem: 'ana', agora: agora() }));
  /* sem outra posição livre: o que faltava fica sem posição */
  const LZ = ok(s.criarLista({ pedidos: [ped(203, [{ sku: 'P3', qtd: 5 }])], quem: 'ana', agora: agora() })).lista;
  r = ok(s.naoTem({ id: LZ.id, endereco: 'D-01-01-01', sku: 'P3', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.outras, r.sem_posicao, r.lista.linhas[0].sem_posicao, r.lista.estado], [[], 5, 5, 'concluida'], 'nada pra pegar: a lista fecha, com o que ficou sem posição');
  /* só produto sem posição: a lista nasce concluída (não tem o que reservar nem bipar) */
  const LW = ok(s.criarLista({ pedidos: [ped(204, [{ sku: 'P3', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([LW.estado, LW.linhas[0].sem_posicao, LW.a_pegar], ['concluida', 1, 0]); }

/* a lista termina sozinha quando tudo foi pego ou dado como "não tem aqui" */
ok(bip({ endereco: 'C-01-01-01', sku: 'P1', qtd: 4, envio: 'bip-l1-00004' }));
r = ok(bip({ endereco: 'B-01-02-01', sku: 'P2', qtd: 1, envio: 'bip-l1-00005' }));
assert.deepStrictEqual([r.lista.estado, r.lista.aberta, r.lista.fechada_por, r.lista.a_pegar], ['concluida', false, 'maria', 0]);
/* a resposta do último bipe se perdeu: mandado de novo, responde o de antes (a lista já fechou) */
r = ok(bip({ endereco: 'B-01-02-01', sku: 'P2', qtd: 1, envio: 'bip-l1-00005' }));
assert.deepStrictEqual([r.repetido, onde('P2')], [true, 'B-01-02-01:2'], 'tirou 1 dos 3, uma vez só');
r = bip({ endereco: 'C-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-l1-00006' });
assert.deepStrictEqual([r.ok, r.st, r.erro], [false, 409, 'essa lista já foi concluída'], 'bipe novo numa lista fechada');
/* concluída, os pedidos dela continuam presos (estão na fila do checkout até serem conferidos) */
assert.strictEqual(s.criarLista({ pedidos: [ped(102, [{ sku: 'P1', qtd: 1 }])], quem: 'joao', agora: agora() }).vazio, true);

/* ═══ E — cancelar e encerrar ═══ */
ok(s.bipar({ id: L2.id, endereco: 'C-01-01-01', sku: 'P1', qtd: 1, quem: 'joao', envio: 'bip-l2-00001', agora: agora() }));
r = s.cancelar({ id: L2.id, quem: 'joao', agora: agora() });
assert.deepStrictEqual([r.ok, r.st, r.pegou], [false, 409, true], 'já tem peça separada: não cancela');
r = ok(s.encerrar({ id: L2.id, quem: 'joao', agora: agora() }));
assert.deepStrictEqual([r.lista.estado, r.lista.encerrada, r.lista.aberta], ['concluida', true, false]);
assert.deepStrictEqual(s.reservas().reservas, {}, 'encerrada: o que faltou deixa de estar reservado');
assert.strictEqual(s.criarLista({ pedidos: [ped(103, [{ sku: 'P1', qtd: 1 }])], quem: 'joao', agora: agora() }).vazio, true, 'e o pedido dela continua preso');
assert.deepStrictEqual([s.encerrar({ id: L2.id }).erro, s.cancelar({ id: L1.id }).erro, s.cancelar({ id: 'nao-existe' }).st, s.ver({ id: 'nao-existe' }).st], ['essa lista já foi encerrada', 'essa lista já foi concluída', 404, 404]);
/* cancelada (nada pego): os pedidos voltam a poder entrar numa lista */
{ const L4 = ok(s.criarLista({ pedidos: [ped(108, [{ sku: 'P1', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  ok(s.cancelar({ id: L4.id, quem: 'ana', agora: agora() }));
  assert.ok(ok(s.criarLista({ pedidos: [ped(108, [{ sku: 'P1', qtd: 1 }])], quem: 'ana', agora: agora() })).lista.pedidos[0].id === '108', 'cancelada solta o pedido'); }
/* as listas: as abertas primeiro */
{ const ls = s.listas().listas;
  assert.ok(ls[0].aberta && ls.slice(1).every((x) => !x.aberta), JSON.stringify(ls.map((x) => [x.id, x.estado])));
  assert.strictEqual(new Set(ls.map((x) => x.id)).size, ls.length); }

/* ═══ G — o que sai do arquivo (Codex #1137): a fechada de mais de 30 dias sai; a ABERTA fica sempre, por mais velha que
   seja (cortar soltaria a reserva e os pedidos dela no meio da separação) ═══ */
{ const arqV = path.join(dir, 'velhas.json'), sv = GS.criar({ arquivo: arqV, estoque: e, ehDefeito });
  contar('E-01-01-01', 'V1', 9);
  const A = ok(sv.criarLista({ pedidos: [ped(301, [{ sku: 'V1', qtd: 1 }])], quem: 'ana', agora: T0 })).lista;
  const F = ok(sv.criarLista({ pedidos: [ped(302, [{ sku: 'V1', qtd: 1 }])], quem: 'ana', agora: T0 + 1000 })).lista;
  ok(sv.cancelar({ id: F.id, quem: 'ana', agora: T0 + 2000 }));
  ok(sv.criarLista({ pedidos: [ped(303, [{ sku: 'V1', qtd: 1 }])], quem: 'ana', agora: T0 + 40 * 86400000 }));
  assert.deepStrictEqual([sv.ver({ id: A.id }).ok, sv.ver({ id: F.id }).st, sv.reservas().reservas['E-01-01-01|V1']], [true, 404, 2], 'a aberta de 40 dias fica (e reserva); a fechada sai'); }

/* ═══ H — o que a revisão do Codex (#1137, 2ª) achou ═══ */
/* (1) mover e separar NÃO são recontagem: a posição marcada "não tem aqui" continua fora até CONTAREM ela de novo */
contar('F-01-01-01', 'P4', 5); contar('F-01-01-02', 'P4', 3);
{ const LF = ok(s.criarLista({ pedidos: [ped(401, [{ sku: 'P4', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LF, 'P4'), 'F-01-01-02:3');
  ok(s.naoTem({ id: LF.id, endereco: 'F-01-01-02', sku: 'P4', quem: 'ana', agora: agora() }));
  ok(s.cancelar({ id: LF.id, quem: 'ana', agora: agora() })); }
ok(e.mover({ de: 'F-01-01-02', para: 'F-01-01-01', sku: 'P4', qtd: 1, quem: 'joao', agora: agora() }));
{ const LG = ok(s.criarLista({ pedidos: [ped(402, [{ sku: 'P4', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([pegar(LG, 'P4'), onde('P4')], ['F-01-01-01:1', 'F-01-01-01:6 F-01-01-02:2'], 'o mover mexeu no F-01-01-02 sem recontar: continua de fora');
  ok(s.cancelar({ id: LG.id, quem: 'ana', agora: agora() })); }
contar('F-01-01-02', 'P4', 2);
{ const LH = ok(s.criarLista({ pedidos: [ped(403, [{ sku: 'P4', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LH, 'P4'), 'F-01-01-02:1', 'contaram de novo: volta a valer');
  ok(s.cancelar({ id: LH.id, quem: 'ana', agora: agora() })); }
assert.deepStrictEqual(Object.keys(e.contagensDe('P4').contagens).sort(), ['F-01-01-01', 'F-01-01-02']);
/* tirar pela separação também não é recontar */
contar('F-02-01-01', 'P8', 4); contar('F-02-01-02', 'P8', 9);
{ const LX = ok(s.criarLista({ pedidos: [ped(404, [{ sku: 'P8', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LX, 'P8'), 'F-02-01-01:1');
  ok(s.naoTem({ id: LX.id, endereco: 'F-02-01-01', sku: 'P8', quem: 'ana', agora: agora() }));
  ok(s.cancelar({ id: LX.id, quem: 'ana', agora: agora() }));
  ok(e.separar({ endereco: 'F-02-01-01', sku: 'P8', qtd: 1, quem: 'joao', agora: agora() }));
  const LY = ok(s.criarLista({ pedidos: [ped(405, [{ sku: 'P8', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LY, 'P8'), 'F-02-01-02:1', 'tiraram 1 de lá (3 agora): continua de fora');
  ok(s.cancelar({ id: LY.id, quem: 'ana', agora: agora() })); }
/* (2) a posição virou área de defeito depois da lista: o bipe novo não tira dela (a repetição de um já feito continua) */
contar('G-01-01-01', 'P6', 4);
{ const LD = ok(s.criarLista({ pedidos: [ped(501, [{ sku: 'P6', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: LD.id, endereco: 'G-01-01-01', sku: 'P6', qtd: 1, envio: 'bip-def-0001', quem: 'ana', agora: agora() }));
  defeitos.add('G-01-01-01');
  try {
    r = s.bipar({ id: LD.id, endereco: 'G-01-01-01', sku: 'P6', qtd: 1, envio: 'bip-def-0002', quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st, r.defeito, /virou área de defeito/.test(r.erro), onde('P6')], [false, 409, true, true, 'G-01-01-01:3']);
    assert.strictEqual(ok(s.bipar({ id: LD.id, endereco: 'G-01-01-01', sku: 'P6', qtd: 1, envio: 'bip-def-0001', quem: 'ana', agora: agora() })).repetido, true, 'o já feito responde');
    plantaRuim = true;
    r = s.bipar({ id: LD.id, endereco: 'G-01-01-01', sku: 'P6', qtd: 1, envio: 'bip-def-0003', quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st, /planta do galpão não pôde ser lida/.test(r.erro), onde('P6')], [false, 409, true, 'G-01-01-01:3'], 'planta ilegível: parado');
  } finally { defeitos.delete('G-01-01-01'); plantaRuim = false; }
  ok(s.encerrar({ id: LD.id, quem: 'ana', agora: agora() })); }
/* (3) quantidade que não é inteira: a linha fica sem posição (nada reservado, nada pra bipar) — a lista fecha normal */
contar('G-01-02-01', 'METRO', 10);
{ const LM = ok(s.criarLista({ pedidos: [ped(601, [{ sku: 'METRO', qtd: 1.5 }, { sku: 'P6', qtd: '1' }]), ped(602, [{ sku: 'METRO', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
  const m = LM.linhas.find((x) => x.sku === 'METRO');
  assert.deepStrictEqual([m.fracionada, m.qtd, m.sem_posicao, m.pegar, s.reservas().reservas['G-01-02-01|METRO']], [true, 3.5, 3.5, [], undefined]);
  ok(s.cancelar({ id: LM.id, quem: 'ana', agora: agora() })); }
/* (4) a contagem tirou e a lista não gravou: o bipe fica EM ANDAMENTO — conta como pego (não cancela, não deixa tirar de
   novo), e a repetição dele fecha a conta sem tirar duas vezes. E se nem o "em andamento" grava, nada é tirado */
contar('G-01-03-01', 'P7', 5);
{ const real = fs.writeFileSync;
  let falhar = 0;
  fs.writeFileSync = function (f, ...resto) { if (falhar && String(f).startsWith(arqS2 + '.tmp-')) { falhar--; throw new Error('disco cheio'); } return real.call(fs, f, ...resto); };
  const arqS2 = path.join(dir, 'pend.json');
  const est2 = Object.assign({}, e, { separar: (x) => { const r0 = e.separar(x); if (r0.ok && !r0.repetido) falhar = 1; return r0; } });
  const s2 = GS.criar({ arquivo: arqS2, estoque: est2, ehDefeito });
  try {
    const LP = ok(s2.criarLista({ pedidos: [ped(701, [{ sku: 'P7', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
    r = ok(s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 2, envio: 'bip-pend-0001', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.lista_sem_gravar, onde('P7')], [true, 'G-01-03-01:3'], 'tirou, a lista não gravou');
    const vista = s2.ver({ id: LP.id }).lista.linhas[0].pegar[0];
    assert.deepStrictEqual([vista.pegou, vista.em_andamento, vista.resta], [0, 2, 0], 'no arquivo: em andamento');
    assert.deepStrictEqual([s2.cancelar({ id: LP.id, quem: 'ana' }).pegou, s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0002', quem: 'ana', agora: agora() }).erro, onde('P7')],
      [true, 'desta posição já foi tudo o que a lista mandava', 'G-01-03-01:3'], 'não cancela nem deixa tirar de novo');
    assert.strictEqual(s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0001', quem: 'ana', agora: agora() }).erro, 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo');
    r = ok(s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 2, envio: 'bip-pend-0001', quem: 'ana', agora: agora() }));
    const v2 = s2.ver({ id: LP.id }).lista;
    assert.deepStrictEqual([r.repetido, onde('P7'), v2.linhas[0].pegar[0].pegou, v2.linhas[0].pegar[0].em_andamento, v2.estado], [true, 'G-01-03-01:3', 2, 0, 'concluida'], 'a repetição fechou a conta, uma vez só');
    /* nem o "em andamento" gravou: nada sai da posição */
    const LQ = ok(s2.criarLista({ pedidos: [ped(702, [{ sku: 'P7', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    falhar = 1;
    r = s2.bipar({ id: LQ.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0003', quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st, onde('P7')], [false, 500, 'G-01-03-01:3']);
  } finally { fs.writeFileSync = real; } }

/* ═══ F — arquivo que não lê não vira "sem listas" ═══ */
{ const ruim = path.join(dir, 'ruim.json'); fs.writeFileSync(ruim, '{ quebrado');
  const sr = GS.criar({ arquivo: ruim, estoque: e, ehDefeito });
  assert.deepStrictEqual([sr.listas().ok, sr.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 1 }])], quem: 'x' }).ok, sr.bipar({ id: 'x', endereco: 'A', sku: 'P1', qtd: 1, envio: 'bip-ruim-0001' }).st, fs.readFileSync(ruim, 'utf8')],
    [false, false, 500, '{ quebrado'], 'nada foi gravado por cima');
  assert.throws(() => GS.criar({ arquivo: ruim, estoque: e }), /falta/); }

console.log('ok — separar pela posição: a peça sai como contagem da posição (foto do Bling, histórico, fora do desfazer, sem tirar duas vezes — nem depois de a contagem esquecer o envio); a lista tira de onde tem menos, fora a área de defeito e o reservado, cada pedido numa lista só; o bipe só na posição da linha; "não tem aqui" vai pra próxima e marca pra recontar; cancelar, encerrar e o arquivo ilegível');
