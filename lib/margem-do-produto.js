'use strict';
/* ──────────────────────────────────────────────────────────────────────────────────────────────────
   A MARGEM DE CONTRIBUIÇÃO DE UM PRODUTO NUM PREÇO, POR CANAL — o passo 3 da calculadora da Esteira (25/12/2026)

   O dono, 24/12/2026: "será q não tinha como a gente colocar um calculador de margem de contribuição? … em R$ e %. …
   Talvez até na esteira mesmo … lá mesmo mostrasse a MC em R$ e %" e "a gente quer mm o preço do anúncio puro, sem
   afiliado campanha ads, tipo o básico mesmo, se eu anunciar um martelo, conseguir, no clássico no mlivre ou no anúncio
   premium, a 100 reais, meu custo for 30 reais, eu saber minha margem de contribuição em R$ e %. e nisso tem q
   considerar frete, comissão taxas etc tudo q for debitar. Tem motoboy flex nisso, mas pra balizar por cima, começa pela
   logística de envio do marketplace mesmo."

   A "margem" que a grade da Esteira mostra hoje é (preço − custo) ÷ preço: não desconta comissão, tarifa fixa, frete
   nem imposto. Esta peça JUNTA o que já existe, por SKU e preço — e não inventa o que falta:
     · o custo e o peso (quem chama entrega: o custo do dashboard, o peso da planilha de produtos do Bling);
     · a alíquota do mês (`_config-fiscal.json` — lib/agente-preco-margem);
     · MERCADO LIVRE: acha o anúncio do SKU, lê a categoria e a logística dele, e pergunta AO ML a tarifa de venda
       naquele preço no Clássico e no Premium (`listing_prices` — lib/ml-margem-no-preco); o frete é o da tabela oficial
       do Custo dos Envios pelo peso e pela reputação da loja (lib/ml-custo-envios);
     · SHOPEE e TIKTOK: a tarifa pela regra oficial, conferida ao centavo com as vendas (lib/tarifa-canal-regra);
     · MAGALU: a política oficial de coparticipação (o dono mandou a tabela em 25/12) com o contrato e o nível medidos nas vendas
       da própria loja (lib/magalu-margem; `docs/MAGALU-COBRANCAS.md`);
     · AMAZON: a tabela oficial (o dono mandou as páginas em 25/12) com a categoria do produto no Mercado Livre (lib/amazon-margem).
   Desde 25/12 (Toolbox 2.1.45) o Mercado Livre, a Shopee e o Magalu trazem também `flex`: o lucro se quem entrega é o motoboy da loja
   (lib/margem-no-flex). Só na conta de um preço (`doProduto`); a volta (`precoPelaMargem`) é pelo envio do marketplace.
   Cada resposta diz o que NÃO inclui (afiliado, campanha, Ads) e, quando falta alguma coisa, o quê —
   nunca um número pela metade ("número errado é pior que número ausente").

   criar({ pedirML }) → { doProduto, precoPelaMargem, lojaML }
     pedirML(caminho) → { corpo } | { erro }   — o GET no ML com o token da loja (quem chama faz; aqui não há rede)
   doProduto({ sku, precos: { ml, shopee, tiktok, magalu, amazon }, custo, pesoG, aliquota: { valor, fonte }, dia, seguroShopee,
               cm3 (o volume da embalagem), lojaMagalu (as condições medidas: lib/magalu-margem › condicoesDaLoja),
               magaluCom50 (true: o frete do Magalu com os 50% de desconto; o que a loja paga vem em `sem50`),
               motoboy ({ ml, shopee, magalu } em reais: sem ele, sem a conta do Flex), amazonVantagens (o % da loja; null = o padrão da Amazon) })
     → { sku, canais: { ml?, shopee?, tiktok?, magalu?, amazon? } } — só os canais que vieram com preço
   ────────────────────────────────────────────────────────────────────────────────────────────────── */

const MLM = require('./ml-margem-no-preco');
const REGRA = require('./tarifa-canal-regra');
const { margemUnitaria } = require('./agente-preco-margem');
const { margemNoMagalu } = require('./magalu-margem');
const { margemNaAmazon, categoriaPeloML } = require('./amazon-margem');
const FLEX = require('./margem-no-flex');
const PRECO = require('./preco-pela-margem');

const ID_ITEM = /^[A-Z]{3}\d{5,15}$/;
const MAX_ANUNCIOS = 10;
const MAX_PREVISTAS = 2000;   /* nomes com a categoria prevista guardada (passou, esvazia) */
/* sem anúncio, a logística da conta: a Coleta do Mercado Envios (Coleta e Agências têm a MESMA tabela de custo de envio) */
const LOGISTICA_SEM_ANUNCIO = 'cross_docking';
const VALE_A_LOJA_MS = 60 * 60 * 1000;      /* quem é a loja e a reputação dela: relido de hora em hora */

const precoOk = (v) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n > 0 && n < 1000000 ? Math.round(n * 100) / 100 : null; };

function criar(o) {
  const pedirML = o && typeof o.pedirML === 'function' ? o.pedirML : null;
  const agora = o && typeof o.agora === 'function' ? o.agora : () => Date.now();
  let loja = null;      /* { em, id, site, nivel } */
  const amazon = new Map();      /* SKU (e a categoria marcada, e o nome) → { em, r }: a categoria da Amazon (só a que deu certo fica guardada) */
  const previstas = new Map();   /* nome do produto → { em, r }: a categoria prevista (só a que deu certo fica guardada) */

  const pedir = async (caminho) => {
    if (!pedirML) return { erro: 'esta loja não tem a conta do Mercado Livre ligada aqui' };
    try { const r = await pedirML(caminho); return r && (r.corpo || r.erro) ? r : { erro: 'o Mercado Livre respondeu vazio' }; }
    catch (e) { return { erro: 'não respondeu (' + String((e && e.message) || e).slice(0, 100) + ')' }; }
  };

  /* quem é a loja no ML e a reputação dela (a tabela do frete depende do nível) → { ok, id, site, nivel } | { ok:false, motivo } */
  async function lojaML() {
    if (loja && (agora() - loja.em) < VALE_A_LOJA_MS) return loja;
    const eu = await pedir('/users/me');
    const c = eu.corpo;
    const id = c && /^\d+$/.test(String(c.id)) ? String(c.id) : null;
    const site = c && /^[A-Z]{3}$/.test(String(c.site_id)) ? String(c.site_id) : null;
    if (!id || !site) return { ok: false, motivo: 'o Mercado Livre não disse de quem é a conta (' + (eu.erro || 'a resposta veio sem o id ou o site') + ')' };
    const rep = c.seller_reputation && typeof c.seller_reputation === 'object' ? c.seller_reputation : null;
    /* o nível como o ML manda ('5_green'…). Sem ele NÃO se sabe a tabela do frete: fica nulo, e a conta diz que falta
       (não se presume "loja nova sem reputação", que pagaria a tabela verde) */
    const nivel = rep && typeof rep.level_id === 'string' && rep.level_id ? rep.level_id : null;
    loja = { ok: true, em: agora(), id, site, nivel };
    return loja;
  }

  /* os anúncios do SKU no ML → { ok, anuncios: [{ id, situacao, preco, categoria, tipo, logistica, frete_gratis }], incompleta } | { ok:false, motivo } */
  async function anunciosDoSku(l, sku) {
    const b1 = await pedir('/users/' + l.id + '/items/search?seller_sku=' + encodeURIComponent(sku) + '&limit=' + MAX_ANUNCIOS);
    const b2 = await pedir('/users/' + l.id + '/items/search?sku=' + encodeURIComponent(sku) + '&limit=' + MAX_ANUNCIOS);
    const idsDe = (r) => ((r.corpo && Array.isArray(r.corpo.results)) ? r.corpo.results : []).filter((x) => typeof x === 'string' && ID_ITEM.test(x));
    const todos = Array.from(new Set(idsDe(b1).concat(idsDe(b2))));
    const ids = todos.slice(0, MAX_ANUNCIOS);
    /* (Codex, #1777) a busca responde só a 1ª página: quando o ML diz que há MAIS anúncios do que mandou (`paging.total`),
       ou a união das duas passa do teto, o que se vê é uma PARTE — o anúncio ativo pode estar fora dela. Fica dito. */
    const cortada = (r) => { const tot = r.corpo && r.corpo.paging ? Number(r.corpo.paging.total) : NaN; return Number.isFinite(tot) && tot > idsDe(r).length; };
    const incompleta = !!(b1.erro || b2.erro) || cortada(b1) || cortada(b2) || todos.length > ids.length;
    const falhou = !!(b1.erro || b2.erro);
    if (!ids.length) return falhou ? { ok: false, motivo: 'a busca do anúncio pelo SKU não respondeu (' + (b1.erro || b2.erro) + ')' } : { ok: true, anuncios: [], incompleta: false };
    const campos = ['id', 'status', 'price', 'category_id', 'listing_type_id', 'shipping'].map((c) => 'body.' + c).join(',');
    /* o `/items?ids=` foi descontinuado (410 desde out/2026): o multiget é o `/items/bulk`, com os campos como `body.<campo>`
       e o status de CADA item em `status_code` (o antigo `code` ainda é aceito) — lib/checkout/anuncio-produto */
    const det = await pedir('/items/bulk?ids=' + ids.join(',') + '&attributes=' + campos);
    const lista = Array.isArray(det.corpo) ? det.corpo : null;
    if (!lista) return { ok: false, motivo: 'o detalhe dos anúncios não veio (' + (det.erro || 'a resposta não é uma lista') + ')' };
    const anuncios = [];
    for (const x of lista) {
      const st = x ? (x.status_code != null ? x.status_code : x.code) : null;
      const b = x && (st == null || (Number(st) >= 200 && Number(st) < 300)) && x.body && typeof x.body === 'object' ? x.body : null;   /* 404 vem com corpo de erro: não é anúncio */
      if (!b || !ID_ITEM.test(String(b.id))) continue;
      anuncios.push({
        id: String(b.id),
        situacao: typeof b.status === 'string' ? b.status : null,
        preco: precoOk(b.price),
        categoria: /^[A-Z]{3}\d+$/.test(String(b.category_id)) ? String(b.category_id) : null,
        tipo: MLM.TIPOS[b.listing_type_id] ? b.listing_type_id : (typeof b.listing_type_id === 'string' ? b.listing_type_id : null),
        logistica: b.shipping && /^[a-z_]{2,30}$/.test(String(b.shipping.logistic_type)) ? String(b.shipping.logistic_type) : null,
        /* 30/12: o que o Mercado Livre não disse fica nulo — não é "sem frete grátis" (a conta de cada tipo só usa o anúncio que DISSE como está o frete: `rapidoDe`) */
        frete_gratis: b.shipping && typeof b.shipping.free_shipping === 'boolean' ? b.shipping.free_shipping : null
      });
    }
    return { ok: true, anuncios, incompleta: incompleta || anuncios.length < ids.length };
  }

  /* 25/12/2026 — o dono: "e se o anúncio ainda não tiver sido publicado? pq pra saber quanto vender, eu tenho q saber antes
     qto vou pagar né". Sem anúncio não há categoria — e a comissão é da categoria. O ML tem o preditor que a própria tela de
     publicar usa: dado o NOME do produto, diz a categoria (`/sites/<site>/domain_discovery/search`). É PREVISÃO: a resposta
     diz isso, com o nome da categoria, pra o dono conferir. → { ok, categoria, nome } | { ok:false, motivo } */
  async function categoriaPrevista(l, titulo) {
    const t = String(titulo == null ? '' : titulo).replace(/\s+/g, ' ').trim().slice(0, 120);
    if (t.length < 3) return { ok: false, motivo: 'o produto está sem nome na planilha de produtos do Bling (sem o nome o ML não prevê a categoria)' };
    const g = previstas.get(l.site + '|' + t);
    if (g && (agora() - g.em) < VALE_A_LOJA_MS) return g.r;
    const r = await pedir('/sites/' + l.site + '/domain_discovery/search?limit=1&q=' + encodeURIComponent(t));
    if (!Array.isArray(r.corpo)) return { ok: false, motivo: 'o Mercado Livre não previu a categoria pelo nome (' + (r.erro || 'a resposta não é uma lista') + ')' };
    const x = r.corpo.find((y) => y && typeof y === 'object' && new RegExp('^' + l.site + '\\d+$').test(String(y.category_id)));
    if (!x) return { ok: false, motivo: 'o Mercado Livre não achou categoria pra o nome "' + t.slice(0, 60) + '"' };
    const nome = typeof x.category_name === 'string' ? x.category_name.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 80) : '';
    const out = { ok: true, categoria: String(x.category_id), nome: nome || null };
    if (previstas.size >= MAX_PREVISTAS) previstas.clear();
    previstas.set(l.site + '|' + t, { em: agora(), r: out });
    return out;
  }

  /* a categoria do ML marcada no cadastro do Bling, quando é deste site do ML; senão, null */
  const categoriaMarcada = (l, e) => (typeof e.categoriaML === 'string' && new RegExp('^' + l.site + '\\d+$').test(e.categoriaML) ? e.categoriaML : null);

  /* MERCADO LIVRE num preço: o anúncio de referência (o ativo; entre os ativos, o primeiro com categoria e logística
     que a tabela cobre) e a conta no Clássico e no Premium */
  async function noML(e) {
    const l = await lojaML();
    if (!l.ok) return { ok: false, falta: ['a conta do Mercado Livre (' + l.motivo + ')'] };
    /* a volta (precoPelaMargem) pergunta vários preços do MESMO produto: a busca do anúncio é uma só */
    const a = (e.memoria && e.memoria.anuncios) || await anunciosDoSku(l, e.sku); if (a.ok && e.memoria) e.memoria.anuncios = a;
    if (!a.ok) return { ok: false, falta: ['o anúncio do SKU (' + a.motivo + ')'] };
    /* SEM ANÚNCIO (produto que ainda vai ser publicado): a categoria é a PREVISTA pelo nome; a logística é a do envio pelo
       Mercado Envios (Coleta e Agências pagam a mesma tabela); o tipo não existe ainda — a conta sai no Clássico e no Premium */
    let prevista = null;
    if (!a.anuncios.length) {
      /* a busca achou anúncio mas o detalhe não veio (404 no multiget): HÁ anúncio, só não se viu — não é caso de prever */
      if (a.incompleta) return { ok: false, falta: ['nenhum anúncio do Mercado Livre com este SKU'], anuncios: [] };
      /* o dono, 25/12: "no cadastro do Bling, ANTES de exportar pra qqer marketplace, a gente sempre preenche a categoria.
         que já tem associação com uma no marketplace". Quando quem pergunta JÁ SABE a categoria do ML marcada no cadastro
         (`categoriaML`), vale ela — é a escolha do dono, não previsão. Sem ela, a que o ML prevê pelo nome. */
      const marcada = categoriaMarcada(l, e);
      prevista = marcada ? { ok: true, categoria: marcada, nome: null, marcada: true } : await categoriaPrevista(l, e.titulo);
      if (!prevista.ok) return { ok: false, falta: ['nenhum anúncio do Mercado Livre com este SKU, e ' + prevista.motivo], anuncios: [] };
    }
    const ativos = a.anuncios.filter((x) => x.situacao === 'active');
    const candidatos = ativos.length ? ativos : a.anuncios;
    const ref = prevista ? { id: null, situacao: null, preco: null, categoria: prevista.categoria, tipo: null, logistica: LOGISTICA_SEM_ANUNCIO, frete_gratis: null }
      : (candidatos.find((x) => x.categoria && MLM.LOGISTICAS_DA_TABELA[x.logistica]) || candidatos.find((x) => x.categoria) || null);
    const base = Object.assign({ anuncios: a.anuncios, anuncio_de_referencia: ref ? ref.id : null },
      prevista ? (prevista.marcada ? { sem_anuncio: true, categoria_do_cadastro: prevista.categoria } : { sem_anuncio: true, categoria_prevista: { id: prevista.categoria, nome: prevista.nome } }) : {});
    if (!ref) return Object.assign({ ok: false, falta: ['a categoria do anúncio (o ML não mandou)'] }, base);
    const avisos = [];
    if (prevista && prevista.marcada) avisos.push('SEM ANÚNCIO no ML com este SKU: a categoria é a marcada no cadastro do produto (' + prevista.categoria + ')');
    if (prevista) {
      if (!prevista.marcada) avisos.push('SEM ANÚNCIO no ML com este SKU: a categoria é a que o ML PREVÊ pelo nome do produto — ' + (prevista.nome ? '"' + prevista.nome + '" (' + prevista.categoria + ')' : prevista.categoria) + '. Confira se é a do anúncio que vai publicar: a comissão é da categoria');
      avisos.push('a conta é com o envio pelo Mercado Envios (Coleta ou Agências)' + (e.preco < 79 ? '; abaixo de R$ 79, com o envio comum (sem o frete grátis rápido opcional)' : ''));
    }
    if (!prevista && !ativos.length) avisos.push((a.incompleta ? 'nenhum anúncio ativo ENTRE OS VISTOS deste SKU' : 'nenhum anúncio ATIVO deste SKU') + ': usei o ' + ref.id + ' (' + (ref.situacao || 'situação não informada') + ')');
    if (a.incompleta) avisos.push('nem todos os anúncios do SKU vieram: pode haver outro além dos ' + a.anuncios.length + ' vistos');
    const outros = candidatos.filter((x) => x.id !== ref.id && (x.categoria !== ref.categoria || x.logistica !== ref.logistica));
    if (outros.length) avisos.push('há ' + outros.length + ' anúncio(s) do mesmo SKU com outra categoria ou logística (' + outros.map((x) => x.id + ': ' + (x.logistica || '?')).join(', ') + ') — a conta é a do ' + ref.id);
    /* Abaixo de R$ 79 o frete grátis rápido é OPCIONAL (e muda a coluna da tabela): só se sabe que o anúncio o oferece
       quando ele HOJE custa menos de R$ 79 e está com frete grátis. Anúncio hoje a R$ 79 ou mais tem frete grátis por
       obrigação — simulando um preço abaixo, a conta é a do envio comum, e isso vai dito. */
    const PISO = 79;
    const rapido = ref.frete_gratis === true && ref.preco != null && ref.preco < PISO;
    /* 30/12 — o frete grátis rápido é de cada ANÚNCIO: a tela de anunciar passou a deixar a loja ligar num tipo e não no outro (o dono: "é bom deixar … deixa a gente escolher").
       A conta de cada tipo usa os anúncios DAQUELE tipo que hoje custam menos de R$ 79 e dizem como está o frete; se um deles oferece, vale o envio mais caro (e, havendo dos dois
       jeitos, isso vai dito — nunca a média). Tipo sem anúncio assim: vale o do anúncio de referência, como sempre */
    const rapidoDe = (tipo) => {
      const meus = candidatos.filter((x) => x.tipo === tipo && x.preco != null && x.preco < PISO && typeof x.frete_gratis === 'boolean'); if (!meus.length) return rapido;
      const com = meus.filter((x) => x.frete_gratis).length; if (com && com < meus.length) avisos.push('há anúncio ' + MLM.TIPOS[tipo] + ' deste SKU com e sem o frete grátis rápido: a conta do ' + MLM.TIPOS[tipo] + ' é com ele (o envio mais caro)');
      return com > 0;
    };
    const doTipos = {}; for (const tipo of Object.keys(MLM.TIPOS)) doTipos[tipo] = rapidoDe(tipo);
    /* o frete em qualquer preço, pra quem PREVÊ (`precoPelaMargem` › prever): com o frete grátis do TIPO pedido — o mesmo que a conta confirmada usa logo abaixo. Prever com o do anúncio
       de referência e confirmar com o do tipo fazia o preço pela margem sair mais alto que o necessário (Codex #2610). Sem dizer o tipo, vale o de referência */
    if (e.guardarFrete) e.guardarFrete((preco, tipo) => MLM.freteDaTabela({ pesoG: e.pesoG, preco, nivel: l.nivel, logistica: ref.logistica, rapido: Object.prototype.hasOwnProperty.call(doTipos, tipo) ? doTipos[tipo] : rapido }));
    /* simulando um preço abaixo de R$ 79 num SKU cujo anúncio de referência custa R$ 79 ou mais: o aviso diz DE QUEM é a conta com o envio comum — o tipo que tem anúncio
       próprio abaixo de R$ 79 com o frete grátis ligado sai com ele, e o aviso não pode dizer o contrário */
    const comuns = Object.keys(MLM.TIPOS).filter((t) => !doTipos[t]);
    if (e.preco < PISO && comuns.length && ref.preco != null && ref.preco >= PISO) avisos.push('abaixo de R$ 79 o frete grátis rápido é opcional: a conta ' + (comuns.length < Object.keys(MLM.TIPOS).length ? 'do ' + comuns.map((t) => MLM.TIPOS[t]).join(' e do ') + ' ' : '') + 'é com o envio comum (se for oferecer frete grátis, o envio é o da coluna de R$ 79)');
    const tipos = {}, mb = e.motoboy ? e.motoboy.ml : undefined;
    const tarifaDe = async (tipo, logistica) => {
      const q = MLM.consultaDaTarifa({ site: l.site, categoria: ref.categoria, tipo, preco: e.preco, logistica });
      return q ? pedir(q.caminho + '?' + q.consulta) : { erro: 'não deu pra montar a consulta da tarifa' };
    };
    for (const tipo of Object.keys(MLM.TIPOS)) {
      const [r, rf] = await Promise.all([tarifaDe(tipo, ref.logistica), mb === undefined ? null : tarifaDe(tipo, 'self_service')]);
      const doTipo = doTipos[tipo];
      const m = MLM.margemNoPreco({ preco: e.preco, custo: e.custo, aliquota: e.aliquota, tipo, logistica: ref.logistica,
        resposta: r.corpo || null, pesoG: e.pesoG, nivel: l.nivel, rapido: doTipo });
      if (!m.ok && r.erro) m.falta = m.falta.map((f) => (/^tarifa/.test(f) ? 'tarifa (' + r.erro + ')' : f));
      if (rf) {
        m.flex = FLEX.noML({ preco: e.preco, custo: e.custo, aliquota: e.aliquota, tipo, resposta: rf.corpo || null, pesoG: e.pesoG, motoboy: mb, frete_gratis: doTipo });
        if (!m.flex.ok && rf.erro) m.flex.falta = m.flex.falta.map((f) => (f === 'tarifa' ? 'a tarifa do Flex (' + rf.erro + ')' : f));
      }
      tipos[tipo] = m;
    }
    return Object.assign({ ok: Object.values(tipos).some((t) => t.ok), tipo_do_anuncio: ref.tipo, logistica: ref.logistica, categoria: ref.categoria,
      classico: tipos.gold_special, premium: tipos.gold_pro, avisos }, base);
  }

  /* SHOPEE e TIKTOK num preço: a tarifa pela regra oficial; o frete do envio pelo marketplace não é cobrado do vendedor
     na regra (o que a regra NÃO inclui vai dito) */
  function pelaRegra(canal, e) {
    const t = REGRA.tarifaPelaRegra({ canal, preco: e.preco, unidades: 1, dia: e.dia, seguro_envio: canal === 'shopee' && e.seguroShopee === true });
    if (!t.ok) return { ok: false, falta: ['a regra da tarifa (' + t.motivo + ')'] };
    const m = margemUnitaria({ preco: e.preco, custo: e.custo, aliquota: e.aliquota, folga_imposto_pp: 0,
      tarifa: { valor: t.valor, preco_ref: t.preco_ref, fonte: t.fonte },
      frete: { valor: 0, preco_ref: e.preco, fonte: 'o envio pelo marketplace não é cobrado do vendedor na regra' } });
    if (!m.ok) return { ok: false, falta: m.falta, tarifa: t.valor, partes: t.partes };
    return { ok: true, preco: m.preco, mc: m.mc, mc_pct: m.mc_pct, componentes: m.componentes, partes: t.partes, faixa: t.faixa, frete_na_taxa: true, frete_texto: t.frete_texto, regra_desde: t.desde, conferida: t.conferida,
      nao_inclui: t.nao_inclui, avisos: t.avisos,
      ...(canal === 'shopee' && e.motoboy ? { flex: FLEX.naShopee({ preco: e.preco, custo: e.custo, aliquota: e.aliquota, motoboy: e.motoboy.shopee }, t.valor) } : {}) };
  }

  /* AMAZON: a comissão é da categoria dela, e a que se conhece é a do Mercado Livre: a do anúncio; sem anúncio, a marcada no cadastro do Bling; sem ela, a
     que o ML prevê pelo nome. O caminho inteiro dela diz a da Amazon (lib/amazon-margem › categoriaPeloML).
     → { ok, chave, de, caminho } | { ok: false, motivo } */
  async function categoriaNaAmazon(e) {
    const k = [e.sku, e.categoriaML || '', e.titulo || ''].join('|'), g = amazon.get(k);
    if (g && (agora() - g.em) < VALE_A_LOJA_MS) return g.r;
    const nao = (motivo) => ({ ok: false, motivo });
    const l = await lojaML(); if (!l.ok) return nao(l.motivo);
    const a = await anunciosDoSku(l, e.sku); if (!a.ok) return nao(a.motivo);
    const com = a.anuncios.filter((x) => x.categoria), ref = com.find((x) => x.situacao === 'active') || com[0];
    let id = ref ? ref.categoria : null, de = 'do anúncio no Mercado Livre';
    if (!ref && a.anuncios.length) return nao('o Mercado Livre não mandou a categoria do anúncio');
    if (!ref && a.incompleta) return nao('o Mercado Livre não mostrou o anúncio deste SKU');
    if (!ref) {
      const marcada = categoriaMarcada(l, e);
      const p = marcada ? { ok: true, categoria: marcada } : await categoriaPrevista(l, e.titulo); if (!p.ok) return nao(p.motivo);
      id = p.categoria; de = marcada ? 'marcada no cadastro do Bling' : 'que o Mercado Livre prevê pelo nome';
    }
    const c = await pedir('/categories/' + id), nomes = c.corpo && Array.isArray(c.corpo.path_from_root) ? c.corpo.path_from_root.map((x) => (x && typeof x.name === 'string' ? x.name : '')).filter(Boolean) : [];
    if (!nomes.length) return nao('o Mercado Livre não disse o nome da categoria (' + (c.erro || 'veio sem o caminho') + ')');
    const chave = categoriaPeloML(nomes), caminho = nomes.join(' › ').replace(/[\u0000-\u001f<>]/g, ' ').slice(0, 160);
    if (!chave) return nao('não sei a comissão da Amazon pra "' + caminho + '"');
    const r = { ok: true, chave, de, caminho };
    if (amazon.size >= MAX_PREVISTAS) amazon.clear();
    amazon.set(k, { em: agora(), r });
    return r;
  }
  const naAmazon = (e, preco, categoria) => margemNaAmazon({ preco, custo: e.custo, pesoG: e.pesoG, cm3: e.cm3, aliquota: e.aliquota, dia: e.dia, categoria, vantagensPct: e.amazonVantagens });

  async function doProduto(e) {
    const x = e || {};
    const sku = String(x.sku == null ? '' : x.sku).trim();
    const out = { sku, canais: {} };
    if (!sku) { out.erro = 'sem o SKU'; return out; }
    const p = x.precos && typeof x.precos === 'object' ? x.precos : {};
    const comum = { sku, titulo: x.titulo, categoriaML: x.categoriaML, custo: x.custo, pesoG: x.pesoG, aliquota: x.aliquota, dia: x.dia, seguroShopee: x.seguroShopee, motoboy: x.motoboy || null };
    for (const canal of ['ml', 'shopee', 'tiktok', 'magalu', 'amazon']) {
      if (p[canal] == null || p[canal] === '') continue;
      const preco = precoOk(p[canal]);
      if (preco == null) { out.canais[canal] = { ok: false, falta: ['preco'] }; continue; }
      if (canal === 'ml') out.canais.ml = Object.assign({ preco }, await noML(Object.assign({ preco }, comum)));
      else if (canal === 'magalu') out.canais.magalu = Object.assign({ preco }, margemNoMagalu({ preco, custo: x.custo, pesoG: x.pesoG, cm3: x.cm3, aliquota: x.aliquota, dia: x.dia, loja: x.lojaMagalu, com50: x.magaluCom50 === true, motoboy: x.motoboy ? x.motoboy.magalu : undefined }));
      else if (canal === 'amazon') out.canais.amazon = Object.assign({ preco }, naAmazon(x, preco, await categoriaNaAmazon({ sku, titulo: x.titulo, categoriaML: x.categoriaML })));
      else out.canais[canal] = Object.assign({ preco }, pelaRegra(canal, Object.assign({ preco }, comum)));
    }
    return out;
  }

  /* o caminho de volta (lib/preco-pela-margem): do lucro que se quer pro preço de venda, canal a canal.
     e: os mesmos dados do `doProduto` sem os preços, mais `alvo` (e `em`: 'pct', % sobre o preço de venda, ou 'rs', reais por unidade) e `canais` → { sku, alvo, em, canais: { [canal]: { ok, preco_por,
     preco_de, mc, mc_pct, aproximado } | { ok: false, falta, maximo? } } }. No Mercado Livre são DOIS preços (2.1.44, o dono: "deixar 2 caixinhas de
     preço, pra eu saber a quanto vender no clássico, e a qto vender no PRemium"): `classico` e `premium`; o de cima é o do Premium (Toolbox 2.1.43). */
  async function precoPelaMargem(e) {
    const x = e || {}, sku = String(x.sku == null ? '' : x.sku).trim(), em = x.em === 'rs' ? 'rs' : 'pct', alvo = PRECO.alvoOk(x.alvo, x.em || 'pct'), out = { sku, alvo, em, canais: {} };
    const custo = Number(x.custo);
    for (const canal of Array.isArray(x.canais) ? x.canais : []) {
      const falta = !sku ? 'o SKU' : alvo == null ? (em === 'rs' ? 'o lucro pedido (até R$ ' + PRECO.ALVO_RS_MAX + ')' : 'o lucro pedido (de ' + PRECO.ALVO_MIN + '% a ' + PRECO.ALVO_MAX + '%)') : !(custo > 0) ? 'custo' : null;
      if (falta) { out.canais[canal] = { ok: false, falta: [falta] }; continue; }
      const o = { alvo, em, custo };
      if (canal === 'ml') {
        let freteEm = null;   /* o frete da tabela oficial em qualquer preço e tipo, com a logística, o peso e a reputação da 1ª resposta (30/12: e o frete grátis do anúncio DAQUELE tipo) */
        const memoria = {}, NOMES = { gold_pro: 'premium', gold_special: 'classico' }, sabidas = { gold_pro: new Map(), gold_special: new Map() };
        const achar = (tipo) => PRECO.perguntar(Object.assign({ sabidas: Array.from(sabidas[tipo]),
          conta: async (preco) => {
            const r = await noML(Object.assign({}, x, { sku, preco, memoria, motoboy: null, guardarFrete: (f) => { freteEm = f; } }));
            for (const t of Object.keys(NOMES)) if (r[NOMES[t]] && r[NOMES[t]].ok) sabidas[t].set(preco, r[NOMES[t]]);   /* cada consulta traz os dois tipos */
            return r[NOMES[tipo]] || { ok: false, falta: r.falta };
          },
          prever: (preco, t) => { const f = freteEm(preco, tipo); return !f.ok ? { ok: false, falta: ['frete (' + f.motivo + ')'] } : margemUnitaria({ preco, custo, aliquota: x.aliquota, folga_imposto_pp: 0,
            tarifa: { valor: Math.floor(preco * t.pct + t.fixa * 100 + 1e-6) / 100, preco_ref: preco, fonte: 'prevista' }, frete: { valor: f.valor, preco_ref: preco, fonte: f.fonte } }); } }, o));
        const premium = await achar('gold_pro'), classico = await achar('gold_special');
        out.canais.ml = Object.assign({}, premium, { classico, premium });
      } else if (canal === 'magalu') out.canais.magalu = PRECO.varrer(Object.assign({ conta: (preco) => margemNoMagalu({ preco, custo, pesoG: x.pesoG, cm3: x.cm3, aliquota: x.aliquota, dia: x.dia, loja: x.lojaMagalu, com50: x.magaluCom50 === true }) }, o));
      else if (canal === 'amazon') { const cat = await categoriaNaAmazon({ sku, titulo: x.titulo, categoriaML: x.categoriaML }); out.canais.amazon = PRECO.varrer(Object.assign({ conta: (preco) => naAmazon(x, preco, cat) }, o)); }
      else if (canal === 'shopee' || canal === 'tiktok') out.canais[canal] = PRECO.varrer(Object.assign({ conta: (preco) => pelaRegra(canal, Object.assign({}, x, { sku, preco, motoboy: null })) }, o));
      else out.canais[canal] = { ok: false, falta: ['a tabela de taxas deste marketplace'] };
    }
    return out;
  }

  return { doProduto, precoPelaMargem, lojaML };
}

module.exports = { criar, MAX_ANUNCIOS, LOGISTICA_SEM_ANUNCIO };
