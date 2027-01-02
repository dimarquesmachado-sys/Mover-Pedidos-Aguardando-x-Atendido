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
     A nota pode ser de MAIS DE UMA venda: `notas[id].origens` guarda de quais ela é (só os números, sem o nome do cliente), e quem é de quem se resolve na hora de ler — a
     venda cancelada depois de a nota chegar também casa. `inteira`: toda origem da nota é uma venda daqui.
   O CÓDIGO DO PRODUTO MUDOU NO BLING: as peças saem com o código de hoje, e antes de o código velho ir pra outro produto elas passam pro novo (passarCodigos, chamada por
   lib/galpao-estoque › passarListas, junto com as listas de separação).
   ATÉ QUANDO: a lista de separação fechada fica 30 dias (lib/galpao-separacao › GUARDAR_DIAS) e o conferido também; a venda cancelada depois disso não aparece aqui — volta pela NF de
   devolução dela, que não depende de lista nenhuma.
   "Não sei" não é "não": sem a fila, sem os finalizados ou sem o Bling, nada entra nem sai.

   criar({ arquivo, separacao, agora? }) → { rodada(o), reativar(fila, comPeca), notas(), daNota(id) → { vendas: [id na lista], inteira } | null, ler() }
   O id na lista é '9' + quantas vezes ela já voltou a valer + o pedido com 17 casas: dígitos, como o de toda nota, e nunca o de uma nota do Bling (que tem 11).
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { chaveSku } = require('./galpao-estoque'), { lerListas, trocarPedido } = require('./galpao-separacao');

const ARQ = 'galpao-vendas-canceladas.json', INICIO = '2027-01-01T03:00:00.000Z', GUARDA_DIAS = 120, DIA = 86400000;
const PERGUNTAS = 5, PERGUNTA_DE_NOVO_MS = 6 * 3600000, SEM_RESPOSTA_MS = 20 * 60000, PAGINAS = 10, ORIGENS = 10, SEM_SKU = '(SEM SKU)';
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const curto = (v, n) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const semZeros = (v) => String(v == null ? '' : v).trim().replace(/^0+/, '');
/* a origem `y` (do Devoluções) é a venda `v`? O número do pedido no Bling decide; sem ele dos dois lados, a NF de venda; sem ela, o número da loja — que duas vendas podem
   dividir (o pedido partido em dois no Bling: lib/checkout/cancelados-empresa) → 'certa' | 'loja' | null */
function casa(v, y) {
  if (v.numero && y.pedido_bling) return semZeros(v.numero) === semZeros(y.pedido_bling) ? 'certa' : null;
  if (v.nf_venda && y.nf_venda) return semZeros(v.nf_venda) === semZeros(y.nf_venda) ? 'certa' : null;
  return v.numero_loja && y.pedido && v.numero_loja === String(y.pedido).trim() ? 'loja' : null;
}
const idNaLista = (pid, vez) => '9' + Math.min(9, vez || 0) + String(pid).padStart(17, '0');
/* quantas vezes este pedido já voltou a valer com peça guardada (reativar) */
const vezes = (d, pid) => Object.keys(d.vendas).filter((k) => k.startsWith(pid + '#')).length;

/* as peças separadas de cada pedido de `quais` → { pid: [{ codigo, descricao, gtin, quantidade, de: [{ endereco, em }] }] }. `voltaram`: { pid: { CHAVE: qtd } }, o que já
   entrou na lista de outras canceladas (não é de mais ninguém) */
function separadoDe(listas, quais, voltaram, hoje) {
  const deHoje = (s) => (hoje ? hoje(s) : s), alvo = new Set(quais), porK = new Map(), saida = {};
  for (const l of listas) for (const ln of Array.isArray(l.linhas) ? l.linhas : []) {
    if (!ln || !ln.chave || ln.chave === SEM_SKU || ln.fracionada || !Array.isArray(ln.pegar) || !ln.por_pedido || typeof ln.por_pedido !== 'object') continue;
    const k = chaveSku(deHoje(ln.sku)) || ln.chave; if (!porK.has(k)) porK.set(k, []);
    porK.get(k).push({ l, ln });
  }
  for (const [k, linhas] of porK) {
    /* os grupos: as linhas ligadas por um pedido em comum */
    const resta = new Set(linhas);
    while (resta.size) {
      const g = [resta.values().next().value], pids = new Set(Object.keys(g[0].ln.por_pedido)); resta.delete(g[0]);
      for (let achou = true; achou;) { achou = false; for (const x of resta) if (Object.keys(x.ln.por_pedido).some((p) => pids.has(p))) { resta.delete(x); g.push(x); for (const p of Object.keys(x.ln.por_pedido)) pids.add(p); achou = true; } }
      if (![...pids].some((p) => alvo.has(p))) continue;
      const precisa = {}, posto = {}, naLista = new Map(); let pego = 0;
      for (const { l, ln } of g) {
        pego += ln.pegar.reduce((s, p) => s + num(p.pegou), 0);
        /* na MESMA lista, o código velho e o novo do produto somam; entre listas, vale a maior (a conta da trava — Codex #2817) */
        const nl = naLista.get(l) || {}; naLista.set(l, nl); for (const p of Object.keys(ln.por_pedido)) { nl[p] = (nl[p] || 0) + num(ln.por_pedido[p]); precisa[p] = Math.max(precisa[p] || 0, nl[p]); }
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
        (saida[p] = saida[p] || []).push({ codigo: deHoje(ln.sku), descricao: curto(ln.descricao, 160), gtin: curto(ln.ean, 20), quantidade: total, unidade: 'un', cfop: null, de: Object.keys(de).sort().map((e) => ({ endereco: e, em: de[e] })) });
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

  const gravar = (d) => { try { fs.mkdirSync(path.dirname(arq), { recursive: true }); gravarAtomico(arq, JSON.stringify(d)); return true; } catch (e) { return false; } };
  const ERRO_GRAVAR = { ok: false, erro: 'não consegui gravar as vendas canceladas a guardar' };

  /* A VENDA QUE VOLTOU A VALER (está na fila de novo). Nada guardado: as peças são dela, e ela sai daqui. Com peça já guardada, a separação de antes não vale mais (o checkout
     a deixaria passar com peça que está na prateleira — Codex #2817): ela vai ser separada de novo, inteira, e o que ficou fora da prateleira termina de ser guardado por aqui.
     O registro e as listas de antes passam a dizer `pedido#1`: pro pedido, é como se nunca tivesse sido separado. Primeiro o registro (com `trocar`), depois as listas: parou no
     meio, a próxima chamada termina. Síncrona. Quem chama: a rodada, a trava do checkout, a lista nova e o 📥 Guardar.
     `comPeca(id na lista)`: já entrou peça dela (ou da nota com esse id)? `aGuardar(nota)`: a nota está no A guardar? `itensDaNota(nota)`: o que ela traz (daNota) → { ok, anuladas } | { ok: false, erro } */
  function reativar(fila, comPeca, aGuardar, itensDaNota) {
    let d; try { d = ler(); } catch (e) { return { ok: false, erro: e.message }; }
    const r = { ok: true, anuladas: 0 }; if (!Object.keys(d.vendas).length) return r;
    if (!Array.isArray(fila)) return { ok: false, erro: 'não sei quem está na fila' };
    const antes = JSON.stringify(d);
    for (const pid of new Set(fila.map(String))) {
      const v = Object.prototype.hasOwnProperty.call(d.vendas, pid) ? d.vendas[pid] : null; if (!v) continue;
      /* a NF de devolução dela (Codex #2817): a que já recebeu peça, ou que está no A guardar e pode receber — as peças voltam por ela, e a separação de antes não vale */
      const pelaNota = Object.keys(d.notas).filter((n) => { const x = daNota(n, d, typeof itensDaNota === 'function' ? itensDaNota(n) : null); return x && x.vendas.includes(v.id) && (comPeca(n) || (typeof aGuardar === 'function' && aGuardar(n))); });
      delete d.vendas[pid]; for (const n of Object.keys(d.notas)) d.notas[n].pedidos = d.notas[n].pedidos.filter((p) => p !== pid);
      if (pelaNota.length || comPeca(v.id)) { d.vendas[pid + '#' + (vezes(d, pid) + 1)] = Object.assign({}, v, { pedido: pid, anulada: true, trocar: true }, pelaNota.length ? { notas: pelaNota } : {}); r.anuladas++; }
    }
    if (JSON.stringify(d) !== antes && !gravar(d)) return ERRO_GRAVAR;
    for (const k of Object.keys(d.vendas)) if (d.vendas[k].trocar) {
      try { trocarPedido(o.separacao, d.vendas[k].pedido, k); } catch (e) { return { ok: false, erro: 'as listas de separação não soltaram a venda que voltou a valer (' + String((e && e.message) || e).slice(0, 120) + ')' }; }
      delete d.vendas[k].trocar; if (!gravar(d)) return ERRO_GRAVAR;
    }
    return r;
  }

  /* rodada({ ler(caminho), cancelamentos(): os ids das situações de cancelado, fila: [pid] | null, conferidos: {} | null, vigia, tratados, guardados(idNaLista) → já entrou peça?,
     notas: [id da NF de devolução], origem(id), hoje?(sku): o código de hoje }) → { ok, novas, ... } | { ok: false, erro }
     (Codex #2817) Enquanto espera o Bling ou o Devoluções, o código de um produto pode mudar (passarCodigos): o que se grava é sempre o arquivo relido DEPOIS da espera, com as
     listas relidas também, e dali até gravar nada espera */
  async function rodada(x) {
    const t = agora();
    if (!Array.isArray(x.fila) || !x.conferidos || typeof x.conferidos !== 'object') { try { ler(); } catch (e) { return { ok: false, erro: e.message }; } return { ok: false, erro: 'não sei quem está na fila ou já foi finalizado' }; }
    const rr = reativar(x.fila, x.guardados, x.aGuardar, x.itensDaNota); if (!rr.ok) return rr;
    const naFila = new Set(x.fila.map(String)), vigia = x.vigia || {}, tratados = x.tratados || {}, r = { ok: true, novas: 0 };
    /* os pedidos das listas, e os candidatos: sem lista aberta, de depois do inventário, fora da fila e ainda não daqui */
    const dasListas = () => {
      const ls = lerListas(o.separacao), pedidos = new Map(); if (!ls) return null;
      for (const l of ls) for (const p of Array.isArray(l.pedidos) ? l.pedidos : []) {
        const pid = String(p && p.id).trim(); if (!/^\d{1,17}$/.test(pid)) continue;
        const a = pedidos.get(pid) || { numero: p.numero || null, marketplace: p.marketplace || null, aberta: false, antiga: false, desde: l.criada_em }; pedidos.set(pid, a);
        if (l.estado === 'aberta') a.aberta = true; if (!(String(l.criada_em) >= INICIO) || !(t - Date.parse(l.criada_em) < GUARDA_DIAS * DIA)) a.antiga = true; if (l.criada_em < a.desde) a.desde = l.criada_em;
      }
      return { ls, pedidos, serve: (d, p) => { const a = pedidos.get(p); return !!a && !a.aberta && !a.antiga && !naFila.has(p) && !d.vendas[p]; } };
    };
    let d, L = dasListas(); if (!L) return { ok: false, erro: 'não consegui ler as listas de separação' };
    try { d = ler(); } catch (e) { return { ok: false, erro: e.message }; }
    /* as perguntas ao Bling */
    const cand = [...L.pedidos.keys()].filter((p) => L.serve(d, p)), ids = [], achados = new Map(), apagadas = new Set(), respostas = new Map(), seguir = {};
    if (cand.length) {
      const sids = new Set((await x.cancelamentos() || []).map(Number).filter((n) => n > 0));
      if (!sids.size) return { ok: false, erro: 'não sei qual é a situação "Cancelado" no Bling desta empresa' };
      const dia = (ms) => new Date(ms).toISOString().slice(0, 10), de = dia(Math.min(...cand.map((p) => Date.parse(L.pedidos.get(p).desde))) - 30 * DIA), ate = dia(t + 2 * DIA);
      /* (Codex #2817) mais de PAGINAS cheias: a próxima rodada continua dali, e volta pro começo quando acaba */
      for (const s of sids) { const de1 = (d.paginas && d.paginas[s]) || 1; seguir[s] = de1; for (let pg = de1; pg < de1 + PAGINAS; pg++) {
        const q = await x.ler('/pedidos/vendas?idsSituacoes=' + s + '&dataInicial=' + de + '&dataFinal=' + ate + '&limite=100&pagina=' + pg);
        if (!q || !q.ok || !q.data || !Array.isArray(q.data.data)) { r.incompleta = true; break; }
        seguir[s] = pg + 1;
        /* a situação de cada um é conferida: o filtro que o Bling ignorasse traria venda boa como cancelada */
        for (const p of q.data.data) if (p && p.id != null && p.situacao && sids.has(Number(p.situacao.id))) achados.set(String(p.id), p);
        if (q.data.data.length < 100) { seguir[s] = 1; break; }
      } }
      let perguntas = 0;
      for (const p of cand) {
        if (achados.has(p)) { ids.push(p); continue; }
        if (Object.prototype.hasOwnProperty.call(x.conferidos, p) || perguntas >= PERGUNTAS || t - (d.perguntei[p] || 0) < PERGUNTA_DE_NOVO_MS) continue;
        perguntas++;
        const q = await x.ler('/pedidos/vendas/' + p), dd = q && q.ok && q.data && q.data.data;
        if (q && q.status === 404) { ids.push(p); apagadas.add(p); respostas.set(p, t); continue; }
        if (!dd || String(dd.id) !== p) { respostas.set(p, t - PERGUNTA_DE_NOVO_MS + SEM_RESPOSTA_MS); continue; }   /* (não respondeu: daqui a pouco, e a vez é dos outros) */
        respostas.set(p, t); if (dd.situacao && sids.has(Number(dd.situacao.id))) { ids.push(p); achados.set(p, dd); }
      }
      L = dasListas(); if (!L) return { ok: false, erro: 'não consegui ler as listas de separação' };
    }
    /* ── daqui até gravar, nada espera ── */
    try { d = ler(); } catch (e) { return { ok: false, erro: e.message }; }
    const antes = JSON.stringify(d), _hj = new Map(), hoje = (s) => { if (typeof x.hoje !== 'function') return s; if (!_hj.has(s)) _hj.set(s, x.hoje(s)); return _hj.get(s); };
    /* a venda velha sai — menos a que tem NF de devolução ainda lembrada: a nota emitida bem depois ofereceria de novo a peça que já voltou por ela (Codex #2817) */
    const comNota = new Set(); for (const n of Object.keys(d.notas)) { const y = daNota(n, d, typeof x.itensDaNota === 'function' ? x.itensDaNota(n) : null); for (const k of (y && y.vendas) || []) comNota.add(k); }
    for (const pid of Object.keys(d.vendas)) if (!(t - Date.parse(d.vendas[pid].vista_em) < GUARDA_DIAS * DIA) && !comNota.has(d.vendas[pid].id)) delete d.vendas[pid];
    { const pgs = Object.fromEntries(Object.entries(Object.assign({}, d.paginas, seguir)).filter((y) => y[1] > 1)); if (Object.keys(pgs).length) d.paginas = pgs; else delete d.paginas; }
    for (const [p, em] of respostas) d.perguntei[p] = em;   /* (Codex #2817: também o apagado sem peça separada — perguntado toda rodada, cinco deles tiravam a vez dos outros pra sempre) */
    const voltaram = {}; for (const p of Object.keys(d.vendas)) { voltaram[p] = {}; for (const it of d.vendas[p].itens) { const k = chaveSku(hoje(it.codigo)); voltaram[p][k] = (voltaram[p][k] || 0) + it.quantidade; } }
    const sep = separadoDe(L.ls, ids.filter((p) => L.serve(d, p)), voltaram, hoje);
    for (const p of Object.keys(sep)) {   /* (a cancelada antes de alguém separar não está em `sep`: nada a devolver) */
      const c = Object.prototype.hasOwnProperty.call(x.conferidos, p) ? x.conferidos[p] || {} : null, g = (vigia[p] && typeof vigia[p] === 'object' && vigia[p]) || {}, b = achados.get(p) || {}, a = L.pedidos.get(p);
      d.vendas[p] = { id: idNaLista(p, vezes(d, p)), numero: curto(a.numero, 20), marketplace: curto(a.marketplace, 20), numero_loja: curto(b.numeroLoja || (c && c.numero_loja), 60), nf_venda: curto((c && c.nf_numero) || g.nf_numero, 20),
        vista_em: new Date(t).toISOString(), como: c ? 'conferida' : 'sem_conferir', ...(c && g.conferido_nao_saiu === true ? { nao_saiu: true } : {}), ...(apagadas.has(p) ? { apagada: true } : {}), itens: sep[p] };
      delete d.perguntei[p]; r.novas++;
    }
    for (const p of Object.keys(d.perguntei)) if (!L.pedidos.has(p)) delete d.perguntei[p];
    /* a NF de devolução de cada uma */
    for (const p of Object.keys(d.vendas)) {
      if (d.vendas[p].como === 'conferida' && vigia[p] && vigia[p].conferido_nao_saiu === true) d.vendas[p].nao_saiu = true;
      for (const de of [tratados[p], vigia[p]]) if (de && /^\d{1,20}$/.test(String(de.devolucao_id || ''))) { const n = d.notas[String(de.devolucao_id)] || (d.notas[String(de.devolucao_id)] = { em: t, pedidos: [], origens: [] }); if (!n.pedidos.includes(p)) n.pedidos.push(p); }
    }
    for (const id of Object.keys(d.notas)) if (t - d.notas[id].em > GUARDA_DIAS * DIA) delete d.notas[id];
    if (JSON.stringify(d) !== antes && !gravar(d)) return ERRO_GRAVAR;
    /* ── e as perguntas ao Devoluções: de que vendas é cada nota. A que ninguém perguntou primeiro, depois a mais antiga: a triagem pode dizer outra venda depois ── */
    if (Object.keys(d.vendas).length && typeof x.origem === 'function') {
      const perg = (id) => (d.notas[id] && d.notas[id].perguntada) || 0, vez = (x.notas || []).map(String).filter((id) => t - perg(id) >= PERGUNTA_DE_NOVO_MS).sort((a, b) => perg(a) - perg(b)), vieram = new Map();
      for (const id of vez.slice(0, ORIGENS)) {
        let q = null; try { q = await x.origem(id); } catch (e) { q = null; }
        if (!q || !q.ok || !Array.isArray(q.origens)) break;   /* (o Devoluções não respondeu: na próxima) */
        vieram.set(id, q.origens.map((y) => ({ pedido: curto(y.pedido, 60), pedido_bling: curto(y.pedido_bling, 20), nf_venda: curto(y.nf_venda, 20) })).filter((y) => y.pedido || y.pedido_bling || y.nf_venda));
      }
      if (vieram.size) {
        try { d = ler(); } catch (e) { return { ok: false, erro: e.message }; }
        for (const [id, origens] of vieram) d.notas[id] = { em: t, perguntada: t, pedidos: (d.notas[id] && d.notas[id].pedidos) || [], origens };
        if (!gravar(d)) return ERRO_GRAVAR;
      }
    }
    return r;
  }

  /* as vendas como entradas da lista → { id: nota }. Lança se o arquivo não lê */
  function notas() {
    const d = ler(), r = {};
    for (const p of Object.keys(d.vendas)) {
      const v = d.vendas[p];
      r[v.id] = { numero: v.numero || v.pedido || p, serie: null, data_emissao: new Date(Date.parse(v.vista_em) - 3 * 3600000).toISOString().slice(0, 19).replace('T', ' '), tipo: 'cancelada', cfops: [],
        venda: { pedido: v.pedido || p, ...(v.anulada ? { anulada: true } : {}), como: v.como, nao_saiu: v.nao_saiu === true, apagada: v.apagada === true, marketplace: v.marketplace || null }, itens: v.itens };
    }
    return r;
  }
  /* as vendas desta NF de devolução → { vendas: [o id de cada uma na lista], inteira } | null. `itens`: os da nota — entre duas vendas com o mesmo número da loja, a que tem os
     mesmos produtos dela (uma por origem: a nota de uma não tira a outra da lista). A que voltou a valer (`anulada`) só é das notas em que já tinham guardado peça dela, e
     essas notas não são da venda que o mesmo pedido virar depois */
  function daNota(id, dados, itens) {
    const d = dados || ler(), n = Object.prototype.hasOwnProperty.call(d.notas, String(id)) ? d.notas[String(id)] : null; if (!n) return null;
    const todas = Object.keys(d.vendas), presas = todas.filter((p) => d.vendas[p].anulada && (d.vendas[p].notas || []).includes(String(id))), antes = new Set(presas.map((p) => d.vendas[p].pedido));
    const livres = todas.filter((p) => !d.vendas[p].anulada && !antes.has(p)), vs = new Set(presas.concat(livres.filter((p) => n.pedidos.includes(p)))), usadas = new Set(); let inteira = true;
    const conta = (l) => { const c = {}; for (const it of l || []) if (it && it.nao_veio !== true) { const k = chaveSku(it.codigo); c[k] = (c[k] || 0) + Number(it.quantidade); } return JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]])); }, daqui = conta(itens);
    for (const y of n.origens) {
      if (presas.some((p) => casa(d.vendas[p], y))) continue;
      const certas = livres.filter((p) => casa(d.vendas[p], y) === 'certa'), loja = livres.filter((p) => casa(d.vendas[p], y) === 'loja');
      if (certas.length) { for (const p of certas) { vs.add(p); usadas.add(p); } continue; }
      if (!loja.length) { inteira = false; continue; }
      const resta = loja.filter((p) => !usadas.has(p)); if (!resta.length) continue;
      const p = resta.find((q) => vs.has(q)) || resta.find((q) => conta(d.vendas[q].itens) === daqui) || resta[0]; vs.add(p); usadas.add(p);
    }
    return vs.size ? { vendas: [...vs].map((p) => d.vendas[p].id), inteira } : null;
  }
  return { rodada, reativar, notas, daNota, ler };
}

/* o código velho vai ser de outro produto: as peças das vendas guardadas aqui passam pro código de hoje. Lança se não leu ou não gravou (quem chama não solta o código) */
function passarCodigos(arquivo, hoje) {
  let txt; try { txt = fs.readFileSync(arquivo, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return; throw e; }
  const d = JSON.parse(txt); if (!d || !d.vendas || typeof d.vendas !== 'object') throw new Error('as vendas canceladas a guardar estão ilegíveis');
  for (const v of Object.values(d.vendas)) for (const it of v.itens) it.codigo = hoje(it.codigo);
  const novo = JSON.stringify(d); if (novo !== txt) gravarAtomico(arquivo, novo);
}

module.exports = { criar, separadoDe, passarCodigos, idNaLista, ARQ, INICIO };
