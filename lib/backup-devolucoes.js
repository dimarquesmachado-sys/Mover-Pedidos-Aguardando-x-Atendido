'use strict';
/* 25/12/2026 — A CÓPIA DAS TABELAS DO DEVOLUÇÕES FORA DO SUPABASE. A cópia diária dele (03:30) mora no MESMO projeto do Supabase que ela
   protege: perdido o projeto, vão as duas. O dono trouxe o risco em 25/12. Aqui o Mover recebe essa cópia e guarda no /data; o backup da
   noite (backup-github) leva o /data CIFRADO pro GitHub privado, e a prova de restauração (lib/backup-prova) confere que ela volta.
   Nenhuma senha nova: a chave é a que o Devoluções já usa pra ler token daqui (ADMIN_TOKEN_LEITURA_KEY, só no header x-token-leitura).

     POST /interno/backup-devolucoes/<carimbo>/<empresa>/<tabela>.jsonl.gz   o arquivo, no corpo
     POST /interno/backup-devolucoes/<carimbo>/manifesto.json                 fecha a cópia: { manifesto, arquivos: { "<empresa>/<tabela>.jsonl.gz": { bytes, sha } }, fotos? }
     GET  /interno/backup-devolucoes                                          só o estado: qual foi a última

     …/fotos                                                                  as fotos das devoluções (lib/backup-fotos)

   A cópia só vira "guardada" quando TODA tabela do manifesto está aqui, abre e tem o número de linhas que ele diz; até lá fica em
   `recebendo/`. Guarda as MANTER mais novas (o histórico comprido é o do GitHub). Nenhuma rota devolve o conteúdo. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');

const ROTA = '/interno/backup-devolucoes', PASTA = 'backup-devolucoes', RECEBENDO = 'recebendo', RESUMO = 'recebida.json';
const MANTER = 3, MAX_ARQUIVO = 200 * 1024 * 1024, MAX_MANIFESTO = 1024 * 1024, FOLGA = 500 * 1024 * 1024;
const CARIMBO = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d+)?$/, ARQUIVO = /^[a-z0-9-]{1,40}\/[a-z0-9_]{1,80}\.jsonl\.gz$/;
const raizPadrao = () => path.join(process.env.BACKUP_DATA_DIR || '/data', PASTA);
class Recusa extends Error { constructor(status, m) { super(m); this.status = status; } }

const guardadas = (raiz) => { try { return fs.readdirSync(raiz).filter((n) => CARIMBO.test(n)).sort(); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
const quando = (c) => { const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/.exec(c); return m ? m[1] + 'T' + m[2] + ':' + m[3] + ':' + m[4] + 'Z' : null; };

function estado(raiz = raizPadrao()) {
  const l = guardadas(raiz), ultima = l[l.length - 1] || null;
  let r = null; if (ultima) { try { r = JSON.parse(fs.readFileSync(path.join(raiz, ultima, RESUMO), 'utf8')); } catch (e) { r = null; } }
  return { ultima, copia_de: ultima ? quando(ultima) : null, guardadas: l.length, recebida_em: (r && r.recebida_em) || null, tabelas: r ? r.tabelas : null, linhas: r ? r.linhas : null, mb: r ? r.mb : null, fotos: (r && r.fotos) || null };
}

/* o corpo pro disco, com teto: passou do teto, para na hora e não deixa pedaço */
async function gravar(req, destino, max) {
  let bytes = 0; const h = crypto.createHash('sha256'), tmp = destino + '.parte';
  await fs.promises.mkdir(path.dirname(destino), { recursive: true, mode: 0o700 });
  try {
    await pipeline(req, new Transform({ transform(c, _, cb) { bytes += c.length; if (bytes > max) return cb(new Recusa(413, 'arquivo grande demais')); h.update(c); cb(null, c); } }), fs.createWriteStream(tmp, { mode: 0o600 }));
    await fs.promises.rename(tmp, destino);
  } catch (e) { await fs.promises.rm(tmp, { force: true }); throw e; }
  return { bytes, sha: h.digest('hex') };
}

/* o arquivo abre? quantas linhas tem? (sem carregar na memória) */
async function ler(arq) {
  const h = crypto.createHash('sha256'); let bytes = 0, linhas = 0;
  await pipeline(fs.createReadStream(arq), new Transform({ transform(c, _, cb) { bytes += c.length; h.update(c); cb(null, c); } }), zlib.createGunzip(),
    new Writable({ write(c, _, cb) { for (let i = c.indexOf(10); i >= 0; i = c.indexOf(10, i + 1)) linhas++; cb(); } }));
  return { bytes, linhas, sha: h.digest('hex') };
}

/* a pasta tem TUDO o que o manifesto diz, inteiro? → { tabelas, linhas, mb } ou Recusa com o que falta (nome de tabela, nunca conteúdo) */
async function conferir(dir, m) {
  const emp = m && m.manifesto && m.manifesto.empresas, arqs = (m && m.arquivos) || {};
  if (!emp || typeof emp !== 'object' || !Array.isArray(m.manifesto.erros) || m.manifesto.erros.length) throw new Recusa(422, 'o manifesto não é de uma cópia completa');
  let tabelas = 0, linhas = 0, bytes = 0;
  for (const e of Object.keys(emp)) for (const t of Object.keys(emp[e] || {})) {
    const rel = e + '/' + t + '.jsonl.gz', dito = arqs[rel];
    if (!ARQUIVO.test(rel) || !dito) throw new Recusa(422, 'falta no manifesto o arquivo de ' + (e + '/' + t).slice(0, 80));
    let r; try { r = await ler(path.join(dir, rel)); } catch (x) { throw new Recusa(422, rel + (x.code === 'ENOENT' ? ' não chegou' : ' não abre')); }
    if (r.sha !== dito.sha || r.bytes !== dito.bytes) throw new Recusa(422, rel + ' chegou diferente do que saiu');
    if (r.linhas !== emp[e][t].linhas) throw new Recusa(422, rel + ' tem ' + r.linhas + ' linha(s), o manifesto diz ' + emp[e][t].linhas);
    tabelas++; linhas += r.linhas; bytes += r.bytes;
  }
  if (!tabelas) throw new Recusa(422, 'a cópia não tem tabela nenhuma');
  return { tabelas, linhas, mb: +(bytes / 1048576).toFixed(2) };
}

/* pra prova de restauração: as cópias que voltaram do GitHub abrem? → { copias, ultima, tabelas, linhas } */
async function conferirGuardadas(raiz, errar) {
  const l = guardadas(raiz), r = { copias: l.length, ultima: l[l.length - 1] || null, tabelas: 0, linhas: 0 };
  for (const c of l) {
    try { const x = await conferir(path.join(raiz, c), JSON.parse(await fs.promises.readFile(path.join(raiz, c, 'manifesto.json'), 'utf8'))); if (c === r.ultima) { r.tabelas = x.tabelas; r.linhas = x.linhas; } }
    catch (e) { errar('a cópia do Devoluções de ' + c + ': ' + (e instanceof Recusa ? e.message : 'o manifesto não abre')); }
  }
  return r;
}

const nUm = (x) => (typeof x === 'number' && isFinite(x) && x >= 0 ? x : null);
/* das fotos vem só o tamanho e se o depósito é público: número e sim/não, nada mais passa */
const limparFotos = (f) => (f && typeof f === 'object' ? { arquivos: nUm(f.arquivos), mb: nUm(f.mb), publico: typeof f.publico === 'boolean' ? f.publico : null } : null);

async function fechar(raiz, carimbo) {
  const de = path.join(raiz, RECEBENDO, carimbo);
  let m; try { m = JSON.parse(await fs.promises.readFile(path.join(de, 'manifesto.json'), 'utf8')); } catch (e) { throw new Recusa(422, 'o manifesto não abre'); }
  const r = await conferir(de, m);
  await fs.promises.writeFile(path.join(de, RESUMO), JSON.stringify(Object.assign({ recebida_em: new Date().toISOString(), fotos: limparFotos(m.fotos) }, r)), { mode: 0o600 });
  await fs.promises.rename(de, path.join(raiz, carimbo));
  const l = guardadas(raiz);
  for (const velha of l.slice(0, Math.max(0, l.length - MANTER))) await fs.promises.rm(path.join(raiz, velha), { recursive: true, force: true });
  return r;
}

let _fotos = null;
const fotos = () => _fotos || (_fotos = require('./backup-fotos').criar({ indice: path.join(raizPadrao(), 'fotos.json'), guardar: (arq, tag, sinal) => require('../backup-github').guardarPacote(arq, tag, sinal) }));

const esperarFila = { p: Promise.resolve() };
async function receber(req, resto, o) {
  const i = resto.indexOf('/'), carimbo = resto.slice(0, i), rel = resto.slice(i + 1), manifesto = rel === 'manifesto.json';
  if (i < 0 || !CARIMBO.test(carimbo) || !(manifesto || ARQUIVO.test(rel))) throw new Recusa(400, 'caminho inválido');
  const { ultima } = estado(o.raiz);
  if (ultima && carimbo <= ultima) return { ok: true, ja_tenho: true, ultima };
  const livre = await o.livre(path.dirname(o.raiz));
  if (livre < FOLGA) throw new Recusa(507, 'sem espaço no disco pra guardar a cópia');
  /* a entrega que ficou pela metade não volta: o Devoluções manda a mais nova, inteira */
  const rec = path.join(o.raiz, RECEBENDO);
  for (const n of await fs.promises.readdir(rec).catch(() => [])) if (n !== carimbo) await fs.promises.rm(path.join(rec, n), { recursive: true, force: true });
  const r = await gravar(req, path.join(rec, carimbo, rel), manifesto ? MAX_MANIFESTO : Math.min(MAX_ARQUIVO, livre - FOLGA));
  return manifesto ? Object.assign({ ok: true, guardada: carimbo }, await fechar(o.raiz, carimbo)) : Object.assign({ ok: true }, r);
}

async function tratar(req, res, urlObj, json, opcoes) {
  const p = urlObj.pathname;
  if (p !== ROTA && !p.startsWith(ROTA + '/')) return false;
  const o = Object.assign({ raiz: raizPadrao(), livre: (d) => fs.promises.statfs(d).then((s) => Number(s.bavail) * Number(s.bsize)) }, opcoes);
  /* recusado com o corpo ainda chegando: a conexão fecha depois da resposta, senão o resto do arquivo segura o próximo pedido */
  const nao = (s, erro) => { if (req.method === 'POST') { res.setHeader('Connection', 'close'); req.resume(); } json(res, s, { ok: false, erro }); return true; };
  res.setHeader('Cache-Control', 'no-store');
  if (urlObj.searchParams.get('k')) return nao(400, 'credencial na URL não é aceita nesta rota — use o header x-token-leitura');
  const KEY = process.env.ADMIN_TOKEN_LEITURA_KEY || '', dada = req.headers['x-token-leitura'] || '';
  if (!KEY) return nao(503, 'rota desligada — falta ADMIN_TOKEN_LEITURA_KEY neste serviço');
  if (!dada || !require('../interno-token')._interno.chaveConfere(dada, KEY)) return nao(401, 'chave de leitura inválida');
  if (req.method === 'GET' && p === ROTA) { json(res, 200, Object.assign({ ok: true }, estado(o.raiz))); return true; }
  const emFotos = p === ROTA + '/fotos' || p.startsWith(ROTA + '/fotos/');
  if (!emFotos && (req.method !== 'POST' || p === ROTA)) return nao(405, 'use GET ' + ROTA + ' ou POST ' + ROTA + '/<carimbo>/…');
  /* um por vez: o manifesto não pode fechar a cópia com um arquivo dela ainda chegando */
  const vez = esperarFila.p.then(() => (emFotos ? (o.fotos || fotos()).tratar(req, p.slice(ROTA.length + 7)) : receber(req, p.slice(ROTA.length + 1), o)));
  esperarFila.p = vez.catch(() => {});
  try { const r = await vez; if (r.ja_tenho) req.resume(); json(res, 200, r); return true; }
  catch (e) { const dita = e && Number.isInteger(e.status); if (!dita) console.error('[backup-devolucoes] ' + ((e && e.message) || e)); return nao(dita ? e.status : 500, dita ? e.message : 'não consegui guardar o arquivo'); }
}

module.exports = { tratar, estado, estadoFotos: () => fotos().estado(), conferirGuardadas, ROTA, PASTA, MANTER };
