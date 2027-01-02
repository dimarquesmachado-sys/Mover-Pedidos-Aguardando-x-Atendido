'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   Utilidades comuns do checkout — código único das três empresas (14/09/2026).

   Passo 1 da Fase 3 da auditoria: os arquivos ainda ESPELHADOS viram import direto
   da lib. Este era um deles — triplicado, com diferença ZERO depois de normalizar
   a tag da empresa. O verificador segurava a divergência, mas segurar não é o mesmo
   que eliminar: as três cópias continuavam existindo e um conserto ainda precisava
   ser lembrado três vezes.

   O que entra por parâmetro: a TAG do log (GIRABKP, AMBBKP, GOODBKP), que é o que
   diz de qual empresa é a linha quando se lê o log do serviço.
   ──────────────────────────────────────────────────────────────────────────── */

/* 15/11 (norte C): o serviço de entrega do pedido é função PURA (não depende da empresa) — fica fora do `criar` pra quem não
   tem base (lib/checkout/backfill-rodar) usar a mesma; o `criar` continua devolvendo-a como sempre */
function servicoDoPedido(det) {
  if (!det) return '';
  const t = det.transporte || {};
  const vol = (t.volumes && t.volumes[0]) || {};
  return String(vol.servico || t.servico || '').trim();
}

/* 02/01/2027: o classificador fora da fábrica, pra venda do dia (lib/checkout/vendas-dia) usar o MESMO do checkout e do histórico. O porquê das palavras está lá embaixo, onde `criar` o usa */
function flexDaEmpresa(CACHE_DIR) {
  const empresa = String(CACHE_DIR || '').split('/').filter(Boolean).pop() || '';   // 'girassol' | 'good' | 'amb'
  const logisticaShopee = (process.env.SHOPEE_LOGISTICA_FLEX_EMPRESAS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean).includes(empresa.toLowerCase());
  const palavras = ['mercado envios flex', 'entrega local', 'vapt', 'entrega direta'].concat(logisticaShopee ? ['logistica shopee'] : []);
  return (servico) => { const s = String(servico || '').toLowerCase(); return palavras.some(k => s.includes(k)); };
}

function criar(cfg) {
  for (const n of ['tag', 'base']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/comum: falta ' + n);
  }
  const { tag } = cfg;
  //  amb-checkout-offline · módulo comum  (extraído do index.js — Lote 1)
  // ════════════════════════════════════════════════════════════════════════
  'use strict';
  const fs    = require('fs');
  const path  = require('path');
  const fetch = require('node-fetch');
  /* `base` é da PASTA da empresa (cada uma tem o seu) e por isso entra por injeção — o
     require relativo apontaria pra dentro da lib e quebrou no primeiro teste. */
  const base = cfg.base;
  const { BLING_BASE, CACHE_DIR, SIT_ATENDIDO, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, RETENCAO_DIAS, ETIQ_FORMATO, CRON_EXPR,
  MANIFEST_FILE, SKU_EAN_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESERVA_TTL_MS, KIT_CACHE_FILE, LOC_FILE, LOC_LOG_FILE, EAN_INDEX_FILE,
  ARQUIVO_DIR, ARQUIVO_DIAS, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, SCHEMA, LOJA_MKT, MKT_NOME,
  sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
  salvarSkuEan, lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = base;

  // Keywords que marcam um pedido como FLEX (seller/motoboy entrega). Comparação por trecho, minúsculo.
  // ⚠️ "logistica shopee" é AMBÍGUO entre empresas por causa da migração de rótulos do Bling:
  //   • Girassol (JÁ migrou): Entrega Direta chega como "Shopee Entrega Direta" (pega em 'entrega direta').
  //     "Logistica Shopee" na Girassol = PONTO DE COLETA (retirada pelo comprador) → NÃO é flex.
  //   • GOOD (AINDA NÃO migrou): Entrega Direta chega como "Logistica Shopee" → PRECISA da keyword.
  // Por isso 'logistica shopee' só entra nas empresas listadas na env SHOPEE_LOGISTICA_FLEX_EMPRESAS
  // (hoje: "good"). Arquivo idêntico nas duas empresas. Quando a GOOD migrar → apaga a env, zero código.
  const ehFlex = flexDaEmpresa(CACHE_DIR);

  function cronDeveriaTerRodado() {
  try {
    const horas = (CRON_EXPR.trim().split(/\s+/)[1] || '*');
    if (horas === '*') return true;
    const m = horas.match(/^(\d+)-(\d+)$/);
    if (!m) return true;                                 // formato inesperado → não bloqueia o check
    const ini = Number(m[1]), fim = Number(m[2]);
    const now = new Date(), h = now.getHours();
    if (h < ini || h > fim) return false;                // fora da janela → cron não roda
    if (h === ini && now.getMinutes() < 20) return false; // 1º slot do dia — dá folga até ini:20
    return true;
  } catch (e) { return true; }
  }

  function kitIncompletoNoCache(id) {
  const snap = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
  if (!snap || !Array.isArray(snap.itens)) return false;
  return snap.itens.some(it => it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.some(c => !c.sku));
  }

  function zplEscape(s) {
  return String(s == null ? '' : s).replace(/[\^~]/g, ' ').replace(/[\x00-\x1f]/g, '').trim();
  }

  function bannerVolumeZpl(vol, total, numero, cliente) {
  const c = zplEscape(cliente);
  return '^XA\n^CI28\n'
    + '^FO40,290^GB736,520,8^FS\n'
    + '^FO40,340^A0N,140,140^FB736,2,0,C^FDVOLUME ' + vol + '/' + total + '^FS\n'
    + '^FO40,650^A0N,50,50^FB736,1,0,C^FDPedido ' + zplEscape(numero) + '^FS\n'
    + (c ? '^FO40,720^A0N,40,40^FB736,1,0,C^FD' + c + '^FS\n' : '')
    + '^XZ\n';
  }

  return { servicoDoPedido, ehFlex, cronDeveriaTerRodado, kitIncompletoNoCache, zplEscape, bannerVolumeZpl };

}

module.exports = { criar, servicoDoPedido, flexDaEmpresa };
