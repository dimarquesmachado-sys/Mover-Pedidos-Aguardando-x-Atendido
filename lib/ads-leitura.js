'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PRODUCT ADS — O CLIENTE DE LEITURA (15/12/2026). Etapa 3 da revisão consolidada do ChatGPT (14/12), trazida pelo dono:
   "Desenvolver o cliente com respostas simuladas seguindo as rotas oficialmente documentadas para campanhas e grupos de
   anúncios. Utilizar ad_group_id quando aplicável. … Nenhuma primeira consulta real deverá acontecer sem apresentação
   prévia ao proprietário e sua autorização específica." A autorização a apresentar: docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md.

   ESTA PEÇA NÃO FALA COM O MERCADO LIVRE. Ela monta as chamadas das rotas oficiais e entrega pra um TRANSPORTE que quem
   chama fornece: o SIMULADO (respostas fictícias, os testes) ou o REAL (`lib/ads-coleta.js`, a API do ML com o token da
   empresa). 23/12/2026 — o dono AUTORIZOU a leitura real (docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md, seção 8): só nas
   empresas de `LEITURA_REAL_AUTORIZADA` (a Girassol e, desde 23/12, a AMBTotal); empresa fora da lista no modo real é recusada aqui, e
   `ADS_LEITURA_REAL=desligada` no Render desliga a leitura real de todas sem deploy. A condição dele: "Só nao podemos
   ferir as normas do mlivre" — só GET, só as rotas da documentação, 1 vez por dia.

   AS ROTAS: só as da documentação vigente de Product Ads (campanhas e Ad Groups — o fluxo novo pra catálogo e User
   Products), todas GET com `api-version: 2` (fora a do anunciante, ver abaixo). A família `/marketplace/advertising/…` e as rotas de anúncio antigas foram
   desligadas entre 27 e 30/05/2026: ficam numa lista NEGRA conferida em toda URL montada — uma resposta 200 dela não
   prova suporte (pacote do piloto).
   22/12/2026 — A ROTA DO ANUNCIANTE CONFERIDA: o dono colou a página oficial "Product Ads para Catálogo e User Products"
   (atualizada em 15/12/2026). Consultar anunciante = `GET /advertising/advertisers?product_id=PADS` com **`Api-Version: 1`**
   (a única do catálogo que não é a 2), resposta `{ advertisers: [{ advertiser_id, site_id, advertiser_name, account_name }] }`.
   A mesma página confirma: "Os endpoints legados de Product Ads retornam 404 Not Found" (a lista negra continua valendo).
   O cliente escolhe o anunciante do SITE desta empresa; nenhum = NAO_ENCONTRADO, mais de um = AMBIGUO (não escolhe no
   escuro — o dono diz qual). Uma rota marcada A_CONFIRMAR, se voltar a existir, continua recusada antes de sair.

   O QUE VOLTA: os números como vieram, com `null` pra o que não veio (nunca zero). Erro conclusivo × "não sei":
     · 404 "No permissions found for user_id" → SEM_PRODUTO_ADS (o usuário não tem Product Ads habilitado);
     · 401/403 → SEM_PERMISSAO; 429, 5xx, falha de rede, corpo fora do formato → NAO_SEI (tentar depois; nunca vira zero).
   ───────────────────────────────────────────────────────────────────────────── */

const EMPRESAS = require('./empresas');

const BASE = 'https://api.mercadolibre.com';
/* as empresas em que o dono autorizou a leitura REAL (docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md, seção 8). Empresa nova
   só entra com a autorização dela escrita no documento — no mesmo PR. */
/* 23/12/2026 — a AMBTotal entrou (o dono: "a Girassol está fazendo inventário até fim deste mês, iniciando vender só em
   1/1/27 … Contudo, a AMBTotal está vendendo no MLivre … a gente já sobe e liga lá, e começa a tratar lá"). */
const LEITURA_REAL_AUTORIZADA = ['girassol', 'ambtotal'];
function leituraRealAutorizada(empresa) {
  const c = empresa ? EMPRESAS.canonico(String(empresa)) : null;
  return !!c && LEITURA_REAL_AUTORIZADA.includes(c) && process.env.ADS_LEITURA_REAL !== 'desligada';
}
/* o catálogo: nome → caminho (com {site}, {advertiser}, {campaign}, {ad_group}), se leva datas/métricas, e o estado */
const ROTAS = {
  anunciante: { caminho: '/advertising/advertisers', estado: 'VIGENTE', query: { product_id: 'PADS' }, versao_api: '1' },
  campanhas: { caminho: '/advertising/{site}/advertisers/{advertiser}/product_ads/campaigns/search', estado: 'VIGENTE', datas: true, pagina: true },
  ad_groups_por_itens: { caminho: '/advertising/{site}/advertisers/{advertiser}/product_ads/ad_groups/search', estado: 'VIGENTE', pagina: true },
  ad_group: { caminho: '/advertising/{site}/product_ads/ad_groups/{ad_group}', estado: 'VIGENTE', datas: true, metricas_maiusculas: true },
  ad_groups_da_campanha: { caminho: '/advertising/{site}/product_ads/campaigns/{campaign}/ad_groups/metrics', estado: 'VIGENTE', datas: true },
  anuncios_do_ad_group: { caminho: '/advertising/{site}/product_ads/ad_groups/{ad_group}/ads', estado: 'VIGENTE', datas: true },
};
/* desligadas (27-30/05/2026) ou de outra família — nunca montadas */
const LISTA_NEGRA = [/\/marketplace\/advertising\//, /\/product_ads\/ads\/search/, /\/campaigns\/[^/]+\/ads\/metrics/, /\/product_ads\/items/, /\/product_ads_2\//];
/* as métricas que a documentação lista pra campanhas e Ad Groups */
const METRICAS = ['clicks', 'prints', 'cost', 'cpc', 'ctr', 'direct_amount', 'indirect_amount', 'total_amount', 'direct_units_quantity',
  'indirect_units_quantity', 'units_quantity', 'direct_items_quantity', 'indirect_items_quantity', 'advertising_items_quantity',
  'organic_units_quantity', 'organic_units_amount', 'organic_items_quantity', 'acos', 'roas', 'tacos', 'cvr', 'sov'];
/* pelo pacote do piloto: métricas até 90 dias pra trás */
const JANELA_DIAS = 90;
const POR_PAGINA = 50;
const TETO_PAGINAS = 40;

/* 23/12 (Codex #1545): `Date.parse('2026-11-31')` NÃO dá erro — vira 01/12. O dia só vale se voltar igual (31/11 não existe) */
function _diaValido(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(d + 'T12:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}
/** O dia mais antigo que a API aceita (hoje em São Paulo − JANELA_DIAS). */
function _limiteJanela(agora) { return new Date(Date.parse(_diaSP(agora) + 'T12:00:00Z') - JANELA_DIAS * 86400000).toISOString().slice(0, 10); }
/** Um dia que pode ser lido: existe no calendário, dentro da janela, e não depois de hoje. Quem dispara confere ANTES de ir ao ML. */
function diaLegivel(d, agora) { return _diaValido(d) && d >= _limiteJanela(agora) && d <= _diaSP(agora); }
function _num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function _diaSP(agora) { return new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }

class ErroLeitura extends Error {
  constructor(codigo, motivo, status) { super(codigo + ': ' + motivo); this.codigo = codigo; this.status = status == null ? null : status; }
}

function _url(nome, vars, query) {
  const r = ROTAS[nome];
  if (!r) throw new ErroLeitura('ROTA_FORA_DO_CATALOGO', nome);
  let c = r.caminho;
  for (const [k, v] of Object.entries(vars || {})) {
    if (!/^[A-Za-z0-9_-]+$/.test(String(v))) throw new ErroLeitura('PARAMETRO_INVALIDO', k + ' fora do formato');
    c = c.split('{' + k + '}').join(encodeURIComponent(String(v)));
  }
  if (/\{[a-z_]+\}/.test(c)) throw new ErroLeitura('PARAMETRO_INVALIDO', 'faltou ' + c.match(/\{[a-z_]+\}/)[0]);
  if (LISTA_NEGRA.some((re) => re.test(c))) throw new ErroLeitura('ROTA_DESLIGADA', c);
  const q = Object.entries(Object.assign({}, r.query || {}, query || {})).filter(([, v]) => v != null)
    .map(([k, v]) => encodeURIComponent(k).replace(/%5B/g, '[').replace(/%5D/g, ']') + '=' + encodeURIComponent(String(v)).replace(/%2C/g, ','));
  return BASE + c + (q.length ? '?' + q.join('&') : '');
}

function _classificar(resp) {
  const st = resp && resp.status;
  const corpo = resp ? resp.body : null;
  if (st === 200) {
    if (!corpo || typeof corpo !== 'object') throw new ErroLeitura('NAO_SEI', 'corpo fora do formato', st);
    return corpo;
  }
  const msg = corpo && typeof corpo === 'object' ? String(corpo.message || corpo.error || '') : String(corpo || '');
  if (st === 404 && /no permissions found for user_id/i.test(msg)) throw new ErroLeitura('SEM_PRODUTO_ADS', 'o usuário não tem Product Ads habilitado (Mercado Livre > Meu perfil > Publicidade)', st);
  if (st === 401 || st === 403) throw new ErroLeitura('SEM_PERMISSAO', 'o token não tem acesso à leitura de Product Ads', st);
  if (st === 404) throw new ErroLeitura('NAO_ENCONTRADO', msg || 'não encontrado', st);
  throw new ErroLeitura('NAO_SEI', 'resposta ' + (st == null ? 'sem status' : st) + (msg ? ': ' + msg : ''), st);
}

/**
 * o: { empresa, site ('MLB'), advertiser_id, modo: 'simulado', transporte: async ({ metodo, url, cabecalhos }) => { status, body }, agora? }
 */
function criar(o) {
  const x = o || {};
  const empresa = x.empresa ? EMPRESAS.canonico(String(x.empresa)) : null;
  if (!empresa) throw new Error('leitura de Ads: empresa fora do cadastro: ' + x.empresa);
  /* a trava: simulado sempre; real só na empresa que o dono autorizou (e com a chave geral ligada) */
  if (x.modo === 'real') {
    if (!leituraRealAutorizada(empresa)) throw new Error('leitura de Ads: leitura REAL não autorizada pra ' + empresa + ' (docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md) ou desligada (ADS_LEITURA_REAL)');
  } else if (x.modo !== 'simulado') throw new Error('leitura de Ads: modo desconhecido — só "simulado" ou "real"');
  if (typeof x.transporte !== 'function') throw new Error('leitura de Ads: sem o transporte');
  const site = String(x.site || 'MLB');
  if (!/^ML[A-Z]$/.test(site)) throw new Error('leitura de Ads: site inválido');
  const advertiser = x.advertiser_id;
  const chamadas = [];
  const agora = () => (typeof x.agora === 'number' ? x.agora : Date.now());

  async function _get(nome, vars, query) {
    const r = ROTAS[nome];
    if (r && r.estado !== 'VIGENTE') throw new ErroLeitura('ROTA_A_CONFIRMAR', nome + ': o caminho exato ainda não foi conferido na documentação');
    const url = _url(nome, Object.assign({ site }, vars), query);
    chamadas.push({ rota: nome, url });
    let resp;
    try { resp = await x.transporte({ metodo: 'GET', url, cabecalhos: { 'api-version': r.versao_api || '2' } }); } catch (e) { throw new ErroLeitura('NAO_SEI', 'falha no transporte: ' + (e && e.message || e)); }
    return _classificar(resp);
  }
  function _datas(p) {
    const de = p && p.date_from, ate = p && p.date_to;
    if (!_diaValido(de) || !_diaValido(ate)) throw new ErroLeitura('PARAMETRO_INVALIDO', 'date_from e date_to no formato AAAA-MM-DD');
    if (de > ate) throw new ErroLeitura('PARAMETRO_INVALIDO', 'date_from depois de date_to');
    const hoje = _diaSP(agora());
    if (ate > hoje) throw new ErroLeitura('PARAMETRO_INVALIDO', 'date_to no futuro');
    const limite = _limiteJanela(agora());
    if (de < limite) throw new ErroLeitura('PARAMETRO_INVALIDO', 'date_from antes da janela de ' + JANELA_DIAS + ' dias');
    return { date_from: de, date_to: ate };
  }
  function _metricas(lista, maiusculas) {
    const l = lista && lista.length ? lista : METRICAS;
    const fora = l.filter((m) => !METRICAS.includes(String(m).toLowerCase()));
    if (fora.length) throw new ErroLeitura('PARAMETRO_INVALIDO', 'métrica fora da documentação: ' + fora.join(','));
    return l.map((m) => (maiusculas ? String(m).toUpperCase() : String(m).toLowerCase())).join(',');
  }
  function _advertiser() {
    if (!/^\d+$/.test(String(advertiser || ''))) throw new ErroLeitura('PARAMETRO_INVALIDO', 'advertiser_id ausente ou fora do formato');
    return String(advertiser);
  }
  /* paginação com teto: lista incompleta NUNCA é devolvida como completa */
  async function _todasPaginas(nome, vars, query, chave) {
    const out = [];
    for (let p = 0, offset = 0; ; p++) {
      if (p >= TETO_PAGINAS) throw new ErroLeitura('NAO_SEI', 'mais de ' + TETO_PAGINAS + ' páginas: lista incompleta');
      const corpo = await _get(nome, vars, Object.assign({}, query, { limit: POR_PAGINA, offset }));
      const res = corpo[chave];
      const pg = corpo.paging;
      if (!Array.isArray(res) || !pg || _num(pg.total) == null) throw new ErroLeitura('NAO_SEI', 'página sem ' + chave + ' ou sem paging.total');
      out.push(...res);
      offset += res.length;
      if (offset >= pg.total) return out;
      if (!res.length) throw new ErroLeitura('NAO_SEI', 'página vazia antes do total (' + offset + ' de ' + pg.total + ')');
    }
  }

  return {
    empresa, site,
    chamadas: () => chamadas.slice(),
    /* o anunciante DESTA empresa no site dela (22/12: rota conferida na documentação, Api-Version 1) */
    async anunciante() {
      const corpo = await _get('anunciante', {}, {});
      if (!Array.isArray(corpo.advertisers)) throw new ErroLeitura('NAO_SEI', 'resposta sem a lista advertisers');
      const doSite = corpo.advertisers.filter((a) => a && a.site_id === site);
      if (!doSite.length) throw new ErroLeitura('NAO_ENCONTRADO', 'nenhum anunciante de Product Ads no site ' + site);
      if (doSite.length > 1) throw new ErroLeitura('AMBIGUO', doSite.length + ' anunciantes no site ' + site + ': o dono diz qual');
      const a = doSite[0];
      if (!/^[1-9]\d*$/.test(String(a.advertiser_id))) throw new ErroLeitura('NAO_SEI', 'advertiser_id fora do formato');
      return { advertiser_id: String(a.advertiser_id), site_id: site, nome: typeof a.advertiser_name === 'string' ? a.advertiser_name : null };
    },
    async campanhas(p) {
      const d = _datas(p);
      return _todasPaginas('campanhas', { advertiser: _advertiser() }, Object.assign(d, { metrics: _metricas(p && p.metricas) }), 'results');
    },
    async adGroupsPorItens(itens) {
      const l = Array.isArray(itens) ? itens.map(String) : [];
      if (!l.length || l.some((i) => !/^ML[A-Z]\d+$/.test(i))) throw new ErroLeitura('PARAMETRO_INVALIDO', 'itens no formato MLB123');
      return _todasPaginas('ad_groups_por_itens', { advertiser: _advertiser() }, { 'filters[item_ids]': l.join(',') }, 'results');
    },
    async adGroup(id, p) {
      return _get('ad_group', { ad_group: id }, Object.assign(_datas(p), { metrics: _metricas(p && p.metricas, true) }));
    },
    async adGroupsDaCampanha(campanha, p) {
      return _get('ad_groups_da_campanha', { campaign: campanha }, Object.assign(_datas(p), { metrics: _metricas(p && p.metricas) }));
    },
    async anunciosDoAdGroup(id, p) {
      return _get('anuncios_do_ad_group', { ad_group: id }, Object.assign(_datas(p), { metrics: _metricas(p && p.metricas) }));
    },
  };
}

/** Campanha da API → os campos que o otimizador usa (o que não veio fica null, nunca zero). */
function linhaDaCampanha(c) {
  const m = (c && c.metrics) || {};
  return {
    campanha: c && c.id != null ? String(c.id) : null, nome: c && typeof c.name === 'string' ? c.name : null,
    status: c && typeof c.status === 'string' ? c.status : null, orcamento_dia: _num(c && c.budget), roas_alvo: _num(c && c.roas_target),
    ads: _num(m.cost), cliques: _num(m.clicks), unidades_ads: _num(m.direct_units_quantity), receita_ads: _num(m.direct_amount),
    unidades_organicas: _num(m.organic_units_quantity), receita_organica: _num(m.organic_units_amount),
  };
}

/** Ad Group (detalhe ou métricas) → o anúncio que ele representa: no tipo ITEM, `ad_group_external_id` é o próprio item. */
function linhaDoAdGroup(g) {
  const m = (g && g.metrics) || {};
  const tipo = g && typeof g.ad_group_type === 'string' ? g.ad_group_type : null;
  return {
    ad_group_id: g && g.id != null ? String(g.id) : null, tipo, campanha: g && g.campaign_id != null ? String(g.campaign_id) : null,
    /* só no ITEM o externo é o anúncio; FAMILY/CATALOG precisam de `anunciosDoAdGroup` pra separar por anúncio */
    anuncio: tipo === 'ITEM' && typeof g.ad_group_external_id === 'string' ? g.ad_group_external_id : null,
    status: g && typeof g.status === 'string' ? g.status : null,
    ads: _num(m.cost), cliques: _num(m.clicks), unidades_ads: _num(m.direct_units_quantity), receita_ads: _num(m.direct_amount),
  };
}

module.exports = { criar, diaLegivel, leituraRealAutorizada, LEITURA_REAL_AUTORIZADA, montarUrl: _url, linhaDaCampanha, linhaDoAdGroup, ErroLeitura, ROTAS, LISTA_NEGRA, METRICAS, JANELA_DIAS, POR_PAGINA };
