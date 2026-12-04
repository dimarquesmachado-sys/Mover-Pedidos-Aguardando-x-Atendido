'use strict';
/* scripts/teste-galpao-historico-produto.js — O 🕘 HISTÓRICO DE UM PRODUTO, AO LADO DA 🏷️ ETIQUETA (04/12/2026)

   O dono, com o print da posição aberta no 📍 Mapeamento: "sabe o q seria legal, vc criar um botãozinho de 'Histórico',
   assim daria pra clicar e ver as movimentações do produto, os lançamentos feitos dele. coloca ali botão ao lado de
   etiqueta". Confere, com o código de produção:
     A. lib/galpao-historico › ler({ sku }): só as linhas DAQUELE produto — o SKU exato, sem diferença de caixa ("KJGD-339"
        não traz o "KJGD-339-PRETO", outro produto); junto com o filtro de texto, valem os dois; as linhas antigas (do
        registro curto) também;
     B. a rota (lib/checkout/rotas-galpao-local), Girassol e GOOD no mesmo galpão, o MESMO SKU nas duas (dois produtos):
        ?sku= sem a dona → só o daqui (não junta com o da vizinha); ?sku=&empresa=good → só o da GOOD; sem ?sku= → as duas
        juntas, como sempre (a aba 🕘 Histórico);
     C. a tela (lib/checkout/painel/localizacao.html): o botão ao lado da 🏷️ (em cada produto da posição), o quadro dele
        embaixo do produto, e a função historicoDoProduto rodando: abre com as linhas do produto (sem repetir o produto em
        cada linha), "Ver mais antigos" traz os de antes, tocar de novo fecha, nada lançado ainda / falha dita, a resposta
        que chega depois de a tela mudar (ou de fechar) não escreve;
     D. o estilo: na tela larga a coluna nova logo depois da 🏷️ (a quantidade e o 🗑️ uma coluna pra lá); abaixo de 1200 px de
        quadro, a 🏷️ e o 🕘 só com o ícone (o "contado dia … por …" não perde largura); no celular, os dois lado a lado
        embaixo da quantidade. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-hist-prod-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const HI = require('../lib/galpao-historico');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const INV = require('../lib/checkout/painel/inventario-galpao');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  /* ═══ A — o filtro do SKU exato ═══ */
  { const h = HI.criar({ arquivo: path.join(tmp, 'a', 'h.jsonl') });
    const l = (id, sku, end, extra) => Object.assign({ id, tipo: 'contagem', quando: '2026-12-04T1' + id + ':00:00Z', quem: 'joao', sku, chave: sku.toUpperCase(), nome: 'Lustre', celulas: [{ endereco: end, antes: 0, depois: 1 }] }, extra || {});
    [l(1, 'KJGD-339-PRETO', 'J-06-01-01'), l(2, 'KJGD-339', 'J-06-02-01'), l(3, 'kjgd-339-preto', 'J-06-03-01'), l(4, 'KJGD-339-BRANCO', 'J-06-02-02', { quem: 'maria' }), l(5, 'KJGD-339-PRETO', 'J-06-02-02', { quem: 'maria' })].forEach((x) => h.registrar(x));
    const ids = (r) => r.linhas.map((x) => x.id);
    assert.deepStrictEqual(ids(h.ler({ sku: 'KJGD-339-PRETO' })), [5, 3, 1], 'o SKU exato (sem diferença de caixa), o mais novo em cima');
    assert.deepStrictEqual(ids(h.ler({ sku: 'kjgd-339' })), [2], '"KJGD-339" não traz o "KJGD-339-PRETO" (outro produto)');
    assert.deepStrictEqual(ids(h.ler({ sku: '  KJGD-339-PRETO  ' })), [5, 3, 1], 'os espaços em volta não contam');
    assert.deepStrictEqual(ids(h.ler({ sku: 'KJGD-339-PRETO', filtro: 'maria' })), [5], 'com o filtro de texto, valem os dois');
    assert.deepStrictEqual(ids(h.ler({ sku: '' })), [5, 4, 3, 2, 1], 'sem sku: todos, como sempre');
    assert.deepStrictEqual(ids(h.ler({ sku: 'NAO-EXISTE' })), [], 'produto sem lançamento: nada');
    const p = h.ler({ sku: 'KJGD-339-PRETO', limite: 2 });
    assert.deepStrictEqual([ids(p), p.mais, ids(h.ler({ sku: 'KJGD-339-PRETO', limite: 2, pular: 2 }))], [[5, 3], true, [1]], 'a página e o "tem mais" contam só as do produto');
    /* as linhas antigas (o registro curto, de antes do arquivo do histórico) também */
    assert.deepStrictEqual(ids(h.ler({ sku: 'KJGD-339-PRETO', antigas: [l(0, 'KJGD-339-PRETO', 'A-01-01-01', { antigo: true }), l(9, 'OUTRO', 'A-01-01-01', { antigo: true })] })), [5, 3, 1, 0], 'as antigas do produto entram, as de outro não'); }

  /* ═══ B — a rota, duas empresas, o mesmo SKU nas duas ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'J', predioDe: 6, predioAte: 6, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-04T10:00:00Z');
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    const h = R.criar({ prefixo: '/' + id, json, readBody: async (req) => req.corpo, validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: { nome: id }, readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async () => ({ ok: true }), agora: () => (relogio += 1000),
      empresaId: id, vizinha: () => V.de(id) });
    const pedir = async (method, rota, corpo, quem) => { const res = {}; await h({ headers: { cookie: 'u=' + (quem || 'joao') }, corpo }, res, new URL('http://x/' + id + rota), method); return res; };
    return { h, pedir };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'J-06-01-01', sku: 'LUSTRE-1', qtd: 5 }, 'ana');
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'J-06-01-01', sku: 'LUSTRE-1', qtd: 3, empresa: 'good' }, 'bia');   /* o da GOOD, pela tela da Girassol */
  await gira.pedir('POST', '/localizacao-definir', { codigo: 'J-06-01-02', sku: 'OUTRO', qtd: 1 }, 'ana');
  await gira.pedir('POST', '/localizacao-mover', { de: 'J-06-01-01', para: 'J-06-02-01', sku: 'LUSTRE-1', qtd: 2 }, 'caio');
  const quem = (r) => r.corpo.linhas.map((x) => x.quem + ':' + x.sku + (x.empresa ? '@' + x.empresa : ''));
  let r = await gira.pedir('GET', '/localizacao-historico?sku=LUSTRE-1');
  assert.deepStrictEqual([r.st, quem(r), r.corpo.vizinha], [200, ['caio:LUSTRE-1', 'ana:LUSTRE-1'], undefined], 'sem a dona: só o daqui (o LUSTRE-1 da GOOD é outro produto)');
  r = await gira.pedir('GET', '/localizacao-historico?sku=LUSTRE-1&empresa=good');
  assert.deepStrictEqual([r.st, quem(r), r.corpo.empresa], [200, ['bia:LUSTRE-1'], 'good'], 'com a dona: só o da GOOD (a resposta vem dela)');
  r = await gira.pedir('GET', '/localizacao-historico?sku=lustre-1&empresa=girassol');
  assert.deepStrictEqual([r.st, quem(r)], [200, ['caio:LUSTRE-1', 'ana:LUSTRE-1']], 'a dona sendo a própria empresa: o daqui');
  r = await gira.pedir('GET', '/localizacao-historico');
  assert.deepStrictEqual([r.st, quem(r).sort(), !!r.corpo.vizinha], [200, ['ana:LUSTRE-1', 'ana:OUTRO', 'bia:LUSTRE-1@good', 'caio:LUSTRE-1'], true], 'sem sku: as duas juntas, como sempre (a aba 🕘 Histórico)');
  r = await gira.pedir('GET', '/localizacao-historico?sku=%20%20');
  assert.deepStrictEqual([r.st, quem(r).length, !!r.corpo.vizinha], [200, 4, true], 'sku em branco: como sem sku');
  r = await good.pedir('GET', '/localizacao-historico?sku=LUSTRE-1');
  assert.deepStrictEqual([r.st, quem(r)], [200, ['bia:LUSTRE-1']], 'na tela da GOOD, o dela');
  V._limpar();

  /* ═══ C — a tela ═══ */
  const HTML = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8');
  assert.ok(HTML.includes("'</button>' + INV.botaoEtiqueta(x) +\n      /* 04/12 — o 🕘 Histórico do produto (historicoDoProduto), ao lado da 🏷️ Etiqueta */\n      '<button type=\"button\" class=\"bt-hist\" data-acao=\"historico\" aria-expanded=\"false\" title=\"o que foi lançado deste produto no galpão\" aria-label=\"Histórico de ' + esc(x.sku) + '\">🕘 Histórico</button></div>';"),
    'o botão logo depois da 🏷️ Etiqueta, na coluna da quantidade de cada produto da posição (o SKU escapado)');
  assert.ok(HTML.includes("'<div class=\"forma ct\" hidden></div><div class=\"forma mv\" hidden></div><div class=\"forma hi\" hidden></div></div></div>';"), 'o quadro do histórico embaixo do produto, fechado');
  assert.ok(HTML.includes("  else if (a === 'historico' || a === 'fechar-hist') historicoDoProduto(i);\n  else if (a === 'hist-mais') historicoDoProduto(i, true);\n"), 'os cliques');
  const m = /\n\/\* 04\/12 — o 🕘 HISTÓRICO DO PRODUTO[\s\S]*?\*\/\nconst HIST_PROD = 20;\n(async function historicoDoProduto\(i, mais\)\{\n[\s\S]*?\n\})\n/.exec(HTML);
  assert.ok(m, 'não achei a historicoDoProduto na tela');
  /* o quadro (.forma.hi) e o botão, de mentira mas com o que a função usa */
  const quadro = () => {
    const f = { hidden: true, isConnected: true, lista: '', msgTxt: '', mais: false, html: '' };
    Object.defineProperty(f, 'innerHTML', { get() { return this.html; }, set(v) { this.html = v; this.lista = ''; this.mais = false; const k = /class="msg hi-msg">([^<]*)</.exec(v); this.msgTxt = k ? k[1] : ''; } });
    f.querySelector = (s) => (s === '.hi-lista' ? { insertAdjacentHTML: (p, h) => { assert.strictEqual(p, 'beforeend'); f.lista += h; } }
      : s === '.hi-msg' ? { get textContent() { return f.msgTxt; }, set textContent(v) { f.msgTxt = v; } }
      : s === '.hi-mais' ? (f.mais ? { remove: () => { f.mais = false; } } : null) : null);
    f.querySelectorAll = (s) => ({ length: s === '.hi-linha' ? (f.lista.match(/class="hi-linha/g) || []).length : 0 });
    f.insertAdjacentHTML = (p, h) => { if (/class="hi-mais" data-acao="hist-mais"/.test(h)) f.mais = true; };
    return f;
  };
  const tela = (respostas) => {
    const f = quadro(), bt = { attrs: { 'aria-expanded': 'false' }, focou: 0, setAttribute(k, v) { this.attrs[k] = v; }, focus() { this.focou++; } };
    const pedidos = [], segura = [];
    const api = (url) => { pedidos.push(url); const r = respostas.shift(); return new Promise((ok, falha) => { const solta = () => (r instanceof Error ? falha(r) : ok(r)); if (r && r.segurar) segura.push(() => { r.segurar = false; solta(); }); else solta(); }); };
    const ctx = new Function('$', 'sub', 'api', 'INV', 'esc', 'quando', 'donoUrl', 'A',
      'let atual = A, vezTela = 1;\nconst HIST_PROD = 20;\n' + m[1] + '\nreturn { abrir: historicoDoProduto, vez: (v) => { vezTela = v; }, atual: (a) => { atual = a; } };')(
      (id) => ({ querySelector: (s) => (id === 'local' && s === '.item[data-i="0"] .bt-hist' ? bt : null) }),
      (i) => (i === 0 ? { querySelector: (s) => (s === '.hi' ? f : null) } : null),
      api, INV, (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), (q) => 'Q' + q,
      (x) => (x && x.empresa ? '&empresa=' + encodeURIComponent(x.empresa) : ''),
      { endereco: { codigo: 'J-06-02-02' }, itens: [{ sku: 'KJGD-339-PRETO', qtd: 34 }] });
    return { f, bt, pedidos, segura, ctx };
  };
  const lin = (id, quem) => ({ id: String(id), tipo: 'contagem', quando: 'T' + id, quem, sku: 'KJGD-339-PRETO', nome: 'Lustre', celulas: [{ endereco: 'J-06-02-02', antes: 30, depois: 34 }] });
  { const t = tela([{ ok: true, linhas: [lin(2, 'lucas'), lin(1, 'diego')], mais: true }, { ok: true, linhas: [lin(0, 'ana')], mais: false }]);
    await t.ctx.abrir(0);
    assert.deepStrictEqual([t.f.hidden, t.bt.attrs['aria-expanded'], t.pedidos], [false, 'true', ['/localizacao-historico?sku=KJGD-339-PRETO&limite=20&pular=0']], 'abriu: pede o histórico DESTE produto (o SKU exato), a primeira página');
    assert.ok(t.f.html.startsWith('<div class="hi-topo"><b>🕘 Histórico de KJGD-339-PRETO</b><button data-acao="fechar-hist">Fechar</button></div>'), 'o título com o SKU e o Fechar');
    assert.deepStrictEqual([(t.f.lista.match(/class="hi-linha/g) || []).length, /hi-prod|etq-produto/.test(t.f.lista), /por lucas/.test(t.f.lista) && /QT2/.test(t.f.lista), t.f.msgTxt, t.f.mais], [2, false, true, '', true],
      'as linhas do produto (quando, quem, onde) sem repetir o produto em cada uma; tem mais: o "Ver mais antigos"');
    await t.ctx.abrir(0, true);
    assert.deepStrictEqual([t.pedidos[1], (t.f.lista.match(/class="hi-linha/g) || []).length, t.f.mais, t.f.msgTxt], ['/localizacao-historico?sku=KJGD-339-PRETO&limite=20&pular=2', 3, false, ''], '"Ver mais antigos": os de antes, embaixo; acabou: sem o botão');
    await t.ctx.abrir(0);
    assert.deepStrictEqual([t.f.hidden, t.f.html, t.bt.attrs['aria-expanded'], t.bt.focou, t.pedidos.length], [true, '', 'false', 1, 2], 'tocar de novo (ou no Fechar) fecha, sem pedir nada'); }
  { const t = tela([{ ok: true, linhas: [], mais: false }]);
    await t.ctx.abrir(0);
    assert.deepStrictEqual([t.f.lista, t.f.msgTxt, t.f.mais], ['', 'Nenhum lançamento deste produto ainda.', false], 'nada lançado ainda: diz'); }
  { const t = tela([new Error('o servidor não respondeu')]);
    await t.ctx.abrir(0);
    assert.deepStrictEqual([t.f.hidden, t.f.msgTxt, t.f.mais], [false, '⚠️ o servidor não respondeu', false], 'falhou: diz (sem "Ver mais")'); }
  { const t = tela([{ ok: true, linhas: [lin(1, 'diego')], mais: true }, new Error('caiu')]);
    await t.ctx.abrir(0); await t.ctx.abrir(0, true);
    assert.deepStrictEqual([(t.f.lista.match(/class="hi-linha/g) || []).length, t.f.msgTxt, t.f.mais], [1, '⚠️ caiu', true], 'o "Ver mais" que falha: o que já está fica, e o botão volta pra tentar de novo'); }
  /* a resposta que chega DEPOIS de a tela mudar (outra posição, outra busca) ou de fecharem não escreve */
  { const t = tela([{ ok: true, linhas: [lin(1, 'diego')], mais: false, segurar: true }]);
    const p = t.ctx.abrir(0); t.ctx.vez(2); t.segura.forEach((s) => s()); await p;
    assert.deepStrictEqual([t.f.lista, t.f.msgTxt], ['', 'carregando…'], 'a tela mudou no meio: nada escrito'); }
  { const t = tela([{ ok: true, linhas: [lin(1, 'diego')], mais: false, segurar: true }]);
    const p = t.ctx.abrir(0); t.ctx.atual({ endereco: { codigo: 'A-01-01-01' }, itens: [{ sku: 'X' }] }); t.segura.forEach((s) => s()); await p;
    assert.strictEqual(t.f.lista, '', 'outra posição aberta no meio: nada escrito'); }
  { const t = tela([{ ok: true, linhas: [lin(1, 'diego')], mais: false, segurar: true }]);
    const p = t.ctx.abrir(0); t.f.hidden = true; t.segura.forEach((s) => s()); await p;
    assert.strictEqual(t.f.lista, '', 'fecharam no meio: nada escrito'); }
  /* fecharam e abriram de novo ANTES de a resposta chegar: a de antes não escreve (a 1ª página entraria duas vezes, e o "mais",
     que pula as linhas que estão na tela, pularia lançamentos de verdade) — a velha chegando depois da nova, e antes */
  { const t = tela([{ ok: true, linhas: [lin(8, 'velho'), lin(7, 'velho')], mais: true, segurar: true },
    { ok: true, linhas: [lin(2, 'lucas'), lin(1, 'diego')], mais: true, segurar: true }, { ok: true, linhas: [lin(0, 'ana')], mais: false }]);
    const p1 = t.ctx.abrir(0); await t.ctx.abrir(0); const p2 = t.ctx.abrir(0);
    t.segura[1](); await p2; t.segura[0](); await p1;
    assert.deepStrictEqual([(t.f.lista.match(/class="hi-linha/g) || []).length, /velho/.test(t.f.lista), t.f.msgTxt, t.f.mais], [2, false, '', true], 'a velha chegou depois da nova: só a nova');
    await t.ctx.abrir(0, true);
    assert.deepStrictEqual([t.pedidos[2], (t.f.lista.match(/class="hi-linha/g) || []).length], ['/localizacao-historico?sku=KJGD-339-PRETO&limite=20&pular=2', 3], 'e o "mais" pula só o que está na tela'); }
  { const t = tela([{ ok: true, linhas: [lin(8, 'velho')], mais: true, segurar: true }, { ok: true, linhas: [lin(2, 'lucas')], mais: false, segurar: true }]);
    const p1 = t.ctx.abrir(0); await t.ctx.abrir(0); const p2 = t.ctx.abrir(0);
    t.segura[0](); await p1;
    assert.deepStrictEqual([t.f.lista, t.f.msgTxt, t.f.mais], ['', 'carregando…', false], 'a velha chegou antes da nova: nada escrito, segue carregando');
    t.segura[1](); await p2;
    assert.deepStrictEqual([/por lucas/.test(t.f.lista), /velho/.test(t.f.lista), t.f.msgTxt], [true, false, ''], 'e a nova escreve'); }
  { const t = tela([Object.assign(new Error('a velha caiu'), { segurar: true }), { ok: true, linhas: [lin(2, 'lucas')], mais: false, segurar: true }]);
    const p1 = t.ctx.abrir(0); await t.ctx.abrir(0); const p2 = t.ctx.abrir(0);
    t.segura[0](); await p1;
    assert.strictEqual(t.f.msgTxt, 'carregando…', 'a velha que falhou não escreve o erro no quadro novo');
    t.segura[1](); await p2;
    assert.deepStrictEqual([/por lucas/.test(t.f.lista), t.f.msgTxt], [true, ''], 'e a nova escreve'); }
  { const t = tela([{ ok: true, linhas: [lin(2, 'lucas'), lin(1, 'diego')], mais: true }, { ok: true, linhas: [lin(0, 'velho')], mais: false, segurar: true },
    { ok: true, linhas: [lin(2, 'lucas'), lin(1, 'diego')], mais: true }]);
    await t.ctx.abrir(0); const pm = t.ctx.abrir(0, true); await t.ctx.abrir(0); await t.ctx.abrir(0);
    t.segura[0](); await pm;
    assert.deepStrictEqual([(t.f.lista.match(/class="hi-linha/g) || []).length, /velho/.test(t.f.lista), t.f.mais], [2, false, true], 'o "mais" de antes de fechar e abrir de novo não entra'); }
  /* o produto da vizinha: o pedido leva a dona */
  { const f = quadro(), pedidos = [];
    const ctx = new Function('$', 'sub', 'api', 'INV', 'esc', 'quando', 'donoUrl', 'A', 'let atual = A, vezTela = 1;\nconst HIST_PROD = 20;\n' + m[1] + '\nreturn historicoDoProduto;')(
      () => ({ querySelector: () => ({ setAttribute() {}, focus() {} }) }), () => ({ querySelector: () => f }), async (u) => { pedidos.push(u); return { ok: true, linhas: [], mais: false }; }, INV, (s) => String(s), (q) => q,
      (x) => (x && x.empresa ? '&empresa=' + encodeURIComponent(x.empresa) : ''), { endereco: { codigo: 'J-06-02-02' }, itens: [{ sku: 'A&B 1', empresa: 'good', empresa_nome: 'GOOD' }] });
    await ctx(0);
    assert.deepStrictEqual(pedidos, ['/localizacao-historico?sku=A%26B%201&limite=20&pular=0&empresa=good'], 'o da vizinha: com a dona (e o SKU codificado)'); }
  /* o histórico sem o produto em cada linha (opc.semProduto); a aba 🕘 Histórico continua com ele */
  { const um = [lin(1, 'diego')];
    assert.ok(!/hi-prod/.test(INV.historicoHtml(um, { semProduto: true })) && /class="hi-prod"/.test(INV.historicoHtml(um, {})) && INV.historicoHtml(um, { semProduto: true }).endsWith('</div></div>'), 'semProduto: só a linha de cima'); }

  /* ═══ D — o estilo ═══ */
  const css = HTML.slice(HTML.indexOf('<style>'), HTML.indexOf('</style>'));
  const tem = (s, nome) => assert.ok(css.includes(s), nome + ': ' + s);
  tem('    .item.com-formas{display:grid;grid-template-columns:56px minmax(0,auto) auto auto auto auto minmax(0,1fr) auto;gap:3px 8px;align-items:center}\n', 'a coluna a mais na grade');
  tem('    .item.com-formas .lado-qtd .bt-hist{grid-column:6}', 'o 🕘 logo depois da 🏷️ (coluna 5)');
  tem('    .item.com-formas button.qtd{grid-column:8;grid-row:1/3;justify-self:stretch}', 'a quantidade uma coluna pra lá');
  tem('    .item.com-formas .formas>.bt-tirar{grid-column:8}\n', 'o 🗑️ também');
  tem('    .item.com-formas .formas>.forma{grid-column:1/9;grid-row:5}', 'o quadro aberto na largura toda');
  tem('    .item.com-formas .formas>.forma.hi{grid-row:6}\n', 'o 🕘 aberto numa linha dele, embaixo da Contagem ou do Mover aberto (na mesma linha, um tapava o outro)');
  /* e nenhuma regra da grade põe os quadros de volta numa linha só (o quadro largo não mexe na linha deles) */
  assert.deepStrictEqual(css.match(/\.formas>\.forma(\.hi)?\{[^}]*grid-row:[^}]*\}/g), ['.formas>.forma{grid-column:1/9;grid-row:5}', '.formas>.forma.hi{grid-row:6}'], 'as linhas dos quadros abertos');
  tem('      .item.com-formas{grid-template-columns:56px minmax(0,1fr) auto auto auto auto minmax(16px,.5fr) auto;column-gap:14px}', 'no quadro largo também');
  tem("    .item.com-formas .lado-qtd .etq-produto::before{content:'🏷️'}\n    .item.com-formas .lado-qtd .bt-hist{font-size:0} .item.com-formas .lado-qtd .bt-hist::before{content:'🕘';font-size:12px}\n", 'abaixo de 1200 px de quadro: só os ícones');
  tem("    @container (min-width:1200px){\n      .item.com-formas .lado-qtd .etq-produto::before{content:'🏷️ Etiqueta'}\n      .item.com-formas .lado-qtd .bt-hist{font-size:13px} .item.com-formas .lado-qtd .bt-hist::before{content:none}\n    }\n", 'no quadro bem largo: com o nome');
  { const k = css.indexOf("    @container (min-width:1200px){"), k9 = css.indexOf('    @container (min-width:900px){');
    assert.ok(k9 > 0 && k > k9, 'o de 1200 vem depois do de 900 (ganha dele)'); }
  tem("    .info>.lado-qtd{display:grid;grid-template-columns:1fr 1fr} .lado-qtd button.qtd{grid-column:1/3}\n    .lado-qtd .bt-hist{padding:3px 4px;font-size:0} .lado-qtd .bt-hist::before{content:'🕘';font-size:15px}\n", 'no celular: a 🏷️ e o 🕘 lado a lado, embaixo da quantidade');
  { const k = css.indexOf("    .info>.lado-qtd{display:grid;"), cel = css.lastIndexOf('  @media (max-width:600px){', k);
    assert.ok(cel > 0 && k > cel && css.indexOf('\n  }\n', cel) > k, 'só no celular (dentro do @media (max-width:600px) mais perto)'); }
  tem('  .lado-qtd .bt-hist[aria-expanded="true"]{background:var(--girassol-fraco);border-color:var(--girassol)}', 'aberto: marcado');

  _fim = true;
  console.log('ok — o 🕘 Histórico de um produto: o SKU exato e a dona dele (a vizinha é outro produto), o botão ao lado da 🏷️, o quadro embaixo do produto (mais antigos, fechar, vazio, falha, resposta velha) e o estilo em cada largura');
})().catch((e) => { console.error(e); process.exit(1); });
