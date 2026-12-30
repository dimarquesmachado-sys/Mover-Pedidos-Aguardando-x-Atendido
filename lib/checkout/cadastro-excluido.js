'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/cadastro-excluido.js — O CADASTRO EXCLUÍDO NO BLING COM PEÇA NO GALPÃO: QUEM DESCOBRE E AVISA (30/12/2026)

   A regra do dono está em lib/galpao-sem-cadastro ("Nunca pode ter produto no WMS q não esteja vinculado no Bling. Nunca!"). De onde vem a suspeita, sem gastar cota perguntando:
     · na hora: o aviso do Bling (lib/checkout/aviso-bling), quando está ligado no aplicativo da empresa;
     · de 10 em 10 minutos: a lista dos alterados que a passada dos produtos novos já lê (lib/checkout/produtos-novos-indice — com os excluídos junto);
     · toda noite: a lista inteira que a foto do estoque já lê (lib/checkout/rotas-estoque-foto): o contado que não está nela, ou não tem vínculo nenhum.
   Suspeita não é certeza: antes de marcar, o Bling é perguntado pelo SKU, com os excluídos (lib/checkout/produto-ativo › resolverProdutoPorSku, 1 a 3 chamadas):
     · o cadastro está vivo → nada (e quem estava marcado sai: foi restaurado);
     · tem OUTRO cadastro vivo com o mesmo SKU (excluiu e refez) → a contagem passa pro id dele, sem alarme: é o mesmo produto;
     · todos excluídos, ou nenhum → marcado, e um e-mail pro admin;
     · o Bling não respondeu, ou não deu pra concluir → continua suspeito, e a próxima passada pergunta de novo.

   registrar(empresa, { blingGet, CACHE_DIR, avisar, fotoDe?: (id) → a foto do índice, telaUrl?, agora?, dorme?, pausaMs? })
   daLista(empresa, produtos, completo) — olha a lista (nenhuma chamada) · suspeitar(empresa, ids, codigos?) — os ids de um aviso, e o código de cada um (pro contado sem id) · semId(CACHE_DIR) → Set dos códigos contados sem o id do Bling (só a caixa 2 dele, ou contado antes de guardar o id) · tocar(empresa) → { ok, marcados, soltos, religados, faltam } | null
   reetiquetar(empresa, { sku, para, total, quem }) → { ok, para, qtd, posicoes } | { ok: false, st, erro } — "é outro produto": o admin escolheu o SKU certo. O Bling é perguntado de novo (o velho segue
     sem cadastro; o novo está ativo, e não é kit nem pai) e a contagem passa pra ele em todas as posições, com a tarefa de reetiquetar (lib/galpao-estoque › passarPara)
   conferir(empresa, sku) → { ok, situacao: 'marcado' | 'livre' } | { ok: false, erro } — o botão do admin · lista(CACHE_DIR) → { ok, itens }
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const SC = require('../galpao-sem-cadastro'), { resolverProdutoPorSku } = require('./produto-ativo'), GE = require('../galpao-estoque');

const MAX = 20, MAX_EMAILS = 5;
const pecas = new Map(), { chave } = SC;
const quem = (empresa) => require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).normalizar(String(empresa || '').trim().toLowerCase()) || String(empresa || '');
const contagem = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
/* os contados com peça → Map(SKU → produto). A caixa 2 em diante de um produto em volumes não tem cadastro próprio: entra no produto dela, com a posição (`caixa`: qual é) */
function contados(dir) {
  const r = contagem(dir).resumo(); if (!r.ok) throw new Error(r.erro);
  const V = require('../galpao-volume'), m = new Map();
  for (const p of r.produtos) {
    if (!(p.total > 0)) continue;
    const v = V.parte(dir, p.sku), k = chave(v ? v.base : p.sku), x = m.get(k) || { sku: v ? v.base : p.sku, nome: null, img: null, id: '', total: 0, caixas: {}, locais: [] };
    if (!v) Object.assign(x, { sku: p.sku, nome: p.nome, img: p.img, id: p.id == null ? '' : String(p.id).trim(), total: p.total }); else x.caixas[v.parte] = (x.caixas[v.parte] || 0) + p.total;
    x.locais = x.locais.concat(p.locais.map((l) => Object.assign({ endereco: l.endereco, qtd: l.qtd }, v ? { caixa: v.parte } : {})));
    m.set(k, x);
  }
  return m;
}

/* quanto tem, por extenso (Codex #2591: só a caixa 2 contada dizia "0 peças"): as peças são as da caixa 1; a caixa 2 em diante é dita à parte — somar contaria o produto duas vezes */
function quantos(x) {
  const outras = Object.keys(x.caixas).sort((a, b) => a - b).map((n) => x.caixas[n] + ' da caixa ' + n);
  return (x.total > 0 || !outras.length ? [x.total + (x.total === 1 ? ' peça' : ' peças')] : []).concat(outras).join(' + ');
}

function registrar(empresa, o) {
  for (const n of ['blingGet', 'CACHE_DIR', 'avisar']) if (!o || !o[n]) throw new Error('lib/checkout/cadastro-excluido: falta ' + n);
  pecas.set(quem(empresa), { o, nome: empresa, fila: Promise.resolve(), rodando: false });
}
const daEmpresa = (empresa) => pecas.get(quem(empresa));

function anotar(p, skus) {
  if (!skus.length) return 0;
  const d = SC.ler(p.o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);
  let n = 0; for (const [k, id] of skus) if (d.suspeitos[k] === undefined) { d.suspeitos[k] = { id, em: (p.o.agora || Date.now)() }; n++; }   /* (Codex #2591: por ordem de chegada — o SKU que é só número o JavaScript põe na frente) */
  if (n) { const g = SC.gravar(p.o.CACHE_DIR, d); if (!g.ok) throw new Error(g.erro); }
  return n;
}
const calado = (p, f) => { try { return f(); } catch (e) { console.warn('[' + p.nome + ' sem cadastro] ' + String((e && e.message) || e).slice(0, 160)); return 0; } };

function daLista(empresa, produtos, completo) {
  const p = daEmpresa(empresa); if (!p || !Array.isArray(produtos) || !produtos.length) return 0;
  return calado(p, () => {
    const c = contados(p.o.CACHE_DIR), d = SC.ler(p.o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);
    for (const k of Object.keys(d.skus)) if (!c.has(k)) c.set(k, d.skus[k]);   /* (Codex #2591: o marcado que zerou segue barrado — restaurado no Bling, tem que soltar também) */
    if (!c.size) return 0;
    const porId = new Map(produtos.filter((x) => x && x.id != null).map((x) => [String(x.id), String(x.situacao || '').toUpperCase()])), E = (x) => String(x.situacao || '').toUpperCase() === 'E', vivos = new Set(produtos.filter((x) => x && !E(x)).map((x) => chave(x.codigo))), mortos = new Set(produtos.filter((x) => x && E(x)).map((x) => chave(x.codigo)));
    const s = [];
    for (const [k, x] of c) {
      const sit = x.id ? porId.get(x.id) : undefined, vivo = (sit !== undefined && sit !== 'E') || vivos.has(k);
      if (d.skus[k] && vivo) s.push([k, x.id]);   /* (marcado, e a lista o mostra vivo: confere pra soltar) */
      else if (d.skus[k] && String(d.skus[k].id || '') === String(x.id || '')) continue;   /* (já confirmado: não toma a vez de quem ainda não foi perguntado) */
      else if (sit === 'E' || (!x.id && mortos.has(k) && !vivos.has(k)) || (completo && sit === undefined && !(x.id === '' && vivos.has(k)))) s.push([k, x.id]);
    }
    return anotar(p, s);
  });
}
function suspeitar(empresa, ids, codigos) {
  const p = daEmpresa(empresa), q = new Set((ids || []).map((x) => String(x))), qk = new Set((codigos || []).map(chave)); if (!p || !q.size) return 0;
  return calado(p, () => anotar(p, [...contados(p.o.CACHE_DIR)].filter(([k, x]) => (x.id ? q.has(x.id) : qk.has(k))).map(([k, x]) => [k, x.id])));
}
function semId(dir) { try { return new Set([...contados(dir)].filter(([, x]) => !x.id).map(([k]) => k)); } catch (e) { return new Set(); } }   /* (a contagem que não abriu quem diz é quem a lê; aqui só não acha ninguém) */

/* o que o Bling diz deste contado → 'vivo' | { outro: id } | 'excluido' | 'sumiu' | null (não deu pra saber) */
async function perguntar(o, x) {
  const r = await resolverProdutoPorSku(x.sku, o.blingGet), vivo = r.produto && !['E', 'V'].includes(String(r.produto.formato || '').toUpperCase()) ? String(r.produto.id) : '';
  if (vivo && vivo === x.id) return 'vivo';
  if (!vivo && r.inconclusivo) return null;
  /* o deste SKU não é o contado, ou não há nenhum: o do id contado pode estar vivo com OUTRO código (a contagem acompanha a troca — lib/galpao-sku-trocado); nunca passar pra outro produto sem saber */
  if (x.id) {
    let det = null; try { det = await o.blingGet('/produtos/' + x.id); } catch (e) { det = null; }
    const p = det && det.ok && det.data && det.data.data;
    if (p && String(p.id) === x.id) { if (String(p.situacao || (r.todosExcluidos ? 'E' : 'A')).toUpperCase() !== 'E') return 'vivo'; } else if (!(det && [400, 404, 422].includes(det.status))) return null;
  }
  return vivo ? { outro: vivo } : r.todosExcluidos || r.produto ? 'excluido' : 'sumiu';
}

/* confere um SKU e grava o que o Bling disse → 'marcado' | 'livre' | 'religado' | null (não se sabe: fica como está) */
async function resolver(p, k, contado) {
  const o = p.o, a = SC.ler(o.CACHE_DIR); if (!a.ok) throw new Error(a.erro);
  const x = contado || a.skus[k], r = x ? await perguntar(o, x) : 'vivo';   /* (não está mais contado nem marcado: nada a dizer) */
  if (r === null) {   /* (Codex #2591) o que não deu pra concluir vai pro fim da fila: não prende os outros */
    const d = SC.ler(o.CACHE_DIR); if (d.ok && d.suspeitos[k]) { d.suspeitos[k] = { id: d.suspeitos[k].id, em: (o.agora || Date.now)() }; SC.gravar(o.CACHE_DIR, d); }
    return null;
  }
  let como = r === 'vivo' ? 'livre' : 'marcado';
  if (r && r.outro) {
    const g = contagem(o.CACHE_DIR).religar(k, x.id, r.outro); if (!g.ok) throw new Error(g.erro);
    como = g.mudou ? 'religado' : 'livre'; if (g.mudou) console.log('[' + p.nome + ' sem cadastro] ' + x.sku + ': a contagem passou pro cadastro refeito no Bling');
  }
  const d = SC.ler(o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);   /* (lido de novo: a espera do Bling) */
  delete d.suspeitos[k];
  if (como === 'marcado') d.skus[k] = Object.assign({ sku: x.sku, id: x.id, nome: x.nome || null, desde: new Date((o.agora || Date.now)()).toISOString() }, d.skus[k], { motivo: r }); else delete d.skus[k];
  const g = SC.gravar(o.CACHE_DIR, d); if (!g.ok) throw new Error(g.erro);
  return como;
}

/* (Codex #2591) o e-mail do WMS corta em 4.000 letras (galpao-aviso-admin): a lista vai em quantos precisar, e só fica avisado quem estava num que saiu */
async function avisarOsNovos(p) {
  const o = p.o, d = SC.ler(o.CACHE_DIR); if (!d.ok) return;
  const c = contados(o.CACHE_DIR), novos = Object.keys(d.skus).filter((k) => c.has(k) && !d.skus[k].avisado && !(d.skus[k].tentativas >= MAX_EMAILS)), lotes = [];
  for (const k of novos) {
    const x = c.get(k), l = x.locais, t = '• ' + String(x.sku).slice(0, 80) + (x.nome ? ' — ' + String(x.nome).slice(0, 120) : '') + '\n  ' + (SC.MOTIVO[d.skus[k].motivo] || '') + '\n  ' + quantos(x) + ' no galpão: ' +
      l.slice(0, 12).map((y) => y.endereco + ' (' + y.qtd + (y.caixa ? ', caixa ' + y.caixa : '') + ')').join(', ') + (l.length > 12 ? ' e mais ' + (l.length - 12) + ' posições' : '');
    const u = lotes[lotes.length - 1]; if (u && u.tam + t.length < 3000) { u.ks.push(k); u.txt.push(t); u.tam += t.length + 2; } else lotes.push({ ks: [k], txt: [t], tam: t.length });
  }
  for (const u of lotes) {
    const r = await o.avisar({ assunto: '🚫 WMS: ' + (u.ks.length === 1 ? 'produto' : u.ks.length + ' produtos') + ' no galpão sem cadastro no Bling', texto: 'Tem peça no galpão de produto que não tem cadastro no Bling:\n\n' + u.txt.join('\n\n') +
      '\n\nO que fazer:\n1. Foi excluído errado? Restaure no Bling (Produtos, Situação: Excluídos).\n2. É outro produto? Na lista (no WMS: 🚫 Sem cadastro no Bling), escolha o certo: a contagem passa pra ele e o estoquista recebe a tarefa de trocar a etiqueta.\n\nAté resolver, o estoquista não consegue lançar mais peças dele.' + (o.telaUrl ? '\n\nA lista: ' + o.telaUrl : '') });
    const e = SC.ler(o.CACHE_DIR); if (!e.ok) return;
    for (const k of u.ks) if (e.skus[k]) { if (r && r.ok) e.skus[k].avisado = new Date((o.agora || Date.now)()).toISOString(); else e.skus[k].tentativas = (Number(e.skus[k].tentativas) || 0) + 1; }
    SC.gravar(o.CACHE_DIR, e);
  }
}

/* uma de cada vez por empresa: a passada, o aviso do Bling e o botão do admin gravam o mesmo arquivo */
const naFila = (p, f) => { const v = p.fila.then(f, f); p.fila = v.catch(() => {}); return v; };

async function tocar(empresa) {
  const p = daEmpresa(empresa); if (!p || p.rodando) return null;
  p.rodando = true;
  try {
    return await naFila(p, async () => {
      const o = p.o, dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms))), pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700, d = SC.ler(o.CACHE_DIR);
      if (!d.ok) throw new Error(d.erro);
      const quando = (k) => Number(d.suspeitos[k].em) || 0, fila = Object.keys(d.suspeitos).sort((x, y) => quando(x) - quando(y)), n = { marcado: 0, livre: 0, religado: 0 }; let feitos = 0, seguidos = 0;
      if (fila.length || Object.keys(d.skus).some((k) => !d.skus[k].avisado)) {
        const c = contados(o.CACHE_DIR);
        for (const k of fila.slice(0, MAX)) { if (feitos++) await dorme(pausa); const r = await resolver(p, k, c.get(k)); if (r) { n[r]++; seguidos = 0; } else if (++seguidos >= 3) break; }   /* (três seguidos sem resposta: é o Bling fora do ar — a próxima continua) */
        await avisarOsNovos(p);
      }
      return { ok: true, marcados: n.marcado, soltos: n.livre, religados: n.religado, faltam: fila.length - n.marcado - n.livre - n.religado };
    });
  } catch (e) { const erro = String((e && e.message) || e).slice(0, 160); console.warn('[' + p.nome + ' sem cadastro] ' + erro + ' — tento de novo na próxima'); return { ok: false, erro }; } finally { p.rodando = false; }
}
async function conferir(empresa, sku) {
  const p = daEmpresa(empresa); if (!p) return { ok: false, erro: 'a empresa não tem o WMS ligado' };
  try {
    const r = await naFila(p, () => resolver(p, chave(sku), contados(p.o.CACHE_DIR).get(chave(sku))));
    return r ? { ok: true, situacao: r === 'marcado' ? 'marcado' : 'livre' } : { ok: false, st: 502, erro: 'o Bling não respondeu direito agora — tente de novo em um minuto' };
  } catch (e) { return { ok: false, st: 500, erro: String((e && e.message) || e).slice(0, 160) }; }
}
async function reetiquetar(empresa, a) {
  const p = daEmpresa(empresa), nao = (st, erro) => ({ ok: false, st, erro }); if (!p) return nao(404, 'a empresa não tem o WMS ligado');
  const k = chave(a && a.sku), novo = String((a && a.para) || '').trim(), FORA = 'o Bling não respondeu direito agora — nada mudou, tente de novo em um minuto';
  if (!k || !novo) return nao(400, 'falta o produto');
  if (k === chave(novo)) return nao(400, 'é o mesmo SKU: se ele foi restaurado no Bling, toque em 🔄 Já restaurei');
  try {
    return await naFila(p, async () => {
      const o = p.o, d = SC.ler(o.CACHE_DIR); if (!d.ok) return nao(500, d.erro);
      const ve = () => contados(o.CACHE_DIR).get(k), x = ve(), MUDOU = 'a contagem dele mudou depois que a tela abriu — confira e escolha de novo';
      if (!d.skus[k] || !x) return nao(409, 'esse produto não está mais na lista — a tela vai atualizar');
      if (d.skus[chave(novo)]) return nao(409, novo + ' também não tem cadastro no Bling');
      const r = await resolver(p, k, x);
      if (r === null) return nao(502, FORA);
      if (r !== 'marcado') return nao(409, x.sku + ' tem cadastro no Bling de novo: nada pra trocar');
      const n = await resolverProdutoPorSku(novo, o.blingGet);
      if (!n.ativo) return n.inconclusivo ? nao(502, FORA) : nao(409, n.produto ? novo + ' está inativo no Bling' : 'não achei ' + novo + ' ativo no Bling');
      let det = null; try { det = await o.blingGet('/produtos/' + n.produto.id); } catch (e) { det = null; }
      const q = det && det.ok && det.data && det.data.data;
      if (!q || String(q.id) !== String(n.produto.id) || chave(q.codigo) !== chave(novo)) return nao(502, FORA);
      if (['E', 'V'].includes(String(q.formato || '').toUpperCase())) return nao(409, q.codigo + (String(q.formato).toUpperCase() === 'E' ? ' é um kit' : ' é o produto pai') + ' no Bling: escolha o produto que vai na etiqueta da peça');
      const y = ve(); if (!y || y.total !== a.total) return nao(409, MUDOU);   /* (a espera do Bling) */
      const ean = String(q.gtin == null ? '' : q.gtin).trim(); let img = null; try { img = o.fotoDe ? o.fotoDe(String(q.id)) : null; } catch (e) { img = null; }
      const g = contagem(o.CACHE_DIR).passarPara({ de: x.sku, para: { sku: String(q.codigo).trim(), id: String(q.id), nome: q.nome, ean: /^\d{8,14}$/.test(ean) ? ean : null, img }, quem: a.quem, agora: (o.agora || Date.now)() });
      if (!g.ok) return nao(g.travado ? 423 : 409, g.erro);
      const e = SC.ler(o.CACHE_DIR);   /* (a contagem já passou: se o registro não gravar, só falta o recado de quem bipar a etiqueta velha) */
      if (e.ok && e.skus[k]) { for (const v of Object.keys(e.skus)) if (e.skus[v].virou && chave(e.skus[v].virou.sku) === k) e.skus[v].virou.sku = g.para;   /* (Codex #2599: A virou B, e o B também foi excluído e virou C — a etiqueta do A manda pro C) */
        e.skus[k].virou = { sku: g.para, em: new Date((o.agora || Date.now)()).toISOString(), quem: a.quem || null }; SC.gravar(o.CACHE_DIR, e); }
      return g;
    });
  } catch (e) { return nao(500, String((e && e.message) || e).slice(0, 160)); }
}
function lista(dir) {
  const d = SC.ler(dir); if (!d.ok) return d;
  let c; try { c = contados(dir); } catch (e) { return { ok: false, erro: String((e && e.message) || e) }; }
  return { ok: true, itens: Object.keys(d.skus).filter((k) => c.has(k)).map((k) => { const x = c.get(k), m = d.skus[k]; return { sku: x.sku, nome: x.nome || m.nome || null, img: x.img || null, motivo: m.motivo, desde: m.desde, total: x.total, quantos: quantos(x), locais: x.locais }; }).sort((a, b) => (a.desde < b.desde ? 1 : a.desde > b.desde ? -1 : a.sku < b.sku ? -1 : 1)) };
}

module.exports = { registrar, daLista, suspeitar, semId, tocar, conferir, reetiquetar, lista, MAX };
