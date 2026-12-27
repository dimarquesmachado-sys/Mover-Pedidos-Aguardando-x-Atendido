'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 23/12 — O MOTOBOY DO FLEX DO MERCADO LIVRE ENTRA NO FRETE DO HISTÓRICO.

   O caso (AMBTotal, 01–21/12, conferido pedido a pedido contra o Jodda): TODA venda Flex do ML estava com o frete AUSENTE
   e a margem fora do total — o ML não cobra frete no Flex, o Bling traz zero, a fonte caía em 'zero'. O custo existe: o dono,
   23/12 — "a gente paga 12 reais por entrega pro motoqueiro q faz mercadolivre". A regra é a do dashboard nas vendas do dia
   (frete real do ML > motoboy do Flex > frete do Bling) e a mesma que o Flex da Shopee já tinha no motor.

   Prova com o motor DE PRODUÇÃO (lib/checkout/backfill-rodar → backfill-motor), Bling e Supabase de mentira, nas TRÊS
   empresas (o classificador Flex é o de cada uma):
     1. Flex do ML, Bling sem frete → frete 12, fonte `estimado`, margem inteira (= venda − custo − comissão − 12 − imposto);
     2. Flex do ML com o frete do COMPRADOR no Bling → o motoboy passa na frente (12, não 9);
     3. Flex do ML com frete COBRADO na fatura → a fatura manda (real);
     4. ML que NÃO é Flex sem frete → continua ausente e fora da margem (ninguém inventa frete);
     5. dois itens → o motoboy é UM por pedido, repartido pelo valor;
     6. a ⚙️: `flex.ml` 15 → 15; 0 → zero pela regra (estimado, margem inteira); sem config → 12;
     7. Magalu e venda sem marketplace não ganham motoboy;
     8. o que o ML repassa abate o motoboy: do extrato do Mercado Pago (25/12) ou, antes dele, o frete que o comprador pagou (27/12) — e aí a fonte é `real`. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
process.env.GIRABKP_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gir-')); process.env.TIKTOK_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-'));
const fetchStub = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '{}' });
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: fetchStub };

const LJ = { ml: 206017293, magalu: 206018666, outro: 0 };
const FLEX = { volumes: [{ servico: 'Mercado Envios Flex' }] };
const pedidos = [
  { id: 1, numero: 9001, nl: '2000020000000001', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: FLEX },
  { id: 2, numero: 9002, nl: '2000020000000002', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 9 }, transporte: FLEX },
  { id: 3, numero: 9003, nl: '2000020000000003', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: FLEX },
  { id: 4, numero: 9004, nl: '2000020000000004', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: { volumes: [{ servico: 'Mercado Envios Coleta' }] } },
  { id: 5, numero: 9005, nl: '2000020000000005', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 75 }, { codigo: 'B1', quantidade: 1, valor: 25 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: FLEX },
  /* 27/12: o comprador pagou o frete (a nota vale 9,99 a mais que os produtos) — a venda do dia, antes de o extrato existir */
  { id: 7, numero: 9007, nl: '2000020000000007', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 75 }, { codigo: 'B1', quantidade: 1, valor: 25 }], frete: 9.99, taxas: { taxaComissao: 14, custoFrete: 9.99 }, transporte: FLEX },
  { id: 8, numero: 9008, nl: '2000020000000008', lj: LJ.ml, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], frete: 9.99, taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: { volumes: [{ servico: 'Mercado Envios Coleta' }] } },
  { id: 6, numero: 9006, nl: 'LU-666', lj: LJ.magalu, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: FLEX },
];
const blingGet = async (p) => {
  if (/^\/situacoes\/modulos$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 98310, nome: 'Vendas' }] } };
  if (/^\/situacoes\/modulos\/98310$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }] } };
  if (/^\/pedidos\/vendas\?/.test(p)) return { ok: true, status: 200, data: { data: /pagina=1(&|$)/.test(p) ? pedidos.map((x) => ({ id: x.id, numero: x.numero, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: x.lj } })) : [] } };
  const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p);
  if (m) { const x = pedidos.find((y) => String(y.id) === m[1]);
    return { ok: true, status: 200, data: { data: { id: x.id, numero: x.numero, numeroPedidoLoja: x.nl, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: x.lj },
      itens: x.itens.map((it) => Object.assign({ descricao: 'p ' + it.codigo }, it)), total: x.itens.reduce((a, it) => a + it.valor * it.quantidade, 0) + (x.frete || 0),
      taxas: x.taxas, contato: { endereco: { uf: 'SP' } }, transporte: x.transporte } } }; }
  return { ok: true, status: 200, data: { data: [] } };
};
const COMUM = { girassol: '../girassol-backup-offline/comum', good: '../good-checkout-offline/comum', amb: '../amb-checkout-offline/comum' };

(async () => {
  const _log = console.log; console.log = () => {};
  let falhou = null;
  try {
    const readJson = (f, pad) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return pad; } };
    const gbo = require(path.join(raiz, 'lib', 'checkout', 'backfill-rodar.js'));
    const LOJA_MKT = { [LJ.ml]: 'ml', [LJ.magalu]: 'magalu' };
    const rodar = async (empresa, flexCfg, fetchMP) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flexml-'));
      fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ A1: { custo: 20 }, B1: { custo: 5 } }));
      const cfg = { aliquotas: { '2026-10': 10 }, taxas: { magalu: 16 } }; if (flexCfg !== undefined) cfg.flex = flexCfg;
      fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify(cfg));
      const gravadas = [];
      const LVR = require(path.join(raiz, 'lib', 'checkout', 'flex-repasse-livro.js')), anunciada = [];   /* o livro no instante de cada escrita no banco */
      const supaReq = async (emp, met, q, body) => { if (met !== 'GET') { const v = LVR.lerMes(dir, '2026-10').vendas['2000020000000007']; anunciada.push(v ? !!v.a_gravar : null); } if (met === 'POST' && Array.isArray(body)) gravadas.push(...body.map((l) => Object.assign({}, l))); return { ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }; };
      const estado = { rodando: false, empresa: null, de: null, ate: null, pagina: 0, pedidos: 0, itens: 0, gravados: 0, erros: 0, fase: 'parado', inicio: null, fim: null, msg: '' };
      const comum = require(COMUM[empresa]);
      const ctx = { estadoBackfill: estado, blingGet, readJson, CACHE_DIR: dir, supaReq, supaCount: async () => 3,
        DEFAULT_ALIQ_BK: { '2026-10': 10 }, aliqReserva: 10, custoVigenteEm: () => null,
        mapasBilling: async () => ({ com: {}, fre: { '2000020000000003': 21.5 } }), garantirTokenML: async () => null,
        escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT, magaluFreteSkuLer: () => ({}),
        creditosFlex: async () => ({}), magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false,
        ehFlex: comum.ehFlex, fetchMP, garantirSitCancel: async () => ({ ids: [12] }) };
      const r = await gbo.backfillVendas('2026-10-05', '2026-10-05', empresa, ctx);
      assert.ok(r && r.ok !== false && r.desfecho !== 'abortado', empresa + ': a rodada não fechou: ' + JSON.stringify(r && { d: r.desfecho, m: r.msg }));
      const de = (nl) => gravadas.filter((l) => l.numero_loja === nl);
      return { de, gravadas, flex_ml: r.flex_ml, anunciada, v7: LVR.lerMes(dir, '2026-10').vendas['2000020000000007'] };
    };
    const r2 = (n) => Math.round(n * 100) / 100;

    for (const empresa of ['girassol', 'good', 'amb']) {
      const X = await rodar(empresa);   // sem `flex` na config: o padrão do dashboard (12)
      /* 1. Flex do ML sem frete no Bling */
      let l = X.de('2000020000000001'); assert.strictEqual(l.length, 1, empresa + ': a venda Flex não foi gravada');
      assert.strictEqual(l[0].frete_vendedor, 12, empresa + ': o Flex do ML tem que levar o motoboy (12) no frete — era o bug: ficava nulo');
      assert.strictEqual(l[0].frete_fonte, 'estimado', empresa + ': o motoboy é regra da empresa: fonte estimado, nunca ausente nem real');
      assert.strictEqual(l[0].comissao_fonte, 'real');
      assert.strictEqual(l[0].margem, r2(100 - 20 - l[0].comissao - 12 - l[0].imposto), empresa + ': a margem da venda Flex tem que sair INTEIRA, com o motoboy descontado');
      assert.ok(l[0].margem != null && l[0].margem < 100 - 20 - l[0].comissao - l[0].imposto, 'a margem não pode ignorar o motoboy');
      /* 2. o frete do comprador no Bling não é custo da loja: o motoboy passa na frente */
      l = X.de('2000020000000002'); assert.strictEqual(l[0].frete_vendedor, 12, empresa + ': no Flex o frete do Bling (9) é o do comprador — o custo é o motoboy');
      assert.strictEqual(l[0].frete_fonte, 'estimado');
      /* 3. o ML COBROU frete na fatura: a fatura manda */
      l = X.de('2000020000000003'); assert.strictEqual(l[0].frete_vendedor, 21.5, empresa + ': frete cobrado na fatura do ML tem que mandar');
      assert.strictEqual(l[0].frete_fonte, 'real');
      /* 4. ML que não é Flex, sem frete: continua ausente (ninguém inventa) */
      l = X.de('2000020000000004'); assert.strictEqual(l[0].frete_vendedor, null, empresa + ': venda que NÃO é Flex não ganha motoboy');
      assert.strictEqual(l[0].frete_fonte, 'ausente'); assert.strictEqual(l[0].margem, null);
      /* 5. dois itens: UM motoboy, repartido pelo valor */
      l = X.de('2000020000000005'); assert.strictEqual(l.length, 2);
      assert.strictEqual(r2(l[0].frete_vendedor + l[1].frete_vendedor), 12, empresa + ': o motoboy é um por PEDIDO, não por item');
      assert.deepStrictEqual(l.map((x) => x.frete_vendedor).sort((a, b) => a - b), [3, 9]);
      assert.ok(l.every((x) => x.frete_fonte === 'estimado' && x.margem != null));
      /* 27/12 — o comprador pagou 9,99 de frete: é o que o ML repassa, sabido na hora. Um motoboy só, repartido, e a conta fechada (real) */
      l = X.de('2000020000000007'); assert.deepStrictEqual([r2(l[0].frete_vendedor + l[1].frete_vendedor), l.map((x) => x.frete_fonte), l.every((x) => x.margem != null)], [2.01, ['real', 'real'], true], empresa + ': o frete que o comprador pagou tem que abater o motoboy');
      l = X.de('2000020000000008'); assert.deepStrictEqual([l[0].frete_vendedor, l[0].frete_fonte], [null, 'ausente'], 'a que não é Flex não ganha nada com isso');
      assert.deepStrictEqual([X.flex_ml.do_comprador, X.flex_ml.sem_repasse], [1, 3]);
      /* Codex #2128: o livro sabe da venda antes da troca no banco, e confirma depois */
      assert.ok(X.anunciada.includes(true) && X.v7 && !X.v7.a_gravar, empresa + ': ' + JSON.stringify([X.anunciada, X.v7]));
      /* 7. Magalu (mesmo com o serviço escrito Flex) não ganha o motoboy do ML */
      l = X.de('LU-666'); assert.ok(l.length === 1 && l[0].frete_vendedor !== 12, empresa + ': o motoboy do ML vazou pra Magalu');
    }
    /* 6. a ⚙️ */
    let C = await rodar('amb', { ml: 15, shopee: 9 });
    assert.strictEqual(C.de('2000020000000001')[0].frete_vendedor, 15, 'o motoboy do ML é o da ⚙️ (flex.ml)');
    C = await rodar('amb', { shopee: 7, geral: 5 });
    assert.strictEqual(C.de('2000020000000001')[0].frete_vendedor, 12, 'sem flex.ml, o padrão do dashboard (12) — o da Shopee e o geral não valem pro ML');
    C = await rodar('amb', { ml: 0 });
    let z = C.de('2000020000000001')[0];
    assert.strictEqual(z.frete_vendedor, 0); assert.strictEqual(z.frete_fonte, 'estimado'); assert.ok(z.margem != null, 'motoboy zero na ⚙️ é decisão do dono: margem inteira');
    C = await rodar('amb', { ml: 'abc' });
    assert.strictEqual(C.de('2000020000000001')[0].frete_vendedor, 12, 'config ilegível não vira motoboy zero');
    C = await rodar('amb', { ml: -3 });
    z = C.de('2000020000000001')[0];
    assert.strictEqual(z.frete_vendedor, null, 'motoboy negativo não é custo: fica ausente, não vira crédito'); assert.strictEqual(z.frete_fonte, 'ausente');

    /* 8. 25/12 — o que o ML repassa pelo envio (extrato do Mercado Pago) abate o motoboy, nas três empresas e com o token de cada uma */
    const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID,SHIPPING_ID,PACK_ID';
    const L = (dia, mov, desc, cred, deb, envio, venda, pack) => [dia + 'T10:00:00.000-03:00', mov, '', 'release', desc, cred, deb, envio, venda, '48' + mov, pack || ''].join(',');
    const csv = [CAB, L('2026-10-14', 1, 'payment', '86.00', '0.00', '0.00', '2000020000000001'), L('2026-10-14', 2, 'shipping', '10.99', '0.00', '0.00', '2000020000000001'),
      L('2026-10-20', 3, 'shipping', '14.50', '0.00', '0.00', '2000099999999999', '2000020000000002'),            /* o número que o Bling tem é o do PACOTE */
      L('2026-10-14', 4, 'shipping', '9.00', '0.00', '0.00', '2000020000000003'), L('2026-10-14', 5, 'shipping', '9.00', '0.00', '0.00', '2000020000000004'),
      L('2026-11-30', 6, 'shipping', '1.49', '0.00', '0.00', '2000020000000005')].join('\n') + '\n';                /* liberada quase dois meses depois */
    for (const empresa of ['girassol', 'good', 'amb']) {
      const pediu = [], v = 'MP_ACCESS_TOKEN_' + empresa.toUpperCase(); process.env[v] = 'tok-' + empresa;
      const mp = (lista) => async (url, op) => { assert.strictEqual(op.method, 'GET'); assert.strictEqual(op.headers.Authorization, 'Bearer tok-' + empresa); pediu.push(url);
        const corpo = /\/list$/.test(url) ? lista : csv; return { status: 200, headers: { get: () => null }, body: (async function* () { yield Buffer.from(corpo); })() }; };
      const EX = require(path.join(raiz, 'lib', 'checkout', 'chat-extrato-mp.js')); EX._listas.clear(); const lanc = EX.lancamentos; let leituras = 0; EX.lancamentos = (...a) => { leituras++; return lanc(...a); };
      const boa = JSON.stringify([{ file_name: 'lib-x.csv', begin_date: '2026-10-01T03:00:00Z', end_date: '2026-12-01T02:59:59Z', generation_date: '2026-12-02', status: 'enabled' }]);
      let R = await rodar(empresa, undefined, mp(boa));
      let f = R.de('2000020000000001')[0]; assert.strictEqual(f.frete_vendedor, 1.01, empresa + ': o repasse do envio tem que abater o motoboy (12 − 10,99)');
      assert.strictEqual(f.frete_fonte, 'real', empresa + ': sabido o repasse, a conta está fechada'); assert.strictEqual(f.margem, r2(100 - 20 - f.comissao - 1.01 - f.imposto));
      f = R.de('2000020000000002')[0]; assert.strictEqual(f.frete_vendedor, -2.5, empresa + ': pelo pacote; repasse maior que o motoboy vira crédito'); assert.strictEqual(f.margem, r2(100 - 20 - f.comissao + 2.5 - f.imposto));
      assert.strictEqual(R.de('2000020000000003')[0].frete_vendedor, 21.5, 'a fatura continua mandando'); assert.strictEqual(R.de('2000020000000004')[0].frete_vendedor, null, 'quem não é Flex não entra');
      assert.strictEqual(r2(R.de('2000020000000005').reduce((a, x) => a + x.frete_vendedor, 0)), 10.51, 'a venda liberada semanas depois também é achada, repartida entre os itens');
      assert.deepStrictEqual(R.flex_ml, { com_repasse: 4, sem_repasse: 0, provisorios: 4, do_comprador: 1, valor: 36.97, erro: null }); assert.strictEqual(leituras, 3, 'o extrato é lido UMA vez por rodada (3 janelas de até 30 dias): ' + leituras); EX.lancamentos = lanc;
      if (empresa !== 'amb') { delete process.env[v]; continue; }
      /* o extrato não veio: o motoboy inteiro, e a rodada diz */
      EX._listas.clear(); R = await rodar(empresa, undefined, mp('nada'));
      assert.strictEqual(R.de('2000020000000001')[0].frete_vendedor, 12, 'sem saber o repasse, o motoboy fica inteiro'); assert.ok(R.flex_ml.sem_repasse === 3 && R.flex_ml.erro);
      delete process.env[v]; EX._listas.clear(); pediu.length = 0; R = await rodar(empresa, undefined, mp(boa));
      assert.ok(R.de('2000020000000001')[0].frete_vendedor === 12 && pediu.length === 0 && /Mercado Pago/.test(R.flex_ml.erro));
    }
    /* (Codex #1782) só relatórios DIÁRIOS: o repasse liberado no dia seguinte e o de quase dois meses depois são achados, e o que não foi lido é dito */
    { const FXP = require(path.join(raiz, 'lib', 'checkout', 'flex-repasse-mp.js')); const EX = require(path.join(raiz, 'lib', 'checkout', 'chat-extrato-mp.js'));
      const dia = (n) => new Date(Date.UTC(2026, 6, 1 + n)).toISOString().slice(0, 10); const lista = [], arqs = {};
      for (let n = 0; n < 75; n++) { const nome = 'd' + n + '.csv'; lista.push({ file_name: nome, begin_date: dia(n) + 'T03:00:00Z', end_date: dia(n + 1) + 'T02:59:59Z', generation_date: dia(n + 1), status: 'enabled' });
        arqs[nome] = [CAB].concat(n === 1 ? [L(dia(n), 1, 'shipping', '10.99', '0.00', '0.00', '111')] : n === 55 ? [L(dia(n), 2, 'shipping', '1.49', '0.00', '0.00', '222')] : []).join('\n') + '\n'; }
      const f = (quebra) => async (url) => { const nome = url.split('/').pop(); const st = nome === quebra ? 500 : 200; return { status: st, headers: { get: () => null }, body: (async function* () { yield Buffer.from(nome === 'list' ? JSON.stringify(lista) : arqs[nome]); })() }; };
      const novo = (quebra) => { EX._listas.clear(); return FXP.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'fx-')), de: dia(0), ate: dia(0), fetch: f(quebra) }); };
      let q = novo(); assert.deepStrictEqual([await q.daVenda('111'), await q.daVenda('222'), await q.daVenda('')], [10.99, 1.49, null]); assert.strictEqual(q.estado.erro, null);
      /* um relatório falhou: o estorno pode estar nele — ninguém recebe repasse pela metade, e a rodada diz */
      q = novo('d1.csv'); assert.deepStrictEqual([await q.daVenda('111'), await q.daVenda('222')], [null, null]); assert.ok(/1 relatório/.test(q.estado.erro) && q.estado.com_repasse === 0);
      /* o estorno que só traz o número do ENVIO, noutra janela, é da venda */
      arqs['d45.csv'] = [CAB, L(dia(45), 1, 'shipping_cancel', '0.00', '10.99', '0.00', '')].join('\n') + '\n';
      q = novo(); assert.deepStrictEqual([await q.daVenda('111'), await q.daVenda('222')], [0, 1.49]);
      /* um lançamento sem data legível pode ser o estorno de qualquer uma: ninguém recebe repasse, e a rodada diz */
      const bom = arqs['d45.csv']; arqs['d45.csv'] = bom.replace(dia(45), 'data-torta'); q = novo(); assert.strictEqual(await q.daVenda('222'), null); assert.ok(/sem data/.test(q.estado.erro)); arqs['d45.csv'] = bom;
      /* o ÚLTIMO relatório acaba no meio do dia: é o que ainda não foi publicado, não um buraco — as vendas seguem com o repasse */
      lista.splice(59); lista[58].end_date = dia(58) + 'T15:00:00Z'; q = novo(); assert.deepStrictEqual([await q.daVenda('111'), await q.daVenda('222')], [0, 1.49]);
      /* um dia sem relatório no meio: a venda que já tinha lançamento antes dele fica em dúvida; a de depois, não */
      lista.splice(50, 1); q = novo(); assert.deepStrictEqual([await q.daVenda('111'), await q.daVenda('222')], [null, 1.49]); }
    /* a soma da venda: estorno do envio desconta; envio também COBRADO, ou valor ilegível = não sei */
    { const S = require(path.join(raiz, 'lib', 'checkout', 'flex-repasse-mp.js')).somar; const FX = require(path.join(raiz, 'lib', 'checkout', 'flex-repasse-mp.js')).valor;
      const x = (venda, descricao, credito, debito, envio = 0) => ({ venda, pacote: null, descricao, credito, debito, envio });
      const s = S([x('A', 'shipping', 1099, 0), x('A', 'shipping_cancel', 0, 1099), x('A', 'payment', 5000, 0), x('B', 'shipping', 899, 0), x('B', 'payment', 100, 0, -500), x('C', 'shipping', null, 0), x('D', 'payment', 100, 0), x('E', 'shipping', 0, 300), x('F', 'shipping', 1099, 0), x('F', 'payment', 100, 0, null)]).vendas;
      assert.deepStrictEqual(['A', 'B', 'C', 'D', 'E', 'F', 'Z'].map((k) => FX(s.get(k))), [0, null, null, null, 0, null, null]);
      /* carrinho: duas vendas no pacote, e o estorno só traz o pacote (ou só o envio) — a parte de cada uma não se sabe; o total do pacote, sim */
      const y = (venda, pacote, remessa, descricao, credito, debito) => ({ venda, pacote, remessa, descricao, credito, debito, envio: 0 });
      let c = S([y('A', 'P', 'r1', 'shipping', 1099, 0), y('B', 'P', 'r2', 'shipping', 1099, 0), y(null, 'P', null, 'shipping_cancel', 0, 2198), y('C', 'Q', 'r3', 'shipping', 149, 0)]);
      assert.deepStrictEqual([FX(c.vendas.get('A')), FX(c.vendas.get('B')), FX(c.pacotes.get('P')), FX(c.vendas.get('C')), FX(c.pacotes.get('Q'))], [null, null, 0, 1.49, 1.49]);
      c = S([y('A', null, 'r9', 'shipping', 1099, 0), y('B', 'P', 'r9', 'shipping', 1099, 0), y(null, null, 'r9', 'shipping_cancel', 0, 1099)]);
      assert.deepStrictEqual([FX(c.vendas.get('A')), FX(c.vendas.get('B')), FX(c.pacotes.get('P'))], [null, null, null]);
      /* linha sem a venda que não mexe no envio não põe ninguém em dúvida */
      c = S([y('A', 'P', 'r1', 'shipping', 1099, 0), y(null, 'P', null, 'payout', 0, 500)]); assert.strictEqual(FX(c.vendas.get('A')), 10.99); }

    /* a fonte nova está no mapa (nome sem tradução viraria ausente) e o motor a usa */
    const F = require(path.join(raiz, 'lib', 'checkout', 'fonte-financeira.js'));
    assert.strictEqual(F.fonteFrete('flex_motoboy'), 'estimado'); assert.strictEqual(F.fonteFrete('flex_repasse'), 'real');
    assert.ok(/\? 'flex_motoboy' : 'flex_repasse'/.test(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'backfill-motor.js'), 'utf8')));
  } catch (e) { falhou = e; }
  console.log = _log;
  if (falhou) { console.error(falhou && falhou.stack || falhou); process.exit(1); }
  console.log('✓ histórico: o Flex do ML leva o motoboy da ⚙️ no frete (estimado, margem inteira) nas três empresas; a fatura manda quando cobra; quem não é Flex continua ausente');
  process.exit(0);
})();
