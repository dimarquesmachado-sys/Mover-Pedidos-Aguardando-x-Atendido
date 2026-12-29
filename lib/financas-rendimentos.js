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
     planejar({ contas, config, lancamentos, ocupados?: Set(ids que os gastos do extrato já usaram) }) → { criar, mudar, apagar, restaurar, confirmar, voltar, usados: Set(ids dos lançados à mão que são estes), par: Map(id → id do lançado à mão que é ele), estado: Map(id → 'lancado' | 'espera' | 'a-mao' | 'mexido' | 'apagado' | 'adiantado' (o retido, no Presumido) | 'outro-regime' | 'sem-regime' | 'sem-categoria') }
          no formato de lib/financas-gastos › planejar: quem aplica é a mesma rota
     juntar(plano dos gastos, este) → um plano só
     arquivo(CACHE_DIR) · lerGuardado(arquivo) → { ok, itens: { id: { que, mes, valor, a_mao: id do lançamento | null } } } | { ok: false, erro } · guardar(arquivo, contas, plano, limpo)     o que os lançamentos não dizem, pro DRE
          não precisar abrir os extratos. Com extrato por ler (`limpo` falso), o item que não se viu fica como estava
     base(guardado, lancamentos | null: não li, config) → { ok, meses: { 'AAAA-MM': { valor, retido } } } | { ok: false, erro }     o que entra na base do IRPJ e da CSLL em cada mês do Lucro Presumido, com os lançamentos de agora
     noMes(contas, plano, fechado(mes) → bool, config) → [{ conta, numero, mes, estado, presumido }]     o estado do rendimento de cada mês, pra tela ('fechado' quando o mês do DRE não aceita)
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto'), fs = require('fs'), path = require('path'), { gravarAtomico } = require('./escrita-atomica'), { ORIGENS } = require('./financas-arquivo'), { regimeDoMes } = require('./dre-config'), { QUEM, daGente, euConfirmei, DOS_DADOS, mesMais } = require('./financas-gastos');
const PREFIXO = 'rend-', NOME = Object.freeze({ rendimento: 'Rendimento da aplicação', imposto: 'Imposto sobre a aplicação', cashback: 'Cashback' }), GANHO = 'outras-receitas', PERDA = 'outras-despesas-operacionais', IMPOSTO = 'impostos-e-taxas';

const idDe = (c, mes, que) => PREFIXO + crypto.createHash('sha256').update(c.conta + '|' + c.numero).digest('hex').slice(0, 10) + '-' + mes + '-' + que;
function itens(contas) {
  const r = [];
  for (const c of contas) { if (c.conta !== 'btg') continue;
    for (const m of c.meses) {
      const bota = (que, valor) => { if (valor) r.push({ id: idDe(c, m.mes, que), que, conta: c.conta, numero: c.numero, mes: m.mes, valor }); };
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
  const criar = [], mudar = [], apagar = [], restaurar = [], confirmar = [], voltar = [], estado = new Map(), querem = new Set(), usados = new Set(), par = new Map(), livre = (l) => !(ocupados && ocupados.has(l.id)), sobra = [], meus = new Map(lancamentos.filter((l) => String(l.pedido || '').startsWith(PREFIXO)).map((l) => [l.pedido, l]));
  const tipoDe = (id) => (config.categorias.find((c) => c.id === id) || {}).tipo, aMao = lancamentos.filter((l) => !l.apagado && livre(l) && !/^(bco|das|rend)-/.test(l.pedido || ''));
  for (const x of itens(contas)) {
    const l = meus.get(x.id), d = dadosDe(x), g = regimeDoMes(config, x.mes);
    if (l && l.apagado && l.apagado.por !== QUEM) { querem.add(x.id); estado.set(x.id, 'apagado'); continue; }
    if (l && !l.apagado && daGente(l)) { querem.add(x.id); estado.set(x.id, 'mexido'); continue; }
    /* (o regime que mudou depois: o que já tinha entrado sai, lá embaixo) */
    if (!g.ok || !['simples', 'presumido'].includes(g.regime)) { estado.set(x.id, g.ok ? 'outro-regime' : 'sem-regime'); continue; }
    if (g.regime === 'presumido' && x.que === 'imposto') { estado.set(x.id, 'adiantado'); sobra.push({ x, l, d, soCasa: true }); continue; }   /* (não se lança, mas se alguém já lançou como despesa é preciso saber: não abate também — Codex #2486) */
    querem.add(x.id);
    if (l && !l.apagado) { if (DOS_DADOS.some((k) => d[k] !== l[k])) mudar.push({ l, d }); estado.set(x.id, 'lancado'); continue; }
    sobra.push({ x, l, d });
  }
  /* o que alguém já lançou à mão, como nos gastos: primeiro TODOS os do mesmo mês, depois os do mês do lado (que só valem confirmados). Senão o rendimento de setembro tomaria o lançamento
     de outubro, de mesmo valor (Codex #2477) */
  const mesmoQue = (k, { x, d }) => !usados.has(k.id) && k.centavos === d.centavos && (x.valor > 0 ? tipoDe(k.categoria) === 'receita' : tipoDe(k.categoria) === 'despesa' && k.categoria === d.categoria);
  const doMes = (k, y) => k.mes === y.x.mes, doLado = (k, y) => k.status === 'confirmado' && [-1, 1].some((n) => mesMais(y.x.mes, n) === k.mes);
  for (const serve of [doMes, doLado]) for (const y of sobra) {
    if (y.par) continue; const par2 = aMao.find((k) => mesmoQue(k, y) && serve(k, y) && (!y.soCasa || k.status === 'confirmado')); if (!par2) continue;
    /* estava previsto, e o extrato mostra que aconteceu. Se alguém já desmarcou, vale o que a pessoa disse */
    y.par = par2; usados.add(par2.id); par.set(y.x.id, par2.id); estado.set(y.x.id, 'a-mao'); if (par2.status === 'previsto' && !par2.historico.some((h) => h.por !== QUEM && h.antes && h.antes.status === 'confirmado')) confirmar.push({ l: par2 });
  }
  for (const y of sobra) {
    if (y.par || y.soCasa) continue; const { x, l, d } = y, cat = config.categorias.find((c) => c.id === d.categoria); if (!cat || !cat.ativa) { estado.set(x.id, 'sem-categoria'); continue; }
    if (l) restaurar.push({ id: x.id, l, d }); else criar.push({ id: x.id, d }); estado.set(x.id, 'espera');
  }
  for (const [id, l] of meus) if (!querem.has(id) && !l.apagado && !daGente(l)) apagar.push({ l });
  /* a receita prevista que eu confirmei e que nenhum extrato prova mais volta a ser prevista (a despesa quem volta é lib/financas-gastos: ver `juntar`) */
  for (const l of aMao) if (tipoDe(l.categoria) === 'receita' && !usados.has(l.id) && euConfirmei(l)) voltar.push({ l });
  return { criar, mudar, apagar, restaurar, confirmar, voltar, estado, usados, par };
}
/* o plano dos gastos e o daqui, num só. A despesa que ESTE confirmou não é "previsto que ninguém prova" pros gastos: senão um confirmaria e o outro voltaria, a cada rodada */
function juntar(gastos, rende) {
  const r = Object.assign({}, gastos); for (const k of ['criar', 'mudar', 'apagar', 'restaurar', 'confirmar', 'voltar']) r[k] = gastos[k].concat(rende[k]);
  r.voltar = r.voltar.filter(({ l }) => !rende.usados.has(l.id)); return r;
}
/* ── o que entra na base do IRPJ e da CSLL ──
   A base sai dos LANÇAMENTOS, lidos na hora em que o DRE é montado: o que alguém mudou, moveu, apagou ou marcou como previsto muda o imposto junto (Codex #2486). O arquivo só guarda o que eles não dizem:
   quanto o banco reteve, e qual lançamento feito à mão é o rendimento de um extrato */
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'dre-rendimentos.json'), noPresumido = (config, mes) => { const g = regimeDoMes(config, mes); return g.ok && g.regime === 'presumido'; };
const itemOk = ([id, x]) => id.startsWith(PREFIXO) && !!x && Object.keys(NOME).includes(x.que) && /^20\d\d-(0[1-9]|1[0-2])$/.test(x.mes) && Number.isSafeInteger(x.valor) && (x.a_mao === null || typeof x.a_mao === 'string');
function lerGuardado(arq) {
  let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, itens: {} } : { ok: false, erro: 'não li o rendimento das aplicações' }; }
  try { const j = JSON.parse(t), i = j.itens; if (j.v !== 1 || !i || typeof i !== 'object' || Array.isArray(i) || !Object.entries(i).every(itemOk)) throw new Error('forma'); return { ok: true, itens: i }; } catch (e) { return { ok: false, erro: 'o arquivo do rendimento das aplicações não abre' }; }
}
function guardar(arq, contas, plano, limpo) {
  const antes = lerGuardado(arq); if (!antes.ok && !limpo) throw new Error(antes.erro);
  const novo = Object.fromEntries(itens(contas).map((x) => [x.id, { que: x.que, mes: x.mes, valor: x.valor, a_mao: plano.par.get(x.id) || null }]));
  /* com extrato por ler, fica só o que não se leu agora: o imposto que o extrato novo corrigiu pra zero sai (Codex #2486). Mês sem o quadro da Evolução Patrimonial não disse nada do rendimento */
  const ficam = limpo ? {} : Object.assign({}, antes.itens); for (const c of contas) for (const m of c.meses) for (const que of m.patrimonio ? Object.keys(NOME) : ['cashback']) delete ficam[idDe(c, m.mes, que)];
  const tudo = Object.assign(ficam, novo), em = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k].que, o[k].mes, o[k].valor, o[k].a_mao]));   /* (por item: a outra conta do mesmo mês, que não abriu agora, fica) */
  if (antes.ok && em(antes.itens) === em(tudo)) return false;
  gravarAtomico(arq, JSON.stringify({ v: 1, itens: tudo }), { sincronizar: true }); return true;
}
function base(guardado, lancamentos, config) {
  if (!guardado.ok) return { ok: false, erro: guardado.erro }; if (!lancamentos) return { ok: false, erro: 'não li os lançamentos' };
  const meses = {}, noMesDe = (m) => (meses[m] = meses[m] || { valor: 0, retido: 0 }), vivos = lancamentos.filter((l) => !l.apagado), tipo = new Map(config.categorias.map((c) => [c.id, c.tipo]));
  const dele = (id) => vivos.find((l) => l.pedido === id) || (guardado.itens[id] && guardado.itens[id].a_mao ? vivos.find((l) => l.id === guardado.itens[id].a_mao) : null) || null;
  const soma = (l) => (l && l.status === 'confirmado' ? { receita: l.centavos, despesa: -l.centavos }[tipo.get(l.categoria)] || 0 : 0);
  const ids = new Set(Object.keys(guardado.itens).concat(vivos.map((l) => String(l.pedido || '')).filter((p) => p.startsWith(PREFIXO)))), ganhos = new Set([...ids].filter((id) => !id.endsWith('-imposto')).map(dele).filter(Boolean));
  for (const l of ganhos) { const v = soma(l); if (v && noPresumido(config, l.mes)) noMesDe(l.mes).valor += v; }
  /* o retido abate no mês em que está o rendimento dele, e só se ele está na conta. O que já é despesa no DRE não abate também */
  for (const [id, x] of Object.entries(guardado.itens)) {
    if (x.que !== 'imposto' || (dele(id) || {}).status === 'confirmado') continue; const r = id.replace(/imposto$/, 'rendimento'), l = dele(r); if (guardado.itens[r] && !soma(l)) continue;
    const mes = l ? l.mes : x.mes; if (noPresumido(config, mes)) noMesDe(mes).retido -= x.valor;
  }
  return { ok: true, meses };
}
const noMes = (contas, plano, fechado, config) => itens(contas).filter((x) => x.que === 'rendimento').map((x) => { const e = plano.estado.get(x.id); return { conta: x.conta, numero: x.numero, mes: x.mes, estado: e === 'espera' && fechado(x.mes) ? 'fechado' : e, presumido: noPresumido(config, x.mes) }; });
module.exports = { PREFIXO, itens, planejar, juntar, noMes, arquivo, lerGuardado, guardar, base };
