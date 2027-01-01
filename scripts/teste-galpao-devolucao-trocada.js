'use strict';
/* scripts/teste-galpao-devolucao-trocada.js — 🔄 O A GUARDAR MOSTRA O QUE VOLTOU DE FATO (31/12/2026).
   O dono triou como divergente 2 G12-B-G9 que voltaram de uma venda de 2 GLOBO12-BRANCO e não achou no A guardar: "O ideal, era eu
   conseguir gerar a devolução da NF com o mesmo produto X da NF de venda, mas no WMS, no A GUARDAR, refletisse os produtos que de fato
   vieram divergentes … senão vai dar erro. No WMS o A GUARDAR vai entender que o produto q tá voltando é X, mas no caso é Y".
   O código de produção:
   A. lib/galpao-devolucao-trocada › itensQueVieram — as linhas da nota viram o que a triagem recebeu, sem mudar o índice de nenhuma;
   B. lib/galpao-triagem-devolucao › triagensDe — muitas notas de uma vez, de 50 em 50; o que não veio é "não sei";
   C. lib/galpao-entradas — a rodada troca a nota em que veio peça trocada, só enquanto nada foi guardado; o Devoluções que não responde
      não apaga o que já se sabia e pede pra perguntar de novo;
   D. a rota (as empresas do galpão): a lista com o Y (nome, foto e EAN dele), o guardar do Y em posição boa, e o quadro do X aberto antes
      da troca que não guarda Y sem saber;
   E. a tela: "Veio trocado: a nota diz 2× X", a linha que não veio não aparece nem conta, e a pesquisa acha pelos dois. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-trocada-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-entradas');
const GEst = require('../lib/galpao-estoque');
const TD = require('../lib/galpao-triagem-devolucao');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const { itensQueVieram } = require('../lib/galpao-devolucao-trocada');
const CHAVE = 'chave-de-teste-do-devolucoes-0123456789';
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };

const L = (codigo, quantidade, extra) => Object.assign({ codigo, descricao: 'Nome ' + codigo, quantidade, unidade: 'PC', gtin: '7890000000001', cfop: '1202' }, extra || {});
const TR = (sku, boas, trocadas, extra) => Object.assign({ sku, boas: boas || 0, defeito: 0, indefinido: 0, sem_chegada: 0 }, trocadas ? { trocadas, titulo: 'Titulo ' + sku } : {}, extra || {});
const T = (...itens) => ({ triada: true, itens });
const vieram = (itens, tri) => itensQueVieram(itens, tri, GE.ehDevolucao);
const resumo = (l) => l && l.map((x) => x.codigo + ':' + x.quantidade + (x.nao_veio ? ':nao_veio' : '') + (x.trocado ? ':no lugar de ' + x.trocado.map((y) => y.qtd + 'x' + y.codigo).join('+') : ''));

(async () => {
  /* ═══ A — as linhas ═══ */
  /* o caso do dono */
  assert.deepStrictEqual(vieram([L('GLOBO12-BRANCO', 2)], T(TR('G12-B-G9', 2, 2))),
    [{ codigo: 'G12-B-G9', descricao: 'Titulo G12-B-G9', quantidade: 2, unidade: 'PC', gtin: null, cfop: '1202', trocado: [{ codigo: 'GLOBO12-BRANCO', qtd: 2 }] }], 'a nota diz 2 X, voltaram 2 Y: a linha é o Y (sem o EAN do X)');
  for (const [nome, itens, tri, quer] of [
    ['a devolução comum não muda', [L('X', 2)], T(TR('X', 2)), null],
    ['a nota sem triagem não muda', [L('X', 2)], { triada: false, itens: [] }, null],
    ['voltaram MENOS Y do que a nota diz', [L('X', 3)], T(TR('Y', 2, 2)), ['Y:2:no lugar de 3xX']],
    ['1 X certo e 1 Y no lugar do outro', [L('X', 2)], T(TR('X', 1), TR('Y', 1, 1)), ['X:1', 'Y:1:no lugar de 1xX']],
    ['a nota com 2 produtos, um trocado', [L('A', 1), L('B', 1)], T(TR('b', 1), TR('Y', 1, 1)), ['Y:1:no lugar de 1xA', 'B:1']],
    ['2 Y no lugar de A e B: a linha de B não veio (o índice das linhas não muda)', [L('A', 1), L('B', 1)], T(TR('Y', 2, 2)), ['Y:2:no lugar de 1xA+1xB', 'B:1:nao_veio']],
    ['dois produtos no lugar de um: o 2º entra no fim', [L('X', 2)], T(TR('Y', 1, 1), TR('Z', 1, 1)), ['Y:1:no lugar de 2xX', 'Z:1:no lugar de 2xX']],
    ['voltou B no lugar do A, e o B da nota também veio', [L('A', 1), L('B', 1)], T(TR('B', 2, 1)), ['A:1:nao_veio', 'B:2:no lugar de 1xA']],
    ['o mesmo SKU em 2 linhas da nota', [L('X', 1), L('x', 2)], T(TR('X', 2), TR('Y', 1, 1)), ['X:1', 'x:1', 'Y:1:no lugar de 1xX']],
    ['a 1ª linha do mesmo SKU toma o que veio; a 2ª fica livre pro Y', [L('X', 1), L('X', 1)], T(TR('X', 1), TR('Y', 1, 1)), ['X:1', 'Y:1:no lugar de 1xX']],
    ['a nota já corrigida à mão no Bling (diz Y) não muda', [L('Y', 2)], T(TR('Y', 2, 2)), null],
    ['a linha importada da nota mista fica como está', [L('IMP', 9, { cfop: '3101' }), L('X', 1)], T(TR('Y', 1, 1)), ['IMP:9', 'Y:1:no lugar de 1xX']],
    ['a linha sem SKU fica como está', [L(null, 1), L('X', 1)], T(TR('Y', 1, 1)), ['null:1', 'Y:1:no lugar de 1xX']],
    ['só linha que não é de devolução: não muda', [L('IMP', 9, { cfop: '3101' })], T(TR('Y', 1, 1)), null],
    ['o que voltou com defeito e o que a triagem não sabe dizer também chegaram', [L('X', 3)], T(TR('Y', 1, 1, { defeito: 1, indefinido: 1 })), ['Y:3:no lugar de 3xX']],
    ['a estornada sem retorno não é peça', [L('X', 1)], T(TR('Y', 0, 0, { sem_chegada: 1 })), null],
    ['produto que veio certo e a nota não tem: não casa — a nota fica como está', [L('X', 2)], T(TR('KIT-X', 1), TR('Y', 1, 1)), null],
    ['peça recebida sem o SKU: a nota fica como está', [L('X', 2)], T(TR('Y', 1, 1), TR(null, 1)), null]]) {
    assert.deepStrictEqual(resumo(vieram(itens, tri)), quer, nome);
  }
  { const orig = [L('X', 2)], cru = JSON.stringify(orig); vieram(orig, T(TR('X', 1), TR('Y', 1, 1))); assert.strictEqual(JSON.stringify(orig), cru, 'a nota lida não é mexida'); }
  assert.strictEqual(vieram(null, T(TR('Y', 1, 1))), null); assert.strictEqual(vieram([L('X', 1)], null), null);

  /* ═══ B — a pergunta em lote ═══ */
  { const idas = [];
    const td = (resp) => TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, prazoMs: 30, buscar: async (u, o) => { const b = JSON.parse(o.body); idas.push(b.ids.length); return { status: 200, json: async () => resp(b.ids, idas.length) }; } });
    const cinquentaE1 = Array.from({ length: 51 }, (_, i) => String(1000 + i));
    let r = await td((ids) => ({ ok: true, triagens: { [ids[0]]: { itens: [TR(' Y ', 2, 2)] } } })).triagensDe({ empresa: 'good', notas: cinquentaE1.concat(['1000', 'x', null]) });
    assert.deepStrictEqual([r.ok, idas, Object.keys(r.triagens).length, r.triagens[1000], r.triagens[1001]], [true, [50, 1], 51, { triada: true, itens: [TR('Y', 2, 2, { titulo: 'Titulo  Y' })] }, { triada: false, itens: [] }],
      'de 50 em 50, sem repetir; a trocada com o nome dela; a que o Devoluções não tem: não triada');
    idas.length = 0;
    r = await td((ids, vez) => (vez === 1 ? { ok: true, triagens: {} } : { ok: false })).triagensDe({ empresa: 'good', notas: cinquentaE1 });
    assert.ok(r.ok === false && Object.keys(r.triagens).length === 50 && !('1050' in r.triagens) && /tente de novo/.test(r.erro), 'o 2º lote não respondeu: fica o que veio, e a que falta é "não sei"');
    r = await td(() => ({ ok: true, triagens: { 7: { itens: [TR('Y', 1, 1, { trocadas: 'x' })] }, 8: { itens: [TR('Z', 1)] } } })).triagensDe({ empresa: 'good', notas: ['7', '8'] });
    assert.deepStrictEqual([r.ok, Object.keys(r.triagens)], [true, ['8']], 'a triagem fora do combinado fica de fora (é "não sei"), as outras valem');
    r = await TD.criar({ url: '', chave: '' }).triagensDe({ empresa: 'good', notas: ['7'] });
    assert.ok(r.ok === false && r.sem_config === true, 'sem as variáveis: dito');
    r = await td(() => ({ ok: true, triagens: { 7: { itens: [TR('Y', 2, 2), TR('W', 1, 0, { titulo: 'nao trocada' })] } } })).triagemDe({ empresa: 'good', nota: '7' });
    assert.deepStrictEqual(r, { ok: true, triada: true, itens: [TR('Y', 2, 2), TR('W', 1)] }, 'a pergunta de UMA nota traz a troca do mesmo jeito'); }

  /* ═══ C — a rodada ═══ */
  const AGORA = Date.parse('2026-12-31T18:00:00Z');
  const NOTA = (id, itens) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-31 14:00:00', itens });
  const bling = (det) => async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: Object.values(det).map((d) => ({ id: d.id, numero: d.numero, serie: 1, tipo: 0, situacao: 6, dataEmissao: d.dataEmissao })) } }
    : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
  { const det = { 31: NOTA(31, [L('X', 2)]), 32: NOTA(32, [L('IMP', 5, { cfop: '3101' })]), 33: NOTA(33, [L('A', 1), L('B', 1)]), 34: NOTA(34, [L('Q', 1)]) };
    const ge = GE.criar({ arquivo: path.join(dir, 'c.json'), guardados: path.join(dir, 'c-g.json'), agora: () => AGORA });
    const pedidos = [];
    let resp = { ok: true, triagens: { 31: T(TR('Y', 2, 2)), 33: T(TR('W', 2, 2)), 34: { triada: false, itens: [] } } };
    const rodada = () => ge.atualizar({ ler: bling(det), leituras: 40, trocas: async (ids) => { pedidos.push(ids.slice().sort()); return typeof resp === 'function' ? resp() : resp; } });
    const nota = (id) => ge.lista().notas.find((n) => n.id === String(id));
    let r = await rodada();
    assert.deepStrictEqual([r.ok, r.trocadas, pedidos], [true, 2, [['31', '33', '34']]], 'pergunta só pelas notas de devolução (a importação não)');
    assert.deepStrictEqual([resumo(nota(31).itens), resumo(nota(33).itens), resumo(nota(34).itens)], [['Y:2:no lugar de 2xX'], ['W:2:no lugar de 1xA+1xB', 'B:1:nao_veio'], ['Q:1']], 'a lista mostra o que chegou');
    assert.deepStrictEqual([nota(33).sem_identificacao, nota(33).qtd_desconhecida, nota(33).completa, nota(33).itens[1].pendencia, 'veio' in nota(31)], [0, 0, false, null, false], 'a linha que não veio não é pendência');
    /* a linha que não veio não se guarda nem se dispensa */
    assert.strictEqual(ge.registrarGuarda({ nota: '33', item: 1, endereco: 'A', qtd: 1, envio: 'envio-0000' }).ok, false);
    assert.strictEqual(ge.dispensarItem({ nota: '33', item: 1 }).ok, false);
    /* o Devoluções não respondeu: o que se sabia fica, e a rodada diz que falta perguntar */
    for (const ruim of [{ ok: false, triagens: {} }, () => { throw new Error('caiu'); }, null]) {
      resp = ruim; r = await rodada();
      assert.deepStrictEqual([r.ok, r.trocas_sem_resposta, resumo(nota(31).itens), ge.lista().ultima.trocas_sem_resposta], [true, 3, ['Y:2:no lugar de 2xX'], 3], '⚠️ sem resposta: a troca que se sabia não some');
    }
    resp = { ok: false, sem_config: true, triagens: {} }; r = await rodada();
    assert.deepStrictEqual([r.trocas_sem_resposta, 'trocas_sem_resposta' in ge.lista().ultima], [undefined, false], 'sem as variáveis: nada a perguntar de novo');
    /* guardou a 1ª peça: a LINHA dela não muda mais (o guardado aponta pra ela) — nem quando alguém guarda ENQUANTO se espera a resposta. A nota com o que guardar
       segue sendo perguntada (01/01/2027, GW10: antes, a 1ª peça congelava a nota inteira) */
    assert.deepStrictEqual(ge.registrarGuarda({ nota: '33', item: 0, endereco: 'A-01', qtd: 1, envio: 'envio-0001' }), { ok: true, guardado: 1, falta: 1 }, 'guarda o W (2 vieram)');
    resp = () => { assert.ok(ge.registrarGuarda({ nota: '31', item: 0, endereco: 'A-01', qtd: 1, envio: 'envio-0002' }).ok); return { ok: true, triagens: { 31: T(TR('X', 2)), 34: T(TR('Y', 1, 1)) } }; };
    pedidos.length = 0; r = await rodada();
    assert.deepStrictEqual([pedidos, resumo(nota(31).itens), resumo(nota(33).itens), resumo(nota(34).itens)], [[['31', '33', '34']], ['Y:2:no lugar de 2xX'], ['W:2:no lugar de 1xA+1xB', 'B:1:nao_veio'], ['Y:1:no lugar de 1xQ']],
      '⚠️ a linha com peça guardada não é trocada com a resposta que chegou depois; a 34, triada agora, trocou');
    assert.deepStrictEqual([nota(31).rever, nota(33).rever, nota(34).rever, r.rever], [{ guardado: [{ codigo: 'Y', qtd: 1 }], veio: [{ codigo: 'X', qtd: 2 }] }, undefined, undefined, 1], '⚠️ e a 31 pede pra conferir: guardaram Y, e a triagem diz X');
    assert.ok(ge.registrarGuarda({ nota: '33', item: 0, endereco: 'A-01', qtd: 1, envio: 'envio-0003' }).ok);
    assert.strictEqual(nota(33).completa, true, 'guardou os 2 W: a nota está completa (a linha que não veio não segura)');
    assert.strictEqual(ge.jaGuardado({ nota: '33', item: 0, envio: 'envio-0003' }).repetido, true);
    /* (Codex #2651) a peça que entrou na posição e a nota ainda não registrou aponta pra linha: a nota dela não troca; sem saber, nenhuma troca */
    for (const [presas, quer] of [[() => ['34', 99], ['Y:1:no lugar de 1xQ']], [() => null, ['Y:1:no lugar de 1xQ']], [() => { throw new Error('x'); }, ['Y:1:no lugar de 1xQ']]]) {
      r = await ge.atualizar({ ler: bling(det), leituras: 40, presas, trocas: async () => ({ ok: true, triagens: { 34: T(TR('Q', 1)) } }) });
      assert.deepStrictEqual([r.ok, resumo(nota(34).itens)], [true, quer], '⚠️ a nota com peça na posição ainda sem registro não troca de produto');
    }
    /* (Codex #2651) o guardar que cai ENTRE a resposta da triagem e a gravação da lista: em qualquer ponto da espera, o que foi guardado como X fica na linha do X */
    for (let k = 0; k <= 12; k++) {
      const g2 = GE.criar({ arquivo: path.join(dir, 'k' + k + '.json'), guardados: path.join(dir, 'k' + k + '-g.json'), agora: () => AGORA }), so = { 51: NOTA(51, [L('X', 2)]) }, le = () => g2.lista().notas.find((n) => n.id === '51').itens[0];
      await g2.atualizar({ ler: bling(so), leituras: 40 }); let guardou = null, passos = Promise.resolve();
      const guardar = () => { const it = le(); if (it.codigo === 'X') { assert.ok(g2.registrarGuarda({ nota: '51', item: 0, endereco: 'A-01', qtd: 1, envio: 'envio-k' + k }).ok); guardou = 'X'; } };   /* como a rota: lê o produto da linha e guarda, sem esperar no meio */
      await g2.atualizar({ ler: bling(so), leituras: 40, presas: () => [], trocas: () => { const p = Promise.resolve({ ok: true, triagens: { 51: T(TR('Y', 2, 2)) } }); passos = p; for (let i = 0; i < k; i++) passos = passos.then(() => {}); passos = passos.then(guardar); return p; } }); await passos;
      const fim = le(); assert.ok(guardou === 'X' ? fim.codigo === 'X' && fim.guardado === 1 : fim.codigo === 'Y' && !fim.guardado, '⚠️ guardou ' + guardou + ' no passo ' + k + ', e a linha virou ' + fim.codigo + ' com ' + fim.guardado);
    }
    /* a triagem corrigida (não era trocada): volta a ser a nota */
    resp = { ok: true, triagens: { 34: T(TR('Q', 1)) } };
    await ge.atualizar({ ler: bling(det), leituras: 40, presas: () => ['31'], trocas: async () => resp });
    assert.deepStrictEqual(resumo(nota(34).itens), ['Q:1'], 'a triagem corrigida desfaz a troca (nada tinha sido guardado)');
    /* a nota que "não vem pro galpão" não é perguntada; sem a função, tudo como antes */
    assert.ok(ge.foraDoGalpao({ nota: '34' }).ok);
    pedidos.length = 0; await rodada(); assert.deepStrictEqual(pedidos, [['31']], 'a que não vem pro galpão (34) e a toda guardada (33) não são perguntadas; a 31, com peça a guardar, sim');
    pedidos.length = 0;
    fs.writeFileSync(path.join(dir, 'c-g.json'), 'lixo');
    r = await rodada(); assert.deepStrictEqual([r.ok, pedidos], [true, []], 'o arquivo dos guardados que não lê: não troca nada (não se sabe o que já foi guardado)'); }

  /* ═══ C2 — 01/01/2027 (auditoria do GPT, GW10): A TROCA DESCOBERTA DEPOIS DE GUARDAR PARTE DA NOTA. A nota diz A e B; chegaram A e Y. A 1ª pergunta à triagem falhou,
     guardaram o A, e o B (que não chegou) ficava na lista pra sempre, sem aviso ═══ */
  { let vez = 0;
    const caso = async (itens, guarda, tri, mais) => { const nome = 'gw10-' + (++vez), det = { 61: NOTA(61, itens) };
      const g = GE.criar({ arquivo: path.join(dir, nome + '.json'), guardados: path.join(dir, nome + '-g.json'), agora: () => AGORA }), idas = [], n = () => g.lista().notas.find((x) => x.id === '61');
      let t = null;
      const roda = (presas) => g.atualizar(Object.assign({ ler: bling(det), leituras: 40, trocas: async (ids) => { idas.push(ids.slice()); return t ? { ok: true, triagens: { 61: t } } : { ok: false, triagens: {} }; } }, presas ? { presas } : {}));
      const guardar = (item, qtd) => assert.ok(g.registrarGuarda({ nota: '61', item, endereco: 'A-01', qtd, envio: nome + '-' + item + '-' + (++vez) }).ok, nome + ' item ' + item);
      await roda(); for (const [i, q] of guarda) guardar(i, q);
      t = tri; idas.length = 0; const r = await roda(mais && mais.presas);
      return { r, idas, n, roda, guardar, tri: (x) => { t = x; } }; };
    let c = await caso([L('A', 1), L('B', 1)], [[0, 1]], T(TR('A', 1), TR('Y', 1, 1)));
    assert.deepStrictEqual([c.idas, resumo(c.n().itens), c.n().itens[0].guardado, c.n().rever, c.n().completa, c.r.trocadas], [[['61']], ['A:1', 'Y:1:no lugar de 1xB'], 1, undefined, false, 1], '⚠️ GW10 — o A guardado fica na linha dele, e o que falta vira o Y que chegou');
    c.guardar(1, 1); assert.strictEqual(c.n().completa, true);
    c.idas.length = 0; await c.roda(); assert.deepStrictEqual(c.idas, [], 'guardada inteira: não é mais perguntada');
    /* a mesma linha: guardou 1 X de 2, e chegaram 1 X e 1 Y */
    c = await caso([L('X', 2)], [[0, 1]], T(TR('X', 1), TR('Y', 1, 1)));
    assert.deepStrictEqual([resumo(c.n().itens), c.n().itens[0].guardado, c.n().rever, c.n().completa], [['X:1', 'Y:1:no lugar de 1xX'], 1, undefined, false], 'a linha com 1 guardada fica em 1, e o Y entra embaixo');
    /* o guardado não combina: outro produto, mais do que chegou, a linha que não chegou — nada muda, e a nota pede pra conferir */
    for (const [itens, guarda, tri, quer, rever] of [
      [[L('A', 2), L('B', 1)], [[0, 1]], T(TR('B', 1), TR('Y', 2, 2)), ['A:2', 'B:1'], { guardado: [{ codigo: 'A', qtd: 1 }], veio: [{ codigo: 'Y', qtd: 2 }, { codigo: 'B', qtd: 1 }] }],
      [[L('A', 3)], [[0, 2]], T(TR('A', 1), TR('Y', 2, 2)), ['A:3'], { guardado: [{ codigo: 'A', qtd: 2 }], veio: [{ codigo: 'A', qtd: 1 }, { codigo: 'Y', qtd: 2 }] }],
      [[L('A', 2), L('B', 1), L('C', 1)], [[1, 1]], T(TR('A', 2), TR('Y', 1, 1)), ['A:2', 'B:1', 'C:1'], { guardado: [{ codigo: 'B', qtd: 1 }], veio: [{ codigo: 'A', qtd: 2 }, { codigo: 'Y', qtd: 1 }] }],
      [[L('A', 2), L('B', 1), L('C', 1)], [[2, 1]], T(TR('A', 2), TR('Y', 1, 1)), ['A:2', 'B:1', 'C:1'], { guardado: [{ codigo: 'C', qtd: 1 }], veio: [{ codigo: 'A', qtd: 2 }, { codigo: 'Y', qtd: 1 }] }]]) {
      c = await caso(itens, guarda, tri);
      assert.deepStrictEqual([resumo(c.n().itens), c.n().rever, c.r.rever], [quer, rever, 1], '⚠️ GW10 — não combina: a nota fica como está e pede pra conferir');
      /* terminaram de guardar assim mesmo: o aviso continua, e a nota segue sendo perguntada até combinar */
      itens.forEach((it, i) => { const f = it.quantidade - c.n().itens[i].guardado; if (f) c.guardar(i, f); });
      c.idas.length = 0; await c.roda(); assert.deepStrictEqual([c.n().completa, !!c.n().rever, c.idas], [true, true, [['61']]], 'completa, com o aviso');
      c.tri(T(...itens.map((it) => TR(it.codigo, it.quantidade)))); await c.roda(); assert.strictEqual(c.n().rever, undefined, 'a triagem corrigida: o aviso sai'); }
    /* sem resposta, ou com peça na posição ainda sem registro: nada muda e nada se afirma */
    c = await caso([L('A', 1), L('B', 1)], [[0, 1]], null); assert.deepStrictEqual([resumo(c.n().itens), c.n().rever, c.r.trocas_sem_resposta], [['A:1', 'B:1'], undefined, 1]);
    c = await caso([L('A', 1), L('B', 1)], [[0, 1]], T(TR('A', 1), TR('Y', 1, 1)), { presas: () => ['61'] }); assert.deepStrictEqual([resumo(c.n().itens), c.n().rever], [['A:1', 'B:1'], undefined]); }

  /* ═══ D — a rota, nas empresas do galpão ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = AGORA, listaDoServidor = null;
  for (const id of ['girassol', 'good']) {
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    const det = { 41: NOTA(41, [L('GLOBO12-BRANCO', 2)]), 42: NOTA(42, [L('A', 1), L('B', 1)]) };
    const tri = { 41: T(TR('G12-B-G9', 2, 2)), 42: T(TR('G12-B-G9', 2, 2)) }, lotes = [], bl = [];
    let responde = false, admin = false;
    const rota = RE.criar({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet: bling(det), empresaId: id,
      agora: () => relogio, esperaAgoraMs: 2000, souAdmin: () => admin, depoisDaEntrada: async (o) => { bl.push(o.sku); return null; }, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }), embaixoDe: () => true,
      lerIndiceEan: () => ({ 7898680308188: { sku: 'G12-B-G9', img: 'https://foto/g9.jpg' }, 'sku:G12-B-G9': { sku: 'G12-B-G9' }, 7890000000001: { sku: 'GLOBO12-BRANCO', img: 'https://foto/x.jpg' } }),
      triagemDaDevolucao: { triagemDe: async (o) => Object.assign({ ok: true }, tri[o.nota]), triagensDe: async (o) => { if (o.pra !== 'lista') lotes.push(o);   /* (31/12: a LISTA também pergunta — o `tri` de cada item; aqui contam só as idas da rodada) */
        return responde ? { ok: true, triagens: tri } : { ok: false, triagens: {} }; } } });
    const pedir = async (metodo, caminho, corpo) => { const res = {}; await rota({ headers: { cookie: 'u' }, corpo }, res, new URL('http://x/' + id + caminho), metodo); return res; };
    await pedir('GET', '/guardar-notas'); await rota.rodada();
    let l = (await pedir('GET', '/guardar-notas')).o, n = l.notas.find((x) => x.id === '41');
    assert.deepStrictEqual([n.itens[0].codigo, l.leitura.mais, lotes[0].empresa, lotes[0].notas.slice().sort()], ['GLOBO12-BRANCO', true, id, ['41', '42']], id + ': o Devoluções não respondeu: a nota como está, e a tela pergunta de novo logo');
    /* o estoquista não põe o X no lugar errado enquanto isso: a triagem desta nota não tem o X */
    let r = await pedir('POST', '/guardar-posicao', { nota: '41', item: 0, sku: 'GLOBO12-BRANCO', codigo: 'A-01-01-01', qtd: 1, envio: 'gua-00000001' });
    assert.ok(r.st === 409 && r.o.sem_triagem === true, '⚠️ ' + id + ': o X que não veio não entra na posição');
    responde = true; relogio += 61 * 1000;
    await pedir('GET', '/guardar-notas'); await rota.rodada();
    assert.strictEqual(lotes.length, 2, id + ': a próxima rodada já em 1 minuto');
    l = (await pedir('GET', '/guardar-notas')).o; n = l.notas.find((x) => x.id === '41');
    const y = n.itens[0];
    assert.deepStrictEqual([y.codigo, y.descricao, y.quantidade, y.gtin, y.img, y.devolucao, y.trocado, n.completa, l.leitura.mais],
      ['G12-B-G9', 'Titulo G12-B-G9', 2, '7898680308188', 'https://foto/g9.jpg', true, [{ codigo: 'GLOBO12-BRANCO', qtd: 2 }], false, false], '⚠️ ' + id + ': a lista mostra o Y — nome, foto e EAN dele — e o que a nota diz');
    /* o quadro aberto com o X antes da troca */
    r = await pedir('POST', '/guardar-posicao', { nota: '41', item: 0, sku: 'GLOBO12-BRANCO', codigo: 'A-01-01-01', qtd: 2, envio: 'gua-00000002' });
    assert.ok(r.st === 409 && r.o.outro_produto === true && /voltou outro produto: G12-B-G9, não GLOBO12-BRANCO/.test(r.o.erro), '⚠️ ' + id + ': quem estava com o X na tela não guarda Y sem saber: ' + JSON.stringify(r.o));
    r = await pedir('POST', '/guardar-posicao', { nota: '41', item: 0, sku: 'g12-b-g9', codigo: 'A-01-01-01', qtd: 2, envio: 'gua-00000003' });
    assert.deepStrictEqual([r.st, r.o.ok, r.o.guardado, r.o.falta], [200, true, 2, 0], '⚠️ ' + id + ': guarda os 2 Y em posição boa (o divergente é boa): ' + JSON.stringify(r.o));
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    assert.deepStrictEqual([est.ondeEsta('G12-B-G9').total, est.ondeEsta('GLOBO12-BRANCO').total, bl], [2, 0, ['G12-B-G9']], '⚠️ ' + id + ': a posição tem 2 Y e nenhum X; a localização no Bling é a do Y');
    { const T = require('../lib/galpao-trocados').ler(cache, relogio); assert.deepStrictEqual([T.ok, Object.keys(T.produtos).sort(), T.produtos['G12-B-G9'].dizia, T.produtos['G12-B-G9'].nota != null, Date.parse(T.produtos['G12-B-G9'].em) <= relogio], [true, ['G12-B-G9', 'GLOBO12-BRANCO'], ['GLOBO12-BRANCO'], true, true], '⚠️ ' + id + ': os dois produtos ficam anotados pra recontar'); }
    /* (Codex #2651) a linha que não chegou: nem o admin, com o quadro dela aberto de antes, põe na posição */
    admin = true;
    for (const corpo of [{ sku: 'B' }, {}]) {
      r = await pedir('POST', '/guardar-posicao', Object.assign({ nota: '42', item: 1, codigo: 'A-01-01-01', qtd: 1, envio: 'gua-00000010' }, corpo));
      assert.ok(r.st === 409 && r.o.outro_produto === true && /B não chegou nesta nota/.test(r.o.erro) && est.ondeEsta('B').total === 0, '⚠️ ' + id + ': a linha que não chegou não soma na posição: ' + JSON.stringify(r.o));
    }
    admin = false;
    assert.deepStrictEqual(est.entradasPendentes().pendentes, [], id + ': e nada fica pendente');
    /* (Codex #2667) a posição somou e a nota não gravou: a troca já fica anotada — quem registra depois não passa por ali de novo */
    { const T = require('../lib/galpao-trocados'), arqT = path.join(cache, T.ARQUIVO), tmpG = path.join(cache, 'galpao-guardados.json.tmp'); fs.renameSync(arqT, arqT + '.antes'); fs.mkdirSync(tmpG);
      r = await pedir('POST', '/guardar-posicao', { nota: '42', item: 0, codigo: 'A-01-01-01', qtd: 1, envio: 'gua-00000004' }); assert.deepStrictEqual([r.st, r.o.na_posicao], [500, true], JSON.stringify(r.o)); fs.rmdirSync(tmpG);
      const f = T.ler(cache, relogio).produtos; assert.deepStrictEqual([Object.keys(f).sort(), f['G12-B-G9'] && f['G12-B-G9'].nota], [['A', 'B', 'G12-B-G9'], '042'], '⚠️ ' + id + ': os produtos da nota 42 anotados mesmo sem ela gravar'); }
    /* a tela de antes (sem o sku) segue guardando */
    r = await pedir('POST', '/guardar-posicao', { nota: '42', item: 0, codigo: 'A-01-01-01', qtd: 1, envio: 'gua-00000004' });
    assert.strictEqual(r.st, 200, id + ': a tela de antes, sem o sku no pedido, guarda como era');
    l = (await pedir('GET', '/guardar-notas')).o;
    assert.strictEqual(l.notas.find((x) => x.id === '41').completa, true, id + ': a nota ficou guardada');
    listaDoServidor = l;
    /* (GW10) a triagem corrigida depois: o Y guardado já não combina — a lista leva o `rever`, e volta quando ela se acerta */
    const t42 = tri[42]; tri[42] = T(TR('A', 1), TR('B', 1)); relogio += 11 * 60 * 1000;
    await pedir('GET', '/guardar-notas'); await rota.rodada();
    n = (await pedir('GET', '/guardar-notas')).o.notas.find((x) => x.id === '42');
    assert.deepStrictEqual([n.rever, n.itens[0].codigo, n.itens[0].guardado], [{ guardado: [{ codigo: 'G12-B-G9', qtd: 1 }], veio: [{ codigo: 'A', qtd: 1 }, { codigo: 'B', qtd: 1 }] }, 'G12-B-G9', 1], '⚠️ ' + id + ': a rota diz que a nota pede pra conferir');
    tri[42] = t42; relogio += 11 * 60 * 1000; await pedir('GET', '/guardar-notas'); await rota.rodada();
    assert.strictEqual((await pedir('GET', '/guardar-notas')).o.notas.find((x) => x.id === '42').rever, undefined, id + ': combinou de novo, o aviso sai');
  }

  { const { eanDe, fotoDe } = require('../lib/checkout/galpao-foto-indice').criar({ lerIndice: () => ({ 7891: { sku: 'CURTO' }, 78911111: { sku: 'oito' }, 7891000000001: { sku: 'CAIXA-E-PECA' }, 17891000000008: { sku: 'caixa-e-peca' }, 'sku:SO-SKU': { sku: 'SO-SKU' } }) });
    assert.deepStrictEqual([eanDe('OITO'), eanDe('CAIXA-E-PECA'), eanDe('SO-SKU'), eanDe('CURTO'), eanDe('nao-tem'), eanDe(null), fotoDe('OITO')], ['78911111', null, null, null, null, null, null], 'o EAN do produto; com dois códigos (a caixa e a peça) não se sabe qual é'); }

  /* o que vai junto na lista de separação (as 2 vias): o que chegou, nunca a linha que não veio */
  assert.deepStrictEqual(require('../lib/galpao-no-caminho').candidatos(listaDoServidor.notas, () => [], ['A'], GE.ehDevolucao).map((c) => c.nota + ':' + c.i + ':' + c.sku + ':' + c.falta), ['42:0:G12-B-G9:1'], 'no caminho da separação só vai o que chegou');
  /* (Codex #2651) a posição somou o X e a nota não gravou, com a resposta do Devoluções no caminho: a rodada não troca a linha — senão a
     conferência seguinte registraria o X guardado como se fosse Y */
  { const cache = path.join(dir, 'presa'); fs.mkdirSync(cache);
    const det = { 51: NOTA(51, [L('X', 2)]) }, arqG = path.join(cache, 'galpao-guardados.json');
    let soltar = null, tri = { ok: true, triada: false, itens: [] };
    const rota = RE.criar({ prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'chefe' }), CACHE_DIR: cache, blingGet: bling(det), empresaId: 'good',
      agora: () => relogio, souAdmin: () => true, depoisDaEntrada: async () => null, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }), embaixoDe: () => true,
      triagemDaDevolucao: { triagemDe: async () => tri, triagensDe: () => new Promise((ok) => { soltar = () => ok({ ok: true, triagens: { 51: T(TR('Y', 2, 2)) } }); }) } });
    const pedir = async (metodo, caminho, corpo) => { const res = {}; await rota({ headers: { cookie: 'u' }, corpo }, res, new URL('http://x/p' + caminho), metodo); return res; };
    await pedir('GET', '/guardar-notas'); while (!soltar) await folga(); soltar(); await rota.rodada();
    let n = (await pedir('GET', '/guardar-notas')).o.notas[0];
    assert.deepStrictEqual(resumo(n.itens), ['Y:2:no lugar de 2xX']);
    /* de novo do começo, agora com o X entrando na posição (sem a nota gravar) enquanto a pergunta está no ar */
    const arqN = path.join(cache, 'galpao-entradas.json'), J = JSON.parse(fs.readFileSync(arqN, 'utf8')); delete J.notas[51].veio; fs.writeFileSync(arqN, JSON.stringify(J));
    soltar = null; relogio += 11 * 60 * 1000; await pedir('GET', '/guardar-notas'); while (!soltar) await folga();
    fs.mkdirSync(arqG + '.tmp');   /* (a nota não grava) */
    let r = await pedir('POST', '/guardar-posicao', { nota: '51', item: 0, sku: 'X', codigo: 'A-01-01-01', qtd: 1, envio: 'gua-00000020' });
    assert.ok(r.st === 500 && r.o.na_posicao === true, 'o X entrou na posição e a nota não gravou: ' + JSON.stringify(r.o));
    soltar(); await rota.rodada(); fs.rmdirSync(arqG + '.tmp');
    n = (await pedir('GET', '/guardar-notas')).o.notas[0];
    assert.deepStrictEqual([resumo(n.itens), n.itens[0].guardado, GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }).ondeEsta('X').total], [['X:2'], 1, 1], '⚠️ a nota conta o X que está na posição — não vira Y guardado'); }

  /* ═══ E — a tela ═══ */
  const marca = require('../good-checkout-offline/painel-marca.js');
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  /* o desenho do produto tem duas montagens (a do celular estreito troca as linhas): o trocado tem lugar nas duas — sem ele, a coluna do SKU
     vira uma tira (visto no print de 360 px) */
  const montagens = HTML.match(/grid-template-areas:"[^;}]*"g g g"/g) || [];
  assert.ok(montagens.length === 2 && montagens.every((m) => m.includes('"t t t"')) && /\.item \.trocado\{grid-area:t;/.test(HTML), 'o trocado tem o lugar dele no notebook e no celular');
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  const enviados = []; let listas = 0;
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const caixa = { document: { getElementById: el, addEventListener() {}, activeElement: null }, location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console,
    PesoMedida: { html: () => '', ler() {}, pendente: () => false },
    fetch: async (u, op) => {
      if (/\/guardar-posicao/.test(String(u))) { enviados.push(JSON.parse(op.body)); return { ok: false, status: 409, json: async () => ({ ok: false, outro_produto: true, erro: 'nesta nota voltou outro produto: Z, não G12-B-G9' }) }; }
      if (!/\/guardar-notas/.test(String(u))) throw new Error('Failed to fetch');
      listas++; return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(listaDoServidor)) }; } };
  vm.createContext(caixa); vm.runInContext(bloco, caixa); await folga();
  const h = el('notas').innerHTML;
  assert.ok(/🔄 Veio trocado: a nota diz <b>1× A<\/b> \+ <b>1× B<\/b>\. Guarde este aqui\./.test(h), 'a tela diz o que a nota tem no lugar: ' + h.slice(0, 1500));
  assert.ok(/SKU G12-B-G9/.test(h) && !/SKU B</.test(h) && /· 1 produto · 2 peças</.test(h), 'a linha que não veio não aparece nem conta (1 produto, 2 peças)');
  assert.ok(/<b>1 nota<\/b>.*<b>1 produto<\/b> · <b>1 peça<\/b>$/.test(el('faltam').innerHTML), 'o mostrador do topo: falta 1 peça: ' + el('faltam').innerHTML);
  const acha = (t) => JSON.parse(vm.runInContext('JSON.stringify((buscarGuardados(ultima.notas, ' + JSON.stringify(t) + ') || []).map((x) => x.n.numero + ":" + x.itens.map((i) => i.codigo).join()))', caixa));
  assert.deepStrictEqual([acha('GLOBO12-BRANCO'), acha('g12-b').sort(), acha('042')], [['041:G12-B-G9'], ['041:G12-B-G9', '042:G12-B-G9'], ['042:G12-B-G9']], 'a pesquisa acha pelo que a nota diz e pelo que voltou; a linha que não veio não aparece');
  el('busca').value = 'GLOBO12-BRANCO'; vm.runInContext('mostrarHist()', caixa);
  assert.ok(/no lugar de GLOBO12-BRANCO/.test(el('hist').innerHTML), 'o histórico diz no lugar de quê');
  /* (GW10) a nota que pede pra conferir: dito nela e na pesquisa, com o texto de fora escapado; sem `rever`, nada */
  { const rv = (x) => vm.runInContext('reverHtml(' + JSON.stringify(x) + ')', caixa);
    assert.ok(!/Confira esta nota/.test(h) && rv({}) === '' && rv({ fora: { quem: 'x' }, rever: { guardado: [], veio: [] } }) === '', 'sem divergência, nada');
    assert.strictEqual(rv({ rever: { guardado: [{ codigo: 'A<b>', qtd: 1 }], veio: [{ codigo: 'Y', qtd: 2 }, { codigo: 'B', qtd: 1 }] } }), '<div class="rever">⚠️ Confira esta nota: a triagem diz que chegou <b>2× Y + 1× B</b>, mas já foi guardado <b>1× A&lt;b&gt;</b>. Veja a peça na prateleira e avise o admin.</div>');
    const guardaL = JSON.stringify(listaDoServidor); listaDoServidor.notas.find((x) => x.id === '42').rever = { guardado: [{ codigo: 'G12-B-G9', qtd: 1 }], veio: [{ codigo: 'A', qtd: 1 }] };
    await vm.runInContext('carregar()', caixa); await folga(); vm.runInContext('mostrarHist()', caixa); el('busca').value = '042'; vm.runInContext('mostrarHist()', caixa);
    assert.ok(/Confira esta nota: a triagem diz que chegou <b>1× A<\/b>, mas já foi guardado <b>1× G12-B-G9<\/b>/.test(el('notas').innerHTML) && /Confira esta nota/.test(el('hist').innerHTML), 'na nota e na pesquisa');
    listaDoServidor = JSON.parse(guardaL); await vm.runInContext('carregar()', caixa); await folga(); }
  /* o quadro aberto: o pedido leva o produto que a tela mostra; se a linha já é outro, o quadro fecha, diz, e a lista vem de novo */
  vm.runInContext("abrirGuardar('42', 0); gu.pos = 'A-01-01-01'; gu.passo = 'qtd'; mostrarGuardar();", caixa);
  el('fGuQtd').value = '1'; const antes = listas;
  await vm.runInContext('guEnviar()', caixa); await folga();
  assert.deepStrictEqual([enviados.length, enviados[0].sku, enviados[0].nota, enviados[0].item], [1, 'G12-B-G9', '42', 0], 'o pedido diz qual produto a tela mostrava');
  assert.ok(vm.runInContext('gu === null', caixa) && el('guardar').hidden === true && /voltou outro produto: Z/.test(el('msgAcao').textContent) && listas > antes, 'a linha virou outro produto: o quadro fecha, a tela diz e busca a lista: ' + el('msgAcao').textContent);
  _fim = true;
  console.log('ok — o A guardar mostra e guarda o que voltou de fato; a nota de devolução continua com o produto da venda');
})().catch((e) => { console.error(e); process.exit(1); });
