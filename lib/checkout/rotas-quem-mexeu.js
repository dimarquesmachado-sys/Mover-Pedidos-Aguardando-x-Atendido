'use strict';
/* 26/12/2026 — QUEM MEXEU NESTA EMPRESA: os nomes gravados nos registros do checkout e do WMS dela, e quais NÃO estão na lista de operadores. É o que responde
   "alguém de fora usou o sistema?" (o dono, 26/12). Só leitura, só admin:
     GET <prefixo>/quem-mexeu → { ok, operadores, nomes: [{ nome, na_lista, vezes, primeira, ultima, onde }], arquivos, ilegiveis, grandes }
   Lê os arquivos da pasta da empresa que guardam ação de gente (contagem, posições, separação, finalizados, localização…) e junta todo campo de
   autor (quem, por, contado_por…). Arquivo que não deu pra ler ou grande demais é DITO: a resposta não finge que olhou. */
const fs = require('fs');
const path = require('path');

const RE_ARQUIVO = /^(_contagem.*|galpao-.*|conferidos.*|reservas|localizacao-log|_sem.*|_peso.*|_produto-volumes.*|_nf.*)\.jsonl?$/i;
const RE_AUTOR = /^(quem|por|operador|[a-z]+_por)$/, RE_QUANDO = /^(em|quando|ts|agora|data|hora|criada_em|atualizado_em|[a-z]+_em)$/;
const MAX_BYTES = 40 * 1024 * 1024;

/* anda no dado e chama achou(nome, quando) em cada campo de autor; o "quando" é o do mesmo objeto, ou o do que o contém */
function andar(v, quando, achou, fundo) {
  if (!v || typeof v !== 'object' || fundo > 12) return;
  if (Array.isArray(v)) { for (const x of v) andar(x, quando, achou, fundo + 1); return; }
  let q = quando;
  for (const k of Object.keys(v)) if (RE_QUANDO.test(k)) { const t = typeof v[k] === 'number' && v[k] > 1e12 ? v[k] : typeof v[k] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v[k]) ? Date.parse(v[k]) : NaN; if (Number.isFinite(t)) { q = t; break; } }
  for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'string') { if (RE_AUTOR.test(k) && x.trim()) achou(x.trim().slice(0, 40), q); } else andar(x, q, achou, fundo + 1); }
}
function varrer(pasta, operadores) {
  const nomes = new Map(), arquivos = [], ilegiveis = [], grandes = [];
  for (const f of fs.readdirSync(pasta).filter((x) => RE_ARQUIVO.test(x)).sort()) {
    const achou = (nome, t) => { let n = nomes.get(nome); if (!n) nomes.set(nome, n = { nome, vezes: 0, a: null, b: null, onde: new Set() }); n.vezes++; n.onde.add(f); if (t) { if (!n.a || t < n.a) n.a = t; if (!n.b || t > n.b) n.b = t; } };
    try {
      const arq = path.join(pasta, f); if (fs.statSync(arq).size > MAX_BYTES) { grandes.push(f); continue; }
      const txt = fs.readFileSync(arq, 'utf8');
      if (/\.jsonl$/i.test(f)) { let ruins = 0; for (const l of txt.split('\n')) if (l.trim()) { try { andar(JSON.parse(l), null, achou, 0); } catch (e) { ruins++; } } if (ruins) ilegiveis.push(f + ' (' + ruins + ' linha(s))'); }
      else andar(JSON.parse(txt), null, achou, 0);
      arquivos.push(f);
    } catch (e) { ilegiveis.push(f); }
  }
  const lista = new Set(Object.keys(operadores || {})), iso = (t) => (t ? new Date(t).toISOString() : null);
  return { nomes: [...nomes.values()].map((n) => ({ nome: n.nome, na_lista: lista.has(n.nome), vezes: n.vezes, primeira: iso(n.a), ultima: iso(n.b), onde: [...n.onde] })).sort((a, b) => a.na_lista - b.na_lista || b.vezes - a.vezes), arquivos, ilegiveis, grandes };
}

function criar(o) {
  for (const n of ['prefixo', 'json', 'CACHE_DIR', 'lerOperadores', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-quem-mexeu: falta ' + n);
  return async function rotaQuemMexeu(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== o.prefixo + '/quem-mexeu') return false;
    if (method !== 'GET') { o.json(res, 405, { ok: false, erro: 'só GET' }); return true; }
    /* (o portão já conferiu: ou a chave de admin, ou a sessão de alguém da lista) */
    if (req._admKey !== true && o.souAdmin(String(req._op || '')) !== true) { o.json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    try { const ops = o.lerOperadores(); o.json(res, 200, Object.assign({ ok: true, operadores: Object.keys(ops) }, varrer(o.CACHE_DIR, ops))); }
    catch (e) { console.error('[quem-mexeu] ' + e.message); o.json(res, 500, { ok: false, erro: 'não deu pra ler a pasta dos registros desta empresa' }); }
    return true;
  };
}

module.exports = { criar, varrer };
