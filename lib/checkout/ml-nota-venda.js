'use strict';
/* lib/checkout/ml-nota-venda.js — 29/11

   "OK" NAS OBSERVAÇÕES DA VENDA NO MERCADO LIVRE. Pedido do dono: depois de tratar a nota de uma venda cancelada (devolução
   emitida ou nota cancelada) pelo checkout, "informar por API e escrever OK ali nas observações … depois que eu tiver olhando
   no mlivre, se tiver cancelada e eu ver o OK, eu saberei que aquela venda já teve a NF devolução ou o cancelamento feito".

   A API (developers.mercadolivre.com.br/pt-br/notas-de-ordens): GET/POST https://api.mercadolibre.com/orders/{id}/notes,
   corpo { note } (até 300 caracteres). O número guardado no Bling pode ser o PACK (carrinho): /orders/{n} dá 404, e as vendas
   dele vêm de /packs/{n} — a nota vai em cada venda do pack.

   anotar({ garantirTokenML, numeroLoja, texto, fetch? }) → NUNCA rejeita:
     { ok: true, vendas: [ids], anotadas: n, ja_tinha: n }
     { ok: false, etapa, erro }     etapa: sem_peca | sem_numero | sem_token | venda | pack | nota_<http> | erro
   Não repete: venda que já tem uma nota com o MESMO texto é contada em `ja_tinha` e não ganha outra.
   É um AVISO pro dono, não parte do tratamento fiscal: quem chama não desfaz nada se isto falhar — só diz. */

const BASE = 'https://api.mercadolibre.com';
const LIMITE = 300;
const VENDAS_MAX = 10;   /* um pack com mais vendas que isto não é anotado pela metade */

/* as notas que uma resposta do GET traz, em qualquer das formas que a API usa ([{ results: [...] }], { results: [...] }, [...]) */
function notasDe(d) {
  const out = [];
  const cata = (x, fundo) => {
    if (!x || fundo > 3) return;
    if (Array.isArray(x)) { x.forEach((y) => cata(y, fundo + 1)); return; }
    if (typeof x !== 'object') return;
    if (typeof x.note === 'string') out.push(x.note);
    if (x.results) cata(x.results, fundo + 1);
  };
  cata(d, 0);
  return out;
}

async function anotar(o) {
  o = o || {};
  try {
    if (typeof o.garantirTokenML !== 'function') return { ok: false, etapa: 'sem_peca', erro: 'esta empresa não passa o token do Mercado Livre' };
    const n = String(o.numeroLoja == null ? '' : o.numeroLoja).trim();
    if (!/^\d{6,20}$/.test(n)) return { ok: false, etapa: 'sem_numero', erro: 'o pedido está sem o número da venda no Mercado Livre' };
    const texto = String(o.texto == null ? '' : o.texto).replace(/\s+/g, ' ').trim().slice(0, LIMITE);
    if (!texto) return { ok: false, etapa: 'sem_texto', erro: 'nota vazia' };
    let token = null;
    try { token = await o.garantirTokenML(); } catch (e) { token = null; }
    if (!token) return { ok: false, etapa: 'sem_token', erro: 'sem token do Mercado Livre' };
    const busca = o.fetch || require('node-fetch');
    const ida = async (metodo, caminho, corpo) => {
      try {
        const r = await busca(BASE + caminho, { method: metodo, timeout: 15000, headers: Object.assign({ Authorization: 'Bearer ' + token }, corpo ? { 'Content-Type': 'application/json' } : {}), body: corpo ? JSON.stringify(corpo) : undefined });
        if (!r) return { http: 0 };
        let d = null; try { d = await r.json(); } catch (e) { d = null; }
        return { ok: !!r.ok, http: r.status || 0, d };
      } catch (e) { return { http: 0 }; }
    };
    /* quais vendas: o número é a venda, ou o pack dela */
    let vendas = [n];
    const v = await ida('GET', '/orders/' + n);
    if (!v.ok) {
      if (v.http !== 404) return { ok: false, etapa: 'venda', erro: 'o Mercado Livre respondeu ' + v.http + ' ao ler a venda' };
      const pk = await ida('GET', '/packs/' + n);
      vendas = pk.ok && pk.d && Array.isArray(pk.d.orders) ? pk.d.orders.map((x) => String(x && x.id != null ? x.id : x)).filter((x) => /^\d{6,20}$/.test(x)) : [];
      if (!vendas.length) return { ok: false, etapa: 'pack', erro: 'não achei essa venda no Mercado Livre (' + (pk.http || 404) + ')' };
      if (vendas.length > VENDAS_MAX) return { ok: false, etapa: 'pack', erro: 'carrinho com ' + vendas.length + ' vendas — não anoto por aqui' };
    }
    let anotadas = 0, jaTinha = 0;
    for (const id of vendas) {
      const tem = await ida('GET', '/orders/' + id + '/notes');
      /* não consegui LER as notas: não escrevo às cegas (viraria uma nota repetida a cada toque) */
      if (!tem.ok) return { ok: false, etapa: 'nota_' + tem.http, erro: 'o Mercado Livre respondeu ' + tem.http + ' ao ler as observações da venda', vendas, anotadas, ja_tinha: jaTinha };
      if (notasDe(tem.d).some((t) => String(t).replace(/\s+/g, ' ').trim() === texto)) { jaTinha++; continue; }
      const p = await ida('POST', '/orders/' + id + '/notes', { note: texto });
      if (!p.ok) return { ok: false, etapa: 'nota_' + p.http, erro: 'o Mercado Livre respondeu ' + p.http + ' ao gravar a observação', vendas, anotadas, ja_tinha: jaTinha };
      anotadas++;
    }
    return { ok: true, vendas, anotadas, ja_tinha: jaTinha };
  } catch (e) { return { ok: false, etapa: 'erro', erro: 'não consegui anotar no Mercado Livre' }; }
}

module.exports = { anotar, notasDe, LIMITE, VENDAS_MAX };
