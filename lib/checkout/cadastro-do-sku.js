'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   QUAL É O PRODUTO DESTE CÓDIGO, entre os que a busca do Bling devolveu (29/12/2026).

   O filtro `?codigo=` do Bling não é garantia: o dono já viu ele voltar com produto que não tem nada a ver ("ora ignora o filtro e
   devolve a página padrão"), e um código pode ter dois cadastros — o de agora e um EXCLUÍDO (o caso dele em lib/checkout/produto-ativo:
   o kit de 10 com o custo do de 6). Quem pega o 1º da lista grava, mostra ou confere o produto errado, sem erro nenhum na tela.
   Vale só o cadastro com o MESMO código, nunca o excluído, o ativo na frente.

   A regra nasceu no Plano de Compra (Codex A117, 26/12) e saiu de lá pra ser uma só. Quem usa: o Plano de Compra
   (plano-compra-saldos), a gravação da localização no Bling (rotas-separacao), a busca do produto (rotas-catalogo), o EAN e a
   localização dos itens da separação (produtos), o saldo do chat e do conector (chat-olhos), a contagem (rotas-contagem: é kit? qual o saldo?)
   e o estoque ao vivo do pedido (rotas-comuns).

   escolher(lista, sku) → { produto, provavel, motivo }
     produto   o cadastro certo, ou null quando não dá pra afirmar (nenhum com o código, só o excluído, ou dois válidos);
     provavel  o mesmo cadastro; com dois válidos, o 1º deles — pra quem só MOSTRA (nunca é o de outro código nem o excluído);
     motivo    por que `produto` é null; null também aqui = a busca voltou vazia (o código não existe).
   Quem GRAVA usa `produto`. A lista é a da busca com `limite=POR_BUSCA`: com `limite=1` o certo podia ficar de fora.
   ───────────────────────────────────────────────────────────────────────────── */

const { _prodExcluido, _prodAtivo } = require('./produto-ativo');

const POR_BUSCA = 100;             /* uma página inteira do Bling: a mesma 1 chamada */
const CADASTROS_POR_CODIGO = 10;   /* no Plano de Compra: cabem na resposta; página cheia = pode haver outro fora dela */

const cod = (v) => String(v == null ? '' : v).trim();
const mesmoCodigo = (a, b) => cod(a) !== '' && cod(a).toUpperCase() === cod(b).toUpperCase();
const itens = (lista) => (Array.isArray(lista) ? lista : []).filter((p) => p && typeof p === 'object');

function escolher(lista, sku) {
  const achados = itens(lista), doSku = achados.filter((p) => p.id != null && mesmoCodigo(p.codigo, sku));
  const nao = (motivo, provavel) => ({ produto: null, provavel: provavel || null, motivo });
  if (!doSku.length) return nao(achados.length ? 'o Bling devolveu outro produto para este código' : null);
  const vivos = doSku.filter((p) => !_prodExcluido(p));
  if (!vivos.length) return nao('o cadastro deste código está excluído no Bling');
  let sobra = vivos.filter(_prodAtivo); if (!sobra.length) sobra = vivos;
  const iguais = sobra.filter((p) => cod(p.codigo) === cod(sku)); if (iguais.length) sobra = iguais;   /* "ab1" e "AB1" são dois: vale o que é igual letra por letra */
  if (new Set(sobra.map((p) => String(p.id))).size > 1) return nao('há ' + sobra.length + ' cadastros com este código no Bling', sobra[0]);
  return { produto: sobra[0], provavel: sobra[0], motivo: null };
}

/* o do Plano de Compra → { produto } ou { produto: null, motivo }: a página cheia não prova que é o único */
function cadastroDoSku(lista, sku) {
  if (itens(lista).length >= CADASTROS_POR_CODIGO) return { produto: null, motivo: 'há cadastros demais com este código no Bling' };
  const { produto, motivo } = escolher(lista, sku);
  return { produto, motivo };
}

module.exports = { escolher, cadastroDoSku, mesmoCodigo, cod, POR_BUSCA, CADASTROS_POR_CODIGO };
