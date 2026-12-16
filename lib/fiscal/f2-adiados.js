'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   PEDIDOS ADIADOS PELO ML (17/10/2026) — lista durável, por empresa, pro F2.

   O F2 (AGUARDANDO → ATENDIDO e "a nota quando o ML pede") só olha pedidos da janela curta (JANELA_ULTIMOS_DIAS,
   15 em produção). Venda com prazo de disponibilidade ou coleta programada (manufacturing / buffered) fica parada
   SEMANAS: vendida em 18/10 com coleta em 7/11, quando o ML liberar a etiqueta ou pedir a nota o pedido já saiu da
   janela — não voltaria pro ATENDIDO nem ganharia a nota (Codex #712). Esta lista guarda esses pedidos; o F2 consulta
   uma janela maior e, do que passa da janela curta, só trata quem está aqui — o resto do AGUARDANDO antigo (pedido
   esquecido, já entregue) não é tocado. Arquivo por empresa em CACHE_DIR, gravação atômica.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const { gravarAtomico } = require('../escrita-atomica');

const MAX_DIAS = 120;   // ninguém fica adiado mais que isso: sai da lista

function _chave(e) { return String(e || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
function arquivo(empresa) { return path.join(process.env.CACHE_DIR || '/data', 'f2-adiados-' + _chave(empresa) + '.json'); }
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
function _gravar(empresa, m) { try { gravarAtomico(arquivo(empresa), JSON.stringify(m)); return true; } catch (e) { return false; } }
/* 15/12 (Codex A075): o pedido SAIU do AGUARDANDO? Só com prova: o detalhe tem a situação com um id de verdade e ele é
   outro. Situação vazia, sem id ou com id que não é número = resposta incompleta — fica na lista e volta em 30 min (antes a
   comparação numérica lia o id inválido como "diferente do AGUARDANDO" e o pedido saía da lista pra sempre). */
function saiuDoAguardando(det, situacaoAguardando) {
  const s = det && det.situacao;
  const id = (s && typeof s === 'object') ? s.id : null;
  if (id == null || id === '' || !Number.isFinite(Number(id))) return false;
  return Number(id) !== Number(situacaoAguardando);
}
/* e o contrário, com a mesma prova: está no AGUARDANDO (pode entrar no lote do F2) */
function noAguardando(det, situacaoAguardando) {
  const s = det && det.situacao;
  const id = (s && typeof s === 'object') ? s.id : null;
  return id != null && id !== '' && Number.isFinite(Number(id)) && Number(id) === Number(situacaoAguardando);
}
/* o envio está adiado pelo ML? (aguardando estoque ou coleta programada) */
function adiado(substatus) { return /manufacturing|buffered/i.test(String(substatus || '')); }
function registrar(empresa, idPedido, info) {
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return false; }
  const m = r.mapa; const k = String(idPedido);
  if (m[k]) return true;
  m[k] = Object.assign({ desde: new Date().toISOString() }, info || {});
  return _gravar(empresa, m);
}
function remover(empresa, idPedido) {
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return false; }
  const m = r.mapa; const k = String(idPedido);
  if (!m[k]) return true;
  delete m[k]; return _gravar(empresa, m);
}
/* poda quem passou de MAX_DIAS; devolve o mapa atual */
function podar(empresa, agora) {
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return {}; }   // ilegível: nada a podar nem a tratar nesta rodada (o arquivo fica)
  const m = r.mapa; const t = agora || Date.now(); let mudou = false;
  for (const k of Object.keys(m)) if (t - (Date.parse(m[k] && m[k].desde) || t) > MAX_DIAS * 86400000) { delete m[k]; mudou = true; }
  if (mudou) _gravar(empresa, m);
  return m;
}

/* o F2 confere cada adiado de fora da janela no máximo a cada 30 min (proxima) */
function agendar(empresa, idPedido, proxima) {
  const r = lerSeguro(empresa); if (!r.ok) { _falhou(empresa, r); return false; }
  const m = r.mapa; const k = String(idPedido);
  if (!m[k]) return true;
  m[k].proxima = proxima; return _gravar(empresa, m);
}

module.exports = { arquivo, ler, lerSeguro, saude, registrar, remover, podar, adiado, agendar, saiuDoAguardando, noAguardando, MAX_DIAS };
