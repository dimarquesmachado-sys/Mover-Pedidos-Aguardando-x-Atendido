'use strict';
/* 01/01/2027 — QUANTAS LINHAS O BANCO DEVOLVE POR RESPOSTA (lib/checkout/supabase-teto): as leituras do histórico param quando vêm menos de 1.000; um banco com teto menor perderia venda calado. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teto-')); process.env.ROTINAS_DEPLOY_FILE = path.join(dir, 'r.json');
const T = require('../lib/checkout/supabase-teto'), R = require('../lib/checkout/rotinas-do-deploy'), pediu = [];
const peca = (empresa, tabela, teto, o) => T.criar(Object.assign({ empresa, supaReq: async (e, m, q, b) => { pediu.push([e, m, q, b]); return { ok: true, status: 200, body: JSON.stringify(Array.from({ length: Math.min(tabela, teto, +/limit=(\d+)/.exec(q)[1]) }, (_, i) => ({ id: i }))) }; }, contar: async () => tabela }, o));
(async () => {
  for (const f of ['empresa', 'supaReq', 'contar']) assert.throws(() => T.criar(Object.assign({ empresa: 'x', supaReq: 1, contar: 1 }, { [f]: null })), new RegExp('falta ' + f));
  assert.strictEqual(await peca('good', 36000, 1000).rodar(), 'devolve no máximo 1.000 linhas por resposta (a empresa tem 36.000)'); assert.deepStrictEqual(pediu, [['good', 'GET', 'vendas_historico?empresa=eq.good&select=id&limit=5000', null]], 'só lê, e só o número da linha');
  assert.strictEqual(await peca('good', 36000, 99999).rodar(), 'devolve 5.000 linhas ou mais por resposta'); assert.match(await peca('good', 700, 1000).rodar(), /^a empresa tem 700 linhas e veio numa resposta/);
  await assert.rejects(peca('good', 36000, 500).rodar(), /devolve só 500 linhas por resposta, e as leituras do histórico contam com 1\.000/);
  await assert.rejects(peca('good', 1, 1, { supaReq: async () => ({ ok: false, status: 401, body: '[]' }) }).rodar(), /não li o histórico \(401\)/); await assert.rejects(peca('good', 1, 1, { supaReq: async () => ({ ok: true, body: '<html>' }) }).rodar(), /não li o histórico/); for (const c of [-1, null, NaN]) await assert.rejects(peca('good', 36000, 1000, { contar: async () => c }).rodar(), /não contei/);
  /* depois de cada deploy, uma empresa por vez; a que falha não segura, e o teto baixo sai como erro */
  const log = console.log; console.log = () => {}; T._limpar(); T.registrar(peca('amb', 9000, 300)); T.registrar(peca('good', 9000, 1000)); await T.depoisDoDeploy(); const n = pediu.length; await T.depoisDoDeploy(); console.log = log; T._limpar();
  const e = R.estado()['linhas por resposta do banco']; assert.deepStrictEqual([e.amb.situacao, e.good.situacao, pediu.length], ['erro', 'ok', n + 2]); assert.match(e.amb.texto, /só 300/);
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.match(ler('index.js'), /supabase-teto'\)\.depoisDoDeploy\(\)/); assert.match(ler('lib/checkout/noturna-empresa.js'), /tetoDoBanco: .*T\.registrar\(T\.criar\(/);
  fs.rmSync(dir, { recursive: true, force: true }); console.log('ok — o teto de linhas por resposta é medido em cada banco, só lendo; menos de 1.000 sai como erro');
})().catch((x) => { console.error('FALHOU:', x); process.exitCode = 1; });
