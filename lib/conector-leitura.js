'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CONECTOR DE LEITURA (23/12/2026) — o Claude lê o que é nosso, sem editar nada. As três empresas (e a próxima).

   O pedido do dono, depois de eu pedir print do dashboard pela enésima vez: "Nao é melhor criar um acesso ao dashboard
   checkout etc tudo nosso só com visao sem edição? Assim vc acessa e nao fica me pedindo." … "As env var vc nao vai
   conseguir ler certo? As 3 d uma vez" (as três frentes: dashboard, checkout e saúde das rotinas).

   O QUE É: um servidor MCP (o mesmo tipo de conector que o Jodda tem), no endereço `/conector-leitura/mcp`. O dono liga
   uma vez no Claude (Configurações → Conectores → conector personalizado) e as conversas passam a consultar sozinhas.

   A REGRA QUE DEFINE A PEÇA — SÓ LEITURA, E NENHUM SEGREDO.
     · As consultas são as de `lib/conector-leitura-consultas.js`: as MESMAS do chat de análise do dashboard (o mesmo
       agregado da tela, as contas feitas em código), a fila do galpão, as notas travadas e a saúde das rotinas. Não
       existe consulta que grava, move pedido, emite nota, dispara rotina — nem a que vai ao Bling (a cota é da conta).
     · Variável de ambiente NÃO tem consulta: o conector não lê nem devolve env, chave, senha ou token. E tudo que sai
       daqui passa pela rede da saída (`lib/http/saida-sem-segredo`), como toda resposta do serviço.
     · Nada de cliente: as consultas do chat já não devolvem nome, CPF, endereço nem número de pedido.

   QUEM ENTRA — a senha NUNCA passa pela conversa.
     A variável CONECTOR_LEITURA_SENHA (16+ caracteres; separada da ADMIN_KEY) é digitada pelo dono NUMA TELA DESTE
     SERVIÇO, aberta pelo Claude na hora de ligar o conector (OAuth 2.1 com PKCE). O Claude recebe um crachá que só serve
     aqui e só pras consultas de leitura; a ADMIN_KEY nunca sai do processo. Trocar a senha no Render derruba TODOS os
     crachás na hora (é como se revoga). Sem a variável — ou com ela curta — o conector nasce DESLIGADO: 404 em tudo.
     · O botão ON/OFF do admin no checkout (lib/conector-leitura-chave) desliga na hora, sem mexer no Render: OFF = 404 em
       tudo. Os crachás não são apagados — religou, volta a valer.
     · A tela de senha tem freio: 5 erros em 15 minutos fecham a porta pra todo mundo até a janela passar.
     · O Claude só é mandado de volta pra `claude.ai` / `claude.com` (os dois endereços de retorno dele) — nenhum outro.
     · O crachá de acesso vale 1 hora e é renovado sozinho; o de renovação vale 60 dias e é trocado a cada uso (guardado
       em disco só como resumo — o arquivo não tem crachá nenhum dentro).

   O CAMINHO DO PROTOCOLO (o que o Claude exige — https://claude.com/docs/connectors/building/authentication):
     · sem crachá, `/conector-leitura/mcp` responde 401 com `WWW-Authenticate` apontando o documento do recurso;
     · `/.well-known/oauth-protected-resource[/conector-leitura/mcp]` e `/.well-known/oauth-authorization-server`;
     · `/conector-leitura/registrar` (o Claude se registra sozinho), `/conector-leitura/autorizar` (a tela da senha) e
       `/conector-leitura/token` (formulário, como a RFC 6749 manda).
     ⚠ O cabeçalho do 401 começa por `Bearer realm=…` de propósito: a rede da saída cobre "Bearer " seguido de 16+
       caracteres de token, e `Bearer resource_metadata=…` virava asterisco (o Claude não achava o documento).

   ENVS: CONECTOR_LEITURA_SENHA (liga), CONECTOR_LEITURA_URL (o endereço público; no Render vale o RENDER_EXTERNAL_URL),
         CONECTOR_LEITURA_DIR (onde fica o arquivo dos crachás de renovação; padrão /data/conector-leitura).
   ───────────────────────────────────────────────────────────────────────────── */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('./escrita-atomica');

const CAMINHO = '/conector-leitura';
const CAMINHO_MCP = CAMINHO + '/mcp';
const WK_RECURSO = '/.well-known/oauth-protected-resource';
const WK_SERVIDOR = '/.well-known/oauth-authorization-server';
const ENV_SENHA = 'CONECTOR_LEITURA_SENHA';
const SENHA_MIN = 16;
/* os dois endereços de retorno do Claude (o segundo é o que a documentação avisa que pode passar a valer) */
const RETORNOS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
const ESCOPO = 'leitura';
const ACESSO_MS = 60 * 60000;
const RENOVACAO_MS = 60 * 86400000;
const TROCA_TOLERANCIA_MS = 60000;      /* o crachá de renovação já trocado ainda vale 1 min: duas renovações coladas não derrubam o conector */
const CODIGO_MS = 2 * 60000;
const MAX_CODIGOS = 20, MAX_RENOVACOES = 40;
const FREIO = { erros: 5, janelaMs: 15 * 60000 };
const MAX_CORPO = 64 * 1024;
const MAX_RESPOSTA = 400 * 1024;        /* a resposta de UMA consulta, em caracteres */
const TETO_CONSULTAS = { n: 40, janelaMs: 60000 };
const VERSOES_MCP = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function criar(o) {
  o = o || {};
  const env = o.env || process.env;
  const agora = () => (typeof o.agora === 'function' ? o.agora() : Date.now());
  const DIR = () => o.dir || env.CONECTOR_LEITURA_DIR || '/data/conector-leitura';
  const ARQ = () => path.join(DIR(), 'renovacoes.json');
  const liberarTokens = typeof o.liberarTokens === 'function' ? o.liberarTokens : (r) => r;
  const registrarSegredo = typeof o.registrarSegredo === 'function' ? o.registrarSegredo : () => {};
  const consultas = o.consultas;   /* { catalogo(), executar(nome, argumentos) } — lib/conector-leitura-consultas */

  const senha = () => String(env[ENV_SENHA] || '');
  /* 23/12 — a chave ON/OFF do admin (lib/conector-leitura-chave, o botão do checkout): desligada, é como sem a senha */
  const chaveLigada = () => (typeof o.chaveLigada === 'function' ? o.chaveLigada() === true : true);
  const ligado = () => senha().length >= SENHA_MIN && chaveLigada();
  /* a marca da senha: o que amarra crachá e arquivo à senha de AGORA (trocou a senha, nada do que existia vale) */
  const marca = () => crypto.createHmac('sha256', senha()).update('conector-leitura/marca').digest('hex').slice(0, 24);
  const chaveAcesso = () => crypto.createHmac('sha256', senha()).update('conector-leitura/acesso').digest();

  const codigos = new Map();     /* código → { exp, cliente, retorno, desafio } */
  let errosDeSenha = [];         /* os instantes dos erros na tela da senha */
  let chamadas = [];             /* os instantes das consultas */

  /* ── o endereço público ── */
  function base(req) {
    const fixo = String(env.CONECTOR_LEITURA_URL || env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
    if (fixo) return fixo;
    const h = (req && req.headers) || {};
    const proto = String(h['x-forwarded-proto'] || 'http').split(',')[0].trim() || 'http';
    return proto + '://' + String(h.host || 'localhost');
  }

  /* ── respostas ── */
  const SEM_CACHE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };
  function json(res, code, corpo, extra) {
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, SEM_CACHE, extra || {}));
    res.end(JSON.stringify(corpo));
    return true;
  }
  function lerCorpo(req) {
    return new Promise((resolve, reject) => {
      if (req && req.body !== undefined && typeof req.on !== 'function') { resolve(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)); return; }
      let tam = 0; const partes = [];
      req.on('data', (c) => { tam += c.length; if (tam > MAX_CORPO) { reject(new Error('corpo grande demais')); try { req.destroy(); } catch (e) {} return; } partes.push(Buffer.from(c)); });
      req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
      req.on('error', reject);
    });
  }
  /* o corpo do /token e da tela da senha vem como formulário (RFC 6749 §4.1.3); JSON também é aceito */
  function campos(texto, tipo) {
    const out = {};
    if (/json/i.test(String(tipo || ''))) { try { const j = JSON.parse(texto || '{}'); if (j && typeof j === 'object') for (const k of Object.keys(j)) out[k] = String(j[k] == null ? '' : j[k]); } catch (e) {} return out; }
    for (const [k, v] of new URLSearchParams(texto || '')) out[k] = v;
    return out;
  }

  /* ── os crachás ── */
  function novoAcesso() {
    const exp = agora() + ACESSO_MS;
    const miolo = exp.toString(36) + '.' + b64u(crypto.randomBytes(18));
    const assin = b64u(crypto.createHmac('sha256', chaveAcesso()).update(miolo).digest());
    return 'mvl_' + miolo + '.' + assin;
  }
  function acessoVale(token) {
    const m = /^mvl_([0-9a-z]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(token || ''));
    if (!m || !ligado()) return false;
    const miolo = m[1] + '.' + m[2];
    const esperado = b64u(crypto.createHmac('sha256', chaveAcesso()).update(miolo).digest());
    if (!igual(esperado, m[3])) return false;
    const exp = parseInt(m[1], 36);
    return Number.isFinite(exp) && exp > agora();
  }
  /* o arquivo dos crachás de renovação: { marca, r: { <resumo>: { exp, trocado? } } }. Ilegível ou de outra senha = vazio
     (o Claude pede pro dono ligar de novo — nunca um crachá velho volta a valer) */
  let memoria = null;   /* o que vale quando o disco não grava: o conector segue até o processo reiniciar */
  function lerRenovacoes() {
    let j = memoria;
    if (!j) { try { j = JSON.parse(fs.readFileSync(ARQ(), 'utf8')); } catch (e) { j = null; } }
    if (!j || typeof j !== 'object' || j.marca !== marca() || !j.r || typeof j.r !== 'object') return { marca: marca(), r: {} };
    const t = agora();
    for (const k of Object.keys(j.r)) { const x = j.r[k]; if (!x || !(x.exp > t) || (x.trocado && t - x.trocado > TROCA_TOLERANCIA_MS)) delete j.r[k]; }
    return j;
  }
  function gravarRenovacoes(j) {
    const chaves = Object.keys(j.r).sort((a, b) => j.r[a].exp - j.r[b].exp);
    for (const k of chaves.slice(0, Math.max(0, chaves.length - MAX_RENOVACOES))) delete j.r[k];
    try { gravarAtomico(ARQ(), JSON.stringify(j), { modo: 0o600 }); memoria = null; }
    catch (e) { memoria = j; console.error('[conector-leitura] não consegui gravar o arquivo das renovações (' + String((e && e.code) || (e && e.message) || e).slice(0, 80) + ') — os crachás valem até o serviço reiniciar'); }
  }
  function emitir(antigo) {
    const j = lerRenovacoes();
    if (antigo && j.r[antigo]) j.r[antigo].trocado = j.r[antigo].trocado || agora();
    const renovacao = 'mvr_' + b64u(crypto.randomBytes(32));
    j.r[sha(renovacao)] = { exp: agora() + RENOVACAO_MS };
    gravarRenovacoes(j);
    const acesso = novoAcesso();
    registrarSegredo(acesso, 'conector de leitura › crachá de acesso');
    registrarSegredo(renovacao, 'conector de leitura › crachá de renovação');
    return { access_token: acesso, token_type: 'Bearer', expires_in: Math.floor(ACESSO_MS / 1000), refresh_token: renovacao, scope: ESCOPO };
  }

  /* ── descoberta ── */
  function docRecurso(req) {
    return { resource: base(req) + CAMINHO_MCP, authorization_servers: [base(req)], scopes_supported: [ESCOPO], bearer_methods_supported: ['header'], resource_name: 'Mover — leitura' };
  }
  function docServidor(req) {
    const b = base(req);
    return { issuer: b, authorization_endpoint: b + CAMINHO + '/autorizar', token_endpoint: b + CAMINHO + '/token', registration_endpoint: b + CAMINHO + '/registrar',
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'], scopes_supported: [ESCOPO] };
  }

  /* ── o registro do Claude (RFC 7591). Não guarda nada: o que protege é a lista FECHADA de endereços de retorno ── */
  async function registrar(req, res) {
    let j = null;
    try { j = JSON.parse(await lerCorpo(req) || '{}'); } catch (e) { j = null; }
    const uris = j && Array.isArray(j.redirect_uris) ? j.redirect_uris.map(String) : [];
    if (!uris.length || !uris.every((u) => RETORNOS.includes(u))) return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'este conector só devolve o Claude para claude.ai' });
    return json(res, 201, { client_id: 'claude-' + b64u(crypto.randomBytes(9)), client_id_issued_at: Math.floor(agora() / 1000), redirect_uris: uris,
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_name: String((j && j.client_name) || 'Claude').slice(0, 60) });
  }

  /* ── a tela da senha ── */
  function pedidoValido(p) {
    if (p.response_type !== 'code') return 'o pedido não é de autorização (response_type)';
    if (!RETORNOS.includes(String(p.redirect_uri || ''))) return 'o endereço de retorno não é o do Claude';
    if (!p.client_id || String(p.client_id).length > 200) return 'falta quem está pedindo (client_id)';
    if (String(p.code_challenge_method || '') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(String(p.code_challenge || ''))) return 'falta a prova do pedido (PKCE S256)';
    if (String(p.state || '').length > 2000) return 'pedido grande demais';
    return null;
  }
  const freado = () => { const t = agora(); errosDeSenha = errosDeSenha.filter((x) => t - x < FREIO.janelaMs); return errosDeSenha.length >= FREIO.erros; };
  function tela(res, code, p, aviso) {
    const oculto = ['response_type', 'client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource']
      .map((k) => (p[k] != null ? '<input type="hidden" name="' + k + '" value="' + esc(p[k]) + '">' : '')).join('');
    let destino = '';
    try { destino = new URL(String(p.redirect_uri || '')).hostname; } catch (e) { destino = ''; }
    const corpo = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mover — conector de leitura</title>' +
      '<style>body{font:15px/1.45 system-ui,sans-serif;margin:0;padding:14px;background:#f4f5f7;color:#1c2330}main{max-width:420px;margin:0 auto;background:#fff;border:1px solid #d8dce3;border-radius:8px;padding:14px}' +
      'h1{font-size:17px;margin:0 0 6px}p{margin:0 0 8px}ul{margin:0 0 10px;padding-left:18px}label{display:block;font-weight:600;margin:0 0 4px}' +
      'input[type=password]{width:100%;box-sizing:border-box;font:inherit;padding:7px 8px;border:1px solid #aab2bf;border-radius:6px}' +
      'button{font:inherit;font-weight:600;margin-top:10px;padding:6px 14px;border:0;border-radius:6px;background:#1f6feb;color:#fff}.aviso{color:#b42318;font-weight:600}.fim{color:#5b6472;font-size:13px;margin-top:10px}</style></head><body><main>' +
      '<h1>🔎 Mover — conector de leitura</h1><p>O Claude está pedindo pra <b>consultar</b> o que é nosso, das três empresas:</p>' +
      '<ul><li>os números do dashboard de vendas</li><li>a fila do galpão e as notas travadas</li><li>a saúde das rotinas</li></ul>' +
      '<p><b>Só leitura:</b> não grava, não move pedido, não emite nota, não lê senha nem variável do Render.</p>' +
      (aviso ? '<p class="aviso">' + esc(aviso) + '</p>' : '') +
      '<form method="post" action="' + CAMINHO + '/autorizar">' + oculto +
      '<label for="s">Senha do conector</label><input id="s" type="password" name="senha" autocomplete="current-password" required autofocus>' +
      '<button type="submit">Liberar a leitura</button></form>' +
      '<p class="fim">É o valor da variável ' + ENV_SENHA + ' do Render. Depois de liberar, você volta para <b>' + esc(destino) + '</b>.</p></main></body></html>';
    res.writeHead(code, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://claude.ai https://claude.com; frame-ancestors 'none'" }, SEM_CACHE));
    res.end(corpo);
    return true;
  }
  async function autorizar(req, res, urlObj) {
    if (req.method === 'GET') {
      const p = {}; for (const [k, v] of urlObj.searchParams) p[k] = v;
      const erro = pedidoValido(p);
      if (erro) return json(res, 400, { error: 'invalid_request', error_description: erro });
      return tela(res, 200, p, freado() ? 'Muitas senhas erradas. A porta abre de novo em alguns minutos.' : null);
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'use GET ou POST' }, { Allow: 'GET, POST' });
    let p;
    try { p = campos(await lerCorpo(req), req.headers && req.headers['content-type']); } catch (e) { return json(res, 400, { error: 'invalid_request' }); }
    const erro = pedidoValido(p);
    if (erro) return json(res, 400, { error: 'invalid_request', error_description: erro });
    const informada = String(p.senha || ''); delete p.senha;
    /* o freio vem ANTES de conferir: com a porta fechada, nem a senha certa entra (senão o freio não freava o palpite) */
    if (freado()) return tela(res, 429, p, 'Muitas senhas erradas. A porta abre de novo em alguns minutos.');
    if (!igual(sha(informada), sha(senha()))) {
      errosDeSenha.push(agora());
      console.warn('[conector-leitura] senha errada na tela de autorização (' + errosDeSenha.length + ' de ' + FREIO.erros + ' na janela)');
      return tela(res, 401, p, 'Senha errada.');
    }
    const t = agora();
    for (const [k, v] of codigos) if (!(v.exp > t)) codigos.delete(k);
    while (codigos.size >= MAX_CODIGOS) codigos.delete(codigos.keys().next().value);
    const codigo = b64u(crypto.randomBytes(32));
    codigos.set(codigo, { exp: t + CODIGO_MS, cliente: String(p.client_id), retorno: String(p.redirect_uri), desafio: String(p.code_challenge) });
    const volta = new URL(String(p.redirect_uri));
    volta.searchParams.set('code', codigo);
    if (p.state != null && p.state !== '') volta.searchParams.set('state', String(p.state));
    console.log('[conector-leitura] leitura liberada pelo dono — o Claude volta para ' + volta.hostname);
    res.writeHead(302, Object.assign({ Location: volta.toString() }, SEM_CACHE));
    res.end();
    return true;
  }

  /* ── a troca do código (e a renovação) pelo crachá ── */
  async function token(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: 'invalid_request' }, { Allow: 'POST' });
    let p;
    try { p = campos(await lerCorpo(req), req.headers && req.headers['content-type']); } catch (e) { return json(res, 400, { error: 'invalid_request' }); }
    if (p.grant_type === 'authorization_code') {
      const c = codigos.get(String(p.code || ''));
      codigos.delete(String(p.code || ''));   /* um código vale UMA tentativa */
      const desafio = p.code_verifier ? b64u(crypto.createHash('sha256').update(String(p.code_verifier)).digest()) : '';
      if (!c || !(c.exp > agora()) || c.cliente !== String(p.client_id || '') || c.retorno !== String(p.redirect_uri || '') || !igual(desafio, c.desafio)) return json(res, 400, { error: 'invalid_grant' });
      return json(liberarTokens(res), 200, emitir(null));
    }
    if (p.grant_type === 'refresh_token') {
      const k = sha(String(p.refresh_token || ''));
      if (!lerRenovacoes().r[k]) return json(res, 400, { error: 'invalid_grant' });
      return json(liberarTokens(res), 200, emitir(k));
    }
    return json(res, 400, { error: 'unsupported_grant_type' });
  }

  /* ── o MCP ── */
  function naoAutorizado(req, res) {
    /* `realm` na frente: ver o ⚠ do cabeçalho deste arquivo */
    return json(res, 401, { error: 'unauthorized' }, { 'WWW-Authenticate': 'Bearer realm="mover", resource_metadata="' + base(req) + WK_RECURSO + CAMINHO_MCP + '"' });
  }
  const erroRpc = (id, code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });
  async function umaMensagem(m) {
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return erroRpc(m && m.id, -32600, 'pedido inválido');
    const ehAviso = m.id === undefined || m.id === null;
    if (m.method.startsWith('notifications/')) return null;
    if (ehAviso) return null;
    const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
    if (m.method === 'initialize') {
      const pedida = String((m.params && m.params.protocolVersion) || '');
      return ok({ protocolVersion: VERSOES_MCP.includes(pedida) ? pedida : VERSOES_MCP[0], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'mover-leitura', title: 'Mover — leitura', version: String(o.versao || '1') },
        instructions: 'Conector SÓ DE LEITURA do sistema das empresas (Magazine Girassol, GOOD Import, AMBTotal): os números do dashboard de vendas, a fila do galpão, as notas travadas e a saúde das rotinas. Chame `empresas` pra ver os ids. Toda resposta traz `avisos`/`leia`: considere-os ao explicar um número. "Sem dado" nunca é zero. Não existe consulta de escrita nem de senha/variável.' });
    }
    if (m.method === 'ping') return ok({});
    if (m.method === 'tools/list') return ok({ tools: consultas.catalogo().map((f) => ({ name: f.name, description: f.description, inputSchema: f.inputSchema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } })) });
    if (m.method === 'tools/call') {
      const nome = String((m.params && m.params.name) || '');
      const args = (m.params && m.params.arguments && typeof m.params.arguments === 'object') ? m.params.arguments : {};
      if (!consultas.catalogo().some((f) => f.name === nome)) return erroRpc(m.id, -32602, 'consulta desconhecida: ' + nome.slice(0, 60));
      const t = agora(); chamadas = chamadas.filter((x) => t - x < TETO_CONSULTAS.janelaMs);
      const texto = (obj, falhou) => ok({ content: [{ type: 'text', text: JSON.stringify(obj) }], isError: !!falhou });
      if (chamadas.length >= TETO_CONSULTAS.n) return texto({ ok: false, erro: 'muitas consultas em 1 minuto (teto de ' + TETO_CONSULTAS.n + ') — espere um pouco e tente de novo' }, true);
      chamadas.push(t);
      let r;
      try { r = await consultas.executar(nome, args); } catch (e) { r = { ok: false, erro: String((e && e.message) || e).slice(0, 300) }; }
      if (!r || typeof r !== 'object') r = { ok: false, erro: 'a consulta não respondeu' };
      if (JSON.stringify(r).length > MAX_RESPOSTA) return texto({ ok: false, erro: 'a resposta passou do tamanho que o conector entrega — peça um período menor ou menos itens (top)' }, true);
      return texto(r, r.ok === false);
    }
    return erroRpc(m.id, -32601, 'método desconhecido');
  }
  async function mcp(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: 'use POST' }, { Allow: 'POST' });
    const m = /^Bearer\s+(\S+)$/i.exec(String((req.headers && req.headers.authorization) || ''));
    if (!m || !acessoVale(m[1])) return naoAutorizado(req, res);
    let corpo;
    try { corpo = JSON.parse(await lerCorpo(req) || 'null'); } catch (e) { return json(res, 400, erroRpc(null, -32700, 'não entendi o pedido')); }
    if (Array.isArray(corpo)) {
      if (!corpo.length || corpo.length > 20) return json(res, 400, erroRpc(null, -32600, 'pedido inválido'));
      const out = [];
      for (const x of corpo) { const r = await umaMensagem(x); if (r) out.push(r); }
      if (!out.length) { res.writeHead(202, SEM_CACHE); res.end(); return true; }
      return json(res, 200, out);
    }
    const r = await umaMensagem(corpo);
    if (!r) { res.writeHead(202, SEM_CACHE); res.end(); return true; }
    return json(res, 200, r);
  }

  /* ── a porta ── devolve true quando tratou; false = não é comigo (ou o conector está desligado: 404 de quem chama) */
  let avisouCurta = false;
  async function tratar(req, res, urlObj) {
    const p = urlObj.pathname;
    const meu = p === CAMINHO || p.startsWith(CAMINHO + '/') || p === WK_RECURSO || p.startsWith(WK_RECURSO + '/') || p === WK_SERVIDOR || p.startsWith(WK_SERVIDOR + '/');
    if (!meu) return false;
    if (!ligado()) {
      if (senha() && senha().length < SENHA_MIN && !avisouCurta) { avisouCurta = true; console.warn('[conector-leitura] DESLIGADO: a variável ' + ENV_SENHA + ' tem menos de ' + SENHA_MIN + ' caracteres'); }
      return false;
    }
    if (p === WK_RECURSO || p === WK_RECURSO + CAMINHO_MCP) return req.method === 'GET' ? json(res, 200, docRecurso(req)) : json(res, 405, { error: 'use GET' }, { Allow: 'GET' });
    if (p === WK_SERVIDOR || p === WK_SERVIDOR + CAMINHO || p === WK_SERVIDOR + CAMINHO_MCP) return req.method === 'GET' ? json(res, 200, docServidor(req)) : json(res, 405, { error: 'use GET' }, { Allow: 'GET' });
    if (p === CAMINHO_MCP) return mcp(req, res);
    if (p === CAMINHO + '/registrar') return req.method === 'POST' ? registrar(req, res) : json(res, 405, { error: 'use POST' }, { Allow: 'POST' });
    if (p === CAMINHO + '/autorizar') return autorizar(req, res, urlObj);
    if (p === CAMINHO + '/token') return token(req, res);
    return false;
  }

  return { tratar, ligado, _interno: { novoAcesso, acessoVale, lerRenovacoes, codigos, ARQ, marca, base, freado } };
}

/* ── o conector DESTE serviço: as peças de verdade, montadas uma vez (o index.js só chama `doServico().tratar`) ── */
let _doServico = null;
function doServico() {
  if (_doServico) return _doServico;
  const http = require('http');
  const CONS = require('./conector-leitura-consultas');
  const rede = require('./http/saida-sem-segredo');
  /* as empresas ATIVAS (o contrato + EMPRESAS/SKIP_EMPRESAS), com o prefixo do checkout de cada uma */
  const empresas = () => {
    let reg = null;
    try { reg = require('./empresas/registro').carregar({ servico: 'mover-pedidos' }); } catch (e) { reg = null; }
    const out = [];
    for (const id of require('./empresas').listaCanonica()) {
      let prefixo = null, ficha = null;
      /* o prefixo do checkout sai do MESMO lugar que as rotas dele (lib/checkout/config-empresa › `modulo`) — vale pra
         empresa que só existe no contrato; a que não declara `checkout` fica de fora */
      try { if (reg && reg.temCapacidade(id, 'checkout') === true) prefixo = '/' + require('./checkout/config-empresa').configCheckout(id, { registro: reg }).modulo; } catch (e) { prefixo = null; }
      try { ficha = reg ? reg.obter(id) : null; } catch (e) { ficha = null; }
      if (prefixo) out.push({ id, nome: (ficha && ficha.nome) || id, prefixo, aliases: (ficha && ficha.aliases) || [] });
    }
    return out;
  };
  /* o pedido por dentro: ao PRÓPRIO processo (127.0.0.1), com a chave de admin só no cabeçalho. Nunca sai da máquina. */
  const chamar = (metodo, caminho, corpo, prazoMs) => new Promise((resolve) => {
    const chave = String(process.env.ADMIN_KEY || '');
    if (!chave) { resolve({ status: 0, corpo: { erro: 'o serviço está sem a chave de admin: as consultas das empresas não estão disponíveis' } }); return; }
    const dados = corpo == null ? null : Buffer.from(JSON.stringify(corpo));
    const req = http.request({ host: '127.0.0.1', port: Number(process.env.PORT) || 3000, method: metodo, path: caminho,
      headers: Object.assign({ 'x-admin-key': chave, Accept: 'application/json' }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}) }, (r) => {
      const partes = []; let tam = 0;
      r.on('data', (c) => { tam += c.length; if (tam > 8 * 1024 * 1024) { req.destroy(new Error('resposta grande demais')); return; } partes.push(c); });
      r.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch (e) { j = null; } resolve({ status: r.statusCode, corpo: j }); });
    });
    req.setTimeout(prazoMs || CONS.PRAZO_MS, () => req.destroy(new Error('a loja não respondeu a tempo')));
    req.on('error', (e) => resolve({ status: 0, corpo: { erro: String((e && e.message) || e).slice(0, 120) } }));
    if (dados) req.write(dados);
    req.end();
  });
  _doServico = criar({ consultas: CONS.criar({ empresas, chamar, saude: CONS.criarSaude() }), liberarTokens: rede.liberarTokens, registrarSegredo: rede.registrar,
    chaveLigada: () => require('./conector-leitura-chave').ler().ligado });
  return _doServico;
}

module.exports = { criar, doServico, CAMINHO, CAMINHO_MCP, WK_RECURSO, WK_SERVIDOR, ENV_SENHA, SENHA_MIN, RETORNOS, ESCOPO, ACESSO_MS, RENOVACAO_MS, TROCA_TOLERANCIA_MS, CODIGO_MS, FREIO, TETO_CONSULTAS, MAX_RESPOSTA, VERSOES_MCP };
