'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-presumido-mes.js — OS TRIBUTOS DO LUCRO PRESUMIDO NUM MÊS DO DRE (24/12/2026 — P3 de docs/NORTE-DRE-PRESUMIDO.md)

   Junta o que cada peça já sabe: as regras do mês (lib/dre-tributos), a conta do trimestre (lib/dre-presumido) e a receita dos meses. Peça PURA.

   SOBRE O LUCRO (IRPJ e CSLL): ficam DEPOIS do resultado, nunca na margem. O valor do mês é a provisão: a conta acumulada do trimestre até este
   mês − a conta acumulada até o mês anterior, cada uma com a regra que valia no mês dela. Assim a soma dos três meses é sempre a conta do
   trimestre, mesmo quando alguém muda um percentual no meio (a diferença cai no mês da mudança). Pode dar negativo: devolve.
   A receita é a das vendas do dashboard (valor da nota, pelo dia da venda), de todos os canais: é estimativa, não a apuração fiscal.

   SOBRE A VENDA (PIS, Cofins, CBS, IBS, ICMS…): PIS e Cofins = percentual × (venda − ICMS). Enquanto o ICMS não vier das notas (P5) ele é
   "sem dado", e com ele o PIS e a Cofins: descontar sobre a venda cheia seria cobrar a mais. CBS e IBS têm base própria: também vêm da nota.
   O APURADO pela contabilidade (lib/dre-apurados) manda: na venda, o débito do mês no lugar do que falta — e com o ICMS e o DIFAL o PIS e a Cofins
   se calculam; no lucro, o do trimestre entra no 3º mês (o apurado − o que os dois primeiros já contaram), e a diferença pro estimado é dita.
   O RENDIMENTO DA APLICAÇÃO (29/12, lib/financas-rendimentos) entra inteiro na base do lucro, sem presunção, no mês em que rendeu; perda não abate a receita das vendas. O que o banco reteve vai junto, pra abater
   o IRPJ a pagar.
   O que falta deixa o total em null e diz o nome: nunca zero. O que a lei ou o dono desligou, e o que é só teste, não falta.

   lucro({ mes, hoje, regimeDe, tributosDe, receitas, apurados?, aplicacao?: { ok, meses: { 'AAAA-MM': { valor, retido } } } }) → { ok, irpj, csll, trimestre, aplicacao: { valor, retido } | null (o trimestre até aqui), … } | { ok:false, motivo }
     regimeDe(m): lib/dre-config › regimeDoMes · tributosDe(m, visto): lib/dre-tributos › doMes · receitas: { 'AAAA-MM': centavos | null } de janeiro ao mês
   venda({ tributos, receita, apurados? }) → { total | null, itens: [{ id, nome, texto, centavos | null, motivo?, apurado? }], condicionais: [os que só entram se alguém informar], faltam: [nome] }
   trimestresAte(mes) → [{ de, ate }] em meses: o que precisa ser lido, de janeiro até o mês
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const P = require('./dre-presumido');

const nMes = (m) => +m.slice(5), triDe = (m) => Math.ceil(nMes(m) / 3);
const doAno = (ano, de, ate) => { const r = []; for (let n = de; n <= ate; n++) r.push(ano + '-' + String(n).padStart(2, '0')); return r; };
const mil = (pct) => Math.round(pct * 10000);   /* % → milionésimos (lib/dre-presumido) */
const mesBR = (m) => m.slice(5) + '/' + m.slice(0, 4);
const reais = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SEM_FAIXA = 1e14;   /* a faixa desligada: nenhuma receita passa dela */

function trimestresAte(mes) {
  const a = mes.slice(0, 4), r = [];
  for (let t = 1; t <= triDe(mes); t++) r.push({ de: a + '-' + String(t * 3 - 2).padStart(2, '0'), ate: t === triDe(mes) ? mes : a + '-' + String(t * 3).padStart(2, '0') });
  return r;
}

/* as regras do ano vistas de um mês: os percentuais são os dele; o acréscimo da presunção é o de cada mês (é o que muda em março).
   O que alguém editou pra depois deste mês não entra: o mês que já passou não muda (Codex #1653) */
function regrasEm(mes, tributosDe) {
  const t = tributosDe(mes), regras = {};
  for (const k of ['irpj', 'csll']) {
    const c = t[k].campos, vale = t[k].modo === 'conta';
    regras[k] = { presuncao: vale ? mil(c.presuncao) : 0, aliquota: vale ? mil(c.percentual) : 0, adicional: vale && c.adicional ? mil(c.adicional) : 0,
      acrescimos: doAno(mes.slice(0, 4), 1, 12).map((m) => { const x = tributosDe(m, mes)[k]; return { de: m, valor: x.modo === 'conta' ? mil(x.campos.acrescimo) : 0 }; }) };
  }
  const f = t.faixa.modo === 'conta' ? t.faixa.campos : { trimestre: SEM_FAIXA, ano: SEM_FAIXA * 4 };
  return { regras, limites: { trimestre: f.trimestre, ano: f.ano, adicional_mes: t.irpj.modo === 'conta' ? t.irpj.campos.adicional_mes : 0 } };
}

const regraVale = (t) => t.modo === 'conta';
function lucro(o) {
  const ano = +o.mes.slice(0, 4), t = triDe(o.mes), todos = doAno(ano, 1, nMes(o.mes)), meus = todos.filter((m) => triDe(m) === t);
  const outro = todos.find((m) => { const g = o.regimeDe(m); return !g.ok || g.regime !== 'presumido'; });
  if (outro) return { ok: false, motivo: 'em ' + mesBR(outro) + ' o regime não era o Lucro Presumido: a conta do ano com dois regimes é com a contabilidade' };
  const semReceita = meus.filter((m) => !Number.isSafeInteger(o.receitas[m]));
  if (semReceita.length) return { ok: false, motivo: 'não li as vendas de ' + semReceita.map(mesBR).join(', ') };

  /* o rendimento da aplicação: soma no trimestre, e o trimestre em que só se perdeu não tem o que somar (nem tira da base das vendas) */
  const apl = o.aplicacao || { ok: true, meses: {} }; if (!apl.ok) return { ok: false, motivo: 'não li o rendimento das aplicações' };
  const rendeu = (m) => (apl.meses[m] || {}).valor || 0, soma3 = (ms) => Math.max(0, ms.reduce((s, m) => s + rendeu(m), 0)), nasDuas = (v) => ({ irpj: v, csll: v }), porMes = (ms) => ms.map((m, i) => nasDuas(soma3(ms.slice(0, i + 1)) - soma3(ms.slice(0, i))));
  /* os trimestres de antes: deles vem a sobra do limite. O que não deu pra ler não tem sobra que se conheça */
  const antes = []; for (let q = 1; q < t; q++) { const ms = doAno(ano, q * 3 - 2, q * 3), v = ms.map((m) => o.receitas[m]); antes.push(v.every(Number.isSafeInteger) ? { receita: Math.max(0, v.reduce((a, b) => a + b, 0)), adicoes: nasDuas(soma3(ms)) } : null); }
  const sobraEm = (r) => { if (!antes.length) return 0; const x = P.ano({ ano, trimestres: antes, regras: r.regras, limites: r.limites }).trimestres[antes.length - 1]; return x ? x.sobra_seguinte : 0; };
  const ate = (n) => {   /* a conta acumulada do trimestre até o mês n dele, com a regra daquele mês */
    const r = regrasEm(meus[n - 1], o.tributosDe), sobra = sobraEm(r);
    const c = P.provisao({ ano, trimestre: t, meses: meus.slice(0, n).map((m) => o.receitas[m]), adicoes: porMes(meus.slice(0, n)), sobra, regras: r.regras, limites: r.limites });
    return Object.assign({ sobra, limite: c.limite, excedente: c.excedente, r }, c.meses[n - 1].acumulado);
  };
  const agora = ate(meus.length), anterior = meus.length > 1 ? ate(meus.length - 1) : null;
  /* (o mês anterior também: a devolução que traz a receita de volta pra dentro do limite seria medida contra uma conta que não se sabe — Codex #1653) */
  if ((agora.excedente > 0 || (anterior && anterior.excedente > 0)) && antes.includes(null)) return { ok: false, motivo: 'a receita passou do limite do trimestre, e sem ler os trimestres anteriores não sei quanto sobrou deles' };

  const avisos = [], fechou = meus.length === 3 && o.hoje.slice(0, 7) > o.mes, doMes = {};
  for (const k of ['irpj', 'csll']) doMes[k] = { mes: agora[k].total - (anterior ? anterior[k].total : 0), antes: anterior ? anterior[k].total : 0, conta: agora[k] };
  const ap = fechou && o.apurados ? o.apurados : {};
  for (const k of ['irpj', 'csll']) if (ap[k] && regraVale(o.tributosDe(o.mes)[k])) Object.assign(doMes[k], { mes: ap[k].debito - doMes[k].antes, apurado: ap[k], diferenca: ap[k].debito - agora[k].total });
  if (agora.excedente > 0) avisos.push('A receita do trimestre passou do limite de ' + reais(agora.limite) + ': ' + reais(agora.excedente) + ' pagam a presunção maior.');
  for (const [k, nome] of [['irpj', 'O IRPJ'], ['csll', 'A CSLL']]) if (agora[k].em_revisao > 0 && !ap[k]) avisos.push(nome + ' deste trimestre pode ser até ' + reais(agora[k].em_revisao) + ' maior: a presunção muda no meio dele e falta a regra de como dividir. Confirme com a contabilidade.');
  /* no ritmo de hoje (até ontem) o trimestre passa do limite? Só com duas semanas de venda, pra uma semana boa não virar alarme */
  const primeiro = Date.parse(meus[0] + '-01T12:00:00Z'), fim = Date.UTC(ano, t * 3, 0, 12), dias = Math.round((Date.parse(o.hoje + 'T12:00:00Z') - primeiro) / 86400000), total = Math.round((fim - primeiro) / 86400000) + 1;
  let projecao = null;
  if (o.hoje.slice(0, 7) === o.mes && dias >= 14) {
    projecao = Math.round(agora.receita / dias * total);
    if (!agora.excedente && projecao > agora.limite && !antes.includes(null)) avisos.push('No ritmo de hoje, o trimestre fecha em ' + reais(projecao) + ' e passa do limite de ' + reais(agora.limite) + ': o que passar paga a presunção maior.');
  }
  /* o ano acabou: o que se majorou a mais nos trimestres volta (lib/dre-presumido › ajustes) — usar é com a contabilidade */
  let ajustes = [];
  if (t === 4 && fechou && !antes.includes(null)) {
    ajustes = P.ano({ ano, trimestres: antes.concat({ receita: agora.receita, adicoes: nasDuas(soma3(meus)) }), regras: agora.r.regras, limites: agora.r.limites }).ajustes;
    const soma = (k) => -ajustes.reduce((s, x) => s + x[k], 0);
    if (ajustes.length) avisos.push('O ano fechou com menos excedente do que os trimestres já pagaram: diferença a favor de ' + reais(soma('irpj')) + ' de IRPJ e ' + reais(soma('csll')) + ' de CSLL. Veja com a contabilidade como usar.');
  }
  const valor = soma3(meus), retido = meus.reduce((s, m) => s + ((apl.meses[m] || {}).retido || 0), 0), aplicacao = valor || retido ? { valor, retido } : null;
  if (valor) avisos.push('O que a aplicação rendeu no trimestre (' + reais(valor) + ') está na conta do IRPJ e da CSLL, pelo mês em que rendeu. A Receita cobra no resgate, e em maio e novembro: a guia do trimestre pode vir diferente.');
  return { ok: true, aplicacao, trimestre: t, meses: meus.map((m) => ({ mes: m, receita: o.receitas[m] })), receita: agora.receita, sobra_anterior: agora.sobra, limite: agora.limite, normal: agora.receita > 0 ? Math.max(0, agora.receita - agora.excedente) : 0, excedente: agora.excedente,
    faixa: agora.limite < SEM_FAIXA, irpj: doMes.irpj, csll: doMes.csll, estado: fechou ? 'trimestre' : 'provisao', projecao, ajustes, avisos };
}

/* o que não entra na conta sem alguém dizer: desligado e teste nunca; "zero" e "só se enquadrar", só com o apurado */
const NUNCA = ['fora', 'teste'], PARADO = ['zero', 'se'];
function venda({ tributos, receita, apurados }) {
  const itens = [], condicionais = [], ap = apurados || {}, taxa = (t) => mil(t.campos.percentual);
  /* o ICMS e o DIFAL saem da base do PIS e da Cofins: 0 se não se aplicam, null se não se sabe */
  const fora = ['icms', 'difal'].map((k) => (NUNCA.concat(PARADO).includes(tributos[k].modo) && !(ap[k] && PARADO.includes(tributos[k].modo)) ? 0 : ap[k] ? ap[k].debito : null));
  const sabido = fora.reduce((a, b) => a + (b || 0), 0), base = Math.max(0, receita - sabido);
  for (const id of Object.keys(tributos)) {
    const t = tributos[id], a = ap[id];
    if (t.grupo !== 'venda' || NUNCA.includes(t.modo)) continue;
    /* não falta nem conta, mas a tela oferece informar: é a exceção que a contabilidade achou (Codex #1656) */
    if (PARADO.includes(t.modo) && !a) { condicionais.push({ id, nome: t.nome, texto: t.texto }); continue; }
    const x = { id, nome: t.nome, texto: t.texto, centavos: null }, noMaximo = () => { x.no_maximo = Math.round(base * taxa(t) / 1000000); };
    if (a) { x.centavos = a.debito; x.apurado = a; }
    else if (t.modo === 'falta') x.motivo = 'falta o percentual na configuração';
    else if (t.modo === 'apuracao') x.motivo = 'o valor vem da nota, que o sistema ainda não lê';
    else if (id !== 'pis' && id !== 'cofins') x.motivo = 'a base vem da nota, que o sistema ainda não lê';
    else if (fora.includes(null)) { x.motivo = 'falta o ICMS e o DIFAL das vendas pra tirar da base'; noMaximo(); }
    else { x.centavos = Math.round(base * taxa(t) / 1000000); x.base = base; }
    itens.push(x);
  }
  const faltam = itens.filter((x) => x.centavos === null).map((x) => x.nome);
  return { total: faltam.length ? null : itens.reduce((s, x) => s + x.centavos, 0), itens, condicionais, faltam };
}

module.exports = { lucro, venda, trimestresAte };
