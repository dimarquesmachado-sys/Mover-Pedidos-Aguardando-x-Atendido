'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-skus-repetidos.js — O MESMO SKU (OU EAN) NAS DUAS EMPRESAS DO GALPÃO (02/12/2026)

   O dono (a Girassol vai incorporar a GOOD; até lá cada empresa tem o Bling dela e o WMS lê as duas — lib/checkout/
   galpao-vizinha): "o sistema já lê os 2 estoques, girassol e GOOD. eu só preciso da sua ajuda pra checar se tem SKU
   igual. se tiver, precisava já saber quais e de repente vejo de alterar o SKU da GOOD … pq depois, cada empresa tendo
   um SKU único sem repetir, fica fácil puxar um relatório e saber o q e qto é de cada empresa".

   Por que importa: o SKU que existe nas duas cai SEMPRE na empresa de quem está logado (a busca do WMS — "o desta empresa
   fica", lib/checkout/rotas-catalogo); o EAN igual com SKU diferente, idem no bipe. A caixa da GOOD contada por alguém
   da Girassol iria pra contagem da Girassol.

   A conferência compara o ÍNDICE DO CATÁLOGO de cada empresa (o arquivo que a indexação completa grava — o mesmo da
   busca por nome; nenhuma chamada ao Bling) e devolve:
     · skus — o mesmo SKU (sem diferença de maiúscula/espaço) nas duas, com o nome e o EAN de cada lado;
     · eans — o mesmo EAN com SKU DIFERENTE em cada uma (o mesmo SKU com o mesmo EAN já está na lista de cima).
   Índice vazio de um dos lados NÃO é "nenhum repetido": é erro dito (número errado é pior que ausente).
   Codex #1093 (P2): o índice de antes guardava UM produto por EAN — o outro da mesma empresa com o mesmo EAN sumia dele (e
   daqui). A indexação passou a guardar todo produto (lib/checkout/ciclo-empresa); o índice feito antes disso vem com
   `incompleto` (o nome da empresa), a tela e a planilha avisam: rode a indexação do catálogo dela de novo.
   Codex #1093 (3ª): o EAN de dois produtos da mesma empresa traz OS DOIS pra comparação do EAN — cada par de SKU diferente
   entre as empresas é uma linha (antes só o dono da chave do EAN entrava). (4ª): o produto com mais de um EAN guarda todos
   (`eans`) em cada chave dele — o código que outro produto tomou continua contando como dele.

   Rota (sessão + admin explícito — a mesma regra da aprovação; empresa sem o WMS: lib/checkout/rotas-galpao-desligado):
     GET <prefixo>/galpao-aprovar-skus-repetidos              { ok, empresa:{nome,produtos,indice_em}, vizinha:{…}, skus, eans }
     GET <prefixo>/galpao-aprovar-skus-repetidos?formato=csv  a mesma lista em planilha (; e BOM, pro Excel)
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* o índice (chave = EAN só dígitos, ou "sku:<código>" pra quem não tem EAN) → por SKU e por EAN */
function catalogo(idx) {
  const porSku = new Map(), porEan = new Map();
  if (!idx || typeof idx !== 'object') return { porSku, porEan };
  for (const chave of Object.keys(idx)) {
    const it = idx[chave];
    const sku = it && it.sku != null ? String(it.sku).trim() : '';
    if (!sku) continue;
    const k = sku.toUpperCase();
    const p = porSku.get(k) || { sku, nome: '', eans: [], kit: false };
    if (!p.nome && it.nome) p.nome = String(it.nome);
    if (it.kit === true) p.kit = true;
    /* os EANs do produto: a chave (só dígitos); o `ean` do que ficou pela chave do SKU (dividia o EAN com outro da mesma
       empresa); e os `eans` do produto com mais de um — o código que outro produto tomou continua dele (Codex #1093, 4ª) */
    const dele = [];
    for (const x of [/^\d+$/.test(chave) ? chave : '', it.ean].concat(Array.isArray(it.eans) ? it.eans : [])) {
      const e = x == null ? '' : String(x);
      if (/^\d+$/.test(e) && !dele.includes(e)) dele.push(e);
    }
    for (const ean of dele) {
      if (!p.eans.includes(ean)) p.eans.push(ean);
      if (!porEan.has(ean)) porEan.set(ean, new Set());
      porEan.get(ean).add(k);   /* TODO SKU do EAN, não só o dono da chave (Codex #1093, 3ª) */
    }
    porSku.set(k, p);
  }
  return { porSku, porEan };
}

const lado = (p) => ({ sku: p.sku, nome: p.nome, eans: p.eans.slice().sort(), kit: p.kit });

function comparar(meuIdx, delaIdx) {
  const a = catalogo(meuIdx), b = catalogo(delaIdx);
  const skus = [];
  for (const [k, pa] of a.porSku) {
    const pb = b.porSku.get(k);
    if (!pb) continue;
    skus.push({ sku: pa.sku, aqui: lado(pa), la: lado(pb), mesmo_ean: pa.eans.some((e) => pb.eans.includes(e)) });
  }
  skus.sort((x, y) => x.sku.localeCompare(y.sku, 'pt-BR', { numeric: true }));
  const eans = [];
  for (const [ean, daqui] of a.porEan) {
    const dela = b.porEan.get(ean);
    if (!dela) continue;
    for (const ka of daqui) for (const kb of dela) {
      if (ka === kb) continue;   /* o mesmo SKU com o mesmo EAN já está na lista de cima */
      eans.push({ ean, aqui: lado(a.porSku.get(ka)), la: lado(b.porSku.get(kb)) });
    }
  }
  eans.sort((x, y) => x.ean.localeCompare(y.ean) || x.aqui.sku.localeCompare(y.aqui.sku) || x.la.sku.localeCompare(y.la.sku));
  return { skus, eans, total_aqui: a.porSku.size, total_la: b.porSku.size };
}

/* planilha: ; e BOM (o Excel em português abre certo); célula que começa com = + - @ não vira fórmula */
function celula(v) {
  let s = String(v == null ? '' : v).replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return /[";]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csv(r, nomeAqui, nomeLa, incompleto) {
  const cab = ['tipo', 'código repetido', 'SKU ' + nomeAqui, 'nome ' + nomeAqui, 'EAN ' + nomeAqui, 'SKU ' + nomeLa, 'nome ' + nomeLa, 'EAN ' + nomeLa, 'obs'];
  const linhas = [cab];
  if (incompleto && incompleto.length) linhas.push(['AVISO', '', '', '', '', '', '', '', avisoIncompleto(incompleto)]);
  const kit = (x, y) => [x.kit ? 'kit na ' + nomeAqui : '', y.kit ? 'kit na ' + nomeLa : ''].filter(Boolean).join(', ');
  for (const s of r.skus) linhas.push(['SKU igual', s.sku, s.aqui.sku, s.aqui.nome, s.aqui.eans.join(' '), s.la.sku, s.la.nome, s.la.eans.join(' '),
    [s.mesmo_ean ? 'mesmo EAN' : 'EAN diferente', kit(s.aqui, s.la)].filter(Boolean).join(', ')]);
  for (const e of r.eans) linhas.push(['EAN igual, SKU diferente', e.ean, e.aqui.sku, e.aqui.nome, e.ean, e.la.sku, e.la.nome, e.ean, kit(e.aqui, e.la)]);
  return '﻿' + linhas.map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
}

function avisoIncompleto(nomes) {
  return 'o índice do catálogo da ' + nomes.join(' e da ') + ' é de antes desta conferência: produto que divide o EAN com outro da mesma empresa pode faltar — rode a indexação do catálogo de novo';
}

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'souAdmin', 'lerIndiceEan', 'vizinha', 'nome']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-galpao-skus-repetidos: falta ' + n + ' no contexto');
  }
  const { prefixo, json, validarSessao } = ctx;
  const CAMINHO = prefixo + '/galpao-aprovar-skus-repetidos';
  const indiceEm = () => { try { return (typeof ctx.getIdxStatus === 'function' && (ctx.getIdxStatus() || {}).fim) || null; } catch (e) { return null; } };

  return async function rotasGalpaoSkusRepetidos(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== CAMINHO) return false;
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'só GET' }); return true; }
    const sess = validarSessao(req.headers && req.headers['cookie']);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    if (ctx.souAdmin(String(sess.nome || sess || '')) !== true) { json(res, 403, { ok: false, erro: 'só o admin confere os catálogos' }); return true; }

    let v = null;
    try { v = ctx.vizinha(); } catch (e) { v = null; }
    if (!v) { json(res, 200, { ok: false, erro: 'a ' + ctx.nome + ' não divide o galpão com outra empresa — não tem com quem comparar' }); return true; }
    if (!v.catalogo || typeof v.catalogo.indice !== 'function') { json(res, 200, { ok: false, erro: 'o catálogo da ' + v.nome + ' não está carregado neste servidor — tente de novo em instantes' }); return true; }
    let meu, dela;
    try { meu = ctx.lerIndiceEan(); } catch (e) { json(res, 200, { ok: false, erro: 'não consegui ler o índice do catálogo da ' + ctx.nome + ': ' + String(e.message || e) }); return true; }
    try { dela = v.catalogo.indice(); } catch (e) { json(res, 200, { ok: false, erro: 'não consegui ler o índice do catálogo da ' + v.nome + ': ' + String(e.message || e) }); return true; }
    const r = comparar(meu, dela);
    const vazio = r.total_aqui === 0 ? ctx.nome : r.total_la === 0 ? v.nome : null;
    if (vazio) { json(res, 200, { ok: false, erro: 'o índice do catálogo da ' + vazio + ' está vazio — rode a indexação do catálogo dela antes (sem ele não dá pra dizer o que repete)' }); return true; }

    const completo = (f) => { try { return f() === true; } catch (e) { return false; } };
    const incompleto = [];
    if (!completo(() => typeof ctx.getIdxStatus === 'function' && (ctx.getIdxStatus() || {}).todos_os_skus)) incompleto.push(ctx.nome);
    if (!completo(() => typeof v.catalogo.indiceCompleto === 'function' && v.catalogo.indiceCompleto())) incompleto.push(v.nome);
    if (urlObj.searchParams.get('formato') === 'csv') {
      const nome = 'skus-repetidos-' + String(ctx.nome).replace(/[^\w-]+/g, '') + '-' + String(v.nome).replace(/[^\w-]+/g, '') + '.csv';
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + nome + '"', 'Cache-Control': 'no-store' });
      res.end(csv(r, ctx.nome, v.nome, incompleto));
      return true;
    }
    let delaEm = null;
    try { delaEm = typeof v.catalogo.indiceEm === 'function' ? v.catalogo.indiceEm() : null; } catch (e) { delaEm = null; }
    json(res, 200, {
      ok: true,
      empresa: { nome: ctx.nome, produtos: r.total_aqui, indice_em: indiceEm() },
      vizinha: { nome: v.nome, produtos: r.total_la, indice_em: delaEm },
      skus: r.skus, eans: r.eans,
      incompleto, aviso: incompleto.length ? avisoIncompleto(incompleto) : null,
    });
    return true;
  };
}

module.exports = { criar, comparar, csv };
