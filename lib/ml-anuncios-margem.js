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
const LEITURA = require('./ml-anuncios-leitura'), MLM = require('./ml-margem-no-preco'), CUSTO = require('./custo'), ATACADO = require('./ml-margem-atacado'), REGRA = require('./ml-atacado-regra');
/* onde cada faixa de peso da tabela termina, em gramas: o peso que veio de uma venda só diz a faixa, e N unidades somam o peso de verdade */
const TABELA = require('./ml-custo-envios-tabela.json'), TOPOS = TABELA.comum.verde.map((x) => x[0]).filter((x) => x != null).map((x) => Math.round(x * 1000));
const { mesSP } = require('./agente-preco-margem'), IMPOSTO = require('./checkout/imposto-medio');
const PISO_FRETE_GRATIS = 79;
const FALTA = [[/^custo/, 'o custo do produto'], [/^aliquota/, 'a alíquota do imposto'], [/flex_fica_pra_depois/, 'outra entrega além do Flex'], [/peso_do_flex/, 'o peso dele (não há venda pra saber)'], [/sem_o_peso/, 'o frete (o Mercado Livre não respondeu, e não há venda dele pra saber)'],
  [/qual_tabela/, 'saber qual tabela de frete vale (o que se sabe dele é abaixo de R$ 79)'], [/reputacao/, 'a reputação da conta'], [/^frete/, 'o frete desta logística'], [/^tarifa/, 'a tarifa do ML'], [/^preco/, 'o preço de hoje']];
const emPortugues = (f) => (FALTA.find(([re]) => re.test(f)) || [null, f])[1];

/* a alíquota do mês (sem ela, a do último lançado) ou, no Lucro Presumido, a média dos estados pra onde a loja vende: lib/checkout/imposto-medio */
const aliquotaDeAgora = IMPOSTO.deAgora;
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
/* 27/12, medido na AMBTotal: abaixo de R$ 12,50 o listing_prices responde uma tarifa FIXA de metade do preço também na Coleta e no Full (E27 a R$ 10,80: 1,78 + 5,40). Só que ali o que a loja paga é o
   frete da tabela (de 1 unidade, a mesma metade): somar os dois é descontar duas vezes, e o atacado das lâmpadas E27 aparecia com prejuízo que não existe. As vendas: 2 × R$ 10,70 em 28/11 pagaram 3,54 de tarifa
   e 6,95 de frete; 5 × R$ 10,50 em 16/12, 8,65 e 28,25. No Flex a fixa é cobrada mesmo (2 × 10,70 em 17/12: 14,22 = 2 × 7,11) e fica. */
function semFixo(r, logistica) {
  const d = (r && r.sale_fee_details) || {}; if (!MLM.LOGISTICAS_DA_TABELA[logistica] || !(d.fixed_fee > 0) || !(r.sale_fee_amount >= d.fixed_fee)) return r;
  return Object.assign({}, r, { sale_fee_amount: Math.round((r.sale_fee_amount - d.fixed_fee) * 100) / 100, sale_fee_details: Object.assign({}, d, { fixed_fee: 0 }) });
}
const noFlex = (x) => !!(x.flex && x.flex.ok && x.flex.de < 0);

/* 27/12, O PREÇO DE ATACADO (o dono: "alguns anúncios tem preço atacado ativado. Chegamos a tomar prejuízo em alguns sim"): cada faixa que o anúncio tem (lib/ml-atacado-leitura), com o que sobra do
   PEDIDO da quantidade mínima dela (a regra é de lib/ml-margem-atacado). O frete sai do peso e do valor TOTAIS: ao passar de um degrau (R$ 79, 100, 120…) um pedido maior da mesma faixa pode sobrar menos
   que o mínimo, e até dar prejuízo. Por isso a faixa inteira é conferida, e `prejuizo_em` diz a primeira quantidade que perde.
   c: { a, preços e tarifas da foto, custo, aliquota, peso: [menor, maior] | null, tabela, nivel, motoboy, min_pct? } → [{ min, ate, preco, conferido, ok, … }]
   28/12, com `min_pct` (a mínima do atacado; lib/ml-atacado-regra): `passa` = 'sim' (em toda entrega e toda quantidade da faixa), 'nao' (alguma fica abaixo: `passa_em` diz a 1ª quantidade) ou 'nao_sei'; e `margem`, a
   pior do pedido da quantidade mínima. Quando só falta saber qual das duas tabelas de frete vale, a conta da tabela mais cara vai em `pior`: "no mínimo isso" */
/* A primeira quantidade de [de, ate] que perde, ou null. O frete e o repasse só mudam quando o peso ou o valor somado troca de faixa na tabela; entre uma troca e outra a sobra anda em linha reta. Basta olhar
   as pontas de cada trecho, e procurar dentro dele se a ponta de lá perde: vale pra faixa inteira, sem amostra (Codex #2167) */
function primeiraQuePerde(perde, de, ate, preco, peso) {
  if (de > ate) return null;
  const c = Math.round(preco * 100), cortes = new Set([de]), poe = (n) => { if (n > de && n <= ate) cortes.add(n); };
  for (const g of peso || []) for (const t of TOPOS) poe(Math.floor(t / g) + 1);
  for (const f of TABELA.faixas_de_preco) if (f != null) poe(Math.floor(Math.round(f * 100) / c) + 1);
  const l = [...cortes].sort((a, b) => a - b);
  for (let i = 0; i < l.length; i++) { let a = l[i], b = i + 1 < l.length ? l[i + 1] - 1 : ate; if (perde(a)) return a; if (b === a || !perde(b)) continue; while (b - a > 1) { const m = (a + b) >> 1; if (perde(m)) b = m; else a = m; } return b; }
  return null;
}
function faixasDeAtacado(c) {
  const { a } = c, resposta = (preco, log) => semFixo(c.tarifas[LEITURA.chaveTarifa(Object.assign({}, a, { preco }), log)], log || a.logistica), cent = (r) => (r.ok ? { sobra: r.mc, sobra_pct: r.mc_pct, sobra_ate: r.mc_ate == null ? null : r.mc_ate } : null);
  const comum = (n, preco) => {
    const uma = (especial) => (n === 1 ? MLM.margemNoPreco({ preco, custo: c.custo, aliquota: c.aliquota, tipo: a.tipo, logistica: a.logistica, resposta: resposta(preco) || null, pesoG: c.peso && c.peso[1], nivel: c.nivel, rapido: a.frete_gratis === true, especial })
      : ATACADO.margemNoAtacado({ quantidade: n, preco, custo: c.custo, aliquota: c.aliquota, tipo: a.tipo, logistica: a.logistica, resposta: resposta(preco) || null, pesoG: c.peso, nivel: c.nivel, rapido: a.frete_gratis === true, especial }));
    if (c.tabela) return uma(c.tabela === 'especial');
    const [x, y] = [uma(false), uma(true)]; return x.ok && y.ok && (x.mc !== y.mc || x.mc_ate !== y.mc_ate) ? { ok: false, falta: ['qual_tabela_de_frete'], pior: y.mc < x.mc ? y : x } : x;
  };
  const flex = (n, preco) => {
    const e = { preco, custo: c.custo, aliquota: c.aliquota, tipo: a.tipo, resposta: resposta(preco, 'self_service') || null, motoboy: c.motoboy, frete_gratis: a.frete_gratis };
    if (n > 1) return ATACADO.margemNoAtacadoFlex(Object.assign(e, { quantidade: n, pesoG: c.peso }));
    const f = MLM.margemNoFlex(Object.assign(e, { pesoG: c.peso && c.peso[1] })); return f.ok ? { ok: true, mc: f.de, mc_pct: f.de_pct, mc_ate: f.ate } : f;
  };
  const soFlex = a.logistica === 'self_service', temFlex = soFlex || a.flex === true, falta = (r) => [...new Set(r.falta.map(emPortugues))];
  return c.faixas.map((f, i) => {
    const prox = c.faixas[i + 1], ate = prox ? prox.min - 1 : null, x = { min: f.min, ate, preco: f.preco, conferido: f.conferido === true };
    if (f.preco == null) return Object.assign(x, { ok: false, falta: ['o preço desta faixa'], prejuizo: false });
    const fim = Math.min(ate == null ? ATACADO.MAX_UNIDADES : ate, Number.isInteger(a.estoque) ? a.estoque : ATACADO.MAX_UNIDADES);   /* ninguém compra mais do que há no anúncio */
    const r = soFlex ? null : comum(f.min, f.preco), q = temFlex ? flex(f.min, f.preco) : null, perde = (y) => !!(y && y.ok && y.mc < 0); let em = null;
    if (!perde(r) && !perde(q)) {
      const acha = (y, conta) => (y && y.ok ? primeiraQuePerde((n) => perde(conta(n, f.preco)), f.min + 1, fim, f.preco, c.peso) : null);
      em = [acha(r, comum), acha(q, flex)].filter((n) => n != null).sort((m, n) => m - n)[0] || null;
    }
    if (c.min_pct != null) {
      const lida = (y) => (!y ? null : y.ok ? y : y.pior || null), abaixo = (y, n) => y.mc < 0 || Math.round(y.mc * 1e4) < Math.round(c.min_pct * n * f.preco * 100), contas = [r && comum, q && flex].filter(Boolean);
      const cada = contas.map((conta) => { const y = lida(conta(f.min, f.preco)); return y && { pct: y.mc_pct, em: abaixo(y, f.min) ? f.min : primeiraQuePerde((n) => { const z = lida(conta(n, f.preco)); return !!z && abaixo(z, n); }, f.min + 1, fim, f.preco, c.peso) }; });
      const em = cada.filter((y) => y && y.em != null).map((y) => y.em).sort((m, n) => m - n)[0]; Object.assign(x, { passa: em != null ? 'nao' : cada.every(Boolean) ? 'sim' : 'nao_sei', passa_em: em == null ? null : em, margem: cada.some((y) => !y) ? null : Math.min(...cada.map((y) => y.pct)) });
    }
    return Object.assign(x, { total: Math.round(f.preco * f.min * 100) / 100, ok: !!((r && r.ok) || (q && q.ok)), prejuizo: perde(r) || perde(q) || em != null, prejuizo_em: em }, r ? { envio: cent(r) || Object.assign({ falta: falta(r) }, r.pior ? { pior: { sobra: r.pior.mc, sobra_pct: r.pior.mc_pct } } : {}) } : {}, q ? { flex: cent(q) || { falta: falta(q) } } : {});
  });
}

/** o: { foto, custo(sku) → reais | null, aliquota: { valor, fonte }, piso_pct?, piso_rs?, motoboy?, atacado_min? (com ela, cada linha ganha `plano_atacado`: lib/ml-atacado-regra) } → [{ anuncio, sku, …, ok, sobra, sobra_pct, partes, situacao, falta }] — a pior primeiro, as sem conta no fim */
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
  /* pro pedido de várias: o peso das vendas é a FAIXA da tabela, [onde ela começa, onde termina]; se o ML diz o peso exato do anúncio e ele cai nela, é ele */
  const pesoDoPedido = (p, a) => { if (!p) return null; const g = p.peso_g, i = TOPOS.indexOf(g); if (i < 0) return [g, g]; const de = i ? TOPOS[i - 1] + 1 : 1, f = a.skus.length === 1 && !a.sem_sku ? (o.foto.fretes || {})[a.id] : null; return f && f.peso_g >= de && (f.peso_g < g || (f.exato === true && f.peso_g === g)) ? [f.peso_g, f.peso_g] : [de, g]; };
  const semPeso = (a) => { const f = (o.foto.fretes || {})[a.id]; return !o.foto.fretes ? 'o frete (entra na próxima leitura)' : a.skus.length > 1 || a.sem_sku ? 'o frete desta variação (não há venda dela pra saber)' : f && f.valor ? 'o frete (o Mercado Livre respondeu R$ ' + f.valor.toFixed(2).replace('.', ',') + ', que não bate com a tabela dele)' : null; };
  for (const a of o.foto.anuncios) {
    const contas = [];
    const base = { anuncio: a.id, titulo: a.titulo, foto: a.foto, tipo: MLM.TIPOS[a.tipo] || null, logistica: MLM.LOGISTICAS_DA_TABELA[a.logistica] || (a.logistica === 'self_service' ? 'Flex' : null), tambem_flex: a.flex === true && a.logistica !== 'self_service',
      preco: a.preco, preco_cheio: a.preco_cheio > a.preco ? a.preco_cheio : null, estoque: a.skus.length === 1 && !a.sem_sku && Number.isInteger(a.estoque) ? a.estoque : null };   /* (com variações, o número do ML é a soma delas: não é o do SKU) */
    for (const sku of a.skus) {
      const p = pesoDe(a, sku) || pelosKits(sku), rapido = a.frete_gratis === true && a.preco < PISO_FRETE_GRATIS, esp = a.preco == null ? false : especial(p, a, rapido);
      let m = a.preco == null ? { ok: false, falta: ['preco'] } : MLM.margemNoPreco({ preco: a.preco, custo: o.custo(sku), aliquota: o.aliquota, tipo: a.tipo, logistica: a.logistica, resposta: semFixo(o.foto.tarifas[LEITURA.chaveTarifa(a)], a.logistica) || null,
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
      const at = (o.foto.atacado || {})[a.id], rec = (o.foto.recomendado || {})[a.id], faixas = (l2) => faixasDeAtacado({ a, faixas: l2, tarifas: o.foto.tarifas, custo: o.custo(sku), aliquota: o.aliquota, peso: pesoDoPedido(p, a), tabela: p ? p.tabela : null, nivel: o.foto.nivel, motoboy: o.motoboy == null ? 12 : o.motoboy, min_pct: o.atacado_min });
      contas.push({ x, faixas });
      if (at) x.atacado = faixas(at); if (rec) x.recomendado = faixas(rec.map((f) => Object.assign({ conferido: false }, f))).map((f, i) => Object.assign(f, { pct: rec[i].pct }));   /* o que o ML recomenda; o `pct` é o desconto dele */
      l.push(x);
    }
    /* a tabela de atacado é do ANÚNCIO: a faixa só fica se paga em todas as variações, e com uma variação sem SKU não se sabe */
    if (o.atacado_min != null && !a.sem_sku && contas.length) {
      const plano = REGRA.escolher({ atacado: (o.foto.atacado || {})[a.id], recomendado: (o.foto.recomendado || {})[a.id], hoje: a.preco, conta: (l2) => contas.map((k) => k.faixas(l2)) });
      for (const k of contas) k.x.plano_atacado = plano && (plano.modo === 'nao_sei' ? plano : Object.assign({}, plano, { faixas: k.faixas(plano.faixas).map((f, i) => Object.assign(f, { pct: plano.faixas[i].pct })) }));
    }
    if (a.sem_sku) l.push(Object.assign({ sku: null }, base, { ok: false, situacao: 'sem_conta', falta: [a.skus.length ? 'o SKU de ' + a.sem_sku + ' variação(ões)' : 'o SKU no anúncio'] }));
  }
  return l.sort((x, y) => (y.ok - x.ok) || (x.ok ? x.sobra_pct - y.sobra_pct : 0) || (x.anuncio < y.anuncio ? -1 : 1));
}

/** Pra tela. o: { empresa, CACHE_DIR, readJson, agora?, piso_pct?, piso_rs? } → { autorizada, rodando, tentativa, lido_em, dia, aliquota, piso_pct, piso_rs, motoboy, resumo, linhas } */
function montar(o) {
  const agora = o.agora == null ? Date.now() : o.agora, e = LEITURA.estado(o.CACHE_DIR), base = { autorizada: LEITURA.autorizada(o.empresa), rodando: LEITURA.rodando(o.CACHE_DIR), tentativa: e.tentativa, cortada: LEITURA.cortada(o.CACHE_DIR), retoma: LEITURA.vaiRetomar(o.CACHE_DIR, agora), piso_pct: o.piso_pct == null ? null : o.piso_pct, piso_rs: o.piso_rs == null ? null : o.piso_rs, motoboy: motoboyDe(o.CACHE_DIR, o.readJson), dias_de_venda: LEITURA.DIAS_DE_VENDA, atacado_min: REGRA.minima(o.CACHE_DIR) };
  if (!e.foto) return Object.assign(base, { dia: null, lido_em: null, resumo: null, linhas: [] });
  const foto = require('./ml-atacado-envio').comFeitos(e.foto, o.CACHE_DIR);   /* com o atacado que o botão já preencheu depois da leitura */
  const dia = new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), aliquota = aliquotaDeAgora(o.CACHE_DIR, agora);
  const l = linhas({ foto, custo: custoDe(o.CACHE_DIR, o.readJson, dia), aliquota, piso_pct: o.piso_pct, piso_rs: o.piso_rs, motoboy: base.motoboy, atacado_min: base.atacado_min }), conta = (s) => l.filter((x) => x.situacao === s).length,
    distintos = (s) => new Set(l.filter((x) => x.situacao === s).map((x) => x.anuncio)).size;   /* o anúncio com 10 variações é UM anúncio no aviso (Codex #1833) */
  require('./ml-atacado-envio').naTela(l, { empresa: o.empresa, CACHE_DIR: o.CACHE_DIR, lido_em: foto.lido_em });   /* o botão que preenche o atacado mínimo, e o que ele já fez */
  return Object.assign(base, { dia: foto.dia, lido_em: foto.lido_em, aliquota: { valor: aliquota.valor, mes: aliquota.mes, de_outro_mes: aliquota.mes !== null && aliquota.mes !== mesSP(agora), ...(aliquota.fonte === 'presumido' ? { presumido: IMPOSTO.emPalavras(aliquota) } : {}) }, nao_lidos: foto.nao_lidos.length, frete_erro: foto.frete_erro || null,
    resumo: { anuncios: foto.anuncios.length, linhas: l.length, com_conta: l.filter((x) => x.ok).length, prejuizo: conta('prejuizo'), abaixo: conta('abaixo'), sem_conta: conta('sem_conta'), anuncios_prejuizo: distintos('prejuizo'), anuncios_abaixo: distintos('abaixo'), flex_prejuizo: l.filter(noFlex).length, anuncios_flex_prejuizo: new Set(l.filter(noFlex).map((x) => x.anuncio)).size,
      anuncios_atacado: foto.atacado ? new Set(l.filter((x) => x.atacado && x.atacado.length).map((x) => x.anuncio)).size : null, anuncios_atacado_prejuizo: new Set(l.filter((x) => (x.atacado || []).some((f) => f.prejuizo)).map((x) => x.anuncio)).size }, atacado_erro: foto.atacado_erro || null, atacado_nao_lidos: foto.atacado_nao_lidos || 0, recomendado_lido: !!foto.recomendado, recomendado_erro: foto.recomendado_erro || null, recomendado_nao_lidos: foto.recomendado_nao_lidos || 0, recomendado_motivo: foto.recomendado_motivo || null, linhas: l });
}

/** Quanto sobra com OUTRO atacado (sem mexer em nada): o de antes de uma mudança (lib/ml-atacado-envio › comecarVolta). Lê os arquivos uma vez só.
    → (anuncio, faixas, tarifas: as que a foto não tem) → uma lista de faixas por SKU dele ([] = sem leitura, ou não é dela). O `passa` delas é contra 0%: 'nao' = em alguma entrega pode dar prejuízo */
function calculadoraDoAtacado(o) {
  const agora = o.agora == null ? Date.now() : o.agora, foto = LEITURA.estado(o.CACHE_DIR).foto, dia = new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), custo = custoDe(o.CACHE_DIR, o.readJson, dia), aliquota = aliquotaDeAgora(o.CACHE_DIR, agora), motoboy = motoboyDe(o.CACHE_DIR, o.readJson);
  return (anuncio, faixas, tarifas) => {
    const a = foto && foto.anuncios.find((x) => x.id === anuncio); if (!a) return [];
    const so = Object.assign({}, foto, { anuncios: [a], recomendado: null, atacado: { [anuncio]: faixas.map((f) => ({ min: f.min, preco: f.preco, conferido: true })) }, tarifas: Object.assign({}, foto.tarifas, tarifas) });
    return linhas({ foto: so, custo, aliquota, motoboy, atacado_min: 0 }).map((x) => x.atacado).filter(Boolean);
  };
}

module.exports = { montar, calculadoraDoAtacado, linhas, aliquotaDeAgora, custoDe, motoboyDe };
