'use strict';
/* scripts/teste-galpao-venda-cancelada.js — A VENDA NO WMS DO COMEÇO AO FIM (01/01/2027). O dono: "se vai ser abatido certinho, como fazer se de repente a venda for
   cancelada antes ou depois de um checkout, como volta pro estoque. Como fazer se a venda já tiver saído pra entregar via FLEX mas for devolvida, quando e como guardar …
   todas dezenas de situações, fazer todo sistema funcionar, sem quebrar, sem contar dobrado".
   As peças de produção (a contagem, as listas de separação, as notas a guardar e a rota), com o Bling e o Devoluções falsos. Em cada situação: a peça que está na
   prateleira + a que foi embora + a que espera pra guardar = a que havia no começo. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
let _fim = false;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-venda-'));
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');
const G = require('../lib/galpao-enderecos'), GE = require('../lib/galpao-estoque'), GS = require('../lib/galpao-separacao'), VC = require('../lib/galpao-venda-cancelada'), RE = require('../lib/checkout/rotas-galpao-entradas');
const ok = (r, m) => { assert.ok(r && r.ok, (m || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
console.warn = () => {};

let mundos = 0, voltou = 0;
function mundo(estoqueInicial, op) {
  const o = op || {}, cache = path.join(dir, 'm' + (++mundos)); fs.mkdirSync(cache);
  let t = Date.parse(o.inicio || '2027-01-02T12:00:00Z'), n = 0;
  const agora = () => (t += 1000), passa = (min) => { t += min * 60000; }, envio = () => 'env-' + String(++n).padStart(8, '0');
  const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }), sep = GS.criar({ arquivo: path.join(cache, 'galpao-separacao.json'), estoque: est, ehDefeito: (c) => c === 'K-09-01-01' });
  for (const [pos, sku, q] of estoqueInicial) ok(est.definir({ endereco: pos, sku, qtd: q, quem: 'ana', agora: agora(), master: false, produto: { nome: 'Nome ' + sku, ean: '789' } }));
  const b = { cancelados: new Set(), apagados: new Set(), nfs: {}, idas: [], cai: false, semFiltro: [], mudos: new Set() }, dev = { origens: {}, cai: false }, fila = new Set(), confArq = path.join(cache, 'conferidos.json'), conf = {};
  const grava = (arq, j) => fs.writeFileSync(path.join(cache, arq), JSON.stringify(j));
  const blingGet = async (c) => { b.idas.push(c); if (b.antes) b.antes(c);
    if (b.cai) return { ok: false, status: 0, data: null };
    if (c.startsWith('/pedidos/vendas?')) return { ok: true, status: 200, data: { data: [...b.cancelados].map((id) => ({ id: Number(id), numero: Number(id), numeroLoja: (b.lojaDe && b.lojaDe[id]) || 'L' + id, situacao: { id: 12 } })).concat(b.semFiltro.map((id) => ({ id, situacao: { id: 9 } }))) } };
    const pv = /^\/pedidos\/vendas\/(\d+)$/.exec(c); if (pv && b.mudos.has(pv[1])) return { ok: false, status: 500, data: null }; if (pv) return b.apagados.has(pv[1]) ? { ok: false, status: 404, data: null } : { ok: true, status: 200, data: { data: { id: Number(pv[1]), situacao: { id: b.cancelados.has(pv[1]) ? 12 : 9 } } } };
    if (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c)) return { ok: true, status: 200, data: { data: Object.values(b.nfs) } };
    const nf = /^\/nfe\/(\d+)$/.exec(c); if (nf) return { ok: true, status: 200, data: { data: b.nfs[nf[1]] } };
    return { ok: true, status: 200, data: { data: [] } }; };
  const rota = RE.criar({ prefixo: '/x', json: (res, st, c) => { res.st = st; res.o = c; }, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=(\w+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
    CACHE_DIR: cache, blingGet, empresaId: 'x', agora, souAdmin: (q) => q === 'chefe', marca: { NOME: 'X' }, avisarAdmin: async (a) => { b.aviso = a; return { ok: true }; }, depoisDaEntrada: async () => null, conferirPeso: async () => ({ passa: true }),
    ehDefeito: (c) => c === 'K-09-01-01', erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), embaixoDe: () => true, garantirSitCancel: async () => ({ ids: o.semSituacao ? [] : [12] }), CONFERIDOS_FILE: confArq,
    filaDoCheckout: () => (o.semFila ? null : [...fila]), triagemDaDevolucao: { triagemDe: async () => ({ ok: true, triada: true, itens: dev.itens || [] }), triagensDe: async (q) => ({ ok: true, triagens: Object.fromEntries(q.notas.map((i) => [i, { triada: true, itens: dev.itens || [] }])) }) },
    origemDaDevolucao: { origemDe: async (q) => { if (dev.antes) dev.antes(); dev.perguntas = (dev.perguntas || 0) + 1; (dev.quais = dev.quais || new Set()).add(q.nota); return dev.cai ? { ok: false } : { ok: true, origens: [].concat(dev.origens[q.nota] || []) }; } } });
  const pedir = async (metodo, c, corpo, quem) => { const res = {}; await rota({ headers: { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x/x' + c), metodo); return res; };
  const m = { rota, est, sep, b, dev, conf, fila, cache, grava, agora, passa, envio, pedir,
    /* a venda chega na fila e é separada inteira */
    lista: (peds, x) => { for (const p of peds) fila.add(String(p.id)); return ok(sep.criarLista(Object.assign({ pedidos: peds.map((p) => ({ id: String(p.id), numero: String(p.id), marketplace: 'shopee', itens: p.itens })), quem: 'lucas', agora: agora() }, x))).lista; },
    separa: (l, so) => { for (const ln of sep.ver({ id: l.id }).lista.linhas) for (const p of ln.pegar) { const q = Math.min(so == null ? 1e9 : so, p.qtd - p.pegou - (p.falta || 0)); if (q > 0) ok(sep.bipar({ id: l.id, endereco: p.endereco, sku: ln.sku, qtd: q, envio: envio(), quem: 'lucas', agora: agora() })); } },
    finaliza: (id) => { conf[id] = { conferido_em: new Date(t).toISOString(), numero_loja: 'L' + id, nf_numero: '77' + id }; fila.delete(String(id)); fs.writeFileSync(confArq, JSON.stringify(conf)); },
    cancela: (id) => { b.cancelados.add(String(id)); fila.delete(String(id)); },
    rodada: async (min) => { passa(min == null ? 11 : min); await pedir('GET', '/guardar-notas'); await rota.rodada(); return (await pedir('GET', '/guardar-notas')).o; },
    nota: (r, id) => r.notas.find((x) => x.id === id), venda: (r, pid) => r.notas.find((x) => x.id === VC.idNaLista(pid)),
    guarda: (id, item, q, pos, x, quem) => pedir('POST', '/guardar-posicao', Object.assign({ nota: id, item, codigo: pos, qtd: q, envio: envio() }, x), quem),
    tem: (sku) => est.ondeEsta(sku).total, onde: (sku) => est.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' '),
    nf: (id, itens) => { b.nfs[id] = { id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: new Date(t).toISOString().slice(0, 19).replace('T', ' '), itens: itens.map(([codigo, quantidade]) => ({ codigo, descricao: codigo, quantidade, unidade: 'PC', gtin: '789', cfop: '1202' })) }; } };
  return m;
}
const P = (id, ...itens) => ({ id, itens: itens.map(([sku, qtd]) => ({ sku, qtd, descricao: 'Nome ' + sku, ean: '789' })) });
const itens = (n) => n && n.itens.map((i) => i.codigo + ':' + i.quantidade + '/' + i.guardado);

(async () => {
  for (const [rua, de, nivelAte, aptos] of [['A', 1, 2, 2], ['K', 9, 1, 1]]) G.registrar(G.gerarFaixa({ tipo: 'palete', rua, predioDe: de, nivelDe: 1, nivelAte, aptos }).enderecos, 'x');
  { /* 1. a venda normal: sai uma vez só, e nada aparece pra guardar */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); assert.strictEqual(m.tem('X'), 8); m.finaliza(1);
    const r = await m.rodada(); assert.deepStrictEqual([m.tem('X'), r.notas.length], [8, 0], 'finalizar não baixa de novo'); }
  { /* 2. cancelada antes de separar: nada saiu, nada volta */
    const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 2])]); m.cancela(1); ok(m.sep.cancelar({ id: l.id, quem: 'lucas', agora: m.agora() }));
    const r = await m.rodada(); assert.deepStrictEqual([m.tem('X'), r.notas.length], [10, 0]); }
  { /* 3. cancelada depois de separada, antes do checkout: volta uma vez, pela mesma tela, e a repetição não soma */
    const m = mundo([['A-01-01-01', 'X', 10], ['A-01-01-02', 'Y', 5]]); m.separa(m.lista([P(1, ['X', 2], ['Y', 1]), P(2, ['X', 3])]));
    assert.deepStrictEqual([m.tem('X'), m.tem('Y')], [5, 4]); m.cancela(1); m.finaliza(2);
    let r = await m.rodada(); const v = m.venda(r, 1);
    assert.deepStrictEqual([r.notas.length, itens(v), v.tipo, v.numero, v.venda], [1, ['X:2/0', 'Y:1/0'], 'cancelada', '1', { pedido: '1', como: 'sem_conferir', nao_saiu: false, apagada: false, marketplace: 'shopee' }], 'só as peças da cancelada');
    assert.deepStrictEqual(v.itens[0].de, [{ endereco: 'A-01-01-01' }]);
    const e1 = m.envio(); let g = await m.guarda(v.id, 0, 2, 'A-01-01-01', { envio: e1 }); assert.strictEqual(g.st, 200, JSON.stringify(g.o)); assert.strictEqual(m.tem('X'), 7);
    g = await m.guarda(v.id, 0, 2, 'A-01-01-01', { envio: e1 }); assert.deepStrictEqual([g.st, g.o.repetido, m.tem('X')], [200, true, 7], 'a resposta perdida, mandada de novo');
    g = await m.guarda(v.id, 0, 1, 'A-01-01-01'); assert.deepStrictEqual([g.st, m.tem('X')], [409, 7], 'não entra mais do que saiu');
    await m.guarda(v.id, 1, 1, 'A-01-02-01'); r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).completa, m.onde('Y')], [true, 'A-01-01-02:4 A-01-02-01:1']);
    assert.strictEqual(m.est.historico({ limite: 1 }).linhas[0].nota, 'venda cancelada 1');
    for (let i = 0; i < 3; i++) r = await m.rodada(); assert.deepStrictEqual([r.notas.length, m.tem('X')], [1, 7], 'não aparece de novo'); }
  { /* 4. a lista encerrada no meio: volta só o que foi pego, e o que sobra serve primeiro a quem ainda vai sair */
    const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 3]), P(2, ['X', 2])]); m.separa(l, 4); m.cancela(1);
    let r = await m.rodada(); assert.strictEqual(r.notas.length, 0, 'com a lista aberta, espera'); assert.strictEqual(m.b.idas.filter((c) => /pedidos/.test(c)).length, 0, 'e não gasta ida ao Bling');
    ok(m.sep.encerrar({ id: l.id, quem: 'lucas', agora: m.agora() })); r = await m.rodada();
    assert.deepStrictEqual([m.tem('X'), itens(m.venda(r, 1))], [6, ['X:2/0']], 'pegou 4; o 2 precisa de 2; sobram 2 da cancelada'); }
  { /* 5. duas canceladas no mesmo grupo, uma depois da outra: nenhuma peça é das duas */
    const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 2]), P(2, ['X', 2]), P(3, ['X', 2])]); m.separa(l, 5); ok(m.sep.encerrar({ id: l.id, quem: 'lucas', agora: m.agora() }));
    m.cancela(1); let r = await m.rodada(); assert.deepStrictEqual(itens(m.venda(r, 1)), ['X:1/0']); m.cancela(2); r = await m.rodada(); assert.deepStrictEqual([itens(m.venda(r, 1)), itens(m.venda(r, 2))], [['X:1/0'], ['X:2/0']]);
    m.cancela(3); r = await m.rodada(); assert.strictEqual(r.notas.reduce((s, n) => s + n.itens[0].quantidade, 0), 5, 'as 5 que saíram, nem uma a mais'); }
  { const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 2]), P(2, ['X', 2]), P(3, ['X', 2])]); m.separa(l, 5); ok(m.sep.encerrar({ id: l.id, quem: 'lucas', agora: m.agora() })); m.cancela(1); m.cancela(2);
    const r = await m.rodada(); assert.strictEqual(r.notas.reduce((s, n) => s + n.itens[0].quantidade, 0), 3, 'as duas juntas: das 5, 2 são do 3; sobram 3, não 4'); }
  { /* o Bling que devolve venda boa na lista dos cancelados (o filtro ignorado): não entra */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.b.semFiltro = [1]; assert.strictEqual((await m.rodada()).notas.length, 0); }
  { /* 6. o pedido apagado no Bling; o que só mudou de situação não volta */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 1]), P(2, ['X', 1])])); m.fila.clear(); m.b.apagados.add('1');
    let r = await m.rodada(); assert.deepStrictEqual([r.notas.map((n) => n.venda.pedido), r.notas[0].venda.apagada], [['1'], true]);
    const antes = m.b.idas.filter((c) => c === '/pedidos/vendas/2').length; await m.rodada(); assert.deepStrictEqual([antes, m.b.idas.filter((c) => c === '/pedidos/vendas/2').length], [1, 1], 'não pergunta do mesmo a cada rodada');
    m.cancela(2); r = await m.rodada(); assert.strictEqual(r.notas.length, 2, 'cancelada depois: aparece na hora, pela lista dos cancelados'); }
  { /* 7. conferida e cancelada (o Flex que volta): fica à parte; a nota de devolução toma o lugar dela, e a peça entra uma vez */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1);
    let r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).venda.como, m.venda(r, 1).fora], ['conferida', null]);
    m.nf(501, [['X', 2]]); m.dev.itens = [{ sku: 'X', boas: 2, defeito: 0, indefinido: 0, sem_chegada: 0 }]; m.dev.origens[501] = { pedido: 'L1', pedido_bling: null, nf_venda: null };
    r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).fora.auto, m.venda(r, 1).fora.numero, m.nota(r, '501').fora], ['501', '0501', null], 'vale a NF de devolução');
    let g = await m.guarda(VC.idNaLista(1), 0, 2, 'A-01-01-01'); assert.ok(g.st === 409 && /contaria duas vezes/.test(g.o.erro), JSON.stringify(g.o)); g = await m.guarda('501', 0, 2, 'A-01-01-01'); assert.deepStrictEqual([g.st, m.tem('X')], [200, 10], JSON.stringify(g.o));
    r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).fora.auto, m.nota(r, '501').completa], ['501', true]); }
  for (const casa of ['pedido da loja', 'pedido do Bling', 'NF de venda', 'a tela dos cancelados', 'a vigia']) { /* 8. o Flex guardado antes de a nota sair: a nota que chega depois não conta de novo — por todo caminho que casa as duas */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1);
    let r = await m.rodada(); let g = await m.guarda(VC.idNaLista(1), 0, 2, 'A-01-01-01'); assert.strictEqual(g.st, 200); m.nf(501, [['X', 2]]);
    if (casa === 'pedido da loja') m.dev.origens[501] = { pedido: 'L1' }; else if (casa === 'pedido do Bling') m.dev.origens[501] = { pedido_bling: '1' }; else if (casa === 'NF de venda') m.dev.origens[501] = { nf_venda: '00771' };
    else if (casa === 'a vigia') m.grava('cancelados-bling-nf.json', { pedidos: { 1: { estado: 'devolvida', devolucao_id: '501' } } }); else m.grava('cancelados-tratados.json', { 1: { como: 'devolvida', devolucao_id: '501' } });
    r = await m.rodada(); assert.strictEqual(m.nota(r, '501').fora && m.nota(r, '501').fora.auto, VC.idNaLista(1), casa);
    g = await m.guarda('501', 0, 2, 'A-01-01-01', {}, 'chefe'); assert.deepStrictEqual([g.st, m.tem('X')], [409, 10], casa + ': nem o admin sem querer');
    g = await m.pedir('POST', '/guardar-fora', { nota: '501', voltar: true }); assert.strictEqual(g.st, 403, 'o estoquista não traz de volta');
    g = await m.pedir('POST', '/guardar-fora', { nota: '501', voltar: true }, 'chefe'); r = await m.rodada(); assert.deepStrictEqual([g.st, m.nota(r, '501').fora], [200, null], 'o admin, sim'); }
  { /* 9. não saiu do galpão: a venda vale mais que a nota (que não passou pela triagem) */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); m.nf(501, [['X', 2]]); m.grava('cancelados-tratados.json', { 1: { como: 'devolvida', devolucao_id: '501' } });
    let r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).fora, m.nota(r, '501').fora.auto], [null, VC.idNaLista(1)]);
    const n = mundo([['A-01-01-01', 'X', 10]]); n.separa(n.lista([P(1, ['X', 2])])); n.finaliza(1); n.cancela(1); n.grava('cancelados-bling-nf.json', { pedidos: { 1: { conferido_nao_saiu: true, devolucao_id: '501' } } }); n.nf(501, [['X', 2]]);
    r = await n.rodada(); assert.deepStrictEqual([n.venda(r, 1).venda.nao_saiu, n.venda(r, 1).fora, n.nota(r, '501').fora.auto], [true, null, VC.idNaLista(1)], 'o Expedição disse que o pacote ficou'); }
  { /* 10. a nota de devolução de OUTRA venda segue o caminho dela */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); m.nf(501, [['X', 1]]); m.dev.origens[501] = { pedido: 'L9', pedido_bling: '9', nf_venda: '9' };
    let r = await m.rodada(); assert.deepStrictEqual([m.venda(r, 1).fora, m.nota(r, '501').fora, m.dev.perguntas], [null, null, 1]); await m.rodada(); assert.strictEqual(m.dev.perguntas, 1, 'não pergunta da mesma a cada rodada'); }
  { /* 11. a peça que voltou com defeito vai pra área de defeito (e só dizendo) */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); await m.rodada(); const v = VC.idNaLista(1);
    let g = await m.guarda(v, 0, 1, 'K-09-01-01'); assert.strictEqual(g.st, 409); g = await m.guarda(v, 0, 1, 'K-09-01-01', { defeito: true }); assert.strictEqual(g.st, 200, JSON.stringify(g.o)); g = await m.guarda(v, 0, 1, 'A-01-01-01', { defeito: true }); assert.strictEqual(g.st, 409, 'com defeito não entra em posição de venda');
    g = await m.guarda(v, 0, 1, 'A-01-01-01'); assert.deepStrictEqual([g.st, m.onde('X')], [200, 'A-01-01-01:9 K-09-01-01:1']); }
  { /* 12. a posição contada de novo depois: a tela avisa que a peça pode já ter voltado */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); ok(m.est.definir({ endereco: 'A-01-01-01', sku: 'X', qtd: 10, quem: 'ana', agora: m.agora(), master: false }));
    const r = await m.rodada(); assert.ok(m.venda(r, 1).itens[0].de[0].recontada); }
  { /* 13. com o 🛒 carrinho, a peça é de quem está na caixa */
    const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 1]), P(2, ['X', 1])], { carrinho: { numero: 1, caixas: 4 } });
    for (const cx of ['CAR-1-01', 'CAR-1-02']) { const ln = m.sep.ver({ id: l.id }).lista.linhas[0]; ok(m.sep.bipar({ id: l.id, endereco: 'A-01-01-01', sku: 'X', qtd: 1, envio: m.envio(), quem: 'lucas', agora: m.agora() })); ok(m.sep.colocar({ id: l.id, sku: 'X', caixa: cx, envio: m.envio(), quem: 'lucas', agora: m.agora() }), cx + JSON.stringify(ln).slice(0, 80)); }
    m.cancela(2); const r = await m.rodada(); assert.deepStrictEqual([r.notas.length, itens(m.venda(r, 2))], [1, ['X:1/0']]); }
  { const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([P(1, ['X', 1]), P(2, ['X', 2])], { carrinho: { numero: 1, caixas: 4 } }); ok(m.sep.bipar({ id: l.id, endereco: 'A-01-01-01', sku: 'X', qtd: 1, envio: m.envio(), quem: 'lucas', agora: m.agora() }));
    ok(m.sep.colocar({ id: l.id, sku: 'X', caixa: 'CAR-1-01', envio: m.envio(), quem: 'lucas', agora: m.agora() })); ok(m.sep.encerrar({ id: l.id, quem: 'lucas', agora: m.agora() })); m.cancela(2); assert.strictEqual((await m.rodada()).notas.length, 0, 'a única peça pega está na caixa do 1'); }
  /* 14. "não sei" não vira cancelada nem apaga */
  for (const op of [{ semFila: true }, { semSituacao: true }, { bling: true }, { conf: true }]) {
    const m = mundo([['A-01-01-01', 'X', 10]], op); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); if (op.bling) m.b.cai = true; if (op.conf) fs.writeFileSync(path.join(m.cache, 'conferidos.json'), '{pela metade');
    let r = await m.rodada(); assert.strictEqual(r.notas.length, 0, JSON.stringify(op)); if (!op.bling) assert.ok(r.vendas_erro, 'e a tela diz: ' + JSON.stringify(op));
    if (op.bling) { m.b.cai = false; r = await m.rodada(); assert.strictEqual(r.notas.length, 1, 'o Bling voltou: aparece'); } }
  { const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); m.nf(600, [['Z', 1]]); m.dev.itens = [{ sku: 'Z', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }]; await m.rodada(); m.grava(VC.ARQ, 'x'); fs.writeFileSync(path.join(m.cache, VC.ARQ), '{x');
    const r = await m.rodada(); assert.ok(/ilegíve|não consegui ler/.test(r.vendas_erro) && r.notas.length === 1, 'o arquivo estragado é dito, e as notas seguem'); assert.strictEqual((await m.guarda('600', 0, 1, 'A-01-02-01')).st, 200); assert.strictEqual(fs.readFileSync(path.join(m.cache, VC.ARQ), 'utf8'), '{x', 'e não é regravado'); }
  { /* 15. a de antes do inventário de 31/12 não entra; a que voltou a valer sai da lista; remover é do admin */
    const a = mundo([['A-01-01-01', 'X', 10]], { inicio: '2026-12-30T12:00:00Z' }); a.separa(a.lista([P(1, ['X', 2])])); a.cancela(1); a.passa(3 * 1440); assert.strictEqual((await a.rodada()).notas.length, 0);
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); let r = await m.rodada(); assert.strictEqual(r.notas.length, 1); let g = await m.pedir('POST', '/guardar-fora', { nota: VC.idNaLista(1) }); assert.strictEqual(g.st, 403);
    g = await m.pedir('POST', '/guardar-pedir-remocao', { nota: VC.idNaLista(1) }); assert.ok(/venda cancelada 1 do A guardar/.test(m.b.aviso.assunto)); m.b.cancelados.clear(); m.fila.add('1'); r = await m.rodada(); assert.strictEqual(r.notas.length, 0, 'está na fila de novo: as peças são dela'); }
  /* 16. ao acaso: centenas de vendas separadas, finalizadas, canceladas, devolvidas — a soma fecha em cada passo */
  { let s = 7; const sorte = (k) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * k); };
    for (let rep = 0; rep < 24; rep++) {
      const m = mundo([['A-01-01-01', 'X', 400], ['A-01-01-02', 'Y', 400]]), ini = { X: 400, Y: 400 }, vivas = [], todas = [], foram = { X: 0, Y: 0 }, naoPegas = {}; let id = 0, nf = 700; m.dev.itens = [];
      for (let passo = 0; passo < 8; passo++) {
        const peds = []; for (let i = 0; i <= sorte(4); i++) { const it = [['X', 1 + sorte(3)]]; if (sorte(2)) it.push(['Y', 1 + sorte(2)]); peds.push(P(++id, ...it)); }
        m.separa(m.lista(peds)); vivas.push(...peds); todas.push(...peds);
        for (const p of vivas.splice(0)) { const z = sorte(5);
          if (z === 0) m.cancela(p.id); else if (z === 1) { m.finaliza(p.id); m.cancela(p.id); p.voltou = true; } else if (z === 2) vivas.push(p); else { m.finaliza(p.id); for (const i of p.itens) foram[i.sku] += i.qtd; } }
        let r = await m.rodada();
        /* metade das que têm NF de devolução ganha ela antes de guardarem */
        for (const n of r.notas.filter((x) => x.venda && !x.venda.anulada && x.venda.como === 'conferida' && !x.fora && !x.completa)) if (sorte(2)) { /* (com outra NF viva, a nova traz só o que falta; sem, traz tudo — a emitida de novo) */
          const outraNf = Object.keys(m.b.nfs).some((x) => m.dev.origens[x].pedido === 'L' + n.venda.pedido); nf++; m.nf(nf, outraNf ? n.itens.filter((i) => !i.nao_veio).map((i) => [i.codigo, i.quantidade - i.guardado]).filter((i) => i[1]) : n.itens.map((i) => [i.codigo, i.quantidade + (i.nao_veio ? 0 : i.ja_voltou || 0)])); m.dev.origens[nf] = { pedido: 'L' + n.venda.pedido };
          /* às vezes em duas NFs, uma por peça e o resto; e às vezes a NF é só de parte das peças */
          if (m.b.nfs[nf].itens[0].quantidade > 1 && !sorte(3)) { nf++; m.nf(nf, [[n.itens[0].codigo, 1]]); m.dev.origens[nf] = { pedido: 'L' + n.venda.pedido }; m.b.nfs[nf - 1].itens[0].quantidade--; } else if (m.b.nfs[nf].itens[0].quantidade > 1 && !sorte(3)) m.b.nfs[nf].itens[0].quantidade--; }
        m.dev.itens = [{ sku: 'X', boas: 99, defeito: 0, indefinido: 0, sem_chegada: 0 }, { sku: 'Y', boas: 99, defeito: 0, indefinido: 0, sem_chegada: 0 }]; r = await m.rodada();
        for (const n of r.notas) for (let i = 0; i < n.itens.length; i++) if (!n.fora && sorte(3)) { const f = n.itens[i].nao_veio ? 0 : n.itens[i].quantidade - n.itens[i].guardado; if (f) { const g = await m.guarda(n.id, i, 1 + sorte(f), 'A-01-0' + (1 + sorte(2)) + '-01'); assert.strictEqual(g.st, 200, JSON.stringify(g.o)); } }
        /* algumas voltam a valer (separadas de novo quando alguém já tinha guardado peça delas) e algumas notas somem do Bling */
        if (rep % 2) { for (const nid of Object.keys(m.b.nfs)) if (!sorte(6)) delete m.b.nfs[nid]; r = await m.rodada();
          for (const p of todas.filter((x) => m.b.cancelados.has(String(x.id)))) { if (sorte(5)) continue;
            m.b.cancelados.delete(String(p.id)); delete m.conf[p.id]; fs.writeFileSync(path.join(m.cache, 'conferidos.json'), JSON.stringify(m.conf)); for (const n of Object.keys(m.dev.origens)) if (m.dev.origens[n].pedido === 'L' + p.id) m.dev.origens[n] = { pedido: 'antiga' + n }; m.fila.add(String(p.id)); ok(m.rota.reativar()); voltou++;
            if (GS.separacaoDoPedido(path.join(m.cache, 'galpao-separacao.json'), String(p.id), Object.keys(m.conf), p.itens).sem_lista) { const l = m.lista([p]); m.separa(l); } vivas.push(p); } }
        r = (await m.pedir('GET', '/guardar-notas')).o;
        for (const k of ['X', 'Y']) { const espera = r.notas.filter((n) => !n.fora).reduce((t, n) => t + n.itens.filter((i) => i.codigo === k && !i.nao_veio).reduce((u, i) => u + i.quantidade - i.guardado, 0), 0), naFila = vivas.reduce((t, p) => t + p.itens.filter((i) => i.sku === k).reduce((u, i) => u + i.qtd, 0), 0);
          assert.strictEqual(m.tem(k) + foram[k] + espera + naFila, ini[k], 'rep ' + rep + ' passo ' + passo + ' ' + k + ': prateleira ' + m.tem(k) + ' + foi embora ' + foram[k] + ' + a guardar ' + espera + ' + na bancada ' + naFila); }
      }
    } }
  /* 18. (Codex #2817) a nota de MAIS DE UMA venda: as peças contam uma vez, seja qual for a ordem */
  const daqui = (r) => r.notas.filter((n) => !n.fora).map((n) => (n.venda ? 'v' + n.venda.pedido : n.id) + '=' + n.itens.filter((i) => !i.nao_veio).map((i) => i.codigo + ':' + i.quantidade).join(',')).sort();
  const boas = [{ sku: 'X', boas: 9, defeito: 0, indefinido: 0, sem_chegada: 0 }, { sku: 'Y', boas: 9, defeito: 0, indefinido: 0, sem_chegada: 0 }];
  const duas = async (origens) => { const m = mundo([['A-01-01-01', 'X', 10], ['A-01-01-02', 'Y', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1], ['Y', 1]), P(2, ['X', 1])])); m.finaliza(1); m.finaliza(2); m.dev.origens[501] = origens; return m; };
  { const m = await duas([{ pedido: 'L1' }, { pedido_bling: '2' }]); m.cancela(1); m.nf(501, [['X', 2], ['Y', 1]]); let r = await m.rodada(); assert.deepStrictEqual(daqui(r), ['501=X:2,Y:1']); m.cancela(2); r = await m.rodada(); assert.deepStrictEqual(daqui(r), ['501=X:2,Y:1'], 'a cancelada depois de a nota chegar também casa');
    assert.deepStrictEqual([m.venda(r, 1).fora.auto, m.venda(r, 2).fora.auto], ['501', '501']); assert.strictEqual((await m.guarda(VC.idNaLista(2), 0, 1, 'A-01-01-01')).st, 409); for (const [i, q] of [[0, 2], [1, 1]]) assert.strictEqual((await m.guarda('501', i, q, 'A-01-01-01')).st, 200);
    r = await m.rodada(); assert.deepStrictEqual([m.tem('X'), m.tem('Y'), m.nota(r, '501').completa], [10, 10, true]); }
  { const m = await duas([{ pedido: 'L1' }, { pedido: 'L2' }]); m.cancela(1); m.cancela(2); await m.rodada(); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, 200); m.nf(501, [['X', 2], ['Y', 1]]); const r = await m.rodada();
    assert.deepStrictEqual(daqui(r), ['501=X:1,Y:1'], 'uma peça já entrou pela venda: a nota fica com o resto, e as vendas saem'); for (const i of [0, 1]) assert.strictEqual((await m.guarda('501', i, 1, 'A-01-01-02')).st, 200); assert.deepStrictEqual([m.tem('X'), m.tem('Y'), daqui(await m.rodada())], [10, 10, ['501=X:1,Y:1']]); }
  { const m = await duas([{ pedido: 'L1' }, { pedido: 'L2' }, { pedido: 'L99' }]); m.cancela(1); m.cancela(2); await m.rodada(); for (const i of [0, 1]) assert.strictEqual((await m.guarda(VC.idNaLista(1), i, 1, 'A-01-01-01')).st, 200); m.nf(501, [['X', 4], ['Y', 1]]); let r = await m.rodada();
    assert.deepStrictEqual([daqui(r), m.nota(r, '501').itens.map((i) => i.ja_voltou)], [['501=X:3'], [1, 1]], 'a nota também é de uma venda que não está aqui: fica com o resto, mesmo com a outra toda guardada'); assert.strictEqual((await m.guarda('501', 0, 4, 'A-01-01-01')).st, 409); assert.ok(/já voltou por uma venda cancelada/.test((await m.guarda('501', 1, 1, 'A-01-01-01')).o.erro));
    assert.strictEqual((await m.guarda('501', 0, 3, 'A-01-01-01')).st, 200); r = await m.rodada(); assert.deepStrictEqual([m.nota(r, '501').completa, daqui(r)], [true, ['501=X:3']]); }
  { const m = await duas([{ pedido: 'L1' }]); m.cancela(1); await m.rodada(); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, 200); m.nf(501, [['KIT', 1]]); m.dev.itens = [{ sku: 'KIT', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }]; assert.deepStrictEqual(daqui(await m.rodada()), ['v1=X:1,Y:1'], 'a nota diz outro código (o kit): não dá pra descontar, a venda fica'); }
  { /* (Codex #2817) a peça boa que já voltou pela venda gasta a triagem da nota: a que sobra é a de defeito */
    const m = await duas([{ pedido: 'L2' }, { pedido: 'L99' }]); m.cancela(2); await m.rodada(); assert.strictEqual((await m.guarda(VC.idNaLista(2), 0, 1, 'A-01-01-01')).st, 200); m.nf(501, [['X', 2]]); m.dev.itens = [{ sku: 'X', boas: 1, defeito: 1, indefinido: 0, sem_chegada: 0 }]; const r = await m.rodada();
    assert.deepStrictEqual([daqui(r), m.nota(r, '501').itens[0].tri], [['501=X:1'], { boa: 0, defeito: 1, sobra: 0 }]); assert.strictEqual((await m.guarda('501', 0, 1, 'A-01-01-01')).st, 409); assert.strictEqual((await m.guarda('501', 0, 1, 'K-09-01-01', { defeito: true })).st, 200); }
  { const m = await duas(null); m.cancela(1); m.cancela(2); m.nf(501, [['X', 2], ['Y', 1]]); m.grava('cancelados-tratados.json', { 1: { devolucao_id: '501' }, 2: { devolucao_id: '501' } }); assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:2,Y:1'], 'as duas marcadas com a mesma nota na tela dos cancelados'); }
  { /* a vez de perguntar é de todas: as que já têm resposta não passam na frente da que ninguém perguntou */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1])])); m.finaliza(1); m.cancela(1); for (let i = 0; i < 25; i++) m.nf(600 + i, [['X', 1]]); m.dev.origens[600] = { pedido: 'L1' }; m.dev.origens[624] = { pedido: 'L9' };
    await m.rodada(); await m.rodada(400); assert.strictEqual(m.dev.quais.size, 20, 'primeiro as que ninguém perguntou'); await m.rodada(); assert.deepStrictEqual([m.dev.quais.size, m.dev.perguntas], [25, 30]); await m.rodada(); assert.strictEqual(m.dev.perguntas, 35); await m.rodada(400); await m.rodada(); await m.rodada(); assert.strictEqual(m.dev.perguntas, 60, 'e as antigas são perguntadas de novo: a triagem pode ter dito outra venda'); }
  { /* 19. (Codex #2817) os apagados sem peça separada, e os que o Bling não responde, não tiram a vez do que tem peça */
    for (const mudo of [false, true]) { const m = mundo([['A-01-01-01', 'X', 10]]), l = m.lista([1, 2, 3, 4, 5, 6, 7].map((i) => P(i, [i === 7 ? 'X' : 'SEM' + i, 1]))); m.separa(l); ok(m.sep.encerrar({ id: l.id, quem: 'lucas', agora: m.agora() })); m.fila.clear(); for (let i = 1; i <= 7; i++) if (i === 7 || !mudo) m.b.apagados.add(String(i)); else m.b.mudos.add(String(i));
      await m.rodada(); const r = await m.rodada(); assert.deepStrictEqual(r.notas.map((n) => n.venda.pedido), ['7'], 'mudo: ' + mudo); } }
  { /* 20. (Codex #2817) o código do produto mudou no Bling, e o velho virou o de outro produto: a peça volta pro produto certo */
    const m = mundo([]), def = (sku, id, q, pos) => ok(m.est.definir({ endereco: pos, sku, qtd: q, quem: 'ana', agora: m.agora(), master: false, produto: { id, nome: sku, ean: '789' } })); def('VELHO', '11', 10, 'A-01-01-01'); m.separa(m.lista([P(1, ['VELHO', 2])])); m.cancela(1); let r = await m.rodada(); assert.deepStrictEqual(itens(m.venda(r, 1)), ['VELHO:2/0']);
    ok(m.est.trocarSku({ id: '11', de: 'VELHO', para: 'NOVO', agora: m.agora() })); ok(m.est.soltarCodigos([{ id: '22', codigo: 'VELHO' }])); def('VELHO', '22', 5, 'A-01-01-02'); r = await m.rodada(); assert.deepStrictEqual(itens(m.venda(r, 1)), ['NOVO:2/0']);
    assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 2, 'A-01-01-01')).st, 200); assert.deepStrictEqual([m.tem('NOVO'), m.tem('VELHO')], [10, 5]);
    const n = mundo([]); ok(n.est.definir({ endereco: 'A-01-01-01', sku: 'VELHO', qtd: 10, quem: 'ana', agora: n.agora(), master: false, produto: { id: '11', nome: 'V', ean: '789' } })); let l = n.lista([P(1, ['VELHO', 2])]); n.separa(l); ok(n.est.trocarSku({ id: '11', de: 'VELHO', para: 'NOVO', agora: n.agora() })); n.cancela(1); await n.rodada(); l = n.lista([P(2, ['NOVO', 1])]); n.separa(l); n.cancela(2); r = await n.rodada(); assert.deepStrictEqual([itens(n.venda(r, 1)), itens(n.venda(r, 2))], [['NOVO:2/0'], ['NOVO:1/0']], 'a lista de antes e a de depois da troca');
    fs.writeFileSync(path.join(m.cache, VC.ARQ), '{x'); ok(m.est.trocarSku({ id: '22', de: 'VELHO', para: 'OUTRO', agora: m.agora() })); assert.strictEqual(m.est.soltarCodigos([{ id: '33', codigo: 'VELHO' }]).ok, false, 'sem conseguir passar as vendas, o código velho não é solto'); }
  { /* 21. (Codex #2817) o código muda ENQUANTO a rodada espera o Devoluções, ou o Bling */
    for (const quando of ['origem', 'bling']) { const m = mundo([]), def = (sku, id, q, pos) => ok(m.est.definir({ endereco: pos, sku, qtd: q, quem: 'ana', agora: m.agora(), master: false, produto: { id, nome: sku, ean: '789' } })); def('VELHO', '11', 10, 'A-01-01-01'); m.separa(m.lista([P(1, ['VELHO', 2])])); m.cancela(1); m.nf(501, [['X', 1]]);
      let foi = false; const muda = () => { if (foi) return; foi = true; ok(m.est.trocarSku({ id: '11', de: 'VELHO', para: 'NOVO', agora: m.agora() })); ok(m.est.soltarCodigos([{ id: '22', codigo: 'VELHO' }])); def('VELHO', '22', 5, 'A-01-01-02'); }; if (quando === 'origem') m.dev.antes = muda; else m.b.antes = (c) => { if (c.startsWith('/pedidos/vendas?')) muda(); };
      const r = await m.rodada(); assert.deepStrictEqual([foi, itens(m.venda(r, 1))], [true, ['NOVO:2/0']], quando); } }
  { /* 22. (Codex #2817) a cancelada que VOLTA A VALER depois de guardarem parte: a separação de antes não vale mais; ela é separada de novo, e a peça que ficou fora termina de ser guardada */
    const RS = require('../lib/checkout/rotas-galpao-separacao');
    for (const carrinho of [undefined, { numero: 1, caixas: 4 }]) { const m = mundo([['A-01-01-01', 'X', 10]]), snap = (id, q) => { fs.mkdirSync(path.join(m.cache, String(id)), { recursive: true }); fs.writeFileSync(path.join(m.cache, String(id), 'pedido.json'), JSON.stringify({ id, numero: String(id), nf: { id: 1, numero: '5' }, visto_em: '2027-06-01T00:00:00Z', itens: [{ sku: 'X', qtd: q }] })); };
      const rs = RS.criar({ prefixo: '/x', json: (res, st, c) => { res.st = st; res.o = c; }, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'chefe' }), CACHE_DIR: m.cache, empresaId: 'x', montarSeparacaoPorPedido: () => ({ pedidos: [...m.fila].map((id) => ({ id, numero: id, marketplace: 'shopee', itens: [{ sku: 'X', qtd: 2 }] })) }), depoisDaSeparacao: async () => ({}), contarNaPosicao: async () => ({ st: 500 }), CONFERIDOS_FILE: path.join(m.cache, 'conferidos.json'), souAdmin: () => true, agora: m.agora, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), reativarVendas: m.rota.reativar }), trava = (caixas) => rs.travaDaFinalizacao({ id: '1', caixas, visto_em: '2027-06-01T00:00:00Z', finalizados: [] });
      const separaTudo = (l) => { if (!carrinho) return m.separa(l); for (const ln of m.sep.ver({ id: l.id }).lista.linhas) for (const p of ln.pegar) { ok(m.sep.bipar({ id: l.id, endereco: p.endereco, sku: 'X', qtd: p.qtd, envio: m.envio(), quem: 'lucas', agora: m.agora() })); ok(m.sep.colocar({ id: l.id, sku: 'X', qtd: p.qtd, caixa: 'CAR-1-01', envio: m.envio(), quem: 'lucas', agora: m.agora() })); } };
      snap(1, 2); separaTudo(m.lista([P(1, ['X', 2])], carrinho && { carrinho })); assert.strictEqual(trava(carrinho && ['CAR-1-01']), null, 'separado: finaliza'); m.cancela(1); let r = await m.rodada(); const v1 = VC.idNaLista(1); assert.strictEqual((await m.guarda(v1, 0, 1, 'A-01-01-01')).st, 200); assert.strictEqual(m.tem('X'), 9);
      m.b.cancelados.clear(); m.fila.add('1'); const tv = trava(); assert.ok(tv && tv.st === 409, 'uma das peças dela está na prateleira: não finaliza — ' + JSON.stringify(tv)); r = await m.rodada(); assert.deepStrictEqual([r.notas.length, r.notas[0].venda.anulada, itens(r.notas[0])], [1, true, ['X:2/1']]);
      const cr = {}; await rs({ headers: {}, corpo: {} }, cr, new URL('http://x/x/separar-criar'), 'POST'); assert.strictEqual(cr.st, 200, JSON.stringify(cr.o)); m.separa(cr.o.lista); assert.strictEqual(m.tem('X'), 7); assert.strictEqual(trava(), null, 'separada de novo, inteira'); assert.strictEqual((await m.guarda(v1, 0, 1, 'A-01-01-01')).st, 200); assert.strictEqual(m.tem('X'), 8, '10 menos as 2 da venda');
      m.finaliza(1); m.cancela(1); r = await m.rodada(); const n2 = r.notas.find((n) => n.venda && !n.venda.anulada); assert.deepStrictEqual([r.notas.length, n2.id, n2.venda.como, itens(n2)], [2, VC.idNaLista(1, 1), 'conferida', ['X:2/0']], 'cancelada outra vez: outra entrada, com as peças da segunda separação');
      m.nf(501, [['X', 2]]); m.dev.itens = boas; m.dev.origens[501] = { pedido_bling: '1' }; r = await m.rodada(); assert.deepStrictEqual([r.notas.find((n) => n.id === n2.id).fora.auto, daqui(r)], ['501', ['501=X:2', 'v1=X:2']], 'e a nota de devolução é só da segunda: as peças da primeira não são descontadas dela'); assert.strictEqual((await m.guarda('501', 0, 2, 'A-01-01-01')).st, 200); assert.strictEqual(m.tem('X'), 10); } }
  { /* já guardado pela nota, e só depois o Expedição diz que o pacote não tinha saído: a nota fica, a venda não volta a aparecer */
    const m = await duas([{ pedido: 'L2' }]); m.cancela(2); m.nf(501, [['X', 1]]); await m.rodada(); assert.strictEqual((await m.guarda('501', 0, 1, 'A-01-01-01')).st, 200); m.grava('cancelados-bling-nf.json', { pedidos: { 2: { conferido_nao_saiu: true } } }); assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:1']); }
  { /* a que voltou a valer sem ninguém ter guardado nada: a tela que ficou aberta não guarda a peça dela */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.separa(m.lista([P(1, ['X', 2])])); m.cancela(1); await m.rodada(); m.fila.add('1'); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 2, 'A-01-01-01')).st, 404); assert.strictEqual(m.tem('X'), 8);
    /* parou entre o registro e as listas: a próxima chamada termina */
    const n = mundo([['A-01-01-01', 'X', 10]]); n.separa(n.lista([P(1, ['X', 2])])); n.cancela(1); await n.rodada(); await n.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01'); n.fila.add('1'); const arq = path.join(n.cache, 'galpao-separacao.json'), bom = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '{x'); assert.strictEqual(n.rota.reativar().ok, false); fs.writeFileSync(arq, bom);
    ok(n.rota.reativar()); const sp = () => GS.separacaoDoPedido(arq, '1', [], null); assert.strictEqual(sp().sem_lista, true); ok(n.rota.reativar()); assert.strictEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(n.cache, VC.ARQ), 'utf8')).vendas).join(), '1#1'); }
  { /* 23. (Codex #2817) a nota que sai da lista (cancelada no Bling, ou removida pelo admin) com peça já guardada: a venda volta sem essas peças */
    for (const como of ['bling', 'admin']) for (const q of [1, 2]) { const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); m.nf(501, [['X', 2]]); m.dev.origens[501] = { pedido: 'L1' }; await m.rodada(); assert.strictEqual((await m.guarda('501', 0, q, 'A-01-01-01')).st, 200);
      if (como === 'bling') delete m.b.nfs[501]; else assert.strictEqual((await m.pedir('POST', '/guardar-fora', { nota: '501' }, 'chefe')).st, 200); const r = await m.rodada(); assert.deepStrictEqual([daqui(r), m.venda(r, 1).completa], [[q === 2 ? 'v1=' : 'v1=X:1'], q === 2], como + q);
      const g = await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01'); assert.deepStrictEqual([g.st, m.tem('X')], [q === 2 ? 409 : 200, 10], JSON.stringify(g.o)); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, 409); }
    /* a NF cancelada com peça guardada e emitida de novo: a nova traz só o que falta */
    for (const q of [1, 2]) { const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); m.nf(501, [['X', 2]]); m.dev.origens[501] = m.dev.origens[502] = { pedido: 'L1' }; await m.rodada(); await m.guarda('501', 0, q, 'A-01-01-01'); delete m.b.nfs[501]; m.nf(502, [['X', 2]]); const r = await m.rodada();
      assert.deepStrictEqual([(await m.guarda('502', 0, 1, 'A-01-01-01')).st, (await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, m.tem('X')], [q === 2 ? 409 : 200, 409, 10], JSON.stringify(daqui(r))); }
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); await m.rodada(); await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01'); await m.pedir('POST', '/guardar-fora', { nota: VC.idNaLista(1) }, 'chefe'); m.nf(501, [['X', 2]]); m.dev.origens[501] = { pedido: 'L1' };
    assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:1'], 'a venda removida com uma peça guardada: a nota desconta ela');
    const k = mundo([['A-01-01-01', 'X', 10]]); k.separa(k.lista([P(1, ['X', 2])])); k.finaliza(1); k.cancela(1); k.dev.itens = [{ sku: 'KIT', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }]; k.nf(501, [['KIT', 1]]); k.dev.origens[501] = { pedido: 'L1' }; await k.rodada(); assert.strictEqual((await k.guarda('501', 0, 1, 'A-01-01-02')).st, 200); delete k.b.nfs[501]; assert.deepStrictEqual(daqui(await k.rodada()), [], 'guardada com outro código: a venda não volta'); }
  { /* 24. (Codex #2817) voltou a valer com peça guardada pela NF DE DEVOLUÇÃO: a separação de antes não vale, e o resto segue pela nota — que não é da venda que ela virar depois */
    const m = mundo([['A-01-01-01', 'X', 10]]), arq = path.join(m.cache, 'galpao-separacao.json'); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); m.nf(501, [['X', 2]]); m.dev.origens[501] = { pedido: 'L1' }; m.grava('cancelados-tratados.json', { 1: { devolucao_id: '501' } }); await m.rodada(); assert.strictEqual((await m.guarda('501', 0, 1, 'A-01-01-01')).st, 200);
    m.b.cancelados.clear(); delete m.conf[1]; fs.writeFileSync(path.join(m.cache, 'conferidos.json'), '{}'); m.fila.add('1'); ok(m.rota.reativar()); assert.strictEqual(GS.separacaoDoPedido(arq, '1', [], null).sem_lista, true); let r = await m.rodada(); assert.deepStrictEqual([daqui(r), m.nota(r, '501').itens[0].guardado], [['501=X:2'], 1]); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, 409);
    m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); r = await m.rodada(); assert.deepStrictEqual(daqui(r), ['501=X:2', 'v1=X:2']); await m.guarda('501', 0, 1, 'A-01-01-01'); await m.guarda(VC.idNaLista(1, 1), 0, 2, 'A-01-01-01'); assert.strictEqual(m.tem('X'), 10); }
  { /* 25. (Codex #2817) duas vendas com o mesmo número da loja: a nota é de uma só */
    for (const origem of [{ pedido: 'L1', pedido_bling: '2' }, { pedido: 'L1', nf_venda: '772' }, { pedido: 'L1' }]) { const m = mundo([['A-01-01-01', 'X', 10], ['A-01-01-02', 'Y', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1]), P(2, ['Y', 1])])); m.finaliza(1); m.finaliza(2); m.conf[2].numero_loja = 'L1'; m.b.lojaDe = { 2: 'L1' }; m.cancela(1); m.cancela(2); fs.writeFileSync(path.join(m.cache, 'conferidos.json'), JSON.stringify(m.conf)); m.nf(501, [['Y', 1]]); m.dev.origens[501] = origem;
      assert.deepStrictEqual(daqui(await m.rodada()), ['501=Y:1', 'v1=X:1'], JSON.stringify(origem)); m.nf(502, [['X', 1]]); m.dev.origens[502] = { pedido: 'L1', pedido_bling: '9' }; assert.deepStrictEqual(daqui(await m.rodada()), ['501=Y:1', '502=X:1', 'v1=X:1'], 'o número do Bling diz que é de outra venda: não casa pelo da loja'); } }
  { /* 26. (Codex #2817) trocar o pedido nas listas não mexe no que só parece com ele: a quantidade 1 do outro pedido, com o pedido 1 */
    const m = mundo([['A-01-01-01', 'X', 10]]), arq = path.join(m.cache, 'galpao-separacao.json'), l = m.lista([P(1, ['X', 1]), P(2, ['X', 1])], { carrinho: { numero: 1, caixas: 4 } }); for (const cx of ['CAR-1-01', 'CAR-1-02']) { ok(m.sep.bipar({ id: l.id, endereco: 'A-01-01-01', sku: 'X', qtd: 1, envio: m.envio(), quem: 'lucas', agora: m.agora() })); ok(m.sep.colocar({ id: l.id, sku: 'X', caixa: cx, envio: m.envio(), quem: 'lucas', agora: m.agora() })); }
    GS.trocarPedido(arq, '1', '1#1'); const d = JSON.parse(fs.readFileSync(arq, 'utf8')).listas[l.id], ln = d.linhas[0]; assert.deepStrictEqual([ln.por_pedido, ln.postos, ln.leva, d.pedidos.map((p) => p.id).sort()], [{ '1#1': 1, 2: 1 }, { '1#1': 1, 2: 1 }, { '1#1': 1, 2: 1 }, ['1#1', '2']]); assert.strictEqual(GS.separacaoDoPedido(arq, '2', [], null).separado, true); assert.ok(!/"pid":"1"/.test(JSON.stringify(d)) && /"pid":"1#1"/.test(JSON.stringify(d))); assert.deepStrictEqual([ln.pegar[0].pegou, ln.colocados.map((c) => c.q)], [2, [1, 1]]); }
  assert.ok(voltou > 20, 'a simulação passa pela venda que volta a valer: ' + voltou);
  { /* 27. (Codex #2817) voltou a valer com a NF de devolução no A guardar, sem nada guardado: o que entrar por ela não pode valer de novo no checkout */
    const m = mundo([['A-01-01-01', 'X', 10]]), arq = path.join(m.cache, 'galpao-separacao.json'); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); m.nf(501, [['X', 2]]); m.dev.origens[501] = { pedido: 'L1' }; await m.rodada(); m.b.cancelados.clear(); fs.writeFileSync(path.join(m.cache, 'conferidos.json'), '{}'); m.fila.add('1');
    assert.strictEqual((await m.guarda('501', 0, 2, 'A-01-01-01')).st, 200); assert.deepStrictEqual([m.tem('X'), GS.separacaoDoPedido(arq, '1', [], null).sem_lista], [10, true]);
    /* sem conseguir ler quem está na fila: a nota dela espera, a de outra venda segue */
    { const o = { semFila: false }, y = mundo([['A-01-01-01', 'X', 10]], o); y.dev.itens = boas; y.separa(y.lista([P(1, ['X', 2])])); y.finaliza(1); y.cancela(1); for (const n of [501, 502]) y.nf(n, [['X', 1]]); y.dev.origens[501] = { pedido: 'L1' }; await y.rodada(); o.semFila = true; assert.deepStrictEqual([(await y.guarda('501', 0, 1, 'A-01-01-01')).st, (await y.guarda('502', 0, 1, 'A-01-01-01')).st], [503, 200]); }
    /* a nota que já não está na lista não conta: as peças são do pedido */
    const k = mundo([['A-01-01-01', 'X', 10]]); k.dev.itens = boas; k.separa(k.lista([P(1, ['X', 2])])); k.finaliza(1); k.cancela(1); k.nf(501, [['X', 2]]); k.dev.origens[501] = { pedido: 'L1' }; await k.rodada(); delete k.b.nfs[501]; await k.rodada(); k.b.cancelados.clear(); k.fila.add('1'); ok(k.rota.reativar()); assert.strictEqual(GS.separacaoDoPedido(path.join(k.cache, 'galpao-separacao.json'), '1', [], null).separado, true); }
  { /* 28. (Codex #2817) duas NFs parciais da mesma venda: a peça guardada pela venda desconta de uma só; e a guardada por duas notas que saíram da lista conta as duas */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2])])); m.finaliza(1); m.cancela(1); await m.rodada(); await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01'); for (const n of [501, 502]) { m.nf(n, [['X', 1]]); m.dev.origens[n] = { pedido: 'L1' }; }
    let r = await m.rodada(); const falta = r.notas.filter((n) => !n.fora && !n.completa); assert.deepStrictEqual([falta.length, falta[0].itens[0].quantidade], [1, 1]); assert.strictEqual((await m.guarda(falta[0].id, 0, 1, 'A-01-01-01')).st, 200); r = await m.rodada(); assert.deepStrictEqual([m.tem('X'), r.notas.filter((n) => !n.fora && !n.completa).length], [10, 0]);
    const k = mundo([['A-01-01-01', 'X', 10]]); k.dev.itens = boas; k.separa(k.lista([P(1, ['X', 3])])); k.finaliza(1); k.cancela(1); for (const n of [501, 502]) { k.nf(n, [['X', 1]]); k.dev.origens[n] = { pedido: 'L1' }; } await k.rodada(); for (const n of ['501', '502']) assert.strictEqual((await k.guarda(n, 0, 1, 'A-01-01-01')).st, 200); k.b.nfs = {}; assert.deepStrictEqual(daqui(await k.rodada()), ['v1=X:1']); }
  { /* a peça guardada pela venda que não está numa das NFs dela, mas está na outra */
    const m = mundo([['A-01-01-01', 'X', 10], ['A-01-01-02', 'Y', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1], ['Y', 1])])); m.finaliza(1); m.cancela(1); await m.rodada(); await m.guarda(VC.idNaLista(1), 1, 1, 'A-01-01-02'); m.nf(501, [['X', 1]]); m.nf(502, [['Y', 1]]); m.dev.origens[501] = m.dev.origens[502] = { pedido: 'L1' };
    const r = await m.rodada(), falta = r.notas.filter((n) => !n.fora && !n.completa); assert.strictEqual(falta.reduce((s, n) => s + n.itens.filter((i) => !i.nao_veio).reduce((u, i) => u + i.quantidade - i.guardado, 0), 0), 1, JSON.stringify(daqui(r))); }
  { /* a venda que não saiu do galpão, e a nota que também é de outra: a nota não pode sair */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1])])); m.cancela(1); m.nf(501, [['X', 3]]); m.dev.origens[501] = [{ pedido: 'L1' }, { pedido: 'L99' }]; assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:3']); }
  { /* (Codex #2817) a NF de PARTE das peças: o resto continua a guardar pela venda */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 3])])); m.finaliza(1); m.cancela(1); m.nf(501, [['X', 1]]); m.dev.origens[501] = { pedido: 'L1' }; assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:1', 'v1=X:2']); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 3, 'A-01-01-01')).st, 409); assert.strictEqual((await m.guarda(VC.idNaLista(1), 0, 1, 'A-01-01-01')).st, 200);
    assert.deepStrictEqual(daqui(await m.rodada()), ['501=X:1', 'v1=X:2'], 'a peça guardada pela venda é das que a nota não traz'); m.nf(502, [['X', 1]]); m.dev.origens[502] = { pedido: 'L1' }; let r = await m.rodada(); assert.deepStrictEqual(daqui(r), ['501=X:1', '502=X:1'], 'chegou a NF do resto'); for (const n of ['501', '502']) assert.strictEqual((await m.guarda(n, 0, 1, 'A-01-01-01')).st, 200); assert.strictEqual(m.tem('X'), 10); }
  { /* (Codex #2817) duas vendas com o número da loja igual: a que volta a valer é a da nota, pelos produtos */
    const m = mundo([['A-01-01-01', 'X', 10], ['A-01-01-02', 'Y', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 1]), P(2, ['Y', 1])])); m.finaliza(1); m.finaliza(2); m.conf[2].numero_loja = 'L1'; m.b.lojaDe = { 2: 'L1' }; m.cancela(1); m.cancela(2); fs.writeFileSync(path.join(m.cache, 'conferidos.json'), JSON.stringify(m.conf)); m.nf(501, [['Y', 1]]); m.dev.origens[501] = { pedido: 'L1' }; await m.rodada();
    m.b.cancelados.delete('2'); m.fila.add('2'); assert.strictEqual(ok(m.rota.reativar()).anuladas, 1); assert.strictEqual((await m.guarda('501', 0, 1, 'A-01-01-02')).st, 200); assert.strictEqual(GS.separacaoDoPedido(path.join(m.cache, 'galpao-separacao.json'), '2', [], null).sem_lista, true); }
  { /* (Codex #2817) a NF emitida 60 dias depois de a peça voltar pela venda: aos 121 dias ela não oferece a peça outra vez; a venda sem nota sai */
    const m = mundo([['A-01-01-01', 'X', 10]]); m.dev.itens = boas; m.separa(m.lista([P(1, ['X', 2]), P(2, ['X', 1])])); for (const i of [1, 2]) { m.finaliza(i); m.cancela(i); } await m.rodada(); await m.guarda(VC.idNaLista(1), 0, 2, 'A-01-01-01'); m.passa(60 * 1440); m.nf(501, [['X', 2]]); m.dev.origens[501] = { pedido: 'L1' }; await m.rodada();
    for (let i = 0; i < 61; i++) await m.rodada(1440); const r = await m.rodada(); assert.deepStrictEqual([!!m.venda(r, 1), !!m.venda(r, 2), m.nota(r, '501').fora.auto], [true, false, VC.idNaLista(1)]); assert.strictEqual((await m.guarda('501', 0, 1, 'A-01-01-01')).st, 409); }
  { /* 29. (Codex #2817) a lista com o código velho E o novo do mesmo produto: as peças somam */
    const m = mundo([]), def = (sku, q, pos) => ok(m.est.definir({ endereco: pos, sku, qtd: q, quem: 'ana', agora: m.agora(), master: false, produto: { nome: sku, ean: '789' } })); def('VELHO', 10, 'A-01-01-01'); def('NOVO', 10, 'A-01-01-02'); m.separa(m.lista([P(1, ['VELHO', 2], ['NOVO', 3])]));
    const ls = GS.lerListas(path.join(m.cache, 'galpao-separacao.json')), s = VC.separadoDe(ls, ['1'], {}, (x) => (x === 'VELHO' ? 'NOVO' : x)); assert.deepStrictEqual(s['1'].map((x) => x.codigo + ':' + x.quantidade), ['NOVO:5']); }
  /* 17. a que pode ter saído não vai no caminho da separação; a que está no galpão, sim */
  { const NC = require('../lib/galpao-no-caminho'), n = (venda) => ({ id: '9', numero: '1', tipo: 'cancelada', venda, itens: [{ codigo: 'X', quantidade: 2, guardado: 0, cfop: null }] }), c = (v) => NC.candidatos([n(v)], () => [], ['A'], () => false).length;
    assert.deepStrictEqual([c({ como: 'sem_conferir' }), c({ como: 'conferida', nao_saiu: true }), c({ como: 'conferida', nao_saiu: false })], [1, 1, 0]); }
  _fim = true; console.log('ok — a venda cancelada volta pra prateleira uma vez só: ' + mundos + ' galpões simulados, e a soma das peças fechou em todos');
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
