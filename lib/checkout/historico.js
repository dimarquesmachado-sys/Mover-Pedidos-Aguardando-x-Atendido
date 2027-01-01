'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   HISTÓRICO DE VENDAS DO CHECKOUT — as empresas (14/09/2026).

   Passo 3 da Fase 3. Vale dizer o que isto destrava: a GOOD NÃO TINHA histórico
   nenhum — por isso não tem dashboard de vendas —, e a peça que falta lá é
   exatamente a que estava duplicada na AMB e na Girassol.

   O trabalho pesado já estava feito: em 25/08 a Girassol foi inteira parametrizada
   por empresa (rotas por prefixo, Supabase por filtro, dependências por contexto),
   depois de um bug em que outra empresa lia CACHE_DIR, CONFERIDOS_FILE, o admin e
   o cliente Bling DA GIRASSOL. A AMB tinha a mesma lógica com tudo cravado. Aqui
   as duas passam a usar a versão parametrizada.
   ──────────────────────────────────────────────────────────────────────────── */


/* 14/09 (auditoria, P2): a chave passa a ser lida do HEADER primeiro; a query
   continua aceita porque há dezenas de URLs salvas com &k= — cortar de uma vez
   quebraria o trabalho de quem opera pelo navegador. */
const { lerChaveAdmin } = require('../http/chave-admin')  /* 14/09: o caminho encurtou ao sair de <empresa>/ pra lib/checkout/ */;
// ════════════════════════════════════════════════════════════════════════
//  GIRASSOL · BACKUP OFFLINE — MÓDULO DE HISTÓRICO E ANÁLISE
//  (extraído do index.js em 04/08/2026 — Lote 3 da modularização)
// ════════════════════════════════════════════════════════════════════════
//  Aqui moram as rotas que alimentam os NÚMEROS do dashboard:
//    /historico        — o que o checkout bipou (disco), com custo e cancelado prontos
//    /historico-longo  — agregados do período vindos do Supabase (cards do Mês/Ano)
//    /historico-linhas — a lista paginada do mesmo período, filtrada no servidor
//    /previsao-vendas  — projeção por SKU
//    /buscar-pedido    — busca de um pedido e seu lucro
//    /buscar-lucro     — busca GLOBAL no Supabase (qualquer data), agrupada por pedido
//
//  ⚠️ CUIDADO AO MEXER: é este arquivo que decide faturamento, custo, imposto e
//  M.C. dos períodos longos. Qualquer alteração aqui tem que ser conferida contra
//  a foto de referência dos 7 períodos ANTES de considerar pronta.
//
//  Contrato (igual ao diagnostico.js): o index chama rotasHistorico(ctx) UMA vez e
//  recebe um handler; o handler devolve true se tratou a rota, false se não é dele.
//  A delegação fica no FIM do handle(), logo antes do return false — conferi que
//  nenhum prefixo declarado antes (/pedido/, /etiqueta/, /imprimir/ …) casa com
//  estas cinco rotas, então a ordem de casamento continua idêntica.
//
//  ctx = { validarSessao, supaCfg, DEFAULT_ALIQ_BK, histCache }
//  histCache é o MESMO objeto do index (passado por referência, nunca copiado):
//  o backfill e o /backfill-limpar continuam esvaziando o cache de lá e isso
//  precisa valer aqui também.
// ════════════════════════════════════════════════════════════════════════

const path = require('path');
const _fonteFin = require('./fonte-financeira');   /* 16/11 (P1-4): comissao_fonte/frete_fonte */
const _mgSku = require('./margem-por-sku');   /* 01/01/2027 (GPT GD03): a margem de cada produto e a cobertura dela */
const _madeira = require('./madeira-comissao');   /* 19/12: a comissão do MadeiraMadeira pelo grupo do produto, completada na leitura (a mesma regra da tela) */

/* 14/10 (parecer do Codex, 6.2): pagina do Supabase que FALHA nao pode virar "fim da lista".
   Antes: HTTP nao-2xx dava `break` e corpo ilegivel virava `[]` — o periodo terminava `ok:true`
   com zero (ou so as paginas que vieram), e esse falso total ainda ia pro cache. Agora qualquer
   falha de pagina LANCA: o catch de cada rota ja responde ok:false com o motivo, nada e cacheado,
   e as telas (que tratam `!d.ok` como falha) mostram o aviso em vez de um numero errado. */
/* 14/10 (parecer do Codex, 6.4): despesa AUSENTE nao e despesa ZERO. `Number(x) || 0` transformava
   comissao/frete nulos em 0 e a margem nula era RECONSTRUIDA como se o pedido nao tivesse pago tarifa
   nem frete — lucro inflado com cara de completo. Zero GRAVADO continua valendo (e zero legitimo). */
function _despesaConhecida(v) { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; }

/* 15/12 (Codex A097) — A TARIFA DO TIKTOK DE UM PEDIDO, UMA DECISÃO SÓ pras três leituras do histórico (o agregado do
   período, a lista de pedidos e a busca global). Antes só o agregado aplicava a regra provisória, e pela SEMELHANÇA com
   12% — mesmo quando a comissão gravada já era a do EXTRATO (a fonte 'real' vale pro Bling e pro extrato, não separa):
   uma venda de R$ 100 com tarifa real de R$ 12 dava margem 32 no total e 38 no pedido, no SKU e no estado.
   Agora: (1) o pedido que está no extrato do TikTok (o arquivo do financeiro da empresa, o mesmo que o completar lê)
   tem a tarifa DO EXTRATO — se a gravada já é ela, nada muda; se ainda é a do Bling, a leitura usa a do extrato;
   (2) sem extrato, a regra oficial (desde 15/07/2026) entra só quando a gravada tem a assinatura do Bling (~12% do
   produto, ou zero) e dá MAIS — nunca reduz tarifa que pode ser real. Faixa e fixa são do PEDIDO inteiro, e a base é o
   valor efetivo (com desconto), como no calcPL.
   g = { canal, data, vp, vn, q, co (a comissão gravada, somada), loja (o numero_loja = order_sn) }
   → null (nada a ajustar) | { dif (o que soma na comissão; sai da margem), origem: 'extrato' | 'estimada' } */
function _tkTarifaPedido(g, extrato) {
  if (!g || String(g.canal || '').toLowerCase() !== 'tiktok') return null;
  if (require('./vigia-vendas').simbolico(Number(g.vp))) return null;   /* 27/12: a peça em garantia (valor simbólico) tem o número da venda original: a tarifa do extrato é da original */
  const reg = (g.loja && extrato) ? extrato[String(g.loja).trim()] : null;
  if (reg && Number(reg.tarifa) > 0) {
    const alvo = Math.round(Number(reg.tarifa) * 100) / 100;
    const dif = Math.round((alvo - g.co) * 100) / 100;
    return Math.abs(dif) >= 0.01 ? { alvo, dif, origem: 'extrato' } : null;
  }
  if (String(g.data || '').slice(0, 10) < '2026-07-15') return null;
  const base = (g.vn > 0 && g.vn < g.vp) ? g.vn : g.vp;   // valor efetivo, como no calcPL
  if (!(base > 0)) return null;
  const tol = Math.min(1.00, Math.max(0.10, base * 0.005));
  const daBling = !(g.co > 0) || Math.abs(g.co - base * 0.12) <= tol;
  if (!daBling) return null;
  const abaixo = base < 50;
  const est = Math.round((base * (abaixo ? 0.10 : 0.06) + (abaixo ? 4 : 6) * Math.max(1, g.q) + base * 0.06) * 100) / 100;
  if (!(est > g.co)) return null;
  return { alvo: est, dif: Math.round((est - g.co) * 100) / 100, origem: 'estimada' };
}
/* Codex #1346: o quanto MUDA a comissão de cada linha do pedido. A tarifa do pedido (`alvo`) é rateada pelo valor de cada
   linha — o mesmo rateio do backfill e do completar (a última leva a sobra do centavo) — e a mudança da linha é a parte
   dela MENOS a comissão que ela tem gravada. Ratear a DIFERENÇA do pedido erra quando as gravadas não são proporcionais
   (o completar que gravou só parte das linhas): duas linhas de R$ 100 com 10 e 12 gravados e o extrato de 20 mudam
   0 e −2, não −1 e −1. linhas = [{ vp, co }] na ordem → [mudança de cada uma] (a soma é alvo − Σco). */
function _tkPartes(alvo, linhas) {
  const n = linhas.length; if (!n) return [];
  const vpTot = linhas.reduce((a, x) => a + (Number(x.vp) || 0), 0);
  let sobra = Math.round(alvo * 100) / 100;
  return linhas.map((x, i) => {
    const parte = (i === n - 1) ? sobra : Math.round(alvo * (vpTot > 0 ? (Number(x.vp) || 0) / vpTot : 1 / n) * 100) / 100;
    sobra = Math.round((sobra - parte) * 100) / 100;
    return Math.round((parte - (Number(x.co) || 0)) * 100) / 100;
  });
}

async function _paginaOuFalha(rq, offset, tam) {
  const pg = Math.floor((Number(offset) || 0) / (tam || 1000)) + 1;
  if (!rq || !rq.ok) throw new Error('leitura do histórico INCOMPLETA: o Supabase respondeu HTTP ' + (rq ? rq.status : '?') + ' na página ' + pg + ' — não mostro total parcial como se fosse o período inteiro; tente de novo');
  let ln;
  try { ln = await rq.json(); } catch (e) { throw new Error('leitura do histórico INCOMPLETA: resposta ilegível do Supabase na página ' + pg + ' — tente de novo'); }
  if (!Array.isArray(ln)) throw new Error('leitura do histórico INCOMPLETA: formato inesperado do Supabase na página ' + pg + ' — tente de novo');
  return ln;
}
const fetch = require('node-fetch');
/* 15/11 (auditoria do Codex, P2 nº 4): a leitura paginada do histórico não tinha PRAZO — uma página que o Supabase aceita e
   nunca responde (ou cujo corpo não termina de chegar) prendia a consulta pra sempre, e com ela a pergunta do chat que a
   pediu. Agora cada página tem um prazo (conexão E corpo, pelo AbortController) e a leitura inteira tem um teto; estourou,
   a leitura é INCOMPLETA como qualquer outra falha — nunca um total parcial. */
const PRAZO_PAGINA_MS = parseInt(process.env.HISTORICO_PRAZO_PAGINA_MS || '', 10) > 0 ? parseInt(process.env.HISTORICO_PRAZO_PAGINA_MS, 10) : 30000;
const PRAZO_LEITURA_MS = parseInt(process.env.HISTORICO_PRAZO_LEITURA_MS || '', 10) > 0 ? parseInt(process.env.HISTORICO_PRAZO_LEITURA_MS, 10) : 150000;
async function _paginaComPrazo(fetchFn, url, opts, offset, tam, t0, prazos) {
  const pg = Math.floor((Number(offset) || 0) / (tam || 1000)) + 1;
  const pPag = (prazos && prazos.pagina) || PRAZO_PAGINA_MS, pTot = (prazos && prazos.leitura) || PRAZO_LEITURA_MS;
  const gasto = Date.now() - t0;
  if (gasto >= pTot) throw new Error('leitura do histórico INCOMPLETA: passou de ' + Math.round(pTot / 1000) + ' s e ainda faltava a página ' + pg + ' — período grande demais pra uma leitura só; tente um período menor');
  const ac = new AbortController();
  const tm = setTimeout(() => { try { ac.abort(); } catch (e) {} }, Math.min(pPag, pTot - gasto));
  try {
    const rq = await fetchFn(url, Object.assign({}, opts || {}, { signal: ac.signal }));
    return await _paginaOuFalha(rq, offset, tam);
  } catch (e) {
    if (ac.signal.aborted) throw new Error('leitura do histórico INCOMPLETA: o Supabase não respondeu a página ' + pg + ' em ' + Math.round(Math.min(pPag, pTot - gasto) / 1000) + ' s (conexão ou corpo) — não mostro total parcial como se fosse o período inteiro; tente de novo');
    throw e;
  } finally { clearTimeout(tm); }
}


/* 13/12 (parecer do Codex de 13/12, passo 09 · 6.3) A JANELA DA PREVISÃO DE VENDAS: `baseDias` DATAS, NO DIA DE SÃO PAULO.
   Antes: de = hoje − baseDias e até = hoje, as duas pontas dentro → 31 datas pra uma base de "30 dias" (a média por dia
   dividia 31 dias de venda por 30), e os "últimos 30 dias" da tendência tinham 31 datas contra 30 dos anteriores (a seta
   puxava pra cima). E o "hoje" era o de UTC: das 21h à meia-noite de Brasília, o dia de amanhã. Agora: hoje = o dia de
   São Paulo; a base = hoje e os baseDias − 1 dias antes dele; os últimos 30 = hoje e os 29 antes; os 30 anteriores = os
   30 antes desses. → { hoje, de, corte30, corte60 } (YYYY-MM-DD; corte30 e corte60: o 1º dia de cada janela) */
function diaSPdaPrevisao(ms) { return new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10); }
function diasAntes(dia, n) { return new Date(Date.parse(dia + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10); }
function diasEntre(de, ate) { return Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000); }
function janelaDaPrevisao(agoraMs, baseDias) {
  const hoje = diaSPdaPrevisao(agoraMs);
  return { hoje, de: diasAntes(hoje, baseDias - 1), corte30: diasAntes(hoje, 29), corte60: diasAntes(hoje, 59) };
}
/* o TETO da leitura da previsão (itens vendidos): passou dele, a base encurta — ver a rota */
const TETO_PREVISAO = 120000;

/* ⚠️ 25/08 (Codex #197): estes NÃO podem ficar amarrados aqui. Trocar só o filtro do
   Supabase deixava a GOOD lendo CACHE_DIR, CONFERIDOS_FILE, ehAdmin (GIRABKP_ADMIN) e o
   cliente Bling DA GIRASSOL — ou seja, custo, SKU, admin e pedidos da empresa errada.
   Agora cada um vem do ctx; o fallback abaixo é o módulo local, que mantém a Girassol
   idêntica pra quem chama sem passar nada. */


function rotasHistorico(ctx) {
  /* 14/09 — na lib NÃO existe fallback pro módulo local. Na pasta da Girassol o `|| base.X`
     era rede de segurança pra chamador antigo; aqui ele seria a porta pra uma empresa herdar
     em silêncio o cache, o admin e o cliente Bling de OUTRA — que foi exatamente o bug do
     Codex #197 registrado neste arquivo. Falta de dependência derruba no boot. */
  for (const n of ['empresa', 'modulo', 'validarSessao', 'supaCfg', 'CACHE_DIR', 'CONFERIDOS_FILE',
                   'readJson', 'writeJson', 'ehAdmin', 'blingGet', 'nfDoPedido', 'detalhePedido',
                   'sleep', 'json', 'histCache', 'PAUSA_MS']) {
    if (!ctx || ctx[n] == null) throw new Error('lib/checkout/historico: falta ' + n);
  }
  const { sleep } = ctx;
  /* 14/11: o chat de análise (lib/checkout/chat-analise) pede o `/historico-longo` POR DENTRO — a mesma rota, o mesmo
     cálculo e o mesmo cache que o dashboard usa, pra o número do chat ser o número da tela. A resposta dessa chamada
     interna é capturada aqui (`res._capturaInterna`) em vez de ir pra rede; qualquer outro `res` segue pro `json` da
     empresa, como sempre. */
  const json = (res, code, body) => (res && typeof res._capturaInterna === 'function' ? res._capturaInterna(code, body) : ctx.json(res, code, body));
  const { validarSessao, supaCfg, DEFAULT_ALIQ_BK } = ctx;
  /* 25/08 — parametrizado por empresa. Antes o nome da Girassol estava cravado em 14 pontos
     (6 caminhos de rota + 8 acessos ao Supabase), o que obrigaria a COPIAR estas 796 linhas
     pra ligar o dashboard na GOOD — exatamente o que as libs vêm eliminando.
     Os padrões abaixo mantêm a Girassol byte-a-byte igual pra quem chama sem passar nada. */
  const EMPRESA = String(ctx.empresa);
  /* 15/12 (Codex A097): o extrato do TikTok DESTA empresa (o arquivo que a coleta grava em /data e o completar lê) —
     { order_sn: { tarifa, … } }. Sem arquivo = {} (a regra provisória segue valendo, com o aviso). */
  const _tkExtrato = () => { try { const j = ctx.readJson(path.join(process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + EMPRESA + '.json'), null);
    return (j && j.pedidos && typeof j.pedidos === 'object') ? j.pedidos : {}; } catch (e) { return {}; } };
  const MODULO  = String(ctx.modulo);
  /* dependências DA EMPRESA — ctx manda; sem ctx, cai no módulo local (Girassol) */
  const CACHE_DIR = ctx.CACHE_DIR;
  const CONFERIDOS_FILE = ctx.CONFERIDOS_FILE;
  const readJson = ctx.readJson;
  const writeJson = ctx.writeJson;
  const ehAdmin = ctx.ehAdmin;
  const blingGet = ctx.blingGet;
  const nfDoPedido      = ctx.nfDoPedido;
  const detalhePedido   = ctx.detalhePedido;
  /* 26/08 — a medida do SKU (cache em disco + orçamento de consultas ao Bling) pro frete previsto do Magalu; vem do chamador porque o cliente Bling
     mora lá. Sem ctx, vale o que já está no disco e no banco. */
  const magaluMedidaSku = ctx.magaluMedidaSku || null;
  /* Codex #225 r2 (P1): o completar do frete Magalu virou FÁBRICA, usada pelo /historico-longo
     (linha a linha) e pelo /historico-linhas (pedido agrupado) — os cards e a lista têm que
     mostrar o MESMO número (o padrão do custo manual, de novo). Regras:
     · 25/12/2026: o previsto é a REGRA do Magalu com o preço da venda (lib/checkout/magalu-frete-pacote): 4% abaixo de R$ 79, a tabela
       oficial × o nível do mês dali pra cima; a média do banco (do pacote inteiro) só quando a regra não dá. UM frete por pedido;
     · SKU renomeado resolve pela mesma cadeia do custo manual (_sku-depara.json);
     · memo por SKU + orçamento (8 consultas / 6s) por requisição — o resto entra nas próximas. */
  const _freteMagaluFabrica = () => {
    const banco = (() => { try { return readJson(path.join(CACHE_DIR, '_magalu_frete_sku.json'), {}) || {}; } catch (e) { return {}; } })();
    /* Codex #225 r4: o banco aprende na caixa do PEDIDO ("PM1") e a linha histórica pode vir "pm1"
       — índice UPPER→registro, como o resolver canônico do custo faz com as chaves. */
    const bancoIdx = {};
    for (const kB of Object.keys(banco)) {
      const kU = String(kB).toUpperCase();
      const eB = banco[kB] || {};
      const jB = bancoIdx[kU];
      if (!jB) bancoIdx[kU] = { soma: Number(eB.soma) || 0, n: Number(eB.n) || 0, media: Number(eB.media) || 0, un1: eB.un1 || null };
      else {
        if (eB.un1 && !(jB.un1 && jB.un1.dia >= eB.un1.dia)) jB.un1 = eB.un1;
        /* Codex #226 r4: o gravar usa a chave exata - PM1 e pm1 viram historicos separados. Aqui as
           variantes de caixa se FUNDEM (soma + n, media recalculada) em vez de a 1a descartar a 2a. */
        jB.soma = Math.round((jB.soma + (Number(eB.soma) || 0)) * 100) / 100;
        jB.n = jB.n + (Number(eB.n) || 0);
        jB.media = jB.n > 0 ? Math.round((jB.soma / jB.n) * 100) / 100 : (Number(eB.media) || jB.media || 0);
      }
    }
    const depara = (() => { try { return readJson(path.join(CACHE_DIR, '_sku-depara.json'), {}) || {}; } catch (e) { return {}; } })();
    /* Codex #225 r3: chave do de-para em QUALQUER caixa — o resolver canônico do custo varre as
       chaves normalizando; "Pm1" gravado tem que casar com "pm1" da linha antiga. Índice UPPER→regra. */
    const dpIdx = {};
    for (const kD of Object.keys(depara)) { const kU = String(kD).toUpperCase(); if (dpIdx[kU] === undefined) dpIdx[kU] = depara[kD]; }
    const resolve = (sku) => {
      let a = String(sku || '').trim();
      const vistos = new Set([a.toUpperCase()]);
      for (let i = 0; i < 5; i++) {
        const r = dpIdx[a.toUpperCase()];
        const prox = r && String(r.para || '').trim();
        if (!prox || vistos.has(prox.toUpperCase())) break;
        vistos.add(prox.toUpperCase()); a = prox;
      }
      return a;
    };
    const memo = {};
    const orc = { bling: 0, max: 8, ate: null };   // ate nasce DENTRO do wrapper, na 1ª consulta real (Codex r4 + #226 r2)
    let pendentes = 0;   // SKUs que ficaram SEM tentativa (orçamento/prazo/falha transitória) — resultado é PARCIAL, não cachear
    const _regra = require('./magalu-frete-pacote');
    const _nivel = _regra.nivelDaLoja({ empresa: EMPRESA, CACHE_DIR, readJson, registros: ctx.registrosMagalu });   /* o cofre é lido 1× por requisição, e só se houver Magalu sem frete */
    /* Decisão por PEDIDO, determinística (Codex r4 P1): /historico-longo e /buscar-lucro leem sku.asc e /historico-linhas lê sku.desc — a regra
       soma as linhas, então a ordem não muda o resultado. Quem chama agrupa: UMA chamada por pedido (sem número, cada venda é a sua). itens: [{ sku, qtd, valor (da linha) }], dia: o da venda. */
    /* 26/12: `numero` é o do pedido no Magalu (numero_loja): diz a forma de entrega (lib/magalu-entrega) */
    const porPedido = async (canal, itens, dia, numero) => {
      const ck = String(canal || '').toLowerCase();
      if (ck !== 'magalu') return null;          // só a Magalu tem previsão de frete hoje
      const its = (Array.isArray(itens) ? itens : []).filter(Boolean).map((it) => ({ sku: String(it.sku || '').trim(), qtd: Number(it.qtd), valor: Number(it.valor) }));
      if (!its.some((it) => it.sku)) return null;
      const medidaDe = (s0) => { const m = memo[resolve(s0).toUpperCase()]; return m && m !== '__falha__' ? m : null; };   // Codex #226: memo por caixa normalizada (pm1 e PM1 são o mesmo SKU)
      const o = { dia: String(dia || '').slice(0, 10), itens: its, entrega: _regra.entregaDe(EMPRESA, numero), medidaDe, nivelDoDia: _nivel.nivelDoDia,
        bancoDe: (s0) => bancoIdx[s0.toUpperCase()] || bancoIdx[resolve(s0).toUpperCase()] || null };
      const r1 = _regra.previstoPelaRegra(o);
      if (!r1.ok && magaluMedidaSku) for (const s0 of r1.sem_medida) {
        const s = resolve(s0), sM = s.toUpperCase();
        if (sM in memo) { if (memo[sM] === '__falha__') pendentes++; continue; }   // Codex #226 r3: transitório já visto NESTA requisição não re-tenta, mas segue pendente (o agregado é parcial)
        /* Codex #226 r2: o prazo nasce DENTRO do wrapper, na 1ª ida REAL ao Bling — candidato servido pelo cache de disco não gasta relógio dos que vêm depois. */
        let m; try { m = await magaluMedidaSku(s, orc); } catch (e) { m = '__transitorio__'; }
        if (m === '__orcamento__' || m === '__transitorio__') { pendentes++; if (m === '__transitorio__') memo[sM] = '__falha__'; continue; }
        memo[sM] = m || null;
      }
      const f = r1.ok ? r1 : _regra.mediaSeNaoDer(o);
      if (!f) return null;
      return { fp: f.valor, sku: f.sku };
    };
    return { porPedido, pendentes: () => pendentes };
  };
  /* o ritmo da API é por empresa (cota do Bling é da conta) e não tem fallback: herdar o
     ritmo de outra empresa é o caminho pra estourar a cota dela. */
  const PAUSA_MS        = ctx.PAUSA_MS;
  /* Cada rota pode ser RENOMEADA ou DESLIGADA sozinha, via ctx.rotas.
     Motivo (Codex #197): em good-checkout-offline JÁ EXISTE /historico, e faz outra coisa —
     lista os finalizados do conferidos.json, consumida pelo painel do estoquista em 2 pontos.
     Só trocar o MODULO moveria as 6 rotas juntas e colidiria com ela: ou a nova fica
     inalcançável, ou substitui um endpoint em uso. Agora dá pra passar
     `rotas: { historico: 'historico-vendas' }` pra renomear, ou `historico: false` pra não
     registrar. Sem ctx.rotas, tudo continua como sempre foi. */
  const _rotas = ctx.rotas || {};
  const R = (nome) => {
    const alvo = Object.prototype.hasOwnProperty.call(_rotas, nome) ? _rotas[nome] : nome;
    if (alvo === false || alvo == null) return '\u0000desligada:' + nome;   // nunca casa com um path real
    return '/' + MODULO + '/' + alvo;
  };
  const SUPA_EMP = '?empresa=eq.' + encodeURIComponent(EMPRESA);     // filtro do Supabase
      /* 21/08 — sobreposição do custo MANUAL, atrás do Bling. Codex (P2): eu tinha posto isto só
         no agregado; as LINHAS do Mês/Ano continuavam lendo só o _custos.json, então o card
         mostrava o custo corrigido e a lista logo abaixo marcava o pedido como sem custo. */
      const _comManual = (mapa) => {
        const b = mapa || {};
        /* 21/08 — DE-PARA MANUAL no período longo. O Diego declarou "464 = HC-464-220v"; sem isto
           o custo apareceria em Hoje/7 dias e sumiria no Mês/Ano — o mesmo padrão que ele
           encontrou 3× em 20/08 (links, tarifa do TikTok, frete da Magalu). */
        try {
          const dp = readJson(path.join(CACHE_DIR, '_sku-depara.json'), {}) || {};
          const resolve = (sku) => {
            let a = String(sku || '').trim();
            const vistos = new Set([a.toUpperCase()]);
            for (let i = 0; i < 5; i++) {
              const r = dp[a] || dp[a.toUpperCase()];
              const prox = r && String(r.para || '').trim();
              if (!prox || vistos.has(prox.toUpperCase())) break;
              vistos.add(prox.toUpperCase()); a = prox;
            }
            return a;
          };
          for (const velho of Object.keys(dp)) {
            if (b[velho] && Number(b[velho].custo) > 0) continue;
            const d = resolve(velho);
            const alvo = b[d] || b[Object.keys(b).find(k => String(k).toUpperCase() === String(d).toUpperCase())];
            if (alvo && Number(alvo.custo) > 0) b[velho] = { custo: Number(alvo.custo), depara_de: d };
          }
        } catch (e) {}
        let man = {};
        try { man = readJson(path.join(CACHE_DIR, '_custos-manuais.json'), {}) || {}; } catch (e) { man = {}; }
        const tem = k => { const c = b[k]; return c && Number(c.custo) > 0; };
        for (const K of Object.keys(man)) {
          const v = Number(man[K].custo); if (!(v > 0)) continue;
          const nome = man[K].sku || K;
          if (!tem(K) && !tem(nome)) b[nome] = { custo: v, manual: true };
        }
        return b;
      };
  /* Codex #560 (r3): o histórico guarda o SKU com a grafia da venda (`pm1`) e o de-para, com a
     da chave (`Pm1`); a busca exata deixava a linha "sem custo" mesmo depois do sync.
     Exato primeiro; senão, ignora caixa. */
  /* Codex #560 (r4): o índice em maiúsculas é montado UMA vez por mapa (WeakMap) — varrer
     Object.keys a cada linha (até 60 mil) travaria o event loop. Cada mapa é carregado por
     requisição e não muda depois de lido, então o índice não fica velho. */
  const _idxMaiusc = new WeakMap();
  const _custoDe = (mapa, sku) => {
    const k = String(sku || '').trim();
    if (mapa[k]) return mapa[k];
    let idx = _idxMaiusc.get(mapa);
    if (!idx) {
      idx = new Map();
      for (const x of Object.keys(mapa)) { const X = String(x).toUpperCase(); if (!idx.has(X)) idx.set(X, x); }
      _idxMaiusc.set(mapa, idx);
    }
    const achou = idx.get(k.toUpperCase());
    return achou !== undefined ? mapa[achou] : undefined;
  };
  const _histCacheBruto = ctx.histCache;   // mesma referência do index — NÃO copiar
  /* ⚠️ TODA chave leva a empresa. Sem isso, duas empresas compartilhando o mesmo objeto
     de cache fariam a consulta de uma devolver o resultado JÁ PRONTO da outra por até 30
     min — vazamento de venda entre CNPJs. É o mesmo erro do cache do catálogo em
     lib/custo.js (Codex #197). */
  const _pfx = EMPRESA + '|';
  const _histCache = new Proxy(_histCacheBruto || {}, {
    get:            (o, k) => (typeof k === 'string' ? o[_pfx + k] : o[k]),
    set:            (o, k, v) => { if (typeof k === 'string') o[_pfx + k] = v; else o[k] = v; return true; },
    has:            (o, k) => (typeof k === 'string' ? (_pfx + k) in o : k in o),
    deleteProperty: (o, k) => { if (typeof k === 'string') delete o[_pfx + k]; else delete o[k]; return true; }
  });

  /* 14/11 — CHAT DE ANÁLISE (lib/checkout/chat-analise): criado na 1ª pergunta. Mora aqui porque é desta peça que saem os
     números do dashboard: a consulta do chat É o `/historico-longo` abaixo, chamado por dentro com as credenciais de
     quem perguntou (o cookie / a chave do pedido original) — o chat nunca enxerga mais do que o dono enxerga na tela. */
  let _chatAnalise = null;
  async function _historicoLongoPorDentro(tratador, reqO, urlO, de, ate) {
    const u = new URL('http://interno' + R('historico-longo'));
    u.searchParams.set('de', de); u.searchParams.set('ate', ate); u.searchParams.set('skus', 'todos');
    const kq = urlO && urlO.searchParams && urlO.searchParams.get('k');
    if (kq) u.searchParams.set('k', kq);
    let cap = null;
    await tratador({ method: 'GET', headers: (reqO && reqO.headers) || {}, url: u.pathname + u.search }, { _capturaInterna: (code, body) => { cap = { code, body }; } }, u);
    if (!cap) return { ok: false, erro: 'o histórico não respondeu' };
    if (cap.code !== 200 || !cap.body || cap.body.ok !== true) return { ok: false, erro: (cap.body && (cap.body.erro || cap.body.error)) || ('HTTP ' + cap.code) };
    return cap.body;
  }

  return async function handleHistorico(req, res, urlObj) {
    const { method } = req;
    const p = urlObj.pathname;

    if (p === R('chat-analise')) {
      if (!_chatAnalise) {
        let _nome = EMPRESA;
        try { _nome = require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).obter(EMPRESA).nome || EMPRESA; } catch (e) {}
        _chatAnalise = require('./chat-analise').criar({ empresa: EMPRESA, nomeEmpresa: _nome, caminho: R('chat-analise'),
          json, validarSessao, ehAdmin, lerChaveAdmin, CACHE_DIR, readJson, writeJson,
          /* 14/11 — os "olhos" do chat (lib/checkout/chat-olhos): as peças DESTA empresa. O token do ML e o manifesto da
             fila vêm da fachada de cada uma; sem eles, a consulta correspondente responde "não disponível nesta loja".
             15/11 — e o pedido à Shopee desta empresa (`pedirAoSync`), pra saúde da conta. */
          olhos: { fetch, blingGet, CONFERIDOS_FILE, MANIFEST_FILE: ctx.MANIFEST_FILE || null, garantirTokenML: typeof ctx.garantirTokenML === 'function' ? ctx.garantirTokenML : null,
            pedirAoSync: typeof ctx.pedirAoSync === 'function' ? ctx.pedirAoSync : null },
          consultarHistorico: (reqO, urlO, de, ate) => _historicoLongoPorDentro(handleHistorico, reqO, urlO, de, ate) });
      }
      return _chatAnalise(req, res, urlObj);
    }

    // 🔮 PREVISÃO DE VENDAS POR PRODUTO — usa o histórico do Supabase.
    // Uso: /girassol-backup-offline/previsao-vendas?base=180  (dias de histórico usados como base)
    // Devolve, por SKU: o que vendeu na base, a média por dia, a TENDÊNCIA (últimos 30d x 30d
    // anteriores) e a projeção pra 7 / 30 / 90 / 180 / 365 dias.
    if (method === 'GET' && p === R('previsao-vendas')) {
      const kP = lerChaveAdmin(req, urlObj);
      const sessP = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kP === process.env.ADMIN_KEY) || (sessP && ehAdmin(sessP)))) { json(res, 404, { error: 'not found' }); return true; }
      const baseDias = Math.min(730, Math.max(30, parseInt((urlObj.searchParams && urlObj.searchParams.get('base')) || '180', 10) || 180));
      /* 13/12 (passo 09 · 6.3): a janela tem baseDias datas, no dia de São Paulo — `janelaDaPrevisao`, no alto */
      const janP = janelaDaPrevisao(Date.now(), baseDias);
      const dePV = janP.de, atePV = janP.hoje;
      const ck = 'prev|' + baseDias + '|' + atePV;
      // ?fresh=1 ignora o cache de 30 min — útil logo depois de um custo-sync
      const _frH = (urlObj.searchParams && urlObj.searchParams.get('fresh')) === '1';
      if (!_frH && _histCache[ck] && (Date.now() - _histCache[ck].ts) < 1800000) { json(res, 200, Object.assign({ cache: true }, _histCache[ck].dados)); return true; }
      const { url: uP, key: kkP } = supaCfg(EMPRESA);
      if (!uP || !kkP) { json(res, 500, { ok: false, erro: 'Supabase não configurado' }); return true; }
      const HP = { apikey: kkP, Authorization: 'Bearer ' + kkP };
      const corte30 = janP.corte30, corte60 = janP.corte60;
      const porSku = {};
      let diasComVenda = new Set(), offP = 0, linhasLidas = 0, chegouAoFim = false, ultimoDiaInteiro = false, diaExcluido = null;
      /* 13/12 (passo 09 · 6.3) O TETO: antes, passando de 120.000 itens a leitura parava e a resposta saía ok com o total
         CORTADO — e, lida do dia mais velho pro mais novo, o que ficava de fora eram os dias MAIS NOVOS (os últimos 30 da
         tendência e do ritmo recente). Agora a leitura vem do dia mais novo pro mais velho e cada dia só entra na conta
         quando acaba (`doDia`); batendo no teto, o dia mais velho lido — que pode ter vindo pela metade — sai, e a base
         passa a ser os dias lidos inteiros: os números são os certos dessa base mais curta, e a resposta diz que ela
         encurtou (`truncado`, `base_pedida`, `base_dias`, `de`). */
      let doDia = null;   /* { dia, linhas } — o dia sendo lido */
      const somarLinha = (l) => {
        const sk = l.sku || '(sem sku)';
        if (!porSku[sk]) porSku[sk] = { sku: sk, desc: l.descricao || '', un: 0, fat: 0, mar: 0, un30: 0, un3060: 0, dias: new Set() };
        const o = porSku[sk], q = Number(l.quantidade) || 0, d = String(l.data_venda || '').slice(0, 10);
        o.un += q; o.fat += Number(l.valor_produto) || 0; o.mar += Number(l.margem) || 0;
        if (d >= corte30) o.un30 += q; else if (d >= corte60) o.un3060 += q;
        if (d) { o.dias.add(d); diasComVenda.add(d); }
        linhasLidas++;
      };
      const _t0Prev = Date.now();   /* 15/11 (Codex P2-4) */
      const paginaPrev = (lim, off) => _paginaComPrazo(fetch, uP.replace(/\/+$/, '') + '/rest/v1/vendas_historico' + SUPA_EMP + '&data_venda=gte.' + dePV + '&data_venda=lte.' + atePV +
        '&select=sku,descricao,quantidade,valor_produto,margem,data_venda&order=data_venda.desc,numero_pedido.desc,sku.desc&limit=' + lim + '&offset=' + off, { headers: HP }, off, lim, _t0Prev);
      try {
        while (offP < TETO_PREVISAO) {
          const ln = await paginaPrev(1000, offP);
          for (const l of ln) {
            const d = String(l.data_venda || '').slice(0, 10);
            if (!doDia || doDia.dia !== d) { if (doDia) doDia.linhas.forEach(somarLinha); doDia = { dia: d, linhas: [] }; }
            doDia.linhas.push(l);
          }
          if (ln.length < 1000) { chegouAoFim = true; break; }
          offP += 1000;
        }
        /* parou NO teto com a última página cheia: uma linha a mais diz se sobrou alguma — e de que dia. Nenhuma: o período tinha
           exatamente o teto de itens e foi lido inteiro (Codex #1295: o último dia, inteiro, saía da conta e a base de 30 virava
           "não se sabe"). De OUTRO dia: o teto caiu na virada do dia, e o último dia lido está inteiro (entra) */
        if (!chegouAoFim) {
          const mais = await paginaPrev(1, offP);
          if (!mais.length) chegouAoFim = true;
          else { diaExcluido = String(mais[0].data_venda || '').slice(0, 10); if (doDia && diaExcluido !== doDia.dia) ultimoDiaInteiro = true; }
        }
      } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
      /* chegou ao fim: o último dia lido entra; parou no teto: ele sai se veio pela metade, e a base é a dos dias inteiros */
      const truncado = !chegouAoFim, entraUltimo = !truncado || ultimoDiaInteiro;
      if (doDia && entraUltimo) doDia.linhas.forEach(somarLinha);
      /* 14/12 (revisão do Codex de 14/12, R16: "um dia inteiro sem venda desaparece na fronteira do teto") na leitura do mais novo pro
         mais velho, a 1ª linha que ficou de fora (`diaExcluido`) prova TODAS as datas depois dela — as vazias também: o dia sem venda
         entre ela e o último lido inteiro é da base (antes, a base começava no último dia COM venda: 59 datas no lugar de 60, outra
         média, e até a recusa com 29 + 1 vazia). Começa no dia seguinte ao dela, nunca antes do período pedido; o dia cortado fica fora */
      const seguinteAoExcluido = /^\d{4}-\d{2}-\d{2}$/.test(String(diaExcluido || '')) ? diasAntes(diaExcluido, -1) : null;
      const inicioProvado = truncado && seguinteAoExcluido ? (seguinteAoExcluido > dePV ? seguinteAoExcluido : dePV) : null;
      const deUsado = !truncado ? dePV : inicioProvado || (doDia ? (ultimoDiaInteiro ? doDia.dia : diasAntes(doDia.dia, -1)) : atePV);
      const baseUsada = truncado ? diasEntre(deUsado, atePV) + 1 : baseDias;
      if (truncado && baseUsada < 30) {
        json(res, 200, { ok: false, erro: 'a base de ' + baseDias + ' dias passou de ' + TETO_PREVISAO.toLocaleString('pt-BR') + ' itens vendidos antes de completar 30 dias inteiros — a previsão precisa de pelo menos 30; não mostro número de uma base cortada' });
        return true;
      }
      const lista = Object.values(porSku).map(o => {
        const mediaDia = o.un / baseUsada;
        // tendência: últimos 30 dias contra os 30 anteriores — 13/12 (6.3): só com 60 dias de base (com menos, os 30
        // anteriores não estão na base: a conta dava +100% ou 0% pra todo produto, e ia pra planilha)
        const temAnteriores = baseUsada >= 60;
        /* 14/12 (revisão do Codex de 14/12, R17: "cinco vendas contra zero viram +100%") crescimento sobre ZERO não tem
           porcentagem: vendeu nos últimos 30 e nada nos 30 anteriores é "sem base anterior" (`sem_base_anterior`), não +100%.
           Só a exibição — a projeção não usa a tendência (o peso desse caso nela é decisão à parte) */
        const semBaseAnterior = temAnteriores && !(o.un3060 > 0) && o.un30 > 0;
        const tend = !temAnteriores || semBaseAnterior ? null : o.un3060 > 0 ? ((o.un30 - o.un3060) / o.un3060) : 0;
        // ── 09/08: o PESO DO RECENTE AGORA CAI CONFORME O HORIZONTE CRESCE ────────
        // Antes era 70% recente + 30% média geral em TODOS os prazos. Num produto que
        // acelerou (o KP16 vendeu 726 no último mês contra 432 no anterior), isso
        // esticava o mês quente por um ano inteiro: 8,7/dia de média virava 19,5/dia
        // na projeção, e o ano dava 7.135 un. contra 1.564 vendidas em 6 meses.
        // O Diego estranhou com razão. A correção é estatística, não de gosto: o ritmo
        // recente prevê BEM o curto prazo e MAL o longo. Então quanto mais longe o
        // horizonte, mais a média longa manda.
        const mediaRec = o.un30 / 30;
        const pesoRec = d => (d <= 7 ? 0.70 : d <= 30 ? 0.55 : d <= 90 ? 0.40 : d <= 180 ? 0.30 : 0.20);
        const pr = d => {
          if (!(o.un30 > 0)) return Math.round(mediaDia * d);
          const w = pesoRec(d);
          // (tinha posto um teto em `mediaRec` aqui e TIREI: a mistura já fica sempre
          //  entre as duas médias, então o teto nunca pegava no produto SUBINDO — e no
          //  produto CAINDO ele jogava a projeção pro ritmo recente, subestimando de
          //  propósito o que não devia. Previsão é previsão; quem tem que ser
          //  conservador é o plano de compra, e lá o teto continua, de caso pensado.)
          return Math.round((mediaRec * w + mediaDia * (1 - w)) * d);
        };
        const base = (o.un30 > 0 ? (mediaRec * 0.30 + mediaDia * 0.70) : mediaDia);   // referência de 180d, só p/ exibir
        return {
          sku: o.sku, desc: o.desc, un: o.un, fat: Math.round(o.fat * 100) / 100,
          margem: Math.round(o.mar * 100) / 100,
          dias_com_venda: o.dias.size,
          media_dia: Math.round(mediaDia * 1000) / 1000,
          un30: o.un30, un_30_60: temAnteriores ? o.un3060 : null,
          tendencia: tend == null ? null : Math.round(tend * 100), sem_base_anterior: semBaseAnterior,
          p7: pr(7), p30: pr(30), p90: pr(90), p180: pr(180), p365: pr(365)
        };
      /* 13/12 (passo 09 · 6.3): sem o corte de 400 — ele vinha ANTES da busca da tela, e o SKU de fora "não batia com o
         filtro" tendo venda; a tela mostra os primeiros e a busca, a ordem e a planilha alcançam todos */
      }).filter(x => x.un > 0).sort((a, b) => b.p365 - a.p365);
      const dados = { ok: true, base_dias: baseUsada, base_pedida: baseDias, truncado, teto_linhas: TETO_PREVISAO, de: deUsado, ate: atePV, linhas: linhasLidas,
                      dias_com_venda: diasComVenda.size, skus: lista.length, produtos: lista };
      _histCache[ck] = { ts: Date.now(), dados };
      json(res, 200, dados);
      return true;
    }

    // LISTA do histórico, paginada por PEDIDO (o banco guarda 1 linha por ITEM, então agrupa antes).
    // Uso: /girassol-backup-offline/historico-linhas?de=&ate=&off=0&lim=100
    if (method === 'GET' && p === R('historico-linhas')) {
      const kR = lerChaveAdmin(req, urlObj);
      const sessR = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kR === process.env.ADMIN_KEY) || (sessR && ehAdmin(sessR)))) { json(res, 404, { error: 'not found' }); return true; }
      const deR = String((urlObj.searchParams && urlObj.searchParams.get('de')) || '').slice(0, 10);
      const ateR = String((urlObj.searchParams && urlObj.searchParams.get('ate')) || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deR) || !/^\d{4}-\d{2}-\d{2}$/.test(ateR)) { json(res, 400, { ok: false, erro: 'passe &de=&ate=' }); return true; }
      const lim = Math.min(200, Math.max(10, parseInt((urlObj.searchParams && urlObj.searchParams.get('lim')) || '100', 10) || 100));
      const pagina = Math.max(1, parseInt((urlObj.searchParams && urlObj.searchParams.get('pagina')) || '1', 10) || 1);
      const { url: uR, key: kkR } = supaCfg(EMPRESA);
      if (!uR || !kkR) { json(res, 500, { ok: false, erro: 'Supabase não configurado' }); return true; }
      const HH = { apikey: kkR, Authorization: 'Bearer ' + kkR };
      const BASE = uR.replace(/\/+$/, '') + '/rest/v1/vendas_historico' + SUPA_EMP + '&data_venda=gte.' + deR + '&data_venda=lte.' + ateR;
      // ÍNDICE DE PEDIDOS do período (só o número — leve) pra saber onde cada página começa.
      // Cacheado 10 min: permite pular direto pra qualquer página, sem varrer o banco de novo.
      // 01/08 — FILTRO DE CANAL NO SERVIDOR. Antes a lista do Mês/Ano IGNORAVA o canal escolhido:
      // os cards filtravam, a lista mostrava todos, e o contador vinha de um terceiro lugar (o cache
      // local de ~6 dias). Três fontes discordando — dropdown 762, card 876, lista sem filtro.
      const canalR = String((urlObj.searchParams && urlObj.searchParams.get('canal')) || '').trim().toLowerCase();
      const filtroCanal = /^[a-z0-9_]{1,20}$/.test(canalR) ? canalR : '';
      const qCanal = filtroCanal ? ('&canal=eq.' + encodeURIComponent(filtroCanal)) : '';
      // 18/08 — BUSCA POR TEXTO NO SERVIDOR (mesmo buraco que o card 🔍 tinha, um andar acima):
      // no período longo a LISTA vem paginada daqui, e o campo 🔎 da Análise só filtrava a memória
      // do navegador — digitar o nº de um pedido de julho não filtrava NADA, e a tela ainda dizia
      // que a busca filtrava a lista. Agora o termo chega aqui e vale pro período inteiro.
      // Mesmas regras da rota /buscar-lucro: termo INTEIRO entre aspas do PostgREST (pontuação
      // preservada), coringa escapado, corte por CARACTERE e as três classes (nº exato, pedaço de
      // identificador, SKU/descrição) — o exato entra primeiro.
      const qTxt = Array.from(String((urlObj.searchParams && urlObj.searchParams.get('q')) || '').trim())
                   .slice(0, 60).join('').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      const usaQ = qTxt.length >= 2;
      const citaR = v => '"' + String(v).replace(/([\\"])/g, '\\$1') + '"';
      const ck = 'idx|' + deR + '|' + ateR + '|' + (filtroCanal || 'todos') + (usaQ ? ('|q:' + qTxt.toLowerCase()) : '');
      let idx = (_histCache[ck] && (Date.now() - _histCache[ck].ts) < 600000) ? _histCache[ck].dados : null;
      if (!idx && usaQ) {
        // ÍNDICE FILTRADO: descobre os pedidos que casam e ordena por data (mais novos em cima),
        // como o resto da lista. Cada classe traz no máx. 1.000 linhas; o teto de 3.000 pedidos
        // evita varrer o ano inteiro por um termo genérico.
        const eqR = encodeURIComponent(citaR(qTxt));
        const likeR = encodeURIComponent(citaR('*' + qTxt.replace(/([\\%_*])/g, '\\$1') + '*'));
        const puxaAlvos = async filtro => {
          const out = [];
          /* 14/10 (6.2): classe que falha nao pode virar "nada encontrado" — lanca, e a busca responde ok:false */
          const rA = await fetch(BASE + qCanal + filtro + '&select=numero_pedido,data_venda&order=data_venda.desc,numero_pedido.desc&limit=1000', { headers: HH });
          const ln = await _paginaOuFalha(rA, 0);
          for (const l of ln) {
            if (l && l.numero_pedido != null) out.push({ n: String(l.numero_pedido), d: String(l.data_venda || '') });
          }
          return out;
        };
        const achados = new Map();   // numero → data mais recente
        const junta = arr => { for (const a of arr) { const at = achados.get(a.n); if (!at || a.d > at) achados.set(a.n, a.d); } };
        try {
          junta(await puxaAlvos('&or=(numero_pedido.eq.' + eqR + ',numero_loja.eq.' + eqR + ')'));
          junta(await puxaAlvos('&or=(numero_pedido.ilike.' + likeR + ',numero_loja.ilike.' + likeR + ')'));
          junta(await puxaAlvos('&or=(sku.ilike.' + likeR + ',descricao.ilike.' + likeR + ')'));
        } catch (e) { json(res, 502, { ok: false, erro: String(e.message || e) }); return true; }
        idx = Array.from(achados.entries()).map(([n, d]) => ({ n, d, c: 0 }))
              .sort((a, b) => (b.d.localeCompare(a.d)) || (b.n.localeCompare(a.n)))
              .slice(0, 3000);
        _histCache[ck] = { ts: Date.now(), dados: idx };
      }
      if (!idx) {
        idx = [];
        try {
          let o2 = 0;
          while (o2 < 80000) {
          // 01/08: FALTAVA O DESEMPATE POR SKU aqui. Pedido com vários itens tem várias linhas com
          // a MESMA (data, número) — sem um terceiro critério a ordem varia entre as páginas e linhas
          // são puladas. Era por isso que a lista dizia 3.541 e os cards 3.669 no mesmo julho.
            const ri = await fetch(BASE + qCanal + '&select=numero_pedido&order=data_venda.desc,numero_pedido.desc,sku.desc&limit=1000&offset=' + o2, { headers: HH });
            const ln = await _paginaOuFalha(ri, o2);
            if (!ln.length) break;
            for (const l of ln) {
              const k = String(l.numero_pedido || '(sem número)');
              if (idx.length && idx[idx.length - 1].n === k) idx[idx.length - 1].c++;
              else idx.push({ n: k, c: 1 });
            }
            if (ln.length < 1000) break;
            o2 += 1000;
          }
        } catch (e) { json(res, 502, { ok: false, erro: String(e.message || e) }); return true; }   /* 14/10 (6.2): indice parcial NAO vai pro cache */
        _histCache[ck] = { ts: Date.now(), dados: idx };
      }
      const totalPedidos = idx.length, totalPaginas = Math.max(1, Math.ceil(totalPedidos / lim));
      const pg = Math.min(pagina, totalPaginas);
      const iniPed = (pg - 1) * lim, fimPed = Math.min(totalPedidos, iniPed + lim);
      let off = 0; for (let i = 0; i < iniPed; i++) off += idx[i].c;
      let qtdItens = 0; for (let i = iniPed; i < fimPed; i++) qtdItens += idx[i].c;
      const campos = 'numero_pedido,numero_loja,canal,data_venda,sku,descricao,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,uf,comissao_fonte,frete_fonte'   // 17/08: uf entra pro card Vendas por Estado;
      let linhas = [];
      try {
        // Com termo o índice não conta linhas por pedido (o offset por linha não se aplica):
        // a página é a FATIA de pedidos e as linhas vêm por numero_pedido=in.(…) — assim o pedido
        // multi-item vem INTEIRO, e não só as linhas que casaram com o termo.
        const alvosPg = usaQ ? idx.slice(iniPed, fimPed).map(x => x.n) : null;
        const url = usaQ
          ? (alvosPg.length
              ? BASE + qCanal + '&numero_pedido=in.(' + alvosPg.map(encodeURIComponent).join(',') + ')&select=' + campos + '&order=data_venda.desc,numero_pedido.desc,sku.desc&limit=4000'
              : null)
          : BASE + qCanal + '&select=' + campos + '&order=data_venda.desc,numero_pedido.desc,sku.desc&limit=' + Math.max(1, qtdItens) + '&offset=' + off;
        if (url) {
          const rq = await fetch(url, { headers: HH });
          linhas = await _paginaOuFalha(rq, usaQ ? 0 : off, usaQ ? 4000 : Math.max(1, qtdItens));
        }
      } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
      const _ccR = _comManual(readJson(path.join(CACHE_DIR, '_custos.json'), {}));
      // 01/08: mesmo recálculo do imposto na lista de vendas do período longo
      const _cfgR = readJson(path.join(CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
      /* 19/12 — o pedido do MadeiraMadeira sem comissão gravada ganha a da tabela por grupo ANTES de somar (lib/checkout/
         madeira-comissao): a lista mostra a mesma margem que o card do período e que os dias recentes. A página traz pedidos inteiros. */
      linhas = _madeira.completarLinhas(linhas, _cfgR).linhas;
      const _aliqR = mes => { const a = _cfgR.aliquotas && _cfgR.aliquotas[mes];
        /* 19/08: mês salvo como 0% era campo em BRANCO gravado por engano — zero não é
           alíquota, cai no padrão. */
        if (a != null && isFinite(Number(a)) && Number(a) > 0) return Number(a);
        return (DEFAULT_ALIQ_BK && DEFAULT_ALIQ_BK[mes] != null) ? Number(DEFAULT_ALIQ_BK[mes]) : null; };
      /* 01/01/2027: no Lucro Presumido o imposto é o da VENDA, pelo estado do cliente (./imposto-da-venda); null = fica o gravado */
      const _impR = require('./imposto-da-venda').criar(CACHE_DIR), _pctR = (l) => { const d = String(l.data_venda || '').slice(0, 10), i = _impR.da(d, l.uf); return i ? i.pct : _aliqR(d.slice(0, 7)); };
      const _cuR = sk => { const c = _custoDe(_ccR, sk); return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
      const _freteReal = new Set();
      const ordem = [], mapa = {}, _vpMg = {}, _tkLsL = {};   // _vpMg: valor_produto das linhas COM margem, por pedido (Codex #226: prorrata da margem parcial)
      for (const l of linhas) {
        const k = String(l.numero_pedido || '(sem número)');
        if (!mapa[k]) { mapa[k] = { numero: k, numero_loja: l.numero_loja || null, canal: l.canal || 'outro', data: l.data_venda, itens: [], un: 0, vprod: 0, vnota: 0, custo: 0, semCusto: 0, comissao: 0, frete: 0, imposto: 0, margem: 0, margem_incompleta: false, financeiro: _fonteFin.REAL }; ordem.push(k); }
        const o = mapa[k], q = Number(l.quantidade) || 0;
        o.financeiro = _fonteFin.pior(o.financeiro, _fonteFin.pior(l.comissao_fonte, l.frete_fonte));   /* 16/11 (P1-4): a PIOR fonte das linhas do pedido (real | estimado | ausente) */
        /* 15/09 — a `descricao` era PEDIDA ao banco (está em `campos`) e jogada fora aqui: o
           item ia só com sku e qtd, e o front lê `i.descricao` pra mostrar o nome. Resultado:
           no período longo (mês anterior, 30 dias, ano) o dashboard mostrava só o código do
           produto, enquanto hoje/ontem/7 dias — que vêm do cache, não do banco — mostravam o
           nome. A rota irmã `historico-longo` já montava certo (linha ~1008); esta não.
           Buscar o dado e descartar é o pior dos dois mundos: paga a consulta e não entrega. */
        o.itens.push({ sku: l.sku || '', descricao: l.descricao || '', qtd: q, valor: Number(l.valor_produto) || 0 });
        if (l.frete_fonte === 'real' && l.frete_vendedor != null) _freteReal.add(k);   /* 25/12: zero confirmado não ganha previsão */
        o.un += q; o.vprod += Number(l.valor_produto) || 0; o.vnota += Number(l.valor_nota) || 0;
        // 28/07: mesmo reparo do agregado — custo cadastrado depois do backfill entra na leitura
        { const _ig = Number(l.imposto) || 0, _vn = Number(l.valor_nota) || 0;
          const _aq = _pctR(l);
          if (_aq != null && _vn > 0) { const _nv = Math.round(_vn * _aq / 100 * 100) / 100;
            if (Math.abs(_nv - _ig) > 0.005) { o.imposto += (_nv - _ig); } } }   // Codex #564: o ajuste da margem saiu daqui — linha de margem nula não tem margem pra ajustar, e o desconto abaixo vale só pra quem tem
        if (l.custo != null) o.custo += Number(l.custo);
        else { const cxR = _cuR(l.sku); if (cxR != null) o.custo += cxR * q; else o.semCusto += q; }
        o.comissao += Number(l.comissao) || 0; o.frete += Number(l.frete_vendedor) || 0;
        o.imposto += Number(l.imposto) || 0;
        /* Codex #564 (P1): a lista reconstrói a margem nula como o agregado (`historico-longo`) —
           senão o card de Lucro Bruto soma o lucro recuperado e a tabela do mesmo período mostra
           R$ 0 no pedido. Mesma regra: base `valor_produto`, imposto CONHECIDO (> 0), custo em
           mãos (gravado ou do _custos.json) e todas as parcelas finitas. */
        let _mgL = (l.margem == null ? null : Number(l.margem)), _mgPend = null;
        const _imG = Number(l.imposto) || 0, _vnL = Number(l.valor_nota) || 0;
        let _imL = _imG;   // imposto efetivo (recalculado pela alíquota atual, como o agregado)
        { const _aqL = _pctR(l);
          if (_aqL != null && _vnL > 0) { const _nvL = Math.round(_vnL * _aqL / 100 * 100) / 100; if (Math.abs(_nvL - _imG) > 0.005) _imL = _nvL; } }
        const _cuX = _cuR(l.sku);
        if (_mgL != null) {
          _mgL -= (_imL - _imG);   // imposto recalculado: a margem gravada acompanha
          if (l.custo == null && _cuX != null) _mgL -= _cuX * q;   // margem gravada sem custo: desconta o reposto (como o longo)
        } else {
          const _vpL = Number(l.valor_produto) || 0;
          const _cuLn = l.custo != null ? Number(l.custo) : (_cuX != null ? _cuX * q : null);
          const _coL = _despesaConhecida(l.comissao), _frL = _despesaConhecida(l.frete_vendedor);   /* 14/10 (6.4): ausente != zero */
          if (_cuLn != null && Number.isFinite(_cuLn) && _vpL > 0 && _imL > 0 && _coL != null && _frL != null)
            _mgL = Math.round((_vpL - _imL - _coL - _frL - _cuLn) * 100) / 100;
          else if (_cuLn != null && Number.isFinite(_cuLn) && _vpL > 0 && _imL > 0 && _coL != null && _frL == null &&
                   String(l.canal || '').toLowerCase() === 'magalu') {
            /* Codex #689: Magalu sem frete gravado — a margem ENTRA sem o frete e o previsto (abaixo) a reduz;
               se o previsto não vier, ela é retirada e o pedido fica incompleto */
            _mgPend = Math.round((_vpL - _imL - _coL - _cuLn) * 100) / 100; _mgL = _mgPend;
            o.pendMg = (o.pendMg || 0) + _mgPend;
          }
        }
        if (_mgL != null) { o.margem += _mgL; _vpMg[k] = (_vpMg[k] || 0) + (Number(l.valor_produto) || 0); }
        else o.margem_incompleta = true;   /* Codex #689: linha sem margem — o total do pedido não é o pedido inteiro */
        (_tkLsL[k] = _tkLsL[k] || []).push({ vp: Number(l.valor_produto) || 0, co: Number(l.comissao) || 0, temMg: _mgL != null });   /* Codex #1346: a linha, pra tarifa do TikTok */
      }
      /* Codex #225 r2 (P1): a LISTA tem que mostrar o mesmo frete que o agregado completa — senão
         o card diz uma margem e as linhas outra. Pedido agrupado (a página traz pedidos inteiros,
         pelo índice): a 1ª linha que resolver leva o frete; entra no frete e SAI da margem, como lá. */
      const _freteMgL = _freteMagaluFabrica();
      for (const kF of ordem) {
        const oF = mapa[kF];
        /* Codex #689: margem que entrou SEM o frete só vale se o previsto resolver; senão sai e o pedido fica incompleto */
        const _soltaPend = () => { if (oF.pendMg) { oF.margem -= oF.pendMg; oF.margem_incompleta = true; oF.pendMg = 0; } };
        if (String(oF.canal || '').toLowerCase() !== 'magalu' || oF.frete > 0 || _freteReal.has(kF)) { _soltaPend(); continue; }
        if (kF === '(sem número)') { _soltaPend(); continue; }   // Codex #226 r3: o agrupamento funde as vendas sem número — estimar UM pacote pro agregado seria errado em qualquer valor
        const rF = await _freteMgL.porPedido(oF.canal, oF.itens, oF.data, oF.numero_loja);   // Codex r4: mesma decisão determinística das outras rotas
        if (!rF) _soltaPend();
        if (rF) {
          oF.frete += rF.fp;
          /* Codex #226: margem PARCIAL — desconta só a FRAÇÃO das linhas com margem (fp × vpMg/vpTot),
             a mesma régua do longo, que desconta o quinhão por valor de cada linha com margem.
             Pedido sem margem nenhuma continua intacto (fração 0). */
          const _vm = _vpMg[kF] || 0;
          const _fra = oF.vprod > 0 ? rF.fp * Math.min(1, _vm / oF.vprod) : (_vm > 0 ? rF.fp : 0);
          if (_fra > 0) oF.margem -= _fra;
        }
      }
      /* 15/12 (Codex A097): a tarifa do TikTok pela MESMA decisão do agregado (_tkTarifaPedido) — o pedido da lista mostrava
         a margem com a tarifa gravada enquanto o card do período já tinha aplicado a regra (38 aqui, 32 lá) */
      { const _tkExtL = ordem.some(k => String(mapa[k].canal || '').toLowerCase() === 'tiktok') ? _tkExtrato() : {};
        for (const kT of ordem) {
          const oT = mapa[kT];
          if (kT === '(sem número)') continue;   // o agrupamento funde as vendas sem número: não é UM pedido
          const aj = _tkTarifaPedido({ canal: oT.canal, data: oT.data, loja: oT.numero_loja, vp: oT.vprod, vn: oT.vnota, q: oT.un, co: oT.comissao }, _tkExtL);
          if (!aj) continue;
          oT.comissao += aj.dif;
          const _lsT = _tkLsL[kT] || [], _mudT = _tkPartes(aj.alvo, _lsT);   /* Codex #1346: a mudança de cada linha; a margem, só nas que têm */
          _lsT.forEach((x, i) => { if (x.temMg) oT.margem -= _mudT[i]; });
          oT.tarifa_tiktok = aj.origem;   /* 'estimada' = a regra provisória (o extrato ainda não chegou); 'extrato' = a do extrato */
          /* Codex #1346: a tela marca o pedido pelo `financeiro` (o ~ e o aviso) — a tarifa estimada o rebaixa */
          if (aj.origem === 'estimada') oT.financeiro = _fonteFin.pior(oT.financeiro, _fonteFin.ESTIMADO);
        } }
      const pedidos = ordem.map(k => {
        const o = mapa[k]; delete o.pendMg;
        ['vprod','vnota','custo','comissao','frete','imposto','margem'].forEach(c => { o[c] = Math.round(o[c] * 100) / 100; });
        return o;
      });
      json(res, 200, { ok: true, pedidos, pagina: pg, total_paginas: totalPaginas, total_pedidos: totalPedidos, por_pagina: lim, q: (usaQ ? qTxt : null), filtrado: usaQ });
      return true;
    }

    // HISTÓRICO LONGO (Supabase): períodos que não cabem na janela local (Ano, 6 meses...).
    // Agrega no servidor e devolve pronto — o navegador não aguenta 23 mil linhas.
    // Uso: /girassol-backup-offline/historico-longo?de=YYYY-MM-DD&ate=YYYY-MM-DD
    if (method === 'GET' && p === R('historico-longo')) {
      const kL = lerChaveAdmin(req, urlObj);
      const sessL = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kL === process.env.ADMIN_KEY) || (sessL && ehAdmin(sessL)))) { json(res, 404, { error: 'not found' }); return true; }
      const deL = String((urlObj.searchParams && urlObj.searchParams.get('de')) || '').slice(0, 10);
      const ateL = String((urlObj.searchParams && urlObj.searchParams.get('ate')) || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deL) || !/^\d{4}-\d{2}-\d{2}$/.test(ateL)) { json(res, 400, { ok: false, erro: 'passe &de=&ate=' }); return true; }
      /* 14/11: `&skus=todos` devolve a lista de itens INTEIRA (o padrão leva o topo de cada ordem, que é o que a tabela
         mostra). É o que o chat de análise pede: pra comparar dois períodos item a item, "fora da lista" não pode se
         confundir com "não vendeu". Cache separado — a resposta do dashboard não muda de tamanho. */
      const _skusTodos = (urlObj.searchParams && urlObj.searchParams.get('skus')) === 'todos';
      /* 31/12: `&devolvidas=dentro` — o DRE (e quem lê junto dele) soma também as vendas devolvidas que saíram do dashboard (lib/shopee-vendas-desfeitas):
         lá elas descontam no mês da NF de devolução. A resposta diz quanto é delas (`devolvidas_dentro`). O dashboard nunca pede: sem o parâmetro, elas não entram */
      const _comDev = (urlObj.searchParams && urlObj.searchParams.get('devolvidas')) === 'dentro', _desf = require('../vendas-fora-da-conta');
      const _impL = require('./imposto-da-venda').criar(CACHE_DIR);   /* 01/01/2027: mudou a configuração do DRE no Presumido, o agregado guardado não serve mais (`marca`) */
      const cacheKey = deL + '|' + ateL + (_skusTodos ? '|skus-todos' : '') + (_comDev ? '|com-devolvidas' : '') + (_impL.marca && '|' + _impL.marca), SUPA_EMP_L = _comDev ? '?empresa=' + _desf.comDevolvidas(EMPRESA) : SUPA_EMP;
      // 17/08 — o cache de 10 min escondia o resultado do backfill que acabou de rodar: a
      // conferência da UF voltava o retorno ANTIGO (ufs vazio) e parecia que o conserto não
      // tinha funcionado. `&fresh=1` ignora o cache — o mesmo parâmetro que a rota de previsão
      // já tinha. Sem ele nada muda (o cache continua valendo pro dashboard).
      const _freshL = (urlObj.searchParams && urlObj.searchParams.get('fresh')) === '1';
      /* 14/11: a consulta que vem do chat de análise (por dentro) é SÓ LEITURA — não dispara a busca de custo no Bling
         (`aoPublicarSkusSemCusto`). Abrir um período no dashboard continua disparando, como sempre; o chat pode pedir
         vários períodos numa pergunta só, em horário de galpão, e a cota do Bling é da operação. */
      /* 15/11: a lista INTEIRA (`&skus=todos`) também é só leitura, venha de onde vier — hoje quem a pede de fora é a busca do
         TOP Produtos, e o período que ela busca JÁ foi aberto pelo dashboard (foi essa abertura que disparou o custo). */
      /* 17/11: `&so_leitura=1` — quem PEDE só leitura: o card "Faturado no Ano" do dashboard, que busca o ano inteiro a cada
         abertura do painel (o período "Ano" aberto à mão continua disparando). Mesmo agregado, mesmo cache do período. */
      const _soLeituraPedida = (urlObj.searchParams && urlObj.searchParams.get('so_leitura')) === '1';
      const _soLeitura = !!(res && typeof res._capturaInterna === 'function') || _skusTodos || _soLeituraPedida;
      /* Codex #936 (P2): a leitura SÓ LEITURA que monta o agregado não pode guardá-lo na MESMA entrada do cache que a abertura
         do período usa — a abertura (dentro de 10 min) voltava do cache sem chegar à busca de custo dos SKUs sem custo (o
         card do ano, ao abrir o painel, calava o custo do período "Ano"). A só leitura guarda na entrada DELA (`|leitura`)
         e lê a de sempre quando ela existe — ler não dispara nada, então aproveitar o agregado da abertura não cala
         ninguém. A lista inteira (`&skus=todos`, que é o que o chat de análise pede) já tinha a entrada dela. */
      const _chaveGravar = (_soLeitura && !_skusTodos) ? (cacheKey + '|leitura') : cacheKey;
      const _vale = (k) => !!(_histCache[k] && (Date.now() - _histCache[k].ts) < 600000);
      const _chaveLida = _vale(cacheKey) ? cacheKey : ((_chaveGravar !== cacheKey && _vale(_chaveGravar)) ? _chaveGravar : null);
      if (!_freshL && _chaveLida) { json(res, 200, Object.assign({ cache: true }, _histCache[_chaveLida].dados)); return true; }
      /* 12/11 (caso real, AMB: custo lançado, vendas recalculadas e o dashboard com os números antigos): o agregado montado
         ENQUANTO o custo é reaplicado pode misturar custo velho e novo. A reaplicação marca a hora no próprio cache
         (`__custoMexeuEm`, lib/vendas-ops); se ela mexeu depois que esta leitura começou, a resposta vai, mas NÃO é
         guardada — senão o número velho ficava no cache por 10 min depois de o recálculo terminar. */
      const _t0Custo = Date.now();
      const _custoMexeuDesde = () => Number((_histCacheBruto && _histCacheBruto.__custoMexeuEm) || 0) >= _t0Custo;
      const { url: uL, key: kkL } = supaCfg(EMPRESA);
      if (!uL || !kkL) { json(res, 500, { ok: false, erro: 'Supabase não configurado' }); return true; }
      const H = { apikey: kkL, Authorization: 'Bearer ' + kkL };
      const campos = 'numero_pedido,numero_loja,canal,data_venda,sku,descricao,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,uf,comissao_fonte,frete_fonte' + (_comDev ? ',empresa' : '')   // 17/08: sem isto o historico-longo lia uf vazio em TODA linha (havia dois `campos` no arquivo e o uf tinha entrado no outro);
      // 28/07: o backfill gravou o custo que existia NAQUELE dia. Depois o banco de custos cresceu
      // (de 288 pra 541 SKUs), então muita linha antiga ficou sem custo à toa. Aqui completamos na
      // LEITURA com o _custos.json atual — sem precisar refazer o backfill inteiro.
      /* 21/08 — o custo MANUAL também vale no período longo: sem isto o número apareceria
         em Hoje/7 dias e sumiria no Mês/Ano — o mesmo padrão que o Diego encontrou 3× em
         20/08 (links, tarifa do TikTok, frete da Magalu). Atrás do Bling, como na tela. */
      const _ccL = _comManual(readJson(path.join(CACHE_DIR, '_custos.json'), {}));
      // 01/08 — IMPOSTO CALCULADO NA LEITURA (mesma ideia do custo). Antes ele ficava CONGELADO na
      // linha, gravado no momento do backfill: editar a alíquota de um mês não mudava nada no
      // Mês/Ano, e só re-rodando o backfill daquele período. Agora a alíquota atual manda — editou,
      // valeu na hora, sem rodar nada.
      const _cfgL = readJson(path.join(CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
      /* 18/09 — a tela precisa saber DE ONDE veio a alíquota de cada mês, não só o imposto
         final. O dono olhou o card "15% do faturamento" logo depois de eu carregar as
         alíquotas apuradas da GOOD e teve que perguntar se elas tinham pegado — tinham, mas
         agosto não está na lista dele e caiu no padrão, que é o comportamento certo.
         Card que não diz a origem do número obriga a perguntar; e perguntar toda vez é o
         mesmo custo de não ter o número. */
      const _aliqOrigem = {};   // '2026-08' → { valor, fonte: 'painel'|'apurada'|'padrao' }
      const _aliqL = mes => {
        const a = _cfgL.aliquotas && _cfgL.aliquotas[mes];
        /* 19/08: mês salvo como 0% era campo em BRANCO gravado por engano — zero não é
           alíquota, cai no padrão. */
        if (a != null && isFinite(Number(a)) && Number(a) > 0) {
          _aliqOrigem[mes] = { valor: Number(a), fonte: 'painel' };
          return Number(a);
        }
        if (DEFAULT_ALIQ_BK && DEFAULT_ALIQ_BK[mes] != null) {
          _aliqOrigem[mes] = { valor: Number(DEFAULT_ALIQ_BK[mes]), fonte: 'apurada' };
          return Number(DEFAULT_ALIQ_BK[mes]);
        }
        /* sem alíquota conhecida: quem chama aplica o próprio padrão, e a tela precisa poder
           DIZER isso — é a diferença entre "o imposto é 15%" e "não sei o imposto deste mês". */
        _aliqOrigem[mes] = { valor: null, fonte: 'padrao' };
        return null;
      };
      /* 01/01/2027 — no LUCRO PRESUMIDO não há alíquota do mês: o imposto é o da venda, pelo estado do cliente, com a conta do DRE (./imposto-da-venda). `null` = não deu pra
         calcular: fica o gravado. As vendas sem o estado são contadas (a conta usou o de SP) */
      const _semEstado = new Set();
      const _pctL = (l) => { const d = String(l.data_venda || '').slice(0, 10), i = _impL.da(d, l.uf); if (!i) return _aliqL(d.slice(0, 7));
        const o = _aliqOrigem[d.slice(0, 7)] = _aliqOrigem[d.slice(0, 7)] || { valor: null, fonte: 'presumido' }; if (i.motivo) o.motivo = i.motivo; if (!i.uf) _semEstado.add(String(l.numero_pedido || l.numero_loja || '')); return i.pct; };
      let _impRecalc = 0;
      let _margReconstruida = 0, _margSemDespesa = 0;   /* Codex #560 (P1): linhas que ganharam margem agora que o custo entrou */
      const _cuL = sk => { const c = _custoDe(_ccL, sk); return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
      let _repostos = 0;
      const T = { fat: 0, prod: 0, imp: 0, cus: 0, com: 0, fre: 0, mar: 0, un: 0, itens: 0, semCusto: 0, mgSemCusto: 0 };
      /* 18/11 — FORA DA CONTA: a linha cuja margem NÃO entrou no total (faltou custo, comissão, frete ou imposto) segue no
         faturamento, no imposto e no custo conhecido. O card Taxas e Fretes é apurado por diferença (faturamento − impostos
         − custo − margem): sem separar, a venda dessas linhas aparecia como TAXA. Aqui vai o que elas somaram em cada
         parcela, pra o card tirar da conta e dizer quantos pedidos ficaram de fora — nenhum total muda. */
      const _fora = { fat: 0, imp: 0, cus: 0, fre: 0, linhas: 0, peds: new Set() };
      const _foraSomar = (x) => { _fora.fat += x.vn; _fora.imp += x.im; if (x.cu != null) _fora.cus += x.cu; _fora.fre += x.fr; _fora.linhas++; if (x.kp) _fora.peds.add(x.kp); };
      const peds = new Set(), porCanal = {}, porSku = {}, porDia = {}, porUF = {}, semCustoSet = new Set();
      /* 16/11 (P1-4): de onde veio a comissão e o frete de cada linha (`comissao_fonte`/`frete_fonte`, gravadas pelo
         backfill e pela caça da Magalu). O período só tem margem COMPLETA quando toda linha é real; o resto é contado
         (estimado / ausente) e vai em `totais.financeiro`, com os pedidos afetados por canal — o painel e o chat dizem
         "margem estimada" em vez de mostrar o número com cara de fechado. Linha sem a coluna (gravada antes de 16/11)
         conta como ausente: não dá pra afirmar que fechou. */
      const _fin = _fonteFin.contador(); const _finPedNaoReal = new Set(); const _finPorCanal = {}; let _finAusFora = 0, _finAusNoTotal = 0;
      let _disparouCustoSync = false;   /* Codex #560 (P2): disparei sync → não cacheio o total de ANTES dele */
      /* ═══════════════ 20/08 — O QUE O CACHE CALCULA, O HISTÓRICO TAMBÉM CALCULA ═══════════════
         Terceira vez no mesmo dia que o Diego encontra o mesmo padrão: um número aparece em
         Hoje/Ontem/7 dias e some no Mês/Ano. Aconteceu com os links do marketplace, com a tarifa
         do TikTok e agora com o frete PREVISTO da Magalu (106 pedidos da AMB com frete "—" e a
         margem inflada). A causa é sempre a mesma: o período curto passa pelo `calcPL`, que
         COMPLETA o que falta; o período longo lê o banco cru, onde só está o que o backfill gravou.
         Ele pediu: "já ajusta pra resolver em qqer marketplace e pra todos e sempre".
         ESTE É O PONTO ÚNICO onde o histórico completa o que falta — para acrescentar um caso novo
         (outro canal, outro campo), é aqui, e vale para qualquer canal.
         Hoje trata: FRETE do vendedor ausente, pela mesma fonte do cache (a média do frete REAL
         por SKU, que se corrige sozinha conforme os pedidos liquidam). Entra na soma e SAI da
         margem, como qualquer custo. */
      const _freteMg = _freteMagaluFabrica();   // Codex #225 r2: mesma fábrica das duas rotas
      const _pedComFrete = new Set();   // Codex r3: pedidos magalu com frete gravado em QUALQUER linha
      const _frCands = [];              // linhas zeradas candidatas — a decisão fica pro FIM do laço
      let _fretesPrevistos = 0;   // linhas em que o frete do vendedor foi completado pelo previsto
      let _tkEstimadas = 0;
      const _tkPed = {};   // TikTok agrupado por PEDIDO: a faixa e a taxa fixa são do pedido inteiro   // linhas do TikTok em que a regra substituiu a taxa do Bling
      // 31/07: o dashboard mostrava "17.351 pedidos sem alíquota" no filtro Ano porque cruzava o
      // TOTAL do histórico com a contagem dos dados LOCAIS (só ~6 dias). Agora o servidor conta de
      // verdade: pedido cujas linhas somam imposto ZERO, e de quais meses são.
      const pedImposto = {}, pedData = {}, semImpMeses = new Set();   // 01/08: +pedData p/ dizer QUAL pedido está sem alíquota, e de quando
      let offset = 0, paginas = 0, _cortado = false; const _dev = { pedidos: new Set(), faturamento: 0, margem: 0 };
      const _t0Leitura = Date.now();   /* 15/11 (Codex P2-4): o prazo da leitura inteira */
      const _mmFluxo = _madeira.fluxo(_cfgL);   /* 19/12: os pedidos do MadeiraMadeira completados pela tabela de grupos, página a página */
      try {
        while (offset < 60000) {
          const _pagL = await _paginaComPrazo(fetch, uL.replace(/\/+$/, '') + '/rest/v1/vendas_historico' + SUPA_EMP_L + '&data_venda=gte.' + deL + '&data_venda=lte.' + ateL + '&select=' + campos + '&order=data_venda.asc,numero_pedido.asc,sku.asc&limit=1000&offset=' + offset, { headers: H }, offset, 1000, _t0Leitura);
          /* 19/12 — MadeiraMadeira: a comissão pelo grupo do produto entra AQUI, nas linhas, antes de qualquer soma (o total, o
             canal, o dia, o SKU, o estado, as fontes e o "fora da conta" saem todos da mesma linha completada). O pedido do MM
             cortado no fim de uma página cheia espera a seguinte (a taxa fixa é do pedido inteiro); na última página — a que
             veio incompleta, ou a do teto de 60 mil linhas — nada fica esperando. */
          const linhas = _mmFluxo.passar(_pagL, _pagL.length < 1000 || offset + 1000 >= 60000);
          if (_pagL.length) paginas++;
          for (const l of linhas) {
            const q = Number(l.quantidade) || 0, vp = Number(l.valor_produto) || 0, vn = Number(l.valor_nota) || 0;
            let cu = (l.custo == null ? null : Number(l.custo));
            if (cu == null) { const cx = _cuL(l.sku); if (cx != null) { cu = cx * q; _repostos++; } }   // custo cadastrado DEPOIS do backfill
            let co = Number(l.comissao) || 0; const _coGrav = co;
            let fr = Number(l.frete_vendedor) || 0;
            /* Codex #225 r3 (P2): a decisão do frete previsto SAI do laço — o backfill distribui o
               frete real entre as linhas do pedido e uma linha pode arredondar a 0 tendo IRMÃ com o
               frete (que ainda nem chegou no stream). Aqui só registra; decide no fim, com o
               período inteiro conhecido. */
            let _frCand = null;
            { const _ckM = String(l.canal || '').toLowerCase();
              if (_ckM === 'magalu') {
                /* Codex #226 r5: sem numero_pedido, o numero_loja (id nativo do marketplace) ainda
                   agrupa as linhas do MESMO pedido - linha#i fica so pra quem nao tem NENHUM id,
                   senao um pedido legado multi-item vira N pacotes. */
                const _kPedM = String(l.numero_pedido || '').trim() || (String(l.numero_loja || '').trim() ? ('loja:' + String(l.numero_loja).trim()) : '');
                /* 25/12/2026: o zero que o Magalu CONFIRMOU (fonte real) é o frete — não ganha previsão por cima */
                if (fr > 0 || (l.frete_fonte === 'real' && l.frete_vendedor != null)) { if (_kPedM) _pedComFrete.add(_kPedM); }
                else _frCand = { sku: l.sku, q, vp, dia: l.data_venda, i: _frCands.length, pedido: _kPedM, loja: l.numero_loja };   // vp: quinhao; i: chave propria se nao houver id nenhum
              } }
            /* ═══ 20/08 — TikTok: enquanto a comissão gravada ainda é a do BLING, vale a REGRA ═══
               O extrato do TikTok chega dias depois e o completar substitui a comissão pela real —
               e a coleta fecha 100% (0 sobras em 5.610 pedidos na Girassol e 33 na AMB), então o
               ano já está certo em tudo que liquidou. Fica só a ponta recente com a taxa do Bling
               (~12% cravados dos produtos, sem a taxa fixa por item — sempre otimista).
               Aqui a regra oficial entra NA LEITURA, como já acontece com o imposto: Mês e Ano
               passam a mostrar o número próximo do real sem regravar nada, e a substituição some
               sozinha quando o extrato chega. Não inclui afiliado (só existe se veio de creator).
               Vale a partir de 15/07/2026, quando a tabela passou a valer. */
            /* ═══ 20/08 — TikTok: a REGRA vale enquanto a comissão gravada é a do Bling ═══
               Codex (P2): a faixa dos R$ 50 e a taxa fixa por item são do PEDIDO INTEIRO, não da
               linha — dois itens de R$ 30 no mesmo pedido não são dois pedidos abaixo de 50. E a
               base é o valor EFETIVO (com desconto), o mesmo que a margem reconhece. Por isso aqui
               só JUNTO as linhas por pedido; a conta sai depois do laço, uma vez por pedido. */
            let _tkL = null;   /* a linha no grupo do pedido do TikTok: o valor, a comissão gravada, as fontes, se a margem dela entrou, o SKU e o estado */
            /* 15/12 (Codex A097): TODO pedido do TikTok entra no grupo (não só desde 15/07) — o que está no extrato tem a tarifa
               dele em qualquer data; a regra provisória é que só vale desde 15/07 (_tkTarifaPedido decide) */
            if (String(l.canal || '').toLowerCase() === 'tiktok') {
              const kTk = String(l.numero_pedido || l.numero_loja || '');
              if (kTk) {
                let g = _tkPed[kTk];
                if (!g) g = _tkPed[kTk] = { k: kTk, canal: 'tiktok', loja: String(l.numero_loja || '').trim(), data: String(l.data_venda || '').slice(0, 10), vp: 0, vn: 0, q: 0, co: 0, ls: [], dd: String(l.data_venda || '').slice(0, 10) };
                g.vp += vp; g.vn += vn; g.q += q; g.co += _coGrav;
                _tkL = { vp, co: _coGrav, fc: l.comissao_fonte, ff: l.frete_fonte, temMg: false };
                g.ls.push(_tkL);
              }
            }
            const _imGrav = Number(l.imposto) || 0;
            let im = _imGrav;
            { const _aq = _pctL(l);
              if (_aq != null && vn > 0) { const _novo = Math.round(vn * _aq / 100 * 100) / 100;
                if (Math.abs(_novo - _imGrav) > 0.005) { im = _novo; _impRecalc++; } } }
            T.itens++; T.un += q; T.prod += vp; T.fat += vn; T.imp += im; T.com += co; T.fre += fr;
            if (cu != null) T.cus += cu; else { T.semCusto += q; if (l.sku) semCustoSet.add(String(l.sku)); }
            { const kp = String(l.numero_pedido || l.numero_loja || '');
              if (kp) { pedImposto[kp] = (pedImposto[kp] || 0) + im;
                        if (!pedData[kp]) pedData[kp] = String(l.data_venda || '').slice(0, 10); } }
            let mg = (l.margem == null ? null : Number(l.margem));
            if (mg != null) mg -= (im - _imGrav);   // imposto recalculado: a margem acompanha
            if (mg != null && l.custo == null && cu != null) mg -= cu;   // margem gravada sem custo: desconta o custo reposto
            /* Codex #560 (P1), no PR de acerto: QUANDO O BACKFILL NÃO SABIA O CUSTO, ele gravou
               `custo: null` E `margem: null` juntos. As duas linhas acima só ajustam margem que
               JÁ EXISTIA — essas ficavam fora do total pra sempre, inclusive DEPOIS de o
               custo-sync preencher o custo, que é tudo o que o #560 passou a fazer. O dono veria
               o custo aparecer e o Lucro Bruto não mexer, sem explicação na tela.
               Com o custo em mãos, a margem se reconstrói da mesma fórmula do card: venda −
               imposto − comissão − frete − custo. Só quando TODAS as parcelas são conhecidas:
               faltando uma, segue nula — meia margem é número errado, e número errado é pior
               que número ausente. */
            /* Codex #564 (P1 ×2): (a) a base é `valor_produto` (vp), como o backfill (gbo-app.js,
               index.js) e a busca histórica — `vn` diverge em pedido com desconto ou valor
               embutido na nota; (b) imposto ZERO é imposto DESCONHECIDO (sem gravado e sem
               alíquota do mês, `im` fica 0 e `isFinite(0)` passa) — reconstruir assim trataria
               uma despesa que não sei como zero e inflaria o lucro. Exige `im > 0`, o mesmo
               critério do `pedidos_sem_imposto`. */
            let _mgPendFrete = null;   /* Codex #689: Magalu sem frete gravado mas com o resto conhecido — a margem espera o frete previsto */
            if (mg == null && cu != null && vp > 0 && im > 0 && _despesaConhecida(l.comissao) != null && _despesaConhecida(l.frete_vendedor) != null) {
              mg = Math.round((vp - im - co - fr - cu) * 100) / 100;
              _margReconstruida++;
            } else if (mg == null && cu != null && vp > 0 && im > 0 && _frCand && _despesaConhecida(l.comissao) != null) {
              _mgPendFrete = Math.round((vp - im - co - cu) * 100) / 100;   // sem o frete: o previsto entra no fim, ou a linha segue ausente e conta
            } else if (mg == null && cu != null) _margSemDespesa++;   /* 14/10 (6.4): faltou parcela — margem segue AUSENTE, e conta */
            if (mg != null && _tkL) _tkL.temMg = true;
            if (_comDev && _desf.situacaoDaLinha(EMPRESA, l.empresa, l.canal)) { _dev.pedidos.add(String(l.numero_pedido || l.numero_loja || '')); _dev.faturamento += vn; _dev.margem += (mg || 0); if (_tkL) _tkL.dev = true; }   /* (o acerto da tarifa do TikTok, lá embaixo, também mexe na margem dela: Codex #2687) */
            if (mg != null) { T.mar += mg; if (cu == null) T.mgSemCusto += q; }
            else { const _xF = { vn, im, cu, fr, kp: String(l.numero_pedido || l.numero_loja || '') };
              if (_mgPendFrete != null && _frCand) _frCand.fora = _xF;   /* a da Magalu à espera do frete previsto decide no fim, quando se sabe se a margem entrou */
              else _foraSomar(_xF); }
            if (l.numero_pedido) peds.add(String(l.numero_pedido));
            _fin.somar(l);
            /* Codex #919 (P2 ×2): "ausente" não é "inflada" — a linha cuja margem NÃO entrou no total (parcela nula: o total é PARCIAL)
               é uma coisa; a que entrou sem a fonte confirmada (antiga sem a coluna, inclusive a margem reconstruída aqui em cima) é
               outra. Classifica pela margem RESOLVIDA, não pelos campos gravados; a da Magalu à espera do frete previsto decide no fim
               (`_frCand.finAus`, no passe do frete), quando se sabe se ela entrou. */
            { const _fl = _fonteFin.pior(l.comissao_fonte, l.frete_fonte);
              if (_fl === _fonteFin.AUSENTE) { if (mg != null) _finAusNoTotal++; else if (_mgPendFrete != null && _frCand) _frCand.finAus = true; else _finAusFora++; }
              if (_fl !== _fonteFin.REAL) { const _kF = String(l.numero_pedido || l.numero_loja || ''); if (_kF) _finPedNaoReal.add(_kF);
                const _cF = String(l.canal || 'outro').toLowerCase(); _finPorCanal[_cF] = _finPorCanal[_cF] || { estimado: 0, ausente: 0 }; _finPorCanal[_cF][_fl]++; } }
            const cn = l.canal || 'outro';
            // 01/08: o resumo da Análise no período longo mostrava sempre o total do período, mesmo
            // filtrando por canal — porque o agregado por canal só tinha fat/un/margem. Agora traz
            // imposto, comissão, frete, custo e itens, e o filtro passa a valer no resumo também.
            if (!porCanal[cn]) porCanal[cn] = { fat: 0, un: 0, mar: 0, imp: 0, com: 0, fre: 0, cus: 0, itens: 0, unM: 0, fatM: 0, peds: new Set() };
            porCanal[cn].fat += vn; porCanal[cn].un += q; if (mg != null) { porCanal[cn].mar += mg; porCanal[cn].unM += q; porCanal[cn].fatM += vn; }   /* 01/01/2027 (GPT GD03): de quanto a margem do canal fala */
            porCanal[cn].imp += im; porCanal[cn].com += co; porCanal[cn].fre += fr; porCanal[cn].cus += (cu || 0); porCanal[cn].itens++;
            if (l.numero_pedido) porCanal[cn].peds.add(String(l.numero_pedido));
            const sk = l.sku || '(sem sku)';
            if (!porSku[sk]) porSku[sk] = _mgSku.novo(sk, l.descricao);
            const _noSku = _mgSku.somar(porSku[sk], { q, vp, cu, mg });   /* 01/01/2027 (GPT GD03): com a cobertura — ./margem-por-sku */
            const dd = String(l.data_venda || '').slice(0, 10);
            // 17/08 — o card "Progressão do Período" desenhava a curva a partir do CACHE do
            // checkout, que guarda poucos dias: de ~7 dias pra trás o gráfico ficava vazio ou
            // errado (o Diego viu na AMB e na Girassol). O histórico já tem tudo por linha —
            // faltava só devolver margem, imposto, tarifa e frete POR DIA, como aqui.
            if (dd) { if (!porDia[dd]) porDia[dd] = { fat: 0, mar: 0, imp: 0, com: 0, fre: 0, peds: new Set() };
              porDia[dd].fat += vn; porDia[dd].mar += (mg || 0); porDia[dd].imp += im; porDia[dd].com += co; porDia[dd].fre += fr;
              if (l.numero_pedido) porDia[dd].peds.add(String(l.numero_pedido)); }
            // 17/08 — POR ESTADO: este card era o último lendo só o cache do checkout (~6 dias),
            // então em Mês/Ano mostrava um pedaço do período como se fosse o todo. Linha antiga
            // (gravada antes da UF entrar no backfill) cai em "—" e o painel avisa, sem mentir.
            const ufL = String(l.uf || '').trim().toUpperCase().slice(0, 2);
            const kUF = ufL || '—';
            if (!porUF[kUF]) porUF[kUF] = { uf: kUF, fat: 0, un: 0, mar: 0, peds: new Set() };
            porUF[kUF].fat += vn; porUF[kUF].un += q; porUF[kUF].mar += (mg || 0);
            if (l.numero_pedido) porUF[kUF].peds.add(String(l.numero_pedido));
            if (_tkL) { _tkL.ps = _noSku ? porSku[sk] : null; _tkL.pu = porUF[kUF]; }
            if (_frCand) { _frCand.temMg = (mg != null); _frCand.noSku = _noSku; _frCand.cu = cu; _frCand.vn = vn; _frCand.mgPend = _mgPendFrete; _frCand.pc = porCanal[cn]; _frCand.pd = dd ? porDia[dd] : null; _frCand.ps = porSku[sk]; _frCand.pu = porUF[kUF]; _frCands.push(_frCand); }
          }
          if (_pagL.length < 1000) break;
          offset += 1000;
        }
        /* 28/12 (Codex A126): parou no teto — cortou mesmo? Período de exatamente 60 mil linhas está inteiro. Sem resposta, vale o corte. */
        if (offset >= 60000) {
          try { _cortado = (await _paginaComPrazo(fetch, uL.replace(/\/+$/, '') + '/rest/v1/vendas_historico' + SUPA_EMP_L + '&data_venda=gte.' + deL + '&data_venda=lte.' + ateL + '&select=id&order=data_venda.asc,numero_pedido.asc,sku.asc&limit=1&offset=' + offset, { headers: H }, offset, 1000, _t0Leitura)).length > 0; }
          catch (e) { _cortado = true; }
        }
      } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
      /* Codex #225 r3: aplica o frete previsto AGORA, com o período inteiro conhecido — pedido que
         tem frete gravado em qualquer linha não ganha estimativa por cima. A fábrica segue
         garantindo UM frete por pedido, de-para e orçamento; o previsto entra no frete e SAI das
         margens exatamente onde a linha tinha somado (total, canal, dia, SKU, UF). */
      const _porPedCand = new Map();   // Codex r4: decisão por PEDIDO inteiro, não pela ordem do stream
      for (const cF of _frCands) {
        if (cF.pedido && _pedComFrete.has(cF.pedido)) continue;
        const kP = cF.pedido || ('linha#' + cF.i);   // Codex #226 r2: sem numero, cada venda e seu proprio grupo — nada de fundir por SKU
        if (!_porPedCand.has(kP)) _porPedCand.set(kP, []);
        _porPedCand.get(kP).push(cF);
      }
      for (const ent of _porPedCand) {
        const kP = ent[0], cands = ent[1];
        const rF = await _freteMg.porPedido('magalu', cands.map(c => ({ sku: c.sku, qtd: c.q, valor: c.vp })), cands[0].dia, cands[0].loja);
        if (!rF) continue;
        _fretesPrevistos++;
        /* Codex r5: o frete REAL e distribuido entre as linhas por VALOR (backfill) - o previsto
           segue a mesma regua: cada linha leva seu quinhao do pacote, o Top Produtos nao pendura
           o pacote inteiro num SKU so, e a soma continua sendo UM pacote por pedido. */
        const _somaVp = cands.reduce((sV, c) => sV + (Number(c.vp) || 0), 0);
        for (const c of cands) {
          const quinhao = _somaVp > 0 ? rF.fp * (Number(c.vp) || 0) / _somaVp : rF.fp / cands.length;
          if (c.mgPend != null) {   /* Codex #689: a margem desta linha só nasce agora, com o frete resolvido */
            const mgR = Math.round((c.mgPend - (quinhao > 0 ? quinhao : 0)) * 100) / 100;
            T.mar += mgR; if (c.pc) { c.pc.mar += mgR; c.pc.unM += c.q; c.pc.fatM += c.vn; } if (c.pd) c.pd.mar += mgR; if (c.ps) _mgSku.comMargem(c.ps, { q: c.q, vp: c.vp, cu: c.cu, mg: mgR }); if (c.pu) c.pu.mar += mgR;
            c.mgResolvida = true; _margReconstruida++;
          }
          if (!(quinhao > 0)) continue;
          T.fre += quinhao; if (c.temMg) T.mar -= quinhao;
          if (!c.temMg && c.mgPend == null) _fora.fre += quinhao;   /* linha fora da conta: o frete previsto dela também fica fora */
          if (c.pc) { c.pc.fre += quinhao; if (c.temMg) c.pc.mar -= quinhao; }
          if (c.pd) { c.pd.fre += quinhao; if (c.temMg) c.pd.mar -= quinhao; }
          if (c.ps && c.noSku) c.ps.mar -= quinhao;
          if (c.pu && c.temMg) c.pu.mar -= quinhao;
        }
      }
      for (const cP of _frCands) if (cP.mgPend != null && !cP.mgResolvida) { _margSemDespesa++; if (cP.fora) _foraSomar(cP.fora); }   // frete não resolveu: a margem segue ausente, e conta
      for (const cP of _frCands) if (cP.finAus) { if (cP.mgResolvida) _finAusNoTotal++; else _finAusFora++; }   /* Codex #919: a ausente da Magalu à espera do frete — entrou ou não */
      /* A tarifa do TikTok, uma vez por PEDIDO (faixa e fixa são do pedido inteiro) — _tkTarifaPedido: a do EXTRATO quando o
         pedido está nele; sem ele, a regra provisória (só quando a gravada tem a assinatura do Bling e a regra dá mais).
         A margem acompanha na mesma medida, em TODOS os agrupamentos (15/12, Codex A097: o total, o canal e o dia mudavam;
         o SKU e o estado, não). */
      const _tkExt = Object.keys(_tkPed).length ? _tkExtrato() : {};
      for (const g of Object.values(_tkPed)) {
        const aj = _tkTarifaPedido(g, _tkExt);
        if (!aj) continue;
        const dif = aj.dif;
        /* Codex #689: o ajuste só mexe na margem das linhas que entraram nela — linha de margem ausente não somou nada, então
           não tem o que mudar. A comissão muda inteira. Codex #1346: a mudança de cada linha é a parte dela na tarifa menos a
           gravada (_tkPartes), e é ela que chega ao SKU e ao estado da linha. */
        const mud = _tkPartes(aj.alvo, g.ls);
        let difM = 0;
        g.ls.forEach((x, i) => { if (!x.temMg) return; difM += mud[i]; if (x.dev) _dev.margem -= mud[i]; if (x.ps) x.ps.mar -= mud[i]; if (x.pu) x.pu.mar -= mud[i]; });
        difM = Math.round(difM * 100) / 100;
        T.com += dif; T.mar -= difM;
        if (aj.origem === 'estimada') {
          _tkEstimadas++;
          /* Codex #1346: a comissão desta linha passou a ser ESTIMADA — a fonte do período acompanha (a margem deixa de ser
             "completa"; a linha que era real conta como estimada, no canal e nos pedidos não reais) */
          for (const x of g.ls) {
            const mudou = _fin.rebaixarComissao(x.fc, x.ff);
            if (mudou) { _finPedNaoReal.add(g.k); _finPorCanal.tiktok = _finPorCanal.tiktok || { estimado: 0, ausente: 0 }; _finPorCanal.tiktok[mudou]++; }
          }
        }
        // o canal também: senão o card Por Canal mostra número diferente do total
        const ct = porCanal['tiktok'];
        if (ct) { ct.com = (ct.com || 0) + dif; ct.mar = (ct.mar || 0) - difM; }
        // Codex #580: o dia também — senão a margem diária fica acima da do total corrigido
        const dt = g.dd && porDia[g.dd];
        if (dt) { dt.com = (dt.com || 0) + dif; dt.mar = (dt.mar || 0) - difM; }
      }
      const canais = {}; for (const c of Object.keys(porCanal)) canais[c] = {
        fat: Math.round(porCanal[c].fat * 100) / 100, un: porCanal[c].un,
        mar: Math.round(porCanal[c].mar * 100) / 100, pedidos: porCanal[c].peds.size,
        imp: Math.round((porCanal[c].imp || 0) * 100) / 100, com: Math.round((porCanal[c].com || 0) * 100) / 100,
        fre: Math.round((porCanal[c].fre || 0) * 100) / 100, cus: Math.round((porCanal[c].cus || 0) * 100) / 100,
        itens: porCanal[c].itens || 0, un_m: porCanal[c].unM, fat_m: Math.round(porCanal[c].fatM * 100) / 100 };
      const dias = {}; for (const d of Object.keys(porDia)) dias[d] = {
        fat: Math.round(porDia[d].fat * 100) / 100, pedidos: porDia[d].peds.size,
        mar: Math.round((porDia[d].mar || 0) * 100) / 100, imp: Math.round((porDia[d].imp || 0) * 100) / 100,
        com: Math.round((porDia[d].com || 0) * 100) / 100, fre: Math.round((porDia[d].fre || 0) * 100) / 100 };
      const ufs = Object.values(porUF).filter(u => u.uf !== '—').map(u => ({ uf: u.uf,
        fat: Math.round(u.fat * 100) / 100, un: u.un, mar: Math.round(u.mar * 100) / 100, pedidos: u.peds.size }))
        .sort((a, b) => b.fat - a.fat);
      const pedSemUF = (porUF['—'] && porUF['—'].peds.size) || 0;
      /* 29/10 — TOP PRODUTOS DE PERÍODO LONGO. A lista era o top 300 por MARGEM: num período com mais SKUs que isso
         (a Girassol tem ~9.000 no catálogo), o produto de muito faturamento e margem ruim ficava FORA — sumia do ranking
         por faturamento justamente o que mais pesa — e a curva ABC e o "% do faturamento" eram calculados pelo cliente
         só sobre o pedaço que chegou (base errada). Agora:
         · a CURVA ABC é calculada AQUI, sobre o agregado COMPLETO (porSku), e vai pronta em cada SKU;
         · a lista leva o topo de CADA ordem que a tabela oferece (faturamento, margem, margem %, margem sobre custo,
           unidades, custo) e o fundo da margem (os prejuízos) — a tabela mostra 50 de qualquer ordem e eles estão lá;
         · `skus_total` diz quantos SKUs o período tem (a tela avisa quando mostra uma parte). */
      const _todosSku = Object.values(porSku);
      const _curvaSku = require('../curva-abc').curvaAbc(_todosSku, (x) => x.fat);   /* 28/12 (Codex A121): a mesma régua do Plano de Compra */
      const _selSku = new Set();
      const _topoSku = (valor, n) => { for (const x of _mgSku.topo(_todosSku, valor, n)) _selSku.add(x); };   /* (quem não tem o número não disputa a ordem dele) */
      _topoSku((x) => x.mar, 300);                             // margem (a ordem de antes)
      _topoSku((x) => x.fat, 300);                             // faturamento
      _topoSku((x) => x.un, 200);                              // unidades
      _topoSku((x) => (x.un_c > 0 ? x.cus : null), 200);       // custo
      _topoSku(_mgSku.taxa, 200);                              // margem %
      _topoSku(_mgSku.retorno, 200);                           // margem sobre custo
      _topoSku((x) => (x.mar == null ? null : -x.mar), 200);   // os piores (prejuízo)
      if (_skusTodos) for (const x of _todosSku) _selSku.add(x);
      const skus = Array.from(_selSku).sort((a, b) => (b.mar == null ? -Infinity : b.mar) - (a.mar == null ? -Infinity : a.mar) || b.fat - a.fat).map((x) => _mgSku.linha(x, _curvaSku.get(x)));
      /* Codex #579: o ranking por faturamento (top 15) sai do agregado COMPLETO (porSku). 29/10: a lista `skus` acima já
         leva o topo de cada ordem (inclusive faturamento) e a curva pronta; o top 15 continua pra quem o lê. */
      const skusTopFat = Object.values(porSku).sort((a, b) => b.fat - a.fat).slice(0, 15)
        .map(x => ({ sku: x.sku, desc: x.desc, un: x.un, fat: Math.round(x.fat * 100) / 100 }));
      const dados = { ok: true, de: deL, ate: ateL, fonte: 'supabase', paginas, truncado: _cortado, ufs, pedidos_sem_uf: pedSemUF,
        devolvidas_dentro: _comDev ? { pedidos: _dev.pedidos.size, faturamento: Math.round(_dev.faturamento * 100) / 100, margem: Math.round(_dev.margem * 100) / 100 } : undefined,
        skus_top_fat: skusTopFat,
        skus_total: _todosSku.length,   /* 29/10: quantos SKUs o período tem (a lista `skus` leva o topo de cada ordem, não todos) */
        aliquotas_usadas: _aliqOrigem,
        totais: { faturamento: Math.round(T.fat * 100) / 100, produtos: Math.round(T.prod * 100) / 100, imposto: Math.round(T.imp * 100) / 100,
                  custo: Math.round(T.cus * 100) / 100, comissao: Math.round(T.com * 100) / 100, frete: Math.round(T.fre * 100) / 100,
                  margem: Math.round(T.mar * 100) / 100, pedidos: peds.size, unidades: T.un, itens: T.itens, un_sem_custo: T.semCusto, un_sem_custo_na_margem: T.mgSemCusto,   /* 01/01/2027 (GPT GD03): a venda sem custo fica FORA da margem; só a gravada assim, antiga, está dentro */
                 
                  tiktok_tarifa_estimada: _tkEstimadas,
                  madeira_tarifa_estimada: _mmFluxo.pedidos(),   /* 19/12: quantos PEDIDOS do MadeiraMadeira entraram com a comissão da tabela por grupo (o Bling não trouxe a dele) */
                  fora_da_conta: { faturamento: Math.round(_fora.fat * 100) / 100, imposto: Math.round(_fora.imp * 100) / 100, custo: Math.round(_fora.cus * 100) / 100,
                    frete: Math.round(_fora.fre * 100) / 100, linhas: _fora.linhas, pedidos: _fora.peds.size },
                  fretes_previstos: _fretesPrevistos,
                  /* 16/11 (P1-4): a fonte da comissão e do frete das linhas do período — `completo: false` = a margem acima tem
                     parcela estimada ou ausente (linhas_* por canal e os pedidos afetados) */
                  financeiro: Object.assign(_fin.resultado(), { pedidos_nao_reais: _finPedNaoReal.size, por_canal: _finPorCanal,
                    /* Codex #919: das linhas "ausente", quantas têm a margem FORA do total (o total é PARCIAL) e quantas a têm DENTRO, sem a
                       fonte confirmada (antiga sem a coluna, ou a Magalu com o frete previsto na leitura) — nenhuma das duas é "margem inflada" */
                    ausentes_fora_do_total: _finAusFora, ausentes_no_total: _finAusNoTotal }),   // frete que não estava gravado e foi completado na leitura   // quantos PEDIDOS ainda usam a REGRA (o extrato não chegou)
                  /* Codex #558 (P2): a lista é CORTADA em 60, então o `.length` dela NÃO é a
                     contagem — e o painel vinha mostrando "60 SKU(s) sem custo" como se fosse o
                     total, inclusive pra mim nesta conversa. Com 6.004 unidades afetadas num
                     ano de 18.507, saber se são 60 ou 300 muda o tamanho do problema.
                     O total vai junto; a lista segue cortada (mandar 300 SKUs no payload do
                     card não ajuda ninguém). */
                  /* 01/10 — ACUMULA A LISTA EM DISCO, pro custo-sync poder ir atrás dela.
                     O custo-sync montava os alvos só do `conferidos.json` (o que passou pelo
                     CHECKOUT), enquanto esta conta roda sobre o HISTÓRICO. SKU vendido em
                     fevereiro e não bipado agora nunca era perguntado ao Bling — por isso a
                     rodada deu 209/209 sem falha e sobraram 217 sem custo.
                     Codex #560: (1) é a UNIÃO com o que já estava no arquivo — `de`/`ate` são
                     livres, e um dia avulso não pode apagar os SKUs do ano; (2) sendo união, uma
                     leitura incompleta (página não-2xx, teto de 60 mil linhas) só acrescenta SKUs
                     verdadeiros, nunca afirma "esta é a lista toda"; (3) só grava quando a empresa
                     liga `aoPublicarSkusSemCusto` (hoje a GOOD, que é quem consome), e esse
                     callback dispara a rodada quando entra SKU novo — a tartaruga de 240s roda
                     uma vez só e não alcançaria quem abre o painel depois. */
                  ...(() => { try {
                    if (typeof ctx.aoPublicarSkusSemCusto === 'function' && semCustoSet.size && !_soLeitura) {
                      const _f = path.join(CACHE_DIR, '_hist_skus.json');
                      const _ant = readJson(_f, null);
                      const _uniao = new Set((_ant && Array.isArray(_ant.skus)) ? _ant.skus.map(x => String(x).trim()) : []);
                      const _antes = _uniao.size;
                      for (const sk of semCustoSet) _uniao.add(String(sk).trim());
                      /* 02/10 — PEGO EM PRODUÇÃO: o dono rodou o custo-sync e veio `0/0`, com
                         `inicio: null` — o sync nunca chegou a começar. Causa: o disco do Render
                         é PERSISTENTE, então o `_hist_skus.json` sobreviveu ao deploy. A lista
                         já tinha os 217 SKUs, a união não cresceu, e o gatilho — que só olhava
                         crescimento — nunca disparou. Os SKUs ficavam ali, parados, sem nada
                         que os acionasse: o bug do #560 de volta por outra porta.
                         Agora o gatilho é "HÁ SKU SEM RESOLVER", não "a lista cresceu". Grava só
                         quando muda (pra não escrever à toa), mas dispara sempre que houver
                         pendência de verdade — e é o custoSync, com sua trava e seu teto de
                         tentativas, que decide se roda. */
                      const _mudou = _uniao.size > _antes;
                      if (_mudou) writeJson(_f, { skus: Array.from(_uniao), total: _uniao.size, em: new Date().toISOString() });
                      /* pendente = está na lista, sem custo no cache E sem lápide. Codex #564: o
                         custoSync(false) tira lápide (`apagado_em`) dos alvos; contá-la disparava
                         sync vazio a cada carga e impedia o cache do agregado. */
                      const _pendentes = (() => {
                        try { let n = 0; for (const sk of _uniao) { const c = _ccL[String(sk).trim()];
                                if (!(c && (c.apagado_em || (c.custo != null && Number(c.custo) > 0)))) n++; } return n; }
                        catch (e) { return _mudou ? 1 : 0; }
                      })();
                      if (_pendentes > 0) {
                        ctx.aoPublicarSkusSemCusto();
                        _disparouCustoSync = true;
                      }
                    }
                  } catch (e) {} return {}; })(),
                  skus_sem_custo: Array.from(semCustoSet).slice(0, 60),
                  skus_sem_custo_total: semCustoSet.size, custos_repostos: _repostos, impostos_recalculados: _impRecalc, margens_reconstruidas: _margReconstruida, margens_sem_parcela: _margSemDespesa,
                  pedidos_sem_imposto: Object.values(pedImposto).filter(v => !(v > 0)).length,
                  imposto_sem_o_estado: _semEstado.size,   /* 01/01/2027: no Presumido, os pedidos sem o estado do cliente (contados com o de SP) */
                  // 01/08: não basta contar — o Diego perguntou "qual é o pedido?". Agora vai a lista,
                  // com a data, pra ele achar no Bling sem caçar.
                  pedidos_sem_imposto_lista: Object.keys(pedImposto).filter(k2 => !(pedImposto[k2] > 0))
                                               .slice(0, 20).map(k2 => ({ pedido: k2, data: pedData[k2] || null })) },
        canais, dias, skus };
      /* Codex #225 r3: resultado PARCIAL (o orçamento do frete acabou com SKU na fila) não congela
         por 10 min — sem cachear, a próxima abertura avança o backlog em mais uma leva. */
      /* Codex #560 (P2): e também NÃO congela quando acabei de disparar um custo-sync. O
         `dados` desta resposta foi calculado ANTES dele rodar, então traz a contagem velha de
         sem-custo e a margem inflada. O painel não manda `fresh=1`, então atualizar a tela
         depois do sync continuaria servindo o número de antes por 10 minutos — exatamente o
         efeito que o dono relataria como "rodou e não mudou nada".
         Mesma regra que o resultado parcial do frete já seguia: dado em movimento não vira
         cache. */
      if (_freteMg.pendentes() === 0 && !_disparouCustoSync && !_custoMexeuDesde()) _histCache[_chaveGravar] = { ts: Date.now(), dados };   /* Codex #936: a só leitura na entrada dela */
      json(res, 200, dados);
      return true;
    }

    // HISTÓRICO — últimos pedidos finalizados (do conferidos.json), mais recentes primeiro
    if (method === 'GET' && p === R('historico')) {
      // Codex PR#38 (P1): o "NUNCA estoquista" vale pra INFORMAÇÃO, não só pra página do
      // dashboard. Em camadas: ADMIN (sessão de admin OU ?k=ADMIN_KEY) → resposta completa;
      // operador logado (estoquista) → itens SEM os campos financeiros (o modal 🕘 do painel
      // só precisa de identificação/etiqueta); sem sessão e sem chave → 401.
      const sessH9 = validarSessao(req.headers['cookie']);
      const kH9 = lerChaveAdmin(req, urlObj);
      const admH9 = (process.env.ADMIN_KEY && kH9 === process.env.ADMIN_KEY) || (sessH9 && ehAdmin(sessH9));
      if (!admH9 && !sessH9) { json(res, 401, { ok: false, erro: 'Sessão necessária. Faça login.' }); return true; }
      const conf = readJson(CONFERIDOS_FILE, {});
      // BUGFIX d45: o backfill de nf_emissao rodava DEPOIS do map — a resposta do 1º carregamento saía sem a hora
      // da NF (só o 2º F5 pegava). Agora completa o conf ANTES de montar os itens.
      let _mudouNF=false;
      for (const [cid2,c3] of Object.entries(conf)) { if (c3 && (c3.nf_emissao === undefined || c3.nf_id === undefined)) { const sn2 = readJson(path.join(CACHE_DIR, String(cid2), 'pedido.json'), null); if (c3.nf_emissao === undefined) c3.nf_emissao = (sn2 && sn2.nf && sn2.nf.dataEmissao) || null; if (c3.nf_id === undefined) c3.nf_id = (sn2 && sn2.nf && sn2.nf.id) || null; _mudouNF=true; } }
      if (_mudouNF) { try { writeJson(CONFERIDOS_FILE, conf); } catch(e){} }
      const itens = Object.keys(conf).map(id => ({ id, ...conf[id] }))
        .sort((a, b) => String(b.conferido_em || '').localeCompare(String(a.conferido_em || '')));
      const reenvios = readJson(CONFERIDOS_FILE.replace('conferidos.json', 'reenvios.json'), {});
      const reenvioDireto = String(process.env.CHECKOUT_REENVIO_DIRETO_EMPRESAS || '').toLowerCase().split(',').map(s => s.trim()).includes(EMPRESA);
      const vendasB = Object.values(readJson(path.join(CACHE_DIR, '_vendas_dia.json'), {}));
      // CANCELADO PRONTO (27/07): o servidor decide, o navegador só desenha. Antes o dashboard tentava
      // casar cada pedido bipado com a lista de vendas pra descobrir se estava cancelado — se o pedido
      // não estivesse na lista (ou o nº não casasse), a marca nunca aparecia. Agora vai no payload.
      try {
        const _vdC = readJson(path.join(CACHE_DIR, '_vendas_dia.json'), {});
        const _porNum = {}, _porId = {};
        for (const v of Object.values(_vdC)) {
          if (!v) continue;
          const canc = (/cancel/i.test(String(v.situacao || '')) || !!v.cancelado_mkt) ? 1 : 0;
          if (v.numero != null) _porNum[String(v.numero)] = { canc, sit: v.situacao || null };
          if (v.id != null) _porId[String(v.id)] = { canc, sit: v.situacao || null };
        }
        for (const h of itens) {
          const reg = _porNum[String(h.numero)] || _porId[String(h.id)] || null;
          if (reg) { h.cancelado = reg.canc; if (!h.situacao_mkt && reg.sit) h.situacao_mkt = reg.sit; }
          else h.cancelado = h.cancelado ? 1 : 0;   // Codex #719: sem registro no arquivo do dia (pedido já velho), vale o que o finalizado persistiu
        }
        for (const v of vendasB) { v.cancelado = (/cancel/i.test(String(v.situacao || '')) || !!v.cancelado_mkt) ? 1 : 0; }
      } catch (e) {}
      // CUSTO PRONTO (27/07): o backend já tem o banco permanente de custos (_custos.json) — manda o custo
      // junto de cada item, em vez de o dashboard consultar o Bling ao vivo (lento e falha quando o Bling satura).
      try {
        const _ccH = _comManual(readJson(path.join(CACHE_DIR, '_custos.json'), {}));
        const _doBanco = sk => { const c = _custoDe(_ccH, sk); return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
        /* 12/11 (caso real do dono, AMB, SKU CM1: custo corrigido e a venda de HOJE na Análise seguia com o antigo) — as vendas
           do dia/semana liam SÓ o banco de custos (a última leitura do Bling), ignorando a LINHA DO TEMPO do custo (as
           faixas com data, inclusive a lançada à mão no dashboard). Resultado: o Mês/Ano (que vem do histórico) mostrava
           o custo lançado e o Hoje/Semana não. Agora vale primeiro o custo que estava VIGENTE NO DIA DA VENDA — a mesma
           regra de lib/custo.custoVigenteEm, lida uma vez só — e, sem faixa pro dia, o banco de custos, como antes. */
        const _vigH = (() => { try { return readJson(path.join(CACHE_DIR, '_custos-vigencia.json'), {}) || {}; } catch (e) { return {}; } })();
        const _idxVigH = new Map(Object.keys(_vigH).map(k => [String(k).trim().toUpperCase(), k]));
        const _vigenteH = (sku, dia) => {
          const k = _idxVigH.get(String(sku || '').trim().toUpperCase()), lista = k ? _vigH[k] : null, d = String(dia || '').slice(0, 10);
          if (!Array.isArray(lista) || !d) return null;
          for (let i = lista.length - 1; i >= 0; i--) { const f = lista[i]; if (f && String(f.de) <= d && (!f.ate || d <= String(f.ate))) { const c = Number(f.custo); if (c > 0) return c; } }
          return null;
        };
        const _diaSP = (x) => { try { const t = new Date(x); return isNaN(t.getTime()) ? '' : t.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10); } catch (e) { return ''; } };
        const _hojeSP = _diaSP(Date.now());
        const _diaDaVenda = (h) => (h && h.venda_em && _diaSP(h.venda_em)) || String((h && (h.venda_dia || h.data)) || '').slice(0, 10) || (h && h.conferido_em && _diaSP(h.conferido_em)) || _hojeSP;
        const _cuH = (sk, dia) => { const v = _vigenteH(sk, dia); return v != null ? v : _doBanco(sk); };
        /* Codex #857 (P2): o conferido persiste venda_dia mas NAO venda_em; a venda nao bipada usa venda_em. Sem casar, o mesmo
           pedido mudava de custo ao ser bipado (data do Bling vs data do marketplace). Agora o pedido bipado herda a data da
           sua entrada em _vendas_dia (mesmo numero/id), a MESMA que o dashboard usa em prepararVendas(). */
        const _vbNum = new Map(), _vbId = new Map();
        for (const v of vendasB) { if (!v) continue; if (v.numero != null) _vbNum.set(String(v.numero), v); if (v.id != null) _vbId.set(String(v.id), v); }
        const _dataPedido = (h) => { const m = (h.numero != null && _vbNum.get(String(h.numero))) || (h.id != null && _vbId.get(String(h.id))) || null; return _diaDaVenda(m && m.venda_em ? Object.assign({}, h, { venda_em: m.venda_em }) : h); };
        for (const h of itens) if (Array.isArray(h.itens)) { const dH = _dataPedido(h); h.itens = h.itens.map(it => Object.assign({}, it, { custo: _cuH(it.sku, dH) })); }
        for (const v of vendasB) if (Array.isArray(v.it)) { const dV = _diaDaVenda(v); v.it = v.it.map(it => Object.assign({}, it, { custo: _cuH(it.sku, dV) })); }
      } catch (e) {}
      if (!admH9) {
        // camada estoquista: some o financeiro dos itens e a lista de vendas (só o modal 🕘 usa esta rota sem admin)
        const FIN9 = ['custo','margem','tarifa_ml','frete_ml','credito_ml','credito_fonte','frete_recebido','renda_canal','comissao','imposto','valor_produto','valor_nota','valor','vprod_nf','taxa_mkt','frete_mkt','logistica_ml','venda_em','dev_frete_retorno','ml_costs_v3'];   // Codex 4ª rodada: vprod_nf/taxa_mkt/frete_mkt também no TOPO do conferido persistido
        for (const it9 of itens) {
          for (const c9 of FIN9) { if (c9 in it9) delete it9[c9]; }
          // Codex PR#38 (2ª rodada): o financeiro TAMBÉM mora dentro de h.itens — o injetor de
          // custo-pronto acabou de pôr `custo` por linha, e o bipe grava valor_unit/valor_total
          if (Array.isArray(it9.itens)) it9.itens = it9.itens.map(li9 => { const o9 = Object.assign({}, li9); for (const c9 of ['custo','valor_unit','valor_total','valor','preco','vprod_nf','taxa_mkt','frete_mkt']) { if (c9 in o9) delete o9[c9]; } return o9; });
        }
        while (vendasB.length) vendasB.pop();
      }
      json(res, 200, { ok: true, total: Object.keys(conf).length, itens, reenvios, reenvio_direto: reenvioDireto, vendas_bling: vendasB });
      return true;
    }

    // BUSCAR PEDIDO por número (ou ID) em QUALQUER status — ao vivo no Bling.
    // Pra achar a NF de um pedido que não passou pelo Checkout Offline.
    /* 10/11 (plano, Fase 3 4d): /buscar-pedido foi pra FÁBRICA do painel (lib/checkout/fabrica-rotas-painel.js) — era
       igual aqui, na cópia da AMB e na da GOOD; agora é uma só, e as três passam por ela. */

    // 🔎 BUSCA GLOBAL DE PEDIDO E LUCRO — qualquer data, direto no Supabase (18/08).
    // O card do dashboard só filtrava a memória da página (cache de ~6 dias): pedido
    // antigo dava "nada encontrado" mesmo existindo no histórico — caso real: TikTok
    // 585044523947951326 de 15/07 (pedido 2200 da AMB, margem 87,77 no banco).
    // q SÓ DÍGITOS casa numero_loja/sku por igualdade (e numero_pedido quando cabe em
    // int4 — venda de marketplace tem 15-19 dígitos e estouraria a coluna, quebrando o
    // or= inteiro); q com letras casa sku/descricao por ilike. Agrupa por pedido e
    // devolve total e M.C. prontos do banco. Vírgula/parênteses/aspas saem do termo
    // porque quebram a sintaxe do or=() do PostgREST.
    if (method === 'GET' && p === R('buscar-lucro')) {
      const kB = lerChaveAdmin(req, urlObj);
      const sessB = validarSessao(req.headers['cookie']);
      if (!((process.env.ADMIN_KEY && kB === process.env.ADMIN_KEY) || (sessB && ehAdmin(sessB)))) { json(res, 404, { error: 'not found' }); return true; }
      const qB = Array.from(String((urlObj.searchParams && urlObj.searchParams.get('q')) || '').trim()).slice(0, 60).join('');   // Codex (P2, PR#128 r9): slice(0,60) corta no meio de emoji/caractere astral e o encodeURIComponent estoura URIError ANTES do try — 500 em vez de resultado. Cortar por CARACTERE, não por unidade UTF-16
      if (qB.length < 2) { json(res, 400, { ok: false, erro: 'use ?q= com 2+ caracteres' }); return true; }
      const _impB = require('./imposto-da-venda').criar(CACHE_DIR), ckB = 'bq|' + qB.toLowerCase() + (_impB.marca && '|' + _impB.marca);
      if (_histCache[ckB] && (Date.now() - _histCache[ckB].ts) < 120000) { json(res, 200, Object.assign({ cache: true }, _histCache[ckB].dados)); return true; }
      // Codex (P2, PR#128 r5): eu APAGAVA vírgula/parênteses/aspas do termo — "Kit (10 unidades)"
      // virava "Kit 10 unidades" e deixava de casar com o texto gravado, enquanto a busca em
      // memória (que não mexe no termo) continuava achando. Agora o termo vai INTEIRO, entre
      // aspas duplas, que é como o PostgREST aceita valor com vírgula/parêntese; só a aspa e a
      // contrabarra precisam de escape dentro delas. Sobra o controle de tamanho e de brancos.
      const limpoB = qB.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!limpoB) { json(res, 400, { ok: false, erro: 'termo inválido' }); return true; }
      const citaB = v => '"' + String(v).replace(/([\\"])/g, '\\$1') + '"';   // valor citado do PostgREST
      const { url: uB, key: kkB } = supaCfg(EMPRESA);
      if (!uB || !kkB) { json(res, 500, { ok: false, erro: 'Supabase não configurado' }); return true; }
      const HB = { apikey: kkB, Authorization: 'Bearer ' + kkB };
      // Codex (P1, PR#128): casar por SKU/descrição numa venda MULTI-ITEM devolvia só as
      // linhas que casaram — e a soma delas era apresentada como o total do PEDIDO,
      // subestimando receita e margem. Agora em DUAS FASES: (1) descobrir QUAIS pedidos
      // casam; (2) buscar TODAS as linhas desses pedidos e só então agregar.
      // Codex (P2, PR#128): termo numérico também busca por SUBSTRING em sku/descrição
      // (a UI promete "SKU · parte do título" — fragmento tipo "2200" de lumens sumia).
      // Os EXATOS (nº do pedido / venda do marketplace) vêm numa consulta separada e
      // entram PRIMEIRO na lista — 15 achados recentes por título nunca expulsam o
      // pedido exato que motivou a busca.
      /* 31/12: a busca acha também a venda devolvida ou cancelada que saiu da conta (lib/shopee-vendas-desfeitas), e diz isso: sumir com ela pareceria venda perdida */
      const _desfB = require('../vendas-fora-da-conta'), baseB = uB.replace(/\/+$/, '') + '/rest/v1/vendas_historico?empresa=' + _desfB.filtroDe(_desfB.empresasDe(EMPRESA));
      const eqB = encodeURIComponent(citaB(limpoB));            // valor exato, citado
      // Codex (P2, PR#128 r6): `_` `%` `*` no termo viravam CORINGA do ilike — SKU "ABC_1"
      // casava "ABCX1" e o lixo podia empurrar o SKU pedido pra fora das 400 linhas lidas.
      // A busca em memória trata esses caracteres ao pé da letra; aqui passa a tratar também.
      const likeB = encodeURIComponent(citaB('*' + limpoB.replace(/([\\%_*])/g, '\\$1') + '*'));
      const achouB = new Set();
      // Codex (P2, PR#128 r5): antes eu SÓ consultava sku/descrição se a fase de
      // identificadores não tivesse enchido as 15 vagas — buscar "ML" devolvia 15 pedidos
      // ML-… e nenhum produto, contrariando o "SKU · parte do título" que a tela promete.
      // Agora as três classes SEMPRE são consultadas e a cota é dividida na hora de montar:
      // exatos primeiro (assento garantido), depois id-fuzzy e produto se revezando.
      const puxaNums = async (filtro, lim) => {
        const out = [];
        const rN = await fetch(baseB + filtro + '&select=numero_pedido&order=data_venda.desc,numero_pedido.desc&limit=' + lim, { headers: HB });
        const ln = await _paginaOuFalha(rN, 0);   /* 14/10 (6.2): corpo ilegivel tambem e falha, nao "nada" */
        for (const l of ln) {
          const nk = l && l.numero_pedido != null ? String(l.numero_pedido) : '';
          if (nk && !out.includes(nk)) out.push(nk);
          if (out.length >= 60) break;
        }
        return out;
      };
      const numsB = [];
      const juntaB = nk => { if (nk && !achouB.has(nk) && numsB.length < 15) { achouB.add(nk); numsB.push(nk); } };
      let linhasB = [];
      try {
        // Codex r4: numero_pedido é TEXT no schema (o backfill grava 'ML-…'), então eq com
        // número longo é seguro — o guard de 9 dígitos só impedia achar pedido de nº comprido.
        const exatosB = await puxaNums('&or=(numero_pedido.eq.' + eqB + ',numero_loja.eq.' + eqB + ')', 200);
        // Codex (P2, PR#128 r5): venda marketplace-only de CARRINHO grava numero_pedido='ML-<oid>'
        // e numero_loja=<pack_id> — digitar o ID nativo do pedido não casava em NENHUM eq. A
        // substring em numero_pedido resolve (e vale pro ID da Amazon com hífen também).
        const idFuzzyB = await puxaNums('&or=(numero_pedido.ilike.' + likeB + ',numero_loja.ilike.' + likeB + ')', 300);
        const prodB = await puxaNums('&or=(sku.ilike.' + likeB + ',descricao.ilike.' + likeB + ')', 400);
        for (const nk of exatosB) juntaB(nk);                       // exato tem assento garantido
        for (let i = 0; i < Math.max(idFuzzyB.length, prodB.length) && numsB.length < 15; i++) {
          if (i < prodB.length) juntaB(prodB[i]);                   // produto e id-fuzzy se revezam,
          if (i < idFuzzyB.length) juntaB(idFuzzyB[i]);             // nenhuma classe fica zerada
        }
        if (numsB.length) {
          const camposB = 'empresa,numero_pedido,numero_loja,canal,data_venda,sku,descricao,quantidade,valor_produto,valor_nota,custo,comissao,frete_vendedor,imposto,margem,uf,comissao_fonte,frete_fonte';   // Codex r4: a GIRASSOL não tem credito_ml no vendas_historico (só a AMB grava/lê essa coluna) — selecioná-la faria o PostgREST responder 400 e TODA busca viraria 'histórico indisponível'
          const rB = await fetch(baseB + '&numero_pedido=in.(' + numsB.map(encodeURIComponent).join(',') + ')' +
                     '&select=' + camposB + '&order=data_venda.desc,numero_pedido.desc,sku.asc&limit=1000', { headers: HB });
          linhasB = await _paginaOuFalha(rB, 0);   /* 14/10 (6.2): HTTP de erro e corpo ilegivel = falha (o catch abaixo responde ok:false) */
        }
      } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
      const r2c = v => Math.round((Number(v) || 0) * 100) / 100;
      // Codex (P1, PR#128 r2): o historico-longo REPÕE o custo cadastrado depois do backfill
      // e RECALCULA o imposto com a alíquota atual do mês — a busca agregava os valores
      // CONGELADOS da linha e a M.C. divergia dos cards pro MESMO pedido. Mesma normalização.
      const _ccB = _comManual(readJson(path.join(CACHE_DIR, '_custos.json'), {}));
      const _cuB = sk => { const c = _custoDe(_ccB, sk); return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
      const _cfgB = readJson(path.join(CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
      linhasB = _madeira.completarLinhas(linhasB, _cfgB).linhas;   /* 19/12: a mesma comissão do MadeiraMadeira do agregado e da lista (a busca traz pedidos inteiros) */
      const _aliqB = mes => {
        const a = _cfgB.aliquotas && _cfgB.aliquotas[mes];
        /* 19/08: mês salvo como 0% era campo em BRANCO gravado por engano — zero não é
           alíquota, cai no padrão. */
        if (a != null && isFinite(Number(a)) && Number(a) > 0) return Number(a);
        return (DEFAULT_ALIQ_BK && DEFAULT_ALIQ_BK[mes] != null) ? Number(DEFAULT_ALIQ_BK[mes]) : null;
      };
      const _pctB = (l) => { const d = String(l.data_venda || '').slice(0, 10), i = _impB.da(d, l.uf); return i ? i.pct : _aliqB(d.slice(0, 7)); };   /* 01/01/2027: o Lucro Presumido, pelo estado — como no agregado */
      const porPed = new Map(), _freteRealB = new Set();
      for (const l of linhasB) {
        const nk = String(l.numero_pedido || '(sem número)');
        let g = porPed.get(nk);
        if (!g) { g = { numero: nk, numero_loja: l.numero_loja || null, canal: l.canal || null, data: String(l.data_venda || '').slice(0, 10), uf: l.uf || null, itens: [], vprod: 0, vnota: 0, custo: 0, comissao: 0, frete: 0, imposto: 0, credito: 0, mc: 0, mc_incompleta: false, sem_custo: false, financeiro: _fonteFin.REAL }; porPed.set(nk, g); }
        g.financeiro = _fonteFin.pior(g.financeiro, _fonteFin.pior(l.comissao_fonte, l.frete_fonte));   /* 16/11 (P1-4) */
        { const _s = _desfB.situacaoDaLinha(EMPRESA, l.empresa, l.canal); if (_s) { g.cancelado = 1; g.situacao_mkt = _s; } }
        const qLn = Number(l.quantidade) || 0, vnLn = Number(l.valor_nota) || 0;
        let cuLn = (l.custo == null ? null : Number(l.custo));
        if (cuLn == null) { const cx = _cuB(l.sku); if (cx != null) cuLn = cx * qLn; }
        const _imGravB = Number(l.imposto) || 0;
        let imLn = _imGravB;
        { const _aq = _pctB(l);
          if (_aq != null && vnLn > 0) { const _novo = Math.round(vnLn * _aq / 100 * 100) / 100;
            if (Math.abs(_novo - _imGravB) > 0.005) imLn = _novo; } }
        let mgLn = (l.margem == null ? null : Number(l.margem));
        if (mgLn != null) mgLn -= (imLn - _imGravB);                       // imposto recalculado: a margem acompanha
        if (mgLn != null && l.custo == null && cuLn != null) mgLn -= cuLn;  // margem gravada sem custo: desconta o reposto
        // Codex (P1, PR#128 r9): linha que foi pro banco ANTES de o SKU ter custo cadastrado tem
        // custo E margem nulos. Eu repunha o custo, mas os dois ajustes acima só agem em margem
        // já existente — a margem seguia nula, o pedido inteiro virava "incompleto" e a busca
        // mostrava "—" mesmo com o custo hoje disponível. Reconstrói pela MESMA fórmula do
        // backfill (index.js): valor_produto − custo − comissão − frete − imposto.
        /* 14/10 (parecer do Codex, 6.4): a mesma regra do agregado e da lista — só reconstrói com TODAS as
           parcelas conhecidas (comissão e frete gravados, imposto > 0, venda > 0); faltando uma, o pedido
           segue incompleto ("—") em vez de lucro inflado */
        if (mgLn == null && cuLn != null && (Number(l.valor_produto) || 0) > 0 && imLn > 0 &&
            _despesaConhecida(l.comissao) != null && _despesaConhecida(l.frete_vendedor) != null) {
          mgLn = Math.round(((Number(l.valor_produto) || 0) - cuLn - _despesaConhecida(l.comissao) - _despesaConhecida(l.frete_vendedor) - imLn) * 100) / 100;
        }
        else if (mgLn == null && cuLn != null && (Number(l.valor_produto) || 0) > 0 && imLn > 0 && _despesaConhecida(l.comissao) != null &&
                 _despesaConhecida(l.frete_vendedor) == null && String(l.canal || '').toLowerCase() === 'magalu') {
          /* Codex #689: Magalu sem frete gravado mas com o resto conhecido — entra sem o frete e o previsto (abaixo)
             o desconta; se o previsto não vier, sai e o pedido fica incompleto */
          mgLn = Math.round(((Number(l.valor_produto) || 0) - cuLn - _despesaConhecida(l.comissao) - imLn) * 100) / 100;
          g.mcPend = r2c((g.mcPend || 0) + mgLn);
        }
        g.itens.push({ sku: l.sku || '', descricao: l.descricao || '', qtd: qLn, valor: Number(l.valor_produto) || 0 });
        if (l.frete_fonte === 'real' && l.frete_vendedor != null) _freteRealB.add(nk);
        g.vprod = r2c(g.vprod + (Number(l.valor_produto) || 0));
        g.vnota = r2c(g.vnota + vnLn);
        if (cuLn != null) g.custo = r2c(g.custo + cuLn); else g.sem_custo = true;
        g.comissao = r2c(g.comissao + (Number(l.comissao) || 0));
        g.frete = r2c(g.frete + (Number(l.frete_vendedor) || 0));
        g.imposto = r2c(g.imposto + imLn);
        // (sem credito_ml aqui — ver comentário no camposB; g.credito fica 0 e a M.C. não soma crédito, igual ao resto do histórico da Girassol)
        if (mgLn == null) g.mc_incompleta = true; else g.mc = r2c(g.mc + mgLn);
      }
      // Codex (P1, PR#128): o historico-longo soma o credito_ml na margem — aqui a M.C.
      // saía sem o crédito e o detalhamento não reconciliava. Mesma regra dos cards agora.
      /* Codex #225 r3 (P1): a busca global mostra o MESMO frete que o Mês/Ano completa — pedido
         magalu sem NENHUM frete gravado ganha o previsto na 1ª linha que resolver (g.frete>0 já
         cobre a irmã com o frete do pedido, porque aqui o pedido chega inteiro e agrupado).
         Entra no frete e sai da M.C., como lá. Só os 15 exibidos — orçamento não vaza pro resto. */
      const gruposB = numsB.map(nk => porPed.get(nk)).filter(Boolean).slice(0, 15);
      const _freteMgB = _freteMagaluFabrica();
      for (const gB of gruposB) {
        /* Codex #689: linha que entrou sem o frete só vale se o previsto resolver; senão sai e o pedido fica incompleto */
        const _soltaPendB = () => { if (gB.mcPend) { gB.mc = r2c(gB.mc - gB.mcPend); gB.mc_incompleta = true; gB.mcPend = 0; } };
        if (String(gB.canal || '').toLowerCase() !== 'magalu' || gB.frete > 0 || _freteRealB.has(String(gB.numero || ''))) { _soltaPendB(); continue; }
        if (String(gB.numero || '') === '(sem número)') { _soltaPendB(); continue; }   // Codex #226 r3: grupo fundido não ganha estimativa
        const rB = await _freteMgB.porPedido(gB.canal, gB.itens, gB.data, gB.numero_loja);   // Codex r4: mesma decisão determinística das outras rotas
        if (!rB) _soltaPendB();
        if (rB) { gB.frete = r2c(gB.frete + rB.fp); if (!gB.mc_incompleta) gB.mc = r2c(gB.mc - rB.fp); }
      }
      /* 15/12 (Codex A097): a mesma tarifa do TikTok do agregado e da lista */
      { const _tkExtB = gruposB.some(g => String(g.canal || '').toLowerCase() === 'tiktok') ? _tkExtrato() : {};
        for (const gT of gruposB) {
          if (String(gT.numero || '') === '(sem número)') continue;
          const aj = _tkTarifaPedido({ canal: gT.canal, data: gT.data, loja: gT.numero_loja, vp: gT.vprod, vn: gT.vnota, q: gT.itens.reduce((a, i) => a + (Number(i.qtd) || 0), 0), co: gT.comissao }, _tkExtB);
          if (!aj) continue;
          gT.comissao = r2c(gT.comissao + aj.dif);
          if (!gT.mc_incompleta) gT.mc = r2c(gT.mc - aj.dif);   // pedido completo: todas as linhas têm margem
          gT.tarifa_tiktok = aj.origem;
          if (aj.origem === 'estimada') gT.financeiro = _fonteFin.pior(gT.financeiro, _fonteFin.ESTIMADO);   /* Codex #1346: o aviso de estimada */
        } }
      const _estornadasB = require('./mirakl-extrato').estornadas(EMPRESA);   /* 28/12: a tela separa a tarifa do que o portal devolveu ao cliente */
      /* só enquanto a venda está gravada com o estorno dentro: a refeita agora pelo Bling volta com a comissão pura até a próxima leitura do extrato */
      const _estornoB = (g) => { const e = g.numero_loja && _estornadasB.get(String(g.numero_loja)); return e && Math.abs(g.comissao - e.ficou) <= 0.05 ? e : undefined; };
      const pedidosB = gruposB
        .map(g => { const r = Object.assign({}, g, { estornado: _estornoB(g) }, { mc: g.mc_incompleta ? null : Math.round((g.mc + g.credito) * 100) / 100 }); delete r.mcPend; return r; });
      const dadosB = { ok: true, q: qB, pedidos: pedidosB, linhas_lidas: linhasB.length, pedidos_achados: porPed.size };
      if (_freteMgB.pendentes() === 0) _histCache[ckB] = { ts: Date.now(), dados: dadosB };   // parcial não congela (Codex r3)
      json(res, 200, dadosB);
      return true;
    }

    return false;   // não é rota de histórico
  };
}

module.exports = { _paginaComPrazo, PRAZO_PAGINA_MS, PRAZO_LEITURA_MS, rotasHistorico, janelaDaPrevisao, TETO_PREVISAO };
