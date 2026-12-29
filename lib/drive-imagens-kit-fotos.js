'use strict';
/* lib/drive-imagens-kit-fotos.js — copia as fotos do produto de origem pro kit (tela Criar kits, todas as empresas).
   O dono, 29/12/2026, criando os kits 3x e 4x das lixas: "acho legal adicionar aqui, também por cada kit no topo quando cria, se deseja copiar a foto do produto original".
     · quem escolhe é a pessoa, kit por kit; serve também pro kit que JÁ existe e está sem foto;
     · as fotos vão iguais, na mesma ordem. No pai com variações, cada variação do kit leva as da variação de que ela é feita (o grão 40, as do grão 40); a que não tem foto
       própria leva as do produto pai, como no envio do Drive (lib/drive-imagens-envio);
     · produto que já tem foto NÃO é mexido: as do K10G ele fez uma por uma. Por isso repetir é seguro, e continua de onde parou;
     · só vai a foto por link (as que o painel manda do Drive). A que foi subida direto no Bling tem link que vence: copiada, sumiria do anúncio dias depois. Fica dito;
     · são umas 5 consultas ao Bling por produto: vai de LOTE em LOTE, e a tela pede o próximo (`proximo`). Quem grava e lê de volta é o `atualizarImagens` das imagens. */
const LOTE = 6;
const lista = (p, qual) => ((((p && p.midia) || {}).imagens || {})[qual] || []).filter(Boolean);
const linksDe = (p) => lista(p, 'externas').map((x) => String(x.link || '').trim()).filter((l) => /^https?:\/\//i.test(l));
const dentroDe = (p) => lista(p, 'internas').length;
/** Quantas fotos o produto tem, de qualquer tipo. */
const quantas = (p) => lista(p, 'externas').filter((x) => x.link).length + dentroDe(p);
const filhas = (p) => (p && p.formato === 'V' && Array.isArray(p.variacoes) ? p.variacoes : []).filter((v) => v && v.id);

/** O que a origem tem pra copiar, pra tela → { n, capa } ou { n: 0, motivo }. `ps`: o produto pai e, se tem, as variações dele. */
function origem(ps) {
  const com = ps.find((p) => linksDe(p).length);
  if (com) return { n: linksDe(com).length, capa: linksDe(com)[0] };
  return { n: 0, motivo: ps.some(dentroDe) ? 'as fotos do ' + ps[0].codigo + ' foram subidas direto no Bling, e essas não dá pra copiar' : 'o ' + ps[0].codigo + ' está sem foto no Bling' };
}

/** @param {{ bling: any, rotulo: string, emCurso: Set<string>, K: { num: any, componentesDe: any } }} o */
function criar({ bling, rotulo, emCurso, K }) {
  /* o único componente do kit → { id, qtd } ou null */
  const componente = (p) => { const c = K.componentesDe(p); return c.length === 1 ? { id: String(((c[0].produto || c[0].componente) || {}).id), qtd: K.num(c[0].quantidade) } : null; };

  /** As fotos de UM produto do kit. `alvo` já lido; `fonte`: o produto de origem dele. */
  async function por(alvo, fonte, base) {
    const tem = quantas(alvo); if (tem) return { jaTinha: tem };
    const proprias = linksDe(fonte), links = proprias.length || dentroDe(fonte) ? proprias : linksDe(base), dentro = links === proprias ? dentroDe(fonte) : dentroDe(base);
    if (!links.length) return { semFoto: dentro ? 'as fotos do ' + fonte.codigo + ' foram subidas direto no Bling, e essas não dá pra copiar' : 'o ' + fonte.codigo + ' está sem foto no Bling' };
    await bling.atualizarImagens(alvo.id, links);
    return dentro ? { copiadas: links.length, faltou: dentro } : { copiadas: links.length };
  }

  async function daVariacao(f, base, vezes) {
    const alvo = await bling.buscarProdutoPorId(f.id); if (!alvo) return { erro: 'o Bling não devolveu esta variação' };
    const c = componente(alvo), v = c && filhas(base).find((x) => String(x.id) === c.id);
    if (!v || c.qtd !== vezes) return { erro: 'não é ' + vezes + ' x uma variação do ' + base.codigo + ': não mexo' };
    if (quantas(alvo)) return { jaTinha: quantas(alvo) };
    const fonte = await bling.buscarProdutoPorId(v.id); if (!fonte) return { erro: 'o Bling não devolveu o ' + (v.codigo || v.id) };
    return por(alvo, fonte, base);
  }

  /** Copia as de LOTE produtos do kit, a partir de `desde` → { total, proximo: número | null, itens: [{ qual, copiadas?, faltou?, jaTinha?, semFoto?, erro? }] } | { erro } */
  async function copiar(base, sku, vezes, desde, quem) {
    const chave = sku.toUpperCase(), i0 = Number.isInteger(desde) && desde > 0 ? desde : 0;
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo gravado agora' };
    emCurso.add(chave);
    try {
      const r = await bling.buscarProdutoPorCodigo(sku); if (!r.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
      const kit = await bling.buscarProdutoPorId(r.id); if (!kit) return { erro: 'o Bling não devolveu o ' + sku };
      const fs = filhas(kit), c = componente(kit);
      if (base.formato === 'V' ? !fs.length : !c || c.id !== String(base.id) || c.qtd !== vezes) return { erro: 'o ' + sku + ' do Bling não é ' + vezes + ' x ' + base.codigo + ': não mexo nele' };
      const alvos = [null].concat(base.formato === 'V' ? fs : []), itens = [];
      for (const f of alvos.slice(i0, i0 + LOTE)) {
        const qual = f ? String((f.variacao || {}).nome || f.codigo || f.id) : kit.codigo;
        try { itens.push(Object.assign({ qual }, f ? await daVariacao(f, base, vezes) : await por(kit, base, base))); }
        catch (e) { itens.push({ qual, erro: 'não consegui conferir se a foto entrou (' + String(e.message).slice(0, 140) + ')' }); }
      }
      const n = itens.filter((x) => x.copiadas).length; if (n) console.log('[' + rotulo + ' KIT] ' + quem + ' copiou as fotos do ' + base.codigo + ' pro ' + sku + ': ' + n + ' produto(s)');
      return { total: alvos.length, proximo: i0 + LOTE < alvos.length ? i0 + LOTE : null, itens };
    } finally { emCurso.delete(chave); }
  }
  return { copiar };
}
module.exports = { criar, origem, quantas, LOTE };
