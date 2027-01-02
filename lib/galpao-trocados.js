'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-trocados.js — A TROCA NA SEPARAÇÃO PEDE RECONTAGEM (31/12/2026)

   Voltou outro produto na devolução (lib/galpao-devolucao-trocada): a venda era do X e saiu o Y. No Bling fica certo: o X saiu e voltou pela
   nota, e o Y nunca mexeu. No WMS, não: a separação baixou o X da posição, e quem saiu da prateleira foi o Y. Se a posição foi contada ANTES
   da troca, o X fica com peças a menos e o Y, guardado de volta, com peças a mais. O dono, 31/12: "A GUARDAR do WMS produto Y … apenas só
   fala pra guardar em estoque como se nunca tivesse sido mexido é isso?".

   Ninguém sabe se a contagem veio antes ou depois da troca. Então, ao guardar a peça trocada, os dois produtos ficam anotados aqui, e a 🔢
   contagem cíclica (lib/galpao-ciclica, motivo 'trocado') pede a recontagem das posições de peça SOLTA deles — a caixa fechada não é de onde
   sai a peça errada — até alguém contar. Contou depois da anotação: sai da fila sozinha.

     anotar(pasta, { veio, dizia: [sku], nota, em }) → { ok } | { ok: false, erro } · ler(pasta, agora) → { ok, produtos: { SKU: { em, nota, veio, dizia } } } | { ok: false, erro }
   02/01/2027 — E O QUE SAIU SEM SEPARAR: o pedido que o admin liberou (ou o de antes da trava) é finalizado sem o bipe da posição, e é o bipe que baixa a contagem: a mercadoria
   ia embora e a prateleira do WMS ficava com ela pra sempre. De que posição saiu, ninguém disse — então o produto entra na mesma fila de recontar.
     anotarSaida(pasta, { skus: [{ sku, qtd, caixa }], pedido, em }) → { ok } | { ok: false, erro } — a anotação fica em `saidas`, à parte das trocas (Codex #2824: uma apagava a
     outra): { SKU: { em, qtd, pedido, pedidos, caixa? } }. `caixa`: { em, qtd, pedido } da última que saiu com o produto só em caixa fechada — é ela que se conta; sem isso, só a
     peça solta (a saída seguinte, já com peça solta, não apaga a da caixa). Vale o que era
     NA HORA: a solta contada zero some da contagem, e a caixa fechada não tem nada com isso. O pedido reaberto e finalizado de novo (`pedidos`) não pede outra vez.

   Um arquivo por empresa (galpao-trocados.json); a anotação vale VALE_DIAS. Não segura nada: sem conseguir gravar ou ler, guardar e contar seguem.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { chaveSku } = require('./galpao-estoque');
const ARQUIVO = 'galpao-trocados.json', VALE_DIAS = 120;

function ler(pasta, agora) {
  let t; try { t = fs.readFileSync(path.join(pasta, ARQUIVO), 'utf8'); } catch (e) { return e.code === 'ENOENT' ? { ok: true, produtos: {} } : { ok: false, erro: 'não li os produtos trocados (' + e.message + ')' }; }
  let j; try { j = JSON.parse(t); } catch (e) { j = null; }
  if (!j || typeof j !== 'object' || !j.produtos || typeof j.produtos !== 'object' || Array.isArray(j.produtos)) return { ok: false, erro: 'o arquivo dos produtos trocados está estragado' };
  const valem = (m) => { const r = {}; for (const [s, x] of Object.entries(m && typeof m === 'object' && !Array.isArray(m) ? m : {})) { const em = Date.parse((x || {}).em); if (Number.isFinite(em) && Number(agora) - em < VALE_DIAS * 86400000) r[s] = x; } return r; };
  const saidas = valem(j.saidas); return Object.assign({ ok: true, produtos: valem(j.produtos) }, Object.keys(saidas).length ? { saidas } : {});
}
const gravar = (pasta, l) => { fs.mkdirSync(pasta, { recursive: true }); gravarAtomico(path.join(pasta, ARQUIVO), JSON.stringify(Object.assign({ produtos: l.produtos || {} }, l.saidas ? { saidas: l.saidas } : {}))); };
function anotar(pasta, o) {
  const veio = chaveSku(o.veio), dizia = (o.dizia || []).map(chaveSku).filter(Boolean); if (!veio || !dizia.length) return { ok: true };
  const l = ler(pasta, o.em); const produtos = l.ok ? l.produtos : {};   /* o estragado recomeça: perder uma anotação só adia a recontagem */
  for (const s of [veio].concat(dizia)) produtos[s] = { em: new Date(o.em).toISOString(), nota: o.nota == null ? null : String(o.nota), veio, dizia };
  try { gravar(pasta, { produtos, saidas: l.saidas }); return { ok: true }; } catch (e) { return { ok: false, erro: 'não anotei a troca (' + e.message + ')' }; }
}
function anotarSaida(pasta, o) {
  const skus = (o.skus || []).map((x) => ({ k: chaveSku(x && x.sku), q: Number(x && x.qtd), caixa: !!(x && x.caixa) })).filter((x) => x.k && x.q > 0), pedido = String(o.pedido == null ? '?' : o.pedido).slice(0, 30); if (!skus.length) return { ok: true };
  const l = ler(pasta, o.em), saidas = l.saidas || {}; let mudou = false;
  for (const x of skus) {
    const ja = saidas[x.k], pedidos = Object.assign({}, ja && ja.pedidos); if (pedidos[pedido] === x.q) continue;
    pedidos[pedido] = x.q; const esta = { em: new Date(o.em).toISOString(), qtd: x.q, pedido }, caixa = x.caixa ? esta : ja && ja.caixa; saidas[x.k] = Object.assign({}, esta, { pedidos }, caixa ? { caixa } : {}); mudou = true;
  }
  if (!mudou) return { ok: true };
  try { gravar(pasta, { produtos: l.produtos, saidas }); return { ok: true }; } catch (e) { return { ok: false, erro: 'não anotei o que saiu sem separar (' + e.message + ')' }; }
}
module.exports = { ARQUIVO, VALE_DIAS, ler, anotar, anotarSaida };
