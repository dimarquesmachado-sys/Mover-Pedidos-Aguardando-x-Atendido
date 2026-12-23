'use strict';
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
     7. Magalu e venda sem marketplace não ganham motoboy. */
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
  { id: 6, numero: 9006, nl: 'LU-666', lj: LJ.magalu, itens: [{ codigo: 'A1', quantidade: 1, valor: 100 }], taxas: { taxaComissao: 14, custoFrete: 0 }, transporte: FLEX },
];
const blingGet = async (p) => {
  if (/^\/situacoes\/modulos$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 98310, nome: 'Vendas' }] } };
  if (/^\/situacoes\/modulos\/98310$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }] } };
  if (/^\/pedidos\/vendas\?/.test(p)) return { ok: true, status: 200, data: { data: /pagina=1(&|$)/.test(p) ? pedidos.map((x) => ({ id: x.id, numero: x.numero, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: x.lj } })) : [] } };
  const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p);
  if (m) { const x = pedidos.find((y) => String(y.id) === m[1]);
    return { ok: true, status: 200, data: { data: { id: x.id, numero: x.numero, numeroPedidoLoja: x.nl, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: x.lj },
      itens: x.itens.map((it) => Object.assign({ descricao: 'p ' + it.codigo }, it)), total: x.itens.reduce((a, it) => a + it.valor * it.quantidade, 0),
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
    const rodar = async (empresa, flexCfg) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flexml-'));
      fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ A1: { custo: 20 }, B1: { custo: 5 } }));
      const cfg = { aliquotas: { '2026-10': 10 }, taxas: { magalu: 16 } }; if (flexCfg !== undefined) cfg.flex = flexCfg;
      fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify(cfg));
      const gravadas = [];
      const supaReq = async (emp, met, q, body) => { if (met === 'POST' && Array.isArray(body)) gravadas.push(...body.map((l) => Object.assign({}, l))); return { ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }; };
      const estado = { rodando: false, empresa: null, de: null, ate: null, pagina: 0, pedidos: 0, itens: 0, gravados: 0, erros: 0, fase: 'parado', inicio: null, fim: null, msg: '' };
      const comum = require(COMUM[empresa]);
      const ctx = { estadoBackfill: estado, blingGet, readJson, CACHE_DIR: dir, supaReq, supaCount: async () => 3,
        DEFAULT_ALIQ_BK: { '2026-10': 10 }, aliqReserva: 10, custoVigenteEm: () => null,
        mapasBilling: async () => ({ com: {}, fre: { '2000020000000003': 21.5 } }), garantirTokenML: async () => null,
        escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT, magaluFreteSkuLer: () => ({}),
        creditosFlex: async () => ({}), magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false,
        ehFlex: comum.ehFlex, garantirSitCancel: async () => ({ ids: [12] }) };
      const r = await gbo.backfillVendas('2026-10-05', '2026-10-05', empresa, ctx);
      assert.ok(r && r.ok !== false && r.desfecho !== 'abortado', empresa + ': a rodada não fechou: ' + JSON.stringify(r && { d: r.desfecho, m: r.msg }));
      const de = (nl) => gravadas.filter((l) => l.numero_loja === nl);
      return { de, gravadas };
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

    /* a fonte nova está no mapa (nome sem tradução viraria ausente) e o motor a usa */
    const F = require(path.join(raiz, 'lib', 'checkout', 'fonte-financeira.js'));
    assert.strictEqual(F.fonteFrete('flex_motoboy'), 'estimado');
    assert.ok(/freFonte = 'flex_motoboy'/.test(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'backfill-motor.js'), 'utf8')));
  } catch (e) { falhou = e; }
  console.log = _log;
  if (falhou) { console.error(falhou && falhou.stack || falhou); process.exit(1); }
  console.log('✓ histórico: o Flex do ML leva o motoboy da ⚙️ no frete (estimado, margem inteira) nas três empresas; a fatura manda quando cobra; quem não é Flex continua ausente');
  process.exit(0);
})();
