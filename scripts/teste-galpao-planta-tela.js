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
const tela = require('../lib/checkout/painel/enderecos');

class El {
  constructor(id) { this.id = id; this.textContent = ''; this._html = ''; this.filhos = []; this.className = ''; this.value = ''; this.disabled = false; this.attrs = {}; this.ouvintes = {}; this.firstChild = { nodeValue: '' }; this.dataset = {}; this.title = ''; }
  set innerHTML(v) { this._html = String(v); this.filhos = []; }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(t, f) { this.ouvintes[t] = f; }
  appendChild(c) { this.filhos.push(c); return c; }
  scrollIntoView() {}
  getContext() { return {}; }
}

function montar() {
  const els = {}, chamadas = [], desenhados = [], impressos = [];
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos']]) el(id).value = v;
  const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => (typeof obj === 'string' ? obj : '') });
  function fetch(url, op) {
    const c = { url: String(url), corpo: op && op.body ? JSON.parse(op.body) : null, feita: false, res: null };
    const p = new Promise((r) => { c.res = r; });
    if (/\/qz-cert$/.test(c.url)) { c.feita = true; c.res(resposta(200, '')); return p; }
    if (/\/enderecos-lista/.test(c.url)) { c.feita = true; c.res(resposta(200, { ok: true, enderecos: [] })); return p; }
    chamadas.push(c);
    return p;
  }
  const E = {
    TAMANHOS: { '10x15': { W: 4, H: 4 }, placa: { W: 4, H: 4 } },
    desenhar: (ctx, it) => desenhados.push(it.codigo), desenharPlaca: (ctx, it) => desenhados.push('placa ' + it.codigo),
    agruparPlacas: (l) => ({ ok: true, placas: l }), zplDoCanvas: () => '^XA^XZ',
  };
  const qz = {
    api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
    websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => ['Zebra ZD220'] },
    configs: { create: (p) => ({ p }) }, print: async (cfg, d) => { impressos.push(d[0].data); },
  };
  const document = { getElementById: el, querySelectorAll: () => [], createElement: (t) => new El(t) };
  const caixa = { document, fetch, EtiquetaEndereco: E, qz, localStorage: { getItem: () => null, setItem() {} }, console };
  caixa.window = caixa;
  vm.createContext(caixa);
  const html = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const mapa = blocos.filter((b) => b.includes('raiz.MapaGalpao = api')), principal = blocos.filter((b) => b.includes("const MOD = '"));
  assert.deepStrictEqual([mapa.length, principal.length], [1, 1], 'a página tem o mapa e o script principal, uma vez cada');
  vm.runInContext(mapa[0], caixa);
  vm.runInContext(principal[0], caixa);
  return { caixa, el, chamadas, desenhados, impressos, resposta };
}

const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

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
  assert.deepStrictEqual([el('btMapaImprimir').disabled, el('btMapaImprimir').textContent], [false, '🖨️ Imprimir 6']);

  /* ═══ D ═══ a faixa digitada */
  const faixa = (rua) => { el('fRua').value = rua; el('fPDe').value = '1'; el('fPAte').value = '1'; el('fNDe').value = '1'; el('fNAte').value = rua === 'C' ? '2' : '1'; el('fAptos').value = '2'; };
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

  console.log('ok — tela de endereços com resposta atrasada: mapa (Limpar/outro prédio/tamanho/erro velho), prévia mais nova vale, uma impressão por vez e imprime o que a prévia mostrou; faixa e um-endereço-só idem');
})().catch((e) => { console.error(e); process.exit(1); });
