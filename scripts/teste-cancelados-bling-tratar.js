'use strict';
/* 27/11 — PEDIDO QUE O BLING JÁ CANCELOU COM A NOTA VALENDO: TRATAR (lib/checkout/rota-cancelados-bling, ?preparar e ?resolver).
   O dono: "se nao der cancelar 24h da emissao, gera a nf devolução".

   O que se prova (o código de produção, com a vigia DE VERDADE por baixo):
   A. preparar: devolve o que a Toolbox precisa SÓ com tudo conferido na hora — pedido no aviso e ainda cancelado no Bling,
      não bipado, a nota é a do pedido e segue autorizada, passou das 24 h;
   B. "não foi enviado" é do marketplace: no TikTok quem diz é o TikTok (enviado = Devoluções; ativo e "não sei" = não trato);
      onde não há leitor, só com &conferi=sim do admin;
   C. resolver: "cancelada" só com a nota cancelada no Bling; "devolvida" repete as conferências; anota no registro comum
      e o pedido sai do aviso na hora; nada é escrito no Bling;
   D. quem grava exige admin, e com sessão exige POST + mesma origem;
   E. pelo routes REAL das três empresas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');

const PASTAS = fs.mkdtempSync(path.join(os.tmpdir(), 'canc-bling-tratar-'));
process.on('exit', () => { try { fs.rmSync(PASTAS, { recursive: true, force: true }); } catch (e) {} });
let _n = 0; const pasta = () => { const d = path.join(PASTAS, 'd' + (++_n)); fs.mkdirSync(d, { recursive: true }); return d; };

const nfetch = require.resolve('node-fetch');
const idas = [];
require.cache[nfetch] = { id: nfetch, filename: nfetch, loaded: true, exports: async (u) => { idas.push(String(u)); throw new Error('rede bloqueada no teste: ' + u); } };
for (const m of ['http', 'https']) { const mod = require(m); for (const f of ['request', 'get']) mod[f] = () => { throw new Error('rede bloqueada no teste'); }; }
global.fetch = async () => { throw new Error('rede bloqueada no teste'); };
process.env.ADMIN_KEY = 'chave-cbt';
for (const k of ['GIRASSOL', 'GOOD', 'AMB']) { delete process.env[k + '_ID_EMPRESA_CONTROL']; delete process.env[k + '_ID_NATUREZA_DEVOLUCAO_ENTRADA']; }
for (const [tag, e] of [['GIRABKP', 'girassol'], ['AMBBKP', 'amb'], ['GOODBKP', 'good']]) { process.env[tag + '_CACHE_DIR'] = path.join(PASTAS, e); process.env[tag + '_ADMIN'] = 'dono-teste'; fs.mkdirSync(path.join(PASTAS, e), { recursive: true }); }
const CE = require('../lib/checkout/config-empresa');
const R = require('../lib/checkout/rota-cancelados-bling');
const V = require('../lib/checkout/cancelados-bling-vigia');
const T = require('../lib/checkout/rota-cancelados-tratar');

let _chegouAoFim = false;
process.on('exit', (cod) => { if (!_chegouAoFim && cod === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

const AGORA = Date.parse('2026-11-27T20:00:00-03:00');
const AGORA_ISO = new Date(AGORA).toISOString();
/* 601 = ML, nota há 30 h · 602 = TikTok, nota há 7 dias · 603 = ML, nota há 6 h · 604 = Shopee · 605 = já resolvido (nota cancelada)
   606 = nota em outra situação · 607 = marcado tratado no registro da vigia */
const REG = () => ({ rodou_em: AGORA_ISO, dias: 3, pedidos: {
  601: { numero: 9601, numero_loja: 'ML601', loja_id: '201', data: '2026-11-26', marketplace: 'ml', estado: 'nf_valendo', nf_id: '7601', nf_numero: '131601', nf_emissao: '2026-11-26 14:00:00', nf_situacao: 5, visto_em: AGORA_ISO },
  602: { numero: 9602, numero_loja: 'TK602', loja_id: '202', data: '2026-11-20', marketplace: 'tiktok', estado: 'nf_valendo', nf_id: '7602', nf_numero: '131602', nf_emissao: '2026-11-20 10:00:00', nf_situacao: 6, visto_em: AGORA_ISO },
  603: { numero: 9603, numero_loja: 'ML603', loja_id: '201', data: '2026-11-27', marketplace: 'ml', estado: 'nf_valendo', nf_id: '7603', nf_numero: '131603', nf_emissao: '2026-11-27 14:00:00', nf_situacao: 5, visto_em: AGORA_ISO },
  604: { numero: 9604, numero_loja: 'SH604', loja_id: '203', data: '2026-11-20', marketplace: 'shopee', estado: 'nf_valendo', nf_id: '7604', nf_numero: '131604', nf_emissao: '2026-11-20 10:00:00', nf_situacao: 5, visto_em: AGORA_ISO },
  605: { numero: 9605, numero_loja: 'ML605', data: '2026-11-20', marketplace: 'ml', estado: 'nf_cancelada', nf_id: '7605', visto_em: AGORA_ISO },
  606: { numero: 9606, numero_loja: 'ML606', data: '2026-11-20', marketplace: 'ml', estado: 'nf_outra', nf_id: '7606', nf_situacao: 4, visto_em: AGORA_ISO },
  607: { numero: 9607, numero_loja: 'ML607', data: '2026-11-20', marketplace: 'ml', estado: 'nf_valendo', nf_id: '7607', nf_numero: '131607', nf_emissao: '2026-11-20 10:00:00', tratado: { em: 'x' }, visto_em: AGORA_ISO } } });
const PED = (id, extra) => Object.assign({ id, numero: 9000 + id, numeroLoja: REG().pedidos[id].numero_loja, situacao: { id: 12 }, notaFiscal: { id: 7000 + id }, contato: { nome: 'FULANO DE TAL', numeroDocumento: '11122233344' } }, extra || {});
const NF = (id, extra) => Object.assign({ id: 7000 + id, numero: '0' + (131000 + id), situacao: 5, dataEmissao: REG().pedidos[id].nf_emissao, numeroPedidoLoja: REG().pedidos[id].numero_loja, loja: { id: 201 }, contato: { nome: 'FULANO DE TAL' } }, extra || {});
const TKCANC = (id, extra) => Object.assign({ id, status: 'CANCELLED', rts_time: 1, tracking_number: 'R' + id, line_items: [{ display_status: 'CANCELLED', package_status: 'CANCELLED' }] }, extra || {});

(async () => {
  const _l = console.log, _w = console.warn, _e = console.error; console.log = () => {}; console.warn = () => {}; console.error = () => {};
  try {
    const pref = '/emp';
    const cena = (op) => {
      op = op || {};
      const dir = pasta(); let t = op.agora || AGORA;
      fs.writeFileSync(path.join(dir, V.ARQ), JSON.stringify(op.reg || REG()));
      const cx = { dir, lidas: [], tkIdas: [], conf: op.conf || {}, sit: { ids: [15, 12], nomes: ['Cancelado pelo marketplace', 'Cancelado'] },
        ped: { 601: PED(601), 602: PED(602), 603: PED(603), 604: PED(604), 607: PED(607) }, nfe: { 7601: NF(601), 7602: NF(602, { situacao: { valor: 6 } }), 7603: NF(603), 7604: NF(604), 7607: NF(607) },
        tk: { TK602: TKCANC('TK602') }, tkErro: null, passa: (ms) => { t += ms; } };
      const blingGet = async (c) => { cx.lidas.push(c); if (cx.aoLer) cx.aoLer(c); const mp = /^\/pedidos\/vendas\/(\d+)$/.exec(c), mn = /^\/nfe\/(\d+)$/.exec(c); const d = mp ? cx.ped[mp[1]] : (mn ? cx.nfe[mn[1]] : undefined);
        if (d === 'ESTOURA') throw new Error('bling fora'); return d ? { ok: true, status: 200, data: { data: d } } : { ok: false, status: 429, data: null }; };
      const vigia = V.criar({ empresa: 'emp', cacheDir: dir, agora: () => t, blingGet, lerConferidos: () => cx.conf, garantirSitCancel: async () => cx.sit, lerTratados: () => T.idsTratados(dir), lojaMkt: {} });
      const rota = R.criar(Object.assign({ empresa: 'emp', prefixo: pref, vigia, agora: () => t, emFundo: (fn) => fn(),
        json: (res, st, ob) => { res._s = st; res._o = ob; }, lerChaveAdmin: (req, u) => u.searchParams.get('k') || '',
        validarSessao: (c) => (c === 'adm' ? { admin: true } : (c === 'est' ? { admin: false } : null)), ehAdmin: (s) => !!s.admin,
        blingGet, cacheDir: dir, lerConferidos: () => cx.conf, tiktokConta: 'conta-emp',
        garantirSitCancel: async (bg) => { assert.strictEqual(typeof bg, 'function'); if (cx.sit === 'ESTOURA') throw new Error('x'); return cx.sit; },
        tiktokOAuth: () => ({ lerToken: () => ({ access_token: 'x' }), chamar: async (caminho, q, opc, conta) => { cx.tkIdas.push([q.ids, conta]); if (cx.aoTk) cx.aoTk();
          if (cx.tkErro) return { ok: false, http: 500, corpo: { code: 1, message: cx.tkErro } };
          return { ok: true, http: 200, corpo: { code: 0, data: { orders: q.ids.split(',').map((i) => cx.tk[i]).filter(Boolean) } } }; } }) }, op.extra || {}));
      cx.pedir = async (qs, cookie, hdr, metodo) => { const mt = metodo || (/resolver=/.test(qs || '') ? 'POST' : 'GET'); const u = new URL('http://x' + pref + '/cancelados-bling' + (qs || '')); const res = {};
        const req = { method: mt, headers: Object.assign({ cookie: cookie === undefined ? 'adm' : cookie, host: 'x' }, hdr || {}) }; await rota(req, res, u, mt, u.pathname); return Object.assign({ _s: res._s }, res._o || {}); };
      cx.tratados = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, T.ARQ), 'utf8')); } catch (e) { return null; } };
      cx.pend = async () => (await cx.pedir('')).pendentes.map((x) => x.pedido_id);
      return cx;
    };
    let c, r;

    /* a lista diz quem confirma o "não foi enviado": o TikTok (lido daqui) ou o admin */
    c = cena(); r = await c.pedir('');
    assert.deepStrictEqual(r.pendentes.map((x) => [x.pedido_id, x.acao, x.confirmacao, x.marketplace_nome]), [['601', 'devolucao', 'admin', 'Mercado Livre'], ['602', 'devolucao', 'tiktok', 'TikTok'], ['603', 'cancelar', 'admin', 'Mercado Livre'], ['604', 'devolucao', 'admin', 'Shopee']]);
    c = cena({ extra: { tiktokConta: null } }); r = await c.pedir(''); assert.strictEqual(r.pendentes[1].confirmacao, 'admin', 'empresa sem conta do TikTok: quem confirma é o admin');
    assert.deepStrictEqual(Object.keys(R.COM_LEITOR), ['tiktok', 'ml'], '28/11: o Mercado Livre entrou (leitura conferida com 3 vendas reais)');

    /* ═══ A. preparar ═══ */
    /* TikTok: o TikTok confirma sozinho */
    c = cena(); r = await c.pedir('?preparar=602');
    assert.deepStrictEqual(r, { _s: 200, ok: true, pedido_id: '602', nfe_id: '7602', numero: '0131602', id_loja: '201', confirmacao: 'tiktok', empresa: 'emp', so_leitura: true });
    assert.deepStrictEqual([c.lidas, c.tkIdas], [['/pedidos/vendas/602', '/nfe/7602'], [['TK602', 'conta-emp']]]);
    assert.ok(!/FULANO|11122233344/.test(JSON.stringify(r)), 'sem dado de gente');
    /* com os ids fiscais da empresa no ambiente, vão junto (a Toolbox emite sem login no Devoluções) */
    process.env.GIRASSOL_ID_EMPRESA_CONTROL = '4956030980'; process.env.GIRASSOL_ID_NATUREZA_DEVOLUCAO_ENTRADA = '5776118802';
    c = cena({ extra: { empresa: 'girassol' } }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual(r.ids_fiscais, require('../lib/checkout/ids-fiscais-devolucao').idsFiscaisDevolucao('girassol'));
    assert.ok(r.ids_fiscais && typeof r.ids_fiscais === 'object');
    delete process.env.GIRASSOL_ID_EMPRESA_CONTROL; delete process.env.GIRASSOL_ID_NATUREZA_DEVOLUCAO_ENTRADA;
    /* id torto */
    for (const ruim of ['abc', '1;2', '-5']) { c = cena(); r = await c.pedir('?preparar=' + encodeURIComponent(ruim)); assert.deepStrictEqual([r._s, r.ok, c.lidas.length], [400, false, 0]); }
    /* fora do aviso: desconhecido, nota já cancelada, nota em outra situação, tratado */
    for (const [id, etapa] of [['999', 'fora_da_lista'], ['605', 'fora_da_lista'], ['606', 'fora_da_lista'], ['607', 'ja_tratado']]) { c = cena(); r = await c.pedir('?preparar=' + id + '&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, c.lidas.length, c.tkIdas.length], [false, etapa, 0, 0], id); }
    c = cena(); fs.writeFileSync(path.join(c.dir, T.ARQ), JSON.stringify({ 602: { em: AGORA_ISO, como: 'devolvida' } })); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.lidas.length], ['ja_tratado', 0]);
    c = cena(); fs.writeFileSync(path.join(c.dir, T.ARQ), '{ quebrado'); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa, c.lidas.length], [false, 'registro', 0]);
    c = cena(); fs.writeFileSync(path.join(c.dir, V.ARQ), '{ quebrado'); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa, c.lidas.length], [false, 'registro', 0]);
    /* o galpão bipou: é do Devoluções */
    c = cena({ conf: { 602: { conferido_em: 'x' } } }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, /Devoluções/.test(r.erro), c.lidas.length], ['bipado', true, 0]);
    /* sem a situação "Cancelado" */
    for (const sit of [null, { ids: [] }, 'ESTOURA']) { c = cena(); c.sit = sit; r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.lidas.length], ['sem_situacao', 0]); }
    /* o pedido no Bling: não veio; não está mais cancelado; a nota dele mudou ou sumiu */
    c = cena(); delete c.ped[602]; r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, /429/.test(r.erro), c.tkIdas.length], ['bling', true, 0]);
    c = cena(); c.ped[602] = 'ESTOURA'; r = await c.pedir('?preparar=602'); assert.strictEqual(r.etapa, 'bling');
    for (const sitP of [{ id: 9 }, null, {}, { id: '12x' }]) { c = cena(); c.ped[602] = PED(602, { situacao: sitP }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.lidas, c.tkIdas.length], ['nao_cancelado', ['/pedidos/vendas/602'], 0], JSON.stringify(sitP)); }
    c = cena(); c.ped[602] = PED(602, { situacao: { id: 15 } }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.ok, true, 'qualquer das situações de cancelamento serve');
    for (const nfp of [{ id: 7999 }, null, {}, { id: 0 }]) { c = cena(); c.ped[602] = PED(602, { notaFiscal: nfp }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.lidas], ['nota_diferente', ['/pedidos/vendas/602']], JSON.stringify(nfp)); }
    /* a nota no Bling: não veio; é outra; cancelada; sem efeito fiscal; de outra venda */
    c = cena(); delete c.nfe[7602]; r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.tkIdas.length], ['bling', 0]);
    c = cena(); c.nfe[7602] = NF(601); r = await c.pedir('?preparar=602'); assert.strictEqual(r.etapa, 'nota_diferente');
    c = cena(); c.nfe[7602] = NF(602, { situacao: 2 }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, /já cancelei/.test(r.erro), c.tkIdas.length], ['cancelada', true, 0]);
    for (const s of [1, 4, 9, null, 0, 'x']) { c = cena(); c.nfe[7602] = NF(602, { situacao: s }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'nota_sem_efeito'], 'situação ' + s); }
    for (const s of [5, 6, 7, { valor: 7 }]) { c = cena(); c.nfe[7602] = NF(602, { situacao: s }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.ok, true, 'situação ' + JSON.stringify(s)); }
    c = cena(); c.nfe[7602] = NF(602, { numeroPedidoLoja: 'OUTRA' }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.etapa, c.tkIdas.length], ['nota_de_outro_pedido', 0]);
    c = cena(); c.nfe[7602] = NF(602, { numeroPedidoLoja: null }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.ok, true, 'a nota não diz a venda: vale o vínculo pedido → nota, já conferido');
    /* as 24 h: antes disso é CANCELAR, não devolver; sem data não sei */
    c = cena(); r = await c.pedir('?preparar=603&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, /CANCELAR/.test(r.erro)], [false, 'ainda_cancela', true]);
    c = cena(); c.nfe[7603] = NF(603, { dataEmissao: '2026-11-26 20:00:01' }); r = await c.pedir('?preparar=603&conferi=sim'); assert.strictEqual(r.etapa, 'ainda_cancela', '23h59m59s');
    c = cena(); c.nfe[7603] = NF(603, { dataEmissao: '2026-11-26 20:00:00' }); r = await c.pedir('?preparar=603&conferi=sim'); assert.strictEqual(r.ok, true, '24 h cravadas: devolução');
    /* 11/12 — `para=cancelar` (o 🚫 Cancelar NF pela Toolbox): a mesma conferência, e só ANTES das 24 h; diz a nota */
    c = cena(); r = await c.pedir('?preparar=603&conferi=sim&para=cancelar');
    assert.deepStrictEqual([r.ok, r.pedido_id, r.nfe_id, r.numero, r.confirmacao, 'id_loja' in r, 'ids_fiscais' in r], [true, '603', '7603', '0131603', 'admin', false, false], 'até 24 h: pode cancelar — a nota do pedido');
    c = cena(); c.nfe[7603] = NF(603, { dataEmissao: '2026-11-26 20:00:00' }); r = await c.pedir('?preparar=603&conferi=sim&para=cancelar'); assert.deepStrictEqual([r.ok, r.etapa, /DEVOLUÇÃO/.test(r.erro)], [false, 'passou_24h', true], '24 h cravadas: não cancela');
    c = cena(); c.nfe[7603] = NF(603, { dataEmissao: '2026-11-26 20:00:01' }); r = await c.pedir('?preparar=603&conferi=sim&para=cancelar'); assert.strictEqual(r.ok, true, '23h59m59s: ainda cancela');
    c = cena(); c.nfe[7602] = NF(602, { dataEmissao: null }); r = await c.pedir('?preparar=602&para=cancelar'); assert.strictEqual(r.etapa, 'sem_data', 'sem data: nem cancela');
    c = cena(); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?preparar=603&conferi=sim&para=cancelar'); assert.strictEqual(r.etapa, 'cancelada', 'já cancelada: não pede de novo');
    c = cena(); r = await c.pedir('?preparar=603&para=cancelar'); assert.strictEqual(r.etapa, 'confirme_no_marketplace', 'sem leitor: o admin confirma o "sem envio" antes de cancelar também');
    c = cena(); r = await c.pedir('?preparar=603&conferi=sim&para=devolver'); assert.strictEqual(r.etapa, 'ainda_cancela', 'outro `para`: o preparar de sempre (a devolução)');
    c = cena(); c.nfe[7602] = NF(602, { dataEmissao: null }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.etapa, 'sem_data');
    c = cena(); c.nfe[7602] = NF(602, { dataEmissao: null, dataOperacao: '2026-11-20 10:00:00' }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.ok, true);
    /* a data que vale é a do BLING, não a do registro */
    c = cena(); c.nfe[7603] = NF(603, { dataEmissao: '2026-11-20 10:00:00' }); r = await c.pedir('?preparar=603&conferi=sim'); assert.strictEqual(r.ok, true);

    /* ═══ B. "não foi enviado" é do marketplace ═══ */
    c = cena(); c.tk.TK602 = TKCANC('TK602', { collection_time: 5 }); r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, /Devoluções/.test(r.erro)], [false, 'postado', true], 'com leitor, o &conferi do admin NÃO passa por cima do marketplace');
    c = cena(); c.tk.TK602 = { id: 'TK602', status: 'AWAITING_COLLECTION' }; r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'ativo']);
    c = cena(); delete c.tk.TK602; r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'nao_sei']);
    c = cena(); c.tkErro = 'caiu'; r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, /caiu/.test(r.erro)], [false, 'nao_sei', true]);
    c = cena(); c.tk.TK602 = { id: 'TK602' }; r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'nao_sei']);
    c = cena(); c.ped[602] = PED(602, { numeroLoja: '' }); c.nfe[7602] = NF(602, { numeroPedidoLoja: null }); r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.etapa, c.tkIdas.length], ['sem_numero', 0]);
    /* o número consultado no TikTok é o do PEDIDO no Bling, agora */
    c = cena(); c.ped[602] = PED(602, { numeroLoja: ' TK602 ' }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, c.tkIdas], [true, [['TK602', 'conta-emp']]]);
    /* 28/11 — MERCADO LIVRE: com o token do ML o SERVIDOR confere (sem pergunta ao admin). A venda cancelada cujo envio não está
       nem esteve enviado = pode devolver; sinal de envio = Devoluções; ativa / não sei = não trato. O conferi do admin não passa por cima. */
    { const mlMundo = (ordens, envios, packs) => { const idasML = []; return { idasML, garantirTokenML: async () => 'tok-ml', fetchML: async (u, opt) => { idasML.push(u.replace('https://api.mercadolibre.com', '')); assert.strictEqual(opt.headers.Authorization, 'Bearer tok-ml');
        const mo = /\/orders\/([^/]+)$/.exec(u), me = /\/shipments\/([^/]+)$/.exec(u), mp = /\/packs\/([^/]+)$/.exec(u); const d = mo ? ordens[mo[1]] : (me ? envios[me[1]] : (mp ? (packs || {})[mp[1]] : null));
        if (d === 'ESTOURA') throw new Error('rede'); if (typeof d === 'number') return { ok: false, status: d, json: async () => ({}) }; return d ? { ok: true, status: 200, json: async () => d } : { ok: false, status: 404, json: async () => ({}) }; } }; };
      const CANC = { id: 'ML601', status: 'cancelled', shipping: { id: 55 }, buyer: { nickname: 'FULANO' } };
      let w = mlMundo({ ML601: CANC }, { 55: { status: 'cancelled', tracking_number: 'X1' } });
      c = cena({ extra: w }); r = await c.pedir('');
      assert.deepStrictEqual(r.pendentes.map((x) => [x.pedido_id, x.confirmacao]), [['601', 'ml'], ['602', 'tiktok'], ['603', 'ml'], ['604', 'admin']], 'a lista diz que no ML quem confere é o servidor');
      r = await c.pedir('?preparar=601');
      assert.deepStrictEqual([r.ok, r.confirmacao, r.nfe_id, w.idasML, c.tkIdas.length], [true, 'ml', '7601', ['/orders/ML601', '/shipments/55'], 0], 'sem &conferi: o servidor leu o ML e confirmou');
      assert.ok(!/FULANO/.test(JSON.stringify(r)));
      /* resolver devolvida: também sem conferi, e o registro diz quem confirmou */
      w = mlMundo({ ML601: CANC }, { 55: { status: 'cancelled' } }); c = cena({ extra: w }); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim'); assert.deepStrictEqual([r.ok, c.tratados()[601].confirmacao], [true, 'ml']);
      /* venda sem envio criado */
      w = mlMundo({ ML601: { id: 'ML601', status: 'cancelled', shipping: {} } }, {}); c = cena({ extra: w }); r = await c.pedir('?preparar=601'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'ml']);
      /* sinal de envio: é do Devoluções — e o conferi do admin NÃO passa por cima */
      for (const st of ['shipped', 'delivered', 'not_delivered']) { w = mlMundo({ ML601: CANC }, { 55: { status: st } }); c = cena({ extra: w }); r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, /Devoluções/.test(r.erro)], [false, 'postado', true], st); }
      w = mlMundo({ ML601: CANC }, { 55: { status: 'cancelled', status_history: { date_shipped: '2026-11-25T10:00:00Z' } } }); c = cena({ extra: w }); r = await c.pedir('?preparar=601&conferi=sim'); assert.strictEqual(r.etapa, 'postado', 'o histórico com data de envio também é sinal');
      /* venda que o ML não mostra cancelada */
      w = mlMundo({ ML601: { id: 'ML601', status: 'paid', shipping: { id: 55 } } }, {}); c = cena({ extra: w }); r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'ativo']);
      /* não sei: o envio não veio; o ML fora; a venda não existe; token que falha; leitura que estoura */
      for (const [ord, env] of [[{ ML601: CANC }, {}], [{ ML601: CANC }, { 55: 500 }], [{ ML601: 500 }, {}], [{}, {}], [{ ML601: 429 }, {}], [{ ML601: 'ESTOURA' }, {}], [{ ML601: CANC }, { 55: { status: '' } }]]) {
        w = mlMundo(ord, env); c = cena({ extra: w }); r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'nao_sei'], JSON.stringify([ord, env]).slice(0, 80)); assert.strictEqual(c.tratados(), null); }
      w = mlMundo({ ML601: CANC }, { 55: { status: 'cancelled' } }); w.garantirTokenML = async () => { throw new Error('token'); }; c = cena({ extra: w }); r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.etapa, /sem token do Mercado Livre/.test(r.erro), w.idasML.length], ['nao_sei', true, 0]);
      /* carrinho (o Bling guarda o número do pack): só passa se TODAS as vendas dele estiverem canceladas sem envio */
      const PK = { ML601: { orders: [{ id: 'A1' }, { id: 'A2' }] } };
      w = mlMundo({ A1: { id: 'A1', status: 'cancelled', shipping: { id: 61 } }, A2: { id: 'A2', status: 'cancelled', shipping: { id: 62 } } }, { 61: { status: 'cancelled' }, 62: { status: 'cancelled' } }, PK); c = cena({ extra: w }); r = await c.pedir('?preparar=601'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'ml']);
      w = mlMundo({ A1: { id: 'A1', status: 'cancelled', shipping: { id: 61 } }, A2: { id: 'A2', status: 'cancelled', shipping: { id: 62 } } }, { 61: { status: 'cancelled' }, 62: { status: 'shipped' } }, PK); c = cena({ extra: w }); r = await c.pedir('?preparar=601'); assert.strictEqual(r.etapa, 'postado');
      w = mlMundo({ A1: { id: 'A1', status: 'cancelled', shipping: { id: 61 } }, A2: { id: 'A2', status: 'paid' } }, { 61: { status: 'cancelled' } }, PK); c = cena({ extra: w }); r = await c.pedir('?preparar=601'); assert.strictEqual(r.etapa, 'ativo');
      /* o número consultado é o do PEDIDO no Bling agora; sem número não consulta */
      w = mlMundo({ ML601: CANC }, { 55: { status: 'cancelled' } }); c = cena({ extra: w }); c.ped[601] = PED(601, { numeroLoja: '' }); c.nfe[7601] = NF(601, { numeroPedidoLoja: null }); r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.etapa, w.idasML.length], ['sem_numero', 0]);
      /* Shopee (sem leitor) segue pela palavra do admin, mesmo com o token do ML presente */
      w = mlMundo({}, {}); c = cena({ extra: w }); r = await c.pedir('?preparar=604'); assert.strictEqual(r.etapa, 'confirme_no_marketplace'); r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.confirmacao, w.idasML.length], [true, 'admin', 0]); }
    /* sem leitor (Shopee…; e o ML na empresa que não passa o token dele): só com a palavra do admin */
    for (const [id, nome] of [['601', 'Mercado Livre'], ['604', 'Shopee']]) {
      for (const cf of ['', '&conferi=nao', '&conferi=1']) { c = cena(); r = await c.pedir('?preparar=' + id + cf); assert.deepStrictEqual([r.ok, r.etapa, r.erro.includes(nome), c.tkIdas.length], [false, 'confirme_no_marketplace', true, 0], id + cf); }
      c = cena(); r = await c.pedir('?preparar=' + id + '&conferi=SIM'); assert.deepStrictEqual([r.ok, r.confirmacao, r.nfe_id, c.tkIdas.length], [true, 'admin', '7' + id, 0]);
    }
    /* empresa sem conta do TikTok: o pedido do TikTok também vai pela palavra do admin */
    c = cena({ extra: { tiktokConta: null } }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.etapa, 'confirme_no_marketplace'); r = await c.pedir('?preparar=602&conferi=sim'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'admin']);
    /* marketplace desconhecido (loja fora do mapa) */
    { const g = REG(); g.pedidos[601].marketplace = null; c = cena({ reg: g }); r = await c.pedir('?preparar=601'); assert.deepStrictEqual([r.etapa, /o marketplace daqui/.test(r.erro)], ['confirme_no_marketplace', true]); }
    /* enquanto eu lia, alguém tratou / o galpão bipou: não devolvo os dados */
    c = cena(); c.aoTk = () => { c.conf[602] = { conferido_em: 'y' }; }; r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'bipado']);
    c = cena(); c.aoLer = (cam) => { if (/nfe/.test(cam)) fs.writeFileSync(path.join(c.dir, T.ARQ), JSON.stringify({ 601: { em: AGORA_ISO, como: 'devolvida' } })); }; r = await c.pedir('?preparar=601&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'ja_tratado']);

    /* ═══ B2. 28/11 — O GALPÃO PRIMEIRO: o app de Expedição (onde ele existe) diz se o pacote saiu ═══ */
    { const expd = (mapa) => { const idas = [], opcs = []; return { idas, opcs, expedicao: { consultar: async (ids, opc) => { idas.push(ids.slice()); opcs.push(opc || null); if (mapa === 'ESTOURA') throw new Error('fora'); const o = {}; ids.forEach((i) => { if (mapa[i]) o[i] = mapa[i]; }); return o; } } }; };
      /* a lista: o que SAIU pelo Expedição sai do aviso (vai em saiu_pelo_expedicao); o que estava lá sem bipe não pergunta nada */
      let x = expd({ 601: 'nao_expedido', 603: 'expedido', 604: 'nao_expedido', 602: 'desconhecido' }); c = cena({ extra: x }); r = await c.pedir('');
      assert.deepStrictEqual(x.idas, [['601', '602', '603', '604']], 'uma pergunta só, com todos os pendentes'); assert.deepStrictEqual(x.opcs, [null], 'a lista pode usar a guarda');
      assert.deepStrictEqual(r.pendentes.map((p) => [p.pedido_id, p.confirmacao]), [['601', 'expedicao'], ['602', 'tiktok'], ['604', 'expedicao']], 'ML sem token: quem confirma é o Expedição; TikTok segue lido do TikTok');
      assert.deepStrictEqual([r.total, r.saiu_pelo_expedicao], [3, [{ pedido_id: '603', numero: 9603, numero_loja: 'ML603', marketplace: 'ml', nf_numero: '131603' }]]);
      /* preparar/resolver SEM &conferi: o Expedição confirma (Shopee, sem leitor) */
      x = expd({ 604: 'nao_expedido' }); c = cena({ extra: x }); r = await c.pedir('?preparar=604'); assert.deepStrictEqual([r.ok, r.confirmacao, r.nfe_id], [true, 'expedicao', '7604']); assert.deepStrictEqual(x.opcs, [{ fresco: true }], 'autorizar devolução pergunta FRESCO (sem a guarda)');
      x = expd({ 604: 'nao_expedido' }); c = cena({ extra: x }); r = await c.pedir('?resolver=604&como=devolvida&confirma=sim'); assert.deepStrictEqual([r.ok, c.tratados()[604].confirmacao, x.opcs], [true, 'expedicao', [{ fresco: true }]]);
      /* SAIU pelo Expedição: recusa, mesmo com a palavra do admin e mesmo com o marketplace dizendo "sem envio" */
      c = cena({ extra: expd({ 604: 'expedido' }) }); r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, /Expedição/.test(r.erro), /Devoluções/.test(r.erro)], [false, 'postado', true, true]);
      c = cena({ extra: expd({ 602: 'expedido' }) }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa, c.tkIdas.length], [false, 'postado', 0], 'nem consulta o TikTok');
      c = cena({ extra: expd({ 604: 'expedido' }) }); r = await c.pedir('?resolver=604&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, c.tratados()], [false, 'postado', null]);
      /* (13/12 — Codex, revisão de 13/12, item 2.3: bipado não é entregue) BIPADO NUM LOTE AINDA ABERTO: não é "saiu" — fica no aviso, marcado
         (a tela manda tirar do lote lá), e NÃO vai pro saiu_pelo_expedicao; e o tratar o recusa enquanto estiver bipado, mesmo com a
         palavra do admin e sem nem ler o marketplace — nada é gravado */
      x = expd({ 601: 'lote_aberto', 603: 'expedido', 604: 'nao_expedido' }); c = cena({ extra: x }); r = await c.pedir('');
      assert.deepStrictEqual([r.pendentes.map((p) => [p.pedido_id, p.confirmacao, p.bipado_no_lote]), r.saiu_pelo_expedicao.map((p) => p.pedido_id), r.total],
        [[['601', 'admin', true], ['602', 'tiktok', undefined], ['604', 'expedicao', undefined]], ['603'], 3], 'o do lote aberto fica no aviso, marcado; só o do lote fechado sai');
      c = cena({ extra: { expedicao: { consultar: async () => ({ 601: 'lote_aberto' }) } } }); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: true, respondeu: true }, '"lote aberto" é resposta do Expedição');
      c = cena({ extra: expd({ 604: 'lote_aberto' }) }); r = await c.pedir('?preparar=604&conferi=sim');
      assert.deepStrictEqual([r.ok, r.etapa, r.erro], [false, 'no_lote', 'o Expedição registra esse pedido como BIPADO num lote ainda ABERTO (não foi entregue ao motorista por lá) — tire o pacote do lote no app de Expedição (ele avisa NÃO ENTREGAR) e trate de novo; não trato enquanto estiver bipado']);
      c = cena({ extra: expd({ 602: 'lote_aberto' }) }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.etapa, c.tkIdas.length], [false, 'no_lote', 0], 'nem consulta o TikTok');
      c = cena({ extra: expd({ 604: 'lote_aberto' }) }); r = await c.pedir('?resolver=604&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, c.tratados()], [false, 'no_lote', null], 'nada gravado');
      /* (15/12 — item E2: A200) RETIDO (o pacote com problema ficou no galpão): fica no aviso, marcado — e NÃO autoriza nada sozinho: o
         tratar confere no marketplace (o TikTok) ou pede a palavra do admin, como o "não sei" */
      x = expd({ 601: 'retido', 603: 'expedido' }); c = cena({ extra: x }); r = await c.pedir('');
      assert.deepStrictEqual([r.pendentes.filter((p) => p.pedido_id === '601').map((p) => [p.confirmacao, p.retido_no_galpao]), r.saiu_pelo_expedicao.map((p) => p.pedido_id), r.expedicao.respondeu], [[['admin', true]], ['603'], true], 'retido: no aviso, marcado');
      c = cena({ extra: expd({ 604: 'retido' }) }); r = await c.pedir('?preparar=604');
      assert.deepStrictEqual([r.ok, r.etapa], [false, 'confirme_no_marketplace'], 'retido não vale como "não saiu" do Expedição: pede a confirmação');
      /* tiraram do lote: o Expedição passa a dizer "não saiu" — trata, sem perguntar */
      c = cena({ extra: expd({ 604: 'nao_expedido' }) }); r = await c.pedir('?preparar=604'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'expedicao']);
      /* onde há leitor do marketplace, "não expedido" NÃO dispensa o leitor: os dois têm que concordar */
      c = cena({ extra: expd({ 602: 'nao_expedido' }) }); c.tk.TK602 = TKCANC('TK602', { line_items: [{ display_status: 'IN_TRANSIT', package_status: 'IN_TRANSIT' }] }); r = await c.pedir('?preparar=602'); assert.strictEqual(r.ok, false, 'o TikTok mostra envio: recusa — ' + JSON.stringify(r).slice(0, 200));
      c = cena({ extra: expd({ 602: 'nao_expedido' }) }); r = await c.pedir('?preparar=602'); assert.deepStrictEqual([r.ok, r.confirmacao, c.tkIdas.length], [true, 'tiktok', 1]);
      /* o Expedição não sabe / não responde / estoura / devolve lixo: tudo como antes (pergunta ao admin) */
      for (const mapa of [{ 604: 'desconhecido' }, { 604: 'nao_sei' }, {}, 'ESTOURA', { 604: 'qualquer' }]) {
        c = cena({ extra: expd(mapa) }); r = await c.pedir('?preparar=604'); assert.strictEqual(r.etapa, 'confirme_no_marketplace', JSON.stringify(mapa));
        r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'admin'], JSON.stringify(mapa));
        r = await c.pedir(''); assert.deepStrictEqual([r.pendentes.find((p) => p.pedido_id === '604').confirmacao, r.saiu_pelo_expedicao], ['admin', []], JSON.stringify(mapa)); }
      /* peça torta (sem consultar) ou ausente: ignorada */
      c = cena({ extra: { expedicao: {} } }); r = await c.pedir(''); assert.deepStrictEqual([r.pendentes.length, r.saiu_pelo_expedicao], [4, []]);
      c = cena(); r = await c.pedir(''); assert.deepStrictEqual(r.saiu_pelo_expedicao, []); }

    /* ═══ B3. 29/11 — conferido no checkout, mas a vigia anotou que o Expedição disse "não saiu" (`conferido_nao_saiu`) ═══ */
    { const expd = (mapa) => ({ expedicao: { consultar: async (ids, opc) => { assert.deepStrictEqual(opc, { fresco: true }); const o = {}; ids.forEach((i) => { if (mapa[i]) o[i] = mapa[i]; }); return o; } } });
      const comMarca = () => { const g = REG(); g.pedidos[604].conferido_nao_saiu = true; return g; };
      /* o Expedição confirma AGORA que não saiu: trata, sem perguntar */
      c = cena({ reg: comMarca(), conf: { 604: { conferido_em: 'x' } }, extra: expd({ 604: 'nao_expedido' }) }); r = await c.pedir('?preparar=604'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'expedicao'], JSON.stringify(r).slice(0, 200));
      /* AGORA ele diz que saiu (bipado depois): recusa */
      c = cena({ reg: comMarca(), conf: { 604: { conferido_em: 'x' } }, extra: expd({ 604: 'expedido' }) }); r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'postado']);
      /* ele já esqueceu o pacote (7 dias): a marca da vigia deixa seguir, mas quem confirma é o admin */
      c = cena({ reg: comMarca(), conf: { 604: { conferido_em: 'x' } }, extra: expd({ 604: 'desconhecido' }) }); r = await c.pedir('?preparar=604'); assert.strictEqual(r.etapa, 'confirme_no_marketplace');
      r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.confirmacao], [true, 'admin']);
      /* SEM a marca, conferido é "bipado" — mesmo com o Expedição dizendo que não saiu (a vigia é quem reabre, na varredura) */
      c = cena({ conf: { 604: { conferido_em: 'x' } }, extra: expd({ 604: 'nao_expedido' }) }); r = await c.pedir('?preparar=604&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa], [false, 'bipado']);
      /* a marca tem que ser `true` de verdade */
      { const g = REG(); g.pedidos[604].conferido_nao_saiu = 'sim'; c = cena({ reg: g, conf: { 604: { conferido_em: 'x' } }, extra: expd({ 604: 'nao_expedido' }) }); r = await c.pedir('?preparar=604'); assert.strictEqual(r.etapa, 'bipado'); }
      /* a lista diz se o Expedição está ligado e respondendo */
      c = cena({ extra: { expedicao: { consultar: async () => ({ 601: 'desconhecido' }) } } }); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: true, respondeu: true });
      c = cena({ extra: { expedicao: { consultar: async () => ({}) } } }); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: true, respondeu: false }, 'ligado, mas ninguém respondeu');
      c = cena({ extra: { expedicao: { consultar: async () => ({ 601: 'nao_sei' }) } } }); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: true, respondeu: false });
      c = cena(); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: false, respondeu: null });
      c = cena({ reg: { rodou_em: 'x', pedidos: {} }, extra: { expedicao: { consultar: async () => ({}) } } }); r = await c.pedir(''); assert.deepStrictEqual(r.expedicao, { ligada: true, respondeu: null }, 'sem pendente não há o que perguntar'); }

    /* ═══ B4. 29/11 — venda do Mercado Livre tratada: "OK" nas observações da venda lá ═══ */
    { const NL = '2000019000000603';
      const mlNotas = (op) => { op = op || {}; const idas = [], gravadas = []; return { idas, gravadas, garantirTokenML: async () => 'tok-ml', fetchML: async (u, opt) => { const cam = u.replace('https://api.mercadolibre.com', ''), met = (opt && opt.method) || 'GET'; idas.push(met + ' ' + cam);
        const R = (st, d) => ({ ok: st < 300, status: st, json: async () => d });
        if (/\/notes$/.test(cam) && met === 'POST') { if (op.post) return R(op.post, {}); gravadas.push(JSON.parse(opt.body).note); return R(201, {}); }
        if (/\/notes$/.test(cam)) return R(200, [{ results: (op.ja || []).map((n) => ({ note: n })) }]);
        if (cam === '/orders/' + NL) return R(200, { id: NL, status: 'cancelled', shipping: {} });
        return R(404, {}); } }; };
      const comNumero = () => { const g = REG(); g.pedidos[603].numero_loja = NL; return g; };
      /* "já cancelei": a nota está cancelada no Bling → registra E anota no ML */
      let w = mlNotas(); c = cena({ reg: comNumero(), extra: w }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim');
      assert.deepStrictEqual([r.ok, r.ml_nota, w.gravadas, c.tratados()[603].como, c.tratados()[603].ml_nota], [true, { ok: true, anotadas: 1, ja_tinha: 0 }, ['OK - NF ' + r.resolvido.nf_numero + ' cancelada - pedido ' + r.resolvido.numero + ' - via Checkout Offline'], 'cancelada', 'ok']);
      assert.deepStrictEqual(w.idas.slice(-2), ['GET /orders/' + NL + '/notes', 'POST /orders/' + NL + '/notes'], 'a nota só vai DEPOIS de tudo conferido');
      /* devolução com o número: o texto leva as duas notas */
      w = mlNotas(); c = cena({ reg: comNumero(), extra: w }); c.ped[603] = PED(603, { numeroLoja: NL }); c.nfe[7603] = NF(603, { numeroPedidoLoja: NL }); r = await c.pedir('?resolver=603&como=devolvida&confirma=sim&devolucao_id=555&devolucao_numero=131700');
      assert.deepStrictEqual([r.ok, r.ml_nota && r.ml_nota.ok, w.gravadas], [true, true, ['OK - NF de devolução 131700 (da NF ' + r.resolvido.nf_numero + ') - pedido ' + r.resolvido.numero + ' - via Checkout Offline']], JSON.stringify(r).slice(0, 300));
      /* o ML recusa a nota: o tratamento FICA (já registrado), e a resposta diz */
      w = mlNotas({ post: 403 }); c = cena({ reg: comNumero(), extra: w }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim');
      assert.deepStrictEqual([r.ok, r.ml_nota.ok, r.ml_nota.etapa, c.tratados()[603].como, c.tratados()[603].ml_nota], [true, false, 'nota_403', 'cancelada', 'nota_403']); assert.ok(!/tok-ml/.test(JSON.stringify(r)));
      /* já tinha o OK: não repete */
      w = mlNotas({ ja: ['OK - NF 0131603 cancelada - pedido 9603 - via Checkout Offline'] }); c = cena({ reg: comNumero(), extra: w }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim');
      assert.deepStrictEqual([r.resolvido.nf_numero, r.ml_nota, w.gravadas], ['0131603', { ok: true, anotadas: 0, ja_tinha: 1 }, []]);
      /* devolução sem o número da devolução: o texto não inventa */
      w = mlNotas(); c = cena({ reg: comNumero(), extra: w }); c.ped[603] = PED(603, { numeroLoja: NL }); c.nfe[7603] = NF(603, { numeroPedidoLoja: NL }); r = await c.pedir('?resolver=603&como=devolvida&confirma=sim');
      assert.deepStrictEqual(w.gravadas, ['OK - NF de devolução (da NF ' + r.resolvido.nf_numero + ') - pedido ' + r.resolvido.numero + ' - via Checkout Offline']);
      assert.ok(/^\d+$/.test(String(r.resolvido.numero)), 'o pedido é o número do Bling');
      /* pedido que NÃO resolveu não anota nada */
      w = mlNotas(); c = cena({ reg: comNumero(), extra: w }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.ml_nota, w.gravadas.length, w.idas.some((x) => /notes/.test(x))], [false, undefined, 0, false], 'nota ainda autorizada: nada no ML');
      /* outro marketplace, ou empresa sem token do ML: nem tenta */
      w = mlNotas(); c = cena({ extra: w }); c.nfe[7604] = NF(604, { situacao: 2 }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.ml_nota, w.idas.length], [true, undefined, 0]);
      c = cena({ reg: comNumero() }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.ml_nota], [true, undefined]); }

    /* ═══ B5. 29/11 — venda da Shopee tratada: "OK" nas observações do pedido lá (pelo serviço dono do token) ═══ */
    { const sh = (resp) => { const idas = []; return { idas, anotarShopee: async (sn, texto) => { idas.push([sn, texto]); if (resp === 'ESTOURA') throw new Error('x'); return resp; } }; };
      let w = sh({ ok: true, anotadas: 1, ja_tinha: 0 }); c = cena({ extra: w }); c.nfe[7604] = NF(604, { situacao: 2 }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim');
      assert.deepStrictEqual([r.ok, r.shopee_nota, w.idas, c.tratados()[604].shopee_nota, r.ml_nota], [true, { ok: true, anotadas: 1, ja_tinha: 0 }, [['SH604', 'OK - NF ' + r.resolvido.nf_numero + ' cancelada - pedido ' + r.resolvido.numero + ' - via Checkout Offline']], 'ok', undefined]);
      /* devolução: o mesmo texto do ML (com o pedido do Bling) */
      w = sh({ ok: true, anotadas: 1 }); c = cena({ extra: w }); r = await c.pedir('?resolver=604&como=devolvida&confirma=sim&conferi=sim&devolucao_numero=131700');
      assert.deepStrictEqual([r.ok, w.idas[0][1]], [true, 'OK - NF de devolução 131700 (da NF ' + r.resolvido.nf_numero + ') - pedido ' + r.resolvido.numero + ' - via Checkout Offline']);
      /* a Shopee não deu: o tratamento fica, e a resposta diz */
      for (const resp of [{ ok: false, etapa: 'servico_sem_rota', erro: 'o serviço da Shopee ainda não tem a rota das observações' }, null, 'ESTOURA', { ok: 'sim' }]) {
        w = sh(resp); c = cena({ extra: w }); c.nfe[7604] = NF(604, { situacao: 2 }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim');
        assert.deepStrictEqual([r.ok, r.shopee_nota.ok, c.tratados()[604].como, c.tratados()[604].shopee_nota === 'ok'], [true, false, 'cancelada', false], JSON.stringify(resp)); }
      /* venda de outro marketplace: não chama a Shopee */
      w = sh({ ok: true }); c = cena({ extra: w }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, w.idas.length, r.shopee_nota], [true, 0, undefined]);
      /* pedido que não resolveu: nada na Shopee */
      w = sh({ ok: true }); c = cena({ extra: w }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, w.idas.length], [false, 0]); }

    /* ═══ B6. 29/11 — o que a Toolbox vai anotar no HISTÓRICO do pedido no Bling (ocorrencia_bling) ═══ */
    { c = cena(); c.nfe[7604] = NF(604, { situacao: 2 }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim');
      assert.deepStrictEqual(r.ocorrencia_bling, { pedido_id: '604', texto: 'OK - NF ' + r.resolvido.nf_numero + ' cancelada - pedido 9604 - via Checkout Offline', situacao_id: 12 }, 'no já cancelei a situação é lida agora');
      assert.ok(c.lidas.includes('/pedidos/vendas/604'));
      /* a situação personalizada vai como é (a tela decide não anotar) */
      c = cena(); c.nfe[7604] = NF(604, { situacao: 2 }); c.ped[604] = PED(604, { situacao: { id: 15 } }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.strictEqual(r.ocorrencia_bling.situacao_id, 15);
      /* o Bling não devolveu o pedido: sem situação (a tela não anota), e o tratamento fica */
      c = cena(); c.nfe[7604] = NF(604, { situacao: 2 }); c.ped[604] = 'ESTOURA'; r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.ocorrencia_bling.situacao_id, c.tratados()[604].como], [true, null, 'cancelada']);
      c = cena(); c.nfe[7604] = NF(604, { situacao: 2 }); c.ped[604] = PED(604, { situacao: { id: 'x' } }); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.strictEqual(r.ocorrencia_bling.situacao_id, null);
      /* devolução: a situação vem da conferência (uma leitura só do pedido) */
      c = cena(); r = await c.pedir('?resolver=604&como=devolvida&confirma=sim&conferi=sim&devolucao_numero=131700');
      assert.deepStrictEqual(r.ocorrencia_bling, { pedido_id: '604', texto: 'OK - NF de devolução 131700 (da NF ' + r.resolvido.nf_numero + ') - pedido 9604 - via Checkout Offline', situacao_id: 12 });
      assert.strictEqual(c.lidas.filter((x) => x === '/pedidos/vendas/604').length, 1, 'não lê o pedido duas vezes');
      /* não resolveu: nada pra anotar */
      c = cena(); r = await c.pedir('?resolver=604&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.ocorrencia_bling], [false, undefined]); }

    /* ═══ C. resolver ═══ */
    for (const qs of ['?resolver=abc&como=devolvida&confirma=sim', '?resolver=602&como=outra&confirma=sim', '?resolver=602&confirma=sim']) { c = cena(); r = await c.pedir(qs); assert.deepStrictEqual([r._s, r.ok, c.lidas.length, c.tratados()], [400, false, 0, null], qs); }
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida'); assert.deepStrictEqual([r.ok, r.etapa, c.lidas.length, c.tratados()], [false, 'confirmacao', 0, null]);
    /* devolvida, TikTok */
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim&devolucao_id=5550001&devolucao_numero=131700');
    assert.deepStrictEqual(r, { _s: 200, ok: true, resolvido: { pedido_id: '602', numero: 9602, nf_numero: '0131602', como: 'devolvida', devolucao_numero: '131700' }, ocorrencia_bling: { pedido_id: '602', texto: 'OK - NF de devolução 131700 (da NF 0131602) - pedido 9602 - via Checkout Offline', situacao_id: 12 }, empresa: 'emp', so_leitura: false });
    assert.deepStrictEqual(c.tratados(), { 602: { em: AGORA_ISO, como: 'devolvida', por: 'admin', origem: 'cancelado_no_bling', numero: 9602, numero_loja: 'TK602', nf_numero: '0131602', confirmacao: 'tiktok', devolucao_id: '5550001', devolucao_numero: '131700' } });
    assert.deepStrictEqual(await c.pend(), ['601', '603', '604'], 'saiu do aviso NA HORA');
    r = await c.pedir('?resolver=602&como=devolvida&confirma=sim'); assert.strictEqual(r.etapa, 'ja_tratado', 'duas vezes não');
    /* devolução com id/número tortos: resolve, mas não guarda o lixo */
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim&devolucao_id=abc&devolucao_numero=' + '9'.repeat(13)); assert.deepStrictEqual([r.ok, 'devolucao_id' in c.tratados()[602], 'devolucao_numero' in c.tratados()[602], r.resolvido.devolucao_numero], [true, false, false, null]);
    /* devolvida repete TODAS as conferências */
    c = cena(); c.tk.TK602 = TKCANC('TK602', { collection_time: 5 }); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.ok, r.etapa, c.tratados()], [false, 'postado', null]);
    c = cena(); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim'); assert.deepStrictEqual([r.ok, r.etapa, c.tratados()], [false, 'confirme_no_marketplace', null]);
    c = cena(); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.ok, c.tratados()[601].confirmacao, c.tratados()[601].numero_loja], [true, 'admin', 'ML601']);
    c = cena(); c.ped[601] = PED(601, { situacao: { id: 9 } }); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.etapa, c.tratados()], ['nao_cancelado', null]);
    c = cena(); c.nfe[7601] = NF(601, { situacao: 2 }); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.etapa, c.tratados()], ['cancelada', null]);
    c = cena({ conf: { 601: { conferido_em: 'x' } } }); r = await c.pedir('?resolver=601&como=devolvida&confirma=sim&conferi=sim'); assert.deepStrictEqual([r.etapa, c.tratados()], ['bipado', null]);
    /* a devolução já saiu (a Toolbox emitiu): mesmo com menos de 24 h o registro é aceito — recusar deixaria a nota devolvida sem baixa */
    c = cena(); r = await c.pedir('?resolver=603&como=devolvida&confirma=sim&conferi=sim'); assert.strictEqual(r.ok, true);
    /* cancelada: só com a nota CANCELADA no Bling; não precisa do marketplace nem do pedido */
    c = cena(); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.ok, r.etapa, /131603/.test(r.erro), c.lidas, c.tratados()], [false, 'nao_cancelada', true, ['/nfe/7603'], null]);
    c = cena(); c.nfe[7603] = NF(603, { situacao: { valor: 2 } }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim');
    assert.deepStrictEqual([r.ok, r.resolvido, c.lidas, c.tkIdas.length, c.tratados()[603]], [true, { pedido_id: '603', numero: 9603, nf_numero: '0131603', como: 'cancelada', devolucao_numero: null }, ['/nfe/7603', '/pedidos/vendas/603' /* 29/11: depois do registro, a situação pro histórico do Bling */], 0, { em: AGORA_ISO, como: 'cancelada', por: 'admin', origem: 'cancelado_no_bling', numero: 9603, numero_loja: 'ML603', nf_numero: '0131603' }]);
    assert.deepStrictEqual(await c.pend(), ['601', '602', '604']);
    c = cena(); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim&devolucao_id=5&devolucao_numero=6'); assert.deepStrictEqual(['devolucao_id' in c.tratados()[603], 'devolucao_numero' in c.tratados()[603]], [false, false], 'cancelada não guarda devolução');
    c = cena(); delete c.nfe[7603]; r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.etapa, c.tratados()], ['bling', null]);
    c = cena(); c.nfe[7603] = NF(601, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.etapa, c.tratados()], ['nota_diferente', null]);
    c = cena({ conf: { 603: { conferido_em: 'x' } } }); c.nfe[7603] = NF(603, { situacao: 2 }); r = await c.pedir('?resolver=603&como=cancelada&confirma=sim'); assert.strictEqual(r.etapa, 'bipado');
    c = cena(); r = await c.pedir('?resolver=999&como=cancelada&confirma=sim'); assert.deepStrictEqual([r.etapa, c.lidas.length], ['fora_da_lista', 0]);
    /* o registro não grava: diz, e o pedido continua no aviso */
    c = cena(); fs.mkdirSync(path.join(c.dir, T.ARQ + '.tmp')); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim'); assert.deepStrictEqual([r.ok, r.etapa, (await c.pend()).includes('602')], [false, 'registro', true]);
    /* o registro comum guarda o que o OUTRO fluxo (cancelado ainda na fila) já anotou; e limpa só o que passou de 120 dias */
    c = cena(); fs.writeFileSync(path.join(c.dir, T.ARQ), JSON.stringify({ 11: { em: AGORA_ISO, como: 'devolvida' }, 12: { em: new Date(AGORA - 121 * 864e5).toISOString(), como: 'cancelada' } }));
    await c.pedir('?resolver=602&como=devolvida&confirma=sim'); assert.deepStrictEqual(Object.keys(c.tratados()), ['11', '602']);
    /* nada é ESCRITO no Bling em nenhum caminho (a rota nem recebe blingWrite) */
    assert.ok(!/blingWrite/.test(fs.readFileSync(path.join(raiz, 'lib/checkout/rota-cancelados-bling.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));

    /* ═══ D. quem pode ═══ */
    for (const [qs, ck, mt] of [['?preparar=602', '', 'GET'], ['?preparar=602', 'est', 'GET'], ['?resolver=602&como=devolvida&confirma=sim', 'est', 'POST'], ['?resolver=602&como=devolvida&confirma=sim', '', 'POST']]) { c = cena(); r = await c.pedir(qs, ck, null, mt); assert.deepStrictEqual([r._s, r.error, c.lidas.length, c.tratados()], [404, 'not found', 0, null], qs + ck); }
    /* com a sessão: resolver por GET não passa; de outro site não passa; POST da mesma origem passa */
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim', 'adm', null, 'GET'); assert.deepStrictEqual([r._s, r.etapa, c.lidas.length, c.tratados()], [403, 'origem', 0, null]);
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim', 'adm', { 'sec-fetch-site': 'cross-site' }); assert.deepStrictEqual([r._s, r.etapa, c.tratados()], [403, 'origem', null]);
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim', 'adm', { origin: 'http://outro' }); assert.deepStrictEqual([r._s, c.tratados()], [403, null]);
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim', 'adm', { origin: 'http://x' }); assert.strictEqual(r.ok, true);
    c = cena(); r = await c.pedir('?preparar=602', 'adm', { 'sec-fetch-site': 'cross-site' }, 'POST'); assert.strictEqual(r._s, 403, 'POST de outro site, mesmo sem resolver');
    /* com a chave (segredo): GET serve */
    c = cena(); r = await c.pedir('?resolver=602&como=devolvida&confirma=sim&k=chave-cbt', '', null, 'GET'); assert.deepStrictEqual([r.ok, !!c.tratados()[602]], [true, true]);
    /* a lista e o ?varrer seguem por GET com a sessão */
    c = cena(); r = await c.pedir('', 'adm', { 'sec-fetch-site': 'cross-site' }); assert.strictEqual(r.ok, true);
    /* peça que falta: diz qual, e não age */
    for (const pc of ['blingGet', 'garantirSitCancel', 'lerConferidos', 'cacheDir']) { const ex = {}; ex[pc] = undefined; c = cena({ extra: ex }); for (const qs of ['?preparar=602', '?resolver=602&como=devolvida&confirma=sim']) { r = await c.pedir(qs); assert.deepStrictEqual([r.ok, r.etapa, c.tratados()], [false, 'sem_peca', null], pc + qs); } r = await c.pedir(''); assert.strictEqual(r.ok, true, 'a lista não depende de ' + pc); }

    /* ═══ E. pelo routes REAL das três empresas ═══ */
    for (const emp of ['girassol', 'amb', 'good']) {
      const prefE = CE.prefixoDe(emp), dirE = path.join(PASTAS, emp);
      const arq = { girassol: 'girassol-backup-offline/gbo-app.js', amb: 'amb-checkout-offline/index.js', good: 'good-checkout-offline/index.js' }[emp];
      const h = require(path.join(raiz, arq)).routes(async () => ({}));
      const real = async (qs, mt) => { const u = new URL('http://x' + prefE + '/cancelados-bling' + qs); const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(bb) { this._b = String(bb || ''); } }; await h({ method: mt || 'GET', url: u.pathname + u.search, headers: {} }, res, u); return [res._s, res._b]; };
      const reg = REG(); reg.rodou_em = new Date().toISOString(); fs.writeFileSync(path.join(dirE, V.ARQ), JSON.stringify(reg));
      /* sem credencial: nada */
      for (const [qs, mt] of [['?preparar=602', 'GET'], ['?resolver=602&como=cancelada&confirma=sim', 'POST']]) { const s0 = await real(qs, mt); assert.ok([404, 401, 302, 403].includes(s0[0]) && !/7602/.test(s0[1]), emp + ': sem credencial respondeu ' + s0[0]); }
      assert.ok(!fs.existsSync(path.join(dirE, T.ARQ)));
      /* fora do aviso / tratado no registro DESTA empresa / bipado nos conferidos DESTA empresa: responde sem ir a lugar nenhum */
      let b = JSON.parse((await real('?preparar=999&k=chave-cbt'))[1]); assert.deepStrictEqual([b.ok, b.etapa, b.empresa], [false, 'fora_da_lista', emp], emp);
      fs.writeFileSync(path.join(dirE, T.ARQ), JSON.stringify({ 601: { em: new Date().toISOString(), como: 'devolvida' } }));
      b = JSON.parse((await real('?preparar=601&conferi=sim&k=chave-cbt'))[1]); assert.deepStrictEqual([b.ok, b.etapa], [false, 'ja_tratado'], emp + ': lê o registro dos tratados da pasta da empresa');
      fs.unlinkSync(path.join(dirE, T.ARQ));
      const confArq = path.join(dirE, 'conferidos.json'); const tinha = fs.existsSync(confArq) ? fs.readFileSync(confArq) : null;
      fs.writeFileSync(confArq, JSON.stringify({ 604: { conferido_em: 'x' } }));
      b = JSON.parse((await real('?preparar=604&conferi=sim&k=chave-cbt'))[1]);
      assert.ok(b.ok === false && (b.etapa === 'bipado'), emp + ': lê os conferidos da empresa — veio ' + JSON.stringify(b).slice(0, 160));
      if (tinha) fs.writeFileSync(confArq, tinha); else fs.unlinkSync(confArq);
      assert.ok(!/sem_peca/.test(JSON.stringify(b)), emp + ': a fábrica passa todas as peças');
      fs.unlinkSync(path.join(dirE, V.ARQ));
    }
  } finally { console.log = _l; console.warn = _w; console.error = _e; }
  _chegouAoFim = true;
  console.log('ok — cancelado no Bling com a NF valendo, tratar: preparar confere tudo na hora (pedido cancelado, não bipado, nota do pedido e autorizada, 24 h); "não foi enviado" vem do marketplace (TikTok) ou do admin (&conferi=sim); "já cancelei" só com a nota cancelada; sai do aviso na hora; nada é escrito no Bling; só admin, POST com a sessão; nas três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
