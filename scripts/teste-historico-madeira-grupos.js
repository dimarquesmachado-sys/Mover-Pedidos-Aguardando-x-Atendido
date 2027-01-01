'use strict';
/* 19/12/2026 — A COMISSÃO DO MADEIRA MADEIRA PELO GRUPO DO PRODUTO, TAMBÉM NO MÊS E NO ANO (apontamento do Codex no #1421).

   O #1421 pôs a tabela do Portal do MM na TELA (os dias recentes). O Mês e o Ano leem o histórico gravado, onde o pedido do
   MM sem a comissão do Bling fica com a comissão ausente e a margem FORA da conta: o mesmo pedido tinha margem no "7 dias"
   e não tinha no "Mês". Uma venda de R$ 100 de banqueta (Móveis, 19%), custo 40, imposto 10: a tela dava 100 − 10 − 24 − 40
   = 26 (19 da tabela + R$ 5 do Madeira Envios); o Mês dava "sem margem".

   O QUE SE PROVA (a rota de PRODUÇÃO — lib/checkout/historico — com o Supabase simulado, as três empresas):
   0. a regra do servidor (lib/checkout/madeira-comissao) é a da tela, letra por letra;
   1. linha nova (comissão, frete e margem nulos): 26 em TODA leitura — total, canal, dia, SKU, estado, lista e busca —,
      marcada como ESTIMADA (nunca "completa"), fora do "fora da conta", com a contagem `madeira_tarifa_estimada`;
   2. linha antiga (gravada com comissão zero e margem 50, sem a fonte): 26 em toda leitura;
   3. o pedido que TEM a comissão do Bling: a comissão é a dele, mais só os R$ 5 do Madeira Envios quando ela é só o percentual do canal (27/12:
      os 116 pedidos do ano da GOOD estavam sem lucro por falta do frete); a que já é a tarifa inteira, a que não se sabe e o zero confirmado não mudam;
   4. duas linhas de grupos diferentes: cada uma com o % do grupo dela, e os R$ 5 UMA vez, repartidos pelo valor;
   5. o item sem grupo usa o % da ⚙️ (senão 17,6%);
   6. a linha sem custo: a comissão entra, a margem segue fora (como em qualquer canal);
   7. o frete que veio do Bling fica; o que não veio é zero (o do MM é a taxa fixa, que já está na comissão);
   8. outro canal sem comissão e pedido do MM sem número não mudam;
   9. o pedido cortado entre duas páginas de 1.000 linhas é UM pedido (R$ 5 uma vez), e o que fecha a última página cheia
      não se perde;
   e, em cada caso, a margem e a comissão do servidor são as MESMAS que o `calcPL` da tela dá pra mesma venda (a tela de
   produção, gerada pra cada empresa) — é isso que o dono vê: o "7 dias" e o "Mês" com o mesmo número. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-hist-'));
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

const T = require('./_tela-empresa');
const M = require('../lib/checkout/madeira-comissao');
const { rotasHistorico } = require('../lib/checkout/historico');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const r2 = (v) => Math.round(v * 100) / 100;

/* ═══ 0. A REGRA DO SERVIDOR É A DA TELA, LETRA POR LETRA ═══ */
{
  const tela = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html');
  const srv = fs.readFileSync(path.join(RAIZ, 'lib/checkout/madeira-comissao.js'), 'utf8');
  const entre = (s, ini, fim, onde) => { const i = s.indexOf(ini), f = s.indexOf(fim, i + ini.length); assert.ok(i >= 0 && f > i, 'não achei o bloco da regra do MadeiraMadeira ' + onde + ' (os marcadores mudaram)'); return s.slice(i, f); };
  const INI = 'const MM_GRUPOS = [\n';
  const bTela = entre(tela, INI, 'const _mmNomeNoPedido = it =>', 'na tela (lib/checkout/painel/dashboard.html)');
  const bSrv = entre(srv, INI, '/* ══ fim da regra ══ */', 'no servidor (lib/checkout/madeira-comissao.js)');
  if (bTela !== bSrv) {
    const a = bTela.split('\n'), b = bSrv.split('\n');
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    assert.fail('a regra do MadeiraMadeira da TELA e a do SERVIDOR divergiram (têm que ser iguais, letra por letra — mude as duas). 1ª linha diferente (' + (i + 1) + ' do bloco):\n  tela:     ' + String(a[i]).slice(0, 160) + '\n  servidor: ' + String(b[i]).slice(0, 160));
  }
  assert.strictEqual(M.MM_GRUPOS.length, 14, 'a tabela do Portal tem 14 grupos');
  assert.deepStrictEqual([M.grupoMadeira('Banqueta Alta Infantil'), M.grupoMadeira('Fogões 4 Bocas'), M.grupoMadeira('Produto XYZ')], [{ grupo: 'Móveis', pct: 19 }, { grupo: 'Eletrodomésticos', pct: 14.5 }, null]);
}

/* ═══ a conta de um pedido e o % do item sem grupo ═══ */
{
  assert.deepStrictEqual([M.TAXA_SEM_GRUPO, M.FIXA_POR_PEDIDO], [17.6, 5], 'o padrão da tela: 17,6% e R$ 5,00 por pedido');
  assert.deepStrictEqual([M.taxaDoCanal({ taxas: { madeira: 12 } }), M.taxaDoCanal({ taxas: { madeira: '15.5' } }), M.taxaDoCanal({ taxas: { madeira: 0 } }), M.taxaDoCanal({ taxas: { madeira: -3 } }), M.taxaDoCanal({ taxas: { madeira: 'x' } }), M.taxaDoCanal({ taxas: {} }), M.taxaDoCanal({}), M.taxaDoCanal(null)],
    [12, 15.5, 17.6, 17.6, 17.6, 17.6, 17.6, 17.6], 'o % do sem grupo: o da ⚙️ quando é número maior que zero; senão 17,6');
  assert.deepStrictEqual(M.tarifaDoPedido([{ descricao: 'Banqueta', vp: 100 }], 17.6), { alvo: 24, partes: [24], semGrupo: 0 }, 'um item de Móveis: 19 + 5');
  assert.deepStrictEqual(M.tarifaDoPedido([{ descricao: 'Lixa Massa', vp: 100 }, { descricao: 'Luminária Pendente', vp: 50 }], 17.6), { alvo: 28.8, partes: [18.33, 10.47], semGrupo: 0 },
    'dois grupos: 15 + 8,80 + 5 (a fixa UMA vez, repartida pelo valor: 3,33 + 1,67)');
  assert.deepStrictEqual(M.tarifaDoPedido([{ descricao: 'Produto XYZ', vp: 100 }], 12), { alvo: 17, partes: [17], semGrupo: 1 }, 'sem grupo: o % que veio (12) + 5');
  assert.deepStrictEqual([M.tarifaDoPedido([{ descricao: 'Produto XYZ', vp: 100 }], 0).alvo, M.tarifaDoPedido([{ descricao: 'Produto XYZ', vp: 100 }], null).alvo, M.tarifaDoPedido([{ descricao: 'Produto XYZ', vp: 100 }], 'x').alvo], [22.6, 22.6, 22.6], 'sem grupo e sem % válido: 17,6 + 5');
  /* três linhas iguais: os centavos fecham na última */
  { const t = M.tarifaDoPedido(['A', 'B', 'C'].map(() => ({ descricao: 'Sofá', vp: 33.33 })), 17.6);
    assert.deepStrictEqual([t.alvo, t.partes, r2(t.partes.reduce((a, v) => a + v, 0))], [24, [8, 8, 8], 24], 'três linhas: ' + JSON.stringify(t)); }
  { const t = M.tarifaDoPedido([{ descricao: 'Sofá', vp: 10 }, { descricao: 'Sofá', vp: 10 }, { descricao: 'Sofá', vp: 10.01 }], 17.6);
    assert.strictEqual(r2(t.partes.reduce((a, v) => a + v, 0)), t.alvo, 'as partes somam o alvo ao centavo: ' + JSON.stringify(t)); }
  assert.deepStrictEqual([M.tarifaDoPedido([], 17.6), M.tarifaDoPedido([{ descricao: 'Sofá', vp: 0 }], 17.6), M.tarifaDoPedido([{ descricao: 'Sofá', vp: null }], 17.6), M.tarifaDoPedido(null, 17.6)], [null, null, null, null], 'sem valor não há o que calcular');
  /* a linha de valor zero (brinde) no meio do pedido não leva nada e não quebra a conta */
  assert.deepStrictEqual(M.tarifaDoPedido([{ descricao: 'Banqueta', vp: 100 }, { descricao: 'Brinde', vp: 0 }], 17.6), { alvo: 24, partes: [24, 0], semGrupo: 1 });
}

/* ═══ a leitura em páginas: quem espera a página seguinte ═══ */
{
  const mm = (n, o) => Object.assign({ canal: 'madeira', numero_pedido: String(n), data_venda: '2026-12-01', descricao: 'Banqueta', valor_produto: 100, comissao: null, frete_vendedor: null, margem: null, comissao_fonte: 'ausente', frete_fonte: 'ausente' }, o || {});
  const sh = (n) => ({ canal: 'shopee', numero_pedido: String(n), data_venda: '2026-12-01', descricao: 'x', valor_produto: 10, comissao: 2, frete_vendedor: 0, margem: 1, comissao_fonte: 'real', frete_fonte: 'real' });
  const nums = (ls) => ls.map((l) => l.numero_pedido + ':' + (l.comissao == null ? '-' : l.comissao));
  /* o fim da página é de outro canal: nada espera */
  let f = M.fluxo({});
  assert.deepStrictEqual(nums(f.passar([mm(1), sh(2)], false)), ['1:24', '2:2'], 'página que termina em outro canal: tudo sai');
  assert.deepStrictEqual([nums(f.passar([], true)), f.pedidos()], [[], 1]);
  /* o fim da página é um pedido do MM: só ELE espera (o anterior, outro pedido do MM, sai) */
  f = M.fluxo({});
  assert.deepStrictEqual(nums(f.passar([sh(1), mm(2), mm(3, { descricao: 'Lixa' })], false)), ['1:2', '2:24'], 'só o último pedido do MM espera a página seguinte');
  assert.deepStrictEqual(nums(f.passar([mm(3, { descricao: 'Luminária', valor_produto: 50 }), sh(4)], false)), ['3:18.33', '3:10.47', '4:2'], 'o pedido cortado é UM pedido: 15 + 8,80 + 5');
  assert.strictEqual(f.pedidos(), 2);
  /* a última página: nada espera, mesmo terminando em pedido do MM */
  f = M.fluxo({});
  assert.deepStrictEqual(nums(f.passar([sh(1), mm(2)], true)), ['1:2', '2:24'], 'na última página nada fica esperando');
  /* a página inteira é do mesmo pedido do MM: espera inteira e sai na seguinte */
  f = M.fluxo({});
  assert.deepStrictEqual([nums(f.passar([mm(7), mm(7)], false)), nums(f.passar([], true)), f.pedidos()], [[], ['7:21.5', '7:21.5'], 1], 'a página que é um pedido só espera inteira e sai na seguinte (100 + 100 de Móveis: 38 + 5 = 43 → 21,50 cada)');
  /* o mesmo número em OUTRO dia é outro pedido; a linha do MM sem número não espera nem muda */
  f = M.fluxo({});
  assert.deepStrictEqual(nums(f.passar([mm(5, { data_venda: '2026-12-01' }), mm(5, { data_venda: '2026-12-02' })], false)), ['5:24'], 'o mesmo número em outro dia é outro pedido');
  assert.deepStrictEqual(nums(f.passar([], true)), ['5:24']);
  f = M.fluxo({});
  assert.deepStrictEqual(nums(f.passar([sh(1), mm('', { numero_pedido: null })], false)), ['1:2', 'null:-'], 'linha do MM sem número: não espera e não muda');
  /* o % da ⚙️ chega ao fluxo */
  f = M.fluxo({ taxas: { madeira: 10 } });
  assert.deepStrictEqual(nums(f.passar([mm(1, { descricao: 'Produto XYZ' })], true)), ['1:15'], 'o sem grupo com o % da ⚙️ (10 + 5)');
}
/* o `calcPL` da TELA de produção da empresa (a conta dos dias recentes): a mesma venda, do jeito que o painel a recebe */
function contaDaTela(emp) {
  const js = [...T.telaDaEmpresa(emp).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const recorte = (ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };
  const linha = (re, oQue) => { const m = re.exec(js); assert.ok(m, 'não achei ' + oQue + ' na tela'); return m[0]; };
  const pecas = [linha(/^const DEFAULT_FLEX = [^\n]+$/m, 'o DEFAULT_FLEX'), linha(/^const flexDe = [^\n]+(?:\n[^\n]+)*?\n};$/m, 'o flexDe'),
    linha(/^const CANAIS_CFG = [^\n]+$/m, 'os canais'), linha(/^const canalKey = [^\n]+$/m, 'o canalKey'),
    recorte('function freteDoPedido(h){', '/* 14/12 (o Diego:', 'a decisão do frete'),
    recorte('/* ═══ MADEIRA MADEIRA — A COMISSÃO É POR GRUPO DO PRODUTO', '/* 15/12 (Codex A094/A095) — O FRETE DO PEDIDO', 'o bloco do MadeiraMadeira'),
    recorte('function calcPL(h){', '\n/* de onde veio a tarifa do pedido', 'o cálculo do pedido (calcPL)')].join('\n');
  /* linhas do histórico (um pedido) → o pedido como o painel o tem: valor, itens com o nome e o custo, e o frete do Bling */
  return (linhasDoPedido, taxas, doBling) => {   /* doBling: a comissão que o Bling trouxe */
    const vp = linhasDoPedido.reduce((a, l) => a + l.valor_produto, 0);
    const fr = linhasDoPedido.reduce((a, l) => a + (Number(l.frete_vendedor) || 0), 0);
    const h = { numero: 1, marketplace: 'madeira', valor: vp, vprod_nf: vp, frete_mkt: fr > 0 ? fr : null, taxa_mkt: doBling || null,
      itens: linhasDoPedido.map((l) => ({ sku: l.sku, qtd: l.quantidade, custo: l.custo == null ? null : l.custo / l.quantidade, valor_total: l.valor_produto, descricao: l.descricao })) };
    const p = new Function('SKUINFO', '_pedidosDaTela', 'CFG', 'aliqDe', 'diaVenda', 'tarifaEstimadaTikTok', '_plMLFee', 'h', require('./_imposto-da-tela') + pecas + '\nreturn calcPL(h);')(
      {}, [], { taxas: taxas || {}, aliquotas: {}, flex: {} }, () => 10, () => '2026-12-01', () => null, {}, h);
    return { margem: p.mc == null ? null : r2(p.mc), comissao: r2(p.tarifa) };
  };
}

function montar(empresa, cfg) {
  const cache = fs.mkdtempSync(path.join(TMP, empresa + '-'));
  fs.writeFileSync(path.join(cache, '_custos.json'), '{}');
  fs.writeFileSync(path.join(cache, '_config-fiscal.json'), JSON.stringify(Object.assign({ aliquotas: { '2026-12': 10 } }, cfg || {})));
  const h = rotasHistorico({ empresa, modulo: 'teste', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }),
    CACHE_DIR: cache, CONFERIDOS_FILE: path.join(cache, 'conf.json'), readJson: lerJson, writeJson: () => {}, ehAdmin: () => true,
    blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0,
    json: (res, st, b) => { res.body = b; res.st = st; }, histCache: {}, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => {} });
  return async (rota, q) => {
    const r = {};
    const url = '/teste/' + rota + '?k=chave-teste&' + q;
    await h({ method: 'GET', headers: {}, url }, r, new URL('http://x' + url));
    assert.ok(r.body && r.body.ok, empresa + ': a rota ' + rota + ' não respondeu: ' + JSON.stringify(r.body).slice(0, 200));
    return r.body;
  };
}

/* a linha do MM como o backfill grava HOJE quando o Bling não traz a comissão: parcelas e margem nulas, fonte ausente */
const venda = (o) => Object.assign({ numero_pedido: '1', numero_loja: 'MM1', canal: 'madeira', data_venda: '2026-12-01', sku: 'A', descricao: 'Banqueta Alta Infantil Azul', quantidade: 1, uf: 'SP',
  valor_produto: 100, valor_nota: 100, custo: 40, comissao: null, frete_vendedor: null, imposto: 10, margem: null, comissao_fonte: 'ausente', frete_fonte: 'ausente' }, o || {});

/* as sete leituras da mesma venda: total, canal, dia, SKU, estado, lista, busca */
async function todas(ler, q) {
  const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
  const l = await ler('historico-linhas', 'de=2026-12-01&ate=2026-12-01');
  const b = await ler('buscar-lucro', 'q=' + (q || 'MM1'));
  const pl = l.pedidos.find((p) => p.canal === 'madeira'), pb = b.pedidos.find((p) => p.canal === 'madeira');
  return {
    margens: [r2(a.totais.margem), r2(a.canais.madeira.mar), r2(Object.values(a.dias)[0].mar), r2(a.skus.reduce((s, x) => s + x.mar, 0)), r2(a.ufs.reduce((s, x) => s + x.mar, 0)), pl.margem, pb.mc],
    comissoes: [r2(a.totais.comissao), r2(a.canais.madeira.com), r2(Object.values(a.dias)[0].com), pl.comissao, pb.comissao],
    fretes: [r2(a.totais.frete), pl.frete, pb.frete],
    estimadas: a.totais.madeira_tarifa_estimada,
    fin: [a.totais.financeiro.completo, pl.financeiro, pb.financeiro],
    incompleta: [!!pl.margem_incompleta, !!pb.mc_incompleta],
    a, pl, pb,
  };
}

(async () => {
  for (const emp of ['girassol', 'amb', 'good']) {
    const sete = (v) => [v, v, v, v, v, v, v];
    const cinco = (v) => [v, v, v, v, v];
    const tela = contaDaTela(emp === 'amb' ? 'ambtotal' : emp);   /* a tela chama a AMB de 'ambtotal'; o histórico, de 'amb' */
    /* a tela e o servidor: a mesma venda dá a mesma margem e a mesma comissão */
    const igualATela = (oQue, t, taxas, doBling) => { const c = tela(base, taxas, doBling);
      assert.deepStrictEqual([t.margens[0], t.comissoes[0]], [c.margem, c.comissao], emp + ': ' + oQue + ' — o Mês/Ano (margem ' + t.margens[0] + ', comissão ' + t.comissoes[0] + ') tem que bater com a conta da tela dos dias recentes (margem ' + c.margem + ', comissão ' + c.comissao + ')'); };

    /* 1. a linha de hoje (tudo nulo): 19% de Móveis + R$ 5 = 24 → 100 − 10 − 24 − 40 = 26 em TODA leitura, como ESTIMADA */
    base = [venda()];
    let ler = montar(emp), t = await todas(ler);
    assert.deepStrictEqual(t.margens, sete(26), emp + ': o pedido do MM sem comissão gravada tem a margem pela tabela de grupos em TODA leitura (total, canal, dia, SKU, estado, lista, busca) — o Mês/Ano o deixava fora: ' + t.margens);
    assert.deepStrictEqual([t.comissoes, t.fretes], [cinco(24), [0, 0, 0]], emp + ': a comissão (19 + 5) em toda leitura, e o frete zero (a taxa fixa já está na comissão): ' + JSON.stringify([t.comissoes, t.fretes]));
    igualATela('o móvel', t);
    assert.deepStrictEqual([t.estimadas, t.fin, t.incompleta], [1, [false, 'estimado', 'estimado'], [false, false]], emp + ': é ESTIMADA (nunca "completa"), e o pedido não fica incompleto: ' + JSON.stringify([t.estimadas, t.fin, t.incompleta]));
    assert.deepStrictEqual([t.a.totais.financeiro.por_linha, t.a.totais.financeiro.comissao, t.a.totais.financeiro.frete, t.a.totais.financeiro.pedidos_nao_reais, t.a.totais.financeiro.por_canal.madeira, t.a.totais.fora_da_conta.linhas],
      [{ real: 0, estimado: 1, ausente: 0 }, { real: 0, estimado: 1, ausente: 0 }, { real: 0, estimado: 1, ausente: 0 }, 1, { estimado: 1, ausente: 0 }, 0],
      emp + ': as fontes do período contam a linha como estimada, e ela sai do "fora da conta": ' + JSON.stringify(t.a.totais.financeiro));

    /* 2. a linha antiga (de antes de a fonte existir): comissão e frete ZERO gravados, margem 50 (inflada), sem fonte */
    base = [venda({ comissao: 0, frete_vendedor: 0, margem: 50, comissao_fonte: null, frete_fonte: null })];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, t.estimadas, t.fin], [sete(26), cinco(24), 1, [false, 'estimado', 'estimado']], emp + ': a linha antiga (margem gravada com comissão zero) perde a comissão da tabela: ' + t.margens);

    /* 3. o Bling trouxe a comissão (17,6% puros, a linha da GOOD: sem frete, sem margem): é ela, mais os R$ 5 do Madeira Envios → 100 − 10 − 22,60 − 40 */
    const doBling = (o) => venda(Object.assign({ comissao: 17.6, comissao_fonte: 'real' }, o));
    base = [doBling()];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, t.estimadas, t.fin], [sete(27.4), cinco(22.6), 0, [false, 'estimado', 'estimado']], emp + ': a comissão do Bling + R$ 5: ' + t.margens);
    igualATela('com a comissão do Bling', t, null, 17.6);
    assert.strictEqual(t.a.totais.fora_da_conta.linhas, 0, emp + ': volta pra conta do lucro');
    assert.deepStrictEqual(t.a.totais.financeiro.comissao, { real: 0, estimado: 1, ausente: 0 }, emp + ': com os R$ 5 da regra, a comissão é estimada');
    /* …a linha antiga, com a margem gravada sem os R$ 5; e o frete que veio do Bling continua saindo */
    base = [doBling({ frete_vendedor: 0, margem: 32.4, frete_fonte: 'real' })];
    ler = montar(emp); t = await todas(ler); assert.deepStrictEqual([t.margens, t.comissoes], [sete(27.4), cinco(22.6)], emp + ': ' + t.margens);
    base = [doBling({ frete_vendedor: 8, frete_fonte: 'real' })];
    ler = montar(emp); t = await todas(ler); assert.deepStrictEqual([t.margens, t.fretes], [sete(19.4), [8, 8, 8]], emp + ': ' + t.margens); igualATela('com a comissão e o frete do Bling', t, null, 17.6);
    /* …um centavo de arredondamento não atrapalha; o % da ⚙️ também vale; a que já tem os R$ 5 (a do canal, ou 19% + 5 do grupo) e um valor qualquer ficam como vieram */
    for (const [com, cfg, espera] of [[17.61, null, 22.61], [12, { taxas: { madeira: 12 } }, 17], [12, null, 12], [22.6, null, 22.6], [24, null, 24], [19, null, 19], [17.63, null, 17.63]]) {
      base = [doBling({ comissao: com, frete_vendedor: 0, frete_fonte: 'real' })]; ler = montar(emp, cfg); t = await todas(ler);
      assert.deepStrictEqual(t.comissoes, cinco(espera), emp + ': comissão ' + com + ' → ' + t.comissoes); igualATela('comissão ' + com, t, cfg && cfg.taxas, com); }
    for (const [com, fora] of [[20, 1], [24, 0]]) { base = [doBling({ comissao: com })]; ler = montar(emp); t = await todas(ler);
      assert.strictEqual(t.a.totais.fora_da_conta.linhas, fora, emp + ': sem frete, a comissão ' + com + (fora ? ' não se sabe o que é: segue fora' : ' é a tarifa inteira: nada falta')); }
    /* …15% + R$ 5 = 23,75, que também é 19% dos mesmos R$ 125; e 15% + 5 = 17,6% em R$ 192,31: a tarifa inteira vem primeiro (Codex #2188) */
    for (const [v, com] of [[125, 23.75], [192.31, 33.85]]) { base = [doBling({ descricao: 'Lixa Massa 225', valor_produto: v, valor_nota: v, comissao: com, imposto: r2(v / 10) })]; ler = montar(emp); t = await todas(ler);
      assert.deepStrictEqual([t.comissoes, t.a.totais.fora_da_conta.linhas], [cinco(com), 0], emp + ': ' + v + ' → ' + t.comissoes); igualATela('a tarifa inteira de R$ ' + v, t, null, com); }
    /* …a tarifa inteira, confirmada: nada mudou, segue REAL; com o frete por saber, só ele é estimado (Codex #2188) */
    base = [doBling({ comissao: 22.6, frete_vendedor: 0, frete_fonte: 'real', margem: 27.4 })]; ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, t.fin], [sete(27.4), cinco(22.6), [true, 'real', 'real']], emp + ': confirmada e inteira: ' + t.fin);
    base = [doBling({ comissao: 22.6 })]; ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.a.totais.financeiro.comissao, t.a.totais.financeiro.frete], [sete(27.4), { real: 1, estimado: 0, ausente: 0 }, { real: 0, estimado: 1, ausente: 0 }], emp + ': só o frete é estimado');
    /* …cinco itens: o motor arredondou a comissão de cada um (88,18 virou 5 × 17,64 = 88,20) e o percentual ainda é reconhecido (Codex #2188) */
    base = ['A', 'B', 'C', 'D', 'E'].map((sku) => doBling({ sku, valor_produto: 100.2, valor_nota: 100.2, comissao: 17.64, imposto: 10.02 })); ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.comissoes, t.a.totais.fora_da_conta.linhas], [cinco(93.2), 0], emp + ': cinco itens: ' + t.comissoes);
    /* …duas linhas: os R$ 5 UMA vez, pelo valor (3,33 + 1,67), mesmo com o rateio do Bling zerando uma */
    base = [doBling({ sku: 'A' }), doBling({ sku: 'B', valor_produto: 50, valor_nota: 50, custo: 20, imposto: 5, comissao: 8.8 })];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, Object.fromEntries(t.a.skus.map((x) => [x.sku, r2(x.mar)]))], [sete(43.6), cinco(31.4), { A: 29.07, B: 14.53 }], emp + ': ' + t.margens);
    base = [doBling({ sku: 'A', frete_vendedor: 0, margem: 32.4, frete_fonte: 'real' }),
            venda({ sku: 'B', descricao: 'Brinde', valor_produto: 0.01, valor_nota: 0.01, custo: 0, imposto: 0, comissao: 0, frete_vendedor: 0, margem: 0.01, comissao_fonte: 'real', frete_fonte: 'real' })];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.comissoes, t.estimadas], [cinco(22.6), 0], emp + ': uma linha com a comissão do Bling: o pedido inteiro é dela: ' + t.comissoes);
    /* …a peça em garantia (zero confirmado pelo vigia-vendas) não ganha tarifa */
    base = [venda({ valor_produto: 0.1, valor_nota: 0.1, custo: 6.79, imposto: 0.01, comissao: 0, frete_vendedor: 0, margem: -6.7, comissao_fonte: 'real', frete_fonte: 'real' })];
    ler = montar(emp); t = await todas(ler); assert.deepStrictEqual([t.margens, t.comissoes], [sete(-6.7), cinco(0)], emp + ': a peça em garantia: ' + t.margens);

    /* 4. duas linhas de grupos diferentes (lixa R$ 100 em SP… o pedido é um só; SKUs A e B): 15 + 8,80 + 5 = 28,80 */
    base = [venda({ sku: 'A', descricao: 'Lixa Massa 225 Grão 120', valor_produto: 100, valor_nota: 100, custo: 40, imposto: 10 }),
            venda({ sku: 'B', descricao: 'Luminária Pendente Industrial', valor_produto: 50, valor_nota: 50, custo: 20, imposto: 5 })];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, t.estimadas], [sete(46.2), cinco(28.8), 1], emp + ': dois grupos no mesmo pedido (150 − 15 − 28,80 − 60 = 46,20), os R$ 5 UMA vez: ' + t.margens);
    igualATela('dois grupos no mesmo pedido', t);
    assert.deepStrictEqual(Object.fromEntries(t.a.skus.map((x) => [x.sku, r2(x.mar)])), { A: 31.67, B: 14.53 }, emp + ': cada SKU com o % do grupo DELE e a parte dele na taxa fixa (100 − 10 − 18,33 − 40 · 50 − 5 − 10,47 − 20)');

    /* 5. o item sem grupo: o % da ⚙️ (12) — e 17,6 quando a ⚙️ não tem */
    base = [venda({ descricao: 'Suporte Articulado Universal' })];
    ler = montar(emp, { taxas: { madeira: 12 } }); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes], [sete(33), cinco(17)], emp + ': sem grupo com a ⚙️ em 12%: 12 + 5 = 17 → 33: ' + t.margens);
    igualATela('o sem grupo com a ⚙️ em 12%', t, { madeira: 12 });
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes], [sete(27.4), cinco(22.6)], emp + ': sem grupo e sem ⚙️: 17,6 + 5 = 22,60 → 27,40: ' + t.margens);
    igualATela('o sem grupo sem ⚙️', t);
    /* …e o item COM grupo não olha a ⚙️ */
    base = [venda()];
    ler = montar(emp, { taxas: { madeira: 12 } }); t = await todas(ler);
    assert.deepStrictEqual(t.comissoes, cinco(24), emp + ': o item com grupo usa o % do grupo, não o da ⚙️: ' + t.comissoes);

    /* 6. a linha sem custo: a comissão entra no total, a margem segue FORA (como em qualquer canal) */
    base = [venda({ custo: null })];
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      const l = await ler('historico-linhas', 'de=2026-12-01&ate=2026-12-01');
      assert.deepStrictEqual([r2(a.totais.margem), r2(a.totais.comissao), a.totais.fora_da_conta.linhas, a.totais.madeira_tarifa_estimada, l.pedidos[0].comissao, !!l.pedidos[0].margem_incompleta],
        [0, 24, 1, 1, 24, true], emp + ': sem custo não há margem — a comissão é conhecida, a margem não: ' + JSON.stringify([a.totais.margem, a.totais.comissao, a.totais.fora_da_conta])); }

    /* 7. o frete que veio do Bling (R$ 8) fica e sai da margem; a comissão é a da tabela */
    base = [venda({ frete_vendedor: 8, frete_fonte: 'real' })];
    ler = montar(emp); t = await todas(ler);
    assert.deepStrictEqual([t.margens, t.comissoes, t.fretes, t.fin], [sete(18), cinco(24), [8, 8, 8], [false, 'estimado', 'estimado']], emp + ': o frete gravado continua (100 − 10 − 24 − 8 − 40 = 18): ' + t.margens);
    igualATela('com o frete do Bling', t);
    assert.deepStrictEqual(t.a.totais.financeiro.frete, { real: 1, estimado: 0, ausente: 0 }, emp + ': o frete que veio segue REAL (só a comissão é estimada)');

    /* 8. o que NÃO é disto: outro canal sem comissão e o pedido do MM sem número ficam como estavam (fora da conta) */
    base = [venda({ canal: 'shopee', numero_loja: 'SH1' })];
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([r2(a.totais.margem), r2(a.totais.comissao), a.totais.fora_da_conta.linhas, a.totais.madeira_tarifa_estimada, a.totais.financeiro.por_linha.ausente], [0, 0, 1, 0, 1], emp + ': outro canal sem comissão não ganha a tabela do MM'); }
    base = [venda({ numero_pedido: null })];
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([r2(a.totais.comissao), a.totais.fora_da_conta.linhas, a.totais.madeira_tarifa_estimada], [0, 1, 0], emp + ': linha do MM sem número de pedido: não dá pra fechar a taxa fixa do pedido — fica como está'); }
    /* o canal escrito de outro jeito no banco continua sendo o MM */
    base = [venda({ canal: 'Madeira' })];
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([r2(a.totais.margem), a.totais.madeira_tarifa_estimada], [26, 1], emp + ': "Madeira" com maiúscula é o mesmo canal'); }

    /* 9. PÁGINAS. 999 linhas de outro canal + o pedido do MM de duas linhas: a 1ª fecha a página 1, a 2ª abre a 2 —
       é UM pedido (28,80), não dois (15 + 5 e 8,80 + 5 = 33,80) */
    const enche = (n) => Array.from({ length: n }, (_, i) => venda({ numero_pedido: 'A' + String(i).padStart(5, '0'), numero_loja: 'SH' + i, canal: 'shopee', sku: 'S', descricao: 'x', valor_produto: 10, valor_nota: 10, custo: 4, imposto: 1,
      comissao: 2, frete_vendedor: 0, margem: 3, comissao_fonte: 'real', frete_fonte: 'real' }));
    const doMM = [venda({ numero_pedido: 'Z1', sku: 'A', descricao: 'Lixa Massa 225 Grão 120', custo: 40, imposto: 10 }),
                  venda({ numero_pedido: 'Z1', sku: 'B', descricao: 'Luminária Pendente Industrial', valor_produto: 50, valor_nota: 50, custo: 20, imposto: 5 })];
    base = enche(999).concat(doMM);
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([a.paginas, r2(a.canais.madeira.com), r2(a.canais.madeira.mar), a.totais.madeira_tarifa_estimada, a.totais.itens, r2(a.canais.shopee.mar)], [2, 28.8, 46.2, 1, 1001, 2997],
        emp + ': o pedido do MM cortado entre duas páginas é UM pedido (R$ 5 uma vez): ' + JSON.stringify([a.paginas, a.canais.madeira, a.totais.madeira_tarifa_estimada, a.totais.itens])); }
    /* a página 1 fecha CHEIA exatamente no fim do pedido do MM (998 + 2 = 1.000): a 2ª vem vazia e o pedido não se perde */
    base = enche(998).concat(doMM);
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([a.paginas, r2(a.canais.madeira.com), r2(a.canais.madeira.mar), a.totais.madeira_tarifa_estimada, a.totais.itens, a.totais.pedidos], [1, 28.8, 46.2, 1, 1000, 999],
        emp + ': o pedido do MM que fecha a página cheia não se perde quando a seguinte vem vazia: ' + JSON.stringify([a.paginas, a.canais.madeira, a.totais.itens, a.totais.pedidos])); }
    /* o TETO da leitura (60 mil linhas): a página 60 é a última que a rota lê — o pedido do MM que a fecha não pode ficar
       esperando uma página que não vem (uma empresa basta: a peça é a mesma) */
    if (emp === 'good') {
      base = enche(59998).concat(doMM);
      ler = montar(emp);
      const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([a.paginas, a.truncado, a.totais.itens, r2(a.canais.madeira.com), a.totais.madeira_tarifa_estimada], [60, false, 60000, 28.8, 1],   /* 28/12 (Codex A126): 60 mil exatos é o período inteiro, não um corte */
        emp + ': no teto de 60 mil linhas o pedido do MM do fim da última página entra na conta: ' + JSON.stringify([a.paginas, a.truncado, a.totais.itens, a.canais.madeira, a.totais.madeira_tarifa_estimada]));
    }
    /* sem pedido do MM no fim, a leitura em páginas segue igual (1.000 de outro canal + nada) */
    base = enche(1000);
    ler = montar(emp);
    { const a = await ler('historico-longo', 'de=2026-12-01&ate=2026-12-01&fresh=1&so_leitura=1');
      assert.deepStrictEqual([a.paginas, a.totais.itens, r2(a.totais.margem), a.totais.madeira_tarifa_estimada], [1, 1000, 3000, 0], emp + ': a página cheia sem MM: ' + JSON.stringify([a.paginas, a.totais.itens, a.totais.margem])); }
  }
  console.log('ok — MadeiraMadeira no histórico (as três empresas): a regra do servidor é a da tela letra por letra; o pedido sem comissão gravada tem a da tabela por grupo + R$ 5 em TODA leitura (total, canal, dia, SKU, estado, lista e busca), como estimada e fora do "fora da conta"; a linha antiga perde a comissão; o pedido com a do Bling não muda; o sem grupo usa o % da ⚙️; o frete gravado fica; e o pedido cortado entre páginas é um só');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
