'use strict';
/* ============================================================================
   lib/checkout/galpao-aviso-admin.js — O E-MAIL DO WMS PRO ADMIN (22/12/2026)

   O dono, do 🚫 Remover do A guardar: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin. Pq nao é pra ele
   remover. Nf devolucao tem q ser guardada". O estoquista PEDE; o pedido vai por e-mail pro admin, que decide na tela.

   Pra onde vai (o dono, 22/12: "Faz todos ir pra magazine@magazinegirassol.com.br"): os avisos do WMS pro admin, de TODAS as
   empresas, vão pra esse endereço (DESTINO_PADRAO) — é o admin que recebe, não o estoque. A env <TAG>_EMAIL_ADMIN, se existir,
   vale na frente (uma empresa com outro admin). Quem envia: a conta da empresa (<TAG>_EMAIL_USER / _PASS, <TAG>_SMTP_HOST /
   _PORT — as mesmas do e-mail da etiqueta).

   avisar({ assunto, texto }) → { ok: true, via: 'enviado' } | { ok: false, via: 'sem_destino' | 'email_nao_configurado' |
   'falhou', erro } — nunca lança, e nunca devolve endereço, senha nem a resposta do servidor de e-mail (só o que falta, pelo
   nome da variável).
   ============================================================================ */
const PRAZO_MS = 15000;
const DESTINO_PADRAO = 'magazine@magazinegirassol.com.br';   /* o dono, 22/12: "Faz todos ir pra magazine@magazinegirassol.com.br" */

/* d: { tag, email: () => ({ SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS }), enviar?: (email) => async ({ to, subject, text }), destino?: () => string } */
function criar(d) {
  const tag = String((d && d.tag) || '').trim();
  if (!tag) throw new Error('galpao-aviso-admin: falta a tag da empresa');
  const destino = () => String(typeof d.destino === 'function' ? d.destino() || '' : process.env[tag + '_EMAIL_ADMIN'] || DESTINO_PADRAO).trim();
  const enviarCom = typeof d.enviar === 'function' ? d.enviar : (email) => require('./ml-codigo-coleta').enviarPorSmtp(email);
  async function avisar(o) {
    const para = destino();
    if (!para) return { ok: false, via: 'sem_destino', erro: 'falta o e-mail que recebe o aviso' };
    let email = null;
    try { email = typeof d.email === 'function' ? d.email() : null; } catch (e) { email = null; }
    if (!email || !email.SMTP_HOST || !email.EMAIL_USER || !email.EMAIL_PASS) {
      return { ok: false, via: 'email_nao_configurado', erro: 'a conta que envia não está configurada: faltam ' + tag + '_SMTP_HOST / ' + tag + '_EMAIL_USER / ' + tag + '_EMAIL_PASS no Render' };
    }
    let tm = null;
    try {
      const prazo = new Promise((_, nao) => { tm = setTimeout(() => nao(new Error('prazo')), Number.isFinite(d.prazoMs) ? d.prazoMs : PRAZO_MS); });
      await Promise.race([enviarCom(email)({ to: para, subject: String((o && o.assunto) || '').slice(0, 200), text: String((o && o.texto) || '').slice(0, 4000) }), prazo]);
      return { ok: true, via: 'enviado' };
    } catch (e) {
      return { ok: false, via: 'falhou', erro: 'o e-mail pro admin não saiu' };   /* (sem o texto do servidor de e-mail: pode trazer a conta) */
    } finally { clearTimeout(tm); }
  }
  return { avisar };
}

module.exports = { criar, PRAZO_MS, DESTINO_PADRAO };
