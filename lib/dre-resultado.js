'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-resultado.js — DA MARGEM DE CONTRIBUIÇÃO AO LUCRO LÍQUIDO (23/12/2026 — D6 de docs/NORTE-DRE.md)

   Junta a margem do mês (lib/dre-mes) com o que foi lançado à mão (lib/dre-lancamentos › doMes):
     margem de contribuição + outras receitas − despesas = LUCRO OPERACIONAL − retirada dos sócios = LUCRO LÍQUIDO

   No Lucro Presumido (P3), entre os dois: lucro operacional − IRPJ − CSLL − retiradas = LUCRO LÍQUIDO. `sobreLucro`: { irpj, csll } do mês
   (lib/dre-presumido-mes) · null: não deu pra calcular, e aí não há lucro líquido · ausente: o regime não tem (Simples).

   DOIS RESULTADOS, CADA UM COM O NOME: `confirmado` (só o que já foi confirmado) e `com_previsto` (somando o que ainda está previsto). O Jodda
   mostra um número só, com os dois misturados. As contas dos indicadores são as dele, conferidas num mês da AMBTotal:
     ponto de equilíbrio = despesas ÷ (margem ÷ receita bruta) · índice de cobertura = margem ÷ despesas ·
     margem de segurança = quanto a receita está acima do ponto de equilíbrio, em %
   SEM DADO NÃO É ZERO: sem a margem não há lucro nenhum; com a margem ≤ 0, nem ponto de equilíbrio nem cobertura; sem despesa lançada, a
   cobertura também não existe — e o aviso diz que o "lucro" ainda é só a margem.

   O crédito de imposto do frete e dos serviços (lib/dre-conta-imposto) soma no resultado: a despesa está lá pelo valor cheio. O de compra e de
   estoque fica fora da conta, à vista. A guia do Presumido nem aparece aqui: ela só dá baixa.
   FORA DA CONTA, à vista: a guia do imposto (já trocou o estimado, em lib/dre-mes) e a categoria "já contada pelo sistema".
   O MOTOBOY DO FLEX (o dono, 23/12: "no dashboard já desconta … aí depois eu pago o motoboy quinzenalmente"): só a DIFERENÇA entre o pago e o
   descontado nos pedidos deveria entrar. O descontado do mês ainda não dá pra somar — a venda da Shopee grava o motoboy junto com o frete
   dela, num número só (lib/checkout/backfill-motor) —, então a linha mostra o pago e diz "sem dado" na diferença. Nunca zero.

   fechar({ margem, receita, lancado, config, sobreLucro? }) → { despesas, receitas, creditos, creditos_fora, retiradas, conferencia, motoboy_flex, confirmado, com_previsto, avisos }
     margem e receita em centavos (ou null) · lancado: a resposta do doMes · cada lista: { id, nome, contabil?, confirmado, previsto }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const MOTOBOY = 'motoboy-flex';
const pct = (a, b) => Math.round(a / b * 10000) / 100;

function fechar({ margem, receita, lancado, config, sobreLucro }) {
  const cat = new Map(config.categorias.map((c) => [c.id, c])), socio = new Map(config.socios.map((s) => [s.id, s]));
  const juntar = (tipo, chave, montar) => {
    const m = new Map();
    for (const l of lancado.lancamentos) {
      if (cat.get(l.categoria).tipo !== tipo) continue;
      const id = chave(l);
      if (!m.has(id)) m.set(id, Object.assign(montar(id), { confirmado: 0, previsto: 0 }));
      m.get(id)[l.status] += l.centavos;
    }
    return [...m.values()].sort((a, b) => (b.confirmado + b.previsto) - (a.confirmado + a.previsto) || a.nome.localeCompare(b.nome, 'pt-BR'));
  };
  const porCategoria = (tipo) => juntar(tipo, (l) => l.categoria, (id) => ({ id, nome: cat.get(id).nome, contabil: cat.get(id).contabil }));
  const despesas = porCategoria('despesa'), receitas = porCategoria('receita'), conferencia = porCategoria('conferencia');
  const credito = porCategoria('credito'), recusa = (x) => (cat.get(x.id).recusa ? cat.get(x.id).recusa(lancado.mes) : null);   /* a MESMA regra que recusa o lançamento: regime trocado ou imposto desligado depois não deixa crédito no lucro (Codex #1661) */
  const creditos = credito.filter((x) => cat.get(x.id).soma && !recusa(x)), creditosFora = credito.filter((x) => !creditos.includes(x)).map((x) => Object.assign(x, { motivo: recusa(x) }));
  const retiradas = juntar('retirada', (l) => l.socio, (id) => ({ id, nome: (socio.get(id) || { nome: 'sócio que não está mais na configuração' }).nome }));

  const tributos = sobreLucro === undefined ? 0 : sobreLucro === null ? null : sobreLucro.irpj + sobreLucro.csll;
  const cenario = (comPrevisto) => {
    const soma = (l) => l.reduce((s, x) => s + x.confirmado + (comPrevisto ? x.previsto : 0), 0);
    const d = soma(despesas), r = soma(receitas) + soma(creditos), s = soma(retiradas);
    const operacional = margem === null ? null : margem + r - d, liquido = operacional === null || tributos === null ? null : operacional - tributos - s;
    const temReceita = receita !== null && receita > 0, positiva = margem !== null && margem > 0 && temReceita;
    const equilibrio = positiva ? Math.round(d * receita / margem) : null;
    return { despesas: d, outras_receitas: r, lucro_operacional: operacional, retiradas: s, lucro_liquido: liquido, lucro_liquido_pct: liquido === null || !temReceita ? null : pct(liquido, receita),
      ponto_equilibrio: equilibrio, indice_cobertura: positiva && d > 0 ? Math.round(margem / d * 100) / 100 : null, margem_seguranca_pct: equilibrio === null ? null : pct(receita - equilibrio, receita) };
  };
  const confirmado = cenario(false), comPrevisto = cenario(true), avisos = [];
  const previstas = lancado.lancamentos.filter((l) => l.status === 'previsto' && (['despesa', 'receita', 'retirada'].includes(cat.get(l.categoria).tipo) || cat.get(l.categoria).soma)).length;
  if (!despesas.length) avisos.push('Nenhuma despesa lançada neste mês: o lucro abaixo ainda é só a margem.');
  if (previstas) avisos.push(previstas + ' lançamento(s) ainda previsto(s): confirme o que já foi pago ou recebido.');

  const mb = conferencia.find((x) => x.id === MOTOBOY);
  const motoboy = mb ? { pago: mb.confirmado, previsto: mb.previsto, descontado: null, diferenca: null, motivo: 'o total que os pedidos já descontaram de motoboy neste mês ainda não sai separado do frete da Shopee' } : null;
  if (mb) avisos.push('O motoboy do Flex pago não entra no lucro: os pedidos já descontaram um valor por entrega. A diferença entre os dois ainda não é calculada.');
  return { despesas, receitas, creditos, creditos_fora: creditosFora, retiradas, conferencia, motoboy_flex: motoboy, confirmado, com_previsto: comPrevisto, avisos, ...(sobreLucro === undefined ? {} : { sobre_o_lucro: sobreLucro }) };
}

module.exports = { fechar };
