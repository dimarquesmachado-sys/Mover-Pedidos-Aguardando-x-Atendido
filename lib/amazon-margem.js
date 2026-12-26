'use strict';
/* lib/amazon-margem.js — A MARGEM DE UM PRODUTO NA AMAZON, NUM PREÇO (25/12/2026; a calculadora da Esteira).

   O dono, com as páginas oficiais da Amazon: "agora refinarmos nossa calculadora na esteira para o marketplace amazon, no toolbox". As cobranças são de
   lib/amazon-cobrancas; aqui se junta a categoria do produto e sai a margem, pela entrega do DBA (a gente embala, a Amazon entrega: "pra balizar por cima,
   começa pela logística de envio do marketplace mesmo") e, em `full`, pelo FBA.

   A CATEGORIA: a comissão é da categoria DELA, que a gente não lê. Usa-se a do Mercado Livre (a do anúncio, a marcada no cadastro do Bling ou a que o ML prevê
   pelo nome), pelo caminho inteiro ("Casa, Móveis e Decoração › Iluminação › …"): `categoriaPeloML`. É uma correspondência nossa, então a conta sai com ≈ e
   diz qual comissão usou. Caminho que não está no mapa = sem número. Conferido: as luminárias da GOOD pagam 11% desde 25/10/2026. */
const A = require('./amazon-cobrancas');
const { margemUnitaria } = require('./agente-preco-margem');
const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
const pctBr = (v) => String(v).replace('.', ',') + '%';
const simples = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/* a raiz do ML (sem acento) → a categoria da Amazon, ou uma função que olha o resto do caminho */
const tem = (resto, re) => resto.some((n) => re.test(n));
const RAIZES = [
  [/^acessorios para veiculos/, (r) => (tem(r, /^pneus/) ? 'pneus' : 'automotivo')],
  [/^agro/, () => 'jardim'],
  [/^alimentos e bebidas/, (r) => (tem(r, /alcoolic|cerveja|vinho|destilad|licor|espumante|whisk/) ? 'alcoolicas' : 'alimentos')],
  [/^(pet shop|animais)/, () => 'pet'],
  [/^arte, papelaria/, () => 'escritorio'],
  [/^bebes/, () => 'bebes'],
  [/^beleza/, (r) => (tem(r, /barbea|depila|secador|chapinha|prancha|maquina|aparador|eletric/) ? 'cuidado_pessoal' : 'beleza')],
  [/^brinquedos/, () => 'brinquedos'],
  [/^calcados, roupas/, (r) => (tem(r, /^(malas|bagagem)/) ? 'bagagem' : tem(r, /calcado|tenis|sapat|sandalia|bota|bolsa|oculos/) ? 'calcados' : 'roupas')],
  [/^cameras/, () => 'camera'],
  [/^casa, moveis/, (r) => (tem(r, /ilumina|lampada|luminaria/) ? 'ferramentas' : tem(r, /^moveis/) ? 'moveis' : tem(r, /jardim|piscina/) ? 'jardim' : 'casa')],
  [/^celulares/, (r) => (tem(r, /acessorio|peca/) ? 'acessorios_eletronicos' : tem(r, /celulares e smartphones|smartphone/) ? 'celulares' : 'eletronicos')],
  [/^construcao/, () => 'ferramentas'],
  [/^eletrodomesticos/, (r) => (tem(r, /^(ar condicionado|ar-condicionado)|condicionador/) ? 'ar_condicionado' : tem(r, /cuidado|pessoal/) ? 'cuidado_pessoal' : tem(r, /geladeira|refrigera|fogoes|fornos e fogoes|lavadora|maquinas de lavar|lava-?loucas|freezer/) ? 'linha_branca' : 'casa')],
  [/^eletronicos/, (r) => (tem(r, /acessorio|cabo|pilha|bateria|carregador|suporte/) ? 'acessorios_eletronicos' : tem(r, /televis|^tvs|^audio|home theater|caixas de som|alto-?falante/) ? 'tv_audio' : 'eletronicos')],
  [/^esportes/, () => 'esportes'],
  [/^ferramentas/, () => 'ferramentas'],
  [/^(games|videogames)/, () => 'games'],
  [/^industria/, () => 'industria'],
  [/^informatica/, (r) => (tem(r, /acessorio|cabo|periferico|suporte|mouse|teclado|bolsa|capa/) ? 'acessorios_eletronicos' : 'pc')],
  [/^instrumentos musicais/, () => 'musicais'],
  [/^joias/, (r) => (tem(r, /relogio/) ? 'relogios' : 'joias')],
  [/^(livros|musica, filmes)/, () => 'midia'],
  [/^saude/, () => 'saude'],
  [/^(festas|antiguidades|mais categorias)/, () => 'outras']
];
/** os nomes do caminho da categoria no ML, da raiz pra folha → a chave da comissão da Amazon | null */
function categoriaPeloML(caminho) {
  const n = (Array.isArray(caminho) ? caminho : []).map(simples).filter(Boolean); if (!n.length) return null;
  const x = RAIZES.find((y) => y[0].test(n[0]));
  return x ? x[1](n.slice(1)) : null;
}

const FALTA_FRETE = { sem_peso: 'o peso do produto no cadastro do Bling (de R$ 79 pra cima a Amazon cobra o frete pelo peso)', sem_regra_nesse_dia: 'a tabela da Amazon pra este dia' };
/** o: { preco, custo, pesoG, cm3, aliquota, dia, categoria: { ok, chave, de (de onde veio), caminho } | { ok: false, motivo }, vantagensPct (da ficha da empresa; null = o padrão da Amazon) }
 * → a resposta de um canal da calculadora, com `full` (o FBA) no mesmo formato do `flex` */
function margemNaAmazon(o) {
  const cat = o.categoria || { ok: false, motivo: 'sem a categoria do produto' };
  if (!cat.ok) return { ok: false, falta: ['a categoria do produto (a comissão da Amazon é da categoria): ' + cat.motivo] };
  const com = A.comissao({ preco: o.preco, categoria: cat.chave, dia: o.dia });
  if (!com.ok) return { ok: false, falta: ['a comissão da Amazon (' + com.motivo + ')'] };
  const pesoKg = A.pesoConsiderado(o), v = A.vantagens({ preco: o.preco, pct: o.vantagensPct });
  const f = (programa) => A.frete({ programa, preco: o.preco, pesoKg, dia: o.dia });
  const tarifa = Math.round((com.valor + v.valor) * 100) / 100;
  const conta = (valor, fonte) => margemUnitaria({ preco: o.preco, custo: o.custo, aliquota: o.aliquota, folga_imposto_pp: 0,
    tarifa: { valor: tarifa, preco_ref: o.preco, fonte: 'a comissão da categoria e o Amazon Vantagens' }, frete: { valor, preco_ref: o.preco, fonte } });
  const dba = f('dba');
  if (!dba.ok) return { ok: false, falta: [FALTA_FRETE[dba.motivo] || 'o frete (acima de ' + dba.limite + ' kg o DBA da Amazon não leva)'] };
  const m = conta(dba.valor, 'a tabela do DBA');
  if (!m.ok) return { ok: false, falta: m.falta };
  const incerto = ['comissão de ' + com.texto + ' (' + com.nome + '), pela categoria ' + cat.de];
  if (v.presumido) incerto.push('com os ' + pctBr(v.pct) + ' do Amazon Mais Vantagens, que a Amazon liga sozinha (sem ele, sobram mais ' + brl(v.valor) + ')');
  if (dba.pelo_peso && !(o.pesoG > 0)) incerto.push('frete só pelo tamanho da caixa: falta o peso no Bling');
  else if (dba.pelo_peso && !(o.cm3 > 0)) incerto.push('frete só pelo peso: caixa grande pode subir de faixa');
  if (dba.duvida) incerto.push(dba.duvida);
  const avisos = [dba.pelo_peso ? 'frete do DBA pela tabela oficial: ' + pesoKg.toFixed(2).replace('.', ',') + ' kg considerados' : 'frete do DBA abaixo de R$ 79: um valor por unidade, sem peso'];
  const fba = f('fba'), mes = A.armazenagemPorMes(o.cm3), mf = fba.ok ? conta(fba.valor, 'a tabela do FBA') : null;
  const full = mf && mf.ok ? { ok: true, mc: [mf.mc], mc_pct: [mf.mc_pct], tarifa, frete: [fba.valor], imposto: [mf.componentes.imposto],
    explica: 'tarifa do FBA; fora a armazenagem' + (mes == null ? '' : ', ' + (mes < 0.01 ? 'menos de R$ 0,01' : brl(mes)) + ' por peça por mês') }
    : { ok: false, falta: [fba.motivo === 'acima_do_limite' ? 'acima de ' + fba.limite + ' kg não entra no FBA' : (FALTA_FRETE[fba.motivo] || 'o frete do FBA')] };
  if (full.ok) avisos.push('no Full (FBA) o lucro seria ' + (mf.mc < 0 ? '−' : '') + brl(Math.abs(mf.mc)) + ', com ' + brl(fba.valor) + ' de frete');
  return { ok: true, preco: m.preco, mc: m.mc, mc_pct: m.mc_pct, componentes: m.componentes,
    partes: [{ nome: 'comissão ' + com.texto, valor: com.valor }].concat(v.valor ? [{ nome: 'Vantagens ' + pctBr(v.pct), valor: v.valor }] : []),
    frete_texto: 'DBA: a gente embala, a Amazon entrega', aproximado: incerto.join('; '), categoria_amazon: { chave: cat.chave, nome: com.nome, de: cat.de, caminho: cat.caminho || null },
    nao_inclui: ['Ads', 'cupom', 'a comissão sobre o frete que o comprador pagar', 'na devolução, até R$ 10 da comissão que a Amazon não devolve'], avisos, full };
}

module.exports = { margemNaAmazon, categoriaPeloML };
