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

     `levou`: { SKU: { pedido: { em, qtd, sem } } } — o que cada pedido finalizado levou e quantas sem bipe, quando não foi o que a lista dizia: a conta do próximo do grupo precisa
     (lib/galpao-separacao › saiuSemBaixar).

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
  const saidas = valem(j.saidas), levou = {}; for (const [s, m] of Object.entries(j.levou && typeof j.levou === 'object' ? j.levou : {})) { const v = valem(m); if (Object.keys(v).length) levou[s] = v; }
  return Object.assign({ ok: true, produtos: valem(j.produtos) }, Object.keys(saidas).length ? { saidas } : {}, Object.keys(levou).length ? { levou } : {});
}
const gravar = (pasta, l) => { fs.mkdirSync(pasta, { recursive: true }); gravarAtomico(path.join(pasta, ARQUIVO), JSON.stringify(Object.assign({ produtos: l.produtos || {} }, l.saidas ? { saidas: l.saidas } : {}, l.levou ? { levou: l.levou } : {}))); };
function anotar(pasta, o) {
  const veio = chaveSku(o.veio), dizia = (o.dizia || []).map(chaveSku).filter(Boolean); if (!veio || !dizia.length) return { ok: true };
  const l = ler(pasta, o.em); const produtos = l.ok ? l.produtos : {};   /* o estragado recomeça: perder uma anotação só adia a recontagem */
  for (const s of [veio].concat(dizia)) produtos[s] = { em: new Date(o.em).toISOString(), nota: o.nota == null ? null : String(o.nota), veio, dizia };
  try { gravar(pasta, { produtos, saidas: l.saidas, levou: l.levou }); return { ok: true }; } catch (e) { return { ok: false, erro: 'não anotei a troca (' + e.message + ')' }; }
}
function anotarSaida(pasta, o) {
  /* o produto em duas linhas do pedido (o kit e ele avulso) é um só: soma */
  const porSku = new Map(); for (const x of o.skus || []) { const k = chaveSku(x && x.sku), q = Number(x && x.qtd), y = porSku.get(k); if (!k || !(q > 0)) continue; if (y) { y.q += q; y.caixa = y.caixa || !!x.caixa; } else porSku.set(k, { k, q, caixa: !!x.caixa }); }
  const skus = [...porSku.values()], pedido = String(o.pedido == null ? '?' : o.pedido).slice(0, 30), difere = (o.skus || []).filter((x) => x && x.difere && chaveSku(x.sku) && o.id != null); if (!skus.length && !difere.length) return { ok: true };
  const l = ler(pasta, o.em), saidas = l.saidas || {}, levou = l.levou || {}; let mudou = false;
  for (const x of difere) { const k = chaveSku(x.sku), m = levou[k] || (levou[k] = {}), ja = m[String(o.id)]; if (ja && ja.qtd === x.levou && ja.sem === x.qtd) continue; m[String(o.id)] = { em: new Date(o.em).toISOString(), qtd: x.levou, sem: x.qtd }; mudou = true; }
  for (const x of skus) {
    const ja = saidas[x.k], pedidos = Object.assign({}, ja && ja.pedidos); if (pedidos[pedido] === x.q) continue;
    pedidos[pedido] = x.q; const esta = { em: new Date(o.em).toISOString(), qtd: x.q, pedido }, caixa = x.caixa ? esta : ja && ja.caixa; saidas[x.k] = Object.assign({}, esta, { pedidos }, caixa ? { caixa } : {}); mudou = true;
  }
  if (!mudou) return { ok: true };
  try { gravar(pasta, Object.assign({ produtos: l.produtos }, Object.keys(saidas).length ? { saidas } : {}, Object.keys(levou).length ? { levou } : {})); return { ok: true }; } catch (e) { return { ok: false, erro: 'não anotei o que saiu sem separar (' + e.message + ')' }; }
}
/* (Codex #2824) o código do produto mudou no Bling: as anotações vão junto com a contagem (lib/galpao-sku-trocado › migrar, que grava tudo ou nada) → { arq, antes, depois } | null (nada
   dele aqui, ou o arquivo não lê — a anotação perdida não segura a troca). Com as duas, vale a mais nova — e a da caixa, à parte, também a mais nova (Codex #2824) */
function trocaDeCodigo(pasta, k0, k1) {
  const arq = path.join(pasta, ARQUIVO); let antes, d; try { antes = fs.readFileSync(arq, 'utf8'); d = JSON.parse(antes); } catch (e) { return null; }
  let mudou = false; if (!d || k0 === k1) return null;
  for (const m of [d.produtos, d.saidas]) if (m && typeof m === 'object' && !Array.isArray(m) && Object.prototype.hasOwnProperty.call(m, k0)) {
    const a = m[k0], b = m[k1], [velha, nova] = b && Date.parse(b.em) > Date.parse(a.em) ? [a, b] : [b, a]; const caixa = [a, b].map((x) => x && x.caixa).filter(Boolean).sort((x, y) => Date.parse(y.em) - Date.parse(x.em))[0]; delete m[k0]; mudou = true;
    m[k1] = Object.assign({}, nova, velha && velha.pedidos ? { pedidos: Object.assign({}, velha.pedidos, nova.pedidos) } : {}, caixa ? { caixa } : {});
  }
  const lv = d.levou; if (lv && typeof lv === 'object' && !Array.isArray(lv) && Object.prototype.hasOwnProperty.call(lv, k0)) { lv[k1] = Object.assign({}, lv[k0], lv[k1]); delete lv[k0]; mudou = true; }
  return mudou ? { arq, antes, depois: JSON.stringify(d) } : null;
}
module.exports = { ARQUIVO, VALE_DIAS, ler, anotar, anotarSaida, trocaDeCodigo };
