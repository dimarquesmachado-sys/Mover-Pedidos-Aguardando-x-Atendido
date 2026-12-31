'use strict';
/* lib/checkout/magalu-cobrado.js — QUANTO O MAGALU COBRA DE UM PEDIDO, PRO HISTÓRICO (25/12/2026; itens 4 e 6 de docs/MAGALU-COBRANCAS.md).

   O histórico gravava a taxa e o frete que o BLING traz, como se fossem o cobrado: a tarifa fixa por unidade não entrava em pedido nenhum, o
   percentual vinha errado e o frete, às vezes, era o do comprador. Agora, na ordem:
     1. o COFRE (lib/magalu-financeiro-cofre): o que o Magalu cobrou daquele pedido. Liquidado → comissão e frete reais; ainda não liquidado → a
        comissão é a real e o frete é o previsto pela regra;
     2. sem o pedido no cofre: a REGRA com o que se mediu nas vendas da loja — o percentual do contrato + a tarifa por unidade, e o frete previsto
        (lib/checkout/magalu-frete-pacote). É estimado, e a fonte diz.
   Pedido cancelado ou com devolução no cofre não serve de "cobrado": o Magalu já estornou parte (as chamadas veem `situacao`).

   Cofre que existe e não pôde ser lido LANÇA (o acerto não pode decidir sem ele); com `tolerante` (o backfill, que não pode parar), vale a regra
   e `aviso` é chamado uma vez.

   criar({ empresa, CACHE_DIR, readJson, lerBanco?, cofre?, tolerante?, aviso? }) → { doPedido(numeroLoja, { dia, itens: [{ sku, qtd, valor (da linha) }] }) }
     → { situacao: 'liquidado' | 'previa' | 'cancelado' | 'devolucao' | 'fora_do_cofre',
         comissao, comissao_fonte: 'real' | 'estimado' | null, frete, frete_fonte: 'real' | 'estimado' | null }   (null = não se sabe)
     doCofre(numeroLoja) → { situacao, comissao, frete }: só o que o Magalu cobrou de fato, sem a regra (null = o cofre não diz) — a caça das vendas usa (31/12) */
const { nivelDaLoja, previstoDoDisco } = require('./magalu-frete-pacote');
const { zeroSemProva } = require('../magalu-financeiro-cofre'), cent = (v) => Math.round(v * 100) / 100;

function criar(o) {
  const cofre = o.cofre || require('../magalu-financeiro-cofre').criarCofre();
  let regs = null; const registros = () => (regs || (regs = cofre.registros(o.empresa)));
  const base = { empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, readJson: o.readJson, registros };
  const loja = nivelDaLoja(base); let previsto = null;

  let ilegivel = false;
  function ler(numero) {
    if (ilegivel) return null;
    try { return cofre.ler(o.empresa, numero); } catch (e) { if (!o.tolerante) throw e; ilegivel = true; if (o.aviso) o.aviso(String((e && e.message) || e).slice(0, 160)); return null; }
  }
  function doCofre(numeroLoja) {
    const r = ler(numeroLoja), situacao = !r ? 'fora_do_cofre' : r.cancelado === true ? 'cancelado' : r.devolucao > 0 ? 'devolucao' : r.liquidado ? 'liquidado' : 'previa';
    return { situacao, comissao: (situacao === 'liquidado' || situacao === 'previa') && r.servicos > 0 ? cent(r.servicos + (r.tarifa_fixa || 0)) : null, frete: situacao === 'liquidado' && r.coparticipacao != null && !zeroSemProva(r) ? r.coparticipacao : null };   /* (Codex #2662) o zero sem prova não é frete zero */
  }
  function doPedido(numeroLoja, p) {
    const x = p || {}, itens = Array.isArray(x.itens) ? x.itens : [], c0 = doCofre(numeroLoja);
    const out = { situacao: c0.situacao, comissao: c0.comissao, comissao_fonte: c0.comissao == null ? null : 'real', frete: c0.frete, frete_fonte: c0.frete == null ? null : 'real' };
    if (out.comissao == null) {
      const c = loja.condicoesNoDia(x.dia), total = itens.reduce((s, it) => s + (Number(it.valor) || 0), 0), un = itens.reduce((s, it) => s + (Number(it.qtd) || 0), 0);
      if (c && c.pct && c.tarifa && total > 0 && un > 0) { out.comissao = cent(total * c.pct.valor / 100 + c.tarifa.valor * un); out.comissao_fonte = 'estimado'; }
    }
    if (out.frete == null) {
      if (!previsto) previsto = previstoDoDisco(Object.assign({ lerBanco: o.lerBanco }, base));
      const f = previsto(x.dia, itens, numeroLoja); if (f) { out.frete = f.valor; out.frete_fonte = 'estimado'; }
    }
    return out;
  }
  return { doPedido, doCofre };
}

/* O pedido do Magalu tem DOIS números: o código (só dígitos — a chave do cofre) e o UUID, que o Bling às vezes grava no lugar dele. Um lugar só pra
   traduzir (o backfill e o acerto usam): pela lista do próprio Magalu, e só quando aparece um UUID. A lista
   é cortada pelo dia UTC: vai até o dia seguinte, senão a venda das 21h em diante do último dia ficava sem tradução. */
const temCodigo = (v) => /^(LU-)?\d{6,25}$/i.test(String(v == null ? '' : v).trim());
async function codigosDoPeriodo(o) {
  const r = await o.fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/magalu/pedidos-do-dia?empresa=' + encodeURIComponent(o.magaluEmpresa) + '&k=' + encodeURIComponent(process.env.ADMIN_KEY || '') + '&desde=' + o.de + '&ate=' + require('./dia-venda-ml').diaSeguinte(o.ate) + '&paginas=60', { timeout: 120000 });
  const j = await r.json().catch(() => null); if (!j || !j.ok || !Array.isArray(j.pedidos)) throw new Error('a lista do Magalu não respondeu');
  const m = {}; for (const p of j.pedidos) if (p && p.id && p.code) m[String(p.id).trim()] = String(p.code).trim();
  return m;
}

module.exports = { criar, temCodigo, codigosDoPeriodo };
