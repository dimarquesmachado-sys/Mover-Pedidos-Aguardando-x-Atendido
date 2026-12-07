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
      muda (a resposta de antes); as três empresas passam as peças.
   B. a conferência (lib/checkout/painel/ean-bling-galpao): o SKU, o nome, o EAN do Bling, o da caixa → confere; outro código
      de barras → o erro (o bipado, o do Bling, a empresa); sem o EAN do Bling na resposta → não dá pra saber; o texto da
      tela (escapado). */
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
      const m = /^\/produtos\?codigo=([^&]+)/.exec(p);
      if (m) return { ok: true, data: { data: produtos.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id })) } };
      if (/^\/produtos\?/.test(p)) return { ok: true, data: { data: [] } };
      return { ok: false };
    };
    const h = CAT.criar(Object.assign({
      empresa: id, json, blingGet, ehAdmin: () => false, skuEanCache: () => cache || {}, lerIndiceEan: () => indice, salvarNoIndiceEan: () => {},
      getPossiveisGtins: Pr.getPossiveisGtins, produtoDetalhe: async (i) => { log.push('detalhe ' + i); return porId(i); }, primeiraImagem: () => '',
      locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
      primeiroEan: Pr.primeiroEan, codigosDaEmbalagem: Pr.codigosDaEmbalagem,
    }, extra || {}));
    const prefixo = require('../lib/checkout/config-empresa').prefixoDe(id);
    const pedir = async (rota) => { const res = {}; await h({ headers: {} }, res, new URL('http://x' + prefixo + rota), 'GET'); return res.corpo; };
    return { pedir, log };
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
  assert.deepStrictEqual([r.produto.sku, r.produto.ean_bling, r.produto.caixa], ['CX-1', '7890000000011', ['17890000000018']], 'o EAN da peça e o da caixa');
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
    { id: 7, codigo: 'SO-NO-BLING', nome: 'Fora do índice daqui', gtin: '7890000000080' }, { id: 8, codigo: 'RENOMEADO-8', nome: 'Renomeado no Bling daqui', gtin: '7890000000127' }],
    { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' }, '7890000000097': { id: 6, sku: 'OUTRO-6' }, '7890000000127': { id: 8, sku: 'SO-GIRA2' } }, {});
  good2.log.length = 0;
  r = await good2.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, r.produto.ean_bling, r.mesmo_sku_aqui.sku, r.mesmo_sku_aqui.ean_bling, r.mesmo_sku_aqui.empresa, r.ambas, good2.log],
    ['KJDD-E-076-GOLD', 'girassol', NOVO, 'KJDD-E-076-GOLD', VELHO, undefined, undefined, ['detalhe 1']], 'o mesmo SKU daqui (pelo índice + o detalhe, sem varrer o Bling daqui), com o EAN do Bling daqui');
  assert.deepStrictEqual(EB.divergente(NOVO, r.mesmo_sku_aqui, r.produto), { lido: NOVO, sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', bling: VELHO, empresa: null, dela: 'Girassol' });
  /* o índice daqui VELHO (o EAN antigo) e o Bling daqui JÁ COM o código bipado: está nas duas — a tela pergunta de quem é */
  const good3 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: NOVO }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {});
  r = await good3.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, r.produto.ean_bling, (r.ambas || []).map((x) => [x.sku, x.empresa || 'daqui', x.ean_bling]), 'mesmo_sku_aqui' in r],
    ['KJDD-E-076-GOLD', undefined, NOVO, [['KJDD-E-076-GOLD', 'daqui', NOVO], ['KJDD-E-076-GOLD', 'girassol', NOVO]], false], 'o Bling daqui já tem o código: nas duas, sem erro');
  /* pelo GTIN da embalagem daqui também */
  const good4 = catalogo('good', [{ id: 1, codigo: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', gtin: VELHO, gtinEmbalagem: NOVO }], { [VELHO]: { id: 1, sku: 'KJDD-E-076-GOLD' } }, {});
  r = await good4.pedir('/buscar-produto?vizinha=1&q=' + NOVO);
  assert.deepStrictEqual([(r.ambas || []).length, 'mesmo_sku_aqui' in r], [2, false], 'a caixa daqui é o código bipado: nas duas');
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
  assert.deepStrictEqual([r.produto.empresa, 'mesmo_sku_aqui' in r, good2.log], ['girassol', false, ['/produtos?codigo=SO-GIRA&limite=1', '/produtos?codigo=so-gira&limite=1']]);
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
    assert.ok(/\bprimeiroEan, codigosDaEmbalagem\b/.test(b) && /const \{ getPossiveisGtins, codigosDaEmbalagem, primeiroEan,/.test(s), arq + ': passa as peças do EAN');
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

  _fim = true;
  console.log('ok — WMS v120, o EAN que a expedição aceita: a busca leva o EAN do Bling e o da caixa (sem EAN: vazio), o código achado pelo cache de antes ou num campo que a expedição não lê não confere, o código só na vizinha com o mesmo SKU aqui leva o daqui, sem as peças nada muda, as três empresas passam; a conferência (o SKU, o EAN, a caixa, o nome, o erro, o não sei) e o texto da tela');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
