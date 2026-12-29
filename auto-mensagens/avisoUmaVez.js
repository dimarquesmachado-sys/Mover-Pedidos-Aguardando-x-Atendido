'use strict';

/**
 * avisoUmaVez.js — manda um aviso ao cliente UMA vez (28/12/2026, auditoria do Codex, ficha A179).
 *
 * O caso: o Mercado Livre aceitava o aviso da escada, o banco falhava ao gravar "avisei", e meia hora depois o cliente
 * recebia o mesmo aviso de novo. E, quando o ML demorava a responder o primeiro envio, saia o segundo pelo outro
 * caminho, com o primeiro ja entregue.
 *
 * A prova de que saiu e a CONVERSA, nao o banco: antes de mandar, le se o aviso ja esta la; a resposta que se perdeu
 * (rede, 5xx) nao vira segundo envio — le de novo, e na duvida deixa pra proxima rodada, que comeca lendo.
 */
const { getUserId } = require('./mlTokenManager');

const ASSINATURA = 40;   // o comeco do texto, igual em qualquer versao do mesmo aviso (o fim muda com o estoque)
const ESPERA_CONVERSA_MS = Number(process.env.LIXAS_AVISO_ESPERA_MS || 3000);

/** A data de verdade da mensagem vem em message_date (a mesma leitura do lerRespostas). 0 = sem data. */
function quandoFoi(m) {
  const md = (m && m.message_date) || {};
  const t = new Date(md.received || md.created || md.available || md.notified || (m && (m.date_created || m.date || m.created_at)) || NaN).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** O aviso ja esta na conversa, mandado PELA LOJA depois de `desde`? true | false | null = nao deu pra saber. O cliente
 *  pode copiar o nosso texto na resposta dele: isso nao prova que o proximo aviso saiu (Codex, no PR #2423). */
async function jaMandou({ ml, packId, orderId, assinatura, desde = 0 }) {
  const loja = String(getUserId() || '');
  if (!loja) return null;
  let conv = null;
  try { conv = await ml.consultarConversa({ packId, orderId }); } catch (_) { /* null, abaixo */ }
  if (!conv || !conv.ok || !Array.isArray(conv.messages)) return null;
  return conv.messages.some(m => {
    const t = quandoFoi(m);
    return String(m.from?.user_id || m.from_user_id || '') === loja && String(m.text || m.message || '').startsWith(assinatura) && (!t || t > desde);
  });
}

/**
 * @param {string} assinatura  o comeco que so ESTE aviso tem (sem ele: os primeiros 40 caracteres do texto)
 * @param {number} desde       ms — so conta o que saiu depois disso (o aviso anterior do mesmo tipo)
 * @param {boolean} naDuvidaManda  nao leu a conversa antes: manda assim mesmo (pro aviso que so tem uma chance)
 * → { ok: true, jaEstava? } | { ok: false, incerto?, erro }
 */
async function mandarUmaVez({ ml, packId, orderId, texto, assinatura, desde = 0, naDuvidaManda = false }) {
  const ler = () => jaMandou({ ml, packId, orderId, assinatura: assinatura || String(texto).slice(0, ASSINATURA), desde });
  const antes = await ler();
  if (antes) return { ok: true, jaEstava: true };
  if (antes === null && !naDuvidaManda) return { ok: false, erro: 'nao li a conversa pra saber se o aviso ja saiu' };

  let buyerId = null;
  try { const od = await ml.getOrderDetalhe(orderId); buyerId = od && od.buyer ? od.buyer.id : null; } catch (_) { /* vai pelo outro caminho */ }
  const caminhos = [...(buyerId ? ['enviarMensagemDireta'] : []), 'enviarMensagem'];
  let erro = 'nao enviado';
  for (const como of caminhos) {
    let r = null, perdeu = false;
    try { r = await ml[como]({ packId, orderId, buyerId, texto }); } catch (e) { perdeu = true; erro = e.message; }
    if (r && r.ok) return { ok: true };
    if (r) { erro = `${r.status || ''} ${r.erro || ''}`.trim(); perdeu = Number(r.status) >= 500 || Number(r.status) === 408; }
    if (!perdeu) continue;   // recusa de verdade: nada saiu, tenta o outro caminho
    await new Promise(ok => setTimeout(ok, ESPERA_CONVERSA_MS));
    return (await ler()) ? { ok: true } : { ok: false, incerto: true, erro };
  }
  return { ok: false, erro };
}

module.exports = { mandarUmaVez, jaMandou };
