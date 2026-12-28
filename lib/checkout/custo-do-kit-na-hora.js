'use strict';
/* ═══ O CUSTO DO KIT QUE ACABOU DE NASCER: A SOMA DOS COMPONENTES, NA HORA (28/12/2026) ═══

   O dono, com sete kits de ganchos na grade da Esteira (K10G a K50G) e "Nenhum preço preenchido… falta custo" em todos: "pq deu erro nessa esteira? é um produto KIT a maioria,
   estoque virtual". O custo do dashboard só nasce pro produto que já vendeu (lib/checkout/custo-sync), a planilha guardada não conhece o kit novo, e a grade só lê o fornecedor do
   próprio kit, que nasce sem. O componente (K5G, R$ 1,27) tinha custo o tempo todo.

   Aqui: o SKU → o cadastro ativo (a mesma regra dos checkouts, lib/checkout/produto-ativo) → a composição → a soma. O custo de cada componente, nesta ordem:
     1. o do dashboard, HOJE (`custoDe`, a mesma conta que responde pelo produto sozinho: a vigência, o lançado à mão, o de-para);
     2. o componente que também é kit: a soma dos componentes DELE. Não o fornecedor dele: na API, o do kit já veio com outro valor (o 10xE14, em custo-sync);
     3. o produto simples: o custo do cadastro dele.
   (Codex, #2273) ou fecha inteira ou não há número: falta o custo de um, em qualquer camada, e a resposta diz qual. Por isso não é `decidirCustoDoProduto`
   (lib/custo-composicao), que pra não apagar o custo do dashboard aceita reservas.

   Só leitura no Bling, e só quando nenhuma outra fonte tem o custo: duas consultas por kit (mais uma por componente fora do dashboard), a soma
   guardada por 10 minutos (o "falta o custo do componente", só por 30 segundos: quem acabou de lançar o custo tenta de novo).

     criar({ agora?, prazoMs? }) → { deSku({ sku, blingGet, banco, custoDe }) → Promise { valor, fonte } | { motivo } | null (não é kit) }   — nunca lança
       banco: os custos do dashboard ({ SKU: { id, … } }), pra achar o SKU do componente, que na composição vem só com o ID; custoDe(sku) → número | null */
const { componentesDe, TETO_COMPONENTES } = require('../custo-composicao'), { resolverProdutoPorSku } = require('./produto-ativo');
const VALE_MS = 10 * 60000, FALTA_VALE_MS = 30000, PRAZO_MS = 20000, MAX_GUARDADOS = 500, MAX_CAMADAS = 3, MAX_CONSULTAS = 40;
const txt = (v) => String(v == null ? '' : v).trim(), igual = (a, b) => txt(a).toUpperCase() === txt(b).toUpperCase(), pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
const NAO_RESPONDEU = 'o Bling não respondeu a composição do kit agora: tente de novo em um minuto';
class Passa extends Error {}   /* o Bling não respondeu: não se guarda, a próxima tenta de novo */
class Falta extends Error {}   /* o Bling respondeu, e a conta não fecha: o porquê vai pra tela */

async function ler({ sku, blingGet, banco, custoDe, vidaMs }) {
  const corte = new AbortController(); let acaba = null; const fim = new Promise((ok) => { acaba = ok; }), relogio = setTimeout(() => { corte.abort(); acaba({ ok: false }); }, vidaMs);
  try { return await somarOKit({ sku, banco, custoDe, pegar: async (q) => { try { return (await Promise.race([corte.signal.aborted ? { ok: false } : blingGet(q, 3, corte.signal), fim])) || { ok: false }; } catch (e) { return { ok: false }; } } }); } finally { clearTimeout(relogio); }
}
async function somarOKit({ sku, pegar, banco, custoDe }) {
  let consultas = 0; const cadastros = new Map();
  const cadastro = async (id) => {
    const k = txt(id); if (cadastros.has(k)) return cadastros.get(k);
    if (++consultas > MAX_CONSULTAS) throw new Falta('o kit tem componentes demais pra somar aqui');
    const r = await pegar('/produtos/' + k), p = r.ok && r.data && r.data.data; if (!p) throw new Passa(NAO_RESPONDEU);
    cadastros.set(k, p); return p;
  };
  /* o SKU do ID, pelo dashboard; dois SKUs com o mesmo ID (o produto que mudou de nome): quem diz é o Bling */
  const skuDoId = (id) => { const ks = Object.keys(banco).filter((k) => !k.startsWith('_') && banco[k] && txt(banco[k].id) === txt(id)); return ks.length === 1 ? ks[0] : ''; };
  const custoDoComponente = async (cp, camada) => {
    const id = txt((cp.produto && cp.produto.id) || cp.idProduto || cp.id), dito = txt((cp.produto && cp.produto.codigo) || cp.codigo) || (id && skuDoId(id)), c1 = dito ? pos(custoDe(dito)) : null;
    if (c1 != null) return { custo: c1, nome: dito };
    if (!id) throw new Falta('o componente ' + (dito || 'sem código') + ' do kit está sem custo no dashboard');
    const p = await cadastro(id), nome = txt(p.codigo) || dito || txt(p.nome) || 'ID ' + id, c2 = txt(p.codigo) ? pos(custoDe(txt(p.codigo))) : null; if (c2 != null) return { custo: c2, nome };
    const dele = componentesDe(p); if (dele) { if (camada >= MAX_CAMADAS) throw new Falta('o kit tem kit dentro de kit demais (' + nome + ')'); return { custo: (await somar(dele, camada + 1)).soma, nome }; }
    const f = p.fornecedor || {}, c3 = [f.precoCusto, f.precoCompra, p.precoCusto, p.custo].map(pos).find((n) => n != null);
    if (c3 == null) throw new Falta('o componente ' + nome + ' do kit está sem custo no dashboard e no Bling');
    return { custo: c3, nome };
  };
  const somar = async (comps, camada) => {
    if (comps.length > TETO_COMPONENTES) throw new Falta('o kit tem ' + comps.length + ' componentes, mais do que a conta soma (' + TETO_COMPONENTES + ')');
    let soma = 0; const partes = [];
    for (const cp of comps) {
      const c = await custoDoComponente(cp, camada), qtd = pos(cp.quantidade != null ? cp.quantidade : cp.qtd);
      if (qtd == null) throw new Falta('a composição do kit no Bling está sem a quantidade de ' + c.nome);
      soma += c.custo * qtd; partes.push(String(qtd).replace('.', ',') + ' × ' + c.nome);
    }
    return { soma, partes };
  };

  const achou = await resolverProdutoPorSku(sku, pegar, 10);
  if (!achou.produto || !achou.produto.id) { if (achou.inconclusivo) throw new Passa(NAO_RESPONDEU); throw new Falta('o SKU não foi achado no Bling'); }
  if (!igual(achou.produto.codigo, sku)) throw new Falta('o SKU não foi achado no Bling');   /* a busca do Bling pode trazer outro produto */
  const comps = componentesDe(await cadastro(achou.produto.id)); if (!comps) return null;
  const { soma, partes } = await somar(comps, 1), valor = Math.round(soma * 100) / 100; if (!(valor > 0)) throw new Falta('a soma dos componentes do kit deu menos de um centavo');
  return { valor, fonte: 'a soma dos componentes do kit (' + partes.slice(0, 4).join(' + ') + (partes.length > 4 ? ' + ' + (partes.length - 4) + ' outro(s)' : '') + ')' };
}

function criar(o) {
  const agora = (o && o.agora) || (() => Date.now()), prazo = Number(o && o.prazoMs) > 0 ? Number(o.prazoMs) : PRAZO_MS, guardados = new Map(), voos = new Map();
  async function deSku(q) {
    const sku = txt(q && q.sku), k = sku.toUpperCase(); if (!sku || typeof q.blingGet !== 'function' || typeof q.custoDe !== 'function') return null;
    const g = guardados.get(k); if (g && agora() - g.em >= 0 && agora() - g.em < (g.r && g.r.motivo ? FALTA_VALE_MS : VALE_MS)) return g.r;
    if (!voos.has(k)) voos.set(k, ler({ sku, blingGet: q.blingGet, banco: q.banco || {}, custoDe: q.custoDe, vidaMs: prazo * 2 }).catch((e) => { if (e instanceof Falta) return { motivo: e.message }; throw e; }).then((r) => { if (guardados.size >= MAX_GUARDADOS) guardados.clear(); guardados.set(k, { em: agora(), r }); return r; })
      .catch((e) => ({ motivo: e instanceof Passa ? e.message : 'não consegui ler a composição do kit' })).finally(() => voos.delete(k)));
    /* quem espera tem prazo; a leitura segue, e a próxima pergunta já acha a resposta. (Codex, #2273) A leitura também tem fim, o dobro do prazo: a consulta que
       nunca volta é cancelada, senão ficava em `voos` e toda pergunta seguinte esperava por ela, sem tentar de novo */
    let relogio = null; try { return await Promise.race([voos.get(k), new Promise((ok) => { relogio = setTimeout(() => ok({ motivo: NAO_RESPONDEU }), prazo); })]); } finally { clearTimeout(relogio); }
  }
  return { deSku };
}
module.exports = { criar, VALE_MS, FALTA_VALE_MS };
