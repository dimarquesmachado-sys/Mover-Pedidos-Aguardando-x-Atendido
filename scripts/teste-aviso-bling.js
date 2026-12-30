'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   O BLING AVISA NA HORA (30/12/2026) — o dono: "tinha q ter algo imediato pra alterações, SKU, EAN principalmente … mas ficar consultando minuto a minuto consome cota aí lasca tudo de vez".
   lib/checkout/aviso-bling com as peças de PRODUÇÃO (produtos, catálogo, produtos novos, contagem do galpão) por HTTP de verdade; só o Bling e o relógio são falsos.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const A = require('../lib/checkout/aviso-bling');
const SEGREDO = 'segredo-de-teste-do-aplicativo-1', OUTRO = 'segredo-de-teste-do-fiscal-00002';
const EAN1 = '7898680302681', EAN2 = '7898680302698';

function montar(empresa, opc) {
  const o = opc || {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aviso-bling-')), IDX = path.join(dir, 'idx.json');
  const readJson = (f, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return v; } }, writeJson = (f, x) => fs.writeFileSync(f, JSON.stringify(x));
  const lerIndiceEan = () => readJson(IDX, {});
  const CAT = { 1: { id: 1, codigo: 'L060-GOLD', nome: 'Lustre dourado', gtin: EAN1, situacao: 'A', formato: 'S' }, 2: { id: 2, codigo: 'L060-PRETO', nome: 'Lustre preto', gtin: EAN1, situacao: 'A', formato: 'S' }, 3: { id: 3, codigo: 'SO-NO-BLING', nome: 'Não contado', gtin: '7890000000033', situacao: 'A', formato: 'S' } };
  const g = { dir, CAT, chamadas: [], fora: false, relogio: Date.parse('2026-12-30T13:00:00Z'), dormiu: [] };
  const blingGet = async (u) => {
    g.chamadas.push(u);
    if (g.fora) return { ok: false, status: 503 };
    const det = u.match(/^\/produtos\/(\d+)$/);
    if (det) return CAT[det[1]] ? { ok: true, data: { data: JSON.parse(JSON.stringify(CAT[det[1]])) } } : { ok: false, status: 404 };
    return { ok: true, data: { data: /pagina=1&/.test(u) ? Object.values(CAT).map((p) => ({ id: p.id, codigo: p.codigo, situacao: p.situacao })) : [] } };
  };
  const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: dir } });
  const dorme = async (ms) => { g.dormiu.push(ms); g.relogio += ms; }, agora = () => g.relogio;
  const NOVOS = require('../lib/checkout/produtos-novos-indice');
  NOVOS.registrar(empresa, { blingGet, lerIndiceEan, salvarNoIndiceEan: P.salvarNoIndiceEan, produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, CACHE_DIR: dir, agora, dorme, pausaMs: 0 });
  g.passadas = 0;
  const novos = async (op) => { g.passadas++; if (g.ocupada > 0) { g.ocupada--; return null; } return NOVOS.tocar(empresa, op); };
  A.registrar(empresa, Object.assign({ produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, salvarNoIndiceEan: P.salvarNoIndiceEan, lerIndiceEan, primeiroEan: P.primeiroEan, CACHE_DIR: dir, agora, dorme }, o.novosDeVerdade ? {} : { novos }, o.segredosDaEmpresa ? {} : { segredos: () => [SEGREDO, OUTRO] }));
  g.P = P; g.lerIndiceEan = lerIndiceEan; g.E = require('../lib/galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  g.conta = (endereco, id, qtd) => { const r = g.E.definir({ endereco, sku: CAT[id].codigo, qtd, quem: 'Lucas', produto: { id: String(id), nome: CAT[id].nome, ean: CAT[id].gtin } }); assert.ok(r.ok, JSON.stringify(r)); };
  g.contado = () => g.E.resumo().produtos.map((p) => p.sku + ':' + p.total + ':' + p.ean).sort();
  g.empresa = empresa;
  return g;
}
const aviso = (event, id, mais) => JSON.stringify(Object.assign({ eventId: 'e' + Math.random(), date: '2026-12-30T10:00:00Z', version: 'v1', event, companyId: 'c', data: { id } }, mais));
const assinar = (corpo, s) => 'sha256=' + crypto.createHmac('sha256', s || SEGREDO).update(corpo).digest('hex');

(async () => {
  let g = montar('good');
  const srv = http.createServer((req, res) => A.rota(g.empresa)(req, res)); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const mandar = (corpo, assinatura, metodo) => new Promise((ok, ruim) => {
    const r = http.request({ host: '127.0.0.1', port: srv.address().port, method: metodo || 'POST', headers: assinatura ? { 'X-Bling-Signature-256': assinatura } : {} }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => ok({ status: res.statusCode, t })); });
    r.on('error', ruim); if (corpo) r.write(corpo); r.end();
  });
  const avisar = async (event, id) => { const c = aviso(event, id), r = await mandar(c, assinar(c)); assert.strictEqual(r.status, 200, r.t); await A.parado(g.empresa); };

  /* 1. quem não prova que é o Bling não faz nada */
  { const c = aviso('product.updated', 2);
    for (const [nome, ass] of [['sem assinatura', ''], ['a de outro segredo', assinar(c, 'x'.repeat(32))], ['a de outro corpo', assinar(c + ' ')], ['sem o sha256=', assinar(c).slice(7)], ['pela metade', assinar(c).slice(0, 40)]]) assert.strictEqual((await mandar(c, ass)).status, 401, nome);
    await A.parado('good'); assert.deepStrictEqual([g.chamadas.length, A.estado('good').recusados, A.estado('good').recebidos], [0, 5, 0], 'recusado: nenhuma chamada ao Bling');
    assert.strictEqual((await mandar('', '', 'GET')).status, 405); assert.strictEqual((await mandar('x'.repeat(1100000), 'x')).status, 413, 'corpo enorme');
    assert.strictEqual(A.receber('empresa-que-nao-ha', c, assinar(c)).status, 404); }
  /* e sem client secret no Render ninguém passa — nem com a assinatura do segredo vazio */
  { const guardado = {}; for (const n of ['GOOD_BLING_CLIENT_SECRET', 'GOOD_NF_BLING_CLIENT_SECRET', 'BLING_CLIENT_SECRET']) { guardado[n] = process.env[n]; delete process.env[n]; }
    g = montar('good', { segredosDaEmpresa: true }); const c = aviso('product.updated', 2);
    assert.strictEqual((await mandar(c, assinar(c, ' ').replace(/.*/, 'sha256=' + crypto.createHmac('sha256', '').update(c).digest('hex')))).status, 401, 'sem chave configurada'); assert.strictEqual(A.estado('good').chaves, false);
    process.env.BLING_CLIENT_SECRET = 'a'.repeat(24); assert.strictEqual((await mandar(c, assinar(c, 'a'.repeat(24)))).status, 401, 'a chave da Girassol não vale na GOOD');
    process.env.GOOD_NF_BLING_CLIENT_SECRET = 'b'.repeat(24); assert.strictEqual((await mandar(c, assinar(c, 'b'.repeat(24)))).status, 200, 'o aplicativo fiscal da GOOD vale'); assert.strictEqual(A.estado('good').chaves, true);
    assert.deepStrictEqual(A.segredosDe('girassol'), ['a'.repeat(24)], 'a Girassol, sem prefixo'); assert.ok(!/aaaa|bbbb/.test(JSON.stringify(A.estado('good'))), 'o estado não leva segredo');
    await A.parado('good'); for (const n of Object.keys(guardado)) if (guardado[n] === undefined) delete process.env[n]; else process.env[n] = guardado[n]; }
  console.log('ok  só o Bling, com a assinatura dele, é ouvido');

  /* 2. o EAN corrigido: o aviso chega e a contagem, o índice e a memória já são os de agora — com UMA leitura */
  g = montar('good'); g.conta('D-06-02-02-01', 2, 20); g.conta('C-13-02-01-01', 1, 100); await g.P.produtoDetalhe('2'); g.P.salvarNoIndiceEan(g.CAT[1]); g.P.salvarNoIndiceEan(g.CAT[2]);
  g.CAT[2].gtin = EAN2; g.chamadas.length = 0; await avisar('product.updated', 2);
  assert.deepStrictEqual(g.contado(), ['L060-GOLD:100:' + EAN1, 'L060-PRETO:20:' + EAN2], 'o EAN de agora, a quantidade igual');
  assert.deepStrictEqual([g.chamadas, g.passadas], [['/produtos/2'], 0], 'uma leitura, nenhuma passada');
  assert.deepStrictEqual([g.lerIndiceEan()[EAN2].sku, (await g.P.produtoDetalhe('2')).gtin], ['L060-PRETO', EAN2]);
  /* vários avisos do mesmo salvar: uma leitura só; e outro recurso, a exclusão e o que não se entende são aceitos e ignorados */
  g.chamadas.length = 0; for (let i = 0; i < 4; i++) { const c = aviso('product.updated', 2); assert.strictEqual(A.receber('good', c, assinar(c)).status, 200); } await A.parado('good');
  assert.deepStrictEqual(g.chamadas, ['/produtos/2'], 'quatro avisos do mesmo salvar, uma leitura'); g.chamadas.length = 0;
  for (const c of [aviso('stock.updated', 2), aviso('product.deleted', 999), aviso('product_supplier.updated', 2), aviso('product.updated', null), aviso('product.updated', '2/../3'), 'não é json', '[]', 'null']) assert.strictEqual((await mandar(c, assinar(c))).status, 200, c);
  await A.parado('good'); assert.strictEqual(g.chamadas.length, 0, 'nada disso é lido');
  console.log('ok  o EAN corrigido chega na hora, com uma leitura');

  /* 3. o SKU trocado: a contagem passa pro código novo sem esperar os 10 minutos */
  g.CAT[2].codigo = 'L060-PRETO-NOVO'; await avisar('product.updated', 2);
  assert.deepStrictEqual([g.contado(), g.passadas], [['L060-GOLD:100:' + EAN1, 'L060-PRETO-NOVO:20:' + EAN2], 1], 'o código novo, com as mesmas peças');
  /* o produto novo entra na busca; a passada que já estava rodando é pedida de novo */
  g.CAT[9] = { id: 9, codigo: 'NOVIDADE', nome: 'Produto novo', gtin: '7890000000099', situacao: 'A', formato: 'S' }; g.ocupada = 1; await avisar('product.created', 9);
  assert.strictEqual(g.lerIndiceEan()['7890000000099'].sku, 'NOVIDADE', 'o produto novo'); assert.strictEqual(g.passadas, 3, 'ocupada: mais uma vez');
  assert.ok(g.dormiu.some((ms) => ms > 3000), 'uma passada por minuto');
  /* o que não está contado e já está na busca não gasta nada agora — e o próximo bipe lê o de agora */
  await g.P.produtoDetalhe('3'); g.CAT[3].gtin = '7890000000034'; g.chamadas.length = 0; await avisar('product.updated', 3);
  assert.deepStrictEqual([g.chamadas.length, g.passadas], [0, 3], 'não contado: nenhuma chamada'); assert.strictEqual((await g.P.produtoDetalhe('3')).gtin, '7890000000034');
  console.log('ok  o SKU trocado e o produto novo, na hora; o não contado, sem gastar');

  /* 4. o Bling fora do ar: tenta de novo e para; volta a funcionar no próximo aviso */
  g.fora = true; g.chamadas.length = 0; await avisar('product.updated', 2);
  { const n = g.chamadas.filter((u) => u === '/produtos/2').length; assert.ok(n >= 3 && n <= 6, 'três tentativas (cada uma insiste duas vezes): ' + n); }
  g.fora = false; g.CAT[2].gtin = '7890000000022'; await avisar('product.updated', 2); assert.ok(g.contado().includes('L060-PRETO-NOVO:20:7890000000022'));
  /* (Codex #2577) a variação que vem só com o atributo não perde o nome do pai na busca — e o atributo trocado é o de agora; o nome inteiro (o pai renomeado) vale como veio */
  { const doIndice = () => Object.values(g.lerIndiceEan()).filter((x) => String(x.id) === '7').map((x) => x.nome), poe = (nome) => { g.CAT[7] = { id: 7, codigo: 'V7', nome, gtin: '7890000000077', situacao: 'A', formato: 'S', variacao: { nome: 'x', produtoPai: { id: 70 } } }; };
    g.P.salvarNoIndiceEan({ id: 8, codigo: 'V8', nome: 'Outro produto COR:azul', gtin: '7890000000070', situacao: 'A', formato: 'S' });
    poe('Lustre 060 COR:preto'); g.conta('A-01-01-01-01', 7, 3); g.P.salvarNoIndiceEan(g.CAT[7]);
    for (const [veio, fica] of [['COR:preto', 'Lustre 060 COR:preto'], ['Cor:Dourado; TAM:M', 'Lustre 060 Cor:Dourado; TAM:M'], ['Pendente 060 COR:preto', 'Pendente 060 COR:preto'], ['VOLTAGEM:110', 'VOLTAGEM:110']]) { poe(veio); await avisar('product.updated', 7); assert.deepStrictEqual(doIndice(), [fica], veio); }
    delete g.CAT[7].variacao; g.CAT[7].nome = 'COR:x'; g.P.salvarNoIndiceEan(Object.assign({}, g.CAT[7], { nome: 'Lustre 060 COR:x' })); await avisar('product.updated', 7); assert.deepStrictEqual(doIndice(), ['COR:x'], 'o que não é variação: o nome dele'); }
  /* o inativo não mexe em nada */
  g.CAT[2].situacao = 'I'; g.CAT[2].gtin = EAN2; await avisar('product.updated', 2); assert.ok(g.contado().includes('L060-PRETO-NOVO:20:7890000000022'), 'inativo: a contagem fica'); g.CAT[2].situacao = 'A';
  /* o aviso que chega enquanto o produto é lido vale: é lido de novo */
  { let uma = false; const le = g.P.produtoDetalhe; const c = aviso('product.updated', 2);
    A.registrar('good', { produtoDetalhe: async (id) => { const d = await le(id); if (!uma) { uma = true; g.CAT[2].gtin = EAN2; assert.strictEqual(A.receber('good', c, assinar(c)).status, 200); } return d; }, esquecerDetalhe: g.P.esquecerDetalhe, salvarNoIndiceEan: g.P.salvarNoIndiceEan, lerIndiceEan: g.lerIndiceEan, primeiroEan: g.P.primeiroEan, CACHE_DIR: g.dir, novos: async () => ({ ok: true }), segredos: () => [SEGREDO], agora: () => g.relogio, dorme: async (ms) => { g.relogio += ms; } });
    g.CAT[2].gtin = '7890000000023'; assert.strictEqual(A.receber('good', c, assinar(c)).status, 200); await A.parado('good');
    assert.ok(g.contado().includes('L060-PRETO-NOVO:20:' + EAN2), 'o último aviso ganha: ' + g.contado()); }
  /* reajuste em massa: o teto por hora segura as leituras */
  g = montar('good'); for (let i = 100; i < 100 + A.MAX_HORA + 30; i++) { g.CAT[i] = { id: i, codigo: 'M' + i, nome: 'm' + i, gtin: '', situacao: 'A', formato: 'S' }; }
  { g.conta('A-01-01-01-01', 100, 1); const arq = path.join(g.dir, 'galpao-estoque.json'), j = JSON.parse(fs.readFileSync(arq, 'utf8')), end = Object.keys(j.itens)[0], um = j.itens[end].M100; for (let i = 101; i < 100 + A.MAX_HORA + 30; i++) j.itens[end]['M' + i] = Object.assign({}, um, { sku: 'M' + i, id: String(i) }); fs.writeFileSync(arq, JSON.stringify(j));
    g.P.salvarNoIndiceEan(g.CAT[100]); g.chamadas.length = 0; for (let i = 100; i < 100 + A.MAX_HORA + 30; i++) { const c = aviso('product.updated', i); A.receber('good', c, assinar(c)); } await A.parado('good');
    const detalhes = () => g.chamadas.filter((u) => /^\/produtos\/\d+$/.test(u)).length;
    assert.deepStrictEqual([detalhes(), A.estado('good').lidos], [A.MAX_HORA, A.MAX_HORA], 'o teto da hora');
    { const antes = g.chamadas.length, c = aviso('product.created', 3); A.receber('good', c, assinar(c)); await A.parado('good'); assert.strictEqual(g.chamadas.length, antes, 'sem sobra: a passada nem começa'); }
    /* a hora virou: volta a ler */
    g.relogio += 3600001; { const c = aviso('product.updated', 100); A.receber('good', c, assinar(c)); await A.parado('good'); assert.ok(detalhes() > A.MAX_HORA, 'a hora seguinte'); } }
  /* (Codex #2577) o cadastro em massa: as leituras da passada adiantada entram no MESMO teto */
  g = montar('good'); g.conta('A-01-01-01-01', 1, 5); g.P.salvarNoIndiceEan(g.CAT[1]); g.chamadas.length = 0;
  for (let i = 0; i < 7; i++) await avisar('product.updated', 1);
  for (let volta = 0; volta < 12; volta++) { for (let i = 0; i < 40; i++) { const id = 1000 + volta * 40 + i; for (const k of Object.keys(g.CAT)) if (Number(k) > 1 && Number(k) < id - 60) delete g.CAT[k]; g.CAT[id] = { id, codigo: 'N' + id, nome: 'novo ' + id, gtin: '', situacao: 'A', formato: 'S' }; } const c = aviso('product.created', 1000 + volta * 40); A.receber('good', c, assinar(c)); await A.parado('good'); }
  { const n = g.chamadas.filter((u) => /^\/produtos\/\d+$/.test(u)).length; assert.ok(n > 100 && n <= A.MAX_HORA, 'cadastro em massa: ' + n); }
  console.log('ok  o Bling fora do ar, o aviso no meio da leitura e o reajuste em massa');

  /* 5. a cabeça das três empresas atende sem sessão, e a rota do lado segue trancada */
  { const { configCheckout } = require('../lib/checkout/config-empresa'), json = (res, s, c) => { res.s = s; res.c = c; };
    for (const emp of ['girassol', 'good', 'ambtotal']) {
      montar(emp); const cab = require('../lib/checkout/cabeca-routes').criar(emp, { json, lerChaveAdmin: () => '', blingGet: async () => ({ ok: false }), validarSessao: () => null, ehAdmin: () => false, manifest: () => ({}), lerConferidos: () => ({}), uiBuild: 't', rotasCatalogo: async () => false, rotasOperacao: async () => false });
      const s = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); cab(req, res, u, req.method, u.pathname).then((f) => { if (!res.writableEnded) { res.writeHead(res.s || (f ? 200 : 404)); res.end(); } }); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
      const vai = (fim, corpo, h) => new Promise((ok) => { const r = http.request({ host: '127.0.0.1', port: s.address().port, method: 'POST', path: '/' + configCheckout(emp).modulo + fim, headers: h || {} }, (res) => { res.resume(); res.on('end', () => ok(res.statusCode)); }); r.end(corpo); });
      const c = aviso('product.updated', 2), h = { 'X-Bling-Signature-256': assinar(c) };
      assert.deepStrictEqual([await vai('/bling-avisou', c, h), await vai('/bling-avisou', c), await vai('/bling-avisou/x', c, h), await vai('/buscar-produto', c, h)], [200, 401, 401, 401], emp); await A.parado(emp);
      assert.strictEqual(A.estado(emp).de_produto, 1, emp); s.close();
    } }
  /* 5b. (30/12) os três checkouts de VERDADE montam o aviso — o da AMBTotal se apresenta como "amb", e a rota dele atendia "ambtotal": 404. O teste acima registrava pelo id do contrato e não via */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'aviso-checkouts-')), saida = path.join(d, 'saida.json'), raiz = path.join(__dirname, '..');
    const codigo = "const A = require('./lib/checkout/aviso-bling'), s = {}; for (const m of ['amb-checkout-offline', 'good-checkout-offline', 'girassol-backup-offline/gbo-app']) require('./' + m); for (const e of ['ambtotal', 'amb', 'good', 'girassol', 'outra']) s[e] = !!A.estado(e); require('fs').writeFileSync(process.env.SAIDA_DO_TESTE, JSON.stringify(s)); process.exit(0);";
    const r = require('child_process').spawnSync(process.execPath, ['-e', codigo], { cwd: raiz, encoding: 'utf8', timeout: 60000, env: Object.assign({}, process.env, { SAIDA_DO_TESTE: saida, AMBBKP_CACHE_DIR: path.join(d, 'a'), GOODBKP_CACHE_DIR: path.join(d, 'g'), GIRABKP_CACHE_DIR: path.join(d, 'i') }) });
    assert.ok(fs.existsSync(saida), 'os checkouts não carregaram: ' + String(r.stderr).slice(-400));
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(saida, 'utf8')), { ambtotal: true, amb: true, good: true, girassol: true, outra: false }); }
  /* e, registrada como "amb", a passada dos produtos novos é pedida pelo nome com que ela se registrou lá */
  { const x = montar('amb', { novosDeVerdade: true }); x.P.salvarNoIndiceEan(x.CAT[1]); x.CAT[9] = { id: 9, codigo: 'NOVIDADE', nome: 'Produto novo', gtin: '7890000000099', situacao: 'A', formato: 'S' };
    const c = aviso('product.created', 9); assert.strictEqual(A.receber('ambtotal', c, assinar(c)).status, 200); await A.parado('ambtotal');
    assert.ok(x.lerIndiceEan()['7890000000099'], 'o produto novo da AMBTotal entrou'); }
  /* 6. e a saúde do sistema conta */
  { const s = await require('../lib/conector-leitura-consultas').criarSaude({ avisoBling: (id) => (id === 'good' ? A.estado('good') : null), shopeeEnvio: async () => ({}) })([{ id: 'good' }, { id: 'x' }]);
    assert.strictEqual(s.avisos_do_bling.por_empresa.good.recebidos, 1); assert.strictEqual(s.avisos_do_bling.por_empresa.x.disponivel, false); assert.ok(!JSON.stringify(s.avisos_do_bling).includes(SEGREDO)); }
  srv.close();
  console.log('ok  as três empresas, e a saúde do sistema conta os avisos');
  process.exit(0);   /* (a saúde carrega peças com relógio próprio) */
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
