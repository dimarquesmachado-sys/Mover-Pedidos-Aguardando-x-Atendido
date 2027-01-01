'use strict';
/* 01/01/2027 — GPT GD07 (docs/AUDITORIA-GPT-2027-01.md, D07): às 21h de São Paulo (virada do dia em UTC) o filtro "Semana" do dashboard trocava de fonte — dos dados do dia pro histórico — e os números mudavam
   sem ninguém mexer. E o servidor podava o arquivo do dia com a mesma conta em UTC: consertar só a tela faria sumir, das 21h à meia-noite, o 1º dia da semana (a venda do Full, que ninguém bipa, só existe ali).
   A. a tela (função de PRODUÇÃO, nas três empresas); B. a coleta do dia de verdade; C. as duas concordam em todo horário. */
const assert = require('assert'), path = require('path'), T = require('./_tela-empresa');
const Real = Date; let agora = 0; const relogio = (iso) => { agora = Real.parse(iso); };
global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(agora || Real.now()); } static now() { return agora || Real.now(); } };
const trecho = (h, de, ate) => { const a = h.indexOf(de), b = h.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return h.slice(a, b); };
const MOMENTOS = [];   /* [o instante, o dia em São Paulo, o 1º dia da semana] — no meio do mês, na virada do mês e na do ano */
for (const [dia, seguinte, semana, semanaS] of [['2026-12-10', '2026-12-11', '2026-12-04', '2026-12-05'], ['2026-11-30', '2026-12-01', '2026-11-24', '2026-11-25'], ['2026-12-31', '2027-01-01', '2026-12-25', '2026-12-26'], ['2027-02-28', '2027-03-01', '2027-02-22', '2027-02-23']])
  for (const [h, d, s] of [['12:00:00', dia, semana], ['20:59:59', dia, semana], ['21:00:00', dia, semana], ['23:59:59', dia, semana]]) MOMENTOS.push([dia + 'T' + h + '-03:00', d, s]), h === '23:59:59' && MOMENTOS.push([seguinte + 'T00:00:00-03:00', seguinte, semanaS]);

const poda = async (iso, dias) => {
  relogio(iso); const F = '/c/_vendas_dia.json', disco = { [F]: Object.fromEntries(dias.map((d, i) => ['k' + i, { id: i, numero: 100 + i, data: d, total: 10, det: 1, marketplace: 'outro', situacao: 'Atendido' }])) }, _log = console.log;
  const vs = require('../lib/checkout/vendas-dia').criarVendasSyncDaEmpresa('girassol', { mlTokenManager: () => ({ garantirTokenML: async () => null }), fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }), deps: () => ({ CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', LOJA_MKT: {}, path, _vsy: {}, _inferCanal: () => 'outro', json: () => {}, _faseDireta: async () => {}, buscarDevolucoesML: async () => [],
    nfDoPedido: async () => null, magaluFreteProvisorio: async () => null, magaluFreteSkuGravar: () => {}, pescarDadosML: async () => null, readJson: (p, d0) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : d0), writeJson: (p, x) => { disco[p] = JSON.parse(JSON.stringify(x)); return true; }, blingGet: async () => ({ ok: true, data: { data: [] } }) }) });
  console.log = () => {}; try { await vs(); } finally { console.log = _log; } return Object.values(disco[F]).map((v) => v.data).sort();
};
const menos = (d, n) => new Real(Real.parse(d + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);

(async () => {
  const telas = ['girassol', 'good', 'ambtotal'].map((emp) => { const h = T.telaDaEmpresa(emp); return [emp, new Function(trecho(h, 'const hojeSP = ', '\nconst dtBR') + '\n' + trecho(h, 'const HIST_JANELA_DIAS', '\nlet _histFresh') + '\nlet _perAnterior, pDe, pAte;\n' + trecho(h, 'function intervaloDe(periodo){', "  else if(periodo==='30')") + ' return {de, ate}; }\nreturn { precisaHistorico, intervaloDe, hojeSP };')()]; });
  for (const [iso, hoje, semana] of MOMENTOS) {
    relogio(iso);
    for (const [emp, t] of telas) { const iv = t.intervaloDe('7'); assert.deepStrictEqual([t.hojeSP(), iv.de, iv.ate], [hoje, semana, hoje], emp + ' ' + iso);
      assert.deepStrictEqual([t.precisaHistorico(iv.de), t.precisaHistorico(hoje), t.precisaHistorico(menos(semana, 1))], [false, false, true], emp + ' ' + iso + ': a semana inteira sai dos dados do dia; um dia antes, do histórico'); }
    /* o servidor guarda exatamente a semana: o 1º dia dela fica, o anterior sai */
    assert.deepStrictEqual(await poda(iso, [menos(semana, 2), menos(semana, 1), semana, menos(hoje, 1), hoje]), [semana, menos(hoje, 1), hoje], iso + ': a coleta do dia podou diferente do que a tela espera');
  }
  console.log('ok — a "Semana" não troca de fonte às 21h: a tela e a coleta do dia contam os mesmos dias, os de São Paulo (20h59, 21h, 23h59 e meia-noite, na virada do dia, do mês e do ano)');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
