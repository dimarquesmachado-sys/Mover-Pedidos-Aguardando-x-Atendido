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
  assert.deepStrictEqual([r.casas, r.sem_casa], [[], [{ empresa: 'girassol', sku: 'Z', nome: null, img: null, classe: 'A', visitas_dia: 2, motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }]]);
  /* (17/12, 6f2c1) o nome e a foto de cada empresa vão com o produto dela (o mesmo SKU nas duas: cada um com o seu); o que não é texto, sem */
  { const comNome = (p, nomes) => Object.assign({}, p, { corpo: Object.assign({}, p.corpo, { nomes }) });
    const rn = C.juntar([comNome(parteG, { X: { nome: 'Disco Girassol', img: 'https://f/x.jpg' }, Y: { nome: 7, img: '' } }), comNome(parteO, { X: { nome: 'Disco GOOD' } })], { posicoes: pos });
    assert.deepStrictEqual(rn.casas.map((c) => [c.empresa, c.sku, c.nome, c.img]), [['good', 'X', 'Disco GOOD', null], ['girassol', 'X', 'Disco Girassol', 'https://f/x.jpg'], ['girassol', 'Y', null, null]]);
    const rs = C.juntar([{ id: 'girassol', nome: 'Girassol', corpo: { produtos: { Z: pr({ classe: 'B', visitas_dia: 1.5 }) }, ocupacao: {}, nomes: { Z: { nome: 'Lixa', img: 'u' } } } }], { posicoes: pos });
    assert.deepStrictEqual(rs.sem_casa, [{ empresa: 'girassol', sku: 'Z', nome: 'Lixa', img: 'u', classe: 'B', visitas_dia: 1.5, motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }]); }
  /* (18/12, 6d4b) a classe que veio da 📅 temporada vai com o produto (com casa e sem casa) — só a do A/B, com a de hoje que é classe */
  { const rt = C.juntar([{ id: 'girassol', nome: 'Girassol', corpo: { inventario_terminado: false, ocupacao: { 'A-04-01-01': ['X'] }, produtos: {
      X: pr({ temporada: { classe: 'A', classe_hoje: 'C', visitas_dia: 2, pecas_dia: 4 } }), Z: pr({ classe: 'B', temporada: { classe: 'B', classe_hoje: 'zz' } }),
      W: pr({ temporada: { classe: 'C', classe_hoje: null } }), V: pr({ temporada: 'A' }) } } }], { posicoes: pos });
    assert.deepStrictEqual(rt.casas.map((c) => [c.sku, c.temporada]), [['X', { classe: 'A', classe_hoje: 'C' }]]);
    assert.deepStrictEqual(rt.sem_casa.map((c) => [c.sku, c.temporada]).sort(), [['V', undefined], ['W', undefined], ['Z', { classe: 'B', classe_hoje: null }]], 'a de hoje que não é classe: sem classe; a da temporada que não é A/B: nada'); }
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
  assert.ok(est.definir({ endereco: 'A-02-01-02', sku: 'disco', qtd: 30, master: true, por_caixa: 10, medida: { l: 40, a: 30, p: 30 }, produto: { nome: 'Disco de corte', img: 'https://f/d.jpg' }, quem: 'lucas', agora: AG }).ok);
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
  assert.deepStrictEqual(x.o.sem_casa, [{ empresa: 'girassol', sku: 'LIXA', nome: null, img: null, classe: 'B', visitas_dia: 2, motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }], 'a LIXA só está na área de defeito: sem casa (o inventário anda — nada de posição sem contagem)');
  assert.deepStrictEqual([x.o.casas[0].nome, x.o.casas[0].img], ['Disco de corte', 'https://f/d.jpg'], '(17/12) o nome e a foto do que está contado');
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
  /* (18/12, 6d4b) a 📅 temporada que não leu de madrugada vai no giro da empresa (a tela diz); a que leu (ou sem o ano passado), nada */
  { const g = JSON.parse(fs.readFileSync(path.join(cache, GI.ARQUIVO), 'utf8'));
    fs.writeFileSync(path.join(cache, GI.ARQUIVO), JSON.stringify(Object.assign({}, g, { temporada: { de: '2025-12-16', ate: '2026-01-14', erro: 'sem rede' } })));
    assert.deepStrictEqual((await h.atender('chefe', '/localizacao-casas', 'GET', {})).corpo.giro, { em: '2026-12-16T06:00:00.000Z', de: '2026-11-17', ate: '2026-12-16', dias_de_dado: 30, com_classe: true, temporada_erro: 'sem rede' });
    fs.writeFileSync(path.join(cache, GI.ARQUIVO), JSON.stringify(Object.assign({}, g, { temporada: { sem_ano_passado: true, motivo: 'x' } })));
    assert.strictEqual('temporada_erro' in (await h.atender('chefe', '/localizacao-casas', 'GET', {})).corpo.giro, false);
    giro({ DISCO: pr({ classe: 'A' }), PARADO: pr({ classe: 'C' }) }); }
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
  assert.deepStrictEqual(parte.corpo.nomes, { DISCO: { nome: 'Disco de corte', img: 'https://f/d.jpg' } }, '(17/12) os nomes só dos A e B (a LIXA da área de defeito não é do giro agora)');
  assert.ok(est.definir({ endereco: 'A-02-01-01', sku: 'PARADO', qtd: 2, master: false, produto: { nome: 'Parado C', img: 'https://f/p.jpg' }, quem: 'lucas', agora: AG }).ok);
  assert.deepStrictEqual(Object.keys((await h.atender('chefe', '/localizacao-casas', 'GET', {})).corpo.nomes), ['DISCO'], 'o C contado (com nome) não vai: os nomes são só dos produtos da escolha');
  /* o produto contado sem nome nem foto: fora dos nomes (a tela mostra o SKU) */
  { const d = JSON.parse(fs.readFileSync(path.join(cache, 'galpao-estoque.json'), 'utf8'));
    d.itens['A-02-01-02'].DISCO.nome = null; d.itens['A-02-01-02'].DISCO.img = null;
    fs.writeFileSync(path.join(cache, 'galpao-estoque.json'), JSON.stringify(d));
    assert.deepStrictEqual((await h.atender('chefe', '/localizacao-casas', 'GET', {})).corpo.nomes, {}); }

  /* ═══ (17/12, 6f2c1) a aba 🏠 Casas dos 📊 Relatórios (as peças de produção e a tela montada) ═══ */
  { const K = require('../lib/checkout/painel/relatorio-casas-galpao');
    const casa = (extra) => Object.assign({ empresa: 'girassol', sku: 'DISCO', nome: 'Disco de corte', img: 'https://f/d.jpg', classe: 'A', visitas_dia: 2.5, codigo: 'A-02-01-02', zona: 'ouro', rua: 'A', andar: 1, ja_esta: true,
      caixa: 10, alvo: 40, alvo_caixas: 4, minimo: 8, maximo: 60, cobre_dias: 10, pequena_demais: false, minimo_cortado: null, avisos: [] }, extra || {});
    const emp2 = [{ id: 'girassol', nome: 'Magazine Girassol', giro: { em: '2026-12-16T06:00:00.000Z', dias_de_dado: 30, com_classe: true } }, { id: 'good', nome: 'GOOD Import', giro: { em: '2026-12-16T06:10:00.000Z', dias_de_dado: 21, com_classe: true } }];
    const rr = { inventario_terminado: false, empresas: emp2, area_cm3: 8000, uso_rua: { A: 0.38, B: 0.62, C: null },
      casas: [casa(), casa({ empresa: 'good', sku: 'BROCA', nome: null, img: null, classe: 'B', visitas_dia: 1, codigo: 'B-04-01-01', zona: 'mao', rua: 'B', ja_esta: false, caixa: 1, alvo: 6, alvo_caixas: 6, minimo: 2, maximo: null, cobre_dias: 1, congestiona: true, perto_de: 'TAMPA', avisos: ['sem a medida da posição: sem máximo (—)'] }),
        casa({ sku: 'MESA', pequena_demais: true, minimo_cortado: 30, alvo: null, alvo_caixas: null, cobre_dias: null, avisos: ['casa pequena demais: o maior pedido comum (12) + 1 caixa (10) não cabem em 20 peças', 'o mínimo de 30 peças passa da casa menos uma caixa: fica em 10'] })],
      sem_casa: [{ empresa: 'good', sku: 'LIXA', nome: 'Lixa 80', img: null, classe: 'A', visitas_dia: 0.5, motivo: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }] };
    assert.strictEqual(K.numerosHtml(rr), '<div class="rl-n"><b>3</b><small>com casa</small></div><div class="rl-n"><b>1</b><small>pra levar</small></div>' +
      '<div class="rl-n"><b>1</b><small>sem casa</small></div><div class="rl-n"><b>1</b><small>pequenas demais</small></div>');
    assert.ok(K.numerosHtml({ casas: [casa({ ja_esta: undefined })], sem_casa: [] }).includes('<b>1</b><small>pra levar</small>'), 'sem dizer que já está: pra levar (nunca "já está" no escuro)');
    assert.strictEqual(K.numerosHtml(null), '');
    const notas = K.notasHtml(rr);
    assert.ok(notas.includes('<div class="rl-nota">📋 O inventário ainda anda: a casa só vai pra onde o produto já está. As posições vazias entram quando o 📋 Inventário terminado for ligado nas ⚙️ Configurações das duas empresas.</div>'), notas);
    assert.ok(notas.includes('🔄 O giro: Magazine Girassol de 16/12 (30 dias) · GOOD Import de 16/12 (21 dias).'), notas);
    assert.ok(notas.includes('🚶 As visitas da classe A por rua: <b>B</b> 62% · <b>A</b> 38% (cada rua até ~40%, pra não amontoar).'), 'a mais carregada primeiro; a rua sem número fora: ' + notas);
    assert.ok(!/não leram|não leu|sem o tamanho da área/.test(notas), notas);
    /* o inventário terminado, uma empresa só: sem a nota dele e sem "das duas" */
    const n1 = K.notasHtml({ inventario_terminado: true, empresas: [emp2[0]], casas: [], sem_casa: [], uso_rua: {}, area_cm3: null });
    assert.ok(!n1.includes('📋') && !n1.includes('🚶') && !n1.includes('❔'), 'sem casa nenhuma, a área sem número não é dita: ' + n1);
    assert.ok(!K.notasHtml({ inventario_terminado: false, empresas: [emp2[0]] }).includes('das duas empresas'));
    /* o que não leu, dito por empresa; a área sem número com casas; as medidas que não leram (no lugar da área) */
    const nErro = K.notasHtml({ inventario_terminado: false, area_cm3: null, casas: [casa()], sem_casa: [], uso_rua: {}, empresas: [
      { id: 'girassol', nome: 'Magazine Girassol', giro: null, giro_erro: 'o arquivo do giro está ilegível', config_erro: 'estragado' }, { id: 'good', nome: 'GOOD Import', giro: null },
      { id: 'x', nome: 'Nova', giro: { em: 'lixo', dias_de_dado: 5, com_classe: false } }] });
    assert.ok(nErro.includes('<div class="rl-nota erro">⚠️ O giro da Magazine Girassol não leu (o arquivo do giro está ilegível): os produtos dela ficam de fora.</div>'), nErro);
    assert.ok(nErro.includes('<div class="rl-nota erro">⚠️ As ⚙️ Configurações da Magazine Girassol não leram (estragado): conta como inventário andando.</div>'), nErro);
    assert.ok(nErro.includes('⏳ A GOOD Import ainda não tem o giro (ele é feito de madrugada)') && nErro.includes('⏳ A Nova ainda não tem dias de venda bastantes pra classe A, B e C'), nErro);
    assert.ok(!nErro.includes('🔄 O giro:') && nErro.includes('❔ Alguma casa está sem a conta do que cabe'), nErro);
    const nMed = K.notasHtml({ inventario_terminado: true, area_cm3: null, casas: [casa()], sem_casa: [], empresas: [], medidas_erro: 'o arquivo <x>' });
    assert.ok(nMed.includes('⚠️ As medidas das posições não leram (o arquivo &lt;x&gt;): as casas ficam sem o que cabe e sem o alvo.') && !nMed.includes('❔'), nMed);
    /* a LISTA: a linha inteira do 1º (a foto, o nome, os códigos, a empresa com as duas, a casa com o link, o tamanho) */
    const li = K.listaHtml(rr, '/girassol-backup-offline');
    assert.ok(li.startsWith('<div class="cs-lin"><div class="foto rl-det-foto" style="background-image:url(&quot;https://f/d.jpg&quot;)"></div><div class="cs-txt"><b class="cs-nome">Disco de corte</b><small>DISCO · Magazine Girassol · A · 2,5 visitas/dia</small>' +
      '<div class="cs-casa">🏠 <a class="rl-pos" href="/girassol-backup-offline/localizacao?pos=A-02-01-02" title="Abrir no 📍 Mapeamento">A-02-01-02</a> 🟢 <small>já está aqui</small><span class="cs-acoes"><button type="button" class="cs-bt" data-acao="k-fixar" data-emp="girassol" data-sku="DISCO" data-cod="A-02-01-02" title="Fixar a casa aqui: fica até você soltar">📌 Fixar</button><button type="button" class="cs-bt" data-acao="k-trocar" data-emp="girassol" data-sku="DISCO" title="Fixar a casa em outra posição">🔁 Trocar</button></span></div>' +
      '<div class="cs-tam">alvo <b>40</b> (4 cx) · mínimo <b>8</b> · cabe <b>60</b> · ≈ 10 dias</div></div></div>'), li);
    /* o da GOOD: sem nome, o SKU; pra levar; o que não se sabe é "—"; peça solta (sem "cx"); a rua cheia e o par perto */
    assert.ok(li.includes('<div class="foto vazia rl-det-foto"></div><div class="cs-txt"><b class="cs-nome">BROCA</b><small>BROCA · GOOD Import · B · 1 visita/dia</small>'), li);
    assert.ok(li.includes('B-04-01-01</a> 🟡 <b class="cs-levar">➡️ levar pra cá</b><span class="cs-acoes"><button type="button" class="cs-bt" data-acao="k-fixar" data-emp="good" data-sku="BROCA" data-cod="B-04-01-01" title="Fixar a casa aqui: fica até você soltar">📌 Fixar</button><button type="button" class="cs-bt" data-acao="k-trocar" data-emp="good" data-sku="BROCA" title="Fixar a casa em outra posição">🔁 Trocar</button></span></div><div class="cs-tam">alvo <b>6</b> · mínimo <b>2</b> · cabe <b>—</b> · ≈ 1 dia</div>' +
      '<div class="cs-av">sem a medida da posição: sem máximo (—)</div><div class="cs-av forte">🚦 a rua B passa de ~40% das visitas da classe A</div><div class="cs-av">🤝 perto do TAMPA (saem juntos)</div>'), li);
    assert.ok(li.includes('<div class="cs-tam">alvo <b>—</b> · mínimo <b>8</b> · cabe <b>60</b></div><div class="cs-av forte">⚠️ casa pequena demais: o maior pedido comum (12) + 1 caixa (10) não cabem em 20 peças</div>' +
      '<div class="cs-av forte">⚠️ o mínimo de 30 peças passa da casa menos uma caixa: fica em 10</div>'), 'o que precisa de olho, forte: ' + li);
    /* uma empresa só: sem o nome dela em cada linha; a área sem número: o aviso dela não se repete em cada linha (vai nas notas) */
    const um = K.listaHtml({ empresas: [emp2[0]], area_cm3: null, casas: [casa({ alvo: null, avisos: ['sem o volume da área de picking: sem alvo', 'sem o giro do produto: sem mínimo'] })], sem_casa: [] }, '');
    assert.ok(um.includes('<small>DISCO · A · 2,5 visitas/dia</small>') && !um.includes('área de picking') && um.includes('<div class="cs-av">sem o giro do produto: sem mínimo</div>'), um);
    assert.ok(K.listaHtml({ empresas: [], area_cm3: 10, casas: [casa({ avisos: ['sem o volume da área de picking: sem alvo'] })], sem_casa: [] }, '').includes('área de picking'), 'com a área sabida, o aviso da linha vale');
    assert.strictEqual(K.listaHtml({ casas: [], sem_casa: [{ sku: 'X' }] }, ''), '<div class="msg">Nenhum produto com casa ainda — os motivos estão embaixo.</div>');
    assert.strictEqual(K.listaHtml({ casas: [], sem_casa: [] }, ''), '<div class="msg">Nenhum produto A ou B pra ter casa ainda.</div>');
    assert.strictEqual(K.listaHtml(null, ''), '');
    /* os SEM CASA, com o porquê */
    assert.strictEqual(K.semCasaHtml(rr), '<h3 class="rl-sub">❔ Sem casa</h3><div class="cs-lin"><div class="foto vazia rl-det-foto"></div><div class="cs-txt"><b class="cs-nome">Lixa 80</b><small>LIXA · GOOD Import · A · 0,5 visitas/dia</small>' +
      '<div class="cs-casa"><span class="cs-av">nenhuma posição 🟢/🟡 livre onde ele caiba</span><span class="cs-acoes"><button type="button" class="cs-bt" data-acao="k-trocar" data-emp="good" data-sku="LIXA" title="Escolher a casa dele (fixada)">🏠 Escolher</button></span></div></div></div>');
    assert.strictEqual(K.semCasaHtml({ sem_casa: [] }), '');
    /* a lista longa corta e diz quantas ficaram */
    const muitas = []; for (let i = 0; i < K.MAX_LINHAS + 2; i++) muitas.push(casa({ sku: 'P' + i }));
    const lm = K.listaHtml({ empresas: [], casas: muitas, sem_casa: [] }, '');
    assert.strictEqual((lm.match(/<div class="cs-lin">/g) || []).length, K.MAX_LINHAS);
    assert.ok(lm.endsWith('<div class="msg">e mais 2…</div>'));
    const sm = K.semCasaHtml({ sem_casa: muitas });
    assert.ok((sm.match(/<div class="cs-lin">/g) || []).length === K.MAX_LINHAS && sm.endsWith('<div class="msg">e mais 2…</div>'));
    /* (18/12, 6d4b) 📅 a classe da temporada: junto da classe, com a de hoje; a nota conta; a que não leu, dita; a empresa sem dias bastantes ainda tem os dela */
    { const tA = casa({ temporada: { classe: 'A', classe_hoje: 'C' } }), tB = casa({ empresa: 'good', sku: 'SAZ', nome: 'Pisca', classe: 'B', temporada: { classe: 'B', classe_hoje: null } });
      const lt = K.listaHtml({ empresas: emp2, area_cm3: 10, casas: [tA, tB], sem_casa: [] }, '');
      assert.ok(lt.includes('<small>DISCO · Magazine Girassol · A 📅 temporada (hoje C) · 2,5 visitas/dia</small>') && lt.includes('<small>SAZ · GOOD Import · B 📅 temporada (hoje sem classe) · 2,5 visitas/dia</small>'), lt);
      assert.ok(K.semCasaHtml({ empresas: [emp2[0]], sem_casa: [Object.assign({ motivo: 'x' }, tA)] }).includes('<small>DISCO · A 📅 temporada (hoje C) · 2,5 visitas/dia</small>'));
      const nt = K.notasHtml({ inventario_terminado: true, area_cm3: 10, empresas: [Object.assign({}, emp2[0], { giro: Object.assign({}, emp2[0].giro, { temporada_erro: 'sem <rede>' }) }), emp2[1]], casas: [tA, casa()], sem_casa: [tB], uso_rua: {} });
      assert.ok(nt.includes('<div class="rl-nota">📅 2 produtos vendem muito nesta época (o mesmo período do ano passado): eles valem a classe de lá, pra casa vir antes de a venda subir.</div>'), nt);
      assert.ok(nt.includes('<div class="rl-nota erro">⚠️ A 📅 temporada da Magazine Girassol não leu de madrugada (sem &lt;rede&gt;): só vale a classe dos últimos 30 dias.</div>') && !/temporada da GOOD/.test(nt), nt);
      assert.ok(K.notasHtml({ inventario_terminado: true, empresas: [emp2[0]], casas: [tA], sem_casa: [] }).includes('📅 1 produto vende muito nesta época (o mesmo período do ano passado): ele vale a classe de lá'));
      const nc = K.notasHtml({ inventario_terminado: true, empresas: [{ id: 'good', nome: 'GOOD Import', giro: { em: 'x', dias_de_dado: 5, com_classe: false } }, { id: 'girassol', nome: 'Magazine Girassol', giro: { em: 'x', dias_de_dado: 5, com_classe: false } }], casas: [tA], sem_casa: [tB] });
      assert.ok(nc.includes('⏳ A GOOD Import ainda não tem dias de venda bastantes pra classe A, B e C: os produtos dela ficam de fora (menos 1 da 📅 temporada).</div>') &&
        nc.includes('⏳ A Magazine Girassol ainda não tem dias de venda bastantes pra classe A, B e C: os produtos dela ficam de fora (menos 1 da 📅 temporada).</div>'), nc);
      assert.ok(!K.notasHtml(rr).includes('📅') && !K.listaHtml(rr, '').includes('📅'), 'sem temporada: nada dela'); }
    /* o texto do produto passa pelo esc (o nome é do cadastro) */
    assert.ok(K.listaHtml({ empresas: [], casas: [casa({ nome: '<b>x</b>' })], sem_casa: [] }, '').includes('<b class="cs-nome">&lt;b&gt;x&lt;/b&gt;</b>'));
    /* a tela montada: a peça inteira, a aba, a rota, o abrir e o 🔄 */
    const html = require('../lib/checkout/painel/relatorios-galpao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(html.includes('raiz.RelatorioCasas = api') && !html.includes('{{RELATORIO_CASAS_JS}}') && html.includes('CSA = window.RelatorioCasas;'), 'a peça entra inteira na tela');
    assert.ok(html.includes('#relCasas{grid-template-columns:minmax(0,1fr)}'), 'no notebook, a lista na largura toda (sem o quadro do mapa ao lado)');
    assert.ok(html.includes('<div class="rel" id="relCasas" hidden>') && html.includes("await api('/localizacao-casas')") && html.includes("$('relCasas').hidden = aberto !== 'casas';"), 'a aba, a rota e o abrir');
    assert.ok(html.includes("if (aberto === 'casas') { if (!kResp && !kCarregando) carregarCasas(); else desenharCasas(); }") && html.includes("if (d.acao === 'k-atualizar') { carregarCasas(); return; }"));
    assert.ok(html.includes("if (!Array.isArray(r.casas) || !Array.isArray(r.sem_casa)) throw new Error('o servidor respondeu sem as casas');"), 'a resposta sem as listas: o erro, nunca uma tela vazia que parece "nada"');
    assert.ok(require('../lib/checkout/painel/relatorio-saidas-galpao').relatoriosHtml('casas').includes('<button type="button" role="tab" data-rel="casas" aria-selected="true">🏠 Casas</button>'), 'o botão da aba');
    assert.ok(/relatorio-casas-galpao/.test(fs.readFileSync(path.join(raiz, 'lib/galpao-versao.js'), 'utf8')), 'o arquivo novo entra na versão do WMS'); }

  _fim = true;
  console.log('ok — 🏠 as casas do galpão: a escolha das duas empresas (o mesmo SKU são dois produtos; o inventário andando: só onde o produto já está; a capacidade pela caixa master; a área só com todas as casas sabidas) e a rota (só o admin; a parte de cada uma; sem a vizinha, nada sugerido; o giro e a configuração que não leem, ditos)');
})().catch((e) => { console.error(e); process.exit(1); });
