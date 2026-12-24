'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   O CUSTO DOS ENVIOS DO MERCADO LIVRE — a tabela oficial (23/12/2026). O dono: "Cada anúncio diz o custo do envio frete … se vc não
   fizer a lição de casa completa, vai nos trazer prejuízos!" e, mandando a página do ML: "nessa página tem tudo!".

   O QUE É: o que a loja paga de envio em TODA venda por Full, Coleta ou Agências ("se aplica a todas as vendas, mesmo que o comprador
   pague pelo envio"), pelo PESO cobrado do pacote (peso e medidas na embalagem final) e pelo PREÇO do produto. A tabela muda com a
   reputação (verde/MercadoLíder/sem reputação; amarela; laranja ou vermelha) e há uma à parte pras categorias especiais. Abaixo de
   R$ 19 paga no máximo metade do preço. Frete grátis RÁPIDO abaixo de R$ 79 (opcional) usa a coluna de R$ 79 a R$ 99,99.
   NÃO vale pro Flex (lá é tarifa fixa + motoboy — docs/ML-COBRANCAS.md).

   POR QUE EXISTE: a conta de margem de uma promoção precisa do envio NO PREÇO DA PROMOÇÃO, e a consulta
   `/users/{id}/shipping_options/free` não serve (devolveu R$ 7,75 pra luminária que paga R$ 26,35). Conferido contra vendas reais
   da AMBTotal (luminária, 3.040 g cobrados, reputação verde): R$ 117,21 → 20,75 · R$ 137,90 → 23,35 · R$ 177,90 → 26,35 — os três
   batem com `senders[0].cost` do envio.

   O QUE NÃO SE SABE AQUI: se o anúncio é de categoria especial (a lista do ML é por subcategoria; a luminária, de "Casa, Móveis e
   Decoração", pagou a tabela COMUM). Quem chama diz; na dúvida, conferir com o que as vendas do anúncio pagaram.
   Sem peso ou sem preço não há número (null) — nunca zero.
   ───────────────────────────────────────────────────────────────────────────── */

const TABELA = require('./ml-custo-envios-tabela.json');

const REPUTACOES = ['verde', 'amarela', 'laranja'];
const PISO_FRETE_GRATIS_RAPIDO = 79;   /* a partir daqui o frete grátis rápido é obrigatório e a coluna muda */
const TETO_METADE_DO_PRECO = 19;       /* abaixo disto: no máximo metade do preço */

function _coluna(preco) {
  const f = TABELA.faixas_de_preco;
  for (let i = 0; i < f.length; i++) if (f[i] == null || preco <= f[i]) return i;
  return f.length - 1;
}

/**
 * o: { pesoG, preco, reputacao?: 'verde'|'amarela'|'laranja' (padrão verde), especial?: boolean, rapido?: boolean }
 * Devolve { custo, peso_ate_kg, faixa_de_preco_ate, tabela, limitado_a_metade } ou null (sem peso/preço válidos).
 */
function custoDosEnvios(o) {
  const x = o || {};
  const peso = Number(x.pesoG), preco = Number(x.preco);
  if (!isFinite(peso) || peso <= 0 || !isFinite(preco) || preco <= 0) return null;
  const rep = x.reputacao == null ? 'verde' : String(x.reputacao);
  if (!REPUTACOES.includes(rep)) return null;
  const linhas = TABELA[x.especial === true ? 'especial' : 'comum'][rep];
  const kg = peso / 1000;
  const linha = linhas.find((l) => l[0] == null || kg <= l[0]);
  let col = _coluna(preco);
  /* frete grátis rápido oferecido abaixo de R$ 79: paga a coluna de R$ 79 a R$ 99,99 */
  if (x.rapido === true && preco < PISO_FRETE_GRATIS_RAPIDO) col = _coluna(PISO_FRETE_GRATIS_RAPIDO);
  let custo = linha[col + 1];
  let metade = false;
  if (preco < TETO_METADE_DO_PRECO && !(x.rapido === true)) { const m = Math.round(preco / 2 * 100) / 100; if (m < custo) { custo = m; metade = true; } }
  return { custo, peso_ate_kg: linha[0], faixa_de_preco_ate: TABELA.faixas_de_preco[col], tabela: (x.especial === true ? 'especial' : 'comum') + '/' + rep, limitado_a_metade: metade };
}

module.exports = { custoDosEnvios, REPUTACOES, CONFERIDO_EM: TABELA.conferido_em };
