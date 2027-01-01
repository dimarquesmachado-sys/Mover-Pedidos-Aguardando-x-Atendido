'use strict';
/* scripts/teste-galpao-separacao.js — SEPARAR PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, docs/NORTE-WMS.md)

   O dono: a lista de separação "precisa começar a vir com a localização exata de onde tirar o produto … pegar de onde tem
   menos primeiro … nunca pegar da área defeito … não deixa 2 pessoas pegarem coisas da mesma lista ao mesmo tempo. Ok
   reservando na posição". Com as peças de produção (lib/galpao-estoque e lib/galpao-separacao, arquivos temporários):
     A. o `separar` da contagem: a peça sai da posição como uma CONTAGEM dela (foto nova do Bling, 🕘 Histórico); NÃO entra
        no ↩️ Desfazer (Codex #1137 — a lista continuaria contando a peça que voltou); nunca mais do que tem; a repetição do
        envio não separa duas vezes;
     B. a lista: de onde tem MENOS, fora a área de defeito, menos o reservado por outra lista; o que não couber, sem posição;
        o pedido entra numa lista uma vez só; planta que não lê não faz lista;
     C. o bipe: só a posição da linha, no máximo o que falta ali; a repetição não conta duas vezes; a lista fecha sozinha;
     D. "não tem aqui": vai pra próxima posição e marca a posição pra recontar (até contarem de novo);
     E. cancelar (nada pego) e encerrar (o que faltou deixa de ser reservado; os pedidos continuam presos — e o que faltou volta
        na próxima lista, ver I);
     F. arquivo que não lê não vira "sem listas";
     G. a 📦 caixa master (passo 3b): a unidade solta antes da master fechada; a caixa aberta pela separação vira solta;
     H. a 📦 caixa fechada INTEIRA (passo 3b — b3): a solta não cobre → as caixas inteiras que cabem, a solta no resto, e só
        então abrir uma caixa (a posição que cobre o resto de uma vez primeiro);
     I. (06/12) o que faltou de uma lista ENCERRADA volta na próxima: dos pedidos dela ainda na fila, o que não foi bipado (o
        pego serve primeiro a quem já saiu), nunca o que ficou sem posição; o marketplace; cancelar a nova solta o resto de novo;
        a encerrada da nova também devolve (a corrente);
     J. (06/12) o que as listas já tiraram pros pedidos que ainda estão na fila (separadoDaFila — a aprovação desconta);
     P. (06/12, passo 9) a lista DIVIDIDA entre 2 ou 3 estoquistas: os trechos (as paradas por igual, o corte na troca de rua),
        a parte de cada posição, pegar uma parte, o que falta em cada;
     X. (06/12, b3 2ª parte) a 📦 CAIXA ABERTA pela lista é fechada na hora: quantas tinha (só ela, ou todas da posição), as
        que sobraram pra posição das soltas, a marca de volta na master — e a lista só conclui depois;
     K. (07/12) o FORA DO WMS contado na posição (realocar): a lista manda separar de onde ele foi contado (a mesma regra: fora a
        área de defeito e o reservado); conferir não muda nada; os erros; a quantidade quebrada não se conta nem volta. */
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
assert.deepStrictEqual([r.ok, r.repetido, r.separado, onde('LIXA-80')], [true, true, 2, 'A-01-01-01:3'], 'não separa duas vezes');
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
assert.deepStrictEqual([r.ok, r.st, r.fora_da_lista, r.erro], [false, 400, true, 'a lista não manda separar p1 de C-01-01-01 — as posições dele: B-01-01-02, B-01-01-01'], 'só a posição da linha');
r = bip({ endereco: 'B-01-01-02', sku: 'NADA', qtd: 1, envio: 'bip-l1-00001' });
assert.deepStrictEqual([r.ok, r.erro], [false, 'esse produto não está nesta lista']);
r = bip({ endereco: 'B-01-01-02', sku: 'P1', qtd: 3, envio: 'bip-l1-00001' });
assert.deepStrictEqual([r.ok, r.erro, onde('P1')], [false, 'nesta posição a lista manda separar 2 — não 3', 'B-01-01-01:5 B-01-01-02:2 C-01-01-01:10 J-13-01-01:1']);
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
  /* (07/12) nada pra pegar das posições, mas o fora do WMS agora se conta na posição e se separa: a lista continua aberta */
  assert.deepStrictEqual([r.outras, r.sem_posicao, r.lista.linhas[0].sem_posicao, r.lista.estado, r.lista.a_pegar, r.lista.a_contar], [[], 5, 5, 'aberta', 0, 5], 'nada pra pegar: a lista espera o fora do WMS');
  ok(s.encerrar({ id: LZ.id, quem: 'ana', agora: agora() }));
  /* só produto sem posição: a lista nasce aberta, com ele pra contar (antes: nascia concluída) */
  const LW = ok(s.criarLista({ pedidos: [ped(204, [{ sku: 'P3', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([LW.estado, LW.linhas[0].sem_posicao, LW.a_pegar, LW.a_contar], ['aberta', 1, 0, 1]);
  ok(s.encerrar({ id: LW.id, quem: 'ana', agora: agora() })); }

/* a lista termina sozinha quando tudo foi pego ou dado como "não tem aqui" */
ok(bip({ endereco: 'C-01-01-01', sku: 'P1', qtd: 4, envio: 'bip-l1-00004' }));
r = ok(bip({ endereco: 'B-01-02-01', sku: 'P2', qtd: 1, envio: 'bip-l1-00005' }));
/* (07/12) o fora do WMS que se conta (o NAO-CONTADO, 3) segura a lista; o sem SKU, não (pega como hoje) */
assert.deepStrictEqual([r.lista.estado, r.lista.aberta, r.lista.a_pegar, r.lista.a_contar], ['aberta', true, 0, 3], 'tudo pego das posições, o fora do WMS por contar');
/* contado na posição onde ele está: a lista manda separar dali — e o que a contagem não cobriu continua fora do WMS */
contar('K-01-01-01', 'NAO-CONTADO', 2);
r = ok(s.realocar({ id: L1.id, sku: 'nao-contado', quem: 'maria', agora: agora() }));
assert.deepStrictEqual([r.achou, r.sem_posicao, r.pegar, r.lista.a_contar, r.lista.a_pegar, r.lista.estado], [2, 1, [{ endereco: 'K-01-01-01', qtd: 2 }], 1, 2, 'aberta']);
assert.deepStrictEqual(s.reservas().reservas['K-01-01-01|NAO-CONTADO'], 2, 'reservado como o resto');
ok(bip({ endereco: 'K-01-01-01', sku: 'NAO-CONTADO', qtd: 2, envio: 'bip-l1-00007' }));
contar('K-01-01-02', 'NAO-CONTADO', 4);
assert.strictEqual(ok(s.realocar({ id: L1.id, sku: 'NAO-CONTADO', quem: 'maria', agora: agora() })).achou, 1);
r = ok(bip({ endereco: 'K-01-01-02', sku: 'NAO-CONTADO', qtd: 1, envio: 'bip-l1-00008' }));
assert.deepStrictEqual([r.lista.estado, r.lista.aberta, r.lista.fechada_por, r.lista.a_pegar, r.lista.a_contar], ['concluida', false, 'maria', 0, 0], 'agora fecha');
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
/* (4) a contagem tirou e a lista não gravou: o bipe fica EM ANDAMENTO no arquivo, e a próxima entrada acerta pela contagem —
   tirou, vira pego (não cancela, não deixa tirar de novo); a repetição responde o de antes, sem tirar duas vezes. E se nem o
   "em andamento" grava, nada é tirado */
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
    const doBipe = new Date(t).toISOString();
    assert.deepStrictEqual([r.lista_sem_gravar, onde('P7'), JSON.parse(fs.readFileSync(arqS2, 'utf8')).listas[LP.id].linhas[0].pegar[0].pendentes], [true, 'G-01-03-01:3', [{ e: 'bip-pend-0001', q: 2, quem: 'ana', em: doBipe }]], 'tirou, a lista não gravou: em andamento no arquivo (com a hora do bipe)');
    agora();
    const vista = s2.ver({ id: LP.id }).lista;
    assert.deepStrictEqual([vista.linhas[0].pegar[0].pegou, vista.linhas[0].pegar[0].resta, vista.estado, vista.fechada_por], [2, 0, 'concluida', 'ana'], 'acertado: a contagem tirou — é pego (e fechou a lista, por quem bipou)');
    assert.deepStrictEqual(['pendentes' in JSON.parse(fs.readFileSync(arqS2, 'utf8')).listas[LP.id].linhas[0].pegar[0], JSON.parse(fs.readFileSync(arqS2, 'utf8')).listas[LP.id].linhas[0].pegar[0].envios],
      [false, [{ e: 'bip-pend-0001', q: 2, em: doBipe, quem: 'ana' }]], 'o acerto gravou: o pego com a hora do BIPE (a recontagem de depois dele cobre — separadoDaFila) e quem bipou (06/12)');
    assert.deepStrictEqual([s2.cancelar({ id: LP.id, quem: 'ana' }).st, s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0002', quem: 'ana', agora: agora() }).erro, onde('P7')],
      [409, 'essa lista já foi concluída', 'G-01-03-01:3'], 'não cancela nem deixa tirar de novo');
    assert.strictEqual(s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0001', quem: 'ana', agora: agora() }).erro, 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo');
    r = ok(s2.bipar({ id: LP.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 2, envio: 'bip-pend-0001', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.repetido, r.separado, onde('P7')], [true, 2, 'G-01-03-01:3'], 'a repetição: o de antes, uma vez só');
    /* nem o "em andamento" gravou: nada sai da posição */
    const LQ = ok(s2.criarLista({ pedidos: [ped(702, [{ sku: 'P7', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    falhar = 1;
    r = s2.bipar({ id: LQ.id, endereco: 'G-01-03-01', sku: 'P7', qtd: 1, envio: 'bip-pend-0003', quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st, onde('P7')], [false, 500, 'G-01-03-01:3']);
  } finally { fs.writeFileSync = real; } }

/* ═══ I — o que a revisão do Codex (#1137, 3ª e 4ª) achou: o em andamento dependia da memória curta da contagem, e contava como
   pego mesmo quando a peça não tinha saído ═══
   A separação de uma lista fica guardada na contagem (`separando`) até a lista confirmar; toda entrada da lista acerta o em
   andamento que ficou no arquivo pela contagem (separacaoJaFeita) — tirou, vira pego; não tirou, sai (volta a ser reservado
   e a faltar pegar) */
const estoqueCru = () => JSON.parse(fs.readFileSync(arqE, 'utf8'));
/* (o separar com lista chamado direto, lá no A, ficou guardado: ninguém confirmou — todo bipe de lista até aqui, sim) */
assert.deepStrictEqual(Object.keys(estoqueCru().separando || {}), ['sep-aaaa-0001']);
assert.deepStrictEqual(e.confirmarSeparacao(['sep-aaaa-0001']), { ok: true, confirmados: 1 });
{ const real = fs.writeFileSync;
  const arqS3 = path.join(dir, 'pend3.json');
  let falhar = 0, quebrar = false;
  fs.writeFileSync = function (f, ...resto) { if (falhar && String(f).startsWith(arqS3 + '.tmp-')) { falhar--; throw new Error('disco cheio'); } return real.call(fs, f, ...resto); };
  const separarDeVerdade = (x) => e.separar(x);
  const comFalha = (x) => { if (quebrar) throw new Error('caiu antes de separar'); const r0 = e.separar(x); if (r0.ok && !r0.repetido) falhar = 1; return r0; };
  const est3 = Object.assign({}, e, { separar: comFalha });
  const s3 = GS.criar({ arquivo: arqS3, estoque: est3, ehDefeito });
  const bip3 = (id, end, sku, q, envio) => s3.bipar({ id, endereco: end, sku, qtd: q, envio, quem: 'ana', agora: agora() });
  const posicao = (id) => s3.ver({ id }).lista.linhas[0].pegar[0];
  const doArquivo = (id) => JSON.parse(fs.readFileSync(arqS3, 'utf8')).listas[id].linhas[0].pegar[0];
  try {
    /* (3ª) o caso do Codex: 2 peças, a lista não gravou o fim do bipe, 500 outros envios na contagem, a repetição — sai 2, não 4 */
    contar('K-01-01-01', 'P9', 6); contar('K-02-01-01', 'MV', 1);
    const LA = ok(s3.criarLista({ pedidos: [ped(801, [{ sku: 'P9', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
    r = ok(bip3(LA.id, 'K-01-01-01', 'P9', 2, 'bip-cdx3-0001'));
    assert.deepStrictEqual([r.lista_sem_gravar, onde('P9'), Object.keys(estoqueCru().separando || {})], [true, 'K-01-01-01:4', ['bip-cdx3-0001']], 'tirou; a contagem guarda até a lista confirmar');
    for (let i = 0; i < 501; i++) ok(e.mover({ de: i % 2 ? 'K-02-01-02' : 'K-02-01-01', para: i % 2 ? 'K-02-01-01' : 'K-02-01-02', sku: 'MV', qtd: 1, quem: 'joao', envio: 'mov-cdx3-' + String(i).padStart(4, '0'), agora: agora() }));
    r = ok(bip3(LA.id, 'K-01-01-01', 'P9', 2, 'bip-cdx3-0001'));
    assert.deepStrictEqual([r.repetido, r.separado, onde('P9'), posicao(LA.id).pegou, s3.ver({ id: LA.id }).lista.estado, estoqueCru().separando], [true, 2, 'K-01-01-01:4', 2, 'concluida', undefined],
      'a repetição: o de antes, sem tirar de novo — e, gravada, a contagem esqueceu');
    /* o bipe comum: a lista gravou, a contagem não guarda nada */
    const LB = ok(s3.criarLista({ pedidos: [ped(802, [{ sku: 'P9', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    est3.separar = separarDeVerdade;
    try { ok(bip3(LB.id, 'K-01-01-01', 'P9', 1, 'bip-cdx3-0002')); } finally { est3.separar = comFalha; }
    assert.deepStrictEqual([onde('P9'), estoqueCru().separando], ['K-01-01-01:3', undefined], 'confirmado na hora');
    /* tirou e a lista não gravou; a repetição vem com a aprovação travando o produto, ou com a posição já área de defeito: a
       peça JÁ saiu — é pego (a pergunta à contagem não passa pela trava nem pela planta) */
    contar('K-03-01-01', 'P10', 5);
    const LC = ok(s3.criarLista({ pedidos: [ped(803, [{ sku: 'P10', qtd: 2 }]), ped(804, [{ sku: 'P10', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(ok(bip3(LC.id, 'K-03-01-01', 'P10', 2, 'bip-cdx3-0003')).lista_sem_gravar, true);
    assert.strictEqual(e.travar('P10'), true);
    try { r = ok(bip3(LC.id, 'K-03-01-01', 'P10', 2, 'bip-cdx3-0003')); } finally { e.soltar('P10'); }
    assert.deepStrictEqual([r.repetido, onde('P10'), posicao(LC.id).pegou], [true, 'K-03-01-01:3', 2], 'travado: é pego');
    assert.strictEqual(ok(bip3(LC.id, 'K-03-01-01', 'P10', 1, 'bip-cdx3-0004')).lista_sem_gravar, true);
    defeitos.add('K-03-01-01');
    try { r = ok(bip3(LC.id, 'K-03-01-01', 'P10', 1, 'bip-cdx3-0004')); } finally { defeitos.delete('K-03-01-01'); }
    assert.deepStrictEqual([r.repetido, onde('P10'), s3.ver({ id: LC.id }).lista.estado], [true, 'K-03-01-01:2', 'concluida'], 'área de defeito depois: a peça já tinha saído — é pego');
    /* NÃO tirou (caiu antes de a contagem tirar): o em andamento sai — a peça volta a faltar pegar; a repetição tira uma vez */
    contar('K-04-01-01', 'P11', 2); contar('K-04-01-02', 'P11', 7);
    const LD = ok(s3.criarLista({ pedidos: [ped(805, [{ sku: 'P11', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(pegar(LD, 'P11'), 'K-04-01-01:2');
    quebrar = true;
    try { assert.throws(() => bip3(LD.id, 'K-04-01-01', 'P11', 1, 'bip-cdx3-0005'), /caiu antes de separar/); } finally { quebrar = false; }
    assert.deepStrictEqual([doArquivo(LD.id).pendentes.length, e.separacaoJaFeita({ endereco: 'K-04-01-01', sku: 'P11', qtd: 1, lista: LD.id, envio: 'bip-cdx3-0005' })], [1, null], 'em andamento no arquivo; a contagem: não tirou');
    assert.deepStrictEqual([posicao(LD.id).pegou, posicao(LD.id).resta, onde('P11'), 'pendentes' in doArquivo(LD.id)], [0, 2, 'K-04-01-01:2 K-04-01-02:7', false], 'acertado: nada saiu, falta pegar 2');
    est3.separar = separarDeVerdade;
    try {
      r = ok(bip3(LD.id, 'K-04-01-01', 'P11', 1, 'bip-cdx3-0005'));
      assert.deepStrictEqual([r.repetido, onde('P11'), posicao(LD.id).pegou], [undefined, 'K-04-01-01:1 K-04-01-02:7', 1], 'a repetição é um bipe novo: tira uma vez');
    } finally { est3.separar = comFalha; }
    /* (4ª) o que não saiu continua RESERVADO: outra lista não aloca as peças que ainda estão na posição */
    quebrar = true;
    try { assert.throws(() => bip3(LD.id, 'K-04-01-01', 'P11', 1, 'bip-cdx3-0006'), /caiu/); } finally { quebrar = false; }
    { const LR = ok(s3.criarLista({ pedidos: [ped(806, [{ sku: 'P11', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
      assert.deepStrictEqual([pegar(LR, 'P11'), s3.reservas().reservas['K-04-01-01|P11']], ['K-04-01-02:1', 1], 'a peça do bipe que não saiu continua da primeira lista');
      ok(s3.cancelar({ id: LR.id, quem: 'ana', agora: agora() })); }
    /* (4ª) a lista não fecha com o bipe que não saiu: virou área de defeito — o "não tem aqui" ainda leva pra outra posição */
    defeitos.add('K-04-01-01');
    try {
      r = bip3(LD.id, 'K-04-01-01', 'P11', 1, 'bip-cdx3-0006');
      assert.deepStrictEqual([r.ok, r.st, r.defeito, onde('P11'), s3.ver({ id: LD.id }).lista.estado], [false, 409, true, 'K-04-01-01:1 K-04-01-02:7', 'aberta'], 'nada tinha saído: a lista continua aberta');
      r = ok(s3.naoTem({ id: LD.id, endereco: 'K-04-01-01', sku: 'P11', quem: 'ana', agora: agora() }));
      assert.deepStrictEqual(r.outras, [{ endereco: 'K-04-01-02', qtd: 1 }], 'o "não tem aqui" leva pra outra posição');
    } finally { defeitos.delete('K-04-01-01'); }
    { contar('K-08-01-01', 'P14', 2);
      const LZ = ok(s3.criarLista({ pedidos: [ped(807, [{ sku: 'P14', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
      quebrar = true;
      try { assert.throws(() => bip3(LZ.id, 'K-08-01-01', 'P14', 1, 'bip-cdx4-0001'), /caiu/); } finally { quebrar = false; }
      est3.separar = separarDeVerdade;
      try { r = ok(bip3(LZ.id, 'K-08-01-01', 'P14', 1, 'bip-cdx4-0002')); } finally { est3.separar = comFalha; }
      assert.deepStrictEqual([r.lista.estado, r.lista.a_pegar, onde('P14')], ['aberta', 1, 'K-08-01-01:1'], 'o outro bipe não fecha a lista: o que não saiu ainda falta');
      assert.strictEqual(s3.cancelar({ id: LZ.id, quem: 'ana', agora: agora() }).pegou, true, 'uma peça saiu: não cancela');
      ok(s3.encerrar({ id: LZ.id, quem: 'ana', agora: agora() })); }
    /* a contagem que não lê: o acerto não vira "não tirou" — parado, o em andamento fica no arquivo */
    contar('K-05-01-01', 'P12', 3);
    const LE = ok(s3.criarLista({ pedidos: [ped(808, [{ sku: 'P12', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(ok(bip3(LE.id, 'K-05-01-01', 'P12', 1, 'bip-cdx3-0007')).lista_sem_gravar, true);
    { const bom = fs.readFileSync(arqE, 'utf8'); fs.writeFileSync(arqE, '{ quebrado');
      try {
        r = bip3(LE.id, 'K-05-01-01', 'P12', 1, 'bip-cdx3-0007');
        assert.deepStrictEqual([r.ok, r.st, doArquivo(LE.id).pendentes.length, s3.ver({ id: LE.id }).ok, s3.reservas().ok], [false, 500, 1, false, false]);
      } finally { fs.writeFileSync(arqE, bom); } }
    /* a lista que sai do arquivo leva junto o que a contagem ainda guardava dela (a confirmação que não gravou) */
    const confirmar = est3.confirmarSeparacao;
    est3.confirmarSeparacao = () => ({ ok: false, erro: 'não consegui gravar a contagem do galpão' });
    try { assert.deepStrictEqual([posicao(LE.id).pegou, s3.ver({ id: LE.id }).lista.estado], [1, 'concluida']); } finally { est3.confirmarSeparacao = confirmar; }
    assert.deepStrictEqual(Object.keys(estoqueCru().separando || {}), ['bip-cdx3-0007'], 'a confirmação não gravou: a contagem ainda guarda');
    /* 15/12: o `ver` acima fecha a lista com o relógio REAL (sem `agora`, como na produção) — 40 dias depois de T0 (05/12) deixava
       de passar dos 30 dias de guarda a partir de 15/12 13h UTC, e o teste quebrou sozinho. A poda conta de depois de agora. */
    ok(s3.criarLista({ pedidos: [ped(809, [{ sku: 'P12', qtd: 1 }])], quem: 'ana', agora: Math.max(t, Date.now()) + 40 * 86400000 }));
    assert.deepStrictEqual([s3.ver({ id: LE.id }).st, estoqueCru().separando], [404, undefined], 'a lista saiu: a contagem esqueceu');
    /* (4ª) o mesmo pedido duas vezes na chamada: recusa, nada criado */
    contar('K-09-01-01', 'P15', 9);
    const antes = s3.listas().listas.length;
    r = s3.criarLista({ pedidos: [ped(901, [{ sku: 'P15', qtd: 2 }]), ped(' 901 ', [{ sku: 'P15', qtd: 2 }])], quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.erro, s3.listas().listas.length, s3.reservas().reservas['K-09-01-01|P15']], [false, 'o pedido 901 veio duas vezes — nada foi criado', antes, undefined]);
    const L9 = ok(s3.criarLista({ pedidos: [ped(' 901 ', [{ sku: 'P15', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([L9.pedidos[0].id, s3.criarLista({ pedidos: [ped(901, [{ sku: 'P15', qtd: 1 }])], quem: 'ana', agora: agora() }).vazio], ['901', true], 'o id guardado sem espaço: o mesmo pedido não entra de novo');
  } finally { fs.writeFileSync = real; } }
/* a pergunta da lista: o de antes | outro bipe | não tirou | envio torto; o separar sem lista fica na memória curta */
ok(e.separar({ endereco: 'K-01-01-01', sku: 'P9', qtd: 1, quem: 'joao', lista: 'LX', envio: 'sep-perg-0001', agora: agora() }));
assert.deepStrictEqual([e.separacaoJaFeita({ endereco: 'K-01-01-01', sku: 'p9', qtd: 1, lista: 'LX', envio: 'sep-perg-0001' }).repetido, e.separacaoJaFeita({ endereco: 'K-01-01-01', sku: 'P9', qtd: 2, lista: 'LX', envio: 'sep-perg-0001' }).ok,
  e.separacaoJaFeita({ endereco: 'K-01-01-01', sku: 'P9', qtd: 1, lista: 'LX', envio: 'sep-perg-0002' }), e.separacaoJaFeita({ envio: 'x' }).erro], [true, false, null, 'envio inválido']);
ok(e.confirmarSeparacao(['sep-perg-0001', 'nunca-guardado']));
ok(e.separar({ endereco: 'K-01-01-01', sku: 'P9', qtd: 1, quem: 'joao', envio: 'sep-perg-0003', agora: agora() }));
assert.deepStrictEqual([estoqueCru().separando, 'sep-perg-0003' in estoqueCru().envios], [undefined, true], 'sem lista: a memória de sempre');
/* a confirmação que não gravou diz que não (o guardado continua) */
ok(e.separar({ endereco: 'K-01-01-01', sku: 'P9', qtd: 1, quem: 'joao', lista: 'LX', envio: 'sep-perg-0004', agora: agora() }));
{ const real = fs.writeFileSync;
  fs.writeFileSync = function (f, ...resto) { if (String(f).startsWith(arqE + '.tmp-')) throw new Error('disco cheio'); return real.call(fs, f, ...resto); };
  try { r = e.confirmarSeparacao('sep-perg-0004'); } finally { fs.writeFileSync = real; }
  assert.deepStrictEqual([r.ok, Object.keys(estoqueCru().separando)], [false, ['sep-perg-0004']]);
  assert.deepStrictEqual(e.confirmarSeparacao('sep-perg-0004'), { ok: true, confirmados: 1 }); }

/* ═══ G — a 📦 caixa master (05/12, passo 3b: "a separação tira primeiro da unidade solta"; "nunca deixar uma caixa master
   semiaberta"): a solta antes da master, mesmo a master tendo menos; a master só no que a solta não cobre; entre masters, a que
   tem menos; o "não tem aqui" segue a mesma regra; a caixa aberta pela separação vira solta e passa a vir antes ═══ */
{ const eG = GE.criar({ arquivo: path.join(dir, 'g-estoque.json') }), sG = GS.criar({ arquivo: path.join(dir, 'g-separacao.json'), estoque: eG, ehDefeito });
  const contarG = (end, q, master) => ok(eG.definir(Object.assign({ endereco: end, sku: 'MST', qtd: q, quem: 'joao', agora: agora() }, master ? { master: true } : {})));
  contarG('M-01-01-01', 3, true); contarG('M-01-01-02', 6); contarG('M-01-01-03', 2); contarG('M-01-01-04', 4, true);
  let LG = ok(sG.criarLista({ pedidos: [ped(701, [{ sku: 'MST', qtd: 7 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LG, 'MST'), 'M-01-01-03:2 M-01-01-02:5', 'só a solta (a que tem menos primeiro), mesmo com a master de 3');
  LG = ok(sG.criarLista({ pedidos: [ped(702, [{ sku: 'MST', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LG, 'MST'), 'M-01-01-02:1 M-01-01-01:2', 'a solta que sobrou, depois a master que tem menos');
  /* "não tem aqui" na solta: vai pra master que sobra */
  r = ok(sG.naoTem({ id: LG.id, endereco: 'M-01-01-02', sku: 'MST', quem: 'ana', agora: agora() }));
  assert.strictEqual(pegar(r.lista, 'MST'), 'M-01-01-02:1 M-01-01-01:3', 'o que faltava (1) vai pra master que tem menos livre');
  /* a caixa aberta pela separação perde a marca: na próxima lista, ela é solta e vem antes da outra master */
  ok(sG.bipar({ id: LG.id, endereco: 'M-01-01-01', sku: 'MST', qtd: 1, envio: 'bip-mst-0001', quem: 'ana', agora: agora() }));
  ok(sG.encerrar({ id: LG.id, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(eG.ondeEsta('MST').locais.filter((l) => l.master).map((l) => l.endereco), ['M-01-01-04'], 'a M-01-01-01 foi aberta');
  LG = ok(sG.criarLista({ pedidos: [ped(703, [{ sku: 'MST', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
  assert.strictEqual(pegar(LG, 'MST'), 'M-01-01-01:2 M-01-01-04:1', 'a caixa aberta (2) antes da master fechada'); }

/* ═══ H — a 📦 caixa fechada INTEIRA (05/12, passo 3b — b3). O dono: "acho melhor pegar 1 cxa fechada + 2 soltas mesmo … senão
   ele vai pegar as 5 soltas, vai ter q abrir a caixa fechada com 10, e no fim deixar 3 na posição das soltas"; "Mas se tivesse
   20 soltas, aí pegava das 20 soltas". A solta cobre → só a solta; não cobre → as caixas fechadas inteiras que cabem, a solta no
   resto, e só então abrir caixa (a posição que cobre o resto de uma vez primeiro) ═══ */
{ let n = 0;
  const novo = () => { n++; const eH = GE.criar({ arquivo: path.join(dir, 'h' + n + '-estoque.json') }); return { eH, sH: GS.criar({ arquivo: path.join(dir, 'h' + n + '-separacao.json'), estoque: eH, ehDefeito }) }; };
  const contar = (eH, end, q, pc) => ok(eH.definir(Object.assign({ endereco: end, sku: 'CX', qtd: q, quem: 'joao', agora: agora() }, pc ? { master: true, por_caixa: pc } : pc === 0 ? { master: true } : { master: false })));
  const lista = (sH, q) => ok(sH.criarLista({ pedidos: [ped(800 + (++n), [{ sku: 'CX', qtd: q }])], quem: 'ana', agora: agora() })).lista;
  /* (as caixas fechadas e a aberta de uma posição: o que falta ÷ peças por caixa, e o resto — Codex #1147) */
  const cx = (q, pc) => (pc ? (Math.floor(q / pc) ? ' 📦' + Math.floor(q / pc) + 'x' + pc : '') + (q % pc ? ' abrir ' + (q % pc) + '/' + pc : '') : '');
  const ps = (l) => l.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + cx(p.qtd, p.por_caixa)).join(' | ');
  /* o caso do dono: 12, com 5 soltas e caixas de 10 → 1 caixa fechada + 2 soltas */
  let { eH, sH } = novo();
  contar(eH, 'H-01-01-01', 5); contar(eH, 'H-01-01-02', 30, 10);
  let L = lista(sH, 12);
  assert.strictEqual(ps(L), 'H-01-01-02:10 📦1x10 | H-01-01-01:2', '1 caixa fechada + 2 soltas');
  assert.deepStrictEqual(Object.keys(L.linhas[0].pegar[0]).sort(), ['endereco', 'falta', 'pegou', 'por_caixa', 'qtd', 'resta'], 'a posição da master leva as peças por caixa');
  assert.deepStrictEqual(Object.keys(L.linhas[0].pegar[1]).sort(), ['endereco', 'falta', 'pegou', 'qtd', 'resta'], 'a solta, como sempre');
  /* tirar a caixa inteira: a posição continua 📦 (20 = 2 caixas de 10) */
  ok(sH.bipar({ id: L.id, endereco: 'H-01-01-02', sku: 'CX', qtd: 10, envio: 'bip-cx-00001', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(eH.ondeEsta('CX').locais.map((l) => l.endereco + ':' + l.qtd + (l.master ? '📦' + l.por_caixa : '')), ['H-01-01-01:5', 'H-01-01-02:20📦10'], 'a caixa saiu inteira: a master continua fechada');
  /* com 20 soltas: só as soltas */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-01', 20); contar(eH, 'H-01-01-02', 30, 10);
  assert.strictEqual(ps(lista(sH, 12)), 'H-01-01-01:12', 'a solta cobre: só a solta');
  /* 7, com 5 soltas: as 5 soltas e abrir UMA caixa pro resto */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-01', 5); contar(eH, 'H-01-01-02', 30, 10);
  assert.strictEqual(ps(lista(sH, 7)), 'H-01-01-01:5 | H-01-01-02:2 abrir 2/10', 'nenhuma caixa inteira cabe: a solta e uma caixa aberta');
  /* 25, sem solta: 2 caixas fechadas e 5 de uma aberta, na mesma posição (uma entrada só) */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-02', 30, 10);
  L = lista(sH, 25);
  assert.strictEqual(ps(L), 'H-01-01-02:25 📦2x10 abrir 5/10');
  /* (Codex #1147) o bipe parcial: o que falta (15) é o que a tela diz — 1 fechada e 5 de uma aberta, não as 2 + 5 de antes */
  r = ok(sH.bipar({ id: L.id, endereco: 'H-01-01-02', sku: 'CX', qtd: 10, envio: 'bip-cx-00002', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.linhas[0].pegar[0].resta, r.lista.linhas[0].pegar[0].por_caixa, cx(r.lista.linhas[0].pegar[0].resta, 10)], [15, 10, ' 📦1x10 abrir 5/10']);
  /* duas masters: as inteiras da que tem menos primeiro, depois a outra; o resto abre uma caixa só (a que cobre) */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-02', 10, 10); contar(eH, 'H-01-01-03', 30, 10);
  assert.strictEqual(ps(lista(sH, 35)), 'H-01-01-02:10 📦1x10 | H-01-01-03:25 📦2x10 abrir 5/10');
  /* a reserva de outra lista conta: só sai caixa inteira do que está livre */
  assert.strictEqual(ps(lista(sH, 5)), 'H-01-01-03:5 abrir 5/10', 'a caixa que a outra lista já abriu (5 livres)');
  /* caixa inteira só do que está livre: 20 em caixas de 10, com 5 reservados por outra lista → 1 fechada + 5 da aberta */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-03', 20, 10);
  assert.strictEqual(ps(lista(sH, 5)), 'H-01-01-03:5 abrir 5/10');
  L = lista(sH, 25);
  assert.deepStrictEqual([ps(L), L.linhas[0].sem_posicao], ['H-01-01-03:15 📦1x10 abrir 5/10', 10], 'a segunda caixa já está aberta pela outra lista');
  /* abrir: a posição que cobre o resto de uma vez vem antes da que tem menos (não abre duas) — também sem as peças por caixa */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-02', 1, 0); contar(eH, 'H-01-01-03', 4, 0);
  assert.strictEqual(ps(lista(sH, 3)), 'H-01-01-03:3', 'a que cobre (4), não a de 1 + a de 4');
  assert.strictEqual(ps(lista(sH, 2)), 'H-01-01-02:1 | H-01-01-03:1', 'nenhuma cobre: a que tem menos primeiro, como sempre');
  /* sem as peças por caixa (a marca de antes do #1143): não sabe o que é caixa inteira — como antes, depois da solta */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-01', 5); contar(eH, 'H-01-01-02', 30, 0);
  assert.strictEqual(ps(lista(sH, 12)), 'H-01-01-01:5 | H-01-01-02:7');
  /* "não tem aqui" na solta: o resto abre a caixa da master que já está na lista — junto, na mesma posição */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-01', 5); contar(eH, 'H-01-01-02', 30, 10);
  L = lista(sH, 12);
  r = ok(sH.naoTem({ id: L.id, endereco: 'H-01-01-01', sku: 'CX', quem: 'ana', agora: agora() }));
  assert.strictEqual(ps(r.lista), 'H-01-01-02:12 📦1x10 abrir 2/10 | H-01-01-01:2', 'a caixa fechada e as 2 de uma aberta (a solta fica com o "não tinha")');
  /* (Codex #1147) o "não tem aqui" que junta numa posição que já estava na lista: a conta é do total (7 + 6 = 13 → 1 fechada e 3
     de uma aberta), não a soma de dois "abrir" (13 de uma caixa de 10) */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-01', 6, 6); contar(eH, 'H-01-01-02', 20, 10); contar(eH, 'H-01-01-03', 2);
  L = lista(sH, 15);
  assert.strictEqual(ps(L), 'H-01-01-01:6 📦1x6 | H-01-01-03:2 | H-01-01-02:7 abrir 7/10');
  r = ok(sH.naoTem({ id: L.id, endereco: 'H-01-01-01', sku: 'CX', quem: 'ana', agora: agora() }));
  assert.strictEqual(ps(r.lista), 'H-01-01-01:6 📦1x6 | H-01-01-03:2 | H-01-01-02:13 📦1x10 abrir 3/10');
  assert.strictEqual(r.lista.linhas[0].pegar[0].resta, 0, '(a de 6, dada como "não tem aqui")');
  /* o que não couber: sem posição, como sempre */
  ({ eH, sH } = novo());
  contar(eH, 'H-01-01-02', 20, 10);
  L = lista(sH, 23);
  assert.deepStrictEqual([ps(L), L.linhas[0].sem_posicao], ['H-01-01-02:20 📦2x10', 3]); }

/* ═══ I — (06/12) o que faltou de uma lista ENCERRADA volta na próxima ═══ */
{ let n = 0;
  const novo = () => { n++; const eI = GE.criar({ arquivo: path.join(dir, 'i' + n + '-estoque.json') }); return { eI, sI: GS.criar({ arquivo: path.join(dir, 'i' + n + '-separacao.json'), estoque: eI, ehDefeito }) }; };
  const pi = (id, itens, mkt) => ({ id, numero: 'N' + id, marketplace: mkt || 'ml', itens });
  const linhasDe = (l) => l.linhas.map((ln) => ln.sku + ':' + ln.qtd + (ln.sem_posicao ? ' (sem posição ' + ln.sem_posicao + ')' : '')).sort().join(' | ');
  let { eI, sI } = novo();
  ok(eI.definir({ endereco: 'I-01-01-01', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
  ok(eI.definir({ endereco: 'I-01-01-02', sku: 'B', qtd: 10, quem: 'joao', agora: agora() }));
  /* a lista de ontem: 701 (2 A + 1 B) e 702 (3 A); C não está contado (sem posição) */
  const L0 = ok(sI.criarLista({ pedidos: [pi(701, [{ sku: 'A', qtd: 2 }, { sku: 'B', qtd: 1 }, { sku: 'C', qtd: 1 }]), pi(702, [{ sku: 'A', qtd: 3 }])], mkt: 'ml', quem: 'ana', agora: agora() })).lista;
  assert.ok(!('por_pedido' in L0.linhas[0]), 'de quem é cada peça fica no arquivo, não vai pra quem chama');
  ok(sI.bipar({ id: L0.id, endereco: 'I-01-01-01', sku: 'A', qtd: 2, envio: 'bip-sob-00001', quem: 'ana', agora: agora() }));
  /* aberta: o que falta dela não vai em outra */
  assert.strictEqual(sI.criarLista({ pedidos: [], pendentes: ['701', '702'], mkt: 'ml', quem: 'ana', agora: agora() }).vazio, true, 'aberta: nada volta');
  ok(sI.encerrar({ id: L0.id, quem: 'ana', agora: agora() }));
  /* sem os pendentes (quem chama não disse quem ainda está na fila): não volta nada — como antes */
  assert.strictEqual(sI.criarLista({ pedidos: [], quem: 'ana', agora: agora() }).vazio, true, 'sem os pendentes, nada volta');
  /* outro marketplace: não leva */
  assert.strictEqual(sI.criarLista({ pedidos: [], pendentes: ['701', '702'], mkt: 'shopee', quem: 'ana', agora: agora() }).vazio, true, 'a encerrada do ML não vai numa da Shopee');
  /* a próxima: o que não foi bipado (3 A e 1 B), junto com um pedido novo (703: 1 A) — e (07/12) o C, fora do WMS (ele agora se
     conta na posição e se separa pela lista: a encerrada não o separou) */
  let L1 = ok(sI.criarLista({ pedidos: [pi(701, []), pi(703, [{ sku: 'A', qtd: 1 }])], pendentes: ['701', '702', '703'], mkt: 'ml', quem: 'beto', agora: agora() })).lista;
  assert.deepStrictEqual([linhasDe(L1), L1.pedidos.map((p) => p.id + (p.de ? '<' + (p.de === L0.id ? 'L0' : p.de) : '')).sort(), L1.sobras.map((x) => x.id === L0.id)],
    ['A:4 | B:1 | C:1 (sem posição 1)', ['701<L0', '702<L0', '703'], [true]], 'o que faltou de 701/702 e o novo 703; o 701 é o da lista de ontem (o 701 de novo, como pedido novo, não entra: ele está numa lista)');
  assert.deepStrictEqual(sI.listas().listas.find((x) => x.id === L0.id).sobra_levada, L1.id, 'a encerrada fica marcada: o resto foi pra esta');
  assert.strictEqual(sI.criarLista({ pedidos: [], pendentes: ['701', '702'], mkt: 'ml', quem: 'ana', agora: agora() }).vazio, true, 'e não vai pra uma terceira');
  /* cancelar a nova (nada pego): o resto da encerrada volta a ficar livre; o pedido novo também */
  ok(sI.cancelar({ id: L1.id, quem: 'beto', agora: agora() }));
  assert.strictEqual(sI.listas().listas.find((x) => x.id === L0.id).sobra_levada, undefined, 'cancelada a nova, a marca sai');
  /* o 702 saiu da fila (foi conferido — as peças pegas serviram a ele primeiro: 2 dos 3 A dele): do 701 faltam 2 A − (2 pegos −
     3 do 702 → 0) = 2, e o B dele */
  L1 = ok(sI.criarLista({ pedidos: [], pendentes: ['701'], quem: 'beto', agora: agora() })).lista;
  assert.deepStrictEqual([linhasDe(L1), L1.pedidos.map((p) => p.id), L1.mkt], ['A:2 | B:1 | C:1 (sem posição 1)', ['701'], null], 'o 702 conferido: só o do 701 (e a de "todos" leva a do ML)');
  /* a nova também encerrada (pegou 1 A): o que faltou dela vai na seguinte — a corrente, do 701 */
  ok(sI.bipar({ id: L1.id, endereco: 'I-01-01-01', sku: 'A', qtd: 1, envio: 'bip-sob-00002', quem: 'beto', agora: agora() }));
  ok(sI.encerrar({ id: L1.id, quem: 'beto', agora: agora() }));
  let L2 = ok(sI.criarLista({ pedidos: [], pendentes: ['701'], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([linhasDe(L2), L2.pedidos.map((p) => p.id), L2.sobras.map((x) => x.id === L1.id)], ['A:1 | B:1 | C:1 (sem posição 1)', ['701'], [true]], 'a corrente: só a última encerrada, com o que ainda falta');
  /* a corrente lembra de quem é cada peça: o que veio do 701 (1 A e o B) e um pedido novo (703: 1 A) na mesma lista; pegou 1 A;
     o 701 saiu — a peça pega serviu a ele, e do 703 ainda falta 1 */
  ok(sI.cancelar({ id: L2.id, quem: 'ana', agora: agora() }));
  { const L3 = ok(sI.criarLista({ pedidos: [pi(703, [{ sku: 'A', qtd: 1 }])], pendentes: ['701', '703'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(linhasDe(L3), 'A:2 | B:1 | C:1 (sem posição 1)');
    ok(sI.bipar({ id: L3.id, endereco: 'I-01-01-01', sku: 'A', qtd: 1, envio: 'bip-sob-00004', quem: 'ana', agora: agora() }));
    ok(sI.encerrar({ id: L3.id, quem: 'ana', agora: agora() }));
    const L4 = ok(sI.criarLista({ pedidos: [], pendentes: ['703'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([linhasDe(L4), L4.pedidos.map((p) => p.id)], ['A:1', ['703']], 'só o do 703 (o B era do 701, que saiu)');
    L2 = L4; }
  /* (Codex #1152) a corrente leva a precisão INTEIRA de cada pedido e o pego que já serve a eles — não o resto repartido pela ordem
     dos pedidos: 711 e 712 com 1 E cada, 1 pego; a seguinte (com os dois na fila) encerrada sem pegar nada; o 711 conferido com a
     peça pega — o E do 712 volta (repartido, o resto ia só no 711, e o do 712 se perdia) */
  { ok(eI.definir({ endereco: 'I-01-01-05', sku: 'E', qtd: 10, quem: 'joao', agora: agora() }));
    const E0 = ok(sI.criarLista({ pedidos: [pi(711, [{ sku: 'E', qtd: 1 }]), pi(712, [{ sku: 'E', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    ok(sI.bipar({ id: E0.id, endereco: 'I-01-01-05', sku: 'E', qtd: 1, envio: 'bip-sob-00011', quem: 'ana', agora: agora() }));
    ok(sI.encerrar({ id: E0.id, quem: 'ana', agora: agora() }));
    const E1 = ok(sI.criarLista({ pedidos: [], pendentes: ['711', '712'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([linhasDe(E1), E1.pedidos.map((p) => p.id).sort()], ['E:1', ['711', '712']], 'a seguinte: 1 E, dos dois pedidos');
    ok(sI.encerrar({ id: E1.id, quem: 'ana', agora: agora() }));
    const E2 = ok(sI.criarLista({ pedidos: [], pendentes: ['712'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([linhasDe(E2), E2.pedidos.map((p) => p.id)], ['E:1', ['712']], 'o 711 conferido com a peça pega: o E do 712 volta');
    /* e os dois na fila de novo, com a seguinte que pegou: nada mais volta (a peça de antes e a de agora servem aos dois) */
    ok(sI.cancelar({ id: E2.id, quem: 'ana', agora: agora() }));
    const E3 = ok(sI.criarLista({ pedidos: [], pendentes: ['711', '712'], quem: 'ana', agora: agora() })).lista;
    ok(sI.bipar({ id: E3.id, endereco: 'I-01-01-05', sku: 'E', qtd: 1, envio: 'bip-sob-00012', quem: 'ana', agora: agora() }));
    assert.strictEqual(sI.listas().listas.find((x) => x.id === E3.id).estado, 'concluida', 'pegou o que faltava: a seguinte concluída'); }
  /* o 701 também saiu: nada mais volta */
  ok(sI.cancelar({ id: L2.id, quem: 'ana', agora: agora() }));
  assert.strictEqual(sI.criarLista({ pedidos: [], pendentes: [], quem: 'ana', agora: agora() }).vazio, true, 'ninguém mais na fila: nada volta');
  /* a lista de antes desta versão (sem de quem é cada peça): o que ficou sem pegar, se algum pedido dela ainda está na fila */
  ({ eI, sI } = novo());
  ok(eI.definir({ endereco: 'I-01-01-01', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
  const V = ok(sI.criarLista({ pedidos: [pi(801, [{ sku: 'A', qtd: 4 }]), pi(802, [{ sku: 'A', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  ok(sI.bipar({ id: V.id, endereco: 'I-01-01-01', sku: 'A', qtd: 1, envio: 'bip-sob-00003', quem: 'ana', agora: agora() }));
  ok(sI.encerrar({ id: V.id, quem: 'ana', agora: agora() }));
  { const arq = path.join(dir, 'i' + n + '-separacao.json'), dd = JSON.parse(fs.readFileSync(arq, 'utf8'));
    for (const ln of dd.listas[V.id].linhas) delete ln.por_pedido;
    fs.writeFileSync(arq, JSON.stringify(dd)); }
  assert.strictEqual(sI.criarLista({ pedidos: [], pendentes: ['999'], quem: 'ana', agora: agora() }).vazio, true, 'nenhum pedido dela na fila');
  const V2 = ok(sI.criarLista({ pedidos: [], pendentes: ['802'], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([linhasDe(V2), V2.pedidos.map((p) => p.id)], ['A:4', ['802']], 'o que ficou sem pegar (4), com o pedido dela que ainda está na fila');
  /* e a reserva: o que voltou é reservado na lista nova, de onde tem menos, como sempre */
  assert.deepStrictEqual(sI.reservas().reservas, { 'I-01-01-01|A': 4 }); }

/* ═══ J — (06/12) o que as listas já tiraram pros pedidos que ainda estão na fila: a aprovação desconta da fila ═══ */
{ const eJ = GE.criar({ arquivo: path.join(dir, 'j-estoque.json') }), arqJ = path.join(dir, 'j-separacao.json');
  const sJ = GS.criar({ arquivo: arqJ, estoque: eJ, ehDefeito });
  ok(eJ.definir({ endereco: 'J-01-01-01', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
  const pj = (id, q) => ({ id, numero: 'N' + id, marketplace: 'ml', itens: [{ sku: 'A', qtd: q }] });
  const LJ = ok(sJ.criarLista({ pedidos: [pj(901, 2), pj(902, 3)], quem: 'ana', agora: agora() })).lista;
  const sep = (fila) => GS.separadoDaFila(arqJ, 'a', fila, (k) => eJ.recontagensDe(k));
  assert.deepStrictEqual([sep(['901', '902']), sep(new Set(['901', '902']))], [0, 0], 'nada pego: nada');
  ok(sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'A', qtd: 3, envio: 'bip-sepj-0001', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([sep(['901', '902']), sep(['902']), sep(['901']), sep([]), GS.separadoDaFila(arqJ, 'B', ['901', '902'], (k) => eJ.recontagensDe(k))], [3, 1, 0, 0, 0],
    'pegou 3: os dois na fila → 3; o 901 conferido (2) → do 902, 1; o 902 conferido (3) → o 901 não tem nada pego; outro produto, 0');
  /* sem a contagem (ou a que não lê): 0 — não dá pra saber se uma recontagem cobriu o bipe */
  assert.deepStrictEqual([GS.separadoDaFila(arqJ, 'A', ['901', '902']), GS.separadoDaFila(arqJ, 'A', ['901', '902'], () => ({ ok: false, erro: 'x' })),
    GS.separadoDaFila(arqJ, 'A', ['901', '902'], () => ({ ok: false, recontagens: {}, desde: '2000-01-01T00:00:00.000Z' })),
    GS.separadoDaFila(arqJ, 'A', ['901', '902'], () => ({ ok: true, recontagens: {}, desde: null }))], [0, 0, 0, 0], 'sem a contagem, a que não lê, a que ainda não lembra');
  /* o bipe de antes desta versão (sem a hora): a da criação da lista — a contagem da posição é de antes dela, então conta */
  { const d = JSON.parse(fs.readFileSync(arqJ, 'utf8')); for (const ln of d.listas[LJ.id].linhas) for (const p of ln.pegar) for (const x of p.envios) delete x.em; fs.writeFileSync(arqJ, JSON.stringify(d)); }
  assert.strictEqual(sep(['901', '902']), 3, 'sem a hora do bipe: a da lista (depois da contagem)');
  { const d = JSON.parse(fs.readFileSync(arqJ, 'utf8')), era = d.listas[LJ.id].criada_em; delete d.listas[LJ.id].criada_em; fs.writeFileSync(arqJ, JSON.stringify(d));
    assert.strictEqual(sep(['901', '902']), 0, 'sem hora nenhuma: não conta');
    d.listas[LJ.id].criada_em = era; fs.writeFileSync(arqJ, JSON.stringify(d)); }
  /* a lista de antes do por_pedido: só se todos os pedidos dela ainda estão na fila */
  { const d = JSON.parse(fs.readFileSync(arqJ, 'utf8')); for (const ln of d.listas[LJ.id].linhas) delete ln.por_pedido; fs.writeFileSync(arqJ, JSON.stringify(d)); }
  assert.deepStrictEqual([sep(['901', '902']), sep(['902'])], [3, 0]);
  /* a cancelada não conta; o arquivo que não lê: 0 (a fila fica inteira — bloqueia, nunca libera no escuro) */
  { const d = JSON.parse(fs.readFileSync(arqJ, 'utf8')); d.listas[LJ.id].estado = 'cancelada'; fs.writeFileSync(arqJ, JSON.stringify(d)); }
  assert.strictEqual(sep(['901', '902']), 0);
  /* (a corrente) 921 e 922 com 1 A cada; a 1ª pegou 1 e foi encerrada; a seguinte (com o resto, dos dois) pegou o outro: os dois
     na fila, 2; o 921 conferido (com a peça da 1ª), 1 — a peça da seguinte é do 922 (sem o pego de antes, a seguinte daria 0) */
  { const eK = GE.criar({ arquivo: path.join(dir, 'j2-estoque.json') }), arqK = path.join(dir, 'j2-separacao.json');
    const sK = GS.criar({ arquivo: arqK, estoque: eK, ehDefeito });
    ok(eK.definir({ endereco: 'J-01-01-02', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
    const K0 = ok(sK.criarLista({ pedidos: [pj(921, 1), pj(922, 1)], quem: 'ana', agora: agora() })).lista;
    ok(sK.bipar({ id: K0.id, endereco: 'J-01-01-02', sku: 'A', qtd: 1, envio: 'bip-sepj-0011', quem: 'ana', agora: agora() }));
    ok(sK.encerrar({ id: K0.id, quem: 'ana', agora: agora() }));
    const K1 = ok(sK.criarLista({ pedidos: [], pendentes: ['921', '922'], quem: 'ana', agora: agora() })).lista;
    const sepK = (fila) => GS.separadoDaFila(arqK, 'A', fila, (k) => eK.recontagensDe(k));
    assert.deepStrictEqual([sepK(['921', '922']), sepK(['922'])], [1, 0], 'a seguinte sem pegar: a peça da 1ª (do 921, se ele saiu)');
    ok(sK.bipar({ id: K1.id, endereco: 'J-01-01-02', sku: 'A', qtd: 1, envio: 'bip-sepj-0012', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sepK(['921', '922']), sepK(['922']), sepK(['921']), sepK([])], [2, 1, 1, 0], 'a seguinte pegou o outro: os dois → 2; um conferido → 1; nenhum → 0');
    /* (Codex #1155) a seguinte com um pedido NOVO (923, 1 A) junto: pegou 1 dele; o 923 conferido — das 3 peças pegas (2 + 1),
       uma foi pro 923: pros 921 e 922 ficam 2. Com o 921 também conferido, 1. (Por lista, a peça da 1ª servia ao 923, e a
       aprovação liberava o produto com peça ainda pra sair) */
    const KX = ok(sK.criarLista({ pedidos: [pj(931, 1), pj(932, 1)], quem: 'ana', agora: agora() })).lista;
    ok(sK.bipar({ id: KX.id, endereco: 'J-01-01-02', sku: 'A', qtd: 1, envio: 'bip-sepj-0013', quem: 'ana', agora: agora() }));
    ok(sK.encerrar({ id: KX.id, quem: 'ana', agora: agora() }));
    const KY = ok(sK.criarLista({ pedidos: [pj(933, 1)], pendentes: ['931', '932', '933'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(KY.linhas.map((ln) => ln.sku + ':' + ln.qtd), ['A:2'], 'a seguinte: o 1 que faltou dos 931/932 e o 933');
    ok(sK.bipar({ id: KY.id, endereco: 'J-01-01-02', sku: 'A', qtd: 1, envio: 'bip-sepj-0014', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sepK(['931', '932']), sepK(['932']), sepK(['931', '932', '933'])], [1, 0, 2], 'o 933 saiu: das 2 pegas, 1 pros 931/932; com o 931 também, 0; todos na fila, 2');
    /* listas sem pedido em comum não se misturam: o pedido que saiu de uma não leva a peça da outra */
    const KA = ok(sK.criarLista({ pedidos: [pj(941, 1)], quem: 'ana', agora: agora() })).lista;
    const KB = ok(sK.criarLista({ pedidos: [pj(942, 1)], quem: 'ana', agora: agora() })).lista;
    ok(sK.bipar({ id: KB.id, endereco: 'J-01-01-02', sku: 'A', qtd: 1, envio: 'bip-sepj-0015', quem: 'ana', agora: agora() }));
    assert.strictEqual(sepK(['942']), 1, 'o 941 (de outra lista, nada pego) saiu: a peça do 942 continua dele');
    void KA; }
  fs.writeFileSync(arqJ, '{ quebrado');
  assert.deepStrictEqual([sep(['901', '902']), GS.separadoDaFila(path.join(dir, 'nao-existe.json'), 'A', ['901'], (k) => eJ.recontagensDe(k)), GS.separadoDaFila('', 'A', ['901'], (k) => eJ.recontagensDe(k))], [0, 0, 0]);
  /* ── (Codex #1155, 2ª) o bipe que uma RECONTAGEM da posição já cobriu não conta: contou 10 A, pedido de 2 A, bipou 1 sem
     tirar (o erro) e recontou a posição: 10. A contagem diz o que está lá — a peça não saiu; descontar deixava a aprovação
     sem o pedido em aberto com a peça ainda na prateleira. O bipe de DEPOIS da recontagem conta de novo ── */
  { const eR = GE.criar({ arquivo: path.join(dir, 'j3-estoque.json') }), arqR = path.join(dir, 'j3-separacao.json');
    const sR = GS.criar({ arquivo: arqR, estoque: eR, ehDefeito });
    let perguntas = 0;
    const ct = (k) => { perguntas++; return eR.recontagensDe(k); }, sepR = (sku, fila) => GS.separadoDaFila(arqR, sku, fila, ct);
    ok(eR.definir({ endereco: 'J-02-01-01', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
    ok(eR.definir({ endereco: 'J-02-01-03', sku: 'C', qtd: 1, quem: 'joao', agora: agora() }));
    ok(eR.definir({ endereco: 'J-02-01-04', sku: 'D', qtd: 5, quem: 'joao', agora: agora() }));
    ok(eR.definir({ endereco: 'J-02-01-05', sku: 'D', qtd: 5, quem: 'joao', agora: agora() }));
    const pr = (id, sku, q) => ({ id, numero: 'N' + id, marketplace: 'ml', itens: [{ sku, qtd: q }] });
    const R = ok(sR.criarLista({ pedidos: [pr(951, 'A', 2), pr(952, 'C', 1), pr(953, 'D', 1)], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([sepR('A', ['951']), perguntas], [0, 0], 'nada pego: a contagem nem é perguntada');
    ok(sR.bipar({ id: R.id, endereco: 'J-02-01-01', sku: 'A', qtd: 1, envio: 'bip-sepr-0001', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sepR('A', ['951']), sepR('A', ['999']), perguntas], [1, 0, 1], 'bipou 1: 1 (com o pedido fora da fila, 0 — sem perguntar à contagem)');
    ok(eR.definir({ endereco: 'J-02-01-01', sku: 'A', qtd: 10, quem: 'joao', agora: agora() }));
    assert.strictEqual(sepR('A', ['951']), 0, 'recontou a posição depois do bipe: a peça não saiu — 0');
    ok(sR.bipar({ id: R.id, endereco: 'J-02-01-01', sku: 'A', qtd: 1, envio: 'bip-sepr-0002', quem: 'ana', agora: agora() }));
    assert.strictEqual(sepR('A', ['951']), 1, 'o bipe de depois da recontagem conta (o bipe não é recontagem: o de antes continua coberto)');
    { const d = JSON.parse(fs.readFileSync(arqR, 'utf8')); for (const ln of d.listas[R.id].linhas) for (const p of ln.pegar) for (const x of p.envios) delete x.em; fs.writeFileSync(arqR, JSON.stringify(d)); }
    assert.strictEqual(sepR('A', ['951']), 0, 'sem a hora dos bipes: a da lista, de antes da recontagem — nenhum conta');
    /* a posição que o bipe esvaziou (sem contagem nela) conta; a recontagem de OUTRA posição do produto não cobre o bipe */
    ok(sR.bipar({ id: R.id, endereco: 'J-02-01-03', sku: 'C', qtd: 1, envio: 'bip-sepr-0003', quem: 'ana', agora: agora() }));
    assert.strictEqual(sepR('C', ['952']), 1, 'esvaziou a posição: conta');
    const posD = R.linhas.find((ln) => ln.sku === 'D').pegar[0].endereco, outraD = posD === 'J-02-01-04' ? 'J-02-01-05' : 'J-02-01-04';
    ok(sR.bipar({ id: R.id, endereco: posD, sku: 'D', qtd: 1, envio: 'bip-sepr-0004', quem: 'ana', agora: agora() }));
    ok(eR.definir({ endereco: outraD, sku: 'D', qtd: 5, quem: 'joao', agora: agora() }));
    assert.strictEqual(sepR('D', ['953']), 1, 'recontou a outra posição: o bipe continua');
    ok(eR.definir({ endereco: posD, sku: 'D', qtd: 5, quem: 'joao', agora: agora() }));
    assert.strictEqual(sepR('D', ['953']), 0, 'recontou a do bipe: coberto');
    /* (Codex #1155, 3ª) a recontagem fica lembrada: o ➡️ Mover que leva tudo da posição recontada, ou que traz pra ela uma
       contagem mais velha, não traz o bipe de volta */
    ok(eR.mover({ de: posD, para: outraD, sku: 'D', qtd: 5, quem: 'joao', agora: agora() }));
    assert.deepStrictEqual([eR.ondeEsta('D').locais.map((l) => l.endereco), sepR('D', ['953'])], [[outraD], 0], 'levou tudo da posição recontada: continua coberto');
    ok(eR.mover({ de: outraD, para: posD, sku: 'D', qtd: 2, quem: 'joao', agora: agora() }));
    assert.strictEqual(sepR('D', ['953']), 0, 'trouxe de volta (com a contagem mais velha da outra): continua coberto');
    /* o bipe de antes de a contagem lembrar não conta (não dá pra saber se uma recontagem cobriu) */
    { const arqE = path.join(dir, 'j3-estoque.json'), d = JSON.parse(fs.readFileSync(arqE, 'utf8')), era = d.recontado_desde;
      d.recontado_desde = new Date(t + 1).toISOString(); fs.writeFileSync(arqE, JSON.stringify(d));
      assert.strictEqual(sepR('C', ['952']), 0, 'o bipe de antes do `desde`: não conta');
      d.recontado_desde = era; fs.writeFileSync(arqE, JSON.stringify(d));
      assert.strictEqual(sepR('C', ['952']), 1); }
    /* ── (Codex #1155, 2ª) o arquivo é lido uma vez por versão: a aprovação pergunta de cada produto ── */
    const lerOrig = fs.readFileSync, statOrig = fs.statSync;
    let lidos = 0, statFixo = false;
    fs.readFileSync = function (f) { if (String(f) === arqR) lidos++; return lerOrig.apply(this, arguments); };
    fs.statSync = function (f) { return statFixo && String(f) === arqR ? { ino: 1, mtimeMs: 1, size: 1 } : statOrig.apply(this, arguments); };
    try {
      ok(eR.definir({ endereco: 'J-02-01-04', sku: 'E', qtd: 3, quem: 'joao', agora: agora() }));
      { const d = JSON.parse(lerOrig(arqR, 'utf8')); d.outra_versao = 1; fs.writeFileSync(arqR, JSON.stringify(d)); }   /* (outra versão no disco) */
      lidos = 0;
      const r1 = [sepR('A', ['951']), sepR('C', ['952']), sepR('D', ['953']), sepR('E', ['954']), sepR('A', ['951'])];
      assert.deepStrictEqual([r1, lidos], [[0, 1, 0, 0, 0], 1], 'cinco perguntas, uma leitura');
      const R2 = ok(sR.criarLista({ pedidos: [pr(954, 'E', 1)], quem: 'ana', agora: agora() })).lista;
      ok(sR.bipar({ id: R2.id, endereco: 'J-02-01-04', sku: 'E', qtd: 1, envio: 'bip-sepr-0005', quem: 'ana', agora: agora() }));
      lidos = 0;
      assert.deepStrictEqual([sepR('E', ['954']), sepR('C', ['952']), lidos], [1, 1, 1], 'a lista gravou: lê de novo (uma vez), com o bipe novo');
      /* a gravação desta peça esquece o guardado mesmo que o disco pareça o mesmo (o relógio do arquivo é grosso) */
      statFixo = true;
      sepR('E', ['954']);
      const R3 = ok(sR.criarLista({ pedidos: [pr(955, 'E', 1)], quem: 'ana', agora: agora() })).lista;
      ok(sR.bipar({ id: R3.id, endereco: 'J-02-01-04', sku: 'E', qtd: 1, envio: 'bip-sepr-0006', quem: 'ana', agora: agora() }));
      assert.strictEqual(sepR('E', ['954', '955']), 2, 'gravou: o bipe novo aparece');
    } finally { fs.readFileSync = lerOrig; fs.statSync = statOrig; }
    /* a recontagem fica lembrada por 30 dias: passou disso, sai — e o `desde` anda junto (o bipe de antes dele não conta) */
    const longe = t + 31 * 86400000;
    assert.ok(eR.recontagensDe('D').recontagens[posD], 'a recontagem da D lembrada');
    ok(eR.definir({ endereco: 'J-02-01-07', sku: 'F', qtd: 1, quem: 'joao', agora: longe }));
    assert.deepStrictEqual([eR.recontagensDe('D'), eR.recontagensDe('F').recontagens, sepR('E', ['954', '955'])],
      [{ ok: true, recontagens: {}, desde: new Date(longe - 30 * 86400000).toISOString() }, { 'J-02-01-07': new Date(longe).toISOString() }, 0],
      'passou de 30 dias: a da D saiu, a da F ficou; os bipes de antes do `desde` não contam');
    /* o bipe de depois, numa posição cuja contagem saiu da lembrança (não foi recontada desde então): conta */
    const R4 = ok(sR.criarLista({ pedidos: [pr(956, 'E', 1)], quem: 'ana', agora: longe + 1000 })).lista;
    ok(sR.bipar({ id: R4.id, endereco: 'J-02-01-04', sku: 'E', qtd: 1, envio: 'bip-sepr-0007', quem: 'ana', agora: longe + 2000 }));
    assert.deepStrictEqual([eR.recontagensDe('E').recontagens, sepR('E', ['956'])], [{}, 1], 'sem recontagem lembrada da posição: o bipe conta'); } }

/* ═══ F — arquivo que não lê não vira "sem listas" ═══ */
{ const ruim = path.join(dir, 'ruim.json'); fs.writeFileSync(ruim, '{ quebrado');
  const sr = GS.criar({ arquivo: ruim, estoque: e, ehDefeito });
  assert.deepStrictEqual([sr.listas().ok, sr.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 1 }])], quem: 'x' }).ok, sr.bipar({ id: 'x', endereco: 'A', sku: 'P1', qtd: 1, envio: 'bip-ruim-0001' }).st, fs.readFileSync(ruim, 'utf8')],
    [false, false, 500, '{ quebrado'], 'nada foi gravado por cima');
  assert.throws(() => GS.criar({ arquivo: ruim, estoque: e }), /falta/); }

/* ═══ X — (06/12, b3 2ª parte) A 📦 CAIXA ABERTA É FECHADA NA HORA. O dono: "abrir uma, separar o necessário, dizer pra onde vão
   as peças que sobraram (a posição de unidade solta daquele produto), e a master vazia sai. Nunca deixar uma caixa master
   semiaberta"; e a caixa que veio com outra quantidade: "pergunta pro estoquista confirmar se só aquela que mudou ou se todas da
   posição também mudam" ═══ */
{ let n = 0;
  const novo = () => { n++; const eX = GE.criar({ arquivo: path.join(dir, 'x' + n + '-estoque.json') }); return { eX, sX: GS.criar({ arquivo: path.join(dir, 'x' + n + '-separacao.json'), estoque: eX, ehDefeito }), arqX: path.join(dir, 'x' + n + '-separacao.json'), arqEX: path.join(dir, 'x' + n + '-estoque.json') }; };
  const contar = (eX, end, q, pc) => ok(eX.definir(Object.assign({ endereco: end, sku: 'CXA', qtd: q, quem: 'joao', agora: agora() }, pc ? { master: true, por_caixa: pc } : { master: false })));
  const lista = (sX, q) => ok(sX.criarLista({ pedidos: [ped(1800 + (++n), [{ sku: 'CXA', qtd: q }])], quem: 'ana', agora: agora() })).lista;
  const bip = (sX, L, end, q) => ok(sX.bipar({ id: L.id, endereco: end, sku: 'CXA', qtd: q, envio: 'bip-cxa-' + String(++n).padStart(4, '0'), quem: 'ana', agora: agora() }));
  const fechar = (sX, L, o) => sX.fecharCaixa(Object.assign({ id: L.id, endereco: 'X-01-01-02', sku: 'CXA', quem: 'ana', agora: agora() }, o));
  const onde = (eX) => eX.ondeEsta('CXA').locais.map((l) => l.endereco + ':' + l.qtd + (l.master ? '📦' + l.por_caixa : ''));
  /* 7, com 4 soltas e caixas de 10: as 4 soltas e 3 de uma caixa aberta */
  let { eX, sX, arqX } = novo();
  contar(eX, 'X-01-01-01', 4); contar(eX, 'X-01-01-02', 30, 10);
  let L = lista(sX, 7);
  bip(sX, L, 'X-01-01-01', 4);
  r = bip(sX, L, 'X-01-01-02', 2);
  assert.deepStrictEqual([r.lista.caixas_abertas, r.lista.linhas[0].pegar[1].caixa_aberta, r.lista.linhas[0].pegar[1].resta], [0, undefined, 1], 'falta separar dela: a caixa ainda não espera ser fechada');
  r = bip(sX, L, 'X-01-01-02', 1);
  assert.deepStrictEqual([r.lista.estado, r.lista.a_pegar, r.lista.caixas_abertas, r.lista.linhas[0].pegar[1].caixa_aberta, onde(eX)],
    ['aberta', 0, 1, { tirado: 3, por_caixa: 10, soltas: [] }, ['X-01-01-02:27']], 'tudo pego, mas a caixa aberta segura a lista (a posição sem a marca: 27)');
  /* o que não fecha: sem a posição das soltas, a mesma posição, a caixa com menos do que saiu dela, a posição que não abriu caixa */
  assert.deepStrictEqual([fechar(sX, L, { tinha: 10 }), fechar(sX, L, { tinha: 10, para: 'X-01-01-02' }), fechar(sX, L, { tinha: 2, para: 'X-01-01-01' }), fechar(sX, L, { endereco: 'X-01-01-01', tinha: 10, para: 'X-01-01-03' })].map((x) => [x.ok, x.erro]),
    [[false, 'bipe a posição pra onde vão as 7 que sobraram'], [false, 'as que sobraram não ficam em X-01-01-02 (lá fica só caixa fechada) — leve pra posição das soltas'],
      [false, 'a caixa tinha quantas? (pelo menos as 3 que saíram dela)'], [false, 'a lista não abriu caixa em X-01-01-01']]);
  assert.deepStrictEqual(onde(eX), ['X-01-01-02:27'], 'nada mudou');
  /* a caixa tinha 10: as 7 vão pras soltas, a master volta a ser 2 caixas fechadas, e a lista conclui */
  r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-01', envio: 'cx-fecha-0001' }));
  assert.deepStrictEqual([r.fechadas, r.por_caixa, r.sobra, r.para, r.ajuste, r.lista.estado, r.lista.caixas_abertas, onde(eX)],
    [2, 10, 7, 'X-01-01-01', 0, 'concluida', 0, ['X-01-01-01:7', 'X-01-01-02:20📦10']]);
  { const c = JSON.parse(fs.readFileSync(arqX, 'utf8')).listas[L.id].linhas[0].pegar[1].caixa;
    assert.deepStrictEqual([c.tinha, c.todas, c.sobra, c.para, c.quem], [10, false, 7, 'X-01-01-01', 'ana'], 'a lista guarda como fechou'); }
  { const h = eX.historico({}).linhas[0];
    assert.deepStrictEqual([h.tipo, h.qtd, h.motivo, h.celulas], ['mover', 7, 'sobra da caixa master aberta', [{ endereco: 'X-01-01-02', antes: 27, depois: 20 }, { endereco: 'X-01-01-01', antes: 0, depois: 7 }]], 'o 🕘 Histórico'); }
  /* a repetição (a resposta se perdeu): o de antes, sem mover de novo; a caixa fechada não fecha de novo */
  r = eX.fecharCaixa({ endereco: 'X-01-01-02', sku: 'CXA', tirado: 3, por_caixa: 10, tinha: 10, para: 'X-01-01-01', envio: 'cx-fecha-0001', quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.repetido, r.sobra, onde(eX)], [true, true, 7, ['X-01-01-01:7', 'X-01-01-02:20📦10']]);
  assert.strictEqual(fechar(sX, L, { tinha: 10, para: 'X-01-01-01' }).erro, 'essa lista já foi concluída', 'a lista concluiu');
  /* SÓ ESTA caixa tinha 12 (as fechadas continuam 10): a posição ganha as 2 a mais (o ajuste, no 🕘 Histórico) e as 9 vão pras soltas */
  ({ eX, sX, arqX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 12, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.fechadas, r.por_caixa, r.sobra, r.ajuste, onde(eX), eX.caixaDe('CXA').por_caixa], [2, 10, 9, 2, ['X-01-01-02:20📦10', 'X-01-01-05:9'], 10]);
  { const [mv, aj] = eX.historico({}).linhas;
    assert.deepStrictEqual([aj.tipo, aj.motivo, aj.celulas, mv.tipo, mv.celulas], ['contagem', 'a caixa master aberta tinha 12', [{ endereco: 'X-01-01-02', antes: 27, depois: 29 }],
      'mover', [{ endereco: 'X-01-01-02', antes: 29, depois: 20 }, { endereco: 'X-01-01-05', antes: 0, depois: 9 }]]); }
  /* TODAS as caixas da posição têm 12: as peças por caixa da posição (e a última conhecida do produto) viram 12, o total muda */
  ({ eX, sX, arqX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 12, todas: true, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.fechadas, r.por_caixa, r.sobra, r.ajuste, onde(eX), eX.caixaDe('CXA').por_caixa], [2, 12, 9, 6, ['X-01-01-02:24📦12', 'X-01-01-05:9'], 12]);
  assert.strictEqual(eX.historico({}).linhas[1].motivo, 'a caixa master aberta tinha 12 (todas de X-01-01-02)');
  assert.deepStrictEqual([r.lista.linhas[0].pegar[0].por_caixa, r.lista.linhas[0].pegar[0].caixa.pegou], [12, 3], '(Codex #1156) a posição na lista com as caixas de agora, e o que já tinha saído quando fechou');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(arqX, 'utf8')).listas[L.id].linhas[0].pegar[0].caixa.todas, true);
  /* a caixa tinha só as que saíram: não sobra nada (sem posição pra levar), a posição perde as que contava a mais */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 3 }));
  assert.deepStrictEqual([r.fechadas, r.sobra, r.para, r.ajuste, r.lista.estado, onde(eX)], [2, 0, null, -7, 'concluida', ['X-01-01-02:20📦10']]);
  /* a caixa aberta era a ÚLTIMA: a posição fica sem o produto (a master vazia sai) */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 10, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.fechadas, r.sobra, onde(eX)], [0, 7, ['X-01-01-05:7']]);
  let arqEX;
  ({ eX, sX, arqEX } = novo());
  contar(eX, 'X-01-01-02', 10, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 3 }));
  { const cru = JSON.parse(fs.readFileSync(arqEX, 'utf8'));
    assert.deepStrictEqual([r.fechadas, r.sobra, onde(eX), cru.itens['X-01-01-02'], cru.zerados.CXA && cru.zerados.CXA.em], [0, 0, [], undefined, 'X-01-01-02'], 'a última, sem sobra: a posição fica sem o produto — "contado 0"');
    /* (Codex #1156) e a foto do Bling dela fica (a do último bipe), como a da separação que esvazia: a aprovação aceita o zero */
    assert.deepStrictEqual([cru.refZero.CXA.length, cru.refZero.CXA[0].endereco, cru.refZero.CXA[0].defeito, !!cru.refZero.CXA[0].id], [1, 'X-01-01-02', false, true]);
    const pr = eX.resumo().produtos.find((x) => x.chave === 'CXA' || x.sku === 'CXA');
    assert.deepStrictEqual([pr.total, pr.refs.length > 0], [0, true], 'no resumo: zero, com a foto'); }
  /* a posição das soltas que é de 📦 caixa master fechada do produto: não (juntar solta com caixa fechada) */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10); contar(eX, 'X-01-01-06', 20, 10);
  L = lista(sX, 13);
  assert.deepStrictEqual(L.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd), ['X-01-01-06:13'], '(1 caixa inteira e 3 de uma aberta, da que tem menos)');
  bip(sX, L, 'X-01-01-06', 13);
  r = fechar(sX, L, { endereco: 'X-01-01-06', tinha: 10, para: 'X-01-01-02' });
  assert.deepStrictEqual([r.ok, r.erro], [false, 'X-01-01-02 é de 📦 caixa master fechada desse produto — leve as soltas pra posição das soltas']);
  /* a posição CONTADA DE NOVO depois do bipe: com a marca (já em caixas fechadas) → fecha o passo sem mexer; sem fechar a conta
     (contada, mexida) → `mudou`, fecha o passo com o aviso — quem contou depois manda */
  contar(eX, 'X-01-01-06', 10, 10);
  r = ok(fechar(sX, L, { endereco: 'X-01-01-06', tinha: 10, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.ja_fechada, r.lista.estado, onde(eX)], [true, 'concluida', ['X-01-01-02:30📦10', 'X-01-01-06:10📦10']]);
  ({ eX, sX, arqX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  contar(eX, 'X-01-01-02', 24);
  r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.mudou, /foi contada ou mexida depois da separação \(tem 24\)/.test(r.aviso), r.lista.estado, onde(eX), JSON.parse(fs.readFileSync(arqX, 'utf8')).listas[L.id].linhas[0].pegar[0].caixa.mudou],
    [true, true, 'concluida', ['X-01-01-02:24'], true]);
  /* (Codex #1156) a recontagem (ou o ➡️ Mover) DEPOIS do bipe que ainda fecha a conta de caixas: também `mudou` — 37 soltas
     contadas não viram 3 caixas e uma aberta */
  for (const mexer of [(eY) => contar(eY, 'X-01-01-02', 37), (eY) => { contar(eY, 'X-01-01-08', 10); ok(eY.mover({ de: 'X-01-01-08', para: 'X-01-01-02', sku: 'CXA', qtd: 10, quem: 'joao', agora: agora() })); }]) {
    ({ eX, sX } = novo());
    contar(eX, 'X-01-01-02', 30, 10);
    L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
    mexer(eX);
    const antesDele = onde(eX);
    r = ok(fechar(sX, L, { tinha: 12, todas: true, para: 'X-01-01-05' }));
    assert.deepStrictEqual([r.mudou, r.lista.estado, onde(eX), eX.caixaDe('CXA').por_caixa], [true, 'concluida', antesDele, 10], 'mexida depois do bipe: nada muda');
  }
  /* (Codex #1156) TODAS as caixas com outra quantidade e outra lista que vai tirar da mesma posição: a que ainda não tirou nada
     passa a contar as caixas novas (e fecha a caixa que ela abrir); a que já começou a tirar de lá recusa o "todas" */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  const LB = lista(sX, 10);
  L = lista(sX, 3);
  assert.deepStrictEqual([LB.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + '/' + p.por_caixa), L.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd)], [['X-01-01-02:10/10'], ['X-01-01-02:3']]);
  bip(sX, L, 'X-01-01-02', 3);
  r = ok(fechar(sX, L, { tinha: 12, todas: true, para: 'X-01-01-05' }));
  assert.deepStrictEqual([onde(eX), sX.ver({ id: LB.id }).lista.linhas[0].pegar[0].por_caixa], [['X-01-01-02:24📦12', 'X-01-01-05:9'], 12], 'a outra lista: as caixas de 12');
  r = bip(sX, LB, 'X-01-01-02', 10);
  assert.deepStrictEqual([r.lista.estado, r.lista.linhas[0].pegar[0].caixa_aberta && r.lista.linhas[0].pegar[0].caixa_aberta.tirado], ['aberta', 10], 'ela abriu uma caixa de 12: a caixa dela espera ser fechada');
  r = ok(fechar(sX, LB, { tinha: 12, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.sobra, r.lista.estado, onde(eX)], [2, 'concluida', ['X-01-01-02:12📦12', 'X-01-01-05:11']]);
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  const LC = lista(sX, 20);
  L = lista(sX, 3);
  bip(sX, LC, 'X-01-01-02', 10);
  bip(sX, L, 'X-01-01-02', 3);
  r = fechar(sX, L, { tinha: 12, todas: true, para: 'X-01-01-05' });
  assert.deepStrictEqual([r.ok, r.st, r.erro, onde(eX)], [false, 409, 'outra lista está separando CXA de X-01-01-02 agora — toque em "Só esta era diferente" (as outras caixas ficam como estão)', ['X-01-01-02:17']]);
  r = ok(fechar(sX, L, { tinha: 12, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.por_caixa, onde(eX), sX.ver({ id: LC.id }).lista.linhas[0].pegar[0].por_caixa], [10, ['X-01-01-02:10📦10', 'X-01-01-05:9'], 10], 'só esta: a outra lista como estava');
  /* a sugestão: as posições de unidade solta do produto, fora a da caixa e a área de defeito */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10); contar(eX, 'X-01-01-04', 1); contar(eX, 'J-13-01-01', 2);
  L = lista(sX, 4);
  bip(sX, L, 'X-01-01-04', 1); r = bip(sX, L, 'X-01-01-02', 3);
  assert.deepStrictEqual(r.lista.linhas[0].pegar.map((p) => p.caixa_aberta && p.caixa_aberta.soltas), [undefined, []], 'a solta que esvaziou não é sugestão; a de defeito nunca');
  contar(eX, 'X-01-01-07', 5);
  assert.deepStrictEqual(sX.ver({ id: L.id }).lista.linhas[0].pegar[1].caixa_aberta.soltas, ['X-01-01-07']);
  /* ENCERRAR com a caixa aberta: a lista encerrada não tem mais o passo */
  r = ok(sX.encerrar({ id: L.id, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.caixas_abertas, r.lista.linhas[0].pegar[1].caixa_aberta, fechar(sX, L, { tinha: 10, para: 'X-01-01-07' }).ok], [0, undefined, false]);
  /* (v123 — revisão de 08/12) DUAS LISTAS, A MESMA 📦 CAIXA: "duas listas reservando e retirando da mesma posição master antes de
     resolverem a caixa aberta … a sobra ficou sem o tratamento esperado". A caixa aberta é de uma lista só: a outra não tira o
     mesmo produto dali (nem caixa inteira) até ela fechar — e aí a conta de cada uma fecha certo */
  { let eA, sA;
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10);
    const L1 = lista(sA, 4), L2 = lista(sA, 3), L3 = lista(sA, 10);
    assert.deepStrictEqual([L1, L2, L3].map((x) => x.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + '/' + p.por_caixa).join()), ['X-01-01-02:4/10', 'X-01-01-02:3/10', 'X-01-01-02:10/10']);
    const bipA = (L, q, quem) => sA.bipar({ id: L.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: q, envio: 'bip-cxd-' + String(++n).padStart(4, '0'), quem: quem || (L === L1 ? 'adriano' : 'lucas'), agora: agora() });
    r = bipA(L1, 2);
    assert.ok(r.ok && !r.lista.linhas[0].pegar[0].caixa_de_outra, 'a L1 abriu a caixa (2 de 4)');
    /* no meio (a L1 ainda vai tirar mais 2): a caixa já está aberta — a outra lista não tira, nem caixa inteira */
    for (const [L, q] of [[L2, 3], [L3, 10]]) {
      r = bipA(L, q);
      assert.deepStrictEqual([r.ok, r.st, r.caixa_de_outra, r.erro, r.lista.linhas[0].pegar[0].caixa_de_outra, r.lista.linhas[0].pegar[0].resta, onde(eA)],
        [false, 409, { quem: 'adriano' }, 'a 📦 caixa aberta de CXA em X-01-01-02 é de outra lista (com adriano) — ela fecha a caixa antes; separe as outras posições e volte aqui (nada foi separado)', { quem: 'adriano' }, q, ['X-01-01-02:28']],
        'a caixa aberta pela L1: a ' + (L === L2 ? 'L2' : 'L3') + ' espera, nada sai');
    }
    assert.deepStrictEqual([sA.ver({ id: L2.id }).lista.linhas[0].pegar[0].caixa_de_outra, sA.ver({ id: L1.id }).lista.linhas[0].pegar[0].caixa_de_outra], [{ quem: 'adriano' }, undefined], 'a lista mostra (na da L1, não)');
    r = bipA(L1, 2, 'beto');
    assert.deepStrictEqual([r.ok, r.lista.caixas_abertas], [true, 1], 'a dona da caixa continua (outra pessoa na mesma lista)');
    assert.deepStrictEqual([bipA(L2, 3).st, bipA(L2, 3).caixa_de_outra], [409, { quem: 'beto' }], 'tudo pego, a caixa esperando fechar: ainda é dela (com quem bipou ali por último)');
    /* a L1 fecha a caixa: as 6 que sobraram vão pras soltas, a posição volta a 2 caixas fechadas */
    r = ok(sA.fecharCaixa({ id: L1.id, endereco: 'X-01-01-02', sku: 'CXA', tinha: 10, para: 'X-01-01-05', quem: 'adriano', agora: agora() }));
    assert.deepStrictEqual([r.sobra, r.lista.estado, onde(eA), sA.ver({ id: L2.id }).lista.linhas[0].pegar[0].caixa_de_outra], [6, 'concluida', ['X-01-01-02:20📦10', 'X-01-01-05:6'], undefined], 'fechou: a conta da L1 certa, e a trava sai');
    /* agora a L2 abre a caixa DELA (e a L3, com a caixa da L2 aberta, espera de novo) */
    r = bipA(L2, 3);
    assert.deepStrictEqual([r.ok, r.lista.linhas[0].pegar[0].caixa_aberta && r.lista.linhas[0].pegar[0].caixa_aberta.tirado], [true, 3]);
    assert.deepStrictEqual([bipA(L3, 10).caixa_de_outra, onde(eA)], [{ quem: 'lucas' }, ['X-01-01-02:17', 'X-01-01-05:6']]);
    r = ok(sA.fecharCaixa({ id: L2.id, endereco: 'X-01-01-02', sku: 'CXA', tinha: 10, para: 'X-01-01-05', quem: 'lucas', agora: agora() }));
    assert.deepStrictEqual([r.sobra, r.mudou, onde(eA)], [7, undefined, ['X-01-01-02:10📦10', 'X-01-01-05:13']], 'a conta da L2 também certa (não "mexida depois")');
    r = bipA(L3, 10);
    assert.deepStrictEqual([r.ok, r.lista.estado, onde(eA)], [true, 'concluida', ['X-01-01-05:13']], 'a caixa inteira da L3: sem caixa aberta, conclui');
    /* a lista ENCERRADA com a caixa aberta solta a trava (a encerrada deixou como estava) */
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10);
    const M1 = lista(sA, 4), M2 = lista(sA, 3);
    ok(sA.bipar({ id: M1.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 4, envio: 'bip-cxe-0001', quem: 'adriano', agora: agora() }));
    assert.strictEqual(sA.bipar({ id: M2.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 3, envio: 'bip-cxe-0002', quem: 'lucas', agora: agora() }).st, 409);
    ok(sA.encerrar({ id: M1.id, quem: 'adriano', agora: agora() }));
    assert.ok(ok(sA.bipar({ id: M2.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 3, envio: 'bip-cxe-0002', quem: 'lucas', agora: agora() })).ok, 'encerrada: a outra separa');
    /* a mesma lista DIVIDIDA (as partes) não trava ela mesma: a posição é uma linha só, de uma parte */
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10); contar(eA, 'X-01-01-09', 30, 10);
    const D = ok(sA.criarLista({ pedidos: [ped(1990, [{ sku: 'CXA', qtd: 4 }])], partes: 2, quem: 'ana', agora: agora() })).lista;
    ok(sA.bipar({ id: D.id, endereco: D.linhas[0].pegar[0].endereco, sku: 'CXA', qtd: 2, envio: 'bip-cxe-0003', quem: 'ana', agora: agora() }));
    assert.ok(ok(sA.bipar({ id: D.id, endereco: D.linhas[0].pegar[0].endereco, sku: 'CXA', qtd: 2, envio: 'bip-cxe-0004', quem: 'joao', agora: agora() })).ok, 'a própria lista (outra pessoa nela) continua');
    /* o OUTRO produto da mesma posição não trava */
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10); ok(eA.definir({ endereco: 'X-01-01-02', sku: 'OUTRO', qtd: 5, quem: 'joao', agora: agora(), master: false }));
    const N1 = lista(sA, 4), N2 = ok(sA.criarLista({ pedidos: [ped(1991, [{ sku: 'OUTRO', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    ok(sA.bipar({ id: N1.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 4, envio: 'bip-cxe-0005', quem: 'adriano', agora: agora() }));
    assert.ok(ok(sA.bipar({ id: N2.id, endereco: 'X-01-01-02', sku: 'OUTRO', qtd: 1, envio: 'bip-cxe-0006', quem: 'lucas', agora: agora() })).ok, 'o outro produto da posição: separa');
    /* a lista que já pegou tudo dali (a caixa inteira) e continua aberta por outra posição: o aviso não aparece nela */
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10); contar(eA, 'X-01-01-04', 5);
    const Q = lista(sA, 13), R2 = lista(sA, 1);
    assert.deepStrictEqual(Q.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).join(), 'X-01-01-02:10,X-01-01-04:3');
    ok(sA.bipar({ id: Q.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 10, envio: 'bip-cxe-0007', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(R2.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).join(), 'X-01-01-04:1');
    const R3 = lista(sA, 3);
    assert.deepStrictEqual(R3.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).join(), 'X-01-01-04:1,X-01-01-02:2', '(a solta que sobrou e 2 de uma caixa aberta)');
    ok(sA.bipar({ id: R3.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 2, envio: 'bip-cxe-0008', quem: 'lucas', agora: agora() }));
    assert.deepStrictEqual([sA.ver({ id: Q.id }).lista.aberta, sA.ver({ id: Q.id }).lista.linhas[0].pegar[0].caixa_de_outra], [true, undefined], 'nada pra pegar ali: sem aviso');
    /* a lista que FECHOU a caixa e continua aberta (falta outra posição): a trava sai — o que ela tirou antes da caixa fechar não conta */
    ({ eX: eA, sX: sA } = novo());
    contar(eA, 'X-01-01-02', 30, 10); contar(eA, 'X-01-01-04', 1);
    const F1 = lista(sA, 4), F2 = lista(sA, 2);
    assert.deepStrictEqual(F1.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).join(), 'X-01-01-04:1,X-01-01-02:3');
    ok(sA.bipar({ id: F1.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 3, envio: 'bip-cxe-0009', quem: 'adriano', agora: agora() }));
    ok(sA.fecharCaixa({ id: F1.id, endereco: 'X-01-01-02', sku: 'CXA', tinha: 10, para: 'X-01-01-05', quem: 'adriano', agora: agora() }));
    assert.deepStrictEqual([sA.ver({ id: F1.id }).lista.aberta, ok(sA.bipar({ id: F2.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 2, envio: 'bip-cxe-0010', quem: 'lucas', agora: agora() })).ok], [true, true], 'fechou a caixa, ainda aberta: a outra separa');
  }
  /* a contagem fechou e a LISTA não gravou: o aviso, e o passo continua; de novo, com o mesmo envio, a lista grava (não move duas vezes) */
  ({ eX, sX, arqX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  { const real = fs.writeFileSync;
    let falhar = 0;
    fs.writeFileSync = function (f, ...resto) { if (falhar && String(f).startsWith(arqX + '.tmp-')) { falhar--; throw new Error('disco cheio'); } return real.call(fs, f, ...resto); };
    try {
      falhar = 1;
      r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05', envio: 'cx-fecha-0002' }));
      assert.deepStrictEqual([r.lista_sem_gravar, /não gravou/.test(r.aviso), r.lista.caixas_abertas, r.lista.estado, sX.ver({ id: L.id }).lista.caixas_abertas, onde(eX)], [true, true, 1, 'aberta', 1, ['X-01-01-02:20📦10', 'X-01-01-05:7']],
        '(Codex #1156) a resposta é a lista como ficou no arquivo: o passo continua');
      r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05', envio: 'cx-fecha-0002' }));
      assert.deepStrictEqual([r.repetido, r.lista.estado, onde(eX)], [true, 'concluida', ['X-01-01-02:20📦10', 'X-01-01-05:7']]);
    } finally { fs.writeFileSync = real; } }
  /* (Codex #1156) o "não tem aqui" de outra posição que manda mais pra posição da caixa JÁ fechada: o que sai depois abre outra
     caixa, que também espera ser fechada (a conta é do que foi tirado depois da última) */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10); contar(eX, 'X-01-01-04', 2);
  L = lista(sX, 15);
  assert.deepStrictEqual(L.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd), ['X-01-01-02:13', 'X-01-01-04:2']);
  bip(sX, L, 'X-01-01-02', 13);
  r = ok(fechar(sX, L, { tinha: 3 }));
  assert.deepStrictEqual([r.sobra, r.lista.estado, onde(eX)], [0, 'aberta', ['X-01-01-02:10📦10', 'X-01-01-04:2']]);
  r = ok(sX.naoTem({ id: L.id, endereco: 'X-01-01-04', sku: 'CXA', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.linhas[0].pegar[0].qtd, r.lista.linhas[0].pegar[0].resta, r.lista.caixas_abertas], [15, 2, 0], 'os 2 vieram pra posição da caixa');
  r = bip(sX, L, 'X-01-01-02', 2);
  assert.deepStrictEqual([r.lista.estado, r.lista.caixas_abertas, r.lista.linhas[0].pegar[0].caixa_aberta && r.lista.linhas[0].pegar[0].caixa_aberta.tirado, onde(eX)],
    ['aberta', 1, 2, ['X-01-01-02:8', 'X-01-01-04:2']], 'abriu outra caixa: espera ser fechada');
  r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.fechadas, r.sobra, r.lista.estado, onde(eX)], [0, 8, 'concluida', ['X-01-01-04:2', 'X-01-01-05:8']]);
  /* (Codex #1156, 3ª) a lista feita com a caixa aberta (a posição sem a marca: tomada por solta) passa a contar as caixas quando
     a marca volta — a caixa que ela abrir também espera ser fechada. Também quando a posição já tinha sido contada com a marca
     (`ja_fechada`) */
  for (const jaFechada of [false, true]) {
    ({ eX, sX } = novo());
    contar(eX, 'X-01-01-02', 30, 10);
    L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
    const LD = lista(sX, 3);
    assert.deepStrictEqual(LD.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + '/' + (p.por_caixa || '-')), ['X-01-01-02:3/-'], '(feita com a caixa aberta: sem as peças por caixa)');
    if (jaFechada) contar(eX, 'X-01-01-02', 20, 10);
    r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05' }));
    assert.deepStrictEqual([!!r.ja_fechada, sX.ver({ id: LD.id }).lista.linhas[0].pegar[0].por_caixa], [jaFechada, 10], 'a outra lista: as caixas de agora');
    r = bip(sX, LD, 'X-01-01-02', 3);
    assert.deepStrictEqual([r.lista.estado, r.lista.caixas_abertas, r.lista.linhas[0].pegar[0].caixa_aberta && r.lista.linhas[0].pegar[0].caixa_aberta.tirado], ['aberta', 1, 3], 'a caixa que ela abriu espera ser fechada');
    r = ok(fechar(sX, LD, { tinha: 10, para: 'X-01-01-05' }));
    assert.deepStrictEqual([r.lista.estado, onde(eX)], ['concluida', jaFechada ? ['X-01-01-02:10📦10', 'X-01-01-05:7'] : ['X-01-01-02:10📦10', 'X-01-01-05:14']]);
  }
  /* a lista que JÁ começou a tirar dali, com a posição contada de novo com outras caixas: o que falta ali é das caixas de AGORA, e o que ela já
     tirou não entra na conta delas (01/01/2027, GW05 — antes ela seguia com as de antes, e a caixa nova de 12 virava caixa de 10 aberta) */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  const LE = lista(sX, 20);
  L = lista(sX, 3);
  bip(sX, LE, 'X-01-01-02', 10); bip(sX, L, 'X-01-01-02', 3);
  contar(eX, 'X-01-01-02', 12, 12);
  r = ok(fechar(sX, L, { tinha: 10, para: 'X-01-01-05' }));
  assert.deepStrictEqual([r.ja_fechada, r.lista.linhas[0].pegar[0].por_caixa, sX.ver({ id: LE.id }).lista.linhas[0].pegar[0].por_caixa], [true, 12, 12]);
  r = bip(sX, LE, 'X-01-01-02', 10);
  assert.deepStrictEqual([r.lista.estado, r.lista.linhas[0].pegar[0].caixa_aberta], ['aberta', { tirado: 10, por_caixa: 12, soltas: [] }], 'as 10 que faltavam saem de UMA caixa de 12: ela espera ser fechada');
  /* (Codex #1156) a posição não passa do teto com a caixa maior ("todas") */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 999990, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  r = fechar(sX, L, { tinha: 12, todas: true, para: 'X-01-01-05' });
  assert.deepStrictEqual([r.ok, r.erro, onde(eX)], [false, 'a quantidade em X-01-01-02 passaria de 999999 — confira a quantidade da caixa', ['X-01-01-02:999987']]);
  /* a caixa travada pela aprovação: nada muda */
  ({ eX, sX } = novo());
  contar(eX, 'X-01-01-02', 30, 10);
  L = lista(sX, 3); bip(sX, L, 'X-01-01-02', 3);
  assert.strictEqual(eX.travar('CXA'), true);
  r = fechar(sX, L, { tinha: 10, para: 'X-01-01-05' });
  eX.soltar('CXA');
  assert.deepStrictEqual([r.ok, r.travado, r.st, onde(eX)], [false, true, 409, ['X-01-01-02:27']]); }

/* ═══ P — (06/12, passo 9) A LISTA DIVIDIDA. O dono: "quando tiver 2 estoquistas bipando, dá pra criar lista de separação por
   estoquista? O sistema vê metade pra um, tipo rua A pro Adriano, e metade pra outro pegar na rua B e rua C?"; "Dividir a lista
   em 1, 2 ou 3 acho legal. Pq lá são 3 estoquistas. Daria pra cada um no começo do dia ir pegando um pouco" ═══ */
{ /* os trechos: as paradas por igual; o corte puxado pra troca de rua quando ela está perto; nunca mais partes que paradas */
  const cortes = (ps, n) => GS.cortarEmPartes(ps, n).map((x) => x.de);
  assert.deepStrictEqual(cortes(['A-01-01-01', 'A-01-02-01', 'A-02-01-01', 'B-01-01-01', 'B-01-02-01', 'C-01-01-01'], 2), ['A-01-01-01', 'B-01-01-01'], 'rua A | ruas B e C (o caso do dono)');
  assert.deepStrictEqual(cortes(['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'B-01', 'B-02'], 2), ['A-01', 'A-05'], 'a troca de rua longe do meio: o meio (as paradas por igual)');
  assert.deepStrictEqual(cortes(['A-01', 'A-02', 'A-03', 'B-01', 'B-02', 'B-03', 'C-01', 'C-02', 'C-03'], 3), ['A-01', 'B-01', 'C-01']);
  assert.deepStrictEqual(cortes(['A-01', 'A-02', 'A-03', 'B-01', 'B-02', 'B-03', 'B-04', 'B-05'], 2), ['A-01', 'B-01'], 'o meio (B-02) puxado pra troca de rua do lado (B-01)');
  assert.deepStrictEqual(cortes(['B-01', 'A-02', 'A-01', 'A-01'], 2), ['A-01', 'A-02'], '(em ordem, sem repetir: 3 paradas)');
  assert.deepStrictEqual([cortes(['A-01', 'A-02'], 3), cortes(['A-01'], 2), cortes([], 3), cortes(['A-01', 'A-02', 'A-03'], 1)], [['A-01', 'A-02'], [], [], []], 'parte só onde tem parada');
  assert.deepStrictEqual([GS.parteDe({ partes: [{ de: 'A-01' }, { de: 'B-01' }, { de: 'C-01' }] }, 'A-09'), GS.parteDe({ partes: [{ de: 'A-01' }, { de: 'B-01' }, { de: 'C-01' }] }, 'B-01'), GS.parteDe({ partes: [{ de: 'A-01' }, { de: 'B-01' }, { de: 'C-01' }] }, 'Z-01'), GS.parteDe({}, 'B-01'), GS.parteDe({ partes: [{ de: 'B-01' }, { de: 'C-01' }] }, 'A-01')],
    [1, 2, 3, 1, 1], 'a parte de cada posição (a de antes do 1º trecho: a 1)');
  /* a lista dividida em 2: a rua P pra um, a Q pra outro; o que ficou fora do WMS, na parte 1 */
  const eP = GE.criar({ arquivo: path.join(dir, 'p-estoque.json') }), arqP = path.join(dir, 'p-separacao.json');
  const sP = GS.criar({ arquivo: arqP, estoque: eP, ehDefeito });
  for (const [end, sku, q] of [['P-01-01-01', 'PA', 5], ['P-01-01-01', 'PE', 5], ['P-01-02-01', 'PB', 5], ['Q-01-01-01', 'PC', 5], ['Q-02-01-01', 'PD', 5], ['Q-02-02-01', 'PA', 5]]) ok(eP.definir({ endereco: end, sku, qtd: q, quem: 'joao', agora: agora() }));
  const ruins = ['4', 0, 'x', 1.5].map((n) => sP.criarLista({ pedidos: [ped(1901, [{ sku: 'PA', qtd: 1 }])], partes: n, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(ruins.map((x) => [x.ok, x.erro]), Array(4).fill([false, 'dividir em 1, 2 ou 3 partes']), 'nada foi criado');
  let r = ok(sP.criarLista({ pedidos: [ped(1901, [{ sku: 'PA', qtd: 7 }, { sku: 'PB', qtd: 2 }, { sku: 'PE', qtd: 1 }]), ped(1902, [{ sku: 'PC', qtd: 1 }, { sku: 'PD', qtd: 3 }, { sku: 'SEMPOS', qtd: 1 }])], partes: 2, quem: 'ana', agora: agora() }));
  const LP = r.lista;
  assert.deepStrictEqual(LP.partes, [{ n: 1, de: 'P-01-01-01', ate: 'P-01-02-01', quem: null, em: null, posicoes: 2, a_pegar: 8, caixas_abertas: 0, a_contar: 1 }, { n: 2, de: 'Q-01-01-01', ate: 'Q-02-02-01', quem: null, em: null, posicoes: 3, a_pegar: 6, caixas_abertas: 0, a_contar: 0 }],
    'rua P | rua Q: o trecho, as posições (a de dois produtos conta uma), o que falta em cada e (07/12) o fora do WMS pra contar, na parte 1');
  assert.deepStrictEqual(LP.linhas.map((ln) => ln.sku + ':' + ln.pegar.map((p) => p.endereco + '/' + p.parte).join(',')), ['PA:P-01-01-01/1,Q-02-02-01/2', 'PE:P-01-01-01/1', 'PB:P-01-02-01/1', 'PC:Q-01-01-01/2', 'PD:Q-02-01-01/2', 'SEMPOS:'], 'cada posição com a parte dela (o produto de duas, nas duas)');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(arqP, 'utf8')).listas[LP.id].partes, [{ de: 'P-01-01-01' }, { de: 'Q-01-01-01' }], 'no arquivo: só o começo de cada trecho');
  /* em 1 (ou sem dizer): sem partes, como sempre */
  r = ok(sP.criarLista({ pedidos: [ped(1903, [{ sku: 'PB', qtd: 1 }])], partes: 1, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(['partes' in r.lista, r.lista.linhas[0].pegar[0].parte], [false, undefined]);
  /* pegar uma parte: fica dito quem (não tranca — outra pessoa pega a mesma); a parte que não existe, a lista fechada */
  r = ok(sP.pegarParte({ id: LP.id, parte: 2, quem: 'beto', agora: agora() }));
  assert.deepStrictEqual([r.lista.partes[1].quem, !!r.lista.partes[1].em, r.lista.partes[0].quem], ['beto', true, null]);
  /* (06/12 — o dono: "to c medo q de erro, bipando ao mesmo tempo") a parte com outra pessoa, com o que pegar: não pega sem confirmar
     (409, com quem está); confirmando (`forcar`), pega — não tranca. A mesma pessoa de novo (recarregou): pega */
  assert.deepStrictEqual(sP.pegarParte({ id: LP.id, parte: '2', quem: 'carla', agora: agora() }), { ok: false, st: 409, com: 'beto', erro: 'a parte 2 está com beto' }, 'com outra pessoa: pergunta');
  assert.strictEqual(JSON.parse(fs.readFileSync(arqP, 'utf8')).listas[LP.id].partes[1].quem, 'beto', 'nada mudou');
  r = ok(sP.pegarParte({ id: LP.id, parte: '2', quem: 'BETO', agora: agora() }));
  assert.strictEqual(r.lista.partes[1].quem, 'BETO', 'a mesma pessoa (sem diferença de maiúscula): pega');
  r = ok(sP.pegarParte({ id: LP.id, parte: '2', quem: 'carla', forcar: true, agora: agora() }));
  assert.strictEqual(r.lista.partes[1].quem, 'carla', 'confirmou: a última que pegou');
  assert.deepStrictEqual([sP.pegarParte({ id: LP.id, parte: 3, quem: 'x' }), sP.pegarParte({ id: LP.id, parte: 0, quem: 'x' }), sP.pegarParte({ id: 'nao-existe', parte: 1, quem: 'x' }), sP.pegarParte({ id: r.lista.id === LP.id ? 'z' : 'z', parte: 1 })].map((x) => [x.ok, x.st]),
    [[false, 400], [false, 400], [false, 404], [false, 404]]);
  /* a peça sai: o que falta na parte dela diminui; o "não tem aqui" que manda pra outra posição: (Codex #1158) fica com a parte de
     quem estava procurando, mesmo no trecho da outra */
  r = ok(sP.bipar({ id: LP.id, endereco: 'P-01-01-01', sku: 'PA', qtd: 2, envio: 'bip-part-0001', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(r.lista.partes.map((x) => x.a_pegar), [6, 6]);
  ok(eP.definir({ endereco: 'Q-03-01-01', sku: 'PB', qtd: 4, quem: 'joao', agora: agora() }));
  r = ok(sP.naoTem({ id: LP.id, endereco: 'P-01-02-01', sku: 'PB', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.linhas.find((ln) => ln.sku === 'PB').pegar.map((p) => p.endereco + '/' + p.parte), r.lista.partes.map((x) => [x.posicoes, x.a_pegar])],
    [['P-01-02-01/1', 'Q-03-01-01/1'], [[3, 6], [3, 6]]], 'o que não tinha na parte 1 foi pra uma posição do trecho da parte 2: continua da parte 1');
  assert.strictEqual(r.lista.partes[0].ate, 'Q-03-01-01', 'o trecho da parte 1 vai até ela');
  /* pegar a parte de uma lista que acabou: não */
  for (const [end, sku, q, e] of [['P-01-01-01', 'PE', 1, 'bip-part-0007'], ['P-01-01-01', 'PA', 3, 'bip-part-0002'], ['Q-02-02-01', 'PA', 2, 'bip-part-0003'], ['Q-01-01-01', 'PC', 1, 'bip-part-0004'], ['Q-02-01-01', 'PD', 3, 'bip-part-0005'], ['Q-03-01-01', 'PB', 2, 'bip-part-0006']]) r = ok(sP.bipar({ id: LP.id, endereco: end, sku, qtd: q, envio: e, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.estado, r.lista.partes.map((x) => x.a_pegar), r.lista.partes.map((x) => x.a_contar)], ['aberta', [0, 0], [1, 0]], 'tudo pego das posições — o SEMPOS, fora do WMS, na parte 1');
  /* (07/12) quem está na parte 1 conta o SEMPOS onde ele está: a lista manda separar dali, na parte 1 */
  ok(eP.definir({ endereco: 'P-01-03-01', sku: 'SEMPOS', qtd: 3, quem: 'ana', agora: agora() }));
  r = sP.realocar({ id: LP.id, sku: 'SEMPOS', parte: 2, quem: 'carla', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.nada, r.erro], [false, 409, true, 'nada de SEMPOS está fora do WMS na sua parte — a lista mudou'], 'a parte 2 não tem fora do WMS');
  assert.deepStrictEqual(sP.realocar({ id: LP.id, sku: 'SEMPOS', parte: 3, quem: 'x', agora: agora() }), { ok: false, st: 400, erro: 'essa lista não tem a parte 3' });
  r = ok(sP.realocar({ id: LP.id, sku: 'SEMPOS', parte: '1', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.lista.linhas.find((ln) => ln.sku === 'SEMPOS').pegar.map((p) => p.endereco + '/' + p.parte + '×' + p.qtd), r.lista.partes.map((x) => [x.a_pegar, x.a_contar])],
    [1, ['P-01-03-01/1×1'], [[1, 0], [0, 0]]]);
  r = ok(sP.bipar({ id: LP.id, endereco: 'P-01-03-01', sku: 'SEMPOS', qtd: 1, envio: 'bip-part-0008', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.estado, r.lista.partes.map((x) => x.a_pegar), sP.pegarParte({ id: LP.id, parte: 1, quem: 'x' }).st], ['concluida', [0, 0], 409], 'as duas partes acabaram: a lista concluiu');

  /* (Codex #1158) O "NÃO TEM AQUI" FICA COM A PARTE DE QUEM PROCURAVA: a parte 2 acabou e quem estava nela foi embora — o que não
     tinha na parte 1 não pode virar parada dela (ninguém ia ver); o fora do WMS que ele deixa é da parte dele (não é dito a duas
     pessoas). A posição que já ia ser pega (falta pegar lá, na outra parte) soma ali */
  const eR = GE.criar({ arquivo: path.join(dir, 'r-estoque.json') }), arqR = path.join(dir, 'r-separacao.json');
  const sR = GS.criar({ arquivo: arqR, estoque: eR, ehDefeito });
  for (const [end, sku, q] of [['A-01-01-01', 'RX', 2], ['A-02-01-01', 'RY', 5], ['A-02-01-01', 'RU', 1], ['B-01-01-01', 'RZ', 5], ['B-01-01-01', 'RU', 3], ['B-02-01-01', 'RX', 5], ['B-03-01-01', 'RW', 1], ['B-03-01-01', 'RV', 1]])
    ok(eR.definir({ endereco: end, sku, qtd: q, quem: 'joao', agora: agora() }));
  r = ok(sR.criarLista({ pedidos: [ped(2901, [{ sku: 'RX', qtd: 4 }, { sku: 'RY', qtd: 1 }, { sku: 'RU', qtd: 2 }]), ped(2902, [{ sku: 'RZ', qtd: 1 }, { sku: 'RW', qtd: 1 }, { sku: 'RV', qtd: 1 }, { sku: 'RSEM', qtd: 1 }])], partes: 2, quem: 'ana', agora: agora() }));
  const LR = r.lista, pegarR = (l) => l.linhas.map((ln) => ln.sku + ':' + ln.pegar.map((p) => p.endereco + '/' + p.parte + '×' + p.qtd).join(','));
  assert.deepStrictEqual([pegarR(LR), LR.partes.map((x) => x.de)], [['RX:A-01-01-01/1×2,B-02-01-01/2×2', 'RU:A-02-01-01/1×1,B-01-01-01/2×1', 'RY:A-02-01-01/1×1', 'RZ:B-01-01-01/2×1', 'RV:B-03-01-01/2×1', 'RW:B-03-01-01/2×1', 'RSEM:'],
    ['A-01-01-01', 'B-01-01-01']], 'a rua A | a rua B');
  /* a parte 2 não tem o RV: sem outra posição — o fora do WMS é dela, não da 1 */
  r = ok(sR.naoTem({ id: LR.id, endereco: 'B-03-01-01', sku: 'RV', quem: 'beto', agora: agora() }));
  const foraR = (l) => l.linhas.filter((ln) => ln.sem_posicao).map((ln) => ln.sku + ':' + ln.sem_posicao + '=' + ln.fora_por_parte.join('+'));
  assert.deepStrictEqual([r.sem_posicao, foraR(r.lista), r.lista.linhas.some((ln) => 'fora_partes' in ln)], [1, ['RV:1=0+1', 'RSEM:1=1+0'], false], 'o RV fora do WMS na parte 2; o de antes, na 1');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(arqR, 'utf8')).listas[LR.id].linhas.find((ln) => ln.sku === 'RV').fora_partes, { 2: 1 }, 'no arquivo: quantas de cada parte que não é a 1');
  /* a parte 1 não tem o RU: a outra posição (do trecho da 2) já ia ser pega pela 2 — soma lá, na parte dela */
  r = ok(sR.naoTem({ id: LR.id, endereco: 'A-02-01-01', sku: 'RU', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(pegarR(r.lista)[1], 'RU:A-02-01-01/1×1,B-01-01-01/2×2', 'o RU soma na B-01, com a parte 2');
  /* a parte 2 acaba (e quem estava nela vai embora) */
  for (const [end, sku, q, e] of [['B-01-01-01', 'RZ', 1, 'bip-reto-0001'], ['B-01-01-01', 'RU', 2, 'bip-reto-0002'], ['B-02-01-01', 'RX', 2, 'bip-reto-0003'], ['B-03-01-01', 'RW', 1, 'bip-reto-0004']])
    r = ok(sR.bipar({ id: LR.id, endereco: end, sku, qtd: q, envio: e, quem: 'beto', agora: agora() }));
  assert.deepStrictEqual(r.lista.partes.map((x) => x.a_pegar), [3, 0], 'a parte 2 acabou');
  /* a parte 1 não tem o RY: a outra posição é do trecho da 2 (nada pra pegar lá desse produto) — a parada é da parte 1 */
  ok(eR.definir({ endereco: 'B-01-01-01', sku: 'RY', qtd: 3, quem: 'joao', agora: agora() }));
  r = ok(sR.naoTem({ id: LR.id, endereco: 'A-02-01-01', sku: 'RY', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([pegarR(r.lista)[2], r.lista.partes.map((x) => x.a_pegar)], ['RY:A-02-01-01/1×1,B-01-01-01/1×1', [3, 0]], 'o RY na B-01, da parte 1; a parte 2 continua acabada');
  /* e lá também não tem: a B-01 é da parte 1 pra esse RY — a próxima também */
  ok(eR.definir({ endereco: 'B-02-01-01', sku: 'RY', qtd: 2, quem: 'joao', agora: agora() }));
  r = ok(sR.naoTem({ id: LR.id, endereco: 'B-01-01-01', sku: 'RY', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(pegarR(r.lista)[2], 'RY:A-02-01-01/1×1,B-01-01-01/1×1,B-02-01-01/1×1', 'o RY na B-02, da parte 1');
  /* a parte 1 não tem o RX: a outra posição é a B-02, que a parte 2 já tinha pegado (nada falta lá) — volta a faltar, na parte 1 */
  r = ok(sR.naoTem({ id: LR.id, endereco: 'A-01-01-01', sku: 'RX', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([pegarR(r.lista)[0], r.lista.partes.map((x) => [x.posicoes, x.a_pegar])], ['RX:A-01-01-01/1×2,B-02-01-01/1×4', [[4, 3], [2, 0]]], 'o RX na B-02, agora da parte 1');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(arqR, 'utf8')).listas[LR.id].linhas.map((ln) => ln.pegar.filter((p) => p.parte).map((p) => p.endereco + '/' + p.parte)).filter((x) => x.length),
    [['B-02-01-01/1'], ['B-01-01-01/1', 'B-02-01-01/1']], 'no arquivo: a parte só nas paradas que não são do trecho');
  /* e a parte 1 acaba nelas: a lista conclui */
  for (const [end, sku, q, e] of [['B-02-01-01', 'RY', 1, 'bip-reto-0005'], ['B-02-01-01', 'RX', 2, 'bip-reto-0006']]) r = ok(sR.bipar({ id: LR.id, endereco: end, sku, qtd: q, envio: e, quem: 'ana', agora: agora() }));
  /* (07/12) o fora do WMS segura a lista: o RSEM na parte 1, o RV na parte 2 (o "não tem aqui" do beto) */
  assert.deepStrictEqual([r.lista.estado, r.lista.partes.map((x) => [x.a_pegar, x.a_contar])], ['aberta', [[0, 1], [0, 1]]]);
  /* quem conta na parte 2 leva o dela — a posição nova fica com a parte 2, mesmo no trecho da 1 (como o "não tem aqui"); a parte 1
     continua com o dela */
  ok(eR.definir({ endereco: 'A-04-01-01', sku: 'RV', qtd: 1, quem: 'beto', agora: agora() }));
  r = ok(sR.realocar({ id: LR.id, sku: 'rv', parte: 2, quem: 'beto', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.sem_posicao, foraR(r.lista), pegarR(r.lista)[4], r.lista.partes.map((x) => [x.a_pegar, x.a_contar])],
    [1, 0, ['RSEM:1=1+0'], 'RV:B-03-01-01/2×1,A-04-01-01/2×1', [[0, 1], [1, 0]]], 'o RV na parte 2');
  assert.ok(!('fora_partes' in JSON.parse(fs.readFileSync(arqR, 'utf8')).listas[LR.id].linhas.find((ln) => ln.sku === 'RV')), 'no arquivo: o fora da parte 2 saiu');
  r = ok(sR.bipar({ id: LR.id, endereco: 'A-04-01-01', sku: 'RV', qtd: 1, envio: 'bip-reto-0007', quem: 'beto', agora: agora() }));
  assert.strictEqual(r.lista.estado, 'aberta', 'ainda o RSEM');
  /* a lista inteira (0) conta o RSEM: a posição nova fica com a parte do trecho dela */
  ok(eR.definir({ endereco: 'A-03-01-01', sku: 'RSEM', qtd: 5, quem: 'carla', agora: agora() }));
  r = ok(sR.realocar({ id: LR.id, sku: 'RSEM', parte: 0, quem: 'carla', agora: agora() }));
  assert.deepStrictEqual([r.achou, foraR(r.lista), pegarR(r.lista)[6], r.lista.partes.map((x) => [x.a_pegar, x.a_contar])], [1, [], 'RSEM:A-03-01-01/1×1', [[1, 0], [0, 0]]]);
  r = ok(sR.bipar({ id: LR.id, endereco: 'A-03-01-01', sku: 'RSEM', qtd: 1, envio: 'bip-reto-0008', quem: 'carla', agora: agora() }));
  assert.deepStrictEqual([r.lista.estado, r.lista.partes.map((x) => x.a_pegar)], ['concluida', [0, 0]]); }

/* ═══ J — (06/12) DUAS PESSOAS NA MESMA LISTA AO MESMO TEMPO. O dono: "Reve essa parte da separação dos estoquistas, to c medo q de
   erro, bipando ao mesmo tempo". A posição que a outra pessoa já separou: nada sai de novo, e a recusa leva a lista de AGORA,
   quem separou e o quanto ainda dá (a tela se atualiza — com a de antes ela continuava pedindo o que não dá mais) ═══ */
{ const eJ = GE.criar({ arquivo: path.join(dir, 'jj-estoque.json') }), sJ = GS.criar({ arquivo: path.join(dir, 'jj-separacao.json'), estoque: eJ, ehDefeito });
  ok(eJ.definir({ endereco: 'J-01-01-01', sku: 'JA', qtd: 3, quem: 'joao', agora: agora() }));
  ok(eJ.definir({ endereco: 'J-02-01-01', sku: 'JB', qtd: 1, quem: 'joao', agora: agora() }));
  let r = ok(sJ.criarLista({ pedidos: [ped(3901, [{ sku: 'JA', qtd: 3 }, { sku: 'JB', qtd: 1 }])], quem: 'ana', agora: agora() }));
  const LJ = r.lista;
  ok(sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'JA', qtd: 2, envio: 'bip-junt-0001', quem: 'ana', agora: agora() }));
  /* o beto, com a tela de antes (3 pra pegar), pega 2: só falta 1 */
  r = sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'JA', qtd: 2, envio: 'bip-junt-0002', quem: 'beto', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.mudou, r.resta, r.por, r.erro, r.lista && r.lista.linhas[0].pegar[0].resta, eJ.ondeEsta('JA').locais[0].qtd],
    [false, 400, true, 1, ['ana'], 'nesta posição a lista manda separar 1 — não 2 (ana já separou daqui)', 1, 1], 'recusado, nada saiu; a lista de agora, quem separou e o quanto ainda dá');
  /* o 1 que falta: ele separa */
  ok(sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'JA', qtd: 1, envio: 'bip-junt-0003', quem: 'beto', agora: agora() }));
  /* a ana, com a tela de antes, mais 1: já foi tudo — quem separou é o beto (ela não se vê) */
  r = sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'JA', qtd: 1, envio: 'bip-junt-0004', quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.resta, r.por, r.erro, r.lista.linhas[0].pegar[0].resta], [false, 0, ['beto'], 'desta posição já foi tudo o que a lista mandava (beto já separou daqui)', 0]);
  r = sJ.bipar({ id: LJ.id, endereco: 'J-01-01-01', sku: 'JA', qtd: 1, envio: 'bip-junt-0005', quem: 'carla', agora: agora() });
  assert.deepStrictEqual(r.por, ['ana', 'beto'], 'os dois, uma vez cada');
  /* no arquivo: quem separou cada bipe */
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'jj-separacao.json'), 'utf8')).listas[LJ.id].linhas[0].pegar[0].envios.map((x) => x.e + ':' + x.quem),
    ['bip-junt-0001:ana', 'bip-junt-0003:beto']);
  /* a lista que a outra pessoa concluiu: a recusa também leva a lista de agora */
  ok(sJ.bipar({ id: LJ.id, endereco: 'J-02-01-01', sku: 'JB', qtd: 1, envio: 'bip-junt-0006', quem: 'beto', agora: agora() }));
  r = sJ.bipar({ id: LJ.id, endereco: 'J-02-01-01', sku: 'JB', qtd: 1, envio: 'bip-junt-0007', quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.erro, r.lista && r.lista.estado], [false, 409, 'essa lista já foi concluída', 'concluida']);
  /* (07/12) o 👁️ Ver da lista fechada: quem separou de cada posição (cada um uma vez) e o último bipe — os envios em si não saem;
     a posição de que nada saiu, sem nada; o bipe de antes desta versão (sem a hora), só quem */
  { const arqJJ = path.join(dir, 'jj-separacao.json'), cru = fs.readFileSync(arqJJ, 'utf8'), env = JSON.parse(cru).listas[LJ.id].linhas[0].pegar[0].envios;
    const vista = () => sJ.ver({ id: LJ.id }).lista.linhas.map((ln) => ln.pegar[0]);
    assert.ok(env[0].em < env[1].em, 'os dois bipes, em horas diferentes');
    let [pa, pb] = vista();
    assert.deepStrictEqual([pa.quem_pegou, pa.pegou_em, 'envios' in pa, pb.quem_pegou, pb.pegou_em], [['ana', 'beto'], env[1].em, false, ['beto'], JSON.parse(cru).listas[LJ.id].linhas[1].pegar[0].envios[0].em]);
    const dd = JSON.parse(cru); dd.listas[LJ.id].linhas[0].pegar[0].envios = [{ e: 'x1', q: 1, quem: 'ana' }, { e: 'x2', q: 1 }, { e: 'x3', q: 1, quem: 'ana' }]; dd.listas[LJ.id].linhas[1].pegar[0].envios = [];
    fs.writeFileSync(arqJJ, JSON.stringify(dd));
    try { [pa, pb] = vista(); assert.deepStrictEqual([pa.quem_pegou, 'pegou_em' in pa, 'quem_pegou' in pb, 'pegou_em' in pb], [['ana'], false, false, false]); }
    finally { fs.writeFileSync(arqJJ, cru); } }
  /* a parte com outra pessoa que JÁ ACABOU: pega sem perguntar (não tem o que atropelar) */
  ok(eJ.definir({ endereco: 'J-01-01-01', sku: 'JA', qtd: 2, quem: 'joao', agora: agora() }));
  ok(eJ.definir({ endereco: 'K-01-01-01', sku: 'JB', qtd: 2, quem: 'joao', agora: agora() }));
  r = ok(sJ.criarLista({ pedidos: [ped(3902, [{ sku: 'JA', qtd: 1 }, { sku: 'JB', qtd: 1 }])], partes: 2, quem: 'ana', agora: agora() }));
  const LK = r.lista;
  ok(sJ.pegarParte({ id: LK.id, parte: 2, quem: 'beto', agora: agora() }));
  ok(sJ.bipar({ id: LK.id, endereco: 'K-01-01-01', sku: 'JB', qtd: 1, envio: 'bip-junt-0008', quem: 'beto', agora: agora() }));
  r = ok(sJ.pegarParte({ id: LK.id, parte: 2, quem: 'carla', agora: agora() }));
  assert.strictEqual(r.lista.partes[1].quem, 'carla', 'a parte acabada: pega'); }

/* ═══ K — (07/12) O FORA DO WMS CONTADO NA POSIÇÃO. O dono: "Se tiver sem WMS, manda o funcionário informar e só depois libera …
   primeiro ele conta tudo, e só depois separa retirando as peças" ═══ */
{ const eK = GE.criar({ arquivo: path.join(dir, 'k-estoque.json') }), arqK = path.join(dir, 'k-separacao.json');
  const sK = GS.criar({ arquivo: arqK, estoque: eK, ehDefeito });
  const conta = (end, sku, q) => ok(eK.definir({ endereco: end, sku, qtd: q, quem: 'joao', agora: agora() }));
  conta('K-01-01-01', 'KA', 1);
  let r = ok(sK.criarLista({ pedidos: [ped(5901, [{ sku: 'KA', qtd: 2, descricao: 'Disco KA', ean: '789123' }, { sku: 'KF', qtd: 1.5 }, { sku: 'KB', qtd: 3 }])], quem: 'ana', agora: agora() }));
  const LK = r.lista, arquivo = () => fs.readFileSync(arqK, 'utf8');
  assert.deepStrictEqual([LK.a_pegar, LK.a_contar, LK.linhas.map((ln) => ln.sku + ':' + ln.sem_posicao)], [1, 4, ['KA:1', 'KB:3', 'KF:1.5']], 'o KA (1 de 2) e o KB fora do WMS se contam; o KF (quebrado), não');
  /* conferir: quanto há pra contar e o produto — nada muda */
  const antes = arquivo();
  assert.deepStrictEqual(sK.realocar({ id: LK.id, sku: 'ka', conferir: true, quem: 'ana', agora: agora() }), { ok: true, falta: 1, sku: 'KA', descricao: 'Disco KA', ean: '789123' });
  assert.strictEqual(arquivo(), antes, 'conferir não grava');
  /* os erros: nada muda */
  const err = (o) => { const x = sK.realocar(Object.assign({ id: LK.id, quem: 'ana', agora: agora() }, o)); return [x.ok, x.st, x.erro]; };
  assert.deepStrictEqual([err({ id: 'nao-existe', sku: 'KA' }), err({ sku: 'NADA' }), err({ sku: 'KF' })],
    [[false, 404, 'essa lista de separação não existe (ou já saiu do arquivo)'], [false, 400, 'esse produto não está nesta lista'], [false, 400, 'KF tem quantidade quebrada — não se conta na posição: separe como hoje']]);
  assert.strictEqual(arquivo(), antes);
  /* contado na área de defeito (o J-13-01-01) e numa posição que outra lista já reservou: a lista não acha peça livre — continua
     fora do WMS, sem gravar nada */
  conta('J-13-01-01', 'KB', 5);
  conta('K-02-01-01', 'KB', 2);
  const outra = ok(sK.criarLista({ pedidos: [ped(5902, [{ sku: 'KB', qtd: 2 }])], quem: 'beto', agora: agora() })).lista;
  assert.strictEqual(outra.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).join(' '), 'K-02-01-01:2', 'a outra lista reservou as 2');
  const antes2 = arquivo();
  r = ok(sK.realocar({ id: LK.id, sku: 'KB', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.sem_posicao, r.pegar, r.lista.a_contar], [0, 3, [], 4], 'nada livre: o fora do WMS fica');
  assert.strictEqual(arquivo(), antes2, 'e nada gravado');
  ok(sK.cancelar({ id: outra.id, quem: 'beto', agora: agora() }));
  /* livre agora: as 2 da K-02 — e o 1 que falta continua fora do WMS */
  r = ok(sK.realocar({ id: LK.id, sku: 'KB', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.sem_posicao, r.pegar, r.lista.a_pegar, r.lista.a_contar], [2, 1, [{ endereco: 'K-02-01-01', qtd: 2 }], 3, 2]);
  /* a posição do "não tem aqui" volta a valer quando é contada de novo (a contagem desta tela é uma recontagem) */
  r = ok(sK.naoTem({ id: LK.id, endereco: 'K-01-01-01', sku: 'KA', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.sem_posicao, r.lista.linhas[0].sem_posicao], [1, 2]);
  r = ok(sK.realocar({ id: LK.id, sku: 'KA', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.sem_posicao], [0, 2], 'marcada, sem recontar: de fora');
  conta('K-01-01-01', 'KA', 4);
  r = ok(sK.realocar({ id: LK.id, sku: 'KA', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.sem_posicao, r.lista.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + '/' + p.falta)], [2, 0, ['K-01-01-01:3/1']], 'recontada: soma na mesma parada');
  /* a planta que não lê: parado */
  plantaRuim = true;
  try { r = sK.realocar({ id: LK.id, sku: 'KB', quem: 'ana', agora: agora() }); } finally { plantaRuim = false; }
  assert.deepStrictEqual([r.ok, r.st, r.planta], [false, 409, true]);
  /* nada mais fora do WMS desse produto: a recusa leva a lista de agora */
  r = sK.realocar({ id: LK.id, sku: 'KA', quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.nada, r.lista && r.lista.a_contar], [false, 409, true, 1]);
  /* encerrada: o KB que faltou contar volta na próxima; o KF (quebrado) não */
  ok(sK.bipar({ id: LK.id, endereco: 'K-01-01-01', sku: 'KA', qtd: 2, envio: 'bip-ktst-0001', quem: 'ana', agora: agora() }));
  ok(sK.encerrar({ id: LK.id, quem: 'ana', agora: agora() }));
  r = ok(sK.criarLista({ pedidos: [], pendentes: ['5901'], quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(r.lista.linhas.map((ln) => ln.sku + ':' + ln.qtd + '/' + ln.sem_posicao + '/' + ln.pegar.map((p) => p.endereco + ':' + p.qtd).join(',')), ['KB:3/1/K-02-01-01:2'], 'o KB (2 nas posições e 1 fora do WMS) volta; o KF não');
  /* a lista fechada: não */
  assert.deepStrictEqual(err({ sku: 'KB' }).slice(0, 2), [false, 409]); }

/* (Codex #1167) a recontagem SEM a 📦 numa parada que a lista já tinha (o 📍 Contar e separar não pergunta a caixa master): as peças
   por caixa são as da contagem de agora — com as de antes, a lista via uma caixa aberta depois de pegar tudo e não fechava */
{ const eM = GE.criar({ arquivo: path.join(dir, 'km-estoque.json') }), sM = GS.criar({ arquivo: path.join(dir, 'km-separacao.json'), estoque: eM, ehDefeito });
  ok(eM.definir({ endereco: 'K-03-01-01', sku: 'KMX', qtd: 10, master: true, por_caixa: 10, quem: 'joao', agora: agora() }));
  let r = ok(sM.criarLista({ pedidos: [ped(5903, [{ sku: 'KMX', qtd: 15 }])], quem: 'ana', agora: agora() }));
  const LM = r.lista, paradas = (l) => l.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd + '📦' + (p.por_caixa || '-'));
  assert.deepStrictEqual([paradas(LM), LM.linhas[0].sem_posicao], [['K-03-01-01:10📦10'], 5], 'a caixa fechada inteira; 5 fora do WMS');
  ok(eM.definir({ endereco: 'K-03-01-01', sku: 'KMX', qtd: 15, quem: 'ana', agora: agora() }));
  r = ok(sM.realocar({ id: LM.id, sku: 'KMX', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, paradas(r.lista)], [5, ['K-03-01-01:15📦-']], 'a parada fica com a contagem de agora (sem a 📦)');
  r = ok(sM.bipar({ id: LM.id, endereco: 'K-03-01-01', sku: 'KMX', qtd: 15, envio: 'bip-kmx-0001', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.lista.estado, r.lista.caixas_abertas], ['concluida', 0], 'tudo pego: a lista fecha (nenhuma caixa aberta pra fechar)'); }

/* (Codex #1167) A CONTAGEM COM ENVIO (a do 📍 Contar e separar): a repetição devolve a de antes e NÃO conta de novo — nem por cima do
   que saiu da posição depois dela; o mesmo envio com outra contagem é recusado; o envio inválido também. A separação segue com o dela */
{ const eE = GE.criar({ arquivo: path.join(dir, 'ke-estoque.json') }), conta = (o) => eE.definir(Object.assign({ endereco: 'K-04-01-01', sku: 'KE', qtd: 2, envio: 'cnt-ke-0001', quem: 'ana', agora: agora() }, o));
  const c1 = ok(conta({}));
  assert.deepStrictEqual([c1.repetido, eE.ondeEsta('KE').locais.map((l) => l.endereco + ':' + l.qtd)], [undefined, ['K-04-01-01:2']]);
  ok(eE.separar({ endereco: 'K-04-01-01', sku: 'KE', qtd: 2, envio: 'sep-ke-0001', quem: 'ana', agora: agora() }));
  const c2 = conta({});
  assert.deepStrictEqual([c2.ok, c2.repetido, c2.item && c2.item.qtd, eE.ondeEsta('KE').locais.length], [true, true, 2, 0], 'a repetição devolve a de antes — e a posição continua vazia');
  assert.deepStrictEqual([conta({ qtd: 3 }).erro, conta({ endereco: 'K-04-01-02' }).erro, conta({ envio: 'x' }).erro, eE.ondeEsta('KE').locais.length],
    ['contagem inválida: este envio já foi usado em outra contagem — feche o quadro e conte de novo', 'contagem inválida: este envio já foi usado em outra contagem — feche o quadro e conte de novo', 'envio inválido', 0], 'outra contagem com o mesmo envio, e o envio inválido: nada');
  assert.deepStrictEqual(ok(conta({ envio: 'cnt-ke-0002' })).item.qtd, 2, 'outro envio: outra contagem');
  /* e o bipe de uma lista continua fora da memória curta (Codex #1137): o envio dele fica só em `separando` — a contagem com envio
     não o leva pra lá */
  ok(eE.separar({ endereco: 'K-04-01-01', sku: 'KE', qtd: 1, lista: 'LKE', envio: 'sep-ke-0002', quem: 'ana', agora: agora() }));
  { const dd = JSON.parse(fs.readFileSync(path.join(dir, 'ke-estoque.json'), 'utf8'));
    assert.deepStrictEqual([!!(dd.separando || {})['sep-ke-0002'], 'sep-ke-0002' in (dd.envios || {}), 'cnt-ke-0002' in (dd.envios || {})], [true, false, true], 'o bipe da lista em separando; a contagem na memória curta'); } }

console.log('ok — separar pela posição: a peça sai como contagem da posição (foto do Bling, histórico, fora do desfazer, sem tirar duas vezes — nem depois de a contagem esquecer o envio); a lista tira de onde tem menos, fora a área de defeito e o reservado, cada pedido numa lista só; o bipe só na posição da linha; "não tem aqui" vai pra próxima e marca pra recontar; cancelar, encerrar (o que faltou volta na próxima: dos pedidos ainda na fila, o pego servindo primeiro a quem saiu, nunca o sem posição, a corrente), a 📦 caixa aberta fechada na hora (só ela ou todas da posição, as soltas na posição delas, a lista conclui depois) e o arquivo ilegível');
