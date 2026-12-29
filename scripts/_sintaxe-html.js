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
const { spawnSync } = require('child_process');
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
/* null = compila; senão { erro, linha } (a linha dentro do script). O módulo é lido pelo próprio Node, como módulo (Codex, no PR #2414: tirar o
   import/export com uma troca de texto recusava o import em várias linhas e deixava passar o import quebrado) */
function compila(js, modulo) {
  let ultimo = null;
  for (const texto of [js, semMarcador(js)]) {
    if (modulo) {
      const r = spawnSync(process.execPath, ['--check', '--input-type=module', '-'], { input: texto, encoding: 'utf8', timeout: 20000 });
      if (r.status === 0) return null;
      const s = String(r.stderr || (r.error && r.error.message) || 'o Node não conferiu');
      ultimo = { erro: (/^\w*Error: (.*)$/m.exec(s) || [])[1] || s.slice(0, 200), linha: Number((/^\[stdin\]:(\d+)/m.exec(s) || [])[1]) || 1 };
    } else {
      try { new vm.Script(texto, { filename: 'script-da-pagina.js' }); return null; }
      catch (e) { const m = /script-da-pagina\.js:(\d+)/.exec(String(e.stack)); ultimo = { erro: e.message, linha: m ? Number(m[1]) : 1 }; }
    }
  }
  return ultimo;
}
/* os atributos da marca, pelo nome inteiro (data-src não é src) */
function atributos(txt) {
  const a = {}; for (const m of txt.matchAll(/([^\s=\/>"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) { const k = m[1].toLowerCase(); if (!(k in a)) a[k] = String(m[2] || '').replace(/^["']|["']$/g, ''); }
  return a;
}
function daPagina(html) {
  const r = { scripts: 0, deFora: 0, outros: [], ruins: [] }, linhaDe = (i) => html.slice(0, i).split('\n').length;
  /* em ordem: o comentário da página é pulado inteiro (o <script> comentado não roda); o "<!--" dentro de um script é texto dele */
  const re = /<!--[\s\S]*?-->|<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  for (let m; (m = re.exec(html));) {
    if (m[1] === undefined) continue;
    const ini = re.lastIndex, resto = /<\/script\s*>/i.exec(html.slice(ini)), linha = linhaDe(m.index);
    if (!resto) { r.ruins.push({ linha, erro: 'o <script> não fecha' }); break; }
    const js = html.slice(ini, ini + resto.index); re.lastIndex = ini + resto.index + resto[0].length;
    const a = atributos(m[1]), tipo = (a.type || '').trim().toLowerCase();
    if ('src' in a) { r.deFora++; continue; }
    if (tipo === 'application/json' || tipo === 'application/ld+json') { r.scripts++; if (js.trim() && !/\{\{/.test(js)) { try { JSON.parse(js); } catch (e) { r.ruins.push({ linha, erro: 'JSON quebrado: ' + e.message }); } } continue; }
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
