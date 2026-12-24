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
   O que falta deixa o total em null e diz o nome: nunca zero. O que a lei ou o dono desligou, e o que é só teste, não falta.

   lucro({ mes, hoje, regimeDe, tributosDe, receitas }) → { ok, irpj, csll, trimestre, … } | { ok:false, motivo }
     regimeDe(m): lib/dre-config › regimeDoMes · tributosDe(m): lib/dre-tributos › doMes · receitas: { 'AAAA-MM': centavos | null } de janeiro ao mês
   venda({ tributos, receita }) → { total | null, itens: [{ id, nome, texto, centavos | null, motivo? }], faltam: [nome] }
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

/* o acréscimo da presunção do mês `m`, como se enxerga de `mes`. Dos meses de depois vale a LEI (a virada de março é dela); o que alguém
   editou a partir de depois NÃO volta pra trás — senão mudar o acréscimo em fevereiro mudaria a provisão de janeiro (Codex #1653). Se o
   tributo já estava editado em `mes`, o valor de `mes` segue pros meses seguintes. */
function acrescimoEm(mes, m, k, tributosDe) {
  const de = (x) => (x.modo === 'conta' ? mil(x.campos.acrescimo) : 0), x = tributosDe(m)[k];
  if (m <= mes || !x.lei) return de(x);
  const eu = tributosDe(mes)[k];
  return eu.editado ? de(eu) : de(x.lei);
}

/* as regras do ano vistas de um mês: os percentuais são os dele; o acréscimo da presunção é o de cada mês (é o que muda em março) */
function regrasEm(mes, tributosDe) {
  const t = tributosDe(mes), regras = {};
  for (const k of ['irpj', 'csll']) {
    const c = t[k].campos, vale = t[k].modo === 'conta';
    regras[k] = { presuncao: vale ? mil(c.presuncao) : 0, aliquota: vale ? mil(c.percentual) : 0, adicional: vale && c.adicional ? mil(c.adicional) : 0,
      acrescimos: doAno(mes.slice(0, 4), 1, 12).map((m) => ({ de: m, valor: acrescimoEm(mes, m, k, tributosDe) })) };
  }
  const f = t.faixa.modo === 'conta' ? t.faixa.campos : { trimestre: SEM_FAIXA, ano: SEM_FAIXA * 4 };
  return { regras, limites: { trimestre: f.trimestre, ano: f.ano, adicional_mes: t.irpj.modo === 'conta' ? t.irpj.campos.adicional_mes : 0 } };
}

function lucro(o) {
  const ano = +o.mes.slice(0, 4), t = triDe(o.mes), todos = doAno(ano, 1, nMes(o.mes)), meus = todos.filter((m) => triDe(m) === t);
  const outro = todos.find((m) => { const g = o.regimeDe(m); return !g.ok || g.regime !== 'presumido'; });
  if (outro) return { ok: false, motivo: 'em ' + mesBR(outro) + ' o regime não era o Lucro Presumido: a conta do ano com dois regimes é com a contabilidade' };
  const semReceita = meus.filter((m) => !Number.isSafeInteger(o.receitas[m]));
  if (semReceita.length) return { ok: false, motivo: 'não li as vendas de ' + semReceita.map(mesBR).join(', ') };

  /* os trimestres de antes: deles vem a sobra do limite. O que não deu pra ler não tem sobra que se conheça */
  const antes = []; for (let q = 1; q < t; q++) { const v = doAno(ano, q * 3 - 2, q * 3).map((m) => o.receitas[m]); antes.push(v.every(Number.isSafeInteger) ? { receita: Math.max(0, v.reduce((a, b) => a + b, 0)) } : null); }
  const sobraEm = (r) => { if (!antes.length) return 0; const x = P.ano({ ano, trimestres: antes, regras: r.regras, limites: r.limites }).trimestres[antes.length - 1]; return x ? x.sobra_seguinte : 0; };
  const ate = (n) => {   /* a conta acumulada do trimestre até o mês n dele, com a regra daquele mês */
    const r = regrasEm(meus[n - 1], o.tributosDe), sobra = sobraEm(r);
    const c = P.provisao({ ano, trimestre: t, meses: meus.slice(0, n).map((m) => o.receitas[m]), sobra, regras: r.regras, limites: r.limites });
    return Object.assign({ sobra, limite: c.limite, excedente: c.excedente, r }, c.meses[n - 1].acumulado);
  };
  const agora = ate(meus.length), anterior = meus.length > 1 ? ate(meus.length - 1) : null;
  /* a conta do mês é a diferença de duas acumuladas: se qualquer uma passou do limite, a sobra desconhecida mexe no resultado (Codex #1653) */
  if ((agora.excedente > 0 || (anterior && anterior.excedente > 0)) && antes.includes(null)) return { ok: false, motivo: 'a receita passou do limite do trimestre, e sem ler os trimestres anteriores não sei quanto sobrou deles' };

  const avisos = [], fechou = meus.length === 3 && o.hoje.slice(0, 7) > o.mes, doMes = {};
  for (const k of ['irpj', 'csll']) doMes[k] = { mes: agora[k].total - (anterior ? anterior[k].total : 0), antes: anterior ? anterior[k].total : 0, conta: agora[k] };
  if (agora.excedente > 0) avisos.push('A receita do trimestre passou do limite de ' + reais(agora.limite) + ': ' + reais(agora.excedente) + ' pagam a presunção maior.');
  if (agora.csll.em_revisao > 0) avisos.push('A CSLL deste trimestre pode ser até ' + reais(agora.csll.em_revisao) + ' maior: a presunção muda em março e a Receita ainda não disse como dividir. Confirme com a contabilidade.');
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
    ajustes = P.ano({ ano, trimestres: antes.concat({ receita: agora.receita }), regras: agora.r.regras, limites: agora.r.limites }).ajustes;
    const soma = (k) => -ajustes.reduce((s, x) => s + x[k], 0);
    if (ajustes.length) avisos.push('O ano fechou com menos excedente do que os trimestres já pagaram: diferença a favor de ' + reais(soma('irpj')) + ' de IRPJ e ' + reais(soma('csll')) + ' de CSLL. Veja com a contabilidade como usar.');
  }
  return { ok: true, trimestre: t, meses: meus.map((m) => ({ mes: m, receita: o.receitas[m] })), receita: agora.receita, sobra_anterior: agora.sobra, limite: agora.limite, normal: agora.receita > 0 ? Math.max(0, agora.receita - agora.excedente) : 0, excedente: agora.excedente,
    faixa: agora.limite < SEM_FAIXA, irpj: doMes.irpj, csll: doMes.csll, estado: fechou ? 'trimestre' : 'provisao', projecao, ajustes, avisos };
}

function venda({ tributos, receita }) {
  const itens = [], icmsVale = !['fora', 'zero', 'se', 'teste'].includes(tributos.icms.modo);
  for (const id of Object.keys(tributos)) {
    const t = tributos[id];
    if (t.grupo !== 'venda' || ['fora', 'zero', 'se', 'teste'].includes(t.modo)) continue;
    const x = { id, nome: t.nome, texto: t.texto, centavos: null };
    if (t.modo === 'falta') x.motivo = 'falta o percentual na configuração';
    else if (t.modo === 'apuracao') x.motivo = 'o valor vem da nota, que o sistema ainda não lê';
    else if (id !== 'pis' && id !== 'cofins') x.motivo = 'a base vem da nota, que o sistema ainda não lê';
    else if (icmsVale) { x.motivo = 'falta o ICMS das notas pra tirar da base'; x.no_maximo = Math.round(receita * mil(t.campos.percentual) / 1000000); }
    else x.centavos = Math.round(receita * mil(t.campos.percentual) / 1000000);
    itens.push(x);
  }
  const faltam = itens.filter((x) => x.centavos === null).map((x) => x.nome);
  return { total: faltam.length ? null : itens.reduce((s, x) => s + x.centavos, 0), itens, faltam };
}

module.exports = { lucro, venda, trimestresAte };
