'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CATEGORIA DA TARIFA DO ML — classifica a descrição do faturamento (15/09/2026).

   Peça pequena e PURA: recebe o texto que o Mercado Livre manda e devolve a que
   categoria ele pertence. Sem dependência nenhuma — nem cache, nem Bling, nem
   empresa. Por isso é a primeira fatia segura do entrypoint.

   O valor dela não é o tamanho, é o que está escrito dentro: cada regra aqui
   nasceu de dinheiro que apareceu ou sumiu de um card. O caso mais caro está
   documentado no corpo — o ML manda "Anulación del cargo por campaña de
   publicidad" em espanhol, e o padrão em português não pegava: eram R$ 849 de
   estorno de ads na AMB, dinheiro A FAVOR do dono, que não aparecia em card
   nenhum. Triplicar isso significava três chances de alguém consertar num lugar
   só e o dinheiro continuar sumindo nos outros dois.
   ──────────────────────────────────────────────────────────────────────────── */

/* as categorias que o dashboard e o DRE somam como despesa do período */
const DESPESAS_DO_PERIODO = ['ads', 'full', 'devolucao', 'assinatura', 'imposto', 'decola'];
const EH_CREDITO = /anulaci[oó]n|estorno de cargo|cancelamento|bonifica/;

function _mlbCategoria(det) {
  const t = String(det || '').toLowerCase();
  /* 02/09 — regras nascidas da LISTA real do que sobrou em 'outros' (rota ml-billing-outros),
     não de suposição. O que apareceu nas duas empresas:
       "Anulación del cargo por campaña de publicidad"  → ESTORNO de ads, e vinha em espanhol:
          são -R$ 849 na AMB que o ML devolveu e não apareciam em card nenhum (dinheiro A FAVOR
          do dono, sumido). O 'cancelamento|bonifica' não pega porque o texto usa 'anulación'.
       "Cargo por venta con afiliados"                  → comissão do programa de afiliados,
          R$ 1.103 na Girassol e R$ 149 na AMB — é custo por VENDA, entra como comissão.
       "Cobrança do diferencial de alíquota (ICMS-DIFAL)" → R$ 1.571 na Girassol; a regra de
          imposto não pegava porque o texto vem com 'diferencial de alíquota' e o DIFAL só
          aparece entre parênteses, abreviado como ICMS-DIFA.
       "Tarifa de manutenção da Minha página"           → R$ 1.089; a regra pedia 'minha página'
          exato e o texto tem 'manutenção da' no meio.
       "Tarifa de venda"                                → sobrou por acento/variação. */
  /* 23/12 — O ESTORNO ABATE A DESPESA DELE. O crédito ficava todo à parte, porque quase tudo é de venda cancelada (que já saiu do
     faturamento: contar seria ganhar duas vezes). Só que o de Ads, Full e tarifa de devolução devolve uma cobrança que ESTÁ na soma das
     despesas: o dashboard mostrava o gasto sem o que voltou. O dono: "tem q acontecer isso. não pode sumir dinheiro do nada". Esses
     levam a categoria do que estornam (o valor já vem negativo); o resto continua 'credito'. O bônus de envio do Flex também: ele já
     entra no pedido (ml-billing › aplicarCreditosFlex). */
  if (EH_CREDITO.test(t) && !(/bonifica/.test(t) && /envio|env[ií]o|flex/.test(t))) {
    const a = _mlbAssuntoDoCredito(t);
    if (DESPESAS_DO_PERIODO.includes(a)) return a;
  }
  if (/anulaci[oó]n|estorno de cargo/.test(t))    return 'credito';
  if (/afiliado|con afiliados/.test(t))           return 'comissao';
  if (/diferencial de al[ií]quota|difa/.test(t))  return 'imposto';
  if (/minha p[áa]gina|manuten[çc][ãa]o da minha/.test(t)) return 'assinatura';
  /* 02/09 (o dono confirmou): a garantia do Programa Decola da AMB NÃO foi reembolsada —
     não atendemos aos requisitos e o ML ficou com os R$ 250. Deixou de ser caução e virou
     custo, então entra como despesa do período em vez de ficar escondida em 'outros'. */
  if (/programa decola/.test(t))                  return 'decola';
  if (/cancelamento|bonifica/.test(t))            return 'credito';
  if (/publicidade|product ads/.test(t))          return 'ads';
  if (/armazenamento|full/.test(t))               return 'full';
  if (/devolu/.test(t))                           return 'devolucao';
  if (/envio|frete/.test(t))                      return 'frete';
  /* 02/09: o resumo da fatura usa "Tarifas de venda" (é a MAIOR linha, R$ 16.897 em agosto);
     o detalhe usa "Custo por vender no Mercado Livre". Os dois são comissão. */
  if (/vender no mercado livre|tarifas? de venda/.test(t))  return 'comissao';
  if (/antecipa/.test(t))                         return 'antecipacao';
  if (/cobrar no mercado pago|recebimento/.test(t)) return 'mp';
  if (/parcelamento/.test(t))                     return 'parcelamento';
  /* 02/09 — conferido contra a fatura de agosto/2026 da AMB (R$ 45.926,80): duas linhas
     caíam em 'outros' e sumiam da tela, porque o card só desenha as categorias que conhece.
     São pequenas mas são dinheiro que sai do bolso, e a de imposto tende a crescer:
       "Tarifas da Minha página"  R$ 99,00
       "Impostos" (ICMS-DIFAL)    R$ 22,95                                            */
  if (/minha p[áa]gina|minha-pagina/.test(t))     return 'assinatura';
  /* Codex #317: 'iss' solto casava DENTRO de comissão e emissão, e como imposto agora entra
     na despesa do período, uma comissão seria descontada no lugar errado. Palavra inteira. */
  if (/imposto|difal|icms|\biss\b/.test(t))       return 'imposto';
  return 'outros';
}

/* 30/09 — O QUE O CRÉDITO ESTAVA CANCELANDO.

   O raio-x da fatura da AMB mostrou `creditos.no_cartao: 0` — nenhum crédito no cartão — com
   R$ 3.019 de créditos fora. A causa está AQUI: a regra `credito` vem antes de todas, então
   "Anulación del cargo por campaña de publicidad" vira `credito` e PERDE o "publicidade".
   Resultado: o estorno de um Ads não se parece mais com Ads, e ninguém consegue casar a
   cobrança com o seu estorno.

   (Desde 23/12 o estorno de uma despesa do período leva a categoria dela — acima. O assunto segue aqui pra os outros.) O que faltava era o ASSUNTO do crédito, por fora — o mesmo texto,
   lido pelas regras seguintes, ignorando a primeira.

   Devolve null quando não é crédito, ou quando o texto não diz do que era. */
function _mlbAssuntoDoCredito(det) {
  const t = String(det || '').toLowerCase();
  if (!EH_CREDITO.test(t)) return null;
  /* Mesma ordem de _mlbCategoria sem a regra do crédito: o assunto é o que ELA escolheria. */
  if (/afiliado|con afiliados/.test(t))             return 'comissao';
  if (/diferencial de al[ií]quota|difa/.test(t))    return 'imposto';
  if (/minha p[áa]gina|manuten[çc][ãa]o da minha|minha-pagina/.test(t)) return 'assinatura';
  if (/programa decola/.test(t))                    return 'decola';
  if (/publicidade|product ads|campa[ñn]a de publicidad/.test(t)) return 'ads';
  if (/armazenamento|full/.test(t))                 return 'full';
  if (/devolu/.test(t))                             return 'devolucao';
  if (/envio|frete/.test(t))                        return 'frete';
  if (/vender no mercado livre|tarifas? de venda/.test(t)) return 'comissao';
  if (/antecipa/.test(t))                           return 'antecipacao';
  if (/cobrar no mercado pago|recebimento/.test(t)) return 'mp';
  if (/parcelamento/.test(t))                       return 'parcelamento';
  if (/imposto|difal|icms|\biss\b/.test(t))         return 'imposto';
  return null;
}

/* 23/12 — EM QUE DIA O ESTORNO ENTRA. O dono: "se a devolução dos 20 reais vir em outro dia, aí já atrapalha a visualização do dashboard,
   quando mostrando o dia". O de uma venda já vem com o dia da venda, como a cobrança. O de Ads e Full vem com o dia em que o ML devolveu
   — às vezes vários dias num lote só; quando o ML diz qual cobrança ele estorna (charge_bonified_id → `e`) e ela está gravada, o estorno
   vai pro dia DELA. Sem isso, fica no dia dele. O `d` da linha não muda: a fatura do cartão fecha por ele. */
function _mlbDiaDaConta(t, tarifas) {
  if (t && t.e && Number(t.v) < 0 && t.c !== 'credito') {
    const o = tarifas && Object.prototype.hasOwnProperty.call(tarifas, t.e) ? tarifas[t.e] : null;
    if (o && o.d && o.c === t.c && Number(o.v) > 0) return o.d;
  }
  return t.d;
}

/* 25/12/2026 (auditoria do Codex, item 06) — QUAL imposto. "ICMS-DIFAL" e "ISS" são da mesma categoria, e o DRE só pode dar baixa no DIFAL com o
   que o ML recolheu de DIFAL. Combinado com a conversa do DRE: { difal, iss, outro }. O texto cortado ("ICMS-DIFA", o de antes de 02/09) é DIFAL,
   como na categoria; o estorno segue o imposto que estorna (o texto dele diz qual). O que não diz qual é — ou diz os dois — é `outro`. */
function _mlbTipoDoImposto(det) {
  const t = String(det || '').toLowerCase(), difal = /diferencial de al[ií]quota|difa/.test(t), iss = /\biss\b/.test(t);
  return difal === iss ? 'outro' : difal ? 'difal' : 'iss';
}
/* o imposto do período por tipo, em reais, pelo texto de cada cobrança (na leitura: vale pro mês já guardado). `total`: o categorias.imposto da mesma
   resposta. Soma em centavos, no dia da conta. → { difal, iss, outro } | null = NÃO SEI (sem as cobranças, alguma sem o texto ou o valor, ou a soma
   não bate com o total): quem responde deixa o campo de fora, nunca zero */
function _mlbImpostoPorTipo(tarifas, de, ate, total) {
  if (!tarifas || typeof tarifas !== 'object' || Array.isArray(tarifas)) return null;
  const c = { difal: 0, iss: 0, outro: 0 };
  for (const t of Object.values(tarifas)) {
    if (!t || t.c !== 'imposto' || !t.d) continue;
    const dia = _mlbDiaDaConta(t, tarifas);
    if ((de && dia < de) || (ate && dia > ate)) continue;
    if (typeof t.t !== 'string' || !t.t.trim() || typeof t.v !== 'number' || !Number.isFinite(t.v)) return null;
    c[_mlbTipoDoImposto(t.t)] += Math.round(t.v * 100);
  }
  if (c.difal + c.iss + c.outro !== Math.round((total || 0) * 100)) return null;
  return { difal: c.difal / 100, iss: c.iss / 100, outro: c.outro / 100 };
}

module.exports = { _mlbCategoria, _mlbAssuntoDoCredito, _mlbDiaDaConta, _mlbTipoDoImposto, _mlbImpostoPorTipo };
