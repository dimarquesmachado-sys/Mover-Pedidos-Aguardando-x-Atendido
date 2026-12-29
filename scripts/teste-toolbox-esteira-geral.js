'use strict';
/* TOOLBOX 2.1.54 — TODAS AS LINHAS DE UMA VEZ NA GRADE (o dono, 28/12/2026: "um ATIVAR GERAL, mas pra todos SKUs … e faz 1 possibilidade de eu
   selecionar 1 dos marketplaces e selecionar tudo q eu preenchi já. senão eu tenho q ir linha por linha, clicando IGUALAR TODOS").
   Código de PRODUÇÃO: toolbox-extensao/ct-esteira-geral.js (roda aqui) e a cola do ct-esteira.js (as funções são tiradas do arquivo e executadas
   com uma grade de mentira). A tela inteira foi rodada no Chromium — o roteiro está no PR. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const PML = require(path.join(T, 'ct-esteira-ml-preco.js')), G = Object.assign({ esteiraPorPrecoML: PML.esteiraPorPrecoML, esteiraTrocasNoML: PML.esteiraTrocasNoML }, require(path.join(T, 'ct-esteira-geral.js'))), P = require(path.join(T, 'ct-esteira-preco.js'));
const src = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8');
const LOJAS = ['SHOPEE', 'TIKTOK', 'MAGALU'];
const copia = (x) => JSON.parse(JSON.stringify(x));
const amb = (geral) => ({ geral, temCategoria: (mk, nome) => nome === 'Ganchos' && mk !== 'MAGALU', catML: (mk, nome) => 'cod-' + mk + '-' + nome });
/* o que o dono fez: a coluna da Shopee preenchida, um preço por linha, as outras vazias */
const grade = () => [
  { sku: 'K50G', p: { SHOPEE: { vinc: false, ativar: true, preco: 99.9, promo: 76.9, cat: 'Ganchos' }, TIKTOK: { vinc: false, ativar: true, preco: null, promo: null, cat: '' }, MAGALU: { vinc: false } } },
  { sku: 'K40G', p: { SHOPEE: { vinc: true, preco: 89.9, promo: 68.9, cat: 'Ganchos' }, TIKTOK: { vinc: true, preco: 80, promo: 70, cat: 'Parafusos' }, MAGALU: { vinc: true, preco: 89.9, promo: 68.9, cat: '' } } },
  { sku: 'K30G', p: { SHOPEE: { vinc: false }, TIKTOK: { vinc: true, preco: 50, promo: null, cat: '' }, MAGALU: { vinc: false } } },
];

/* ═══ 1. onde vale: os marcados; sem nenhum marcado, todas as linhas ═══ */
{ const g = grade();
  assert.deepStrictEqual([G.esteiraLinhasDoGeral(g, {}).linhas.length, G.esteiraLinhasDoGeral(g, {}).marcadas], [3, false]);
  const r = G.esteiraLinhasDoGeral(g, { 1: true }); assert.deepStrictEqual([r.linhas.map((x) => x.sku), r.marcadas], [['K40G'], true]);
  assert.strictEqual(G.esteiraLinhasDoGeral(g, { 0: false }).linhas.length, 3, 'desmarcado não conta'); }

/* ═══ 2. ativar geral: só o que falta, só nas lojas escolhidas; e tirar as vazias desfaz ═══ */
{ const g = grade();
  assert.deepStrictEqual(G.esteiraContarGeral(g, LOJAS), { faltam: 3, vazias: 1 });
  assert.deepStrictEqual(G.esteiraContarGeral(g, ['TIKTOK']), { faltam: 0, vazias: 1 });
  const antes = copia(g[1]);
  assert.deepStrictEqual(G.esteiraAtivarGeral(g, LOJAS), { skus: 2, lojas: 3 });
  assert.deepStrictEqual(g[1], antes, 'linha que já tem vínculo em tudo não muda');
  assert.ok(g[0].p.MAGALU.ativar && g[2].p.SHOPEE.ativar && g[2].p.MAGALU.ativar && !g[2].p.TIKTOK.ativar, 'vínculo que existe não vira "novo"');
  assert.deepStrictEqual(G.esteiraContarGeral(g, LOJAS), { faltam: 0, vazias: 4 });
  assert.strictEqual(G.esteiraTirarVazias(g, LOJAS), 4);
  assert.strictEqual(g[0].p.SHOPEE.ativar, true, 'loja nova com preço digitado fica'); assert.strictEqual(g[2].p.TIKTOK.vinc, true);
  const so = { sku: 'X', p: { SHOPEE: { vinc: false, ativar: true, preco: null, promo: 10 } } };
  assert.strictEqual(G.esteiraTirarVazias([so], LOJAS), 0, 'com o POR digitado não está vazia'); so.p.SHOPEE = { vinc: false, ativar: true, preco: 10, promo: null }; assert.strictEqual(G.esteiraTirarVazias([so], LOJAS), 0, 'nem com o DE');
  const sem = { sku: 'Y', p: {} }; assert.deepStrictEqual(G.esteiraAtivarGeral([sem], ['SHOPEE']), { skus: 1, lojas: 1 }); assert.deepStrictEqual(sem.p.SHOPEE, { vinc: false, ativar: true }); }

/* ═══ 3. a base de cada linha: o preço DELA na loja escolhida ═══ */
{ const g = grade(), b = (row, o) => G.esteiraBaseDaLinha(row, o, P.esteiraPrecoDe);
  assert.deepStrictEqual(b(g[0], 'SHOPEE'), { mk: 'SHOPEE', preco: 99.9, promo: 76.9, cat: 'Ganchos' });
  assert.deepStrictEqual(b(g[1], 'SHOPEE').preco, 89.9);
  assert.strictEqual(b(g[2], 'SHOPEE').motivo, 'loja não ativada'); assert.strictEqual(b(g[0], 'TIKTOK').motivo, 'sem preço');
  assert.strictEqual(b(g[2], 'TIKTOK').promo, null);
  assert.strictEqual(b({ p: { A: { vinc: true, preco: null, promo: 10 } } }, 'A').motivo, 'falta o DE');
  assert.strictEqual(b({ p: { A: { vinc: true, preco: 10, promo: 12 } } }, 'A').motivo, 'o POR está maior que o DE');
  /* o Mercado Livre: um preço só, que é o POR; o DE sai da regra da grade */
  const ml = { sku: 'K', p: {}, ml: { precoC: 49.9, precoP: 59.9 } };
  assert.deepStrictEqual(b(ml, 'ml_c'), { mk: 'ml_c', preco: P.esteiraPrecoDe(49.9), promo: 49.9, cat: '' }); assert.strictEqual(b(ml, 'ml_p').promo, 59.9);
  assert.strictEqual(b({ p: {}, ml: null }, 'ml_c').motivo, 'sem preço'); assert.strictEqual(b({ p: {}, ml: { precoC: null } }, 'ml_c').motivo, 'sem preço'); }

/* ═══ 4. copiar numa linha ═══ */
{ const g = grade(), base = G.esteiraBaseDaLinha(g[1], 'SHOPEE', P.esteiraPrecoDe);
  G.esteiraCopiarNaLinha(g[1], base, LOJAS, amb(true));
  assert.deepStrictEqual([g[1].p.TIKTOK.preco, g[1].p.TIKTOK.promo, g[1].p.TIKTOK.alterado, g[1].p.TIKTOK.cat], [89.9, 68.9, true, 'Parafusos'], 'no geral, a categoria preenchida fica');
  assert.deepStrictEqual([!!g[1].p.MAGALU.alterado, !!g[1].p.SHOPEE.alterado], [false, false], 'quem já tem o mesmo preço não é regravado');
  assert.strictEqual(g[1].p.MAGALU.cat, '', 'categoria que não existe naquela loja não é inventada');
  /* a loja não ativada não recebe, e a nova recebe preço e categoria */
  G.esteiraCopiarNaLinha(g[0], G.esteiraBaseDaLinha(g[0], 'SHOPEE', P.esteiraPrecoDe), LOJAS, amb(true));
  assert.deepStrictEqual(g[0].p.MAGALU, { vinc: false }); assert.deepStrictEqual([g[0].p.TIKTOK.preco, g[0].p.TIKTOK.promo, g[0].p.TIKTOK.cat, g[0].p.TIKTOK.catAlterada, g[0].p.TIKTOK.catML], [99.9, 76.9, 'Ganchos', true, 'cod-TIKTOK-Ganchos']);
  assert.ok(!g[0].p.TIKTOK.alterado, 'loja nova não é "alterada": é nova');
  /* origem sem promoção: a promoção do destino é apagada no Bling; e a que volta a ter promoção deixa de apagar */
  const x = { p: { A: { vinc: true, preco: 50, promo: null }, B: { vinc: true, preco: 50, promo: 45 } } };
  G.esteiraCopiarNaLinha(x, { mk: 'A', preco: 50, promo: null, cat: '' }, ['A', 'B'], amb(true)); assert.deepStrictEqual([x.p.B.promo, x.p.B.promoLimpar, x.p.B.alterado], [null, true, true]);
  G.esteiraCopiarNaLinha(x, { mk: 'A', preco: 50, promo: 40, cat: '' }, ['A', 'B'], amb(true)); assert.deepStrictEqual([x.p.B.promo, x.p.B.promoLimpar], [40, false]);
  /* só as lojas escolhidas */
  const y = grade()[1]; G.esteiraCopiarNaLinha(y, base, ['MAGALU'], amb(true)); assert.strictEqual(y.p.TIKTOK.preco, 80);
  /* o "igualar" de uma linha só continua como era: troca a categoria e marca todas as vinculadas */
  const z = grade()[1]; G.esteiraCopiarNaLinha(z, base, LOJAS, amb(false)); assert.deepStrictEqual([z.p.TIKTOK.cat, z.p.MAGALU.alterado, z.p.SHOPEE.alterado], ['Ganchos', true, true]); }

/* ═══ 5. o plano e os textos: diz o que vai trocar, o que não recebeu e quem ficou de fora ═══ */
{ const g = grade(), antes = copia(g), p = G.esteiraPlanoIgualar(g, 'SHOPEE', LOJAS, P.esteiraPrecoDe);
  assert.deepStrictEqual(g, antes, 'o plano só olha'); assert.deepStrictEqual([p.itens.length, p.fora, p.precos, p.trocas, p.desligadas, p.destinos], [2, ['K30G (loja não ativada)'], 3, 1, 1, 2]);
  assert.strictEqual(G.esteiraPerguntaIgualar(p, 'SHOPEE'), 'Copiar o preço de SHOPEE pras outras lojas em 2 SKUs?\n\n1 loja já tem outro preço e ele vai ser trocado. Nada vai pro Bling antes do Salvar.');
  assert.strictEqual(G.esteiraResumoIgualar(p, 'SHOPEE'), 'SHOPEE copiado pras outras lojas em 2 SKUs (3 preços). Confira e salve. 1 loja não ativada não recebeu. Ficaram de fora: K30G (loja não ativada).');
  const promo = [{ sku: 'A', p: { SHOPEE: { vinc: true, preco: 50, promo: null }, TIKTOK: { vinc: true, preco: 50, promo: 45 } } }];
  assert.strictEqual(G.esteiraPlanoIgualar(promo, 'SHOPEE', LOJAS, P.esteiraPrecoDe).trocas, 1, 'perder a promoção também é trocar');
  const soDe = [{ sku: 'A', p: { SHOPEE: { vinc: true, preco: 50, promo: null }, TIKTOK: { vinc: true, preco: 60, promo: null } } }]; assert.strictEqual(G.esteiraPlanoIgualar(soDe, 'SHOPEE', LOJAS, P.esteiraPrecoDe).trocas, 1, 'trocar só o DE conta');
  const ganha = (c) => G.esteiraPlanoIgualar([{ sku: 'A', p: { SHOPEE: { vinc: true, preco: 100, promo: 80 }, TIKTOK: Object.assign({ vinc: true }, c) } }], 'SHOPEE', LOJAS, P.esteiraPrecoDe).trocas;
  assert.deepStrictEqual([ganha({ preco: 100, promo: null }), ganha({ preco: 100, promo: 80 }), ganha({ preco: null, promo: null }), ganha({ preco: null, promo: 80 }), ganha({ preco: null, promo: 90 }), ganha({ preco: 120, promo: 80 })], [1, 0, 0, 0, 1, 1], 'ganhar um POR baixa o preço de 100 pra 80: também pergunta (Codex #2348)');
  const pm = G.esteiraPlanoIgualar([{ sku: 'A', p: { SHOPEE: { ativar: true } }, ml: { precoC: 40 } }], 'ml_c', ['SHOPEE'], P.esteiraPrecoDe); assert.deepStrictEqual([pm.precos, pm.destinos], [1, 1]);
  assert.ok(G.esteiraResumoIgualar(pm, 'ml_c').startsWith('Mercado Livre Clássico copiado pras outras lojas em 1 SKU (1 preço).'));
  const nada = G.esteiraPlanoIgualar([g[2]], 'SHOPEE', LOJAS, P.esteiraPrecoDe); assert.strictEqual(G.esteiraResumoIgualar(nada, 'SHOPEE'), 'Nada pra copiar de SHOPEE. Ficaram de fora: K30G (loja não ativada).');
  const off = G.esteiraPlanoIgualar([{ sku: 'A', p: { SHOPEE: { vinc: true, preco: 5 }, TIKTOK: {} } }], 'SHOPEE', ['SHOPEE', 'TIKTOK'], P.esteiraPrecoDe); assert.ok(/ainda não estão ativadas/.test(G.esteiraResumoIgualar(off, 'SHOPEE')));
  assert.ok(/Só SHOPEE está escolhida em "marketplaces"/.test(G.esteiraResumoIgualar(G.esteiraPlanoIgualar(g, 'SHOPEE', ['SHOPEE'], P.esteiraPrecoDe), 'SHOPEE')));
  const muitas = G.esteiraPlanoIgualar(Array.from({ length: 9 }, (_, i) => ({ sku: 'S' + i, p: {} })), 'SHOPEE', LOJAS, P.esteiraPrecoDe); assert.ok(/S5 \(loja não ativada\) e mais 3\.$/.test(G.esteiraResumoIgualar(muitas, 'SHOPEE'))); }

/* ═══ 6. o botão de Ações diz o que vai fazer ═══ */
{ const r = G.esteiraRotuloAtivar;
  assert.deepStrictEqual([r({ faltam: 3, vazias: 1 }, false, 3).texto, r({ faltam: 3, vazias: 1 }, true, 2).texto, r({ faltam: 0, vazias: 4 }, true, 1).texto, r({ faltam: 0, vazias: 4 }, false, 3).tirar, r({ faltam: 0, vazias: 0 }, false, 3)],
    ['+ ativar geral', '+ ativar geral (2 marcados)', '✕ tirar as vazias (1 marcado)', true, null]);
  const esc = (s) => s.replace(/"/g, '&quot;'); assert.ok(G.esteiraBotaoDaLoja('LOJA "X"', esc).includes('data-geral="LOJA &quot;X&quot;"')); assert.ok(/data-geral="ml_c".*data-geral="ml_p"/.test(G.esteiraBotoesDoML(esc))); }

/* ═══ 7. a cola do ct-esteira.js, rodando ═══ */
const trecho = (ini, fim) => { const i = src.indexOf(ini); assert.ok(i >= 0, 'marcador sumiu: ' + ini); const j = src.indexOf(fim, i); assert.ok(j > i, 'marcador sumiu: ' + fim); return src.slice(i, j); };
const COLA = trecho('  function copiarProdutoGrade(ri) {', '  function desfazerGrade() {');
function tela(opc) {
  const o = Object.assign({ dados: grade(), marcados: {}, alvo: null, confirma: true, base: {} }, opc), log = { avisos: [], perguntas: [], pintou: 0, alterou: 0 };
  const cls = new Set(), bt = { style: {}, classList: { toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)) } };
  const nomes = Object.keys(G), f = new Function(...nomes, 'esteiraPrecoDe', 'gradeDados', 'gradeMarcados', 'gradeCats', 'gradeBaseIgualar', 'GRADE_MK', 'mkAlvoLista', 'catMLDaCategoria', 'marcarAlteracaoGrade', 'renderGrade', 'atualizarBtnSalvarGrade', 'gradeAviso', 'fmtNum', 'confirm', 'document', 'mlAlvo',
    COLA + '\nreturn { copiarProdutoGrade, igualarGeral, ativarGeral, atualizarBtnGeral };');
  const api = f(...nomes.map((n) => G[n]), P.esteiraPrecoDe, o.dados, o.marcados, { TIKTOK: [{ id: 1, nome: 'Ganchos' }] }, o.base, LOJAS, () => o.alvo || LOJAS.slice(), (mk, n) => mk + ':' + n, () => { log.alterou++; }, () => { log.pintou++; }, () => {}, (t) => log.avisos.push(t), (n) => String(n), (t) => { log.perguntas.push(t); return o.confirma; }, { getElementById: (id) => (id === 'gGeralAtivar' ? bt : null) }, () => (o.ml == null ? !o.alvo : o.ml));
  return Object.assign(api, { log, dados: o.dados, bt, cls });
}
{ /* o pedido: ativa tudo, copia a coluna da Shopee — cada linha com o preço dela */
  const t = tela({ dados: grade().slice(0, 2).map((r, i) => Object.assign(r, { ml: { precoC: 1, precoP: 2 } })) });
  t.atualizarBtnGeral(); assert.deepStrictEqual([t.bt.textContent, t.bt.style.display], ['+ ativar geral', '']);
  t.ativarGeral(); assert.ok(/^1 loja\(s\) ativada\(s\) em 1 SKU/.test(t.log.avisos[0])); assert.deepStrictEqual([t.log.pintou, t.log.alterou], [1, 1]);
  t.atualizarBtnGeral(); assert.strictEqual(t.bt.textContent, '✕ tirar as vazias'); assert.ok(t.cls.has('g-geral-tira'));
  t.igualarGeral('SHOPEE'); assert.strictEqual(t.log.perguntas.length, 1);
  assert.deepStrictEqual(t.dados.map((r) => [r.p.TIKTOK.preco, r.p.TIKTOK.promo, r.p.MAGALU.promo, r.ml.precoC, r.ml.precoP]), [[99.9, 76.9, 76.9, 76.9, 76.9], [89.9, 68.9, 68.9, 68.9, 68.9]]);
  assert.strictEqual(t.dados[0].p.TIKTOK.catML, 'TIKTOK:Ganchos'); t.atualizarBtnGeral(); assert.strictEqual(t.bt.style.display, 'none', 'nada a ativar nem a tirar: o botão some'); }
{ /* disse não: nada muda */ const t = tela({ confirma: false }), antes = copia(t.dados); t.igualarGeral('SHOPEE'); assert.deepStrictEqual(t.dados, antes); assert.deepStrictEqual([t.log.pintou, t.log.alterou], [0, 0]); }
{ /* sem preço a trocar: não pergunta */ const d = grade().slice(0, 1), t = tela({ dados: d }); t.igualarGeral('SHOPEE'); assert.strictEqual(t.log.perguntas.length, 0); assert.strictEqual(d[0].p.TIKTOK.promo, 76.9); }
{ /* a cola manda a regra certa: no geral a categoria já escolhida fica; no de uma linha, troca */
  const a = grade(), t1 = tela({ dados: a }); t1.igualarGeral('SHOPEE'); assert.strictEqual(a[1].p.MAGALU.alterado, undefined); a[1].p.TIKTOK.cat = 'Parafusos'; const c = grade(); tela({ dados: c }).igualarGeral('SHOPEE'); assert.strictEqual(c[1].p.TIKTOK.cat, 'Parafusos');
  const e1 = grade(); tela({ dados: e1, base: { 1: 'SHOPEE' } }).copiarProdutoGrade(1); assert.strictEqual(e1[1].p.TIKTOK.cat, 'Ganchos'); }
{ /* só os marcados, só as lojas escolhidas; a simulação do ML não acompanha a cópia parcial, nem a que saiu dela */
  const d = grade().map((r) => Object.assign(r, { ml: { precoC: 30, precoP: 40 } })), t = tela({ dados: d, marcados: { 1: true }, alvo: ['TIKTOK'] }); t.igualarGeral('SHOPEE');
  assert.deepStrictEqual([d[0].p.TIKTOK.preco, d[1].p.TIKTOK.preco, d[1].ml.precoC], [null, 89.9, 30]);
  const e = grade().map((r) => Object.assign(r, { ml: { precoC: 30, precoP: 40 } })), u = tela({ dados: e }); u.igualarGeral('ml_p');
  assert.deepStrictEqual([e[0].p.SHOPEE.promo, e[0].p.SHOPEE.preco, e[0].ml.precoC, e[0].ml.precoP], [40, P.esteiraPrecoDe(40), 30, 40]); }
{ /* 2.1.63: o anúncio de verdade recebe junto, e a pergunta diz quantos mudam; sem o ML escolhido, não mexe; só ele escolhido também vale */
  const com = () => grade().slice(0, 1).map((r) => Object.assign(r, { ml: PML.esteiraPorAnunciosML({ precoC: 1, precoP: 1 }, [{ id: 'MLB1', multi: '1', tipo: 'c', preco: 76.9 }, { id: 'MLB2', multi: '2', tipo: 'p', preco: 90 }], '9') }));
  const d = com(), t = tela({ dados: d }); t.igualarGeral('SHOPEE'); assert.ok(/No Mercado Livre, 1 anúncio vai pro mesmo preço/.test(t.log.perguntas[0]) && !/já tem outro/.test(t.log.perguntas[0]), t.log.perguntas[0]); assert.deepStrictEqual([d[0].ml.precoC, d[0].ml.precoP, PML.esteiraMudancasML(d).map((m) => m.tipo)], [76.9, 76.9, ['p']]);
  const n = com(), u = tela({ dados: n, ml: false }); u.igualarGeral('SHOPEE'); assert.deepStrictEqual([n[0].ml.precoP, u.log.perguntas.length], [90, 0]);
  const s = com(), w = tela({ dados: s, alvo: [], ml: true }); w.igualarGeral('SHOPEE'); assert.deepStrictEqual([s[0].ml.precoP, s[0].p.TIKTOK.preco], [76.9, com()[0].p.TIKTOK.preco]); const nao = com(), z = tela({ dados: nao, confirma: false }); z.igualarGeral('SHOPEE'); assert.strictEqual(nao[0].ml.precoP, 90);
  const l1 = com(); tela({ dados: l1, base: { 0: 'SHOPEE' } }).copiarProdutoGrade(0); assert.strictEqual(l1[0].ml.precoP, 76.9); const l2 = com(); tela({ dados: l2, base: { 0: 'SHOPEE' }, ml: false }).copiarProdutoGrade(0); assert.strictEqual(l2[0].ml.precoP, 90); }
{ /* 2.1.63: colar nos marcados, reajustar e a escolha em "marketplaces", com o código da Esteira */
  const alvoSrc = trecho('  function mlAlvo() {', '  function atualizarContadorAcoes() {'), alvo = (loja, ocultos, esc) => new Function('gradeLojaML', 'gradeMkOcultos', 'gradeMkAlvo', alvoSrc + 'return mlAlvo();')(loja, ocultos, esc), LJ = { texto: 'MLIVRE' };
  assert.deepStrictEqual([alvo(LJ, {}, {}), alvo(LJ, {}, { __ml: true }), alvo(LJ, {}, { __ml: true, SHOPEE: true }), alvo(LJ, {}, { SHOPEE: true }), alvo(LJ, { MLIVRE: true }, {}), alvo(null, {}, {})], [true, true, true, false, false, false]);
  const acoes = trecho('  function colarOrigemNosMarcados() {', '  async function preencherPeloLucro() {').replace(/\/\* 2\.1\.43[\s\S]*$/, ''), roda = (qual, dados, ml, campos) => { const av = []; new Function('gradeOrigemRi', 'gradeAviso', 'gradeMarcados', 'gradeDados', 'mkAlvoLista', 'mlAlvo', 'gradeCats', 'catMLDaCategoria', 'marcarAlteracaoGrade', 'renderGrade', 'atualizarBtnSalvarGrade', 'atualizarContadorAcoes', 'document', 'esteiraPorPrecoML', 'esteiraReajustarML', acoes + 'return ' + qual + '();')(0, (x) => av.push(x), { 1: true }, dados, () => [], () => ml, {}, () => '', () => {}, () => {}, () => {}, () => {}, { getElementById: (id) => ({ value: (campos || {})[id] }) }, PML.esteiraPorPrecoML, PML.esteiraReajustarML); return av.pop(); };
  const dois = () => [{ sku: 'A', p: {}, ml: { precoC: 30, precoP: 35 } }, { sku: 'B', p: {}, ml: PML.esteiraPorAnunciosML({ precoC: 1, precoP: 1 }, [{ id: 'MLB1', multi: '1', tipo: 'c', preco: 20 }], '9') }];
  let d = dois(); assert.ok(/Copiado de "A"/.test(roda('colarOrigemNosMarcados', d, true))); assert.deepStrictEqual([d[1].ml.precoC, d[1].ml.precoP, PML.esteiraMudancasML(d).length], [30, 35, 1]); d = dois(); assert.ok(/Nada copiado/.test(roda('colarOrigemNosMarcados', d, false))); assert.strictEqual(d[1].ml.precoC, 20);
  const R = { gAcVal: '10', gAcTipo: 'pct-up', gAcAlvoPreco: 'ambos' }; d = dois(); assert.ok(/Reajuste \+10%/.test(roda('aplicarReajusteMarcados', d, true, R))); assert.strictEqual(d[1].ml.precoC, 22); d = dois(); assert.ok(/Nenhum preco/.test(roda('aplicarReajusteMarcados', d, true, Object.assign({}, R, { gAcAlvoPreco: 'preco' })))); assert.strictEqual(d[1].ml.precoC, 20, 'só o DE: o ML não tem DE');
  d = dois(); d[1].ml = PML.esteiraPorAnunciosML({ precoP: null }, [{ id: 'MLB1', multi: '1', tipo: 'c', preco: 20 }, { id: 'MLB3', multi: '3', tipo: 'c', preco: 25 }], '9'); assert.ok(/preços diferentes entre si/.test(roda('aplicarReajusteMarcados', d, true, R))); assert.strictEqual(d[1].ml.precoC, 20); }
{ /* nada a copiar: só avisa */ const t = tela({ dados: grade().slice(2) }); t.igualarGeral('SHOPEE'); assert.ok(/^Nada pra copiar de SHOPEE/.test(t.log.avisos[0])); assert.strictEqual(t.log.alterou, 0); }
{ /* tirar as vazias pelo botão */ const d = grade().slice(0, 1), t = tela({ dados: d }); t.ativarGeral(); t.ativarGeral(); assert.deepStrictEqual([d[0].p.TIKTOK.ativar, d[0].p.MAGALU.ativar, d[0].p.SHOPEE.ativar], [false, false, true]); assert.ok(/^2 loja\(s\) nova\(s\) sem preço/.test(t.log.avisos[1]));
  const cheia = grade().slice(1, 2), v = tela({ dados: cheia }); v.ativarGeral(); assert.deepStrictEqual([v.log.pintou, v.log.avisos.length], [0, 0]); }
{ /* o igualar de uma linha continua: a base é a última célula tocada, troca a categoria */
  const d = grade(), t = tela({ dados: d, base: { 1: 'TIKTOK' } }); t.copiarProdutoGrade(1); assert.deepStrictEqual([d[1].p.SHOPEE.preco, d[1].p.SHOPEE.promo, d[1].p.SHOPEE.alterado], [80, 70, true]); assert.strictEqual(d[0].p.TIKTOK.preco, null); }

/* ═══ 8. ligada na tela, e carregada antes da Esteira ═══ */
const js = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8')).content_scripts.map((x) => x.js).find((l) => l.includes('ct-esteira.js'));
assert.ok(js.indexOf('ct-esteira-geral.js') >= 0 && js.indexOf('ct-esteira-geral.js') < js.indexOf('ct-esteira.js'), 'a peça tem que carregar antes da Esteira');
const cab = trecho("    var thead = '<tr>", "    var rows = '';"), cabecalho = (comLoja) => new Function('escId', 'GRADE_MK', 'gradeLojaML', 'gradeMkOcultos', 'esteiraColunaMLHtml', 'ESTEIRA_ML_CABECALHO', 'esteiraBotaoDaLoja', 'esteiraBotoesDoML', 'esteiraBotaoAtivarGeral', cab + 'return thead;')((s) => s, LOJAS, comLoja ? { texto: 'MLIVRE' } : null, {}, () => '', '<th class="mk g-ml-col">Mercado Livre</th>', G.esteiraBotaoDaLoja, G.esteiraBotoesDoML, G.esteiraBotaoAtivarGeral);
assert.deepStrictEqual((cabecalho(true).match(/data-geral="[^"]+"/g)), ['data-geral="ml_c"', 'data-geral="ml_p"', 'data-geral="SHOPEE"', 'data-geral="TIKTOK"', 'data-geral="MAGALU"']);
assert.ok(cabecalho(true).includes('id="gGeralAtivar"') && !cabecalho(false).includes('ml_c')); assert.strictEqual((cabecalho(true).match(/<th/g) || []).length, (cabecalho(true).match(/<\/th>/g) || []).length);
assert.ok(src.includes("wrap.querySelectorAll('[data-geral]').forEach(function (btn) { btn.addEventListener('click', function () { igualarGeral(this.dataset.geral); }); });") && src.includes("if (btGeral) btGeral.addEventListener('click', ativarGeral);"));
assert.ok(/atualizarBtnGeral\(\);\n\s*var btnMk/.test(src) && /'none';\n\s*atualizarBtnGeral\(\);/.test(src), 'o botão se acerta ao marcar SKU, trocar as lojas e digitar preço');
console.log('ok — Toolbox 2.1.54: ativar todas as lojas em todos os SKUs, e copiar a coluna de um marketplace pras outras lojas, cada linha com o preço dela; só nos marcados se houver, sem ativar nada escondido, perguntando antes de trocar preço');
