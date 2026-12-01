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
   (faixa única, os itens um depois do outro com um tracinho entre eles, a tela atual acesa); no celular quebra linha
   (nenhum item escondido).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const TELAS = [
  ['painel', '🛒 Checkout Offline', '/painel'],
  ['enderecos', '🏷️ Endereços', '/enderecos'],
  ['localizacao', '📍 Localização', '/localizacao'],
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
  /* celular: quebra linha (nada escondido atrás da rolagem), letra um pouco menor */
  '@media (max-width:600px){.atalhos[data-barra="galpao"]{flex-wrap:wrap;overflow:visible}' +
  '.atalhos[data-barra="galpao"]>a,.atalhos[data-barra="galpao"]>span{font-size:13px;padding:7px 10px}}' +
  '</style>';

function html(prefixo, atual, admin) {
  const p = String(prefixo || '');
  if (!/^\/[a-z0-9-]+$/.test(p)) throw new Error('atalhos-galpao: prefixo inválido');
  const itens = TELAS.filter((t) => !t[3] || admin === true).map(([id, rotulo, caminho]) => (id === atual
    ? '<span aria-current="page">' + rotulo + '</span>'
    : '<a href="' + p + caminho + '">' + rotulo + '</a>'));
  /* a divisória entre um item e outro (um tracinho vertical, só desenho) */
  return ESTILO + '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">' + itens.join('<i aria-hidden="true"></i>') + '</nav>';
}

module.exports = { html, TELAS };
