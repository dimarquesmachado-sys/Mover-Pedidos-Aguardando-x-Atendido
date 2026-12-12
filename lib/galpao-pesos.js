'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-pesos.js — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (12/12/2026 — passos 5 e 6 do WMS, docs/NORTE-WMS.md)

   O dono (08/12): "peso tem q ser considerado no futuro no nosso WMS tambem"; (12/12) os limites do porta-palete por apartamento,
   por nível e por módulo, e a pergunta: "Hj ja da pra saber os pesos e termos uma noção de cada predio? Depois a gente define os
   limites?". Esta peça é o primeiro passo: saber o peso de cada produto que está no galpão. O mapa (o peso de cada apartamento,
   nível e prédio) e os limites vêm depois, em cima dela.

   DE ONDE VEM: o detalhe do produto no Bling (GET /produtos/{id} → `pesoBruto` e `pesoLiquido`, em kg — o que o cadastro diz; a
   casa já usa o `pesoBruto` no frete do Magalu, lib/checkout/magalu-frete). O id é o que a contagem guarda em cada produto
   (lib/galpao-estoque › resumo). Só os produtos CONTADOS com alguma peça no galpão — o resto não pesa em estrutura nenhuma.
   QUANDO: de madrugada (a etapa da noturna da empresa — a cota do Bling é da conta, e a rotina pesada é fora do horário do
   galpão), um produto por vez, pelo porteiro do Bling, no máximo MAX_POR_NOITE por noite (o resto, na próxima). CADA PRODUTO É
   LIDO UMA VEZ; depois, só o que o Bling dá como ALTERADO (o dono: "vai pegar mta cota. A gte nao tinha feito um negócio de pegar
   ean de produto sku q tivesse tido só alteração? Nao da pra fazer igual?" — o mesmo das fotos do catálogo, lib/checkout/
   fotos-catalogo: a lista dos produtos alterados desde a véspera da última noite que deu certo, `dataAlteracaoInicial`, 100 por
   página — poucas páginas). O peso guardado de um produto ALTERADO ganha a marca `alterado` (pelo SKU ou pelo id do Bling — o SKU
   renomeado no Bling continua com o mesmo id), esteja ele contado agora ou não; o contado com a marca é relido (antes dos nunca
   lidos), e a leitura tira a marca. Codex #1260: a marca é o que guarda o andamento — com mais alterados que o teto da noite, a
   próxima lê os que faltaram (não os mesmos de novo); o produto zerado que mudou no Bling é relido quando voltar ao galpão; e a
   noite avança assim que a lista veio inteira. A lista que NÃO veio (o Bling não respondeu uma página) não avança: a próxima pede
   desde antes. A que bateu no teto de páginas (5 mil alterados: a reindexação de tudo) marca TODOS os guardados — relidos aos
   poucos, no teto de cada noite — e avança. O arquivo de pesos de antes desta regra (sem `alterados_em`, Codex #1260): a lista
   pede desde a véspera do peso mais antigo guardado.

   O QUE SE GUARDA (no arquivo da empresa, galpao-pesos.json): por produto (a chave da contagem) { id, bruto, liquido, em } — o
   que o Bling mandou, em kg. Zero, negativo ou sem o campo: `null` — SEM PESO (número errado é pior que ausente: quem mostra diz
   "sem peso", nunca 0 kg). O produto que o Bling diz que não existe (404/400/422 — o cadastro apagado) fica `nao_achado`.
   O QUE NÃO VIRA RESPOSTA: o Bling que não responde (sem rede, 429, 5xx, a resposta sem o produto) PÁRA a noite — o que já foi
   lido fica gravado, o resto vai na próxima, e a etapa diz por quê. O arquivo que não lê não vira "nenhum peso": a rodada não
   grava em cima (apagaria o que foi lido) e diz o erro.

   criar({ CACHE_DIR, blingGet, estoque?, agora?, dorme?, pausaMs?, maxPorNoite? })
     → { rodar() → resultado | 'PULADO: …', pesos(chaves?) → { ok, pesos } | erro, estado() → { ok, … } | erro }
   texto(resultado) → a linha da etapa da madrugada
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { criar: criarEstoque } = require('./galpao-estoque');

const ARQUIVO = 'galpao-pesos.json';
const MAX_POR_NOITE = 1500;   /* (a Girassol tem ~9 mil SKUs no Bling; o galpão conta menos — em poucas noites todos têm peso) */
const POR_PAGINA = 100, MAX_PAGINAS = 50;   /* (a lista dos alterados: 5 mil produtos alterados num dia é a reindexação de tudo — aí a noite não avança) */
const DIA_MS = 86400000;
/* o dia em São Paulo (AAAA-MM-DD) — o Bling filtra a alteração na hora dele (como lib/checkout/fotos-catalogo) */
const diaSP = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN);
/* o peso do Bling em kg → número | null (sem peso). Sem arredondar pra 3 casas: a peça de 0,4 g viraria 0 kg (o "sem peso" que vira zero) */
const pesoDe = (v) => { const n = num(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 1e6) / 1e6 : null; };
const DEFINITIVO = new Set([400, 404, 422]);

function criar(o) {
  if (!o || !o.CACHE_DIR || typeof o.blingGet !== 'function') throw new Error('lib/galpao-pesos: falta CACHE_DIR ou blingGet');
  const arquivo = path.join(o.CACHE_DIR, ARQUIVO);
  const estoque = o.estoque || criarEstoque({ arquivo: path.join(o.CACHE_DIR, 'galpao-estoque.json') });
  const agora = typeof o.agora === 'function' ? o.agora : () => Date.now();
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 400;
  const max = Number(o.maxPorNoite) > 0 ? Math.floor(Number(o.maxPorNoite)) : MAX_POR_NOITE;
  let rodando = false;

  /* o arquivo → { skus, ultima } | null (não leu); o que não existe = nenhum peso ainda */
  function ler() {
    try {
      if (!fs.existsSync(arquivo)) return { skus: {}, ultima: null };
      const d = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      if (!d || typeof d.skus !== 'object' || Array.isArray(d.skus)) return null;
      return d;
    } catch (e) { return null; }
  }
  function gravar(d) {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    const tmp = arquivo + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, arquivo);
  }
  /* os produtos contados com alguma peça no galpão → [{ chave, id }] | o erro */
  function contados() {
    const r = estoque.resumo();
    if (!r || !r.ok) return { erro: (r && r.erro) || 'não consegui ler a contagem do galpão' };
    return { lista: r.produtos.filter((p) => p && p.total > 0).map((p) => ({ chave: p.chave, id: p.id != null && String(p.id).trim() ? String(p.id).trim() : null })) };
  }

  /* os produtos ALTERADOS no Bling desde `desde` (AAAA-MM-DD) → { chaves: Set, ids: Set, inteira } | { erro } — página por página */
  async function alteradosDesde(desde) {
    const chaves = new Set(), ids = new Set();
    for (let pg = 1; pg <= MAX_PAGINAS; pg++) {
      let r;
      try { r = await o.blingGet('/produtos?pagina=' + pg + '&limite=' + POR_PAGINA + '&dataAlteracaoInicial=' + encodeURIComponent(desde + ' 00:00:00')); } catch (e) { r = null; }
      if (!r || !r.ok) return { erro: 'o Bling não respondeu a página ' + pg + ' dos alterados (HTTP ' + ((r && r.status) || '?') + ')' };
      const lista = r.data && Array.isArray(r.data.data) ? r.data.data : null;
      if (!lista) return { erro: 'o Bling respondeu a página ' + pg + ' dos alterados sem a lista de produtos' };
      for (const it of lista) {
        if (it && it.codigo != null && String(it.codigo).trim()) chaves.add(String(it.codigo).trim().toUpperCase());
        if (it && it.id != null && String(it.id).trim()) ids.add(String(it.id).trim());
      }
      if (lista.length < POR_PAGINA) return { chaves, ids, inteira: true };
      await dorme(pausa);
    }
    return { chaves, ids, inteira: false };
  }

  /* A RODADA DA MADRUGADA → { lidos, com_peso, sem_peso, nao_achados, sem_id, faltam, alterados?, alterados_todos?, parou?, alterados_parou? } |
     'PULADO: …' (lança se a contagem ou o arquivo não leem) */
  async function rodar() {
    if (rodando) return 'PULADO: os pesos já estão sendo lidos';
    rodando = true;
    try {
      const c = contados();
      if (c.erro) throw new Error(c.erro);
      const d = ler();
      if (!d) throw new Error('não consegui ler os pesos guardados (' + ARQUIVO + ') — nada foi lido do Bling');
      const hoje = diaSP(agora());
      /* o que mudou no Bling desde a véspera da última noite que avançou; o arquivo de antes desta regra (pesos guardados, sem a
         noite): desde a véspera do peso mais antigo; nenhum peso guardado: não precisa (tudo é "nunca lido") */
      const guardados = Object.keys(d.skus).filter((k) => d.skus[k] && typeof d.skus[k] === 'object');
      const marcar = (k) => { d.skus[k].alterado = true; };
      let desde = null, altErro = null, todos = null;   /* (todos: por que relê todos os guardados) */
      if (d.alterados_em) desde = diaSP(Date.parse(d.alterados_em + 'T12:00:00Z') - DIA_MS);
      else if (guardados.length) {
        const ems = guardados.map((k) => Date.parse(d.skus[k].em));
        if (ems.every(Number.isFinite)) desde = diaSP(Math.min.apply(null, ems) - DIA_MS); else todos = 'peso guardado sem a hora da leitura';
      }
      if (desde) {
        const a = await alteradosDesde(desde);
        if (a.erro) altErro = a.erro;
        else if (!a.inteira) todos = 'a lista dos alterados passou de ' + (MAX_PAGINAS * POR_PAGINA) + ' produtos';
        else guardados.forEach((k) => { if (a.chaves.has(k) || a.ids.has(String(d.skus[k].id))) marcar(k); });
      }
      if (todos) guardados.forEach(marcar);
      if (!altErro) d.alterados_em = hoje;   /* (a marca guarda o que falta reler: a noite avança com a lista inteira) */
      /* o que ler: sem id não dá (o produto contado antes de a contagem guardar o id — conta como `sem_id`); os NUNCA LIDOS primeiro
         (ou de outro cadastro: o id não bate — sem peso nenhum é pior que o peso talvez velho), depois os ALTERADOS no Bling, do lido
         há mais tempo pro mais recente (a lista de duas noites seguidas repete a véspera: o relido ontem vai pro fim, Codex #1260) */
      const semId = c.lista.filter((p) => !p.id).length;
      const nunca = (p) => !d.skus[p.chave] || String(d.skus[p.chave].id) !== p.id;
      const lidoEm = (p) => (nunca(p) ? '' : String(d.skus[p.chave].em || ''));
      const fila = c.lista.filter((p) => p.id && (nunca(p) || d.skus[p.chave].alterado === true))
        .sort((a, b) => (nunca(b) ? 1 : 0) - (nunca(a) ? 1 : 0) || (lidoEm(a) < lidoEm(b) ? -1 : lidoEm(a) > lidoEm(b) ? 1 : 0) || (a.chave < b.chave ? -1 : 1));
      const qAlt = fila.filter((p) => !nunca(p)).length;
      const r = Object.assign({ contados: c.lista.length, lidos: 0, com_peso: 0, sem_peso: 0, nao_achados: 0, sem_id: semId, faltam: 0 },
        desde || qAlt ? { alterados: qAlt } : {}, todos ? { alterados_todos: todos } : {}, altErro ? { alterados_parou: altErro } : {});
      let i = 0;
      for (; i < fila.length && i < max; i++) {
        const p = fila[i];
        let resp;
        try { resp = await o.blingGet('/produtos/' + encodeURIComponent(p.id)); } catch (e) { resp = { ok: false, status: 0, erro: e.message }; }
        const em = new Date(agora()).toISOString();
        if (resp && !resp.ok && DEFINITIVO.has(resp.status)) {
          d.skus[p.chave] = { id: p.id, bruto: null, liquido: null, nao_achado: true, em };
          r.nao_achados++; r.lidos++;
        } else {
          const prod = resp && resp.ok && resp.data && resp.data.data && typeof resp.data.data === 'object' ? resp.data.data : null;
          if (!prod) { r.parou = 'o Bling não respondeu o produto ' + p.chave + ' (HTTP ' + ((resp && resp.status) || '?') + ') — o resto fica pra próxima noite'; break; }
          const bruto = pesoDe(prod.pesoBruto), liquido = pesoDe(prod.pesoLiquido);
          d.skus[p.chave] = { id: p.id, bruto, liquido, em };
          if (bruto != null || liquido != null) r.com_peso++; else r.sem_peso++;
          r.lidos++;
        }
        if (r.lidos % 50 === 0) { d.ultima = Object.assign({ em: new Date(agora()).toISOString(), parcial: true }, r); gravar(d); }
        if (i + 1 < fila.length && i + 1 < max) await dorme(pausa);
      }
      r.faltam = fila.length - r.lidos;
      d.ultima = Object.assign({ em: new Date(agora()).toISOString() }, r);
      gravar(d);
      return r;
    } finally { rodando = false; }
  }

  /* os pesos guardados (de `chaves`, ou de todos) → { ok, pesos: { CHAVE: { bruto, liquido, em, nao_achado?, alterado? } } } | erro */
  function pesos(chaves) {
    const d = ler();
    if (!d) return { ok: false, erro: 'não consegui ler os pesos guardados' };
    const r = {};
    for (const k of (Array.isArray(chaves) ? chaves : Object.keys(d.skus))) {
      const x = d.skus[k];
      if (x) r[k] = Object.assign({ bruto: x.bruto, liquido: x.liquido, em: x.em }, x.nao_achado ? { nao_achado: true } : {}, x.alterado ? { alterado: true } : {});   /* (alterado: mudou no Bling e ainda não foi relido) */
    }
    return { ok: true, pesos: r };
  }

  /* o andamento (a tela do admin): quantos contados, quantos com peso, sem peso, não achados, sem id, a ler, e a última rodada */
  function estado() {
    const d = ler();
    if (!d) return { ok: false, erro: 'não consegui ler os pesos guardados' };
    const c = contados();
    if (c.erro) return { ok: false, erro: c.erro };
    let com = 0, sem = 0, nao = 0, aLer = 0, semId = 0;
    for (const p of c.lista) {
      const x = d.skus[p.chave];
      if (!p.id) { semId++; continue; }
      if (!x || String(x.id) !== p.id || x.alterado === true) { aLer++; continue; }   /* (a ler: o nunca lido e o alterado no Bling) */
      if (x.nao_achado) nao++; else if (x.bruto != null || x.liquido != null) com++; else sem++;
    }
    return { ok: true, rodando, contados: c.lista.length, com_peso: com, sem_peso: sem, nao_achados: nao, sem_id: semId, a_ler: aLer, alterados_em: d.alterados_em || null, ultima: d.ultima || null };
  }

  return { rodar, pesos, estado };
}

/* a linha da etapa da madrugada */
function texto(r) {
  if (typeof r === 'string') return r;
  if (!r || typeof r !== 'object') return 'sem resultado';
  return r.lidos + ' produto(s) lido(s) (' + r.com_peso + ' com peso, ' + r.sem_peso + ' sem peso no Bling' + (r.nao_achados ? ', ' + r.nao_achados + ' não achado(s)' : '') + ')' +
    (r.alterados != null ? ' · ' + r.alterados + ' alterado(s) no Bling' : '') + (r.alterados_todos ? ' · todos os pesos guardados são relidos aos poucos (' + r.alterados_todos + ')' : '') + (r.faltam ? ' · faltam ' + r.faltam : ' · todos os contados lidos') +
    (r.sem_id ? ' · ' + r.sem_id + ' sem o id do Bling na contagem' : '') + (r.parou ? ' · ⚠️ ' + r.parou : '') + (r.alterados_parou ? ' · ⚠️ ' + r.alterados_parou : '');
}

module.exports = { criar, texto, pesoDe, ARQUIVO, MAX_POR_NOITE };
