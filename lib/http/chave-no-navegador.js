'use strict';
/* A CHAVE FICA NO NAVEGADOR — o servidor não a escreve na página (17/12/2026).

   As telas de admin abertas com `?k=` (o painel das notas do Magalu Full, o do TikTok) montavam os links e os botões NO
   SERVIDOR, já com a chave que veio na URL: `<a href="/magalu/nf-full/rodar?k=CHAVE">`. A página inteira — colada numa
   conversa, salva, ou lida por quem olhasse o HTML — levava a ADMIN_KEY junto. O dono: "Tem q ajustar essas
   configuracoes pra NUNCA LIBERAR A SENHA ADMIN KEY em nenhum acesso, teste, sonda, etc".

   Agora o servidor escreve o link SEM a chave, marcado com `data-chave`, e este script — que roda no navegador de quem
   abriu a tela — põe em cada link marcado a chave que já está na barra de endereço dele. A navegação continua igual; a
   chave nunca sai na resposta do servidor.

   - só link MARCADO recebe a chave (link pra fora — a tela de autorização do TikTok, do Magalu — nunca é marcado);
   - sem `?k=` na barra de endereço (entrou pela sessão, por exemplo) nada muda. */

const FUNCAO_K = "function k(){try{return new URLSearchParams(location.search).get('k')||''}catch(e){return ''}}";
const FUNCAO_COM_K = "function comK(u){var v=k();if(!v||/[?&]k=/.test(u))return u;return u+(u.indexOf('?')<0?'?':'&')+'k='+encodeURIComponent(v)}";

/* põe a chave da barra de endereço nos links marcados com data-chave (chame no FIM da página, depois dos links) */
function scriptDosLinks() {
  return '<script>(function(){' + FUNCAO_K + FUNCAO_COM_K
    + "var l=document.querySelectorAll('a[data-chave]');for(var i=0;i<l.length;i++){l[i].setAttribute('href',comK(l[i].getAttribute('href')))}"
    + '})();</script>';
}

/* leva pra `caminho` depois de `ms` (o lugar do <meta http-equiv="refresh">, que precisava da chave escrita na página).
   `caminho` é um caminho DESTE servidor, escrito por quem programa — nunca texto vindo da requisição. */
function scriptDeIrPara(caminho, ms) {
  const destino = String(caminho || '/');
  if (!/^\/[A-Za-z0-9_\-./?=&]*$/.test(destino) || destino.indexOf('//') >= 0) throw new Error('chave-no-navegador: destino tem que ser um caminho deste servidor');
  return '<script>(function(){' + FUNCAO_K + FUNCAO_COM_K
    + 'setTimeout(function(){location.replace(comK(' + JSON.stringify(destino) + '))},' + (Math.max(0, Number(ms) || 0)) + ')'
    + '})();</script>';
}

/* a página que só REDIRECIONA levando junto o que veio depois do `?` (a chave inclusive) — no lugar do 302 com a URL
   montada no servidor, que devolvia a chave no cabeçalho Location */
function paginaQueSegue(caminho) {
  const destino = String(caminho || '/');
  /* `//outro.site/x` também começa com barra — e levaria a chave da barra de endereço pra fora */
  if (!/^\/[A-Za-z0-9_\-./]*$/.test(destino) || destino.indexOf('//') >= 0) throw new Error('chave-no-navegador: destino tem que ser um caminho deste servidor');
  return '<!doctype html><html lang="pt-br"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>…</title></head><body>'
    + '<script>location.replace(' + JSON.stringify(destino) + '+location.search+location.hash)</script>'
    + '<noscript><a href="' + destino + '">continuar</a></noscript></body></html>';
}

module.exports = { scriptDosLinks, scriptDeIrPara, paginaQueSegue };
