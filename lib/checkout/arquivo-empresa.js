'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   O ARQUIVO DO CHECKOUT — peça única das empresas (17/11/2026, norte C, `montarCheckout`, passo 14).

   O `arquivo.js` de cada pasta (purgar o cache velho, arquivar o pedido finalizado, podar o arquivo e os conferidos) era
   CÓPIA nas três — a diferença era só a tag do log — e, ao contrário do nf.js, nem estava na lista dos espelhados do
   verificador: um conserto feito numa pasta não acusava nada nas outras, e a empresa nova teria que copiar mais um
   arquivo. Agora a regra mora aqui; o `arquivo.js` da pasta é só a fachada com a empresa e o base dela.

   Da empresa:
     · a tag do log sai do contrato (lib/checkout/config-empresa: GIRABKP, AMBBKP, GOODBKP; empresa nova, a convenção);
     · as pastas, os prazos e os leitores saem do base DA PASTA (cada uma tem o seu) — entra por injeção, porque o require
       relativo apontaria pra dentro da lib. Lidos no carregamento, como o arquivo de antes fazia.
   ───────────────────────────────────────────────────────────────────────────── */

function criar(cfg) {
  if (!cfg || !cfg.empresa) throw new Error('lib/checkout/arquivo-empresa: falta empresa');
  if (!cfg.base || typeof cfg.base !== 'object') throw new Error('lib/checkout/arquivo-empresa: falta base');
  const TAG = require('./config-empresa').configCheckout(cfg.empresa).tag;   /* empresa fora do contrato derruba no boot */
  const fs   = require('fs');
  const path = require('path');
  const { CACHE_DIR, RETENCAO_DIAS, ETIQ_FORMATO, CONFERIDOS_FILE, ARQUIVO_DIR, ARQUIVO_DIAS, ensureDir, readJson, writeJson } = cfg.base;

  /* 25/12/2026 (auditoria do Codex A158 — "a purga apaga uma etiqueta sem conseguir determinar a idade") SEM DATA NÃO É VELHO: o
     `Date.parse(0)` lia "0" como o ano 2000, e o pedido sem a data ia embora com a etiqueta. A data vale só quando é uma data; o manifesto
     sem ela pergunta ao pedido.json (os dois nascem juntos); sem nenhuma, a pasta FICA e o log diz — quem sai do ATENDIDO sai pela
     conferência com o Bling (ciclo-empresa). E a entrada só sai do manifesto com a pasta fora do disco */
  const quando = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && Date.parse(v)) || null;
  /* `emAtendido` (os ids da lista INTEIRA de agora): o pedido que ainda está em ATENDIDO não é velho, por mais antigo que seja — o que já
     tem etiqueta não é baixado de novo, a data dele não anda, e aos 7 dias ia embora com a etiqueta anexada à mão */
  function purgar(man, emAtendido) {
    const limite = Date.now() - RETENCAO_DIAS * 24 * 60 * 60 * 1000;
    const semData = [], naoSaiu = [], semCopia = []; let conf = null; try { conf = readJson(CONFERIDOS_FILE, {}) || {}; } catch (e) { conf = null; }
    for (const id of Object.keys(man)) {
      if (emAtendido && emAtendido.has(String(id))) continue;
      const dir = path.join(CACHE_DIR, String(id));
      const t = quando(man[id] && man[id].cacheado_em) || quando((readJson(path.join(dir, 'pedido.json'), null) || {}).cacheado_em);
      if (!t) { semData.push(id); continue; }
      if (t < limite) {
        if (!podeApagar(id, conf)) { semCopia.push(id); continue; }
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* (conferido abaixo) */ }
        if (fs.existsSync(dir)) { naoSaiu.push(id); continue; }
        delete man[id];
      }
    }
    const lista = (l) => l.length + ' pedido(s): ' + l.slice(0, 5).join(', ') + (l.length > 5 ? '…' : '');
    if (semData.length) console.log('[' + TAG + '] limpeza: sem a data de quando foi guardado, não apaguei ' + lista(semData));
    if (semCopia.length) console.log('[' + TAG + '] limpeza: a cópia pra reimpressão não ficou pronta, a pasta fica (tento de novo no próximo ciclo) ' + lista(semCopia));
    if (naoSaiu.length) console.log('[' + TAG + '] limpeza: a pasta não saiu do disco (tento de novo no próximo ciclo) ' + lista(naoSaiu));
  }

  /* 28/12 (Codex A159): os documentos da reimpressão, cada um conferido (lib/checkout/copia-reimpressao). O que não copiou fica em `pendentes` até copiar */
  const pendentes = new Map();
  function arquivarFinalizado(id) {
    let r;
    try {
      const dst = path.join(ARQUIVO_DIR, String(id));
      ensureDir(dst);
      r = require('./copia-reimpressao').copiar(path.join(CACHE_DIR, String(id)), dst, ETIQ_FORMATO);
      for (const f of r.falhas) console.log('[' + TAG + '] falha ao arquivar', id, f.doc + ': ' + f.erro);
    } catch (e) { r = { ok: false, falhas: [{ doc: null, erro: e.message }] }; console.log('[' + TAG + '] falha ao arquivar', id, e.message); }
    if (r.ok) pendentes.delete(String(id)); else pendentes.set(String(id), r.falhas.map((f) => f.doc || 'a pasta'));
    return r;
  }

  /* pergunta antes de apagar a pasta ativa: a do pedido FINALIZADO só sai com a cópia inteira no arquivo (é a última via da etiqueta). `conf`: a lista de
     finalizados já lida, pra quem pergunta por muitos de uma vez. Lista que não abre: não dá pra saber quem foi finalizado — copia também */
  function podeApagar(id, conf) {
    const chave = String(id);
    if (!fs.existsSync(path.join(CACHE_DIR, chave))) return true;
    let lista = conf; if (!lista) { try { lista = readJson(CONFERIDOS_FILE, {}) || {}; } catch (e) { lista = null; } }
    if (lista && !lista[chave]) { pendentes.delete(chave); return true; }
    return arquivarFinalizado(chave).ok;
  }
  const copiasPendentes = () => Array.from(pendentes, ([id, faltam]) => ({ id, faltam }));

  function purgarArquivo() {
    try {
      if (!fs.existsSync(ARQUIVO_DIR)) return;
      const limite = Date.now() - ARQUIVO_DIAS * 86400000;
      for (const d of fs.readdirSync(ARQUIVO_DIR)) {
        const dir = path.join(ARQUIVO_DIR, d);
        try { const st = fs.statSync(dir); if (st.isDirectory() && st.mtimeMs < limite) fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
      }
    } catch (e) {}
  }

  function purgarConferidos() {
    const conf = readJson(CONFERIDOS_FILE, {});
    const limite = Date.now() - 30 * 24 * 60 * 60 * 1000;
    let mudou = false;
    for (const id of Object.keys(conf)) {
      const c = conf[id];
      const t = quando(c && c.conferido_em) || quando(c && c.sincronizado_em);   /* (A158: sem data, fica) */
      if (c && c.sincronizado && t && t < limite) { delete conf[id]; mudou = true; }
    }
    if (mudou) writeJson(CONFERIDOS_FILE, conf);
  }

  return { purgar, arquivarFinalizado, podeApagar, copiasPendentes, purgarArquivo, purgarConferidos };
}

module.exports = { criar };
