'use strict';
/* lib/drive-imagens-kit-fotos.js — copia as fotos do produto de origem pro kit (tela Criar kits, todas as empresas).
   O dono, 29/12/2026, criando os kits 3x e 4x das lixas: "acho legal adicionar aqui, também por cada kit no topo quando cria, se deseja copiar a foto do produto original".
     · quem escolhe é a pessoa, kit por kit; serve também pro kit que JÁ existe e está sem foto;
     · as fotos vão iguais, na mesma ordem. No pai com variações, cada variação do kit leva as da variação de que ela é feita (o grão 40, as do grão 40); a que não tem foto
       própria leva as do produto pai, como no envio do Drive (lib/drive-imagens-envio);
     · só no kit que é mesmo feito daquele produto: o SKU pode ser de outra coisa que já existe. No de variações, as fotos do pai só entram depois de conferir TODAS as
       variações dele (Codex, #2510); a variação que não é N x uma do pai fica;
     · produto que já tem foto NÃO é mexido: as do K10G ele fez uma por uma. Por isso repetir é seguro, e continua de onde parou;
     · só vai a foto por link (as que o painel manda do Drive). A que foi subida direto no Bling tem link que vence: copiada, sumiria do anúncio dias depois. Fica dito;
     · são umas 5 consultas ao Bling por produto (7, quando a foto só entra pelo campo oficial da API: lib/drive-imagens-bling): vai de LOTE em LOTE, e a tela pede o próximo
       (`proximo`). Quem grava e lê de volta é o `atualizarImagens` das imagens;
     · (31/12) o Bling aceitou e a foto não ficou: a tela diz "a foto não entrou" com o que o Bling respondeu (o aviso dele), e não mais "não consegui conferir";
     · (31/12) a variação EXTRA, sem composição (a "A COMBINAR" das lixas, lib/drive-imagens-kit-extra), é do kit: não impede as fotos do pai do kit, e leva as do produto pai.
     · (01/01/2027) TROCAR (`trocar: true`): o dono pôs fotos provisórias em 36 kits ("essas fotos fiz só meia boca pra aparecer no bling. depois pra exportar pro mlivre a gente vai
       melhorar"), e a cópia não mexe em quem já tem foto. Só quando a pessoa pede trocar, as do kit saem e entram as da origem, com as MESMAS conferências da cópia. Quem já está com
       as mesmas não é gravado (`jaIgual`). Foto subida direto no Bling, no kit ou na origem, não dá pra trocar por link: não mexe e diz. E no 1º erro PARA (`parou`): trocar apaga o
       que havia, e um Bling que aceita e não grava deixaria os kits todos sem foto. */
const EXTRA = require('./drive-imagens-kit-extra');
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

/* o único componente do kit → { id, qtd } ou null */
const componente = (K, p) => { const c = K.componentesDe(p); return c.length === 1 ? { id: String(((c[0].produto || c[0].componente) || {}).id), qtd: K.num(c[0].quantidade) } : null; };
/** De que variação do pai esta do kit é feita (N dela, e mais nada) → a variação, ou null. */
function variacaoDe(K, x, base, vezes) { const c = componente(K, x); return (c && c.qtd === vezes && filhas(base).find((v) => String(v.id) === c.id)) || null; }
const nomeDe = (f) => String((f.variacao || {}).nome || f.codigo || f.id);
const nomeVar = (p) => String(((p && p.variacao) || {}).nome || '').trim();

/** @param {{ bling: any, rotulo: string, emCurso: Set<string>, K: { num: any, componentesDe: any } }} o */
function criar({ bling, rotulo, emCurso, K }) {
  /** Quem diz se uma variação do kit é uma extra, sem composição, numa cópia. `f`: ela na lista do kit (o cadastro lido nem sempre traz o nome). Os nomes das variações do
      pai vêm RESOLVIDOS (`drive-imagens-kit-extra › nomesDoPai`), uma vez por cópia e só quando aparece uma variação sem composição: a lista sem nome não faz de ninguém
      uma extra (Codex #2613). */
  const juizDe = (base) => { let nomes = null; return async (x, f) => { if (!x || x.formato === 'E' || K.componentesDe(x).length) return false; if (!nomes) nomes = await EXTRA.nomesDoPai(bling, base); return EXTRA.ehExtra(K, x, nomeVar(x) || nomeVar(f), nomes); }; };
  /** As fotos de UM produto do kit. `alvo` já lido; `fonte`: o produto de origem dele. */
  async function por(alvo, fonte, base, trocar) {
    const tem = quantas(alvo); if (tem && !trocar) return { jaTinha: tem };
    const proprias = linksDe(fonte), links = proprias.length || dentroDe(fonte) ? proprias : linksDe(base), dentro = links === proprias ? dentroDe(fonte) : dentroDe(base);
    if (!links.length) return { semFoto: dentro ? 'as fotos do ' + fonte.codigo + ' foram subidas direto no Bling, e essas não dá pra copiar' : 'o ' + fonte.codigo + ' está sem foto no Bling' };
    if (trocar && tem) {
      if (dentroDe(alvo)) return { semFoto: 'tem foto subida direto no Bling, e essa não dá pra trocar por aqui: não mexi' };
      if (dentro) return { semFoto: 'a origem tem foto subida direto no Bling, que não dá pra copiar: não troquei' };
      const eram = linksDe(alvo); if (eram.length === links.length && eram.every((l, i) => l === links[i])) return { jaIgual: tem };
    }
    await bling.atualizarImagens(alvo.id, links);
    return dentro ? { copiadas: links.length, faltou: dentro } : { copiadas: links.length };
  }

  async function daVariacao(f, lida, base, vezes, ehExtra, trocar) {
    const alvo = lida || await bling.buscarProdutoPorId(f.id); if (!alvo) return { erro: 'o Bling não devolveu esta variação' };
    const v = variacaoDe(K, alvo, base, vezes); if (!v && await ehExtra(alvo, f)) return por(alvo, base, base, trocar);   /* a extra: as do produto pai */
    if (!v) return { semFoto: 'não é ' + vezes + ' x uma variação do ' + base.codigo + ': não mexo' };
    if (quantas(alvo) && !trocar) return { jaTinha: quantas(alvo) };
    const fonte = await bling.buscarProdutoPorId(v.id); if (!fonte) return { erro: 'o Bling não devolveu o ' + (v.codigo || v.id) };
    return por(alvo, fonte, base, trocar);
  }

  /** O kit com variações é mesmo deste pai? Lê todas → { lidas, erro } (nenhuma é) ou { lidas, pai: por que o pai do kit fica sem }. */
  async function conferirTodas(fs, sku, base, vezes, ehExtra) {
    const lidas = new Map(), outras = [], naoLeu = []; let boas = 0;
    for (const f of fs) {
      const x = await bling.buscarProdutoPorId(f.id).catch(() => null); if (!x) { naoLeu.push(nomeDe(f)); continue; }
      lidas.set(f.id, x); if (variacaoDe(K, x, base, vezes)) boas++; else if (!(await ehExtra(x, f))) outras.push(nomeDe(f));
    }
    if (naoLeu.length) return boas ? { lidas, pai: { erro: 'não consegui ler no Bling: ' + naoLeu.join(', ') } } : { erro: 'não consegui ler as variações do ' + sku + ' no Bling' };
    if (!boas) return { erro: 'o ' + sku + ' do Bling não é ' + vezes + ' x ' + base.codigo + ': não mexo nele' };
    return { lidas, pai: outras.length ? { semFoto: 'tem variação que não é ' + vezes + ' x uma do ' + base.codigo + ' (' + outras.join(', ') + '): confira o kit no Bling' } : null };
  }

  /** Copia as de LOTE produtos do kit, a partir de `desde` → { total, proximo: número | null, itens: [{ qual, copiadas?, faltou?, jaTinha?, jaIgual?, semFoto?, erro? }], parou? } | { erro }. `trocar`: também em quem já tem foto */
  async function copiar(base, sku, vezes, desde, quem, trocar = false) {
    const chave = sku.toUpperCase(), i0 = Number.isInteger(desde) && desde > 0 ? desde : 0;
    if (emCurso.has(chave)) return { erro: 'este SKU já está sendo gravado agora' };
    emCurso.add(chave);
    try {
      const r = await bling.buscarProdutoPorCodigo(sku); if (!r.encontrado) return { erro: 'o ' + sku + ' não existe no Bling' };
      const kit = await bling.buscarProdutoPorId(r.id); if (!kit) return { erro: 'o Bling não devolveu o ' + sku };
      const fs = filhas(kit), c = componente(K, kit), V = base.formato === 'V', ehExtra = juizDe(base);
      if (!V && (!c || c.id !== String(base.id) || c.qtd !== vezes)) return { erro: 'o ' + sku + ' do Bling não é ' + vezes + ' x ' + base.codigo + ': não mexo nele' };
      const t = V && !i0 ? await conferirTodas(fs, sku, base, vezes, ehExtra) : { lidas: new Map() }; if (t.erro) return { erro: t.erro };
      const alvos = [null].concat(V ? fs : []), itens = []; let parou = false;
      for (const f of alvos.slice(i0, i0 + LOTE)) {
        const qual = f ? nomeDe(f) : kit.codigo;
        /* (31/12) conferido e a foto não está lá: diz que NÃO entrou, com o que o Bling respondeu (lib/drive-imagens-bling › oQueDisse); o resto (o Bling caiu no meio) é "não
           consegui conferir" */
        try { itens.push(Object.assign({ qual }, f ? await daVariacao(f, t.lidas.get(f.id), base, vezes, ehExtra, trocar) : ((trocar || !quantas(kit)) && t.pai) || await por(kit, base, base, trocar))); }
        catch (e) { const t = String(e.message); itens.push({ qual, erro: e.naoGravou ? 'a foto não entrou: ' + t.slice(0, 560) : 'não consegui conferir se a foto entrou (' + t.slice(0, 140) + ')' }); }
        if (trocar && itens[itens.length - 1].erro) { parou = true; break; }
      }
      const n = itens.filter((x) => x.copiadas).length; if (n) console.log('[' + rotulo + ' KIT] ' + quem + (trocar ? ' trocou' : ' copiou') + ' as fotos do ' + base.codigo + ' pro ' + sku + ': ' + n + ' produto(s)');
      return Object.assign({ total: alvos.length, proximo: !parou && i0 + LOTE < alvos.length ? i0 + LOTE : null, itens }, parou ? { parou } : {});
    } finally { emCurso.delete(chave); }
  }
  return { copiar };
}
module.exports = { criar, origem, quantas, variacaoDe, LOTE };
