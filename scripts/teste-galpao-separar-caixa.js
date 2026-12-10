'use strict';
/* scripts/teste-galpao-separar-caixa.js — 📦 A SEPARAÇÃO PELA CAIXA COM CÓDIGO (10/12/2026 — WMS v146, a 3ª parte do LPN)

   O dono, sobre a ordem: "o melhor então é começar pela caixa sem etiqueta … e deixa as c etiqueta em estoque pra sair depois".
   Com as peças de produção (lib/galpao-estoque, lib/galpao-separacao, a rota e a tela — arquivos temporários):
     A. a contagem: na posição das caixas com código a separação sai PELA CAIXA — inteira (a posição conta as que ficam), ou
        aberta (o que sobra vai pra posição das soltas: o ➡️ Mover com o motivo, na hora); a etiqueta que saiu não vale mais (não
        se guarda de novo); a repetição do envio não tira duas vezes (nem depois de a sobra ter ido); as recusas;
     B. a lista: 1º a solta, 2º a master sem etiqueta, 3º a com etiqueta — inteiras as que cabem (a maior primeiro) e o resto de
        UMA aberta (a menor que cobre); a caixa que uma lista escolheu, a outra não escolhe; o bipe com a caixa; o bipe em
        andamento acertado com a caixa;
     C. a rota /separar-bipar com a caixa: a posição das soltas no estoque bom, na planta, sem ninguém contando;
     D. a tela: bipar a etiqueta da caixa (inteira, ou abrir — a posição das soltas no quadro); a peça na posição das caixas não
        conta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-sepcx-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
let t = Date.UTC(2026, 11, 10, 13, 0, 0);
const agora = () => (t += 1000);
const M = { l: 40, a: 30, p: 20 };
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const nao = (r, msg) => { assert.ok(r && r.ok === false, (msg || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };

/* ═══ A — a contagem ═══ */
const e = GE.criar({ arquivo: path.join(dir, 'a-estoque.json') });
const gc = (cx, end, pecas, sku) => ok(e.guardarCaixa({ caixa: cx, endereco: end, de: '', conteudo: { sku: sku || 'P1', pecas, medida: M }, quem: 'ana', agora: agora() }));
const it = (end, sku) => { const l = e.ondeEsta(sku || 'P1').locais.find((x) => x.endereco === end); return l || null; };
gc('CXM-000001', 'C-01-01-01', 12); gc('CXM-000002', 'C-01-01-01', 5); gc('CXM-000003', 'C-01-01-01', 8);
/* o "onde está" leva as peças de cada caixa (a lista escolhe por elas) */
assert.deepStrictEqual([it('C-01-01-01').qtd, it('C-01-01-01').caixas], [25, [{ codigo: 'CXM-000001', pecas: 12 }, { codigo: 'CXM-000002', pecas: 5 }, { codigo: 'CXM-000003', pecas: 8 }]]);
/* sem a caixa, recusada (a peça bipada não diz de qual caixa saiu) */
assert.strictEqual(nao(e.separar({ endereco: 'C-01-01-01', sku: 'P1', qtd: 2, quem: 'lu', agora: agora(), lista: 'L1' })).com_codigo, true);
/* INTEIRA */
let r = ok(e.separar({ endereco: 'C-01-01-01', sku: 'P1', qtd: 5, caixa: 'cxm-000002', quem: 'lu', agora: agora(), lista: 'L1', envio: 'sep-cx-000001' }));
assert.deepStrictEqual([r.separado, r.caixa, r.sobra, r.item.qtd, r.item.lpn, r.lancamento.tipo, r.lancamento.cxm, r.lancamento.celulas],
  [5, 'CXM-000002', 0, 20, ['CXM-000001', 'CXM-000003'], 'separacao', 'CXM-000002', [{ endereco: 'C-01-01-01', antes: 25, depois: 20 }]], 'a caixa inteira');
{ const c = e.verCaixa('CXM-000002').caixa; assert.deepStrictEqual([c.endereco, c.saiu && c.saiu.lista, c.saiu && c.saiu.aberta, c.pecas], [null, 'L1', undefined, 5], 'a etiqueta saiu'); }
/* a repetição: o de antes (nem a outra caixa, nem duas vezes); a lista acerta pelo envio com a caixa */
r = ok(e.separar({ endereco: 'C-01-01-01', sku: 'P1', qtd: 5, caixa: 'CXM-000002', quem: 'lu', agora: agora(), lista: 'L1', envio: 'sep-cx-000001' }));
assert.deepStrictEqual([r.repetido, it('C-01-01-01').qtd], [true, 20]);
assert.strictEqual(e.separacaoJaFeita({ endereco: 'C-01-01-01', sku: 'P1', qtd: 5, lista: 'L1', envio: 'sep-cx-000001', caixa: 'CXM-000002' }).repetido, true);
assert.strictEqual(e.separacaoJaFeita({ endereco: 'C-01-01-01', sku: 'P1', qtd: 5, lista: 'L1', envio: 'sep-cx-000001' }).ok, false, 'o mesmo envio sem a caixa é outro movimento');
/* a etiqueta que saiu não se guarda de novo (cola uma nova) */
assert.strictEqual(nao(e.guardarCaixa({ caixa: 'CXM-000002', endereco: 'D-01-01-01', de: '', quem: 'ana', agora: agora() })).saiu, true);
/* as recusas: a caixa de outra posição, mais do que ela tem, abrir sem a posição das soltas, as soltas na própria posição, numa de
   caixa fechada sem código, numa de caixas com código */
gc('CXM-000004', 'D-01-01-01', 6);
ok(e.definir({ endereco: 'M-01-01-01', sku: 'P1', qtd: 20, master: true, por_caixa: 10, medida: M, quem: 'ana', agora: agora() }));
const sep = (o) => e.separar(Object.assign({ endereco: 'C-01-01-01', sku: 'P1', quem: 'lu', agora: agora(), lista: 'L1' }, o));
assert.deepStrictEqual([nao(sep({ qtd: 6, caixa: 'CXM-000004' })).mudou, nao(sep({ qtd: 6, caixa: 'CXM-000004' })).erro], [true, 'CXM-000004 está em D-01-01-01 — não em C-01-01-01']);
assert.strictEqual(nao(sep({ qtd: 9, caixa: 'CXM-000003' })).erro, 'CXM-000003 tem 8 — não dá pra separar 9 dela');
assert.deepStrictEqual([nao(sep({ qtd: 3, caixa: 'CXM-000003' })).falta_para, nao(sep({ qtd: 3, caixa: 'CXM-000003' })).sobra], [true, 5]);
assert.ok(/não ficam em C-01-01-01/.test(nao(sep({ qtd: 3, caixa: 'CXM-000003', para: 'C-01-01-01' })).erro));
assert.ok(/caixa master fechada/.test(nao(sep({ qtd: 3, caixa: 'CXM-000003', para: 'M-01-01-01' })).erro));
assert.strictEqual(nao(sep({ qtd: 3, caixa: 'CXM-000003', para: 'D-01-01-01' })).com_codigo, true);
assert.strictEqual(nao(sep({ qtd: 3, caixa: 'CXM-000099' })).mudou, true, 'caixa que não está em lugar nenhum');
assert.strictEqual(it('C-01-01-01').qtd, 20, 'nada mudou nas recusas');
/* ABERTA: 3 saem, as 5 que sobram vão pra posição das soltas (que já tinha 2), sem a marca da master */
ok(e.definir({ endereco: 'S-01-01-01', sku: 'P1', qtd: 2, master: false, quem: 'ana', agora: agora() }));
r = ok(sep({ qtd: 3, caixa: 'CXM-000003', para: 'S-01-01-01', envio: 'sep-cx-000002' }));
assert.deepStrictEqual([r.separado, r.sobra, r.para, r.item.qtd, r.item.lpn, r.lancamento.celulas, r.mover.tipo, r.mover.qtd, r.mover.cxm, r.mover.celulas],
  [3, 5, 'S-01-01-01', 12, ['CXM-000001'], [{ endereco: 'C-01-01-01', antes: 15, depois: 12 }], 'mover', 5, 'CXM-000003',
    [{ endereco: 'C-01-01-01', antes: 20, depois: 15 }, { endereco: 'S-01-01-01', antes: 2, depois: 7 }]], 'a caixa aberta');
{ const x = JSON.parse(fs.readFileSync(path.join(dir, 'a-estoque.json'), 'utf8')).itens['S-01-01-01'].P1;
  assert.deepStrictEqual([x.qtd, x.master, 'lpn' in x], [7, false, false], 'as soltas, sem código e sem a marca'); }
assert.deepStrictEqual([e.verCaixa('CXM-000003').caixa.saiu.aberta, e.verCaixa('CXM-000003').caixa.pecas], [{ tirou: 3, sobra: 5, para: 'S-01-01-01' }, 3], 'o que saiu nela');
/* a sobra numa posição nova: solta (sem a marca da master, sem código) */
{ gc('CXM-000006', 'F-01-01-01', 7);
  ok(e.separar({ endereco: 'F-01-01-01', sku: 'P1', qtd: 2, caixa: 'CXM-000006', para: 'T-01-01-01', quem: 'lu', agora: agora(), lista: 'L1' }));
  const x = JSON.parse(fs.readFileSync(path.join(dir, 'a-estoque.json'), 'utf8')).itens['T-01-01-01'].P1;
  assert.deepStrictEqual([x.qtd, x.master, 'lpn' in x], [5, false, false], 'a posição nova das soltas'); }
assert.ok(/sobra da 📦 caixa CXM-000003 aberta/.test(e.historico({}).linhas.find((l) => l.tipo === 'mover' && l.cxm === 'CXM-000003').motivo || ''), 'o motivo no Histórico');
r = ok(sep({ qtd: 3, caixa: 'CXM-000003', para: 'S-01-01-01', envio: 'sep-cx-000002' }));
assert.deepStrictEqual([r.repetido, it('C-01-01-01').qtd, it('S-01-01-01').qtd], [true, 12, 7], 'a repetição não tira nem leva de novo');
/* a 1ª gravação foi (a sobra) e a 2ª não: a repetição acha a caixa já com as peças que saem — e só tira ela */
{ gc('CXM-000005', 'E-01-01-01', 10);
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'a-estoque.json'), 'utf8'));
  d.lpn['CXM-000005'].pecas = 4; d.itens['E-01-01-01'].P1.qtd = 4; d.itens['S-01-01-01'].P1.qtd += 6;
  fs.writeFileSync(path.join(dir, 'a-estoque.json'), JSON.stringify(d));
  r = ok(e.separar({ endereco: 'E-01-01-01', sku: 'P1', qtd: 4, caixa: 'CXM-000005', para: 'S-01-01-01', quem: 'lu', agora: agora(), lista: 'L1', envio: 'sep-cx-000003' }));
  assert.deepStrictEqual([r.sobra, it('E-01-01-01'), it('S-01-01-01').qtd], [0, null, 13], 'a caixa sai inteira, a sobra não vai duas vezes'); }
/* a última caixa: a posição fica sem o produto */
r = ok(sep({ qtd: 12, caixa: 'CXM-000001' }));
assert.deepStrictEqual([r.item, it('C-01-01-01')], [null, null]);
/* a separação de sempre (sem código) não mudou */
r = ok(e.separar({ endereco: 'S-01-01-01', sku: 'P1', qtd: 1, quem: 'lu', agora: agora(), lista: 'L1' }));
assert.strictEqual(r.item.qtd, 12);

/* ═══ B — a lista ═══ */
const e2 = GE.criar({ arquivo: path.join(dir, 'b-estoque.json') });
const s = GS.criar({ arquivo: path.join(dir, 'b-separacao.json'), estoque: e2, ehDefeito: () => false });
const gc2 = (cx, end, pecas) => ok(e2.guardarCaixa({ caixa: cx, endereco: end, de: '', conteudo: { sku: 'P1', pecas, medida: M }, quem: 'ana', agora: agora() }));
ok(e2.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 3, master: false, quem: 'ana', agora: agora() }));   /* a solta */
ok(e2.definir({ endereco: 'B-01-01-01', sku: 'P1', qtd: 20, master: true, por_caixa: 10, medida: M, quem: 'ana', agora: agora() }));   /* a master sem etiqueta */
gc2('CXM-000001', 'C-01-01-01', 12); gc2('CXM-000002', 'C-01-01-01', 5); gc2('CXM-000003', 'D-01-01-01', 9);
const ped = (id, q) => ({ id, numero: 'N' + id, marketplace: 'ml', itens: [{ sku: 'P1', qtd: q }] });
const pegar = (l) => l.linhas[0].pegar.map((p) => [p.endereco, p.qtd].concat(p.caixas ? [p.caixas.map((c) => c.codigo + (c.abrir ? '/' + c.abrir : ''))] : []));
/* 4: a solta e uma master aberta — a com etiqueta fica */
let L = ok(s.criarLista({ pedidos: [ped(1, 4)], quem: 'lu', agora: agora() })).lista;
assert.deepStrictEqual(pegar(L), [['A-01-01-01', 3], ['B-01-01-01', 1]], '1º a solta, 2º a master sem etiqueta');
ok(s.cancelar({ id: L.id, quem: 'lu', agora: agora() }));
/* 40: tudo sem etiqueta (23) e o resto, 17, das com etiqueta: inteiras a maior primeiro (12 e 5) */
L = ok(s.criarLista({ pedidos: [ped(2, 40)], quem: 'lu', agora: agora() })).lista;
assert.deepStrictEqual(pegar(L), [['B-01-01-01', 20], ['A-01-01-01', 3], ['C-01-01-01', 17, ['CXM-000001', 'CXM-000002']]]);
ok(s.cancelar({ id: L.id, quem: 'lu', agora: agora() }));
/* 30: falta 7 depois do sem etiqueta — a de 5 inteira e 2 de UMA aberta: a menor que cobre (a de 9, não a de 12) */
L = ok(s.criarLista({ pedidos: [ped(3, 30)], quem: 'lu', agora: agora() })).lista;
assert.deepStrictEqual(pegar(L), [['B-01-01-01', 20], ['A-01-01-01', 3], ['C-01-01-01', 5, ['CXM-000002']], ['D-01-01-01', 2, ['CXM-000003/2']]]);
/* a outra lista não escolhe as caixas desta (a 12 sobrou: 4 dela, aberta) */
const L2 = ok(s.criarLista({ pedidos: [ped(4, 4)], quem: 'bia', agora: agora() })).lista;
assert.deepStrictEqual(pegar(L2), [['C-01-01-01', 4, ['CXM-000001/4']]], 'o reservado: as caixas da outra lista ficam');
/* o bipe com a caixa: inteira; aberta com a posição das soltas; a lista mostra só as que faltam */
const bip = (o) => s.bipar(Object.assign({ id: L.id, sku: 'P1', quem: 'lu', agora: agora() }, o));
assert.strictEqual(nao(bip({ endereco: 'C-01-01-01', qtd: 5, envio: 'bip-cx-000001' })).com_codigo, true, 'sem a caixa, nada sai');
assert.deepStrictEqual([nao(bip({ endereco: 'C-01-01-01', qtd: 5, caixa: 'CXM-000003', envio: 'bip-cx-000009' })).st, nao(bip({ endereco: 'C-01-01-01', qtd: 5, caixa: 'CXM-000003', envio: 'bip-cx-000010' })).mudou], [409, true], 'a caixa de outra posição: 409 (mudou)');
r = ok(bip({ endereco: 'C-01-01-01', qtd: 5, caixa: 'CXM-000002', envio: 'bip-cx-000002' }));
{ const p = r.lista.linhas[0].pegar.find((x) => x.endereco === 'C-01-01-01'); assert.deepStrictEqual([p.resta, p.caixas], [0, []]); }
r = nao(bip({ endereco: 'D-01-01-01', qtd: 2, caixa: 'CXM-000003', envio: 'bip-cx-000003' }));
assert.deepStrictEqual([r.falta_para, r.st], [true, 400], 'aberta sem a posição das soltas: nada sai');
r = ok(bip({ endereco: 'D-01-01-01', qtd: 2, caixa: 'CXM-000003', para: 'A-01-01-01', envio: 'bip-cx-000004' }));
assert.deepStrictEqual([r.sobra, e2.ondeEsta('P1').locais.find((x) => x.endereco === 'A-01-01-01').qtd, r.lista.linhas[0].pegar.find((x) => x.endereco === 'D-01-01-01').resta], [7, 10, 0]);
/* o bipe em andamento (a lista não gravou o fim): acertado pela contagem COM a caixa */
{ const arqS = path.join(dir, 'b-separacao.json'), d = JSON.parse(fs.readFileSync(arqS, 'utf8'));
  const p = d.listas[L2.id].linhas[0].pegar[0];
  r = ok(e2.separar({ endereco: 'C-01-01-01', sku: 'P1', qtd: 4, caixa: 'CXM-000001', para: 'A-01-01-01', quem: 'bia', agora: agora(), lista: L2.id, envio: 'bip-cx-000005' }));
  p.pendentes = [{ e: 'bip-cx-000005', q: 4, quem: 'bia', em: new Date(agora()).toISOString(), caixa: 'CXM-000001', para: 'A-01-01-01' }];
  fs.writeFileSync(arqS, JSON.stringify(d));
  const v = ok(s.ver({ id: L2.id }));
  assert.deepStrictEqual([v.lista.linhas[0].pegar[0].resta, v.lista.estado], [0, 'concluida'], 'o em andamento com a caixa virou pego'); }

/* (Codex #1222) duas listas com caixas diferentes da mesma posição: a caixa da outra lista não sai por esta */
{ const e4 = GE.criar({ arquivo: path.join(dir, 'd-estoque.json') });
  const s4 = GS.criar({ arquivo: path.join(dir, 'd-separacao.json'), estoque: e4, ehDefeito: () => false });
  for (const cx of ['CXM-000001', 'CXM-000002']) ok(e4.guardarCaixa({ caixa: cx, endereco: 'C-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 5, medida: M }, quem: 'ana', agora: agora() }));
  const La = ok(s4.criarLista({ pedidos: [ped(11, 5)], quem: 'lu', agora: agora() })).lista, Lb = ok(s4.criarLista({ pedidos: [ped(12, 5)], quem: 'bia', agora: agora() })).lista;
  assert.deepStrictEqual([pegar(La), pegar(Lb)], [[['C-01-01-01', 5, ['CXM-000001']]], [['C-01-01-01', 5, ['CXM-000002']]]]);
  r = nao(s4.bipar({ id: La.id, endereco: 'C-01-01-01', sku: 'P1', qtd: 5, caixa: 'CXM-000002', quem: 'lu', envio: 'bip-cx-000020', agora: agora() }));
  assert.deepStrictEqual([r.st, r.caixa_de_outra_lista, /CXM-000002 está separada pra outra lista \(de bia\)/.test(r.erro), e4.ondeEsta('P1').locais[0].lpn], [409, { quem: 'bia' }, true, ['CXM-000001', 'CXM-000002']], 'nada saiu');
  ok(s4.bipar({ id: Lb.id, endereco: 'C-01-01-01', sku: 'P1', qtd: 5, caixa: 'CXM-000002', quem: 'bia', envio: 'bip-cx-000021', agora: agora() }));
  ok(s4.bipar({ id: La.id, endereco: 'C-01-01-01', sku: 'P1', qtd: 5, caixa: 'CXM-000001', quem: 'lu', envio: 'bip-cx-000022', agora: agora() }));
  /* (Codex #1222) o "onde estão" de vários produtos (o da onda) também leva as peças de cada caixa */
  ok(e4.guardarCaixa({ caixa: 'CXM-000003', endereco: 'J-01-01-01', de: '', conteudo: { sku: 'P2', pecas: 7, medida: M }, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(e4.ondeEstao(['P2']).locais.P2[0].caixas, [{ codigo: 'CXM-000003', pecas: 7 }]); }
/* o "não tem aqui" na solta: o resto vai pra caixa com código que sobrou na posição que a lista já tinha (junta as caixas) */
{ const e3 = GE.criar({ arquivo: path.join(dir, 'c-estoque.json') });
  const s3 = GS.criar({ arquivo: path.join(dir, 'c-separacao.json'), estoque: e3, ehDefeito: () => false });
  ok(e3.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 2, master: false, quem: 'ana', agora: agora() }));
  for (const [cx, n] of [['CXM-000001', 4], ['CXM-000002', 6]]) ok(e3.guardarCaixa({ caixa: cx, endereco: 'C-01-01-01', de: '', conteudo: { sku: 'P1', pecas: n, medida: M }, quem: 'ana', agora: agora() }));
  const L3 = ok(s3.criarLista({ pedidos: [ped(7, 6)], quem: 'lu', agora: agora() })).lista;
  assert.deepStrictEqual(pegar(L3), [['A-01-01-01', 2], ['C-01-01-01', 4, ['CXM-000001']]]);
  r = ok(s3.naoTem({ id: L3.id, endereco: 'A-01-01-01', sku: 'P1', quem: 'lu', agora: agora() }));
  assert.deepStrictEqual(pegar(r.lista), [['A-01-01-01', 2], ['C-01-01-01', 6, ['CXM-000001', 'CXM-000002/2']]], 'junta a caixa escolhida agora'); }

module.exports = { feito: true };
console.log('ok — 📦 a separação pela caixa com código (v146): sai pela caixa, inteira ou aberta (a sobra pra posição das soltas), a etiqueta não vale mais; a lista: a solta, a master sem etiqueta, e só então a com etiqueta (inteiras, a menor aberta), sem escolher a da outra lista; o bipe com a caixa e o acerto');
