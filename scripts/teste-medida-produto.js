'use strict';
/* 09/12 — A MEDIDA DO PRODUTO NO PEDIDO GUARDADO (o 2º passo das ONDAS — lib/checkout/medida-produto, docs/NORTE-WMS.md).
   Prova, com o código de produção:
     1) dimDoBling: o `dimensoes` do detalhe do Bling vira { l, a, p, u } (número ou texto com vírgula; a unidade como veio);
        sem uma das três, zero, negativa ou que não é número: null (sem medida);
     2) infoProduto (lib/checkout/produtos) devolve a medida do componente;
     3) o CICLO (lib/checkout/ciclo-empresa › cachearPedido — o trecho dos itens, recortado entre dois marcadores e rodado com o
        Bling de mentira) guarda `dim` no item simples, no componente do kit e no kit guardado; o kit guardado antes (sem medida
        no componente) relê os componentes só FORA do horário do galpão — no galpão, segue o guardado (nenhuma chamada a mais)
        e o componente fica sem medida; o kit com o componente sem medida no Bling também relê, à noite, uma vez por dia por kit
        (a rodada seguinte do ciclo segue o guardado); (Codex #1206) a releitura que falha segue o kit guardado (nunca o pela
        metade). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { dimDoBling } = require('../lib/checkout/medida-produto');

/* 1) dimDoBling */
const D = (d) => dimDoBling({ dimensoes: d });
assert.deepStrictEqual(D({ largura: 40, altura: 30.5, profundidade: 25, unidadeMedida: 1 }), { l: 40, a: 30.5, p: 25, u: 1 });
assert.deepStrictEqual(D({ largura: '12,5', altura: ' 7 ', profundidade: '3', unidadeMedida: '1' }), { l: 12.5, a: 7, p: 3, u: 1 }, 'texto, com vírgula');
assert.deepStrictEqual(D({ largura: 1, altura: 2, profundidade: 3 }), { l: 1, a: 2, p: 3, u: null }, 'sem a unidade: guarda o que veio');
assert.deepStrictEqual(D({ largura: 0.4, altura: 0.3, profundidade: 0.2, unidadeMedida: 0 }), { l: 0.4, a: 0.3, p: 0.2, u: 0 }, 'outra unidade: guarda como veio (a conversão é de quem usa)');
for (const d of [{ largura: 0, altura: 1, profundidade: 1, unidadeMedida: 1 }, { largura: 1, altura: 1, unidadeMedida: 1 }, { largura: -1, altura: 1, profundidade: 1 },
  { largura: 'x', altura: 1, profundidade: 1 }, { largura: '', altura: 1, profundidade: 1 }, { largura: true, altura: 1, profundidade: 1 }, { largura: [5], altura: 1, profundidade: 1 }, 'x', null])
  assert.strictEqual(D(d), null, JSON.stringify(d));
assert.strictEqual(dimDoBling(null), null);
assert.strictEqual(dimDoBling({}), null);

(async () => {
  /* 2) infoProduto devolve a medida */
  const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async (u) => ({ ok: true, data: { data: { id: Number(u.split('/').pop()), codigo: 'C1', nome: 'comp', dimensoes: { largura: 10, altura: 5, profundidade: 2, unidadeMedida: 1 } } } }) } });
  const info = await Pr.infoProduto(7, {});
  assert.deepStrictEqual([info.sku, info.dim], ['C1', { l: 10, a: 5, p: 2, u: 1 }], 'infoProduto: a medida do componente');

  /* 3) o trecho dos itens do cachearPedido, como está no ciclo */
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
  const ini = SRC.indexOf('    const itens = [];\n    let temKit = false;\n');
  const fim = SRC.indexOf('    let nf = acharNFnaLista(', ini);
  assert.ok(ini >= 0 && fim > ini, 'os marcadores do trecho dos itens existem e estão na ordem esperada');
  const trecho = SRC.slice(ini, fim);
  const _dirCaixas = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'medida-caixas-'));   /* (22/12) a pasta do registro das caixas do pedido */
  const rodar = new Function('ped', 'produtoDetalhe', 'sleep', 'PAUSA_MS', 'primeiroEan', 'eanDoItem', 'cacheEan', 'locC', 'localizacaoDeProduto', 'primeiraImagem',
    'kitCache', 'infoProduto', 'dimDoBling', 'require', '_kitMedidaRelida', 'CACHE_DIR', 'id', 'LOG', 'return (async () => {\n' + trecho + '\nreturn { itens, temKit };\n})();');
  const MED = { 1: { largura: 40, altura: 30, profundidade: 20, unidadeMedida: 1 }, 11: { largura: 10, altura: 5, profundidade: 2, unidadeMedida: 1 }, 12: { largura: 8, altura: 8, profundidade: 8, unidadeMedida: 1 } };
  const PROD = {
    1: { id: 1, codigo: 'SIMPLES', nome: 'simples', dimensoes: MED[1] },
    2: { id: 2, codigo: 'KIT', nome: 'kit', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 2 }, { produto: { id: 12 }, quantidade: 1 }] } },
    3: { id: 3, codigo: 'SEMMEDIDA', nome: 'sem', dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } },
    11: { id: 11, codigo: 'C11', nome: 'c11', dimensoes: MED[11] },
    12: { id: 12, codigo: 'C12', nome: 'c12', dimensoes: MED[12] },
    4: { id: 4, codigo: 'KIT2', nome: 'kit 2', estrutura: { componentes: [{ produto: { id: 13 }, quantidade: 1 }] } },
    13: { id: 13, codigo: 'C13', nome: 'c13 sem medida no Bling' },
  };
  const montar = (o) => {
    const lidos = [], relidos = (o.relidos || new Map());
    const det = async (id) => { lidos.push(id); return PROD[id] || null; };
    const Pk = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async (u) => { const id = Number(u.split('/').pop()); lidos.push(id);
      return (o.falha || []).includes(id) ? { ok: false, status: 429 } : { ok: true, data: { data: PROD[id] } }; } } });
    const req = (m) => (m === './contexto-fundo' ? { janelaRotinaPesada: () => ({ ok: !o.galpao }) } : m === '../pedidos-volumes' ? require('../lib/pedidos-volumes') : require(m));   /* (22/12: o trecho anota as caixas do pedido) */
    return { lidos, relidos, ir: (ped, kitCache) => rodar(ped, det, async () => {}, 0, () => '789', async () => null, {}, {}, () => '', () => '', kitCache, Pk.infoProduto, dimDoBling, req, relidos, _dirCaixas, 700, 'T') };
  };
  const ped = { itens: [{ produto: { id: 1 }, codigo: 'SIMPLES', quantidade: 1 }, { produto: { id: 2 }, codigo: 'KIT', quantidade: 3 }, { produto: { id: 3 }, codigo: 'SEMMEDIDA', quantidade: 1 }] };
  const M = (id) => ({ l: MED[id].largura, a: MED[id].altura, p: MED[id].profundidade, u: 1 });

  /* o kit sem nada guardado: lê os componentes e guarda a medida no kit e no pedido */
  let t = montar({ galpao: true }), kc = {};
  let r = await t.ir(ped, kc);
  assert.deepStrictEqual(r.itens.map((x) => [x.sku, x.tipo, x.dim]), [['SIMPLES', 'simples', M(1)], ['KIT', 'kit', undefined], ['SEMMEDIDA', 'simples', null]], 'o item simples com a medida; o sem medida no Bling, null');
  assert.deepStrictEqual(r.itens[1].componentes.map((c) => [c.sku, c.qtd, c.dim]), [['C11', 6, M(11)], ['C12', 3, M(12)]], 'cada componente com a medida');
  assert.deepStrictEqual(kc[2].map((c) => [c.sku, c.dim]), [['C11', M(11)], ['C12', M(12)]], 'o kit guardado com a medida');

  /* o kit guardado com medida: não relê (nem no galpão, nem à noite) */
  for (const galpao of [true, false]) {
    t = montar({ galpao }); r = await t.ir(ped, kc);
    assert.deepStrictEqual(t.lidos.filter((id) => id >= 11), [], 'o kit guardado com medida não relê os componentes');
  }

  /* o kit guardado ANTES da medida (sem `dim`): no galpão, segue o guardado (nenhuma chamada a mais), componente sem medida */
  const antigo = () => ({ 2: [{ sku: 'C11', ean: '', descricao: 'c11', img: '', loc: '', qtd: 2 }, { sku: 'C12', ean: '', descricao: 'c12', img: '', loc: '', qtd: 1 }] });
  t = montar({ galpao: true }); kc = antigo(); r = await t.ir(ped, kc);
  assert.deepStrictEqual([t.lidos.filter((id) => id >= 11), r.itens[1].componentes.map((c) => c.dim), kc[2][0].dim], [[], [null, null], undefined], 'no galpão: o guardado, sem reler');
  /* fora do galpão: relê os componentes, guarda a medida */
  t = montar({ galpao: false }); kc = antigo(); r = await t.ir(ped, kc);
  assert.deepStrictEqual([t.lidos.filter((id) => id >= 11), r.itens[1].componentes.map((c) => c.dim), kc[2].map((c) => c.dim)], [[11, 12], [M(11), M(12)], [M(11), M(12)]], 'fora do galpão: relê e guarda');

  /* o componente que estava sem medida no Bling (dim null): relê à noite, não no galpão */
  const semMed = () => ({ 2: [{ sku: 'C11', qtd: 2, dim: null, volumes_bling: null }, { sku: 'C12', qtd: 1, dim: M(12), volumes_bling: null }] });   /* (21/12: com o Volumes — o kit de depois do 📦; o de antes relê por ele, docs/PRODUTO-VOLUMES.md) */
  t = montar({ galpao: true }); kc = semMed(); await t.ir(ped, kc);
  assert.deepStrictEqual(t.lidos.filter((id) => id >= 11), [], 'no galpão, não relê');
  t = montar({ galpao: false }); kc = semMed(); r = await t.ir(ped, kc);
  assert.deepStrictEqual([t.lidos.filter((id) => id >= 11), kc[2][0].dim], [[11, 12], M(11)], 'à noite, relê o kit com o componente sem medida');

  /* (Codex #1206) a releitura que FALHA (um componente sem resposta do Bling) não troca o kit bom pelo pela metade: segue o guardado
     (os componentes de sempre, sem medida), e o kit guardado não muda */
  t = montar({ galpao: false, falha: [12] }); kc = antigo(); r = await t.ir(ped, kc);
  assert.deepStrictEqual([r.itens[1].componentes.map((c) => [c.sku, c.qtd, c.dim]), kc[2].map((c) => c.sku + ':' + ('dim' in c))], [[['C11', 6, null], ['C12', 3, null]], ['C11:false', 'C12:false']], 'a releitura falhou: o kit guardado');
  /* uma vez por dia por kit: o 2º pedido da noite com o mesmo kit (componente sem medida no Bling) não relê */
  { const rel = new Map(), ped2 = { itens: [{ produto: { id: 4 }, codigo: 'KIT2', quantidade: 1 }] };
    kc = { 4: [{ sku: 'C13', qtd: 1, dim: null, volumes_bling: null }] };
    const t1 = montar({ galpao: false, relidos: rel }); await t1.ir(ped2, kc);
    const t2 = montar({ galpao: false, relidos: rel }); r = await t2.ir(ped2, kc);   /* (outra rodada do ciclo: o cache de produto zerado) */
    assert.deepStrictEqual([t1.lidos.filter((id) => id >= 11), t2.lidos.filter((id) => id >= 11), [...rel.keys()], r.itens[0].componentes.map((c) => [c.sku, c.dim])], [[13], [], [4], [['C13', null]]],
      'o componente sem medida no Bling: relê uma vez só na noite (a rodada seguinte segue o guardado)'); }

  console.log('ok — a medida do produto: dimDoBling (o que o Bling manda, sem medida = null), infoProduto, e o ciclo guarda `dim` no item, no componente e no kit (o kit guardado antes relê só fora do galpão)');
})().catch((e) => { console.error(e); process.exit(1); });
