'use strict';
/* scripts/teste-galpao-no-caminho.js — AS 2 VIAS (24/12/2026 — docs/NORTE-WMS.md; o dono: "sair pruma onda de separacao e ter na tela um item
   ou devolução pra guardar … Usar o carrinho pras 2 vias"). O código de produção:
   A. lib/galpao-no-caminho — quem entra (peça solta, nunca compra/importação), o destino (embaixo, sem caixa fechada, numa rua da lista), os
      limites de perguntas e a triagem que não responde;
   B. a rota GET /guardar-no-caminho nas duas empresas do galpão, com a triagem mandando na devolução;
   C. as telas: a linha na lista de separação e o 📥 Guardar que já abre no produto, com a volta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-no-caminho-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const NC = require('../lib/galpao-no-caminho');
const G = require('../lib/galpao-enderecos');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const GEst = require('../lib/galpao-estoque');
const PV = require('../lib/produto-volumes');
const marca = require(path.join(__dirname, '..', 'girassol-backup-offline', 'painel-marca.js'));
const folga = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

(async () => {
  /* ═══ A — a regra ═══ */
  const it = (codigo, quantidade, x) => Object.assign({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: 0, cfop: '1202' }, x);
  const nota = (id, itens, x) => Object.assign({ id: String(id), numero: '0' + id, tipo: 'devolucao', data_emissao: '2026-12-2' + (id % 10), itens }, x);
  const dev = (cfop) => /^[123]20/.test(String(cfop));
  const cand = (notas, onde) => NC.candidatos(notas, onde || (() => []), ['A', 'C'], dev).map((c) => c.sku + ':' + c.falta);
  assert.deepStrictEqual(cand([nota(1, [it('A', 3, { guardado: 1 }), it('B', 10), it('GRANDE', 11), it('CHEIO', 2, { guardado: 2 }), it('METRO', 1.5), it('', 1), it('PEND', 1, { pendencia: 'qtd_desconhecida' })])]), ['A:2', 'B:10'],
    'só o que falta, em peças inteiras, até 10, com SKU e sem pendência');
  for (const x of [{ tipo: 'importacao' }, { tipo: 'compra' }, { fora: { quem: 'x' } }, { pedido_fora: { quem: 'x' } }, { completa: true }]) assert.deepStrictEqual(cand([nota(1, [it('A', 1)], x)]), [], '⚠️ não entra: ' + JSON.stringify(x));
  assert.deepStrictEqual(cand([nota(3, [it('NOVA', 1)]), nota(1, [it('VELHA', 1)]), nota(5, [it('PERTO', 1)])], (s) => (s === 'PERTO' ? ['B-01-01-01', 'C-02-01-01'] : ['B-01-01-01'])), ['PERTO:1', 'VELHA:1', 'NOVA:1'],
    'quem já mora numa rua da lista primeiro; depois a nota mais antiga');
  const resp = (x) => Object.assign({ ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 } }, solta: null }, x);
  const CASA = (codigo, pecas, caixas, zona) => resp({ casa: { codigo, zona: zona || 'ouro' }, divisao: { casa: { codigo, pecas }, reserva: { caixas: caixas || 0, pecas: 0 }, solta: { pecas: 0 } } });
  const SOLTA = (sug) => resp({ divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 5 } }, solta: { sugestoes: sug.map((x) => Object.assign({ zona: 'mao' }, x)) } });
  assert.deepStrictEqual(NC.destino(CASA('A-01-01-01', 5), 3), { posicao: 'A-01-01-01', pecas: 3 });
  assert.deepStrictEqual(NC.destino(CASA('A-01-01-01', 2), 3), { posicao: 'A-01-01-01', pecas: 2 }, 'a casa recebe só 2: leva 2');
  assert.strictEqual(NC.destino(CASA('A-01-01-01', 3, 1), 3), null, '⚠️ com caixa fechada pra reserva: não vai no carrinho');
  for (const z of ['escada', 'empilhadeira', 'fora', null]) { const x = CASA('A-01-04-01', 3); x.casa.zona = z; assert.strictEqual(NC.destino(x, 3), null, '⚠️ casa que não se sabe embaixo: não (' + z + ')'); }
  assert.strictEqual(NC.destino(Object.assign(CASA('A-01-01-01', 3), { casa: null }), 3), null, 'sem a zona da casa: não');
  assert.deepStrictEqual(NC.destino(SOLTA([{ codigo: 'A-01-04-01', zona: 'fora' }, { codigo: 'C-01-01-01', cabe_mais: 2 }]), 3), { posicao: 'C-01-01-01', pecas: 2 }, 'a 1ª sugestão embaixo, o que cabe nela');
  assert.deepStrictEqual(NC.destino(SOLTA([{ codigo: 'C-01-01-01' }]), 3), { posicao: 'C-01-01-01', pecas: 3 }, 'sem saber quanto cabe: o que falta');
  assert.deepStrictEqual([NC.destino(SOLTA([]), 1), NC.destino(SOLTA([{ codigo: 'C-01-01-01', cabe_mais: 0 }]), 1), NC.destino(null, 1), NC.destino({ ok: true }, 1)], [null, null, null, null]);

  let perg = [], tri = [];
  const rodar = (o) => { perg = []; tri = []; return NC.montar(Object.assign({ ruas: ['A', 'C'], onde: () => [], ehDevolucao: dev, kg: () => null, volumes: () => 1,
    aprovadas: async (c) => { tri.push(c.sku); return c.falta; }, perguntar: async (s, q) => { perg.push(s + ':' + q); return CASA('C-' + String(perg.length).padStart(2, '0') + '-01-01', q); } }, o)); };
  const muitos = (n, x) => [nota(1, Array.from({ length: n }, (_, k) => it('P' + String(k).padStart(2, '0'), 1, x)))];
  let r = await rodar({ notas: muitos(30) });
  assert.deepStrictEqual([r.itens.length, perg.length, r.sem_resposta], [NC.MAX_ITENS, NC.MAX_ITENS, false], 'até 5 na tela, e para de perguntar');
  r = await rodar({ notas: muitos(30), perguntar: async (s) => { perg.push(s); return CASA('B-01-01-01', 1); } });
  assert.deepStrictEqual([r.itens, perg.length], [[], NC.MAX_PERGUNTAS], '⚠️ destino fora das ruas da lista não aparece, e a conta do galpão é feita no máximo 8 vezes');
  r = await rodar({ notas: muitos(30), aprovadas: async (c) => { tri.push(c.sku); return 0; } });
  assert.deepStrictEqual([r.itens, tri.length, perg.length], [[], NC.MAX_TRIAGENS, 0], '⚠️ a triagem não aprovou: não aparece — e são no máximo 15 perguntas a ela');
  r = await rodar({ notas: [nota(1, [it('D1', 1), it('D2', 1), it('OUTRA', 1, { cfop: '1949' })])], aprovadas: async (c) => { tri.push(c.sku); return null; } });
  assert.deepStrictEqual([r.itens.map((x) => x.sku), tri, r.sem_resposta], [['OUTRA'], ['D1'], true], '⚠️ a triagem sem resposta: a devolução não é sugerida, não insiste, e o que não é devolução segue');
  r = await rodar({ notas: [nota(1, [it('A', 4)])], kg: () => 6 });
  assert.deepStrictEqual([r.itens[0].pecas, r.itens[0].falta, perg], [2, 4, ['A:2']], 'de 6 kg cada: leva 2 (até 15 kg)');
  assert.deepStrictEqual((await rodar({ notas: [nota(1, [it('A', 1)])], kg: () => 16 })).itens, [], 'de 16 kg: não vai no carrinho');
  for (const v of [2, null]) assert.deepStrictEqual((await rodar({ notas: [nota(1, [it('A', 1)])], volumes: () => v })).itens, [], '⚠️ em 2 volumes (ou sem saber): não');
  assert.deepStrictEqual(await rodar({ notas: muitos(3), ruas: [] }), { itens: [], sem_resposta: false });
  r = await rodar({ notas: [nota(1, [it('A', 1), it('B', 1)])], perguntar: async (s) => (s === 'A' ? null : CASA('A-02-01-01', 1)) });
  assert.deepStrictEqual([r.itens.map((x) => x.sku), r.sem_resposta], [['B'], true], 'uma sem resposta não derruba as outras');
  r = await rodar({ notas: [nota(1, [it('A', 1), it('B', 1)])], perguntar: async (s) => CASA(s === 'A' ? 'C-01-01-01' : 'A-02-01-01', 1) });
  assert.deepStrictEqual(r.itens.map((x) => x.posicao), ['A-02-01-01', 'C-01-01-01'], 'na ordem em que se passa');
  /* (o Codex, #1747) o mesmo SKU em duas linhas: a aprovação da triagem é do SKU — uma vez só; e uma posição, um produto */
  r = await rodar({ notas: [nota(1, [it('DUAS', 3), it(' duas', 3)]), nota(2, [it('DUAS', 1), it('B', 1)])], aprovadas: async (c) => Math.min(2, c.falta) });
  assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.pecas]), [['DUAS', 2], ['B', 1]], '⚠️ o mesmo produto não é mandado duas vezes');
  r = await rodar({ notas: [nota(1, [it('A', 1), it('B', 1)])], perguntar: async () => CASA('C-01-01-01', 1) });
  assert.deepStrictEqual(r.itens.map((x) => x.sku), ['A'], 'uma posição, um produto');
  /* (o Codex, #1747) a estante com 2 casas no mesmo nível divide UM limite de peso: 45 de 50 kg, duas peças de 5 kg → só a 1ª cabe */
  const W = { resto: 6, chave: 'A-01-01', codigos: ['A-01-01-01', 'A-01-01-02'] }, posW = ['A-01-01-01', 'A-01-01-02'];
  r = await rodar({ notas: [nota(1, [it('A', 1), it('B', 1)])], kg: () => 5, peso: () => W, perguntar: async (s) => CASA(posW[s === 'A' ? 0 : 1], 1) });
  assert.deepStrictEqual(r.itens.map((x) => x.sku), ['A'], '⚠️ o peso que a 1ª sugestão já mandou pra estante sai do que sobra: a 2ª não vai');
  r = await rodar({ notas: [nota(1, [it('A', 4)])], kg: () => 2, peso: () => ({ resto: 5, chave: 'k', codigos: ['A-01-01-01'] }), perguntar: async (s, q) => CASA('A-01-01-01', q) });
  assert.deepStrictEqual(r.itens.map((x) => x.pecas), [2], 'o que sobra de peso limita as peças');

  /* ═══ B — a rota ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const I = (codigo, quantidade, cfop) => ({ codigo, descricao: 'Prod ' + codigo, unidade: 'PC', quantidade, cfop, gtin: null });
  const NOTA = (id, itens) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-21 20:26:02', contato: { nome: 'Fulana' }, itens });
  const det = { 21: NOTA(21, [I('DEV-A', 3, '2202')]), 22: NOTA(22, [I('IMP-B', 2, '3101')]), 23: NOTA(23, [I('DEV-C', 1, '1202')]), 24: NOTA(24, [I('DOIS-VOL', 1, '1202')]) };
  const blingGet = async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: Object.keys(det).map((id) => ({ id: Number(id), numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-21 20:26:02' })) } }
    : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
  let relogio = Date.parse('2026-12-22T13:00:00Z');
  const L = (sku, boas, defeito) => ({ sku, boas, defeito, indefinido: 0, sem_chegada: 0 });
  for (const id of ['gira', 'good']) {
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    PV.marcar(cache, 'DOIS-VOL', 2, 'x', Date.now());
    assert.strictEqual(PV.volumesDe(cache, 'DOIS-VOL'), 2, 'o preparo: em 2 volumes');
    const respostas = { 21: { ok: true, triada: true, itens: [L('DEV-A', 2, 1)] }, 23: { ok: true, triada: false, itens: [] }, 24: { ok: true, triada: true, itens: [L('DOIS-VOL', 1, 0)] } };
    const onde = []; let erroOnde = false, planta = null;
    const montar = (extra) => RE.criar(Object.assign({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; }, CACHE_DIR: cache, blingGet, empresaId: id, agora: () => (relogio += 10),
      souAdmin: () => false, depoisDaEntrada: async () => null, ehDefeito: (c) => c === 'K-09-01-01', erroDaPlanta: () => planta, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }),
      triagemDaDevolucao: { triagemDe: async (o) => respostas[o.nota] },
      ondeGuardar: async (quem, sku, qtd) => { onde.push([quem, sku, qtd]); return erroOnde ? { st: 502, corpo: { ok: false } } : { st: 200, corpo: CASA('A-01-01-01', qtd) }; } }, extra || {}));
    const pedirEm = (rt) => async (metodo, caminho, corpo, cookie) => { const res = {}; await rt({ headers: { cookie: cookie == null ? 'u=lucas' : cookie }, corpo }, res, new URL('http://x/' + id + caminho), metodo); return res; };
    const rota = montar(), pedir = pedirEm(rota);
    /* (o Codex, #1747) direto na separação, sem ninguém abrir o 🚚 A guardar: a leitura das notas começa aqui e a resposta diz */
    r = await pedir('GET', '/guardar-no-caminho?ruas=A,C');
    assert.deepStrictEqual(r.o, { ok: true, itens: [], atualizando: true }, '⚠️ ' + id + ': a 1ª pergunta põe as notas em dia: ' + JSON.stringify(r.o));
    assert.ok(await rota.rodada());
    r = await pedir('GET', '/guardar-no-caminho?ruas=a,C');
    assert.deepStrictEqual([r.st, r.o.ok, r.o.itens.map((x) => [x.nota, x.numero, x.i, x.sku, x.pecas, x.falta, x.posicao])], [200, true, [['21', '021', 0, 'DEV-A', 2, 3, 'A-01-01-01']]],
      '⚠️ ' + id + ': só as 2 que a triagem aprovou (a 3ª é defeito); a importação, a sem triagem e a de 2 volumes não: ' + JSON.stringify(r.o));
    assert.deepStrictEqual(onde, [['lucas', 'DEV-A', 2]], id + ': pergunta o lugar em nome de quem separa, das peças aprovadas');
    assert.ok(!JSON.stringify(r.o).includes('Fulana'), 'sem o nome do cliente');
    assert.strictEqual((await pedir('GET', '/guardar-no-caminho?ruas=C')).o.itens.length, 0, id + ': a lista não passa pela rua A');
    /* guardou as 2 boas: a que falta é a com defeito — não é sugerida */
    r = await pedir('POST', '/guardar-posicao', { nota: '21', item: 0, codigo: 'A-01-01-01', qtd: 2, envio: 'gua-00000001' });
    assert.strictEqual(r.st, 200, JSON.stringify(r.o));
    assert.deepStrictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).o.itens, [], '⚠️ ' + id + ': as boas já foram, o que sobra é defeito');
    respostas[21] = { ok: true, triada: true, itens: [L('DEV-A', 3, 0)] };
    assert.strictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).o.itens[0].pecas, 1, 'o preparo: aprovada, volta a aparecer');
    erroOnde = true;
    assert.deepStrictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).o, { ok: true, itens: [], sem_resposta: true }, id + ': o "onde guardar" sem resposta: dito, sem quebrar');
    erroOnde = false; respostas[21] = { ok: false, erro: 'prazo' };
    assert.deepStrictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).o, { ok: true, itens: [], sem_resposta: true }, '⚠️ ' + id + ': a triagem sem resposta: não é sugerida');
    respostas[21] = { ok: false, sem_config: true, erro: 'x' };
    assert.strictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).o.itens.length, 1, id + ': sem as variáveis do Devoluções: como o guardar, que deixa');
    for (const q of ['?ruas=A1', '?ruas=ABC', '?ruas=<b>']) assert.strictEqual((await pedir('GET', '/guardar-no-caminho' + q)).st, 400, q);
    assert.deepStrictEqual((await pedir('GET', '/guardar-no-caminho')).o, { ok: true, itens: [] });
    planta = 'arquivo quebrado';
    assert.strictEqual((await pedir('GET', '/guardar-no-caminho?ruas=A')).st, 409, id + ': a planta que não lê: nada é sugerido');
    planta = null;
    r = await pedir('GET', '/guardar-no-caminho?ruas=A', null, '');
    assert.ok(r.st === 401 || r.st === 403, 'sem sessão: não (' + r.st + ')');
    assert.deepStrictEqual((await pedirEm(montar({ ondeGuardar: null }))('GET', '/guardar-no-caminho?ruas=A')).o.itens, []);
    /* a entrada que a posição já somou e a nota ainda não registrou: não se sabe quanto falta — fica fora */
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }).ondeEsta('DEV-A').locais.map((l) => l.qtd);
    assert.deepStrictEqual(est, [2], 'perguntar não mexe no estoque');
  }

  /* ═══ C — as telas ═══ */
  const tela = (arq, hash, rotas) => {
    const HTML = require('../lib/checkout/painel/' + arq).renderizar(marca), els = {}, pedidos = [], ouv = [], espera = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: true, open: false, dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, getAttribute: () => null, focus() {}, select() {}, blur() {}, scrollIntoView() {} });
    const location = { hash, pathname: marca.PREFIXO + '/' + arq, reload() {} };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouv.push(f); }, querySelectorAll: () => [], querySelector: () => null, head: { appendChild() {} }, body: { contains: () => true }, activeElement: null, documentElement: { classList: { add() {} } } },
      location, history: { state: null, replaceState(s, t, u) { this.state = s; location.hash = String(u).replace(/^[^#]*/, ''); }, pushState(s, t, u) { this.replaceState(s, t, u); }, go() {} }, navigator: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console,
      setTimeout: (f, ms) => { if (ms === 10000) espera.push(f); return 1; }, clearTimeout() {}, setInterval: () => 1, Audio: class { play() { return Promise.resolve(); } },
      fetch: async (u) => { const c = String(u).slice(marca.PREFIXO.length); pedidos.push(c); const f = rotas[c.split('?')[0]], v = f ? await f(c) : { _st: 404, ok: false, erro: 'sem rota' }; return { ok: !v._st, status: v._st || 200, json: async () => v }; } };
    caixa.window = caixa; caixa.self = caixa; caixa.top = caixa; caixa.addEventListener = () => {};
    vm.createContext(caixa);
    for (const b of [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)]) vm.runInContext(b[1], caixa);
    return { el, pedidos, caixa, ouv, location, espera };
  };
  const pegar = (endereco, resta) => ({ endereco, qtd: 1, pegou: 1 - resta, resta });
  const LISTA = { id: 'L1', aberta: true, criada_em: '2026-12-24T10:00:00Z', quem: 'lucas', total: 2, separado: 1, pedidos: 2, linhas: [{ sku: 'X', nome: 'Xis', total: 2, sem_posicao: 0, pegar: [pegar('A-01-01-01', 0), pegar('C-02-01-01', 1), pegar('C-01-01-01', 1), pegar('MZ-01-01-01', 1)] }] };
  const item = (x) => Object.assign({ nota: '21', numero: '021', i: 0, sku: 'DEV<A', nome: 'Abajur <b>', img: null, pecas: 2, falta: 3, posicao: 'C-01-01-01' }, x);
  const abrirSep = async (resposta) => { const t = tela('separar', '#lista=L1', { '/separar-listas': () => ({ ok: true, listas: [], fila: {} }), '/separar-lista': () => ({ ok: true, lista: LISTA }), '/guardar-no-caminho': resposta }); await folga(); return t; };
  let t = await abrirSep(() => ({ ok: true, itens: [item(), item({ i: 1, pecas: 1, img: 'https://x.com/f.jpg' })] }));
  assert.deepStrictEqual(t.pedidos.filter((c) => /no-caminho/.test(c)), ['/guardar-no-caminho?ruas=C%2CMZ'], '⚠️ pergunta só pelas ruas que ainda faltam: ' + t.pedidos.join(' '));
  const h = t.el('caminho').innerHTML;
  assert.ok(!t.el('caminho').hidden && t.el('caminho').open === false && /Guardar no caminho: 2 produtos/.test(h), 'uma linha, fechada: ' + h.slice(0, 200));
  assert.ok(/×2 → 📍 C-01-01-01/.test(h) && /×1 → /.test(h) && h.includes('DEV&lt;A') && h.includes('Abajur &lt;b&gt;') && !h.includes('Abajur <b>'), 'quantas, pra onde — e o texto escapado');
  const href = /href="([^"]+)"/.exec(h)[1];
  assert.strictEqual(href, marca.PREFIXO + '/guardar#nota=21&i=0&volta=lista%3DL1');
  vm.runInContext("mostrarLista(listaAtual)", t.caixa); await folga();
  assert.strictEqual(t.pedidos.filter((c) => /no-caminho/.test(c)).length, 1, '⚠️ a tela se redesenha a cada bipe: não pergunta de novo');
  { const sair = (sel) => { let parou = false; for (const f of t.ouv) f({ preventDefault: () => { parou = true; }, target: { closest: (s) => (s === 'a[data-cam]' && sel ? {} : null) } }); return parou; };
    assert.strictEqual(sair(true), false, 'nada na mão: vai');
    vm.runInContext("posAtual = { codigo: 'C-01-01-01' }", t.caixa);
    assert.strictEqual(sair(true), true, '⚠️ com a posição aberta: fica, e diz o que falta');
    assert.ok(/termine a posição aberta/.test(t.el('msgBipe').textContent)); }
  /* as notas ainda sendo lidas: pergunta de novo sozinha, até 4 vezes, e não mexe no quadro aberto */
  { let vez = 0;
    t = await abrirSep(() => ({ ok: true, itens: ++vez === 1 ? [] : [item()], atualizando: true }));
    assert.deepStrictEqual([t.el('caminho').hidden, t.espera.length], [true, 1]);
    for (let k = 0; k < 8 && t.espera.length; k++) { t.espera.shift()(); await folga(); }
    assert.deepStrictEqual([t.el('caminho').hidden, vez], [false, 5], '⚠️ apareceu, e parou de perguntar');
    vez = 0; t = await abrirSep(() => ({ ok: true, itens: [item({ pecas: ++vez })], atualizando: true }));
    t.el('caminho').open = true; t.espera.shift()(); await folga();
    assert.ok(/×1 → /.test(t.el('caminho').innerHTML) && !t.espera.length, 'aberto: fica como está');
    t = await abrirSep(() => { vez++; return { ok: true, itens: [], atualizando: true }; }); vez = 0;
    vm.runInContext("camDe = ''", t.caixa); t.espera.shift()(); await folga();
    assert.strictEqual(vez, 0, 'saiu da lista: não pergunta mais'); }
  for (const f of [() => ({ ok: true, itens: [] }), () => ({ _st: 500, ok: false, erro: 'x' })]) { t = await abrirSep(f); assert.strictEqual(t.el('caminho').hidden, true, 'nada, ou sem resposta: não aparece'); }

  /* o 📥 Guardar aberto por ela */
  const NOTAS = { ok: true, notas: [{ id: '21', numero: '021', tipo: 'devolucao', data_emissao: '2026-12-21', itens: [{ codigo: 'DEV-A', descricao: 'Abajur', quantidade: 3, guardado: 1, guardas: [], devolucao: true }] }], lidas: 1, faltam: 0 };
  const abrirG = async (hash) => { const x = tela('guardar', hash, { '/guardar-notas': () => JSON.parse(JSON.stringify(NOTAS)) }); await folga(); return x; };
  t = await abrirG(href.replace(/^[^#]*/, ''));
  assert.ok(t.el('guardar').hidden === false && /SKU <b>DEV-A/.test(t.el('guSub').innerHTML), '⚠️ o 📥 Guardar já abre no produto: ' + t.el('msgAcao').textContent + t.el('notas').textContent);
  assert.deepStrictEqual([t.el('voltaSep').hidden, t.el('voltaSep').href, t.location.hash], [false, marca.PREFIXO + '/separar#lista=L1', '#volta=lista%3DL1'], 'e a volta pra lista (recarregar não abre o quadro de novo, e a volta continua)');
  t = await abrirG('#nota=99&i=0&volta=lista%3DL1');
  assert.ok(t.el('guardar').hidden !== false && /não está mais na lista de guardar/.test(t.el('msgAcao').textContent), 'já guardado por outro: diz');
  for (const v of ['javascript:alert(1)', 'lista=L1"><b>', '//mau.com']) { t = await abrirG('#volta=' + encodeURIComponent(v)); assert.strictEqual(t.el('voltaSep').hidden, true, '⚠️ a volta só vai pra uma lista: ' + v); }
  t = await abrirG('');
  assert.deepStrictEqual([t.el('voltaSep').hidden, t.el('guardar').hidden, t.pedidos.filter((c) => c === '/guardar-notas').length], [true, true, 1], 'aberta pelo menu: como sempre');

  _fim = true;
  console.log('OK — as 2 vias: o que guardar no caminho da separação (a regra, a rota nas duas empresas e as duas telas)');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
