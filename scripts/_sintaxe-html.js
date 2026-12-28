'use strict';
/* O JAVASCRIPT DENTRO DE TODA PÁGINA (28/12/2026 — auditoria do Codex, ficha A342: "O verificador central não compila todos os scripts de tela na
   etapa de HTML"). A etapa 2 do verifica compilava o painel do galpão das três empresas; as outras páginas só eram olhadas pelo teste de cada
   uma, quando ele existia: um <script> quebrado numa tela avulsa podia passar.
   Aqui entra todo .html do repositório, e cada <script> embutido é compilado. O marcador que o servidor troca ao entregar ({{PREFIXO}},
   {{V:arquivo}}…) vira `0`. O que não é JavaScript (application/json) é lido como o que é, e o tipo desconhecido é CONTADO, não aprovado calado.
   conferir(raiz) → { paginas, scripts, deFora (com src), outros: [{ arquivo, tipo }], ruins: [{ arquivo, linha, erro }] } */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const PULA = new Set(['node_modules', '.git']);

function paginas(dir, saida = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (PULA.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) paginas(p, saida); else if (/\.html?$/i.test(e.name)) saida.push(p);
  }
  return saida;
}
const semMarcador = (js) => js.replace(/\{\{[^{}\n]*\}\}/g, '0');
/* null = compila; senão { erro, linha } (a linha dentro do script) */
function compila(js, modulo) {
  let ultimo = null;
  /* o módulo não roda no vm sem opção do Node: tira o import/export do começo da linha e aceita o await solto */
  const formas = modulo ? [(x) => '(async () => {' + x.replace(/^[ \t]*(import\s[^\n;]*|export\s+(default\s+)?)/gm, '') + '\n})'] : [(x) => x];
  for (const f of formas) for (const texto of [js, semMarcador(js)]) {
    try { new vm.Script(f(texto), { filename: 'script-da-pagina.js' }); return null; }
    catch (e) { const m = /script-da-pagina\.js:(\d+)/.exec(String(e.stack)); ultimo = { erro: e.message, linha: m ? Number(m[1]) : 1 }; }
  }
  return ultimo;
}
function daPagina(html) {
  const r = { scripts: 0, deFora: 0, outros: [], ruins: [] };
  /* o <script> comentado não roda (as linhas ficam, pra conta da linha) */
  const s = html.replace(/<!--[\s\S]*?-->/g, (x) => x.replace(/[^\n]/g, ' ')), linhaDe = (i) => s.slice(0, i).split('\n').length;
  const re = /<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  for (let m; (m = re.exec(s));) {
    const ini = re.lastIndex, resto = /<\/script\s*>/i.exec(s.slice(ini));
    if (!resto) { r.ruins.push({ linha: linhaDe(m.index), erro: 'o <script> não fecha' }); break; }
    const js = s.slice(ini, ini + resto.index); re.lastIndex = ini + resto.index + resto[0].length;
    const tipo = ((/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]) || [])[1] || '').toLowerCase();
    if (/\bsrc\s*=/i.test(m[1])) { r.deFora++; continue; }
    if (tipo === 'application/json' || tipo === 'application/ld+json') { r.scripts++; if (js.trim() && !/\{\{/.test(js)) { try { JSON.parse(js); } catch (e) { r.ruins.push({ linha: linhaDe(m.index), erro: 'JSON quebrado: ' + e.message }); } } continue; }
    if (!['', 'text/javascript', 'application/javascript', 'module'].includes(tipo)) { r.outros.push(tipo); continue; }
    r.scripts++;
    const e = compila(js, tipo === 'module'); if (e) r.ruins.push({ linha: linhaDe(ini) + e.linha - 1, erro: e.erro });
  }
  return r;
}
function conferir(raiz) {
  const t = { paginas: 0, scripts: 0, deFora: 0, outros: [], ruins: [] };
  for (const p of paginas(raiz)) {
    const arquivo = path.relative(raiz, p), r = daPagina(fs.readFileSync(p, 'utf8'));
    t.paginas++; t.scripts += r.scripts; t.deFora += r.deFora;
    t.outros.push(...r.outros.map((tipo) => ({ arquivo, tipo }))); t.ruins.push(...r.ruins.map((x) => Object.assign({ arquivo }, x)));
  }
  return t;
}
module.exports = { conferir, daPagina };
