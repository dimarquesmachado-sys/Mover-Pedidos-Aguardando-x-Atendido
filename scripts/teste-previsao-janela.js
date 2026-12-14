'use strict';
/* 13/12 — parecer do Codex de 13/12, passo 09 · 6.3: a PREVISÃO DE VENDAS (rota /previsao-vendas, lib/checkout/historico.js).
   Os achados, conferidos no código antes do conserto:
     · a base de "30 dias" pedia 31 datas (de = hoje − 30 e até = hoje, as duas pontas dentro) — a média por dia dividia 31 dias
       de venda por 30, e os "últimos 30" da tendência tinham 31 datas contra 30 dos anteriores; e o "hoje" era o de UTC;
     · passando do teto de 120.000 itens a resposta saía ok com o total CORTADO — e, lida do mais velho pro mais novo, o que
       ficava de fora eram os dias MAIS NOVOS;
     · o corte de 400 SKUs vinha antes da busca da tela.
   Exercita o HANDLER DE PRODUÇÃO das três empresas (as fachadas montam lib/checkout/historico.js) com um Supabase de mentira
   e o relógio parado às 22h30 de Brasília (01h30 de UTC do dia seguinte). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let base = [];        /* as linhas que o Supabase de mentira tem, já do dia mais novo pro mais velho */
const urls = [];
const fakeFetch = async (url) => {
  urls.push(url);
  const off = Number((String(url).match(/[?&]offset=(\d+)/) || [])[1] || 0), lim = Number((String(url).match(/[?&]limit=(\d+)/) || [])[1] || 1000);
  const r = base.slice(off, off + lim);
  return { ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r) };
};
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: fakeFetch };
process.env.ADMIN_KEY = 'chave-teste';
const AGORA = Date.parse('2026-12-13T01:30:00Z');   /* 12/12, 22h30 em Brasília */
Date.now = () => AGORA;
const H = require('../lib/checkout/historico');

const dia = (n) => new Date(Date.parse('2026-12-12T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);   /* n dias antes de hoje (SP) */
const linha = (n, sku, q) => ({ sku, descricao: 'Produto ' + sku, quantidade: q, valor_produto: 10 * q, margem: 3 * q, data_venda: dia(n) });

(async () => {
  /* a peça pura: a janela */
  assert.deepStrictEqual(H.janelaDaPrevisao(AGORA, 30), { hoje: '2026-12-12', de: '2026-11-13', corte30: '2026-11-13', corte60: '2026-10-14' },
    'a janela de 30 dias não tem 30 datas no dia de São Paulo');
  assert.deepStrictEqual(H.janelaDaPrevisao(Date.parse('2026-12-12T15:00:00Z'), 90).de, '2026-09-14', 'a janela de 90 dias não tem 90 datas');

  for (const [pasta, arq] of [['good-checkout-offline', 'historico-good'], ['amb-checkout-offline', 'amb-historico'], ['girassol-backup-offline', 'historico']]) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-'));
    const histCache = {};
    let resp = null;
    const json = (res, st, obj) => { resp = { st, obj }; };
    const h = require('../' + pasta + '/' + arq).rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache, CACHE_DIR: tmp, json });
    const chama = async (qs) => { resp = null; for (const k of Object.keys(histCache)) delete histCache[k]; urls.length = 0;
      await h({ method: 'GET', headers: {} }, {}, new URL('http://x/' + pasta + '/previsao-vendas?k=chave-teste&' + qs)); return resp.obj; };

    /* 1) a janela pedida ao Supabase: 30 datas, no dia de São Paulo, do mais novo pro mais velho */
    base = [];
    let r = await chama('base=30');
    assert.ok(/data_venda=gte\.2026-11-13&data_venda=lte\.2026-12-12/.test(urls[0]), pasta + ': a janela de 30 dias pedida não é 13/11 → 12/12 (São Paulo) → ' + urls[0]);
    assert.ok(/order=data_venda\.desc/.test(urls[0]), pasta + ': a leitura não vem do dia mais novo pro mais velho');
    assert.deepStrictEqual([r.ok, r.de, r.ate, r.base_dias, r.base_pedida, r.truncado], [true, '2026-11-13', '2026-12-12', 30, 30, false], pasta + ': ' + JSON.stringify(r).slice(0, 200));

    /* 2) os últimos 30 (hoje e os 29 antes) contra os 30 anteriores; o dia 60 não entra em nenhum dos dois */
    base = [linha(0, 'A', 1), linha(29, 'A', 2), linha(30, 'A', 4), linha(59, 'A', 8), linha(60, 'A', 16), linha(89, 'A', 32)];
    r = await chama('base=90');
    let a = r.produtos.find((x) => x.sku === 'A');
    assert.deepStrictEqual([a.un, a.un30, a.un_30_60, a.tendencia, a.media_dia], [63, 3, 12, -75, 0.7], pasta + ': as janelas da tendência → ' + JSON.stringify(a));
    assert.strictEqual(r.de, dia(89), pasta + ': a base de 90 não começa 89 dias antes de hoje');

    /* 2b) 14/12 (revisão do Codex de 14/12, R17) cinco vendas contra zero: "sem base anterior", não +100%; sem venda nas duas
           janelas (vendeu antes dos 60 dias), 0% como antes; com base, a conta de sempre e o campo falso */
    base = [linha(3, 'N', 5), linha(10, 'B', 4), linha(40, 'B', 2), linha(75, 'Z', 2)];
    r = await chama('base=90');
    const t17 = (sku) => { const x = r.produtos.find((p) => p.sku === sku); return [x.un30, x.un_30_60, x.tendencia, x.sem_base_anterior]; };
    assert.deepStrictEqual([t17('N'), t17('B'), t17('Z')], [[5, 0, null, true], [4, 2, 100, false], [0, 0, 0, false]], pasta + ': crescimento sobre zero → ' + JSON.stringify(r.produtos));
    assert.deepStrictEqual(['p7', 'p30', 'p365'].map((k) => r.produtos.find((p) => p.sku === 'N')[k]), [1, 4, 28], pasta + ': a projeção do N mudou (o R17 é só a exibição): ' + JSON.stringify(r.produtos.find((p) => p.sku === 'N')));
    /* base de 30: nenhum dos dois — sem tendência e sem o aviso (não há os 30 anteriores pra comparar) */
    r = await chama('base=30');
    assert.deepStrictEqual(t17('N'), [5, null, null, false], pasta + ': base de 30 não é "sem base anterior"');

    /* 3) base de 30: os 30 anteriores não estão na base — sem tendência (antes: +100% pra todo produto, e ia pra planilha) */
    base = [linha(0, 'A', 3), linha(10, 'B', 1)];
    r = await chama('base=30');
    a = r.produtos.find((x) => x.sku === 'A');
    assert.deepStrictEqual([a.tendencia, a.un_30_60, a.un30, a.media_dia, a.p30], [null, null, 3, 0.1, 3], pasta + ': base de 30 com tendência → ' + JSON.stringify(a));

    /* 4) sem o corte de 400 SKUs (vinha ANTES da busca da tela): os 450 vêm, e o total bate com a soma do detalhe */
    base = Array.from({ length: 450 }, (_, i) => linha(i % 30, 'S' + i, 1 + (i % 3)));
    base.sort((x, y) => (x.data_venda < y.data_venda ? 1 : x.data_venda > y.data_venda ? -1 : 0));
    r = await chama('base=30');
    assert.deepStrictEqual([r.skus, r.produtos.length, r.linhas], [450, 450, 450], pasta + ': o corte de 400 SKUs continua');
    assert.strictEqual(r.produtos.reduce((s, x) => s + x.un, 0), base.reduce((s, x) => s + x.quantidade, 0), pasta + ': o total não bate com a soma do detalhe');

    /* 5) O TETO: 700 itens por dia, 120.000 lidos = 171 dias inteiros + 300 do 172º. O 172º (pela metade) sai, a base vira os
          171 inteiros e isso é dito; as contas são as dessa base */
    base = [];
    for (let n = 0; n < 200; n++) for (let i = 0; i < 700; i++) base.push(linha(n, 'T' + (i % 7), 1));
    r = await chama('base=365');
    assert.deepStrictEqual([r.ok, r.truncado, r.base_pedida, r.base_dias, r.de, r.linhas, r.teto_linhas], [true, true, 365, 171, dia(170), 171 * 700, 120000],
      pasta + ': o teto → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })));
    assert.ok(urls.length === 121 && /limit=1&offset=120000/.test(urls[120]), pasta + ': leu além do teto (ou não conferiu se sobrou alguma linha)');
    const somaMedia = r.produtos.reduce((s, x) => s + x.media_dia, 0);
    assert.ok(Math.abs(somaMedia - 700) < 0.01, pasta + ': a média por dia não é a da base encurtada (700/dia) → ' + somaMedia);
    assert.strictEqual(r.produtos.reduce((s, x) => s + x.un, 0), 171 * 700, pasta + ': o dia lido pela metade entrou na conta');
    assert.ok(r.produtos.every((x) => x.tendencia === -0 || x.tendencia === 0), pasta + ': a tendência de um ritmo constante não é zero');
    assert.ok(histCache[Object.keys(histCache)[0]], pasta + ': a resposta da base encurtada (certa e dita) não foi pro cache');

    /* 5a) o teto na virada do dia: 1.000 itens por dia, 120.000 lidos = 120 dias inteiros (a linha a mais é do 121º): o
           último dia lido está inteiro e entra */
    base = [];
    for (let n = 0; n < 200; n++) for (let i = 0; i < 1000; i++) base.push(linha(n, 'V' + (i % 4), 1));
    r = await chama('base=365');
    assert.deepStrictEqual([r.ok, r.truncado, r.base_dias, r.de, r.linhas], [true, true, 120, dia(119), 120000], pasta + ': o teto na virada do dia tirou um dia inteiro → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })));
    assert.strictEqual(r.produtos.reduce((s, x) => s + x.un, 0), 120000, pasta + ': o último dia, inteiro, não entrou na conta');

    /* 5b) EXATAMENTE o teto (Codex #1295): 4.000 itens em cada um dos 30 dias = 120.000 — o período foi lido inteiro: nada
           encurta (antes o último dia, inteiro, saía, e a base de 30 virava "não se sabe") */
    base = [];
    for (let n = 0; n < 30; n++) for (let i = 0; i < 4000; i++) base.push(linha(n, 'X' + (i % 3), 1));
    r = await chama('base=30');
    assert.deepStrictEqual([r.ok, r.truncado, r.base_dias, r.de, r.linhas, urls.length], [true, false, 30, dia(29), 120000, 121], pasta + ': o período com exatamente o teto de itens foi tratado como cortado → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })));

    /* 5c) 14/12 (revisão do Codex de 14/12, R16) O DIA VAZIO NA FRONTEIRA DO TETO: 120.000 linhas de uma unidade nos 59 dias mais
           novos, o 60º SEM venda e a próxima linha no 61º. A linha a mais (a 1ª excluída) prova todas as datas depois dela — a vazia
           também: a base tem 60 datas, 2.000 por dia (antes: 59 datas, 2.033,9 por dia — outra projeção com as mesmas vendas) */
    base = Array.from({ length: 120000 }, (_, i) => linha(Math.floor(i * 59 / 120000), 'W', 1)).concat([linha(60, 'W', 1)]);
    r = await chama('base=90');
    assert.deepStrictEqual([r.ok, r.truncado, r.base_dias, r.de, r.linhas, r.produtos[0].media_dia], [true, true, 60, dia(59), 120000, 2000],
      pasta + ': o dia vazio na fronteira do teto sumiu da base → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })));
    /* e com 29 datas de venda mais a vazia: 30 datas provadas — a previsão sai (antes era recusada: "menos de 30") */
    base = Array.from({ length: 120000 }, (_, i) => linha(Math.floor(i * 29 / 120000), 'Y', 1)).concat([linha(30, 'Y', 1)]);
    r = await chama('base=60');
    assert.deepStrictEqual([r.ok, r.truncado, r.base_dias, r.de], [true, true, 30, dia(29)], pasta + ': 29 datas com venda + a vazia não deram 30 → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })).slice(0, 300));
    /* a 1ª linha de fora sem data: não prova nada — a base é a dos dias lidos inteiros, como antes (e não quebra a rota) */
    base = Array.from({ length: 120000 }, (_, i) => linha(Math.floor(i * 59 / 120000), 'X', 1)).concat([Object.assign(linha(75, 'X', 1), { data_venda: null })]);
    r = await chama('base=90');
    assert.deepStrictEqual([r.ok, r.base_dias, r.de], [true, 59, dia(58)], pasta + ': a linha de fora sem data → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })).slice(0, 300));
    /* e a 1ª linha de fora é de ANTES do período pedido: todas as datas dele estão provadas — a base é a pedida, nunca maior */
    base = Array.from({ length: 120000 }, (_, i) => linha(Math.floor(i * 59 / 120000), 'X', 1)).concat([linha(75, 'X', 1)]);
    r = await chama('base=60');
    assert.deepStrictEqual([r.ok, r.base_dias, r.de, r.produtos[0].media_dia], [true, 60, dia(59), 2000], pasta + ': a linha de fora antes do período → ' + JSON.stringify(Object.assign({}, r, { produtos: undefined })).slice(0, 300));

    /* 6) o teto antes de 30 dias inteiros: não se sabe — ok:false, sem número e sem cache */
    base = [];
    for (let n = 0; n < 40; n++) for (let i = 0; i < 5000; i++) base.push(linha(n, 'U' + (i % 5), 1));
    r = await chama('base=60');
    assert.strictEqual(r.ok, false, pasta + ': o teto antes de 30 dias virou número');
    assert.ok(/não mostro número de uma base cortada/.test(r.erro), pasta + ': o motivo não é dito → ' + r.erro);
    assert.strictEqual(Object.keys(histCache).length, 0, pasta + ': a base cortada foi pro cache');
  }
  console.log('ok — previsão de vendas (6.3): a base tem as N datas pedidas no dia de São Paulo; os últimos 30 contra os 30 anteriores; sem tendência abaixo de 60 dias; sem o corte de 400 SKUs (o total bate com o detalhe); o teto encurta a base pros dias inteiros e diz; antes de 30 dias, não se sabe — nas três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
