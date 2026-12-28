'use strict';
/* lib/drive-imagens-sessoes.js — quem está logado na tela de Imagens (AMB e GOOD), guardado no disco.
   Antes ficava só na memória: todo deploy derrubava o login ("Não deu: entre primeiro na tela de Imagens" — o dono, 27/12/2026, já logado).
   No disco vai só a IMPRESSÃO do código da sessão (nunca ele), e a da senha junto dela: trocou a senha ou tirou a pessoa do Render, a sessão cai. */
const crypto = require('crypto');
const fs = require('fs');
const { gravarAtomico } = require('./escrita-atomica');
const marca = (...p) => crypto.createHash('sha256').update(p.join('\u0000')).digest('hex');

/** @param {{ arquivo: string, horas: number, usuarios: () => {usuario, senha, perfil}[], agora?: () => number }} o */
function criar({ arquivo, horas, usuarios, agora = Date.now }) {
  let sessoes = null;
  const ler = () => {
    if (sessoes) return sessoes;
    sessoes = new Map();
    try { for (const [k, s] of Object.entries(JSON.parse(fs.readFileSync(arquivo, 'utf8')))) if (s && s.expiraEm > agora()) sessoes.set(k, s); } catch { /* 1ª vez, ou ilegível: todo mundo loga de novo */ }
    return sessoes;
  };
  const gravar = () => { try { gravarAtomico(arquivo, JSON.stringify(Object.fromEntries(ler())), { modo: 0o600 }); } catch (e) { console.warn('[imagens] a sessão não foi pro disco (vale até o próximo deploy): ' + e.message); } };
  const quem = (nome) => usuarios().find((u) => u.usuario === nome);
  return {
    criarSessao(usuario) {
      const u = quem(usuario), token = crypto.randomBytes(32).toString('hex');
      for (const [k, s] of ler()) if (!(s.expiraEm > agora())) sessoes.delete(k);
      sessoes.set(marca(token), { usuario, senha: marca(token, u ? u.senha : ''), expiraEm: agora() + horas * 3600 * 1000 });
      gravar(); return token;
    },
    validarSessao(token) {
      if (!token || typeof token !== 'string') return null;
      const s = ler().get(marca(token)); if (!s) return null;
      const u = quem(s.usuario);
      if (!(s.expiraEm > agora()) || !u || s.senha !== marca(token, u.senha)) { sessoes.delete(marca(token)); gravar(); return null; }
      return { usuario: u.usuario, perfil: u.perfil };
    },
    removerSessao(token) { if (token && ler().delete(marca(String(token)))) gravar(); },
  };
}
module.exports = { criar };
