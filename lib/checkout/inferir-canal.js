'use strict';

/* 19/10 — de que marketplace é um pedido, pelo NÚMERO DO PEDIDO NA LOJA (numero_loja). Mesma regra que a AMB e a Girassol
   usam na venda do dia (era uma função solta em cada checkout); nasce aqui pra GOOD não ganhar mais uma cópia.
     com hífen → amazon · com letra → shopee · 200… → ml · 585… → tiktok · 15… → magalu · resto → outro */
function inferirCanal(nl) {
  const s = String(nl || '');
  if (!s) return 'outro';
  if (s.indexOf('-') >= 0) return 'amazon';
  if (/[a-z]/i.test(s)) return 'shopee';
  if (/^200/.test(s)) return 'ml';
  if (/^585/.test(s)) return 'tiktok';
  if (/^15/.test(s)) return 'magalu';
  return 'outro';
}

/* ═══ 22/12/2026 (auditoria do Codex de 12/2026, A043): "O canal inferido pode prevalecer sobre a identificação oficial recebida
   depois". Sem a loja na listagem, o número com hífen virava Amazon; quando o detalhe chegava com a loja OFICIAL (o mapa de
   lojas do Bling da empresa), a correção só rodava se o canal estivesse vazio ou "outro" — a venda ficava no canal errado, e
   com ela a tarifa e o custo.
   Agora o registro guarda DE ONDE veio o canal (`canal_fonte`: 'loja' = o mapa oficial · 'inferido' = o formato do número) e o
   oficial, quando responde, SEMPRE substitui. Trocando de canal, o que as fases do canal antigo gravaram sai do registro
   (CAMPOS_DO_CANAL) — as fases do canal certo refazem. O canal que não veio do mapa segue como estava (ou é inferido, se
   faltava).
   definirCanal(v, oficial, numeroLoja, inferir?) → muda `v`; devolve true se o canal TROCOU. ═══ */
const CAMPOS_DO_CANAL = ['tarifa_ml', 'ml_real', 'ml_pack', 'ml_order', 'logistica_ml', 'frete_ml', 'credito_ml', 'credito_fonte',
  'tarifa_shopee_v2', 'frete_vendedor_shopee', 'escrow_final', 'escrow_sobra', 'ads_escrow', 'frete_recebido',
  'mag_fin', 'mag_frete_fonte', 'mag_frete_copart', 'mag_refund', 'renda_canal'];
function definirCanal(v, oficial, numeroLoja, inferir) {
  if (!v || typeof v !== 'object') return false;
  if (oficial) {
    const trocou = !!v.marketplace && v.marketplace !== 'outro' && v.marketplace !== oficial;
    if (trocou) for (const c of CAMPOS_DO_CANAL) delete v[c];
    v.marketplace = oficial; v.canal_fonte = 'loja';
    return trocou;
  }
  if (!v.marketplace || v.marketplace === 'outro') { v.marketplace = (typeof inferir === 'function' ? inferir : inferirCanal)(numeroLoja); v.canal_fonte = 'inferido'; }
  return false;
}

module.exports = { inferirCanal, definirCanal, CAMPOS_DO_CANAL };
