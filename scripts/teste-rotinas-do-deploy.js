'use strict';
/* 27/12/2026 — O QUE CADA ROTINA DE DEPOIS DO DEPLOY RESPONDEU (lib/checkout/rotinas-do-deploy). O resultado dos acertos do histórico só saía no log do Render, e pra conferir o
   dono tinha que abrir e colar. A: anotar e ler · B: uma empresa depois da outra · C: as cinco rotinas anotam, e o conector mostra */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rot-')), arq = path.join(dir, 'r.json'); process.env.ROTINAS_DEPLOY_FILE = arq;
const R = require('../lib/checkout/rotinas-do-deploy'), F = require('../lib/checkout/contexto-fundo');
const log = console.log, err = console.error, quieto = async (fn) => { const saiu = []; console.log = (...a) => saiu.push(a.join(' ')); console.error = (...a) => saiu.push(a.join(' ')); try { return [await fn(), saiu]; } finally { console.log = log; console.error = err; } };
(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual(R.estado(), {}, 'nada anotado ainda');
  R.anotar('frete', 'good', '3 vendas'); R.anotar('frete', 'amb', 'PARCIAL: 2 vendas · parou: o Bling não respondeu'); R.anotar('flex', 'good', 'PULADO: já está rodando'); R.anotar('flex', 'girassol', 'erro: não li https://x.supabase.co/rest?apikey=ABC agora');
  { const e = R.estado(); assert.deepStrictEqual(Object.entries(e).map(([r, x]) => [r, Object.entries(x).map(([m, y]) => [m, y.situacao, y.texto])]), [['frete', [['good', 'ok', '3 vendas'], ['amb', 'parcial', 'PARCIAL: 2 vendas · parou: o Bling não respondeu']]], ['flex', [['good', 'pulado', 'PULADO: já está rodando'], ['girassol', 'erro', 'erro: não li (link) agora']]]], 'o endereço não sai: pode carregar chave');
    assert.ok(Math.abs(Date.now() - Date.parse(e.frete.good.em)) < 60000); assert.strictEqual(R.situacaoDe('2 vendas · erro: no fim'), 'ok', 'só o começo do texto diz a situação'); }
  R.anotar('frete', 'good', 'x'.repeat(R.TAM + 50)); { const t = R.estado().frete.good.texto; assert.ok(t.length === R.TAM + 1 && t.endsWith('…')); assert.strictEqual(R.estado().frete.amb.situacao, 'parcial', 'a resposta nova só troca a dela'); }
  /* arquivo ilegível: ler diz (a saúde responde "não deu pra ler"), anotar recomeça; sem disco, a rotina não cai */
  fs.writeFileSync(arq, '{meio'); assert.throws(() => R.estado(), /JSON|Unexpected|Expected/); R.anotar('a', 'good', 'ok'); assert.deepStrictEqual(Object.keys(R.estado()), ['a']); fs.writeFileSync(arq, '[]'); assert.deepStrictEqual(R.estado(), {});
  { process.env.ROTINAS_DEPLOY_FILE = path.join(arq, 'nao', 'da.json'); const [, saiu] = await quieto(async () => R.anotar('a', 'good', 'ok')); process.env.ROTINAS_DEPLOY_FILE = arq; assert.ok(/não anotei a \(good\)/.test(saiu.join())); }

  /* ═══ B ═══ */
  { fs.rmSync(arq); const ordem = [], p = (empresa, feito, fn) => ({ empresa, jaRodou: () => feito, rodar: async () => { ordem.push(empresa + ' ' + F.emCurso().map((x) => x.servico).join()); await new Promise((r) => setTimeout(r, 5)); return fn(); } });
    const [feito, saiu] = await quieto(() => R.cada({ rotina: 'a rotina', servico: 'srv', rotulo: 'rótulo', pecas: [p('amb', false, () => { throw new Error('caiu'); }), p('good', true, () => 'nunca'), p('girassol', false, () => '5 vendas')] }));
    assert.deepStrictEqual([feito, ordem], [{ amb: 'erro: caiu', girassol: '5 vendas' }, ['amb amb.srv', 'girassol girassol.srv']], 'uma por vez, de fundo; a que falha não segura; a que já rodou não volta');
    assert.deepStrictEqual(saiu, ['[rótulo] amb: erro: caiu', '[rótulo] girassol: 5 vendas'], 'o log do Render continua igual'); assert.deepStrictEqual(Object.entries(R.estado()['a rotina']).map(([k, x]) => [k, x.situacao]), [['amb', 'erro'], ['girassol', 'ok']]); }
  { const real = F.emFundo; F.emFundo = () => ({ ok: false, adiado: true, motivo: 'processo encerrando' }); let r; try { [r] = await quieto(() => R.cada({ rotina: 'b', servico: 's', rotulo: 'b', pecas: [{ empresa: 'good', jaRodou: () => false, rodar: async () => 'x' }] })); } finally { F.emFundo = real; } assert.deepStrictEqual([r, R.estado().b.good.situacao], [{ good: 'PULADO: processo encerrando' }, 'pulado']); }

  /* ═══ C — as cinco rotinas de verdade, com uma empresa cada, e a saúde do conector ═══ */
  { fs.rmSync(arq); const nomes = { 'amazon-frete': 'frete da Amazon', 'medidas-da-noite': 'peso e medida dos produtos do Magalu', 'etiqueta-frete-bling': 'valor da etiqueta nas vendas da Leroy', 'flex-historico-acerto': 'repasse do Flex do Mercado Livre', 'ml-frete-que-faltava': 'frete que faltava do Mercado Livre' };
    await quieto(async () => { for (const m of Object.keys(nomes)) { const M = require('../lib/checkout/' + m); M._limpar(); for (const [empresa, f] of [['good', async () => 'PARCIAL: ' + m], ['amb', async () => { throw new Error('caiu ' + m); }]]) M.registrar({ empresa, jaRodou: () => false, rodar: f }); await M.depoisDoDeploy(); M._limpar(); } });
    const e = R.estado(); assert.deepStrictEqual(Object.entries(e).map(([n, x]) => [n, x.good.situacao, x.good.texto, x.amb.situacao, x.amb.texto]), Object.entries(nomes).map(([m, n]) => [n, 'parcial', 'PARCIAL: ' + m, 'erro', 'erro: caiu ' + m]));
    /* o nome é o mesmo da etapa da madrugada: quem lê junta as duas */
    const NT = fs.readFileSync(path.join(__dirname, '../lib/checkout/noturna-empresa.js'), 'utf8'); for (const n of Object.values(nomes)) assert.ok(NT.includes("await etapa('" + n + "'"), n);
    const S = require('../lib/conector-leitura-consultas').criarSaude(), s = (await S([{ id: 'good' }])).rotinas_de_depois_do_deploy; assert.deepStrictEqual(s.por_rotina, e); assert.ok(/situacao/.test(s.leia));
    fs.writeFileSync(arq, '{meio'); assert.strictEqual((await S([{ id: 'good' }])).rotinas_de_depois_do_deploy.disponivel, false, 'ilegível não vira "nada rodou"'); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ as rotinas de depois do deploy: a última resposta de cada uma, por empresa, em disco e na saúde do conector');
  process.exit(0);   /* a saúde carrega o módulo do Magalu, que deixa um relógio ligado */
})().catch((e) => { console.log = log; console.error = err; console.error(e); process.exit(1); });
