'use strict';
/* scripts/teste-galpao-caixa-sem-medida.js — 📏 A CAIXA MASTER SEM MEDIDA, PRO DIA SEM TAREFA (10/12/2026 — WMS v145). O dono: "as
   q já contaram deixa pra lá. Vc pode deixar uma atividade por fazer disso, pra um dia q o estoquista não tenha mais tarefa por
   fazer. Aí pega o palete, as cxs master e etiqueta e mede elas, as q não tiverem tal informação". Prova, com as peças de produção:
   A. lib/galpao-estoque: a lista (a caixa master sem a medida ou sem as peças por caixa — não a com código, não a pendente, não o
      "não") e o completar sem recontar (medirCaixa): a versão que a lista mostrou, caixas inteiras, a trava, o desfazer;
   B. a rota (rotas-galpao-local), com as duas empresas do galpão: a lista das duas (fora a área de defeito), o completar na dona;
   C. a tela 🗃️ Caixa master pendente: a seção fechada não pede nada; aberta, a lista; o 📏 Medir, o salvar, os erros. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-sem-medida-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const tela = require('../lib/checkout/painel/caixa-pendente');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 40, a: 30, p: 20 }, M2 = { l: 50, a: 35, p: 25 };

(async () => {
  /* ═══ A — lib/galpao-estoque ═══ */
  { let t = Date.UTC(2026, 11, 10, 18, 0, 0);
    const agora = () => (t += 1000);
    const arq = path.join(tmp, 'a-estoque.json');
    const e = GE.criar({ arquivo: arq });
    const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
    const def = (end, sku, qtd, extra) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'ana', agora: agora() }, extra || {})));
    const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);
    const lista = () => ok(e.caixasSemMedida()).itens.map((x) => x.endereco + ':' + x.sku + ':' + x.qtd + ':' + x.falta.join('+') + ':' + (x.por_caixa || '') + ':' + (x.medida ? x.medida.l : ''));
    /* o contado como caixa master ANTES da medida obrigatória (o Sim sem medida; o de antes de 05/12, sem as peças por caixa) */
    def('B-01-01-01', 'P1', 20, { master: true, por_caixa: 10 });
    def('A-01-01-01', 'P2', 12, { master: true });
    def('A-01-01-01', 'P3', 8, { master: true, por_caixa: 4, medida: M1 });   /* (completa: fora) */
    def('A-01-01-02', 'P4', 6, { master: false });   /* (o Não: fora) */
    def('A-01-01-03', 'P5', 5);   /* (a pendente: é da outra lista) */
    ok(e.guardarCaixa({ caixa: 'CXM-000001', endereco: 'A-01-01-04', de: '', conteudo: { sku: 'P6', pecas: 9, medida: M2 }, quem: 'ana', agora: agora() }));   /* (a com código: tem a dela) */
    def('C-01-01-01', 'P2', 6, { master: true, por_caixa: 3, medida: M2 });   /* (o P2 com a medida conhecida em outra posição) */
    def('E-01-01-01', 'P7', 9, { master: true, medida: M1 });   /* (com a medida, sem as peças por caixa) */
    assert.deepStrictEqual(lista(), ['A-01-01-01:P2:12:medida+por_caixa:3:50', 'B-01-01-01:P1:20:medida:10:', 'E-01-01-01:P7:9:por_caixa::40'], 'só a master sem a medida ou sem as peças por caixa, na ordem do endereço — com a última conhecida do produto');
    { const x = ok(e.caixasSemMedida()).itens[0];
      assert.deepStrictEqual(Object.keys(x).sort(), ['contado_em', 'ean', 'endereco', 'falta', 'id', 'img', 'medida', 'nome', 'por_caixa', 'qtd', 'sku'], 'o que a tela precisa'); }
    const v = (end, sku) => { const x = item(end, sku); return { qtd: x.qtd, contado_em: x.contado_em }; };
    const med = (o) => e.medirCaixa(Object.assign({ quem: 'bia', agora: agora() }, o));
    /* o torto: nada muda */
    const antes = fs.readFileSync(arq, 'utf8');
    for (const [o, re] of [[{ endereco: '', sku: 'P1', por_caixa: 10, medida: M1 }, /^falta a posição$/], [{ endereco: 'B-01-01-01', sku: '', por_caixa: 10, medida: M1 }, /SKU/],
      [{ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 1, medida: M1 }, /^peças por caixa inválida/], [{ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10 }, /^a medida da caixa master/],
      [{ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10, medida: { l: 40 } }, /^a medida da caixa master/],
      [Object.assign({ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 3, medida: M1 }, v('B-01-01-01', 'P1')), /^20 peças não fecham caixas de 3/],
      [{ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10, medida: M1, qtd: 19, contado_em: v('B-01-01-01', 'P1').contado_em }, /contado ou mexido em B-01-01-01 depois que a lista abriu \(agora 20\)/],
      [{ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10, medida: M1, qtd: 20, contado_em: null }, /contado ou mexido/],
      [Object.assign({ endereco: 'A-01-01-01', sku: 'P3', por_caixa: 4, medida: M1 }, v('A-01-01-01', 'P3')), /já foi medida/],
      [Object.assign({ endereco: 'A-01-01-02', sku: 'P4', por_caixa: 2, medida: M1 }, v('A-01-01-02', 'P4')), /já foi medida \(ou mudou\)/],
      [Object.assign({ endereco: 'A-01-01-04', sku: 'P6', por_caixa: 3, medida: M1 }, v('A-01-01-04', 'P6')), /já foi medida/],
      [{ endereco: 'A-09-09-09', sku: 'P1', por_caixa: 10, medida: M1, qtd: 20 }, /não está mais contado em A-09-09-09/]]) {
      const r = med(o);
      assert.ok(r.ok === false && re.test(r.erro), JSON.stringify(o) + ' → ' + JSON.stringify(r));
    }
    assert.strictEqual(med(Object.assign({ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10 }, v('B-01-01-01', 'P1'))).falta_medida, true);
    assert.ok(e.travar('P1'));
    assert.strictEqual(med(Object.assign({ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10, medida: M1 }, v('B-01-01-01', 'P1'))).travado, true);
    e.soltar('P1');
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'nada gravado');
    /* completou: só a medida e as peças por caixa mudam (a quantidade, quem contou e a foto do Bling ficam) — e vira a última conhecida */
    const era = item('B-01-01-01', 'P1');
    let r = ok(med(Object.assign({ endereco: 'B-01-01-01', sku: 'P1', por_caixa: '10', medida: { l: '40,5', a: '30', p: '20' } }, v('B-01-01-01', 'P1'))));
    assert.deepStrictEqual(item('B-01-01-01', 'P1'), Object.assign({}, era, { por_caixa: 10, medida: { l: 40.5, a: 30, p: 20 } }), 'só a medida e as peças por caixa');
    assert.deepStrictEqual([r.item.endereco, ok(e.caixaDe('P1')).por_caixa, ok(e.caixaDe('P1')).medida], ['B-01-01-01', 10, { l: 40.5, a: 30, p: 20 }]);
    r = ok(med(Object.assign({ endereco: 'A-01-01-01', sku: 'P2', por_caixa: 4, medida: M2 }, v('A-01-01-01', 'P2'))));
    r = ok(med(Object.assign({ endereco: 'E-01-01-01', sku: 'P7', por_caixa: 3, medida: M1 }, v('E-01-01-01', 'P7'))));
    assert.deepStrictEqual(lista(), [], 'tudo medido');
    /* o ↩️ Desfazer guardado do produto (a contagem de antes) devolve a última conhecida de AGORA (como na resposta da pendente) */
    def('D-01-01-01', 'P1', 30, { master: true, por_caixa: 15, medida: M2 });
    def('D-01-01-02', 'P1', 20, { master: true, por_caixa: 5 });
    const lanc = ok(e.ultimoDe('ana')).ultimo;
    ok(med(Object.assign({ endereco: 'D-01-01-02', sku: 'P1', por_caixa: 10, medida: M1 }, v('D-01-01-02', 'P1'))));
    ok(e.desfazer({ quem: 'ana', id: lanc.id, agora: agora() }));
    assert.deepStrictEqual([item('D-01-01-02', 'P1'), ok(e.caixaDe('P1')).por_caixa, ok(e.caixaDe('P1')).medida], [undefined, 10, M1], 'desfez a contagem; a medida que veio depois fica');
    fs.writeFileSync(arq, '{quebrado');
    assert.deepStrictEqual([e.caixasSemMedida().ok, med({ endereco: 'B-01-01-01', sku: 'P1', por_caixa: 10, medida: M1 }).erro], [false, 'não consegui ler a contagem do galpão — nada foi gravado']);
  }

  /* ═══ B — a rota, as duas empresas do galpão ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'Z', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-10T19:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const empresa = (id, extra) => {
    const dir = path.join(tmp, id);
    const ctx = Object.assign({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id, PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      agora: () => (relogio += 1000), empresaId: id, vizinha: () => V.de(id), ehDefeito: (end) => /^Z-/.test(end), souAdmin: (n) => n === 'chefe',
    }, extra || {});
    const h = R.criar(ctx);
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'joao') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return res;
    };
    return { h, pedir, est: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }) };
  };
  V._limpar();
  const gira = empresa('girassol', { lerIndiceEan: () => ({ 'sku:G1': { sku: 'G1', img: 'https://img/g1.jpg' } }) }), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const def = (emp, end, sku, qtd, extra) => { const x = emp.est.definir(Object.assign({ endereco: end, sku, qtd, quem: 'ana', agora: relogio += 1000 }, extra || {})); assert.ok(x.ok, JSON.stringify(x)); };
  def(gira, 'A-01-01-01', 'G1', 10, { master: true, por_caixa: 5 });
  def(gira, 'Z-09-01-01', 'G2', 4, { master: true, por_caixa: 2 });   /* (área de defeito: fora) */
  def(good, 'A-01-01-02', 'D1', 12, { master: true });
  let r = await gira.pedir('GET', '/localizacao-caixa-semmedida');
  assert.deepStrictEqual([r.st, r.corpo.itens.map((x) => x.endereco + ':' + x.sku + ':' + (x.empresa || '') + ':' + x.falta.join('+')), r.corpo.itens[0].img, r.corpo.vizinha],
    [200, ['A-01-01-01:G1::medida', 'A-01-01-02:D1:good:medida+por_caixa'], 'https://img/g1.jpg', { id: 'good', nome: 'GOOD' }], JSON.stringify(r.corpo));
  const vD1 = r.corpo.itens[1];
  r = await gira.pedir('GET', '/localizacao-caixa-semmedida', undefined, '');
  assert.strictEqual(r.st, 401);
  /* o completar vai pra dona; os erros com o status */
  for (const [corpo, st, re] of [[{ codigo: 'A-09-09-09', sku: 'G1', por_caixa: 5, medida: M1 }, 400, /não está cadastrado/], [{ codigo: 'A-01-01-01', sku: 'G1', por_caixa: 5 }, 400, /^a medida da caixa master/],
    [{ codigo: 'A-01-01-01', sku: 'G1', por_caixa: 5, medida: M1, qtd: 9 }, 409, /contado ou mexido/], [{ codigo: 'A-01-01-01', sku: 'G1', por_caixa: 3, medida: M1, qtd: 10 }, 409, /contado ou mexido|não fecham/]]) {
    r = await gira.pedir('POST', '/localizacao-caixa-medir', corpo);
    assert.ok(r.st === st && re.test(r.corpo.erro), JSON.stringify(corpo) + ' → ' + r.st + ' ' + JSON.stringify(r.corpo));
  }
  r = await gira.pedir('POST', '/localizacao-caixa-medir', { codigo: 'A-01-01-02', sku: 'D1', qtd: vD1.qtd, contado_em: vD1.contado_em, por_caixa: 6, medida: M2, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.item.por_caixa, r.corpo.item.medida, r.corpo.empresa, good.est.doEndereco('A-01-01-02').itens[0].medida], [200, 6, M2, 'good', M2], JSON.stringify(r.corpo));
  r = await gira.pedir('GET', '/localizacao-caixa-semmedida');
  assert.deepStrictEqual(r.corpo.itens.map((x) => x.sku), ['G1'], 'a da GOOD saiu da lista');

  /* ═══ C — a tela 🗃️ Caixa master pendente: a seção 📏 ═══ */
  const HTML = tela.renderizar(marca);
  assert.ok(HTML.includes('<details class="carta" id="semMedida">') && HTML.includes('📏 Pra quando sobrar tempo: caixa master sem medida') &&
    HTML.includes('<a href="' + marca.PREFIXO + '/localizacao-caixa-codigo">🔖 Caixas com código</a>'), 'a seção, fechada, com o caminho da caixa de tamanho diferente');
  const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((b) => b.trim());
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.focos = 0; this.ouvintes = {}; this.open = false; }
    addEventListener(tp, f) { this.ouvintes[tp] = f; }
    focus() { this.focos++; }
  }
  function montar(rotas) {
    const els = {}, pedidos = [], ouv = {};
    let versao = '', dentro = {};
    const doCard = (id) => {
      const h = (els.listaMed || {}).innerHTML || '';
      if (h !== versao) { versao = h; dentro = {}; }
      if (!h.includes('id="' + id + '"')) return null;
      if (!dentro[id]) {
        dentro[id] = new El(id);
        const tag = new RegExp('<input[^>]*id="' + id + '"[^>]*>').exec(h), val = tag && / value="([^"]*)"/.exec(tag[0]);
        if (val) dentro[id].value = val[1];
        if (id === 'medMed') { const cs = { '.cx-l': new El('cx-l'), '.cx-a': new El('cx-a'), '.cx-p': new El('cx-p') }; dentro[id].querySelector = (q) => cs[q] || null; dentro[id].campos = cs; }
      }
      return dentro[id];
    };
    const el = (id) => (id === 'medPc' || id === 'medMed' ? doCard(id) : els[id] || (els[id] = new El(id)));
    const cabes = []; pedidos.cabes = cabes;
    const fetch = async (u, op) => {
      if (String(u).includes('/localizacao-caixa-cabe?')) { cabes.push(String(u).slice(marca.PREFIXO.length)); return { ok: true, status: 200, json: async () => ({ ok: true, demais: rotas.cabe || null }) }; }   /* (01/01/2027) */
      const caminho = String(u).slice(marca.PREFIXO.length), p = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(p);
      const f = rotas[caminho];
      const resp = f ? await f(p) : { _st: 404, ok: false, erro: 'sem rota ' + caminho };
      const st = resp && resp._st ? resp._st : 200;
      return { ok: st >= 200 && st < 300, status: st, json: async () => resp };
    };
    const history = { state: null, pushState() {}, back() {}, go() {} };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, querySelector: () => null }, fetch, location: { reload() {} }, localStorage: { removeItem() {} }, console,
      setTimeout: (f) => { f(); return 1; }, Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set, Promise, history, window: { addEventListener() {} } };
    vm.createContext(caixa);
    for (const b of BLOCOS) vm.runInContext(b, caixa);
    const clicar = (dados) => ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
    const abrir = () => { el('semMedida').open = true; el('semMedida').ouvintes.toggle(); };
    return { el, pedidos, clicar, abrir, ouv, lista: () => el('listaMed').innerHTML, msg: () => el('msgMed').textContent };
  }
  const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); };
  const ITENS = () => [
    { endereco: 'A-01-01-01', sku: 'G1', qtd: 20, contado_em: '2026-12-10T10:00:01.000Z', nome: 'Banqueta azul', ean: '789', img: null, id: 1, por_caixa: 10, falta: ['medida'], medida: M1 },
    { endereco: 'A-01-01-01', sku: 'D1', qtd: 12, contado_em: '2026-12-10T10:00:02.000Z', nome: 'Banqueta rosa', ean: null, img: null, id: 2, por_caixa: null, falta: ['medida', 'por_caixa'], empresa: 'good', empresa_nome: 'GOOD' },
  ];
  { let lista = ITENS(), medir = null;
    const rotasT = { '/localizacao-caixa-pendentes': () => ({ ok: true, itens: [] }), '/localizacao-caixa-semmedida': () => ({ ok: true, itens: lista }),
      '/localizacao-caixa-medir': (p) => (medir ? medir(p) : { ok: true, item: {} }) }, t = montar(rotasT);
    await folga();
    assert.deepStrictEqual(t.pedidos.map((p) => p.caminho), ['/localizacao-caixa-pendentes'], 'fechada: a lista dela não é pedida');
    t.abrir(); await folga();
    assert.ok(t.lista().includes('<span class="cod">📍 A-01-01-01</span>') && t.lista().includes('📏 falta a medida</div>') && t.lista().includes('📏 falta a medida e as peças por caixa</div>') &&
      t.lista().includes('<span class="selo">GOOD</span>') && t.el('nSemMedida').textContent === '(2)', 'aberta: a lista, por posição: ' + t.lista());
    t.clicar({ acao: 'medir', k: 'A-01-01-01||G1' });
    assert.deepStrictEqual([t.el('medPc').value, t.el('medMed').campos['.cx-l'].value, t.el('medPc').focos], ['10', '40', 1], 'o 📏 Medir: já com o que se sabe');
    t.el('medPc').value = '3';
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01||G1' }); await folga();
    assert.ok(/20 peças não fecham caixas de 3/.test(t.msg()) && t.pedidos.length === 2, 'caixas inteiras');
    t.el('medPc').value = '10'; t.el('medMed').campos['.cx-p'].value = '';
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01||G1' }); await folga();
    assert.ok(/profundidade/.test(t.msg()) && t.pedidos.length === 2, 'a medida inteira');
    t.el('medMed').campos['.cx-p'].value = '20,5';
    /* 01/01/2027 — 📦 as caixas que não caberiam: diz, e grava no 2º toque */
    rotasT.cabe = { vezes: 1.4, caixas: 2 };
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01||G1' }); await folga();
    assert.ok(t.pedidos.length === 2 && /1,4 vezes o espaço.*toque em Salvar de novo\.$/.test(t.msg()) && t.pedidos.cabes.length === 1, t.msg());
    rotasT.cabe = null;
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01||G1' }); await folga();
    assert.deepStrictEqual(t.pedidos[2], { caminho: '/localizacao-caixa-medir', corpo: { codigo: 'A-01-01-01', sku: 'G1', qtd: 20, contado_em: '2026-12-10T10:00:01.000Z', por_caixa: 10, medida: { l: 40, a: 30, p: 20.5 } } });
    assert.ok(/^✅ G1 em A-01-01-01: caixa master de 10 · 40 × 30 × 20,5 cm$/.test(t.msg()) && !t.lista().includes('Banqueta azul') && t.el('nSemMedida').textContent === '(1)', t.msg());
    /* o da vizinha vai pra ela; o "mudou" traz a lista de novo */
    medir = () => ({ _st: 409, ok: false, mudou: true, erro: 'esse produto foi contado ou mexido em A-01-01-01 depois que a lista abriu (agora 13) — atualize a lista' });
    t.clicar({ acao: 'medir', k: 'A-01-01-01|good|D1' });
    assert.strictEqual(t.el('medPc').value, '', 'sem as peças por caixa conhecidas: vazio');
    t.el('medPc').value = '6'; Object.values(t.el('medMed').campos).forEach((c, i) => { c.value = String(30 + i); });
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01|good|D1' }); await folga();
    assert.deepStrictEqual([t.pedidos[3].corpo.empresa, t.pedidos[4].caminho, /depois que a lista abriu/.test(t.msg())], ['good', '/localizacao-caixa-semmedida', true]);
    /* tudo medido */
    lista = [];
    t.clicar({ acao: 'med-fechar' }); t.abrir(); await folga();
    assert.ok(t.lista().includes('✅ Nenhuma caixa master sem medida.') && t.el('nSemMedida').textContent === '', 'nada a medir'); }
  /* (Codex #1221) o Enter no 📏 Medir, com o Sim de um produto pendente aberto lá em cima: salva a medida, não responde o pendente */
  { const t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: [{ endereco: 'B-01-01-01', sku: 'P9', qtd: 4, contado_em: '2026-12-10T10:00:09.000Z', nome: 'Outro' }] }),
      '/localizacao-caixa-semmedida': () => ({ ok: true, itens: ITENS() }), '/localizacao-caixa-medir': () => ({ ok: true, item: {} }), '/localizacao-caixa-responder': () => ({ ok: true }) });
    await folga();
    t.clicar({ acao: 'sim', k: 'B-01-01-01||P9' });
    t.abrir(); await folga();
    t.clicar({ acao: 'medir', k: 'A-01-01-01||G1' });
    const enter = (dentro) => t.ouv.keydown({ key: 'Enter', preventDefault() {}, target: { tagName: 'INPUT', closest: (s) => (s === '.sim' || s === dentro ? {} : null) } });
    enter('#listaMed'); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => /medir|responder/.test(p.caminho)).map((p) => p.caminho + ':' + p.corpo.sku), ['/localizacao-caixa-medir:G1'], 'o Enter do 📏 Medir salva a medida dele'); }
  /* (Codex #1221) a empresa do galpão que não respondeu: o aviso fica ao abrir o 📏 Medir e depois de medir a última */
  { const t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: [] }), '/localizacao-caixa-semmedida': () => ({ ok: true, itens: [ITENS()[0]], vizinha: { nome: 'GOOD', erro: 'não respondeu' } }),
      '/localizacao-caixa-medir': () => ({ ok: true, item: {} }) });
    await folga(); t.abrir(); await folga();
    const avisa = () => t.lista().includes('a GOOD não respondeu');
    assert.ok(avisa(), 'o aviso');
    t.clicar({ acao: 'medir', k: 'A-01-01-01||G1' });
    assert.ok(avisa(), 'o aviso com o 📏 Medir aberto');
    t.clicar({ acao: 'med-salvar', k: 'A-01-01-01||G1' }); await folga();
    assert.ok(avisa() && !t.lista().includes('Nenhuma caixa master sem medida'), 'medida a última daqui: a lista não está inteira ' + t.lista()); }
  /* a carga de antes chegando depois não escreve por cima da de agora */
  { let soltar; const listas = [() => new Promise((ok) => { soltar = () => ok({ ok: true, itens: ITENS() }); }), () => ({ ok: true, itens: [] })];
    const t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: [] }), '/localizacao-caixa-semmedida': () => listas.shift()() });
    await folga(); t.abrir(); await folga(); t.abrir(); await folga();
    soltar(); await folga();
    assert.ok(t.lista().includes('Nenhuma caixa master sem medida') && !t.lista().includes('Banqueta'), 'a de agora fica'); }
  { const t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: [] }), '/localizacao-caixa-semmedida': () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem do galpão' }) });
    await folga(); t.abrir(); await folga();
    assert.ok(/Não carregou: não consegui ler/.test(t.el('listaMed').textContent) && /erro/.test(t.el('listaMed').className), 'o erro, dito (nunca "nada a medir")'); }

  _fim = true;
  console.log('ok — 📏 a caixa master sem medida (v145): a lista pro dia sem tarefa (só a master sem a medida ou as peças por caixa, das duas empresas, fora o defeito) e o completar sem recontar; a seção da 🗃️ Caixa master pendente');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
