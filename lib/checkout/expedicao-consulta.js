'use strict';
/* lib/checkout/expedicao-consulta.js — 28/11

   "ESSE PEDIDO SAIU DO GALPÃO?" — perguntado a quem sabe: o app de EXPEDIÇÃO (outro serviço), onde todo pacote é bipado
   antes de ir pro motorista. Usado pelo aviso dos cancelados com a nota valendo (lib/checkout/rota-cancelados-bling): se o
   pacote foi bipado/entregue lá, a nota é caso do Devoluções; se estava na expedição e NÃO foi bipado, ninguém precisa
   perguntar ao admin "você conferiu no marketplace?".

   O contrato do outro lado (GET <url>/info/expedido?ids=<id do pedido no Bling>[,…]&k=<chave>, até 20 ids):
     { ok, pedidos: { <id>: { conhecido, status: 'pendente'|'coletado'|'problema'|null, coletado, bipado, lote_fechado? } } }
   Só leitura, sem dado de cliente.
   13/12 (Codex, revisão de 13/12, item 2.3 — "O contrato atual confunde leitura da etiqueta com entrega física": "O Mover
   interpreta bipado=true como expedido mesmo quando coletado=false e status=pendente […] deixa sem tratamento claro o pacote
   que o cliente cancela entre o bipe e a entrega") BIPADO NÃO É ENTREGUE: `lote_fechado` (o campo novo do contrato — o lote
   do bipe fechou?) separa o pacote bipado num lote ainda ABERTO (está no galpão, ou sendo carregado: dá pra tirar do lote) do
   que já foi no lote fechado. O Expedição de antes do campo não o manda — aí o bipe continua lido como sempre (expedido): a
   regra nova só vale quando os dois lados a entendem.

   criar({ url, chave, fetch?, agora?, prazoMs?, guardaMs? }) → null (sem url/chave válidas) ou { consultar(ids) }
   consultar(ids, { fresco?, loteFechado?, semResposta? }) — `fresco: true` ignora a guarda de 2 min (a lista do aviso pode usá-la; autorizar devolução NÃO).
     (26/12, Codex #2029) `loteFechado: true` — só vale 'expedido' com a Expedição DIZENDO que o lote do bipe fechou (`lote_fechado: true`); o bipe
     (ou o coletado) sem essa palavra volta 'nao_sei'. É pro aviso da saída do dia, que separa o bipe do fechamento.
     `semResposta: () => …` — chamada a cada lote que ficou SEM resposta (rede, prazo, status, corpo torto): é o que separa a Expedição fora do ar
     do 'nao_sei' que ela mesma respondeu.
   → { <id>: 'expedido' | 'lote_aberto' | 'retido' | 'nao_expedido' | 'desconhecido' | 'nao_sei' }  — NUNCA rejeita.
     expedido      coletado lá, ou bipado num lote que fechou (ou bipado, quando o Expedição não diz do lote).
     lote_aberto   bipado lá, e o lote do bipe ainda NÃO fechou: não saiu por lá — mas não é "não foi bipado".
     retido        (15/12) o pacote ficou no galpão com PROBLEMA: não saiu — fica no aviso, mas não prova o resto (não autoriza nada).
     nao_expedido  o pedido ESTAVA na expedição, pendente, sem bipe.
     desconhecido  a expedição nunca viu esse pedido (ou já saiu da guarda dela): não prova nada.
     nao_sei       não consegui perguntar / resposta torta / estado que não sei ler ('problema'): não prova nada.
   Só `expedido`, `lote_aberto` e `nao_expedido` decidem alguma coisa; os outros dois deixam tudo como era antes desta peça.
   (`lote_aberto` é passageiro — o lote fecha, ou o pacote sai dele —: não entra na guarda, é perguntado de novo; o `expedido` do pacote que
   ainda não chegou como coletado, também — 01/01/2027; e a resposta
   nova que não entra na guarda tira dela a de antes — Codex #1282.)
   A chave nunca aparece em erro, log ou resposta. */

const LOTE = 20;

function urlValida(u) {
  try { const x = new URL(String(u || '')); return x.protocol === 'https:' && !!x.hostname && !x.username && !x.password ? x.origin + x.pathname.replace(/\/+$/, '') : null; }
  catch (e) { return null; }
}

/* 15/12/2026 — item E2 da conferência do Codex (A195, A200, A201). O Expedição novo manda `ciclo` (os bipes são só os do dia do
   pacote — o lote fechado de ontem não decide o pendente de hoje), `retido` (o pacote com problema: o app desconta das entregas e não
   despacha, mas o bipe dele leva o id do lote) e `vinculo_incerto` (sem o dia do pacote, com bipe no histórico). A precedência:
     1. retido (ou status 'problema')                → 'retido'   (não saiu: fica no aviso, mas não autoriza nada sozinho)
     2. vinculo_incerto                              → 'nao_sei'
     3. bipado com o lote do bipe ainda ABERTO       → 'lote_aberto' — antes do "coletado" (A195: o coletado não passa por cima)
     4. coletado: com o contrato novo, só com o lote do ciclo FECHADO → 'expedido' (sem ele: 'nao_sei'); no antigo, 'expedido'
     5. bipado (lote fechado, ou o Expedição antigo sem o campo) → 'expedido'
   O Expedição de antes dos campos novos (sem `ciclo`) segue lido como sempre, menos os itens 1 e 3, que só ficam mais cuidadosos. */
function estadoDe(p) {
  if (!p || typeof p !== 'object') return 'nao_sei';
  if (p.conhecido === true && (p.retido === true || p.status === 'problema')) return 'retido';
  const novo = Object.prototype.hasOwnProperty.call(p, 'ciclo') || p.vinculo_incerto === true;
  if (novo && p.vinculo_incerto === true) return 'nao_sei';
  if (p.bipado === true && p.lote_fechado === false) return 'lote_aberto';   /* (13/12: só o `false` dito pelo Expedição abre o estado) */
  if (p.coletado === true || p.status === 'coletado') return novo && p.lote_fechado !== true ? 'nao_sei' : 'expedido';
  if (p.bipado === true) return 'expedido';
  if (p.conhecido === false) return 'desconhecido';
  if (p.conhecido === true && p.status === 'pendente' && p.coletado === false && p.bipado === false) return 'nao_expedido';
  return 'nao_sei';
}

/* o que fica na guarda de 2 min: só o que DECIDE. 01/01/2027 (auditoria do GPT, GW04): o lote fecha num envio e o pacote chega noutro — o
   "expedido" de um pacote que ainda está 'pendente' lá é a fotografia do meio do fechamento (e o retido com problema, antes de a Expedição
   dizer o que o lote reteve, aparecia assim): não fica guardado, a pergunta seguinte vai de novo. Guardado, o aviso do cancelado ficava até 2
   min sem aparecer mesmo depois de o pacote chegar como problema. O Expedição de antes do `ciclo` segue como sempre */
function decide(e, p) {
  if (e === 'nao_expedido') return true;
  return e === 'expedido' && !(Object.prototype.hasOwnProperty.call(p, 'ciclo') && p.coletado !== true && p.status !== 'coletado');
}

function criar(o) {
  o = o || {};
  const base = urlValida(o.url), chave = String(o.chave || '').trim();
  if (!base || !chave) return null;
  const agora = o.agora || (() => Date.now());
  const prazoMs = o.prazoMs || 8000, guardaMs = o.guardaMs == null ? 2 * 60 * 1000 : o.guardaMs;
  const guarda = new Map();   /* id → { em, estado, fechado } — só o que DECIDE; "não sei" pergunta de novo */

  async function pergunta(ids) {
    const busca = o.fetch || require('node-fetch');
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), prazoMs) : null;
    try {
      const r = await busca(base + '/info/expedido?ids=' + ids.join(',') + '&k=' + encodeURIComponent(chave), { redirect: 'manual', signal: ctl ? ctl.signal : undefined, headers: { accept: 'application/json' } });
      if (!r || r.status !== 200) return null;
      const d = await r.json();
      return d && d.ok === true && d.pedidos && typeof d.pedidos === 'object' && !Array.isArray(d.pedidos) ? d.pedidos : null;
    } catch (e) { return null; }
    finally { if (t) clearTimeout(t); }
  }

  async function consultar(ids, opc) {
    const fresco = !!(opc && opc.fresco);   /* decisão fiscal: ignora a guarda na leitura e pergunta de novo */
    const dito = (e, fechado) => (opc && opc.loteFechado && e === 'expedido' && !fechado ? 'nao_sei' : e);
    const out = {}, falta = [];
    const lista = [...new Set((Array.isArray(ids) ? ids : [ids]).map((x) => String(x == null ? '' : x).trim()).filter((x) => /^\d{1,20}$/.test(x)))];
    for (const id of lista) {
      const g = guarda.get(id);
      if (!fresco && g && agora() - g.em < guardaMs) out[id] = dito(g.estado, g.fechado); else falta.push(id);
    }
    for (let i = 0; i < falta.length; i += LOTE) {
      const fatia = falta.slice(i, i + LOTE);
      const ped = await pergunta(fatia);
      if (!ped && opc && typeof opc.semResposta === 'function') opc.semResposta();
      for (const id of fatia) {
        const respondeu = !!(ped && Object.prototype.hasOwnProperty.call(ped, id));
        const e = respondeu ? estadoDe(ped[id]) : 'nao_sei', fechado = e === 'expedido' && ped[id].lote_fechado === true;
        out[id] = dito(e, fechado);
        if (decide(e, respondeu ? ped[id] : null)) guarda.set(id, { em: agora(), estado: e, fechado });
        /* (13/12, Codex #1282) a resposta NOVA que não fica na guarda TIRA a de antes: o "não saiu" guardado pela lista não pode
           continuar respondendo depois de o Expedição dizer `lote_aberto` (ou "nunca vi", ou um estado que não sei ler) — a lista
           seguinte ficaria até 2 min sem o aviso de tirar do lote. Só a pergunta SEM resposta (falha, o id que não veio) deixa a
           guarda como está: não é notícia nova. (O robô do repositório subiu o conserto mínimo — `lote_aberto` e `desconhecido` —; a
           revisão da função inteira estendeu pro estado que não sei ler, que também é resposta) */
        else if (respondeu) guarda.delete(id);
      }
    }
    if (guarda.size > 2000) for (const [id, g] of guarda) if (agora() - g.em >= guardaMs) guarda.delete(id);
    return out;
  }
  return { consultar };
}

module.exports = { criar, estadoDe, urlValida, LOTE };
