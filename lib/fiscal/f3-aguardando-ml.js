'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   NOTAS QUE O ML ESTÁ SEGURANDO (17/10/2026) — lista durável, por empresa, pro F3.

   O F3 manda a nota pro ML só quando o envio está em invoice_pending, olha só notas dos últimos
   dias (janela curta) e desiste depois de ~3 h de "o ML ainda não pede". Venda que o ML SEGURA —
   envio programado (pending/buffered, "a etiqueta estará pronta no dia 5 de novembro") ou prazo de
   disponibilidade (status qualquer + substatus manufacturing) — só pede a nota semanas depois: a nota emitida antes disso caía
   fora da janela e nunca chegava ao ML; a etiqueta não saía no dia da coleta.

   Esta lista guarda essas notas até o ML pedir. Quem registra: o próprio F3 (quando o ML responde
   que está segurando) e o checkout (pedido "aguardando o ML liberar" que já tem nota — é assim que
   as notas de antes deste conserto entram). Quem consome: o F3, que reconfere de tempos em tempos,
   fora da janela, e envia quando o ML pedir. Um arquivo por empresa em CACHE_DIR (o mesmo processo
   do Mover-Pedidos), gravado de forma atômica.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');

function _chave(empresa) { return String(empresa || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
function arquivo(empresa) { return path.join(process.env.CACHE_DIR || '/data', 'f3-aguardando-ml-' + _chave(empresa) + '.json'); }
/* 15/12 (Codex A074): só o arquivo que NÃO EXISTE é a lista vazia (a primeira vez). Antes, qualquer erro de leitura (EIO, disco,
   JSON quebrado) virava {} — e a gravação seguinte trocava o arquivo íntegro por esse mapa com só o registro novo: as
   pendências de antes sumiam e a função ainda dizia que gravou. Agora a leitura que falha é RECUSADA: quem grava não grava
   (devolve false, o chamador tenta de novo na próxima rodada) e o arquivo fica como está; `saude()` diz o problema. */
function lerSeguro(empresa) {
  let txt;
  try { txt = fs.readFileSync(arquivo(empresa), 'utf8'); }
  catch (e) { return (e && e.code === 'ENOENT') ? { ok: true, mapa: {} } : { ok: false, erro: 'não consegui ler ' + path.basename(arquivo(empresa)) + ': ' + String((e && (e.code || e.message)) || e) }; }
  try { const m = JSON.parse(txt); if (m && typeof m === 'object' && !Array.isArray(m)) return { ok: true, mapa: m }; } catch (e) {}
  return { ok: false, erro: path.basename(arquivo(empresa)) + ' ilegível (não é a lista) — não sobrescrevo; confira o arquivo' };
}
const _avisado = {};
function _falhou(empresa, r) {
  const k = _chave(empresa);
  if (!_avisado[k] || Date.now() - _avisado[k] > 600000) { _avisado[k] = Date.now(); console.error('[' + k + '] ' + r.erro); }
  return r;
}
/* a lista pra LER (um mapa — vazio se o arquivo não se deixa ler: quem só consulta segue a rodada; quem grava usa lerSeguro) */
function ler(empresa) { const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return {}; } return r.mapa; }
/* o estado do arquivo, pra quem mostra (o diagnóstico do F3) */
function saude(empresa) { const r = lerSeguro(empresa); return r.ok ? { ok: true, itens: Object.keys(r.mapa).length } : { ok: false, erro: r.erro }; }
function gravar(empresa, mapa) {
  try { gravarAtomico(arquivo(empresa), JSON.stringify(mapa || {})); return true; } catch (e) { return false; }
}
/* registra (ou atualiza) uma nota; devolve true se gravou */
function registrar(empresa, nfeId, info) {
  if (nfeId == null || nfeId === '') return false;
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return false; }
  const m = r.mapa; const k = String(nfeId);
  if (!m[k]) m[k] = { desde: new Date().toISOString() };
  Object.assign(m[k], info || {});
  return gravar(empresa, m);
}
/* o envio está retido pelo ML (programado ou aguardando estoque)? */
function mlSegurando(status, substatus) {
  /* Codex #707: buffered vale em qualquer status (o F1 e o checkout já tratam ready_to_ship/buffered como sem etiqueta) */
  const sub = String(substatus || '');
  return /manufacturing/i.test(sub) || /^buffered$/i.test(sub);
}
/* Codex #707: quem percorre a lista (o F3) espera Bling/ML no meio; um registro que o checkout grave nesse meio-tempo
   NÃO pode sumir quando o F3 grava. Então o F3 junta as mudanças e aplica sobre o arquivo RELIDO na hora de gravar
   (leitura+escrita síncronas — nada roda no meio). Devolve true se gravou. */
function aplicar(empresa, mudancas) {
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return false; }
  const m = r.mapa;
  for (const id of (mudancas && mudancas.remover) || []) delete m[String(id)];
  for (const [id, campos] of Object.entries((mudancas && mudancas.atualizar) || {})) { if (m[String(id)]) Object.assign(m[String(id)], campos); }
  return gravar(empresa, m);
}

module.exports = { arquivo, ler, lerSeguro, saude, gravar, registrar, aplicar, mlSegurando };
