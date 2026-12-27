'use strict';
/* ═══ O PESO E A MEDIDA DOS PRODUTOS DO MAGALU, BUSCADOS DE MADRUGADA (27/12/2026) ═══

   A venda do Magalu de R$ 79 pra cima sem o frete gravado usa a tabela do Magalu, que depende do peso e da medida do produto (lib/checkout/magalu-frete-pacote). Até aqui
   quem buscava isso no Bling era a tela: 8 produtos por vez, em 6 segundos. Na GOOD, 61 das 127 vendas de maio estavam fora do lucro por falta da medida. Agora a madrugada
   busca as que faltam e as que venceram, do produto mais vendido pro menos, e a tela só lê. O cache é o mesmo do frete do Magalu (`_magalu_dim_sku_v2.json`): a Amazon aproveita.

     criar({ empresa, CACHE_DIR, supaReq, readJson, medidaSku, resolver?(sku) → o SKU de hoje, agora? }) → { rodar(), jaRodou() } — não muda venda nenhuma
     depoisDoDeploy() → as empresas registradas que ainda não terminaram uma rodada */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('../escrita-atomica');
const REGRA = 1;   /* aumente pra rodar de novo depois do deploy */
const PISO = require('../magalu-cobrancas').PISO_DA_TABELA, VOLTA_DIAS = 400, MAX_BLING = 200, PRAZO_MS = 40 * 60000;
const POR_PRODUTO_MS = 90000, SEM_RESPOSTA_SEGUIDAS = 5;   /* como em amazon-frete: de fundo o Bling dá 1 consulta a cada 2 s; vários sem resposta seguidos, é o Bling fora */
const num = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));

const _rodando = new Set(), _pecas = new Map();
function criar(o) {
  for (const n of ['empresa', 'CACHE_DIR', 'supaReq', 'readJson', 'medidaSku']) if (!o || !o[n]) throw new Error('medidas-da-noite: falta ' + n);
  const agora = o.agora || (() => Date.now()), hojeSP = () => new Date(agora()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const arqFeito = path.join(o.CACHE_DIR, '_medidas-da-noite.json');

  /* os produtos que a conta do frete previsto usa → [sku de hoje], do mais vendido pro menos */
  async function produtos() {
    const hoje = hojeSP(), de = new Date(Date.parse(hoje + 'T12:00:00Z') - VOLTA_DIAS * 86400000).toISOString().slice(0, 10), conta = new Map(), deHoje = new Map();
    const doSku = (sku) => { if (!deHoje.has(sku)) deHoje.set(sku, String((o.resolver && o.resolver(sku)) || sku).trim()); return deHoje.get(sku); };   /* o SKU trocado no Bling (o de-para da empresa) */
    for (let pg = 0; ; pg++) {
      if (pg >= 100) throw new Error('mais de 100 mil linhas do Magalu');
      const r = await o.supaReq(o.empresa, 'GET', 'vendas_historico?empresa=eq.' + encodeURIComponent(o.empresa) + '&canal=eq.magalu&data_venda=gte.' + de + '&select=sku,quantidade,valor_produto,frete_vendedor,frete_fonte&order=id.asc&limit=1000&offset=' + pg * 1000, null);
      let l = null; try { l = r && r.ok ? JSON.parse(r.body || 'null') : null; } catch (e) { l = null; }
      if (!Array.isArray(l)) throw new Error('não li o histórico (' + ((r && r.status) || 'sem resposta') + ')');
      for (const x of l) {
        const q = num(x.quantidade), v = num(x.valor_produto), sku = String(x.sku || '').trim(); if (!sku || !(q > 0) || !(v / q >= PISO) || x.frete_fonte === 'real' || num(x.frete_vendedor) > 0) continue;
        const s = doSku(sku), k = s.toUpperCase(), e = conta.get(k) || { sku: s, n: 0 }; e.n++; conta.set(k, e);
      }
      if (l.length < 1000) break;
    }
    return [...conta.values()].sort((a, b) => b.n - a.n || (a.sku < b.sku ? -1 : 1)).map((x) => x.sku);
  }

  /* → o texto da etapa. Lança se não deu pra ler o histórico */
  async function rodar() {
    if (_rodando.has(o.empresa)) return 'já está rodando nesta empresa';
    _rodando.add(o.empresa);
    try {
      const lista = await produtos(), orc = { bling: 0, max: MAX_BLING, ate: Date.now() + PRAZO_MS, por_consulta_ms: POR_PRODUTO_MS }, sem = []; let com = 0, mudos = 0, seguidas = 0, parou = null;
      for (const s of lista) {
        const m = await o.medidaSku(s, orc);   /* a guardada e em dia sai do disco, sem ir ao Bling */
        if (m === '__orcamento__') { parou = 'o teto de consultas ao Bling desta rodada'; break; }
        if (typeof m !== 'string') { seguidas = 0; if (m) com++; else sem.push(s); continue; }
        mudos++; if (++seguidas >= SEM_RESPOSTA_SEGUIDAS) { parou = 'o Bling não respondeu'; break; }
      }
      const txt = lista.length + ' produto(s) do Magalu de R$ 79 pra cima · ' + com + ' com peso e medida · ' + orc.bling + ' buscado(s) no Bling agora' + (sem.length ? ' · ' + sem.length + ' sem medida no cadastro do Bling (' + sem.slice(0, 12).join(', ') + (sem.length > 12 ? '…' : '') + ')' : '')
        + (mudos ? ' · ' + mudos + ' sem resposta do Bling' : '') + (parou ? ' · parou: ' + parou : '');
      if (!parou && !mudos) gravarAtomico(arqFeito, JSON.stringify({ regra: REGRA, em: new Date(agora()).toISOString(), resumo: txt }));
      return txt;
    } finally { _rodando.delete(o.empresa); }
  }
  const jaRodou = () => { const j = o.readJson(arqFeito, null); return !!j && j.regra === REGRA; };
  return { empresa: o.empresa, rodar, jaRodou };
}

function registrar(peca) { _pecas.set(peca.empresa, peca); return peca; }
/* uma empresa depois da outra, como rotina de fundo; a que falha não segura a próxima, e a madrugada continua */
async function depoisDoDeploy() {
  const feito = {};
  for (const p of _pecas.values()) { if (p.jaRodou()) continue; try { feito[p.empresa] = await require('./contexto-fundo').emFundo(p.empresa + '.medidas', () => p.rodar()); } catch (e) { feito[p.empresa] = 'erro: ' + ((e && e.message) || e); } console.log('[medidas do Magalu] ' + p.empresa + ': ' + feito[p.empresa]); }
  return feito;
}
module.exports = { criar, registrar, depoisDoDeploy, REGRA, _limpar: () => _pecas.clear() };
