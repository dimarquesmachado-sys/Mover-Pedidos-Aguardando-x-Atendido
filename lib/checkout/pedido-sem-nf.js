'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   PEDIDO SEM NOTA FISCAL NÃO ENTRA NO CHECKOUT (24/12/2026) — as três empresas e as que vierem.
   O caso: uma venda Flex da Girassol (22/10) foi separada, conferida e despachada sem nota — só apareceu na devolução, quando não havia
   nota pra devolver. O dono: "se não tem nf, nunca deveria ter chegado ao checkout de pedidos ou sequer ter sido separado esse pedido" …
   "sem NF não deixa dar entrada não".
   · fora da fila e das listas de separação: vai pra "🧾 Sem NF" do painel, à vista (a nota saiu → o ciclo a acha e o pedido volta sozinho);
   · a finalização recusa no servidor (a tela aberta de antes não passa);
   · só o ADMIN libera, com o motivo — fica gravado aqui e no pedido finalizado.
   Quem decide é o pedido guardado (pedido.json): SÓ `tem_nf === false` trava. Sem a informação (cache antigo, campo ausente) não trava —
   "não sei" não é "não tem". A venda Full do marketplace não sai do nosso galpão: fica de fora da regra. */
const path = require('path');
const fs = require('fs');
const ARQUIVO = '_liberados-sem-nf.json';
const GUARDA_DIAS = 90;

/* `p`: o pedido.json ou a entrada do manifesto */
function semNota(p) {
  if (!p || p.tem_nf !== false || p.full_ml || p.nf_anexada) return false;
  return !(p.nf_numero || p.nf_id || (p.nf && (p.nf.id || p.nf.numero)));
}

function lerLiberados(dir) {
  const arq = path.join(dir, ARQUIVO);
  let t;
  try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? { ok: true, mapa: {} } : { ok: false, mapa: {} }; }
  try { const m = JSON.parse(t); if (m && typeof m === 'object' && !Array.isArray(m)) return { ok: true, mapa: m }; } catch (e) { /* ilegível */ }
  return { ok: false, mapa: {} };   /* ilegível: ninguém está liberado, e a gravação recusa (não passa por cima) */
}

/* os ids do manifesto que estão sem nota e sem liberação. O manifesto aponta; o pedido.json confirma (uma rota que achou a nota corrige
   só ele) — o que ele diz ter nota volta corrigido no manifesto em memória (`corrigiu`) */
function bloqueados(dir, man, ids, readJson) {
  const lib = lerLiberados(dir).mapa, fora = new Set();
  let corrigiu = false;
  for (const id of ids) {
    if (!semNota(man[id])) continue;
    const snap = readJson(path.join(dir, String(id), 'pedido.json'), null);
    if (snap && !semNota(snap)) {
      if (snap.tem_nf === true) { man[id].tem_nf = true; man[id].nf_numero = (snap.nf && snap.nf.numero) || snap.nf_numero || null; man[id].nf_id = (snap.nf && snap.nf.id) || null; man[id].nf_emissao = (snap.nf && snap.nf.dataEmissao) || snap.nf_emissao || null; corrigiu = true; }
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(lib, String(id))) fora.add(String(id));
  }
  return { fora, corrigiu };
}

/* um pedido (o pedido.json dele): null = pode | { liberado } = pode, com a liberação | { bloqueado:true } */
function situacao(dir, id, snap) {
  if (!semNota(snap)) return null;
  const l = lerLiberados(dir).mapa;
  return Object.prototype.hasOwnProperty.call(l, String(id)) ? { liberado: l[String(id)] } : { bloqueado: true };
}

const ERRO = 'pedido SEM NOTA FISCAL — não sai do galpão. Emita a nota no Bling (ele volta pra fila sozinho) ou peça pro admin liberar';

function criarRotas(c) {
  for (const k of ['prefixo', 'json', 'readBody', 'validarSessao', 'souAdmin', 'CACHE_DIR']) if (!c || c[k] == null) throw new Error('lib/checkout/pedido-sem-nf: falta ' + k);
  return async function rotasSemNf(req, res, urlObj, method) {
    if (method !== 'POST' || urlObj.pathname !== c.prefixo + '/sem-nf-liberar') return false;
    const quem = c.validarSessao(req.headers && req.headers.cookie);
    if (!quem || c.souAdmin(quem) !== true) { c.json(res, 403, { ok: false, erro: 'só admin libera pedido sem nota fiscal' }); return true; }
    let b = await c.readBody(req); if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch (e) { b = {}; } }
    const id = String((b && b.id) || '').trim(), motivo = String((b && b.motivo) == null ? '' : b.motivo).trim().slice(0, 300);
    if (!/^\d{1,20}$/.test(id)) { c.json(res, 400, { ok: false, erro: 'pedido inválido' }); return true; }
    if (motivo.length < 3) { c.json(res, 400, { ok: false, erro: 'escreva o motivo de liberar sem a nota fiscal' }); return true; }
    const l = lerLiberados(c.CACHE_DIR);
    if (!l.ok) { c.json(res, 500, { ok: false, erro: 'não consegui ler as liberações (' + ARQUIVO + ') — nada mudou' }); return true; }
    const agora = Date.now();
    for (const k of Object.keys(l.mapa)) if (!(agora - Date.parse(l.mapa[k] && l.mapa[k].em) < GUARDA_DIAS * 86400000)) delete l.mapa[k];
    l.mapa[id] = { por: quem, em: new Date(agora).toISOString(), motivo };
    try { require('../escrita-atomica').gravarAtomico(path.join(c.CACHE_DIR, ARQUIVO), JSON.stringify(l.mapa)); }
    catch (e) { c.json(res, 500, { ok: false, erro: 'não consegui gravar a liberação — nada mudou' }); return true; }
    console.log('[SEM-NF] pedido ' + id + ' liberado sem nota por ' + quem + ': ' + motivo);
    c.json(res, 200, { ok: true, liberado: l.mapa[id] });
    return true;
  };
}

module.exports = { semNota, bloqueados, situacao, criarRotas, lerLiberados, ERRO, ARQUIVO };
