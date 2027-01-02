'use strict';
/* scripts/teste-galpao-nota-kit.js — O KIT NUMA NOTA DE ENTRADA VIRA OS PRODUTOS DELE (02/01/2027). O dono: "nunca 1 kit no WMS" … "tanto q na Nf lança os produtos únicos qdo vende".
   A: a conta (lib/galpao-nota-kit) · B: o 🚚 A guardar de produção, com o Bling e o Devoluções falsos */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
let fim = false; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nota-kit-'));
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');
const NK = require('../lib/galpao-nota-kit'), GK = require('../lib/galpao-kits'), G = require('../lib/galpao-enderecos'), GE = require('../lib/galpao-estoque'), RE = require('../lib/checkout/rotas-galpao-entradas');
(async () => {
  /* ═══ A ═══ */
  const K = (o) => ({ skus: Object.fromEntries(Object.entries(o).map(([k, c]) => [k, Array.isArray(c) ? { kit: true, comps: c.map(([sku, qtd]) => ({ sku, qtd })) } : c])) });
  const ks = K({ K10: [['X', 10]], MIX: [['x', 2], ['K10', 1]], VAZIO: [], METRO: [['X', 1.5]], RODA: [['RODA', 2]], U: { kit: false } });
  assert.deepStrictEqual([' k10', 'MIX', 'VAZIO', 'METRO', 'RODA', 'U', 'nada', null].map((s) => { const r = NK.produtosDoKit(ks, s); return r && r.map((x) => x.sku + ':' + x.qtd).join(); }), ['X:10', 'X:12', null, null, null, null, null, null]);
  const it = (codigo, quantidade) => ({ codigo, descricao: 'D', quantidade, unidade: 'PC', gtin: '1', cfop: '1202' });
  assert.deepStrictEqual(NK.itensDaNota([it('U', 1), it('K10', 2), it('K10', null)], ks), [it('U', 1), { codigo: 'X', descricao: null, quantidade: 20, unidade: 'un', gtin: null, cfop: '1202', kit: { codigo: 'K10', por_kit: 10 } }, it('K10', null)]); assert.strictEqual(NK.itensDaNota([it('U', 1)], ks), null); assert.strictEqual(NK.itensDaNota([it('K10', 1)], null), null);
  const t = { ok: true, triada: true, itens: [{ sku: 'K10', boas: 1, defeito: 2, indefinido: 0, sem_chegada: 0, trocadas: 1, titulo: 'kit' }, { sku: 'U', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }] };
  assert.deepStrictEqual(NK.triagem(t, ks).itens, [{ sku: 'X', boas: 10, defeito: 20, indefinido: 0, sem_chegada: 0, trocadas: 10 }, t.itens[1]]); for (const x of [null, { ok: false }, { ok: true, triada: true, itens: [t.itens[1]] }]) assert.strictEqual(NK.triagem(x, ks), x);

  /* ═══ B ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let n = 0;
  const mundo = (op) => {
    const o = op || {}, cache = path.join(dir, 'm' + (++n)); fs.mkdirSync(cache); let tt = Date.parse('2027-01-03T12:00:00Z'), e = 0; const agora = () => (tt += 1000), est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }), idas = [];
    if (o.kits) fs.writeFileSync(path.join(cache, GK.ARQUIVO), JSON.stringify(o.kits));
    const P = { 1: { id: 1, codigo: 'KN', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 2 }, quantidade: 3 }, { produto: { id: 3, codigo: 'Z' }, quantidade: 1 }] } }, 2: { id: 2, codigo: 'X', situacao: 'A', formato: 'S' }, 3: { id: 3, codigo: 'Z', situacao: 'A', formato: 'S' }, 4: { id: 4, codigo: 'SEMCOMP', situacao: 'A', formato: 'E' } };
    const nf = { id: 501, numero: '0501', serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2027-01-03 09:00:00', itens: (o.itens || [['K10', 2]]).map(([codigo, quantidade]) => ({ codigo, descricao: codigo, quantidade, unidade: 'PC', cfop: o.cfop || '1202' })) };
    const ctl = { espera: null, cai: false }, blingGet = async (c) => { idas.push(c); if (ctl.espera && c.startsWith('/nfe?')) await ctl.espera; if (ctl.cai && c.startsWith('/produtos')) return { ok: false, status: 0, data: null };
      const pid = /^\/produtos\/(\d+)$/.exec(c); if (pid) return P[pid[1]] ? { ok: true, status: 200, data: { data: P[pid[1]] } } : { ok: false, status: 404, data: null };
      if (c.startsWith('/produtos?')) { const cod = decodeURIComponent((/codigo=([^&]+)/.exec(c) || [])[1] || ''); return { ok: true, status: 200, data: { data: Object.values(P).filter((p) => p.codigo === cod) } }; }
      if (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c)) return { ok: true, status: 200, data: { data: [nf] } }; if (c === '/nfe/501') return { ok: true, status: 200, data: { data: nf } }; return { ok: true, status: 200, data: { data: [] } }; };
    const tri = () => ({ ok: true, triada: true, itens: o.tri || [{ sku: 'K10', boas: 2, defeito: 0, indefinido: 0, sem_chegada: 0 }] });
    const rota = RE.criar({ prefixo: '/x', json: (res, st, c) => { res.st = st; res.o = c; }, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet, empresaId: 'x', agora, souAdmin: () => false, marca: { NOME: 'X' }, depoisDaEntrada: async () => null, conferirPeso: async () => ({ passa: true }), ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), embaixoDe: () => true,
      triagemDaDevolucao: { triagemDe: async () => tri(), triagensDe: async (q) => ({ ok: true, triagens: Object.fromEntries(q.notas.map((i) => [i, tri()])) }) } });
    const pedir = async (m, c, corpo) => { const res = {}; await rota({ headers: { cookie: 'u=lucas' }, corpo }, res, new URL('http://x/x' + c), m); return res; }; const rodada = async () => { tt += 11 * 60000; await pedir('GET', '/guardar-notas'); await rota.rodada(); return (await pedir('GET', '/guardar-notas')).o.notas[0]; };
    return { est, idas, ctl, rota, pedir, rodada, passa: (min) => { tt += min * 60000; }, kits: (d) => fs.writeFileSync(path.join(cache, GK.ARQUIVO), JSON.stringify(d)), lidos: () => JSON.parse(fs.readFileSync(path.join(cache, GK.ARQUIVO), 'utf8')).skus, guarda: (item, q, pos) => pedir('POST', '/guardar-posicao', { nota: '501', item, codigo: pos || 'A-01-01-01', qtd: q, envio: 'env-' + String(++e).padStart(8, '0') }), tem: (s) => est.ondeEsta(s).total }; };
  const linhas = (x) => x.itens.map((i) => i.codigo + ':' + i.quantidade + '/' + i.guardado + (i.kit ? ' do ' + i.kit.codigo : ''));
  { /* o kit que a madrugada já leu: a nota chega aberta, a triagem (que fala do kit) também, e a peça entra no produto */
    const m = mundo({ kits: ks }); let r = await m.rodada(); assert.deepStrictEqual([linhas(r), r.itens[0].tri], [['X:20/0 do K10'], { boa: 20, defeito: 0, sobra: 0 }]); let g = await m.guarda(0, 12); assert.strictEqual(g.st, 200, JSON.stringify(g.o)); g = await m.guarda(0, 9); assert.strictEqual(g.st, 409, 'só as do kit'); assert.strictEqual((await m.guarda(0, 8, 'A-01-01-02')).st, 200);
    r = await m.rodada(); assert.deepStrictEqual([linhas(r), r.completa, m.tem('X'), m.tem('K10')], [['X:20/20 do K10'], true, 20, 0]); }
  { /* a triagem com o SKU do kit e a nota com os produtos únicos (o caso comum) também casam */
    const m = mundo({ kits: ks, itens: [['X', 20]], tri: [{ sku: 'K10', boas: 1, defeito: 1, indefinido: 0, sem_chegada: 0 }] }), r = await m.rodada(); assert.deepStrictEqual([linhas(r), r.itens[0].tri], [['X:20/0'], { boa: 10, defeito: 10, sobra: 0 }]); assert.strictEqual((await m.guarda(0, 11)).st, 409); assert.strictEqual((await m.guarda(0, 10)).st, 200); }
  { /* o kit que ninguém leu: descoberto na hora de guardar, a nota abre, e nada entrou como kit */
    const m = mundo({ itens: [['KN', 2], ['X', 1]], tri: [{ sku: 'KN', boas: 2, defeito: 0, indefinido: 0, sem_chegada: 0 }, { sku: 'X', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }] }); assert.deepStrictEqual(linhas(await m.rodada()), ['KN:2/0', 'X:1/0']);
    const g = await m.guarda(0, 1); assert.ok(g.st === 409 && g.o.kit && g.o.outro_produto && /KN é um KIT \(3× X \+ 1× Z\)/.test(g.o.erro), JSON.stringify(g.o)); assert.strictEqual(m.tem('KN'), 0); const r = (await m.pedir('GET', '/guardar-notas')).o.notas[0]; assert.deepStrictEqual(linhas(r), ['X:6/0 do KN', 'Z:2/0 do KN', 'X:1/0']);
    assert.strictEqual((await m.guarda(0, 6)).st, 200); assert.strictEqual((await m.guarda(1, 2)).st, 200); assert.strictEqual((await m.guarda(2, 1)).st, 200); assert.deepStrictEqual([m.tem('X'), m.tem('Z'), linhas(await m.rodada())], [7, 2, ['X:6/6 do KN', 'Z:2/2 do KN', 'X:1/1']]);
    assert.deepStrictEqual([m.lidos().KN.comps.map((c) => c.sku + c.qtd), m.lidos().X.kit], [['X3', 'Z1'], false], 'fica guardado'); const ant = m.idas.length; assert.deepStrictEqual((await GK.aprender('/nao/existe', 'X', null)), null); assert.strictEqual(m.idas.length, ant); }
  { /* descoberto ENQUANTO uma rodada espera o Bling: a rodada não desfaz a nota aberta */
    const m = mundo({ itens: [['KN', 1]], tri: [{ sku: 'KN', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }] }); await m.rodada(); let solta; m.ctl.espera = new Promise((ok) => { solta = ok; }); m.passa(11); await m.pedir('GET', '/guardar-notas'); const emVoo = m.rota.rodada(); assert.ok(emVoo); assert.strictEqual((await m.guarda(0, 1)).o.kit, true); assert.strictEqual((await m.guarda(0, 3)).st, 200); m.ctl.espera = null; solta(); await emVoo;
    assert.deepStrictEqual(linhas((await m.pedir('GET', '/guardar-notas')).o.notas[0]), ['X:3/3 do KN', 'Z:1/0 do KN']); }
  { /* a nota com peça já guardada não abre (o guardado aponta pra linha); o kit sem composição não entra; o Bling que não responde não segura */
    const m = mundo({ itens: [['K10', 1], ['X', 1]], tri: [{ sku: 'X', boas: 1, defeito: 0, indefinido: 0, sem_chegada: 0 }] }); await m.rodada(); assert.strictEqual((await m.guarda(1, 1)).st, 200); m.kits(ks); assert.deepStrictEqual(linhas(await m.rodada()), ['K10:1/0', 'X:1/1']);
    const s = mundo({ itens: [['SEMCOMP', 1]], cfop: '1102' }); await s.rodada(); let g = await s.guarda(0, 1); assert.ok(g.st === 409 && /não diz de que ele é feito/.test(g.o.erro)); assert.strictEqual(s.tem('SEMCOMP'), 0); const c = mundo({ itens: [['KN', 1]], cfop: '1102' }); await c.rodada(); c.ctl.cai = true; g = await c.guarda(0, 1); assert.strictEqual(g.st, 200, 'sem resposta do Bling: ' + JSON.stringify(g.o)); }
  fim = true; console.log('ok — o kit que vem na nota entra no galpão pelos produtos dele, com a triagem junto, e nunca como kit'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
