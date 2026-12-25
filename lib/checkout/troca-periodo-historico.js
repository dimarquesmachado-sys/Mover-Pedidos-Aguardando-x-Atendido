'use strict';
// =====================================================================================================
// lib/checkout/troca-periodo-historico.js — TROCA SEGURA DO PERIODO DO HISTORICO (peca das 3 empresas)
//
// 14/10 (parecer do Codex, item 6.3): o backfill APAGAVA o periodo e depois gravava os lotes. DELETE
// recusado ja abortava (#684), mas depois de um DELETE aceito, um lote que falhava deixava o periodo
// SEM as linhas antigas e so com parte das novas (desfecho 'com_erros', ok:true) — e um reinicio no
// meio, idem. A tabela nao tem chave unica por venda (so `id`), entao nada no banco segura isso.
//
// Agora: (1) a versao nova vai pro RASCUNHO, marcada com um lote; lote recusado = limpa o rascunho e
// ABORTA — o historico nem foi tocado; (2) uma funcao do banco (sql/historico-troca-segura.sql) troca o
// periodo INTEIRO numa transacao: confere a quantidade, apaga o antigo, copia o novo, limpa o rascunho.
// Falhou qualquer passo, o Postgres desfaz tudo. (3) Resposta perdida (rede/5xx) e AMBIGUA: confere se o
// rascunho do lote foi consumido (a funcao o apaga ao terminar) antes de dizer sucesso ou falha.
// Sem a tabela/funcao no banco: ABORTA dizendo pra rodar o script — nunca cai no jeito inseguro.
// =====================================================================================================

const RASCUNHO = 'vendas_historico_rascunho';
const SEIS_HORAS = 6 * 60 * 60 * 1000;
const CONFERENCIAS = 60;           // resposta perdida: pergunta ao banco ate 60x ...
const TEMPO_CONFERENCIA = 15000;   // sonda do banco preparado: sem resposta em 15 s = "nao sei"
const PAUSA_CONFERENCIA = 5000;    // ... com 5 s entre elas (~5 min) enquanto a troca estiver rodando
const ehTransitorio = (st) => st == null || st === 0 || st === 408 || st === 429 || st >= 500;
const curto = (r) => String((r && (r.body || r.erro)) || '').replace(/\s+/g, ' ').slice(0, 160);
const NAO_PREPARADO = 'BANCO NAO PREPARADO: falta a tabela vendas_historico_rascunho ou a funcao trocar_periodo_historico'
  + ' — rode sql/historico-troca-segura.sql no SQL Editor do Supabase. O historico NAO foi tocado.';

// o: { empresa, de, ate, supaReq(empresa, metodo, caminho, corpo), lerLotes(n), esperadas, dorme?, agora? }
// devolve { ok, desfecho: 'ok'|'abortado', msg, gravadas, apagadas?, inseridas?, transitorio?, incerto?, lote }
/* 25/12/2026 — a troca só apaga o que está DENTRO do período: a cópia da mesma venda gravada noutro dia ficava, e a venda contava duas vezes. Com a troca
   CONFIRMADA, tira a de fora (lib/checkout/vigia-vendas › tirarDeFora). Não conseguir tirar não desfaz a troca: vem em `copias.erro`, e o vigia pega. */
async function trocarPeriodoHistorico(o) {
  const r = await trocar(o);
  if (r.ok) r.copias = await require('./vigia-vendas').tirarDeFora({ empresa: o.empresa, de: o.de, ate: o.ate, supaReq: o.supaReq, lerLotes: o.lerLotes });
  return r;
}
async function trocar(o) {
  const { empresa, de, ate, supaReq, lerLotes } = o;
  const dorme = o.dorme || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const agora = o.agora || (() => Date.now());
  const enc = encodeURIComponent;
  const lote = [empresa, de, ate, agora(), Math.random().toString(36).slice(2, 8)].join(':');
  let gravadas = 0;
  const limpar = async () => { try { await supaReq(empresa, 'DELETE', RASCUNHO + '?lote=eq.' + enc(lote), null); } catch (e) { /* a proxima rodada limpa */ } };
  const falha = (msg, st, extra) => Object.assign({ ok: false, desfecho: 'abortado', msg, status: st == null ? null : st,
    transitorio: ehTransitorio(st), gravadas, lote }, extra || {});

  // 0) rascunho de rodada ABANDONADA desta empresa (reinicio no meio), com mais de 6 h
  const corte = new Date(agora() - SEIS_HORAS).toISOString();
  const rLimpa = await supaReq(empresa, 'DELETE', RASCUNHO + '?empresa=eq.' + enc(empresa) + '&criado_em=lt.' + enc(corte), null);
  if (rLimpa && rLimpa.status === 404) return falha(NAO_PREPARADO, 404, { nao_preparado: true });

  // 1) a versao nova vai pro rascunho
  for await (const l of lerLotes(200)) {
    const chaves = new Set();
    for (const x of l) for (const k of Object.keys(x)) chaves.add(k);
    const linhas = l.map((x) => { const y = { lote }; for (const k of chaves) y[k] = (k in x) ? x[k] : null; return y; });
    const r = await supaReq(empresa, 'POST', RASCUNHO, linhas);
    if (!r || !r.ok) {
      const st = r ? r.status : null;
      await limpar();
      if (st === 404) return falha(NAO_PREPARADO, 404, { nao_preparado: true });
      return falha('ABORTADO: o rascunho recusou um lote (HTTP ' + (st == null ? '?' : st) + (curto(r) ? ' — ' + curto(r) : '')
        + ') — o historico NAO foi tocado', st);
    }
    gravadas += linhas.length;
    await dorme(120);
  }
  if (gravadas !== o.esperadas) {
    await limpar();
    return falha('ABORTADO: o rascunho ficou com ' + gravadas + ' linha(s), esperadas ' + o.esperadas + ' — o historico NAO foi tocado', null, { transitorio: false });
  }

  // 2) a troca, de uma vez, no banco
  const rpc = await supaReq(empresa, 'POST', 'rpc/trocar_periodo_historico',
    { p_empresa: empresa, p_de: de, p_ate: ate, p_lote: lote, p_esperadas: gravadas });
  if (rpc && rpc.ok) {
    let res = null; try { res = JSON.parse(rpc.body || 'null'); } catch (e) { res = null; }
    return { ok: true, desfecho: 'ok', gravadas, apagadas: res && res.apagadas, inseridas: res && res.inseridas, lote };
  }
  const st = rpc ? rpc.status : null;
  if (st === 404) { await limpar(); return falha(NAO_PREPARADO, 404, { nao_preparado: true }); }
  if (ehTransitorio(st)) {
    // A resposta se perdeu (rede/5xx/timeout). Codex #694: nao adivinhar — RESOLVER no banco
    // (resolver_troca_historico, sql/historico-troca-segura.sql), que decide sem esperar:
    //   'rodando'    -> a troca segura a trava do lote: espera e pergunta de novo (ate ~5 min);
    //   'confirmada' -> o registro da troca existe: ok (quem chamou segue pro credito Flex etc.);
    //   'cancelada'  -> a troca nao aconteceu e o banco CANCELOU o lote (uma troca atrasada bate no registro e e
    //                   desfeita) — so com isso da pra dizer que o historico nao foi tocado.
    // Sem a funcao (script antigo/nao rodado): nao da pra cercar uma troca atrasada -> INCERTO, nunca 'nao tocado'.
    for (let t = 0; t < CONFERENCIAS; t++) {
      if (t > 0) await dorme(PAUSA_CONFERENCIA);
      const s2 = await supaReq(empresa, 'POST', 'rpc/resolver_troca_historico', { p_lote: lote, p_empresa: empresa, p_de: de, p_ate: ate });
      let e2 = null; try { e2 = (s2 && s2.ok) ? JSON.parse(s2.body || 'null') : null; } catch (e) { e2 = null; }
      const res = e2 && e2.resultado;
      if (res === 'rodando') continue;
      if (res === 'confirmada') return { ok: true, desfecho: 'ok', gravadas, confirmado_por: 'registro da troca no banco', lote };
      if (res === 'cancelada') {
        return falha('ABORTADO: a troca nao respondeu (HTTP ' + (st == null ? '?' : st) + ') e o banco confirmou que ela NAO aconteceu'
          + ' (lote cancelado) — o historico NAO foi tocado', st);
      }
      if (s2 && s2.status === 404) break;   // funcao nao existe: nao ha como cercar
    }
    return falha('INCERTO: a troca nao respondeu (HTTP ' + (st == null ? '?' : st) + ') e nao deu pra resolver no banco. O historico esta'
      + ' INTEIRO, na versao antiga ou na nova (a troca e tudo-ou-nada); refaca o periodo depois (o credito Flex entra junto).', st, { incerto: true });
  }


  await limpar();
  return falha('ABORTADO: o banco recusou a troca (HTTP ' + st + (curto(rpc) ? ' — ' + curto(rpc) : '') + ') — o historico NAO foi tocado', st);
}

/* 23/10: o BANCO ESTÁ PREPARADO? — perguntado ANTES de buscar no Bling. O ano da GOOD rodou 5 fatias (~20 min de
   cota do Bling cada) e todas pararam no fim, na troca, porque o projeto Supabase da GOOD não tinha o script da troca
   segura. Uma consulta de 1 linha no rascunho responde: 404 na tabela OU na função da troca → NÃO PREPARADO,
   conclusivo; tabela OK e função existente → preparado; qualquer outra coisa (rede, 5xx, sem resposta) = NÃO
   SEI → segue (a troca no fim continua conferindo, e erro passageiro não pode travar o backfill).
   o: { empresa, supaReq(empresa, metodo, caminho, corpo) } — devolve { ok: true } | { ok: false, nao_preparado, msg }
   | { ok: null, status, msg } */
async function bancoPreparado(o) {
  const limite = o.timeoutMs || TEMPO_CONFERENCIA;
  /* Codex #728 (P1): a conferência roda com o backfill já TRAVADO (_backfill.rodando) — Supabase que aceita a conexão
     e não responde não pode segurar a trava pelo timeout longo do transporte. Estourou = NÃO SEI (segue). */
  const comLimite = (p) => { let t; return Promise.race([p, new Promise((res) => { t = setTimeout(() => res(null), limite); })]).finally(() => clearTimeout(t)); };
  const pergunta = async (metodo, caminho, corpo) => {
    try { return await comLimite(Promise.resolve(o.supaReq(o.empresa, metodo, caminho, corpo))); }
    catch (e) { return { status: null, ok: false, erro: String((e && e.message) || e) }; }
  };
  const naoSei = (r) => ({ ok: null, status: r ? r.status : null, msg: r ? curto(r) : 'sem resposta em ' + limite + ' ms' });
  const r = await pergunta('GET', RASCUNHO + '?select=lote&limit=1', null);
  if (r && r.status === 404) return { ok: false, nao_preparado: true, status: 404, msg: NAO_PREPARADO };
  if (!(r && r.ok)) return naoSei(r);
  /* Codex #728 (P2): a tabela sozinha não prova nada — o script pode ter rodado pela metade, ou a função ter caído.
     Chama a troca com lote de sonda e p_esperadas = -1: a função conta 0 linhas, vê 0 <> -1 e RECUSA antes de tocar
     em qualquer coisa (nada apagado, nada gravado). Função inexistente = 404; recusa da própria função = ela existe. */
  const f = await pergunta('POST', 'rpc/trocar_periodo_historico',
    { p_empresa: o.empresa, p_de: '2000-01-01', p_ate: '2000-01-01', p_lote: 'sonda-preparo:' + o.empresa, p_esperadas: -1 });
  if (f && f.status === 404) return { ok: false, nao_preparado: true, status: 404, msg: NAO_PREPARADO };
  if (f && (f.status === 400 || f.ok)) return { ok: true, status: f.status };
  return naoSei(f);
}

module.exports = { trocarPeriodoHistorico, bancoPreparado, RASCUNHO, NAO_PREPARADO };
