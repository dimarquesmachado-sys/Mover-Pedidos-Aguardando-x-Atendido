'use strict';
/* lib/amazon-cobrancas.js — O QUE A AMAZON COBRA DE UMA VENDA (25/12/2026).

   O dono: "tem q criar um MD que salve toda essa lógica de comissão taxas tarifas custos etc por marketplace. sempre fique à mão de qualquer
   conversa, e seja de acesso pra qualquer outra área do nosso aplicativo" — e mandou as páginas oficiais (as quatro lidas em 25/12/2026):
     · COMISSÃO: "Selling on Amazon fee schedule", desde 31/10/2026 (sellercentral.amazon.com.br/help/hub/reference/200336920): o % da categoria sobre
       o que o comprador paga pelo item, frete e embrulho incluídos; no mínimo R$ 1,00 por item. Acessórios de eletrônicos e móveis têm degrau.
     · AMAZON VANTAGENS (venda.amazon.com.br/precos): 2,5% no "Mais Vantagens" (12x sem juros e 5% no Pix), 1,5% com uma coisa só. Produto de R$ 40 a
       R$ 10.000 entra SOZINHO no Mais Vantagens; sai em Produto › Gerenciar Preços › Programa Amazon Vantagens.
     · DBA, a gente embala e a Amazon entrega (sellercentral…/reference/201382050): abaixo de R$ 79, um valor por unidade; de R$ 79 a R$ 199,99, pelo peso e
       pelo preço, igual em qualquer origem; de R$ 200 pra cima, pelo peso e pela ORIGEM (o galpão é em Taboão da Serra: interior do Sudeste).
     · FBA, a Amazon guarda e entrega (venda.amazon.com.br/cresca/fba, desde 01/08/2025): a mesma ideia, outra tabela; mais a armazenagem.
   O peso: o maior entre o real e o cúbico (cm³ ÷ 6000), mais 20 g da embalagem; o limite da faixa é da faixa. Todas as tarifas já com imposto.

   CONFERIDO com as 193 vendas da Amazon de 24/09 a 25/12/2026 no histórico (GOOD e Girassol): as 183 que não são do FBA pagaram 11% ou 12% do produto, as
   comissões das categorias em que vendem (Ferramentas e Construção; Casa e cozinha). NÃO conferido: o DBA, o FBA e o Vantagens (o histórico só tem a
   comissão), e a comissão das 10 do FBA, que variou de 10,8% a 14%. Conta pura, em centavos. "Não sei" nunca vira zero. */
const DESDE = '2026-10-31', LIDA_EM = '2026-12-25';   /* a comissão */
const FRETE_DESDE = '2025-08-01';   /* as tarifas do DBA e do FBA: a tabela que a Amazon publicou pra 01/08/2025 (https://manuals.plus/m/e84cc84cc09545b445eb717175563b001722df6f4a309d8fb370f06fb7afdfd9) tem os mesmos valores das páginas lidas em 25/12/2026 */
const c = (v) => Math.round(v * 100), r = (n) => n / 100;

/* chave → [nome (o da página em português), %, e, se há degrau, [até quanto vale o %, o % do que passa]] */
const COMISSAO = {
  roupas: ['Roupas e acessórios', 14], calcados: ['Calçados, bolsas e óculos escuros', 14], bagagem: ['Bagagem e acessórios de viagem', 14],
  relogios: ['Relógios', 13], joias: ['Joias', 14], midia: ['Livros, música, vídeo e DVD', 15], tv_audio: ['TV, áudio e cinema em casa', 10],
  eletronicos: ['Eletrônicos portáteis', 13], celulares: ['Celulares', 11], camera: ['Câmera e fotografia', 11],
  acessorios_eletronicos: ['Acessórios para eletrônicos e para PC', 15, [100, 10]], games: ['Videogames e consoles', 11], casa: ['Casa e cozinha', 12],
  ferramentas: ['Ferramentas e Construção', 11], pc: ['PC', 12], escritorio: ['Papelaria e Escritório', 13], esportes: ['Esportes, aventura e lazer', 12],
  linha_branca: ['Eletrodomésticos de linha branca', 11], ar_condicionado: ['Ar-condicionado', 11], moveis: ['Móveis', 15, [200, 10]],
  brinquedos: ['Brinquedos e jogos', 12], bebes: ['Produtos para bebês', 12], saude: ['Saúde e cuidados pessoais', 12], beleza: ['Beleza', 13],
  beleza_luxo: ['Beleza de luxo', 14], cuidado_pessoal: ['Eletroportáteis de cuidado pessoal', 12], jardim: ['Jardim e Piscina', 12],
  musicais: ['Instrumentos musicais e acessórios', 12], automotivo: ['Peças e acessórios automotivos', 12], pneus: ['Pneus e rodas', 10],
  pet: ['Produtos para animais de estimação', 12], alimentos: ['Comidas e bebidas', 10], alcoolicas: ['Bebidas alcoólicas', 11],
  industria: ['Indústria e Ciência', 12], outras: ['Demais categorias', 15]
};
const COMISSAO_MINIMA = 1;
const VANTAGENS = { de: 40, ate: 10000, mais: 2.5, uma: 1.5 };

/* abaixo de R$ 79: [abaixo de, valor] por unidade, sem peso nem origem */
const PISO_DO_PESO = 79;
const DBA_FIXA = [[30, 4.5], [50, 6.5], [79, 6.75]], FBA_FIXA = [[30, 5.65], [50, 5.85], [79, 6.05]];
/* de R$ 79 pra cima. ate_kg: o fim de cada faixa; `mais_kg`: cada kg (ou parte) acima da última. As colunas pelo preço: abaixo de 100, 120, 150 e 200 */
const COLUNAS_DO_PRECO = [100, 120, 150, 200];
const DBA_ATE_200 = {
  ate_kg: [0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], mais_kg: [3.05, 3.05, 3.05, 3.5],
  valores: [[11.95, 13.95, 15.95, 17.95], [12.85, 15, 17.15, 19.3], [13.45, 15.7, 17.95, 20.2], [14, 16.35, 18.75, 21.1], [14.95, 17.45, 19.95, 22.4], [16.15, 18.85, 21.55, 24.2],
    [17, 19.9, 22.75, 25.6], [25, 30, 34, 38], [26, 31, 35, 39], [27, 32, 36, 40], [28, 33, 37, 41], [39.5, 46, 52.75, 59]]
};
const ORIGENS = ['SP Capital', 'Outras capitais do Sul e Sudeste', 'Interior do Sul e Sudeste', 'Centro-Oeste, Norte e Nordeste'];
const DBA_200 = {
  ate_kg: DBA_ATE_200.ate_kg, mais_kg: [4, 4, 4, 4],
  valores: [[19.95, 19.95, 20.45, 20.45], [20.45, 20.45, 20.95, 20.95], [21.45, 21.45, 21.95, 21.95], [22.95, 22.95, 23.45, 23.45], [23.95, 23.95, 24.45, 24.45], [25.95, 25.95, 25.95, 25.95],
    [27.95, 27.95, 27.95, 27.95], [36.95, 36.95, 36.95, 36.95], [39.45, 39.45, 39.45, 39.45], [40.45, 40.45, 40.45, 40.45], [45.45, 46.95, 46.95, 46.95], [59.95, 61.45, 65.95, 65.95]]
};
const FBA = {   /* a 5ª coluna é a de R$ 200 pra cima (não depende da origem) */
  ate_kg: [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10], mais_kg: [3.05, 3.05, 3.05, 3.5, 3.5],
  valores: [[10.05, 12.05, 14.05, 15.05, 15.55], [10.45, 12.45, 14.45, 15.45, 16.05], [10.95, 12.95, 14.95, 15.95, 16.55], [11.45, 13.45, 15.45, 16.95, 17.15], [11.95, 13.95, 15.95, 17.05, 17.85],
    [12.05, 14.05, 16.05, 18.45, 18.55], [12.45, 14.45, 16.45, 19.05, 19.25], [12.95, 14.95, 16.95, 19.45, 20.35], [13.05, 15.05, 17.05, 19.95, 21.35], [14.05, 16.05, 18.05, 20.05, 22.35],
    [15.05, 17.05, 19.05, 21.95, 23.35], [16.05, 18.05, 20.05, 22.95, 24.35], [24.05, 27.05, 29.05, 30.05, 30.35], [25.05, 28.05, 30.05, 31.05, 33.35], [26.05, 29.05, 31.05, 32.05, 35.35],
    [27.05, 30.05, 32.05, 33.05, 37.35], [35.05, 40.05, 46.05, 51.05, 51.35]]
};
const EMBALAGEM_KG = 0.02, CM3_POR_KG = 6000;
const LIMITE_KG = { dba: 30, fba: 22 };   /* a página do DBA diz 30 kg e a ajuda do Seller Central diz 22: de 22 a 30 sai com `duvida` */
const ARMAZENAGEM = { corte_cm3: 10000, pequeno_m3: 75, grande_m3: 37.5 };   /* R$ por m³ por mês no FBA; depois de 365 dias, mais R$ 525 por m³ */

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const diaOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '').slice(0, 10)) && String(d).slice(0, 10) >= DESDE, diaDoFrete = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '').slice(0, 10)) && String(d).slice(0, 10) >= FRETE_DESDE;

/** o peso que a Amazon considera, em kg (com os 20 g da embalagem) → número | null */
function pesoConsiderado(o) {
  const g = num(o && o.pesoG), v = num(o && o.cm3);
  return g == null && v == null ? null : Math.max(g == null ? 0 : g / 1000, v == null ? 0 : v / CM3_POR_KG) + EMBALAGEM_KG;
}
/** { preco (o que o comprador paga pelo item), categoria (chave), dia } → { ok, valor, nome, pct, texto } | { ok: false, motivo } */
function comissao(o) {
  const x = o || {}, p = num(x.preco), k = Object.prototype.hasOwnProperty.call(COMISSAO, x.categoria) ? COMISSAO[x.categoria] : null;
  if (p == null) return { ok: false, motivo: 'preco_invalido' };
  if (!k) return { ok: false, motivo: 'categoria_sem_comissao' };
  if (!diaOk(x.dia)) return { ok: false, motivo: 'sem_regra_nesse_dia' };
  const pc = c(p), corte = k[2] ? c(k[2][0]) : Infinity;
  const v = Math.round((Math.min(pc, corte) * k[1] + Math.max(0, pc - corte) * (k[2] ? k[2][1] : 0)) / 100);
  return { ok: true, valor: r(Math.max(v, c(COMISSAO_MINIMA))), nome: k[0], pct: k[1],
    texto: k[1] + '%' + (k[2] && pc > corte ? ' até R$ ' + k[2][0] + ' e ' + k[2][1] + '% do que passa' : '') };
}
/** o Amazon Vantagens: `pct` da loja (2,5 · 1,5 · 0); sem dizer, o que a Amazon liga sozinha. → { valor, pct, presumido } */
function vantagens(o) {
  const x = o || {}, p = num(x.preco), dito = x.pct === 0 || num(x.pct) != null;
  const pct = p == null || p < VANTAGENS.de || p > VANTAGENS.ate ? 0 : dito ? x.pct : VANTAGENS.mais;
  return { valor: pct ? r(Math.round(c(p) * pct / 100)) : 0, pct, presumido: !dito && pct > 0 };
}
function naTabela(t, kg, coluna) {
  const i = t.ate_kg.findIndex((f) => kg <= f + 1e-9), fim = t.ate_kg.length - 1;
  return i >= 0 ? t.valores[i][coluna] : r(c(t.valores[fim][coluna]) + Math.ceil(kg - t.ate_kg[fim] - 1e-9) * c(t.mais_kg[coluna]));
}
/** o frete de uma unidade. o: { programa: 'dba' | 'fba', preco, pesoKg (pesoConsiderado), dia, origem (índice de ORIGENS; sem ela, o interior do Sudeste) }
 * → { ok, valor, pelo_peso, duvida? } | { ok: false, motivo } */
function frete(o) {
  const x = o || {}, p = num(x.preco), full = x.programa === 'fba';
  if (p == null) return { ok: false, motivo: 'preco_invalido' };
  if (!diaDoFrete(x.dia)) return { ok: false, motivo: 'sem_regra_nesse_dia' };
  const kg = num(x.pesoKg), limite = LIMITE_KG[full ? 'fba' : 'dba'];
  if (kg != null && kg > limite) return { ok: false, motivo: 'acima_do_limite', limite };
  const duvida = !full && kg > LIMITE_KG.fba ? 'acima de 22 kg a ajuda da Amazon diz que o DBA não leva, e a página do DBA diz que leva até 30 kg' : null;
  if (p < PISO_DO_PESO) return Object.assign({ ok: true, valor: (full ? FBA_FIXA : DBA_FIXA).find((f) => p < f[0])[1], pelo_peso: false }, duvida ? { duvida } : {});
  if (kg == null) return { ok: false, motivo: 'sem_peso' };
  const col = COLUNAS_DO_PRECO.findIndex((t) => p < t);
  const valor = full ? naTabela(FBA, kg, col < 0 ? 4 : col) : col < 0 ? naTabela(DBA_200, kg, x.origem == null ? 2 : x.origem) : naTabela(DBA_ATE_200, kg, col);
  return Object.assign({ ok: true, valor, pelo_peso: true }, duvida ? { duvida } : {});
}
/** a armazenagem do FBA de uma peça, por mês, em reais | null (sem o tamanho da caixa) */
function armazenagemPorMes(cm3) { const v = num(cm3); return v == null ? null : Math.round(v / 1e6 * (v < ARMAZENAGEM.corte_cm3 ? ARMAZENAGEM.pequeno_m3 : ARMAZENAGEM.grande_m3) * 100) / 100; }

module.exports = { comissao, vantagens, frete, pesoConsiderado, armazenagemPorMes, COMISSAO, COMISSAO_MINIMA, VANTAGENS, DBA_FIXA, FBA_FIXA, DBA_ATE_200, DBA_200, FBA, ORIGENS, COLUNAS_DO_PRECO, PISO_DO_PESO, ARMAZENAGEM, DESDE, FRETE_DESDE, LIDA_EM };
