'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ⚠️ QUAIS ANÚNCIOS DO MERCADO LIVRE ESTÃO COM PROBLEMA (26/12/2026)

   O dono, no "Precisa do seu olho" dos agentes ("7 anúncios barrados", "2 anúncios perdendo exposição"): "não tem como você criar uma forma da gente conseguir
   clicar e já cair nesses pontos". A foto do dia só guarda QUANTOS (lib/checkout/anuncios-ml); esta peça pergunta QUAIS, na hora do clique, com o motivo que o ML dá.

   SÓ GET, na API oficial, com pausa entre as chamadas e teto:
     GET /users/{id}/items/search?status=pending                    os barrados (o mesmo filtro da contagem)
     GET /users/{id}/items/search?reputation_health_gauge=unhealthy os que perdem exposição (idem)
     GET /items/bulk?ids=…&attributes=body.…                        título, foto, SKU, preço, estoque (20 por vez)
     GET /moderations/last_moderation/{anúncio}-ITM                 barrado: `wordings` REASON (o motivo) e REMEDY (o que corrigir)
     GET /item/{anúncio}/performance                                exposição: o que o ML diz que falta (o mesmo leitor da análise por produto)
   Fonte: developers.mercadolivre.com.br/pt_br/gerenciar-moderacoes (lida pela busca em 26/12).
   Sem o motivo, a linha diz que o ML não informou: nunca se inventa.
   ───────────────────────────────────────────────────────────────────────────── */
const path = require('path'), { transporteML } = require('./ads-coleta'), { skusDe } = require('./ml-anuncios-leitura'), { resumirQualidade } = require('./checkout/anuncio-produto');
const API = 'https://api.mercadolibre.com', ITEM = /^MLB\d{5,15}$/, POR_PAGINA = 50, POR_LOTE = 20, MAX_LISTA = 200, MAX_MOTIVOS = 40, VALE_MS = 5 * 60000;
const FILTRO = { barrados: 'status=pending', perdendo: 'reputation_health_gauge=unhealthy' };
const CAMPOS = ['id', 'title', 'thumbnail', 'price', 'currency_id', 'available_quantity', 'status', 'sub_status', 'listing_type_id', 'seller_custom_field', 'attributes', 'variations'];
const POR_QUE = { forbidden: 'barrado pelo Mercado Livre', waiting_for_patch: 'o Mercado Livre pediu correção', held: 'em revisão no Mercado Livre', pending_documentation: 'falta documento', warning: 'com aviso do Mercado Livre', picture_download_pending: 'foto sendo processada', picture_downloading_pending: 'foto sendo processada' };
const TIPOS = { gold_special: 'Clássico', gold_pro: 'Premium' }, tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const texto = (x, n) => (typeof x === 'string' && x.trim() ? x.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : null);
/* a lista de anúncios da conta, já procurando este (o anúncio barrado não tem página pública) */
const link = (id) => 'https://www.mercadolivre.com.br/anuncios/lista?search=' + id;

function anuncioDe(b) {
  const sub = Array.isArray(b.sub_status) ? b.sub_status.find((s) => typeof s === 'string' && tem(POR_QUE, s)) : null;
  return { anuncio: b.id, titulo: texto(b.title, 120), skus: skusDe(b).skus, foto: /^https?:\/\/[a-z0-9.-]+\.mlstatic\.com\//.test(String(b.thumbnail)) ? String(b.thumbnail).replace(/^http:/, 'https:').slice(0, 200) : null,
    preco: typeof b.price === 'number' && b.price > 0 && (b.currency_id == null || b.currency_id === 'BRL') ? b.price : null, estoque: Number.isInteger(b.available_quantity) ? b.available_quantity : null,
    tipo: tem(TIPOS, String(b.listing_type_id)) ? TIPOS[b.listing_type_id] : null, situacao: sub ? POR_QUE[sub] : null, motivo: null, corrigir: [], link: link(b.id) };
}
/* a moderação mais nova → { motivo, corrigir } (a resposta é uma lista; um objeto só também serve) */
function moderacaoDe(c) {
  const l = (Array.isArray(c) ? c : [c]).filter((x) => x && Array.isArray(x.wordings)).sort((a, b) => String(b.date_created || '').localeCompare(String(a.date_created || ''))), de = (t) => { const w = l.length ? l[0].wordings.find((x) => x && x.type === t) : null; return texto(w && w.value, 400); };
  const r = de('REMEDY'); return { motivo: de('REASON'), corrigir: r ? [r] : [] };
}

/** o: { qual: 'barrados' | 'perdendo', garantirTokenML, fetch, agora?, dorme?, pausaMs? } → { qual, lido_em, total, itens, sem_motivo } ; lança quando o ML não responde a lista */
async function ler(o) {
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs }), lido_em = new Date(o.agora == null ? Date.now() : o.agora).toISOString();
  const pedir = async (caminho) => { const r = await get({ metodo: 'GET', url: API + caminho }); return { st: r.status, corpo: r.status === 200 && r.body && typeof r.body === 'object' ? r.body : null }; };
  const preciso = async (caminho) => { const r = await pedir(caminho); if (!r.corpo) throw new Error('o Mercado Livre respondeu ' + (r.st == null ? 'fora do prazo' : r.st)); return r.corpo; };
  const eu = await preciso('/users/me'); if (!/^\d+$/.test(String(eu.id))) throw new Error('o Mercado Livre não disse de quem é a conta');
  const ids = new Set(); let total = 0;
  for (let off = 0; off < MAX_LISTA; off += POR_PAGINA) {
    const p = await preciso('/users/' + eu.id + '/items/search?' + FILTRO[o.qual] + '&limit=' + POR_PAGINA + '&offset=' + off);
    if (!Array.isArray(p.results) || !p.paging || !Number.isInteger(p.paging.total)) throw new Error('o Mercado Livre não mandou a lista dos anúncios');
    total = p.paging.total; for (const x of p.results) if (ITEM.test(String(x))) ids.add(x); if (!p.results.length || off + POR_PAGINA >= total) break;
  }
  const l = [...ids], itens = [];
  for (let i = 0; i < l.length; i += POR_LOTE) {
    const lote = l.slice(i, i + POR_LOTE), c = await preciso('/items/bulk?ids=' + lote.join(',') + '&attributes=' + CAMPOS.map((x) => 'body.' + x).join(',') + '&include_attributes=all');
    const por = new Map((Array.isArray(c) ? c : []).filter((x) => x && x.body && x.body.id && (x.status_code == null || x.status_code === 200)).map((x) => [x.body.id, x.body]));
    for (const id of lote) itens.push(anuncioDe(por.get(id) || { id }));   /* o que não abriu entra só com o número e o link: ele existe */
  }
  /* o motivo de cada um: o que não tem fica sem; o ML no limite ou fora do ar encerra a pergunta, e a lista vale assim mesmo */
  for (const x of itens.slice(0, MAX_MOTIVOS)) {
    const r = await pedir(o.qual === 'barrados' ? '/moderations/last_moderation/' + x.anuncio + '-ITM' : '/item/' + x.anuncio + '/performance').catch(() => ({ st: null, corpo: null }));
    if (r.st == null || r.st === 401 || r.st === 429 || r.st >= 500) break; if (!r.corpo) continue;
    if (o.qual === 'barrados') Object.assign(x, moderacaoDe(r.corpo)); else { const q = resumirQualidade(r.corpo); x.corrigir = ((q && q.pendencias) || []).map((y) => texto(y.o_que, 200)).filter(Boolean); }
  }
  return { qual: o.qual, lido_em, total, itens };
}

/* o mesmo clique, ou a volta pra tela em seguida, não pergunta tudo de novo */
const _guardado = new Map(), _lendo = new Map();
function recentes(o) {
  const agora = o.agora == null ? Date.now() : o.agora, k = path.resolve(o.CACHE_DIR) + '|' + o.qual, g = _guardado.get(k); if (g && agora - Date.parse(g.lido_em) < VALE_MS) return Promise.resolve(g); if (_lendo.has(k)) return _lendo.get(k);
  const p = ler(o).then((r) => { _guardado.set(k, r); return r; }).finally(() => _lendo.delete(k)); _lendo.set(k, p); return p;
}
module.exports = { ler, recentes, moderacaoDe, link, FILTRO, MAX_LISTA, VALE_MS };
