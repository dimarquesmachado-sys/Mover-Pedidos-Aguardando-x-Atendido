'use strict';
/* 18/12/2026 — O APP DO MAGALU POR EMPRESA (NORTE-2026-11, item C — "e se amanhã a GOOD fechar?").
   O Mover tinha UM app do Magalu (o da conta da GOOD) pras três empresas. Cada empresa pode ter o dela agora
   (`<EMPRESA>_MAGALU_CLIENT_ID/SECRET`), e o que NÃO pode acontecer é a troca derrubar quem já está conectado: o refresh só
   vale no app que o emitiu. Exerce o handler de produção (magalu-oauth.tratar e getAccessToken), com o Magalu de mentira:
     1. a conexão ANTIGA (sem a marca do app) segue renovando pelo compartilhado — mesmo com o app próprio já configurado;
     2. conectar manda ao consentimento com o app DA empresa (ou o compartilhado, se ela não tem);
     3. o callback troca o code com o MESMO app e grava qual app emitiu (o client_id, nunca o segredo);
     4. a renovação usa o app que emitiu; sem as envs dele, ou com o app trocado, erro claro (nunca o compartilhado calado);
     5. o /magalu/status diz, por empresa, qual app ela usa e o que falta pra passar pro próprio — sem segredo na resposta. */
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-app-'));
for (const n of Object.keys(process.env)) if (/_MAGALU_CLIENT_(ID|SECRET|UUID)$/.test(n)) delete process.env[n];
Object.assign(process.env, { ADMIN_KEY: 'chave-do-teste', MAGALU_CLIENT_ID: 'cid-compartilhado', MAGALU_CLIENT_SECRET: 'segredo-compartilhado-123',
  MAGALU_DATA_DIR: dir, MAGALU_NF_DIR: path.join(dir, 'nf'), EMPRESAS: 'girassol,good,amb',
  GIRASSOL_MAGALU_CLIENT_ID: 'cid-girassol', GIRASSOL_MAGALU_CLIENT_SECRET: 'segredo-girassol-456',
  AMB_MAGALU_CLIENT_ID: 'cid-amb', AMB_MAGALU_CLIENT_SECRET: 'segredo-amb-789' });
const magalu = require('../magalu-oauth');

function chamar(metodo, caminho) {
  return new Promise((ok, erro) => {
    const req = new EventEmitter(); req.method = metodo; req.headers = {}; req.url = caminho;
    const res = { _s: 0, _h: {}, _b: '', setHeader(k, v) { this._h[k] = v; }, writeHead(s, h) { this._s = s; Object.assign(this._h, h || {}); }, end(b) { this._b = String(b == null ? '' : b); ok(this); } };
    magalu.tratar(req, res, new URL('http://x' + caminho)).then((tratou) => { if (!tratou) erro(new Error('ninguém tratou ' + caminho)); }, erro);
    setImmediate(() => req.emit('end'));
  });
}
/* o Magalu de mentira: guarda com QUAL app cada troca foi feita */
const trocas = [];
const _fetch = global.fetch;
global.fetch = async (url, o) => {
  const corpo = String((o && o.body) || '');
  const campo = (k) => { try { return JSON.parse(corpo)[k]; } catch (e) { return new URLSearchParams(corpo).get(k); } };
  trocas.push({ client_id: campo('client_id'), client_secret: campo('client_secret'), grant: campo('grant_type') });
  return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'acesso-' + trocas.length, refresh_token: 'refresh-' + trocas.length, expires_in: 7200 }) };
};
const arq = (emp) => path.join(dir, emp + '.json');
const gravar = (emp, o) => fs.writeFileSync(arq(emp), JSON.stringify(o));
const ultima = () => trocas[trocas.length - 1];

(async () => {
  try {
    /* 1) conexão ANTIGA da AMB (sem `app`): renova pelo compartilhado, mesmo com o app próprio da AMB configurado */
    gravar('amb', { empresa: 'amb', refresh_token: 'refresh-antigo', access_token: null, access_exp: 0 });
    await magalu.getAccessToken('amb');
    assert.strictEqual(ultima().client_id, 'cid-compartilhado', 'a conexão antiga foi emitida pelo app compartilhado: o refresh TEM que ser por ele (senão a AMB cai)');
    assert.strictEqual(ultima().grant, 'refresh_token');

    /* 2) conectar: o app da empresa (Girassol tem o dela; a GOOD não tem → compartilhado) */
    let r = await chamar('GET', '/magalu/conectar?empresa=girassol');
    assert.ok(r._s === 302 && /client_id=cid-girassol/.test(r._h.Location), 'a Girassol vai ao consentimento com o app DELA — ' + r._h.Location);
    r = await chamar('GET', '/magalu/conectar?empresa=good');
    assert.ok(r._s === 302 && /client_id=cid-compartilhado/.test(r._h.Location), 'sem app próprio, o compartilhado (como era)');

    /* 3) o callback troca o code com o MESMO app e grava qual app emitiu */
    r = await chamar('GET', '/magalu/callback?code=codigo-da-girassol&state=girassol');
    assert.strictEqual(r._s, 200, 'o callback conecta a Girassol: ' + r._b.slice(0, 160));
    assert.strictEqual(ultima().client_id, 'cid-girassol', 'o code é trocado com o app que o emitiu');
    const salvo = JSON.parse(fs.readFileSync(arq('girassol'), 'utf8'));
    assert.strictEqual(salvo.app, 'proprio', 'a conexão diz que veio do app próprio');
    assert.strictEqual(salvo.app_client_id, 'cid-girassol', 'e qual (o client_id, que não é segredo)');
    assert.ok(!JSON.stringify(salvo).includes('segredo-girassol-456'), 'o segredo do app não vai pro arquivo da conexão');

    /* 4) a renovação usa o app que emitiu — e sem ele, erro claro */
    gravar('girassol', Object.assign(salvo, { access_exp: 0 }));
    await magalu.getAccessToken('girassol');
    assert.ok(ultima().client_id === 'cid-girassol' && ultima().client_secret === 'segredo-girassol-456', 'o refresh da Girassol é pelo app DELA');
    gravar('girassol', Object.assign(salvo, { access_exp: 0 }));
    const guardado = process.env.GIRASSOL_MAGALU_CLIENT_SECRET;
    delete process.env.GIRASSOL_MAGALU_CLIENT_SECRET;
    const n = trocas.length;
    await assert.rejects(() => magalu.getAccessToken('girassol'), /app PRÓPRIO dela, mas GIRASSOL_MAGALU_CLIENT_ID \/ GIRASSOL_MAGALU_CLIENT_SECRET sumiram/,
      'sem as envs do app que emitiu, erro claro — nunca renovar calado com o compartilhado');
    assert.strictEqual(trocas.length, n, 'e nada foi mandado ao Magalu');
    process.env.GIRASSOL_MAGALU_CLIENT_SECRET = guardado;
    process.env.GIRASSOL_MAGALU_CLIENT_ID = 'cid-girassol-NOVO';
    await assert.rejects(() => magalu.getAccessToken('girassol'), /OUTRO app próprio/, 'app próprio trocado: reconectar, não renovar com o novo');
    process.env.GIRASSOL_MAGALU_CLIENT_ID = 'cid-girassol';

    /* 5) o status: qual app cada uma usa e o que falta — sem segredo */
    gravar('good', { empresa: 'good', refresh_token: 'refresh-good' });
    r = await chamar('GET', '/magalu/status');
    const st = JSON.parse(r._b).empresas;
    assert.ok(st.girassol.app === 'proprio' && !st.girassol.aviso, 'a Girassol no app dela, sem aviso — ' + JSON.stringify(st.girassol));
    assert.ok(st.amb.app === 'compartilhado' && st.amb.app_proprio_configurado === true && /reconecte em \/magalu\/conectar\?empresa=amb/.test(st.amb.aviso),
      'a AMB com o app próprio configurado e a conexão ainda do compartilhado: o status manda reconectar — ' + JSON.stringify(st.amb));
    assert.ok(st.good.app === 'compartilhado' && /GOOD_MAGALU_CLIENT_ID/.test(st.good.aviso), 'a GOOD no compartilhado, dizendo o nome da env — ' + JSON.stringify(st.good));
    assert.ok(!/segredo-/.test(r._b), 'nenhum segredo na resposta do status');
  } finally { global.fetch = _fetch; }

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — cada empresa pode ter o app do Magalu dela: a conexão antiga segue no compartilhado, a nova é do app próprio e o refresh usa sempre quem emitiu');
  process.exit(0);   /* o módulo da Magalu agenda o cron das NFs ao carregar */
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
