'use strict';
/* ══════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/galpao-vizinha.js — A EMPRESA VIZINHA NO GALPÃO (02/12/2026)

   O dono: "tem como pegarmos o buscar produtos da GOOD e [da Girassol] e unificar na consulta no WMS quando eu pesquisar
   por EAN ou SKU ou título do produto? Porque a GOOD vai ser incorporada pela GIRASSOL" e "tanto GOOD, quanto
   funcionário da GIRASSOL, podem acessar e ter os dois mundos de produtos no WMS pra incluir estoque… em 1/1/2027 será
   tudo Girassol mesmo, uma coisa só".

   O galpão é um só (o cadastro de endereços já era um arquivo só), mas cada empresa tem o Bling DELA e a contagem DELA.
   Enquanto os produtos da GOOD não forem cadastrados no Bling da Girassol, o produto da GOOD só existe no Bling da GOOD.
   Então a regra é: A TELA É UMA SÓ, O DADO FICA COM A DONA DO PRODUTO.
     · a busca do WMS procura na empresa de quem está logado e, não achando, na vizinha;
     · a posição mostra o que as DUAS contaram ali (o da vizinha vem com o nome dela);
     · lançar / contar / mover / deletar / desfazer um produto da vizinha grava NA CONTAGEM DA VIZINHA, com as peças dela
       (a trava de kit, a foto do saldo, a localização no Bling, o histórico) — a aprovação de cada empresa continua
       lançando no Bling certo, sem mudar nada.

   Quem é vizinha de quem é da ficha da empresa (lib/checkout/config-empresa: `galpaoVizinha`), e as duas têm que estar
   com o WMS ligado. As peças de cada empresa se apresentam aqui quando são montadas (o processo é um só):
     · 'local'    — rotas-galpao-local: atender(quem, rota, method, params, corpo) → { st, corpo } (e, 19/12, trocasDaNoite() e
                    resultadoDaNoite() — a madrugada da própria empresa, por `propria`)
     · 'catalogo' — rotas-catalogo:     buscar(q, modo) → produto | null · porNome(q) → [itens]
     · 'separacao' — rotas-galpao-separacao (08/12, passo 7b): carrinhosEmUso() → { ok, em_uso, presas } — (11/12, Codex item 4) e as
       caixas travadas esperando a embalagem; liberarCaixas({ numero, caixas?, quem }) → { ok, liberou } (o 🔓) — os 🛒 carrinhos são do galpão:
                    o que está numa lista aberta de uma empresa não entra numa lista da outra
   ══════════════════════════════════════════════════════════════════════════════════════ */
const pecas = new Map();   /* id da empresa → { local, catalogo } */

function registrar(id, tipo, peca) {
  const k = String(id || '');
  if (!k || !peca) return;
  const p = pecas.get(k) || {};
  p[tipo] = peca;
  pecas.set(k, p);
}

/* a ficha: quem é a vizinha desta empresa → { id, nome } | null. As duas com o WMS ligado, e uma apontando pra outra só
   vale se a outra existe (id desconhecido = sem vizinha, nunca um erro no meio do bipe) */
function fichaDe(id, opts) {
  let cfg, viz;
  try {
    cfg = require('./config-empresa').configCheckout(id, opts);
    if (!cfg.galpao || !cfg.galpaoVizinha || cfg.galpaoVizinha === cfg.id) return null;
    viz = require('./config-empresa').configCheckout(cfg.galpaoVizinha, opts);
  } catch (e) { return null; }
  if (!viz || !viz.galpao) return null;
  return { id: viz.id, nome: viz.nomeCurto };
}

/* a vizinha PRONTA pra uma peça usar → { id, nome, local?, catalogo?, separacao? } | null */
function de(id, opts) {
  const f = fichaDe(id, opts);
  if (!f) return null;
  const p = pecas.get(f.id) || {};
  return { id: f.id, nome: f.nome, local: p.local || null, catalogo: p.catalogo || null, separacao: p.separacao || null };
}

/* (19/12, passo 8b3b) as peças DESTA empresa, como se apresentaram → { local?, catalogo?, separacao? } | null — a madrugada da empresa
   (lib/checkout/noturna-empresa) chega por aqui ao WMS dela: a lista das 🔁 trocas da semana (local.trocasDaNoite) */
function propria(id) { return pecas.get(String(id || '')) || null; }

module.exports = { registrar, de, fichaDe, propria, _limpar: () => pecas.clear() };
