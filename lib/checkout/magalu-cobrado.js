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
         comissao, comissao_fonte: 'real' | 'estimado' | null, frete, frete_fonte: 'real' | 'estimado' | null }   (null = não se sabe) */
const { nivelDaLoja, previstoDoDisco } = require('./magalu-frete-pacote');
const cent = (v) => Math.round(v * 100) / 100;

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
  function doPedido(numeroLoja, p) {
    const x = p || {}, itens = Array.isArray(x.itens) ? x.itens : [], r = ler(numeroLoja);
    const situacao = !r ? 'fora_do_cofre' : r.cancelado === true ? 'cancelado' : r.devolucao > 0 ? 'devolucao' : r.liquidado ? 'liquidado' : 'previa';
    const out = { situacao, comissao: null, comissao_fonte: null, frete: null, frete_fonte: null };
    if ((situacao === 'liquidado' || situacao === 'previa') && r.servicos > 0) { out.comissao = cent(r.servicos + (r.tarifa_fixa || 0)); out.comissao_fonte = 'real'; }
    if (situacao === 'liquidado' && r.coparticipacao != null) { out.frete = r.coparticipacao; out.frete_fonte = 'real'; }
    if (out.comissao == null) {
      const c = loja.condicoesNoDia(x.dia), total = itens.reduce((s, it) => s + (Number(it.valor) || 0), 0), un = itens.reduce((s, it) => s + (Number(it.qtd) || 0), 0);
      if (c && c.pct && c.tarifa && total > 0 && un > 0) { out.comissao = cent(total * c.pct.valor / 100 + c.tarifa.valor * un); out.comissao_fonte = 'estimado'; }
    }
    if (out.frete == null) {
      if (!previsto) previsto = previstoDoDisco(Object.assign({ lerBanco: o.lerBanco }, base));
      const f = previsto(x.dia, itens); if (f) { out.frete = f.valor; out.frete_fonte = 'estimado'; }
    }
    return out;
  }
  return { doPedido };
}

module.exports = { criar };
