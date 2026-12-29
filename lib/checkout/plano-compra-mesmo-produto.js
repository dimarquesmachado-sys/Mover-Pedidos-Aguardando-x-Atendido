'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   PLANO DE COMPRA — DOIS CÓDIGOS QUE SÃO O MESMO PRODUTO (28/12/2026, auditoria do Codex A124)

   SKU renomeado no Bling continua com o código antigo nas vendas de antes. No plano viravam duas linhas do MESMO produto, e cada uma
   descontava o estoque inteiro: precisando de 10 e 10 com 8 em estoque, o plano pedia 2 + 2 quando faltavam 12. E o pedido ao
   fornecedor podia levar o produto duas vezes.

   O que prova que são o mesmo é o ID do produto no Bling, guardado com o código que voltou na busca (plano-compra-saldos › `cod`):
     · dois códigos com o mesmo id guardado → pergunta de novo ao Bling pelos códigos (um deles pode ter sido renomeado depois de
       guardado, ou o código antigo pode ter virado OUTRO produto);
     · o código que não existe mais fica com o id de antes em `foi` (relerCadastro): é o renomeado.
   O nome parecido, o EAN e a foto não provam nada.

   conferir({ lista, cache, blingGet, primeiraImagem, agora?, dormir? }) → Promise<{ relidos, sem_conferir: Set(sku) }>
       Relê o cadastro de quem divide o id com outro da lista (uma chamada por código; conferido, vale 1 dia). Se o Bling não
       respondeu, o código vai em `sem_conferir`: não se sabe se é o mesmo, então nenhum dos dois ganha "comprar".
   juntar(lista, cache) → lista nova, uma linha por produto. A linha junta é a do código que existe HOJE no Bling, com as vendas
       somadas; `skus` = todos os códigos dela, `junta` = os outros. Não mexe nos itens de entrada.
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
  for (const grupo of mesmoId(o.lista, o.cache, agora()).values()) {
    if (grupo.every((x) => agora() - (Number(o.cache[x.sku].conferido) || 0) < CONFERIDO_MS)) continue;
    let ok = true;
    for (const x of grupo) {
      if (await S.relerCadastro(x.sku, { cache: o.cache, blingGet: o.blingGet, img1, agora })) { o.cache[x.sku].conferido = agora(); relidos++; } else ok = false;
      await dormir(340);
    }
    if (!ok) for (const x of grupo) semConferir.add(x.sku);
  }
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

/* o que sobrou repetido numa lista já junta: não dá pra dizer quanto comprar de nenhum deles */
const repetidos = (lista, cache, agora) => mesmoId(lista, cache, agora == null ? Date.now() : agora);

module.exports = { conferir, juntar, repetidos, CONFERIDO_MS };
