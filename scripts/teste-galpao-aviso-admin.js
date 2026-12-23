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
  /* o dono (22/12): "Faz todos ir pra magazine@magazinegirassol.com.br" — de qualquer empresa, sem variável nenhuma; e NÃO vai
     pro e-mail do estoque (<TAG>_EMAIL_DEST), mesmo que ele exista */
  delete process.env.TST_EMAIL_ADMIN; process.env.TST_EMAIL_DEST = 'estoque@x';
  assert.strictEqual(A.DESTINO_PADRAO, 'magazine@magazinegirassol.com.br');
  let r;
  for (const tag of ['TST', 'OUTRA']) {
    r = await A.criar({ tag, email, enviar }).avisar({ assunto: 'pedido', texto: 'lucas pediu' });
    assert.deepStrictEqual([r, idos.pop()[1].to], [{ ok: true, via: 'enviado' }, 'magazine@magazinegirassol.com.br'], tag + ': vai pro e-mail do admin');
  }
  /* o destino que vem vazio de quem monta a peça: não envia, e diz */
  r = await A.criar({ tag: 'TST', email, enviar, destino: () => '' }).avisar({ assunto: 'a', texto: 't' });
  assert.deepStrictEqual([r, idos.length], [{ ok: false, via: 'sem_destino', erro: 'falta o e-mail que recebe o aviso' }, 0], 'sem destino: dito, nada enviado');
  /* com a env só do admin: ela vale na frente */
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
  delete process.env.TST_EMAIL_ADMIN; delete process.env.TST_EMAIL_DEST;
  console.log('✓ galpao-aviso-admin: o e-mail do WMS pro admin');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
