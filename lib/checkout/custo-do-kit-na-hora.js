'use strict';
/* ═══ O CUSTO DO KIT QUE ACABOU DE NASCER: A SOMA DOS COMPONENTES, NA HORA (28/12/2026) ═══

   O dono, com sete kits de ganchos na grade da Esteira (K10G a K50G) e "Nenhum preço preenchido… falta custo" em todos: "pq deu erro nessa esteira? é um produto KIT a maioria,
   estoque virtual". O custo do dashboard só nasce pro produto que já vendeu (lib/checkout/custo-sync), a planilha guardada não conhece o kit novo, e a grade só lê o fornecedor do
   próprio kit, que nasce sem. O componente (K5G, R$ 1,27) tinha custo o tempo todo.

   Aqui: o SKU → o cadastro ativo (a mesma regra dos checkouts, lib/checkout/produto-ativo) → a composição → a soma, pela regra da casa (lib/custo-composicao): o custo do dashboard
   de cada componente, pelo SKU ou pelo ID; sem ele, o do cadastro do componente. Falta o custo de UM componente: não há número, e a resposta diz qual. O fornecedor cadastrado no
   kit não serve de reserva: na API ele já veio com outro valor (o caso do 10xE14, em custo-sync).

   Só leitura no Bling, e só quando nenhuma outra fonte tem o custo: duas consultas por kit (mais uma por componente fora do dashboard), a soma
   guardada por 10 minutos (o "falta o custo do componente", só por 30 segundos: quem acabou de lançar o custo tenta de novo).

     criar({ agora?, prazoMs? }) → { deSku({ sku, blingGet, banco }) → Promise { valor, fonte } | { motivo } | null (não é kit) }   — nunca lança */
const COMP = require('../custo-composicao'), { resolverProdutoPorSku } = require('./produto-ativo');
const VALE_MS = 10 * 60000, FALTA_VALE_MS = 30000, PRAZO_MS = 20000, MAX_GUARDADOS = 500;
const txt = (v) => String(v == null ? '' : v).trim(), igual = (a, b) => txt(a).toUpperCase() === txt(b).toUpperCase();
const NAO_RESPONDEU = 'o Bling não respondeu a composição do kit agora: tente de novo em um minuto';
class Passa extends Error {}   /* o Bling não respondeu: não se guarda, a próxima tenta de novo */

async function ler({ sku, blingGet, banco }) {
  const pegar = async (q) => { try { const r = await blingGet(q); return r || { ok: false }; } catch (e) { return { ok: false }; } };
  const achou = await resolverProdutoPorSku(sku, pegar, 10);
  if (!achou.produto || !achou.produto.id) { if (achou.inconclusivo) throw new Passa(NAO_RESPONDEU); return { motivo: 'o SKU não foi achado no Bling' }; }
  if (!igual(achou.produto.codigo, sku)) return { motivo: 'o SKU não foi achado no Bling' };   /* a busca do Bling pode trazer outro produto */
  const d = await pegar('/produtos/' + achou.produto.id), prod = d.ok && d.data && d.data.data; if (!prod) throw new Passa(NAO_RESPONDEU);
  const comps = COMP.componentesDe(prod); if (!comps) return null;
  if (comps.length > COMP.TETO_COMPONENTES) return { motivo: 'o kit tem ' + comps.length + ' componentes, mais do que a conta soma (' + COMP.TETO_COMPONENTES + ')' };

  const nomes = new Map(), ctx = { banco, memo: new Map(), consultarProduto: async (id) => {
    const r = await pegar('/produtos/' + id), p = r.ok && r.data && r.data.data; if (!p) return { ok: false };
    nomes.set(txt(id), txt(p.codigo) || txt(p.nome));
    /* o componente com o custo lançado à mão no dashboard está lá pelo SKU, sem o ID: a composição só trouxe o ID */
    const cu = COMP.custoDoBanco(banco, Object.keys(banco || {}).find((k) => igual(k, p.codigo)), null);
    return { ok: true, produto: cu != null ? { fornecedor: { precoCusto: cu } } : p };
  } };
  const noBanco = (id) => Object.keys(banco || {}).find((k) => banco[k] && txt(banco[k].id) === txt(id)), partes = []; let soma = 0;
  for (const cp of comps) {
    const id = (cp.produto && cp.produto.id) || cp.idProduto || cp.id || null, qtd = Number(cp.quantidade != null ? cp.quantidade : cp.qtd), r = await COMP.custoDeComponente(cp, ctx);
    const nome = txt((cp.produto && cp.produto.codigo) || cp.codigo) || nomes.get(txt(id)) || noBanco(id) || 'um componente';
    if (r.falhaConsulta) throw new Passa(NAO_RESPONDEU);
    if (r.custo == null) return { motivo: 'o componente ' + nome + ' do kit está sem custo no dashboard e no Bling' };
    if (!(qtd > 0)) return { motivo: 'a composição do kit no Bling está sem a quantidade de ' + nome };
    soma += r.custo * qtd; partes.push(String(qtd).replace('.', ',') + ' × ' + nome);
  }
  const valor = Math.round(soma * 100) / 100; if (!(valor > 0)) return { motivo: 'a soma dos componentes do kit deu zero' };
  return { valor, fonte: 'a soma dos componentes do kit (' + partes.slice(0, 4).join(' + ') + (partes.length > 4 ? ' + ' + (partes.length - 4) + ' outro(s)' : '') + ')' };
}

function criar(o) {
  const agora = (o && o.agora) || (() => Date.now()), prazo = Number(o && o.prazoMs) > 0 ? Number(o.prazoMs) : PRAZO_MS, guardados = new Map(), voos = new Map();
  async function deSku(q) {
    const sku = txt(q && q.sku), k = sku.toUpperCase(); if (!sku || typeof q.blingGet !== 'function') return null;
    const g = guardados.get(k); if (g && agora() - g.em >= 0 && agora() - g.em < (g.r && g.r.motivo ? FALTA_VALE_MS : VALE_MS)) return g.r;
    if (!voos.has(k)) voos.set(k, ler({ sku, blingGet: q.blingGet, banco: q.banco || {} }).then((r) => { if (guardados.size >= MAX_GUARDADOS) guardados.clear(); guardados.set(k, { em: agora(), r }); return r; })
      .catch((e) => ({ motivo: e instanceof Passa ? e.message : 'não consegui ler a composição do kit' })).finally(() => voos.delete(k)));
    /* quem espera tem prazo; a leitura segue, e a próxima pergunta já acha a resposta */
    let relogio = null; try { return await Promise.race([voos.get(k), new Promise((ok) => { relogio = setTimeout(() => ok({ motivo: NAO_RESPONDEU }), prazo); })]); } finally { clearTimeout(relogio); }
  }
  return { deSku };
}
module.exports = { criar, VALE_MS, FALTA_VALE_MS };
