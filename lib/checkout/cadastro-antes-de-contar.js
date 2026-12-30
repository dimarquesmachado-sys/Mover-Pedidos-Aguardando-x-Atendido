'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/cadastro-antes-de-contar.js — O PRODUTO QUE ENTRA NO GALPÃO PELA 1ª VEZ TEM CADASTRO NO BLING? (30/12/2026)

   O dono: "Nunca pode ter produto no WMS q não esteja vinculado no Bling. Nunca!" O que JÁ está contado e é excluído depois é de lib/checkout/cadastro-excluido (avisa e trava). Faltava o
   excluído que nunca foi contado: a etiqueta velha era aceita, e o aviso só vinha na conferência da noite — "ok arruma".

   semCadastro(sku, blingGet, esperaMs?) → { motivo: 'excluido' | 'sumiu', erro: o texto pro estoquista } | null
     null = tem cadastro (ativo ou inativo), OU não deu pra saber: o Bling que não responde não segura o galpão — a conferência da noite pega.
   Quem chama só pergunta do produto ainda SEM lugar no galpão (1 a 3 chamadas): a contagem e a caixa com código (rotas-galpao-local › perguntaDeKit, e só quando a pergunta do kit não achou o
   produto) e a entrada da nota (rotas-galpao-entradas). O bipe avisa antes, na busca (rotas-catalogo).
   ═══════════════════════════════════════════════════════════════════════════════ */
const { resolverProdutoPorSku } = require('./produto-ativo'), SC = require('../galpao-sem-cadastro');

async function semCadastro(sku, blingGet, esperaMs) {
  const s = String(sku == null ? '' : sku).trim();
  if (!s || typeof blingGet !== 'function') return null;
  let t = null, r = null;
  try { r = await Promise.race([resolverProdutoPorSku(s, blingGet), new Promise((ok) => { t = setTimeout(() => ok(null), Number(esperaMs) > 0 ? Number(esperaMs) : 15000); })]); } catch (e) { r = null; } finally { clearTimeout(t); }
  if (!r || r.produto || r.inconclusivo) return null;
  const motivo = r.todosExcluidos ? 'excluido' : 'sumiu';
  return { motivo, erro: SC.recado({ sku: s, motivo }) };
}

module.exports = { semCadastro };
