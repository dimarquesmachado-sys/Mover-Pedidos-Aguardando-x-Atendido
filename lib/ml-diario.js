'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-diario.js — O DIÁRIO DE CADA ANÚNCIO DO MERCADO LIVRE: visitas, vendas, preço e lucro, dia por dia (27/12/2026; docs/NORTE-INDICADORES-ML.md).

   O dono: "vender a 77,90 … ou vender a 99,90 … qual será q o cliente tende a comprar mais?" · "Sim, cruzar visitar de cada anúncio é importante também. salvar histórico de preços,
   vendas, campanhas, ads, tudo" · "todo dia tem q ter relatório, análise". O histórico de vendas guarda o SKU: dois anúncios do mesmo produto (Clássico e Premium, com preços
   diferentes) se misturavam. Aqui a venda é do ANÚNCIO.

   O QUE LÊ (só GET, na API oficial, com o token da empresa; o ritmo é o de lib/ads-coleta › transporteML):
     /items/{id}/visits/time_window?last=N&unit=day    as visitas de cada dia. O dia sem visita não vem na lista: dentro da janela pedida, é zero. O ML guarda 150 dias
                                                       e fecha o número em até 48 horas: os últimos dias são relidos, e a conta só usa até FECHA_DIAS atrás
     /orders/search                                    as vendas, em janelas (e as antigas que mudaram desde a última leitura: a cancelada depois); guarda SÓ o anúncio, o SKU, a quantidade, o preço de cada um e o número da venda. Nada do comprador
   O LUCRO é o do histórico de vendas da empresa (o do dashboard: tarifa, frete e imposto daquela venda), casado pelo número da venda ou do pacote + SKU. Não é recalculado
   aqui. Venda sem par, ou cuja conta não se separa entre dois anúncios, fica SEM lucro, e isso é dito — nunca vira zero.
   O preço de cada dia é o da foto dos anúncios (lib/ml-anuncios-leitura, desde 25/12/2026); antes dela, o mais vendido do dia. As promoções e o Ads vêm das fotos deles.

   <CACHE>/agentes-preco/diario-ml/visitas.json = { itens: { MLB…: { ate, dias: { 'AAAA-MM-DD': n } } } }
                                   vendas/AAAA-MM-DD.json = { dia, lido_em, vendas: [{ i, s, q, p, o: [venda, pacote], c? (cancelada) }] }
                                   estado.json = { vendas_ate }
                                   lucros.json = { feito_em, de, ate, dias: { dia: { MLB…: { lucro, un } } } }
   Parou no meio: o que veio fica, `_tentativa.json` diz o erro, e a próxima leitura continua de onde parou.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { transporteML } = require('./ads-coleta');

const API = 'https://api.mercadolibre.com', PASTA = path.join('agentes-preco', 'diario-ml');
const VISITAS_DIAS = 150, VENDAS_DIAS = 90, RELER = 8, RELER_SEM = 30, FECHA_DIAS = 2, JANELA = 5, TETO = 600, RETENCAO_DIAS = 1100;
const CEDO_DIAS = 7, CEDO_VENDAS = 15, ANTES_MAX = 28, DIAS_NA_TELA = 14, POUCA_VISITA = 1, VISTO = 100;
const DIA = /^\d{4}-\d{2}-\d{2}$/, ITEM = /^MLB\d{5,15}$/;
const diaSP = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const instante = (ms) => new Date(ms - 3 * 36e5).toISOString().slice(0, 23) + '-03:00';
const cent = (v) => Math.round(v * 100) / 100, sku = (s) => String(s == null ? '' : s).trim().toUpperCase();
const lerJson = (a) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return null; } };
function gravar(arq, x) { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq + '.tmp', JSON.stringify(x)); fs.renameSync(arq + '.tmp', arq); }
const dirDe = (cache) => path.join(cache, PASTA), arqVenda = (cache, d) => path.join(dirDe(cache), 'vendas', d + '.json');
const diasDeVenda = (cache) => { try { return fs.readdirSync(path.join(dirDe(cache), 'vendas')).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)).sort(); } catch (e) { return []; } };
const visitasDe = (cache) => { const v = lerJson(path.join(dirDe(cache), 'visitas.json')); return v && v.itens && typeof v.itens === 'object' ? v.itens : {}; };

/* a resposta das visitas → { de, ate, dias } | null. Os dias da janela que o ML não listou são zero */
function lerVisitas(corpo, hoje) {
  const d = (x) => { const s = String(x || '').slice(0, 10); return DIA.test(s) ? s : null; }, de = d(corpo && corpo.date_from), ate = d(corpo && corpo.date_to);
  if (!de || !ate || de > ate || !Array.isArray(corpo.results)) return null;
  const dias = {}; for (let x = mais(de, 1); x <= ate && x < hoje; x = mais(x, 1)) dias[x] = 0;   /* (o 1º dia pode vir pela metade; hoje ainda não acabou) */
  for (const r of corpo.results) { const k = d(r && r.date); if (!k || !Number.isInteger(r.total) || r.total < 0) return null; if (k in dias) dias[k] = r.total; }
  return { de, ate, dias };
}
/* um pedido do ML → as linhas que interessam, sem nada do comprador */
function linhasDoPedido(v) {
  if (!v || v.id == null || !['paid', 'cancelled'].includes(v.status)) return [];
  return (Array.isArray(v.order_items) ? v.order_items : []).filter((x) => x && x.item && ITEM.test(String(x.item.id)) && x.quantity > 0 && x.unit_price > 0).map((x) => Object.assign({ i: x.item.id, s: sku(x.item.seller_sku || x.item.seller_custom_field) || null, q: x.quantity, p: x.unit_price, o: [String(v.id)].concat(v.pack_id ? [String(v.pack_id)] : []) }, v.status === 'cancelled' ? { c: 1 } : {}));
}

const _rodando = new Set(), rodando = (cache) => _rodando.has(path.resolve(cache));
/* pra tela: a leitura dos anúncios vem antes, e o diário e o relatório saem no fim dela */
const lendo = (cache) => rodando(cache) || require('./ml-anuncios-leitura').rodando(cache);
/** Lê o que falta. o: { empresa, CACHE_DIR, anuncios: ['MLB…'], garantirTokenML, fetch, dorme?, pausaMs?, agora?, historico(de, ate) → { ok, linhas } } → o texto da etapa. Lança se parou no meio. */
async function ler(o) {
  if (rodando(o.CACHE_DIR)) throw new Error('já está lendo');
  const agora = typeof o.agora === 'number' ? o.agora : Date.now(), hoje = diaSP(agora), dir = dirDe(o.CACHE_DIR), get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs }), chave = path.resolve(o.CACHE_DIR);
  const marcar = (erro) => gravar(path.join(dir, '_tentativa.json'), { inicio: new Date(agora).toISOString(), erro }); let n = 0;
  const pedir = async (caminho) => { if (++n > TETO) throw new Error('passou de ' + TETO + ' chamadas'); const r = await get({ metodo: 'GET', url: API + caminho }); if (r.status === 200 && r.body && typeof r.body === 'object') return r.body; if ([400, 404].includes(r.status) && caminho.startsWith('/items/')) return null; throw new Error('GET ' + caminho.split('?')[0].replace(/\d{5,}/, '…') + ' respondeu ' + (r.status == null ? 'sem resposta' : r.status)); };
  _rodando.add(chave);
  try {
    marcar(null);
    const uid = String((await pedir('/users/me')).id); if (!/^\d+$/.test(uid)) throw new Error('o ML não disse de quem é a conta');
    /* as vendas primeiro: são poucas chamadas, e é delas que sai o preço antigo */
    const feitos = diasDeVenda(o.CACHE_DIR), ontem = mais(hoje, -1); let vendas = 0, de = feitos.length ? mais(feitos[feitos.length - 1], 1 - RELER) : mais(hoje, -VENDAS_DIAS); if (de > ontem) de = ontem;
    /* todas as páginas de um intervalo de tempo. O ML só entrega 1.000 por consulta: passou, divide ao meio */
    const varrer = async (campo, x, y, cada) => {
      const base = '/orders/search?seller=' + uid + '&order.' + campo + '.from=' + encodeURIComponent(instante(x)) + '&order.' + campo + '.to=' + encodeURIComponent(instante(y)) + '&sort=date_asc&limit=50';
      for (let off = 0, total = 1; off < total; off += 50) {
        const r = await pedir(base + '&offset=' + off); total = r.paging && typeof r.paging.total === 'number' ? r.paging.total : NaN; if (!(total >= 0) || !Array.isArray(r.results)) throw new Error('a lista de vendas veio sem o total');
        /* filtro que o ML não reconhece é ignorado em silêncio, e viriam todas as vendas da conta */
        if (campo === 'date_last_updated' && r.results.some((v) => { const t = Date.parse(v && (v.date_last_updated || v.last_updated)); return !Number.isFinite(t) || t < x - 864e5 || t > y + 864e5; })) throw new Error('o filtro por atualização não valeu');
        if (total > 1000) { if (y - x < 36e5) throw new Error('mais de 1.000 vendas em uma hora (' + instante(x).slice(0, 13) + 'h)'); const m = x + Math.floor((y - x) / 2); await varrer(campo, x, m, cada); await varrer(campo, m + 1, y, cada); return; }
        if (!r.results.length && off < total) throw new Error('a lista de vendas parou em ' + off + ' de ' + total);
        for (const v of r.results) if (v && v.id != null) cada(v);
      }
    };
    const diaDaVenda = (v) => { const d = Date.parse(v.date_created); return Number.isFinite(d) ? diaSP(d) : null; };
    /* a venda antiga que mudou desde a última leitura (cancelada semanas depois): troca a linha dela no dia em que ela foi feita (Codex #2153) */
    const est = lerJson(path.join(dir, 'estado.json')), desde = est && Date.parse(est.vendas_ate), mudou = new Map();
    let semMudadas = '';
    if (Number.isFinite(desde)) try { await varrer('date_last_updated', desde - 36e5, agora, (v) => { const k = diaDaVenda(v); if (!k || k >= de || !feitos.includes(k)) return; const m = mudou.get(k) || new Map(); m.set(String(v.id), linhasDoPedido(v)); mudou.set(k, m); }); }
    catch (e) { mudou.clear(); semMudadas = String((e && e.message) || e).slice(0, 100); const mes = mais(hoje, -RELER_SEM); if (mes < de && mes >= feitos[0]) de = mes; }   /* sem saber quais mudaram, relê o último mês inteiro */
    for (const [d, m] of mudou) { const f = lerJson(arqVenda(o.CACHE_DIR, d)); if (!f || !Array.isArray(f.vendas)) continue; gravar(arqVenda(o.CACHE_DIR, d), Object.assign(f, { vendas: f.vendas.filter((v) => !m.has(v.o[0])).concat([...m.values()].flat()) })); }
    for (let a = de; a <= ontem; a = mais(a, JANELA)) {
      const b = [mais(a, JANELA - 1), ontem].sort()[0], porDia = {}; for (let d = a; d <= b; d = mais(d, 1)) porDia[d] = new Map();
      await varrer('date_created', Date.parse(a + 'T00:00:00-03:00'), Date.parse(b + 'T23:59:59.999-03:00'), (v) => { const k = diaDaVenda(v); if (porDia[k]) porDia[k].set(String(v.id), linhasDoPedido(v)); });
      for (const d of Object.keys(porDia)) { const l = [...porDia[d].values()].flat(); vendas += l.length; gravar(arqVenda(o.CACHE_DIR, d), { dia: d, lido_em: new Date(agora).toISOString(), vendas: l }); }
    }
    if (!semMudadas) gravar(path.join(dir, 'estado.json'), { vendas_ate: new Date(agora).toISOString() });   /* falhou: a próxima pergunta desde a última que deu certo (Codex #2153) */
    /* o lucro logo depois das vendas: as visitas podem parar no teto (Codex #2153). O histórico fora do ar não impede as visitas: o erro é dito no fim */
    let l = { com: 0, total: 0 }, semLucro = null; try { l = await casarLucro(o, hoje); } catch (e) { semLucro = e; }
    /* as visitas: quem nunca foi lido pede os 150 dias que o ML guarda */
    const itens = visitasDe(o.CACHE_DIR); let lidos = 0, sem = 0, faltam = 0;
    const guardar = () => gravar(path.join(dir, 'visitas.json'), { itens });
    try {
      for (const id of [...new Set(o.anuncios)].filter((x) => ITEM.test(String(x))).sort((a, b) => ((itens[a] || {}).ate || '').localeCompare((itens[b] || {}).ate || ''))) {
        if (n >= TETO) { faltam++; continue; }   /* o resto na próxima: ela começa por quem ficou */
        const t = itens[id], last = t && t.ate ? Math.min(VISITAS_DIAS, Math.max(0, entre(t.ate, hoje)) + RELER) : VISITAS_DIAS, v = lerVisitas(await pedir('/items/' + id + '/visits/time_window?last=' + last + '&unit=day'), hoje);
        if (!v) { sem++; continue; } itens[id] = { ate: hoje, dias: Object.assign({}, t && t.dias, v.dias) }; lidos++;
      }
    } finally { const corte = mais(hoje, -RETENCAO_DIAS); for (const t of Object.values(itens)) for (const d of Object.keys(t.dias)) if (d < corte) delete t.dias[d]; if (lidos) guardar(); }
    if (semLucro) throw semLucro;
    const corte = mais(hoje, -RETENCAO_DIAS); for (const d of diasDeVenda(o.CACHE_DIR)) if (d < corte) fs.unlinkSync(arqVenda(o.CACHE_DIR, d));
    return hoje + ': ' + vendas + ' venda(s) desde ' + de + ', visitas de ' + lidos + ' anúncio(s)' + (sem ? ' (' + sem + ' sem resposta)' : '') + (faltam ? ' (' + faltam + ' ficaram pra próxima)' : '') + (semMudadas ? ' (as vendas que mudaram: ' + semMudadas + ')' : '') + ', lucro de ' + l.com + ' de ' + l.total + ' unidade(s) · ' + n + ' chamada(s)';
  } catch (e) { try { marcar(String((e && e.message) || e).slice(0, 300)); } catch (e2) { /* o disco recusou: o erro de cima é o que conta */ } throw e; }
  finally { _rodando.delete(chave); }
}

/* o lucro de cada venda, do histórico da empresa. Refeito inteiro a cada leitura: a tarifa e o frete reais entram dias depois, e o histórico se corrige */
async function casarLucro(o, hoje) {
  const dias = diasDeVenda(o.CACHE_DIR).filter((d) => d >= mais(hoje, -364)); if (!dias.length) return { com: 0, total: 0 };
  const h = await o.historico(dias[0], hoje); if (!h || !h.ok) throw new Error('o histórico de vendas não respondeu (' + ((h && h.erro) || 'sem resposta') + '): o lucro ficou o da última leitura');
  const linhas = new Map(); for (const l of h.linhas) { if (!l || l.canal !== 'ml' || !l.numero_loja) continue; const k = String(l.numero_loja).trim() + '|' + sku(l.sku), t = linhas.get(k) || { q: 0, m: 0, ok: true }; t.q += Number(l.quantidade) || 0; if (l.margem == null || !Number.isFinite(Number(l.margem))) t.ok = false; else t.m += Number(l.margem); linhas.set(k, t); }
  /* as unidades do ML em cada linha do histórico: a do pacote pode juntar vendas de anúncios diferentes */
  const vendas = [], usa = new Map(); for (const d of dias) for (const v of (lerJson(arqVenda(o.CACHE_DIR, d)) || {}).vendas || []) { if (v.c) continue; const k = v.o.map((x) => x + '|' + (v.s || '')).find((x) => linhas.has(x)) || null; vendas.push([d, v, k]); if (k) { const u = usa.get(k) || { q: 0, i: new Set() }; u.q += v.q; u.i.add(v.i); usa.set(k, u); } }
  const saida = {}; let com = 0, total = 0;
  for (const [d, v, k] of vendas) { total += v.q; const t = k && linhas.get(k), u = k && usa.get(k); if (!t || !t.ok || u.q !== t.q || u.i.size > 1) continue; const x = (saida[d] = saida[d] || {})[v.i] = (saida[d][v.i] || { lucro: 0, un: 0 }); x.lucro = cent(x.lucro + t.m * v.q / t.q); x.un += v.q; com += v.q; }
  gravar(path.join(dirDe(o.CACHE_DIR), 'lucros.json'), { feito_em: new Date(typeof o.agora === 'number' ? o.agora : Date.now()).toISOString(), de: dias[0], ate: hoje, dias: saida });
  return { com, total };
}

/* ── a conta ── */
const zero = () => ({ dias: 0, dias_visita: 0, visitas: 0, un: 0, valor: 0, canceladas: 0, lucro: 0, un_lucro: 0 });
function somar(t, x) { t.dias++; if (x.visitas != null) { t.dias_visita++; t.visitas += x.visitas; } t.un += x.un; t.valor = cent(t.valor + x.valor); t.canceladas += x.canceladas; t.lucro = cent(t.lucro + x.lucro); t.un_lucro += x.un_lucro; return t; }
/* de cada 100 visitas, quantas unidades; e por dia. Sem todos os dias de visita, não há conversão; sem o lucro de alguma venda, `lucro_dia` é null */
function fechar(t) { const v = t.dias > 0 && t.dias_visita === t.dias; return Object.assign(t, { visitas: v ? t.visitas : null, visitas_dia: v ? cent(t.visitas / t.dias) : null, un_dia: t.dias ? cent(t.un / t.dias) : null, conversao: v && t.visitas > 0 ? cent(t.un / t.visitas * 100) : null, lucro_dia: t.dias && t.un_lucro === t.un ? cent(t.lucro / t.dias) : null, sem_lucro: t.un - t.un_lucro }); }

/* cada arquivo lido UMA vez por conta: o relatório passa por todos os anúncios e por 7 dias, e reler a foto de 90 dias pra cada um travava o servidor por segundos
   (Codex #2158). Da foto dos anúncios fica só o preço de cada um */
function memoria(cache) {
  const g = new Map(), uma = (k, f) => { if (!g.has(k)) g.set(k, f()); return g.get(k); };
  return { vendas: (d) => uma('v' + d, () => (lerJson(arqVenda(cache, d)) || {}).vendas || []), lucros: () => uma('l', () => (lerJson(path.join(dirDe(cache), 'lucros.json')) || {}).dias || {}), visitas: () => uma('i', () => visitasDe(cache)),
    precos: (d) => uma('p' + d, () => { const f = lerJson(path.join(cache, require('./ml-anuncios-leitura').PASTA, d + '.json')); return new Map((f && Array.isArray(f.anuncios) ? f.anuncios : []).filter((x) => x && x.preco > 0).map((x) => [x.id, x.preco])); }) };
}
/* os dias de um período, por anúncio: { MLB: { dia: { visitas | null, un, valor, canceladas, lucro, un_lucro, precos } } } — só os dias em que as vendas foram lidas */
function carregar(cache, de, ate, mem) {
  const M = mem || memoria(cache), lidos = diasDeVenda(cache).filter((d) => d >= de && d <= ate), lucros = M.lucros(), itens = M.visitas(), porAnuncio = new Map();
  for (const d of lidos) for (const v of M.vendas(d)) {
    const a = porAnuncio.get(v.i) || new Map(), x = a.get(d) || { un: 0, valor: 0, canceladas: 0, precos: {} }; if (v.c) x.canceladas += v.q; else { x.un += v.q; x.valor = cent(x.valor + v.q * v.p); x.precos[v.p] = (x.precos[v.p] || 0) + v.q; } a.set(d, x); porAnuncio.set(v.i, a);
  }
  const dia = (id, d) => { const x = (porAnuncio.get(id) || new Map()).get(d) || { un: 0, valor: 0, canceladas: 0, precos: {} }, v = itens[id] && itens[id].dias[d], l = (lucros[d] || {})[id]; return { dia: d, visitas: Number.isInteger(v) ? v : null, un: x.un, valor: x.valor, canceladas: x.canceladas, lucro: l ? l.lucro : 0, un_lucro: l ? l.un : 0, precos: x.precos }; };
  const visitas = (id, d) => { const v = itens[id] && itens[id].dias[d]; return Number.isInteger(v) ? v : null; };
  return { lidos, dia, visitas, ids: [...porAnuncio.keys()] };
}

/* o que os números dizem do anúncio, antes de culpar o preço */
function diagnostico(t) {
  if (t.visitas == null) return { nivel: 'nd', texto: 'faltam dias de visita' };
  if (t.visitas_dia < POUCA_VISITA) return { nivel: 'atencao', texto: 'quase ninguém vê' + (t.un ? '' : ': mexer no preço não resolve') };
  if (!t.un) return t.visitas >= VISTO ? { nivel: 'ruim', texto: 'é visto e não vende: preço, foto ou frete' } : { nivel: 'nd', texto: 'sem venda, com poucas visitas ainda' };
  return { nivel: 'bom', texto: '' };
}

/** A lista. o: { CACHE_DIR, dias, agora? } → { dia | null, de, ate, dias, tentativa, rodando, itens: [{ anuncio, titulo, foto, sku, tipo, logistica, preco, estoque, agora, antes | null, diz }] } — `antes`: o mesmo tanto de dias, logo antes */
function montar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, ate = mais(diaSP(agora), -FECHA_DIAS), de = mais(ate, 1 - o.dias), deAntes = mais(de, -o.dias), D = carregar(o.CACHE_DIR, deAntes, ate), f = require('./ml-anuncios-leitura').estado(o.CACHE_DIR).foto, t = lerJson(path.join(dirDe(o.CACHE_DIR), '_tentativa.json'));
  const la = D.lidos.filter((d) => d >= de), ca = D.lidos.filter((d) => d < de), base = { de, ate, dias: o.dias, lidos: la.length, tentativa: t, rodando: lendo(o.CACHE_DIR), itens: [] }; if (!la.length || !f) return base;
  const junta = (id, dias) => fechar(dias.reduce((s, d) => somar(s, D.dia(id, d)), zero()));
  base.itens = f.anuncios.map((a) => { const x = junta(a.id, la), antes = ca.length === o.dias && la.length === o.dias ? junta(a.id, ca) : null; return { anuncio: a.id, titulo: a.titulo || null, foto: a.foto || null, sku: a.skus.join(', ') || null, tipo: require('./ml-margem-no-preco').TIPOS[a.tipo] || null, preco: a.preco, estoque: Number.isInteger(a.estoque) ? a.estoque : null, agora: x, antes, diz: diagnostico(x) }; });
  return base;
}

/* o preço de cada dia conhecido: o da foto dos anúncios; sem ela, o mais vendido do dia (empate: o maior) */
function precos(cache, id, dias, dia, mem) {
  const M = mem || memoria(cache), l = [];
  for (const d of dias) { const p = M.precos(d).get(id); if (p > 0) { l.push({ dia: d, preco: p, foto: true }); continue; } const v = Object.entries(dia(d).precos).sort((p, q) => q[1] - p[1] || q[0] - p[0])[0]; if (v) l.push({ dia: d, preco: Number(v[0]), foto: false }); }
  /* um dia só fora do lugar, visto pela venda (o preço de atacado, um cupom), não é mudança de preço */
  return l.filter((x, i) => x.foto || !(i > 0 && i < l.length - 1 && l[i - 1].preco === l[i + 1].preco && x.preco !== l[i - 1].preco));
}
/** As fases de preço: do 1º dia em que se viu aquele preço até a véspera do seguinte → [{ de, ate, preco, …totais }] */
function fases(cache, id, dias, dia, mem) {
  const l = []; for (const p of precos(cache, id, dias, dia, mem)) { const u = l[l.length - 1]; if (!u || u.preco !== p.preco) l.push({ de: p.dia, preco: p.preco }); }
  return l.map((f, i) => { const ate = l[i + 1] ? mais(l[i + 1].de, -1) : dias[dias.length - 1]; return Object.assign({}, f, { ate }, fechar(dias.filter((d) => d >= f.de && d <= ate).reduce((s, d) => somar(s, dia(d)), zero()))); });
}
/* quanto as vendas por dia de `b` fogem das de `a`, em desvios (contagem de Poisson): 1,64 = 90% de certeza, 2,58 = 99% */
function difere(a, b) { const v = (a.un + b.un) / (a.dias + b.dias) * (1 / a.dias + 1 / b.dias); return v > 0 ? (b.un / b.dias - a.un / a.dias) / Math.sqrt(v) : 0; }
/* a última mudança valeu a pena? `a`: antes · `b`: depois. A diferença de vendas por dia só conta se for maior do que o acaso explica (90% de certeza, contagem de Poisson) */
function veredito(a, b) {
  if (!a || !b) return null; if (a.dias < CEDO_DIAS || b.dias < CEDO_DIAS || a.un + b.un < CEDO_VENDAS) return { nivel: 'nd', resultado: 'cedo', texto: 'Ainda é cedo: precisa de ' + CEDO_DIAS + ' dias de cada lado e ' + CEDO_VENDAS + ' vendas somadas.' };
  const ra = a.un / a.dias, rb = b.un / b.dias, z = difere(a, b), vende = Math.abs(z) < 1.64 ? 0 : z > 0 ? 1 : -1, l = a.lucro_dia == null || b.lucro_dia == null ? null : cent(b.lucro_dia - a.lucro_dia);
  const num = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }), rs = (v) => 'R$\u00a0' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), V = vende > 0 ? 'Vende mais' : 'Vende menos', visita = a.visitas_dia > 0 && b.visitas_dia != null ? b.visitas_dia / a.visitas_dia : null;
    /* os números que foram comparados vão junto: o "antes" para nos 28 dias finais do preço anterior */
  const conta = ' Nos ' + a.dias + ' dias antes: ' + num(ra) + ' por dia' + (a.lucro_dia == null ? '' : ' e ' + rs(a.lucro_dia) + ' de lucro') + '. Nos ' + b.dias + ' dias agora: ' + num(rb) + (b.lucro_dia == null ? '' : ' e ' + rs(b.lucro_dia)) + '.';
  return { nivel: l == null || vende === 0 ? 'nd' : l > 0 ? 'bom' : 'atencao', resultado: vende === 0 ? 'parecido' : vende > 0 ? 'mais' : 'menos', texto: (vende === 0 ? 'Vende parecido, e a diferença pode ser acaso: ainda não dá pra dizer qual preço ganhou' : V + (l == null ? '; falta o lucro de alguma venda pra comparar' : l === 0 ? ', com o mesmo lucro por dia' : l > 0 ? ', e o lucro por dia subiu' : ', e o lucro por dia caiu')) + '.' + conta + (visita != null && (visita >= 1.3 || visita <= 0.7) ? ' As visitas também mudaram: não foi só o preço.' : '') };
}

/** As fases de preço de um anúncio e o que a última mudança deu: { fases, veredito | null }. O "antes" são os últimos 28 dias do preço anterior, pra não comparar com uma época distante */
function compararPreco(cache, id, lidos, dia, mem) {
  const F = fases(cache, id, lidos, dia, mem), u = F.length, antes = u > 1 ? F[u - 2] : null, corte = antes && mais(antes.ate, 1 - ANTES_MAX);
  const a = antes && (antes.de >= corte ? antes : fechar(lidos.filter((d) => d >= corte && d <= antes.ate).reduce((s, d) => somar(s, dia(d)), zero())));
  return { fases: F, veredito: veredito(a, F[u - 1]) };
}
/** Um anúncio de perto. o: { CACHE_DIR, anuncio, agora?, dias? (90) } → { anuncio, de, ate, fases, veredito, dias: [{ dia, visitas, un, preco | null, lucro | null, ads | null, promocoes }] } | null */
function detalhe(o) {
  if (!ITEM.test(String(o.anuncio))) return null; const agora = o.agora == null ? Date.now() : o.agora, ate = mais(diaSP(agora), -FECHA_DIAS), D = carregar(o.CACHE_DIR, mais(ate, 1 - (o.dias || 90)), ate); if (!D.lidos.length) return null;
  const dia = (d) => D.dia(o.anuncio, d), { fases: F, veredito: V } = compararPreco(o.CACHE_DIR, o.anuncio, D.lidos, dia), sabidos = new Map(precos(o.CACHE_DIR, o.anuncio, D.lidos, dia).map((p) => [p.dia, p.preco]));
  const ADS = require('./ads-coleta').PASTA, PROMO = require('./ml-promocoes-leitura'), mapa = ((lerJson(path.join(o.CACHE_DIR, ADS, 'mapa-grupos.json')) || {}).itens) || {}, grupos = ((mapa[o.anuncio] || {}).grupos || []), sozinho = grupos.length > 0 && !Object.entries(mapa).some(([k, v]) => k !== o.anuncio && v && (v.grupos || []).some((g) => grupos.includes(g)));
  const gasto = (d) => { if (!sozinho) return null; const f = lerJson(path.join(o.CACHE_DIR, ADS, d + '.json')); if (!f || !Array.isArray(f.grupos)) return null; const l = f.grupos.filter((g) => g && grupos.includes(String(g.ad_group_id))); return l.some((g) => !g.metricas || typeof g.metricas.cost !== 'number') ? null : cent(l.reduce((s, g) => s + g.metricas.cost, 0)); };
  const promos = (d) => { const f = lerJson(path.join(o.CACHE_DIR, PROMO.PASTA, d + '.json')); return f && Array.isArray(f.promocoes) ? f.promocoes.filter((p) => p && PROMO.umPorAnuncio(p.anuncios).some((x) => x && x.id === o.anuncio && x.status === 'started')).map((p) => p.name || require('./agentes-painel').TIPOS[p.type] || p.type) : null; };
  return { anuncio: o.anuncio, de: D.lidos[0], ate, fases: F.slice().reverse(), veredito: V, dias: D.lidos.slice(-DIAS_NA_TELA).reverse().map((d) => { const x = dia(d); return { dia: d, visitas: x.visitas, un: x.un, canceladas: x.canceladas, preco: sabidos.get(d) || null, lucro: x.un === x.un_lucro ? x.lucro : null, ads: gasto(d), promocoes: promos(d) }; }) };
}

module.exports = { ler, montar, detalhe, rodando, lendo, lerVisitas, linhasDoPedido, casarLucro, fases, veredito, diagnostico, fechar, zero, memoria, carregar, difere, compararPreco, mais, diaSP, PASTA, FECHA_DIAS, CEDO_DIAS, CEDO_VENDAS };
