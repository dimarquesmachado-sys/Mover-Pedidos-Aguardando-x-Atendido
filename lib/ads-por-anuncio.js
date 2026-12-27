'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ads-por-anuncio.js — O ADS DE CADA ANÚNCIO, E O QUE SOBRA DEPOIS DE PAGAR ELE (25/12/2026; docs/NORTE-INDICADORES-ML.md, passo 4).

   A foto diária (lib/ads-coleta) guarda o gasto e as vendas de cada GRUPO de anúncios (Ad Group). O ML junta num grupo o anúncio sozinho (ITEM), as
   variações de um produto (FAMILY) ou o catálogo (CATALOG): o número do grupo não diz de quem ele é. Aqui se descobre, e se faz a conta.

   1) O MAPA (`mapear`): pra cada anúncio ativo (a foto de lib/ml-anuncios-leitura), "em que grupo ele está?":
        GET …/product_ads/ad_groups/search?filters[item_ids]=MLB…      UM anúncio por chamada
      Um por vez de propósito: com vários, a resposta traz os grupos sem dizer de qual anúncio cada um é (no FAMILY o id de fora é o da família).
      Só o anúncio novo e o perguntado há mais de VALE_DIAS. O grupo antigo fica no mapa: os dias já lidos são dele.
   2) A CONTA (`montar`): unidades vendidas do próprio anúncio × o que sobra de 1 unidade no preço de hoje (lib/ml-anuncios-margem) − o gasto.
      Nunca por média (o dono, 23/12): se o que sobra muda com a entrega (coleta/Full × Flex) ou entre os anúncios do grupo, sai "de … a …".
      A venda de OUTRO produto a partir do clique vai à parte: não se sabe a margem dela aqui.

   REGRAS: as da leitura de Ads — só GET, só nas empresas autorizadas, pausa entre as chamadas, teto, para no 1º erro (o que já veio fica), e a recusa
   de 15 minutos é a mesma. "Sem dado" nunca vira zero; o gasto de grupo sem anúncio identificado aparece à parte, não some.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const L = require('./ads-leitura'), COLETA = require('./ads-coleta'), ANUNCIOS = require('./ml-anuncios-leitura'), EMPRESAS = require('./empresas');

const ARQ = path.join(COLETA.PASTA, 'mapa-grupos.json');
const VALE_DIAS = 7, TETO_CHAMADAS = 150, MAX_GRUPOS = 5, GASTO_SEM_VENDA = 20;
const DIA = /^\d{4}-\d{2}-\d{2}$/, cent = (v) => Math.round(v * 100) / 100, num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const lerJson = (a) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return null; } };

function mapa(CACHE_DIR) { const m = lerJson(path.join(CACHE_DIR, ARQ)); return m && m.itens && typeof m.itens === 'object' ? m.itens : {}; }
/* os anúncios ativos que faltam perguntar: os nunca perguntados primeiro, depois os mais antigos */
function aPerguntar(CACHE_DIR, agora) {
  const f = ANUNCIOS.estado(CACHE_DIR).foto, m = mapa(CACHE_DIR), corte = agora - VALE_DIAS * 864e5, em = (a) => (m[a.id] ? Date.parse(m[a.id].em) || 0 : 0);
  return (f ? f.anuncios : []).filter((a) => em(a) <= corte).sort((a, b) => em(a) - em(b) || (a.id < b.id ? -1 : 1));
}
const _rodando = new Set();
const rodando = (CACHE_DIR) => _rodando.has(path.resolve(CACHE_DIR));

/** o: os de ads-coleta.coletarDia. → { perguntados, com_ads, faltam, falhou: 'motivo' | null, recusado?, rodando? } */
async function mapear(o) {
  const empresa = o.empresa ? EMPRESAS.canonico(String(o.empresa)) : null, agora = typeof o.agora === 'number' ? o.agora : Date.now(), chave = path.resolve(o.CACHE_DIR);
  if (!empresa || !L.leituraRealAutorizada(empresa)) throw new Error('a leitura de Ads não está liberada pra esta empresa');
  const fila = aPerguntar(o.CACHE_DIR, agora), r = { perguntados: 0, com_ads: 0, faltam: fila.length, falhou: null };
  if (_rodando.has(chave)) return Object.assign(r, { rodando: true });
  if (!fila.length) return r;
  if (COLETA.recusaRecente(o.CACHE_DIR, agora)) return Object.assign(r, { recusado: true });
  _rodando.add(chave);
  const itens = mapa(o.CACHE_DIR);
  /* o teto conta TODA chamada, a do anunciante e as páginas também (Codex #1922) */
  let chamadas = 0, estourou = false;
  const real = o.transporte || COLETA.transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme });
  const transporte = async (p) => { if (chamadas >= TETO_CHAMADAS) { estourou = true; throw new Error('passou de ' + TETO_CHAMADAS + ' chamadas'); } chamadas++; return real(p); };
  try {
    const base = { empresa, site: 'MLB', modo: 'real', transporte, agora };
    const cli = L.criar(Object.assign({}, base, { advertiser_id: (await L.criar(base).anunciante()).advertiser_id }));
    for (const a of fila) {
      if (chamadas >= TETO_CHAMADAS) break;   /* o resto fica pra próxima rodada */
      let g; try { g = await cli.adGroupsPorItens([a.id]); } catch (e) { if (!e || e.codigo !== 'NAO_ENCONTRADO') throw e; g = []; }   /* 404: este anúncio não está em Ads */
      /* o filtro não valeu: um anúncio não está em meia dúzia de grupos, e o grupo de um anúncio só é o dele */
      if (g.length > MAX_GRUPOS || g.some((x) => x && x.ad_group_type === 'ITEM' && x.ad_group_external_id != null && String(x.ad_group_external_id) !== a.id)) throw new L.ErroLeitura('NAO_SEI', 'a busca do grupo de ' + a.id + ' trouxe grupos de outros anúncios');
      if (g.some((x) => !x || !/^\d+$/.test(String(x.id)))) throw new L.ErroLeitura('NAO_SEI', 'grupo sem o id na busca de ' + a.id);
      const antes = itens[a.id] && Array.isArray(itens[a.id].grupos) ? itens[a.id].grupos : [];
      itens[a.id] = { em: new Date(agora).toISOString(), titulo: a.titulo || null, grupos: [...new Set(antes.concat(g.map((x) => String(x.id))))], atuais: g.map((x) => String(x.id)) };   /* grupos: o histórico, dono dos dias já lidos · atuais: onde ele está agora (Codex #2182) */
      r.perguntados++; r.faltam--; if (g.length) r.com_ads++;
    }
  } catch (e) { r.falhou = String((e && e.message) || e).slice(0, 200); if (!estourou) COLETA.anotarRecusa(o.CACHE_DIR, typeof o.agora === 'number' ? o.agora : Date.now(), e, null); }
  finally {
    try { if (r.perguntados) { const a = path.join(o.CACHE_DIR, ARQ); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a + '.tmp', JSON.stringify({ itens })); fs.renameSync(a + '.tmp', a); } } finally { _rodando.delete(chave); }
  }
  return r;
}
/** O texto da etapa; a falha vira exceção (a etapa aparece como erro). */
function texto(r) {
  if (r.rodando) return 'já está rodando';
  if (r.recusado) return 'PULADO: a última leitura de Ads falhou há pouco; faltam ' + r.faltam;
  if (r.falhou) throw new Error(r.falhou + ', depois de ' + r.perguntados + ' anúncio(s); faltam ' + r.faltam);
  return r.perguntados ? r.perguntados + ' anúncio(s) perguntado(s), ' + r.com_ads + ' em Ads' + (r.faltam ? '; faltam ' + r.faltam : '') : 'nenhum anúncio novo';
}

/* o que sobra de 1 unidade do anúncio, do pior caso ao melhor: por SKU, e pelo Flex onde ele também entrega → { de, ate } | { falta } */
function sobraDe(linhas) {
  if (!linhas || !linhas.length) return { falta: 'o anúncio não está ativo hoje' };
  const v = [];
  for (const x of linhas) {
    /* o que só entrega pelo Flex não tem outra conta: vale a do Flex (Codex #1922) */
    if (x.logistica !== 'Flex' || !x.flex) { if (!x.ok) return { falta: (x.falta || []).join(', ') || 'a margem dele' }; v.push(x.sobra); }
    if (x.flex) { if (!x.flex.ok) return { falta: 'a conta do Flex (' + (x.flex.falta || []).join(', ') + ')' }; v.push(x.flex.de); if (x.flex.ate != null) v.push(x.flex.ate); }
  }
  return { de: Math.min(...v), ate: Math.max(...v) };
}
function situacao(x) {
  if (x.gasto == null || x.unidades == null) return { nivel: 'nd', texto: 'o ML não mandou todos os números' };
  if (x.gasto === 0) return { nivel: 'nd', texto: 'não gastou no período' };
  const outros = x.outras > 0;
  if (x.unidades === 0) return outros ? { nivel: 'atencao', texto: 'só vendeu outros produtos' } : x.gasto >= GASTO_SEM_VENDA ? { nivel: 'ruim', texto: 'gastou e não vendeu' } : { nivel: 'nd', texto: 'sem venda, gasto ainda pequeno' };
  if (x.falta) return { nivel: 'nd', texto: 'sem conta' };
  if (x.depois_ate < 0) return outros ? { nivel: 'atencao', texto: 'não se paga só com ele' } : { nivel: 'ruim', texto: 'não se paga' };
  if (x.depois_de < 0) return { nivel: 'atencao', texto: 'depende da entrega' };
  return { nivel: 'bom', texto: 'se paga' };
}
const CAMPOS = { gasto: 'cost', cliques: 'clicks', unidades: 'direct_units_quantity', diretas: 'direct_amount', outras: 'indirect_amount' };
const zero = () => ({ gasto: 0, cliques: 0, unidades: 0, diretas: 0, outras: 0 });
function somar(t, m) { for (const k of Object.keys(CAMPOS)) { const v = num(m && m[CAMPOS[k]]); t[k] = t[k] == null || v == null ? null : cent(t[k] + v); } }

/** o: { CACHE_DIR, de, ate, linhas (as de ml-anuncios-margem), agora? } → { dias, ultimo, lista, fora: { grupos, gasto, vendas } | null, perguntar, lendo } */
function montar(o) {
  const dir = path.join(o.CACHE_DIR, COLETA.PASTA), agora = o.agora == null ? Date.now() : o.agora, grupos = new Map(); let dias = 0, ultimo = null, nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { nomes = []; }
  for (const n of nomes.sort()) {
    const d = n.slice(0, 10); if (n !== d + '.json' || !DIA.test(d) || d < o.de || d > o.ate) continue;
    const f = lerJson(path.join(dir, n)); if (!f || !Array.isArray(f.grupos)) continue;
    dias++; ultimo = d;
    for (const g of f.grupos) { if (!g || g.ad_group_id == null) continue; const k = String(g.ad_group_id), t = grupos.get(k) || zero(); somar(t, g.metricas); grupos.set(k, t); }
  }
  const m = mapa(o.CACHE_DIR), donos = new Map(), porAnuncio = new Map();
  for (const [id, x] of Object.entries(m)) for (const g of (x && x.grupos) || []) { const l = donos.get(g) || []; l.push(id); donos.set(g, l); }
  for (const x of o.linhas || []) { const l = porAnuncio.get(x.anuncio) || []; l.push(x); porAnuncio.set(x.anuncio, l); }
  /* os grupos dos mesmos anúncios (ele mudou de grupo no meio) viram uma linha só */
  const juntos = new Map(), fora = { grupos: 0, gasto: 0, vendas: 0 };
  for (const [g, t] of grupos) {
    const ids = donos.get(g);
    if (!ids) { if (t.gasto === 0) continue; fora.grupos++; fora.gasto = fora.gasto == null || t.gasto == null ? null : cent(fora.gasto + t.gasto); fora.vendas = fora.vendas == null || t.diretas == null || t.outras == null ? null : cent(fora.vendas + t.diretas + t.outras); continue; }
    const k = ids.slice().sort().join(','), a = juntos.get(k) || { ids: ids.slice().sort(), t: zero() };
    for (const c of Object.keys(a.t)) a.t[c] = a.t[c] == null || t[c] == null ? null : cent(a.t[c] + t[c]);
    juntos.set(k, a);
  }
  const lista = [...juntos.values()].filter((a) => a.t.gasto !== 0).map((a) => {
    const x = Object.assign({ anuncios: a.ids.map((id) => { const l = (porAnuncio.get(id) || [])[0] || {}; return { anuncio: id, titulo: l.titulo || m[id].titulo || null, foto: l.foto || null, tipo: l.tipo || null, sku: l.sku || null }; }) }, a.t);
    /* o anúncio do grupo que saiu do ar não trava a conta dos que estão ativos */
    const ativos = a.ids.filter((id) => porAnuncio.has(id)), s = (ativos.length ? ativos : a.ids).map((id) => sobraDe(porAnuncio.get(id))), ruim = s.find((y) => y.falta);
    if (ruim) x.falta = ruim.falta;
    else {
      x.sobra_de = Math.min(...s.map((y) => y.de)); x.sobra_ate = Math.max(...s.map((y) => y.ate));   /* de 1 unidade */
      if (x.unidades != null) { x.antes_de = cent(x.unidades * x.sobra_de); x.antes_ate = cent(x.unidades * x.sobra_ate); if (x.gasto != null) { x.depois_de = cent(x.antes_de - x.gasto); x.depois_ate = cent(x.antes_ate - x.gasto); } }
    }
    x.situacao = situacao(x); return x;
  }).sort((x, y) => (y.gasto || 0) - (x.gasto || 0) || (x.anuncios[0].anuncio < y.anuncios[0].anuncio ? -1 : 1));
  return { dias, ultimo, lista, fora: fora.grupos ? fora : null, perguntar: aPerguntar(o.CACHE_DIR, agora).length, tem_anuncios: !!ANUNCIOS.estado(o.CACHE_DIR).foto, lendo: rodando(o.CACHE_DIR) };
}

module.exports = { mapa, mapear, texto, montar, sobraDe, situacao, aPerguntar, rodando, ARQ, VALE_DIAS, TETO_CHAMADAS, MAX_GRUPOS };
