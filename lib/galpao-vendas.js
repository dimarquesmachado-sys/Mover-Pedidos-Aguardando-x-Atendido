'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-vendas.js — AS VENDAS DOS ÚLTIMOS DIAS, DO HISTÓRICO DE VENDAS DA EMPRESA, PRO WMS (16/12/2026 — passo 6d do norte do
   estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O giro de cada produto (6d) começa pelo histórico de vendas (o Supabase da empresa, a tabela `vendas_historico`), porque o WMS só
   tem saída registrada desde 05/12 e o inventário ainda está em andamento (o dono, 16/12). O histórico é gravado a partir do PEDIDO
   do Bling (lib/checkout/backfill-motor: cada linha é um item do pedido) — e no pedido o item é o SKU do KIT, não os produtos dele
   (o dono, 16/12: "Kit é virtual no bling. Nao conta como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende"). Quem
   desmonta o kit é lib/galpao-kits.

   Aqui só a LEITURA: as linhas da empresa (o filtro `empresa=eq.<empresa>`, o mesmo do histórico — 'girassol', 'good', 'amb') nos
   `dias` dias que terminam HOJE no dia de São Paulo (a janela da previsão de vendas: lib/checkout/historico › janelaDaPrevisao),
   página por página na ordem do id (estável), cada página com prazo (lib/checkout/historico › _paginaComPrazo). Uma página que não
   vem é leitura INCOMPLETA: `{ ok: false, erro }` — nunca a lista pela metade como se fosse o período inteiro. Passou do teto de
   páginas: também incompleta (dita).

   lerVendas({ empresa, dias?, de?, ate?, campos?, agora?, fetch?, cfg?, maxPaginas?, prazos? }) → { ok, de, ate, linhas, paginas } | { ok: false,
     erro } — `campos`: as colunas (padrão: sku); `cfg(empresa)` → { url, key } (padrão: lib/supabase › cfg). 18/12 (6d4, a temporada):
     `de` e `ate` (AAAA-MM-DD, os dois) leem um período do passado no lugar dos `dias` que terminam hoje — o mesmo período do ano passado
     (lib/galpao-temporada)
   lerInicio({ empresa, fetch?, cfg?, prazos? }) → { ok, inicio: 'AAAA-MM-DD' | null } | { ok: false, erro } — o 1º dia de venda guardado no
     histórico da empresa (null: vazio). Sem ele não se sabe se o ano passado está inteiro no histórico (18/12, 6d4)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const DIAS_VENDAS = 90;
const POR_PAGINA = 1000;
const MAX_PAGINAS = 400;   /* (400 mil itens vendidos em 90 dias — acima disso a leitura diz que não terminou) */
const PRAZOS = { pagina: 60000, leitura: 15 * 60000 };   /* (de madrugada: cada página 1 min, a leitura toda 15 min) */
const COLUNA = /^[a-z_]+$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaValido = (s) => typeof s === 'string' && DIA.test(s) && Number.isFinite(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;

async function lerVendas(o) {
  const op = o || {};
  const empresa = String(op.empresa || '').trim();
  if (!empresa) return { ok: false, erro: 'falta a empresa' };
  const dias = Math.max(1, Math.min(366, Math.floor(Number(op.dias) || DIAS_VENDAS)));
  const periodo = op.de != null || op.ate != null;
  if (periodo && (!diaValido(op.de) || !diaValido(op.ate) || op.de > op.ate || Date.parse(op.ate) - Date.parse(op.de) > 365 * 86400000)) return { ok: false, erro: 'período inválido (de ' + String(op.de).slice(0, 12) + ' a ' + String(op.ate).slice(0, 12) + ')' };
  const campos = Array.isArray(op.campos) && op.campos.length ? op.campos : ['sku'];
  if (!campos.every((c) => COLUNA.test(String(c)))) return { ok: false, erro: 'coluna inválida' };
  const cfgDe = typeof op.cfg === 'function' ? op.cfg : (e) => require('./supabase').cfg(e);
  const { url, key } = cfgDe(empresa) || {};
  if (!url || !key) return { ok: false, erro: 'o histórico de vendas da empresa não está configurado (SUPABASE_URL_VENDAS_' + empresa.toUpperCase() + ')' };
  const H = require('./checkout/historico');
  const jan = periodo ? { de: op.de, hoje: op.ate } : H.janelaDaPrevisao(typeof op.agora === 'number' ? op.agora : Date.now(), dias);
  const fetchFn = typeof op.fetch === 'function' ? op.fetch : require('node-fetch');
  const maxPag = Number(op.maxPaginas) > 0 ? Math.floor(Number(op.maxPaginas)) : MAX_PAGINAS;
  const base = String(url).replace(/\/+$/, '') + '/rest/v1/vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&data_venda=gte.' + jan.de + '&data_venda=lte.' + jan.hoje +
    '&select=' + campos.join(',') + '&order=id.asc&limit=' + POR_PAGINA + '&offset=';
  const opts = { headers: { apikey: key, Authorization: 'Bearer ' + key } };
  const linhas = [], t0 = Date.now();
  let paginas = 0;
  try {
    for (let off = 0; ; off += POR_PAGINA) {
      if (paginas >= maxPag) return { ok: false, erro: 'leitura do histórico INCOMPLETA: passou de ' + maxPag + ' páginas (' + (maxPag * POR_PAGINA).toLocaleString('pt-BR') + ' itens) ' + (periodo ? 'de ' + jan.de + ' a ' + jan.hoje : 'em ' + dias + ' dias') };
      const ln = await H._paginaComPrazo(fetchFn, base + off, opts, off, POR_PAGINA, t0, op.prazos || PRAZOS);
      paginas++;
      for (const l of ln) linhas.push(l);
      if (ln.length < POR_PAGINA) break;
    }
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 300) }; }
  return { ok: true, de: jan.de, ate: jan.hoje, linhas, paginas };
}

/* 18/12 (6d4) — o 1º dia de venda guardado no histórico da empresa (uma linha só, a mais antiga) */
async function lerInicio(o) {
  const op = o || {};
  const empresa = String(op.empresa || '').trim();
  if (!empresa) return { ok: false, erro: 'falta a empresa' };
  const cfgDe = typeof op.cfg === 'function' ? op.cfg : (e) => require('./supabase').cfg(e);
  const { url, key } = cfgDe(empresa) || {};
  if (!url || !key) return { ok: false, erro: 'o histórico de vendas da empresa não está configurado (SUPABASE_URL_VENDAS_' + empresa.toUpperCase() + ')' };
  const H = require('./checkout/historico');
  const fetchFn = typeof op.fetch === 'function' ? op.fetch : require('node-fetch');
  const u = String(url).replace(/\/+$/, '') + '/rest/v1/vendas_historico?empresa=eq.' + encodeURIComponent(empresa) + '&data_venda=not.is.null&select=data_venda&order=data_venda.asc&limit=1&offset=';
  let ln;
  try { ln = await H._paginaComPrazo(fetchFn, u + 0, { headers: { apikey: key, Authorization: 'Bearer ' + key } }, 0, 1, Date.now(), op.prazos || PRAZOS); }
  catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 300) }; }
  if (!ln.length) return { ok: true, inicio: null };
  const d = String((ln[0] && ln[0].data_venda) || '').slice(0, 10);
  return diaValido(d) ? { ok: true, inicio: d } : { ok: false, erro: 'o 1º dia do histórico veio num formato inesperado' };
}

module.exports = { lerVendas, lerInicio, DIAS_VENDAS, POR_PAGINA, MAX_PAGINAS };
