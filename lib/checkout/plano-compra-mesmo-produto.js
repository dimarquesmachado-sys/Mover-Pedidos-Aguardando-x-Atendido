'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   PLANO DE COMPRA — DOIS CÓDIGOS QUE SÃO O MESMO PRODUTO (28/12/2026, auditoria do Codex A124)

   SKU renomeado no Bling continua com o código antigo nas vendas de antes. No plano viravam duas linhas do MESMO produto, e cada uma
   descontava o estoque inteiro: precisando de 10 e 10 com 8 em estoque, o plano pedia 2 + 2 quando faltavam 12. E o pedido ao
   fornecedor podia levar o produto duas vezes.

   O que prova que são o mesmo é o ID do produto no Bling, guardado com o código que voltou na busca (plano-compra-saldos › `cod`):
     · dois códigos com o mesmo id guardado → pergunta de novo ao Bling pelos códigos (um deles pode ter sido renomeado depois de
       guardado, ou o código antigo pode ter virado OUTRO produto);
     · o código que não existe mais fica com o id de antes em `foi` (relerCadastro): é o renomeado. Vale 12 h, como todo "não achei" do plano:
       depois pergunta de novo, porque o código antigo pode ter sido dado a OUTRO produto (Codex #2434).
   O nome parecido, o EAN e a foto não provam nada.

   conferir({ lista, cache, blingGet, primeiraImagem, agora?, dormir? }) → Promise<{ relidos, sem_conferir: Set(sku) }>
       Relê o cadastro de quem divide o id com outro da lista (uma chamada por código; conferido, vale 1 dia). Se o Bling não
       respondeu, o código vai em `sem_conferir`: não se sabe se é o mesmo, então nenhum dos dois ganha "comprar". A dúvida fica anotada na
       entrada dele (`a_conferir`) até o Bling responder: a releitura do OUTRO código desfaz o grupo, e sem a anotação a conta seguinte juntaria os
       dois sem ter conferido (Codex #2434). A resposta que não prova nada (página cheia, resultado sem código) é a mesma dúvida: segura também a
       linha do produto que ele era (`era`).
   juntar(lista, cache) → lista nova, uma linha por produto. A linha junta é a do código que existe HOJE no Bling, com as vendas
       somadas; `skus` = todos os códigos dela, `junta` = os outros. Não mexe nos itens de entrada.
   desenho(lista) → texto: quem está junto com quem (a rota refaz a conta quando muda)
   codigosDoProduto(sku, cache) → [sku, ...os outros códigos do mesmo produto]; custoDoProduto(sku, cache, custos) → o custo dele, ou o do código
       antigo quando o de hoje não tem. O plano e o Pedido de Compra usam a MESMA conta: o plano mostrava R$ 3 e o pedido saía com R$ 0 (Codex #2434).
   codigosPraCompra(sku, cache) → { certos, duvida }: os outros códigos do produto, pro pedido de compra que não diz o id (01/01/2027, Codex #2745).
       O código antigo só é CERTO enquanto a resposta do Bling vale (12 h o que "não existe mais"; 1 dia o conferido): fora do período do plano
       ninguém o relê, e ele pode já ter sido dado a outro produto. Velho (até o vencido há mais de 30 dias) ou em dúvida = `duvida`: quem chama não desconta nem ignora, pede pra conferir.
   ───────────────────────────────────────────────────────────────────────────── */
const S = require('./plano-compra-saldos');
const CONFERIDO_MS = 24 * 3600 * 1000;

const doCache = (cache, sku) => (Object.prototype.hasOwnProperty.call(cache, sku) ? cache[sku] : null);

/* os itens que têm o mesmo id de produto guardado, com o código conferido: Map(id → [item]) — só os grupos de dois ou mais */
function mesmoId(lista, cache, agora) {
  const g = new Map();
  for (const x of lista) {
    const c = doCache(cache, x.sku);
    if (!S.cadastroVale(c, x.sku, agora)) continue;
    const k = String(c.id);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(x);
  }
  for (const [k, v] of g) if (v.length < 2) g.delete(k);
  return g;
}

async function conferir(o) {
  const agora = typeof o.agora === 'function' ? o.agora : Date.now;
  const dormir = typeof o.dormir === 'function' ? o.dormir : (ms) => new Promise((r) => setTimeout(r, ms));
  const img1 = typeof o.primeiraImagem === 'function' ? o.primeiraImagem : () => null;
  const semConferir = new Set();
  let relidos = 0;
  const grupos = Array.from(mesmoId(o.lista, o.cache, agora()).values()), noGrupo = new Set([].concat(...grupos));
  const deHoje = (x) => { const c = doCache(o.cache, x.sku); return S.cadastroVale(c, x.sku, agora()) ? String(c.id) : null; };
  const ids = new Set(o.lista.map(deHoje));
  const trocado = (c) => c.id == null && c.foi != null && ids.has(String(c.foi));   /* vai ser juntado na linha de alguém da lista */
  for (const x of o.lista) { const c = doCache(o.cache, x.sku); if (c && !noGrupo.has(x) && (c.a_conferir || trocado(c))) grupos.push([x]); }
  for (const grupo of grupos) {
    if (grupo.every((x) => { const c = o.cache[x.sku]; return !c.a_conferir && (c.id == null ? agora() - (Number(c.ts) || 0) < S.SALDO_MAXIMO_MS : agora() - (Number(c.conferido) || 0) < CONFERIDO_MS); })) continue;
    let ok = true;
    for (const x of grupo) {
      const respondeu = await S.relerCadastro(x.sku, { cache: o.cache, blingGet: o.blingGet, img1, agora }), c = o.cache[x.sku];
      if (respondeu && !c.a_conferir) { c.conferido = agora(); relidos++; } else { ok = false; c.a_conferir = true; }
      await dormir(340);
    }
    if (!ok) for (const x of grupo) semConferir.add(x.sku);
  }
  /* o código em dúvida saiu do grupo (sem id): a linha do produto que ele era continua sem saber se as vendas dele são dela */
  for (const x of o.lista) { const c = doCache(o.cache, x.sku); if (c && c.id == null && c.era != null) for (const y of o.lista) if (y === x || deHoje(y) === String(c.era)) semConferir.add(y.sku); }
  return { relidos, sem_conferir: semConferir };
}

const SOMAM = ['un', 'fat', 'mar', 'unMg', 'un30', 'un3060'];
function somar(principal, outros) {
  const r = Object.assign({}, principal);
  for (const x of outros) {
    for (const k of SOMAM) r[k] = (Number(r[k]) || 0) + (Number(x[k]) || 0);
    if (x.ult && (!r.ult || x.ult > r.ult)) r.ult = x.ult;
    if (x.pri && (!r.pri || x.pri < r.pri)) r.pri = x.pri;
  }
  r.skus = [principal].concat(outros).map((x) => x.sku);
  r.junta = outros.map((x) => x.sku);
  return r;
}

function juntar(lista, cache, agora) {
  const t = agora == null ? Date.now() : agora;
  const donos = new Map(), antigos = new Map();
  for (const x of lista) {
    const c = doCache(cache, x.sku);
    if (S.cadastroVale(c, x.sku, t)) { const k = String(c.id); if (!donos.has(k)) donos.set(k, []); donos.get(k).push(x); }
    else if (c && c.id == null && c.foi != null) { const k = String(c.foi); if (!antigos.has(k)) antigos.set(k, []); antigos.get(k).push(x); }
  }
  const troca = new Map(), somem = new Set();
  for (const [k, atuais] of donos) {
    const todos = atuais.concat(antigos.get(k) || []);
    if (todos.length < 2) continue;
    const principal = atuais.find((x) => String(doCache(cache, x.sku).cod).trim() === String(x.sku).trim()) || atuais[0];
    const outros = todos.filter((x) => x !== principal);
    troca.set(principal, somar(principal, outros));
    for (const x of outros) somem.add(x);
  }
  return lista.filter((x) => !somem.has(x)).map((x) => troca.get(x) || Object.assign({}, x));
}

const desenho = (lista) => lista.map((x) => (x.skus || [x.sku]).join('\u0001')).join('\u0002');

function codigosDoProduto(sku, cache, agora) {
  const t = agora == null ? Date.now() : agora, c = doCache(cache, sku);
  if (!S.cadastroVale(c, sku, t)) return [sku];
  const id = String(c.id);
  return [sku].concat(Object.keys(cache).filter((k) => { const x = cache[k]; return k !== sku && x && (x.id == null ? x.foi != null && String(x.foi) === id : String(x.id) === id && S.cadastroVale(x, k, t)); }));
}
function codigosPraCompra(sku, cache, agora) {
  const t = agora == null ? Date.now() : agora, r = { certos: [], duvida: [] }, meu = doCache(cache, sku);
  if (!S.cadastroVale(meu, sku, t)) return r;
  for (const k of Object.keys(cache)) {
    const c = cache[k], quem = !c ? null : c.id != null ? c.id : c.foi != null ? c.foi : c.era;   /* (o guardado vencido, ou em dúvida, ainda diz que já foi dele) */
    if (k === sku || quem == null || String(quem) !== String(meu.id)) continue;
    const vale = c.a_conferir ? false : c.id != null ? S.cadastroVale(c, k, t) && t - Math.max(Number(c.conferido) || 0, Number(c.ts_cad) || 0) < CONFERIDO_MS : c.foi != null && t - (Number(c.ts) || 0) < S.SALDO_MAXIMO_MS;
    (vale ? r.certos : r.duvida).push(k);
  }
  return r;
}
function custoDoProduto(sku, cache, custos, agora) {
  const de = (k) => { const c = doCache(custos, k); return c && c.custo != null && c.custo !== '' && isFinite(Number(c.custo)) ? Number(c.custo) : null; };
  const comValor = codigosDoProduto(sku, cache, agora).map(de).find((v) => v > 0);
  return comValor != null ? comValor : de(sku);
}

/* o que sobrou repetido numa lista já junta: não dá pra dizer quanto comprar de nenhum deles */
const repetidos = (lista, cache, agora) => mesmoId(lista, cache, agora == null ? Date.now() : agora);

module.exports = { conferir, juntar, desenho, codigosDoProduto, codigosPraCompra, custoDoProduto, repetidos, CONFERIDO_MS };
