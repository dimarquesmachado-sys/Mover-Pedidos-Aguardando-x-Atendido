'use strict';
/* O OLHO DA SENHA NA TELA DE ENTRAR DO CHECKOUT (04/12/2026). O dono: "Qdo digita a senha nao tem como ver nem aquele olho.
   Fica só *****" — a tela de entrar do 📍 Mapeamento ganhou o olho (lib/checkout/painel/entrar-galpao); esta é a outra porta
   do mesmo login, a do Checkout Offline (o modelo do painel, peça das três empresas). O código DE PRODUÇÃO roda aqui:
   A. o campo: dentro de uma caixa com o olho à direita; o olho é do tipo "button" (tocar nele não entra) e chama verSenha;
      o campo sem maiúscula nem corretor (com a senha à mostra, o teclado não muda as letras)
   B. o estilo: o olho por cima do campo, à direita, transparente, sem o clarão do toque; o texto não passa por baixo dele;
      o espaço até o botão Entrar é o de antes (11 px na caixa, o campo sem margem)
   C. o toque, nas funções olhoSenha/verSenha: mostra (o olho riscado, o nome muda, o cursor volta pro campo); de novo,
      esconde; e a tela de entrar (mostrarLogin) abre SEMPRE com a senha escondida, mesmo se ficou à mostra antes de sair
   D. as três empresas servem a mesma peça (o campo e as funções uma vez em cada) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');

/* ── A ── o campo */
const campo = /      <div class="loginsenha">(<input [^>]*\/>)(<button [^>]*>)(<svg [^\n]*?<\/svg>)<\/button><\/div>\n/.exec(tela);
assert.ok(campo, 'o campo da senha não está dentro da caixa com o olho');
assert.strictEqual(campo[1], '<input class="loginfld" id="loginSenha" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="senha" onkeydown="if(event.key===\'Enter\')fazerLogin()" />',
  'o campo: senha escondida, sem maiúscula nem corretor, e o Enter continua entrando');
assert.strictEqual(campo[2], '<button type="button" class="loginolho" id="loginOlho" onclick="verSenha()" aria-label="Mostrar a senha" aria-pressed="false" title="Mostrar a senha">',
  'o olho: do tipo button (não entra), chama verSenha, com nome pra quem usa leitor de tela');
assert.ok(/aria-hidden="true"/.test(campo[3]) && /<circle /.test(campo[3]) && !/M4 4l16 16/.test(campo[3]), 'o olho começa aberto (a senha está escondida)');

/* ── B ── o estilo */
const regra = (sel) => { const m = new RegExp('\\n  ' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(tela) || new RegExp('\\}' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(tela); return m ? m[1] : ''; };
const ol = regra('.loginolho');
for (const d of ['position:absolute', 'top:1px', 'right:1px', 'bottom:1px', 'width:42px', 'margin:0', 'padding:0', 'border:0', 'background:transparent', 'cursor:pointer', '-webkit-tap-highlight-color:transparent'])
  assert.ok(ol.split(';').includes(d), 'o olho: falta ' + d + ' (' + ol + ')');
assert.deepStrictEqual([regra('.loginsenha'), regra('.loginsenha .loginfld')], ['position:relative;margin-bottom:11px', 'margin-bottom:0;padding-right:46px'],
  'a caixa segura o olho e o espaço até o Entrar; o texto da senha não passa por baixo do olho');

/* ── C ── o toque e a tela de entrar, nas funções de produção */
const j0 = tela.indexOf("const _OLHO = '"), j1 = tela.indexOf('\nasync function fazerLogin(){');
assert.ok(j0 > 0 && j1 > j0, 'não achei as funções do olho antes do fazerLogin');
const ml = /\nfunction mostrarLogin\(nomes\)\{\n[\s\S]*?\n\}\n/.exec(tela);
assert.ok(ml, 'não achei a função mostrarLogin no painel');
const montar = () => {
  const el = {};
  const novo = (id, extra) => (el[id] = Object.assign({ id, value: '', textContent: '', innerHTML: '', style: {}, attrs: {}, title: '', focos: 0,
    focus() { this.focos++; }, setAttribute(k, v) { this.attrs[k] = String(v); }, classList: { remove() {}, add() {} } }, extra || {}));
  novo('loginSenha', { type: 'password' }); novo('loginOlho', { innerHTML: campo[3] }); novo('loginNome'); novo('loginSub'); novo('loginForm'); novo('loginErr'); novo('loginback');
  const tempos = [];
  const f = new Function('$', 'esc', 'setTimeout', tela.slice(j0, j1) + ml[0] + 'return { verSenha, olhoSenha, mostrarLogin };');
  const fx = f((id) => { if (!(id in el)) throw new Error('id inesperado: ' + id); return el[id]; }, (s) => String(s), (fn) => tempos.push(fn));
  return { el, fx, tempos };
};
{ const t = montar(), s = t.el.loginSenha, b = t.el.loginOlho;
  s.value = 'Girassol2026x';
  t.fx.verSenha();
  assert.deepStrictEqual([s.type, b.attrs['aria-pressed'], b.attrs['aria-label'], b.title, /<path d="M4 4l16 16"\/><\/svg>$/.test(b.innerHTML), s.focos, s.value],
    ['text', 'true', 'Esconder a senha', 'Esconder a senha', true, 1, 'Girassol2026x'], '1º toque: a senha aparece (a mesma), o olho fica riscado, o cursor volta pro campo');
  t.fx.verSenha();
  assert.deepStrictEqual([s.type, b.attrs['aria-pressed'], b.attrs['aria-label'], b.title, /M4 4l16 16/.test(b.innerHTML), /<circle /.test(b.innerHTML), s.focos],
    ['password', 'false', 'Mostrar a senha', 'Mostrar a senha', false, true, 2], '2º toque: esconde, e o olho volta');
  t.fx.verSenha();
  assert.strictEqual(s.type, 'text', 'mostra de novo');
  t.fx.mostrarLogin(['Lucas']);
  assert.deepStrictEqual([s.type, b.attrs['aria-pressed'], b.attrs['aria-label'], /M4 4l16 16/.test(b.innerHTML), s.value],
    ['password', 'false', 'Mostrar a senha', false, ''], 'a tela de entrar abre com a senha escondida, mesmo se ficou à mostra antes (sair e entrar de novo)'); }

/* ── D ── as três empresas */
{ const P = require('../lib/checkout/painel/painel-galpao');
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const h = P.renderizar(require(path.join(raiz, pasta, 'painel-marca.js')));
    assert.deepStrictEqual([h.split('id="loginOlho" onclick="verSenha()"').length - 1, h.split('function verSenha(){').length - 1, h.split('function olhoSenha(ver){').length - 1, h.split("olhoSenha(false);\n  $('loginback').classList.remove('hide');").length - 1], [1, 1, 1, 1], pasta);
  } }

console.log('✓ teste-painel-login-olho: na tela de entrar do Checkout Offline, o olho mostra e esconde a senha (nas três empresas)');
