'use strict';
/* 29/12/2026 — A ESTEIRA EM PEÇAS (Toolbox 2.1.66, auditoria do Codex A343). O ct-esteira.js tinha 4.000 linhas; a planilha, a tela do Bling, o quadro na tela, a
   sincronização de preço e o resumo foram pra arquivos próprios, com as mesmas funções. (A prova de que nada mudou foi feita no navegador: a mesma cena — ler as
   lojas, arrastar, redimensionar, baixar e subir a planilha, o robô, sincronizar, exportar, a grade e o salvar — com a de antes e a de agora deu tela, pedidos
   ao Bling e arquivos idênticos.)

   O QUE SE GARANTE DAQUI PRA FRENTE, com os arquivos de produção na ordem do manifest:
     1. nenhum arquivo da extensão acima de 3.000 linhas;
     2. as peças carregam antes da Esteira, sobem juntas, e tudo que ela pega de uma peça existe lá;
     3. o que muda durante a rodada (parar, os resultados, o quadro desenhado depois) vale o de AGORA, não o de quando a peça foi criada. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { PECAS } = require('./_esteira');
const T = path.join(__dirname, '..', 'toolbox-extensao'), ler = (f) => fs.readFileSync(path.join(T, f), 'utf8');

/* 1. o teto */
{ const js = fs.readdirSync(T).filter((f) => /\.(js|html|css)$/.test(f)); assert.ok(js.length > 40);
  assert.deepStrictEqual(js.filter((f) => ler(f).split('\n').length > 3000), [], 'arquivo da Toolbox acima de 3.000 linhas: tire um assunto pra arquivo próprio'); }

/* 2. a ordem, e o que a Esteira pega existe */
const bloco = JSON.parse(ler('manifest.json')).content_scripts.map((c) => c.js).find((l) => l.includes('ct-esteira.js'));
for (const p of PECAS) assert.ok(bloco.indexOf(p) >= 0 && bloco.indexOf(p) < bloco.indexOf('ct-esteira.js'), p + ' carrega antes da Esteira');
const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'style' ? {} : k === 'length' ? 0 : k in t ? t[k] : () => null), set: () => true });
const ouve = [], doc = { readyState: 'complete', addEventListener: (n) => ouve.push(n), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, documentElement: el(), body: el() };
const ctx = { console: { log() {}, warn() {}, error() {} }, document: doc, location: { href: 'https://www.bling.com.br/produtos.php', search: '' }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, innerWidth: 1000, innerHeight: 800,
  chrome: { runtime: { sendMessage() {}, getManifest: () => ({ version: '0' }) }, storage: { local: { get: () => Promise.resolve({}), set() {} } } }, URLSearchParams, URL, Blob: class {}, fetch: async () => { throw new Error('rede'); }, crypto: globalThis.crypto };
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of bloco) vm.runInContext(ler(f), ctx, { filename: f });
assert.deepStrictEqual(ouve.filter((n) => n === 'mousemove' || n === 'mouseup'), ['mousemove', 'mouseup'], 'o quadro escuta o mouse uma vez');
{ const ct = ler('ct-esteira.js'), FAB = { esteiraPlanilha: ctx.esteiraPlanilha, _bling: ctx.criarEsteiraBling({}), _janela: ctx.criarEsteiraJanela({}), _sincPreco: ctx.criarEsteiraSincPreco({}), _resumo: ctx.criarEsteiraResumo({}) };
  const pegos = [...ct.matchAll(/(\w+) = (esteiraPlanilha|_bling|_janela|_sincPreco|_resumo)\.(\w+)[,;]/g)]; assert.ok(pegos.length > 30, 'a cola: ' + pegos.length);
  for (const [, aqui, de, nome] of pegos) assert.ok(aqui === nome && typeof FAB[de][nome] === 'function', de + '.' + nome + ' não existe na peça');
  for (const [de, p] of Object.entries(FAB)) assert.deepStrictEqual(Object.keys(p).sort(), pegos.filter((x) => x[2] === de).map((x) => x[3]).sort(), de + ': a peça entrega só o que a Esteira usa'); }

(async () => {
  /* 3. o de agora */
  { /* a cola do ct-esteira.js, rodando: cada peça recebe a pergunta, não a resposta de quando nasceu */
    const ct = ler('ct-esteira.js'), corta = (de, ate) => { const i = ct.indexOf(de), j = ct.indexOf(ate, i); assert.ok(i > 0 && j > i, 'marcador sumiu: ' + de); return ct.slice(i, j); };
    for (const [fab, de, ate, nomes] of [['criarEsteiraBling', '  var _bling = ', '  var visivel = ', ['pararPedido', 'rodando', 'ultimoVinculoAberto', 'ultimoSalvamento']], ['criarEsteiraJanela', '  var _janela = ', '  var restaurarPosicoes = ', ['painel', 'pill']], ['criarEsteiraResumo', '  var _resumo = ', '  var resumoFinal = ', ['resultados']]]) {
      const d = new Function(fab, 'var log, atualizarPill, VERSAO, d; ' + nomes.map((n) => 'var ' + n + " = 'antes';").join('') + corta(de, ate) + nomes.map((n) => n + " = 'agora " + n + "';").join('') + 'return ' + de.trim().split(' ')[1] + ';')((x) => x);
      assert.deepStrictEqual(nomes.map((n) => d[n]()), nomes.map((n) => 'agora ' + n), fab);
    } }
  { let parar = false, rodando = true; const espera = []; const c2 = Object.assign({}, ctx, { setTimeout: (f) => { espera.push(f); return 0; } }); c2.window = c2; c2.globalThis = c2; vm.createContext(c2); vm.runInContext(ler('ct-esteira-bling.js'), c2);
    const B = c2.criarEsteiraBling({ pararPedido: () => parar, rodando: () => rodando, ultimoVinculoAberto: () => ({}), ultimoSalvamento: () => ({}) });
    let fim = null; B.esperarPor(() => null, 60000, 'x').catch((e) => { fim = e.message; }); assert.strictEqual(espera.length, 1);
    parar = true; rodando = false; espera.pop()(); await null; await null; assert.ok(fim === null && espera.length === 1, 'parar com a Esteira parada não interrompe');
    rodando = true; espera.pop()(); await new Promise((r) => setImmediate(r)); assert.strictEqual(fim, 'interrompido', 'apertou PARAR no meio da espera: para');
    const dep = (...l) => ({ options: l.map((t, i) => ({ value: String(i + 1), textContent: t })) }); assert.deepStrictEqual([B.resolverDeposito(dep('Estoque Geral', 'geral ')), B.resolverDeposito(dep('Estoque Geral', 'FULL')), B.resolverDeposito(null)], ['2', null, null]); }
  { let lista = [{ status: 'OK', marketplace: 'A', sucesso: 1, erro: 0, skusEnviados: ['X'] }]; const dito = [], pill = []; const R = ctx.criarEsteiraResumo({ log: (m) => dito.push(m), atualizarPill: (t) => pill.push(t), versao: 'v', resultados: () => lista });
    R.resumoFinal(); lista = [{ status: 'FALHA', marketplace: 'B', detalhe: 'caiu' }]; dito.length = 0; R.resumoFinal(); assert.ok(dito.some((m) => /B — falha da esteira: caiu/.test(m)) && !dito.some((m) => / A — /.test(m)), 'a rodada nova, não a primeira: ' + dito.join(' | ')); assert.ok(/tudo ok/.test(pill[0]) && /0 ok, 1 com erro/.test(pill[1])); }
  { let painel = null; const J = ctx.criarEsteiraJanela({ painel: () => painel, pill: () => null }); painel = { filhos: 0, appendChild() { this.filhos++; } }; J.criarAlcasResize(); assert.strictEqual(painel.filhos, 8, 'as alças vão pro quadro que foi desenhado depois'); }
  /* a planilha que sai abre, com o que foi posto nela */
  { const c3 = Object.assign({}, ctx, { Blob: class { constructor(p) { this.p = p; } }, TextEncoder, Uint8Array }); c3.window = c3; c3.globalThis = c3; vm.createContext(c3); vm.runInContext(ler('ct-esteira-planilha.js'), c3); const P = c3.esteiraPlanilha;
    const b = P.zipSemCompressao([{ nome: 'a/x.xml', texto: '<a>é</a>' }, { nome: 'b.txt', texto: 'oi' }]), partes = b && b.p ? b.p : [b], z = new (require('adm-zip'))(Buffer.concat(partes.map((x) => Buffer.from(x))));
    assert.deepStrictEqual(z.getEntries().map((e) => [e.entryName, e.getData().toString('utf8')]), [['a/x.xml', '<a>é</a>'], ['b.txt', 'oi']]);
    assert.deepStrictEqual([P.precoNum('1.099,90'), P.precoNum(''), P.precoNum('0'), P.colLetra(0), P.colLetra(27), P.xmlEsc('a<b&"c"')], [1099.9, null, P.precoNum('0'), 'A', 'AB', P.xmlEsc('a<b&"c"')]); assert.ok(!/[<]|&(?!amp;|lt;|gt;|quot;)/.test(P.xmlEsc('a<b&"c"'))); }
  console.log('ok — a Esteira em peças: todas carregam antes dela e entregam o que ela pega; parar, resultados e quadro valem o de agora; nenhum arquivo da Toolbox acima de 3.000 linhas.');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
