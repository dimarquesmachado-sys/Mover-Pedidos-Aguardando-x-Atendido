'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O MERCADO LIVRE PEDIU PRA ESPERAR (HTTP 429): ESPERA E TENTA DE NOVO (29/12/2026).

   Toda madrugada a coleta das devoluções saía com erro nas três empresas ("11 devoluções com a leitura do detalhe falhando … HTTP
   429"): uma recusa por excesso de pedidos virava "não consegui ler", e a devolução ficava pra noite seguinte, que falhava igual.
   429 é fila cheia, não resposta: aqui a chamada espera e repete, e o ritmo das seguintes diminui sozinho.

   criar({ fetch?, dorme?, tetoMs? }) → { get(url, opcoes), esgotou(), esperas() }
     get      a resposta do fetch. No 429: espera o que o ML pediu (Retry-After) ou 2 s, 6 s e 15 s, até 3 novas tentativas; depois devolve o
              próprio 429 (quem chama trata como sempre tratou). Qualquer outra resposta, ou erro de rede, passa direto.
              `opcoes` pode ser função: o prazo (AbortSignal.timeout) nasce de novo em cada tentativa.
     tetoMs   quanto a rodada INTEIRA pode esperar (padrão 4 min): uma por rodada, nunca guardada entre elas.
     esgotou  o teto acabou com o ML ainda recusando: quem chama para, em vez de insistir.
   ───────────────────────────────────────────────────────────────────────────── */

const ESPERAS_MS = [2000, 6000, 15000];
const MAIOR_ESPERA_MS = 60000;                    /* o ML pediu mais que isso: não é caso de esperar aqui */
const RITMO_MS = [0, 400, 800, 1500];             /* a pausa antes de cada chamada, conforme quantas recusas já houve */
const TETO_MS = 4 * 60000;

function criar(o) {
  const x = o || {};
  const buscar = typeof x.fetch === 'function' ? x.fetch : (...a) => fetch(...a);
  const dorme = typeof x.dorme === 'function' ? x.dorme : (ms) => new Promise((r) => setTimeout(r, ms));
  const teto = Number(x.tetoMs) >= 0 && x.tetoMs != null ? Number(x.tetoMs) : TETO_MS;
  let gasto = 0, recusas = 0, acabou = false;
  const cabe = (ms) => gasto + ms <= teto;
  const esperar = async (ms) => { gasto += ms; await dorme(ms); };
  function pedida(r) {
    const v = r && r.headers && typeof r.headers.get === 'function' ? Number(r.headers.get('retry-after')) : NaN;
    return Number.isFinite(v) && v > 0 ? v * 1000 : null;
  }
  async function get(url, opcoes) {
    const ritmo = RITMO_MS[Math.min(recusas, RITMO_MS.length - 1)];
    if (ritmo && cabe(ritmo)) await esperar(ritmo);
    for (let n = 0; ; n++) {
      const r = await buscar(url, typeof opcoes === 'function' ? opcoes() : opcoes);
      if (!r || r.status !== 429) return r;
      recusas++;
      if (n >= ESPERAS_MS.length) return r;
      const ms = pedida(r) || ESPERAS_MS[n];
      if (ms > MAIOR_ESPERA_MS || !cabe(ms)) { acabou = true; return r; }
      await esperar(ms);
    }
  }
  return { get, esgotou: () => acabou, esperas: () => ({ recusas, ms: gasto }) };
}

module.exports = { criar, ESPERAS_MS, MAIOR_ESPERA_MS, RITMO_MS, TETO_MS };
