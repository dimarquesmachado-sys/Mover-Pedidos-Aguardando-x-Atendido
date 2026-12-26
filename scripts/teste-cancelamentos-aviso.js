'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 26/12/2026 — o aviso amarelo de cancelamentos do dashboard: dia sem venda não é falha, e a frase é pra quem não conhece o sistema.
   A coleta (lib/checkout/vendas-dia) só marca a leitura quando o Bling mandou a lista até o fim; a rota (`/status-mkt`) está provada em
   scripts/teste-status-mkt-sem-base.js; aqui, a coleta de produção com um Bling de mentira, as frases e a tela. */
const assert = require('assert'), path = require('path'), vm = require('vm');
const A = require('../lib/checkout/cancelamentos-aviso');
const { criarVendasSyncDaEmpresa } = require('../lib/checkout/vendas-dia');
const calado = console.log; const linha = (id) => ({ id, numero: id, numeroLoja: 'LU-' + id, data: new Date().toISOString().slice(0, 10), total: 10, loja: { id: 3 }, situacao: { id: 6 }, contato: {} });
async function coletar(bling, disco) {
  disco = disco || {}; const naoVem = async () => null;
  const d = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', LOJA_MKT: { 3: 'magalu' }, path, _vsy: {}, _inferCanal: () => 'outro', json: () => {}, _faseDireta: naoVem, pescarDadosML: naoVem, buscarDevolucoesML: async () => [], nfDoPedido: naoVem, magaluFreteProvisorio: naoVem, magaluFreteSkuGravar: () => {}, magaluFreteSkuSanear: () => {},
    readJson: (p, def) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : def), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); return true; },
    blingGet: async (u) => { const m = /pagina=(\d+)&/.exec(u); return m ? bling(Number(m[1])) : { ok: false }; } };
  console.log = () => {};
  try { await criarVendasSyncDaEmpresa('girassol', { mlTokenManager: () => ({ garantirTokenML: async () => null }), deps: () => d, fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }) })(); } finally { console.log = calado; }
  return A.ultimaLeitura('/c', d.readJson);
}
const ok = (l) => ({ ok: true, data: { data: l } }), cem = (de) => Array.from({ length: 100 }, (_, i) => linha(de + i));

(async () => {
  /* a coleta: só marca o que leu até o fim */
  let l = await coletar(() => ok([])); assert.ok(l && l.vendas === 0 && Date.now() - Date.parse(l.em) < 60000, 'dia sem venda: ' + JSON.stringify(l));
  { const dia = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); assert.deepStrictEqual([l.de, l.ate], [dia(-3), dia(1)], 'os dias que pediu ao Bling'); assert.deepStrictEqual([[dia(0), dia(0)], [dia(-3), dia(1)], [dia(-4), dia(0)], [dia(0), dia(2)]].map((p) => A.cobre(l, p[0], p[1])), [true, true, false, false]); }
  assert.strictEqual((await coletar(() => ok([linha(1), linha(2)]))).vendas, 2);
  assert.strictEqual((await coletar((p) => ok(p === 1 ? cem(1) : [linha(500)]))).vendas, 101); assert.strictEqual((await coletar((p) => ok(p === 1 ? cem(1) : []))).vendas, 100);
  assert.strictEqual(await coletar((p) => ok(cem(p * 100))), null, 'parou no teto de 20 páginas: não leu até o fim');
  for (const [rot, b] of [['o Bling recusou', () => ({ ok: false, status: 429 })], ['sem resposta', () => null], ['corpo sem a lista', () => ({ ok: true, data: {} })], ['corpo torto', () => ({ ok: true, data: { data: null } })], ['a 2ª página falhou', (p) => (p === 1 ? ok(cem(1)) : { ok: false })], ['estourou', () => { throw new Error('caiu'); }]]) assert.strictEqual(await coletar(b), null, rot);
  const velha = { em: '2026-12-26T12:44:20.998Z', vendas: 0, de: '2026-12-23', ate: '2026-12-27' }; assert.deepStrictEqual(await coletar(() => ({ ok: false }), { '/c/_vendas_dia_lida.json': velha }), velha, 'a leitura que falhou não apaga a última boa');
  assert.strictEqual((await coletar(() => ok([]), { '/c/_vendas_dia.json': { 9: { id: 9, numero: 9, data: '2026-12-20' } } })).vendas > 0, true, 'a venda que já estava na lista conta');

  /* as frases */
  assert.strictEqual(A.fraseSemLista(velha), 'Cancelamentos não conferidos: não consegui ler as vendas no Bling (a última leitura boa foi em 26/12 às 09:44). Tento de novo sozinho a cada 5 minutos.', 'hora de Brasília');
  assert.deepStrictEqual([[], ['magalu'], ['ml', 'mercadolivre'], ['madeira', 'leroy', 'shein', 'olist'], ['outro', 'zzz']].map((c) => (/vendas de (.*)\. A varredura/.exec(A.fraseCanais(c)) || ['', ''])[1]), ['', 'Magalu', 'Mercado Livre', 'Madeira Madeira, Leroy Merlin, Shein e Olist', 'outros canais']);
  const agora = Date.parse('2026-12-26T13:00:00Z'); assert.deepStrictEqual([null, velha, { em: velha.em, vendas: 1 }].map((x) => A.semVendaDeVerdade(x, agora)), [false, true, false]); assert.strictEqual(A.semVendaDeVerdade(velha, Date.parse(velha.em) + A.VALE_MS), false);

  /* a tela: a frase vem pronta, uma caixa só; dia sem venda não tem caixa */
  const tela = require('./_tela-empresa').telaDaEmpresa('girassol'), ini = tela.indexOf('async function checarCancelados('), fim = tela.indexOf('\n}\n', ini) + 3; assert.ok(ini > 0 && fim > ini);
  const pinta = async (d) => { const g = { MOD: '', fetch: async (u) => ({ json: async () => (/status-mkt/.test(u) ? d : null) }), intervalo: () => ({ de: 'a', ate: 'b' }), esc: (x) => String(x).replace(/</g, '&lt;'), alert: () => {}, pintarAvisoMkt: () => {} }; vm.createContext(g); vm.runInContext('let _stMkt=false,_mktAviso=null;' + tela.slice(ini, fim) + ';globalThis.fim=checarCancelados(true).then(()=>_mktAviso.html)', g); return g.fim; };
  assert.strictEqual(await pinta({ ok: true, sem_vendas: true, canais_checados: ['ml', 'shopee', 'tiktok'], sem_cobertura: [] }), '');
  assert.strictEqual(await pinta({ ok: true, sem_base: true, sem_cobertura: ['ml', 'shopee'], aviso_base: 'Sem <lista>.' }), '<div class="aviso">⚠️ Sem &lt;lista>.</div>');
  assert.strictEqual(await pinta({ ok: true, sem_cobertura: ['magalu'], aviso_canais: 'Falta o Magalu.', aviso_tiktok: null }), '<div class="aviso">⚠️ Falta o Magalu.</div>');
  console.log('ok — aviso de cancelamentos: dia sem venda não avisa, leitura do Bling que falhou avisa em português claro, e só entra canal que tem venda');
  process.exit(0);
})().catch((e) => { console.log = calado; console.error('FALHOU:', e.stack); process.exit(1); });
