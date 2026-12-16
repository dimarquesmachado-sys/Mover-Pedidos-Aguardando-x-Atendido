'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-casa.js — O TAMANHO DA CASA DE CADA PRODUTO: O ALVO, O MÍNIMO E O MÁXIMO (16/12/2026 — passo 6f1 do norte do
   estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md)

   A CASA é a posição 🟢/🟡 de onde a separação tira o produto A ou B (o C não tem casa fixa); a RESERVA (o pulmão) são as caixas
   fechadas em cima ou no fundo. O dono, 15/12: "não mexer a empilhadeira à toa … o estoquista andar o mínimo". Esta peça é a
   CONTA do tamanho da casa, em PEÇAS (nunca em visitas — casa medida em visitas sai pequena e faz nascer a reposição urgente):
     · o ALVO (a meta da entrada e da reposição): o volume da área de picking × √fluxo do produto ÷ a soma das √fluxo dos produtos
       com casa (Bartholdi & Hackman — o norte, seção 8: dar a todo produto "N dias" iguais faz 1,45× a 2,44× mais reposições).
       O produto com 4× o fluxo de outro ganha 2× o espaço — e MENOS dias de cobertura. Em caixas inteiras (a caixa master do
       produto; sem caixa, em peças), pelo menos uma caixa, e pelo menos o mínimo + uma caixa (encher até um alvo abaixo do
       mínimo deixaria a casa pedindo reposição assim que enchesse);
     · a CAPACIDADE (o que cabe de verdade — lib/galpao-palete, 6b): a TRAVA. O alvo nunca passa dela (em caixas inteiras);
     · o MÍNIMO (o ponto de reposição): 2 dias de peças, nunca menos que o maior pedido comum (as peças de uma visita no
       percentil 95 — lib/galpao-giro) (D5). E nunca acima da capacidade menos UMA caixa: abaixo do mínimo sempre cabe uma caixa
       inteira, e a reposição nunca fica impossível com peça solta na casa. Passou disso: o mínimo fica no teto e é DITO
       (`minimo_cortado`, nunca cortado em silêncio). A casa em que nem "o maior pedido comum + 1 caixa" cabe é PEQUENA DEMAIS
       (`pequena_demais`, dito — o caso do Codex: casa de 1 caixa de 100 peças com 10 soltas).
   Sem o número, sem a conta: sem a medida da posição não há máximo ("—"); sem o volume da peça (ou sem o volume da área) não há
   alvo; sem o giro não há mínimo — null, nunca zero, e o porquê vai em `avisos`.

   O VOLUME DA ÁREA DE PICKING é o que as casas somam (D5): quem escolhe as casas (6f2) passa a soma. Até lá, `partes` dá a fatia
   de cada produto (a parte da √fluxo), que não depende dela.
     partes(produtos) → { partes: { SKU: fatia }, soma_raiz, sem_fluxo: [SKU] }   (pura; `produtos`: o do giro —
       { SKU: { classe, fluxo_cm3_dia } }; só A e B; o sem fluxo fica de fora e é listado)
     tamanho({ volumeArea, parte, volume_peca_cm3, pecas_dia, pecas_visita_p95, por_caixa, capacidade_pecas }) →
       { caixa, alvo, alvo_caixas, minimo, maximo, cobre_dias, pequena_demais, minimo_cortado, avisos }   (pura)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const DIAS_MINIMO = 2;              /* (D5: o mínimo = 2 dias de peças) */
const COM_CASA = ['A', 'B'];        /* (o C não tem casa fixa: vai inteiro pra onde cabe melhor — 6g) */

const positivo = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;
const naoNegativo = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;

function partes(produtos) {
  const pr = produtos && typeof produtos === 'object' ? produtos : {};
  const raiz = {}, sem_fluxo = [];
  let soma = 0;
  for (const sku of Object.keys(pr).sort()) {
    const p = pr[sku];
    if (!p || COM_CASA.indexOf(p.classe) < 0) continue;
    if (!positivo(p.fluxo_cm3_dia)) { sem_fluxo.push(sku); continue; }
    raiz[sku] = Math.sqrt(p.fluxo_cm3_dia);
    soma += raiz[sku];
  }
  const out = {};
  for (const sku of Object.keys(raiz)) out[sku] = raiz[sku] / soma;
  return { partes: out, soma_raiz: soma, sem_fluxo };
}

function tamanho(o) {
  const x = o || {}, avisos = [];
  const caixa = Number.isInteger(x.por_caixa) && x.por_caixa >= 1 ? x.por_caixa : 1;   /* (sem caixa master: a peça) */
  const cap = naoNegativo(x.capacidade_pecas) ? Math.floor(x.capacidade_pecas) : null;
  if (cap === null) avisos.push('sem a medida da posição: sem máximo (—)');

  /* o MÍNIMO: 2 dias de peças, nunca menos que o maior pedido comum; nunca acima da capacidade menos uma caixa */
  const p95 = naoNegativo(x.pecas_visita_p95) ? Math.ceil(x.pecas_visita_p95) : null;
  let minimo = naoNegativo(x.pecas_dia) ? Math.max(Math.ceil(x.pecas_dia * DIAS_MINIMO), p95 || 0) : null;
  if (minimo === null) avisos.push('sem o giro do produto: sem mínimo');
  let minimo_cortado = null, pequena_demais = false;
  if (cap !== null) {
    if ((p95 || 0) + caixa > cap) {   /* (sem o giro, basta a caixa não caber) */
      pequena_demais = true;
      avisos.push('casa pequena demais: ' + (p95 ? 'o maior pedido comum (' + p95 + ') + ' : '') + '1 caixa (' + caixa + ') não cabe' + (p95 ? 'm' : '') + ' em ' + cap + ' peças');
    }
    const teto = Math.max(cap - caixa, 0);
    if (minimo !== null && minimo > teto) {
      minimo_cortado = minimo;
      avisos.push('o mínimo de ' + minimo + ' peças passa da casa menos uma caixa: fica em ' + teto);
      minimo = teto;
    }
  }

  /* o ALVO: a fatia da área pela raiz quadrada, em caixas inteiras; pelo menos o mínimo + 1 caixa; a capacidade é a trava */
  let alvo = null;
  if (!positivo(x.volumeArea)) avisos.push('sem o volume da área de picking: sem alvo');
  else if (!positivo(x.volume_peca_cm3)) avisos.push('sem o volume da peça: sem alvo');
  else if (!positivo(x.parte)) avisos.push('sem o fluxo do produto: sem alvo');
  else {
    alvo = Math.max(Math.round((x.volumeArea * x.parte) / x.volume_peca_cm3 / caixa), 1) * caixa;
    if (minimo !== null && alvo < minimo + caixa) alvo = (Math.ceil(minimo / caixa) + 1) * caixa;
    if (cap !== null) alvo = Math.min(alvo, Math.floor(cap / caixa) * caixa);
  }
  return {
    caixa, alvo, alvo_caixas: alvo === null ? null : alvo / caixa, minimo, maximo: cap,
    cobre_dias: alvo !== null && positivo(x.pecas_dia) ? Math.round((alvo / x.pecas_dia) * 10) / 10 : null,
    pequena_demais, minimo_cortado, avisos,
  };
}

module.exports = { DIAS_MINIMO, COM_CASA, partes, tamanho };
