'use strict';
/* 28/12/2026 — Toolbox 2.1.57: O MAGALU DA ESTEIRA COM OS 50% DE DESCONTO NO FRETE (o dono: "faz considerar o desconto de 50% na nossa esteira!").
   O desconto é de quem passa de 97% no despacho no prazo. A conta principal conta com ele; enquanto a loja não o tem, o lucro com o frete cheio vem junto,
   na célula, nas margens abertas e no aviso do "Preço pelo lucro". O caminho inteiro: a conta, a rota nas três empresas, o fundo da extensão e a tela. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const G = require('../lib/magalu-margem'), MARGEM = require('../lib/margem-do-produto'), ROTA = require('../lib/checkout/rotas-margem-produto');
const T = path.join(__dirname, '..', 'toolbox-extensao'), BG = require(path.join(T, 'bg-margem.js')), CT = require(path.join(T, 'ct-esteira-margem.js')), K = require(path.join(T, 'ct-esteira-calc.js')), X = require(path.join(T, 'ct-esteira-preco.js'));
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const HOJE = '2026-12-28', AL = { valor: 10, fonte: 'painel' }, NIVEL = (valor, mes) => ({ contrato: 14.8, nivel: { valor, mes: mes || '2026-12' } });
/* um kit de R$ 63,30 e 800 g: na tabela oficial, R$ 40,90 de frete; com os 50%, R$ 20,45 */
const BASE = { preco: 140, custo: 63.3, pesoG: 800, cm3: 1000, aliquota: AL, dia: HOJE };
const M = (o, loja) => G.margemNoMagalu(Object.assign({}, BASE, { com50: true, loja: loja === undefined ? NIVEL('sem') : loja }, o));

(async () => {
  /* ═══ 1 — a conta, fechada à mão: 140 − 63,30 − (20,72 + 5) − 14 − o frete ═══ */
  let r = M();
  assert.deepStrictEqual([r.mc, r.mc_pct, r.componentes.frete, r.frete_texto], [16.53, 11.81, 20.45, 'com 50% de desconto']);
  assert.deepStrictEqual(r.sem50, { mc: -3.92, mc_pct: -2.8, frete: 40.9, nivel: 'sem', sabido: true, aproximado: 'tarifa de R$ 5,00 por item (é R$ 5,00 ou R$ 5,50, pela categoria no Magalu)' });
  assert.match(r.aproximado, /^tarifa .*; frete contando com os 50% de desconto, que a loja não tem no nível de 12\/2026$/); assert.match(r.avisos[0], /com 50% de desconto$/);
  /* sem pedir, a conta é a de sempre: quem não é a Esteira nova não muda */
  for (const com50 of [undefined, false, 'true', 1]) { const y = M({ com50 }); assert.deepStrictEqual([y.mc, y.componentes.frete, y.sem50, y.frete_texto], [-3.92, 40.9, undefined, undefined], String(com50)); }
  /* a loja que TEM o desconto: uma conta só, sem linha de baixo */
  r = M({}, NIVEL('50')); assert.deepStrictEqual([r.mc, r.sem50, r.frete_texto, /contando com/.test(r.aproximado)], [16.53, undefined, undefined, false]);
  /* o nível desconhecido, ou de outro mês: diz, e não afirma que a loja paga assim hoje */
  r = M({}, { contrato: 14.8 }); assert.deepStrictEqual([r.mc, r.sem50.mc, r.sem50.sabido], [16.53, -3.92, false]); assert.match(r.aproximado, /sem saber se a loja os tem$/); assert.match(r.sem50.aproximado, /não sei o nível de Despacho no Prazo da loja$/);
  r = M({ cm3: null }, NIVEL('sem', '2026-11')); assert.strictEqual(r.sem50.sabido, false); assert.match(r.aproximado, /que a loja não tem no nível de 11\/2026; frete só pelo peso/); assert.match(r.sem50.aproximado, /; frete sem desconto, o nível de 11\/2026; frete só pelo peso/);
  r = M({}, NIVEL('25')); assert.deepStrictEqual([r.mc, r.sem50.frete, r.sem50.mc, r.sem50.nivel], [16.53, 30.68, 6.3, '25'], 'o nível de 25%: a de baixo é o que a loja paga');
  const com25 = r;
  /* abaixo de R$ 79 o Magalu cobra 4%, com ou sem desconto: nada muda */
  r = M({ preco: 78.9, custo: 20 }); assert.deepStrictEqual([r.componentes.frete, r.sem50, r.frete_texto, /50%/.test(r.aproximado)], [3.16, undefined, undefined, false]);
  /* o motoboy não paga esse frete: a conta do Flex é a mesma */
  assert.deepStrictEqual(M({ motoboy: 12 }).flex, M({ motoboy: 12, com50: false }).flex);
  assert.strictEqual(M({ custo: null }).ok, false);

  /* ═══ 2 — a rota, nas três empresas ═══ */
  const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste'; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu50-'));
  fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 10 } }));
  fs.writeFileSync(path.join(dir, '_magalu-apuracao.json'), JSON.stringify({ '2026-12': { apurada_em: '2026-11-21', desconto: 'sem', pct: 88 } }));
  const readJson = (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return p; } };
  let respostas = {};
  for (const [emp, pre] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['amb', '/amb-checkout-offline']]) {
    const rota = ROTA.criar({ EMPRESA: emp, PREFIXO: pre, agora: () => Date.parse('2026-12-28T15:00:00Z'), json: (res, st, c) => { res.st = st; res.c = c; }, lerChaveAdmin: (q) => q.headers['x-admin-key'], validarSessao: () => null, deps: () => ({ CACHE_DIR: dir, readJson, custoVigenteEm: () => 63.3, cofreMagalu: { registros: () => [] } }) });
    const pede = async (url) => { const u = new URL(url), res = {}; await rota({ headers: { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, 'GET', u); assert.strictEqual(res.st, 200, url); return res.c; };
    const cad = { peso_g: 800, cm3: 1000 }, urlM = BG.tbMargemUrl('https://x.y', pre.slice(1), 'KIT', { magalu: 140 }, '', cad), urlP = BG.tbPrecoUrl('https://x.y', pre.slice(1), { sku: 'KIT', alvo: 5, canais: ['shopee', 'magalu'], cadastro: cad });
    /* o endereço que a extensão monta pede os 50%, e só quando o Magalu está na conta */
    assert.ok(/[?&]magalu=140&magalu50=1(&|$)/.test(urlM) && /&canais=shopee,magalu&magalu50=1(&|$)/.test(urlP), urlM + ' ' + urlP);
    assert.ok(!/magalu50/.test(BG.tbMargemUrl('https://x.y', 'abc', 'K', { shopee: 9 }) + BG.tbPrecoUrl('https://x.y', 'abc', { sku: 'K', alvo: 5, canais: ['shopee'] }) + BG.tbCustoUrl('https://x.y', 'abc', { sku: 'K' })));
    const m = await pede(urlM), c = m.canais.magalu; assert.deepStrictEqual([m.empresa, c.mc, c.sem50.mc, c.sem50.sabido], [emp, 16.53, -3.92, true]);
    assert.strictEqual((await pede(urlM.replace('&magalu50=1', ''))).canais.magalu.mc, -3.92, 'a extensão antiga segue vendo o que a loja paga');
    /* o preço que dá 5%: 126,90 com metade do frete (e aí o frete cheio dá prejuízo); 156 e pouco com ele cheio */
    const p = await pede(urlP); assert.deepStrictEqual([p.canais.magalu.preco_por, p.canais.magalu.sem50, p.canais.shopee.sem50], [126.9, { mc: -13.77, mc_pct: -10.85, sabido: true }, undefined]);
    const q = (await pede(urlP.replace('&magalu50=1', ''))).canais.magalu; assert.deepStrictEqual([q.preco_por, 'sem50' in q], [155.9, false]);
    respostas = { m, p };
  }
  fs.rmSync(dir, { recursive: true, force: true }); if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes;
  /* direto na calculadora: só `true` liga */
  { const calc = MARGEM.criar({}), e = Object.assign({ sku: 'K', precos: { magalu: 140 }, lojaMagalu: NIVEL('sem') }, BASE); delete e.preco;
    assert.deepStrictEqual([(await calc.doProduto(Object.assign({ magaluCom50: true }, e))).canais.magalu.mc, (await calc.doProduto(e)).canais.magalu.mc], [16.53, -3.92]); }

  /* ═══ 3 — a célula: frete pela metade em cima, o cheio embaixo, o Flex por último ═══ */
  const canal = (o) => ({ ok: true, dados: { canais: { magalu: Object.assign({}, respostas.m.canais.magalu, { flex: undefined }, o) } } });
  const FX = { ok: true, mc: [24.98], mc_pct: [17.84], tarifa: 25.72, frete: [12], imposto: [14], motoboy: 12, explica: 'motoboy R$ 12,00' };
  const doc = { createElement: () => no() }, no = () => { const f = [], o = { f, title: '', className: '', ownerDocument: doc, get firstChild() { return f[0] || null; }, get textContent() { return f.map((z) => (typeof z === 'string' ? z : z.textContent)).join(''); }, set textContent(v) { f.length = 0; if (v !== '') f.push(String(v)); }, insertBefore: (n, a) => { f.splice(a == null ? f.length : f.indexOf(a), 0, n); }, appendChild: (n) => { f.push(n); } }; return o; };
  const mostra = (o) => { const el = no(), t = CT.esteiraTextoDaMargem('magalu', canal(o)); CT.esteiraEscreverMargem(el, t, 'g-marg g-mc'); return { t, el, linhas: el.f.filter((z) => /g-mc-flex/.test(z.className)).map((z) => [z.f[0].textContent, z.className, z.textContent]) }; };
  let c = mostra(); assert.deepStrictEqual([c.el.f[0].textContent, c.t.texto, c.t.classe], ['FRETE \u221250%', '\u2248R$ 16,53 \u00b7 11,8%', 'mc-ok']);
  assert.deepStrictEqual(c.linhas, [['FRETE CHEIO', 'g-mc-flex mc-neg', 'FRETE CHEIO\u2248\u2212R$ 3,92 \u00b7 -2,8%']], 'o frete cheio aparece com a cor dele');
  assert.ok(/Com o FRETE CHEIO \(R\$ 40,90, o que a loja paga hoje\): −R\$ 3,92 \(-2,8%\)/.test(c.t.titulo) && /acima de 97%/.test(c.t.titulo));
  c = mostra({ flex: FX }); assert.deepStrictEqual(c.linhas.map((z) => z[0]), ['FRETE CHEIO', 'FLEX']);
  c = mostra({ sem50: undefined, flex: FX }); assert.deepStrictEqual([c.el.f[0].textContent, c.linhas.map((z) => z[0])], ['MKTP', ['FLEX']], 'a loja que tem o desconto: a célula de sempre');
  c = mostra({ sem50: undefined }); assert.deepStrictEqual([c.el.f.length, c.linhas], [1, []]);
  c = mostra({ sem50: { mc: 5, mc_pct: 3.6, frete: 40.9, sabido: false } }); assert.deepStrictEqual([c.linhas[0][2], /paga hoje/.test(c.t.titulo)], ['FRETE CHEIOR$ 5,00 \u00b7 3,6%', false], 'sem saber o nível, não diz que é o que ela paga');
  /* o nível de 25%, se o Magalu disser: com o nome dele, nunca "cheio" */
  c = mostra(Object.assign({}, com25, { flex: undefined })); assert.deepStrictEqual([c.linhas[0][0], c.linhas[0][2], /Com o FRETE \u221225% \(R\$ 30,68, o que a loja paga hoje\): R\$ 6,30/.test(c.t.titulo), /CHEIO/.test(c.el.textContent + c.t.titulo)], ['FRETE \u221225%', 'FRETE \u221225%\u2248R$ 6,30 \u00b7 4,5%', true, false]);
  assert.ok(/FRETE \u221250%<\/b>/.test(CT.ESTEIRA_MARGEM_LEGENDA) && /FRETE CHEIO<\/b>/.test(CT.ESTEIRA_MARGEM_LEGENDA));

  /* ═══ 4 — as margens abertas ═══ */
  const L = (o) => K.esteiraLinhasDaCalc(canal(o).dados), l = L({ flex: FX }); assert.deepStrictEqual(l.map((z) => [z.nome, z.flex, z.preco, z.taxas, z.frete, z.imposto, z.custo, z.sobra, z.pct]), [
    ['Magalu', undefined, 140, 25.72, 20.45, 14, 63.3, 16.53, 11.81], ['Magalu \u00b7 CHEIO', 'CHEIO', 140, 25.72, 40.9, 14, 63.3, -3.92, -2.8], ['Magalu \u00b7 FLEX', 'FLEX', 140, 25.72, [12], [14], 63.3, [24.98], [17.84]]]);
  const tr = K.esteiraTabelaDaCalc(l).split('<tr').slice(2); assert.ok(/com 50% de desconto<\/small>/.test(tr[0]) && /↳ frete cheio[\s\S]*sem os 50% de desconto no frete[\s\S]*R\$ 40,90[\s\S]*class="neg"><b>−R\$ 3,92/.test(tr[1]) && /↳ no FLEX[\s\S]*o nosso motoboy entrega/.test(tr[2]), tr.join('\n'));
  { const v = K.esteiraLinhasDaCalc(canal(Object.assign({}, com25, { flex: undefined })).dados), h = K.esteiraTabelaDaCalc(v); assert.deepStrictEqual(v.map((q) => [q.nome, q.frete, q.sobra]), [['Magalu', 20.45, 16.53], ['Magalu \u00b7 COM25', 30.68, 6.3]]); assert.ok(/↳ frete −25%[\s\S]*o desconto do nível da loja, sem os 50%/.test(h) && !/frete cheio/.test(h)); }
  assert.deepStrictEqual(L({ sem50: undefined }).map((z) => z.nome), ['Magalu']); assert.deepStrictEqual(K.esteiraLinhasDaCalc({ canais: { magalu: { ok: false, falta: ['custo'], sem50: { mc: 1 } } } }).map((z) => z.nome), ['Magalu'], 'sem a conta, sem a de baixo');
  assert.ok(/↳ no FULL[\s\S]*a Amazon guarda/.test(K.esteiraTabelaDaCalc(K.esteiraLinhasDaCalc({ canais: { amazon: Object.assign({}, respostas.m.canais.magalu, { sem50: undefined, flex: undefined, full: FX }) } }))));
  assert.ok(/↳ frete cheio/.test(K.esteiraTabelaComparada(L(), L(), 'a', 'b')) && !/undefined|NaN/.test(K.esteiraTabelaComparada(L(), L({ sem50: undefined }), 'a', 'b')));

  /* ═══ 5 — o "Preço pelo lucro" diz com o que contou ═══ */
  const lin = (sku) => ({ sku, nome: 'N', p: { Magalu: { vinc: true } } });
  const preenche = async (lista) => { const linhas = lista.map((_, i) => lin('S' + i)); const x = await X.esteiraPreencherPeloLucro({ alvo: 5, em: 'pct', linhas, lojas: ['Magalu'], canalDe: CT.esteiraCanalDoMarketplace, comML: false, vale: () => true, andou: () => {}, pedir: async (row) => ({ ok: true, dados: { canais: { magalu: lista[Number(row.sku.slice(1))] } } }) }); return { x, linhas, texto: X.esteiraResumoDoLucro(x, 5, 'pct') }; };
  const doServidor = respostas.p.canais.magalu, bom = Object.assign({}, doServidor, { sem50: { mc: 0, mc_pct: 0, sabido: true } }), tem = Object.assign({}, doServidor); delete tem.sem50;
  let z = await preenche([doServidor, bom, tem]); assert.deepStrictEqual([z.linhas[0].p.Magalu.promo, z.x.magalu50], [126.9, { prejuizo: 1, sabido: true }]);
  assert.match(z.texto, /^3 preço\(s\).* No Magalu contei com os 50% de desconto no frete, que a loja não tem hoje: sem esse desconto o lucro é menor, e em 1 produto\(s\) vira prejuízo\.$/);
  z = await preenche([bom, Object.assign({}, bom, { sem50: { mc: 1, mc_pct: 1, sabido: false } })]); assert.match(z.texto, /no frete; não sei se a loja tem hoje: sem esse desconto o lucro é menor\.$/);
  z = await preenche([tem]); assert.ok(!('magalu50' in z.x) && !/50%/.test(z.texto), 'a loja que tem o desconto: nada a dizer');
  z = await preenche([{ ok: false, falta: ['custo'], sem50: { mc: -1 } }]); assert.ok(!('magalu50' in z.x));

  _fim = true;
  console.log('ok — Toolbox 2.1.57: o Magalu da Esteira conta com os 50% de desconto no frete e, enquanto a loja não o tem, mostra junto o lucro com o frete cheio; a extensão antiga e o resto do sistema não mudam');
})().catch((e) => { console.error(e); process.exit(1); });
