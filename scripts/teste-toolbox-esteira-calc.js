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
const el = () => { const o = { a: {}, ev: {}, style: {}, textContent: '', title: '', className: '', value: '', innerHTML: '', getAttribute: (k) => (k in o.a ? o.a[k] : null), setAttribute: (k, v) => { o.a[k] = String(v); }, addEventListener: (n, f) => { o.ev[n] = f; }, select() {}, blur() {} }; return o; };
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
  assert.deepStrictEqual([K.esteiraPrecosDaLinha({ shopee: 90, SHEIN: 80 }), K.esteiraPrecosDaLinha({ SHEIN: 80, ml: null }), K.esteiraPrecosDaLinha({ ml: 0 }), K.esteiraPrecosDaLinha(null)],
    [{ ml_c: 90, ml_p: 90, shopee: 90, tiktok: 90, magalu: 90, amazon: 90 }, { ml_c: 80, ml_p: 80, shopee: 80, tiktok: 80, magalu: 80, amazon: 80 }, {}, {}]);
  assert.deepStrictEqual(K.esteiraPrecosDaLinha({ ml_c: 34.9, ml_p: 39.9 }), { ml_c: 34.9, ml_p: 39.9, shopee: 34.9, tiktok: 34.9, magalu: 34.9, amazon: 34.9 }, 'o Clássico e o Premium, cada um no preço dele');
  /* 2.1.44: de cada consulta do ML vale só o lado dela; a que falhou não leva o outro */
  { const m = (c, p) => ({ ok: true, dados: { canais: { ml: { categoria_prevista: { nome: 'Lixas' }, classico: conta(c, 1, 1, 1), premium: conta(p, 2, 2, 2) } } } });
    const x = K.esteiraJuntarRespostas([{ canal: 'ml_c', r: m(34.9, 34.8) }, { canal: 'ml_p', r: m(39.8, 39.9) }]).canais.ml; assert.deepStrictEqual([x.classico.preco, x.premium.preco, x.categoria_prevista.nome], [34.9, 39.9, 'Lixas']);
    const y = K.esteiraLinhasDaCalc(K.esteiraJuntarRespostas([{ canal: 'ml_c', r: null }, { canal: 'ml_p', r: m(1, 39.9) }])); assert.deepStrictEqual([/não respondeu/.test(y[0].falta), y[1].preco], [true, 39.9]);
    const z = K.esteiraLinhasDaCalc(K.esteiraJuntarRespostas([{ canal: 'ml_c', r: { ok: true, dados: { canais: { ml: { ok: false, falta: ['a categoria'] } } } } }])); assert.deepStrictEqual(z.map((q) => q.falta), ['a categoria', 'dado']); }
  /* a faixa que valeu e o frete que já está na taxa (o dono viu "R$ 0,00" e leu "não considerou o frete") */
  { const x = K.esteiraLinhasDaCalc({ canais: { shopee: conta(120, 36.8, 0, 57.43, { faixa: 'R$ 100,00 a R$ 199,99', frete_na_taxa: true, partes: [{ nome: 'comissão 14%', valor: 16.8 }] }), magalu: conta(120, 30, 0, 9) } });
    assert.strictEqual(x[0].detalhe, 'faixa R$ 100,00 a R$ 199,99: comissão 14% R$ 16,80'); const t = K.esteiraTabelaDaCalc(x); assert.ok(/já na taxa<\/span>/.test(t) && (t.match(/R\$ 0,00/g) || []).length === 1, 'só quem não cobra à parte'); }
  /* dois preços lado a lado: 77,90 × 99,90 */
  { const A = K.esteiraLinhasDaCalc({ canais: { shopee: conta(77.9, 20.08, 0, 38.23), magalu: conta(77.9, 16, 3, 38.66), tiktok: conta(77.9, 1, 0, 5) } }), B = K.esteiraLinhasDaCalc({ canais: { shopee: conta(99.9, 29.99, 0, 47.09), magalu: conta(99.9, 19, 35.9, 21.39), tiktok: { ok: false, falta: ['a <b>'] } } });
    const t = K.esteiraTabelaComparada(A, B, 'Vendendo a R$ 77,90', '<x>'), linhas = t.split('<tr'); assert.ok(/Vendendo a R\$ 77,90/.test(t) && !/<x>/.test(t));
    assert.ok(/R\$ 38,23[\s\S]*R\$ 47,09[\s\S]*lado ok"><b>\+R\$ 8,86/.test(linhas.find((q) => />Shopee</.test(q)))); assert.ok(/lado neg"><b>−R\$ 17,27/.test(linhas.find((q) => />Magalu</.test(q)))); assert.ok(/falta: a &lt;b&gt;[\s\S]*<b>—<\/b>/.test(linhas.find((q) => />TikTok Shop</.test(q)))); }
  /* 2.1.45 — a linha do FLEX embaixo da do marketplace: de onde sai cada número, e "de … a …" quando depende da distância */
  { const fx = (o) => Object.assign({ ok: true, mc: [24.51], mc_pct: [24.51], tarifa: 34.49, frete: [1], imposto: [10], motoboy: 9, repasse: [8], explica: 'motoboy R$ 9,00 − R$ 8,00 que a Shopee devolve' }, o);
    const x = K.esteiraLinhasDaCalc({ canais: { ml: { classico: conta(34.9, 4.01, 6.95, 10.55, { tarifa_pct: 11.5, flex: fx({ mc: [5.94, 9.54], mc_pct: [17.02, 27.34], tarifa: 10.76, frete: [4.01, 0.01], imposto: [4.29, 4.69], explica: 'conforme a <b>' }) }), premium: conta(38.9, 6.42, 6.95, 11.74, { flex: { ok: false, falta: ['a tarifa do Flex'] } }) },
      shopee: conta(100, 34.49, 0, 45.61, { frete_na_taxa: true, frete_texto: 'cobre até R$ 30,00', flex: fx() }), tiktok: conta(31.9, 9.1, 0, 9.71, { frete_na_taxa: true, frete_texto: 'R$ 1,91 do programa de envio' }), magalu: conta(100, 19.8, 40.9, 1.3, { flex: fx({ mc: [-2], mc_pct: [-2], aproximado: 'poucas vendas' }) }) } });
    assert.deepStrictEqual(x.map((q) => q.nome), ['Mercado Livre · Clássico', 'Mercado Livre · Clássico · FLEX', 'Mercado Livre · Premium', 'Mercado Livre · Premium · FLEX', 'Shopee', 'Shopee · FLEX', 'TikTok Shop', 'Magalu', 'Magalu · FLEX']);
    const t = K.esteiraTabelaDaCalc(x), tr = t.split('<tr').slice(2); assert.strictEqual(tr.length, 9);
    assert.ok(/o marketplace entrega \(MKTP\)/.test(tr[0]) && />R\$ 6,95</.test(tr[0]) && /↳ no FLEX[\s\S]*o nosso motoboy entrega[\s\S]*R\$ 10,76[\s\S]*R\$ 0,01 a R\$ 4,01<small>conforme a &lt;b&gt;[\s\S]*R\$ 4,29 a R\$ 4,69[\s\S]*class="ok"><b>R\$ 5,94 a R\$ 9,54<\/b>[\s\S]*17,0% a 27,3%/.test(tr[1]), tr[1]);
    assert.ok(/falta: a tarifa do Flex/.test(tr[3]) && /já na taxa<\/span><small>cobre até R\$ 30,00<\/small>/.test(tr[4]) && />R\$ 1,00<small>motoboy R\$ 9,00 − R\$ 8,00 que a Shopee devolve/.test(tr[5]) && !/MKTP/.test(tr[6]) && /R\$ 1,91 do programa/.test(tr[6]) && /class="neg"><b>−R\$ 2,00[\s\S]*/.test(tr[8]) && /≈ poucas vendas/.test(tr[8]));
    { const cor = (mc, mc_pct) => /class="(ok|fina|neg)"><b>/.exec(K.esteiraTabelaDaCalc(K.esteiraLinhasDaCalc({ canais: { shopee: conta(100, 1, 0, 50, { flex: fx({ mc, mc_pct }) }) } }).slice(1)))[1]; assert.deepStrictEqual([cor([-0.7, 12], [-0.7, 12]), cor([5, 12], [5, 12]), cor([12, 20], [12, 20])], ['neg', 'fina', 'ok'], 'a cor é a do pior caso'); }
    assert.ok(!/undefined|NaN|\[object/.test(t)); assert.strictEqual((t.match(/g-linha-flex/g) || []).length, 4);
    /* (Codex #1940) só do Flex: a linha do marketplace diz a falta, e a do Flex tem a conta inteira; faltando nos dois, uma linha só */
    { const s = K.esteiraLinhasDaCalc({ canais: { ml: { categoria_prevista: { nome: 'Lixas' }, classico: { ok: false, falta: ['frete'], flex: fx({ preco: 100, custo: 30 }) }, premium: { ok: false, falta: ['frete'], flex: { ok: false, falta: ['custo'] } } } } });
      assert.deepStrictEqual(s.map((q) => [q.nome, q.falta, q.preco, q.custo, q.sobra]), [['Mercado Livre · Clássico', 'frete', undefined, undefined, undefined], ['Mercado Livre · Clássico · FLEX', undefined, 100, 30, [24.51]], ['Mercado Livre · Premium', 'frete', undefined, undefined, undefined]]); assert.match(s[1].aviso, /≈ categoria prevista pelo nome: Lixas/); }
    /* (Codex #1940) a dúvida é de cada preço: R$ 50 não tem a das "poucas vendas", R$ 100 tem — e ela aparece, com o ≈ no lucro dela */
    { const mg = (sobra, aproximado) => K.esteiraLinhasDaCalc({ canais: { magalu: conta(1, 1, 1, sobra, { aproximado: 'tarifa <b>', flex: fx({ mc: [sobra], mc_pct: [sobra], aproximado }) }) } }), fl = (x, y) => K.esteiraTabelaComparada(x, y, 'a', 'b').split('<tr').find((q) => /↳ no FLEX/.test(q));
      const r = fl(mg(10, 'tarifa'), mg(20, 'tarifa; poucas vendas')); assert.ok(/<small>≈ tarifa; poucas vendas<\/small>/.test(r) && /title="≈ tarifa"><b>≈R\$ 10,00/.test(r) && /title="≈ tarifa; poucas vendas"><b>≈R\$ 20,00/.test(r), r);
      assert.ok(/<small>≈ tarifa; poucas vendas<\/small>/.test(fl(mg(10, 'tarifa; poucas vendas'), mg(20, 'tarifa')))); assert.ok(/title="≈ tarifa &lt;b&gt;"/.test(K.esteiraTabelaComparada(mg(1, 'x'), mg(1, 'x'), 'a', 'b')));
      const s = K.esteiraTabelaComparada(K.esteiraLinhasDaCalc({ canais: { shopee: conta(90, 1, 1, 5) } }), K.esteiraLinhasDaCalc({ canais: { shopee: conta(90, 1, 1, 6) } }), 'a', 'b'); assert.ok(!/≈/.test(s), 'sem dúvida, sem ≈');
      /* a linha que só o segundo preço tem aparece no lugar dela, e a de baixo continua a de baixo */
      const so = K.esteiraTabelaComparada(K.esteiraLinhasDaCalc({ canais: { shopee: { ok: false, falta: ['x'] }, tiktok: conta(1, 1, 1, 1) } }), K.esteiraLinhasDaCalc({ canais: { shopee: conta(1, 1, 1, 1, { flex: fx() }), tiktok: conta(1, 1, 1, 1) } }), 'a', 'b').split('<tr').slice(3); assert.deepStrictEqual(so.map((q) => /Shopee|↳ no FLEX|TikTok/.exec(q)[0]), ['Shopee', '↳ no FLEX', 'TikTok']); assert.ok(/class="lado">—<\/td><td class="lado">/.test(so[1]) && /o marketplace entrega/.test(so[0]), so[1]); }
    /* comparando dois preços: a mesma distância com a mesma distância */
    const y = K.esteiraLinhasDaCalc({ canais: { ml: { classico: conta(99.9, 11.49, 16.85, 51.67, { flex: fx({ mc: [57.32], mc_pct: [57.4] }) }) } } }), c = K.esteiraTabelaComparada(x, y, 'a', 'b').split('<tr'); assert.ok(/lado ok"><b>\+R\$ 47,78 a \+R\$ 51,38<\/b>/.test(c.find((q) => /↳ no FLEX/.test(q))), c.find((q) => /↳ no FLEX/.test(q))); assert.ok(/title="cobre até R\$ 30,00"/.test(c.join('')) && !/<small>cobre até/.test(c.join('')), 'lado a lado, o porquê do frete fica no mouse'); }
  /* 2.1.46 — a Amazon: a linha dela é o DBA e a de baixo o FULL (FBA), nunca chamado de FLEX nem de motoboy */
  { const full = { ok: true, mc: [42.05], mc_pct: [42.05], tarifa: 13.5, frete: [14.45], imposto: [10], explica: 'tarifa do FBA' };
    const x = K.esteiraLinhasDaCalc({ canais: { amazon: conta(100, 13.5, 15.7, 40.8, { frete_texto: 'DBA: a gente embala, a Amazon entrega', aproximado: 'comissão de 11%', partes: [{ nome: 'comissão 11%', valor: 11 }, { nome: 'Vantagens 2,5%', valor: 2.5 }], full }) } });
    assert.deepStrictEqual(x.map((q) => [q.nome, q.flex, q.frete]), [['Amazon', undefined, 15.7], ['Amazon · FULL', 'FULL', [14.45]]]); assert.deepStrictEqual([x[0].detalhe, x[0].aviso], ['comissão 11% R$ 11,00 + Vantagens 2,5% R$ 2,50', '≈ comissão de 11%']);
    const tr = K.esteiraTabelaDaCalc(x).split('<tr').slice(2); assert.ok(/o marketplace entrega \(MKTP\)/.test(tr[0]) && /R\$ 15,70<small>DBA: a gente embala/.test(tr[0]) && /↳ no FULL[\s\S]*a Amazon guarda e entrega \(FBA\)[\s\S]*R\$ 14,45<small>tarifa do FBA/.test(tr[1]) && !/motoboy|FLEX/.test(tr.join('')), tr.join(''));
    assert.strictEqual(K.esteiraLinhasDaCalc({ canais: { amazon: conta(100, 1, 1, 1, { full: { ok: false, falta: ['acima de 22 kg não entra no FBA'] } }) } })[1].falta, 'acima de 22 kg não entra no FBA'); }
  /* o detalhe. 2.1.45 — o dono: "usa os da grade? tá confuso … que preços? e comparar com o q depois?": um campo só; o preço digitado aparece AO LADO dos preços da
     grade; o segundo preço só pra quem pede. A resposta atrasada não aparece, e o teste não muda a grade */
  { const mapa = {}; for (const k of ['corpo', 'teste', 'outro', 'tit', 'mais', 'seg']) mapa['.g-calc-' + k] = el(); let html = ''; const caixa = { set innerHTML(v) { html = v; }, querySelector: (s) => mapa[s] }; const corpo = mapa['.g-calc-corpo'], inp = mapa['.g-calc-teste'], out2 = mapa['.g-calc-outro'], tit = mapa['.g-calc-tit'], mais = mapa['.g-calc-mais'], seg = mapa['.g-calc-seg'];
    const pedidos = [], rel = []; let precos = { shopee: 90 }; const novos = (n) => pedidos.slice(n).map((q) => q.p.shopee), responde = async (n) => { pedidos.slice(n).forEach((q) => q.ok(dados)); await volta(); await volta(); };
    const d = K.esteiraMontarDetalhe(caixa, { precos: () => precos, consultar: (p) => new Promise((ok) => pedidos.push({ p, ok })), semTaxas: ['LEROY', 'SHEIN'], precoNum: pn, depois: (f, ms) => { rel.push([f, ms]); return rel.length; }, cancelar: () => {} });
    assert.ok(/E se eu vender por outro preço\?/.test(html) && /não muda a grade e não salva nada/.test(html) && !/usa os da grade/.test(html));
    assert.deepStrictEqual([pedidos[0].p.ml_c, /Calculando/.test(corpo.innerHTML), tit.textContent, mais.style.display, seg.style.display], [90, true, 'Quanto sobra por venda, nos preços que estão na grade', 'none', 'none']);
    inp.value = '59,90'; inp.ev.input(); assert.strictEqual(rel[0][1], 600); await responde(0); assert.ok(/Calculando/.test(corpo.innerHTML), 'a resposta do preço velho não aparece');
    rel[0][0](); assert.deepStrictEqual(novos(1), [90, 59.9], 'a grade de um lado, o teste do outro'); assert.deepStrictEqual(pedidos[2].p, { ml_c: 59.9, ml_p: 59.9, shopee: 59.9, tiktok: 59.9, magalu: 59.9, amazon: 59.9 }); pedidos[1].ok(dados); await volta(); assert.ok(/Calculando/.test(corpo.innerHTML), 'espera os dois'); await responde(2);
    assert.ok(/Nos preços da grade[\s\S]*Vendendo a R\$ 59,90[\s\S]*Muda/.test(corpo.innerHTML) && /33,65/.test(corpo.innerHTML) && /Ainda sem a tabela de taxas: LEROY, SHEIN/.test(corpo.innerHTML)); assert.deepStrictEqual([tit.textContent, mais.style.display], ['Quanto sobra por venda, lado a lado', '']);
    /* o segundo preço: a grade sai, ficam os dois digitados */
    mais.ev.click(); assert.deepStrictEqual([mais.style.display, seg.style.display], ['none', '']); out2.value = '99,90'; out2.ev.keydown({ key: 'Enter' }); assert.deepStrictEqual(novos(3), [59.9, 99.9]); await responde(3); assert.ok(/Vendendo a R\$ 59,90[\s\S]*Vendendo a R\$ 99,90/.test(corpo.innerHTML) && !/Nos preços da grade/.test(corpo.innerHTML)); assert.strictEqual(mais.style.display, 'none');
    /* apagou o primeiro: volta pra grade, mesmo com o segundo escrito */
    inp.value = ''; d.atualizar(0); assert.deepStrictEqual(novos(5), [90]); await responde(5); assert.ok(!/Vendendo a/.test(corpo.innerHTML)); assert.strictEqual(tit.textContent, 'Quanto sobra por venda, nos preços que estão na grade'); out2.value = '';
    /* linha sem preço nenhum: só o teste */
    precos = {}; await d.atualizar(0); assert.ok(/Digite um preço/.test(corpo.innerHTML) && pedidos.length === 6, 'sem preço não consulta'); inp.value = '20'; d.atualizar(0); assert.deepStrictEqual(novos(6), [20]); await responde(6); assert.strictEqual(tit.textContent, 'Quanto sobra por venda a R$ 20,00'); assert.ok(!/Vendendo a|Muda/.test(corpo.innerHTML)); }

  /* ═══ a coluna do ML ═══ */
  assert.deepStrictEqual([M.esteiraLojaML([{ texto: 'SHOPEE', valor: '1' }, { texto: 'MLIVRE', valor: '204;x' }]), M.esteiraLojaML([{ texto: 'Mercado Livre AMB', valor: '7' }]), M.esteiraLojaML([{ texto: 'Mercado Shops', valor: '1' }, { texto: 'Mercado Livre Shops', valor: '1' }]), M.esteiraLojaML(null)], [{ texto: 'MLIVRE', idLoja: '204' }, { texto: 'Mercado Livre AMB', idLoja: '7' }, null, null]);
  assert.deepStrictEqual([M.esteiraDadosML({ preco: '100', precoPromocional: '90' }, 'Lixas', 'MLB1', pn), M.esteiraDadosML({ preco: '100', precoPromocional: '' }, '', '', pn), M.esteiraDadosML(null, '', '', pn)], [{ precoC: 90, precoP: 90, cat: 'Lixas', catML: 'MLB1' }, { precoC: 100, precoP: 100, cat: '', catML: '' }, { precoC: null, precoP: null, cat: '', catML: '' }]);
  const esc = (s) => String(s).replace(/</g, '&lt;');
  assert.ok(/salvar muda os anúncios/.test(M.ESTEIRA_ML_CABECALHO) && /data-tipo="c" value="90"[\s\S]*g-ml-c"[\s\S]*data-tipo="p" value="95"[\s\S]*g-ml-p"/.test(M.esteiraColunaMLHtml({ precoC: 90, precoP: 95, cat: 'A<b' }, 0, [{ nome: 'A<b' }], esc, String)) && /<option selected>A&lt;b</.test(M.esteiraColunaMLHtml({ preco: 90, cat: 'A<b' }, 0, [{ nome: 'A<b' }], esc, String)) && /<option selected>Fora</.test(M.esteiraColunaMLHtml({ cat: 'Fora' }, 0, [], esc, String)));
  const caixaML = () => { const x = { c: el(), p: el(), ic: el(), ip: el(), sel: el(), cx: el() }; x.ic.a['data-tipo'] = 'c'; x.ip.a['data-tipo'] = 'p'; x.cx.a['data-mlr'] = '0';
    x.cx.querySelector = (s) => ({ '.g-ml-c': x.c, '.g-ml-p': x.p, '.g-ml-cat': x.sel })[s]; x.cx.querySelectorAll = (s) => (s === '.g-ml-preco' ? [x.ic, x.ip] : []); return x; };
  { const { c, p, ic, ip, sel, cx } = caixaML(); const linha = { sku: 'A', ml: { precoC: 34.9, precoP: 39.9, cat: '', catML: '' }, p: {} }, ped = [], rel = [], mud = [], resol = {}; const fila = { pedir: (...a) => { ped.push(a); return true; } };
    const canc = []; const R = { ok: true, dados: { canais: { ml: ML } } }, ult = (n) => ped.slice(-n).map((q) => [q[2], q[4]]);
    M.esteiraLigarColunaML({ querySelectorAll: () => [cx] }, { linhas: () => [linha], fila: () => fila, precoNum: pn, textoDaMargem: MC.esteiraTextoDaMargem, codigoDaCategoria: (n) => new Promise((ok) => { resol[n] = ok; }), depois: (f, ms) => { rel.push([f, ms]); return rel.length; }, cancelar: (t) => canc.push(t), mudou: (r) => mud.push(r), mudouCategoria: (r) => trocas.push(r) }); const trocas = [];
    assert.deepStrictEqual([ped.map((q) => q.slice(0, 3)), c.textContent, p.textContent], [[['A', 'ml', 34.9], ['A', 'ml', 39.9]], 'MC …', 'MC …'], 'cada tipo é perguntado no preço DELE');
    ped[1][3](R); assert.deepStrictEqual([c.textContent, p.textContent], ['MC …', 'R$ 28,65 · 28,7%']); ped[0][3](R); assert.deepStrictEqual([c.textContent, p.textContent], ['R$ 33,65 · 33,7%', 'R$ 28,65 · 28,7%']);
    /* mexer no Clássico não mexe no Premium */
    ic.value = '120'; ic.ev.input(); assert.deepStrictEqual([c.textContent, p.textContent, ped.length, rel[0][1], linha.ml.precoC, linha.ml.precoP, mud], ['MC …', 'R$ 28,65 · 28,7%', 2, 700, 120, 39.9, [0]]);
    ped[0][3](R); assert.strictEqual(c.textContent, 'MC …', 'a resposta do preço velho não aparece'); rel[0][0](); assert.deepStrictEqual(ult(1), [[120, '']]); assert.strictEqual(ped.length, 3);
    ip.value = '130'; ip.ev.input(); rel[1][0](); assert.deepStrictEqual([ult(1), ped.length, linha.ml.precoP, trocas], [[[130, '']], 4, 130, []], 'mudar o preço não mexe na Amazon');
    /* a categoria escolhida: espera o código do ML; sem código NÃO há conta (Codex #1823 — saía a margem da outra categoria) */
    sel.value = 'Lixas'; sel.ev.change(); assert.deepStrictEqual([ped.length, c.textContent, p.textContent], [4, 'MC …', 'MC …'], 'não consulta antes de ter o código');
    ic.value = '131'; ic.ev.input(); rel[rel.length - 1][0](); assert.strictEqual(ped.length, 4, 'digitar enquanto o código vem também espera');
    resol.Lixas('MLB5'); await volta(); assert.deepStrictEqual([ult(2), ped.length, linha.ml.catML, trocas], [[[131, 'MLB5'], [130, 'MLB5']], 6, 'MLB5', [0]], 'a categoria nova refaz a Amazon também (2.1.46)');
    sel.value = 'Sem'; sel.ev.change(); resol.Sem(''); await volta(); assert.deepStrictEqual([ped.length, c.textContent, p.textContent, linha.ml.semCodigo], [6, 'MC ? sem vínculo no ML', '', true]); assert.ok(/"Sem" não tem o código/.test(c.title));
    ped[5][3](R); assert.strictEqual(p.textContent, '', 'a resposta que estava a caminho não aparece embaixo da categoria sem código');
    sel.value = 'A'; sel.ev.change(); const velha = resol.A; sel.value = 'B'; sel.ev.change(); velha('MLB1'); await volta(); assert.strictEqual(ped.length, 6, 'a categoria que já foi trocada não vale'); resol.B('MLB2'); await volta(); assert.deepStrictEqual(ult(1), [[130, 'MLB2']]);
    sel.value = ''; sel.ev.change(); assert.deepStrictEqual([ult(2), linha.ml.semCodigo], [[[131, ''], [130, '']], false]);
    for (const ordem of [[2, 1], [1, 2]]) { ordem.forEach((k) => ped[ped.length - k][3]({ ok: false, motivo: 'o servidor não respondeu' })); assert.deepStrictEqual([c.textContent, p.textContent], ['MC ? sem resposta', ''], 'o mesmo motivo não se repete'); sel.ev.change(); }
    ic.value = ''; ic.ev.input(); ip.value = ''; ip.ev.input(); assert.deepStrictEqual([c.textContent, p.textContent, linha.p], ['', '', {}], 'e NADA disso entra no que é salvo'); }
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
    const { sel, cx } = caixaML(); sel.value = 'Lixas'; const linha = { sku: 'A', ml: { precoC: 100, precoP: 100, cat: 'Lixas', catML: '' } }, ped = [];
    M.esteiraLigarColunaML({ querySelectorAll: () => [cx] }, { linhas: () => [linha], fila: () => ({ pedir: (...a) => ped.push(a) }), precoNum: pn, textoDaMargem: MC.esteiraTextoDaMargem, codigoDaCategoria: async () => cod, depois: () => 1, cancelar: () => {}, mudou: () => {} });
    assert.strictEqual(ped.length, 0); await volta(); assert.deepStrictEqual([sel.value, linha.ml.catML, ped[0][4]], espera); }
  { const i = ct.indexOf('  function codigoMLDaCategoria(nome) {'), f = ct.indexOf('  function cadastroDaLinha(', i); assert.ok(i > 0 && f > i);
    const x = new Function('catMLDaCategoria', 'gradeLojaML', 'gradeCats', 'categoriaMLDoCadastro', ct.slice(i, f) + 'return codigoMLDaCategoria;')((mk, n) => (n === 'Direto' ? 'MLB1' : ''), { texto: 'ML' }, { ML: [{ id: '77', nome: 'Lixas' }] }, async (id, n) => 'pelo ' + id + ' ' + n);
    assert.deepStrictEqual([await x('Direto'), await x('Lixas'), await x('Fora')], ['MLB1', 'pelo 77 Lixas', 'pelo undefined Fora']); }
  assert.ok(/if \(canal === 'ml' && row\.ml && row\.ml\.semCodigo\) \{ ok\(/.test(ct) && /if \(canal === 'ml' && row\.ml && row\.ml\.cat && !row\.ml\.catML\) \{ ok\(/.test(ct), 'as margens abertas também não calculam a categoria sem código');
  /* a cola: o ML mora fora de `p` — salvar, reajustar e copiar só olham `p` */
  assert.ok(/ml: gradeLojaML \? esteiraPorAnunciosML\(esteiraDadosML\(/.test(ct) && !/\.p\[gradeLojaML/.test(ct) && /RX_MK_FORA_GRADE\.test\(l\.texto\)/.test(ct));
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
