'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/painel/entrar-galpao.js — A TELA DE ENTRAR DAS TELAS DO GALPÃO (03/12/2026)

   O dono: "será q tem como eles entrarem direto pela tela do mapeamento ou tem sempre q vir pelo checkout offline? como
   funciona isso". Antes, quem abria o link do 📍 Mapeamento (ou dos 🏷️ Endereços, do ✅ Aprovar) sem estar logado via
   só o texto "Sessão necessária. Faça login." — o login ficava no checkout. Agora o portão de sessão
   (lib/checkout/portao-sessao) responde esta página: o mesmo nome e a mesma senha do checkout (GET <prefixo>/operadores e
   POST <prefixo>/login, as rotas que o painel já usa — públicas), e entrou, a página recarrega e abre a tela pedida.
   Nada de dado aqui: só a marca da empresa e o nome da tela. O estoquista pode deixar o Mapeamento como atalho no celular.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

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
    '</style></head><body><main class="caixa">' +
    (empresa ? '<div class="emp">' + esc(empresa) + '</div>' : '') +
    '<h1>' + esc(tela) + '</h1><p class="sub">Entre com o seu nome e a sua senha — os mesmos do checkout.</p>' +
    '<form id="f"><label>Nome<select id="nome" required></select></label>' +
    '<label>Senha<input id="senha" type="password" autocomplete="current-password" required></label>' +
    '<button type="submit" id="entrar">Entrar</button><p id="msg" class="msg" role="alert"></p></form></main>' +
    '<script>' + script(prefixo) + '</script></body></html>';
}

/* a página: os nomes do checkout; o último que entrou neste aparelho já vem escolhido (o painel guarda no mesmo lugar) */
function script(prefixo) {
  return '(function(){' +
    'var P=' + JSON.stringify(prefixo) + ',$=function(i){return document.getElementById(i)};' +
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
