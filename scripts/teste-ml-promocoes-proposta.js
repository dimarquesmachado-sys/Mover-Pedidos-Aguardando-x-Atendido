'use strict';
/* 🏷️ ENTRAR NA PROMOÇÃO DIRETO DA PROPOSTA (28/12/2026), com o código de produção e um ML de mentira que guarda o estado. O dono: "Pq nessa o mlivre nada mudou?" · "Indicar se é pq a promoção começa em
   outro dia … e até dizer quando termina". A: a data · B: o que o botão faz · C: entrar, sair e o anúncio novo · D: as rotas · E: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const X = require('../lib/ml-promocoes-proposta'), PE = require('../lib/ml-promocoes-envio'), V = require('../lib/vendedor-simulacao'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), CF = require('../lib/agente-preco-config');
const dirs = [], cent = (v) => Math.round(v * 100) / 100, readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } }, nb = (t) => String(t).replace(/\u00a0/g, ' ');
const poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, typeof o === 'string' ? o : JSON.stringify(o)); };
const agora = Date.parse('2026-12-28T10:00:00-03:00'), ID = 'MLB10001', PROMO = 'P-MLB1', diaDe = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const tarifa = (p) => ({ listing_type_id: 'gold_pro', sale_fee_amount: cent(p * 0.16), sale_fee_details: { percentage_fee: 16, fixed_fee: 0 } });
/* 200 → 190 na oferta: com custo 95, a margem fica por volta de 12%; a mínima é 20% */
function pasta(o) {
  const x = Object.assign({ tipo: 'DEAL', perfil: 'novo', resposta: '', valor: '', custo: 95, flex: false, prop: {}, promo: {}, agora }, o), d = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-prop-')), dia = diaDe(x.agora), lido = new Date(x.agora - 7200000).toISOString(); dirs.push(d);
  const a = { id: ID, titulo: 'Carrinho', categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: true, flex: x.flex, foto: null, skus: ['A'], sem_sku: 0, estoque: 9, preco: 200, preco_cheio: null };
  poe(d, path.join(LA.PASTA, dia + '.json'), { dia, lido_em: lido, site: 'MLB', nivel: '5_green', anuncios: [a], tarifas: { [LA.chaveTarifa(a)]: tarifa(200) }, pesos: { A: { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [] });
  poe(d, '_custos.json', { A: { custo: x.custo } }); poe(d, '_config-fiscal.json', { aliquotas: { [dia.slice(0, 7)]: 10 }, flex: { ml: x.motoboy || 12 } }); CF.gravarMinima(d, { empresa: 'ambtotal', pct: 20, rs: 0 });
  poe(d, path.join(PR.PASTA, dia + '.json'), { dia, lido_em: lido, promocoes: [Object.assign({ id: PROMO, type: x.tipo, name: 'Verão', status: 'pending', start_date: '2027-01-05T03:00:00Z', finish_date: '2027-01-18T20:00:00Z', anuncios: [{ id: ID, status: 'candidate', original_price: 200, min_discounted_price: 100, max_discounted_price: 190, price: 190 }] }, x.promo)] });
  const p = Object.assign({ chave: 'entrar_promo|' + ID + '|' + PROMO, tipo: 'entrar_promo', anuncio: ID, titulo: 'Carrinho', sku: 'A', de: 200, para: 190, promo: PROMO, perfil: x.perfil ? { id: x.perfil, diz: 'anúncio novo' } : null, fazer: 'Entrar', motivo: 'm', nivel: 'oportunidade', depois: [], estoque: 9, foto: null, tipo_anuncio: 'Premium' }, x.prop);
  poe(d, path.join(V.PASTA, dia + '.json'), { dia, feito_em: lido, analisados: 1, avisos: [], propostas: [p] });
  if (x.resposta) V.responder({ empresa: 'ambtotal', CACHE_DIR: d, readJson, chave: p.chave, de: p.de, para: p.para, resposta: x.resposta, valor: x.valor, nota: x.valor ? '' : 'n', quem: 'diego', agora: x.agora });
  return d;
}
function ml(o) {
  const x = o || {}, est = Object.assign({ id: ID, status: 'candidate', price: 190, original_price: 200, min_discounted_price: 100, max_discounted_price: 190 }, x.item), escritas = [];
  const f = async (url, op) => { const u = new URL(url), r = (status, c) => ({ status, json: async () => JSON.parse(JSON.stringify(c)) }); assert.strictEqual(op.headers.Authorization, 'Bearer tk-secreto');
    if (!op.method || op.method === 'GET') { if (/listing_prices/.test(u.pathname)) return r(200, tarifa(+u.searchParams.get('price'))); if (x.lista) return r(x.lista, {}); return r(200, { results: [est], paging: { total: 1 } }); }
    escritas.push([op.method, u.pathname, op.body ? JSON.parse(op.body) : null]); const y = x.escreve && x.escreve(est); if (y === 'cai') throw new Error('ECONNRESET'); if (y) return r(y.status, y.corpo || {});
    if (op.method === 'POST') Object.assign(est, { status: 'pending', price: JSON.parse(op.body).deal_price }); else Object.assign(est, { status: x.depois || 'candidate', price: 0 }); return r(200, {}); };
  return Object.assign(f, { escritas, est });
}
const base = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {}, pausaMs: 0, agora, env: {}, quem: 'diego' }, o);
const linha = (d, o) => V.paraTela(Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora }, o)).propostas[0], CH = 'entrar_promo|' + ID + '|' + PROMO;
const vai = async (d, f, o) => { const p = linha(d), q = p.promo_fazer || { acao: 'sair', preco: null }, c = X.comecar(base(d, f, Object.assign({ chave: p.chave, de: 200, acao: q.acao, preco: q.preco }, o))); if (!c.ok) return c; await X._fim(c.envio); return X.andamento(c.envio); };
const ENTRA = ['POST', '/seller-promotions/items/' + ID, { promotion_id: PROMO, promotion_type: 'DEAL', deal_price: 190 }];

(async () => {
  /* ═══ A ═══ */
  const q = (p) => { const w = X.quando(p, '2026-12-28'); return [w.por_vir, w.de, w.diz]; };
  assert.deepStrictEqual([{ status: 'pending', start_date: '2027-01-05T03:00:00Z', finish_date: '2027-01-18T20:00:00Z' }, { status: 'pending', finish_date: '2027-01-18T20:00:00Z' }, { status: 'started', start_date: '2026-12-01T03:00:00Z', finish_date: '2027-01-18T20:00:00Z' }, { status: 'started', start_date: 'x' }, { status: 'pending' }, { status: 'pending', start_date: '2027-01-05T03:00:00Z' }, null].map(q),
    [[true, '2027-01-05', 'A promoção começa em 05/01 e acaba em 18/01.'], [true, null, 'A promoção ainda não começou; acaba em 18/01.'], [false, null, 'A promoção já está valendo e acaba em 18/01.'], [false, null, ''], [true, null, 'A promoção ainda não começou.'], [true, '2027-01-05', 'A promoção começa em 05/01.'], [false, null, '']]);
  assert.strictEqual(X.quando({ start_date: '2026-12-28T03:00:00Z', status: 'pending' }, '2026-12-28').por_vir, false, 'a que começa hoje já está valendo');

  /* ═══ B ═══ */
  const b = (o) => { const p = linha(pasta(o)); return [p.promo_fazer, p.promo_abrir, p.promo_desfazer]; };
  assert.deepStrictEqual([b(), b({ resposta: 'sim' }), b({ resposta: 'nao' }), b({ resposta: 'outro', valor: '180' }), b({ resposta: 'outro' })], [[{ acao: 'entrar', preco: 190 }, false, false], [{ acao: 'entrar', preco: 190 }, false, false], [null, false, false], [{ acao: 'entrar', preco: 180 }, false, false], [null, false, false]]);
  assert.deepStrictEqual([b({ tipo: 'SMART' })[0], b({ tipo: 'SMART', resposta: 'outro', valor: '180' })[0], b({ tipo: 'LIGHTNING' }), b({ tipo: 'SMART_LIGHTNING' }), b({ promo: { id: 'P-OUTRA' } })], [{ acao: 'entrar', preco: 190 }, null, [null, true, false], [null, true, false], [null, false, false]], 'onde o preço é do ML não há outro preço; a relâmpago pede unidades');
  const SAIR = { chave: 'sair_promo|' + ID + '|' + PROMO, tipo: 'sair_promo', para: 210 }; assert.deepStrictEqual([b({ prop: SAIR }), b({ prop: SAIR, resposta: 'nao' })], [[{ acao: 'sair', preco: null }, false, false], [null, false, false]]);
  process.env.ML_PROMOCOES_ENVIO = 'desligada'; { const d = pasta(); assert.deepStrictEqual([linha(d).promo_fazer, X.comecar(base(d, ml(), { chave: CH, de: 200, acao: 'entrar', preco: 190 })).status], [null, 403]); } delete process.env.ML_PROMOCOES_ENVIO;
  { const d = pasta(); fs.mkdirSync(path.join(d, PE.PASTA, '2026-12.jsonl'), { recursive: true }); assert.strictEqual(linha(d).promo_fazer, null, 'registro ilegível: não se sabe'); }

  /* ═══ C ═══ */
  let d = pasta(), f = ml(), a; for (const o of [{ preco: 189 }, { de: 201 }, { chave: 'x' }, { acao: 'sair', preco: null }]) assert.strictEqual((await vai(d, f, o)).status, 409, 'o preço, o anúncio e a promoção vêm da proposta guardada'); assert.deepStrictEqual([f.escritas, linha(d).resposta], [[], null]);
  const dois = [vai(d, f), vai(d, f)]; a = await dois[0]; assert.strictEqual((await dois[1]).status, 409, 'uma por vez'); assert.deepStrictEqual([a.resultado, a.rodando, f.escritas], ['confirmado', false, [ENTRA]], a.motivo);
  { const p = linha(d); assert.deepStrictEqual([p.resposta, p.mudanca.resultado, p.mudanca.preco, p.promo_fazer, p.promo_desfazer], ['sim', 'entrou', 190, null, true], 'um clique concorda e entra, mesmo abaixo da mínima: é anúncio novo'); assert.ok(/^vai entrar em 05\/01, quando a promoção começar, a R\$ 190,00, com lucro de R\$ [\d,]+ \([\d,]+%\)\. Acaba em 18\/01$/.test(nb(p.mudanca.motivo)), p.mudanca.motivo); }
  const diario = (dd) => fs.readFileSync(path.join(dd, PE.PASTA, '2026-12.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); assert.deepStrictEqual([diario(d).map((x) => x.resultado), diario(d)[0].quem, diario(d)[0].promo], [['enviando', 'enviado', 'confirmado'], 'diego', PROMO]); assert.ok(!/tk-secreto/.test(JSON.stringify(diario(d))));
  assert.strictEqual((await vai(d, f, { acao: 'entrar', preco: 190 })).status, 409, 'já entrou'); 
  /* sair, e entrar de novo */
  a = await vai(d, f, { acao: 'sair', preco: null }); assert.deepStrictEqual([a.resultado, f.escritas.length, f.escritas[1][0], linha(d).mudanca.resultado, linha(d).promo_fazer, linha(d).promo_desfazer], ['confirmado', 2, 'DELETE', 'saiu', { acao: 'entrar', preco: 190 }, false]); a = await vai(d, f); assert.deepStrictEqual([a.resultado, f.escritas.length, linha(d).promo_desfazer], ['confirmado', 3, true]);
  { const e = pasta(), g = ml({ depois: 'finished' }); await vai(e, g); await vai(e, g); assert.deepStrictEqual([linha(e).mudanca.resultado, linha(e).promo_fazer, linha(e).promo_desfazer], ['saiu', null, false], 'o ML não convidou de novo: não há botão'); }
  /* a saída que falhou: segue dentro */
  { const e = pasta(), g = ml(); await vai(e, g); const g2 = ml({ item: { status: 'pending' }, escreve: () => ({ status: 400, corpo: { message: 'nope' } }) }); a = await vai(e, g2); assert.deepStrictEqual([a.resultado, linha(e).mudanca.resultado, linha(e).promo_desfazer], ['recusado', 'recusado', true]); }
  /* uma leitura mais nova da promoção é quem diz */
  { const arq = path.join(d, PR.PASTA, '2026-12-28.json'), j = readJson(arq); j.lido_em = new Date(agora + 60000).toISOString(); poe(d, path.join(PR.PASTA, '2026-12-28.json'), j); assert.deepStrictEqual([linha(d).mudanca, linha(d).promo_fazer], [null, { acao: 'entrar', preco: 190 }]); }
  /* o que não é novo segue preso à mínima; o novo, só ao prejuízo, em qualquer entrega */
  const barra = async (o, m, motivo) => { const e = pasta(o), g = ml(m), y = await vai(e, g); assert.deepStrictEqual([y.resultado, g.escritas.length, linha(e).mudanca.resultado], ['nao_enviado', 0, 'nao_enviado'], motivo + ' → ' + JSON.stringify(y)); assert.ok(motivo.test(nb(y.motivo)) && linha(e).promo_fazer, y.motivo); };
  await barra({ perfil: 'escondido' }, {}, /abaixo da sua margem mínima/); await barra({ perfil: null }, {}, /abaixo da sua margem mínima/); await barra({ custo: 130 }, {}, /^dá prejuízo$/); await barra({ flex: true, motoboy: 90 }, {}, /pelo Flex dá prejuízo de até R\$ [\d,]+/); { const e = pasta({ flex: true }), g = ml(); assert.strictEqual((await vai(e, g)).resultado, 'confirmado'); }
  await barra({}, { item: { max_discounted_price: 180 } }, /não aceita acima de R\$ 180,00/); await barra({}, { item: { status: 'started', price: 150 } }, /já está dentro/); await barra({}, { item: { status: 'finished' } }, /não deixa entrar agora/);
  /* já estava lá: diz, não escreve, e não conta como o 1º envio que deu certo */
  { const e = pasta(), g = ml({ item: { status: 'pending' } }); a = await vai(e, g); assert.deepStrictEqual([a.resultado, a.motivo, g.escritas.length, linha(e).mudanca.resultado, linha(e).promo_desfazer, PE.jaDeuCerto(e, 'DEAL')], ['confirmado', 'já estava na promoção', 0, 'entrou', true, false]); }
  /* a proposta de sair */
  { const e = pasta({ prop: SAIR }), g = ml({ item: { status: 'started' } }); a = await vai(e, g); assert.deepStrictEqual([a.resultado, g.escritas.length, linha(e).mudanca.resultado, linha(e).promo_fazer, linha(e).promo_desfazer, linha(e).resposta], ['confirmado', 1, 'saiu', null, false, 'sim']); const e2 = pasta({ prop: SAIR }), g2 = ml(); a = await vai(e2, g2); assert.deepStrictEqual([a.resultado, a.motivo, g2.escritas.length], ['confirmado', 'já estava fora da promoção', 0]); }
  /* a dúvida e a recusa */
  { let e = pasta(), g = ml({ escreve: () => 'cai' }); a = await vai(e, g); assert.deepStrictEqual([a.resultado, g.escritas.length, linha(e).mudanca.resultado, !!linha(e).promo_fazer], ['nao_confirmado', 1, 'nao_confirmado', true]); e = pasta(); g = ml({ escreve: () => ({ status: 400, corpo: { message: 'nope' } }) }); a = await vai(e, g); assert.ok(a.resultado === 'recusado' && /recusou \(400: nope\)/.test(a.motivo)); e = pasta(); g = ml({ lista: 500 }); a = await vai(e, g); assert.deepStrictEqual([a.resultado, /nada foi enviado: .*500/.test(a.motivo), g.escritas.length], ['nao_enviado', true, 0]);
    e = pasta(); poe(e, path.join(V.PASTA, '_respostas.json'), 'x'); g = ml(); assert.deepStrictEqual([(await vai(e, g)).status, g.escritas.length], [500, 0], 'sem guardar a resposta, não entra'); }

  /* ═══ D ═══ */
  { process.env.ADMIN_KEY = 'adm-pp'; const e = pasta({ agora: Date.now(), promo: { start_date: new Date(Date.now() + 9 * 864e5).toISOString(), finish_date: new Date(Date.now() + 20 * 864e5).toISOString() } }), g = ml(), N = require('../lib/checkout/noturna-empresa'), nn = N.criarNoturna({ empresa: 'amb', prefixo: '/x', cacheDir: e, fetch: g, garantirTokenML: async () => 'tk-secreto', VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: (s) => s.nome === 'diego', json: (z, s, o2) => { z.s = s; z.o = o2; } });
    const chama = async (m, c, h) => { const z = {}; await nn.rotas({ method: m, headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, z, new URL('http://h/x' + c)); return z; }, ir = '/agentes-promo-proposta?chave=' + encodeURIComponent(CH) + '&de=200&acao=entrar&preco=190';
    assert.deepStrictEqual([(await chama('POST', ir, { cookie: 'lucas' })).s, (await chama('POST', ir, { 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, (await chama('POST', ir.replace('entrar&', 'x&'))).s, (await chama('POST', ir.replace('=190', '='))).s, (await chama('POST', ir.replace('=190', '=191'))).s, g.escritas.length], [404, 403, 400, 400, 409, 0]);
    let z = await chama('POST', ir); assert.strictEqual(z.s, 202, JSON.stringify(z.o)); const w = '/agentes-preco-envio?envio=' + z.o.envio; await X._fim(z.o.envio); z = await chama('GET', w); assert.deepStrictEqual([z.o.resultado, z.o.simulacao.propostas[0].mudanca.resultado, g.escritas.length], ['confirmado', 'entrou', 1], JSON.stringify(z.o).slice(0, 400));
    z = await chama('POST', '/agentes-promo-proposta?chave=' + encodeURIComponent(CH) + '&de=200&acao=sair'); assert.strictEqual(z.s, 202); await X._fim(z.o.envio); assert.strictEqual(g.escritas.length, 2); }

  /* ═══ E ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, ouve = {}, pediu = [], d6 = pasta(), f6 = ml(), geral = require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: d6, readJson, agora, env: {}, dias: 30 });
    assert.deepStrictEqual(geral.promocoes.lista.map((x) => [x.comeca, x.quando]), [['2027-01-05', 'A promoção começa em 05/01 e acaba em 18/01.']]);
    geral.simulacao.propostas.push(Object.assign({}, geral.simulacao.propostas[0], { chave: 'entrar_promo|MLB2|LGH-MLB1000', anuncio: 'MLB2', promo: 'LGH-MLB1000', promo_fazer: null, promo_abrir: true }));
    const serve = async (rota) => { const u = new URL('http://h' + rota), v = (k) => u.searchParams.get(k); if (/promo-proposta/.test(u.pathname)) { const c = X.comecar(base(d6, f6, { chave: v('chave'), de: +v('de'), acao: v('acao'), preco: v('preco') ? +v('preco') : null })); if (!c.ok) return { ok: false, erro: c.erro }; await X._fim(c.envio); return { ok: true, envio: c.envio }; }
      if (/preco-envio/.test(u.pathname)) return Object.assign({ ok: true }, X.andamento(v('envio')), { simulacao: V.paraTela({ empresa: 'ambtotal', CACHE_DIR: d6, readJson, agora }) }); return /fatura/.test(rota) ? { ok: true, disponivel: false, motivo: 'x' } : Object.assign({ ok: true }, geral); };
    const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); } };
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c); const j = JSON.parse(JSON.stringify(await serve(c))); return { status: 200, json: async () => j }; }, (fn) => { setImmediate(fn); return 1; }, () => {});
    const folga = async () => { for (let i = 0; i < 150; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return el.listaP ? el.listaP.innerHTML : ''; }, posts = () => pediu.filter((x) => /^POST/.test(x));
    await folga(); await clica({ dataset: { aba: 'propostas' } }); let h = nb(el.vista.innerHTML); assert.ok(/data-mudar="entrar_promo\|MLB10001\|P-MLB1">Entrar na promoção a R\$ 190,00</.test(h) && /data-promo="LGH-MLB1000">Abrir a promoção<.*unidades reservar/.test(h) && /<b>Entrar na promoção<\/b> valem no Mercado Livre na hora/.test(h), h.slice(0, 3000)); assert.ok(!/undefined|NaN/.test(h.replace(/<[^>]*>/g, '')));
    await clica({ id: 'marcarP' }); assert.ok(/id="mudarP" class="forte">Mudar 1 no ML</.test(el.barraP.innerHTML), 'entra no "mudar vários"'); h = nb(await clica({ id: 'mudarP' })); assert.deepStrictEqual(posts(), ['POST /agentes-promo-proposta?chave=' + encodeURIComponent(CH) + '&de=200&acao=entrar&preco=190']);
    assert.ok(/✓ Vai entrar em 05\/01, quando a promoção começar, a R\$ 190,00, com lucro de R\$ /.test(h) && /data-sair-promo="entrar_promo\|MLB10001\|P-MLB1">Sair da promoção</.test(h) && !/>Entrar na promoção a/.test(h) && !/>Desfazer</.test(h), h);
    h = nb(await clica({ dataset: { sairPromo: CH } })); assert.ok(/&acao=sair$/.test(posts()[1]) && /↩ Fora da promoção no Mercado Livre\./.test(h) && />Entrar na promoção a R\$ 190,00</.test(h), h); assert.strictEqual(f6.escritas.length, 2);
    h = nb(await clica({ dataset: { aba: 'promocoes' } }) && el.vista.innerHTML); assert.ok(/<small>começa em 05\/01<\/small>até 18\/01/.test(h), h.slice(0, 1500)); }

  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true });
  console.log('ok — entrar na promoção direto da proposta: um clique, no preço e na promoção guardados; o anúncio novo pode ficar abaixo da mínima, nunca no prejuízo; diz quando começa e quando acaba, e dá pra sair');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
