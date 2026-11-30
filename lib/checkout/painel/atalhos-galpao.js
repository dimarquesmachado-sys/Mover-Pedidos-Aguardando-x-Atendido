'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ATALHOS ENTRE AS TELAS DA CONTAGEM DO GALPÃO — peça única (30/11/2026). O dono: "essas telas de localização precisam
   de um botão atalho pra ficar fácil de ir de uma pra outra, interligado".

   Uma fileira no alto de 🏷️ Endereços, 📍 Localização e ✅ Aprovar contagem (e o 🛒 Painel da empresa): a tela em que se
   está fica destacada e sem link. ✅ Aprovar só entra quando quem pediu a página é ADMIN — quem decide é o servidor, na
   hora de montar a página (o estoquista nem recebe o link; "jamais eles podem acessar dashboard").
   html(prefixo, atual, admin) → o trecho que entra no lugar do marcador {{ATALHOS}} das três telas.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const TELAS = [
  ['painel', '🛒 Painel', '/painel'],
  ['enderecos', '🏷️ Endereços', '/enderecos'],
  ['localizacao', '📍 Localização', '/localizacao'],
  ['galpao-aprovar', '✅ Aprovar contagem', '/galpao-aprovar', 'admin'],
];
const ESTILO = 'display:inline-block;font-size:13px;font-weight:600;padding:6px 11px;border-radius:8px;text-decoration:none;border:1px solid #273149;';

function html(prefixo, atual, admin) {
  const p = String(prefixo || '');
  if (!/^\/[a-z0-9-]+$/.test(p)) throw new Error('atalhos-galpao: prefixo inválido');
  const itens = TELAS.filter((t) => !t[3] || admin === true).map(([id, rotulo, caminho]) => (id === atual
    ? '<span aria-current="page" style="' + ESTILO + 'background:#f2b33d;color:#1a1406;border-color:#f2b33d">' + rotulo + '</span>'
    : '<a href="' + p + caminho + '" style="' + ESTILO + 'background:#1b2439;color:#e8ecf5">' + rotulo + '</a>'));
  return '<nav class="atalhos" style="display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 4px">' + itens.join('') + '</nav>';
}

module.exports = { html, TELAS };
