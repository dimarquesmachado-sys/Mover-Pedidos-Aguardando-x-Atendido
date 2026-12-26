'use strict';
/* 25/12/2026 — o pedido que o Magalu cancelou sai do histórico de vendas (dashboard e DRE), nas três empresas, inclusive o
   que já tinha entrado. Prova, com as peças DE PRODUÇÃO:
   A) quem sai: só o pedido cancelado por inteiro e DESTA loja (a entrega avulsa cancelada, a devolução sem cancelamento, o
      pedido de outro vendedor e o sem vendedor ficam);
   B) as duas fontes (a coleta e o cofre) somam, por empresa; o que não leu vira aviso, nunca "nenhum";
   C) a varredura: apaga pelo nº na loja só no canal do Magalu, marca o arquivo do dia e os finalizados, e deixa a marca que o
      backfill e o resgate respeitam; sem Bling e sem Shopee, o Magalu roda do mesmo jeito;
   D) a coleta diária pede o ano UMA vez por empresa, e o que falhou no ano não derruba a janela de todo dia. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mgc-'));
process.env.MAGALU_DATA_DIR = pasta;
const MC = require('../lib/magalu-cancelados');
const { criarCanceladosDaEmpresa } = require('../lib/checkout/cancelados-empresa');
const { sellerMagalu } = require('../lib/empresas');
const COD = (n) => '15000000000000' + String(n).padStart(2, '0');
const ped = (n, o) => Object.assign({ code: COD(n), status: 'cancelled', cancelado: true, seller: 'magazinegirassol' }, o);
const grava = (emp, pedidos, o) => fs.writeFileSync(path.join(pasta, 'cancelados-' + emp + '.json'), JSON.stringify(Object.assign({ pedidos, ok_em: new Date().toISOString() }, o)));
const disco = () => { const m = {}; let gravou = 0; return { m, vezes: () => gravou, readJson: (p, d) => (p in m ? JSON.parse(JSON.stringify(m[p])) : d), writeJson: (p, v) => { gravou++; m[p] = JSON.parse(JSON.stringify(v)); } }; };
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ A ═══ */
  const lista = { a: ped(1), b: ped(2, { status: 'delivered' }), c: ped(3, { status: 'finished', cancelado: false, tem_devolucao: true }), d: ped(4, { seller: 'outraloja' }), e: ped(5, { seller: null }), f: ped(6, { code: 'LU-' + COD(6), status: 'canceled' }), g: ped(7, { code: 'x' }), h: null };
  assert.deepStrictEqual(MC.codigosCancelados(lista, 'magazinegirassol'), [COD(1), COD(6)], 'só o cancelado por inteiro e desta loja');
  { const U = '0f8fad5b-d9cb-469f-a165-70867728950e', um = (o) => MC.codigosCancelados({ a: ped(1, o) }, 'MagazineGirassol'); assert.deepStrictEqual([um({ id: U }), um({ code: U }), um({ id: 'x' })], [[COD(1), U], [U], [COD(1)]], 'os dois números com que o Bling grava a venda');
    for (const seller of ['magazinegirassol-outlet', 'magazine']) assert.deepStrictEqual(um({ seller, id: U }), [], seller + ' é outra loja');
    assert.strictEqual(MC.resumirPedido({ id: U, code: COD(1), status: 'cancelled' }).id, U); }
  assert.deepStrictEqual([MC.codigosCancelados(lista, ''), MC.codigosCancelados(null, 'x')], [[], []], 'sem saber o vendedor, nada sai');
  /* o resumo de verdade: a entrega avulsa cancelada marca `cancelado`, e mesmo assim a venda fica */
  const r = MC.resumirPedido({ code: COD(8), status: 'delivered', approved_at: 'x', deliveries: [{ status: 'cancelled', seller: { name: 'magazinegirassol' } }, { status: 'delivered' }] });
  assert.ok(r.cancelado === true && MC.codigosCancelados({ r }, 'magazinegirassol').length === 0, 'uma entrega caiu, o resto da venda vale');

  /* ═══ B ═══ */
  const liga = (emp, dk) => criarCanceladosDaEmpresa(emp, { deps: () => ({ CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', path, readJson: dk.readJson, writeJson: dk.writeJson, histCache: {},
    garantirToken: async () => { throw new Error('sem Bling'); }, garantirSitCancel: async () => ({ ids: [], nomes: [] }), blingGet: async () => ({ ok: false }), supaCfg: () => ({ url: 'https://x.supabase.co', key: 'k' }) }) });
  const cofre = require('../lib/magalu-financeiro-cofre').criarCofre({ pasta });
  for (const emp of ['girassol', 'good', 'amb']) {
    const L = liga(emp, disco());
    assert.deepStrictEqual(L.ctx.canceladosNoMagalu(), { codigos: [], numeros: [], avisos: ['ainda sem a coleta dos cancelados'] }, emp + ': sem coleta é aviso, não "nenhum"');
    grava(emp, { a: ped(1, { seller: sellerMagalu(emp) }), d: ped(4, { seller: 'outraloja' }) });
    cofre.guardarVarios(emp, [{ codigo: COD(1), fonte: 'relatorio', cancelado: true }, { codigo: COD(9), fonte: 'relatorio', cancelado: true, liquidado: true, repasse: 10 }, { codigo: COD(10), fonte: 'relatorio', cancelado: false }, { codigo: COD(11), fonte: 'api' }]);
    assert.deepStrictEqual(L.ctx.canceladosNoMagalu(), { codigos: [COD(1), COD(9)], numeros: [COD(1), COD(9), 'LU-' + COD(1), 'LU-' + COD(9)], avisos: [] }, emp + ': a coleta e o cofre somam; repasse positivo não salva o cancelado; sem dizer se cancelou, fica');
  }
  { const L = liga('girassol', disco()), arq = path.join(pasta, 'cancelados-girassol.json'), bom = fs.readFileSync(arq);
    const avisa = (re, o) => { const m = L.ctx.canceladosNoMagalu(); assert.ok(re.test(m.avisos.join()), JSON.stringify(m.avisos)); assert.deepStrictEqual(m.codigos.sort(), o); };
    fs.writeFileSync(arq, '{'); avisa(/não li a coleta/, [COD(1), COD(9)]);
    grava('girassol', { a: ped(1) }, { ok_em: null }); avisa(/nunca terminou/, [COD(1), COD(9)]);
    grava('girassol', { a: ped(2) }, { ok_em: new Date(Date.now() - 5 * 864e5).toISOString() }); avisa(/parada há 5 dias/, [COD(1), COD(2), COD(9)]);
    fs.writeFileSync(arq, bom); const cof = cofre.arquivo('girassol'), bc = fs.readFileSync(cof); fs.writeFileSync(cof, '{'); avisa(/não pôde ser lido/, [COD(1)]); fs.writeFileSync(cof, bc); }

  /* ═══ C ═══ */
  { const dk = disco(), L = liga('girassol', dk), urls = []; const F = global.fetch;
    dk.m['/c/_vendas_dia.json'] = { a: { numero: 1, numero_loja: COD(1), marketplace: 'magalu', situacao: 'Atendido' }, b: { numero: 2, numero_loja: COD(9), marketplace: 'ml', canal_fonte: 'loja', situacao: 'Atendido' }, i: { numero: 6, numero_loja: 'LU-' + COD(1), marketplace: 'amazon', canal_fonte: 'inferido' }, l: { numero: 5, numero_loja: 'LU-' + COD(9), marketplace: 'magalu' }, z: { numero: 3, numero_loja: COD(50), marketplace: 'magalu', situacao: 'Atendido' } };
    dk.m['/c/conf.json'] = { p: { numero_loja: COD(9), marketplace: 'magalu' }, q: { numero_loja: COD(50) }, s: { numero_loja: COD(1) }, m: { numero_loja: COD(1), marketplace: 'ml', canal_fonte: 'loja' }, n: { numero_loja: COD(9), marketplace: 'amazon' } };
    global.fetch = async (u, o) => { urls.push([o.method, decodeURIComponent(String(u))]); return { ok: true, headers: { get: () => '*/3' } }; };
    let v; try { v = await L.varrerCancelados(45); } finally { global.fetch = F; }
    assert.deepStrictEqual([v.do_magalu, v.apagados_magalu, v.apagados, v.erros, v.msg], [2, 6, 6, 0, 'concluído'], JSON.stringify(v)); assert.ok(v.aviso_bling && !v.aviso_magalu, 'o Bling fora do ar não para o Magalu');
    { const U = '0f8fad5b-d9cb-469f-a165-70867728950e'; grava('girassol', { a: ped(1, { id: U }) }); dk.m['/c/_vendas_dia.json'].u = { numero: 4, numero_loja: U, marketplace: 'magalu' }; const u2 = []; global.fetch = async (u) => { u2.push(decodeURIComponent(String(u))); return { ok: true, headers: { get: () => '*/1' } }; }; let w; try { w = await L.varrerCancelados(45); } finally { global.fetch = F; }
      assert.ok(w.do_magalu === 2 && u2[1].includes('"' + U + '"') && !u2[1].includes('canal=') && dk.m['/c/_vendas_dia.json'].u.cancelado_mkt === 1 && dk.m['/c/_cancelados_shopee.json']['magalu:' + U], 'a venda gravada pelo UUID também sai, e o pedido conta uma vez: ' + JSON.stringify(w)); delete dk.m['/c/_cancelados_shopee.json']['magalu:' + U]; }
    assert.deepStrictEqual(urls.map((u) => [u[0], u[1].split('?')[1]]), [['DELETE', 'empresa=eq.girassol&canal=eq.magalu&numero_loja=in.("' + COD(1) + '","' + COD(9) + '")'], ['DELETE', 'empresa=eq.girassol&numero_loja=in.("LU-' + COD(1) + '","LU-' + COD(9) + '")']], 'só de dígitos, no canal do Magalu; o LU- e o UUID, em qualquer canal');
    const dia = dk.m['/c/_vendas_dia.json']; assert.deepStrictEqual([dia.a.cancelado_mkt, dia.a.situacao, dia.b.cancelado_mkt, dia.z.cancelado_mkt, dia.l.cancelado_mkt], [1, 'Cancelado no Magalu', undefined, undefined, 1], 'só a venda do Magalu daquele número');
    assert.deepStrictEqual([dk.m['/c/conf.json'].p.cancelado, dk.m['/c/conf.json'].q.cancelado, dk.m['/c/conf.json'].s.cancelado, dk.m['/c/conf.json'].m.cancelado, dk.m['/c/conf.json'].n.cancelado, dia.i.cancelado_mkt], [1, undefined, 1, undefined, 1, 1], 'o finalizado de outro canal com o mesmo número fica');
    assert.deepStrictEqual(Object.keys(dk.m['/c/_cancelados_shopee.json']).sort(), [COD(1), COD(9), 'LU-' + COD(1), 'LU-' + COD(9)].map((x) => 'magalu:' + x).sort(), 'a marca que o backfill e o resgate leem, só do Magalu');
    { const { cancelouNoMarketplace: cm } = require('../lib/checkout/cancelados-empresa'), M = new Set(Object.keys(dk.m['/c/_cancelados_shopee.json']));
      assert.ok(cm(M, COD(1), 'magalu') && cm(M, COD(1), null) && !cm(M, COD(1), 'shopee') && !cm(M, COD(1), 'ml') && !cm(new Set([COD(1)]), COD(2), null) && cm(new Set([COD(1)]), COD(1), 'shopee'), 'a marca do Magalu não cancela venda de outro canal; a antiga (Shopee/Bling) segue valendo'); }
    const antes = dk.vezes(); L.ctx.marcarCanceladosMkt([COD(1), COD(9)], 'magalu'); assert.strictEqual(dk.vezes(), antes, 'toda noite a mesma lista: não regrava à toa');
    fs.unlinkSync(path.join(pasta, 'cancelados-girassol.json')); global.fetch = async () => ({ ok: false, headers: { get: () => null } }); try { v = await L.varrerCancelados(45); } finally { global.fetch = F; }
    assert.ok(/ainda sem a coleta/.test(v.aviso_magalu) && v.do_magalu === 2 && v.erros === 2, 'o que não leu e o que não apagou aparecem no status: ' + JSON.stringify(v)); grava('girassol', { a: ped(1) }); }
  for (const a of ['backfill-motor', 'backfill-empresa']) assert.ok(/canceladosMkt[^\n]*_cancelados_shopee\.json/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout', a + '.js'), 'utf8')), a + ' lê a marca');

  /* ═══ D ═══ */
  { const { rodar } = require('../lib/coletas-diarias'); let ch = [], falta = { girassol: true, amb: true }, anoFalha = false;
    const mag = { faltaOAnoDeCancelados: (e) => !!falta[e], coletarCancelados: async (e, dias, o) => { ch.push([e, dias, o.seller]); if (dias === 365) { if (anoFalha) return anoFalha === 'meio' ? { ok: true, truncou: true, vistos: 9 } : { ok: false, erro: 'recusou' }; falta[e] = false; } return { ok: true, vistos: 1 }; } };
    const vai = async () => { ch = []; return rodar({ empresas: ['girassol', 'good', 'amb'], magalu: () => mag, sellerMagalu: (e) => 's-' + e, dias: 120, esperaMs: 0 }); };
    await vai(); assert.deepStrictEqual(ch, [['girassol', 365, 's-girassol'], ['good', 120, 's-good'], ['amb', 365, 's-amb']]);
    await vai(); assert.deepStrictEqual(ch.map((x) => x[1]), [120, 120, 120], 'o ano é uma vez só');
    falta = { girassol: true }; anoFalha = true; const f = await vai(); assert.deepStrictEqual(ch.slice(0, 2).map((x) => x[1]), [365, 120], 'o ano falhou: a janela de todo dia roda'); assert.ok(/recusou/.test(f.empresas.girassol.magalu_ano) && /1 visto/.test(f.empresas.girassol.magalu));
    anoFalha = 'meio'; const t = await vai(); assert.deepStrictEqual(ch.slice(0, 2).map((x) => x[1]), [365, 120], 'o ano veio pela metade: a janela de todo dia roda'); assert.ok(/truncada/.test(t.empresas.girassol.magalu_ano) && /1 visto/.test(t.empresas.girassol.magalu)); }
  { /* a coleta de verdade: o ano só conta como feito quando a volta do ano terminou inteira */
    const F = global.fetch, M = require('../magalu-oauth'), falta = () => M.faltaOAnoDeCancelados('girassol'); let st = 200, cheia = false, torta = null, vazia = false; const urls = [];
    fs.unlinkSync(path.join(pasta, 'cancelados-girassol.json')); assert.strictEqual(falta(), true, 'sem o arquivo, falta');
    fs.writeFileSync(path.join(pasta, 'girassol.json'), JSON.stringify({ refresh_token: 'r', access_token: 'a', access_exp: Date.now() + 36e5 }));
    global.fetch = async (u) => { urls.push(String(u)); const um = { code: COD(1), status: 'cancelled', approved_at: 'x', deliveries: [{ status: 'cancelled', seller: { name: 'magazinegirassol' } }] }; return { ok: st === 200, status: st, json: async () => { if (torta === 'corpo') throw new Error('x'); return torta ? { erro: 'x' } : { results: vazia ? [] : cheia ? Array(50).fill(um) : [um] }; } }; };
    const T = global.setTimeout; global.setTimeout = (fn, ms, ...x) => T(fn, ms === 250 ? 0 : ms, ...x);
    try {
      assert.ok((await M.coletarCancelados('girassol', 120)).ok); assert.strictEqual(falta(), true, 'a janela de 120 dias não é o ano');
      st = 500; assert.strictEqual((await M.coletarCancelados('girassol', 365)).ok, false); assert.strictEqual(falta(), true, 'erro não é o ano');
      st = 200; cheia = true; assert.strictEqual((await M.coletarCancelados('girassol', 365)).truncou, true); assert.strictEqual(falta(), true, 'lista truncada não é o ano');
      cheia = false; for (torta of ['corpo', 'sem lista']) { const t = await M.coletarCancelados('girassol', 365); assert.ok(!t.ok && /sem a lista/.test(t.erro)); assert.strictEqual(falta(), true, 'resposta que não abre não é "nenhum": ' + torta); } torta = null;
      vazia = true; assert.ok((await M.coletarCancelados('girassol', 120)).ok, 'lista vazia de verdade é "nenhum"'); vazia = false; urls.length = 0; assert.ok((await M.coletarCancelados('girassol', 365)).ok); assert.strictEqual(falta(), false);
      const desde = decodeURIComponent(urls[0].split('updated_at__gte=')[1]); assert.ok(Math.abs((Date.now() - Date.parse(desde)) / 864e5 - 365) < 0.1);
      await M.coletarCancelados('girassol', 120); assert.strictEqual(falta(), false, 'a de todo dia não desfaz o ano');
      assert.deepStrictEqual(liga('girassol', disco()).ctx.canceladosNoMagalu().codigos, [COD(1), COD(9)], 'o que a coleta grava é o que a varredura lê');
    } finally { global.fetch = F; global.setTimeout = T; } }
  fs.rmSync(pasta, { recursive: true, force: true }); fim = true;
  console.log('ok — o cancelado no Magalu sai do histórico nas três empresas, inclusive o que já tinha entrado, e não volta no backfill');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
