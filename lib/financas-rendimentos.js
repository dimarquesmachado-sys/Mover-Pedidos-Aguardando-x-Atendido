'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-rendimentos.js — O QUE A APLICAÇÃO RENDEU, NO DRE (29/12/2026 — F5b de docs/NORTE-FINANCAS.md)

   O dinheiro parado no BTG rende, e isso é lucro da empresa que o DRE não via. Do extrato da conta investimento (lib/financas-btg) saem, por mês e por conta:
     · o rendimento, do quadro da Evolução Patrimonial        → receita, em Outras Receitas (no mês de perda, despesa)
     · o imposto que o banco reteve sobre ele                 → despesa, em Impostos e Taxas
     · o cashback, que entra na conta                         → receita, em Outras Receitas
   A TAXA DA CARTEIRA não passa por aqui: ela sai da conta e vai por lib/financas-gastos, com o dono dizendo uma vez. Conferido em três meses de extrato de verdade: o rendimento do quadro vem
   ANTES da taxa e sem o cashback (o que foi posto ou tirado = TED + cashback − taxa, no centavo). Nenhum dos três conta duas vezes.

   NO SIMPLES o imposto retido é definitivo: é custo. NO LUCRO PRESUMIDO (29/12) ele é adiantamento do IRPJ, e não vira despesa: o rendimento e o cashback entram inteiros na base do IRPJ e da CSLL
   do trimestre (lib/dre-presumido-mes › aplicacao) e o retido abate o IRPJ a pagar (lib/dre-conta-imposto). A provisão é pelo mês em que RENDEU, pra o lucro do mês já ter o imposto dele; a Receita cobra
   no resgate, e em maio e novembro (IN RFB 1.700/2017, art. 215; Solução de Consulta Cosit 335/2018): a guia do trimestre pode vir diferente, e o apurado pela contabilidade manda, como em tudo.
   O que a pessoa lançou à mão com o mesmo valor é esse mesmo; o que ela mudou ou apagou não é refeito.

     itens(contas) → [{ id, que: 'rendimento' | 'imposto' | 'cashback', conta, numero, mes, valor }]     em centavos; valor com sinal (o que é ganho, positivo)
     planejar({ contas, config, lancamentos, ocupados?: Set(ids que os gastos do extrato já usaram) }) → { criar, mudar, apagar, restaurar, confirmar, voltar, usados: Set(ids dos lançados à mão que são estes), estado: Map(id → 'lancado' | 'espera' | 'a-mao' | 'mexido' | 'apagado' | 'adiantado' (o retido, no Presumido) | 'outro-regime' | 'sem-regime' | 'sem-categoria') }
          no formato de lib/financas-gastos › planejar: quem aplica é a mesma rota
     juntar(plano dos gastos, este) → um plano só
     arquivo(CACHE_DIR) · lerBase(arquivo) → { ok, meses: { 'AAAA-MM': { valor, retido } } } | { ok: false, erro } · guardarBase(arquivo, contas, plano, config, limpo, fechado(mes) → bool)     o que entra na base do IRPJ e da CSLL nos meses
          do Lucro Presumido, pro DRE não precisar abrir os extratos. Com extrato por ler (`limpo` falso), o mês que não se viu fica como estava
     noMes(contas, plano, fechado(mes) → bool, config) → [{ conta, numero, mes, estado, presumido }]     o estado do rendimento de cada mês, pra tela ('fechado' quando o mês do DRE não aceita)
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto'), fs = require('fs'), path = require('path'), { gravarAtomico } = require('./escrita-atomica'), { ORIGENS } = require('./financas-arquivo'), { regimeDoMes } = require('./dre-config'), { QUEM, daGente, euConfirmei, DOS_DADOS, mesMais } = require('./financas-gastos');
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
function planejar({ contas, config, lancamentos, ocupados }) {
  const criar = [], mudar = [], apagar = [], restaurar = [], confirmar = [], voltar = [], estado = new Map(), querem = new Set(), usados = new Set(), livre = (l) => !(ocupados && ocupados.has(l.id)), sobra = [], meus = new Map(lancamentos.filter((l) => String(l.pedido || '').startsWith(PREFIXO)).map((l) => [l.pedido, l]));
  const tipoDe = (id) => (config.categorias.find((c) => c.id === id) || {}).tipo, aMao = lancamentos.filter((l) => !l.apagado && livre(l) && !/^(bco|das|rend)-/.test(l.pedido || ''));
  for (const x of itens(contas)) {
    const l = meus.get(x.id), d = dadosDe(x), g = regimeDoMes(config, x.mes);
    if (l && l.apagado && l.apagado.por !== QUEM) { querem.add(x.id); estado.set(x.id, 'apagado'); continue; }
    if (l && !l.apagado && daGente(l)) { querem.add(x.id); estado.set(x.id, 'mexido'); continue; }
    /* (o regime que mudou depois: o que já tinha entrado sai, lá embaixo) */
    if (!g.ok || !['simples', 'presumido'].includes(g.regime)) { estado.set(x.id, g.ok ? 'outro-regime' : 'sem-regime'); continue; }
    if (g.regime === 'presumido' && x.que === 'imposto') { estado.set(x.id, 'adiantado'); continue; }
    querem.add(x.id);
    if (l && !l.apagado) { if (DOS_DADOS.some((k) => d[k] !== l[k])) mudar.push({ l, d }); estado.set(x.id, 'lancado'); continue; }
    sobra.push({ x, l, d });
  }
  /* o que alguém já lançou à mão, como nos gastos: primeiro TODOS os do mesmo mês, depois os do mês do lado (que só valem confirmados). Senão o rendimento de setembro tomaria o lançamento
     de outubro, de mesmo valor (Codex #2477) */
  const mesmoQue = (k, { x, d }) => !usados.has(k.id) && k.centavos === d.centavos && (x.valor > 0 ? tipoDe(k.categoria) === 'receita' : tipoDe(k.categoria) === 'despesa' && k.categoria === d.categoria);
  const doMes = (k, y) => k.mes === y.x.mes, doLado = (k, y) => k.status === 'confirmado' && [-1, 1].some((n) => mesMais(y.x.mes, n) === k.mes);
  for (const serve of [doMes, doLado]) for (const y of sobra) {
    if (y.par) continue; const par = aMao.find((k) => mesmoQue(k, y) && serve(k, y)); if (!par) continue;
    /* estava previsto, e o extrato mostra que aconteceu. Se alguém já desmarcou, vale o que a pessoa disse */
    y.par = par; usados.add(par.id); estado.set(y.x.id, 'a-mao'); if (par.status === 'previsto' && !par.historico.some((h) => h.por !== QUEM && h.antes && h.antes.status === 'confirmado')) confirmar.push({ l: par });
  }
  for (const { x, l, d, par } of sobra) {
    if (par) continue; const cat = config.categorias.find((c) => c.id === d.categoria); if (!cat || !cat.ativa) { estado.set(x.id, 'sem-categoria'); continue; }
    if (l) restaurar.push({ id: x.id, l, d }); else criar.push({ id: x.id, d }); estado.set(x.id, 'espera');
  }
  for (const [id, l] of meus) if (!querem.has(id) && !l.apagado && !daGente(l)) apagar.push({ l });
  /* a receita prevista que eu confirmei e que nenhum extrato prova mais volta a ser prevista (a despesa quem volta é lib/financas-gastos: ver `juntar`) */
  for (const l of aMao) if (tipoDe(l.categoria) === 'receita' && !usados.has(l.id) && euConfirmei(l)) voltar.push({ l });
  return { criar, mudar, apagar, restaurar, confirmar, voltar, estado, usados };
}
/* o plano dos gastos e o daqui, num só. A despesa que ESTE confirmou não é "previsto que ninguém prova" pros gastos: senão um confirmaria e o outro voltaria, a cada rodada */
function juntar(gastos, rende) {
  const r = Object.assign({}, gastos); for (const k of ['criar', 'mudar', 'apagar', 'restaurar', 'confirmar', 'voltar']) r[k] = gastos[k].concat(rende[k]);
  r.voltar = r.voltar.filter(({ l }) => !rende.usados.has(l.id)); return r;
}
/* ── o que entra na base do IRPJ e da CSLL ── */
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-rendimentos.json'), noPresumido = (config, mes) => { const g = regimeDoMes(config, mes); return g.ok && g.regime === 'presumido'; };
function lerBase(arq) {
  let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, meses: {} } : { ok: false, erro: 'não li o rendimento das aplicações' }; }
  try { const j = JSON.parse(t), m = j.meses; if (j.v !== 1 || !m || typeof m !== 'object' || Array.isArray(m) || !Object.entries(m).every(([k, x]) => /^20\d\d-(0[1-9]|1[0-2])$/.test(k) && x && Number.isSafeInteger(x.valor) && Number.isSafeInteger(x.retido))) throw new Error('forma'); return { ok: true, meses: m }; } catch (e) { return { ok: false, erro: 'o arquivo do rendimento das aplicações não abre' }; }
}
function guardarBase(arq, contas, plano, config, limpo, fechado) {
  const antes = lerBase(arq); if (!antes.ok && !limpo) throw new Error(antes.erro); const novo = {};
  /* só conta o que está no DRE: o imposto de um ganho que o mês fechado não aceitou, ou que alguém apagou, seria prejuízo de mentira. O retido só abate se o rendimento dele entrou na conta */
  const noDRE = (id, mes) => { const e = plano.estado.get(id); return ['lancado', 'a-mao', 'mexido'].includes(e) || (e === 'espera' && !fechado(mes)); };
  for (const x of itens(contas)) {
    if (!noPresumido(config, x.mes)) continue; const m = novo[x.mes] = novo[x.mes] || { valor: 0, retido: 0 };
    if (x.que !== 'imposto') { if (noDRE(x.id, x.mes)) m.valor += x.valor; continue; }
    const dele = x.id.replace(/imposto$/, 'rendimento'); if (!plano.estado.has(dele) || noDRE(dele, x.mes)) m.retido -= x.valor;
  }
  const meses = limpo ? novo : Object.assign({}, antes.meses, novo), em = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k].valor, o[k].retido]));
  if (antes.ok && em(antes.meses) === em(meses)) return false;
  gravarAtomico(arq, JSON.stringify({ v: 1, meses }), { sincronizar: true }); return true;
}
const noMes = (contas, plano, fechado, config) => itens(contas).filter((x) => x.que === 'rendimento').map((x) => { const e = plano.estado.get(x.id); return { conta: x.conta, numero: x.numero, mes: x.mes, estado: e === 'espera' && fechado(x.mes) ? 'fechado' : e, presumido: noPresumido(config, x.mes) }; });
module.exports = { PREFIXO, itens, planejar, juntar, noMes, arquivo, lerBase, guardarBase };
