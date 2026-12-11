'use strict';
/* A IMPRESSÃO DIGITAL DOS ARQUIVOS DO WMS (02/12/2026) — pra versão que aparece nas telas (lib/checkout/painel/
   atalhos-galpao.js › VERSAO_WMS). `node scripts/galpao-versao-marca.js` mostra a marca dos arquivos como estão; o teste
   scripts/teste-galpao-versao.js usa a mesma conta. Entram as telas do WMS e o que as serve; do atalhos-galpao.js sai a
   linha da própria VERSAO_WMS (senão a marca dependeria dela mesma). Fim de linha do Windows não muda a marca. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const RAIZ = path.join(__dirname, '..');
const PASTAS = [
  ['lib', /^galpao-.*\.js$/],
  ['lib/checkout', /^(rotas-galpao-.*|rotas-enderecos|rotas-logins-abertos|galpao-.*)\.js$/],
  ['lib/checkout/painel', /^(localizacao|enderecos|galpao-aprovar|planta-galpao|separar|caixa-pendente|logins-abertos|guardar|configuracoes-galpao)\.html$|^(localizacao|enderecos|galpao-aprovar|atalhos-galpao|inventario-galpao|mapa-galpao|etiqueta-endereco|separar|caixa-pendente|logins-abertos|camera-galpao|som-bipe|guardar|ean-bling-galpao|configuracoes-galpao|caixa-medida-galpao|etiquetar-caixas-galpao|sem-etiqueta-ean-galpao|pdf-etiquetas|etiqueta-produto|qz-conexao-painel)\.js$/],   /* 05/12: a tela de separar pela posição; 06/12: a câmera e o som do bipe, que entram nelas; 07/12: o 🚚 A guardar e (v120) o EAN que a expedição aceita; 09/12: as ⚙️ Configurações; 10/12: o que as telas já liam e ficava fora da conta — a 📏 da caixa (Mapeamento e Caixa pendente), o PDF das etiquetas (Endereços) e a impressão do produto (a etiqueta e o QZ, que o Mapeamento recebe do painel); 11/12 (v153): o 🏷️ Etiquetar, que entra no Mapeamento; (v155): o 🏷️ sem etiqueta EAN, também */
];
const LINHA_DA_VERSAO = /^const VERSAO_WMS = \{[^\n]*\};\n/m;

function arquivos(raiz) {
  const r = [];
  for (const [pasta, regra] of PASTAS) for (const f of fs.readdirSync(path.join(raiz || RAIZ, pasta)).sort()) if (regra.test(f)) r.push(pasta + '/' + f);
  return r;
}
function marca(raiz) {
  const h = crypto.createHash('sha256');
  for (const a of arquivos(raiz)) {
    let t = fs.readFileSync(path.join(raiz || RAIZ, a), 'utf8').replace(/\r\n/g, '\n');
    if (a === 'lib/checkout/painel/atalhos-galpao.js') t = t.replace(LINHA_DA_VERSAO, '');
    h.update(a + '\n' + t + '\n');
  }
  return h.digest('hex').slice(0, 12);
}

module.exports = { marca, arquivos, LINHA_DA_VERSAO };
if (require.main === module) console.log(marca());
