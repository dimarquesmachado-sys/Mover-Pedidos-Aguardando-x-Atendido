'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-linhas.js — O MÊS DO DRE EM LINHAS, do jeito que se lê (24/12/2026; saiu da tela, docs/NORTE-DRE.md D8)

   A tela (lib/checkout/painel/dre) e a planilha da contabilidade (lib/dre-exportar) usam ESTAS funções: "o total da planilha = o da tela" porque é a
   mesma conta. A tela recebe o texto delas (`paraTela`): aqui não se usa nada de fora, a não ser `reais`, que as duas têm.

     linhasDoMes(d, 'confirmado' | 'com_previsto') → [{ id, nome, g?, v (centavos com o sinal da conta; null = sem dado), total?, fim?, abre?, previsto? }]
     foraDaSoma(d) → [{ nome, v, porque }]          d: a resposta do /dre-mes-ler
   ═══════════════════════════════════════════════════════════════════════════════ */
const reais = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function linhasDoMes(d, cenario){
  const f = [], comPrev = cenario === 'com_previsto', R = d.resultado, c = R && R[cenario];
  const das = (g) => { for (const l of d.linhas) if (l.grupo === g) f.push({ id: l.id, nome: l.nome, g, v: l.centavos === null ? null : l.sinal * l.centavos, abre: l.id === 'impostos' && d.presumido && d.presumido.venda ? { tipo: 'conta', id: 'venda' } : undefined }); };
  das('pedidos'); f.push({ id: 'margem_pedidos', nome: 'Margem dos pedidos', v: d.margem_pedidos, total: true });
  das('mercado_livre'); das('shopee'); f.push({ id: 'margem', nome: 'Margem de contribuição', v: d.margem_contribuicao, total: true });
  if (!R) { f.push({ id: 'lucro_operacional', nome: 'Lucro operacional', v: null, total: true }, { id: 'lucro_liquido', nome: 'Lucro líquido', v: null, total: true, fim: true, semLancamentos: true }); return f; }
  const abre = (lista, tipo, sinal, antes) => { for (const x of lista) { const v = x.confirmado + (comPrev ? x.previsto : 0); if (v) f.push({ id: tipo + ':' + x.id, nome: antes + x.nome, v: sinal * v, abre: { tipo, id: x.id }, previsto: comPrev && x.previsto > 0 }); } };
  abre(R.receitas, 'receita', 1, ''); abre(R.creditos, 'credito', 1, ''); abre(R.despesas, 'despesa', -1, '');
  const sobre = R.sobre_o_lucro;   /* undefined: o regime não tem (Simples) · null: não deu pra calcular */
  f.push({ id: 'lucro_operacional', nome: sobre === undefined ? 'Lucro operacional' : 'Lucro antes do IRPJ e da CSLL', v: c.lucro_operacional, total: true });
  if (sobre !== undefined) for (const [k, nome] of [['irpj', 'IRPJ'], ['csll', 'CSLL']]) f.push({ id: k, nome: nome + (d.presumido.lucro.ok && d.presumido.lucro[k].apurado ? ' (apurado)' : d.presumido.lucro.estado === 'provisao' ? ' (provisão)' : ''), v: sobre ? -sobre[k] : null, abre: { tipo: 'conta', id: k } });
  abre(R.retiradas, 'retirada', -1, 'Saque: ');
  for (const a of d.ajustes || []) f.push({ id: 'ajuste:' + a.mes, nome: 'Ajuste de ' + a.mes.slice(5) + '/' + a.mes.slice(0, 4), v: a.valor });   /* (o que mudou num mês já fechado: lib/dre-fechamento) */
  f.push({ id: 'lucro_liquido', nome: 'Lucro líquido', v: c.lucro_liquido, total: true, fim: true });
  return f;
}

function foraDaSoma(d){
  const f = d.informativo.map((x) => ({ nome: x.nome, v: x.centavos, porque: x.porque })), R = d.resultado;
  if (d.imposto && d.imposto.estado === 'apurado') f.unshift({ nome: 'Imposto estimado (trocado pela guia paga)', v: d.imposto.estimado, porque: 'a guia ' + (d.imposto.diferenca > 0 ? 'veio ' + reais(d.imposto.diferenca) + ' maior' : d.imposto.diferenca < 0 ? 'veio ' + reais(-d.imposto.diferenca) + ' menor' : 'veio igual') + ': é essa a diferença pra margem do dashboard' });
  if (R) for (const x of R.creditos_fora) f.push({ nome: x.nome, v: x.confirmado + x.previsto, porque: x.motivo ? 'não vale como crédito: ' + x.motivo : 'abate o imposto a recolher; não soma no lucro, porque barateia a mercadoria e o custo dela já está na conta' });
  if (R) for (const x of R.conferencia) f.push({ nome: x.nome, v: x.confirmado + x.previsto, porque: 'já sai da margem nos pedidos ou nas cobranças do marketplace' + (x.id === 'motoboy-flex' ? '; a diferença pro que os pedidos descontaram: sem dado' : '') });
  return f;
}

const paraTela = () => linhasDoMes.toString() + '\n' + foraDaSoma.toString();
module.exports = { linhasDoMes, foraDaSoma, reais, paraTela };
