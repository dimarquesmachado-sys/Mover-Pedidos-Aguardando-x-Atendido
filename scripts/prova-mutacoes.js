#!/usr/bin/env node
'use strict';
/* 15/11 — PROVA DE MUTAÇÕES VERSIONADA (auditoria geral do Codex de 15/11/2026, P3 nº 1).

   Todo PR deste repo prova os testes por MUTAÇÃO: reintroduz o defeito (ou tira a proteção) e exige que o teste caia. Até
   hoje os roteiros dessas mutações (`mut-*.py`) viviam na pasta de rascunho de quem escrevia o PR — a prova acontecia uma
   vez e sumia; ninguém conseguia repetir, e um refactor podia desarmar a proteção sem que nada avisasse.

   Agora os roteiros são FIXTURES versionadas (scripts/fixtures/mutacoes/*.json) e este script as roda:
     · uma CÓPIA da árvore (node_modules por link), uma mutação por vez, processo separado, arquivo restaurado depois;
     · a mutação tem que estar EXATAMENTE uma vez no arquivo — sumiu ou duplicou = registro desatualizado = ✗ (não "ok");
     · vermelho só conta se for por ASSERÇÃO/FALHOU ou erro de EXECUÇÃO do código mutado (sintaxe quebrada, módulo que
       não carrega ou timeout não provam nada);
     · controle positivo: antes das mutações de um arquivo, os testes dele passam no código correto.
   Saída: ✓ pega / ✗ ESCAPOU / ✗ desatualizada / ✗ não conclusiva, e o resumo. Código 1 se qualquer ✗.

   Uso: node scripts/prova-mutacoes.js [nome-da-fixture] [--so=trecho-do-nome-da-mutação] [--paralelo=n] [--prazo-min=m]
   26/12/2026 (docs/OTIMIZACAO-ACTIONS.md, etapa 12): `--paralelo=n` divide o trabalho em lotes entre n processos, cada um com a cópia da
   árvore e a pasta temporária DELE. `--prazo-min=m` para de começar lote novo depois de m minutos, e o que ficou sem rodar é dito pelo
   nome e é ✗ — antes a rodada da semana era cortada no limite do GitHub, em ordem alfabética, e o resto nunca era provado.
   Custa minutos (são centenas de mutações): o lugar dele é o job dedicado (.github/workflows/mutacoes.yml) e a mão de
   quem mexe numa proteção. A bateria (verifica.js) só confere que as fixtures continuam CASANDO com o código
   (scripts/teste-prova-mutacoes.js) — isso é barato e acusa o registro que ficou pra trás. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, fork } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const DIR = process.env.MUTACOES_DIR || path.join(RAIZ, 'scripts', 'fixtures', 'mutacoes');   /* MUTACOES_DIR: só pro teste do próprio executor */
const TIMEOUT_MS = parseInt(process.env.MUTACOES_TIMEOUT_MS || '', 10) > 0 ? parseInt(process.env.MUTACOES_TIMEOUT_MS, 10) : 180000;

function carregar(dir, so) {
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    if (so && path.basename(f, '.json') !== so) continue;
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!d || !Array.isArray(d.mutacoes) || !d.mutacoes.length) throw new Error(f + ': fixture sem `mutacoes`');
    for (const m of d.mutacoes) {
      for (const k of ['nome', 'arquivo', 'de', 'para']) if (typeof m[k] !== 'string' || !m[k].length && k !== 'para') throw new Error(f + ': mutação sem `' + k + '`: ' + JSON.stringify(m).slice(0, 80));
      m.testes = (Array.isArray(m.testes) && m.testes.length ? m.testes : d.testes) || [];
      if (!m.testes.length) throw new Error(f + ': mutação "' + m.nome + '" sem teste que a vigie');
    }
    out.push({ nome: path.basename(f, '.json'), origem: d.origem || '', mutacoes: d.mutacoes });
  }
  return out;
}

/* Codex #902: checkout com core.autocrlf=true deixa o fonte em CRLF e a âncora (vinda do JSON) em LF. Casa-se SEMPRE em LF:
   lê o arquivo, normaliza, e na hora de gravar a mutação devolve o fim de linha que o arquivo tinha. */
const lf = (t) => String(t).replace(/\r\n/g, '\n');
function lerLF(p) { const bruto = fs.readFileSync(p, 'utf8'); return { bruto, texto: lf(bruto), crlf: bruto.includes('\r\n') }; }

/* a mutação casa UMA vez no arquivo? (barato — é o que a bateria confere a cada push) */
function conferirAncoras(raiz, fixtures) {
  const problemas = [];
  for (const fx of fixtures) for (const m of fx.mutacoes) {
    const p = path.join(raiz, m.arquivo);
    if (!fs.existsSync(p)) { problemas.push(fx.nome + ' › ' + m.nome + ': o arquivo ' + m.arquivo + ' não existe'); continue; }
    const n = lerLF(p).texto.split(lf(m.de)).length - 1;
    if (n !== 1) problemas.push(fx.nome + ' › ' + m.nome + ': o trecho ' + (n === 0 ? 'SUMIU de ' : 'aparece ' + n + '× em ') + m.arquivo);
    for (const t of m.testes) if (!fs.existsSync(path.join(raiz, t))) problemas.push(fx.nome + ' › ' + m.nome + ': o teste ' + t + ' não existe');
  }
  return problemas;
}

function rodarTeste(dir, teste) {
  /* MUTACAO_EM_CURSO=1: o teste que confere as âncoras das fixtures (teste-prova-mutacoes) pula essa conferência aqui — a
     mutação aplicada tira a própria âncora do lugar e isso contaria como "pega" sem o teste de comportamento rodar (Codex #902) */
  const r = spawnSync(process.execPath, [path.join(dir, teste)], { cwd: dir, encoding: 'utf8', timeout: TIMEOUT_MS, env: Object.assign({}, process.env, { ADMIN_KEY: process.env.ADMIN_KEY || 'prova', MUTACAO_EM_CURSO: '1' }) });
  const saida = String(r.stdout || '') + String(r.stderr || '');
  const travou = r.error && r.error.code === 'ETIMEDOUT';
  /* o que CONTA como detecção: asserção/FALHOU do teste, ou o teste derrubado por um erro de EXECUÇÃO do código mutado
     (TypeError, Error lançado…) — é o teste exercitando o caminho estragado. O que NÃO conta: módulo que não carrega e
     sintaxe quebrada (prova só que a mutação quebrou o arquivo, não que o teste vigia o comportamento). */
  const quebrouCarga = /Cannot find module|SyntaxError|ERR_REQUIRE|ReferenceError: .* is not defined\n\s+at Object\.<anonymous>/.test(saida);
  /* Codex #902: a quebra de carga tem precedência sobre as duas classificações — um teste que apanha o erro e imprime
     FALHOU não prova que vigia o comportamento, só que o módulo não carregou */
  return { codigo: travou ? null : r.status, travou, saida, quebrouCarga, porAssercao: !quebrouCarga && /AssertionError|ERR_ASSERTION|FALHOU/.test(saida), porErro: !quebrouCarga && /\w*Error\b/.test(saida) };   /* TypeError, RangeError, Error… */
}

function copiarArvore() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mutacoes-'));
  for (const item of fs.readdirSync(RAIZ)) {
    if (item === 'node_modules' || item === '.git') continue;
    fs.cpSync(path.join(RAIZ, item), path.join(tmp, item), { recursive: true });
  }
  try { fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(tmp, 'node_modules'), 'dir'); } catch (e) {}
  return tmp;
}

/* a conta final, a mesma com um processo ou com vários */
function fechar(rel, so) {
  /* Codex #902: filtro que não casa com mutação nenhuma não é "tudo pego" — é erro (nome errado, mutação renomeada) */
  const total = rel.pegas + rel.escaparam.length + rel.desatualizadas.length + rel.inconclusivas.length;
  if (so && total === 0 && !rel.controle.length) { rel.filtroVazio = true; rel.controle.push('o filtro --so=' + so + ' não casou com mutação nenhuma'); }
  rel.ok = !rel.escaparam.length && !rel.desatualizadas.length && !rel.inconclusivas.length && !rel.controle.length && !(rel.semRodar || []).length;
  return rel;
}

/* roda as mutações numa cópia; devolve o relatório. `opts.rodar` só pra teste (troca o executor) */
function provar(fixtures, opts) {
  const o = opts || {};
  const log = o.log || ((m) => console.log(m));
  const tmp = o.dir || copiarArvore();
  const executar = o.rodar || ((teste) => rodarTeste(tmp, teste));
  const rel = { pegas: 0, escaparam: [], desatualizadas: [], inconclusivas: [], controle: [] };
  try {
    for (const fx of fixtures) {
      log('── ' + fx.nome + (fx.origem ? ' — ' + fx.origem : '') + ' (' + fx.mutacoes.length + ')');
      /* controle positivo: os testes desta fixture passam no código correto */
      const testesFx = Array.from(new Set(fx.mutacoes.flatMap((m) => m.testes)));
      let controleOk = true;
      for (const t of testesFx) { const r = executar(t); if (r.codigo !== 0) { controleOk = false; rel.controle.push(fx.nome + ': ' + t + ' JÁ FALHA no código correto' + (r.travou ? ' (travou)' : '')); log('✗ controle: ' + t + ' falha no código correto — as mutações desta fixture não valem'); } }
      if (!controleOk) continue;
      for (const m of fx.mutacoes) {
        if (o.so && !m.nome.includes(o.so)) continue;
        const p = path.join(tmp, m.arquivo);
        if (!fs.existsSync(p)) { rel.desatualizadas.push(fx.nome + ' › ' + m.nome + ' (arquivo sumiu)'); log('✗ desatualizada: ' + m.nome + ' — ' + m.arquivo + ' não existe'); continue; }
        const { bruto: original, texto, crlf } = lerLF(p);
        const n = texto.split(lf(m.de)).length - 1;
        if (n !== 1) { rel.desatualizadas.push(fx.nome + ' › ' + m.nome + (n === 0 ? ' (trecho sumiu)' : ' (trecho ' + n + '×)')); log('✗ desatualizada: ' + m.nome + ' — o trecho ' + (n === 0 ? 'sumiu' : 'aparece ' + n + '×')); continue; }
        const mutado = texto.replace(lf(m.de), () => lf(m.para));
        fs.writeFileSync(p, crlf ? mutado.replace(/\n/g, '\r\n') : mutado);
        try {
          let veredito = null;
          if (p.endsWith('.js')) { const c = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' }); if (c.status !== 0) veredito = { tipo: 'inconclusiva', por: 'a mutação não compila' }; }
          if (!veredito) {
            for (const t of m.testes) {
              const r = executar(t);
              if (r.codigo === 0) continue;
              if (r.travou) { veredito = { tipo: 'inconclusiva', por: t + ' travou (timeout)' }; break; }
              if (r.quebrouCarga) { veredito = { tipo: 'inconclusiva', por: t + ' caiu porque um módulo não carregou/sintaxe (' + r.saida.trim().split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 100) + ')' }; break; }
              if (!r.porAssercao && !r.porErro) { veredito = { tipo: 'inconclusiva', por: t + ' caiu sem asserção nem erro de execução (' + r.saida.trim().split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 120) + ')' }; break; }
              veredito = { tipo: 'pegou', por: t + (r.porAssercao ? '' : ' (por erro de execução)') }; break;
            }
          }
          if (!veredito) { rel.escaparam.push(fx.nome + ' › ' + m.nome); log('✗ ESCAPOU: ' + m.nome); }
          else if (veredito.tipo === 'inconclusiva') { rel.inconclusivas.push(fx.nome + ' › ' + m.nome + ': ' + veredito.por); log('✗ não conclusiva: ' + m.nome + ' — ' + veredito.por); }
          else { rel.pegas++; log('✓ pega: ' + m.nome + ' → ' + path.basename(veredito.por)); }
        } finally { fs.writeFileSync(p, original); }
      }
    }
  } finally { if (!o.dir) { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} } }
  return o.parcial ? rel : fechar(rel, o.so);
}

/* cada lote tem no máximo tantas mutações: a fixture grande não segura um processo sozinho no fim */
const POR_LOTE = 40;
function emLotes(fixtures) {
  const lotes = [];
  for (const fx of fixtures) for (let i = 0; i < fx.mutacoes.length; i += POR_LOTE) lotes.push({ nome: fx.nome, origem: fx.origem, mutacoes: fx.mutacoes.slice(i, i + POR_LOTE) });
  return lotes;
}
const vazio = () => ({ pegas: 0, escaparam: [], desatualizadas: [], inconclusivas: [], controle: [], semRodar: [] });

/* os lotes entre n processos. Resolve com o mesmo relatório do `provar`, mais `semRodar`. `opts.dir`: a árvore já pronta (só pro teste) */
function provarEmParalelo(fixtures, opts) {
  const o = opts || {}, log = o.log || ((m) => console.log(m)), fila = emLotes(fixtures), rel = vazio(), ate = o.prazoMs ? Date.now() + o.prazoMs : Infinity, vivos = new Set();
  const matar = () => { for (const f of vivos) { try { f.kill('SIGKILL'); } catch (e) { /* já saiu */ } } };
  process.once('exit', matar);
  const processo = () => new Promise((pronto) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prova-'));
    const f = fork(__filename, ['--filho'], { env: Object.assign({}, process.env, { TMPDIR: tmp, TMP: tmp, TEMP: tmp, PROVA_DIR: o.dir || '' }) }); vivos.add(f);
    let lote = null;
    const proximo = () => {
      lote = null;
      if (Date.now() >= ate) { for (const l of fila.splice(0)) rel.semRodar.push(l.nome + ' (' + l.mutacoes.length + ')'); }
      lote = fila.shift() || null;
      if (lote) f.send({ lote, so: o.so || null }); else f.disconnect();
    };
    f.on('message', (m) => {
      if (m.pronto) return proximo();
      for (const l of m.logs) log(l);
      rel.pegas += m.rel.pegas; for (const k of ['escaparam', 'desatualizadas', 'inconclusivas', 'controle']) rel[k].push(...m.rel[k]);
      proximo();
    });
    f.on('exit', (codigo, sinal) => {
      vivos.delete(f); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ }
      if (lote) rel.controle.push(lote.nome + ': o processo caiu no meio do lote (' + (sinal || codigo) + ') — nada dele conta');
      pronto(!!lote || (codigo !== 0));
    });
  });
  /* o processo que caiu é trocado por outro enquanto houver lote; se cair antes de receber um, não insiste pra sempre */
  const vaga = async () => { for (let quedas = 0; quedas < 3; quedas++) { const caiu = await processo(); if (!caiu || !fila.length) return; } };
  return Promise.all(Array.from({ length: Math.max(1, Math.min(o.n || 1, fila.length || 1)) }, vaga)).then(() => {
    process.removeListener('exit', matar);
    for (const l of fila.splice(0)) rel.semRodar.push(l.nome + ' (' + l.mutacoes.length + ')');
    return fechar(rel, o.so);
  });
}
function filho() {
  const dir = process.env.PROVA_DIR ? (() => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'arvore-')); fs.cpSync(process.env.PROVA_DIR, d, { recursive: true }); return d; })() : copiarArvore();
  process.on('message', (m) => { const logs = [], rel = provar([m.lote], { dir, so: m.so, log: (l) => logs.push(l), parcial: true }); process.send({ rel, logs }); });
  process.send({ pronto: true });
}

if (require.main === module && process.argv[2] === '--filho') filho();
else if (require.main === module) {
  const args = process.argv.slice(2);
  const opcao = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').slice(n.length + 3) || null;
  const so = opcao('so'), numero = (n) => { const v = opcao(n); if (v === null) return 0; if (!(Number(v) > 0)) { console.error('--' + n + ' pede um número maior que zero: ' + v); process.exit(1); } return Number(v); };
  const nome = args.find((a) => !a.startsWith('--')) || null, n = Math.trunc(numero('paralelo')), prazoMin = numero('prazo-min');
  const fixtures = carregar(DIR, nome);
  if (!fixtures.length) { console.error('nenhuma fixture' + (nome ? ' chamada ' + nome : '') + ' em ' + DIR); process.exit(1); }
  const t0 = Date.now(), registradas = fixtures.reduce((a, f) => a + f.mutacoes.length, 0);
  const lista = (rotulo, l) => { if (l && l.length) { console.log('\n' + rotulo + ' (' + l.length + '):'); for (const x of l) console.log('  ✗ ' + x); } };
  const fim = (rel) => {
    const total = rel.pegas + rel.escaparam.length + rel.desatualizadas.length + rel.inconclusivas.length;
    /* tudo o que pede gente, junto no fim: no meio de milhares de linhas ninguém acha */
    lista('ESCAPARAM', rel.escaparam); lista('desatualizadas', rel.desatualizadas); lista('não conclusivas', rel.inconclusivas); lista('controle', rel.controle); lista('NÃO RODARAM, faltou tempo', rel.semRodar);
    console.log('\n' + total + (so ? '' : ' de ' + registradas) + ' mutação(ões) em ' + Math.round((Date.now() - t0) / 1000) + ' s: ' + rel.pegas + ' pega(s)');
    console.log(rel.ok ? '✓ todas as mutações registradas são pegas pelos testes' : '✗✗✗ há proteção que não prova o que promete (ou registro pra revisar)');
    process.exit(rel.ok ? 0 : 1);
  };
  if (n > 1 || prazoMin) provarEmParalelo(fixtures, { so, n: n || 1, prazoMs: prazoMin * 60000 }).then(fim).catch((e) => { console.error(e); process.exit(1); });
  else fim(provar(fixtures, { so }));
}

module.exports = { carregar, conferirAncoras, provar, provarEmParalelo, emLotes, rodarTeste, DIR };
