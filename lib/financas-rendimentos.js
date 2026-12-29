'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-rendimentos.js — O QUE A APLICAÇÃO RENDEU, NO DRE (29/12/2026 — F5b de docs/NORTE-FINANCAS.md)

   O dinheiro parado no BTG rende, e isso é lucro da empresa que o DRE não via. Do extrato da conta investimento (lib/financas-btg) saem, por mês e por conta:
     · o rendimento, do quadro da Evolução Patrimonial        → receita, em Outras Receitas (no mês de perda, despesa)
     · o imposto que o banco reteve sobre ele                 → despesa, em Impostos e Taxas
     · o cashback, que entra na conta                         → receita, em Outras Receitas
   A TAXA DA CARTEIRA não passa por aqui: ela sai da conta e vai por lib/financas-gastos, com o dono dizendo uma vez. Conferido em três meses de extrato de verdade: o rendimento do quadro vem
   ANTES da taxa e sem o cashback (o que foi posto ou tirado = TED + cashback − taxa, no centavo). Nenhum dos três conta duas vezes.

   SÓ NO SIMPLES. Ali o imposto retido é definitivo: é custo. No Lucro Presumido o rendimento entra na base do IRPJ e da CSLL e o retido desconta do IRPJ: lançar só a receita mostraria um lucro
   sem o imposto dela. Nesses meses nada é lançado, e a tela diz.
   O que a pessoa lançou à mão com o mesmo valor é esse mesmo; o que ela mudou ou apagou não é refeito.

     itens(contas) → [{ id, que: 'rendimento' | 'imposto' | 'cashback', conta, numero, mes, valor }]     em centavos; valor com sinal (o que é ganho, positivo)
     planejar({ contas, config, lancamentos }) → { criar, mudar, apagar, restaurar, estado: Map(id → 'lancado' | 'espera' | 'a-mao' | 'mexido' | 'apagado' | 'presumido' | 'sem-regime' | 'sem-categoria') }
          no formato de lib/financas-gastos › planejar: quem aplica é a mesma rota
     noMes(contas, plano, fechado(mes) → bool) → [{ conta, numero, mes, estado }]     o estado do rendimento de cada mês, pra tela ('fechado' quando o mês do DRE não aceita)
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto'), { ORIGENS } = require('./financas-arquivo'), { regimeDoMes } = require('./dre-config'), { QUEM, daGente, DOS_DADOS, mesMais } = require('./financas-gastos');
const PREFIXO = 'rend-', NOME = Object.freeze({ rendimento: 'Rendimento da aplicação', imposto: 'Imposto sobre a aplicação', cashback: 'Cashback' }), GANHO = 'outras-receitas', PERDA = 'outras-despesas-operacionais', IMPOSTO = 'impostos-e-taxas';

function itens(contas) {
  const r = [];
  for (const c of contas) { if (c.conta !== 'btg') continue; const conta = crypto.createHash('sha256').update(c.conta + '|' + c.numero).digest('hex').slice(0, 10);
    for (const m of c.meses) {
      const bota = (que, valor) => { if (valor) r.push({ id: PREFIXO + conta + '-' + m.mes + '-' + que, que, conta: c.conta, numero: c.numero, mes: m.mes, valor }); };
      if (m.patrimonio) { bota('rendimento', m.patrimonio.rendimento); bota('imposto', m.patrimonio.imposto); }
      bota('cashback', m.linhas.filter((x) => /^cashback/i.test(x.historico) && !x.t).reduce((s, x) => s + x.valor, 0));
    } }
  return r;
}
const categoriaDe = (x) => (x.valor > 0 ? GANHO : x.que === 'imposto' ? IMPOSTO : PERDA);
function dadosDe(x) {
  const banco = ORIGENS[x.conta];
  return { categoria: categoriaDe(x), socio: null, fornecedor: banco, descricao: x.que === 'rendimento' && x.valor < 0 ? 'Perda da aplicação' : NOME[x.que], centavos: Math.abs(x.valor), mes: x.mes, vencimento: null, status: 'confirmado', sem_comprovante: true,   /* (não existe boleto disto: a prova é o extrato, e a tela não fica cobrando um) */
    obs: 'Pelo extrato do ' + banco + ' de ' + x.mes.slice(5) + '/' + x.mes.slice(0, 4) };
}
function planejar({ contas, config, lancamentos }) {
  const criar = [], mudar = [], apagar = [], restaurar = [], estado = new Map(), querem = new Set(), usados = new Set(), meus = new Map(lancamentos.filter((l) => String(l.pedido || '').startsWith(PREFIXO)).map((l) => [l.pedido, l]));
  const tipoDe = (id) => (config.categorias.find((c) => c.id === id) || {}).tipo, aMao = lancamentos.filter((l) => !l.apagado && !/^(bco|das|rend)-/.test(l.pedido || ''));
  for (const x of itens(contas)) {
    const l = meus.get(x.id), d = dadosDe(x), g = regimeDoMes(config, x.mes), cat = config.categorias.find((c) => c.id === d.categoria);
    if (l && l.apagado && l.apagado.por !== QUEM) { querem.add(x.id); estado.set(x.id, 'apagado'); continue; }
    if (l && !l.apagado && daGente(l)) { querem.add(x.id); estado.set(x.id, 'mexido'); continue; }
    /* (o regime que mudou depois: o que já tinha entrado sai, lá embaixo) */
    if (!g.ok || g.regime !== 'simples') { estado.set(x.id, g.ok ? 'presumido' : 'sem-regime'); continue; }
    querem.add(x.id);
    if (l && !l.apagado) { if (DOS_DADOS.some((k) => d[k] !== l[k])) mudar.push({ l, d }); estado.set(x.id, 'lancado'); continue; }
    const par = [0, -1, 1].map((n) => aMao.find((k) => !usados.has(k) && k.centavos === d.centavos && k.mes === mesMais(x.mes, n) && (x.valor > 0 ? tipoDe(k.categoria) === 'receita' : tipoDe(k.categoria) === 'despesa' && k.categoria === d.categoria))).find(Boolean);
    if (par) { usados.add(par); estado.set(x.id, 'a-mao'); continue; }
    if (!cat || !cat.ativa) { estado.set(x.id, 'sem-categoria'); continue; }
    if (l) restaurar.push({ id: x.id, l, d }); else criar.push({ id: x.id, d }); estado.set(x.id, 'espera');
  }
  for (const [id, l] of meus) if (!querem.has(id) && !l.apagado && !daGente(l)) apagar.push({ l });
  return { criar, mudar, apagar, restaurar, estado };
}
const noMes = (contas, plano, fechado) => itens(contas).filter((x) => x.que === 'rendimento').map((x) => { const e = plano.estado.get(x.id); return { conta: x.conta, numero: x.numero, mes: x.mes, estado: e === 'espera' && fechado(x.mes) ? 'fechado' : e }; });
module.exports = { PREFIXO, itens, planejar, noMes };
