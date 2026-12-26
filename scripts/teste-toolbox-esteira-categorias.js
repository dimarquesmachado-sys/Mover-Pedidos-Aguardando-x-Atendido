'use strict';
/* 25/12/2026 — Toolbox 2.1.42: a CATEGORIA escolhida na grade. O dono: "pq o categoria automática traz valores. mas se eu mudo pra categoria
   LIXAS, não" — e a Lixas tem o vínculo no Bling (MLB236755). O que não pode: dizer "não tem" quando não conseguiu ler, usar o código de outra
   categoria, ou sumir com a margem sem dizer o motivo. E a ORDEM das lojas que ele pediu. */
const assert = require('assert'); const fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const K = require('../toolbox-extensao/ct-esteira-categorias.js'), M = require('../toolbox-extensao/ct-esteira-ml.js'), BG = require('../toolbox-extensao/bg-margem.js'), S = require('../lib/checkout/categorias-ml-bling');
require('../toolbox-extensao/ct-esteira-margem.js');   /* quem escreve na célula mora aqui (no navegador, vem antes do ct-esteira-ml.js) */
const ROTA = require('../lib/checkout/rotas-margem-produto');
const ct = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8'), manifesto = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8'));
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const x = (id, loja, codigo, descricao) => ({ id: 9000 + Number(id), loja: { id: loja }, codigo, descricao, categoriaProduto: { id } });
const cheia = (n) => Array.from({ length: 100 }, (_, i) => x(5000 + n * 100 + i, 7, '1', 'c'));

(async () => {
  /* a busca */
  { const l = [{ id: '1', loja: '2', nome: 'Lixas', codigo: 'MLB236755' }, { id: '1', loja: '9', nome: 'Lixas', codigo: '' }, { id: '3', loja: '9', nome: 'Discos', codigo: '' }, { id: '4', loja: '2', nome: 'Discos', codigo: 'MLB4' },
      { id: '5', loja: '2', nome: 'Dupla', codigo: 'MLB5' }, { id: '5', loja: '2', nome: 'Dupla', codigo: 'MLB6' }, { id: '6', loja: '8', nome: 'Só na outra', codigo: 'MLB8' }, { id: '7', loja: '2', nome: 'Duas ML', codigo: 'MLB70' }, { id: '7', loja: '8', nome: 'Duas ML', codigo: 'MLB71' }];
    const v = (id, n) => K.esteiraAcharCategoriaML(l, '2', id, n);
    assert.deepStrictEqual([v(1), v('1', 'outro nome'), v(3, 'Discos'), v(4), v(5), v(6), v(7)], ['MLB236755', 'MLB236755', '', 'MLB4', '', 'MLB8', 'MLB70'], 'a categoria conhecida sem vínculo não pega o código de outra pelo nome; duas respostas = nenhuma');
    assert.deepStrictEqual([v(777, ' LIXAS '), v(null, 'lixas'), v(777, 'Dupla'), v(777, 'Nada'), v(777), v('', '')], ['MLB236755', 'MLB236755', '', '', '', ''], 'número que não é de categoria nenhuma: vale o nome'); }
  /* a leitura: a página do Bling, todas as folhas, uma vez só */
  const faz = (o) => { const q = { pag: [], serv: 0, t: 0 }; q.c = K.criarEsteiraCategorias({ idLoja: '2', agora: () => q.t, pagina: async (n) => { q.pag.push(n); return o.pagina(n); }, servidor: async () => { q.serv++; return typeof o.servidor === 'function' ? o.servidor() : o.servidor; } }); return q; };
  const SERV = { ok: true, dados: { categorias: [{ id: '77', loja: '2', nome: 'Lixas', codigo: 'MLB236755' }] } };
  { const q = faz({ pagina: (n) => ({ data: n === 1 ? cheia(1) : [x(77, 2, ' MLB236755 ', 'Lixas'), null, {}, x(0, 2, 'MLB1', 'z')] }) });
    assert.deepStrictEqual(await Promise.all([q.c.codigo(77), q.c.codigo('77', 'Lixas'), q.c.codigo(5100)]), ['MLB236755', 'MLB236755', '']); assert.deepStrictEqual([q.pag, q.serv, q.c.motivo()], [[1, 2], 0, ''], 'a página do Bling bastou'); }
  /* a página do Bling falha (ou não traz código nenhum do ML): o servidor cobre */
  for (const pagina of [() => { throw new Error('respondeu 404'); }, () => ({ error: 1 }), () => null, () => ({ data: [] }), () => ({ data: [x(77, 2, '55', 'Lixas')] }), (n) => { if (n === 2) throw new Error('respondeu 429'); return { data: cheia(1).concat([]) }; }, () => ({ data: cheia(1) })]) {
    const q = faz({ pagina, servidor: SERV }); assert.deepStrictEqual([await q.c.codigo(77), q.serv, q.c.motivo()], ['MLB236755', 1, '']); }
  /* nenhum dos dois: '' e o motivo dos dois; tenta de novo depois de 1 minuto */
  { let ruim = true; const q = faz({ pagina: () => { if (ruim) throw new Error('respondeu 403'); return { data: [x(77, 2, 'MLB1', 'L')] }; }, servidor: { ok: false, motivo: 'o servidor respondeu 500' } });
    assert.strictEqual(await q.c.codigo(77), ''); assert.strictEqual(q.c.motivo(), 'a página do Bling: respondeu 403; o nosso servidor: o servidor respondeu 500');
    ruim = false; q.t = 59000; assert.strictEqual(await q.c.codigo(77), ''); assert.strictEqual(q.pag.length, 1); q.t = 60001; assert.strictEqual(await q.c.codigo(77), 'MLB1'); assert.strictEqual(q.c.motivo(), ''); }
  { const q = faz({ pagina: () => ({}), servidor: () => { throw new Error('z'); } }); await q.c.codigo(1); assert.ok(/sem a lista; o nosso servidor: não respondeu$/.test(q.c.motivo())); }

  /* o servidor: a API oficial, inteira ou erro */
  { const pede = []; const bg = async (u) => { pede.push(u); return { ok: true, status: 200, data: { data: /pagina=1&/.test(u) ? cheia(1) : [x(77, 2, 'MLB236755', 'Lixas'), x(78, 2, 'X9', 'Sem'), { id: 1 }] } }; }; const op = { pausa: async () => {} };
    const r = await S.ler(bg, op); assert.ok(r.ok); assert.deepStrictEqual(r.categorias.slice(100), [{ id: '77', loja: '2', nome: 'Lixas', codigo: 'MLB236755' }, { id: '78', loja: '2', nome: 'Sem', codigo: '' }]);
    assert.deepStrictEqual(pede, ['/categorias/lojas?pagina=1&limite=100', '/categorias/lojas?pagina=2&limite=100']);
    for (const [f, rx] of [[async (u) => (/pagina=2/.test(u) ? { ok: false, status: 429 } : bg(u)), /respondeu 429/], [async () => ({ ok: false, status: 403 }), /sem a permissão de Categorias/], [async () => { throw new Error('x'); }, /não respondeu/], [async () => ({ ok: true, data: {} }), /sem a lista/], [undefined, /ainda não lê/], [async () => ({ ok: true, data: { data: cheia(1) } }), /demais/]]) { const e = await S.ler(f, op); assert.strictEqual(e.ok, false); assert.match(e.erro, rx); assert.strictEqual(e.categorias, undefined, 'nunca a lista pela metade'); }
    /* a guarda: 6 h a boa, 1 min a falha, uma leitura só ao mesmo tempo */
    let t = 0, n = 0, ok = true; const g = S.criarGuarda(() => t), b2 = async () => { n++; return ok ? { ok: true, data: { data: [] } } : { ok: false, status: 500 }; };
    await Promise.all([g(b2), g(b2)]); t = 6 * 3600000 - 1; await g(b2); assert.strictEqual(n, 1); await g(b2, true); assert.strictEqual(n, 2, 'o ?novo=1 lê de novo'); ok = false; t += 6 * 3600000; await g(b2); await g(b2); assert.strictEqual(n, 3); t += 60000; ok = true; assert.ok((await g(b2)).ok); assert.strictEqual(n, 4); }
  /* a rota, nas três empresas: só o admin, só GET */
  { const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste';
    for (const [emp, pre] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['ambtotal', '/amb-checkout-offline']]) {
      let n = 0; const rota = ROTA.criar({ EMPRESA: emp, PREFIXO: pre, json: (res, st, c) => { res.st = st; res.c = c; }, lerChaveAdmin: (r) => r.headers['x-admin-key'], validarSessao: () => null, deps: () => ({ blingGet: async () => { n++; return { ok: true, data: { data: [x(77, 2, 'MLB1', 'L')] } }; } }) });
      const ch = async (cab, m) => { const u = new URL('http://x' + pre + '/categorias-ml'), res = {}; const tratou = await rota({ headers: cab }, res, u.pathname, m || 'GET', u); return [tratou, res.st, res.c, n]; };
      assert.deepStrictEqual((await ch({})).slice(0, 2), [true, 404]); assert.strictEqual(n, 0, 'sem a chave nem consulta'); assert.strictEqual((await ch({ 'x-admin-key': 'chave-do-teste' }, 'POST'))[1], 405);
      assert.deepStrictEqual(await ch({ 'x-admin-key': 'chave-do-teste' }), [true, 200, { empresa: emp, ok: true, categorias: [{ id: '77', loja: '2', nome: 'L', codigo: 'MLB1' }] }, 1]);
      const u2 = new URL('http://x' + pre + '/categorias-ml-x'); assert.strictEqual(await rota({ headers: {} }, {}, u2.pathname, 'GET', u2), false); }
    if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes;
    assert.ok(/readJson, blingGet, comCustosManuais/.test(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8')), 'a fábrica entrega o blingGet da empresa'); }
  /* o fundo: a chave vai no cabeçalho, nunca no endereço nem na resposta */
  { let v = null; const amb = (cfg, r) => ({ ler: async () => cfg, fetch: async (u, o) => { v = [u, o.headers['X-Admin-Key']]; return r; }, ficha: () => ({ checkout: 'amb-checkout-offline' }) });
    const r = await BG.tbCategoriasPedir(amb({ tb_empresa: 'ambtotal', sceKey: 'segredo-x' }, { ok: true, status: 200, json: async () => SERV.dados && Object.assign({ ok: true }, SERV.dados) }));
    assert.deepStrictEqual(v, ['https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-checkout-offline/categorias-ml', 'segredo-x']); assert.ok(r.ok && r.dados.categorias.length === 1 && !JSON.stringify(r).includes('segredo-x'));
    assert.match((await BG.tbCategoriasPedir(amb({ tb_empresa: 'a', sceKey: 'k' }, { ok: false, status: 404 }))).motivo, /as categorias/); assert.match((await BG.tbCategoriasPedir(amb({ tb_empresa: 'a', sceKey: 'k', tb_servidor: 'http://ruim' }, {}))).motivo, /errados/);
    assert.match(fs.readFileSync(path.join(T, 'bg-margem.js'), 'utf8'), /msg\.tipo === 'TB_CATEGORIAS_ML' \? tbCategoriasPedir\(amb\) : msg/); }

  /* a célula diz qual dos dois foi */
  { const e = () => ({ a: {}, textContent: '', title: '', className: '', getAttribute(k) { return this.a[k]; }, setAttribute(k, v2) { this.a[k] = v2; } }); const c = e(), p = e(), cx = e(); cx.querySelector = (s) => (s === '.g-ml-c' ? c : p);
    M.esteiraMargemMLNaCelula(null, cx, 'A', { precoC: 30, precoP: 30, cat: 'Lixas', semCodigo: true, motivoCat: 'a página do Bling: respondeu 403' }, null); assert.strictEqual(c.textContent, 'MC ? não li o Bling'); assert.match(c.title, /não consegui ler as categorias do Bling — a página do Bling: respondeu 403/);
    M.esteiraMargemMLNaCelula(null, cx, 'A', { precoC: 30, precoP: 30, cat: 'Lixas', semCodigo: true }, null); assert.strictEqual(c.textContent, 'MC ? sem vínculo no ML'); assert.match(c.title, /"Lixas" não tem o código/); }
  { const el = () => ({ ev: {}, a: {}, value: '', getAttribute(k) { return this.a[k]; }, setAttribute(k, v2) { this.a[k] = String(v2); }, addEventListener(n, f) { this.ev[n] = f; } }), c = el(), p = el(), inp = el(), sel = el(), cx = el(); cx.a['data-mlr'] = '0'; cx.querySelector = (s) => ({ '.g-ml-c': c, '.g-ml-p': p, '.g-ml-cat': sel })[s]; inp.a['data-tipo'] = 'c'; cx.querySelectorAll = () => [inp];
    const linha = { sku: 'A', ml: { precoC: 30, precoP: 30, cat: '', catML: '' } }; let cod = '', mot = 'caiu';
    M.esteiraLigarColunaML({ querySelectorAll: () => [cx] }, { linhas: () => [linha], fila: () => ({ pedir() {} }), precoNum: Number, textoDaMargem: () => ({ texto: '', titulo: '', classe: '' }), codigoDaCategoria: async () => cod, motivoDaCategoria: () => mot, depois: () => 1, cancelar() {}, mudou() {} });
    const troca = async () => { sel.value = 'Lixas'; sel.ev.change(); for (let i = 0; i < 5; i++) await Promise.resolve(); return linha.ml.motivoCat; };
    assert.strictEqual(await troca(), 'caiu'); mot = ''; assert.strictEqual(await troca(), ''); mot = 'velho'; cod = 'MLB1'; assert.strictEqual(await troca(), '', 'achou: não fica motivo'); }

  /* o volume da embalagem, só em centímetros e com as três medidas; e o número aproximado leva o ≈ com o porquê */
  { const v = (l, a, p, u) => K.esteiraVolumeCm3({ largura: l, altura: a, profundidade: p, unidadeMedida: u }); assert.deepStrictEqual([v(21, 78, 32, 1), v('21', 78, 32, '1'), v(21, 78, 0, 1), v(-2, -3, 4, 1), v(1, 1, 1, 0), v(1, 1, 1), K.esteiraVolumeCm3(null)], [52416, 52416, null, null, null, null, null]);
    const H = 'https://x.y'; assert.ok(BG.tbMargemUrl(H, 'amb-checkout-offline', 'A', { magalu: 9 }, '', { peso_g: 5, cm3: 52416.2, nome: 'N' }).endsWith('&peso_g=5&cm3=52416&nome=N')); for (const r of [0, -1, 'x', null, 1e9]) assert.ok(!/cm3/.test(BG.tbMargemUrl(H, 'amb-checkout-offline', 'A', { magalu: 9 }, '', { cm3: r })));
    const CT = require('../toolbox-extensao/ct-esteira-margem.js'), CC = require('../toolbox-extensao/ct-esteira-calc.js'), x2 = { ok: true, preco: 30, mc: 5, mc_pct: 16.7, componentes: {}, partes: [] };
    const t2 = (a) => CT.esteiraTextoDaMargem('magalu', { ok: true, dados: { canais: { magalu: Object.assign({}, x2, a) } } }); assert.strictEqual(t2({}).texto, 'R$ 5,00 · 16,7%'); const q = t2({ aproximado: 'tarifa de R$ 5,00' }); assert.strictEqual(q.texto, '\u2248R$ 5,00 · 16,7%'); assert.match(q.titulo, /\u2248 tarifa de R\$ 5,00/); assert.ok(!/\u2248/.test(t2({}).titulo));
    assert.deepStrictEqual([CC.esteiraLinhasDaCalc({ canais: { magalu: Object.assign({ aproximado: 'nota' }, x2) } })[0].aviso, CC.esteiraLinhasDaCalc({ canais: { magalu: x2 } })[0].aviso], ['\u2248 nota', '']); }

  /* a ordem que o dono pediu, com os nomes do Bling dele; o que não está na lista vai pro fim */
  assert.deepStrictEqual(M.esteiraOrdemDasLojas(['OLIST', 'AMAZON', 'LEROY MERLIN', 'MADEIRA MADEIRA', 'MagaLu', 'MLIVRE', 'Loja X', 'SHEIN', 'SHOPEE', 'TikTok Shop']), ['MLIVRE', 'SHOPEE', 'TikTok Shop', 'MagaLu', 'AMAZON', 'MADEIRA MADEIRA', 'LEROY MERLIN', 'SHEIN', 'OLIST', 'Loja X']);
  assert.ok(/GRADE_MK_TODOS = esteiraOrdemDasLojas\(cacheLojas\.filter\(/.test(ct) && /\(gradeLojaML \? \[gradeLojaML\.texto\] : \[\]\)\.concat\(GRADE_MK_TODOS\)/.test(ct));
  assert.ok(/    _categorias = null;\n    gradeLojaML = /.test(ct), 'grade nova lê a lista de novo'); assert.ok(/motivoDaCategoria: function \(\) \{ return _categorias \? _categorias\.motivo\(\) : ''; \}/.test(ct));
  const js = manifesto.content_scripts.map((y) => y.js).find((l) => l.includes('ct-esteira.js')); assert.ok(js.indexOf('ct-esteira-categorias.js') >= 0 && js.indexOf('ct-esteira-categorias.js') < js.indexOf('ct-esteira.js'));
  _fim = true; console.log('✓ a categoria da grade: a lista inteira do Bling, o servidor de reserva, "não li" ≠ "não tem", e as lojas na ordem do dono');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
