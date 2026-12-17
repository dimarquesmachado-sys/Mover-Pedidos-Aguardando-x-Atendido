'use strict';
/* 16/12 — 🏠 AS CASAS DO GALPÃO (passo 6f2b do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção: a escolha única das duas
   empresas do galpão (lib/galpao-casa › juntar — o mesmo SKU nas duas são dois produtos; o inventário andando: só onde o produto já
   está, D18; a capacidade pela caixa master; a área de picking só com todas as casas sabidas) e a rota GET /localizacao-casas (só o
   admin; a parte de cada empresa; sem a vizinha, nada sugerido). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-casas-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const C = require('../lib/galpao-casa');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GCF = require('../lib/galpao-configuracoes');
const GI = require('../lib/galpao-giro');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 16, 15, 0, 0);

(async () => {
  /* ═══ juntar: a escolha das duas empresas ═══ */
  const pos = {
    'A-02-01-01': { zona: 'ouro', rua: 'A', andar: 1 }, 'A-04-01-01': { zona: 'ouro', rua: 'A', andar: 2 },
    'B-02-01-01': { zona: 'ouro', rua: 'B', andar: 1 }, 'B-04-01-01': { zona: 'ouro', rua: 'B', andar: 2 },
  };
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 2, pecas_dia: 4, pecas_visita_p95: 3, fluxo_cm3_dia: 400, volume_peca_cm3: 100 }, extra || {});
  const parteG = { id: 'girassol', nome: 'Girassol', corpo: { ok: true, inventario_terminado: false,
    produtos: { X: pr({ afins: [{ sku: 'Y', afinidade: 0.5, juntos: 12 }] }), Y: pr({ classe: 'B', visitas_dia: 1 }) },
    ocupacao: { 'A-04-01-01': ['X'], 'B-02-01-01': ['Y'] }, caixas: { X: { por_caixa: 10, medida: { l: 40, a: 30, p: 30 } } }, giro: { em: 'agora', dias_de_dado: 30, com_classe: true } } };
  const parteO = { id: 'good', nome: 'GOOD', corpo: { ok: true, inventario_terminado: true,
    produtos: { X: pr({ visitas_dia: 5 }) }, ocupacao: { 'A-02-01-01': ['X'] }, caixas: {}, giro: null, giro_erro: 'não deu pra ler o giro (x)' } };
  /* o inventário de uma andando: só as posições com algo contado; o mesmo SKU nas duas são dois produtos (cada um na posição dele) */
  let r = C.juntar([parteG, parteO], { posicoes: pos });
  assert.strictEqual(r.inventario_terminado, false, 'a Girassol ainda conta: o galpão não terminou');
  assert.deepStrictEqual(r.casas.map((c) => [c.empresa, c.sku, c.codigo, c.ja_esta]), [['good', 'X', 'A-02-01-01', true], ['girassol', 'X', 'A-04-01-01', true], ['girassol', 'Y', 'B-02-01-01', true]]);
  assert.deepStrictEqual(r.empresas, [{ id: 'girassol', nome: 'Girassol', giro: { em: 'agora', dias_de_dado: 30, com_classe: true } }, { id: 'good', nome: 'GOOD', giro: null, giro_erro: 'não deu pra ler o giro (x)' }]);
  /* sem posição já dele (e o inventário andando): sem casa, dito — nunca a posição sem nada contado */
  r = C.juntar([{ id: 'girassol', nome: 'Girassol', corpo: { inventario_terminado: false, produtos: { Z: pr() }, ocupacao: {} } }], { posicoes: pos });
  assert.deepStrictEqual([r.casas, r.sem_casa], [[], [{ empresa: 'girassol', sku: 'Z', motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }]]);
  /* as duas terminaram: a posição sem nada contado vale; a capacidade pela caixa master; o par perto (o SKU, sem a empresa) */
  const terminou = (p) => Object.assign({}, p, { corpo: Object.assign({}, p.corpo, { inventario_terminado: true }) });
  const cap = (emp, sku, codigo, caixa) => { assert.ok(caixa && caixa.por_caixa === 10, 'a caixa dele'); return emp === 'girassol' && sku === 'X' ? (codigo === 'A-04-01-01' ? 6 : 4) : null; };
  r = C.juntar([terminou(parteG), { id: 'good', nome: 'GOOD', corpo: { inventario_terminado: true, produtos: { W: pr({ classe: 'B', afins: [{ sku: 'X' }] }) }, ocupacao: {} } }], { posicoes: pos, capacidade: cap });
  assert.strictEqual(r.inventario_terminado, true);
  const xg = r.casas.find((c) => c.empresa === 'girassol' && c.sku === 'X'), wo = r.casas.find((c) => c.sku === 'W');
  assert.deepStrictEqual([xg.codigo, xg.maximo, xg.minimo, xg.caixa], ['A-04-01-01', 60, 8, 10], 'já está no A-04: 6 caixas de 10 = 60; o mínimo, 2 dias (8)');
  assert.strictEqual(wo.perto_de, undefined, 'o par é da mesma empresa: o X da Girassol não é par do W da GOOD');
  assert.deepStrictEqual([r.area_cm3, xg.alvo, wo.alvo], [null, null, null], 'a casa sem a conta (o W, sem caixa): a área não se sabe — sem alvo pra ninguém');
  assert.ok(xg.avisos.indexOf('sem o volume da área de picking: sem alvo') >= 0);
  /* todas sabidas: a área é o que as casas somam (60 peças × 100 cm³ + 40 × 100) e o alvo sai da fatia */
  r = C.juntar([terminou(parteG)], { posicoes: pos, capacidade: (emp, sku, codigo) => (sku === 'X' ? 6 : 4) });
  assert.deepStrictEqual(r.casas.map((c) => [c.sku, c.codigo, c.maximo]), [['X', 'A-04-01-01', 60], ['Y', 'B-02-01-01', null]]);
  r = C.juntar([terminou(Object.assign({}, parteG, { corpo: Object.assign({}, parteG.corpo, { caixas: { X: { por_caixa: 10 }, Y: { por_caixa: 5 } } }) }))], { posicoes: pos, capacidade: (emp, sku) => (sku === 'X' ? 6 : 4) });
  assert.deepStrictEqual([r.area_cm3, r.casas.map((c) => [c.sku, c.maximo, c.alvo, c.perto_de])], [8000, [['X', 60, 40, undefined], ['Y', 20, 20, undefined]]], 'área 6.000 + 2.000 (os dois já estão onde estão: sem par a puxar); X: 8.000 × ½ ÷ 100 = 40 (4 caixas); Y: 20 (a trava)');
  /* a fatia é só entre os que têm casa: o sem casa não come área (com ele, o X teria ⅓ e não ½) */
  { const pZ = terminou(Object.assign({}, parteG, { corpo: Object.assign({}, parteG.corpo, { produtos: Object.assign({}, parteG.corpo.produtos, { Z: pr() }), caixas: { X: { por_caixa: 10 }, Y: { por_caixa: 5 } } }) }));
    const rz = C.juntar([pZ], { posicoes: { 'A-04-01-01': pos['A-04-01-01'], 'B-02-01-01': pos['B-02-01-01'] }, capacidade: (emp, sku) => (sku === 'X' ? 6 : 4) });
    assert.deepStrictEqual([rz.area_cm3, rz.casas.find((c) => c.sku === 'X').alvo, rz.sem_casa.map((c) => c.sku)], [8000, 40, ['Z']]); }
  /* a posição onde se SABE que não cabe (nem o maior pedido comum + 1 caixa) é pulada; a capacidade que estoura vale como não sabida */
  r = C.juntar([terminou(parteG)], { posicoes: pos, capacidade: (emp, sku, codigo) => { if (codigo === 'B-04-01-01') throw new Error('x'); return sku === 'X' && codigo === 'A-04-01-01' ? 0 : null; } });
  assert.deepStrictEqual([r.casas.find((c) => c.sku === 'X').codigo, r.casas.find((c) => c.sku === 'X').perto_de], ['B-04-01-01', 'Y'], 'onde ele está não cabe nem 1 caixa: vai pra outra — perto do par (a que estoura vale como não sabida)');
  /* o que não é parte (sem id ou sem corpo) fica fora; nada: nada */
  assert.deepStrictEqual(C.juntar([null, { id: 'x' }, { corpo: {} }], { posicoes: pos }), { inventario_terminado: false, empresas: [], casas: [], sem_casa: [], uso_rua: {}, area_cm3: null });
  assert.deepStrictEqual(C.juntar(), { inventario_terminado: false, empresas: [], casas: [], sem_casa: [], uso_rua: {}, area_cm3: null });

  /* ═══ a rota /localizacao-casas ═══ */
  const cache = path.join(tmp, 'girassol'), est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  assert.ok(est.definir({ endereco: 'A-02-01-02', sku: 'disco', qtd: 30, master: true, por_caixa: 10, medida: { l: 40, a: 30, p: 30 }, quem: 'lucas', agora: AG }).ok);
  assert.ok(est.definir({ endereco: 'K-09-01-01', sku: 'LIXA', qtd: 3, master: false, quem: 'lucas', agora: AG }).ok);   /* (defeito: fora) */
  const giro = (produtos) => fs.writeFileSync(path.join(cache, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-16T06:00:00.000Z', de: '2026-11-17', ate: '2026-12-16', dias_de_dado: 30, com_classe: true, produtos }));
  let vizinha = null, chamouVizinha = 0;
  const ctx = { prefixo: '/girassol-backup-offline', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: cache, empresaId: 'girassol', empresaNome: 'Magazine Girassol',
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo,
    validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: () => vizinha };
  const h = R.criar(ctx);
  const pedir = async (cookie, method) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: cookie || 'ok' }, corpo: {} }, res, new URL('http://x/girassol-backup-offline/localizacao-casas'), method || 'GET'); return res; };
  assert.strictEqual((await pedir('nao')).st, 401, 'precisa estar logado');
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => { chamouVizinha++; return { st: 200, corpo: { ok: true } }; } } };
  let x = await pedir('est');
  assert.deepStrictEqual([x.st, x.o, chamouVizinha], [403, { ok: false, erro: 'só o admin vê as casas' }, 0], 'o estoquista: 403, e a vizinha nem é chamada');
  assert.strictEqual((await pedir('ok', 'POST')).st, 405);
  vizinha = null;
  /* sem o giro ainda (a madrugada não rodou): nenhum produto, dito pelo giro null */
  x = await pedir();
  assert.deepStrictEqual([x.st, x.o.casas, x.o.empresas, x.o.inventario_terminado], [200, [], [{ id: 'girassol', nome: 'Magazine Girassol', giro: null }], false]);
  /* com o giro: o A que já está numa posição boa fica nela (o inventário andando — o padrão); o C não entra; o defeito não é posição */
  giro({ DISCO: pr({ classe: 'A' }), LIXA: pr({ classe: 'B' }), PARADO: pr({ classe: 'C' }) });
  x = await pedir();
  assert.deepStrictEqual(x.o.casas.map((c) => [c.empresa, c.sku, c.codigo, c.zona, c.ja_esta]), [['girassol', 'DISCO', 'A-02-01-02', 'ouro', true]]);
  assert.deepStrictEqual(x.o.sem_casa, [{ empresa: 'girassol', sku: 'LIXA', motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }], 'a LIXA só está na área de defeito: sem casa (o inventário anda — nada de posição sem contagem)');
  assert.deepStrictEqual(x.o.empresas[0].giro, { em: '2026-12-16T06:00:00.000Z', de: '2026-11-17', ate: '2026-12-16', dias_de_dado: 30, com_classe: true });
  assert.strictEqual(x.o.casas[0].maximo, null, 'sem a medida da posição: sem máximo');
  /* o inventário terminado (D18) só nesta empresa, sem vizinha: a posição sem nada contado vale */
  assert.ok(GCF.salvar(GCF.arquivo(cache), { inventario_terminado: true }, 'diego').ok);
  x = await pedir();
  assert.deepStrictEqual([x.o.inventario_terminado, x.o.casas.find((c) => c.sku === 'LIXA').ja_esta], [true, false]);
  /* a configuração que não lê: o lado seguro (o inventário andando), dito */
  fs.writeFileSync(GCF.arquivo(cache), '{x');
  x = await pedir();
  assert.deepStrictEqual([x.o.inventario_terminado, /estragado/.test(x.o.empresas[0].config_erro)], [false, true]);
  assert.ok(GCF.salvar(GCF.arquivo(path.join(tmp, 'limpo')), { inventario_terminado: true }, 'diego').ok);
  fs.copyFileSync(GCF.arquivo(path.join(tmp, 'limpo')), GCF.arquivo(cache));
  /* o giro que não lê: sem produtos, dito */
  fs.writeFileSync(path.join(cache, GI.ARQUIVO), '{x');
  x = await pedir();
  assert.deepStrictEqual([x.o.casas, x.o.empresas[0].giro, x.o.empresas[0].giro_erro], [[], null, 'o arquivo do giro está ilegível']);
  giro({ DISCO: pr({ classe: 'A' }), PARADO: pr({ classe: 'C' }) });
  /* AS DUAS EMPRESAS: a posição com o produto da vizinha não é sugerida pra este; o inventário dela andando segura as duas */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (quem, rota, method) => { chamouVizinha++; assert.deepStrictEqual([rota, method], ['/localizacao-casas', 'GET']);
    return { st: 200, corpo: { ok: true, inventario_terminado: true, produtos: { BROCA: pr({ visitas_dia: 9 }) }, ocupacao: { 'A-02-01-01': ['BROCA'] }, caixas: {}, giro: { em: 'x', dias_de_dado: 30, com_classe: true } } }; } } };
  x = await pedir();
  assert.deepStrictEqual(x.o.casas.map((c) => [c.empresa, c.sku, c.codigo, c.ja_esta]).sort(), [['girassol', 'DISCO', 'A-02-01-02', true], ['good', 'BROCA', 'A-02-01-01', true]]);
  assert.deepStrictEqual([x.o.inventario_terminado, x.o.empresas.map((e) => e.id)], [true, ['girassol', 'good']]);
  /* a vizinha fora do ar: nada sugerido (a posição que parece livre pode ter o dela) */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  x = await pedir();
  assert.deepStrictEqual([x.st, x.o.ok, x.o.erro], [502, false, 'sem a resposta da GOOD Import (caiu): a casa não é sugerida — a posição que parece livre pode ter o produto dela']);
  /* a parte daqui direto (como a vizinha pede): a ocupação sem o defeito, as caixas dos A e B */
  const parte = await h.atender('chefe', '/localizacao-casas', 'GET', {});
  assert.deepStrictEqual([parte.st, parte.corpo.ocupacao, Object.keys(parte.corpo.produtos), parte.corpo.caixas.DISCO.por_caixa], [200, { 'A-02-01-02': ['DISCO'] }, ['DISCO'], 10], 'a parte: só os A e B do giro (o C não vai)');

  _fim = true;
  console.log('ok — 🏠 as casas do galpão: a escolha das duas empresas (o mesmo SKU são dois produtos; o inventário andando: só onde o produto já está; a capacidade pela caixa master; a área só com todas as casas sabidas) e a rota (só o admin; a parte de cada uma; sem a vizinha, nada sugerido; o giro e a configuração que não leem, ditos)');
})().catch((e) => { console.error(e); process.exit(1); });
