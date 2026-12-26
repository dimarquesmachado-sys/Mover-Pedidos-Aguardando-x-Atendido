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
const fs = require('fs');
const os = require('os');
const path = require('path');

/* 04/12 — A CHAVE QUE ASSINA A SESSÃO. Antes: ADMIN_KEY, senão SESSION_SECRET, senão uma chave ESCRITA AQUI — sem as duas
   variáveis, qualquer um que lesse este arquivo fabricava a sessão de qualquer operador. Agora:
   - SESSION_SECRET_WMS, se existir no Render (o nome é do dono: "Muda pra session_secret_wms") — a chave só da sessão,
     separada da ADMIN_KEY (que anda nos links `?k=`: vazou um link, não dá mais pra fabricar login). Vale pro crachá
     inteiro do operador (o painel, o checkout e as telas do galpão — o cookie é um só). Criar a variável derruba as
     sessões abertas uma vez (todo mundo entra de novo). O nome antigo, SESSION_SECRET sozinho, NÃO vale mais;
   - senão a ADMIN_KEY, como sempre (nada muda pra quem não criar a variável);
   - sem nenhuma das duas: uma chave SORTEADA quando o processo sobe — ninguém fabrica sessão; reiniciar derruba as sessões */
function _chaveSorteada() {
  console.warn('[SESSAO] sem SESSION_SECRET_WMS nem ADMIN_KEY no ambiente: a sessão usa uma chave sorteada agora (reiniciar derruba as sessões)');
  return crypto.randomBytes(32).toString('hex');
}
const SESS_SECRET = process.env.SESSION_SECRET_WMS || process.env.ADMIN_KEY || _chaveSorteada();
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

/* `cel` (06/12 — o login único no celular): { k, s } — a chave do usuário no registro e a sessão que ele abriu (abrirCelular) */
/* `empresa` (26/12, a revisão de segurança dos agentes): a sessão leva a empresa em que a pessoa entrou. A assinatura é uma só pro processo, e o cookie só anda no caminho
   da empresa porque o NAVEGADOR obedece; mandado à mão pra outra, valia — o estoquista de uma com o mesmo nome do admin da outra virava admin lá */
function assinarSessao(nome, agora, cel, empresa) {
  const t = agora == null ? Date.now() : agora;
  const pl = Buffer.from(JSON.stringify(Object.assign({ n: nome, exp: t + SESS_TTL }, cel && cel.k && cel.s ? { k: cel.k, s: cel.s } : {}, empresa ? { e: String(empresa) } : {}))).toString('base64url');
  const sig = crypto.createHmac('sha256', SESS_SECRET).update(pl).digest('base64url');
  return pl + '.' + sig;
}
/* com `empresa` (o portão de cada uma manda a dela), a sessão aberta em outra não vale. A que não diz a empresa é de antes de 26/12 e cai na meia-noite do mesmo dia */
function validarSessao(cookieHeader, agora, empresa) {
  const m = new RegExp('(?:^|;\\s*)' + SESS_COOKIE + '=([^;]+)').exec(cookieHeader || '');
  if (!m) return null;
  const parts = m[1].split('.');
  if (parts.length !== 2) return null;
  const esp = crypto.createHmac('sha256', SESS_SECRET).update(parts[0]).digest('base64url');
  /* (comparação em tempo constante: o tempo da resposta não diz quanto da assinatura bateu; o tamanho em BYTES — uma letra
     acentuada no cookie tem o mesmo tamanho em letras e outro em bytes, e o timingSafeEqual estouraria) */
  const recebida = Buffer.from(parts[1]), esperada = Buffer.from(esp);
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) return null;
  let pl; try { pl = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); } catch (e) { return null; }
  const t = agora == null ? Date.now() : agora;
  if (!pl.exp || t > pl.exp) return null;
  /* 03/12 — passou da meia-noite do dia em que entrou (às exp − 14 h): caiu */
  if (diaEmBrasilia(pl.exp - SESS_TTL) !== diaEmBrasilia(t)) return null;
  /* 06/12 — a sessão do celular vale enquanto é a do registro (o admin liberou, ou saiu: caiu) */
  if (pl.k || pl.s) { const e = registro()[String(pl.k)]; if (!e || e.s !== pl.s) return null; }
  if (empresa && pl.e && pl.e !== empresa) return null;
  return pl.n;
}

/* ═══ 06/12 — O LOGIN ÚNICO NO CELULAR. O dono: "Outra coisa q nao pode sao 2 logins d mm usuario em celular. Pois cada um tem o
   seu. Tem como evitar?" — e, escolhendo: 1 celular + 1 computador por usuário (quem separa no celular e confere no computador
   continua); o login no 2º celular é RECUSADO enquanto o 1º estiver aberto (não derruba o 1º); os admins ficam livres.
   O registro: um celular aberto por usuário de cada empresa (a chave: o prefixo da empresa + o nome) → { s: a sessão, em: quando
   entrou, aparelho: o do celular (o cookie bkp_aparelho — o mesmo celular entrando de novo, depois de perder a sessão, não fica
   trancado), ua: o navegador, curto }. Vale enquanto a sessão dele valeria (as 14 h ou a meia-noite — sessaoAberta); Sair (o
   logout) e o admin (🔓 Logins abertos) liberam. Num arquivo (o disco do Render, /data): reiniciar o servidor não solta nem
   tranca ninguém. A sessão do celular leva a chave e a sessão no cookie — validarSessao confere no registro ═══ */
const ARQ_REGISTRO = process.env.SESSOES_CELULAR_ARQUIVO || (fs.existsSync('/data') ? '/data/sessoes-celular.json' : path.join(os.tmpdir(), 'sessoes-celular.json'));
let _registro = null, _arqRegistro = ARQ_REGISTRO;
/* (os testes usam um arquivo deles) */
function usarArquivoDoRegistro(arq) { _arqRegistro = arq; _registro = null; }
function registro() {
  if (_registro) return _registro;
  let r = {};
  try { if (fs.existsSync(_arqRegistro)) r = JSON.parse(fs.readFileSync(_arqRegistro, 'utf8')) || {}; } catch (e) { r = null; }
  /* o arquivo que não lê: ninguém fica trancado nem perde a sessão por isso — começa vazio, e o próximo login regrava */
  if (!r || typeof r !== 'object' || Array.isArray(r)) { console.warn('[SESSAO] o registro dos celulares (' + _arqRegistro + ') não leu — começa vazio'); r = {}; }
  _registro = r;
  return _registro;
}
/* (Codex #1163) o registro NOVO só vale depois de gravado: o que não grava deixa o de antes inteiro (na memória e no disco iguais —
   a sessão aberta continua valendo) */
function gravarRegistro(novo) {
  try {
    const tmp = _arqRegistro + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(novo));
    fs.renameSync(tmp, _arqRegistro);
    _registro = novo;
    return true;
  } catch (e) { console.warn('[SESSAO] não gravei o registro dos celulares: ' + e.message); return false; }
}
/* a sessão aberta em `em` ainda vale em `t` (as 14 h e a meia-noite, como validarSessao) */
function sessaoAberta(em, t) { const e = Date.parse(em); return isFinite(e) && t - e <= SESS_TTL && diaEmBrasilia(e) === diaEmBrasilia(t); }
/* O APARELHO: um cookie dele (bkp_aparelho, 400 dias — o máximo do navegador), sorteado no 1º login. É o que separa "o mesmo celular
   entrando de novo" (perdeu a sessão, abriu outra aba: entra) de "outro celular" (recusado) */
const COOKIE_APARELHO = 'bkp_aparelho';
function aparelhoDe(cookieHeader) {
  const m = new RegExp('(?:^|;\\s*)' + COOKIE_APARELHO + '=([A-Za-z0-9_-]{16,64})(?:;|$)').exec(cookieHeader || '');
  return m ? m[1] : null;
}
function novoAparelho() { return crypto.randomBytes(16).toString('base64url'); }
function cookieDoAparelho(id, prefixo, https) {
  return COOKIE_APARELHO + '=' + id + '; Path=' + prefixo + '; HttpOnly; SameSite=Lax' + (https ? '; Secure' : '') + '; Max-Age=' + (400 * 86400);
}
/* a hora (HH:MM, Brasília) de um instante — pra dizer desde quando o outro celular está aberto */
const _hhmm = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function horaEmBrasilia(iso) { const t = Date.parse(iso); return isFinite(t) ? _hhmm.format(new Date(t)) : '?'; }
/* o navegador do aparelho é de celular (ou tablet) */
function ehCelular(ua) { return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(String(ua || '')); }
const chaveDoCelular = (prefixo, nome) => String(prefixo || '') + '|' + String(nome || '').trim().toLowerCase();
/* o celular quer entrar → { ok, s } (a sessão dele, registrada) | { ok:false, desde } (outro celular está aberto) */
function abrirCelular(o) {
  const t = o.agora == null ? Date.now() : o.agora, k = String(o.chave), reg = registro(), e = reg[k];
  if (e && e.aparelho !== o.aparelho && sessaoAberta(e.em, t)) return { ok: false, desde: e.em };
  const novo = {};
  for (const x of Object.keys(reg)) if (sessaoAberta(reg[x].em, t)) novo[x] = reg[x];   /* (as que já caíram saem) */
  const s = crypto.randomBytes(12).toString('base64url');
  novo[k] = { s, em: new Date(t).toISOString(), aparelho: String(o.aparelho || ''), ua: String(o.ua || '').slice(0, 160), empresa: String(o.empresa || '').slice(0, 40) };
  if (!gravarRegistro(novo)) return { ok: false, erro: 'não consegui registrar o celular — tente de novo' };   /* (a sessão de antes dele continua) */
  return { ok: true, s };
}
/* Sair: a sessão do celular sai do registro (só a dela — a de outro aparelho, que entrou depois de uma liberação, fica) →
   { soltou: true } | { soltou: false } (nada pra soltar: sem sessão, a do computador, a que já não está no registro) |
   { erro } (Codex #1163: o registro não gravou — o celular continua aberto; quem saiu precisa saber, e a sessão fica pra tentar de novo) */
function fecharCelular(cookieHeader, agora) {
  const ck = new RegExp('(?:^|;\\s*)' + SESS_COOKIE + '=([^;]+)').exec(cookieHeader || '');
  if (!ck || !validarSessao(cookieHeader, agora)) return { soltou: false };
  let pl; try { pl = JSON.parse(Buffer.from(ck[1].split('.')[0], 'base64url').toString()); } catch (e) { return { soltou: false }; }
  const reg = registro();
  if (!pl.k || !reg[pl.k] || reg[pl.k].s !== pl.s) return { soltou: false };
  const novo = Object.assign({}, reg);
  delete novo[pl.k];
  if (!gravarRegistro(novo)) return { erro: 'não consegui soltar este celular — tente sair de novo' };
  return { soltou: true };
}
/* os celulares abertos agora → [{ chave, empresa (o nome dela, ou o prefixo), nome, desde, ua }] (o mais antigo primeiro) */
function celularesAbertos(agora) {
  const t = agora == null ? Date.now() : agora, reg = registro();
  return Object.keys(reg).filter((k) => sessaoAberta(reg[k].em, t)).sort((a, b) => (reg[a].em < reg[b].em ? -1 : 1))
    .map((k) => ({ chave: k, empresa: reg[k].empresa || k.slice(0, k.lastIndexOf('|')), nome: k.slice(k.lastIndexOf('|') + 1), desde: reg[k].em, ua: reg[k].ua || '' }));
}
/* o admin libera: a sessão daquele celular cai (a próxima coisa que ele pedir abre a tela de entrar) */
function liberarCelular(chave) {
  const reg = registro(), k = String(chave || '');
  if (!reg[k]) return false;
  const novo = Object.assign({}, reg);
  delete novo[k];
  return gravarRegistro(novo);
}

module.exports = { SESS_SECRET, SESS_TTL, SESS_COOKIE, assinarSessao, validarSessao, validadeDoCookie, diaEmBrasilia, segundosAteMeiaNoite,
  ehCelular, chaveDoCelular, abrirCelular, fecharCelular, celularesAbertos, liberarCelular, sessaoAberta, usarArquivoDoRegistro,
  COOKIE_APARELHO, aparelhoDe, novoAparelho, cookieDoAparelho, horaEmBrasilia };
