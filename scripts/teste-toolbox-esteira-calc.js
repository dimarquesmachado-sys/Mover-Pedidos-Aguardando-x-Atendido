'use strict';
/* 25/12/2026 — Toolbox 2.1.40: AS MARGENS ABERTAS embaixo da linha (ct-esteira-calc.js) e A COLUNA DO MERCADO LIVRE (ct-esteira-ml.js).
   O dono: "73% em verde sem explicar nada … o q é frete, comissão, taxa … pra mlivre … teria q mostrar ambos". */
const assert = require('assert'); const fs = require('fs'), path = require('path');
const K = require('../toolbox-extensao/ct-esteira-calc.js'), M = require('../toolbox-extensao/ct-esteira-ml.js'), MC = require('../toolbox-extensao/ct-esteira-margem.js');
const ct = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-esteira.js'), 'utf8');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const volta = () => new Promise((r) => setImmediate(r));
const conta = (p, tarifa, frete, mc, x) => Object.assign({ ok: true, preco: p, mc, mc_pct: Math.round(mc / p * 10000) / 100, componentes: { custo: 30, tarifa, frete, imposto: 8 }, nao_inclui: [] }, x);
const ML = { ok: true, classico: conta(100, 11.5, 16.85, 33.65, { tarifa_pct: 11.5, tarifa_fixa: 0 }), premium: conta(100, 16.5, 16.85, 28.65, { tarifa_pct: 16.5, tarifa_fixa: 6.5 }) };
const el = () => { const o = { a: {}, ev: {}, textContent: '', title: '', className: '', value: '', innerHTML: '', getAttribute: (k) => (k in o.a ? o.a[k] : null), setAttribute: (k, v) => { o.a[k] = String(v); }, addEventListener: (n, f) => { o.ev[n] = f; }, select() {}, blur() {} }; return o; };
const pn = (s) => { const n = Number(String(s || '').replace(',', '.')); return n > 0 ? n : null; };

(async () => {
  /* as linhas: ML Clássico E Premium, com taxa, frete, imposto, custo e sobra; o que falta não tem número */
  const dados = { canais: { ml: ML, shopee: conta(90, 22.5, 0, 28, { partes: [{ nome: 'comissão 20%', valor: 18 }, { nome: 'fixo por item', valor: 4.5 }] }), tiktok: conta(90, 80, 0, -28), magalu: { ok: false, falta: ['a tabela <b>'] } }, custo: { valor: 30, fonte: 'dashboard' }, peso_g: { valor: 1250, fonte: 'cadastro' }, aliquota: { valor: 8, usada_de: '2026-11' } };
  const l = K.esteiraLinhasDaCalc(dados);
  assert.deepStrictEqual(l.map((x) => x.nome), ['Mercado Livre · Clássico', 'Mercado Livre · Premium', 'Shopee', 'TikTok Shop', 'Magalu']);
  assert.deepStrictEqual([l[0].preco, l[0].taxas, l[0].detalhe, l[0].frete, l[0].imposto, l[0].custo, l[0].sobra, l[0].pct], [100, 11.5, '11,5%', 16.85, 8, 30, 33.65, 33.65]);
  assert.deepStrictEqual([l[1].detalhe, l[2].detalhe, l[4].falta, l[4].sobra], ['16,5% + R$ 6,50', 'comissão 20% R$ 18,00 + fixo por item R$ 4,50', 'a tabela <b>', undefined]);
  const h = K.esteiraTabelaDaCalc(l);
  assert.ok(/class="ok"><b>R\$ 33,65<\/b>/.test(h) && /class="neg"><b>−R\$ 28,00<\/b>/.test(h) && /falta: a tabela &lt;b&gt;/.test(h) && !/<b>undefined|NaN/.test(h));
  for (const t of ['Taxas', 'Frete', 'Imposto', 'Custo', 'Lucro (MC)']) assert.ok(h.includes('>' + t + '<'), t);
  assert.ok(/class="fina"/.test(K.esteiraTabelaDaCalc([{ nome: 'x', preco: 100, sobra: 9.9, pct: 9.9 }])) && !/class="(ok|fina|neg)"/.test(K.esteiraTabelaDaCalc([{ nome: 'x', preco: 100, sobra: null, pct: null }])), 'sem o número não há cor');
  assert.match(K.esteiraRodapeDaCalc(dados), /Custo: dashboard · Peso: 1,25 kg \(cadastro\) · Imposto: 8,0% \(de 2026-11\) · Não entra: Ads/);
  assert.match(K.esteiraLinhasDaCalc({ canais: { ml: Object.assign({ categoria_prevista: { id: 'MLB1', nome: 'Lixas' } }, ML) } })[0].aviso, /≈ categoria prevista pelo nome: Lixas/);
  assert.deepStrictEqual(K.esteiraLinhasDaCalc({ canais: { ml: { ok: false, falta: ['sem categoria'] } } }).map((x) => x.falta), ['sem categoria', 'sem categoria']);
  assert.deepStrictEqual([K.esteiraLinhasDaCalc(null), K.esteiraLinhasDaCalc({ canais: {} })], [[], []]);
  /* juntar as respostas dos canais: a que falhou diz por quê, sem derrubar as outras */
  const j = K.esteiraJuntarRespostas([{ canal: 'shopee', r: { ok: true, dados } }, { canal: 'ml', r: { ok: false, motivo: 'sem chave' } }, { canal: 'tiktok', r: null }, { canal: 'magalu', r: { ok: true, dados: { canais: {} } } }]);
  assert.deepStrictEqual([j.custo, j.canais.shopee.mc, j.canais.ml.falta, /não respondeu/.test(j.canais.tiktok.falta[0]), j.canais.magalu.ok], [dados.custo, 28, ['sem chave'], true, false]);
  /* o preço de cada canal; quem não tem usa o primeiro que houver */
  assert.deepStrictEqual([K.esteiraPrecosDaLinha({ shopee: 90, AMAZON: 80 }), K.esteiraPrecosDaLinha({ AMAZON: 80, ml: null }), K.esteiraPrecosDaLinha({ ml: 0 }), K.esteiraPrecosDaLinha(null)],
    [{ ml: 90, shopee: 90, tiktok: 90, magalu: 90 }, { ml: 80, shopee: 80, tiktok: 80, magalu: 80 }, {}, {}]);
  /* o detalhe: usa os preços da grade; o teste troca só ali; a resposta atrasada não aparece */
  { const corpo = el(), inp = el(), caixa = { set innerHTML(v) {}, querySelector: (s) => (s === '.g-calc-corpo' ? corpo : inp) }; const pedidos = [], rel = []; let precos = { shopee: 90 };
    const d = K.esteiraMontarDetalhe(caixa, { precos: () => precos, consultar: (p) => new Promise((ok) => pedidos.push({ p, ok })), semTaxas: ['AMAZON', 'SHEIN'], precoNum: pn, depois: (f, ms) => { rel.push([f, ms]); return rel.length; }, cancelar: () => {} });
    assert.deepStrictEqual([pedidos[0].p.ml, /Calculando/.test(corpo.innerHTML)], [90, true]);
    inp.value = '59,90'; inp.ev.input(); assert.strictEqual(rel[0][1], 600); pedidos[0].ok(dados); await volta(); assert.ok(/Calculando/.test(corpo.innerHTML), 'a resposta do preço velho não aparece');
    rel[0][0](); assert.deepStrictEqual(pedidos[1].p, { ml: 59.9, shopee: 59.9, tiktok: 59.9, magalu: 59.9 }); pedidos[1].ok(dados); await volta(); await volta();
    assert.ok(/33,65/.test(corpo.innerHTML) && /Ainda sem a tabela de taxas: AMAZON, SHEIN/.test(corpo.innerHTML));
    inp.value = ''; precos = {}; await d.atualizar(0); assert.ok(/Digite um preço/.test(corpo.innerHTML) && pedidos.length === 2, 'sem preço não consulta'); }

  /* ═══ a coluna do ML ═══ */
  assert.deepStrictEqual([M.esteiraLojaML([{ texto: 'SHOPEE', valor: '1' }, { texto: 'MLIVRE', valor: '204;x' }]), M.esteiraLojaML([{ texto: 'Mercado Livre AMB', valor: '7' }]), M.esteiraLojaML([{ texto: 'Mercado Shops', valor: '1' }, { texto: 'Mercado Livre Shops', valor: '1' }]), M.esteiraLojaML(null)], [{ texto: 'MLIVRE', idLoja: '204' }, { texto: 'Mercado Livre AMB', idLoja: '7' }, null, null]);
  assert.deepStrictEqual([M.esteiraDadosML({ preco: '100', precoPromocional: '90' }, 'Lixas', 'MLB1', pn), M.esteiraDadosML({ preco: '100', precoPromocional: '' }, '', '', pn), M.esteiraDadosML(null, '', '', pn)], [{ preco: 90, cat: 'Lixas', catML: 'MLB1' }, { preco: 100, cat: '', catML: '' }, { preco: null, cat: '', catML: '' }]);
  const esc = (s) => String(s).replace(/</g, '&lt;');
  assert.ok(/não salva/.test(M.ESTEIRA_ML_CABECALHO) && /value="90"/.test(M.esteiraColunaMLHtml({ preco: 90, cat: 'A<b' }, 0, [{ nome: 'A<b' }], esc, String)) && /<option selected>A&lt;b</.test(M.esteiraColunaMLHtml({ preco: 90, cat: 'A<b' }, 0, [{ nome: 'A<b' }], esc, String)) && /<option selected>Fora</.test(M.esteiraColunaMLHtml({ cat: 'Fora' }, 0, [], esc, String)));
  { const c = el(), p = el(), inp = el(), sel = el(), cx = el(); cx.querySelector = (s) => ({ '.g-ml-c': c, '.g-ml-p': p, '.g-ml-preco': inp, '.g-ml-cat': sel })[s]; cx.a['data-mlr'] = '0';
    const linha = { sku: 'A', ml: { preco: 100, cat: '', catML: '' }, p: {} }, ped = [], rel = [], mud = [], resol = {}; const fila = { pedir: (...a) => { ped.push(a); return true; } };
    M.esteiraLigarColunaML({ querySelectorAll: () => [cx] }, { linhas: () => [linha], fila: () => fila, precoNum: pn, textoDaMargem: MC.esteiraTextoDaMargem, codigoDaCategoria: (n) => new Promise((ok) => { resol[n] = ok; }), depois: (f, ms) => { rel.push([f, ms]); return 1; }, cancelar: () => {}, mudou: (r) => mud.push(r) });
    assert.deepStrictEqual([ped[0].slice(0, 3), c.textContent, p.textContent], [['A', 'ml', 100], 'MC …', '']);
    ped[0][3]({ ok: true, dados: { canais: { ml: ML } } }); assert.deepStrictEqual([c.textContent, p.textContent], ['R$ 33,65 · 33,7%', 'R$ 28,65 · 28,7%'], 'os DOIS tipos (o nome de cada um é do CSS)');
    inp.value = '120'; inp.ev.input(); assert.deepStrictEqual([c.textContent, ped.length, rel[0][1], linha.ml.preco, mud], ['MC …', 1, 700, 120, [0]]);
    ped[0][3]({ ok: true, dados: { canais: { ml: ML } } }); assert.strictEqual(c.textContent, 'MC …', 'a resposta do preço velho não aparece'); rel[0][0](); assert.strictEqual(ped[1][2], 120);
    /* a categoria escolhida: espera o código do ML; sem código NÃO há conta (Codex #1823 — saía a margem da outra categoria) */
    sel.value = 'Lixas'; sel.ev.change(); assert.deepStrictEqual([ped.length, c.textContent], [2, 'MC …'], 'não consulta antes de ter o código');
    inp.value = '130'; inp.ev.input(); rel[rel.length - 1][0](); assert.strictEqual(ped.length, 2, 'digitar enquanto o código vem também espera');
    resol.Lixas('MLB5'); await volta(); assert.deepStrictEqual([ped[2][2], ped[2][4], linha.ml.catML], [130, 'MLB5', 'MLB5']);
    sel.value = 'Sem'; sel.ev.change(); resol.Sem(''); await volta(); assert.deepStrictEqual([ped.length, c.textContent, p.textContent, linha.ml.semCodigo], [3, 'MC ? sem vínculo no ML', '', true]); assert.ok(/"Sem" não tem o código/.test(c.title));
    sel.value = 'A'; sel.ev.change(); const velha = resol.A; sel.value = 'B'; sel.ev.change(); velha('MLB1'); await volta(); assert.strictEqual(ped.length, 3, 'a categoria que já foi trocada não vale'); resol.B('MLB2'); await volta(); assert.strictEqual(ped[3][4], 'MLB2');
    sel.value = ''; sel.ev.change(); assert.deepStrictEqual([ped[4][4], linha.ml.semCodigo], ['', false]);
    ped[4][3]({ ok: false, motivo: 'o servidor não respondeu' }); assert.deepStrictEqual([c.textContent, p.textContent], ['MC ? sem resposta', ''], 'o mesmo motivo não se repete');
    inp.value = ''; inp.ev.input(); assert.deepStrictEqual([c.textContent, p.textContent, linha.p], ['', '', {}], 'e NADA disso entra no que é salvo'); }
  /* a consulta leva o cadastro do Bling (custo, peso, nome e a categoria do ML ligada à do produto); sem ele, vai como antes */
  { const i = ct.indexOf('  function mandarMargem(msg) {'), f = ct.indexOf('  /* 2.1.40 — as margens abertas embaixo', i); assert.ok(i > 0 && f > i);
    const faz = (rotas) => { const env = [], urls = []; const fetch = async (u) => { urls.push(u); const k = Object.keys(rotas).find((x) => u.includes(x)); if (!k || rotas[k] === 500) return { ok: false, status: 500 }; return { ok: true, json: async () => rotas[k] }; };
      const chrome = { runtime: { lastError: null, sendMessage: (m, cb) => { if (m.tipo === 'TB_CATEGORIAS_ML') { cb({ ok: false, motivo: 'x' }); return; } env.push(JSON.parse(JSON.stringify(m))); cb({ ok: true }); } } };
      const x = new Function('gradeDados', 'gradeLojaML', 'fetch', 'chrome', 'criarEsteiraCategorias', 'esteiraVolumeCm3', 'custoDoProdutoV3', 'setTimeout', ct.slice(i, f) + 'return { mandar: mandarMargem, ler: lerProdutoV3 };')([{ idp: '101', sku: 'A', custo: 7, nome: 'da lista' }], { texto: 'MLIVRE', idLoja: '2' }, fetch, chrome, require('../toolbox-extensao/ct-esteira-categorias.js').criarEsteiraCategorias, require('../toolbox-extensao/ct-esteira-categorias.js').esteiraVolumeCm3, (d) => ({ custo: d.c }), () => 0);
      return { x, env, urls }; };
    const P = { '/produtos/101': { data: { nome: 'Disco', pesoBruto: 0.8, dimensoes: { largura: 21, altura: 78, profundidade: 32, unidadeMedida: 1 }, categoria: { id: 77 }, c: 8.16 } }, '/categorias/lojas': { data: [{ loja: { id: 2 }, codigo: 'MLB277421', categoriaProduto: { id: 77 } }] } };
    let t = faz(P); await t.x.mandar({ sku: 'A', precos: { ml: 10 } }); await t.x.mandar({ sku: 'A', precos: { shopee: 10 } }); await t.x.mandar({ sku: 'A', precos: { ml: 10 }, categoria_ml: 'MLB9' });
    assert.deepStrictEqual(t.env.map((m) => [m.cadastro, m.categoria_ml]), [[{ custo: 8.16, peso_g: 800, cm3: 52416, nome: 'Disco' }, 'MLB277421'], [{ custo: 8.16, peso_g: 800, cm3: 52416, nome: 'Disco' }, undefined], [{ custo: 8.16, peso_g: 800, cm3: 52416, nome: 'Disco' }, 'MLB9']], 'a categoria escolhida na grade vale mais');
    assert.strictEqual(t.urls.filter((u) => u.includes('/produtos/')).length, 1, 'o produto é lido uma vez');
    assert.ok(t.urls.some((u) => /\/categorias\/lojas\?pagina=1&limite=100$/.test(u)));
    t = faz({ '/produtos/101': 500 }); await t.x.mandar({ sku: 'A', precos: { ml: 10 } }); assert.deepStrictEqual([t.env[0].cadastro, t.env[0].categoria_ml], [{ custo: 7, nome: 'da lista' }, undefined]);
    await t.x.mandar({ sku: 'A', precos: { ml: 11 } }); assert.strictEqual(t.urls.length, 2, 'a falha não fica guardada');
    t = faz({ '/produtos/101': P['/produtos/101'], '/categorias/lojas': 500 }); await t.x.mandar({ sku: 'A', precos: { ml: 10 } }); assert.deepStrictEqual([t.env[0].cadastro.peso_g, t.env[0].categoria_ml], [800, undefined], 'sem a categoria, o resto vai'); }
  /* a categoria que já veio marcada do Bling: com código, usa; sem, volta pra automática (e a lista mostra isso) */
  for (const [cod, espera] of [['MLB7', ['Lixas', 'MLB7', 'MLB7']], ['', ['', '', '']]]) {
    const c = el(), p = el(), inp = el(), sel = el(), cx = el(); sel.value = 'Lixas'; cx.querySelector = (s) => ({ '.g-ml-c': c, '.g-ml-p': p, '.g-ml-preco': inp, '.g-ml-cat': sel })[s]; cx.a['data-mlr'] = '0'; const linha = { sku: 'A', ml: { preco: 100, cat: 'Lixas', catML: '' } }, ped = [];
    M.esteiraLigarColunaML({ querySelectorAll: () => [cx] }, { linhas: () => [linha], fila: () => ({ pedir: (...a) => ped.push(a) }), precoNum: pn, textoDaMargem: MC.esteiraTextoDaMargem, codigoDaCategoria: async () => cod, depois: () => 1, cancelar: () => {}, mudou: () => {} });
    assert.strictEqual(ped.length, 0); await volta(); assert.deepStrictEqual([sel.value, linha.ml.catML, ped[0][4]], espera); }
  { const i = ct.indexOf('  function codigoMLDaCategoria(nome) {'), f = ct.indexOf('  function cadastroDaLinha(', i); assert.ok(i > 0 && f > i);
    const x = new Function('catMLDaCategoria', 'gradeLojaML', 'gradeCats', 'categoriaMLDoCadastro', ct.slice(i, f) + 'return codigoMLDaCategoria;')((mk, n) => (n === 'Direto' ? 'MLB1' : ''), { texto: 'ML' }, { ML: [{ id: '77', nome: 'Lixas' }] }, async (id, n) => 'pelo ' + id + ' ' + n);
    assert.deepStrictEqual([await x('Direto'), await x('Lixas'), await x('Fora')], ['MLB1', 'pelo 77 Lixas', 'pelo undefined Fora']); }
  assert.ok(/if \(canal === 'ml' && row\.ml && row\.ml\.semCodigo\) \{ ok\(/.test(ct) && /if \(canal === 'ml' && row\.ml && row\.ml\.cat && !row\.ml\.catML\) \{ ok\(/.test(ct), 'as margens abertas também não calculam a categoria sem código');
  /* a cola: o ML mora fora de `p` — salvar, reajustar e copiar só olham `p` */
  assert.ok(/ml: gradeLojaML \? esteiraDadosML\(/.test(ct) && !/\.p\[gradeLojaML/.test(ct) && /RX_MK_FORA_GRADE\.test\(l\.texto\)/.test(ct));
  { const i = ct.indexOf('  async function salvarGrade(modo) {'), f = ct.indexOf('  function iniciar() {', i); assert.ok(i > 0 && f > i && !/\.ml\b/.test(ct.slice(i, f)), 'o salvar não lê a coluna do ML'); }
  /* ativar todas: só liga o que não tem vínculo; um botão por linha e um que abre todas */
  { const i = ct.indexOf('  function ativarTodasAsLojas(ri) {'), f = ct.indexOf('  function margemDeVerdadeNaCelula(', i), g = [{ sku: 'A', p: { X: { vinc: true, preco: 5 }, Y: { vinc: false }, W: { ativar: true, preco: 9 } } }], log = [];
    const at = new Function('gradeDados', 'GRADE_MK', 'marcarAlteracaoGrade', 'renderGrade', 'atualizarBtnSalvarGrade', 'gradeAviso', ct.slice(i, f) + 'return ativarTodasAsLojas;')(g, ['X', 'Y', 'Z', 'W'], () => log.push('m'), () => log.push('r'), () => {}, (t) => log.push(t));
    at(0); assert.deepStrictEqual(g[0].p, { X: { vinc: true, preco: 5 }, Y: { vinc: false, ativar: true }, Z: { vinc: false, ativar: true }, W: { ativar: true, preco: 9 } }); assert.ok(/^2 loja/.test(log[2])); at(0); at(9); assert.strictEqual(log.length, 3, 'nada a ativar: não marca alteração'); }
  { const i = ct.indexOf('  function todasAbertas() {'), f = ct.indexOf('  /* 2.1.40 (o dono: "cria um botão pra ativar', i); const g = [{ idp: '1' }, { idp: '2' }]; let n = 0;
    const x = new Function('gradeDados', 'renderGrade', 'var gradeAbertas = {};' + ct.slice(i, f) + 'return { um: alternarMargens, todas: alternarTodasAsMargens, ver: function () { return gradeAbertas; } };')(g, () => { n++; });
    x.um(0); assert.deepStrictEqual(x.ver(), { 1: true }); x.todas(); assert.deepStrictEqual(x.ver(), { 1: true, 2: true }); x.todas(); assert.deepStrictEqual([x.ver(), n], [{}, 3]); }
  _fim = true;
  console.log('ok — Toolbox 2.1.40: a margem aberta por linha (ou todas), com taxas, frete, imposto e custo de cada canal; o ML no Clássico e no Premium, como simulação que nunca é salva; ativar todas as lojas');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
