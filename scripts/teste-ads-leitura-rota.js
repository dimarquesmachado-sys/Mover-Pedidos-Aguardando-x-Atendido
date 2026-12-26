'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 23/12/2026 — a rota `<prefixo>/ads-leitura` (o dono: "bora tentar agora, sem esperar madrugada"): roda SÓ a leitura de Ads
   da empresa autorizada, em segundo plano, com as mesmas regras da madrugada (uma tentativa por dia lido); sem `?agora=1`
   só mostra o que já foi lido, sem ir ao ML; só admin; empresa não autorizada é recusada; o token nunca aparece. Testa a
   madrugada de verdade (lib/checkout/noturna-empresa) com o ML falso. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const N = require('../lib/checkout/noturna-empresa');

const TOKEN = 'TOKEN-DA-ROTA-XYZ';
process.env.ADMIN_KEY = 'adm-ads';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
function mlFalso(trava) {
  const vistos = [];
  const f = async (url) => {
    vistos.push(url);
    if (trava) await trava;
    let corpo = { message: 'sem resposta' }, st = 500;
    if (url.includes('/advertising/advertisers')) { st = 200; corpo = { advertisers: [{ advertiser_id: 55, site_id: 'MLB', advertiser_name: 'AMB' }] }; }
    else if (url.includes('campaigns/search')) { st = 200; corpo = { paging: { total: 1 }, results: [{ id: 7, name: 'Luminárias', status: 'active', budget: 55, metrics: { cost: 9.9, clicks: 4 } }] }; }
    else if (url.includes('/ad_groups/metrics')) { st = 200; corpo = { results: [{ ad_group_id: 70, metrics: { cost: 9.9 } }] }; }
    return { status: st, json: async () => corpo };
  };
  f.vistos = vistos;
  return f;
}
const ctxDe = (empresa, prefixo, cacheDir, fetch) => ({ empresa, prefixo, cacheDir, fetch, garantirTokenML: async () => TOKEN,
  VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (res, c, b) => { res.c = c; res.b = b; } });
async function chamar(n, prefixo, q, chave) {
  const res = { c: 0, b: null };
  const tratou = await n.rotas({ method: 'GET', headers: chave ? { 'x-admin-key': chave } : {} }, res, new URL('http://h' + prefixo + '/ads-leitura' + (q || '')));
  assert.strictEqual(tratou, true);
  return res;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-rota-'));
  try {
    const f = mlFalso();
    const n = N.criarNoturna(ctxDe('amb', '/amb-checkout-offline', dir, f));
    /* só admin: sem a chave, 404 e nada vai ao ML */
    assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1')).c, 404);
    /* empresa não autorizada: recusada */
    const ng = N.criarNoturna(ctxDe('good', '/good-checkout-offline', dir, f));
    assert.strictEqual((await chamar(ng, '/good-checkout-offline', '?agora=1', 'adm-ads')).c, 403);
    /* sem ?agora=1: só o estado, nada vai ao ML */
    let r = await chamar(n, '/amb-checkout-offline', '', 'adm-ads');
    assert.deepStrictEqual([r.c, r.b.foto, r.b.tentativa, r.b.agora], [200, null, null, null]);
    assert.strictEqual(f.vistos.length, 0);
    /* ?agora=1: dispara em segundo plano (202) e a foto aparece no estado */
    r = await chamar(n, '/amb-checkout-offline', '?agora=1', 'adm-ads');
    assert.strictEqual(r.c, 202);
    for (let i = 0; i < 60; i++) { await espera(100); r = await chamar(n, '/amb-checkout-offline', '', 'adm-ads'); if (r.b.agora && !r.b.agora.rodando) break; }
    assert.ok(r.b.agora && r.b.agora.rodando === false && /1 campanha\(s\), 1 grupo\(s\) · gasto R\$ 9\.90 · 3 chamada\(s\)/.test(r.b.agora.resultado), JSON.stringify(r.b.agora));
    assert.deepStrictEqual([r.b.foto.campanhas.map((c) => c.campanha), r.b.foto.grupos, r.b.foto.chamadas, r.b.fotos_guardadas], [['7'], 1, 3, 1]);
    assert.ok(!JSON.stringify(r.b).includes(TOKEN), 'o token apareceu na rota');
    assert.strictEqual(f.vistos.length, 3);
    /* de novo no mesmo dia: não vai ao ML (uma tentativa por dia lido) */
    await chamar(n, '/amb-checkout-offline', '?agora=1', 'adm-ads');
    for (let i = 0; i < 30; i++) { await espera(50); r = await chamar(n, '/amb-checkout-offline', '', 'adm-ads'); if (!r.b.agora.rodando) break; }
    assert.ok(/já gravada/.test(r.b.agora.resultado), JSON.stringify(r.b.agora));
    assert.strictEqual(f.vistos.length, 3, 'uma segunda rodada no mesmo dia foi ao ML');
    /* &dia= (23/12, "testar hoje"): escolhe o dia lido, até ontem; fora do formato ou hoje = 400 e nada vai ao ML */
    const hojeSP = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const diaAntes = (n) => new Date(Date.parse(hojeSP + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
    for (const ruim of [hojeSP, 'abc', '2026-13-45', '2026-11-31', '2026-02-30', diaAntes(-3), diaAntes(91), '2020-01-01']) assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1&dia=' + ruim, 'adm-ads')).c, 400, ruim);
    assert.strictEqual(f.vistos.length, 3, 'um dia inválido foi ao ML');
    assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1&dia=' + diaAntes(5), 'adm-ads')).c, 202);
    for (let i = 0; i < 60; i++) { await espera(100); r = await chamar(n, '/amb-checkout-offline', '', 'adm-ads'); if (!r.b.agora.rodando) break; }
    assert.ok(new RegExp('^' + diaAntes(5) + ': 1 campanha').test(r.b.agora.resultado), JSON.stringify(r.b.agora));
    assert.strictEqual(f.vistos.length, 6, 'o dia escolhido não foi lido');
    assert.ok(f.vistos[4].includes('date_from=' + diaAntes(5)), f.vistos[4]);
    assert.strictEqual(r.b.fotos_guardadas, 2);
    /* &de=&ate= (23/12, "30 dias pra trás"): o período dia a dia; inválido = 400 sem ir ao ML */
    for (const q of ['&de=' + diaAntes(8), '&ate=' + diaAntes(8), '&de=' + diaAntes(6) + '&ate=' + diaAntes(8), '&de=' + diaAntes(8) + '&ate=' + hojeSP, '&dia=' + diaAntes(8) + '&de=' + diaAntes(8) + '&ate=' + diaAntes(7), '&de=' + diaAntes(95) + '&ate=' + diaAntes(7)]) {
      assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1' + q, 'adm-ads')).c, 400, q);
    }
    assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1&refazer=1', 'adm-ads')).c, 400, 'refazer sem o dia');
    assert.strictEqual(f.vistos.length, 6, 'um período inválido foi ao ML');
    assert.strictEqual((await chamar(n, '/amb-checkout-offline', '?agora=1&de=' + diaAntes(8) + '&ate=' + diaAntes(6), 'adm-ads')).c, 202);
    for (let i = 0; i < 100; i++) { await espera(100); r = await chamar(n, '/amb-checkout-offline', '', 'adm-ads'); if (!r.b.agora.rodando) break; }
    assert.ok(/^3 dia\(s\) lido\(s\)/.test(r.b.agora.resultado), JSON.stringify(r.b.agora));
    assert.deepStrictEqual(r.b.agora.periodo.lidos, [diaAntes(8), diaAntes(7), diaAntes(6)]);
    assert.strictEqual(r.b.fotos_guardadas, 5);
    assert.strictEqual(r.b.por_dia.length, 5);
    /* 25/12 — os botões da aba Ads: POST, só admin, mesma origem, só a empresa autorizada */
    {
      const posta = async (nn, pre, qual, h) => { const res = { c: 0, b: null }; await nn.rotas({ method: 'POST', headers: Object.assign({ host: 'h', origin: 'http://h', 'sec-fetch-site': 'same-origin' }, h) }, res, new URL('http://h' + pre + '/agentes-ads-' + qual)); for (let i = 0; i < 40 && !res.c; i++) await espera(50); return res; };
      const A = { 'x-admin-key': 'adm-ads' }, d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-rota3-')), AC = require('../lib/ads-coleta');
      let solta; const f3 = mlFalso(new Promise((s) => { solta = s; })), n3 = N.criarNoturna(ctxDe('amb', '/amb', d3, f3)), g3 = N.criarNoturna(ctxDe('good', '/good', d3, f3)), s3 = N.criarNoturna(Object.assign(ctxDe('amb', '/amb', d3, f3), { garantirTokenML: undefined }));
      for (const qual of ['faltam', 'parcial']) {
        assert.deepStrictEqual([(await posta(n3, '/amb', qual)).c, (await posta(n3, '/amb', qual, { 'x-admin-key': 'errada' })).c, (await posta(g3, '/good', qual, A)).c, (await posta(s3, '/amb', qual, A)).c], [404, 404, 403, 503], qual);
      }
      assert.strictEqual(f3.vistos.length, 0);
      fs.mkdirSync(path.join(d3, AC.PASTA), { recursive: true }); for (const d of AC.diasQueFaltam(d3).slice(0, -2)) fs.writeFileSync(path.join(d3, AC.PASTA, d + '.json'), '{}');
      assert.strictEqual((await posta(n3, '/amb', 'faltam', A)).c, 202); assert.strictEqual((await posta(n3, '/amb', 'faltam', A)).c, 409);
      solta(); for (let i = 0; i < 100 && AC.completando(d3); i++) await espera(100);
      assert.deepStrictEqual([AC.diasQueFaltam(d3), f3.vistos.length], [[], 6]);
      const p3 = await posta(n3, '/amb', 'parcial', A); assert.deepStrictEqual([p3.c, p3.b, f3.vistos.length], [200, { ok: true, lido: true }, 9]);
      const cai = N.criarNoturna(ctxDe('amb', '/amb', fs.mkdtempSync(path.join(d3, 'x-')), async () => ({ status: 429, json: async () => ({}) }))), r3 = await posta(cai, '/amb', 'parcial', A);
      assert.ok(r3.c === 502 && !JSON.stringify(r3.b).includes(TOKEN), JSON.stringify(r3));
      const vistosAntes = []; const d4 = fs.mkdtempSync(path.join(d3, 'y-')), n4 = N.criarNoturna(ctxDe('amb', '/amb', d4, async (u) => { vistosAntes.push(u); return { status: 429, json: async () => ({}) }; }));
      assert.strictEqual((await posta(n4, '/amb', 'faltam', A)).c, 202); for (let i = 0; i < 60 && (AC.completando(d4) || !AC.recusa(d4)); i++) await espera(50);
      const n429 = vistosAntes.length; assert.deepStrictEqual([(await posta(n4, '/amb', 'faltam', A)).c, vistosAntes.length], [429, n429], 'recusado há pouco: o clique não insiste');
      fs.rmSync(d3, { recursive: true, force: true });
    }
    /* enquanto roda, outro disparo é recusado (409) */
    let soltar; const trava = new Promise((s) => { soltar = s; });
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-rota2-'));
    const n2 = N.criarNoturna(ctxDe('amb', '/amb-checkout-offline', dir2, mlFalso(trava)));
    assert.strictEqual((await chamar(n2, '/amb-checkout-offline', '?agora=1', 'adm-ads')).c, 202);
    await espera(20);
    assert.strictEqual((await chamar(n2, '/amb-checkout-offline', '?agora=1', 'adm-ads')).c, 409);
    soltar();
    for (let i = 0; i < 60; i++) { await espera(100); r = await chamar(n2, '/amb-checkout-offline', '', 'adm-ads'); if (!r.b.agora.rodando) break; }
    fs.rmSync(dir2, { recursive: true, force: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('ok — /ads-leitura: só admin, só a empresa autorizada, ?agora=1 roda só a leitura de Ads em segundo plano (uma por dia lido; &dia= escolhe o dia, até ontem), o estado sem ?agora não vai ao ML e o token nunca aparece');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
