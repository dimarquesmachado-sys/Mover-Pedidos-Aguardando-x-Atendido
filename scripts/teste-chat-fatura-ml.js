'use strict';
/* 23/12/2026 — A FATURA DO ML LINHA POR LINHA (lib/checkout/chat-fatura-ml; o dono: "um a um … chegar no centavo e fechar a conta"), com o
   código de produção: soma no centavo por descrição, onde o dashboard conta cada uma, o que ninguém conta aparece primeiro, sem dado não é
   zero, sem número de venda na resposta. As categorias são as que a tela soma de verdade. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const F = require('../lib/checkout/chat-fatura-ml');
const OLHOS = require('../lib/checkout/chat-olhos');
const { validarPeriodo } = require('../lib/checkout/chat-analise');
const { _mlbCategoria } = require('../lib/checkout/ml-tarifa-categoria');

(async () => {
  /* as DESPESAS daqui são as que a tela soma */
  const tela = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8').match(/const soma = ((?:\(c\.\w+\|\|0\)\+?)+);/)[1].match(/c\.(\w+)/g).map((x) => x.slice(2));
  assert.deepStrictEqual(F.DESPESAS.slice().sort(), tela.sort());
  /* e as do pedido são as que a margem lê da fatura */
  const mapa = fs.readFileSync(path.join(__dirname, '..', 'lib', 'ml-billing-mapa.js'), 'utf8').match(/CATS_PEDIDO = new Set\(\[([^\]]+)\]/)[1].match(/\w+/g);
  for (const c of mapa.concat('frete')) { assert.strictEqual(F.onde(c, true), 'ligado_a_uma_venda', c); assert.strictEqual(F.onde(c, false), 'NAO_CONTADO', c + ' sem venda ligada'); }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fatml-')), arq = path.join(dir, '_ml_billing.json');
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const olhos = () => OLHOS.criarOlhos({ hoje: '2026-12-23', empresa: 'x', CACHE_DIR: dir, readJson, writeJson() {}, validarPeriodo });
  const ver = (x) => { const f = olhos(); return (f.F || f).fatura_mercado_livre(x); };
  const NOV = { de: '2026-11-01', ate: '2026-11-30' };
  assert.strictEqual((await ver(NOV)).disponivel, false, 'sem arquivo: não disponível, não zero');
  let n = 0; const tarifas = {}; const t = (d, v, texto, mais) => { tarifas['t' + (++n)] = Object.assign({ d, v, c: _mlbCategoria(texto), o: null, p: null, t: texto, cartao: true }, mais); };
  for (let i = 1; i <= 30; i++) t('2026-11-' + String(i).padStart(2, '0'), 0.1, 'Tarifa de armazenamento Full');
  t('2026-11-05', 134.55, 'Serviço de coleta Envio 66795254'); t('2026-11-20', 87.02, 'Serviço de coleta Envio 72111761', { o: '46123456789' });   /* só o número do envio (Codex #1572) */
  t('2026-11-06', 7.77, 'Cobrança nova que ninguém conhece'); t('2026-11-07', 20.5, 'Tarifa de venda', { o: '2000014110261489', cartao: false }); t('2026-11-07', -3.2, 'Cancelamento de tarifa de venda', { o: '2000014110261489' });
  t('2026-10-31', 999, 'Tarifa de armazenamento Full'); t('2026-12-01', 999, 'Tarifa de armazenamento Full'); t('', 5, 'sem dia');
  fs.writeFileSync(arq, JSON.stringify({ tarifas, atualizado: '2026-12-01T00:00:00Z' }));
  let r = await ver(NOV);
  const de = (re) => r.linhas.filter((l) => re.test(l.descricao));
  assert.deepStrictEqual([de(/armazenamento/).length, de(/armazenamento/)[0].valor, de(/armazenamento/)[0].dias_com_cobranca, de(/armazenamento/)[0].onde_e_contado], [1, 3, 30, 'despesa_do_periodo'], 'trinta dias de 10 centavos são 3,00, só os de novembro');
  assert.strictEqual(de(/coleta/).length, 1, 'os dois envios são a mesma cobrança'); assert.deepStrictEqual([de(/coleta/)[0].valor, de(/coleta/)[0].cobrancas], [221.57, 2]);
  assert.strictEqual(de(/coleta/)[0].onde_e_contado, 'NAO_CONTADO', 'cobrança de envio sem venda ligada: nenhuma conta a pega');
  assert.strictEqual(r.linhas[0].onde_e_contado, 'NAO_CONTADO'); assert.strictEqual(r.linhas[1].onde_e_contado, 'NAO_CONTADO');
  assert.deepStrictEqual(r.total_por_onde_e_contado, { despesa_do_periodo: 3, NAO_CONTADO: 229.34, ligado_a_uma_venda: 20.5, credito: -3.2 });
  assert.ok(!/2000014110261489|66795254/.test(JSON.stringify(r)), 'sem número de venda nem de envio');
  assert.ok(r.avisos.some((a) => /sem dia/.test(a)) && r.por_dia === undefined);
  r = await ver(Object.assign({ texto: 'COLETA' }, NOV));
  assert.deepStrictEqual(r.por_dia, [{ dia: '2026-11-05', valor: 134.55, cobrancas: 1 }, { dia: '2026-11-20', valor: 87.02, cobrancas: 1 }]); assert.strictEqual(r.linhas.length, 1);
  assert.ok((await ver({ de: '2026-12-01', ate: '2026-12-20' })).avisos.some((a) => /só até 2026-12-01.*não é zero/.test(a)));
  /* a fatura nova entra na hora; a ilegível não vira "nada cobrado" */
  tarifas.novo = { d: '2026-11-09', v: 1, c: 'full', t: 'Tarifa de armazenamento Full' }; fs.writeFileSync(arq, JSON.stringify({ tarifas, atualizado: 'x' })); r = await ver(NOV);
  assert.strictEqual(r.total_por_categoria.full, 4);
  fs.writeFileSync(arq, '{"tarifas":'); r = await ver(NOV); assert.ok(r.disponivel === false && /não deu pra ler/.test(r.motivo));
  await assert.rejects(async () => ver({ de: '2026-11-30', ate: '2026-11-01' }), /período inválido/);
  /* o conector oferece a consulta */
  assert.ok(OLHOS.FERRAMENTAS.some((f) => f.name === 'fatura_mercado_livre')); assert.ok(/fatura do Mercado Livre/.test(OLHOS.descrever('fatura_mercado_livre', NOV)));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — a fatura do ML por descrição: no centavo, onde cada cobrança é contada, o que ninguém conta primeiro, sem dado não é zero');
})().catch((e) => { console.error(e); process.exit(1); });
