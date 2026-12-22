'use strict';
/* scripts/teste-galpao-aviso-admin.js — o e-mail do WMS pro admin (lib/checkout/galpao-aviso-admin, 22/12/2026).
   O dono: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin." Roda a peça de produção com o envio de mentira:
   pra onde vai (a env <TAG>_EMAIL_ADMIN — NUNCA o e-mail do estoque), o que falta dito pelo nome da variável, e a falha que
   não vaza o texto do servidor de e-mail. */
const assert = require('assert');
const A = require('../lib/checkout/galpao-aviso-admin');

(async () => {
  const idos = [];
  const email = () => ({ SMTP_HOST: 'smtp.x', SMTP_PORT: 465, EMAIL_USER: 'conta@x', EMAIL_PASS: 'segredo-da-conta', EMAIL_DEST: 'estoque@x' });
  const enviar = (e) => async (m) => { idos.push([e.EMAIL_USER, m]); };
  assert.throws(() => A.criar({}), /falta a tag/);
  /* sem o e-mail do admin: não vai — e NÃO cai no e-mail do estoque (o aviso iria pra quem pediu) */
  delete process.env.TST_EMAIL_ADMIN;
  let r = await A.criar({ tag: 'TST', email, enviar }).avisar({ assunto: 'a', texto: 't' });
  assert.deepStrictEqual([r, idos.length], [{ ok: false, via: 'sem_destino', erro: 'falta o e-mail do admin: crie a env TST_EMAIL_ADMIN no Render' }, 0], 'sem a env do admin: dito, nada enviado');
  /* com a env: vai pra ela, pela conta da empresa */
  process.env.TST_EMAIL_ADMIN = ' dono@x ';
  r = await A.criar({ tag: 'TST', email, enviar }).avisar({ assunto: 'pedido pra remover a NF 013', texto: 'lucas pediu' });
  assert.deepStrictEqual([r, idos], [{ ok: true, via: 'enviado' }, [['conta@x', { to: 'dono@x', subject: 'pedido pra remover a NF 013', text: 'lucas pediu' }]]], 'enviado pro admin');
  /* a conta que envia sem configurar: dito pelo nome das variáveis */
  for (const falta of ['SMTP_HOST', 'EMAIL_USER', 'EMAIL_PASS']) {
    r = await A.criar({ tag: 'TST', email: () => Object.assign(email(), { [falta]: '' }), enviar }).avisar({ assunto: 'a', texto: 't' });
    assert.deepStrictEqual([r.ok, r.via, r.erro], [false, 'email_nao_configurado', 'a conta que envia não está configurada: faltam TST_SMTP_HOST / TST_EMAIL_USER / TST_EMAIL_PASS no Render'], 'sem ' + falta);
  }
  r = await A.criar({ tag: 'TST', email: null, enviar }).avisar({ assunto: 'a', texto: 't' });
  assert.strictEqual(r.via, 'email_nao_configurado', 'sem a peça do e-mail');
  assert.strictEqual(idos.length, 1, 'nada enviado sem a conta');
  /* o envio que falha, e o que não volta: dito, sem o texto do servidor (pode trazer a conta) — nunca lança */
  r = await A.criar({ tag: 'TST', email, enviar: () => async () => { throw new Error('535 auth failed conta@x segredo-da-conta'); } }).avisar({ assunto: 'a', texto: 't' });
  assert.deepStrictEqual(r, { ok: false, via: 'falhou', erro: 'o e-mail pro admin não saiu' });
  assert.ok(!JSON.stringify(r).includes('segredo') && !JSON.stringify(r).includes('conta@x'), 'a falha não leva a conta nem a senha');
  r = await A.criar({ tag: 'TST', email, enviar: () => () => new Promise(() => {}), prazoMs: 20 }).avisar({ assunto: 'a', texto: 't' });
  assert.deepStrictEqual(r, { ok: false, via: 'falhou', erro: 'o e-mail pro admin não saiu' }, 'o servidor de e-mail que não responde: passa do prazo e diz');
  delete process.env.TST_EMAIL_ADMIN;
  console.log('✓ galpao-aviso-admin: o e-mail do WMS pro admin');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
