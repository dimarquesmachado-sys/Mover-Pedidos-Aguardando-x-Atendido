'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   A NOTA QUANDO O ML PEDE — peça única das empresas (25/12/2026; a regra é de 17/10/2026 e vivia em cópia na Girassol e
   em lib/fiscal/fluxos-pedidos).

   A emissão automática do Bling pode estar desligada (Girassol, out/2026: o dono vende com prazo de disponibilidade pra
   faturar no mês seguinte). Pedido do ML parado no AGUARDANDO com o envio em invoice_pending ("Pronta para emitir NF-e") e SEM
   nota no Bling: o sistema GERA a nota do pedido. É o clique do dono em "Já tenho os produtos" (o ML passa a pedir a nota) ou o
   dia da coleta programada chegando. A nota nasce pendente; o Corrigir-NFs transmite e o F3 manda pro ML; com a etiqueta, o F2
   leva pro ATENDIDO.
     · espera EMITIR_NF_ESPERA_MIN (30) desde a 1ª vez que viu o ML pedindo — a emissão automática do Bling, se ligada, chega
       antes e aí não há o que fazer;
     · pedido das LIXAS A-COMBINAR fica de fora (o módulo das lixas emite depois de acertar o grão);
     · <EMPRESA>_EMITIR_NF_QUANDO_ML_PEDIR=0 desliga.

   Auditoria do Codex de 12/2026:
   · A058 — o detalhe que vinha SEM ITENS virava "não tem lixa" e a nota era pedida sem saber o que estava no pedido. Agora só gera
     com a lista de itens cheia e o código (SKU) de TODOS eles; faltou, não gera e olha de novo na próxima rodada.
   · A059 — "já pedi esta nota" ficava na memória e só depois da resposta: um deploy no meio e a nota era pedida outra vez. Agora o
     pedido é anotado em DISCO ANTES de pedir a nota (nf-pedida-<empresa>.json) e só sai de lá se o Bling recusou de verdade. Com
     resposta duvidosa, processo que morreu no meio ou nota gerada, não pede de novo por 6 h; depois disso quem diz é o próprio
     pedido, relido na hora: com nota, acabou; sem nota, volta a esperar e pedir. Sem conseguir ler ou gravar o arquivo, não pede.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const { temLixaACombinar, skuDoItem } = require('./lixas-a-combinar');

const TRAVA_MS = 6 * 3600000;
const ESQUECE_MS = 12 * 3600000;   /* mais que uma volta inteira do rodízio do F2 (Codex #712) */

/* só o arquivo que NÃO EXISTE é a lista vazia (o mesmo cuidado de f2-adiados, Codex A074) */
function lerPedidas(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); }
  catch (e) { return (e && e.code === 'ENOENT') ? { ok: true, mapa: {} } : { ok: false, erro: 'não consegui ler ' + path.basename(arq) + ' (' + String((e && (e.code || e.message)) || e) + ')' }; }
  try { const m = JSON.parse(txt); if (m && typeof m === 'object' && !Array.isArray(m)) return { ok: true, mapa: m }; } catch (e) {}
  return { ok: false, erro: path.basename(arq) + ' ilegível' };
}

/* o detalhe diz o que está no pedido? (itens, e o código de cada um) */
function itensConhecidos(pDet) {
  const itens = pDet && pDet.itens;
  return Array.isArray(itens) && itens.length > 0 && itens.every((it) => skuDoItem(it) !== '');
}

/* o: { rotulo, envLigada, gerarNFeDoPedido(token, id), nfTokenManager | null } → async (token, p, pDet) → { fez, motivo } */
function criarNFQuandoMLPede(o) {
  for (const k of ['rotulo', 'envLigada', 'gerarNFeDoPedido']) if (!o || !o[k]) throw new Error('lib/fiscal/nf-quando-ml-pede: falta ' + k);
  const { rotulo, gerarNFeDoPedido, nfTokenManager } = o;
  const arquivo = () => path.join(process.env.CACHE_DIR || '/data', 'nf-pedida-' + String(rotulo).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json');
  const _vistos = new Map();   // id -> { desde, visto }: a espera; reiniciar só faz esperar de novo

  /* Codex #712: 403 (app comum sem o escopo de notas) → repete com o token do app NF; só nele, que não é ambíguo */
  async function gerar(token, id) {
    let r = await gerarNFeDoPedido(token, id);
    if (r && !r.ok && r.status === 403 && nfTokenManager) {
      let tkNF = null;
      try { tkNF = await nfTokenManager.garantirTokenNF(); }
      catch (e) { return { ok: false, erro: 'token NF: ' + String((e && e.message) || e).slice(0, 160) }; }
      r = await gerarNFeDoPedido(tkNF, id);
    }
    return r;
  }

  /* a anotação sai do disco (o Bling recusou: nenhuma nota nasceu). Não saiu, fica a trava de 6 h: atrasa, não duplica */
  function soltar(id) {
    const l = lerPedidas(arquivo());
    if (!l.ok || !l.mapa[id]) return;
    delete l.mapa[id];
    try { gravarAtomico(arquivo(), JSON.stringify(l.mapa)); } catch (e) { console.warn(`[${rotulo} F2] não consegui soltar a nota do pedido ${id}: ${e.message}`); }
  }

  return async function emitir(token, p, pDet) {
    const nao = (motivo) => ({ fez: false, motivo });
    if (String(process.env[o.envLigada] || '1') === '0') return nao('desligado');
    const id = String(p.id), agora = Date.now();
    for (const [k, v] of _vistos) if (agora - v.visto > ESQUECE_MS) _vistos.delete(k);
    /* Codex #712: o Bling pode mandar notaFiscal como { id } OU direto o id */
    const nf = pDet && pDet.notaFiscal, nfRef = (nf && typeof nf === 'object') ? nf.id : nf;
    if (nfRef && String(nfRef) !== '0') { _vistos.delete(id); return nao('já tem nota'); }
    if (!itensConhecidos(pDet)) {
      console.warn(`[${rotulo} F2] Pedido ${id}: o ML pediu a nota, mas o Bling não disse todos os itens (ou o SKU de algum) — não gero; vejo na próxima rodada`);
      return nao('itens desconhecidos');
    }
    if (temLixaACombinar(pDet.itens) !== false) return nao('lixa a combinar, ou não deu pra saber');   /* Codex #712: o catálogo das lixas é a fonte */
    const l = lerPedidas(arquivo());
    if (!l.ok) { console.error(`[${rotulo} F2] Pedido ${id}: ${l.erro} — não sei se a nota já foi pedida, não peço`); return nao('registro ilegível'); }
    const reg = l.mapa[id], em = reg ? Number(reg.em) : NaN;
    if (reg && !(agora - em >= TRAVA_MS)) return nao('já pedida');
    const visto = _vistos.get(id);
    if (!visto) { _vistos.set(id, { desde: agora, visto: agora }); return nao('esperando'); }
    visto.visto = agora;
    if (agora - visto.desde < Number(process.env.EMITIR_NF_ESPERA_MIN || 30) * 60000) return nao('esperando');

    for (const [k, v] of Object.entries(l.mapa)) if (agora - Number(v && v.em) >= TRAVA_MS) delete l.mapa[k];
    l.mapa[id] = { em: agora };
    try { gravarAtomico(arquivo(), JSON.stringify(l.mapa), { sincronizar: true }); }
    catch (e) { console.error(`[${rotulo} F2] Pedido ${id}: não consegui anotar o pedido da nota (${e.message}) — não peço agora`); return nao('não gravou'); }

    let r = null;
    try { r = await gerar(token, p.id); }
    catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') { soltar(id); throw e; }   /* 401: o Bling recusou antes de fazer */
      r = { ok: false, ambiguo: true, erro: e.message };
    }
    const duvida = !r || (!r.ok && r.ambiguo);
    if (r && !r.ok && !r.ambiguo) soltar(id); else _vistos.delete(id);
    console.log(`[${rotulo} F2] Pedido ${id} — o ML pediu a nota e o Bling não tinha: ` + (duvida ? 'resposta ambígua (não peço de novo por 6 h; o próprio pedido diz se a nota nasceu)'
      : r.ok ? 'NF gerada' + (r.nfId ? ' (' + r.nfId + ')' : '') + ' — o Corrigir-NFs transmite' : 'falhou: ' + r.erro));
    return { fez: !!(r && r.ok), motivo: duvida ? 'ambígua' : r.ok ? 'gerada' : 'recusada' };
  };
}

module.exports = { criarNFQuandoMLPede, itensConhecidos };
