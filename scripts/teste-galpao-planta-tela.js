'use strict';
/* 01/12 — A TELA DE ENDEREÇOS COM RESPOSTA ATRASADA. O Codex no #1029: o estoquista pede a prévia, muda os prédios (ou o
   tamanho, ou toca em Limpar) antes de o servidor responder — e a resposta velha chegava depois, desenhava a prévia e
   liberava o Imprimir dos prédios antigos com o resumo dizendo outra coisa. Aqui o SCRIPT DE PRODUÇÃO da página (o que a
   rota entrega, com o mapa injetado) roda numa caixa com um DOM de mentira e um fetch que só responde quando o teste
   manda — dá pra fazer a resposta chegar na hora errada, de propósito:
     A  mapa: mudou a escolha / Limpar / tamanho com a prévia a caminho → a resposta velha não desenha nem libera nada
     B  mapa: duas prévias, a nova chega antes → vale a nova; erro velho não aparece
     C  mapa: imprimindo, uma impressão por vez; imprime o que a prévia mostrou
     D  faixa digitada: a prévia mais nova vale; com prévia a caminho o Imprimir não imprime a velha
     E  um endereço só: o Imprimir cadastra e imprime O MESMO endereço, mesmo com outro "Ver" terminando no meio; "Ver"
        atrasado não passa por cima do mais novo */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const P = require('../lib/galpao-planta');
const G0 = require('../lib/galpao-enderecos');
const ETQ = require('../lib/checkout/painel/etiqueta-endereco');
const CTX = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, fillRect() {}, fillText() {},
  measureText: (t) => ({ width: String(t).length * 8 }), set font(v) {}, get font() { return ''; } };
const tela = require('../lib/checkout/painel/enderecos');
const MG = require('../lib/checkout/painel/mapa-galpao');
const { lerPdf } = require('./_pdf-etiquetas-ler');
/* os pontos de mentira da etiqueta (pro PDF): do tamanho do rolo de verdade, com o nome da etiqueta escrito nos primeiros
   bytes da imagem — dá pra ler, no arquivo baixado, qual etiqueta ficou em cada página */
const ROLO_PONTOS = { '10x15': [800, 1200], placa: [800, 1200], '10x5': [800, 400], '4x2.5': [320, 200] };
function bitsComRotulo(rotulo, W, H) {
  const bits = new Uint8Array(W * H), b = Buffer.from(rotulo + '\0');
  for (let k = 0; k < b.length; k++) for (let j = 0; j < 8; j++) bits[k * 8 + j] = (b[k] >> (7 - j)) & 1;
  return bits;
}

class El {
  constructor(id) { this.id = id; this.textContent = ''; this._html = ''; this.filhos = []; this.className = ''; this.value = ''; this.disabled = false; this.attrs = {}; this.ouvintes = {}; this.firstChild = { nodeValue: '' }; this.dataset = {}; this.title = ''; this.style = {}; }
  click() { this.cliques = (this.cliques || 0) + 1; }
  getBoundingClientRect() { return { top: (this.topoNaPagina || 0) - (this.janela ? this.janela.pageYOffset || 0 : 0) }; }   /* o topo na JANELA, como o navegador */
  remove() { this.removido = true; }
  /* como uma <select> de verdade (01/12 (7)): trocar as opções escolhe a 1ª; escolher um valor que não está na lista deixa
     sem nenhum (''). Quem não recebeu opções (os campos de texto, as listas escritas no HTML) guarda o que mandarem */
  set innerHTML(v) { this._html = String(v); this.filhos = [];
    const ops = [...this._html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
    if (ops.length) { this._opcoes = ops; this._valor = ops[0]; } }
  get innerHTML() { return this._html; }
  get value() { return this._valor; }
  set value(v) { const s = String(v); this._valor = this._opcoes && !this._opcoes.includes(s) ? '' : s; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(t, f) { this.ouvintes[t] = f; }
  appendChild(c) { this.filhos.push(c); return c; }
  scrollIntoView() {}
  getContext() { return {}; }
}

function montar(opcoes) {
  const o = opcoes || {};
  const els = {}, chamadas = [], desenhados = [], impressos = [], destinos = [], guardado = Object.assign({}, o.guardado);
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos']]) el(id).value = v;
  const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => (typeof obj === 'string' ? obj : '') });
  function fetch(url, op) {
    const c = { url: String(url), corpo: op && op.body ? JSON.parse(op.body) : null, feita: false, res: null };
    const p = new Promise((r) => { c.res = r; });
    if (/\/qz-cert$/.test(c.url)) { c.feita = true; c.res(resposta(200, '')); return p; }
    if (/\/enderecos-lista/.test(c.url)) { c.feita = true; c.res(resposta(200, { ok: true, enderecos: o.lista || [] })); return p; }
    chamadas.push(c);
    return p;
  }
  const E = {
    TAMANHOS: { '10x15': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
    /* o desenho de verdade num canvas de mentira (a recusa da pequena que não cabe é a do módulo de produção) */
    desenhar: (ctx, it, tam) => { ETQ.desenhar(CTX, it, tam); desenhados.push(it.codigo); }, desenharPlaca: (ctx, it) => desenhados.push('placa ' + it.codigo),
    cabePequena: (c) => ETQ.cabePequena(c),
    agruparPlacas: require('../lib/checkout/painel/etiqueta-endereco').agruparPlacas, zplDoCanvas: () => '^XA^XZ',   /* o agrupamento de verdade */
    /* a etiqueta que acabou de ser desenhada (canvasDe desenha e o PDF pede os pontos em seguida), no tamanho do rolo */
    bitsDoCanvas: (ctx, tam) => ({ bits: bitsComRotulo(tam + ' ' + desenhados[desenhados.length - 1], ROLO_PONTOS[tam][0], ROLO_PONTOS[tam][1]), W: ROLO_PONTOS[tam][0], H: ROLO_PONTOS[tam][1] }),
  };
  const qz = {
    api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
    websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => ['Zebra ZD220'] },
    configs: { create: (p) => ({ p }) }, print: async (cfg, d) => { impressos.push(d[0].data); destinos.push(cfg.p); },
  };
  const html = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), { admin: !!o.admin });   /* 02/12: a aba ✏️ Planta só na do admin */
  /* os botões da planta desenhada, do HTML que a rota entrega */
  const desenho = Object.assign(new El('desenho'), { style: { setProperty(k, v) { this[k] = v; } } });   /* as variáveis --ex/--ey ficam no style, como no navegador */
  desenho.dataset.moldura = /data-moldura="([^"]+)"/.exec(html)[1];
  const botoesPlanta = [...html.matchAll(/<button type="button" class="pl" data-predio="([^"]+)"/g)].map((m) => m[1]).concat(o.extra || []).map((c) => { const b = new El('pl'); b.dataset.predio = c; return b; });
  const celulas = () => (els.mapa && els.mapa.innerHTML ? [...els.mapa.innerHTML.matchAll(/data-predio="([^"]+)"/g)].map((m) => ({ dataset: { predio: m[1] }, setAttribute() {} })) : []);
  const ancoras = [], blobs = {};   /* os arquivos que a tela entrega ao navegador */
  const document = {
    getElementById: el, createElement: (t) => { const e = new El(t); if (t === 'a') ancoras.push(e); return e; }, body: new El('body'),
    querySelector: (sel) => (sel === '#planta .pl-desenho' ? desenho : sel === '#cartaEditar' ? (html.includes('id="cartaEditar"') ? el('cartaEditar') : null) : null),
    querySelectorAll: (sel) => (sel === '#planta .pl' ? botoesPlanta : sel === '#mapa .cel, #planta .pl' ? celulas().concat(botoesPlanta) : []),
  };
  el('plantaRolagem').clientWidth = o.largura || 946; el('planta').style = {}; el('planta').topoNaPagina = o.topoPlanta || 0;
  const ouvintesJanela = {};
  const caixa = { document, fetch, EtiquetaEndereco: E, qz, console, innerWidth: o.janela || 1280, innerHeight: o.alturaJanela, pageYOffset: o.rolado || 0,
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
    addEventListener: (t, f) => { ouvintesJanela[t] = f; },
    Blob: global.Blob, Response: global.Response, CompressionStream: global.CompressionStream,
    URL: { createObjectURL: (b) => { const u = 'blob:' + (Object.keys(blobs).length + 1); blobs[u] = b; return u; }, revokeObjectURL() {} },
    setTimeout: (f, ms) => { if (!ms) setImmediate(f); return 0; }, confirm: (q) => { (o.perguntas || []).push(q); return o.confirma !== false; } };
  caixa.window = caixa;
  vm.createContext(caixa);
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const mapa = blocos.filter((b) => b.includes('raiz.MapaGalpao = api')), principal = blocos.filter((b) => b.includes("const MOD = '"));
  assert.deepStrictEqual([mapa.length, principal.length], [1, 1], 'a página tem o mapa e o script principal, uma vez cada');
  vm.runInContext(mapa[0], caixa);
  vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);   /* o que escreve o PDF: o de produção */
  vm.runInContext(principal[0], caixa);
  /* os PDFs baixados, abertos pelo leitor independente */
  const baixados = async () => Promise.all(ancoras.filter((a) => a.cliques).map(async (a) => {
    const pdf = lerPdf(Buffer.from(await blobs[a.href].arrayBuffer()));
    return { nome: a.download, paginas: pdf.paginas.map((pg) => pg.dados.subarray(0, pg.dados.indexOf(0)).toString()), mm: [...new Set(pdf.paginas.map((p) => p.larguraMm + 'x' + p.alturaMm))], titulo: pdf.titulo };
  }));
  return { caixa, el, chamadas, desenhados, impressos, destinos, resposta, botoesPlanta, desenho, guardado, ouvintesJanela, baixados, html };
}

const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

/* um await que nunca volta deixaria o node sair com 0 sem rodar o resto: sair sem chegar ao fim é falha */
let terminou = false;
process.on('exit', (c) => { if (!c && !terminou) { console.error('✗ o teste parou no meio (promessa sem resposta)'); process.exitCode = 1; } });
(async () => {
  const t = montar();
  const { caixa: w, el, chamadas, impressos, desenhados } = t;
  const abertas = (re) => chamadas.filter((c) => !c.feita && re.test(c.url));
  const gerar = () => abertas(/\/enderecos-gerar$/);
  const responder = (c, status, obj) => { c.feita = true; c.res(t.resposta(status, obj)); };
  const tocar = (predio) => el('mapa').ouvintes.click({ target: { closest: () => ({ dataset: { predio } }) } });
  const daPlanta = (c) => { const f = c.corpo.predios ? P.enderecosDosPredios(c.corpo.predios) : P.enderecosDosCodigos(c.corpo.codigos); return Object.assign({ ok: true, enderecos: f.enderecos }, c.corpo.registrar ? { novos: f.enderecos.length, ja: 0 } : {}); };
  const pronto = (rotulo) => [el('btMapaImprimir').disabled, el('btMapaImprimir').textContent, el('previasMapa').filhos.length, el('msgMapa').textContent, rotulo];

  /* a tela abre: a planta chega, nada marcado */
  const [planta] = abertas(/\/enderecos-planta$/);
  responder(planta, 200, { ok: true, ruas: P.ruas(), totais: P.totais() });
  await folga();
  assert.strictEqual(el('resumoMapa').textContent, 'nenhum prédio escolhido');
  assert.strictEqual(el('btMapaVer').disabled, true);

  /* ═══ A ═══ a reprodução do Codex: prévia do A-02 a caminho, Limpar, a resposta chega */
  tocar('A-02');
  w.mapaPrevia();
  let [c1] = gerar();
  assert.deepStrictEqual(c1.corpo, { predios: ['A-02'], registrar: false });
  w.limparMapa();
  responder(c1, 200, daPlanta(c1));
  await folga();
  assert.deepStrictEqual(pronto('Limpar'), [true, '🖨️ Imprimir', 0, '', 'Limpar'], 'a prévia velha não desenha nem libera o imprimir');
  assert.strictEqual(el('resumoMapa').textContent, 'nenhum prédio escolhido');
  assert.strictEqual(el('btMapaVer').disabled, true, 'nada marcado, nada a ver');
  w.mapaImprimir();
  assert.strictEqual(gerar().length, 0, 'o imprimir não manda nada');
  /* tocar em outro prédio com a prévia a caminho */
  tocar('C-05'); w.mapaPrevia(); [c1] = gerar(); tocar('C-05'); tocar('C-07');
  responder(c1, 200, daPlanta(c1)); await folga();
  assert.deepStrictEqual(pronto('outro prédio'), [true, '🖨️ Imprimir', 0, '', 'outro prédio']);
  assert.strictEqual(el('btMapaVer').disabled, false, 'o C-07 marcado: pode pedir a prévia dele');
  /* mudar o tamanho com a prévia a caminho */
  w.mapaPrevia(); [c1] = gerar();
  el('mTam').ouvintes.change();
  responder(c1, 200, daPlanta(c1)); await folga();
  assert.deepStrictEqual(pronto('tamanho'), [true, '🖨️ Imprimir', 0, '', 'tamanho']);
  /* o erro de uma prévia velha também não aparece */
  w.mapaPrevia(); [c1] = gerar(); tocar('C-09');
  responder(c1, 409, { ok: false, erro: 'o prédio C-07 já está cadastrado como ESTANTE', conflitos: ['x'] }); await folga();
  assert.strictEqual(el('msgMapa').textContent, '', 'erro de prévia velha não aparece');
  w.limparMapa();
  /* o formato vem da escolha (estante → a pequena 4×2,5, 01/12; porta-palete ou misturado → 10×15) até trocar à mão; Limpar
     volta ao automático */
  assert.strictEqual(el('mTam').value, '10x15', 'Limpar volta ao automático (o tamanho tinha sido trocado à mão acima)');
  tocar('G-03'); tocar('K-01');
  assert.strictEqual(el('mTam').value, '4x2.5', 'só estante: a pequena da bandeja');
  w.mapaPrevia(); [c1] = gerar(); responder(c1, 200, daPlanta(c1)); await folga();
  assert.strictEqual(el('msgMapa').textContent, '11 etiquetas', 'uma por bandeja (G-03 5 + K-01 6)');
  tocar('A-02');
  assert.strictEqual(el('mTam').value, '10x15', 'com porta-palete junto: 10×15');
  tocar('A-02');
  assert.strictEqual(el('mTam').value, '4x2.5');
  el('mTam').value = '10x5'; el('mTam').ouvintes.change();
  tocar('A-02'); tocar('A-02');
  assert.strictEqual(el('mTam').value, '10x5', 'trocou à mão: a escolha não mexe mais');
  w.limparMapa(); tocar('M-01');
  assert.strictEqual(el('mTam').value, '4x2.5', 'depois do Limpar, automático de novo');
  w.limparMapa();

  /* ═══ B ═══ duas prévias: a nova chega antes da velha */
  tocar('A-02'); w.mapaPrevia(); [c1] = gerar();
  tocar('A-03'); w.mapaPrevia();
  const c2 = gerar().filter((c) => c !== c1)[0];
  assert.deepStrictEqual(c2.corpo.predios, ['A-02', 'A-03']);
  responder(c2, 200, daPlanta(c2)); await folga();
  responder(c1, 200, daPlanta(c1)); await folga();
  assert.deepStrictEqual(pronto('a nova vale'), [false, '🖨️ Imprimir 22', 12, '22 etiquetas (prévia das 12 primeiras)', 'a nova vale']);
  assert.strictEqual(el('btMapaVer').disabled, false);

  /* ═══ C ═══ imprimir o que a prévia mostrou; uma impressão por vez */
  w.mapaImprimir();
  let [ci] = gerar();
  assert.deepStrictEqual(ci.corpo, { predios: ['A-02', 'A-03'], registrar: true });
  assert.deepStrictEqual([el('btMapaImprimir').disabled, el('btMapaVer').disabled], [true, true], 'imprimindo: os dois travados');
  w.mapaImprimir(); w.mapaPrevia();
  assert.strictEqual(gerar().length, 1, 'nem outra impressão nem prévia no meio');
  tocar('B-01');
  assert.strictEqual(el('btMapaVer').disabled, true, 'mudar a escolha imprimindo não libera a prévia');
  w.mapaPrevia();
  assert.strictEqual(gerar().length, 1);
  responder(ci, 200, daPlanta(ci)); await folga();
  assert.strictEqual(impressos.length, 1, 'um lote pra Zebra');
  assert.strictEqual(desenhados.slice(-22).join(' '), P.enderecosDosPredios(['A-02', 'A-03']).enderecos.map((e) => e.codigo).join(' '), 'imprimiu as 22 da prévia');
  assert.strictEqual(el('msgMapa').textContent, '✅ 22 enviada(s) pra Zebra · 22 endereço(s) novo(s) cadastrado(s)');
  assert.deepStrictEqual([el('btMapaImprimir').disabled, el('btMapaVer').disabled], [true, false], 'a escolha mudou no meio: imprimir de novo só com prévia nova');
  /* sem mexer na escolha, o imprimir volta (reimprimir) */
  w.limparMapa(); tocar('J-02'); w.mapaPrevia(); [c1] = gerar(); responder(c1, 200, daPlanta(c1)); await folga();
  w.mapaImprimir(); [ci] = gerar(); responder(ci, 200, daPlanta(ci)); await folga();
  assert.deepStrictEqual([el('btMapaImprimir').disabled, el('btMapaImprimir').textContent], [false, '🖨️ Imprimir 3']);   /* o J-02: 3 níveis × 1 palete (02/12) */

  /* ═══ D ═══ a faixa (01/12 (7): escolhida nas listas — a rua e depois o nível até, como o estoquista faz) */
  const faixa = (rua) => { el('fRua').value = rua; w.faixaMudou('rua'); el('fNAte').value = rua === 'C' ? '2' : '1'; w.faixaMudou('nate'); };
  const daFaixa = (c) => ({ ok: true, enderecos: Array.from({ length: Number(c.corpo.faixa.nivelAte) * 2 }, (x, i) => ({ codigo: c.corpo.faixa.rua + '-01-0' + (1 + (i >> 1)) + '-0' + (1 + (i & 1)), tipo: 'palete' })), novos: 0, ja: 0 });
  faixa('C'); w.previa(); [c1] = gerar();
  faixa('D'); w.previa(); const f2 = gerar().filter((c) => c !== c1)[0];
  responder(f2, 200, daFaixa(f2)); await folga();
  responder(c1, 200, daFaixa(c1)); await folga();
  assert.deepStrictEqual([el('msgFaixa').textContent, el('btImprimir').textContent, el('btImprimir').disabled], ['2 etiquetas', '🖨️ Imprimir 2', false], 'a faixa mais nova vale');
  w.previa(); [c1] = gerar();
  w.imprimirFaixa();
  assert.strictEqual(gerar().length, 1, 'com prévia nova a caminho, o imprimir não sai com a velha');
  responder(c1, 400, { ok: false, erro: 'faixa inválida' }); await folga();
  assert.strictEqual(el('msgFaixa').textContent, '⚠️ faixa inválida');
  faixa('D'); w.previa(); [c1] = gerar(); w.previa(); const f3 = gerar().filter((c) => c !== c1)[0];
  responder(f3, 200, daFaixa(f3)); await folga();
  responder(c1, 400, { ok: false, erro: 'velho' }); await folga();
  assert.strictEqual(el('msgFaixa').textContent, '2 etiquetas', 'erro de prévia velha não apaga a nova');
  w.imprimirFaixa(); [ci] = gerar();
  assert.strictEqual(ci.corpo.faixa.rua, 'D');
  responder(ci, 200, daFaixa(ci)); await folga();
  assert.strictEqual(el('btImprimir').disabled, false, 'depois de imprimir, pode imprimir de novo');
  /* pediu outra prévia enquanto imprimia: terminar a impressão não libera o imprimir antes da prévia nova chegar */
  w.imprimirFaixa(); [ci] = gerar(); w.previa(); c1 = gerar().filter((c) => c !== ci)[0];
  responder(ci, 200, daFaixa(ci)); await folga();
  assert.strictEqual(el('btImprimir').disabled, true, 'a prévia nova ainda não chegou');
  responder(c1, 200, daFaixa(c1)); await folga();
  assert.strictEqual(el('btImprimir').disabled, false);

  /* ═══ D2 ═══ o ✍️ Gerar por faixa TODO EM LISTA (01/12 (7) — o dono: "Prédio de: até prédio. Faz também selecionando
     dropdown. Mesma coisa níveis. Enfim, esse gerar por faixa, faz sendo tudo lista selecionável") */
  { const f = montar();
    const M = require('../lib/checkout/painel/mapa-galpao');
    const v = (...ids) => ids.map((id) => f.el(id).value);
    const mexer = (id, valor, oQue) => { f.el(id).value = String(valor); f.caixa.faixaMudou(oQue); };
    const pedidosF = () => f.chamadas.filter((c) => !c.feita && /\/enderecos-gerar$/.test(c.url));
    const atender = async (c, extra) => { c.feita = true; c.res(f.resposta(200, Object.assign({ ok: true, enderecos: G0.gerarFaixa(c.corpo.faixa).enderecos }, extra))); await folga(); };
    const imprimir = () => [f.el('btImprimir').disabled, f.el('btImprimir').textContent, f.el('previas').filhos.length, f.el('previas').innerHTML, f.el('msgFaixa').textContent];
    /* o que cada lista TEM que mostrar, montado aqui (não pela peça da tela): o que a planta tem em cima, o resto até 99 embaixo */
    const T99 = Array.from({ length: 99 }, (x, i) => i + 1);
    const ops = (planta, semZero) => { const op = (k) => '<option value="' + k + '">' + (semZero ? k : String(k).padStart(2, '0')) + '</option>', fora = T99.filter((k) => !planta.includes(k));
      return planta.length ? '<optgroup label="Na planta">' + planta.map(op).join('') + '</optgroup><optgroup label="Fora da planta">' + fora.map(op).join('') + '</optgroup>' : fora.map(op).join(''); };
    const listas = () => ['fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos'].map((id) => f.el(id).innerHTML);
    const esperadas = (predios, niveis, aptos) => [ops(predios), ops(predios), ops(T99.slice(0, niveis)), ops(T99.slice(0, niveis)), ops(T99.slice(0, aptos), true)];
    const A = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20];   /* a rua A da planta: ímpares até o 17, pares até o 20 */

    /* a tela abre (a planta ainda não chegou): nenhuma rua, as listas de 01 a 99 sem grupo, o padrão do porta-palete */
    assert.deepStrictEqual(v('fRua', 'fTipo', 'fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos', 'fTam'), ['', 'palete', '1', '1', '1', '4', '2', '10x15'], 'ao abrir');
    assert.deepStrictEqual([listas(), f.el('fTipo').disabled, f.el('lRuaOutra').hidden, f.el('dicaFaixa').textContent, f.el('lAptos').firstChild.nodeValue], [esperadas([], 0, 0), false, true, '', 'Paletes por nível'], 'ao abrir: listas sem grupo');
    /* sem rua não vai ao servidor */
    f.caixa.previa();
    assert.deepStrictEqual([pedidosF().length, f.el('msgFaixa').textContent, f.el('msgFaixa').className, f.el('btImprimir').disabled], [0, '⚠️ escolha a rua', 'msg erro', true]);
    /* ✏️ Outra rua: aparece o campo de digitar; vazio, a prévia diz o que falta */
    mexer('fRua', M.RUA_OUTRA, 'rua');
    assert.strictEqual(f.el('lRuaOutra').hidden, false, 'a "outra rua" mostra o campo de digitar');
    f.caixa.previa();
    assert.deepStrictEqual([pedidosF().length, f.el('msgFaixa').textContent], [0, '⚠️ digite a rua (1 ou 2 letras)']);
    f.el('fRuaOutra').value = ' k '; f.caixa.faixaMudou('outra');
    assert.deepStrictEqual([f.el('dicaFaixa').textContent, f.el('fTipo').disabled, listas()], ['A rua K não está na planta do galpão: confira os níveis e quantos por nível antes de imprimir.', false, esperadas([], 0, 0)], 'sem a planta, a K é rua de fora');
    mexer('fTipo', 'estante', 'tipo');
    assert.deepStrictEqual([v('fNDe', 'fNAte', 'fAptos', 'fTam'), f.el('lAptos').firstChild.nodeValue], [['1', '6', '1', '4x2.5'], 'Divisórias por prateleira (1 = sem divisória)'], 'rua de fora, estante: o padrão dela');
    mexer('fTipo', 'palete', 'tipo');
    assert.deepStrictEqual(v('fNDe', 'fNAte', 'fAptos', 'fTam'), ['1', '4', '2', '10x15'], 'rua de fora, porta-palete: o padrão dele');

    /* a planta chega: a lista das ruas é a dela; a escolha fica; a K digitada É da planta → vale a planta (estante, 3 prédios, 6 bandejas) */
    const pl = f.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)); pl.feita = true; pl.res(f.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() })); await folga();
    const ruasHtml = f.el('fRua').innerHTML;
    assert.ok(ruasHtml.startsWith('<option value="">— escolha a rua —</option><option value="A">A · porta-palete (19 prédios)</option>') && ruasHtml.includes('<option value="F">F · porta-palete (1 prédio)</option>') &&
      ruasHtml.includes('<option value="K">K · estante (3 prédios)</option>') && ruasHtml.endsWith('<option value="+">✏️ Outra rua (digitar)…</option>') && ruasHtml.split('<option').length - 1 === P.ruas().length + 2, 'a lista das ruas: ' + ruasHtml.slice(0, 200));
    assert.deepStrictEqual([v('fRua', 'fTipo', 'fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos', 'fTam'), f.el('fTipo').disabled, listas(), f.el('dicaFaixa').textContent],
      [['+', 'estante', '1', '1', '1', '6', '1', '4x2.5'], true, esperadas([1, 3, 5], 6, 1), 'Pela planta, o K-01 tem 6 bandejas e 1 lugar por bandeja.'], 'a planta chegou com a K digitada');

    /* rua A: os 19 prédios dela em cima; o A-01 = 5 níveis × 2 paletes; a estrutura travada na da planta */
    mexer('fRua', 'A', 'rua');
    assert.deepStrictEqual([v('fTipo', 'fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos', 'fTam'), f.el('fTipo').disabled, f.el('lRuaOutra').hidden, listas(), f.el('dicaFaixa').textContent, f.el('lAptos').firstChild.nodeValue],
      [['palete', '1', '1', '1', '5', '2', '10x15'], true, true, esperadas(A, 5, 2), 'Pela planta, o A-01 tem 5 níveis e 2 paletes por nível.', 'Paletes por nível'], 'rua A');
    /* o par "de / até": quem foi mexido manda, o outro acompanha */
    mexer('fPDe', 5, 'pde'); assert.deepStrictEqual(v('fPDe', 'fPAte'), ['5', '5'], 'o "até" acompanha o "de"');
    mexer('fPAte', 3, 'pate'); assert.deepStrictEqual(v('fPDe', 'fPAte'), ['3', '3'], 'o "de" acompanha o "até"');
    mexer('fPDe', 1, 'pde'); mexer('fPAte', 4, 'pate');
    /* A-01 a A-04: 5, 6, 5 e 6 níveis → a lista vem com 5 (o que TODOS têm), mostra até 6 como "na planta", e a frase avisa */
    assert.deepStrictEqual([v('fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos'), listas(), f.el('dicaFaixa').textContent],
      [['1', '4', '1', '5', '2'], esperadas(A, 6, 2), 'Pela planta, os 4 prédios escolhidos não são iguais (de 5 a 6 níveis; 2 paletes por nível): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima.'], 'A-01 a A-04');
    /* a prévia: o servidor recebe o que está nas listas; o gerador de verdade devolve 4 × 5 × 2 */
    f.caixa.previa(); let [p1] = pedidosF();
    assert.deepStrictEqual(p1.corpo, { faixa: { tipo: 'palete', rua: 'A', predioDe: '1', predioAte: '4', lado: 'todos', nivelDe: '1', nivelAte: '5', aptos: '2' }, registrar: false });
    await atender(p1);
    assert.deepStrictEqual(imprimir().filter((x, i) => i !== 3), [false, '🖨️ Imprimir 40', 12, '40 etiquetas (prévia das 12 primeiras)']);
    /* mexer em QUALQUER lista: a prévia que está na tela é de outra escolha — some, e o imprimir espera a nova (como no mapa) */
    for (const [id, valor, oQue] of [['fLado', 'impar', 'lado'], ['fNAte', 3, 'nate'], ['fNDe', 2, 'nde'], ['fAptos', 1, 'aptos'], ['fPAte', 6, 'pate'], ['fPDe', 2, 'pde'], ['fTam', '4x2.5', null], ['fRua', 'B', 'rua'], ['fRua', M.RUA_OUTRA, 'rua'], ['fRuaOutra', 'N', 'outra'], ['fTipo', 'estante', 'tipo']]) {
      f.caixa.previa(); [p1] = pedidosF(); await atender(p1);
      assert.strictEqual(f.el('btImprimir').disabled, false, 'antes de mexer em ' + id + ': prévia na tela');
      if (oQue) mexer(id, valor, oQue); else { f.el(id).value = valor; f.caixa.faixaVelha(); }
      assert.deepStrictEqual(imprimir(), [true, '🖨️ Imprimir', 0, '', ''], 'mexer em ' + id + ' tinha que derrubar a prévia');
      f.caixa.imprimirFaixa(); assert.strictEqual(pedidosF().length, 0, 'mexeu em ' + id + ': o imprimir não sai com a prévia velha');
    }
    /* a resposta de uma prévia pedida ANTES de mexer chega depois: não aparece nem libera o imprimir */
    mexer('fRua', 'A', 'rua'); f.caixa.previa(); [p1] = pedidosF(); mexer('fPAte', 2, 'pate'); await atender(p1);
    assert.deepStrictEqual(imprimir(), [true, '🖨️ Imprimir', 0, '', ''], 'prévia de antes da mexida');
    /* mexer com a IMPRESSÃO a caminho: terminar de imprimir não libera o imprimir (a escolha é outra) */
    f.caixa.previa(); [p1] = pedidosF(); await atender(p1);
    f.caixa.imprimirFaixa(); let [pi] = pedidosF();
    assert.deepStrictEqual(pi.corpo, { faixa: { tipo: 'palete', rua: 'A', predioDe: '1', predioAte: '2', lado: 'todos', nivelDe: '1', nivelAte: '5', aptos: '2' }, registrar: true });
    mexer('fLado', 'par', 'lado'); await atender(pi, { novos: 10, ja: 0 });
    assert.deepStrictEqual([f.el('btImprimir').disabled, f.el('msgFaixa').textContent], [true, '✅ 20 enviada(s) pra Zebra · 10 endereço(s) novo(s) cadastrado(s)'], 'imprimiu o que a prévia mostrava; pra imprimir a escolha nova, prévia nova');

    /* cada uma das três escolhas à mão (nível de, nível até, quantos por nível), sozinha, já segura as três ao trocar de prédio */
    for (const [id, valor, oQue, fica] of [['fNDe', 2, 'nde', ['2', '5', '2']], ['fNAte', 3, 'nate', ['1', '3', '2']], ['fAptos', 1, 'aptos', ['1', '5', '1']]]) {
      mexer('fRua', 'A', 'rua'); mexer(id, valor, oQue); mexer('fPDe', 2, 'pde');
      assert.deepStrictEqual(v('fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos'), ['2', '2'].concat(fica), 'escolheu ' + id + ' à mão e trocou pro A-02 (6 níveis): a escolha fica');
    }
    /* em rua de fora, trocar a ESTRUTURA recomeça: o nível escolhido à mão pro porta-palete não serve pra estante */
    mexer('fRua', M.RUA_OUTRA, 'rua'); f.el('fRuaOutra').value = 'P'; f.caixa.faixaMudou('outra');   /* 02/12: a rua de fora era a N — ela entrou na planta */ mexer('fTipo', 'palete', 'tipo');
    mexer('fNAte', 2, 'nate'); mexer('fAptos', 3, 'aptos'); mexer('fPAte', 4, 'pate');
    assert.deepStrictEqual(v('fNDe', 'fNAte', 'fAptos'), ['1', '2', '3'], 'rua de fora: a escolha à mão fica ao trocar de prédio');
    mexer('fTipo', 'estante', 'tipo');
    assert.deepStrictEqual(v('fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos'), ['1', '4', '1', '6', '1'], 'estrutura nova: os níveis voltam pro padrão dela (os prédios ficam)');
    /* o nível escolhido À MÃO fica ao trocar de prédio e de lado; rua nova volta pro que a planta diz, e o lado pra "todos" */
    mexer('fRua', 'A', 'rua'); mexer('fNDe', 2, 'nde'); mexer('fNAte', 3, 'nate'); mexer('fAptos', 1, 'aptos');
    mexer('fPAte', 7, 'pate'); mexer('fLado', 'par', 'lado');
    assert.deepStrictEqual([v('fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos', 'fLado'), listas()], [['1', '7', '2', '3', '1', 'par'], esperadas(A, 6, 2)], 'a escolha à mão fica (A-02, A-04, A-06: 6, 5 e 5 níveis)');
    mexer('fNDe', 4, 'nde'); assert.deepStrictEqual(v('fNDe', 'fNAte'), ['4', '4'], 'o nível "até" acompanha o "de"');
    mexer('fNAte', 2, 'nate'); assert.deepStrictEqual(v('fNDe', 'fNAte'), ['2', '2'], 'o nível "de" acompanha o "até"');
    mexer('fRua', 'B', 'rua');
    assert.deepStrictEqual([v('fPDe', 'fPAte', 'fNDe', 'fNAte', 'fAptos', 'fLado'), f.el('dicaFaixa').textContent], [['1', '1', '1', '5', '1', 'todos'], 'Pela planta, o B-01 tem 5 níveis e 1 palete por nível.'], 'rua nova: do zero, pela planta (o B-01 é estreito: 1 palete)');
    /* sem escolha à mão, trocar de prédio troca o padrão: B-02 = 6 níveis × 2 */
    mexer('fPDe', 2, 'pde');
    assert.deepStrictEqual(v('fPDe', 'fPAte', 'fNAte', 'fAptos'), ['2', '2', '6', '2'], 'B-02');
    /* lado que não deixa nenhum prédio: a frase diz, e as listas ficam sem grupo */
    mexer('fLado', 'impar', 'lado');
    assert.deepStrictEqual([f.el('dicaFaixa').textContent, f.el('fNAte').innerHTML === ops([]), v('fNAte', 'fAptos')], ['Nenhum prédio nessa faixa: confira o lado (pares / ímpares).', true, ['4', '2']]);

    /* o formato segue a ESTRUTURA: só troca quando ela muda (a escolha à mão do formato fica ao trocar de prédio) */
    mexer('fRua', 'G', 'rua');
    assert.deepStrictEqual([v('fTipo', 'fTam', 'fNAte', 'fAptos'), f.el('fTipo').disabled, f.el('lAptos').firstChild.nodeValue, f.el('dicaFaixa').textContent], [['estante', '4x2.5', '4', '1'], true, 'Divisórias por prateleira (1 = sem divisória)', 'Pela planta, o G-01 tem 4 bandejas e 1 lugar por bandeja.']);
    f.el('fTam').value = 'placa'; f.caixa.faixaVelha(); mexer('fPAte', 3, 'pate'); mexer('fRua', 'H', 'rua');
    assert.strictEqual(f.el('fTam').value, 'placa', 'de estante pra estante o formato escolhido fica');
    mexer('fRua', 'A', 'rua');
    assert.strictEqual(f.el('fTam').value, '10x15', 'mudou a estrutura: o formato volta ao padrão dela');
    /* prédio fora da planta: dá pra escolher (o galpão pode ganhar um prédio antes de a planta ser redesenhada), e a frase avisa */
    mexer('fRua', 'F', 'rua'); mexer('fPDe', 3, 'pde');
    assert.deepStrictEqual([v('fPDe', 'fPAte', 'fNAte', 'fAptos'), listas(), f.el('dicaFaixa').textContent], [['3', '3', '4', '2'], esperadas([1], 0, 0), 'Fora da planta: F-03. Confira os níveis e quantos por nível antes de imprimir.']);
    f.caixa.previa(); [p1] = pedidosF();
    assert.deepStrictEqual(p1.corpo.faixa, { tipo: 'palete', rua: 'F', predioDe: '3', predioAte: '3', lado: 'todos', nivelDe: '1', nivelAte: '4', aptos: '2' });
    await atender(p1);
    assert.strictEqual(f.el('msgFaixa').textContent, '8 etiquetas'); }

  /* ═══ E ═══ um endereço só */
  const ver = () => abertas(/\/enderecos-ver\?/);
  el('fUm').value = 'd-20-3-2'; w.umVer();
  let [v1] = ver(); responder(v1, 200, { ok: true, endereco: null, codigo: 'D-20-03-02' }); await folga();
  [c1] = gerar(); assert.deepStrictEqual(c1.corpo, { codigos: ['D-20-03-02'], registrar: false });
  responder(c1, 200, daPlanta(c1)); await folga();
  assert.strictEqual(el('msgUm').textContent, 'D-20-03-02 · porta-palete · ainda não cadastrado — imprimir cadastra');
  w.umImprimir(); [ci] = gerar();
  assert.deepStrictEqual(ci.corpo, { codigos: ['D-20-03-02'], registrar: true });
  /* no meio do cadastro, o estoquista vê outro endereço (já cadastrado) */
  el('fUm').value = 'A-01-01-01'; w.umVer();
  [v1] = ver(); responder(v1, 200, { ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', rua: 'A', predio: 1, nivel: 1, apto: 1 } }); await folga();
  const antes = impressos.length;
  responder(ci, 200, daPlanta(ci)); await folga();
  assert.deepStrictEqual([impressos.length - antes, desenhados[desenhados.length - 1], el('msgUm').textContent], [1, 'D-20-03-02', '✅ D-20-03-02 enviada pra Zebra'], 'imprimiu o que cadastrou');
  assert.strictEqual(el('btUm').disabled, false);
  w.umImprimir(); await folga();
  assert.deepStrictEqual([gerar().length, desenhados[desenhados.length - 1], el('msgUm').textContent], [0, 'A-01-01-01', '✅ A-01-01-01 enviada pra Zebra'], 'o A-01 já cadastrado: imprime sem cadastrar');
  /* "Ver" atrasado não passa por cima do mais novo */
  el('fUm').value = 'D-20-03-01'; w.umVer(); const [va] = ver();
  el('fUm').value = 'A-01-01-01'; w.umVer(); const vb = ver().filter((c) => c !== va)[0];
  responder(vb, 200, { ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', rua: 'A', predio: 1, nivel: 1, apto: 1 } }); await folga();
  responder(va, 200, { ok: true, endereco: null, codigo: 'D-20-03-01' }); await folga();
  assert.deepStrictEqual([gerar().length, el('msgUm').textContent, el('btUm').disabled], [0, 'A-01-01-01 · porta-palete', false], 'o Ver velho não pede a planta nem troca a prévia');
  el('fUm').value = 'D-20-03-01'; w.umVer(); const [vc] = ver(); el('fUm').value = 'A-01-01-01'; w.umVer(); const vd = ver().filter((c) => c !== vc)[0];
  responder(vd, 200, { ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', rua: 'A', predio: 1, nivel: 1, apto: 1 } }); await folga();
  responder(vc, 400, { ok: false, erro: 'velho' }); await folga();
  assert.strictEqual(el('msgUm').textContent, 'A-01-01-01 · porta-palete', 'erro do Ver velho não aparece');
  /* o Ver velho que já passou da consulta e espera a planta também não troca a prévia */
  el('fUm').value = 'D-20-02-01'; w.umVer(); const [ve] = ver(); responder(ve, 200, { ok: true, endereco: null, codigo: 'D-20-02-01' }); await folga();
  const [ge] = gerar();
  el('fUm').value = 'A-01-01-01'; w.umVer(); const [vf] = ver();
  responder(vf, 200, { ok: true, endereco: { codigo: 'A-01-01-01', tipo: 'palete', rua: 'A', predio: 1, nivel: 1, apto: 1 } }); await folga();
  responder(ge, 200, daPlanta(ge)); await folga();
  assert.strictEqual(el('msgUm').textContent, 'A-01-01-01 · porta-palete', 'a planta do Ver velho chegou depois e não vale');
  w.umImprimir(); await folga();
  assert.deepStrictEqual([gerar().length, desenhados[desenhados.length - 1]], [0, 'A-01-01-01'], 'e o imprimir não cadastra o D-20-02-01');
  /* imprimindo o X novo, o estoquista vê o Y — também novo: o Y continua precisando de cadastro */
  el('fUm').value = 'D-20-01-01'; w.umVer(); [v1] = ver(); responder(v1, 200, { ok: true, endereco: null, codigo: 'D-20-01-01' }); await folga();
  [c1] = gerar(); responder(c1, 200, daPlanta(c1)); await folga();
  w.umImprimir(); [ci] = gerar();
  el('fUm').value = 'D-20-01-02'; w.umVer();
  assert.strictEqual(el('btUm').disabled, true);
  [v1] = ver(); responder(v1, 200, { ok: true, endereco: null, codigo: 'D-20-01-02' }); await folga();
  [c1] = gerar().filter((c) => c !== ci);
  responder(ci, 200, daPlanta(ci)); await folga();
  assert.strictEqual(el('btUm').disabled, true, 'o X terminou, mas a prévia do Y ainda não chegou');
  responder(c1, 200, daPlanta(c1)); await folga();
  assert.strictEqual(el('msgUm').textContent, 'D-20-01-02 · porta-palete · ainda não cadastrado — imprimir cadastra');
  w.umImprimir(); [ci] = gerar();
  assert.deepStrictEqual(ci && ci.corpo, { codigos: ['D-20-01-02'], registrar: true }, 'o Y é cadastrado antes de imprimir');
  responder(ci, 200, daPlanta(ci)); await folga();
  assert.strictEqual(desenhados[desenhados.length - 1], 'D-20-01-02');
  /* …e se a prévia do Y chega ANTES de o cadastro do X terminar, o fim do X não tira do Y o "precisa cadastrar" */
  el('fUm').value = 'D-18-01-01'; w.umVer(); [v1] = ver(); responder(v1, 200, { ok: true, endereco: null, codigo: 'D-18-01-01' }); await folga();
  [c1] = gerar(); responder(c1, 200, daPlanta(c1)); await folga();
  w.umImprimir(); [ci] = gerar();
  el('fUm').value = 'D-18-01-02'; w.umVer(); [v1] = ver(); responder(v1, 200, { ok: true, endereco: null, codigo: 'D-18-01-02' }); await folga();
  [c1] = gerar().filter((c) => c !== ci); responder(c1, 200, daPlanta(c1)); await folga();
  responder(ci, 200, daPlanta(ci)); await folga();
  assert.strictEqual(desenhados[desenhados.length - 1], 'D-18-01-01');
  w.umImprimir(); [ci] = gerar();
  assert.deepStrictEqual(ci && ci.corpo, { codigos: ['D-18-01-02'], registrar: true }, 'o Y ainda é cadastrado antes de imprimir');
  responder(ci, 200, daPlanta(ci)); await folga();

  /* ═══ G ═══ a etiqueta pequena (4×2,5) sai na impressora da ETIQUETA DE PRODUTO (a do 🖨 do painel); sem ela, na Zebra */
  {
    const x = montar({ guardado: { gbkp_printer_etq: 'Zebra Produto' } });
    const pl = x.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)); pl.feita = true; pl.res(x.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() }));
    await folga();
    assert.deepStrictEqual([x.el('qzPequena').textContent, x.el('impZebra').textContent], ['Zebra Produto', 'a primeira Zebra que o QZ achar'], 'o painel 🖨️ diz a impressora da pequena; a das grandes ainda não foi escolhida');
    const tocarX = (predio) => x.el('mapa').ouvintes.click({ target: { closest: () => ({ dataset: { predio } }) } });
    const imprimirX = async () => {
      x.caixa.mapaPrevia(); let c = x.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); c.feita = true; c.res(x.resposta(200, daPlanta(c))); await folga();
      x.caixa.mapaImprimir(); c = x.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); c.feita = true; c.res(x.resposta(200, daPlanta(c))); await folga();
    };
    tocarX('M-01'); await imprimirX();
    tocarX('M-01'); tocarX('A-02'); await imprimirX();
    assert.deepStrictEqual(x.destinos, ['Zebra Produto', 'Zebra ZD220'], 'a pequena na impressora da etiqueta de produto; a 10×15 na Zebra');
    assert.strictEqual(x.el('impZebra').textContent, 'Zebra ZD220', 'a Zebra que o QZ achou sozinho passa a aparecer no painel');
    const y = montar();
    assert.strictEqual(y.el('qzPequena').textContent, 'a mesma das grandes');
    assert.strictEqual(montar({ guardado: { gbkp_printer: 'ZD-X' } }).el('impZebra').textContent, 'ZD-X', 'a Zebra já escolhida (aqui ou no painel de etiquetas)');
    const pl2 = y.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)); pl2.feita = true; pl2.res(y.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() }));
    await folga();
    y.el('mapa').ouvintes.click({ target: { closest: () => ({ dataset: { predio: 'M-01' } }) } });
    y.caixa.mapaPrevia(); let c = y.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); c.feita = true; c.res(y.resposta(200, daPlanta(c))); await folga();
    y.caixa.mapaImprimir(); c = y.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); c.feita = true; c.res(y.resposta(200, daPlanta(c))); await folga();
    assert.deepStrictEqual(y.destinos, ['Zebra ZD220'], 'sem a impressora da etiqueta de produto: a Zebra');
    /* a faixa digitada: estante já vem na pequena; o um-só escolhe pelo tipo do endereço */
    y.el('fTipo').value = 'estante'; y.caixa.faixaMudou('tipo');
    assert.strictEqual(y.el('fTam').value, '4x2.5');
    y.el('fTipo').value = 'palete'; y.caixa.faixaMudou('tipo');
    assert.strictEqual(y.el('fTam').value, '10x15');
    for (const [cod, tipo, tam] of [['M-01-02-01', 'estante', '4x2.5'], ['A-01-01-01', 'palete', '10x15']]) {
      y.el('fUm').value = cod; y.caixa.umVer();
      const v = y.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true;
      v.res(y.resposta(200, { ok: true, endereco: Object.assign(G0.ler(cod), { tipo }) })); await folga();
      assert.strictEqual(y.el('fUmTam').value, tam, 'um-só ' + tipo + ': ' + tam);
    }
    y.el('fUm').value = 'M-03-01-01'; y.caixa.umVer();
    let v = y.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true; v.res(y.resposta(200, { ok: true, endereco: null, codigo: 'M-03-01-01' })); await folga();
    v = y.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); v.feita = true; v.res(y.resposta(200, daPlanta(v))); await folga();
    assert.strictEqual(y.el('fUmTam').value, '4x2.5', 'um-só ainda não cadastrado, estante: a pequena');
    /* o operador escolheu o tamanho: o Ver não desfaz a escolha; mudar o endereço digitado volta ao padrão do tipo */
    y.el('fUmTam').value = '10x5'; y.el('fUmTam').ouvintes.change();
    y.caixa.umVer();
    v = y.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true; v.res(y.resposta(200, { ok: true, endereco: Object.assign(G0.ler('M-03-01-01'), { tipo: 'estante' }) })); await folga();
    assert.strictEqual(y.el('fUmTam').value, '10x5', 'escolha manual preservada no Ver');
    y.el('fUm').ouvintes.input();
    y.caixa.umVer();
    v = y.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true; v.res(y.resposta(200, { ok: true, endereco: Object.assign(G0.ler('M-03-01-01'), { tipo: 'estante' }) })); await folga();
    assert.strictEqual(y.el('fUmTam').value, '4x2.5', 'endereço novo digitado: de volta ao padrão do tipo');
  }
  {
    /* tocar num endereço da lista (reimprimir) também volta ao padrão do tipo, mesmo depois de escolher o tamanho à mão */
    const y = montar({ lista: [{ codigo: 'M-01-02-01' }] }); await folga();
    y.el('fUmTam').value = '10x5'; y.el('fUmTam').ouvintes.change();
    const b = y.el('lista').filhos.find((x) => x.textContent === 'M-01-02-01'); b.onclick();
    const v = y.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true; v.res(y.resposta(200, { ok: true, endereco: Object.assign(G0.ler('M-01-02-01'), { tipo: 'estante' }) })); await folga();
    assert.deepStrictEqual([y.el('fUm').value, y.el('fUmTam').value], ['M-01-02-01', '4x2.5'], 'tocou na lista: o padrão do tipo');
  }
  /* ═══ H ═══ (Codex #1033) a pequena que não cabe (rua de duas letras) é recusada; o tamanho escolhido à mão no um-só fica,
     e trocar o tamanho redesenha a prévia */
  {
    const z = montar(); await folga();
    const ver = async (cod, tipo) => {
      z.el('fUm').value = cod; z.caixa.umVer();
      const v = z.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); v.feita = true;
      v.res(z.resposta(200, { ok: true, endereco: Object.assign(G0.ler(cod), { tipo }) })); await folga();
    };
    /* a faixa digitada de estante na rua AB: a prévia diz por quê e não libera o imprimir */
    /* (01/12 (7): rua de duas letras não está na planta — entra pela "✏️ Outra rua", a única que ainda se digita) */
    z.el('fRua').value = '+'; z.caixa.faixaMudou('rua'); z.el('fRuaOutra').value = 'ab'; z.caixa.faixaMudou('outra'); z.el('fTipo').value = 'estante'; z.caixa.faixaMudou('tipo');
    z.caixa.previa();
    const f = z.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); f.feita = true;
    assert.deepStrictEqual(f.corpo, { faixa: { tipo: 'estante', rua: 'AB', predioDe: '1', predioAte: '1', lado: 'todos', nivelDe: '1', nivelAte: '6', aptos: '1' }, registrar: false }, 'a rua digitada vai em maiúscula, com o padrão da estante');
    f.res(z.resposta(200, { ok: true, enderecos: [{ codigo: 'AB-01-01-01', rua: 'AB', predio: 1, nivel: 1, apto: 1, tipo: 'estante', seta: 'cima' }] })); await folga();
    assert.deepStrictEqual([z.el('msgFaixa').textContent, z.el('btImprimir').disabled], ['⚠️ AB-01-01-01 não cabe na etiqueta pequena (4×2,5): rua de duas letras — use a 10×5 ou a 10×15', true]);
    /* um-só: estante de rua AB → o padrão já é a 10×15 */
    await ver('AB-12-03-04', 'estante');
    assert.deepStrictEqual([z.el('fUmTam').value, z.el('btUm').disabled], ['10x15', false], 'rua de duas letras: a 10×15');
    /* escolheu a 4×2,5 à mão pra ela: a prévia some, o imprimir trava e diz por quê; nada é cadastrado */
    z.el('fUmTam').value = '4x2.5'; z.el('fUmTam').ouvintes.change();
    assert.deepStrictEqual([z.el('btUm').disabled, /não cabe na etiqueta pequena/.test(z.el('msgUm').textContent)], [true, true]);
    const antes = z.impressos.length; await z.caixa.umImprimir();
    assert.deepStrictEqual([z.impressos.length - antes, /não cabe na etiqueta pequena/.test(z.el('msgUm').textContent)], [0, true], 'imprimir à força também recusa');
    /* endereço ainda não cadastrado de rua AB com a 4×2,5 escolhida: imprimir à força não cadastra nada */
    z.el('fUm').value = 'AB-12-03-05'; z.caixa.umVer();
    let w = z.chamadas.find((k) => !k.feita && /enderecos-ver\?/.test(k.url)); w.feita = true; w.res(z.resposta(200, { ok: true, endereco: null, codigo: 'AB-12-03-05' })); await folga();
    w = z.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); w.feita = true;
    w.res(z.resposta(200, { ok: true, enderecos: [Object.assign(G0.ler('AB-12-03-05'), { tipo: 'estante', seta: 'cima' })] })); await folga();
    assert.deepStrictEqual([z.el('fUmTam').value, z.el('btUm').disabled], ['4x2.5', true], 'novo de rua AB com a pequena escolhida: não libera');
    const cad = z.chamadas.length; z.caixa.umImprimir(); await folga();   /* sem await: o cadastro que não devia sair ficaria esperando resposta */
    assert.deepStrictEqual([z.chamadas.slice(cad).filter((k) => /enderecos-gerar$/.test(k.url)).length, z.impressos.length - antes, /não cabe na etiqueta pequena/.test(z.el('msgUm').textContent)], [0, 0, true], 'não cadastra nem imprime');
    /* a escolha à mão fica: o próximo Ver não troca */
    z.el('fUmTam').value = '10x5'; z.el('fUmTam').ouvintes.change();
    await ver('M-01-02-01', 'estante');
    assert.strictEqual(z.el('fUmTam').value, '10x5', 'escolheu 10×5: o Ver não troca pra 4×2,5');
    /* trocar o tamanho depois do Ver redesenha a prévia (o impresso é o que a prévia mostra) */
    const n = z.desenhados.length;
    z.el('fUmTam').value = '4x2.5'; z.el('fUmTam').ouvintes.change();
    assert.deepStrictEqual([z.desenhados.length - n, z.desenhados[z.desenhados.length - 1], z.el('btUm').disabled, z.el('msgUm').textContent], [1, 'M-01-02-01', false, 'M-01-02-01 · estante']);
  }

  /* ═══ F ═══ a planta clicável (o desenho): abre na tela larga, encolhe na largura, tocar no prédio e no nome da rua */
  {
    const k = 946 / 1146;
    assert.deepStrictEqual([el('plantaRolagem').hidden, el('mapa').hidden, el('vPlanta').attrs['aria-pressed'], el('vLista').attrs['aria-pressed']], [false, true, 'true', 'false'], 'tela larga sem escolha: abre na planta');
    assert.strictEqual(t.desenho.style.transform, 'scale(' + k + ') translate(-48px,-128px)', 'recortada na moldura do galpão');
    assert.deepStrictEqual([el('planta').style.width, el('planta').style.height], [Math.round(1146 * k) + 'px', Math.round(947 * k) + 'px']);
    assert.strictEqual(t.botoesPlanta.length, 137, 'um botão por prédio no desenho');   /* (22/12: + o C-00, o palete no chão antes do C-01) */
    const bp = (c) => t.botoesPlanta.find((b) => b.dataset.predio === c);
    assert.deepStrictEqual([bp('A-02').title, bp('B-01').title, bp('G-03').title], ['A-02: 6 níveis × 2 = 12 posições', 'B-01: 5 níveis × 1 = 5 posições', 'G-03: 5 níveis × 1 = 5 posições'], 'a dica vem da planta em dados');
    assert.ok(t.botoesPlanta.every((b) => b.disabled === false), 'todos os desenhados existem nos dados');
    w.limparMapa();
    const tocarPlanta = (dataset) => el('planta').ouvintes.click({ target: { closest: () => Object.assign({ dataset, disabled: false }, dataset.trava ? { disabled: true } : {}) } });
    tocarPlanta({ predio: 'A-02' });
    assert.deepStrictEqual([bp('A-02').attrs['aria-pressed'], bp('A-04').attrs['aria-pressed'], el('resumoMapa').textContent], ['true', 'false', '1 prédio · 12 posições'], 'tocar no desenho marca e acende');
    tocarPlanta({ grupo: 'E:todos' });
    assert.strictEqual(el('resumoMapa').textContent, '4 prédios · 48 posições', 'o nome da rua marca a rua inteira');
    tocarPlanta({ grupo: 'E:todos' });
    tocarPlanta({ predio: 'A-02', trava: true });
    assert.strictEqual(el('resumoMapa').textContent, '1 prédio · 12 posições', 'o nome de novo desmarca; prédio travado não marca');
    tocar('A-02');
    assert.strictEqual(bp('A-02').attrs['aria-pressed'], 'false', 'a lista e a planta mostram a mesma escolha');
    w.verMapa('lista');
    assert.deepStrictEqual([el('plantaRolagem').hidden, el('mapa').hidden, t.guardado.enderecos_vista], [true, false, 'lista']);
    el('plantaRolagem').clientWidth = 700; t.ouvintesJanela.resize();
    assert.strictEqual(t.desenho.style.transform, 'scale(' + k + ') translate(-48px,-128px)', 'escondida, a planta não se mexe');
    w.verMapa('planta');
    assert.strictEqual(t.desenho.style.transform, 'scale(' + (700 / 1146) + ') translate(-48px,-128px)', 'mostrar de novo reajusta');
    el('plantaRolagem').clientWidth = 2000; t.ouvintesJanela.resize();
    /* sem a altura da janela (aqui o teste não deu): nunca maior que o desenho — mas ESTICA pros lados no que sobra de
       largura (até 160%), e o recorte da moldura acompanha */
    assert.deepStrictEqual([t.desenho.style.transform, t.desenho.style['--ex'], t.desenho.style['--ey'], el('planta').style.width, el('planta').style.height], ['scale(1) translate(-76.80000000000001px,-128px)', '1.6', '1', Math.round(1146 * 1.6) + 'px', '947px'], 'nunca maior que o desenho; estica na largura');
    el('plantaRolagem').clientWidth = 946; t.ouvintesJanela.resize();
    assert.deepStrictEqual([t.desenho.style.transform, t.desenho.style['--ex']], ['scale(' + k + ') translate(-48px,-128px)', '1'], 'voltou a caber justa: sem esticar');
  }
  { /* 01/12 (6) — o dono, no notebook: "tenta fazer a planta caber na tela. sem precisar rolar pra baixo […] e deixar ela
       mais larga também". Nos Endereços a planta fica mais pra baixo na página (depois da primeira impressão): ela ganha
       UMA TELA INTEIRA (a janela menos a folga). Faltando pouco, só ACHATA (as letras ficam do tamanho de sempre) e
       estica pros lados até a largura do card */
    const g = montar({ janela: 1920, largura: 1800, alturaJanela: 950, topoPlanta: 1400, guardado: { enderecos_vista: 'planta', galpao_planta_zoom: 'inteira' } });
    await new Promise((r) => setImmediate(r));
    const livre = 950 - 64, ex = 1800 / 1146, ey = livre / 947;   /* (03/12: a moldura de 1146 — com 1854 passava do teto de 160%) */
    assert.deepStrictEqual([g.desenho.style['--ex'], g.desenho.style['--ey'], g.desenho.style.transform, g.el('planta').style.width, g.el('planta').style.height],
      [String(ex), String(ey), 'scale(1) translate(' + (-48 * ex) + 'px,' + (-128 * ey) + 'px)', '1800px', livre + 'px'], 'a planta numa tela só, na largura toda: ' + JSON.stringify(g.desenho.style));
    /* janela mais baixa: achata até o limite (87%, onde o texto ainda cabe nas caixas) e o que falta encolhe tudo junto;
       estica até 160% */
    const b = montar({ janela: 1920, largura: 1854, alturaJanela: 700, topoPlanta: 1400, guardado: { enderecos_vista: 'planta', galpao_planta_zoom: 'inteira' } });
    await new Promise((r) => setImmediate(r));
    const kb = (700 - 64) / 947 / 0.87;
    assert.deepStrictEqual([b.desenho.style['--ex'], b.desenho.style['--ey'], b.desenho.style.transform, b.el('planta').style.width, b.el('planta').style.height],
      ['1.6', '0.87', 'scale(' + kb + ') translate(' + (-48 * 1.6) + 'px,' + (-128 * 0.87) + 'px)', Math.round(1146 * 1.6 * kb) + 'px', (700 - 64) + 'px'], JSON.stringify(b.desenho.style));
    /* a planta começando na 1ª tela (a 200 do alto da página): cabe no que sobra dali — e rolar a página não muda a
       conta (o topo é o da PÁGINA, não o da janela) */
    const p1 = montar({ janela: 1920, largura: 1854, alturaJanela: 1173, topoPlanta: 200, guardado: { enderecos_vista: 'planta', galpao_planta_zoom: 'inteira' } });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(p1.el('planta').style.height, (1173 - 200 - 64) + 'px', 'o que sobra da 1ª tela');
    p1.caixa.pageYOffset = 150; p1.el('planta').janela = p1.caixa; p1.ouvintesJanela.resize();
    assert.strictEqual(p1.el('planta').style.height, (1173 - 200 - 64) + 'px', 'rolar não muda o tamanho');
    /* celular: como era — sem achatar, sem esticar, só a largura */
    const c2 = montar({ janela: 390, largura: 358, alturaJanela: 800, topoPlanta: 300, guardado: { enderecos_vista: 'planta', galpao_planta_zoom: 'inteira' } });
    await new Promise((r) => setImmediate(r));
    assert.deepStrictEqual([c2.desenho.style['--ex'], c2.desenho.style['--ey'], c2.desenho.style.transform, c2.el('planta').style.height], ['1', '1', 'scale(' + (358 / 1146) + ') translate(-48px,-128px)', Math.round(947 * 358 / 1146) + 'px']);
  }
  { /* celular sem escolha: lista; escolhendo a planta, ela não encolhe abaixo de 55% (rola de lado) e fica lembrada */
    const c = montar({ janela: 390, largura: 358 });
    assert.deepStrictEqual([c.el('plantaRolagem').hidden, c.el('mapa').hidden, c.el('zoomBarra').hidden], [true, false, true], 'celular sem escolha: lista (e o − + Inteira, que é da planta, some)');
    c.caixa.verMapa('planta');
    assert.strictEqual(c.el('zoomBarra').hidden, false, 'na planta o zoom aparece');
    assert.deepStrictEqual([c.desenho.style.transform, c.el('planta').style.width, c.guardado.enderecos_vista], ['scale(0.55) translate(-48px,-128px)', Math.round(1146 * 0.55) + 'px', 'planta']);
    const d = montar({ janela: 1280, guardado: { enderecos_vista: 'lista' } });
    assert.deepStrictEqual([d.el('plantaRolagem').hidden, d.el('mapa').hidden], [true, false], 'tela larga, mas escolheu a lista: lista');
    const e = montar({ janela: 390, largura: 358, guardado: { enderecos_vista: 'planta' } });
    assert.strictEqual(e.el('plantaRolagem').hidden, false, 'celular, mas escolheu a planta: planta');
  }
  { /* 01/12 — o zoom da planta (o dono: "faz um jeito de eu conseguir dar um zoom out na planta e ver o mapa todo"): − + e
       "ver inteira"; a escolha é a mesma da 📍 Localização (mesma chave no navegador) */
    const z = montar({ janela: 390, largura: 358, guardado: { enderecos_vista: 'planta' } });
    const escala = () => Number(/^scale\(([\d.]+)\)/.exec(z.desenho.style.transform)[1]);
    assert.deepStrictEqual([escala(), z.el('zoomMenos').disabled, z.el('zoomMais').disabled, z.el('zoomInteira').attrs['aria-pressed']], [0.55, false, false, 'false']);
    z.caixa.zoomPlanta('inteira');
    assert.deepStrictEqual([escala(), z.el('planta').style.width, z.el('zoomMenos').disabled, z.el('zoomInteira').attrs['aria-pressed'], z.guardado.galpao_planta_zoom], [358 / 1146, '358px', true, 'true', 'inteira'], 'o galpão inteiro na largura');
    z.caixa.zoomPlanta('mais');
    assert.deepStrictEqual([escala(), z.guardado.galpao_planta_zoom, z.el('zoomInteira').attrs['aria-pressed']], [0.39, '0.39', 'false']);
    z.caixa.zoomPlanta('menos');
    assert.deepStrictEqual([escala(), z.guardado.galpao_planta_zoom], [358 / 1146, 'inteira']);
    for (let i = 0; i < 12; i++) z.caixa.zoomPlanta('mais');
    assert.deepStrictEqual([escala(), z.el('zoomMais').disabled], [1.6, true], 'teto de 160%');
    /* com a planta escondida (na lista) o zoom não mexe em nada */
    z.caixa.verMapa('lista'); const antes = z.desenho.style.transform; z.caixa.zoomPlanta('menos');
    assert.deepStrictEqual([z.desenho.style.transform, z.guardado.galpao_planta_zoom], [antes, '1.6']);
    const z2 = montar({ janela: 390, largura: 358, guardado: { enderecos_vista: 'planta', galpao_planta_zoom: 'inteira' } });
    assert.ok(/^scale\(0\.312/.test(z2.desenho.style.transform) && z2.el('zoomInteira').attrs['aria-pressed'] === 'true', 'lembra a escolha (feita aqui ou na Localização)');
    const HTML = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    /* 02/12 — o ESQUEMA DO MAPEAMENTO (o dono: "a área de endereço tem que seguir o esquema da de Mapeamento!"): na linha do
       Planta/Lista vem a SELEÇÃO (quantos marcados, o formato e os botões) e o zoom vai pro CANTO do mapa, em coluna — a
       prova da página nova é scripts/teste-galpao-enderecos-abas.js */
    assert.ok(/<div class="barra-mapa">\s*<div class="vistas"[^>]*>(?:<button type="button" id="v(?:Planta|Lista)" aria-pressed="false" onclick="verMapa\('(?:planta|lista)'\)"><span class="so-largo">[^<]+<\/span>(?:Desenho|Lista)<\/button>){2}<\/div>\s*<div class="acoes sel">\s*<span id="resumoMapa" class="resumo">/.test(HTML), 'Desenho · Lista e a seleção na mesma fileira');
    assert.ok(/<div id="casaPlanta"><div id="plantaRolagem" class="pl-rolagem" hidden><div id="planta" class="pl-quadro">[\s\S]*?<\/div><\/div><div class="pl-zoom" id="zoomBarra" role="group" aria-label="Zoom da planta" hidden>(?:<button type="button" id="zoom(?:Menos|Mais|Inteira)" onclick="zoomPlanta\('(?:menos|mais|inteira)'\)"[^>]*>[^<]+<\/button>){3}<\/div><\/div>\n/.test(HTML), 'o zoom junto do mapa, fora da rolagem (não anda com ela)');
    assert.ok(HTML.includes('.barra-mapa{display:flex;align-items:center;gap:8px;flex-wrap:wrap;') && HTML.includes('@media (max-width:600px){ .so-largo{display:none} .barra-mapa{gap:6px} .vistas button{padding:7px 10px}'), 'no celular os botões encolhem');
    assert.ok(/id="zoomInteira"[^>]*aria-label="Ver a planta inteira"[^>]*>⤢<\/button>/.test(HTML), 'o ícone, com o nome inteiro pro leitor de tela');
  }
  { /* 01/12 — O ALTO DA TELA ENXUTO. O dono: "não entendi o botão 4×2,5 lá em cima. Além de comer espaço. […] Já tem que fazer
       caber lá em cima: Endereços e etiquetas e logo abaixo o dropdown. As instruções ali em mapa do galpão, faz um botão ao
       lado de mapa do galpão pra clicar instruções" */
    const HTML = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    /* no alto: a marca, o título com a empresa e UM botão 🖨️ — e logo o menu; nenhum chip de impressora */
    assert.ok(/<div class="top">\s*<div class="top-esq">\s*<div class="logo"><\/div>\s*<div class="tit"><div class="tit-wms"><span class="wms">🏭 Gestão de Estoque \(WMS\)<\/span><span class="wms-versao"[^>]*>versão \d\d\/\d\d \d\d:\d\d<\/span><h1>Endereços e etiquetas<\/h1><\/div><span class="empresa">[^<]*<\/span><\/div>\s*<\/div>\s*<style>[^<]*<\/style><nav class="atalhos" data-barra="galpao"[^>]*>(?:(?!<\/nav>)[\s\S])*<\/nav><details class="atalhos-cel" data-barra="galpao"[^>]*>(?:(?!<\/details>)[\s\S])*<\/details>\s*<\/div>\s*<!--(?:(?!-->)[\s\S])*-->\s*<div class="abas-linha">/.test(HTML), 'o alto, numa linha: a marca, o título com a empresa e os atalhos — e logo a linha das abas');
    /* 02/12 — o 🖨️ saiu da linha do título e fica na ponta direita da linha das ABAS (sozinho numa linha ele deixava um
       buraco: o dono, vendo a prévia, "tem um baita buraco, onde no final tem 1 impressora") */
    assert.ok(/<div class="abas-linha">\s*<div class="modos" role="tablist"[^>]*>(?:\s*<button type="button" role="tab" data-aba="(?:mapa|faixa|um|lista|prim|car|cxm)" aria-selected="(?:true|false)" onclick="verAba\('(?:mapa|faixa|um|lista|prim|car|cxm)'\)">(?:(?!<\/button>)[\s\S])*<\/button>){7}\s*<\/div>\s*<button type="button" id="btImp" class="bt-imp off" aria-expanded="false" aria-controls="painelImp" aria-label="Impressoras — QZ desconectado"[^>]*onclick="verImpressoras\(\)">🖨️<span id="btImpTxt">Impressoras<\/span><i aria-hidden="true"><\/i><\/button>\s*<\/div>/.test(HTML) && HTML.includes('.abas-linha .bt-imp{margin-left:auto}'), 'as sete abas (08/12: a 🛒 Carrinhos; 10/12, v143: a 📦 Caixas master) e, na mesma linha, o 🖨️ na ponta');
    /* 01/12 — o dono: "os botões ali localização endereço, não dá pra colocar já lá em cima, depois do Girassol?": o 🖨️
       continua na ponta direita (margin-left:auto) e o título não estica mais (senão empurrava os atalhos pra longe do nome) */
    /* 01/12 (6) — "e centraliza os menus submenus": o alto vira três colunas — o título (.top-esq), a barra NO MEIO e o
       🖨️ na 3ª, na ponta; as duas de fora com a mesma largura. Janela estreita: volta a fileira que quebra */
    assert.ok(HTML.includes('.top{display:grid;grid-template-columns:minmax(max-content,1fr) auto minmax(max-content,1fr);align-items:center;gap:8px 11px;padding:20px 0 8px}') && HTML.includes('.top-esq{display:flex;align-items:center;gap:11px;min-width:0}') &&
      HTML.includes('@media (max-width:1279px){ .top{display:flex;flex-wrap:wrap} }') && HTML.includes('.top .tit{flex:0 1 auto;') && HTML.includes('.bt-imp{flex:none;display:inline-flex;'), 'título à esquerda, barra no meio, 🖨️ na ponta; janela estreita quebra a linha');
    const iMenu = HTML.indexOf('<details class="atalhos-cel"'), iPainel = HTML.indexOf('<div class="carta imp" id="painelImp" hidden>'), iPrim = HTML.indexOf('id="cartaPrim"');
    assert.ok(iMenu > 0 && iPainel > iMenu && iPrim > iPainel, 'o painel das impressoras nasce fechado, DEPOIS do menu');
    const painel = HTML.slice(iPainel, iPrim);
    assert.ok(/<span id="qzStatus" class="qz off">/.test(painel) && /Etiquetas grandes — o padrão<small>10×15 cm e 10×5 cm \(na horizontal\) e a placa de coluna \(10×15 cm, na vertical\): o porta-palete sai nelas<\/small><\/span><b id="impZebra">…<\/b><button type="button" onclick="escolherImpressora\(\)">Trocar<\/button>/.test(painel) &&
      /Etiqueta pequena 4×2,5 cm — só das estantes<small>uma por bandeja, na horizontal; [^<]*<\/small><\/span><b id="qzPequena">…<\/b><button type="button" onclick="escolherImpressoraPequena\(\)">Trocar<\/button>/.test(painel) && /QZ Tray/.test(painel), 'cada impressora dita por extenso — as grandes são o padrão, a pequena é só das estantes —, com o seu Trocar');
    assert.ok(painel.indexOf('Etiquetas grandes — o padrão') < painel.indexOf('Etiqueta pequena 4×2,5 cm — só das estantes'), 'o padrão (10×15) vem primeiro');
    assert.ok(HTML.includes('.bt-imp span{display:none} }') && HTML.includes('.top .tit{flex-direction:column;align-items:flex-start}'), 'no celular o botão é só o ícone e a empresa vai pra baixo do título');
    /* cada aba abre o quadro DELA, e os estilos que fazem a linha caber: o zoom preso no canto do mapa, a seleção enxuta, o
       pé da página sem sobra no notebook, e no celular as abas numa linha só, com o nome curto, e a lista da rua dentro da tela */
    assert.deepStrictEqual([...HTML.matchAll(/role="tab" data-aba="([a-z]+)" aria-selected="(?:true|false)" onclick="verAba\('([a-z]+)'\)"/g)].map((m) => m[1] === m[2]), [true, true, true, true, true, true, true]);   /* (10/12, v143: + a 📦 Caixas master) */
    for (const css of ['#casaPlanta{position:relative}', '.pl-zoom{position:absolute;right:10px;bottom:18px;z-index:6;display:flex;flex-direction:column;gap:4px}', '.acoes.sel select{max-width:100%;padding:7px 9px;font-size:13px}',
      '@media (min-width:901px){ body{padding-bottom:24px} }', '.acoes label{min-width:0;max-width:100%} .acoes select{max-width:100%}', '.abas-linha{flex-wrap:nowrap;gap:4px}', '.modos .so-cel{display:none}', '.modos i{font-size:16px;line-height:1.15} .modos .so-cel{display:inline}']) assert.ok(HTML.includes(css), 'falta no estilo: ' + css);
    /* 02/12 — as instruções do mapa e o "Onde colar" foram pro quadro das 📖 Instruções, que abre pelo botão da BARRA DE CIMA
       (como no Mapeamento): nada de botão dentro do quadro do mapa, nem de quadro inteiro no pé da página */
    assert.ok(/<details class="carta dica instr" id="instrucoes">\s*<summary><span>📖 Instruções — Endereços e etiquetas<\/span>(?:(?!<\/summary>)[\s\S])*<\/summary>\s*<div class="instr-corpo">\s*<h3>O mapa<\/h3>\s*<p>Toque nos prédios(?:(?!<\/details>)[\s\S])*<h3>📌 Onde colar<\/h3>(?:(?!<\/details>)[\s\S])*<b>Durabilidade:<\/b>(?:(?!<\/details>)[\s\S])*<\/div>\s*<\/details>/.test(HTML), 'o quadro das instruções: o mapa e o onde colar');
    assert.ok(!HTML.includes('id="btInstr"') && !HTML.includes('id="instrMapa"') && !HTML.includes('<h2>📌 Onde colar</h2>') && !HTML.includes('🗺️ Mapa do galpão'), 'saíram da página');
    assert.ok((HTML.match(/<button type="button" (?:class="m-(?:largo|estreito)" )?data-acao="instrucoes" /g) || []).length === 3 && HTML.includes('.instr:not([open]){display:none}') && /\.instr\[open\]\{position:fixed;top:64px;right:16px;z-index:80;[^}]*overflow:auto;/.test(HTML), 'o botão na barra (22/12: na janela larga; no notebook comum, no Mais ▾) e no "opções" do celular; fechado não ocupa lugar, aberto é um painel por cima que rola por dentro');
    /* o dono, com a lista de formatos aberta: "qual a diferença dessas três 10×15? pra começar imprimindo, qual eu pego?" —
       cada formato diz ONDE vai (viga / poste / estante), nas duas listas (a do mapa e a da faixa) */
    /* 02/12 — o dono: "arruma a ordem. Primeiro a Placa de Coluna 10x15cm. Depois embaixo a Etiqueta Horizontal 10x15cm na
       viga … Aí embaixo a de 4x2,5cm … por último a de 10x5cm … pra ficar um padrão melhor, começa assim. Etiqueta de
       Coluna/Viga, Vertical/Horizontal, medida": as duas listas nessa ordem, com esse nome; o padrão continua o 10×15 da viga
       (marcado — não é mais o primeiro da lista); a do "Um endereço só" (sem a placa) no mesmo padrão */
    const formatos = [['placa', 'Etiqueta de Coluna · Vertical · 10×15 cm (no poste, uma por lado)', ''], ['10x15', 'Etiqueta de Viga · Horizontal · 10×15 cm (uma por posição — o padrão)', ' selected'],
      ['4x2.5', 'Etiqueta de Bandeja · Horizontal · 4×2,5 cm (só estante)', ''], ['10x5', 'Etiqueta de Viga · Horizontal · 10×5 cm (só com rolo 10×5 cm)', '']];
    for (const lista of ['mTam', 'fTam']) {
      const bloco = new RegExp('<select id="' + lista + '"[^>]*>([\\s\\S]*?)</select>').exec(HTML)[1];
      assert.deepStrictEqual([...bloco.matchAll(/<option value="([^"]+)"( selected)?>([^<]*)<\/option>/g)].map((m) => [m[1], m[3], m[2] || '']), formatos, lista + ': ' + bloco.replace(/\s+/g, ' ').slice(0, 500));
      assert.strictEqual(bloco.replace(/<option[^>]*>[^<]*<\/option>/g, '').trim(), '', lista + ': só as quatro opções');
    }
    assert.ok(HTML.includes('<select id="fUmTam"><option value="10x15" selected>Etiqueta de Viga · Horizontal · 10×15 cm</option><option value="4x2.5">Etiqueta de Bandeja · Horizontal · 4×2,5 cm</option><option value="10x5">Etiqueta de Viga · Horizontal · 10×5 cm</option></select>'), 'o formato do endereço avulso, no mesmo padrão');
    /* o 🖨️ abre e fecha o painel dele */
    const t = montar(); await folga();
    const estado = () => [t.el('btImp').attrs['aria-expanded'], t.el('painelImp').hidden];
    t.caixa.verImpressoras(); assert.deepStrictEqual(estado(), ['true', false], 'abre as impressoras');
    t.caixa.verImpressoras(); assert.deepStrictEqual(estado(), ['false', true], 'fecha');
    t.caixa.verImpressoras(); assert.deepStrictEqual(estado(), ['true', false], 'e abre de novo');
    /* 02/12 — AS ABAS: um quadro de cada vez; a que estava aberta fica guardada; nome desconhecido (ou nada guardado) = o mapa;
       voltando pro mapa, a planta é medida de novo (escondida ela não tem largura) */
    { const paineis = ['prim', 'mapa', 'faixa', 'um', 'lista', 'car', 'cxm'].map((n) => ({ dataset: { painel: n }, hidden: n !== 'mapa' }));
      const botoes = ['mapa', 'faixa', 'um', 'lista', 'prim', 'car', 'cxm'].map((n) => ({ dataset: { aba: n }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }));
      const instr = [{ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }, { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }];
      const a = montar({ guardado: { enderecos_vista: 'planta' } }); await folga();
      const de = a.caixa.document.querySelectorAll;
      a.caixa.document.querySelectorAll = (sel) => (sel === '[data-painel]' ? paineis : sel === '.modos [data-aba]' ? botoes : sel === '[data-acao="instrucoes"]' ? instr : de(sel));
      const visto = () => [paineis.filter((q) => !q.hidden).map((q) => q.dataset.painel), botoes.filter((b) => b.attrs['aria-selected'] === 'true').map((b) => b.dataset.aba), a.guardado.enderecos_aba];
      assert.deepStrictEqual(a.caixa.ABAS, undefined, '(const do script: não vaza pra janela)');
      a.caixa.verAba('faixa'); assert.deepStrictEqual(visto(), [['faixa'], ['faixa'], 'faixa']);
      a.caixa.verAba('prim'); assert.deepStrictEqual(visto(), [['prim'], ['prim'], 'prim']);
      a.caixa.verAba('car'); assert.deepStrictEqual(visto(), [['car'], ['car'], 'car'], '08/12: a 🛒 Carrinhos');
      a.caixa.verAba('cxm'); assert.deepStrictEqual(visto(), [['cxm'], ['cxm'], 'cxm'], '10/12 (v143): a 📦 Caixas master');
      for (const ruim of ['nada', '', null, undefined, 'MAPA']) { a.caixa.verAba('um'); a.caixa.verAba(ruim); assert.deepStrictEqual(visto(), [['mapa'], ['mapa'], 'mapa'], 'aba ' + ruim); }
      a.caixa.verAba('lista'); a.desenho.style.transform = 'velho'; a.caixa.verAba('mapa');
      assert.ok(/^scale\(/.test(a.desenho.style.transform), 'voltou pro mapa: a planta é medida de novo');
      a.caixa.verAba('lista'); a.desenho.style.transform = 'velho'; a.caixa.verAba('um');
      assert.strictEqual(a.desenho.style.transform, 'velho', 'nas outras abas a planta não é mexida');
      /* a aba guardada é a que abre; sem nada guardado (ou lixo), o mapa — e a página nasce com o mapa à vista e as outras escondidas */
      assert.strictEqual(montar({ guardado: { enderecos_aba: 'um' } }).guardado.enderecos_aba, 'um');
      assert.strictEqual(montar({ guardado: { enderecos_aba: 'xx' } }).guardado.enderecos_aba, 'mapa');
      assert.strictEqual(montar({}).guardado.enderecos_aba, 'mapa');
      assert.deepStrictEqual([...HTML.matchAll(/<div class="carta"(?: id="cartaPrim")? data-painel="([a-z]+)"( hidden)?>/g)].map((m) => m[1] + (m[2] || '')), ['prim hidden', 'mapa', 'faixa hidden', 'um hidden', 'lista hidden', 'car hidden', 'cxm hidden']);
      assert.deepStrictEqual([...HTML.matchAll(/role="tab" data-aba="([a-z]+)" aria-selected="(true|false)"/g)].map((m) => m[1] + ':' + m[2]), ['mapa:true', 'faixa:false', 'um:false', 'lista:false', 'prim:false', 'car:false', 'cxm:false']);
      /* as 📖 Instruções: o botão da barra abre e fecha o quadro (e fecha o "opções" do celular); o Esc fecha; os botões dizem o estado */
      const quadro = a.el('instrucoes'); quadro.open = false;
      const toque = (menu) => a.ouvintesJanela.click({ target: { closest: (sel) => (sel === '[data-acao="instrucoes"]' ? { closest: (s2) => (s2 === 'details.atalhos-cel' ? menu || null : null) } : null) } });
      toque(); assert.deepStrictEqual([quadro.open, instr.map((b) => b.attrs['aria-expanded'])], [true, ['true', 'true']]);
      toque(); assert.deepStrictEqual([quadro.open, instr.map((b) => b.attrs['aria-expanded'])], [false, ['false', 'false']]);
      const menu = { open: true }; toque(menu); assert.deepStrictEqual([quadro.open, menu.open], [true, false], 'no celular o "opções" fecha e o quadro fica à vista');
      a.ouvintesJanela.keydown({ key: 'a' }); assert.strictEqual(quadro.open, true);
      a.ouvintesJanela.keydown({ key: 'Escape' }); assert.deepStrictEqual([quadro.open, instr[0].attrs['aria-expanded']], [false, 'false']);
      a.ouvintesJanela.click({ target: { closest: () => null } }); assert.strictEqual(quadro.open, false, 'toque em outro lugar não abre');
      quadro.open = true; quadro.ouvintes.toggle(); assert.strictEqual(instr[1].attrs['aria-expanded'], 'true', 'fechar pelo título do quadro também atualiza os botões'); }
    /* o botão do alto acompanha o QZ: a bolinha (classe), a palavra da tela larga e o nome pro leitor de tela */
    const botao = () => [t.el('btImp').className, t.el('btImpTxt').textContent, t.el('btImp').attrs['aria-label'], t.el('qzStatus').className, t.el('qzStatus').textContent];
    assert.deepStrictEqual(botao(), ['bt-imp on', 'Impressoras', 'Impressoras — QZ conectado', 'qz on', 'QZ: conectado']);
    t.caixa.qzUI(false);
    assert.deepStrictEqual(botao(), ['bt-imp off', 'QZ desconectado', 'Impressoras — QZ desconectado', 'qz off', 'QZ: desconectado']);
  }
  { /* 01/12 — a placa de coluna é uma por LADO do prédio: a prévia do mapa mostra as duas do A-02 e diz de que lado é cada uma */
    const x = montar();
    const pl = x.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)); pl.feita = true; pl.res(x.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() }));
    await folga();
    x.el('mapa').ouvintes.click({ target: { closest: () => ({ dataset: { predio: 'A-02' } }) } });
    x.el('mTam').value = 'placa'; x.el('mTam').ouvintes.change();
    x.caixa.mapaPrevia(); const c = x.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url)); c.feita = true;
    c.res(x.resposta(200, { ok: true, enderecos: P.enderecosDosPredios(c.corpo.predios).enderecos })); await folga();
    /* o A-02 tem 6 níveis: no máximo 3 códigos por placa → 2 partes de cada lado */
    assert.deepStrictEqual(x.el('previasMapa').filhos.map((f) => f.filhos[1].textContent), ['Prédio A-02 · palete da esquerda · 1/2', 'Prédio A-02 · palete da esquerda · 2/2', 'Prédio A-02 · palete da direita · 1/2', 'Prédio A-02 · palete da direita · 2/2']);
    assert.deepStrictEqual([x.el('msgMapa').textContent, x.el('btMapaImprimir').textContent, x.desenhados.slice(-4)], ['4 placas', '🖨️ Imprimir 4', ['placa A-02', 'placa A-02', 'placa A-02', 'placa A-02']]);
  }
  { /* 01/12 — 📄 BAIXAR PDF no mapa (o dono, de outro computador: "se eu quiser imprimir do meu, preciso do PDF"): o que a
       prévia mostrou, num arquivo — uma etiqueta por página, no tamanho do rolo; cadastra como a impressão; sem impressora */
    const novo = async () => { const x = montar();
      const pl = x.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)); pl.feita = true; pl.res(x.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() }));
      await folga(); return x; };
    const tocar = (x, predio) => x.el('mapa').ouvintes.click({ target: { closest: () => ({ dataset: { predio } }) } });
    const pendente = (x) => x.chamadas.find((k) => !k.feita && /enderecos-gerar$/.test(k.url));
    const atender = async (x, extra) => { const c = pendente(x); c.feita = true; c.res(x.resposta(200, Object.assign({ ok: true, enderecos: P.enderecosDosPredios(c.corpo.predios).enderecos }, c.corpo.registrar ? { novos: 5, ja: 7 } : {}, extra))); await folga(); return c; };
    const x = await novo();
    assert.strictEqual(x.el('btMapaPdf').disabled, true, 'sem prévia, sem PDF');
    x.caixa.mapaPdf(); await folga();
    assert.strictEqual(pendente(x), undefined, 'sem prévia o PDF não pede nada');
    tocar(x, 'A-02'); assert.strictEqual(x.el('btMapaPdf').disabled, true);
    x.caixa.mapaPrevia(); assert.strictEqual(x.el('btMapaPdf').disabled, true, 'com a prévia a caminho, o PDF espera');
    await atender(x);
    assert.deepStrictEqual([x.el('btMapaPdf').disabled, x.el('btMapaImprimir').disabled], [false, false], 'a prévia chegou: libera os dois');
    const a = x.caixa.mapaPdf(); await folga();
    assert.deepStrictEqual([x.el('btMapaPdf').disabled, x.el('btMapaImprimir').disabled, x.el('btMapaVer').disabled], [true, true, true], 'montando o PDF: tudo travado');
    x.caixa.mapaPdf(); x.caixa.mapaImprimir(); x.caixa.mapaPrevia(); await folga();   /* um trabalho por vez */
    const c1 = pendente(x);
    assert.deepStrictEqual([x.chamadas.filter((k) => !k.feita && /enderecos-gerar$/.test(k.url)).length, c1.corpo], [1, { predios: ['A-02'], registrar: true }], 'cadastra como a impressão, uma vez só');
    await atender(x); await a; await folga();
    let arqs = await x.baixados();
    assert.deepStrictEqual(arqs.map((f) => [f.nome, f.mm, f.paginas.length, f.titulo]), [['etiquetas-A-02-rolo-10x15.pdf', ['100x150'], 12, 'Etiquetas do galpão · A-02 · rolo 10×15 cm']]);
    assert.deepStrictEqual(arqs[0].paginas, P.enderecosDosPredios(['A-02']).enderecos.map((e) => '10x15 ' + e.codigo), 'as etiquetas da prévia, na ordem');
    assert.deepStrictEqual([x.el('msgMapa').textContent, x.el('msgMapa').className, x.impressos.length],
      ['✅ PDF baixado: etiquetas-A-02-rolo-10x15.pdf (12 etiquetas, página de 10×15 cm) · 5 endereço(s) novo(s) cadastrado(s), 7 já existia(m) — imprima em "tamanho real"', 'msg ok', 0], 'nada foi pra impressora');
    assert.deepStrictEqual([x.el('btMapaPdf').disabled, x.el('btMapaImprimir').disabled, x.el('btMapaVer').disabled], [false, false, false]);
    /* pediu a prévia de novo (a mesma escolha): enquanto ela não chega, o PDF fica travado junto com o Imprimir */
    x.caixa.mapaPrevia();
    assert.deepStrictEqual([x.el('btMapaPdf').disabled, x.el('btMapaImprimir').disabled], [true, true], 'prévia a caminho: PDF e Imprimir esperam');
    await atender(x);
    assert.deepStrictEqual([x.el('btMapaPdf').disabled, x.el('btMapaImprimir').disabled], [false, false]);
    /* mudou a escolha: o PDF trava até a prévia nova; dois prédios em placa de coluna → o nome diz quantos */
    tocar(x, 'M-01');
    assert.strictEqual(x.el('btMapaPdf').disabled, true, 'a escolha mudou: PDF só com prévia nova');
    x.el('mTam').value = 'placa'; x.el('mTam').ouvintes.change();
    x.caixa.mapaPrevia(); await atender(x);
    const b = x.caixa.mapaPdf(); await folga(); await atender(x); await b; await folga();
    arqs = await x.baixados();
    assert.deepStrictEqual(arqs.slice(1).map((f) => [f.nome, f.mm, f.paginas.length, f.paginas[0]]), [['etiquetas-2-predios-rolo-10x15.pdf', ['100x150'], 6, 'placa placa A-02']], 'A-02: 4 placas (2 de cada lado) + M-01: 2');
    /* bandejas (4×2,5): página de 4 × 2,5 cm */
    const y = await novo();
    tocar(y, 'M-01'); y.caixa.mapaPrevia(); await atender(y);
    assert.strictEqual(y.el('mTam').value, '4x2.5', 'estante: o formato vem sozinho');
    const p3 = y.caixa.mapaPdf(); await folga(); await atender(y); await p3; await folga();
    assert.deepStrictEqual((await y.baixados()).map((f) => [f.nome, f.mm, f.paginas.length]), [['etiquetas-M-01-rolo-4x2.5.pdf', ['40x25'], P.enderecosDosPredios(['M-01']).enderecos.length]]);
    /* o servidor recusou na hora de cadastrar: nada é baixado, a tela diz e libera de novo */
    const z = await novo();
    tocar(z, 'A-02'); z.caixa.mapaPrevia(); await atender(z);
    const p4 = z.caixa.mapaPdf(); await folga();
    const cz = pendente(z); cz.feita = true; cz.res(z.resposta(409, { ok: false, erro: 'o A-02 já está colado como estante' })); await p4; await folga();
    assert.deepStrictEqual([(await z.baixados()).length, z.el('msgMapa').textContent, z.el('msgMapa').className, z.el('btMapaPdf').disabled, z.el('btMapaImprimir').disabled, z.el('btMapaVer').disabled],
      [0, '⚠️ o PDF não saiu: o A-02 já está colado como estante — nenhum arquivo foi baixado', 'msg erro', false, false, false]);
    /* imprimindo, o PDF espera */
    const w = await novo();
    tocar(w, 'A-02'); w.caixa.mapaPrevia(); await atender(w);
    const p5 = w.caixa.mapaImprimir(); await folga();
    assert.strictEqual(w.el('btMapaPdf').disabled, true);
    w.caixa.mapaPdf(); await folga();
    assert.strictEqual(w.chamadas.filter((k) => !k.feita && /enderecos-gerar$/.test(k.url)).length, 1, 'o PDF não entra no meio da impressão');
    await atender(w); await p5; await folga();
    assert.deepStrictEqual([(await w.baixados()).length, w.impressos.length > 0, w.el('btMapaPdf').disabled], [0, true, false]);
    /* a página: o botão ao lado do Imprimir do mapa */
    const HTML = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(/<button id="btMapaImprimir"[^>]*>🖨️ Imprimir<\/button>\s*<button id="btMapaPdf" onclick="mapaPdf\(\)" disabled[^>]*>📄 Baixar PDF<\/button>/.test(HTML));
    /* a versão da tela — 11/12/2026: é a do WMS, automática, no alto (o "e31" escrito à mão ao lado do nome da empresa saiu: no
       notebook ficava repetida, no celular nem aparecia) */
    assert.ok(!HTML.includes('id="versaoTela"') && HTML.split('<span class="wms-versao" title="Versão do WMS que está no ar: o dia e a hora em que ela subiu">' + require('../lib/checkout/painel/atalhos-galpao').VERSAO_TEXTO + '</span>').length === 2, 'a versão da tela é a do WMS, uma vez');
    /* 01/12 — a PRÉVIA: o quadro branco é só a etiqueta (o canvas com a moldura dele); a legenda fica fora, na cor da
       tela. O dono leu a legenda (dentro do quadro branco) como rodapé impresso: "ali no rodapé da etiqueta, não pegou os
       8cm. olha que o texto tá grande quase na borda" */
    assert.ok(HTML.includes('.previas figure{margin:0;width:min-content}') && !/\.previas figure\{[^}]*background/.test(HTML), 'o quadro da prévia não é mais branco: a legenda fica fora da etiqueta');
    assert.ok(HTML.includes('.previas canvas{display:block;box-sizing:content-box;width:280px;height:auto;background:#fff;border:4px solid #fff;border-radius:6px}'), 'a moldura branca é da etiqueta');
    assert.ok(/\.previas figcaption\{color:var\(--calmo\);/.test(HTML) && !/\.previas figcaption\{color:#333/.test(HTML), 'a legenda na cor da tela (no quadro branco ela era escura)');
  }
  { /* um prédio desenhado que não existe nos dados fica travado (nunca imprime o que não existe) */
    const x = montar({ extra: ['Z-99'] });
    const pl = x.chamadas.find((c) => /\/enderecos-planta$/.test(c.url));
    pl.feita = true; pl.res(x.resposta(200, { ok: true, ruas: P.ruas(), totais: P.totais() }));
    await folga();
    const z = x.botoesPlanta.find((b) => b.dataset.predio === 'Z-99'), a = x.botoesPlanta.find((b) => b.dataset.predio === 'A-02');
    assert.deepStrictEqual([z.disabled, z.title, a.disabled], [true, 'Z-99: fora da planta', false]);
  }

  /* ═══ 02/12 — A ✏️ PLANTA (só admin): o dono muda o galpão pela tela ("menos trabalho pra vc, mais autonomia aqui pra mim").
     A aba e o quadro só vêm na página do admin; o estoquista não tem nem como chegar (e a rota recusa). No admin: escolher o
     prédio põe as medidas dele nos campos; salvar pergunta antes quando posições somem, manda a mudança e lê a planta de
     novo; prédio novo diz o número que vai ter; o 🗑️ só aparece no último acrescentado do lado; a fila dos acrescentados
     vai embaixo do desenho e marca/desmarca como o desenho ═══ */
  { const est = montar();
    assert.ok(!est.html.includes('id="cartaEditar"') && !est.html.includes('data-aba="editar"'), 'estoquista: sem a aba');
    est.caixa.verAba('editar'); assert.strictEqual(est.guardado.enderecos_aba, 'mapa', 'estoquista com a aba guardada: vai pro mapa');
    const perguntas = [];
    const adm = montar({ admin: true, perguntas });
    /* 03/12 — os nomes sem repetir o mapa (o dono: "olha aí os menus, eles tão meio q se repetindo. tem o mapa, q eh o mapa, e
       tem a planta como mapa também"): a aba do admin é "✏️ Editar planta" e, dentro do 🗺️ Mapa, o jeito de ver é 🖼️ Desenho ou
       ☰ Lista — o 🗺️ e o "Mapa" ficam só na aba; "Planta", só no editar */
    assert.ok(adm.html.includes('onclick="verAba(\'editar\')"><i aria-hidden="true">✏️</i> <span class="so-largo">Editar planta</span><span class="so-cel">Editar</span></button>') &&
      adm.html.includes('onclick="verMapa(\'planta\')"><span class="so-largo">🖼️ </span>Desenho</button>') && adm.html.includes('onclick="verMapa(\'lista\')"><span class="so-largo">☰ </span>Lista</button>'), 'os nomes das abas');
    { const vis = adm.html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
      const botoes = (vis.match(/<button[^>]*role="tab"[^>]*>[\s\S]*?<\/button>|<button[^>]*id="v(?:Planta|Lista)"[^>]*>[\s\S]*?<\/button>/g) || []).map((b) => b.replace(/<[^>]+>/g, ''));
      assert.deepStrictEqual([botoes.filter((b) => /🗺️/.test(b)).length, botoes.filter((b) => /Planta/i.test(b)).length, botoes.filter((b) => /Mapa/.test(b)).length], [1, 1, 1], 'sem repetir: ' + botoes.join(' | ')); }
    const { el: e2, caixa: w2 } = adm;
    assert.deepStrictEqual([...adm.html.matchAll(/role="tab" data-aba="([a-z]+)"/g)].map((m) => m[1]), ['mapa', 'faixa', 'um', 'lista', 'prim', 'car', 'cxm', 'editar']);
    const ab = (re) => adm.chamadas.filter((c) => !c.feita && re.test(c.url));
    const resp = (c, st, obj) => { c.feita = true; c.res(adm.resposta(st, obj)); };
    let ruasAgora = P.ruas();
    const plantaCom = (mexe) => { ruasAgora = JSON.parse(JSON.stringify(ruasAgora)); mexe(ruasAgora); return ruasAgora; };
    resp(ab(/\/enderecos-planta$/)[0], 200, { ok: true, ruas: ruasAgora, totais: P.totais(), ajustes: { erro: null, ultima: { em: '2026-12-02T20:00:00.000Z', por: 'chefe', acao: 'editar', codigo: 'B-04' } } });
    await folga();
    w2.verAba('editar'); assert.strictEqual(adm.guardado.enderecos_aba, 'editar');
    assert.ok(e2('ePredio').innerHTML.includes('<optgroup label="Rua B">') && e2('ePredio').innerHTML.includes('<option value="B-04">B-04 · 6 níveis × 2</option>'), 'os prédios, por rua');
    assert.ok(/^Última mudança: B-04 \(medidas\) por chefe em /.test(e2('eUltima').textContent), e2('eUltima').textContent);
    assert.deepStrictEqual([e2('btESalvar').disabled, e2('eAgora').textContent], [true, ''], 'nada escolhido: nada a salvar');
    e2('ePredio').value = 'B-04'; w2.editarEscolheu();
    assert.deepStrictEqual([e2('eNiveis').value, e2('eAptos').value, e2('btESalvar').disabled, e2('btETirar').hidden, e2('eAgora').textContent],
      ['6', '2', false, true, 'Hoje: porta-palete, lado par, 6 níveis × 2 palete(s) por nível = 12 posições.']);
    /* salvar com posições sumindo: pergunta antes; "não" = nada vai */
    e2('eNiveis').value = '5';
    const nao = montar({ admin: true, confirma: false });
    resp(nao.chamadas.find((c) => /\/enderecos-planta$/.test(c.url)), 200, { ok: true, ruas: P.ruas(), totais: P.totais(), ajustes: { erro: null, ultima: null } }); await folga();
    nao.el('ePredio').value = 'B-04'; nao.caixa.editarEscolheu(); nao.el('eNiveis').value = '5'; nao.caixa.plantaSalvar(); await folga();
    assert.strictEqual(nao.chamadas.filter((c) => /planta-mudar/.test(c.url)).length, 0, 'disse não: nada foi mandado');
    w2.plantaSalvar(); await folga();
    assert.ok(/^O B-04 vai ficar com 5 níveis × 2 por nível\.\n\nSomem 2 posições \(B-04-06-01, B-04-06-02\)/.test(perguntas[0]), perguntas[0]);
    let [mu] = ab(/\/enderecos-planta-mudar$/);
    assert.deepStrictEqual(mu.corpo, { acao: 'editar', codigo: 'B-04', niveis: 5, aptos: 2 });
    assert.deepStrictEqual([e2('btESalvar').disabled, e2('btNovo').disabled, e2('msgEditar').textContent], [true, true, 'gravando…'], 'uma mudança por vez');
    resp(mu, 200, { ok: true, acao: 'editar', codigo: 'B-04', predio: Object.assign(P.predio('B-04'), { niveis: 5, posicoes: 10, mudado: true }), saiu: ['B-04-06-01', 'B-04-06-02'], entrou: [] });
    await folga();
    const relida = ab(/\/enderecos-planta$/);
    assert.strictEqual(relida.length, 1, 'depois de mudar, a planta é lida de novo');
    resp(relida[0], 200, { ok: true, ruas: plantaCom((rs) => { const p = rs.find((x) => x.rua === 'B').par.find((q) => q.codigo === 'B-04'); p.niveis = 5; p.posicoes = 10; p.mudado = true; }), totais: P.totais(), ajustes: { erro: null, ultima: null } });
    await folga();
    assert.strictEqual(e2('msgEditar').textContent, '✅ B-04: 5 níveis × 2 por nível · saíram 2 posições');
    assert.ok(e2('ePredio').innerHTML.includes('<option value="B-04">B-04 · 5 níveis × 2 · mudado</option>') && e2('ePredio').value === 'B-04' && e2('btESalvar').disabled === false, 'a lista com a medida nova, o prédio continua escolhido');
    /* erro da rota: aparece, e dá pra tentar de novo */
    e2('eNiveis').value = '4'; w2.plantaSalvar(); await folga();
    resp(ab(/\/enderecos-planta-mudar$/)[0], 409, { ok: false, erro: 'a planta mudada pelo painel está ilegível (x) — nada foi mudado; chame o suporte' }); await folga();
    assert.deepStrictEqual([e2('msgEditar').textContent, e2('btESalvar').disabled, ab(/\/enderecos-planta$/).length], ['⚠️ a planta mudada pelo painel está ilegível (x) — nada foi mudado; chame o suporte', false, 0]);
    /* prédio novo: o número que vai ter; acrescentar manda a rua, o lado e as medidas */
    e2('nRua').value = 'F'; e2('nLado').value = 'par'; w2.novoMudou();
    assert.strictEqual(e2('nQual').textContent, 'Vai ser o F-02 (porta-palete).');
    e2('nLado').value = 'impar'; w2.novoMudou();
    assert.strictEqual(e2('nQual').textContent, 'Vai ser o F-03, depois do F-01 (porta-palete).');
    e2('nNiveis').value = '3'; e2('nAptos').value = '1'; w2.plantaNovo(); await folga();
    assert.ok(perguntas[perguntas.length - 1].startsWith('Vai ser o F-03, depois do F-01 (porta-palete).\n\nAcrescentar com 3 níveis × 1 por nível?'));
    [mu] = ab(/\/enderecos-planta-mudar$/);
    assert.deepStrictEqual(mu.corpo, { acao: 'novo', rua: 'F', lado: 'impar', niveis: 3, aptos: 1 });
    resp(mu, 200, { ok: true, acao: 'novo', codigo: 'F-03', predio: { codigo: 'F-03', niveis: 3, aptos: 1 }, saiu: [], entrou: ['F-03-01-01', 'F-03-02-01', 'F-03-03-01'] }); await folga();
    resp(ab(/\/enderecos-planta$/)[0], 200, { ok: true, ruas: plantaCom((rs) => { rs.find((x) => x.rua === 'F').impar.push({ codigo: 'F-03', rua: 'F', predio: 3, lado: 'impar', tipo: 'palete', niveis: 3, aptos: 1, posicoes: 3, novo: true }); }), totais: P.totais(), ajustes: { erro: null, ultima: null } });
    await folga();
    assert.strictEqual(e2('msgEditar').textContent, '✅ F-03: 3 níveis × 1 por nível · 3 posições novas — imprima as etiquetas delas na aba 🗺️ Mapa');
    assert.strictEqual(e2('plantaNovos').innerHTML, MG.novosHtml(ruasAgora, []), 'a fila dos acrescentados embaixo do desenho');
    assert.ok(e2('plantaNovos').innerHTML.includes('data-predio="F-03"'));
    /* tocar na fila marca pra imprimir, como no desenho */
    e2('plantaNovos').ouvintes.click({ target: { closest: () => ({ dataset: { predio: 'F-03' } }) } });
    assert.strictEqual(e2('resumoMapa').textContent, '1 prédio · 3 posições');
    /* o 🗑️: só no último acrescentado do lado; pergunta e manda o tirar */
    e2('ePredio').value = 'F-01'; w2.editarEscolheu(); assert.strictEqual(e2('btETirar').hidden, true, 'o medido não tem 🗑️');
    e2('ePredio').value = 'F-03'; w2.editarEscolheu(); assert.strictEqual(e2('btETirar').hidden, false);
    w2.plantaTirar(); await folga();
    assert.ok(perguntas[perguntas.length - 1].startsWith('Tirar o F-03 da planta? Somem as 3 posições dele'));
    assert.deepStrictEqual(ab(/\/enderecos-planta-mudar$/)[0].corpo, { acao: 'tirar', codigo: 'F-03' });
    /* Codex #1088: o F-03 estava marcado pra imprimir (e o F-01 também); tirado pela aba ✏️ Planta, ele sai da seleção — a
       prévia manda só o que existe (com o código que não existe, o servidor recusava o pedido inteiro) */
    e2('plantaNovos').ouvintes.click({ target: { closest: () => ({ dataset: { predio: 'F-01' } }) } });
    resp(ab(/\/enderecos-planta-mudar$/)[0], 200, { ok: true, acao: 'tirar', codigo: 'F-03', predio: null, saiu: ['F-03-01-01', 'F-03-02-01', 'F-03-03-01'], entrou: [] }); await folga();
    resp(ab(/\/enderecos-planta$/)[0], 200, { ok: true, ruas: plantaCom((rs) => { const f = rs.find((x) => x.rua === 'F'); f.impar = f.impar.filter((p) => p.codigo !== 'F-03'); }), totais: P.totais() }); await folga();
    assert.deepStrictEqual([e2('resumoMapa').textContent, e2('plantaNovos').innerHTML.includes('F-03')], [MG.texto(MG.resumo(ruasAgora, ['F-01'])), false], 'o F-03 saiu da seleção, o F-01 ficou');
    w2.mapaPrevia(); await folga();
    assert.deepStrictEqual(ab(/\/enderecos-gerar$/).map((c) => c.corpo.predios), [['F-01']], 'a prévia só com o que existe');
    /* 05/12 — A ÁREA DE DEFEITO EM POSIÇÕES (o dono: "editar e criar uma área ou posições em um prédio específicas, pra tornar
       espaço de defeito"): escolhido o prédio, a grade dele (de cima pra baixo); tocar marca ou desmarca a posição, com a
       pergunta; a resposta e a planta relida mostram; o prédio inteiro de defeito não deixa mexer */
    e2('ePredio').value = 'A-05'; w2.editarEscolheu();
    const grade = () => [...e2('ePosDefGrade').innerHTML.matchAll(/data-pos="([^"]+)" aria-pressed="(true|false)" onclick="plantaDefeitoPos\(this\)"( disabled)?/g)].map((m) => m[1] + (m[2] === 'true' ? '*' : '') + (m[3] ? '!' : ''));
    assert.deepStrictEqual([e2('ePosDef').hidden, grade(), /^🛠️ Ou só <b>algumas posições<\/b> do A-05/.test(e2('ePosDefDica').innerHTML)],
      [false, ['A-05-05-01', 'A-05-05-02', 'A-05-04-01', 'A-05-04-02', 'A-05-03-01', 'A-05-03-02', 'A-05-02-01', 'A-05-02-02', 'A-05-01-01', 'A-05-01-02'], true], 'a grade do A-05, do nível mais alto pro chão');
    assert.ok(e2('ePosDefGrade').innerHTML.startsWith('<div class="nv"><span>Nível 05</span>'), 'um nível por linha, com o nome');
    const botaoPos = (pos, marcada) => ({ dataset: { pos }, getAttribute: (k) => (k === 'aria-pressed' ? String(marcada) : null) });
    const nPerg = perguntas.length;
    nao.el('ePredio').value = 'A-05'; nao.caixa.editarEscolheu(); nao.caixa.plantaDefeitoPos(botaoPos('A-05-02-01', false)); await folga();
    assert.strictEqual(nao.chamadas.filter((c) => /planta-mudar/.test(c.url)).length, 0, 'disse não: nada foi mandado');
    w2.plantaDefeitoPos(botaoPos('A-05-02-01', false)); await folga();
    assert.ok(perguntas.length === nPerg + 1 && perguntas[nPerg].startsWith('Marcar a posição A-05-02-01 como ÁREA DE DEFEITO?\n\nO que for contado nela fica fora da conta do estoque bom (o GERAL) na ✅ Aprovação. Só dá com a posição vazia.'), perguntas[nPerg]);
    [mu] = ab(/\/enderecos-planta-mudar$/);
    assert.deepStrictEqual(mu.corpo, { acao: 'defeito', codigo: 'A-05-02-01', defeito: true });
    assert.deepStrictEqual(grade().filter((x) => x.endsWith('!')).length, 10, 'gravando: a grade não deixa tocar de novo');
    resp(mu, 200, { ok: true, acao: 'defeito', codigo: 'A-05-02-01', predio: Object.assign(P.predio('A-05'), { defeitoPos: ['A-05-02-01'] }), saiu: [], entrou: [] }); await folga();
    assert.strictEqual(e2('msgEditar').textContent, '✅ A-05-02-01 agora é área de defeito');
    resp(ab(/\/enderecos-planta$/)[0], 200, { ok: true, ruas: plantaCom((rs) => { rs.find((x) => x.rua === 'A').impar.find((q) => q.codigo === 'A-05').defeitoPos = ['A-05-02-01']; }), totais: P.totais(), ajustes: { erro: null, ultima: { em: '2026-12-05T04:00:00.000Z', por: 'diego', acao: 'defeito', codigo: 'A-05-02-01', para: { defeito: true } } } });
    await folga();
    assert.deepStrictEqual(grade().filter((x) => /\*/.test(x)), ['A-05-02-01*'], 'só ela marcada');
    assert.ok(e2('ePosDefGrade').innerHTML.includes('aria-pressed="true" onclick="plantaDefeitoPos(this)" title="A-05-02-01 · área de defeito" aria-label="A-05-02-01">Apto 01</button>'), 'o título diz; no botão, o apartamento');
    assert.ok(e2('ePredio').innerHTML.includes('<option value="A-05">A-05 · 5 níveis × 2 · 🛠️ 1 posição de defeito</option>') && /^Área de defeito hoje: (.*, )?A-05-02-01(, .*)?\./.test(e2('eDefeitos').textContent) &&
      /^Última mudança: A-05-02-01 \(virou área de defeito\) por diego em /.test(e2('eUltima').textContent), 'a lista, o resumo e a última mudança dizem: ' + e2('eDefeitos').textContent + ' | ' + e2('eUltima').textContent);
    w2.plantaDefeitoPos(botaoPos('A-05-02-01', true)); await folga();
    assert.ok(perguntas[perguntas.length - 1].startsWith('A posição A-05-02-01 deixa de ser área de defeito?'), 'desmarcar também pergunta');
    [mu] = ab(/\/enderecos-planta-mudar$/);
    assert.deepStrictEqual(mu.corpo, { acao: 'defeito', codigo: 'A-05-02-01', defeito: false });
    resp(mu, 409, { ok: false, erro: 'o A-05-02-01 tem produto contado (LIXA ×2) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito' }); await folga();
    assert.deepStrictEqual([e2('msgEditar').textContent, grade().filter((x) => /\*/.test(x)), grade().filter((x) => x.endsWith('!')).length],
      ['⚠️ o A-05-02-01 tem produto contado (LIXA ×2) — mova (➡️) ou apague (🗑️) o que está lá antes de mudar a área de defeito', ['A-05-02-01*'], 0], 'recusado: aparece, continua marcada e dá pra tentar de novo');
    /* o prédio inteiro de defeito: tudo marcado, nada mexe */
    e2('ePredio').value = 'J-13'; w2.editarEscolheu();
    assert.ok(grade().length === 6 && grade().every((x) => /\*!$/.test(x)) && /^🛠️ O J-13 <b>inteiro<\/b> é área de defeito/.test(e2('ePosDefDica').innerHTML), 'J-13: ' + grade().join(' '));
    e2('ePredio').value = ''; w2.editarEscolheu();
    assert.deepStrictEqual([e2('ePosDef').hidden, e2('ePosDefGrade').innerHTML], [true, ''], 'nenhum prédio: sem a grade');
  }

  terminou = true;
  console.log('ok — tela de endereços com resposta atrasada: mapa (Limpar/outro prédio/tamanho/erro velho), prévia mais nova vale, uma impressão por vez e imprime o que a prévia mostrou; faixa e um-endereço-só idem');
})().catch((e) => { console.error(e); process.exit(1); });
