'use strict';
/* 17/12/2026 — DUAS RESPOSTAS DO MAGALU QUE LEVAVAM PEDAÇO DE CREDENCIAL (achadas lendo o código na auditoria dos segredos):
   1) /magalu/callback é PÚBLICA (o Magalu redireciona pra ela). Quando a troca do `code` não traz refresh_token, a tela
      mostrava o corpo CRU da resposta do Magalu — e uma resposta com access_token e sem refresh_token cai exatamente aí.
      Agora o corpo passa pelo semSegredos (lib/http/sem-segredos) antes de ir pra tela;
   2) o POST do cookie do Bling (/magalu/nf-full/cookie) devolvia "trecho_ao_redor": 60 caracteres do PRÓPRIO cookie em
      volta do caractere inválido. Agora diz só em QUAL cookie (o nome) está o problema.
   O dono: "Jamais pode entregar a admin key ou outras senhas." Exerce o handler de produção (magalu-oauth.tratar). */
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-cb-'));
Object.assign(process.env, { ADMIN_KEY: 'chave-do-teste-magalu', MAGALU_CLIENT_ID: 'cid', MAGALU_CLIENT_SECRET: 'segredoDoApp123', MAGALU_DATA_DIR: dir, MAGALU_NF_DIR: path.join(dir, 'nf') });
const magalu = require('../magalu-oauth');

function chamar(metodo, caminho, corpo) {
  return new Promise((ok, erro) => {
    const req = new EventEmitter(); req.method = metodo; req.headers = {}; req.url = caminho;
    const res = { _s: 0, _h: {}, _b: '', setHeader(k, v) { this._h[k] = v; }, writeHead(s, h) { this._s = s; Object.assign(this._h, h || {}); }, end(b) { this._b = String(b == null ? '' : b); ok(this); } };
    magalu.tratar(req, res, new URL('http://x' + caminho)).then((tratou) => { if (!tratou) erro(new Error('ninguém tratou ' + caminho)); }, erro);
    setImmediate(() => { if (corpo != null) req.emit('data', Buffer.from(JSON.stringify(corpo))); req.emit('end'); });
  });
}

(async () => {
  /* 1) o callback: o Magalu responde 200 com access_token e SEM refresh_token */
  const _fetch = global.fetch;
  const TOKEN = 'eyJhbGciOi.TOKEN-DE-ACESSO-DO-MAGALU.assinatura';
  let pedido = null;
  global.fetch = async (url, o) => { pedido = { url: String(url), corpo: String((o && o.body) || '') }; return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: TOKEN, token_type: 'Bearer', expires_in: 7200, scope: 'x' }) }; };
  let r;
  try { r = await chamar('GET', '/magalu/callback?code=codigo-do-teste&state=amb'); } finally { global.fetch = _fetch; }
  assert.ok(pedido && /"code":"codigo-do-teste"/.test(pedido.corpo), 'o callback tinha que trocar o code no Magalu');
  assert.strictEqual(r._s, 502, 'sem refresh_token a conexão não vale: ' + r._s);
  assert.ok(/Falha ao obter token/.test(r._b) && /HTTP 200/.test(r._b), 'a tela diz que falhou: ' + r._b.slice(0, 200));
  assert.ok(!r._b.includes('TOKEN-DE-ACESSO-DO-MAGALU'), 'a tela PÚBLICA do callback mostrou o access_token que o Magalu devolveu');
  assert.ok(/access_token&quot;:&quot;\[oculto\]/.test(r._b) && /expires_in/.test(r._b), 'o resto do corpo continua lá pra diagnóstico, com o token oculto: ' + r._b.slice(r._b.indexOf('<pre'), r._b.indexOf('</pre>')));
  assert.ok(!fs.existsSync(path.join(dir, 'amb.json')), 'e nada foi gravado como conexão');

  /* 2) o cookie do Bling colado com um caractere inválido (o "…" de quem copiou do painel de cabeçalhos) */
  const cookie = 'PHPSESSID=abcdef0123456789abcdef; outro_cookie=valorSecreto…cortado; terceiro=3';
  r = await chamar('POST', '/magalu/nf-full/cookie?empresa=amb&k=chave-do-teste-magalu', { texto: 'Cookie: ' + cookie });
  const j = JSON.parse(r._b);
  assert.ok(r._s === 400 && j.ok === false && /CORTADO/.test(j.erro) && typeof j.posicao === 'number', 'cookie cortado é recusado dizendo por quê: ' + r._b);
  assert.strictEqual(j.cookie_com_problema, 'outro_cookie', 'diz em QUAL cookie está o problema (o nome)');
  assert.ok(!('trecho_ao_redor' in j) && !/abcdef0123456789|valorSecreto/.test(r._b), 'a resposta não leva pedaço do cookie: ' + r._b);
  /* sem a chave a rota nem existe */
  assert.strictEqual((await chamar('POST', '/magalu/nf-full/cookie?empresa=amb', { texto: 'Cookie: ' + cookie }))._s, 404);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — o callback do Magalu não mostra o token que veio no corpo, e o erro do cookie do Bling diz só o nome do cookie');
  process.exit(0);   /* o módulo da Magalu agenda o cron das NFs ao carregar — sem isto o processo não termina */
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
