'use strict';
/* scripts/teste-reabrir-ja-enviado.js — REABRIR O PEDIDO QUE JÁ FOI PRO BLING E NÃO FICOU REGISTRADO (25/12/2026).
   A rota DE PRODUÇÃO (/reabrir, lib/checkout/rotas-comuns) nas três empresas, com o envio de produção (conferidos-atualizar); Bling de
   mentira, com a situação de verdade de cada pedido. Regra: no fim, ou o pedido está no histórico, ou está em ATENDIDO no Bling.
     A  pendente, e o Bling já em VERIFICADO (ou DESPACHADOS): volta pra ATENDIDO e sai da fila
     B  o envio saindo AGORA: espera, e volta pra ATENDIDO; envio que não acaba no prazo: recusa e fica no histórico
     C  pendente ainda em ATENDIDO, ou excluído do Bling: só tira da fila, sem mexer no Bling
     D  sem resposta do Bling, outro pedido no lugar, outra situação, disco recusando: recusa, fica no histórico, nada é movido
     E  durante a reabertura nenhum envio deste pedido sai (nem começa, nem repete), nem durante a volta; solta no fim — inclusive na
        recusa; o ciclo que registrou no meio da consulta vale; finalizado de novo no meio: recusa
     F  envio desligado (nunca saiu): tira sem gastar consulta; já sincronizado: como sempre
     G  o Bling recusa a volta: fica no histórico */
const assert = require('assert');
const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns');
const { moverConferido, antesDeReabrir } = require('../lib/checkout/conferidos-atualizar');
const resgate = require('../lib/checkout/resgate-atendido');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const _log = console.log; console.log = () => {};
const CF = '/c/conf.json', V = 24, A = 9, D = 15;
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

function montar(emp, pasta, entrada, sit) {
  const m = { disco: { [CF]: { 7: Object.assign({ numero: '5477' }, entrada) }, '/c/rsv.json': {} }, sit: { 7: sit }, movidas: [], consultas: 0, resp: null, consulta: null, mover: null, recusar: null };
  const o = { prefixo: '/' + pasta, tag: emp.toUpperCase(), empresa: emp };
  for (const k of PECAS) o[k] = () => undefined;
  m.readJson = (f, d) => (f in m.disco ? JSON.parse(JSON.stringify(m.disco[f])) : d);
  m.writeJson = (f, v) => { if (m.recusar && m.recusar(f)) return false; m.disco[f] = JSON.parse(JSON.stringify(v)); return true; };
  m.moverSituacao = async (id, s) => { m.movidas.push(s); if (m.mover) { const r = await m.mover(id, s); if (r) return r; } m.sit[id] = s; return { ok: true }; };
  Object.assign(o, { CONFERIDOS_FILE: CF, RESERVAS_FILE: '/c/rsv.json', CACHE_DIR: '/c', SIT_ATENDIDO: A, SIT_VERIFICADO: V, SIT_DESPACHADOS: D,
    json: (res, code, body) => { m.resp = body; }, readJson: m.readJson, writeJson: m.writeJson, lerReservas: () => ({}), readBody: async () => ({}),
    ehAdmin: () => true, validarSessao: () => 'chefe', moverSituacao: m.moverSituacao,
    blingGet: async () => { m.consultas++; if (m.consulta) { const r = await m.consulta(); if (r !== undefined) return r; } return { ok: true, status: 200, data: { data: { id: 7, situacao: { id: m.sit[7] } } } }; },
    rodarCiclo: async () => {}, souAdmin: require('../lib/http/admin-da-sessao').souAdmin,
    _moverAtendidoDesandando: resgate.criarResgateAtendido({ tag: emp.toUpperCase() })._moverAtendidoDesandando, _detalheBling: resgate._detalheBling });
  const rota = criarRotasComuns(o);
  m.reabrir = async () => { const p = '/' + pasta + '/reabrir/7';
    await rota.handle({ method: 'POST', headers: { host: 'x', origin: 'https://x' }, _op: 'chefe' }, {}, p, 'POST', new URL('http://x' + p)); return m.resp; };
  m.enviar = (ger) => moverConferido({ readJson: m.readJson, arquivo: CF, id: '7', geracao: ger, situacao: V, moverSituacao: m.moverSituacao });
  m.naFila = () => !!m.disco[CF]['7'];
  return m;
}
const PEND = { geracao: 'g1', sincronizado: false, sync_tentado: true };

(async () => {
  for (const [emp, pasta] of [['amb', 'amb-checkout-offline'], ['good', 'good-checkout-offline'], ['girassol', 'girassol-backup-offline']]) {
    const novo = (e, s) => montar(emp, pasta, e, s);
    /* ═══ A ═══ (a entrada de antes desta versão não tem a marca: também pergunta) */
    for (const [e, s] of [[PEND, V], [PEND, D], [{ sincronizado: false }, V]]) {
      const m = novo(e, s), r = await m.reabrir();
      assert.deepStrictEqual([r.ok, r.revertido_p_atendido, m.naFila(), m.sit[7], m.movidas], [true, true, false, A, [A]], '⚠️ ' + emp + ' em ' + s + ': volta pra ATENDIDO: ' + JSON.stringify(r));
    }
    /* ═══ B ═══ */
    { const m = novo(PEND, A); let soltar; const trava = new Promise((ok) => { soltar = ok; });
      m.mover = async (id, s) => { if (s === V) await trava; };
      const envio = m.enviar('g1'); await dorme(2);
      const p = m.reabrir(); await dorme(10);
      assert.ok(m.naFila() && m.resp === null, emp + ': com o envio saindo, o reabrir espera');
      soltar(); await envio; const r = await p;
      assert.deepStrictEqual([r.ok, m.naFila(), m.sit[7], m.movidas], [true, false, A, [V, A]], '⚠️ ' + emp + ': o envio que estava saindo é desfeito: ' + JSON.stringify(r)); }
    /* ═══ C ═══ */
    { const m = novo(PEND, A), r = await m.reabrir();
      assert.deepStrictEqual([r.ok, m.naFila(), m.movidas], [true, false, []], emp + ': ainda em ATENDIDO: só tira da fila'); }
    { const m = novo(PEND, V); m.consulta = () => ({ ok: false, status: 404 }); const r = await m.reabrir();
      assert.deepStrictEqual([r.ok, m.naFila(), m.movidas], [true, false, []], emp + ': excluído do Bling: só tira da fila'); }
    /* ═══ D ═══ */
    for (const [nome, consulta, sit, motivo] of [['503', () => ({ ok: false, status: 503 }), V, 'sem_resposta'], ['nada', () => null, V, 'sem_resposta'], ['exceção', () => { throw new Error('x'); }, V, 'sem_resposta'],
      ['outro pedido', () => ({ ok: true, status: 200, data: { data: { id: 8, situacao: { id: A } } } }), V, 'sem_resposta'], ['cancelado', null, 12, 'outra_situacao']]) {
      const m = novo(PEND, sit); m.consulta = consulta; const r = await m.reabrir();
      assert.deepStrictEqual([r.ok, r.removido_da_fila, r.motivo, m.naFila(), m.movidas], [false, false, motivo, true, []], '⚠️ ' + emp + ' ' + nome + ': fica no histórico, nada é movido: ' + JSON.stringify(r));
      assert.ok(/CONTINUA no historico/.test(r.erro), 'a resposta diz');
    }
    { const m = novo(PEND, V); m.recusar = (f) => f === CF; const r = await m.reabrir();
      assert.deepStrictEqual([r.ok, r.motivo, m.naFila(), m.movidas], [false, 'nao_gravado', true, []], '⚠️ ' + emp + ': disco recusando: nem começa a volta'); }
    /* ═══ E ═══ */
    { const m = novo(PEND, A); let env = null;
      m.consulta = async () => { env = await m.enviar('g1'); return { ok: true, status: 200, data: { data: { id: 7, situacao: { id: A } } } }; };
      const r = await m.reabrir();
      assert.deepStrictEqual([env.recusado, r.ok, m.naFila(), m.sit[7], m.movidas], [true, true, false, A, []], '⚠️ ' + emp + ': o envio que começa durante a consulta não sai: ' + JSON.stringify(r)); }
    { const m = novo(PEND, V); let env = null;
      m.mover = async (id, s) => { if (s === A) { m.disco[CF]['7'].sincronizado = false; env = await m.enviar('g1'); } };
      const r = await m.reabrir();
      assert.deepStrictEqual([env.recusado, r.ok, m.sit[7], m.movidas], [true, true, A, [A]], '⚠️ ' + emp + ': nem durante a volta'); }
    { const m = novo(PEND, A); m.consulta = () => ({ ok: false, status: 503 }); await m.reabrir();
      const env = await m.enviar('g1'); assert.deepStrictEqual([env.ok, m.movidas], [true, [V]], '⚠️ ' + emp + ': recusou, soltou: o ciclo volta a poder enviar'); }
    { const m = novo(PEND, V); m.consulta = async () => { m.disco[CF]['7'].sincronizado = true; return { ok: true, status: 200, data: { data: { id: 7, situacao: { id: A } } } }; };
      const r = await m.reabrir(); assert.deepStrictEqual([r.ok, m.sit[7], m.movidas], [true, A, [A]], '⚠️ ' + emp + ': o ciclo registrou no meio da consulta: a fila de agora vale'); }
    { const m = novo(PEND, A); m.consulta = async () => { m.disco[CF]['7'] = { geracao: 'g2', sincronizado: false }; };
      const r = await m.reabrir(); assert.deepStrictEqual([r.ok, r.motivo, m.naFila()], [false, 'fila_mudando', true], emp + ': finalizado de novo no meio: recusa'); }
    /* ═══ F ═══ */
    { const m = novo({ geracao: 'g1', sincronizado: false, sync_tentado: false }, A), r = await m.reabrir();
      assert.deepStrictEqual([r.ok, m.naFila(), m.consultas, m.movidas], [true, false, 0, []], emp + ': nunca enviado: sem consulta'); }
    { const m = novo({ geracao: 'g1', sincronizado: true }, V), r = await m.reabrir();
      assert.deepStrictEqual([r.ok, m.naFila(), m.consultas, m.movidas], [true, false, 0, [A]], emp + ': sincronizado: como sempre'); }
    /* ═══ G ═══ (e a entrada fica registrada como enviada: o ciclo não manda de novo) */
    { const m = novo(PEND, V); m.mover = () => ({ ok: false, status: 503 }); const r = await m.reabrir();
      assert.deepStrictEqual([r.ok, r.removido_da_fila, m.naFila(), m.disco[CF]['7'].sincronizado, m.disco[CF]['7'].sync_resolvido], [false, false, true, true, 'confirmado-ao-reabrir:24'], '⚠️ ' + emp + ': o Bling recusou a volta: ' + JSON.stringify(r)); }
  }
  /* ═══ B (prazo) ═══ */
  { const m = montar('amb', 'amb-checkout-offline', PEND, A); let soltar; m.mover = () => new Promise((ok) => { soltar = () => ok({ ok: true }); });
    const envio = m.enviar('g1'); await dorme(2);
    const r = await antesDeReabrir({ readJson: m.readJson, writeJson: m.writeJson, arquivo: CF, id: '7', consultar: async () => { throw new Error('não era pra consultar'); }, sitAtendido: A, sitVerificado: V, sitDespachados: D, prazoMs: 20 });
    assert.deepStrictEqual([r.acao, r.motivo], ['recusar', 'enviando'], 'o envio que não acaba: recusa'); soltar(); await envio; }
  console.log = _log; _fim = true;
  console.log('ok — reabrir o que já foi pro Bling: espera o envio, pergunta a situação e volta pra ATENDIDO antes de tirar da fila; sem saber, recusa e o pedido fica no histórico — nas três empresas');
  process.exit(0);
})().catch((e) => { console.log = _log; console.error('FALHOU:', e); process.exit(1); });
