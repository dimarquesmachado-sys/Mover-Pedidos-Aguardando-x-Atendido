'use strict';
/* 24/12/2026 — a margem de um anúncio do Mercado Livre num preço, Clássico × Premium (lib/ml-margem-no-preco.js), o passo 2
   da calculadora da Esteira. O dono: "se eu anunciar um martelo … no clássico no mlivre ou no anúncio premium, a 100 reais,
   meu custo for 30 reais, eu saber minha margem de contribuição em R$ e %. e nisso tem q considerar frete, comissão taxas
   etc tudo q for debitar."
   O que se prova: a tarifa é a que o ML RESPONDEU naquele preço (nada de percentual escrito na peça); o frete é o da
   tabela oficial — e bate com as vendas reais da luminária (docs/ML-COBRANCAS.md: R$ 177,90 → 26,35; R$ 137,90 → 23,35;
   R$ 117,21 → 20,75); e o que não se sabe vira "falta", nunca número. */
const assert = require('assert');
const M = require('../lib/ml-margem-no-preco');

const resp = (tipo, valor, pct, fixo) => ({ listing_type_id: tipo, sale_fee_amount: valor, sale_fee_details: { percentage_fee: pct, fixed_fee: fixo }, currency_id: 'BRL' });
const MARTELO = { preco: 100, custo: 30, aliquota: { valor: 8, fonte: 'painel' }, logistica: 'cross_docking', pesoG: 800, nivel: '5_green', especial: false };
const calc = (mais) => M.margemNoPreco(Object.assign({}, MARTELO, mais));

/* 1) o martelo do dono: R$ 100, custo R$ 30 — Clássico e Premium lado a lado */
{
  const c = calc({ tipo: 'gold_special', resposta: resp('gold_special', 11.5, 11.5, 0) });
  const p = calc({ tipo: 'gold_pro', resposta: resp('gold_pro', 16.5, 16.5, 0) });
  assert.ok(c.ok && p.ok);
  assert.deepStrictEqual([c.nome, p.nome], ['Clássico', 'Premium']);
  /* 100 − 30 (custo) − tarifa − 16,85 (envio até 1 kg, R$ 100 a 119,99, verde) − 8 (imposto de 8%) */
  assert.strictEqual(c.componentes.frete, 16.85);
  assert.deepStrictEqual([c.mc, c.mc_pct], [33.65, 33.65]);
  assert.deepStrictEqual([p.mc, p.mc_pct], [28.65, 28.65]);
  assert.deepStrictEqual([c.componentes.custo, c.componentes.tarifa, c.componentes.imposto], [30, 11.5, 8]);
  assert.strictEqual(p.componentes.tarifa, 16.5);
  assert.deepStrictEqual([c.tarifa_pct, c.tarifa_fixa, p.tarifa_pct], [11.5, 0, 16.5]);
  assert.ok(/Clássico, Coleta/.test(c.componentes.fonte_tarifa) && /Premium, Coleta/.test(p.componentes.fonte_tarifa));
  assert.ok(/tabela oficial/.test(c.componentes.fonte_frete) && /até 1 kg/.test(c.componentes.fonte_frete));
  assert.ok(c.nao_inclui.includes('Ads') && c.nao_inclui.includes('afiliados') && c.nao_inclui.includes('motoboy do Flex'));
  c.nao_inclui.push('x'); assert.ok(!M.NAO_INCLUI.includes('x'));
  assert.deepStrictEqual(c.avisos, []);
}

/* 2) a tarifa é a que o ML mandou NAQUELE preço — com a tarifa fixa dentro (abaixo de R$ 79), sem somar de novo */
{
  const r = M.lerTarifa(resp('gold_special', 12.34, 11.5, 6.75), { preco: 48.6, tipo: 'gold_special', logistica: 'cross_docking' });
  assert.ok(r.ok && r.valor === 12.34 && r.preco_ref === 48.6 && r.fixo === 6.75 && r.pct === 11.5);
  assert.deepStrictEqual(r.avisos, []);                                   /* 48,60 × 11,5% + 6,75 = 12,34 */
  const m = calc({ preco: 48.6, tipo: 'gold_special', resposta: resp('gold_special', 12.34, 11.5, 6.75) });
  assert.strictEqual(m.componentes.tarifa, 12.34, 'a fixa já vem no total do ML — não desconta de novo');
  /* o total do ML que não é "percentual + fixo": vale o total, e avisa */
  const e = M.lerTarifa(resp('gold_pro', 20, 16.5, 0), { preco: 100, tipo: 'gold_pro', logistica: 'fulfillment' });
  assert.ok(e.ok && e.valor === 20 && e.avisos.length === 1 && /vale o total do ML/.test(e.avisos[0]));
  /* a resposta em LISTA (todos os tipos): pega o do tipo pedido */
  const lista = [resp('gold_special', 11.5, 11.5, 0), resp('gold_pro', 16.5, 16.5, 0)];
  assert.strictEqual(M.lerTarifa(lista, { preco: 100, tipo: 'gold_pro' }).valor, 16.5);
  assert.strictEqual(M.lerTarifa(lista, { preco: 100, tipo: 'gold_special' }).valor, 11.5);
  /* sem os detalhes: a tarifa vale, o percentual fica nulo (não zero) */
  const s = M.lerTarifa({ sale_fee_amount: 16.5 }, { preco: 100, tipo: 'gold_pro' });
  assert.ok(s.ok && s.valor === 16.5 && s.pct === null && s.fixo === null);
  assert.strictEqual(M.lerTarifa(resp('gold_pro', 0, 0, 0), { preco: 100, tipo: 'gold_pro' }).valor, 0, 'tarifa zero que o ML mandou é zero');
}

/* 3) tarifa que NÃO se sabe: motivo, nunca número */
{
  const L = (r, o) => M.lerTarifa(r, Object.assign({ preco: 100, tipo: 'gold_pro' }, o));
  assert.deepStrictEqual(L(null), { ok: false, motivo: 'o_ml_nao_respondeu_a_tarifa' });
  assert.deepStrictEqual(L('erro'), { ok: false, motivo: 'o_ml_nao_respondeu_a_tarifa' });
  assert.deepStrictEqual(L([resp('gold_special', 11.5, 11.5, 0)]), { ok: false, motivo: 'o_ml_nao_respondeu_a_tarifa' });
  assert.deepStrictEqual(L(resp('gold_special', 11.5, 11.5, 0)), { ok: false, motivo: 'a_resposta_e_de_outro_tipo_de_anuncio' }, 'Clássico não pode ser lido como Premium');
  for (const v of [null, undefined, '16.5', NaN, -1]) assert.deepStrictEqual(L({ listing_type_id: 'gold_pro', sale_fee_amount: v }), { ok: false, motivo: 'a_resposta_veio_sem_a_tarifa' }, 'tarifa ' + v);
  assert.deepStrictEqual(L({ message: 'not found', status: 404 }), { ok: false, motivo: 'a_resposta_veio_sem_a_tarifa' });
  assert.deepStrictEqual(L(resp('gold_pro', 16.5, 16.5, 0), { tipo: 'free' }), { ok: false, motivo: 'tipo_de_anuncio_desconhecido' });
  for (const p of [0, -1, null, '100', NaN]) assert.deepStrictEqual(L(resp('gold_pro', 16.5, 16.5, 0), { preco: p }), { ok: false, motivo: 'preco_invalido' });
}

/* 4) o frete é o da tabela oficial — e bate com as vendas reais da luminária da AMBTotal (3.040 g cobrados, verde) */
{
  const F = (o) => M.freteDaTabela(Object.assign({ pesoG: 3040, nivel: '5_green', especial: false, logistica: 'cross_docking' }, o));
  assert.strictEqual(F({ preco: 177.9 }).valor, 26.35);
  assert.strictEqual(F({ preco: 137.9 }).valor, 23.35);
  assert.strictEqual(F({ preco: 117.21, logistica: 'fulfillment' }).valor, 20.75);
  assert.ok(/Full/.test(F({ preco: 117.21, logistica: 'fulfillment' }).fonte) && /Coleta/.test(F({ preco: 177.9 }).fonte) && /até 4 kg/.test(F({ preco: 177.9 }).fonte));
  assert.strictEqual(F({ preco: 177.9 }).preco_ref, 177.9);
  /* a reputação muda a tabela; verde-claro é lido como verde, e avisa; sem reputação = a tabela verde */
  const verde = F({ preco: 177.9 }).valor;
  assert.ok(F({ preco: 177.9, nivel: '3_yellow' }).valor > verde && F({ preco: 177.9, nivel: '1_red' }).valor > F({ preco: 177.9, nivel: '3_yellow' }).valor);
  assert.strictEqual(F({ preco: 177.9, nivel: '2_orange' }).valor, F({ preco: 177.9, nivel: '1_red' }).valor);
  assert.strictEqual(F({ preco: 177.9, nivel: 'sem_reputacao' }).valor, verde);
  const claro = F({ preco: 177.9, nivel: '4_light_green' });
  assert.ok(claro.valor === verde && claro.avisos.some((a) => /verde-claro lida como verde/.test(a)));
  assert.deepStrictEqual(F({ preco: 177.9 }).avisos, []);
  /* categoria especial: quem chama diz; sem dizer, tabela comum + aviso */
  assert.notStrictEqual(F({ preco: 177.9, especial: true }).valor, verde);
  const semDizer = F({ preco: 177.9, especial: undefined });
  assert.ok(semDizer.valor === verde && semDizer.avisos.some((a) => /tabela comum/.test(a)));
  /* frete grátis rápido abaixo de R$ 79 usa a coluna de R$ 79 a 99,99 */
  assert.strictEqual(F({ preco: 50, rapido: true }).valor, F({ preco: 85 }).valor);
  assert.ok(F({ preco: 50 }).valor < F({ preco: 50, rapido: true }).valor);
  /* abaixo de R$ 19: no máximo metade do preço, e avisa */
  const barato = F({ preco: 10 });
  assert.ok(barato.valor === 5 && barato.avisos.some((a) => /metade do preço/.test(a)));
}

/* 5) frete que NÃO se sabe: motivo, nunca número. Flex fica pra depois, de propósito */
{
  const F = (o) => M.freteDaTabela(Object.assign({ pesoG: 800, preco: 100, nivel: '5_green', especial: false, logistica: 'cross_docking' }, o));
  assert.deepStrictEqual(F({ logistica: 'self_service' }), { ok: false, motivo: 'flex_fica_pra_depois' });
  for (const l of [undefined, null, '', 'me1', 'custom', 'not_specified']) assert.deepStrictEqual(F({ logistica: l }), { ok: false, motivo: 'logistica_fora_da_tabela' }, 'logística ' + l);
  for (const n of [undefined, null, '', 'verde', '6_blue']) assert.deepStrictEqual(F({ nivel: n }), { ok: false, motivo: 'reputacao_nao_informada' }, 'nível ' + n);
  for (const p of [undefined, null, 0, -5, '800', NaN]) assert.deepStrictEqual(F({ pesoG: p }), { ok: false, motivo: 'sem_o_peso_da_embalagem' }, 'peso ' + p);
  for (const p of [0, null, '100']) assert.deepStrictEqual(F({ preco: p }), { ok: false, motivo: 'preco_invalido' });
  for (const l of ['fulfillment', 'cross_docking', 'xd_drop_off', 'drop_off']) assert.strictEqual(F({ logistica: l }).ok, true, l);
}

/* 6) a margem com parcela faltando: ok:false e a lista do que falta, com o motivo de cada uma */
{
  const bom = resp('gold_pro', 16.5, 16.5, 0);
  let r = calc({ tipo: 'gold_pro', resposta: null, pesoG: null });
  assert.ok(!r.ok && r.nome === 'Premium' && r.preco === 100);
  assert.deepStrictEqual(r.falta, ['tarifa (o_ml_nao_respondeu_a_tarifa)', 'frete (sem_o_peso_da_embalagem)']);
  assert.ok(!('mc' in r), 'sem margem não existe número de margem');
  r = calc({ tipo: 'gold_pro', resposta: bom, logistica: 'self_service' });
  assert.deepStrictEqual(r.falta, ['frete (flex_fica_pra_depois)']);
  r = calc({ tipo: 'gold_pro', resposta: bom, custo: 0 });
  assert.deepStrictEqual(r.falta, ['custo'], 'custo zero é "sem custo", não margem cheia');
  r = calc({ tipo: 'gold_pro', resposta: bom, aliquota: { valor: null, fonte: 'padrao' } });
  assert.deepStrictEqual(r.falta, ['aliquota_do_mes']);
  r = calc({ tipo: 'gold_pro', resposta: resp('gold_special', 11.5, 11.5, 0) });
  assert.deepStrictEqual(r.falta, ['tarifa (a_resposta_e_de_outro_tipo_de_anuncio)']);
  /* os avisos da parcela que DEU certo seguem na resposta sem margem */
  r = calc({ tipo: 'gold_pro', resposta: null, nivel: '4_light_green' });
  assert.ok(!r.ok && r.avisos.some((a) => /verde-claro/.test(a)));
  /* a folga do imposto: sem dizer é 0; dita, entra na conta */
  assert.strictEqual(calc({ tipo: 'gold_pro', resposta: bom }).componentes.imposto, 8);
  assert.strictEqual(calc({ tipo: 'gold_pro', resposta: bom, folga_imposto_pp: 2 }).componentes.imposto, 10);
  assert.strictEqual(calc({ tipo: 'gold_pro', resposta: bom, folga_imposto_pp: 2 }).mc, 26.65);
  /* margem negativa é número (é a informação que o dono quer antes de anunciar) */
  const neg = calc({ tipo: 'gold_pro', resposta: bom, custo: 70 });
  assert.ok(neg.ok && neg.mc === -11.35 && neg.mc_pct === -11.35);
  assert.deepStrictEqual(M.margemNoPreco(null).ok, false);
}

/* 7) a consulta ao ML: preço, tipo, categoria e logística vão na pergunta (a tarifa fixa depende da logística) */
{
  const c = M.consultaDaTarifa({ site: 'MLB', categoria: 'MLB1234', tipo: 'gold_pro', preco: 100, logistica: 'cross_docking' });
  assert.deepStrictEqual(c, { caminho: '/sites/MLB/listing_prices', consulta: 'price=100&listing_type_id=gold_pro&category_id=MLB1234&currency_id=BRL&logistic_type=cross_docking' });
  assert.strictEqual(M.consultaDaTarifa({ site: 'MLB', categoria: 'MLB1234', tipo: 'gold_special', preco: 48.6 }).consulta, 'price=48.6&listing_type_id=gold_special&category_id=MLB1234&currency_id=BRL');
  /* nada que venha de fora entra no caminho sem ser do formato esperado */
  for (const ruim of [{ categoria: 'MLB1234&x=1' }, { categoria: '' }, { site: 'MLB/../x' }, { tipo: 'gold_pro&a=b' }, { preco: 0 }, { preco: '100' }]) {
    assert.strictEqual(M.consultaDaTarifa(Object.assign({ site: 'MLB', categoria: 'MLB1234', tipo: 'gold_pro', preco: 100 }, ruim)), null, JSON.stringify(ruim));
  }
  assert.ok(!/logistic_type/.test(M.consultaDaTarifa({ site: 'MLB', categoria: 'MLB1234', tipo: 'gold_pro', preco: 100, logistica: 'x&y=1' }).consulta), 'logística fora do formato não entra na pergunta');
  assert.strictEqual(M.consultaDaTarifa(null), null);
}
console.log('ok — margem do ML num preço: o martelo de R$ 100 (Clássico 33,65 · Premium 28,65), a tarifa é a que o ML mandou, o frete bate com as três vendas reais da luminária, e o que falta vira "falta", nunca número');
