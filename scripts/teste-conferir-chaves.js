'use strict';
/* 18/12/2026 — AS CHAVES QUE ESTE SERVIÇO GUARDA DOS OUTROS AINDA BATEM? (lib/conferir-chaves.js → /diagnostico/chaves)
   O dono, depois de trocar a ADMIN_KEY que vazou e as chaves entre os quatro serviços do Render: "bom eu acho q troquei
   tudo, não faço ideia" … "checar" … "se alguma env var tem q mudar".

   Sobe três serviços de mentira (Shopee, Devoluções, Expedição) com o MESMO contrato dos de verdade e exercita a peça de
   produção. Prova: cada variável cai no estado certo (ok / recusada / funciona mas troque / não configurada); resposta
   torta, demora e rede fora são "não consegui conferir" — nunca "recusada"; a pergunta não grava nada no destino; a chave
   não vai pra endereço torto nem atrás de redirecionamento; e a resposta nunca leva chave. */
const assert = require('assert');
const http = require('http');
const { criar, origemValida } = require('../lib/conferir-chaves');

const SH_INTERNA = 'internaDaShopee-0001', SH_ADMIN = 'adminDaShopee-0002', DEV_ADMIN = 'adminDoDevolucoes-03', EXP_ADMIN = 'adminDaExpedicao-0004';
const visto = { shopee: [], dev: [], exp: [], outro: [] };
let modo = 'normal';

function servidor(tratador) { return new Promise((ok) => { const s = http.createServer(tratador); s.listen(0, '127.0.0.1', () => ok(s)); }); }
const corpoDe = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => ok(b)); });

(async () => {
  /* o serviço da Shopee: GET /interno/ping?k= (o contrato de lá) */
  const shopee = await servidor((req, res) => {
    const u = new URL(req.url, 'http://x'); visto.shopee.push(req.method + ' ' + u.pathname);
    if (modo === 'deploy') { res.writeHead(502, { 'Content-Type': 'text/html' }); return res.end('<html>Bad Gateway</html>'); }
    if (modo === 'lento') return;   /* nunca responde */
    if (modo === 'redireciona') { res.writeHead(302, { Location: 'http://127.0.0.1:' + outro.address().port + '/pega' + u.search }); return res.end(); }
    if (u.pathname !== '/interno/ping') { res.writeHead(404); return res.end('nao'); }
    const k = u.searchParams.get('k') || '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, bate_internal: k === SH_INTERNA, bate_admin: k === SH_ADMIN }));
  });
  /* o Devoluções: POST /api/interno/evento-checkout — a chave ANTES de tudo (403), depois o evento (400), depois o banco */
  let gravados = 0;
  const dev = await servidor(async (req, res) => {
    visto.dev.push(req.method + ' ' + req.url);
    const b = JSON.parse((await corpoDe(req)) || '{}');
    if (modo === 'deploy') { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end('{"ok":false}'); }
    if (req.method !== 'POST' || req.url !== '/api/interno/evento-checkout') { res.writeHead(404); return res.end(); }
    if (b.k !== DEV_ADMIN) { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end('{"ok":false}'); }
    if (!b.codigo || !b.tipo) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"ok":false,"erro":"codigo e tipo obrigatorios"}'); }
    gravados++; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}');
  });
  /* a Expedição: GET /info/expedido — a chave no header (404 sem ela), depois os ids (400) */
  const exp = await servidor((req, res) => {
    const u = new URL(req.url, 'http://x'); visto.exp.push(req.method + ' ' + req.url);
    if (u.pathname !== '/info/expedido' || req.headers['x-admin-key'] !== EXP_ADMIN) { res.writeHead(404); return res.end('Not found'); }
    if (!u.searchParams.get('ids')) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"ok":false,"erro":"use ?ids="}'); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true,"pedidos":{}}');
  });
  const outro = await servidor((req, res) => { visto.outro.push(req.url); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"bate_internal":true}'); });
  const U = (s) => 'http://127.0.0.1:' + s.address().port;
  const de = (r, v) => r.itens.find((i) => i.variavel === v);
  const semChave = (r, env) => { const t = JSON.stringify(r); for (const n of Object.keys(env)) if (/KEY/.test(n)) assert.ok(!t.includes(env[n]), 'a resposta levou o valor de ' + n); };

  try {
    /* ── 1) cada variável no estado certo ── */
    const env1 = {
      SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, GBO_SHOPEE_SYNC_KEY: SH_ADMIN, AMBBKP_SHOPEE_SYNC_KEY: 'chaveVelhaQueVazou-99', GOODBKP_SHOPEE_SYNC_KEY: '  ' + SH_INTERNA + ' ',
      NAOE_SHOPEE_SYNC_KEY_ANTIGA: 'naoEntra-777777', SHOPEE_SYNC_LOJA: 'girassol',
      DEVOLUCOES_URL: U(dev) + '/', DEVOLUCOES_KEY: DEV_ADMIN,
      EXPEDICAO_URL_GIRASSOL: U(exp), EXPEDICAO_KEY_GIRASSOL: EXP_ADMIN, EXPEDICAO_URL_NOVA: U(exp), EXPEDICAO_KEY_NOVA: 'erradaDaNova-12345', EXPEDICAO_KEY_SEMURL: 'qualquer-123456',
    };
    let r = await criar({ env: env1 }).conferir();
    assert.strictEqual(de(r, 'SHOPEE_SYNC_KEY').estado, 'ok');
    assert.strictEqual(de(r, 'GOODBKP_SHOPEE_SYNC_KEY').estado, 'ok', 'espaço em volta do valor colado não vira "recusada"');
    assert.strictEqual(de(r, 'GBO_SHOPEE_SYNC_KEY').estado, 'funciona_mas_troque', 'igual à ADMIN_KEY de lá: funciona em quase tudo, mas o certo é a INTERNAL_KEY');
    assert.strictEqual(de(r, 'AMBBKP_SHOPEE_SYNC_KEY').estado, 'recusada');
    assert.ok(/INTERNAL_KEY do serviço 127\.0\.0\.1 .* cole em AMBBKP_SHOPEE_SYNC_KEY neste serviço \(mover-pedidos-aguardando-x-atendido\)/.test(de(r, 'AMBBKP_SHOPEE_SYNC_KEY').o_que_fazer), 'diz de onde copiar e onde colar, pelo nome: ' + de(r, 'AMBBKP_SHOPEE_SYNC_KEY').o_que_fazer);
    assert.strictEqual(de(r, 'NAOE_SHOPEE_SYNC_KEY_ANTIGA'), undefined, 'só entra variável que TERMINA em SHOPEE_SYNC_KEY');
    assert.strictEqual(de(r, 'DEVOLUCOES_KEY').estado, 'ok');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_GIRASSOL').estado, 'ok');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_NOVA').estado, 'recusada', 'empresa nova entra sozinha (EXPEDICAO_KEY_<EMPRESA>)');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_SEMURL').estado, 'nao_configurada');
    assert.strictEqual(r.itens.length, 8);
    assert.ok(r.ok === true && r.tudo_certo === false && r.resumo === 'TROCAR: AMBBKP_SHOPEE_SYNC_KEY, GBO_SHOPEE_SYNC_KEY, EXPEDICAO_KEY_NOVA — veja "o_que_fazer" de cada uma.', 'o resumo diz o que trocar, pelo nome: ' + r.resumo);
    assert.ok(Array.isArray(r.daqui_nao_da_pra_ver) && r.daqui_nao_da_pra_ver.some((t) => /MOVER_PEDIDOS_KEY/.test(t)) && r.daqui_nao_da_pra_ver.some((t) => /SHOPEE_PROXY_KEY/.test(t)), 'o que mora no ambiente dos outros serviços fica dito, não conferido');
    semChave(r, env1);
    for (const i of r.itens) assert.deepStrictEqual(Object.keys(i).sort(), ['destino', 'estado', 'o_que_fazer', 'servico', 'variavel', 'variavel_la'], 'o item só tem nomes e texto: ' + Object.keys(i));
    /* a pergunta não grava nada no destino, e é a rota barata de cada um */
    assert.strictEqual(gravados, 0, 'a conferência não pode gravar evento no Devoluções');
    assert.ok(visto.shopee.length === 4 && visto.shopee.every((x) => x === 'GET /interno/ping'), 'Shopee: só o ping: ' + visto.shopee);
    assert.deepStrictEqual(visto.dev, ['POST /api/interno/evento-checkout']);
    assert.ok(visto.exp.length === 2 && visto.exp.every((x) => x === 'GET /info/expedido'), 'Expedição: sem ids e com a chave só no header (nada na URL): ' + visto.exp);

    /* ── 2) tudo certo ── */
    const env2 = { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, DEVOLUCOES_URL: U(dev), DEVOLUCOES_KEY: DEV_ADMIN, EXPEDICAO_URL_GIRASSOL: U(exp), EXPEDICAO_KEY_GIRASSOL: EXP_ADMIN };
    r = await criar({ env: env2 }).conferir();
    assert.ok(r.tudo_certo === true && r.itens.length === 3 && r.itens.every((i) => i.estado === 'ok') && /estão batendo/.test(r.resumo), JSON.stringify(r));
    /* a chave do Devoluções errada: 403 = recusada */
    r = await criar({ env: Object.assign({}, env2, { DEVOLUCOES_KEY: 'erradaDoDevolucoes-1' }) }).conferir();
    assert.ok(de(r, 'DEVOLUCOES_KEY').estado === 'recusada' && /ADMIN_KEY do serviço .* cole em DEVOLUCOES_KEY/.test(de(r, 'DEVOLUCOES_KEY').o_que_fazer) && r.tudo_certo === false);

    /* ── 3) NÃO SEI não é "recusada": deploy (502/500), demora, rede fora ── */
    modo = 'deploy';
    r = await criar({ env: env2 }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_consegui_conferir' && /HTTP 502/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer) && /Não troque nada/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer), 'a página do Render durante o deploy não é chave recusada: ' + JSON.stringify(de(r, 'SHOPEE_SYNC_KEY')));
    assert.strictEqual(de(r, 'DEVOLUCOES_KEY').estado, 'nao_consegui_conferir', '500 do Devoluções não é chave recusada');
    assert.ok(r.tudo_certo === false && /não deu pra conferir agora/.test(r.resumo) && !/TROCAR/.test(r.resumo), 'sem resposta não é "tudo certo", nem manda trocar: ' + r.resumo);
    modo = 'lento';
    r = await Promise.race([criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA }, prazoMs: 300 }).conferir(), new Promise((ok) => setTimeout(() => ok(null), 4000))]);
    assert.ok(r, 'a conferência ficou esperando pra sempre o serviço que não responde (o prazo de 300 ms não valeu)');
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_consegui_conferir' && /demorou/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer), 'o serviço que não responde tem prazo: ' + JSON.stringify(de(r, 'SHOPEE_SYNC_KEY')));
    modo = 'normal';
    r = await criar({ env: { SHOPEE_SYNC_URL: 'http://127.0.0.1:1', SHOPEE_SYNC_KEY: SH_INTERNA, EXPEDICAO_URL_GIRASSOL: 'http://127.0.0.1:1', EXPEDICAO_KEY_GIRASSOL: EXP_ADMIN } }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_consegui_conferir' && de(r, 'EXPEDICAO_KEY_GIRASSOL').estado === 'nao_consegui_conferir' && /sem resposta \(rede\)/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer));
    semChave(r, { A_KEY: SH_INTERNA, B_KEY: EXP_ADMIN });
    /* resposta 200 que não é o contrato do ping (outro serviço naquele endereço): não sei */
    r = await criar({ env: { SHOPEE_SYNC_URL: U(exp), SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.strictEqual(de(r, 'SHOPEE_SYNC_KEY').estado, 'nao_consegui_conferir');

    /* ── 4) a chave não segue redirecionamento, nem vai pra endereço torto ── */
    modo = 'redireciona';
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_consegui_conferir' && visto.outro.length === 0, 'a chave foi atrás do redirecionamento: ' + visto.outro);
    modo = 'normal';
    for (const torto of ['http://exemplo.com', 'ftp://x.onrender.com', 'https://usuario:senha@x.onrender.com', 'nada', '']) assert.strictEqual(origemValida(torto), null, 'endereço que não serve: ' + torto);
    assert.strictEqual(origemValida(' https://x.onrender.com/base/ '), 'https://x.onrender.com/base');
    r = await criar({ env: { SHOPEE_SYNC_URL: 'http://exemplo.com', SHOPEE_SYNC_KEY: SH_INTERNA, DEVOLUCOES_URL: 'http://exemplo.com', DEVOLUCOES_KEY: DEV_ADMIN } }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_configurada' && de(r, 'DEVOLUCOES_KEY').estado === 'nao_configurada', 'endereço sem https: nem pergunta');

    /* ── 5) nada configurado: diz, não inventa "ok" ── */
    r = await criar({ env: { PATH: '/x' } }).conferir();
    assert.ok(r.itens.length === 2 && de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_configurada' && de(r, 'DEVOLUCOES_KEY').estado === 'nao_configurada' && r.tudo_certo === true, JSON.stringify(r.itens));
    /* o prefixo da empresa usa o endereço do MESMO prefixo quando existe */
    r = await criar({ env: { SHOPEE_SYNC_URL: 'http://127.0.0.1:1', AMBBKP_SHOPEE_SYNC_URL: U(shopee), AMBBKP_SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.strictEqual(de(r, 'AMBBKP_SHOPEE_SYNC_KEY').estado, 'ok');
    /* Codex #1394: URL com prefixo + chave herdada da global (GBO_…_URL sem GBO_…_KEY) é um par que a produção usa:
       a chave global é perguntada TAMBÉM no endereço do prefixo (aqui o endereço recusa a chave) */
    const recusa = await servidor((req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"bate_internal":false,"bate_admin":false}'); });
    try {
      r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, GBO_SHOPEE_SYNC_URL: U(recusa) } }).conferir();
      const gbo = r.itens.filter((i) => i.variavel === 'SHOPEE_SYNC_KEY');
      assert.ok(gbo.length === 2 && gbo.some((i) => i.estado === 'ok') && gbo.some((i) => i.estado === 'recusada' && i.endereco_de === 'GBO_SHOPEE_SYNC_URL') && r.tudo_certo === false, 'o par herdado não foi conferido: ' + JSON.stringify(r.itens));
    } finally { if (recusa.closeAllConnections) recusa.closeAllConnections(); recusa.close(); }
    /* Codex #1394: o aviso do checkout manda a DEVOLUCOES_KEY aparada, igual à que o diagnóstico pergunta */
    {
      const guardado = { u: process.env.DEVOLUCOES_URL, k: process.env.DEVOLUCOES_KEY };
      let corpo = null;
      const alvo = await servidor((req, res) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => { corpo = t; res.writeHead(200); res.end('{}'); }); });
      process.env.DEVOLUCOES_URL = U(alvo); process.env.DEVOLUCOES_KEY = '  ' + DEV_ADMIN + ' ';
      try {
        require('../lib/avisar-devolucoes')('good', 'etiqueta', 'X1');
        for (let i = 0; i < 50 && !corpo; i++) await new Promise((ok) => setTimeout(ok, 50));
        assert.ok(corpo && JSON.parse(corpo).k === DEV_ADMIN, 'a produção mandou a chave com espaço: ' + corpo);
      } finally {
        if (guardado.u === undefined) delete process.env.DEVOLUCOES_URL; else process.env.DEVOLUCOES_URL = guardado.u;
        if (guardado.k === undefined) delete process.env.DEVOLUCOES_KEY; else process.env.DEVOLUCOES_KEY = guardado.k;
        if (alvo.closeAllConnections) alvo.closeAllConnections(); alvo.close();
      }
    }

    console.log('ok — /diagnostico/chaves: cada chave que este serviço guarda dos outros é perguntada ao destino e cai em ok / recusada / funciona-mas-troque / não configurada, pelo nome; deploy, demora e rede fora são "não consegui conferir"; nada é gravado no destino; a chave não segue redirecionamento nem sai na resposta');
  } finally { for (const s of [shopee, dev, exp, outro]) { if (s.closeAllConnections) s.closeAllConnections(); s.close(); } }
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
