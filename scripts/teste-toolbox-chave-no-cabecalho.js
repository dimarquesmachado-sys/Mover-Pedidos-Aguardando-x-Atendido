'use strict';
/* 29/12/2026 (revisão geral da Toolbox) — A CHAVE DE ADMIN CHEGA PELO CABEÇALHO, TAMBÉM DE DENTRO DA ABA DO BLING.
   A regra da casa é "a chave de admin vem pelo header", e a Toolbox ainda a mandava no endereço (`?k=`) em 14 lugares — o
   endereço aparece na aba Rede do navegador (e no print dela) e em registro de servidor. Os blocos de NF-e (Magalu Full e
   ML Full) rodam DENTRO da página do Bling: ali o navegador pergunta antes (a pré-consulta, OPTIONS, sem a chave) se pode
   mandar o cabeçalho, e o servidor respondia que não — no ML Full a pergunta nem passava do porteiro.
   Prova, no SERVIDOR DE VERDADE (o index.js de produção, de pé):
   1) a pré-consulta de cada rota que a Toolbox chama de dentro do Bling passa SEM chave e responde que o X-Admin-Key pode
      vir — só pra página do Bling; pra outra origem não há permissão;
   2) o pedido de verdade com a chave SÓ no cabeçalho passa; sem chave, ou com a errada, "não encontrada"; o `?k=` da
      Toolbox antiga continua valendo;
   3) a folga é só da pergunta e só dessas rotas: OPTIONS nas outras rotas do ML Full segue trancado, e um GET sem chave
      nas rotas da Toolbox também;
   4) as rotas que o fundo e as telas da extensão chamam (sessão da Shopee, cookie do Bling, Consultar situação) aceitam a
      chave só no cabeçalho. */
const assert = require('assert');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { portaDeTeste } = require('./_porta-de-teste');
const { rotaDaToolbox } = require('../ml-full');

/* a regra, sozinha */
for (const p of ['/ml-full/ext/estado', '/ml-full/ext/vincular', '/ml-full/ext/registrar', '/ml-full/zip']) assert.ok(rotaDaToolbox(p), p + ' é rota da Toolbox');
for (const p of ['/ml-full/sonda', '/ml-full/ext', '/ml-full/zipx', '/ml-full/zip/outra', '/x/ml-full/ext/estado', '/ml-full/', '', null, undefined]) assert.ok(!rotaDaToolbox(p), JSON.stringify(p) + ' NÃO é rota da Toolbox');

let PORTA = 0;
function pedir(metodo, caminho, headers, corpo) {
  return new Promise((ok) => {
    const dados = corpo == null ? null : Buffer.from(JSON.stringify(corpo));
    const h = Object.assign({}, headers || {}, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {});
    const rq = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: h }, (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => ok({ st: r.statusCode, h: r.headers, b })); });
    rq.on('error', () => ok({ st: 0, h: {}, b: '' })); rq.setTimeout(20000, () => { rq.destroy(); ok({ st: 0, h: {}, b: 'timeout' }); });
    if (dados) rq.write(dados);
    rq.end();
  });
}
const BLING = 'https://www.bling.com.br';
const pergunta = (origem, metodo) => ({ Origin: origem, 'Access-Control-Request-Method': metodo || 'GET', 'Access-Control-Request-Headers': 'content-type,x-admin-key' });
const deixaOCabecalho = (r) => /(^|,\s*)x-admin-key(\s*,|$)/i.test(String(r.h['access-control-allow-headers'] || ''));
const naoAchou = (r) => r.st === 404 && /"error":"not found"/.test(r.b);

(async () => {
  PORTA = await portaDeTeste();
  const tmp = require('os').tmpdir() + '/tb-cabecalho-' + process.pid;
  const srv = spawn(process.execPath, ['index.js'], { cwd: path.join(__dirname, '..'), stdio: 'ignore',
    env: Object.assign({}, process.env, { PORT: String(PORTA), ADMIN_KEY: 'adm-teste', TOOLBOX_KEY: 'tbx-teste', ML_FULL_DIR: tmp + '/mlf', ML_FULL_CONF_ARQ: tmp + '/mlf.json', GIRABKP_CACHE_DIR: tmp + '/g', AMBBKP_CACHE_DIR: tmp + '/a', GOODBKP_CACHE_DIR: tmp + '/o' }) });
  try {
    let pronto = false;
    for (let i = 0; i < 60 && !pronto; i++) { await new Promise((ok) => setTimeout(ok, 500)); const r = await pedir('GET', '/comum/nav.js'); pronto = r.st === 200; }
    assert.ok(pronto, 'o servidor não subiu');

    /* 1) a pré-consulta, sem chave, de cada rota que a Toolbox chama de dentro do Bling */
    const ROTAS = [['GET', '/ml-full/ext/estado?empresa=amb&idEmpresa=1'], ['POST', '/ml-full/ext/vincular'], ['POST', '/ml-full/ext/registrar'], ['GET', '/ml-full/zip?empresa=amb&tipo=saida&max=100'],
      ['GET', '/magalu/nf-full/ext/estado?idEmpresa=1'], ['POST', '/magalu/nf-full/ext/registrar'], ['GET', '/magalu/nf-full/arquivo?nome=x.zip']];
    for (const [metodo, rota] of ROTAS) {
      for (const origem of [BLING, 'https://bling.com.br']) {
        const r = await pedir('OPTIONS', rota, pergunta(origem, metodo));
        assert.strictEqual(r.st, 204, rota + ': a pré-consulta (sem chave) tinha que passar — ' + r.st + ' ' + r.b.slice(0, 80));
        assert.strictEqual(r.h['access-control-allow-origin'], origem, rota + ': a resposta tem que liberar a página do Bling (' + origem + ')');
        assert.ok(deixaOCabecalho(r), rota + ': a resposta tem que dizer que o X-Admin-Key pode vir (veio: ' + r.h['access-control-allow-headers'] + ')');
        assert.ok(/content-type/i.test(r.h['access-control-allow-headers']), rota + ': o Content-Type continua liberado (o registrar manda JSON)');
      }
      const fora = await pedir('OPTIONS', rota, pergunta('https://bling.com.br.exemplo.com', metodo));
      assert.ok(!fora.h['access-control-allow-origin'], rota + ': outra origem NÃO ganha permissão (o navegador barra)');
    }

    /* 2) o pedido de verdade: a chave só no cabeçalho */
    let r = await pedir('GET', '/ml-full/ext/estado?empresa=amb&idEmpresa=1', { Origin: BLING, 'X-Admin-Key': 'adm-teste' });
    assert.ok(!naoAchou(r) && r.st !== 0, 'ML Full: com a chave no cabeçalho o estado tinha que passar pelo porteiro — ' + r.st + ' ' + r.b.slice(0, 120));
    assert.strictEqual(r.h['access-control-allow-origin'], BLING, 'ML Full: a resposta de verdade também libera a página do Bling (senão a Toolbox não lê)');
    assert.ok(!/adm-teste/.test(r.b), 'a resposta não devolve a chave');
    r = await pedir('GET', '/ml-full/ext/estado?empresa=amb&idEmpresa=1', { Origin: BLING });
    assert.ok(naoAchou(r), 'ML Full: sem chave, "não encontrada" (a folga é só da pré-consulta)');
    r = await pedir('GET', '/ml-full/ext/estado?empresa=amb&idEmpresa=1', { Origin: BLING, 'X-Admin-Key': 'errada' });
    assert.ok(naoAchou(r), 'ML Full: chave errada no cabeçalho, "não encontrada"');
    r = await pedir('GET', '/ml-full/ext/estado?empresa=amb&idEmpresa=1&k=adm-teste', { Origin: BLING });
    assert.ok(!naoAchou(r), 'ML Full: a Toolbox antiga (chave no endereço) continua funcionando');
    r = await pedir('POST', '/ml-full/ext/registrar', { Origin: BLING, 'X-Admin-Key': 'adm-teste' }, { empresa: 'amb', idEmpresa: '1', importadas: [] });
    assert.ok(!naoAchou(r), 'ML Full: o registrar (POST) com a chave no cabeçalho passa pelo porteiro — ' + r.st);
    r = await pedir('POST', '/ml-full/ext/registrar', { Origin: BLING }, { empresa: 'amb', idEmpresa: '1', importadas: [] });
    assert.ok(naoAchou(r), 'ML Full: o registrar sem chave não passa');

    r = await pedir('GET', '/magalu/nf-full/ext/estado?idEmpresa=1', { Origin: BLING, 'X-Admin-Key': 'adm-teste' });
    assert.ok(!naoAchou(r) && /idEmpresa/.test(r.b), 'Magalu Full: com a chave no cabeçalho quem responde é a ROTA (a conta 1 não existe) — ' + r.st + ' ' + r.b.slice(0, 120));
    assert.strictEqual(r.h['access-control-allow-origin'], BLING, 'Magalu Full: a resposta libera a página do Bling');
    r = await pedir('GET', '/magalu/nf-full/ext/estado?idEmpresa=1', { Origin: BLING });
    assert.ok(naoAchou(r), 'Magalu Full: sem chave, "não encontrada"');
    r = await pedir('GET', '/magalu/nf-full/ext/estado?idEmpresa=1', { Origin: BLING, 'X-Admin-Key': 'errada' });
    assert.ok(naoAchou(r), 'Magalu Full: chave errada, "não encontrada"');
    r = await pedir('GET', '/magalu/nf-full/ext/estado?idEmpresa=1&k=adm-teste', { Origin: BLING });
    assert.ok(!naoAchou(r), 'Magalu Full: a Toolbox antiga (chave no endereço) continua funcionando');

    /* 3) a folga é só da pergunta, e só das rotas da Toolbox */
    for (const rota of ['/ml-full/status', '/ml-full/sonda', '/ml-full/varrer', '/ml-full/sonda-lote', '/ml-full/ext', '/ml-full/zipx']) {   /* as quatro primeiras EXISTEM: destrancadas, responderiam */
      r = await pedir('OPTIONS', rota, pergunta(BLING));
      assert.ok(naoAchou(r), rota + ': OPTIONS sem chave fora das rotas da Toolbox continua trancado — ' + r.st);
    }
    for (const metodo of ['GET', 'POST', 'PUT', 'DELETE', 'HEAD']) {
      r = await pedir(metodo, '/ml-full/zip?empresa=amb&tipo=saida', { Origin: BLING });
      assert.strictEqual(r.st, 404, '/ml-full/zip com ' + metodo + ' e sem chave não passa');
    }

    /* 4) o que o fundo e as telas da extensão chamam: a chave só no cabeçalho */
    for (const dir of ['amb-checkout-offline', 'good-checkout-offline', 'girassol-backup-offline']) {
      r = await pedir('POST', '/' + dir + '/shopee-sessao-cookies', { 'X-Admin-Key': 'adm-teste' }, {});
      assert.ok(r.st === 400 && /cookie/.test(r.b), dir + ': a sessão da Shopee com a chave no cabeçalho chega na ROTA (que recusa o cookie vazio) — ' + r.st + ' ' + r.b.slice(0, 100));
      r = await pedir('POST', '/' + dir + '/shopee-sessao-cookies', {}, {});
      assert.ok((r.st === 401 || r.st === 404) && !/cookie/.test(r.b), dir + ': a sessão da Shopee sem chave não chega na rota — ' + r.st + ' ' + r.b.slice(0, 100));
      r = await pedir('POST', '/' + dir + '/shopee-sessao-cookies', { 'X-Admin-Key': 'errada' }, {});
      assert.ok((r.st === 401 || r.st === 404) && !/cookie/.test(r.b), dir + ': a sessão da Shopee com chave errada não chega na rota — ' + r.st);
    }
    r = await pedir('POST', '/magalu/nf-full/cookie?empresa=amb', { 'X-Admin-Key': 'adm-teste' }, { texto: '' });
    assert.ok(r.st === 400 && /cookie/.test(r.b), 'o cookie do Bling com a chave no cabeçalho chega na ROTA — ' + r.st + ' ' + r.b.slice(0, 100));
    r = await pedir('POST', '/magalu/nf-full/cookie?empresa=amb', {}, { texto: '' });
    assert.ok(naoAchou(r), 'o cookie do Bling sem chave não passa');
    r = await pedir('GET', '/magalu/nf-full/cookie-testar?empresa=nenhuma', { 'X-Admin-Key': 'adm-teste' });
    assert.ok(r.st === 400 && /empresa/.test(r.b), 'o teste do cookie com a chave no cabeçalho chega na ROTA — ' + r.st + ' ' + r.b.slice(0, 100));
    for (const pre of ['', '/amb', '/good']) {
      r = await pedir('GET', pre + '/robo/nfs-consultar-situacao', { 'X-Admin-Key': 'adm-teste' });
      assert.notStrictEqual(r.st, 404, pre + '/robo/nfs-consultar-situacao: a chave de admin no cabeçalho passa pelo porteiro');
      r = await pedir('GET', pre + '/robo/nfs-consultar-situacao', { 'X-Admin-Key': 'errada' });
      assert.strictEqual(r.st, 404, pre + '/robo/nfs-consultar-situacao: chave de admin errada não passa');
    }
    console.log('ok — a chave de admin chega pelo cabeçalho: de dentro do Bling (pré-consulta sem chave, só nas rotas da Toolbox e só pro Bling) e do fundo da extensão; o `?k=` antigo segue valendo');
  } finally { try { srv.kill('SIGKILL'); } catch (e) {} }
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
