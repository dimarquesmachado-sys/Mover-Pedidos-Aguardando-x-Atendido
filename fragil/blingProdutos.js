'use strict';

const fetch = require('node-fetch');
const { garantirToken, renovarToken } = require('./tokenManager');

const BLING_API = 'https://api.bling.com.br/Api/v3';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Caches ───────────────────────────────────────────────────────────

const cacheDetalhes = new Map();
const indiceSku     = new Map();
const indiceEan     = new Map();
// ⚠️ INDICE EAN PERSISTIDO (ver lib/indice-ean-disco.js): em memoria, cada
// reinicio recomecava as ~9.000 buscas de detalhe (1/s, 2h30 na conta Bling).
const eanDisco = require('../lib/indice-ean-disco');
const INDICE_EAN_FILE = process.env.FRAGIL_INDICE_EAN_FILE || '/data/fragil/indice-ean.json';
const idsVerificados = new Map();   // id -> quando o detalhe foi buscado (com ou sem EAN); vence em 20-40 dias
const produtosEnxutos = new Map();  // id -> enxuto persistido (o buscar() exibe nome/imagem/EAN varrendo o cache)
let listagemCarregada = false;
let eansCarregados    = false;

// ── Helpers ──────────────────────────────────────────────────────────

function normalize(v) { return String(v || '').trim().toLowerCase(); }
function onlyDigits(v) { return String(v || '').replace(/\D/g, ''); }

function getSkus(p) { return [p?.codigo, p?.sku, p?.codigoProduto].filter(Boolean); }
function getEans(p) {
  return [
    p?.gtin, p?.ean, p?.codigoBarras, p?.gtinEan, p?.gtinTributario,
    p?.codigo_barras, p?.codigoDeBarras, p?.codBarras,
    p?.tributavel?.gtin, p?.tributavel?.ean,
    p?.tributacao?.gtin, p?.tributacao?.ean
  ].filter(Boolean);
}

function extractImage(produto) {
  const vistos = new Set();
  function proc(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') {
      const v = obj.trim();
      if (/^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(v)) return v;
      if (/^https?:\/\/lh3\.googleusercontent\.com\//i.test(v)) return v;
      return '';
    }
    if (typeof obj !== 'object' || vistos.has(obj)) return '';
    vistos.add(obj);
    if (Array.isArray(obj)) {
      for (const i of obj) { const a = proc(i); if (a) return a; }
      return '';
    }
    for (const k of Object.keys(obj)) { const a = proc(obj[k]); if (a) return a; }
    return '';
  }
  return proc(produto) || '';
}

function formatarProduto(p) {
  return {
    id: p.id,
    nome: p.nome || '',
    codigo: p.codigo || p.sku || '',
    imagem: extractImage(p),
    ean: getEans(p).find(Boolean) || ''
  };
}

// ── Fetch Bling com retry e renovação automática ─────────────────────

async function blingFetch(url, options = {}) {
  let token = await garantirToken();
  async function doFetch(t) {
    const r = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${t}`, Accept: 'application/json', ...(options.headers || {}) }
    });
    let d = {};
    try { d = await r.json(); } catch { d = {}; }
    return { response: r, data: d };
  }
  let result = await doFetch(token);
  if (result.response.status === 401 || /invalid_token/i.test(JSON.stringify(result.data || {}))) {
    token = await renovarToken();
    result = await doFetch(token);
  }
  return result;
}

async function blingFetchComRetry(url, options = {}) {
  for (let i = 0; i < 4; i++) {
    const result = await blingFetch(url, options);
    if (result.response.status === 429) { await sleep(1500 * (i + 1)); continue; }
    return result;
  }
  return await blingFetch(url, options);
}

// ── Buscar detalhe de produto ────────────────────────────────────────

// Codex #559: o status HTTP volta JUNTO com o produto (nada de variavel global — duas buscas
// concorrentes sobrescreviam o status uma da outra e um 404 de B apagava o EAN de A).
// 404 = apagado; o resto e falha passageira.
async function buscarDetalhe(id, forcar = false) {
  return (await buscarDetalheStatus(id, forcar)).produto;
}

async function buscarDetalheStatus(id, forcar = false) {
  const cached = cacheDetalhes.get(String(id));
  if (!forcar && cached) return { produto: cached, status: 200 };
  const { response, data } = await blingFetchComRetry(`${BLING_API}/produtos/${id}`);
  if (!response.ok || !data?.data) return { produto: null, status: response.status };
  const p = data.data;
  cacheDetalhes.set(String(p.id), p);
  // reconferencia: o EAN antigo deste id pode ter sido trocado — solta so DEPOIS de o Bling responder
  if (forcar) for (const [e, idE] of indiceEan) if (idE === String(p.id)) indiceEan.delete(e);
  getEans(p).forEach(e => {
    const d = onlyDigits(e);
    if (d && d.length >= 8) indiceEan.set(d, String(p.id));
  });
  getSkus(p).forEach(s => { if (s) indiceSku.set(normalize(s), String(p.id)); });
  idsVerificados.set(String(p.id), Date.now());   // persistido: nao busca de novo ate vencer (20-40 dias)
  produtosEnxutos.set(String(p.id), eanDisco.enxugar(p, extractImage(p), getEans(p).find(Boolean) || ''));
  return { produto: p, status: response.status };
}

// Codex #559: o indice persistido nao tem identidade de conta. Quando /auth/bling autoriza OUTRA
// conta Bling, o arquivo (verificados, EANs, enxutos) e da conta antiga: apaga o disco e zera a
// memoria ANTES de recarregar. Reautorizar a mesma conta paga a carga completa uma vez (raro).
let geracao = 0;
function invalidarIndice() {
  geracao++;
  indiceEan.clear(); indiceSku.clear(); idsVerificados.clear(); cacheDetalhes.clear();
  produtosEnxutos.clear();
  listagemCarregada = false; eansCarregados = false;
  for (const f of [INDICE_EAN_FILE, INDICE_EAN_FILE + '.tmp']) { try { require('fs').unlinkSync(f); } catch (_) { /* sem arquivo */ } }
  console.log('[fragil/produtos] conta Bling reautorizada — indice EAN do disco e da memoria descartados');
}

// ── Carregar EANs em background ──────────────────────────────────────

async function carregarEansBackground(idsListados) {
  // 1) o que ja esta no disco entra ANTES de qualquer chamada ao Bling
  const disco = eanDisco.carregar(INDICE_EAN_FILE);
  for (const [e, id] of disco.eans) if (!indiceEan.has(e)) indiceEan.set(e, id);
  for (const [id, ts] of disco.verificados) idsVerificados.set(id, ts);
  // Codex #559: repovoa o cache de detalhes com os enxutos — o buscar() exibe
  // nome/imagem/EAN varrendo esse cache; sem isto ficava vazio apos o reinicio
  for (const [id, pe] of disco.produtos) { produtosEnxutos.set(id, pe); if (!cacheDetalhes.has(id)) cacheDetalhes.set(id, pe); }
  // pendente = nunca verificado OU verificacao vencida (20-40 dias, espalhado) — produto
  // renomeado / EAN trocado / apagado e revisto com o tempo (Codex #559)
  // listagem COMPLETA: o que o disco tem e o Bling nao lista mais (apagado) sai do indice
  const podados = eanDisco.podar(idsListados, indiceEan, idsVerificados, produtosEnxutos);
  for (const [id] of [...cacheDetalhes]) if (idsListados && idsListados.size && !idsListados.has(String(id))) cacheDetalhes.delete(id);
  if (podados) console.log(`[fragil/produtos] ${podados} produto(s) apagado(s) no Bling podado(s) do indice`);
  // novos entram sempre; revisoes de vencidos tem teto por boot (as mais antigas primeiro)
  const sel = eanDisco.selecionar([...new Set([...indiceSku.values()])], idsVerificados);
  const pendentes = [...sel.novos, ...sel.revisoes];
  console.log(`[fragil/produtos] Carregando EANs em background... ${disco.eans.size} EANs e ${disco.verificados.size} ids vindos do disco`
    + (disco.salvo_em ? ` (salvo ${disco.salvo_em})` : '') + (disco.erro ? ` [disco: ${disco.erro}]` : '')
    + ` — ${pendentes.length} produto(s) a buscar no Bling`
    + (sel.adiadas ? ` (${sel.adiadas} revisao(oes) vencida(s) adiada(s) pro proximo boot — teto ${eanDisco.MAX_REVISOES_POR_BOOT})` : ''));
  let total = 0, desdeOUltimoSalvo = 0;
  const ger = geracao;
  for (const id of pendentes) {
    // revisao = vencido: o enxuto restaurado do disco JA esta no cache, entao so a busca
    // forcada atualiza (sem isto a verificacao vencida nunca era refeita no fragil)
    const revisao = idsVerificados.has(String(id));
    if (!revisao && cacheDetalhes.has(id)) { total++; continue; }
    try {
      await sleep(1000);
      const { produto: pDet, status } = await buscarDetalheStatus(id, revisao);
      if (ger !== geracao) return;   // a conta Bling mudou no meio: este loop e da conta antiga
      // so 404 prova que foi apagado; 429/5xx/rede mantem o registro (e tenta no proximo boot)
      if (!pDet && revisao && status === 404) {
        for (const [e, idE] of indiceEan) if (idE === String(id)) indiceEan.delete(e);
        idsVerificados.delete(String(id));
        produtosEnxutos.delete(String(id)); cacheDetalhes.delete(String(id));   // o enxuto nao volta pro cache
      }
      total++;
      if (++desdeOUltimoSalvo >= 200) { eanDisco.salvar(INDICE_EAN_FILE, indiceEan, idsVerificados, produtosEnxutos); desdeOUltimoSalvo = 0; }
      if (total % 50 === 0) console.log(`[fragil/produtos] ${total}/${pendentes.length} EANs carregados...`);
    } catch (_) { /* ignora */ }
  }
  eansCarregados = true;
  {
    const r = eanDisco.salvar(INDICE_EAN_FILE, indiceEan, idsVerificados, produtosEnxutos);
    console.log(`[fragil/produtos] indice EAN ${r.ok ? 'salvo em ' + INDICE_EAN_FILE : 'NAO salvo: ' + r.erro} (${r.eans} EANs, ${r.verificados} ids)`);
  }
  console.log(`[fragil/produtos] ✅ EANs completos: ${indiceEan.size}`);
}

// ── Carregar índice de listagem ──────────────────────────────────────

async function carregarIndiceListagem() {
  const { lerTokens } = require('./tokenManager');
  const { access_token, refresh_token } = lerTokens();
  if (!access_token && !refresh_token) {
    console.warn('[fragil/produtos] Sem tokens Bling — pulando carregamento.');
    return;
  }
  console.log('[fragil/produtos] Carregando produtos do Bling...');
  let pagina = 1;
  let total = 0;
  const idsListados = new Set();   // todo id listado (inclusive sem codigo) — base da poda
  let listagemCompleta = false;     // so true se a ultima pagina veio normalmente
  while (true) {
    try {
      const { response, data } = await blingFetchComRetry(`${BLING_API}/produtos?pagina=${pagina}&limite=100`);
      if (!response.ok) { console.warn(`[fragil/produtos] página ${pagina}:`, response.status); break; }
      const lista = data?.data || [];
      if (!lista.length) { listagemCompleta = true; break; }
      for (const item of lista) {
        if (item?.id) idsListados.add(String(item.id));
        if (!item?.id || !item?.codigo) continue;
        const id = String(item.id);
        indiceSku.set(normalize(item.codigo), id);
        if (item.sku) indiceSku.set(normalize(item.sku), id);
        total++;
      }
      if (lista.length < 100) { listagemCompleta = true; break; }
      pagina++;
      await sleep(300);
    } catch (e) { console.error('[fragil/produtos] erro:', e.message); break; }
  }
  listagemCarregada = true;
  console.log(`[fragil/produtos] ✅ ${total} produtos indexados.`);
  carregarEansBackground(listagemCompleta ? idsListados : null);

  // Sync a cada 5 min — pega produtos novos
  setInterval(async () => {
    try {
      const { response, data } = await blingFetchComRetry(`${BLING_API}/produtos?pagina=1&limite=100`);
      if (!response.ok) return;
      const lista = data?.data || [];
      let novos = 0;
      for (const item of lista) {
        if (!item?.id || !item?.codigo) continue;
        const id = String(item.id);
        if (!indiceSku.has(normalize(item.codigo))) novos++;
        indiceSku.set(normalize(item.codigo), id);
        if (item.sku) indiceSku.set(normalize(item.sku), id);
      }
      if (novos > 0) console.log(`[fragil/produtos] Sync: ${novos} novos.`);
    } catch (_) { /* ignora */ }
  }, 5 * 60 * 1000);
}

// ── Buscar com filtro (autocomplete) ─────────────────────────────────

function buscar(termo, limite = 50) {
  const limiteResp = Math.min(parseInt(limite, 10) || 50, 200);
  const cacheStatus = {
    listagemCarregada, eansCarregados,
    skusIndexados: indiceSku.size,
    detalhesEmCache: cacheDetalhes.size
  };
  if (!termo) return { total: 0, resultados: [], cacheStatus };

  const termoNorm = normalize(termo);
  const termoDigits = onlyDigits(termo);
  const idsVistos = new Set();
  const resultados = [];

  function adicionar(item) {
    const id = String(item.id);
    if (idsVistos.has(id)) return;
    idsVistos.add(id);
    resultados.push(item);
  }

  for (const [skuNorm, id] of indiceSku) {
    if (resultados.length >= limiteResp) break;
    if (skuNorm.includes(termoNorm)) {
      const p = cacheDetalhes.get(String(id));
      if (p) adicionar(formatarProduto(p));
      else adicionar({ id, codigo: skuNorm.toUpperCase(), nome: '(carregando...)', imagem: '', ean: '' });
    }
  }
  if (termoDigits.length >= 8 && resultados.length < limiteResp) {
    for (const [ean, id] of indiceEan) {
      if (resultados.length >= limiteResp) break;
      if (ean.includes(termoDigits)) {
        const p = cacheDetalhes.get(String(id));
        if (p) adicionar(formatarProduto(p));
      }
    }
  }
  if (resultados.length < limiteResp) {
    for (const [, p] of cacheDetalhes) {
      if (resultados.length >= limiteResp) break;
      if (normalize(p.nome).includes(termoNorm)) adicionar(formatarProduto(p));
    }
  }
  resultados.sort((a, b) => {
    const aExact = normalize(a.codigo) === termoNorm ? 0 : 1;
    const bExact = normalize(b.codigo) === termoNorm ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return (a.codigo || '').localeCompare(b.codigo || '', 'pt-BR', { numeric: true });
  });
  return { total: resultados.length, resultados, cacheStatus };
}

function getCacheStatus() {
  return {
    listagemCarregada, eansCarregados,
    skusIndexados: indiceSku.size,
    eansIndexados: indiceEan.size,
    detalhesEmCache: cacheDetalhes.size
  };
}

module.exports = {
  carregarIndiceListagem,
  invalidarIndice,
  buscar,
  getCacheStatus
};

/* ── 29/08: busca POR EMPRESA (autocomplete) ──────────────────────────
   O índice acima vive de UMA conta Bling (a que autorizou /fragil/auth/bling), então o
   autocomplete sugeria só o catálogo dela — o dono cadastrava SKU da Girassol vendo
   produtos da GOOD. Cada empresa já tem tokenManager próprio (girassol/, good/,
   ambtotal/), usados pelos checkouts: reaproveitamos ESSES tokens em vez de criar mais
   um OAuth por empresa (mais token = mais coisa pra expirar sem ninguém ver).
   Aqui a busca é DIRETA na API, sem índice: autocomplete não precisa de cache, precisa
   de resposta certa da conta certa. */
const TM_POR_EMPRESA = {
  girassol: '../girassol/tokenManager',
  good:     '../good/tokenManager',
  ambtotal: '../ambtotal/tokenManager',
};

/* 25/12/2026 (Codex A322): a empresa nova não tem pasta — o gerenciador de token dela é o que a fábrica fiscal montou neste
   processo (a MESMA instância: outra renovaria o token por fora). Sem o fiscal montado, não há com que consultar. */
function tokensDaEmpresa(empresa) {
  const id = String(empresa || '').toLowerCase();
  if (Object.hasOwn(TM_POR_EMPRESA, id)) return require(TM_POR_EMPRESA[id]);
  if (!require('./data').EMPRESAS.includes(id)) throw new Error('empresa inválida: ' + empresa);
  const pecas = require('../lib/fiscal/montar-empresa').pecasDaEmpresa(id);
  if (!pecas || !pecas.tokenManager) throw new Error('o Bling de ' + id + ' ainda não está ligado neste serviço');
  return pecas.tokenManager;
}

async function buscarNaEmpresa(empresa, termo, limite = 20) {
  const tokens = tokensDaEmpresa(empresa);
  if (!termo || !String(termo).trim()) return { total: 0, resultados: [], empresa };
  const { garantirToken } = tokens;
  const lim = Math.min(parseInt(limite, 10) || 20, 100);
  /* Codex #271 r3: o prazo começa ANTES de pegar o token — garantirToken pode renovar no
     Bling e travar lá, e o autocomplete ficaria pendurado antes mesmo da busca sair. */
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), 8000);
  let token;
  try {
    token = await Promise.race([
      garantirToken(),
      new Promise((_, rej) => ctrl.signal.addEventListener('abort', () => rej(new Error('Bling não respondeu em 8s (token)')))),
    ]);
  } catch (e) { clearTimeout(prazo); throw e; }
  /* Codex #271 r3: criterio=2 é 'contém no nome/código' e NÃO encontra por EAN — o dono
     cadastra SKU frágil bipando o código de barras. Termo só de dígitos e comprido tenta
     primeiro o GTIN, e cai na busca por texto se não achar. */
  const termoLimpo = String(termo).trim();
  const soDigitos = /^\d{8,14}$/.test(termoLimpo.replace(/\s/g, ''));
  /* 29/08 — O FILTRO ESTAVA SENDO IGNORADO: buscar "PM1" devolvia 100 produtos sem relação
     nenhuma (os primeiros da conta). Ou seja, o par criterio=2 + pesquisa= não filtra nesta
     API — provavelmente 'criterio' é situação, não texto. Duas defesas agora:
     1) filtros que a v3 aceita de fato (codigo e nome), em chamadas separadas;
     2) FILTRO LOCAL sobre o que voltar — assim, mesmo que o Bling ignore o parâmetro de
        novo, o operador nunca mais vê uma lista aleatória: ou vem o que casa, ou vem vazio. */
  const urls = soDigitos
    ? ['https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&gtin=' + encodeURIComponent(termoLimpo.replace(/\s/g, ''))]
    : ['https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&codigo=' + encodeURIComponent(termoLimpo),
       'https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&nome=' + encodeURIComponent(termoLimpo)];
  const url = urls[0];
  let r, d = {};
  try {
    r = await fetch(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
    /* acerto #271 r3: o 401 precisa PASSAR daqui pro retry com renovação logo abaixo —
       com o throw antes, o retry que escrevi seria código morto. */
    if (!r.ok && r.status !== 401) throw new Error('Bling respondeu ' + r.status + ' na busca de produtos');
    /* Codex #271 r2: o catch interno engolia o AbortError do CORPO e devolvia lista vazia —
       o timeout que acabei de pôr não chegava ao fallback. Abort sobe; JSON inválido, não. */
    if (r.ok) { try { d = await r.json(); } catch (e) { if (e && e.name === 'AbortError') throw e; d = {}; } }
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s');
    throw e;
  } finally {
    clearTimeout(prazo);
  }
  /* acerto #271 r3: 401 no meio da busca não tentava renovar — o dono via 'tente de novo'
     e a segunda tentativa é que funcionava. Renova uma vez e refaz, dentro do mesmo prazo. */
  if (r.status === 401) {
    try {
      const { renovarToken } = tokens;
      if (typeof renovarToken === 'function') {
        const novo = await renovarToken();
        const r401 = await fetch(url, { headers: { Authorization: 'Bearer ' + novo, Accept: 'application/json' }, signal: ctrl.signal });
        if (r401.ok) { try { d = await r401.json(); } catch (e) { d = {}; } }
      }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  if (r.status === 401 && !d.data) throw new Error('Bling recusou o token da loja ' + empresa + ' (401) mesmo após renovar — reautorize o módulo dela');
  let lista = Array.isArray(d.data) ? d.data : [];
  /* nada por código: tenta por nome, no mesmo prazo */
  if (!lista.length && urls[1]) {
    try {
      const rN = await fetch(urls[1], { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
      if (rN.ok) { const dN = await rN.json(); lista = Array.isArray(dN.data) ? dN.data : []; }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  if (!lista.length && soDigitos) {
    /* EAN não achou: o número pode ser o próprio SKU. Tenta por texto no MESMO prazo. */
    try {
      const url2 = 'https://api.bling.com.br/Api/v3/produtos?pagina=1&limite=' + lim + '&criterio=2&pesquisa=' + encodeURIComponent(termoLimpo);
      const r2 = await fetch(url2, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: ctrl.signal });
      if (r2.ok) { const d2 = await r2.json(); lista = Array.isArray(d2.data) ? d2.data : []; }
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('Bling não respondeu em 8s'); }
  }
  const resultados = lista.map(p => ({
    id: String(p.id || ''),
    codigo: p.codigo || '',
    nome: p.nome || '',
    imagem: (p.imagemURL || (p.midia && p.midia.imagens && p.midia.imagens[0] && p.midia.imagens[0].link) || ''),
    ean: p.gtin || '',
  })).filter(p => p.codigo);   /* Codex #271 r2: a lista é de SKUs — produto sem codigo entraria e seria salvo com SKU vazio */
  /* Filtro local: a rede de segurança contra parâmetro ignorado pela API. Busca por número
     (EAN) não filtra, porque o casamento ali é do gtin, não do texto. */
  if (!soDigitos) {
    const alvo = termoLimpo.toLowerCase();
    const casam = resultados.filter(p => (p.codigo || '').toLowerCase().includes(alvo) || (p.nome || '').toLowerCase().includes(alvo));
    return { total: casam.length, resultados: casam, empresa, filtradoLocal: casam.length !== resultados.length };
  }
  return { total: resultados.length, resultados, empresa };
}

module.exports.buscarNaEmpresa = buscarNaEmpresa;
