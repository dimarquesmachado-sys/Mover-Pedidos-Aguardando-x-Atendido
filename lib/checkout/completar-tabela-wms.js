'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/completar-tabela-wms.js — O WMS BUSCA SOZINHO NO BLING O PESO, A MEDIDA E O CUSTO QUE FALTAM (30/12/2026)

   O dono: "WMS tem q pegar os dados do BLING, puxar, consultar, sei lá, só então se não tiver mesmo, aí sim pedir pro estoquista preencher". Ele cadastrou os
   produtos com peso e medida, a equipe contou em seguida, e o WMS mostrou "sem peso" até alguém subir a planilha: 78 dos 947 contados sem medida, 73 sem custo.

   De 10 em 10 minutos (lib/checkout/agendador, as três empresas), junto do produto novo: os produtos CONTADOS no galpão que a tabela (lib/galpao-catalogo) tem
   sem peso, sem medida ou sem custo têm o detalhe lido no Bling e gravado nela (doDetalhe). Até MAX por passada; o que o Bling também não tem é perguntado de
   novo: sem peso ou sem medida, de hora em hora (o dono preencheu a 89650-110v às 12:06 e à 1h ela ainda aparecia "sem peso"); só sem custo, uma vez por dia. O Bling que não responde para a passada, sem marcar ninguém. A caixa 2+ de um produto em volumes não é produto do Bling: fica fora.
   Antes de perguntar, quem entrou no galpão sem o id do Bling (o 📥 Guardar da nota) ganha o dele, pelo código (idPeloCodigo): sem o id, o WMS não acha a medida, nem o que está na tabela.
   Empresa sem WMS: nada contado, nada lido.

   registrar(empresa, { blingGet, CACHE_DIR, lerIndiceEan?, esquecerDetalhe?, agora?, dorme?, pausaMs? })
   semNoBling(CACHE_DIR, agora?) → { ok, itens: [{ sku, falta: ['kg', 'medida'], locais: [endereço] }] } | { ok: false, erro } — os contados que NÃO têm mesmo: nem no Bling
     (que respondeu OS DOIS campos nas últimas 24 h, como a tela do bipe exige pra pedir — sem a resposta dele, não se sabe, e ninguém é cobrado), nem informado no WMS. É a tarefa "pesar e medir" (rotas-galpao-tarefas)
   faltaDe(CACHE_DIR, agora?) → { ok, de(p) } — o mesmo, de um produto: a posição aberta no 📍 Mapeamento
   tocar(empresa) → { ok, lidos, gravados, faltam, ids?: [{ sku, id }] } | { ok: false, erro } | null (empresa sem registro, ou uma passada já rodando)
   estado(empresa) → { rodando, em, ultimo } — vai no /indexar-status
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');

const ARQUIVO = '_tabela-wms-tentados.json';
const MAX = 40, HORA_MS = 3600000, DIA_MS = 24 * HORA_MS, NAO_EXISTE = new Set([400, 404, 422]);
const pecas = new Map();

function registrar(empresa, o) {
  for (const n of ['blingGet', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('lib/checkout/completar-tabela-wms: falta ' + n);
  pecas.set(empresa, { o, rodando: false, em: null, ultimo: null });
}
function lerTentados(dir) {
  try { const d = JSON.parse(fs.readFileSync(path.join(dir, ARQUIVO), 'utf8')); return d && d.ids && typeof d.ids === 'object' && !Array.isArray(d.ids) ? d.ids : {}; } catch (e) { return {}; }   /* (é derivado: ilegível = pergunta de novo) */
}
/* os contados que a tabela tem pela metade → Map(id → quanto esperar pra perguntar de novo), ou lança */
function incompletos(dir) {
  const GCAT = require('../galpao-catalogo'), GP = require('../galpao-pesos'), GVOL = require('../galpao-volume');
  const r = require('../galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).resumo(), t = GCAT.porId(dir), pz = GP.lerArquivo(dir);
  for (const x of [r, t, pz]) if (!x.ok) throw new Error(x.erro);
  const ids = new Map();
  for (const p of r.produtos) {
    const id = p.id == null ? '' : String(p.id).trim();
    if (!(p.total > 0) || !/^\d+$/.test(id) || GVOL.parte(dir, p.chave)) continue;
    const y = t.porId[id];
    if (!y || y.m3 == null || GP.kgDaPeca(pz.skus[p.chave], id) == null) ids.set(id, HORA_MS);
    else if (y.custo == null) ids.set(id, DIA_MS);
  }
  return ids;
}

/* o que falta de cada produto, com o que o Bling respondeu nas últimas 24 h → { ok, de(p: { sku, chave?, id }) → { falta: ['kg', 'medida'], bling: o que ele tem | null } } | { ok: false, erro }.
   Lido uma vez; quem usa: a tarefa (semNoBling) e a posição aberta no 📍 Mapeamento (rotas-galpao-local, o quadro no card do produto) */
function faltaDe(dir, agora) {
  try {
    const t = typeof agora === 'number' ? agora : Date.now();
    const GCAT = require('../galpao-catalogo'), GP = require('../galpao-pesos'), PPM = require('../produto-peso-medida'), VOL = require('../produto-volumes');
    const inf = PPM.ler(dir), pz = GP.lerArquivo(dir);
    const lida = GCAT.ler(dir);
    for (const x of [inf, pz, lida, VOL.ler(dir)]) if (!x.ok) throw new Error(x.erro);
    /* (Codex #2540) a hora de cada coluna que o Bling respondeu (galpao-catalogo › doDetalhe): ter perguntado não é ter resposta — o detalhe que veio só com o peso não diz que falta a medida */
    const respondeu = (id) => { const dc = (lida.produtos[id] && lida.produtos[id].dc) || {}, novo = (c) => t - Number(dc[c]) < DIA_MS; return (novo('peso bruto (kg)') || novo('peso liquido (kg)')) && novo('unidade de medida'); };
    /* (Codex #2540) o que falta é o que a TELA do bipe diria (produto-peso-medida › falta), com o que o Bling respondeu: a medida que existe e só não vale pro volume (mais de 3 m³) a tela não
       pede, e a tarefa nunca sairia da lista */
    const limpo = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase(), cols = lida.colunas.map(limpo);
    const doBling = (id, codigo) => { const v = lida.produtos[id].v, c = (n) => v[cols.indexOf(n)]; return { id, codigo, pesoBruto: c('peso bruto (kg)') || 0, pesoLiquido: c('peso liquido (kg)') || 0,
      dimensoes: { largura: c('largura do produto'), altura: c('altura do produto'), profundidade: c('profundidade do produto'), unidadeMedida: /^(cm|centimetros?)$/.test(limpo(c('unidade de medida'))) ? 1 : null } }; };
    const de = (p) => {
      const id = p.id == null ? '' : String(p.id).trim(), nada = { falta: [], bling: null };
      if (!/^\d+$/.test(id) || !respondeu(id) || VOL.parteDe(dir, p.sku) || VOL.volumesDe(dir, p.sku) !== 1) return nada;   /* (o de 2+ volumes tem o peso de cada caixa: quem pede é a tela) */
      const b = doBling(id, p.sku), falta = (PPM.falta(dir, b) || []).filter((c) => c !== 'kg' || GP.kgDaPeca(pz.skus[p.chave || String(p.sku).trim().toUpperCase()], id) == null);
      return falta.length ? { falta, bling: PPM.doBling(b) } : nada;
    };
    return { ok: true, de };
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
}

/* O dono (30/12), das luminárias contadas antes de a tela obrigar: "Tem q dar um jeito de obrigar o estoquista informar ... como q passou sem isso?" */
function semNoBling(dir, agora) {
  const f = faltaDe(dir, agora); if (!f.ok) return f;
  const r = require('../galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).resumo(); if (!r.ok) return { ok: false, erro: r.erro };
  const itens = [];
  for (const p of r.produtos) { const x = p.total > 0 ? f.de(p).falta : []; if (x.length) itens.push({ sku: p.sku, falta: x, locais: p.locais.map((l) => l.endereco).sort() }); }
  return { ok: true, itens };
}

/* o id do Bling pelo CÓDIGO, pra quem entrou sem ele (galpao-estoque › completarIds): o índice da busca (o produto novo entra nele em 10 min) e a tabela. Código em dois cadastros, ou os
   dois lugares dizendo diferente: null, não se sabe */
function idPeloCodigo(o) {
  const GCAT = require('../galpao-catalogo'), alto = (s) => String(s == null ? '' : s).trim().toUpperCase(), m = new Map(), poe = (k, id) => { if (k && id) (m.get(k) || m.set(k, new Set()).get(k)).add(id); };
  const idx = (o.lerIndiceEan && o.lerIndiceEan()) || {}, t = GCAT.ler(o.CACHE_DIR);
  if (!t.ok) throw new Error(t.erro);
  for (const k of Object.keys(idx)) if (idx[k] && idx[k].id != null) poe(alto(idx[k].sku), String(idx[k].id).trim());
  const iC = t.colunas.map(alto).findIndex((c) => c === 'CÓDIGO' || c === 'CODIGO');
  if (iC >= 0) for (const id of Object.keys(t.produtos)) if (Array.isArray(t.produtos[id].v)) poe(alto(t.produtos[id].v[iC]), id);
  return (k) => { const s = m.get(alto(k)); return s && s.size === 1 ? [...s][0] : null; };
}
async function passada(o) {
  const ids = require('../galpao-estoque').criar({ arquivo: path.join(o.CACHE_DIR, 'galpao-estoque.json') }).completarIds(idPeloCodigo(o));
  if (!ids.ok) return { ok: false, erro: ids.erro };
  const agora = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((ok) => setTimeout(ok, ms))), pausa = Number(o.pausaMs) >= 0 ? Number(o.pausaMs) : 700;
  const falta = incompletos(o.CACHE_DIR), antes = lerTentados(o.CACHE_DIR), tentados = {};
  for (const id of falta.keys()) if (Number(antes[id]) > 0) tentados[id] = Number(antes[id]);   /* (quem não falta mais sai do arquivo) */
  /* (Codex #2536) o nunca perguntado primeiro, depois o perguntado há mais tempo: os que o Bling não tem não prendem os outros */
  const fila = [...falta].filter(([id, espera]) => !(agora() - tentados[id] < espera)).map(([id]) => id).sort((a, b) => (tentados[a] || 0) - (tentados[b] || 0)), lidos = [];
  let erro = null, n = 0;
  for (const id of fila.slice(0, MAX)) {
    if (n++) await dorme(pausa);
    let r = null; try { r = await o.blingGet('/produtos/' + id); } catch (e) { r = null; }
    const p = r && r.ok && r.data && r.data.data;
    if (o.esquecerDetalhe) o.esquecerDetalhe(p && p.id != null ? p.id : id);   /* (o detalhe na memória do bipe é de antes deste) */
    if (p && typeof p === 'object' && String(p.id) === id) { Object.defineProperty(p, '_lido_em', { value: agora(), configurable: true }); lidos.push(p); }   /* (Codex #2536: a hora de cada um — o bipe pode ler de novo enquanto a fila anda) */
    else if (!(r && NAO_EXISTE.has(r.status))) { erro = 'o Bling não respondeu o produto (HTTP ' + ((r && r.status) || '?') + ')'; break; }
    tentados[id] = agora();
  }
  const g = require('../galpao-catalogo').doDetalhe(o.CACHE_DIR, lidos);
  if (!g.ok) return { ok: false, erro: g.erro };   /* (não gravou: ninguém fica marcado, a próxima lê de novo) */
  if (n) gravarAtomico(path.join(o.CACHE_DIR, ARQUIVO), JSON.stringify({ ids: tentados }));
  if (erro) return { ok: false, erro, gravados: g.gravados };
  return Object.assign({ ok: true, lidos: lidos.length, gravados: g.gravados, faltam: Math.max(0, fila.length - MAX) }, ids.dados.length ? { ids: ids.dados } : {});
}

async function tocar(empresa) {
  const p = pecas.get(empresa);
  if (!p || p.rodando) return null;
  p.rodando = true;
  try {
    let r; try { r = await passada(p.o); } catch (e) { r = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
    p.em = new Date((p.o.agora || Date.now)()).toISOString(); p.ultimo = r;
    if (r.gravados) console.log('[' + empresa + ' tabela do WMS] ' + r.gravados + ' produto(s) completados com o cadastro do Bling' + (r.faltam ? ', faltam ' + r.faltam : ''));
    if (!r.ok) console.warn('[' + empresa + ' tabela do WMS] ' + r.erro + ' — tento de novo na próxima');
    return r;
  } finally { p.rodando = false; }
}
function estado(empresa) { const p = pecas.get(empresa); return p ? { rodando: p.rodando, em: p.em, ultimo: p.ultimo } : null; }

module.exports = { registrar, tocar, estado, semNoBling, faltaDe, ARQUIVO, MAX };
