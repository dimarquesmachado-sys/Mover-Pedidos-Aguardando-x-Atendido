'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-venda-cancelada.js — A VENDA CANCELADA DEPOIS DE SEPARADA VOLTA PRA PRATELEIRA (01/01/2027)

   O dono: "como fazer se de repente a venda for cancelada antes ou depois de um checkout, como volta pro estoque. Como fazer se a venda já tiver saído pra entregar
   via FLEX mas for devolvida, quando e como guardar, aonde guardar … fazer todo sistema funcionar, sem quebrar, sem contar dobrado".

   A peça sai da contagem no bipe da separação. Cancelada a venda, o pedido some da fila e não há nota de entrada: a peça ficava na bancada, e o galpão com ela a menos
   pra sempre. Agora a venda entra no 🚚 A guardar como uma entrada (lib/galpao-entradas a junta na lista), com as peças QUE FORAM SEPARADAS pra ela.

   QUEM ENTRA: o pedido de uma lista de separação (criada de INICIO em diante — o de antes foi contado no inventário de 31/12), sem lista aberta, fora da fila, com peça
   separada, e CANCELADO no Bling (a lista dos cancelados, uma ida por rodada; o que sumiu da fila sem conferência e não está nela é perguntado um a um: o apagado dá 404).
     · `como: 'sem_conferir'` — cancelada antes do checkout: as peças estão no galpão;
     · `como: 'conferida'` — cancelada depois: o pacote pode estar aqui, ou ter saído e voltar (o Flex). `nao_saiu`: o app de Expedição disse que não saiu.
   QUANTAS PEÇAS: o separado serve a qualquer pedido do grupo (lib/galpao-separacao › separacaoDoPedido). Com o 🛒 carrinho, as postas na caixa dela; sem, o que sobra do
   separado depois do que os outros pedidos do grupo precisam — nunca mais do que ela pedia, e nunca a mesma peça pra duas canceladas.
   UMA VENDA, UMA VOLTA: a venda que também ganhou NF de DEVOLUÇÃO não entra duas vezes — quem casa as duas é `notas` (o que a tela dos cancelados anotou, o que a vigia
   achou no XML, ou a triagem do Devoluções); a regra de qual das duas vale está em lib/galpao-entradas › lista.
   "Não sei" não é "não": sem a fila, sem os finalizados ou sem o Bling, nada entra nem sai.

   criar({ arquivo, separacao, agora? }) → { rodada(o), notas(), daNota(id), ler() }
   O id na lista é '9' + o pedido com 18 casas: dígitos, como o de toda nota, e nunca o de uma nota do Bling (que tem 11).
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { chaveSku } = require('./galpao-estoque'), { lerListas } = require('./galpao-separacao');

const ARQ = 'galpao-vendas-canceladas.json', INICIO = '2027-01-01T03:00:00.000Z', GUARDA_DIAS = 120, DIA = 86400000;
const PERGUNTAS = 5, PERGUNTA_DE_NOVO_MS = 6 * 3600000, PAGINAS = 10, ORIGENS = 10, SEM_SKU = '(SEM SKU)';
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const curto = (v, n) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const idNaLista = (pid) => '9' + String(pid).padStart(18, '0');

/* as peças separadas de cada pedido de `quais` → { pid: [{ codigo, descricao, gtin, quantidade, de: [{ endereco, em }] }] }. `voltaram`: { pid: { CHAVE: qtd } }, o que já
   entrou na lista de outras canceladas (não é de mais ninguém) */
function separadoDe(listas, quais, voltaram) {
  const alvo = new Set(quais), porK = new Map(), saida = {};
  for (const l of listas) for (const ln of Array.isArray(l.linhas) ? l.linhas : []) {
    if (!ln || !ln.chave || ln.chave === SEM_SKU || ln.fracionada || !Array.isArray(ln.pegar) || !ln.por_pedido || typeof ln.por_pedido !== 'object') continue;
    if (!porK.has(ln.chave)) porK.set(ln.chave, []);
    porK.get(ln.chave).push({ l, ln });
  }
  for (const [k, linhas] of porK) {
    /* os grupos: as linhas ligadas por um pedido em comum */
    const resta = new Set(linhas);
    while (resta.size) {
      const g = [resta.values().next().value], pids = new Set(Object.keys(g[0].ln.por_pedido)); resta.delete(g[0]);
      for (let achou = true; achou;) { achou = false; for (const x of resta) if (Object.keys(x.ln.por_pedido).some((p) => pids.has(p))) { resta.delete(x); g.push(x); for (const p of Object.keys(x.ln.por_pedido)) pids.add(p); achou = true; } }
      if (![...pids].some((p) => alvo.has(p))) continue;
      const precisa = {}, posto = {}; let pego = 0;
      for (const { ln } of g) {
        pego += ln.pegar.reduce((s, p) => s + num(p.pegou), 0);
        for (const p of Object.keys(ln.por_pedido)) precisa[p] = Math.max(precisa[p] || 0, num(ln.por_pedido[p]));
        for (const p of Object.keys(ln.postos || {})) posto[p] = (posto[p] || 0) + num(ln.postos[p]);
      }
      const doResto = (p) => Math.max(0, (voltaram[p] ? num(voltaram[p][k]) : precisa[p]) - (posto[p] || 0));
      let livre = pego - Object.values(posto).reduce((s, v) => s + v, 0);
      for (const p of pids) if (!alvo.has(p)) livre -= doResto(p);
      for (const p of [...pids].filter((x) => alvo.has(x)).sort()) {
        const q = Math.min(doResto(p), Math.max(0, livre)), total = (posto[p] || 0) + q; livre -= q;
        if (!total) continue;
        const dele = g.filter((x) => num(x.ln.por_pedido[p])), ln = dele[0].ln, de = {};
        for (const x of dele) for (const ps of x.ln.pegar) if (num(ps.pegou)) { const em = (ps.envios || []).map((e) => e && e.em).filter(Boolean).sort().pop() || x.l.criada_em; if (!de[ps.endereco] || de[ps.endereco] < em) de[ps.endereco] = em; }
        (saida[p] = saida[p] || []).push({ codigo: ln.sku, descricao: curto(ln.descricao, 160), gtin: curto(ln.ean, 20), quantidade: total, unidade: 'un', cfop: null, de: Object.keys(de).sort().map((e) => ({ endereco: e, em: de[e] })) });
      }
    }
  }
  return saida;
}

function criar(o) {
  const arq = String(o.arquivo), agora = o.agora || (() => Date.now());
  function ler() {
    let d; try { d = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { if (e && e.code === 'ENOENT') return { vendas: {}, notas: {}, perguntei: {} }; throw new Error('não consegui ler as vendas canceladas a guardar (' + path.basename(arq) + ')'); }
    for (const c of ['vendas', 'notas', 'perguntei']) if (!d || typeof d !== 'object' || !d[c] || typeof d[c] !== 'object' || Array.isArray(d[c])) throw new Error('as vendas canceladas a guardar estão ilegíveis (' + path.basename(arq) + ')');
    return d;
  }

  /* rodada({ ler(caminho), cancelamentos(): os ids das situações de cancelado, fila: [pid] | null, conferidos: {} | null, vigia, tratados, guardados(idNaLista) → já entrou peça?,
     notas: [id da NF de devolução], origem(id) }) → { ok, novas, ... } | { ok: false, erro } */
  async function rodada(x) {
    const t = agora(); let d;
    try { d = ler(); } catch (e) { return { ok: false, erro: e.message }; }
    if (!Array.isArray(x.fila) || !x.conferidos || typeof x.conferidos !== 'object') return { ok: false, erro: 'não sei quem está na fila ou já foi finalizado' };
    const ls = lerListas(o.separacao); if (!ls) return { ok: false, erro: 'não consegui ler as listas de separação' };
    const antes = JSON.stringify(d), naFila = new Set(x.fila.map(String)), vigia = x.vigia || {}, tratados = x.tratados || {}, r = { ok: true, novas: 0 };
    for (const pid of Object.keys(d.vendas)) {
      const v = d.vendas[pid];
      /* voltou a valer (está na fila de novo) e nada foi guardado: as peças são dela */
      if (!(t - Date.parse(v.vista_em) < GUARDA_DIAS * DIA) || (naFila.has(pid) && !x.guardados(idNaLista(pid)))) { delete d.vendas[pid]; for (const n of Object.keys(d.notas)) if (d.notas[n].pedido === pid) delete d.notas[n]; }
    }
    /* os candidatos */
    const pedidos = new Map();
    for (const l of ls) for (const p of Array.isArray(l.pedidos) ? l.pedidos : []) {
      const pid = String(p && p.id).trim(); if (!/^\d{1,18}$/.test(pid)) continue;
      const a = pedidos.get(pid) || { numero: p.numero || null, marketplace: p.marketplace || null, aberta: false, antiga: false, desde: l.criada_em }; pedidos.set(pid, a);
      if (l.estado === 'aberta') a.aberta = true; if (!(String(l.criada_em) >= INICIO)) a.antiga = true; if (l.criada_em < a.desde) a.desde = l.criada_em;
    }
    const cand = [...pedidos.keys()].filter((p) => { const a = pedidos.get(p); return !a.aberta && !a.antiga && !naFila.has(p) && !d.vendas[p]; });
    if (cand.length) {
      const sids = new Set((await x.cancelamentos() || []).map(Number).filter((n) => n > 0)), achados = new Map();
      if (!sids.size) return { ok: false, erro: 'não sei qual é a situação "Cancelado" no Bling desta empresa' };
      const dia = (ms) => new Date(ms).toISOString().slice(0, 10), de = dia(Math.min(...cand.map((p) => Date.parse(pedidos.get(p).desde))) - 30 * DIA), ate = dia(t + 2 * DIA);
      for (const s of sids) for (let pg = 1; pg <= PAGINAS; pg++) {
        const q = await x.ler('/pedidos/vendas?idsSituacoes=' + s + '&dataInicial=' + de + '&dataFinal=' + ate + '&limite=100&pagina=' + pg);
        if (!q || !q.ok || !q.data || !Array.isArray(q.data.data)) { r.incompleta = true; break; }
        /* a situação de cada um é conferida: o filtro que o Bling ignorasse traria venda boa como cancelada */
        for (const p of q.data.data) if (p && p.id != null && p.situacao && sids.has(Number(p.situacao.id))) achados.set(String(p.id), p);
        if (q.data.data.length < 100) break;
      }
      const ids = [], apagadas = new Set(); let perguntas = 0;
      for (const p of cand) {
        if (achados.has(p)) { ids.push(p); continue; }
        if (Object.prototype.hasOwnProperty.call(x.conferidos, p) || perguntas >= PERGUNTAS || t - (d.perguntei[p] || 0) < PERGUNTA_DE_NOVO_MS) continue;
        perguntas++;
        const q = await x.ler('/pedidos/vendas/' + p), dd = q && q.ok && q.data && q.data.data;
        if (q && q.status === 404) { ids.push(p); apagadas.add(p); continue; }
        if (!dd || String(dd.id) !== p) continue;   /* (não respondeu: pergunta na próxima) */
        if (dd.situacao && sids.has(Number(dd.situacao.id))) { ids.push(p); achados.set(p, dd); } else d.perguntei[p] = t;
      }
      const voltaram = {}; for (const p of Object.keys(d.vendas)) { voltaram[p] = {}; for (const it of d.vendas[p].itens) voltaram[p][chaveSku(it.codigo)] = it.quantidade; }
      const sep = separadoDe(ls, ids, voltaram);
      for (const p of ids) {
        if (!sep[p]) continue;   /* (cancelada antes de alguém separar: nada a devolver) */
        const c = Object.prototype.hasOwnProperty.call(x.conferidos, p) ? x.conferidos[p] || {} : null, g = (vigia[p] && typeof vigia[p] === 'object' && vigia[p]) || {}, b = achados.get(p) || {};
        d.vendas[p] = { numero: curto(pedidos.get(p).numero, 20), marketplace: curto(pedidos.get(p).marketplace, 20), numero_loja: curto(b.numeroLoja || (c && c.numero_loja), 60), nf_venda: curto((c && c.nf_numero) || g.nf_numero, 20),
          vista_em: new Date(t).toISOString(), como: c ? 'conferida' : 'sem_conferir', ...(c && g.conferido_nao_saiu === true ? { nao_saiu: true } : {}), ...(apagadas.has(p) ? { apagada: true } : {}), itens: sep[p] };
        delete d.perguntei[p]; r.novas++;
      }
    }
    for (const p of Object.keys(d.perguntei)) if (!pedidos.has(p)) delete d.perguntei[p];
    /* a NF de devolução de cada uma */
    for (const p of Object.keys(d.vendas)) {
      if (d.vendas[p].como === 'conferida' && vigia[p] && vigia[p].conferido_nao_saiu === true) d.vendas[p].nao_saiu = true;
      for (const de of [tratados[p], vigia[p]]) if (de && /^\d{1,20}$/.test(String(de.devolucao_id || ''))) d.notas[String(de.devolucao_id)] = { pedido: p };
    }
    if (Object.keys(d.vendas).length && typeof x.origem === 'function') {
      let n = 0; const semZeros = (v) => String(v == null ? '' : v).trim().replace(/^0+/, '');
      for (const id of (x.notas || []).map(String)) {
        const ja = d.notas[id]; if (n >= ORIGENS) break;
        if (ja && (ja.pedido || t - ja.em < PERGUNTA_DE_NOVO_MS)) continue;
        n++; let q = null; try { q = await x.origem(id); } catch (e) { q = null; }
        if (!q || !q.ok || !Array.isArray(q.origens)) break;   /* (o Devoluções não respondeu: na próxima) */
        /* o número da loja é único; o do Bling e o da NF de venda também, dentro da empresa */
        const igual = (v, y) => (v.numero_loja && y.pedido && v.numero_loja === String(y.pedido).trim()) || (v.numero && y.pedido_bling && semZeros(v.numero) === semZeros(y.pedido_bling)) || (v.nf_venda && y.nf_venda && semZeros(v.nf_venda) === semZeros(y.nf_venda));
        const p = Object.keys(d.vendas).find((k) => q.origens.some((y) => igual(d.vendas[k], y)));
        d.notas[id] = p ? { pedido: p } : { em: t };
      }
      for (const id of Object.keys(d.notas)) if (!d.notas[id].pedido && t - d.notas[id].em > GUARDA_DIAS * DIA) delete d.notas[id];
    }
    if (JSON.stringify(d) !== antes) { try { fs.mkdirSync(path.dirname(arq), { recursive: true }); gravarAtomico(arq, JSON.stringify(d)); } catch (e) { return { ok: false, erro: 'não consegui gravar as vendas canceladas a guardar' }; } }
    return r;
  }

  /* as vendas como entradas da lista → { id: nota }. Lança se o arquivo não lê */
  function notas() {
    const d = ler(), r = {};
    for (const p of Object.keys(d.vendas)) {
      const v = d.vendas[p];
      r[idNaLista(p)] = { numero: v.numero || p, serie: null, data_emissao: new Date(Date.parse(v.vista_em) - 3 * 3600000).toISOString().slice(0, 19).replace('T', ' '), tipo: 'cancelada', cfops: [],
        venda: { pedido: p, como: v.como, nao_saiu: v.nao_saiu === true, apagada: v.apagada === true, marketplace: v.marketplace || null }, itens: v.itens };
    }
    return r;
  }
  /* a venda desta NF de devolução → o id dela na lista | null */
  function daNota(id) { const d = ler(), n = Object.prototype.hasOwnProperty.call(d.notas, String(id)) ? d.notas[String(id)] : null; return n && n.pedido && d.vendas[n.pedido] ? idNaLista(n.pedido) : null; }
  return { rodada, notas, daNota, ler };
}

module.exports = { criar, separadoDe, idNaLista, ARQ, INICIO };
