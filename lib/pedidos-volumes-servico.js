'use strict';
/* lib/pedidos-volumes-servico.js — 22/12/2026 — AS CAIXAS DOS PEDIDOS, PROS SERVIÇOS IRMÃOS (a Expedição).
   O porquê e o registro: lib/pedidos-volumes.js. A Expedição pede uma foto por volume, e pergunta aqui quais pedidos têm mais
   caixas do que o Bling diz (o produto em mais de um volume).

     GET /servico/pedidos-volumes?conta=girassol
     Auth: a chave DEDICADA dos serviços irmãos, a mesma do porteiro do Bling (BLING_RITMO_KEY), SÓ pelo header x-ritmo-key —
     a Expedição já tem; a ADMIN_KEY não serve aqui e nenhuma credencial vai na URL (?k= leva 400). Sem a env: 503 (desligada).
     → 200 { ok: true, conta, pedidos: { "<id do pedido no Bling>": <caixas> } }   (só do registro, sem o Bling)
     → 409 { ok: false, nao_sei: true, erro }   (o registro ilegível: "não sei" nunca vira "nenhum pedido")
     → 400 conta desconhecida · 404 chave errada (como o porteiro) · 405 outro método

   Só LEITURA: o id do pedido e um número de caixas. Nenhum dado pessoal, nenhuma credencial. */
const PED = require('./pedidos-volumes');

const CAMINHO = '/servico/pedidos-volumes';

/* a pasta do cache da empresa (onde mora o registro): a mesma do checkout dela */
function pastaDaConta(conta, deps) {
  const canonica = ((deps && deps.contaCanonica) || require('../bling-ritmo')._interno.contaCanonica)(conta);
  if (!canonica) return null;
  if (deps && deps.pastaDe) return { conta: canonica, dir: deps.pastaDe(canonica) };
  const cfg = require('./checkout/config-empresa').configCheckout(canonica);
  return { conta: canonica, dir: require('../' + cfg.modulo + '/base').CACHE_DIR };
}

function tratar(req, res, urlObj, json, deps) {
  if (urlObj.pathname !== CAMINHO) return false;
  if (urlObj.searchParams.get('k')) { json(res, 400, { ok: false, erro: 'credencial na URL não é aceita nesta rota — use o header x-ritmo-key' }); return true; }
  const CHAVE = process.env.BLING_RITMO_KEY || '';
  if (!CHAVE) { json(res, 503, { ok: false, erro: 'rota desligada — falta a chave dos serviços (BLING_RITMO_KEY) neste serviço' }); return true; }
  if (req.headers['x-ritmo-key'] !== CHAVE) { json(res, 404, { error: 'not found', path: CAMINHO }); return true; }
  if (req.method !== 'GET') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
  let onde = null;
  try { onde = pastaDaConta(urlObj.searchParams.get('conta'), deps); } catch (e) { onde = null; }
  if (!onde || !onde.dir) { json(res, 400, { ok: false, erro: 'conta desconhecida' }); return true; }
  const reg = PED.ler(onde.dir);
  if (!reg.ok) { json(res, 409, { ok: false, erro: reg.erro, nao_sei: true }); return true; }
  const pedidos = {};
  for (const id of Object.keys(reg.pedidos)) pedidos[id] = reg.pedidos[id].caixas;
  json(res, 200, { ok: true, conta: onde.conta, pedidos });
  return true;
}

module.exports = { tratar, CAMINHO };
