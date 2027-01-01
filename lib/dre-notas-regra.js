'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-notas-regra.js — AS NOTAS DE VENDA CONTRA A REGRA DO MÊS (01/01/2027 — P6c de docs/NORTE-DRE-PRESUMIDO.md)

   Em 01/01/2027 a Girassol saiu do Simples. Quem emite a nota (o Bling, o Mercado Livre) tem que ter mudado junto: a nota que ainda sai como Simples não destaca o
   ICMS, e refazer um mês de notas é o pior jeito de descobrir. Aqui cada nota de venda guardada no DRE (lib/dre-notas: as do Mercado Livre vêm sozinhas todo dia, as
   outras a pessoa sobe) é comparada com a regra daquele dia, e o que não bate é dito, com o número da nota.

   NADA É CORRIGIDO E NADA MUDA NO DRE: quem manda no imposto é a nota e a contabilidade. Isto só aponta.

     regime   o regime de quem emitiu (1 e 2 = Simples; 3 = regime normal) contra o do mês, na Configuração do DRE. Vale pra empresa no Simples também. Errado, o resto da nota nem se confere
     (em todos: a alíquota E o valor destacado, que tem que ser o dela)
     icms     a alíquota da venda: a de SP dentro do estado; pra fora, 4% (importado: origem 1, 2, 3 ou 8) ou 12% / 7%
     difal    pra consumidor final sem inscrição em outro estado: falta, ou a alíquota do destino não é a do estado naquele dia (lib/dre-uf)
     fcp      o estado tem FCP geral (RJ e AL) e a nota não traz
     pis      PIS e Cofins: falta, ou o percentual é outro
     base     PIS e Cofins calculados com o ICMS dentro da base: paga a mais
     cbs      CBS: falta, ou o percentual é outro (só no mês em que ela conta; em janeiro e fevereiro de 2027 é teste)
   Só a nota normal: a complementar e a de ajuste trazem só a diferença.
   O imposto que a Configuração do DRE desligou não se cobra da nota. O que arredonda pra zero (item de centavos) está certo.
   REGRA PRÓPRIA não se confere, e se diz quantas são: substituição tributária, monofásico, isento, base reduzida (qualquer CST que não o 00 no ICMS, o 01 no PIS/Cofins, o 000 na
   CBS). A alíquota diferente num CST 00 também pode ser regra do produto: por isso a tela diz "confira com a contabilidade", e não "está errado".

     conferir(regra, notas) → { notas, certas, propria, faltam: [o imposto sem percentual na Configuração: não se confere], problemas: [{ tipo, diz, notas, exemplos: [{ numero, serie, dia, uf, sku, veio, esperado, quem }] }] }   na ordem da gravidade
       regra: { regime, tributos (lib/dre-tributos › doMes), estado(uf, dia) (lib/dre-uf › em) } · notas: as NF-e de venda da empresa, como a dre-xml as lê
     doMes(CACHE_DIR, mes, regra, marca) → o mesmo, das notas guardadas do mês | { erro }   (marca: muda quando a configuração muda; a conta fica guardada até lá)
   ═══════════════════════════════════════════════════════════════════════════════ */
const N = require('./dre-notas');
const { UFS } = require('./dre-ie');
const SAI_12 = new Set(['MG', 'PR', 'RJ', 'RS', 'SC']), IMPORTADO = new Set(['1', '2', '3', '8']), EXEMPLOS = 5;
const TIPOS = [['regime', 'saíram no regime errado'], ['icms', 'com o ICMS diferente da regra'], ['difal', 'com o DIFAL faltando ou diferente'], ['fcp', 'sem o FCP do estado'], ['pis', 'com PIS ou Cofins faltando ou diferente'],
  ['base', 'com o ICMS dentro da base do PIS e da Cofins (paga a mais)'], ['cbs', 'com a CBS faltando ou diferente']];
const pct = (v) => (v == null ? 'sem' : String(v).replace('.', ',') + '%'), igual = (a, b) => a != null && Math.abs(a - b) < 0.005;
const CRT = { 1: 'Simples Nacional', 2: 'Simples Nacional (acima do sublimite)', 3: 'regime normal', 4: 'MEI' };

const rs = (c) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
/* UM imposto do item → null (confere) | [o que veio, o que se esperava]. Não basta a alíquota: o valor tem que estar destacado e ser o dela (Codex #2776: 18% com R$ 0,00 passava).
   `esperado` em centavos; o de poucos centavos arredonda pra zero na nota certa (R$ 0,41 × 0,65%), o que não veio (null) falta sempre. `minimo`: pode ser mais que isso (o frete na base, a base dupla) */
function olha(pctDaNota, valor, p, esperado, minimo) {
  if (valor == null || (!(valor > 0) && esperado >= 1)) return ['sem', pct(p)];
  if (!igual(pctDaNota, p)) return [pct(pctDaNota), pct(p)];
  return (minimo ? valor >= esperado - 1 : Math.abs(valor - esperado) <= 1) ? null : [pct(p) + ' (' + rs(valor) + ')', pct(p) + ' (' + rs(esperado) + ')'];
}
/* o tributo entra na conferência: o que a Configuração desligou (ou ainda é teste) não se cobra da nota, e o que está sem percentual vai pra `faltam` */
const conta = (t, id) => !!t[id] && !['fora', 'zero', 'se', 'teste', 'falta'].includes(t[id].modo);
const CONFERE = ['icms', 'pis', 'cofins', 'cbs'];
/* os problemas de um item: [tipo, o que veio, o que se esperava]; `propria()` marca a nota que tem produto de regra própria */
function doItem(regra, d, it, propria) {
  const t = regra.tributos, r = [], i = it.imposto || {}, uf = d.destinatario && d.destinatario.uf;
  if (!UFS.includes(uf)) return r;   /* (exportação, ou a nota não diz) */
  const produto = it.valor - (it.desconto || 0), venda = produto + (it.frete || 0) + (it.seguro || 0) + (it.outras || 0), ic = i.icms || {};
  const poe = (tipo, x, nome) => { if (x) r.push([tipo, (nome || '') + x[0], (nome || '') + x[1]]); };
  if (!(venda > 0)) return r;
  /* o DIFAL e o FCP são de quem vende pra consumidor final que não é contribuinte, em outro estado; cada um vale por si (Codex #2776: com o ICMS desligado, os dois deixavam de ser vistos) */
  const sp = uf === 'SP', comIcms = conta(t, 'icms'), comDifal = conta(t, 'difal'), comFcp = conta(t, 'fcp'), praFora = !sp && d.consumidor_final && d.destinatario.contribuinte === '9' && (comDifal || comFcp);
  if (ic.cst && ic.cst !== '00') { if (comIcms || praFora) propria(); }
  else {
    const c = t.icms.campos, df = i.difal || {}, certo = sp ? c.interna : IMPORTADO.has(ic.origem) ? c.importado : SAI_12.has(uf) ? c.uf12 : c.uf7;
    /* (a base pode ter o frete ou não, mas nunca é menor que o produto: base reduzida tem CST próprio) */
    if (comIcms) poe('icms', olha(ic.pct, ic.valor, certo, Math.max(ic.base || 0, produto) * certo / 100));
    if (praFora) {
      /* o DIFAL é a interna do destino menos a alíquota da nota (errada, ela já foi dita acima); sem nenhuma, a da regra ou a maior que existe pra outro estado */
      const e = regra.estado(uf, d.dia), mais = e.interna - (ic.pct || df.pct_inter || (comIcms ? certo : 12));
      if (comDifal && (mais > 0 || df.valor > 0)) poe('difal', olha(df.pct_destino, df.valor, e.interna, Math.max(0, produto * mais / 100), true));
      if (comFcp && e.fcp > 0) poe('fcp', olha(e.fcp, df.fcp, e.fcp, produto * e.fcp / 100, true));
    }
  }
  for (const [id, nome] of [['pis', 'PIS '], ['cofins', 'Cofins ']]) {
    if (!conta(t, id)) continue;
    const x = i[id] || {}, p = t[id].campos.percentual;
    if (x.cst && !['01', '49', '99'].includes(x.cst)) { propria(); continue; }   /* (49 e 99 são "outras": é o que a nota do Simples traz, zerada) */
    const ruim = olha(x.pct, x.valor, p, (x.base || venda) * p / 100);
    if (ruim) poe('pis', ruim, nome); else if (ic.valor > 0 && x.base > venda - ic.valor + 1) r.push(['base', 'base de ' + rs(x.base), 'até ' + rs(venda - ic.valor)]);   /* (base menor pode: tira também o DIFAL) */
  }
  if (conta(t, 'cbs')) { const x = i.ibscbs || {}, p = t.cbs.campos.percentual; if (x.cst && x.cst !== '000') propria(); else poe('cbs', olha(x.cbs_pct, x.cbs, p, (x.base || venda) * p / 100)); }
  return r;
}
function conferir(regra, notas) {
  const t = regra.tributos, r = { notas: 0, certas: 0, propria: 0, faltam: regra.regime === 'presumido' ? CONFERE.filter((id) => t[id] && t[id].modo === 'falta').map((id) => t[id].nome) : [], problemas: [] }, por = new Map(TIPOS.map(([tipo, diz]) => [tipo, { tipo, diz, notas: 0, exemplos: [] }])), esperado = regra.regime === 'simples' ? ['1', '2'] : ['3'];
  for (const d of notas) {
    let propria = false; const achados = [], crt = d.emitente && d.emitente.regime; r.notas++;
    if (crt && !esperado.includes(crt)) achados.push(['regime', CRT[crt] || 'código ' + crt, CRT[esperado[0]], null]);
    else if (regra.regime === 'presumido') for (const it of d.itens) if (!it.fora_do_total && N.grupoDoItem(d, it.cfop) === 'vendas') for (const x of doItem(regra, d, it, () => { propria = true; })) achados.push(x.concat(it.sku));
    if (propria) r.propria++;
    if (!achados.length) { r.certas++; continue; }
    for (const tipo of new Set(achados.map((x) => x[0]))) {   /* a nota conta uma vez em cada tipo */
      const p = por.get(tipo), a = achados.find((x) => x[0] === tipo); p.notas++;
      if (p.exemplos.length < EXEMPLOS) p.exemplos.push({ numero: d.numero, serie: d.serie, dia: d.dia, uf: (d.destinatario && d.destinatario.uf) || null, sku: a[3], veio: a[1], esperado: a[2], quem: d.emissor || null });
    }
  }
  r.problemas = Array.from(por.values()).filter((p) => p.notas);
  return r;
}
const _guardado = new Map();
function doMes(dir, mes, regra, marca) {
  const k = dir + '|' + mes, s = N.seloDoMes(dir, mes) + '|' + marca, ja = _guardado.get(k); if (ja && ja.s === s) return ja.r;
  const notas = [], m = N.doMes(dir, mes, (d) => { if (d.finalidade === 'normal' && d.itens.some((i) => N.grupoDoItem(d, i.cfop) === 'vendas')) notas.push(d); });
  if (m.erro) return m;
  const r = conferir(regra, notas); if (_guardado.size > 40) _guardado.clear(); _guardado.set(k, { s, r }); return r;
}
module.exports = { conferir, doMes, TIPOS };
