'use strict';
/* 01/01/2027 — apoio dos testes que rodam a 📋 Análise de Vendas de PRODUÇÃO (calcPL, renderAnalise e baixarCSV, as duas peças inteiras como a tela gerada de cada empresa as recebe) com vendas de mentira.
   tela(empresa, vendas, o) → { amb: as variáveis da tela, els: os elementos pintados, sai: { cards, linhas e cab do Excel, alertas }, pintar(), baixar(), conta(venda) }. Hoje = 10/12/2026 */
const assert = require('assert'), vm = require('vm'), T = require('./_tela-empresa');
const DIA = '2026-12-10', trecho = (h, de, ate) => { const a = h.indexOf(de), b = h.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return h.slice(a, b); };
const copia = (x) => JSON.parse(JSON.stringify(x));   /* (o que vem do contexto do vm tem outro Array) */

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
  vm.runInContext(trecho(html, 'const _aliqHerdadas', 'const NOME_CANAL') + trecho(html, 'const flexDe = ', '\n};') + '\n};\n' + trecho(html, 'function rotuloFora(h){', '\nfunction prepararVendas(') + '\n' + require('./_imposto-da-tela') + ler('dashboard-conta-do-pedido.js') + '\n' + ler('dashboard-analise.js'), amb);
  return { amb, els, sai, conta: (h) => { amb._h = h; return vm.runInContext('calcPL(_h)', amb); }, pintar: () => vm.runInContext('renderAnalise()', amb), baixar: () => vm.runInContext('baixarCSV()', amb) };
}
module.exports = { tela, DIA };
