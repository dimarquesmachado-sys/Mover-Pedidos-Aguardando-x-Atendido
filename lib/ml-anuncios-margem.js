'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-anuncios-margem.js — A MARGEM DE CADA ANÚNCIO DO ML NO PREÇO DE HOJE (25/12/2026; docs/NORTE-INDICADORES-ML.md, passo 2).

   Junta a foto dos anúncios (lib/ml-anuncios-leitura) com o custo do dashboard e a alíquota do mês. A conta é a mesma dos agentes de preço
   (lib/ml-margem-no-preco): sobra = preço − custo − tarifa do ML − frete − imposto, de UMA unidade. Uma linha por anúncio e SKU.
   Só disco: abrir a tela não chama ninguém. O que falta é dito (`falta`), nunca número pela metade.
   NÃO ESTÁ NA CONTA (vai na tela): Ads, afiliados, devolução, embalagem, armazenagem do Full, despesa fixa e a entrega pelo Flex.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const LEITURA = require('./ml-anuncios-leitura'), MLM = require('./ml-margem-no-preco'), CUSTO = require('./custo');
const { lerAliquota, mesSP } = require('./agente-preco-margem');
const PISO_FRETE_GRATIS = 79;
const FALTA = [[/^custo/, 'o custo do produto'], [/^aliquota/, 'a alíquota do imposto'], [/flex_fica_pra_depois/, 'a conta do Flex'], [/sem_o_peso/, 'o peso cobrado (nenhuma venda dele com 1 unidade pra saber)'],
  [/qual_tabela/, 'saber qual tabela de frete vale (só há venda dele abaixo de R$ 79)'], [/reputacao/, 'a reputação da conta'], [/^frete/, 'o frete desta logística'], [/^tarifa/, 'a tarifa do ML'], [/^preco/, 'o preço de hoje']];
const emPortugues = (f) => (FALTA.find(([re]) => re.test(f)) || [null, f])[1];

/* a alíquota do mês; sem ela, a do último mês lançado (o dono, 25/12: "dá pra usar o do último mês salvo") → { valor, fonte, mes } */
function aliquotaDeAgora(dir, agora) {
  const mes = mesSP(agora);
  for (let n = 0; n <= 12; n++) { const m = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 - n, 15)).toISOString().slice(0, 7), a = lerAliquota(dir, m); if (a.valor != null) return { valor: a.valor, fonte: a.fonte, mes: m }; }
  return { valor: null, fonte: 'padrao', mes: null };
}
/* o custo do dashboard hoje: o da linha do tempo; sem faixa, o atual com os lançados à mão e o de-para (a regra da casa: lib/custo) */
function custoDe(dir, readJson, dia) {
  /* cada arquivo é lido UMA vez por conta (a linha do tempo tem milhares de SKUs: relida por anúncio, segurava o servidor — Codex #1833) */
  const lidos = new Map(), umaVez = (a, pad) => { if (!lidos.has(a)) lidos.set(a, readJson(a, pad)); return lidos.get(a); };
  const ctx = { CACHE_DIR: dir, readJson: umaVez, path, fs }, atual = CUSTO.comCustosManuais(ctx, umaVez(path.join(dir, '_custos.json'), {}) || {}), linhaDoTempo = umaVez(path.join(dir, '_custos-vigencia.json'), {}) || {};
  const chaves = (m) => { const i = new Map(); for (const k of Object.keys(m)) { const K = k.trim().toUpperCase(); if (!i.has(K)) i.set(K, k); } return (s) => (Object.hasOwn(m, s) ? s : i.get(s.trim().toUpperCase())); }, noTempo = chaves(linhaDoTempo), noAtual = chaves(atual);
  return (sku) => { const kt = noTempo(sku), v = kt === undefined ? null : CUSTO.custoVigenteEm(ctx, kt, dia); if (v > 0) return Math.round(v * 100) / 100; const ka = noAtual(sku), r = ka === undefined ? null : atual[ka], c = r && Number(r.custo); return c > 0 ? Math.round(c * 100) / 100 : null; };
}

/** o: { foto, custo(sku) → reais | null, aliquota: { valor, fonte }, piso_pct? } → [{ anuncio, sku, …, ok, sobra, sobra_pct, partes, situacao, falta }] — a pior primeiro, as sem conta no fim */
function linhas(o) {
  const l = [];
  /* a tabela do frete: a que as vendas do SKU provam; sem prova, só serve se as duas derem o mesmo neste preço → true | false | undefined (não sei) */
  const especial = (p, a, rapido) => { if (!p) return false; if (p.tabela) return p.tabela === 'especial';
    const v = [false, true].map((e) => MLM.freteDaTabela({ pesoG: p.peso_g, preco: a.preco, nivel: o.foto.nivel, logistica: a.logistica, rapido, especial: e })); return v[0].ok && v[1].ok && v[0].valor !== v[1].valor ? undefined : false; };
  for (const a of o.foto.anuncios) {
    const base = { anuncio: a.id, titulo: a.titulo, foto: a.foto, tipo: MLM.TIPOS[a.tipo] || null, logistica: MLM.LOGISTICAS_DA_TABELA[a.logistica] || (a.logistica === 'self_service' ? 'Flex' : null), tambem_flex: a.flex === true && a.logistica !== 'self_service',
      preco: a.preco, preco_cheio: a.preco_cheio > a.preco ? a.preco_cheio : null };
    for (const sku of a.skus) {
      const p = o.foto.pesos[sku.toUpperCase()] || null, rapido = a.frete_gratis === true && a.preco < PISO_FRETE_GRATIS, esp = a.preco == null ? false : especial(p, a, rapido);
      let m = a.preco == null ? { ok: false, falta: ['preco'] } : MLM.margemNoPreco({ preco: a.preco, custo: o.custo(sku), aliquota: o.aliquota, tipo: a.tipo, logistica: a.logistica, resposta: o.foto.tarifas[LEITURA.chaveTarifa(a)] || null,
        pesoG: p ? p.peso_g : null, nivel: o.foto.nivel, rapido, especial: esp === true });
      if (esp === undefined) m = { ok: false, falta: (m.falta || []).concat('qual_tabela_de_frete') };
      const x = Object.assign({ sku }, base, { ok: m.ok });
      if (m.ok) Object.assign(x, { sobra: m.mc, sobra_pct: m.mc_pct, partes: { custo: m.componentes.custo, tarifa: m.componentes.tarifa, frete: m.componentes.frete, imposto: m.componentes.imposto }, peso_duvida: p.de_acordo < p.vendas,
        situacao: m.mc < 0 ? 'prejuizo' : o.piso_pct != null && m.mc_pct < o.piso_pct ? 'abaixo' : 'ok' });
      else Object.assign(x, { situacao: 'sem_conta', falta: [...new Set(m.falta.map(emPortugues))] });
      l.push(x);
    }
    if (a.sem_sku) l.push(Object.assign({ sku: null }, base, { ok: false, situacao: 'sem_conta', falta: [a.skus.length ? 'o SKU de ' + a.sem_sku + ' variação(ões)' : 'o SKU no anúncio'] }));
  }
  return l.sort((x, y) => (y.ok - x.ok) || (x.ok ? x.sobra_pct - y.sobra_pct : 0) || (x.anuncio < y.anuncio ? -1 : 1));
}

/** Pra tela. o: { empresa, CACHE_DIR, readJson, agora?, piso_pct? } → { autorizada, rodando, tentativa, lido_em, dia, aliquota, piso_pct, resumo, linhas } */
function montar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, e = LEITURA.estado(o.CACHE_DIR), base = { autorizada: LEITURA.autorizada(o.empresa), rodando: LEITURA.rodando(o.CACHE_DIR), tentativa: e.tentativa, piso_pct: o.piso_pct == null ? null : o.piso_pct };
  if (!e.foto) return Object.assign(base, { dia: null, lido_em: null, resumo: null, linhas: [] });
  const dia = new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), aliquota = aliquotaDeAgora(o.CACHE_DIR, agora);
  const l = linhas({ foto: e.foto, custo: custoDe(o.CACHE_DIR, o.readJson, dia), aliquota, piso_pct: o.piso_pct }), conta = (s) => l.filter((x) => x.situacao === s).length,
    distintos = (s) => new Set(l.filter((x) => x.situacao === s).map((x) => x.anuncio)).size;   /* o anúncio com 10 variações é UM anúncio no aviso (Codex #1833) */
  return Object.assign(base, { dia: e.foto.dia, lido_em: e.foto.lido_em, aliquota: { valor: aliquota.valor, mes: aliquota.mes, de_outro_mes: aliquota.mes !== null && aliquota.mes !== mesSP(agora) }, nao_lidos: e.foto.nao_lidos.length,
    resumo: { anuncios: e.foto.anuncios.length, linhas: l.length, com_conta: l.filter((x) => x.ok).length, prejuizo: conta('prejuizo'), abaixo: conta('abaixo'), sem_conta: conta('sem_conta'), anuncios_prejuizo: distintos('prejuizo'), anuncios_abaixo: distintos('abaixo') }, linhas: l });
}

module.exports = { montar, linhas, aliquotaDeAgora, custoDe };
