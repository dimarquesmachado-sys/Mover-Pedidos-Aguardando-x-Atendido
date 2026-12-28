'use strict';
/* 28/12/2026 (auditoria do Codex, A276 e A281, o lado do Mover) — O ENVIO DA SHOPEE TRAVOU?: o que o serviço da Shopee diz chega ao admin, no checkout e no
   dashboard das três, e ao conector. O pedido que ele segura de propósito ficava parado sem ninguém saber.
     1. a leitura: uma por endereço, dividida, guardada; serviço sem a rota ou reiniciando não vira aviso; a chave e o endereço não saem;
     2. o que se mostra da loja: grave × alerta, o que não presta fica de fora, o id de cada aviso;
     3. a rota: só o admin; o OK vale pra quem deu, só pro que está no aviso, e o pedido novo (ou o dia seguinte) volta;
     4. a peça nas duas telas das três empresas, rodando; 5. o conector.
   Rodar: node scripts/teste-shopee-envio.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const E = require('../lib/checkout/shopee-envio'), ROTAS = require('../lib/checkout/rotas-shopee-envio');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopee-envio-')); process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const T0 = Date.parse('2026-12-28T15:00:00Z'), MIN = 60000, URL = 'https://shopee.exemplo', CHAVE = 'segredo-da-shopee-123';
const alerta = (tipo, texto, pedidos, status) => Object.assign({ tipo, texto }, pedidos ? { pedidos } : {}, status ? { status } : {});
const corpo = (alertas, mais) => ({ ok: true, em: '2026-12-28T14:58:00.000Z', lojas: [Object.assign({ loja: 'amb', alertas, ultimo_completo: '2026-12-28T14:50:00.000Z', pendentes: { total: 3 } }, mais), { loja: 'girassol', alertas: [] }] });

(async () => {
  /* ═══ 1 ═══ */
  let t = T0, idas = [], resp = { status: 200, j: corpo([]) };
  const L = E.criarLeitor({ agora: () => t, fetch: async (u, o) => { idas.push([u, o.headers['x-internal-key'], o.timeout > 0]); await null; if (resp === 'REDE') throw new Error('request to ' + URL + ' failed'); return { status: resp.status, ok: resp.status === 200, json: async () => { if (resp.j === undefined) throw new Error('não é JSON'); return resp.j; } }; } });
  const ler = () => L.estado(URL + '/', CHAVE);
  let [a, b] = await Promise.all([ler(), ler()]);
  assert.deepStrictEqual([idas, a === b, a.tipo, a.lojas.length], [[[URL + '/estado-ciclo', CHAVE, true]], true, 'ok', 2], 'ao mesmo tempo: uma ida só, com a chave no cabeçalho e prazo');
  t += 4 * MIN; await ler(); assert.strictEqual(idas.length, 1); t += 2 * MIN; await ler(); assert.strictEqual(idas.length, 2, 'vale 5 min');
  for (const [r, tipo, motivo] of [['REDE', 'sem_resposta', 'não respondeu'], [{ status: 502 }, 'sem_resposta', 'HTTP 502'], [{ status: 200, j: { ok: true } }, 'sem_resposta', 'HTTP 200'], [{ status: 200 }, 'sem_resposta', 'HTTP 200'], [{ status: 401 }, 'chave', 'recusou a chave']]) {
    t += 6 * MIN; resp = r; const v = await ler(); assert.deepStrictEqual([v.tipo, v.motivo], [tipo, motivo]); assert.ok(!JSON.stringify([v, E.daLoja(v, 'amb', t + 3600000)]).includes('exemplo') && !JSON.stringify(v).includes(CHAVE), 'nem o endereço nem a chave saem');
  }
  resp = { status: 200, j: corpo([]) }; t += 6 * MIN; await ler(); resp = 'REDE'; t += 6 * MIN; const caiu = t; let v = await ler();
  assert.deepStrictEqual([v.desde, E.daLoja(v, 'amb', t)], [caiu, { usa: true, nivel: 'ok', avisos: [], lendo: true }], 'acabou de cair (pode ser um deploy): calado');
  t += 61000; const n = idas.length; await ler(); assert.strictEqual(idas.length, n + 1, 'falhou: tenta de novo em 1 min'); t += 10 * MIN; v = await ler();
  assert.deepStrictEqual([v.desde, E.daLoja(v, 'amb', t).nivel, E.daLoja(v, 'amb', t).avisos[0].texto], [caiu, 'nao_sei', 'Não consegui ver se o envio da Shopee está andando: o serviço da Shopee não responde (não respondeu).']);
  resp = { status: 200, j: corpo([]) }; t += 2 * MIN; await ler(); resp = 'REDE'; t += 6 * MIN; assert.strictEqual((await ler()).desde, t, 'voltou e caiu outra vez: conta de novo');
  resp = { status: 404 }; t += 2 * MIN; v = await ler(); assert.deepStrictEqual(E.daLoja(v, 'amb', t), { usa: false }, 'o serviço ainda sem a rota: nada na tela');
  assert.ok(/a SHOPEE_SYNC_KEY não é a que ele espera/.test(E.daLoja({ tipo: 'chave', motivo: 'recusou a chave', desde: t }, 'amb', t).avisos[0].texto), 'a chave errada é dita na hora, pelo nome da variável');

  /* ═══ 2 ═══ */
  const est = (al, mais) => ({ tipo: 'ok', em: 'E', lojas: corpo(al, mais).lojas });
  assert.deepStrictEqual([E.daLoja(est([]), 'amb', T0).nivel, E.daLoja(est([]), 'good', T0), E.daLoja(est([]), '', T0), E.daLoja(null, 'amb')], ['ok', { usa: false }, { usa: false }, { usa: false }]);
  v = E.daLoja(est([alerta('pessoa', 'o pedido 26AB não vai andar sozinho: x', ['26AB', '<b>', '26CD'], 'nf_a_conferir'), { tipo: 'pessoa' }, null, alerta('<i>', 'y'.repeat(900))]), 'amb', T0);
  assert.deepStrictEqual([v.nivel, v.avisos.length, v.avisos[0].pedidos, v.avisos[0].ids, v.avisos[1].tipo, v.avisos[1].texto.length, v.avisos[1].ids, v.pendentes, v.ultimo_completo], ['alerta', 2, ['26AB', '26CD'], ['pessoa|nf_a_conferir|26AB', 'pessoa|nf_a_conferir|26CD'], 'outro', 400, ['outro||2026-12-28'], 3, '2026-12-28T14:50:00.000Z']);
  for (const g of ['login', 'lista', 'sem_ciclo']) assert.strictEqual(E.daLoja(est([alerta(g, 'z')]), 'amb', T0).nivel, 'grave', g);
  assert.strictEqual(E.daLoja(est([alerta('lista', 'z')]), 'amb', Date.parse('2026-12-29T02:30:00Z')).avisos[0].ids[0], 'lista||2026-12-28', 'o dia é o de São Paulo');
  /* onde perguntar: as três, pela ficha */
  { const CE = require('../lib/checkout/config-empresa'); for (const [e, loja] of [['girassol', 'girassol'], ['good', 'good'], ['ambtotal', 'amb']]) { const x = E.alvoDaEmpresa(e); assert.deepStrictEqual([x.loja, /^https:\/\//.test(x.url)], [loja, true], e); assert.ok(CE.configCheckout(e)); } }
  { const antes = process.env.SHOPEE_SYNC_KEY; process.env.SHOPEE_SYNC_KEY = ''; let foi = 0; const semChave = await E.daEmpresa('girassol', { leitor: { estado: async () => { foi++; } } }); process.env.SHOPEE_SYNC_KEY = CHAVE;
    const com = await E.daEmpresa('girassol', { leitor: { estado: async (u, k) => { foi++; assert.strictEqual(k, CHAVE); return est([]); } } }); if (antes === undefined) delete process.env.SHOPEE_SYNC_KEY; else process.env.SHOPEE_SYNC_KEY = antes;
    assert.deepStrictEqual([semChave, com.usa, foi], [{ usa: false }, true, 1], 'sem a chave cadastrada não pergunta'); }

  /* ═══ 3 ═══ */
  process.env.ADMIN_KEY = 'adm';
  const mundo = (o) => { const x = { t: T0, est: est([alerta('pessoa', 'dois', ['A1', 'A2'], 'nf_a_conferir'), alerta('lista', 'a lista')]), dir: fs.mkdtempSync(path.join(dir, 'e-')) };
    const rota = ROTAS.criar(Object.assign({ EMPRESA: 'ambtotal', PREFIXO: '/amb-checkout-offline', json: (r, s, c) => { r.st = s; r.corpo = c; }, lerChaveAdmin: (r) => r.headers['x-admin-key'] || '', validarSessao: (c) => c || null, agora: () => x.t, ler: async () => { if (x.estoura) throw new Error('disco'); return E.daLoja(x.est, 'amb', x.t); }, deps: () => ({ ehAdmin: (s) => s === 'diego' || s === 'outra', CACHE_DIR: x.dir, readBody: async (r) => r.b }) }, o));
    x.ir = async (h, method, b, p) => { const r = {}; r.tratou = await rota({ headers: Object.assign({ cookie: 'diego' }, h), b }, r, p || '/amb-checkout-offline/shopee-envio', method || 'GET', null); return r; };
    x.ok = (ids, h) => x.ir(h, 'POST', { ids }); return x; };
  let m = mundo(); let r = await m.ir();
  assert.deepStrictEqual([r.st, r.corpo.empresa, r.corpo.nivel, r.corpo.avisos.length], [200, 'ambtotal', 'grave', 2]);
  for (const h of [{ cookie: 'lucas' }, { cookie: '' }, { cookie: 'lucas', 'x-admin-key': 'errada' }]) { r = await m.ir(h); assert.deepStrictEqual([r.st, r.corpo], [404, { error: 'not found' }], 'o estoquista não vê'); assert.strictEqual((await m.ir(h, 'POST', { ids: ['pessoa|nf_a_conferir|A1'] })).st, 404); }
  assert.strictEqual((await m.ir({ cookie: '', 'x-admin-key': 'adm' })).st, 200); assert.strictEqual((await m.ir(null, 'DELETE')).st, 405); assert.strictEqual((await m.ir(null, 'GET', null, '/outra')).tratou, false);
  /* o OK */
  r = await m.ok(['pessoa|nf_a_conferir|A1']); assert.deepStrictEqual([r.st, r.corpo.avisos.map((x) => x.ids)], [200, [['pessoa|nf_a_conferir|A2'], ['lista||2026-12-28']]], 'com um pedido ainda não visto, o aviso fica');
  r = await m.ok(['pessoa|nf_a_conferir|A2', 'lista||2026-12-28']); assert.deepStrictEqual([r.corpo.avisos, r.corpo.nivel], [[], 'ok']);
  assert.deepStrictEqual([(await m.ir()).corpo.avisos.length, (await m.ir({ cookie: 'outra' })).corpo.avisos.length], [0, 2], 'o OK de um não esconde do outro');
  m.est = est([alerta('pessoa', 'três', ['A1', 'A2', 'A3'], 'nf_a_conferir'), alerta('lista', 'a lista')]); assert.deepStrictEqual((await m.ir()).corpo.avisos.map((x) => x.ids), [['pessoa|nf_a_conferir|A3']], 'pedido novo: volta');
  m.est = est([alerta('pessoa', 'outro motivo', ['A1'], 'multi_volume_conferir')]); assert.strictEqual((await m.ir()).corpo.avisos.length, 1, 'motivo novo: volta');
  m.est = est([alerta('lista', 'a lista')]); m.t += 24 * 3600000; assert.deepStrictEqual((await m.ir()).corpo.nivel, 'grave', 'a loja parada volta no dia seguinte');
  for (const ruim of [undefined, {}, { ids: 'x' }, { ids: ['lista||2020-01-01', '__proto__'] }, 'nada']) assert.strictEqual((await m.ir(null, 'POST', ruim)).st, 400, JSON.stringify(ruim));
  assert.strictEqual((await m.ok(['lista||2026-12-29'], { origin: 'https://outro.site', host: 'nosso' })).st, 403, 'de outro site não grava');
  assert.deepStrictEqual(fs.readdirSync(m.dir), ['shopee-envio-ok.json'], 'no arquivo dele, não no da Expedição');
  /* o "não consegui ver" não tem OK: some sozinho quando voltar */
  m = mundo(); m.est = { tipo: 'chave', motivo: 'x', desde: 1 }; r = await m.ir(); assert.deepStrictEqual([r.corpo.nivel, r.corpo.avisos[0].ids], ['nao_sei', []]); assert.strictEqual((await m.ok(['x'])).st, 400);
  m.est = { tipo: 'sem_rota' }; assert.deepStrictEqual((await m.ir()).corpo, { ok: true, empresa: 'ambtotal', usa: false });
  m.estoura = true; assert.deepStrictEqual([(await m.ir()).st, (await m.ir()).corpo.ok], [500, false]);
  m = mundo(); fs.mkdirSync(path.join(m.dir, 'shopee-envio-ok.json')); assert.strictEqual((await m.ir()).corpo.avisos.length, 2, 'não leu os OK: o aviso aparece inteiro'); assert.strictEqual((await m.ok(['lista||2026-12-28'])).corpo.erro, 'não consegui gravar o OK');

  /* ═══ 4 ═══ */
  const fab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-shopee-envio'\)\.criar\(\{ EMPRESA, PREFIXO,/.test(fab) && fab.includes('if (await _rotaShopeeEnvio(req, res, p, method, urlObj)) return true;'), 'ligada na fábrica das três');
  const TE = require('./_tela-empresa'), P = require('../lib/checkout/painel/painel-galpao'), peca = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-shopee-envio.js'), 'utf8');
  for (const [emp, pasta] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['ambtotal', 'amb-checkout-offline']]) for (const [tela, html] of [['checkout', P.renderizar(require('../' + pasta + '/painel-marca'))], ['dashboard', TE.telaDaEmpresa(emp)]]) assert.strictEqual(html.split(peca.split('{{PREFIXO}}').join('/' + pasta)).length, 2, emp + ' ' + tela + ': a peça entra uma vez, com o prefixo da empresa');
  /* a tela chama a da Expedição, e ela puxa esta */
  const saida = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-saida-expedicao.js'), 'utf8');
  const tela = () => { const x = { t: 1e6, idas: [], admin: true, resp: null, els: {} }; const novo = () => ({ style: {}, innerHTML: '', remove() { delete x.els[this.id]; } });
    x.els.saidaExpedicao = Object.assign(novo(), { id: 'saidaExpedicao', insertAdjacentElement(onde, el) { assert.strictEqual(onde, 'afterend'); x.els[el.id] = el; } });
    const g = { console, JSON, document: { visibilityState: 'visible', addEventListener: (nm, f) => { (x.voltas = x.voltas || []).push(f); }, getElementById: (i) => x.els[i] || null, createElement: novo }, Date: { now: () => x.t }, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), souAdmin: () => x.admin,
      fetch: (u, o) => { x.idas.push((o.method || 'GET') + ' ' + u); if (o.body) x.mandou = o.body; if (/expedicao-saida/.test(u)) return Promise.resolve({ status: 200, ok: true, json: async () => ({ ok: true, usa: false }) }); return x.segura ? new Promise((res) => { x.solta = res; }) : x.resp === 'REDE' ? Promise.reject(new Error('x')) : Promise.resolve(x.resp); } };
    vm.createContext(g); vm.runInContext((saida + peca).split('{{PREFIXO}}').join('/g'), g); x.anda = async () => { for (let i = 0; i < 14; i++) await null; }; x.ler = async () => { vm.runInContext('saidaExpedicaoLer()', g); await x.anda(); }; x.rodar = (c) => vm.runInContext(c, g); x.minhas = () => x.idas.filter((i) => /shopee-envio/.test(i)); x.html = () => (x.els.shopeeEnvio ? x.els.shopeeEnvio.innerHTML : null); return x; };
  const com = (nivel, avisos) => ({ status: 200, ok: true, json: async () => ({ ok: true, usa: true, nivel, avisos }) }), av = (texto, ids) => ({ texto, ids });
  let x = tela(); x.resp = com('alerta', [av('o pedido <A1> não vai andar sozinho', ['p|x|A1'])]); await x.ler();
  assert.deepStrictEqual([x.minhas(), x.html().startsWith('⚠️ <b>Shopee:</b> o pedido &lt;A1> não vai andar sozinho <button'), />ver</.test(x.html()), />OK, já vi</.test(x.html())], [['GET /g/shopee-envio'], true, false, true], x.html());
  await x.ler(); assert.strictEqual(x.minhas().length, 1); x.t += 10 * 60000; await x.ler(); assert.strictEqual(x.minhas().length, 2, 'de 10 em 10 min');
  x.els.saidaExpedicao.insertAdjacentElement('afterend', { id: 'shopeeEnvio', style: {}, innerHTML: 'velho', remove() {} }); delete x.els.shopeeEnvio; await x.ler(); assert.ok(x.html(), 'a tela se redesenhou inteira: a faixa volta');
  x.resp = com('grave', [av('um', ['a']), av('dois', ['b', 'c'])]); x.t += 10 * 60000; await x.ler(); assert.ok(x.html().startsWith('🚨 <b>Shopee:</b> 2 avisos no envio') && />ver</.test(x.html()) && !/dois/.test(x.html())); x.rodar('_shopeeEnvAberta=!_shopeeEnvAberta;shopeeEnvioPintar()'); assert.ok(/um<\/div>/.test(x.html()) && /dois<\/div>/.test(x.html()) && />fechar</.test(x.html()));
  x.resp = com('ok', []); x.rodar('shopeeEnvioOk()'); assert.ok(/ disabled onclick="shopeeEnvioOk\(\)"/.test(x.html())); x.rodar('shopeeEnvioOk()'); await x.anda(); assert.deepStrictEqual([x.mandou, x.minhas().filter((i) => /POST/.test(i)).length, x.html()], ['{"ids":["a","b","c"]}', 1, null], 'manda o que a tela mostrou, uma vez, e some');
  for (const ruim of ['REDE', { status: 500, ok: false, json: async () => ({ ok: false }) }]) { x = tela(); x.resp = com('alerta', [av('um', ['a'])]); await x.ler(); x.resp = ruim; x.rodar('shopeeEnvioOk()'); await x.anda(); assert.ok(/um.*O OK não foi gravado/.test(x.html()) && !/disabled/.test(x.html())); }
  x = tela(); x.resp = com('alerta', [av('um', ['a'])]); await x.ler(); x.t += 11 * 60000; x.segura = true; await x.ler(); const velha = x.solta; x.segura = false; x.resp = com('ok', []); x.rodar('shopeeEnvioOk()'); await x.anda(); velha(com('alerta', [av('um', ['a'])])); await x.anda(); assert.strictEqual(x.html(), null, 'a resposta velha não traz o aviso de volta');
  x.resp = com('alerta', [av('novo', ['z'])]); x.voltas.forEach((f) => f()); await x.anda(); assert.ok(/novo/.test(x.html()), 'voltou pra tela: lê na hora');
  x.admin = false; await x.ler(); assert.strictEqual(x.html(), null, 'deixou de ser admin: some'); const k = x.minhas().length; x.t += 11 * 60000; await x.ler(); assert.strictEqual(x.minhas().length, k, 'e não pergunta');
  for (const rr of [{ status: 404, ok: false }, 'REDE', { status: 200, ok: true, json: async () => ({ ok: true, usa: false }) }, com('nao_sei', [av('não sei', [])])]) { x = tela(); x.resp = rr; await x.ler(); assert.ok(rr.json && rr.status === 200 && x.html() ? /^❔/.test(x.html()) && !/já vi/.test(x.html()) : x.html() === null); }

  /* ═══ 5 ═══ */
  const S = require('../lib/conector-leitura-consultas').criarSaude, nao = () => { throw new Error('x'); };
  const s = (await S({ shopeeEnvio: async (id) => { if (id === 'good') throw new Error('caiu'); return id === 'ambtotal' ? E.daLoja(est([alerta('pessoa', 'o pedido A1', ['A1'], 'nf_a_conferir')]), 'amb', T0) : { usa: false }; }, ritmo: nao, canario: nao, magalu: nao, mlFull: nao, backup: nao, coleta: nao, extensao: nao, backupDevolucoes: nao, memoria: nao, rotinasDoDeploy: nao })([{ id: 'ambtotal' }, { id: 'good' }, { id: 'girassol' }])).envio_da_shopee.por_empresa;
  const caiu2 = (await S({ shopeeEnvio: async () => E.daLoja({ tipo: 'sem_resposta', desde: T0 - 1000, motivo: 'x' }, 'amb', T0), ritmo: nao, canario: nao, magalu: nao, mlFull: nao, backup: nao, coleta: nao, extensao: nao, backupDevolucoes: nao, memoria: nao, rotinasDoDeploy: nao })([{ id: 'ambtotal' }, { id: 'good' }, { id: 'girassol' }])).envio_da_shopee.por_empresa;
  assert.deepStrictEqual([caiu2.ambtotal.situacao, caiu2.ambtotal.lido_em], ['nao_sei', null], 'o serviço reiniciando: o conector não diz ok sem ter lido');
  assert.deepStrictEqual(s.ambtotal, { situacao: 'alerta', lido_em: 'E', ultimo_ciclo_completo: '2026-12-28T14:50:00.000Z', pedidos_pra_tras: 3, avisos: [{ tipo: 'pessoa', texto: 'o pedido A1', pedidos: ['A1'] }] });
  assert.deepStrictEqual([s.good.disponivel, s.girassol.disponivel], [false, false]);
  console.log('ok — o envio da Shopee travado chega ao admin (checkout e dashboard das três) e ao conector; o estoquista não vê');
  process.exit(0);
})().catch((e) => { console.error('✗', (e && e.stack) || e); process.exit(1); });
