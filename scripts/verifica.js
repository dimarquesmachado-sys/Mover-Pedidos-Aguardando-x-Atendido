#!/usr/bin/env node
// ═══ VERIFICADOR DE INTEGRIDADE — Mover-Pedidos ═══════════════════════════════
// Roda a cada push (GitHub Action). Pega os erros clássicos do deploy via colar:
//  1. Sintaxe quebrada em qualquer .js (arquivo colado pela metade) — scripts/_sintaxe-js.js
//  2. Sintaxe quebrada no <script> dos painéis
//  3. Módulo espelhado divergindo dos irmãos (colou o arquivo da empresa errada / versão velha)
//  4. Feature sumindo de uma cópia (assinaturas — colou um painel/index desatualizado)
// Config: .github/espelhos.json  (gerada a partir do estado válido do repo)
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const RAIZ = process.cwd();
const cfg = JSON.parse(fs.readFileSync(path.join(RAIZ, '.github', 'espelhos.json'), 'utf8'));

/* Codex #315: qual arquivo cada módulo REALMENTE carrega, lido do config/empresas.js — a
   fonte da verdade é quem o servidor requer, não o nome do arquivo. Assim, se um index.js
   morto reaparecer na pasta, o teste continua conferindo o arquivo vivo. */
const MODULO_VIVO = (() => {
  const mapa = {};
  try {
    const src = fs.readFileSync(path.join(RAIZ, 'config', 'empresas.js'), 'utf8');
    for (const m of cfg.modulos) {
      const re = new RegExp("require\\('\\.\\./" + m.replace(/[-/]/g, '\\$&') + "/([a-zA-Z0-9_.-]+)'\\)");
      const achou = src.match(re);
      if (achou) mapa[m] = achou[1].endsWith('.js') ? achou[1] : achou[1] + '.js';
    }
  } catch (e) {}
  return mapa;
})();
let erros = 0, avisos = 0;
const falha = m => { console.log('  ✗ ' + m); erros++; };
/* 15/11 (Codex P2-14): verificação que NÃO conseguiu concluir (sem rede, dependência fora) — nem ✓ nem ✗: fica listada e
   o agregado final não diz "TUDO CERTO". VERIFICA_EXIGE_CONCLUSIVO=1 (CI) a trata como falha. */
const inconclusivas = [];
const inconclusivo = m => { if (process.env.VERIFICA_EXIGE_CONCLUSIVO === '1') { falha('INCONCLUSIVA (exigida conclusiva): ' + m); return; } console.log('  ⚠ INCONCLUSIVA: ' + m); inconclusivas.push(m); };
const ok    = m => console.log('  ✓ ' + m);

// ── 1) node --check em todos os .js ──
console.log('\n═ 1. Sintaxe de todos os .js ═');
function anda(dir, saida) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.github') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) anda(p, saida);
    else if (e.name.endsWith('.js')) saida.push(p);
  }
}
const js = []; anda(RAIZ, js);
/* 25/12/2026: num processo só (scripts/_sintaxe-js.js) — quem reprova continua sendo o `node --check` */
const sint = require('./_sintaxe-js').conferir(js);
for (const r of sint.ruins) falha(path.relative(RAIZ, r.arquivo) + ' — SINTAXE QUEBRADA:\n      ' + r.erro.split('\n')[0]);
if (sint.aprovadosAqui + sint.peloNode !== js.length) falha('a sintaxe conferiu ' + (sint.aprovadosAqui + sint.peloNode) + ' de ' + js.length + ' arquivos');
else if (!sint.ruins.length) ok(js.length + ' arquivos .js com sintaxe válida' + (sint.peloNode ? ' (' + sint.peloNode + ' pelo node --check)' : ''));

/* 27/10: o painel do galpão é a PEÇA ÚNICA (lib/checkout/painel + a painel-marca.js da empresa) — pra empresa que já
   migrou não existe mais painel.html na pasta: confere o painel RENDERIZADO (o que o servidor entrega). */
function lerServido(m, f) {
  const p = path.join(RAIZ, m, f), marca = path.join(RAIZ, m, 'painel-marca.js');
  if (f === 'painel.html' && !fs.existsSync(p) && fs.existsSync(marca)) {
    return require(path.join(RAIZ, 'lib', 'checkout', 'painel', 'painel-galpao.js')).renderizar(require(marca));
  }
  /* 30/10: o ciclo.js da empresa que migrou é só a configuração da peça (lib/checkout/ciclo-empresa) — confere o ciclo COMO
     A EMPRESA O RODA (a peça com os parâmetros dela) */
  if (f === 'ciclo.js') return require(path.join(RAIZ, 'scripts', '_fonte-ciclo.js')).ler(RAIZ, m + '/' + f);
  return fs.readFileSync(p, 'utf8');
}
function existeServido(m, f) { return fs.existsSync(path.join(RAIZ, m, f)) || (f === 'painel.html' && fs.existsSync(path.join(RAIZ, m, 'painel-marca.js'))); }

// ── 2) <script> dos painéis ──
console.log('\n═ 2. JavaScript dos painéis ═');
for (const m of cfg.modulos) {
  if (!existeServido(m, 'painel.html')) { falha(m + '/painel.html NÃO EXISTE'); continue; }
  let _pn; try { _pn = lerServido(m, 'painel.html'); } catch (e) { falha(m + '/painel — a peça única não renderizou: ' + e.message); continue; }
  const blocos = [..._pn.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x => x[1]);
  const maior = blocos.sort((a, b) => b.length - a.length)[0] || '';
  const tmp = path.join(os.tmpdir(), 'chk-' + m + '.js');
  fs.writeFileSync(tmp, maior);
  const r = cp.spawnSync('node', ['--check', tmp], { encoding: 'utf8' });
  if (r.status !== 0) falha(m + '/painel.html — JS QUEBRADO: ' + String(r.stderr).split('\n')[0]);
  else ok(m + '/painel.html JS válido');
}

/* 28/12/2026 (Codex A342): e o <script> de TODA página do repositório (scripts/_sintaxe-html.js) — a tela avulsa ficava de fora */
{
  const h = require('./_sintaxe-html').conferir(RAIZ);
  for (const r of h.ruins) falha(r.arquivo + ':' + r.linha + ' — JS DA PÁGINA QUEBRADO: ' + r.erro);
  if (!h.paginas || !h.scripts) falha('nenhuma página .html com <script> encontrada — a varredura das telas está cega');
  else if (!h.ruins.length) ok(h.scripts + ' <script> em ' + h.paginas + ' páginas .html compilam (' + h.deFora + ' carregam arquivo .js, já conferido na etapa 1)' + (h.outros.length ? '; não são JavaScript: ' + h.outros.map((x) => x.arquivo + ' (' + x.tipo + ')').join(', ') : ''));
}

// ── 3) espelhos ──
console.log('\n═ 3. Módulos espelhados ═');
function norm(m, f) {
  let s = fs.readFileSync(path.join(RAIZ, m, f), 'utf8');
  for (const [pat, rep] of cfg.tokens) s = s.replace(new RegExp(pat, 'gi'), rep);
  const igs = (cfg.ignorar_linhas || {})[f] || [];
  if (igs.length) s = s.split('\n').map(l => igs.some(p => new RegExp(p, 'i').test(l)) ? '__IGN__' : l).join('\n');
  return s;
}
const [G, O, A] = cfg.modulos;
for (const f of cfg.identicos) {
  try {
    const [a, b, c] = [norm(G, f), norm(O, f), norm(A, f)];
    if (a === b && b === c) ok(f + ' idêntico nas 3 empresas');
    else {
      const quem = a !== b ? (O) : (A);
      falha(f + ' DIVERGIU (' + quem + ' difere) — colou o arquivo certo na pasta certa?');
    }
  } catch (e) { falha(f + ' — ' + e.message); }
}
for (const f of cfg.identicos_gir_good) {
  try {
    if (norm(G, f) === norm(O, f)) ok(f + ' idêntico girassol↔good (amb tem divergência conhecida)');
    else falha(f + ' DIVERGIU entre girassol e good — colou o arquivo certo?');
  } catch (e) { falha(f + ' — ' + e.message); }
}

// ── 4) assinaturas de features ──
console.log('\n═ 4. Paridade de features (assinaturas) ═');
for (const [f, sigs] of Object.entries(cfg.assinaturas || {})) {
  for (const m of cfg.modulos) {
    /* 01/09 (Codex #315): o teste tem que olhar o arquivo que o SERVIDOR carrega, sempre.
       Minha primeira versão só caía no gbo-app.js quando o index.js não existia — se alguém
       recriasse o index (exatamente o acidente que esta limpeza quer evitar), o teste
       voltaria a conferir código morto e um gbo-app quebrado passaria batido. Agora o
       arquivo vivo é decidido por quem o config/empresas.js requer. */
    let p = path.join(RAIZ, m, f);
    if (f === 'index.js' && MODULO_VIVO[m]) p = path.join(RAIZ, m, MODULO_VIVO[m]);
    if (!(fs.existsSync(p) || (f === 'painel.html' && existeServido(m, f)))) { falha(m + '/' + (path.basename(p)) + ' NÃO EXISTE'); continue; }
    const s = (f === 'painel.html' || f === 'ciclo.js') ? lerServido(m, f) : fs.readFileSync(p, 'utf8');
    const faltam = sigs.filter(x => !s.includes(x));
    if (faltam.length) falha(m + '/' + f + ' SEM as features: ' + faltam.join(', ') + ' — versão desatualizada colada?');
  }
}
if (!erros) console.log('  ✓ todas as features presentes nas 3 empresas');

// ── 5) identidade: o arquivo colado é da EMPRESA CERTA? ──
// (pega o erro clássico: colar o painel da Girassol na pasta da GOOD — features iguais, rotas erradas)
console.log('\n═ 5. Identidade dos arquivos (empresa certa na pasta certa) ═');
let idErr = 0;
for (const m of cfg.modulos) {
  for (const f of ['painel.html', 'index.js']) {
    let p = path.join(RAIZ, m, f);
    if (f === 'index.js' && MODULO_VIVO[m]) p = path.join(RAIZ, m, MODULO_VIVO[m]);   /* mesma razão do bloco 4 */
    if (!(fs.existsSync(p) || (f === 'painel.html' && existeServido(m, f)))) continue;
    const s = (f === 'painel.html' || f === 'ciclo.js') ? lerServido(m, f) : fs.readFileSync(p, 'utf8');
    /* 17/11 (montarCheckout, passo 21): o arquivo de entrada deixou de escrever as rotas com o prefixo (vêm do contrato) — a
       identidade dele passa a ser a EMPRESA com que monta a fila de rotas (rotas-empresa): o módulo dela no contrato tem que
       ser esta pasta. Colar o arquivo de outra empresa aqui monta a fila com a empresa errada e continua reprovando. */
    const _filaDe = f === 'index.js' ? /require\('\.\.\/lib\/checkout\/rotas-empresa'\)\.criar\('([a-z]+)'/.exec(s) : null;
    const _doContrato = !!_filaDe && (() => { try { return require(path.join(RAIZ, 'lib', 'checkout', 'config-empresa')).configCheckout(_filaDe[1]).modulo === m; } catch (e) { return false; } })();
    if (!s.includes('/' + m + '/') && !_doContrato) { falha(m + '/' + f + ' NÃO referencia as rotas do próprio módulo — arquivo de outra empresa colado aqui?'); idErr++; }
    if (_filaDe && !_doContrato) { falha(m + '/' + f + " monta a fila de rotas com a empresa '" + _filaDe[1] + "', que não é a desta pasta — arquivo de outra empresa colado aqui?"); idErr++; }
    for (const outro of cfg.modulos) {
      if (outro === m) continue;
      /* 30/08: a regra procurava o nome do outro módulo em QUALQUER lugar do texto, e passou
         a acusar require de código COMPARTILHADO — o backfill da GOOD reusa a função da
         Girassol de propósito, em vez de copiar 515 linhas que divergiriam depois. Reusar é
         o que queremos; o que o teste tem que pegar é ROTA colada errada. Então ignoramos as
         linhas de require/import e olhamos o resto. */
      const semRequires = s.split('\n').filter(l => !/require\s*\(|^\s*import\s/.test(l)).join('\n');
      if (semRequires.includes('/' + outro + '/')) { falha(m + '/' + f + ' contém rotas de ' + outro + ' — colou o arquivo da empresa ERRADA!'); idErr++; }
    }
  }
}
if (!idErr) console.log('  ✓ cada arquivo está na pasta da sua empresa');

console.log('\n═ 6. Contrato de empresas (paridade com o registro local) ═');
/* Codex #353: o CI roda o verifica mas nenhum workflow rodava o teste do contrato —
   PR com contrato inválido passava verde. Agora o verifica o executa (rápido, sem
   rede; a paridade REMOTA fica no scripts/teste-contrato-paridade-remota.js da
   bateria, que precisa de internet). */
try {
  require('child_process').execFileSync(process.execPath, [path.join(RAIZ, 'test', 'contrato-empresas.test.js')], { stdio: 'pipe' });
  console.log('  ✓ contrato coerente e espelhado no registro local');
} catch (e) {
  falha('teste do contrato de empresas VERMELHO: ' + String((e.stdout || '') + (e.stderr || '')).slice(-300));
}
/* Codex #354: a paridade REMOTA também roda aqui — o CI executa o verifica e tem
   saída pra internet; 404 na URL do contrato remoto é conclusivo e derruba (guarda cega não pode ficar verde).
   15/11 (auditoria do Codex, P2 nº 14): o INCONCLUSIVO (sem rede, timeout, 5xx) não é mais ✓ — é ⚠, contado à parte,
   e o agregado final diz "sem falhas, mas N verificação(ões) INCONCLUSIVA(S)" em vez de "TUDO CERTO". Com
   VERIFICA_EXIGE_CONCLUSIVO=1 (o CI, que tem rede) o inconclusivo vira falha. Só VERIFICADO (código 0) é ✓. */
{
  const r = require('child_process').spawnSync(process.execPath, [path.join(RAIZ, 'scripts', 'teste-contrato-paridade-remota.js')], { encoding: 'utf8' });
  const saida = (String(r.stdout || '') + String(r.stderr || '')).trim();
  const ultima = saida.split('\n').pop() || '';
  if (r.status === 0 && /^VERIFICADO:/.test(ultima)) console.log('  ✓ ' + ultima);
  else if (r.status === 2 || /^INCONCLUSIVO:/.test(ultima)) inconclusivo('paridade remota do contrato: ' + (ultima || 'sem veredito'));
  else if (r.status === 0) falha('paridade remota terminou com código 0 mas SEM o veredito VERIFICADO — saída: ' + (ultima || 'vazia'));
  else falha('paridade remota do contrato VERMELHA: ' + saida.slice(-300));
}

/* 11/09: a bateria de scripts/teste-*.js não rodava em lugar NENHUM deste repo — nem
   no verifica, nem em workflow. Testes que ninguém executa não travam erro nenhum (foi
   assim que o custo de kit levou 4 PRs). Agora todos rodam aqui, e o verifica só fica
   verde com todos verdes. Os que precisam de INTERNET ficam de fora desta varredura
   (o do contrato remoto já tem tratamento próprio logo acima). */
console.log('\n═ 7. Bateria de testes ═');
let bateria = [];
{
  /* ⚠️ 04/10 — A PASTA `test/` NUNCA RODAVA. O comentário acima promete "agora todos rodam
     aqui", mas a varredura só olhava `scripts/` e o padrão `teste-*.js`. Os 12 arquivos
     `test/*.test.js` ficaram de fora — incluindo
     `bling-ritmo-fundo-nao-pausa-operacao.test.js`, cujo próprio nome diz que protege a
     operação do galpão de travar. Passavam, mas ninguém os executava antes de subir: valiam
     zero como proteção.
     Achado numa auditoria do Codex aos meus testes. É o mesmo erro que o comentário acima
     descreve ("testes que ninguém executa não travam erro nenhum") — eu só consertei metade. */
  const pulaRede = new Set(['teste-contrato-paridade-remota.js']);
  const dirT = path.join(RAIZ, 'scripts');
  const testes = fs.readdirSync(dirT).filter(f => /^teste-.*\.js$/.test(f) && !pulaRede.has(f))
    .sort().map(f => ({ dir: dirT, nome: f }));

  /* Codex #597 (P2): 11 dos 12 arquivos de test/ já rodam via wrapper scripts/teste-*.js
     (`require('../test/X.test.js')`). Rodar de novo dobrava o tempo (~17s) a cada PR.
     Só entra aqui o test/ que NENHUM wrapper da varredura acima requer — a regra é
     derivada dos próprios wrappers, então wrapper novo/removido se ajusta sozinho. */
  const cobertos = new Set();
  for (const w of testes) {
    const src = fs.readFileSync(path.join(w.dir, w.nome), 'utf8');
    for (const m of src.matchAll(/require\(\s*['"]\.\.\/test\/([^'"]+\.test\.js)['"]\s*\)/g)) cobertos.add(m[1]);
  }
  const dirT2 = path.join(RAIZ, 'test');
  if (fs.existsSync(dirT2)) {
    for (const f of fs.readdirSync(dirT2).filter(x => /\.test\.js$/.test(x) && !pulaRede.has(x) && !cobertos.has(x)).sort()) {
      testes.push({ dir: dirT2, nome: 'test/' + f });
    }
  }

  if (!testes.length) falha('nenhum teste encontrado em scripts/ — a varredura da bateria está cega');
  bateria = testes;
}

/* 11/12/2026 — DOIS TESTES DE CADA VEZ (scripts/verifica-bateria.js): a bateria rodava um teste por vez (~25 min) numa máquina de
   2 núcleos. Cada teste continua num processo só dele, com o prazo de 2 min; o resultado sai na ordem de sempre.
   VERIFICA_PARALELO=1: um por vez, como antes (pra caçar um teste que só falha junto de outro) */
(async () => {
const feitos = await require('./verifica-bateria').rodarBateria(bateria, { log: (m) => console.log(m), falha });
/* 25/12/2026: a bateria diz quantos rodou, e tem que ser tudo o que a varredura achou — o número acompanha a versão, ninguém o escreve */
if (feitos.executados !== bateria.length) falha('a bateria executou ' + feitos.executados + ' de ' + bateria.length + ' testes — teste que não roda não aprova nada');
else console.log('  executados: ' + feitos.executados + ' de ' + bateria.length + ' testes');

/* ── 04/10: OS TESTES PROVAM O QUE PROMETEM? ────────────────────────────────────────────
   Verde de teste só diz que a verificação não encontrou violação — não diz que ela
   CONSEGUIRIA encontrar. Num único dia escrevi três testes verdes que não protegiam nada
   (asserção que nunca falhava, falso positivo por contar chaves, filtro que descartava a
   linha vigiada). `prova-dos-testes.js` reintroduz o defeito real de cada proteção
   registrada e exige que a asserção CERTA caia.

   ⚠️ Roda por último e só com PROVA_DOS_TESTES=1: ele copia a árvore e roda os testes de
   novo, então custa dezenas de segundos — caro demais pra cada push, que é o momento em que
   o `verifica` precisa ser rápido o bastante pra ninguém pular. O lugar dele é ao CRIAR ou
   MEXER numa proteção, e no CI. */
if (process.env.PROVA_DOS_TESTES === '1') {
  console.log('\n── os testes pegam o bug que prometem? ──');
  try {
    const saida = require('child_process').execFileSync(
      process.execPath, [path.join(__dirname, 'prova-dos-testes.js')],
      { stdio: 'pipe', timeout: 600000 });
    console.log(String(saida).trim().split('\n').slice(-1)[0]);
  } catch (e) {
    falha('prova dos testes: ' + String((e.stdout || '') + (e.stderr || '')).slice(-400));
  }
}

console.log('\n' + (erros ? '✗✗✗ ' + erros + ' PROBLEMA(S) — NÃO deixe assim em produção!'
  : inconclusivas.length ? '✓ sem falhas, mas ' + inconclusivas.length + ' verificação(ões) INCONCLUSIVA(S) — não conferida(s): ' + inconclusivas.join(' | ')
  : '✓✓✓ TUDO CERTO — deploy consistente.'));
process.exit(erros ? 1 : 0);
})().catch((e) => { console.error('verifica: ' + (e && e.stack || e)); process.exit(1); });
