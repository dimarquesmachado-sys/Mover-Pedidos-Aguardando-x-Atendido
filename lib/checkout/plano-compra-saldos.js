'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   PLANO DE COMPRA — O SALDO DE CADA PRODUTO, LIDO EM LOTE (25/11/2026).

   O dono: "pegar alguma forma o estoque mais rápido imediato, espelhando do Bling, tem como, consome cota fazendo isso?"
   O plano perguntava o saldo ao Bling PRODUTO A PRODUTO (até 260 chamadas, um a dois minutos) e por isso guardava a
   resposta 12 horas — o saldo da tela podia estar meio dia atrasado.

   O Bling tem a consulta de saldo EM LOTE (`/estoques/saldos?idsProdutos[]=…`, a mesma que a contagem e o painel do
   checkout já usam, 40 produtos por chamada). Ela precisa do ID do produto, que não muda. Então:

     · o CADASTRO (id, nome, imagem) de cada SKU é resolvido uma vez e vale 30 dias;
     · o SALDO é relido em lote a cada cálculo, se o que está guardado tem mais de 5 minutos — 260 produtos = 7 chamadas.

   saldosDoPlano({ alvo, cache, blingGet, primeiraImagem, agora?, dormir? }) → Promise<{ cadastros, lotes, falhas, saldo_lido_em }>
       Preenche `saldo`, `img` e `nome` em cada item de `alvo` e atualiza `cache` (SKU → { id, img, nome, ts_cad, saldo, ts }).
       `ts` é QUANDO O SALDO FOI LIDO. Saldo com mais de 12 h não é usado (fica "sem saldo": número velho demais não é
       número). Lote que falha deixa o saldo anterior valendo (se ainda dentro das 12 h) — nunca vira zero.
       `saldo_lido_em` é a leitura MAIS ANTIGA entre os saldos usados (o que a tela pode afirmar de todos).
       Entrada antiga do cache (sem id, do formato de antes) continua valendo pelas 12 h dela; depois ganha o id.

   26/12/2026 (Codex A117) — O PRODUTO É CONFERIDO PELO CÓDIGO. A busca pegava o 1º resultado (`limite=1`) sem olhar o código que
   voltou: vindo outro produto (ou um cadastro EXCLUÍDO com o mesmo código — o caso do dono em lib/checkout/produto-ativo), o saldo
   dele aparecia no SKU pedido e o "lançar no Bling" mandava o id errado, por 30 dias. Agora vale só o cadastro com o MESMO código,
   nunca o excluído, o ativo na frente; dois cadastros válidos com o mesmo código = não sei qual é. O código que voltou fica guardado
   (`cod`): sem essa prova o cadastro é buscado de novo, e o lançamento recusa o item. Sem produto certo, o SKU fica sem saldo e
   `cad_motivo` diz por quê (na entrada do cache: `motivo`).

   28/12/2026 (Codex A124) — o código que já foi de um produto e não existe mais no Bling (SKU renomeado) guarda o id de antes em `foi`:
   lib/checkout/plano-compra-mesmo-produto junta as vendas dele na linha do código de hoje. Só vale a resposta que PROVA a ausência: página cheia
   sem o código, ou resultado sem código ou sem id, é "não sei" — o id de antes fica em `era` com `a_conferir`, e ninguém é juntado (Codex #2434).
   ───────────────────────────────────────────────────────────────────────────── */

const SALDO_FRESCO_MS = 5 * 60 * 1000;
const SALDO_MAXIMO_MS = 12 * 3600 * 1000;
const CADASTRO_MS = 30 * 24 * 3600 * 1000;
const POR_LOTE = 40;
const MAX_SKUS = 260;
const CADASTROS_POR_CODIGO = 10;   /* cabem na resposta: página cheia = pode haver outro fora dela */

const cod = (v) => String(v == null ? '' : v).trim();
const mesmoCodigo = (a, b) => cod(a) !== '' && cod(a).toUpperCase() === cod(b).toUpperCase();

/* o cadastro do SKU entre os que a busca devolveu → { produto } ou { produto: null, motivo } (motivo null = não existe) */
function cadastroDoSku(lista, sku) {
  const { _prodExcluido, _prodAtivo } = require('./produto-ativo');
  const achados = (lista || []).filter((p) => p && typeof p === 'object'), doSku = achados.filter((p) => p.id != null && mesmoCodigo(p.codigo, sku));
  if (achados.length >= CADASTROS_POR_CODIGO) return { produto: null, motivo: 'há cadastros demais com este código no Bling' };
  if (!doSku.length) return { produto: null, motivo: achados.length ? 'o Bling devolveu outro produto para este código' : null };
  const vivos = doSku.filter((p) => !_prodExcluido(p));
  if (!vivos.length) return { produto: null, motivo: 'o cadastro deste código está excluído no Bling' };
  let sobra = vivos.filter(_prodAtivo); if (!sobra.length) sobra = vivos;
  const iguais = sobra.filter((p) => cod(p.codigo) === cod(sku)); if (iguais.length) sobra = iguais;   /* "ab1" e "AB1" são dois: vale o que é igual letra por letra */
  if (new Set(sobra.map((p) => String(p.id))).size > 1) return { produto: null, motivo: 'há ' + sobra.length + ' cadastros com este código no Bling' };
  return { produto: sobra[0], motivo: null };
}

/* a busca prova que este código não existe mais: veio inteira (não encheu a página), cada resultado diz o código e o id, e nenhum é este */
const codigoSumiu = (lista, sku) => lista.length < CADASTROS_POR_CODIGO && lista.every((p) => p && p.id != null && cod(p.codigo) !== '' && !mesmoCodigo(p.codigo, sku));

function saldoDe(estoque) {
  if (!estoque) return null;
  const v = estoque.saldoVirtualTotal != null ? estoque.saldoVirtualTotal : estoque.saldoFisicoTotal;
  return (v != null && v !== '' && isFinite(Number(v))) ? Number(v) : null;
}

/* a entrada guardada tem o id, e ele foi conferido pelo código há menos de 30 dias */
function cadastroVale(c, sku, agora) { return !!(c && c.id != null && mesmoCodigo(c.cod, sku) && agora - (Number(c.ts_cad) || 0) < CADASTRO_MS); }

/* pergunta ao Bling qual é o produto deste código e guarda em cache[sku]. false = o Bling não respondeu (nada muda no cache) */
async function relerCadastro(sku, { cache, blingGet, img1, agora }) {
  const c = cache[sku];
  try {
    const rb = await blingGet('/produtos?codigo=' + encodeURIComponent(sku) + '&criterio=5&limite=' + CADASTROS_POR_CODIGO);
    /* o Bling não respondeu (limite, rede, erro): NÃO é "produto não existe" — não guarda nada e tenta no próximo cálculo */
    if (!(rb && rb.ok && rb.data && Array.isArray(rb.data.data))) return false;
    const { produto: it0, motivo } = cadastroDoSku(rb.data.data, sku);
    let saldo = null, img = null, nome = null, id = null, detalheFalhou = false;
    if (it0) {
      id = it0.id != null ? it0.id : null;
      nome = it0.nome || null;
      img = img1(it0);
      saldo = saldoDe(it0.estoque);
      if (img == null && id != null) {
        const dd = await blingGet('/produtos/' + id);
        const det = (dd && dd.ok && dd.data && dd.data.data) || null;
        if (det) { img = img1(det); if (saldo == null) saldo = saldoDe(det.estoque); } else detalheFalhou = true;
      }
    }
    /* o saldo que veio junto do cadastro é RESERVA: no Bling v3 o `estoque` da lista/detalhe é opcional e a fonte dedicada
       é o lote. Fica marcado como "já velho" (vai ser relido no lote logo abaixo) e só é usado se o lote falhar. */
    /* detalhe que FALHOU (≠ "produto sem imagem"): cadastro incompleto, vale só 12 h (não 30 dias) — a imagem é tentada de novo */
    const e = { id, img: img || null, nome: nome || null, ts_cad: detalheFalhou ? agora() - CADASTRO_MS + SALDO_MAXIMO_MS : agora(), saldo, ts: saldo != null ? agora() - SALDO_FRESCO_MS : 0 };
    /* recadastro do MESMO produto: a leitura de saldo que já estava guardada (mais nova que a reserva) não se perde —
       senão um lote que falhe logo depois deixaria o item "sem saldo" tendo um saldo válido de minutos atrás */
    if (id != null && c && c.saldo != null && (c.id == null || String(c.id) === String(id)) && (Number(c.ts) || 0) >= e.ts) { e.saldo = c.saldo; e.ts = c.ts; }
    if (id != null) e.cod = cod(it0.codigo); else if (motivo) e.motivo = motivo;
    if (id == null) {
      e.ts = agora();   /* não achou o produto: "sem saldo" vale as 12 h de sempre, sem perguntar de novo a cada cálculo */
      /* 28/12/2026 (Codex A124): o código não existe mais, mas já foi deste produto (conferido por ele) — foi renomeado. O id fica
         guardado: é o que prova que as vendas do código antigo são do mesmo produto */
      const era = c && c.id != null && mesmoCodigo(c.cod, sku) ? c.id : (c && c.id == null ? (c.foi != null ? c.foi : c.era) : null);
      if (era != null && codigoSumiu(rb.data.data, sku)) { e.foi = era; e.motivo = 'o SKU foi trocado no Bling: este código não existe mais'; }
      else if (era != null && !rb.data.data.some((p) => p && mesmoCodigo(p.codigo, sku))) { e.era = era; e.a_conferir = true; if (!e.motivo) e.motivo = 'a busca deste código no Bling voltou incompleta'; }
    }
    cache[sku] = e;
    return true;
  } catch (err) { return false; }
}

async function saldosDoPlano(o) {
  const alvo = (o.alvo || []).slice(0, MAX_SKUS), cache = o.cache, blingGet = o.blingGet;
  const agora = typeof o.agora === 'function' ? o.agora : Date.now;
  const dormir = typeof o.dormir === 'function' ? o.dormir : (ms) => new Promise((r) => setTimeout(r, ms));
  const img1 = typeof o.primeiraImagem === 'function' ? o.primeiraImagem : () => null;
  const idade = (t) => agora() - (Number(t) || 0);
  let cadastros = 0, lotes = 0, falhas = 0;

  /* 1) o cadastro de quem ainda não tem id (ou venceu): uma chamada por SKU, uma vez */
  for (const x of alvo) {
    const c = cache[x.sku];
    const legadoVale = c && c.id == null && idade(c.ts) < SALDO_MAXIMO_MS;         /* formato antigo: vale pelas 12 h dele */
    if (legadoVale || cadastroVale(c, x.sku, agora())) continue;
    if (!(await relerCadastro(x.sku, { cache, blingGet, img1, agora }))) { falhas++; continue; }
    cadastros++;
    if (cadastros % 15 === 0 && typeof o.guardar === 'function') { try { o.guardar(); } catch (e) {} }
    await dormir(340);
  }

  /* 2) o saldo em lote de quem tem id e está com a leitura velha */
  const pedir = alvo.map((x) => cache[x.sku]).filter((c) => c && c.id != null && idade(c.ts) >= SALDO_FRESCO_MS);
  /* dois SKUs do plano podem apontar pro MESMO produto do Bling: o saldo lido vale pros dois (um id → todas as entradas) */
  const porId = new Map();
  for (const c of pedir) { const k = String(c.id); if (!porId.has(k)) porId.set(k, []); if (!porId.get(k).includes(c)) porId.get(k).push(c); }
  const ids = Array.from(porId.keys());
  for (let i = 0; i < ids.length; i += POR_LOTE) {
    try {
      const r = await blingGet('/estoques/saldos?' + ids.slice(i, i + POR_LOTE).map((id) => 'idsProdutos[]=' + encodeURIComponent(id)).join('&'));
      lotes++;
      const arr = (r && r.ok && r.data && Array.isArray(r.data.data)) ? r.data.data : null;
      if (!arr) { falhas++; }
      else {
        const lidos = new Set();
        for (const e of arr) {
          const k = String(e && e.produto && e.produto.id);
          const cs = porId.get(k);
          const s = saldoDe(e);
          if (cs && s != null) { for (const c of cs) { c.saldo = s; c.ts = agora(); } lidos.add(k); }
        }
        /* o Bling respondeu mas não trouxe (ou trouxe sem número) o saldo de algum pedido: é leitura que falhou — o saldo
           anterior segue valendo (se dentro das 12 h), mas a tela avisa */
        falhas += ids.slice(i, i + POR_LOTE).filter((id) => !lidos.has(id)).length;
      }
    } catch (e) { lotes++; falhas++; }
    if (i + POR_LOTE < ids.length) await dormir(300);
  }

  /* 3) o que cada item leva: saldo só se a leitura tem menos de 12 h */
  let maisAntiga = null;
  for (const x of alvo) {
    const c = cache[x.sku];
    const vale = c && c.saldo != null && isFinite(Number(c.saldo)) && idade(c.ts) < SALDO_MAXIMO_MS;
    x.saldo = vale ? Number(c.saldo) : null;
    x.img = (c && c.img) || null;
    x.nome = (c && c.nome) || x.desc;
    if (c && c.id == null && c.motivo) x.cad_motivo = c.motivo;
    if (vale && (maisAntiga == null || c.ts < maisAntiga)) maisAntiga = c.ts;
  }
  return { cadastros, lotes, falhas, saldo_lido_em: maisAntiga == null ? null : new Date(maisAntiga).toISOString() };
}

module.exports = { saldosDoPlano, relerCadastro, cadastroVale, saldoDe, cadastroDoSku, mesmoCodigo, CADASTROS_POR_CODIGO, SALDO_FRESCO_MS, SALDO_MAXIMO_MS, CADASTRO_MS, POR_LOTE, MAX_SKUS };
