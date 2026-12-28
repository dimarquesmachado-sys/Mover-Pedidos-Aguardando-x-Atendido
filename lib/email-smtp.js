'use strict';
/* ═══ MANDAR E-MAIL PELA CONTA DA EMPRESA, UM LUGAR SÓ (27/12/2026) ═══

   O e-mail das TRÊS empresas parou junto: o último saiu em 25/12, e desde então a porta 465 de cada servidor "não atende" (Connection timeout). Parou o código da coleta, a etiqueta pra
   reimprimir e o aviso do WMS pro admin. Dois lugares montavam o envio cada um do seu jeito, um deles sem prazo nenhum (2 minutos parado).

     enviar(email, mensagem) → { porta }     email: { SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS }; mensagem: a do nodemailer, sem o `from`
       · primeiro vê qual porta ABRE, sem mandar nada: a configurada ou, se ela não abre, a outra das duas de envio com senha (465 ↔ 587, esta só com criptografia: `requireTLS`). A que
         abriu é lembrada. A mensagem vai UMA vez, por ela: o que der errado daí pra frente é erro, nunca outra tentativa (a biblioteca diz "não conectou" também quando a conexão cai
         depois de a mensagem ir, e o e-mail sairia duas vezes — Codex #2240)
       · nenhuma abriu: o erro leva `portas` (as tentadas) e `barrado_por`: 'hospedagem' (um servidor de fora, o do Gmail, atendeu daqui: o problema é do lado do e-mail da empresa) ou
         'servico' (nem ele atendeu: quem barra é onde o sistema roda). Só abre a conexão com o Gmail e fecha: não manda nada */
const net = require('net');
const PRAZOS = { dnsTimeout: 10000, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 };
const OUTRA = { 465: 587, 587: 465 }, ABRE_MS = 7000, DE_FORA = { host: 'smtp.gmail.com', port: 465, ms: 4000, vale_ms: 10 * 60000 };
const _boa = new Map();   /* servidor|porta configurada → a porta que abriu */
let _fora = null;   /* { em, atendeu } */

/* a porta abre? → null (abriu) ou o erro. Só conecta e fecha */
function tentaAbrir(host, port, ms) {
  return new Promise((ok) => { let fim = false; const s = net.connect({ host, port }), acaba = (e) => { if (fim) return; fim = true; clearTimeout(t); s.destroy(); ok(e); }, t = setTimeout(() => acaba(Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' })), ms); s.once('connect', () => acaba(null)); s.on('error', acaba); });
}
async function atendeDeFora(o) {
  const x = Object.assign({}, DE_FORA, o); if (_fora && Date.now() - _fora.em < x.vale_ms) return _fora.atendeu;
  const atendeu = !(await tentaAbrir(x.host, x.port, x.ms)); _fora = { em: Date.now(), atendeu }; return atendeu;
}

async function enviar(email, mensagem, opc) {
  const o = opc || {}, abrir = o.tentaAbrir || tentaAbrir, conf = Number(email.SMTP_PORT), chave = email.SMTP_HOST + '|' + conf, outra = OUTRA[conf];
  const portas = outra ? (_boa.get(chave) === outra ? [outra, conf] : [conf, outra]) : [conf]; let porta = null, erro = null;
  for (const p of portas) { const e = await abrir(email.SMTP_HOST, p, ABRE_MS); if (!e) { porta = p; break; } if (!erro || p === conf) erro = e; }
  if (porta == null) { _boa.delete(chave); throw Object.assign(erro, { portas, barrado_por: (await (o.atendeDeFora || atendeDeFora)()) ? 'hospedagem' : 'servico' }); }
  if (porta !== conf && _boa.get(chave) !== porta) console.log('[E-MAIL] a porta ' + conf + ' de ' + email.SMTP_HOST + ' não abre; vai pela ' + porta);
  _boa.set(chave, porta);
  const t = (o.nodemailer || require('nodemailer')).createTransport({ host: email.SMTP_HOST, port: porta, secure: porta === 465, ...(porta === 587 ? { requireTLS: true } : {}), auth: { user: email.EMAIL_USER, pass: email.EMAIL_PASS }, ...PRAZOS });
  try { await t.sendMail(Object.assign({ from: email.EMAIL_USER }, mensagem)); return { porta }; } finally { try { t.close(); } catch (e) { /* já fechada */ } }
}

/* do erro que `enviar` lança: as portas tentadas e quem está barrando, em português ('' = outro erro) */
const portasDe = (e, conf) => (e && Array.isArray(e.portas) && e.portas.length > 1 ? 'portas ' + e.portas.slice().sort((a, b) => a - b).join(' e ') : 'porta ' + conf);
const quemBarra = (e) => (!e || !e.barrado_por ? '' : e.barrado_por === 'hospedagem' ? 'Outro servidor de e-mail atendeu daqui: quem barra (ou está fora do ar) é a hospedagem deste' : 'Nenhum servidor de e-mail atende daqui: quem barra é onde o sistema roda (o Render)');
module.exports = { enviar, portasDe, quemBarra, tentaAbrir, atendeDeFora, PRAZOS, _limpar: () => { _boa.clear(); _fora = null; } };
