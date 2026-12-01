'use strict';
/* 01/12 — VARREDURA DE SEGURANÇA: o /good-mm-diag ficava ABERTO quando GOOD_MM_DIAG_KEY não existia no Render.
   Pior rota: /raw?url= — manda o TOKENMM (token da Madeira) pra QUALQUER URL; /pedidos e /pedido devolvem pedidos
   da Madeira com dado de cliente. Este teste roda o MÓDULO REAL com o https de mentira (nenhuma chamada sai daqui)
   e confere:
     A. sem nenhuma chave configurada, todas as rotas de dado/sonda respondem 401 e NADA sai pra rede;
     B. com a chave própria (GOOD_MM_DIAG_KEY) ou com a ADMIN_KEY do servidor (?k= ou header x-admin-key) passa;
        chave errada não passa;
     C. o token só viaja pra https em host da Madeira — site de fora, http e "madeiramadeira.com.br.outro" = 400 sem
        chamada nenhuma;
     D. /health e a página continuam abertas, e o /health não mostra o token. */
const assert = require('assert');
const https = require('https');
const { EventEmitter } = require('events');

const SEGREDO_MM = 'tokenmm-de-teste-nao-pode-sair';
process.env.GOOD_MM_TOKEN = SEGREDO_MM;
delete process.env.GOOD_MM_DIAG_KEY;
delete process.env.ADMIN_KEY;

/* https de mentira: registra pra onde iria e com qual header; responde 200 JSON */
const saidas = [];
https.request = (url, opts, cb) => {
  saidas.push({ url: String(url), token: opts && opts.headers && opts.headers.TOKENMM });
  const req = new EventEmitter();
  req.write = () => {}; req.destroy = () => {};
  req.end = () => setImmediate(() => {
    const resp = new EventEmitter();
    resp.statusCode = 200; resp.headers = { 'content-type': 'application/json' };
    cb(resp);
    resp.emit('data', Buffer.from('{"data":[]}')); resp.emit('end');
  });
  return req;
};

const mod = require('../good-mm-diag');
const handle = mod.routes();

function chamar(caminho, headers) {
  return new Promise((resolve) => {
    const urlObj = new URL('http://localhost' + caminho);
    const req = { method: 'GET', url: caminho, headers: headers || {} };
    const res = {
      status: 0, corpo: '',
      writeHead(c) { this.status = c; },
      end(b) { this.corpo = String(b || ''); resolve(this); },
    };
    Promise.resolve(handle(req, res, urlObj)).then((tratou) => { if (!tratou) resolve({ status: -1, corpo: '' }); });
  });
}

const ROTAS_FECHADAS = [
  '/good-mm-diag/raw?url=' + encodeURIComponent('https://envios.madeiramadeira.com.br/api/v1/lote/1/imprimir-pdf'),
  '/good-mm-diag/raw?url=' + encodeURIComponent('https://site-de-fora.example/pega'),
  '/good-mm-diag/pedidos?status=invoiced&limit=5',
  '/good-mm-diag/pedido?id=123',
  '/good-mm-diag/etiqueta?ref=ABC',
  '/good-mm-diag/sonda-post',
  '/good-mm-diag/varredura',
];

(async () => {
  /* A — sem nenhuma chave: tudo fechado, nada sai */
  for (const r of ROTAS_FECHADAS) {
    const x = await chamar(r);
    assert.strictEqual(x.status, 401, 'sem chave configurada, ' + r + ' tem que dar 401 (deu ' + x.status + ')');
    const x2 = await chamar(r + '&k=');
    assert.strictEqual(x2.status, 401, 'k vazio não pode passar: ' + r);
  }
  assert.strictEqual(saidas.length, 0, 'sem chave nenhuma chamada pode sair pra rede (saíram ' + saidas.length + ')');

  /* D — health e página continuam abertas; health não mostra o token */
  const h = await chamar('/good-mm-diag/health');
  assert.strictEqual(h.status, 200, 'health continua aberto');
  assert.ok(!h.corpo.includes(SEGREDO_MM), 'health não pode mostrar o token');
  assert.strictEqual(JSON.parse(h.corpo).chaveExigida, true, 'health diz que a chave é exigida');
  assert.strictEqual((await chamar('/good-mm-diag')).status, 200, 'a página continua abrindo');
  assert.ok((await chamar('/good-mm-diag')).corpo.includes("prompt('Chave (k):'"), 'a página pede a chave antes de chamar as rotas');

  /* B — chave própria */
  process.env.GOOD_MM_DIAG_KEY = 'chave-diag-certa';
  const urlMM = '/good-mm-diag/raw?url=' + encodeURIComponent('https://envios.madeiramadeira.com.br/api/v1/lote/1/imprimir-pdf');
  assert.strictEqual((await chamar(urlMM + '&k=errada')).status, 401, 'chave errada não passa');
  assert.strictEqual(saidas.length, 0, 'chave errada não chama a Madeira');
  const ok1 = await chamar(urlMM + '&k=chave-diag-certa');
  assert.strictEqual(ok1.status, 200, 'chave própria certa passa');
  assert.strictEqual(saidas.length, 1, 'uma chamada saiu');
  assert.strictEqual(new URL(saidas[0].url).hostname, 'envios.madeiramadeira.com.br', 'saiu pra Madeira');
  assert.strictEqual(saidas[0].token, SEGREDO_MM, 'com o token');
  assert.strictEqual((await chamar(urlMM, { 'x-admin-key': 'chave-diag-certa' })).status, 200, 'chave própria pelo header passa');

  /* B — só a ADMIN_KEY configurada */
  delete process.env.GOOD_MM_DIAG_KEY;
  process.env.ADMIN_KEY = 'admin-certa';
  assert.strictEqual((await chamar(urlMM + '&k=chave-diag-certa')).status, 401, 'chave própria apagada não vale mais');
  assert.strictEqual((await chamar(urlMM + '&k=admin-certa')).status, 200, 'ADMIN_KEY na URL passa');
  assert.strictEqual((await chamar(urlMM, { 'x-admin-key': 'admin-certa' })).status, 200, 'ADMIN_KEY no header passa');
  assert.strictEqual((await chamar('/good-mm-diag/pedidos', { 'x-admin-key': 'admin-certa' })).status, 200, 'pedidos com a ADMIN_KEY passa');
  assert.strictEqual((await chamar('/good-mm-diag/pedidos', { 'x-admin-key': 'outra' })).status, 401, 'pedidos com chave errada não passa');

  /* C — o token só vai pra https da Madeira */
  const antes = saidas.length;
  for (const fora of ['https://site-de-fora.example/pega', 'http://envios.madeiramadeira.com.br/api', 'https://madeiramadeira.com.br.outro.example/x',
                      'https://outromadeiramadeira.com.br/x', 'ftp://envios.madeiramadeira.com.br/x', 'nada']) {
    const r1 = await chamar('/good-mm-diag/raw?url=' + encodeURIComponent(fora), { 'x-admin-key': 'admin-certa' });
    assert.strictEqual(r1.status, 400, '/raw com ' + fora + ' tem que dar 400 (deu ' + r1.status + ')');
    const r2 = await chamar('/good-mm-diag/sonda-post?url=' + encodeURIComponent(fora), { 'x-admin-key': 'admin-certa' });
    assert.strictEqual(r2.status, 400, '/sonda-post com ' + fora + ' tem que dar 400 (deu ' + r2.status + ')');
  }
  assert.strictEqual(saidas.length, antes, 'nenhum token saiu pra host de fora');
  const raiz = await chamar('/good-mm-diag/raw?url=' + encodeURIComponent('https://madeiramadeira.com.br/x'), { 'x-admin-key': 'admin-certa' });
  assert.strictEqual(raiz.status, 200, 'o domínio da Madeira sem subdomínio também vale');

  console.log('OK — /good-mm-diag fechado sem chave; chave própria ou ADMIN_KEY passam; token só vai pra https da Madeira');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
