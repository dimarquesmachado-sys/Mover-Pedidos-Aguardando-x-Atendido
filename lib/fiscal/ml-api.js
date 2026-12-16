'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   CLIENTE DO MERCADO LIVRE (fiscal) — AMB e GOOD (13/09/2026).

   Passo 2.5 do plano multiloja, agora com AS TRÊS — o dono decidiu o critério:
   "uma tem, outra não; agora ambas têm". União, não interseção.

   O que entrou de cada lado:
     • `getShipmentRaw` era só da Girassol e passou a valer pras três;
     • `baixarXmlNFe` existia nas três, mas a Girassol não exportava;
     • o `status` do shipment já vinha nas três (a leitura anterior do diff
       desalinhado me fez dizer o contrário — conferido depois no código).

   Efeito colateral bom: o `fluxos.js` das três desestrutura `{ status, substatus }`,
   então a informação já era esperada em todas.
   ──────────────────────────────────────────────────────────────────────────── */

/* Codex #411 (P2): duas mensagens tinham 'AMB' FIXO no texto e passaram batido na extração —
   com a Girassol usando esta lib, uma NF dela sem XML reportaria como se fosse da AMB. Rótulo
   errado é pior que rótulo ausente: manda quem investiga olhar o CNPJ errado. A varredura
   abaixo (no teste) passou a exigir que TODA mensagem de erro daqui use o rótulo. */
function criarMlApi(cfg) {
  if (!cfg || !cfg.rotulo) throw new Error('lib/fiscal/ml-api: falta rotulo');
  const { rotulo } = cfg;

  const _fetchCru = require('node-fetch');
  /* 20/10: PRAZO nas consultas ao ML. Sem ele, uma conexão que nunca responde deixava a rodada do F1/F2 presa pra sempre — e
     a trava ("já em execução") pulava todas as rodadas seguintes até o servidor reiniciar (pedido com etiqueta liberada
     parado no AGUARDANDO). node-fetch 2: `timeout` cobre a conexão E o corpo. Quem já passa o próprio sinal (signal) segue
     com ele; ML_API_TIMEOUT_MS ajusta (padrão 20 s). */
  const fetchLeitura = (url, op) => {
    const o = Object.assign({}, op || {});
    if (!o.signal && o.timeout == null) o.timeout = Number(process.env.ML_API_TIMEOUT_MS || 20000);
    return _fetchCru(url, o);
  };
  /* o prazo vale pras leituras (getShipmentInfo/Substatus/Raw e, desde 15/12, baixar o XML). O POST do invoice_data tem prazo
     PRÓPRIO desde 15/12 (Codex A076), mas estourar o prazo não autoriza repetir — o ML pode ter aceito (Codex #722): o erro
     sai `ambiguo` e o F3 deixa a nota em dúvida (ver enviarNFeParaML). */
  const fetch = _fetchCru;

  const ML_API = 'https://api.mercadolibre.com';

  // Busca o shipment_id a partir do número do pedido ML
  /* 15/10 (Codex #699): `opts.signal` opcional (AbortController) — quem tem prazo pode CANCELAR a chamada
     pendurada em vez de deixá-la viva; sem opts, comportamento de sempre (F1/F3 não mudam) */
  async function getShipmentInfo(token, numeroPedidoLoja, opts) {
  const _sig = opts && opts.signal ? { signal: opts.signal } : {};
  const resp = await fetchLeitura(
    `${ML_API}/orders/${numeroPedidoLoja}`,
    Object.assign({ headers: { Authorization: `Bearer ${token}` } }, _sig)
  );
  // Caso PACK (venda multi-item / carrinho): o Bling grava o pack_id como
  // "número do pedido na loja", e /orders/{pack_id} responde 404 —
  // comportamento documentado do ML. Aí o shipment vem do /packs/{pack_id}
  // (todas as ordens do pack compartilham o mesmo shipment).
  if (resp.status === 404) {
    const packResp = await fetchLeitura(
      `${ML_API}/packs/${numeroPedidoLoja}`,
      Object.assign({ headers: { Authorization: `Bearer ${token}` } }, _sig)
    );
    /* 15/10 (Codex #699): token recusado NO PACK tem que aparecer como tal (401/403), não como o 404 do /orders —
       senão quem sabe renovar o token não fica sabendo */
    if (packResp.status === 401 || packResp.status === 403) {
      const txtP = await packResp.text().catch(() => '');
      throw new Error(`${rotulo} ML busca pack ${numeroPedidoLoja} erro ${packResp.status}: ${String(txtP).slice(0, 200)}`);
    }
    if (packResp.ok) {
      const pack = await packResp.json();
      const shipmentIdPack = pack?.shipment?.id;
      if (shipmentIdPack) {
        console.log(`[${rotulo} mlApi] ${numeroPedidoLoja} é PACK (carrinho) → shipment_id=${shipmentIdPack} via /packs`);
        return shipmentIdPack;
      }
      throw new Error(`${rotulo} ML: pack ${numeroPedidoLoja} sem shipment_id ainda (orders=${(pack?.orders || []).map(o => o.id).join(',') || '—'})`);
    }
    /* 15/12 (Codex A052): o pacote que respondeu 429/5xx (ou outra recusa) tem que aparecer como TAL — antes caía no 404
       da ordem logo abaixo, e quem lia "404" concluía que não havia envio. Só o 404 do pacote confirma o 404 da ordem. */
    if (packResp.status !== 404) {
      const txtP = await packResp.text().catch(() => '');
      throw new Error(`${rotulo} ML busca pack ${numeroPedidoLoja} erro ${packResp.status}: ${String(txtP).slice(0, 200)}`);
    }
  }

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`${rotulo} ML busca pedido ${numeroPedidoLoja} erro ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const data = await resp.json();
  const shipmentId = data?.shipping?.id;
  if (!shipmentId) throw new Error(`${rotulo} ML: pedido ${numeroPedidoLoja} sem shipment_id`);
  return shipmentId;
  }

  // Verifica substatus do shipment
  async function getShipmentSubstatus(token, shipmentId) {
  const resp = await fetchLeitura(
    `${ML_API}/shipments/${shipmentId}`,
    { headers: { Authorization: `Bearer ${token}`, 'x-format-new': 'true' } }
  );
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`${rotulo} ML shipment ${shipmentId} erro ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const data = await resp.json();
  return {
    status:    data?.status,
    substatus: data?.substatus
  };
  }

  /* 13/09 — UNIÃO, decisão do dono: "uma tem, outra não; agora ambas têm". Esta função
     existia só na Girassol e devolve o shipment CRU (com o status HTTP junto), que é o que
     salva quando o ML muda um campo e a leitura mastigada some com a informação. Portada
     pras três. */
  async function getShipmentRaw(token, shipmentId, opts) {
    const resp = await fetchLeitura(
      `${ML_API}/shipments/${shipmentId}`,
      Object.assign({ headers: { Authorization: `Bearer ${token}`, 'x-format-new': 'true' } }, opts && opts.signal ? { signal: opts.signal } : {})
    );
    const data = await resp.json().catch(() => ({}));
    return { httpStatus: resp.status, data };
  }

  // Baixa o XML da NF-e direto do link do Bling
  async function baixarXmlNFe(xmlUrl) {
  const resp = await fetchLeitura(xmlUrl);   /* 15/12 (Codex A076): baixar o XML é leitura — com prazo (conexão e corpo) */
  if (!resp.ok) throw new Error(`${rotulo}: Erro ao baixar XML da NF: ${resp.status}`);
  return await resp.text();
  }

  // Envia a NF-e para o ML via XML
  /* 15/12 (Codex #1348): `opts.podeEnviar()` (opcional) é conferido LOGO ANTES do POST — as leituras antes dele (o envio, o
     XML) levam tempo, e quem chamou pode ter desistido nesse meio (a rodada do F3 foi superada, o prazo da nota estourou).
     Devolveu false: nada é enviado e sai um erro `cancelado` (não ambíguo — o POST não aconteceu). */
  async function enviarNFeParaML(token, numeroPedidoLoja, nfDetalhe, opts) {
  const SITE_ID = 'MLB';
  // 1. Buscar shipment_id
  const shipmentId = await getShipmentInfo(token, numeroPedidoLoja);
  console.log(`[${rotulo} mlApi] Pedido ML ${numeroPedidoLoja} → shipment_id=${shipmentId}`);

  // 2. Verificar substatus
  const { status, substatus } = await getShipmentSubstatus(token, shipmentId);
  console.log(`[${rotulo} mlApi] Shipment ${shipmentId} → status=${status} substatus=${substatus}`);

  if (substatus !== 'invoice_pending') {
    // Anexa status/substatus ao erro para o F3 decidir se ainda vale re-checar.
    // Pedido em estado final (shipped/delivered/cancelled) nunca mais vai pedir
    // NF — com essa informação o F3 marca como resolvido já na 1ª passada, em
    // vez de re-checar 18x à toa (principal fonte de HTTP 429 na janela de 30d).
    throw Object.assign(
      new Error(`Shipment ${shipmentId} status=${status} substatus=${substatus} (não é invoice_pending) — NF não pode ser enviada agora`),
      { mlStatus: status, mlSubstatus: substatus }
    );
  }

  // 3. Baixar XML da NF-e
  if (!nfDetalhe.xml) throw new Error(`${rotulo} NF ${nfDetalhe.id} sem URL de XML`);
  console.log(`[${rotulo} mlApi] Baixando XML da NF...`);
  const xmlContent = await baixarXmlNFe(nfDetalhe.xml);

  // 4. Enviar XML para o ML
  console.log(`[${rotulo} mlApi] Enviando XML para shipment ${shipmentId}...`);
  /* 15/12 (Codex A076): o POST também tem PRAZO (ML_POST_TIMEOUT_MS, padrão 60 s) — sem ele uma conexão pendurada prendia o
     F3 até o deploy. O que NÃO muda (Codex #722): sem resposta não é "falhou, manda de novo" — o ML pode ter aceito. O erro sai
     marcado `ambiguo`: o F3 deixa ESTA nota em dúvida por algumas horas (as outras seguem) e a próxima tentativa começa
     relendo o envio — se o ML já tem a nota, ele não está mais em invoice_pending e nada é reenviado. */
  if (opts && typeof opts.podeEnviar === 'function' && !opts.podeEnviar()) {
    throw Object.assign(new Error(`${rotulo} ML envio NF shipment=${shipmentId}: cancelado antes do POST (quem pediu desistiu) — nada foi enviado`), { cancelado: true });
  }
  const _amb = (m) => Object.assign(new Error(`${rotulo} ML envio NF shipment=${shipmentId}: ${m} — ambíguo, o ML pode ter recebido a nota`), { ambiguo: true });
  let resp;
  try {
    resp = await fetch(
      `${ML_API}/shipments/${shipmentId}/invoice_data/?siteId=${SITE_ID}`,
      {
        method:  'POST',
        headers: {
          Authorization:  `Bearer ${token}`,
          'Content-Type': 'application/xml'
        },
        body: xmlContent,
        timeout: Number(process.env.ML_POST_TIMEOUT_MS || 60000)
      }
    );
  } catch (e) { throw _amb('sem resposta (' + String((e && (e.type || e.message)) || e).slice(0, 80) + ')'); }

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    /* 5xx também é ambíguo (o ML pode ter gravado e falhado depois); 4xx é recusa de verdade */
    if (resp.status >= 500) throw _amb('HTTP ' + resp.status);
    throw new Error(`${rotulo} ML envio NF shipment=${shipmentId} erro ${resp.status}: ${txt.slice(0, 300)}`);
  }

  const result = await resp.json().catch(() => ({}));
  console.log(`[${rotulo} mlApi] ✅ NF enviada para shipment ${shipmentId}:`, JSON.stringify(result));
  return result;
  }

  /* a união das três: getShipmentRaw veio da Girassol, baixarXmlNFe existia nas três mas
     a Girassol não exportava. Agora todas têm as quatro. */
  return { getShipmentInfo, getShipmentSubstatus, getShipmentRaw, enviarNFeParaML, baixarXmlNFe };

}

module.exports = { criarMlApi };
