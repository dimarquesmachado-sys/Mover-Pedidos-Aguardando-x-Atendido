'use strict';
/* 01/01/2027 — GPT GD02 (docs/AUDITORIA-GPT-2027-01.md, D02): na Análise de vendas, "Lucro (1)" mostrava uma venda e o Excel baixava DUAS, com a devolvida levando a margem dela: somar a coluna dobrava
   o lucro. A venda que não aconteceu (cancelada, devolvida inteira, indenizada) não tem número em lugar nenhum da Análise: contador, filtro, resumo, tabela, cartões e planilha leem a mesma conta.
   Roda as funções de PRODUÇÃO da tela gerada de cada empresa (calcPL, renderAnalise e baixarCSV), com os dados de mentira do roteiro do GPT. */
const assert = require('assert'), vm = require('vm'), T = require('./_tela-empresa');
const DIA = '2026-12-10', trecho = (h, de, ate) => { const a = h.indexOf(de), b = h.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return h.slice(a, b); };
const copia = (x) => JSON.parse(JSON.stringify(x));   /* (o que vem do contexto do vm tem outro Array) */
const COL = { pedido: 3, situacao: 9, skus: 10, unidades: 11, nf: 12, mc: 21, pct: 22 }, NUMEROS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

function tela(emp, vendas, o) {
  const html = T.telaDaEmpresa(emp), els = {}, el = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', style: {}, dataset: {}, options: [], querySelectorAll: () => [], insertAdjacentHTML: () => {}, addEventListener: () => {}, classList: { add() {}, remove() {}, toggle() {} } });
  const sai = { cards: null, linhas: null, cab: null, alertas: [] };
  const amb = Object.assign({ HIST: null, HLIN: null, DADOS: vendas.filter((v) => !v.sintetico), SINT: vendas.filter((v) => v.sintetico), CFG: { taxas: { ml: 10 }, aliquotas: { '2026-12': 10 }, flex: {} }, DEFAULT_ALIQ: {}, SKUINFO: {}, _plMLFee: {}, _anTried: {}, _nomesErro: '', _anLP: [], _anLoading: false, _anMudouMM: false,
    anPer: 'dia', anCanal: '', anPage: 0, anLP: '', anAg: true, anSku: '', anPDe: '', anPAte: '', _perAnterior: null, MOD: '/x', EMPRESA: emp, console, setTimeout: () => 0, clearTimeout: () => {}, Date, Math, JSON, Number, String, Set, Map, Object, Array, isFinite, encodeURIComponent,
    N: (x) => String(x), BRL: (v) => 'R$ ' + Number(v).toFixed(2), esc: (x) => String(x == null ? '' : x), tMs: () => 0, hojeSP: () => DIA, spDate: () => DIA, diaVenda: () => DIA, dtBR: () => '10/12 10:00', canalKey: (k) => k, nomeCanal: (k) => k, ehFantasmaReg: () => false, selAtiva: () => false,
    fetch: async () => ({ ok: false, json: async () => null }), window: {}, document: { getElementById: el, querySelectorAll: () => [] }, $: el, alert: (x) => sai.alertas.push(x), baixarPlanilha: (nome, cab, l) => { sai.cab = copia(cab); sai.linhas = copia(l); }, notaBateCard: () => '', garantirNomes: () => {}, renderCardsVenda: (l) => { sai.cards = copia(l); },
    estiloLinha: () => '', linkMkt: () => '', blingId: () => null, freteAguardandoTexto: () => ({ aviso: '', mc: '' }), nomesMudamMadeira: () => false }, o);
  vm.createContext(amb);
  /* as duas peças inteiras (como a tela as recebe) e o nome da situação */
  const ler = (n) => require('fs').readFileSync(require('path').join(__dirname, '..', 'lib/checkout/painel', n), 'utf8');
  for (const n of ['dashboard-analise.js', 'dashboard-conta-do-pedido.js']) assert.ok(html.includes(ler(n).slice(0, 400)), emp + ': a tela gerada não traz a peça ' + n);
  vm.runInContext(require('./_imposto-da-tela') + trecho(html, 'const _aliqHerdadas', 'const NOME_CANAL') + trecho(html, 'const flexDe = ', '\n};') + '\n};\n' + trecho(html, 'function rotuloFora(h){', '\nfunction prepararVendas(') + '\n' + ler('dashboard-conta-do-pedido.js') + '\n' + ler('dashboard-analise.js'), amb);
  return { amb, els, sai, pintar: () => vm.runInContext('renderAnalise()', amb), baixar: () => vm.runInContext('baixarCSV()', amb) };
}
const venda = (numero, o) => Object.assign({ id: numero, numero, marketplace: 'shopee', valor: 100, conferido_em: DIA, venda_dia: DIA, itens: [{ sku: 'SK-' + numero, qtd: 2, valor_total: 100, custo: 20 }], taxa_mkt: 12, frete_mkt: 1 }, o);

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const ativa = venda('ATIVA'), prejuizo = venda('PREJ', { itens: [{ sku: 'SK-PREJ', qtd: 1, valor_total: 100, custo: 95 }] }), parcial = venda('PARCIAL', { devolucao: 1, dev_aberta: 1, _sit: 'Atendido' });
    const fora = [venda('DEVOL', { _cancelado: true, _sit: 'Devolvida na Shopee' }), venda('CANC', { _cancelado: true, _sit: 'Atendido', frete_recebido: 9 }), venda('CPREJ', { _cancelado: true, _sit: 'Cancelado', itens: [{ sku: 'X', qtd: 1, valor_total: 100, custo: 95 }] }), venda('SINT', { _cancelado: true, _sit: 'Cancelado', sintetico: true, conferido_em: null })];
    const t = tela(emp, [ativa, prejuizo, parcial].concat(fora));
    const chips = () => { const h = t.els.anLPChips.innerHTML; return [/Lucro \((\d+)\)/.exec(h)[1], /Preju[^(]*\((\d+)\)/.exec(h)[1]].map(Number); }, pedidos = (l) => l.map((x) => x[COL.pedido]).sort();
    /* o filtro: o arquivo tem exatamente o que o contador diz */
    for (const [filtro, quem] of [['lucro', ['ATIVA', 'PARCIAL']], ['prej', ['PREJ']]]) {
      t.amb.anLP = filtro; t.pintar(); await t.baixar();
      assert.deepStrictEqual([pedidos(t.sai.linhas), chips()], [quem, [2, 1]], emp + ' ' + filtro); assert.deepStrictEqual(t.sai.cards.map((x) => x.numero).sort(), quem, emp + ': os cartões do celular'); assert.match(t.els.anInfo.textContent, new RegExp('de ' + quem.length + ' venda'));
    }
    /* "Todos": a desfeita aparece, com a situação e o SKU, sem número pra somar */
    t.amb.anLP = ''; t.pintar(); await t.baixar(); const l = t.sai.linhas, acha = (n) => l.find((x) => x[COL.pedido] === n), soma = (c) => l.reduce((s, x) => s + (Number(x[c]) || 0), 0), cents = (v) => Math.round(v * 100) / 100;
    assert.strictEqual(l.length, 7); assert.deepStrictEqual(t.sai.cab.map((c, i) => [i, c]).filter(([i]) => Object.values(COL).includes(i)).map(([, c]) => c), ['Pedido', 'Situacao', 'SKUs', 'Unidades', 'Venda NF', 'Margem de contribuicao', 'MC %']);
    for (const [n, sit] of [['DEVOL', 'DEVOLVIDA'], ['CANC', 'CANCELADA'], ['CPREJ', 'CANCELADA'], ['SINT', 'CANCELADA']]) { const x = acha(n); assert.deepStrictEqual([x[COL.situacao], !!x[COL.skus], NUMEROS.map((c) => x[c]).filter((v) => v !== '')], [sit, true, []], emp + ' ' + n); }
    const a = acha('ATIVA'); assert.ok(a[COL.mc] > 0 && a[COL.nf] === 100 && a[COL.unidades] === 2 && a[COL.situacao] === 'bipada', JSON.stringify(a)); assert.ok(acha('PARCIAL')[COL.mc] > 0, 'a devolução em andamento segue com os números');
    /* somar a coluna dá o que o resumo da tela mostra */
    assert.deepStrictEqual([soma(COL.unidades), soma(COL.nf)], [5, 300]); const mc = /M\.C\.<\/div><div[^>]*>R\$ (-?[\d.]+) <span[^>]*>\((\d+)\/(\d+) c\/ margem/.exec(t.els.anResumo.innerHTML); assert.ok(mc, t.els.anResumo.innerHTML.slice(0, 400)); assert.deepStrictEqual([Number(mc[1]), mc[2], mc[3]], [cents(soma(COL.mc)), '3', '3']);
    /* os cartões e a tabela: sem número na desfeita */
    for (const c of t.sai.cards.filter((x) => x.cancelado)) assert.deepStrictEqual([c.venda, c.custo, c.mc, c.desp, c.pc], [null, null, null, null, null], emp + ' ' + c.numero); assert.ok(!/frete recebido/.test(t.sai.cards.find((x) => x.numero === 'CANC').despDet), 'nem na explicação das taxas');
    const linhaDe = (n) => { const h = Object.values(t.els).map((e) => e.innerHTML).find((x) => x.includes('SK-ATIVA') && x.includes('<tr')); assert.ok(h, 'não achei a tabela'); return h.split('<tr').find((x) => x.includes('>' + n + '<')); };
    assert.ok(/✕/.test(linhaDe('CANC')) && !/R\$/.test(linhaDe('CANC')), emp + ': a linha da cancelada mostra número: ' + linhaDe('CANC').slice(0, 900)); assert.ok(/R\$ 100\.00/.test(linhaDe('ATIVA')));
    /* só desfeitas no filtro: nada pra baixar */
    const s = tela(emp, fora, { anLP: 'lucro' }); s.pintar(); await s.baixar(); assert.deepStrictEqual([s.sai.linhas, s.sai.alertas], [null, ['sem vendas no filtro atual']]);
  }
  console.log('ok — na Análise, a venda desfeita não tem número: o Excel traz o que o filtro conta, e somar a coluna dá o que a tela mostra');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
