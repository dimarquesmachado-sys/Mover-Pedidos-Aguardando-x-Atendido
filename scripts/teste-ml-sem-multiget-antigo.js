'use strict';
/* 23/12/2026 — o Mercado Livre DESCONTINUOU os multiget `/items?ids=` e `/users?ids=`: desde outubro/2026 eles respondem
   410 Gone (documentação "Itens e buscas"; visto na sonda da AMBTotal em 23/12). O substituto é `/items/bulk?ids=` (campos
   como `body.<campo>`, status de cada item em `status_code`) e `/users/bulk?ids=`. Este teste varre o código de produção
   (tudo fora de scripts/, test/ e node_modules) e acusa quem voltar a montar o caminho antigo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const FORA = new Set(['node_modules', '.git', 'scripts', 'test', 'docs']);
const ANTIGO = /\/(items|users)\?ids=|['"`]\/(items|users)['"`]\s*,\s*['"`]ids=/;
const achados = [];
(function varrer(dir) {
  for (const nome of fs.readdirSync(dir)) {
    if (FORA.has(nome) && dir === RAIZ) continue;
    if (nome === 'node_modules' || nome === '.git') continue;
    const p = path.join(dir, nome);
    const st = fs.statSync(p);
    if (st.isDirectory()) { varrer(p); continue; }
    if (!/\.(js|mjs|cjs|html)$/.test(nome)) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((linha, i) => {
      /* comentário que só conta a história (a linha começa como comentário) não conta */
      if (/^\s*(\/\/|\*|\/\*)/.test(linha)) return;
      if (ANTIGO.test(linha)) achados.push(path.relative(RAIZ, p) + ':' + (i + 1));
    });
  }
})(RAIZ);
assert.deepStrictEqual(achados, [], 'o multiget antigo do ML (410 desde out/2026) voltou: ' + achados.join(', ') + ' — use /items/bulk?ids= com os campos como body.<campo>');
console.log('ok — nenhum código de produção usa o multiget antigo do ML (/items?ids=, /users?ids=)');
