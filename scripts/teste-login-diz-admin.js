'use strict';
/* 29/12 — A TELA DO CHECKOUT APRENDE QUEM É ADMIN NO LOGIN. Antes o /operadores dizia a qualquer visitante quem era admin; agora só com a
   sessão. O fazerLogin de PRODUÇÃO (lib/checkout/painel/painel-galpao.html) roda aqui: o admin que acaba de entrar vê os botões dele sem
   recarregar a página, o estoquista não vê, e quem entra depois de um admin na mesma tela não herda nada. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
const pega = (ini, fim) => { const i = html.indexOf(ini), j = html.indexOf(fim, i); assert.ok(i > 0 && j > i && html.indexOf(ini, i + 1) < 0, ini); return html.slice(i, j); };
const codigo = pega('async function fazerLogin(){', 'function aplicarLogado(){') + pega('function souAdmin(){', '\n');
const guarda = {}, els = { loginNome: { value: 'Diego' }, loginSenha: { value: 'x', select() {} }, loginErr: { textContent: '' } }, passos = [];
const window = { ADMINS: [] };
let resposta;
const { fazerLogin, souAdmin } = new Function('$', 'postJson', 'localStorage', 'window', 'aplicarLogado', 'checarNFTravadas', 'toast', 'setTimeout', 'carregarLista', 'opAtual',
  codigo + '; return { fazerLogin, souAdmin };')((id) => els[id], async () => resposta, { setItem: (k, v) => { guarda[k] = v; } }, window,
  () => passos.push('tela:' + souAdmin()), () => passos.push('notas'), () => {}, () => {}, () => {}, () => guarda.gbkp_op || '');
(async () => {
  const entra = async (r) => { resposta = r; passos.length = 0; await fazerLogin(); return [souAdmin(), passos.slice()]; };
  assert.deepStrictEqual(await entra({ ok: true, nome: 'Diego', admin: true }), [true, ['tela:true', 'notas']], 'o admin: já admin quando a tela abre, e as notas travadas lidas na hora');
  assert.deepStrictEqual(await entra({ ok: true, nome: 'Lucas', admin: false }), [false, ['tela:false', 'notas']], 'quem entra depois do admin não herda');
  await entra({ ok: true, nome: 'Diego', admin: true });
  assert.deepStrictEqual(await entra({ ok: true, nome: 'Diego', admin: false }), [false, ['tela:false', 'notas']], 'quem deixou de ser admin não segue admin na mesma tela');
  for (const admin of [undefined, 'true', 1]) assert.strictEqual((await entra({ ok: true, nome: 'Ana', admin }))[0], false, 'só o true do servidor: ' + admin);
  guarda.gbkp_op = 'Diego'; window.ADMINS = [];
  assert.deepStrictEqual([await entra({ ok: false, erro: 'nome ou senha inválidos' }), els.loginErr.textContent], [[false, []], 'nome ou senha inválidos'], 'a senha errada não entra');
  console.log('ok — quem é admin vem na resposta do login');
})().catch((e) => { console.error(e); process.exit(1); });
