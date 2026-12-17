'use strict';
/* 17/12 — 📌 A CASA FIXADA PELO ADMIN (passo 6f2c2 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção: o arquivo de cada
   empresa (lib/galpao-casas-fixas — fixar, trocar, soltar, a posição que já é de outro, o arquivo estragado que nunca vira "nenhuma"),
   a escolha (lib/galpao-casa › sugerir e juntar: a fixada antes de tudo, em qualquer zona, tomada; a que não vale volta pra sugestão,
   dita), a rota POST /localizacao-casa-fixar (só o admin; a planta, a área de defeito, o giro A/B; a casa de outro nas DUAS empresas; a
   vizinha) e a aba 🏠 Casas (o 📌 fixada, Trocar, Soltar, Escolher, os avisos). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-casa-fixar-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const F = require('../lib/galpao-casas-fixas');
const C = require('../lib/galpao-casa');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const R = require('../lib/checkout/rotas-galpao-local');
const K = require('../lib/checkout/painel/relatorio-casas-galpao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 17, 15, 0, 0);

(async () => {
  /* ═══ o arquivo de cada empresa ═══ */
  { const arq = F.arquivo(path.join(tmp, 'f1'));
    assert.strictEqual(arq, path.join(tmp, 'f1', 'galpao-casas-fixas.json'));
    assert.deepStrictEqual(F.ler(arq), { ok: true, fixas: {} }, 'sem arquivo: nenhuma fixada');
    let r = F.gravar(arq, { sku: ' disco ', codigo: 'a-02-01-01', quem: 'diego', agora: AG });
    assert.deepStrictEqual([r.ok, r.sku, r.fixa, r.antes], [true, 'DISCO', { codigo: 'A-02-01-01', por: 'diego', em: '2026-12-17T15:00:00.000Z' }, null], 'a chave do galpão (maiúsculas, sem espaço)');
    assert.deepStrictEqual(F.ler(arq).fixas, { DISCO: { codigo: 'A-02-01-01', por: 'diego', em: '2026-12-17T15:00:00.000Z' } });
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(arq, 'utf8')).versao, 1);
    /* trocar: a nova, com a de antes dita */
    r = F.gravar(arq, { sku: 'DISCO', codigo: 'A-03-01-01', quem: 'ana', agora: AG + 1000 });
    assert.deepStrictEqual([r.fixa.codigo, r.fixa.por, r.antes.codigo], ['A-03-01-01', 'ana', 'A-02-01-01']);
    /* a posição que já é a casa fixada de OUTRO produto: recusada, nada mudado */
    r = F.gravar(arq, { sku: 'LIXA', codigo: 'a-03-01-01', quem: 'ana', agora: AG });
    assert.deepStrictEqual([r.ok, r.status, r.erro], [false, 409, 'A-03-01-01 já é a casa fixada do DISCO — solte a dele antes (a casa de um produto não é casa de outro)']);
    assert.deepStrictEqual(Object.keys(F.ler(arq).fixas), ['DISCO']);
    /* fixar de novo onde já está (o mesmo produto): vale */
    assert.ok(F.gravar(arq, { sku: 'DISCO', codigo: 'A-03-01-01', quem: 'ana', agora: AG }).ok);
    /* soltar: volta a sugestão; soltar o que não está fixado não é erro (nada muda) */
    r = F.gravar(arq, { sku: 'disco', codigo: '', quem: 'ana', agora: AG });
    assert.deepStrictEqual([r.ok, r.fixa, r.antes.codigo, F.ler(arq).fixas], [true, null, 'A-03-01-01', {}]);
    const antes = fs.statSync(arq).mtimeMs;
    r = F.gravar(arq, { sku: 'NADA', codigo: null, quem: 'ana', agora: AG });
    assert.deepStrictEqual([r.ok, r.fixa, r.antes], [true, null, null]);
    assert.strictEqual(fs.statSync(arq).mtimeMs, antes, 'soltar o que não estava: nem grava');
    assert.deepStrictEqual(F.gravar(arq, { sku: '  ', codigo: 'A' }), { ok: false, status: 400, erro: 'falta o SKU do produto' });
    /* o arquivo estragado nunca vira "nenhuma fixada": ler diz, gravar recusa e não apaga */
    for (const [txt, porque] of [['{x', /estragado \(/], ['{"fixas":[]}', /sem as casas/], ['{"fixas":{"X":{"por":"a"}}}', /estragado \(X\)/], ['{"fixas":{"X":{"codigo":" "}}}', /estragado \(X\)/], ['null', /sem as casas/]]) {
      fs.writeFileSync(arq, txt);
      const l = F.ler(arq);
      assert.ok(!l.ok && porque.test(l.erro), txt + ' → ' + l.erro);
      const g = F.gravar(arq, { sku: 'Y', codigo: 'A-01-01-01', quem: 'a' });
      assert.ok(!g.ok && g.status === 500 && /nada foi mudado$/.test(g.erro), txt);
      assert.strictEqual(fs.readFileSync(arq, 'utf8'), txt, 'o arquivo fica como estava');
    }
    /* a linha sem `por`/`em` lê (null); a pasta que não existe nasce; o que não grava é dito sem deixar meio arquivo */
    fs.writeFileSync(arq, '{"fixas":{"x":{"codigo":"A-01-01-01"}}}');
    assert.deepStrictEqual(F.ler(arq).fixas, { X: { codigo: 'A-01-01-01', por: null, em: null } });
    assert.ok(F.gravar(F.arquivo(path.join(tmp, 'nova', 'pasta')), { sku: 'X', codigo: 'A-01-01-01', quem: 'a' }).ok);
    fs.mkdirSync(path.join(tmp, 'f2', 'galpao-casas-fixas.json'), { recursive: true });   /* (um diretório no lugar do arquivo: não lê) */
    assert.ok(!F.ler(F.arquivo(path.join(tmp, 'f2'))).ok);
    const pastaArq = path.join(tmp, 'f3'); fs.writeFileSync(pastaArq, 'sou um arquivo');   /* (a pasta é um arquivo: não grava) */
    const g = F.gravar(path.join(pastaArq, 'galpao-casas-fixas.json'), { sku: 'X', codigo: 'A-01-01-01', quem: 'a' });
    assert.ok(!g.ok && g.status === 500, JSON.stringify(g)); }

  /* ═══ a escolha: a fixada antes de tudo ═══ */
  const pos = {
    'A-02-01-01': { zona: 'ouro', rua: 'A', andar: 1 }, 'A-04-01-01': { zona: 'ouro', rua: 'A', andar: 2 },
    'B-02-01-01': { zona: 'ouro', rua: 'B', andar: 1 }, 'B-02-05-01': { zona: 'empilhadeira', rua: 'B', andar: 1 },
    'K-09-01-01': { zona: null, rua: 'K', andar: null, defeito: true },
  };
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 2, pecas_dia: 4, pecas_visita_p95: 3, fluxo_cm3_dia: 400, volume_peca_cm3: 100 }, extra || {});
  { /* a fixada vale onde o admin pôs — até no alto da empilhadeira —, tomada: o outro não é sugerido ali */
    const r = C.sugerir({ produtos: { X: pr({ visitas_dia: 1 }), Y: pr({ visitas_dia: 9 }) }, posicoes: { 'A-02-01-01': pos['A-02-01-01'] }, ocupacao: {},
      fixas: { X: Object.assign({ codigo: 'A-02-01-01' }, pos['A-02-01-01']), Y: Object.assign({ codigo: 'B-02-05-01' }, pos['B-02-05-01']) } });
    assert.deepStrictEqual(r.casas.X, { codigo: 'A-02-01-01', zona: 'ouro', rua: 'A', andar: 1, ja_esta: false, fixa: true });
    assert.deepStrictEqual([r.casas.Y.codigo, r.casas.Y.zona, r.casas.Y.fixa], ['B-02-05-01', 'empilhadeira', true]);
    /* o Y (mais visitado: escolheria primeiro) fixado no alto deixa a A-02 livre pra sugestão? Não: a A-02 é a casa fixada do X */
    const r2 = C.sugerir({ produtos: { X: pr({ visitas_dia: 1 }), Y: pr({ visitas_dia: 9 }) }, posicoes: { 'A-02-01-01': pos['A-02-01-01'] }, ocupacao: {}, fixas: { X: Object.assign({ codigo: 'A-02-01-01' }, pos['A-02-01-01']) } });
    assert.deepStrictEqual([r2.casas.X.fixa, r2.casas.Y, r2.sem_casa.Y], [true, undefined, 'nenhuma posição 🟢/🟡 livre onde ele caiba'], 'a fixada fica com a dela, mesmo o outro sendo mais visitado');
    /* com o produto contado na fixada: ja_esta; com outro contado nela: vale (a decisão é do admin) */
    const r3 = C.sugerir({ produtos: { X: pr() }, posicoes: {}, ocupacao: { 'A-02-01-01': ['X', 'Z'] }, fixas: { X: Object.assign({ codigo: 'A-02-01-01' }, pos['A-02-01-01']) } });
    assert.deepStrictEqual([r3.casas.X.ja_esta, r3.casas.X.fixa], [true, true]);
    /* a fixada não é "pequena demais" (o admin decidiu): o `cabe` nem é perguntado pra ela */
    const r4 = C.sugerir({ produtos: { X: pr() }, posicoes: {}, ocupacao: {}, cabe: () => { throw new Error('não era pra perguntar'); }, fixas: { X: Object.assign({ codigo: 'A-02-01-01' }, pos['A-02-01-01']) } });
    assert.strictEqual(r4.casas.X.codigo, 'A-02-01-01');
    /* a fixada numa rua que passou do limite junto com outro A: marcada (fica, mas dita) */
    const r5 = C.sugerir({ produtos: { X: pr({ visitas_dia: 5 }), W: pr({ visitas_dia: 5 }), V: pr({ visitas_dia: 1 }) }, posicoes: { 'A-04-01-01': pos['A-04-01-01'] }, ocupacao: { 'A-04-01-01': ['W'] },
      fixas: { X: Object.assign({ codigo: 'A-02-01-01' }, pos['A-02-01-01']) } });
    assert.deepStrictEqual([r5.casas.X.fixa, r5.casas.X.congestiona, r5.casas.W.congestiona], [true, true, true], 'A com 10 de 11 visitas A, dois produtos nela');
    /* a fixada sem código não conta */
    assert.strictEqual(C.sugerir({ produtos: { X: pr() }, posicoes: {}, ocupacao: {}, fixas: { X: { codigo: '' } } }).casas.X, undefined); }

  { /* juntar: as fixadas de cada empresa; a que não vale volta pra sugestão, dita */
    const parte = (id, extra) => ({ id, nome: id.toUpperCase(), corpo: Object.assign({ ok: true, inventario_terminado: true, produtos: {}, ocupacao: {}, caixas: {} }, extra) });
    const fx = (codigo, em, por) => ({ codigo, por: por || 'diego', em: em || '2026-12-17T10:00:00.000Z' });
    let r = C.juntar([parte('girassol', { produtos: { X: pr(), Y: pr(), Z: pr(), C1: pr({ classe: 'C' }) }, ocupacao: { 'B-02-05-01': ['OUTRO', 'X'] },
      fixas: { X: fx('B-02-05-01'), Y: fx('Q-99-01-01'), Z: fx('K-09-01-01'), C1: fx('A-04-01-01'), SUMIU: fx('A-04-01-01') } })], { posicoes: pos });
    const de = (sku) => r.casas.find((c) => c.sku === sku);
    assert.deepStrictEqual([de('X').codigo, de('X').zona, de('X').fixa, de('X').fixa_por, de('X').fixa_em, de('X').ja_esta, de('X').outros], ['B-02-05-01', 'empilhadeira', true, 'diego', '2026-12-17T10:00:00.000Z', true, ['OUTRO']]);
    assert.deepStrictEqual([de('Y').fixa, de('Y').fixa_nao_vale], [undefined, 'a casa fixada Q-99-01-01 não está mais na planta: vale a sugestão']);
    assert.strictEqual(de('Z').fixa_nao_vale, 'a casa fixada K-09-01-01 é área de defeito: vale a sugestão');
    assert.ok(!r.casas.some((c) => c.sku === 'C1') && !r.casas.some((c) => c.codigo === 'A-04-01-01' && c.fixa), 'o C e o que nem está no giro: a fixada deles fica guardada, sem valer (nem tomar a posição)');
    /* a fixada antiga do C não barra a de um A na mesma posição */
    r = C.juntar([parte('girassol', { produtos: { W: pr(), C1: pr({ classe: 'C' }) }, fixas: { C1: fx('A-04-01-01', '2026-12-01T10:00:00.000Z'), W: fx('A-04-01-01', '2026-12-17T10:00:00.000Z') } })], { posicoes: pos });
    assert.deepStrictEqual([r.casas[0].sku, r.casas[0].codigo, r.casas[0].fixa, r.casas[0].fixa_nao_vale], ['W', 'A-04-01-01', true, undefined]);
    /* duas na mesma posição (uma de cada empresa): fica a mais antiga; a outra, dita */
    r = C.juntar([parte('girassol', { produtos: { X: pr() }, fixas: { X: fx('A-02-01-01', '2026-12-17T12:00:00.000Z') } }), parte('good', { produtos: { X: pr() }, fixas: { X: fx('A-02-01-01', '2026-12-17T09:00:00.000Z') } })], { posicoes: pos });
    const xg = r.casas.find((c) => c.empresa === 'girassol'), xo = r.casas.find((c) => c.empresa === 'good');
    assert.deepStrictEqual([xo.codigo, xo.fixa, xg.fixa, xg.fixa_nao_vale], ['A-02-01-01', true, undefined, 'a casa fixada A-02-01-01 já é a casa fixada do X: vale a sugestão']);
    assert.notStrictEqual(xg.codigo, 'A-02-01-01');
    /* a que não vale e o produto ficou sem casa: o aviso vai no sem casa */
    r = C.juntar([parte('girassol', { inventario_terminado: false, produtos: { Y: pr() }, fixas: { Y: fx('Q-99-01-01') } })], { posicoes: pos });
    assert.deepStrictEqual(r.sem_casa.map((c) => [c.sku, c.fixa_nao_vale]), [['Y', 'a casa fixada Q-99-01-01 não está mais na planta: vale a sugestão']]);
    /* com o inventário andando (D18), a fixada vale mesmo na posição sem nada contado (ela não é sugestão) */
    r = C.juntar([parte('girassol', { inventario_terminado: false, produtos: { X: pr() }, fixas: { X: fx('A-04-01-01') } })], { posicoes: pos });
    assert.deepStrictEqual([r.casas[0].codigo, r.casas[0].fixa, r.casas[0].ja_esta], ['A-04-01-01', true, false]);
    /* o arquivo que não leu na empresa: dito nela */
    r = C.juntar([parte('girassol', { fixas_erro: 'estragado' })], { posicoes: pos });
    assert.strictEqual(r.empresas[0].fixas_erro, 'estragado');
    /* a fixada lixo (sem código, não objeto) não conta */
    r = C.juntar([parte('girassol', { produtos: { X: pr() }, fixas: { X: { codigo: 5 }, Y: null } })], { posicoes: pos });
    assert.strictEqual(r.casas[0].fixa, undefined); }

  /* ═══ a rota POST /localizacao-casa-fixar ═══ */
  const cache = path.join(tmp, 'girassol'), est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  assert.ok(est.definir({ endereco: 'A-02-01-02', sku: 'DISCO', qtd: 30, master: true, por_caixa: 10, medida: { l: 40, a: 30, p: 30 }, produto: { nome: 'Disco' }, quem: 'lucas', agora: AG }).ok);
  const giro = (produtos) => fs.writeFileSync(path.join(cache, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-17T06:00:00.000Z', de: '2026-11-18', ate: '2026-12-17', dias_de_dado: 30, com_classe: true, produtos }));
  let vizinha = null;
  const ctx = { prefixo: '/girassol-backup-offline', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: cache, empresaId: 'girassol', empresaNome: 'Magazine Girassol',
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo,
    validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: () => vizinha };
  const h = R.criar(ctx);
  const pedir = async (corpo, cookie, method, rota) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: cookie || 'ok' }, corpo }, res, new URL('http://x/girassol-backup-offline' + (rota || '/localizacao-casa-fixar')), method || 'POST'); return res; };
  const arq = F.arquivo(cache);
  /* só o admin; só POST; a empresa que não é do galpão */
  let x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-01' }, 'est');
  assert.deepStrictEqual([x.st, x.o.erro, fs.existsSync(arq)], [403, 'só o admin fixa a casa', false]);
  assert.strictEqual((await pedir({}, 'nao')).st, 401);
  assert.strictEqual((await pedir({}, 'ok', 'GET')).st, 405);
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-01', empresa: 'outra' })).st, x.o.erro], [400, 'não conheço a empresa "outra" neste galpão']);
  /* o que a parte confere: o SKU, a posição na planta, a área de defeito, o giro e a classe */
  assert.deepStrictEqual([(x = await pedir({ codigo: 'A-02-01-01' })).st, x.o.erro], [400, 'falta o SKU do produto']);
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'A-09-09-09' })).st, x.o.erro], [400, 'A-09-09-09 não está cadastrada na planta']);
  assert.strictEqual((await pedir({ sku: 'DISCO', codigo: '???' })).st, 400, 'o código que não é de posição');
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'k-09-01-01' })).st, x.o.erro], [400, 'K-09-01-01 é área de defeito: não é casa de produto']);
  x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-01' });
  assert.deepStrictEqual([x.st, /^sem o giro desta empresa \(.+\): não dá pra saber se o DISCO é A ou B$/.test(x.o.erro), fs.existsSync(arq)], [409, true, false], 'sem o giro: não se fixa no escuro ' + x.o.erro);
  giro({ DISCO: pr({ classe: 'A' }), LIXA: pr({ classe: 'B' }), PARADO: pr({ classe: 'C' }) });
  assert.deepStrictEqual([(x = await pedir({ sku: 'PARADO', codigo: 'A-02-01-01' })).st, x.o.erro], [400, 'o PARADO é classe C: só o A e o B têm casa fixa']);
  assert.deepStrictEqual([(x = await pedir({ sku: 'NOVO', codigo: 'A-02-01-01' })).st, x.o.erro], [400, 'o NOVO não está no giro: só o A e o B têm casa fixa']);
  /* fixa: gravado por empresa, com quem; a casa vem fixada (na posição sem nada contado, com o inventário andando) */
  x = await pedir({ sku: 'disco', codigo: ' a-2-1-1 ' });
  assert.deepStrictEqual([x.st, x.o], [200, { ok: true, sku: 'DISCO', fixa: { codigo: 'A-02-01-01', por: 'chefe', em: '2026-12-17T15:00:00.000Z' }, antes: null }], 'o código como a planta escreve (o digitado "a-2-1-1" vira A-02-01-01)');
  let c = await pedir(undefined, 'ok', 'GET', '/localizacao-casas');
  const dc = c.o.casas.find((q) => q.sku === 'DISCO');
  assert.deepStrictEqual([dc.codigo, dc.fixa, dc.fixa_por, dc.ja_esta], ['A-02-01-01', true, 'chefe', false], 'fixada onde o admin pôs, não onde ele está contado (A-02-01-02)');
  const parteAqui = await h.atender('chefe', '/localizacao-casas', 'GET', {});
  assert.deepStrictEqual(parteAqui.corpo.fixas, { DISCO: { codigo: 'A-02-01-01', por: 'chefe', em: '2026-12-17T15:00:00.000Z' } });
  /* a posição que é a casa fixada de outro produto daqui: 409 (quem pediu confere antes; a peça confere de novo) */
  assert.deepStrictEqual([(x = await pedir({ sku: 'LIXA', codigo: 'A-02-01-01' })).st, x.o.erro], [409, 'A-02-01-01 já é a casa fixada do DISCO — solte a dele antes (a casa de um produto não é casa de outro)']);
  assert.strictEqual((await h.atender('chefe', '/localizacao-casa-fixar', 'POST', {}, { sku: 'LIXA', codigo: 'A-02-01-01' })).st, 409, 'a parte sozinha também recusa');
  /* trocar o próprio pra mesma posição: vale */
  assert.strictEqual((await pedir({ sku: 'DISCO', codigo: 'A-02-01-01' })).st, 200);
  /* soltar: sem conferir giro nem planta */
  fs.writeFileSync(path.join(cache, GI.ARQUIVO), '{x');
  x = await pedir({ sku: 'DISCO', codigo: '' });
  assert.deepStrictEqual([x.st, x.o.fixa, x.o.antes.codigo, F.ler(arq).fixas], [200, null, 'A-02-01-01', {}]);
  giro({ DISCO: pr({ classe: 'A' }), LIXA: pr({ classe: 'B' }) });
  /* AS DUAS EMPRESAS: a posição que é a casa fixada de um produto DA VIZINHA é recusada; o da vizinha vai pra ela (com o corpo) */
  let pedidosVz = [], fixasVz = { BROCA: { codigo: 'A-02-01-02', por: 'ana', em: 'x' } }, vzFora = false, respFix = null;
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (quem, rota, method, params, corpo) => {
    pedidosVz.push([quem, rota, method, corpo]);
    if (vzFora) return { st: 500, corpo: { ok: false, erro: 'caiu' } };
    if (rota === '/localizacao-casas') return { st: 200, corpo: { ok: true, inventario_terminado: true, produtos: {}, ocupacao: {}, caixas: {}, fixas: fixasVz } };
    return respFix || { st: 200, corpo: { ok: true, sku: corpo.sku, fixa: { codigo: corpo.codigo }, antes: null, item: { sku: corpo.sku } } };
  } } };
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-02' })).st, x.o.erro], [409, 'A-02-01-02 já é a casa fixada do BROCA (GOOD Import) — solte a dele antes (a casa de um produto não é casa de outro)']);
  assert.deepStrictEqual(F.ler(arq).fixas, {}, 'nada gravado');
  /* o mesmo produto da vizinha, na casa dele mesmo: não é "outro" — vai pra ela, com o corpo, e volta carimbado */
  pedidosVz = [];
  x = await pedir({ sku: 'broca', codigo: 'A-02-01-02', empresa: 'good' });
  assert.deepStrictEqual([x.st, pedidosVz.map((p) => [p[1], p[2]]), pedidosVz[1][3], x.o.empresa, x.o.empresa_nome], [200, [['/localizacao-casas', 'GET'], ['/localizacao-casa-fixar', 'POST']],
    { sku: 'broca', codigo: 'A-02-01-02', empresa: 'good' }, 'good', 'GOOD Import']);
  /* o BROCA DAQUI (outro produto, mesmo SKU) na casa do BROCA da vizinha: recusado */
  assert.strictEqual((await pedir({ sku: 'BROCA', codigo: 'A-02-01-02' })).st, 409, 'o mesmo SKU nas duas são dois produtos');
  /* o da vizinha na casa fixada de um DAQUI: recusado antes de ir pra ela */
  assert.ok(F.gravar(arq, { sku: 'LIXA', codigo: 'A-02-01-01', quem: 'chefe' }).ok);
  pedidosVz = [];
  assert.deepStrictEqual([(x = await pedir({ sku: 'BROCA', codigo: 'A-02-01-01', empresa: 'good' })).st, x.o.erro, pedidosVz.some((p) => p[2] === 'POST')],
    [409, 'A-02-01-01 já é a casa fixada do LIXA (Magazine Girassol) — solte a dele antes (a casa de um produto não é casa de outro)', false]);
  /* a recusa da vizinha volta como veio */
  respFix = { st: 400, corpo: { ok: false, erro: 'o BROCA é classe C: só o A e o B têm casa fixa' } };
  assert.deepStrictEqual([(x = await pedir({ sku: 'BROCA', codigo: 'A-03-01-01', empresa: 'good' })).st, x.o.erro], [400, 'o BROCA é classe C: só o A e o B têm casa fixa']);
  respFix = null;
  /* a vizinha fora do ar: não se fixa no escuro (502); soltar o daqui não depende dela */
  vzFora = true;
  x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-02' });
  assert.deepStrictEqual([x.st, x.o.erro], [502, 'sem as casas fixadas da GOOD Import (caiu): não dá pra saber se A-02-01-02 já é a casa de um produto dela — nada foi mudado']);
  x = await pedir({ sku: 'LIXA', codigo: '' });
  assert.deepStrictEqual([x.st, x.o.fixa], [200, null], 'soltar: sem perguntar pra vizinha');
  vzFora = false;
  /* as fixadas da vizinha que não leram: também não se fixa */
  fixasVz = {};
  const vzAtender = vizinha.local.atender;
  vizinha.local.atender = async (q, rota, m, p2, corpo) => (rota === '/localizacao-casas' ? { st: 200, corpo: { ok: true, fixas: {}, fixas_erro: 'o arquivo das 🏠 casas fixadas está estragado (x)' } } : vzAtender(q, rota, m, p2, corpo));
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-02' })).st, /^sem as casas fixadas da GOOD Import \(o arquivo das 🏠 casas fixadas está estragado \(x\)\)/.test(x.o.erro)], [502, true]);
  vizinha.local.atender = vzAtender;
  /* as fixadas DAQUI que não leram: 500, nada gravado (e a parte diz, e a escolha avisa) */
  fs.writeFileSync(arq, '{x');
  assert.deepStrictEqual([(x = await pedir({ sku: 'DISCO', codigo: 'A-02-01-02' })).st, /^sem as casas fixadas da Magazine Girassol \(o arquivo das 🏠 casas fixadas está estragado/.test(x.o.erro)], [500, true]);
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), '{x');
  c = await pedir(undefined, 'ok', 'GET', '/localizacao-casas');
  assert.ok(/estragado/.test(c.o.empresas.find((e) => e.id === 'girassol').fixas_erro) && c.o.casas.every((q) => !q.fixa), 'a escolha avisa e vale a sugestão');
  fs.unlinkSync(arq);
  /* sem a vizinha (a AMB, o galpão de uma empresa só): fixa sem perguntar pra ninguém */
  vizinha = null;
  assert.strictEqual((await pedir({ sku: 'DISCO', codigo: 'A-02-01-02' })).st, 200);

  /* ═══ a aba 🏠 Casas: a fixada, os botões, o campo da posição, os avisos ═══ */
  { const casa = (extra) => Object.assign({ empresa: 'girassol', sku: 'DISCO', nome: 'Disco', img: null, classe: 'A', visitas_dia: 2, codigo: 'A-02-01-02', zona: 'ouro', rua: 'A', andar: 1, ja_esta: true,
      caixa: 1, alvo: 4, alvo_caixas: 4, minimo: 2, maximo: 10, cobre_dias: 2, avisos: [] }, extra || {});
    const r = { empresas: [{ id: 'girassol', nome: 'Girassol' }], area_cm3: 10, casas: [casa({ fixa: true, fixa_por: 'Diego', fixa_em: '2026-12-17T15:00:00.000Z', zona: 'empilhadeira', outros: ['LIXA', 'TAMPA'] })], sem_casa: [] };
    const li = K.listaHtml(r, '/g');
    assert.ok(li.includes('🔴 <small>já está aqui</small><b class="cs-fixa" title="fixada por Diego em 17/12">📌 fixada</b><span class="cs-acoes">' +
      '<button type="button" class="cs-bt" data-acao="k-trocar" data-emp="girassol" data-sku="DISCO" title="Fixar a casa em outra posição">🔁 Trocar</button>' +
      '<button type="button" class="cs-bt" data-acao="k-soltar" data-emp="girassol" data-sku="DISCO" title="Soltar a casa: volta a valer a sugestão">Soltar</button></span></div>'), 'a fixada: quem e quando, Trocar e Soltar (sem o 📌 Fixar): ' + li);
    assert.ok(li.includes('<div class="cs-av forte">📌 fixada fora da zona boa (🔴 empilhadeira)</div><div class="cs-av forte">📦 tem outro produto contado aqui: LIXA, TAMPA</div>'), li);
    assert.ok(K.listaHtml({ casas: [casa({ fixa: true, zona: null })] }, '').includes('📌 fixada fora da zona boa (a altura não é sabida)'));
    assert.ok(K.listaHtml({ casas: [casa({ fixa: true, zona: 'mao' })] }, '').includes('<b class="cs-fixa" title="fixada">📌 fixada</b>') && !K.listaHtml({ casas: [casa({ fixa: true, zona: 'mao' })] }, '').includes('fora da zona boa'), 'na zona boa, sem aviso; sem quem e quando, só "fixada"');
    assert.ok(!K.listaHtml({ casas: [casa({ zona: 'escada' })] }, '').includes('fora da zona boa'), 'a sugerida não é fixada: sem o aviso');
    /* a fixada que não vale: forte */
    assert.ok(K.listaHtml({ casas: [casa({ fixa_nao_vale: 'a casa fixada Q-99 não está mais na planta: vale a sugestão' })] }, '').includes('<div class="cs-av forte">⚠️ a casa fixada Q-99 não está mais na planta: vale a sugestão</div>'));
    /* o campo da posição: só no produto que está trocando; gravando, os botões apagados */
    const tr = K.listaHtml(r, '/g', { trocando: 'girassol|DISCO' });
    assert.ok(tr.includes('</div><div class="cs-troca"><input id="kCod" type="text" inputmode="text" autocomplete="off" spellcheck="false" placeholder="a posição, ex.: A-02-01-01" aria-label="A posição da casa do DISCO" data-emp="girassol" data-sku="DISCO">' +
      '<button type="button" class="cs-bt" data-acao="k-ok" data-emp="girassol" data-sku="DISCO" title="Fixar a casa nesta posição">📌 Fixar</button><button type="button" class="cs-bt" data-acao="k-fechar" aria-label="Fechar" title="Fechar">✕</button></div><div class="cs-tam">'), tr);
    assert.ok(!K.listaHtml(r, '/g', { trocando: 'good|DISCO' }).includes('kCod'), 'o mesmo SKU da outra empresa não abre o campo deste');
    const sv = K.listaHtml(r, '/g', { trocando: 'girassol|DISCO', salvando: true });
    assert.strictEqual((sv.match(/class="cs-bt" data-acao="k-(trocar|soltar|ok)"[^>]* disabled>/g) || []).length, 3, 'gravando: os três apagados ' + sv);
    assert.strictEqual(K.chaveDe({ empresa: 'good', sku: 'X' }), 'good|X');
    /* o sem casa: 🏠 Escolher abre o campo dele; a fixada dele que não vale */
    const sc = K.semCasaHtml({ sem_casa: [{ empresa: 'girassol', sku: 'LIXA', motivo: 'm', fixa_nao_vale: 'a casa fixada K-09 é área de defeito: vale a sugestão' }] }, { trocando: 'girassol|LIXA', salvando: true });
    assert.ok(sc.includes('<button type="button" class="cs-bt" data-acao="k-trocar" data-emp="girassol" data-sku="LIXA" title="Escolher a casa dele (fixada)" disabled>🏠 Escolher</button>') && sc.includes('id="kCod"') &&
      sc.includes('<div class="cs-av forte">⚠️ a casa fixada K-09 é área de defeito: vale a sugestão</div>'), sc);
    /* as notas: o que o 📌 faz; as fixadas que não leram, por empresa */
    const n = K.notasHtml({ inventario_terminado: true, empresas: [{ id: 'good', nome: 'GOOD', giro: null, fixas_erro: 'estragado <x>' }] });
    assert.ok(n.includes('<div class="rl-nota erro">⚠️ As casas fixadas da GOOD não leram (estragado &lt;x&gt;): vale a sugestão pros produtos dela, e fixar fica travado.</div>') &&
      n.includes('<b>📌 Fixar</b>: a casa fica onde você pôs até soltar — a sugestão não mexe nela, e a 📦 separação tira dela primeiro.'), n); }
  /* a tela: o POST, os botões e o Enter */
  { const html = require('../lib/checkout/painel/relatorios-galpao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(html.includes("const r = await api('/localizacao-casa-fixar', { empresa: emp || '', sku, codigo });") && html.includes("if (d.acao === 'k-soltar') { fixarCasa(d.emp, d.sku, ''); return; }"));
    assert.ok(html.includes("{ method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }"));
    assert.ok(/galpao-casas-fixas/.test(fs.readFileSync(path.join(raiz, 'docs/MODULOS.md'), 'utf8'))); }

  _fim = true;
  console.log('ok — 📌 a casa fixada: o arquivo de cada empresa (fixar, trocar, soltar, a de outro recusada, o estragado nunca vira "nenhuma"), a escolha (a fixada antes de tudo, em qualquer zona; a que não vale volta pra sugestão, dita), a rota (só o admin; planta, defeito, giro A/B; a casa de outro nas duas empresas; a vizinha fora: nada no escuro) e a aba (📌 fixada, Trocar, Soltar, Escolher, os avisos)');
})().catch((e) => { console.error(e); process.exit(1); });
