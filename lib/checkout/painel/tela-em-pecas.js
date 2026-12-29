'use strict';
/* ──────────────────────────────────────────────────────────────────────────────
   A TELA GRANDE EM PEÇAS (29/12/2026, auditoria do Codex A343 — a regra do dono: teto de ~3.000 linhas por arquivo).

   O dashboard de vendas passou de 4.800 linhas e o Mapeamento de 3.400. A tela continua UMA (um estilo, um script, as mesmas
   variáveis); só o texto dela mora em mais de um arquivo. `ler('…/dashboard.html')` devolve a tela inteira: cada peça
   `dashboard-<assunto>.js` ou `.css`, da mesma pasta, entra no lugar da linha do marcador dela, na ordem em que estava.

   O marcador é a linha inteira: comentário de bloco com PECA e o nome do arquivo entre chaves duplas. Peça de outra tela, que não
   existe, repetida ou com o marcador fora do formato: LANÇA e diz qual — nunca sai uma tela sem um pedaço.
   Quem precisa do texto da tela (o gerador, os testes) lê por aqui, nunca o .html direto: nele faltam as peças.
   ────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');

function ler(arquivo) {
  const pasta = path.dirname(arquivo), tela = path.basename(arquivo), usadas = new Set();
  const marcador = new RegExp('^/\\*\\{\\{PECA (' + path.basename(arquivo, '.html') + '-[a-z0-9-]+\\.(?:js|css))\\}\\}\\*/\\n', 'gm');
  const s = fs.readFileSync(arquivo, 'utf8').replace(marcador, (_, nome) => {
    if (usadas.has(nome)) throw new Error(tela + ': a peça ' + nome + ' aparece duas vezes');
    usadas.add(nome);
    return fs.readFileSync(path.join(pasta, nome), 'utf8');
  });
  if (s.includes('{{PECA')) throw new Error(tela + ': sobrou marcador de peça fora do formato');
  return s;
}

module.exports = { ler };
