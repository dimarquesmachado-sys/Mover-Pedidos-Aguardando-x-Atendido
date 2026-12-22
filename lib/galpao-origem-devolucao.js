'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-origem-devolucao.js — DE ONDE VEIO A NF DE DEVOLUÇÃO (21/12/2026)

   O dono, olhando o 🚚 A guardar: "o q dá pra fazer de clicar em cima pra ver algum dado extra, seria se der, colocar o nome
   do cliente, alguma informação da origem tipo marketplace, se MLivre, Magalu, algo assim, NF de venda original, número do
   pedido, coisa do tipo. isso sim seria o extra."

   Quem sabe isso é o serviço de DEVOLUÇÕES: a triagem que gerou a NF de devolução guarda o id dela no Bling — o mesmo id que
   o WMS tem da nota de entrada. Esta peça pergunta a ele (POST /api/interno/origem-da-devolucao, a chave do serviço no
   cabeçalho — lá: lib/origem-da-devolucao.js) e devolve, pra UMA nota, as origens: o canal, o pedido, o pedido no Bling, a NF
   de venda e o cliente.

   As variáveis (serviço Mover-Pedidos-Aguardando-x-Atendido, aba Environment — as MESMAS do aviso do checkout,
   lib/avisar-devolucoes.js): DEVOLUCOES_URL e DEVOLUCOES_KEY (a ADMIN_KEY do serviço de Devoluções).

   criar({ url, chave, buscar?, prazoMs? }) → { origemDe({ empresa, nota }) }
     → { ok: true, origens: [{ marketplace, pedido, pedido_bling, nf_venda, nf_venda_serie, cliente }] }   ([]: o Devoluções
                                                                                      respondeu e não tem triagem dessa NF)
     → { ok: false, sem_config: true, erro }   faltam as variáveis
     → { ok: false, erro }                     não deu pra saber (sem resposta, prazo, HTTP de erro, resposta fora do combinado)
   "Não sei" nunca vira "sem origem": só a resposta 200 com a lista no formato combinado vale. A chave nunca vai em erro nem
   em log. Só passa pra frente os seis campos combinados, como texto curto — o que vier a mais na resposta fica aqui.
   ═════════════════════════════════════════════════════════════════════ */

const PRAZO_MS = 8000;
const CAMPOS = { marketplace: 30, pedido: 60, pedido_bling: 30, nf_venda: 20, nf_venda_serie: 5, cliente: 120 };

const texto = (v, n) => { const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; return s ? s.slice(0, n) : null; };

function origemValida(u) {
  try { const x = new URL(String(u || '').trim()); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.origin : null; }
  catch (e) { return null; }
}

function criar(op) {
  op = op || {};
  const base = origemValida(op.url), chave = String(op.chave == null ? '' : op.chave).trim();
  const buscar = typeof op.buscar === 'function' ? op.buscar : (typeof fetch === 'function' ? fetch : null);
  const prazoMs = Number(op.prazoMs) > 0 ? Number(op.prazoMs) : PRAZO_MS;

  async function origemDe(o) {
    const empresa = String((o && o.empresa) || '').trim(), nota = String((o && o.nota) == null ? '' : o.nota).trim();
    if (!/^\d{1,20}$/.test(nota) || !empresa) return { ok: false, erro: 'nota inválida' };
    if (!base || !chave || !buscar) return { ok: false, sem_config: true, erro: 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)' };
    const naoSei = (porque) => ({ ok: false, erro: 'não consegui perguntar ao Devoluções (' + porque + ') — tente de novo' });
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    let relogio = null, r = null, j = null;
    try {
      const pedido = buscar(base + '/api/interno/origem-da-devolucao', Object.assign({ method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-key': chave }, body: JSON.stringify({ empresa, ids: [nota] }) }, ctl ? { signal: ctl.signal } : {}));
      const prazo = new Promise((_, rej) => { relogio = setTimeout(() => { if (ctl) ctl.abort(); rej(new Error('prazo')); }, prazoMs); });
      r = await Promise.race([pedido, prazo]);
      if (!r || r.status !== 200) return naoSei(r && r.status === 403 ? 'a chave DEVOLUCOES_KEY foi recusada' : 'HTTP ' + ((r && r.status) || '?'));
      j = await Promise.race([r.json(), prazo]);
    } catch (e) {
      return naoSei(e && e.message === 'prazo' ? 'passou do prazo' : 'sem resposta');
    } finally { clearTimeout(relogio); }
    if (!j || j.ok !== true || !j.origens || typeof j.origens !== 'object' || Array.isArray(j.origens)) return naoSei('resposta fora do combinado');
    const lista = Object.prototype.hasOwnProperty.call(j.origens, nota) ? j.origens[nota] : [];
    if (!Array.isArray(lista)) return naoSei('resposta fora do combinado');
    const origens = [];
    for (const x of lista.slice(0, 20)) {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return naoSei('resposta fora do combinado');
      const lim = {};
      for (const c of Object.keys(CAMPOS)) lim[c] = texto(x[c], CAMPOS[c]);
      if (Object.keys(lim).some((c) => lim[c] !== null)) origens.push(lim);
    }
    return { ok: true, origens };
  }
  return { origemDe };
}

module.exports = { criar, PRAZO_MS };
