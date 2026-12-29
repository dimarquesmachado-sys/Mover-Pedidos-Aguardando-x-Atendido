'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O ÍNDICE DE PRODUTOS DE UMA CONTA DO BLING (28/12/2026, auditoria do Codex A191 a A194) — peça única do Estoque, do Estoque Girassol e do Frágil

   Era o mesmo arquivo copiado três vezes (`<pasta>/blingProdutos.js`), com os mesmos defeitos:
     A191 · a busca por código de barras ignorava o "forçar" e, mesmo depois de um 404, devolvia o produto vencido do cache como se fosse o de agora;
     A192 · cada recarga (subida, cada login de novo) criava mais uma consulta de 5 em 5 minutos ao Bling, e nenhuma parava;
     A193 · a resposta que chegava depois de trocar a conta escrevia no índice da conta nova;
     A194 · uma página com resposta ilegível contava como "fim da lista", e a poda apagava do índice os produtos das páginas seguintes.

   Como é agora:
     · tudo o que é da conta mora em `mem`. Trocou a conta, nasce outra memória: quem ainda espera resposta da antiga escreve na antiga, que ninguém mais lê;
     · uma carga por vez, e um relógio só no processo (lib/agendas-do-processo: para no deploy);
     · página vale quando veio a lista. A que falha é pedida 3 vezes; persistindo, nada é podado, o status diz onde parou, e o relógio continua dali;
     · o detalhe só vale pela validade dele. 404 tira o produto do índice; o Bling que não respondeu é "não sei" (`indisponivel`), nunca "não existe" nem o velho.

   criar({ nome, tokens, arquivo, validadeMs, resumo }) → { carregarIndiceListagem, invalidarIndice, resolverProduto, atualizarLocalizacao, buscar, formatarProduto,
                                                           getCacheStatus, traduzirErroBling }
     nome       = a pasta e o prefixo das rotas ('estoque-girassol') · tokens = () => o tokenManager dela · arquivo = o índice no disco (lib/indice-ean-disco)
     validadeMs = quanto o detalhe vale (estoque e localização mudam); null = não vence (o Frágil só mostra nome, foto e EAN)
     resumo     = true guarda no disco o produto enxuto que o autocomplete do Frágil mostra
   ───────────────────────────────────────────────────────────────────────────── */
const eanDisco = require('./indice-ean-disco');
const BLING_API = 'https://api.bling.com.br/Api/v3';
const POR_PAGINA = 100, RELER_MS = 5 * 60 * 1000, TENTATIVAS = 3;

const normalize = (v) => String(v || '').trim().toLowerCase();
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
const isExactCI = (a, b) => normalize(a) === normalize(b);
const isExactDigits = (a, b) => { const aa = onlyDigits(a), bb = onlyDigits(b); return !!aa && !!bb && aa === bb; };
const getSkus = (p) => [p?.codigo, p?.sku, p?.codigoProduto].filter(Boolean);
const getEans = (p) => [p?.gtin, p?.ean, p?.codigoBarras, p?.gtinEan, p?.gtinTributario, p?.codigo_barras, p?.codigoDeBarras, p?.codBarras,
  p?.tributavel?.gtin, p?.tributavel?.ean, p?.tributacao?.gtin, p?.tributacao?.ean].filter(Boolean);

function extractImage(produto) {
  const vistos = new Set();
  const proc = (obj) => {
    if (!obj) return '';
    if (typeof obj === 'string') { const v = obj.trim(); return /^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(v) || /^https?:\/\/lh3\.googleusercontent\.com\//i.test(v) ? v : ''; }
    if (typeof obj !== 'object' || vistos.has(obj)) return '';
    vistos.add(obj);
    for (const x of Array.isArray(obj) ? obj : Object.keys(obj).map((k) => obj[k])) { const a = proc(x); if (a) return a; }
    return '';
  };
  return proc(produto) || '';
}
const extractLocalizacao = (p) => p?.estoque?.localizacao || p?.localizacao || p?.depositos?.[0]?.localizacao || '';
const extractEstoque = (p) => p?.estoque?.saldoVirtualTotal ?? p?.estoque?.saldoVirtual ?? p?.saldoVirtualTotal ?? 0;

function criar(o) {
  for (const n of ['nome', 'tokens', 'arquivo']) if (!o || !o[n]) throw new Error('lib/indice-produtos-bling: falta ' + n);
  const { nome, arquivo } = o, validade = o.validadeMs == null ? null : o.validadeMs, TAG = '[' + nome + '/produtos]';
  const agora = o.agora || Date.now, dormir = o.dormir || ((ms) => new Promise((r) => setTimeout(r, ms))), agendas = o.agendas || require('./agendas-do-processo');
  const fundo = require('./checkout/contexto-fundo');

  const nova = () => ({ detalhes: new Map() /* id → { produto, expira } */, sku: new Map(), ean: new Map(), verificados: new Map() /* id → quando o detalhe foi lido; vence em 20 a 40 dias */,
    enxutos: new Map(), listagem: false, eans: false, parcial: null, volta: null });
  let mem = nova(), carga = null, relogio = null;

  function formatarProduto(p) {
    const base = { id: p.id, nome: p.nome || '', codigo: p.codigo || p.sku || '' }, fim = { imagem: extractImage(p), ean: getEans(p).find(Boolean) || '' };
    return o.resumo ? Object.assign(base, fim) : Object.assign(base, { estoque: extractEstoque(p), localizacao: extractLocalizacao(p) }, fim);
  }
  function traduzirErroBling(msg) {
    const texto = String(msg || '').toLowerCase().trim();
    if (texto.includes('invalid refresh token')) return 'Token inválido. Reautorize em /' + nome + '/auth/bling.';
    if (texto.includes('invalid_token')) return 'Token expirado.';
    return 'Erro de comunicação com o Bling.';
  }

  /* ── o Bling: { response, data, lido } — `lido` = o corpo era JSON ── */
  async function blingFetch(url, options = {}) {
    const doFetch = async (t) => {
      const r = await require('node-fetch')(url, { ...options, headers: { Authorization: `Bearer ${t}`, Accept: 'application/json', ...(options.headers || {}) } });
      let d = {}, lido = true;
      try { d = await r.json(); } catch { d = {}; lido = false; }
      return { response: r, data: d, lido };
    };
    let result = await doFetch(await o.tokens().garantirToken());
    if (result.response.status === 401 || /invalid_token/i.test(JSON.stringify(result.data || {}))) result = await doFetch(await o.tokens().renovarToken());
    return result;
  }
  async function blingFetchComRetry(url, options = {}) {
    for (let i = 0; i < 4; i++) {
      const result = await blingFetch(url, options);
      if (result.response.status === 429) { await dormir(1500 * (i + 1)); continue; }
      return result;
    }
    return await blingFetch(url, options);
  }
  /* a resposta que não diz nada sobre o produto: limite, login, servidor fora, ou 200 sem o que se pediu. 400 e 404 dizem ("não tem") */
  const naoDisse = (st) => st === 0 || st === 401 || st === 403 || st === 429 || st >= 500;

  /* ── o detalhe de um produto → { produto, status }: 404 = apagado; 0 = respondeu 200 sem o produto ── */
  function guardar(m, p) {
    const id = String(p.id);
    m.detalhes.set(id, { produto: p, expira: validade == null ? Infinity : agora() + validade });
    /* o que se sabia dele antes (EAN trocado, SKU renomeado) sai só agora, com o Bling tendo respondido */
    if (m.verificados.has(id)) for (const mapa of [m.ean, m.sku]) for (const [k, dono] of mapa) if (dono === id) mapa.delete(k);
    for (const e of getEans(p)) { const d = onlyDigits(e); if (d.length >= 8) m.ean.set(d, id); }
    for (const s of getSkus(p)) m.sku.set(normalize(s), id);
    m.verificados.set(id, agora());
    if (o.resumo) m.enxutos.set(id, eanDisco.enxugar(p, extractImage(p), getEans(p).find(Boolean) || ''));
  }
  function esquecer(m, id) {
    for (const mapa of [m.ean, m.sku]) for (const [k, dono] of mapa) if (dono === String(id)) mapa.delete(k);
    for (const mapa of [m.detalhes, m.verificados, m.enxutos]) mapa.delete(String(id));
  }
  async function detalhe(m, id, forcar) {
    const c = m.detalhes.get(String(id));
    if (!forcar && c && c.expira > agora()) return { produto: c.produto, status: 200 };
    const { response, data } = await blingFetchComRetry(`${BLING_API}/produtos/${id}`), p = data && data.data;
    if (!response.ok) return { produto: null, status: response.status };
    if (!p || String(p.id) !== String(id)) return { produto: null, status: 0 };
    guardar(m, p);
    return { produto: p, status: response.status };
  }

  /* outra conta foi autorizada: o que se sabia (memória e disco) é da antiga. A carga e as respostas em trânsito dela ficam com a memória antiga */
  function invalidarIndice() {
    mem = nova(); carga = null;
    for (const f of [arquivo, arquivo + '.tmp']) { try { require('fs').unlinkSync(f); } catch (_) { /* sem arquivo */ } }
    console.log(TAG + ' conta Bling reautorizada — indice EAN do disco e da memoria descartados');
  }

  /* ── a lista de produtos ── */
  /* uma página → { lista } | { falha }: só vale com a lista dentro. Tenta de novo; o 429 já esperou em blingFetchComRetry */
  async function lerPagina(pagina, tentativas = TENTATIVAS) {
    let falha = '';
    for (let i = 1; i <= tentativas; i++) {
      try {
        const { response, data, lido } = await blingFetchComRetry(`${BLING_API}/produtos?pagina=${pagina}&limite=${POR_PAGINA}`);
        if (response.ok && Array.isArray(data && data.data)) return { lista: data.data };
        falha = !response.ok ? 'HTTP ' + response.status : lido ? 'resposta sem a lista' : 'resposta ilegível';
      } catch (e) { falha = String((e && e.message) || e).slice(0, 120); }
      if (i < tentativas) await dormir(1500 * i);
    }
    return { falha };
  }
  function indexar(m, lista) {
    let novos = 0;
    for (const item of lista) {
      if (!item?.id || !item?.codigo) continue;
      const id = String(item.id);
      if (!m.sku.has(normalize(item.codigo))) novos++;
      m.sku.set(normalize(item.codigo), id);
      if (item.sku) m.sku.set(normalize(item.sku), id);
    }
    return novos;
  }
  /* uma carga por conta: quem pede no meio recebe a que está rodando */
  function carregarIndiceListagem() {
    if (carga) return carga;
    const p = listar(mem).finally(() => { if (carga === p) carga = null; });
    carga = p;
    return p;
  }
  async function listar(m) {
    const { access_token, refresh_token } = o.tokens().lerTokens() || {};
    if (!access_token && !refresh_token) { console.warn(TAG + ' Sem tokens Bling — pulando carregamento.'); return; }
    const deOnde = m.parcial; let pagina = deOnde ? deOnde.pagina : 1, total = 0, falha = null;
    console.log(TAG + ' Carregando produtos do Bling...' + (deOnde ? ' (continua da página ' + pagina + ')' : ''));
    const idsListados = new Set();   // todo id listado (inclusive sem codigo) — base da poda
    for (;;) {
      const r = await lerPagina(pagina);
      if (m !== mem) return;   /* a conta mudou: esta carga é da antiga */
      if (r.falha) { falha = r.falha; break; }
      for (const item of r.lista) if (item?.id) idsListados.add(String(item.id));
      indexar(m, r.lista); total += r.lista.length;
      if (r.lista.length < POR_PAGINA) break;
      pagina++;
      await dormir(300);
    }
    m.parcial = falha ? { pagina, motivo: falha, em: new Date(agora()).toISOString() } : null;
    m.listagem = true;
    if (falha) console.warn(`${TAG} ⚠️ a lista parou na página ${pagina} (${falha}): nada é apagado do índice, e eu continuo dali em 5 minutos`);
    console.log(`${TAG} ✅ ${total} produtos indexados.`);
    ligarRelogio();
    /* só a lista inteira, lida de uma vez, prova que um produto foi apagado */
    carregarEans(m, falha || (deOnde && deOnde.pagina > 1) ? null : idsListados).catch((e) => console.error(TAG + ' erro:', (e && e.message) || e));
  }
  /* de 5 em 5 minutos, UM relógio no processo: continua a lista que parou no meio, ou pega os produtos novos da 1ª página */
  function ligarRelogio() { if (!relogio) relogio = agendas.aCada(nome + '.produtos-novos', RELER_MS, reler); }
  async function reler() {
    const m = mem;
    if (carga || !m.listagem) return;
    if (m.parcial) return carregarIndiceListagem();
    const r = await lerPagina(1, 1);
    if (!r.lista) return;
    const novos = indexar(m, r.lista);
    if (novos > 0 && m === mem) console.log(`${TAG} Sync: ${novos} novos.`);
  }

  /* ── os EANs em segundo plano: um detalhe por segundo, só dos novos e dos vencidos ── */
  async function carregarEans(m, idsListados) {
    const volta = m.volta = {}, segue = () => m === mem && m.volta === volta, salvar = () => eanDisco.salvar(arquivo, m.ean, m.verificados, o.resumo ? m.enxutos : undefined);
    // 1) o que ja esta no disco entra ANTES de qualquer chamada ao Bling
    const disco = eanDisco.carregar(arquivo);
    for (const [e, id] of disco.eans) if (!m.ean.has(e)) m.ean.set(e, id);
    for (const [id, ts] of disco.verificados) if (!m.verificados.has(id)) m.verificados.set(id, ts);
    if (o.resumo) for (const [id, pe] of disco.produtos) { if (!m.enxutos.has(id)) m.enxutos.set(id, pe); if (!m.detalhes.has(id)) m.detalhes.set(id, { produto: pe, expira: Infinity }); }
    // 2) lista INTEIRA: o que o disco tem e o Bling nao lista mais (apagado) sai do indice
    const podados = eanDisco.podar(idsListados, m.ean, m.verificados, m.enxutos);
    if (idsListados && idsListados.size) for (const id of [...m.detalhes.keys()]) if (!idsListados.has(id)) m.detalhes.delete(id);
    if (podados) console.log(`${TAG} ${podados} produto(s) apagado(s) no Bling podado(s) do indice`);
    // 3) novos entram sempre; revisoes de vencidos (20-40 dias) tem teto por carga, as mais antigas primeiro
    const sel = eanDisco.selecionar([...new Set([...m.sku.values()])], m.verificados), pendentes = [...sel.novos, ...sel.revisoes];
    console.log(`${TAG} Carregando EANs em background... ${disco.eans.size} EANs e ${disco.verificados.size} ids vindos do disco`
      + (disco.salvo_em ? ` (salvo ${disco.salvo_em})` : '') + (disco.erro ? ` [disco: ${disco.erro}]` : '') + ` — ${pendentes.length} produto(s) a buscar no Bling`
      + (sel.adiadas ? ` (${sel.adiadas} revisao(oes) vencida(s) adiada(s) pro proximo boot — teto ${eanDisco.MAX_REVISOES_POR_BOOT})` : ''));
    let total = 0, desdeOSalvo = 0;
    for (const id of pendentes) {
      const revisao = m.verificados.has(id);   // vencido: rebusca forcada (o cache nao pode mascarar)
      if (!revisao && m.detalhes.has(id)) { total++; continue; }
      try {
        await dormir(1000);
        if (!segue()) return;
        if (fundo.encerrando()) { salvar(); return; }   /* o serviço está saindo: guarda o que já leu e continua quando subir */
        const { produto, status } = await detalhe(m, id, revisao);
        if (!segue()) return;
        // so 404 prova que foi apagado; 429/5xx/rede mantem o registro (e tenta na proxima carga)
        if (!produto && status === 404) esquecer(m, id);
        total++;
        if (++desdeOSalvo >= 200) { salvar(); desdeOSalvo = 0; }
        if (total % 50 === 0) console.log(`${TAG} ${total}/${pendentes.length} EANs carregados...`);
      } catch (_) { /* este fica pra proxima carga */ }
    }
    m.eans = true;
    const r = salvar();
    console.log(`${TAG} indice EAN ${r.ok ? 'salvo em ' + arquivo : 'NAO salvo: ' + r.erro} (${r.eans} EANs, ${r.verificados} ids)`);
    console.log(`${TAG} ✅ EANs completos: ${m.ean.size}`);
  }

  /* ── achar o produto por SKU ou EAN → { ok, produto } | { ok: false, erro, indisponivel? } ── */
  async function resolverProduto(tipo, valor, forcar = false) {
    const valorOriginal = String(valor || '').trim();
    if (!valorOriginal) return { ok: false, erro: 'Código não informado' };
    const m = mem, r = await resolver(m, String(tipo || '').toUpperCase() === 'SKU', valorOriginal, !!forcar);
    return m === mem ? r : { ok: false, indisponivel: true, erro: 'A conta do Bling foi trocada agora. Busque de novo.' };
  }
  async function resolver(m, porSku, valor, forcar) {
    const digitos = onlyDigits(valor), casa = porSku ? (p) => getSkus(p).some((s) => isExactCI(s, valor)) : (p) => getEans(p).some((e) => isExactDigits(e, valor));
    const vistos = new Map(); let calou = false;   /* o que já foi lido nesta busca; e se o Bling deixou de responder alguma coisa */
    const ver = async (id) => {
      const k = String(id);
      if (!vistos.has(k)) { const d = await detalhe(m, k, forcar); if (d.status === 404) esquecer(m, k); else if (!d.produto && naoDisse(d.status)) calou = true; vistos.set(k, d.produto); }
      const p = vistos.get(k); return p && casa(p) ? p : null;
    };
    const achei = (p, por) => { console.log(`[${nome} ${por}] ${valor} → ${p.codigo}`); return { ok: true, produto: p }; };
    const noIndice = porSku ? m.sku.get(normalize(valor)) : m.ean.get(digitos);
    if (noIndice) { const p = await ver(noIndice); if (p) return achei(p, porSku ? 'SKU-HIT' : 'EAN-HIT'); }
    for (const campo of porSku ? ['codigo'] : ['gtin', 'gtinTributario', 'ean', 'codigoBarras', 'codigo']) {
      const { response, data } = await blingFetchComRetry(`${BLING_API}/produtos?${campo}=${encodeURIComponent(valor)}`), lista = data && data.data;
      if (!response.ok || !Array.isArray(lista)) { if (naoDisse(response.ok ? 0 : response.status)) calou = true; continue; }
      for (const item of lista) if (item?.id) { const p = await ver(item.id); if (p) return achei(p, porSku ? 'SKU-API' : 'EAN-API'); }
    }
    /* o detalhe já lido, dentro da validade; forçando, só o que o Bling disse agora */
    if (!porSku && !forcar) for (const c of m.detalhes.values()) if (c.expira > agora() && casa(c.produto)) return achei(c.produto, 'EAN-CACHE');
    if (calou) return { ok: false, indisponivel: true, erro: 'O Bling não respondeu agora. Tente de novo em um minuto.' };
    return { ok: false, erro: 'Produto não encontrado' };
  }

  async function atualizarLocalizacao(produto, novaLocalizacao) {
    const m = mem, patch = await blingFetchComRetry(`${BLING_API}/produtos/${produto.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estoque: { localizacao: novaLocalizacao } }) });
    if (!patch.response.ok) return { ok: false, erro: patch.data?.error?.description || 'Erro ao salvar' };
    const atualizado = { ...produto, estoque: { ...(produto.estoque || {}), localizacao: novaLocalizacao } };
    m.detalhes.set(String(produto.id), { produto: atualizado, expira: validade == null ? Infinity : agora() + validade });
    return { ok: true, produto: atualizado };
  }

  /* ── o autocomplete (só do que está na memória) ── */
  function buscar(termo, limite = 50) {
    const m = mem, limiteResp = Math.min(parseInt(limite, 10) || 50, 200), cacheStatus = { listagemCarregada: m.listagem, eansCarregados: m.eans, skusIndexados: m.sku.size, detalhesEmCache: m.detalhes.size };
    if (!termo) return { total: 0, resultados: [], cacheStatus };
    const termoNorm = normalize(termo), termoDigits = onlyDigits(termo), vistos = new Set(), resultados = [], doId = (id) => (m.detalhes.get(String(id)) || {}).produto;
    const adicionar = (item) => { const id = String(item.id); if (vistos.has(id)) return; vistos.add(id); resultados.push(item); };
    for (const [skuNorm, id] of m.sku) {
      if (resultados.length >= limiteResp) break;
      if (skuNorm.includes(termoNorm)) { const p = doId(id); adicionar(p ? formatarProduto(p) : { id, codigo: skuNorm.toUpperCase(), nome: '(carregando...)', imagem: '', ean: '' }); }
    }
    if (termoDigits.length >= 8) for (const [ean, id] of m.ean) {
      if (resultados.length >= limiteResp) break;
      if (ean.includes(termoDigits)) { const p = doId(id); if (p) adicionar(formatarProduto(p)); }
    }
    for (const { produto: p } of m.detalhes.values()) {
      if (resultados.length >= limiteResp) break;
      if (normalize(p.nome).includes(termoNorm)) adicionar(formatarProduto(p));
    }
    const exato = (x) => (normalize(x.codigo) === termoNorm ? 0 : 1);
    resultados.sort((a, b) => exato(a) - exato(b) || (a.codigo || '').localeCompare(b.codigo || '', 'pt-BR', { numeric: true }));
    return { total: resultados.length, resultados, cacheStatus };
  }

  function getCacheStatus() {
    const m = mem;
    return { listagemCarregada: m.listagem, eansCarregados: m.eans, skusIndexados: m.sku.size, eansIndexados: m.ean.size, detalhesEmCache: m.detalhes.size,
      listagemParou: m.parcial, progresso: `${m.detalhes.size}/${m.sku.size} produtos com detalhe` };
  }
  return { carregarIndiceListagem, invalidarIndice, resolverProduto, atualizarLocalizacao, buscar, formatarProduto, getCacheStatus, traduzirErroBling };
}

module.exports = { criar, RELER_MS, TENTATIVAS };
