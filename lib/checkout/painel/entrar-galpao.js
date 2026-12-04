'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/painel/entrar-galpao.js — A TELA DE ENTRAR DAS TELAS DO GALPÃO (03/12/2026)

   O dono: "será q tem como eles entrarem direto pela tela do mapeamento ou tem sempre q vir pelo checkout offline? como
   funciona isso". Antes, quem abria o link do 📍 Mapeamento (ou dos 🏷️ Endereços, do ✅ Aprovar) sem estar logado via
   só o texto "Sessão necessária. Faça login." — o login ficava no checkout. Agora o portão de sessão
   (lib/checkout/portao-sessao) responde esta página: o mesmo nome e a mesma senha do checkout (GET <prefixo>/operadores e
   POST <prefixo>/login, as rotas que o painel já usa — públicas), e entrou, a página recarrega e abre a tela pedida.
   Nada de dado aqui: só a marca da empresa e o nome da tela. O estoquista pode deixar o Mapeamento como atalho no celular.

   04/12 — O OLHO DA SENHA. O dono: "Qdo digita a senha nao tem como ver nem aquele olho. Fica só *****" (pra logar no
   Mapeamento). Agora tem o olho dentro do campo, à direita: toca e a senha aparece; toca de novo e volta a esconder. O
   cursor fica no campo (o teclado não fecha). Com a senha à mostra o teclado do celular não põe maiúscula nem corrige
   a palavra (senão a senha mudaria sozinha). O olho é do tipo "button": tocar nele não manda o formulário.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* o olho (mostrar) e o olho riscado (esconder) — desenho, sem emoji: igual em todo celular */
const OLHO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_RISCADO = OLHO.replace('</svg>', '<path d="M4 4l16 16"/></svg>');

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* o = { prefixo: '/girassol-backup-offline', tela: '📍 Mapeamento de Estoque', empresa: 'Girassol' } → o HTML */
function renderizar(o) {
  const prefixo = String((o && o.prefixo) || '');
  if (!/^\/[a-z0-9-]+$/.test(prefixo)) throw new Error('entrar-galpao: prefixo inválido');
  const tela = String((o && o.tela) || 'Galpão'), empresa = String((o && o.empresa) || '');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Entrar · ' + esc(tela.replace(/^\S+\s/, '')) + (empresa ? ' · ' + esc(empresa) : '') + '</title><style>' +
    ':root{--noite:#0b1020;--carta:#141b2e;--linha:#273149;--texto:#e8ecf5;--calmo:#8d9ab8;--girassol:#f2b33d;--difere:#ff6b6b;--campo:#0b1020;--campo-borda:#6c7ba3}' +
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:flex-start;justify-content:center;background:var(--noite);color:var(--texto);' +
    "font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,sans-serif;padding:48px 16px}" +
    '.caixa{width:100%;max-width:380px;background:var(--carta);border:1px solid var(--linha);border-radius:14px;padding:22px 20px}' +
    '.emp{font-size:13px;font-weight:700;color:var(--calmo);text-transform:uppercase;letter-spacing:.04em}' +
    'h1{margin:2px 0 4px;font-size:22px;line-height:1.25}.sub{margin:0 0 16px;font-size:14px;color:var(--calmo)}' +
    'label{display:flex;flex-direction:column;gap:4px;margin-bottom:12px;font-size:13px;color:var(--calmo)}' +
    'select,input{font:inherit;font-size:17px;color:var(--texto);background:var(--campo);border:1px solid var(--campo-borda);border-radius:8px;padding:11px 12px;width:100%}' +
    'button{width:100%;margin-top:4px;padding:12px;border:0;border-radius:10px;background:var(--girassol);color:#1b1404;font:inherit;font-size:17px;font-weight:800;cursor:pointer}' +
    'button[disabled]{opacity:.6}.msg{min-height:1.5em;margin:10px 0 0;font-size:14px;color:var(--difere)}' +
    /* o campo da senha com o olho por cima, à direita (o texto não passa por baixo dele) */
    '.lb{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}.lb label{margin:0}.cs{position:relative}.cs input{padding-right:50px}' +
    '.olho{position:absolute;top:1px;right:1px;bottom:1px;width:46px;margin:0;padding:0;border-radius:0 7px 7px 0;background:transparent;color:var(--calmo);display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}' +
    '.olho:focus-visible{outline:2px solid var(--girassol);outline-offset:-2px}' +
    '</style></head><body><main class="caixa">' +
    (empresa ? '<div class="emp">' + esc(empresa) + '</div>' : '') +
    '<h1>' + esc(tela) + '</h1><p class="sub">Entre com o seu nome e a sua senha — os mesmos do checkout.</p>' +
    '<form id="f"><label>Nome<select id="nome" required></select></label>' +
    '<div class="lb"><label for="senha">Senha</label><div class="cs"><input id="senha" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required>' +
    '<button type="button" class="olho" id="olho" aria-label="Mostrar a senha" aria-pressed="false" title="Mostrar a senha">' + OLHO + '</button></div></div>' +
    '<button type="submit" id="entrar">Entrar</button><p id="msg" class="msg" role="alert"></p></form></main>' +
    '<script>' + script(prefixo) + '</script></body></html>';
}

/* a página: os nomes do checkout; o último que entrou neste aparelho já vem escolhido (o painel guarda no mesmo lugar) */
function script(prefixo) {
  return '(function(){' +
    'var P=' + JSON.stringify(prefixo) + ',$=function(i){return document.getElementById(i)};' +
    'var OLHO=' + JSON.stringify(OLHO) + ',RISCADO=' + JSON.stringify(OLHO_RISCADO) + ';' +
    /* o olho: mostra/esconde a senha; o cursor volta pro campo */
    '$("olho").addEventListener("click",function(){var s=$("senha"),b=$("olho"),ver=s.type==="password";' +
      's.type=ver?"text":"password";b.innerHTML=ver?RISCADO:OLHO;' +
      'b.setAttribute("aria-pressed",ver?"true":"false");b.setAttribute("aria-label",ver?"Esconder a senha":"Mostrar a senha");b.title=ver?"Esconder a senha":"Mostrar a senha";' +
      's.focus()});' +
    'function lembrar(k,v){try{localStorage.setItem(k,v)}catch(e){}}' +
    'function lido(k){try{return localStorage.getItem(k)||""}catch(e){return ""}}' +
    'fetch(P+"/operadores",{credentials:"same-origin",cache:"no-store"}).then(function(r){return r.json()}).then(function(d){' +
      'var ns=(d&&d.operadores)||[];' +
      'if(!d||!d.login_ativo||!ns.length){$("msg").textContent="Operadores não configurados — avise o admin";$("entrar").disabled=true;return}' +
      '$("nome").innerHTML=ns.map(function(n){var e=String(n).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]});return "<option value=\\""+e+"\\">"+e+"</option>"}).join("");' +
      'var u=lido("gbkp_op");if(u&&ns.indexOf(u)>=0)$("nome").value=u;$("senha").focus();' +
    '}).catch(function(){$("msg").textContent="Não consegui falar com o servidor — confira a internet e recarregue a página"});' +
    '$("f").addEventListener("submit",function(ev){ev.preventDefault();var nome=$("nome").value,senha=$("senha").value;' +
      '$("msg").textContent="";$("entrar").disabled=true;' +
      'fetch(P+"/login",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({nome:nome,senha:senha})})' +
      '.then(function(r){return r.json()}).then(function(j){' +
        /* entrou: o painel do checkout fica sabendo também (ele guarda quem entrou neste aparelho) — e a tela pedida abre */
        'if(j&&j.ok){lembrar("gbkp_op",j.nome||nome);lembrar("gbkp_logado","1");location.reload();return}' +
        '$("msg").textContent=(j&&j.erro)||"nome ou senha inválidos";$("entrar").disabled=false;$("senha").select();' +
      '}).catch(function(){$("msg").textContent="Não consegui falar com o servidor — tente de novo";$("entrar").disabled=false});' +
    '});' +
  '})();';
}

module.exports = { renderizar };
