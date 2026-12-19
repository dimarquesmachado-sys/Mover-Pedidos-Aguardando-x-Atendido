'use strict';
/* A VERSÃO DO CHECKOUT OFFLINE (11/12/2026 — lib/versao-automatica, o padrão do repositório: ninguém sobe número). Eram números
   subidos à mão, por empresa: o do servidor (VERSAO — "good-checkout-offline v26/08 b29", parado desde agosto nas três) e o do painel
   (UI_BUILD — "b115", "b177", "b185" no painel-marca.js de cada uma), e todo PR que mexia no painel subia os três. Agora, quando o
   servidor sobe:
   - servidor(pasta) → "good-checkout-offline versão 11/12 14:05": a hora do deploy (e a marca dos arquivos do checkout: o lib/checkout
     e a pasta da empresa). É o VERSAO de sempre — o rodapé do painel, os diagnósticos, o ícone do app;
   - painel() → a marca das telas do painel (6 letras): a "ui" do rodapé, que diz se o navegador está com o painel velho. Muda só
     quando o painel muda (o PAINEL_VERSAO, que recarrega a página, é a marca do painel montado — painel-galpao.js). */
const fs = require('fs');
const path = require('path');
const VA = require('../versao-automatica');

const RAIZ = path.join(__dirname, '..', '..');
const SERVIDOR = [['lib/checkout', /\.js$/]];
const PAINEL = [['lib/checkout/painel', /^painel-.*\.(js|html)$|^(qz-conexao-painel|etiqueta-produto)\.js$/]];

function servidor(pasta) {
  if (!/^[a-z0-9-]+$/.test(String(pasta || ''))) throw new Error('versao-checkout: pasta da empresa inválida');
  /* 18/12/2026 (Codex A331): a empresa montada pelo contrato não tem pasta — o checkout dela é o lib/checkout (a fábrica mora lá) */
  const daEmpresa = fs.existsSync(path.join(RAIZ, pasta)) ? [[pasta, /\.js$/]] : [];
  return pasta + ' versão ' + VA.criar({ raiz: RAIZ, pastas: SERVIDOR.concat(daEmpresa) }).texto;
}
function painel() { return VA.criar({ raiz: RAIZ, pastas: PAINEL }).marca.slice(0, 6); }
const arquivosDoPainel = () => VA.criar({ raiz: RAIZ, pastas: PAINEL }).arquivos;

module.exports = { servidor, painel, arquivosDoPainel };
