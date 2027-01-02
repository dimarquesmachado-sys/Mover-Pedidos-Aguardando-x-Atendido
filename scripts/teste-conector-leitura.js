'use strict';
/* CONECTOR DE LEITURA (23/12/2026) — o dono: "Nao é melhor criar um acesso ao dashboard checkout etc tudo nosso só com visao
   sem edição? Assim vc acessa e nao fica me pedindo." … "As env var vc nao vai conseguir ler certo? As 3 d uma vez".

   Exercita o código de PRODUÇÃO (lib/conector-leitura.js, lib/conector-leitura-consultas.js e a consulta direta de
   lib/checkout/chat-analise.js). O que este teste segura:
     A. nasce DESLIGADO (sem a senha, ou com ela curta) e não responde por caminho que não é dele;
     B. a descoberta que o Claude lê, e o 401 que a rede da saída não pode cobrir;
     C. a tela da senha: só volta pro Claude, freio de 5 erros, a senha nunca aparece na resposta;
     D. o crachá: código de uma tentativa só, PKCE, validade, troca da senha derruba tudo, o arquivo não guarda crachá;
     E. o MCP: só leitura no catálogo, consulta fora do catálogo não é executada, teto por minuto, tamanho;
     F. as consultas: só os dois caminhos da lista, `estoque_atual` (Bling) fora, nota travada sem dado de cliente;
     G. a consulta direta do chat de análise (sem modelo, sem gastar pergunta) e a saúde. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

/* o porteiro do Bling de verdade (a saúde lê o estado dele) com o arquivo dele numa pasta só deste teste */
process.env.BLING_RITMO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-leitura-ritmo-'));

const L = require('../lib/conector-leitura');
const CONS = require('../lib/conector-leitura-consultas');
const C = require('../lib/checkout/chat-analise');
const OLHOS = require('../lib/checkout/chat-olhos');

const relogio = setTimeout(() => { console.error('✗ FALHOU: o teste do conector de leitura não terminou em 60 s'); process.exit(1); }, 60000);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-leitura-'));
const SENHA = 'senha-do-conector-de-teste-1';
const RETORNO = 'https://claude.ai/api/mcp/auth_callback';
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const novoRes = () => ({ status: null, cab: {}, texto: '', liberado: false, writeHead(s, c) { this.status = s; this.cab = c || {}; }, end(x) { if (x != null) this.texto += String(x); } });
const jsonDe = (res) => JSON.parse(res.texto);
const form = (o) => new URLSearchParams(o).toString();

function montar(extra) {
  const t = { agora: Date.parse('2026-12-23T12:00:00Z') };
  const env = Object.assign({ CONECTOR_LEITURA_SENHA: SENHA, CONECTOR_LEITURA_URL: 'https://mover.exemplo' }, (extra && extra.env) || {});
  const feitas = [];
  const consultas = (extra && extra.consultas) || { catalogo: () => [{ name: 'empresas', description: 'd', inputSchema: { type: 'object', properties: {}, required: [] } }],
    executar: async (nome, args) => { feitas.push([nome, args]); return { ok: true, eco: args }; } };
  const registrados = [];
  const c = L.criar({ env, agora: () => t.agora, dir: (extra && extra.dir) || fs.mkdtempSync(path.join(TMP, 'd-')), consultas,
    liberarTokens: (res) => { res.liberado = true; return res; }, registrarSegredo: (v, r) => registrados.push([v, r]) });
  const pedir = async (method, caminho, o) => {
    o = o || {};
    const res = novoRes();
    const req = { method, headers: Object.assign({ host: 'qualquer.host' }, o.headers || {}) };
    if (o.body !== undefined) req.body = o.body;
    const tratou = await c.tratar(req, res, new URL('http://x' + caminho));
    return { tratou, res };
  };
  return { c, t, env, pedir, feitas, registrados };
}
/* o caminho feliz até o crachá: devolve { acesso, renovacao } */
async function ligar(m, o) {
  o = o || {};
  const verificador = b64u(crypto.randomBytes(32));
  const desafio = b64u(crypto.createHash('sha256').update(verificador).digest());
  const pedido = { response_type: 'code', client_id: 'claude-x', redirect_uri: RETORNO, state: 'st-1', code_challenge: desafio, code_challenge_method: 'S256' };
  const a = await m.pedir('POST', '/conector-leitura/autorizar', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form(Object.assign({}, pedido, { senha: o.senha || SENHA })) });
  if (a.res.status !== 302) return { autorizar: a.res };
  const volta = new URL(a.res.cab.Location);
  const tk = await m.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form({ grant_type: 'authorization_code', code: volta.searchParams.get('code'), client_id: o.cliente || 'claude-x', redirect_uri: o.retorno || RETORNO, code_verifier: o.verificador || verificador }) });
  return { autorizar: a.res, volta, token: tk.res, verificador, codigo: volta.searchParams.get('code'), j: tk.res.status === 200 ? jsonDe(tk.res) : null };
}
const mcp = (m, acesso, corpo, metodo) => m.pedir(metodo || 'POST', '/conector-leitura/mcp', { headers: acesso ? { authorization: 'Bearer ' + acesso } : {}, body: corpo });
const rpc = (method, params, id) => ({ jsonrpc: '2.0', id: id === undefined ? 1 : id, method, params });

(async () => {
  const _log = console.log, _warn = console.warn, _err = console.error; console.log = () => {}; console.warn = () => {}; console.error = () => {};
  try {
    /* ═══ A. DESLIGADO ═══ */
    {
      for (const env of [{ CONECTOR_LEITURA_SENHA: '' }, { CONECTOR_LEITURA_SENHA: 'quinze-caracter' }]) {
        const m = montar({ env });
        assert.strictEqual(m.c.ligado(), false);
        for (const p of ['/conector-leitura/mcp', '/conector-leitura/autorizar', '/conector-leitura/token', '/conector-leitura/registrar', L.WK_RECURSO, L.WK_SERVIDOR]) {
          const r = await m.pedir('POST', p, { body: '{}' });
          assert.strictEqual(r.tratou, false, 'conector sem senha (ou senha curta) respondeu em ' + p);
          assert.strictEqual(r.res.status, null);
        }
      }
      assert.strictEqual('quinze-caracter'.length, L.SENHA_MIN - 1);
      const m = montar();
      for (const p of ['/', '/conector-leiturax', '/girassol-backup-offline/lista', '/.well-known/outra-coisa', '/conector-leitura/qualquer']) assert.strictEqual((await m.pedir('GET', p)).tratou, false, p);
    }

    /* ═══ B. DESCOBERTA E O 401 ═══ */
    {
      const m = montar();
      for (const p of [L.WK_RECURSO, L.WK_RECURSO + '/conector-leitura/mcp']) {
        const d = jsonDe((await m.pedir('GET', p)).res);
        assert.strictEqual(d.resource, 'https://mover.exemplo/conector-leitura/mcp', 'o `resource` tem que ser o endereço que o dono digita no Claude');
        assert.deepStrictEqual(d.authorization_servers, ['https://mover.exemplo']);
      }
      const s = jsonDe((await m.pedir('GET', L.WK_SERVIDOR)).res);
      assert.strictEqual(s.issuer, 'https://mover.exemplo');
      assert.strictEqual(s.authorization_endpoint, 'https://mover.exemplo/conector-leitura/autorizar');
      assert.strictEqual(s.token_endpoint, 'https://mover.exemplo/conector-leitura/token');
      assert.strictEqual(s.registration_endpoint, 'https://mover.exemplo/conector-leitura/registrar');
      assert.deepStrictEqual(s.code_challenge_methods_supported, ['S256']);
      assert.deepStrictEqual(s.token_endpoint_auth_methods_supported, ['none']);
      /* sem endereço fixo: o do pedido (teste local); no Render vale o RENDER_EXTERNAL_URL */
      const m2 = montar({ env: { CONECTOR_LEITURA_URL: '', RENDER_EXTERNAL_URL: 'https://do-render.exemplo/' } });
      assert.strictEqual(jsonDe((await m2.pedir('GET', L.WK_SERVIDOR)).res).issuer, 'https://do-render.exemplo');
      const m3 = montar({ env: { CONECTOR_LEITURA_URL: '' } });
      assert.strictEqual(jsonDe((await m3.pedir('GET', L.WK_SERVIDOR, { headers: { host: 'local:3000' } })).res).issuer, 'http://local:3000');

      for (const acesso of [null, 'mvl_abc.def.ghi', 'qualquer-coisa']) {
        const r = await mcp(m, acesso, rpc('tools/list'));
        assert.strictEqual(r.res.status, 401);
        const w = r.res.cab['WWW-Authenticate'];
        assert.ok(/resource_metadata="https:\/\/mover\.exemplo\/\.well-known\/oauth-protected-resource\/conector-leitura\/mcp"/.test(w), 'o 401 não aponta o documento do recurso: ' + w);
        /* a rede da saída cobre "Bearer " + 16 ou mais caracteres de token: o cabeçalho não pode casar com ela */
        assert.ok(!/(\bBearer\s+)([A-Za-z0-9._~+\/=-]{16,})/.test(w), 'a rede da saída transformaria o cabeçalho do 401 em asterisco: ' + w);
        const cobertoPelaRede = require('../lib/http/saida-sem-segredo').mascararTexto(w);
        assert.strictEqual(cobertoPelaRede, w, 'a rede da saída mexeu no cabeçalho do 401');
      }
      assert.strictEqual((await mcp(m, null, undefined, 'GET')).res.status, 405);
    }

    /* ═══ C. O REGISTRO E A TELA DA SENHA ═══ */
    {
      const m = montar();
      const reg = (uris) => m.pedir('POST', '/conector-leitura/registrar', { body: JSON.stringify({ redirect_uris: uris, client_name: 'Claude' }) });
      assert.strictEqual((await reg(['https://claude.ai/api/mcp/auth_callback'])).res.status, 201);
      assert.strictEqual((await reg(['https://claude.com/api/mcp/auth_callback'])).res.status, 201);
      for (const ruim of [['https://ladrao.exemplo/cb'], ['https://claude.ai/api/mcp/auth_callback', 'https://ladrao.exemplo/cb'], [], ['http://localhost:9/callback'], ['https://claude.ai.ladrao.exemplo/api/mcp/auth_callback']]) {
        assert.strictEqual((await reg(ruim)).res.status, 400, 'registrou endereço de retorno que não é do Claude: ' + JSON.stringify(ruim));
      }
      const desafio = b64u(crypto.createHash('sha256').update('v').digest());
      const ok = { response_type: 'code', client_id: 'claude-x', redirect_uri: RETORNO, state: '"><script>alert(1)</script>', code_challenge: desafio, code_challenge_method: 'S256' };
      const tela = await m.pedir('GET', '/conector-leitura/autorizar?' + form(ok));
      assert.strictEqual(tela.res.status, 200);
      assert.ok(/text\/html/.test(tela.res.cab['Content-Type']) && tela.res.cab['X-Frame-Options'] === 'DENY' && tela.res.cab['Cache-Control'] === 'no-store');
      assert.ok(!tela.res.texto.includes('<script>alert'), 'o `state` entrou cru na tela');
      assert.ok(tela.res.texto.includes('name="code_challenge" value="' + desafio + '"') && tela.res.texto.includes('claude.ai'));
      assert.ok(!tela.res.texto.includes(SENHA), 'a tela escreveu a senha');
      assert.ok(/form-action 'self' https:\/\/claude\.ai https:\/\/claude\.com/.test(tela.res.cab['Content-Security-Policy']), 'sem os dois destinos no form-action o navegador barra a volta pro Claude');
      for (const [campo, valor] of [['redirect_uri', 'https://ladrao.exemplo/cb'], ['response_type', 'token'], ['code_challenge_method', 'plain'], ['code_challenge', 'curto'], ['client_id', '']]) {
        const r = await m.pedir('GET', '/conector-leitura/autorizar?' + form(Object.assign({}, ok, { [campo]: valor })));
        assert.strictEqual(r.res.status, 400, 'a tela abriu com ' + campo + ' = ' + valor);
        const p = await m.pedir('POST', '/conector-leitura/autorizar', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form(Object.assign({}, ok, { [campo]: valor, senha: SENHA })) });
        assert.strictEqual(p.res.status, 400, 'a senha certa liberou um pedido com ' + campo + ' = ' + valor);
        assert.ok(!p.res.cab.Location);
      }
      /* senha errada: 401, sem volta, sem a senha (nem a certa nem a digitada) na resposta */
      const errada = await ligar(m, { senha: 'palpite-errado-do-atacante' });
      assert.strictEqual(errada.autorizar.status, 401);
      assert.ok(!errada.autorizar.cab.Location && !errada.autorizar.texto.includes(SENHA) && !errada.autorizar.texto.includes('palpite-errado-do-atacante'));
      /* o freio: no 5º erro a porta fecha — nem a senha certa entra — e reabre quando a janela passa */
      for (let i = 2; i <= L.FREIO.erros; i++) assert.strictEqual((await ligar(m, { senha: 'errada-' + i })).autorizar.status, 401, 'erro ' + i);
      assert.strictEqual(m.c._interno.freado(), true);
      assert.strictEqual((await ligar(m)).autorizar.status, 429, 'com a porta fechada pelo freio, a senha certa entrou');
      assert.strictEqual((await ligar(m, { senha: 'mais-uma-errada' })).autorizar.status, 429);
      m.t.agora += L.FREIO.janelaMs + 1000;
      const boa = await ligar(m);
      assert.strictEqual(boa.autorizar.status, 302);
      assert.strictEqual(boa.volta.origin + boa.volta.pathname, RETORNO);
      assert.strictEqual(boa.volta.searchParams.get('state'), 'st-1');
      assert.ok(boa.codigo && boa.codigo.length >= 40);
    }

    /* ═══ D. O CRACHÁ ═══ */
    {
      const dir = fs.mkdtempSync(path.join(TMP, 'cracha-'));
      const m = montar({ dir });
      const b = await ligar(m);
      assert.strictEqual(b.token.status, 200);
      assert.strictEqual(b.token.liberado, true, 'sem liberar na rede da saída, o crachá chega ao Claude em asteriscos');
      assert.strictEqual(b.j.token_type, 'Bearer'); assert.strictEqual(b.j.expires_in, 3600); assert.strictEqual(b.j.scope, 'leitura');
      assert.ok(/^mvl_/.test(b.j.access_token) && /^mvr_/.test(b.j.refresh_token));
      assert.deepStrictEqual(m.registrados.map((x) => x[0]).sort(), [b.j.access_token, b.j.refresh_token].sort(), 'os crachás não foram entregues à rede da saída');
      /* o arquivo não guarda crachá nenhum */
      const arq = fs.readFileSync(m.c._interno.ARQ(), 'utf8');
      assert.ok(!arq.includes(b.j.refresh_token) && !arq.includes('mvr_') && !arq.includes('mvl_') && !arq.includes(SENHA), 'o arquivo das renovações guarda crachá ou senha');
      /* o código vale UMA tentativa, e a tentativa errada também o queima */
      const reuso = await m.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code: b.codigo, client_id: 'claude-x', redirect_uri: RETORNO, code_verifier: b.verificador }) });
      assert.strictEqual(reuso.res.status, 400); assert.strictEqual(jsonDe(reuso.res).error, 'invalid_grant'); assert.strictEqual(reuso.res.liberado, false);
      for (const ruim of [{ verificador: 'outro-verificador' }, { cliente: 'claude-outro' }, { retorno: 'https://claude.com/api/mcp/auth_callback' }]) {
        const x = await ligar(m, ruim);
        assert.strictEqual(x.token.status, 400, JSON.stringify(ruim)); assert.strictEqual(jsonDe(x.token).error, 'invalid_grant');
        const depois = await m.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code: x.codigo, client_id: 'claude-x', redirect_uri: RETORNO, code_verifier: x.verificador }) });
        assert.strictEqual(depois.res.status, 400, 'o código serviu depois de uma tentativa errada');
      }
      /* código vencido */
      {
        const v = b64u(crypto.randomBytes(32)), d = b64u(crypto.createHash('sha256').update(v).digest());
        const a = await m.pedir('POST', '/conector-leitura/autorizar', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ response_type: 'code', client_id: 'c', redirect_uri: RETORNO, code_challenge: d, code_challenge_method: 'S256', senha: SENHA }) });
        const cod = new URL(a.res.cab.Location).searchParams.get('code');
        m.t.agora += L.CODIGO_MS + 1;
        const r = await m.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code: cod, client_id: 'c', redirect_uri: RETORNO, code_verifier: v }) });
        assert.strictEqual(r.res.status, 400, 'código vencido virou crachá');
      }
      assert.strictEqual(jsonDe((await m.pedir('POST', '/conector-leitura/token', { body: form({ grant_type: 'client_credentials' }) })).res).error, 'unsupported_grant_type');

      /* o crachá de acesso: vale, não aceita adulteração, vence em 1 h */
      const lista = async (acesso) => (await mcp(m, acesso, rpc('tools/list'))).res.status;
      assert.strictEqual(await lista(b.j.access_token), 200);
      assert.strictEqual(await lista(b.j.access_token.slice(0, -2) + 'zz'), 401);
      const [pre, miolo, rand, assin] = b.j.access_token.match(/^(mvl_)([0-9a-z]+)\.([^.]+)\.(.+)$/).slice(1);
      assert.strictEqual(await lista(pre + (parseInt(miolo, 36) + 9e9).toString(36) + '.' + rand + '.' + assin), 401, 'esticar a validade do crachá funcionou');
      const fresco = (await ligar(m)).j;   /* (o relógio já andou 2 min no código vencido: a validade é medida num crachá novo) */
      m.t.agora += L.ACESSO_MS - 1000; assert.strictEqual(await lista(fresco.access_token), 200);
      m.t.agora += 2000; assert.strictEqual(await lista(fresco.access_token), 401, 'o crachá de acesso não venceu em 1 h');

      /* a renovação: troca a cada uso; o antigo vale 1 minuto e depois morre */
      const renovar = (rt) => m.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'refresh_token', refresh_token: rt }) });
      const r1 = await renovar(b.j.refresh_token);
      assert.strictEqual(r1.res.status, 200); assert.strictEqual(r1.res.liberado, true);
      const j1 = jsonDe(r1.res);
      assert.ok(j1.refresh_token !== b.j.refresh_token && j1.access_token !== b.j.access_token);
      assert.strictEqual(await lista(j1.access_token), 200);
      assert.strictEqual((await renovar(b.j.refresh_token)).res.status, 200, 'duas renovações coladas derrubariam o conector');
      m.t.agora += L.TROCA_TOLERANCIA_MS + 1000;
      const morto = await renovar(b.j.refresh_token);
      assert.strictEqual(morto.res.status, 400); assert.strictEqual(jsonDe(morto.res).error, 'invalid_grant'); assert.strictEqual(morto.res.liberado, false);
      assert.strictEqual(jsonDe((await renovar('mvr_inventado')).res).error, 'invalid_grant');
      assert.strictEqual((await renovar(j1.refresh_token)).res.status, 200);
      /* o de renovação vence em 60 dias */
      const j2 = (await ligar(m)).j;
      m.t.agora += L.RENOVACAO_MS + 1000;
      assert.strictEqual((await renovar(j2.refresh_token)).res.status, 400, 'o crachá de renovação não venceu');

      /* reinício do serviço: outro processo, o MESMO disco — o de renovação continua valendo */
      const j3 = (await ligar(m)).j;
      const m2 = montar({ dir }); m2.t.agora = m.t.agora;
      assert.strictEqual((await mcp(m2, j3.access_token, rpc('tools/list'))).res.status, 200, 'o crachá de acesso não sobreviveu ao reinício');
      const depoisDoReinicio = await m2.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'refresh_token', refresh_token: j3.refresh_token }) });
      assert.strictEqual(depoisDoReinicio.res.status, 200, 'o reinício do serviço obrigaria o dono a ligar o conector de novo');

      /* TROCAR A SENHA derruba tudo: o acesso e a renovação emitidos com a antiga */
      const j4 = jsonDe(depoisDoReinicio.res);
      m2.env.CONECTOR_LEITURA_SENHA = 'outra-senha-bem-comprida-2';
      assert.strictEqual((await mcp(m2, j4.access_token, rpc('tools/list'))).res.status, 401, 'trocar a senha não derrubou o crachá de acesso');
      const rr = await m2.pedir('POST', '/conector-leitura/token', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'refresh_token', refresh_token: j4.refresh_token }) });
      assert.strictEqual(rr.res.status, 400, 'trocar a senha não derrubou o crachá de renovação');

      /* disco que não grava: o conector segue (em memória) e avisa — não derruba a ligação */
      const semDisco = montar({ dir: path.join(TMP, 'arquivo-no-lugar-da-pasta') });
      fs.writeFileSync(path.join(TMP, 'arquivo-no-lugar-da-pasta'), 'x');
      const sd = await ligar(semDisco);
      assert.strictEqual(sd.token.status, 200);
      assert.strictEqual((await semDisco.pedir('POST', '/conector-leitura/token', { body: form({ grant_type: 'refresh_token', refresh_token: sd.j.refresh_token }) })).res.status, 200);
    }

    /* ═══ E. O MCP ═══ */
    {
      const feitas = [];
      let resposta = (nome, args) => ({ ok: true, eco: args });
      const consultas = { catalogo: () => [{ name: 'empresas', description: 'as empresas', inputSchema: { type: 'object', properties: {}, required: [] } }, { name: 'resumo_periodo', description: 'totais', inputSchema: { type: 'object', properties: { empresa: { type: 'string' } }, required: ['empresa'] } }],
        executar: async (nome, args) => { feitas.push([nome, args]); return resposta(nome, args); } };
      const m = montar({ consultas });
      const acesso = (await ligar(m)).j.access_token;
      const chamar = async (corpo) => { const r = await mcp(m, acesso, corpo); return { status: r.res.status, j: r.res.texto ? jsonDe(r.res) : null }; };

      const ini = await chamar(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude', version: '1' } }));
      assert.strictEqual(ini.j.result.protocolVersion, '2025-06-18');
      assert.deepStrictEqual(Object.keys(ini.j.result.capabilities), ['tools'], 'o conector só declara consultas (tools)');
      assert.strictEqual((await chamar(rpc('initialize', { protocolVersion: '1999-01-01' }))).j.result.protocolVersion, L.VERSOES_MCP[0]);
      assert.strictEqual((await chamar({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
      assert.deepStrictEqual((await chamar(rpc('ping'))).j.result, {});
      assert.strictEqual((await chamar(rpc('resources/list'))).j.error.code, -32601);
      assert.strictEqual((await chamar({ id: 1, method: 'tools/list' })).j.error.code, -32600);
      assert.strictEqual((await mcp(m, acesso, '{nao é json')).res.status, 400);

      const tl = (await chamar(rpc('tools/list'))).j.result.tools;
      assert.deepStrictEqual(tl.map((t) => t.name), ['empresas', 'resumo_periodo']);
      for (const t of tl) assert.deepStrictEqual(t.annotations, { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, 'consulta sem a marca de só leitura: ' + t.name);

      const c1 = await chamar(rpc('tools/call', { name: 'resumo_periodo', arguments: { empresa: 'good', de: '2026-12-01' } }));
      assert.deepStrictEqual(feitas.pop(), ['resumo_periodo', { empresa: 'good', de: '2026-12-01' }]);
      assert.strictEqual(c1.j.result.isError, false);
      assert.deepStrictEqual(JSON.parse(c1.j.result.content[0].text), { ok: true, eco: { empresa: 'good', de: '2026-12-01' } });
      /* fora do catálogo: NÃO é executada */
      for (const nome of ['estoque_atual', 'mover_pedido', '__proto__', '']) {
        const r = await chamar(rpc('tools/call', { name: nome, arguments: {} }));
        assert.strictEqual(r.j.error.code, -32602, nome);
      }
      assert.strictEqual(feitas.length, 0, 'consulta fora do catálogo foi executada');
      /* a consulta que falha diz que falhou (nunca um resultado vazio com cara de certo) */
      resposta = () => ({ ok: false, erro: 'a loja não respondeu' });
      assert.strictEqual((await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }))).j.result.isError, true);
      resposta = () => { throw new Error('quebrou por dentro'); };
      const q = await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }));
      assert.strictEqual(q.j.result.isError, true); assert.ok(/quebrou por dentro/.test(q.j.result.content[0].text));
      resposta = () => null;
      assert.strictEqual((await chamar(rpc('tools/call', { name: 'empresas' }))).j.result.isError, true);
      resposta = () => ({ ok: true, lista: 'x'.repeat(L.MAX_RESPOSTA + 10) });
      const grande = await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }));
      assert.strictEqual(grande.j.result.isError, true); assert.ok(grande.j.result.content[0].text.length < 500, 'a resposta grande demais foi entregue');
      /* o lote */
      resposta = () => ({ ok: true });
      const lote = await chamar([rpc('ping', null, 7), { jsonrpc: '2.0', method: 'notifications/x' }, rpc('tools/list', null, 8)]);
      assert.deepStrictEqual(lote.j.map((x) => x.id), [7, 8]);
      assert.strictEqual((await chamar([{ jsonrpc: '2.0', method: 'notifications/x' }])).status, 202);
      assert.strictEqual((await chamar([])).status, 400);

      /* o teto por minuto: a consulta além dele não roda */
      feitas.length = 0; m.t.agora += L.TETO_CONSULTAS.janelaMs + 1;
      for (let i = 0; i < L.TETO_CONSULTAS.n; i++) assert.strictEqual((await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }))).j.result.isError, false, 'consulta ' + i);
      const alem = await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }));
      assert.strictEqual(alem.j.result.isError, true); assert.strictEqual(feitas.length, L.TETO_CONSULTAS.n, 'a consulta além do teto rodou');
      m.t.agora += L.TETO_CONSULTAS.janelaMs + 1;
      assert.strictEqual((await chamar(rpc('tools/call', { name: 'empresas', arguments: {} }))).j.result.isError, false);
    }

    /* ═══ F. AS CONSULTAS ═══ */
    {
      const pedidos = [];
      let responde = () => ({ status: 200, corpo: { ok: true, consulta: 'x', hoje: '2026-12-23', resultado: { totais: { faturamento: 10 } } } });
      const empresas = () => [{ id: 'girassol', nome: 'Magazine Girassol', prefixo: '/girassol-backup-offline', aliases: ['girassol', 'gira'] },
        { id: 'ambtotal', nome: 'AMBTotal', prefixo: '/amb-checkout-offline', aliases: ['ambtotal', 'amb'] }, { id: 'sem-checkout', nome: 'X', prefixo: null }];
      const K = CONS.criar({ empresas, chamar: async (metodo, caminho, corpo) => { pedidos.push([metodo, caminho, corpo]); return responde(metodo, caminho, corpo); }, saude: async () => ({ bloco: 1 }), hoje: () => '2026-12-23' });

      const cat = K.catalogo();
      const nomes = cat.map((f) => f.name);
      assert.ok(!nomes.includes('estoque_atual'), 'a consulta que vai ao Bling entrou no catálogo — a cota do Bling é da conta');
      assert.deepStrictEqual(nomes, ['empresas'].concat(C.FERRAMENTAS.concat(OLHOS.FERRAMENTAS).map((f) => f.name).filter((n) => n !== 'estoque_atual'), ['notas_travadas', 'pedidos_do_periodo', 'margem_por_anuncio', 'vendas_recriadas', 'vendas_magalu', 'extrato_leroy', 'anuncios_no_bling', 'quem_entrou', 'saida_na_expedicao', 'financeiro_guardado', 'ler_tela', 'saude_do_sistema']));
      assert.ok(OLHOS.FERRAMENTAS.some((f) => f.name === 'estoque_atual'), 'o teste perdeu o sentido: o chat não tem mais `estoque_atual`');
      for (const f of cat) {
        assert.ok(f.description && f.inputSchema && f.inputSchema.type === 'object', f.name);
        if (!['empresas', 'saude_do_sistema'].includes(f.name)) {
          assert.strictEqual(f.inputSchema.required[0], 'empresa', f.name + ' não exige a empresa');
          assert.deepStrictEqual(f.inputSchema.properties.empresa.enum, ['girassol', 'ambtotal'], 'a empresa sem checkout entrou na lista');
        }
      }
      const rp = cat.find((f) => f.name === 'resumo_periodo');
      assert.deepStrictEqual(rp.inputSchema.required, ['empresa', 'de', 'ate']); assert.ok(rp.inputSchema.properties.de && rp.inputSchema.properties.agrupar);

      assert.deepStrictEqual(await K.executar('empresas', {}), { ok: true, empresas: [{ id: 'girassol', nome: 'Magazine Girassol' }, { id: 'ambtotal', nome: 'AMBTotal' }] });
      assert.deepStrictEqual(await K.executar('saude_do_sistema', {}), { ok: true, bloco: 1 });
      assert.strictEqual(pedidos.length, 0);

      /* do dashboard: UM pedido, à rota do chat DAQUELA empresa, sem a empresa na entrada e com a do Bling vetada */
      const r = await K.executar('resumo_periodo', { empresa: 'amb', de: '2026-12-01', ate: '2026-12-21' });
      assert.deepStrictEqual(pedidos, [['POST', '/amb-checkout-offline/chat-analise', { consulta: 'resumo_periodo', entrada: { de: '2026-12-01', ate: '2026-12-21' }, sem: ['estoque_atual'] }]]);
      assert.deepStrictEqual(r, { ok: true, empresa: 'ambtotal', consulta: 'resumo_periodo', hoje: '2026-12-23', resultado: { totais: { faturamento: 10 } } });
      pedidos.length = 0;
      /* sem empresa, empresa de fora, e a consulta do Bling: nada é pedido */
      for (const [nome, args] of [['resumo_periodo', {}], ['resumo_periodo', { empresa: 'outra' }], ['resumo_periodo', { empresa: 'sem-checkout' }], ['estoque_atual', { empresa: 'girassol', skus: ['A'] }], ['inventada', { empresa: 'girassol' }], ['notas_travadas', { empresa: '' }]]) {
        const x = await K.executar(nome, args);
        assert.strictEqual(x.ok, false, nome + ' ' + JSON.stringify(args));
      }
      assert.strictEqual(pedidos.length, 0, 'consulta recusada chegou a pedir alguma coisa à loja');
      /* a loja que não responde / responde erro: ok:false com o motivo */
      responde = () => ({ status: 404, corpo: { error: 'not found' } });
      assert.deepStrictEqual(await K.executar('ranking_itens', { empresa: 'girassol', de: 'a', ate: 'b' }), { ok: false, empresa: 'girassol', erro: 'a loja não respondeu a consulta (HTTP 404): not found' });
      responde = () => ({ status: 200, corpo: { ok: false, erro: 'o histórico de vendas não respondeu' } });
      assert.deepStrictEqual(await K.executar('ranking_itens', { empresa: 'girassol' }), { ok: false, empresa: 'girassol', erro: 'o histórico de vendas não respondeu' });
      responde = () => ({ status: 0, corpo: null });
      assert.strictEqual((await K.executar('ranking_itens', { empresa: 'girassol' })).ok, false);

      /* notas travadas: GET, sem `?resolver=`, e só o que a tela do galpão mostra — o texto do marketplace não sai */
      pedidos.length = 0;
      responde = () => ({ status: 200, corpo: { ok: true, total: 1, travadas: [{ nfe_id: 991, numero: '4512', pedido_ml: '2000001', shipment: '44', motivo: 'CEP do destinatário', como_resolver: 'corrija e reemita',
        erro_do_ml: 'receiver João da Silva CPF 123.456.789-00 Rua X 10', desde: '2026-12-20T10:00:00Z', tentativas: 3, ultima: '2026-12-22T10:00:00Z' }] } });
      const nt = await K.executar('notas_travadas', { empresa: 'girassol' });
      assert.deepStrictEqual(pedidos, [['GET', '/girassol-backup-offline/nf-travadas', null]]);
      assert.deepStrictEqual(nt.travadas, [{ numero: '4512', motivo: 'CEP do destinatário', como_resolver: 'corrija e reemita', desde: '2026-12-20T10:00:00Z', tentativas: 3, ultima: '2026-12-22T10:00:00Z' }]);
      assert.ok(!JSON.stringify(nt).includes('João') && !JSON.stringify(nt).includes('123.456') && !JSON.stringify(nt).includes('2000001'), 'dado de cliente ou número de pedido saiu na nota travada');
      assert.strictEqual(nt.total, 1);
      assert.strictEqual(nt.regime_das_notas, null);
      responde = () => ({ status: 200, corpo: { ok: true, total: 0, travadas: [], regime: { conferido_em: 'x', certas: 5, erradas: 0, sem_leitura: 2, de_antes: 1 } } });
      assert.deepStrictEqual((await K.executar('notas_travadas', { empresa: 'girassol' })).regime_das_notas, { conferido_em: 'x', certas: 5, erradas: 0, sem_leitura: 2, de_antes: 1 }, 'lista vazia não é "tudo certo": quantas notas foram conferidas vem junto');
      /* lista ilegível NÃO é "nenhuma travada" (A079) */
      responde = () => ({ status: 500, corpo: { ok: false, ilegivel: true, erro: 'x' } });
      const il = await K.executar('notas_travadas', { empresa: 'girassol' });
      assert.strictEqual(il.ok, false); assert.ok(/ilegível/.test(il.erro) && il.travadas === undefined);
      responde = () => ({ status: 200, corpo: { ok: true } });
      assert.strictEqual((await K.executar('notas_travadas', { empresa: 'girassol' })).ok, false);

      /* as vendas que o conserto do canário recriou (25/12): GET com o histórico inteiro; o corpo da resposta do Bling (dado de cliente) não sai */
      pedidos.length = 0;
      responde = () => ({ status: 200, corpo: { ok: true, historico: [{ quando: '2026-11-16T06:00:00Z', criados: [{ canal: 'ml', venda: '200001', pedido: 79196, cliente: 'João' }], erros: [{ canal: 'ml', venda: '200002', erro: 'Bling criar contato HTTP 400: {"nome":"João da Silva","doc":"12345678909"}' }] }, null, { quando: '2026-10-28T06:00:00Z', erros: [{ canal: 'ml', venda: '200003', incerto: true, erro: 'Bling POST /pedidos/vendas HTTP 503: {"x":"João"} — o Bling pode ter criado: não tento de novo sozinho' }], pulados: [{ canal: 'ml', venda: '9', motivo: 'mesmo carrinho da venda 200003 — um pedido só' }] }, { quando: '2026-10-27T06:00:00Z', nao_automatico: [{ canal: 'ml', faltando: 8, de: 40, motivo: '8 vendas fora do Bling — acima do teto' }] }] } });
      const vr = await K.executar('vendas_recriadas', { empresa: 'girassol' });
      assert.deepStrictEqual(pedidos, [['GET', '/girassol-backup-offline/canario-estado?completo=1', null]]);
      assert.deepStrictEqual([vr.registros, vr.registro_mais_antigo, vr.criadas, vr.nao_criadas], [3, '2026-10-27T06:00:00Z', [{ em: '2026-11-16T06:00:00Z', canal: 'ml', venda: '200001', pedido_no_bling: '79196' }], [{ em: '2026-11-16T06:00:00Z', canal: 'ml', venda: '200002', pode_ter_criado: null, motivo: 'Bling criar contato HTTP 400' }, { em: '2026-10-28T06:00:00Z', canal: 'ml', venda: '200003', pode_ter_criado: true, motivo: 'Bling POST /pedidos/vendas HTTP 503' }]]);
      assert.deepStrictEqual([vr.sem_tentar, vr.puladas], [[{ em: '2026-10-27T06:00:00Z', canal: 'ml', faltando: 8, de: 40, motivo: '8 vendas fora do Bling — acima do teto' }], [{ em: '2026-10-28T06:00:00Z', canal: 'ml', venda: '9', motivo: 'mesmo carrinho da venda 200003 — um pedido só' }]], 'Codex #1896: o que ele nem tentou também sai');
      assert.ok(!/João|12345678909/.test(JSON.stringify(vr)), 'dado de cliente saiu nas vendas recriadas');
      responde = () => ({ status: 200, corpo: { ok: true, historico: [], historico_ilegivel: true } });
      const vi = await K.executar('vendas_recriadas', { empresa: 'girassol' }); assert.ok(vi.ok === false && /ilegível/.test(vi.erro), 'histórico ilegível não é "nada recriado"');
      responde = () => ({ status: 200, corpo: { ok: true } });
      assert.strictEqual((await K.executar('vendas_recriadas', { empresa: 'girassol' })).ok, false);

      /* só os caminhos da lista, e nenhum com escrita */
      assert.deepStrictEqual(CONS.CAMINHOS_PERMITIDOS, ['chat-analise', 'nf-travadas', 'historico-linhas', 'agentes-margem', 'canario-estado', 'quem-mexeu', 'expedicao-saida', 'financas-consulta', 'dre-mes-ler', 'dre-lancamentos-ler', 'dre-tributos-ler', 'dre-notas-ler', 'dre-lembretes-ler', 'dre-config-ler', 'dre-ie-ler', 'dre-simulador-ler', 'dre-uf-ler', 'financas-carteira-shopee', 'financas-repasse-tiktok', 'shopee/vendas-desfeitas', 'tiktok-vendas-desfeitas', 'agentes-ler', 'agentes-promo', 'agentes-fatura', 'agentes-relatorio', 'agentes-vendas', 'agentes-vendas-anuncio', 'estoque-foto-lista', 'estoque-foto-dia', 'localizacao-tudo', 'localizacao-historico', 'localizacao-casas', 'localizacao-trocas', 'localizacao-espaco', 'enderecos-planta', 'galpao-medidas-ler', 'galpao-configuracoes-ler', 'enderecos-lpn', 'galpao-relatorios-saidas', 'galpao-relatorios-caminho', 'galpao-relatorios-resultado', 'peso-medida-lista', 'noturna-status', 'backfill-status', 'reaplicar-status']);
      pedidos.length = 0; responde = () => ({ status: 200, corpo: { ok: true, resultado: {}, travadas: [] } });
      for (const f of K.catalogo()) await K.executar(f.name, { empresa: 'girassol', de: '2026-12-01', ate: '2026-12-02', resolver: '1', acao: 'apagar', pergunta: 'x' });
      for (const [metodo, caminho, corpo] of pedidos) {
        assert.ok(/^\/girassol-backup-offline\/(chat-analise|nf-travadas|quem-mexeu|expedicao-saida|financas-consulta|agentes-margem|canario-estado\?completo=1|historico-linhas\?de=2026-12-01&ate=2026-12-02&lim=200&pagina=1)$/.test(caminho), 'caminho fora da lista (ou com parâmetro que o conector não monta): ' + caminho);
        if (metodo === 'GET') { assert.strictEqual(corpo, null); assert.ok(!/resolver|acao|pergunta|[?&]q=/.test(caminho), 'o pedido por dentro levou parâmetro que veio do Claude: ' + caminho); }
        else { assert.strictEqual(metodo, 'POST'); assert.deepStrictEqual(Object.keys(corpo), ['consulta', 'entrada', 'sem'], 'o pedido ao chat levou campo que não é de consulta (pergunta, ação…)'); assert.ok(corpo.consulta !== 'estoque_atual'); }
      }
      /* ── pedidos do período: a MESMA lista do dashboard, com os parâmetros montados aqui ── */
      {
        pedidos.length = 0;
        const linha = { numero: '9001', numero_loja: 'LU-123', canal: 'magalu', data: '2026-12-03T00:00:00', itens: [{ sku: 'FL-1011', descricao: 'Luminária', qtd: 1 }], un: 1, vprod: 138.7, vnota: 138.704, custo: 33.82, semCusto: 0,
          comissao: 0, frete: 0, imposto: 13.87, margem: 0, margem_incompleta: true, financeiro: 'ausente', cliente: 'João da Silva', cpf: '123.456.789-00' };
        responde = () => ({ status: 200, corpo: { ok: true, pedidos: [linha], pagina: 1, total_paginas: 3, total_pedidos: 412, por_pagina: 200, q: null, filtrado: false } });
        const r = await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-03', ate: '2026-12-03', canal: 'Magalu', q: 'joao', lim: 5000, resolver: 1 });
        assert.deepStrictEqual(pedidos, [['GET', '/amb-checkout-offline/historico-linhas?de=2026-12-03&ate=2026-12-03&lim=200&pagina=1&canal=magalu', null]], 'o pedido à rota levou o que veio do Claude (busca por texto, tamanho da página…)');
        assert.deepStrictEqual(r.pedidos, [{ pedido_no_marketplace: 'LU-123', pedido_no_bling: '9001', dia: '2026-12-03', canal: 'magalu', itens: [{ sku: 'FL-1011', qtd: 1 }], unidades: 1, valor_produtos: 138.7, valor_nota: 138.7, custo: 33.82,
          unidades_sem_custo: 0, comissao: 0, frete_do_vendedor: 0, imposto: 13.87, margem: 0, margem_incompleta: true, fonte_da_comissao_e_frete: 'ausente' }]);
        assert.ok(!JSON.stringify(r).includes('João') && !JSON.stringify(r).includes('123.456'), 'campo que a rota mandasse a mais (cliente, documento) saiu pelo conector');
        assert.deepStrictEqual([r.ok, r.empresa, r.periodo, r.canal, r.pagina, r.total_paginas, r.total_pedidos], [true, 'ambtotal', { de: '2026-12-03', ate: '2026-12-03', dias: 1 }, 'magalu', 1, 3, 412]);
        assert.deepStrictEqual(r.avisos, []);
        /* Codex #1544: fonte ausente NÃO é margem fora do total — a venda antiga com valor gravado vem "ausente" com a margem inteira.
           Os dois campos saem como a rota mandou, e a explicação não pode juntar os dois. */
        responde = () => ({ status: 200, corpo: { ok: true, pedidos: [Object.assign({}, linha, { comissao: 25.22, margem: 44.1, margem_incompleta: false, financeiro: 'ausente' })], pagina: 1, total_paginas: 1, total_pedidos: 1 } });
        { const y = await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-03', ate: '2026-12-03' });
          assert.deepStrictEqual([y.pedidos[0].fonte_da_comissao_e_frete, y.pedidos[0].margem_incompleta, y.pedidos[0].margem, y.pedidos[0].comissao], ['ausente', false, 44.1, 25.22]);
          assert.ok(/margem_incompleta/.test(y.leia) && /mesmo com a fonte ausente/.test(y.leia) && !/margem dele fica fora do total/.test(y.leia), 'a explicação diz que toda fonte ausente tira a margem do total'); }
        /* Codex #1544 (2): a lista é da base histórica — hoje incompleto e dias recentes provisórios são DITOS */
        { const av = async (de, ate) => (await K.executar('pedidos_do_periodo', { empresa: 'amb', de, ate })).avisos;
          assert.deepStrictEqual(await av('2026-12-01', '2026-12-19'), [], 'período antigo com aviso de dia recente');
          const rec = await av('2026-12-10', '2026-12-20');
          assert.strictEqual(rec.length, 1); assert.ok(/^DIAS RECENTES: de 2026-12-20 em diante/.test(rec[0]), rec[0]);
          assert.ok(/^DIAS RECENTES: de 2026-12-22 em diante/.test((await av('2026-12-22', '2026-12-22'))[0]));
          const hj = await av('2026-12-20', '2026-12-23');
          assert.strictEqual(hj.length, 2); assert.ok(/inclui hoje \(2026-12-23\)/.test(hj[0]) && /NÃO é pedido faltando/.test(hj[0])); }
        assert.strictEqual(require('../lib/checkout/chat-analise').DIAS_RECENTES, 3, 'o teste foi escrito com 3 dias recentes');
        /* o valor que não é número não vira zero */
        responde = () => ({ status: 200, corpo: { ok: true, pedidos: [{ numero: '1', comissao: null, frete: 'x' }], pagina: 1, total_paginas: 1, total_pedidos: 1 } });
        { const x = (await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-03', ate: '2026-12-03' })).pedidos[0]; assert.strictEqual(x.comissao, null); assert.strictEqual(x.frete_do_vendedor, null); assert.strictEqual(x.margem, null); assert.strictEqual(x.pedido_no_marketplace, null); }
        /* a página além da última: a rota devolve a última — o conector não a entrega como se fosse a pedida */
        responde = () => ({ status: 200, corpo: { ok: true, pedidos: [linha], pagina: 3, total_paginas: 3, total_pedidos: 412 } });
        { const x = await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-01', ate: '2026-12-03', pagina: 9 }); assert.strictEqual(x.ok, false); assert.strictEqual(x.pedidos, undefined); assert.strictEqual(x.total_paginas, 3); }
        /* o que não é pedido válido não chega à loja */
        pedidos.length = 0;
        for (const a of [{ de: '2026-12-01' }, { de: '01/12/2026', ate: '2026-12-02' }, { de: '2026-02-30', ate: '2026-03-01' }, { de: '2026-12-05', ate: '2026-12-01' }, { de: '2026-11-01', ate: '2026-12-02' },
          { de: '2026-12-01', ate: '2026-12-02', canal: 'ml&q=x' }, { de: '2026-12-01', ate: '2026-12-02', canal: 'eq.ml' }, { de: '2026-12-01', ate: '2026-12-02', pagina: 0 }, { de: '2026-12-01', ate: '2026-12-02', pagina: '2; drop' }, { de: '2026-12-01', ate: '2026-12-02', pagina: 1.5 }]) {
          assert.strictEqual((await K.executar('pedidos_do_periodo', Object.assign({ empresa: 'amb' }, a))).ok, false, JSON.stringify(a));
        }
        assert.strictEqual(pedidos.length, 0, 'pedido inválido chegou à loja');
        assert.strictEqual((await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-01', ate: '2026-12-31' })).ok, false, 'a página devolvida (3) não é a 1 pedida');
        assert.strictEqual(pedidos.length, 1, '31 dias é o teto e tem que passar');
        /* a loja que falha ou responde sem a lista: ok:false com o motivo */
        responde = () => ({ status: 500, corpo: { ok: false, erro: 'Supabase não configurado' } });
        assert.deepStrictEqual(await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-01', ate: '2026-12-02' }), { ok: false, empresa: 'ambtotal', erro: 'a loja não respondeu a consulta (HTTP 500): Supabase não configurado' });
        responde = () => ({ status: 200, corpo: { ok: true } });
        assert.strictEqual((await K.executar('pedidos_do_periodo', { empresa: 'amb', de: '2026-12-01', ate: '2026-12-02' })).ok, false);
      }
      /* 25/12: a margem de cada anúncio do ML — a aba Margem dos agentes, só GET, sem disparar leitura */
      {
        const lin = (i, situacao, extra) => Object.assign({ sku: 'SK' + i, anuncio: 'MLB' + (1000000 + i), titulo: 'T' + i, foto: 'https://http2.mlstatic.com/x.jpg', preco: 50, ok: situacao !== 'sem_conta', situacao, sobra: i }, extra);
        const M = (x) => Object.assign({ ok: true, autorizada: true, rodando: false, tentativa: { inicio: '2026-12-23T06:00:00Z', erro: null }, piso_pct: 5, dia: '2026-12-23', lido_em: '2026-12-23T06:00:00Z', nao_lidos: 0, aliquota: { valor: 8, mes: '2026-12', de_outro_mes: false },
          resumo: { linhas: 3 }, linhas: [lin(1, 'prejuizo'), lin(2, 'ok'), lin(3, 'sem_conta', { falta: ['o custo do produto'] })] }, x);
        let corpo = M(); responde = () => ({ status: 200, corpo }); pedidos.length = 0;
        const ver = (a) => K.executar('margem_por_anuncio', Object.assign({ empresa: 'amb' }, a));
        const r0 = await ver({ ler: 1 });
        assert.deepStrictEqual(pedidos, [['GET', '/amb-checkout-offline/agentes-margem', null]], 'a consulta tem que ser um GET só, na rota da aba');
        assert.deepStrictEqual([r0.ok, r0.disponivel, r0.dia, r0.avisos, r0.total_do_filtro, r0.total_paginas, r0.margem_minima_pct], [true, true, '2026-12-23', [], 3, 1, 5]);
        assert.ok(r0.anuncios.every((x) => !('foto' in x))); assert.deepStrictEqual(r0.anuncios[2].falta, ['o custo do produto']); assert.ok(corpo.linhas[0].foto, 'a resposta da loja não pode ser mexida');
        assert.deepStrictEqual((await ver({ situacao: 'prejuizo' })).anuncios.map((x) => x.sku), ['SK1']); assert.deepStrictEqual((await ver({ sku: ' sk2 ' })).anuncios.map((x) => x.sku), ['SK2']);
        /* o que faz o número não ser o de agora é dito */
        corpo = M({ dia: '2026-12-22', tentativa: { inicio: 'x', erro: 'respondeu 429' }, nao_lidos: 2, piso_pct: null, aliquota: { valor: 8, mes: '2026-11', de_outro_mes: true } });
        { const sem = corpo, atr = (o) => { corpo = Object.assign({}, sem, o); return ver(); }; assert.ok((await atr({ recomendado_erro: 'o ML respondeu 429' })).avisos.some((x) => /recomenda não veio inteiro: o ML respondeu 429/.test(x)) && (await atr({ recomendado_nao_lidos: 2, recomendado_motivo: '400 x' })).avisos.some((x) => /não veio de 2 anúncio\(s\): 400 x/.test(x))); corpo = sem; }
        { const a = (await ver()).avisos; assert.strictEqual(a.length, 5); for (const [i, re] of [/dia 2026-12-22, não de hoje/, /última leitura falhou \(respondeu 429\)/, /^2 anúncio/, /usa o de 2026-11/, /Não há margem mínima/].entries()) assert.ok(re.test(a[i]), a[i]); }
        corpo = M({ aliquota: { valor: 23.1, mes: '2027-01', de_outro_mes: false, presumido: 'Lucro Presumido: a média dos estados' } }); assert.deepStrictEqual((await ver()).avisos, ['Lucro Presumido: a média dos estados.'], 'no Lucro Presumido, de onde saiu o imposto');
        corpo = M({ rodando: true, tentativa: { inicio: 'x', erro: 'velho' } }); assert.deepStrictEqual((await ver()).avisos, [], 'com a leitura rodando, a falha antiga não é a última');
        /* sem foto: diz por quê, nunca lista vazia */
        corpo = M({ dia: null, linhas: [], resumo: null }); { const x = await ver(); assert.deepStrictEqual([x.ok, x.disponivel, x.anuncios], [true, false, undefined]); assert.ok(/ainda não foram lidos/.test(x.motivo)); }
        corpo = M({ dia: null, linhas: [], autorizada: false }); assert.ok(/não está liberada/.test((await ver()).motivo));
        /* páginas */
        corpo = M({ linhas: Array.from({ length: CONS.ANUNCIOS_POR_PAGINA + 1 }, (_, i) => lin(i, 'ok')) });
        assert.deepStrictEqual([(await ver()).anuncios.length, (await ver()).total_paginas], [CONS.ANUNCIOS_POR_PAGINA, 2]); assert.deepStrictEqual((await ver({ pagina: 2 })).anuncios.map((x) => x.sku), ['SK' + CONS.ANUNCIOS_POR_PAGINA]);
        assert.strictEqual((await ver({ pagina: 3 })).ok, false);
        /* pedido inválido não chega à loja; loja que falha ou responde sem a lista: ok:false */
        pedidos.length = 0; for (const a of [{ situacao: 'ruim' }, { pagina: 0 }, { pagina: 'x' }, { empresa: 'outra' }]) assert.strictEqual((await ver(a)).ok, false, JSON.stringify(a)); assert.strictEqual(pedidos.length, 0);
        corpo = { ok: true }; assert.strictEqual((await ver()).ok, false); responde = () => ({ status: 500, corpo: { ok: false, erro: 'x' } }); assert.deepStrictEqual(await ver(), { ok: false, empresa: 'ambtotal', erro: 'a loja não respondeu a consulta (HTTP 500): x' });
      }
      assert.throws(() => CONS.criar({ empresas }), /falta chamar/);
    }

    /* ═══ G. A CONSULTA DIRETA DO CHAT E A SAÚDE ═══ */
    {
      const dirG = fs.mkdtempSync(path.join(TMP, 'chat-'));
      const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
      const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
      const olhos = { empresa: 'good', CACHE_DIR: dirG, readJson, writeJson, MANIFEST_FILE: path.join(dirG, 'manifest.json'), CONFERIDOS_FILE: path.join(dirG, 'conferidos.json'),
        blingGet: async () => { throw new Error('o conector foi ao Bling'); } };
      writeJson(olhos.MANIFEST_FILE, { 1: { tem_etiqueta: true, marketplace: 'ml', visto_em: new Date(Date.now() - 3600000).toISOString() }, 2: { tem_etiqueta: false } });
      let consultasAoHistorico = 0;
      const base = { hoje: '2026-12-23', consultarHistorico: async () => { consultasAoHistorico++; return { ok: false, erro: 'Supabase não configurado' }; }, olhos };

      const cal = await C.consultaDireta(Object.assign({ nome: 'calendario_comercial', entrada: { de: '2026-12-20', ate: '2026-12-26' } }, base));
      assert.strictEqual(cal.ok, true); assert.strictEqual(cal.consulta, 'calendario_comercial'); assert.strictEqual(cal.hoje, '2026-12-23');
      assert.ok(JSON.stringify(cal.resultado).includes('Natal'));
      const exp = await C.consultaDireta(Object.assign({ nome: 'expedicao_do_galpao', entrada: {} }, base));
      assert.strictEqual(exp.resultado.agora.esperando_conferencia.pedidos, 1); assert.strictEqual(exp.resultado.agora.sem_etiqueta.pedidos, 1);
      /* a que erra diz o motivo (o histórico fora do ar não vira total zerado) */
      const res = await C.consultaDireta(Object.assign({ nome: 'resumo_periodo', entrada: { de: '2026-12-01', ate: '2026-12-21' } }, base));
      assert.strictEqual(res.ok, false); assert.ok(/Supabase não configurado/.test(res.erro) && res.resultado === undefined); assert.strictEqual(consultasAoHistorico, 1);
      /* desconhecida, e a vetada por quem chama */
      const desc = await C.consultaDireta(Object.assign({ nome: 'apagar_tudo', entrada: {} }, base));
      assert.strictEqual(desc.ok, false); assert.ok(desc.consultas.includes('resumo_periodo') && desc.consultas.includes('estoque_atual'));
      const vet = await C.consultaDireta(Object.assign({ nome: 'estoque_atual', entrada: { skus: ['A'] }, sem: ['estoque_atual'] }, base));
      assert.strictEqual(vet.ok, false); assert.ok(!vet.consultas.includes('estoque_atual'), 'a consulta vetada (a que vai ao Bling) rodou ou foi oferecida');
      /* sem os olhos da loja: só as de venda */
      const semOlhos = await C.consultaDireta({ hoje: '2026-12-23', nome: 'expedicao_do_galpao', entrada: {}, consultarHistorico: base.consultarHistorico, olhos: null });
      assert.strictEqual(semOlhos.ok, false);
      /* entrada torta não derruba */
      assert.strictEqual((await C.consultaDireta(Object.assign({ nome: 'calendario_comercial', entrada: 'texto' }, base))).ok, false);

      /* pela ROTA: só admin; não precisa da chave da API, não conta pergunta e não chama o modelo */
      let chamouModelo = 0;
      const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-adm';
      const antesApi = process.env[C.ENV_CHAVE]; delete process.env[C.ENV_CHAVE];
      try {
        const rota = C.criar({ empresa: 'good', caminho: '/x/chat-analise', json: (r, st, o) => { r._json = [st, o]; }, validarSessao: () => null, ehAdmin: () => false,
          lerChaveAdmin: (req) => (req.headers || {})['x-admin-key'] || null, CACHE_DIR: dirG, readJson, writeJson, olhos: { MANIFEST_FILE: olhos.MANIFEST_FILE, CONFERIDOS_FILE: olhos.CONFERIDOS_FILE },
          consultarHistorico: async () => ({ ok: false, erro: 'fora' }), fetch: async () => { chamouModelo++; throw new Error('não era pra chamar'); } });
        const ir = async (headers, body) => { const r = {}; await rota({ method: 'POST', headers, body }, r, new URL('http://x/x/chat-analise')); return r._json; };
        assert.strictEqual((await ir({}, { consulta: 'calendario_comercial', entrada: { de: '2026-12-20', ate: '2026-12-26' } }))[0], 404, 'a consulta direta respondeu sem a chave de admin');
        const ok = await ir({ 'x-admin-key': 'chave-adm' }, { consulta: 'expedicao_do_galpao', entrada: {} });
        assert.strictEqual(ok[0], 200); assert.strictEqual(ok[1].ok, true); assert.strictEqual(ok[1].resultado.agora.sem_etiqueta.pedidos, 1);
        const vetada = await ir({ 'x-admin-key': 'chave-adm' }, { consulta: 'estoque_atual', entrada: { skus: ['A'] }, sem: ['estoque_atual'] });
        assert.strictEqual(vetada[1].ok, false);
        assert.strictEqual(chamouModelo, 0);
        assert.ok(!fs.existsSync(path.join(dirG, '_chat-analise-uso.json')), 'a consulta direta contou como pergunta paga');
      } finally { if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes; if (antesApi !== undefined) process.env[C.ENV_CHAVE] = antesApi; }

      /* a saúde: só estado, campo a campo; a peça que quebra diz que não deu pra ler */
      let rodandoMagalu = false, fimMagalu = null, mlQuebrado = true; const contasLidas = [], vigiasLidas = [];
      const S = CONS.criarSaude({
        /* 25 avisos de 429 no dia, e o porteiro só guarda os 20 últimos na lista (Codex #1515): o total é o dos contadores */
        ritmo: () => ({ _interno: { contaCanonica: (n) => (n === 'amb' ? 'ambtotal' : n === 'girassol' ? 'girassol' : null), estado: (id) => { contasLidas.push(id); return { ok: true, conta: id, dia: '2026-12-23', usadas_no_dia: 120, teto_dia_operacao: 9000, teto_dia_fundo: 3000, pausa_s: 0, pausa_fundo_s: 30, degrau: 1,
          por_servico: { 'girassol.f1': { permitidas: 100, negadas: 1, avisos_429: 18, nome: 'girassol.f1' }, 'girassol.f3': { permitidas: 5, negadas: 0, avisos_429: 7, nome: 'girassol.f3' } },
          ultimos_429: Array.from({ length: 20 }, (_, i) => ({ em: 'h' + i, servico: 's' + i, fichas_no_segundo: 3 })), avisos_429_com_porteiro_folgado: 2, avisos_429_sem_ficha: 4 }; } } }),
        canario: () => ({ temAlerta: () => true, lerEstado: () => ({ verificadoEm: 'v', modulos: { good: { nome: 'GOOD', estado: 'quebrado', em: 'e', erro: 'request to https://bling/x?k=SEGREDO failed' } } }) }),
        magalu: () => ({ _interno: { nfRodando: () => rodandoMagalu, nfLerEstado: () => ({ origem: 'cron', inicio: 'i', fim: fimMagalu, resultado: [{ empresa: 'good', ok: false, erro: 'sem resposta', prazo: true, link: 'https://x/zip?k=SEGREDO' }] }) } }),
        mlFull: () => { if (mlQuebrado) throw new Error('módulo não carregou'); return { _interno: { _empresaCanonica: (n) => (n === 'ambtotal' ? 'amb' : n), _lerVigia: (n) => { vigiasLidas.push(n); return n === 'amb' ? { coberto_ate: '2026-12-20', cobrir_desde: '2026-12-21' } : {}; } } }; },
        processoDesde: () => 'desde',
      });
      const s = await S([{ id: 'girassol' }]);
      assert.strictEqual(s.processo_no_ar_desde, 'desde');
      const pg = s.porteiro_do_bling.por_empresa.girassol;
      assert.strictEqual(pg.avisos_429_hoje, 25, 'o total de 429 do dia saiu do tamanho da lista dos últimos (que para em 20)');
      assert.deepStrictEqual(pg.ultimo_429, { em: 'h19', servico: 's19' });
      assert.deepStrictEqual(Object.assign({}, pg, { por_servico_hoje: null }), { dia: '2026-12-23', chamadas_no_dia: 120, teto_dia_operacao: 9000, teto_dia_fundo: 3000, em_pausa_s: 0, fundo_em_pausa_s: 30, degrau: 1, registro_da_pausa: null,
        por_servico_hoje: null, avisos_429_hoje: 25, ultimo_429: { em: 'h19', servico: 's19' }, avisos_429_com_porteiro_folgado: 2, avisos_429_sem_como_classificar: 4 });
      assert.strictEqual(pg.por_servico_hoje['girassol.f3'].avisos_429, 7);
      /* sem contador por serviço: com 429 na lista o total é "sem dado"; sem nenhum, zero */
      {
        const base = { ok: true, dia: 'd', usadas_no_dia: 1, pausa_s: 0, pausa_fundo_s: 0, degrau: 0 };
        const px = async (est) => (await CONS.criarSaude({ ritmo: () => ({ _interno: { estado: () => Object.assign({}, base, est) } }), canario: () => ({ temAlerta: () => false, lerEstado: () => ({}) }), magalu: () => ({ _interno: { nfLerEstado: () => null } }), mlFull: () => ({ _interno: { _lerVigia: () => ({}) } }) })([{ id: 'x' }])).porteiro_do_bling.por_empresa.x, com = async (est) => (await px(est)).avisos_429_hoje;
        /* 28/12 (Codex A152): o registro da pausa no disco aparece quando não grava, e quando não abriu ao iniciar */
        const reg = async (disco) => (await px({ disco })).registro_da_pausa; assert.deepStrictEqual([await reg({ ok: true, ao_iniciar: null }), await reg({ ok: false, erro: 'ENOSPC', ao_iniciar: 'x' }), await reg({ ok: true, ao_iniciar: 'o registro não abriu' }), await reg(undefined)], ['ok', 'não grava (ENOSPC)', 'o registro não abriu', null]);
        assert.strictEqual(await com({ por_servico: {}, ultimos_429: [{ em: 'a', servico: 's' }] }), null, 'sem contador e com 429 na lista, o total virou número');
        assert.strictEqual(await com({ por_servico: {}, ultimos_429: [] }), 0);
        assert.strictEqual(await com({ por_servico: { a: { avisos_429: 0 } }, ultimos_429: [] }), 0);
      }
      /* a rodada do Magalu sem fim: "em andamento" só se o processo de agora a está rodando */
      assert.strictEqual(s.notas_do_magalu_full.em_andamento, false); assert.strictEqual(s.notas_do_magalu_full.interrompida_pelo_reinicio, true, 'a rodada que o reinício cortou saiu como "em andamento"');
      rodandoMagalu = true; { const x = (await S([])).notas_do_magalu_full; assert.strictEqual(x.em_andamento, true); assert.strictEqual(x.interrompida_pelo_reinicio, false); }
      fimMagalu = 'f'; { const x = (await S([])).notas_do_magalu_full; assert.strictEqual(x.em_andamento, false); assert.strictEqual(x.interrompida_pelo_reinicio, false); }
      fimMagalu = null; rodandoMagalu = false;
      /* a conta do porteiro e o nome do motor do Full: cada um pelo nome que ELE usa */
      mlQuebrado = false; contasLidas.length = 0;
      const s2 = await S([{ id: 'girassol' }, { id: 'ambtotal' }]);
      assert.deepStrictEqual(contasLidas, ['girassol', 'ambtotal']);
      assert.deepStrictEqual(vigiasLidas, ['girassol', 'amb'], 'a vigia da AMBTotal foi lida pelo id do contrato (o motor do Full guarda como `amb`)');
      assert.deepStrictEqual(s2.vigia_do_ml_full.por_empresa, { girassol: { coberto_ate: null, cobrir_desde: null, tentada_ate: null, ultima_serie: null, xml_com_problema: null, ultimo_lote: null }, ambtotal: { coberto_ate: '2026-12-20', cobrir_desde: '2026-12-21', tentada_ate: null, ultima_serie: null, xml_com_problema: null, ultimo_lote: null } });
      mlQuebrado = true;
      assert.deepStrictEqual(s.canario_dos_tokens.modulos, [{ id: 'good', nome: 'GOOD', estado: 'quebrado', em: 'e' }]); assert.strictEqual(s.canario_dos_tokens.tem_alerta, true);
      assert.deepStrictEqual(s.notas_do_magalu_full.por_empresa, [{ empresa: 'good', ok: false, vazio: null, passou_do_prazo: true, notas_que_nao_da_pra_ler: 0, erro: 'sem resposta' }]);
      assert.strictEqual(s.vigia_do_ml_full.disponivel, false); assert.ok(/módulo não carregou/.test(s.vigia_do_ml_full.motivo));
      assert.ok(!JSON.stringify(s).includes('SEGREDO'), 'a saúde levou texto de erro ou link que carrega chave');
      /* as peças de verdade do processo respondem no formato esperado (sem rede, sem disco próprio) */
      const real = await CONS.criarSaude()([{ id: 'girassol' }]);
      assert.ok(real.porteiro_do_bling.por_empresa && 'chamadas_no_dia' in real.porteiro_do_bling.por_empresa.girassol, 'o porteiro do Bling de verdade não respondeu o estado: ' + JSON.stringify(real.porteiro_do_bling).slice(0, 200));
      assert.ok(Array.isArray(real.canario_dos_tokens.modulos), JSON.stringify(real.canario_dos_tokens).slice(0, 200));
      assert.ok(real.vigia_do_ml_full.por_empresa && 'coberto_ate' in real.vigia_do_ml_full.por_empresa.girassol && real.vigia_do_ml_full.por_empresa.girassol.xml_com_problema === 0 && real.vigia_do_ml_full.por_empresa.girassol.ultima_serie === null, JSON.stringify(real.vigia_do_ml_full).slice(0, 300));
      assert.ok(real.notas_do_magalu_full.disponivel === false || typeof real.notas_do_magalu_full.em_andamento === 'boolean', 'a rodada do Magalu de verdade não disse se está rodando: ' + JSON.stringify(real.notas_do_magalu_full).slice(0, 200));
    }

    console.log = _log; console.warn = _warn; console.error = _err;
    console.log('✓ conector de leitura: desligado sem senha, descoberta, tela da senha com freio, crachás, MCP só de leitura, consultas e saúde');
  } catch (e) {
    console.log = _log; console.warn = _warn; console.error = _err;
    console.error('✗ FALHOU:', e && e.stack || e);
    process.exitCode = 1;
  } finally {
    clearTimeout(relogio);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    /* as peças de verdade da saúde (magalu-oauth, ml-full) armam as agendas delas ao carregar: o teste sai por conta própria */
    process.exit(process.exitCode || 0);
  }
})();
