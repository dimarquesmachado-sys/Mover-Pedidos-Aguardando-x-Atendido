'use strict';
/* lib/ml-atacado-recomendado.js — O ATACADO QUE O MERCADO LIVRE RECOMENDA PRA CADA ANÚNCIO (27/12/2026).

   O dono: "O Atacado é orientado pelo MLivre pra preencher, ajuda na exposição do anúncio. O ideal seria todos anúncios terem o atacado recomendado preenchido." Na AMBTotal, naquele dia: 43 de 54 com
   atacado, 25 deles com prejuízo — e nesses o desconto cadastrado ia de 14% a 39%. Antes de preencher, saber o que o ML recomenda e quanto sobra ali.
     POST /prices-per-quantity/v1/recommendations { item_id, range_item_quantities, price: { standard_amount, currency } }
          → recommendations[]: quantity, amount, discount.percentage (developers.mercadolivre.com.br/pt_br/pxq-porcentaje-b2b; lida pela busca em 27/12: a página não abre daqui)
   Na 1ª leitura de verdade (27/12, 23:08) o preço foi solto, fora do `price`, e o ML recusou todas: "the field 'price.standard_amount' must be greater than 0".
   É POST porque leva a pergunta no corpo: é uma CONSULTA, não grava nada no anúncio. Este arquivo só chama esse endereço, e nenhum outro com POST.
   A documentação também diz que o desconto cadastrado tem que ser MAIOR OU IGUAL ao recomendado: se o recomendado dá prejuízo, não há desconto menor que o ML aceite — a saída é o preço, ou ficar sem.
   A porcentagem vale sobre o preço de hoje (com a promoção); a pergunta vai com o preço cheio. O lucro de cada faixa: lib/ml-anuncios-margem › faixasDeAtacado.
   30/12: um 502 num anúncio só parava tudo. O que é queda do ML (5xx, sem resposta) agora conta como não lido e segue; a SEGUIDOS vezes seguidas, para (quem insiste em cada um: lib/ml-insiste).
   01/01/2027, o dono, com a página do anúncio aberta: "se eu tiro, mas volto pro anúncio, ele já dá outras opções de valores". A lâmpada de R$ 22,90 respondia 204 pras nossas 2, 5 e 10, e na tela o ML oferecia
   4, 5, 10, 15 e 20 (4 ou mais a R$ 19,51). A quantidade é opcional na pergunta ("si se omite, utiliza rangos estándar", na mesma página da documentação): com 204, pergunta de novo sem dizer quantidade.
   No mesmo dia, 17:14, a 1ª leitura com isso: 14 anúncios seguiram sem nada, a lâmpada entre eles. Agora a 2ª pergunta leva as quantidades da tela do ML, escritas, e a 3ª vai sem quantidade. Vazia = 204 ou a lista sem nada.
   Parou no meio: vale o que foi lido, e `recomendado_erro` diz. O anúncio que o ML não respondeu não é "sem recomendação": é contado em `recomendado_nao_lidos`, com o motivo do ML. */
const { transporteML } = require('./ads-coleta'), { comPrazo } = require('./checkout/com-prazo');
const URL_CONSULTA = 'https://api.mercadolibre.com/prices-per-quantity/v1/recommendations', QUANTIDADES = [2, 5, 10], DA_TELA = [4, 5, 10, 15, 20], TETO = 800, PAUSA_MS = 400, PRAZO_MS = 20000, SEGUIDOS = 3;
const cent = (v) => Math.round(v * 100) / 100, num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const daConta = (st) => st == null || [401, 403, 429].includes(st) || st >= 500;

/** As faixas recomendadas → [{ min, preco, pct }], a de menor quantidade primeiro. hoje: o preço de 1 unidade agora; cheio: o que foi na pergunta */
function faixasDe(corpo, hoje, cheio) {
  const porMin = new Map(), l = [];
  for (const x of Array.isArray(corpo && corpo.recommendations) ? corpo.recommendations : []) {
    const min = x && x.quantity, valor = num(x && x.amount), pct = num(x && x.discount && x.discount.percentage) || (valor && valor < cheio ? (1 - valor / cheio) * 100 : null);
    if (!Number.isInteger(min) || min < 2 || !(pct > 0) || porMin.has(min)) continue;
    porMin.set(min, pct);
  }
  /* pra cima, na 2ª casa: o ML recusa desconto menor que o recomendado, nem que seja por um milésimo. E a quantidade maior tem que ter desconto maior: empatou no arredondamento, sobe um centésimo (Codex #2236) */
  for (const [min, pct] of [...porMin].sort((a, b) => a[0] - b[0])) {
    const antes = l.length ? l[l.length - 1].pct : 0, sobe = Math.max(Math.ceil(pct * 100 - 1e-6), Math.round(antes * 100) + 1) / 100, preco = cent(hoje * (1 - sobe / 100)); if (preco > 0 && preco < hoje) l.push({ min, preco, pct: sobe });
  }
  return l.slice(0, 5);   /* o máximo que o ML aceita cadastrar */
}

const umaPergunta = (o, token, id, cheio, quantidades) => comPrazo(o.prazoMs || PRAZO_MS, async (sinal) => {
  const r = await o.fetch(URL_CONSULTA, { method: 'POST', signal: sinal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ item_id: id }, quantidades && { range_item_quantities: quantidades }, { price: { standard_amount: cheio, currency: 'BRL' } })) });
  let corpo = null; try { corpo = await r.json(); } catch (e) { corpo = null; } return { status: r.status, corpo };
}, () => ({ status: null, corpo: null }));
const vazia = (r) => r.status === 204 || (r.status === 200 && !!r.corpo && Array.isArray(r.corpo.recommendations) && !r.corpo.recommendations.length);
/** A consulta de UM anúncio → { status | null, corpo }. Nas nossas quantidades ele não recomenda nada: nas que a tela dele mostra, e depois nas que ele escolher. Nada nas três: 204. o: { fetch, prazoMs?, antesDeRepetir? (o ritmo e a conta de quem lê muitos) } */
async function perguntar(o, token, id, cheio) {
  for (const q of [QUANTIDADES, DA_TELA, null]) {
    if (q !== QUANTIDADES && o.antesDeRepetir) await o.antesDeRepetir();
    const r = await umaPergunta(o, token, id, cheio, q); if (!vazia(r)) return r;
  }
  return { status: 204, corpo: null };
}
const cheioDe = (a) => (a.preco_cheio > a.preco ? a.preco_cheio : a.preco);

/** o: { foto, gravar(), garantirTokenML, fetch, dorme?, pausaMs?, prazoMs? } → quantas chamadas fez. Não lança. Grava foto.recomendado = { ITEM: [{ min, preco, pct }] } (o ML não recomenda nada: []) */
async function completar(o) {
  const { umaTarifa } = require('./ml-tarifas-do-preco-novo'), { foto } = o, dorme = typeof o.dorme === 'function' ? o.dorme : (ms) => new Promise((r) => setTimeout(r, ms)), pausa = typeof o.pausaMs === 'number' ? o.pausaMs : PAUSA_MS;
  /* a rede que caiu é "não respondeu", como o prazo que acabou: conta na mesma régua (Codex #2597) */
  const rede = async (url, op) => { try { return await o.fetch(url, op); } catch (e) { return { status: null, json: async () => null }; } };
  const get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: rede, dorme: o.dorme, pausaMs: o.pausaMs }); let n = 0, token = null, seguidos = 0, quedas = 0;
  const conta = () => { if (++n > TETO) throw new Error('passou de ' + TETO + ' consultas do atacado recomendado'); };
  const pergunta = async (a, cheio) => {
    conta(); if (n > 1) await dorme(pausa); if (!token) token = await o.garantirTokenML(); if (!token || typeof token !== 'string') throw new Error('sem o acesso ao Mercado Livre');
    return perguntar({ fetch: rede, prazoMs: o.prazoMs, antesDeRepetir: async () => { conta(); await dorme(pausa); } }, token, a.id, cheio);
  };
  const caiu = (st) => st == null || st >= 500, segue = (motivo) => { if (++quedas >= SEGUIDOS) return false; foto.recomendado_nao_lidos++; if (!foto.recomendado_motivo) foto.recomendado_motivo = motivo; return true; };
  foto.recomendado = {}; foto.recomendado_nao_lidos = 0; foto.recomendado_motivo = null;
  try {
    for (const a of foto.anuncios) {
      if (!(a.preco > 0)) continue;
      const cheio = cheioDe(a), r = await pergunta(a, cheio);
      if (caiu(r.status) && segue(r.status == null ? 'ele não respondeu' : 'ele respondeu ' + r.status)) continue;
      if (r.status === 204) { foto.recomendado[a.id] = []; quedas = 0; continue; }   /* nada nas três perguntas = o ML não recomenda nada */
      if (daConta(r.status)) throw new Error('o ML respondeu ' + (r.status == null ? 'nada' : r.status));
      /* recomendação que veio e não deu pra entender não é "o ML não recomenda nada" */
      const l = faixasDe(r.corpo, a.preco, cheio), veio = r.corpo && r.corpo.recommendations, estranha = r.status === 200 && !l.length;
      if (r.status !== 200 || !r.corpo || typeof r.corpo !== 'object' || estranha) {
        quedas = 0; foto.recomendado_nao_lidos++; if (!foto.recomendado_motivo) foto.recomendado_motivo = (r.status + ' ' + (estranha ? 'veio num formato que eu não conheço' + (r.corpo && typeof r.corpo === 'object' ? ': ' + Object.keys(Array.isArray(veio) && veio[0] ? veio[0] : r.corpo).join(', ') : '') : String((r.corpo && (r.corpo.message || r.corpo.error)) || ''))).trim().slice(0, 160);
        if (++seguidos >= SEGUIDOS && !Object.keys(foto.recomendado).length) throw new Error('o ML recusou as ' + SEGUIDOS + ' primeiras perguntas (' + foto.recomendado_motivo + ')');   /* a pergunta está errada: não insistir em todos */
        continue;
      }
      /* sem a tarifa da faixa não há conta: este fica como não lido, e os outros seguem. Sem acesso ou no limite, para */
      try { for (const f of l) await umaTarifa({ get, foto, a, preco: f.preco, conta }); } catch (e) { if (!e.tarifa || [401, 403, 429].includes(e.status) || !segue(e.message)) throw e; continue; }
      foto.recomendado[a.id] = l; quedas = 0;   /* só zera quem veio inteiro: a tarifa que cai em todos também para */
    }
  } catch (e) { foto.recomendado_erro = String((e && e.message) || e).slice(0, 240); }
  o.gravar(); return n;
}
module.exports = { completar, faixasDe, perguntar, cheioDe, QUANTIDADES, DA_TELA, URL_CONSULTA, TETO };
