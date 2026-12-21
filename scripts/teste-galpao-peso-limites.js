'use strict';
/* ⚖️ OS LIMITES DE PESO DIGITADOS NO PAINEL E A CONTA DE CADA POSIÇÃO (21/12/2026 — passo 6h4 do docs/NORTE-ESTOQUE-INTELIGENTE.md).
   O dono: "Ou tem lugar no wms pra eu informar la dentro?" — e: "Vc ya considerando o peso, a partir do sku vezes a qtdade dele no
   Bling e naocpelo q o estoquista contou … O peso trm q ser o q o estoquista marcou agora ali na posicao".
   A. lib/galpao-planta-ajustes › pesos: o conjunto inteiro, kg inteiros de 1 ao teto; faltando um, texto, decimal, zero, acima do teto
      ou chave a mais = não vale; o arquivo com limites estranhos = ERRO (nunca "os do código" calado); gravar leva os limites
   B. lib/galpao-planta › mudar 'peso': grava, igual não grava, igual ao do código sai do arquivo, pedido inválido = 400 sem tocar,
      ajustes ilegíveis = 409; a planta não muda; o histórico diz quem. › limitesPeso: os do código sem mudança, os do painel com quem
      mudou, e com o arquivo ilegível os do código com o erro
   C. a rota: só o admin muda; a planta da tela leva `limites_peso`
   D. relatorio-peso-galpao: limitesDe, limite e analisar com os limites do painel (o que passou muda junto); textoLimites; o quadro
      (formLimitesHtml) e o que foi digitado (lerForm)
   E. a conta: a lista do que passou traz, produto a produto, a quantidade CONTADA na posição × o peso de uma peça do Bling
   F. a trava (lib/galpao-peso-trava › unidade) usa os limites que recebe; a rota do ➡️ Mover lê os do painel */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peso-limites-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
const A = require('../lib/galpao-planta-ajustes');
const P = require('../lib/galpao-planta');
const PS = require('../lib/checkout/painel/relatorio-peso-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const T = require('../lib/galpao-peso-trava');
const ARQ = process.env.GALPAO_PLANTA_FILE;
const base = JSON.stringify(P.ruas());
const limpar = () => { try { fs.unlinkSync(ARQ); } catch (e) { /* já não tinha */ } P.recarregar(); };
const T0 = Date.UTC(2026, 11, 21, 12, 0, 0);
const CODIGO = { palete: { 2: 1300, 3: 900, 4: 800, 5: 700, alto: 600 }, bandeja: 50 };
const NOVOS = { palete: { 2: 1100, 3: 850, 4: 750, 5: 650, alto: 500 }, bandeja: 40 };
const json = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  /* ═══ A ═══ */
  limpar();
  assert.deepStrictEqual(A.ler().ajustes.pesos, {}, 'sem arquivo: nenhum limite mudado');
  assert.deepStrictEqual(json(A.pesos(NOVOS)), json(NOVOS));
  assert.deepStrictEqual([A.MAX_KG_PALETE, A.MAX_KG_BANDEJA], [5000, 500], 'o teto: o mesmo do quadro da tela');
  assert.strictEqual(A.pesos({ palete: Object.assign({}, NOVOS.palete, { 2: 5001 }), bandeja: 40 }), null, '5.001 kg num palete: engano de digitação');
  assert.deepStrictEqual(json(A.pesos({ palete: Object.assign({}, NOVOS.palete, { 2: A.MAX_KG_PALETE }), bandeja: A.MAX_KG_BANDEJA })).bandeja, A.MAX_KG_BANDEJA, 'o teto vale');
  const sem = (k) => { const pl = Object.assign({}, NOVOS.palete); delete pl[k]; return { palete: pl, bandeja: 40 }; };
  for (const x of [null, [], 'x', { palete: NOVOS.palete }, sem('alto'), sem('2'), { palete: Object.assign({}, NOVOS.palete, { 6: 500 }), bandeja: 40 },
    { palete: Object.assign({}, NOVOS.palete, { 3: '850' }), bandeja: 40 }, { palete: Object.assign({}, NOVOS.palete, { 4: 750.5 }), bandeja: 40 },
    { palete: Object.assign({}, NOVOS.palete, { 5: 0 }), bandeja: 40 }, { palete: Object.assign({}, NOVOS.palete, { alto: A.MAX_KG_PALETE + 1 }), bandeja: 40 },
    { palete: NOVOS.palete, bandeja: A.MAX_KG_BANDEJA + 1 }, { palete: NOVOS.palete, bandeja: -1 }, { palete: [1, 2], bandeja: 40 }]) {
    assert.strictEqual(A.pesos(x), null, 'não vale: ' + JSON.stringify(x));
  }
  for (const [pesos, re] of [[[], /formato desconhecido/], ['x', /formato desconhecido/], [{ palete: NOVOS.palete }, /limites de peso inválidos/], [sem('5'), /limites de peso inválidos/]]) {
    fs.writeFileSync(ARQ, JSON.stringify({ pesos }));
    const r = A.ler();
    assert.ok(r.ok === false && re.test(r.erro), JSON.stringify(pesos) + ' → ' + JSON.stringify(r));
  }
  fs.writeFileSync(ARQ, JSON.stringify({ pesos: {} }));
  assert.deepStrictEqual(A.ler().ajustes.pesos, {}, 'vazio: os do código');
  fs.writeFileSync(ARQ, JSON.stringify({ pesos: NOVOS }));
  const lido = A.ler().ajustes;
  assert.deepStrictEqual(json(lido.pesos), json(NOVOS));
  assert.deepStrictEqual(A.gravar(lido), { ok: true });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(ARQ, 'utf8')).pesos, json(NOVOS), 'gravar leva os limites');

  /* ═══ B ═══ */
  limpar();
  assert.deepStrictEqual(json(P.limitesPeso()), { ok: true, limites: json(CODIGO), mudado: false }, 'sem mudança: os do código');
  let r = P.mudar({ acao: 'peso', limites: NOVOS }, 'chefe', T0);
  assert.deepStrictEqual(json(r), { ok: true, acao: 'peso', codigo: 'peso', limites: json(NOVOS), saiu: [], entrou: [] });
  assert.deepStrictEqual(json(P.limitesPeso()), { ok: true, limites: json(NOVOS), mudado: true, por: 'chefe', em: new Date(T0).toISOString() }, 'quem lê já vê, com quem mudou');
  assert.strictEqual(JSON.stringify(P.ruas()), base, 'o limite não mexe na planta');
  assert.deepStrictEqual(json(A.ler().ajustes.historico), [{ em: new Date(T0).toISOString(), por: 'chefe', acao: 'peso', codigo: 'peso', de: json(CODIGO), para: json(NOVOS) }]);
  const antes = fs.readFileSync(ARQ, 'utf8');
  r = P.mudar({ acao: 'peso', limites: json(NOVOS) }, 'chefe', T0 + 1000);
  assert.deepStrictEqual([r.ok, r.igual, json(r.limites)], [true, true, json(NOVOS)]);
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'igual: nada gravado');
  for (const limites of [undefined, null, sem('alto'), { palete: NOVOS.palete, bandeja: 0 }, { palete: Object.assign({}, NOVOS.palete, { 2: '1200' }), bandeja: 40 }]) {
    r = P.mudar({ acao: 'peso', limites }, 'chefe', T0 + 2000);
    assert.deepStrictEqual([r.ok, r.status, /um número inteiro de kg/.test(r.erro)], [false, 400, true], JSON.stringify(limites));
  }
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'inválido: nada gravado');
  r = P.mudar({ acao: 'peso', limites: CODIGO }, 'chefe', T0 + 3000);
  assert.deepStrictEqual([r.ok, r.igual], [true, undefined]);
  assert.deepStrictEqual([JSON.parse(fs.readFileSync(ARQ, 'utf8')).pesos, json(P.limitesPeso())], [{}, { ok: true, limites: json(CODIGO), mudado: false }], 'igual ao do código: sai do arquivo');
  assert.deepStrictEqual(A.ler().ajustes.historico.slice(-1)[0].para, json(CODIGO), 'e o histórico diz');
  assert.ok(/editar, novo, tirar, defeito, chapa, marco ou peso/.test(P.mudar({ acao: 'pesar' }, 'chefe', T0).erro));
  fs.writeFileSync(ARQ, '{');
  P.recarregar();
  r = P.mudar({ acao: 'peso', limites: NOVOS }, 'chefe', T0 + 4000);
  assert.deepStrictEqual([r.ok, r.status], [false, 409], 'ilegível: não grava por cima');
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), '{');
  const il = P.limitesPeso();
  assert.deepStrictEqual([il.ok, typeof il.erro, json(il.limites)], [false, 'string', json(CODIGO)], 'ilegível: valem os do código, com o aviso');

  /* ═══ C ═══ a rota */
  limpar();
  const rotas = require('../lib/checkout/rotas-enderecos');
  const rodar = async (souAdmin, metodo, caminho, corpo) => {
    let saida = null;
    const h = rotas.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => ({ nome: 'quem' }) }, souAdmin === undefined ? {} : { souAdmin }));
    await h({ headers: {} }, {}, new URL('http://h' + caminho), metodo);
    return saida;
  };
  let s = await rodar(() => false, 'POST', '/x/enderecos-planta-mudar', { acao: 'peso', limites: NOVOS });
  assert.deepStrictEqual([s.st, s.obj.ok, P.limitesPeso().mudado], [403, false, false], 'o estoquista não muda');
  s = await rodar((nome) => nome === 'quem', 'POST', '/x/enderecos-planta-mudar', { acao: 'peso', limites: NOVOS });
  assert.deepStrictEqual([s.st, s.obj.ok, json(s.obj.limites), P.limitesPeso().por], [200, true, json(NOVOS), 'quem'], 'o admin muda');
  s = await rodar((nome) => nome === 'quem', 'POST', '/x/enderecos-planta-mudar', { acao: 'peso', limites: { palete: NOVOS.palete, bandeja: 'muito' } });
  assert.strictEqual(s.st, 400);
  s = await rodar(() => false, 'GET', '/x/enderecos-planta');
  assert.deepStrictEqual([s.st, json(s.obj.limites_peso.limites), s.obj.limites_peso.mudado], [200, json(NOVOS), true], 'a planta da tela leva os limites');

  /* ═══ D ═══ o relatório */
  assert.strictEqual(PS.limitesDe(null), PS.LIMITES);
  assert.strictEqual(PS.limitesDe({ palete: NOVOS.palete }), PS.LIMITES, 'metade: os do código');
  assert.strictEqual(PS.limitesDe({ palete: Object.assign({}, NOVOS.palete, { 3: 0 }), bandeja: 40 }), PS.LIMITES);
  assert.deepStrictEqual(json(PS.limitesDe(NOVOS)), json(NOVOS));
  const pal = { codigo: 'A-01', tipo: 'palete', niveis: 7, aptos: 2 }, est = { codigo: 'A-02', tipo: 'estante', niveis: 4, aptos: 2 };
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map((n) => PS.limite(pal, n, NOVOS) && PS.limite(pal, n, NOVOS).kg), [null, 1100, 850, 750, 650, 500, 500]);
  assert.deepStrictEqual([PS.limite(est, 2, NOVOS), PS.limite(pal, 2).kg], [{ kg: 40, por: 'bandeja' }, 1300], 'sem os do painel: os do código');
  const ruas = [{ rua: 'A', impar: [pal], par: [est] }];
  const ix = INV.indexar([
    { sku: 'X', kg: 10, locais: [{ endereco: 'A-01-02-01', qtd: 115 }, { endereco: 'A-02-01-01', qtd: 4 }] },
    { sku: 'Y', kg: 2.5, locais: [{ endereco: 'A-01-02-01', qtd: 4 }] },
    { sku: 'Z', locais: [{ endereco: 'A-01-02-01', qtd: 3 }], kg: null, empresa: 'good', empresa_nome: 'GOOD' }]);
  const doCodigo = PS.analisar(ruas, ix), doPainel = PS.analisar(ruas, ix, { limites: NOVOS });
  /* 115 × 10 + 4 × 2,5 = 1.160 (e o Z sem peso: pelo menos) — abaixo de 1.300, acima de 1.100 */
  assert.deepStrictEqual([doCodigo.acima.length, doPainel.acima.map((x) => [x.codigo, x.kg, x.limite, x.completo])], [0, [['A-01-02-01', 1160, 1100, false]]], 'o que passou muda com o limite');
  assert.deepStrictEqual([doCodigo.limites, json(doPainel.limites), doPainel.bandeja.limite, doPainel.perto.map((x) => x.codigo)], [PS.LIMITES, json(NOVOS), 40, ['A-02-01']], 'a bandeja: 40 de 40 está perto');
  assert.strictEqual(PS.textoLimites(NOVOS), 'Os limites: porta-palete, por palete, o chão sem limite, o nível 02 até 1.100 kg, o 03 até 850 kg, o 04 até 750 kg, o 05 até 650 kg e do 06 pra cima até 500 kg; estante, até 40 kg por bandeja');
  assert.ok(PS.textoLimites().includes('o nível 02 até 1.300 kg') && PS.textoLimites().includes('até 50 kg por bandeja'), 'sem os do painel: os do código');
  const notas = PS.notasHtml(doPainel, { limites: NOVOS, limitesInfo: { mudado: true, por: 'Diego' } });
  assert.ok(notas.includes('o nível 02 até 1.100 kg') && notas.includes('(mudados no painel por Diego)') && notas.includes('quantidade contada nela'), notas);
  assert.ok(!PS.notasHtml(doCodigo, {}).includes('mudados no painel'));
  const f = PS.formLimitesHtml(NOVOS);
  assert.deepStrictEqual(['2', '3', '4', '5', 'alto', 'bandeja'].map((k) => (new RegExp('data-lim="' + k + '" value="(\\d+)"').exec(f) || [])[1]), ['1100', '850', '750', '650', '500', '40'], 'o quadro abre com os que valem');
  assert.ok(f.includes('max="500"') && f.includes('max="5000"'));
  assert.deepStrictEqual(json(PS.lerForm({ 2: ' 1100', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '40 ' })), { ok: true, limites: json(NOVOS) });
  for (const [v, re] of [[{ 2: '1100', 3: '8,5', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /^Nível 03/], [{ 2: '', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /^Nível 02/],
    [{ 2: '1100', 3: '850', 4: '750', 5: '650', alto: '0', bandeja: '40' }, /^Nível 06 pra cima/], [{ 2: '1100', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '501' }, /^Bandeja.*de 1 a 500/],
    [{ 2: '5001', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /de 1 a 5\.000/], [{ 2: '1100', 3: '850.5', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /^Nível 03/], [{ 2: '1e3', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /^Nível 02/],
    [{ 2: '-5', 3: '850', 4: '750', 5: '650', alto: '500', bandeja: '40' }, /^Nível 02/], [null, /^Nível 02/]]) {
    const l = PS.lerForm(v);
    assert.ok(l.ok === false && re.test(l.erro), JSON.stringify(v) + ' → ' + JSON.stringify(l));
  }

  /* ═══ E ═══ a conta da posição: o que foi CONTADO ali × o peso de uma peça */
  assert.deepStrictEqual(doPainel.acima[0].conta, [{ sku: 'X', nome: null, qtd: 115, kg: 10, empresa_nome: null }, { sku: 'Y', nome: null, qtd: 4, kg: 2.5, empresa_nome: null }, { sku: 'Z', nome: null, qtd: 3, kg: null, empresa_nome: 'GOOD' }], 'o mais pesado primeiro; o sem peso no fim');
  const lista = PS.acimaHtml(doPainel, '/g');
  assert.ok(lista.includes('<details class="pw-conta"><summary>a conta</summary>'), lista);
  assert.ok(lista.includes('<li><b>X</b> · 115 contadas × 10 kg = <b>1.150 kg</b></li>'), lista);
  assert.ok(lista.includes('<li><b>Y</b> · 4 contadas × 2,5 kg = <b>10 kg</b></li>'), lista);
  assert.ok(lista.includes('<li><b>Z</b> <small>GOOD</small> · 3 contadas × <i>sem peso no Bling</i></li>'), lista);
  assert.ok(PS.acimaHtml(PS.analisar(ruas, INV.indexar([{ sku: '<b>', kg: 30, locais: [{ endereco: 'A-02-01-01', qtd: 2 }] }]), { limites: NOVOS })).includes('<b>&lt;b&gt;</b> · 2 contadas'), 'o SKU escapado');

  /* ═══ F ═══ a trava */
  assert.deepStrictEqual([T.unidade(pal, 'A-01-02-01', NOVOS).limite, T.unidade(pal, 'A-01-02-01').limite], [{ kg: 1100, por: 'palete' }, { kg: 1300, por: 'palete' }]);
  assert.deepStrictEqual(T.unidade(est, 'A-02-03-02', NOVOS).limite, { kg: 40, por: 'bandeja' });
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/rotas-galpao-local.js'), 'utf8');
  assert.ok(/lims = require\('\.\.\/galpao-planta'\)\.limitesPeso\(\)\.limites/.test(fonte) && fonte.includes(".unidade(pr, para, lims)"), 'o ➡️ Mover e o 📥 Guardar leem os limites do painel');

  limpar();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — ⚖️ os limites de peso digitados no painel (só o admin, o conjunto inteiro, kg inteiros; igual ao do código sai do arquivo; ilegível = os do código com o aviso) valem no relatório e na trava; a conta de cada posição é a quantidade contada ali × o peso de uma peça do Bling');
})().catch((e) => { console.error(e); process.exit(1); });
