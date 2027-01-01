'use strict';
/* 01/01/2027 — GPT GW09: O "NUNCA SAIU" DE PRODUTO QUE SAIU. Uma separação de 31/12 gravada sem a posição sumia da conta do 🧊 parado: o
   aviso dizia "1 saída ilegível", e a planilha carimbava "nunca saiu" e 27 dias no produto separado ontem.

   O que se prova, no código de produção (o arquivo do histórico → a rota → o relatório → a planilha):
     A  o leitor entrega a linha sem a posição (`incompletas`), com o código de HOJE do produto; a que nem abre continua só contada;
     B  a soma: o que a linha incompleta prova (o produto, o dia, a quantidade) — e ela não vira saída de posição nenhuma;
     C  o relatório: o produto dela conta como saído; sem o dia, sai do parado; sem a quantidade, sai da cobertura; a que não diz o
        produto deixa o "nunca saiu" daquela empresa como "não se sabe" — e só dela. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const H = require('../lib/galpao-historico'), G = require('../lib/galpao-saidas'), RR = require('../lib/checkout/rotas-galpao-relatorios');
const R = require('../lib/checkout/painel/relatorio-parado-galpao'), INV = require('../lib/checkout/painel/inventario-galpao');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parado-incompleta-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const AGORA = Date.parse('2027-01-01T15:00:00Z'), ONTEM = '2026-12-31T15:00:00.000Z';
const sep = (sku, quando, o) => Object.assign({ tipo: 'separacao', lista: 'L1', sku, chave: sku, quando, quem: 'lucas' }, o);
const na = (endereco, antes, depois) => ({ celulas: [{ endereco, antes, depois }] });
const gravar = (nome, linhas) => { const a = path.join(tmp, nome); fs.writeFileSync(a, linhas.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n'); return H.criar({ arquivo: a }); };

/* ═══ A — o leitor ═══ */
{ const h = gravar('a.jsonl', [
    sep('VELHO', '2026-12-10T12:00:00.000Z', { qtd: 1 }),                                             /* sem a posição, com o código de antes da troca */
    { tipo: 'sku', sku: 'NOVO', chave: 'NOVO', de_sku: 'VELHO', quando: '2026-12-11T12:00:00.000Z', celulas: [] },
    sep('KJ', '2026-12-12T12:00:00.000Z', Object.assign({ qtd: 2 }, na('A-01-01-01', 10, 8))),
    sep('VELHO', '2026-12-20T12:00:00.000Z', { qtd: 3 }),                                             /* o código velho dado DEPOIS a outro produto */
    '{"tipo":"separacao","sku":"CORT', { tipo: 'mover', sku: 'KJ', quando: ONTEM }, { sku: 'SEM-TIPO', quando: ONTEM } ]);
  const v = h.varrer({ tipos: ['separacao'], codigoDeHoje: (s) => s });
  assert.deepStrictEqual([v.linhas.map((l) => l.sku), v.descartadas, v.incompletas.map((l) => [l.sku, l.chave, l.qtd])], [['KJ'], 4, [['NOVO', 'NOVO', 1], ['VELHO', 'VELHO', 3]]],
    'a de antes da troca é do produto de hoje; a de depois, do outro; a cortada, a sem tipo e a de outro tipo não entram nas incompletas');
  assert.deepStrictEqual(h.varrer({ tipos: ['separacao'] }).incompletas.map((l) => l.sku), ['VELHO', 'VELHO'], 'sem o código de hoje, como está gravada');
  assert.deepStrictEqual(h.varrer({ tipos: ['separacao'], desde: '2026-12-15T00:00:00.000Z', codigoDeHoje: (s) => s }).incompletas.map((l) => l.sku), ['VELHO'], 'só as do período');
  assert.ok(!('incompletas' in gravar('b.jsonl', [sep('KJ', ONTEM, Object.assign({ qtd: 2 }, na('A-01-01-01', 10, 8)))]).varrer({ tipos: ['separacao'] })), 'nada incompleto: como sempre'); }

/* ═══ B — a soma ═══ */
{ const s = G.somar([sep('X', '2026-12-30T12:00:00.000Z', { qtd: 2 }), sep('X', ONTEM, {}), sep('X', 'ontem', { qtd: 5 }), sep('X', '2026-12-29T12:00:00.000Z', na('', 9, 5)), { tipo: 'separacao', quando: ONTEM, qtd: 1 }], { id: 'good', nome: 'GOOD' });
  assert.deepStrictEqual([s.saidas, s.ignoradas, s.incompletas], [[], 5, [{ sku: 'X', vezes: 4, unidades: 11, sem_qtd: 1, sem_dia: 1, ultima: ONTEM, empresa: 'good', empresa_nome: 'GOOD' }]], JSON.stringify(s));
  assert.ok(!('incompletas' in G.somar([sep('X', ONTEM, Object.assign({ qtd: 2 }, na('A-01-01-01', 10, 8)))])), 'sem linha incompleta: a resposta de sempre');
  assert.deepStrictEqual(G.juntar([s, { saidas: [], incompletas: [{ sku: 'Y' }] }]).incompletas.map((m) => m.sku), ['X', 'Y'], 'as das duas empresas'); }

/* ═══ C — da gravação à planilha ═══ */
const CASA = { id: 'girassol', nome: 'Girassol' };
const prod = (sku, o) => Object.assign({ sku, nome: sku, custo: 2, locais: [{ endereco: 'A-01-01-01', qtd: 8, contado_em: '2026-12-08T12:00:00Z' }] }, o);
const DELA = { empresa: 'good', empresa_nome: 'GOOD' };
async function rel(minhas, dela, produtos, opc) {
  const h = gravar('m.jsonl', minhas), g = gravar('g.jsonl', dela || []);
  const rota = RR.criar({ prefixo: '/g', json: (r, s, c) => { r.status = s; r.corpo = JSON.parse(JSON.stringify(c)); }, validarSessao: () => ({ nome: 'x' }), souAdmin: () => true,
    marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), empresaId: CASA.id, empresaNome: CASA.nome, agora: () => AGORA, lancamentosDesde: (p) => h.varrer(p),
    vizinha: () => (dela ? { id: 'good', nome: 'GOOD', local: { lancamentosDesde: (p) => g.varrer(p) } } : null) });
  const pedir = async (f) => { const r = {}; await rota({ headers: {} }, r, new URL('http://x/g/galpao-relatorios-saidas' + f), 'GET'); assert.strictEqual(r.status, 200); return r.corpo; };
  const t = await pedir(''), j = await pedir('?dias=30');
  const r = R.montar(require('../lib/galpao-planta').ruas(), INV.indexar(produtos), t, j, Object.assign({ casa: CASA, agora: AGORA, dias: 7 }, opc));
  return { t, j, r, notas: R.notasHtml(r, t, j), csv: R.csv('parados', r.parados), tela: R.tabelaHtml(r, 'parados', null, 50).html };
}
(async () => {
  /* o caso do GPT: a separação de ontem, de 2 unidades, sem a posição */
  let x = await rel([sep('T', ONTEM, { qtd: 2 })], null, [prod('T')]);
  assert.deepStrictEqual([x.t.ignoradas, x.r.total.parados, x.r.total.nunca, x.r.cobertura.map((r) => [r.sku, r.saiu, r.nunca, r.parado])], [1, 0, 0, [['T', 2, false, 1]]], '⚠️ saiu ontem: nem parado, nem "nunca"; e as 2 contam no ritmo');
  assert.ok(x.notas.includes('<b>⚠️ 1 saída incompleta no histórico</b> — diz o produto: ele conta como saído, e só falta a posição, a quantidade ou o dia.</div>') && !/ilegíve/.test(x.notas), x.notas);
  /* faz tempo que saiu: parado, com a data da linha incompleta */
  x = await rel([sep('T', '2026-12-15T12:00:00.000Z', { qtd: 2 }), sep('T', '2026-12-12T12:00:00.000Z', { qtd: 1 })], null, [prod('T')]);
  assert.deepStrictEqual(x.r.parados.map((r) => [r.parado, r.nunca, r.ultima]), [[17, false, '2026-12-15T12:00:00.000Z']], 'a mais nova das duas');
  /* sem o dia: saiu, mas não se sabe quando — fora do parado (nem 27 dias, nem "nunca") */
  x = await rel([sep('T', 'x', { qtd: 2 })], null, [prod('T', { locais: ['A-01-01-01', 'A-03-01-01', 'A-05-01-01'].map((endereco) => ({ endereco, qtd: 1 })) }), prod('OUTRO')]);
  assert.deepStrictEqual([x.r.parados.map((r) => [r.sku, r.nunca]), x.r.espalhados.map((r) => [r.sku, r.nunca, r.parado]), x.r.cobertura.length], [[['OUTRO', true]], [['T', false, null]], 0]);
  assert.ok(x.notas.includes('Sem o dia, 1 produto ficou fora do 🧊 parado e da ⏳ cobertura.'), x.notas);
  /* sem a quantidade: saiu (a data vale), e a cobertura dele não se sabe */
  x = await rel([sep('T', ONTEM, {}), sep('T', ONTEM, Object.assign({ qtd: 2 }, na('A-01-01-01', 10, 8)))], null, [prod('T')]);
  assert.deepStrictEqual([x.r.total.parados, x.r.cobertura.length, x.r.total.semRitmo], [0, 0, 0], 'com uma saída sem a quantidade, o ritmo não se sabe');
  assert.ok(x.notas.includes('Sem a quantidade, 1 ficou fora da ⏳ cobertura.'), x.notas);
  /* a linha que não diz nem o produto (a cortada no meio): o "nunca saiu" da empresa DELA não é garantido — o da outra, sim */
  x = await rel([sep('Z', ONTEM, { qtd: 1 }), '{"tipo":"separacao","sku":"T'], [], [prod('T'), prod('V', DELA)]);
  const por = Object.fromEntries(x.r.parados.map((r) => [r.empresa, r]));
  assert.deepStrictEqual([por.girassol.nunca, por.girassol.parado, por.good.nunca, x.r.total.nunca], [null, 27, true, 1], 'o da Girassol não se sabe; o da GOOD nunca saiu');
  assert.ok(/^T;T;Girassol;.*;não se sabe \(há saída sem o produto no histórico\);/m.test(x.csv) && /^V;V;GOOD;.*;27;sim;/m.test(x.csv), x.csv);
  assert.ok((x.tela.match(/27\+ dias/g) || []).length === 2, 'sem data de saída, "27+ dias" nos dois');
  assert.ok(x.notas.includes('<b>⚠️ 1 saída ilegível</b> — ficou fora da conta: o histórico não diz nem o produto. Por isso o &quot;nunca saiu&quot; não é garantido.</div>') && x.notas.includes('1 saída incompleta'), x.notas);
  /* só a GOOD escolhida: o que falta é o dela, não o da Girassol */
  x = await rel(['{"tipo":"separacao","sku":"T'], [sep('V', ONTEM, { qtd: 1 })], [prod('T'), prod('V', DELA)], { empresa: 'good' });
  assert.deepStrictEqual([x.r.meias.comProduto, x.r.meias.semProduto, x.r.parados.length], [1, 0, 0]);
  /* o mesmo código nas duas empresas: a saída é do produto da empresa que a registrou */
  x = await rel([], [sep('T', ONTEM, { qtd: 1 })], [prod('T'), prod('T', DELA)]);
  assert.deepStrictEqual(x.r.parados.map((r) => [r.empresa, r.nunca]), [['girassol', true]], 'a da GOOD saiu; a da Girassol, não');
  /* o histórico inteiro: nada muda e nenhuma nota a mais */
  x = await rel([sep('T', ONTEM, Object.assign({ qtd: 2 }, na('A-01-01-01', 10, 8)))], null, [prod('T'), prod('OUTRO')]);
  assert.deepStrictEqual([x.r.parados.map((r) => [r.sku, r.nunca]), x.r.meias, /⚠️/.test(x.notas)], [[['OUTRO', true]], { comProduto: 0, semProduto: 0, semDia: 0, semQtd: 0 }, false]);
  console.log('ok — 🧊 parado: a saída sem a posição prova que o produto saiu (com o código de hoje, na empresa dela); sem o dia, fora do parado; sem a quantidade, fora da cobertura; a que não diz o produto deixa o "nunca saiu" daquela empresa como "não se sabe"');
})().catch((e) => { console.error(e); process.exit(1); });
