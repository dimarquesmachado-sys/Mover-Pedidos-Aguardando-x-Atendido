'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-promocoes-margem.js — QUANTO SOBRA NO PREÇO DA PROMOÇÃO, E A REVISÃO ANTES DE ENTRAR (25/12/2026; docs/NORTE-INDICADORES-ML.md, passo 6).

   O dono, mostrando o Jodda: "dá pra fazer esses ajustes, entrar em campanha, selecionar vários anúncios, clicar em participar, enfim, muito prático e
   fácil pra por exemplo aderir às campanhas mercadolivre". Aqui é o passo antes do envio: SÓ LÊ. Nada entra nem sai de promoção por esta peça.

   1) `listar` / `conta`: os anúncios de uma promoção (a foto da madrugada, lib/ml-promocoes-leitura) com o que sobra no preço da oferta. É a MESMA conta
      da aba Margem (lib/ml-anuncios-margem), só com o preço trocado: custo, frete da tabela NAQUELE preço, imposto e a tarifa.
      A TARIFA no preço novo: a porcentagem é do tipo e da categoria (a que o ML respondeu no preço de hoje). Só se usa quando não há parte fixa e o preço
      novo fica do mesmo lado de R$ 79; fora disso sai "falta a tarifa nesse preço", e a revisão pergunta ao ML.
   2) `revisar`: confere AO VIVO, na hora: o anúncio ainda pode entrar? o preço está na faixa que o ML aceita? qual é a tarifa exata? E diz o que impede:
      prejuízo, abaixo da mínima, sem conta. Só GET, com pausa, teto e parada no 1º erro da conta.
   A PARTE DO DESCONTO QUE O ML PAGA não entra na conta: ainda não está provado no extrato como ela volta. Sai dita à parte, e o que sobra é sem ela.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const PROMO = require('./ml-promocoes-leitura'), ANUNCIOS = require('./ml-anuncios-leitura'), MARGEM = require('./ml-anuncios-margem'), MLM = require('./ml-margem-no-preco'), CFG = require('./agente-preco-config'), { transporteML } = require('./ads-coleta');

const API = 'https://api.mercadolibre.com', PISO = 79, MAX_REVISAR = 30, TETO_CHAMADAS = 80, PAUSA_MS = 200, VELHA_MS = 3 * 86400000;
const ITEM = /^MLB\d{5,15}$/, cent = (v) => Math.round(v * 100) / 100, num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
/* nestas o preço é do vendedor, dentro da faixa do ML; nas outras o ML manda o preço pronto */
/* 26/12, o dono, na oferta relâmpago: "Pq nao deixa ativar pelo nosso site?" — nela o ML pede também quantas unidades ficam reservadas, entre o mínimo e o máximo que ele diz por
   anúncio; quando acabam, a oferta acaba (developers.mercadolivre.com.br/pt_br/ofertas-relampago) */
const COM_UNIDADES = ['LIGHTNING'], faixaUn = (x) => { const s = (x && x.stock) || {}, i = (v) => (Number.isInteger(v) && v > 0 ? v : null); return { min: i(s.min), max: i(s.max) }; };
const PRECO_LIVRE = ['DEAL', 'LIGHTNING', 'DOD', 'SELLER_CAMPAIGN', 'PRICE_DISCOUNT'];
const SITUACAO = { candidate: 'pode', started: 'dentro', pending: 'vai' };
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

function ultimaFoto(CACHE_DIR) {
  const dir = path.join(CACHE_DIR, PROMO.PASTA); let l = []; try { l = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse(); } catch (e) { l = []; }
  for (const f of l) { try { const x = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (x && Array.isArray(x.promocoes)) return x; } catch (e) { /* ilegível: a de antes */ } }
  return null;
}
/* a tarifa no preço novo, pela que o ML respondeu no de hoje → a resposta no formato dele, ou null (não se sabe) */
function tarifaNoPreco(resposta, de, para) {
  const d = (resposta && resposta.sale_fee_details) || {}, pct = d.percentage_fee, total = resposta && resposta.sale_fee_amount;
  /* o total que o ML mandou tem que ser a porcentagem dele: se não é, ela não explica a tarifa (Codex #1946; a folga é a de lib/ml-margem-no-preco) */
  if (typeof total !== 'number' || !(Math.abs(Math.round(de * pct) - Math.round(total * 100)) <= 2)) return null;
  if (typeof pct !== 'number' || !(pct > 0) || d.fixed_fee !== 0 || (de < PISO) !== (para < PISO)) return null;
  return { listing_type_id: resposta.listing_type_id, sale_fee_amount: cent(para * pct / 100), sale_fee_details: { percentage_fee: pct, fixed_fee: 0 } };
}
/** O que é igual pra todos os anúncios (lido uma vez). o: { empresa, CACHE_DIR, readJson, agora?, env? } → função (anúncio, preço, tarifas ao vivo?) → conta */
function preparar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, foto = ANUNCIOS.estado(o.CACHE_DIR).foto, c = CFG.carregar(o.CACHE_DIR, { empresa: o.empresa, env: o.env || process.env });
  const piso_pct = c.ok && c.cfg.piso_margem_pct != null ? c.cfg.piso_margem_pct : null, piso_rs = c.ok && c.cfg.piso_margem_rs != null ? c.cfg.piso_margem_rs : null;
  const porId = new Map((foto ? foto.anuncios : []).map((a) => [a.id, a])), custo = MARGEM.custoDe(o.CACHE_DIR, o.readJson, diaSP(agora)), aliquota = MARGEM.aliquotaDeAgora(o.CACHE_DIR, agora), motoboy = MARGEM.motoboyDe(o.CACHE_DIR, o.readJson);
  /* o preço novo: a tarifa que o ML disse NAQUELE preço, quando foi lida (lib/ml-tarifas-do-preco-novo); senão a porcentagem da resposta do mesmo lado dos R$ 79. `sem_rapido`: abaixo de R$ 79
     o frete grátis rápido é opcional; quem hoje o dá por obrigação (R$ 79 ou mais) pode deixar de dar, e aí paga a coluna do preço, não a de R$ 79 */
  /* `perto`: outro preço deste anúncio com a tarifa já lida (o da faixa de atacado antes de mudar); serve se estiver do mesmo lado dos R$ 79 */
  const tarifasEm = (a, preco, vivas, lidas, perto) => {
    const tarifas = {}, chave = (p, l) => ANUNCIOS.chaveTarifa(Object.assign({}, a, { preco: p }), l), comum = a.preco == null || (a.preco < PISO) === (preco < PISO) ? a.preco : preco < PISO ? ANUNCIOS.BORDAS[0] : ANUNCIOS.BORDAS[1];
    for (const l of [a.logistica, 'self_service']) { const k = chave(preco, l), ref = perto > 0 && (perto < PISO) === (preco < PISO) && lidas[chave(perto, l)] ? perto : comum, base = lidas[chave(ref, l)]; if (vivas && k in vivas) tarifas[k] = vivas[k]; else if (k in lidas) tarifas[k] = lidas[k]; else if (a.preco !== preco) tarifas[k] = ref == null ? null : tarifaNoPreco(base, ref, preco); }
    return tarifas;
  };
  const conta = (id, preco, vivas, opc) => {
    const a = porId.get(id); if (!a) return { ok: false, falta: [foto ? 'o anúncio na leitura da aba Margem (ele está ativo?)' : 'a leitura dos anúncios (aba Margem)'] };
    const novo = Object.assign({}, a, { preco }, opc && opc.sem_rapido && preco < PISO ? { frete_gratis: false } : {}), tarifas = tarifasEm(a, preco, vivas, foto.tarifas);
    const l = MARGEM.linhas({ foto: Object.assign({}, foto, { anuncios: [novo], tarifas }), custo, aliquota, piso_pct, piso_rs, motoboy });
    const soFlex = (x) => x.logistica === 'Flex' && x.flex, falta = [];
    const v = l.map((x) => { if (soFlex(x)) { if (x.flex.ok) return { sobra: x.flex.de, partes: null, x }; falta.push(...x.flex.falta); return null; } if (!x.ok) { falta.push(...x.falta); return null; } return { sobra: x.sobra, partes: x.partes, x }; });
    const flex = l.map((x) => (soFlex(x) ? null : x.flex)).filter(Boolean), fx = flex.filter((f) => f.ok).sort((p, q) => p.de - q.de)[0] || null;
    if (falta.length || !v.length) return { ok: false, falta: [...new Set(falta)] };
    /* com variações de custo diferente, vale a que sobra menos */
    const pior = v.sort((p, q) => p.sobra - q.sobra)[0], sobra_pct = cent(pior.sobra / preco * 100);
    return { ok: true, sobra: pior.sobra, sobra_pct, partes: pior.partes, tarifa_lida: ANUNCIOS.chaveTarifa(novo) in foto.tarifas || !!(vivas && ANUNCIOS.chaveTarifa(novo) in vivas), variacoes: v.length, frete_kits: pior.x.frete_kits || null, flex: fx ? { de: fx.de, ate: fx.ate } : null, so_flex: soFlex(pior.x) ? { de: pior.x.flex.de, ate: pior.x.flex.ate } : null, flex_sem_conta: flex.some((f) => !f.ok),
      situacao: pior.sobra < 0 ? 'prejuizo' : (piso_pct != null && sobra_pct < piso_pct) || (piso_rs != null && pior.sobra < piso_rs) ? 'abaixo' : 'ok' };
  };
  /* 01/01/2027, O ATACADO SE O PREÇO MUDAR (o dono: "se eu tomar prejuízo nao quero nao"): a faixa em porcentagem acompanha o preço do anúncio, a em reais fica onde está (e some se não for mais desconto). A conta
     é a de sempre (lib/ml-anuncios-margem › faixasDeAtacado), com a mínima do atacado. opc: { sem_rapido, hoje (o preço de agora) } → as faixas, [] (sem atacado) ou null (não se sabe: não foi lido, a leitura é de antes de ela dizer o formato, tem
     variações, ou o atacado foi preenchido depois da leitura num anúncio de preço já mudado — não dá pra dizer sobre qual preço ele é) */
  const atacado = (id, preco, vivas, opc) => {
    const a = porId.get(id), com = a && require('./ml-atacado-envio').comFeitos(foto, o.CACHE_DIR), at = com && (com.atacado || {})[id]; if (!at || !(a.preco > 0) || (at.length && at === foto.atacado[id] && preco !== a.preco && !foto.atacado_formato) || (at !== foto.atacado[id] && at.length && opc && opc.hoje > 0 && opc.hoje !== a.preco)) return null;
    const novo = Object.assign({}, a, { preco }, opc && opc.sem_rapido && preco < PISO ? { frete_gratis: false } : {}), tarifas = Object.assign({}, com.tarifas, vivas);
    const faixas = at.map((f) => Object.assign({}, f, preco === a.preco ? {} : { preco: f.preco == null || f.fixo ? f.preco : cent(f.preco / a.preco * preco), conferido: false })).filter((f) => f.preco == null || f.preco < preco);
    for (const f of faixas) if (f.preco != null) Object.assign(tarifas, tarifasEm(a, f.preco, vivas, com.tarifas, (at.find((y) => y.min === f.min) || {}).preco));
    const l = MARGEM.linhas({ foto: Object.assign({}, com, { anuncios: [novo], tarifas, atacado: { [id]: faixas }, recomendado: {} }), custo, aliquota, motoboy, atacado_min: require('./ml-atacado-regra').minima(o.CACHE_DIR) });
    return l.length === 1 ? l[0].atacado || null : null;
  };
  return { conta, atacado, porId, foto, piso_pct, piso_rs, aliquota };
}
/* 26/12, a recusa na relâmpago ("The discounted price is not credible"): o ML sugeria R$ 151,22, aceitava até R$ 160,12 na faixa, e recusou nos dois anúncios em que o `price` do convite era
   R$ 132,14; aceitou os mesmos R$ 151,22 no que tinha `price` de R$ 163,93. Nela, o preço que se propõe e o máximo que se mostra não passam desse `price`. A faixa oficial é a que barra. */
const teto = (p, x) => { const m = num(x.max_discounted_price), c = p.type === 'LIGHTNING' && x.status === 'candidate' ? num(x.price) : null; return c && (!m || c < m) ? c : m; };
/* o preço que a tela propõe: o de quem já está dentro; o do ML, quando é ele que manda; senão o sugerido */
function precoProposto(p, x) { const t = teto(p, x), s = num(x.suggested_discounted_price); if (p.type === 'LIGHTNING' && x.status === 'candidate' && t && (!s || s > t)) return t; return (x.status !== 'candidate' || !PRECO_LIVRE.includes(p.type)) && num(x.price) ? num(x.price) : num(x.suggested_discounted_price) || num(x.price) || num(x.max_discounted_price); }

/** Os anúncios de uma promoção com a conta, um por linha. o: { …preparar, promo, viva? (como ela está agora: `aoVivo`) } → { promocao, dia, piso_pct, piso_rs, aliquota, itens } | null (não existe na última foto) */
function listar(o) {
  const f = ultimaFoto(o.CACHE_DIR), p = o.viva || (f && f.promocoes.find((x) => x && x.id === o.promo)); if (!p) return null;
  const B = preparar(o), itens = PROMO.umPorAnuncio(p.anuncios).filter((x) => x && ITEM.test(String(x.id))).map((x) => {
    const a = B.porId.get(x.id) || {}, preco = precoProposto(p, x), livre = PRECO_LIVRE.includes(p.type) && x.status === 'candidate';
    return { anuncio: x.id, titulo: a.titulo || null, foto: a.foto || null, skus: a.skus || [], estoque: Number.isInteger(a.estoque) ? a.estoque : null, tipo: MLM.TIPOS[a.tipo] || null, situacao: SITUACAO[x.status] || 'outra', preco_hoje: a.preco || null, preco_cheio: num(x.original_price), preco, livre,
      min: livre ? num(x.min_discounted_price) : null, max: livre ? teto(p, x) : null, ml_paga_pct: num(x.meli_percentage), ml_paga: livre ? null : PROMO.parteDoML(x), unidades: COM_UNIDADES.includes(p.type) ? faixaUn(x) : null, conta: preco ? B.conta(x.id, preco) : { ok: false, falta: ['o preço da oferta (o ML não sugeriu nenhum)'] } };
  });
  const ordem = { pode: 0, vai: 1, dentro: 2, outra: 3 };
  itens.sort((x, y) => ordem[x.situacao] - ordem[y.situacao] || (y.conta.ok - x.conta.ok) || (x.conta.ok ? y.conta.sobra_pct - x.conta.sobra_pct : 0) || (x.anuncio < y.anuncio ? -1 : 1));
  return { promocao: { id: p.id, tipo: p.type, nome: p.name || null, situacao: p.status || null, ate: typeof p.finish_date === 'string' ? diaSP(Date.parse(p.finish_date)) : null, quando: require('./ml-promocoes-proposta').quando(p, diaSP(o.agora == null ? Date.now() : o.agora)).diz }, dia: o.viva ? diaSP(Date.parse(p.lido_em)) : f.dia, lido_em: p.lido_em || f.lido_em || null, ao_vivo: !!o.viva, piso_pct: B.piso_pct, piso_rs: B.piso_rs, itens };
}
/** A conta de um anúncio num preço digitado. → a de `preparar().conta` */
const contaNoPreco = (o) => preparar(o).conta(o.anuncio, o.preco);

/** A lista pedida: "MLB1:359.9,MLB2:100" → [{ anuncio, preco }]; na oferta relâmpago, com as unidades reservadas: "MLB1:359.9:5" → [{ …, unidades }] | null (fora do formato, repetido, vazio ou mais de MAX_REVISAR) */
function lerPedido(t) {
  const l = String(t || '').split(',').map((x) => /^(MLB\d{5,15}):(\d{1,6}(?:\.\d{1,2})?)(?::([1-9]\d{0,5}))?$/.exec(x)); if (!l.length || l.length > MAX_REVISAR || l.some((m) => !m || !(+m[2] > 0))) return null;
  return new Set(l.map((m) => m[1])).size === l.length ? l.map((m) => Object.assign({ anuncio: m[1], preco: +m[2] }, m[3] ? { unidades: +m[3] } : {})) : null;
}
/* quem pergunta ao ML, ao vivo: só GET, com pausa e teto. → { pedir, n } */
function perguntador(o) {
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs == null ? PAUSA_MS : o.pausaMs }), c = { n: 0 };
  c.pedir = async (caminho) => { if (++c.n > TETO_CHAMADAS) throw new Error('passou de ' + TETO_CHAMADAS + ' consultas ao Mercado Livre'); const r = await get({ metodo: 'GET', url: API + caminho }); if (r.status !== 200 || !r.body || typeof r.body !== 'object') throw new Error('o Mercado Livre respondeu ' + (r.status == null ? 'fora do prazo' : r.status)); return r.body; };
  return c;
}
/* como cada anúncio está NESTA promoção agora → Map id → a linha do ML (quem não aparece na lista inteira não está nela). Sem `ids`, todos.
   O convite não para a procura na relâmpago: a linha de dentro, do mesmo anúncio, pode vir depois */
async function naPromocao(p, ids, pedir) {
  const agora = new Map(), quero = ids && new Set(ids), vistos = new Set(), achei = () => !!quero && agora.size === quero.size && (!COM_UNIDADES.includes(p.type) || [...agora.values()].every((x) => ['started', 'pending'].includes(x.status))); let depois = null, total = null;
  for (;;) {
    const pg = await pedir('/seller-promotions/promotions/' + encodeURIComponent(p.id) + '/items?promotion_type=' + encodeURIComponent(p.type) + '&app_version=v2&limit=50' + (depois ? '&search_after=' + encodeURIComponent(depois) : ''));
    if (!Array.isArray(pg.results)) throw new Error('o Mercado Livre não mandou os anúncios desta promoção');
    const antes = vistos.size; for (const x of pg.results) if (x && x.id) { vistos.add(PROMO.chaveLinha(x)); if (!quero || quero.has(x.id)) agora.set(x.id, agora.has(x.id) ? PROMO.maisDentro(agora.get(x.id), x) : x); }
    if (pg.paging && typeof pg.paging.total === 'number') total = pg.paging.total;
    const prox = pg.paging && typeof pg.paging.searchAfter === 'string' ? pg.paging.searchAfter : null;
    if (achei() || (total != null && vistos.size >= total)) break;
    /* a lista acabou antes do total que o ML disse, ou parou de andar: não se sabe, e não é "saiu da promoção" (Codex #1946) */
    if (vistos.size === antes || !prox || prox === depois) { if (total != null || (prox && pg.results.length)) throw new Error('o Mercado Livre mandou só ' + vistos.size + (total != null ? ' de ' + total : '') + ' anúncios desta promoção'); break; }
    depois = prox;
  }
  return agora;
}
const promocaoDaFoto = (o) => { const f = ultimaFoto(o.CACHE_DIR), p = f && f.promocoes.find((x) => x && x.id === o.promo); if (!p) throw new Error('esta promoção não está na última leitura'); return p; };
/** A promoção como está AGORA no Mercado Livre, na hora em que o dono abre. Só lê; guarda na foto de hoje, pra lista de promoções dizer o mesmo. o: { CACHE_DIR, promo, garantirTokenML, fetch, agora? } → a promoção, pro `viva` de `listar` */
const _lendo = new Map();   /* dois toques seguidos são uma leitura só */
function aoVivo(o) {
  const k = path.resolve(o.CACHE_DIR) + '|' + o.promo; if (_lendo.has(k)) return _lendo.get(k);
  const f = (async () => {
    const p = promocaoDaFoto(o), agora = o.agora == null ? Date.now() : o.agora, novo = { anuncios: [], lido_em: new Date(agora).toISOString() };   /* (o INÍCIO: o que ele enviar durante a leitura é mais novo) */
    novo.anuncios = [...(await naPromocao(p, null, perguntador(o).pedir)).values()].map(PROMO.item); novo.total_anuncios = novo.anuncios.length;
    try { PROMO.trocarPromocao(o.CACHE_DIR, diaSP(agora), p.id, novo); } catch (e) { console.error('[promoções ao vivo] não guardei:', e && e.message); }
    return Object.assign({}, p, novo);
  })().finally(() => _lendo.delete(k)); _lendo.set(k, f); return f;
}
/** Como estão agora. o: { CACHE_DIR, promo, itens: [ids], garantirTokenML, fetch } → Map */
async function estadoNaPromocao(o) { return naPromocao(promocaoDaFoto(o), o.itens, perguntador(o).pedir); }
/** A revisão de TIRAR da promoção: quem está dentro agora, e pra que preço volta. → o formato de `revisar`, sem a conta */
async function revisarSaida(o) {
  const p = promocaoDaFoto(o), c = perguntador(o), agora = await naPromocao(p, o.itens, c.pedir), foto = ANUNCIOS.estado(o.CACHE_DIR).foto, porId = new Map((foto ? foto.anuncios : []).map((a) => [a.id, a]));
  return { promocao: { id: p.id, tipo: p.type, nome: p.name || null }, conferido_em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), consultas: c.n, itens: o.itens.map((id) => { const x = agora.get(id), a = porId.get(id) || {}, dentro = x && ['started', 'pending'].includes(x.status);
    return { anuncio: id, titulo: a.titulo || null, foto: a.foto || null, preco_hoje: x ? num(x.price) : null, preco: x ? num(x.original_price) : null, conta: null, esta: x ? x.status : null, oferta: (x && x.offer_id) || null, impede: dentro ? [] : ['não está dentro desta promoção agora'], avisos: dentro ? ['sai da promoção e volta pro preço cheio; pra entrar de novo, só se o ML ainda convidar'] : [] }; }) };
}
/* a tarifa exata de um anúncio num preço, perguntada agora, em `vivas` (o formato de `preparar().conta`) */
async function tarifasVivas(B, a, preco, pedir, vivas) {
  for (const l of a.flex === true && a.logistica !== 'self_service' ? [a.logistica, 'self_service'] : [a.logistica]) {
    const k = ANUNCIOS.chaveTarifa(Object.assign({}, a, { preco }), l), c = MLM.consultaDaTarifa({ site: B.foto.site, categoria: a.categoria, tipo: a.tipo, preco, logistica: l }); if (!c || k in vivas) continue;
    const t = await pedir(c.caminho + '?' + c.consulta); vivas[k] = (Array.isArray(t) ? t.find((y) => y && y.listing_type_id === a.tipo) : t) || null;
  }
  return vivas;
}
/** A revisão, ao vivo. o: { …preparar, promo, itens, garantirTokenML, fetch, dorme?, pausaMs? } → { promocao, conferido_em, itens: [{ anuncio, preco_hoje, preco, conta, impede: [], avisos: [] }] } */
async function revisar(o) {
  if (!ANUNCIOS.autorizada(o.empresa)) throw new Error('a leitura dos anúncios ainda não está liberada pra esta empresa');
  const p = promocaoDaFoto(o), B = preparar(o), c1 = perguntador(o), pedir = c1.pedir;
  const agora = await naPromocao(p, o.itens.map((x) => x.anuncio), pedir);
  const vivas = {}, itens = [], velha = B.foto && !((o.agora == null ? Date.now() : o.agora) - Date.parse(B.foto.lido_em) <= VELHA_MS);   /* o SKU, a entrega e o peso saem dela */
  for (const q of o.itens) {
    const x = agora.get(q.anuncio), a = B.porId.get(q.anuncio), impede = [], avisos = [];
    const cheio = x && num(x.original_price), min = x && num(x.min_discounted_price), max = x && num(x.max_discounted_price), R = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
    if (!x) impede.push('não está mais nesta promoção'); else if (x.status !== 'candidate') impede.push(x.status === 'started' ? 'já está dentro' : x.status === 'pending' ? 'já vai entrar' : 'o ML não deixa entrar agora');
    else if (!PRECO_LIVRE.includes(p.type)) { if (num(x.price) !== q.preco) impede.push('o preço desta promoção é o ML que manda' + (num(x.price) ? ': ' + R(x.price) : '')); }
    else { if (min && q.preco < min) impede.push('o ML não aceita abaixo de ' + R(min)); if (max && q.preco > max) impede.push('o ML não aceita acima de ' + R(max)); if (cheio && q.preco >= cheio) impede.push('não é desconto: o preço cheio é ' + R(cheio)); }
    if (COM_UNIDADES.includes(p.type) && x && x.status === 'candidate') { const u = faixaUn(x), un = q.unidades; if (!Number.isInteger(un)) impede.push('falta dizer quantas unidades reservar'); else if (!u.min && !u.max) impede.push('o ML não disse quantas unidades aceita'); else if (u.min && un < u.min) impede.push('o ML pede pelo menos ' + u.min + (u.min === 1 ? ' unidade' : ' unidades')); else if (u.max && un > u.max) impede.push('o ML aceita no máximo ' + u.max + (u.max === 1 ? ' unidade' : ' unidades')); }
    /* a tarifa exata neste preço, e a do Flex onde ele também entrega assim */
    if (a) await tarifasVivas(B, a, q.preco, pedir, vivas);
    const conta = B.conta(q.anuncio, q.preco, vivas);
    if (!conta.ok) impede.push('sem conta: falta ' + conta.falta.join(', ')); else {
      if (conta.situacao === 'prejuizo') impede.push('dá prejuízo'); else if (conta.situacao === 'abaixo' && !q.abaixo_ok) impede.push('fica abaixo da sua margem mínima');
      /* o clique na proposta (lib/ml-promocoes-proposta) nunca entra no prejuízo, em entrega nenhuma; o anúncio novo pode ficar abaixo da mínima */
      if (q.flex_barra && conta.situacao !== 'prejuizo' && (conta.flex_sem_conta || (conta.flex && conta.flex.de < 0))) impede.push(conta.flex_sem_conta ? 'não sei quanto sobra pelo Flex' : 'pelo Flex dá prejuízo de até ' + R(-conta.flex.de));
      if (conta.flex && conta.flex.de < 0) avisos.push('pelo Flex pode dar prejuízo (' + R(conta.flex.de) + ')'); if (conta.flex_sem_conta) avisos.push('a venda pelo Flex está sem conta');
    }
    if (velha) impede.push('a leitura dos anúncios é antiga (' + String(B.foto.dia || '?').split('-').reverse().slice(0, 2).join('/') + '): clique em Ler agora, na aba Margem');
    if (B.piso_pct == null) impede.push('falta você preencher a margem mínima, na aba Margem');
    if (a && a.preco && q.preco > a.preco) avisos.push('é mais caro que o preço de hoje');
    const parte = x && PROMO.parteDoML(x); if (parte) avisos.push('o ML paga ' + R(parte.rs) + ' dos ' + R(parte.desconto) + ' do desconto, fora desta conta');
    itens.push({ anuncio: q.anuncio, titulo: a ? a.titulo : null, foto: a ? a.foto : null, preco_hoje: a ? a.preco : null, preco: q.preco, unidades: q.unidades || null, conta, esta: x ? x.status : null, oferta: (x && x.offer_id) || null, preco_la: x ? num(x.price) : null, teto: x ? teto(p, x) : null, impede, avisos, ...(q.abaixo_ok ? { abaixo_ok: true } : {}), ...(q.flex_barra ? { flex_barra: true } : {}) });
  }
  return { promocao: { id: p.id, tipo: p.type, nome: p.name || null }, conferido_em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), consultas: c1.n, itens };
}

module.exports = { perguntador, tarifasVivas, VELHA_MS, preparar, listar, aoVivo, contaNoPreco, revisar, revisarSaida, estadoNaPromocao, ultimaFoto, lerPedido, tarifaNoPreco, precoProposto, PRECO_LIVRE, COM_UNIDADES, MAX_REVISAR };
