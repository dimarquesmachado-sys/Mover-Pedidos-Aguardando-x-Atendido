'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-mes.js — O DRE DO MÊS, DA RECEITA À MARGEM DE CONTRIBUIÇÃO (23/12/2026 — D4 de docs/NORTE-DRE.md)

   Nenhuma conta de venda é refeita aqui: os números são os que o DASHBOARD lê, pelas mesmas rotas, e a margem do DRE É o "Lucro Bruto (M.C.)"
   do dashboard no mesmo mês (margem dos pedidos − despesas do ML − o que a Shopee tirou da carteira), menos numa coisa (31/12): a venda devolvida na
   Shopee saiu do dashboard no dia da venda e aqui segue na receita (`devolvidas=dentro`), porque o desconto dela é no mês da NF de devolução.
     vendas   <prefixo>/historico-longo     o agregado do mês (só leitura: não vai ao Bling)
     ml       <prefixo>/ml-billing-resumo   a fatura do Mercado Livre por categoria
     shopee   <prefixo>/shopee/resumo       a carteira da Shopee por tipo

   A CASCATA (centavos inteiros; a despesa vem positiva, o `sinal` diz se entra ou sai):
     receita_bruta − fora_da_conta − impostos − custo_mercadoria − fretes − tarifas = MARGEM DOS PEDIDOS
     − Ads, Full, Minha página, Decola, DIFAL e devolução do ML − recarga de Ads, devolução, Full e outros da Shopee = MARGEM DE CONTRIBUIÇÃO
   `tarifas` é POR DIFERENÇA, como no card "Taxas e Fretes": é o que fecha a conta com a margem gravada (repasse oficial, desconto, frete que o
   comprador pagou). `fora_da_conta` são as vendas cuja margem ainda não fechou: estão na receita e não podem virar tarifa.
   A venda cancelada já não está na receita (o histórico a tira): por isso não há linha de cancelamento.

   O IMPOSTO, ESTIMADO × APURADO (D5): o pedido desconta a alíquota do mês; a guia do Simples (DAS) paga, lançada com o mês das vendas, entra NO
   LUGAR do estimado — nunca soma. Aí a margem do DRE se afasta da do dashboard exatamente pela diferença, e as duas saem (`margem_dashboard`).
   `imposto`: { estado: 'estimado'|'apurado'|null, estimado, apurado, diferenca, aliquota, efetiva_pct, guias, guias_sem_anexo }.

   UM DINHEIRO, UMA LINHA (o dono, 23/12: "não deixar duplicar"): os Ads da Shopee têm três leituras do mesmo dinheiro — entra a recarga paga da
   carteira; o consumo e a recarga tirada do repasse (que já baixou o pedido) vão em `informativo`, fora da soma. O crédito do ML também.

   SEM DADO NÃO É ZERO: a fonte que falhou ou não tem o mês deixa a linha e a margem em `null` e diz qual foi. "Não se aplica" só na
   empresa cujo contrato não tem a Shopee (`semShopee`): não ter VENDIDO no mês não quer dizer não ter cobrança — estorno de venda antiga,
   recarga (Codex #1581). "Ter o mês" é a COLETA ter lido o mês inteiro (a marca de sucesso dela), não a data da última
   cobrança (Codex #1581). E sem o regime do mês configurado (lib/dre-config), ou sem a alíquota do Simples, não há imposto nem margem: "configure". `completa: false` = a margem tem venda ainda fora dela.

   NO LUCRO PRESUMIDO (P3, 24/12): a margem do pedido já desconta o imposto estimado do dashboard (até 31/12/2026 o do Simples; no Presumido, o da venda pelo estado: lib/checkout/imposto-da-venda) — ele é DEVOLVIDO, e no lugar entram
   os impostos da venda (lib/dre-presumido-mes › venda). O que falta deles deixa a margem sem número; `margem_antes_impostos` é a parte que dá pra
   calcular. O IRPJ e a CSLL não entram aqui: vão depois do lucro operacional (lib/dre-resultado). `presumido`: { venda, lucro }.

   `guias`: lib/dre-lancamentos › guiasDoMes. A que não deu pra ler não vira "sem guia": o imposto fica sem dado.
   montar({ mes, hoje, regime, guias, semShopee, vendas, ml, shopee }) — cada fonte é { status, corpo } da rota; `regime`: lib/dre-config › regimeDoMes → { ok, mes, linhas, margem_pedidos, margem_contribuicao, … }
   DALI PRA BAIXO (D6): `resultado`, de lib/dre-resultado — as despesas, o lucro operacional, os saques e o lucro líquido, no confirmado e com o
   previsto. Os lançamentos que não deu pra ler deixam `resultado` em null, com o aviso: nunca "sem despesa".

   ler({ prefixo, mes, hoje, regimeDe, guiasDe, tributosDe, apuradosDe, contaDe, fecharCom, semShopee, chamar }) → lê as três e monta (no Presumido, também as vendas
     do ano, mês a mês: a base do trimestre e a sobra do limite vêm delas) · tributosDe(m): lib/dre-tributos › doMes, ou null se não leu ·
     apuradosDe(mes): { revisao, mes: {…}, trimestre: {…} } (lib/dre-apurados), ou null se não leu ·
     contaDe(mes, { venda, lucro, difalML | null }): lib/dre-conta-imposto › conta, ou null se não leu
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const PM = require('./dre-presumido-mes');
const PRAZO_MS = 170000;
const cent = (v) => { const n = Number(v); return v == null || v === '' || !Number.isFinite(n) ? null : Math.round(n * 100); };
const ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const menosUm = (d) => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
const diaBR = (iso) => new Date(Date.parse(iso) - 3 * 3600000).toISOString().slice(0, 10);
const mesSeguinte = (m) => { const a = +m.slice(0, 4), n = +m.slice(5); return n === 12 ? (a + 1) + '-01' : a + '-' + String(n + 1).padStart(2, '0'); };
const fimDoMes = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0');

/* as despesas da fatura do ML: as MESMAS que a tela do dashboard soma (o teste confere) */
const DO_ML = [['ads', 'Publicidade do Mercado Livre'], ['full', 'Full do Mercado Livre'], ['devolucao', 'Devoluções do Mercado Livre (tarifas)'], ['assinatura', 'Minha página do Mercado Livre'],
  ['imposto', 'DIFAL cobrado pelo Mercado Livre'], ['decola', 'Programa Decola']];
/* os tipos da carteira da Shopee; o que não estiver aqui cai em "outros" — nada some */
const DA_SHOPEE = [['shopee_ads', 'Publicidade da Shopee (recarga)', /^(ADS_TOPUP|SPM_DEDUCT|SVS_PAYMENT_DEDUCT)$/], ['shopee_devolucao', 'Devoluções da Shopee', /^ADJUSTMENT_FOR_RR/],
  ['shopee_full', 'Full da Shopee', /^FBS_FEE$/], ['shopee_outros', 'Outros débitos da Shopee', /./]];

const erroDe = (r) => String((r && r.corpo && (r.corpo.erro || r.corpo.error)) || (r && r.status ? 'HTTP ' + r.status : 'sem resposta')).slice(0, 160);
const respondeu = (r) => !!(r && r.status === 200 && ehObj(r.corpo) && r.corpo.ok === true);

function montar(o) {
  const avisos = [], fontes = {}, linhas = [], informativo = [];
  const por = (id, nome, centavos, sinal, grupo) => { linhas.push({ id, nome, centavos, sinal, grupo }); return centavos; };

  /* ── as vendas ── */
  const t = respondeu(o.vendas) && ehObj(o.vendas.corpo.totais) ? o.vendas.corpo.totais : null;
  const v = t && { receita: cent(t.faturamento), imposto: cent(t.imposto), custo: cent(t.custo), frete: cent(t.frete), margem: cent(t.margem) };
  const f = t && ehObj(t.fora_da_conta) ? { receita: cent(t.fora_da_conta.faturamento), imposto: cent(t.fora_da_conta.imposto), custo: cent(t.fora_da_conta.custo), frete: cent(t.fora_da_conta.frete) } : null;
  const cortada = !!(t && o.vendas.corpo.truncado);
  const vendasOk = !!(v && f && !cortada && Object.values(v).concat(Object.values(f)).every((x) => x !== null));
  fontes.vendas = vendasOk ? { estado: 'ok' } : { estado: 'falhou', motivo: cortada ? 'a leitura das vendas foi cortada (mês grande demais)' : t ? 'os totais das vendas vieram incompletos' : erroDe(o.vendas) };
  /* ── o imposto ── a margem do pedido desconta a alíquota do Simples do dashboard: só vale no mês em que o regime é o Simples E a alíquota existe */
  const g = o.guias, apurado = g && g.ok && g.pagas.length ? g.pagas.reduce((s, x) => s + x.centavos, 0) : null;
  const aliq = vendasOk && ehObj(o.vendas.corpo.aliquotas_usadas) ? o.vendas.corpo.aliquotas_usadas[o.mes] : null, vendeuAlgo = vendasOk && v.receita > 0;
  const presumido = !!(o.regime && o.regime.ok && o.regime.regime === 'presumido'); let daVenda = null;
  if (!o.regime || !o.regime.ok) fontes.imposto = { estado: 'configure', motivo: (o.regime && o.regime.erro) || 'configure o regime tributário' };
  else if (o.regime.regime === 'presumido') {
    if (!vendasOk) fontes.imposto = { estado: 'falhou', motivo: 'sem as vendas não há imposto', regime: 'presumido' };
    else if (!o.tributos || !o.apurados) fontes.imposto = { estado: 'falhou', motivo: o.tributos ? 'não li os impostos apurados' : 'não li os tributos do Lucro Presumido', regime: 'presumido' };
    else { daVenda = PM.venda({ tributos: o.tributos, receita: v.receita, apurados: o.apurados });
      fontes.imposto = daVenda.total === null ? { estado: 'sem_dado', motivo: daVenda.faltam.join(', ') + ': informe o apurado pela contabilidade', regime: 'presumido' } : { estado: 'ok', regime: 'presumido' }; }
  } else if (o.regime.regime !== 'simples') fontes.imposto = { estado: 'sem_dado', motivo: 'regime desconhecido' };
  else if (vendeuAlgo && !(aliq && Number(aliq.valor) > 0)) fontes.imposto = { estado: 'configure', motivo: 'falta a alíquota do Simples deste mês, no dashboard' };
  else if (!g || !g.ok) fontes.imposto = { estado: 'falhou', motivo: (g && g.erro) || 'não li as guias do imposto' };
  else fontes.imposto = { estado: vendasOk ? 'ok' : 'falhou', motivo: vendasOk ? undefined : 'sem as vendas não há imposto', regime: 'simples', aliquota: aliq ? aliq.valor : null };
  const impOk = fontes.imposto.estado === 'ok', noSimples = impOk && !presumido;
  let margemPedidos = null, imposto = null;
  const nPedidos = vendasOk ? Number(t.pedidos) || 0 : null;
  if (vendasOk) {
    const doDashboard = v.imposto - f.imposto;   /* o que a margem gravada nos pedidos já descontou */
    margemPedidos = !impOk ? null : presumido ? v.margem + doDashboard - daVenda.total : v.margem;
    por('receita_bruta', 'Receita bruta', v.receita, 1, 'pedidos');
    if (f.receita) por('fora_da_conta', 'Vendas ainda sem a margem fechada', f.receita, -1, 'pedidos');
    const imp = doDashboard;
    por('impostos', presumido ? 'Impostos da venda' : noSimples && apurado !== null ? 'Imposto (Simples, guia paga)' : 'Impostos (estimado)', !impOk ? null : presumido ? daVenda.total : apurado !== null ? apurado : imp, -1, 'pedidos');
    if (noSimples) {
      imposto = { estado: apurado !== null ? 'apurado' : 'estimado', estimado: imp, apurado, diferenca: apurado === null ? null : apurado - imp, aliquota: aliq ? Number(aliq.valor) : null,
        efetiva_pct: apurado !== null && v.receita > 0 ? Math.round(apurado / v.receita * 10000) / 100 : null, guias: g.pagas.length, guias_sem_anexo: g.pagas.filter((x) => !x.anexos).length };
      if (apurado !== null) {
        margemPedidos += imp - apurado;
        if (f.receita) avisos.push('A guia cobra o mês inteiro, inclusive as vendas que ainda estão fora da margem.');
        if (imposto.guias > 1) avisos.push(imposto.guias + ' guias do imposto pagas neste mês: elas somam. Confira se não é a mesma lançada duas vezes.');
        if (imposto.guias_sem_anexo) avisos.push(imposto.guias_sem_anexo + ' guia(s) do imposto sem anexo.');
      } else if (g.previstas) avisos.push('A guia do imposto está lançada como prevista: o estimado vale até ela ser confirmada.');
    } else if (o.regime && o.regime.regime === 'presumido' && apurado !== null) avisos.push('Há guia do Simples (DAS) lançada num mês que está no Lucro Presumido: ela não entrou na conta.');
    const cus = por('custo_mercadoria', 'Custo da mercadoria', v.custo - f.custo, -1, 'pedidos'), fre = por('fretes', 'Fretes (com o Flex)', v.frete - f.frete, -1, 'pedidos');
    por('tarifas', 'Tarifas dos marketplaces', v.receita - f.receita - imp - cus - fre - v.margem, -1, 'pedidos');
    if (t.fora_da_conta.pedidos > 0) avisos.push(t.fora_da_conta.pedidos + ' pedido(s) ainda sem custo, comissão, frete ou alíquota: estão na receita e fora da margem.');
    if (t.pedidos_sem_imposto > 0) avisos.push(t.pedidos_sem_imposto + ' pedido(s) sem alíquota do mês configurada.');
    if (t.un_sem_custo > 0) avisos.push(t.un_sem_custo + ' unidade(s) vendidas sem custo cadastrado.');
    if (ehObj(t.financeiro) && t.financeiro.linhas > 0 && !t.financeiro.completo) avisos.push((t.financeiro.pedidos_nao_reais || 0) + ' pedido(s) com comissão ou frete ainda estimado ou não confirmado.');
  } else por('receita_bruta', 'Receita bruta', null, 1, 'pedidos');

  /* ── a fatura do ML ── */
  const de = o.mes + '-01', ate = fimDoMes(o.mes), fechado = ate < o.hoje;
  /* até onde a coleta tem que ter ido: o fim do mês, ou ontem no mês em andamento */
  const precisa = fechado ? ate : menosUm(o.hoje);
  const cml = respondeu(o.ml) && ehObj(o.ml.corpo.categorias) ? o.ml.corpo.categorias : null;
  /* a fatura do ML fecha no dia 12 (lib/ml-fatura-cartao): o mês M está no período M e no M+1. Cada um tem a marca de quando foi lido INTEIRO */
  const lidos = cml && ehObj(o.ml.corpo.periodos_ok) ? o.ml.corpo.periodos_ok : {}, primeiro = cml && o.ml.corpo.periodo_primeiro;
  /* até que dia ESTE mês foi lido: o período M responde até o dia 12 e o M+1 daí em diante, cada um só até a véspera da leitura boa dele —
     o M lido no dia 5 deixou o 6 ao 12 de fora, por mais novo que esteja o M+1 (Codex #1581) */
  const meio = o.mes + '-12', p2 = mesSeguinte(o.mes) + '-01', lidoAte = (p) => (lidos[p] ? menosUm(diaBR(lidos[p])) : null);
  const a1 = primeiro && primeiro > de ? meio : lidoAte(de), a2 = lidoAte(p2);
  const mlAte = !a1 || a1 < meio ? a1 : a2 && a2 > meio ? a2 : meio;
  if (!cml) fontes.mercado_livre = { estado: 'falhou', motivo: erroDe(o.ml) };
  else if (!mlAte || (fechado && mlAte < ate)) fontes.mercado_livre = { estado: 'sem_dado', motivo: 'a leitura da fatura do Mercado Livre deste mês não está inteira' };
  else fontes.mercado_livre = { estado: 'ok', ate: mlAte };
  const mlOk = fontes.mercado_livre.estado === 'ok';
  /* o DIFAL informado já é o do mês inteiro: o que o Mercado Livre cobrou é o pagamento de uma parte dele, não outro imposto */
  const difalApurado = !!(daVenda && daVenda.itens.some((x) => x.id === 'difal' && x.apurado)), difalML = difalApurado && mlOk ? cent(cml.imposto) : null;
  if (difalML) informativo.push({ id: 'ml_imposto', nome: 'DIFAL cobrado pelo Mercado Livre', centavos: difalML, porque: 'já está no DIFAL apurado do mês' });
  for (const [k, nome] of DO_ML) if (difalApurado && k === 'imposto') continue; else if (!mlOk || cent(cml[k])) por('ml_' + k, nome, mlOk ? cent(cml[k]) : null, -1, 'mercado_livre');
  if (mlOk) {
    if (cent(cml.credito)) informativo.push({ id: 'ml_credito', nome: 'Tarifas devolvidas pelo Mercado Livre', centavos: -cent(cml.credito), porque: 'como no dashboard, fica à parte: é tarifa de venda, quase sempre de venda cancelada, que já não está na receita; o estorno de Ads, Full e devolução já abateu a despesa dele' });
    if (cent(cml.outros)) avisos.push('A fatura do Mercado Livre tem cobrança que o sistema não reconhece neste mês: ela NÃO está na margem.');
    if (mlAte < precisa) avisos.push('A fatura do Mercado Livre está lida só até ' + mlAte + '.');
  }

  /* ── a carteira da Shopee ── */
  const car = respondeu(o.shopee) && ehObj(o.shopee.corpo.carteira) ? o.shopee.corpo.carteira : null;
  /* carteira sem movimento num mês que a coleta leu inteiro é zero de verdade: o pedido pode ser pago no mês seguinte (Codex #1581) */
  const sai = car ? cent(car.sai_do_bolso) : null, tipos = car && ehObj(car.custo_por_tipo) ? car.custo_por_tipo : null;
  const cobreS = car && ehObj(o.shopee.corpo.carteira_cobre) ? o.shopee.corpo.carteira_cobre : null;
  if (o.semShopee === true) fontes.shopee = { estado: 'nao_se_aplica' };
  else if (!car || sai === null || !tipos) fontes.shopee = { estado: 'falhou', motivo: car ? 'a carteira da Shopee veio incompleta' : erroDe(o.shopee) };
  else if (!cobreS) fontes.shopee = { estado: 'sem_dado', motivo: 'ainda não há uma coleta inteira da carteira da Shopee' };
  else if (fechado && cobreS.ate < ate) fontes.shopee = { estado: 'sem_dado', motivo: 'a carteira da Shopee só está gravada inteira até ' + cobreS.ate };
  else if (cobreS.de > de) fontes.shopee = { estado: 'sem_dado', motivo: 'a carteira da Shopee só está gravada a partir de ' + cobreS.de };
  else fontes.shopee = { estado: 'ok', ate: cobreS.ate };
  const shpOk = fontes.shopee.estado === 'ok', shpFora = fontes.shopee.estado === 'nao_se_aplica';
  if (shpOk) {
    if (cobreS.ate < precisa) avisos.push('A carteira da Shopee está gravada inteira só até ' + cobreS.ate + '.');
    let falta = sai;
    for (const [id, nome, re] of DA_SHOPEE) {
      const c = id === 'shopee_outros' ? falta : Object.keys(tipos).filter((k) => re.test(k)).reduce((s, k) => s + (cent(tipos[k]) || 0), 0);
      falta -= c; if (c) por(id, nome, c, -1, 'shopee');
    }
    const ads = ehObj(o.shopee.corpo.ads) ? cent(o.shopee.corpo.ads.gasto) : null, rep = cent(car.ads_pago_no_repasse);
    if (ads) informativo.push({ id: 'shopee_ads_consumo', nome: 'Ads da Shopee: consumo do crédito', centavos: ads, porque: 'é o mesmo dinheiro da recarga; só um dos dois entra na conta' });
    /* 28/12 (Codex A108): só os dias lidos inteiros contam; o mês que passa deles diz até onde se sabe */
    const br = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : null), dRep = br(car.ads_pago_no_repasse_desde), aRep = br(car.ads_pago_no_repasse_ate);
    const desdeRep = car.ads_pago_no_repasse_parcial !== true ? '' : dRep && car.ads_pago_no_repasse_desde > de ? ' (só desde ' + dRep + ')' : aRep && car.ads_pago_no_repasse_ate < (ate < o.hoje ? ate : o.hoje) ? ' (só até ' + aRep + ')' : car.ads_pago_no_repasse_sem_leitura > 0 ? ' (faltam ' + car.ads_pago_no_repasse_sem_leitura + ' pedido(s))' : ' (parcial)';
    if (rep) informativo.push({ id: 'shopee_ads_repasse', nome: 'Ads da Shopee: recarga tirada do repasse' + desdeRep, centavos: rep, porque: 'já baixou o repasse do pedido, então já está na margem dele' });
  } else if (!shpFora) por('shopee', 'Débitos da carteira da Shopee', null, -1, 'shopee');

  const faltou = Object.entries({ vendas: 'as vendas', imposto: 'o imposto', mercado_livre: 'a fatura do Mercado Livre', shopee: 'a carteira da Shopee' }).filter(([k]) => (k !== 'imposto' || vendasOk) && !['ok', 'nao_se_aplica'].includes(fontes[k].estado)).map(([k, n]) => n + ' (' + fontes[k].motivo + ')');
  const soma = (g) => linhas.filter((l) => l.grupo === g).reduce((s, l) => s + (l.centavos || 0), 0);
  const margem = faltou.length ? null : margemPedidos - soma('mercado_livre') - soma('shopee');
  if (faltou.length) avisos.unshift('Sem margem de contribuição: falta ' + faltou.join('; ') + '.');
  /* a do dashboard: a mesma conta, com o imposto estimado */
  /* 31/12: o dashboard não conta a venda devolvida na Shopee (ela saiu no dia da venda, e ficou só o que custou); aqui ela segue na receita até o desconto entrar no mês da NF de
     devolução (o dono, 31/12). Os dois números se separam por isso, e a diferença é dita */
  const dd = vendasOk && ehObj(o.vendas.corpo.devolvidas_dentro) ? o.vendas.corpo.devolvidas_dentro : null, saiNoDash = car && ehObj(o.shopee.corpo) ? cent(o.shopee.corpo.no_dashboard) : null;
  if (dd && dd.pedidos > 0) informativo.push({ id: 'shopee_devolvidas', nome: dd.pedidos + ' venda(s) devolvida(s) na Shopee ou no TikTok, ainda na receita', centavos: cent(dd.faturamento), porque: 'no dashboard elas saíram do faturamento e do lucro no dia da venda; aqui o desconto é no mês da NF de devolução, e ainda não está feito' });
  const doDash = (dd ? cent(dd.margem) || 0 : 0) - (shpOk && saiNoDash !== null ? sai - saiNoDash : 0);
  /* 01/01/2027: o dashboard também desconta o que as devoluções do TikTok custaram; aqui ainda não: é dito, e a conta do dashboard leva. Não veio = não se sabe a dele */
  const tk = o.tiktok === undefined || (ehObj(o.tiktok.corpo) && o.tiktok.corpo.sem_canal === true) ? 0 : respondeu(o.tiktok) ? cent(o.tiktok.corpo.custo_total) : null;
  if (tk) informativo.push({ id: 'tiktok_devolucoes', nome: 'Devoluções do TikTok: o que custaram', centavos: tk, porque: 'o dashboard já desconta do lucro; aqui a devolução entra no mês da NF de devolução, e ainda não está feito' });
  const noDashboard = margem === null || tk === null ? null : -tk - doDash + (presumido ? margem + daVenda.total - (v.imposto - f.imposto) - (difalML || 0) : margem + (imposto.diferenca || 0));
  /* a parte que dá pra calcular, no Presumido: tudo menos os impostos da venda (e menos o DIFAL do ML, que é um deles) */
  const semImposto = presumido && vendasOk && mlOk && (shpOk || shpFora) ? v.margem + v.imposto - f.imposto - soma('mercado_livre') - soma('shopee') + (difalApurado ? 0 : cent(cml.imposto) || 0) : null;
  if (presumido && vendasOk && impOk && f.receita) avisos.push('Os impostos da venda são do mês inteiro, inclusive das vendas que ainda estão fora da margem.');
  if (presumido && vendasOk) avisos.push('O dashboard desconta, de cada venda, o imposto do Lucro Presumido pelo estado do cliente: é estimativa. Aqui vale o que a contabilidade apurou.');
  const andamento = o.hoje.slice(0, 7) === o.mes;
  if (andamento) avisos.push('O mês ainda está em andamento.');
  /* `difal_ml`: o DIFAL que o ML recolheu, só da fatura dele (null: ela não veio) — o mês fechado atualiza o que foi pago por aqui */
  return { ok: true, difal_ml: mlOk ? cent(cml.imposto) || 0 : null, mes: o.mes, de, ate, em_andamento: andamento, pedidos: nPedidos, linhas, informativo, margem_pedidos: margemPedidos, margem_contribuicao: margem, margem_dashboard: noDashboard, imposto,
    margem_pct: margem === null || !(v.receita > 0) ? null : Math.round(margem / v.receita * 10000) / 100, completa: margem !== null && !andamento && !(t.fora_da_conta.pedidos > 0) && !!(ehObj(t.financeiro) && t.financeiro.completo), fontes, avisos,
    ...(presumido ? { margem_antes_impostos: semImposto, presumido: { venda: daVenda } } : {}) };
}

async function ler(o) {
  if (typeof o.mes !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(o.mes)) return { ok: false, status: 400, erro: 'mês inválido' };
  if (o.mes > o.hoje.slice(0, 7)) return { ok: false, status: 400, erro: 'este mês ainda não começou' };
  const q = '?de=' + o.mes + '-01&ate=' + fimDoMes(o.mes);
  const pede = (r) => Promise.resolve().then(() => o.chamar('GET', o.prefixo + r, null, PRAZO_MS)).catch((e) => ({ status: 0, corpo: { erro: String((e && e.message) || e) } }));
  const regime = o.regimeDe(o.mes), presumido = regime.ok && regime.regime === 'presumido', tributos = presumido ? o.tributosDe(o.mes) : null, apurados = presumido ? o.apuradosDe(o.mes) : null;
  const pedeVendas = (m) => pede('/historico-longo?de=' + m + '-01&ate=' + fimDoMes(m) + '&so_leitura=1&devolvidas=dentro'), destas = pedeVendas(o.mes);
  /* a receita de janeiro até aqui, MÊS A MÊS, cada um da mesma leitura que o DRE daquele mês usa; a deste mês é a própria resposta da receita bruta. Antes vinha do
     trimestre inteiro, outra consulta com outro cache: com as duas em versões diferentes, o mês tinha R$ 100 mil e a conta do IRPJ, zero (auditoria 25/12, item 02).
     O que não veio inteiro fica null; o mês que veio inteiro e sem venda nenhuma é zero, e é dito */
  const lerAno = async () => {
    const receitas = {}, vazios = [];
    for (const t of PM.trimestresAte(o.mes)) {
      const meses = []; for (let m = t.de; m <= t.ate; m = mesSeguinte(m)) meses.push(m);
      (await Promise.all(meses.map((m) => (m === o.mes ? destas : pedeVendas(m))))).forEach((r, i) => {
        const tt = respondeu(r) && !r.corpo.truncado && ehObj(r.corpo.totais) ? r.corpo.totais : null;
        receitas[meses[i]] = tt ? cent(tt.faturamento) : null; if (tt && !(Number(tt.pedidos) > 0)) vazios.push(meses[i]);
      });
    }
    return { receitas, vazios };
  };
  const [vendas, ml, shopee, doAno, tiktok] = await Promise.all([destas, pede('/ml-billing-resumo' + q), pede('/shopee/resumo' + q + '&devolvidas=dentro'), tributos ? lerAno() : null, pede('/tiktok-custo-devolucoes' + q)]);
  const r = montar({ mes: o.mes, hoje: o.hoje, regime, tributos, apurados: apurados && apurados.mes, guias: o.guiasDe(o.mes), semShopee: o.semShopee, vendas, ml, shopee, tiktok });
  if (presumido) {
    const l = tributos ? PM.lucro({ mes: o.mes, hoje: o.hoje, regimeDe: o.regimeDe, tributosDe: o.tributosDe, receitas: doAno.receitas, apurados: apurados && apurados.trimestre, aplicacao: o.aplicacao }) : { ok: false, motivo: 'não li os tributos do Lucro Presumido' };
    r.presumido.lucro = l; r.presumido.revisao = apurados ? apurados.revisao : null;
    const difal = r.informativo.find((x) => x.id === 'ml_imposto');
    r.presumido.conta = r.presumido.venda && apurados ? o.contaDe(o.mes, { venda: r.presumido.venda, lucro: l, difalML: r.fontes.mercado_livre.estado !== 'ok' ? null : difal ? difal.centavos : 0 }) : null;
    const vazios = doAno ? doAno.vazios.filter((m) => m < o.hoje.slice(0, 7)) : [];
    if (vazios.length) r.avisos.push('Nenhuma venda no histórico em ' + vazios.map((m) => m.slice(5) + '/' + m.slice(0, 4)).join(', ') + ': entrou como zero na conta do IRPJ e da CSLL. Se houve venda, falta refazer o histórico.');
    if (l.ok) r.avisos.push(...l.avisos); else r.avisos.unshift('Sem o IRPJ e a CSLL: ' + l.motivo + '.');
  }
  const bruta = r.linhas.find((l) => l.id === 'receita_bruta').centavos, sobreLucro = !presumido ? undefined : r.presumido.lucro.ok ? { irpj: r.presumido.lucro.irpj.mes, csll: r.presumido.lucro.csll.mes } : null;
  const f = o.fecharCom(o.mes, r.margem_contribuicao, bruta, sobreLucro);
  r.resultado = f.ok ? f.resultado : null;
  r.fontes.lancamentos = f.ok ? { estado: 'ok' } : { estado: 'falhou', motivo: f.erro };
  if (f.ok) r.avisos.push(...f.resultado.avisos); else r.avisos.unshift('Sem o lucro: falta ler os lançamentos (' + f.erro + ').');
  return r;
}

module.exports = { montar, ler, DO_ML };
