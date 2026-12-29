'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PROMOÇÕES DO MERCADO LIVRE — A FOTO DE CADA DIA (23/12/2026). O dono: "veja aí tb a central de promoções do MLivre. pq aí é
   mto importante pra entrar nessas promos deles, algumas eles até bonificam valores, enfim, tentar entender o q já foi feito, o
   q deu certo, o q não deu certo, motivos, se é preço, etc" … "bora agir agora, pegar o q for possível de dados".

   O QUE FAZ: lê as promoções da conta e TODOS os anúncios de cada uma (candidatos e participantes), e grava a foto do dia em
   `<cache da empresa>/agentes-preco/promocoes-ml/AAAA-MM-DD.json`. A API só mostra o estado de AGORA — não guarda o passado —
   então o histórico é este: uma foto por dia, a partir de hoje (13 meses de retenção). Cruzar com as vendas vem depois.

   O FORMATO REAL (sonda de 23/12, AMBTotal — lib/checkout/sondas-marketplace, `?sonda=ml&oque=promocoes`):
     · `GET /seller-promotions/users/{id}?app_version=v2` → `results[]` { id, type, status, name?, start_date?, finish_date?,
       deadline_date? } (o LIGHTNING "LGH-MLB1000" vem sem nome nem datas).
     · `GET /seller-promotions/promotions/{id}/items?promotion_type={type}&app_version=v2&limit=50[&search_after=…]` →
       `results[]` + `paging { total, limit, searchAfter }`. Os campos variam POR TIPO:
         SMART / SMART_LIGHTNING: price, original_price, meli_percentage, seller_percentage, offer_id, start_date, end_date,
           suggestion_* e flex_* (às vezes), stock {min,max} (relâmpago);
         DEAL: original_price, min/max/suggested_discounted_price, max_top_discounted_price (alguns);
         LIGHTNING: price, original_price, min/max/suggested_discounted_price, stock {min,max}.
       status do anúncio: "candidate" (pode entrar) · "started" (está dentro) · "pending" (vai entrar) — o que vier é guardado.
   Guardamos só uma LISTA FECHADA de campos (os acima); o que não vier fica ausente — nunca vira zero.

   REGRAS (as mesmas da leitura de Ads — docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md): só GET na API oficial, com o token da
   empresa; pausa entre todas as chamadas; teto de chamadas por rodada; uma tentativa por dia (anotada antes da 1ª chamada);
   para no 1º erro sem foto pela metade. Nada é escrito no Mercado Livre. `ML_PROMOCOES_LEITURA=desligada` desliga.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { transporteML, formato, disse } = require('./ads-coleta');

/* QUANTO O ML PAGA, em reais. `meli_percentage` é uma parte do PREÇO CHEIO, não do desconto: os dois lados somam o desconto (na documentação, 5.000 → 3.000 vem 20 + 20;
   na sonda de 23/12, 187,90 → 175 vem 6,9 + 0). A tela dizia "paga 0,6% do desconto" num desconto de 3%. Nunca passa do desconto (o arredondamento do ML). → { rs, desconto } | null */
function parteDoML(x) {
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null), cheio = n(x && x.original_price), preco = n(x && x.price), pct = n(x && x.meli_percentage);
  if (!cheio || !preco || !pct || !(preco < cheio)) return null;
  const desconto = Math.round((cheio - preco) * 100) / 100; return { rs: Math.min(desconto, Math.round(cheio * pct) / 100), desconto };
}

const PASTA = path.join('agentes-preco', 'promocoes-ml');
const RETENCAO_DIAS = 396;
const TETO_CHAMADAS = 120;      /* 6 promoções × (54 anúncios / 50 por página) ≈ 15 hoje; folga pra crescer */
const POR_PAGINA = 50;
const MAX_PROMOCOES = 40;
const API = 'https://api.mercadolibre.com';
const ID_PROMO = /^[A-Z0-9-]{3,40}$/;
const TIPO = /^[A-Z_]{3,30}$/;
const SEARCH_AFTER = /^[A-Za-z0-9_=-]{1,600}$/;

/* os campos guardados de cada anúncio (os que a sonda mostrou), números só se forem número */
const CAMPOS_NUM = ['price', 'original_price', 'meli_percentage', 'seller_percentage', 'min_discounted_price', 'max_discounted_price',
  'suggested_discounted_price', 'max_top_discounted_price', 'suggestion_final_price', 'suggestion_meli_amount', 'suggestion_seller_amount',
  'ratio_meli', 'flex_min_price', 'flex_max_price'];
const CAMPOS_TXT = ['id', 'status', 'offer_id', 'start_date', 'end_date'];

class ErroPromo extends Error { constructor(codigo, msg) { super(codigo + ': ' + msg); this.codigo = codigo; } }

function ligada() { return process.env.ML_PROMOCOES_LEITURA !== 'desligada'; }
function _diaSP(ms) { return new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
function _diaMenos(ms, n) { return new Date(Date.parse(_diaSP(ms) + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10); }

function _item(x) {
  const o = {};
  for (const k of CAMPOS_TXT) if (typeof x[k] === 'string') o[k] = x[k].slice(0, 80);
  for (const k of CAMPOS_NUM) if (typeof x[k] === 'number' && Number.isFinite(x[k])) o[k] = x[k];
  if (x.stock && typeof x.stock === 'object') {
    const s = {};
    if (typeof x.stock.min === 'number') s.min = x.stock.min;
    if (typeof x.stock.max === 'number') s.max = x.stock.max;
    if (Object.keys(s).length) o.stock = s;
  }
  return o;
}
/* 26/12/2026 — O MESMO ANÚNCIO EM DUAS LINHAS. Na oferta relâmpago o ML manda o anúncio que já vai entrar E o convite pra mais uma (visto ao vivo no MLB6767947554: "pending" e
   "candidate" juntos). O dono: "Se já estava ativada, já tem que mostrar o botão como ativado". Pra saber se ele está na promoção vale a linha em que está DENTRO. */
const chaveLinha = (x) => [x.id, x.status, x.offer_id, x.start_date, x.price].join('|');
const _vale = { started: 3, pending: 2, candidate: 1 };
const maisDentro = (a, b) => ((_vale[b.status] || 0) > (_vale[a.status] || 0) ? b : a);
function umPorAnuncio(l) { const m = new Map(); for (const x of l || []) if (x && x.id) m.set(x.id, m.has(x.id) ? maisDentro(m.get(x.id), x) : x); return [...m.values()]; }
/** Põe na foto de HOJE como uma promoção está agora (a conferência ao abrir). Foto de outro dia não é mexida: ela conta aquele dia. → true quando gravou */
function trocarPromocao(CACHE_DIR, dia, id, novo) {
  const arq = path.join(CACHE_DIR, PASTA, dia + '.json'); let f; try { f = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return false; }
  const p = f && Array.isArray(f.promocoes) ? f.promocoes.find((x) => x && x.id === id) : null; if (!p) return false;
  Object.assign(p, novo); const tmp = arq + '.agora.tmp'; fs.writeFileSync(tmp, JSON.stringify(f)); fs.renameSync(tmp, arq); return true;
}
function _promo(p) {
  const o = { id: p.id, type: p.type };
  for (const k of ['status', 'name', 'start_date', 'finish_date', 'deadline_date']) if (typeof p[k] === 'string') o[k] = p[k].slice(0, 120);
  return o;
}

/**
 * Lê as promoções e os anúncios de cada uma. o: { empresa, CACHE_DIR, garantirTokenML, fetch, agora?, dorme?, pausaMs? }.
 * Devolve a foto gravada, ou { pulado: true, dia, falhou? } quando o dia já foi lido ou já tentado.
 */
async function lerDia(o) {
  const x = o || {};
  if (!ligada()) throw new ErroPromo('DESLIGADA', 'ML_PROMOCOES_LEITURA=desligada');
  if (!x.CACHE_DIR || typeof x.CACHE_DIR !== 'string') throw new ErroPromo('PARAMETRO_INVALIDO', 'sem a pasta da empresa');
  const agora = typeof x.agora === 'number' ? x.agora : Date.now();
  const dia = _diaSP(agora);
  const dir = path.join(x.CACHE_DIR, PASTA);
  const arq = path.join(dir, dia + '.json');
  const arqTent = path.join(dir, dia + '.tentativa.json');
  const chave = path.resolve(dir); if (_rodando.has(chave)) throw new ErroPromo('EM_ANDAMENTO', 'a leitura das promoções já está rodando');
  if (x.refazer !== true && fs.existsSync(arq)) return { pulado: true, dia };
  if (x.refazer !== true && fs.existsSync(arqTent)) {
    let t = null; try { t = JSON.parse(fs.readFileSync(arqTent, 'utf8')); } catch (e) { t = null; }
    /* a que foi pedida na tela não gasta a vez da madrugada */
    if (!t || t.manual !== true) return { pulado: true, dia, falhou: (t && t.erro) || 'tentativa sem resultado' };
  }
  const get = transporteML({ garantirTokenML: x.garantirTokenML, fetch: x.fetch, dorme: x.dorme, pausaMs: x.pausaMs });
  fs.mkdirSync(dir, { recursive: true });
  const anotar = (v) => { const tmp = arqTent + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v)); fs.renameSync(tmp, arqTent); };
  const inicio = new Date(agora).toISOString(), manual = x.refazer === true;
  _rodando.add(chave);
  try { anotar({ dia, inicio, erro: null, manual });
  } catch (e) { _rodando.delete(chave); throw e; }
  let chamadas = 0;
  const pedir = async (caminho) => {
    if (++chamadas > TETO_CHAMADAS) throw new ErroPromo('TETO', 'passou de ' + TETO_CHAMADAS + ' chamadas — parei');
    const r = await get({ metodo: 'GET', url: API + caminho });
    if (r.status !== 200 || !r.body || typeof r.body !== 'object') throw new ErroPromo('NAO_SEI', 'GET ' + caminho.split('?')[0] + ' respondeu ' + (r.status == null ? 'sem resposta' : r.status) + disse(r.body));
    return r.body;
  };
  try {
    const eu = await pedir('/users/me');
    const uid = eu && /^\d+$/.test(String(eu.id)) ? String(eu.id) : null;
    if (!uid) throw new ErroPromo('NAO_SEI', 'o /users/me não trouxe o id da conta');
    const lista = await pedir('/seller-promotions/users/' + uid + '?app_version=v2');
    if (!Array.isArray(lista.results)) throw new ErroPromo('NAO_SEI', 'a lista de promoções veio sem results');
    const validas = lista.results.filter((p) => p && ID_PROMO.test(String(p.id)) && TIPO.test(String(p.type)));
    if (validas.length > MAX_PROMOCOES) throw new ErroPromo('TETO', validas.length + ' promoções — mais do que o previsto (' + MAX_PROMOCOES + ')');
    const promocoes = [];
    for (const p of validas) {
      const itens = [];
      const vistos = new Set();
      let depois = null;
      let total = null;
      for (;;) {
        const pg = await pedir('/seller-promotions/promotions/' + encodeURIComponent(p.id) + '/items?promotion_type=' + p.type + '&app_version=v2&limit=' + POR_PAGINA + (depois ? '&search_after=' + encodeURIComponent(depois) : ''));
        /* 29/12 — a Girassol ficava sem a foto do dia por causa de UMA promoção (LGH-MLB1000) sem a lista. O ML que diz que o total é zero
           respondeu: ela não tem anúncio. Sem o total, segue sendo "não sei" — e o erro passa a dizer o formato do que veio (os nomes dos campos) */
        if (pg.results == null && pg.paging && pg.paging.total === 0) { total = 0; break; }
        if (!Array.isArray(pg.results)) throw new ErroPromo('NAO_SEI', 'os anúncios da promoção ' + p.id + ' vieram sem results — o ML mandou ' + formato(pg));
        /* página que só repete o que já veio = o cursor não andou: para, em vez de contar o mesmo anúncio duas vezes */
        const novos = pg.results.filter((it) => it && typeof it.id === 'string' && !vistos.has(chaveLinha(it)));
        if (pg.results.length && !novos.length) throw new ErroPromo('NAO_SEI', 'a paginação da promoção ' + p.id + ' repetiu a página anterior');
        for (const it of novos) { vistos.add(chaveLinha(it)); itens.push(_item(it)); }
        const paging = pg.paging || {};
        if (typeof paging.total === 'number') total = paging.total;
        const prox = typeof paging.searchAfter === 'string' && SEARCH_AFTER.test(paging.searchAfter) ? paging.searchAfter : null;
        /* já temos o total que o ML disse: acabou */
        if (total != null && itens.length >= total) break;
        /* (Codex #1589) parou ANTES do total — página vazia, sem cursor, cursor recusado ou o mesmo de antes: é erro, não foto
           incompleta (a foto do dia não é refeita, e anúncio faltando seria lido como "não estava na promoção") */
        if (!pg.results.length || !prox || prox === depois) {
          if (total != null) throw new ErroPromo('NAO_SEI', 'a promoção ' + p.id + ' parou em ' + itens.length + ' de ' + total + ' anúncios (a paginação não andou)');
          break;   /* sem o total, o fim da lista é o único sinal que existe */
        }
        depois = prox;
      }
      promocoes.push(Object.assign(_promo(p), { total_anuncios: total, anuncios: itens }));
    }
    const foto = { dia, empresa: x.empresa || null, lido_em: inicio, chamadas,   /* (o INÍCIO: o que o dono enviar durante a leitura é mais novo que ela) */
      promocoes };
    const tmp = arq + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(foto));
    fs.renameSync(tmp, arq);
    foto.podadas = podar(dir, agora);
    return foto;
  } catch (e) {
    anotar({ dia, inicio, erro: String((e && e.message) || e).slice(0, 300), manual });
    throw e;
  } finally { _rodando.delete(chave); }
}
/* 26/12 — O "LER AGORA" (`refazer`): a leitura da madrugada que falhou, ou que um deploy cortou, deixava o dia inteiro sem foto. Nova foto troca a do dia; se
   falhar, a de antes fica. De novo só depois de REPETIR_MS — menos a cortada, que não chegou a ler */
const REPETIR_MS = 10 * 60000, _rodando = new Set();
const rodando = (CACHE_DIR) => _rodando.has(path.resolve(path.join(CACHE_DIR, PASTA)));
function ultimas(CACHE_DIR) {
  const dir = path.join(CACHE_DIR, PASTA), ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } }; let l = []; try { l = fs.readdirSync(dir); } catch (e) { l = []; }
  const de = (re) => l.filter((f) => re.test(f)).sort().pop(), f = de(/^\d{4}-\d{2}-\d{2}\.json$/), t = de(/^\d{4}-\d{2}-\d{2}\.tentativa\.json$/); return { foto: f ? ler(f) : null, tentativa: t ? ler(t) : null };
}
/** Por que não dá pra ler agora → o motivo | null */
function naoPodeLer(CACHE_DIR, agora) {
  if (!ligada()) return 'a leitura de promoções está desligada no servidor';
  if (rodando(CACHE_DIR)) return 'já está lendo';
  const { foto, tentativa: t } = ultimas(CACHE_DIR), fez = t && (t.erro || Date.parse(foto && foto.lido_em) >= Date.parse(t.inicio));   /* (a foto de antes, do mesmo dia, não prova que ESTA acabou — Codex #1980) */
  return fez && (agora == null ? Date.now() : agora) - Date.parse(t.inicio) < REPETIR_MS ? 'acabou de ser lido: espere 10 minutos pra ler de novo' : null;
}

function podar(dir, agora) {
  const corte = _diaMenos(agora, RETENCAO_DIAS);
  let n = 0;
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { return 0; }
  for (const f of nomes) {
    const m = /^(\d{4}-\d{2}-\d{2})(\.tentativa)?\.json$/.exec(f);
    if (m && m[1] < corte) { fs.unlinkSync(path.join(dir, f)); n++; }
  }
  return n;
}

/** O resumo de uma foto: por promoção, quantos anúncios em cada situação e quantos com parte do ML. */
function resumo(foto) {
  return (foto.promocoes || []).map((p) => {
    const por_status = {};
    let com_ml = 0;
    for (const a of p.anuncios) {
      por_status[a.status || 'sem status'] = (por_status[a.status || 'sem status'] || 0) + 1;
      if (typeof a.meli_percentage === 'number' && a.meli_percentage > 0) com_ml++;
    }
    return { id: p.id, tipo: p.type, nome: p.name || null, status: p.status || null, ate: p.finish_date || null, anuncios: p.anuncios.length, total_anuncios: p.total_anuncios, por_status, com_parte_do_ml: com_ml };
  });
}

/** O texto da rodada (pra madrugada e pra rota). */
async function fotoDoDia(o) {
  const f = await lerDia(o);
  if (f.pulado && f.falhou) throw new Error('a leitura de hoje já falhou (' + f.falhou + ') — nova rodada só amanhã (uma por dia)');
  if (f.pulado) return 'foto de ' + f.dia + ' já gravada — nada lido';
  const n = f.promocoes.reduce((t, p) => t + p.anuncios.length, 0);
  return f.dia + ': ' + f.promocoes.length + ' promoção(ões), ' + n + ' anúncio(s) · ' + f.chamadas + ' chamada(s)';
}

/** O que já foi lido (pra rota do admin): a última foto resumida e a última tentativa. */
function estado(CACHE_DIR) {
  const dir = path.join(CACHE_DIR, PASTA);
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { nomes = []; }
  const fotos = nomes.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  const tents = nomes.filter((f) => /^\d{4}-\d{2}-\d{2}\.tentativa\.json$/.test(f)).sort();
  const ler = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  const ult = fotos.length ? ler(fotos[fotos.length - 1]) : null;
  return {
    fotos_guardadas: fotos.length,
    dias: fotos.map((f) => f.slice(0, 10)),
    foto: ult ? { dia: ult.dia, lido_em: ult.lido_em, chamadas: ult.chamadas, promocoes: resumo(ult) } : null,
    tentativa: tents.length ? ler(tents[tents.length - 1]) : null,
  };
}

module.exports = { parteDoML, umPorAnuncio, maisDentro, chaveLinha, trocarPromocao, item: _item, naoPodeLer, rodando, REPETIR_MS, lerDia, fotoDoDia, estado, resumo, podar, ligada, ErroPromo, PASTA, RETENCAO_DIAS, TETO_CHAMADAS, POR_PAGINA, MAX_PROMOCOES };
