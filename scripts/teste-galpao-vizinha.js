'use strict';
/* 02/12 — A VIZINHA NO GALPÃO (lib/checkout/galpao-vizinha). O dono: "tem como pegarmos o buscar produtos da GOOD e [da
   Girassol] e unificar na consulta no WMS quando eu pesquisar por EAN ou SKU ou título do produto? Porque a GOOD vai ser
   incorporada pela GIRASSOL" e "tanto GOOD, quanto funcionário da GIRASSOL, podem acessar e ter os dois mundos de produtos
   no WMS pra incluir estoque". Prova, com as peças de produção:
   A. a ficha: Girassol ↔ GOOD (as duas com o WMS ligado); a AMB (WMS desligado) e empresa desconhecida ficam sem par;
   B. a LOCALIZAÇÃO (rotas-galpao-local, duas empresas de verdade, cada uma com a pasta dela e o mesmo cadastro de
      endereços): o produto da vizinha é gravado NA CONTAGEM DELA, com as peças dela (kit, localização no Bling) — nunca na
      de quem está logado; a posição, o estoque todo, o histórico e o ↩️ Desfazer juntam as duas; a vizinha fora do ar não
      esconde o que é daqui e a resposta DIZ; empresa desconhecida é recusada (nunca cai calada na contagem daqui);
   C. a BUSCA (rotas-catalogo): `vizinha=1` acha por SKU, EAN e nome nas duas, o desta empresa primeiro, o da vizinha
      com o nome dela — e antes de varrer o Bling desta empresa atrás de um EAN que não é dela; sem o parâmetro, nada muda
      (o painel, a contagem e as Devoluções continuam só com a empresa);
   D. a montagem (rotas-operacao) e a tela (cada pedido de um produto da vizinha leva a dona). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-viz-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const CAT = require('../lib/checkout/rotas-catalogo');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  /* ═══ A — a ficha ═══ */
  assert.deepStrictEqual([V.fichaDe('girassol'), V.fichaDe('good')], [{ id: 'good', nome: 'GOOD' }, { id: 'girassol', nome: 'Girassol' }], 'Girassol ↔ GOOD');
  assert.deepStrictEqual([V.fichaDe('ambtotal'), V.fichaDe('nao-existe'), V.fichaDe('')], [null, null, null], 'AMB (WMS desligado) e desconhecida: sem par');
  { const CE = require('../lib/checkout/config-empresa');
    assert.deepStrictEqual([CE.configCheckout('girassol').galpaoVizinha, CE.configCheckout('good').galpaoVizinha, CE.configCheckout('ambtotal').galpaoVizinha], ['good', 'girassol', null]);
    /* o par só vale com as DUAS no galpão: desligar o WMS de uma solta a outra (a ficha é lida na hora) */
    const era = CE.HISTORICO.good.galpao; CE.HISTORICO.good.galpao = false;
    try { assert.deepStrictEqual([V.fichaDe('girassol'), V.fichaDe('good')], [null, null], 'vizinha com o WMS desligado não é vizinha'); }
    finally { if (era === undefined) delete CE.HISTORICO.good.galpao; else CE.HISTORICO.good.galpao = era; }
    const viz = CE.HISTORICO.good.galpaoVizinha; CE.HISTORICO.good.galpaoVizinha = 'good';
    try { assert.strictEqual(V.fichaDe('good'), null, 'ninguém é vizinha de si mesma'); } finally { CE.HISTORICO.good.galpaoVizinha = viz; } }
  /* as peças se apresentam; `de` entrega a vizinha com o que ela já montou */
  V._limpar();
  assert.deepStrictEqual(V.de('girassol'), { id: 'good', nome: 'GOOD', local: null, catalogo: null, separacao: null });
  V.registrar('good', 'local', { atender: 1 }); V.registrar('good', 'catalogo', { buscar: 2 }); V.registrar('good', 'outra', { x: 1 }); V.registrar('', 'local', { x: 1 }); V.registrar('good', 'local', null);
  assert.deepStrictEqual(V.de('girassol'), { id: 'good', nome: 'GOOD', local: { atender: 1 }, catalogo: { buscar: 2 }, separacao: null });
  assert.deepStrictEqual([V.de('good'), V.de('ambtotal')], [{ id: 'girassol', nome: 'Girassol', local: null, catalogo: null, separacao: null }, null]);
  /* (08/12, passo 7b) a separação dela: os 🛒 carrinhos nas listas abertas (os carrinhos são do galpão) */
  V.registrar('good', 'separacao', { carrinhosEmUso: 3 });
  assert.deepStrictEqual(V.de('girassol').separacao, { carrinhosEmUso: 3 });
  V._limpar();

  /* ═══ B — a localização, duas empresas ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-02T10:00:00Z');
  const empresa = (id, extra) => {
    const dir = path.join(tmp, id), chamadas = { kit: [], loc: [] };
    const ctx = Object.assign({
      prefixo: '/' + id, json, readBody: async (req) => { if (req.ruim) throw new Error('json'); return req.corpo; },
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: { nome: id }, readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async (sku) => { chamadas.kit.push(sku); return /KIT/.test(sku) ? { kit: true, sabido: true, motivo: 'composicao', componentes: [{ sku: 'COMP-1' }] } : { kit: false, sabido: true }; },
      salvarLocalizacao: async (sku, loc, quem) => { chamadas.loc.push([sku, loc, quem]); return { ok: true }; },
      agora: () => (relogio += 1000),
      empresaId: id, vizinha: () => V.de(id),
    }, extra || {});
    const h = R.criar(ctx);
    const pedir = async (method, rota, corpo, o) => {
      const op = o || {}, u = new URL('http://x/' + (op.prefixo || id) + rota), res = {};
      const tratou = await h({ headers: op.semSessao ? {} : { cookie: 'u=' + (op.quem || 'joao') }, corpo, ruim: op.ruim }, res, u, method);
      return Object.assign(res, { tratou });
    };
    const arquivo = () => readJson(path.join(dir, 'galpao-estoque.json'), null);
    const contado = () => { const d = arquivo(), r = {}; if (!d) return r; for (const e of Object.keys(d.itens || {})) for (const k of Object.keys(d.itens[e] || {})) if (d.itens[e][k].qtd > 0) r[e + '|' + k] = d.itens[e][k].qtd; return r; };
    return { h, pedir, chamadas, contado, dir, ctx };
  };
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  assert.strictEqual(typeof gira.h.atender, 'function', 'a peça se oferece pra vizinha');
  /* 04/12 — a TELA diz de quem ela é quando o galpão é dividido (o selo do produto daqui): a rota põe a casa — o id e o nome
     curto da ficha (rotas-operacao › empresaNome) — no INV.casa(...) da página; sem a vizinha, null (o daqui sem selo) */
  { const tela = async (extra) => {
      const t = empresa('girassol', Object.assign({ marca: { LOGO: 'data:,', PREFIXO: '/girassol', NOME: 'Magazine Girassol' }, empresaNome: 'Girassol' }, extra));
      const res = { writeHead(st) { this.st = st; }, end(c) { this.c = c; } };
      await t.h({ headers: { cookie: 'u=joao' } }, res, new URL('http://x/girassol/localizacao'), 'GET');
      const m = /\nconst CASA_TELA = INV\.casa\((.*)\);   \/\* 04\/12/.exec(res.c || '');   /* (07/12, v120: a tela guarda a casa — o nome dela vai na tela de erro do EAN) */
      return [res.st, m ? m[1] : 'sem INV.casa'];
    };
    assert.deepStrictEqual(await tela(), [200, '{"id":"girassol","nome":"Girassol"}'], 'com a vizinha: a casa na tela');
    assert.deepStrictEqual(await tela({ vizinha: () => null }), [200, 'null'], 'sem a vizinha: null');
    assert.deepStrictEqual(await tela({ empresaNome: undefined }), [200, '{"id":"girassol","nome":"girassol"}'], 'sem o nome curto: o id');
    assert.deepStrictEqual(await tela({ empresaNome: '</script><b>' }), [200, '{"id":"girassol","nome":"\\u003c/script>\\u003cb>"}'], 'o nome não fecha o <script>');
    assert.ok(fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8').includes("    empresaNome: cfg.nomeCurto,   /* 04/12"), 'rotas-operacao entrega o nome curto da ficha'); }

  /* o estoquista da GIRASSOL lança um produto da Girassol e um da GOOD na mesma posição */
  let r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'GIRA-1', qtd: 5, produto: { nome: 'Lixa da Girassol', ean: '7890000000011' } });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.empresa, r.corpo.lancamento.empresa], [200, true, undefined, undefined], 'o que é daqui sai como sempre saiu, sem carimbo');
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'GOOD-9', qtd: 3, produto: { nome: 'Disco da GOOD', ean: '7890000000028' }, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.empresa, r.corpo.empresa_nome, r.corpo.item.sku, r.corpo.item.empresa, r.corpo.lancamento.empresa, r.corpo.lancamento.quem, r.corpo.bling.ok],
    [200, true, 'good', 'GOOD', 'GOOD-9', 'good', 'good', 'joao', true], 'a resposta diz de quem é, e quem lançou é o da sessão');
  /* gravou na contagem DA GOOD, com as peças DA GOOD — e nada na da Girassol */
  assert.deepStrictEqual([gira.contado(), good.contado()], [{ 'A-01-01-01|GIRA-1': 5 }, { 'A-01-01-01|GOOD-9': 3 }], 'cada produto na contagem da dona');
  assert.deepStrictEqual([gira.chamadas.kit, good.chamadas.kit, gira.chamadas.loc.map((x) => x[0]), good.chamadas.loc], [['GIRA-1'], ['GOOD-9'], ['GIRA-1'], [['GOOD-9', 'A-01-01-01', 'joao']]], 'a trava de kit e a localização no Bling são as da dona');
  /* a própria empresa dita pelo id é ela mesma */
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'GIRA-2', qtd: 1, empresa: 'girassol' });
  assert.deepStrictEqual([r.st, r.corpo.empresa, gira.contado()['A-01-01-02|GIRA-2'], good.contado()['A-01-01-02|GIRA-2']], [200, undefined, 1, undefined]);
  /* kit da vizinha: a recusa é a dela, com o nome dela */
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'KIT-GOOD', qtd: 1, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.kit, r.corpo.empresa, /COMP-1/.test(r.corpo.erro)], [400, false, true, 'good', true]);

  /* empresa que não é daqui nem a vizinha: recusada, e NADA é gravado em lugar nenhum */
  { const antes = JSON.stringify([gira.contado(), good.contado()]);
    for (const dona of ['amb', 'GOOD', 'goodx', 'x'.repeat(80)]) {
      r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'INTRUSO', qtd: 9, empresa: dona });
      assert.deepStrictEqual([r.st, r.corpo.ok, /não conheço a empresa/.test(r.corpo.erro), r.corpo.erro.length < 90], [400, false, true, true], 'aceitou a empresa ' + dona.slice(0, 10));
    }
    r = await gira.pedir('GET', '/localizacao-produto?sku=GIRA-1&empresa=amb');
    assert.deepStrictEqual([r.st, r.corpo.ok], [400, false]);
    assert.strictEqual(JSON.stringify([gira.contado(), good.contado()]), antes, 'pedido recusado não grava'); }

  /* a POSIÇÃO: o que as duas contaram ali — o daqui primeiro e sem carimbo, o da vizinha com o nome dela */
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual([r.st, r.corpo.itens.map((x) => [x.sku, x.qtd, x.empresa, x.empresa_nome]), r.corpo.vizinha, typeof r.corpo.itens[1].fila],
    [200, [['GIRA-1', 5, undefined, undefined], ['GOOD-9', 3, 'good', 'GOOD']], { id: 'good', nome: 'GOOD' }, 'object']);
  /* do lado da GOOD é o espelho: o dela sem carimbo, o da Girassol com o nome */
  r = await good.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual([r.corpo.itens.map((x) => [x.sku, x.empresa_nome]), r.corpo.vizinha], [[['GOOD-9', undefined], ['GIRA-1', 'Girassol']], { id: 'girassol', nome: 'Girassol' }]);
  /* pedindo só o de uma dona, vem só o dela (com o carimbo, se é da vizinha) */
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01&empresa=good');
  assert.deepStrictEqual([r.corpo.itens.map((x) => x.sku), r.corpo.empresa], [['GOOD-9'], 'good']);
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01&empresa=girassol');
  assert.deepStrictEqual([r.corpo.itens.map((x) => x.sku), r.corpo.vizinha], [['GIRA-1'], undefined]);
  /* posição não cadastrada e código inválido: como sempre, sem perguntar à vizinha */
  r = await gira.pedir('GET', '/localizacao-ver?codigo=Z-09-01-01');
  assert.deepStrictEqual([r.st, r.corpo.endereco, r.corpo.itens, r.corpo.vizinha], [200, null, [], undefined]);
  r = await gira.pedir('GET', '/localizacao-ver?codigo=!!');
  assert.deepStrictEqual([r.st, r.corpo.ok], [400, false]);

  /* TODO O ESTOQUE: os produtos das duas */
  r = await gira.pedir('GET', '/localizacao-tudo');
  assert.deepStrictEqual([r.corpo.produtos.map((p) => [p.sku, p.total, p.empresa]), r.corpo.vizinha], [[['GIRA-1', 5, undefined], ['GIRA-2', 1, undefined], ['GOOD-9', 3, 'good']], { id: 'good', nome: 'GOOD' }]);
  assert.deepStrictEqual([r.corpo.produtos.every((p) => 'kg' in p), 'pesos_erro' in r.corpo], [true, false], '12/12: o peso de cada um, das duas');
  assert.deepStrictEqual([r.corpo.produtos.every((p) => 'm3' in p), 'tabela_erro' in r.corpo], [true, false], '12/12: e o volume de cada um, das duas (a tabela do Bling de cada empresa)');
  assert.ok(r.corpo.produtos.every((p) => p.locais.every((l) => l.volume && typeof l.volume.m3 === 'number')), '12/12: e o volume de cada lugar, das duas (a caixa master pela 📏 dela)');
  /* (12/12, Codex #1268) o CUSTO (o 💰 valor parado) só pro admin DA SESSÃO — a lista de admins de cada empresa é dela: o 'chefe' é
     admin na Girassol e não na GOOD; a 'ana' é admin na GOOD e não na Girassol */
  { gira.ctx.souAdmin = (q) => q === 'chefe'; good.ctx.souAdmin = (q) => q === 'ana';
    const custos = (c) => c.produtos.map((p) => [p.sku, 'custo' in p]);
    try {
      r = await gira.pedir('GET', '/localizacao-tudo', null, { quem: 'chefe' });
      assert.deepStrictEqual(custos(r.corpo), [['GIRA-1', true], ['GIRA-2', true], ['GOOD-9', true]], 'o admin daqui: o custo das duas (o da vizinha também — quem decide é a sessão daqui)');
      r = await good.pedir('GET', '/localizacao-tudo', null, { quem: 'chefe' });
      assert.deepStrictEqual(custos(r.corpo).map((x) => x[1]), [false, false, false], 'o funcionário da GOOD com o nome de um admin da Girassol: nenhum custo (nem o da Girassol)');
      r = await good.pedir('GET', '/localizacao-tudo', null, { quem: 'ana' });
      assert.deepStrictEqual(custos(r.corpo).map((x) => x[1]), [true, true, true], 'a admin da GOOD (que não está na lista da Girassol): o custo das duas');
      r = await good.pedir('GET', '/localizacao-tudo?empresa=girassol', null, { quem: 'chefe' });
      assert.deepStrictEqual([r.corpo.produtos.length > 0, r.corpo.produtos.some((p) => 'custo' in p)], [true, false], 'só o da vizinha (?empresa=), pedido pelo funcionário daqui: sem custo');
      r = await good.pedir('GET', '/localizacao-tudo?empresa=girassol', null, { quem: 'ana' });
      assert.ok(r.corpo.produtos.length > 0 && r.corpo.produtos.every((p) => 'custo' in p), 'só o da vizinha, pela admin daqui: com custo');
      r = await gira.pedir('GET', '/localizacao-tudo', null, { quem: 'joao' });
      assert.ok(r.corpo.produtos.every((p) => !('custo' in p)), 'o funcionário: nenhum custo');
    } finally { delete gira.ctx.souAdmin; delete good.ctx.souAdmin; } }

  /* ONDE ESTÁ o produto: o da vizinha é perguntado a ela */
  r = await gira.pedir('GET', '/localizacao-produto?sku=GOOD-9&empresa=good');
  assert.deepStrictEqual([r.st, r.corpo.total, r.corpo.locais.map((l) => l.endereco), r.corpo.empresa], [200, 3, ['A-01-01-01'], 'good']);
  r = await gira.pedir('GET', '/localizacao-produto?sku=GOOD-9');
  assert.deepStrictEqual([r.corpo.total, r.corpo.empresa], [0, undefined], 'sem dizer a dona, é a contagem daqui (o SKU pode existir nas duas)');

  /* MOVER e tentar de novo o Bling: na contagem da dona */
  r = await gira.pedir('POST', '/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'GOOD-9', qtd: 2, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.empresa, r.corpo.lancamento.empresa, r.corpo.lancamento.tipo, good.contado(), gira.contado()['A-01-02-01|GOOD-9']],
    [200, 'good', 'good', 'mover', { 'A-01-01-01|GOOD-9': 1, 'A-01-02-01|GOOD-9': 2 }, undefined]);
  r = await gira.pedir('POST', '/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'GOOD-9', qtd: 1 });
  assert.deepStrictEqual([r.st, r.corpo.ok], [400, false], 'sem a dona, o produto da GOOD não está na contagem da Girassol: não move');
  { const n = good.chamadas.loc.length, m = gira.chamadas.loc.length;
    r = await gira.pedir('POST', '/localizacao-bling', { sku: 'GOOD-9', empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.bling.ok, r.corpo.empresa, good.chamadas.loc.length - n, gira.chamadas.loc.length - m, good.chamadas.loc[n][1]], [200, true, 'good', 1, 0, 'A-01-01-01/A-01-02-01']); }

  /* o HISTÓRICO: as duas contagens, do mais novo pro mais velho, o da vizinha com o nome dela — e em páginas */
  r = await gira.pedir('GET', '/localizacao-historico?limite=100&pular=0');
  { const l = r.corpo.linhas;
    assert.deepStrictEqual([r.st, l.map((x) => [x.sku, x.tipo, x.empresa]), r.corpo.mais, r.corpo.vizinha],
      [200, [['GOOD-9', 'mover', 'good'], ['GIRA-2', 'contagem', undefined], ['GOOD-9', 'contagem', 'good'], ['GIRA-1', 'contagem', undefined]], false, { id: 'good', nome: 'GOOD' }]);
    assert.ok(l.every((x, i) => !i || String(l[i - 1].quando) >= String(x.quando)), 'da mais nova pra mais velha');
    const p1 = (await gira.pedir('GET', '/localizacao-historico?limite=2&pular=0')).corpo, p2 = (await gira.pedir('GET', '/localizacao-historico?limite=2&pular=2')).corpo, fim = (await gira.pedir('GET', '/localizacao-historico?limite=2&pular=' + (l.length - 1))).corpo;
    assert.deepStrictEqual([p1.linhas.map((x) => x.id), p1.mais, p2.linhas.map((x) => x.id), p2.mais, fim.linhas.map((x) => x.id), fim.mais], [l.slice(0, 2).map((x) => x.id), true, l.slice(2, 4).map((x) => x.id), false, l.slice(-1).map((x) => x.id), false], 'as páginas não pulam nem repetem');
    const f = (await gira.pedir('GET', '/localizacao-historico?q=GIRA-2')).corpo;
    assert.deepStrictEqual(f.linhas.map((x) => x.sku), ['GIRA-2'], 'o filtro vale nas duas'); }

  /* o ↩️ DESFAZER: o último lançamento da PESSOA entre as duas contagens; desfaz na contagem da dona */
  r = await gira.pedir('GET', '/localizacao-desfazer');
  assert.deepStrictEqual([r.st, r.corpo.ultimo.sku, r.corpo.ultimo.tipo, r.corpo.ultimo.empresa, r.corpo.ultimo.empresa_nome], [200, 'GOOD-9', 'mover', 'good', 'GOOD'], 'o mais novo é o mover do produto da GOOD');
  { const idGood = r.corpo.ultimo.id;
    r = await gira.pedir('POST', '/localizacao-desfazer', { id: idGood });
    assert.deepStrictEqual([r.st, r.corpo.ok, good.contado()['A-01-02-01|GOOD-9']], [409, false, 2], 'sem a dona, esse id não é da contagem daqui: não desfaz nada');
    r = await gira.pedir('POST', '/localizacao-desfazer', { id: idGood, empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.empresa, good.contado(), gira.contado()], [200, true, 'good', { 'A-01-01-01|GOOD-9': 3 }, { 'A-01-01-01|GIRA-1': 5, 'A-01-01-02|GIRA-2': 1 }]); }
  /* depois de desfeito o da GOOD, o último da pessoa é o da Girassol (sem carimbo); outra pessoa não tem nenhum */
  r = await gira.pedir('GET', '/localizacao-desfazer');
  assert.deepStrictEqual([r.corpo.ultimo.sku, r.corpo.ultimo.empresa], ['GIRA-2', undefined]);
  r = await gira.pedir('GET', '/localizacao-desfazer', null, { quem: 'maria' });
  assert.deepStrictEqual([r.st, r.corpo.ultimo], [200, null]);
  /* a pessoa tem lançamento nas DUAS contagens: vale o mais novo, seja de quem for */
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GOOD-7', qtd: 1, empresa: 'good' });
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GIRA-3', qtd: 1 });
  r = await gira.pedir('GET', '/localizacao-desfazer');
  assert.deepStrictEqual([r.corpo.ultimo.sku, r.corpo.ultimo.empresa], ['GIRA-3', undefined], 'o da Girassol é mais novo que o da GOOD');
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GOOD-7', qtd: 2, empresa: 'good' });
  r = await gira.pedir('GET', '/localizacao-desfazer');
  assert.deepStrictEqual([r.corpo.ultimo.sku, r.corpo.ultimo.empresa], ['GOOD-7', 'good'], 'agora o da GOOD é o mais novo');
  /* 02/12 — a LISTA do ↩️ Desfazer (o dono: "se abre uma listinha e a pessoa escolhe qual desfazer"): as duas contagens
     juntas, a mais nova primeiro, cada uma com a dona; o GOOD-7 uma vez só (lançado de novo: vale o mais novo) */
  { const l = r.corpo.lista;
    assert.ok(Array.isArray(l) && l.length >= 3 && l.length <= require('../lib/galpao-estoque').MAX_DESFAZ && l[0].id === r.corpo.ultimo.id, JSON.stringify(l).slice(0, 300));
    assert.ok(l.every((x, i) => !i || String(l[i - 1].quando) >= String(x.quando)), 'a mais nova primeiro');
    assert.deepStrictEqual([l.filter((x) => x.sku === 'GOOD-7').map((x) => x.celulas[0].depois), l.filter((x) => x.sku === 'GIRA-3').map((x) => x.empresa)], [[2], [undefined]]);
    assert.ok(l.every((x) => (/^GOOD/.test(x.sku) ? x.empresa === 'good' && x.empresa_nome === 'GOOD' : x.empresa === undefined)), 'cada um com a dona: ' + JSON.stringify(l.map((x) => [x.sku, x.empresa]))); }
  /* (página do histórico com as duas contagens intercaladas: a 3ª linha é a 3ª mais nova, venha de quem vier) */
  { const todas = (await gira.pedir('GET', '/localizacao-historico?limite=100')).corpo.linhas, p3 = (await gira.pedir('GET', '/localizacao-historico?limite=1&pular=2')).corpo;
    assert.deepStrictEqual([todas.slice(0, 3).map((x) => x.sku), p3.linhas.map((x) => x.id), p3.mais], [['GOOD-7', 'GIRA-3', 'GOOD-7'], [todas[2].id], true]); }

  /* 05/12 — A PESSOA É A EMPRESA + O NOME (o dono: "é legal ter identificadores únicos no sistema pra cada usuario, no
     futuro impossibilitar esse problema"). O João da GOOD não é o João da Girassol: a lista do ↩️ Desfazer de um não tem
     o lançamento do outro — nem o que o da Girassol lançou na contagem da GOOD — e um não desfaz o do outro */
  { const daGira = (await gira.pedir('GET', '/localizacao-desfazer')).corpo.lista, idsGira = daGira.map((x) => x.id), antes = JSON.stringify([gira.contado(), good.contado()]);
    assert.ok(daGira.some((x) => x.empresa === 'good'), 'o João da Girassol tem lançamento na contagem da GOOD');
    r = await good.pedir('GET', '/localizacao-desfazer');
    assert.deepStrictEqual([r.st, r.corpo.ultimo, r.corpo.lista], [200, null, []], 'o João da GOOD não vê o que o João da Girassol lançou');
    for (const x of daGira) {
      r = await good.pedir('POST', '/localizacao-desfazer', { id: x.id, empresa: x.empresa === 'good' ? undefined : 'girassol' });
      assert.deepStrictEqual([r.st, r.corpo.ok], [409, false], 'o João da GOOD desfez o ' + x.sku + ' do João da Girassol');
    }
    assert.strictEqual(JSON.stringify([gira.contado(), good.contado()]), antes, 'nada mudou');
    /* o João da GOOD lança um da GOOD e um da Girassol: é dele, não do outro */
    const g5 = (await good.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GOOD-5', qtd: 4 })).corpo;
    const g6 = (await good.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GIRA-6', qtd: 1, empresa: 'girassol' })).corpo;
    assert.deepStrictEqual([g5.ok, g6.ok, g6.lancamento.quem, g6.empresa], [true, true, 'joao', 'girassol'], 'o nome que aparece é o mesmo');
    r = await good.pedir('GET', '/localizacao-desfazer');
    assert.deepStrictEqual(r.corpo.lista.map((x) => [x.sku, x.empresa]), [['GIRA-6', 'girassol'], ['GOOD-5', undefined]], 'a lista do João da GOOD: só os dele');
    r = await gira.pedir('GET', '/localizacao-desfazer');
    assert.deepStrictEqual(r.corpo.lista.map((x) => x.id), idsGira, 'a do João da Girassol não mudou');
    r = await gira.pedir('POST', '/localizacao-desfazer', { id: g6.lancamento.id });
    assert.deepStrictEqual([r.st, r.corpo.ok, gira.contado()['A-01-02-02|GIRA-6']], [409, false, 1], 'o da Girassol não desfaz o do João da GOOD');
    /* cada um desfaz o seu (o do produto da vizinha, na contagem dela) */
    r = await good.pedir('POST', '/localizacao-desfazer', { id: g6.lancamento.id, empresa: 'girassol' });
    assert.deepStrictEqual([r.st, r.corpo.ok, gira.contado()['A-01-02-02|GIRA-6']], [200, true, undefined]);
    r = await good.pedir('POST', '/localizacao-desfazer', { id: g5.lancamento.id });
    assert.deepStrictEqual([r.st, r.corpo.ok, JSON.stringify([gira.contado(), good.contado()])], [200, true, antes]);
    /* no arquivo da GOOD: o João dela pelo nome, o da Girassol como "girassol:joao" */
    assert.deepStrictEqual(Object.keys(readJson(path.join(good.dir, 'galpao-estoque.json'), {}).desfaz || {}).sort(), ['girassol:joao']);
    /* a conferência do desfazer (a posição mudou de conta depois do lançamento) acha o lançamento NA LISTA DA PESSOA — a do
       João da GOOD, na contagem da Girassol — e barra; a planta de volta como era, desfaz */
    { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE;
      const g7 = (await good.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'GIRA-7', qtd: 2, empresa: 'girassol' })).corpo;
      process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-pessoa.json'); PL.recarregar();
      try {
        relogio += 1000;
        assert.strictEqual(PL.mudar({ acao: 'defeito', codigo: 'A-01-02-01', defeito: true }, 'diego', relogio).ok, true);
        r = await good.pedir('POST', '/localizacao-desfazer', { id: g7.lancamento.id, empresa: 'girassol' });
        assert.deepStrictEqual([r.st, /^A-01-02-01 mudou de conta/.test(r.corpo.erro), gira.contado()['A-01-02-01|GIRA-7']], [409, true, 2], JSON.stringify(r.corpo));
      } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); }
      r = await good.pedir('POST', '/localizacao-desfazer', { id: g7.lancamento.id, empresa: 'girassol' });
      assert.deepStrictEqual([r.st, JSON.stringify([gira.contado(), good.contado()])], [200, antes]); } }

  /* a sessão é a de quem pede, sempre: sem ela, 401 — e a vizinha nem fica sabendo */
  { const n = good.chamadas.kit.length, antes = JSON.stringify(good.contado());
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'SEM-SESSAO', qtd: 1, empresa: 'good' }, { semSessao: true });
    assert.deepStrictEqual([r.st, r.tratou, good.chamadas.kit.length - n, JSON.stringify(good.contado())], [401, true, 0, antes]);
    r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01', null, { semSessao: true });
    assert.deepStrictEqual([r.st, r.corpo.itens], [401, undefined]);
    /* corpo estragado: 400, nada gravado; caminho de outra empresa: não é desta peça */
    r = await gira.pedir('POST', '/localizacao-definir', null, { ruim: true });
    assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'corpo inválido']);
    r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01', null, { prefixo: 'good' });
    assert.strictEqual(r.tratou, false, 'a Girassol não atende o caminho da GOOD');
    r = await gira.pedir('POST', '/localizacao-nada', { empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.empresa], [404, 'good']); }
  /* a tela é a de quem está logado (a vizinha não entra nela) */
  { const res = { writeHead: (st, h) => { res.st = st; res.h = h; }, end: (t) => { res.html = t; } };
    let tratou; try { tratou = await gira.h({ headers: { cookie: 'u=joao' } }, res, new URL('http://x/girassol/localizacao'), 'GET'); } catch (e) { tratou = 'erro'; }
    assert.ok(tratou === true && (res.st === 200 || res.st === 500), 'a tela continua saindo desta peça'); }

  /* A VIZINHA FORA DO AR: o que é daqui aparece, e a resposta DIZ que faltou o dela; gravar no dela é recusado */
  V._limpar(); V.registrar('girassol', 'local', { atender: gira.h.atender });
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual([r.st, r.corpo.itens.map((x) => x.sku), r.corpo.vizinha], [200, ['GIRA-1'], { erro: 'o WMS da GOOD não está no ar', id: 'good', nome: 'GOOD' }]);
  r = await gira.pedir('GET', '/localizacao-tudo');
  assert.deepStrictEqual([r.corpo.produtos.map((p) => p.sku), r.corpo.vizinha.erro], [['GIRA-1', 'GIRA-2', 'GIRA-3'], 'o WMS da GOOD não está no ar']);
  /* (Codex #1263) sem o estoque dela, o peso das posições não se sabe: nenhum peso (nunca o de uma empresa só como se fosse o total) */
  assert.deepStrictEqual([r.corpo.produtos.some((p) => 'kg' in p), r.corpo.pesos_erro], [false, 'sem o estoque contado da GOOD, o peso não se sabe']);
  assert.deepStrictEqual([r.corpo.produtos.some((p) => 'm3' in p || 'custo' in p || p.locais.some((l) => 'volume' in l)), r.corpo.tabela_erro], [false, 'sem o estoque contado da GOOD, o volume e o valor não se sabem'], '12/12: nem o volume (nem o de cada lugar) nem o valor');
  r = await gira.pedir('GET', '/localizacao-historico');
  assert.deepStrictEqual([r.st, r.corpo.linhas.every((x) => !x.empresa), r.corpo.linhas.length > 0, r.corpo.vizinha.erro], [200, true, true, 'o WMS da GOOD não está no ar']);
  r = await gira.pedir('GET', '/localizacao-desfazer');
  assert.deepStrictEqual([r.st, r.corpo.ultimo.sku, r.corpo.vizinha.erro, r.corpo.lista[0].sku, r.corpo.lista.every((x) => !x.empresa && !/^GOOD/.test(x.sku))], [200, 'GIRA-3', 'o WMS da GOOD não está no ar', 'GIRA-3', true], 'a vizinha fora: a lista só com os daqui');
  { const antes = JSON.stringify(gira.contado());
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'GOOD-9', qtd: 8, empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.erro, r.corpo.empresa, JSON.stringify(gira.contado())], [503, false, 'o WMS da GOOD não está no ar', 'good', antes], 'não grava na contagem daqui no lugar da dela'); }
  /* a peça da vizinha estoura: vira erro dito, não derruba a posição */
  V.registrar('good', 'local', { atender: async () => { throw new Error('disco cheio'); } });
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual([r.st, r.corpo.itens.map((x) => x.sku), r.corpo.vizinha.erro], [200, ['GIRA-1'], 'disco cheio']);
  r = await gira.pedir('POST', '/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'GOOD-9', qtd: 1, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.erro], [500, false, 'disco cheio']);
  /* a vizinha responde erro na leitura (o arquivo dela ilegível): o daqui continua, com o aviso */
  V.registrar('good', 'local', { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'não consegui ler a contagem do galpão' } }) });
  r = await gira.pedir('GET', '/localizacao-tudo');
  assert.deepStrictEqual([r.st, r.corpo.produtos.length, r.corpo.vizinha.erro, r.corpo.produtos.some((p) => 'kg' in p), r.corpo.pesos_erro], [200, 3, 'não consegui ler a contagem do galpão', false, 'sem o estoque contado da GOOD, o peso não se sabe']);
  /* e o contrário: a contagem DAQUI ilegível continua sendo erro (não vira "só o da vizinha") */
  V.registrar('good', 'local', { atender: good.h.atender });
  { const arq = path.join(gira.dir, 'galpao-estoque.json'), bom = fs.readFileSync(arq);
    fs.writeFileSync(arq, '{quebrado');
    try {
      r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
      assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.itens], [500, false, undefined]);
      r = await gira.pedir('GET', '/localizacao-tudo');
      assert.deepStrictEqual([r.st, r.corpo.ok], [500, false]);
    } finally { fs.writeFileSync(arq, bom); } }

  /* HISTÓRICO COMPRIDO (Codex #1073): cada contagem entrega no máximo 1000 linhas por pedido — a junta lê em PÁGINAS até
     dar a página pedida; nada fica inalcançável. A vizinha aqui tem 1100 linhas (mais novas que as da Girassol) */
  { const H = require('../lib/galpao-historico');
    const grandes = Array.from({ length: 1100 }, (_, i) => ({ id: 'g' + i, tipo: 'contagem', quando: new Date(Date.parse('2027-01-01T00:00:00Z') - i * 1000).toISOString(), quem: 'ana', sku: 'G-' + i, celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 1 }] }));
    const pedidos = []; let quebraNa = 0;
    V.registrar('good', 'local', { atender: async (quem, rota, method, params) => {
      const pular = Number(params.pular), limite = Number(params.limite); pedidos.push([pular, limite]);
      if (quebraNa && pedidos.length === quebraNa) return { st: 500, corpo: { ok: false, erro: 'caiu no meio' } };
      const corte = Math.min(limite, H.LIMITE_MAX);
      return { st: 200, corpo: { ok: true, linhas: grandes.slice(pular, pular + corte).map((l) => Object.assign({}, l)), mais: grandes.length > pular + corte, inteiro: true } }; } });
    const daqui = (await gira.pedir('GET', '/localizacao-historico?limite=100&empresa=girassol')).corpo.linhas.length;
    assert.ok(daqui >= 3 && daqui < 50);
    r = await gira.pedir('GET', '/localizacao-historico?limite=100&pular=900');
    assert.deepStrictEqual([r.corpo.linhas.length, r.corpo.linhas[0].id, r.corpo.linhas[99].id, r.corpo.mais, r.corpo.linhas[0].empresa], [100, 'g900', 'g999', true, 'good'], 'a página 900-999: tem mais');
    pedidos.length = 0; r = await gira.pedir('GET', '/localizacao-historico?limite=100&pular=1000');
    assert.deepStrictEqual([r.corpo.linhas.length, r.corpo.linhas[0].id, r.corpo.linhas[99].id, r.corpo.mais, pedidos], [100, 'g1000', 'g1099', true, [[0, 1000], [1000, 101]]], 'passou das 1000: a 2ª página da vizinha é lida (e ainda faltam as da Girassol)');
    r = await gira.pedir('GET', '/localizacao-historico?limite=100&pular=1100');
    assert.deepStrictEqual([r.corpo.linhas.length, r.corpo.linhas.every((l) => !l.empresa), r.corpo.mais], [daqui, true, false], 'depois das 1100 da vizinha vêm as da Girassol, e acaba');
    /* a vizinha cai no meio da leitura: NADA dela entra (metade, sem dizer, seria histórico faltando calado) — e a resposta diz */
    pedidos.length = 0; quebraNa = 2; r = await gira.pedir('GET', '/localizacao-historico?limite=1000'); quebraNa = 0;
    assert.deepStrictEqual([r.st, r.corpo.linhas.some((l) => l.empresa), r.corpo.vizinha.erro], [200, false, 'caiu no meio']);
    /* o teto do pedido continua valendo (limite gigante não vira leitura sem fim) e a resposta de uma página não estoura */
    pedidos.length = 0; r = await gira.pedir('GET', '/localizacao-historico?limite=999999');
    assert.deepStrictEqual([r.corpo.linhas.length, r.corpo.mais, pedidos], [H.LIMITE_MAX, true, [[0, 1000], [1000, 1]]]);
    /* vizinha que diz "tem mais" mas não manda nada: a leitura para (não gira pra sempre) */
    V.registrar('good', 'local', { atender: async () => { pedidos.push('x'); return { st: 200, corpo: { ok: true, linhas: [], mais: true, inteiro: true } }; } });
    pedidos.length = 0; r = await gira.pedir('GET', '/localizacao-historico?limite=10');
    assert.deepStrictEqual([r.st, pedidos.length, r.corpo.linhas.length > 0], [200, 1, true]);
    V.registrar('good', 'local', { atender: good.h.atender }); }

  /* EMPRESA SEM PAR (a AMB, ou empresa nova): tudo como antes — e um pedido com a dona de outra é recusado */
  { const so = empresa('sozinha', { vizinha: undefined });
    r = await so.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'SO-1', qtd: 2 });
    assert.deepStrictEqual([r.st, so.contado()], [200, { 'A-01-01-01|SO-1': 2 }]);
    r = await so.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
    assert.deepStrictEqual([r.corpo.itens.map((x) => x.sku), r.corpo.vizinha], [['SO-1'], undefined], 'sem par: só o dela, sem falar em vizinha');
    r = await so.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'X', qtd: 1, empresa: 'good' });
    assert.deepStrictEqual([r.st, so.contado()['A-01-01-01|X']], [400, undefined]);
    r = await so.pedir('GET', '/localizacao-historico');
    assert.deepStrictEqual([r.st, r.corpo.vizinha, r.corpo.linhas.length], [200, undefined, 1]);
    /* a ficha que estoura ou aponta pra ela mesma: sem par */
    const torta = empresa('torta', { vizinha: () => { throw new Error('x'); } });
    r = await torta.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
    assert.deepStrictEqual([r.st, r.corpo.vizinha], [200, undefined]);
    const eu = empresa('eumesma', { vizinha: () => ({ id: 'eumesma', nome: 'EU', local: { atender: async () => { throw new Error('não era pra chamar'); } } }) });
    r = await eu.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
    assert.deepStrictEqual([r.st, r.corpo.vizinha], [200, undefined]); }

  /* ═══ C — a busca ═══ */
  V._limpar();
  const catalogo = (id, produtos, indice, extra) => {
    const log = [];
    const porId = (i) => produtos.find((x) => String(x.id) === String(i)) || null;
    const blingGet = async (p) => {
      log.push(p);
      let m = /^\/produtos\?codigo=([^&]+)/.exec(p);
      if (m) return { ok: true, data: { data: produtos.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
      m = /^\/produtos\?(gtin|gtinTributario|ean|codigoBarras)=([^&]+)/.exec(p);
      if (m) return { ok: true, data: { data: m[1] === 'gtin' ? produtos.filter((x) => x.soNoFiltro && x.gtin === decodeURIComponent(m[2])).map((x) => ({ id: x.id })) : [] } };
      return { ok: false };
    };
    const salvos = [];
    const h = CAT.criar(Object.assign({
      empresa: id, json, blingGet, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => indice, salvarNoIndiceEan: (p) => salvos.push(p.codigo),
      getPossiveisGtins: (p) => (p.gtin ? [p.gtin] : []), produtoDetalhe: async (i) => porId(i), primeiraImagem: (p) => p.img || '',
      locCache: () => ({}), localizacaoDeProduto: (p) => p.loc || '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
    }, extra || {}));
    const prefixo = require('../lib/checkout/config-empresa').prefixoDe(id);
    const pedir = async (rota) => { const res = {}; await h({ headers: {} }, res, new URL('http://x' + prefixo + rota), 'GET'); return res.corpo; };
    return { pedir, log, salvos };
  };
  const cg = catalogo('girassol',
    [{ id: 1, codigo: 'GIRA-1', nome: 'Lixa da Girassol', gtin: '7890000000011', estoque: { saldoVirtualTotal: 10 } }, { id: 2, codigo: 'IGUAL', nome: 'Produto igual (Girassol)', gtin: '7890000000035' },
     { id: 3, codigo: 'SO-FILTRO-G', nome: 'Só pelo filtro', gtin: '7890000000097', soNoFiltro: true }, { id: 5, codigo: '422', nome: 'Base de Parede Glee', gtin: '7898964351701' }],
    { '7890000000011': { id: 1, sku: 'GIRA-1', nome: 'Lixa da Girassol', img: 'https://g/1.png' }, '7890000000035': { id: 2, sku: 'IGUAL', nome: 'Produto igual (Girassol)' }, 'sku:PARAF-G': { id: 4, sku: 'PARAF-G', nome: 'Parafuso sextavado' },
      '7898964351701': { id: 5, sku: '422', nome: 'Base de Parede Glee', ean: '7898964351701' }, 'sku:SO-IDX': { id: 6, sku: 'SO-IDX', nome: 'Só no índice da Girassol' } });
  const cd = catalogo('good',
    [{ id: 91, codigo: 'GOOD-9', nome: 'Disco da GOOD', gtin: '7890000000028', estoque: { saldoVirtualTotal: 7 }, loc: 'B-02', img: 'https://d/9.png' }, { id: 92, codigo: 'IGUAL', nome: 'Produto igual (GOOD)', gtin: '7890000000042' },
     { id: 93, codigo: 'SO-FILTRO-D', nome: 'Só pelo filtro da GOOD', gtin: '7890000000080', soNoFiltro: true }, { id: 96, codigo: 'SO-IDX', nome: 'Só no Bling da GOOD' },
     { id: 97, codigo: 'PAI-D', nome: 'Luminária da GOOD', formato: 'V', variacoes: [{ id: 98, codigo: '' }] }, { id: 98, codigo: 'PAI-DA', nome: 'Luminária da GOOD Cor: Âmbar', gtin: '7890000000127' },   /* (10/12, v139: um pai de grade e o filho) */
     { id: 99, codigo: 'KIT-D', nome: 'Kit da GOOD', formato: 'E', estrutura: { componentes: [{ produto: { id: 98 }, quantidade: 3 }] } }],   /* (v141: um kit) */
    { '7890000000028': { id: 91, sku: 'GOOD-9', nome: 'Disco da GOOD', img: 'https://d/9.png' }, '7890000000042': { id: 92, sku: 'IGUAL', nome: 'Produto igual (GOOD)' }, 'sku:PARAF-D': { id: 94, sku: 'PARAF-D', nome: 'Parafuso phillips' }, '7898964351701': { id: 95, sku: '801-B', nome: 'Base de Parede Gimpo', ean: '7898964351701' }, 'sku:KIT-D': { id: 95, sku: 'KIT-D', nome: 'Kit de parafuso', kit: true } });
  const zera = () => { cg.log.length = 0; cd.log.length = 0; };
  assert.ok(V.de('girassol').catalogo && V.de('good').catalogo, 'os dois catálogos se apresentaram');

  /* SKU desta empresa: é o dela, sem carimbo — e a vizinha nem é perguntada */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=GIRA-1');
  assert.deepStrictEqual([r.ok, r.produto.sku, r.produto.estoque, r.produto.empresa, cd.log.length], [true, 'GIRA-1', 10, undefined, 0]);
  /* SKU que só existe na vizinha: vem dela, com o nome dela, o estoque e a localização do Bling DELA */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=GOOD-9');
  assert.deepStrictEqual([r.ok, r.produto, cd.salvos.includes('GOOD-9'), cg.salvos.includes('GOOD-9')],
    [true, { id: 91, sku: 'GOOD-9', nome: 'Disco da GOOD', ean: '7890000000028', estoque: 7, localizacao: 'B-02', img: 'https://d/9.png', empresa: 'good', empresa_nome: 'GOOD' }, true, false]);
  assert.ok(cg.log.every((p) => /^\/produtos\?codigo=/.test(p)), 'achou na vizinha sem varrer o Bling desta empresa: ' + cg.log.join(' '));
  /* o mesmo SKU nas duas: quem está logado na Girassol recebe o da Girassol; na GOOD, o da GOOD */
  /* 05/12 — O CÓDIGO NAS DUAS (o dono: "perguntar se é da good ou girassol é simples e ao mesmo tempo genial forma de
     resolver"): a resposta traz as DUAS (`ambas`: a daqui sem carimbo, a da vizinha com o nome dela) e a tela pergunta — a
     conferência é só no índice da outra (nenhuma chamada ao Bling dela). Antes: quem estava logado levava a daqui calado */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=IGUAL');
  assert.deepStrictEqual([r.produto.nome, r.produto.empresa, r.ambas.map((x) => [x.sku, x.nome, x.empresa, x.empresa_nome]), cd.log],
    ['Produto igual (Girassol)', undefined, [['IGUAL', 'Produto igual (Girassol)', undefined, undefined], ['IGUAL', 'Produto igual (GOOD)', 'good', 'GOOD']], []], 'o SKU nas duas');
  r = await cd.pedir('/buscar-produto?vizinha=1&q=igual');
  assert.deepStrictEqual(r.ambas.map((x) => [x.nome, x.empresa]), [['Produto igual (GOOD)', undefined], ['Produto igual (Girassol)', 'girassol']], 'da GOOD, o espelho (e sem diferença de maiúscula)');
  /* o EAN nas duas, com SKU diferente (o caso do dono: o 422 da Girassol e o 801-B da GOOD) */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=7898964351701');
  assert.deepStrictEqual([r.ambas.map((x) => [x.sku, x.empresa]), r.ambas[1].ean, cd.log], [[['422', undefined], ['801-B', 'good']], '7898964351701', []], 'o EAN nas duas');
  /* achou só na vizinha pelo Bling, e o índice DAQUI também tem o código: as duas */
  r = await cg.pedir('/buscar-produto?vizinha=1&q=SO-IDX');
  assert.deepStrictEqual(r.ambas.map((x) => [x.sku, x.nome, x.empresa]), [['SO-IDX', 'Só no índice da Girassol', undefined], ['SO-IDX', 'Só no Bling da GOOD', 'good']]);
  /* escolhida a daqui (`empresa=<esta>`): só ela, sem perguntar de novo — e a vizinha nem é procurada */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=IGUAL');
  assert.deepStrictEqual([r.produto.nome, r.produto.empresa, r.ambas, cd.log], ['Produto igual (Girassol)', undefined, undefined, []]);
  r = await cg.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=GOOD-9');
  assert.deepStrictEqual([r.ok, /nada encontrado/.test(r.erro)], [false, true], 'escolhida a daqui: o que é só da vizinha não vem');
  /* o código de um lado só: como sempre, sem `ambas` */
  r = await cg.pedir('/buscar-produto?vizinha=1&q=GIRA-1'); assert.strictEqual(r.ambas, undefined);
  r = await cg.pedir('/buscar-produto?vizinha=1&q=GOOD-9'); assert.strictEqual(r.ambas, undefined);
  /* da GOOD pra Girassol é o espelho */
  r = await cd.pedir('/buscar-produto?vizinha=1&q=GIRA-1'); assert.deepStrictEqual([r.produto.sku, r.produto.empresa, r.produto.empresa_nome], ['GIRA-1', 'girassol', 'Girassol']);
  /* 10/12 (WMS v139) — o PRODUTO PAI que é da vizinha: marcado, com o nome dela, e os filhos da grade lidos no Bling DELA (a tela
     carimba a dona do pai em cada filho — lib/checkout/painel/inventario-galpao › gradeDoPai) */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=PAI-D');
  assert.deepStrictEqual([r.produto.sku, r.produto.pai, r.produto.empresa, r.produto.grade.map((g) => [g.sku, g.ean])], ['PAI-D', true, 'good', [['PAI-DA', '7890000000127']]], 'o pai da vizinha com a grade dela: ' + JSON.stringify(r.produto));
  /* (v141) o KIT da vizinha: marcado, com os produtos dele lidos no Bling DELA e quantos vão no kit */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=KIT-D');
  assert.deepStrictEqual([r.produto.sku, r.produto.kit, r.produto.empresa, r.produto.grade.map((g) => [g.sku, g.qtd_no_kit])], ['KIT-D', true, 'good', [['PAI-DA', 3]]], 'o kit da vizinha com os produtos dela: ' + JSON.stringify(r.produto));
  /* EAN da vizinha (bipado): acha pelo índice DELA antes dos filtros de EAN do Bling desta empresa (lentos, na cota dela) */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=7890000000028');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, cg.log, cd.log], ['GOOD-9', 'good', [], []], 'nenhuma chamada ao Bling de nenhuma das duas');
  /* EAN desta empresa: o dela, direto */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=7890000000011');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, cd.log.length], ['GIRA-1', undefined, 0]);
  /* o que só o caminho caro acha: primeiro o desta empresa, depois o da vizinha — nessa ordem (barato aqui → barato lá → caro aqui → caro lá) */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=7890000000097');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa, cd.log.length], ['SO-FILTRO-G', undefined, 0], 'achou aqui no caro: a vizinha não gasta o caro dela');
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=7890000000080');
  assert.deepStrictEqual([r.produto.sku, r.produto.empresa], ['SO-FILTRO-D', 'good']);
  assert.ok(cg.log.some((p) => /codigoBarras=/.test(p)) && cd.log.some((p) => /gtin=/.test(p)), 'esgotou o caro daqui antes de usar o caro da vizinha');
  /* não existe em nenhuma: "nada encontrado", depois de procurar nas duas */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&q=NAO-EXISTE');
  assert.deepStrictEqual([r.ok, /nada encontrado/.test(r.erro), cg.log, cd.log.length], [false, true, ['/produtos?codigo=NAO-EXISTE&limite=100', '/produtos?codigo=nao-existe&limite=100'], 2], 'cada empresa procura uma vez só (o caminho caro não repete o barato)');
  /* A TELA JÁ SABE A DONA (a etiqueta de uma linha da vizinha — Codex #1073): `empresa=<a vizinha>` procura SÓ nela, mesmo
     com o SKU existindo aqui (o EAN é outro); o que ela não tem é "nada encontrado na GOOD"; a própria empresa segue o normal */
  zera(); r = await cg.pedir('/buscar-produto?vizinha=1&empresa=good&q=IGUAL');
  assert.deepStrictEqual([r.produto.nome, r.produto.ean, r.produto.empresa, cg.log.length], ['Produto igual (GOOD)', '7890000000042', 'good', 0], 'nem pergunta ao Bling desta empresa');
  r = await cg.pedir('/buscar-produto?vizinha=1&empresa=good&q=GIRA-1'); assert.deepStrictEqual([r.ok, r.erro], [false, 'nada encontrado p/ "GIRA-1" na GOOD']);
  r = await cg.pedir('/buscar-produto?vizinha=1&empresa=girassol&q=IGUAL'); assert.deepStrictEqual([r.produto.nome, r.produto.empresa], ['Produto igual (Girassol)', undefined]);
  r = await cg.pedir('/buscar-produto?empresa=good&q=IGUAL'); assert.deepStrictEqual([r.produto.nome, r.produto.empresa], ['Produto igual (Girassol)', undefined], 'sem vizinha=1 o parâmetro não faz nada');
  /* a vizinha estoura: vale o desta empresa (e o que não é daqui, "nada encontrado") */
  { const real = V.de('girassol').catalogo;
    V.registrar('good', 'catalogo', { buscar: async () => { throw new Error('x'); }, porNome: () => { throw new Error('x'); } });
    r = await cg.pedir('/buscar-produto?vizinha=1&q=GOOD-9'); assert.strictEqual(r.ok, false);
    r = await cg.pedir('/buscar-produto?vizinha=1&q=GIRA-1'); assert.strictEqual(r.produto.sku, 'GIRA-1');
    r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=parafuso'); assert.deepStrictEqual(r.itens.map((x) => x.sku), ['PARAF-G']);
    V.registrar('good', 'catalogo', real); }

  /* SEM o parâmetro nada muda: o painel, a contagem e as Devoluções só enxergam a empresa — as MESMAS chamadas de sempre */
  zera(); r = await cg.pedir('/buscar-produto?q=GOOD-9');
  assert.deepStrictEqual([r.ok, cd.log.length, cg.log], [false, 0, ['/produtos?codigo=GOOD-9&limite=100', '/produtos?codigo=good-9&limite=100']]);
  zera(); r = await cg.pedir('/buscar-produto?q=7890000000028');
  assert.deepStrictEqual([r.ok, cd.log.length, cg.log.length, cg.log[0]], [false, 0, 6, '/produtos?gtins[]=7890000000028&limite=5'], '5 filtros (04/12: o gtins[] da API v3 primeiro) + o código que é o número');
  zera(); r = await cg.pedir('/buscar-produto?q=7890000000011');
  assert.deepStrictEqual([r.produto, cg.log], [{ id: 1, sku: 'GIRA-1', nome: 'Lixa da Girassol', ean: '7890000000011', estoque: 10, localizacao: '', img: '' }, []]);
  /* `so_indice=1` (o bipe das Devoluções) nunca vai à vizinha, mesmo com o parâmetro */
  zera(); r = await cg.pedir('/buscar-produto?so_indice=1&vizinha=1&q=7890000000028');
  assert.deepStrictEqual([r.ok, /\(so indice\)/.test(r.erro), cd.log.length, cg.log.length], [false, true, 0, 0]);
  zera(); r = await cg.pedir('/buscar-produto?vizinha=sim&q=GOOD-9'); assert.strictEqual(r.ok, false, 'só vizinha=1 liga');

  /* POR NOME: as duas, em ordem, o da vizinha com o nome dela; kit fora; (v125) o mesmo SKU nas duas = OS DOIS CANDIDATOS, cada
     um com a sua dona (como o `ambas` do bipe: a pessoa toca na de quem é a peça) */
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=parafuso');
  assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.nome, x.empresa, x.empresa_nome]), [['PARAF-D', 'Parafuso phillips', 'good', 'GOOD'], ['PARAF-G', 'Parafuso sextavado', undefined, undefined]]);
  assert.deepStrictEqual([r.total, r.tem_mais], [2, false]);
  const doisIguais = [['IGUAL', 'Produto igual (Girassol)', undefined, 2, '7890000000035'], ['IGUAL', 'Produto igual (GOOD)', 'good', 92, '7890000000042']];
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=produto igual');
  assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.nome, x.empresa, x.id, x.ean]), doisIguais, 'o SKU nas duas: os dois');
  /* …e isso NÃO depende do texto buscado (Codex #1073 — a mesma peça não vira de uma dona numa busca e de outra noutra): o nome que
     só casa com o da GOOD traz os dois (antes, nada — a revisão de 08/12: "inclusive ao procurar um nome exclusivo dela") */
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=(good)'); assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.nome, x.empresa, x.id, x.ean]), doisIguais, 'o nome só da GOOD: os dois');
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=(girassol)'); assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.nome, x.empresa, x.id, x.ean]), doisIguais, 'o nome só da Girassol: os dois');
  r = await cd.pedir('/buscar-produto-nome?vizinha=1&q=(girassol)');
  assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.nome, x.empresa, x.empresa_nome]), [['IGUAL', 'Produto igual (Girassol)', 'girassol', 'Girassol'], ['IGUAL', 'Produto igual (GOOD)', undefined, undefined]], 'da GOOD: o da Girassol com o nome dela');
  /* (Codex #1193) o par que veio só pelo SKU vem marcado (`contraparte`): a tela mostra junto de quem casou, sem tirar o lugar dele */
  { const marca = async (q) => (await cg.pedir('/buscar-produto-nome?vizinha=1&q=' + encodeURIComponent(q))).itens.map((x) => [x.nome, x.contraparte === true]);
    assert.deepStrictEqual(await marca('produto igual'), [['Produto igual (Girassol)', false], ['Produto igual (GOOD)', false]], 'os dois casaram: nenhum é par');
    assert.deepStrictEqual(await marca('(good)'), [['Produto igual (Girassol)', true], ['Produto igual (GOOD)', false]], 'o daqui veio pelo SKU');
    assert.deepStrictEqual(await marca('(girassol)'), [['Produto igual (Girassol)', false], ['Produto igual (GOOD)', true]], 'o da vizinha veio pelo SKU'); }
  /* (Codex #1193) o par se acha por um mapa por SKU, uma vez por busca — não varrendo o índice inteiro a cada resultado (com 5 mil
     produtos em cada empresa e um nome comum, a busca levava ~11 s e segurava o servidor) */
  { const ig = V.de('girassol').catalogo.indice(), id2 = V.de('good').catalogo.indice(), N = 5000, k = (i) => 'sku:PERF-' + i;
    for (let i = 0; i < N; i++) { ig[k(i)] = { id: 10000 + i, sku: 'PERF-' + i, nome: 'Perfil comum ' + i }; id2[k(i)] = { id: 20000 + i, sku: 'PERF-' + i, nome: 'Outro nome ' + i }; }
    try {
      for (const q of ['perfil comum', 'outro nome']) {   /* (os dois sentidos: o que casou numa e o par na outra, e o contrário) */
        const t0 = Date.now(); r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=' + encodeURIComponent(q) + '&limite=20'); const levou = Date.now() - t0;
        assert.deepStrictEqual([r.total, r.itens.length], [2 * N, 20], q + ': os 5 mil que casaram e o par de cada um');
        assert.ok(levou < 2000, q + ': a busca com 5 mil de cada lado tem que ser rápida — levou ' + levou + ' ms');
      }
    } finally { for (let i = 0; i < N; i++) { delete ig[k(i)]; delete id2[k(i)]; } } }
  /* o mesmo NOME e SKU nas duas (as duas cadastraram igual), em partes: a dona desempata (a desta empresa antes) — o cursor da dona
     não pula nem repete o segundo; e o kit da outra com o mesmo SKU não entra (como na busca por nome) */
  { const idxGira = V.de('good').catalogo.indice(), idxGood = V.de('girassol').catalogo.indice();
    idxGira['sku:MESMO'] = { id: 7, sku: 'MESMO', nome: 'Peça mesma' }; idxGood['sku:MESMO'] = { id: 97, sku: 'MESMO', nome: 'Peça mesma' };
    try {
      r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=peca mesma&limite=1');
      assert.deepStrictEqual([r.itens.map((x) => [x.id, x.empresa]), r.tem_mais, r.proximo_apos_empresa], [[[7, undefined]], true, '']);
      r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=peca mesma&limite=1&apos_nome=' + encodeURIComponent(r.proximo_apos_nome) + '&apos_sku=' + encodeURIComponent(r.proximo_apos_sku) + '&apos_empresa=' + encodeURIComponent(r.proximo_apos_empresa));
      assert.deepStrictEqual([r.itens.map((x) => [x.id, x.empresa]), r.tem_mais, r.proximo_apos_empresa], [[[97, 'good']], false, 'good']);
      idxGira['sku:KIT-D'] = { id: 8, sku: 'KIT-D', nome: 'Kit de parafuso (avulso na Girassol)' };
      r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=avulso na girassol');
      assert.deepStrictEqual(r.itens.map((x) => [x.id, x.empresa]), [[8, undefined]], 'o mesmo SKU que é kit na GOOD: só o daqui');
    } finally { delete idxGira['sku:MESMO']; delete idxGood['sku:MESMO']; delete idxGira['sku:KIT-D']; } }
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=disco');
  assert.deepStrictEqual(r.itens, [{ sku: 'GOOD-9', nome: 'Disco da GOOD', id: 91, ean: '7890000000028', img: 'https://d/9.png', empresa: 'good', empresa_nome: 'GOOD' }]);
  /* em partes (o cursor) continua valendo na lista junta */
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=parafuso&limite=1');
  assert.deepStrictEqual([r.itens.map((x) => x.sku), r.tem_mais, r.total], [['PARAF-D'], true, 2]);
  r = await cg.pedir('/buscar-produto-nome?vizinha=1&q=parafuso&limite=1&apos_nome=' + encodeURIComponent(r.proximo_apos_nome) + '&apos_sku=' + encodeURIComponent(r.proximo_apos_sku));
  assert.deepStrictEqual([r.itens.map((x) => x.sku), r.tem_mais], [['PARAF-G'], false]);
  /* sem o parâmetro: só a empresa */
  r = await cg.pedir('/buscar-produto-nome?q=parafuso'); assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.empresa]), [['PARAF-G', undefined]]);
  r = await cg.pedir('/buscar-produto-nome?q=disco'); assert.deepStrictEqual(r.itens, []);
  /* empresa sem par (a AMB): o parâmetro não faz nada */
  { const ca = catalogo('ambtotal', [{ id: 7, codigo: 'AMB-1', nome: 'Disco da AMB' }], { 'sku:AMB-1': { id: 7, sku: 'AMB-1', nome: 'Disco da AMB' } });
    r = await ca.pedir('/buscar-produto?vizinha=1&q=GOOD-9'); assert.strictEqual(r.ok, false);
    r = await ca.pedir('/buscar-produto-nome?vizinha=1&q=disco'); assert.deepStrictEqual(r.itens.map((x) => x.sku), ['AMB-1']); }
  /* quem monta só com o prefixo (sem dizer a empresa) é reconhecido pelo prefixo dela */
  V._limpar();
  CAT.criar({ prefixo: '/good-checkout-offline', json, blingGet: async () => ({ ok: false }), ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {}, getPossiveisGtins: () => [], produtoDetalhe: async () => null,
    primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}) });
  assert.ok(V.de('girassol').catalogo && !V.de('good').catalogo, 'o catálogo da GOOD se apresentou pelo prefixo');
  V._limpar();

  /* ═══ D — a montagem e a tela ═══ */
  const op = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(op.includes("empresaId: cfg.id, vizinha: () => require('./galpao-vizinha').de(cfg.id, opts),") &&
    op.includes("if (!_galpaoDesligado) require('./galpao-vizinha').registrar(cfg.id, 'local', { atender: _rotasGalpaoLocal.atender, contadoNoPredio: _rotasGalpaoLocal.contadoNoPredio, juntarPosicoes: _rotasGalpaoLocal.juntarPosicoes, caixasAgora: _rotasGalpaoLocal.caixasAgora, lancamentosDesde: _rotasGalpaoLocal.lancamentosDesde, trocasDaNoite: _rotasGalpaoLocal.trocasDaNoite, resultadoDaNoite: _rotasGalpaoLocal.resultadoDaNoite, resultadoGuardado: _rotasGalpaoLocal.resultadoGuardado, conferirPesoGuardar: _rotasGalpaoLocal.conferirPesoGuardar });"), 'rotas-operacao entrega a vizinha à localização e apresenta a peça desta empresa (13/12: e os lançamentos dela de uma data pra cá, pros 📊 Relatórios; 19/12: e a lista das 🔁 trocas e o 📈 resultado da madrugada)');
  for (const [arq, id] of [['girassol-backup-offline/gbo-app.js', 'girassol'], ['good-checkout-offline/index.js', 'good']]) {
    assert.ok(new RegExp("rotas-catalogo'\\)\\.criar\\(\\{\\s*empresa: '" + id + "'").test(fs.readFileSync(path.join(raiz, arq), 'utf8')), arq + ': o catálogo diz de que empresa é');
  }
  const HTML = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  /* a busca do WMS pede as duas empresas — em todo lugar que busca por SKU/EAN e no por nome (07/12, v120: a etiqueta só pelo
     SKU e com o detalhe de agora; a segunda pergunta ao Bling, a do código que não conferiu, também com o de agora) */
  assert.deepStrictEqual([HTML.split("api('/buscar-produto?").length - 1, HTML.split("api('/buscar-produto?vizinha=1&").length - 1, HTML.split("api('/buscar-produto?vizinha=1&q=' + encodeURIComponent(").length - 1,
    HTML.split("api('/buscar-produto?vizinha=1&fresco=1&q=' + encodeURIComponent(").length - 1, HTML.split("api('/buscar-produto?vizinha=1&sku=1&fresco=1&q=' + encodeURIComponent(").length - 1], [5, 5, 2, 2, 1]);
  assert.ok(HTML.includes("api('/buscar-produto-nome?vizinha=1&q=' + encodeURIComponent(q))") && !/api\('\/buscar-produto(-nome)?\?q=/.test(HTML), 'nenhuma busca do WMS ficou só com a empresa');
  /* todo pedido de um produto leva a dona dele (dono(x) devolve { empresa } só quando o produto é da vizinha) */
  assert.ok(HTML.includes("const dono = (x) => (x && x.empresa ? { empresa: x.empresa } : {});") && HTML.includes("const donoUrl = (x) => (x && x.empresa ? '&empresa=' + encodeURIComponent(x.empresa) : '');"));
  /* (04/12 (2): os lançamentos passam pelo apiComPosse — a posição que está com outra pessoa pergunta se tira) */
  /* (07/12, v121: o Contei leva o EAN do Bling de agora na frente — `x.ean_bling ? { produto: … } : {}`) */
  assert.strictEqual((HTML.match(/apiComPosse\('\/localizacao-definir', Object\.assign\((?:x\.ean_bling \? \{ produto: \{ ean_bling: x\.ean_bling \} \} : \{\}, )?\{[^;]*\}(?:, se)?, dono\((?:produto|x)\)\)\)/g) || []).length, 3, 'lançar, contar e deletar');   /* (v155: a Contagem Total leva o 🏷️ sem etiqueta EAN antes da dona) */
  assert.strictEqual((HTML.match(/apiComPosse\('\/localizacao-mover', Object\.assign\(\{[^;]*\}, forma, dono\((?:x|dele)\)\)\)/g) || []).length, 2, 'os dois Mover');   /* (23/12, 6g4: com a `forma` — o que vai da posição com caixas fechadas e soltas) */
  assert.ok(HTML.includes("apiComPosse('/localizacao-desfazer', Object.assign({ id: l.id }, dono(l)))") && HTML.includes("api('/localizacao-bling', Object.assign({ sku }, dono(de)))") &&
    HTML.includes("api('/localizacao-produto?sku=' + encodeURIComponent(p.sku) + donoUrl(p))"), 'desfazer, tentar o Bling de novo e onde está');
  /* (03/12) TODO pedido do onde-está leva a dona — o lançar, o buscar e o que completa o "em pedidos" sozinho: um "includes" só
     passava com um deles sem ela (o mesmo texto aparece em mais de um lugar) */
  assert.strictEqual(HTML.split("'/localizacao-produto?sku=' + encodeURIComponent(p.sku)").length - 1, HTML.split("'/localizacao-produto?sku=' + encodeURIComponent(p.sku) + donoUrl(p)").length - 1, 'todo onde-está com a dona');
  assert.ok(HTML.split("'/localizacao-produto?sku=' + encodeURIComponent(p.sku) + donoUrl(p)").length - 1 >= 3 && !/'\/localizacao-produto\?sku=' \+ (?!encodeURIComponent\(p\.sku\))/.test(HTML), 'os três lugares, e nenhum com outro código');
  assert.ok(!/(?:api|apiComPosse)\('\/localizacao-(definir|mover|bling)', \{/.test(HTML) && !/(?:api|apiComPosse)\('\/localizacao-desfazer', \{ id/.test(HTML), 'nenhum pedido de produto ficou sem a dona');
  /* o "já contado AQUI" e o fechar do ↩️ não confundem o mesmo SKU/id das duas empresas */
  assert.ok(HTML.includes("String(p.sku || '').toUpperCase() && mesmoDono(x, p));") && HTML.includes("const idLanc = (l) => String((l && l.empresa) || '') + '|' + l.id;"));
  /* o selo com o nome da empresa, escapado, em todo lugar que o produto aparece */
  const INV = require('../lib/checkout/painel/inventario-galpao.js');
  assert.deepStrictEqual([INV.selo({ sku: 'A' }), INV.selo(null), INV.selo({ empresa: 'good', empresa_nome: 'GOOD' }), INV.selo({ empresa: 'g"<' })],
    ['', '', '<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span> ', '<span class="selo-emp" data-emp="g&quot;&lt;" title="produto da g&quot;&lt;">g&quot;&lt;</span> ']);
  /* 04/12 — o selo do produto DAQUI (o dono: "e o tagzinho da GIRASSOL … pq no da girassol não aparece?"): com a tela dizendo
     de quem é (galpão dividido), o produto sem dona leva o selo da casa; o da vizinha continua com o dela; a cor é da dona
     (data-emp). Sem a casa (sem vizinha), nada muda */
  { assert.deepStrictEqual(INV.casa({ id: 'girassol', nome: 'Girassol' }), { id: 'girassol', nome: 'Girassol' });
    assert.deepStrictEqual([INV.selo({ sku: 'A' }), INV.selo({ empresa: 'good', empresa_nome: 'GOOD' }), INV.selo(null)],
      ['<span class="selo-emp" data-emp="girassol" title="produto da Girassol">Girassol</span> ', '<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span> ', ''], 'na tela da Girassol: o dela e o da GOOD');
    INV.casa({ id: 'good', nome: 'GOOD' });
    assert.deepStrictEqual([INV.selo({ sku: 'A' }), INV.selo({ empresa: 'girassol', empresa_nome: 'Girassol' })],
      ['<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span> ', '<span class="selo-emp" data-emp="girassol" title="produto da Girassol">Girassol</span> '], 'na tela da GOOD: o mesmo selo em cada produto');
    { const ix = INV.indexar([{ sku: 'GOOD-1', nome: 'Disco', locais: [{ endereco: 'A-01-01-01', qtd: 2 }] }]);
      assert.ok(/<span class="ids"><span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD<\/span> SKU GOOD-1/.test(INV.listaItens(ix, ['A-01-01-01'])), 'a lista do prédio com o selo da casa');
      assert.ok(/<span class="selo-emp" data-emp="good"[^>]*>GOOD<\/span> <span class="id">SKU GOOD-1/.test(INV.historicoHtml([{ id: '1', tipo: 'contagem', quando: 'x', quem: 'joao', sku: 'GOOD-1', nome: 'Disco', celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 2 }] }], {})), 'o histórico também'); }
    assert.strictEqual(INV.casa({ id: 'good' }), null, 'casa sem nome: nenhuma');
    assert.deepStrictEqual([INV.casa(null), INV.selo({ sku: 'A' })], [null, ''], 'sem a casa (sem vizinha): o daqui sem selo, como antes'); }
  /* a cor é da empresa: a Girassol no amarelo dela, as outras no roxo de sempre */
  assert.ok(HTML.includes('  .selo-emp[data-emp="girassol"]{background:var(--girassol);color:#1a1406}\n') && /\.selo-emp\{[^}]*background:#9aa6ff/.test(HTML), 'Girassol amarelo, as outras roxo');
  /* (04/12: na posição e na busca o selo vai embaixo da foto — fotoComSelo; no escolhido, no produto a lançar e na caixa de
     confirmação, na frente do SKU) */
  assert.ok((HTML.match(/' \+ selo\(p\) \+ 'SKU '/g) || []).length >= 3 && HTML.includes("fotoComSelo(x.img, x) + '<div class=\"info\">'") && HTML.includes("fotoComSelo(p.img, b && b.produto ? p : null) + '<div class=\"info\">") &&
    HTML.includes('.selo-emp{display:inline-block;'), 'a posição, a busca, o escolhido, o produto e a caixa de confirmação');
  { const ix = INV.indexar([{ sku: 'GIRA-1', nome: 'Lixa', locais: [{ endereco: 'A-01-01-01', qtd: 5 }] }, { sku: 'GOOD-9', nome: 'Disco', empresa: 'good', empresa_nome: 'GOOD', locais: [{ endereco: 'A-01-01-01', qtd: 3 }] }]);
    assert.deepStrictEqual(ix.porEnd['A-01-01-01'].map((x) => [x.sku, x.empresa, x.empresa_nome]), [['GOOD-9', 'good', 'GOOD'], ['GIRA-1', undefined, undefined]]);
    const lista = INV.listaItens(ix, ['A-01-01-01']), tudo = INV.tudoHtml(ix, '', 50).html;
    assert.ok(/selo-emp[^>]*>GOOD<\/span> SKU GOOD-9/.test(lista) && /<span class="ids">SKU GIRA-1/.test(lista), 'a lista do prédio');
    assert.ok(/selo-emp[^>]*>GOOD<\/span> SKU GOOD-9/.test(tudo) && /<span class="ids">SKU GIRA-1/.test(tudo), 'todo o estoque');
    const hist = INV.historicoHtml([{ id: '1', tipo: 'contagem', quando: 'x', quem: 'joao', sku: 'GOOD-9', nome: 'Disco', empresa: 'good', empresa_nome: 'GOOD', celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 3 }] }], {});
    assert.ok(/selo-emp[^>]*>GOOD<\/span> <span class="id">SKU GOOD-9/.test(hist), 'o histórico'); }
  /* O MESMO SKU NAS DUAS EMPRESAS SÃO DOIS PRODUTOS (Codex #1073): a etiqueta leva a dona; o histórico pega a foto e o EAN
     do produto DA DONA da linha; o prédio conta dois SKUs; e a etiqueta que precisa confirmar o cadastro pergunta à dona */
  { assert.deepStrictEqual([INV.chaveDona({ sku: 'ab-1' }), INV.chaveDona({ sku: 'Ab-1', empresa: 'good' }), INV.chaveDona(null)], ['|AB-1', 'good|AB-1', '|']);
    assert.ok(INV.botaoEtiqueta({ sku: 'A', ean: '1', empresa: 'good' }).includes('data-nome="" data-empresa="good" aria-label=') && !INV.botaoEtiqueta({ sku: 'A', ean: '1' }).includes('data-empresa') &&
      INV.botaoEtiqueta({ sku: 'A', empresa: 'g"<' }).includes('data-empresa="g&quot;&lt;"'), 'o botão da etiqueta leva a dona (escapada); o que é daqui, nada');
    const dois = INV.indexar([{ sku: 'IGUAL', nome: 'Da Girassol', ean: '111', locais: [{ endereco: 'A-01-01-01', qtd: 5 }] }, { sku: 'IGUAL', nome: 'Da GOOD', ean: '222', empresa: 'good', empresa_nome: 'GOOD', locais: [{ endereco: 'A-01-01-01', qtd: 3 }] }]);
    assert.deepStrictEqual([dois.porPredio['A-01'].skus, INV.somar(dois, ['A-01-01-01']).skus, INV.somar(dois, ['A-01-01-01']).unidades], [2, 2, 8], 'dois produtos, não um');
    const doSku = {}; for (const p of dois.produtos) doSku[INV.chaveDona(p)] = p;
    const linha = (emp) => Object.assign({ id: '1', tipo: 'contagem', quando: 'x', quem: 'joao', sku: 'IGUAL', nome: 'x', celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 3 }] }, emp ? { empresa: emp, empresa_nome: 'GOOD' } : {});
    const hh = (emp) => INV.historicoHtml([linha(emp)], { produto: (sku, l) => doSku[INV.chaveDona({ sku, empresa: l && l.empresa })] || null });
    assert.ok(hh('good').includes('· EAN 222') && /data-ean="222" data-nome="x" data-empresa="good"/.test(hh('good')), 'a linha da GOOD: o EAN e a etiqueta da GOOD');
    assert.ok(hh().includes('· EAN 111') && /data-ean="111" data-nome="x" aria-label/.test(hh()), 'a linha da Girassol: os da Girassol');
    assert.ok(HTML.includes("for (const p of ((indice && indice.produtos) || [])) doSku[INV.chaveDona(p)] = p;") && HTML.includes("produto: (sku, l) => doSku[INV.chaveDona({ sku, empresa: l && l.empresa })] || null });"), 'a tela procura por dona + SKU');
    assert.ok(HTML.includes("let p = Object.assign({ sku: bt.dataset.sku, nome: bt.dataset.nome, ean: bt.dataset.ean }, bt.dataset.empresa ? { empresa: bt.dataset.empresa } : {});") &&
      /* (07/12, v120: sempre confirma no Bling da dona — a contagem não serve mais de atalho: o EAN dela pode ter ficado velho) */
      !HTML.includes('const contado = indice') && HTML.includes("p = Object.assign({}, j.produto, typeof j.produto.ean_bling === 'string' ? { ean: j.produto.ean_bling } : {});") &&
      HTML.includes("const j = await api('/buscar-produto?vizinha=1&sku=1&fresco=1&q=' + encodeURIComponent(p.sku) + donoUrl(p));") &&
      HTML.includes("String(j.produto.sku).toUpperCase() !== sku || !mesmoDono(j.produto, p)) throw new Error('O SKU não confere com o cadastro.');"), 'imprimir: a dona do botão vai até o cadastro, e produto de outra dona é recusado'); }
  /* a vizinha fora do ar aparece na tela (posição, estoque todo e histórico) */
  assert.ok(HTML.includes("avisoVizinha(atual.vizinha) + avisoAguardando(") && HTML.includes("vizinha: j.vizinha || null, defeito: j.defeito === true, ocupacao: j.ocupacao || null }; escolhido = null;\n    msg('msgIr', '');") && HTML.includes("itens: j.itens || [], vizinha: j.vizinha || null, defeito: j.endereco ? j.defeito === true : atual.defeito, ocupacao: j.ocupacao || null }; escolhido = null;") &&
    HTML.includes("const semVizinha = !erroTudo && vizinhaTudo && vizinhaTudo.erro;") && HTML.includes("a.hidden = !erroTudo && !semVizinha;") && HTML.includes("(j.vizinha && j.vizinha.erro ? ' · ⚠️ sem os lançamentos da '"));
  /* o saldo do produto da vizinha é o do Bling DELA (o que a busca trouxe), não o desta empresa */
  assert.ok(HTML.includes("if (p.empresa) { el.textContent = p.estoque == null ? '—' : String(p.estoque); return; }") && HTML.includes("const rotuloSaldo = (p) => (p && p.empresa ? 'Bling da ' + esc(p.empresa_nome || p.empresa) : 'Bling agora');"));
  assert.ok(/<li><b>Produto da outra empresa do galpão<\/b>/.test(HTML), 'as instruções ensinam');
  /* no celular o resultado da busca (agora com as duas empresas) cabe: o produto na linha inteira, a 🏷️ embaixo */
  assert.ok(HTML.includes('@media (max-width:600px){ .opcao-produto{flex-wrap:wrap} .opcao-produto>[data-acao="escolher"]{flex:1 1 100%} .opcao-produto>.etq-produto{margin:0 0 6px auto} }'));

  /* 04/12 (2) — A POSSE no produto da vizinha (Codex #1130): a conferência é na tela de quem lança (a pessoa desta empresa)
     e vai junto até a contagem da vizinha — se a pergunta de kit ao Bling DELA esperou e nesse meio outra pessoa pegou a
     posição, o lançamento é recusado na hora de gravar */
  { const Pres = require('../lib/galpao-presenca'); Pres._zerar();
    let soltarKit = null;
    const goodK = empresa('good', { ehKitNoBling: async () => { await new Promise((ok) => { soltarKit = ok; }); return { kit: false, sabido: true }; } });
    V.registrar('good', 'local', { atender: goodK.h.atender });
    await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, { quem: 'joao' });
    await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, { quem: 'maria' });
    const pend = gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'GOOD-NOVO', qtd: 3, empresa: 'good' }, { quem: 'joao' });
    for (let i = 0; i < 20 && !soltarKit; i++) await new Promise((ok) => setImmediate(ok));
    assert.ok(soltarKit, 'o lançamento do joao (produto da GOOD) esperando o Bling da GOOD');
    const m = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'GIRA-1', qtd: 1, tirar: [{ codigo: 'A-01-02-01', quem: 'joao', empresa: 'girassol' }] }, { quem: 'maria' });
    assert.strictEqual(m.st, 200, 'nesse meio, a maria tirou o joao e gravou');
    soltarKit();
    const r = await pend;
    assert.deepStrictEqual([r.st, r.corpo && r.corpo.ocupada], [409, [{ codigo: 'A-01-02-01', quem: 'maria', empresa: 'girassol' }]], 'o do joao, na contagem da GOOD: recusado na hora de gravar');
    assert.ok(!Object.keys(goodK.contado()).some((k) => /GOOD-NOVO/.test(k)), 'e nada foi gravado na GOOD');
    V.registrar('good', 'local', { atender: good.h.atender }); Pres._zerar(); }

  /* 05/12 — O MOVER NÃO SE REPETE também no produto da vizinha: a repetição (a resposta se perdeu) vai pra dona com o MESMO
     envio, e ela reconhece e não move de novo */
  { const antes = good.contado(), deK = Object.keys(antes).find((k) => /\|GOOD-9$/.test(k) && antes[k] >= 1);
    assert.ok(deK, 'tem GOOD-9 contado em algum lugar: ' + JSON.stringify(antes));
    const de = deK.split('|')[0], para = de === 'A-01-01-01' ? 'A-01-02-01' : 'A-01-01-01';
    const corpoMv = { de, para, sku: 'GOOD-9', qtd: 1, empresa: 'good', envio: 'tela-viz-000001' };
    let r = await gira.pedir('POST', '/localizacao-mover', corpoMv);
    const depois = good.contado();
    assert.deepStrictEqual([r.st, r.corpo.repetido, depois[de + '|GOOD-9'] || 0, depois[para + '|GOOD-9'] || 0], [200, undefined, antes[deK] - 1, (antes[para + '|GOOD-9'] || 0) + 1], 'o 1º move na GOOD');
    r = await gira.pedir('POST', '/localizacao-mover', corpoMv);
    assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.empresa, good.contado()], [200, true, 'good', depois], 'a vizinha reconhece a repetição: nada muda'); }

  /* 05/12 — 📦 CAIXA MASTER FECHADA pela rota: `master: true` (só true) chega na contagem — a daqui e a da vizinha */
  { const item = (emp, end, sku) => (readJson(path.join(emp.dir, 'galpao-estoque.json'), { itens: {} }).itens[end] || {})[sku];
    /* 09/12 (passo 5, v138) — 📏 o Sim leva a medida da caixa: sem ela (ou torta), 400 e nada muda — a daqui e a da vizinha */
    const M = { l: '40', a: '30,5', p: 20 };
    const antesM = [readJson(path.join(gira.dir, 'galpao-estoque.json'), {}), readJson(path.join(good.dir, 'galpao-estoque.json'), {})];
    for (const [corpo, quem] of [[{ codigo: 'A-01-01-02', sku: 'MST-1', qtd: 2, master: true }, 'sem a medida'], [{ codigo: 'A-01-01-02', sku: 'MST-1', qtd: 2, master: true, medida: { l: 40, a: 0, p: 20 } }, 'a medida torta'],
      [{ codigo: 'A-01-01-02', sku: 'MST-G', qtd: 4, master: true, empresa: 'good' }, 'a da vizinha sem a medida']]) {
      const x = await gira.pedir('POST', '/localizacao-definir', corpo);
      assert.deepStrictEqual([x.st, x.corpo.falta_medida, x.corpo.erro], [400, true, 'falta a medida da 📦 caixa master: largura × altura × profundidade, em cm'], quem);
    }
    assert.deepStrictEqual([readJson(path.join(gira.dir, 'galpao-estoque.json'), {}), readJson(path.join(good.dir, 'galpao-estoque.json'), {})], antesM, 'nada gravado');
    let r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-1', qtd: 2, master: true, medida: M });
    assert.deepStrictEqual([r.st, r.corpo.item.master, item(gira, 'A-01-01-02', 'MST-1').master, item(gira, 'A-01-01-02', 'MST-1').medida], [200, true, true, { l: 40, a: 30.5, p: 20 }], 'a daqui (com a 📏)');
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-1', qtd: 2, master: 'sim' });
    assert.deepStrictEqual([r.st, 'master' in item(gira, 'A-01-01-02', 'MST-1')], [200, false], 'só true marca; contar de novo sem a marca tira');
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-1', qtd: 2, master: false });
    assert.deepStrictEqual([r.st, item(gira, 'A-01-01-02', 'MST-1').master], [200, false], '(passo 3b) o não respondido chega e fica');
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-G', qtd: 4, master: true, medida: { l: 60, a: 40, p: 40 }, empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.empresa, item(good, 'A-01-01-02', 'MST-G').master, item(good, 'A-01-01-02', 'MST-G').medida], [200, 'good', true, { l: 60, a: 40, p: 40 }], 'a da vizinha, na contagem dela');
    /* 05/12 (passo 3b) — quantas peças em cada caixa: chega na contagem (a daqui e a da vizinha), o que não fecha em caixas é 400, e
       o produto diz a última conhecida */
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-1', qtd: 6, master: true, por_caixa: 3, medida: M });
    assert.deepStrictEqual([r.st, item(gira, 'A-01-01-02', 'MST-1').por_caixa], [200, 3], 'a daqui');
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-1', qtd: 7, master: true, por_caixa: 3, medida: M });
    assert.deepStrictEqual([r.st, /não fecham caixas de 3/.test(r.corpo.erro), item(gira, 'A-01-01-02', 'MST-1').qtd], [400, true, 6], 'não fecha: 400, nada muda');
    r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'MST-G', qtd: 8, master: true, por_caixa: '4', medida: { l: 60, a: 40, p: 40 }, empresa: 'good' });
    assert.deepStrictEqual([r.st, item(good, 'A-01-01-02', 'MST-G').por_caixa], [200, 4], 'a da vizinha');
    const [pg, pv, pn] = await Promise.all([gira.pedir('GET', '/localizacao-produto?sku=MST-1'), gira.pedir('GET', '/localizacao-produto?sku=MST-G&empresa=good'), gira.pedir('GET', '/localizacao-produto?sku=NUNCA-CX')]);
    assert.deepStrictEqual([pg.corpo.por_caixa, pv.corpo.por_caixa, 'por_caixa' in pn.corpo], [3, 4, false], 'a última conhecida, cada uma na sua contagem; sem ela, nada');
    assert.deepStrictEqual([pg.corpo.medida_caixa, pv.corpo.medida_caixa, 'medida_caixa' in pn.corpo, pg.corpo.locais[0].medida], [{ l: 40, a: 30.5, p: 20 }, { l: 60, a: 40, p: 40 }, false, { l: 40, a: 30.5, p: 20 }], '(09/12) a 📏 da caixa: a última conhecida e a da posição'); }

  _fim = true;
  console.log('✓ teste-galpao-vizinha: Girassol ↔ GOOD no mesmo WMS — a busca acha nas duas (SKU, EAN, nome), o produto da vizinha é gravado na contagem DELA com as peças dela, a posição/estoque/histórico/desfazer juntam as duas, vizinha fora do ar é dita, empresa desconhecida é recusada, sem o parâmetro nada muda');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
