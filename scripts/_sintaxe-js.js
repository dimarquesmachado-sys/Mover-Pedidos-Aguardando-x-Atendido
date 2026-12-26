'use strict';
/* A SINTAXE DOS .js NUM PROCESSO SÓ (25/12/2026 — docs/OTIMIZACAO-ACTIONS.md, etapa 6). O verifica abria um `node --check` por arquivo:
   ~1.400 processos, 26 s por rodada no CI, quase tudo ligar e desligar o Node.
   QUEM REPROVA CONTINUA SENDO O `node --check`. Aqui o arquivo é compilado como o Node compila um CommonJS (`vm.compileFunction` com os
   mesmos parâmetros), e isso só serve pra APROVAR. Vai pro `node --check` de verdade, um processo por arquivo como antes:
     · o que não compilou — pode ser erro, ou módulo ES, que o Node aceita e o CommonJS não;
     · o de pasta marcada `"type": "module"` — lá a regra é mais dura (return no topo, with, octal) e compilar como CommonJS aprovaria
       o que o Node reprova;
     · qualquer dúvida: o arquivo que não abriu, o package.json que não se leu.
   scripts/teste-sintaxe-js.js compara os dois vereditos caso a caso.
   conferir(arquivos) → { ruins: [{ arquivo, erro }], aprovadosAqui, peloNode } */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');

const PARAMETROS = ['exports', 'require', 'module', '__filename', '__dirname'];

/* o package.json que manda no arquivo é o mais próximo, subindo. true só com certeza de que é CommonJS */
function pastaCommonJS(dir, visto) {
  if (visto.has(dir)) return visto.get(dir);
  const arq = path.join(dir, 'package.json');
  let r;
  if (fs.existsSync(arq)) { try { const t = JSON.parse(fs.readFileSync(arq, 'utf8')).type; r = t === undefined || t === 'commonjs'; } catch (e) { r = false; } }
  else { const pai = path.dirname(dir); r = pai === dir ? true : pastaCommonJS(pai, visto); }
  visto.set(dir, r);
  return r;
}
function compilaCommonJS(arquivo) {
  try { vm.compileFunction(fs.readFileSync(arquivo, 'utf8'), PARAMETROS, { filename: arquivo }); return true; } catch (e) { return false; }
}
function peloNodeCheck(arquivo) {
  const r = cp.spawnSync(process.execPath, ['--check', arquivo], { encoding: 'utf8' });
  if (r.status === 0) return null;
  return String(r.stderr || (r.error && r.error.message) || 'o node --check não respondeu');
}
function conferir(arquivos) {
  const visto = new Map(), ruins = [];
  let aprovadosAqui = 0, peloNode = 0;
  for (const a of arquivos) {
    const arquivo = path.resolve(a);
    if (pastaCommonJS(path.dirname(arquivo), visto) && compilaCommonJS(arquivo)) { aprovadosAqui++; continue; }
    peloNode++;
    const erro = peloNodeCheck(arquivo);
    if (erro !== null) ruins.push({ arquivo: a, erro });
  }
  return { ruins, aprovadosAqui, peloNode };
}

module.exports = { conferir };
