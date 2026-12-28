'use strict';
/* 27/12/2026 — O LOGIN ÚNICO DO ADMIN, o lado do checkout, dashboard, DRE e WMS (as três empresas): <empresa>/entrar-em e <empresa>/passe.
   O porquê e as regras de permissão estão em lib/http/passe-admin. Aqui só se diz quem é admin NESTA empresa (as mesmas listas do login:
   <TAG>_OPERADORES e <TAG>_ADMIN) e se abre a sessão com o MESMO cookie do login. Roda antes dos módulos e do portão de sessão. */
const Passe = require('../http/passe-admin');
const Operadores = require('./operadores');
const Sessao = require('./sessao-operador');
const { configCheckout } = require('./config-empresa');

/* o nome como está na lista, se é operador COM senha e admin desta empresa; senão null */
function adminDaqui(tag, nome) {
  const lista = Operadores.lerLista(process.env[tag + '_OPERADORES']), escrito = Passe.nomeNaLista(Object.keys(lista), nome);
  const admins = String(process.env[tag + '_ADMIN'] || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  return escrito && lista[escrito] && admins.includes(escrito.toLowerCase()) ? escrito : null;
}

function criar(o) {
  const op = o || {}, passes = op.passes || Passe.criar(), log = op.log || console;
  const EMPRESAS = Passe.SISTEMAS.filter((s) => /^mover-/.test(s.id)).map((s) => ({ s, tag: configCheckout(s.id.slice(6)).tag }));
  return async function tratar(req, res, urlObj) {
    const e = EMPRESAS.find((x) => urlObj.pathname === x.s.prefixo + '/entrar-em' || urlObj.pathname === x.s.prefixo + '/passe');
    if (!e) return false;
    const cookie = (req.headers && req.headers.cookie) || '';
    if (urlObj.pathname.endsWith('/entrar-em')) {
      if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }); res.end(); return true; }
      passes.ida(res, { de: e.s.id, para: urlObj.searchParams.get('para'), admin: adminDaqui(e.tag, Sessao.validarSessao(cookie, undefined, e.tag)) });
      return true;
    }
    if (req.method !== 'POST') { passes.chegou(res, e.s.inicio); return true; }
    const r = passes.conferir(await Passe.passeDoCorpo(req), e.s.id), nome = r.ok ? adminDaqui(e.tag, r.nome) : null;
    if (!nome) { log.warn('[PASSE] ' + e.s.id + ': recusado — ' + (r.ok ? 'não é admin aqui' : r.motivo)); passes.chegou(res, r.ok ? r.ir : e.s.inicio); return true; }
    const https = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    res.setHeader('Set-Cookie', Sessao.SESS_COOKIE + '=' + Sessao.assinarSessao(nome, undefined, null, e.tag) + '; Path=' + e.s.prefixo + '; HttpOnly; SameSite=Lax' + (https ? '; Secure' : '') + '; Max-Age=' + Sessao.validadeDoCookie());
    log.log('[PASSE] ' + nome + ' entrou em ' + e.s.id + ' vindo de ' + r.de);
    passes.chegou(res, r.ir);
    return true;
  };
}

module.exports = { criar, adminDaqui };
