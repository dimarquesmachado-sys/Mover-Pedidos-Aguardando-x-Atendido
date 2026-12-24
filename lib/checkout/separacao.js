'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   SEPARAÇÃO (lista de picking por SKU e por pedido) — peça única (25/10/2026). Era o `separacao.js` de cada empresa:
   87 linhas idênticas nas três (só o comentário do cabeçalho mudava). criarSeparacao(base) — `base` é o módulo base DA
   empresa (manifesto, conferidos, localização dela).
   ───────────────────────────────────────────────────────────────────────────── */
const fs    = require('fs');
const path  = require('path');
const fetch = require('node-fetch');

/* (v124) OS ITENS DO PEDIDO COMO A SEPARAÇÃO OS VÊ: o kit já nos componentes. A mesma régua da lista de separação pela posição
   (montarSeparacaoPorPedido, abaixo) e da trava da finalização, que confere a composição de AGORA contra a da lista
   (lib/checkout/rotas-galpao-separacao) → [{ sku, ean, descricao, qtd, dim }] (o sem SKU: '(sem SKU)'; 09/12 — `dim`: a medida do produto
   que o ciclo guardou, lib/checkout/medida-produto | null — a onda põe o pedido num lugar do carrinho em que ele cabe) */
function itensDoPedido(snap) {
  const r = [];
  const add = (sku, ean, descricao, qtd, dim) => r.push({ sku: sku || '(sem SKU)', ean: ean || '', descricao: descricao || '', qtd: Number(qtd || 0), dim: dim || null });
  for (const it of ((snap && snap.itens) || [])) {
    if (it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.length) {
      for (const c of it.componentes) add(c.sku, c.ean, c.descricao, c.qtd, c.dim);
    } else { add(it.sku, it.ean, it.descricao, it.qtd, it.dim); }
  }
  return r;
}

function criarSeparacao(base) {
  if (!base) throw new Error('lib/checkout/separacao: falta o base da empresa');
  const { BLING_BASE, CACHE_DIR, SIT_ATENDIDO, SIT_VERIFICADO, SYNC_ON, JANELA_DIAS, PAUSA_MS, RETENCAO_DIAS, ETIQ_FORMATO, CRON_EXPR,
    MANIFEST_FILE, SKU_EAN_FILE, CONFERIDOS_FILE, RESERVAS_FILE, RESERVA_TTL_MS, KIT_CACHE_FILE, LOC_FILE, LOC_LOG_FILE, EAN_INDEX_FILE,
    ARQUIVO_DIR, ARQUIVO_DIAS, SMTP_HOST, SMTP_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_DEST, SCHEMA, LOJA_MKT, MKT_NOME,
    sleep, ensureDir, readJson, writeJson, dataISO, json, html, manifest, salvarManifest, skuEanCache, locCache, salvarLoc,
    salvarSkuEan, lerIndiceEan, lerReservas, lerOperadores, lerAdmins, ehAdmin, blingGet, blingWrite, moverSituacao } = base;


  /* 24/12 — sem nota fiscal não separa (lib/checkout/pedido-sem-nf; o liberado pelo admin, sim) */
  const semNF = (id, snap) => { const s = require('./pedido-sem-nf').situacao(CACHE_DIR, id, snap); return !!(s && s.bloqueado); };

  function montarSeparacao(mktFiltro) {
    const man = manifest();
    const conf = readJson(CONFERIDOS_FILE, {});
    const loc = locCache();
    const mapa = {};       // sku -> { sku, descricao, ean, loc, qtd }
    const counts = {};     // marketplace -> nº de pedidos (não-finalizados)
    let pedidos = 0;
    for (const id of Object.keys(man)) {
      if (conf[id]) continue;                              // já finalizado → fora da separação
      if (!man[id].tem_etiqueta) continue;                 // sem etiqueta → fora da separação (não dá pra despachar)
      const snap = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
      if (!snap || semNF(id, snap)) continue;
      const mkt = snap.marketplace || 'outro';
      counts[mkt] = (counts[mkt] || 0) + 1;
      if (mktFiltro && mkt !== mktFiltro) continue;
      pedidos++;
      const add = (sku, ean, descricao, qtd) => {
        const k = sku || '(sem SKU)';
        if (!mapa[k]) mapa[k] = { sku: k, descricao: descricao || '', ean: ean || '', loc: loc[k] || '', qtd: 0 };
        mapa[k].qtd += Number(qtd || 0);
        if (!mapa[k].ean && ean) mapa[k].ean = ean;
        if (!mapa[k].descricao && descricao) mapa[k].descricao = descricao;
      };
      for (const it of (snap.itens || [])) {
        if (it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.length) {
          for (const c of it.componentes) add(c.sku, c.ean, c.descricao, c.qtd);
        } else {
          add(it.sku, it.ean, it.descricao, it.qtd);
        }
      }
    }
    // ordena por LOCALIZAÇÃO (ordem de picking; vazias por último), depois por SKU
    const linhas = Object.values(mapa).sort((a, b) => {
      const la = a.loc || '', lb = b.loc || '';
      if (!la && lb) return 1;
      if (la && !lb) return -1;
      if (la !== lb) return la.localeCompare(lb, 'pt', { numeric: true });
      return String(a.sku).localeCompare(String(b.sku));
    });
    const total_itens = linhas.reduce((s, l) => s + l.qtd, 0);
    return { ok: true, mkt: mktFiltro || null, pedidos, total_skus: linhas.length, total_itens, counts, linhas };
  }

  /* 06/12 — o filtro 'flex' (a tela de separar pela posição): os pedidos FLEX de qualquer marketplace, pela mesma marca do
     manifesto que o ⚡ FLEX do checkout usa (o `flex` que o ciclo põe pelo serviço de entrega — lib/checkout/ciclo-empresa).
     `total_flex`: quantos da separação de hoje são FLEX; cada pedido diz se é */
  function montarSeparacaoPorPedido(mktFiltro) {
    const man = manifest();
    const conf = readJson(CONFERIDOS_FILE, {});
    const loc = locCache();
    const lista = [];
    const counts = {};
    let totalFlex = 0;
    for (const id of Object.keys(man)) {
      if (conf[id]) continue;                                // já finalizado → fora
      if (!man[id].tem_etiqueta) continue;                   // sem etiqueta → fora (não despacha)
      const snap = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
      if (!snap || semNF(id, snap)) continue;
      const mkt = snap.marketplace || 'outro', flex = !!man[id].flex;
      counts[mkt] = (counts[mkt] || 0) + 1;
      if (flex) totalFlex++;
      if (mktFiltro === 'flex' ? !flex : (mktFiltro && mkt !== mktFiltro)) continue;
      const itens = itensDoPedido(snap).map((x) => ({ sku: x.sku, ean: x.ean, descricao: x.descricao, loc: (x.sku !== '(sem SKU)' && loc[x.sku]) || '', qtd: x.qtd, dim: x.dim }));
      itens.sort((a, b) => { const la = a.loc || '', lb = b.loc || ''; if (!la && lb) return 1; if (la && !lb) return -1; return la.localeCompare(lb, 'pt', { numeric: true }); });
      /* 05/12: o `id` — a lista de separação pela posição (lib/galpao-separacao) guarda o pedido por ele */
      lista.push({ id, numero: snap.numero || id, marketplace: mkt, flex, cliente: snap.cliente || '', nf: (snap.nf && snap.nf.numero) || '', tem_etiqueta: true, tem_nf: !!(snap.nf && snap.nf.numero), itens });
    }
    lista.sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt', { numeric: true }));
    const total_itens = lista.reduce((s, p) => s + p.itens.reduce((ss, i) => ss + i.qtd, 0), 0);
    return { ok: true, mkt: mktFiltro || null, total_pedidos: lista.length, total_itens, counts, total_flex: totalFlex, pedidos: lista };
  }

  return { montarSeparacao, montarSeparacaoPorPedido };
}

module.exports = { criarSeparacao, itensDoPedido };
