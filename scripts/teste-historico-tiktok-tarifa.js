'use strict';
/* 15/12/2026 — A TARIFA DO TIKTOK, A MESMA EM TODA LEITURA DO HISTÓRICO (parecer do Codex de 13/12, A097).

   O histórico estimava a tarifa do TikTok pela SEMELHANÇA com 12% — mesmo com o extrato real já gravado (a fonte 'real'
   vale pro Bling e pro extrato) — e só no agregado (total, canal, dia). Uma venda de R$ 100 (custo 40, imposto 10, tarifa
   real 12, frete 0) dava margem 32 no total e 38 no pedido, no SKU e no estado.

   O QUE SE PROVA (a rota de PRODUÇÃO — lib/checkout/historico — com o Supabase simulado e o arquivo do extrato de verdade
   num diretório temporário, as três empresas):
   1. sem extrato (a regra provisória vale): 32 em TODA leitura — total, canal, dia, SKU, estado, a lista de pedidos e a
      busca global — com o aviso (`tiktok_tarifa_estimada`, e o pedido marcado `tarifa_tiktok: 'estimada'`);
   2. com o pedido no extrato e a tarifa gravada igual: 38 em toda leitura, sem aviso;
   3. com o pedido no extrato e a gravada ainda a do Bling: a leitura usa a do extrato (15 → 35 em toda leitura);
   4. antes de 15/07/2026 sem extrato: nada muda (a regra não existia); com extrato, vale o extrato;
   5. pedido de duas linhas (dois SKUs, dois estados): as partes do ajuste fecham o total, ao centavo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-tarifa-'));
process.env.TIKTOK_CACHE_DIR = TMP;
process.env.ADMIN_KEY = 'chave-teste';
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

let base = [];
const fetchSimulado = async (u) => {
  const o = Number(new URL(u).searchParams.get('offset')) || 0;
  const pag = base.slice(o, o + 1000);
  return { ok: true, status: 200, json: async () => pag, text: async () => JSON.stringify(pag) };
};
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: fetchSimulado };

const { rotasHistorico } = require('../lib/checkout/historico');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

function montar(empresa) {
  const cache = fs.mkdtempSync(path.join(TMP, empresa + '-'));
  fs.writeFileSync(path.join(cache, '_custos.json'), '{}');
  fs.writeFileSync(path.join(cache, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-06': 10, '2026-12': 10 } }));
  const h = rotasHistorico({ empresa, modulo: 'teste', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }),
    CACHE_DIR: cache, CONFERIDOS_FILE: path.join(cache, 'conf.json'), readJson: lerJson, writeJson: () => {}, ehAdmin: () => true,
    blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0,
    json: (res, st, b) => { res.body = b; res.st = st; }, histCache: {}, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => {} });
  const ler = async (rota, q) => {
    const r = {};
    const url = '/teste/' + rota + '?k=chave-teste&' + q;
    await h({ method: 'GET', headers: {}, url }, r, new URL('http://x' + url));
    assert.ok(r.body && r.body.ok, empresa + ': a rota ' + rota + ' não respondeu: ' + JSON.stringify(r.body).slice(0, 200));
    return r.body;
  };
  return ler;
}
const extrato = (empresa, pedidos) => fs.writeFileSync(path.join(TMP, '_tiktok_financeiro_' + empresa + '.json'), JSON.stringify({ pedidos }));
const semExtrato = (empresa) => { try { fs.unlinkSync(path.join(TMP, '_tiktok_financeiro_' + empresa + '.json')); } catch (e) {} };

const venda = (o) => Object.assign({ numero_pedido: '1', numero_loja: 'TK1', canal: 'tiktok', data_venda: '2026-12-01', sku: 'A', descricao: 'a', quantidade: 1, uf: 'SP',
  valor_produto: 100, valor_nota: 100, custo: 40, comissao: 12, frete_vendedor: 0, imposto: 10, margem: 38, comissao_fonte: 'real', frete_fonte: 'real' }, o || {});

/* as sete leituras da mesma venda: total, canal, dia, SKU, estado, lista, busca */
async function todas(ler, de, ate) {
  const a = await ler('historico-longo', 'de=' + de + '&ate=' + ate + '&fresh=1&so_leitura=1');
  const l = await ler('historico-linhas', 'de=' + de + '&ate=' + ate);
  const b = await ler('buscar-lucro', 'q=TK1');
  const r = (v) => Math.round(v * 100) / 100;
  return {
    margens: [r(a.totais.margem), r(a.canais.tiktok.mar), r(Object.values(a.dias)[0].mar), r(a.skus.reduce((s, x) => s + x.mar, 0)), r(a.ufs.reduce((s, x) => s + x.mar, 0)), r(l.pedidos[0].margem), r(b.pedidos[0].mc)],
    comissoes: [r(a.totais.comissao), r(l.pedidos[0].comissao), r(b.pedidos[0].comissao)],
    aviso: a.totais.tiktok_tarifa_estimada, origem: [l.pedidos[0].tarifa_tiktok, b.pedidos[0].tarifa_tiktok], a,
  };
}

(async () => {
  for (const emp of ['girassol', 'amb', 'good']) {
    /* cada caso com o cache da rota limpo (a busca guarda 2 min, o agregado 10) — como abrir depois que o dado mudou */
    let ler = montar(emp);
    const sete = (v) => [v, v, v, v, v, v, v];

    /* 1. sem extrato: a regra provisória (6% + R$ 6 + 6% = R$ 18) em toda leitura, com aviso */
    semExtrato(emp); base = [venda()];
    let t = await todas(ler, '2026-12-01', '2026-12-01');
    assert.deepStrictEqual(t.margens, sete(32), emp + ': A097 — sem extrato a regra vale em TODA leitura (total, canal, dia, SKU, estado, lista, busca): ' + t.margens);
    assert.deepStrictEqual(t.comissoes, [18, 18, 18], emp + ': a comissão estimada em toda leitura: ' + t.comissoes);
    assert.deepStrictEqual([t.aviso, t.origem], [1, ['estimada', 'estimada']], emp + ': o aviso da tarifa estimada (no total e no pedido)');

    /* 2. com o extrato e a gravada igual a ele: 38 em toda leitura, sem aviso */
    extrato(emp, { TK1: { tarifa: 12, frete_liquido: 0 } });
    ler = montar(emp); t = await todas(ler, '2026-12-01', '2026-12-01');
    assert.deepStrictEqual(t.margens, sete(38), emp + ': A097 — com extrato a tarifa REAL fica (32 no total e 38 no pedido era o defeito): ' + t.margens);
    assert.deepStrictEqual([t.comissoes, t.aviso, t.origem], [[12, 12, 12], 0, [undefined, undefined]], emp + ': com extrato não há estimativa nem aviso');

    /* 3. o pedido no extrato, a gravada ainda a do Bling (o completar não passou): a leitura usa a do extrato */
    extrato(emp, { TK1: { tarifa: 15, frete_liquido: 0 } });
    ler = montar(emp); t = await todas(ler, '2026-12-01', '2026-12-01');
    assert.deepStrictEqual(t.margens, sete(35), emp + ': a tarifa do extrato (15) em toda leitura: ' + t.margens);
    assert.deepStrictEqual([t.comissoes, t.aviso, t.origem], [[15, 15, 15], 0, ['extrato', 'extrato']], emp + ': a do extrato não é estimativa');

    /* 4. antes de 15/07/2026: sem extrato nada muda; com extrato, vale ele */
    semExtrato(emp); base = [venda({ data_venda: '2026-06-10' })];
    ler = montar(emp); t = await todas(ler, '2026-06-10', '2026-06-10');
    assert.deepStrictEqual([t.margens, t.aviso], [sete(38), 0], emp + ': antes de 15/07 a regra provisória não existia');
    extrato(emp, { TK1: { tarifa: 20, frete_liquido: 0 } });
    ler = montar(emp); t = await todas(ler, '2026-06-10', '2026-06-10');
    assert.deepStrictEqual(t.margens, sete(30), emp + ': o extrato vale em qualquer data: ' + t.margens);

    /* 5. duas linhas (SKU A em SP, R$ 60; SKU B em RJ, R$ 40 — o mesmo pedido): as partes fecham o ajuste ao centavo */
    semExtrato(emp);
    base = [venda({ sku: 'A', uf: 'SP', valor_produto: 60, valor_nota: 60, custo: 24, comissao: 7.2, imposto: 6, margem: 22.8 }),
            venda({ sku: 'B', uf: 'RJ', valor_produto: 40, valor_nota: 40, custo: 16, comissao: 4.8, imposto: 4, margem: 15.2 })];
    ler = montar(emp); t = await todas(ler, '2026-12-01', '2026-12-01');
    assert.deepStrictEqual([t.margens, t.comissoes], [sete(26), [24, 24, 24]], emp + ': o pedido de duas linhas (2 itens: a fixa é R$ 6 por item → 6 + 12 + 6 = 24), em toda leitura: ' + t.margens);
    const sk = Object.fromEntries(t.a.skus.map((x) => [x.sku, Math.round(x.mar * 100) / 100]));
    const uf = Object.fromEntries(t.a.ufs.map((x) => [x.uf, Math.round(x.mar * 100) / 100]));
    assert.deepStrictEqual([sk, uf], [{ A: 15.6, B: 10.4 }, { SP: 15.6, RJ: 10.4 }], emp + ': o ajuste (12) dividido pelo valor de cada linha (7,20 + 4,80): ' + JSON.stringify([sk, uf]));

    /* 6. três linhas iguais e um ajuste que não divide em centavos (extrato R$ 10 acima da gravada → 3,33 + 3,33 + 3,34):
       a última linha leva a sobra — a soma dos SKUs e dos estados é o total, ao centavo */
    extrato(emp, { TK1: { tarifa: 22, frete_liquido: 0 } });
    base = ['A', 'B', 'C'].map((k, i) => venda({ sku: k, uf: ['SP', 'RJ', 'MG'][i], valor_produto: i < 2 ? 33.33 : 33.34, valor_nota: i < 2 ? 33.33 : 33.34,
      custo: 10, comissao: 4, imposto: 3.33, margem: 10 }));
    ler = montar(emp); t = await todas(ler, '2026-12-01', '2026-12-01');
    assert.deepStrictEqual(t.margens, sete(20), emp + ': três linhas (30 − 10 do extrato), em toda leitura: ' + t.margens);

    /* 7. (Codex A097, 2ª rodada) comissões gravadas NÃO proporcionais (o completar gravou só parte das linhas): duas linhas de
       R$ 100 com R$ 10 e R$ 12 e o extrato em R$ 20 → R$ 10 em cada, e o SKU de cada uma fecha em 40 (não 41/39) */
    extrato(emp, { TK1: { tarifa: 20, frete_liquido: 0 } });
    base = [venda({ sku: 'A', uf: 'SP', comissao: 10, imposto: 10, margem: 40 }), venda({ sku: 'B', uf: 'RJ', comissao: 12, imposto: 10, margem: 38 })];
    ler = montar(emp); t = await todas(ler, '2026-12-01', '2026-12-01');
    const sk7 = Object.fromEntries(t.a.skus.map((x) => [x.sku, Math.round(x.mar * 100) / 100]));
    const uf7 = Object.fromEntries(t.a.ufs.map((x) => [x.uf, Math.round(x.mar * 100) / 100]));
    assert.deepStrictEqual([sk7, uf7, t.margens], [{ A: 40, B: 40 }, { SP: 40, RJ: 40 }, sete(80)], emp + ': a parte de cada linha contra a comissão que ELA tem: ' + JSON.stringify([sk7, uf7, t.margens]));

    /* 8. (Codex A097, 2ª rodada) a tarifa ESTIMADA tira o "real" do pedido na lista e na busca (a tela só lê `financeiro`) */
    semExtrato(emp); base = [venda()];
    ler = montar(emp);
    const l8 = await ler('historico-linhas', 'de=2026-12-01&ate=2026-12-01'), b8 = await ler('buscar-lucro', 'q=TK1');
    assert.deepStrictEqual([l8.pedidos[0].financeiro, b8.pedidos[0].financeiro], ['estimado', 'estimado'], emp + ': tarifa estimada = financeiro estimado (lista e busca)');
    extrato(emp, { TK1: { tarifa: 12, frete_liquido: 0 } });
    ler = montar(emp);
    const l9 = await ler('historico-linhas', 'de=2026-12-01&ate=2026-12-01');
    assert.strictEqual(l9.pedidos[0].financeiro, 'real', emp + ': com extrato o pedido segue real');
  }
  console.log('ok — a tarifa do TikTok (as três empresas): sem extrato a regra provisória vale em TODA leitura (total, canal, dia, SKU, estado, lista e busca) com aviso; com extrato fica a tarifa dele (a gravada igual não muda; a do Bling vira a do extrato); antes de 15/07 só o extrato; pedido de duas linhas fecha ao centavo');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
