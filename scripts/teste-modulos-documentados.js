'use strict';
/* 02/12/2026 — A DOCUMENTAÇÃO DOS MÓDULOS NÃO FICA VELHA. O dono perguntou se valia adotar no projeto a prática de o
   Claude documentar cada módulo e atualizar a cada regra de negócio, implementação ou modificação — e combinou tratar
   isso quando a frente do WMS do galpão fechasse. Documentação que ninguém confere apodrece calada; este teste é o que
   a mantém de pé:
     A  `docs/MODULOS.md` tem UMA linha (com o que o módulo faz) pra cada arquivo do `lib/` — módulo novo sem a linha
        falha; linha de módulo que não existe mais falha; a mesma linha duas vezes falha;
     B  o `CLAUDE.md` da raiz existe, aponta pro MODULOS.md e pro verifica, e o mapa dele tem TODA pasta da raiz — pasta
        nova sem a linha dela falha; pasta citada que não existe mais falha.
   Roda na bateria do scripts/verifica.js (scripts/teste-*.js). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

/* ═══ A — docs/MODULOS.md × lib/ ═══ */
function arquivosDe(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) out.push(...arquivosDe(rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}
/* as linhas de módulo: "- `lib/…` — o que ele faz" (o resto do arquivo é texto livre) */
function entradasDe(md) {
  return [...md.matchAll(/^- `(lib\/[^`]+)` — (.*)$/gm)].map((m) => ({ arquivo: m[1], texto: m[2].trim() }));
}
function conferirModulos(md, arquivos) {
  const erros = [], vistos = new Set(), ents = entradasDe(md), existe = new Set(arquivos);
  for (const e of ents) {
    if (vistos.has(e.arquivo)) erros.push('duas linhas pro mesmo módulo: ' + e.arquivo);
    vistos.add(e.arquivo);
    if (!existe.has(e.arquivo)) erros.push('a linha cita um módulo que não existe (apagado ou renomeado?): ' + e.arquivo);
    if (e.texto.length < 15 || /^(todo|a fazer|\.\.\.|…|-)/i.test(e.texto)) erros.push('a linha não diz o que o módulo faz: ' + e.arquivo + ' — "' + e.texto + '"');
  }
  for (const a of arquivos) if (!vistos.has(a)) erros.push('módulo sem linha no docs/MODULOS.md (diga pra que ele serve): ' + a);
  /* uma linha que PARECE de módulo mas não casa com o formato (sem o travessão, caminho fora das crases) não conta —
     e assim um módulo "documentado" num formato errado aparece aqui, em vez de passar por documentado */
  for (const l of md.split('\n')) if (/^- .*\blib\//.test(l) && !/^- `lib\/[^`]+` — \S/.test(l)) erros.push('linha fora do formato "- `lib/…` — o que faz": ' + l.slice(0, 90));
  return erros;
}
const md = ler('docs/MODULOS.md'), libs = arquivosDe('lib').sort();
assert.ok(libs.length > 100, 'o lib/ inteiro (' + libs.length + ' arquivos)');
assert.deepStrictEqual(conferirModulos(md, libs), []);
assert.strictEqual(entradasDe(md).length, libs.length);

/* a regra pega o que promete (com os arquivos de verdade, mexendo só no texto) */
{ const [um, dois] = [libs[0], libs[libs.length - 1]];
  const sem = md.split('\n').filter((l) => !l.startsWith('- `' + um + '` — ')).join('\n');
  assert.deepStrictEqual(conferirModulos(sem, libs), ['módulo sem linha no docs/MODULOS.md (diga pra que ele serve): ' + um], 'módulo novo sem a linha');
  assert.deepStrictEqual(conferirModulos(md + '\n- `lib/apagado-faz-tempo.js` — um módulo que já foi embora do repositório.\n', libs),
    ['a linha cita um módulo que não existe (apagado ou renomeado?): lib/apagado-faz-tempo.js'], 'linha de módulo apagado');
  const linhaDois = md.split('\n').find((l) => l.startsWith('- `' + dois + '` — '));
  assert.deepStrictEqual(conferirModulos(md + '\n' + linhaDois + '\n', libs), ['duas linhas pro mesmo módulo: ' + dois]);
  assert.deepStrictEqual(conferirModulos(md.replace(linhaDois, '- `' + dois + '` — TODO'), libs), ['a linha não diz o que o módulo faz: ' + dois + ' — "TODO"']);
  const torta = md.replace(linhaDois, '- ' + dois + ' - sem as crases e sem o travessão, não é linha de módulo');
  const errosTorta = conferirModulos(torta, libs);
  assert.ok(errosTorta.includes('módulo sem linha no docs/MODULOS.md (diga pra que ele serve): ' + dois) && errosTorta.some((e) => /^linha fora do formato/.test(e)), 'formato errado não passa por documentado'); }

/* ═══ B — CLAUDE.md: o mapa das pastas da raiz ═══ */
const claude = ler('CLAUDE.md');
/* as pastas do repositório (fora as escondidas e as que o .gitignore tira, como node_modules) */
const ignoradas = new Set(ler('.gitignore').split('\n').map((l) => l.trim().replace(/\/$/, '')).filter((l) => l && !l.startsWith('#')));
const pastas = fs.readdirSync(raiz, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !ignoradas.has(e.name)).map((e) => e.name).sort();
function conferirMapa(texto, pastasDaRaiz) {
  const erros = [];
  const i0 = texto.indexOf('## Mapa das pastas'), i1 = texto.indexOf('\n## ', i0 + 5);
  if (i0 < 0) return ['o CLAUDE.md sem a seção "## Mapa das pastas"'];
  const mapa = texto.slice(i0, i1 < 0 ? undefined : i1);
  const citadas = new Set([...mapa.matchAll(/`([a-z0-9][a-z0-9._-]*)\/`/g)].map((m) => m[1]));
  for (const p of pastasDaRaiz) if (!citadas.has(p)) erros.push('pasta da raiz fora do mapa do CLAUDE.md: ' + p + '/');
  for (const c of citadas) if (!pastasDaRaiz.includes(c)) erros.push('o mapa do CLAUDE.md cita uma pasta que não existe: ' + c + '/');
  return erros;
}
assert.ok(pastas.includes('lib') && pastas.includes('scripts') && !pastas.includes('node_modules'), 'as pastas da raiz: ' + pastas.join(' '));
assert.deepStrictEqual(conferirMapa(claude, pastas), []);
assert.deepStrictEqual(conferirMapa(claude, pastas.concat(['pasta-nova'])), ['pasta da raiz fora do mapa do CLAUDE.md: pasta-nova/'], 'pasta nova sem linha no mapa');
assert.deepStrictEqual(conferirMapa(claude, pastas.filter((p) => p !== 'ponto')), ['o mapa do CLAUDE.md cita uma pasta que não existe: ponto/'], 'pasta apagada ainda no mapa');
/* o que o CLAUDE.md tem que dizer pra quem chega */
for (const frase of ['docs/MODULOS.md', 'docs/CONTEXTO-NOVA-CONVERSA-CLAUDE.md', '`node scripts/verifica.js` antes de TODO push', 'scripts/teste-modulos-documentados.js', 'o dono mergeia',
  'nunca `git add -A`', 'Multiempresa sempre', 'provada por mutação']) {
  assert.ok(claude.includes(frase), 'o CLAUDE.md sem: ' + frase);
}
assert.ok(md.includes('scripts/teste-modulos-documentados.js'), 'o MODULOS.md diz quem o confere');

console.log('ok — documentação viva: ' + libs.length + ' módulos do lib/ com a linha deles no docs/MODULOS.md (nem falta, nem sobra, nem repete); o CLAUDE.md da raiz com as ' + pastas.length + ' pastas no mapa e as regras de trabalho');
