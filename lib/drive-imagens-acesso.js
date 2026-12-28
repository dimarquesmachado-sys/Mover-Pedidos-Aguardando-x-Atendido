'use strict';
/* lib/drive-imagens-acesso.js — quem entra na tela de Imagens da empresa (o código único: a empresa é parâmetro; a Girassol nasceu nele em 28/12/2026).
   · Os ADMINISTRADORES da empresa (<TAG>_ADMIN, com senha em <TAG>_OPERADORES — quem abre o dashboard e o DRE) entram sempre, como admin.
   · A env <PREFIXO>_USUARIOS (Nome:senha, Nome:senha:func — o 1º é admin) diz quem MAIS entra. Sem ela, ninguém mais: nenhum funcionário ganha acesso por falta
     de configuração. O admin da empresa que também está nela entra com a senha dela.
   28/12/2026: a Angélica é admin da AMBTotal e a tela dizia "a tela Criar fotos é só do administrador", porque só esta lista valia e nela o nome vinha sem o
   ":admin". O dono: "já tá, não era pra ter aparecido a msg d erro" (e, de 27/12: "Admin acessa tudo, funcionários são limitados"). O contrário não vale: ser
   admin aqui não abre nada no checkout. */
const path = require('path');
const Operadores = require('./checkout/operadores');
const { nomeNaLista } = require('./http/passe-admin');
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
    const propria = daEnv(process.env[prefixo + '_USUARIOS']), nomes = propria.map((u) => u.usuario);
    const lista = Operadores.lerLista(process.env[tag + '_OPERADORES']), { adminDaqui } = require('./checkout/passe-rotas');
    const daEmpresa = Object.keys(lista).filter((n) => adminDaqui(tag, n) === n), fora = [];
    for (const n of daEmpresa) {
      const aqui = nomeNaLista(nomes, n);
      if (aqui) propria.forEach((u) => { if (u.usuario === aqui) u.perfil = 'admin'; });
      /* o mesmo nome escrito de dois jeitos ("Ana" e "ana") pode ser duas pessoas: não mexe em nenhuma, cada uma fica com o que a lista diz */
      else if (!nomes.some((x) => x.toLowerCase() === n.toLowerCase())) fora.push({ usuario: n, senha: lista[n], perfil: 'admin' });
    }
    return propria.concat(fora);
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
