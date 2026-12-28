'use strict';
/* ═══ MANDAR E-MAIL PELA CONTA DA EMPRESA, UM LUGAR SÓ (27/12/2026) ═══

   O e-mail das TRÊS empresas parou junto: o último saiu em 25/12, e desde então a porta 465 de cada servidor "não atende" (Connection timeout). Parou o código da coleta, a etiqueta pra
   reimprimir e o aviso do WMS pro admin. Dois lugares montavam o envio cada um do seu jeito, um deles sem prazo nenhum (2 minutos parado).

     enviar(email, mensagem) → { porta }     email: { SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS }; mensagem: a do nodemailer, sem o `from`
       · a porta configurada não abriu a conexão: tenta a outra das duas de envio com senha (465 ↔ 587, esta só com criptografia: `requireTLS`). A que atendeu é lembrada
       · nenhuma abriu: o erro leva `portas` (as tentadas) e `barrado_por`: 'hospedagem' (um servidor de fora, o do Gmail, atendeu daqui: o problema é do lado do e-mail da empresa) ou
         'servico' (nem ele atendeu: quem barra é onde o sistema roda). Só abre a conexão com o Gmail e fecha: não manda nada
       · senha ou endereço recusado, ou erro depois de conectar: o erro é o do servidor, sem tentar outra porta (a mensagem poderia sair duas vezes) */
const net = require('net');
const PRAZOS = { dnsTimeout: 10000, connectionTimeout: 10000, greetingTimeout: 12000, socketTimeout: 20000 };
const OUTRA = { 465: 587, 587: 465 }, DE_FORA = { host: 'smtp.gmail.com', port: 465, ms: 5000, vale_ms: 10 * 60000 };
const _boa = new Map();   /* servidor|porta configurada → a porta que atendeu */
let _fora = null;   /* { em, atendeu } */

/* a conexão nem abriu (nada foi enviado): dá pra tentar por outra porta */
const naoConectou = (e) => !!e && e.command === 'CONN' && !(Number(e.responseCode) > 0);

function atendeDeFora(o) {
  const x = Object.assign({}, DE_FORA, o), agora = Date.now(); if (_fora && agora - _fora.em < x.vale_ms) return Promise.resolve(_fora.atendeu);
  return new Promise((ok) => { let fim = false; const s = net.connect({ host: x.host, port: x.port }), acaba = (v) => { if (fim) return; fim = true; clearTimeout(t); s.destroy(); _fora = { em: Date.now(), atendeu: v }; ok(v); }, t = setTimeout(() => acaba(false), x.ms); s.once('connect', () => acaba(true)); s.once('error', () => acaba(false)); });
}

async function enviar(email, mensagem, opc) {
  const o = opc || {}, nodemailer = o.nodemailer || require('nodemailer'), conf = Number(email.SMTP_PORT), chave = email.SMTP_HOST + '|' + conf, outra = OUTRA[conf];
  const portas = outra ? (_boa.get(chave) === outra ? [outra, conf] : [conf, outra]) : [conf]; let primeiro = null;
  for (const porta of portas) {
    const t = nodemailer.createTransport({ host: email.SMTP_HOST, port: porta, secure: porta === 465, ...(porta === 587 ? { requireTLS: true } : {}), auth: { user: email.EMAIL_USER, pass: email.EMAIL_PASS }, ...PRAZOS });
    try { await t.sendMail(Object.assign({ from: email.EMAIL_USER }, mensagem)); if (_boa.get(chave) !== porta && porta !== conf) console.log('[E-MAIL] a porta ' + conf + ' de ' + email.SMTP_HOST + ' não atende; saiu pela ' + porta); _boa.set(chave, porta); return { porta }; }
    catch (e) { if (!naoConectou(e)) throw e; primeiro = primeiro || e; }
    finally { try { t.close(); } catch (e) { /* já fechada */ } }
  }
  _boa.delete(chave);
  throw Object.assign(primeiro, { portas, barrado_por: (await (o.atendeDeFora || atendeDeFora)()) ? 'hospedagem' : 'servico' });
}

/* do erro que `enviar` lança: as portas tentadas e quem está barrando, em português ('' = outro erro) */
const portasDe = (e, conf) => (e && Array.isArray(e.portas) && e.portas.length > 1 ? 'portas ' + e.portas.slice().sort((a, b) => a - b).join(' e ') : 'porta ' + conf);
const quemBarra = (e) => (!e || !e.barrado_por ? '' : e.barrado_por === 'hospedagem' ? 'Outro servidor de e-mail atendeu daqui: quem barra (ou está fora do ar) é a hospedagem deste' : 'Nenhum servidor de e-mail atende daqui: quem barra é onde o sistema roda (o Render)');
module.exports = { enviar, portasDe, quemBarra, naoConectou, atendeDeFora, PRAZOS, _limpar: () => { _boa.clear(); _fora = null; } };
