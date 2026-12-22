'use strict';
/* scripts/teste-galpao-volume.js — 22/12/2026 — A CAIXA 2 EM DIANTE DO PRODUTO EM MAIS DE UM VOLUME, NO WMS (docs/PRODUTO-VOLUMES.md).
   O dono: "Cada caixa na sua posição" — o EAN = caixa 1; GH1T-parte2 = caixa 2, cada uma com a quantidade dela na posição dela; o
   estoque que vai pro Bling são as caixas 1, e o sistema avisa se as caixas 2 não baterem. Com as peças de produção:
   A. lib/galpao-volume: qual SKU é caixa (só de produto marcado com 2+ volumes NESTA empresa), e de qual produto;
   B. a tela (lib/checkout/painel/inventario-galpao): a busca que devolve o produto com `parte` vira a LINHA da caixa; o aviso da caixa 1;
   C. o 📍 Mapeamento (rotas-galpao-local): contar a caixa 2 na posição dela — sem perguntar de kit ao Bling, sem gravar localização
      no Bling, com a fila de pedidos do PRODUTO; a caixa 1 segue como sempre;
   D. o ✅ Aprovar (rotas-galpao-aprovar): a caixa 2 sai da lista de lançar e vai pra carta dela (bate / não bate com a caixa 1);
      pedida à mão, é recusada — nada vai pro Bling; e o produto com a caixa 1 contada e nenhuma caixa 2: não bate;
   E. a página: usa a busca com as caixas e mostra o aviso.
   Roda com: node scripts/teste-galpao-volume.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-vol-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const VOL = require('../lib/produto-volumes');
const GVOL = require('../lib/galpao-volume');
const INV = require('../lib/checkout/painel/inventario-galpao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-22T12:00:00Z');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

(async () => {
  /* ═══ A — qual SKU é caixa ═══ */
  const dA = path.join(tmp, 'a'); fs.mkdirSync(dA, { recursive: true });
  VOL.marcar(dA, 'GH1T', 2, 'Diego', T0); VOL.marcar(dA, 'TRIO', 3, 'Diego', T0); VOL.marcar(dA, 'UM', 1, 'Diego', T0);
  assert.deepStrictEqual(GVOL.parte(dA, ' gh1t-PARTE2 '), { base: 'GH1T', parte: 2, volumes: 2 }, 'a caixa 2 do GH1T (sem diferença de maiúscula e espaço)');
  assert.deepStrictEqual(GVOL.parte(dA, 'TRIO-parte3'), { base: 'TRIO', parte: 3, volumes: 3 });
  for (const s of ['GH1T', 'GH1T-parte3', 'UM-parte2', 'OUTRO-parte2', 'GH1T-parte1', '', null, undefined]) assert.strictEqual(GVOL.parte(dA, s), null, 'não é caixa de nada: ' + s);
  assert.deepStrictEqual([GVOL.skuDoBling(dA, 'GH1T-parte2'), GVOL.skuDoBling(dA, 'GH1T'), GVOL.skuDoBling(dA, 'OUTRO-parte2')], ['GH1T', 'GH1T', 'OUTRO-parte2'], 'o produto do Bling: o da caixa; o resto, o próprio');
  fs.writeFileSync(VOL.arquivo(dA), '{');
  assert.strictEqual(GVOL.parte(dA, 'GH1T-parte2'), null, 'o registro ilegível: "não sei" não vira caixa de nada');

  /* ═══ B — a tela: a busca vira a linha da caixa ═══ */
  /* (Codex #1452) como a busca de PRODUÇÃO manda: o produto já tem `caixa` — a lista dos códigos de barras da embalagem dele (mesmo vazia) */
  const daBusca = { sku: 'GH1T', nome: 'Guincho', ean: '789', ean_bling: '789', img: 'https://x/i.png', id: 11, caixa: ['17890000000018'], parte: 2, volumes: 2, volumes_bling: 2, codigo_lido: 'gh1t-parte2', empresa: 'good' };
  const cx = INV.caixaDaBusca(daBusca);
  assert.deepStrictEqual(cx, { sku: 'GH1T-parte2', nome: '📦 CAIXA 2/2 · Guincho', ean: '', ean_bling: '', img: 'https://x/i.png', caixa: ['17890000000018'], empresa: 'good', vol: { n: 2, de: 2, base: 'GH1T', nome: 'Guincho' } }, 'a linha da caixa: o código no SKU, sem o EAN e SEM o id do produto (Codex #1452), com a dona');
  /* (Codex #1452) a ETIQUETA: a linha da caixa volta à forma que a peça da etiqueta desenha (o produto com `parte`) — sem dobrar o sufixo */
  assert.deepStrictEqual(INV.paraEtiqueta(cx), { sku: 'GH1T', nome: 'Guincho', ean: '', ean_bling: '', img: 'https://x/i.png', caixa: ['17890000000018'], empresa: 'good', parte: 2, volumes: 2 }, 'a etiqueta da caixa: o produto com parte 2 de 2');
  { const semTotal = INV.paraEtiqueta(INV.caixaDaBusca({ sku: 'X', nome: 'N', parte: 3, volumes: 0 })); assert.deepStrictEqual([semTotal.sku, semTotal.parte, semTotal.volumes], ['X', 3, 3], 'sem saber o total: a parte'); }
  for (const p of [{ sku: 'GH1T', volumes: 2, caixa: [] }, null]) assert.strictEqual(INV.paraEtiqueta(p), p, 'o que não é caixa: a etiqueta de sempre');
  { const vmE = require('vm'), cxE = { console };
    vmE.createContext(cxE); vmE.runInContext(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'etiqueta-produto.js'), 'utf8') + ';this.__zpl = montarZplEtiqueta;', cxE);
    const zCx = cxE.__zpl(INV.paraEtiqueta(cx)), zLinha = cxE.__zpl(cx);
    assert.ok(/\^BY1/.test(zCx) && /GH1T-parte2/.test(zCx) && !/parte2-parte2/.test(zCx) && /VOLUME 2\/2/.test(zCx), 'a peça da etiqueta (de produção) com a forma certa: barras finas, o código GH1T-parte2, "VOLUME 2/2" — ' + String(zCx).slice(0, 160));
    assert.ok(!/\^BY1/.test(String(zLinha)), '(a linha crua sairia com as barras largas — o que o Codex apontou)'); }
  assert.strictEqual(INV.caixaDaBusca(Object.assign({}, daBusca, { caixa: [] })).sku, 'GH1T-parte2', 'Codex #1452: o `caixa: []` da busca de produção não impede a linha da caixa');
  assert.strictEqual(daBusca.sku, 'GH1T', 'o que veio da busca não é mexido');
  assert.strictEqual(INV.caixaDaBusca(cx), cx, 'a linha da caixa não vira caixa de novo');
  for (const p of [{ sku: 'GH1T', volumes: 2 }, { sku: 'X', parte: 1, volumes: 2 }, { parte: 2, volumes: 2 }, null, 'x']) assert.strictEqual(INV.caixaDaBusca(p), p, 'não é a caixa 2+: passa igual');
  const j = INV.caixasNaBusca({ ok: true, produto: daBusca, ambas: [daBusca, { sku: 'GH1T', caixa: [], parte: 2, volumes: 3, empresa: 'girassol' }], mesmo_sku_aqui: 1 });
  assert.deepStrictEqual([j.produto.sku, j.ambas.map((x) => x.sku + '|' + x.nome), j.mesmo_sku_aqui], ['GH1T-parte2', ['GH1T-parte2|📦 CAIXA 2/2 · Guincho', 'GH1T-parte2|📦 CAIXA 2/3 · GH1T'], 1], 'a resposta inteira: o produto e as duas empresas');
  assert.deepStrictEqual([INV.caixasNaBusca(null), INV.caixasNaBusca({ ok: false }).ok], [null, false]);
  assert.strictEqual(INV.avisoCaixaUm({ sku: 'GH1T', volumes: 2, caixa: [] }), '📦 GH1T vem em 2 caixas: aqui conte só a CAIXA 1. A caixa 2 se conta na posição dela, pelo código GH1T-parte2.');
  assert.ok(/As outras se contam.*TRIO-parte2, TRIO-parte3\./.test(INV.avisoCaixaUm({ sku: 'TRIO', volumes: 3 })));
  for (const p of [{ sku: 'UM', volumes: 1 }, { sku: 'X' }, cx, null]) assert.strictEqual(INV.avisoCaixaUm(p), '', 'sem aviso: ' + JSON.stringify(p));

  /* ═══ C — o 📍 Mapeamento ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  const cache = path.join(tmp, 'good-checkout-offline'); fs.mkdirSync(cache, { recursive: true });
  VOL.marcar(cache, 'GH1T', 2, 'Diego', T0);
  fs.writeFileSync(path.join(cache, 'manifest.json'), JSON.stringify({ 7001: { tem_etiqueta: true, numero: 1 } }));
  fs.mkdirSync(path.join(cache, '7001'), { recursive: true });
  fs.writeFileSync(path.join(cache, '7001', 'pedido.json'), JSON.stringify({ id: 7001, numero: 1, itens: [{ sku: 'GH1T', qtd: 3 }] }));
  const kit = [], locBling = [], chamadas = [];
  process.env.TESTE_VOL_DEPOSITO = '55';
  const RL = require('../lib/checkout/rotas-galpao-local');
  const hL = RL.criar({
    prefixo: '/good-checkout-offline', marca: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), readJson, CACHE_DIR: cache,
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'joao' } : null), json: (res, st, obj) => { res.st = st; res.o = obj; },
    agora: () => T0, sleep: async () => {}, PAUSA_MS: 0, sitAguardando: null,
    ehKitNoBling: async (sku) => { kit.push(sku); return { kit: false, sabido: true }; },
    blingGet: async (p) => { chamadas.push(p); return { ok: false, status: 404 }; },
    produtoDetalhe: async () => null,
    salvarLocalizacao: async (sku, loc) => { locBling.push([sku, loc]); return { ok: true, sku, localizacao: loc }; },
    blingEsperaMs: 300, blingPrazoMs: 2000, refEsperaMs: 50, refPrazoMs: 200, envDeposito: 'TESTE_VOL_DEPOSITO', souAdmin: () => true,
  });
  const chamaL = async (method, caminho, corpo) => { const res = { writeHead(st) { this.st = st; }, end() {} }; await hL({ headers: { cookie: 'ok' }, corpo }, res, new URL('http://x/good-checkout-offline' + caminho), method); return res; };
  let r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'GH1T', qtd: 4, produto: { nome: 'Guincho', id: 11 }, master: false });
  assert.deepStrictEqual([r.st, r.o.ok, kit, locBling.length], [200, true, ['GH1T'], 1], 'a caixa 1 (o SKU): como sempre — a pergunta de kit e a localização no Bling');
  r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'GH1T-parte2', qtd: 4, produto: { nome: '📦 CAIXA 2/2 · Guincho', id: 11 }, master: false });
  assert.deepStrictEqual([r.st, r.o.ok, r.o.item.sku, r.o.item.qtd, r.o.item.nome, r.o.item.id], [200, true, 'GH1T-parte2', 4, '📦 CAIXA 2/2 · Guincho', null], 'a caixa 2 contada na posição DELA, como linha própria — SEM o id do produto, mesmo que a tela mande (Codex #1452)');
  assert.deepStrictEqual([kit, locBling.length, r.o.bling], [['GH1T'], 1, { ok: true, mantida: true, caixa: true }], 'a caixa 2: sem pergunta de kit ao Bling e sem gravar localização lá');
  r = await chamaL('GET', '/localizacao-produto?sku=GH1T-parte2');
  assert.deepStrictEqual([r.st, r.o.total, r.o.locais.map((l) => l.endereco), r.o.fila.atendido], [200, 4, ['A-01-02-01'], 3], 'onde está a caixa 2 — e a fila de pedidos é a do PRODUTO (3 do GH1T)');
  r = await chamaL('GET', '/localizacao-produto?sku=GH1T');
  assert.deepStrictEqual([r.o.total, r.o.locais.map((l) => l.endereco), r.o.fila.atendido], [4, ['A-01-01-01'], 3], 'a caixa 1 não soma a caixa 2 (cada uma na sua posição)');
  /* (Codex #1452) o 🗺️ Mapa: a caixa 2 leva o ID do produto, mas NÃO o custo nem o volume dele de novo — o valor parado é o das caixas 1 */
  assert.strictEqual(require('../lib/galpao-catalogo').importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'],
    ['11', 'GH1T', '100,00', '50,00', '20,00', 'Centímetro', '100,00']], { quando: T0 - 1000 }).ok, true);
  r = await chamaL('GET', '/localizacao-tudo');
  const linha = (sku) => r.o.produtos.find((p) => p.sku === sku);
  assert.deepStrictEqual([linha('GH1T').custo, linha('GH1T').m3 > 0, linha('GH1T').do_volume], [100, true, undefined], 'a caixa 1 (o produto): o custo e o volume dele');
  assert.deepStrictEqual([linha('GH1T-parte2').do_volume, linha('GH1T-parte2').custo, linha('GH1T-parte2').m3, linha('GH1T-parte2').total], ['GH1T', null, null, 4], 'a caixa 2: marcada, sem o custo e sem o volume do produto de novo');
  /* (Codex #1452) o ⚖️ peso da madrugada (lib/galpao-pesos, de produção): a caixa 2 fica FORA — o Bling não é perguntado por ela e ela não ganha o peso do produto */
  { const perg = [];
    const GP = require('../lib/galpao-pesos').criar({ CACHE_DIR: cache, dorme: async () => {}, pausaMs: 0, blingGet: async (p) => {
      perg.push(p);
      if (/^\/produtos\/11$/.test(p)) return { ok: true, status: 200, data: { data: { id: 11, codigo: 'GH1T', pesoBruto: 60, pesoLiquido: 55 } } };
      if (/^\/produtos\?/.test(p) && /codigo=GH1T(&|$)/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 11, codigo: 'GH1T' }] } };
      return { ok: true, status: 200, data: { data: [] } }; } });
    await GP.rodar();
    const pz = require('../lib/galpao-pesos').lerArquivo(cache);
    assert.ok(pz.ok && !('GH1T-PARTE2' in pz.skus) && !perg.some((p) => /parte2/i.test(p)), 'o peso da madrugada: nada da caixa 2 (perguntas: ' + JSON.stringify(perg).slice(0, 200) + ')');
    assert.ok(pz.skus.GH1T && pz.skus.GH1T.bruto === 60, 'o do produto (a caixa 1), como sempre: ' + JSON.stringify(pz.skus.GH1T)); }
  { const ind = INV.indexar(r.o.produtos), tab = INV.somarTabela(ind, ['A-01-01-01', 'A-01-02-01']);
    assert.deepStrictEqual([tab.valor, tab.semCusto, tab.semDadoV], [400, 0, 0], 'o valor parado: 4 × R$ 100 (não 800), e a caixa 2 não é "produto sem custo"'); }
  /* o saldo no Bling (o card de lançar) e a referência da contagem sem o id guardado: perguntam pelo PRODUTO, nunca pelo código da caixa */
  chamadas.length = 0;
  await chamaL('GET', '/localizacao-saldo?sku=GH1T-parte2');
  const procurados = chamadas.filter((c) => /^\/produtos\?/.test(c)).map((c) => decodeURIComponent((/codigo=([^&]+)/.exec(c) || [])[1] || ''));
  assert.deepStrictEqual(procurados.map((c) => c.toUpperCase()), ['GH1T'], 'o saldo do card: o Bling é perguntado pelo GH1T, nunca por GH1T-parte2: ' + JSON.stringify(chamadas));
  /* o SKU que TERMINA em -parte2 de verdade (não é de produto marcado): um produto como outro qualquer */
  r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'KIT-parte2', qtd: 1, master: false });
  assert.deepStrictEqual([r.st, kit, locBling.length], [200, ['GH1T', 'KIT-parte2'], 2], 'o SKU que termina em -parte2 de verdade: pergunta de kit e localização, como sempre');
  /* mover a caixa 2 de lugar: como qualquer linha */
  r = await chamaL('POST', '/localizacao-mover', { de: 'A-01-02-01', para: 'A-01-02-02', sku: 'GH1T-parte2', qtd: 1 });
  assert.deepStrictEqual([r.st, r.o.ok, locBling.length], [200, true, 2], 'mover a caixa 2: move, sem tocar a localização do Bling');

  /* ═══ D — o ✅ Aprovar ═══ */
  const RA = require('../lib/checkout/rotas-galpao-aprovar');
  const ENV = 'TESTE_VOL_DEPOSITO'; process.env[ENV] = '55';
  const escritas = [];
  const hA = RA.criar({
    prefixo: '/good-checkout-offline', marca: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), CACHE_DIR: cache, envDeposito: ENV,
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'adm' ? { nome: 'diego' } : null), json: (res, st, obj) => { res.st = st; res.o = obj; },
    ehAdmin: (n) => n === 'diego', lerAdmins: () => ['diego'],
    blingGet: async (p) => {
      if (/^\/estoques\/saldos\/55\?/.test(p)) return { ok: true, status: 200, data: { data: [{ produto: { id: 11 }, saldoFisicoTotal: 4, saldoVirtualTotal: 4, depositos: [{ id: 55, saldoFisico: 4, saldoVirtual: 4 }] }] } };
      return { ok: false, status: 404 };
    },
    blingWrite: async (...a) => { escritas.push(a); return { ok: true, status: 201, data: { data: { id: 1 } } }; }, PAUSA_MS: 0, sleep: async () => {}, agora: () => T0, blingPrazoMs: 2000,
    filaDe: async () => ({ atendido: 0, aguardando: 0, pedidos: 0 }),
  });
  const chamaA = async (method, caminho, corpo) => { const res = { writeHead(st) { this.st = st; }, end() {} }; await hA({ headers: { cookie: 'adm' }, corpo }, res, new URL('http://x/good-checkout-offline' + caminho), method); return res; };
  r = await chamaA('GET', '/galpao-aprovar-lista');
  assert.strictEqual(r.st, 200, JSON.stringify(r.o).slice(0, 200));
  const chaves = (l) => l.map((x) => x.chave).sort();
  assert.deepStrictEqual(chaves(r.o.produtos.concat(r.o.aprovados)), ['GH1T', 'KIT-PARTE2'], 'a lista de lançar no Bling: a caixa 1 (o SKU) e o SKU de verdade — a caixa 2 NÃO');
  assert.deepStrictEqual(r.o.caixas.map((c) => [c.chave, c.base, c.parte, c.volumes, c.total, c.total_base, c.bate, c.locais.map((l) => l.endereco + ':' + l.qtd).join(',')]),
    [['GH1T-PARTE2', 'GH1T', 2, 2, 4, 4, true, 'A-01-02-01:3,A-01-02-02:1']], 'a carta das caixas: a caixa 2 com o contado da caixa 1 ao lado — bate');
  /* a caixa 2 pedida à mão: recusada, nada vai pro Bling */
  r = await chamaA('POST', '/galpao-aprovar-aplicar', { itens: [{ chave: 'GH1T-PARTE2', contado: 4 }] });
  const res0 = (r.o.resultados || r.o.itens || r.o.saida || [])[0];
  assert.ok(res0 && res0.ok === false && /é a caixa 2 do GH1T/.test(res0.erro) && escritas.length === 0, 'a caixa 2 pedida à mão: recusada, nada lançado — ' + JSON.stringify(r.o).slice(0, 300));
  /* as caixas que NÃO batem */
  const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  est.definir({ endereco: 'A-01-02-02', sku: 'GH1T-parte2', qtd: 0, quem: 'joao', agora: T0 + 1000 });
  r = await chamaA('GET', '/galpao-aprovar-lista');
  assert.deepStrictEqual(r.o.caixas.map((c) => [c.chave, c.total, c.total_base, c.bate]), [['GH1T-PARTE2', 3, 4, false]], '3 caixas 2 pra 4 caixas 1: não bate');
  est.definir({ endereco: 'A-01-02-01', sku: 'GH1T-parte2', qtd: 0, quem: 'joao', agora: T0 + 2000 });
  r = await chamaA('GET', '/galpao-aprovar-lista');
  assert.deepStrictEqual(r.o.caixas.map((c) => [c.chave, c.sku, c.total, c.total_base, c.bate, c.locais.length]), [['GH1T-PARTE2', 'GH1T-parte2', 0, 4, false, 0]], 'a caixa 1 contada e NENHUMA caixa 2: aparece, e não bate');

  /* outro produto de 3 caixas, só com a caixa 1 contada: as DUAS que faltam aparecem */
  VOL.marcar(cache, 'TRIO', 3, 'Diego', T0);
  est.definir({ endereco: 'A-01-01-01', sku: 'TRIO', qtd: 2, quem: 'joao', agora: T0 + 3000 });
  r = await chamaA('GET', '/galpao-aprovar-lista');
  assert.deepStrictEqual(r.o.caixas.filter((c) => c.base === 'TRIO').map((c) => [c.chave, c.sku, c.parte, c.volumes, c.total, c.total_base, c.bate]),
    [['TRIO-PARTE2', 'TRIO-parte2', 2, 3, 0, 2, false], ['TRIO-PARTE3', 'TRIO-parte3', 3, 3, 0, 2, false]], 'a caixa 1 contada e as outras nunca: aparecem as que faltam, com o código de cada uma');

  /* a REFERÊNCIA da contagem da caixa sem o id do produto guardado: também pergunta ao Bling pelo PRODUTO */
  VOL.marcar(cache, 'DUO', 2, 'Diego', T0);
  chamadas.length = 0;
  await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'DUO-parte2', qtd: 1, produto: { nome: '📦 CAIXA 2/2 · Duo' }, master: false });
  await new Promise((ok) => setTimeout(ok, 150));
  assert.deepStrictEqual(chamadas.filter((c) => /^\/produtos\?/.test(c)).map((c) => decodeURIComponent((/codigo=([^&]+)/.exec(c) || [])[1] || '').toUpperCase()), ['DUO'], 'a referência da contagem da caixa: o saldo do DUO, nunca de DUO-parte2: ' + JSON.stringify(chamadas));

  /* (Codex #1452) a linha de caixa que GUARDOU o ID do produto por outro caminho (direto no estoque, sem passar pelo ✏️ lançar): quem
     acha produto pelo ID não a lê como o produto — nem o custo e o volume do 🗺️ Mapa, nem o ⚖️ peso da madrugada */
  est.definir({ endereco: 'A-01-01-02', sku: 'TRIO-parte2', qtd: 2, produto: { nome: 'cx', id: 11 }, quem: 'joao', agora: T0 + 9000 });
  r = await chamaL('GET', '/localizacao-tudo');
  { const cxId = r.o.produtos.find((p) => p.sku === 'TRIO-parte2');
    assert.deepStrictEqual([cxId.do_volume, cxId.custo, cxId.m3], ['TRIO', null, null], 'a caixa com o ID do produto guardado: sem o custo e o volume dele (' + JSON.stringify(cxId).slice(0, 160) + ')');
    const perg2 = [];
    const GP2 = require('../lib/galpao-pesos').criar({ CACHE_DIR: cache, dorme: async () => {}, pausaMs: 0, blingGet: async (p) => { perg2.push(p); return /^\/produtos\/11$/.test(p) ? { ok: true, status: 200, data: { data: { id: 11, codigo: 'GH1T', pesoBruto: 60, pesoLiquido: 55 } } } : { ok: true, status: 200, data: { data: [] } }; } });
    fs.rmSync(path.join(cache, require('../lib/galpao-pesos').ARQUIVO), { force: true });
    await GP2.rodar();
    const pz2 = require('../lib/galpao-pesos').lerArquivo(cache);
    assert.ok(pz2.ok && !('TRIO-PARTE2' in pz2.skus) && pz2.skus.GH1T && pz2.skus.GH1T.bruto === 60, 'o peso da madrugada não dá à caixa o peso do produto do ID: ' + JSON.stringify(Object.keys(pz2.skus))); }

  /* ═══ D2 — a 4ª rodada do Codex #1452 ═══ */
  /* a grafia de quem perguntou vai pro Bling (o filtro `codigo` de lá distingue maiúscula de minúscula) */
  assert.deepStrictEqual([GVOL.skuDoBling(cache, 'Gh1t-parte2'), GVOL.skuDoBling(cache, ' gh1t-PARTE2 '), GVOL.skuDoBling(cache, 'Gh1t'), GVOL.parte(cache, 'Gh1t-parte2').base], ['Gh1t', 'gh1t', 'Gh1t', 'GH1T'], 'o SKU do Bling com a grafia de quem perguntou; o `base` (pra comparar) em maiúsculas');
  /* os saldos da POSIÇÃO inteira ("Já está nesta posição"): a caixa 2 pergunta ao Bling pelo produto dela; a chave da resposta é a caixa */
  chamadas.length = 0;
  r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-02-02', sku: 'GH1T-parte2', qtd: 1, produto: { nome: '📦 CAIXA 2/2 · Guincho' }, master: false });
  assert.strictEqual(r.o.ok, true, JSON.stringify(r.o));
  chamadas.length = 0;
  r = await chamaL('GET', '/localizacao-saldos?endereco=A-01-02-02');
  { const perguntados = chamadas.filter((c) => /^\/produtos\?/.test(c)).map((c) => decodeURIComponent((/codigo=([^&]+)/.exec(c) || [])[1] || ''));
    assert.ok(perguntados.length >= 1 && perguntados.every((c) => c === 'GH1T'), 'os saldos da posição: o Bling é perguntado pelo GH1T, nunca por GH1T-parte2: ' + JSON.stringify(chamadas) + JSON.stringify(r.o));
    assert.ok(r.o.saldos && 'GH1T-parte2' in r.o.saldos && !('GH1T' in r.o.saldos), 'a resposta continua com a chave da caixa: ' + JSON.stringify(r.o)); }
  /* a busca por NOME (rotas-catalogo, de produção) diz os volumes — é o que acende o aviso da caixa 1 pra quem escolhe pelo nome */
  { const CAT = require('../lib/checkout/rotas-catalogo');
    const idxC = { 789: { sku: 'GH1T', nome: 'Guincho hidráulico', id: 11 }, 'sku:UM': { sku: 'UM', nome: 'Guincho pequeno', id: 12 } };
    const hC = CAT.criar({ prefixo: '/good-checkout-offline', json: (res, st, obj) => { res.st = st; res.o = obj; }, blingGet: async () => ({ ok: false }), ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => idxC, salvarNoIndiceEan: () => {}, getPossiveisGtins: () => [], produtoDetalhe: async () => null,
      primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), CACHE_DIR: cache });
    const rc = { writeHead() {}, end() {} };
    await hC({ headers: {} }, rc, new URL('http://x/good-checkout-offline/buscar-produto-nome?q=guincho'), 'GET');
    const porSku = {}; for (const it of rc.o.itens) porSku[it.sku] = it;
    assert.deepStrictEqual([rc.st, porSku.GH1T.volumes, 'volumes' in porSku.UM, porSku.GH1T.ean], [200, 2, false, '789'], 'a busca por nome: o GH1T com volumes 2; o de 1 volume sem o campo — ' + JSON.stringify(rc.o.itens));
    assert.ok(/conte só a CAIXA 1/.test(INV.avisoCaixaUm(porSku.GH1T)) && INV.avisoCaixaUm(porSku.UM) === '', 'e o aviso da caixa 1 acende com o que a busca por nome mandou');
    /* com a vizinha: o PAR que vem pelo SKU (a `contraparte`) diz os volumes pelo registro da DONA dele — o daqui pelo daqui, o dela pelo dela */
    const cacheG = path.join(tmp, 'girassol-backup-offline'); fs.mkdirSync(cacheG, { recursive: true });
    VOL.marcar(cacheG, 'DUPLA', 3, 'Diego', T0);
    const idxG = { 111: { sku: 'GH1T', nome: 'Talha da Girassol', id: 21 }, 222: { sku: 'DUPLA', nome: 'Bancada', id: 22 } };
    idxC[333] = { sku: 'DUPLA', nome: 'Guincho duplo', id: 13 };
    CAT.criar({ prefixo: '/girassol-backup-offline', json: () => {}, blingGet: async () => ({ ok: false }), ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => idxG, salvarNoIndiceEan: () => {}, getPossiveisGtins: () => [], produtoDetalhe: async () => null,
      primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), CACHE_DIR: cacheG });
    const nome = async (q) => { const rr = { writeHead() {}, end() {} }; await hC({ headers: {} }, rr, new URL('http://x/good-checkout-offline/buscar-produto-nome?vizinha=1&q=' + q), 'GET'); return rr.o.itens.map((it) => [it.sku, it.empresa || 'good', it.contraparte === true, it.volumes]); };
    assert.deepStrictEqual((await nome('talha')).sort(), [['GH1T', 'girassol', false, undefined], ['GH1T', 'good', true, 2]].sort(), 'o nome só dela: o par DAQUI vem com os 2 volumes daqui (lá o GH1T não é marcado)');
    assert.deepStrictEqual((await nome('duplo')).sort(), [['DUPLA', 'girassol', true, 3], ['DUPLA', 'good', false, undefined]].sort(), 'o nome só daqui: o par DELA vem com os 3 volumes dela (aqui a DUPLA não é marcada)');
    require('../lib/checkout/galpao-vizinha')._limpar(); }
  /* a etiqueta pelo CELULAR: o volume 2 leva o código dele nas barras (nunca o EAN do produto), com as barras de produção */
  { const etC = INV.etiquetaCelular(INV.paraEtiqueta(Object.assign({}, cx, { ean: '789' })));
    assert.deepStrictEqual(etC, { dados: 'GH1T-parte2', titulo: 'VOLUME 2/2 · Guincho', sku: 'GH1T-parte2' }, 'a etiqueta da caixa 2 pelo celular');
    assert.deepStrictEqual(INV.etiquetaCelular({ sku: 'GH1T', nome: 'Guincho', ean: '7.89', volumes: 2 }), { dados: '789', titulo: 'Guincho', sku: 'GH1T' }, 'a caixa 1 e o produto comum: o EAN, como sempre');
    assert.deepStrictEqual(INV.etiquetaCelular({ sku: 'SEMEAN', nome: 'N' }), { dados: 'SEMEAN', titulo: 'N', sku: 'SEMEAN' }, 'sem EAN: o SKU');
    const EE = require('../lib/checkout/painel/etiqueta-endereco');
    assert.ok(/^1[01]+1$/.test(EE.code128(etC.dados, true)) && EE.code128(etC.dados, true) !== EE.code128('GH1T', true), 'as barras (de produção) aceitam o código da caixa'); }

  /* ═══ E — a página ═══ */
  const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8');
  assert.ok(html.includes("if (corpo === undefined && caminho.indexOf('/buscar-produto?') === 0) return INV.caixasNaBusca(j);"), 'toda busca de produto da página passa pela linha da caixa');
  assert.ok(html.includes("const avCx = INV.avisoCaixaUm(p); if (avCx) msg('msgAdd', avCx);"), 'quem escolhe a caixa 1 vê o aviso');
  assert.ok(html.includes("    p = INV.paraEtiqueta(p);"), 'a etiqueta do 📍 Mapeamento passa pela forma da caixa');
  assert.ok(html.includes("const et = INV.etiquetaCelular(p), dados = et.dados;") && html.includes("esc(et.titulo) + '</span><b>' + esc(et.sku) + '</b>'"), 'a etiqueta pelo celular usa o código e o título do volume');
  assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'galpao-kits.js'), 'utf8').includes("&& !require('./galpao-volume').parte(dir, p.chave)) idsContados.set("), 'a composição dos kits não acha produto pelo ID numa linha de caixa');
  const apv = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'galpao-aprovar.html'), 'utf8');
  assert.ok(apv.includes('id="cartaCaixas"') && apv.includes("$('cartaCaixas').hidden = !cxs.length;"), 'o ✅ Aprovar tem a carta das caixas');
  _fim = true;
  console.log('ok — 📦 a caixa 2+ do produto em mais de um volume no WMS: linha própria na posição dela (sem kit nem localização no Bling, a fila do produto), fora do lançamento no Bling, com o "bate / não bate" no ✅ Aprovar');
})().catch((e) => { console.error(e); process.exit(1); });
