'use strict';
/* 26/12/2026 — A CHAVE DE ADMIN VALE PELO CABEÇALHO TAMBÉM NO TIKTOK, NO TIKTOK ADS E NO MAGALU (check do Devoluções pedido pelo dono).
   O serviço das Devoluções pergunta ao Mover pelas devoluções do TikTok e só conseguia mandar a chave no ENDEREÇO (?k=), porque estas três
   peças não olhavam o cabeçalho — e endereço fica em log de proxy. Aqui, pelas rotas de verdade (`tratar`):
     1. a chave no `x-admin-key` e no `Authorization: Bearer` abre a rota; a do endereço (os links do dono) segue valendo;
     2. chave errada, sem chave, ou o serviço sem ADMIN_KEY: 404, como antes — e a certa no endereço não salva a errada do cabeçalho;
     3. nenhuma peça do Mover volta a ler a ADMIN_KEY só do endereço. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const RAIZ = path.join(__dirname, '..'), CHAVE = 'chave-do-teste-1234567890';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chave-cab-'));
process.env.MAGALU_DATA_DIR = path.join(dir, 'magalu'); process.env.TIKTOK_DATA_DIR = path.join(dir, 'tiktok'); process.env.TIKTOK_ADS_DATA_DIR = path.join(dir, 'ads'); process.env.TIKTOK_CACHE_DIR = dir;
process.env.ADMIN_KEY = CHAVE;
global.fetch = async () => { throw new Error('sem rede no teste'); };
const { json } = require('../lib/http');
const tkt = require('../tiktok-oauth'), ads = require('../tiktok-ads'), mgl = require('../magalu-oauth');

async function pedir(mod, caminho, headers) {
  const url = new URL('http://x' + caminho), r = { st: 0, corpo: '' };
  const res = { headersSent: false, setHeader() {}, getHeader() {}, writeHead(s) { r.st = s; this.headersSent = true; return this; }, write(c) { r.corpo += c; }, end(c) { if (c) r.corpo += c; this.fim = true; } };
  const req = { method: 'GET', url: caminho, headers: headers || {}, on() {}, socket: {} };
  r.tratou = await mod.tratar(req, res, url, json);
  return r;
}
const ROTAS = [['TikTok', tkt, '/tiktok/status'], ['TikTok Ads', ads, '/tiktok-ads/status'], ['Magalu NF Full', mgl, '/magalu/nf-full?empresa=amb'], ['Magalu pedido', mgl, '/magalu/pedido-sonda?empresa=amb'], ['Magalu pedidos do dia', mgl, '/magalu/pedidos-do-dia?empresa=amb']];

(async () => {
  for (const [nome, mod, rota] of ROTAS) {
    const com = (k) => rota + (rota.includes('?') ? '&' : '?') + 'k=' + k;
    for (const [o, caminho, h] of [['x-admin-key', rota, { 'x-admin-key': CHAVE }], ['Bearer', rota, { authorization: 'Bearer ' + CHAVE }], ['endereço', com(CHAVE), {}]]) {
      const r = await pedir(mod, caminho, h);
      assert.ok(r.tratou && r.st !== 404 && r.st !== 0, nome + ' com a chave por ' + o + ': ' + r.st + ' ' + r.corpo.slice(0, 120));
    }
    for (const [o, caminho, h] of [['sem chave', rota, {}], ['errada no cabeçalho', rota, { 'x-admin-key': 'errada' }], ['errada no endereço', com('errada'), {}], ['errada no cabeçalho, certa no endereço', com(CHAVE), { 'x-admin-key': 'errada' }]]) {
      const r = await pedir(mod, caminho, h); assert.strictEqual(r.st, 404, nome + ', ' + o + ': ' + r.st + ' ' + r.corpo.slice(0, 120));
    }
    delete process.env.ADMIN_KEY;
    for (const h of [{}, { 'x-admin-key': '' }, { 'x-admin-key': 'undefined' }]) { const r = await pedir(mod, rota, h); assert.strictEqual(r.st, 404, nome + ' sem ADMIN_KEY no ambiente: ' + r.st); }
    process.env.ADMIN_KEY = CHAVE;
    console.log('ok  ' + nome + ': cabeçalho, Bearer e endereço abrem; sem chave ou com a errada, 404');
  }
  /* 3: quem ainda lê a chave do endereço também olha o cabeçalho (as que RECUSAM a do endereço ficam de fora: elas a leem pra recusar) */
  const so = []; const andar = (d) => { for (const it of fs.readdirSync(path.join(RAIZ, d), { withFileTypes: true })) { const p = path.join(d, it.name);
    if (it.isDirectory()) { if (!/^(node_modules|scripts|test|public|docs|\.git|toolbox-extensao)$/.test(it.name)) andar(p); }
    else if (/\.js$/.test(it.name)) fs.readFileSync(path.join(RAIZ, p), 'utf8').split('\n').forEach((l, i) => { if (/(\bq|searchParams)\.get\('k'\)/.test(l) && !/headers|lerChaveAdmin|não é aceita/.test(l) && p !== path.join('lib', 'http', 'chave-admin.js') && p !== path.join('lib', 'checkout', 'historico.js')) so.push(p + ':' + (i + 1)); }); } };
  andar('.'); assert.deepStrictEqual(so, [], 'lê a chave só do endereço: ' + so.join(', '));
  console.log('ok  nenhuma peça do Mover lê a chave de admin só do endereço');
  fs.rmSync(dir, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error('FALHOU: ' + (e.stack || e)); process.exit(1); });
