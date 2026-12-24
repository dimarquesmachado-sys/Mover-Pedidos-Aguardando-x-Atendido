'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/produto-nao-coube.js — O PRODUTO QUE NÃO COUBE NA CAIXA DO 🛒 CARRINHO: O WMS APRENDE A MEDIDA DELE (24/12/2026)

   O dono (12/12): "O legal é nosso WMS ir aprendendo com o q cabe. Nao virar só uma negativa erro" … "Será que então a medida dele no
   Bling está desatualizado?" … "Ja pede pra medir ali na hora ou no checkout. Onde seria melhor?" → no checkout: a peça na mão, na bancada.

   O estoquista disse ↔ Não coube (lib/galpao-separacao › trocarCaixa): a conta dizia que cabia, então a medida do cadastro pode estar
   errada. Daí em diante:
     · SEM MEDIR AINDA (`medir`): o carrinho não confia na medida do Bling — o pedido com ele vai pro maior lugar, "confira se cabe"
       (como o produto sem medida — lib/galpao-onda); e o checkout pede a 📏 dele (painel-medir-produto.js);
     · MEDIDO: a medida de quem mediu vale no WMS no lugar da do Bling — no carrinho e nas contas do quanto cabe (lib/galpao-catalogo ›
       medidaDaPeca). Não coube de novo depois de medido: a medida já é de verdade, não pede outra vez.
   Daqui NADA vai pro Bling sozinho (o dono: gravar lá, só com o OK dele): o admin vê a nova contra a de lá na ⚖️ Peso e medida e manda
   (lib/checkout/peso-medida-bling › trocarMedida). Mandada, a daqui segue valendo: o pedido guardado pode ter a de qualquer dia
   antes. Se alguém mudar a medida no Bling DEPOIS, vale a do Bling — e só a tabela exportada de lá depois da troca prova isso (`mudouLa`).
   O produto em 2+ volumes fica fora: a medida é de cada CAIXA dele (lib/produto-volumes-caixas), não do produto.

   O arquivo, por empresa: <CACHE_DIR>/produto-nao-coube.json
     { skus: { "ABC": { em, quem, pedido, caixa, medida?: { l, a, p }, por?, medido_em?, estranho?,
       bling?: { em, por, o_que } } }, historico: [ … ] }

     ler(dir)                       → { ok, skus, historico } | { ok: false, erro }
     anotar(dir, sku, { quem, pedido, caixa }, agora) → { ok, medir: true | false } | { ok: false, erro }
     medir(dir, skus)               → [{ sku, em, quem, caixa }] — os destes que esperam a 📏 (não leu: nenhum — a 📏 não prende o checkout)
     definir(dir, sku, { medida, confirmo, kg? }, por, agora) → { ok, sku, medida, igual? } | { ok: false, st, erro, confirmar? }
       (contra "qualquer besteira", a conferência de lib/produto-peso-medida › conferir; `kg` = o peso que se sabe dele, só pra conta)
     medidaDe(dir, sku)             → { l, a, p } | null (também quando ela mudou no Bling depois de mandada a daqui)
     comMedida(dir, itens)          → os itens do pedido com o `dim` que vale no carrinho (null no que ainda não foi medido)
   PRO ADMIN (como lib/produto-peso-medida: `em` = a hora do que a tela mostrou; mudou depois: 409 `mudou`)
     lista(dir) → { ok, itens: [{ sku, medida, por, em, estranho?, bling? }] } — os medidos, os que faltam mandar primeiro
     daLista(dir, sku, em) → { k, x } | { recusa }
     corrigir(dir, sku, em, { medida, confirmo, kg? }, por, agora) · medirDeNovo(dir, sku, em, por, agora) → { ok } | { ok: false, st, erro }
     marcarBling(dir, sku, em, { por, o_que }, agora) → { ok, sku, bling }
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const NOME = 'produto-nao-coube.json', MAX_HIST = 1000;
const arquivo = (dir) => path.join(dir, NOME);
const chave = (sku) => String(sku == null ? '' : sku).trim().toUpperCase();
const medidaValida = (m) => require('./galpao-estoque').medidaValida(m);
const curto = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* (guardado enquanto o arquivo não muda: a sugestão e o relatório perguntam produto por produto) */
const _lidos = new Map();
function ler(dir) {
  const f = arquivo(dir), nao = (erro) => ({ ok: false, erro });
  let st;
  try { st = fs.statSync(f); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, skus: {}, historico: [] } : nao('não deu pra ler os produtos que não couberam'); }
  const marca = st.ino + ':' + st.mtimeMs + ':' + st.size, g = _lidos.get(f);
  if (g && g.marca === marca) return g.r;
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return nao('o arquivo dos produtos que não couberam está ilegível'); }
  if (!j || typeof j !== 'object' || !j.skus || typeof j.skus !== 'object' || Array.isArray(j.skus)) return nao('o arquivo dos produtos que não couberam está num formato desconhecido');
  const skus = {};
  for (const k of Object.keys(j.skus)) {
    const x = j.skus[k], m = x && x.medida != null ? medidaValida(x.medida) : null;
    if (!k || k !== chave(k) || !x || typeof x !== 'object' || (x.medida != null && !m) || (x.bling != null && (!m || typeof x.bling !== 'object'))) return nao('o arquivo dos produtos que não couberam tem um produto inválido: ' + String(k).slice(0, 20));
    skus[k] = m ? Object.assign({}, x, { medida: m }) : x;
  }
  const r = { ok: true, skus, historico: Array.isArray(j.historico) ? j.historico : [] };
  _lidos.set(f, { marca, r });
  return r;
}
function gravar(dir, skus, historico) {
  try { fs.mkdirSync(dir, { recursive: true }); require('./escrita-atomica').gravarAtomico(arquivo(dir), JSON.stringify({ skus, historico: historico.slice(-MAX_HIST) })); return true; } catch (e) { return false; }
}

/* o produto em 2+ volumes (ou uma caixa dele)? O registro que não lê: não se sabe — conta como se fosse (não pede a medida errada) */
function emVolumes(dir, k) {
  const VOL = require('./produto-volumes'), l = VOL.ler(dir), c = VOL.lerCodigo(k), v = (s) => l.skus[s] && l.skus[s].volumes >= 2;
  return !l.ok || !!(v(k) || (c && v(chave(c.sku))));
}

function anotar(dir, sku, o, agora) {
  const k = chave(sku), x = o || {};
  if (!k) return { ok: false, erro: 'sem o produto' };
  if (emVolumes(dir, k)) return { ok: true, medir: false };
  const l = ler(dir);
  if (!l.ok) return l;
  if (tem(l.skus, k)) return { ok: true, medir: !l.skus[k].medida };
  const n = { em: new Date(agora).toISOString(), quem: curto(x.quem, 60), pedido: curto(x.pedido, 40), caixa: curto(x.caixa, 20) };
  if (!gravar(dir, Object.assign({}, l.skus, { [k]: n }), l.historico.concat([Object.assign({ sku: k, nao_coube: true }, n)]))) return { ok: false, erro: 'não deu pra gravar que o ' + k + ' não coube' };
  return { ok: true, medir: true };
}

function medir(dir, skus) {
  const l = ler(dir), r = [];
  if (!l.ok) return r;
  for (const k of new Set((Array.isArray(skus) ? skus : []).map(chave))) {
    const x = tem(l.skus, k) ? l.skus[k] : null;
    if (x && !x.medida && !emVolumes(dir, k)) r.push({ sku: k, em: x.em || null, quem: x.quem || null, caixa: x.caixa || null });
  }
  return r;
}

/* a medida digitada → { medida, estranho } | { erro: a recusa pronta } */
function conferida(d) {
  const m = medidaValida(d && d.medida), no = (st, erro, mais) => ({ erro: Object.assign({ ok: false, st, erro }, mais || {}) });
  if (!m) return no(400, 'medida inválida: largura, altura e profundidade em centímetros (as três, com uma casa depois da vírgula no máximo)');
  const c = require('./produto-peso-medida').conferir({ medida: m }, { kg: d.kg });
  if (c.erro) return no(400, c.erro);
  if (c.estranho.length && d.confirmo !== true) return no(409, 'confira antes de gravar: ' + c.estranho.join('; '), { confirmar: c.estranho });
  return { medida: m, estranho: c.estranho.length > 0 };
}
function definir(dir, sku, d, por, agora) {
  const k = chave(sku), no = (st, erro, mais) => Object.assign({ ok: false, st, erro }, mais || {}), l = ler(dir);
  if (!l.ok) return no(409, l.erro + ' — nada foi gravado');
  const era = tem(l.skus, k) ? l.skus[k] : null;
  if (!era) return no(404, 'o ' + (k.slice(0, 40) || 'produto') + ' não está esperando a medida');
  if (!medidaValida(d && d.medida)) return conferida(d).erro;
  if (era.medida) return { ok: true, sku: k, medida: Object.assign({}, era.medida), igual: true };   /* (outro checkout mediu antes: a dele vale) */
  const v = conferida(d), m = v.medida;
  if (v.erro) return v.erro;
  const n = Object.assign({}, era, { medida: m, por: curto(por, 60), medido_em: new Date(agora).toISOString() }, v.estranho ? { estranho: true } : {});
  if (!gravar(dir, Object.assign({}, l.skus, { [k]: n }), l.historico.concat([{ sku: k, em: n.medido_em, quem: n.por, medida: m }]))) return no(500, 'não deu pra gravar a medida — nada foi mudado');
  return { ok: true, sku: k, medida: Object.assign({}, m) };
}

const igual = (a, b) => !!a && !!b && ['l', 'a', 'p'].every((c) => Math.round(Number(a[c]) * 10) === Math.round(Number(b[c]) * 10));
/* a medida do Bling, se mudou lá DEPOIS que a daqui foi mandada → { l, a, p } | null. (o Codex, #1738: a do pedido guardado ser outra não prova nada
   — ela pode ser mais velha que a troca; a da tabela tem a hora em que saiu do Bling) */
function mudouLa(dir, k, x) {
  if (!x.bling) return null;
  const t = require('./galpao-catalogo').linhaDaTabela(dir, k);
  return t && t.medida && t.em > Date.parse(x.bling.em) && !igual(t.medida, x.medida) ? t.medida : null;
}
function medidaDe(dir, sku) {
  const l = ler(dir), k = chave(sku), x = l.ok && tem(l.skus, k) ? l.skus[k] : null;
  return x && x.medida && !emVolumes(dir, k) && !mudouLa(dir, k, x) ? Object.assign({}, x.medida) : null;
}

function comMedida(dir, itens) {
  const l = ler(dir), lista = Array.isArray(itens) ? itens : [];
  if (!l.ok || !Object.keys(l.skus).length) return lista;
  return lista.map((it) => {
    const k = chave(it && it.sku);
    if (!tem(l.skus, k) || emVolumes(dir, k)) return it;
    const m = mudouLa(dir, k, l.skus[k]) || l.skus[k].medida;
    return Object.assign({}, it, { dim: m ? { l: m.l, a: m.a, p: m.p, u: 1 } : null });
  });
}

/* ═══ pro admin ═══ */
function lista(dir) {
  const l = ler(dir);
  if (!l.ok) return l;
  const itens = Object.keys(l.skus).filter((k) => l.skus[k].medida && !emVolumes(dir, k)).map((k) => { const x = l.skus[k];
    return Object.assign({ sku: k, medida: x.medida, por: x.por || null, em: x.medido_em }, x.estranho ? { estranho: true } : {}, x.bling ? { bling: x.bling } : {}); });
  const hora = (x) => String((x.bling && x.bling.em) || x.em || '');
  return { ok: true, itens: itens.sort((a, b) => (a.bling ? 1 : 0) - (b.bling ? 1 : 0) || (hora(a) < hora(b) ? 1 : -1)) };
}
function daLista(dir, sku, em) {
  const l = ler(dir), k = chave(sku), no = (st, erro, mudou) => ({ recusa: Object.assign({ ok: false, st, erro }, mudou ? { mudou: true } : {}) });
  if (!l.ok) return no(409, l.erro + ' — nada foi mudado');
  const x = tem(l.skus, k) && l.skus[k].medida ? l.skus[k] : null;
  if (!x || emVolumes(dir, k)) return no(404, 'o ' + k.slice(0, 40) + ' não está mais na lista', true);   /* (o que virou 2+ volumes com a tela aberta: a medida não é mais do produto) */
  if (!x.medido_em || x.medido_em !== em) return no(409, 'a medida do ' + k + ' mudou depois que a lista abriu — confira de novo', true);
  return { l, k, x };
}
function trocar(dir, r, novo, h) {
  return gravar(dir, Object.assign({}, r.l.skus, { [r.k]: novo }), r.l.historico.concat([Object.assign({ sku: r.k }, h)])) ? null : { ok: false, st: 500, erro: 'não deu pra gravar — nada foi mudado aqui' };
}
function corrigir(dir, sku, em, d, por, agora) {
  const r = daLista(dir, sku, em);
  if (r.recusa) return r.recusa;
  const v = conferida(d);
  if (v.erro) return v.erro;
  const t = new Date(agora).toISOString(), n = Object.assign({}, r.x, { medida: v.medida, por: curto(por, 60), medido_em: t });
  delete n.estranho; delete n.bling;
  if (v.estranho) n.estranho = true;
  return trocar(dir, r, n, { em: t, quem: n.por, medida: v.medida, de: r.x.medida }) || { ok: true, sku: r.k, medida: Object.assign({}, v.medida) };
}
/* tira a medida: o checkout pede de novo (até lá, o carrinho volta a não confiar na do Bling) */
function medirDeNovo(dir, sku, em, por, agora) {
  const r = daLista(dir, sku, em);
  if (r.recusa) return r.recusa;
  const n = { em: r.x.em, quem: r.x.quem, pedido: r.x.pedido, caixa: r.x.caixa };
  return trocar(dir, r, n, { em: new Date(agora).toISOString(), quem: curto(por, 60), medida: null, de: r.x.medida }) || { ok: true, sku: r.k };
}
function marcarBling(dir, sku, em, o, agora) {
  const r = daLista(dir, sku, em);
  if (r.recusa) return r.recusa;
  const bling = { em: new Date(agora).toISOString(), por: curto(o && o.por, 60), o_que: o && o.o_que === 'ja_tinha' ? 'ja_tinha' : 'mandado' };
  return trocar(dir, r, Object.assign({}, r.x, { bling }), { em: bling.em, quem: bling.por, bling: bling.o_que }) || { ok: true, sku: r.k, bling };
}

module.exports = { NOME, arquivo, ler, anotar, medir, definir, medidaDe, comMedida, igual, lista, daLista, corrigir, medirDeNovo, marcarBling };
