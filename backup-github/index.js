// ════════════════════════════════════════════════════════════════════════════
//  BACKUP-GITHUB — backup diário do disco /data pro GitHub (repo privado)
//  via GITHUB RELEASES (aguenta até 2GB por arquivo, ao contrário da API de
//  conteúdo que trava em ~50MB).
// ────────────────────────────────────────────────────────────────────────────
//  Por que existe: TODO o estado do serviço mora no disco /data (tokens Bling/ML
//  das 3 empresas, cache dos checkouts, conferidos, histórico, reenvios, mapas
//  Madeira, ponto...). É um disco ÚNICO no Render. Se corromper/sumir, a
//  reconstrução leva dias (re-autorizar token por token, da China).
//
//  DOIS MODOS de backup:
//   • COMPLETO  → zipa o /data inteiro (cache de etiquetas incluso). Pesado, mas
//                 restauração 100%. É o do cron diário (default).
//   • ESSENCIAL → só o que NÃO se regenera sozinho (tokens, conferidos, histórico,
//                 mapas, natureza, respostas, O WMS do galpão). Uns poucos MB. Exclui o
//                 cache de cada pedido (a pasta do pedido no cache-offline: etiqueta,
//                 DANFE, o pedido.json — e o manifest.json, o índice delas: o ciclo
//                 rebaixa tudo do Bling/ML sozinho) e o
//                 arquivo dos finalizados. (Revisão de 08/12: antes excluía o cache-offline
//                 INTEIRO, e lá também moram os conferidos e o WMS — contagem, listas de
//                 separação, notas a guardar, a trava: o essencial restaurado vinha sem eles.)
//                 Use /backup-github/run?tipo=essencial pra um backup levinho.
//
//  ENVS (o token NUNCA fica no código — só no Render):
//    BACKUP_GITHUB_TOKEN   → PAT (fine-grained) com Contents:Read/Write NO REPO DE BACKUP
//    BACKUP_GITHUB_REPO    → "dono/repo" (default: dimarquesmachado-sys/Backup-Mover-Pedidos)
//    BACKUP_GITHUB_BRANCH  → branch alvo das tags (default: main)
//    BACKUP_APELIDO        → prefixo (default: checkout) → checkout-backup-2026-07-15.tar.gz
//    BACKUP_DATA_DIR       → o que zipar (default /data)
//    BACKUP_RETENCAO_DIAS  → quantos manter (default 30)
//    BACKUP_CRON           → horário (default '0 3 * * *' = 03:00 America/Sao_Paulo)
//    BACKUP_TIPO_CRON      → 'completo' (default) ou 'essencial' — o que o cron diário faz
//    BACKUP_EXCLUIR        → padrões extras pra excluir (separados por vírgula)
//    BACKUP_CHAVE          → 15/11 (Codex P2-8): senha (≥ 32 caracteres) que CIFRA o backup antes de subir (AES-256-GCM).
//                            O /data tem token do Bling/ML das três empresas: no GitHub só entra cifrado. Sem a chave o
//                            backup NÃO sobe (erro dito no /health), a menos que BACKUP_SEM_CIFRA=1 (decisão explícita).
//                            Pra abrir: node scripts/backup-decifrar.js <arquivo.enc> (com BACKUP_CHAVE no ambiente).
//
//  Rotas (atrás da trava ADMIN_KEY do root — exigem ?k=ADMIN_KEY):
//    GET /backup-github/health              → status
//    GET /backup-github/testar             → confere token/repo (sem gravar)
//    GET /backup-github/run                → backup COMPLETO agora
//    GET /backup-github/run?tipo=essencial → backup ESSENCIAL agora (levinho)
//    GET /backup-github/listar             → lista os backups (releases) do repo
// ════════════════════════════════════════════════════════════════════════════
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { once } = require('events');
const { pipeline } = require('stream/promises');
const { spawn } = require('child_process');
const fetch = require('node-fetch');

const DATA_DIR      = process.env.BACKUP_DATA_DIR || '/data';
const RETENCAO_DIAS = Number(process.env.BACKUP_RETENCAO_DIAS || 30);
const CRON_EXPR     = process.env.BACKUP_CRON || '0 3 * * *';
const TIPO_CRON     = (process.env.BACKUP_TIPO_CRON || 'completo').toLowerCase() === 'essencial' ? 'essencial' : 'completo';
const APELIDO       = (process.env.BACKUP_APELIDO || 'checkout').replace(/[^a-z0-9_-]/gi, '');
const REPO          = process.env.BACKUP_GITHUB_REPO || 'dimarquesmachado-sys/Backup-Mover-Pedidos';
const BRANCH        = process.env.BACKUP_GITHUB_BRANCH || 'main';
const PREFIXO       = APELIDO + '-backup-';

// cache que se REGENERA sozinho (etiquetas ZPL/PDF, DANFEs, docs de finalizados).
// No modo ESSENCIAL isso fica de fora — é o que pesa e não precisa de backup.
const EXCLUIR_ESSENCIAL = ['arquivo-girassol', 'arquivo-good', 'arquivo-ambtotal'];
/* (revisão de 08/12) no cache-offline de cada empresa, só o CACHE DOS PEDIDOS fica de fora do essencial: a pasta de cada pedido
   (o nome é o id do pedido, só dígitos) e o manifest.json, o índice delas — o resto (conferidos, reservas, resgates, o WMS:
   galpao-estoque, galpao-separacao, galpao-entradas, galpao-guardados, galpao-trava-separacao, galpao-aprovacoes…) é estado
   que não volta sozinho. As pastas são lidas na hora do backup, uma a uma (o `--exclude` de cada uma, sem curinga: nada que
   não seja pasta de pedido sai por engano).
   O manifesto vai junto com as pastas (Codex #1187): o ciclo pula o pedido que o manifesto diz pronto (tem_etiqueta + schema)
   sem olhar se a pasta existe — restaurado sem elas, nenhum pedido seria refeito e o /pedido/<id> daria 404. Sem o manifesto,
   o ciclo refaz todos, como numa instalação nova. → ['cache-offline/<emp>/manifest.json', 'cache-offline/<emp>/<id>'…] */
const CACHE_PEDIDOS = 'cache-offline';
function cacheDosPedidos() {
  const raiz = path.join(DATA_DIR, CACHE_PEDIDOS), r = [];
  let emps = [];
  try { emps = fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch (e) { return r; }
  for (const emp of emps) {
    r.push(CACHE_PEDIDOS + '/' + emp.name + '/manifest.json');
    let itens = [];
    try { itens = fs.readdirSync(path.join(raiz, emp.name), { withFileTypes: true }); } catch (e) { continue; }
    for (const it of itens) if (it.isDirectory() && /^\d+$/.test(it.name)) r.push(CACHE_PEDIDOS + '/' + emp.name + '/' + it.name);
  }
  return r;
}
const EXCLUIR_EXTRA = (process.env.BACKUP_EXCLUIR || '').split(',').map(s => s.trim()).filter(Boolean);

let ultimo = { em: null, ok: null, tipo: null, arquivo: null, tamanho_mb: null, erro: null, apagados: 0 };
/* 15/11 (auditoria do Codex, P2 nº 8): o backup subia pra onde a env mandasse, sem olhar se o destino era PRIVADO, e em claro
   — o /data leva os tokens do Bling e do ML das três empresas, o ponto, os conferidos. Agora, antes de qualquer upload:
   (1) o repo de destino tem que responder `private: true` (404/erro/público = aborta, nada sobe); (2) o arquivo é CIFRADO
   com BACKUP_CHAVE (AES-256-GCM; peça lib/backup-cifra) — sem chave não sobe, salvo BACKUP_SEM_CIFRA=1 dito pelo dono. */
const CIFRA = require('../lib/backup-cifra');
const { lerChaveAdmin } = require('../lib/http/chave-admin');
const PROVA = require('../lib/backup-prova');   /* 25/12 (item 20 da auditoria): a cópia guardada restaura? */
const ESTADO = require('../lib/backup-estado');   /* 25/12: o resultado sobrevive ao deploy e vira aviso */
let destino = { conferido_em: null, privado: null, erro: null };
function chaveCifra() { return process.env.BACKUP_CHAVE || ''; }
/* 25/12: o /testar dizia "ok" pra uma senha curta demais, que o backup recusa na hora de cifrar — diz o tamanho mínimo, nunca a senha */
function situacaoCifra() {
  const c = chaveCifra();
  if (c) return c.length >= CIFRA.MIN_SENHA ? 'ok' : 'BACKUP_CHAVE curta demais (precisa de ' + CIFRA.MIN_SENHA + ' caracteres ou mais) — o backup não vai subir';
  return semCifraAutorizado() ? 'em claro (autorizado)' : 'falta BACKUP_CHAVE — o backup não vai subir';
}
function semCifraAutorizado() { return process.env.BACKUP_SEM_CIFRA === '1'; }
async function conferirDestinoPrivado(sinal) {
  const r = await ghJson('GET', `${API}/repos/${REPO}`, undefined, sinal);
  destino = { conferido_em: new Date().toISOString(), privado: r.status === 200 && r.body ? r.body.private === true && r.body.visibility !== 'public' : null,
    erro: r.status === 200 ? null : (r.status === 404 ? 'repo ' + REPO + ' não encontrado (nome errado? token sem acesso?)' : 'GitHub respondeu ' + r.status + ' ao conferir o repo') };
  if (destino.erro) throw new Error('destino não conferido: ' + destino.erro + ' — nada sobe');
  if (destino.privado !== true) throw new Error('destino ' + REPO + ' NÃO é privado — o backup leva tokens das empresas e não sobe pra repo público');
  return destino;
}

function token() { return process.env.BACKUP_GITHUB_TOKEN || ''; }
function estaConfigurado() { return !!token() && !!REPO; }
const API = 'https://api.github.com';
const UPLOADS = 'https://uploads.github.com';
function headers(extra) {
  return Object.assign({ 'Authorization': 'token ' + token(), 'Accept': 'application/vnd.github+json', 'User-Agent': 'mover-pedidos-backup' }, extra || {});
}
function dataDeHoje() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
}

/* 25/12: o tar rodava com spawnSync — o processo INTEIRO (as telas, os crons das três empresas) parava até ele acabar, e o que
   estava marcado pras 03:00:00 se perdia sem aviso (a vigia do ML Full, #1786). Agora ele roda ao lado, com prioridade baixa.
   Com o serviço vivo, um arquivo pode mudar ou sumir enquanto é lido: o tar avisa e sai com 1, mas o pacote está fechado e
   inteiro — isso não é falha (é contado em `mudaram_durante`). Qualquer OUTRA linha, ou outro código de saída, é falha. */
const AVISO_TAR = /: (file changed as we read it|File removed before we read it|File shrank by \d+ bytes?; padding with zeros)$/;
function rodarTar(args, entrada, saida) {
  return new Promise((resolve, reject) => {
    const p = spawn('tar', args, { stdio: ['pipe', saida ? 'pipe' : 'ignore', 'pipe'], env: { ...process.env, LC_ALL: 'C' } });   /* LC_ALL: os avisos em inglês, os que AVISO_TAR conhece */
    let resto = '', erros = '', avisos = 0;
    const linha = (l) => { if (!l.trim()) return; if (AVISO_TAR.test(l)) avisos++; else if (erros.length < 2000) erros += l + '\n'; };
    if (saida) { let r = ''; p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { const ls = (r + d).split('\n'); r = ls.pop(); ls.forEach((l) => saida(l)); }); }
    p.on('error', reject);
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', (d) => { const ls = (resto + d).split('\n'); resto = ls.pop(); ls.forEach(linha); });
    p.stdin.on('error', () => {});   /* o tar que morre antes de ler a lista: quem conta é o 'close' */
    p.on('close', (codigo, sinal) => {
      linha(resto);
      if (codigo === 0 || (codigo === 1 && avisos && !erros)) return resolve({ avisos });
      reject(new Error('falha no tar: ' + (erros.trim() || 'saiu com ' + (sinal || codigo)).slice(0, 300)));
    });
    try { os.setPriority(p.pid, 19); } catch (e) { /* sem permissão: roda na prioridade normal */ }
    p.stdin.end(entrada || '');
  });
}

const exclusoesDeSempre = () => ['--exclude=*.tmp', '--exclude=*.log', '--exclude=lost+found'].concat(EXCLUIR_EXTRA.map((e) => '--exclude=' + e));
/* o que um backup completo de AGORA levaria, dito pelo próprio tar com as MESMAS exclusões (Codex #1821: reescrever a regra dele à mão
   errava o curinga, e o arquivo deixado de fora de propósito virava "não voltou"). Pra /dev/null o tar só anda pelas pastas, não lê */
async function listarOQueEntra() {
  const base = path.basename(DATA_DIR) + '/', l = [];
  await rodarTar(exclusoesDeSempre().concat('--quoting-style=literal', '-cvf', '/dev/null', '-C', path.dirname(DATA_DIR), path.basename(DATA_DIR)), '',
    (x) => { if (x.startsWith(base) && !x.endsWith('/')) l.push(x.slice(base.length)); });
  return l;
}

// ── zipa o /data num .tar.gz temporário ─────────────────────────────────────
async function gerarTar(tipo) {
  if (!fs.existsSync(DATA_DIR)) throw new Error('diretório ' + DATA_DIR + ' não existe');
  const nome = APELIDO + '-' + (tipo === 'essencial' ? 'essencial' : 'backup') + '-' + dataDeHoje() + '.tar.gz';
  const destino = path.join(os.tmpdir(), nome);
  const pai = path.dirname(DATA_DIR);
  const base = path.basename(DATA_DIR);
  const args = exclusoesDeSempre();
  /* (08/12) a lista do essencial vai pela entrada do tar (`--exclude-from=-`), não pela linha de comando: uma pasta por pedido,
     e com ~45 mil a linha de comando estoura (E2BIG) e o backup não sai */
  const fora = tipo === 'essencial' ? EXCLUIR_ESSENCIAL.concat(cacheDosPedidos()).map((e) => base + '/' + e) : [];
  if (fora.length) args.push('--exclude-from=-');
  args.push('-czf', destino, '-C', pai, base);
  let r;
  try { r = await rodarTar(args, fora.length ? fora.join('\n') + '\n' : ''); }
  catch (e) { try { fs.unlinkSync(destino); } catch (e2) {} throw e; }   /* falhou no meio: não deixa pacote pela metade no tmp */
  return { destino, nome, tamanho: fs.statSync(destino).size, mudaram: r.avisos };
}

// ── GitHub Releases API ─────────────────────────────────────────────────────
/* `sinal` (AbortSignal, opcional): quem tem prazo cancela a chamada de verdade, em vez de largá-la pendurada */
async function ghJson(method, url, body, sinal) {
  const r = await fetch(url, { method, signal: sinal, headers: headers({ 'Content-Type': 'application/json' }), body: body ? JSON.stringify(body) : undefined });
  const b = r.status === 204 ? null : await r.json().catch(() => null);
  return { status: r.status, ok: r.ok, body: b };
}

// cria (ou reusa) uma release com a tag do dia
async function garantirRelease(tag, sinal) {
  let r = await ghJson('GET', `${API}/repos/${REPO}/releases/tags/${tag}`, undefined, sinal);
  if (r.status === 200 && r.body && r.body.id) return r.body;
  r = await ghJson('POST', `${API}/repos/${REPO}/releases`, {
    tag_name: tag, target_commitish: BRANCH, name: 'Backup ' + tag,
    body: 'Backup automático do /data — ' + tag, draft: false, prerelease: false
  }, sinal);
  if (!r.ok) throw new Error('criar release ' + r.status + ': ' + ((r.body && r.body.message) || '') + (r.body && r.body.errors ? ' — ' + JSON.stringify(r.body.errors) : ''));
  return r.body;
}

// remove um asset (se já existir com o mesmo nome, pra sobrescrever num 2º run no dia)
async function apagarAssetSeExiste(release, nomeAsset) {
  const assets = (release && release.assets) || [];
  for (const a of assets) {
    if (a.name === nomeAsset) {
      await fetch(`${API}/repos/${REPO}/releases/assets/${a.id}`, { method: 'DELETE', headers: headers() }).catch(() => {});
    }
  }
}

// faz upload binário do arquivo pro release (endpoint uploads.github.com, aguenta arquivos grandes)
async function subirAsset(release, caminhoLocal, nomeAsset, sinal) {
  const url = `${UPLOADS}/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(nomeAsset)}`;
  const stat = fs.statSync(caminhoLocal);
  /* 25/12: o arquivo é ABERTO antes de chamar o GitHub. O upload que falhava na hora apagava o temporário antes de ele abrir, e o
     erro do fluxo, sem ninguém ouvindo, derrubava o serviço */
  const corpo = fs.createReadStream(caminhoLocal);
  await once(corpo, 'open');
  try {
    const r = await fetch(url, {
      method: 'POST', signal: sinal,
      headers: headers({ 'Content-Type': 'application/gzip', 'Content-Length': String(stat.size) }),
      body: corpo
    });
    const b = await r.json().catch(() => null);
    if (!r.ok) throw new Error('upload asset ' + r.status + ': ' + ((b && b.message) || 'erro'));
    return b;
  } finally { corpo.destroy(); }
}

// lista releases de backup (tags que começam com o prefixo do apelido)
async function listarReleases() {
  const r = await ghJson('GET', `${API}/repos/${REPO}/releases?per_page=100`);
  if (!Array.isArray(r.body)) return [];
  return r.body.filter(rel => (rel.tag_name || '').startsWith(PREFIXO));
}

// apaga releases (e suas tags) além da retenção — pela data na tag
/* 25/12: as MANTER_MINIMO cópias completas mais novas ficam SEMPRE, seja qual for a idade. O backup ficou 40 dias parado: a 1ª
   cópia que desse certo apagaria de uma vez as 31 que existiam, e sobraria só ela. Só conta a que tem arquivo (o envio que
   falha deixa a release vazia) e não o essencial, que não traz tudo. */
const MANTER_MINIMO = 7;
function copiasIntocaveis(rels) {
  const data = (rel) => ((rel.tag_name || '').match(/(\d{4}-\d{2}-\d{2})$/) || [])[1] || null;
  return new Set(rels.filter((rel) => data(rel) && (rel.assets || []).some((a) => a.size > 0 && (!a.state || a.state === 'uploaded')))
    .sort((a, b) => (data(a) < data(b) ? 1 : -1)).slice(0, MANTER_MINIMO).map((rel) => rel.id));
}
async function limparAntigos() {
  const rels = await listarReleases();
  const intocaveis = copiasIntocaveis(rels);
  const corte = new Date(Date.now() - RETENCAO_DIAS * 86400000).toISOString().slice(0, 10);
  let apagados = 0;
  for (const rel of rels) {
    const m = (rel.tag_name || '').match(/(\d{4}-\d{2}-\d{2})/);
    if (m && m[1] < corte && !intocaveis.has(rel.id)) {
      try {
        await fetch(`${API}/repos/${REPO}/releases/${rel.id}`, { method: 'DELETE', headers: headers() });
        await fetch(`${API}/repos/${REPO}/git/refs/tags/${rel.tag_name}`, { method: 'DELETE', headers: headers() }).catch(() => {});
        apagados++;
      } catch (e) { console.log('[BACKUP-GH] não apagou release ' + rel.tag_name + ': ' + e.message); }
    }
  }
  return apagados;
}

// ── o backup completo ───────────────────────────────────────────────────────
/* 25/12: com o tar ao lado, um segundo pedido (o /run no meio do das 3h) escreveria no MESMO arquivo temporário — um por vez */
let emAndamento = false;
async function rodarBackup(origem, tipo) {
  if (emAndamento) return { ok: false, em_andamento: true, erro: 'já há um backup rodando — espere terminar (veja /backup-github/health)' };
  emAndamento = true;
  try { const r = await _rodarBackup(origem, tipo); ESTADO.registrar(r, TIPO_CRON); return r; } finally { emAndamento = false; }
}
async function _rodarBackup(origem, tipo) {
  tipo = tipo === 'essencial' ? 'essencial' : 'completo';
  const t0 = Date.now();
  console.log('[BACKUP-GH] iniciando ' + tipo + ' (' + origem + ')...');
  if (!estaConfigurado()) {
    ultimo = { em: new Date().toISOString(), ok: false, tipo, erro: 'não configurado — falta BACKUP_GITHUB_TOKEN', apagados: 0, arquivo: null, tamanho_mb: null };
    console.log('[BACKUP-GH] ✗ ' + ultimo.erro);
    return ultimo;
  }
  let tar = null;
  try {
    tar = await gerarTar(tipo);
    const mb = tar.tamanho / 1048576;
    console.log('[BACKUP-GH] tar ' + tipo + ': ' + tar.nome + ' (' + mb.toFixed(1) + ' MB)' + (tar.mudaram ? ' · ' + tar.mudaram + ' arquivo(s) mudaram durante a cópia' : ''));
    if (mb > 2000) throw new Error('backup de ' + mb.toFixed(0) + ' MB passou de 2GB (limite do GitHub Releases). Use tipo=essencial ou storage externo.');
    /* 15/11 (Codex P2-8): cifra ANTES de qualquer chamada que grave no GitHub; sem chave, só com o dono dizendo que quer em claro */
    let envio = { caminho: tar.destino, nome: tar.nome, cifrado: false };
    if (chaveCifra()) { envio = await CIFRA.cifrarArquivo(tar.destino, chaveCifra()); console.log('[BACKUP-GH] cifrado: ' + envio.nome); }
    else if (!semCifraAutorizado()) throw new Error('sem BACKUP_CHAVE o backup não sobe em claro (o /data leva tokens das empresas). Defina BACKUP_CHAVE (≥ 32 caracteres) — ou BACKUP_SEM_CIFRA=1 se quiser mesmo assim.');
    else console.log('[BACKUP-GH] ⚠ subindo EM CLARO (BACKUP_SEM_CIFRA=1)');
    await conferirDestinoPrivado();
    const tag = PREFIXO + dataDeHoje() + (tipo === 'essencial' ? '-ess' : '');
    const release = await garantirRelease(tag);
    await apagarAssetSeExiste(release, envio.nome);
    await subirAsset(release, envio.caminho, envio.nome);
    const apagados = await limparAntigos().catch(() => 0);
    ultimo = { em: new Date().toISOString(), ok: true, tipo, inicio: new Date(t0).toISOString(), arquivo: envio.nome, cifrado: envio.cifrado, destino_privado: true, tamanho_mb: +mb.toFixed(1), erro: null, apagados, mudaram_durante: tar.mudaram, duracao_s: +((Date.now() - t0) / 1000).toFixed(1) };
    console.log('[BACKUP-GH] ✓ ' + tag + ' · ' + envio.nome + ' · ' + ultimo.tamanho_mb + ' MB · ' + apagados + ' antigo(s) apagado(s) · ' + ultimo.duracao_s + 's');
  } catch (e) {
    const msg = String(e.message || e);
    const auth = /401|403|Bad credentials|Not Found|404/i.test(msg) && !/destino|cifra|BACKUP_CHAVE/i.test(msg);
    ultimo = { em: new Date().toISOString(), ok: false, tipo, arquivo: tar ? tar.nome : null, tamanho_mb: null, apagados: 0, destino_privado: destino.privado,
      erro: auth ? 'GitHub recusou (' + msg + ') — token válido? Contents:Read/Write? repo ' + REPO + '?' : msg };
    console.log('[BACKUP-GH] ✗ ' + ultimo.erro);
  } finally {
    /* 15/11 (Codex #903): o .enc também sai SEMPRE (sucesso, falha de destino/release/upload ou cifra pela metade) —
       senão cada dia de falha deixava centenas de MB no tmp */
    if (tar) for (const f of [tar.destino, tar.destino + '.enc']) { try { fs.unlinkSync(f); } catch (e) {} }
  }
  return ultimo;
}

// ── a prova de que a cópia restaura (lib/backup-prova) ──────────────────────
/* a cópia COMPLETA mais nova que está no GitHub: baixa pra `destino` */
async function baixarUltima(destino) {
  if (!estaConfigurado()) throw new Error('falta BACKUP_GITHUB_TOKEN');
  const r = await ghJson('GET', `${API}/repos/${REPO}/releases?per_page=100`);
  if (!r.ok || !Array.isArray(r.body)) throw new Error('GitHub respondeu ' + r.status);
  const copias = [];
  for (const rel of r.body) if ((rel.tag_name || '').startsWith(PREFIXO) && /\d{4}-\d{2}-\d{2}$/.test(rel.tag_name)) for (const a of rel.assets || []) if (a.size > 0 && (!a.state || a.state === 'uploaded') && /\.tar\.gz(\.enc)?$/.test(a.name)) copias.push(a);
  copias.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const a = copias[0]; if (!a) throw new Error('nenhuma cópia completa no GitHub');
  const d = await fetch(`${API}/repos/${REPO}/releases/assets/${a.id}`, { headers: headers({ Accept: 'application/octet-stream' }) });
  if (!d.ok) throw new Error('GitHub respondeu ' + d.status + ' ao baixar');
  await pipeline(d.body, fs.createWriteStream(destino));
  return { nome: a.name, criada: a.created_at, tamanho: a.size };
}
/* 25/12: um pacote À PARTE do backup do /data (as fotos das devoluções, lib/backup-fotos): mesma cifra, mesmo repositório privado. A tag
   não começa com o PREFIXO: a limpeza dos antigos não a alcança. Sempre cifrado — aqui não vale o BACKUP_SEM_CIFRA.
   → { nome, voltar(destino) }: baixa de volta e abre */
async function guardarPacote(arquivo, assunto, sinal) {
  if (!estaConfigurado()) throw new Error('falta BACKUP_GITHUB_TOKEN');
  const e = await CIFRA.cifrarArquivo(arquivo, chaveCifra());
  try {
    await conferirDestinoPrivado(sinal);
    const tag = APELIDO + '-' + assunto; if (tag.startsWith(PREFIXO)) throw new Error('assunto inválido');
    const a = await subirAsset(await garantirRelease(tag, sinal), e.caminho, e.nome, sinal);   /* nunca apaga um pacote que já está lá: nome repetido é recusado pelo GitHub */
    return { nome: e.nome, voltar: async (destino) => {
      const d = await fetch(`${API}/repos/${REPO}/releases/assets/${a.id}`, { signal: sinal, headers: headers({ Accept: 'application/octet-stream' }) });
      if (!d.ok) throw new Error('GitHub respondeu ' + d.status + ' ao baixar');
      await pipeline(d.body, fs.createWriteStream(destino + '.enc'), { signal: sinal });
      try { await CIFRA.decifrarArquivo(destino + '.enc', chaveCifra(), destino); } finally { fs.rmSync(destino + '.enc', { force: true }); }
    } };
  } finally { fs.rmSync(e.caminho, { force: true }); }
}
let provando = null;   /* desde quando */
async function provarRestauracao() {
  if (provando) return { ok: null, em_andamento: true, desde: provando };
  provando = new Date().toISOString();
  try {
    const u = ESTADO.ler().ultimo_ok;
    const r = await PROVA.provar({ baixar: baixarUltima, dataDir: DATA_DIR, senha: chaveCifra(), listar: listarOQueEntra, inicioDaCopia: (nome) => (u && u.arquivo === nome && Date.parse(u.inicio || '')) || null });
    ESTADO.registrarProva(r);
    console.log('[BACKUP-GH] prova de restauração: ' + (r.ok === true ? '✓ ' : r.ok === false ? '✗ NÃO RESTAURA ' : '? não deu pra saber ') + (r.copia || '') + ' · ' + r.arquivos + ' arquivo(s) · ' + r.comparados + ' comparado(s)' + (r.erros.length ? ' · ' + r.erros.join(' | ') : ''));
    return r;
  } finally { provando = null; }
}

// ── HTTP ────────────────────────────────────────────────────────────────────
function routes(readBody) {
  return async function handle(req, res, urlObj) {
    const p = urlObj.pathname;
    const method = req.method;
    const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj, null, 2)); };

    if (p === '/backup-github' || p === '/backup-github/') {
      json(200, { modulo: 'backup-github', dica: 'use /backup-github/health, /testar, /run (?tipo=essencial), /listar — todas com ?k=ADMIN_KEY' });
      return true;
    }

    /* 01/12 (varredura de segurança): o cabeçalho deste arquivo diz "atrás da trava ADMIN_KEY do root", mas a trava
       central do index.js só cobre o /run — o health, o testar e o listar respondiam a QUALQUER UM (nome do repo de
       backup, pasta, agenda, lista dos arquivos). Agora exigem a ADMIN_KEY como o resto do serviço (lerChaveAdmin:
       header x-admin-key, Bearer ou ?k=); sem a env ou com chave errada, 404 — igual à trava central. */
    if (p === '/backup-github/health' || p === '/backup-github/testar' || p === '/backup-github/listar' || p === '/backup-github/provar') {
      const adm = process.env.ADMIN_KEY || '';
      if (!adm || lerChaveAdmin(req, urlObj) !== adm) { json(404, { error: 'not found' }); return true; }
    }

    if (method === 'GET' && p === '/backup-github/health') {
      json(200, {
        ok: true, modulo: 'backup-github', via: 'GitHub Releases (até 2GB)',
        configurado: estaConfigurado(),
        repo: REPO, branch: BRANCH, apelido: APELIDO,
        data_dir: DATA_DIR, retencao_dias: RETENCAO_DIAS,
        agenda: CRON_EXPR + ' (America/Sao_Paulo) · tipo do cron: ' + TIPO_CRON,
        exclui_no_essencial: EXCLUIR_ESSENCIAL.concat([CACHE_PEDIDOS + '/<empresa>/<pasta de cada pedido>', CACHE_PEDIDOS + '/<empresa>/manifest.json']),
        token_presente: !!token(),
        /* 15/11 (Codex P2-8): o que protege o conteúdo — cifra configurada? destino conferido como privado? */
        cifra: chaveCifra() ? (situacaoCifra() === 'ok' ? 'BACKUP_CHAVE definida (AES-256-GCM)' : '✗ ' + situacaoCifra()) : (semCifraAutorizado() ? '⚠ EM CLARO por BACKUP_SEM_CIFRA=1' : '✗ sem BACKUP_CHAVE — o backup NÃO sobe até definir'),
        destino,
        em_andamento: emAndamento,
        ultimo_backup: ultimo.em ? ultimo : (ESTADO.ler().ultimo || ultimo),   /* depois de um deploy, o que ficou em disco */
        ultimo_que_deu_certo: ESTADO.ler().ultimo_ok || null,
        situacao: ESTADO.situacao(),
        prova_de_restauracao: { em_andamento: provando, ultima: ESTADO.ler().prova || null }
      });
      return true;
    }

    if (method === 'GET' && p === '/backup-github/testar') {
      if (!token()) { json(200, { ok: false, erro: 'BACKUP_GITHUB_TOKEN não configurado' }); return true; }
      try {
        const r = await ghJson('GET', `${API}/repos/${REPO}`);
        if (r.status === 200) json(200, { ok: true, mensagem: '✅ token OK e enxerga o repo ' + REPO + (r.body && r.body.private === true ? ' (privado)' : ' — ⚠ NÃO É PRIVADO: o backup não vai subir'), privado: r.body && r.body.private, branch_padrao: r.body && r.body.default_branch,
          cifra: situacaoCifra() });
        else if (r.status === 404) json(200, { ok: false, erro: '❌ repo ' + REPO + ' não encontrado (nome errado? token sem acesso a ESTE repo?)' });
        else if (r.status === 401) json(200, { ok: false, erro: '❌ token inválido/expirado (401 Bad credentials)' });
        else json(200, { ok: false, erro: '❌ GitHub retornou ' + r.status + ': ' + ((r.body && r.body.message) || '') });
      } catch (e) { json(200, { ok: false, erro: String(e.message || e) }); }
      return true;
    }

    if ((method === 'POST' || method === 'GET') && p === '/backup-github/run') {
      const tipo = (urlObj.searchParams.get('tipo') || '').toLowerCase() === 'essencial' ? 'essencial' : 'completo';
      const r = await rodarBackup('manual', tipo);
      json(r.ok ? 200 : (r.em_andamento ? 409 : 500), r);
      return true;
    }

    /* começa e responde na hora (baixar e abrir leva minutos): o resultado fica no /health e na saúde do conector */
    if (method === 'GET' && p === '/backup-github/provar') {
      const ja = provando;
      if (!ja) provarRestauracao().catch((e) => console.error('[BACKUP-GH] prova: ' + ((e && e.message) || e)));
      json(200, { ok: true, mensagem: ja ? 'já está conferindo desde ' + ja : 'começou: baixa a última cópia, restaura numa pasta à parte e confere. Leva alguns minutos; o resultado fica em /backup-github/health' });
      return true;
    }

    if (method === 'GET' && p === '/backup-github/listar') {
      if (!estaConfigurado()) { json(200, { ok: false, erro: 'não configurado' }); return true; }
      try {
        const rels = await listarReleases();
        const backups = [];
        for (const rel of rels) for (const a of (rel.assets || [])) backups.push({ tag: rel.tag_name, nome: a.name, tamanho_mb: a.size ? +(a.size / 1048576).toFixed(1) : null, criado: a.created_at });
        json(200, { ok: true, total: backups.length, repo: REPO, retencao_dias: RETENCAO_DIAS, backups });
      } catch (e) { json(500, { ok: false, erro: String(e.message || e) }); }
      return true;
    }

    return false;
  };
}

function bootstrap() {
  ESTADO.vigiar();
  if (estaConfigurado()) console.log('[BACKUP-GH] configurado ✓ (via Releases) — repo ' + REPO + ' · apelido "' + APELIDO + '" · retenção ' + RETENCAO_DIAS + 'd · cron "' + CRON_EXPR + '" tipo=' + TIPO_CRON);
  else console.log('[BACKUP-GH] ⚠ NÃO configurado — defina BACKUP_GITHUB_TOKEN. Backup diário inativo até lá.');
}

module.exports = {
  _interno: { rodarBackup, provarRestauracao, baixarUltima, listarOQueEntra, conferirDestinoPrivado, gerarTar },
  guardarPacote,   /* 15/11: pro teste */
  id: 'backup-github',
  nome: 'Backup do /data (GitHub)',
  /* a da noite: subiu a completa, prova que ela volta (a falha da prova não muda o resultado do backup: é dita à parte) */
  rotinas: { rodarBackup: async () => { const r = await rodarBackup('cron', TIPO_CRON); if (r && r.ok && r.tipo === 'completo') await provarRestauracao().catch((e) => console.error('[BACKUP-GH] prova: ' + ((e && e.message) || e))); return r; } },
  routes,
  crons: { rodarBackup: CRON_EXPR },
  bootstrap
};
