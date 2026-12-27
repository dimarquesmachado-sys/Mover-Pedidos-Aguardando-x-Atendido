'use strict';
/* 25/12/2026 — as tabelas do docs/TARIFAS-MARKETPLACES.md saem DO CÓDIGO (o que a calculadora usa), pra o documento nunca dizer um número e a
   conta usar outro. Mudou uma regra: `node scripts/gera-tarifas-marketplaces.js` reescreve os trechos entre os marcadores; o
   scripts/teste-tarifas-marketplaces.js acusa o documento atrasado. */
const fs = require('fs'), path = require('path');
const { REGRAS } = require('../lib/tarifa-canal-regra'), M = require('../lib/magalu-cobrancas'), A = require('../lib/amazon-cobrancas'), ML = require('../lib/ml-custo-envios'), { tarifaPelaRegra } = require('../lib/tarifa-canal-regra');
const DOC = path.join(__dirname, '..', 'docs', 'TARIFAS-MARKETPLACES.md');
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const dia = (d) => d.split('-').reverse().join('/');
const tabela = (cab, linhas) => ['| ' + cab.join(' | ') + ' |', '|' + cab.map(() => '---').join('|') + '|'].concat(linhas.map((l) => '| ' + l.join(' | ') + ' |')).join('\n');

function doCanal(canal) {
  const r = REGRAS[canal].slice().sort((a, b) => (a.desde < b.desde ? 1 : -1))[0]; let de = 0;
  const linhas = r.faixas.map((f) => { const n = f.abaixo_de == null ? 'de ' + brl(de) + ' em diante' : (de ? 'de ' + brl(de) + ' a ' : 'até ') + brl(f.abaixo_de - 0.01); de = f.abaixo_de; return [n, f.pct + '%', brl(f.fixo_item)]; });
  const mais = [];
  if (r.fixo_metade_abaixo_de) mais.push('Abaixo de ' + brl(r.fixo_metade_abaixo_de) + ', o fixo é metade do preço.');
  if (r.envio_pct) mais.push('Mais ' + r.envio_pct + '% do programa de envio.');
  if (r.seguro_envio_por_pedido) mais.push('Mais ' + brl(r.seguro_envio_por_pedido) + ' por pedido do seguro de envio, só na loja que o contratou.');
  return 'Desde ' + dia(r.desde) + '. Fonte: ' + r.fonte + '. Conferida: ' + r.conferida + '.\n\n' + tabela(['Preço do item', 'Comissão', 'Fixo por item'], linhas) + (mais.length ? '\n\n' + mais.join(' ') : '');
}
function doMagalu() {
  const T = M.TABELA_OFICIAL; let de = 0;
  const kg = (v) => (v < 1 ? v * 1000 + ' g' : v + ' kg');
  return 'Desde ' + dia(M.TABELA_NOVA_DESDE) + ', o valor cheio (a loja com o desconto do mês paga a metade):\n\n' + tabela(['Peso considerado', 'Item de R$ 79 a R$ 199', 'Item acima de R$ 199'],
    T.ate_kg.map((t, i) => { const n = t === Infinity ? 'acima de ' + kg(de) : (de ? 'de ' + kg(de) + ' a ' : 'até ') + kg(t); de = t; return [n, brl(T.de_79_a_199[i]), brl(T.acima_de_199[i])]; }));
}
const kgA = (v) => (v < 1 ? String(Math.round(v * 1000)) + ' g' : String(v).replace('.', ',') + ' kg');
const porPeso = (t, cab) => { let de = 0; return tabela(['Peso considerado'].concat(cab), t.ate_kg.map((x, i) => { const n = (de ? 'de ' + kgA(de) + ' a ' : 'até ') + kgA(x); de = x; return [n].concat(t.valores[i].map(brl)); }).concat([['cada kg a mais'].concat(t.mais_kg.map(brl))])); };
const fixas = (f) => { let de = 0; return f.map(([ate, v]) => { const n = (de ? 'de ' + brl(de) + ' a ' : 'até ') + brl(ate - 0.01); de = ate; return [n, v]; }); };
const PRECOS = ['R$ 79 a 99,99', 'R$ 100 a 119,99', 'R$ 120 a 149,99', 'R$ 150 a 199,99'];
function daAmazon() {
  const V = A.VANTAGENS, com = Object.values(A.COMISSAO).map(([n, p, d]) => [n, p + '%' + (d ? ' até ' + brl(d[0]) + ', e ' + d[1] + '% do que passa' : '')]).sort((a, b) => parseInt(a[1], 10) - parseInt(b[1], 10) || a[0].localeCompare(b[0], 'pt-BR'));
  const dba = fixas(A.DBA_FIXA), fba = fixas(A.FBA_FIXA);
  return ['**Comissão**, desde ' + dia(A.DESDE) + ', no mínimo ' + brl(A.COMISSAO_MINIMA) + ' por item:', tabela(['Categoria na Amazon', 'Comissão'], com),
    '**Amazon Vantagens**: ' + String(V.mais).replace('.', ',') + '% no plano completo ou ' + String(V.uma).replace('.', ',') + '% com uma coisa só (parcelado ou Pix). De R$ ' + V.de + ' a R$ ' + V.ate.toLocaleString('pt-BR') + ', a Amazon põe o produto no plano completo sozinha.',
    '**Frete de item abaixo de R$ 79** (por unidade, sem peso):', tabela(['Preço do item', 'DBA', 'FBA'], dba.map(([n, v], i) => [n, brl(v), brl(fba[i][1])])),
    '**DBA de R$ 79 a R$ 199,99** (igual em qualquer origem):', porPeso(A.DBA_ATE_200, PRECOS), '**DBA de R$ 200 pra cima** (pela origem; o nosso galpão é "Interior do Sul e Sudeste"):', porPeso(A.DBA_200, A.ORIGENS),
    '**FBA de R$ 79 pra cima**:', porPeso(A.FBA, PRECOS.concat(['R$ 200 ou mais'])), '**Armazenagem do FBA**: ' + brl(A.ARMAZENAGEM.pequeno_m3) + ' por m³ por mês (caixa de menos de 10.000 cm³) ou ' + brl(A.ARMAZENAGEM.grande_m3) + ' (maior). Depois de 365 dias, mais R$ 525,00 por m³.'].join('\n\n');
}
/* 27/12/2026 — OS DEGRAUS: o preço em que a taxa ou o frete pula, e a partir de quanto passar dele dá mais lucro que parar um centavo antes. O dono: "ele sugeriu um produto sair
   de 77 reais pra 84,90 … mas desconsiderou q ia entrar o frete grátis, obrigatório ao vendedor". Sai das mesmas funções da calculadora; o que não é do código (a comissão do
   Clássico, da Magalu e da Amazon, o imposto) está escrito no texto do trecho. */
const IMPOSTO = 10, HOJE = '2026-12-27';
const magalu = (p, kg, metade) => p * 0.148 + (p < 79 ? p * 0.04 : M.valorCheioPorPeso({ dia: HOJE, preco: p, pesoKg: kg }) * (metade ? 0.5 : 1));
const CUSTO = {
  ml: (p, kg) => p * 0.115 + ML.custoDosEnvios({ pesoG: kg * 1000, preco: p, reputacao: 'verde', especial: false }).custo,
  shopee: (p) => tarifaPelaRegra({ canal: 'shopee', preco: p, dia: HOJE }).valor,
  magalu_metade: (p, kg) => magalu(p, kg, true), magalu_cheio: (p, kg) => magalu(p, kg, false),
  amazon: (p, kg) => p * 0.15 + A.frete({ programa: 'dba', dia: HOJE, preco: p, pesoKg: kg }).valor
};
const sobraDe = (canal, p, kg) => Math.round((p * (1 - IMPOSTO / 100) - CUSTO[canal](p, kg)) * 100) / 100;
/** o preço (de 10 em 10 centavos) a partir do qual SEMPRE sobra pelo menos o que sobrava parando um centavo antes do degrau — conta os degraus que vierem depois dele */
function compensaDesde(canal, degrau, kg) {
  const antes = sobraDe(canal, Math.round(degrau * 100 - 1) / 100, kg), ini = Math.ceil(degrau * 10), fim = ini * 6; let desde = ini;
  if (sobraDe(canal, fim / 10, kg) < antes) throw new Error('degrau sem saída: ' + canal + ' ' + degrau);
  for (let c = ini; c <= fim; c++) if (sobraDe(canal, c / 10, kg) < antes) desde = c + 1;
  return desde / 10;
}
function osDegraus() {
  const pesos = [0.3, 1, 2, 5, 10, 20], cab = (l) => ['Peso'].concat(l.map((x) => 'Passou de ' + x)), linhas = (canal, degraus) => pesos.map((kg) => ['até ' + kgA(kg)].concat(degraus.map((g) => brl(compensaDesde(canal, g, kg)))));
  const frete = (p) => pesos.map((kg) => brl(ML.custoDosEnvios({ pesoG: kg * 1000, preco: p, reputacao: 'verde', especial: false }).custo));
  const f78 = frete(78.99), f79 = frete(79), mc = pesos.map((kg) => brl(magalu(79, kg, false) - 79 * 0.148)), mm = pesos.map((kg) => brl(magalu(79, kg, true) - 79 * 0.148));
  return ['A conta: imposto de ' + IMPOSTO + '%, um item. O número é o **menor preço que sobra tanto quanto parar um centavo antes do degrau**; entre o degrau e ele, subir o preço dá MENOS lucro.',
    '**Mercado Livre** (Coleta e Full, reputação verde, categoria comum, Clássico a 11,5%):',
    tabela(['Peso', 'Envio em R$ 78,99', 'Envio em R$ 79,00'].concat(['R$ 79', 'R$ 100', 'R$ 120', 'R$ 150', 'R$ 200'].map((x) => 'Passou de ' + x)), linhas('ml', [79, 100, 120, 150, 200]).map((l, i) => [l[0], f78[i], f79[i]].concat(l.slice(1)))),
    '**Magalu** (comissão de 14,8%; até R$ 78,99 a coparticipação é 4% do preço, uns ' + brl(78.99 * 0.04) + '):',
    tabela(['Peso', 'Frete em R$ 79,00', 'Passou de R$ 79', 'Com o desconto do mês: frete', 'Passou de R$ 79'], pesos.map((kg, i) => ['até ' + kgA(kg), mc[i], brl(compensaDesde('magalu_cheio', 79, kg)), mm[i], brl(compensaDesde('magalu_metade', 79, kg))])),
    '**Shopee** (não cobra frete; o que pula é o fixo por item):', tabela(['Passou de R$ 80', 'Passou de R$ 100', 'Passou de R$ 200'], [[80, 100, 200].map((g) => brl(compensaDesde('shopee', g)))]),
    '**Amazon** (DBA, comissão de 15%, sem o Vantagens):', tabela(cab(['R$ 79', 'R$ 100', 'R$ 120', 'R$ 150', 'R$ 200']), linhas('amazon', [79, 100, 120, 150, 200]))].join('\n\n');
}
const TRECHOS = { shopee: () => doCanal('shopee'), tiktok: () => doCanal('tiktok'), magalu: doMagalu, amazon: daAmazon, degraus: osDegraus };

/* o texto com cada trecho entre os marcadores refeito; marcador que falta = erro */
function refazer(texto) {
  let t = texto;
  for (const [nome, f] of Object.entries(TRECHOS)) {
    const a = '<!-- do código: ' + nome + ' -->', b = '<!-- fim: ' + nome + ' -->', i = t.indexOf(a), j = t.indexOf(b);
    if (i < 0 || j < i) throw new Error('docs/TARIFAS-MARKETPLACES.md: falta o trecho ' + nome);
    t = t.slice(0, i + a.length) + '\n' + f() + '\n' + t.slice(j);
  }
  return t;
}
module.exports = { refazer, DOC, compensaDesde, sobraDe };
if (require.main === module) { fs.writeFileSync(DOC, refazer(fs.readFileSync(DOC, 'utf8'))); console.log('docs/TARIFAS-MARKETPLACES.md refeito com as regras do código'); }
