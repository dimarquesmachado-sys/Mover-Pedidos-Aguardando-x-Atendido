'use strict';
/* 25/12/2026 — AS FOTOS DAS DEVOLUÇÕES FORA DO SUPABASE. São a prova contra o marketplace e não tinham cópia nenhuma (575 fotos, 184 MB no
   dia). Foto não muda depois de enviada: cada uma vai UMA vez pro GitHub privado, em pacote cifrado com a BACKUP_CHAVE, e fica lá (a
   limpeza dos backups só olha as cópias do /data). Nada delas fica no /data, que é o disco da operação e tem 1 GB: aqui só o índice.

     GET  /interno/backup-devolucoes/fotos          o que já está guardado: { tenho: { "<caminho>": bytes }, guardando, erro }
     POST /interno/backup-devolucoes/fotos          uma foto no corpo; o caminho dela no header x-foto (base64url)
     POST /interno/backup-devolucoes/fotos/fechar   empacota as recebidas e guarda (segue sozinho; o resultado sai no GET)

   Uma foto só entra no índice depois que o pacote foi baixado DE VOLTA do GitHub, aberto e cada foto conferida pela impressão digital.
   O serviço reiniciou no meio: as recebidas se perdem com o tmp e o Devoluções manda de novo (elas não estão no índice).
   Dentro do pacote: as fotos com nome de número e o fotos.json, que diz o caminho de cada uma. Voltar: scripts/restaurar-fotos.js do Devoluções. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const MAX_FOTO = 30 * 1024 * 1024, MAX_PACOTE = 150 * 1024 * 1024, PREFIXO = 'fotos-devolucoes-', PRAZO_MS = 20 * 60000;
class Recusa extends Error { constructor(status, m) { super(m); this.status = status; } }

function rodarTar(args) {
  return new Promise((ok, no) => {
    const p = spawn('tar', args, { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, LC_ALL: 'C' } }); let err = '';
    p.stderr.on('data', (d) => { if (err.length < 500) err += d; }); p.on('error', no);
    p.on('close', (c, s) => (c === 0 ? ok() : no(new Error('tar: ' + (err.trim() || 'saiu com ' + (s || c)).slice(0, 200)))));
    try { os.setPriority(p.pid, 19); } catch (e) { /* prioridade normal */ }
  });
}
const sha = async (arq) => { const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(arq), h); return h.digest('hex'); };

/* o: { indice: arquivo no /data, guardar(arquivo, tag) → { nome, voltar(destino) }: cifra, sobe pro repositório privado e sabe trazer de volta aberto } */
function criar(o) {
  const agora = o.agora || (() => new Date());
  let mesa = null, guardando = false, erro = null;   /* mesa: a pasta temporária das recebidas */

  function ler() {
    let t; try { t = fs.readFileSync(o.indice, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return { fotos: {}, pacotes: [] }; throw e; }
    const d = JSON.parse(t);   /* estragado: erro dito, nunca "não tenho nada" (mandaria tudo de novo e apagaria o índice) */
    if (!d || typeof d.fotos !== 'object' || !d.fotos || !Array.isArray(d.pacotes)) throw new Error('o índice das fotos está estragado');
    return d;
  }
  function salvar(d) { fs.mkdirSync(path.dirname(o.indice), { recursive: true, mode: 0o700 }); const t = o.indice + '.tmp'; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, o.indice); }

  function estado() {
    const d = ler(), l = Object.values(d.fotos), u = d.pacotes[d.pacotes.length - 1] || null;
    return { arquivos: l.length, mb: +(l.reduce((s, x) => s + x.bytes, 0) / 1048576).toFixed(1), pacotes: d.pacotes.length, ultimo_pacote: u ? u.em : null, guardando, erro };
  }
  function lista() { const d = ler(), tenho = {}; for (const k of Object.keys(d.fotos)) tenho[k] = d.fotos[k].bytes; return { ok: true, tenho, guardando, erro }; }
  const limpar = () => { if (mesa) { fs.rmSync(mesa.dir, { recursive: true, force: true }); mesa = null; } };

  async function receber(req, cod) {
    if (guardando) throw new Recusa(409, 'o pacote anterior ainda está sendo guardado');
    const caminho = /^[A-Za-z0-9_-]{1,2000}$/.test(cod || '') ? Buffer.from(cod, 'base64url').toString('utf8') : '';
    if (!caminho || caminho.includes('\ufffd') || Object.prototype.hasOwnProperty.call(Object.prototype, caminho)) throw new Recusa(400, 'foto sem caminho');
    if (!mesa) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), PREFIXO)); mesa = { dir, fotos: new Map(), bytes: 0, n: 0 }; }
    const m = mesa, arquivo = String(++m.n), h = crypto.createHash('sha256'), destino = path.join(m.dir, arquivo); let bytes = 0;
    try {
      await pipeline(req, new Transform({ transform(c, _, cb) { bytes += c.length; if (bytes > MAX_FOTO || m.bytes + bytes > MAX_PACOTE) return cb(new Recusa(413, 'passou do tamanho do pacote')); h.update(c); cb(null, c); } }), fs.createWriteStream(destino, { mode: 0o600 }));
    } catch (e) { fs.rmSync(destino, { force: true }); throw e; }
    if (!bytes) { fs.rmSync(destino, { force: true }); throw new Recusa(400, 'foto vazia'); }
    const velha = m.fotos.get(caminho); if (velha) { fs.rmSync(path.join(m.dir, velha.arquivo), { force: true }); m.bytes -= velha.bytes; }   /* a mesma de novo: vale a última */
    m.bytes += bytes; const r = { arquivo, bytes, sha: h.digest('hex') }; m.fotos.set(caminho, r);
    return { ok: true, bytes, sha: r.sha };
  }

  async function empacotar(m, fora, sinal) {
    const quando = agora().toISOString(), base = PREFIXO + quando.slice(0, 19).replace(/:/g, '-') + '-' + crypto.randomBytes(4).toString('hex');
    /* o nome leva um sorteio: dois pacotes no mesmo segundo teriam o mesmo nome, e um tomaria o lugar do outro no GitHub (Codex #1874) */
    try {
      const fotos = {}; for (const [k, x] of m.fotos) fotos[k] = x;
      fs.writeFileSync(path.join(m.dir, 'fotos.json'), JSON.stringify({ em: quando, fotos }), { mode: 0o600 });
      const pacote = path.join(fora, base + '.tar');   /* sem comprimir: JPEG não encolhe */
      await rodarTar(['-cf', pacote, '-C', m.dir, '.']);
      const g = await o.guardar(pacote, PREFIXO + quando.slice(0, 7), sinal);
      fs.rmSync(pacote, { force: true });
      /* a prova: o que está no GitHub volta e abre? */
      const volta = path.join(fora, 'volta.tar'), dir = path.join(fora, 'aberto'); fs.mkdirSync(dir);
      await g.voltar(volta); await rodarTar(['-xf', volta, '-C', dir, '--no-same-owner']);
      const dito = JSON.parse(fs.readFileSync(path.join(dir, 'fotos.json'), 'utf8')).fotos;
      for (const [k, x] of m.fotos) if (!dito[k] || dito[k].arquivo !== x.arquivo || await sha(path.join(dir, x.arquivo)) !== x.sha) throw new Error('uma foto voltou diferente do GitHub');
      if (sinal.aborted) throw new Error('o GitHub não respondeu a tempo');   /* estourou o prazo: o índice não anda */
      const d = ler();
      for (const [k, x] of m.fotos) d.fotos[k] = { bytes: x.bytes, sha: x.sha, pacote: g.nome };
      d.pacotes.push({ nome: g.nome, em: quando, fotos: m.fotos.size, mb: +(m.bytes / 1048576).toFixed(1) });
      salvar(d);
      console.log('[backup-fotos] ✓ ' + g.nome + ' · ' + m.fotos.size + ' foto(s)');
    } finally { fs.rmSync(fora, { recursive: true, force: true }); }
  }

  /* → { guardando } na hora; o resto segue ao lado. `fim` é pro teste */
  function fechar() {
    if (guardando) return { ok: true, guardando: true };
    if (!mesa || !mesa.fotos.size) return { ok: true, guardando: false, vazio: true };
    const m = mesa, fora = fs.mkdtempSync(path.join(os.tmpdir(), PREFIXO)), corte = new AbortController(); guardando = true;
    /* com prazo: o GitHub que não responde deixaria `guardando` ligado pra sempre, e o Devoluções esperando calado */
    let t; const prazo = new Promise((_, no) => { t = setTimeout(() => {
      /* o prazo CORTA os pedidos ao GitHub e apaga já o pacote em claro do tmp: o que ficou pendurado não segura 300 MB (Codex #1874) */
      corte.abort(); fs.rmSync(fora, { recursive: true, force: true }); no(new Error('o GitHub não respondeu a tempo'));
    }, o.prazo || PRAZO_MS); });
    const fim = Promise.race([empacotar(m, fora, corte.signal), prazo]).finally(() => clearTimeout(t)).then(() => { erro = null; }, (e) => { erro = String((e && e.message) || e).slice(0, 200); console.error('[backup-fotos] ✗ ' + erro); })
      .then(() => { guardando = false; limpar(); });
    criar.fim = fim;
    return { ok: true, guardando: true, fotos: m.fotos.size };
  }

  /* chamada pela lib/backup-devolucoes, com a chave já conferida e um pedido por vez. resto: '' | 'fechar' */
  async function tratar(req, resto) {
    if (req.method === 'GET' && !resto) return lista();
    if (req.method === 'POST' && !resto) return receber(req, req.headers['x-foto']);
    if (req.method === 'POST' && resto === 'fechar') { req.resume(); return fechar(); }
    throw new Recusa(405, 'use GET ou POST fotos, ou POST fotos/fechar');
  }
  /* o que um processo morto deixou no tmp (só deste assunto) sai quando o serviço sobe */
  for (const n of fs.readdirSync(os.tmpdir())) if (n.startsWith(PREFIXO)) { try { fs.rmSync(path.join(os.tmpdir(), n), { recursive: true, force: true }); } catch (e) { /* segue */ } }
  return { tratar, estado };
}
module.exports = { criar, Recusa, PREFIXO };
