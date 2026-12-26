'use strict';
/* scripts/teste-galpao-entradas.js — O 🚚 A GUARDAR (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md: "tudo que entra, entra
   numa posição"). O código de produção (lib/galpao-entradas, lib/checkout/rotas-galpao-entradas e a tela
   lib/checkout/painel/guardar), com um Bling de mentira:
   A. as notas de entrada do Bling: a lista (tipo=0, uma situação por vez, a janela folgada desde o começo do WMS), o detalhe de
      cada nota UMA vez (os itens — o código, a descrição, quantas peças, a unidade, o GTIN, o CFOP; nunca o contato), o tipo
      pelo CFOP, o teto de leituras por rodada, o detalhe que não veio (tenta de novo, até o limite), a de saída, o prazo, a
      nota que saiu da lista (só com a lista inteira) e a que voltou, o arquivo ilegível;
   B. as rotas: sem sessão, a página (as três empresas), as notas com a foto e ONDE cada produto já está (fora a área de
      defeito; sem a planta, nunca "não está"), a rodada disparada por trás (uma por vez, no máximo a cada 10 min — 1 min com
      nota pra próxima), a contagem e o arquivo que não leem;
   C. a tela: a nota (o número, a data, o tipo, quantos produtos e peças), o Ver (os produtos, quantas peças, onde já está),
      lendo o Bling (pergunta de novo), a planta que não lê, a sessão que caiu. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const GE = require('../lib/galpao-entradas');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const GEst = require('../lib/galpao-estoque');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-entradas-'));
const AGORA = Date.parse('2026-12-07T13:00:00Z');
const NOTA = (id, extra) => Object.assign({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-03 20:26:02',
  contato: { nome: 'FORNECEDOR CHINA LTDA', numeroDocumento: '11222333000144' }, valorNota: 99999,
  itens: [{ codigo: '3933398010054', descricao: 'Luminária Preta', unidade: 'PC', quantidade: 3072, cfop: '3101', gtin: '7898978766010', valor: 50 },
    { codigo: 'CÚPULA-MAIOR', descricao: 'Cúpula maior', unidade: 'PC', quantidade: '84', cfop: '3101', gtin: null }] }, extra || {});
/* o Bling de mentira: as listas por situação (páginas) e os detalhes */
function bling(op) {
  op = op || {};
  const cx = { idas: [] };
  cx.ler = async (c) => {
    cx.idas.push(c);
    if (op.estoura && op.estoura.test(c)) throw new Error('rede');
    if (op.prazo && op.prazo.test(c)) return { ok: false, status: 0, data: null, prazo: true };
    if (op.falha && op.falha.test(c)) return { ok: false, status: 429, data: null };
    const ml = /^\/nfe\?tipo=0&situacao=(\d)&dataEmissaoInicial=([\d-]+)&dataEmissaoFinal=([\d-]+)&limite=100&pagina=(\d+)$/.exec(c);
    if (ml) { const pags = (op.listas || {})[ml[1]] || [[]]; return { ok: true, status: 200, data: { data: pags[Number(ml[4]) - 1] || [] } }; }
    const md = /^\/nfe\/(\d+)$/.exec(c);
    if (md) { const d = (op.detalhes || {})[md[1]]; return d ? { ok: true, status: 200, data: { data: d } } : { ok: false, status: 404, data: null }; }
    return { ok: false, status: 404, data: null };
  };
  return cx;
}
const lista = (id, data, extra) => Object.assign({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: data || '2026-12-03 20:26:02', contato: { nome: 'ALGUÉM' } }, extra || {});
const idasDe = (b, re) => b.idas.filter((c) => re.test(c));
/* (v119) o que a rota pede pro 📥 Guardar — aqui sem uso (o guardar: scripts/teste-galpao-guardar.js) */
const MIN = { readBody: async () => ({}), empresaId: 'girassol', depoisDaEntrada: async () => null };
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };

(async () => {
  /* ═══ A — as notas de entrada ═══ */
  assert.deepStrictEqual([['3101'], ['3102', '1102'], ['1102'], ['2102'], ['2202'], ['1202', '1949'], ['1411'], ['1949'], ['5102'], [], ['x']].map(GE.tipoDoCfop),
    ['importacao', 'importacao', 'compra', 'compra', 'devolucao', 'devolucao', 'devolucao', 'outra', 'outra', 'outra', 'outra'], 'o tipo pelo CFOP: a importação vale mais');
  /* 21/12 — o RETORNO SIMBÓLICO do fulfillment da Amazon (série 3, todo item no CFOP 1949) não entra na lista do 🚚 A guardar; o 1949 de
     outra série, ou junto de outro CFOP, entra */
  assert.deepStrictEqual([{ serie: '3', cfops: ['1949'] }, { serie: '003', cfops: ['1949'] }, { serie: 3, cfops: ['1949'] }, { serie: '1', cfops: ['1949'] }, { serie: '3', cfops: ['1949', '1202'] },
    { serie: '3', cfops: [] }, { serie: '3', cfops: ['3101'] }, {}].map(GE.retornoSimbolicoAmazon), [true, true, true, false, false, false, false, false], 'o retorno simbólico da Amazon: série 3 e só 1949');
  { const arq = path.join(dir, 'simbolica.json'), it = [{ codigo: 'P', quantidade: 1, cfop: '1949' }];
    fs.writeFileSync(arq, JSON.stringify({ notas: { 1: { numero: '014814', serie: '3', data_emissao: '2026-12-17', cfops: ['1949'], tipo: 'outra', itens: it },
      2: { numero: '000002', serie: '1', data_emissao: '2026-12-16', cfops: ['1949'], tipo: 'outra', itens: it }, 3: { numero: '082738', serie: '1', data_emissao: '2026-12-21', cfops: ['1202'], tipo: 'devolucao', itens: it } } }));
    const l = GE.criar({ arquivo: arq, guardados: path.join(dir, 'simbolica-g.json') }).lista();
    assert.deepStrictEqual(l.notas.map((n) => n.numero), ['082738', '000002'], 'a lista sem o retorno simbólico da Amazon (o arquivo guarda a nota)'); }
  /* 22/12 — A SÉRIE QUE A LISTA DO BLING NÃO TRAZ (o dono mandou o print: a NF 014814, CFOP 1949, seguia na lista): a nota nova pega
     a série do DETALHE; a que já estava gravada sem a série (só as de 1949) é completada com UMA leitura do detalhe, dentro do teto
     — e aí o retorno simbólico da Amazon sai da lista. A leitura que falha tenta de novo; a que veio sem série não se repete */
  { const arq = path.join(dir, 'serie.json'), it = [{ codigo: 'P', descricao: 'P', quantidade: 4, cfop: '1949' }], d = '2026-12-05 08:00:00';
    const gravada = (num, extra) => Object.assign({ numero: num, serie: null, data_emissao: d, situacao: 6, tipo: 'outra', cfops: ['1949'], itens: it, lida_em: 'x' }, extra || {});
    fs.writeFileSync(arq, JSON.stringify({ notas: { 21: gravada('014814'), 22: gravada('014813'), 23: gravada('000023'), 24: gravada('000024', { cfops: ['3101'] }) } }));
    const semSerie = (id, extra) => { const o = lista(id, d, extra); delete o.serie; return o; };
    const es = GE.criar({ arquivo: arq, guardados: path.join(dir, 'serie-g.json'), agora: () => AGORA });
    const det = (id, serie, cfop) => { const o = NOTA(id, { dataEmissao: d, itens: [{ codigo: 'P', descricao: 'P', quantidade: 4, cfop: cfop || '1949' }] }); if (serie == null) delete o.serie; else o.serie = serie; return o; };
    let bs = bling({ listas: { 6: [[semSerie(21), semSerie(22), semSerie(23), semSerie(24), semSerie(25)]] }, detalhes: { 21: det(21, 3), 22: det(22, '3'), 23: det(23, null), 24: det(24, 3, '3101'), 25: det(25, 3) }, falha: /^\/nfe\/22$/ });
    let rs = await es.atualizar({ ler: bs.ler, leituras: 10 });
    assert.deepStrictEqual(idasDe(bs, /^\/nfe\/\d+$/), ['/nfe/21', '/nfe/22', '/nfe/23', '/nfe/25'], 'lê o detalhe das de 1949 sem série (e da nova); a de outro CFOP (24) não gasta leitura');
    assert.deepStrictEqual([rs.ok, rs.ficaram_pra_proxima, es.lista().notas.map((n) => n.numero).sort()], [true, 1, ['000023', '000024', '014813']],
      'a 21 (série 3, só 1949) saiu; a nova 25 já nasce com a série do detalhe (fora); a 22 (a leitura falhou) segue e fica pra próxima; a 23 (o detalhe sem série) segue');
    const J = JSON.parse(fs.readFileSync(arq, 'utf8')).notas;
    assert.deepStrictEqual([[J[21].serie, J[21].serie_conferida], [J[22].serie, J[22].serie_conferida], [J[23].serie, J[23].serie_conferida], J[25].serie, J[21].itens.length], [['3', true], [null, undefined], [null, true], '3', 1], 'a série gravada; os itens da nota intactos');
    bs = bling({ listas: { 6: [[semSerie(21), semSerie(22), semSerie(23), semSerie(24), semSerie(25)]] }, detalhes: { 22: det(22, '3'), 23: det(23, null) } });
    rs = await es.atualizar({ ler: bs.ler, leituras: 10 });
    assert.deepStrictEqual([idasDe(bs, /^\/nfe\/\d+$/), es.lista().notas.map((n) => n.numero).sort()], [['/nfe/22'], ['000023', '000024']], 'a rodada seguinte lê só a que tinha falhado (a conferida não se repete)');
    /* o teto da rodada vale pra série também; e a série que a lista traz não gasta leitura */
    fs.writeFileSync(arq, JSON.stringify({ notas: { 21: gravada('014814'), 22: gravada('014813'), 23: gravada('000023') } }));
    bs = bling({ listas: { 6: [[semSerie(21), semSerie(22), lista(23, d, { serie: 3 })]] }, detalhes: { 21: det(21, 3), 22: det(22, 3) } });
    rs = await GE.criar({ arquivo: arq, guardados: path.join(dir, 'serie-g.json'), agora: () => AGORA }).atualizar({ ler: bs.ler, leituras: 1 });
    assert.deepStrictEqual([idasDe(bs, /^\/nfe\/\d+$/), rs.ficaram_pra_proxima, JSON.parse(fs.readFileSync(arq, 'utf8')).notas[23].serie], [['/nfe/21'], 1, '3'], 'o teto de 1 leitura: uma agora, a outra na próxima; a série da lista entra sem leitura'); }
  assert.deepStrictEqual(GE.itemDaNota({ produto: { codigo: 'P5', nome: 'Pê' }, quantidade: '3' }), { codigo: 'P5', descricao: 'Pê', quantidade: 3, unidade: null, gtin: null, cfop: null });
  assert.deepStrictEqual([GE.itemDaNota({ quantidade: 'x' }).quantidade, GE.itemDaNota({ quantidade: -1 }).quantidade, GE.itemDaNota({ codigo: '  ' }).codigo], [null, null, null], 'quantidade que não é número: sem número (nunca 0)');
  assert.throws(() => GE.criar({}), /falta o arquivo/);
  const arqA = path.join(dir, 'a-entradas.json');
  let t = AGORA;
  const ea = GE.criar({ arquivo: arqA, agora: () => t });
  assert.deepStrictEqual(ea.lista(), { ok: true, notas: [], nao_lidas: [], atualizado_em: null, ultima: null }, 'sem arquivo: nenhuma nota');
  assert.deepStrictEqual(await ea.atualizar({}), { ok: false, etapa: 'parametros' });
  let b = bling({ listas: { 5: [[lista(11, '2026-12-05 08:00:00'), lista(10, '2026-11-30 23:59:00')]], 6: [[lista(12), lista(13, '2026-12-04 10:00:00')]], 7: [[lista(14, '2026-12-06 09:00:00')]] },
    detalhes: { 11: NOTA(11, { dataEmissao: '2026-12-05 08:00:00', itens: [{ codigo: 'DEV-1', descricao: 'Devolvido', quantidade: 1, cfop: '2202' }] }), 12: NOTA(12), 13: NOTA(13, { tipo: 1 }), 14: NOTA(14) } });
  let r = await ea.atualizar({ ler: b.ler, leituras: 2 });
  assert.deepStrictEqual(idasDe(b, /^\/nfe\?/), [5, 6, 7].map((s) => '/nfe?tipo=0&situacao=' + s + '&dataEmissaoInicial=2026-11-30&dataEmissaoFinal=2026-12-09&limite=100&pagina=1'),
    'as de entrada, uma situação por vez, da véspera do começo do WMS a dois dias à frente');
  assert.deepStrictEqual([r.ok, r.listadas, r.novas, r.lidas, r.ficaram_pra_proxima], [true, 4, 4, 2, 2], 'a de antes do WMS (30/11) fica de fora; o teto de 2 detalhes por rodada');
  assert.deepStrictEqual(idasDe(b, /^\/nfe\/\d+$/), ['/nfe/11', '/nfe/12']);
  r = await ea.atualizar({ ler: b.ler, leituras: 10 });
  assert.deepStrictEqual([r.novas, r.lidas, r.sem_ler, idasDe(b, /^\/nfe\/\d+$/).slice(2)], [2, 1, 1, ['/nfe/13', '/nfe/14']], 'a 2ª rodada lê só as que faltaram');
  let l = ea.lista();
  assert.deepStrictEqual(l.notas.map((n) => [n.id, n.numero, n.tipo, n.data_emissao]), [['14', '014', 'importacao', '2026-12-06 09:00:00'], ['11', '011', 'devolucao', '2026-12-05 08:00:00'], ['12', '012', 'importacao', '2026-12-03 20:26:02']],
    'a mais nova primeiro; a de saída (13) não entra');
  assert.deepStrictEqual(l.notas[2], { id: '12', numero: '012', serie: '1', data_emissao: '2026-12-03 20:26:02', situacao: 6, tipo: 'importacao', cfops: ['3101'], lida_em: '2026-12-07T13:00:00.000Z',
    itens: [{ codigo: '3933398010054', descricao: 'Luminária Preta', quantidade: 3072, unidade: 'PC', gtin: '7898978766010', cfop: '3101', guardado: 0, guardas: [], sem_recibo: [], pendencia: null, dispensa: null },
      { codigo: 'CÚPULA-MAIOR', descricao: 'Cúpula maior', quantidade: 84, unidade: 'PC', gtin: null, cfop: '3101', guardado: 0, guardas: [], sem_recibo: [], pendencia: null, dispensa: null }], completa: false, fora: null, pedido_fora: null,
    sem_identificacao: 0, qtd_desconhecida: 0 },
    'a nota: o código com o acento (o da API), quantas peças, sem o valor (v119: nada guardado — scripts/teste-galpao-guardar.js)');
  { const cru = fs.readFileSync(arqA, 'utf8');
    for (const x of ['FORNECEDOR', '11222333000144', 'ALGUÉM', '99999', 'valor']) assert.ok(!cru.includes(x), 'saiu no arquivo: ' + x); }
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(arqA, 'utf8')).notas['13'], { numero: '013', serie: '1', data_emissao: '2026-12-04 10:00:00', situacao: 6, tentativas: GE.TENTATIVAS_MAX, motivo: 'nao_e_entrada' },
    'a de saída: deixada de lado de vez');
  /* lida uma vez: a 3ª rodada não lê detalhe nenhum */
  r = await ea.atualizar({ ler: b.ler, leituras: 10 });
  assert.deepStrictEqual([r.novas, r.lidas, idasDe(b, /^\/nfe\/\d+$/).length], [0, 0, 4]);
  /* (Codex #1179) a nota com muitos itens: todos (cortar deixava a nota "lida" sem o resto, pra sempre) */
  { const e = GE.criar({ arquivo: path.join(dir, 'g-entradas.json'), agora: () => AGORA });
    const muitos = Array.from({ length: 450 }, (_, i) => ({ codigo: 'P' + i, descricao: 'p' + i, quantidade: 1, cfop: '3102' }));
    await e.atualizar({ ler: bling({ listas: { 6: [[lista(61)]] }, detalhes: { 61: NOTA(61, { itens: muitos }) } }).ler });
    assert.deepStrictEqual([e.lista().notas[0].itens.length, e.lista().notas[0].itens[449].codigo], [450, 'P449']); }
  /* (Codex #1179) "lida às" é só a lista que veio INTEIRA; a rodada fica dita em `ultima` */
  { const e = GE.criar({ arquivo: path.join(dir, 'h-entradas.json'), agora: () => t });
    await e.atualizar({ ler: bling({ falha: /situacao=6/ }).ler });
    assert.deepStrictEqual([e.lista().atualizado_em, e.lista().ultima], [null, { em: '2026-12-07T13:00:00.000Z', inteira: false, ficaram_pra_proxima: 0, sem_ler: 0, lista_incompleta: 'situação 6, página 1 (429)' }],
      'a 1ª lista não veio: nenhuma lida ainda');
    await e.atualizar({ ler: bling({ listas: { 6: [[lista(71)]] }, detalhes: { 71: NOTA(71) } }).ler });
    assert.deepStrictEqual([e.lista().atualizado_em, e.lista().ultima.inteira, e.lista().notas.length], ['2026-12-07T13:00:00.000Z', true, 1]);
    t = AGORA + 3600000;
    await e.atualizar({ ler: bling({ listas: { 6: [[lista(71)]] }, falha: /situacao=7/ }).ler });
    assert.deepStrictEqual([e.lista().atualizado_em, e.lista().ultima.em, e.lista().ultima.inteira], ['2026-12-07T13:00:00.000Z', '2026-12-07T14:00:00.000Z', false], 'a que falhou não vira "lida agora"');
    await e.atualizar({ ler: bling({ listas: { 6: [[lista(71), lista(72)]] }, prazo: /^\/nfe\/72$/ }).ler });
    assert.deepStrictEqual([e.lista().atualizado_em, e.lista().ultima.parou_no_prazo, e.lista().ultima.inteira, e.lista().ultima.sem_ler], ['2026-12-07T14:00:00.000Z', true, true, 1],
      'o detalhe que passou do prazo: a lista veio inteira (lida agora), e a rodada diz que parou (a nota fica pra próxima)');
    assert.deepStrictEqual([e.lista().ultima.a_ler_de_novo, e.lista().ultima.detalhe_incompleto, JSON.parse(fs.readFileSync(path.join(dir, 'h-entradas.json'), 'utf8')).notas['72'].tentativas],
      [1, 'o detalhe da NF 072 não veio (passou do prazo)', 0], '(Codex #1179) pendente, dito por quê — e o prazo não conta tentativa');
    t = AGORA; }
  /* o detalhe que não veio: tenta de novo na rodada seguinte, até o limite; depois, deixado de lado */
  { const e = GE.criar({ arquivo: path.join(dir, 'b-entradas.json'), agora: () => AGORA });
    const bb = bling({ listas: { 6: [[lista(21)]] }, detalhes: {} });
    const rs = [];
    for (let i = 1; i <= GE.TENTATIVAS_MAX + 1; i++) rs.push(await e.atualizar({ ler: bb.ler }));
    assert.deepStrictEqual([idasDe(bb, /^\/nfe\/21$/).length, JSON.parse(fs.readFileSync(path.join(dir, 'b-entradas.json'), 'utf8')).notas['21'].motivo, e.lista().notas], [GE.TENTATIVAS_MAX, 'detalhe_http_404', []]);
    assert.deepStrictEqual(e.lista().nao_lidas, [{ id: '21', numero: '021', data_emissao: '2026-12-03 20:26:02', motivo: 'detalhe_http_404' }], 'deixada de lado: dita (nunca some calada)');
    assert.deepStrictEqual(ea.lista().nao_lidas, [], 'a de saída (13, deixada de lado) não é "não lida"');
    assert.deepStrictEqual(rs.map((x) => [x.sem_ler, x.a_ler_de_novo, x.detalhe_incompleto || null]), [...Array(GE.TENTATIVAS_MAX - 1).fill([1, 1, 'o detalhe da NF 021 não veio (HTTP 404)']), [1, 0, null], [0, 0, null]],
      'o 404 conta: pendente (dito) até a última, que a deixa de lado');
    assert.ok(!('a_ler_de_novo' in e.lista().ultima), 'deixada de lado: não é mais pendente');
    /* (Codex #1179) O QUE PASSA não conta tentativa — a rede que caiu (o estouro, o 429 do blingGet), o 5xx, sem resposta: fica
       pendente (a tela pergunta de novo em 1 min: com 5 tentativas, 5 min de Bling fora deixariam a nota de lado pra sempre) */
    const e2 = GE.criar({ arquivo: path.join(dir, 'b2-entradas.json'), agora: () => AGORA });
    const passa = [bling({ listas: { 6: [[lista(22)]] }, estoura: /^\/nfe\/22$/ }), bling({ listas: { 6: [[lista(22)]] }, falha: /^\/nfe\/22$/ }),
      bling({ listas: { 6: [[lista(22)]] }, detalhes: {} }), bling({ listas: { 6: [[lista(22)]] }, detalhes: {} })];
    passa[2].ler = async (c) => (/^\/nfe\/22$/.test(c) ? { ok: false, status: 503, data: null } : bling({ listas: { 6: [[lista(22)]] } }).ler(c));
    passa[3].ler = async (c) => (/^\/nfe\/22$/.test(c) ? { ok: false, status: 0, data: null } : bling({ listas: { 6: [[lista(22)]] } }).ler(c));
    const motivos = [];
    for (let i = 0; i < GE.TENTATIVAS_MAX * 2; i++) { r = await e2.atualizar({ ler: passa[i % 4].ler }); motivos.push(r.detalhe_incompleto); }
    assert.deepStrictEqual([r.sem_ler, r.a_ler_de_novo, JSON.parse(fs.readFileSync(path.join(dir, 'b2-entradas.json'), 'utf8')).notas['22'].tentativas, e2.lista().nao_lidas, e2.lista().notas], [1, 1, 0, [], []]);
    assert.deepStrictEqual(motivos.slice(0, 4), ['o detalhe da NF 022 não veio (sem resposta)', 'o detalhe da NF 022 não veio (HTTP 429)', 'o detalhe da NF 022 não veio (HTTP 503)', 'o detalhe da NF 022 não veio (sem resposta)']);
    r = await e2.atualizar({ ler: bling({ listas: { 6: [[lista(22)]] }, detalhes: { 22: NOTA(22) } }).ler });
    assert.deepStrictEqual([r.lidas, r.a_ler_de_novo, e2.lista().notas.length], [1, 0, 1], 'o Bling voltou: lida');
    /* o detalhe de OUTRA nota (o id não bate): não vale — e conta (o Bling respondeu) */
    const e3 = GE.criar({ arquivo: path.join(dir, 'b3-entradas.json'), agora: () => AGORA });
    r = await e3.atualizar({ ler: bling({ listas: { 6: [[lista(23)]] }, detalhes: { 23: NOTA(99) } }).ler });
    assert.deepStrictEqual([r.sem_ler, r.detalhe_incompleto, e3.lista().notas, JSON.parse(fs.readFileSync(path.join(dir, 'b3-entradas.json'), 'utf8')).notas['23'].tentativas],
      [1, 'o detalhe da NF 023 não veio (veio o de outra nota)', [], 1]); }
  /* o prazo: a rodada para ali (as listas que faltam e os detalhes ficam pra próxima) */
  { const e = GE.criar({ arquivo: path.join(dir, 'c-entradas.json'), agora: () => AGORA });
    const bb = bling({ listas: { 5: [[lista(31)]], 6: [[lista(32)]], 7: [[lista(33)]] }, prazo: /situacao=6/, detalhes: { 31: NOTA(31) } });
    r = await e.atualizar({ ler: bb.ler });
    assert.deepStrictEqual([r.parou_no_prazo, r.lista_incompleta, idasDe(bb, /situacao=7/).length, r.lidas, r.ficaram_pra_proxima], [true, 'situação 6, página 1 (passou do prazo)', 0, 0, 1], 'parou: nem a 7, nem detalhe');
    const bp = bling({ listas: { 6: [[lista(34), lista(35)]] }, prazo: /^\/nfe\/34$/, detalhes: { 35: NOTA(35) } });
    r = await e.atualizar({ ler: bp.ler });
    assert.deepStrictEqual([r.parou_no_prazo, r.lidas, r.sem_ler, idasDe(bp, /^\/nfe\/35$/).length], [true, 0, 1, 0], 'o detalhe que passou do prazo: a rodada para'); }
  /* A NOTA QUE SAIU DA LISTA (cancelada): sai daqui só com a lista inteira; voltando, volta */
  { const arq = path.join(dir, 'd-entradas.json'), e = GE.criar({ arquivo: arq, agora: () => AGORA });
    const det = { 41: NOTA(41), 42: NOTA(42), 43: NOTA(43, { dataEmissao: '2026-12-04 10:00:00' }) };
    await e.atualizar({ ler: bling({ listas: { 6: [[lista(41), lista(42), lista(43, '2026-12-04 10:00:00')]] }, detalhes: det }).ler });
    assert.deepStrictEqual(e.lista().notas.map((n) => n.id), ['43', '42', '41'], 'a mais nova primeiro; no mesmo dia, a de id maior');
    r = await e.atualizar({ ler: bling({ listas: { 6: [[lista(41), lista(43, '2026-12-04 10:00:00')]] }, falha: /situacao=5/, detalhes: det }).ler });
    assert.deepStrictEqual([r.sairam, r.lista_incompleta, e.lista().notas.length], [0, 'situação 5, página 1 (429)', 3], 'a lista que não veio inteira não diz que a nota sumiu');
    { const e2 = GE.criar({ arquivo: path.join(dir, 'd2-entradas.json'), agora: () => AGORA });
      await e2.atualizar({ ler: bling({ listas: { 6: [[lista(41), lista(42)]] }, detalhes: det }).ler });
      const cheia = Array.from({ length: 100 }, (_, i) => lista(1000 + i));
      r = await e2.atualizar({ ler: bling({ listas: { 5: Array.from({ length: 10 }, () => cheia) }, detalhes: det }).ler, leituras: 1 });
      assert.deepStrictEqual([r.sairam, r.lista_incompleta, e2.lista().notas.map((n) => n.id)], [0, 'situação 5: mais de 1000 notas', ['42', '41']], 'a lista no limite de páginas também não'); }
    r = await e.atualizar({ ler: bling({ listas: { 6: [[lista(41), lista(43, '2026-12-04 10:00:00')]] }, detalhes: det }).ler });
    assert.deepStrictEqual([r.sairam, e.lista().notas.map((n) => n.id)], [1, ['43', '41']], 'a lista inteira sem a 42: ela sai');
    r = await e.atualizar({ ler: bling({ listas: { 6: [[lista(41), lista(42), lista(43, '2026-12-04 10:00:00')]] }, detalhes: det }).ler });
    assert.deepStrictEqual([r.sairam, r.lidas, e.lista().notas.map((n) => n.id)], [0, 0, ['43', '42', '41']], 'voltou: volta (sem ler de novo)'); }
  /* a nota velha sai do arquivo (120 dias); a janela da lista anda (60 dias), sem voltar pra antes do WMS */
  { const arq = path.join(dir, 'e-entradas.json');
    fs.writeFileSync(arq, JSON.stringify({ notas: { 51: { numero: '051', data_emissao: '2026-12-02 10:00:00', tipo: 'compra', cfops: ['1102'], itens: [] } } }));
    let tt = Date.parse('2027-03-31T12:00:00Z');
    const e = GE.criar({ arquivo: arq, agora: () => tt });
    const bb = bling({});
    await e.atualizar({ ler: bb.ler });
    assert.deepStrictEqual([idasDe(bb, /situacao=5/)[0], e.lista().notas.length], ['/nfe?tipo=0&situacao=5&dataEmissaoInicial=2027-01-29&dataEmissaoFinal=2027-04-02&limite=100&pagina=1', 1], '60 dias de janela; a de dezembro ainda guardada');
    tt = Date.parse('2027-04-02T12:00:00Z');
    await e.atualizar({ ler: bb.ler });
    assert.deepStrictEqual(e.lista().notas.length, 0, 'mais de 120 dias: sai'); }
  /* o arquivo ilegível: erro (nunca "nenhuma nota"), e a rodada não grava por cima */
  { const arq = path.join(dir, 'f-entradas.json'); fs.writeFileSync(arq, '{ quebrado');
    const e = GE.criar({ arquivo: arq, agora: () => AGORA });
    assert.deepStrictEqual([e.lista().ok, /não consegui ler as notas de entrada/.test(e.lista().erro)], [false, true]);
    r = await e.atualizar({ ler: bling({}).ler });
    assert.deepStrictEqual([r.ok, fs.readFileSync(arq, 'utf8')], [false, '{ quebrado']);
    fs.writeFileSync(arq, '[]');
    assert.ok(/ilegíveis/.test(e.lista().erro)); }

  /* ═══ B — as rotas ═══ */
  const marcas = { girassol: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), good: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')) };
  for (const falta of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR', 'blingGet', 'empresaId', 'depoisDaEntrada']) {
    const ctx = Object.assign({}, MIN, { prefixo: '/p', json: () => {}, validarSessao: () => null, CACHE_DIR: dir, blingGet: async () => ({}) }); delete ctx[falta];
    assert.throws(() => RE.criar(ctx), new RegExp('falta ' + falta));
  }
  for (const [emp, marca] of Object.entries(marcas)) {
    const cache = fs.mkdtempSync(path.join(dir, emp + '-'));
    let tr = AGORA, defeitoQuebra = false, plantaErro = null;
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    /* (15/12, passo 6a) a caixa master MEDIDA do produto: 40 peças, 35 × 25 × 45 — a nota mostra como ela monta o palete; a da
       cúpula, sem medida (na área de defeito: não aparece no "onde já está", mas a caixa é a conhecida do produto) */
    assert.ok(est.definir({ endereco: 'B-02-01-01', sku: '3933398010054', qtd: 120, master: true, por_caixa: 40, medida: { l: 35, a: 25, p: 45 }, quem: 'joao', agora: AGORA - 5000 }).ok);
    assert.ok(est.definir({ endereco: 'K-09-02-01', sku: 'CÚPULA-MAIOR', qtd: 24, master: true, por_caixa: 12, quem: 'joao', agora: AGORA - 5000 }).ok);
    assert.ok(est.definir({ endereco: 'A-01-01-01', sku: '3933398010054', qtd: 6, quem: 'joao', agora: AGORA - 4000 }).ok);
    assert.ok(est.definir({ endereco: 'K-09-01-01', sku: '3933398010054', qtd: 2, quem: 'joao', agora: AGORA - 3000 }).ok);
    const idas = [];
    const det = { 12: NOTA(12) };
    let segurar = null;
    const blingGet = async (c) => { idas.push(c); if (segurar) await segurar; const m = /^\/nfe\?tipo=0&situacao=6&/.exec(c); if (m) return { ok: true, status: 200, data: { data: [lista(12)] } };
      const md = /^\/nfe\/(\d+)$/.exec(c); if (md && det[md[1]]) return { ok: true, status: 200, data: { data: det[md[1]] } }; return { ok: true, status: 200, data: { data: [] } }; };
    const respostas = [];
    const json = (res, st, o) => { res.st = st; res.o = o; };
    const rota = RE.criar({ ...MIN, prefixo: marca.PREFIXO, json, validarSessao: (c) => (c === 's=1' ? { nome: 'Lucas' } : null), CACHE_DIR: cache, blingGet, marca, agora: () => tr,
      souAdmin: (n) => n === 'Chefe', lerIndiceEan: () => ({ '7898978766010': { sku: '3933398010054', img: 'https://img/lum.jpg' } }),
      ehDefeito: (e) => { if (defeitoQuebra) throw new Error('planta'); return /^K-/.test(e); }, erroDaPlanta: () => plantaErro });
    const pedir = async (metodo, caminho, cookie) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.corpo = b; } };
      const u = new URL('http://x' + caminho); const pegou = await rota({ method: metodo, headers: { cookie } }, res, u, metodo); respostas.push(res); return Object.assign(res, { pegou }); };
    assert.strictEqual((await pedir('GET', marca.PREFIXO + '/separar', 's=1')).pegou, false, emp + ': outra rota não é com ela');
    assert.strictEqual((await pedir('GET', marca.PREFIXO + '/guardarxyz', 's=1')).pegou, false);
    let x = await pedir('GET', marca.PREFIXO + '/guardar-notas', '');
    assert.deepStrictEqual([x.pegou, x.st, x.o, idas.length], [true, 401, { ok: false, erro: 'precisa estar logado' }, 0], emp + ': sem sessão, nada (nem o Bling)');
    x = await pedir('GET', marca.PREFIXO + '/guardar', 's=1');
    assert.ok(x.st === 200 && /text\/html/.test(x.h['Content-Type']) && x.corpo.includes("const MOD = '" + marca.PREFIXO + "';") && x.corpo.includes('<span class="empresa">' + marca.NOME + '</span>') && !x.corpo.includes('/galpao-aprovar"'), emp + ': a página, sem o ✅ Aprovar pro estoquista');
    x = await pedir('GET', marca.PREFIXO + '/guardar-coisa', 's=1');
    assert.deepStrictEqual([x.st, x.o.ok], [404, false]);
    /* 1º pedido: a lista vazia e a rodada disparada por trás */
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.deepStrictEqual([x.st, x.o.notas, x.o.atualizando], [200, [], true], emp + ': a 1ª vez, lendo o Bling');
    await rota.rodada();
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.deepStrictEqual([x.o.atualizando, x.o.atualizado_em, x.o.notas.length, x.o.nao_lidas, x.o.leitura], [false, '2026-12-07T13:00:00.000Z', 1, [], { em: '2026-12-07T13:00:00.000Z', inteira: true, ficaram_pra_proxima: 0, mais: false }],
      emp + ': dentro dos 10 min, não lê de novo; a leitura deu certo');
    const { em_pe: { blocos: EM_PE }, deitada: { blocos: DEITADA } } = require('../lib/galpao-palete').montar({ l: 35, a: 25, p: 45 });
    assert.deepStrictEqual(x.o.notas[0], { id: '12', numero: '012', serie: '1', data_emissao: '2026-12-03 20:26:02', tipo: 'importacao', cfops: ['3101'], completa: false, fora: null, pedido_fora: null,
      sem_identificacao: 0, qtd_desconhecida: 0,
      itens: [{ codigo: '3933398010054', descricao: 'Luminária Preta', quantidade: 3072, unidade: 'PC', gtin: '7898978766010', cfop: '3101', guardado: 0, guardas: [], sem_recibo: [], pendencia: null, dispensa: null, img: 'https://img/lum.jpg', onde: [{ endereco: 'A-01-01-01', qtd: 6 }, { endereco: 'B-02-01-01', qtd: 120 }],
        palete: { medida: { l: 35, a: 25, p: 45 }, por_caixa: 40, em_pe: { altura: 25, por_camada: 6, blocos: EM_PE }, deitada: { altura: 45, por_camada: 13, blocos: DEITADA },
          area: { largura: 103, fundo: 125 }, caixas: 77 } },
        { codigo: 'CÚPULA-MAIOR', descricao: 'Cúpula maior', quantidade: 84, unidade: 'PC', gtin: null, cfop: '3101', guardado: 0, guardas: [], sem_recibo: [], pendencia: null, dispensa: null, img: null, onde: [], palete: null }] },
      emp + ': os produtos, com a foto e onde já estão (fora a área de defeito); o que não está, []; a montagem do palete pela caixa '
        + 'master medida (3.072 peças ÷ 40 = 76,8 → 77 caixas; em pé 6 por camada; deitada 13, cabe mais) — sem a caixa medida, null (nunca um número inventado)');
    /* (16/12) O PRODUTO SEM CAIXA MÃE (o dono: "Da pra paletizar tb produto sem estar na caixa mae. Marteletes, plantadeiras"): sem
       caixa master conhecida, cada peça na caixa dela pela medida da embalagem do Bling (a tabela guardada) — `unidade: true`; o que
       TEM caixa master conhecida (mesmo sem a medida dela) nunca cai na peça */
    { const CAT = require('../lib/galpao-catalogo'), arqE = path.join(cache, 'galpao-estoque.json'), antes = fs.readFileSync(arqE, 'utf8');
      CAT.importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
        ['2', 'CÚPULA-MAIOR', '50', '20', '25', 'Centímetro']], { quando: AGORA - 1000 });
      let y = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
      assert.strictEqual(y.o.notas[0].itens[1].palete, null, emp + ': com caixa master conhecida (sem a medida dela), nunca a conta da peça');
      /* a cúpula sem caixa master conhecida: a da peça */
      const d = JSON.parse(antes); for (const k of Object.keys(d.caixas || {})) if (/CÚPULA/i.test(k)) delete d.caixas[k];
      fs.writeFileSync(arqE, JSON.stringify(d));
      y = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
      const u = y.o.notas[0].itens[1].palete, M = require('../lib/galpao-palete').montar({ l: 50, a: 20, p: 25 });
      assert.deepStrictEqual(u, { medida: { l: 50, a: 20, p: 25 }, por_caixa: 1, unidade: true, em_pe: M.em_pe, deitada: M.deitada, area: M.area, caixas: 84 },
        emp + ': sem caixa mãe, pela caixa do produto — 84 peças = 84 caixas: ' + JSON.stringify(u));
      fs.writeFileSync(arqE, antes); fs.rmSync(path.join(cache, CAT.ARQUIVO), { force: true });
      y = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
      assert.strictEqual(y.o.notas[0].itens[1].palete, null, emp + ': sem a tabela, sem a conta da peça'); }
    const nIdas = idas.length;
    tr += RE.ATUALIZAR_MS - 1; await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.deepStrictEqual([rota.rodada(), idas.length], [null, nIdas], 'antes dos 10 min: não');
    tr += 1; x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.ok(x.o.atualizando && rota.rodada(), '10 min: lê de novo');
    /* uma rodada por vez: com uma no ar, outro pedido não abre outra */
    { let soltar; segurar = new Promise((s) => { soltar = s; });
      tr += RE.ATUALIZAR_MS; await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1'); await folga();
      const r1 = rota.rodada(), antes = idas.length;
      tr += RE.ATUALIZAR_MS; await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1'); await folga();
      assert.ok(r1 && rota.rodada() === r1 && idas.length === antes, 'a mesma rodada');
      segurar = null; soltar(); await r1; }
    /* a planta que não lê: onde = null (nunca "não está") e o aviso; o ehDefeito que estoura, idem pro produto */
    plantaErro = 'planta.json ilegível';
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1'); await rota.rodada();
    assert.deepStrictEqual([x.o.planta_erro, x.o.notas[0].itens.map((it) => it.onde)], ['planta.json ilegível', [null, null]], emp + ': sem a planta');
    plantaErro = null; defeitoQuebra = true;
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1'); await rota.rodada();
    assert.deepStrictEqual(['planta_erro' in x.o, x.o.notas[0].itens.map((it) => it.onde)], [false, [null, null]], emp + ': o ehDefeito que estoura: sem dizer onde (a cúpula também: ela está numa posição — K-09-02-01, a da caixa sem medida)');
    defeitoQuebra = false;
    /* a contagem que não lê e o arquivo das notas que não lê: 500 */
    fs.writeFileSync(path.join(cache, 'galpao-estoque.json'), '{ quebrado');
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.deepStrictEqual([x.st, x.o.ok], [500, false], emp + ': a contagem que não lê');
    fs.writeFileSync(path.join(cache, 'galpao-entradas.json'), '{ quebrado');
    x = await pedir('GET', marca.PREFIXO + '/guardar-notas', 's=1');
    assert.deepStrictEqual([x.st, /não consegui ler as notas de entrada/.test(x.o.erro)], [500, true], emp + ': o arquivo das notas que não lê');
    await rota.rodada();
  }
  /* o Bling que não responde: o prazo (a rodada para) — e o pedido é cancelado de verdade (Codex #1179: o `signal` do blingGet) */
  { const cache = fs.mkdtempSync(path.join(dir, 'prazo-'));
    const pedidos = [];
    const rota = RE.criar({ ...MIN, prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, validarSessao: () => ({ nome: 'x' }), CACHE_DIR: cache, agora: () => AGORA, prazoMs: 5,
      blingGet: (c, tentativas, signal) => { pedidos.push({ c, tentativas, signal }); return new Promise(() => {}); }, ehDefeito: () => false, erroDaPlanta: () => null });
    await rota({ method: 'GET', headers: {} }, {}, new URL('http://x/p/guardar-notas'), 'GET');
    const r2 = await rota.rodada();
    assert.deepStrictEqual([r2.parou_no_prazo, r2.lista_incompleta], [true, 'situação 5, página 1 (passou do prazo)']);
    assert.deepStrictEqual(pedidos.map((x) => [x.tentativas, x.signal instanceof AbortSignal, x.signal.aborted]), [[undefined, true, true]], 'o pedido que passou do prazo: cancelado (as tentativas, as de sempre)');
    const res = {}; await rota({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-notas'), 'GET');
    assert.deepStrictEqual([res.o.notas, res.o.atualizado_em, res.o.leitura], [[], null, { em: '2026-12-07T13:00:00.000Z', inteira: false, ficaram_pra_proxima: 0, mais: true, problema: 'situação 5, página 1 (passou do prazo)' }],
      '(Codex #1179) a lista que não veio: dito, e vem outra (nunca "nenhuma nota")'); }
  /* (Codex #1179) a leitura que não deu certo: tenta de novo em 1 min (não em 10); depois de reiniciar, o que ficou no arquivo; a
     rodada que não gravou (ok: false) também é dita */
  { const cache = fs.mkdtempSync(path.join(dir, 'falha-'));
    let tr = AGORA, falhar = true;
    const blingGet = async (c) => (falhar ? { ok: false, status: 429, data: null } : /situacao=6&/.test(c) ? { ok: true, status: 200, data: { data: [lista(81)] } } : /^\/nfe\/81$/.test(c) ? { ok: true, status: 200, data: { data: NOTA(81) } } : { ok: true, status: 200, data: { data: [] } });
    const nova = () => RE.criar({ ...MIN, prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, validarSessao: () => ({ nome: 'x' }), CACHE_DIR: cache, agora: () => tr, blingGet, ehDefeito: () => false, erroDaPlanta: () => null });
    let rota = nova();
    const pedir = async () => { const res = {}; await rota({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-notas'), 'GET'); return res.o; };
    await pedir(); await rota.rodada();
    let o = await pedir();
    assert.deepStrictEqual([o.atualizado_em, o.leitura.inteira, o.leitura.problema, o.leitura.mais], [null, false, 'situação 5, página 1 (429)', true]);
    tr += RE.PROXIMA_MS; falhar = false; await pedir();
    assert.ok(rota.rodada(), '1 min depois, de novo'); await rota.rodada();
    o = await pedir();
    assert.deepStrictEqual([o.atualizado_em, o.leitura.inteira, o.leitura.mais, o.notas.length], ['2026-12-07T13:01:00.000Z', true, false, 1]);
    tr += RE.PROXIMA_MS; falhar = true; await pedir(); assert.strictEqual(rota.rodada(), null, 'deu certo: só em 10 min');
    tr += RE.ATUALIZAR_MS; await pedir(); await rota.rodada();
    rota = nova();   /* (reiniciou: a 1ª pergunta lê de novo; a leitura dita é a do arquivo até ela acabar) */
    o = await pedir();
    assert.deepStrictEqual([o.atualizando, o.atualizado_em, o.leitura.inteira, o.leitura.problema, o.notas.length], [true, '2026-12-07T13:01:00.000Z', false, 'situação 5, página 1 (429)', 1]);
    await rota.rodada();
    /* a rodada que não gravou */
    const real = fs.writeFileSync;
    fs.writeFileSync = function (f, ...resto) { if (String(f).endsWith('galpao-entradas.json.tmp')) throw new Error('disco cheio'); return real.call(fs, f, ...resto); };
    try { tr += RE.PROXIMA_MS; falhar = false; await pedir(); await rota.rodada(); o = await pedir(); }
    finally { fs.writeFileSync = real; }
    assert.deepStrictEqual([o.leitura.inteira, o.leitura.problema, o.leitura.mais], [false, 'não consegui gravar as notas de entrada', true]); }
  /* (Codex #1179) a lista veio, o DETALHE não (503): nunca "nenhuma nota" calado — dito, e de novo em 1 min, até vir */
  { const cache = fs.mkdtempSync(path.join(dir, 'det-'));
    let tr = AGORA, st = 503;
    const rota = RE.criar({ ...MIN, prefixo: '/p', json: (res, st2, o) => { res.st = st2; res.o = o; }, validarSessao: () => ({ nome: 'x' }), CACHE_DIR: cache, agora: () => tr, ehDefeito: () => false, erroDaPlanta: () => null,
      blingGet: async (c) => (/situacao=6&/.test(c) ? { ok: true, status: 200, data: { data: [lista(91)] } } : /^\/nfe\/91$/.test(c) ? (st === 200 ? { ok: true, status: 200, data: { data: NOTA(91) } } : { ok: false, status: st, data: null }) : { ok: true, status: 200, data: { data: [] } }) });
    const pedir = async () => { const res = {}; await rota({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-notas'), 'GET'); return res.o; };
    await pedir(); await rota.rodada();
    let o = await pedir();
    assert.deepStrictEqual([o.notas, o.nao_lidas, o.atualizado_em, o.leitura], [[], [], '2026-12-07T13:00:00.000Z', { em: '2026-12-07T13:00:00.000Z', inteira: false, ficaram_pra_proxima: 0, mais: true, a_ler_de_novo: 1, problema: 'o detalhe da NF 091 não veio (HTTP 503)' }]);
    for (let i = 0; i < GE.TENTATIVAS_MAX + 2; i++) { tr += RE.PROXIMA_MS; await pedir(); assert.ok(rota.rodada(), 'de novo em 1 min (' + i + ')'); await rota.rodada(); }
    o = await pedir();
    assert.deepStrictEqual([o.notas, o.nao_lidas, o.leitura.a_ler_de_novo, o.leitura.mais], [[], [], 1, true], 'o 503 não deixa a nota de lado');
    st = 200; tr += RE.PROXIMA_MS; await pedir(); await rota.rodada();
    o = await pedir();
    assert.deepStrictEqual([o.notas.map((n) => n.id), o.leitura], [['91'], { em: o.leitura.em, inteira: true, ficaram_pra_proxima: 0, mais: false }], 'veio: na lista, e volta aos 10 min'); }
  /* ficou nota pra próxima: a próxima rodada já em 1 min */
  { const cache = fs.mkdtempSync(path.join(dir, 'prox-'));
    let tr = AGORA; const idas = [];
    const muitas = Array.from({ length: RE.LEITURAS + 5 }, (_, i) => lista(500 + i));
    const rota = RE.criar({ ...MIN, prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, validarSessao: () => ({ nome: 'x' }), CACHE_DIR: cache, agora: () => tr,
      blingGet: async (c) => { idas.push(c); if (/situacao=6&/.test(c)) return { ok: true, status: 200, data: { data: muitas } }; const md = /^\/nfe\/(\d+)$/.exec(c); return md ? { ok: true, status: 200, data: { data: NOTA(Number(md[1])) } } : { ok: true, status: 200, data: { data: [] } }; },
      ehDefeito: () => false, erroDaPlanta: () => null });
    const pedir = () => rota({ method: 'GET', headers: {} }, {}, new URL('http://x/p/guardar-notas'), 'GET');
    await pedir(); const r1 = await rota.rodada();
    assert.deepStrictEqual([r1.lidas, r1.ficaram_pra_proxima], [RE.LEITURAS, 5]);
    { const res = {}; await rota({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-notas'), 'GET');
      assert.deepStrictEqual([res.o.leitura.inteira, res.o.leitura.ficaram_pra_proxima, res.o.leitura.mais], [true, 5, true], '(Codex #1179) vem outra rodada: a tela pergunta de novo'); }
    tr += RE.PROXIMA_MS - 1; await pedir(); assert.strictEqual(rota.rodada(), null, 'antes de 1 min: não');
    tr += 1; await pedir(); const r2 = await rota.rodada();
    assert.deepStrictEqual([r2.lidas, r2.ficaram_pra_proxima], [5, 0], '1 min depois: o resto');
    tr += RE.PROXIMA_MS; await pedir(); assert.strictEqual(rota.rodada(), null, 'sem nada pra próxima: volta aos 10 min'); }

  /* ═══ C — a tela ═══ */
  const tela = require('../lib/checkout/painel/guardar');
  const marca = marcas.girassol;
  const HTML = tela.renderizar(marca);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(HTML) && /<title>A guardar · 🏭 Gestão de Estoque \(WMS\) · /.test(HTML) && HTML.includes('<span class="wms-versao"'), 'a área e a versão do WMS');
  assert.ok(HTML.includes('<span aria-current="page">🚚 A guardar</span>') && HTML.includes('data-acao="sair"') && !HTML.includes('/galpao-aprovar"') && tela.renderizar(marca, { admin: true }).includes('/galpao-aprovar"'), 'os atalhos (o ✅ Aprovar só pro admin)');
  assert.throws(() => tela.renderizar({ LOGO: 'x', PREFIXO: '/p' }), /a marca da empresa não tem NOME/);
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((x) => x[0] === 'guardar'), ['guardar', '🚚 A guardar', '/guardar'], 'no "opções" do celular; na barra larga, o ícone 🚚 (21/12)');
    const mapa = require('../lib/checkout/painel/localizacao').renderizar(marca);
    const cel = mapa.slice(mapa.indexOf('<details class=\"atalhos-cel\"'), mapa.indexOf('</details>', mapa.indexOf('<details class=\"atalhos-cel\"')));
    assert.ok(cel.includes('<em>Dia a dia</em><span aria-current="page">📍 Mapeamento de Estoque</span><a href="' + marca.PREFIXO + '/guardar">🚚 A guardar</a><a href="' + marca.PREFIXO + '/separar">📦 Separar pela posição</a><a href="' + marca.PREFIXO + '/localizacao-repor">⬇️ Reposição</a><em>Caixas</em>'), 'no celular: (22/12) no grupo "Dia a dia", logo depois do Mapeamento');
    assert.ok(mapa.slice(mapa.indexOf('<nav class="atalhos"'), mapa.indexOf('</nav>')).includes('<a href="' + marca.PREFIXO + '/guardar">🚚 A guardar</a>'), 'na barra do notebook: (22/12) com o NOME escrito (o dono: "alguns só o GIF tem q ficar passando o mouse em cima")');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/guardar'], '🚚 A guardar', 'a sessão que caiu abre a tela de entrar'); }
  /* a página rodando com um documento de mentira */
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  function montar(rotas) {
    const els = {}, timers = [], recargas = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });   /* (v119: os campos do 📥 Guardar — scripts/teste-galpao-guardar.js) */
    let ouvClique = null;
    const fetch = async (u) => { const c = String(u).slice(marca.PREFIXO.length); const f = rotas[c]; if (!f) throw new Error('Failed to fetch'); const r = f(); const st = r._st || 200;
      return { ok: st < 300, status: st, json: async () => r }; };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; } }, fetch, location: { reload: () => recargas.push(1) }, localStorage: { removeItem() {} },
      /* (23/12) o vigia que atualiza a tela sozinha a cada 2 min (scripts/teste-galpao-guardar-plano-refaz.js prova) fica de fora: aqui os
         relógios contados são os da leitura do Bling */
      setTimeout: (f, ms) => { if (ms !== 120000) timers.push([f, ms]); return timers.length; }, console, Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set };
    vm.createContext(caixa);
    vm.runInContext(bloco, caixa);
    const clicar = (dados) => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
    return { el, clicar, timers, recargas, caixa };
  }
  const NOTAS = [{ id: '12', numero: '012648', data_emissao: '2026-12-03 20:26:02', tipo: 'importacao', cfops: ['3101'],
    itens: [{ codigo: '3933398010054', descricao: 'Luminária <Preta>', quantidade: 3072, unidade: 'PC', gtin: '7898978766010', img: 'https://img/lum.jpg', onde: [{ endereco: 'A-01-01-01', qtd: 6 }, { endereco: 'B-02-01-01', qtd: 1200 }] },
      { codigo: 'CÚPULA-MAIOR', descricao: 'Cúpula', quantidade: 1, unidade: null, gtin: 'SEM GTIN', img: null, onde: [] }, { codigo: 'X', descricao: 'Sem planta', quantidade: 2, onde: null }] },
    { id: '13', numero: '001213', data_emissao: '2026-12-05 18:04:16', tipo: 'outra', cfops: ['1949'], itens: [{ codigo: 'Y', descricao: 'Y', quantidade: 1, onde: [] }] },
    { id: '14', numero: '011063', data_emissao: '2026-12-04 15:11:30', tipo: 'devolucao', cfops: ['2202'], itens: [] }];
  let p = montar({ '/guardar-notas': () => ({ ok: true, notas: NOTAS, atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false }) });
  await folga();
  let h = p.el('notas').innerHTML;
  const notaDe = (hh, id) => { const i = hh.indexOf('data-id="' + id + '"'); return hh.slice(hh.lastIndexOf('<div class="nota">', i), hh.indexOf('<div class="nota">', i) > 0 ? hh.indexOf('<div class="nota">', i) : hh.length); };
  assert.ok(notaDe(h, '12').startsWith('<div class="nota"><div class="dados"><div class="tit">NF 012648 · <span class="nw">Data 03/12/2026</span></div><div class="sub"><span class="tipo importacao">🌏 Importação</span> · 3 produtos · 3.075 peças</div></div><button type="button" data-acao="ver" data-id="12" aria-expanded="true">▴ Fechar</button></div>'),
    'a nota: o número, a data, o tipo, quantos produtos e quantas peças; (21/12) os produtos abertos');
  assert.ok(notaDe(h, '13').includes('<span class="tipo outra">📄 Outra entrada</span> · CFOP 1949 · 1 produto · 1 peça</div>') && notaDe(h, '14').includes('<span class="tipo devolucao">↩️ Devolução</span> · 0 produtos · 0 peças'), 'a outra entrada com o CFOP; a devolução');
  assert.ok(h.includes('class="item"'), '(21/12 — "vista explodida sempre") abertas');
  assert.ok(/^As notas de entrada do Bling desde 01\/12, a mais nova primeiro · lidas às \d\d\/12, \d\d:00\.$/.test(p.el('sobre').textContent), p.el('sobre').textContent);
  h = p.el('notas').innerHTML;
  assert.ok(notaDe(h, '12').includes('aria-expanded="true">▴ Fechar</button></div><div class="itens"><div class="item"><div class="foto" style="background-image:url(&quot;https://img/lum.jpg&quot;)"></div><div class="nome">Luminária &lt;Preta&gt;</div><div class="sku">SKU 3933398010054</div><div class="ean">EAN 7898978766010</div><div class="qq" title="peças que entraram">3.072<small>PC</small></div><div class="onde">📍 Já está em <b>A-01-01-01</b> (6), <b>B-02-01-01</b> (1.200)</div><div class="gu">'),
    'o Ver: a foto, o nome (escapado), o SKU, o EAN, quantas peças e onde já está');
  assert.ok(h.includes('<div class="foto vazia"></div><div class="nome">Cúpula</div><div class="sku">SKU CÚPULA-MAIOR</div><div class="ean"></div><div class="qq" title="peças que entraram">1</div><div class="onde">📍 Ainda não está no WMS</div><div class="gu">') &&
    h.includes('<div class="nome">Sem planta</div><div class="sku">SKU X</div><div class="ean"></div><div class="qq" title="peças que entraram">2</div><div class="gu">'), 'sem foto, sem EAN ("SEM GTIN"), ainda não está; sem a planta, nada');
  assert.ok(!h.includes('class="pal"'), 'sem a caixa master medida (palete ausente), nada da montagem');
  /* 15/12 (passo 6a) — COMO MONTAR O PALETE: a caixa master medida, quantas a nota traz, quantas por camada (em pé; e deitada, quando
     cabe mais) e o desenho da camada vista de cima — pela conta de produção (lib/galpao-palete) */
  { const Palete = require('../lib/galpao-palete');
    const pal = (medida, extra) => { const m = Palete.montar(medida); return Object.assign({ medida, em_pe: m.em_pe, deitada: m.deitada, area: m.area }, extra); };
    const NP = [{ id: '21', numero: '000021', data_emissao: '2026-12-03 20:26:02', tipo: 'importacao', cfops: ['3101'], itens: [
      { codigo: 'A1', descricao: 'Em pé', quantidade: 3072, unidade: 'PC', onde: [], palete: pal({ l: 40, a: 30, p: 30 }, { por_caixa: 24, caixas: 128 }) },
      { codigo: 'B1', descricao: 'Deita melhor', quantidade: 144, onde: [], palete: pal({ l: 35, a: 25, p: 45 }, { por_caixa: 24, caixas: 6 }) },
      { codigo: 'C1', descricao: 'Só deitada', quantidade: 5, onde: [], palete: pal({ l: 110, a: 30, p: 130 }, { por_caixa: null, caixas: null }) },
      { codigo: 'D1', descricao: 'Sem medida', quantidade: 5, onde: [], palete: { medida: null } },
      { codigo: 'E1', descricao: 'Martelete', quantidade: 12, onde: [], palete: pal({ l: 50, a: 20, p: 25 }, { por_caixa: 1, unidade: true, caixas: 12 }) },
      { codigo: 'F1', descricao: 'Uma peça', quantidade: 1, onde: [], palete: pal({ l: 50, a: 20, p: 25 }, { por_caixa: 1, unidade: true, caixas: 1 }) },
      { codigo: 'H1', descricao: 'Nove de dez', quantidade: 9, onde: [], palete: pal({ l: 50, a: 20, p: 25 }, { por_caixa: 1, unidade: true, caixas: 9 }) },
      { codigo: 'I1', descricao: 'Dez de dez', quantidade: 10, onde: [], palete: pal({ l: 50, a: 20, p: 25 }, { por_caixa: 1, unidade: true, caixas: 10 }) },
      { codigo: 'J1', descricao: 'Uma grande', quantidade: 1, onde: [], palete: pal({ l: 100, a: 60, p: 110 }, { por_caixa: 1, unidade: true, caixas: 1 }) },
      { codigo: 'K1', descricao: 'Master grande', quantidade: 24, onde: [], palete: pal({ l: 100, a: 60, p: 110 }, { por_caixa: 24, caixas: 1 }) },
      { codigo: 'G1', descricao: 'Dois blocos', quantidade: 17, onde: [], palete: pal({ l: 20, a: 30, p: 35 }, { por_caixa: 1, caixas: 17 }) }] }];
    const pp = montar({ '/guardar-notas': () => ({ ok: true, notas: NP, atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false }) });
    await folga();   /* (21/12: a nota já vem aberta) */
    const hp = pp.el('notas').innerHTML, itemDe = (nome) => { const i = hp.indexOf('<div class="nome">' + nome + '</div>'); return hp.slice(i, hp.indexOf('<div class="item">', i) > 0 ? hp.indexOf('<div class="item">', i) : hp.length); };
    const ia = itemDe('Em pé');
    /* (21/12 — o dono: "a vista é de cima? pq não fala … e como é a vista de frente também") os dois desenhos, com o nome embaixo */
    assert.ok(ia.includes('<div class="pal"><div class="pal-vistas"><div class="pal-vista"><div class="pal-des" style="width:63.9px;height:77.5px" title="a camada vista de cima (o palete com as caixas: 103 × 125 cm) — a frente do palete é a de baixo">')
      && /<\/div>de cima<\/div><div class="pal-vista"><div class="pal-des pal-frente" style="width:63\.9px;height:27\.5px;[^"]*" title="uma camada vista de frente \(do corredor\): 30 cm de caixas em cima do palete">(<i [^>]*><\/i>)+<span class="base" style="height:8\.9px"><\/span><\/div>de frente<\/div><\/div>/.test(ia)
      && ia.includes('</div><div class="pal-txt"><div>📦 <b>128</b> caixas master de 24 peças · 40 × 30 × 30 cm</div><div>🧱 No palete: <b>10 por camada</b>, em pé · camada de 30 cm</div></div></div><div class="gu">'),
      'em pé: o desenho do palete (103 × 125 em escala), quantas caixas (de quantas peças), a medida, quantas por camada e a altura da camada; antes do 📥 Guardar: ' + ia);
    const cima = (x) => x.slice(x.indexOf('<div class="pal-des"'), x.indexOf('de cima</div>')), frente = (x) => x.slice(x.indexOf('pal-frente'), x.indexOf('de frente</div>'));
    assert.strictEqual((cima(ia).match(/<i style=/g) || []).length, 10, 'o desenho de cima tem as 10 caixas da camada');
    const larg = (x) => (frente(x).match(/<i style="left:[\d.]+px;top:0;width:[\d.]+px/g) || []).map((t) => t.replace(/<i style="|;top:0;width:/g, ' ').trim());
    assert.deepStrictEqual(larg(ia), ['left:0px 24.8px', 'left:24.8px 18.6px', 'left:43.4px 18.6px'], 'de frente: a caixa da frente de cada pedaço da largura (as 3 da fileira da frente)');
    /* a camada em dois blocos, um atrás do outro (20 × 35: 15 de um jeito atrás, 2 giradas na frente): de frente, as 2 da frente e, onde
       elas não cobrem, a de trás — inteira ou o pedaço dela que se vê */
    const ig = itemDe('Dois blocos');
    assert.deepStrictEqual(larg(ig), ['left:0px 21.7px', 'left:21.7px 21.7px', 'left:43.4px 6.2px', 'left:49.6px 12.4px'],
      'de frente: as 2 giradas da frente (0–70 cm) e, de trás, o pedaço que aparece (70–80, a caixa meio escondida — Codex #1445) e a inteira (80–100): ' + larg(ig));
    assert.strictEqual((cima(ig).match(/<i style=/g) || []).length, 17, 'de cima, as 17');
    assert.ok(ia.includes('<i style="left:0px;top:0px;width:24.8px;height:18.6px"></i>') && ia.includes('<i style="left:24.8px;top:0px;width:18.6px;height:24.8px"></i>'), 'as caixas nos dois sentidos (a 40 × 30 e a girada)');
    const ib = itemDe('Deita melhor');
    assert.ok(ib.includes('📦 <b>6</b> caixas master de 24 peças · 35 × 25 × 45 cm</div><div>🧱 No palete: <b>6 por camada</b>, em pé · camada de 25 cm</div><div class="pal-dt">Se a caixa pode deitar: <b>13 por camada</b> · camada de 45 cm — cabe mais</div>')
      && (cima(ib).match(/<i style=/g) || []).length === 6, 'deitada cabe mais: diz "se a caixa pode deitar" (nem toda caixa pode); o desenho é o da em pé: ' + ib);
    const ic = itemDe('Só deitada');
    assert.ok(ic.includes('📦 Caixa master · 110 × 30 × 130 cm</div><div>🧱 Em pé, a caixa não cabe no palete</div><div class="pal-dt">Deitada: <b>3 por camada</b> · camada de 130 cm</div>')
      && (cima(ic).match(/<i style=/g) || []).length === 3, 'em pé não cabe: diz, e o desenho é o da deitada; sem as peças por caixa, sem "quantas caixas": ' + ic);
    assert.ok(!itemDe('Sem medida').includes('class="pal"'), 'sem a medida, nada');
    /* (16/12) sem caixa mãe: as unidades, na caixa do produto, com a medida do Bling */
    assert.ok(itemDe('Martelete').includes('📦 <b>12</b> unidades, na caixa do produto · 50 × 20 × 25 cm (medida do Bling)</div><div>🧱 No palete: <b>10 por camada</b>, em pé · camada de 20 cm</div>'), itemDe('Martelete'));
    /* 22/12 — SÓ QUANDO É CASO DE PALETE (o dono, com o print de devoluções de 1 peça: "aquele mapa … q mostra o palete de cima e de
       frente, ta meio confuso ainda"): o que não enche nem UMA camada não mostra o palete — a peça sozinha, e as 9 de uma camada de 10;
       a camada cheia (10 de 10) mostra; e sem saber quantas caixas são, o quadro fica (o 'Só deitada', acima) */
    assert.ok(!itemDe('Uma peça').includes('class="pal"') && !itemDe('Uma peça').includes('por camada'), 'uma peça: sem o palete — ' + itemDe('Uma peça').slice(0, 300));
    assert.ok(!itemDe('Nove de dez').includes('class="pal"'), '9 numa camada de 10: sem o palete');
    assert.ok(itemDe('Dez de dez').includes('📦 <b>10</b> unidades, na caixa do produto · 50 × 20 × 25 cm (medida do Bling)</div><div>🧱 No palete: <b>10 por camada</b>'), 'a camada cheia: mostra — ' + itemDe('Dez de dez').slice(0, 300));
    /* 26/12 (a prova da semana): a caixa que enche a camada sozinha — o palete aparece com UMA, no singular */
    assert.ok(itemDe('Uma grande').includes('📦 <b>1</b> unidade, na caixa do produto · 100 × 60 × 110 cm (medida do Bling)</div><div>🧱 No palete: <b>1 por camada</b>'), 'uma unidade: ' + itemDe('Uma grande').slice(0, 900));
    assert.ok(itemDe('Master grande').includes('📦 <b>1</b> caixa master de 24 peças · 100 × 60 × 110 cm</div><div>🧱 No palete: <b>1 por camada</b>'), 'uma caixa master: ' + itemDe('Master grande').slice(0, 900));
    assert.ok(itemDe('Uma peça').includes('class="gu"') && itemDe('Nove de dez').includes('data-acao="guardar"'), 'e o 📥 Guardar continua lá'); }
  assert.ok(notaDe(p.el('notas').innerHTML, '14').includes('<div class="vazio">A nota veio sem produtos.</div>') && notaDe(p.el('notas').innerHTML, '12').includes('class="item"'), 'duas abertas');
  p.clicar({ acao: 'ver', id: '12' });
  assert.ok(!notaDe(p.el('notas').innerHTML, '12').includes('class="item"'), 'fechou');
  /* lendo o Bling: diz e pergunta de novo em 8 s; vem outra rodada (Codex #1179): de novo em 65 s; até 40 vezes seguidas */
  let n = 0;
  const lendo = { ok: true, notas: [], atualizado_em: null, atualizando: true, leitura: null };
  const faltam = { ok: true, notas: [], atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: { em: '2026-12-07T13:00:00.000Z', inteira: true, ficaram_pra_proxima: 5, mais: true } };
  p = montar({ '/guardar-notas': () => (++n === 1 ? lendo : n === 2 ? faltam : n < 60 ? lendo : Object.assign({}, faltam, { leitura: Object.assign({}, faltam.leitura, { ficaram_pra_proxima: 0, mais: false }) })) });
  await folga();
  assert.deepStrictEqual([p.el('notas').innerHTML, p.el('sobre').textContent, p.timers.map((x) => x[1])], ['<div class="vazio">Lendo as notas de entrada no Bling…</div>', 'As notas de entrada do Bling desde 01/12, a mais nova primeiro · lendo o Bling….', [8000]]);
  { const [f] = p.timers.shift(); f(); await folga(); }
  assert.deepStrictEqual([p.el('notas').innerHTML, /^As notas de entrada do Bling desde 01\/12, a mais nova primeiro · lidas às \d\d\/12, \d\d:00 · faltam ler 5 notas \(em seguida\)\.$/.test(p.el('sobre').textContent), p.timers.map((x) => x[1])],
    ['<div class="vazio">Faltam ler 5 notas de entrada no Bling — em seguida.</div>', true, [65000]], 'faltam notas: nunca "nenhuma" (Codex #1179); pergunta de novo em 65 s');
  for (let i = 0; i < 100 && p.timers.length; i++) { const [f] = p.timers.shift(); f(); await folga(); }
  assert.strictEqual(n, 41, 'até 40 vezes seguidas e para');
  /* a leitura que não deu certo: dito (com a lista de quando), e pergunta de novo; a 1ª que nunca veio não é "nenhuma nota" */
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], atualizado_em: null, atualizando: false, leitura: { em: 'x', inteira: false, ficaram_pra_proxima: 0, mais: true, problema: 'situação 5, página 1 (429)' } }) });
  await folga();
  assert.deepStrictEqual([p.el('notas').innerHTML, p.el('msg').className, p.el('msg').textContent, p.timers.map((x) => x[1])],
    ['<div class="vazio">As notas de entrada ainda não foram lidas no Bling.</div>', 'msg erro', '⚠️ A última leitura do Bling não deu certo (situação 5, página 1 (429)). Tenta de novo em 1 min.', [65000]]);
  /* (Codex #1179) o detalhe que não veio: as que faltam ler contam (nunca "nenhuma nota"), dito por quê, e pergunta de novo */
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], nao_lidas: [], atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: { em: 'x', inteira: false, ficaram_pra_proxima: 0, mais: true, a_ler_de_novo: 1, problema: 'o detalhe da NF 012648 não veio (HTTP 503)' } }) });
  await folga();
  assert.deepStrictEqual([p.el('notas').innerHTML, / · faltam ler 1 nota \(em seguida\)\.$/.test(p.el('sobre').textContent), p.el('msg').textContent, p.timers.map((x) => x[1])],
    ['<div class="vazio">Faltam ler 1 nota de entrada no Bling — em seguida.</div>', true, '⚠️ A última leitura do Bling não deu certo (o detalhe da NF 012648 não veio (HTTP 503)) — a lista é a de ' + p.caixa.horaDe('2026-12-07T13:00:00.000Z') + '. Tenta de novo em 1 min.', [65000]]);
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], nao_lidas: [], atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: { em: 'x', inteira: false, ficaram_pra_proxima: 0, mais: true, problema: 'situação 7, página 1 (429)' } }) });
  await folga();
  assert.ok(/^<div class="vazio">Nenhuma nota de entrada na lista de \d\d\/12, \d\d:00\.<\/div>$/.test(p.el('notas').innerHTML), 'a lista inteira mais antiga, com a de agora que falhou: "nenhuma na lista de tal hora"');
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: NOTAS, atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: { em: 'x', inteira: false, ficaram_pra_proxima: 0, mais: true, problema: 'o Bling passou do prazo' } }) });
  await folga();
  assert.ok(/^⚠️ A última leitura do Bling não deu certo \(o Bling passou do prazo\) — a lista é a de \d\d\/12, \d\d:00\. Tenta de novo em 1 min\.$/.test(p.el('msg').textContent), p.el('msg').textContent);
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], nao_lidas: Array.from({ length: 6 }, (_, i) => ({ id: String(i), numero: '00' + i })), atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: null }) });
  await folga();
  assert.strictEqual(p.el('msg').textContent, '⚠️ 6 notas de entrada não deu pra ler no Bling: NF 000, NF 001, NF 002, NF 003, NF 004… — confira no Bling.', 'as que o Bling não deixou ler');
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], nao_lidas: [{ id: '1', numero: '0021' }], atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: null }) });
  await folga();
  assert.strictEqual(p.el('msg').textContent, '⚠️ 1 nota de entrada não deu pra ler no Bling: NF 0021 — confira no Bling.');
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: [], atualizado_em: '2026-12-07T13:00:00.000Z', atualizando: false, leitura: null, planta_erro: 'x' }) });
  await folga();
  assert.deepStrictEqual([p.el('notas').innerHTML, p.el('msg').className, /planta do galpão não pôde ser lida/.test(p.el('msg').textContent), p.timers.length], ['<div class="vazio">Nenhuma nota de entrada desde 01/12.</div>', 'msg erro', true, 0]);
  /* o erro e a sessão que caiu */
  p = montar({ '/guardar-notas': () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem do galpão' }) });
  await folga();
  assert.deepStrictEqual([p.el('notas').className, p.el('notas').textContent], ['msg erro', 'Não carregou as notas: não consegui ler a contagem do galpão']);
  p = montar({ '/guardar-notas': () => ({ _st: 401, ok: false }) });
  await folga();
  assert.ok(/a sessão caiu/.test(p.el('notas').textContent) && p.timers.length === 1 && p.timers[0][1] === 1500, 'a sessão caiu: recarrega');
  p = montar({});
  await folga();
  assert.strictEqual(p.el('notas').textContent, 'Não carregou as notas: sem resposta do servidor (a internet caiu?) — tente de novo');

  _fim = true;
  console.log('ok — 🚚 A guardar: as notas de entrada do Bling (tipo=0, uma situação por vez, desde o começo do WMS), cada uma lida uma vez (os itens, sem o contato nem o valor), o tipo pelo CFOP, o teto por rodada, o detalhe que não veio, a de saída, o prazo, a cancelada (só com a lista inteira) e a que voltou; as rotas (sem sessão, a página, onde cada produto já está fora da área de defeito, sem a planta nunca "não está", a rodada por trás, uma por vez, a cada 10 min ou 1 min com nota pra próxima); a tela (a nota, o Ver, lendo o Bling, a planta, o erro, a sessão)');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
