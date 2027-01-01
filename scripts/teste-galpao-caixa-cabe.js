'use strict';
/* 01/01/2027 — 📦 CABE? O AVISO NA HORA DE LANÇAR. 200 pacotes de 10 lixas viraram "20 caixas de 10" numa posição onde elas ocupariam várias vezes o espaço
   (scripts/teste-galpao-caixas-conferir acha as que já entraram; aqui, a pergunta vem antes de gravar).
     A  a conta (lib/galpao-caixas-conferir › aoLancar): avisa só quem estoura; o erro do outro não cai em quem lança certo; o que não se sabe não pergunta;
     B  a rota: a posição, a área de defeito, as medidas que não leem, a empresa vizinha;
     C  a tela: a pergunta, o sim, o não, a tela que mudou, o Enter repetido; e os três lugares que lançam. (A 🗃️ Caixa master pendente: teste-galpao-caixa-pendente e
        teste-galpao-caixa-sem-medida.) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-cabe-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const C = require('../lib/galpao-caixas-conferir');
const AG = Date.parse('2027-01-04T12:00:00Z'), M = { l: 20, a: 20, p: 20 }, P1 = 'A-13-01-01', P2 = 'A-13-02-01';
/* 80 × 40 × 20 cm úteis = 8 caixas de 20 cm */
const meds = (o) => ({ 'A-13': Object.assign({ tipo: 'estante', prof: 40, niveis_med: [1, 2].map((nivel) => ({ nivel, largura: 80, livre: 22 })) }, o) });

(async () => {
  /* ═══ A ═══ */
  const cx = (sku, n) => ({ sku, qtd: n * 10, master: true, por_caixa: 10, medida: M }), q = (o) => C.aoLancar(Object.assign({ medidas: meds(), endereco: P1, itens: [], sku: 'N', caixas: 20, medida: M }, o));
  assert.deepStrictEqual([q(), q({ caixas: 10 }), q({ caixas: 11 }), q({ caixas: '11', medida: { l: '20', a: '20', p: '20' } })], [{ vezes: 2.5, caixas: 20 }, null, { vezes: 1.4, caixas: 11 }, { vezes: 1.4, caixas: 11 }], 'até 1,25 vez, não pergunta; o número que vem da tela é texto');
  assert.deepStrictEqual([q({ caixas: 1, medida: { l: 200, a: 200, p: 200 } }), q({ caixas: 1.5 }), q({ caixas: 'x' }), q({ medida: null }), q({ medida: { l: 0, a: 1, p: 1 } }), q({ medidas: null }), q({ medidas: meds({ situacao: 'conferir' }) }), C.aoLancar(null)], Array(8).fill(null), 'uma caixa só, ou o que não se sabe');
  assert.deepStrictEqual(q({ itens: [cx('A', 8)], caixas: 4 }), { vezes: 1.5, caixas: 4 }, 'somado ao que ainda cabia, estoura');
  assert.strictEqual(q({ itens: [cx('A', 30)], caixas: 4 }), null, 'a posição já estava estourada pelo outro: quem lança certo não é cobrado');
  assert.strictEqual(q({ itens: [cx('A', 30)], caixas: 11 }).caixas, 11, 'mas o que sozinho não cabe, avisa');
  assert.deepStrictEqual([q({ itens: [cx('n', 8)], caixas: 4 }), q({ itens: [cx('n', 8)], caixas: 4, somar: true })], [null, { vezes: 1.5, caixas: 4 }], 'o total substitui o que estava; a caixa que chega soma');

  /* ═══ B ═══ */
  const cache = path.join(tmp, 'cache'); fs.mkdirSync(cache);
  const G = require('../lib/galpao-enderecos'), GM = require('../lib/galpao-medidas'), buscar0 = G.buscar, listar0 = G.listar, todas0 = GM.todas, CAD = [P1, P2, 'K-01-01-01'].map((codigo) => ({ codigo }));
  G.buscar = (c) => ({ ok: true, codigo: c, endereco: CAD.find((x) => x.codigo === String(c).trim().toUpperCase()) || null }); G.listar = () => ({ ok: true, enderecos: CAD });
  let quebra = false; GM.todas = () => { if (quebra) throw new Error('arquivo'); return { ok: true, medidas: Object.assign(meds(), { 'K-01': meds()['A-13'] }) }; };
  const est = require('../lib/galpao-estoque').criar({ arquivo: path.join(cache, 'galpao-estoque.json') }); assert.ok(est.definir({ endereco: P1, sku: 'A', qtd: 80, master: true, por_caixa: 10, medida: M, quem: 'l', agora: AG }).ok);
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), pre = '/girassol-backup-offline', visto = [];
  const viz = { id: 'good', nome: 'GOOD', local: { atender: async (...a) => { visto.push(a); return { st: 200, corpo: { ok: true, demais: { vezes: 9, caixas: 2 } } }; } } };
  const ctx = { prefixo: pre, marca, CACHE_DIR: cache, empresaId: 'girassol', readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
    readBody: async (r) => r.corpo, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: () => viz };
  const local = require('../lib/checkout/rotas-galpao-local').criar(ctx);
  const ver = async (cam, cookie) => { const res = { writeHead() {}, end() {} }; await local({ headers: { cookie: cookie == null ? 'lucas' : cookie } }, res, new URL('http://x' + pre + '/localizacao-caixa-cabe?' + cam), 'GET'); return [res.st, res.o && res.o.demais]; };
  const r = 'caixas=4&l=20&a=20&p=20';
  assert.deepStrictEqual([await ver('codigo=' + P1 + '&sku=N&' + r), await ver('codigo=' + P1 + '&sku=a&' + r), await ver('codigo=' + P1 + '&sku=a&somar=1&' + r), await ver('codigo=' + P2 + '&sku=N&' + r)], [[200, { vezes: 1.5, caixas: 4 }], [200, null], [200, { vezes: 1.5, caixas: 4 }], [200, null]]);
  assert.deepStrictEqual([await ver('codigo=K-01-01-01&sku=N&caixas=40&l=20&a=20&p=20'), await ver('codigo=Z-01-01-01&sku=N&caixas=40&l=20&a=20&p=20'), await ver(''), (await ver('codigo=' + P1, ''))[0]], [[200, null], [200, null], [200, null], 401], 'a área de defeito, a posição que não existe, sem dados: não pergunta');
  quebra = true; assert.deepStrictEqual(await ver('codigo=' + P1 + '&sku=N&caixas=40&l=20&a=20&p=20'), [200, null], 'as medidas que não leem: não se sabe'); quebra = false;
  assert.deepStrictEqual([await ver('codigo=' + P1 + '&sku=DELA&empresa=good&' + r), visto.map((a) => a[1])], [[200, { vezes: 9, caixas: 2 }], ['/localizacao-caixa-cabe']], 'o produto da vizinha: quem responde é ela');

  /* ═══ C ═══ */
  const CC = require('../lib/checkout/painel/caixa-cabe-galpao'), src = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/caixa-cabe-galpao.js'), 'utf8'), idas = [], api = (o) => async (u) => { idas.push(u); if (o instanceof Error) throw o; return o; };
  const o = { codigo: P1, sku: 'A B', caixas: 20, medida: { l: 46, a: 24.5, p: 64 } };
  assert.deepStrictEqual([await CC.ver(api({ ok: true, demais: { vezes: 2, caixas: 20 } }), o, '&empresa=good'), await CC.ver(api({ ok: true, demais: null }), Object.assign({}, o, { somar: true }), ''), await CC.ver(api(new Error('rede')), o), await CC.ver(api({}), o)], [{ vezes: 2, caixas: 20 }, null, null, null]);
  assert.deepStrictEqual(idas.slice(0, 2), ['/localizacao-caixa-cabe?codigo=A-13-01-01&sku=A%20B&caixas=20&l=46&a=24.5&p=64&empresa=good', '/localizacao-caixa-cabe?codigo=A-13-01-01&sku=A%20B&caixas=20&l=46&a=24.5&p=64&somar=1']);
  idas.length = 0; assert.deepStrictEqual([await CC.ver(api({}), Object.assign({}, o, { caixas: 1 })), await CC.ver(api({}), Object.assign({}, o, { medida: null })), idas.length], [null, null, 0]);
  assert.strictEqual(CC.frase({ vezes: 2.5, caixas: 20 }, 10, P1), '20 caixas de 10 peças, com essa medida, deixariam a A-13-01-01 com 2,5 vezes o espaço que ela tem. Confira as peças por caixa: é quanto vem na caixa grande fechada, não no pacote do produto.');
  const pag = require('../lib/checkout/painel/localizacao').renderizar(marca, {}), i0 = pag.indexOf('async function caixaPode('), i1 = pag.indexOf('\n}\n', i0) + 2; assert.ok(i0 > 0 && i1 > i0 && pag.includes(src));
  const T = { vezTela: 1, demais: { vezes: 2.5, caixas: 20 }, dialogo: null, perdidos: [], ocupado: false, vistas: 0 };
  const pode = new Function('T', 'CaixaCabe', 'esc', `const api = null, donoUrl = () => '', naoFoi = (...a) => T.perdidos.push(a), htmlProdutoCaixa = () => '', perguntar = (d) => { T.dialogo = d; },
    umEnvio = async (f) => { if (T.ocupado) return; T.ocupado = true; try { await f(); } finally { T.ocupado = false; } };
    ${pag.slice(i0, i1).replace(/\bvezTela\b/g, 'T.vezTela')}; return caixaPode;`)(T, { ver: async (a, d) => { T.vistas++; T.pedido = d; await null; if (T.muda) T.vezTela = 2; return T.demais; }, frase: CC.frase }, (s) => s);
  const chama = (n) => pode({ sku: 'A' }, P1, n == null ? 20 : n, 10, M, false, 1), folga = () => new Promise((ok) => setImmediate(ok));
  assert.deepStrictEqual([await chama(1), T.vistas], [true, 0]);
  let p = chama(); await folga(); assert.deepStrictEqual([T.dialogo.titulo, T.dialogo.sim, T.dialogo.html.includes('2,5 vezes o espaço'), T.pedido], ['📦 São mesmo 20 caixas?', '✅ São 20 caixas mesmo', true, { codigo: P1, sku: 'A', caixas: 20, medida: M, somar: false }]); T.dialogo.feito(); assert.strictEqual(await p, true);
  p = chama(); await folga(); T.dialogo.nao(); assert.strictEqual(await p, false, 'voltou pra corrigir: não grava');
  p = chama(); await folga(); T.vezTela = 2; T.dialogo.feito(); assert.deepStrictEqual([await p, T.perdidos.length], [false, 1], 'a tela mudou com a pergunta aberta'); T.vezTela = 1;
  T.demais = null; T.dialogo = null; assert.deepStrictEqual(await Promise.all([chama(), chama()]), [true, false], 'o Enter repetido não lança duas vezes'); assert.strictEqual(T.dialogo, null);
  T.muda = true; assert.deepStrictEqual([await chama(), T.perdidos.length], [false, 2], 'a tela mudou durante a conta');
  for (const t of ['if (master && !comCod && !(await caixaPode(p, cod, (qtd - sol.soltas) / pc, pc, md, false, vez))) return;', 'if (master && !(await caixaPode(x, cod, (qtd - sol.soltas) / pc, pc, md, false, vez))) return;', 'if (!(await caixaPode(p, pos, quantas, pecas, medida, true, vez))) return;']) assert.strictEqual(pag.split(t).length, 2, 'os três lugares que lançam perguntam antes: ' + t);
  assert.ok(require('../lib/checkout/painel/caixa-pendente').renderizar(marca, {}).includes(src));
  G.buscar = buscar0; G.listar = listar0; GM.todas = todas0;
  _fim = true;
  console.log('ok — 📦 cabe? as caixas que não caberiam na posição são perguntadas antes de gravar; a pessoa decide, e o que não se sabe não atrapalha');
})().catch((e) => { console.error(e); process.exit(1); });
