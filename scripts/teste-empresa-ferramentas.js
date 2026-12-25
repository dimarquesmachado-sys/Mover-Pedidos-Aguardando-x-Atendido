'use strict';
/* 25/12/2026 (Codex A322) — Respostas Rápidas e Frágil atendem a empresa que está no contrato, sem lista escrita à mão.
   Os módulos de PRODUÇÃO, num servidor HTTP de verdade, em dois processos: com o contrato de hoje e com uma quarta
   empresa ligada (`serrana`) + uma desligada (`aurora`). Disco temporário, Bling falso. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const raiz = path.join(__dirname, '..');

if (!process.argv[2]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ferr-'));
  try {
    const c = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
    const nova = (id, ligada) => ({ id_canonico: id, nome: id[0].toUpperCase() + id.slice(1) + ' Casa', aliases: [id], slug_http: '/' + id, prefixo_env: id.toUpperCase() + '_', prefixo_fiscal: id.toUpperCase() + '_', sufixo_tabelas: '_' + id, capacidades: ['fiscal', 'ml'], ativa_em: { 'mover-pedidos': ligada } });
    c.empresas.serrana = nova('serrana', true); c.empresas.aurora = nova('aurora', false);
    fs.writeFileSync(path.join(tmp, 'quatro.json'), JSON.stringify(c));
    fs.writeFileSync(path.join(tmp, 'quebrado.json'), '{ isto nao e json');
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^FRAGIL_|^RESPOSTAS_|BLING_CLIENT_ID$|^EMPRESAS$|^SKIP_EMPRESAS$|^CONTRATO_EMPRESAS_ARQ$/.test(k)) delete env[k];
    for (const [modo, arq] of [['tres', ''], ['quatro', 'quatro.json'], ['quebrado', 'quebrado.json']]) {
      const dir = path.join(tmp, modo); fs.mkdirSync(path.join(dir, 'fragil'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'fragil', 'skus.json'), JSON.stringify({ skus: { VELHO: { nome: 'da lista das tres' } } }));
      const r = spawnSync(process.execPath, [__filename, modo], { encoding: 'utf8', timeout: 60000, env: { ...env, ...(arq ? { CONTRATO_EMPRESAS_ARQ: path.join(tmp, arq) } : {}),
        FRAGIL_DATA_DIR: path.join(dir, 'fragil'), RESPOSTAS_DATA_DIR: path.join(dir, 'respostas'), RESPOSTAS_API_KEY: 'chave-de-teste', RESPOSTAS_USUARIOS: 'dono:x1y2',
        FRAGIL_USUARIOS: 'dono:x1y2', FRAGIL_USUARIOS_GIRASSOL: 'gi:x1y2', FRAGIL_USUARIOS_SERRANA: 'se:x1y2', BLING_CLIENT_ID: 'a', SERRANA_BLING_CLIENT_ID: 'b' } });
      assert.strictEqual(r.status, 0, modo + ':\n' + r.stdout.slice(-1500) + r.stderr.slice(-2500));
      if (modo === 'quebrado') assert.ok(/não li as empresas do contrato/.test(r.stderr), 'o contrato ilegível é dito no log');
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('OK: Respostas Rápidas e Frágil atendem a empresa do contrato; as três seguem iguais; a desligada fica de fora; contrato ilegível não derruba');
  process.exit(0);
}

const quatro = process.argv[2] === 'quatro';
/* o Bling falso: o Frágil chama pelo node-fetch */
const bling = { usados: [], respostas: [] };
const nf = require.resolve('node-fetch');
require.cache[nf] = { id: nf, filename: nf, loaded: true, exports: async (url, o) => { bling.usados.push(o.headers.Authorization); const st = bling.respostas.shift() || 200; return { ok: st === 200, status: st, json: async () => ({ data: [{ id: 1, codigo: 'PM1', nome: 'Perna' }] }) }; } };

(async () => {
  const rr = require('../respostas-rapidas');
  const fr = require('../fragil');
  const corpo = (req) => new Promise((ok) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => ok(b ? JSON.parse(b) : {})); });
  const rotas = [rr.routes(corpo), fr.routes(corpo)];
  const srv = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://x'); for (const r of rotas) if (await r(req, res, u)) return; if (!res.headersSent) { res.writeHead(404); res.end('nada'); } });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const pede = async (p, o = {}) => { const r = await fetch(base + p, { ...o, body: o.body && JSON.stringify(o.body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { /* tela */ } return { st: r.status, t, j }; };

  /* ── Respostas Rápidas ── */
  const lojas = ['AMBTOTAL', 'GIRASSOL', 'GIMPO', ...(quatro ? ['SERRANA'] : [])];
  for (const l of ['girassol', 'gimpo', 'ambtotal', 'GIRASSOL']) assert.strictEqual((await pede('/respostas-rapidas/' + l + '/painel')).st, 200, 'painel de ' + l);
  assert.strictEqual((await pede('/respostas-rapidas/serrana/painel')).st, quatro ? 200 : 404, 'o painel da empresa nova só existe com ela no contrato');
  for (const l of ['aurora', 'good', 'inventada']) assert.strictEqual((await pede('/respostas-rapidas/' + l + '/painel')).st, 404, l + ' não tem painel');
  assert.strictEqual((await pede('/respostas-rapidas/girassol/manifest.json')).j.start_url, '/respostas-rapidas/girassol/painel', 'os arquivos da loja seguem servidos');
  for (const p of ['/respostas-rapidas/painel', '/respostas-rapidas/gimpo/painel']) {
    const t = (await pede(p)).t;
    assert.ok(t.includes("const LOJAS = '" + lojas.join(',') + "'.split(',')") && !t.includes('{{'), p + ': a tela recebe as lojas do servidor');
  }
  const authRR = require('../respostas-rapidas/auth');
  const sessRR = { 'X-Session-Token': authRR.criarSessao('dono', 'admin') };
  const criar = (loja) => pede('/respostas-rapidas/api/admin/criar', { method: 'POST', headers: sessRR, body: { loja, categoria: 'ambos', titulo: 't', texto: 'x' } });
  assert.strictEqual((await criar('GIMPO')).j.ok, true, 'cria na GOOD (GIMPO)');
  assert.strictEqual((await criar('SERRANA')).st, quatro ? 200 : 400, 'cria na empresa nova só com ela no contrato');
  assert.strictEqual((await criar('AURORA')).st, 400);
  assert.strictEqual((await pede('/respostas-rapidas/api/respostas?loja=SERRANA', { headers: { 'X-API-Key': 'chave-de-teste' } })).j.respostas.length, quatro ? 1 : 0, 'a extensão lê a resposta dela');

  /* ── Frágil ── */
  const entra = async (u) => (await pede('/fragil/api/login', { method: 'POST', body: { usuario: u, senha: 'x1y2' } })).j;
  const dono = await entra('dono');
  assert.deepStrictEqual(dono.empresas, ['girassol', 'good', 'ambtotal', ...(quatro ? ['serrana'] : [])], 'o login geral entra em todas, na ordem de sempre');
  assert.deepStrictEqual(dono.nomesEmpresas, quatro ? { serrana: 'Serrana Casa' } : {}, 'e leva o nome da nova');
  assert.deepStrictEqual((await entra('gi')).empresas, ['girassol'], 'o login de uma empresa continua só nela');
  assert.deepStrictEqual((await entra('se')).empresas, quatro ? ['serrana'] : undefined, 'o login da empresa nova vem da env dela');
  const h = { 'X-Session-Token': dono.token };
  assert.deepStrictEqual((await pede('/fragil/api/me', { headers: h })).j.nomesEmpresas, dono.nomesEmpresas);
  assert.deepStrictEqual(Object.keys((await pede('/fragil/api/skus?empresa=girassol')).j.skus), ['VELHO'], 'as três herdam a lista antiga, como sempre');
  assert.strictEqual((await pede('/fragil/api/skus?empresa=aurora')).st, 400);
  const nova = await pede('/fragil/api/skus?empresa=serrana');
  if (quatro) {
    assert.deepStrictEqual(nova.j.skus, {}, '⚠️ a empresa nova NÃO herda produto frágil das outras');
    assert.strictEqual((await pede('/fragil/api/skus?empresa=serrana', { method: 'POST', headers: h, body: { skus: { NOVO: { nome: 'dela' } } } })).st, 200);
    assert.deepStrictEqual(Object.keys((await pede('/fragil/api/skus?empresa=serrana')).j.skus), ['NOVO'], 'grava na lista dela');
    assert.strictEqual((await pede('/fragil/api/auditoria?empresa=serrana', { headers: h })).j.eventos.length, 1);
  } else assert.strictEqual(nova.st, 400);
  assert.deepStrictEqual(Object.keys((await pede('/fragil/api/skus')).j.skus), ['VELHO'], 'a extensão antiga (sem empresa) segue com a união das três');
  assert.deepStrictEqual((await pede('/fragil/health')).j.buscaPorEmpresa, ['girassol', ...(quatro ? ['serrana'] : [])], 'a busca por empresa confere a env de cada uma');

  /* a busca no catálogo: com o token que a fábrica fiscal montou, e nada de outra conta */
  const busca = () => pede('/fragil/api/buscar?q=PM1&empresa=serrana', { headers: h });
  if (quatro) {
    assert.ok(/ainda não está ligado/.test((await busca()).j.avisoEmpresa), 'sem o fiscal montado, diz — não mostra catálogo de outra');
    const mm = require('../lib/fiscal/montar-empresa');
    assert.strictEqual(bling.usados.length, 0, 'e não chama o Bling');
    mm.pecasDaEmpresa = (id) => (id === 'serrana' ? { tokenManager: { garantirToken: async () => 'token-da-serrana', renovarToken: async () => 'token-novo' } } : null);
    bling.respostas = [401];
    const r = (await busca()).j;
    assert.deepStrictEqual(bling.usados.slice(0, 2), ['Bearer token-da-serrana', 'Bearer token-novo'], 'token dela, e a renovação também é a dela');
    assert.strictEqual(r.resultados[0].codigo, 'PM1');
  } else assert.strictEqual((await busca()).st, 403);
  srv.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
