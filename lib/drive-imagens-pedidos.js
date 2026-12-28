'use strict';
/* lib/drive-imagens-pedidos.js — os pedidos (prompts) salvos da tela Criar fotos, por empresa, no disco do servidor.
   O dono, 27/12/2026: "tem como salvar uns prompt e a gte acessar depois?". No servidor, e não no navegador: vale em qualquer computador. */
const crypto = require('crypto');
const fs = require('fs');
const { gravarAtomico } = require('./escrita-atomica');
const MAX = 500, MAX_TEXTO = 200000;   /* 28/12, o dono: "tire o limite de palavras caracteres" — sobra só a trava contra colar um arquivo inteiro sem querer (umas 70 páginas) */

function criar({ arquivo }) {
  function ler() {
    let t; try { t = fs.readFileSync(arquivo, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    const l = JSON.parse(t); if (!Array.isArray(l)) throw new Error('o arquivo dos pedidos está ilegível');   /* nunca grava por cima do que não conseguiu ler */
    return l;
  }
  const mostrar = (l) => l.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  function salvar({ id, nome, texto }, quem) {
    const t = String(texto || '').trim(), n = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 120) || t.replace(/\s+/g, ' ').slice(0, 45);
    if (!t) return { erro: 'escreva o prompt primeiro' };
    if (t.length > MAX_TEXTO) return { erro: 'o prompt passou de 200 mil letras: confira se não colou um arquivo inteiro' };
    const l = ler(), igual = l.find((x) => x.nome.toLowerCase() === n.toLowerCase()), este = id && l.find((x) => x.id === id);
    if (id && igual && igual !== este) return { erro: 'já existe outro prompt com o nome "' + igual.nome + '"' };
    const ja = este || igual;   /* editando: aquele; novo com o mesmo nome: atualiza o que existe */
    if (ja) Object.assign(ja, { nome: este ? n : ja.nome, texto: t, por: quem, em: new Date().toISOString() });
    else { if (l.length >= MAX) return { erro: 'já tem ' + MAX + ' prompts salvos: apague algum' }; l.push({ id: crypto.randomBytes(6).toString('hex'), nome: n, texto: t, por: quem, em: new Date().toISOString() }); }
    gravarAtomico(arquivo, JSON.stringify(l), {}); return { ok: true, atualizou: !!ja, nome: n, pedidos: mostrar(l) };
  }
  function apagar({ id }) {
    const l = ler(), novo = l.filter((x) => x.id !== id); if (novo.length === l.length) return { erro: 'esse prompt já não existe', pedidos: mostrar(l) };
    gravarAtomico(arquivo, JSON.stringify(novo), {}); return { ok: true, pedidos: mostrar(novo) };
  }
  async function rota({ metodo, sub, lerCorpo, quem, json, res }) {
    try {
      let r;
      if (metodo === 'GET' && sub === 'pedidos') r = { ok: true, pedidos: mostrar(ler()) };
      else if (metodo === 'POST' && sub === 'pedidos-salvar') r = salvar(await lerCorpo(), quem);
      else if (metodo === 'POST' && sub === 'pedidos-apagar') r = apagar(await lerCorpo());
      else return false;
      json(res, r.erro ? 400 : 200, r);
    } catch (e) { console.error('[imagens PEDIDOS] ' + e.message); json(res, 500, { erro: 'não consegui ler os prompts salvos: ' + e.message.slice(0, 120) }); }
    return true;
  }
  return { rota };
}
module.exports = { criar };
