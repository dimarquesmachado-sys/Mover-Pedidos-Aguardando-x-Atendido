'use strict';
/* 📦 O PRODUTO EM MAIS DE UM VOLUME (21/12/2026 — docs/PRODUTO-VOLUMES.md). O dono: "criar um gerar um código interno GH1T-parte2 e q
   imprimisse isso num cód d barras"; "se atualizar o sistema nosso tem q pegar essa informação de volumes"; "não duplicar nada, pois é
   1 produto só". Prova, com as peças de produção:
     A  lib/produto-volumes: o código "<SKU>-parteN" (N de 2 a 9); o arquivo que não existe = nenhum marcado, o ilegível = NÃO SE SABE
        (null, nunca 1); o admin marca (inclusive 1, por cima do Bling) e o pedido inválido não grava; o Volumes do Bling entra sozinho
        (doBling) e sai quando volta pra 1, sem mexer no que o admin marcou; a parte só vale pra SKU marcado e até o nº de volumes
     B  a rota POST /produto-volumes: sem sessão 401, GET 405, não admin 403, de outro site 403, inválido 400, o admin grava
     C  a busca (/buscar-produto): o produto leva `volumes`/`volumes_bling`, e o Volumes do Bling fica gravado; "GH1T-parte2" acha o
        GH1T com `parte`; a parte que não existe = erro; o código do fornecedor antes de alguém abrir o produto aqui = acha pelo Bling;
        o SKU que termina em "-parte2" de verdade (sem volumes) acha ele mesmo
     D  a etiqueta (lib/checkout/painel/etiqueta-produto.js): o volume 1 = a de sempre (o EAN); o volume N = "VOLUME N/M", o código
        SKU-parteN nas barras (com a barra fina, pra caber) e embaixo
     E  o painel: a linha dos volumes, os botões de cada volume, o campo do admin e o Salvar ligados ao que existe */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VOL = require('../lib/produto-volumes');
const CAT = require('../lib/checkout/rotas-catalogo');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'produto-volumes-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.UTC(2026, 11, 21, 14, 0, 0);

(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual(['GH1T-parte2', ' gh1t-PARTE3 ', 'X-Y-parte9', 'GH1T-parte1', 'GH1T-parte10', 'GH1T-parte', '-parte2', 'GH1T', '', null].map(VOL.lerCodigo),
    [{ sku: 'GH1T', parte: 2 }, { sku: 'gh1t', parte: 3 }, { sku: 'X-Y', parte: 9 }, null, null, null, null, null, null, null]);
  assert.deepStrictEqual([VOL.codigoDaParte('GH1T', 2), VOL.codigoDaParte('GH1T', 1), VOL.codigoDaParte('GH1T', 10), VOL.codigoDaParte('', 2), VOL.codigoDaParte('GH1T', 2.5)], ['GH1T-parte2', 'GH1T', null, null, null]);
  const d = path.join(tmp, 'a');
  assert.deepStrictEqual([VOL.ler(d).skus, VOL.volumesDe(d, 'GH1T'), VOL.parteDe(d, 'GH1T-parte2')], [{}, 1, null], 'sem arquivo: nenhum marcado');
  fs.mkdirSync(d, { recursive: true });
  for (const conteudo of ['{', '[]', '{"skus":[]}', '{"skus":{"gh1t":{"volumes":2,"fonte":"bling"}}}', '{"skus":{"GH1T":{"volumes":2}}}', '{"skus":{"GH1T":{"volumes":10,"fonte":"painel"}}}', '{"skus":{"GH1T":{"volumes":"2","fonte":"painel"}}}']) {
    fs.writeFileSync(VOL.arquivo(d), conteudo);
    assert.deepStrictEqual([VOL.ler(d).ok, VOL.volumesDe(d, 'GH1T'), VOL.parteDe(d, 'GH1T-parte2')], [false, null, null], 'ilegível, não se sabe: ' + conteudo);
    assert.strictEqual(VOL.marcar(d, 'GH1T', 2, 'chefe', T0).st, 409, 'e não grava por cima');
    assert.strictEqual(VOL.doBling(d, 'GH1T', 2, T0).ok, false);
  }
  fs.unlinkSync(VOL.arquivo(d));
  fs.mkdirSync(VOL.arquivo(d));
  assert.deepStrictEqual([VOL.ler(d).ok, VOL.volumesDe(d, 'GH1T')], [false, null], 'o arquivo que dá erro ao ler (não o "não existe"): não se sabe');
  fs.rmdirSync(VOL.arquivo(d));
  for (const [sku, n] of [['', 2], [null, 2], ['GH 1T', 2], ['GH1T-parte2', 2], ['GH1T', 0], ['GH1T', 10], ['GH1T', 2.5], ['GH1T', '2'], ['X'.repeat(61), 2]]) {
    assert.strictEqual(VOL.marcar(d, sku, n, 'chefe', T0).st, 400, JSON.stringify([sku, n]));
  }
  assert.ok(!fs.existsSync(VOL.arquivo(d)), 'inválido: nada gravado');
  /* o Volumes do Bling entra sozinho */
  assert.deepStrictEqual(VOL.doBling(d, 'gh1t', 2, T0), { ok: true, mudou: true });
  assert.deepStrictEqual([VOL.volumesDe(d, 'GH1T'), VOL.ler(d).skus.GH1T], [2, { volumes: 2, fonte: 'bling', por: 'Bling', em: new Date(T0).toISOString() }]);
  assert.deepStrictEqual(VOL.doBling(d, 'GH1T', 2, T0 + 1), { ok: true, mudou: false }, 'igual: não grava');
  assert.deepStrictEqual(VOL.parteDe(d, 'gh1t-parte2'), { sku: 'gh1t', parte: 2, volumes: 2 });
  assert.ok(/o gh1t tem 2 volumes — não existe a parte 3/.test(VOL.parteDe(d, 'gh1t-parte3').erro));
  assert.strictEqual(VOL.parteDe(d, 'OUTRO-parte2'), null, 'SKU não marcado: não é parte de nada');
  VOL.doBling(d, 'GH1T', 3, T0 + 2);
  assert.strictEqual(VOL.volumesDe(d, 'GH1T'), 3, 'o Bling mudou: segue o Bling');
  VOL.doBling(d, 'GH1T', 0, T0 + 3);
  assert.deepStrictEqual([VOL.volumesDe(d, 'GH1T'), VOL.ler(d).skus.GH1T.volumes, VOL.ler(d).skus.GH1T.fonte, VOL.parteDe(d, 'GH1T-parte2')], [1, 1, 'bling', null],
    'voltou pra 1 no Bling: fica o "1" (Codex #1438: o valor velho de um kit não o traz de volta)');
  assert.deepStrictEqual([VOL.doBling(d, 'GH1T', 2, T0 + 3, { soSeNovo: true }), VOL.volumesDe(d, 'GH1T')], [{ ok: true, mudou: false }, 1], 'o guardado (soSeNovo) não desfaz a leitura nova');
  assert.deepStrictEqual([VOL.doBling(d, 'SO1', 1, T0 + 3), VOL.ler(d).skus.SO1], [{ ok: true, mudou: false }, undefined], 'o produto de um volume que nunca teve mais: nada gravado (o arquivo não cresce com o catálogo)');
  assert.deepStrictEqual([VOL.doBling(d, 'NOVO2', 2, T0 + 3, { soSeNovo: true }), VOL.volumesDe(d, 'NOVO2')], [{ ok: true, mudou: true }, 2], 'o guardado preenche o produto sem registro');
  assert.strictEqual(VOL.doBling(d, 'GH1T', 99, T0 + 4).mudou, true);
  assert.strictEqual(VOL.volumesDe(d, 'GH1T'), 9, 'o Bling com um número enorme: o teto');
  /* o admin manda */
  assert.deepStrictEqual(VOL.marcar(d, 'gh1t', 1, 'chefe', T0 + 5), { ok: true, sku: 'GH1T', volumes: 1 });
  assert.deepStrictEqual([VOL.volumesDe(d, 'GH1T'), VOL.ler(d).skus.GH1T.fonte], [1, 'painel'], 'o 1 do admin fica, por cima do Bling');
  assert.deepStrictEqual(VOL.doBling(d, 'GH1T', 2, T0 + 6), { ok: true, mudou: false }, 'o Bling não passa por cima do admin');
  assert.strictEqual(VOL.parteDe(d, 'GH1T-parte2'), null, 'marcado 1: nenhuma parte');
  assert.deepStrictEqual(VOL.marcar(d, 'GH1T', 1, 'chefe', T0 + 7), { ok: true, sku: 'GH1T', volumes: 1, igual: true });
  assert.deepStrictEqual(VOL.marcar(d, 'GH1T', 4, 'chefe', T0 + 8), { ok: true, sku: 'GH1T', volumes: 4 });
  assert.deepStrictEqual(VOL.parteDe(d, 'GH1T-parte4'), { sku: 'GH1T', parte: 4, volumes: 4 });
  assert.deepStrictEqual(VOL.ler(d).historico.slice(-2).map((h) => [h.por, h.de, h.para]), [['chefe', 9, 1], ['chefe', 1, 4]], 'o histórico diz quem e de quanto pra quanto');

  /* ═══ B ═══ a rota */
  const R = require('../lib/checkout/rotas-produto-volumes');
  const dB = path.join(tmp, 'b');
  const rota = R.criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, CACHE_DIR: dB,
    validarSessao: (c) => (c === 'admin' ? { nome: 'Diego' } : c === 'joao' ? { nome: 'Joao' } : null), souAdmin: (n) => n === 'Diego', agora: () => T0 });
  const pedir = async (cookie, metodo, corpo, headers, caminho, admKey) => {
    const res = {};
    const tratou = await rota({ headers: Object.assign({ cookie }, headers || {}), corpo, _admKey: admKey }, res, new URL('http://h' + (caminho || '/x/produto-volumes')), metodo);
    return Object.assign(res, { tratou });
  };
  assert.strictEqual((await pedir('admin', 'POST', {}, {}, '/x/outra')).tratou, false, 'outra rota: não é dela');
  assert.deepStrictEqual([(await pedir(undefined, 'POST', { sku: 'A', volumes: 2 })).st, (await pedir('admin', 'PUT')).st, (await pedir('joao', 'POST', { sku: 'A', volumes: 2 })).st], [401, 405, 403]);
  let r = await pedir('admin', 'POST', { sku: 'A', volumes: 2 }, { 'sec-fetch-site': 'cross-site' });
  assert.deepStrictEqual([r.st, /CSRF/.test(r.o.erro)], [403, true], 'de outro site: recusado');
  assert.deepStrictEqual([(await pedir('admin', 'POST', { sku: 'A', volumes: 'muitos' })).st, (await pedir('admin', 'POST', null)).st, VOL.ler(dB).skus], [400, 400, {}]);
  r = await pedir('admin', 'POST', { sku: 'gh1t', volumes: 2 });
  assert.deepStrictEqual([r.st, r.o, VOL.ler(dB).skus.GH1T.por], [200, { ok: true, sku: 'GH1T', volumes: 2 }, 'Diego']);
  /* (21/12, parte 4) a LEITURA — o Devoluções pergunta pela ponte (a chave de admin) e o operador logado também */
  const L = (q) => '/x/produto-volumes?skus=' + encodeURIComponent(q);
  assert.strictEqual((await pedir(undefined, 'GET', null, {}, L('GH1T'))).st, 401, 'sem sessão nem chave: não');
  r = await pedir(undefined, 'GET', null, {}, L('GH1T,gh1t, CABO'), true);
  assert.deepStrictEqual([r.st, r.o], [200, { ok: true, volumes: { GH1T: 2, gh1t: 2, CABO: 1 } }], 'pela chave (a ponte): cada SKU, na grafia pedida; 1 = um volume');
  r = await pedir('joao', 'GET', null, {}, L('GH1T'));
  assert.deepStrictEqual([r.st, r.o.volumes], [200, { GH1T: 2 }], 'o estoquista logado também lê');
  for (const q of ['', ',,', Array.from({ length: 51 }, (_, i) => 'S' + i).join(','), 'X'.repeat(61)]) assert.strictEqual((await pedir('joao', 'GET', null, {}, L(q))).st, 400, JSON.stringify(q).slice(0, 30));
  fs.writeFileSync(VOL.arquivo(dB), '{');
  r = await pedir('joao', 'GET', null, {}, L('GH1T'));
  assert.deepStrictEqual([r.st, r.o.ok, r.o.nao_sei, r.o.volumes], [409, false, true, undefined], 'o registro ilegível: "não sei", nunca tudo 1');

  /* ═══ C ═══ a busca */
  const blingDe = (BLING) => async (p) => {
    const dd = /^\/produtos\/(\d+)$/.exec(p);
    if (dd) { const x = BLING.find((y) => String(y.id) === dd[1]); return x ? { ok: true, data: { data: JSON.parse(JSON.stringify(x)) } } : { ok: false }; }
    const m = /^\/produtos\?codigo=([^&]+)/.exec(p);
    if (m) return { ok: true, data: { data: BLING.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
    const g = /^\/produtos\?gtins\[\]=(\d+)/.exec(p);
    if (g) return { ok: true, data: { data: BLING.filter((x) => x.gtin === g[1]).map((x) => ({ id: x.id })) } };
    if (/^\/produtos\?/.test(p)) return { ok: true, data: { data: [] } };
    return { ok: false };
  };
  /* o catálogo de uma empresa, com as peças de produção (o detalhe do Bling lido de novo a cada busca: `fresco`) */
  const montarCat = (empresa, BLING, dir) => {
    const bg = blingDe(BLING);
    const Pe = require('../lib/checkout/produtos').criar({ tag: 'T' + empresa, base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: bg, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
    const hh = CAT.criar({ empresa, json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, blingGet: bg, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {},
      getPossiveisGtins: Pe.getPossiveisGtins, produtoDetalhe: Pe.produtoDetalhe, esquecerDetalhe: Pe.esquecerDetalhe, primeiraImagem: () => '',
      locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
      primeiroEan: Pe.primeiroEan, codigosDaEmbalagem: Pe.codigosDaEmbalagem, CACHE_DIR: dir });
    const pre = require('../lib/checkout/config-empresa').prefixoDe(empresa);
    return async (q, extra) => { const res = {}; await hh({ headers: {} }, res, new URL('http://x' + pre + '/buscar-produto?q=' + encodeURIComponent(q) + '&fresco=1' + (extra || '')), 'GET'); return res.corpo; };
  };
  const BLING = [
    { id: 1, codigo: 'GH1T', nome: 'Guincho', gtin: '7908840168092', volumes: 2 },
    { id: 2, codigo: 'FORN', nome: 'Do fornecedor, nunca aberto aqui', gtin: '7900000000002', volumes: 3 },
    { id: 3, codigo: 'SIMPLES', nome: 'Um volume só', gtin: '7900000000003', volumes: 1 },
    { id: 4, codigo: 'PECA-parte2', nome: 'Um SKU que termina assim de verdade', gtin: '7900000000004' }];
  const blingGet = async (p) => {
    const dd = /^\/produtos\/(\d+)$/.exec(p);
    if (dd) { const x = BLING.find((y) => String(y.id) === dd[1]); return x ? { ok: true, data: { data: JSON.parse(JSON.stringify(x)) } } : { ok: false }; }
    const m = /^\/produtos\?codigo=([^&]+)/.exec(p);
    if (m) return { ok: true, data: { data: BLING.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
    const g = /^\/produtos\?gtins\[\]=(\d+)/.exec(p);
    if (g) return { ok: true, data: { data: BLING.filter((x) => x.gtin === g[1]).map((x) => ({ id: x.id })) } };
    if (/^\/produtos\?/.test(p)) return { ok: true, data: { data: [] } };
    return { ok: false };
  };
  const Pc = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
  const dC = path.join(tmp, 'c');
  const h = CAT.criar({ empresa: 'girassol', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, blingGet, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {},
    getPossiveisGtins: Pc.getPossiveisGtins, produtoDetalhe: Pc.produtoDetalhe, esquecerDetalhe: Pc.esquecerDetalhe, primeiraImagem: () => '',
    locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
    primeiroEan: Pc.primeiroEan, codigosDaEmbalagem: Pc.codigosDaEmbalagem, CACHE_DIR: dC });
  const prefixo = require('../lib/checkout/config-empresa').prefixoDe('girassol');
  const busca = async (q) => { const res = {}; await h({ headers: {} }, res, new URL('http://x' + prefixo + '/buscar-produto?q=' + encodeURIComponent(q)), 'GET'); return res.corpo; };
  let b = await busca('7908840168092');
  assert.deepStrictEqual([b.ok, b.produto.sku, b.produto.volumes, b.produto.volumes_bling, b.produto.parte], [true, 'GH1T', 2, 2, undefined], 'pelo EAN: o produto com os volumes do Bling');
  assert.strictEqual(VOL.ler(dC).skus.GH1T.fonte, 'bling', 'e o Volumes do Bling ficou gravado');
  b = await busca('GH1T-parte2');
  assert.deepStrictEqual([b.ok, b.produto.sku, b.produto.parte, b.produto.volumes, b.produto.codigo_lido], [true, 'GH1T', 2, 2, 'GH1T-parte2'], 'o volume 2: o GH1T, com a parte');
  b = await busca('gh1t-PARTE2');
  assert.deepStrictEqual([b.ok, b.produto.sku, b.produto.parte], [true, 'GH1T', 2], 'o leitor com o Caps Lock: o mesmo');
  b = await busca('GH1T-parte3');
  assert.deepStrictEqual([b.ok, /tem 2 volumes — não existe a parte 3/.test(b.erro)], [false, true]);
  b = await busca('FORN-parte3');
  assert.deepStrictEqual([b.ok, b.produto && b.produto.sku, b.produto && b.produto.parte, VOL.volumesDe(dC, 'FORN')], [true, 'FORN', 3, 3], 'o código da caixa do fornecedor antes de abrirem o produto aqui: pelo Bling');
  b = await busca('SIMPLES-parte2');
  assert.strictEqual(b.ok, false, 'o produto de um volume: o "-parte2" não é dele');
  b = await busca('PECA-parte2');
  assert.deepStrictEqual([b.ok, b.produto.sku, b.produto.parte], [true, 'PECA-parte2', undefined], 'o SKU que termina assim de verdade: ele mesmo');
  b = await busca('7900000000003');
  assert.deepStrictEqual([b.produto.volumes, b.produto.volumes_bling], [undefined, undefined], 'um volume só: nada a mais na resposta');
  VOL.marcar(dC, 'SIMPLES', 2, 'Diego', T0);
  b = await busca('SIMPLES-parte2');
  assert.deepStrictEqual([b.ok, b.produto.parte, b.produto.volumes], [true, 2, 2], 'o admin marcou: vale por cima do Bling');
  fs.writeFileSync(VOL.arquivo(dC), '{');
  b = await busca('7908840168092');
  assert.deepStrictEqual([b.ok, b.produto.volumes], [true, null], 'o registro ilegível: não se sabe (null), nunca 1');
  b = await busca('GH1T-parte2');
  assert.strictEqual(b.ok, false, 'ilegível: o código não vira parte de nada no escuro');

  /* ═══ F ═══ (Codex #1437) */
  /* F1 a parte é conferida DEPOIS de ler o produto: o Volumes do Bling que caiu pra 1 fecha a parte; o que subiu abre */
  const B2 = [{ id: 1, codigo: 'GH1T', nome: 'Guincho', gtin: '7908840168092', volumes: 2 }];
  const dF = path.join(tmp, 'f'), buscaF = montarCat('ambtotal', B2, dF);
  assert.strictEqual((await buscaF('GH1T-parte2')).produto.parte, 2);
  B2[0].volumes = 1;
  b = await buscaF('GH1T-parte2');
  assert.deepStrictEqual([b.ok, VOL.volumesDe(dF, 'GH1T')], [false, 1], 'o Bling caiu pra 1: a parte 2 não vale mais (nem com o registro de antes)');
  B2[0].volumes = 3;
  b = await buscaF('GH1T-parte3');
  assert.deepStrictEqual([b.ok, b.produto && b.produto.parte, b.produto && b.produto.volumes], [true, 3, 3], 'subiu pra 3: a parte 3 vale na hora');
  /* F2 o Volumes do Bling que não deu pra gravar: não se sabe (null), nunca o 1 — e a parte não é dada */
  const dF2 = path.join(tmp, 'f2'), buscaF2 = montarCat('ambtotal', [{ id: 7, codigo: 'NOVO', nome: 'Novo', gtin: '7900000000007', volumes: 2 }], dF2);
  const renomear = fs.renameSync;
  fs.renameSync = () => { throw new Error('disco cheio'); };
  try {
    b = await buscaF2('7900000000007');
    assert.deepStrictEqual([b.ok, b.produto.volumes, b.produto.volumes_bling], [true, null, 2], 'não gravou: não se sabe');
    b = await buscaF2('NOVO-parte2');
    assert.deepStrictEqual([b.ok, /não deram pra ler agora/.test(b.erro)], [false, true]);
  } finally { fs.renameSync = renomear; }
  /* F3 a escolha da empresa vale pro código do volume: o mesmo SKU de 2 volumes nas duas (a Girassol e a GOOD do galpão) */
  const V = require('../lib/checkout/galpao-vizinha');
  V._limpar();
  const dGi = path.join(tmp, 'gi'), dGo = path.join(tmp, 'go');
  const buscaGi = montarCat('girassol', [{ id: 1, codigo: 'GH1T', nome: 'Guincho da Girassol', gtin: '7908840168092', volumes: 2 }], dGi);
  const buscaGo = montarCat('good', [{ id: 9, codigo: 'GH1T', nome: 'Guincho da GOOD', gtin: '7908840168092', volumes: 2 }, { id: 8, codigo: 'SO-GOOD', nome: 'Só da GOOD', gtin: '7900000000008', volumes: 2 }], dGo);
  assert.ok(buscaGo);
  b = await buscaGi('GH1T-parte2', '&vizinha=1');
  assert.deepStrictEqual([b.ok, b.produto.nome, b.produto.parte, (b.ambas || []).map((x) => [x.nome, x.parte, x.empresa || null])],
    [true, 'Guincho da Girassol', 2, [['Guincho da Girassol', 2, null], ['Guincho da GOOD', 2, 'good']]], 'nas duas: `ambas` (a tela pergunta de quem é)');
  b = await buscaGi('GH1T-parte2', '&vizinha=1&empresa=good');
  assert.deepStrictEqual([b.ok, b.produto.nome, b.produto.empresa, b.ambas], [true, 'Guincho da GOOD', 'good', undefined], 'empresa=good: só a GOOD');
  b = await buscaGi('GH1T-parte2', '&vizinha=1&empresa=girassol');
  assert.deepStrictEqual([b.ok, b.produto.nome, b.produto.empresa, b.ambas], [true, 'Guincho da Girassol', undefined, undefined], 'empresa=girassol: só a daqui');
  b = await buscaGi('SO-GOOD-parte2', '&vizinha=1');
  assert.deepStrictEqual([b.ok, b.produto.nome, b.produto.empresa, b.produto.parte], [true, 'Só da GOOD', 'good', 2], 'só na vizinha: o dela, com o nome');
  b = await buscaGi('GH1T-parte2');
  assert.deepStrictEqual([b.ok, b.produto.nome, b.ambas], [true, 'Guincho da Girassol', undefined], 'sem a vizinha: só a daqui');
  V._limpar();
  b = await buscaGi('GH1T-parte2', '&vizinha=1');
  assert.deepStrictEqual([b.ok, b.produto.nome], [true, 'Guincho da Girassol'], 'a vizinha sem catálogo: a daqui, sem quebrar');

  /* ═══ D ═══ a etiqueta */
  const zpl = new Function(fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/etiqueta-produto.js'), 'utf8') + ';return montarZplEtiqueta')();
  const v1 = zpl({ nome: 'Guincho', sku: 'GH1T', ean: '7908840168092', volumes: 2 }, 1);
  assert.ok(v1.includes('^BY2,2^BCN,52,N,N,N,A^FD7908840168092^FS') && v1.includes('^FDGuincho^FS') && v1.includes('^FDGH1T^FS'), 'o volume 1: a de sempre');
  const v2 = zpl({ nome: 'Guincho', sku: 'GH1T', ean: '7908840168092', parte: 2, volumes: 2 }, 3);
  assert.ok(v2.includes('^FDVOLUME 2/2 · Guincho^FS') && v2.includes('^A0N,24,24^FDGH1T-parte2^FS') && v2.includes('^BY1,2^BCN,52,N,N,N,A^FDGH1T-parte2^FS') && v2.includes('^FB284,1,0,C^FDGH1T-parte2^FS') && v2.includes('^PQ3,0,0,N'), v2);
  assert.ok(!v2.includes('7908840168092'), 'o volume 2 não leva o EAN (senão o bipe dele seria o volume 1)');
  assert.ok(zpl({ nome: 'G', sku: 'GH1T', parte: 3 }, 1).includes('^FDVOLUME 3 · G^FS'), 'sem o total: só o número');
  assert.ok(zpl({ nome: 'G', sku: 'GH1T', parte: 1, ean: '7908840168092' }, 1).includes('^FD7908840168092^FS'), 'parte 1: a de sempre');
  /* (Codex #1437) o código que não cabe nem com a barra fina: nada de barras cortadas — e quem imprime avisa por quê */
  assert.deepStrictEqual([!!zpl({ nome: 'G', sku: 'ABCDEFGHIJKLMNO', parte: 2 }, 1), zpl({ nome: 'G', sku: 'ABCDEFGHIJKLMNOP', parte: 2 }, 1), zpl({ nome: 'G', sku: 'ABCDEFGHIJKLMNOPQRSTUVWX', parte: 9 }, 1)], [true, null, null]);
  assert.ok(!!zpl({ nome: 'G', sku: 'ABCDEFGHIJKLMNOPQRSTUVWX', ean: '7908840168092' }, 1), 'o volume 1 de um SKU comprido: a de sempre (o EAN)');
  const etq = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/etiqueta-produto.js'), 'utf8');
  assert.ok(etq.includes("é comprido demais pra etiqueta 4x2,5 (as barras sairiam cortadas) — encurte o SKU"), 'o aviso de quem imprime');

  /* ═══ E ═══ o painel */
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/painel-galpao.html'), 'utf8');
  assert.ok(html.includes("volumesHtml(p)+\n    '<div class=\"bloc-atual\" id=\"blocAtual\">"), 'a linha dos volumes no card do produto');
  for (const f of ['function volumesHtml(', 'function imprimirVolume(', 'async function salvarVolumes(']) assert.ok(html.includes(f), f);
  assert.ok(html.includes("postJson('{{PREFIXO}}/produto-volumes', { sku: buscaProd.sku, volumes: v })"), 'o Salvar vai na rota da empresa');
  assert.ok(html.includes("imprimirEtiquetaProduto(Object.assign({}, buscaProd, { parte: i > 1 ? i : undefined, volumes: n }))"), 'o botão de cada volume imprime aquela parte');
  /* (22/12: a linha do peso e da medida de cada caixa é do painel-volumes.js — provada em scripts/teste-produto-volumes-caixas.js) */
  const doPainel = new Function('esc', 'souAdmin', 'volumesCaixasHtml', html.slice(html.indexOf('function volumesHtml('), html.indexOf('function imprimirVolume(')) + ';return volumesHtml;');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const vh = doPainel(esc, () => false, () => '');
  assert.strictEqual(vh({ sku: 'X' }), '', 'um volume, sem admin: nada');
  const dois = vh({ sku: 'GH1T', volumes: 2 });
  assert.ok(dois.includes('<b>2 volumes</b>') && dois.includes('imprimirVolume(1)') && dois.includes('imprimirVolume(2)') && !dois.includes('imprimirVolume(3)') && !dois.includes('volQtd'), dois);
  assert.ok(vh({ sku: 'GH1T', volumes: 2, parte: 2 }).includes('Este código é o VOLUME 2 de 2 do GH1T'));
  assert.ok(vh({ sku: 'GH1T', volumes: null }).includes('não se sabe agora'));
  assert.strictEqual(vh({ sku: 'K', kit: true, volumes: 2 }), '', 'kit e pai: os volumes são dos produtos deles');
  const adm = doPainel(esc, () => true, () => '')({ sku: 'GH1T', volumes_bling: 2 });
  assert.ok(adm.includes('id="volQtd"') && adm.includes('value="1"') && adm.includes('(no Bling: 2)') && adm.includes('salvarVolumes()'), adm);

  _fim = true;
  console.log('ok — 📦 o produto em mais de um volume: o Volumes do Bling entra sozinho e o admin marca por cima; "SKU-parteN" acha o produto com a parte (até a do fornecedor, pelo Bling); o ilegível não vira 1; a etiqueta de cada volume e o painel');
})().catch((e) => { console.error(e); process.exit(1); });
