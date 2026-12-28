'use strict';
/* lib/drive-imagens-pedidos.js — os pedidos (prompts) salvos da tela Criar fotos, por empresa, no disco do servidor.
   O dono, 27/12/2026: "tem como salvar uns prompt e a gte acessar depois?". No servidor, e não no navegador: vale em qualquer computador. */
const crypto = require('crypto');
const fs = require('fs');
const { gravarAtomico } = require('./escrita-atomica');
const MAX = 200, MAX_TEXTO = 6000;

function criar({ arquivo }) {
  function ler() {
    let t; try { t = fs.readFileSync(arquivo, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    const l = JSON.parse(t); if (!Array.isArray(l)) throw new Error('o arquivo dos pedidos está ilegível');   /* nunca grava por cima do que não conseguiu ler */
    return l;
  }
  const mostrar = (l) => l.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  function salvar({ nome, texto }, quem) {
    const t = String(texto || '').trim(), n = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 60) || t.replace(/\s+/g, ' ').slice(0, 45);
    if (!t) return { erro: 'escreva o pedido primeiro' };
    if (t.length > MAX_TEXTO) return { erro: 'o pedido é muito grande (até ' + MAX_TEXTO + ' letras)' };
    const l = ler(), ja = l.find((x) => x.nome.toLowerCase() === n.toLowerCase());   /* mesmo nome = atualiza aquele */
    if (ja) Object.assign(ja, { texto: t, por: quem, em: new Date().toISOString() });
    else { if (l.length >= MAX) return { erro: 'já tem ' + MAX + ' pedidos salvos: apague algum' }; l.push({ id: crypto.randomBytes(6).toString('hex'), nome: n, texto: t, por: quem, em: new Date().toISOString() }); }
    gravarAtomico(arquivo, JSON.stringify(l), {}); return { ok: true, atualizou: !!ja, nome: n, pedidos: mostrar(l) };
  }
  function apagar({ id }) {
    const l = ler(), novo = l.filter((x) => x.id !== id); if (novo.length === l.length) return { erro: 'esse pedido já não existe', pedidos: mostrar(l) };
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
    } catch (e) { console.error('[imagens PEDIDOS] ' + e.message); json(res, 500, { erro: 'não consegui ler os pedidos salvos: ' + e.message.slice(0, 120) }); }
    return true;
  }
  return { rota };
}
module.exports = { criar };
