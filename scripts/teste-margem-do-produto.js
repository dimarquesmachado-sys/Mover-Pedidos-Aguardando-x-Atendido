'use strict';
/* 25/12/2026 — A MARGEM DE CONTRIBUIÇÃO DE UM PRODUTO NUM PREÇO (o passo 3 da calculadora da Esteira).
   O dono, 24/12/2026: "se eu anunciar um martelo, conseguir, no clássico no mlivre ou no anúncio premium, a 100 reais, meu
   custo for 30 reais, eu saber minha margem de contribuição em R$ e %. e nisso tem q considerar frete, comissão taxas etc
   tudo q for debitar."
   Exerce o código de produção: a peça (lib/margem-do-produto) com o Mercado Livre de mentira, e a rota
   (lib/checkout/rotas-margem-produto) com o catálogo de verdade (lib/galpao-catalogo) e o `_config-fiscal.json` em disco. */
require('./_relogio-parado').em('2026-12-28T12:00:00-03:00');   /* 29/12: a cena tem data escrita, e o código olha o relógio — sem isto o teste vence sozinho */
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const MARGEM = require('../lib/margem-do-produto');
const ROTA = require('../lib/checkout/rotas-margem-produto');
const CAT = require('../lib/galpao-catalogo');

/* o Mercado Livre de mentira: a loja, os anúncios por SKU e a tarifa de venda (o formato conferido pela sonda em 23/12) */
function mlFalso(cfg) {
  const c = Object.assign({ nivel: '5_green', anuncios: {}, pct: { gold_special: 11.5, gold_pro: 16.5 }, fixo: (preco) => (preco < 79 ? 6.5 : 0), falha: {} }, cfg || {});
  const pedidos = [];
  const pedir = async (caminho) => {
    pedidos.push(caminho);
    for (const [trecho, erro] of Object.entries(c.falha)) if (caminho.includes(trecho)) return { erro };
    if (caminho === '/users/me') return { corpo: { id: 123456, site_id: 'MLB', seller_reputation: c.nivel === undefined ? undefined : { level_id: c.nivel } } };
    let m = /^\/users\/123456\/items\/search\?(seller_sku|sku)=([^&]+)&limit=10$/.exec(caminho);
    if (m) { const lista = (c.anuncios[decodeURIComponent(m[2])] || []).filter((a) => (a.campo || 'seller_sku') === m[1] || a.campo === 'ambos'); return { corpo: { results: lista.slice(0, 10).map((a) => a.id), paging: { total: c.total != null ? c.total : lista.length } } }; }
    m = /^\/items\/bulk\?ids=([^&]+)&attributes=body\.id,body\.status,body\.price,body\.category_id,body\.listing_type_id,body\.shipping$/.exec(caminho);
    if (m) {
      const todos = [].concat(...Object.values(c.anuncios));
      return { corpo: m[1].split(',').map((id) => { const a = todos.find((x) => x.id === id);
        return a && !a.sumiu ? { status_code: 200, body: { id, status: a.status || 'active', price: a.preco, category_id: a.cat === undefined ? 'MLB1234' : a.cat, listing_type_id: a.tipo || 'gold_special', shipping: { logistic_type: a.log || 'cross_docking', free_shipping: a.gratis === true } } } : { status_code: 404, body: { message: 'not found', id } }; }) };
    }
    m = /^\/sites\/MLB\/listing_prices\?price=([\d.]+)&listing_type_id=(gold_special|gold_pro)&category_id=(MLB\d+)&currency_id=BRL(?:&logistic_type=([a-z_]+))?$/.exec(caminho);
    if (m) { const preco = Number(m[1]); const fx = c.fixo(preco); return { corpo: [{ listing_type_id: m[2], sale_fee_amount: Math.round((preco * c.pct[m[2]] / 100 + fx) * 100) / 100, sale_fee_details: { percentage_fee: c.pct[m[2]], fixed_fee: fx } }] }; }
    m = /^\/sites\/MLB\/domain_discovery\/search\?limit=1&q=(.+)$/.exec(caminho);
    if (m && c.preve) return { corpo: c.preve(decodeURIComponent(m[1])) };
    m = /^\/categories\/(MLB\d+)$/.exec(caminho);   /* a Amazon: o caminho da categoria diz a comissão dela */
    if (m) return { corpo: { id: m[1], path_from_root: [{ id: 'MLB263532', name: 'Ferramentas' }, { id: m[1], name: 'Martelos' }] } };
    throw new Error('o teste não esperava este pedido ao ML: ' + caminho);
  };
  return { pedir, pedidos };
}
/* o teste que para no meio (uma espera que nunca volta esvazia a fila e o node sai com 0) tem que ficar VERMELHO */
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AL = { valor: 8, fonte: 'painel' };
const BASE = { sku: 'MARTELO', custo: 30, pesoG: 800, aliquota: AL, dia: '2026-12-25' };

(async () => {
  /* ═══ A — a peça ═══ */
  {
    /* o martelo do dono: R$ 100, custo R$ 30, 800 g, coleta, reputação verde, imposto 8% */
    const ml = mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } });
    const r = await MARGEM.criar({ pedirML: ml.pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE));
    const m = r.canais.ml;
    assert.deepStrictEqual([m.ok, m.preco, m.tipo_do_anuncio, m.logistica, m.categoria, m.anuncio_de_referencia], [true, 100, 'gold_special', 'cross_docking', 'MLB1234', 'MLB1000000001']);
    assert.deepStrictEqual([m.classico.mc, m.classico.mc_pct, m.classico.componentes], [33.65, 33.65, { custo: 30, tarifa: 11.5, frete: 16.85, imposto: 8, aliquota_pct: 8, folga_imposto_pp: 0, fonte_aliquota: 'painel',
      fonte_tarifa: 'Mercado Livre — tarifa de venda no preço (Clássico, Coleta)', fonte_frete: m.classico.componentes.fonte_frete }], 'Clássico a R$ 100: 100 − 30 − 11,50 − 16,85 − 8,00 = R$ 33,65 (33,65%)');
    assert.deepStrictEqual([m.premium.mc, m.premium.mc_pct, m.premium.componentes.tarifa], [28.65, 28.65, 16.5], 'Premium a R$ 100: R$ 28,65 (28,65%)');
    assert.match(m.classico.componentes.fonte_frete, /tabela oficial do Custo dos Envios do ML \(Coleta/);
    assert.ok(m.classico.nao_inclui.length && /Ads|afiliado|Flex/i.test(m.classico.nao_inclui.join(' ')), 'diz o que a conta não inclui');
    assert.deepStrictEqual(ml.pedidos.filter((p) => /listing_prices/.test(p)), [
      '/sites/MLB/listing_prices?price=100&listing_type_id=gold_special&category_id=MLB1234&currency_id=BRL&logistic_type=cross_docking',   /* sem o motoboy, a tarifa do Flex não é perguntada */
      '/sites/MLB/listing_prices?price=100&listing_type_id=gold_pro&category_id=MLB1234&currency_id=BRL&logistic_type=cross_docking'], 'a tarifa é perguntada AO ML no preço, com a categoria e a logística do anúncio, nos dois tipos');
    assert.deepStrictEqual(Object.keys(r.canais), ['ml'], 'só os canais que vieram com preço');

    /* abaixo de R$ 79 a tarifa fixa muda tudo (o dono: "produtos abaixo de 79 tem taxa, muda tudo") */
    const ml2 = mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } });
    const b = (await MARGEM.criar({ pedirML: ml2.pedir }).doProduto(Object.assign({ precos: { ml: 48.6 } }, BASE))).canais.ml;
    assert.deepStrictEqual([b.classico.componentes.tarifa, b.classico.tarifa_fixa, b.classico.tarifa_pct], [12.09, 6.5, 11.5], 'a R$ 48,60: 11,5% + R$ 6,50 de fixo = R$ 12,09 (o total que o ML mandou)');
    assert.ok(b.avisos.some((a) => /frete grátis rápido é opcional/.test(a)), 'anúncio hoje a R$ 100 simulado abaixo de R$ 79: avisa que a conta é com o envio comum');
    assert.ok(b.classico.mc < 48.6 - 30 - 12.09, 'e o envio também sai');
    /* o anúncio que HOJE custa menos de R$ 79 com frete grátis: o envio é o da coluna de R$ 79 (rápido) */
    const comGratis = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 60, gratis: true }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 60 } }, BASE))).canais.ml;
    const semGratis = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 60, gratis: false }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 60 } }, BASE))).canais.ml;
    assert.ok(comGratis.classico.componentes.frete > semGratis.classico.componentes.frete, 'com frete grátis abaixo de R$ 79 o envio é mais caro: ' + comGratis.classico.componentes.frete + ' × ' + semGratis.classico.componentes.frete);
    /* 30/12: o frete grátis é de cada anúncio. O Premium, que aqui não tem anúncio, segue o de referência (o Clássico) — com e sem */
    assert.deepStrictEqual([comGratis.premium.componentes.frete, semGratis.premium.componentes.frete], [comGratis.classico.componentes.frete, semGratis.classico.componentes.frete], 'o tipo sem anúncio próprio segue o anúncio de referência');
    assert.ok(!semGratis.avisos.some((a) => /opcional/.test(a)));
    /* o anúncio hoje a R$ 100 tem frete grátis por OBRIGAÇÃO: simulado a R$ 60, a conta é a do envio comum (igual ao sem frete grátis) */
    const obrigado = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100, gratis: true }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 60 } }, BASE))).canais.ml;
    assert.deepStrictEqual([obrigado.classico.componentes.frete, obrigado.avisos.some((a) => /opcional/.test(a))], [semGratis.classico.componentes.frete, true], 'frete grátis obrigatório (preço atual ≥ R$ 79) não vira "rápido" no preço simulado abaixo de R$ 79');

    /* qual anúncio: o ATIVO; entre os ativos, o que a tabela cobre; os outros são ditos */
    const varios = mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000009', preco: 100, status: 'paused', cat: 'MLB9999', campo: 'sku' }, { id: 'MLB1000000002', preco: 100, log: 'self_service' }, { id: 'MLB1000000003', preco: 110, log: 'fulfillment', tipo: 'gold_pro', campo: 'ambos' }] } });
    const v = (await MARGEM.criar({ pedirML: varios.pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
    assert.deepStrictEqual([v.anuncio_de_referencia, v.logistica, v.tipo_do_anuncio, v.anuncios.length], ['MLB1000000003', 'fulfillment', 'gold_pro', 3], 'o de referência é o ativo com logística da tabela (o Full), não o pausado nem o Flex');
    assert.ok(v.avisos.some((a) => /1 anúncio\(s\) do mesmo SKU com outra categoria ou logística \(MLB1000000002: self_service\)/.test(a)), 'o outro ativo (Flex) é dito: ' + v.avisos.join(' | '));
    assert.match(v.classico.componentes.fonte_tarifa, /Full/);
    /* só o Flex: a tarifa vem, o frete fica pra depois (sem número) */
    const soFlex = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000002', preco: 100, log: 'self_service' }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
    assert.deepStrictEqual([soFlex.ok, soFlex.classico.ok, soFlex.classico.falta], [false, false, ['frete (flex_fica_pra_depois)']], 'anúncio só no Flex: sem a MC (o motoboy fica pra depois) — nunca a MC sem o frete');
    /* só pausado: usa, e avisa */
    const pausado = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000009', preco: 100, status: 'paused' }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
    assert.ok(pausado.ok && pausado.avisos.some((a) => /nenhum anúncio ATIVO/.test(a)));

    /* o que falta é DITO, e não há número */
    const faltas = async (cfg, base, re, oQue) => {
      const x = (await MARGEM.criar({ pedirML: mlFalso(cfg).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE, base))).canais.ml;
      const todas = [].concat(x.falta || [], (x.classico && x.classico.falta) || []);
      assert.ok(x.ok === false && todas.some((f) => re.test(f)) && x.mc === undefined && !(x.classico && x.classico.mc != null), oQue + ': ' + JSON.stringify(todas));
      return x;
    };
    const UM = { anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } };
    await faltas({ anuncios: {} }, {}, /nenhum anúncio do Mercado Livre com este SKU/, 'SKU sem anúncio');

    /* 25/12 — o dono: "e se o anúncio ainda não tiver sido publicado? pq pra saber quanto vender, eu tenho q saber antes
       qto vou pagar né". SEM anúncio: a categoria é a que o ML prevê pelo NOME do produto; a conta sai no Clássico e no Premium */
    {
      const preve = (q) => [{ domain_id: 'MLB-HAMMERS', category_id: 'MLB5678', category_name: 'Martelos' }];
      const semAn = mlFalso({ anuncios: {}, preve });
      const calc = MARGEM.criar({ pedirML: semAn.pedir });
      const s = (await calc.doProduto(Object.assign({ precos: { ml: 100 }, titulo: '  Martelo de   Unha 27mm Cabo Fibra ' }, BASE))).canais.ml;
      assert.strictEqual(s.ok, true, JSON.stringify(s));
      assert.deepStrictEqual([s.sem_anuncio, s.categoria_prevista, s.categoria, s.tipo_do_anuncio, s.logistica, s.anuncio_de_referencia], [true, { id: 'MLB5678', nome: 'Martelos' }, 'MLB5678', null, 'cross_docking', null]);
      const comAn = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
      assert.deepStrictEqual([s.classico.mc, s.premium.mc], [comAn.classico.mc, comAn.premium.mc], 'a mesma conta do anúncio publicado na Coleta (o falso cobra igual em toda categoria)');
      assert.ok(comAn.sem_anuncio === undefined && comAn.categoria_prevista === undefined, 'com anúncio, nada de previsão');
      assert.ok(/SEM ANÚNCIO.*PREVÊ pelo nome.*"Martelos" \(MLB5678\).*Confira/.test(s.avisos[0]) && /Coleta ou Agências/.test(s.avisos[1]) && !/R\$ 79/.test(s.avisos[1]), JSON.stringify(s.avisos));
      assert.ok(semAn.pedidos.includes('/sites/MLB/domain_discovery/search?limit=1&q=' + encodeURIComponent('Martelo de Unha 27mm Cabo Fibra')), 'o nome vai limpo (espaços juntados)');
      assert.ok(semAn.pedidos.some((p) => /listing_prices\?price=100&listing_type_id=gold_pro&category_id=MLB5678&currency_id=BRL&logistic_type=cross_docking$/.test(p)), 'a tarifa é pedida na categoria prevista');
      /* abaixo de R$ 79: diz que é o envio comum; e o nome já visto não é perguntado de novo */
      const antes = semAn.pedidos.filter((p) => p.includes('domain_discovery')).length;
      const b = (await calc.doProduto(Object.assign({ precos: { ml: 60 }, titulo: 'Martelo de Unha 27mm Cabo Fibra' }, BASE))).canais.ml;
      assert.ok(b.ok && /abaixo de R\$ 79, com o envio comum/.test(b.avisos[1]), JSON.stringify(b.avisos));
      assert.strictEqual(semAn.pedidos.filter((p) => p.includes('domain_discovery')).length, antes, 'a categoria prevista fica guardada');
      /* a categoria MARCADA no cadastro (quem pergunta manda) vale mais que a prevista — e não pergunta ao preditor */
      { const mm = mlFalso({ anuncios: {}, preve }); const x = (await MARGEM.criar({ pedirML: mm.pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo de Unha', categoriaML: 'MLB4321' }, BASE))).canais.ml;
        assert.deepStrictEqual([x.ok, x.sem_anuncio, x.categoria, x.categoria_do_cadastro, x.categoria_prevista], [true, true, 'MLB4321', 'MLB4321', undefined]);
        assert.ok(/marcada no cadastro do produto \(MLB4321\)/.test(x.avisos[0]) && /Coleta ou Agências/.test(x.avisos[1]) && x.avisos.length === 2 && !mm.pedidos.some((p) => p.includes('domain_discovery')), JSON.stringify(x.avisos));
        /* de outro site ou torta: não vale (cai na prevista) */
        for (const ruim of ['MLA4321', 'mlb1', 'MLB', 123, 'MLB12;x']) { const y = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: {}, preve }).pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo de Unha', categoriaML: ruim }, BASE))).canais.ml; assert.strictEqual(y.categoria, 'MLB5678', String(ruim)); }
        /* COM anúncio, a do anúncio manda */
        const z = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 }, categoriaML: 'MLB4321' }, BASE))).canais.ml;
        assert.deepStrictEqual([z.categoria, z.sem_anuncio, z.categoria_do_cadastro], ['MLB1234', undefined, undefined]); }
      /* o que NÃO vira número */
      const falta = async (cfg, titulo, re, oque) => { const x = (await MARGEM.criar({ pedirML: mlFalso(Object.assign({ anuncios: {} }, cfg)).pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo }, BASE))).canais.ml; assert.ok(x.ok === false && re.test(x.falta.join(' | ')) && x.classico === undefined, oque + ': ' + JSON.stringify(x)); };
      await falta({ preve }, '', /nenhum anúncio.*sem nome na planilha/, 'sem nome');
      await falta({ preve }, 'ab', /sem nome na planilha/, 'nome curto demais');
      await falta({ preve: () => [] }, 'Martelo de Unha', /não achou categoria pra o nome "Martelo de Unha"/, 'o ML não previu');
      await falta({ preve: () => ({ erro: 'x' }) }, 'Martelo de Unha', /não previu a categoria pelo nome \(a resposta não é uma lista\)/, 'resposta torta');
      await falta({ preve: () => [{ category_id: 'MLA123' }, { category_id: 'lixo' }, null] }, 'Martelo de Unha', /não achou categoria/, 'categoria de outro site ou torta não vale');
      await falta({ preve, falha: { domain_discovery: 'HTTP 500' } }, 'Martelo de Unha', /não previu a categoria pelo nome \(HTTP 500\)/, 'o ML caiu');
      /* a falha NÃO fica guardada: na vez seguinte pergunta de novo */
      { let vez = 0; const m2 = mlFalso({ anuncios: {}, preve: () => (++vez === 1 ? [] : preve()) }); const c2 = MARGEM.criar({ pedirML: m2.pedir });
        const e1 = (await c2.doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo de Unha' }, BASE))).canais.ml, e2 = (await c2.doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo de Unha' }, BASE))).canais.ml;
        assert.deepStrictEqual([e1.ok, e2.ok], [false, true]); }
      /* o anúncio que a busca achou mas o detalhe não trouxe NÃO é "sem anúncio": não prevê */
      const sumido = mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100, sumiu: true }] }, preve });
      const su = (await MARGEM.criar({ pedirML: sumido.pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo de Unha' }, BASE))).canais.ml;
      assert.ok(su.ok === false && !sumido.pedidos.some((p) => p.includes('domain_discovery')), JSON.stringify(su));
      /* o nome da categoria vem do ML: sem sinais de HTML, cortado; sem nome, só o código */
      const feio = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: {}, preve: () => [{ category_id: 'MLB9', category_name: '<b>Mar\ntelos</b>' + 'x'.repeat(200) }] }).pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo' }, BASE))).canais.ml;
      assert.ok(feio.categoria_prevista.nome.length <= 80 && !/[<>\n]/.test(feio.categoria_prevista.nome), feio.categoria_prevista.nome);
      const semNome = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: {}, preve: () => [{ category_id: 'MLB9' }] }).pedir }).doProduto(Object.assign({ precos: { ml: 100 }, titulo: 'Martelo' }, BASE))).canais.ml;
      assert.ok(semNome.categoria_prevista.nome === null && /PREVÊ pelo nome do produto — MLB9\./.test(semNome.avisos[0]), semNome.avisos[0]);
    }
    await faltas(Object.assign({ falha: { '/users/me': 'o Mercado Livre respondeu HTTP 401' } }, UM), {}, /a conta do Mercado Livre .*HTTP 401/, 'sem a conta');
    await faltas(Object.assign({ falha: { 'items/search': 'o Mercado Livre respondeu HTTP 500' } }, UM), {}, /a busca do anúncio pelo SKU não respondeu/, 'a busca falhou (não é "sem anúncio")');
    await faltas(Object.assign({ falha: { 'items/bulk': 'o Mercado Livre respondeu HTTP 500' } }, UM), {}, /o detalhe dos anúncios não veio/, 'o detalhe falhou');
    await faltas(Object.assign({ falha: { listing_prices: 'o Mercado Livre respondeu HTTP 429' } }, UM), {}, /tarifa \(o Mercado Livre respondeu HTTP 429\)/, 'a tarifa não veio');
    await faltas({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100, cat: null }] } }, {}, /a categoria do anúncio/, 'anúncio sem categoria');
    await faltas({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100, sumiu: true }] } }, {}, /^nenhum anúncio do Mercado Livre com este SKU$/, 'o item que o multiget devolve 404 (com corpo de erro) não é anúncio');
    await faltas(UM, { pesoG: null }, /frete \(sem_o_peso_da_embalagem\)/, 'sem o peso');
    await faltas(UM, { custo: null }, /^custo$/, 'sem o custo');
    await faltas(UM, { aliquota: { valor: null, fonte: 'padrao' } }, /aliquota_do_mes/, 'sem a alíquota do mês');
    await faltas(Object.assign({ nivel: undefined }, UM), {}, /frete \(reputacao_nao_informada\)/, 'sem a reputação (não se presume verde)');
    await faltas(Object.assign({ nivel: null }, UM), {}, /frete \(reputacao_nao_informada\)/, 'reputação sem nível (não se presume verde)');
    const semML = (await MARGEM.criar({}).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
    assert.match(semML.falta[0], /não tem a conta do Mercado Livre ligada/);
    /* uma das duas buscas falhou e a outra achou: usa, e avisa que pode haver outro */
    const meia = (await MARGEM.criar({ pedirML: mlFalso(Object.assign({ falha: { 'search?sku=': 'HTTP 500' } }, UM)).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
    assert.ok(meia.ok && meia.avisos.some((a) => /nem todos os anúncios/.test(a)));
    /* (Codex, #1777) a busca que veio CORTADA (o ML diz que há mais do que mandou; ou a união passa do teto) é incompleta: avisa,
       e "nenhum ativo" vira "nenhum ativo entre os vistos" */
    { const onze = Array.from({ length: 11 }, (_, i) => ({ id: 'MLB20000000' + (10 + i), preco: 100, status: 'paused' }));
      const c1 = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: onze } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
      assert.deepStrictEqual([c1.anuncios.length, c1.avisos.some((a) => /nem todos os anúncios do SKU vieram/.test(a)), c1.avisos.some((a) => /nenhum anúncio ativo ENTRE OS VISTOS/.test(a))], [10, true, true], 'onze anúncios, dez vistos: ' + c1.avisos.join(' | '));
      const c2 = (await MARGEM.criar({ pedirML: mlFalso({ total: 37, anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
      assert.ok(c2.ok && c2.avisos.some((a) => /nem todos os anúncios/.test(a)), 'o ML diz 37 e mandou 1: incompleta');
      /* a união das duas buscas passa do teto mesmo sem nenhuma estar cortada */
      const seis = (campo, base) => Array.from({ length: 6 }, (_, i) => ({ id: 'MLB3000000' + base + i, preco: 100, campo }));
      const c3 = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: seis('seller_sku', '10').concat(seis('sku', '20')) } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
      assert.deepStrictEqual([c3.anuncios.length, c3.avisos.some((a) => /nem todos os anúncios/.test(a))], [10, true], 'seis numa busca + seis na outra = doze: dez vistos, e fica dito');
      /* busca completa: nenhum aviso */
      const c4 = (await MARGEM.criar({ pedirML: mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }] } }).pedir }).doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml;
      assert.deepStrictEqual(c4.avisos.filter((a) => /nem todos|ENTRE OS VISTOS/.test(a)), []); }
    /* a loja é lida uma vez por hora, não a cada SKU */
    { let t = 1000; const ml3 = mlFalso(UM); const c = MARGEM.criar({ pedirML: ml3.pedir, agora: () => t });
      await c.doProduto(Object.assign({ precos: { ml: 100 } }, BASE)); await c.doProduto(Object.assign({ precos: { ml: 90 } }, BASE));
      assert.strictEqual(ml3.pedidos.filter((p) => p === '/users/me').length, 1);
      t += 60 * 60 * 1000 + 1; await c.doProduto(Object.assign({ precos: { ml: 90 } }, BASE));
      assert.strictEqual(ml3.pedidos.filter((p) => p === '/users/me').length, 2, 'passada uma hora, relê'); }
    /* a conta que falhou não fica guardada como loja */
    { const cfg = Object.assign({ falha: { '/users/me': 'HTTP 500' } }, UM); const ml4 = mlFalso(cfg); const c = MARGEM.criar({ pedirML: ml4.pedir });
      await c.doProduto(Object.assign({ precos: { ml: 100 } }, BASE)); delete cfg.falha['/users/me']; ml4.pedidos.length = 0;
      assert.strictEqual((await c.doProduto(Object.assign({ precos: { ml: 100 } }, BASE))).canais.ml.ok, true, 'na vez seguinte, com o ML de volta, a conta sai'); }

    /* SHOPEE e TIKTOK pela regra; MAGALU sem as condições da loja medidas: não presume, diz o que falta (o resto está no teste-magalu-margem) */
    const o = (await MARGEM.criar({ pedirML: mlFalso({}).pedir }).doProduto(Object.assign({ precos: { shopee: 100, tiktok: 100, magalu: 100 } }, BASE))).canais;
    assert.deepStrictEqual([o.shopee.ok, o.shopee.mc, o.shopee.mc_pct, o.shopee.componentes.tarifa, o.shopee.componentes.frete, o.shopee.componentes.imposto], [true, 28, 28, 34, 0, 8], 'Shopee a R$ 100: 14% + R$ 20 = R$ 34 → 100 − 30 − 34 − 8 = R$ 28');
    assert.deepStrictEqual([o.tiktok.mc, o.tiktok.componentes.tarifa], [44, 18], 'TikTok a R$ 100: 6% + R$ 6 + 6% = R$ 18 → R$ 44');
    assert.ok(o.shopee.nao_inclui.some((x) => /afiliado/.test(x)) && o.shopee.partes.length === 2 && /regra/.test(o.shopee.componentes.fonte_frete));
    assert.deepStrictEqual([o.magalu.ok, o.magalu.mc, /percentual do contrato/.test(o.magalu.falta[0])], [false, undefined, true]);
    const sh = (await MARGEM.criar({}).doProduto(Object.assign({ precos: { shopee: 50, tiktok: 40 } }, BASE))).canais;
    assert.deepStrictEqual([sh.shopee.componentes.tarifa, sh.shopee.mc, sh.tiktok.componentes.tarifa], [14.5, 1.5, 10.4], 'Shopee a R$ 50: 20% + R$ 4,50; TikTok a R$ 40: 10% + R$ 4 + 6%');
    assert.deepStrictEqual((await MARGEM.criar({}).doProduto(Object.assign({ precos: { shopee: 100 } }, BASE, { custo: null }))).canais.shopee.falta, ['custo'], 'Shopee sem o custo: falta, sem número');
    assert.deepStrictEqual((await MARGEM.criar({}).doProduto(Object.assign({ precos: { shopee: 'abc', tiktok: 0, ml: -5 } }, BASE))).canais, { shopee: { ok: false, falta: ['preco'] }, tiktok: { ok: false, falta: ['preco'] }, ml: { ok: false, falta: ['preco'] } });
    assert.deepStrictEqual((await MARGEM.criar({}).doProduto({ sku: ' ', precos: { ml: 1 } })), { sku: '', canais: {}, erro: 'sem o SKU' });
  }

  /* ═══ B — a rota, nas três empresas ═══ */
  process.env.ADMIN_KEY = 'chave-do-teste';
  for (const [empresa, prefixo] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['ambtotal', '/amb-checkout-offline']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'margem-' + empresa + '-'));
    fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 8 } }));
    fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ PARAFUSO: { custo: 12.5 } }));
    const imp = CAT.importar(dir, [['ID', 'Código', 'Descrição', 'Preço de custo', 'Peso bruto (Kg)', 'Fornecedor'], ['10', 'MARTELO', 'Martelo de Unha', '31,90', '0,800', 'Fulano'], ['11', 'PARAFUSO', 'Parafuso', '9,00', ''], ['12', 'SEMCUSTO', 'Sem custo', '0,00', '1.250,5'], ['13', 'NOVO', ' Serrote 20 pol ', '10,00', '0,400'], ['14', 'SEMNOME', '', '10,00', '0,400']], { quando: Date.parse('2026-12-20T12:00:00Z'), quem: 'teste', arquivo: 'p.csv' });
    assert.strictEqual(imp.ok, true, JSON.stringify(imp));
    const ml = mlFalso({ anuncios: { MARTELO: [{ id: 'MLB1000000001', preco: 100 }], PARAFUSO: [{ id: 'MLB1000000005', preco: 30 }] }, preve: (q) => (q === 'Serrote 20 pol' ? [{ category_id: 'MLB777', category_name: 'Serrotes' }] : []) });
    const fetch = async (url, op) => {
      assert.strictEqual(op.headers.Authorization, 'Bearer token-do-teste'); assert.ok(String(url).startsWith('https://api.mercadolibre.com/'));
      const r = await ml.pedir(String(url).slice('https://api.mercadolibre.com'.length));
      return r.erro ? { ok: false, status: 500, json: async () => null } : { ok: true, status: 200, json: async () => r.corpo };
    };
    let admin = false, lidoDe = null, quebrado = false;
    /* o cofre do Magalu desta empresa: 14,80%, R$ 5,00 por item e o nível de dezembro com 50% (pedidos inventados) */
    const cofreMagalu = { registros: (e) => { lidoDe = e; if (quebrado) throw new Error('ilegível'); return [1, 2, 3, 4].map((n) => ({ dia: '2026-12-0' + n, fonte: 'api', liquidado: true, cancelado: null, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: 20.45 })); } };
    const lerDisco = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } };
    const rota = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; },
      lerChaveAdmin: (req) => req.headers['x-admin-key'] || null, validarSessao: (c) => (c ? { nome: c } : null), agora: () => Date.parse('2026-12-25T15:00:00Z'),
      deps: () => ({ CACHE_DIR: dir, garantirTokenML: async () => 'token-do-teste', custoVigenteEm: (sku) => (sku === 'MARTELO' ? 30 : null), ehAdmin: () => admin, fetch, cofreMagalu,
        readJson: lerDisco, comCustosManuais: (m) => require('../lib/custo').comCustosManuais({ CACHE_DIR: dir, path, fs, readJson: lerDisco, writeJson: () => true }, m) }) });
    const chamar = async (qs, cab, metodo) => { const u = new URL('http://x' + prefixo + '/margem-do-produto' + qs); const res = {}; const t = await rota({ headers: cab || { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, metodo || 'GET', u); return Object.assign({ tratou: t }, res); };

    /* o produto que ainda NÃO tem anúncio: a rota manda o nome da planilha (a coluna Descrição) pra prever a categoria */
    { const n = (await chamar('?sku=NOVO&ml=100')).corpo.canais.ml;
      assert.ok(n.ok && n.sem_anuncio === true && n.categoria_prevista.id === 'MLB777' && n.classico.ok && n.premium.ok, empresa + ': ' + JSON.stringify(n));
      /* 2.1.40: o produto novo não está na planilha — a grade manda custo, peso e nome do cadastro */
      const FORA = '?sku=NAOESTA&ml=100&shopee=100';
      const semCad = (await chamar(FORA)).corpo; assert.ok(!semCad.canais.shopee.ok && !semCad.canais.ml.ok);
      const comCad = (await chamar(FORA + '&custo=8.16&peso_g=400&nome=Serrote%2020%20pol')).corpo;
      assert.deepStrictEqual([comCad.custo.valor, comCad.peso_g.valor, comCad.canais.shopee.ok, comCad.canais.ml.classico.ok, comCad.canais.ml.categoria_prevista.id], [8.16, 400, true, true, 'MLB777']);
      assert.ok(/cadastro do Bling/.test(comCad.custo.fonte) && /cadastro do Bling/.test(comCad.peso_g.fonte));
      const comDash = (await chamar('?sku=MARTELO&ml=100&custo=99&peso_g=900')).corpo;
      assert.deepStrictEqual([comDash.custo.valor, comDash.peso_g.valor], [30, 900], 'o custo do DASHBOARD manda; o peso do cadastro é o mais novo');
      const torto = (await chamar(FORA + '&custo=abc&peso_g=-5&nome=')).corpo; assert.deepStrictEqual([torto.custo.valor, torto.peso_g.valor], [null, null]);
      const cm = (await chamar('?sku=SEMNOME&ml=100&categoria_ml=MLB4321')).corpo.canais.ml;
      assert.ok(cm.ok && cm.categoria_do_cadastro === 'MLB4321', JSON.stringify(cm));
      for (const ruim of ['mlb1', 'MLB12x', 'MLB', '<x>']) { const e = await chamar('?sku=NOVO&ml=100&categoria_ml=' + encodeURIComponent(ruim)); assert.ok(e.st === 400 && e.corpo.ok === false && (ruim === 'MLB' || !JSON.stringify(e.corpo).includes(ruim)), ruim); }   /* e o que veio torto não é repetido na resposta */
      const sn = (await chamar('?sku=SEMNOME&ml=100')).corpo.canais.ml;
      assert.ok(sn.ok === false && /sem nome na planilha/.test(sn.falta.join()), JSON.stringify(sn)); }
    const r = await chamar('?sku=MARTELO&ml=100&shopee=100&tiktok=100&magalu=100');
    assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.empresa, r.corpo.sku, r.corpo.custo, r.corpo.peso_g.valor, r.corpo.aliquota], [200, true, empresa, 'MARTELO', { valor: 30, fonte: 'o custo do dashboard, hoje' }, 800, { valor: 8, fonte: 'painel', mes: '2026-12' }],
      empresa + ': o custo do dashboard, o peso da planilha do Bling (0,800 kg → 800 g) e a alíquota do mês');
    assert.deepStrictEqual([r.corpo.canais.ml.classico.mc, r.corpo.canais.ml.premium.mc, r.corpo.canais.shopee.mc, r.corpo.canais.tiktok.mc, r.corpo.canais.magalu.mc], [33.65, 28.65, empresa === 'ambtotal' ? 27.51 : 28, 44, 21.75], empresa + (empresa === 'ambtotal' ? ' (com o seguro de envio de R$ 0,49 da Shopee dela)' : '') + ': o martelo a R$ 100 nos quatro canais (Magalu: 100 − 30 − 19,80 − 20,45 − 8)');
    assert.strictEqual(lidoDe, empresa, 'as condições são as desta empresa');
    /* a Amazon nas três empresas: 100 − 30 − (11 + 2,50) − 15,70 (0,82 kg pelo DBA) − 8; e o lucro pedido */
    { const a = (await chamar('?sku=MARTELO&amazon=100')).corpo.canais.amazon; assert.deepStrictEqual([a.ok, a.mc, a.categoria_amazon.chave, a.full.mc], [true, 32.8, 'ferramentas', [34.05]], empresa + ': ' + JSON.stringify(a)); }
    assert.strictEqual((await chamar('?sku=MARTELO&magalu=100&cm3=52416')).corpo.canais.magalu.componentes.frete, 38.95, 'o volume da embalagem conta: 8,75 kg cubados');
    quebrado = true; { const q = (await chamar('?sku=MARTELO&magalu=100')).corpo.canais.magalu; assert.deepStrictEqual([q.mc, /não sei o nível/.test(q.aproximado)], [1.3, true], 'cofre ilegível: o percentual é o do contrato e o frete sai cheio (100 − 30 − 19,80 − 40,90 − 8)'); }
    /* 25/12: a apuração que a Toolbox leu no Magalu — vale quando nenhuma venda DESTE mês mostra o nível, sem o ≈ do nível; a venda do mês manda nela */
    { const arq = path.join(dir, '_magalu-apuracao.json'), por = (desconto) => fs.writeFileSync(arq, JSON.stringify({ '2026-12': { apurada_em: '2026-11-21', desconto, pct: null } })), q = async () => { const x = (await chamar('?sku=MARTELO&magalu=100&cm3=1000')).corpo.canais.magalu; return [x.mc, /nível/.test(x.aproximado)]; };
      por('50'); assert.deepStrictEqual(await q(), [21.75, false]); por('sem'); assert.deepStrictEqual(await q(), [1.3, false]); quebrado = false; assert.deepStrictEqual(await q(), [21.75, false], 'dezembro foi cobrado com 50%'); fs.unlinkSync(arq); } quebrado = false;
    /* o Flex (2.1.45): o motoboy da ⚙️ da empresa; sem nada salvo, 12 no ML, 9 na Shopee e 12 no Magalu */
    { const fx = (x) => [x.canais.ml.classico.flex.mc, x.canais.ml.premium.flex.mc, x.canais.shopee.flex.mc, x.canais.magalu.flex.mc, x.canais.tiktok.flex], sh = empresa === 'ambtotal' ? 0.49 : 0, c2 = (v) => Math.round(v * 100) / 100;
      assert.deepStrictEqual(fx(r.corpo), [[39.4], [34.4], [c2(27 - sh)], [35.1], undefined], empresa + ': ML 100 − 30 − 11,50 − 12 + 0,90 − 8; Shopee 28 − 9 + 8; Magalu 100 − 30 − 19,80 − 12 + 4,90 − 8');
      const cf = path.join(dir, '_config-fiscal.json'), antes = fs.readFileSync(cf, 'utf8'); fs.writeFileSync(cf, JSON.stringify(Object.assign(JSON.parse(antes), { flex: { ml: 10, shopee: 0, magalu: 15, outros: 1 } })));
      assert.deepStrictEqual(fx((await chamar('?sku=MARTELO&ml=100&shopee=100&tiktok=100&magalu=100')).corpo), [[41.4], [36.4], [c2(36 - sh)], [32.1], undefined]); fs.writeFileSync(cf, antes); }
    lidoDe = null; await chamar('?sku=MARTELO&shopee=100'); assert.strictEqual(lidoDe, null, 'sem o Magalu no pedido, o cofre não é lido');
    assert.match(r.corpo.peso_g.fonte, /Peso bruto da planilha de produtos do Bling \(exportada em 2026-12-20\)/);
    assert.ok(!/token-do-teste|chave-do-teste|Fulano/.test(JSON.stringify(r.corpo)), empresa + ': nenhuma credencial nem o fornecedor na resposta');
    /* sem faixa de custo hoje: o custo atual do dashboard; sem ele, o da planilha; sem nenhum, falta */
    const pf = await chamar('?sku=PARAFUSO&ml=30&shopee=30');
    assert.deepStrictEqual([pf.corpo.custo, pf.corpo.peso_g.valor, pf.corpo.peso_g.motivo], [{ valor: 12.5, fonte: 'o custo atual do dashboard' }, null, 'o produto está sem o Peso bruto no Bling'], empresa + ': custo do _custos.json; sem peso, dito');
    assert.deepStrictEqual([pf.corpo.canais.ml.ok, pf.corpo.canais.ml.classico.falta, pf.corpo.canais.shopee.ok], [false, ['frete (sem_o_peso_da_embalagem)'], true], empresa + ': sem peso não há MC do ML (a da Shopee, que não depende do peso, sai)');
    fs.writeFileSync(path.join(dir, '_custos.json'), '{}');
    assert.match((await chamar('?sku=PARAFUSO&shopee=30')).corpo.custo.fonte, /Preço de custo da planilha de produtos do Bling/, empresa + ': sem custo no dashboard, o da planilha');
    const sc = await chamar('?sku=SEMCUSTO&shopee=30');
    assert.deepStrictEqual([sc.corpo.custo.valor, sc.corpo.custo.motivo, sc.corpo.canais.shopee.falta, sc.corpo.peso_g.valor], [null, 'sem custo no dashboard nem na planilha de produtos do Bling', ['custo'], 1250500], empresa + ': custo "0,00" é SEM custo (não zero); "1.250,5" kg é lido certo');
    const nx = await chamar('?sku=NAOEXISTE&shopee=30');
    assert.match(nx.corpo.peso_g.motivo, /não está na planilha de produtos do Bling guardada/);
    /* (Codex, #1777) o custo lançado À MÃO no dashboard e o de-para valem antes da planilha — a mesma junção do dashboard */
    fs.writeFileSync(path.join(dir, '_custos-manuais.json'), JSON.stringify({ MANUAL1: { custo: 30, sku: 'MANUAL1' } }));
    fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ 'NOVO-220V': { custo: 44.4, id: 9 } }));
    fs.writeFileSync(path.join(dir, '_sku-depara.json'), JSON.stringify({ VELHO: { para: 'NOVO-220V' } }));
    const man = await chamar('?sku=MANUAL1&shopee=100');
    assert.deepStrictEqual([man.corpo.custo, man.corpo.canais.shopee.mc], [{ valor: 30, fonte: 'o custo lançado à mão no dashboard' }, empresa === 'ambtotal' ? 27.51 : 28], empresa + ': o custo manual do dashboard entra (antes dava falta de custo)');
    const dp = await chamar('?sku=velho&shopee=100');
    assert.deepStrictEqual([dp.corpo.custo.valor, /de-para/.test(dp.corpo.custo.fonte)], [44.4, true], empresa + ': o SKU antigo herda o custo do destino pelo de-para (e a caixa do código não importa): ' + JSON.stringify(dp.corpo.custo));
    fs.writeFileSync(path.join(dir, '_custos.json'), '{}'); fs.unlinkSync(path.join(dir, '_custos-manuais.json')); fs.unlinkSync(path.join(dir, '_sku-depara.json'));
    /* (Codex, #1777) o SKU é o CÓDIGO, nunca o ID do Bling: o SKU "10" não é o produto de ID 10 (o MARTELO) */
    { const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'margem-id-'));
      fs.writeFileSync(path.join(d2, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 8 } }));
      CAT.importar(d2, [['ID', 'Código', 'Preço de custo', 'Peso bruto (Kg)'], ['123', 'OUTRO', '80,00', '9,000'], ['456', '123', '30,00', '0,500'], ['7', 'dup', '1,00', '1'], ['8', 'DUP', '2,00', '2'], ['9', 'Parafuso-M8', '3,00', '0,010']], { quando: Date.parse('2026-12-20T12:00:00Z'), quem: 't', arquivo: 'p.csv' });
      const r2 = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (req) => req.headers['x-admin-key'] || null, validarSessao: () => null, agora: () => Date.parse('2026-12-25T15:00:00Z'),
        deps: () => ({ CACHE_DIR: d2, readJson: lerDisco }) });
      const ch2 = async (qs) => { const u = new URL('http://x' + prefixo + '/margem-do-produto' + qs); const res = {}; await r2({ headers: { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, 'GET', u); return res.corpo; };
      const n = await ch2('?sku=123&shopee=100');
      assert.deepStrictEqual([n.custo.valor, n.peso_g.valor, n.canais.shopee.mc], [30, 500, empresa === 'ambtotal' ? 27.51 : 28], empresa + ': o SKU "123" é o produto de CÓDIGO 123 (custo 30, 500 g), não o de ID 123 (custo 80): MC R$ 28, não −R$ 22');
      const semCodigo = await ch2('?sku=456&shopee=100');
      assert.deepStrictEqual([semCodigo.custo.valor, semCodigo.peso_g.valor, semCodigo.canais.shopee.falta], [null, null, ['custo']], empresa + ': "456" é um ID, não um código: não há produto com esse SKU (nada do produto de ID 456)');
      const dup = await ch2('?sku=dup&shopee=100');
      assert.deepStrictEqual([dup.custo.valor, dup.peso_g.valor, /há 2 produtos com este código/.test(dup.peso_g.motivo)], [null, null, true], empresa + ': código em dois produtos: não escolhe um');
      assert.deepStrictEqual([(await ch2('?sku=PARAFUSO-m8&shopee=100')).peso_g.valor, /esta loja não tem a conta do Mercado Livre ligada aqui/.test((await ch2('?sku=123&ml=100')).canais.ml.falta[0])], [10, true], empresa + ': a caixa do código não importa; loja sem ML ligado, dito'); }
    /* (Codex, #1777) a renovação do token que TRAVA não segura a rota: passou do prazo, o ML falha e os outros canais saem */
    { let soltar; const travado = new Promise((r) => { soltar = r; });
      const r3 = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, prazoMs: 40, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (req) => req.headers['x-admin-key'] || null, validarSessao: () => null,
        deps: () => ({ CACHE_DIR: dir, custoVigenteEm: () => 30, garantirTokenML: () => travado, fetch: async () => { throw new Error('não era pra chamar o ML sem token'); } }) });
      const u3 = new URL('http://x' + prefixo + '/margem-do-produto?sku=MARTELO&ml=100&shopee=100'); const res3 = {}; const t0 = Date.now();
      await r3({ headers: { 'x-admin-key': 'chave-do-teste' } }, res3, u3.pathname, 'GET', u3);
      assert.ok(Date.now() - t0 < 2000, empresa + ': a rota respondeu sem esperar a renovação');
      assert.deepStrictEqual([/a renovação do token não respondeu no prazo/.test(res3.corpo.canais.ml.falta[0]), res3.corpo.canais.shopee.mc], [true, empresa === 'ambtotal' ? 27.51 : 28], empresa + ': o ML diz que o token não veio no prazo, e a Shopee sai: ' + JSON.stringify(res3.corpo.canais.ml.falta));
      soltar('token-atrasado'); }
    /* o token que LANÇA também é dito */
    { const r4 = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (req) => req.headers['x-admin-key'] || null, validarSessao: () => null,
        deps: () => ({ CACHE_DIR: dir, custoVigenteEm: () => 30, garantirTokenML: () => { throw new Error('refresh recusado'); } }) });
      const u4 = new URL('http://x' + prefixo + '/margem-do-produto?sku=MARTELO&ml=100'); const res4 = {};
      await r4({ headers: { 'x-admin-key': 'chave-do-teste' } }, res4, u4.pathname, 'GET', u4);
      assert.match(res4.corpo.canais.ml.falta[0], /não está disponível \(refresh recusado\)/); }
    /* sem a alíquota do mês: falta */
    fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-11': 8 } }));
    /* 25/12/2026 (o dono: "dá pra usar o do último mês salvo"): sem a de dezembro, vale a do mês mais recente lançado — e fica DITO */
    { fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-09': 20, '2026-11': 10, '2026-12': 0, '2027-01': 50 } }));
      const u = await chamar('?sku=MARTELO&shopee=100');
      assert.deepStrictEqual([u.corpo.aliquota, u.corpo.canais.shopee.componentes.imposto, u.corpo.canais.shopee.mc], [{ valor: 10, fonte: 'painel', mes: '2026-12', usada_de: '2026-11', aviso: 'a alíquota de 2026-12 não foi lançada: usei a de 2026-11' }, 10, empresa === 'ambtotal' ? 25.51 : 26],
        empresa + ': sem a alíquota de dezembro (o zero é campo em branco), vale a de NOVEMBRO (a mais recente pra trás — não a de setembro, nem a de janeiro que ainda não chegou)');
      fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2025-12': 9 } }));
      assert.deepStrictEqual([(await chamar('?sku=MARTELO&shopee=100')).corpo.aliquota.usada_de, (await chamar('?sku=MARTELO&shopee=100')).corpo.canais.shopee.componentes.imposto], ['2025-12', 9], empresa + ': até 12 meses pra trás');
      fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2025-11': 9 } }));
      const s = await chamar('?sku=MARTELO&shopee=100');
      assert.deepStrictEqual([s.corpo.canais.shopee.falta, s.corpo.aliquota], [['aliquota_do_mes'], { valor: null, fonte: 'padrao', mes: '2026-12' }], empresa + ': mais velha que 12 meses não vale: falta, sem número');
      fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 8, '2026-11': 10 } }));
      assert.deepStrictEqual((await chamar('?sku=MARTELO&shopee=100')).corpo.aliquota, { valor: 8, fonte: 'painel', mes: '2026-12' }, empresa + ': com a do mês lançada, é ela (sem aviso)'); }
    /* quem pode e o que é recusado */
    assert.deepStrictEqual([(await chamar('?sku=MARTELO&ml=100', {})).st, (await chamar('?sku=MARTELO&ml=100', { 'x-admin-key': 'errada' })).st, (await chamar('?sku=MARTELO&ml=100', { cookie: 'estoquista' })).st], [404, 404, 404], empresa + ': sem a chave, com a chave errada ou logado sem ser admin: 404');
    admin = true;
    assert.strictEqual((await chamar('?sku=MARTELO&shopee=100', { cookie: 'dono' })).st, 200, empresa + ': o admin logado pode');
    admin = false;
    assert.deepStrictEqual([(await chamar('?ml=100')).st, (await chamar('?sku=MARTELO')).st, (await chamar('?sku=MARTELO&ml=100', null, 'POST')).st, (await chamar('?sku=' + 'A'.repeat(81) + '&ml=1')).st], [400, 400, 405, 400]);
    /* o ML respondendo erro HTTP com corpo JSON: é erro (não é lido como resposta) */
    { const rotaErro = ROTA.criar({ EMPRESA: empresa, PREFIXO: prefixo, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (req) => req.headers['x-admin-key'] || null, validarSessao: () => null,
        deps: () => ({ CACHE_DIR: dir, garantirTokenML: async () => 'token-do-teste', custoVigenteEm: () => 30, fetch: async () => ({ ok: false, status: 403, json: async () => ({ id: 123456, site_id: 'MLB', message: 'forbidden' }) }) }) });
      const ue = new URL('http://x' + prefixo + '/margem-do-produto?sku=MARTELO&ml=100'); const re = {};
      await rotaErro({ headers: { 'x-admin-key': 'chave-do-teste' } }, re, ue.pathname, 'GET', ue);
      assert.match(re.corpo.canais.ml.falta[0], /a conta do Mercado Livre \(.*HTTP 403/, empresa + ': HTTP 403 do ML é erro: ' + JSON.stringify(re.corpo.canais.ml.falta)); }
    const u2 = new URL('http://x' + prefixo + '/outra-rota'); assert.strictEqual(await rota({ headers: {} }, {}, u2.pathname, 'GET', u2), false, empresa + ': não rouba rota dos outros');
  }
  assert.deepStrictEqual([ROTA.numeroBr('1,250'), ROTA.numeroBr('1.250,5'), ROTA.numeroBr('0,00'), ROTA.numeroBr(''), ROTA.numeroBr('x'), ROTA.numeroBr(2.5), ROTA.numeroBr('3.75'), ROTA.numeroBr(-1)], [1.25, 1250.5, null, null, null, 2.5, 3.75, null]);

  _fim = true;
  console.log('ok — a margem de contribuição de um produto num preço: o martelo do dono (R$ 100, custo R$ 30) dá R$ 33,65 no Clássico e R$ 28,65 no Premium, com a tarifa perguntada ao ML e o envio da tabela; abaixo de R$ 79 entra a tarifa fixa; Shopee e TikTok pela regra; Magalu sem número; o que falta é dito e não vira número; a rota junta custo, peso e alíquota nas três empresas, só pro admin');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
