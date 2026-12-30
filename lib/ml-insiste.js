'use strict';
/* lib/ml-insiste.js — O MERCADO LIVRE CAIU POR UM INSTANTE: ESPERA E PERGUNTA DE NOVO (30/12/2026).

   Na madrugada de 30/12 UMA resposta 502 parou a leitura do atacado recomendado logo no começo, e as propostas de atacado da AMBTotal sumiram da tela o dia inteiro: 26 anúncios em "ainda não li".
   Um 502 é o servidor deles tropeçando, não uma resposta sobre o anúncio.

   insistir({ fetch, dorme?, teto? }) → um fetch igual ao de sempre, que no 500, 502, 503, 504 ou na queda da rede espera ESPERAS_MS e tenta de novo; depois devolve (ou lança) o que veio por último.
     teto   quantas esperas a leitura INTEIRA pode gastar: com o ML fora do ar de verdade, ela para logo em vez de se arrastar.
   Só pra CONSULTA: quem grava no Mercado Livre não repete sozinho, porque a 1ª pode ter valido. O 429 (pediu pra esperar) é outro assunto: lib/ml-espera-429. O prazo da chamada (o sinal) cobre as
   tentativas: esgotou, não há outra. */
const ESPERAS_MS = [1500, 4000], TETO = 12, CAIU = [500, 502, 503, 504];
function insistir(o) {
  const dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((r) => setTimeout(r, ms)), teto = typeof o.teto === 'number' ? o.teto : TETO; let gastas = 0;
  return async (url, op) => {
    const acabou = () => !!(op && op.signal && op.signal.aborted);
    for (let i = 0; ; i++) {
      let r = null, erro = null; try { r = await o.fetch(url, op); } catch (e) { erro = e || new Error('a rede caiu'); }
      if ((!erro && !CAIU.includes(r && r.status)) || i >= ESPERAS_MS.length || gastas >= teto || acabou()) { if (erro) throw erro; return r; }
      gastas++; await dorme(ESPERAS_MS[i]); if (acabou()) { if (erro) throw erro; return r; }
    }
  };
}
module.exports = { insistir, ESPERAS_MS, TETO };
