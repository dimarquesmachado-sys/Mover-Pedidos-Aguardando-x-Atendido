'use strict';
/* 26/12 — QUEM É OPERADOR DA EMPRESA (revisão geral do WMS). A lista vem da variável <PREFIXO>BKP_OPERADORES ("Nome:senha,Nome:senha").
   Uma peça só pra quem lê a lista: o login (lib/checkout/rotas-comuns), os nomes da tela de entrar e o portão de sessão.
   · A lista só tem o que está ESCRITO na variável (um mapa sem nada herdado): nome que não está cadastrado não existe, seja qual for.
   · senhaConfere: em tempo constante (a hora da resposta não diz quantas letras acertaram) e só pra quem está cadastrado, com senha.
   · segueCadastrado: a sessão aberta é de alguém que AINDA está na lista desta empresa? Quem saiu da empresa (o nome saiu da variável) perde o
     acesso na hora, sem esperar a meia-noite; a lista vazia (a variável sumiu) não derruba quem está trabalhando — a sessão cai à meia-noite. */
const crypto = require('crypto');

function lerLista(texto) {
  const lista = Object.create(null);
  for (const par of String(texto == null ? '' : texto).split(',')) {
    const i = par.indexOf(':');
    if (i <= 0) continue;
    const nome = par.slice(0, i).trim();
    if (nome) lista[nome] = par.slice(i + 1).trim();
  }
  return lista;
}
const cadastrado = (lista, nome) => !!lista && typeof nome === 'string' && Object.prototype.hasOwnProperty.call(lista, nome) && typeof lista[nome] === 'string';

const hash = (x) => crypto.createHash('sha256').update(String(x)).digest();
function senhaConfere(lista, nome, senha) {
  if (!cadastrado(lista, nome) || !lista[nome] || typeof senha !== 'string') return false;
  return crypto.timingSafeEqual(hash(lista[nome]), hash(senha));
}
function segueCadastrado(texto, nome) {
  const lista = lerLista(texto);
  return Object.keys(lista).length === 0 || cadastrado(lista, nome);
}

module.exports = { lerLista, cadastrado, senhaConfere, segueCadastrado };
