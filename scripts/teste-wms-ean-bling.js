'use strict';
/* scripts/teste-wms-ean-bling.js — O CÓDIGO BIPADO NO WMS TEM QUE SER O QUE A EXPEDIÇÃO ACEITA (07/12/2026, WMS v120).
   O dono, depois do KJDD-E-076-GOLD da GOOD (o produto chegou com o EAN novo, 7898680307983; o Bling ainda tinha o velho,
   7898680302803; e o WMS aceitou o novo calado): "O ideal é o ean do SKU valer… Tinha q ter uma tela de erro. O EAN tem q
   conversar la com o Bling. Senao pode acabar dando erro depois no checkout offline pra expedir pedido".
   Com o código de produção:
   A. a busca (lib/checkout/rotas-catalogo › /buscar-produto): o produto achado leva o EAN que a expedição aceita (`ean_bling`
      — lib/checkout/produtos › primeiroEan) e os da 📦 caixa (`caixa`); sem EAN no Bling, ''; o código achado por um caminho
      que não é o Bling de agora (o cache de EAN de antes) vem com o EAN do Bling, que a tela confere; o código que só está na
      VIZINHA com o MESMO SKU aqui (outro EAN no Bling daqui) leva `mesmo_sku_aqui`; sem as peças do EAN no contexto, nada
      muda (a resposta de antes); as três empresas passam as peças. Codex #1181: `fresco=1` lê o detalhe de novo no Bling (o
      servidor guarda o lido, sem prazo) — pelo SKU, pelo índice, pelo filtro de EAN, na vizinha, no mesmo SKU daqui; `sku=1`
      procura SÓ pelo SKU (o SKU que é um número não vira busca de EAN).
   B. a conferência (lib/checkout/painel/ean-bling-galpao): o SKU, o nome, o EAN do Bling, o da caixa → confere; outro código
      de barras → o erro (o bipado, o do Bling, a empresa); sem o EAN do Bling na resposta → não dá pra saber; o texto da
      tela (escapado). (v121) O EAN do Bling de agora de um produto (só pelo SKU, na mesma dona; uma pergunta por vez).
   C. (v121, lib/galpao-estoque) o EAN do Bling que vem com o lançamento do Mapeamento vale em TODAS as posições do produto
      (e no "contado zero"); o `ean` de sempre, o da nota de entrada e o da separação, não. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const CAT = require('../lib/checkout/rotas-catalogo');
const V = require('../lib/checkout/galpao-vizinha');
const EB = require('../lib/checkout/painel/ean-bling-galpao');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* as peças de verdade do EAN (lib/checkout/produtos) */
const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false }), lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  /* ═══ A — a busca ═══ */
  V._limpar();
  const catalogo = (id, produtos, indice, cache, extra) => {
    const log = [];
    const porId = (i) => produtos.find((x) => String(x.id) === String(i)) || null;
    const blingGet = async (p) => {
      log.push(p);
      const d = /^\/produtos\/(\d+)$/.exec(p);   /* (o detalhe: o de lib/checkout/produtos, com a memória dele — Codex #1181) */
      if (d) { const x = porId(d[1]); return x ? { ok: true, data: { data: JSON.parse(JSON.stringify(x)) } } : { ok: false }; }
      const m = /^\/produtos\?codigo=([^&]+)/.exec(p);
      if (m) return { ok: true, data: { data: produtos.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
      const g = /^\/produtos\?gtins\[\]=(\d+)/.exec(p);   /* (o filtro de EAN do Bling: o que o Bling tem AGORA) */
      if (g) return { ok: true, data: { data: produtos.filter((x) => x.gtin === g[1]).map((x) => ({ id: x.id })) } };
      if (/^\/produtos\?/.test(p)) return { ok: true, data: { data: [] } };
      return { ok: false };
    };
    const Pc = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet, lerIndiceEan: () => indice, writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
    const h = CAT.criar(Object.assign({
      empresa: id, json, blingGet, ehAdmin: () => false, skuEanCache: () => cache || {}, lerIndiceEan: () => indice, salvarNoIndiceEan: () => {},
      getPossiveisGtins: Pr.getPossiveisGtins, produtoDetalhe: Pc.produtoDetalhe, esquecerDetalhe: Pc.esquecerDetalhe, primeiraImagem: () => '',
      locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
      primeiroEan: Pr.primeiroEan, codigosDaEmbalagem: Pr.codigosDaEmbalagem,
    }, extra || {}));
    const prefixo = require('../lib/checkout/config-empresa').prefixoDe(id);
    const pedir = async (rota) => { const res = {}; await h({ headers: {} }, res, new URL('http://x' + prefixo + rota), 'GET'); return res.corpo; };
    return { pedir, log, produtos };
  };
  const NOVO = '7898680307983', VELHO = '7898680302803';
  const good = catalogo('good',
    [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO }, { id: 2, codigo: 'CX-1', nome: 'Com caixa', gtin: '7890000000011', gtinEmbalagem: '17890000000018' },
     { id: 3, codigo: 'SEM-EAN', nome: 'Sem EAN' }, { id: 4, codigo: 'TRIB', nome: 'Só o tributável novo', gtin: '7890000000028', gtinTributario: '7890000000035' },
     { id: 5, codigo: 'LIXO', nome: 'Campo de EAN com texto', gtin: 'SEM GTIN' }],
    { '7890000000011': { id: 2, sku: 'CX-1' }, '7890000000035': { id: 4, sku: 'TRIB' } },
    { 'KJDD-E-076-GOLD': NOVO });   /* (o cache de EAN de antes: o código novo apontando pro SKU — o Bling, ainda o velho) */
  const gira = catalogo('girassol', [{ id: 11, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold (Girassol)', gtin: NOVO }, { id: 12, codigo: 'SO-GIRA', nome: 'Só da Girassol', gtin: '7890000000042' },
    { id: 13, codigo: '7890000000097', nome: 'SKU que é número', gtin: '7890000000073' }, { id: 14, codigo: 'SO-NO-BLING', nome: 'Na Girassol', gtin: '7890000000059' },
    { id: 15, codigo: 'SO-GIRA2', nome: 'Só da Girassol 2', gtin: '7890000000134' }],
    { [NOVO]: { id: 11, sku: 'KJDD-E-076-GOLD' }, '7890000000042': { id: 12, sku: 'SO-GIRA' }, '7890000000073': { id: 13, sku: '7890000000097' }, '7890000000059': { id: 14, sku: 'SO-NO-BLING' },
      '7890000000134': { id: 15, sku: 'SO-GIRA2' } }, {});
  let r = await good.pedir('/buscar-produto?vizinha=1&q=CX-1');
  /* 10/12 — o `gtinEmbalagem` da API é o "GTIN/EAN tributário" do Bling (o dono trocou só ele num produto e a API devolveu o novo
     nele): código da peça pro imposto, não da caixa — a caixa sai vazia (lib/checkout/produtos › codigosDaEmbalagem) */
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling, r.produto.caixa], ['CX-1', '7890000000011', []], 'o EAN da peça; o tributário não é a caixa');
  /* o mecanismo da caixa (a resposta e a conferência) continua pronto pra fonte do código da caixa (o DUN, quando a API entregar):
     com uma fonte que diga o código, ele vai em `caixa` */
  { const comFonte = catalogo('good', [{ id: 2, codigo: 'CX-1', nome: 'Com caixa', gtin: '7890000000011', duns: [{ codigo: '17890000000018', quantidade: 10 }] }], { '7890000000011': { id: 2, sku: 'CX-1' } }, {},
      { codigosDaEmbalagem: (p) => new Set(((p && p.duns) || []).map((d) => String(d.codigo))) });
    const rc = await comFonte.pedir('/buscar-produto?vizinha=1&q=CX-1');
    assert.deepStrictEqual([rc.produto.ean_bling, rc.produto.caixa], ['7890000000011', ['17890000000018']], 'com a fonte: o da caixa vai junto'); }
  r = await good.pedir('/buscar-produto?vizinha=1&q=SEM-EAN');
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling, r.produto.caixa], ['SEM-EAN', '', []], 'sem EAN no Bling: vazio');
  r = await good.pedir('/buscar-produto?vizinha=1&q=LIXO');
  assert.deepStrictEqual([r.produto.sku, r.produto.ean, r.produto.ean_bling], ['LIXO', 'SEM GTIN', ''], 'o que não é código de barras no campo do EAN: vazio');
  /* o caso do dono: o código novo achou o produto pelo cache de antes — o Bling dele é o velho, e vai junto (a tela confere) */
  r = await good.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.ean, r.produto.ean_bling, r.produto.empresa], ['KJDD-E-076-GOLD', VELHO, VELHO, undefined]);
  assert.deepStrictEqual(EB.conferir(NOVO, r.produto), { lido: NOVO, sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', bling: VELHO, empresa: null }, 'a tela: não confere');
  /* o código que está num campo que a expedição não lê (o GTIN tributável): achou, mas não confere */
  r = await good.pedir('/buscar-produto?vizinha=1&q=7890000000035');
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling, !!EB.conferir('7890000000035', r.produto)], ['TRIB', '7890000000028', true], 'o tributável não é o que a expedição aceita');
  /* SÓ NA VIZINHA, com o MESMO SKU aqui (outro EAN no Bling daqui): vai junto */
  const good2 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO }, { id: 6, codigo: 'OUTRO-6', nome: 'Outro', gtin: '7890000000066' },
    { id: 7, codigo: 'SO-NO-BLING', nome: 'Fora do índice daqui', gtin: '7890000000080' }, { id: 8, codigo: 'RENOMEADO-8', nome: 'Renomeado no Bling daqui', gtin: '7890000000127' },
    { id: 9, codigo: '7890000000097', nome: 'SKU que é número, da GOOD', gtin: '7890000000103' }],
    { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' }, '7890000000097': { id: 6, sku: 'OUTRO-6' }, '7890000000127': { id: 8, sku: 'SO-GIRA2' } }, {});
  good2.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, r.produto.ean_bling, r.mesmo_sku_aqui.sku, r.mesmo_sku_aqui.ean_bling, r.mesmo_sku_aqui.empresa, r.ambas, good2.log],
    ['KJDD-E-076-GOLD', 'girassol', NOVO, 'KJDD-E-076-GOLD', VELHO, undefined, undefined, ['/produtos/1']], 'o mesmo SKU daqui (pelo índice + o detalhe, sem varrer o Bling daqui), com o EAN do Bling daqui');
  assert.deepStrictEqual(EB.divergente(NOVO, r.mesmo_sku_aqui, r.produto), { lido: NOVO, sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', bling: VELHO, empresa: null, dela: 'Girassol' });
  /* o índice daqui VELHO (o EAN antigo) e o Bling daqui JÁ COM o código bipado: está nas duas — a tela pergunta de quem é */
  const good3 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: NOVO }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {});
  r = await good3.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, r.produto.ean_bling, (r.ambas || []).map((x) => [x.sku, x.empresa || 'daqui', x.ean_bling]), 'mesmo_sku_aqui' in r],
    ['KJDD-E-076-GOLD', undefined, NOVO, [['KJDD-E-076-GOLD', 'daqui', NOVO], ['KJDD-E-076-GOLD', 'girassol', NOVO]], false], 'o Bling daqui já tem o código: nas duas, sem erro');
  /* pelo código da 📦 caixa daqui também (o mecanismo, com uma fonte que diga o código da caixa — o DUN, quando a API entregar) */
  const good4 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO, duns: [{ codigo: NOVO, quantidade: 10 }] }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {},
    { codigosDaEmbalagem: (p) => new Set(((p && p.duns) || []).map((d) => String(d.codigo))) });
  r = await good4.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([(r.ambas || []).length, 'mesmo_sku_aqui' in r], [2, false], 'a caixa daqui é o código bipado: nas duas');
  /* 10/12 — o código só no GTIN TRIBUTÁRIO daqui (`gtinEmbalagem` na API) não é o que a expedição aceita: o erro com as duas */
  const good5 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO, gtinEmbalagem: NOVO }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {});
  r = await good5.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.ambas, r.mesmo_sku_aqui && r.mesmo_sku_aqui.ean_bling, r.mesmo_sku_aqui && r.mesmo_sku_aqui.caixa], [undefined, VELHO, []], 'o tributário daqui não é a caixa: o erro');
  /* o índice daqui com o SKU, mas o Bling daqui o renomeou: não é o mesmo */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000134');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'mesmo_sku_aqui' in r], ['SO-GIRA2', 'girassol', false], 'renomeado no Bling daqui');
  /* o mesmo SKU no Bling daqui mas fora do índice daqui: não dá pra saber sem varrer — segue como antes */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000059');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'mesmo_sku_aqui' in r], ['SO-NO-BLING', 'girassol', false]);
  /* só na vizinha e o SKU não existe aqui: só ela, como sempre */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000042');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'mesmo_sku_aqui' in r], ['SO-GIRA', 'girassol', false]);
  /* o SKU da vizinha que É um número (de 8 a 14): aqui ele acha OUTRO produto pelo EAN — não é o mesmo SKU */
  good2.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000073');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'mesmo_sku_aqui' in r, good2.log], ['7890000000097', 'girassol', false, []], 'outro SKU aqui não é o mesmo (nem vai ao detalhe dele)');
  /* escolhida a vizinha (`empresa=`) ou a daqui: sem a conferência do outro lado */
  r = await good2.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=' + NOVO);
  assert.deepStrictEqual([r.produto.empresa, 'mesmo_sku_aqui' in r], ['girassol', false]);
  /* o SKU (não é código de barras) que só está na vizinha: sem a conferência — e sem ir ao Bling daqui de novo */
  good2.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&q=SO-GIRA');
  assert.deepStrictEqual([r.produto.empresa, 'mesmo_sku_aqui' in r, good2.log], ['girassol', false, ['/produtos?codigo=SO-GIRA&limite=100', '/produtos?codigo=so-gira&limite=100']]);
  /* ═══ Codex #1181 — O EAN DE AGORA: o detalhe do produto fica guardado no servidor (lib/checkout/produtos, sem prazo — o ciclo
     zera); corrigido no Bling, `fresco=1` lê de novo ═══ */
  const kj = good2.produtos.find((x) => x.id === 1);
  kj.gtin = NOVO;   /* (corrigiram no Bling daqui; o índice daqui segue com o velho) */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.strictEqual(r.mesmo_sku_aqui.ean_bling, VELHO, 'sem `fresco`: o detalhe guardado (o de antes)');
  good2.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&fresco=1&q=' + NOVO);
  assert.deepStrictEqual([(r.ambas || []).map((x) => [x.empresa || 'daqui', x.ean_bling]), 'mesmo_sku_aqui' in r, good2.log.includes('/produtos/1')],
    [[['daqui', NOVO], ['girassol', NOVO]], false, true], '`fresco`: o de agora — o código está nas duas (a tela pergunta de quem é)');
  r = await good2.pedir('/buscar-produto?vizinha=1&q=KJDD-E-076-GOLD');
  assert.strictEqual(r.produto.ean_bling, NOVO, 'e o guardado passou a ser o de agora');
  /* pelo SKU, pelo índice e pelo filtro de EAN do Bling: o de agora com `fresco` */
  kj.gtin = '7890000000110';
  r = await good2.pedir('/buscar-produto?vizinha=1&q=KJDD-E-076-GOLD');
  assert.strictEqual(r.produto.ean_bling, NOVO, 'pelo SKU, sem `fresco`: o guardado');
  r = await good2.pedir('/buscar-produto?vizinha=1&fresco=1&q=KJDD-E-076-GOLD');
  assert.strictEqual(r.produto.ean_bling, '7890000000110', 'pelo SKU, com `fresco`: o de agora');
  kj.gtin = '7890000000127';
  r = await good2.pedir('/buscar-produto?vizinha=1&fresco=1&q=' + VELHO);
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling], ['KJDD-E-076-GOLD', '7890000000127'], 'pelo índice (o código velho), com `fresco`: o de agora');
  const so = good2.produtos.find((x) => x.id === 7);
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000080');
  assert.strictEqual(r.produto.sku, 'SO-NO-BLING', 'pelo filtro de EAN do Bling');
  so.gtin = '7890000000141';   /* (trocaram o EAN no Bling: o filtro acha pelo novo, o detalhe guardado tem o velho) */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000141');
  assert.strictEqual(r.ok, false, 'sem `fresco`: o detalhe guardado não tem o código novo — não acha');
  r = await good2.pedir('/buscar-produto?vizinha=1&fresco=1&q=7890000000141');
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling], ['SO-NO-BLING', '7890000000141'], 'com `fresco`: acha, com o de agora');
  /* na vizinha também (a etiqueta de uma linha dela) */
  const kjg = gira.produtos.find((x) => x.id === 11);
  r = await good2.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=KJDD-E-076-GOLD');
  kjg.gtin = '7890000000158';
  const g1 = await good2.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=KJDD-E-076-GOLD'), g2 = await good2.pedir('/buscar-produto?vizinha=1&empresa=girassol&fresco=1&q=KJDD-E-076-GOLD');
  assert.deepStrictEqual([r.produto.ean_bling, g1.produto.ean_bling, g2.produto.ean_bling, g2.produto.empresa], [NOVO, NOVO, '7890000000158', 'girassol'], 'a vizinha: o guardado, e com `fresco` o de agora');
  /* ═══ Codex #1181 — `sku=1`: SÓ pelo SKU (a etiqueta). O SKU que é um número de 8 a 14 dígitos não vira busca de EAN ═══ */
  r = await good2.pedir('/buscar-produto?vizinha=1&q=7890000000097');
  assert.strictEqual(r.produto.sku, 'OUTRO-6', 'sem `sku`: o número é procurado como EAN (o índice dá outro produto)');
  r = await good2.pedir('/buscar-produto?vizinha=1&sku=1&q=7890000000097');
  assert.deepStrictEqual([r.produto.sku, r.produto.nome, r.produto.empresa], ['7890000000097', 'SKU que é número, da GOOD', undefined], '`sku`: o produto daquele SKU');
  gira.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&sku=1&empresa=girassol&q=7890000000097');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa], ['7890000000097', 'girassol'], 'na vizinha também: só pelo SKU');
  assert.ok(gira.log.length > 0 && gira.log.every((x) => /^\/produtos(\?codigo=7890000000097&limite=100|\/13)$/.test(x)), 'lá, nada de EAN: ' + gira.log.join(' '));
  good2.log.length = 0; gira.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&sku=1&q=NAO-EXISTE');
  assert.deepStrictEqual([r.ok, good2.log, gira.log], [false, ['/produtos?codigo=NAO-EXISTE&limite=100', '/produtos?codigo=nao-existe&limite=100'], ['/produtos?codigo=NAO-EXISTE&limite=100', '/produtos?codigo=nao-existe&limite=100']],
    'não achou pelo SKU: uma vez em cada empresa, nada de EAN');
  /* a empresa SEM vizinha (a AMB — o galpão dela não é dividido): o mesmo, pelo caminho de sempre da rota */
  const amb = catalogo('amb', [{ id: 31, codigo: 'AMB-1', nome: 'Disco da AMB', gtin: '7890000000165' }, { id: 32, codigo: '7890000000172', nome: 'SKU número da AMB', gtin: '7890000000189' },
    { id: 33, codigo: 'OUTRO-AMB', nome: 'Outro da AMB', gtin: '7890000000196' }], { '7890000000172': { id: 33, sku: 'OUTRO-AMB' } }, {});
  r = await amb.pedir('/buscar-produto?vizinha=1&q=AMB-1');
  amb.produtos[0].gtin = '7890000000202';
  const a1 = await amb.pedir('/buscar-produto?vizinha=1&q=AMB-1'), a2 = await amb.pedir('/buscar-produto?vizinha=1&fresco=1&q=AMB-1');
  assert.deepStrictEqual([r.produto.ean_bling, a1.produto.ean_bling, a2.produto.ean_bling, 'empresa' in a2.produto], ['7890000000165', '7890000000165', '7890000000202', false], 'sem vizinha: `fresco` também');
  const a3 = await amb.pedir('/buscar-produto?vizinha=1&q=7890000000172'), a4 = await amb.pedir('/buscar-produto?vizinha=1&sku=1&q=7890000000172');
  assert.deepStrictEqual([a3.produto.sku, a4.produto.sku], ['OUTRO-AMB', '7890000000172'], 'sem vizinha: `sku` também');
  /* sem as peças do EAN no contexto: a resposta de antes (nada de ean_bling) */
  V._limpar();
  const antigo = catalogo('girassol', [{ id: 2, codigo: 'CX-1', nome: 'Com caixa', gtin: '7890000000011' }, { id: 11, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold (Girassol)', gtin: NOVO }],
    { [NOVO]: { id: 11, sku: 'KJDD-E-076-GOLD' } }, {}, { primeiroEan: undefined, codigosDaEmbalagem: undefined });
  r = await antigo.pedir('/buscar-produto?q=CX-1');
  assert.deepStrictEqual(['ean_bling' in r.produto, 'caixa' in r.produto, EB.conferir('7890000000011', r.produto)], [false, false, undefined]);
  const antigoGood = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {}, { primeiroEan: undefined, codigosDaEmbalagem: undefined });
  r = await antigoGood.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'mesmo_sku_aqui' in r, 'ambas' in r], ['KJDD-E-076-GOLD', 'girassol', false, false], 'só na vizinha, sem as peças: como antes');
  /* as três empresas passam as peças (o index de cada uma) */
  for (const arq of ['amb-checkout-offline/index.js', 'good-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js']) {
    const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
    const i = s.indexOf("require('../lib/checkout/rotas-catalogo').criar({"), f = s.indexOf('});', i);   /* (dois marcadores: o começo da peça e o fim dela) */
    assert.ok(i >= 0 && f > i, arq + ': a montagem do catálogo existe');
    const b = s.slice(i, f);
    assert.ok(/\bprimeiroEan, codigosDaEmbalagem, esquecerDetalhe,/.test(b) && /const \{ getPossiveisGtins, codigosDaEmbalagem, primeiroEan,/.test(s) && /\blimparProdCache, esquecerDetalhe \} = require\('\.\/produtos'\);/.test(s), arq + ': passa as peças do EAN');
  }

  /* ═══ B — a conferência ═══ */
  const P = { sku: 'kjdd-e-076-gold', nome: 'Luminária <Gold>', ean_bling: VELHO, caixa: ['17898680302800'] };
  assert.deepStrictEqual([EB.conferir('KJDD-E-076-GOLD', P), EB.conferir(VELHO, P), EB.conferir('17898680302800', P), EB.conferir('luminaria', P), EB.conferir('1234567', P)], [null, null, null, null, null],
    'o SKU (sem diferença de caixa), o EAN do Bling, o da caixa, o que não é código de barras: confere');
  assert.strictEqual(EB.conferir('78912345678', { sku: '78912345678', ean_bling: VELHO, caixa: [] }), null, 'o SKU que é um número: confere');
  assert.deepStrictEqual(EB.conferir(' ' + NOVO + ' ', P), { lido: NOVO, sku: 'kjdd-e-076-gold', nome: 'Luminária <Gold>', bling: VELHO, empresa: null });
  assert.deepStrictEqual(EB.conferir(NOVO, Object.assign({}, P, { empresa: 'girassol', empresa_nome: 'Girassol' })).empresa, 'Girassol');
  assert.deepStrictEqual(EB.conferir(NOVO, Object.assign({}, P, { ean_bling: '' })).bling, '', 'sem EAN no Bling: qualquer código de barras não confere');
  assert.deepStrictEqual([EB.conferir(NOVO, { sku: 'X', ean: NOVO }), EB.conferir('', P), EB.conferir(NOVO, null), EB.conferir(NOVO, { sku: 'X', ean_bling: NOVO })], [undefined, undefined, undefined, undefined],
    'sem o EAN do Bling (ou sem as caixas) na resposta, sem código: não dá pra saber');
  let h = EB.htmlErro(EB.conferir(NOVO, P), 'GOOD');
  assert.ok(h.includes('⛔ Código diferente do Bling') && h.includes('Você bipou <b class="ean-cod">' + NOVO + '</b>, mas esse não é o EAN do <b>kjdd-e-076-gold</b> no Bling da GOOD — lá está <b class="ean-cod">' + VELHO + '</b>.') &&
    h.includes('<p class="ean-nome">Luminária &lt;Gold&gt;</p>') && h.includes('a expedição no checkout não reconhece a peça') && h.includes('Nada foi lançado.'), h);
  h = EB.htmlErro(Object.assign(EB.conferir(NOVO, P), { bling: '' }), null);
  assert.ok(h.includes(' no Bling — lá ele está <b>sem EAN</b>.'), h);
  h = EB.htmlErro(EB.divergente(NOVO, { sku: 'S1', nome: 'N', ean_bling: VELHO }, { empresa_nome: 'Girassol' }), 'GOOD');
  assert.ok(h.includes('não é o EAN do <b>S1</b> no Bling da GOOD — lá está') && h.includes('<p>Esse código é do S1 na <b>Girassol</b>.</p>'), h);
  assert.deepStrictEqual(EB.divergente(NOVO, { sku: 'S1' }, {}).bling, '', 'o daqui sem EAN no Bling');
  /* não confere → a tela pergunta de novo (Codex #1181); confere ou não dá pra saber → não */
  assert.deepStrictEqual([EB.naoConfere(NOVO, P), EB.naoConfere(VELHO, P), EB.naoConfere(NOVO, { sku: 'X' }), EB.naoConfere(VELHO, P, { sku: 'S1', ean_bling: VELHO })], [true, false, false, true]);
  /* (v121) o EAN do Bling de AGORA de um produto: só pelo SKU, com o detalhe lido de novo, na mesma dona */
  { const urls = [], pede = (resp) => (u) => { urls.push(u); if (resp instanceof Error) throw resp; return resp; };
    const r1 = await EB.eanDeAgora({ sku: 'KJ D/1' }, pede({ ok: true, produto: { sku: 'kj d/1', ean_bling: NOVO } }));
    const r2 = await EB.eanDeAgora({ sku: 'G-9', empresa: 'good' }, pede({ ok: true, produto: { sku: 'G-9', ean_bling: '', empresa: 'good' } }));
    assert.deepStrictEqual([r1, r2, urls], [NOVO, '', ['/buscar-produto?vizinha=1&sku=1&fresco=1&q=KJ%20D%2F1', '/buscar-produto?vizinha=1&sku=1&fresco=1&q=G-9&empresa=good']], 'o EAN (sem diferença de caixa no SKU); sem EAN no Bling: vazio');
    const ruins = [pede(new Error('fora')), pede(null), pede({ ok: false }), pede({ ok: true, produto: { sku: 'OUTRO', ean_bling: NOVO } }), pede({ ok: true, produto: { sku: 'KJ', ean_bling: NOVO, empresa: 'good' } }),
      pede({ ok: true, produto: { sku: 'KJ' } }), () => Promise.reject(new Error('caiu'))];
    for (const f of ruins) assert.strictEqual(await EB.eanDeAgora({ sku: 'KJ' }, f), null, 'não dá pra saber');
    assert.strictEqual(await EB.eanDeAgora({ sku: 'KJ', empresa: 'good' }, pede({ ok: true, produto: { sku: 'KJ', ean_bling: NOVO } })), null, 'o daqui não serve pro da vizinha');
    /* uma pergunta por vez: o 2º pedido enquanto a 1ª não volta não pergunta; a resposta fica no produto */
    let solta; const p = { sku: 'KJ' }, fim = [];
    const devagar = () => new Promise((ok) => { solta = () => ok({ ok: true, produto: { sku: 'KJ', ean_bling: NOVO } }); });
    let n = 0; const contar = (u) => { n++; return devagar(u); };
    EB.deAgoraUmaVez(p, contar, (ok) => fim.push(ok)); EB.deAgoraUmaVez(p, contar, (ok) => fim.push('2º ' + ok));
    await new Promise((r) => setImmediate(r)); solta(); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual([n, fim, p.ean_bling, p.conferindo], [1, [true], NOVO, false]);
    const q = { sku: 'KJ' }; EB.deAgoraUmaVez(q, pede(null), (ok) => fim.push('q ' + ok)); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual([fim.slice(-1)[0], 'ean_bling' in q, q.conferindo], ['q false', false, false], 'sem resposta: não guarda, e a próxima pergunta de novo'); }

  /* ═══ C — (v121) O EAN DO BLING EM TODAS AS POSIÇÕES (lib/galpao-estoque) ═══ */
  { const os = require('os'), GE = require('../lib/galpao-estoque');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ean-todas-'));
    process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
    const e = GE.criar({ arquivo: path.join(tmp, 'est.json') }), T = Date.parse('2026-12-07T10:00:00Z');
    const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
    const eans = (sku) => e.ondeEsta(sku).locais.map((l) => l.endereco);
    const dele = (end, sku) => ((e.doEndereco(end).itens || []).find((x) => x.sku.toUpperCase() === sku.toUpperCase()) || {}).ean;
    ok(e.definir({ endereco: 'A-01-01-01', sku: 'KJ-1', qtd: 5, produto: { nome: 'Luminária', ean: VELHO }, quem: 'ana', agora: T }));
    ok(e.definir({ endereco: 'A-02-01-01', sku: 'KJ-1', qtd: 3, produto: { nome: 'Luminária', ean: VELHO }, quem: 'ana', agora: T + 1 }));
    ok(e.definir({ endereco: 'A-02-01-01', sku: 'OUTRO', qtd: 2, produto: { nome: 'Outro', ean: '7890000000011' }, quem: 'ana', agora: T + 2 }));
    assert.deepStrictEqual([eans('KJ-1'), dele('A-01-01-01', 'KJ-1'), dele('A-02-01-01', 'KJ-1')], [['A-01-01-01', 'A-02-01-01'], VELHO, VELHO]);
    /* o `ean` sem o do Bling (o de sempre): só esta posição, como antes */
    ok(e.definir({ endereco: 'A-03-01-01', sku: 'KJ-1', qtd: 1, produto: { ean: '7890000000028' }, quem: 'ana', agora: T + 3 }));
    assert.deepStrictEqual([dele('A-01-01-01', 'KJ-1'), dele('A-02-01-01', 'KJ-1'), dele('A-03-01-01', 'KJ-1')], [VELHO, VELHO, '7890000000028'], 'sem o EAN do Bling, as outras ficam');
    /* o EAN do Bling (o lançamento ou o Contei do Mapeamento): todas as posições do produto — as outras do produto, só elas */
    ok(e.definir({ endereco: 'A-03-01-01', sku: 'kj-1', qtd: 2, produto: { ean_bling: ' ' + NOVO + ' ' }, quem: 'ana', agora: T + 4 }));
    assert.deepStrictEqual([dele('A-01-01-01', 'KJ-1'), dele('A-02-01-01', 'KJ-1'), dele('A-03-01-01', 'KJ-1'), dele('A-02-01-01', 'OUTRO'), e.ondeEsta('KJ-1').total], [NOVO, NOVO, NOVO, '7890000000011', 10], 'todas as do produto, nada mais');
    /* o que não é código de barras de verdade não muda nada */
    for (const ruim of ['', 'SEM GTIN', '1234567', '123456789012345', null, { x: 1 }]) {
      ok(e.definir({ endereco: 'A-01-01-01', sku: 'KJ-1', qtd: 5, produto: { ean_bling: ruim }, quem: 'ana', agora: T + 5 }));
      assert.deepStrictEqual([dele('A-01-01-01', 'KJ-1'), dele('A-02-01-01', 'KJ-1')], [NOVO, NOVO], String(ruim));
    }
    /* a nota de entrada (o EAN do fornecedor) e a separação não mudam as outras posições, nem com o campo */
    ok(e.guardar({ endereco: 'A-01-01-01', sku: 'KJ-1', qtd: 1, envio: 'gua-0000001', nota: 'N1', quem: 'ana', agora: T + 6, produto: { ean: '7890000000042', ean_bling: '7890000000042' } }));
    ok(e.separar({ endereco: 'A-02-01-01', sku: 'KJ-1', qtd: 1, envio: 'sep-0000001', quem: 'ana', agora: T + 7, produto: { ean_bling: '7890000000059' } }));
    assert.deepStrictEqual([dele('A-02-01-01', 'KJ-1'), dele('A-03-01-01', 'KJ-1')], [NOVO, NOVO], 'a entrada e a separação não mudam as outras');
    /* o "contado zero" também */
    ok(e.definir({ endereco: 'Z-01-01-01', sku: 'ZERO-1', qtd: 2, produto: { ean: VELHO }, quem: 'ana', agora: T + 8 }));
    ok(e.definir({ endereco: 'Z-01-01-01', sku: 'ZERO-1', qtd: 0, quem: 'ana', agora: T + 9 }));
    const zero = () => JSON.parse(fs.readFileSync(path.join(tmp, 'est.json'), 'utf8')).zerados['ZERO-1'];
    assert.strictEqual(zero().ean, VELHO);
    ok(e.definir({ endereco: 'Z-02-01-01', sku: 'ZERO-1', qtd: 0, produto: { ean_bling: NOVO }, quem: 'ana', agora: T + 10 }));
    assert.strictEqual(zero().ean, NOVO, 'o contado zero com o EAN de agora');
    /* (Codex #1184) DESFAZER o lançamento que espalhou o EAN volta a quantidade, não o EAN de antes: o produto segue com o de agora em
       todas as posições (a que voltou também, e o contado zero) */
    const N2 = '7890000000073', N3 = '7890000000080';
    ok(e.definir({ endereco: 'D-01-01-01', sku: 'DES-1', qtd: 4, produto: { ean: VELHO }, quem: 'bia', agora: T + 20 }));
    ok(e.definir({ endereco: 'D-02-01-01', sku: 'DES-1', qtd: 2, produto: { ean: VELHO }, quem: 'bia', agora: T + 21 }));
    let r = ok(e.definir({ endereco: 'D-01-01-01', sku: 'DES-1', qtd: 7, produto: { ean_bling: N2 }, quem: 'bia', agora: T + 22 }));
    assert.deepStrictEqual([dele('D-01-01-01', 'DES-1'), dele('D-02-01-01', 'DES-1')], [N2, N2]);
    ok(e.desfazer({ quem: 'bia', id: r.lancamento.id, agora: T + 23 }));
    assert.deepStrictEqual([e.ondeEsta('DES-1').locais.map((l) => [l.endereco, l.qtd]), dele('D-01-01-01', 'DES-1'), dele('D-02-01-01', 'DES-1')], [[['D-01-01-01', 4], ['D-02-01-01', 2]], N2, N2], 'a quantidade de antes, o EAN de agora');
    /* o que tirou a última peça e virou "contado zero": desfeito, a posição volta com o de agora */
    ok(e.definir({ endereco: 'Z-05-01-01', sku: 'ZD-1', qtd: 3, produto: { ean: VELHO }, quem: 'bia', agora: T + 24 }));
    r = ok(e.definir({ endereco: 'Z-05-01-01', sku: 'ZD-1', qtd: 0, produto: { ean_bling: N3 }, quem: 'bia', agora: T + 25 }));
    const zd = () => JSON.parse(fs.readFileSync(path.join(tmp, 'est.json'), 'utf8')).zerados['ZD-1'];
    assert.strictEqual(zd().ean, N3);
    ok(e.desfazer({ quem: 'bia', id: r.lancamento.id, agora: T + 26 }));
    assert.deepStrictEqual([e.ondeEsta('ZD-1').total, dele('Z-05-01-01', 'ZD-1'), zd()], [3, N3, undefined], 'voltou a peça, com o de agora; sem o contado zero');
    /* o contado zero de ANTES (outro lançamento o criou) volta com o de agora */
    ok(e.definir({ endereco: 'Z-06-01-01', sku: 'ZD-2', qtd: 1, produto: { ean: VELHO }, quem: 'bia', agora: T + 27 }));
    ok(e.definir({ endereco: 'Z-06-01-01', sku: 'ZD-2', qtd: 0, quem: 'bia', agora: T + 28 }));
    r = ok(e.definir({ endereco: 'Z-07-01-01', sku: 'ZD-2', qtd: 0, produto: { ean_bling: N3 }, quem: 'bia', agora: T + 29 }));
    ok(e.desfazer({ quem: 'bia', id: r.lancamento.id, agora: T + 30 }));
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'est.json'), 'utf8')).zerados['ZD-2'].ean, N3, 'o contado zero que voltou, com o de agora');
    /* o lançamento SEM o EAN do Bling: desfazer volta tudo como estava (como antes) */
    ok(e.definir({ endereco: 'D-03-01-01', sku: 'DES-2', qtd: 1, produto: { ean: VELHO }, quem: 'bia', agora: T + 31 }));
    r = ok(e.definir({ endereco: 'D-03-01-01', sku: 'DES-2', qtd: 5, produto: { ean: N2 }, quem: 'bia', agora: T + 32 }));
    assert.strictEqual(dele('D-03-01-01', 'DES-2'), N2);
    ok(e.desfazer({ quem: 'bia', id: r.lancamento.id, agora: T + 33 }));
    assert.strictEqual(dele('D-03-01-01', 'DES-2'), VELHO, 'sem o EAN do Bling: o de antes'); }

  _fim = true;
  console.log('ok — WMS v120/v121, o EAN que a expedição aceita: a busca leva o EAN do Bling e o da caixa (sem EAN: vazio), o código achado pelo cache de antes ou num campo que a expedição não lê não confere, o código só na vizinha com o mesmo SKU aqui leva o daqui, sem as peças nada muda, as três empresas passam; a conferência (o SKU, o EAN, a caixa, o nome, o erro, o não sei) e o texto da tela; o EAN do Bling de agora (só pelo SKU, uma pergunta por vez) e em todas as posições do produto');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
