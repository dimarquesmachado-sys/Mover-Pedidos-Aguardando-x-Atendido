'use strict';
/* 14/10 — parecer do Codex (6.6): /status-mkt com a base de vendas do dia AUSENTE respondia ok com
   ml/shopee/tiktok em `canais_checados` e checados:0 — cobertura anunciada sem ter conferido nada.
   Monta a FÁBRICA de produção (lib/checkout/fabrica-rotas-painel.js) com peças de mentira, diretório
   temporário e um fetch que reprova qualquer chamada de rede. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let redes = 0;
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => { redes++; throw new Error('rede não era pra ser chamada'); } };
process.env.ADMIN_KEY = 'chave-teste';
const { criarRotasPainel } = require('../lib/checkout/fabrica-rotas-painel');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'smkt-'));
  const readJson = (f, pad) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return pad; } };
  let resp = null;
  const h = criarRotasPainel({ empresa: 'good', prefixo: '/good-checkout-offline', pecas: {
    json: (res, st, o) => { resp = { st, o }; }, lerChaveAdmin: (req, u) => u.searchParams.get('k'), validarSessao: () => null,
    readJson, writeJson: (f, o) => fs.writeFileSync(f, JSON.stringify(o)), CACHE_DIR: tmp, fsx: fs, pathx: path,
    estadoRotinas: { custo: {}, vendas: {} }, ehAdmin: () => false, readBody: async () => '', travaPesada: () => null, custoSyncTravado: () => false,
    _urlStatus: () => '', LOJA_MKT: {}, CONFERIDOS_FILE: path.join(tmp, 'conf.json'), garantirTokenML: async () => 'tk' } });
  const chama = async () => { resp = null; await h({ method: 'GET', headers: {} }, {}, '/good-checkout-offline/status-mkt', 'GET',
    new URL('http://x/good-checkout-offline/status-mkt?k=chave-teste&de=2026-10-01&ate=2026-10-13')); return resp; };

  // 1) sem arquivo: não sei — nenhum canal conferido
  let r = await chama();
  assert.ok(r && r.st === 200 && r.o.ok === true, JSON.stringify(r));
  assert.strictEqual(r.o.sem_base, true); assert.deepStrictEqual(r.o.canais_checados, [], 'anunciou canal conferido sem base');
  assert.ok(r.o.sem_cobertura.includes('ml') && r.o.sem_cobertura.includes('shopee') && r.o.sem_cobertura.includes('tiktok'));
  assert.strictEqual(r.o.aviso_base, 'Cancelamentos não conferidos: não consegui ler as vendas no Bling. Tento de novo sozinho a cada 5 minutos.');
  // 2) arquivo vazio e nenhuma leitura boa marcada: idem
  fs.writeFileSync(path.join(tmp, '_vendas_dia.json'), '{}');
  r = await chama(); assert.strictEqual(r.o.sem_base, true); assert.deepStrictEqual(r.o.canais_checados, []);
  /* 26/12: vazio COM a leitura inteira do Bling (menos de 30 min, zero venda) = não houve venda: sem aviso. Leitura velha, que contou venda (o arquivo
     sumiu depois), do futuro ou estragada = não sei, e a frase diz quando foi a última boa */
  const JAN = { de: '2026-10-01', ate: '2026-10-13' };
  const lida = path.join(tmp, '_vendas_dia_lida.json'), min = (n) => new Date(Date.now() - n * 60000).toISOString();
  for (const [l, sem] of [[{ em: min(4), vendas: 0, ...JAN }, true], [{ em: min(29), vendas: 0, ...JAN }, true], [{ em: min(31), vendas: 0, ...JAN }, false], [{ em: min(4), vendas: 7, ...JAN }, false], [{ em: 'x', vendas: 0, ...JAN }, false], [{ em: min(4), ...JAN }, false], [{ em: min(4), vendas: 0 }, false], [{ em: min(4), vendas: 0, de: 'x', ate: '2026-10-13' }, false], [[], false], ['oi', false]]) {
    fs.writeFileSync(lida, JSON.stringify(l)); r = await chama(); const rot = JSON.stringify(l);
    assert.deepStrictEqual([!!r.o.sem_vendas, !!r.o.sem_base, !!r.o.aviso_base, r.o.checados, r.o.canais_checados.length, r.o.sem_cobertura.length], sem ? [true, false, false, 0, 3, 0] : [false, true, true, 0, 0, 6], rot);
    if (!sem) assert.ok(r.o.aviso_base.startsWith('Cancelamentos não conferidos: não consegui ler as vendas no Bling'), rot + ': ' + r.o.aviso_base);
    if (!sem) assert.strictEqual(/a última leitura boa foi em \d\d\/\d\d às \d\d:\d\d\)/.test(r.o.aviso_base), Number.isInteger(l.vendas) && l.em !== 'x' && l.de === JAN.de, rot + ': ' + r.o.aviso_base);
  }
  /* (Codex #2078) a leitura boa só vale pros dias que ela pediu: período mais antigo (ou que passa dela) não foi conferido, e a frase é a dele */
  for (const [de, ate] of [['2026-10-02', '2026-10-13'], ['2026-10-01', '2026-10-12'], ['2026-12-23', '2026-12-27']]) {
    fs.writeFileSync(lida, JSON.stringify({ em: min(4), vendas: 0, de, ate })); r = await chama();
    assert.deepStrictEqual([!!r.o.sem_vendas, r.o.sem_base, r.o.canais_checados, r.o.aviso_base], [false, true, [], 'Cancelamentos: esta conferência só olha as vendas dos últimos 3 dias. As de antes, quem confere é a varredura da noite.'], de + ' a ' + ate);
  }
  assert.strictEqual(fs.readFileSync(path.join(tmp, '_vendas_dia.json'), 'utf8'), '{}', 'a conferência do dia vazio não regrava a lista');
  fs.rmSync(lida);
  // 3) base EXISTE e não tem pedido no período: período vazio de verdade, conferido
  fs.writeFileSync(path.join(tmp, '_vendas_dia.json'), JSON.stringify({ a: { numero: 1, numero_loja: '2000000000001', marketplace: 'ml', data: '2026-09-01' } }));
  r = await chama(); assert.ok(!r.o.sem_base); assert.deepStrictEqual(r.o.canais_checados, ['ml', 'shopee', 'tiktok']); assert.strictEqual(r.o.checados, 0); assert.deepStrictEqual([r.o.sem_cobertura, r.o.aviso_canais], [[], null], 'canal sem venda no período não avisa');
  // 3b) com venda no período: avisa só dos canais que têm venda e que esta conferência não olha (ou não conseguiu)
  const v = (numero, marketplace, extra) => Object.assign({ numero, numero_loja: 'n' + numero, marketplace, data: '2026-10-05' }, extra);
  fs.writeFileSync(path.join(tmp, '_vendas_dia.json'), JSON.stringify({ a: v(1, 'magalu'), b: v(2, 'magalu'), c: v(3, 'amazon'), d: v(4, 'madeira', { situacao: 'Cancelado' }), e: v(5, 'leroy', { data: '2026-09-01' }), f: v(6, null) }));
  r = await chama(); assert.deepStrictEqual([r.o.sem_cobertura, r.o.aviso_canais, r.o.canais_checados], [['magalu', 'amazon', 'outro'], 'Cancelamentos: ainda não conferi todas as vendas de Magalu, Amazon e outros canais. A varredura da noite confere de novo.', ['ml', 'shopee', 'tiktok']]);
  assert.strictEqual(redes, 0, 'chamou rede');
  fs.writeFileSync(path.join(tmp, '_vendas_dia.json'), JSON.stringify({ a: v(1, 'ml'), b: v(2, 'shopee'), c: v(3, 'tiktok') }));
  r = await chama(); assert.deepStrictEqual([r.o.sem_cobertura, r.o.aviso_canais], [['ml', 'shopee', 'tiktok'], 'Cancelamentos: ainda não conferi todas as vendas de Mercado Livre, Shopee e TikTok. A varredura da noite confere de novo.'], 'canal que falhou é dito'); redes = 0;
  // 4) as telas que consomem a rota mostram o aviso da base
  for (const f of ['girassol-backup-offline/dashboard.html', 'lib/checkout/painel/dashboard.html']) { const tela = require('./_tela-empresa').lerTela(f);
    assert.ok(/if\(d\.aviso_base\) avisos\.push\(d\.aviso_base\)/.test(tela) && /if\(d\.aviso_canais\) avisos\.push\(d\.aviso_canais\)/.test(tela), f + ' não mostra o aviso'); }
  // 5) AMB e Girassol têm handler PRÓPRIO (rotasProprias) que vence a fábrica (Codex #690). Prova por EXECUÇÃO:
  //    monta o módulo de cada empresa com o cache apontado pra um diretório vazio e chama a rota de verdade.
  for (const [emp, arq, pref, envDir] of [['AMB', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_CACHE_DIR'],
                                           ['Girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_CACHE_DIR']]) {
    process.env[envDir] = fs.mkdtempSync(path.join(os.tmpdir(), 'smkt-' + emp + '-'));
    const mod = require(path.join(__dirname, '..', arq));
    const handler = mod.routes(async () => ({}));
    const u = new URL('http://x' + pref + '/status-mkt?k=chave-teste&de=2026-10-01&ate=2026-10-13');
    const res = { _s: 0, _b: '', writeHead(st) { this._s = st; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
    await handler({ method: 'GET', url: u.pathname + u.search, headers: {} }, res, u);
    let o = null; try { o = JSON.parse(res._b); } catch (e) {}
    assert.ok(o && o.ok === true, emp + ': status-mkt não respondeu (' + res._s + ' ' + res._b.slice(0, 120) + ')');
    assert.strictEqual(o.sem_base, true, emp + ': handler próprio anunciou cobertura sem base');
    assert.deepStrictEqual(o.canais_checados, [], emp + ': canal conferido sem base');
  }
  assert.strictEqual(redes, 0, 'chamou rede');
  console.log('ok — status-mkt sem base de vendas do dia não anuncia cobertura; período vazio de verdade segue conferido');
  process.exit(0);   /* os módulos da AMB e da Girassol deixam timers vivos — sem isto o processo não termina */
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
