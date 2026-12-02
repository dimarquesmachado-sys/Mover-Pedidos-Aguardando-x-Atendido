'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ATALHOS ENTRE AS TELAS DA CONTAGEM DO GALPÃO — peça única (30/11/2026). O dono: "essas telas de localização precisam
   de um botão atalho pra ficar fácil de ir de uma pra outra, interligado".

   Uma fileira no alto de 🏷️ Endereços, 📍 Localização e ✅ Aprovar contagem (e o 🛒 Checkout Offline da empresa): a tela em que se
   está fica destacada e sem link. ✅ Aprovar só entra quando quem pediu a página é ADMIN — quem decide é o servidor, na
   hora de montar a página (o estoquista nem recebe o link; "jamais eles podem acessar dashboard").
   html(prefixo, atual, admin) → o trecho que entra no lugar do marcador {{ATALHOS}} das três telas.
   01/12 — o dono: "coloca eles numa barrinha, tipo de menu. Parece que ficaram meio soltos só os botões ali" e "painel é o
   Checkout Offline… coloca umas divisoriazinhas entre os botões, ou deixe tudo um depois do outro": uma BARRA de menu
   (faixa única, os itens um depois do outro com um tracinho entre eles, a tela atual acesa).
   01/12 (2) — o dono, do celular: "pra ficar mais clara no celular, deixa esse menu principal meio que drop down menu ou
   um botão pra selecionar as opções" e "a ordem: Localização 1º, depois Endereços, depois Checkout Offline e por último
   o Aprovar, que só o admin vê e acessa". No CELULAR (até 600 px) a barra dá lugar a UM botão com o nome da tela atual,
   que abre a lista das telas (<details>: sem script, abre e fecha no toque); na tela larga continua a barra. As duas
   saem do mesmo TELAS, na mesma ordem e com a mesma regra do admin. (3) O rótulo do botão é "opções" (o dono: "escreve
   opções, submenus, algo assim, ao invés de trocar de tela").
   01/12 (4) — a barra SOBE pra linha do título. O dono: "os botões ali localização endereço, não dá pra colocar já lá em
   cima, depois do Girassol? assim também ganha espaço". As três telas põem o {{ATALHOS}} DENTRO do .top (logo · título ·
   empresa · barra): na tela larga a barra fica na mesma linha, logo depois do nome da empresa (se não couber, desce pra
   linha de baixo — o .top quebra); no celular o botão "opções" continua numa linha só dele, embaixo do título.
   01/12 (6) — "e centraliza os menus submenus": a barra fica NO MEIO da janela (o título continua à esquerda). O .top das
   três telas vira três colunas — o título (.top-esq), a barra, e o que houver à direita (o 🖨️ dos Endereços) — com as
   duas de fora da mesma largura.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/* 01/12 (8) — OS NOMES. O dono: "Endereço, localização e aprovar. Faz tudo um só botão" … "faz Gestão de Estoque (WMS).
   Ao invés de localização, chama de Mapeamento de Estoque. Acho que é melhor pro conceito tanto de localização quanto de
   inventário" e "associa o título da página também de destino". A ÁREA (as três telas juntas) se chama AREA — é o nome
   do botão único da barra de cima (public/comum/nav.js) e do painel do Checkout Offline, e aparece no cabeçalho e no
   <title> das três (o marcador {{AREA}}), em cima do nome de cada tela. A tela do inventário (o endereço continua
   /localizacao) se chama "Mapeamento de Estoque". */
const AREA = '🏭 Gestão de Estoque (WMS)';
const TELAS = [
  ['localizacao', '📍 Mapeamento de Estoque', '/localizacao'],
  ['enderecos', '🏷️ Endereços', '/enderecos'],
  ['painel', '🛒 Checkout Offline', '/painel'],
  ['galpao-aprovar', '✅ Aprovar contagem', '/galpao-aprovar', 'admin'],
];
/* o estilo vai junto (as três telas têm CSS próprio; a classe é só desta barra) */
const ESTILO = '<style>' +
  '.atalhos[data-barra="galpao"]{display:flex;align-items:center;gap:2px;margin:4px 0 8px;padding:4px;background:#141b2e;border:1px solid #273149;' +
  'border-radius:11px;overflow-x:auto;scrollbar-width:none}' +
  '.atalhos[data-barra="galpao"]::-webkit-scrollbar{display:none}' +
  '.atalhos[data-barra="galpao"]>a,.atalhos[data-barra="galpao"]>span{flex:0 0 auto;white-space:nowrap;font-size:14px;font-weight:600;line-height:1.2;' +
  'padding:8px 14px;border-radius:8px;text-decoration:none;color:#c9d2e6}' +
  '.atalhos[data-barra="galpao"]>a:hover,.atalhos[data-barra="galpao"]>a:focus-visible{background:#1f2a44;color:#fff;outline:none}' +
  '.atalhos[data-barra="galpao"]>[aria-current="page"]{background:#f2b33d;color:#1a1406}' +
  '.atalhos[data-barra="galpao"]>i{flex:0 0 1px;align-self:stretch;margin:7px 4px;background:#33405e}' +
  /* dentro da linha do título: sem a margem de quando era uma faixa sozinha; encolhe (e rola de lado) antes de empurrar o
     resto. 01/12 (6) — "centraliza os menus": fica na coluna do MEIO do título (a tela dá as colunas); quando o título
     quebra em duas linhas (janela estreita), as margens automáticas põem a barra no meio do espaço que ela tem */
  '.top>.atalhos[data-barra="galpao"]{flex:0 1 auto;min-width:0;margin:0 auto;grid-column:2}' +
  /* celular: a barra sai e entra o botão que abre a lista (um toque abre, outro fecha; a lista fica por cima da tela) */
  '.atalhos-cel[data-barra="galpao"]{display:none}' +
  '@media (max-width:600px){.atalhos[data-barra="galpao"]{display:none}' +
  '.atalhos-cel[data-barra="galpao"]{display:block;position:relative;margin:4px 0 8px}' +
  /* 01/12 (11) — o dono: "1 linha só": na linha do título, à direita, só o "opções ▾" (o nome da tela já é o título); a
     lista abre embaixo dele, encostada na direita */
  '.top>.atalhos-cel[data-barra="galpao"]{flex:0 0 auto;margin:0 0 0 auto}' +
  '.atalhos-cel[data-barra="galpao"]>summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:46px;padding:8px 14px;' +
  'list-style:none;cursor:pointer;font-size:16px;font-weight:700;color:#fff;background:#141b2e;border:1px solid #273149;border-radius:11px}' +
  '.atalhos-cel[data-barra="galpao"]>summary::-webkit-details-marker{display:none}' +
  '.atalhos-cel[data-barra="galpao"]>summary>small{font-size:12px;font-weight:600;color:#8f9bb5;margin-left:auto}' +
  '.atalhos-cel[data-barra="galpao"]>summary>b{font-size:13px;color:#c9d2e6;transition:transform .15s}' +
  '.atalhos-cel[data-barra="galpao"][open]>summary{border-radius:11px 11px 0 0;border-color:#f2b33d}' +
  '.atalhos-cel[data-barra="galpao"][open]>summary>b{transform:rotate(180deg)}' +
  '.atalhos-cel[data-barra="galpao"]>div{position:absolute;left:0;right:0;top:100%;z-index:60;display:flex;flex-direction:column;gap:2px;padding:5px;' +
  'background:#141b2e;border:1px solid #f2b33d;border-top:0;border-radius:0 0 11px 11px;box-shadow:0 14px 30px rgba(0,0,0,.55)}' +
  '.atalhos-cel[data-barra="galpao"]>div>a,.atalhos-cel[data-barra="galpao"]>div>span{display:flex;align-items:center;min-height:46px;padding:10px 12px;' +
  'border-radius:8px;font-size:16px;font-weight:600;text-decoration:none;color:#c9d2e6}' +
  '.atalhos-cel[data-barra="galpao"]>div>a:active{background:#1f2a44;color:#fff}' +
  '.atalhos-cel[data-barra="galpao"]>div>[aria-current="page"]{background:#f2b33d;color:#1a1406}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary{min-height:36px;padding:5px 9px;gap:5px}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary>span{display:none}' +
  '.top>.atalhos-cel[data-barra="galpao"]>summary>small{margin:0;font-size:13px;color:#c9d2e6}' +
  '.top>.atalhos-cel[data-barra="galpao"]>div{left:auto;width:min(290px,calc(100vw - 32px));border-top:1px solid #f2b33d;border-radius:11px 0 11px 11px}}' +
  '</style>';

function html(prefixo, atual, admin) {
  const p = String(prefixo || '');
  if (!/^\/[a-z0-9-]+$/.test(p)) throw new Error('atalhos-galpao: prefixo inválido');
  const telas = TELAS.filter((t) => !t[3] || admin === true);
  const itens = telas.map(([id, rotulo, caminho]) => (id === atual
    ? '<span aria-current="page">' + rotulo + '</span>'
    : '<a href="' + p + caminho + '">' + rotulo + '</a>'));
  const aqui = telas.find((t) => t[0] === atual);
  /* a divisória entre um item e outro (um tracinho vertical, só desenho) */
  return ESTILO + '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">' + itens.join('<i aria-hidden="true"></i>') + '</nav>' +
    /* o botão do celular: o nome da tela em que se está (ou "Telas do galpão") + a lista das mesmas telas */
    '<details class="atalhos-cel" data-barra="galpao"><summary><span>' + (aqui ? aqui[1] : '☰ Telas do galpão') + '</span><small>opções</small><b aria-hidden="true">▾</b></summary>' +
    '<div>' + itens.join('') + '</div></details>';
}

module.exports = { html, TELAS, AREA };
