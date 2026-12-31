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
   Um arquivo por empresa (galpao-trocados.json); a anotação vale VALE_DIAS. Não segura nada: sem conseguir gravar ou ler, guardar e contar seguem.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica'), { chaveSku } = require('./galpao-estoque');
const ARQUIVO = 'galpao-trocados.json', VALE_DIAS = 120;

function ler(pasta, agora) {
  let t; try { t = fs.readFileSync(path.join(pasta, ARQUIVO), 'utf8'); } catch (e) { return e.code === 'ENOENT' ? { ok: true, produtos: {} } : { ok: false, erro: 'não li os produtos trocados (' + e.message + ')' }; }
  let j; try { j = JSON.parse(t); } catch (e) { j = null; }
  if (!j || typeof j !== 'object' || !j.produtos || typeof j.produtos !== 'object' || Array.isArray(j.produtos)) return { ok: false, erro: 'o arquivo dos produtos trocados está estragado' };
  const produtos = {}; for (const [s, x] of Object.entries(j.produtos)) { const em = Date.parse((x || {}).em); if (Number.isFinite(em) && Number(agora) - em < VALE_DIAS * 86400000) produtos[s] = x; }
  return { ok: true, produtos };
}
function anotar(pasta, o) {
  const veio = chaveSku(o.veio), dizia = (o.dizia || []).map(chaveSku).filter(Boolean); if (!veio || !dizia.length) return { ok: true };
  const l = ler(pasta, o.em); const produtos = l.ok ? l.produtos : {};   /* o estragado recomeça: perder uma anotação só adia a recontagem */
  for (const s of [veio].concat(dizia)) produtos[s] = { em: new Date(o.em).toISOString(), nota: o.nota == null ? null : String(o.nota), veio, dizia };
  try { fs.mkdirSync(pasta, { recursive: true }); gravarAtomico(path.join(pasta, ARQUIVO), JSON.stringify({ produtos })); return { ok: true }; } catch (e) { return { ok: false, erro: 'não anotei a troca (' + e.message + ')' }; }
}
module.exports = { ARQUIVO, VALE_DIAS, ler, anotar };
