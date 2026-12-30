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

   registrar(empresa, { blingGet, CACHE_DIR, avisar, telaUrl?, agora?, dorme?, pausaMs? })
   daLista(empresa, produtos, completo) — olha a lista (nenhuma chamada) · suspeitar(empresa, ids) — os ids de um aviso · tocar(empresa) → { ok, marcados, soltos, religados, faltam } | null
   conferir(empresa, sku) → { ok, situacao: 'marcado' | 'livre' } | { ok: false, erro } — o botão do admin · lista(CACHE_DIR) → { ok, itens }
   ═══════════════════════════════════════════════════════════════════════════════ */
const path = require('path');
const SC = require('../galpao-sem-cadastro'), { resolverProdutoPorSku } = require('./produto-ativo'), GE = require('../galpao-estoque');

const MAX = 20, MAX_EMAILS = 5;
const pecas = new Map(), { chave } = SC;
const quem = (empresa) => require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).normalizar(String(empresa || '').trim().toLowerCase()) || String(empresa || '');
const contagem = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
/* os contados com peça → Map(SKU → produto). A caixa 2 em diante de um produto em volumes não tem cadastro próprio: é do produto dela */
function contados(dir) {
  const r = contagem(dir).resumo(); if (!r.ok) throw new Error(r.erro);
  const V = require('../galpao-volume'), m = new Map();
  for (const p of r.produtos) if (p.total > 0 && !V.parte(dir, p.sku)) m.set(chave(p.sku), Object.assign({}, p, { id: p.id == null ? '' : String(p.id).trim() }));
  return m;
}

function registrar(empresa, o) {
  for (const n of ['blingGet', 'CACHE_DIR', 'avisar']) if (!o || !o[n]) throw new Error('lib/checkout/cadastro-excluido: falta ' + n);
  pecas.set(quem(empresa), { o, nome: empresa, fila: Promise.resolve(), rodando: false });
}
const daEmpresa = (empresa) => pecas.get(quem(empresa));

function anotar(p, skus) {
  if (!skus.length) return 0;
  const d = SC.ler(p.o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);
  let n = 0; for (const [k, id] of skus) if (d.suspeitos[k] === undefined) { d.suspeitos[k] = id; n++; }
  if (n) { const g = SC.gravar(p.o.CACHE_DIR, d); if (!g.ok) throw new Error(g.erro); }
  return n;
}
const calado = (p, f) => { try { return f(); } catch (e) { console.warn('[' + p.nome + ' sem cadastro] ' + String((e && e.message) || e).slice(0, 160)); return 0; } };

function daLista(empresa, produtos, completo) {
  const p = daEmpresa(empresa); if (!p || !Array.isArray(produtos) || !produtos.length) return 0;
  return calado(p, () => {
    const c = contados(p.o.CACHE_DIR); if (!c.size) return 0;
    const d = SC.ler(p.o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);
    const porId = new Map(produtos.filter((x) => x && x.id != null).map((x) => [String(x.id), String(x.situacao || '').toUpperCase()])), vivos = completo ? new Set(produtos.filter((x) => x && String(x.situacao || '').toUpperCase() !== 'E').map((x) => chave(x.codigo))) : null;
    const s = [];
    for (const [k, x] of c) {
      const sit = x.id ? porId.get(x.id) : undefined;
      if (sit === 'E' || (completo && sit === undefined && !(x.id === '' && vivos.has(k)))) s.push([k, x.id]);
      else if (d.skus[k] && (sit !== undefined || (completo && vivos.has(k)))) s.push([k, x.id]);   /* (marcado, e a lista o mostra vivo: confere pra soltar) */
    }
    return anotar(p, s);
  });
}
function suspeitar(empresa, ids) {
  const p = daEmpresa(empresa), q = new Set((ids || []).map((x) => String(x))); if (!p || !q.size) return 0;
  return calado(p, () => anotar(p, [...contados(p.o.CACHE_DIR)].filter(([, x]) => x.id && q.has(x.id)).map(([k, x]) => [k, x.id])));
}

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
async function resolver(p, k, x) {
  const o = p.o, r = x ? await perguntar(o, x) : 'vivo';   /* (não está mais contado: nada a dizer) */
  if (r === null) return null;
  let como = r === 'vivo' ? 'livre' : 'marcado';
  if (r && r.outro) {
    const g = contagem(o.CACHE_DIR).religar(k, x.id, r.outro); if (!g.ok) throw new Error(g.erro);
    como = 'religado'; console.log('[' + p.nome + ' sem cadastro] ' + x.sku + ': a contagem passou pro cadastro refeito no Bling');
  }
  const d = SC.ler(o.CACHE_DIR); if (!d.ok) throw new Error(d.erro);   /* (lido de novo: a espera do Bling) */
  delete d.suspeitos[k];
  if (como === 'marcado') d.skus[k] = Object.assign({ sku: x.sku, id: x.id, nome: x.nome || null, desde: new Date((o.agora || Date.now)()).toISOString() }, d.skus[k], { motivo: r }); else delete d.skus[k];
  const g = SC.gravar(o.CACHE_DIR, d); if (!g.ok) throw new Error(g.erro);
  return como;
}

async function avisarOsNovos(p) {
  const o = p.o, d = SC.ler(o.CACHE_DIR); if (!d.ok) return;
  const novos = Object.keys(d.skus).filter((k) => !d.skus[k].avisado && !(d.skus[k].tentativas >= MAX_EMAILS)); if (!novos.length) return;
  const c = contados(o.CACHE_DIR), linhas = novos.filter((k) => c.has(k)).map((k) => { const x = c.get(k); return '• ' + x.sku + (x.nome ? ' — ' + x.nome : '') + '\n  ' + (SC.MOTIVO[d.skus[k].motivo] || '') + '\n  ' + x.total + ' peça(s) no galpão: ' + x.locais.map((l) => l.endereco + ' (' + l.qtd + ')').join(', '); });
  if (!linhas.length) return;
  const r = await o.avisar({ assunto: '🚫 WMS: ' + (linhas.length === 1 ? 'produto' : linhas.length + ' produtos') + ' no galpão sem cadastro no Bling', texto: 'Tem peça no galpão de produto que não tem cadastro no Bling:\n\n' + linhas.join('\n\n') +
    '\n\nO que fazer:\n1. Foi excluído errado? Restaure no Bling (Produtos, Situação: Excluídos).\n2. É outro produto? A caixa precisa da etiqueta do produto certo.\n\nAté resolver, o estoquista não consegue lançar mais peças dele.' + (o.telaUrl ? '\n\nA lista: ' + o.telaUrl : '') });
  const e = SC.ler(o.CACHE_DIR); if (!e.ok) return;
  for (const k of novos) if (e.skus[k]) { if (r && r.ok) e.skus[k].avisado = new Date((o.agora || Date.now)()).toISOString(); else e.skus[k].tentativas = (Number(e.skus[k].tentativas) || 0) + 1; }
  SC.gravar(o.CACHE_DIR, e);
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
      const fila = Object.keys(d.suspeitos), n = { marcado: 0, livre: 0, religado: 0 }; let feitos = 0;
      if (fila.length || Object.keys(d.skus).some((k) => !d.skus[k].avisado)) {
        const c = contados(o.CACHE_DIR);
        for (const k of fila.slice(0, MAX)) { if (feitos++) await dorme(pausa); const r = await resolver(p, k, c.get(k)); if (r) n[r]++; else break; }   /* (o Bling não respondeu: a próxima continua) */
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
function lista(dir) {
  const d = SC.ler(dir); if (!d.ok) return d;
  let c; try { c = contados(dir); } catch (e) { return { ok: false, erro: String((e && e.message) || e) }; }
  return { ok: true, itens: Object.keys(d.skus).filter((k) => c.has(k)).map((k) => { const x = c.get(k), m = d.skus[k]; return { sku: x.sku, nome: x.nome || m.nome || null, img: x.img || null, motivo: m.motivo, desde: m.desde, total: x.total, locais: x.locais.map((l) => ({ endereco: l.endereco, qtd: l.qtd })) }; }).sort((a, b) => (a.desde < b.desde ? 1 : a.desde > b.desde ? -1 : a.sku < b.sku ? -1 : 1)) };
}

module.exports = { registrar, daLista, suspeitar, tocar, conferir, lista, MAX };
