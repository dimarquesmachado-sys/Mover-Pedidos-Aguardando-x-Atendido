'use strict';
/* 26/12/2026 — A SAÍDA DO GALPÃO FOI BIPADA NA EXPEDIÇÃO? A linha só do admin, no checkout e no dashboard. O caso: de 05/11 em diante só um dia teve
   bipe, e ninguém viu. O dono: "no meu checkout de admin ou no dashboard, uma mensagem dizendo se teve checkout expedição ou não".
   Código de PRODUÇÃO: a conta (expedicao-saida-dia), a pergunta de verdade à Expedição (expedicao-consulta, com a resposta no contrato dela), a rota,
   a peça da tela dentro do checkout e do dashboard montados, e a fábrica das rotas. Pedidos inventados. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const S = require('../lib/checkout/expedicao-saida-dia'), ROTA = require('../lib/checkout/rotas-expedicao-saida'), CONS = require('../lib/checkout/expedicao-consulta');
let fim = false; process.on('exit', (c) => { if (!fim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

const NOITE = Date.parse('2026-12-23T23:30:00Z'), MANHA = Date.parse('2026-12-23T14:00:00Z');   /* 20h30 e 11h de 23/12 em Brasília */
/* n pedidos conferidos às 15h (de Brasília) do dia; os ids seguem de `de` */
const conf = (dia, de, n, extra) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(de + i), Object.assign({ numero: 9000 + de + i, conferido_em: dia + 'T18:00:00Z', marketplace: 'magalu', cliente: 'NOME DO CLIENTE' }, extra)]));
const diz = (estado) => { const idas = []; return { idas, consultar: async (ids) => { idas.push(ids.slice()); return Object.fromEntries(ids.map((id) => [id, typeof estado === 'function' ? estado(Number(id)) : estado])); } }; };
const medir = (conferidos, estado, o) => { const c = typeof estado === 'object' ? estado : diz(estado); return S.medir(Object.assign({ conferidos, consultar: c.consultar, agora: NOITE }, o)); };

(async () => {
  /* ═══ 1) o que a linha diz ═══ */
  let r = await medir(conf('2026-12-22', 1, 102), 'desconhecido');
  assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída de ontem (22/12) NÃO foi bipada na Expedição: 102 pedidos conferidos no checkout, nenhum bipado.'], 'o caso do dono: ninguém abriu a Expedição (ela nunca viu os pedidos)');
  assert.deepStrictEqual([r.dias[0].conferidos, r.dias[0].bipados, r.dias[0].faltam, r.dias[0].faltando, r.dias[0].por_canal], [102, 0, 102, [], { magalu: 102 }], 'muitos: quantos por canal, sem a lista de números');
  assert.ok(!JSON.stringify(r).includes('CLIENTE'), 'nada do cliente sai');
  r = await medir(conf('2026-12-22', 1, 1), 'nao_expedido'); assert.strictEqual(r.texto, 'A saída de ontem (22/12) NÃO foi bipada na Expedição: 1 pedido conferido no checkout, nenhum bipado.');
  r = await medir(conf('2026-12-22', 1, 64), 'expedido'); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída de ontem (22/12) bipada na Expedição: 64 de 64 pedidos.']);
  r = await medir(conf('2026-12-22', 1, 64), (i) => (i <= 3 ? 'nao_expedido' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12): 61 de 64 pedidos bipados na Expedição. Faltam 3.']);
  assert.deepStrictEqual([r.dias[0].faltando, r.dias[0].por_canal], [['9001', '9002', '9003'].map((numero) => ({ numero, canal: 'magalu' })), { magalu: 3 }]);
  for (const n of [S.MAX_LISTA, S.MAX_LISTA + 1]) assert.strictEqual((await medir(conf('2026-12-22', 1, n, { marketplace: null }), 'nao_expedido')).dias[0].faltando.length, n > S.MAX_LISTA ? 0 : n);
  r = await medir(conf('2026-12-22', 1, 5), (i) => (i === 1 ? 'nao_expedido' : 'expedido')); assert.ok(/ Falta 1\.$/.test(r.texto), r.texto);
  /* bipou e o lote não fechou; ficou no galpão com problema; a Expedição não soube dizer de um */
  r = await medir(conf('2026-12-22', 1, 4), (i) => (i === 1 ? 'lote_aberto' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].bipados], ['alerta', 'Saída de ontem (22/12) bipada na Expedição: 4 de 4 pedidos. 1 está num lote que não foi fechado.', 4]);
  r = await medir(conf('2026-12-22', 1, 4), (i) => (i === 1 ? 'retido' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].faltam], ['alerta', 'Saída de ontem (22/12): 3 de 4 pedidos bipados na Expedição. 1 ficou no galpão com problema.', 0]);
  r = await medir(conf('2026-12-22', 1, 4), (i) => (i === 1 ? 'nao_sei' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].incertos], ['alerta', 'Saída de ontem (22/12): 3 de 4 pedidos bipados na Expedição. De 1 a Expedição não soube dizer.', 1]);
  /* "não sei" nunca vira "não bipou" */
  r = await medir(conf('2026-12-22', 1, 64), 'nao_sei'); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].faltam], ['nao_sei', 'Não consegui confirmar com a Expedição se a saída de ontem (22/12) foi bipada (64 pedidos). Tento de novo sozinho.', 0]);
  r = await medir(conf('2026-12-22', 1, 3), { consultar: async () => { throw new Error('caiu'); } }); assert.strictEqual(r.nivel, 'nao_sei', 'a consulta que estoura também é "não sei"');

  /* ═══ 2) que dia ═══ */
  const hoje = conf('2026-12-23', 500, 12), ontem = conf('2026-12-22', 1, 10);
  r = await medir(hoje, 'nao_expedido', { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].fechado], ['andando', 'Saída de hoje, até agora: 12 pedidos conferidos no checkout, 0 bipados na Expedição.', false], 'antes das 18h hoje não é cobrado');
  r = await medir(Object.assign({}, hoje, ontem), (i) => (i >= 500 ? 'nao_expedido' : 'expedido'), { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída de ontem (22/12) bipada na Expedição: 10 de 10 pedidos.'], 'de manhã a linha fala do último dia fechado');
  r = await medir(hoje, 'nao_expedido'); assert.ok(/^A saída de hoje NÃO foi bipada/.test(r.texto), r.texto);
  for (const [t, f] of [['2026-12-23T20:59:00Z', false], ['2026-12-23T21:00:00Z', true]]) assert.strictEqual((await medir(hoje, 'expedido', { agora: Date.parse(t) })).dias[0].fechado, f, '18h de Brasília: ' + t);
  /* a conferência das 22h de Brasília é do dia dela, não do dia seguinte (UTC) */
  r = await medir({ 1: { numero: 1, conferido_em: '2026-12-23T01:00:00Z' } }, 'expedido'); assert.strictEqual(r.dias[0].dia, '2026-12-22');
  /* o último dia em ordem não esconde o anterior com falta */
  r = await medir(Object.assign({}, ontem, conf('2026-12-21', 100, 5), conf('2026-12-19', 200, 5)), (i) => (i >= 100 ? 'desconhecido' : 'expedido'));
  assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12) bipada na Expedição: 10 de 10 pedidos. Nos últimos 7 dias, mais 2 dias com falta.']);
  r = await medir(conf('2026-12-21', 100, 5), 'desconhecido'); assert.ok(r.texto.startsWith('A saída do dia 21/12 NÃO foi bipada'), r.texto);
  /* a janela: 7 dias com o de hoje */
  r = await medir(Object.assign({}, conf('2026-12-17', 1, 1), conf('2026-12-16', 2, 1), conf('2026-12-24', 3, 1)), 'expedido'); assert.deepStrictEqual(r.dias.map((d) => d.dia), ['2026-12-17']);
  /* sem conferido: nada a dizer */
  for (const c of [{}, null, conf('2026-12-01', 1, 3)]) assert.deepStrictEqual([(await medir(c, 'expedido')).nivel, (await medir(c, 'expedido')).texto], ['vazio', '']);

  /* ═══ 3) quem fica de fora ═══ */
  r = await medir(Object.assign(conf('2026-12-22', 1, 2), conf('2026-12-22', 10, 3, { full_ml: true }), { abc: { conferido_em: '2026-12-22T18:00:00Z' }, 77: null, 78: { conferido_em: 'x' } }), 'expedido', { tratados: new Set(['2']) });
  assert.strictEqual(r.dias[0].conferidos, 1, 'fora: a venda Full, o cancelado já tratado e o registro torto');

  /* ═══ 4) a pergunta: fatias de 20, o dia mais novo primeiro, e a Expedição fora do ar não segura a tela ═══ */
  let q = diz('expedido'); await medir(Object.assign({}, conf('2026-12-21', 100, 25), conf('2026-12-22', 1, 25)), q);
  assert.deepStrictEqual([q.idas.map((x) => x.length), q.idas[0][0]], [[20, 20, 10], '1']);
  q = diz('nao_sei'); r = await medir(conf('2026-12-22', 1, 200), q); assert.deepStrictEqual([q.idas.length, r.nivel, r.dias[0].incertos], [2, 'nao_sei', 200], 'duas fatias mudas: para');
  q = diz((i) => (i <= 20 || (i > 40 && i <= 60) ? 'nao_sei' : 'expedido')); await medir(conf('2026-12-22', 1, 100), q); assert.strictEqual(q.idas.length, 5, 'uma fatia muda no meio não para');

  /* ═══ 5) a rota, com a consulta de verdade no contrato da Expedição ═══ */
  process.env.ADMIN_KEY = 'chave-do-teste';
  const mundo = (o) => { const m = { t: NOITE, idas: 0, fora: false, pedidos: {}, conf: conf('2026-12-22', 1, 3), admin: true };
    const exp = CONS.criar({ url: 'https://exp.test', chave: 'segredo-da-expedicao', agora: () => m.t, fetch: async (u) => { m.idas++; await null; if (m.fora) throw new Error('fora ' + u);
      return { status: 200, json: async () => ({ ok: true, pedidos: Object.fromEntries(new URL(u).searchParams.get('ids').split(',').map((id) => [id, m.pedidos[id] || { conhecido: false, status: null, coletado: false, bipado: false, lote_fechado: null }])) }) }; } });
    const rota = ROTA.criar(Object.assign({ EMPRESA: 'girassol', PREFIXO: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (q2) => q2.headers['x-admin-key'] || null, validarSessao: (c) => c || null, expedicao: exp, temExpedicao: true, agora: () => m.t, env: {},
      deps: () => ({ ehAdmin: (s) => s === 'diego', lerConferidos: () => { if (m.estoura) throw new Error('disco'); return m.conf; }, lerTratados: () => new Set() }) }, o));
    m.ir = async (cab, metodo, p) => { const res = {}; res.tratou = await rota({ headers: cab || { cookie: 'diego' } }, res, p || '/g/expedicao-saida', metodo || 'GET', new URL('http://x/')); return res; };
    return m; };
  let m = mundo();
  assert.strictEqual((await m.ir(null, 'GET', '/g/outra')).tratou, false);
  for (const cab of [{}, { cookie: 'estoquista' }, { 'x-admin-key': 'errada' }]) assert.deepStrictEqual([(await m.ir(cab)).st, m.idas], [404, 0], 'só o admin: ' + JSON.stringify(cab));
  assert.strictEqual((await m.ir(null, 'POST')).st, 405);
  const [a, b] = await Promise.all([m.ir(), m.ir({ 'x-admin-key': 'chave-do-teste' })]);
  assert.deepStrictEqual([a.st, a.corpo.usa, a.corpo.ligada, a.corpo.nivel, b.corpo.texto, m.idas], [200, true, true, 'grave', a.corpo.texto, 1], 'dois ao mesmo tempo dividem a conta');
  assert.ok(!/segredo|CLIENTE/.test(JSON.stringify(a.corpo)));
  m.pedidos = { 1: { conhecido: true, status: 'coletado', coletado: true, bipado: true, lote_fechado: true, ciclo: '2026-12-22', retido: false } }; m.t += 4 * 60000; assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'vale 5 min');
  m.t += 2 * 60000; assert.strictEqual((await m.ir()).corpo.texto, 'Saída de ontem (22/12): 1 de 3 pedidos bipados na Expedição. Faltam 2.');
  m = mundo(); m.fora = true; assert.strictEqual((await m.ir()).corpo.nivel, 'nao_sei'); m.fora = false; m.t += 61000; assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'a falha vale só 1 min');
  m = mundo(); m.estoura = true; assert.deepStrictEqual([(await m.ir()).st, (await m.ir()).corpo.ok], [500, false]); m.estoura = false; assert.strictEqual((await m.ir()).st, 200, 'e a falha não fica presa');
  /* sem a Expedição ligada */
  assert.deepStrictEqual((await mundo({ expedicao: null, temExpedicao: false }).ir()).corpo, { ok: true, empresa: 'girassol', usa: false }, 'a empresa sem o app: nada na tela');
  let c = (await mundo({ expedicao: null }).ir()).corpo; assert.deepStrictEqual([c.usa, c.ligada, c.nivel], [true, false, 'nao_sei']); assert.ok(/faltam as variáveis EXPEDICAO_URL_GIRASSOL e EXPEDICAO_KEY_GIRASSOL\.$/.test(c.texto), c.texto);
  c = (await mundo({ expedicao: null, env: { EXPEDICAO_URL_GIRASSOL: 'https://x', EXPEDICAO_KEY_GIRASSOL: '' } }).ir()).corpo; assert.ok(/falta a variável EXPEDICAO_KEY_GIRASSOL\.$/.test(c.texto), c.texto);
  c = (await mundo({ expedicao: null, env: { EXPEDICAO_URL_GIRASSOL: 'nada', EXPEDICAO_KEY_GIRASSOL: 'segredo' } }).ir()).corpo; assert.ok(/não é válido/.test(c.texto) && !/segredo/.test(c.texto), c.texto);

  /* ═══ 6) a ficha e a fábrica: ligado de verdade nas três ═══ */
  const CE = require('../lib/checkout/config-empresa'); assert.deepStrictEqual(['girassol', 'good', 'ambtotal'].map((e) => CE.configCheckout(e).expedicao), [true, false, false]);
  const fab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-expedicao-saida'\)\.criar\(\{ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, expedicao: _expedicaoCanc,/.test(fab) && fab.includes('if (await _rotaExpedicaoSaida(req, res, p, method, urlObj)) return true;'));

  /* ═══ 7) a peça DENTRO das duas telas montadas ═══ */
  const T = require('./_tela-empresa'), P = require('../lib/checkout/painel/painel-galpao');
  const peca = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-saida-expedicao.js'), 'utf8');
  for (const [emp, pasta] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['ambtotal', 'amb-checkout-offline']]) {
    const daEmpresa = peca.split('{{PREFIXO}}').join('/' + pasta);
    for (const [tela, html] of [['checkout', P.renderizar(require('../' + pasta + '/painel-marca'))], ['dashboard', T.telaDaEmpresa(emp)]]) {
      assert.strictEqual(html.split(daEmpresa).length, 2, emp + ' ' + tela + ': a peça entra uma vez, com o prefixo da empresa'); assert.strictEqual(html.split('id="saidaExpedicao"').length, 2, emp + ' ' + tela + ': um espaço só');
      assert.ok(html.split(daEmpresa).join('').includes('saidaExpedicaoLer();'), emp + ' ' + tela + ': a tela chama a leitura');
    }
  }
  /* a peça rodando */
  const tela = (o) => { const el = { style: {}, innerHTML: '' }, x = { t: 1e6, idas: [], admin: true, resp: { status: 200, ok: true, json: async () => ({ ok: true, nivel: 'grave', texto: 'NÃO <b>bipou</b>', dias: [{ dia: '2026-12-22', fechado: true, conferidos: 102, bipados: 0, lote_aberto: 0, retidos: 0, faltam: 102, incertos: 0, por_canal: { magalu: 40, ml: 61, '<x>': 1 }, faltando: [] }, { dia: '2026-12-21', fechado: true, conferidos: 9, bipados: 8, lote_aberto: 2, retidos: 0, faltam: 1, incertos: 0, por_canal: { magalu: 1 }, faltando: [{ numero: '125<381', canal: 'magalu' }] }] }) } };
    const g = { console, document: { getElementById: (i) => (i === 'saidaExpedicao' ? el : null) }, Date: { now: () => x.t }, esc: (s) => String(s).replace(/</g, '&lt;'), souAdmin: () => x.admin, fetch: (u) => { x.idas.push(u); return x.resp === 'REDE' ? Promise.reject(new Error('rede')) : Promise.resolve(x.resp); } };
    Object.assign(g, o); vm.createContext(g); vm.runInContext(peca.split('{{PREFIXO}}').join('/g'), g); x.el = el; x.ler = async () => { vm.runInContext('saidaExpedicaoLer()', g); for (let i = 0; i < 12; i++) await null; }; x.tocar = () => vm.runInContext('_saidaExpAberta=!_saidaExpAberta;saidaExpedicaoPintar()', g); return x; };
  let x = tela(); await x.ler();
  assert.deepStrictEqual(x.idas, ['/g/expedicao-saida']); assert.ok(x.el.innerHTML.startsWith('🚨 NÃO &lt;b>bipou') && x.el.innerHTML.includes('>ver<') && !x.el.innerHTML.includes('Sem bipe'), x.el.innerHTML);
  x.tocar(); assert.ok(x.el.innerHTML.includes('<b>22/12</b>: conferidos 102 · bipados 0 · faltam 102') && x.el.innerHTML.includes('Sem bipe: Mercado Livre 61, Magalu 40, &lt;x> 1') && x.el.innerHTML.includes('faltam 1 · lote sem fechar 2') && x.el.innerHTML.includes('Sem bipe: 125&lt;381 (Magalu)</div>'), x.el.innerHTML);
  await x.ler(); assert.strictEqual(x.idas.length, 1, 'a tela se atualiza sem perguntar de novo'); x.t += 10 * 60000; await x.ler(); assert.strictEqual(x.idas.length, 2);
  x.admin = false; await x.ler(); assert.deepStrictEqual([x.el.innerHTML, x.el.style.display, x.idas.length], ['', 'none', 2], 'deixou de ser admin: some, e não pergunta');
  x.admin = true; await x.ler(); assert.strictEqual(x.idas.length, 3, 'voltou: pergunta na hora');
  for (const resp of [{ status: 404 }, { status: 401 }, { status: 200, ok: true, json: async () => ({ ok: true, usa: false }) }]) { x = tela(); x.resp = resp; await x.ler(); assert.deepStrictEqual([x.el.innerHTML, x.el.style.display], ['', 'none']); }
  for (const resp of ['REDE', { status: 500, ok: false, json: async () => ({ ok: false }) }, { status: 502, ok: false, json: async () => { throw new Error('html'); } }]) { x = tela(); x.resp = resp; await x.ler(); assert.ok(x.el.innerHTML.startsWith('❔ Não consegui conferir'), x.el.innerHTML); }
  x = tela({ souAdmin: undefined }); await x.ler(); assert.ok(x.el.innerHTML.startsWith('🚨'), 'o dashboard (que não tem o souAdmin) mostra o que o servidor deixar');
  fim = true; console.log('ok — a saída foi bipada na Expedição? a conta por dia, "não sei" nunca vira "não bipou", só o admin, nas duas telas das três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
