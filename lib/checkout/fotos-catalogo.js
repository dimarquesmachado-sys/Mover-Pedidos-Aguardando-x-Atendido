'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   AS FOTOS DOS PRODUTOS, DE UMA FONTE SÓ — a madrugada de cada empresa (07/12/2026)

   O dono (AMB, SKU CM5: a foto trocada no Bling "semana passada" e o dashboard com uma "de uns meses"): "se tem como a cada 15
   dias criar uma rotina de madrugada pra atualizar essas fotos … pra imagem ficar certinha depois no WMS também além do
   dashboard … e fazer lib multiempresa"; "pq não pega tudo de um lugar?"; "ahh gostei, todo dia. perfeito"; "será q não é bom
   ter 1 rotina a cada 15 dias só pra garantir tb".

   A FONTE: o índice do catálogo de cada empresa (o arquivo em que o checkout acha produto por EAN e por nome — o WMS e a busca
   já tiram a foto dele). Esta peça lê a foto no Bling e grava nele — e no cache de fotos do dashboard e do Plano de Compra
   (`_prod_compra.json`, que guardava a achada pra sempre). Só a foto: nome, EAN, kit e o resto do índice ficam como estão (a
   reindexação completa refaz o índice do zero e, no modo rápido, perde a marca de kit da varredura profunda — por isso não é
   ela que roda aqui).
     · TODA NOITE: os produtos ALTERADOS no Bling desde a véspera da última noite que deu certo (`dataAlteracaoInicial`) —
       poucas páginas;
     · A CADA 15 DIAS (e na 1ª vez, e quando o admin pede na hora): TODOS, depois dos alterados — a garantia: não se sabe se o
       Bling marca o produto como alterado quando só a foto muda. As duas contas ficam separadas no status: a foto nova que só
       a varredura completa achou é a que a lista dos alterados não trouxe.
   O Bling devolve 100 produtos por página, já com a foto (`primeiraImagem` da listagem): a Girassol (~9 mil) dá ~90 chamadas.
   O que a peça NÃO faz:
     · não apaga foto: produto que veio sem foto (o kit cuja foto é a do componente, a foto que o Bling não mandou) fica com a
       que tinha;
     · não cria registro no cache do dashboard: só troca a foto de quem o dashboard já pediu (e carimba `ts_img` — a conferência
       dele, de 15 em 15 dias, fica pra quem não está no catálogo);
     · página que o Bling não responde, ou responde sem a lista de produtos: nada daquela passada é gravado e a noite não avança
       (a próxima cobre desde antes); a lista que para no teto de páginas também não avança a noite.

   criar({ blingGet, primeiraImagem, lerIndice, EAN_INDEX_FILE, CACHE_DIR, readJson, writeJson, agora?, dorme?, pausaMs? })
     → { rodar({ completa? }) → resultado | 'PULADO: …' (lança se o Bling ou o disco falham), estado(), alteradosDesde(dia) }
   texto(resultado) → a linha da etapa da madrugada
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const { linkBom } = require('./galpao-foto-indice');

const ARQ_ESTADO = '_fotos_catalogo.json';
const COMPLETA_DIAS = 15;
const POR_PAGINA = 100, MAX_PAGINAS = 500;   /* (o mesmo teto da indexação completa) */
const DIA_MS = 86400000;

/* o dia em São Paulo (AAAA-MM-DD) — o Bling filtra a alteração na hora dele */
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();

function criar(o) {
  for (const n of ['blingGet', 'primeiraImagem', 'lerIndice', 'EAN_INDEX_FILE', 'CACHE_DIR', 'readJson', 'writeJson']) {
    if (!o || o[n] == null) throw new Error('lib/checkout/fotos-catalogo: falta ' + n);
  }
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700;
  const arqEstado = path.join(o.CACHE_DIR, ARQ_ESTADO), arqDash = path.join(o.CACHE_DIR, '_prod_compra.json');
  let rodando = false;

  /* o Bling, página por página → { fotos: Map(SKU → foto), produtos, paginas, inteira }. `desde` (AAAA-MM-DD): só os alterados
     desde esse dia. O mesmo SKU em dois cadastros (multiloja): vale o primeiro que tem foto */
  async function ler(desde) {
    const fotos = new Map();
    let produtos = 0, paginas = 0;
    for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
      const r = await o.blingGet('/produtos?pagina=' + pg + '&limite=' + POR_PAGINA + (desde ? '&dataAlteracaoInicial=' + encodeURIComponent(desde + ' 00:00:00') : ''));
      if (!r || !r.ok) throw new Error('o Bling não respondeu a página ' + pg + ' (HTTP ' + ((r && r.status) || '?') + ') — nenhuma foto trocada nesta passada');
      /* (07/12, Codex #1171: a resposta sem a lista — o JSON que não lê vem `ok` com `data: null` — não é o fim do catálogo) */
      const lista = r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!lista) throw new Error('o Bling respondeu a página ' + pg + ' sem a lista de produtos — nenhuma foto trocada nesta passada');
      paginas++;
      for (const it of lista) {
        if (!it) continue;
        produtos++;
        const k = chave(it.codigo);
        let f = '';
        try { f = linkBom(o.primeiraImagem(it)); } catch (e) { f = ''; }
        if (k && f && !fotos.has(k)) fotos.set(k, f);
      }
      if (lista.length < POR_PAGINA) return { fotos, produtos, paginas, inteira: true };
      await dorme(pausa);
    }
    return { fotos, produtos, paginas, inteira: false };
  }

  /* as fotos lidas → o índice e o cache do dashboard, só onde a foto mudou → { indice, dashboard } (quantos produtos) */
  function aplicar(fotos) {
    const t = agora(), noIndice = new Set(), noDash = new Set();
    const idx = o.lerIndice();
    if (idx && typeof idx === 'object') {
      for (const k of Object.keys(idx)) {
        const it = idx[k];
        if (!it || typeof it !== 'object' || !it.sku) continue;
        const f = fotos.get(chave(it.sku));
        if (f && it.img !== f) { it.img = f; noIndice.add(chave(it.sku)); }
      }
      if (noIndice.size && o.writeJson(o.EAN_INDEX_FILE, idx) === false) throw new Error('não consegui gravar o índice do catálogo (disco?)');
    }
    const pc = o.readJson(arqDash, {});
    let mexeu = false;
    if (pc && typeof pc === 'object') {
      for (const sk of Object.keys(pc)) {
        const c = pc[sk], f = fotos.get(chave(sk));
        if (!f || !c || typeof c !== 'object') continue;
        if (c.img !== f) { c.img = f; noDash.add(chave(sk)); }
        c.ts_img = t;   /* (a foto conferida agora: o dashboard não vai ao Bling por ela) */
        c.foto_cod = true;   /* (29/12: achada pelo código deste SKU — se ele sair do Bling, a foto fica: rotas-painel-produto-fotos) */
        mexeu = true;
      }
      if (mexeu && o.writeJson(arqDash, pc) === false) throw new Error('não consegui gravar as fotos do dashboard (disco?)');
    }
    return { indice: noIndice.size, dashboard: noDash.size };
  }

  const lerEstado = () => { const e = o.readJson(arqEstado, {}); return e && typeof e === 'object' ? e : {}; };

  async function rodar(op) {
    if (rodando) return 'PULADO: as fotos do catálogo já estão sendo atualizadas';
    rodando = true;
    try {
      const est = lerEstado(), t = agora(), em = new Date(t).toISOString();
      const r = { em };
      /* toda noite: os alterados desde a véspera da última noite que deu certo (a 1ª vez: desde ontem) */
      const desde = diaSP((Date.parse(est.diaria_em) || t) - DIA_MS);
      const d = await ler(desde);
      r.alterados = Object.assign({ desde, produtos: d.produtos, com_foto: d.fotos.size, paginas: d.paginas, inteira: d.inteira }, aplicar(d.fotos));
      if (d.inteira) est.diaria_em = em;   /* (a lista que parou no teto: a próxima noite lê de novo desde o mesmo dia) */
      est.ultima = r;
      if (o.writeJson(arqEstado, est) === false) throw new Error('não consegui gravar o andamento das fotos (disco?)');
      /* a cada 15 dias (a 1ª vez, ou pedida agora): todos */
      const ultimaCompleta = Date.parse(est.completa_em);
      if ((op && op.completa === true) || !(ultimaCompleta > t - COMPLETA_DIAS * DIA_MS)) {
        await dorme(pausa);
        const c = await ler(null);
        r.completa = Object.assign({ produtos: c.produtos, com_foto: c.fotos.size, paginas: c.paginas, inteira: c.inteira }, aplicar(c.fotos));
        if (c.inteira) est.completa_em = em;
        est.ultima = r;
        if (o.writeJson(arqEstado, est) === false) throw new Error('não consegui gravar o andamento das fotos (disco?)');
      }
      return r;
    } finally { rodando = false; }
  }

  /* o dono: "acabei de alterar a foto no CM5 … consegue pesquisar e ver se o Bling sinalizou?" — o que o Bling dá como ALTERADO
     desde o dia `desde` (AAAA-MM-DD), sem gravar nada: até 3 páginas (300 produtos) → { ok, desde, skus: [{ sku, foto }], mais } */
  async function alteradosDesde(desde) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(desde || ''))) return { ok: false, erro: 'a data é AAAA-MM-DD' };
    const skus = [];
    for (let pg = 1; pg <= 3; pg++) {
      const r = await o.blingGet('/produtos?pagina=' + pg + '&limite=' + POR_PAGINA + '&dataAlteracaoInicial=' + encodeURIComponent(desde + ' 00:00:00'));
      if (!r || !r.ok) return { ok: false, erro: 'o Bling não respondeu (HTTP ' + ((r && r.status) || '?') + ')', desde, skus };
      const lista = r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!lista) return { ok: false, erro: 'o Bling respondeu sem a lista de produtos', desde, skus };
      for (const it of lista) {
        if (!it) continue;
        let f = '';
        try { f = linkBom(o.primeiraImagem(it)); } catch (e) { f = ''; }
        skus.push({ sku: String(it.codigo || ''), foto: f || null });
      }
      if (lista.length < POR_PAGINA) return { ok: true, desde, skus, mais: false };
      await dorme(pausa);
    }
    return { ok: true, desde, skus, mais: true };
  }

  function estado() {
    const e = lerEstado();
    const completa = Date.parse(e.completa_em);
    return { rodando, alterados_em: e.diaria_em || null, completa_em: e.completa_em || null,
      proxima_completa: completa > 0 ? new Date(completa + COMPLETA_DIAS * DIA_MS).toISOString() : null, ultima: e.ultima || null };
  }

  return { rodar, estado, alteradosDesde };
}

const n = (x) => Number(x || 0).toLocaleString('pt-BR');
const dataBR = (d) => String(d || '').split('-').reverse().join('/');
function texto(r) {
  if (typeof r === 'string') return r;
  if (!r || !r.alterados) return 'sem resultado';
  const a = r.alterados;
  let s = 'alterados no Bling desde ' + dataBR(a.desde) + ': ' + n(a.produtos) + ' produto(s), ' + n(a.indice) + ' foto(s) nova(s) no catálogo, ' + n(a.dashboard) + ' no dashboard' +
    (a.inteira === false ? ' ⚠️ parou no teto de ' + MAX_PAGINAS + ' páginas (a próxima noite lê de novo)' : '');
  if (r.completa) {
    const c = r.completa;
    s += ' · varredura completa (' + COMPLETA_DIAS + ' dias): ' + n(c.produtos) + ' produto(s), ' + n(c.indice) + ' foto(s) nova(s) no catálogo e ' + n(c.dashboard) +
      ' no dashboard que a lista dos alterados não trouxe' + (c.inteira ? '' : ' ⚠️ parou no teto de ' + MAX_PAGINAS + ' páginas');
  }
  return s;
}

module.exports = { criar, texto, ARQ_ESTADO, COMPLETA_DIAS, MAX_PAGINAS };
