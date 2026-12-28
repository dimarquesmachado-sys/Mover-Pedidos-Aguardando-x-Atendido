'use strict';

/**
 * Autenticação do módulo /good-drive-imagens
 *
 * Usuários lidos da env var GOODIMG_USUARIOS no formato:
 *   GOODIMG_USUARIOS=Diego:senha1,Fulano:senha2
 *
 * Primeiro usuário = admin, demais = funcionario (ou force com :admin / :func).
 * Senhas ficam só no Render (env vars criptografadas), o sistema compara strings.
 */

function parseUsuarios() {
  const raw = process.env.GOODIMG_USUARIOS || '';
  if (!raw.trim()) return [];
  const lista = [];
  const partes = raw.split(',').map(s => s.trim()).filter(Boolean);
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i].split(':');
    const usuario = (p[0] || '').trim();
    const senha   = (p[1] || '').trim();
    let   perfil  = (p[2] || '').trim().toLowerCase();
    if (!usuario || !senha) continue;
    if (!['admin', 'func', 'funcionario'].includes(perfil)) {
      perfil = (i === 0) ? 'admin' : 'funcionario';
    }
    if (perfil === 'func') perfil = 'funcionario';
    lista.push({ usuario, senha, perfil });
  }
  return lista;
}

const USUARIOS = parseUsuarios();

// ── Sessões (no disco, pra sobreviver ao deploy) ─────────────────────
const path = require('path');
const SESSAO_HORAS = 12;
const { criarSessao, validarSessao, removerSessao } = require('../lib/drive-imagens-sessoes').criar({
  arquivo: path.join(path.dirname(process.env.GOODIMG_TOKEN_FILE || '/data/good-drive-imagens/bling-tokens.json'), 'sessoes.json'),
  horas: SESSAO_HORAS, usuarios: () => USUARIOS,
});

function autenticar(usuario, senha) {
  if (USUARIOS.length === 0) {
    return { ok: false, erro: 'Nenhum usuário cadastrado. Configure GOODIMG_USUARIOS no Render.' };
  }
  const u = USUARIOS.find(x => x.usuario.toLowerCase() === String(usuario || '').toLowerCase());
  if (!u) return { ok: false, erro: 'Usuário ou senha inválidos' };
  if (u.senha !== String(senha || '')) return { ok: false, erro: 'Usuário ou senha inválidos' };
  return { ok: true, usuario: u.usuario, perfil: u.perfil };
}

/* 26/12: só os nomes (sem a senha) — o limite de senhas erradas conta quem existe (lib/http/freio-login) */
function listarUsuarios() { return USUARIOS.map((u) => ({ usuario: u.usuario, perfil: u.perfil })); }

module.exports = {
  autenticar,
  listarUsuarios,
  criarSessao, validarSessao, removerSessao,
  SESSAO_HORAS,
  totalUsuarios: USUARIOS.length
};
