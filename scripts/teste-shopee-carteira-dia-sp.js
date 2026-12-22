'use strict';
/* 22/12 — a carteira da Shopee é cortada pelo dia de BRASÍLIA. O caso (AMBTotal): a recarga de Ads de 20/12 às 22:35
   (R$ 300, tipo SVS_PAYMENT_DEDUCT) aparecia no "Ontem" de 21/12, porque o corte era em UTC. Executa o resumo de produção. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shpdia-'));
const readJson = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } };
const writeJson = (a, v) => fs.writeFileSync(a, JSON.stringify(v));
const seg = (iso) => Date.parse(iso) / 1000;
writeJson(path.join(dir, '_shopee_carteira.json'), { transacoes: {
  A: { tipo: 'SVS_PAYMENT_DEDUCT', valor: -300, entra_ou_sai: 'MONEY_OUT', quando: seg('2026-12-20T22:35:00-03:00') },   /* 21/12 01:35 UTC */
  B: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -27.42, quando: seg('2026-12-21T10:00:00-03:00') },
  C: { tipo: 'ESCROW_VERIFIED_MINUS', valor: -0.98, quando: seg('2026-12-21T23:50:00-03:00') },                           /* 22/12 02:50 UTC */
  D: { tipo: 'ESCROW_VERIFIED_MINUS', valor: -5, quando: seg('2026-12-22T00:10:00-03:00') } } });
const { criarShopeeDaEmpresa } = require('../lib/checkout/shopee-empresa');
const mod = criarShopeeDaEmpresa({ base: { json: () => {}, ehAdmin: () => false, CONFERIDOS_FILE: path.join(dir, 'c.json'), CACHE_DIR: dir, readJson, writeJson }, prefixo: '/x', shopee: () => ({ url: 'http://127.0.0.1:9', key: 'k', loja: 'x' }) });
const dia = (d) => { const r = mod.resumoShopee(d, d); return [r.carteira.sai_do_bolso, r.carteira.custo_por_tipo]; };
assert.deepStrictEqual(dia('2026-12-20'), [300, { SVS_PAYMENT_DEDUCT: 300 }], 'a recarga das 22:35 de 20/12 é do dia 20');
assert.deepStrictEqual(dia('2026-12-21'), [28.4, { ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: 27.42, ESCROW_VERIFIED_MINUS: 0.98 }], '21/12: só o que é do dia 21 em Brasília (inclusive o das 23:50), sem a recarga da véspera');
assert.deepStrictEqual(dia('2026-12-22'), [5, { ESCROW_VERIFIED_MINUS: 5 }], '22/12 começa à 00:00 de Brasília');
assert.strictEqual(mod.resumoShopee('2026-12-20', '2026-12-22').carteira.sai_do_bolso, 333.4, 'o período é a soma dos dias');
const tela = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/dashboard.html'), 'utf8');
const a = tela.indexOf('const NOME_TIPO_SHP = {'), b = tela.indexOf('const MOTIVO_SHP = {', a);
assert.ok(a >= 0 && b > a);
const NOMES = new Function(tela.slice(a, b) + '\nreturn NOME_TIPO_SHP;')();
assert.ok(/Recarga de Ads/.test(NOMES.SVS_PAYMENT_DEDUCT) && /Recarga de Ads/.test(NOMES.SPM_DEDUCT), 'a tela diz o que é a recarga de Ads, em vez do nome cru da Shopee');
console.log('ok — carteira da Shopee: o dia é o de Brasília e a recarga de Ads tem nome na tela');
