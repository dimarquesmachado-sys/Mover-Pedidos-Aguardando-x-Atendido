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
   o: { baixar(destino) → { nome, criada, tamanho }, dataDir, senha, inicioDaCopia(nome) → ms | null, excluidos: [], espacoLivre? } */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const CIFRA = require('./backup-cifra');
const DL = require('./dre-lancamentos');
const DF = require('./dre-fechamento');

const PREFIXO = 'backup-prova-', FOLGA = 200 * 1024 * 1024, MAX_ERROS = 12;
/* só ISTO é "não restaura": a cópia que não abre. Qualquer outra falha (GitHub, disco, processo morto, erro nosso) é "não deu pra saber" */
class NaoAbre extends Error {}
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/* o que o backup leva e que a auditoria manda conferir por dentro */
const doDinheiro = (rel) => /^cache-offline\/[^/]+\/(dre-[^/]+|financas)(\/|$)/.test(rel);
/* a exclusão do tar (`--exclude`): o curinga também cobre a barra, não tem âncora (vale a partir de qualquer pasta) e a pasta excluída leva o que há dentro */
function padraoTar(p) {
  const re = String(p).replace(/\/+$/, '').split('').map((ch) => (ch === '*' ? '.*' : ch === '?' ? '.' : ch.replace(/[.+^${}()|\\[\]]/g, '\\$&'))).join('');
  const rx = new RegExp('^' + re + '$');
  return (completo) => { const seg = completo.split('/'); for (let i = 0; i < seg.length; i++) for (let j = i + 1; j <= seg.length; j++) if (rx.test(seg.slice(i, j).join('/'))) return true; return false; };
}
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
  for (const f of nomes) if (/^dre-.*\.json$/.test(f) && f !== 'dre-lancamentos.json') json(f);
  if (nomes.includes('dre-lancamentos.json')) {
    const r = DL.fiscais(DL.arquivo(dir)); if (!r.ok) errar(emp + ': os lançamentos não abrem (' + r.erro + ')');
    const d = json('dre-lancamentos.json');
    /* arquivo reprovado na validação não se percorre: a corrupção já confirmada segue sendo ok:false, não um erro nosso */
    for (const l of (r.ok && d && Array.isArray(d.lancamentos) ? d.lancamentos : [])) {
      c.lancamentos++;
      if (!ehObj(l)) continue;
      for (const a of Array.isArray(l.anexos) ? l.anexos : []) { if (!ehObj(a)) continue; c.anexos++; if (tamanho('dre-anexos/' + a.id + '.' + a.ext) !== a.bytes) errar(emp + ': o anexo ' + a.id + ' não voltou inteiro'); }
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
  }
  if (nomes.includes('financas')) {
    const d = json('financas/indice.json');
    if (d && !Array.isArray(d.docs)) errar(emp + ': financas/indice.json sem a lista');
    for (const x of (d && Array.isArray(d.docs) ? d.docs : [])) {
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
    const padroes = (o.excluidos || []).map(padraoTar);
    const excluido = (rel) => /(\.tmp|\.log)$/.test(rel) || rel.split('/').includes('lost+found') || padroes.some((f) => f(base + '/' + rel));
    for await (const rel of andar(o.dataDir, '')) {
      if (excluido(rel) || (!r.completa && !doDinheiro(rel))) continue;
      const vivo = path.join(o.dataDir, rel);
      let a; try { a = await fs.promises.stat(vivo); } catch (e) { continue; }   /* saiu agora */
      if (!(Math.max(a.mtimeMs, a.ctimeMs) < corte)) continue;
      r.comparados++;
      let b = null; try { b = await fs.promises.stat(path.join(volta, rel)); } catch (e) { b = null; }
      if (!b) { r.faltando++; if (doDinheiro(rel)) errar('não voltou: ' + rel.replace('cache-offline/', '')); continue; }
      let difere = a.size !== b.size;
      if (!difere && doDinheiro(rel)) {
        const h = await sha(vivo);
        /* salvo no meio da leitura: o disco de hoje já não é o que a cópia viu — descarta a comparação */
        let a2; try { a2 = await fs.promises.stat(vivo); } catch (e) { r.comparados--; continue; }
        if (a2.mtimeMs !== a.mtimeMs || a2.ctimeMs !== a.ctimeMs || a2.size !== a.size || a2.ino !== a.ino) { r.comparados--; continue; }
        difere = h !== await sha(path.join(volta, rel));
      }
      if (difere) { r.diferentes++; if (doDinheiro(rel)) errar('voltou diferente: ' + rel.replace('cache-offline/', '')); }
    }
    if (r.faltando) errar(r.faltando + ' arquivo(s) não voltaram');
    if (r.diferentes) errar(r.diferentes + ' arquivo(s) voltaram diferentes');
    const lojas = path.join(volta, 'cache-offline');
    for (const x of fs.existsSync(lojas) ? fs.readdirSync(lojas, { withFileTypes: true }) : []) if (x.isDirectory()) r.empresas[x.name] = await conferirEmpresa(path.join(lojas, x.name), x.name, errar);
    r.ok = nErros === 0;
  } catch (e) {
    r.ok = e instanceof NaoAbre ? false : null;
    errar((e && e.message) || e);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  r.em = new Date().toISOString(); r.duracao_s = +((Date.now() - t0) / 1000).toFixed(1);
  return r;
}

module.exports = { provar, PREFIXO };
