'use strict';
/* 18/12/2026 — AS CHAVES QUE ESTE SERVIÇO GUARDA DOS OUTROS AINDA BATEM? (lib/conferir-chaves.js → /diagnostico/chaves)
   O dono, depois de trocar a ADMIN_KEY que vazou e as chaves entre os quatro serviços do Render: "bom eu acho q troquei
   tudo, não faço ideia" … "checar" … "se alguma env var tem q mudar".

   Sobe três serviços de mentira (Shopee, Devoluções, Expedição) com o MESMO contrato dos de verdade e exercita a peça de
   produção. Prova: cada variável cai no estado certo (ok / recusada / tem espaço / funciona mas troque / não configurada); resposta
   torta, demora e rede fora são "não consegui conferir" — nunca "recusada"; a pergunta não grava nada no destino; a chave
   não vai pra endereço torto nem atrás de redirecionamento; e a resposta nunca leva chave. */
const assert = require('assert');
const http = require('http');
const { criar: criarCru, origemValida } = require('../lib/conferir-chaves');
/* (as chaves da própria casa em ordem: a parte delas é o bloco da segurança, lá embaixo) */
const criarDeVerdade = (o) => criarCru(Object.assign({}, o, { env: Object.assign({ SESSION_SECRET_WMS: 'segredo-da-sessao-de-teste' }, o && o.env) }));

const SH2_INTERNA = 'internaDaOutraShopee-9', SH_INTERNA = 'internaDaShopee-0001', SH_ADMIN = 'adminDaShopee-0002', DEV_ADMIN = 'adminDoDevolucoes-03', EXP_ADMIN = 'adminDaExpedicao-0004';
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
  /* um SEGUNDO serviço da Shopee, em outro endereço, com outra INTERNAL_KEY (o checkout com endereço próprio) */
  const shopee2 = await servidor((req, res) => { const u = new URL(req.url, 'http://x'); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, bate_internal: u.searchParams.get('k') === SH2_INTERNA, bate_admin: false })); });
  const U = (s) => 'http://127.0.0.1:' + s.address().port;
  /* o "endereço de sempre" de produção é fixo no código; no teste ele aponta pro serviço de mentira (ou pro que o caso disser) */
  /* (19/12: a TOOLBOX_KEY por empresa vem da anotação da rota do código da coleta — aqui, a lista que o caso disser; vazia
     por padrão, pros casos das chaves entre serviços) */
  const criar = (o) => criarDeVerdade(Object.assign({ urlShopeePadrao: (o.env && o.env.SHOPEE_SYNC_URL) || U(shopee), toolbox: () => [] }, o));
  const todos = (r, v) => r.itens.filter((i) => i.variavel === v).map((i) => i.estado).sort().join();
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
    assert.ok(de(r, 'GOODBKP_SHOPEE_SYNC_KEY').estado === 'tem_espaco' && /sem espaço nas pontas/.test(de(r, 'GOODBKP_SHOPEE_SYNC_KEY').o_que_fazer), 'Codex #1394: valor com espaço nas pontas não é "ok" — parte do código manda como está e o destino recusa');
    assert.strictEqual(de(r, 'GBO_SHOPEE_SYNC_KEY').estado, 'funciona_mas_troque', 'igual à ADMIN_KEY de lá: funciona em quase tudo, mas o certo é a INTERNAL_KEY');
    assert.strictEqual(de(r, 'AMBBKP_SHOPEE_SYNC_KEY').estado, 'recusada');
    assert.ok(/INTERNAL_KEY do serviço 127\.0\.0\.1 .* cole em AMBBKP_SHOPEE_SYNC_KEY neste serviço \(mover-pedidos-aguardando-x-atendido\)/.test(de(r, 'AMBBKP_SHOPEE_SYNC_KEY').o_que_fazer), 'diz de onde copiar e onde colar, pelo nome: ' + de(r, 'AMBBKP_SHOPEE_SYNC_KEY').o_que_fazer);
    assert.strictEqual(de(r, 'NAOE_SHOPEE_SYNC_KEY_ANTIGA'), undefined, 'só entra variável que TERMINA em SHOPEE_SYNC_KEY');
    assert.strictEqual(de(r, 'DEVOLUCOES_KEY').estado, 'ok');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_GIRASSOL').estado, 'ok');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_NOVA').estado, 'recusada', 'empresa nova entra sozinha (EXPEDICAO_KEY_<EMPRESA>)');
    assert.strictEqual(de(r, 'EXPEDICAO_KEY_SEMURL').estado, 'nao_configurada');
    assert.strictEqual(r.itens.length, 8);
    assert.ok(r.ok === true && r.tudo_certo === false && r.resumo === 'TROCAR: AMBBKP_SHOPEE_SYNC_KEY, GBO_SHOPEE_SYNC_KEY, GOODBKP_SHOPEE_SYNC_KEY, EXPEDICAO_KEY_NOVA — veja "o_que_fazer" de cada uma. Não configurada (não conferida): EXPEDICAO_KEY_SEMURL.', 'o resumo diz o que trocar, pelo nome: ' + r.resumo);
    assert.ok(Array.isArray(r.daqui_nao_da_pra_ver) && r.daqui_nao_da_pra_ver.some((t) => /MOVER_PEDIDOS_KEY/.test(t)) && r.daqui_nao_da_pra_ver.some((t) => /SHOPEE_PROXY_KEY/.test(t)), 'o que mora no ambiente dos outros serviços fica dito, não conferido');
    semChave(r, env1);
    for (const i of r.itens) assert.deepStrictEqual(Object.keys(i).sort(), ['destino', 'estado', 'o_que_fazer', 'servico', 'variavel', 'variavel_la'], 'o item só tem nomes e texto: ' + Object.keys(i));
    /* a pergunta não grava nada no destino, e é a rota barata de cada um */
    assert.strictEqual(gravados, 0, 'a conferência não pode gravar evento no Devoluções');
    assert.ok(visto.shopee.length === 3 && visto.shopee.every((x) => x === 'GET /interno/ping'), 'Shopee: só o ping: ' + visto.shopee);
    assert.deepStrictEqual(visto.dev, ['POST /api/interno/evento-checkout']);
    assert.ok(visto.exp.length === 2 && visto.exp.every((x) => x === 'GET /info/expedido'), 'Expedição: sem ids e com a chave só no header (nada na URL): ' + visto.exp);

    /* ── 2) tudo certo ── */
    const env2 = { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, DEVOLUCOES_URL: U(dev), DEVOLUCOES_KEY: DEV_ADMIN, EXPEDICAO_URL_GIRASSOL: U(exp), EXPEDICAO_KEY_GIRASSOL: EXP_ADMIN };
    r = await criar({ env: env2 }).conferir();
    assert.ok(r.tudo_certo === true && r.itens.length === 3 && r.itens.every((i) => i.estado === 'ok') && /estão batendo/.test(r.resumo), JSON.stringify(r));
    /* a chave do Devoluções errada: 403 = recusada */
    r = await criar({ env: Object.assign({}, env2, { DEVOLUCOES_KEY: 'erradaDoDevolucoes-1' }) }).conferir();
    assert.ok(de(r, 'DEVOLUCOES_KEY').estado === 'recusada' && /ADMIN_KEY do serviço .* cole em DEVOLUCOES_KEY/.test(de(r, 'DEVOLUCOES_KEY').o_que_fazer) && r.tudo_certo === false);

    /* Codex #1394: espaço nas pontas do valor — há chamada que manda a variável como está (a Shopee no ciclo, o Devoluções no magalu-oauth) */
    const antesDev = visto.dev.length, antesExp = visto.exp.length;
    r = await criar({ env: Object.assign({}, env2, { DEVOLUCOES_KEY: DEV_ADMIN + ' ', EXPEDICAO_KEY_GIRASSOL: '\n' + EXP_ADMIN }) }).conferir();
    assert.ok(de(r, 'DEVOLUCOES_KEY').estado === 'tem_espaco' && de(r, 'EXPEDICAO_KEY_GIRASSOL').estado === 'tem_espaco' && r.tudo_certo === false && /TROCAR: DEVOLUCOES_KEY, EXPEDICAO_KEY_GIRASSOL/.test(r.resumo), JSON.stringify(r.itens));
    assert.ok(visto.dev.length === antesDev && visto.exp.length === antesExp, 'com espaço nas pontas nem pergunta ao destino');
    semChave(r, { A_KEY: DEV_ADMIN, B_KEY: EXP_ADMIN });

    /* ── 2b) 26/12: as chaves que guardam a porta deste serviço: diz qual é fraca, nunca o valor ── */
    { const seg = async (o) => { const x = await criar({ env: Object.assign({}, env2, { SESSION_SECRET_WMS: '' }, o) }).conferir(); return [x.seguranca.map((y) => y.variavel + ' ' + y.estado).join(), x.tudo_certo, /SEGURANÇA/.test(x.resumo), JSON.stringify(x)]; };
      const forte = 'aB3dE5fG7hJ9kL1mN3pQ5rS7', a = await seg({ ADMIN_KEY: forte, SESSION_SECRET_WMS: 'y' }); assert.deepStrictEqual(a.slice(0, 3), ['', true, false]); assert.strictEqual((await seg({ ADMIN_KEY: forte })).slice(0, 2).join(), 'SESSION_SECRET_WMS falta,false');
      const b = await seg({ ADMIN_KEY: 'girassol2026' }); assert.deepStrictEqual(b.slice(0, 3), ['ADMIN_KEY fraca,SESSION_SECRET_WMS falta', false, true]); assert.ok(!b[3].includes('girassol2026'));
      assert.strictEqual((await seg({ ADMIN_KEY: 'a'.repeat(40), SESSION_SECRET_WMS: 'y' }))[0], 'ADMIN_KEY fraca', 'comprida e repetida também é fraca'); }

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
    assert.strictEqual(todos(r, 'SHOPEE_SYNC_KEY'), 'nao_consegui_conferir');

    /* ── 4) a chave não segue redirecionamento, nem vai pra endereço torto ── */
    modo = 'redireciona';
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_consegui_conferir' && visto.outro.length === 0, 'a chave foi atrás do redirecionamento: ' + visto.outro);
    modo = 'normal';
    for (const torto of ['http://exemplo.com', 'ftp://x.onrender.com', 'https://usuario:senha@x.onrender.com', 'nada', '']) assert.strictEqual(origemValida(torto), null, 'endereço que não serve: ' + torto);
    assert.strictEqual(origemValida(' https://x.onrender.com/base/ '), 'https://x.onrender.com/base');
    const antesSh = visto.shopee.length;
    r = await criar({ urlShopeePadrao: U(shopee), env: { SHOPEE_SYNC_URL: 'http://exemplo.com', SHOPEE_SYNC_KEY: SH_INTERNA, DEVOLUCOES_URL: 'http://exemplo.com', DEVOLUCOES_KEY: DEV_ADMIN } }).conferir();
    assert.ok(de(r, 'SHOPEE_SYNC_URL').estado === 'nao_configurada' && /não é um https válido/.test(de(r, 'SHOPEE_SYNC_URL').o_que_fazer) && de(r, 'DEVOLUCOES_KEY').estado === 'nao_configurada', 'endereço sem https: fica dito, e a chave não vai pra lá: ' + JSON.stringify(r.itens));
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'ok' && visto.shopee.length === antesSh + 1, 'a chave não vai pro endereço torto; só pro de sempre, que é pra onde a venda do dia da AMB manda (ela não lê a SHOPEE_SYNC_URL)');
    assert.ok(r.tudo_certo === false && r.resumo === 'Não configurada (não conferida): SHOPEE_SYNC_URL, DEVOLUCOES_KEY.', 'Codex #679: não configurada não é "tudo batendo": ' + r.resumo);

    /* ── 5) nada configurado: diz, não inventa "ok" ── */
    r = await criar({ env: { PATH: '/x' } }).conferir();
    assert.ok(r.itens.length === 2 && de(r, 'SHOPEE_SYNC_KEY').estado === 'nao_configurada' && de(r, 'DEVOLUCOES_KEY').estado === 'nao_configurada' && r.tudo_certo === false && r.resumo === 'Não configurada (não conferida): SHOPEE_SYNC_KEY, DEVOLUCOES_KEY.', 'nada configurado não é "tudo batendo": ' + r.resumo);
    /* Codex #1394: endereço e chave são escolhidos SEPARADOS por quem usa — o checkout com endereço próprio (GBO_SHOPEE_SYNC_URL)
       que herda a chave de todos (SHOPEE_SYNC_KEY) manda ESSA chave pro endereço DELE: é um par que a produção usa. */
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, GBO_SHOPEE_SYNC_URL: U(shopee2) } }).conferir();
    assert.strictEqual(todos(r, 'SHOPEE_SYNC_KEY'), 'ok,recusada', 'a chave de todos bate no endereço de todos e NÃO bate no endereço próprio da empresa: ' + JSON.stringify(r.itens));
    assert.ok(r.tudo_certo === false && r.resumo === 'TROCAR: SHOPEE_SYNC_KEY — veja "o_que_fazer" de cada uma. Não configurada (não conferida): DEVOLUCOES_KEY.', r.resumo);
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: 'chaveVelhaQueVazou-99', GBO_SHOPEE_SYNC_URL: U(shopee2) } }).conferir();
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'recusada,recusada' && r.resumo === 'TROCAR: SHOPEE_SYNC_KEY — veja "o_que_fazer" de cada uma. Não configurada (não conferida): DEVOLUCOES_KEY.', 'recusada nos dois endereços: a variável aparece UMA vez no resumo: ' + r.resumo);
    /* Codex #1394 (2ª rodada): só o par que a produção usa. A empresa com endereço E chave próprios nunca manda a chave dela
       pro endereço de todos, nem a de todos pro dela — perguntar isso daria "recusada" pra chave que funciona */
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, GBO_SHOPEE_SYNC_URL: U(shopee2), GBO_SHOPEE_SYNC_KEY: SH2_INTERNA } }).conferir();
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'ok' && todos(r, 'GBO_SHOPEE_SYNC_KEY') === 'ok' && !/TROCAR/.test(r.resumo), 'cada par no endereço dele: ' + JSON.stringify(r.itens));
    /* Codex #1394 (3ª rodada): as regras são as do PRODUTOR (lib/checkout/config-empresa.js). A venda do dia da AMB lê o
       endereço só com o prefixo dela e cai direto no de sempre — não na SHOPEE_SYNC_URL; os cancelados dela caem */
    r = await criar({ urlShopeePadrao: U(shopee), env: { SHOPEE_SYNC_URL: U(shopee2), AMBBKP_SHOPEE_SYNC_KEY: SH2_INTERNA } }).conferir();
    assert.strictEqual(todos(r, 'AMBBKP_SHOPEE_SYNC_KEY'), 'ok,recusada', 'a chave da AMB bate no endereço de todos (cancelados) e não no de sempre (venda do dia): ' + JSON.stringify(r.itens));
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'nao_configurada' && /SHOPEE_SYNC_KEY/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer) && r.tudo_certo === false && /Não configurada \(não conferida\): SHOPEE_SYNC_KEY/.test(r.resumo),
      'Codex #1394 (4ª): só a chave do prefixo — o ciclo do checkout e a venda do dia da Girassol leem SÓ a SHOPEE_SYNC_KEY e ficam desligados: fica dito');
    assert.strictEqual(r.itens.filter((i) => i.variavel === 'SHOPEE_SYNC_KEY').length, 1, 'a mesma falta uma vez só');
    /* a GOOD não tem essa exceção: com a SHOPEE_SYNC_URL preenchida, a chave dela nunca vai pro endereço de sempre */
    r = await criar({ urlShopeePadrao: U(shopee), env: { SHOPEE_SYNC_URL: U(shopee2), GOODBKP_SHOPEE_SYNC_KEY: SH2_INTERNA } }).conferir();
    assert.strictEqual(todos(r, 'GOODBKP_SHOPEE_SYNC_KEY'), 'ok');
    /* a variável do prefixo preenchida SÓ com espaço é a que a produção escolhe (primeira preenchida): não cai na de todos */
    r = await criar({ env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, GBO_SHOPEE_SYNC_KEY: '   ', DEVOLUCOES_URL: U(dev), DEVOLUCOES_KEY: ' ', EXPEDICAO_URL_GIRASSOL: U(exp), EXPEDICAO_KEY_GIRASSOL: '  ' } }).conferir();
    assert.ok(todos(r, 'GBO_SHOPEE_SYNC_KEY') === 'tem_espaco' && todos(r, 'SHOPEE_SYNC_KEY') === 'ok' && de(r, 'DEVOLUCOES_KEY').estado === 'tem_espaco' && de(r, 'EXPEDICAO_KEY_GIRASSOL').estado === 'tem_espaco' && r.tudo_certo === false, 'só espaço não é "sem a variável": ' + JSON.stringify(r.itens));
    /* Codex #1394 (5ª): endereço da Expedição preenchido e chave não — fica dito (a consulta está desligada), uma vez por empresa */
    r = await criar({ env: Object.assign({}, env2, { EXPEDICAO_KEY_GIRASSOL: '', EXPEDICAO_URL_NOVA: U(exp) }) }).conferir();
    assert.ok(de(r, 'EXPEDICAO_KEY_GIRASSOL').estado === 'nao_configurada' && de(r, 'EXPEDICAO_KEY_NOVA').estado === 'nao_configurada' && /falta EXPEDICAO_KEY_NOVA/.test(de(r, 'EXPEDICAO_KEY_NOVA').o_que_fazer) && r.tudo_certo === false && r.itens.length === 4, JSON.stringify(r.itens));
    /* empresa nova: as regras vêm de fora (do contrato); aqui, uma de mentira */
    r = await criar({ regrasShopee: [{ chave: ['NOVABKP_SHOPEE_SYNC_KEY', 'SHOPEE_SYNC_KEY'], url: ['NOVABKP_SHOPEE_SYNC_URL', 'SHOPEE_SYNC_URL'] }], env: { SHOPEE_SYNC_URL: U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA, NOVABKP_SHOPEE_SYNC_URL: U(shopee2), NOVABKP_SHOPEE_SYNC_KEY: SH2_INTERNA } }).conferir();
    assert.ok(todos(r, 'NOVABKP_SHOPEE_SYNC_KEY') === 'ok' && todos(r, 'SHOPEE_SYNC_KEY') === '', JSON.stringify(r.itens));
    r = await criar({ regrasShopee: [{ chave: ['NOVABKP_SHOPEE_SYNC_KEY', 'SHOPEE_SYNC_KEY'], url: ['SHOPEE_SYNC_URL'] }], env: { SHOPEE_SYNC_URL: U(shopee) } }).conferir();
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'nao_configurada' && /Crie SHOPEE_SYNC_KEY com o valor da INTERNAL_KEY/.test(de(r, 'SHOPEE_SYNC_KEY').o_que_fazer), JSON.stringify(r.itens));
    /* sem endereço em variável nenhuma: o endereço de sempre */
    const antes5 = visto.shopee.length;
    r = await criar({ urlShopeePadrao: U(shopee), env: { SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.ok(todos(r, 'SHOPEE_SYNC_KEY') === 'ok' && visto.shopee.length === antes5 + 1);
    r = await criar({ urlShopeePadrao: U(shopee), env: { SHOPEE_SYNC_URL: U(shopee) + '/', AMBBKP_SHOPEE_SYNC_URL: ' ' + U(shopee), SHOPEE_SYNC_KEY: SH_INTERNA } }).conferir();
    assert.strictEqual(todos(r, 'SHOPEE_SYNC_KEY'), 'ok', 'o mesmo par (a mesma chave no mesmo endereço, escrito de dois jeitos) só se pergunta uma vez');

    /* ── 19/12 — A TOOLBOX_KEY, POR EMPRESA: o que a Toolbox de cada navegador mandou por último (a anotação da rota do código da
       coleta — lib/checkout/ml-codigo-coleta). O dono criou uma TOOLBOX_KEY nova no Render e os navegadores seguiram com a
       antiga: "se esse é o problema, ali na hora tinha q falar não se a chave funciona, se tá com erro não?" ── */
    const TBX = 'toolboxDoMover-0005';
    const T = (nome, situacao, o) => Object.assign({ empresa: nome.toLowerCase(), nome, situacao, aceita: null, recusada: null, entrega: null }, o || {});
    const lista = [
      T('Alfa', 'sem_tentativa'),
      T('Beta', 'recusada', { recusada: { em: '2026-12-19T03:23:00.000Z', vezes: 1 } }),
      T('Delta', 'recusada', { recusada: { em: '2026-12-19T03:23:00.000Z', vezes: 5 }, aceita: { em: '2026-12-18T02:48:44.391Z' }, entrega: { em: '2026-12-18T02:48:44.391Z', via: 'enviado' } }),
      T('Gama', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:05:00.000Z', via: 'enviado' } }),
      T('Kapa', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, recusada: { em: '2026-12-18T10:00:00.000Z', vezes: 9 } }),   /* só a conferência da Central, depois de consertar */
      T('Lambda', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:05:00.000Z', via: 'falha_envio', erro: 'o servidor de e-mail não aceitou: Invalid login: 535' } }),
      T('Mi', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:04:00.000Z', via: 'sem_destino', erro: 'sem e-mail do estoque: crie a env MIBKP_EMAIL_CODIGO_COLETA' } }),
      T('Ni', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:05:00.000Z', via: 'email_nao_configurado' } }),
      T('Pi', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:05:00.000Z', via: 'codigo_de_outro_dia', erro: 'este é o código de 18/12/2026' } }),   /* a regra funcionando: não é falha */
      T('Ro', 'aceita', { aceita: { em: '2026-12-19T13:05:00.000Z' }, entrega: { em: '2026-12-19T13:05:00.000Z', via: 'limite_dia', erro: 'já foram 3 códigos' } }),
      /* Codex #1412: a TOOLBOX_KEY DESTE serviço foi trocada depois da última anotação — o que se sabia era da chave de antes */
      T('Sigma', 'chave_trocada', { aceita: { em: '2026-12-18T02:48:44.391Z' }, entrega: { em: '2026-12-18T02:48:44.391Z', via: 'enviado' } }),
      T('Tau', 'chave_trocada', { recusada: { em: '2026-12-17T15:00:00.000Z', vezes: 3 } }),
    ];
    const tb = (r2, nome) => de(r2, 'TOOLBOX_KEY na Toolbox da ' + nome);
    r = await criar({ env: Object.assign({}, env2, { TOOLBOX_KEY: TBX }), toolbox: () => lista }).conferir();
    assert.strictEqual(r.itens.length, 3 + lista.length, 'um item por empresa, depois dos das chaves entre serviços');
    for (const i of r.itens) assert.deepStrictEqual(Object.keys(i).sort(), ['destino', 'estado', 'o_que_fazer', 'servico', 'variavel', 'variavel_la'], 'o item só tem nomes e texto: ' + Object.keys(i));
    assert.deepStrictEqual(lista.map((x) => tb(r, x.nome).estado), ['sem_tentativa', 'recusada', 'recusada', 'ok', 'ok', 'entrega_falhou', 'entrega_falhou', 'entrega_falhou', 'ok', 'ok', 'sem_tentativa', 'sem_tentativa']);
    assert.ok(/^A TOOLBOX_KEY deste serviço foi TROCADA depois da última vez que a Toolbox desse navegador falou com ele \(aceita em 17\/12 às 23:48, com a chave de antes\): com a chave nova ela ainda não foi vista\./.test(tb(r, 'Sigma').o_que_fazer) && /cole no campo "TOOLBOX_KEY — código da coleta ML"/.test(tb(r, 'Sigma').o_que_fazer), 'a chave do serviço trocada NÃO sai como ok de herança: ' + tb(r, 'Sigma').o_que_fazer);
    assert.ok(/\(recusada em 17\/12 às 12:00, com a chave de antes\)/.test(tb(r, 'Tau').o_que_fazer), tb(r, 'Tau').o_que_fazer);
    assert.ok(tb(r, 'Beta').servico === 'Toolbox — navegador da Beta' && tb(r, 'Beta').destino === 'mover-pedidos-aguardando-x-atendido' && tb(r, 'Beta').variavel_la === 'TOOLBOX_KEY');
    /* o horário é o de Brasília (o dono lê de outro fuso): 03:23Z = 00:23 do dia 19 */
    assert.ok(/\(1 vez seguida; a última em 19\/12 às 00:23\)\. O código da coleta do Mercado Livre não chega ao estoque\. Copie o valor de TOOLBOX_KEY \(Render → mover-pedidos-aguardando-x-atendido → Environment\), cole no campo "TOOLBOX_KEY — código da coleta ML" da Central da Toolbox desse navegador, salve e recarregue a página de Vendas do Mercado Livre\.$/.test(tb(r, 'Beta').o_que_fazer), tb(r, 'Beta').o_que_fazer);
    assert.ok(/\(5 vezes seguidas; a última em 19\/12 às 00:23\) — a última aceita foi em 17\/12 às 23:48\./.test(tb(r, 'Delta').o_que_fazer), tb(r, 'Delta').o_que_fazer);
    assert.strictEqual(tb(r, 'Gama').o_que_fazer, 'Nada: a Toolbox desse navegador mandou a chave certa em 19/12 às 10:05.');
    assert.strictEqual(tb(r, 'Kapa').estado, 'ok', 'recusas ANTIGAS não pesam depois que a chave foi aceita');
    assert.ok(/^A chave está certa \(aceita em 19\/12 às 10:05\), mas a última tentativa de mandar o código da coleta pro estoque \(19\/12 às 10:05\) não saiu: o servidor de e-mail não aceitou: Invalid login: 535\./.test(tb(r, 'Lambda').o_que_fazer), tb(r, 'Lambda').o_que_fazer);
    assert.ok(/não saiu: sem e-mail do estoque: crie a env MIBKP_EMAIL_CODIGO_COLETA\./.test(tb(r, 'Mi').o_que_fazer) && /não saiu: email_nao_configurado\./.test(tb(r, 'Ni').o_que_fazer), 'sem o texto do erro, vai o motivo');
    assert.ok(/Ainda não vi a Toolbox desse navegador mandar a chave/.test(tb(r, 'Alfa').o_que_fazer));
    assert.strictEqual(r.resumo, 'TROCAR: TOOLBOX_KEY na Toolbox da Beta, TOOLBOX_KEY na Toolbox da Delta — veja "o_que_fazer" de cada uma. Sem tentativa ainda (não conferida): TOOLBOX_KEY na Toolbox da Alfa, TOOLBOX_KEY na Toolbox da Sigma, TOOLBOX_KEY na Toolbox da Tau. Chave certa, mas o código da coleta NÃO saiu: TOOLBOX_KEY na Toolbox da Lambda, TOOLBOX_KEY na Toolbox da Mi, TOOLBOX_KEY na Toolbox da Ni — veja "o_que_fazer".');
    assert.strictEqual(r.tudo_certo, false);
    semChave(r, { TOOLBOX_KEY: TBX });
    /* cada estado, sozinho, impede o "tudo certo"; só com todas aceitas (e a entrega saindo) fica tudo certo */
    for (const [nome, certo] of [['Alfa', false], ['Beta', false], ['Lambda', false], ['Sigma', false], ['Tau', false], ['Gama', true], ['Kapa', true], ['Pi', true]]) {
      r = await criar({ env: Object.assign({}, env2, { TOOLBOX_KEY: TBX }), toolbox: () => lista.filter((x) => x.nome === nome) }).conferir();
      assert.strictEqual(r.tudo_certo, certo, nome + ': ' + r.resumo);
      if (certo) assert.ok(/estão batendo/.test(r.resumo), r.resumo);
    }
    /* sem a TOOLBOX_KEY neste serviço: UM item, "não configurada" (não um por empresa) */
    r = await criar({ env: env2, toolbox: () => lista }).conferir();
    assert.ok(r.itens.length === 4 && de(r, 'TOOLBOX_KEY').estado === 'nao_configurada' && /Falta TOOLBOX_KEY neste serviço/.test(de(r, 'TOOLBOX_KEY').o_que_fazer) && r.tudo_certo === false && /Não configurada \(não conferida\): TOOLBOX_KEY\./.test(r.resumo), JSON.stringify(r.itens.slice(3)));
    /* a TOOLBOX_KEY com espaço nas pontas: a chave chega do navegador sem espaço e a rota compara como está — nunca bate */
    for (const ruim of [TBX + ' ', ' ' + TBX, TBX + '\n']) {
      r = await criar({ env: Object.assign({}, env2, { TOOLBOX_KEY: ruim }), toolbox: () => lista }).conferir();
      assert.ok(r.itens.length === 4 && de(r, 'TOOLBOX_KEY').estado === 'tem_espaco' && /nunca bate/.test(de(r, 'TOOLBOX_KEY').o_que_fazer) && /^TROCAR: TOOLBOX_KEY — /.test(r.resumo) && r.tudo_certo === false, JSON.stringify(r.itens.slice(3)));
      semChave(r, { TOOLBOX_KEY: TBX });
    }
    /* nenhuma empresa na lista (serviço sem checkout): nada da Toolbox, nem com a variável faltando */
    r = await criar({ env: env2, toolbox: () => [] }).conferir();
    assert.ok(r.itens.length === 3 && r.tudo_certo === true);
    /* quem não liga a lista (a peça sozinha) não ganha item da Toolbox inventado — quem liga é o index.js, com os checkouts de pé */
    r = await criarDeVerdade({ env: Object.assign({}, env2, { TOOLBOX_KEY: TBX }), urlShopeePadrao: U(shopee) }).conferir();
    assert.ok(r.itens.length === 3 && !r.itens.some((i) => /Toolbox/.test(i.variavel)));

    console.log('ok — /diagnostico/chaves: cada chave que este serviço guarda dos outros é perguntada ao destino e cai em ok / recusada / funciona-mas-troque / não configurada, pelo nome; deploy, demora e rede fora são "não consegui conferir"; nada é gravado no destino; a chave não segue redirecionamento nem sai na resposta');
  } finally { for (const s of [shopee, shopee2, dev, exp, outro]) { if (s.closeAllConnections) s.closeAllConnections(); s.close(); } }
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
