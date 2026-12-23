'use strict';
/* O BOTÃO ON/OFF DO CONECTOR CLAUDE (23/12/2026) — o dono: "questão de segurança, deixa no checkout offline, pra admin
   somente, uma opção de botão On/OFF Conector Claude".

   Código de PRODUÇÃO: lib/conector-leitura-chave.js, lib/checkout/rotas-conector-claude.js, lib/conector-leitura.js e o
   painel montado (lib/checkout/painel/painel-galpao.js). O que este teste segura:
     A. a chave: sem arquivo = ligada; ilegível = DESLIGADA (e dita); gravação que falha lança;
     B. o conector obedece a chave na hora (404 em tudo) e, religado, o crachá que existia volta a valer;
     C. as rotas: só admin (estoquista e sem login = 404, sem gravar nada); de outro site não grava; o que não gravou não muda;
     D. o painel: o botão nasce escondido e o script dele só o mostra pelo que o servidor respondeu. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-botao-'));
const SENHA = 'senha-do-conector-de-teste-1';
const CHAVE = require('../lib/conector-leitura-chave');
const L = require('../lib/conector-leitura');
const ROTAS = require('../lib/checkout/rotas-conector-claude');

const relogio = setTimeout(() => { console.error('✗ FALHOU: o teste do botão do conector não terminou em 60 s'); process.exit(1); }, 60000);
const novoRes = () => ({ status: null, cab: {}, texto: '', writeHead(s, c) { this.status = s; this.cab = c || {}; }, end(x) { if (x != null) this.texto += String(x); } });
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

(async () => {
  const _log = console.log, _warn = console.warn, _err = console.error; console.log = () => {}; console.warn = () => {}; console.error = () => {};
  const envAntes = { s: process.env.CONECTOR_LEITURA_SENHA, a: process.env.ADMIN_KEY, d: process.env.CONECTOR_LEITURA_DIR };
  try {
    /* ═══ A. A CHAVE ═══ */
    {
      const d = fs.mkdtempSync(path.join(TMP, 'a-'));
      assert.deepStrictEqual(CHAVE.ler(d), { ligado: true, mudou_em: null, mudou_por: null, ilegivel: false }, 'sem arquivo a chave nasce LIGADA (quem liga o conector é a senha)');
      const t = Date.parse('2026-12-23T13:00:00Z');
      assert.deepStrictEqual(CHAVE.gravar(d, false, 'diego', t), { ilegivel: false, ligado: false, mudou_em: '2026-12-23T13:00:00.000Z', mudou_por: 'diego' });
      assert.deepStrictEqual(CHAVE.ler(d), { ligado: false, mudou_em: '2026-12-23T13:00:00.000Z', mudou_por: 'diego', ilegivel: false });
      assert.strictEqual(CHAVE.gravar(d, true, 'diego', t).ligado, true); assert.strictEqual(CHAVE.ler(d).ligado, true);
      for (const ruim of ['', '{', '[]', '{"ligado":"sim"}', '{"ligado":1}', 'null']) {
        fs.writeFileSync(CHAVE.arquivo(d), ruim);
        assert.deepStrictEqual(CHAVE.ler(d), { ligado: false, mudou_em: null, mudou_por: null, ilegivel: true }, 'chave ilegível (' + JSON.stringify(ruim) + ') valeu como ligada');
      }
      /* o arquivo que existe e não abre (é uma pasta): desligada e ilegível */
      const d2 = fs.mkdtempSync(path.join(TMP, 'a2-')); fs.mkdirSync(CHAVE.arquivo(d2));
      assert.deepStrictEqual(CHAVE.ler(d2), { ligado: false, mudou_em: null, mudou_por: null, ilegivel: true });
      for (const ruim of ['true', 1, null, undefined]) assert.throws(() => CHAVE.gravar(d, ruim, 'x'), /ligado/);
      assert.throws(() => CHAVE.gravar(d2, false, 'x'));
      assert.throws(() => CHAVE.gravar(path.join(TMP, 'arquivo'), false, 'x', (fs.writeFileSync(path.join(TMP, 'arquivo'), 'x'), 0)));
      assert.strictEqual(CHAVE.gravar(d, false, 'n'.repeat(200), 0).mudou_por.length, 60);
    }

    /* ═══ B. O CONECTOR OBEDECE A CHAVE ═══ */
    {
      const d = fs.mkdtempSync(path.join(TMP, 'b-'));
      const c = L.criar({ env: { CONECTOR_LEITURA_SENHA: SENHA, CONECTOR_LEITURA_URL: 'https://m.x' }, dir: d, chaveLigada: () => CHAVE.ler(d).ligado,
        consultas: { catalogo: () => [], executar: async () => ({ ok: true }) } });
      const pedir = async (method, p, o) => { const res = novoRes(); const req = Object.assign({ method, headers: (o && o.headers) || {} }, o && o.body !== undefined ? { body: o.body } : {}); return { tratou: await c.tratar(req, res, new URL('http://x' + p)), res }; };
      /* liga pelo caminho de verdade e pega um crachá */
      const v = b64u(crypto.randomBytes(32)), des = b64u(crypto.createHash('sha256').update(v).digest());
      const ped = { response_type: 'code', client_id: 'c', redirect_uri: L.RETORNOS[0], code_challenge: des, code_challenge_method: 'S256' };
      const a = await pedir('POST', '/conector-leitura/autorizar', { body: new URLSearchParams(Object.assign({ senha: SENHA }, ped)).toString() });
      const cod = new URL(a.res.cab.Location).searchParams.get('code');
      const tk = JSON.parse((await pedir('POST', '/conector-leitura/token', { body: new URLSearchParams({ grant_type: 'authorization_code', code: cod, client_id: 'c', redirect_uri: L.RETORNOS[0], code_verifier: v }).toString() })).res.texto);
      const lista = () => pedir('POST', '/conector-leitura/mcp', { headers: { authorization: 'Bearer ' + tk.access_token }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
      assert.strictEqual((await lista()).res.status, 200);

      CHAVE.gravar(d, false, 'diego');
      assert.strictEqual(c.ligado(), false);
      for (const [m, p] of [['POST', '/conector-leitura/mcp'], ['GET', L.WK_RECURSO], ['GET', L.WK_SERVIDOR], ['GET', '/conector-leitura/autorizar?' + new URLSearchParams(ped)], ['POST', '/conector-leitura/token'], ['POST', '/conector-leitura/registrar']]) {
        const r = await pedir(m, p, { headers: { authorization: 'Bearer ' + tk.access_token }, body: '{}' });
        assert.strictEqual(r.tratou, false, 'com a chave DESLIGADA o conector respondeu em ' + p); assert.strictEqual(r.res.status, null);
      }
      assert.strictEqual(c._interno.acessoVale(tk.access_token), false, 'com a chave desligada o crachá ainda valia');
      /* religou: o crachá que existia volta a valer (desligar não é revogar) */
      CHAVE.gravar(d, true, 'diego');
      assert.strictEqual((await lista()).res.status, 200, 'religar a chave obrigaria o dono a ligar o conector de novo no Claude');
      /* a chave ilegível desliga */
      fs.writeFileSync(CHAVE.arquivo(d), '{');
      assert.strictEqual((await lista()).tratou, false);
      /* sem a peça da chave (teste, uso avulso): vale só a senha */
      assert.strictEqual(L.criar({ env: { CONECTOR_LEITURA_SENHA: SENHA }, dir: d, consultas: { catalogo: () => [], executar: async () => ({}) } }).ligado(), true);
      /* a chave que responde qualquer coisa que não `true` = desligada */
      for (const x of [undefined, null, 'true', 1]) assert.strictEqual(L.criar({ env: { CONECTOR_LEITURA_SENHA: SENHA }, dir: d, chaveLigada: () => x, consultas: {} }).ligado(), false, String(x));

      /* o conector DO SERVIÇO lê a chave de verdade (a pasta do conector) */
      const d3 = fs.mkdtempSync(path.join(TMP, 'b3-'));
      process.env.CONECTOR_LEITURA_DIR = d3; process.env.CONECTOR_LEITURA_SENHA = SENHA;
      const S = L.doServico();
      assert.strictEqual(S.ligado(), true);
      CHAVE.gravar(CHAVE.pasta(), false, 'diego');
      assert.strictEqual(CHAVE.pasta(), d3); assert.strictEqual(S.ligado(), false, 'o conector do serviço não obedeceu o botão');
      const r = novoRes();
      assert.strictEqual(await S.tratar({ method: 'POST', headers: {}, body: '{}' }, r, new URL('http://x/conector-leitura/mcp')), false);
      CHAVE.gravar(CHAVE.pasta(), true, 'diego'); assert.strictEqual(S.ligado(), true);
    }

    /* ═══ C. AS ROTAS — SÓ ADMIN ═══ */
    {
      const d = fs.mkdtempSync(path.join(TMP, 'c-'));
      process.env.ADMIN_KEY = 'chave-de-admin-do-teste-123456'; process.env.CONECTOR_LEITURA_SENHA = SENHA;
      const sessao = (ck) => (ck === 's=chefe' ? 'chefe' : ck === 's=estoquista' ? 'estoquista' : null);
      const rota = ROTAS.criar({ prefixo: '/good-checkout-offline', json: (res, st, o) => { res._json = [st, o]; }, readBody: async (req) => { if (req.body === 'quebrado') throw new Error('x'); return req.body; },
        validarSessao: sessao, lerChaveAdmin: (req) => (req.headers || {})['x-admin-key'] || null, souAdmin: (n) => n === 'chefe', dir: d, agora: () => Date.parse('2026-12-23T13:00:00Z') });
      const ir = async (method, headers, body, caminho) => { const res = {}; const tratou = await rota({ method, headers: headers || {}, body }, res, new URL('http://x' + (caminho || '/good-checkout-offline/conector-claude')), method); return { tratou, st: res._json && res._json[0], j: res._json && res._json[1] }; };
      const CHEFE = { cookie: 's=chefe', host: 'x' }, EST = { cookie: 's=estoquista', host: 'x' };

      assert.strictEqual((await ir('GET', CHEFE, undefined, '/good-checkout-offline/conector-claudes')).tratou, false);
      assert.strictEqual((await ir('GET', CHEFE, undefined, '/outra/conector-claude')).tratou, false);
      /* quem não é admin: 404 no GET e no POST, e NADA é gravado */
      for (const h of [EST, {}, { cookie: 's=ninguem' }, { 'x-admin-key': 'chave-errada' }]) {
        for (const m of ['GET', 'POST']) {
          const r = await ir(m, h, { ligado: false });
          assert.deepStrictEqual([r.st, r.j], [404, { error: 'not found' }], 'quem não é admin viu ou mexeu no botão: ' + JSON.stringify(h) + ' ' + m);
        }
      }
      assert.ok(!fs.existsSync(CHAVE.arquivo(d)), 'o estoquista (ou quem está sem login) gravou a chave');
      /* admin vazio na empresa (souAdmin nunca true): ninguém vira admin pelo login */
      const semAdmin = ROTAS.criar({ prefixo: '/p', json: (res, st, o) => { res._json = [st, o]; }, readBody: async () => ({}), validarSessao: sessao, lerChaveAdmin: () => null, souAdmin: () => false, dir: d });
      { const res = {}; await semAdmin({ method: 'GET', headers: CHEFE }, res, new URL('http://x/p/conector-claude'), 'GET'); assert.strictEqual(res._json[0], 404); }

      /* o admin lê */
      const g = await ir('GET', CHEFE);
      assert.deepStrictEqual([g.st, g.j], [200, { ok: true, configurado: true, ligado: true, no_ar: true, mudou_em: null, mudou_por: null, ilegivel: false }]);
      assert.ok(!JSON.stringify(g.j).includes(SENHA) && !JSON.stringify(g.j).includes(process.env.ADMIN_KEY));
      /* o que não é troca válida não grava */
      for (const corpo of [{}, { ligado: 'false' }, { ligado: 0 }, null, 'quebrado']) assert.strictEqual((await ir('POST', CHEFE, corpo)).st, 400, JSON.stringify(corpo));
      assert.strictEqual((await ir('PUT', CHEFE, { ligado: false })).st, 405);
      /* de outro site (o cookie viaja sozinho): não grava */
      for (const h of [{ 'sec-fetch-site': 'cross-site' }, { origin: 'https://ladrao.exemplo' }]) {
        const r = await ir('POST', Object.assign({}, CHEFE, h), { ligado: false });
        assert.strictEqual(r.st, 403, JSON.stringify(h));
      }
      assert.ok(!fs.existsSync(CHAVE.arquivo(d)), 'pedido recusado gravou a chave');
      /* desliga e liga */
      const off = await ir('POST', CHEFE, { ligado: false });
      assert.deepStrictEqual([off.st, off.j], [200, { ok: true, configurado: true, ligado: false, no_ar: false, mudou_em: '2026-12-23T13:00:00.000Z', mudou_por: 'chefe', ilegivel: false }]);
      assert.strictEqual(CHAVE.ler(d).ligado, false);
      assert.strictEqual((await ir('GET', CHEFE)).j.ligado, false);
      /* pela chave de admin (sem sessão) também */
      const on = await ir('POST', { 'x-admin-key': process.env.ADMIN_KEY }, { ligado: true });
      assert.strictEqual(on.j.ligado, true); assert.strictEqual(on.j.mudou_por, 'admin-key');
      /* sem a senha no Render: a chave pode estar ligada, mas o conector não está no ar */
      delete process.env.CONECTOR_LEITURA_SENHA;
      assert.deepStrictEqual((({ configurado, ligado, no_ar }) => ({ configurado, ligado, no_ar }))((await ir('GET', CHEFE)).j), { configurado: false, ligado: true, no_ar: false });
      process.env.CONECTOR_LEITURA_SENHA = 'curta';
      assert.strictEqual((await ir('GET', CHEFE)).j.configurado, false);
      process.env.CONECTOR_LEITURA_SENHA = SENHA;
      /* a gravação que falha: 500, ok:false, e o estado devolvido é o do DISCO (não mudou) */
      const d2 = fs.mkdtempSync(path.join(TMP, 'c2-')); fs.mkdirSync(CHAVE.arquivo(d2));
      const rotaRuim = ROTAS.criar({ prefixo: '/p', json: (res, st, o) => { res._json = [st, o]; }, readBody: async (req) => req.body, validarSessao: sessao, lerChaveAdmin: () => null, souAdmin: (n) => n === 'chefe', dir: d2 });
      { const res = {}; await rotaRuim({ method: 'POST', headers: CHEFE, body: { ligado: true } }, res, new URL('http://x/p/conector-claude'), 'POST');
        assert.strictEqual(res._json[0], 500); assert.strictEqual(res._json[1].ok, false); assert.ok(/nada mudou/.test(res._json[1].erro));
        assert.strictEqual(res._json[1].ligado, false); assert.strictEqual(res._json[1].ilegivel, true); }
      assert.throws(() => ROTAS.criar({ prefixo: '/p' }), /falta/);
    }

    /* ═══ D. O PAINEL ═══ */
    {
      const peca = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-conector-claude.js'), 'utf8');
      assert.ok(!/<\/script/i.test(peca));
      const modelo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
      assert.ok(/<button class="btn sec sm" id="btnConectorClaude" onclick="conectorClaudeTrocar\(\)" style="display:none">/.test(modelo), 'o botão não nasce escondido no modelo do painel');
      assert.ok(modelo.split('\n').length <= 3000, 'o modelo do painel passou do teto de 3.000 linhas');
      const montador = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.js'), 'utf8');
      assert.ok(montador.includes("'painel-conector-claude.js'"), 'o montador do painel não inclui a peça do botão');
      { const i = modelo.indexOf('  nfcAoSaberQuemEAdmin();'); assert.ok(i > 0 && /^\s*conectorClaudeLer\(\);/.test(modelo.slice(modelo.indexOf('\n', i) + 1, modelo.indexOf('\n', i) + 60)), 'ninguém chama a leitura do estado quando o painel passa a saber quem é admin'); }

      const op = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
      assert.ok(/if \(await _rotasConectorClaude\(req, res, urlObj, method\)\) return true;/.test(op) && op.includes("require('./rotas-conector-claude').criar({ prefixo, json, readBody, validarSessao, lerChaveAdmin, souAdmin: _souAdminGalpao })"), 'as rotas do botão não estão ligadas nas rotas do checkout (com a regra de admin do galpão)');
      /* o script de verdade, com a tela e a rede de mentira */
      const rodar = async (o) => {
        const b = { style: { display: 'none', color: '' }, textContent: '🔌 Claude', title: '' };
        const pedidos = [], avisos = [];
        const fetchF = async (url, opc) => { pedidos.push([url, opc && opc.method || 'GET', opc && opc.body ? JSON.parse(opc.body) : null]); const r = o.rede(pedidos.length, opc); if (r === 'cai') throw new Error('rede'); return { ok: r.st >= 200 && r.st < 300, status: r.st, json: async () => r.j }; };
        const ctx = { document: { getElementById: (id) => (id === 'btnConectorClaude' ? b : null) }, souAdmin: () => o.admin, toast: (m) => avisos.push(m), confirm: () => o.confirma !== false, fetch: fetchF, Date, JSON, Object, Promise };
        const fn = new Function(...Object.keys(ctx), peca.replace(/\{\{PREFIXO\}\}/g, '/p') + '\nreturn { conectorClaudeLer, conectorClaudeTrocar, conectorClaudeDesenhar };');
        const api = fn(...Object.values(ctx));
        const esperar = () => new Promise((r) => setTimeout(r, 15));
        return { b, pedidos, avisos, api, esperar };
      };
      const LIG = { ok: true, configurado: true, ligado: true, no_ar: true, mudou_em: null, mudou_por: null, ilegivel: false };
      /* estoquista: nem pergunta ao servidor */
      { const t = await rodar({ admin: false, rede: () => ({ st: 200, j: LIG }) }); t.api.conectorClaudeLer(); await t.esperar(); assert.strictEqual(t.b.style.display, 'none'); assert.strictEqual(t.pedidos.length, 0); t.api.conectorClaudeTrocar(); await t.esperar(); assert.strictEqual(t.pedidos.length, 0); }
      /* admin na tela, 404 no servidor (a lista de admins mudou): o botão não aparece */
      { const t = await rodar({ admin: true, rede: () => ({ st: 404, j: { error: 'not found' } }) }); t.api.conectorClaudeLer(); await t.esperar(); assert.strictEqual(t.b.style.display, 'none'); }
      /* admin: ON → pergunta → OFF */
      { const t = await rodar({ admin: true, rede: (n, opc) => (opc && opc.method === 'POST' ? { st: 200, j: Object.assign({}, LIG, { ligado: false, no_ar: false }) } : { st: 200, j: LIG }) });
        t.api.conectorClaudeLer(); await t.esperar();
        assert.strictEqual(t.b.style.display, ''); assert.strictEqual(t.b.textContent, '🔌 Claude: ON');
        t.api.conectorClaudeTrocar(); await t.esperar();
        assert.deepStrictEqual(t.pedidos[1], ['/p/conector-claude', 'POST', { ligado: false }]);
        assert.strictEqual(t.b.textContent, '🔌 Claude: OFF'); assert.ok(/DESLIGADO/.test(t.avisos[0])); }
      /* não confirmou: nada é pedido */
      { const t = await rodar({ admin: true, confirma: false, rede: () => ({ st: 200, j: LIG }) }); t.api.conectorClaudeLer(); await t.esperar(); t.api.conectorClaudeTrocar(); await t.esperar(); assert.strictEqual(t.pedidos.length, 1); assert.strictEqual(t.b.textContent, '🔌 Claude: ON'); }
      /* a troca que o servidor recusou: o botão NÃO muda (mostra o que o servidor diz depois) */
      { const t = await rodar({ admin: true, rede: (n, opc) => (opc && opc.method === 'POST' ? { st: 500, j: { ok: false, erro: 'não consegui gravar a chave — nada mudou' } } : { st: 200, j: LIG }) });
        t.api.conectorClaudeLer(); await t.esperar(); t.api.conectorClaudeTrocar(); await t.esperar(); await t.esperar();
        assert.strictEqual(t.b.textContent, '🔌 Claude: ON', 'o botão mostrou um estado que o servidor não gravou'); assert.ok(/NÃO mudou/.test(t.avisos[0])); assert.strictEqual(t.pedidos.length, 3); }
      /* a rede caiu na leitura: o botão diz que não sabe (nunca ON nem OFF de cabeça) e o toque tenta de novo */
      { const t = await rodar({ admin: true, rede: (n) => (n === 1 ? 'cai' : { st: 200, j: LIG }) }); t.api.conectorClaudeLer(); await t.esperar();
        assert.strictEqual(t.b.textContent, '🔌 Claude: ?'); t.api.conectorClaudeTrocar(); await t.esperar(); assert.strictEqual(t.b.textContent, '🔌 Claude: ON'); assert.deepStrictEqual(t.pedidos.map((x) => x[1]), ['GET', 'GET']); }
      /* ilegível = OFF com aviso; ligada sem senha diz que falta a senha */
      { const t = await rodar({ admin: true, rede: (n, opc) => ({ st: 200, j: Object.assign({}, LIG, { ligado: false, ilegivel: true, no_ar: false }) }) }); t.api.conectorClaudeLer(); await t.esperar(); assert.strictEqual(t.b.textContent, '🔌 Claude: ⚠️ OFF');
        t.api.conectorClaudeTrocar(); await t.esperar(); assert.deepStrictEqual(t.pedidos[1][2], { ligado: true }); }
      { const t = await rodar({ admin: true, rede: () => ({ st: 200, j: Object.assign({}, LIG, { configurado: false, no_ar: false }) }) }); t.api.conectorClaudeLer(); await t.esperar(); assert.strictEqual(t.b.textContent, '🔌 Claude: ON (sem senha)'); }
    }

    console.log = _log; console.warn = _warn; console.error = _err;
    console.log('✓ botão ON/OFF do conector Claude: a chave (ilegível = desligada), o conector obedece na hora, rotas só de admin, o painel mostra o que o servidor gravou');
  } catch (e) {
    console.log = _log; console.warn = _warn; console.error = _err;
    console.error('✗ FALHOU:', e && e.stack || e);
    process.exitCode = 1;
  } finally {
    clearTimeout(relogio);
    for (const [k, v] of [['CONECTOR_LEITURA_SENHA', envAntes.s], ['ADMIN_KEY', envAntes.a], ['CONECTOR_LEITURA_DIR', envAntes.d]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    process.exit(process.exitCode || 0);
  }
})();
