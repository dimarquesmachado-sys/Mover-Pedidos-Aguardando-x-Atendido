'use strict';
/* A FOTO DO PRODUTO CONTADO, DO ÍNDICE DO CATÁLOGO (02/12/2026 — lib/checkout/galpao-foto-indice.js).
   O dono: "cadê a foto do produto?" e "a foto pode buscar uma vez e guarda, muitas têm link URL, dá pra salvar o link
   também". O índice do catálogo de cada empresa já guarda o link; o Mapeamento passa a usar — sem chamar o Bling.
   A. a peça: SKU → link (maiúscula/minúscula, só http(s), até 500 letras, o 1º que aparecer), o mapa vale 5 minutos,
      índice ruim não derruba nada
   B. as rotas (/localizacao-tudo e /localizacao-ver): (07/12) a foto do índice vem primeiro — ele é atualizado toda madrugada
      com a do Bling (lib/checkout/fotos-catalogo) —; a guardada na contagem vale pra quem não está nele; sem índice, nada
      muda; NENHUMA chamada ao Bling por causa da foto; cada empresa o índice dela
   C. a ligação: rotas-operacao entrega o leitor do índice da empresa pra rota do galpão */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
/* o cadastro de endereços do teste fica numa pasta dele (a env é lida na hora de cada leitura) */
const TMP_CAD = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-foto-cad-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(TMP_CAD, 'cad.json');
const F = require('../lib/checkout/galpao-foto-indice');
const R = require('../lib/checkout/rotas-galpao-local');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');

(async () => {
  /* ── A ── */
  assert.throws(() => F.criar({}), /falta lerIndice/);
  assert.deepStrictEqual([F.linkBom(' https://x.com/a.jpg '), F.linkBom('http://x/a b.jpg'), F.linkBom('javascript:alert(1)'), F.linkBom('//x/a.jpg'), F.linkBom(null), F.linkBom(7), F.linkBom('https://x/' + 'a'.repeat(490)), F.linkBom('https://x/' + 'a'.repeat(491))],
    ['https://x.com/a.jpg', '', '', '', '', '', 'https://x/' + 'a'.repeat(490), ''], 'só link http(s), sem espaço, de até 500 letras');
  { let leituras = 0, t = 1000, idx = {
      '7891000000011': { sku: 'pm-1', nome: 'Perna', img: 'https://fotos/pm1.jpg', ean: '7891000000011' },
      '7891000000028': { sku: 'PM-1', img: 'https://fotos/outra.jpg' },                 /* o mesmo produto por outro EAN: vale o 1º */
      'sku:SEM-EAN': { sku: 'SEM-EAN', img: 'http://fotos/sem.png' },
      'sku:RUIM': { sku: 'RUIM', img: 'javascript:alert(1)' }, 'sku:VAZIA': { sku: 'VAZIA', img: '' }, 'x': null, 'y': 'texto', 'z': { img: 'https://fotos/sem-sku.jpg' } };
    const f = F.criar({ lerIndice: () => { leituras++; return idx; }, agora: () => t });
    assert.strictEqual(leituras, 0, 'criar não lê o índice (só na 1ª pergunta)');
    assert.deepStrictEqual([f.fotoDe('PM-1'), f.fotoDe(' pm-1 '), f.fotoDe('sem-ean'), f.fotoDe('RUIM'), f.fotoDe('VAZIA'), f.fotoDe('NAO-TEM'), f.fotoDe(''), f.fotoDe(null), f.fotoDe('__proto__'), f.fotoDe('constructor')],
      ['https://fotos/pm1.jpg', 'https://fotos/pm1.jpg', 'http://fotos/sem.png', null, null, null, null, null, null, null]);
    assert.strictEqual(leituras, 1, 'o índice é lido UMA vez pra todas as perguntas');
    idx = { 'sku:NOVO': { sku: 'NOVO', img: 'https://fotos/novo.jpg' } };
    t += 5 * 60 * 1000 - 1; assert.deepStrictEqual([f.fotoDe('NOVO'), f.fotoDe('PM-1'), leituras], [null, 'https://fotos/pm1.jpg', 1], 'dentro dos 5 minutos vale o mapa montado');
    t += 1; assert.deepStrictEqual([f.fotoDe('NOVO'), f.fotoDe('PM-1'), leituras], ['https://fotos/novo.jpg', null, 2], 'passados 5 minutos, relê');
    t -= 10; assert.deepStrictEqual([f.fotoDe('NOVO'), leituras], ['https://fotos/novo.jpg', 3], 'relógio que voltou: relê em vez de ficar preso');
    /* índice ilegível, vazio ou que estoura: sem foto, sem erro */
    for (const ruim of [() => null, () => 'x', () => [], () => { throw new Error('disco'); }]) assert.strictEqual(F.criar({ lerIndice: ruim }).fotoDe('PM-1'), null);
    const curto = F.criar({ lerIndice: () => { leituras++; return idx; }, agora: () => t, validadeMs: 10 });
    curto.fotoDe('NOVO'); t += 10; curto.fotoDe('NOVO'); assert.strictEqual(leituras, 5, 'a validade pode ser outra'); }

  /* ── B ── */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-foto-indice-'));
  try {
    const mundo = (pasta, lerIndiceEan) => {
      const cache = path.join(tmp, pasta); fs.mkdirSync(cache, { recursive: true });
      const chamadas = [];
      const ctx = { prefixo: '/' + pasta, marca: require(path.join(raiz, pasta, 'painel-marca.js')), CACHE_DIR: cache,
        readJson: (a, padrao) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return padrao; } },
        MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
        readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'joao' } : null), json: (res, st, obj) => { res.st = st; res.o = obj; },
        blingGet: async (p) => { chamadas.push(p); return { ok: true, data: { data: [] } }; }, produtoDetalhe: async (id) => { chamadas.push('produto ' + id); return null; },
        sleep: async () => {}, PAUSA_MS: 0, sitAguardando: null };
      if (lerIndiceEan !== undefined) ctx.lerIndiceEan = lerIndiceEan;
      const h = R.criar(ctx);
      return { chamadas, cache, chama: async (caminho) => { const res = {}; await h({ headers: { cookie: 'ok' } }, res, new URL('http://x' + caminho), 'GET'); return res; } };
    };
    const semear = (pasta) => { const dir = path.join(tmp, pasta); fs.mkdirSync(dir, { recursive: true });
      assert.ok(G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 1 }).enderecos, 'x').ok);
      const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
      for (const [sku, produto] of [['COM-FOTO', { nome: 'Tem foto', img: 'https://guardada/com.jpg' }], ['SEM-FOTO', { nome: 'Sem foto' }], ['pm-1', { nome: 'Minúscula' }], ['FORA-DO-INDICE', {}]]) {
        const r = e.definir({ endereco: 'A-01-01-01', sku, qtd: 2, produto, quem: 'joao' }); assert.ok(r.ok, JSON.stringify(r)); } };
    const INDICE = { 1: { sku: 'COM-FOTO', img: 'https://indice/com.jpg' }, 2: { sku: 'SEM-FOTO', img: 'https://indice/sem.jpg' }, 'sku:PM-1': { sku: 'PM-1', img: 'https://indice/pm1.jpg' } };
    const P = 'girassol-backup-offline'; semear(P);
    const porSku = (lista) => Object.fromEntries(lista.map((x) => [x.sku, x.img === undefined ? '(sem campo)' : x.img]));
    /* com o índice: (07/12) a do índice ganha da guardada na contagem (a foto do dia em que contaram); fora do índice, a guardada */
    { let leituras = 0; const M = mundo(P, () => { leituras++; return INDICE; });
      const tudo = await M.chama('/' + P + '/localizacao-tudo'), ver = await M.chama('/' + P + '/localizacao-ver?codigo=A-01-01-01');
      assert.deepStrictEqual([tudo.st, ver.st], [200, 200]);
      assert.deepStrictEqual(porSku(tudo.o.produtos), { 'COM-FOTO': 'https://indice/com.jpg', 'SEM-FOTO': 'https://indice/sem.jpg', 'pm-1': 'https://indice/pm1.jpg', 'FORA-DO-INDICE': null });
      const v = porSku(ver.o.itens);
      assert.deepStrictEqual([v['COM-FOTO'], v['SEM-FOTO'], v['pm-1'], v['FORA-DO-INDICE'] || null], ['https://indice/com.jpg', 'https://indice/sem.jpg', 'https://indice/pm1.jpg', null]);
      /* (07/12) e na ⏳ Caixa master pendente (o contado sem a resposta da 📦 — todos aqui) */
      const pend = await M.chama('/' + P + '/localizacao-caixa-pendentes');
      assert.deepStrictEqual([pend.st, porSku(pend.o.itens)], [200, { 'COM-FOTO': 'https://indice/com.jpg', 'SEM-FOTO': 'https://indice/sem.jpg', 'pm-1': 'https://indice/pm1.jpg', 'FORA-DO-INDICE': null }]);
      assert.deepStrictEqual([...new Set(tudo.o.produtos.map((p) => Object.keys(p).join(',')))], ['sku,nome,ean,img,total,locais,kg,m3'], 'o formato da resposta não muda (12/12: e o peso e o volume de uma peça — o custo, só pro admin)');
      assert.strictEqual(leituras, 1, 'duas telas, UMA leitura do índice');
      assert.deepStrictEqual(M.chamadas.filter((c) => /produto/.test(c)), [], 'nenhuma chamada ao Bling por causa da foto: ' + JSON.stringify(M.chamadas));
      /* o que está guardado na contagem não é mexido (a foto do índice é só de leitura) */
      const guardado = GE.criar({ arquivo: path.join(M.cache, 'galpao-estoque.json') }).doEndereco('A-01-01-01').itens;
      assert.ok(!guardado.find((x) => x.sku === 'SEM-FOTO').img && guardado.find((x) => x.sku === 'COM-FOTO').img === 'https://guardada/com.jpg'); }
    /* sem o leitor do índice (ligação antiga), com índice vazio ou com leitura que estoura: tudo como antes, a tela abre */
    for (const leitor of [undefined, null, () => ({}), () => { throw new Error('disco fora'); }]) {
      const M = mundo(P, leitor), tudo = await M.chama('/' + P + '/localizacao-tudo'), ver = await M.chama('/' + P + '/localizacao-ver?codigo=A-01-01-01');
      assert.deepStrictEqual([tudo.st, ver.st, porSku(tudo.o.produtos)], [200, 200, { 'COM-FOTO': 'https://guardada/com.jpg', 'SEM-FOTO': null, 'pm-1': null, 'FORA-DO-INDICE': null }], String(leitor));
      assert.ok(!ver.o.itens.find((x) => x.sku === 'SEM-FOTO').img && ver.o.itens.find((x) => x.sku === 'COM-FOTO').img === 'https://guardada/com.jpg');
      const pend = await M.chama('/' + P + '/localizacao-caixa-pendentes');
      assert.deepStrictEqual(porSku(pend.o.itens), { 'COM-FOTO': 'https://guardada/com.jpg', 'SEM-FOTO': null, 'pm-1': null, 'FORA-DO-INDICE': null }, 'sem índice: a guardada');
    }
    /* cada empresa o índice DELA (multiloja): a GOOD com outro índice vê outra foto */
    { const Pg = 'good-checkout-offline'; semear(Pg);
      const tudo = await mundo(Pg, () => ({ 9: { sku: 'SEM-FOTO', img: 'https://indice-good/sem.jpg' } })).chama('/' + Pg + '/localizacao-tudo');
      assert.deepStrictEqual(porSku(tudo.o.produtos), { 'COM-FOTO': 'https://guardada/com.jpg', 'SEM-FOTO': 'https://indice-good/sem.jpg', 'pm-1': null, 'FORA-DO-INDICE': null }); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(TMP_CAD, { recursive: true, force: true }); }

  /* ── C ── a ligação: a rota do galpão recebe o leitor do índice da empresa */
  { const op = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
    const liga = op.slice(op.indexOf("require('./rotas-galpao-local').criar({"), op.indexOf('/* 30/11 — APROVAR A CONTAGEM'));
    assert.ok(/\n    lerIndiceEan,\n    souAdmin: _leitura\.souAdmin,\n  \}\);/.test(liga), 'rotas-operacao entrega o lerIndiceEan pra rota do galpão');
    const rota = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-galpao-local.js'), 'utf8');
    assert.ok(!/blingGet|produtoDetalhe|fetch\(/.test(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'galpao-foto-indice.js'), 'utf8').replace(/\/\*[^]*?\*\//g, '')), 'a peça da foto não fala com o Bling');
    assert.ok(rota.includes("require('./galpao-foto-indice').criar({ lerIndice: ctx.lerIndiceEan, agora })")); }

  console.log('✓ teste-galpao-foto-indice: a foto do produto contado vem do índice do catálogo, sem Bling');
})().catch((e) => { console.error(e); process.exit(1); });
