'use strict';
/* scripts/teste-galpao-apagar-caixa.js — 🗑️ O ADMIN APAGA A CAIXA COM CÓDIGO (10/12/2026 — WMS v148; docs/NORTE-WMS.md). O dono:
   "deixa eu admin deletar caixas novas criadas"; "deixa o admin apagar caixas e o que quiser. deixa reaproveitar sim se não tiver em
   uso". Prova, com as peças de produção:
   A. lib/galpao-estoque › apagarCaixa: numa posição, as peças dela saem de lá (a contagem pelas que ficam; a última deixa o "não
      está aqui") e o conteúdo fica `apagada` na mesma gravação — o ↩️ Desfazer traz as duas de volta; fora de posição e a que saiu
      na separação, só a marca; a apagada não se guarda de novo; a em branco desta empresa não muda nada; mudou e travado; ilegível;
   B. a rota (rotas-galpao-local), com as duas empresas do galpão: SÓ O ADMIN (403 do estoquista — e nada muda); a em branco (ninguém
      usou): a etiqueta deixa de valer e (11/12, item 5) o número só volta se ela nunca foi impressa — a resposta diz (lib/galpao-lpn); a usada: sai da contagem, a dona continua com o número; a da
      vizinha vai pra ela (pelo admin daqui); a posse da posição; a apagada lida pela tela; a reivindicada sem nada gravado volta;
   C. a tela (caixa-codigo.html), com um documento de mentira: o 🗑️ só pro admin; a pergunta diz o que acontece (em branco, na
      posição, fora); o apagar manda a caixa, de onde e a dona; a resposta (o número voltou, saiu da posição); a apagada não guarda
      nem corrige; a posição com outra pessoa pergunta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-apagar-cx-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const LPN = require('../lib/galpao-lpn');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const tela = require('../lib/checkout/painel/caixa-codigo');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 40, a: 30, p: 20 }, M2 = { l: 50, a: 35, p: 25 };

(async () => {
  /* ═══ A — lib/galpao-estoque › apagarCaixa ═══ */
  { let t = Date.UTC(2026, 11, 10, 22, 0, 0);
    const agora = () => (t += 1000);
    const arq = path.join(tmp, 'a-estoque.json');
    const e = GE.criar({ arquivo: arq });
    const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 400)); return r; };
    const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku.toUpperCase() === sku.toUpperCase()) || null;
    const gc = (o) => e.guardarCaixa(Object.assign({ quem: 'ana', agora: agora() }, o));
    const ap = (o) => e.apagarCaixa(Object.assign({ quem: 'diego', agora: agora() }, o));
    const nada = (f, msg) => { const antes = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null; const r = f(); assert.strictEqual(fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null, antes, msg + ': gravou'); return r; };

    ok(gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 12, medida: M1 } }));
    ok(gc({ caixa: 'CXM-000002', endereco: 'A-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 20, medida: M2 } }));
    assert.deepStrictEqual(e.apagarCaixa({ caixa: 'xx' }), { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' });
    assert.deepStrictEqual(nada(() => ap({ caixa: 'CXM-000001', de: 'B-01-01-01' }), 'de onde não está'), { ok: false, mudou: true, erro: 'CXM-000001 está em A-01-01-01 — atualize a tela (alguém mexeu nela)' });
    assert.deepStrictEqual(nada(() => ap({ caixa: 'CXM-000009', de: '' }), 'em branco aqui'), { ok: true, em_branco: true, caixa: { codigo: 'CXM-000009', em_branco: true, endereco: null } }, 'a em branco: nada desta empresa nela');
    /* numa posição: as peças dela saem de lá, o conteúdo fica apagado — na mesma gravação */
    let r = ok(ap({ caixa: 'cxm-000001', de: 'A-01-01-01' }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.de, r.lancamento.cxm, r.caixa.endereco, r.caixa.apagada.quem, r.caixa.pecas], [20, ['CXM-000002'], 32, 'CXM-000001', null, 'diego', 12], 'saiu da posição, apagada (o que ela tinha continua sabido)');
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'B-01-01-01', de: '' }), 'guardar a apagada'), { ok: false, apagada: true, erro: 'CXM-000001 foi apagada pelo admin — esta etiqueta não vale mais: cole uma etiqueta nova na caixa' });
    assert.strictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'B-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 12, medida: M1 } }), 'nem com conteúdo novo').apagada, true);
    assert.deepStrictEqual(nada(() => ap({ caixa: 'CXM-000001', de: '' }), 'de novo').ja_apagada, true, 'apagar de novo: nada muda');
    /* o ↩️ Desfazer: a caixa volta pra posição, sem a marca */
    ok(e.desfazer({ quem: 'diego', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual([item('A-01-01-01', 'P1').qtd, item('A-01-01-01', 'P1').lpn, e.verCaixa('CXM-000001').caixa.endereco, 'apagada' in e.verCaixa('CXM-000001').caixa], [32, ['CXM-000001', 'CXM-000002'], 'A-01-01-01', false], 'desfez: voltou inteira');
    /* a última da posição: o "não está aqui" do produto ali */
    ok(ap({ caixa: 'CXM-000001', de: 'A-01-01-01' }));
    r = ok(ap({ caixa: 'CXM-000002', de: 'A-01-01-01' }));
    assert.deepStrictEqual([r.item, item('A-01-01-01', 'P1'), r.caixa.apagada.quem], [null, null, 'diego'], 'a última sai: a posição fica sem o produto');
    /* fora de posição: só a marca (não é contagem) */
    ok(gc({ caixa: 'CXM-000003', endereco: 'C-01-01-01', de: '', conteudo: { sku: 'P2', pecas: 6, medida: M1 } }));
    const tirou = ok(e.tirarCaixa({ caixa: 'CXM-000003', de: 'C-01-01-01', quem: 'ana', agora: agora() }));
    assert.ok(e.desfaziveisDe('ana').lista.some((x) => x.id === tirou.lancamento.id), 'o tirar dá pra desfazer');
    const nDesf = e.desfaziveisDe('diego').lista.length;
    r = ok(ap({ caixa: 'CXM-000003', de: '' }));
    assert.deepStrictEqual([r.apagada, r.caixa.apagada.quem, r.caixa.endereco, 'lancamento' in r, e.desfaziveisDe('diego').lista.length], [true, 'diego', null, false, nDesf], 'fora de posição: só a marca');
    /* (Codex #1224) o desfazer do tirar de antes não volta a caixa apagada pra posição */
    const r2 = e.desfazer({ quem: 'ana', id: tirou.lancamento.id, agora: agora() });
    assert.deepStrictEqual([r2.ok, item('C-01-01-01', 'P2'), e.verCaixa('CXM-000003').caixa.endereco, e.desfaziveisDe('ana').lista.some((x) => x.id === tirou.lancamento.id)], [false, null, null, false],
      'o desfazer de antes não vale mais: ' + JSON.stringify(r2));
    /* a que saiu na separação: também */
    ok(gc({ caixa: 'CXM-000004', endereco: 'D-01-01-01', de: '', conteudo: { sku: 'P4', pecas: 5, medida: M1 } }));
    ok(e.separar({ endereco: 'D-01-01-01', sku: 'P4', qtd: 5, caixa: 'CXM-000004', quem: 'lu', agora: agora(), lista: 'L1' }));
    r = ok(ap({ caixa: 'CXM-000004', de: '' }));
    assert.deepStrictEqual([r.apagada, !!r.caixa.saiu, !!r.caixa.apagada], [true, true, true], 'a que saiu na separação: marcada');
    /* travado e ilegível */
    ok(gc({ caixa: 'CXM-000005', endereco: 'E-01-01-01', de: '', conteudo: { sku: 'P5', pecas: 8, medida: M1 } }));
    assert.ok(e.travar('P5'));
    assert.strictEqual(nada(() => ap({ caixa: 'CXM-000005', de: 'E-01-01-01' }), 'travado').travado, true, 'o produto travado pela aprovação');
    e.soltar('P5');
    { const sAntes = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '{quebrado');
      assert.deepStrictEqual(ap({ caixa: 'CXM-000005', de: 'E-01-01-01' }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
      assert.strictEqual(fs.readFileSync(arq, 'utf8'), '{quebrado', 'ilegível: não apagou');
      fs.writeFileSync(arq, sAntes); }
  }

  /* ═══ B — a rota, as duas empresas do galpão ═══ */
  LPN.gerar({ quantas: 20, quem: 'diego' });
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-10T22:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const locBling = [];
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    const h = R.criar({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id.toUpperCase(), PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async (sku, loc) => { locBling.push([id, sku, loc]); return { ok: true, sku, localizacao: loc }; },
      blingGet: async () => ({ ok: false, status: 404 }), blingEsperaMs: 300, refEsperaMs: 300,
      agora: () => (relogio += 1000), empresaId: id, empresaNome: id.toUpperCase(), vizinha: () => V.de(id),
      ehDefeito: (end) => end === 'A-01-02-02', erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      souAdmin: (n) => n === 'chefe',
    });
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'joao') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return res;
    };
    return { h, pedir, est: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), dir };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const estArq = (emp) => { const f = path.join(emp.dir, 'galpao-estoque.json'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const lpnArq = () => fs.readFileSync(process.env.GALPAO_LPN_FILE, 'utf8');
  const apagar = (emp, corpo, quem) => emp.pedir('POST', '/localizacao-caixa-apagar', corpo, quem);
  const guardar = (emp, corpo, quem) => emp.pedir('POST', '/localizacao-caixa-guardar', corpo, quem);

  let r = await guardar(gira, { c: 'CXM-000001', codigo: 'A-01-01-01', de: '', conteudo: { sku: 'G1', pecas: 10, medida: M1 } });
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
  r = await guardar(good, { c: 'CXM-000002', codigo: 'A-01-01-02', de: '', conteudo: { sku: 'D1', pecas: 6, medida: M2 } }, 'bia');
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
  /* só o admin: o estoquista recebe 403 e nada muda (nem a contagem, nem a numeração) */
  { const a = estArq(gira), l = lpnArq();
    for (const [corpo, quem] of [[{ c: 'CXM-000001', de: 'A-01-01-01' }, 'joao'], [{ c: 'CXM-000003', de: '' }, 'joao'], [{ c: 'CXM-000002', de: 'A-01-01-02', empresa: 'good' }, 'bia']]) {
      r = await apagar(corpo.empresa ? good : gira, corpo, quem);
      assert.deepStrictEqual([r.st, r.corpo], [403, { ok: false, erro: 'só o admin apaga caixa' }], 'o estoquista: ' + JSON.stringify(corpo));
    }
    r = await apagar(gira, { c: 'CXM-000001', de: 'A-01-01-01' }, '');
    assert.strictEqual(r.st, 401, 'sem sessão');
    assert.deepStrictEqual([estArq(gira) === a, lpnArq() === l], [true, true], 'nada mudou'); }
  /* a em branco (ninguém usou): deixa de valer — (item 5) a do lote do admin foi impressa: o número não volta */
  r = await apagar(gira, { c: 'cxm-000020', de: '' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo], [200, { ok: true, livre: true, volta: false, caixa: { codigo: 'CXM-000020', apagada: true } }], 'a em branco');
  r = await gira.pedir('GET', '/localizacao-caixa?c=CXM-000020');
  assert.deepStrictEqual([r.st, r.corpo], [404, { ok: false, apagada: true, erro: 'CXM-000020 foi apagada — esta etiqueta não vale' }], 'a do fim: não vale (a numeração não desce mais)');
  r = await apagar(gira, { c: 'CXM-000007', de: '' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.livre], [200, true]);
  r = await gira.pedir('GET', '/localizacao-caixa?c=CXM-000007');
  assert.deepStrictEqual([r.st, r.corpo], [404, { ok: false, apagada: true, erro: 'CXM-000007 foi apagada — esta etiqueta não vale' }], 'a do meio: a tela diz que foi apagada');
  r = await guardar(gira, { c: 'CXM-000007', codigo: 'A-01-02-01', de: '', conteudo: { sku: 'G1', pecas: 4, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.apagada], [404, true], 'guardar a apagada: não');
  assert.deepStrictEqual(LPN.gerar({ quantas: 1, quem: 'diego' }).codigos, ['CXM-000021'], 'a impressa não volta: o próximo gerar é outro número');
  /* a nunca impressa (do cadastro, fora da fila): o número volta, e a resposta diz */
  { const n = LPN.gerar({ quantas: 1, quem: 'diego', cadastro: true }).codigos[0];
    r = await apagar(gira, { c: n, de: '' }, 'chefe');
    assert.deepStrictEqual([r.st, r.corpo.volta, LPN.gerar({ quantas: 1, quem: 'diego' }).codigos], [200, true, [n]], 'a nunca impressa: volta'); }
  r = await apagar(gira, { c: 'CXM-000050', de: '' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.nao_gerada], [404, true], 'a que não foi gerada');
  r = await apagar(gira, { c: 'XYZ', de: '' }, 'chefe');
  assert.strictEqual(r.st, 400);
  /* a usada, numa posição: sai da contagem (a foto do Bling e a localização, como no tirar); a dona continua com o número */
  r = await apagar(gira, { c: 'CXM-000001', de: 'A-01-02-02' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.mudou], [409, true], 'de onde ela não está: mudou');
  r = await apagar(gira, { c: 'CXM-000001', de: 'A-01-01-01' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.item, r.corpo.caixa.apagada.quem, r.corpo.lancamento.cxm, 'referencia' in r.corpo, r.corpo.bling], [200, null, 'chefe', 'CXM-000001', false, { ok: true, localizacao: 'SEM ESTOQUE' }], 'saiu da contagem, com a resposta do Bling (12/12: o produto não está em outra posição — SEM ESTOQUE): ' + JSON.stringify(r.corpo));
  assert.deepStrictEqual([LPN.buscar('CXM-000001').caixa.dono, gira.est.doEndereco('A-01-01-01').itens.length], ['girassol', 0], 'o número fica com a dona (a etiqueta está colada numa caixa)');
  r = await gira.pedir('GET', '/localizacao-caixa?c=CXM-000001');
  assert.deepStrictEqual([r.st, !!r.corpo.caixa.apagada, r.corpo.caixa.endereco], [200, true, null], 'a tela lê a apagada');
  r = await apagar(gira, { c: 'CXM-000001', de: '' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.ja_apagada], [200, true]);
  r = await guardar(gira, { c: 'CXM-000001', codigo: 'A-01-02-01', de: '' });
  assert.deepStrictEqual([r.st, r.corpo.apagada], [400, true], 'a apagada não se guarda');
  /* a da vizinha: o admin daqui apaga pela dona (a tela manda `empresa`); sem dizer a dona, recusado */
  { const a = estArq(good);
    r = await apagar(gira, { c: 'CXM-000002', de: 'A-01-01-02' }, 'chefe');
    assert.deepStrictEqual([r.st, r.corpo.mudou, r.corpo.dono, estArq(good) === a], [409, true, 'good', true], 'sem a dona: recusado');
    r = await apagar(gira, { c: 'CXM-000002', de: 'A-01-01-02', empresa: 'good' }, 'chefe');
    assert.deepStrictEqual([r.st, r.corpo.item, r.corpo.empresa, !!r.corpo.caixa.apagada, good.est.doEndereco('A-01-01-02').itens.length], [200, null, 'good', true, 0], JSON.stringify(r.corpo)); }
  /* a posição com outra pessoa: recusado até confirmar */
  r = await guardar(gira, { c: 'CXM-000003', codigo: 'A-01-02-01', de: '', conteudo: { sku: 'G3', pecas: 4, medida: M1 } });
  assert.strictEqual(r.st, 200);
  assert.strictEqual((await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, 'lu')).st, 200);
  { const a = estArq(gira);
    r = await apagar(gira, { c: 'CXM-000003', de: 'A-01-02-01' }, 'chefe');
    assert.deepStrictEqual([r.st, r.corpo.ocupada.map((x) => x.codigo + ':' + x.quem), estArq(gira) === a], [409, ['A-01-02-01:lu'], true]);
    r = await apagar(gira, { c: 'CXM-000003', de: 'A-01-02-01', tirar: [{ codigo: 'A-01-02-01', quem: 'lu', empresa: 'girassol' }] }, 'chefe');
    assert.deepStrictEqual([r.st, r.corpo.item], [200, null]); }
  /* a área de defeito: o "não está aqui" que fica nasce na conta dela (como no tirar) */
  r = await guardar(gira, { c: 'CXM-000005', codigo: 'A-01-02-02', de: '', conteudo: { sku: 'G5', pecas: 4, medida: M1 } });
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
  r = await apagar(gira, { c: 'CXM-000005', de: 'A-01-02-02' }, 'chefe');
  { const d = JSON.parse(estArq(gira)); assert.deepStrictEqual([r.st, d.zerados.G5 && d.zerados.G5.defeito], [200, true], 'o "não está aqui" na conta da área de defeito'); }
  /* a reivindicada que não chegou a gravar nada (dona sem conteúdo): ninguém usou — volta pra numeração */
  assert.deepStrictEqual(LPN.reivindicar({ txt: 'CXM-000004', empresa: 'girassol' }), { ok: true, dono: 'girassol' });
  r = await apagar(gira, { c: 'CXM-000004', de: '' }, 'chefe');
  assert.deepStrictEqual([r.st, r.corpo.livre, LPN.buscar('CXM-000004').apagada], [200, true, true], JSON.stringify(r.corpo));

  /* ═══ C — a tela ═══ */
  const ADM = tela.renderizar(marca, { admin: true }), EST = tela.renderizar(marca, { admin: false });
  assert.deepStrictEqual([ADM.includes('const ADMIN = true;'), EST.includes('const ADMIN = false;'), /\{\{[A-Z_]+\}\}/.test(ADM)], [true, true, false], 'o admin, na página');
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.focos = 0; this.dataset = {}; }
    addEventListener() {}
    focus() { this.focos++; }
  }
  function montar(html, rotas) {
    const els = {}, pedidos = [], ouv = {};
    const el = (id) => els[id] || (els[id] = new El(id));
    el('caixa').querySelectorAll = () => [];
    const fetch = async (u, op) => {
      const caminho = String(u).slice(marca.PREFIXO.length), p = { caminho, rota: caminho.replace(/\?.*/, ''), corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(p);
      const f = rotas[p.rota], resp = f ? await f(p) : { _st: 404, ok: false, erro: 'sem rota ' + p.rota }, st = resp && resp._st ? resp._st : 200;
      return { ok: st >= 200 && st < 300, status: st, json: async () => resp };
    };
    const caixa = {
      document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, activeElement: null, body: { appendChild() {} }, head: { appendChild() {} }, createElement: () => new El('x') },
      fetch, location: { search: '', reload() {} }, localStorage: { removeItem() {} }, console, setTimeout: (f) => { f(); return 1; }, URLSearchParams,
      Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set, Promise, globalThis: null,
    };
    caixa.globalThis = caixa; caixa.window = caixa;
    vm.createContext(caixa);
    for (const b of [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((b) => b.trim())) vm.runInContext(b, caixa);
    const clicar = (acao) => ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: { acao }, disabled: false } : null) } });
    const abrir = async (c) => { el('fCaixa').value = c; ouv.submit({ target: { id: 'formCaixa' }, preventDefault() {} }); await folga(); };
    return { el, pedidos, clicar, abrir, card: () => el('caixa').innerHTML, msg: () => el('msg').textContent };
  }
  const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };
  const NA_POS = { codigo: 'CXM-000002', sku: 'D1', chave: 'D1', pecas: 12, medida: M1, nome: 'Banqueta', endereco: 'A-01-01-01', junto: [], na_posicao: 12 };
  const rotasBase = (extra) => Object.assign({
    '/localizacao-caixa': (p) => (/000001/.test(p.caminho) ? { ok: true, caixa: { codigo: 'CXM-000001', em_branco: true, endereco: null } }
      : /000003/.test(p.caminho) ? { ok: true, caixa: { codigo: 'CXM-000003', sku: 'G1', pecas: 4, medida: M1, endereco: null } }
        : /000004/.test(p.caminho) ? { ok: true, caixa: { codigo: 'CXM-000004', sku: 'G1', pecas: 4, medida: M1, endereco: null, apagada: { em: 'x', quem: 'chefe' } } }
          : { ok: true, empresa: 'good', empresa_nome: 'GOOD', caixa: NA_POS }),
  }, extra);
  /* o estoquista não tem o 🗑️ (e o clique não pede nada) */
  { const t = montar(EST, rotasBase());
    for (const c of ['CXM-000001', 'CXM-000002', 'CXM-000003']) { await t.abrir(c); assert.ok(!t.card().includes('data-acao="apagar"'), 'o estoquista: sem o 🗑️ em ' + c); }
    t.clicar('apagar'); await folga();
    assert.ok(!t.card().includes('class="confirma"') && !t.pedidos.some((p) => p.rota === '/localizacao-caixa-apagar'), 'e o clique não faz nada'); }
  /* o admin: a em branco — a pergunta diz que a impressa vai pro lixo; o Sim apaga e a tela fica pronta pra próxima */
  { let volta = false;
    const t = montar(ADM, rotasBase({ '/localizacao-caixa-apagar': (p) => ({ ok: true, livre: true, volta, caixa: { codigo: p.corpo.c, apagada: true } }) }));
    await t.abrir('CXM-000001');
    assert.ok(t.card().includes('<button type="button" class="perigo" data-acao="apagar">🗑️ Apagar etiqueta (admin)</button>'), 'a em branco: 🗑️ Apagar etiqueta: ' + t.card());
    t.clicar('apagar');
    assert.ok(t.card().includes('<b class="nw">CXM-000001</b> nunca foi usada. Apagando, a etiqueta deixa de valer — a impressa vai pro lixo (o número dela não volta).') && t.card().includes('🗑️ Sim, apagar') && !t.pedidos.some((p) => p.rota === '/localizacao-caixa-apagar'), 'pergunta antes');
    t.clicar('nao');
    assert.ok(!t.card().includes('class="confirma"') && !t.pedidos.some((p) => p.rota === '/localizacao-caixa-apagar'), 'cancelou: nada');
    t.clicar('apagar'); t.clicar('sim'); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.rota === '/localizacao-caixa-apagar').map((p) => p.corpo), [{ c: 'CXM-000001', de: '' }]);
    assert.ok(t.msg() === '✓ CXM-000001 apagada — a etiqueta não vale mais: jogue ela fora (o número não volta)' && t.el('caixa').hidden && t.el('fCaixa').focos >= 1, t.msg());
    volta = true; await t.abrir('CXM-000001'); t.clicar('apagar'); t.clicar('sim'); await folga();
    assert.strictEqual(t.msg(), '✓ CXM-000001 apagada — a etiqueta não vale mais, e o número volta pra próxima que for gerada', 'a nunca impressa: o número volta'); }
  /* o admin: a da vizinha numa posição — a pergunta diz que as peças saem; o apagar vai pra dona; a posição com outra pessoa pergunta */
  { let ocup = true;
    const t = montar(ADM, rotasBase({ '/localizacao-caixa-apagar': () => (ocup ? (ocup = false, { _st: 409, ok: false, ocupada: [{ codigo: 'A-01-01-01', quem: 'lu', empresa: 'girassol' }], erro: 'A-01-01-01 está com lu' })
      : { ok: true, item: { qtd: 8 }, caixa: Object.assign({}, NA_POS, { endereco: null, junto: [], na_posicao: null, apagada: { em: 'x', quem: 'chefe' } }) }) }));
    await t.abrir('CXM-000002');
    assert.ok(t.card().includes('🗑️ Apagar caixa (admin)') && t.card().includes('🗑️ Não está mais lá'), 'a usada: 🗑️ Apagar caixa, junto do resto');
    t.clicar('apagar');
    assert.ok(t.card().includes('<b class="nw">CXM-000002</b> está em <b class="nw">A-01-01-01</b> com 12 peças. Apagando, as peças dela saem de lá e a etiqueta deixa de valer.'), t.card());
    t.clicar('sim'); await folga();
    assert.ok(t.card().includes('A-01-01-01 está com lu agora. Tirar e lançar?'), 'a posição com outra pessoa: pergunta');
    t.clicar('sim'); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.rota === '/localizacao-caixa-apagar').map((p) => p.corpo),
      [{ c: 'CXM-000002', de: 'A-01-01-01', empresa: 'good' }, { c: 'CXM-000002', de: 'A-01-01-01', empresa: 'good', tirar: [{ codigo: 'A-01-01-01', quem: 'lu', empresa: 'girassol' }] }]);
    assert.strictEqual(t.msg(), '✓ CXM-000002 apagada — saiu de A-01-01-01 (lá ficou 8 peças deste produto). A etiqueta não vale mais');
    assert.ok(t.card().includes('<span class="onde nenhum">apagada</span>') && t.card().includes('🗑️ Apagada pelo admin (chefe) — esta etiqueta não vale mais') &&
      !t.card().includes('data-acao="apagar"') && !t.card().includes('id="formPos"') && !t.card().includes('data-acao="corrigir"'), 'apagada: o card diz, sem guardar, corrigir nem apagar de novo: ' + t.card()); }
  /* fora de posição: a pergunta só diz que a etiqueta deixa de valer; a apagada (lida) não tem ação nenhuma */
  { const t = montar(ADM, rotasBase());
    await t.abrir('CXM-000003'); t.clicar('apagar');
    assert.ok(t.card().includes('<b class="nw">CXM-000003</b>: apagando, a etiqueta deixa de valer.'), t.card());
    await t.abrir('CXM-000004');
    assert.ok(t.card().includes('apagada</span>') && !t.card().includes('data-acao=') && !t.card().includes('id="formPos"'), 'a apagada: nada a fazer: ' + t.card()); }

  _fim = true;
  console.log('ok — 🗑️ o admin apaga a caixa com código (v148): na posição as peças saem (com o desfazer), a etiqueta não vale mais; a em branco: o número só volta se nunca foi impressa (item 5); só o admin, nas duas empresas; a tela pergunta e diz o que aconteceu');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
