'use strict';
/* 25/12/2026 — A PROVA DE QUE O BACKUP RESTAURA (auditoria do Codex de 25/12, item 20: "em ambiente isolado, restaurar uma cópia completa
   e conferir DRE (lançamentos, anexos, fechados, notas) e a pasta financas/").

   Subir não prova que volta. A senha só está no Render e a cópia leva os tokens das empresas: quem prova é o próprio serviço, sem a cópia
   nem a senha saírem daqui. Numa pasta temporária só dele, apagada no fim dê o que der:
     1. baixa do GitHub a cópia completa mais nova (a que está GUARDADA, não a que acabou de ser gerada);
     2. abre com a BACKUP_CHAVE (a senha errada e o arquivo mexido não abrem) e restaura TUDO; sem espaço em disco pra tudo, só o DRE e
        o Financeiro, e a resposta diz `completa: false`;
     3. confere com o disco de hoje: todo arquivo que não mudou desde a cópia tem que ter voltado, do mesmo tamanho — os do DRE e do
        Financeiro, byte a byte;
     4. lê o DRE restaurado como a tela lê: lançamentos, cada anexo citado, os meses fechados, as notas; e cada documento do Financeiro.

   provar(o) → { ok: true | false | null, copia, copia_de, tamanho_mb, completa, arquivos, comparados, faltando, diferentes, empresas, erros, duracao_s }
     ok false: a cópia NÃO restaura (ou volta faltando) · ok null: não deu pra saber (GitHub fora, sem disco) — nunca é dito "restaura".
     Só contagens e o nome do arquivo no disco (A12.pdf): nada do que está escrito dentro.
   o: { baixar(destino) → { nome, criada, tamanho }, dataDir, senha, inicioDaCopia(nome) → ms | null, listar() → [o que um backup de agora levaria], espacoLivre? } */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const CIFRA = require('./backup-cifra');
const DL = require('./dre-lancamentos');
const DF = require('./dre-fechamento');
const DN = require('./dre-notas');
const FA = require('./financas-arquivo');
const BD = require('./backup-devolucoes');
/* cada arquivo do DRE é aberto pelo MESMO leitor da tela (Codex #1821, 2ª): JSON que abre mas a tela recusa não é "restaurado" */
const LEITORES = { 'dre-config.json': require('./dre-config'), 'dre-apurados.json': require('./dre-apurados'), 'dre-tributos.json': require('./dre-tributos'), 'dre-ie.json': require('./dre-ie'), 'dre-uf.json': require('./dre-uf') };

const PREFIXO = 'backup-prova-', FOLGA = 200 * 1024 * 1024, MAX_ERROS = 12;
/* só ISTO é "não restaura": a cópia que não abre. Qualquer outra falha (GitHub, disco, processo morto, erro nosso) é "não deu pra saber" */
class NaoAbre extends Error {}
/* o que o backup leva e que a auditoria manda conferir por dentro */
const doDinheiro = (rel) => /^cache-offline\/[^/]+\/(dre-[^/]+|financas)(\/|$)/.test(rel);
const semEspaco = (e) => /ENOSPC|EDQUOT|No space left|Disk quota/i.test(String((e && (e.code || '')) + ' ' + (e && e.message)));

/* o tar ao lado do processo, com prioridade baixa (como no backup); `linha` recebe a saída linha a linha */
function rodarTar(args, linha) {
  return new Promise((resolve, reject) => {
    const p = spawn('tar', args, { stdio: ['ignore', linha ? 'pipe' : 'ignore', 'pipe'], env: { ...process.env, LC_ALL: 'C' } });
    let resto = '', erros = '';
    if (linha) { p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { const l = (resto + d).split('\n'); resto = l.pop(); l.forEach(linha); }); }
    p.stderr.setEncoding('utf8'); p.stderr.on('data', (d) => { if (erros.length < 2000) erros += d; });
    p.on('error', reject);
    p.on('close', (c, s) => (c === 0 ? resolve() : reject(new (c == null || semEspaco({ message: erros }) ? Error : NaoAbre)('o pacote não abriu: ' + (erros.trim() || 'tar saiu com ' + (s || c)).slice(0, 200)))));
    try { os.setPriority(p.pid, 19); } catch (e) { /* prioridade normal */ }
  });
}
const sha = async (arq) => { const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(arq), h); return h.digest('hex'); };
async function* andar(dir, rel) {
  let itens; try { itens = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  for (const x of itens) {
    const r = rel ? rel + '/' + x.name : x.name;
    if (x.isDirectory()) yield* andar(path.join(dir, x.name), r); else if (x.isFile()) yield r;
  }
}

/* o DRE e o Financeiro de UMA empresa, lidos da cópia restaurada → { contagens } e os erros em `errar` */
async function conferirEmpresa(dir, emp, errar) {
  const c = { lancamentos: 0, anexos: 0, meses_fechados: 0, notas: 0, documentos_financeiro: 0 };
  const nomes = await fs.promises.readdir(dir);
  const json = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { errar(emp + ': ' + f + ' não abre'); return null; } };
  const tamanho = (f) => { try { return fs.statSync(path.join(dir, f)).size; } catch (e) { return -1; } };
  for (const f of nomes) {
    if (!/^dre-.*\.json$/.test(f) || f === 'dre-lancamentos.json') continue;
    if (!Object.prototype.hasOwnProperty.call(LEITORES, f)) { json(f); continue; }
    const r = LEITORES[f].ler(path.join(dir, f)); if (!r.ok) errar(emp + ': ' + f + ' não abre (' + r.erro + ')');
  }
  if (nomes.includes('dre-lancamentos.json')) {
    const r = DL.fiscais(DL.arquivo(dir)); if (!r.ok) errar(emp + ': os lançamentos não abrem (' + r.erro + ')');
    const d = r.ok ? json('dre-lancamentos.json') : null;   /* o que a tela recusa não é percorrido (Codex #1821) */
    for (const l of (d && Array.isArray(d.lancamentos) ? d.lancamentos : [])) {
      c.lancamentos++;
      for (const a of l.anexos || []) { c.anexos++; if (tamanho('dre-anexos/' + a.id + '.' + a.ext) !== a.bytes) errar(emp + ': o anexo ' + a.id + ' não voltou inteiro'); }
    }
  }
  if (nomes.includes('dre-fechados')) for (const f of await fs.promises.readdir(path.join(dir, 'dre-fechados'))) {
    const m = /^(\d{4}-\d{2})\.json$/.exec(f); if (!m) continue;
    const r = DF.ler(dir, m[1]); if (r.ok && r.versoes) c.meses_fechados++; else errar(emp + ': o mês fechado ' + m[1] + ' não abre');
  }
  if (nomes.includes('dre-notas')) for (const f of await fs.promises.readdir(path.join(dir, 'dre-notas'))) {
    if (!/\.txt$/.test(f)) continue;
    const t = await fs.promises.readFile(path.join(dir, 'dre-notas', f), 'utf8');
    /* a última linha sem quebra é a cortada por uma queda: a dre-notas também não conta */
    for (const l of t.slice(0, t.lastIndexOf('\n') + 1).split('\n')) {
      if (!l) continue;
      try { JSON.parse(l.split('\t').slice(2).join('\t')); if (f !== 'eventos.txt') c.notas++; } catch (e) { errar(emp + ': dre-notas/' + f + ' tem linha ilegível'); break; }
    }
    if (f === 'eventos.txt') continue;
    let m; try { m = DN.doMes(dir, f.slice(0, -4)); } catch (e) { m = { erro: 'a soma do mês não fecha' }; }
    if (m.erro) errar(emp + ': as notas de ' + f.slice(0, -4) + ' não abrem (' + m.erro + ')');
  }
  if (nomes.includes('financas')) {
    const d = FA.lista(dir); if (!d.ok) errar(emp + ': o Financeiro não abre (' + d.erro + ')');   /* o leitor da tela (Codex #1821, 3ª) */
    for (const x of d.ok ? d.docs : []) {
      c.documentos_financeiro++;
      const f = 'financas/' + x.id + '.' + x.ext;
      if (tamanho(f) < 0 || await sha(path.join(dir, f)) !== x.sha) errar(emp + ': o documento ' + x.id + ' do Financeiro não voltou inteiro');
    }
  }
  return c;
}

async function provar(o) {
  const t0 = Date.now(), base = path.basename(o.dataDir), erros = [];
  let nErros = 0;
  const errar = (t) => { nErros++; if (erros.length < MAX_ERROS) erros.push(String(t).slice(0, 200)); };
  const r = { em: null, ok: null, copia: null, copia_de: null, tamanho_mb: null, completa: null, arquivos: 0, comparados: 0, faltando: 0, diferentes: 0, empresas: {}, erros };
  /* a prova que o processo morto deixou pela metade tem os tokens abertos: sai antes da nova */
  for (const n of fs.readdirSync(os.tmpdir())) if (n.startsWith(PREFIXO)) { try { fs.rmSync(path.join(os.tmpdir(), n), { recursive: true, force: true }); } catch (e) { /* segue */ } }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), PREFIXO));   /* 0700: só este usuário entra */
  try {
    const pacote = path.join(tmp, 'copia');
    let info; try { info = await o.baixar(pacote); } catch (e) { throw new Error('não baixei a cópia: ' + ((e && e.message) || e)); }
    r.copia = info.nome; r.copia_de = info.criada; r.tamanho_mb = +(info.tamanho / 1048576).toFixed(1);
    if (fs.statSync(pacote).size !== info.tamanho) throw new Error('a cópia não veio inteira do GitHub');
    let tgz = pacote;
    if (/\.enc$/.test(info.nome)) {
      if (!o.senha) throw new Error('sem a BACKUP_CHAVE não dá pra abrir a cópia');
      tgz = path.join(tmp, 'copia.tar.gz'); 
      try { await CIFRA.decifrarArquivo(pacote, o.senha, tgz); } catch (e) { throw semEspaco(e) ? e : new NaoAbre(e.message); }
      fs.unlinkSync(pacote);
    }
    let soma = 0; await rodarTar(['-tvzf', tgz], (l) => { const m = /^-\S+\s+\S+\s+(\d+)\s/.exec(l); if (m) soma += Number(m[1]); });
    const livre = o.espacoLivre ? await o.espacoLivre(tmp) : await fs.promises.statfs(tmp).then((s) => Number(s.bavail) * Number(s.bsize));
    r.completa = livre > soma * 1.3 + FOLGA;
    const fora = path.join(tmp, 'restaurado'); fs.mkdirSync(fora);
    await rodarTar(['-xzf', tgz, '-C', fora, '--no-same-owner'].concat(r.completa ? [] : ['--wildcards', '--exclude=' + base + '/arquivo-*', base + '/cache-offline/*/dre-*', base + '/cache-offline/*/financas*']))
      .catch((e) => { if (!r.completa && /Not found in archive/.test(e.message)) return; throw e; });   /* sem espaço e sem DRE: nada a tirar */
    const volta = path.join(fora, base);
    for await (const x of andar(volta, '')) if (x) r.arquivos++;
    if (!r.arquivos && r.completa) errar('a cópia voltou vazia');
    /* o disco de hoje × a cópia: só o que não muda desde antes de ela começar (o relógio do conteúdo e o da troca de nome) */
    const corte = o.inicioDaCopia(info.nome) || Date.parse(info.criada) - 30 * 60000;
    /* o serviço segue vivo: o arquivo salvo ENQUANTO era conferido não é diferença (Codex #1821) — olha o relógio dele de novo */
    const parado = async (vivo) => { try { const x = await fs.promises.stat(vivo); return Math.max(x.mtimeMs, x.ctimeMs) < corte; } catch (e) { return false; } };
    for (const rel of await o.listar()) {
      if (!r.completa && !doDinheiro(rel)) continue;
      const vivo = path.join(o.dataDir, rel);
      let a; try { a = await fs.promises.stat(vivo); } catch (e) { continue; }   /* saiu agora */
      if (!a.isFile() || !(Math.max(a.mtimeMs, a.ctimeMs) < corte)) continue;
      r.comparados++;
      let b = null; try { b = await fs.promises.stat(path.join(volta, rel)); } catch (e) { b = null; }
      if (!b) { if (!await parado(vivo)) { r.comparados--; continue; } r.faltando++; if (doDinheiro(rel)) errar('não voltou: ' + rel.replace('cache-offline/', '')); continue; }
      let igual = a.size === b.size;
      if (igual && doDinheiro(rel)) { try { igual = await sha(vivo) === await sha(path.join(volta, rel)); } catch (e) { if (await parado(vivo)) throw e; igual = false; } }
      if (!igual) { if (!await parado(vivo)) { r.comparados--; continue; } r.diferentes++; if (doDinheiro(rel)) errar('voltou diferente: ' + rel.replace('cache-offline/', '')); }
    }
    if (r.faltando) errar(r.faltando + ' arquivo(s) não voltaram');
    if (r.diferentes) errar(r.diferentes + ' arquivo(s) voltaram diferentes');
    const lojas = path.join(volta, 'cache-offline');
    for (const x of fs.existsSync(lojas) ? fs.readdirSync(lojas, { withFileTypes: true }) : []) if (x.isDirectory()) r.empresas[x.name] = await conferirEmpresa(path.join(lojas, x.name), x.name, errar);
    /* a cópia das tabelas do Devoluções vai dentro desta: também tem que voltar abrindo, tabela por tabela */
    if (r.completa && fs.existsSync(path.join(volta, BD.PASTA))) r.devolucoes = await BD.conferirGuardadas(path.join(volta, BD.PASTA), errar);
    r.ok = nErros === 0;
  } catch (e) {
    r.ok = e instanceof NaoAbre || nErros > 0 ? false : null;   /* o defeito já confirmado não vira "não sei" por causa do que veio depois */
    errar((e && e.message) || e);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  r.em = new Date().toISOString(); r.duracao_s = +((Date.now() - t0) / 1000).toFixed(1);
  return r;
}

module.exports = { provar, PREFIXO };
