'use strict';
/* 🤖 O PAINEL DOS AGENTES VENDEDORES (25/12/2026), com o código de produção.
   A: Ads (somas, dia sem foto, métrica ausente, período anterior, a régua) · B: promoções, anúncios, Shopee, propostas · C: o estado de cada
   agente · D: o que merece o olho · E: a fatura · F: as rotas (só admin, sem rede, sem gravar) · G: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const P = require('../lib/agentes-painel'), ROTAS = require('../lib/checkout/rotas-agentes'), COLETA = require('../lib/ads-coleta'), PROMO = require('../lib/ml-promocoes-leitura');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agentes-')); dirs.push(d); return d; };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const poe = (d, arq, o) => { const a = path.join(d, arq); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, typeof o === 'string' ? o : JSON.stringify(o)); };
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const HOJE = '2026-12-25', agora = Date.parse('2026-12-25T10:00:00-03:00');
const met = (cost, total_amount, clicks) => ({ cost, total_amount, clicks, prints: clicks * 100, units_quantity: 1 });
const camp = (campanha, m, o) => Object.assign({ campanha, nome: 'C' + campanha, status: 'active', orcamento_dia: 10, roas_alvo: null, metricas: m }, o);
const ads = (d, dia, campanhas) => poe(d, path.join(COLETA.PASTA, dia + '.json'), { dia, campanhas, grupos: [] });
const montar = (d, o) => P.montar(Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {}, dias: 7 }, o));

(async () => {
  /* ═══ A ═══ hoje 25/12, a leitura é do D-2: 7 dias = 17 a 23/12; antes = 10 a 16/12 */
  const d = pasta();
  for (let i = 0; i < 14; i++) ads(d, mais('2026-12-10', i), [camp('1', met(i < 7 ? 5 : 10, 100, 10), { roas_alvo: 8 }), camp('2', met(1, 0, 1), { nome: i === 13 ? 'Nova' : 'Velha' })]);
  ads(d, '2026-12-24', [camp('1', met(9999, 1, 1))]);   /* fora da janela */
  let x = montar(d);
  assert.deepStrictEqual([x.ads.de, x.ads.ate, x.ads.dias_lidos, x.ads.primeira_foto], ['2026-12-17', '2026-12-23', 7, '2026-12-10']);
  assert.deepStrictEqual(x.ads.total, { gasto: 77, vendas: 700, cliques: 77, vistas: 7700, unidades: 14, retorno: 9.09, custo_pct: 11, por_clique: 1 });
  assert.strictEqual(x.ads.anterior.gasto, 42);
  assert.deepStrictEqual(x.ads.campanhas.map((c) => [c.id, c.nome, c.gasto, c.saude.nivel]), [['1', 'C1', 70, 'bom'], ['2', 'Nova', 7, 'cedo']], 'da maior pra menor; o nome é o da foto mais nova');
  assert.deepStrictEqual(x.ads.por_dia[0], { dia: '2026-12-17', gasto: 11, vendas: 100 });
  fs.unlinkSync(path.join(d, COLETA.PASTA, '2026-12-12.json')); assert.strictEqual(montar(d).ads.anterior, null, 'falta um dia de antes: sem comparação');
  poe(d, path.join(COLETA.PASTA, '2026-12-18.json'), '{'); x = montar(d); assert.deepStrictEqual([x.ads.dias_lidos, x.ads.total.gasto, x.ads.anterior], [6, 66, null], 'foto ilegível é dia não lido');
  ads(d, '2026-12-18', [camp('1', { cost: 10, clicks: 1 })]); x = montar(d); assert.deepStrictEqual([x.ads.total.vendas, x.ads.total.retorno, x.ads.total.gasto, x.ads.campanhas[0].saude.nivel], [null, null, 76, 'sem_dado'], 'venda ausente não vira zero');
  { const v = montar(pasta()); assert.deepStrictEqual([v.ads.total, v.ads.dias_lidos, v.shopee, v.anuncios, v.promocoes.dia, v.atencoes], [null, 0, null, null, null, []], 'pasta vazia: sem dado, sem alarme'); }
  const s = (gasto, vendas, alvo) => P.saude({ gasto, vendas, alvo, retorno: gasto > 0 ? vendas / gasto : null }).nivel;
  assert.deepStrictEqual([s(0, 0), s(19.99, 0), s(20, 0), s(10, 9), s(10, 50, 8), s(10, 80, 8), s(10, 50, null), s(null, 1)], ['parada', 'cedo', 'ruim', 'ruim', 'atencao', 'bom', 'bom', 'sem_dado']);
  assert.throws(() => montar(d, { dias: 8 }), /período/);
  /* os períodos (25/12): os fechados param no último dia fechado; os nomeados e o escolhido vão até o dia dito */
  const j = (o) => { const v = P.janela(o, HOJE); return v && [v.dias, v.ads[0], v.ads[1], v.shopee[1], v.parcial]; };
  assert.deepStrictEqual([j({}), j({ dias: 180 }), j({ per: 'hoje' }), j({ per: 'ontem' }), j({ per: '3dias' }), j({ per: 'ano' }), j({ de: '2026-12-01', ate: '2026-12-10' }), j({ de: '2026-12-20', ate: '2026-12-24' })],
    [[30, '2026-11-24', '2026-12-23', '2026-12-24', false], [180, '2026-06-27', '2026-12-23', '2026-12-24', false], [1, HOJE, HOJE, HOJE, true], [1, '2026-12-24', '2026-12-24', '2026-12-24', true], [3, '2026-12-23', HOJE, HOJE, true], [359, '2026-01-01', HOJE, HOJE, true], [10, '2026-12-01', '2026-12-10', '2026-12-10', false], [5, '2026-12-20', '2026-12-24', '2026-12-24', true]]);
  for (const o of [{ per: 'mes' }, { per: '' }, { per: 'hoje', de: HOJE, ate: HOJE }, { de: HOJE }, { ate: HOJE }, { de: HOJE, ate: '2026-12-24' }, { de: HOJE, ate: '2026-12-26' }, { de: '2026-02-30', ate: HOJE }, { de: '2024-01-01', ate: HOJE }, { de: 'x', ate: 'y' }]) assert.strictEqual(P.janela(o, HOJE), null, JSON.stringify(o));
  { const v = pasta(), lido = '2026-12-25T12:50:00.000Z', par = (dia, c) => ({ dia, lido_em: lido, campanhas: [camp('1', met(c, 10 * c, 1))] });
    for (let i = 0; i < 6; i++) ads(v, mais('2026-12-18', i), [camp('1', met(10, 100, 5))]);
    poe(v, path.join(COLETA.PASTA, 'parciais.json'), { dias: { '2026-12-23': par('2026-12-23', 500), '2026-12-24': par('2026-12-24', 4), [HOJE]: par(HOJE, 2) } });
    const t = (o) => { const a = montar(v, Object.assign({ dias: undefined }, o)).ads; return [a.dias_lidos, a.dias, a.total && a.total.gasto, a.parcial_em]; };
    assert.deepStrictEqual([t({ per: 'hoje' }), t({ per: 'ontem' }), t({ per: '3dias' }), t({ de: '2026-12-22', ate: '2026-12-23' })], [[1, 1, 2, lido], [1, 1, 4, lido], [3, 3, 16, lido], [2, 2, 20, null]], 'a foto fechada vence o parcial');
    assert.strictEqual(montar(v, { dias: undefined, per: '3dias' }).ads.anterior, null, 'parcial não se compara com dia fechado');
    assert.strictEqual(montar(v, { dias: undefined, per: 'ontem', agora: agora + 864e5 }).ads.total.gasto, 2); assert.strictEqual(montar(v, { dias: undefined, per: '3dias', agora: agora + 2 * 864e5 }).ads.dias_lidos, 0, 'parcial velho não serve de dia fechado');
    const f = montar(v, { dias: 180 }).ads; assert.deepStrictEqual([f.dias_lidos, f.faltam, f.primeiro_legivel, f.lendo], [6, 83, '2026-09-26', null], '90 dias legíveis, menos ontem, anteontem e os lidos');
    assert.strictEqual(montar(v, { empresa: 'good', dias: 90 }).ads.faltam, 0, 'sem leitura liberada, não há o que oferecer');
    ads(v, '2026-12-24', [camp('1', met(7, 70, 5))]); assert.deepStrictEqual(t({ per: 'ontem' }), [1, 1, 7, null], 'ontem lido inteiro à mão vence o parcial'); }

  /* ═══ B ═══ */
  const it = (id, status, ml, o) => Object.assign({ id, status, original_price: 100, price: 80, meli_percentage: ml, seller_percentage: 10 }, o);
  poe(d, path.join(PROMO.PASTA, HOJE + '.json'), { dia: HOJE, promocoes: [
    { id: 'P-1', type: 'SMART', name: 'Verão', status: 'started', finish_date: '2026-12-28T02:00:00Z', anuncios: [it('MLB1', 'candidate', 5), it('MLB2', 'candidate', 20), it('MLB3', 'started', 30), it('MLB4', 'pending', 9), it('MLB5', 'candidate', 0), it('x"y', 'candidate', 50)] },
    { id: 'P-2', type: 'DEAL', status: 'started', finish_date: '2027-01-30T02:00:00Z', anuncios: [it('MLB1', 'candidate')] }] });
  const foto = (ativos, o) => Object.assign({ em: 'x', total: 67, por_situacao: { ativos, pausados: 6, inativos_por_pendencia_ou_infracao: 7 }, perdendo_exposicao: 1, no_full_ativos: 10 }, o);
  poe(d, '_anuncios_ml.json', { dias: { '2026-12-20': foto(50), [HOJE]: foto(54) } });
  poe(d, '_shopee_ads.json', { dias: Object.fromEntries(['2026-12-18', '2026-12-24', '2026-12-25'].map((k) => [k, { dia: k, gasto: 10, cliques: 5, impressoes: 100, gmv_amplo: 90, pedidos_amplos: 1 }])) });
  x = montar(d);
  assert.deepStrictEqual(x.promocoes.lista.map((p) => [p.nome, p.tipo, p.ate, p.dentro, p.vai_entrar, p.pode_entrar, p.com_parte_do_ml]), [['Verão', 'Campanha com parte do ML', '2026-12-27', 1, 1, 4, 3], ['Campanha do ML', 'Campanha do ML', '2027-01-29', 0, 0, 1, 0]], 'o fim é o dia de São Paulo');
  assert.deepStrictEqual([x.promocoes.convites.map((c) => c.anuncio), x.promocoes.convites_total], [['MLB2', 'MLB1'], 2], 'só candidato com parte do ML e id de anúncio, do maior pro menor');
  assert.deepStrictEqual([x.anuncios.ativos, x.anuncios.mudou.ativos, x.anuncios.desde], [54, 4, '2026-12-20']);
  assert.deepStrictEqual([x.shopee.de, x.shopee.ate, x.shopee.dias_lidos, x.shopee.total.gasto, x.shopee.total.retorno], ['2026-12-18', '2026-12-24', 2, 20, 9]);
  assert.deepStrictEqual([x.decisoes.total, x.decisoes.vendedor.recomendacoes], [0, 0]);
  require('../lib/agente-preco-diario').registrar(d, { empresa: 'ambtotal', estrategia: 'cobertura', sku: 'A1', anuncio: 'MLB1', preco_atual: 100, preco_novo: 95, decisao: 'sombra', codigo: 'OK', motivo: 'gira pouco', efeito: 'simulada' }, { agora });
  assert.deepStrictEqual(montar(d).decisoes.lista.map((e) => [e.agente, e.sku, e.de, e.para, e.resultado, e.motivo]), [['Agente de preço', 'A1', 100, 95, 'só simulada', 'gira pouco']]);
  { const v = pasta(), casos = [['executar', 'nenhum', 'não foi feita'], ['executar', 'executada', 'feita'], ['executar', 'falhou', 'tentou e falhou'], ['aprovar', 'pendente_aprovacao', 'espera o seu sim'], ['recusar', 'nenhum', 'barrada'], ['nada', 'nenhum', 'nada a fazer']];
    casos.forEach(([decisao, efeito], i) => require('../lib/agente-preco-diario').registrar(v, { empresa: 'ambtotal', sku: 'S' + i, anuncio: 'MLB' + i, decisao, efeito, codigo: 'X' }, { agora: agora - i * 1000 }));
    assert.deepStrictEqual(montar(v).decisoes.lista.map((e) => e.resultado), casos.map((c) => c[2]), 'autorizada não é feita: vale o efeito gravado'); }

  /* ═══ C ═══ */
  const est = (v, id) => v.agentes.find((a) => a.id === id);
  assert.deepStrictEqual(x.agentes.map((a) => [a.id, a.estado]), [['ads', 'trabalhando'], ['promocoes', 'trabalhando'], ['anuncios', 'trabalhando'], ['margem', 'esperando'], ['piloto', 'esperando'], ['preco', 'esperando'], ['gaiola', 'esperando'], ['ia', 'desligado']]);
  assert.ok(x.agentes.every((a) => a.mexe === 'nada'));
  assert.strictEqual(est(montar(d, { empresa: 'good' }), 'ads').estado, 'desligado', 'a GOOD não tem a leitura liberada');
  for (const dd of [7, 30]) { const v = montar(d, { agora: agora + 9 * 864e5, dias: dd }); assert.deepStrictEqual([est(v, 'promocoes').estado, est(v, 'anuncios').estado, v.anuncios.dia], ['erro', 'erro', HOJE], 'parado há dias, em qualquer janela: ' + dd); }
  assert.strictEqual(montar(d, { agora: agora + 9 * 864e5 }).anuncios.mudou, null, 'fora da janela não há comparação');
  poe(d, path.join(PROMO.PASTA, HOJE + '.tentativa.json'), { dia: HOJE, inicio: '2026-12-25T05:00:00Z', erro: 'respondeu 429' }); assert.ok(/429/.test(est(montar(d), 'promocoes').detalhe));
  poe(d, path.join(PROMO.PASTA, HOJE + '.tentativa.json'), { dia: HOJE, inicio: '2026-12-20T05:00:00Z', erro: 'velho' }); assert.strictEqual(est(montar(d), 'promocoes').estado, 'trabalhando', 'a falha antiga já passou');
  { const v = pasta(); assert.strictEqual(est(montar(v), 'ads').estado, 'esperando');
    ads(v, '2026-12-23', [camp('1', met(1, 1, 1))]); for (let i = 0; i < 7; i++) poe(v, path.join(COLETA.PASTA, mais('2026-12-17', i) + '.tentativa.json'), { inicio: '2026-12-24T05:0' + i + ':00Z', erro: null });
    assert.strictEqual(est(montar(v), 'ads').estado, 'trabalhando'); poe(v, path.join(COLETA.PASTA, '2026-10-02.tentativa.json'), { inicio: '2026-12-25T12:00:00Z', erro: 'caiu' });
    assert.strictEqual(est(montar(v), 'ads').estado, 'erro', 'a releitura de um dia antigo que falhou hoje'); }

  /* ═══ D ═══ */
  for (let i = 0; i < 7; i++) ads(d, mais('2026-12-17', i), [camp('1', met(10, 20, 5), { roas_alvo: 8 }), camp('2', met(5, 0, 5)), camp('3', met(5, 100, 5)), camp('4', met(50, 0, 5), { status: 'paused' })]);
  x = montar(d);
  assert.deepStrictEqual(x.atencoes.map((a) => [a.nivel, a.onde]), [['ruim', 'ads'], ['atencao', 'ads'], ['atencao', 'anuncios'], ['atencao', 'anuncios'], ['atencao', 'promocoes'], ['oportunidade', 'promocoes']]);
  assert.ok(/"C2" gastou R\$ 35,00 e não vendeu/.test(x.atencoes[0].texto) && /acaba em 27\/12 com 1 anúncio dentro/.test(x.atencoes[4].texto), JSON.stringify(x.atencoes));

  /* ═══ E ═══ */
  assert.strictEqual(P.publicidadeDaFatura({ CACHE_DIR: pasta(), readJson, agora }, 7).disponivel, false);
  const t = (dia, v, txt, c) => ({ d: dia, v, t: txt, c });
  poe(d, '_ml_billing.json', { atualizado: 'x', tarifas: { 1: t('2026-12-18', 10, 'Campanhas de publicidade - Product Ads', 'ads'), 2: t('2026-12-19', 5, 'Publicidade de Seguidores', 'ads'), 3: t('2026-12-19', 7, 'Tarifa de venda', 'comissao'), 5: t('2026-12-20', -3, 'Anulación del cargo por campaña de publicidad', 'ads'), 4: t('2026-12-24', 99, 'Publicidade de Seguidores', 'ads') } });
  const f = P.publicidadeDaFatura({ CACHE_DIR: d, readJson, agora }, 7);
  assert.deepStrictEqual([f.cobre_de, f.cobre_ate, f.sem_cobertura], ['2026-12-18', '2026-12-24', false]);
  assert.deepStrictEqual([-8, 0, 9].map((n) => P.publicidadeDaFatura({ CACHE_DIR: d, readJson, agora: agora + n * 864e5 }, 7).sem_cobertura), [true, false, true], 'a fatura que não tem nenhum destes dias não diz "nenhuma cobrança"');
  assert.deepStrictEqual([f.de, f.ate, f.linhas], ['2026-12-17', '2026-12-23', [{ nome: 'Campanhas de publicidade - Product Ads', valor: 10, campanhas: true }, { nome: 'Publicidade de Seguidores', valor: 5, campanhas: false }, { nome: 'Anulación del cargo por campaña de publicidad', valor: -3, campanhas: false }]], JSON.stringify(f));

  /* ═══ F ═══ */
  const marca = { LOGO: '/l.png', PREFIXO: '/amb-checkout-offline', NOME: 'AMBTotal' };
  const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste';
  const rota = ROTAS.criar({ prefixo: marca.PREFIXO, marca, CACHE_DIR: d, readJson, empresa: 'ambtotal', agora: () => agora, json: (res, st, o) => { res.st = st; res.o = o; }, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: (q) => q === 'diego', lerChaveAdmin: (req) => req.headers['x-admin-key'] || '' });
  const pede = async (cam, h, m) => { const res = { writeHead(s2, c) { this.st = s2; this.h = c; }, end(b) { this.b = b; } }; res.foi = await rota({ headers: h || {} }, res, new URL('http://x' + marca.PREFIXO + cam), m || 'GET'); return res; };
  const arvore = () => { const l = []; const anda = (p) => { for (const n of fs.readdirSync(p).sort()) { const a = path.join(p, n), q = fs.statSync(a); if (q.isDirectory()) anda(a); else l.push(a + q.size + q.mtimeMs); } }; anda(d); return l; };
  const disco = arvore(), rede = [], fx = global.fetch; global.fetch = (...a) => { rede.push(a[0]); throw new Error('rede'); };
  try {
    for (const c of ['/agentes-ler', '/agentes-fatura']) for (const h of [{}, { cookie: 'lucas' }, { 'x-admin-key': 'errada' }]) assert.strictEqual((await pede(c, h)).st, 404, c);
    assert.deepStrictEqual([(await pede('/agentes', { cookie: 'lucas' })).st, (await pede('/agentes')).h.Location], [302, '/amb-checkout-offline/painel']);
    for (const h of [{ cookie: 'diego' }, { 'x-admin-key': 'chave-do-teste' }]) { const r = await pede('/agentes-ler', h); assert.deepStrictEqual([r.st, r.o.ok, r.o.dias], [200, true, 30]); }
    delete process.env.ADMIN_KEY; assert.strictEqual((await pede('/agentes-ler', {})).st, 404, 'sem ADMIN_KEY no servidor, chave vazia não entra');
    for (const q of ['8', '', '-7', '7x']) assert.strictEqual((await pede('/agentes-ler?dias=' + q, { cookie: 'diego' })).st, 400, q);
    for (const q of ['per=hoje', 'per=ano', 'de=2026-12-01&ate=2026-12-05', 'dias=180']) for (const c of ['/agentes-ler?', '/agentes-fatura?']) assert.strictEqual((await pede(c + q, { cookie: 'diego' })).st, 200, c + q);
    for (const q of ['per=x', 'de=2026-12-05', 'de=2026-12-05&ate=2026-12-01', 'per=hoje&de=2026-12-01&ate=2026-12-02']) for (const c of ['/agentes-ler?', '/agentes-fatura?']) assert.strictEqual((await pede(c + q, { cookie: 'diego' })).st, 400, c + q);
    assert.strictEqual((await pede('/agentes-fatura?de=2026-12-18&ate=2026-12-18', { cookie: 'diego' })).o.linhas.length, 1);
    assert.deepStrictEqual([(await pede('/agentes-ler', { cookie: 'diego' }, 'POST')).foi, (await pede('/outra', { cookie: 'diego' })).foi], [false, false]);
    for (const [c, m] of [['/agentes', 'POST'], ['/agentes-ler', 'PUT'], ['/agentes-fatura', 'DELETE']]) assert.strictEqual((await pede(c, { cookie: 'diego' }, m)).foi, false, m + ' ' + c + ': as telas só respondem a GET');
    assert.strictEqual((await pede('/agentes-fatura?dias=7', { cookie: 'diego' })).o.linhas.length, 3);
    assert.deepStrictEqual([arvore(), rede], [disco, []], 'abrir o painel não grava nem chama a rede');
    /* ═══ G ═══ */
    const html = (await pede('/agentes', { cookie: 'diego' })).b; assert.ok(html.includes('AMBTotal') && !/\{\{[A-Z]/.test(html));
    new vm.Script(/<script>([\s\S]*)<\/script>/.exec(html)[1]);
    /* os períodos na tela (25/12): o endereço pedido, o parcial de hoje, a leitura do que falta */
    { const js = /<script>\n'use strict';([\s\S]*)<\/script>/.exec(html)[1], el = {}, espera = [], pediu = []; let extra = {}, falha = null, rede = false;
      const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener(t, fn) { this[t] = fn; } }), querySelectorAll: () => [], addEventListener: (t, fn) => { doc[t] = fn; } };
      const folga = async () => { for (let i = 0; i < 6; i++) await new Promise((y) => setImmediate(y)); }, clica = async (id) => { doc.click({ target: { closest: () => ({ id, dataset: {} }) } }); await folga(); }, troca = async (p) => { pediu.length = 0; el.per.value = p; el.per.change(); await folga(); };
      new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { u = u.replace(/^.*(?=\/agentes)/, ''); if (!/fatura/.test(u)) pediu.push((o.method === 'GET' ? '' : o.method + ' ') + u); if (rede) throw new TypeError('Failed to fetch');
        if (/ads-(parcial|faltam)/.test(u)) return { status: 200, json: async () => (falha ? { ok: false, erro: falha } : { ok: true, lido: true }) };
        const s2 = new URL('http://x' + u).searchParams, v = P.montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {}, dias: s2.get('dias') ? +s2.get('dias') : undefined, per: s2.get('per') || undefined, de: s2.get('de') || undefined, ate: s2.get('ate') || undefined }); Object.assign(v.ads, extra); return { status: 200, json: async () => Object.assign({ ok: true }, JSON.parse(JSON.stringify(v))) }; }, (fn) => { espera.push(fn); return 1; }, () => { espera.length = 0; });
      await folga(); assert.deepStrictEqual(pediu, ['/agentes-ler?dias=30']); assert.ok(/dias lidos\. Os totais são só desses dias/.test(el.vista.innerHTML) && /id="lerFaltam"/.test(el.vista.innerHTML));
      await troca('180'); assert.deepStrictEqual(pediu, ['/agentes-ler?dias=180']); assert.ok(/só guarda 90 dias: antes de 26\/09\/2026/.test(el.vista.innerHTML), el.vista.innerHTML.slice(0, 700));
      await troca('hoje'); assert.deepStrictEqual(pediu, ['/agentes-ler?per=hoje', 'POST /agentes-ads-parcial', '/agentes-ler?per=hoje'], 'busca o parcial uma vez e relê');
      falha = 'o Mercado Livre não respondeu'; await troca('ontem'); assert.deepStrictEqual(pediu, ['/agentes-ler?per=ontem', 'POST /agentes-ads-parcial']); assert.ok(/O Mercado Livre não respondeu\./.test(el.vista.innerHTML)); falha = null;
      await troca('escolher'); assert.deepStrictEqual([pediu, el.datas.hidden, el.ate.value], [[], false, HOJE]); el.de.value = '2026-12-20'; el.ate.value = '2026-12-10'; await clica('verDatas'); assert.ok(!pediu.length && /a primeira antes/.test(el.msg.textContent));
      el.de.value = '2026-12-01'; el.ate.value = '2026-12-10'; await clica('verDatas'); assert.deepStrictEqual(pediu, ['/agentes-ler?de=2026-12-01&ate=2026-12-10']);
      await troca('30'); extra = { lendo: { feitos: 3, total: 9 } }; pediu.length = 0; await clica('lerFaltam'); assert.deepStrictEqual([pediu, espera.length], [['POST /agentes-ads-faltam', '/agentes-ler?dias=30'], 1]); assert.ok(/Lendo os dias que faltam: 3 de 9/.test(el.vista.innerHTML) && !/id="lerFaltam"/.test(el.vista.innerHTML));
      rede = true; for (let i = 0; i < 3; i++) { espera.pop()(); await folga(); assert.strictEqual(espera.length, 1, 'a conexão caiu: segue acompanhando'); } assert.ok(/3 de 9/.test(el.vista.innerHTML));
      rede = false; extra = { lendo: { feitos: 5, total: 9 } }; espera.pop()(); await folga(); assert.ok(/5 de 9/.test(el.vista.innerHTML) && espera.length === 1);
      rede = true; let k = 0; while (espera.length && k < 99) { espera.pop()(); await folga(); k++; } assert.strictEqual(k, 31, 'tem fim'); rede = false;
      await clica('lerFaltam'); extra = { parou: { em: '2026-12-25T15:00:00Z', dia: '2026-10-02', erro: 'NAO_SEI: resposta 429' } }; espera.pop()(); await folga(); assert.ok(espera.length === 0 && /falhou em 25\/12, 12:00 \(o Mercado Livre pediu pra esperar um pouco\)/.test(el.vista.innerHTML), 'acabou: para de acompanhar'); }
  } finally { global.fetch = fx; if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes; }
  assert.throws(() => ROTAS.criar({ prefixo: '/x' }), /falta json/);
  console.log('ok — painel dos agentes: soma só o que foi lido (dia ou métrica ausente nunca vira zero), diz o estado de cada agente pelo dado, avisa pela régua escrita, e as rotas são só do admin, sem rede e sem gravar');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; }).finally(() => { for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); });
