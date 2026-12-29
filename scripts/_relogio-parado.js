'use strict';
/* 29/12/2026 — O TESTE COM O DIA DELE. Teste que monta uma cena com data escrita ("a leitura dos anúncios é de 26/12") e passa pelo código que olha o relógio de
   verdade vence sozinho: em 29/12, três dias depois, o das promoções do Mercado Livre ficou vermelho em todo PR sem ninguém ter mexido nele.
   `require('./_relogio-parado').em('2026-12-26T10:00:00-03:00')`, ANTES dos outros require (menos o `_relogio-que-adianta`, que é sempre o primeiro): neste processo, "agora" passa a ser esse instante, e segue andando
   dali (as esperas e os prazos continuam valendo). Data com argumento (`new Date(x)`, `Date.parse`) não muda. */
const Real = Date;
function em(quando) {
  const alvo = Real.parse(quando); if (!Number.isFinite(alvo)) throw new Error('relógio parado: data inválida — ' + quando);
  const desvio = alvo - Real.now();
  class DataDoTeste extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + desvio); }
    static now() { return Real.now() + desvio; }
  }
  /* Date() sem o new devolve o texto do instante, como o de verdade */
  global.Date = new Proxy(DataDoTeste, { apply: () => new DataDoTeste().toString() });
  return alvo;
}
module.exports = { em };
