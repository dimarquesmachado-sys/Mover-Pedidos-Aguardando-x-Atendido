'use strict';
/* 💲 O BOTÃO "MUDAR NO MERCADO LIVRE" (27/12/2026), com o código de produção e um ML de mentira que guarda o estado e anota cada escrita.
   A: quando o botão aparece · B: o clique que dá certo · C: o que não vai, e por quê · D: a dúvida (sem resposta, recusa, reinício, diário) · E: as rotas · F: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const E = require('../lib/ml-preco-envio'), V = require('../lib/vendedor-simulacao'), LA = require('../lib/ml-anuncios-leitura'), CF = require('../lib/agente-preco-config'), PM = require('../lib/ml-promocoes-margem');
const dirs = [], cent = (v) => Math.round(v * 100) / 100, readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const agora = Date.parse('2026-12-27T10:00:00-03:00'), ID = 'MLB10001', CHAVE = 'subir_preco|' + ID + '|', diaDe = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const tarifa = (p, pct) => ({ listing_type_id: 'gold_pro', sale_fee_amount: cent(p * pct / 100), sale_fee_details: { percentage_fee: pct, fixed_fee: 0 } });
const PROP = { chave: CHAVE, tipo: 'subir_preco', anuncio: ID, titulo: 'Carrinho', sku: 'A', de: 100, para: 120, promo: null, perfil: null, fazer: 'Subir', motivo: 'm', nivel: 'atencao', depois: [], estoque: 9, foto: null, tipo_anuncio: 'Premium' };
/* uma pasta com a foto dos anúncios, a proposta e a resposta do dono */
function pasta(o) {
  const x = Object.assign({ agora, resposta: 'sim', valor: '', pct: 10, custo: 50, prop: {} }, o), d = fs.mkdtempSync(path.join(os.tmpdir(), 'preco-envio-')), dia = diaDe(x.agora), em = new Date(x.agora - 3600000).toISOString(); dirs.push(d);
  const a = { id: ID, titulo: 'Carrinho', categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: true, flex: !!x.flex, foto: null, skus: ['A'], sem_sku: 0, estoque: 9, preco: 100, preco_cheio: null };
  poe(d, path.join(LA.PASTA, dia + '.json'), { dia, lido_em: em, site: 'MLB', nivel: '5_green', anuncios: [a], tarifas: { [LA.chaveTarifa(a)]: tarifa(100, 16) }, pesos: { A: { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [] });
  if (x.custo) poe(d, '_custos.json', { A: { custo: x.custo } }); poe(d, '_config-fiscal.json', { aliquotas: { [dia.slice(0, 7)]: 10 } }); if (x.pct != null) CF.gravarMinima(d, { empresa: 'ambtotal', pct: x.pct, rs: 0 });
  const p = Object.assign({}, PROP, x.prop); if (x.semPerfil) delete p.perfil; poe(d, path.join(V.PASTA, dia + '.json'), { dia, feito_em: em, analisados: 1, avisos: [], propostas: [p] });
  if (x.resposta) V.responder({ empresa: 'ambtotal', CACHE_DIR: d, readJson, chave: p.chave, de: p.de, para: p.para, resposta: x.resposta, valor: x.valor, nota: x.valor ? '' : 'n', quem: 'diego', agora: x.agora });
  return d;
}
/* o ML: `item` muda o anúncio; `escreve(est)` troca a resposta do PUT; `get(caminho)` troca a de uma leitura */
function ml(o) {
  const x = o || {}, est = Object.assign({ id: ID, status: 'active', price: 100, original_price: null, listing_type_id: 'gold_pro', variations: [], tags: ['good_quality_picture'] }, x.item), escritas = [], r = (status, c) => ({ status, json: async () => JSON.parse(JSON.stringify(c)) });
  const f = async (url, op) => { const u = new URL(url); assert.strictEqual(op.headers.Authorization, 'Bearer tk-secreto'); assert.strictEqual(u.origin, 'https://api.mercadolibre.com');
    if (!op.method || op.method === 'GET') { const y = x.get && x.get(u.pathname, escritas.length); if (y) return r(y, {}); if (/listing_prices/.test(u.pathname)) return r(200, tarifa(+u.searchParams.get('price'), x.pct || 16)); if (/seller-promotions/.test(u.pathname)) return r(200, x.promos || []); return r(200, est); }
    escritas.push([op.method, u.pathname + u.search, JSON.parse(op.body)]); const y = x.escreve && x.escreve(est, JSON.parse(op.body)); if (y === 'cai') throw new Error('ECONNRESET'); if (y) return r(y.status, y.corpo || {}); est.price = JSON.parse(op.body).price; return r(200, est); };
  return Object.assign(f, { escritas, est });
}
const base = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {}, pausaMs: 0, agora }, o);
const linha = (d, o) => V.paraTela(Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, agora }, o)).propostas[0];
const manda = async (d, f, o) => { const p = linha(d), c = E.comecar(base(d, f, Object.assign({ chave: CHAVE, de: 100, preco: p.mudar, quem: 'diego' }, o))); if (!c.ok) return c; await E._fim(c.envio); return E.andamento(c.envio); };
const diario = (d) => fs.readFileSync(path.join(d, E.PASTA, '2026-12.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);

(async () => {
  /* ═══ A ═══ */
  const botao = (o) => linha(pasta(o)).mudar;
  assert.deepStrictEqual([botao({ resposta: '' }), botao(), botao({ resposta: 'nao' }), botao({ resposta: 'outro', valor: '115' }), botao({ resposta: 'outro' })], [null, 120, null, 115, null], 'só o preço que ele aceitou ou escreveu');
  assert.deepStrictEqual([botao({ prop: { tipo: 'entrar_promo' } }), botao({ prop: { tipo: 'sair_promo' } }), botao({ semPerfil: true })], [null, null, null], 'só mudança de preço; e a proposta de antes do perfil não vale');
  { const la = pasta({ resposta: 'outro', valor: '78.9' }), g = ml(), p = linha(la); assert.deepStrictEqual([p.mudar, p.mudar_la, linha(pasta()).mudar_la], [null, true, false], 'descer dos R$ 79 só no Mercado Livre'); assert.strictEqual((await manda(la, g, { preco: 78.9 })).status, 409); assert.strictEqual(g.escritas.length, 0);
    assert.strictEqual(linha(pasta({ resposta: 'outro', valor: '79' })).mudar, 79); }
  let d = pasta(), f = ml(); assert.strictEqual(V.paraTela({ empresa: 'ambtotal', CACHE_DIR: d, agora }).muda, true); assert.deepStrictEqual([E.autorizada('girassol'), E.autorizada('good'), E.autorizada('amb'), E.autorizada('')], [false, false, true, false]);
  process.env.ML_PRECO_ENVIO = 'desligada'; assert.deepStrictEqual([linha(d).mudar, E.comecar(base(d, f, { chave: CHAVE, de: 100, preco: 120 })).status, V.paraTela({ empresa: 'ambtotal', CACHE_DIR: d, agora }).muda], [null, 403, false]); delete process.env.ML_PRECO_ENVIO;
  assert.strictEqual(E.comecar(base(d, f, { empresa: 'girassol', chave: CHAVE, de: 100, preco: 120 })).status, 403);

  /* ═══ B ═══ */
  for (const o of [{ preco: 119 }, { de: 101 }, { chave: 'subir_preco|MLB9|' }, { preco: null }]) assert.strictEqual((await manda(d, f, o)).status, 409, 'o preço vem da proposta guardada, nunca da tela'); assert.strictEqual(f.escritas.length, 0);
  const dois = [manda(d, f), manda(d, f)]; let a = await dois[0]; assert.strictEqual((await dois[1]).status, 409, 'uma por vez');
  assert.deepStrictEqual([a.resultado, a.rodando, f.escritas], ['confirmado', false, [['PUT', '/items/' + ID, { price: 120 }]]]); const c120 = PM.contaNoPreco({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, anuncio: ID, preco: 120 }); assert.ok(c120.ok && a.motivo.includes('lucro de R$ ' + c120.sobra.toFixed(2).replace('.', ',')), a.motivo);
  assert.deepStrictEqual(diario(d).map((x) => [x.resultado, x.de, x.para, x.quem, x.anuncio]), [['enviando', 100, 120, 'diego', ID], ['confirmado', 100, 120, 'diego', ID]]); assert.ok(!/tk-secreto/.test(JSON.stringify(diario(d))));
  assert.deepStrictEqual([linha(d).mudar, linha(d).mudanca.resultado, linha(d).mudanca.preco], [null, 'confirmado', 120], 'feito: o botão some e a linha diz'); assert.strictEqual((await manda(d, f, { preco: 120 })).status, 409); assert.strictEqual(f.escritas.length, 1);
  /* uma leitura mais nova achou o preço antigo de volta: a mudança de antes não vale, e o botão volta (Codex #2192) */
  { const arq = path.join(d, LA.PASTA, '2026-12-27.json'), j = readJson(arq), le = (preco) => { j.lido_em = new Date(agora + 60000).toISOString(); j.anuncios[0].preco = preco; fs.writeFileSync(arq, JSON.stringify(j)); };
    le(120); assert.deepStrictEqual([linha(d).mudar, linha(d).mudanca.resultado], [null, 'confirmado'], 'a leitura nova achou o preço novo: continua feito'); le(100); assert.deepStrictEqual([linha(d).mudar, linha(d).mudanca], [120, null]); }
  /* já estava no preço: não escreve */
  d = pasta(); f = ml({ item: { price: 120 } }); a = await manda(d, f); assert.deepStrictEqual([a.resultado, /já estava nesse preço/.test(a.motivo), f.escritas.length], ['confirmado', true, 0]);
  /* 27/12, o dono: "a gente tá acostumado a esperar 2 valores, o menor e o maior": o que o botão diz tem o Flex no mesmo modelo da proposta */
  d = pasta({ flex: true }); a = await manda(d, ml()); assert.ok(/^lucro de R\$ [\d,]+ \([\d,]+%\)\. No Flex, (de R\$\s-?[\d,]+ a )?R\$\s-?[\d,]+$/.test(a.motivo), a.motivo);
  a = await manda(pasta({ flex: true }), ml({ item: { price: 120 } })); assert.ok(/^já estava nesse preço, com lucro de .*\. No Flex, ainda não dá pra saber$/.test(a.motivo), a.motivo);
  /* sem promoção nenhuma, o ML pode responder 404: não é impedimento */
  d = pasta(); f = ml({ get: (c) => (/seller-promotions/.test(c) ? 404 : null) }); assert.strictEqual((await manda(d, f)).resultado, 'confirmado');

  /* ═══ C ═══ */
  const barra = async (o, m, motivo, mais) => { const e = pasta(o), g = ml(m), y = await manda(e, g, mais); assert.deepStrictEqual([y.resultado, g.escritas.length], ['nao_enviado', 0], motivo + ' → ' + JSON.stringify(y)); assert.ok(motivo.test(y.motivo), motivo + ' → ' + y.motivo); return { e, y }; };
  await barra({}, { item: { status: 'paused' } }, /não está ativo/);
  await barra({}, { promos: [{ id: 'P-1', type: 'SMART', name: 'Verão', status: 'started' }] }, /está em promoção \(Verão\): tire da promoção primeiro/); await barra({}, { promos: [{ id: 'P-1', type: 'DEAL', status: 'pending' }] }, /está em promoção: tire/);
  await barra({}, { item: { original_price: 130 } }, /está em promoção/); await barra({}, { item: { price: 120, original_price: 130 } }, /está em promoção/);
  { const g = ml({ promos: [{ id: 'P-1', status: 'candidate' }] }); assert.strictEqual((await manda(pasta(), g)).resultado, 'confirmado', 'convite não é estar dentro'); }
  await barra({}, { item: { price: 104.9 } }, /já é outro no Mercado Livre: R\$ 104,90, e a proposta era de R\$ 100,00/); await barra({}, { item: { variations: [{ id: 1 }] } }, /tem variações/); await barra({}, { item: { tags: ['dynamic_standard_price'] } }, /automático do Mercado Livre/); await barra({}, { item: { listing_type_id: 'gold_special' } }, /o tipo do anúncio mudou/);
  await barra({ resposta: 'outro', valor: '1200' }, {}, /R\$ 1200,00 é mudança grande demais/); await barra({ pct: null }, {}, /preencher a margem mínima/);
  await barra({}, {}, /leitura dos anúncios é antiga/, { agora: agora + 4 * 864e5 }); await barra({ custo: 0 }, {}, /sem conta: falta/); await barra({ resposta: 'outro', valor: '85' }, {}, /a R\$ 85,00 dá prejuízo de R\$/);
  /* abaixo da mínima: baixando, não vai; subindo e sobrando mais do que hoje, vai */
  await barra({ pct: 20, resposta: 'outro', valor: '95' }, {}, /a R\$ 95,00 o lucro é de R\$ [\d,]+ \([\d,]+%\), abaixo da sua margem mínima/); { const g = ml(); assert.strictEqual((await manda(pasta({ pct: 40 }), g)).resultado, 'confirmado'); }
  /* a de hoje também é a de agora: a tarifa guardada (16%) faria R$ 95 parecer melhor que R$ 100 (Codex #2192) */
  await barra({ pct: 40, resposta: 'outro', valor: '95' }, { pct: 14 }, /abaixo da sua margem mínima/);
  /* a tarifa perguntada agora manda: sobra menos do que ele viu na sugestão */
  await barra({ pct: 1, resposta: 'outro', valor: '115' }, { pct: 18 }, /agora sobra menos do que você viu/); await barra({ pct: 1 }, { pct: 45 }, /dá prejuízo/);
  { const { e, y } = await barra({}, { item: { status: 'paused' } }, /ativo/); assert.deepStrictEqual([linha(e).mudar, linha(e).mudanca.resultado, linha(e).mudanca.motivo], [120, 'nao_enviado', y.motivo], 'o motivo fica na linha e dá pra tentar de novo'); }
  await barra({}, { get: (c) => (/^\/items\//.test(c) ? 500 : null) }, /nada foi enviado: o Mercado Livre respondeu 500/).then(({ e, y }) => assert.strictEqual(linha(e).mudanca.motivo, y.motivo, 'e fica no registro')); await barra({}, { get: (c) => (/seller-promotions/.test(c) ? 500 : null) }, /nada foi enviado/); await barra({}, { get: (c) => (/listing_prices/.test(c) ? 429 : null) }, /nada foi enviado/); await barra({}, { promos: { erro: 1 } }, /não disse se este anúncio está em promoção/); await barra({}, { item: { id: 'MLB2' } }, /não disse o preço/);
  { let n = 0; await barra({}, {}, /não liberou o acesso/, { garantirTokenML: async () => (n++ ? null : 'tk-secreto') }); }

  /* ═══ D ═══ */
  const caso = async (m) => { const e = pasta(), g = ml(m), y = await manda(e, g); assert.strictEqual(g.escritas.length, 1, 'nunca repete'); return { e, y, g }; }; let c;
  c = await caso({ escreve: () => ({ status: 503 }) }); assert.deepStrictEqual([c.y.resultado, /respondeu 503, e lá ele ainda aparece a R\$ 100,00/.test(c.y.motivo), linha(c.e).mudar], ['nao_confirmado', true, 120]);
  f = ml(); assert.strictEqual((await manda(c.e, f)).resultado, 'confirmado', 'depois de uma que falhou, dá pra tentar de novo');
  c = await caso({ escreve: () => 'cai' }); assert.ok(c.y.resultado === 'nao_confirmado' && /não respondeu/.test(c.y.motivo)); for (const status of [408, 429]) assert.strictEqual((await caso({ escreve: () => ({ status }) })).y.resultado, 'nao_confirmado');
  for (const y of ['cai', { status: 503 }]) assert.strictEqual((await caso({ escreve: (est, b) => { est.price = b.price; return y; } })).y.resultado, 'confirmado', 'sem resposta, mas entrou');
  c = await caso({ escreve: () => ({ status: 200 }) }); assert.ok(c.y.resultado === 'nao_confirmado' && /aceitou, mas lá ele ainda aparece a R\$ 100,00/.test(c.y.motivo), 'aceitou e ignorou o preço');
  c = await caso({ get: (p, n) => (n ? 500 : null) }); assert.ok(c.y.resultado === 'nao_confirmado' && /não deu pra conferir/.test(c.y.motivo));
  c = await caso({ escreve: () => ({ status: 400, corpo: { error: 'validation_error', cause: [{ code: 'item.price.not_modifiable', message: 'x' }] } }) }); assert.deepStrictEqual([c.y.resultado, /preço automático ligado/.test(c.y.motivo), /recusou \(400/.test(diario(c.e)[1].ml)], ['recusado', true, true]); c = await caso({ escreve: () => ({ status: 403, corpo: { message: 'forbidden' } }) }); assert.ok(c.y.resultado === 'recusado' && /recusou \(403: forbidden\)/.test(c.y.motivo));
  /* sem conseguir anotar, nada vai; e o diário que não se lê esconde o botão */
  d = pasta(); f = ml(); { const real = fs.writeSync; fs.writeSync = () => { throw new Error('disco cheio'); }; try { a = await manda(d, f); } finally { fs.writeSync = real; } assert.deepStrictEqual([a.resultado, /disco cheio/.test(a.motivo), f.escritas.length], ['nao_enviado', true, 0]); }
  /* mudou e o registro do fim falhou: continua "feito" */
  d = pasta(); f = ml(); { const real = fs.writeSync; let n = 0; fs.writeSync = (...q) => { if (n++) throw new Error('disco cheio'); return real(...q); }; try { a = await manda(d, f); } finally { fs.writeSync = real; } assert.deepStrictEqual([a.resultado, f.escritas.length], ['confirmado', 1]); }
  d = pasta(); fs.mkdirSync(path.join(d, E.PASTA, '2026-12.jsonl'), { recursive: true }); assert.deepStrictEqual([linha(d).mudar, linha(d).mudanca], [null, null]);
  /* reiniciou no meio: não se sabe; clicar de novo confere, e se já está no preço não escreve */
  d = pasta(); fs.mkdirSync(path.join(d, E.PASTA), { recursive: true }); fs.writeFileSync(path.join(d, E.PASTA, '2026-12.jsonl'), JSON.stringify({ em: '2026-12-27T12:30:00Z', envio: 'x', chave: CHAVE, anuncio: ID, de: 100, para: 120, resultado: 'enviando' }) + '\n'); assert.deepStrictEqual([linha(d).mudanca.resultado, /reiniciou/.test(linha(d).mudanca.motivo), linha(d).mudar], ['nao_confirmado', true, 120]);
  f = ml({ item: { price: 120 } }); assert.deepStrictEqual([(await manda(d, f)).resultado, f.escritas.length, linha(d).mudar], ['confirmado', 0, null]);

  /* ═══ E ═══ */
  process.env.ADMIN_KEY = 'adm-pr'; const ja = Date.now(), e = pasta({ agora: ja }), g = ml(), N = require('../lib/checkout/noturna-empresa'), cria = (o) => N.criarNoturna(Object.assign({ empresa: 'amb', prefixo: '/x', cacheDir: e, fetch: g, garantirTokenML: async () => 'tk-secreto', VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: (s) => s.nome === 'diego', json: (z, s, o2) => { z.s = s; z.o = o2; } }, o));
  const nn = cria(), chama = async (n, metodo, c2, h) => { const z = {}; await n.rotas({ method: metodo, headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, z, new URL('http://h/x' + c2)); return z; }, ir = '/agentes-preco-mudar?chave=' + encodeURIComponent(CHAVE) + '&de=100&preco=120';
  assert.deepStrictEqual([(await chama(nn, 'POST', ir, { cookie: 'lucas' })).s, (await chama(nn, 'POST', ir, { 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, (await chama(nn, 'POST', ir.replace('=120', '=abc'))).s, (await chama(nn, 'POST', ir.replace('=120', '=121'))).s, (await chama(cria({ garantirTokenML: undefined }), 'POST', ir)).s, (await chama(cria({ empresa: 'good' }), 'POST', ir)).s, (await chama(nn, 'GET', '/agentes-preco-envio?envio=1')).s, g.escritas.length], [404, 403, 400, 409, 503, 403, 404, 0]);
  let z = await chama(nn, 'POST', ir); assert.strictEqual(z.s, 202); const q = '/agentes-preco-envio?envio=' + z.o.envio; assert.strictEqual((await chama(nn, 'GET', q, { cookie: 'lucas' })).s, 404); z = await chama(nn, 'GET', q); assert.ok(z.o.rodando && !z.o.simulacao); await E._fim(q.split('=')[1]); z = await chama(nn, 'GET', q); assert.deepStrictEqual([z.o.resultado, z.o.simulacao.propostas[0].mudanca.resultado, g.escritas.length], ['confirmado', 'confirmado', 1]);

  /* ═══ F ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, ouve = {}, pediu = [], espera = [], d6 = pasta(), geral = require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: d6, readJson, agora, env: {}, dias: 30 }); let muda = 'ok', and = { ok: true, rodando: true, resultado: 'enviando' };
    geral.simulacao.propostas.push(Object.assign({}, geral.simulacao.propostas[0], { chave: 'subir_preco|MLB2|', anuncio: 'MLB2', mudar: 130 }), Object.assign({}, geral.simulacao.propostas[0], { chave: 'baixar_preco|MLB3|', anuncio: 'MLB3', mudar: null, mudar_la: true }));
    const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); } };
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c2 = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c2); if (/preco-mudar/.test(c2) && muda === 'cai') throw new TypeError('x'); const j = /preco-mudar/.test(c2) ? (muda === 'ok' ? { ok: true, envio: 'e1' } : { ok: false, erro: muda }) : /preco-envio/.test(c2) ? and : /fatura/.test(c2) ? { ok: true, disponivel: false, motivo: 'x' } : Object.assign({ ok: true }, geral); return { status: 200, json: async () => JSON.parse(JSON.stringify(j)) }; }, (fn) => { espera.push(fn); return 1; }, () => {});
    const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return el.listaP ? el.listaP.innerHTML : ''; }, posts = () => pediu.filter((x) => /^POST/.test(x));
    await folga(); await clica({ dataset: { aba: 'propostas' } }); assert.ok(/data-mudar="subir_preco\|MLB10001\|">Mudar no ML pra R\$\s120,00</.test(el.vista.innerHTML) && /um anúncio por vez/.test(el.vista.innerHTML) && (el.vista.innerHTML.match(/Este, mude no Mercado Livre: abaixo de R\$ 79/g) || []).length === 1, el.vista.innerHTML.slice(0, 900));
    assert.ok(/<span class="selo bom">✓ Você concordou<\/span> <button type="button" data-opina=""[^>]*>Desfazer<\/button>/.test(el.vista.innerHTML), 'o selo é uma coisa e o botão é outra');
    assert.ok(el.vista.innerHTML.includes('MLB10001 <a class="verml" href="https://produto.mercadolivre.com.br/MLB-10001-_JM" target="_blank" rel="noopener">Ver no ML ↗</a>'), 'cada anúncio tem o botão que abre ele no Mercado Livre');
    let h = await clica({ dataset: { mudar: CHAVE } }); assert.deepStrictEqual(posts(), ['POST /agentes-preco-mudar?chave=' + encodeURIComponent(CHAVE) + '&de=100&preco=120'], 'um clique, sem confirmação extra'); assert.ok(/conferindo e mudando/.test(h) && (h.match(/data-mudar="[^"]+" disabled/g) || []).length === 2);
    await clica({ dataset: { mudar: 'subir_preco|MLB2|' } }); assert.strictEqual(posts().length, 1, 'enquanto um muda, o outro espera');
    const feita = JSON.parse(JSON.stringify(geral.simulacao)); Object.assign(feita.propostas[0], { mudar: null, mudanca: { preco: 120, resultado: 'confirmado', motivo: 'lucro de <b>' } }); and = { ok: true, rodando: false, resultado: 'confirmado', motivo: 'x', simulacao: feita }; espera.pop()(); await folga(); h = el.listaP.innerHTML;
    assert.ok(/✓ No Mercado Livre a R\$\s120,00: lucro de &lt;b&gt;\./.test(h) && !h.includes('data-mudar="' + CHAVE) && (h.match(/>Desfazer</g) || []).length === 2, 'feito: sem botão e sem desfazer a opinião');
    
    /* o disco falhou e a proposta volta sem registro: o motivo continua na linha (Codex #2192) */
    and = { ok: true, rodando: false, resultado: 'nao_enviado', motivo: 'nada foi enviado: disco cheio', simulacao: JSON.parse(JSON.stringify(feita)) }; h = await clica({ dataset: { mudar: 'subir_preco|MLB2|' } }); assert.ok(/Não mudou: nada foi enviado: disco cheio\./.test(h), h);
    muda = 'já tem uma mudança em andamento'; h = await clica({ dataset: { mudar: 'subir_preco|MLB2|' } }); assert.ok(/Não mudou: já tem uma mudança em andamento\./.test(h) && /data-mudar="subir_preco\|MLB2\|">/.test(h)); muda = 'cai'; h = await clica({ dataset: { mudar: 'subir_preco|MLB2|' } }); assert.ok(/Sem confirmação: a conexão caiu/.test(h)); }

  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true });
  console.log('ok — mudar o preço no ML: só o preço que o dono aceitou, no clique dele, na empresa liberada; confere ao vivo, anota antes, envia uma vez, e só diz "feito" depois de ver no ML');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
