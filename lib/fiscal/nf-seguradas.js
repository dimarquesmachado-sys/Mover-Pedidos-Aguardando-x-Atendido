'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS NOTAS SEGURADAS, EM DISCO (26/12/2026, auditoria do Codex A068).

   O Corrigir-NFs não transmite a nota série 1 de venda FULL do ML (quem emite é o ML) nem a de venda com prazo de disponibilidade (o
   dono fatura quando libera o produto). O que o ML já tinha CONFIRMADO ficava na memória: um deploy com o ML fora do ar e a nota
   confirmada ia pra SEFAZ. Agora a confirmação fica no disco da empresa (`_nf_seguradas.json`, na pasta do checkout dela), por nota e
   venda; só sai quando o ML responde que mudou, ou quando a nota passa a ser de outra venda. Aqui só se guarda o CONFIRMADO: o
   "não sei" da 1ª vez continua seguindo como sempre (lib/fiscal/nf-fluxos).
   Arquivo que não se deixa ler NÃO é arquivo vazio: `de` diz `ilegivel`, e nada é gravado por cima.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');

const GUARDA_DIAS = 180;

/* dir() → a pasta da empresa (sem pasta: não guarda nada, e `de` diz que não há) */
function criarNotasSeguradas(dir) {
  const arquivo = () => { const d = dir(); return d ? path.join(d, '_nf_seguradas.json') : null; };
  function ler() {
    const arq = arquivo();
    if (!arq) return {};
    let txt;
    try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return {}; throw e; }
    const m = JSON.parse(txt);
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('formato estranho');
    return m;
  }
  function mudar(fn) {
    const arq = arquivo();
    if (!arq) return true;
    try { const m = ler(); if (fn(m) === false) return true; gravarAtomico(arq, JSON.stringify(m)); return true; }
    catch (e) { console.error('[notas seguradas] não gravei ' + arq + ': ' + String((e && e.message) || e).slice(0, 120)); return false; }
  }
  return {
    de(idNF) { try { return { reg: ler()[String(idNF)] || null, ilegivel: false }; } catch (e) { return { reg: null, ilegivel: true }; } },
    guardar(idNF, reg) {
      return mudar((m) => {
        const k = String(idNF), a = m[k];
        if (a && String(a.motivos) === String(reg.motivos) && a.pedido_ml === reg.pedido_ml) return false;
        const corte = Date.now() - GUARDA_DIAS * 86400000;
        for (const [x, v] of Object.entries(m)) if (Date.parse(v && v.em) < corte) delete m[x];
        m[k] = reg;
      });
    },
    soltar(idNF) { return mudar((m) => { const k = String(idNF); if (!m[k]) return false; delete m[k]; }); },
  };
}

module.exports = { criarNotasSeguradas };
