'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/produto-volumes-varredura.js — OS PEDIDOS QUE JÁ ESTAVAM NA FILA QUANDO O 📦 VOLUMES CHEGOU (21/12/2026)

   O produto em mais de um volume (lib/produto-volumes, docs/PRODUTO-VOLUMES.md): o ciclo grava o Volumes do Bling de cada produto
   que um pedido lê ao baixar o pedido (lib/checkout/ciclo-empresa › cachearPedido). Mas o pedido que JÁ estava baixado (com a
   etiqueta) não é baixado de novo — e o GH1T vendido antes do deploy, que ninguém abriu no 🔎 Buscar produto, chegaria ao checkout
   como 1 volume (Codex #1438). Reprocessar a fila inteira (subir o SCHEMA) relia cada pedido e cada kit do Bling.
   Aqui, UMA vez: os SKUs das peças bipadas dos pedidos da fila (o item simples; no kit, cada componente) que o registro ainda não
   tem — cada um lido no Bling (pelo código, o detalhe), e o Volumes gravado (doBling). Quem chama (o ciclo) só chama fora do
   horário do galpão (a cota do Bling é da operação). Terminou sem falha nenhuma: marca feito e não roda mais; com falha (ou passou
   do teto da noite), tenta de novo na próxima vez — os SKUs já lidos ficam anotados no arquivo da varredura e não são relidos.

     varrerJaCacheados({ CACHE_DIR, ids, readJson, blingGet, produtoDetalhe, sleep, PAUSA_MS, agora })
       → { ok: true, feito: true, lidos, gravados } | { ok: true, feito: false, lidos, gravados, faltou } | { ok: true, jaFeito: true }
     feito(dir) → true | false
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const VOL = require('./produto-volumes');
const { escolher, POR_BUSCA } = require('./checkout/cadastro-do-sku');

const NOME = '_produto-volumes-varredura.json';
const MAX_SKUS = 600;   /* (uma noite não vira um dia: a fila de verdade tem dezenas a poucas centenas de SKUs) */
const arquivo = (dir) => path.join(String(dir || ''), NOME);

function lerMarca(dir) {
  try { const j = JSON.parse(fs.readFileSync(arquivo(dir), 'utf8')); return (j && typeof j === 'object') ? j : {}; } catch (e) { return {}; }
}
function feito(dir) { return lerMarca(dir).feito === true; }
function gravarMarca(dir, j) {
  const f = arquivo(dir), tmp = f + '.novo-' + process.pid;
  try { fs.writeFileSync(tmp, JSON.stringify(j)); fs.renameSync(tmp, f); return true; } catch (e) { try { fs.unlinkSync(tmp); } catch (_) { /* nada */ } return false; }
}

async function varrerJaCacheados(o) {
  const { CACHE_DIR, ids, readJson, blingGet, produtoDetalhe } = o;
  const sleep = o.sleep || (async () => {}), PAUSA_MS = o.PAUSA_MS || 0, agora = o.agora || (() => Date.now());
  const marca = lerMarca(CACHE_DIR);
  if (marca.feito === true) return { ok: true, jaFeito: true };
  const jaLidos = new Set(Array.isArray(marca.lidos_skus) ? marca.lidos_skus.map((x) => String(x).toUpperCase()) : []);
  const lido = VOL.ler(CACHE_DIR);
  if (!lido.ok) return { ok: false, erro: lido.erro };   /* (registro ilegível: não se sabe o que falta — não varre no escuro) */
  const skus = [], vistos = new Set();
  const juntar = (sku) => { const s = String(sku || '').trim(), k = s.toUpperCase(); if (s && !vistos.has(k) && !lido.skus[k] && !jaLidos.has(k)) { vistos.add(k); skus.push(s); } };
  for (const id of (Array.isArray(ids) ? ids : [])) {
    if (!/^\d+$/.test(String(id))) continue;
    const ped = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
    for (const it of ((ped && Array.isArray(ped.itens)) ? ped.itens : [])) {
      if (it && it.tipo === 'kit' && Array.isArray(it.componentes) && it.componentes.length) it.componentes.forEach((c) => juntar(c && c.sku));
      else juntar(it && it.sku);
    }
  }
  let lidos = 0, gravados = 0;
  const faltou = [];
  for (const sku of skus.slice(0, MAX_SKUS)) {
    let prod = null;
    try {
      /* (Codex #1438) o `?codigo=` do Bling diferencia maiúscula: a grafia do pedido, toda em maiúscula e toda em minúscula — como
         a busca do produto (lib/checkout/rotas-catalogo). Achou numa, é ele; sem resposta numa grafia, não dá pra dizer que não existe */
      let achado = null, falhou = false;
      for (const g of [...new Set([sku, sku.toUpperCase(), sku.toLowerCase()])]) {
        /* (29/12) o produto DESTE código, nunca o excluído (lib/checkout/cadastro-do-sku) — com `limite=1` o certo podia ficar de fora; a
           resposta sem a lista não é "não existe" */
        const r = await blingGet(`/produtos?codigo=${encodeURIComponent(g)}&limite=${POR_BUSCA}`);
        await sleep(PAUSA_MS);
        if (!r || !r.ok || !r.data || !Array.isArray(r.data.data)) { falhou = true; break; }
        achado = escolher(r.data.data, sku).provavel;
        if (achado) break;
      }
      if (falhou) { faltou.push(sku); continue; }
      if (!achado) { lidos++; jaLidos.add(sku.toUpperCase()); continue; }   /* (o SKU que não existe mais no Bling: nada a gravar) */
      prod = await produtoDetalhe(achado.id);
      await sleep(PAUSA_MS);
    } catch (e) { faltou.push(sku); continue; }
    if (!prod || String(prod.codigo || '').trim().toUpperCase() !== sku.toUpperCase()) { faltou.push(sku); continue; }
    lidos++;
    const n = Number(prod.volumes);
    if (prod.volumes != null && Number.isFinite(n)) {
      const g = VOL.doBling(CACHE_DIR, sku, Math.floor(n), agora(), { soSeNovo: true });
      if (!g.ok) { faltou.push(sku); continue; }
      if (g.mudou) gravados++;
    }
    jaLidos.add(sku.toUpperCase());
  }
  if (skus.length > MAX_SKUS) faltou.push('…+' + (skus.length - MAX_SKUS));
  const em = new Date(agora()).toISOString();
  if (faltou.length) { gravarMarca(CACHE_DIR, { feito: false, em, lidos_skus: [...jaLidos] }); return { ok: true, feito: false, lidos, gravados, faltou }; }
  if (!gravarMarca(CACHE_DIR, { feito: true, em, lidos, gravados })) return { ok: true, feito: false, lidos, gravados, faltou: ['(a marca de feito não gravou)'] };
  return { ok: true, feito: true, lidos, gravados };
}

module.exports = { varrerJaCacheados, feito, NOME, MAX_SKUS };
