'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O HISTÓRICO FOI REFEITO ENQUANTO EU LIA? (28/12/2026, auditoria do Codex A128)

   O histórico de vendas é lido em páginas, na ordem do id. A troca segura do período (lib/checkout/troca-periodo-historico, a que o
   backfill e a rotina da noite usam) apaga as vendas do período e grava as mesmas de novo, com ids MAIORES. Caindo no meio de uma
   leitura, as primeiras páginas trazem a versão antiga e as seguintes a nova: mil vendas viram duas mil, e o Plano de Compra manda
   comprar o dobro.

   O banco registra cada troca (tabela vendas_historico_trocas, sql/historico-troca-segura.sql). Aqui se olha esse registro antes e
   depois da leitura; mudou, lê tudo de novo.

   assinatura({ fetch, url, headers, empresa, de, ate, prazos }) → texto com as últimas trocas que tocam o período
       '' quando não houve nenhuma, ou quando o banco não tem a tabela (404: sem ela a troca não existe).
       null quando não deu pra ler — "não sei", nunca "não mudou".
   semTrocaNoMeio(assinar, ler, vezes = 3) → { valor, conferido }
       `conferido: false` = a leitura saiu, mas não deu pra confirmar que nada mudou no meio (quem usa avisa).
       Mudou em todas as `vezes` → erro: sem número é melhor que número em dobro.
   ───────────────────────────────────────────────────────────────────────────── */
const PRAZOS = { pagina: 15000, leitura: 15000 };
const ULTIMAS = 50;

async function assinatura(o) {
  const u = String(o.url).replace(/\/+$/, '') + '/rest/v1/vendas_historico_trocas?empresa=eq.' + encodeURIComponent(o.empresa) +
    '&de=lte.' + o.ate + '&ate=gte.' + o.de + '&select=lote&order=em.desc,lote.desc&limit=' + ULTIMAS;
  let status = null;
  const buscar = async (url, op) => { const r = await o.fetch(url, op); status = r ? r.status : null; return r; };
  try {
    const linhas = await require('./historico')._paginaComPrazo(buscar, u, { headers: o.headers }, 0, ULTIMAS, Date.now(), o.prazos || PRAZOS);
    const lotes = linhas.map((l) => (l && typeof l.lote === 'string' ? l.lote : null));
    return lotes.includes(null) ? null : lotes.join('\n');
  } catch (e) { return status === 404 ? '' : null; }
}

async function semTrocaNoMeio(assinar, ler, vezes) {
  const max = Number(vezes) > 0 ? Number(vezes) : 3;
  let antes = await assinar();
  for (let v = 1; ; v++) {
    const valor = await ler();
    const depois = await assinar();
    if (antes == null || depois == null) return { valor, conferido: false };
    if (antes === depois) return { valor, conferido: true };
    if (v >= max) throw new Error('o histórico de vendas está sendo refeito agora — calcule de novo daqui a alguns minutos');
    antes = depois;
  }
}

module.exports = { assinatura, semTrocaNoMeio, PRAZOS };
