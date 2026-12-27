'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-anuncios-margem.js — A MARGEM DE CADA ANÚNCIO DO ML NO PREÇO DE HOJE (25/12/2026; docs/NORTE-INDICADORES-ML.md, passo 2).

   Junta a foto dos anúncios (lib/ml-anuncios-leitura) com o custo do dashboard e a alíquota do mês. A conta é a mesma dos agentes de preço
   (lib/ml-margem-no-preco): sobra = preço − custo − tarifa do ML − frete − imposto, de UMA unidade. Uma linha por anúncio e SKU.
   Só disco: abrir a tela não chama ninguém. O que falta é dito (`falta`), nunca número pela metade.
   PELO FLEX a conta é outra (motoboy, tarifa fixa, o que o ML paga): vai à parte, em `flex` (lib/ml-margem-no-preco › margemNoFlex), no anúncio que também
   entrega por ele. Medido em 25/12: 98 de 672 vendas de 1 unidade da AMBTotal saíram pelo Flex, e nas lâmpadas a sobra foi a zero.
   NÃO ESTÁ NA CONTA (vai na tela): Ads, afiliados, devolução, embalagem, armazenagem do Full e despesa fixa.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const LEITURA = require('./ml-anuncios-leitura'), MLM = require('./ml-margem-no-preco'), CUSTO = require('./custo');
const { lerAliquota, mesSP } = require('./agente-preco-margem');
const PISO_FRETE_GRATIS = 79;
const FALTA = [[/^custo/, 'o custo do produto'], [/^aliquota/, 'a alíquota do imposto'], [/flex_fica_pra_depois/, 'outra entrega além do Flex'], [/peso_do_flex/, 'o peso dele (não há venda pra saber)'], [/sem_o_peso/, 'o frete (o Mercado Livre não respondeu, e não há venda dele pra saber)'],
  [/qual_tabela/, 'saber qual tabela de frete vale (o que se sabe dele é abaixo de R$ 79)'], [/reputacao/, 'a reputação da conta'], [/^frete/, 'o frete desta logística'], [/^tarifa/, 'a tarifa do ML'], [/^preco/, 'o preço de hoje']];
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

/* o motoboy do Flex do ML na ⚙️ da empresa; nunca salvo = 12, o mesmo padrão do histórico (lib/checkout/backfill-motor) */
function motoboyDe(dir, readJson) { const v = ((readJson(path.join(dir, '_config-fiscal.json'), {}) || {}).flex || {}).ml, n = v == null || v === '' ? 12 : Number(v); return Number.isFinite(n) && n >= 0 ? n : 12; }
const noFlex = (x) => !!(x.flex && x.flex.ok && x.flex.de < 0);

/** o: { foto, custo(sku) → reais | null, aliquota: { valor, fonte }, piso_pct?, piso_rs?, motoboy? } → [{ anuncio, sku, …, ok, sobra, sobra_pct, partes, situacao, falta }] — a pior primeiro, as sem conta no fim */
function linhas(o) {
  const l = [];
  /* a tabela do frete: a que as vendas do SKU provam; sem prova, só serve se as duas derem o mesmo neste preço → true | false | undefined (não sei) */
  const especial = (p, a, rapido) => { if (!p) return false; if (p.tabela) return p.tabela === 'especial';
    const v = [false, true].map((e) => MLM.freteDaTabela({ pesoG: p.peso_g, preco: a.preco, nivel: o.foto.nivel, logistica: a.logistica, rapido, especial: e })); return v[0].ok && v[1].ok && v[0].valor !== v[1].valor ? undefined : false; };
  /* o peso cobrado: o das vendas, se todas dizem o mesmo; senão, o que o ML responde do anúncio (de um produto só: a resposta é do anúncio, não da variação) */
  const pesoDe = (a, sku) => { const v = o.foto.pesos[sku.toUpperCase()] || null, f = a.skus.length === 1 && !a.sem_sku ? (o.foto.fretes || {})[a.id] : null, ml = f && f.peso_g ? { peso_g: f.peso_g, tabela: f.tabela, vendas: 0, de_acordo: 0 } : null; return v && v.de_acordo === v.vendas && (v.tabela || !ml) ? v : ml || v; };
  /* 27/12: o kit que ainda não vendeu e de quem o ML responde um frete que não é o dele (as lâmpadas de 7 e de 9: R$ 7,75, o mesmo a R$ 67,90 e a R$ 89,90). SKU "NxPRODUTO": o peso cobrado é o dos
     kits do MESMO produto logo abaixo e logo acima dele, e só quando as vendas dos dois provam a mesma faixa de peso e a mesma tabela. É estimativa, e vai dita (`frete_kits`) — nunca média. */
  const KIT = /^(\d{1,4})X(.+)$/, pelosKits = (sku) => { const k = KIT.exec(sku.trim().toUpperCase()); if (!k) return null; let abaixo = null, acima = null;
    for (const [s, v] of Object.entries(o.foto.pesos)) { const q = KIT.exec(s); if (!q || q[2] !== k[2] || !(v.peso_g > 0) || v.de_acordo !== v.vendas) continue; const n = +q[1];
      if (n < +k[1] && (!abaixo || n > abaixo.n)) abaixo = { n, v }; if (n > +k[1] && (!acima || n < acima.n)) acima = { n, v }; }
    if (!abaixo || !acima || abaixo.v.peso_g !== acima.v.peso_g || (abaixo.v.tabela && acima.v.tabela && abaixo.v.tabela !== acima.v.tabela)) return null;
    return { peso_g: abaixo.v.peso_g, tabela: abaixo.v.tabela || acima.v.tabela, vendas: 0, de_acordo: 0, kits: [abaixo.n, acima.n] }; };
  const semPeso = (a) => { const f = (o.foto.fretes || {})[a.id]; return !o.foto.fretes ? 'o frete (entra na próxima leitura)' : a.skus.length > 1 || a.sem_sku ? 'o frete desta variação (não há venda dela pra saber)' : f && f.valor ? 'o frete (o Mercado Livre respondeu R$ ' + f.valor.toFixed(2).replace('.', ',') + ', que não bate com a tabela dele)' : null; };
  for (const a of o.foto.anuncios) {
    const base = { anuncio: a.id, titulo: a.titulo, foto: a.foto, tipo: MLM.TIPOS[a.tipo] || null, logistica: MLM.LOGISTICAS_DA_TABELA[a.logistica] || (a.logistica === 'self_service' ? 'Flex' : null), tambem_flex: a.flex === true && a.logistica !== 'self_service',
      preco: a.preco, preco_cheio: a.preco_cheio > a.preco ? a.preco_cheio : null, estoque: a.skus.length === 1 && !a.sem_sku && Number.isInteger(a.estoque) ? a.estoque : null };   /* (com variações, o número do ML é a soma delas: não é o do SKU) */
    for (const sku of a.skus) {
      const p = pesoDe(a, sku) || pelosKits(sku), rapido = a.frete_gratis === true && a.preco < PISO_FRETE_GRATIS, esp = a.preco == null ? false : especial(p, a, rapido);
      let m = a.preco == null ? { ok: false, falta: ['preco'] } : MLM.margemNoPreco({ preco: a.preco, custo: o.custo(sku), aliquota: o.aliquota, tipo: a.tipo, logistica: a.logistica, resposta: o.foto.tarifas[LEITURA.chaveTarifa(a)] || null,
        pesoG: p ? p.peso_g : null, nivel: o.foto.nivel, rapido, especial: esp === true });
      if (esp === undefined) m = { ok: false, falta: (m.falta || []).concat('qual_tabela_de_frete') };
      const x = Object.assign({ sku }, base, { ok: m.ok }, o.foto.ultimas ? { ultima_venda: o.foto.ultimas[sku.trim().toUpperCase()] || null } : {});   /* (null: nenhuma nos dias lidos) */
      if (m.ok) Object.assign(x, { sobra: m.mc, sobra_pct: m.mc_pct, partes: { custo: m.componentes.custo, tarifa: m.componentes.tarifa, frete: m.componentes.frete, imposto: m.componentes.imposto }, peso_duvida: p.de_acordo < p.vendas, frete_kits: p.kits || null,
        situacao: m.mc < 0 ? 'prejuizo' : (o.piso_pct != null && m.mc_pct < o.piso_pct) || (o.piso_rs != null && m.mc < o.piso_rs) ? 'abaixo' : 'ok' });
      else Object.assign(x, { situacao: 'sem_conta', falta: [...new Set(m.falta.map((q) => (/sem_o_peso/.test(q) && semPeso(a)) || emPortugues(q)))] });
      if (a.flex === true || a.logistica === 'self_service') {
        const t = o.foto.tarifas[LEITURA.chaveTarifa(a, 'self_service')], f = a.preco == null ? { ok: false, falta: ['preco'] } : MLM.margemNoFlex({ preco: a.preco, custo: o.custo(sku), aliquota: o.aliquota, tipo: a.tipo, resposta: t || null, pesoG: p ? p.peso_g : null, motoboy: o.motoboy == null ? 12 : o.motoboy, frete_gratis: a.frete_gratis });
        x.flex = f.ok ? f : { ok: false, falta: t === undefined && a.preco != null ? ['a tarifa do Flex (entra na próxima leitura)'] : [...new Set(f.falta.map(emPortugues))] };
      }
      l.push(x);
    }
    if (a.sem_sku) l.push(Object.assign({ sku: null }, base, { ok: false, situacao: 'sem_conta', falta: [a.skus.length ? 'o SKU de ' + a.sem_sku + ' variação(ões)' : 'o SKU no anúncio'] }));
  }
  return l.sort((x, y) => (y.ok - x.ok) || (x.ok ? x.sobra_pct - y.sobra_pct : 0) || (x.anuncio < y.anuncio ? -1 : 1));
}

/** Pra tela. o: { empresa, CACHE_DIR, readJson, agora?, piso_pct?, piso_rs? } → { autorizada, rodando, tentativa, lido_em, dia, aliquota, piso_pct, piso_rs, motoboy, resumo, linhas } */
function montar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, e = LEITURA.estado(o.CACHE_DIR), base = { autorizada: LEITURA.autorizada(o.empresa), rodando: LEITURA.rodando(o.CACHE_DIR), tentativa: e.tentativa, cortada: LEITURA.cortada(o.CACHE_DIR), piso_pct: o.piso_pct == null ? null : o.piso_pct, piso_rs: o.piso_rs == null ? null : o.piso_rs, motoboy: motoboyDe(o.CACHE_DIR, o.readJson), dias_de_venda: LEITURA.DIAS_DE_VENDA };
  if (!e.foto) return Object.assign(base, { dia: null, lido_em: null, resumo: null, linhas: [] });
  const dia = new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), aliquota = aliquotaDeAgora(o.CACHE_DIR, agora);
  const l = linhas({ foto: e.foto, custo: custoDe(o.CACHE_DIR, o.readJson, dia), aliquota, piso_pct: o.piso_pct, piso_rs: o.piso_rs, motoboy: base.motoboy }), conta = (s) => l.filter((x) => x.situacao === s).length,
    distintos = (s) => new Set(l.filter((x) => x.situacao === s).map((x) => x.anuncio)).size;   /* o anúncio com 10 variações é UM anúncio no aviso (Codex #1833) */
  return Object.assign(base, { dia: e.foto.dia, lido_em: e.foto.lido_em, aliquota: { valor: aliquota.valor, mes: aliquota.mes, de_outro_mes: aliquota.mes !== null && aliquota.mes !== mesSP(agora) }, nao_lidos: e.foto.nao_lidos.length, frete_erro: e.foto.frete_erro || null,
    resumo: { anuncios: e.foto.anuncios.length, linhas: l.length, com_conta: l.filter((x) => x.ok).length, prejuizo: conta('prejuizo'), abaixo: conta('abaixo'), sem_conta: conta('sem_conta'), anuncios_prejuizo: distintos('prejuizo'), anuncios_abaixo: distintos('abaixo'), flex_prejuizo: l.filter(noFlex).length, anuncios_flex_prejuizo: new Set(l.filter(noFlex).map((x) => x.anuncio)).size }, linhas: l });
}

module.exports = { montar, linhas, aliquotaDeAgora, custoDe, motoboyDe };
