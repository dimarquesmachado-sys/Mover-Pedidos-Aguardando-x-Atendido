'use strict';
/* 01/12 — a PRIMEIRA IMPRESSÃO na tela de 🏷️ Endereços. O dono: "pra 1ª impressão, tem algum atalho rápido que já venha o
   que preciso? Já as etiquetinhas do prédio pra colar na coluna e as etiquetas de longarina pra saírem já tudo de uma vez?"
     A  a fila (E.filaPrimeira, a função de produção): prédio por prédio, a placa de coluna e depois as posições; porta-palete
        na 10×15, estante na 4×2,5; só `true` liga cada tipo; rua de 2 letras não cabe na pequena
     B  a tela (o script de verdade, DOM de mentira): escolhe a rua, CONFERE (quanto sai e onde), imprime o que conferiu, na
        ordem; mudou a escolha → a conferência não vale; o galpão inteiro vai rua por rua; a 4×2,5 e a 10×15 não saem
        misturadas na mesma impressora; parou no meio → diz o que saiu e onde parou; uma impressão por vez
     C  o texto do "Onde colar" (braço esquerdo = 01; nível 01 primeiro; por que a bandeja é sempre apartamento 01) */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const P = require('../lib/galpao-planta');
const ETQ = require('../lib/checkout/painel/etiqueta-endereco');
const tela = require('../lib/checkout/painel/enderecos');
const { lerPdf } = require('./_pdf-etiquetas-ler');

const dePredios = (cods) => P.enderecosDosPredios(cods).enderecos;
const rua = (l) => { const r = P.ruas().find((x) => x.rua === l); return r.impar.concat(r.par).map((p) => p.codigo); };
/* a placa de coluna é uma por LADO do prédio: placa:A-01/01#1 = prédio A-01, apartamento 01 (a coluna da esquerda), parte 1 */
const rot = (x) => x.tamanho + ':' + x.item.codigo + (x.tamanho === 'placa' ? '/' + String(x.item.apto).padStart(2, '0') + '#' + x.item.parte : '');
const TUDO = { placaPalete: true, posPalete: true, posEstante: true, placaEstante: true };

/* ═══ A ═══ a fila */
let f = ETQ.filaPrimeira(dePredios(rua('A')), { placaPalete: true, posPalete: true, posEstante: true });
assert.deepStrictEqual([f.ok, f.total], [true, { placas: 66, grandes: 168, pequenas: 0 }], 'rua A: 66 placas (por lado e no máximo 3 códigos cada: 14 prédios de 4 a 6 níveis = 4 placas; o A-17 e o A-20, de 3 níveis, e o A-14, A-16 e A-18, de 2 = 2) + 168 posições');
/* o A-01 (5 níveis × 2 apartamentos): as placas da esquerda (3 + 2 níveis), as da direita e, em seguida, as 10 posições dele; depois o A-02 */
assert.deepStrictEqual(f.fila.slice(0, 15).map(rot), ['placa:A-01/01#1', 'placa:A-01/01#2', 'placa:A-01/02#1', 'placa:A-01/02#2',
  '10x15:A-01-01-01', '10x15:A-01-01-02', '10x15:A-01-02-01', '10x15:A-01-02-02', '10x15:A-01-03-01', '10x15:A-01-03-02', '10x15:A-01-04-01', '10x15:A-01-04-02', '10x15:A-01-05-01', '10x15:A-01-05-02',
  'placa:A-02/01#1'], 'prédio por prédio: as placas (esquerda, direita) e depois as posições');
assert.deepStrictEqual(f.fila.slice(0, 4).map((x) => [x.item.titulo, x.item.lado, x.item.parte + '/' + x.item.partes, x.item.niveis.map((n) => n.codigos.join())]),
  [['PALETE DA ESQUERDA', 'esquerda', '1/2', ['A-01-05-01', 'A-01-04-01', 'A-01-03-01']], ['PALETE DA ESQUERDA', 'esquerda', '2/2', ['A-01-02-01', 'A-01-01-01']],
    ['PALETE DA DIREITA', 'direita', '1/2', ['A-01-05-02', 'A-01-04-02', 'A-01-03-02']], ['PALETE DA DIREITA', 'direita', '2/2', ['A-01-02-02', 'A-01-01-02']]], 'cada placa é uma coluna de paletes, de cima pra baixo, no máximo 3 códigos');
/* em toda a fila: cada posição vem depois da placa do prédio DELA e antes da placa do prédio seguinte */
{ let atual = null; const fora = [];
  for (const x of f.fila) { if (x.tamanho === 'placa') atual = x.item.codigo; else if (x.item.codigo.slice(0, 4) !== atual) fora.push(x.item.codigo); }
  assert.deepStrictEqual(fora, [], 'nenhuma posição longe da placa do prédio dela'); }
assert.deepStrictEqual([...new Set(f.fila.map((x) => x.tamanho))].sort(), ['10x15', 'placa'], 'porta-palete: tudo no rolo 10×15');
/* estante: a bandeja na pequena; a placa só se pedir */
f = ETQ.filaPrimeira(dePredios(rua('G')), { placaPalete: true, posPalete: true, posEstante: true });
assert.deepStrictEqual([f.total, [...new Set(f.fila.map((x) => x.tamanho))], f.fila[0].item.codigo], [{ placas: 0, grandes: 0, pequenas: 34 }, ['4x2.5'], 'G-01-01-01']);
f = ETQ.filaPrimeira(dePredios(rua('G')), TUDO);
assert.deepStrictEqual([f.total, f.fila.slice(0, 2).map(rot)], [{ placas: 16, grandes: 0, pequenas: 34 }, ['placa:G-01/01#1', 'placa:G-01/01#2']]);
/* cada caixinha liga só o tipo dela — e só com `true` de verdade */
assert.deepStrictEqual(ETQ.filaPrimeira(dePredios(rua('F')), { placaPalete: true }).total, { placas: 4, grandes: 0, pequenas: 0 }, 'só a placa');
assert.deepStrictEqual(ETQ.filaPrimeira(dePredios(rua('F')), { posPalete: true }).total, { placas: 0, grandes: 10, pequenas: 0 }, 'só as posições');
assert.deepStrictEqual(ETQ.filaPrimeira(dePredios(rua('F')), { posEstante: true, placaEstante: true }), { ok: true, fila: [], total: { placas: 0, grandes: 0, pequenas: 0 } }, 'rua de porta-palete sem nada de porta-palete marcado: fila vazia');
assert.deepStrictEqual(ETQ.filaPrimeira(dePredios(rua('G')), { placaPalete: true, posPalete: true }).fila, [], 'rua de estante sem nada de estante marcado');
assert.deepStrictEqual(ETQ.filaPrimeira(dePredios(rua('F')), { placaPalete: 'sim', posPalete: 1, posEstante: 'true' }).fila, [], 'só true liga');
assert.deepStrictEqual([ETQ.filaPrimeira([], TUDO), ETQ.filaPrimeira(null, null)].map((x) => x.fila.length), [0, 0]);
/* duas ruas juntas (o que a tela nunca manda, mas a função aguenta): cada prédio no tipo dele */
f = ETQ.filaPrimeira(dePredios(['F-01', 'G-01']), { placaPalete: true, posPalete: true, posEstante: true });
assert.deepStrictEqual(f.total, { placas: 4, grandes: 10, pequenas: 4 });
/* rua de DUAS letras não cabe na pequena: recusa (não imprime barra cortada) */
f = ETQ.filaPrimeira([{ rua: 'AB', predio: 1, nivel: 1, apto: 1, codigo: 'AB-01-01-01', tipo: 'estante', seta: 'cima' }], { posEstante: true });
assert.deepStrictEqual(f, { ok: false, erro: 'AB-01-01-01 não cabe na etiqueta pequena (4×2,5): rua de duas letras — imprima essa rua pelo mapa, na 10×5 ou na 10×15' });

/* ═══ B ═══ a tela */
class El {
  constructor(id) { this.id = id; this.textContent = ''; this._html = ''; this.filhos = []; this.className = ''; this.value = ''; this.disabled = false; this.checked = false; this.hidden = false;
    this.attrs = {}; this.ouvintes = {}; this.dataset = {}; this.style = {}; this.firstChild = { nodeValue: '' }; }
  set innerHTML(v) { this._html = String(v); this.filhos = []; }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(t, fn) { this.ouvintes[t] = fn; }
  appendChild(c) { this.filhos.push(c); return c; }
  scrollIntoView() {}
  getContext() { return this.ctx || (this.ctx = {}); }
  click() { this.cliques = (this.cliques || 0) + 1; }
  remove() { this.removido = true; }
}
/* os pontos de mentira da etiqueta (pro PDF): do tamanho do ROLO de verdade, com o rótulo escrito nos primeiros bytes da
   imagem — dá pra ler, no arquivo baixado, qual etiqueta ficou em cada página */
const ROLO_PONTOS = { '10x15': [800, 1200], placa: [800, 1200], '10x5': [800, 400], '4x2.5': [320, 200] };
function bitsComRotulo(rotulo, W, H) {
  const bits = new Uint8Array(W * H), b = Buffer.from(rotulo + '\0');
  for (let k = 0; k < b.length; k++) for (let j = 0; j < 8; j++) bits[k * 8 + j] = (b[k] >> (7 - j)) & 1;
  return bits;
}
const rotuloDaPagina = (pg) => pg.dados.subarray(0, pg.dados.indexOf(0)).toString();
const HTML = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
function montar(o) {
  const opc = o || {}, els = {}, pedidos = [], impressos = [], destinos = [], guardado = Object.assign({}, opc.guardado);
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos']]) el(id).value = v;
  /* as caixinhas como a página entrega: marcadas as que têm `checked` no HTML */
  for (const m of HTML.matchAll(/<input type="checkbox" id="(p[A-Za-z]+)"( checked)?/g)) el(m[1]).checked = !!m[2];
  const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => (typeof obj === 'string' ? obj : '') });
  const rotas = Object.assign({
    '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas(), totais: P.totais() }],
    '/enderecos-lista': () => [200, { ok: true, enderecos: [] }],
    '/qz-cert': () => [200, ''],
    '/enderecos-gerar': (p) => { const g = P.enderecosDosPredios(p.corpo.predios); return [200, Object.assign({ ok: true, enderecos: g.enderecos }, p.corpo.registrar ? { novos: g.enderecos.length, ja: 0 } : {})]; },
  }, opc.rotas);
  const fetch = async (url, op) => {
    const caminho = String(url).replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
    const pedido = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
    pedidos.push(pedido);
    if (opc.segurar && opc.segurar(pedido)) await new Promise((r) => { pedido.soltar = r; });
    const r = (rotas[caminho] || (() => [404, { ok: false, erro: 'sem rota ' + caminho }]))(pedido);
    return resposta(r[0], r[1]);
  };
  /* o desenho deixa no "canvas" o que foi desenhado; o ZPL carrega isso — dá pra ler, na impressão, o que saiu e em que ordem */
  const E = Object.assign({}, ETQ, {
    TAMANHOS: { '10x15': { W: 4, H: 4 }, '10x5': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
    desenhar: (ctx, it, tam) => { ctx.rotulo = tam + ':' + it.codigo; }, desenharPlaca: (ctx, it) => { ctx.rotulo = 'placa:' + it.codigo + '/' + String(it.apto).padStart(2, '0') + '#' + it.parte; },
    zplDoCanvas: (ctx) => '^XA' + ctx.rotulo + '^XZ',
    bitsDoCanvas: (ctx, tam) => { const t = opc.pontos ? opc.pontos(ctx.rotulo, tam) : ROLO_PONTOS[tam]; return { bits: bitsComRotulo(ctx.rotulo, t[0], t[1]), W: t[0], H: t[1] }; },
  });
  let falhaQZ = opc.falhaQZ || (() => false);
  const qz = {
    api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
    websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => opc.impressoras || ['Zebra ZD220', 'Pequena'] },
    configs: { create: (p) => ({ p }) },
    print: async (cfg, d) => { if (falhaQZ(impressos.length)) throw new Error('a impressora não respondeu'); impressos.push(d[0].data); destinos.push(cfg.p); },
  };
  /* os arquivos que a tela entrega ao navegador: o <a download> clicado e o Blob por trás do endereço dele */
  const ancoras = [], blobs = {};
  const document = { getElementById: el, createElement: (t) => { const e = new El(t); if (t === 'a') ancoras.push(e); return e; }, querySelector: () => null, querySelectorAll: () => [], body: new El('body') };
  const caixa = { document, fetch, EtiquetaEndereco: E, qz, console, innerWidth: 1280,
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } }, addEventListener() {},
    prompt: () => (opc.resposta ? opc.resposta() : null), alert() {},
    Blob: global.Blob, Response: global.Response, CompressionStream: opc.semCompressao ? undefined : global.CompressionStream,
    URL: { createObjectURL: (b) => { const n = Object.keys(blobs).length + 1; if (opc.falhaUrl && opc.falhaUrl(n)) throw new Error('o navegador recusou o arquivo'); blobs['blob:' + n] = b; return 'blob:' + n; }, revokeObjectURL() {} },
    setTimeout: (f, ms) => { if (!ms) setImmediate(f); return 0; } };
  caixa.window = caixa;
  vm.createContext(caixa);
  const blocos = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  vm.runInContext(blocos.find((b) => b.includes('raiz.MapaGalpao = api')), caixa);
  vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);   /* o que escreve o PDF: o de produção */
  vm.runInContext(blocos.find((b) => b.includes("const MOD = '")), caixa);
  /* as etiquetas que saíram, uma por uma, com a impressora: [['Zebra ZD220', 'placa:A-01/01#1'], …] */
  const saiu = () => impressos.flatMap((z, i) => z.split('\n').map((x) => [destinos[i], x.replace(/^\^XA|\^XZ$/g, '')]));
  const gerar = (registrar) => pedidos.filter((p) => p.caminho === '/enderecos-gerar' && p.corpo.registrar === registrar);
  /* os PDFs baixados, abertos pelo leitor independente: [{ nome, tipo, paginas: [rótulos], mm: [l, a], comprimida, titulo }] */
  const baixados = async () => Promise.all(ancoras.filter((a) => a.cliques).map(async (a) => {
    const blob = blobs[a.href], pdf = lerPdf(Buffer.from(await blob.arrayBuffer()));
    return { nome: a.download, tipo: blob.type, paginas: pdf.paginas.map(rotuloDaPagina), mm: [...new Set(pdf.paginas.map((p) => p.larguraMm + 'x' + p.alturaMm))], comprimida: pdf.paginas.every((p) => p.comprimida), titulo: pdf.titulo, noCorpo: document.body.filhos.includes(a), removido: !!a.removido };
  }));
  return { caixa, el, pedidos, impressos, destinos, guardado, saiu, gerar, baixados, ancoras, trocarFalha: (fn) => { falhaQZ = fn; } };
}
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const escolher = (t, v) => { t.el('pRua').value = v; t.caixa.primRuaMudou(); };       /* o onchange da lista de ruas */
const marcar = (t, id, v) => { t.el(id).checked = v; t.caixa.primMarcou(id); };         /* o onchange de cada caixinha */
const COM_PEQUENA = { gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Pequena' };

let terminou = false;
process.on('exit', (c) => { if (!c && !terminou) { console.error('✗ o teste parou no meio (promessa sem resposta)'); process.exitCode = 1; } });
(async () => {
  /* a tela abre: a lista das ruas (com o galpão inteiro por último); nada escolhido, nada a conferir */
  const t = montar(); await folga();
  const op = t.el('pRua').innerHTML;
  assert.deepStrictEqual([...op.matchAll(/<option value="([^"]*)">/g)].map((m) => m[1]), [''].concat(P.ruas().map((r) => r.rua), ['*']));
  assert.ok(op.includes('<option value="A">Rua A · porta-palete · 19 prédios · 168 posições</option>') && op.includes('<option value="G">Rua G · estante · 8 prédios · 34 posições</option>') &&
    op.includes('<option value="*">GALPÃO INTEIRO · 14 ruas · 875 posições</option>'), op.slice(0, 200));
  assert.deepStrictEqual([t.el('btPrimVer').disabled, t.el('btPrimImprimir').disabled], [true, true]);
  await t.caixa.primConferir(); await t.caixa.primImprimir();
  assert.strictEqual(t.gerar(false).length + t.gerar(true).length, 0, 'sem rua escolhida, nada sai');
  /* como a página entrega as caixinhas: tudo do porta-palete e a bandeja; a placa da estante é opcional */
  assert.deepStrictEqual(['pPlacaPalete', 'pPosPalete', 'pPosEstante', 'pPlacaEstante'].map((id) => t.el(id).checked), [true, true, true, false]);

  /* ── 01/12 — o dono escolheu a Rua D: "veio clicado estante, mas só tem porta-palete nessa rua D". As caixinhas do tipo que
     a rua NÃO tem ficam desmarcadas e travadas (apagadas), com a linha dizendo por quê; a vontade de quem marcou fica
     guardada e volta na rua que tem aquele tipo ── */
  { const q = montar(); await folga();
    const marcas = () => ['pPlacaPalete', 'pPosPalete', 'pPosEstante', 'pPlacaEstante'].map((id) => (q.el(id).checked ? 'x' : '-') + (q.el(id).disabled ? '!' : ''));
    const aviso = () => (q.el('primAviso').hidden ? null : q.el('primAviso').textContent);
    assert.deepStrictEqual([marcas(), aviso()], [['x', 'x', 'x', '-'], null], 'sem rua escolhida: tudo solto, como a página entrega');
    escolher(q, 'C');
    assert.deepStrictEqual([marcas(), aviso()], [['x', 'x', '-!', '-!'], 'A Rua C só tem porta-palete — as opções de estante não se aplicam.'], 'rua só de porta-palete: estante desmarcada e travada');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(q.caixa.primOpcoes())), { placaPalete: true, posPalete: true, posEstante: false, placaEstante: false });
    escolher(q, 'K');
    assert.deepStrictEqual([marcas(), aviso()], [['-!', '-!', 'x', '-'], 'A Rua K só tem estante — as opções de porta-palete não se aplicam.'], 'rua só de estante: porta-palete desmarcado e travado; a bandeja volta');
    marcar(q, 'pPlacaEstante', true); escolher(q, 'C'); marcar(q, 'pPlacaPalete', false);
    assert.deepStrictEqual(marcas(), ['-', 'x', '-!', '-!'], 'na C: tirou a placa do porta-palete');
    escolher(q, 'K');
    assert.deepStrictEqual(marcas(), ['-!', '-!', 'x', 'x'], 'de volta na K: a placa da estante que ela tinha marcado continua marcada');
    escolher(q, '*');
    assert.deepStrictEqual([marcas(), aviso()], [['-', 'x', 'x', 'x'], null], 'galpão inteiro: tudo solto, com o que ela escolheu em cada rua');
    escolher(q, 'C'); escolher(q, '');
    assert.deepStrictEqual([marcas(), aviso()], [['-', 'x', 'x', 'x'], null], 'voltou pra "escolha a rua": tudo solto de novo');
    /* e o que sai é o de sempre: a C confere só os prédios dela, e nada de bandeja (02/12: a rua de exemplo era a D — ela ganhou a estante D-22) */
    escolher(q, 'C'); marcar(q, 'pPlacaPalete', true);
    const pc = q.caixa.primConferir(); await folga(); await pc;
    assert.deepStrictEqual([q.gerar(false).length, q.gerar(false)[0].corpo.predios.length, /bandeja/.test(q.el('resumoPrim').innerHTML)], [1, 20, false], q.el('resumoPrim').innerHTML.slice(0, 300)); }
  /* 02/12 — a rua D ganhou a estante fina D-22 (o dono: "tem 1 estante fina atrás do D-20 … vai ser a D-22"): ela agora tem os
     dois tipos — nada travado, e a conferência da D com só a bandeja marcada leva só o D-22 */
  { const q = montar(); await folga();
    escolher(q, 'D');
    assert.deepStrictEqual([['pPlacaPalete', 'pPosPalete', 'pPosEstante'].map((id) => q.el(id).disabled), q.el('primAviso').hidden], [[false, false, false], true], 'a D tem porta-palete e estante');
    marcar(q, 'pPlacaPalete', false); marcar(q, 'pPosPalete', false);
    const pc = q.caixa.primConferir(); await folga(); await pc;
    assert.deepStrictEqual(q.gerar(false).map((c) => c.corpo.predios), [['D-22']], 'só a bandeja: só a estante da D'); }
  /* um galpão que só tem porta-palete: no "galpão inteiro" a estante trava do mesmo jeito, e a linha (que fala de UMA rua) não aparece */
  { const q = montar({ rotas: { '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas().filter((r) => r.impar.concat(r.par).every((p) => p.tipo !== 'estante')), totais: P.totais() }] } }); await folga();
    escolher(q, '*');
    assert.deepStrictEqual([['pPlacaPalete', 'pPosPalete', 'pPosEstante', 'pPlacaEstante'].map((id) => [q.el(id).checked, q.el(id).disabled]), q.el('primAviso').hidden, q.el('primAviso').textContent],
      [[[true, false], [true, false], [false, true], [false, true]], true, '']); }
  /* ao montar, as caixinhas voltam pro que está guardado (o navegador pode devolver a tela com uma caixinha diferente) */
  { const q = montar({ segurar: (p) => p.caminho === '/enderecos-planta' }); await folga();
    q.el('pPlacaEstante').checked = true; q.el('pPosPalete').checked = false;
    q.pedidos.find((p) => p.soltar).soltar(); await folga();
    assert.deepStrictEqual(['pPlacaPalete', 'pPosPalete', 'pPosEstante', 'pPlacaEstante'].map((id) => q.el(id).checked), [true, true, true, false]); }

  /* ── a rua A: confere (só pergunta — não cadastra) e imprime o que conferiu, na ordem de colar, tudo na Zebra ── */
  escolher(t, 'A');
  assert.strictEqual(t.el('btPrimVer').disabled, false);
  await t.caixa.primConferir();
  assert.deepStrictEqual([t.gerar(false).length, t.gerar(true).length, t.gerar(false)[0].corpo], [1, 0, { predios: rua('A'), registrar: false }], 'conferir só pergunta');
  assert.strictEqual(t.el('resumoPrim').innerHTML, '<div><b>Rua A:</b> 66 placas de coluna (10×15 cm, vertical) + 168 etiquetas de posição (10×15 cm, horizontal)</div><div><b>Na Zebra (rolo 10×15 cm):</b> 234</div>');
  assert.deepStrictEqual([t.el('btPrimImprimir').disabled, t.el('btPrimImprimir').textContent, t.el('msgPrim').textContent, t.el('btPrimVer').disabled], [false, '🖨️ Imprimir tudo (234)', 'confira os rolos e mande: 234 etiquetas', false], 'conferiu: libera o imprimir (e dá pra conferir de novo)');
  const listas = () => t.pedidos.filter((p) => p.caminho === '/enderecos-lista').length, l0 = listas();
  await t.caixa.primImprimir(); await folga();
  assert.deepStrictEqual(t.gerar(true).map((p) => p.corpo), [{ predios: rua('A'), registrar: true }], 'imprimir cadastra a rua');
  assert.strictEqual(listas(), l0 + 1, 'a lista dos cadastrados recarrega');
  const esperado = ETQ.filaPrimeira(dePredios(rua('A')), { placaPalete: true, posPalete: true, posEstante: true }).fila.map(rot);
  assert.deepStrictEqual(t.saiu().map((x) => x[1]), esperado, 'sai o que a fila manda, na ordem');
  assert.deepStrictEqual([...new Set(t.saiu().map((x) => x[0]))], ['Zebra ZD220'], 'tudo na Zebra');
  assert.deepStrictEqual([t.el('msgPrim').textContent, t.el('msgPrim').className, t.el('btPrimImprimir').disabled, t.el('btPrimVer').disabled],
    ['✅ enviado pra impressora: rua A · 168 endereço(s) novo(s) cadastrado(s)', 'msg ok', false, false]);

  /* ── mudou a escolha: a conferência não vale mais (e a que ainda estava a caminho não libera o imprimir) ── */
  marcar(t, 'pPlacaPalete', false);
  assert.deepStrictEqual([t.el('btPrimImprimir').disabled, t.el('btPrimImprimir').textContent, t.el('resumoPrim').innerHTML, t.el('msgPrim').textContent], [true, '🖨️ Imprimir tudo', '', '']);
  const n0 = t.gerar(true).length; await t.caixa.primImprimir();
  assert.strictEqual(t.gerar(true).length, n0, 'sem conferir de novo, não imprime');
  await t.caixa.primConferir();
  assert.ok(t.el('resumoPrim').innerHTML.startsWith('<div><b>Rua A:</b> 168 etiquetas de posição (10×15 cm, horizontal)</div>') && t.el('btPrimImprimir').textContent === '🖨️ Imprimir tudo (168)', 'só as posições');
  { const s = montar({ segurar: (p) => p.caminho === '/enderecos-gerar' }); await folga();
    escolher(s, 'F'); const c = s.caixa.primConferir(); await folga();
    escolher(s, 'E');   /* trocou a rua com a conferência da F a caminho */
    s.pedidos.find((p) => p.soltar).soltar(); await c; await folga();
    assert.deepStrictEqual([s.el('btPrimImprimir').disabled, s.el('resumoPrim').innerHTML, s.el('btPrimVer').disabled], [true, '', false], 'a conferência velha não libera o imprimir');
    await s.caixa.primImprimir(); assert.strictEqual(s.gerar(true).length, 0); }

  /* ── rua de estante: as bandejas na impressora pequena; a placa só se marcar ── */
  { const g = montar({ guardado: COM_PEQUENA }); await folga();
    escolher(g, 'G'); await g.caixa.primConferir();
    assert.strictEqual(g.el('resumoPrim').innerHTML, '<div><b>Rua G:</b> 34 etiquetas de bandeja (4×2,5 cm, horizontal)</div><div><b>Na impressora pequena (Pequena, rolo 4×2,5 cm):</b> 34</div>');
    await g.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([[...new Set(g.saiu().map((x) => x[0]))], g.saiu().length, g.saiu()[0][1]], [['Pequena'], 34, '4x2.5:G-01-01-01']);
    /* com a placa da estante: a placa na Zebra e as bandejas na pequena — nunca os dois no mesmo envio */
    marcar(g, 'pPlacaEstante', true); await g.caixa.primConferir();
    assert.ok(g.el('resumoPrim').innerHTML.includes('16 placas de coluna (10×15 cm, vertical) + 34 etiquetas de bandeja (4×2,5 cm, horizontal)') && g.el('resumoPrim').innerHTML.includes('<b>Na Zebra (rolo 10×15 cm):</b> 16 · <b>Na impressora pequena (Pequena, rolo 4×2,5 cm):</b> 34'));
    const antes = g.impressos.length; await g.caixa.primImprimir(); await folga();
    const lotes = g.impressos.slice(antes).map((z, i) => [g.destinos[antes + i], [...new Set(z.split('\n').map((x) => (/4x2\.5:/.test(x) ? 'pequena' : 'grande')))].join('+')]);
    assert.deepStrictEqual([...new Set(lotes.map((l) => l.join(' ← ')))].sort(), ['Pequena ← pequena', 'Zebra ZD220 ← grande'], 'cada rolo na impressora dele, sem misturar');
    assert.deepStrictEqual(g.saiu().slice(34, 37).map((x) => x.join(' ')), ['Zebra ZD220 placa:G-01/01#1', 'Zebra ZD220 placa:G-01/01#2', 'Pequena 4x2.5:G-01-01-01'], 'na ordem de colar: as placas do prédio (2 partes) e depois as bandejas dele'); }

  /* ── os dois rolos na mesma impressora: recusa (na conferência; e de novo na hora, com a Zebra que o QZ escolhe) ── */
  { const s = montar(); await folga();   /* sem a impressora pequena escolhida */
    escolher(s, 'G'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir();
    assert.ok(/^⚠️ as bandejas \(4×2,5 cm\) e as etiquetas 10×15 cm são rolos diferentes e sairiam na mesma impressora — escolha a impressora da etiqueta pequena em "🖨️ Impressoras", no alto da tela, ou desmarque/.test(s.el('msgPrim').textContent) && s.el('btPrimImprimir').disabled && s.el('resumoPrim').innerHTML === '', s.el('msgPrim').textContent);
    /* só as bandejas (um rolo só): pode sair na Zebra, com o rolo trocado — como o mapa já faz */
    marcar(s, 'pPlacaEstante', false); await s.caixa.primConferir();
    assert.ok(s.el('resumoPrim').innerHTML.endsWith('<div><b>Na Zebra, com o rolo 4×2,5 cm</b> (a impressora pequena não está escolhida — troque o rolo antes de mandar): 34</div>'), 'diz onde vai sair de verdade');
    await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([[...new Set(s.saiu().map((x) => x[0]))], s.saiu().length], [['Zebra ZD220'], 34]);
    /* a pequena "escolhida" é a própria Zebra que o QZ vai usar: só dá pra saber na hora — recusa antes de cadastrar */
    const q = montar({ guardado: { gbkp_printer_etq: 'Zebra ZD220' } }); await folga();
    escolher(q, 'G'); marcar(q, 'pPlacaEstante', true); await q.caixa.primConferir();
    assert.strictEqual(q.el('btPrimImprimir').disabled, false, 'na conferência ainda não se sabe qual é a Zebra');
    await q.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([q.gerar(true).length, q.impressos.length, /^⚠️ parou: as bandejas \(4×2,5 cm\) e as etiquetas 10×15 cm são rolos diferentes/.test(q.el('msgPrim').textContent)], [0, 0, true], q.el('msgPrim').textContent); }

  /* ── as impressoras conferidas no começo valem até o fim do trabalho (Codex #1038): trocar a impressora na tela com a
     impressão em andamento não manda a bandeja pro rolo da Zebra (nem a placa pra outra impressora) ── */
  { const s = montar({ guardado: COM_PEQUENA, segurar: (p) => p.caminho === '/enderecos-gerar' && p.corpo.registrar === true }); await folga();
    escolher(s, 'K'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir();
    const a = s.caixa.primImprimir(); await folga();
    s.guardado.gbkp_printer_etq = 'Zebra ZD220'; s.guardado.gbkp_printer = 'Outra';   /* trocaram as duas no meio */
    s.pedidos.find((p) => p.soltar).soltar(); await a; await folga();
    assert.deepStrictEqual([...new Set(s.saiu().map((x) => x[0] + ' ← ' + (/^4x2\.5:/.test(x[1]) ? 'bandeja' : 'placa')))].sort(), ['Pequena ← bandeja', 'Zebra ZD220 ← placa'], 'as impressoras do começo do trabalho');
    assert.deepStrictEqual([s.saiu().length, s.el('msgPrim').className], [24, 'msg ok']); }
  /* … e trocar a impressora (qualquer uma das duas) invalida a conferência: o resumo dizia onde ia sair */
  { let resp = '2';
    const s = montar({ guardado: COM_PEQUENA, resposta: () => resp }); await folga();
    escolher(s, 'K'); await s.caixa.primConferir();
    assert.strictEqual(s.el('btPrimImprimir').disabled, false);
    resp = '1'; await s.caixa.escolherImpressoraPequena();   /* a pequena vira a Zebra ZD220 */
    assert.deepStrictEqual([s.guardado.gbkp_printer_etq, s.el('btPrimImprimir').disabled, s.el('resumoPrim').innerHTML], ['Zebra ZD220', true, ''], 'trocou a pequena: confere de novo');
    assert.deepStrictEqual([s.el('impZebra').textContent, s.el('qzPequena').textContent], ['Zebra ZD220', 'Zebra ZD220'], 'o painel 🖨️ diz a pequena nova');
    await s.caixa.primConferir(); assert.strictEqual(s.el('btPrimImprimir').disabled, false);
    resp = '2'; await s.caixa.escolherImpressora();
    assert.deepStrictEqual([s.guardado.gbkp_printer, s.el('btPrimImprimir').disabled], ['Pequena', true], 'trocou a Zebra: confere de novo');
    assert.deepStrictEqual([s.el('impZebra').textContent, s.el('qzStatus').textContent], ['Pequena', 'QZ: conectado'], 'o painel 🖨️ diz a Zebra nova');
    resp = null; await s.caixa.primConferir(); await s.caixa.escolherImpressora();   /* desistiu de trocar: a conferência continua valendo */
    assert.strictEqual(s.el('btPrimImprimir').disabled, false); }
  /* a pequena guardada é a própria Zebra guardada: a conferência já recusa os dois rolos juntos */
  { const s = montar({ guardado: { gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Zebra ZD220' } }); await folga();
    escolher(s, 'K'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir();
    assert.ok(/^⚠️ as bandejas \(4×2,5 cm\) e as etiquetas 10×15 cm são rolos diferentes/.test(s.el('msgPrim').textContent) && s.el('btPrimImprimir').disabled); }

  /* ── só o tipo marcado é perguntado ao servidor (Codex #1038): o galpão inteiro só com as bandejas não toca nas ruas de
     porta-palete — um conflito de cadastro na rua A não barra as estantes ── */
  { const s = montar({ guardado: COM_PEQUENA, rotas: { '/enderecos-gerar': (p) => (p.corpo.predios[0].startsWith('A-') ? [409, { ok: false, erro: 'o A-01 já está colado como estante' }]
      : [200, Object.assign({ ok: true, enderecos: P.enderecosDosPredios(p.corpo.predios).enderecos }, p.corpo.registrar ? { novos: 1, ja: 0 } : {})]) } }); await folga();
    escolher(s, '*'); marcar(s, 'pPlacaPalete', false); marcar(s, 'pPosPalete', false);
    await s.caixa.primConferir();
    const letra = (p) => p.corpo.predios[0].split('-')[0];
    assert.deepStrictEqual([s.gerar(false).map(letra), s.el('msgPrim').textContent, s.el('btPrimImprimir').disabled], [['D', 'G', 'H', 'K', 'L', 'M', 'N'], 'confira os rolos e mande: 165 etiquetas em 7 ruas', false], 'só as ruas que têm estante (02/12: a D, com o D-22; a N nova)');
    await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.gerar(true).map(letra), s.saiu().length], [['D', 'G', 'H', 'K', 'L', 'M', 'N'], 165], 'e só elas são cadastradas e impressas');
    /* com o porta-palete marcado, a rua A é perguntada — e o erro diz em qual rua foi */
    marcar(s, 'pPosPalete', true); await s.caixa.primConferir();
    assert.deepStrictEqual([s.el('msgPrim').textContent, s.el('btPrimImprimir').disabled], ['⚠️ rua A: o A-01 já está colado como estante', true]); }

  /* ── sem impressora (ou sem o QZ): para ANTES de cadastrar qualquer rua — mesmo com um rolo só ── */
  { const s = montar({ impressoras: [] }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir(); await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.gerar(true).length, s.impressos.length, s.el('msgPrim').textContent, s.el('btPrimImprimir').disabled], [0, 0, '⚠️ parou: nenhuma impressora encontrada no QZ', false]); }
  { const s = montar({ rotas: { '/enderecos-planta': () => [500, { ok: false, erro: 'caiu' }] } }); await folga();
    s.el('pRua').value = '*'; await s.caixa.primConferir(); await s.caixa.primImprimir();
    assert.deepStrictEqual([s.el('pRua').innerHTML, s.gerar(false).length + s.gerar(true).length], ['<option value="">— o galpão não carregou: recarregue a página —</option>', 0], 'sem a planta: diz, e nada sai'); }

  /* ── o GALPÃO INTEIRO: rua por rua (o servidor aceita até 400 por pedido); cada rua cadastrada e impressa na vez dela ── */
  { const g = montar({ guardado: COM_PEQUENA }); await folga();
    escolher(g, '*'); await g.caixa.primConferir();
    const ruas = P.ruas().map((r) => r.rua);
    assert.deepStrictEqual(g.gerar(false).map((p) => p.corpo.predios[0].split('-')[0]), ruas, 'uma pergunta por rua, na ordem');
    assert.ok(g.gerar(false).every((p) => P.enderecosDosPredios(p.corpo.predios).enderecos.length <= 400), 'nenhum pedido passa do teto do servidor');
    const r = g.el('resumoPrim').innerHTML;
    assert.ok(r.includes('<div><b>Rua F:</b> 4 placas de coluna (10×15 cm, vertical) + 10 etiquetas de posição (10×15 cm, horizontal)</div>') && r.includes('<div><b>Rua K:</b> 18 etiquetas de bandeja (4×2,5 cm, horizontal)</div>') &&
      r.endsWith('<div><b>Na Zebra (rolo 10×15 cm):</b> 981 · <b>Na impressora pequena (Pequena, rolo 4×2,5 cm):</b> 165</div>'), r.slice(-200));
    assert.deepStrictEqual([g.el('btPrimImprimir').textContent, g.el('msgPrim').textContent], ['🖨️ Imprimir tudo (1146)', 'confira os rolos e mande: 1146 etiquetas em 14 ruas']);
    await g.caixa.primImprimir(); await folga();
    assert.deepStrictEqual(g.gerar(true).map((p) => p.corpo.predios[0].split('-')[0]), ruas, 'cadastra rua por rua');
    assert.deepStrictEqual([g.saiu().length, g.saiu().filter((x) => x[0] === 'Pequena').length, g.saiu().filter((x) => x[0] === 'Pequena').every((x) => /^4x2\.5:/.test(x[1])), g.saiu().filter((x) => x[0] !== 'Pequena').some((x) => /^4x2\.5:/.test(x[1]))],
      [1146, 165, true, false], 'as 165 bandejas na pequena (159 das estantes + as 6 do D-22), o resto na Zebra (710 posições + 271 placas de porta-palete)');
    assert.deepStrictEqual([...new Set(g.saiu().map((x) => x[1].replace(/^[^:]+:([A-Z]+)-.*/, '$1')))], ruas, 'as ruas saem na ordem');
    assert.strictEqual(g.el('msgPrim').textContent, '✅ enviado pra impressora: 14 ruas (A, B, C, D, E, F, G, H, J, K, L, M, N, MZ) · 875 endereço(s) novo(s) cadastrado(s)');
    /* só o que é de porta-palete: as ruas de estante ficam de fora (não é erro) */
    marcar(g, 'pPosEstante', false); await g.caixa.primConferir();
    assert.ok(!g.el('resumoPrim').innerHTML.includes('Rua G') && g.el('msgPrim').textContent === 'confira os rolos e mande: 981 etiquetas em 8 ruas'); }

  /* ── nada do que está marcado existe na rua: diz, e não libera ── */
  { const s = montar(); await folga();
    escolher(s, 'G'); marcar(s, 'pPosEstante', false); await s.caixa.primConferir();
    assert.deepStrictEqual([s.el('msgPrim').textContent, s.el('btPrimImprimir').disabled, s.gerar(false).length], ['⚠️ nada pra imprimir: o que está marcado não existe nessa rua', true, 0], 'a rua do tipo desmarcado nem é perguntada');
    escolher(s, '*'); for (const id of ['pPlacaPalete', 'pPosPalete']) marcar(s, id, false); await s.caixa.primConferir();
    assert.strictEqual(s.el('msgPrim').textContent, '⚠️ nada pra imprimir: o que está marcado não existe no galpão'); }

  /* ── parou no meio ── */
  { /* o servidor recusa a rua C (ex.: prédio já colado como outro tipo): A e B já saíram, a C em diante não */
    const s = montar({ guardado: COM_PEQUENA, rotas: { '/enderecos-gerar': (p) => (p.corpo.registrar && p.corpo.predios[0].startsWith('C-') ? [409, { ok: false, erro: 'o C-01 já está colado como estante' }]
      : [200, Object.assign({ ok: true, enderecos: P.enderecosDosPredios(p.corpo.predios).enderecos }, p.corpo.registrar ? { novos: 1, ja: 0 } : {})]) } }); await folga();
    escolher(s, '*'); await s.caixa.primConferir(); await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual(s.gerar(true).map((p) => p.corpo.predios[0].split('-')[0]), ['A', 'B', 'C'], 'parou na C: a D em diante nem é cadastrada');
    assert.deepStrictEqual([...new Set(s.saiu().map((x) => x[1].replace(/^[^:]+:([A-Z]+)-.*/, '$1')))], ['A', 'B']);
    assert.deepStrictEqual([s.el('msgPrim').textContent, s.el('msgPrim').className, s.el('btPrimImprimir').disabled, s.el('btPrimVer').disabled],
      ['✅ já saiu: rua A, B · ⚠️ parou na rua C: o C-01 já está colado como estante — confira o que saiu e continue escolhendo a rua C', 'msg erro', false, false]); }
  { /* a impressora cai no 2º envio da rua (os envios mudam de impressora a cada prédio na rua de estante com placa) */
    const s = montar({ guardado: COM_PEQUENA, falhaQZ: (n) => n === 2 }); await folga();
    escolher(s, 'K'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir(); await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual(s.saiu().map((x) => x[1]), ['placa:K-01/01#1', 'placa:K-01/01#2', '4x2.5:K-01-01-01', '4x2.5:K-01-02-01', '4x2.5:K-01-03-01', '4x2.5:K-01-04-01', '4x2.5:K-01-05-01', '4x2.5:K-01-06-01']);
    assert.strictEqual(s.el('msgPrim').textContent, '⚠️ parou na rua K (8 de 24 enviadas): a impressora não respondeu — confira o que saiu e continue escolhendo a rua K');
    /* liberou: dá pra mandar de novo */
    s.trocarFalha(() => false); const antes = s.saiu().length; await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.saiu().length - antes, s.el('msgPrim').className], [24, 'msg ok']); }

  /* ═══ 01/12 — 📄 BAIXAR PDF (o dono, de outro computador, sem a Zebra: "se eu quiser imprimir do meu, preciso do PDF.
     disponibiliza por favor essa opção"). As mesmas etiquetas, na mesma ordem, num arquivo: uma por página, a página do
     tamanho da etiqueta no rolo; um arquivo por rolo; cadastra como a impressão; não usa impressora ═══ */
  { const s = montar(); await folga();                       /* nenhuma impressora escolhida, como no computador dele */
    assert.strictEqual(s.el('btPrimPdf').disabled, true, 'sem conferir, não tem PDF');
    await s.caixa.primPdf();
    assert.deepStrictEqual([s.gerar(true).length, (await s.baixados()).length], [0, 0], 'sem conferir, o PDF não faz nada');
    escolher(s, 'A'); assert.strictEqual(s.el('btPrimPdf').disabled, true);
    await s.caixa.primConferir();
    assert.deepStrictEqual([s.el('btPrimPdf').disabled, s.el('btPrimImprimir').disabled], [false, false], 'conferiu: libera os dois');
    await s.caixa.primPdf(); await folga();
    const arqs = await s.baixados();
    assert.strictEqual(arqs.length, 1);
    const a = arqs[0];
    assert.deepStrictEqual([a.nome, a.tipo, a.mm, a.paginas.length, a.comprimida, a.titulo, a.noCorpo, a.removido],
      ['etiquetas-rua-A-rolo-10x15.pdf', 'application/pdf', ['100x150'], 234, true, 'Etiquetas do galpão · rua A · rolo 10×15 cm', true, true], 'um arquivo, páginas de 10×15 cm, comprimido');
    assert.deepStrictEqual(a.paginas, ETQ.filaPrimeira(dePredios(rua('A')), { placaPalete: true, posPalete: true, posEstante: true }).fila.map(rot), 'as mesmas etiquetas da impressão, na ordem de colar');
    assert.deepStrictEqual(a.paginas.slice(0, 5), ['placa:A-01/01#1', 'placa:A-01/01#2', 'placa:A-01/02#1', 'placa:A-01/02#2', '10x15:A-01-01-01']);
    assert.deepStrictEqual([s.gerar(true).length, s.gerar(true)[0].corpo, s.impressos.length], [1, { predios: rua('A'), registrar: true }, 0], 'cadastra a rua como a impressão; nada vai pra impressora');
    assert.deepStrictEqual([s.el('msgPrim').textContent, s.el('msgPrim').className],
      ['✅ PDF baixado: etiquetas-rua-A-rolo-10x15.pdf (234 etiquetas, página de 10×15 cm) · 168 endereço(s) novo(s) cadastrado(s) — imprima em "tamanho real"', 'msg ok']);
    assert.deepStrictEqual([s.el('btPrimPdf').disabled, s.el('btPrimImprimir').disabled, s.el('btPrimVer').disabled], [false, false, false], 'terminou: tudo liberado de novo');
    marcar(s, 'pPlacaPalete', false);
    assert.deepStrictEqual([s.el('btPrimPdf').disabled, s.el('btPrimImprimir').disabled], [true, true], 'mudou a escolha: confere de novo antes do PDF'); }
  /* bandeja + placa na rua de estante, SEM impressora pequena: imprimir não pode (os dois rolos sairiam na mesma) — mas
     o PDF não usa impressora: sai um arquivo por rolo */
  { const s = montar(); await folga();
    escolher(s, 'G'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir();
    const aviso = s.el('msgPrim').textContent;
    assert.ok(/^⚠️ as bandejas \(4×2,5 cm\) e as etiquetas 10×15 cm são rolos diferentes e sairiam na mesma impressora — .* — ou baixe o PDF, que sai num arquivo por rolo$/.test(aviso), aviso);
    assert.deepStrictEqual([s.el('btPrimImprimir').disabled, s.el('btPrimPdf').disabled, s.el('resumoPrim').innerHTML], [true, false, ''], 'o Imprimir travado, o PDF liberado');
    await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.gerar(true).length, s.impressos.length, s.el('msgPrim').textContent], [0, 0, aviso], 'chamar o Imprimir à força não faz nada: nem cadastra, nem troca o aviso');
    await s.caixa.primPdf(); await folga();
    const arqs = await s.baixados();
    assert.deepStrictEqual(arqs.map((a) => [a.nome, a.mm, a.paginas.length, a.titulo]), [['etiquetas-rua-G-rolo-10x15.pdf', ['100x150'], 16, 'Etiquetas do galpão · rua G · rolo 10×15 cm'], ['etiquetas-rua-G-rolo-4x2.5.pdf', ['40x25'], 34, 'Etiquetas do galpão · rua G · rolo 4×2,5 cm']], 'um arquivo por rolo');
    assert.ok(arqs[0].paginas.every((x) => /^placa:G-/.test(x)) && arqs[1].paginas.every((x) => /^4x2\.5:G-/.test(x)) && arqs[1].paginas[0] === '4x2.5:G-01-01-01', 'cada rolo só com as etiquetas dele, na ordem');
    assert.strictEqual(s.el('msgPrim').textContent, '✅ PDF baixado: etiquetas-rua-G-rolo-10x15.pdf (16 etiquetas, página de 10×15 cm) e etiquetas-rua-G-rolo-4x2.5.pdf (34 etiquetas, página de 4×2,5 cm) · 34 endereço(s) novo(s) cadastrado(s) — imprima em "tamanho real"');
    assert.deepStrictEqual([s.el('btPrimImprimir').disabled, s.el('btPrimPdf').disabled, s.impressos.length], [true, false, 0], 'depois do PDF o Imprimir continua travado pelos rolos'); }
  /* o galpão (só as placas de porta-palete e as bandejas, pra ser rápido): rua por rua, dois arquivos */
  { const s = montar(); await folga();
    escolher(s, '*'); marcar(s, 'pPosPalete', false); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    const arqs = await s.baixados();
    assert.deepStrictEqual(arqs.map((a) => [a.nome, a.mm, a.paginas.length, a.titulo]), [['etiquetas-galpao-rolo-10x15.pdf', ['100x150'], 271, 'Etiquetas do galpão · galpão inteiro · rolo 10×15 cm'], ['etiquetas-galpao-rolo-4x2.5.pdf', ['40x25'], 165, 'Etiquetas do galpão · galpão inteiro · rolo 4×2,5 cm']]);
    assert.deepStrictEqual(s.gerar(true).map((p) => p.corpo.predios[0].split('-')[0]), P.ruas().map((r) => r.rua), 'cadastra rua por rua, na ordem');
    assert.deepStrictEqual([...new Set(arqs[0].paginas.map((x) => x.replace(/^placa:([A-Z]+)-.*/, '$1')))], ['A', 'B', 'C', 'D', 'E', 'F', 'J', 'MZ'], 'as placas na ordem das ruas'); }
  /* parou no meio (a rua C deu conflito no cadastro): NENHUM arquivo é baixado — e a tela diz onde parou */
  { const s = montar({ rotas: { '/enderecos-gerar': (p) => (p.corpo.registrar && p.corpo.predios[0].startsWith('C-') ? [409, { ok: false, erro: 'o C-01 já está colado como estante' }]
      : [200, Object.assign({ ok: true, enderecos: P.enderecosDosPredios(p.corpo.predios).enderecos }, p.corpo.registrar ? { novos: 1, ja: 0 } : {})]) } }); await folga();
    escolher(s, '*'); marcar(s, 'pPosPalete', false); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    assert.deepStrictEqual([(await s.baixados()).length, s.ancoras.length, s.gerar(true).map((p) => p.corpo.predios[0].split('-')[0])], [0, 0, ['A', 'B', 'C']], 'parou na C: nada baixado, a D em diante nem é cadastrada');
    assert.deepStrictEqual([s.el('msgPrim').textContent, s.el('msgPrim').className, s.el('btPrimPdf').disabled, s.el('btPrimVer').disabled],
      ['⚠️ o PDF não saiu (parou na rua C): o C-01 já está colado como estante — nenhum arquivo foi baixado', 'msg erro', false, false]); }
  /* uma etiqueta que sai fora do tamanho do rolo não entra no arquivo: para e diz qual (nunca um PDF com página errada) */
  { const s = montar({ pontos: (rotulo, tam) => (rotulo === '10x15:F-01-02-01' ? [800, 1000] : ROLO_PONTOS[tam]) }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    assert.deepStrictEqual([(await s.baixados()).length, s.el('msgPrim').textContent],
      [0, '⚠️ o PDF não saiu (parou na rua F): a etiqueta F-01-02-01 saiu com 800 × 1000 pontos, fora do rolo 10×15 cm — nenhum arquivo foi baixado']); }
  /* o navegador recusou o 2º arquivo na hora de entregar: a tela não diz "nenhum" — diz que um já tinha saído */
  { const s = montar({ falhaUrl: (n) => n === 2 }); await folga();
    escolher(s, 'G'); marcar(s, 'pPlacaEstante', true); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    assert.deepStrictEqual([(await s.baixados()).map((a) => a.nome), s.el('msgPrim').textContent, s.el('msgPrim').className],
      [['etiquetas-rua-G-rolo-10x15.pdf'], '⚠️ o PDF não saiu: o navegador recusou o arquivo — 1 arquivo já tinha sido baixado', 'msg erro']); }
  { const s = montar({ falhaUrl: () => true }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    assert.deepStrictEqual([(await s.baixados()).length, s.el('msgPrim').textContent], [0, '⚠️ o PDF não saiu: o navegador recusou o arquivo — nenhum arquivo foi baixado']); }
  /* navegador sem compressão: o arquivo sai igual, com a imagem crua */
  { const s = montar({ semCompressao: true }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir(); await s.caixa.primPdf(); await folga();
    const [a] = await s.baixados();
    assert.deepStrictEqual([a.nome, a.comprimida, a.paginas.length, a.paginas[0], a.paginas[13]], ['etiquetas-rua-F-rolo-10x15.pdf', false, 14, 'placa:F-01/01#1', '10x15:F-01-05-02']); }
  /* um trabalho por vez: com o PDF sendo montado, o Imprimir, outro PDF e o Conferir esperam */
  { const s = montar({ segurar: (p) => p.caminho === '/enderecos-gerar' && p.corpo.registrar === true }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir();
    const a = s.caixa.primPdf(); await folga();
    assert.deepStrictEqual([s.el('btPrimPdf').disabled, s.el('btPrimImprimir').disabled, s.el('btPrimVer').disabled], [true, true, true]);
    s.caixa.primPdf(); s.caixa.primImprimir(); s.caixa.primConferir(); await folga();   /* sem await: se um deles passasse, ficaria esperando o servidor */
    assert.deepStrictEqual([s.gerar(true).length, s.gerar(false).length], [1, 1], 'o 2º PDF, o imprimir e o conferir esperam');
    s.pedidos.filter((p) => p.soltar).forEach((p) => p.soltar()); await a; await folga();
    assert.deepStrictEqual([(await s.baixados()).map((x) => x.paginas.length), s.impressos.length, s.el('btPrimPdf').disabled, s.el('btPrimImprimir').disabled], [[14], 0, false, false]); }
  /* … e com a impressão andando, o PDF espera */
  { const s = montar({ segurar: (p) => p.caminho === '/enderecos-gerar' && p.corpo.registrar === true }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir();
    const a = s.caixa.primImprimir(); await folga();
    assert.strictEqual(s.el('btPrimPdf').disabled, true);
    s.caixa.primPdf(); await folga();
    assert.strictEqual(s.gerar(true).length, 1, 'o PDF não entra no meio da impressão');
    s.pedidos.filter((p) => p.soltar).forEach((p) => p.soltar()); await a; await folga();
    assert.deepStrictEqual([(await s.baixados()).length, s.saiu().length, s.el('btPrimPdf').disabled], [0, 14, false]); }
  /* a página: o botão ao lado do Imprimir, a explicação, e o que escreve o PDF dentro dela */
  assert.ok(/<button id="btPrimImprimir"[^>]*>🖨️ Imprimir tudo<\/button>\s*<button id="btPrimPdf" onclick="primPdf\(\)" disabled[^>]*>📄 Baixar PDF<\/button>/.test(HTML), 'o botão do PDF ao lado do Imprimir, travado até conferir');
  assert.ok(HTML.includes('O <b>📄 Baixar PDF</b> gera as mesmas etiquetas num arquivo — uma por página, no tamanho do rolo') && HTML.includes('em <b>tamanho real</b> (sem "ajustar à página"); ele também cadastra as posições.'), 'a explicação do PDF');
  assert.ok(HTML.includes('raiz.PdfEtiquetas = api') && !HTML.includes('{{PDF_JS}}') && HTML.indexOf('raiz.PdfEtiquetas = api') < HTML.indexOf("const MOD = '"), 'o que escreve o PDF vai dentro da página, antes do script dela');

  /* ── uma impressão por vez; e conferir não roda no meio da impressão ── */
  { const s = montar({ segurar: (p) => p.caminho === '/enderecos-gerar' && p.corpo.registrar === true }); await folga();
    escolher(s, 'F'); await s.caixa.primConferir();
    const a = s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.el('btPrimImprimir').disabled, s.el('btPrimVer').disabled], [true, true]);
    s.caixa.primImprimir(); s.caixa.primConferir(); await folga();   /* sem await: se um deles passasse, ficaria esperando o servidor */
    assert.deepStrictEqual([s.gerar(true).length, s.gerar(false).length], [1, 1], 'o 2º imprimir e o conferir esperam');
    s.pedidos.filter((p) => p.soltar).forEach((p) => p.soltar()); await a; await folga();
    assert.deepStrictEqual([s.saiu().length, s.el('btPrimImprimir').disabled], [14, false]); }   /* F: 4 placas + 10 posições */
  { /* o servidor devolve, na hora de imprimir, um endereço que não cabe na pequena (não era o que foi conferido): para e diz */
    const AB = [{ rua: 'AB', predio: 1, nivel: 1, apto: 1, codigo: 'AB-01-01-01', tipo: 'estante', seta: 'cima' }];
    const s = montar({ guardado: COM_PEQUENA, rotas: { '/enderecos-gerar': (p) => [200, p.corpo.registrar ? { ok: true, enderecos: AB, novos: 1, ja: 0 } : { ok: true, enderecos: P.enderecosDosPredios(p.corpo.predios).enderecos }] } }); await folga();
    escolher(s, 'K'); await s.caixa.primConferir(); await s.caixa.primImprimir(); await folga();
    assert.deepStrictEqual([s.impressos.length, s.el('msgPrim').textContent], [0, '⚠️ parou na rua K: AB-01-01-01 não cabe na etiqueta pequena (4×2,5): rua de duas letras — imprima essa rua pelo mapa, na 10×5 ou na 10×15 — confira o que saiu e continue escolhendo a rua K']); }

  /* a página: fora da vista no dia a dia (02/12: é a ÚLTIMA aba — era um card fechado em cima do mapa); as 4 caixinhas; os dois botões */
  assert.ok(/<div class="carta" id="cartaPrim" data-painel="prim" hidden>\s*<h2>🚀 Primeira impressão[^<]*<\/h2>/.test(HTML) && /data-aba="lista"[^\n]*\n\s*<button type="button" role="tab" data-aba="prim" aria-selected="false" onclick="verAba\('prim'\)">/.test(HTML) && !HTML.includes('<details class="carta" id="cartaPrim"'));
  assert.ok(/<select id="pRua" onchange="primRuaMudou\(\)">/.test(HTML) && (HTML.match(/<input type="checkbox" id="p(?:PlacaPalete|PosPalete|PosEstante|PlacaEstante)"(?: checked)? onchange="primMarcou\(this\.id\)">/g) || []).length === 4);
  assert.ok(/<\/div>\s*<div id="primAviso" class="dica" hidden><\/div>\s*<div class="acoes">\s*<button id="btPrimVer"/.test(HTML) && HTML.includes('.marcas label:has(input:disabled){opacity:.42}'), 'a linha do aviso logo abaixo das caixinhas; a caixinha travada fica apagada');
  /* o dono, 01/12: "essas informações não tão muito claras. não diz tamanho em todos em cm. se é vertical ou horizontal também" —
     cada caixinha diz o tamanho em cm e a posição da etiqueta; a explicação do cartão e o seletor avulso também */
  /* 02/12 — no mesmo padrão das listas de formato (o dono: "Etiqueta de Coluna/Viga, Vertical/Horizontal, medida") */
  for (const [id, texto] of [['pPlacaPalete', 'Porta-palete: Etiqueta de Coluna · Vertical · 10×15 cm (uma por lado do prédio, no poste daquele lado)'], ['pPosPalete', 'Porta-palete: Etiqueta de Viga · Horizontal · 10×15 cm (uma por posição)'],
    ['pPosEstante', 'Estante: Etiqueta de Bandeja · Horizontal · 4×2,5 cm (uma por bandeja, na impressora pequena)'], ['pPlacaEstante', 'Estante: Etiqueta de Coluna · Vertical · 10×15 cm (opcional: a bandeja já leva a etiqueta dela)']]) {
    assert.ok(new RegExp('<label><input type="checkbox" id="' + id + '"[^>]*> ' + texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</label>').test(HTML), id + ': ' + texto);
  }
  assert.ok(HTML.includes('no mesmo rolo 10×15 cm — a placa na vertical, a etiqueta da') && HTML.includes('saem na impressora pequena (4×2,5 cm).'), 'a explicação do cartão');
  assert.ok(HTML.includes('<select id="fUmTam"><option value="10x15" selected>Etiqueta de Viga · Horizontal · 10×15 cm</option><option value="4x2.5">Etiqueta de Bandeja · Horizontal · 4×2,5 cm</option><option value="10x5">Etiqueta de Viga · Horizontal · 10×5 cm</option></select>'), 'o formato do endereço avulso');
  assert.ok(!/>[^<]*(?:10×15|10×5|4×2,5)(?! cm)[^<]*<\/(?:option|label)>/.test(HTML), 'nenhuma opção nem caixinha mostra tamanho sem "cm"');
  assert.ok(/<button id="btPrimVer" onclick="primConferir\(\)" disabled>/.test(HTML) && /<button id="btPrimImprimir" class="principal" onclick="primImprimir\(\)" disabled>/.test(HTML));

  /* ═══ C ═══ o "Onde colar" (o dono, 01/12): sempre de frente, 01 = braço esquerdo, 02 = braço direito, um palete só = só
     o 01; porta-palete começando pelo nível 01, depois os das vigas; estante: por que sem divisória é sempre apartamento 01 */
  const dica = HTML.slice(HTML.indexOf('<h3>📌 Onde colar</h3>'), HTML.indexOf('<b>Durabilidade:</b>')).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  assert.ok(dica.includes('fique sempre de frente pra estrutura. O 01 é o do seu braço esquerdo (o palete da esquerda) e o 02 é o do braço direito (o palete da direita)'), dica.slice(0, 600));
  assert.ok(dica.includes('Nível com um palete só (um único apartamento) leva só o 01.'));
  assert.ok(dica.indexOf('Nível 01 (o chão):') > 0 && dica.indexOf('Nível 01 (o chão):') < dica.indexOf('Nível 02 pra cima (os das vigas):') && dica.indexOf('Nível 02 pra cima') < dica.indexOf('Placa de coluna:'), 'o nível 01 primeiro, depois os das vigas');
  assert.ok(dica.includes('A etiqueta vai na primeira viga acima, com a seta ▼') && dica.includes('a etiqueta vai na viga em que o palete está apoiado (a de baixo dele), com a seta ▲'));
  /* o dono, 01/12: "quando é essa etiqueta do nível 1, seta pra baixo, onde eu colo na viga, mais lateral nas pontas ou mais ao
     meio? tem lugar certo?" — no meio do palete dela; e as duas da primeira viga sempre na mesma ordem */
  assert.ok(dica.includes('Em que ponto da viga: no meio do palete a que a etiqueta pertence — a do apartamento 01 no meio da metade esquerda da viga, a do 02 no meio da metade direita; viga de um palete só, no meio da viga. Nunca na ponta, colada no poste') &&
    dica.includes('as duas de cada palete ficam lado a lado, ▼ à esquerda e ▲ à direita, sempre nessa ordem'), dica.slice(600, 1500));
  assert.ok(dica.indexOf('Nível 02 pra cima') < dica.indexOf('Em que ponto da viga') && dica.indexOf('Em que ponto da viga') < dica.indexOf('Placa de coluna:'), 'o ponto da viga vem depois dos níveis e antes da placa');
  /* 01/12 — a placa é uma por lado; e a regra do poste dividido (o dono: "a dúvida é na 2ª coluna, porque vão ter 2 placas de prédio") */
  assert.ok(dica.includes('Placa de coluna: é uma por lado do prédio, com um código por nível e no máximo 3 códigos por etiqueta') &&
    /* o dono: "não colocar prédio D-06 em todas as placas, só em uma […] o estoquista pode cortar a sobra, e o resto vem colando embaixo […] só atualizar também as instruções lá no painel" */
    dica.includes('Prédio com mais de 3 níveis sai em mais de uma etiqueta de cada lado: só a primeira leva o cabeçalho (o prédio e o lado); as outras são a continuação, no mesmo desenho, já começando no primeiro código — de quem ela é vem escrito no rodapé, abaixo do corte.') &&
    /* 01/12 (2) — o dono: "tira do topo, deixa lá embaixo no rodapé (senão o estoquista vai ter que cortar também o alto da etiqueta)" */
    dica.includes('Onde sobrar etiqueta em branco vem a linha tracejada CORTE AQUI: corte no estilete (só embaixo) e cole a continuação logo abaixo da primeira — fica parecendo uma placa só.') &&
    /* o dono: "tem coluna um pouco no limite. acho que dava pra centralizar tudo em 8 cm. o resto fica só complemento, enfeite na etiqueta" */
    dica.includes('Tudo o que importa (o prédio, a seta, o nível e o código de barras) fica nos 8 cm do meio da etiqueta: se o poste for mais estreito que ela, o que passar de cada lado é só margem — pode dobrar ou cortar.') && dica.includes('A PALETE DA ESQUERDA (seta →) vai no poste da esquerda do prédio; a PALETE DA DIREITA (seta ←), no poste da direita.') &&
    dica.includes('No poste que fica entre dois prédios vão duas, na altura dos olhos, uma encostada na outra: em cima a de seta → (do prédio que começa à direita do poste) e embaixo a de seta ← (do prédio que termina à esquerda).'), dica.slice(dica.indexOf('Placa de coluna:'), dica.indexOf('Placa de coluna:') + 600));
  assert.ok(dica.includes('Na estante não tem palete da esquerda e palete da direita como no porta-palete: a bandeja é um espaço só. Por isso, sem divisória é sempre apartamento 01'));
  assert.ok(dica.includes('Só quando a bandeja tem divisórias cada divisão vira um apartamento, contando da esquerda: 01, 02, 03…'));
  assert.ok(!/venha de onde vier\.\s*Porta-palete: a etiqueta vai na viga embaixo/.test(dica), 'o texto antigo saiu');

  terminou = true;
  console.log('ok — primeira impressão: a fila (placa de coluna + posições, prédio por prédio; porta-palete 10×15, bandeja 4×2,5), a tela confere antes, imprime o que conferiu, galpão inteiro rua por rua, cada rolo na impressora dele, diz onde parou; e o "Onde colar" novo');
})().catch((e) => { console.error(e); process.exit(1); });
