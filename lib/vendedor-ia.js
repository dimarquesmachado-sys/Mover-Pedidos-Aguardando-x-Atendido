'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   VENDEDOR PILOTO — A IA HÍBRIDA, DESLIGADA (15/12/2026). Etapa 4 da revisão consolidada do ChatGPT (14/12), trazida pelo
   dono: "Manter a inteligência artificial desligada durante as etapas iniciais. … A IA deverá possuir orçamento próprio,
   controle de custo por chamada, por produto e por vendedor, limite diário e mensal, identificação do modelo,
   versionamento das instruções, placar próprio de calibração e chave de desligamento independente. Nenhuma API paga
   deverá ser habilitada sem orçamento aprovado pelo proprietário."

   O ESQUELETO, SEM CHAMAR NINGUÉM. A IA (quando existir) PROPÕE por cima do algoritmo; o servidor CONFERE e DECIDE:
     · a proposta tem formato FIXO (estratégia da lista do vendedor, hipótese, confiança, justificativa) — fora dele, é
       descartada; a IA nunca escreve número de preço ou verba: quem calcula é o vendedor e quem autoriza é a gaiola;
     · antes de cada chamada, o orçamento da IA (dia e mês, em reais) é conferido e RESERVADO; sem folga, não chama;
     · cada chamada fica no livro de custos com o modelo, a versão das instruções, o produto e o vendedor;
     · a CHAVE: ligada só com `VENDEDOR_IA=ligada` no ambiente E o orçamento aprovado na configuração — qualquer um dos
       dois faltando, a IA está desligada. Nesta fase só existe o transporte SIMULADO (`criar()` recusa outro): ligar a IA
       de verdade é outra etapa, com o orçamento aprovado pelo dono;
     · o placar de calibração da IA é SEPARADO: a proposta dela vai pro diário marcada `origem: 'ia'`, e o acerto dela é
       medido contra o do algoritmo — nunca misturado.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');
const path = require('path');
const EMPRESAS = require('./empresas');
const { ESTRATEGIAS } = require('./vendedor-piloto');

const PASTA = 'agentes-preco';
const CONFIANCAS = ['alta', 'media', 'baixa'];
const TETO_TEXTO = 600;
/* o que a IA pode propor: as estratégias do vendedor (menos as que não são decisão) */
const PROPONIVEIS = ESTRATEGIAS.filter((e) => !['FORA_DA_LISTA', 'FALTAM_DADOS'].includes(e));

function _n(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function _r(v) { return Math.round(v * 10000) / 10000; }
function _chave(e) { const c = e ? EMPRESAS.canonico(String(e)) : null; return c ? String(c) : ''; }
function _diaSP(t) { return new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
/* uma chamada por vez por empresa: duas rodadas juntas não podem ver a mesma folga do orçamento (como a gaiola da verba) */
const _filas = new Map();
function _naFila(chave, fn) {
  const antes = _filas.get(chave) || Promise.resolve();
  const vez = antes.then(fn, fn);
  _filas.set(chave, vez.catch(() => {}));
  return vez;
}
function arquivoCustos(dir) { return path.join(String(dir || ''), PASTA, 'vendedor-ia-custos.jsonl'); }

/** A chave: ligada só com o ambiente E o orçamento aprovado. Devolve { ligada, motivo }. */
function estado(cfg, env) {
  const e = env || {};
  const c = cfg || {};
  if (String(e.VENDEDOR_IA || '').trim().toLowerCase() !== 'ligada') return { ligada: false, motivo: 'chave desligada (VENDEDOR_IA)' };
  const o = c.orcamento_ia;
  if (!o || !(_n(o.dia) > 0) || !(_n(o.mes) > 0) || o.mes < o.dia || typeof o.aprovado_por !== 'string' || !o.aprovado_por.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(o.aprovado_em || ''))) {
    return { ligada: false, motivo: 'sem orçamento de IA aprovado pelo dono (dia, mês, quem aprovou e quando)' };
  }
  if (typeof c.modelo !== 'string' || !c.modelo || typeof c.versao_instrucoes !== 'string' || !c.versao_instrucoes) return { ligada: false, motivo: 'sem modelo ou sem versão das instruções' };
  return { ligada: true, motivo: '' };
}

/** A proposta da IA conferida contra o formato fixo. Devolve { ok, proposta | motivo }. */
function conferirProposta(p, skusPermitidos) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, motivo: 'proposta fora do formato' };
  const extras = Object.keys(p).filter((k) => !['sku', 'estrategia', 'hipotese', 'confianca', 'justificativa'].includes(k));
  /* número de preço/verba vindo da IA é recusado: quem calcula é o vendedor; quem autoriza, a gaiola */
  if (extras.length) return { ok: false, motivo: 'campo fora do formato: ' + extras.join(',') };
  if (typeof p.sku !== 'string' || !(skusPermitidos || []).includes(p.sku)) return { ok: false, motivo: 'SKU fora da lista liberada' };
  if (!PROPONIVEIS.includes(p.estrategia)) return { ok: false, motivo: 'estratégia fora da lista do vendedor' };
  if (!CONFIANCAS.includes(p.confianca)) return { ok: false, motivo: 'confiança fora de alta/media/baixa' };
  for (const k of ['hipotese', 'justificativa']) if (typeof p[k] !== 'string' || !p[k].trim() || p[k].length > TETO_TEXTO) return { ok: false, motivo: k + ' vazia ou longa demais' };
  return { ok: true, proposta: { sku: p.sku, estrategia: p.estrategia, hipotese: p.hipotese.trim(), confianca: p.confianca, justificativa: p.justificativa.trim(), origem: 'ia' } };
}

function _lerCustos(dir) {
  let txt;
  try { txt = fs.readFileSync(arquivoCustos(dir), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return []; throw e; }
  const out = [];
  for (const l of txt.split('\n')) {
    if (!l.trim()) continue;
    let o = null;
    try { o = JSON.parse(l); } catch (e) { o = null; }
    /* custo ilegível (JSON cortado, valor estragado, zero ou negativo) não pode sumir nem virar zero: a linha ruim conta
       como gasto DESCONHECIDO e trava novas chamadas até o livro ser conferido (Codex #1326) */
    /* e a data tem que ser um dia de verdade: custo com data estragada não entraria em dia nem em mês (Codex #1326) */
    if (o && _n(o.custo) != null && o.custo > 0 && typeof o.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.dia)) out.push(o);
    else out.push({ dia: o && typeof o.dia === 'string' ? o.dia : '?', custo: null });
  }
  return out;
}

/** Quanto a IA já gastou (dia e mês, da empresa) — com `desconhecido` se alguma linha não fecha. */
function gasto(dir, agora) {
  const hoje = _diaSP(agora), mes = hoje.slice(0, 7);
  const linhas = _lerCustos(dir);
  const desconhecido = linhas.some((l) => l.custo == null);
  const soma = (f) => _r(linhas.filter((l) => l.custo != null && f(l)).reduce((t, l) => t + l.custo, 0));
  return { dia: soma((l) => l.dia === hoje), mes: soma((l) => l.dia.slice(0, 7) === mes), desconhecido };
}

/**
 * o: { empresa, dir, config (com orcamento_ia, modelo, versao_instrucoes, custo_estimado_chamada), env, modo: 'simulado',
 *      transporte: async ({ modelo, versao_instrucoes, entrada }) => { propostas: [...], custo } }
 */
function criar(o) {
  const x = o || {};
  const empresa = _chave(x.empresa);
  if (!empresa) throw new Error('IA do vendedor: empresa fora do cadastro: ' + x.empresa);
  if (x.modo !== 'simulado') throw new Error('IA do vendedor: só o modo SIMULADO existe nesta fase — chamar uma API paga precisa do orçamento aprovado pelo dono');
  if (typeof x.transporte !== 'function') throw new Error('IA do vendedor: sem o transporte simulado');
  const cfg = x.config || {};

  return {
    empresa,
    estado: () => estado(cfg, x.env),
    /**
     * Pede propostas pra um produto. p: { sku, vendedor, skus_permitidos, entrada (os números do cartão, sem dado pessoal), agora }
     * Devolve { chamou, motivo?, propostas: [conferidas], descartadas: [{ motivo }], custo }.
     */
    propor(p) { return _naFila(empresa, () => _propor(p)); },
  };

  async function _propor(p) {
      const q = p || {};
      const agora = typeof q.agora === 'number' ? q.agora : Date.now();
      const st = estado(cfg, x.env);
      if (!st.ligada) return { chamou: false, motivo: st.motivo, propostas: [], descartadas: [], custo: 0 };
      const est = _n(cfg.custo_estimado_chamada);
      if (!(est > 0)) return { chamou: false, motivo: 'sem o custo estimado por chamada', propostas: [], descartadas: [], custo: 0 };
      const g = gasto(x.dir, agora);
      if (g.desconhecido) return { chamou: false, motivo: 'o livro de custos da IA tem linha ilegível: conferir antes de gastar mais', propostas: [], descartadas: [], custo: 0 };
      /* a soma em reais é arredondada antes de comparar: R$ 0,20 + R$ 0,10 cabe num teto de R$ 0,30 (Codex #1326) */
      if (_r(g.dia + est) > cfg.orcamento_ia.dia || _r(g.mes + est) > cfg.orcamento_ia.mes) return { chamou: false, motivo: 'sem folga no orçamento da IA (dia R$ ' + g.dia + ' / mês R$ ' + g.mes + ')', propostas: [], descartadas: [], custo: 0 };
      let resp, erro = null;
      try { resp = await x.transporte({ modelo: cfg.modelo, versao_instrucoes: cfg.versao_instrucoes, entrada: q.entrada }); } catch (e) { erro = String(e && e.message || e); }
      /* o custo é gravado SEMPRE (mesmo com erro): sem o custo real da resposta, vale o estimado — nunca zero */
      /* custo real só se for POSITIVO: zero ou ausente vale o estimado — senão o orçamento nunca andaria (Codex #1326) */
      const real = !!(resp && _n(resp.custo) != null && resp.custo > 0);
      const custo = real ? resp.custo : est;
      const linha = { em: new Date(agora).toISOString(), dia: _diaSP(agora), empresa, sku: q.sku || null, vendedor: q.vendedor || 'Piloto',
        modelo: cfg.modelo, versao_instrucoes: cfg.versao_instrucoes, custo, estimado: !real, erro };
      fs.mkdirSync(path.dirname(arquivoCustos(x.dir)), { recursive: true });
      fs.appendFileSync(arquivoCustos(x.dir), JSON.stringify(linha) + '\n');
      if (erro) return { chamou: true, motivo: 'a IA não respondeu: ' + erro, propostas: [], descartadas: [], custo };
      const brutas = resp && Array.isArray(resp.propostas) ? resp.propostas : [];
      const propostas = [], descartadas = [];
      for (const b of brutas) { const c = conferirProposta(b, q.skus_permitidos); if (c.ok) propostas.push(c.proposta); else descartadas.push({ motivo: c.motivo }); }
      if (!Array.isArray(resp && resp.propostas)) descartadas.push({ motivo: 'resposta sem a lista de propostas' });
      return { chamou: true, propostas, descartadas, custo };
  }
}

/** O custo da IA por produto e por vendedor (do livro), pra o placar e pro dono. */
function custos(dir, opcoes) {
  const o = opcoes || {};
  const linhas = _lerCustos(dir).filter((l) => (!o.de || l.dia >= o.de) && (!o.ate || l.dia <= o.ate));
  /* soma tudo e arredonda só no fim: arredondar a cada parcela apagaria custos pequenos (Codex #1326) */
  const porSku = {}, porVendedor = {};
  for (const l of linhas) {
    if (l.custo == null) continue;
    porSku[l.sku || '?'] = (porSku[l.sku || '?'] || 0) + l.custo;
    porVendedor[l.vendedor || '?'] = (porVendedor[l.vendedor || '?'] || 0) + l.custo;
  }
  for (const m of [porSku, porVendedor]) for (const k of Object.keys(m)) m[k] = _r(m[k]);
  return { chamadas: linhas.length, total: linhas.some((l) => l.custo == null) ? null : _r(linhas.reduce((t, l) => t + l.custo, 0)), por_sku: porSku, por_vendedor: porVendedor };
}

module.exports = { criar, estado, conferirProposta, gasto, custos, arquivoCustos, PROPONIVEIS };
