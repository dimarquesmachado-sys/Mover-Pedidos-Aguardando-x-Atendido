'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   COMPRAS — O QUE ESTÁ A CAMINHO (24/11/2026): os Pedidos de Compra em aberto no Bling, somados por SKU.

   O dono: "informar o estoque vindo. acho bem legal, e com alguma previsão de data da chegada". O Plano de Compra
   mandava comprar a necessidade inteira mesmo com um contêiner já pedido. O "a caminho" mora no Bling, como Pedido de
   Compra (a Sugestão de Compras do próprio Bling lê o mesmo dado); quando a mercadoria entra pela nota e o pedido é
   atendido, sai daqui sozinho.

   O formato foi LIDO do Bling da Girassol em 24/11 (pedido de teste nº 1), não suposto:
     lista    GET /pedidos/compras?pagina=&limite=   → data[]: { id, numero, data, dataPrevista, total, fornecedor:{id},
                                                        situacao:{ id, valor } }            (sem os itens)
     detalhe  GET /pedidos/compras/{id}             → data: { ..., itens[]: { quantidade, valor, produto:{ id, codigo },
                                                        notaFiscal:{ id, quantidade } } }
   `situacao.valor`: 0 Em aberto · 1 Atendido · 2 Cancelado · 3 Em andamento. A caminho = 0 e 3.
   `itens[].notaFiscal.quantidade` = o que já entrou por nota: o pendente do item é quantidade − isso.

   somarACaminho(pedidos, hoje) → { porSku, itensSemCodigo }          (pura: sem rede, sem relógio)
       porSku[sku] = { qtd, chega, atrasado, sem_data, pedidos:[numero] }
       `chega` é a data prevista MAIS PRÓXIMA entre os pedidos daquele SKU; `atrasado` quando ela já passou;
       `sem_data` quando algum pedido dele não tem data prevista.

   lerACaminho(blingGet, { hoje, maxPaginas, maxPedidos }) → Promise
       { ok:true, porSku, pedidos, incompleto, itens_sem_codigo }  ou  { ok:false, motivo }
       Qualquer falha (lista OU um detalhe) é "NÃO SEI" — nunca uma soma pela metade com cara de inteira: descontar
       menos do que está a caminho faria o plano mandar comprar de novo. `incompleto` avisa quando os tetos cortaram.

   28/12/2026 (Codex A122, A123) — SÓ SOMA O QUE DEU PRA LER, E UMA VEZ. O detalhe sem situação contava como pedido encerrado e a
   quantidade ilegível virava zero: as 12 peças já compradas sumiam e o plano mandava comprar de novo, com cara de leitura inteira. E
   um pedido novo criado durante a leitura empurra os outros de página: o mesmo pedido vinha duas vezes e 12 peças viravam 24. Agora
   pedido sem situação, item sem quantidade ou nota sem quantidade é "não sei", dizendo o número do pedido; e cada id é lido uma vez.

   01/01/2027 (auditoria do GPT, GD06) — DE QUE PRODUTO É O QUE ESTÁ VINDO: PELO ID, NÃO PELO TEXTO DO CÓDIGO. O SKU é trocado e reaproveitado. A
   compra feita no código ANTIGO do produto 5 não era achada pelo NOVO (o plano mandava comprar 22 em vez de 10); e a compra de OUTRO cadastro
   com o mesmo código era descontada dele (10 em vez de 22). A leitura traz agora os itens (`itens`), e
   doProduto(caminho, { id, codigos, duvida?, hoje, donoDe }) → { ac, conferir, usados }
       `id`: o do produto no Bling, conferido pelo código · `codigos`: os códigos dele · `donoDe(id)`: o SKU que se sabe ser daquele id, ou null
       · o item com o id dele é dele, com o código que tiver; o item SEM id vale pelo código;
       · o item com um código dele e OUTRO id: sabendo-se de quem é aquele id, é do outro; senão não dá pra dizer (o cadastro pode ter sido refeito
         com o mesmo SKU) → `conferir` { qtd, pedidos }: quem chama não sugere compra até alguém olhar;
       · `duvida`: códigos que eram dele e ninguém confirma há tempo (podem já ser de outro produto): o item sem id com um deles → `conferir`;
       · sem o id do produto (o cadastro não respondeu), vale o código, como antes.
   ───────────────────────────────────────────────────────────────────────────── */

const SITUACOES_A_CAMINHO = [0, 3];
const SITUACOES_ENCERRADAS = [1, 2];
const POR_PAGINA = 100;
const PRAZO_MS = 45000;

function diaValido(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t == null ? '' : t).trim());
  if (!m) return null;
  const d = m[1] + '-' + m[2] + '-' + m[3];
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return (Number(m[1]) >= 2000 && new Date(ms).toISOString().slice(0, 10) === d) ? d : null;
}

function aCaminho(situacao) {
  const v = situacao && situacao.valor;
  return typeof v === 'number' && SITUACOES_A_CAMINHO.includes(v);
}

/* encerrado de verdade (atendido ou cancelado) — situação ausente ou desconhecida NÃO é encerrado: é "não sei" */
function encerrado(situacao) {
  const v = situacao && situacao.valor;
  return typeof v === 'number' && SITUACOES_ENCERRADAS.includes(v);
}

/* número que veio escrito como número (zero vale); vazio, texto, negativo → null */
function quantidadeLida(v) {
  if (v == null || typeof v === 'boolean' || typeof v === 'object' || String(v).trim() === '') return null;
  const n = Number(v);
  return isFinite(n) && n >= 0 ? n : null;
}

/* o que impede de somar este pedido (texto), ou null quando dá pra confiar nele */
function defeitoDoPedido(p) {
  const qual = 'o pedido de compra ' + (p && p.numero != null ? 'nº ' + p.numero : 'sem número');
  if (encerrado(p && p.situacao)) return null;
  if (!aCaminho(p && p.situacao)) return qual + ' veio do Bling sem a situação';
  for (const it of p.itens) {
    if (!it || quantidadeLida(it.quantidade) == null) return qual + ' veio do Bling com um item sem a quantidade';
    const nf = it.notaFiscal, temNota = !!(nf && Number(nf.id) > 0), q = nf ? nf.quantidade : null;
    if ((temNota || (q != null && q !== '')) && quantidadeLida(q) == null) return qual + ' veio do Bling sem dizer quanto já chegou de um item';
  }
  return null;
}

/* o que ainda não chegou de um item: a quantidade pedida menos o que já entrou por nota */
function pendenteDoItem(it) {
  const q = Number(it && it.quantidade);
  if (!isFinite(q) || q <= 0) return 0;
  const nf = Number(it && it.notaFiscal && it.notaFiscal.quantidade);
  return Math.max(0, q - (isFinite(nf) && nf > 0 ? nf : 0));
}

function somarACaminho(pedidos, hoje) {
  const porSku = {};
  let itensSemCodigo = 0;
  const hj = diaValido(hoje);
  for (const p of (Array.isArray(pedidos) ? pedidos : [])) {
    if (!p || !aCaminho(p.situacao)) continue;
    const prev = diaValido(p.dataPrevista);
    for (const it of (Array.isArray(p.itens) ? p.itens : [])) {
      const qtd = pendenteDoItem(it);
      if (!(qtd > 0)) continue;
      const sku = String((it && it.produto && it.produto.codigo) == null ? '' : it.produto.codigo).trim();
      if (!sku) { itensSemCodigo++; continue; }
      const e = porSku[sku] || (porSku[sku] = { qtd: 0, chega: null, atrasado: false, sem_data: false, pedidos: [] });
      e.qtd += qtd;
      if (prev) { if (!e.chega || prev < e.chega) e.chega = prev; } else e.sem_data = true;
      if (p.numero != null && !e.pedidos.includes(p.numero)) e.pedidos.push(p.numero);
    }
  }
  for (const k of Object.keys(porSku)) porSku[k].atrasado = !!(hj && porSku[k].chega && porSku[k].chega < hj);
  return { porSku, itensSemCodigo };
}

const idDe = (it) => { const n = it && it.produto ? Number(it.produto.id) : NaN; return Number.isSafeInteger(n) && n > 0 ? String(n) : null; };
/* os itens que ainda não chegaram, um a um → [{ id, codigo, qtd, prevista, numero }] */
function itensACaminho(pedidos) {
  const r = [];
  for (const p of (Array.isArray(pedidos) ? pedidos : [])) {
    if (!p || !aCaminho(p.situacao)) continue;
    for (const it of (Array.isArray(p.itens) ? p.itens : [])) {
      const qtd = pendenteDoItem(it);
      if (qtd > 0) r.push({ id: idDe(it), codigo: String((it && it.produto && it.produto.codigo) == null ? '' : it.produto.codigo).trim(), qtd, prevista: p.dataPrevista, numero: p.numero });
    }
  }
  return r;
}
/* a mesma soma do somarACaminho, pra estes itens */
const somarItens = (l, hoje) => (l.length ? somarACaminho(l.map((x) => ({ situacao: { valor: SITUACOES_A_CAMINHO[0] }, dataPrevista: x.prevista, numero: x.numero, itens: [{ quantidade: x.qtd, produto: { codigo: 'x' } }] })), hoje).porSku.x : null);
function doProduto(caminho, o) {
  const cods = new Set((o.codigos || []).map((s) => String(s == null ? '' : s).trim()).filter(Boolean)), id = o.id == null ? null : String(o.id), itens = (caminho && caminho.itens) || [];
  const velhos = new Set((o.duvida || []).map((s) => String(s == null ? '' : s).trim()).filter(Boolean));
  const meus = [], duvida = [];
  for (const x of itens) {
    const peloCodigo = x.codigo !== '' && cods.has(x.codigo);
    if (id == null ? peloCodigo : x.id == null ? peloCodigo : x.id === id) meus.push(x);
    else if (id != null && (peloCodigo || velhos.has(x.codigo)) && !(x.id != null && typeof o.donoDe === 'function' && o.donoDe(x.id))) duvida.push(x);
  }
  const d = somarItens(duvida, o.hoje);
  return { ac: somarItens(meus, o.hoje), conferir: d ? { qtd: d.qtd, pedidos: d.pedidos } : null, usados: meus.concat(duvida) };
}

function motivoDaFalha(r, oque) {
  const st = r && Number.isFinite(Number(r.status)) ? Number(r.status) : null;
  if (st === 403) return 'falta a permissão de Pedidos de Compra no app desta empresa no Bling';
  if (st === 429) return 'limite do Bling ao ler ' + oque + ' — tente de novo daqui a pouco';
  if (st === 401) return 'token do Bling recusado ao ler ' + oque;
  return 'o Bling não respondeu ' + oque + (st == null ? '' : ' (' + st + ')');
}

async function lerACaminho(blingGet, opcoes) {
  if (typeof blingGet !== 'function') return { ok: false, motivo: 'sem acesso ao Bling nesta empresa' };
  const o = opcoes || {};
  const maxPaginas = Number(o.maxPaginas) > 0 ? Number(o.maxPaginas) : 10;
  const maxPedidos = Number(o.maxPedidos) > 0 ? Number(o.maxPedidos) : 40;
  /* Codex #978: a leitura inteira (lista + detalhes) tem um PRAZO; estourou → aborta o fetch em andamento e vira
     "não sei". Sem isso um Bling que aceita a conexão e não responde prendia _caminhoEmVoo pra sempre. */
  const prazoMs = Number(o.prazoMs) > 0 ? Number(o.prazoMs) : PRAZO_MS;
  const ctl = new AbortController();
  const ESTOUROU = { estourou: true };
  let timer = null;
  const prazo = new Promise((ok) => { timer = setTimeout(() => { ctl.abort(); ok(ESTOUROU); }, prazoMs); });
  const pedir = async (caminho) => {
    if (ctl.signal.aborted) return ESTOUROU;
    try { return await Promise.race([Promise.resolve().then(() => blingGet(caminho, 3, ctl.signal)), prazo]); } catch (e) { return null; }
  };
  const falha = (r, oque) => r === ESTOUROU
    ? { ok: false, motivo: 'o Bling não respondeu em ' + Math.round(prazoMs / 1000) + ' s ao ler ' + oque + ' — tente de novo' }
    : { ok: false, motivo: motivoDaFalha(r, oque) };
  try { return await _ler(pedir, falha, o, maxPaginas, maxPedidos); }
  finally { clearTimeout(timer); }
}

async function _ler(pedir, falha, o, maxPaginas, maxPedidos) {
  let abertos = [], incompleto = false;
  const vistos = new Set();
  for (let pg = 1; ; pg++) {
    const r = await pedir('/pedidos/compras?pagina=' + pg + '&limite=' + POR_PAGINA);
    const lista = r && r.ok && r.status === 200 && r.data && Array.isArray(r.data.data) ? r.data.data : null;
    if (!lista) return falha(r, 'a lista de pedidos de compra');
    for (const p of lista) {
      if (p && encerrado(p.situacao)) continue;
      if (!p || p.id == null) return { ok: false, motivo: 'a lista de pedidos de compra do Bling veio com um pedido ilegível' };
      if (vistos.has(String(p.id))) continue;   /* a lista andou entre uma página e outra */
      vistos.add(String(p.id)); abertos.push(p);   /* sem situação na lista: quem decide é o detalhe */
    }
    if (lista.length < POR_PAGINA) break;
    if (pg >= maxPaginas) { incompleto = true; break; }
  }
  if (abertos.length > maxPedidos) { abertos = abertos.slice(0, maxPedidos); incompleto = true; }
  const detalhes = [];
  for (const p of abertos) {
    const r = await pedir('/pedidos/compras/' + encodeURIComponent(p.id));
    const d = r && r.ok && r.status === 200 && r.data && r.data.data && typeof r.data.data === 'object' && !Array.isArray(r.data.data) ? r.data.data : null;
    if (!d || !Array.isArray(d.itens)) return falha(r, 'um pedido de compra');
    if (d.id != null && String(d.id) !== String(p.id)) return { ok: false, motivo: 'o Bling devolveu outro pedido de compra no lugar do nº ' + p.numero };
    const defeito = defeitoDoPedido(d);
    if (defeito) return { ok: false, motivo: defeito };
    detalhes.push(d);
  }
  const s = somarACaminho(detalhes, o.hoje);
  return { ok: true, porSku: s.porSku, itens: itensACaminho(detalhes), pedidos: detalhes.filter((d) => aCaminho(d.situacao)).length, incompleto, itens_sem_codigo: s.itensSemCodigo };
}

/* quantos dias faltam de `hoje` até `dia` (os dois AAAA-MM-DD); data torta → null; já passou → 0 */
function diasAte(hoje, dia) {
  const a = diaValido(hoje), b = diaValido(dia);
  if (!a || !b) return null;
  return Math.max(0, Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000));
}

module.exports = { doProduto, itensACaminho, somarACaminho, lerACaminho, defeitoDoPedido, pendenteDoItem, diaValido, diasAte, SITUACOES_A_CAMINHO, POR_PAGINA, PRAZO_MS };
