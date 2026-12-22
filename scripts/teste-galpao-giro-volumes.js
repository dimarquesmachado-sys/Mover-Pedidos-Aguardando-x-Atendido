'use strict';
/* scripts/teste-galpao-giro-volumes.js — 22/12/2026 — 📦 O GIRO DA CAIXA DO PRODUTO EM MAIS DE UM VOLUME (docs/PRODUTO-VOLUMES.md).
   No estoque do galpão a caixa 2+ é uma linha própria (`GH1T-PARTE2`) e a separação manda buscar cada uma: pro giro, cada pedido com
   o produto é uma visita também à caixa. Sem isto a caixa ficava "sem visita" — e a 🔁 troca mandaria subir a caixa de um produto A.
   Com o código de PRODUÇÃO (lib/galpao-giro):
     A  contar: a caixa com as visitas e as peças do produto, e junto dele; o kit pelos componentes; sem `volumesDe`, como antes;
     B  a rodada da empresa nos arquivos de verdade: a classe da caixa = a do produto, a afinidade, o volume pela medida informada
        da caixa (lib/produto-volumes-caixas) — sem informar, sem fluxo (null, nunca o do produto);
     C  o registro dos volumes que não lê: o giro sai sem as caixas, e a etapa diz. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-vol-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GI = require('../lib/galpao-giro');
const GK = require('../lib/galpao-kits');
const GCAT = require('../lib/galpao-catalogo');
const VOL = require('../lib/produto-volumes');
const PVC = require('../lib/produto-volumes-caixas');
const AG = Date.parse('2026-12-16T15:00:00Z');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-giro-volumes: terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — contar ═══ */
  const kits = { skus: { GH1T: { kit: false }, P1: { kit: false }, TRIO: { kit: false }, KITG: { kit: true, comps: [{ sku: 'GH1T', qtd: 1 }, { sku: 'P1', qtd: 2 }] } } };
  const conf = {
    a: { conferido_em: '2026-12-16T13:00:00Z', itens: [{ sku: 'gh1t', qtd: 2 }, { sku: 'P1', qtd: 1 }] },
    b: { conferido_em: '2026-12-10T12:00:00Z', itens: [{ sku: 'KITG', qtd: 3 }] },   /* o guincho dentro do kit: as caixas pelos componentes */
    c: { conferido_em: '2026-12-01T12:00:00Z', itens: [{ sku: 'TRIO', qtd: 1 }] },
    d: { conferido_em: '2026-11-20T12:00:00Z', itens: [{ sku: 'P1', qtd: 4 }] } };
  const vols = { GH1T: 2, TRIO: 3 }, volumesDe = (s) => vols[s] || 1;
  let c = GI.contar(conf, kits, { agora: AG, volumesDe });
  const p = (s) => c.produtos[s] && [c.produtos[s].visitas, c.produtos[s].pecas, c.produtos[s].pecas_visita.slice().sort()];
  assert.deepStrictEqual([p('GH1T'), p('GH1T-PARTE2'), p('P1'), p('TRIO'), p('TRIO-PARTE2'), p('TRIO-PARTE3'), p('P1-PARTE2'), p('GH1T-PARTE3')],
    [[2, 5, [2, 3]], [2, 5, [2, 3]], [3, 11, [1, 4, 6]], [1, 1, [1]], [1, 1, [1]], [1, 1, [1]], undefined, undefined],
    'cada caixa 2+ com as visitas e as peças do produto (o kit pelos componentes); o de 1 volume sem caixa nenhuma');
  assert.deepStrictEqual([c.juntos.GH1T['GH1T-PARTE2'], c.juntos.GH1T.P1, c.juntos['GH1T-PARTE2'].P1, c.juntos.TRIO['TRIO-PARTE2'], c.juntos['TRIO-PARTE2']['TRIO-PARTE3'], c.pedidos], [2, 2, 2, 1, 1, 4],
    'a caixa sai JUNTO do produto dela em todo pedido (a afinidade que põe as casas perto) — e os pedidos não contam em dobro');
  const sem = GI.contar(conf, kits, { agora: AG });
  assert.deepStrictEqual([Object.keys(sem.produtos).sort(), sem.juntos.GH1T], [['GH1T', 'P1', 'TRIO'], { P1: 2 }], 'sem `volumesDe`: como antes desta regra');
  for (const ruim of [() => 'x', () => 1.5, () => 10, () => null, () => 0]) assert.deepStrictEqual(Object.keys(GI.contar(conf, kits, { agora: AG, volumesDe: ruim }).produtos).sort(), ['GH1T', 'P1', 'TRIO'], 'volumes que não são de 2 a 9: nenhuma caixa');

  assert.deepStrictEqual([c.caixas, 'caixas' in sem], [{ 'GH1T-PARTE2': 'GH1T', 'TRIO-PARTE2': 'TRIO', 'TRIO-PARTE3': 'TRIO' }, false], 'o contar diz quem é caixa de quem');
  /* (Codex #1459) A CLASSE DA CAIXA É A DO PRODUTO — o caso do Codex: 20 dias, 90 pedidos do FAST e 5 do MID (2 volumes). Pela conta,
     com as mesmas visitas, o MID dava B e a caixa dele C. E a caixa não muda a classe de ninguém nem o total de visitas */
  { const prod = (v) => ({ visitas: v, pecas: v, pecas_visita: [1] });
    const base = { de: '2026-11-27', ate: '2026-12-16', dias: 30, dias_de_dado: 20, pedidos: 95, nao_sabidos: { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] }, juntos: {} };
    const semCx = GI.classificar(Object.assign({}, base, { produtos: { FAST: prod(90), MID: prod(5) } }));
    const comCx = GI.classificar(Object.assign({}, base, { produtos: { FAST: prod(90), MID: prod(5), 'MID-PARTE2': prod(5) }, caixas: { 'MID-PARTE2': 'MID' } }));
    assert.deepStrictEqual([semCx.produtos.MID.classe, comCx.produtos.MID.classe, comCx.produtos['MID-PARTE2'].classe, comCx.produtos['MID-PARTE2'].do_volume, comCx.produtos.FAST.classe], ['B', 'B', 'B', 'MID', 'A'], 'a caixa com a classe do produto dela');
    assert.deepStrictEqual([comCx.visitas, comCx.classes, semCx.visitas, semCx.classes], [95, { A: 1, B: 1, C: 0 }, 95, { A: 1, B: 1, C: 0 }], 'o total de visitas e as classes do resumo são os dos PRODUTOS (a caixa não conta de novo)');
    /* a caixa não empurra os outros: três produtos de 2 volumes na frente não mudam a classe de quem vem depois */
    const ps = { A1: prod(40), A2: prod(40), Z: prod(20) }, pc = Object.assign({}, ps, { 'A1-PARTE2': prod(40), 'A2-PARTE2': prod(40) });
    const s1 = GI.classificar(Object.assign({}, base, { produtos: ps })), s2 = GI.classificar(Object.assign({}, base, { produtos: pc, caixas: { 'A1-PARTE2': 'A1', 'A2-PARTE2': 'A2' } }));
    assert.deepStrictEqual(['A1', 'A2', 'Z'].map((k) => s2.produtos[k].classe), ['A1', 'A2', 'Z'].map((k) => s1.produtos[k].classe), 'com as caixas, a classe dos produtos é a mesma de sem elas');
    /* a caixa cujo produto não está na conta: entra na conta como um código qualquer (não some, não herda de ninguém) */
    const orf = GI.classificar(Object.assign({}, base, { produtos: { FAST: prod(90), 'X-PARTE2': prod(5) }, caixas: { 'X-PARTE2': 'X' } }));
    assert.deepStrictEqual([orf.produtos['X-PARTE2'].classe, orf.visitas], ['B', 95]);
    /* a 🌦️ temporada: o produto elevado leva a caixa junto; sem temporada no produto, a caixa não fica com marca velha */
    const pr = { MID: { classe: 'A', temporada: { classe: 'A', classe_hoje: 'C' } }, 'MID-PARTE2': { classe: 'C' }, OUT: { classe: 'B' }, 'OUT-PARTE2': { classe: 'C', temporada: { classe: 'A' } } };
    GI.herdarClasse(pr, { 'MID-PARTE2': 'MID', 'OUT-PARTE2': 'OUT', 'SUMIU-PARTE2': 'SUMIU' });
    assert.deepStrictEqual([pr['MID-PARTE2'], pr['OUT-PARTE2']], [{ classe: 'A', do_volume: 'MID', temporada: { classe: 'A', classe_hoje: 'C' } }, { classe: 'B', do_volume: 'OUT' }], 'a classe e a marca da temporada do produto');
    assert.deepStrictEqual([GI.herdarClasse(null, {}), GI.herdarClasse(pr, null)], [null, pr]);
    assert.ok(fs.readFileSync(path.join(__dirname, '..', 'lib', 'galpao-giro.js'), 'utf8').includes("    r.produtos = tp.produtos;\n    herdarClasse(r.produtos, r.caixas);"), 'a rodada herda de novo DEPOIS da temporada (a peça que herda: provada acima)'); }

  /* ═══ B — a rodada da empresa ═══ */
  const dir = path.join(tmp, 'good'); fs.mkdirSync(dir, { recursive: true });
  /* 20 dias de pedidos: o guincho em 30 (A), o P1 em 6, o raro em 1 */
  const conf2 = {};
  for (let i = 0; i < 30; i++) conf2['g' + i] = { conferido_em: new Date(AG - (i % 20) * 86400000).toISOString(), itens: [{ sku: 'GH1T', qtd: 1 }] };
  for (let i = 0; i < 6; i++) conf2['p' + i] = { conferido_em: new Date(AG - i * 86400000).toISOString(), itens: [{ sku: 'P1', qtd: 1 }] };
  conf2.r = { conferido_em: new Date(AG).toISOString(), itens: [{ sku: 'TRIO', qtd: 1 }] };
  fs.writeFileSync(path.join(dir, 'conferidos.json'), JSON.stringify(conf2));
  fs.writeFileSync(path.join(dir, GK.ARQUIVO), JSON.stringify(kits));
  assert.ok(GCAT.importar(dir, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['11', 'GH1T', '100', '50', '20', 'Centímetro']], { quando: AG - 1000 }).ok);   /* o produto INTEIRO: 100.000 cm³ */
  VOL.marcar(dir, 'GH1T', 2, 'Diego', AG);
  const GG = GI.criar({ CACHE_DIR: dir, agora: () => AG, estoque: require('../lib/galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') }) });
  let r = await GG.rodar();
  assert.deepStrictEqual([r.ok, r.com_classe, r.produtos, 'volumes_erro' in r], [true, true, 4, false], JSON.stringify(r));
  let g = GG.ler().dados.produtos;
  assert.deepStrictEqual([g.GH1T.classe, g['GH1T-PARTE2'].classe, g['GH1T-PARTE2'].visitas, g.GH1T.visitas], ['A', 'A', 30, 30], 'a caixa 2 com a classe e as visitas do produto');
  assert.deepStrictEqual([r.visitas, r.classes.A + r.classes.B + r.classes.C, g['GH1T-PARTE2'].do_volume], [37, 3, 'GH1T'], 'o resumo da madrugada conta os 3 PRODUTOS e as 37 visitas deles (a caixa não entra de novo)');
  assert.deepStrictEqual([g.GH1T.volume_peca_cm3, g.GH1T.volume_fonte, g['GH1T-PARTE2'].volume_peca_cm3, g['GH1T-PARTE2'].fluxo_cm3_dia], [100000, 'peca', null, null],
    'sem nada informado: a caixa 1 com o volume do Bling (o produto inteiro); a caixa 2 SEM volume e sem fluxo (null) — nunca o do produto');
  assert.deepStrictEqual(g.GH1T.afins.map((x) => [x.sku, x.afinidade, x.juntos]), [['GH1T-PARTE2', 1, 30]], 'o produto e a caixa dele saem sempre juntos');
  assert.ok(PVC.definir(dir, 'GH1T', 2, { medida: { l: 100, a: 30, p: 20 } }, 'joao', AG).ok && PVC.definir(dir, 'GH1T', 1, { medida: { l: 90, a: 40, p: 20 } }, 'joao', AG).ok);
  r = await GG.rodar();
  g = GG.ler().dados.produtos;
  assert.deepStrictEqual([g['GH1T-PARTE2'].volume_peca_cm3, g['GH1T-PARTE2'].volume_fonte, g['GH1T-PARTE2'].fluxo_cm3_dia > 0, g.GH1T.volume_peca_cm3, g.GH1T.volume_fonte], [60000, 'caixa_volume', true, 72000, 'caixa_volume'],
    'informadas: cada caixa com o volume da medida DELA (e o fluxo sai)');
  assert.ok(!/volumes dos produtos não leram/.test(GI.texto(r)), 'a linha da etapa sem aviso quando leu');

  /* ═══ C — o registro dos volumes que não lê ═══ */
  fs.writeFileSync(VOL.arquivo(dir), 'x');
  r = await GG.rodar();
  g = GG.ler().dados.produtos;
  assert.deepStrictEqual([r.ok, typeof r.volumes_erro, 'GH1T-PARTE2' in g, g.GH1T.classe], [true, 'string', false, 'A'], 'os volumes não leram: o giro SAI (sem as caixas) e o resumo diz');
  assert.ok(/⚠️ os volumes dos produtos não leram .*as caixas 2\+ ficaram sem giro nesta noite/.test(GI.texto(r)), 'e a linha da etapa da madrugada diz: ' + GI.texto(r));
  assert.strictEqual(GI.texto({ ok: false, erro: 'x', volumes_erro: 'y' }), '✗ x', '(a rodada que falhou: só o erro dela)');
  _fim = true;
  console.log('ok — 📦 o giro da caixa do produto em mais de um volume: as visitas, a classe e a afinidade do produto; o volume pela medida dela; "não sei" dito');
})().catch((e) => { console.error(e); process.exit(1); });
