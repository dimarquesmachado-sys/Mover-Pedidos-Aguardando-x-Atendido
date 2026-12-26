'use strict';
/* lib/magalu-sem-comprador.js — A RESPOSTA CRUA DO MAGALU SEM O COMPRADOR (26/12/2026).

   As sondas do /magalu existem pra ver o que a API devolve de verdade, e algumas devolviam o pedido inteiro: nome, CPF, endereço e telefone de quem comprou
   (`pedido_cru` da sonda-listagem, `shipping` e as respostas do &fundo=1, a amostra do &raw=1). Só o admin as abre, mas o resultado é colado em conversa e em
   print. A regra da casa: "Rotas e sondas nunca devolvem dado pessoal nem credencial" (CLAUDE.md).

   semComprador(x) → uma cópia, com o VALOR de todo campo de pessoa ou de endereço trocado por "(omitido)", em qualquer profundidade; o nome do campo fica, que é o
   que a sonda quer saber. Nome de produto (`info.name`), de transportadora (`provider.name`) e de situação (`status.name`) não são de pessoa e continuam. */
const OMITIDO = '(omitido)';
const DE_PESSOA = /customer|buyer|consumer|client|person|recipient|receiver|received_?by|contact|billing|address|street|neighbou?rhood|district|complement|landmark|zip|postal|document|cpf|cnpj|phone|mobile|whats|mail|birth|gender|nickname|full_?name|first_?name|last_?name|tax_?id|geoloc|coordinates|latitude|longitude/i;
/* o que pode ser de pessoa também dentro de um texto solto: CPF, CNPJ e e-mail. Número comprido sem pontuação não entra: é pedido, nota ou protocolo */
const NO_TEXTO = [[/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, OMITIDO], [/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, OMITIDO], [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, OMITIDO]];

function semComprador(x, nivel) {
  const n = nivel || 0;
  if (typeof x === 'string') return NO_TEXTO.reduce((s, [re, por]) => s.replace(re, por), x);
  if (!x || typeof x !== 'object') return x;
  if (n > 40) return OMITIDO;   /* fundo demais pra conferir: não sai */
  if (Array.isArray(x)) return x.map((v) => semComprador(v, n + 1));
  const s = {};
  for (const k of Object.keys(x)) { const v = x[k]; s[k] = DE_PESSOA.test(k) && v != null && v !== '' && typeof v !== 'boolean' ? OMITIDO : semComprador(v, n + 1); }
  return s;
}
module.exports = { semComprador, OMITIDO };
