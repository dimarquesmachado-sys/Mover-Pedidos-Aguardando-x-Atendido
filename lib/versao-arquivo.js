'use strict';
/* O ?v= E A VERSÃO DOS ARQUIVOS QUE UMA TELA CARREGA, AUTOMÁTICOS (11/12/2026 — pela lib/versao-automatica, o padrão do
   repositório: ninguém sobe número). Eram números escritos à mão em cada tela (a barra comum: `/comum/nav.js?v=2026120102` em
   quatro telas; o Frágil: `app.js?v=3.1` e `const VERSAO = "v3.1"`), e todo PR que mexia no arquivo subia o número em todas.
   A tela escreve o MARCADOR com o caminho do arquivo no repositório, e o servidor, ao entregar a tela, troca:
     - `{{V:public/comum/nav.js}}` → a marca do arquivo (12 letras): muda quando o arquivo muda, e só então — o navegador busca o
       novo (e o painel do checkout, cuja impressão digital cobre a página montada, se recarrega sozinho);
     - `{{T:public/fragil/app.js}}` → a hora do arquivo ("11/12 14:05", Brasília; no Render, a do deploy) — o que a pessoa lê.
   aplicar(texto) → o texto com os marcadores trocados. Arquivo que não existe ou caminho fora do repositório derruba (melhor erro
   na hora de servir do que um ?v= que não muda nunca). */
const path = require('path');
const VA = require('./versao-automatica');

const RAIZ = path.join(__dirname, '..');
const RE = /\{\{([VT]):([^{}]*)\}\}/g;

function daquele(rel) {
  const r = String(rel || '');
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(r) || r.split('/').some((p) => p === '..' || p === '.' || p === '')) throw new Error('versao-arquivo: caminho inválido: ' + r);
  return VA.criar({ raiz: RAIZ, arquivos: [r] });
}
function marca(rel) { return daquele(rel).marca; }
function texto(rel) { return daquele(rel).texto; }
function aplicar(conteudo) { return String(conteudo).replace(RE, (_, tipo, rel) => (tipo === 'V' ? marca(rel) : texto(rel))); }

module.exports = { aplicar, marca, texto };
