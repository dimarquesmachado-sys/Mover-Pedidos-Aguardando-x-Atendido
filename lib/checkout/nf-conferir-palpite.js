'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS NOTAS DE PALPITE QUE JÁ ESTAVAM GUARDADAS (24/12/2026)
   Até 24/12 o checkout, sem achar a nota ligada ao pedido, ficava com a de número interno mais próximo (`_criterio: 'faixa'`) — que
   pode ser a de OUTRO cliente. A busca parou de chutar (lib/checkout/nf-pedido), mas o pedido que já tem etiqueta não é baixado de
   novo: o palpite antigo continuaria no cache. Aqui o ciclo pergunta ao Bling pelos que estão na fila, no máximo MAX por rodada:
     · a nota ligada é a mesma → confirmada (`direto`);
     · é outra → troca, e a DANFE/nf-simp da errada saem (o ciclo baixa a certa logo depois);
     · o Bling respondeu que não há nota → o pedido fica SEM nota;
     · não respondeu → fica como está e a próxima rodada pergunta de novo ("não sei" não é "não tem").
   A nota ANEXADA pelo admin nunca é mexida. */
const fs = require('fs');
const path = require('path');
const MAX = 15;
/* Onde a próxima rodada começa na fila: sem isso, 15 notas que sempre "falham" prendem a rodada e as outras nunca são olhadas. */
const _cursor = new Map();   /* por empresa (a pasta do cache): as três rodam no mesmo processo, e a fila de uma não anda a da outra */
const _ehPalpite = (j) => !!(j && !j.nf_anexada && j.nf && j.nf._criterio === 'faixa');

async function conferir(d) {
  const r = { olhados: 0, confirmadas: 0, trocadas: 0, sem_nota: 0, nao_sei: 0, mudou: false };
  const fila = (d.ids || []).filter(id => _ehPalpite(d.readJson(path.join(d.CACHE_DIR, String(id), 'pedido.json'), null)));
  const ini = fila.length ? (_cursor.get(d.CACHE_DIR) || 0) % fila.length : 0;
  const ordem = fila.slice(ini).concat(fila.slice(0, ini));
  for (const id of ordem) {
    if (r.olhados >= (d.max || MAX)) break;
    const dir = path.join(d.CACHE_DIR, String(id)), arq = path.join(dir, 'pedido.json');
    const antes = d.readJson(arq, null);
    if (!_ehPalpite(antes)) continue;
    r.olhados++; _cursor.set(d.CACHE_DIR, ini + r.olhados);
    let v = null;
    try { v = await d.nfVinculadaAoPedido(id); } catch (e) { v = null; }
    if (d.sleep) await d.sleep(d.PAUSA_MS || 0);
    if (d.antesDeGravar) d.antesDeGravar();
    /* relê depois da espera: o admin pode ter anexado a nota no meio */
    const snap = d.readJson(arq, null);
    if (!snap || snap.nf_anexada || !snap.nf || snap.nf._criterio !== 'faixa') continue;
    if (!v || (!(v.nf && v.nf.id) && v.semNF !== true)) { r.nao_sei++; continue; }
    const m = d.man && d.man[id];
    if (v.nf && Number(v.nf.id) === Number(snap.nf.id)) {
      /* campo que o resumo do Bling não trouxe (null/undefined) não apaga o que o cache já tinha (chave, data) */
      const novo = {};
      for (const k of Object.keys(v.nf)) if (v.nf[k] !== null && v.nf[k] !== undefined) novo[k] = v.nf[k];
      snap.nf = Object.assign({}, snap.nf, novo);
      snap.nf._criterio = (v.nf && v.nf._criterio) || 'direto';
      d.writeJson(arq, snap);
      r.confirmadas++;
      continue;
    }
    /* os arquivos primeiro: se a gravação de baixo falhar, o palpite continua marcado e a próxima rodada refaz */
    for (const f of ['danfe.pdf', 'nf-simp.json']) { try { fs.unlinkSync(path.join(dir, f)); } catch (e) { /* não havia */ } }
    console.log('[NF-CASA] pedido ' + id + ': a NF ' + (snap.nf.numero || snap.nf.id) + ' não é deste pedido → ' + (v.nf ? 'NF ' + (v.nf.numero || v.nf.id) : 'sem nota no Bling'));
    snap.nf = v.nf || null; snap.tem_nf = !!v.nf; snap.tem_danfe = false;
    d.writeJson(arq, snap);
    if (m) {
      m.tem_nf = !!v.nf; m.tem_danfe = false;
      m.nf_numero = (v.nf && v.nf.numero) || null; m.nf_emissao = (v.nf && v.nf.dataEmissao) || null; m.nf_id = (v.nf && v.nf.id) || null;
    }
    r.mudou = true;
    if (v.nf) r.trocadas++; else r.sem_nota++;
  }
  return r;
}

module.exports = { conferir, MAX };
