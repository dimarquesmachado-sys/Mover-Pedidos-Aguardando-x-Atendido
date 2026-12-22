'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ETIQUETA DO MADEIRA MADEIRA NO CICLO DO CHECKOUT — peça única (23/10/2026).

   O dono (23/10): dois pedidos do Madeira da GOOD com a etiqueta JÁ emitida no Madeira e no mapa, e o card "sem
   etiqueta". Medido: o ciclo só considerava a etiqueta pelo PDF do lote (envios.madeiramadeira, com o token), e esse
   download dava "timeout (30s)". Só que a IMPRESSÃO do galpão (rota /etiqueta-madeira-zpl) usa o ZPL do lote pelo
   endereço PÚBLICO do portal (sem token, sem sessão) — ou seja, a etiqueta estava disponível o tempo todo; o ciclo é
   que não olhava por esse caminho. E o card não dizia o motivo.

   Agora (as três empresas — o bloco era cópia em cada ciclo):
   · ZPL PRIMEIRO (público; o mesmo arquivo `etiqueta-correios.zpl` que a impressão usa — baixou aqui, a impressão
     reaproveita); o PDF (com token) fica de reserva;
   · o lote é procurado também pela NF SEM o zero da frente (o Bling mostra 080809, o Madeira grava 80809);
   · sem etiqueta, devolve o MOTIVO (vai pro card): "a Toolbox ainda não trouxe o lote" × "achei o lote, mas não baixou".
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');

const ARQ_ZPL = 'etiqueta-correios.zpl';   /* o MESMO da rota de impressão (/etiqueta-madeira-zpl) */
const ARQ_PDF = 'etiqueta.pdf';
const { pdfValido, zplCompleto, separarDefeito } = require('./etiqueta-valida');
const _gravar = (arq, conteudo) => { try { require('../escrita-atomica').gravarAtomico(arq, conteudo); } catch (e) {} };   /* Codex A041: nunca um arquivo pela metade no lugar da etiqueta */

/* 16/12/2026 (Codex A041): "páginas" de um PDF que não abre NÃO é 1 — é zero, e ele não vale como etiqueta (pdfValido) */

/* 16/12/2026 (Codex A037): o lote do pedido, por ÍNDICES SEPARADOS — o pedido pelo índice de pedido, a NF pelo de NF (sem os
   zeros da frente). Se os dois respondem lotes diferentes, ou o lote achado pelo pedido é de OUTRA NF, não há resposta segura:
   não libera etiqueta nenhuma ("a NF 88 jamais pode usar a da NF 51"). → { reg, conflito } */
const _semZero = (v) => { const t = String(v == null ? '' : v).trim().replace(/^0+/, ''); return t || null; };
function loteDoPedido(mmEtq, numeroLoja, nfNum) {
  const rp = numeroLoja ? mmEtq.acharLotePorPedido(String(numeroLoja).trim()) : null;
  const rn = _semZero(nfNum) ? mmEtq.acharLotePorNf(nfNum) : null;
  if (rp && rn && String(rp.batch) !== String(rn.batch)) return { reg: null, conflito: 'o pedido aponta pro lote ' + rp.batch + ' e a NF ' + nfNum + ' pro lote ' + rn.batch + ' no mapa do Madeira — não dá pra saber qual é a etiqueta certa; confira' };
  if (rp && _semZero(nfNum) && rp.nf != null && _semZero(rp.nf) !== _semZero(nfNum)) return { reg: null, conflito: 'o lote ' + rp.batch + ' do Madeira é da NF ' + rp.nf + ', não da ' + nfNum + ' — confira antes de imprimir' };
  return { reg: rp || rn || null, conflito: null };
}
/* 16/12/2026 (Codex A036): o arquivo de etiquetas do Madeira é do LOTE — com mais de um pedido no lote ele traz as etiquetas
   de todos, e nada no arquivo diz qual é de qual pedido. Até haver identificador confirmado, lote de vários pedidos fica pra
   CONFERÊNCIA (o card diz) e a impressão sai no nível do lote (/etiqueta-madeira-zpl/<pedido>?lote=1). Vários volumes do
   MESMO pedido (lote de um pedido só) seguem como sempre. */
function pedidosNoLote(mmEtq, reg) { return reg && reg.batch && typeof mmEtq.pedidosDoLote === 'function' ? mmEtq.pedidosDoLote(reg.batch).length : 1; }
const motivoLoteDeVarios = (reg, n) => 'o lote ' + reg.batch + ' do Madeira tem ' + n + ' pedidos juntos e o arquivo de etiquetas é do lote inteiro (não diz qual é de qual pedido) — confira e imprima pelo lote';

/* Codex #1362: a guarda das portas de impressão (A4, /imprimir, arquivo, e-mail) — o PDF/ZPL do Madeira guardado no pedido (de
   versão anterior, ou do arquivo) não pode sair se o lote dele é de vários pedidos (ou pedido × NF não batem). Bloqueado: tira
   os dois arquivos do caminho e devolve o motivo; liberado: null. o: { dir, snap, mmEtq } */
function barrarMadeira(o) {
  const dir = o && o.dir, snap = (o && o.snap) || {}, mmEtq = o && o.mmEtq;
  /* Codex #1362: a etiqueta ANEXADA à mão pelo admin é a deste pedido (o conserto suportado pro lote de vários) — não é barrada */
  if (snap.etiqueta_anexada) return null;
  if (!dir || snap.marketplace !== 'madeira' || !mmEtq || typeof mmEtq.acharLotePorPedido !== 'function' || typeof mmEtq.acharLotePorNf !== 'function') return null;
  const nfN = snap.nf && snap.nf.numero != null ? String(snap.nf.numero).trim() : '';
  const ach = loteDoPedido(mmEtq, snap.numero_loja, nfN);
  let motivo = ach.conflito || null;
  if (!motivo && ach.reg) { const n = pedidosNoLote(mmEtq, ach.reg); if (n > 1) motivo = motivoLoteDeVarios(ach.reg, n); }
  if (motivo) for (const f of [ARQ_PDF, ARQ_ZPL]) separarDefeito(path.join(dir, f));
  return motivo;
}

/* converte cada volume do ZPL com o conversor da casa e junta numa só PDF (ordem dos volumes); qualquer falha → null */
async function zplVolumesParaPdf(zpl, zplParaPdf) {
  const blocos = String(zpl || '').match(/\^XA[\s\S]*?\^XZ/g) || [];
  if (!blocos.length) return null;
  if (blocos.length === 1) return await zplParaPdf(blocos[0]);
  const { PDFDocument } = require('pdf-lib');
  const saida = await PDFDocument.create();
  for (const b of blocos) {
    const buf = await zplParaPdf(b);
    if (!buf || !buf.length) return null;
    const doc = await PDFDocument.load(buf);
    for (const pg of await saida.copyPages(doc, doc.getPageIndices())) saida.addPage(pg);
  }
  return Buffer.from(await saida.save());
}

/* Codex #729: backoff por lote — se o ZPL público E o PDF com token acabaram de falhar, não repete na hora (cada tentativa
   custa até ~2 min; uma fila de pedidos assim estouraria o watchdog de 15 min do ciclo) */
const BACKOFF_MS = 10 * 60 * 1000;
const falhouEm = new Map();
function limparBackoff() { falhouEm.clear(); }
/* 22/12/2026 (auditoria do Codex de 12/2026, A040): a espera é POR CONTA e lote. O mapa é do processo (as empresas dividem) e a
   chave era só o número do lote — nada garante que o Madeira não repita número entre vendedores: a falha da conta A fazia a
   conta B pular o download do lote de mesmo número, com o arquivo disponível. A conta é a pasta do checkout da empresa (a de
   cima da pasta do pedido): cada empresa tem a sua */
const chaveDaEspera = (dir, batch) => path.dirname(path.resolve(String(dir))) + '|' + String(batch);

/* o: { dir, ped, nf, mmEtq } — mmEtq = o módulo do mapa do Madeira DA EMPRESA (null = a empresa não vende no Madeira)
   devolve { ok, volumes, via: 'cache-zpl'|'cache-pdf'|'zpl'|'pdf'|null, motivo, conferir? } */
async function etiquetaMadeiraNoCiclo(o) {
  const dir = o.dir, ped = o.ped || {}, nf = o.nf || null, mmEtq = o.mmEtq || null;
  const fZpl = path.join(dir, ARQ_ZPL), fPdf = path.join(dir, ARQ_PDF);
  const temMapa = !!(mmEtq && typeof mmEtq.acharLotePorPedido === 'function' && typeof mmEtq.acharLotePorNf === 'function');
  const nfNum = nf && nf.numero != null ? String(nf.numero).trim() : '';
  /* Codex #1362: a etiqueta ANEXADA à mão pelo admin (o conserto do lote de vários) vale como a deste pedido — as guardas do lote
     não a tiram do caminho (só a conferência de arquivo inteiro, abaixo) */
  const anexada = (() => { try { return !!JSON.parse(fs.readFileSync(path.join(dir, 'pedido.json'), 'utf8')).etiqueta_anexada; } catch (e) { return false; } })();
  const achado = (temMapa && !anexada) ? loteDoPedido(mmEtq, ped.numeroLoja, nfNum) : { reg: null, conflito: null };
  const reg = achado.reg;
  /* Codex #1362: pedido × NF que não batem — a etiqueta guardada pode ser de outra NF: sai do caminho ANTES de valer o cache */
  if (achado.conflito) {
    for (const f of [fZpl, fPdf]) separarDefeito(f);
    return { ok: false, volumes: 1, via: null, conferir: true, motivo: achado.conflito };
  }
  /* lote de vários pedidos: a etiqueta guardada (de versão anterior) é o LOTE inteiro — sai do caminho; o pedido vai pra conferência */
  if (reg && reg.batch) {
    const n = pedidosNoLote(mmEtq, reg);
    if (n > 1) {
      for (const f of [fZpl, fPdf]) separarDefeito(f);
      return { ok: false, volumes: 1, via: null, conferir: true, motivo: motivoLoteDeVarios(reg, n) };
    }
  }
  /* cache — só o que está inteiro (Codex A041); o defeituoso sai do caminho e o ciclo baixa de novo */
  try {
    if (fs.existsSync(fZpl)) { const v = zplCompleto(fs.readFileSync(fZpl, 'utf8')); if (v.ok) return { ok: true, volumes: v.blocos, via: 'cache-zpl', motivo: null }; separarDefeito(fZpl); }
    if (fs.existsSync(fPdf)) { const v = await pdfValido(fs.readFileSync(fPdf)); if (v.ok) return { ok: true, volumes: v.paginas, via: 'cache-pdf', motivo: null }; separarDefeito(fPdf); }
  } catch (e) { /* cache ilegível: segue pro download */ }
  if (!temMapa) return { ok: false, volumes: 1, via: null, motivo: null };
  if (!reg || !reg.batch) {
    return { ok: false, volumes: 1, via: null,
      motivo: 'a Toolbox ainda não trouxe o lote deste pedido do Madeira — abra o painel do Madeira (Etiquetas) no navegador da empresa' };
  }
  const motivoFalha = 'achei o lote ' + reg.batch + ' no Madeira, mas a etiqueta não baixou inteira (nem o ZPL nem o PDF) — tento de novo no próximo ciclo';
  const espera = chaveDaEspera(dir, reg.batch);
  const ult = falhouEm.get(espera);
  if (ult && Date.now() - ult < BACKOFF_MS) return { ok: false, volumes: 1, via: null, motivo: motivoFalha };
  /* 1) ZPL público (o que a impressão usa) — só o inteiro vale */
  if (typeof mmEtq.zplPorBatch === 'function') {
    let z = null; try { z = await mmEtq.zplPorBatch(reg.batch); } catch (e) { z = null; }
    const v = zplCompleto(z);
    if (v.ok) { _gravar(fZpl, z); return { ok: true, volumes: v.blocos, via: 'zpl', motivo: null }; }
  }
  /* 2) PDF com token (reserva) — só o que abre e tem página */
  if (typeof mmEtq.pdfPorBatch === 'function') {
    let b = null; try { b = await mmEtq.pdfPorBatch(reg.batch); } catch (e) { b = null; }
    const v = await pdfValido(b);
    if (v.ok) { _gravar(fPdf, b); return { ok: true, volumes: v.paginas, via: 'pdf', motivo: null }; }
  }
  falhouEm.set(espera, Date.now());
  return { ok: false, volumes: 1, via: null, motivo: motivoFalha };
}

/* Codex #729: a impressão em A4 (/etiqueta-pdf) também precisa da etiqueta do Madeira quando ela só existe em ZPL (o
   PDF com token dá timeout). Converte o ZPL do ciclo (etiqueta-correios.zpl) — ou o ZPL público, se o ciclo ainda não
   baixou — com o MESMO conversor que o A4 já usa pros outros canais (zplParaPdf, Labelary), e guarda o PDF pra próxima
   vez; o PDF com token fica por último.
   16/12/2026 (Codex A036/A037/A041): o lote pelo índice certo, lote de vários pedidos não sai em A4 (é do lote inteiro), e só
   ZPL inteiro / PDF que abre valem.
   o: { dir, snap, mmEtq, zplParaPdf } — devolve o Buffer do PDF ou null */
async function pdfDaEtiquetaMadeira(o) {
  const dir = o.dir, snap = o.snap || {}, mmEtq = o.mmEtq || null;
  if (!dir || snap.marketplace !== 'madeira') return null;
  const temMapa = !!(mmEtq && typeof mmEtq.acharLotePorPedido === 'function' && typeof mmEtq.acharLotePorNf === 'function');
  const nfN = snap.nf && snap.nf.numero != null ? String(snap.nf.numero).trim() : '';
  const achado = temMapa ? loteDoPedido(mmEtq, snap.numero_loja, nfN) : { reg: null, conflito: null };
  const reg = achado.reg;
  if (achado.conflito || (reg && pedidosNoLote(mmEtq, reg) > 1)) return null;
  let z = null;
  try { z = fs.readFileSync(path.join(dir, ARQ_ZPL), 'utf8'); } catch (e) { z = null; }
  if (z != null && !zplCompleto(z).ok) { separarDefeito(path.join(dir, ARQ_ZPL)); z = null; }
  if (!z && reg && reg.batch && typeof mmEtq.zplPorBatch === 'function') {
    try { z = await mmEtq.zplPorBatch(reg.batch); } catch (e) { z = null; }
    if (zplCompleto(z).ok) _gravar(path.join(dir, ARQ_ZPL), z); else z = null;
  }
  if (z && typeof o.zplParaPdf === 'function') {
    /* Codex #729: o zplParaPdf (Labelary /0/) devolve SÓ a 1ª etiqueta — converte cada volume (^XA..^XZ) e junta; se um falhar, não guarda PDF incompleto */
    let p = null; try { p = await zplVolumesParaPdf(z, o.zplParaPdf); } catch (e) { p = null; }
    if (p && (await pdfValido(p)).ok) { _gravar(path.join(dir, ARQ_PDF), p); return p; }
  }
  if (reg && reg.batch && typeof mmEtq.pdfPorBatch === 'function') {
    try { const b = await mmEtq.pdfPorBatch(reg.batch); if ((await pdfValido(b)).ok) return b; } catch (e) {}
  }
  return null;
}

module.exports = { etiquetaMadeiraNoCiclo, pdfDaEtiquetaMadeira, zplVolumesParaPdf, limparBackoff, loteDoPedido, pedidosNoLote, barrarMadeira, ARQ_ZPL, ARQ_PDF };
