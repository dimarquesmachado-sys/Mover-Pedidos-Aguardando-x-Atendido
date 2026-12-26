'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A BARRA DOS SISTEMAS NUMA TELA DO ADMIN (25/12/2026)

   O dono: "tem q ter botões de atalho rápido … no WMS, no dashboard, no checkout offline, no Devoluções, no DRE, enfim, esses sites todos compartilhassem os
   mesmos botões de levar pra um e outro lugar. Todos levando pra todos lugares". A barra é UMA (public/comum/nav.js); esta peça põe ela na página, na hora de
   entregar: a tela nova de um conjunto que já passa por aqui (o DRE, o Financeiro) nasce com a barra sem ninguém lembrar.
   Só pra página que JÁ é só do admin (o servidor conferiu). Na que o galpão também abre, a barra vai com data-so-admin e quem a mostra é a tela, pelo papel.

     comBarra(html) → a página com o script da barra, uma vez só (a versão é a marca do arquivo)
   ───────────────────────────────────────────────────────────────────────────── */
const ARQUIVO = 'public/comum/nav.js';
function comBarra(html) {
  const h = String(html); if (h.includes('/comum/nav.js')) return h;
  const i = h.indexOf('</head>'); if (i < 0) throw new Error('barra-dos-sistemas: a página não tem </head>');
  /* (defer: roda com a página montada, sem segurar a tela) */
  return h.slice(0, i) + '<script src="/comum/nav.js?v=' + require('../versao-arquivo').marca(ARQUIVO) + '" defer></script>\n' + h.slice(i);
}
module.exports = { comBarra };
