'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ETIQUETAS DO CHECKOUT — código único das três empresas (14/09/2026).

   Passo 1 da Fase 3. Era espelhado com diferença ZERO depois de normalizar a tag.
   Entra por parâmetro só a TAG do log, que é o que identifica a empresa na linha
   quando se lê o log do serviço durante um problema de impressão.
   ──────────────────────────────────────────────────────────────────────────── */

function criar(cfg) {
  for (const n of ['tag', 'base']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/etiquetas: falta ' + n);
  }
  const { tag, mm: mmEtiquetas } = cfg;
  // etiquetas.js — etiqueta de postagem: baixa do Bling (ZPL ou PDF nativo) e converte ZPL→PDF via Labelary.

  const { fs, path, fetch, garantirToken, QZ_CERT, QZ_PRIVKEY, VERSAO, BLING_BASE,
  CACHE_DIR, SIT_ATENDIDO, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, RETENCAO_DIAS, ETIQ_FORMATO, CRON_EXPR,
  MANIFEST_FILE, SKU_EAN_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESERVA_TTL_MS, KIT_CACHE_FILE, LOC_FILE, LOC_LOG_FILE,
  EAN_INDEX_FILE, ARQUIVO_DIR, ARQUIVO_DIAS, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, SCHEMA, LOJA_MKT, MKT_NOME,
  sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
  salvarSkuEan, lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = cfg.base;

  const AdmZip = require('adm-zip');
  const { pdfValido, zplCompleto, separarDefeito } = require('./etiqueta-valida');   /* 16/12/2026 (Codex A041) */
  const https = require('https');
  const _zipReg = require('./etiqueta-zip-registro');   /* 29/12/2026 (Codex A042): o ZIP com mais de uma etiqueta, anotado */

  async function baixarEtiqueta(blingId) {
  const { ok, data } = await blingGet(`/logisticas/etiquetas?formato=${ETIQ_FORMATO}&idsVendas[]=${blingId}`);
  const item = ok && data && data.data && data.data[0];
  const link = item && item.link;
  if (!link) return null;
  try {
    const r = await fetch(link);
    if (!r.ok) return null;
    const buf = await r.buffer();
    if (!buf || buf.length < 4) return null;
    // 'PK' (0x50 0x4B) = arquivo ZIP → descompacta e pega o conteúdo
    if (buf[0] === 0x50 && buf[1] === 0x4B) {
      try {
        const zip = new AdmZip(buf);
        const entries = zip.getEntries();
        if (!entries.length) return null;
        await _zipReg.anotar(CACHE_DIR, 'zpl', blingId, entries);
        const ent = entries.find(e => /\.(txt|zpl)$/i.test(e.entryName)) || entries[0];
        const conteudo = ent.getData().toString('utf8');
        if (conteudo && conteudo.indexOf('^XA') >= 0 && !zplCompleto(conteudo).ok) return null;   /* Codex A041: ZPL cortado não é etiqueta */
        return conteudo || null;
      } catch (e) { return null; }
    }
    // não-zip: assume conteúdo direto (ZPL/texto)
    const txt = buf.toString('utf8');
    if (!txt || /<html|not\s*found/i.test(txt.slice(0, 200))) return null;
    if (txt.indexOf('^XA') >= 0 && !zplCompleto(txt).ok) return null;   /* Codex A041: ZPL cortado não é etiqueta */
    return txt;
  } catch (e) { return null; }
  }

  async function baixarEtiquetaPDF(blingId) {
  const { ok, data } = await blingGet(`/logisticas/etiquetas?formato=PDF&idsVendas[]=${blingId}`);
  const item = ok && data && data.data && data.data[0];
  const link = item && item.link;
  if (!link) return null;
  try {
    const r = await fetch(link);
    if (!r.ok) return null;
    let buf = Buffer.from(await r.arrayBuffer());
    // 14/08 — MEDIDO no pedido Amazon 26599886380 da GOOD: o Bling DEVOLVE o link, mas o
    // arquivo vem ZIPADO (assinatura PK, 49 KB, content-type application/octet-stream) com o
    // PDF dentro. Como aqui só se aceitava algo começando em %PDF, o retorno era null EM
    // SILÊNCIO e o pedido ficava "sem etiqueta" pra sempre, mesmo o Bling tendo a etiqueta.
    // A função irmã (ZPL) já descompactava; esta não. Agora as duas tratam ZIP.
    if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4B) {
      try {
        const zip = new AdmZip(buf);
        const entries = zip.getEntries() || [];
        if (!entries.length) return null;
        await _zipReg.anotar(CACHE_DIR, 'pdf', blingId, entries);
        const ent = entries.find(e2 => /\.pdf$/i.test(e2.entryName)) || entries[0];
        buf = ent.getData();
      } catch (e) { return null; }
    }
    /* 16/12/2026 (Codex A041): começar com %PDF não basta (17 bytes cortados passavam) — tem que abrir e ter página */
    if (!(await pdfValido(buf)).ok) return null;
    return buf;
  } catch (e) { return null; }
  }

  function labelaryPost(zpl) {
  return new Promise((resolve) => {
    let data;
    try { data = Buffer.from(zpl, 'utf8'); } catch (e) { return resolve({ status: 0, buf: null }); }
    const req = https.request({
      hostname: 'api.labelary.com',
      path: '/v1/printers/8dpmm/labels/4x6/0/',
      method: 'POST',
      headers: { 'Accept': 'application/pdf', 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': data.length }
    }, (resp) => {
      const chunks = [];
      resp.on('data', (c) => chunks.push(c));
      resp.on('end', () => resolve({ status: resp.statusCode || 0, buf: Buffer.concat(chunks) }));
      resp.on('error', () => resolve({ status: 0, buf: null }));
    });
    req.on('error', () => resolve({ status: 0, buf: null }));
    req.setTimeout(25000, () => { try { req.destroy(); } catch (e) {} resolve({ status: 0, buf: null }); });
    req.write(data);
    req.end();
  });
  }

  async function zplParaPdf(zpl) {
  if (!zpl || zpl.indexOf('^XA') < 0) return null; // não parece ZPL
  for (let t = 0; t < 4; t++) {
    const r = await labelaryPost(zpl);
    if (r.status === 200 && r.buf && r.buf.slice(0, 4).toString('latin1') === '%PDF') return r.buf;
    if (r.status === 429) { await sleep(1500 + t * 1200); continue; }   // rate limit → espera mais
    await sleep(700 + t * 500);   // queda/resposta estranha → espera e retenta
  }
  return null;
  }

  async function etiquetaPdf(blingId, dir) {
  /* Codex #1362: pedido do Madeira de lote de vários pedidos (ou pedido × NF que não batem) — o PDF guardado é o lote inteiro:
     não sai por porta nenhuma (A4, /imprimir, arquivo, e-mail) */
  if (mmEtiquetas && dir) { try { const _s0 = readJson(path.join(dir, 'pedido.json'), null); if (_s0 && _s0.marketplace === 'madeira' && require('./etiqueta-madeira').barrarMadeira({ dir, snap: _s0, mmEtq: mmEtiquetas })) return null; } catch (e) {} }
  // 0) PDF já cacheado nesta pasta → usa direto (offline; não depende do Bling re-servir, ex: Amazon pós-despacho)
  if (dir) { try { const c = fs.readFileSync(path.join(dir, 'etiqueta.pdf')); if (c && c.length) { if ((await pdfValido(c)).ok) return c; separarDefeito(path.join(dir, 'etiqueta.pdf')); } } catch (e) {} }   /* Codex A041: o cache defeituoso sai do caminho */
  // porte (Codex): se o admin ANEXOU a etiqueta, o Bling NÃO manda aqui. O passo 1
  // pedia o PDF ao Bling ANTES do ZPL local — então /etiqueta-pdf e /imprimir voltavam
  // a servir a etiqueta VELHA. Com o carimbo, pula direto pro ZPL que ele subiu.
  let _anexada = false;
  if (dir) { try { const _s = JSON.parse(fs.readFileSync(path.join(dir, 'pedido.json'), 'utf8')); _anexada = !!(_s && _s.etiqueta_anexada); } catch (e) {} }
  // 1) PDF nativo do Bling — o Bling gera o PDF da etiqueta de qualquer marketplace
  if (!_anexada) { try { const direto = await baixarEtiquetaPDF(blingId); if (direto) return direto; } catch (e) {} }
  // 2) fallback offline: ZPL cacheado → Labelary
  let zpl = null;
  if (dir) { try { zpl = fs.readFileSync(path.join(dir, `etiqueta.${ETIQ_FORMATO.toLowerCase()}`), 'utf8'); } catch (e) {} }
  if (!zpl && !_anexada) { try { zpl = await baixarEtiqueta(blingId); } catch (e) {} }
  if (zpl && zplCompleto(zpl).ok) { try { const p = await zplParaPdf(zpl); if (p) return p; } catch (e) {} }   /* Codex A041: só o ZPL inteiro */
  // 3) MADEIRA MADEIRA: não tem etiqueta no Bling. Lê o snapshot (pedido.json), acha o
  //    batch no mapa (sincronizado pela extensão) e baixa o PDF direto do MM com o token.
  //    O módulo MM vem por cfg (nem toda empresa vende nesse canal, ex: AMBTotal).
  /* Codex #729: a etiqueta do Madeira agora pode existir só em ZPL (o ciclo usa o ZPL público do portal; o PDF com token
     dava timeout) — a peça converte esse ZPL pro A4 com o mesmo zplParaPdf daqui e guarda o PDF; o PDF com token por último */
  if (mmEtiquetas) { try {
    const snap = dir ? readJson(path.join(dir, 'pedido.json'), null) : null;
    const pdf = await require('./etiqueta-madeira').pdfDaEtiquetaMadeira({ dir, snap, mmEtq: mmEtiquetas, zplParaPdf });
    if (pdf) return pdf;
  } catch (e) {} }
  return null;
  }


  return { baixarEtiqueta, baixarEtiquetaPDF, labelaryPost, zplParaPdf, etiquetaPdf };

}

module.exports = { criar };
