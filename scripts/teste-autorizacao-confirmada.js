'use strict';
/* 26/12 — a volta do OAuth só troca o login da empresa depois que o admin confirma (lib/http/autorizacao-confirmada).
   A. a peça num servidor de verdade: sem confirmar a rota não é chamada; com a chave é, uma vez só, no mesmo endereço; o navegador lembrado; o freio.
   B. o index.js de produção: TODA volta de OAuth do repositório pede a confirmação (e a página de "feito" e a recusa do marketplace passam). */
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const raiz = path.join(__dirname, '..');
const { criar, RE_VOLTA } = require('../lib/http/autorizacao-confirmada');
const CHAVE = 'chave-de-teste-' + 'x'.repeat(20);

const pedir = (porta, metodo, caminho, corpo, cab) => new Promise((ok) => {
  const h = Object.assign({}, cab); if (corpo != null) { h['Content-Type'] = 'application/x-www-form-urlencoded'; h['Content-Length'] = Buffer.byteLength(corpo); }
  const r = http.request({ host: '127.0.0.1', port: porta, method: metodo, path: caminho, headers: h, timeout: 30000 }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => ok({ code: res.statusCode, body: b, cab: res.headers })); });
  r.on('error', () => ok({ code: 0, body: '', cab: {} })); r.on('timeout', () => r.destroy()); r.end(corpo || undefined);
});
const form = (q, k) => new URLSearchParams(k == null ? { q } : { q, k }).toString();
const PERGUNTA = /Confirmar a troca do login/;

(async () => {
  /* ═══ A ═══ */
  let t = 1e12, chave = CHAVE; const chamadas = [];
  const guarda = criar({ chave: () => chave, agora: () => t });
  const srv = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://h'); if (await guarda(req, res, u)) return; chamadas.push(req.method + ' ' + u.pathname + ' ' + (u.searchParams.get('code') || u.searchParams.get('auth_code') || '-')); res.end('rota'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const P = srv.address().port, G = (c, h) => pedir(P, 'GET', c, null, h), B = (c, b, h) => pedir(P, 'POST', c, b, h);
  let r = await G('/good/callback?code=DE-FORA&state=1');
  assert.ok(r.code === 200 && PERGUNTA.test(r.body) && /name="k"/.test(r.body) && r.cab['x-frame-options'] === 'DENY' && r.cab['cache-control'] === 'no-store'); assert.deepStrictEqual(chamadas, [], 'sem confirmar, a rota não é chamada');
  /* 31/12 — o dono: "qual chave de admin q é? não diz": a tela diz qual é e em que serviço do Render ela fica (o nome que o próprio Render dá), nunca o valor */
  { const servico = process.env.RENDER_SERVICE_NAME, diz = async () => (/<p class="d">(.*?)<\/p>/.exec((await G('/good/callback?code=X')).body) || [])[1];
    delete process.env.RENDER_SERVICE_NAME; assert.strictEqual(await diz(), 'É a <b>ADMIN_KEY</b> do Mover-Pedidos. No Render: serviço <b>mover-pedidos</b> › <b>Environment</b>.');
    process.env.RENDER_SERVICE_NAME = 'outro<b>'; assert.ok((await diz()).includes('serviço <b>outro&lt;b&gt;</b> ›'));
    if (servico === undefined) delete process.env.RENDER_SERVICE_NAME; else process.env.RENDER_SERVICE_NAME = servico;
    assert.ok(!r.body.includes(CHAVE) && /O código da autorização vence rápido \(o do Bling, em 1 minuto\)/.test(r.body)); }
  for (const [k, st] of [[undefined, 403], ['', 403], ['errada', 403], [CHAVE + 'x', 403]]) { r = await B('/good/callback', form('code=DE-FORA&state=1', k)); assert.ok(r.code === st && !r.cab['set-cookie'] && !r.cab.location, 'chave ' + k); }
  r = await G('/good/callback?code=DE-FORA&state=1&confirmado=inventado'); assert.ok(PERGUNTA.test(r.body));
  r = await G('/good/callback?code=%22%3E%3Cscript%3Ealert(1)%3C/script%3E&state=1'); assert.ok(!/<script/.test(r.body), 'o que vem no endereço é texto');
  /* a chave certa: volta pro mesmo endereço, com o passe */
  r = await B('/good/callback', form('code=MEU&state=a%20b', CHAVE)); assert.strictEqual(r.code, 303); const volta = r.cab.location, ck = r.cab['set-cookie'][0];
  assert.ok(/^\/good\/callback\?code=MEU&state=a\+b&confirmado=[0-9a-f]{48}$/.test(volta) && /HttpOnly; SameSite=Lax/.test(ck) && !ck.includes(CHAVE) && !volta.includes(CHAVE));
  assert.ok(PERGUNTA.test((await G(volta.replace('code=MEU', 'code=OUTRO'))).body), 'o passe não vale pra outro código'); assert.deepStrictEqual(chamadas, []);
  r = await B('/good/callback', form('code=MEU&state=1', CHAVE)); const v2 = r.cab.location;
  assert.ok(PERGUNTA.test((await G(v2.replace('/good/', '/amb/'))).body), 'nem pra outra empresa');
  r = await B('/good/callback', form('code=MEU&state=1', CHAVE)); const v3 = r.cab.location;
  assert.strictEqual((await G(v3)).body, 'rota'); assert.deepStrictEqual(chamadas.splice(0), ['GET /good/callback MEU']);
  assert.ok(PERGUNTA.test((await G(v3)).body), 'o passe vale uma vez'); assert.deepStrictEqual(chamadas, []);
  r = await B('/good/callback', form('code=MEU&state=1', CHAVE)); t += 3 * 60000; assert.ok(PERGUNTA.test((await G(r.cab.location)).body), 'e por 2 minutos');
  /* o navegador lembrado: não pede a chave, mas o toque continua sendo preciso */
  const lembra = { cookie: 'x=1; ' + ck.split(';')[0] };
  r = await G('/amb/callback-ml?code=Z', lembra); assert.ok(PERGUNTA.test(r.body) && !/name="k"|ADMIN_KEY/.test(r.body), 'lembrado: sem o campo e sem a explicação da chave'); assert.deepStrictEqual(chamadas, [], 'o link sozinho não troca nada, nem no navegador do admin');
  r = await B('/amb/callback-ml', form('code=Z'), lembra); assert.strictEqual(r.code, 303); await G(r.cab.location, lembra); assert.deepStrictEqual(chamadas.splice(0), ['GET /amb/callback-ml Z']);
  const [ate, ass] = ck.split(';')[0].split('=')[1].split('.');
  for (const c of [(Number(ate) + 1) + '.' + ass, ate + '.' + '0'.repeat(64)]) assert.strictEqual((await B('/amb/callback-ml', form('code=Z'), { cookie: 'conf_autorizacao=' + c })).code, 403, 'cookie mexido');
  chave = 'trocada-' + CHAVE; assert.strictEqual((await B('/amb/callback-ml', form('code=Z'), lembra)).code, 403, 'trocou a chave de admin: o navegador é esquecido'); chave = CHAVE;
  t += 91 * 86400000; assert.strictEqual((await B('/amb/callback-ml', form('code=Z'), lembra)).code, 403, '90 dias'); t += 86400000;
  /* sem a chave de admin no servidor, ninguém autoriza (nem com a chave vazia) */
  chave = ''; r = await B('/callback', form('code=Z', '')); assert.ok(r.code === 503 && !r.cab.location); chave = CHAVE;
  /* o freio: 5 erradas do mesmo aparelho */
  for (let i = 0; i < 5; i++) await B('/callback', form('code=Z', 'n' + i), { 'cf-connecting-ip': '9.9.9.9' });
  assert.strictEqual((await B('/callback', form('code=Z', CHAVE), { 'cf-connecting-ip': '9.9.9.9' })).code, 429); assert.strictEqual((await B('/callback', form('code=Z', CHAVE), { 'cf-connecting-ip': '8.8.8.8' })).code, 303, 'só aquele aparelho');
  /* o que não troca login passa direto; formulário sem código ou gigante, não */
  for (const c of ['/callback?feito=abc', '/magalu/callback?error=access_denied&state=good', '/good/pedido/callback/1?code=1', '/x?code=1']) assert.strictEqual((await G(c)).body, 'rota', c);
  assert.strictEqual((await B('/callback', form('state=1', CHAVE))).code, 400); assert.notStrictEqual((await B('/callback', 'q=' + 'a'.repeat(20000))).code, 303); srv.close();

  /* ═══ B. o servidor de produção ═══ */
  const fontes = []; (function andar(d) { for (const x of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', 'scripts', 'test', 'docs', 'public', 'toolbox-extensao'].includes(x.name)) continue; const f = path.join(d, x.name); if (x.isDirectory()) andar(f); else if (/\.js$/.test(x.name)) fontes.push(f); } })(raiz);
  const voltas = new Set(['/callback', '/callback-nf', '/callback-ml'].flatMap((s) => ['', '/amb', '/good'].map((p) => p + s)));
  for (const f of fontes) for (const m of fs.readFileSync(f, 'utf8').matchAll(/p === '(\/[^']*callback[^']*)'/g)) voltas.add(m[1]);
  assert.ok(voltas.size >= 17, 'achei só ' + voltas.size + ' voltas'); for (const v of voltas) assert.ok(RE_VOLTA.test(v), v + ' escapa da confirmação');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'autoriza-')), porta = await new Promise((ok) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => ok(n)); }); });
  const env = Object.assign({}, process.env, { ADMIN_KEY: CHAVE, PORT: String(porta) }); for (const v of ['GIRABKP_CACHE_DIR', 'AMBBKP_CACHE_DIR', 'GOODBKP_CACHE_DIR', 'TIKTOK_CACHE_DIR']) { env[v] = path.join(tmp, v); fs.mkdirSync(env[v]); }
  const proc = spawn(process.execPath, [path.join(raiz, 'index.js')], { cwd: raiz, env, stdio: 'ignore' });
  try {
    let de = 0; for (let i = 0; i < 80 && !de; i++) { await new Promise((x) => setTimeout(x, 500)); de = (await pedir(porta, 'GET', '/')).code; } assert.ok(de, 'o servidor não subiu');
    for (const v of voltas) for (const q of ['code', 'auth_code']) { const x = await pedir(porta, 'GET', v + '?' + q + '=DE-FORA&state=good'); assert.ok(x.code === 200 && PERGUNTA.test(x.body), v + ' trocou sem confirmar (' + x.code + ')'); }
    const f = await pedir(porta, 'GET', '/good/callback?feito=abc'); assert.ok(f.code === 200 && /nenhuma autorização recente/.test(f.body), 'a página de feito abre sem confirmar');
    const c = await pedir(porta, 'POST', '/tiktok/callback', form('code=X&state=nao-existe', CHAVE)); assert.strictEqual(c.code, 303);
    const fim = await pedir(porta, 'GET', c.cab.location); assert.ok(fim.code === 400 && /desconhecida/.test(fim.body), 'confirmado, chega na rota: ' + fim.code + ' ' + fim.body.slice(0, 80));
  } finally { proc.kill('SIGKILL'); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('ok — a autorização de Bling, Mercado Livre, Magalu e TikTok só troca o login da empresa com a confirmação do admin (' + voltas.size + ' voltas)');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
