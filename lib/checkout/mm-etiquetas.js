'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ETIQUETAS DO MADEIRA MADEIRA — o módulo da ponte (mapa dos lotes, sync da Toolbox, download) em PEÇA ÚNICA
   (23/10/2026). Eram DUAS cópias de 341 linhas — good-mm-etiquetas e girassol-mm-etiquetas — iguais a menos do nome
   da empresa e do arquivo do mapa; e a rota de impressão da AMB carregava o módulo da GIRASSOL (cópia de cópia), ou
   seja: um pedido "madeira" da AMB procuraria a etiqueta no mapa da Girassol.

   Agora: criarMmEtiquetas(empresa) monta o módulo DA empresa — rotas /<empresa>-mm-etiquetas/*, as variáveis
   <EMPRESA>_MM_TOKEN / _MM_SYNC_KEY / _MM_DATA e o mapa em /data/<empresa>-mm-mapa.json (ou o _MM_DATA). As pastas
   good-mm-etiquetas e girassol-mm-etiquetas viraram uma linha cada (quem já dava require nelas segue igual); empresa
   nova que vender no Madeira: uma pasta <empresa>-mm-etiquetas com a mesma linha e as três variáveis no Render.
   ───────────────────────────────────────────────────────────────────────────── */

const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const _instancias = {};
function criarMmEtiquetas(empresa) {
  const emp = String(empresa || '').trim().toLowerCase();
  if (!/^[a-z0-9]+$/.test(emp)) throw new Error('lib/checkout/mm-etiquetas: empresa inválida: ' + empresa);
  if (_instancias[emp]) return _instancias[emp];   /* uma instância por empresa (o mapa é um arquivo só) */
  const MOD = emp + '-mm-etiquetas';
  const ENV = emp.toUpperCase();
  const NOMES = { good: 'GOOD Import', girassol: 'Magazine Girassol', amb: 'AMBTotal' };

  const VERSAO = MOD + ' v27/06 b2 (lib)';

  const ENVIOS = 'https://envios.madeiramadeira.com.br';
  const MM_PUB = 'https://marketplace.madeiramadeira.com.br/v1'; // API pública (token) p/ enriquecer NF + pedido_mm
  const PORTAL = 'https://painelmarketplace.madeiramadeira.com.br'; // Portal (ZPL térmico 10x15 — PÚBLICO, sem token/sessão)
  const agent = new https.Agent({ family: 4, keepAlive: false });

  const DATA_FILE = (process.env[ENV + '_MM_DATA'] || (fs.existsSync('/data') ? path.join('/data', emp + '-mm-mapa.json') : path.join(os.tmpdir(), emp + '-mm-mapa.json')));

  // ── Helpers HTTP locais ──────────────────────────────────────────────
  function json(res, code, body) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body, null, 2)); }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function corsHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-MM-Key'
    };
  }

  // ── Armazenamento do mapa (JSON simples) ─────────────────────────────
  /* 25/12/2026 (auditoria do Codex A038/A039): três respostas diferentes — 'novo' (o arquivo ainda não existe), 'ok' e a falha:
     'ilegivel' (o disco não deixou ler) ou 'estragado' (leu, e não é um mapa). Quem só procura etiqueta usa o lerMapa (na falha,
     nada achado); quem GRAVA olha o estado: um mapa que não deu pra ler não pode virar um mapa vazio gravado por cima. */
  const _vazio = () => ({ byOrder: {}, updatedAt: null, total: 0 });
  const _objeto = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  function lerMapaEstado() {
    let txt;
    try { txt = fs.readFileSync(DATA_FILE, 'utf8'); }
    catch (e) { return { estado: e && e.code === 'ENOENT' ? 'novo' : 'ilegivel', mapa: _vazio(), erro: (e && e.code) || 'erro' }; }
    try {
      const m = JSON.parse(txt);
      if (_objeto(m) && (m.byOrder == null || _objeto(m.byOrder)) && (m.byBatch == null || _objeto(m.byBatch))) return { estado: 'ok', mapa: m };
    } catch (e) {}
    return { estado: 'estragado', mapa: _vazio(), erro: 'conteudo' };
  }
  function lerMapa() { return lerMapaEstado().mapa; }
  function salvarMapa(m) {
    try { require('../escrita-atomica').gravarAtomico(DATA_FILE, JSON.stringify(m)); return true; }
    catch (e) { console.error('[' + MOD + '] mapa NÃO gravado: ' + ((e && e.code) || (e && e.message))); return false; }
  }

  // GET na API pública do MM (host marketplace) com o token. Resolve null em erro.
  function mmPublicGet(pathRel) {
    return new Promise((resolve) => {
      const token = process.env[ENV + '_MM_TOKEN'] || '';
      if (!token) return resolve(null);
      const headers = { 'TOKENMM': token, 'Accept': 'application/json', 'User-Agent': MOD + '/1.0' };
      let req;
      try {
        req = https.request(MM_PUB + pathRel, { method: 'GET', agent, headers, timeout: 20000 }, (resp) => {
          const chunks = [];
          resp.on('data', c => chunks.push(c));
          resp.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { resolve(null); } });
        });
      } catch (e) { return resolve(null); }
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
      req.end();
    });
  }

  // Busca NF (número) + pedido_mm de um pedido MM (id_pedido) pela API pública.
  async function enriquecerPedido(orderId) {
    const j = await mmPublicGet('/pedido/id/' + encodeURIComponent(orderId));
    const d = j && (j.data || (Array.isArray(j) ? j[0] : null));
    if (!d) return null;
    let nf = null;
    if (Array.isArray(d.faturamento) && d.faturamento[0] && d.faturamento[0].numero != null) nf = String(d.faturamento[0].numero);
    const pedidoMm = d.pedido_mm != null ? String(d.pedido_mm) : null;
    return { nf, pedidoMm };
  }

  // Recebe a lista de lotes da extensão e atualiza o mapa.
  // Cada lote esperado: { batch, status, order_id|orders:[{order_id}], objects:[sro], file }
  // Só guarda lotes PRONTOS (status 2 e com batch). Enriquece com NF + pedido_mm (1x por pedido)
  // pra o checkout poder casar por numeroLoja OU NF OU pedido_mm.
  /* 25/12/2026 (auditoria do Codex A038): DUAS PARTES. 1) a que espera a rede (NF e pedido_mm de cada pedido) não grava nada; 2) a
     gravação relê o mapa de AGORA, junta e grava, sem espera no meio — antes o mapa lido no começo era regravado no fim, e o lote que
     outra sincronização gravou na espera sumia. A039: só confirma o que gravou; sem gravar, { ok:false } e o mapa anterior fica. */
  let _ultimaVez = 0;
  async function aplicarLotes(lotes) {
    const vez = _ultimaVez = Math.max(Date.now(), _ultimaVez + 1);   /* a hora em que ESTA lista chegou: a mais nova vale, em qualquer ordem de conclusão */
    const mudancas = [];
    let novos = 0, atualizados = 0, enriquecidos = 0;
    const antes = lerMapa().byOrder || {};
    for (const lote of (Array.isArray(lotes) ? lotes : [])) {
      if (!lote) continue;
      const batch = lote.batch ?? lote.lote ?? null;
      const status = lote.status ?? null;
      if (!batch) continue;
      if (status !== undefined && status !== null && Number(status) !== 2) continue; // só prontos
      const file = lote.file || (ENVIOS + '/api/v1/lote/' + batch + '/imprimir-pdf');
      const sros = Array.isArray(lote.objects) ? lote.objects : (lote.sro ? [lote.sro] : []);
      // order_ids do lote
      let orderIds = [];
      if (Array.isArray(lote.orders)) orderIds = lote.orders.map(o => String(o.order_id ?? o.id ?? o)).filter(Boolean);
      else if (lote.order_id != null) orderIds = [String(lote.order_id)];
      const regs = [];
      for (let i = 0; i < orderIds.length; i++) {
        const oid = orderIds[i];
        const ant = antes[oid] || null;
        const reg = { batch: String(batch), sro: sros[i] || sros[0] || null, file, status: 2,
          nf: (ant && ant.nf) || (lote.nf != null ? String(lote.nf) : null),
          pedido_mm: (ant && ant.pedido_mm) || null, ts: vez };
        // enriquece (NF + pedido_mm) só se ainda faltar algo — 1x por pedido
        if (!reg.nf || !reg.pedido_mm) {
          try { const ex = await enriquecerPedido(oid); if (ex) { reg.nf = reg.nf || ex.nf; reg.pedido_mm = reg.pedido_mm || ex.pedidoMm; enriquecidos++; } } catch (e) {}
          await sleep(250);
        }
        regs.push([oid, reg]);
      }
      mudancas.push({ batch: String(batch), orderIds, regs });
    }
    /* ── daqui até gravar NÃO pode haver espera (await) ── */
    const lido = lerMapaEstado();
    if (lido.estado === 'ilegivel') return { ok: false, motivo: 'leitura', erro: 'não consegui ler o mapa das etiquetas (disco: ' + lido.erro + ')' };
    if (lido.estado === 'estragado') {
      /* o conteúdo não é mais um mapa: guarda o arquivo ao lado e recomeça com o que chegou (a extensão manda os lotes de novo a cada rodada) */
      const guardado = DATA_FILE + '.estragado-' + vez;
      try { fs.renameSync(DATA_FILE, guardado); console.error('[' + MOD + '] mapa estragado: guardei em ' + guardado + ' e recomecei'); }
      catch (e) { return { ok: false, motivo: 'estragado', erro: 'o mapa das etiquetas está estragado e não consegui guardar a cópia dele' }; }
    }
    const m = lido.mapa;
    if (!m.byOrder) m.byOrder = {};
    if (!m.byBatch) m.byBatch = {};
    for (const x of mudancas) {
      /* Codex #1362: quem está NESTE lote fica guardado pelo lote (o byOrder de um pedido é sobrescrito quando ele vai pra
         outro lote — e aí contar o byOrder dizia que o lote antigo tinha um pedido só, liberando a folha do lote inteiro) */
      m.byBatch[x.batch] = Array.from(new Set((m.byBatch[x.batch] || []).concat(x.orderIds)));
      for (const [oid, reg] of x.regs) {
        const ant = m.byOrder[oid] || null;
        /* o que outra sincronização já descobriu na espera (NF, pedido_mm) fica; e a lista que chegou DEPOIS desta não é desfeita */
        const base = ant && ant.ts > vez ? ant : reg;
        m.byOrder[oid] = Object.assign({}, base, { nf: (ant && ant.nf) || reg.nf, pedido_mm: (ant && ant.pedido_mm) || reg.pedido_mm });
        if (ant) atualizados++; else novos++;
      }
    }
    m.updatedAt = Date.now();
    m.total = Object.keys(m.byOrder).length;
    if (!salvarMapa(m)) return { ok: false, motivo: 'gravacao', erro: 'não consegui gravar o mapa das etiquetas (disco)' };
    return { ok: true, novos, atualizados, enriquecidos, total: m.total };
  }

  /* 07/11 -- O ZPL QUE A PRÓPRIA EXTENSÃO BAIXA. Caso real (GOOD, 02-04/11): 6 pedidos do Madeira com o lote no mapa e o card
     "achei o lote, mas a etiqueta não baixou (nem o ZPL nem o PDF)". O endereço "público" do ZPL responde 403 conforme de
     onde vem o pedido (o dono, na China, só baixa com VPN) -- e o servidor também não consegue mais. A extensão roda no
     navegador LOGADO no Madeira e alcança o portal: agora ela baixa o ZPL de cada lote pronto e manda junto no /sync. O
     servidor guarda aqui (um arquivo por lote) e o zplPorBatch usa ESTE antes de tentar o endereço público. Extensão
     antiga (sem o ZPL) continua funcionando como antes. */
  const ZPL_DIR = path.join(path.dirname(DATA_FILE), emp + '-mm-zpl');
  const MAX_ZPL = 3 * 1024 * 1024;
  const _loteSeguro = (b) => { const t = String(b == null ? '' : b).trim(); return /^[A-Za-z0-9_-]{1,40}$/.test(t) ? t : null; };
  /* 16/12/2026 (Codex A041): ZPL inteiro (cada ^XA com o seu ^XZ) — o cortado no meio perdia o último volume calado */
  const _zplValido = (z) => typeof z === 'string' && z.length <= MAX_ZPL && require('./etiqueta-valida').zplCompleto(z).ok;
  function zplLocal(batch) {
    const b = _loteSeguro(batch); if (!b) return null;
    try { const z = fs.readFileSync(path.join(ZPL_DIR, b + '.zpl'), 'utf8'); return _zplValido(z) ? z : null; } catch (e) { return null; }
  }
  function guardarZpl(batch, zpl) {
    const b = _loteSeguro(batch);
    if (!b || !_zplValido(zpl)) return false;
    try { fs.mkdirSync(ZPL_DIR, { recursive: true }); require('../escrita-atomica').gravarAtomico(path.join(ZPL_DIR, b + '.zpl'), zpl); return true; }
    catch (e) { return false; }
  }

  // ── Download do PDF pelo batch (host envios + TOKENMM) ────────────────
  function baixarPorUrl(fullUrl) {
    return new Promise((resolve) => {
      const token = process.env[ENV + '_MM_TOKEN'] || '';
      if (!token) return resolve({ ok: false, erro: ENV + '_MM_TOKEN não configurado' });
      const headers = { 'TOKENMM': token, 'Accept': '*/*', 'User-Agent': MOD + '/1.0' };
      let req;
      try {
        req = https.request(fullUrl, { method: 'GET', agent, headers, timeout: 30000 }, (resp) => {
          const chunks = [];
          resp.on('data', c => chunks.push(c));
          resp.on('end', () => {
            const buf = Buffer.concat(chunks);
            const ehPDF = buf.slice(0, 5).toString('latin1') === '%PDF-';
            resolve({ ok: resp.statusCode >= 200 && resp.statusCode < 300 && ehPDF,
              statusCode: resp.statusCode, contentType: resp.headers['content-type'] || null,
              ehPDF, length: buf.length, buf, url: fullUrl });
          });
        });
      } catch (e) { return resolve({ ok: false, erro: 'URL inválida: ' + e.message }); }
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, erro: 'timeout (30s)' }); });
      req.on('error', (e) => resolve({ ok: false, erro: e.message }));
      req.end();
    });
  }

  // Baixa o PDF de um batch, com 1 retentativa.
  async function pdfPorBatch(batch) {
    if (!batch) return null;
    const url = ENVIOS + '/api/v1/lote/' + encodeURIComponent(batch) + '/imprimir-pdf';
    for (let t = 0; t < 2; t++) {
      const r = await baixarPorUrl(url);
      if (r.ok && r.buf) return r.buf;
      await sleep(600);
    }
    return null;
  }

  // ── Download do ZPL térmico (10x15) pelo lote ────────────────────────
  // Endpoint PÚBLICO do Portal MM: sem TOKENMM, sem sessão (confirmado — retorna
  // application/zpl só com o lote_id). Por isso usa um fetch próprio (não o
  // baixarPorUrl, que manda token + exige %PDF). Retorna o ZPL cru:
  // N blocos ^XA...^XZ, 1 por volume, cada um uma imagem ~816x1218 = 10x15.
  function baixarZplPorUrl(fullUrl) {
    return new Promise((resolve) => {
      const headers = { 'Accept': 'application/zpl, text/plain, */*', 'User-Agent': MOD + '/1.0' };
      let req;
      try {
        req = https.request(fullUrl, { method: 'GET', agent, headers, timeout: 30000 }, (resp) => {
          const chunks = [];
          resp.on('data', c => chunks.push(c));
          resp.on('end', () => {
            const txt = Buffer.concat(chunks).toString('utf8');
            const temZpl = require('./etiqueta-valida').zplCompleto(txt).ok;   /* Codex A041: inteiro, não só "tem ^XA e ^XZ" */
            resolve({ ok: resp.statusCode >= 200 && resp.statusCode < 300 && temZpl,
              statusCode: resp.statusCode, contentType: resp.headers['content-type'] || null,
              temZpl, length: txt.length, zpl: txt, url: fullUrl });
          });
        });
      } catch (e) { return resolve({ ok: false, erro: 'URL inválida: ' + e.message }); }
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, erro: 'timeout (30s)' }); });
      req.on('error', (e) => resolve({ ok: false, erro: e.message }));
      req.end();
    });
  }

  // Baixa o ZPL de um lote, com 1 retentativa.
  async function zplPorBatch(batch) {
    if (!batch) return null;
    { const local = zplLocal(batch); if (local) return local; }   /* 07/11: o que a extensão baixou no navegador logado */
    const url = PORTAL + '/painel/v2/api/mm-envios/lotes/imprimir/etiquetas?lote_id=' + encodeURIComponent(batch) + '&format=zpl';
    for (let t = 0; t < 2; t++) {
      const r = await baixarZplPorUrl(url);
      if (r.ok && r.zpl) return r.zpl;
      await sleep(600);
    }
    return null;
  }

  // Acha o registro do lote no mapa por uma chave de busca (order_id MM, ou NF).
  // chave pode ser string/number; testa byOrder direto e por NF.
  function acharLote(chave) {
    if (chave == null) return null;
    const k = String(chave).trim();
    const m = lerMapa();
    if (m.byOrder && m.byOrder[k]) return m.byOrder[k];
    // tenta por NF
    if (m.byOrder) {
      for (const oid of Object.keys(m.byOrder)) {
        const r = m.byOrder[oid];
        if (r && ((r.nf && String(r.nf) === k) || (r.pedido_mm && String(r.pedido_mm) === k))) return r;
      }
    }
    return null;
  }

  /* 16/12/2026 (Codex A037): ÍNDICES SEPARADOS POR TIPO DE IDENTIFICADOR. O acharLote procura o id do pedido ANTES da NF — e o
     checkout passava a NF por ele: a NF 88 achava o pedido "88" (de NF 51) e usava a etiqueta dele. Agora o checkout pergunta
     pelo PEDIDO (id do pedido no Madeira ou pedido_mm) e pela NF (sem os zeros da frente) em separado, e só aceita resposta
     INEQUÍVOCA: mais de um lote pro mesmo identificador = nenhum (null), nunca o primeiro que aparecer. */
  const _semZero = (v) => { const t = String(v == null ? '' : v).trim().replace(/^0+/, ''); return t || null; };
  function _unico(regs) {
    const lotes = new Set(regs.map(r => String(r.batch)));
    return lotes.size === 1 ? regs[0] : null;
  }
  function acharLotePorPedido(pedido) {
    if (pedido == null || String(pedido).trim() === '') return null;
    const k = String(pedido).trim();
    const m = lerMapa(); const by = m.byOrder || {};
    const regs = [];
    if (by[k]) regs.push(by[k]);
    for (const oid of Object.keys(by)) { const r = by[oid]; if (oid !== k && r && r.pedido_mm != null && String(r.pedido_mm) === k) regs.push(r); }
    return regs.length ? _unico(regs) : null;
  }
  function acharLotePorNf(nf) {
    const k = _semZero(nf); if (!k) return null;
    const m = lerMapa(); const by = m.byOrder || {};
    const regs = Object.keys(by).map(o => by[o]).filter(r => r && r.nf != null && _semZero(r.nf) === k);
    return regs.length ? _unico(regs) : null;
  }
  /* 16/12/2026 (Codex A036): quantos pedidos o mapa tem neste lote — o arquivo de etiquetas é do LOTE inteiro */
  function pedidosDoLote(batch) {
    if (batch == null) return [];
    const m = lerMapa(); const by = m.byOrder || {};
    const atuais = Object.keys(by).filter(o => by[o] && String(by[o].batch) === String(batch));
    return Array.from(new Set(((m.byBatch && m.byBatch[String(batch)]) || []).concat(atuais)));   /* Codex #1362: quem JÁ esteve no lote também conta */
  }

  // Função p/ o checkout: dado o pedido (objeto Bling), tenta achar e baixar a etiqueta MM.
  // Procura o batch pelo número do pedido na loja (numeroLoja) e pela NF.
  async function etiquetaMmPdf(pedido) {
    if (!pedido) return null;
    // candidatos de chave que ligam o pedido Bling ao pedido MM
    const candidatos = [];
    for (const campo of ['numeroLoja', 'numeroPedidoLoja', 'numeroPedidoCompra', 'numero']) {
      if (pedido[campo] != null) candidatos.push(String(pedido[campo]));
    }
    if (pedido.loja && pedido.loja.numero != null) candidatos.push(String(pedido.loja.numero));
    // NF (número), se vier no pedido
    if (pedido.nfNumero != null) candidatos.push(String(pedido.nfNumero));
    let reg = null;
    for (const c of candidatos) { if (pedido.nfNumero != null && c === String(pedido.nfNumero)) continue; reg = acharLotePorPedido(c); if (reg) break; }   /* Codex A037: pedido pelo índice de pedido */
    if (!reg && pedido.nfNumero != null) reg = acharLotePorNf(pedido.nfNumero);   /* … e a NF pelo de NF */
    if (!reg || !reg.batch) return null;
    if (pedidosDoLote(reg.batch).length > 1) return null;   /* Codex A036: o PDF é do lote inteiro (outros pedidos juntos) */
    return await pdfPorBatch(reg.batch);
  }

  // ── Auth dos endpoints ───────────────────────────────────────────────
  function chave(req, urlObj) {
    return (req.headers['x-mm-key'] || urlObj.searchParams.get('k') || '').trim();
  }
  function autorizado(req, urlObj, bodyKey) {
    const esperado = process.env[ENV + '_MM_SYNC_KEY'] || '';
    const admin = process.env.ADMIN_KEY || '';   /* 07/11: o dono testou o diagnóstico com a ADMIN_KEY (a chave de admin abre tudo) */
    const dada = chave(req, urlObj) || (bodyKey || '');
    if (!dada) return false;
    return (!!esperado && dada === esperado) || (!!admin && dada === admin);
  }

  function lerBodyJson(req) {
    return new Promise((resolve) => {
      const chunks = [];
      let tam = 0;
      req.on('data', c => { chunks.push(c); tam += c.length; if (tam > 5 * 1024 * 1024) req.destroy(); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { resolve(null); } });
      req.on('error', () => resolve(null));
    });
  }

  // ── Router ───────────────────────────────────────────────────────────
  function routes(/* readBody */) {
    return async function handle(req, res, urlObj) {
      const p = urlObj.pathname;
      if (p !== '/' + MOD && !p.startsWith('/' + MOD + '/')) return false;

      // Preflight CORS (a extensão/bookmarklet pode mandar OPTIONS antes do POST)
      if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders()); res.end(); return true; }

      // Health (não exige chave)
      if (p === '/' + MOD + '/health' && req.method === 'GET') {
        const lido = lerMapaEstado(), m = lido.mapa;
        json(res, 200, { ok: true, modulo: MOD, versao: VERSAO,
          tokenConfigurado: !!process.env[ENV + '_MM_TOKEN'], chaveConfigurada: !!process.env[ENV + '_MM_SYNC_KEY'],
          pedidos_no_mapa: m.total || 0, atualizado_em: m.updatedAt ? new Date(m.updatedAt).toISOString() : null,
          mapa: lido.estado, arquivo: DATA_FILE });
        return true;
      }

      // SYNC — extensão manda os lotes prontos
      if (p === '/' + MOD + '/sync' && req.method === 'POST') {
        const body = await lerBodyJson(req);
        if (!autorizado(req, urlObj, body && body.key)) { res.writeHead(401, corsHeaders()); res.end(JSON.stringify({ erro: 'chave inválida (X-MM-Key / ?k= / body.key)' })); return true; }
        if (!body) { res.writeHead(400, corsHeaders()); res.end(JSON.stringify({ erro: 'JSON inválido' })); return true; }
        const lotes = body.lotes || body.data || (Array.isArray(body) ? body : []);
        const r = await aplicarLotes(lotes);
        if (!r.ok) {   /* A039: nada foi guardado — a extensão mostra o erro e manda tudo de novo na próxima rodada (nem o ZPL é dado por entregue) */
          res.writeHead(503, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, corsHeaders()));
          res.end(JSON.stringify({ ok: false, nao_gravado: true, motivo: r.motivo, recebidos: Array.isArray(lotes) ? lotes.length : 0, erro: r.erro + '. Nenhuma etiqueta desta vez foi guardada; o que já estava no mapa continua. Sincronize de novo em alguns minutos.' }, null, 2));
          return true;
        }
        /* 07/11: o ZPL que a extensão baixou (só de lote PRONTO, status 2) -- a resposta diz quais ficaram guardados, pra
           ela não mandar de novo */
        const zplGuardados = [];
        for (const l of (Array.isArray(lotes) ? lotes : [])) {
          if (!l || l.zpl == null) continue;
          const st = l.status;
          if (st !== undefined && st !== null && Number(st) !== 2) continue;
          const b = l.batch ?? l.lote ?? null;
          if (guardarZpl(b, l.zpl)) zplGuardados.push(String(b));
        }
        res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, corsHeaders()));
        res.end(JSON.stringify({ ok: true, recebidos: Array.isArray(lotes) ? lotes.length : 0, novos: r.novos, atualizados: r.atualizados, enriquecidos: r.enriquecidos, total_no_mapa: r.total, zpl_guardados: zplGuardados }, null, 2));
        return true;
      }

      // Daqui pra baixo exige chave
      if (!autorizado(req, urlObj)) { json(res, 401, { erro: 'chave inválida ou ausente (?k=)' }); return true; }

      /* 19/12 (Toolbox 2.1.33 — o dono: "as outras chaves tb precisam dizer se tão certas … pra cada chave e pra cada loja"):
         A CONFERÊNCIA DA CHAVE. A Central da Toolbox pergunta se a chave do Madeira que ela guarda é aceita aqui — chegou
         nesta linha, é. Não lê nem grava nada. (A Toolbox também entende o servidor de antes: sem esta rota ele respondia
         404 "rota não encontrada" DEPOIS de aceitar a chave.) */
      if (p === '/' + MOD + '/conferir-chave' && req.method === 'GET') { json(res, 200, { ok: true }); return true; }

      // Ver o mapa
      if (p === '/' + MOD + '/mapa' && req.method === 'GET') {
        const m = lerMapa();
        json(res, 200, { versao: VERSAO, total: m.total || 0, atualizado_em: m.updatedAt ? new Date(m.updatedAt).toISOString() : null, byOrder: m.byOrder || {} });
        return true;
      }

      // Teste de download por batch (abre o PDF no navegador)
      if (p === '/' + MOD + '/teste-pdf' && req.method === 'GET') {
        const batch = (urlObj.searchParams.get('batch') || '').trim();
        const order = (urlObj.searchParams.get('order') || '').trim();
        let usarBatch = batch;
        if (!usarBatch && order) { const reg = acharLote(order); usarBatch = reg && reg.batch; }
        if (!usarBatch) { json(res, 400, { erro: 'informe ?batch= ou ?order= (que exista no mapa)' }); return true; }
        const url = ENVIOS + '/api/v1/lote/' + encodeURIComponent(usarBatch) + '/imprimir-pdf';
        const r = await baixarPorUrl(url);
        if (urlObj.searchParams.get('info')) { json(res, 200, { batch: usarBatch, ok: r.ok, statusCode: r.statusCode, contentType: r.contentType, bytes: r.length ?? null, erro: r.erro || null }); return true; }
        if (r.ok && r.buf) { res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="mm-' + usarBatch + '.pdf"' }); res.end(r.buf); return true; }
        json(res, 502, { erro: 'não baixou', batch: usarBatch, statusCode: r.statusCode, detalhe: r.erro || null });
        return true;
      }

      /* 07/11: diagnóstico do ZPL -- se a extensão já mandou este lote, e o que o endereço público do portal responde ao
         SERVIDOR (o 403 que o dono viu da China sem VPN, aqui visto de onde o servidor está) */
      if (p === '/' + MOD + '/teste-zpl' && req.method === 'GET') {
        const batch = (urlObj.searchParams.get('batch') || '').trim();
        const order = (urlObj.searchParams.get('order') || '').trim();
        let usar = batch;
        if (!usar && order) { const reg = acharLote(order); usar = reg && reg.batch; }
        if (!usar) { json(res, 400, { erro: 'informe ?batch= ou ?order= (que exista no mapa)' }); return true; }
        const local = zplLocal(usar);
        const url = PORTAL + '/painel/v2/api/mm-envios/lotes/imprimir/etiquetas?lote_id=' + encodeURIComponent(usar) + '&format=zpl';
        const r = await baixarZplPorUrl(url);
        json(res, 200, { batch: usar, guardado_pela_extensao: !!local, bytes_guardados: local ? local.length : 0,
          publico: { ok: r.ok, statusCode: r.statusCode || null, contentType: r.contentType || null, bytes: r.length ?? null, erro: r.erro || null } });
        return true;
      }

      json(res, 404, { erro: 'rota não encontrada', path: p });
      return true;
    };
  }

  const mod = {
    id: MOD,
    nome: (NOMES[emp] || emp) + ' Madeira Madeira (etiquetas)',
    rotinas: {},
    crons: {},
    routes,
    // exportado p/ o checkout: o ciclo (lib/checkout/etiqueta-madeira), o A4 e a impressão
    pdfPorBatch,
    zplPorBatch,
    acharLote,
    acharLotePorPedido,
    acharLotePorNf,
    pedidosDoLote,
    etiquetaMmPdf,
  };
  _instancias[emp] = mod;
  return mod;
}

module.exports = { criarMmEtiquetas };
