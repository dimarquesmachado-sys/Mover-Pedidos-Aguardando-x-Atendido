'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/historico-paginas.js — A LISTA DE VENDAS DO PERÍODO LONGO, EM PÁGINAS QUE NÃO REPETEM NEM PERDEM PEDIDO (01/01/2027, GPT GD05)

   O banco guarda uma linha por ITEM e a tela pagina por PEDIDO. Até aqui o índice dizia quantas linhas cada pedido tinha, e a página era "pule 1.234 linhas e leia 210". Três furos, provados:
     · uma venda nova no começo da ordem empurrava as outras: a página 2 repetia o último pedido da 1 e perdia outro (o índice vale 10 minutos; as linhas mudam);
     · o índice parava em 80 mil linhas sem dizer nada;
     · o banco devolve no máximo 1.000 linhas por resposta: 200 pedidos de seis itens viravam 167, o último pela metade.

   AGORA a página é uma lista de PEDIDOS: o índice guarda o número de cada um, e as linhas são buscadas por número, quantas respostas do banco forem precisas. Cada pedido tem que vir com todas as
   linhas que o índice contou; não veio, o índice está velho: é refeito uma vez, e se ainda não fechar a resposta é "incompleta" — nunca um pedido pela metade.
   Toda leitura anda pela chave da linha (`id` maior que o último lido), não por "pule N": linha que entra ou sai no meio não desloca as outras. O total que o banco anuncia na 1ª resposta
   (Content-Range) diz quando acabou; sem ele, a resposta com menos de 1.000 linhas.

   O período inteiro pode ser trocado no meio da leitura (o backfill e a noturna apagam e gravam de novo, com ids maiores): as linhas velhas já lidas e as novas viriam juntas. O banco registra cada troca,
   e `assinar` (./historico-troca-no-meio) lê esse registro antes do índice e depois de cada página: mudou, refaz (Codex #2742).

   `versao` muda quando o índice é refeito: quem junta várias páginas (o Excel) recomeça se ela mudar no meio.

     pagina({ buscar, base, headers, cache, chave, filtro, busca?, lim, pagina, campos, lerPagina, assinar?, agora? })
       buscar: o fetch · base: 'https://…/vendas_historico?empresa=…&data_venda=…' · filtro: '&canal=eq.ml' ou '' · busca: '&or=(…)' — só os pedidos com linha que casa (vêm inteiros) — ou null
       lerPagina(buscar, url, opções, offset, tam, t0) → linhas: o leitor com prazo da casa (historico.js › _paginaComPrazo)
       assinar(): o texto das trocas do período, ou null quando não deu pra ler (aí não dá pra dizer que mudou)
       → { linhas (na ordem dos pedidos), pagina, total_paginas, total_pedidos, versao } | lança
   ═══════════════════════════════════════════════════════════════════════════════ */
const POR_VEZ = 1000, TETO_LINHAS = 200000, VALE_MS = 600000, SEM_NUMERO = '(sem número)', REGRAVANDO = 'as vendas do período estão sendo regravadas agora';

const mudou = (texto) => Object.assign(new Error('leitura do histórico INCOMPLETA: ' + texto + ' — tente de novo em alguns minutos'), { mudou: true });
const numeroDe = (l) => String((l && l.numero_pedido) || SEM_NUMERO);

/* todas as linhas do filtro, em quantas respostas forem → [linha]; lança se não vierem todas */
async function lerTudo(o, filtro, campos, t0) {
  const linhas = []; let ultimo = null, total = null, faixa = null;
  const buscar = async (u, op) => { const r = await o.buscar(u, op); faixa = r && r.headers && typeof r.headers.get === 'function' ? r.headers.get('content-range') : null; return r; };
  for (let n = 0; ; n++) {
    const url = o.base + (o.filtro || '') + filtro + '&select=id,' + campos + '&order=id.asc&limit=' + POR_VEZ + (ultimo === null ? '' : '&id=gt.' + encodeURIComponent(ultimo));
    const l = await o.lerPagina(buscar, url, { headers: n ? o.headers : Object.assign({}, o.headers, { Prefer: 'count=exact' }) }, n * POR_VEZ, POR_VEZ, t0);
    if (!n) { const m = /\/(\d+)$/.exec(String(faixa || '')); total = m ? Number(m[1]) : null; if (total > TETO_LINHAS) break; }
    for (const x of l) linhas.push(x);
    if (!l.length || linhas.length > TETO_LINHAS || (total === null ? l.length < POR_VEZ : linhas.length >= total)) break;
    ultimo = l[l.length - 1].id;
    if (ultimo === null || ultimo === undefined) throw new Error('leitura do histórico INCOMPLETA: a linha veio sem a chave dela');
  }
  if (Math.max(linhas.length, total || 0) > TETO_LINHAS) throw new Error('o período tem mais de ' + TETO_LINHAS / 1000 + ' mil itens vendidos: escolha um período menor');
  if (total !== null && linhas.length < total) throw mudou('vieram ' + linhas.length + ' de ' + total + ' linhas');
  return linhas;
}

/* o índice: cada pedido uma vez, do mais novo pro mais velho → { versao, pedidos: [{ n, d: o dia, c: quantas linhas tem (null na busca: só se sabe das que casaram), vazio: alguma tem o número '' }] } */
async function montarIndice(o, t0) {
  const trocas = o.assinar ? await o.assinar() : null;
  const achados = new Map();
  for (const l of await lerTudo(o, o.busca || '', 'numero_pedido,data_venda', t0)) {
    const n = numeroDe(l), d = String(l.data_venda || ''), a = achados.get(n);
    if (!a) achados.set(n, { n, d, c: o.busca ? null : 1 }); else { if (d > a.d) a.d = d; if (a.c !== null) a.c++; }
    if (l.numero_pedido === '') achados.get(n).vazio = true;
  }
  const pedidos = [...achados.values()].sort((a, b) => b.d.localeCompare(a.d) || b.n.localeCompare(a.n));
  return { trocas, versao: o.agora().toString(36) + '-' + pedidos.length.toString(36), pedidos };
}

/* as linhas destes pedidos, todas, na ordem deles */
async function linhasDe(o, alvos, t0) {
  if (!alvos.length) return [];
  const onde = new Map(alvos.map((a, i) => [a.n, i])), nums = alvos.filter((a) => a.n !== SEM_NUMERO), linhas = [];
  const cita = (n) => encodeURIComponent(/^[\w-]+$/.test(n) ? n : '"' + n.replace(/([\\"])/g, '\\$1') + '"');
  if (nums.length) linhas.push(...await lerTudo(o, '&numero_pedido=in.(' + nums.map((a) => cita(a.n)).join(',') + ')', o.campos, t0));
  const semNum = alvos.find((a) => a.n === SEM_NUMERO);
  if (semNum) linhas.push(...await lerTudo(o, semNum.vazio ? '&or=(numero_pedido.is.null,numero_pedido.eq.%22%22)' : '&numero_pedido=is.null', o.campos, t0));
  const conta = alvos.map(() => 0), dosAlvos = linhas.filter((l) => { const i = onde.get(numeroDe(l)); if (i === undefined) return false; conta[i]++; return true; });
  const torto = alvos.findIndex((a, i) => (a.c === null ? conta[i] === 0 : conta[i] !== a.c));
  if (torto >= 0) throw mudou(REGRAVANDO);
  /* dentro do pedido, a linha mais nova primeiro: o dia, a loja e o canal do pedido saem da 1ª */
  return dosAlvos.sort((a, b) => onde.get(numeroDe(a)) - onde.get(numeroDe(b)) || String(b.data_venda || '').localeCompare(String(a.data_venda || '')) || String(b.sku || '').localeCompare(String(a.sku || '')));
}

async function pagina(q) {
  const o = Object.assign({ agora: () => Date.now() }, q), t0 = Date.now();
  for (let volta = 1; ; volta++) {
    try {
      const g = o.cache[o.chave]; let idx = g && (o.agora() - g.ts) < VALE_MS ? g.dados : null;
      if (!idx) { idx = await montarIndice(o, t0); o.cache[o.chave] = { ts: o.agora(), dados: idx }; }   /* leitura incompleta lança antes: índice parcial não vai pro cache (14/10, 6.2) */
      const total = idx.pedidos.length, paginas = Math.max(1, Math.ceil(total / o.lim)), pg = Math.min(o.pagina, paginas);
      const linhas = await linhasDe(o, idx.pedidos.slice((pg - 1) * o.lim, pg * o.lim), t0), trocas = idx.trocas == null ? null : await o.assinar();
      if (trocas !== null && trocas !== idx.trocas) throw mudou(REGRAVANDO);
      return { linhas, pagina: pg, total_paginas: paginas, total_pedidos: total, versao: idx.versao };
    } catch (e) {
      if (!e || !e.mudou || volta >= 2) throw e;
      delete o.cache[o.chave];   /* o índice é de antes da mudança: refaz uma vez */
    }
  }
}

module.exports = { pagina, POR_VEZ, TETO_LINHAS, SEM_NUMERO };
