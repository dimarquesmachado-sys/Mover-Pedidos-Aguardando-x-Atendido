'use strict';
/* 15/11 — SESSÃO DE OPERADOR (cookie assinado HMAC), peça única (norte C: rotinas iguais nas três → peça).

   Eram as mesmas 21 linhas em girassol-backup-offline/gbo-app.js, amb-checkout-offline/index.js e
   good-checkout-offline/index.js: segredo estável entre restarts (ADMIN_KEY, já configurada no Render, como base),
   14 h de validade (cobre o turno), cookie `bkp_sess`. O cookie vale nas três empresas (mesmo segredo, mesmo nome) —
   é o mesmo operador andando entre os painéis no mesmo processo; isso já era assim, só não estava escrito num lugar só.

   03/12 — A SESSÃO CAI À MEIA-NOITE (horário de Brasília). O dono: "sempre qdo der 0h, desconecta os usuários, assim fazem
   os estoquistas sempre logarem pela manhã". A sessão vale até o que vier PRIMEIRO: as 14 h ou a meia-noite do dia em
   que a pessoa entrou. A hora em que entrou é a do vencimento menos as 14 h (o cookie sempre nasce com as 14 h) — vale
   também pro cookie de antes desta mudança: quem já estava logado cai na próxima meia-noite, e ninguém cai antes da hora
   no dia em que isto entra no ar. Vale pras três empresas e pra todo mundo (o painel, o checkout, as telas do galpão — o
   cookie é um só). */
const crypto = require('crypto');

const SESS_SECRET = process.env.ADMIN_KEY || process.env.SESSION_SECRET || 'bkp-sess-2026';
const SESS_TTL = 14 * 60 * 60 * 1000; // 14h (cobre o turno)
const SESS_COOKIE = 'bkp_sess';
const FUSO = 'America/Sao_Paulo';

/* o dia (AAAA-MM-DD) do instante `t` em Brasília */
const _dia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
function diaEmBrasilia(t) { return _dia.format(new Date(t)); }
/* quantos segundos faltam pra meia-noite de Brasília, a partir de `t` (1 a 86400) */
const _hora = new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function segundosAteMeiaNoite(t) {
  const p = {};
  for (const x of _hora.formatToParts(new Date(t))) p[x.type] = Number(x.value);
  return 86400 - ((p.hour % 24) * 3600 + p.minute * 60 + p.second);
}
/* o Max-Age do cookie de quem entra agora: até a meia-noite, no máximo as 14 h (o navegador também larga o cookie) */
function validadeDoCookie(agora) {
  const t = agora == null ? Date.now() : agora;
  return Math.min(Math.floor(SESS_TTL / 1000), segundosAteMeiaNoite(t));   /* (de 1 s a 14 h: nunca 0) */
}

function assinarSessao(nome, agora) {
  const t = agora == null ? Date.now() : agora;
  const pl = Buffer.from(JSON.stringify({ n: nome, exp: t + SESS_TTL })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESS_SECRET).update(pl).digest('base64url');
  return pl + '.' + sig;
}
function validarSessao(cookieHeader, agora) {
  const m = new RegExp('(?:^|;\\s*)' + SESS_COOKIE + '=([^;]+)').exec(cookieHeader || '');
  if (!m) return null;
  const parts = m[1].split('.');
  if (parts.length !== 2) return null;
  const esp = crypto.createHmac('sha256', SESS_SECRET).update(parts[0]).digest('base64url');
  if (parts[1] !== esp) return null;
  let pl; try { pl = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); } catch (e) { return null; }
  const t = agora == null ? Date.now() : agora;
  if (!pl.exp || t > pl.exp) return null;
  /* 03/12 — passou da meia-noite do dia em que entrou (às exp − 14 h): caiu */
  if (diaEmBrasilia(pl.exp - SESS_TTL) !== diaEmBrasilia(t)) return null;
  return pl.n;
}

module.exports = { SESS_SECRET, SESS_TTL, SESS_COOKIE, assinarSessao, validarSessao, validadeDoCookie, diaEmBrasilia, segundosAteMeiaNoite };
