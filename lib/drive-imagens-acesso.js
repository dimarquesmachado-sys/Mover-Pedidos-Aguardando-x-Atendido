'use strict';
/* lib/drive-imagens-acesso.js — quem entra na tela de Imagens da empresa (o código único: a empresa é parâmetro; a Girassol nasceu nele em 28/12/2026).
   A lista é a env <PREFIXO>_USUARIOS (Nome:senha, Nome:senha:func — o 1º é admin, como na AMB e na GOOD). SEM ela, entram só os ADMINISTRADORES do checkout da
   empresa, com a senha de lá: ninguém precisa criar mais uma lista de senhas, e nenhum funcionário ganha acesso por falta de configuração. */
const path = require('path');
const Operadores = require('./checkout/operadores');
const SESSAO_HORAS = 12;

function daEnv(texto) {
  return String(texto || '').split(',').map((s) => s.trim()).filter(Boolean).map((par, i) => {
    const p = par.split(':').map((x) => x.trim()), dito = (p[2] || '').toLowerCase();
    const perfil = dito === 'admin' ? 'admin' : /^func/.test(dito) || i > 0 ? 'funcionario' : 'admin';
    return { usuario: p[0], senha: p[1] || '', perfil };
  }).filter((u) => u.usuario && u.senha);
}

/** @param {{ prefixo: string, tag: string, disco: string }} o   `tag`: o prefixo das listas do checkout (GIRABKP) */
function criar({ prefixo, tag, disco }) {
  const usuarios = () => {
    if (String(process.env[prefixo + '_USUARIOS'] || '').trim()) return daEnv(process.env[prefixo + '_USUARIOS']);
    const lista = Operadores.lerLista(process.env[tag + '_OPERADORES']), { adminDaqui } = require('./checkout/passe-rotas');
    return Object.keys(lista).filter((n) => adminDaqui(tag, n) === n).map((n) => ({ usuario: n, senha: lista[n], perfil: 'admin' }));
  };
  const sessoes = require('./drive-imagens-sessoes').criar({ arquivo: path.join(disco, 'sessoes.json'), horas: SESSAO_HORAS, usuarios });
  function autenticar(usuario, senha) {
    const l = usuarios(), nome = String(usuario || '').trim().toLowerCase();
    if (!l.length) return { ok: false, erro: 'Nenhum usuário cadastrado: falta a lista de operadores do checkout desta empresa no Render.' };
    const u = l.find((x) => x.usuario.toLowerCase() === nome);
    return u && Operadores.senhaConfere({ [u.usuario]: u.senha }, u.usuario, String(senha || '')) ? { ok: true, usuario: u.usuario, perfil: u.perfil } : { ok: false, erro: 'Usuário ou senha inválidos' };
  }
  return Object.assign({ autenticar, listarUsuarios: () => usuarios().map((u) => ({ usuario: u.usuario, perfil: u.perfil })), SESSAO_HORAS }, sessoes);
}
module.exports = { criar };
