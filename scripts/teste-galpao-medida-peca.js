'use strict';
/* 01/01/2027 — 📏 A PEÇA SOLTA MEDIDA PELA EQUIPE. O dono: "Se precisar, manda medir novamente. Coloca na rotina de tarefas dos funcionários."
   O caso medido na produção: 4.801 folhas de lixa onde a conta, pela medida da embalagem de envio do Bling, dizia caber 222.
     A  a peça (lib/galpao-medida-peca): o que se grava, o que se recusa, o estranho, o produto reaproveitado, o arquivo que não lê;
     B  a conta (lib/galpao-palete): o monte de N peças vale como uma caixa de N;
     C  da contagem à tarefa e à tela: a tarefa nasce, a posição pede a medida, a equipe mede, a conta se acerta e a tarefa some;
     D  a rota: quem pode, o CSRF, a empresa vizinha; e o quadro da tela. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'medida-peca-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const M = require('../lib/galpao-medida-peca'), PL = require('../lib/galpao-palete');
const AG = Date.parse('2027-01-04T12:00:00Z');
const dir = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };

(async () => {
  /* ═══ A ═══ */
  { const d = dir('a'), ok = { id: 7, n: '100', medida: { l: '23', a: '5,5', p: 28 } };
    assert.deepStrictEqual([M.ler(d), M.daPeca(d, { sku: 'FOLHA', id: 7 })], [{ ok: true, skus: {}, historico: [] }, null]);
    for (const n of [0, '', null, '1,5', -1, 10001, 'x']) assert.deepStrictEqual([M.definir(d, 'FOLHA', Object.assign({}, ok, { n }), 'ana', AG).st], [400], 'quantas: ' + n);
    for (const medida of [null, { l: 1, a: 2 }, { l: 0, a: 1, p: 1 }, { l: 'x', a: 1, p: 1 }]) assert.strictEqual(M.definir(d, 'FOLHA', Object.assign({}, ok, { medida }), 'ana', AG).st, 400);
    assert.strictEqual(M.definir(d, ' ', ok, 'ana', AG).st, 400);
    assert.deepStrictEqual(M.definir(d, 'folha', ok, 'ana', AG), { ok: true, sku: 'FOLHA', n: 100, medida: { l: 23, a: 5.5, p: 28 } });
    assert.deepStrictEqual([M.daPeca(d, { sku: 'Folha', id: 7 }), M.daPeca(d, { sku: 'FOLHA' }), M.daPeca(d, { sku: 'FOLHA', id: 8 })], [{ l: 23, a: 5.5, p: 28, n: 100, equipe: true }, { l: 23, a: 5.5, p: 28, n: 100, equipe: true }, null], 'o SKU reaproveitado noutro produto não herda');
    assert.deepStrictEqual(M.paraTela(d, { sku: 'FOLHA', id: 7 }), { n: 100, medida: { l: 23, a: 5.5, p: 28 }, por: 'ana', em: '2027-01-04T12:00:00.000Z' });
    assert.strictEqual(M.definir(d, 'FOLHA', ok, 'bia', AG).igual, true);
    assert.ok(!('igual' in M.definir(d, 'FOLHA', Object.assign({}, ok, { n: 50 }), 'bia', AG)));
    assert.deepStrictEqual(M.ler(d).historico.map((h) => [h.por, h.de && h.de.n, h.para.n]), [['ana', null, 100], ['bia', 100, 100], ['bia', 100, 50]]);
    assert.strictEqual(M.texto({ n: 1, medida: { l: 2, a: 3.5, p: 4 } }), '1 peça = 2 × 3,5 × 4 cm');
    /* ainda não cabe ali: estranho, com o porquê; com o "medi de novo", grava (pode ser a contagem) */
    const contra = { tem: 4801, lugar: { largura: 103, fundo: 125, altura: 25.1 } }, x = M.definir(d, 'F2', { n: 10, medida: { l: 23, a: 10, p: 28 }, contra }, 'ana', AG);
    assert.deepStrictEqual([x.ok, x.st, x.confirmar.length, /as 4\.801 que estão aqui ainda não caberiam/.test(x.erro), M.ler(d).skus.F2], [false, 409, 1, true, undefined]);
    assert.strictEqual(M.definir(d, 'F2', { n: 10, medida: { l: 23, a: 10, p: 28 }, contra, confirmo: true }, 'ana', AG).ok, true);
    assert.strictEqual(M.ler(d).skus.F2.estranho, true);
    assert.strictEqual(M.definir(d, 'F3', { n: 100, medida: { l: 23, a: 1, p: 28 }, contra }, 'ana', AG).ok, true, 'cabendo, grava direto');
    /* o produto em 2+ volumes: a medida é a de cada caixa dele */
    assert.ok(require('../lib/produto-volumes').marcar(d, 'GH1T', 2, 'x', AG).ok);
    assert.deepStrictEqual([M.definir(d, 'GH1T', ok, 'ana', AG).st, M.precisaMedir(d, { sku: 'GH1T' }, { impossivel: true }), M.precisaMedir(d, { sku: 'GH1T-parte2' }, { impossivel: true })], [409, false, false]);
    assert.deepStrictEqual([M.precisaMedir(d, { sku: 'N' }, { impossivel: true }), M.precisaMedir(d, { sku: 'N' }, { impossivel: true, equipe: true }), M.precisaMedir(d, { sku: 'N' }, {}), M.precisaMedir(d, { sku: 'N' }, null)], [true, false, false, false]);
    /* não lê: vale a do Bling, ninguém é cobrado, e nada é gravado por cima */
    fs.writeFileSync(M.arquivo(d), '{ quebrado');
    assert.deepStrictEqual([M.ler(d).ok, M.daPeca(d, { sku: 'FOLHA' }), M.precisaMedir(d, { sku: 'N' }, { impossivel: true }), M.definir(d, 'FOLHA', ok, 'ana', AG).st, fs.readFileSync(M.arquivo(d), 'utf8')], [false, null, false, 500, '{ quebrado']);
    fs.writeFileSync(M.arquivo(d), JSON.stringify({ skus: { X: { n: 0, medida: { l: 1, a: 1, p: 1 } } } })); assert.strictEqual(M.ler(d).ok, false, 'um produto inválido: o arquivo não vale'); }

  /* ═══ B — 80 × 40 × 20 cm úteis ═══ */
  const medE = { 'A-13': { tipo: 'estante', prof: 40, niveis_med: [{ nivel: 1, largura: 80, livre: 20 + PL.FOLGA_BANDEJA }] } };
  const conta = (qtd, peca, o) => PL.capacidadeDoItem(medE, 'A-13-01-01', Object.assign({ sku: 'F', qtd, master: false }, o), null, undefined, peca);
  { const monte = { l: 20, a: 5, p: 20, n: 100, equipe: true }, c = conta(1000, monte);   /* (8 por camada × 4 camadas = 32 montes) */
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.monte, c.equipe, c.tem, 'impossivel' in c], [3200, 4, 8, 100, true, 1000, false]);
    assert.strictEqual(PL.ocupacaoDaPosicao([{ sku: 'F', capacidade: c }]).ocupacao, 0.313);
    assert.strictEqual(c.outro.caixas % 100 === 0 && c.outro.caixas === c.outro.camadas * c.outro.por_camada * 100, true, 'o outro jeito de empilhar também em peças');
    const um = conta(4, { l: 20, a: 20, p: 20, n: 1, equipe: true }); assert.deepStrictEqual([um.caixas, um.equipe, 'monte' in um], [8, true, false]);
    assert.deepStrictEqual([conta(3200, monte).impossivel, conta(3201, monte).impossivel], [undefined, true], 'o volume conta pela peça do monte');
    const cheia = conta(5000, monte), oc = PL.ocupacaoDaPosicao([{ sku: 'F', capacidade: cheia }]);
    assert.deepStrictEqual([oc.ocupacao, oc.motivo, oc.linhas[0].equipe], [null, 'contagem_ou_posicao', true], 'a equipe já mediu: é a contagem ou a posição');
    assert.strictEqual(conta(10, { l: 30, a: 30, p: 30, n: 100, equipe: true }), null, 'o monte maior que o lugar não diz que a peça não cabe: sem conta');
    assert.strictEqual(conta(10, { l: 30, a: 30, p: 50 }).caixas, 0, 'a peça do Bling que não cabe: como sempre');
    const mista = (peca) => conta(12, peca, { master: true, por_caixa: 2, medida: { l: 20, a: 20, p: 20 }, soltas: 10 }).soltas;
    assert.deepStrictEqual([mista(monte), mista({ l: 30, a: 30, p: 30, n: 100, equipe: true }), mista({ l: 20, a: 20, p: 20 })], [{ tem: 10, cabem: 3200 }, { tem: 10, cabem: null }, { tem: 10, cabem: null }], 'as soltas junto das caixas, pelo monte (o último: 10 de 20 cm passam do volume)');
    const E = require('../lib/checkout/painel/relatorio-espaco-galpao'), bl = conta(5000, { l: 10, a: 10, p: 10 });
    const rt = PL.retratoDoEspaco([{ endereco: 'A-13-01-01', sku: 'BLING', capacidade: bl }, { endereco: 'B-01-01-01', sku: 'EQUIPE', capacidade: cheia }]), nf = E.naoFechamHtml(rt, '');
    assert.deepStrictEqual(rt.nao_fecham.map((l) => l.sku), ['EQUIPE', 'BLING'], 'a que a equipe já mediu dá pra conferir: vem antes');
    assert.ok(nf.includes('a equipe já mediu: confira a contagem ou a medida da posição') && nf.includes('(📋 tarefa: medir)') && E.notasHtml(rt).includes('1 com mais peças do que o espaço comporta, mesmo com a medida da equipe')); }

  /* ═══ C ═══ */
  const cache = dir('cache'), G = require('../lib/galpao-enderecos'), GM = require('../lib/galpao-medidas');
  process.env.ESTOQUE_DATA_DIR = process.env.ESTOQUE_DATA_DIR || path.join(tmp, 'enderecos');
  const P1 = 'A-13-01-01', P2 = 'A-13-02-01', ehDefeito = (e) => /^K-/.test(e);
  const buscar0 = G.buscar, listar0 = G.listar, todas0 = GM.todas;
  const CAD = [P1, P2].map((codigo) => ({ codigo }));
  G.buscar = (c) => { const e = CAD.find((x) => x.codigo === String(c).trim().toUpperCase()); return { ok: true, codigo: c, endereco: e || null }; };
  G.listar = () => ({ ok: true, enderecos: CAD });
  let quebra = false;
  GM.todas = () => { if (quebra) throw new Error('arquivo'); return { ok: true, medidas: { 'A-13': { tipo: 'estante', prof: 40, niveis_med: [1, 2].map((nivel) => ({ nivel, largura: 80, livre: 22 })) } } }; };
  const est = require('../lib/galpao-estoque').criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  const por = (endereco, sku, id, qtd, o) => { const r = est.definir(Object.assign({ endereco, sku, id, qtd, master: false, quem: 'lucas', agora: AG }, o)); assert.ok(r.ok, r.erro); };
  require('../lib/galpao-catalogo').importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
    ['1', 'FOLHA', '20', '2', '20', 'Centímetro'], ['2', 'PINO', '10', '10', '10', 'Centímetro'], ['3', 'CABE', '10', '10', '10', 'Centímetro'], ['4', 'CAIXA', '10', '10', '10', 'Centímetro']], { quando: AG });
  por(P1, 'FOLHA', 1, 900); por(P2, 'FOLHA', 1, 2000);   /* (cabem 80; a pior é a P2) */
  por(P2, 'PINO', 2, 70); por(P1, 'CABE', 3, 64); por(P1, 'CAIXA', 4, 2000, { master: true, por_caixa: 100, medida: { l: 20, a: 20, p: 20 } });
  const blings = [], marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), pre = '/girassol-backup-offline';
  const ctx = { prefixo: pre, marca, CACHE_DIR: cache, empresaId: 'girassol', readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async (c) => { blings.push(c); return { ok: false, status: 404 }; }, ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito, vizinha: () => null };
  const local = require('../lib/checkout/rotas-galpao-local').criar(ctx);
  const tarefas = (medir) => require('../lib/checkout/rotas-galpao-tarefas').criar(Object.assign({}, ctx, { medir }));
  const fila = tarefas(() => local.medirPecasParaTarefas());
  const ver = async (h, cam, cookie) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: cookie || 'lucas' } }, res, new URL('http://x' + pre + cam), 'GET'); return res.o; };
  const doMedir = async (h) => { const o = await ver(h || fila, '/galpao-tarefas'); return { t: o.tarefas.filter((t) => t.tipo === 'medir'), avisos: o.avisos.filter((a) => a.includes('📏 medir')) }; };
  assert.deepStrictEqual(local.medirPecasParaTarefas(), { ok: true, itens: [{ sku: 'FOLHA', endereco: P2, tem: 2000, cabem: 80 }, { sku: 'PINO', endereco: P2, tem: 70, cabem: 64 }] }, 'uma por produto, na posição onde mais erra; a que cabe e a caixa master ficam fora');
  let f = await doMedir();
  assert.deepStrictEqual([f.t.map((t) => [t.id, t.prioridade, t.titulo, t.posicao, t.link]), f.avisos], [[['sis:mm:' + P2 + '|FOLHA', 'verde', 'Medir FOLHA em ' + P2, P2, pre + '/localizacao?pos=' + P2], ['sis:mm:' + P2 + '|PINO', 'verde', 'Medir PINO em ' + P2, P2, pre + '/localizacao?pos=' + P2]], []]);
  assert.ok(f.t[0].detalhe.includes('tem 2.000 onde a conta diz que cabem 80') && f.t[0].detalhe.includes('vale só no galpão'), f.t[0].detalhe);
  const item = async (pos, sku) => (await ver(local, '/localizacao-ver?codigo=' + pos)).itens.find((x) => x.sku === sku);
  let x = await item(P2, 'FOLHA');
  assert.deepStrictEqual([x.medir_peca, 'medida_peca' in x, x.capacidade.impossivel], [true, false, true]);
  x = await item(P1, 'CABE'); assert.deepStrictEqual(['medir_peca' in x, 'medida_peca' in x], [false, false]);
  x = await item(P1, 'CAIXA'); assert.ok(!('medir_peca' in x));
  /* a equipe mede: 100 folhas = 20 × 1 × 20 */
  const rota = require('../lib/checkout/rotas-galpao-medida-peca').criar(Object.assign({}, ctx, { empresa: 'girassol' }));
  const manda = async (corpo, o) => { const res = {}; const r = await rota(Object.assign({ headers: Object.assign({ cookie: 'lucas', host: 'x', origin: 'http://x', 'content-type': 'application/json' }, o && o.headers) , method: (o && o.metodo) || 'POST', corpo }), res, new URL('http://x' + pre + ((o && o.cam) || '/galpao-medida-peca')), (o && o.metodo) || 'POST'); return r === false ? false : [res.st, res.o]; };
  assert.deepStrictEqual(await manda({ sku: 'FOLHA', id: 1, n: '100', medida: { l: '20', a: '1', p: '20' } }), [200, { ok: true, sku: 'FOLHA', n: 100, medida: { l: 20, a: 1, p: 20 } }]);
  f = await doMedir(); assert.deepStrictEqual(f.t.map((t) => t.sku), ['PINO'], '⚠️ medida: a tarefa some, nas duas posições do produto');
  x = await item(P2, 'FOLHA');
  assert.deepStrictEqual([x.medir_peca, x.medida_peca, x.capacidade.caixas, x.capacidade.monte], [undefined, { n: 100, medida: { l: 20, a: 1, p: 20 }, por: 'lucas', em: '2027-01-04T12:00:00.000Z' }, 16000, 100], 'a conta agora é a do monte: 8 × 20 camadas × 100');
  { const o = await ver(local, '/localizacao-espaco', 'chefe'); assert.deepStrictEqual(o.itens.filter((i) => i.sku === 'FOLHA').map((i) => i.capacidade.caixas), [16000, 16000]); }
  /* mediu e ainda não fecha: a tarefa não volta (é a contagem ou a posição — o relatório diz) */
  assert.strictEqual((await manda({ sku: 'PINO', id: 2, n: 1, medida: { l: 11, a: 11, p: 11 }, contra: x.capacidade && { tem: 70, lugar: x.capacidade.lugar } }))[0], 409);
  assert.strictEqual((await manda({ sku: 'PINO', id: 2, n: 1, medida: { l: 11, a: 11, p: 11 }, contra: { tem: 70, lugar: x.capacidade.lugar }, confirmo: true }))[0], 200);
  f = await doMedir(); assert.deepStrictEqual(f.t, [], 'ninguém é cobrado duas vezes pela mesma medida');
  x = await item(P2, 'PINO'); assert.deepStrictEqual([x.medir_peca, x.medida_peca.n, x.capacidade.impossivel, x.capacidade.equipe], [undefined, 1, true, true]);
  /* (Codex #2777) o monte mais alto que o vão: a conta não sai, mas a medida guardada continua à vista pra corrigir */
  assert.strictEqual((await manda({ sku: 'PINO', id: 2, n: 500, medida: { l: 20, a: 300, p: 300 } }))[0], 200);
  x = await item(P2, 'PINO'); assert.deepStrictEqual([!!(x.capacidade && x.capacidade.caixas), x.medida_peca && x.medida_peca.n, 'medir_peca' in x], [false, 500, false], 'sem conta, a linha com o "Medir de novo" fica');
  assert.ok(require('../lib/checkout/painel/medida-peca-galpao') && !('medida_peca' in await item(P1, 'CAIXA')), 'a caixa fechada não mostra a da peça');
  /* o que não lê vira aviso, nunca "nada pra medir" calado */
  quebra = true; assert.deepStrictEqual(local.medirPecasParaTarefas(), { ok: false, erro: 'as medidas das posições não leram' }); f = await doMedir(); quebra = false;
  assert.deepStrictEqual([f.t, f.avisos], [[], ['as peças pra 📏 medir não carregaram: as medidas das posições não leram']]);
  { const bom = fs.readFileSync(M.arquivo(cache), 'utf8'); fs.writeFileSync(M.arquivo(cache), 'x'); assert.strictEqual(local.medirPecasParaTarefas().ok, false); fs.writeFileSync(M.arquivo(cache), bom); }
  /* no máximo 10 por vez; a da área de defeito não entra; a função que cai vira aviso */
  { const vinte = Array.from({ length: 20 }, (_, i) => ({ sku: 'S' + i, endereco: i ? P1 : 'K-01-01-01', tem: 9, cabem: 1 }));
    f = await doMedir(tarefas(async () => ({ ok: true, itens: vinte }))); assert.deepStrictEqual(f.t.map((t) => t.sku).sort(), vinte.slice(1, 11).map((v) => v.sku).sort());
    f = await doMedir(tarefas(() => { throw new Error('caiu'); })); assert.deepStrictEqual(f.avisos, ['as peças pra 📏 medir não carregaram: caiu']); }
  assert.deepStrictEqual(blings.filter((c) => /produtos\/\d+$/.test(c)), [], 'nada foi ao cadastro do Bling');

  /* ═══ D ═══ */
  const bom = { sku: 'Y', n: 2, medida: { l: 5, a: 5, p: 5 } };
  assert.strictEqual(await manda(bom, { cam: '/outra' }), false);
  assert.deepStrictEqual([(await manda(bom, { headers: { cookie: '' } }))[0], (await manda(bom, { metodo: 'GET' }))[0], (await manda(bom, { headers: { origin: 'http://fora.com', 'sec-fetch-site': 'cross-site' } }))[0], (await manda(null))[0], (await manda([]))[0]], [401, 405, 403, 400, 400]);
  assert.ok(!M.ler(cache).skus.Y, 'nenhuma das recusadas gravou');
  const V = require('../lib/checkout/galpao-vizinha'), de0 = V.de, recebido = [];
  V.de = () => ({ id: 'good', catalogo: { definirMedidaPeca: (...a) => { recebido.push(a); return { ok: true, sku: 'Y', n: 2, medida: bom.medida }; } } });
  assert.deepStrictEqual([(await manda(Object.assign({ empresa: 'good' }, bom)))[0], (await manda(Object.assign({ empresa: 'ambtotal' }, bom)))[0], recebido.length, recebido[0][0], recebido[0][2], !!M.ler(cache).skus.Y], [200, 409, 1, 'Y', 'lucas', false], 'o da vizinha grava no registro DELA');
  V.de = de0;
  /* o quadro: o que aparece, o que a pessoa esquece, e o envio */
  const MP = require('../lib/checkout/painel/medida-peca-galpao'), src = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/medida-peca-galpao.js'), 'utf8');
  global.esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); global.quando = () => '04/01 09:00';
  const falta = { sku: 'F', id: 9, qtd: 4801, medir_peca: true, empresa: 'good', capacidade: { tem: 4801, caixas: 222, lugar: { largura: 1, fundo: 1, altura: 1 } } }, ja = { sku: 'F', qtd: 5, medida_peca: { n: 1000, medida: { l: 23, a: 5.5, p: 28 }, por: '<b>', em: 'x' } };
  assert.deepStrictEqual([MP.card({ sku: 'X', qtd: 3 }, false), MP.card(falta, true), MP.card(Object.assign({}, falta, { qtd: 0 }), false)], ['', '', '']);
  assert.ok(MP.card(falta, false).includes('caberiam 222 aqui, e tem 4.801') && MP.card(falta, false).includes('não muda o Bling nem o frete') && MP.card(ja, false).includes('1.000 peças = 23 × 5,5 × 28 cm · &lt;b&gt;, 04/01 09:00') && MP.card(ja, false).includes('data-acao="mp-editar"'));
  assert.deepStrictEqual([MP.doCampo({ l: 1, a: 1, p: 1 }).campo, MP.doCampo({ n: '0', l: 1, a: 1, p: 1 }).campo, MP.doCampo({ n: 2, l: 1, a: '', p: 1 }), MP.doCampo({ n: 2, l: 1, a: 1, p: '1,55' }).campo, MP.doCampo({ n: ' 2 ', l: '1,5', a: 1, p: 1 })],
    ['n', 'n', { erro: 'Falta a ALTURA do monte em centímetros, uma casa depois da vírgula no máximo (ex.: 30,5).', campo: 'a' }, 'p', { corpo: { n: '2', medida: { l: '1.5', a: '1', p: '1' } } }]);
  { const cp = {}, campo = (k) => cp[k] || (cp[k] = { value: '', textContent: '', hidden: true, focus() { this.foco = true; } }), b = { querySelector: campo, className: '', innerHTML: '' }, idas = [], ditos = [], voltas = [];
    let responde = async () => ({ ok: true });
    const C = { atual: { itens: [falta], endereco: { codigo: P1 } }, vezTela: 1, $: () => ({ querySelector: (s) => (s === '.item[data-i="0"] .mp-card' ? b : null) }), api: async (u, c) => { idas.push([u, c]); return responde(); }, dono: (q) => (q.empresa ? { empresa: q.empresa } : {}),
      recarregar: async (...a) => { voltas.push(a); }, umEnvio: (fn) => fn(), msg: (...a) => ditos.push(a) };
    for (const k of Object.keys(C)) global[k] = C[k];
    MP.acao('mp-salvar', 0); assert.ok(/Quantas peças/.test(cp['.mp-diz'].textContent) && cp['.mp-n'].foco && !idas.length, 'sem preencher: diz o que falta, não manda');
    cp['.mp-n'].value = '100'; cp['.mp-l'].value = '23'; cp['.mp-a'].value = '5,5'; cp['.mp-p'].value = '28';
    responde = async () => { const e = new Error('ainda não caberiam'); e.resposta = { confirmar: ['x'] }; throw e; };
    await MP.acao('mp-salvar', 0); assert.deepStrictEqual([cp['.mp-diz'].textContent, cp['[data-acao="mp-confirmo"]'].hidden, voltas.length], ['⚠️ ainda não caberiam', false, 0]);
    responde = async () => ({ ok: true });
    await MP.acao('mp-confirmo', 0);
    assert.deepStrictEqual(idas.map((q) => q[1].confirmo), [undefined, true]);
    assert.deepStrictEqual(idas[1], ['/galpao-medida-peca', { sku: 'F', id: 9, n: '100', medida: { l: '23', a: '5.5', p: '28' }, contra: { tem: 4801, lugar: falta.capacidade.lugar }, empresa: 'good', confirmo: true }]);
    assert.deepStrictEqual([voltas.length, voltas[0][2], voltas[0][0].includes('vale só no galpão')], [1, P1, true]);
    responde = async () => { global.vezTela = 2; throw new Error('sem rede'); };
    await MP.acao('mp-salvar', 0); assert.ok(ditos.length === 1 && /NÃO foi gravada/.test(ditos[0][1]), 'saiu da posição no meio: o aviso diz que não gravou'); }
  const pag = require('../lib/checkout/painel/localizacao').renderizar(marca, {});
  assert.ok(pag.includes(src) && pag.includes('MedidaPeca.card(x, atual.defeito)') && pag.includes("a.indexOf('mp-') === 0) MedidaPeca.acao(a, i);"));
  { const cx = { esc: global.esc, MedidaCaixa: { texto: () => 'M' }, CAP_PORQUE: {} }, i0 = pag.indexOf('const capTag = '), i1 = pag.indexOf('\n};', i0) + 3; assert.ok(i0 > 0 && i1 > i0);
    const T = new Function('esc', 'MedidaCaixa', 'CAP_PORQUE', pag.slice(i0, i1) + 'return capTag;')(cx.esc, cx.MedidaCaixa, cx.CAP_PORQUE);
    assert.ok(T({ caixas: 3200, tem: 1000, camadas: 4, por_camada: 8, fonte: 'unidade', caixa: {}, monte: 100, equipe: true }).includes('do produto M (o monte de 100 peças, medido pela equipe)">🧱 cabem 3200 un. · tem 1000<') && T({ caixas: 8, camadas: 1, por_camada: 8, fonte: 'unidade', caixa: {}, equipe: true }).includes('(medida pela equipe)') && T({ caixas: 8, camadas: 1, por_camada: 8, fonte: 'unidade', caixa: {} }).includes('(medida do Bling)')); }
  /* o SKU trocado no Bling leva a medida junto */
  assert.ok(/\['galpao-medida-peca\.json', 'skus'\]/.test(fs.readFileSync(path.join(raiz, 'lib/galpao-sku-trocado.js'), 'utf8')));
  G.buscar = buscar0; G.listar = listar0; GM.todas = todas0;
  _fim = true;
  console.log('ok — 📏 a peça solta medida pela equipe: a tarefa nasce da conta impossível, o monte vira a medida (só no WMS), a conta se acerta e a tarefa some; o que não lê avisa');
})().catch((e) => { console.error(e); process.exit(1); });
