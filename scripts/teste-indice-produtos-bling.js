'use strict';
/* 28/12/2026 — O ÍNDICE DE PRODUTOS DO ESTOQUE, DO ESTOQUE GIRASSOL E DO FRÁGIL (auditoria do Codex A191 a A194, lib/indice-produtos-bling).
   Os módulos de verdade das três pastas, com o Bling e o relógio de mentira:
     A  A191: a busca por código de barras respeita o "forçar" e a validade; 404 tira do índice; o Bling que não responde é "não respondeu", nunca o velho;
     B  A192: três cargas, um relógio e uma consulta por ciclo; a carga pedida no meio de outra é a mesma;
     C  A193: a resposta que chega depois de trocar a conta não entra no índice da conta nova;
     D  A194: página ilegível não é o fim da lista: nada é podado, a carga continua dali, e o que já foi lido não é pedido de novo;
     E  o que já valia: o disco entra antes, só os novos vão ao Bling, a lista inteira poda, o Frágil mostra os enxutos. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'indice-'));
for (const [e, f] of [['ESTOQUE', 'a'], ['ESTOQUE_GIRASSOL', 'b'], ['FRAGIL', 'c']]) process.env[e + '_INDICE_EAN_FILE'] = path.join(dir, f + '.json');
let fim = false; process.exitCode = 1; process.on('exit', () => { fs.rmSync(dir, { recursive: true, force: true }); if (!fim) console.error('FALHOU: o teste não chegou ao fim'); });
const real = { log: console.log, warn: console.warn, err: console.error, st: global.setTimeout, now: Date.now };
/* espera assentar: nenhum pedido nem espera nova por 6 voltas */
let atual = null; const vira = async () => { for (let igual = 0, antes = null; igual < 6;) { await new Promise((s) => real.st(s, 1)); const a = atual.pedidos.length + '/' + (atual.dormiu || 0); igual = a === antes ? igual + 1 : 0; antes = a; } };

/* um processo novo com o módulo da pasta: `web(url, op)` responde; o tempo só anda quando mandado (as esperas da peça passam na hora) */
function mundo(pasta, web) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(raiz) && !k.includes('node_modules') && k !== __filename) delete require.cache[k];
  const nf = require.resolve('node-fetch'), tm = path.join(raiz, pasta, 'tokenManager.js'), w = atual = { t: real.now(), pedidos: [], relogios: [], conta: 'A', renovou: 0, log: [] };
  const resp = (r) => ({ ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => { if (r.corpo === undefined) throw new Error('JSON'); return r.corpo; } });
  require.cache[nf] = { id: nf, filename: nf, loaded: true, exports: async (u, op) => { const p = String(u).replace('https://api.bling.com.br/Api/v3', ''); w.pedidos.push((op.method && op.method !== 'GET' ? op.method + ' ' : '') + p); return resp(await web(p, op, w)); } };
  require.cache[tm] = { id: tm, filename: tm, loaded: true, exports: { garantirToken: async () => 'tk' + w.conta, renovarToken: async () => { w.renovou++; return 'novo' + w.conta; }, lerTokens: () => (w.semToken ? {} : { access_token: 'x' }) } };
  Date.now = () => w.t; global.setTimeout = (f, ms, ...a) => { w.dormiu = (w.dormiu || 0) + ms; return real.st(f, 0, ...a); }; for (const k of ['log', 'warn', 'error']) console[k] = (...x) => w.log.push(x.join(' '));
  const A = require('../lib/agendas-do-processo'); A.aCada = (nome, ms, f) => { w.relogios.push({ nome, ms, f }); return {}; };
  w.M = require(path.join(raiz, pasta, 'blingProdutos')); w.fundo = require('../lib/checkout/contexto-fundo'); return w;
}
const prod = (id, m) => Object.assign({ id, codigo: 'S' + id, nome: 'P' + id, gtin: '789000000' + String(id).padStart(4, '0'), estoque: { saldoVirtualTotal: 5, localizacao: 'A-01' } }, m || {}), ean = (id) => prod(id).gtin;
const lista = (ids) => ({ status: 200, corpo: { data: ids.map((id) => ({ id, codigo: 'S' + id })) } }), ate = (n, de) => Array.from({ length: n }, (_, i) => (de || 1) + i), um = (p) => ({ status: 200, corpo: { data: p } }), NADA = { status: 200, corpo: { data: [] } }, NAO = { status: 404, corpo: {} };
const pagina = (p) => Number((/pagina=(\d+)/.exec(p) || [])[1]), id = (p) => Number((/^\/produtos\/(\d+)$/.exec(p) || [])[1]);

(async () => {
  /* ═══ A ═══ nas duas que respondem estoque e localização */
  for (const pasta of ['estoque', 'estoque-girassol']) {
    let det = (n) => um(prod(n)), busca = () => NADA; const w = mundo(pasta, async (p) => (id(p) ? det(id(p)) : busca(p))), loc = (r) => (r.ok ? w.M.formatarProduto(r.produto).localizacao : r.indisponivel ? 'não respondeu' : r.erro);
    busca = (p) => (/codigo=S7$/i.test(p) ? lista([7]) : NADA); assert.strictEqual(loc(await w.M.resolverProduto('SKU', ' s7 ')), 'A-01');
    /* o caso da ficha: forçar relê; 12 minutos depois e 404, não existe mais (devolvia a A-01) */
    det = (n) => um(prod(n, { estoque: { localizacao: 'B-02' } })); w.pedidos.length = 0;
    assert.deepStrictEqual([loc(await w.M.resolverProduto('EAN', ean(7))), w.pedidos], ['A-01', []], 'dentro da validade, sem forçar: o que está na memória');
    assert.deepStrictEqual([loc(await w.M.resolverProduto('EAN', ean(7), true)), w.pedidos], ['B-02', ['/produtos/7']], '⚠️ forçar relê também pelo código de barras');
    w.t += 11 * 60000; det = (n) => um(prod(n, { estoque: { localizacao: 'C-03' } })); assert.strictEqual(loc(await w.M.resolverProduto('EAN', ean(7))), 'C-03', 'venceu: relê');
    w.t += 12 * 60000; det = () => NAO; busca = () => NAO; assert.deepStrictEqual([loc(await w.M.resolverProduto('EAN', ean(7))), w.M.getCacheStatus().eansIndexados, w.M.getCacheStatus().skusIndexados], ['Produto não encontrado', 0, 0], '⚠️ 404: sai do índice, e o velho não volta'); w.pedidos.length = 0;
    await w.M.resolverProduto('SKU', 'S7'); assert.deepStrictEqual(w.pedidos, ['/produtos?codigo=S7'], 'o vínculo saiu: não pede mais o detalhe dele');
    /* o Bling que não respondeu: é "não respondeu", e o vínculo fica */
    for (const [nome, ruim] of [['500', { status: 500, corpo: {} }], ['429', { status: 429, corpo: {} }], ['403', { status: 403, corpo: {} }], ['200 sem o produto', { status: 200, corpo: {} }], ['200 ilegível', { status: 200 }], ['outro produto', um(prod(99))]]) for (const forcar of [false, true]) for (const tipo of ['EAN', 'SKU']) {
      det = (n) => um(prod(n)); busca = (p) => (/codigo=S7$/.test(p) ? lista([7]) : NADA); await w.M.resolverProduto('SKU', 'S7', true); w.t += forcar ? 0 : 11 * 60000; det = () => ruim; const r = await w.M.resolverProduto(tipo, tipo === 'EAN' ? ean(7) : 'S7', forcar);
      assert.deepStrictEqual([r.ok, r.indisponivel, /O Bling não respondeu agora/.test(r.erro), w.M.getCacheStatus().eansIndexados], [false, true, true, 1], pasta + ' · ' + nome + (forcar ? ' forçando ' : ' vencido ') + tipo + ': ' + JSON.stringify(r).slice(0, 120)); }
    /* a consulta por EAN que falha também é "não respondeu"; o parâmetro que o Bling recusa (400) não é */
    det = () => NAO; busca = (p) => (/gtin=/.test(p) ? { status: 503, corpo: {} } : NADA); assert.strictEqual(loc(await w.M.resolverProduto('EAN', '7891111111111')), 'não respondeu'); busca = (p) => (/codigoBarras=/.test(p) ? { status: 400, corpo: {} } : NADA); assert.strictEqual(loc(await w.M.resolverProduto('EAN', '7891111111111')), 'Produto não encontrado');
    /* o EAN mudou de dono: o antigo não responde mais por ele; e o detalhe é pedido uma vez só por busca */
    det = (n) => um(prod(n)); busca = (p) => (/codigo=S8$/.test(p) ? lista([8]) : NADA); await w.M.resolverProduto('SKU', 'S8'); det = (n) => um(prod(n, { gtin: '7892222222222' })); busca = () => lista([8]); w.pedidos.length = 0;
    assert.deepStrictEqual([loc(await w.M.resolverProduto('EAN', ean(8), true)), w.pedidos.filter((p) => p === '/produtos/8').length], ['Produto não encontrado', 1]); assert.strictEqual(loc(await w.M.resolverProduto('EAN', '7892222222222')), 'A-01');
    /* código curto (não entra no índice de EAN) acha pela memória, só dentro da validade e sem forçar */
    det = (n) => um(prod(n, { gtin: '1234' })); busca = (p) => (/codigo=S9$/.test(p) ? lista([9]) : NADA); await w.M.resolverProduto('SKU', 'S9'); assert.strictEqual(loc(await w.M.resolverProduto('EAN', '1234')), 'A-01'); assert.strictEqual(loc(await w.M.resolverProduto('EAN', '1234', true)), 'Produto não encontrado'); w.t += 11 * 60000; assert.strictEqual(loc(await w.M.resolverProduto('EAN', '1234')), 'Produto não encontrado');
    assert.deepStrictEqual([await w.M.resolverProduto('EAN', ' '), w.M.traduzirErroBling('Invalid refresh token')], [{ ok: false, erro: 'Código não informado' }, 'Token inválido. Reautorize em /' + pasta + '/auth/bling.']);
    /* login vencido no meio: renova uma vez e refaz; e a localização salva vale na busca seguinte */
    let vez = 0; det = (n) => (vez++ ? um(prod(n)) : { status: 401, corpo: {} }); busca = (p) => (/codigo=S3$/.test(p) ? lista([3]) : NADA); const r3 = await w.M.resolverProduto('SKU', 'S3'); assert.deepStrictEqual([r3.ok, w.renovou], [true, 1]);
    det = () => ({ status: 200, corpo: {} }); assert.strictEqual((await w.M.atualizarLocalizacao(r3.produto, 'Z-9')).ok, true); assert.strictEqual(loc(await w.M.resolverProduto('SKU', 'S3')), 'Z-9'); det = () => ({ status: 400, corpo: { error: { description: 'não pode' } } }); assert.deepStrictEqual(await w.M.atualizarLocalizacao(r3.produto, 'Y'), { ok: false, erro: 'não pode' });
  }

  /* outro login no Bling: as três jogam o índice fora antes de carregar de novo */
  for (const pasta of ['estoque', 'estoque-girassol', 'fragil']) assert.ok(/gerarTokenInicial\(code\);\s*blingProdutos\.invalidarIndice\(\);/.test(fs.readFileSync(path.join(raiz, pasta, 'index.js'), 'utf8')), pasta);

  /* ═══ B ═══ nas três */
  for (const [pasta, f] of [['estoque', 'a'], ['estoque-girassol', 'b'], ['fragil', 'c']]) {
    const arq = path.join(dir, f + '.json'), noDisco = () => JSON.parse(fs.readFileSync(arq, 'utf8')); fs.rmSync(arq, { force: true });
    let ids = [1, 2, 3], w = mundo(pasta, async (p) => (id(p) ? um(prod(id(p))) : lista(ids))); const listas = () => w.pedidos.filter((p) => /pagina=/.test(p)), dets = () => w.pedidos.filter(id).map(id);
    const p1 = w.M.carregarIndiceListagem(), p2 = w.M.carregarIndiceListagem(); assert.strictEqual(p1, p2, 'a carga pedida no meio de outra é a mesma'); await p1; await vira(); assert.deepStrictEqual([listas().length, dets(), Object.keys(noDisco().verificados), w.relogios.map((x) => [x.nome, x.ms])], [1, [1, 2, 3], ['1', '2', '3'], [[pasta + '.produtos-novos', 300000]]], pasta);
    await w.M.carregarIndiceListagem(); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([listas().length, dets().length, w.relogios.length], [3, 3, 1], '⚠️ ' + pasta + ': três cargas, um relógio só'); w.pedidos.length = 0;
    /* o ciclo: uma consulta, e o produto novo entra */
    ids = [1, 2, 3, 4]; await w.relogios[0].f(); assert.deepStrictEqual([w.pedidos, w.M.getCacheStatus().skusIndexados], [['/produtos?pagina=1&limite=100'], 4]); w.pedidos.length = 0;
    /* a conta trocada, e a carga dela: continua um relógio só, lendo a conta nova; antes da carga, o relógio não pergunta nada */
    w.M.invalidarIndice(); assert.ok(!fs.existsSync(arq)); await w.relogios[0].f(); assert.deepStrictEqual(w.pedidos, []); ids = [50]; await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([w.relogios.length, w.M.getCacheStatus().skusIndexados, Object.keys(noDisco().verificados)], [1, 1, ['50']]);
    /* sem login não pergunta nada; e com o serviço saindo a volta dos EANs guarda o que leu e para */
    w = mundo(pasta, async () => NADA); w.semToken = true; await w.M.carregarIndiceListagem(); assert.deepStrictEqual([w.pedidos, w.relogios], [[], []]);
    fs.rmSync(arq, { force: true }); w = mundo(pasta, async (p) => { if (id(p) === 2) w.fundo.marcarEncerrando(); return id(p) ? um(prod(id(p))) : lista([1, 2, 3]); }); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([w.pedidos.filter(id).map(id), Object.keys(noDisco().verificados), w.M.getCacheStatus().eansCarregados], [[1, 2], ['1', '2'], false]);

    /* ═══ C ═══ a resposta da conta A chega com a B já carregada */
    fs.rmSync(arq, { force: true }); let soltaDet, soltaLista, conta = 'A';
    w = mundo(pasta, async (p) => { const de = conta; if (de === 'A') { if (id(p)) return new Promise((s) => { soltaDet = () => s(um(prod(id(p), { nome: 'da A' }))); }); return lista([1]); } return id(p) ? um(prod(id(p), { nome: 'da B' })) : lista([21]); });
    await w.M.carregarIndiceListagem(); await vira(); assert.ok(soltaDet, 'o detalhe da A está em trânsito'); conta = 'B'; w.M.invalidarIndice(); await w.M.carregarIndiceListagem(); await vira(); const antes = JSON.stringify([w.M.getCacheStatus(), noDisco().eans]); soltaDet(); await vira();
    assert.deepStrictEqual([JSON.stringify([w.M.getCacheStatus(), noDisco().eans]), Object.values(noDisco().eans)], [antes, ['21']], '⚠️ ' + pasta + ': a resposta da conta A mexeu no índice da B'); if (pasta === 'fragil') assert.deepStrictEqual(w.M.buscar('da A').resultados, []);
    /* e a página da lista da A, idem: a carga dela para, sem poda, sem relógio a mais e sem detalhe */
    fs.rmSync(arq, { force: true }); conta = 'A'; w = mundo(pasta, async (p) => { if (conta === 'A') return new Promise((s) => { soltaLista = () => s(lista(ate(100))); }); return id(p) ? um(prod(id(p))) : lista([21]); });
    const pA = w.M.carregarIndiceListagem(); await vira(); conta = 'B'; w.M.invalidarIndice(); const pB = w.M.carregarIndiceListagem(); assert.notStrictEqual(pA, pB, 'a carga da conta nova não é a da antiga'); await pB; await vira(); w.pedidos.length = 0; soltaLista(); await pA; await vira(); assert.deepStrictEqual([w.M.getCacheStatus().skusIndexados, w.pedidos, w.relogios.length], [1, [], 1], pasta);
    if (pasta !== 'fragil') { let solta; w = mundo(pasta, async (p) => (id(p) ? new Promise((s) => { solta = () => s(um(prod(id(p)))); }) : lista([7]))); const b = w.M.resolverProduto('SKU', 'S7'); await vira(); w.M.invalidarIndice(); solta(); const r = await b; assert.deepStrictEqual([r.ok, r.indisponivel, /conta do Bling foi trocada/.test(r.erro), w.M.getCacheStatus().detalhesEmCache], [false, true, true, 0], 'quem buscava não recebe o produto da conta antiga'); }

    /* ═══ D ═══ 250 produtos no índice; a 2ª página vem ilegível */
    const eans = Object.fromEntries(ate(250).map((n) => [ean(n), String(n)])), cheio = () => fs.writeFileSync(arq, JSON.stringify({ salvo_em: 'x', eans, verificados: Object.fromEntries(ate(250).map((n) => [n, real.now()])), produtos: pasta === 'fragil' ? Object.fromEntries(ate(250).map((n) => [n, { id: n, codigo: 'S' + n, nome: 'P' + n, gtin: ean(n) }])) : {} })), pag = (n) => lista(ate(n < 3 ? 100 : 50, (n - 1) * 100 + 1));
    for (const [nome, ruim, motivo] of [['ilegível', { status: 200 }, 'resposta ilegível'], ['sem a lista', { status: 200, corpo: { data: {} } }, 'resposta sem a lista'], ['corpo vazio', { status: 200, corpo: {} }, 'resposta sem a lista'], ['500', { status: 500, corpo: {} }, 'HTTP 500'], ['sem rede', null, 'caiu']]) {
      cheio(); let falha = true; w = mundo(pasta, async (p) => { if (id(p)) return um(prod(id(p))); if (pagina(p) === 2 && falha) { if (!ruim) throw new Error('caiu'); return ruim; } return pag(pagina(p)); });
      await w.M.carregarIndiceListagem(); await vira(); const s = w.M.getCacheStatus();
      assert.deepStrictEqual([Object.keys(noDisco().verificados).length, s.eansIndexados, s.skusIndexados, s.listagemParou.pagina, s.listagemParou.motivo, w.pedidos.map(pagina)], [250, 250, 100, 2, motivo, [1, 2, 2, 2]], '⚠️ ' + pasta + ' · ' + nome + ': a página ruim apagou o índice (ou contou como fim da lista)'); assert.ok(w.log.some((l) => /a lista parou na página 2 \(/.test(l)));
      /* 5 minutos depois continua da página 2, e nenhum detalhe já lido é pedido de novo */
      falha = false; w.pedidos.length = 0; await w.relogios[0].f(); await vira(); assert.deepStrictEqual([w.pedidos.map((p) => pagina(p) || p), w.M.getCacheStatus().listagemParou, w.M.getCacheStatus().skusIndexados, Object.keys(noDisco().verificados).length], [[2, 3], null, 250, 250], pasta + ' · ' + nome);
    }
    /* falhou só uma vez: a mesma carga segue, inteira */
    cheio(); let vez = 0; w = mundo(pasta, async (p) => (pagina(p) === 2 && !vez++ ? { status: 200 } : pag(pagina(p)))); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([w.pedidos.map(pagina), w.M.getCacheStatus().listagemParou], [[1, 2, 2, 3], null]);

    /* ═══ E ═══ a lista inteira tira o apagado; a que continuou do meio, não; a que falhou já na 1ª e recomeçou, tira */
    const semOs = (n) => (n < 3 ? pag(n) : lista(ate(40, 201))); cheio(); w = mundo(pasta, async (p) => semOs(pagina(p))); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([w.M.getCacheStatus().eansIndexados, Object.keys(noDisco().verificados).length], [240, 240]);
    for (const [onde, fica] of [[2, 250], [1, 240]]) { cheio(); let f1 = true; w = mundo(pasta, async (p) => (pagina(p) === onde && f1 ? { status: 500, corpo: {} } : semOs(pagina(p)))); await w.M.carregarIndiceListagem(); await vira(); f1 = false; await w.relogios[0].f(); await vira(); assert.strictEqual(w.M.getCacheStatus().eansIndexados, fica, pasta + ' página ' + onde); }
    /* revisão do vencido: 404 tira, 500 mantém */
    for (const [st, fica] of [[404, 1], [500, 2]]) { fs.writeFileSync(arq, JSON.stringify({ eans: { [ean(1)]: '1', [ean(2)]: '2' }, verificados: { 1: real.now(), 2: real.now() - 60 * 86400000 } })); w = mundo(pasta, async (p) => (id(p) ? { status: st, corpo: {} } : lista([1, 2]))); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual([w.pedidos.filter(id).map(id), Object.keys(noDisco().verificados).length], [[2], fica], pasta + ' HTTP ' + st); }
    /* o EAN trocado no Bling: na revisão, o antigo sai */
    fs.writeFileSync(arq, JSON.stringify({ eans: { 7893333333333: '2' }, verificados: { 2: real.now() - 60 * 86400000 } })); w = mundo(pasta, async (p) => (id(p) ? um(prod(2)) : lista([2]))); await w.M.carregarIndiceListagem(); await vira(); assert.deepStrictEqual(Object.keys(noDisco().eans), [ean(2)]);
  }
  /* o Frágil mostra o que estava no disco sem perguntar ao Bling, e guarda o enxuto do que leu */
  {
    fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ eans: { [ean(1)]: '1' }, verificados: { 1: real.now() }, produtos: { 1: { id: 1, codigo: 'S1', nome: 'Lixa 7 pol', gtin: ean(1), imagem: 'https://x.com/i.jpg' } } }));
    const w = mundo('fragil', async (p) => (id(p) ? um(prod(id(p), { nome: 'Disco' })) : lista([1, 2]))); await w.M.carregarIndiceListagem(); await vira(); w.t += 86400000;
    assert.deepStrictEqual([w.pedidos.filter(id).map(id), w.M.buscar('lixa').resultados, w.M.buscar(ean(2)).resultados.map((x) => x.nome), w.M.buscar('S').resultados.map((x) => x.codigo), w.M.buscar('').total, JSON.parse(fs.readFileSync(path.join(dir, 'c.json'), 'utf8')).produtos[2].nome], [[2], [{ id: 1, nome: 'Lixa 7 pol', codigo: 'S1', imagem: 'https://x.com/i.jpg', ean: ean(1) }], ['Disco'], ['S1', 'S2'], 0, 'Disco']);
  }
  console.log = real.log; console.warn = real.warn; console.error = real.err; global.setTimeout = real.st; Date.now = real.now; fim = true; process.exitCode = 0;
  console.log('ok — o índice de produtos das três ferramentas: forçar e validade valem no código de barras, 404 tira e "não respondeu" é dito; um relógio só; a conta antiga não entra na nova; página ruim não apaga nada e a carga continua dali');
  process.exit(0);
})().catch((e) => { console.log = real.log; console.error = real.err; fim = true; console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
