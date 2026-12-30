'use strict';
/* lib/ml-tarifas-do-preco-novo.js — A TARIFA DO MERCADO LIVRE NO PREÇO QUE O AGENTE VAI PROPOR (27/12/2026).

   O dono, vendo o Vendedor Piloto mandar subir de R$ 79,90 pra R$ 84,90 um kit que sobrava mais a R$ 78,90: "erro infantil elementar básico … as regras, tarifas, frete, valores,
   tem q ser consultada no centavo". Até ali a tarifa do preço novo era a porcentagem da de hoje, e do outro lado dos R$ 79 não se sabia nenhuma.
   A regra do frete não mora aqui: é a tabela oficial (lib/ml-custo-envios). Aqui só se PERGUNTA ao ML (GET listing_prices, a mesma consulta da leitura dos anúncios) e guarda na foto do dia:
     1. o outro lado dos R$ 79 (R$ 78,90 ou R$ 79,90), pro anúncio que está perto dele: é o que deixa comparar os dois lados;
     2. o preço exato de cada proposta (e o de cada promoção em que o anúncio está pra entrar: `conferir`, do Vendedor Piloto), na logística do anúncio e no Flex. Se a tarifa lida muda a proposta, o preço novo é perguntado também, até RODADAS vezes.
   O preço proposto que ficou sem leitura é dito na proposta. Parou no meio: vale o que foi lido, e `tarifas_erro` diz. */
const { transporteML } = require('./ads-coleta'), MLM = require('./ml-margem-no-preco');
const API = 'https://api.mercadolibre.com', TETO = 150, RODADAS = 4, ALCANCE = 1.5;

/** A tarifa de um anúncio num preço, na logística dele e no Flex; a que a foto já tem não se pergunta de novo → quantas leu. `conta()` é chamada antes de cada consulta, e pode lançar */
async function umaTarifa({ get, foto, a, preco, conta }) {
  const L = require('./ml-anuncios-leitura'); let novas = 0;
  for (const logistica of a.flex === true && a.logistica !== 'self_service' ? [a.logistica, 'self_service'] : [a.logistica]) {
    const b = Object.assign({}, a, { preco }), k = L.chaveTarifa(b, logistica), q = MLM.consultaDaTarifa({ site: foto.site, categoria: a.categoria, tipo: a.tipo, preco, logistica }); if (!q || k in foto.tarifas) continue;
    conta();
    const r = await get({ metodo: 'GET', url: API + q.caminho + '?' + q.consulta }); if (r.status !== 200) throw Object.assign(new Error('a tarifa respondeu ' + (r.status == null ? 'sem resposta' : r.status)), { tarifa: true, status: r.status });
    foto.tarifas[k] = L.tarifaDe(r.body, a.tipo); novas++;
  }
  return novas;
}

/** o: { foto, propostas() → [{ anuncio, para }], gravar(), garantirTokenML, fetch, dorme?, pausaMs? } → quantas chamadas fez. Não lança. */
async function completar(o) {
  const L = require('./ml-anuncios-leitura'), { foto } = o, get = transporteML({ garantirTokenML: o.garantirTokenML, fetch: o.fetch, dorme: o.dorme, pausaMs: o.pausaMs }), porId = new Map(foto.anuncios.map((a) => [a.id, a])); let n = 0;
  const ler = (a, preco) => umaTarifa({ get, foto, a, preco, conta: () => { if (++n > TETO) throw new Error('passou de ' + TETO + ' consultas de tarifa'); } });
  try {
    for (const a of foto.anuncios) { if (!(a.preco > 0)) continue; const [baixo, alto] = L.BORDAS, outro = a.preco > baixo ? (a.preco <= baixo * ALCANCE ? baixo : null) : a.preco * ALCANCE >= alto ? alto : null; if (outro) await ler(a, outro); }
    for (let i = 0; i < RODADAS; i++) { o.gravar(); let novas = 0; for (const p of o.propostas()) { const a = porId.get(p.anuncio); if (a && p.para > 0) novas += await ler(a, p.para); } if (!novas) break; }
  } catch (e) { foto.tarifas_erro = String((e && e.message) || e).slice(0, 200); }
  o.gravar(); return n;
}
module.exports = { completar, umaTarifa, TETO, RODADAS };
