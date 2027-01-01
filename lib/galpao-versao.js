'use strict';
/* A VERSÃO DO WMS (02/12/2026; automática desde 11/12/2026 — lib/versao-automatica): os arquivos que entram na conta e a versão de
   agora. Entram as telas do WMS e o que as serve — o que elas leem pra montar a página também (o teste scripts/teste-galpao-versao.js
   confere que nenhuma lê arquivo de fora). Nenhum PR sobe número: a versão é a marca desses arquivos e a hora do deploy. */
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const PASTAS = [
  ['lib', /^galpao-.*\.js$/],
  ['lib/checkout', /^(rotas-galpao-.*|rotas-enderecos|rotas-logins-abertos|rotas-peso-medida-admin|rotas-sem-cadastro|galpao-.*)\.js$/],
  ['lib/checkout/painel', /^(localizacao|enderecos|galpao-aprovar|planta-galpao|separar|caixa-pendente|logins-abertos|peso-medida-admin|sem-cadastro|guardar|configuracoes-galpao|relatorios-galpao|medidas-galpao)\.html$|^repor\.html$|^localizacao-[a-z0-9-]+\.(?:js|css)$|^(soltas-mover-galpao|peso-medida-galpao|medida-peca-galpao|acertar-caixas-galpao|caixa-cabe-galpao|peso-medida-admin|sem-cadastro|repor|tela-em-pecas|localizacao|enderecos|galpao-aprovar|atalhos-galpao|medidas-galpao|inventario-galpao|mapa-galpao|relatorios-galpao|relatorio-estoque-galpao|relatorio-saidas-galpao|relatorio-caminho-galpao|relatorio-planta-galpao|relatorio-parado-galpao|relatorio-espaco-galpao|relatorio-casas-galpao|relatorio-resultado-galpao|relatorio-peso-galpao|etiqueta-endereco|separar|caixa-pendente|logins-abertos|camera-galpao|som-bipe|guardar|ean-bling-galpao|configuracoes-galpao|caixa-medida-galpao|etiquetar-caixas-galpao|sem-etiqueta-ean-galpao|cadastro-pendente-galpao|ocupacao-mapa-galpao|pdf-etiquetas|etiqueta-produto|qz-conexao-painel)\.js$/],   /* 05/12: a tela de separar pela posição; 06/12: a câmera e o som do bipe, que entram nelas; 07/12: o 🚚 A guardar e (v120) o EAN que a expedição aceita; 09/12: as ⚙️ Configurações; 10/12: o que as telas já liam e ficava fora da conta — a 📏 da caixa (Mapeamento e Caixa pendente), o PDF das etiquetas (Endereços) e a impressão do produto (a etiqueta e o QZ, que o Mapeamento recebe do painel); 11/12 (v153): o 🏷️ Etiquetar, que entra no Mapeamento; (v155): o 🏷️ sem etiqueta EAN, também; e a 🥛/🎨 ocupação do 🗺️ Mapa; 15/12: a 📏 Medidas do galpão; 17/12: as 🏠 Casas dos 📊 Relatórios; 18/12: a ⬇️ Reposição; 29/12: as peças do Mapeamento (tela-em-pecas) */
];

/* a versão no ar → { marca, id, quando, texto, arquivos } (uma vez por servidor). `raiz` (os testes): outra cópia dos arquivos */
function versao(raiz) { return require('./versao-automatica').criar({ raiz: raiz || RAIZ, pastas: PASTAS, recalcular: !!raiz }); }
const arquivos = (raiz) => versao(raiz).arquivos;
const marca = (raiz) => versao(raiz).marca;

module.exports = { PASTAS, versao, arquivos, marca };
