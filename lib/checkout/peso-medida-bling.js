'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/peso-medida-bling.js — MANDA PRO BLING O PESO E A MEDIDA QUE O ADMIN CONFERIU (24/12/2026)

   O dono: "esses dados são enviados depois do Bling pros marketpalces, pode dar erro, problema de frete, infração, e problemas até de
   suspensão de conta." Por isso nada vai sozinho: é o admin que manda, produto por produto, da lista ⚖️ Peso e medida.

   doBling(sku, id) → { tem: { kg?, medida? } | null } | { erro }   ·   mandando(sku) → está indo agora?
   enviar(sku, em, quem) → { ok, sku, o_que: 'mandado' | 'ja_tinha', foi: { kg?, medida? }, aviso?, obs? } | { ok: false, st, erro, mudou? }
     1. o informado ainda é o que a tela mostrou (`em`);
     2. o produto é lido do Bling AGORA (pelo ID; sem ele, pelo código), e o código dele tem que ser este;
     3. só vai o que está VAZIO lá — o peso ou a medida que alguém já pôs no Bling não é trocado;
     4. o PATCH leva só esses campos (o mesmo PATCH parcial que a localização usa — rotas-separacao): `pesoBruto` (a peça embalada; o
        líquido fica como está — ninguém o mediu) e `dimensoes`, em centímetros;
     5. o produto é lido DE NOVO: só dá por mandado o que o Bling mostra; e confere que nome, código, preço, situação, formato e EAN
        continuam os mesmos.
   trocarMedida(sku, em, era, quem, codigo?) → { ok, sku, o_que, foi, aviso? } | { ok: false, st, erro, tem?, mudou? } — a medida do produto que NÃO COUBE
     no carrinho, tirada no checkout (lib/produto-nao-coube): esta TROCA a que está no Bling. `era` = a do Bling que o admin viu na tela; `codigo`: o
     código como está no Bling (a busca de lá olha a maiúscula). A de agora é outra: não troca, e volta com ela (`tem`) pra ele conferir. O PATCH leva só `dimensoes`; o resto da conferência é a mesma.
   A resposta que não veio não é "não gravou": mandar de novo é seguro (o que já está lá volta como `ja_tinha`).
   ═══════════════════════════════════════════════════════════════════════════════ */
const PPM = require('../produto-peso-medida'), NC = require('../produto-nao-coube');
const { pesoDe } = require('../galpao-pesos');
const { dimDoBling } = require('./medida-produto');
const { escolher, POR_BUSCA } = require('./cadastro-do-sku');

const FICAM = ['nome', 'codigo', 'preco', 'situacao', 'formato', 'tipo', 'gtin'];
const igualCodigo = (a, b) => String(a == null ? '' : a).trim().toUpperCase() === String(b == null ? '' : b).trim().toUpperCase();

function criar(o) {
  for (const n of ['CACHE_DIR', 'blingGet', 'blingWrite']) if (!o || !o[n]) throw new Error('peso-medida-bling: falta ' + n);
  const { CACHE_DIR, blingGet, blingWrite } = o, agora = o.agora || (() => Date.now());
  const nao = (st, erro, mais) => Object.assign({ ok: false, st, erro }, mais || {});
  const status = (r) => (r && r.rede && !r.limite ? 'o Bling não respondeu' : 'HTTP ' + ((r && r.status) || '?'));

  async function detalhe(id) {
    let r;
    try { r = await blingGet('/produtos/' + id); } catch (e) { return { erro: 'o Bling não respondeu' }; }
    const p = r && r.ok && r.data && r.data.data;
    if (p && p.id && p.codigo != null) return { p };
    return { erro: r && r.status === 404 ? 'o produto não existe mais no Bling' : r && r.ok ? 'o Bling respondeu de um jeito que não consegui ler' : status(r) };
  }
  /* 29/12 — QUAL CADASTRO: só o que dá pra afirmar que é o deste código (lib/checkout/cadastro-do-sku). O 1º com o código podia ser o
     EXCLUÍDO (o peso ia pra um cadastro morto e o do anúncio seguia vazio); dois válidos, não dá pra escolher. A busca do Bling diferencia
     maiúscula: a grafia pedida, toda em maiúscula e toda em minúscula */
  async function idDe(sku) {
    let porque = null;
    for (const g of new Set([sku, String(sku).toUpperCase(), String(sku).toLowerCase()])) {
      let r;
      try { r = await blingGet('/produtos?codigo=' + encodeURIComponent(g) + '&limite=' + POR_BUSCA); } catch (e) { return { erro: 'o Bling não respondeu' }; }
      if (!r || !r.ok || !r.data || !Array.isArray(r.data.data)) return { erro: status(r) };
      const { produto, provavel, motivo } = escolher(r.data.data, sku);
      if (produto) return { id: produto.id };
      if (provavel) return { erro: 'o ' + sku + ': ' + motivo };
      if (motivo && r.data.data.some((y) => y && igualCodigo(y.codigo, sku))) porque = motivo;   /* (o excluído: a outra grafia ainda pode ter o ativo) */
    }
    return { erro: porque ? 'o ' + sku + ': ' + porque : 'não achei o ' + sku + ' no Bling' };
  }

  const indo = new Set();
  async function enviar(sku, em, quem) {
    const d = PPM.daLista(CACHE_DIR, sku, em);
    if (d.recusa) return d.recusa;
    if (d.x.bling) return nao(409, 'o ' + d.k + ' já foi pro Bling', { mudou: true });
    if (indo.has(d.k)) return nao(409, 'o ' + d.k + ' já está sendo mandado — espere um instante');
    indo.add(d.k);
    try { return await mandar(d.k, d.x, em, quem); } finally { indo.delete(d.k); }
  }
  async function mandar(k, x, em, quem) {
    let id = x.id;
    if (!id) { const a = await idDe(k); if (a.erro) return nao(502, a.erro + ' — nada foi mandado'); id = a.id; }
    const antes = await detalhe(id);
    if (antes.erro) return nao(502, antes.erro + ' — nada foi mandado');
    if (!igualCodigo(antes.p.codigo, k)) return nao(409, 'no Bling, esse cadastro agora é o ' + antes.p.codigo + ', não o ' + k + ' — nada foi mandado');
    if (antes.p.pesoBruto === undefined || !antes.p.dimensoes || typeof antes.p.dimensoes !== 'object') return nao(502, 'o Bling não disse o peso e a medida de agora — nada foi mandado');
    const corpo = {}, foi = {};
    if (x.kg != null && pesoDe(antes.p.pesoBruto) == null && pesoDe(antes.p.pesoLiquido) == null) { corpo.pesoBruto = x.kg; foi.kg = x.kg; }
    if (x.medida && !dimDoBling(antes.p)) { corpo.dimensoes = { largura: x.medida.l, altura: x.medida.a, profundidade: x.medida.p, unidadeMedida: 1 }; foi.medida = Object.assign({}, x.medida); }
    const marcar = (o_que) => { const m = PPM.marcarBling(CACHE_DIR, k, em, { por: quem, o_que }, agora()); return m.ok ? Object.assign({ ok: true, sku: k, o_que, foi }) : Object.assign({}, m, o_que === 'mandado' ? { erro: 'foi pro Bling, mas ' + m.erro } : {}); };
    if (!Object.keys(corpo).length) {
      /* o que está lá pode ser OUTRO valor: não é trocado, mas o admin fica sabendo */
      const la = PPM.doBling(antes.p) || {}, m = marcar('ja_tinha');
      const outro = (x.kg != null && la.kg !== x.kg) || (x.medida && ['l', 'a', 'p'].some((c) => !la.medida || la.medida[c] !== x.medida[c]));
      return m.ok && outro ? Object.assign(m, { obs: 'o ' + k + ' já tinha outro valor no Bling, e ele não foi trocado' }) : m;
    }
    const g = await gravarEConferir(id, k, corpo, foi, antes, () => !PPM.daLista(CACHE_DIR, k, em).recusa);
    if (g.recusa) return g.recusa;
    const m = marcar('mandado');
    return m.ok && g.aviso ? Object.assign(m, { aviso: g.aviso }) : m;
  }
  /* o PATCH e a leitura depois → { recusa } | { aviso? } (gravou, e o Bling mostra) */
  async function gravarEConferir(id, k, corpo, foi, antes, aindaVale) {
    let w;
    /* (Codex #1698) o informado é conferido de novo NA HORA de escrever, em cada tentativa (a fila do porteiro pode demorar): corrigido ou
       apagado no meio, não sai o valor velho — lá, ele não seria mais trocado (o Bling já teria um) */
    try { w = await blingWrite('PATCH', '/produtos/' + id, corpo, { antesDeEscrever: aindaVale }); } catch (e) { w = { ok: false, rede: true }; }
    if (w && w.recusado) return { recusa: nao(409, 'o peso ou a medida do ' + k + ' mudou enquanto ia — nada foi mandado, confira de novo', { mudou: true }) };
    if (!w || !w.ok) {
      const e = w && w.data && w.data.error, det = e && (e.description || e.message || e.type);
      return { recusa: nao(502, (!w || w.rede || w.ambiguo || w.status === 429 ? 'o Bling não respondeu à gravação: não sei se gravou — mande de novo' : 'o Bling recusou' + (det ? ': ' + String(det).slice(0, 200) : ' (' + status(w) + ')'))) };
    }
    const dep = await detalhe(id);
    if (dep.erro) return { recusa: nao(502, 'mandei, mas não consegui conferir no Bling (' + dep.erro + ') — mande de novo pra conferir') };
    const dd = dimDoBling(dep.p), perto = (a, b) => Math.abs(a - b) < 0.0011;
    const okKg = !foi.kg || (pesoDe(dep.p.pesoBruto) != null && perto(pesoDe(dep.p.pesoBruto), foi.kg));
    const okMed = !foi.medida || (dd && dd.u === 1 && perto(dd.l, foi.medida.l) && perto(dd.a, foi.medida.a) && perto(dd.p, foi.medida.p));
    if (!okKg || !okMed) return { recusa: nao(502, 'o Bling aceitou, mas não mostra ' + (!okKg ? 'o peso' : 'a medida') + ' que mandei — confira o ' + k + ' no Bling') };
    const mudou = FICAM.concat(foi.kg != null ? [] : ['pesoBruto'], ['pesoLiquido']).filter((c) => JSON.stringify(antes.p[c]) !== JSON.stringify(dep.p[c]));
    return mudou.length ? { aviso: 'no Bling também mudou: ' + mudou.join(', ') + ' — confira o ' + k + ' lá antes de mandar outros' } : {};
  }
  async function trocarMedida(sku, em, era, quem, codigo) {
    const d = NC.daLista(CACHE_DIR, sku, em);
    if (d.recusa) return d.recusa;
    if (d.x.bling) return nao(409, 'a medida do ' + d.k + ' já foi pro Bling', { mudou: true });
    if (indo.has(d.k)) return nao(409, 'o ' + d.k + ' já está sendo mandado — espere um instante');
    indo.add(d.k);
    try { return await trocando(d.k, d.x.medida, em, era, quem, codigo || d.k); } finally { indo.delete(d.k); }
  }
  async function trocando(k, medida, em, era, quem, codigo) {
    const a = await idDe(codigo);
    if (a.erro) return nao(502, a.erro + ' — nada foi mandado');
    const antes = await detalhe(a.id);
    if (antes.erro) return nao(502, antes.erro + ' — nada foi mandado');
    if (!igualCodigo(antes.p.codigo, k)) return nao(409, 'no Bling, esse cadastro agora é o ' + antes.p.codigo + ', não o ' + k + ' — nada foi mandado');
    if (!antes.p.dimensoes || typeof antes.p.dimensoes !== 'object') return nao(502, 'o Bling não disse a medida de agora — nada foi mandado');
    const la = dimDoBling(antes.p), tem = la ? { l: la.l, a: la.a, p: la.p } : null;
    if (la && la.u !== 1) return nao(409, 'no Bling, a medida do ' + k + ' não está em centímetros — troque por lá');
    const marcar = (o_que) => { const m = NC.marcarBling(CACHE_DIR, k, em, { por: quem, o_que }, agora()); return m.ok ? { ok: true, sku: k, o_que, foi: o_que === 'mandado' ? { medida: Object.assign({}, medida) } : {} } : Object.assign({}, m, o_que === 'mandado' ? { erro: 'foi pro Bling, mas ' + m.erro } : {}); };
    if (tem && NC.igual(tem, medida)) return marcar('ja_tinha');
    if (tem && !NC.igual(tem, era)) return nao(409, 'no Bling, a medida agora é ' + [tem.l, tem.a, tem.p].map((n) => String(n).replace('.', ',')).join(' × ') + ' cm — confira e mande de novo se for trocar', { tem });
    const g = await gravarEConferir(a.id, k, { dimensoes: { largura: medida.l, altura: medida.a, profundidade: medida.p, unidadeMedida: 1 } }, { medida }, antes, () => !NC.daLista(CACHE_DIR, k, em).recusa);
    if (g.recusa) return g.recusa;
    const m = marcar('mandado');
    return m.ok && g.aviso ? Object.assign(m, { aviso: g.aviso }) : m;
  }
  /* o que o Bling TEM do produto agora ({ kg?, medida? }) | { erro } — pra correção do admin ser conferida contra ele (Codex #1698) */
  async function doBling(sku, id) {
    if (!id) { const a = await idDe(sku); if (a.erro) return a; id = a.id; }
    const d = await detalhe(id);
    if (d.erro) return d;
    return igualCodigo(d.p.codigo, sku) ? { tem: PPM.doBling(d.p) } : { erro: 'no Bling, esse cadastro agora é o ' + d.p.codigo };
  }
  const mandando = (sku) => indo.has(String(sku == null ? '' : sku).trim().toUpperCase());
  return { enviar, trocarMedida, doBling, mandando };
}

module.exports = { criar, FICAM };
