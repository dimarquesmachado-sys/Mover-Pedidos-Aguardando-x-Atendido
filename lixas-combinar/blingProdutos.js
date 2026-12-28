'use strict';

/**
 * blingProdutos.js — Consulta produtos no Bling para o módulo /lixas-combinar
 *
 * Funções principais:
 *   acharProduto(codigo)            → o produto que tem EXATAMENTE aquele SKU
 *   buscarVariacoesDoPai(idPai)     → lista variações filhas com estoque
 *   listarGraosDisponiveisDoPai(codigoPai) → função de alto nível usada pelo serviço
 */

const tokenMgr = require('./tokenManager');

const BLING_BASE = 'https://api.bling.com.br/Api/v3';

// Pausa entre chamadas (rate limit Bling ~3 req/s por app)
const PAUSA_MS = Number(process.env.LIXAS_BLING_PAUSA_MS || 500);

// Retry com backoff em caso de 429 (TOO_MANY_REQUESTS)
const MAX_RETRIES = 5;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Helpers ──────────────────────────────────────────────────────────

async function blingGet(path) {
  const url = `${BLING_BASE}${path}`;

  let ultimaResposta = null;
  for (let tentativa = 1; tentativa <= MAX_RETRIES; tentativa++) {
    const r = await tokenMgr.fetchComRetry(url, { method: 'GET' });
    const txt = await r.text();
    let data;
    try { data = JSON.parse(txt); } catch { data = { _raw: txt }; }

    if (r.ok) {
      return data;
    }

    ultimaResposta = { status: r.status, data };

    // 429 = rate limit, vale a pena tentar de novo
    if (r.status === 429) {
      // backoff exponencial: 1s, 2s, 4s, 8s, 16s
      const waitMs = Math.min(1000 * Math.pow(2, tentativa - 1), 16000);
      console.log(`[lixas-combinar blingProdutos] HTTP 429 em GET ${path} (tentativa ${tentativa}/${MAX_RETRIES}) — aguardando ${waitMs}ms`);
      await sleep(waitMs);
      continue;
    }

    // Outros erros: não vale tentar de novo (5xx pode valer, mas raro)
    throw Object.assign(new Error(`Bling GET ${path} ${r.status}: ${JSON.stringify(data).slice(0, 300)}`), { status: r.status });
  }

  // Esgotou retries
  throw new Error(`Bling GET ${path} ${ultimaResposta.status} apos ${MAX_RETRIES} tentativas: ${JSON.stringify(ultimaResposta.data).slice(0, 300)}`);
}

// ── Buscas ───────────────────────────────────────────────────────────

const limpo = (v) => String(v == null ? '' : v).trim().toUpperCase();

/**
 * O produto com EXATAMENTE este código (Codex A169). Antes, sem código igual, servia o primeiro da lista: pedindo o pai
 * de uma lixa vinham as variações de outra, e o pedido saía com elas.
 * Dois com o mesmo código: só serve se um único está ativo.
 * → { produto } ou { erro }. Falha de leitura sobe: não saber não é "não existe".
 */
async function acharProduto(codigo) {
  const data = await blingGet(`/produtos?codigo=${encodeURIComponent(codigo)}`);
  if (!Array.isArray(data?.data)) throw new Error('o Bling respondeu sem a lista de produtos');
  let iguais = [...new Map(data.data.filter(p => p && limpo(p.codigo) === limpo(codigo)).map(p => [p.id, p])).values()];
  if (iguais.length > 1) {
    const ativos = iguais.filter(p => p.situacao === 'A');
    if (ativos.length === 1) iguais = ativos;
  }
  if (iguais.length === 1) return { produto: iguais[0] };
  if (iguais.length) return { erro: `há ${iguais.length} produtos com o código "${codigo}" no Bling (${iguais.map(p => p.id).join(', ')}): deixar um só` };
  const parecido = data.data.map(p => String(p?.codigo || '').trim()).find(Boolean);
  return { erro: `o código "${codigo}" não existe igual no Bling${parecido ? ` (tem "${parecido}")` : ''}: revisar o SKU` };
}

/**
 * Busca detalhes de um produto pelo ID (inclui variações se houver).
 * Endpoint Bling: GET /produtos/{id}
 */
async function buscarProdutoPorId(id) {
  const data = await blingGet(`/produtos/${id}`);
  return data?.data || null;
}

/** O saldo que veio no produto; null = não veio (e não saber não é zero — Codex A168). */
function saldoDe(p) {
  const v = [p?.estoque?.saldoVirtualTotal, p?.estoque?.saldoFisicoTotal].find(x => x != null && x !== '' && Number.isFinite(Number(x)));
  return v === undefined ? null : Number(v);
}

/** Lê o saldo da variação no detalhe dela. Falhou: fica null. Só o 404 é resposta: a variação não existe mais, não há o que vender. */
async function lerSaldo(v) {
  if (!v.id) return;
  try {
    await sleep(PAUSA_MS);
    const det = await buscarProdutoPorId(v.id);
    v.estoque = saldoDe(det);
    v.ean = v.ean || det?.gtin || null;
    v.codigo = v.codigo || det?.codigo || '';
    v.nome = v.nome || det?.nome || '';
  } catch (e) {
    console.error(`[lixas-combinar blingProdutos] Erro detalhe variacao ${v.id}: ${e.message}`);
    if (e.status === 404) v.estoque = 0;
  }
}

/**
 * Dado um código de produto PAI (ex: "10-lisa-125mm-PAI-X"),
 * retorna a lista de variações filhas COM ESTOQUE.
 *
 * Cada item retornado:
 *   {
 *     id: 16383404639,
 *     codigo: "10-lisa-125mm-24",
 *     nome: "GRÃO:g24",
 *     grao: "24",
 *     estoque: 873,
 *     lido: true,
 *     ean: "7908840119889"
 *   }
 * `todas` traz também as zeradas e as que o Bling não deixou ler (lido: false, estoque: null).
 */
async function listarVariacoesComEstoque(codigoPai) {
  // 1. Busca o produto pai
  const { produto: pai, erro } = await acharProduto(codigoPai);
  if (!pai) return { erro: `Produto pai: ${erro}`, variacoes: [] };

  await sleep(PAUSA_MS);

  // 2. Busca os detalhes completos (incluindo variações) — e confere que o detalhe é do mesmo produto
  const detalhe = await buscarProdutoPorId(pai.id);
  if (!detalhe || limpo(detalhe.codigo) !== limpo(codigoPai)) {
    return { erro: `o Bling ${detalhe ? `mostrou o produto "${detalhe.codigo}"` : 'não mostrou o detalhe'} no lugar do pai "${codigoPai}"`, pai_id: pai.id, variacoes: [] };
  }

  // Variações podem vir em detalhe.variacoes ou similar
  const variacoes = detalhe.variacoes || [];

  if (variacoes.length === 0) {
    return {
      erro: 'Produto pai não tem variacoes (verificar se o ID está correto)',
      pai_id: pai.id,
      pai_codigo: pai.codigo,
      variacoes: []
    };
  }

  // 3. Para cada variação, precisa do estoque atual. Bling pode retornar inline ou em rota separada.
  //    Tentaremos primeiro inline (campo "estoque"). Se vier vazio, fazemos GET no produto da variação.
  const lista = variacoes.map(v => ({
    id: v.id,
    codigo: v.codigo || '',
    nome: v.nome || v.variacao?.nome || '',
    estoque: saldoDe(v),
    ean: v.gtin || null
  }));
  for (const v of lista) if (v.estoque === null) await lerSaldo(v);
  // O que não deu pra ler ganha mais uma chance, no fim — se faltou a maioria, o Bling é que está fora: não insiste
  const faltam = lista.filter(v => v.estoque === null);
  if (faltam.length <= Math.max(1, lista.length / 2)) for (const v of faltam) await lerSaldo(v);
  for (const v of lista) {
    v.lido = v.estoque !== null;
    // Extrai o grão do nome da variação (ex: "GRÃO:g24" → "24")
    v.grao = extrairGrao(v.nome) || extrairGrao(v.codigo);
  }

  // 4. Filtra com estoque > 0 e ordena por grão (numérico)
  const comEstoque = lista
    .filter(v => v.estoque > 0)
    .sort((a, b) => {
      const ga = parseInt(a.grao, 10) || 99999;
      const gb = parseInt(b.grao, 10) || 99999;
      return ga - gb;
    });

  return {
    pai_id: pai.id,
    pai_codigo: pai.codigo,
    pai_nome: pai.nome,
    total_variacoes: variacoes.length,
    com_estoque: comEstoque.length,
    variacoes: comEstoque,
    todas: lista
  };
}

/**
 * Extrai o número do grão de uma string.
 * Exemplos: "GRÃO:g24" → "24"
 *           "10-lisa-125mm-24" → "24"
 *           "GRÃO:g1500" → "1500"
 */
function extrairGrao(str) {
  if (!str) return null;
  // Tenta pegar o último número da string
  const matches = String(str).match(/(\d+)/g);
  if (!matches || matches.length === 0) return null;
  return matches[matches.length - 1];
}

module.exports = {
  acharProduto,
  buscarProdutoPorId,
  listarVariacoesComEstoque
};
