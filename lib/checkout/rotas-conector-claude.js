'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O BOTÃO ON/OFF DO CONECTOR CLAUDE — as rotas (23/12/2026). O dono: "questão de segurança, deixa no checkout offline, pra
   admin somente, uma opção de botão On/OFF Conector Claude".

   SÓ ADMIN: a sessão de um admin da empresa ou a ADMIN_KEY. Quem não é (o estoquista, quem está sem login) recebe 404 "not
   found" — nem fica sabendo que existe; o painel só desenha o botão quando a rota responde.

     GET  <prefixo>/conector-claude   { ok, configurado, ligado, no_ar, mudou_em, mudou_por, ilegivel }
     POST <prefixo>/conector-claude   { ligado: true|false } → o mesmo do GET | 400 | 403 (de outro site) | 500 (não gravou)

   `configurado` = a senha do conector existe no Render e tem o tamanho mínimo; `ligado` = a chave (lib/conector-leitura-chave);
   `no_ar` = os dois juntos (o conector respondendo). A chave é UMA pro serviço: o botão de qualquer empresa mexe na mesma.
   Nenhuma resposta leva a senha — só se ela existe.
   ───────────────────────────────────────────────────────────────────────────── */
const CHAVE = require('../conector-leitura-chave');
const { ENV_SENHA, SENHA_MIN } = require('../conector-leitura');
const { recusaCsrf } = require('../http/acao-segura');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'lerChaveAdmin', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-conector-claude: falta ' + n);
  const { prefixo, json, readBody, validarSessao, lerChaveAdmin, souAdmin } = o;
  const agora = o.agora || (() => Date.now());
  const dir = () => o.dir || CHAVE.pasta();
  const ROTA = prefixo + '/conector-claude';
  function quemE(req, urlObj) {
    const sess = validarSessao(req.headers && req.headers.cookie);
    const nome = String((sess && sess.nome) || sess || '');
    if (nome && souAdmin(nome) === true) return nome;
    const k = lerChaveAdmin(req, urlObj);
    return process.env.ADMIN_KEY && k === process.env.ADMIN_KEY ? 'admin-key' : null;
  }
  function estado() {
    const c = CHAVE.ler(dir());
    const configurado = String(process.env[ENV_SENHA] || '').length >= SENHA_MIN;
    return { ok: true, configurado, ligado: c.ligado, no_ar: configurado && c.ligado, mudou_em: c.mudou_em, mudou_por: c.mudou_por, ilegivel: c.ilegivel };
  }
  return async function rotasConectorClaude(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== ROTA) return false;
    const quem = quemE(req, urlObj);
    if (!quem) { json(res, 404, { error: 'not found' }); return true; }
    if (method === 'GET') { json(res, 200, estado()); return true; }
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'use GET ou POST' }); return true; }
    const csrf = recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    let body;
    try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
    if (!body || typeof body.ligado !== 'boolean') { json(res, 400, { ok: false, erro: 'diga ligado: true ou false' }); return true; }
    try { CHAVE.gravar(dir(), body.ligado, quem, agora()); }
    catch (e) { json(res, 500, Object.assign(estado(), { ok: false, erro: 'não consegui gravar a chave — nada mudou: ' + String((e && e.code) || (e && e.message) || e).slice(0, 80) })); return true; }
    console.log('[conector-leitura] chave ' + (body.ligado ? 'LIGADA' : 'DESLIGADA') + ' por ' + quem + ' (' + prefixo + ')');
    json(res, 200, estado());
    return true;
  };
}

module.exports = { criar };
