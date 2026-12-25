'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/flex-repasse-mp.js — O QUE O MERCADO LIVRE REPASSA PELO ENVIO NO FLEX (25/12/2026). As três empresas.

   No Flex quem entrega é o motoboy da loja (o custo da ⚙️) e o ML REPASSA um valor pelo envio: o que o comprador pagou (~R$ 10,99) ou
   a ajuda do ML (~R$ 1,49). As vendas do dia já somavam isso (`credito_ml`, do /shipments/costs); no histórico sumia — a fatura do ML
   não traz esse crédito (a distribuição de ml-billing › aplicarCreditosFlex nunca achou um "bônus de envio") e a tabela da Girassol
   nem tem a coluna. Medido na AMBTotal contra o extrato do Mercado Pago, venda a venda (outubro/2026): em 52 das 57 vendas Flex a
   diferença entre o que entrou no saldo e o dashboard é, no centavo, o lançamento `shipping` da venda.

   A fonte é o extrato (relatório de Liberações, lib/checkout/chat-extrato-mp — o arquivo baixado fica no disco): `shipping` menos
   `shipping_cancel` da venda. O histórico grava frete = motoboy − repasse, como o Flex da Shopee já faz (pode dar crédito).

   NÃO SEI ≠ ZERO: sem token, sem relatório que cubra a liberação, ou venda ainda não liberada = null; o motoboy fica inteiro (como era)
   e a rodada conta (`_backfill.flex_ml`). Venda em que o ML também DESCONTOU envio não é adivinhada: null.
   E a soma só vale INTEIRA (Codex #1782): o estorno pode estar no relatório que não deu pra ler. Relatório que falhou = ninguém recebe
   repasse nesta rodada; dia sem relatório no meio = null pra venda que já tinha lançamento antes dele.
   ═════════════════════════════════════════════════════════════════════ */
const EXT = require('./chat-extrato-mp');
const LIBERA_ATE_DIAS = 60;   /* a venda é liberada depois da entrega; em reclamação, bem depois */
const JANELA_DIAS = 30;       /* (Codex #1782) os relatórios são diários e a leitura abre até 45 por vez: o período vai em janelas que cabem nela */
const ENVIO = new Set(['shipping', 'shipping_cancel']);

/* os lançamentos (e os dias SEM relatório no meio deles) → { vendas: Map(venda → centavos | null), pacotes: Map(pacote → centavos | null) } */
function somar(linhas, buracos) {
  const vendas = new Map(), pacotes = new Map();
  const poe = (m, k, x) => {
    if (!k) return;
    const s = m.get(k) || { n: 0, c: 0, duvida: false };
    if ((buracos || []).some((g) => g >= x.dia)) s.duvida = true;
    if (ENVIO.has(x.descricao)) { s.n++; if (x.credito == null || x.debito == null) s.duvida = true; else s.c += x.credito - x.debito; }
    if (x.envio !== 0) s.duvida = true;   /* o ML também cobrou envio nesta venda — ou não dá pra ler se cobrou (Codex #1782) */
    m.set(k, s);
  };
  for (const x of linhas) { poe(vendas, x.venda, x); poe(pacotes, x.pacote, x); }
  /* (Codex #1782) movimento de envio que não diz de QUAL venda é (o estorno de um carrinho traz só o pacote ou o envio, e há várias vendas
     nele): a parte de cada uma não se sabe — todas as que dividem aquele pacote ou envio ficam em dúvida. O mesmo pro pacote. */
  const duvidar = (m, dono) => {
    const pac = new Set(), rem = new Set();
    for (const x of linhas) if (!x[dono] && (ENVIO.has(x.descricao) || x.envio !== 0)) { if (x.pacote) pac.add(x.pacote); if (x.remessa) rem.add(x.remessa); }
    for (const x of linhas) if (x[dono] && (pac.has(x.pacote) || rem.has(x.remessa))) m.get(x[dono]).duvida = true;
  };
  duvidar(vendas, 'venda'); duvidar(pacotes, 'pacote');
  return { vendas, pacotes };
}
const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const valor = (s) => (!s || !s.n || s.duvida ? null : Math.max(0, s.c) / 100);

/* { empresa, CACHE_DIR, de, ate, fetch?, tokenMP? } → { daVenda(numero_loja) → reais | null, estado } — lê o extrato uma vez, na 1ª venda Flex */
function criar(o) {
  const estado = { com_repasse: 0, sem_repasse: 0, valor: 0, erro: null };
  let lido = null;
  const ler = async () => {
    try {
      const token = o.tokenMP != null ? o.tokenMP : process.env['MP_ACCESS_TOKEN_' + String(o.empresa).toUpperCase()];
      if (!token) { estado.erro = 'sem o acesso ao Mercado Pago'; return null; }
      const de = String(o.de).slice(0, 10), fim = somaDias(String(o.ate).slice(0, 10), LIBERA_ATE_DIAS);
      const linhas = [], sem = []; let faltou = 0, semData = 0, ultimo = '';
      /* janelas sem dia repetido: cada lançamento (pelo dia da liberação) entra em uma só */
      for (let d = de; d <= fim; d = somaDias(d, JANELA_DIAS)) {
        const z = somaDias(d, JANELA_DIAS - 1);
        const a = await EXT.lancamentos({ empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, fetch: o.fetch || ((...x) => global.fetch(...x)), token }, { de: d, ate: z < fim ? z : fim });
        if (a.erro) { estado.erro = String(a.erro).slice(0, 160); return null; }
        for (const x of a.linhas) linhas.push(x);
        faltou += a.falharam.length + a.semTempo + a.naoLidos; semData += a.semDia;
        sem.push(...a.sem, ...a.parciais); for (const u of a.usados) if (u.ate > ultimo) ultimo = u.ate;
      }
      if (faltou) { estado.erro = faltou + ' relatório(s) não lidos'; return null; }
      if (semData) { estado.erro = 'lançamento sem data legível no extrato'; return null; }   /* pode ser o estorno de qualquer venda */
      EXT.ligarPelaRemessa(linhas);   /* de novo, com tudo junto: o estorno que só traz o envio pode estar noutra janela */
      /* buraco é o que falta NO MEIO. O que vem depois do último relatório (e o resto do último dia dele) é o que ainda não aconteceu ou não
         foi publicado: vale pra toda venda recente, e contar como dúvida tiraria o repasse de todas — refazer o período atualiza */
      return somar(linhas, sem.filter((d) => d < ultimo));
    } catch (e) { estado.erro = String((e && e.message) || e).slice(0, 160); return null; }
  };
  return {
    estado,
    async daVenda(nl) {
      const k = String(nl == null ? '' : nl).trim();
      if (!lido) lido = ler();
      const m = await lido;
      const v = m && k ? valor(m.vendas.has(k) ? m.vendas.get(k) : m.pacotes.get(k)) : null;   /* o número da venda; no carrinho, o do pacote */
      if (v == null) estado.sem_repasse++;
      else { estado.com_repasse++; estado.valor = Math.round((estado.valor + v) * 100) / 100; }
      return v;
    },
  };
}

module.exports = { criar, somar, valor, LIBERA_ATE_DIAS };
