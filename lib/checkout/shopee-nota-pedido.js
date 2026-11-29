'use strict';
/* lib/checkout/shopee-nota-pedido.js — 29/11

   "OK" NAS OBSERVAÇÕES DO PEDIDO NA SHOPEE. Irmã de lib/checkout/ml-nota-venda: depois de tratar a nota de uma venda
   cancelada pelo checkout, o dono quer o "OK - … - via Checkout Offline" também na Shopee.

   O token da Shopee NÃO mora aqui: o dono é o serviço da Shopee (repo ambtotal-shopee-nf-sync-x-bling, multi-loja), e a
   escrita passa pela rota interna dele — POST <url>/<loja>/interno/nota-pedido { sn, nota }, chave no header
   x-internal-key. É ele que lê a nota atual, mantém a do vendedor e põe o OK no fim (o set_note da Shopee substitui).

   anotar({ url, chave, loja, sn, texto, fetch? }) → NUNCA rejeita, a chave nunca aparece no retorno:
     { ok: true, anotadas: 0|1, ja_tinha: 0|1 }
     { ok: false, etapa, erro }   etapa: sem_peca | sem_numero | sem_texto | servico_sem_rota | servico_<http> | <a do serviço> | erro */

async function anotar(o) {
  o = o || {};
  try {
    const url = String(o.url || '').replace(/\/+$/, ''), chave = String(o.chave || '').trim(), loja = String(o.loja || '').trim();
    if (!/^https:\/\/[^\s/?#]+$/.test(url) || !chave || !/^[a-z0-9_-]{2,30}$/.test(loja)) return { ok: false, etapa: 'sem_peca', erro: 'esta empresa não tem o serviço da Shopee configurado' };
    const sn = String(o.sn == null ? '' : o.sn).trim().toUpperCase();
    if (!/^[A-Z0-9]{10,20}$/.test(sn)) return { ok: false, etapa: 'sem_numero', erro: 'o pedido está sem o número da venda na Shopee' };
    const texto = String(o.texto == null ? '' : o.texto).replace(/\s+/g, ' ').trim();
    if (!texto || texto.length > 200) return { ok: false, etapa: 'sem_texto', erro: 'nota vazia ou comprida demais' };
    const busca = o.fetch || require('node-fetch');
    let r = null;
    try { r = await busca(url + '/' + loja + '/interno/nota-pedido', { method: 'POST', timeout: 30000, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'x-internal-key': chave }, body: JSON.stringify({ sn, nota: texto }) }); }
    catch (e) { return { ok: false, etapa: 'servico_0', erro: 'o serviço da Shopee não respondeu' }; }
    if (!r) return { ok: false, etapa: 'servico_0', erro: 'o serviço da Shopee não respondeu' };
    /* rota ainda não publicada no serviço da Shopee (o Express responde 404 com HTML) */
    if (r.status === 404) return { ok: false, etapa: 'servico_sem_rota', erro: 'o serviço da Shopee ainda não tem a rota das observações' };
    let d = null; try { d = await r.json(); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return { ok: false, etapa: 'servico_' + (r.status || 0), erro: 'o serviço da Shopee respondeu ' + (r.status || 0) };
    if (d.ok === true) return { ok: true, anotadas: d.anotada === true ? 1 : 0, ja_tinha: d.ja_tinha === true ? 1 : 0 };
    const tira = (t) => String(t == null ? '' : t).split(chave).join('[chave]').slice(0, 200);
    return { ok: false, etapa: /^[a-z_]{2,30}$/.test(String(d.etapa || '')) ? d.etapa : 'servico_' + (r.status || 0), erro: tira(d.erro || ('o serviço da Shopee respondeu ' + r.status)) };
  } catch (e) { return { ok: false, etapa: 'erro', erro: 'não consegui anotar na Shopee' }; }
}

module.exports = { anotar };
