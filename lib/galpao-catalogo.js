'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-catalogo.js — A TABELA DE PRODUTOS DO BLING DE CADA EMPRESA, GUARDADA (12/12/2026)

   O dono, depois da planilha de produtos subir só pelos pesos: "Mas vc percebe o qto de dados eu mandei? Peso, medidas, preco
   de custo, identificador no Bling, sku, fornecedor, ean, vc ja nao consegue usar esses dados? Nao limite a tabela". A mesma
   planilha que a ⚙️ Configurações sobe pros pesos (o .xls ou o .csv da exportação de produtos do Bling) fica guardada aqui
   INTEIRA, por produto (o ID do Bling), no CACHE_DIR da empresa — a fonte desses dados sem gastar a cota do Bling.

   O QUE NÃO FICA: os 4 textos longos (LONGOS — a Descrição Curta, que é a descrição HTML do anúncio, a Complementar, as
   Observações e as Informações Adicionais). No .csv do dono (12/12, 259 produtos) a Descrição Curta sozinha era 82% dos bytes
   (504 KB de 613 KB): guardada, a tabela da Girassol (~9.000 produtos) passaria de ~5 MB pra ~25 MB na memória do servidor —
   o mesmo que roda o checkout. O Bling continua com eles. Todas as outras colunas ficam, até as vazias.

   A JUNTA: cada planilha atualiza os produtos que ela tem (os blocos de 1.000 se somam); o produto guardado de uma planilha
   exportada DEPOIS desta fica como está (a hora da exportação manda, como nos pesos); a coluna que esta planilha não tem fica
   como estava. O valor fica como o Bling escreveu — o número com vírgula é texto ("3,100"; no .xls vem número) —, sem o TAB
   que o Bling põe no código e no EAN (pro Excel não virar número) e sem os espaços das pontas; o vazio é null.

   colunasGuardadas(linha) → [índices] | null — o cabeçalho (a linha com "ID" e "Código") → as colunas que ficam (pro
     lib/planilha-csv › ler(buf, { colunas }): do .csv grande só elas viram texto)
   importar(CACHE_DIR, linhas, { quando, quem, arquivo }) → { ok, produtos, gravados, mais_novos, sem_id, repetidos, colunas,
     total } | { ok: false, erro } — linhas como os leitores devolvem; quando: a hora da exportação (ms)
   ler(CACHE_DIR) → { ok, colunas, produtos: { id: { em, v: [valor por coluna] } }, planilha } | { ok: false, erro } — guardado na
     memória enquanto o arquivo não muda; o arquivo que não existe = a tabela vazia
   estado(CACHE_DIR) → { ok, produtos, colunas, planilha } | { ok: false, erro }
   produto(CACHE_DIR, idOuCodigo) → { ok, produto: { coluna: valor } | null } | { ok: false, erro } — sem o Fornecedor (dado pessoal)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');

const ARQUIVO = 'galpao-catalogo.json';
const semAcento = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const LONGOS = new Set(['descricao curta', 'descricao complementar', 'observacoes', 'informacoes adicionais']);
const ehCabecalho = (l) => Array.isArray(l) && l.some((v) => semAcento(v) === 'id') && l.some((v) => semAcento(v) === 'codigo');

function erro(e) { return { ok: false, erro: e }; }

function colunasGuardadas(l) {
  if (!ehCabecalho(l)) return null;
  const r = [];
  l.forEach((v, k) => { const s = semAcento(v); if (s && !LONGOS.has(s)) r.push(k); });
  return r;
}

function valor(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  const t = String(v).trim();
  return t === '' ? null : t;
}
/* o ID do Bling: o número (no .xls) ou o texto só de dígitos (no .csv), sem o ".0" */
function idDe(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? String(v) : null;
  const t = String(v == null ? '' : v).trim().replace(/\.0+$/, '');
  return /^\d+$/.test(t) ? t : null;
}

const vazia = () => ({ v: 1, colunas: [], produtos: {} });
const valida = (d) => d && Array.isArray(d.colunas) && d.produtos && typeof d.produtos === 'object' && !Array.isArray(d.produtos);

function importar(dir, linhas, op) {
  if (!dir) return erro('a pasta da empresa não está montada — a tabela não foi guardada');
  if (!Array.isArray(linhas)) return erro('a planilha não veio');
  const quando = Number(op && op.quando);
  if (!(quando > 0)) return erro('não sei a hora da planilha — a tabela não foi guardada');
  const iCab = linhas.findIndex(ehCabecalho);
  if (iCab < 0) return erro('não achei o cabeçalho (as colunas "ID" e "Código") — a tabela não foi guardada');
  const arq = path.join(String(dir), ARQUIVO);
  let d;
  try { d = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : vazia(); } catch (e) { d = null; }
  if (!valida(d)) return erro('não consegui ler a tabela guardada (' + ARQUIVO + ') — nada foi gravado nela');
  /* as colunas desta planilha → a posição de cada uma na tabela (a nova entra no fim) */
  const chaves = d.colunas.map(semAcento), mapa = [];
  let iId = -1;
  linhas[iCab].forEach((nome, k) => {
    const s = semAcento(nome);
    if (!s || LONGOS.has(s)) return;
    if (s === 'id' && iId < 0) iId = k;
    let j = chaves.indexOf(s);
    if (j < 0) { j = d.colunas.length; d.colunas.push(String(nome).trim()); chaves.push(s); }
    mapa.push([k, j]);
  });
  const r = { ok: true, produtos: 0, gravados: 0, mais_novos: 0, sem_id: 0, repetidos: 0 };
  const vistos = new Set();
  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (!Array.isArray(l) || !l.some((v) => v != null && String(v).trim() !== '')) continue;   /* (a linha vazia) */
    r.produtos++;
    const id = idDe(l[iId]);
    if (!id) { r.sem_id++; continue; }
    if (vistos.has(id)) { r.repetidos++; continue; }
    vistos.add(id);
    const x = d.produtos[id] && typeof d.produtos[id] === 'object' ? d.produtos[id] : null;
    if (x && Number(x.em) > quando) { r.mais_novos++; continue; }   /* (a guardada é de uma exportação mais nova) */
    const v = x && Array.isArray(x.v) ? x.v.slice() : [];
    for (const [k, j] of mapa) v[j] = k === iId ? id : k < l.length ? valor(l[k]) : null;   /* (o ID sempre o texto — no .xls vem número) */
    for (let j = 0; j < d.colunas.length; j++) if (v[j] === undefined) v[j] = null;
    d.produtos[id] = { em: quando, v };
    r.gravados++;
  }
  d.planilha = { em: new Date().toISOString(), quem: String((op && op.quem) || ''), arquivo: String((op && op.arquivo) || ''),
    exportada_em: new Date(quando).toISOString(), produtos: r.produtos, gravados: r.gravados };
  /* a gravação num arquivo ao lado e depois a troca: o de antes fica inteiro se o disco falhar */
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    const tmp = arq + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, arq);
  } catch (e) { return erro('não consegui gravar a tabela (' + String((e && e.message) || e).slice(0, 120) + ') — nada foi gravado nela'); }
  return Object.assign(r, { colunas: d.colunas.length, total: Object.keys(d.produtos).length });
}

/* a leitura, guardada na memória enquanto o arquivo não muda (a gravação troca o arquivo inteiro: outro inode) */
const _lidos = new Map();
function ler(dir) {
  if (!dir) return erro('a pasta da empresa não está montada');
  const arq = path.join(String(dir), ARQUIVO);
  let st;
  try { st = fs.statSync(arq); } catch (e) { return e && e.code === 'ENOENT' ? Object.assign({ ok: true, planilha: null }, vazia()) : erro('não consegui ler a tabela guardada'); }
  const c = _lidos.get(arq);
  if (c && c.ino === st.ino && c.mtime === st.mtimeMs && c.tam === st.size) return c.r;
  let d = null;
  try { d = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { d = null; }
  if (!valida(d)) return erro('não consegui ler a tabela guardada');
  const r = { ok: true, colunas: d.colunas, produtos: d.produtos, planilha: d.planilha || null };
  _lidos.set(arq, { ino: st.ino, mtime: st.mtimeMs, tam: st.size, r });
  return r;
}

function estado(dir) {
  const t = ler(dir);
  if (!t.ok) return t;
  return { ok: true, produtos: Object.keys(t.produtos).length, colunas: t.colunas.length, planilha: t.planilha };
}

/* um produto, pelo ID do Bling ou pelo código (sem diferença de maiúscula) → { coluna: valor } com as colunas que têm valor. O
   Fornecedor fica guardado mas NÃO sai pela consulta (é a rota do admin): no Bling ele pode ser o nome de uma pessoa — e rota não
   devolve dado pessoal (CLAUDE.md; no .csv do dono de 12/12, os 4 preenchidos eram o nome de uma pessoa) */
const NAO_SAI = new Set(['fornecedor']);
function produto(dir, chave) {
  const t = ler(dir);
  if (!t.ok) return t;
  const k = String(chave == null ? '' : chave).trim();
  if (!k) return { ok: true, produto: null };
  let x = /^\d+$/.test(k) ? t.produtos[k] : null;
  if (!x) {
    const iCod = t.colunas.map(semAcento).indexOf('codigo'), K = k.toUpperCase();
    if (iCod >= 0) for (const id of Object.keys(t.produtos)) { const y = t.produtos[id]; if (y && Array.isArray(y.v) && String(y.v[iCod] == null ? '' : y.v[iCod]).toUpperCase() === K) { x = y; break; } }
  }
  if (!x || !Array.isArray(x.v)) return { ok: true, produto: null };
  const o = {};
  t.colunas.forEach((c, j) => { if (x.v[j] != null && !NAO_SAI.has(semAcento(c))) o[c] = x.v[j]; });
  return { ok: true, produto: o, exportada_em: new Date(Number(x.em)).toISOString() };
}

module.exports = { ARQUIVO, LONGOS, colunasGuardadas, importar, ler, estado, produto };
