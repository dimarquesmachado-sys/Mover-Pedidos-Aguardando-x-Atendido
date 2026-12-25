'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/dre-ja-contado.js — O GASTO QUE O SISTEMA JÁ CONTA SOZINHO NÃO SE LANÇA DE NOVO (23/12/2026 — docs/NORTE-DRE.md, "O que já é contado")

   O dono: "Tem q ver tudo q o dashboard contabiliza e não deixar duplicar". A despesa que vai ser lançada é comparada com o que já sai da
   margem do pedido ou das cobranças dos marketplaces. Os casos vieram dos lançamentos reais da AMBTotal no Jodda: a página do Mercado
   Livre todo mês, o Programa Decola, o frete e a coleta do Full — os três já vêm na fatura do ML (lib/checkout/ml-tarifa-categoria). Toda
   categoria da fatura que o dashboard soma tem que ter regra aqui (o teste lê a soma da tela e cobra — Codex #1568).

   É AVISO COM PARADA, não proibição: o texto livre engana (o motoboy avulso porque "a Flex não coletou" é gasto a mais). Quem lança
   confirma (`ciente`) e entra. Só olha DESPESA: a categoria do tipo `conferencia` já não soma. O que NÃO é contado hoje (o frete do Full
   da Magalu, o MelhorEnvio, os Ads do TikTok) não está aqui de propósito: avisar errado ensinaria a ignorar o aviso.

   conferir({ descricao, fornecedor }) → null | { id, motivo }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const simples = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ML = /\b(mercado ?livre|m ?livre|meli|ml)\b/, SHOPEE = /\bshopee\b/, CANAL = /\b(mercado ?livre|m ?livre|meli|ml|shopee|magalu|tik ?tok|amazon|madeira ?madeira)\b/;
const FATURA = 'já vem na fatura do Mercado Livre, que o sistema lê sozinho';
const REGRAS = [
  { id: 'ml-pagina', motivo: 'a mensalidade da página do Mercado Livre ' + FATURA, vale: (t) => ML.test(t) && /\b(minha pagina|pagina|e ?shop)\b/.test(t) },
  { id: 'ml-decola', motivo: 'o Programa Decola ' + FATURA, vale: (t) => /\bprograma decola\b/.test(t) || (ML.test(t) && /\bdecola\b/.test(t)) },
  { id: 'ads', motivo: 'a publicidade do Mercado Livre e da Shopee o sistema já lê sozinho (a recarga da Shopee é o mesmo dinheiro do consumo)', vale: (t) => (ML.test(t) || SHOPEE.test(t)) && /\b(ads|publicidade|anuncios?|recarga)\b/.test(t) },
  /* o frete/coleta do Full; não a venda do Full com erro ("faltou 1 lâmpada, Full ML") */
  { id: 'ml-full', motivo: 'o Full do Mercado Livre (envio, coleta e armazenagem) ' + FATURA, vale: (t) => ML.test(t) && !/\bmagalu\b/.test(t) && /\bfull\b/.test(t) && /\b(fretes?|coletas?|envios?|armazen\w*|estocagem|tarifas?|taxas?)\b/.test(t) },
  { id: 'ml-imposto', motivo: 'o ICMS/DIFAL cobrado pelo Mercado Livre ' + FATURA, vale: (t) => ML.test(t) && /\b(difal?|icms|iss|impostos?|diferencial de aliquota)\b/.test(t) },
  { id: 'ml-devolucao', motivo: 'a tarifa de devolução ' + FATURA, vale: (t) => ML.test(t) && /\bdevoluc(ao|oes)\b/.test(t) },
  { id: 'shopee-carteira', motivo: 'o que a Shopee tira da carteira (devolução, ajuste, armazenagem) o sistema já lê sozinho', vale: (t) => SHOPEE.test(t) && /\b(devoluc(ao|oes)|estornos?|ajustes?|armazen\w*|fbs|full)\b/.test(t) },
  { id: 'comissao', motivo: 'a comissão e as tarifas do marketplace já saem da margem, venda a venda', vale: (t) => CANAL.test(t) && !/\bfull\b/.test(t) && /\b(comissao|comissoes|tarifas?|parcelamento|antecipacao|afiliados?)\b/.test(t) },
  { id: 'flex', motivo: 'o motoboy do Flex já sai da margem, um valor por entrega — o pagamento dele vai na categoria "Motoboy (Flex)"', vale: (t) => /\bflex\b/.test(t) || /\bmotoboys?\b/.test(t) },
  { id: 'das', motivo: 'o imposto do Simples já sai da margem, pela alíquota do mês — a guia vai na categoria "Simples Nacional (DAS)", que troca o estimado pelo valor pago (se ela não aparece, use o botão "Sugeridas" na Configuração)', vale: (t) => /\b(simples nacional|pgmei)\b/.test(t) || /^das(?= \|| \d{1,2} (20)?\d\d\b| (de )?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez))/.test(t) || /\b(guia|imposto|boleto)( do| da)? das\b/.test(t) },
  { id: 'mercadoria', motivo: 'a mercadoria já sai da margem pelo custo de cada produto vendido', vale: (t) => /\b(compras?|pagamento|reposicao)( de| do| da)? (mercadorias?|estoque|produtos? (pra|para) (revenda|vender)|conteiner|container)\b/.test(t) },
];
/* no Lucro Presumido, a guia do imposto das vendas não é despesa: ela dá baixa (lib/dre-conta-imposto). A da folha e a da importação são outra coisa */
const GUIA = { id: 'guia-presumido', motivo: 'o imposto das vendas e o do lucro já saem do resultado no Lucro Presumido — a guia vai numa categoria “Guia de…”, que só dá baixa', vale: (t) => /\b(gnre|darf|irpj|csll|pis|cofins|difal|icms|ipi|cbs|ibs)\b/.test(t) && !/\b(inss|fgts|folha|irrf|importacao)\b/.test(t) };
/* o ICMS que se paga na COMPRA de outro estado (DIFAL ou ST; o dono, 25/12: "esse ICMS é o difal de uma compra de lâmpada") é custo da mercadoria, e o custo no Bling
   é o final, com tudo. A GNRE é de
   venda: não entra aqui. No Lucro Presumido quem responde é a GUIA, acima */
const COMPRA = { id: 'icms-compra', motivo: 'o ICMS da compra (DIFAL ou ST) é custo da mercadoria, e sai junto com ela a cada venda. Só lance se ele ficou fora do custo do produto', vale: (t) => /\b(icms|difal|dare|substituicao tributaria|diferencial de aliquota)\b/.test(t) && !/\b(gnre|vendas?)\b/.test(t) };
function conferir(l, presumido) {
  const t = simples((l && l.descricao) || '') + ' | ' + simples((l && l.fornecedor) || '');
  const r = REGRAS.concat(presumido ? [GUIA] : [COMPRA]).find((x) => x.vale(t));
  return r ? { id: r.id, motivo: r.motivo } : null;
}
module.exports = { conferir };
