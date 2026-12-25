'use strict';
/* scripts/teste-galpao-relatorios-por-empresa.js — 25/12/2026, auditoria do Codex (docs/AUDITORIA-CODEX-2026-12.md): 📊 os relatórios do
   galpão das DUAS empresas, com a leitura do histórico de CADA uma. Os ensaios de cada ficha, no código de produção:
     A025 o corte do histórico da GOOD não muda os dias de estoque da Girassol · A026 a fronteira dos 7 dias sem arredondar ·
     A027 a virada do dia não muda a conta (e lê de novo) · A028 o estoque lido de novo invalida as saídas de antes ·
     A029 a data da contagem e a área de defeito da rua escolhida · A030 o volume pequeno na planilha · A031 as listas de cada empresa ·
     A032 a empresa que a resposta nem consultou falta (não é zero), e o aviso é só o da escolhida · A033 nem consultada, nem "nunca saiu" ·
     A034 o corte sem data não vira "completo" · A035 a separação sem a posição é contada como fora da conta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const H = require('../lib/galpao-historico');
const RR = require('../lib/checkout/rotas-galpao-relatorios');
const PAR = require('../lib/checkout/painel/relatorio-parado-galpao');
const SAI = require('../lib/checkout/painel/relatorio-saidas-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const ruas = require('../lib/galpao-planta').ruas();
const marca = require('../girassol-backup-offline/painel-marca.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-empresa-'));
const CASA = { id: 'girassol', nome: 'Girassol' }, GOOD = { empresa: 'good', empresa_nome: 'GOOD' };
const folga = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const linha = (quando, sku, qtd, extra) => Object.assign({ tipo: 'separacao', quando, sku, qtd, quem: 'lu', lista: 'L1', celulas: [{ endereco: 'A-01-01-01', antes: 99, depois: 99 - qtd }] }, extra);
const arquivo = (nome, linhas) => { const a = path.join(tmp, nome + '.jsonl'); fs.writeFileSync(a, linhas.map((l) => (typeof l === 'string' ? l : JSON.stringify(l)) + '\n').join('')); return a; };
/* a rota de verdade em cima de dois arquivos de verdade */
function rota(meu, dela, o) {
  const op = o || {}, le = (h) => (p) => h.varrer(p), json = (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); };
  const h = RR.criar({ prefixo: '/g', json, validarSessao: () => ({ nome: 'x' }), marca, souAdmin: () => true, empresaId: 'girassol', empresaNome: 'Girassol', agora: () => op.agora,
    lancamentosDesde: le(meu), vizinha: () => (dela ? { id: 'good', nome: 'GOOD', local: { lancamentosDesde: typeof dela === 'function' ? dela : le(dela) } } : null) });
  return async (r) => { const res = {}; await h({ headers: {} }, res, new URL('http://x/g/galpao-relatorios-' + r), 'GET'); assert.strictEqual(res.st, 200); return res.corpo; };
}
const de = (r, id) => r.leituras.filter((l) => l.id === id)[0];

(async () => {
  const AG = Date.parse('2027-01-12T15:00:00.000Z');
  /* ═══ A035 — a linha que o leitor descarta é contada ═══ */
  {
    const semPosicao = linha('2027-01-10T12:00:00.000Z', 'S', 10); delete semPosicao.celulas;
    const h = H.criar({ arquivo: arquivo('a35', [linha('2027-01-01T12:00:00.000Z', 'V', 1), semPosicao, '{"cortada":', linha('2027-01-11T12:00:00.000Z', 'V', 2), { tipo: 'mover', quando: '2027-01-11T12:00:00.000Z' }]) });
    const v = (o) => { const r = h.varrer(Object.assign({ tipos: ['separacao'] }, o)); return [r.linhas.length, r.descartadas]; };
    assert.deepStrictEqual([v(), v({ desde: '2027-01-10T12:00:00.000Z' }), v({ desde: '2027-01-11T00:00:00.000Z' }), v({ desde: '2027-01-11T13:00:00.000Z' }), v({ tipos: ['mover'] }), v({ tipos: [] })],
      [[2, 2], [1, 2], [1, 1], [0, 0], [0, 2], [0, 0]], 'a sem posição (do tipo e do período dela) e a que nem abre (no período da linha boa seguinte); a de outro tipo, não');
    const g = H.criar({ arquivo: arquivo('a35g', [linha('2027-01-10T12:00:00.000Z', 'G', 7)]) });
    const pedir = rota(h, g, { agora: AG });
    for (const r of ['saidas?dias=30', 'caminho?dias=30']) {
      const x = await pedir(r);
      assert.deepStrictEqual([x.ignoradas, de(x, 'girassol').ignoradas, de(x, 'good').ignoradas, de(x, 'girassol').propria, de(x, 'good').propria], [2, 2, 0, true, undefined], '⚠️ ' + r + ': as rejeitadas ditas, e de quem são');
    }
    /* o resto da linha partida pelo corte da leitura não é "linha estragada" */
    const grande = arquivo('a35c', [linha('2027-01-09T12:00:00.000Z', 'V', 1), linha('2027-01-10T12:00:00.000Z', 'V', 1)]), tam = fs.statSync(grande).size;
    assert.deepStrictEqual([H.criar({ arquivo: grande, maxLer: tam - 20 }).varrer({ tipos: ['separacao'] }).descartadas, H.criar({ arquivo: grande, maxLer: tam - 20 }).varrer({ tipos: ['separacao'] }).inteiro], [0, false]);
  }

  /* ═══ A034 — o corte sem data ═══ */
  {
    const a = arquivo('a34', [linha('2027-01-10T12:00:00.000Z', 'V', 10, { nome: 'x'.repeat(900) })]);
    const meu = H.criar({ arquivo: a, maxLer: 500 }), dela = H.criar({ arquivo: arquivo('a34g', [linha('2026-12-06T12:00:00.000Z', 'G', 7, { nome: 'y'.repeat(900) }), linha('2026-12-07T12:00:00.000Z', 'G', 7), linha('2027-01-10T12:00:00.000Z', 'G', 7)]), maxLer: 500 });
    const pedir = rota(meu, dela, { agora: AG });
    for (const r of ['saidas?dias=7', 'caminho?dias=7']) {
      const x = await pedir(r);
      assert.deepStrictEqual([x.completo, x.lido_desde, de(x, 'girassol').completo, de(x, 'girassol').lido_desde, de(x, 'good').completo], [false, null, false, null, true], '⚠️ ' + r + ': 7 de 17 não é leitura completa');
    }
    const x = await pedir('saidas?dias=7'), barras = SAI.diasHtml(x, 'vezes');
    assert.ok(!barras.includes('nenhuma saída') && /class="n"/.test(barras), 'nenhuma barra diz "nenhuma saída" do que não se sabe');
    assert.deepStrictEqual([SAI.leituraDe(x, '').ok, SAI.leituraDe(x, 'girassol').lida, SAI.leituraDe(x, 'good').ok], [false, true, true]);
  }

  /* ═══ A025 — cada empresa com os dias dela ═══ */
  const produto = (sku, qtd, extra) => Object.assign({ sku, nome: 'Nome ' + sku, custo: 1, locais: [{ endereco: 'A-01-01-01', qtd, contado_em: '2026-12-06T12:00:00.000Z' }] }, extra);
  const montar = (prods, t, j, o) => PAR.montar(ruas, INV.indexar(prods), t, j, Object.assign({ casa: CASA, agora: AG, dias: 7 }, o));
  {
    const meu = H.criar({ arquivo: arquivo('a25', [linha('2027-01-02T12:00:00.000Z', 'V', 30)]) });
    const cheia = [linha('2026-12-20T12:00:00.000Z', 'G', 1, { nome: 'z'.repeat(900) }), linha('2027-01-05T12:00:00.000Z', 'G', 7)];
    const calc = async (gLonga, gCurta) => {
      let n = 0;
      const pedir = rota(meu, (p) => (p.desde ? (n++, gCurta(p)) : gLonga(p)), { agora: AG });
      return montar([produto('V', 24), produto('G', 5, GOOD)], await pedir('saidas'), await pedir('saidas?dias=30'));
    };
    const inteira = H.criar({ arquivo: arquivo('a25i', cheia) }), cortada = H.criar({ arquivo: arquivo('a25g', cheia), maxLer: 400 });
    const certo = await calc((p) => inteira.varrer(p), (p) => inteira.varrer(p));
    const ficha = await calc((p) => cortada.varrer(p), () => ({ ok: false, erro: 'fora do ar' }));
    const V = (rel) => rel.cobertura.filter((r) => r.sku === 'V')[0];
    assert.deepStrictEqual([V(certo).cobre, V(ficha).cobre, V(ficha).acabando, ficha.cobertura.length], [24, 24, false, 1], '⚠️ o corte da GOOD não muda os 24 dias da Girassol');
    assert.deepStrictEqual([ficha.total.acabando, ficha.semJanela, ficha.inicio], [null, { id: 'good', nome: 'GOOD' }, '2027-01-05'], 'a soma das duas não se sabe; e o prazo do parado das duas é o do corte');
    const so = montar([produto('V', 24), produto('G', 5, GOOD)], await rota(meu, (p) => cortada.varrer(p), { agora: AG })('saidas'), await rota(meu, () => ({ ok: false, erro: 'x' }), { agora: AG })('saidas?dias=30'), { empresa: 'girassol' });
    assert.deepStrictEqual([so.total.acabando, so.inicio, so.semJanela, V(so).cobre], [0, '2026-12-05', null, 24], 'só a Girassol: o corte da outra não é com ela');
    /* a janela da GOOD cortada no meio: sem ritmo pra ela, a da Girassol segue */
    const meia = await calc((p) => cortada.varrer(p), (p) => cortada.varrer(p));
    assert.deepStrictEqual([meia.cobertura.map((r) => r.sku), V(meia).cobre, meia.semJanela && meia.semJanela.id], [['V'], 24, 'good']);
  }

  /* ═══ A026 e A027 — a fronteira dos 7 dias e a virada do dia ═══ */
  {
    const saiu = (sku, unidades) => ({ sku, nome: sku, endereco: 'A-01-01-01', vezes: 1, unidades, ultima: '2027-01-11T12:00:00.000Z' });
    const resp = (saidas, ate, desde) => ({ ok: true, ate, desde: desde || null, completo: true, lido_desde: null, saidas, leituras: [{ id: 'girassol', nome: 'Girassol', propria: true, completo: true, lido_desde: null, ignoradas: 0 }] });
    const ATE = '2027-01-12T15:00:00.000Z';
    const s = [saiu('A', 34), saiu('B', 18)], q = montar([produto('A', 17), produto('B', 9)], resp(s, ATE), resp(s, ATE, '2026-12-30T03:00:00.000Z'));
    assert.deepStrictEqual([q.janela.dias, q.cobertura.map((r) => [r.cobre, r.acabando]), q.total.acabando], [14, [[7, true], [7, true]], 2], '⚠️ 17/34 e 9/18 em 14 dias: os dois dão 7 dias e os dois estão acabando');
    const t = PAR.tabelaHtml(q, 'cobertura', null, 50);
    assert.ok((t.html.match(/data-acabando="1"/g) || []).length === 2 && (PAR.csv('cobertura', t.linhas).match(/;7\r\n/g) || []).length === 2, PAR.csv('cobertura', t.linhas));
    const s7 = [saiu('A', 30)], virou = (agora) => montar([produto('A', 7)], resp(s7, ATE), resp(s7, ATE, '2026-12-14T03:00:00.000Z'), { agora: Date.parse(agora) });
    for (const agora of ['2027-01-12T15:00:00.000Z', '2027-01-13T15:00:00.000Z']) assert.deepStrictEqual([virou(agora).janela.dias, virou(agora).cobertura[0].cobre, virou(agora).total.acabando, virou(agora).hoje], [30, 7, 1, '2027-01-12'], '⚠️ a conta é a do dia em que as saídas foram lidas: ' + agora);
  }

  /* ═══ A033 — a empresa que a resposta longa não consultou ═══ */
  {
    const saiuX = linha('2027-01-02T12:00:00.000Z', 'X', 10), meu = H.criar({ arquivo: arquivo('a33', [linha('2027-01-11T12:00:00.000Z', 'V', 1)]) }), dela = H.criar({ arquivo: arquivo('a33g', [saiuX]) });
    const semEla = await rota(meu, null, { agora: AG })('saidas'), comEla = await rota(meu, dela, { agora: AG })('saidas?dias=30');
    const r = montar([produto('V', 5), produto('X', 3, GOOD)], semEla, comEla);
    assert.deepStrictEqual([r.parados.map((p) => p.sku), r.total.parados, r.semSaidas], [[], null, { id: 'good', nome: 'GOOD' }], '⚠️ a GOOD nem foi consultada na leitura longa: o X não é "38 dias sem saída"');
    /* as duas lidas, e só a janela mostra a saída: ela vale */
    const vazia = await rota(meu, H.criar({ arquivo: arquivo('a33v', []) }), { agora: AG })('saidas');
    const c = montar([produto('X', 3, GOOD)], vazia, comEla).parados[0];
    assert.deepStrictEqual([c.nunca, c.parado, c.ultima], [false, 10, saiuX.quando], '⚠️ nunca "nunca saiu" diante de uma saída documentada');
  }

  /* ═══ A029, A030 e A031 ═══ */
  {
    const vazia = { ok: true, ate: '2027-01-12T15:00:00.000Z', completo: true, lido_desde: null, saidas: [] };
    const z = { sku: 'Z', nome: 'Z', custo: 1, locais: [{ endereco: 'A-01-01-01', qtd: 2, contado_em: '2026-12-05T12:00:00.000Z' }, { endereco: 'B-01-01-01', qtd: 25, contado_em: '2026-12-13T12:00:00.000Z' }, { endereco: 'J-13-01-01', qtd: 6, contado_em: '2026-12-13T12:00:00.000Z' }] };
    const ver = (filtro) => montar([z], vazia, vazia, { filtro });
    const a = ver({ rua: 'A' }), linhaA = PAR.csv('parados', a.parados);
    assert.deepStrictEqual([a.parados[0].unidades, a.parados[0].contado, ver(null).parados[0].contado], [2, '2026-12-05T12:00:00.000Z', '2026-12-13T12:00:00.000Z'], '⚠️ A029: só a rua A — 2 peças, contadas em 05/12');
    assert.ok(linhaA.includes(';05/12/26 09:00;') && !linhaA.includes('13/12/26'), 'e na planilha: ' + linhaA);
    assert.deepStrictEqual([a.total.defeito, ver({ rua: 'J' }).total.defeito, ver(null).total.defeito], [{ unidades: 0, posicoes: 0 }, { unidades: 6, posicoes: 1 }, { unidades: 6, posicoes: 1 }], 'a área de defeito também é a dali');
    assert.ok(!/Área de defeito/.test(PAR.notasHtml(a, vazia, vazia)) && /6 un\. em 1 posição/.test(PAR.notasHtml(ver({ rua: 'J' }), vazia, vazia)));
    /* A030: cem peças de 3 × 3 × 3 cm somam 0,0027 m³, na planilha dos produtos e na do prédio */
    const EST = require('../lib/checkout/painel/relatorio-estoque-galpao');
    const cem = Array.from({ length: 100 }, (_, i) => ({ sku: 'P' + i, nome: 'P', locais: [{ endereco: 'A-01-01-01', qtd: 1 }], m3: 0.000027 })), re = EST.montar(ruas, INV.indexar(cem), ['A-01'], { casa: CASA });
    const col = (q, l) => { const t = EST.csv(q, l).trim().split('\r\n').map((x) => x.split(';')), k = t[0].indexOf('Volume (m³)'); return t.slice(1).map((x) => x[k]); };
    const vols = col('produtos', re.produtos), soma = vols.reduce((t, x) => t + Number(x.replace(',', '.')), 0);
    assert.deepStrictEqual([vols[0], vols.length, soma.toFixed(6), col('predios', re.predios)], ['0,000027', 100, '0.002700', ['0,0027']], '⚠️ A030: a soma da coluna é a do prédio');
    assert.deepStrictEqual([col('produtos', EST.montar(ruas, INV.indexar([Object.assign({}, cem[0], { m3: undefined })]), ['A-01'], {}).produtos), EST.celula(2, 9), EST.celula(0.0000001, 9), EST.celula(100, 9), EST.celula(1.23456)], [[''], '2', '0,0000001', '100', '1,2346'], 'sem medida: vazio; o inteiro sem casa, e as outras colunas como eram');
    /* A031: as listas de cada empresa */
    const meu = H.criar({ arquivo: arquivo('a31', [linha('2027-01-10T12:00:00.000Z', 'V', 7, { lista: 'a' }), linha('2027-01-10T12:00:30.000Z', 'V', 1, { lista: 'b' })]) }), dela = H.criar({ arquivo: arquivo('a31g', [linha('2027-01-10T12:01:00.000Z', 'G', 10, { lista: 'c' })]) });
    const x = await rota(meu, dela, { agora: AG })('saidas?dias=7'), n = (r) => /<small>Listas<\/small><b>(\d+)<\/b>(?:<i>([^<]*)<\/i>)?/.exec(SAI.numerosHtml(SAI.montar(ruas, r, { casa: CASA, metrica: 'vezes' }), r)).slice(1);
    assert.deepStrictEqual([x.leituras.map((l) => l.listas), n(x)], [[2, 1], ['3', 'Girassol 2 · GOOD 1']], '⚠️ A031: quantas são de cada empresa');
    const so = await rota(meu, null, { agora: AG })('saidas?dias=7');
    assert.deepStrictEqual(n(so), ['2', undefined], 'uma empresa só: o número basta');
    assert.ok((await rota(meu, dela, { agora: AG })('caminho?dias=7')).leituras.every((l) => !('listas' in l)));
  }

  /* ═══ as telas: A027, A028 e A032 ═══ */
  const abrir = (o) => {
    const HTML = require('../lib/checkout/painel/relatorios-galpao').renderizar(marca, { casa: CASA }), els = {}, pedidos = [], ouv = {}, rel = { v: o.agora };
    const no = (x) => Object.assign({ innerHTML: '', textContent: '', className: '', hidden: false, disabled: false, dataset: {}, attrs: {}, style: { setProperty() {} }, addEventListener() {}, appendChild() {}, setAttribute() {}, getAttribute: () => null, getBoundingClientRect: () => ({ left: 0, top: 0 }), remove() {}, click() {} }, x);
    const el = (id) => els[id] || (els[id] = no({ id }));
    const D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(rel.v); } static now() { return rel.v; } };
    const caixa = { document: { hidden: false, getElementById: el, addEventListener: (tp, f) => { (ouv[tp] = ouv[tp] || []).push(f); }, createElement: () => no(), createElementNS: () => no(), querySelectorAll: () => [], querySelector: () => null, body: no(), documentElement: no() },
      location: { search: '?r=' + o.r, pathname: '/x', hash: '' }, navigator: {}, localStorage: { getItem: (k) => (o.guarda || {})[k] || null, setItem() {}, removeItem() {} }, addEventListener() {}, matchMedia: () => ({ matches: false }), setTimeout: () => 1, clearTimeout() {}, console, Date: D, URL, Blob: function () {},
      fetch: async (u) => { const c = String(u).slice(marca.PREFIXO.length); pedidos.push(c); const v = o.rotas[c.split('?')[0]] ? await o.rotas[c.split('?')[0]](c) : { _st: 404, ok: false }; return { ok: !v._st, status: v._st || 200, json: async () => JSON.parse(JSON.stringify(v)) }; } };
    caixa.window = caixa; caixa.globalThis = caixa;
    vm.createContext(caixa);
    for (const b of [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)]) vm.runInContext(b[1], caixa);
    return { el, pedidos, caixa, ouv, rel, saidas: () => pedidos.filter((p) => /relatorios-saidas/.test(p)).length, rodar: (js) => vm.runInContext(js, caixa) };
  };
  const AG0 = Date.parse('2027-01-12T15:00:00.000Z');
  const L = (id, x) => Object.assign({ id, nome: id === 'good' ? 'GOOD' : 'Girassol', completo: true, lido_desde: null, ignoradas: 0 }, id === 'good' ? {} : { propria: true }, x);
  {
    /* A028: 23 sem saída; separa 20 e lê de novo só o Estoque */
    let estoque = 23, saiu = [], ate = '2027-01-12T15:00:00.000Z';
    const t = abrir({ r: 'parado', agora: AG0, rotas: { '/enderecos-planta': () => ({ ok: true, ruas }), '/localizacao-tudo': () => ({ ok: true, produtos: [produto('V', estoque)] }),
      '/galpao-relatorios-saidas': (u) => ({ ok: true, dias: /dias/.test(u) ? 30 : null, desde: /dias/.test(u) ? '2026-12-14T03:00:00.000Z' : null, ate, completo: true, lido_desde: null, saidas: saiu, por_dia: [], listas: 0, sem_lista: 0, ignoradas: 0, leituras: [L('girassol')] }) } });
    await folga();
    assert.deepStrictEqual([t.saidas(), t.rodar('pRel.total.parados')], [2, 1], 'abriu: uma leitura só das saídas');
    t.rodar("abrir('estoque')"); estoque = 3; saiu = [{ sku: 'V', nome: 'V', endereco: 'A-01-01-01', vezes: 1, unidades: 20, ultima: '2027-01-12T14:59:00.000Z' }];
    await t.rodar('carregar()'); await folga();
    assert.deepStrictEqual([t.saidas(), t.rodar('pTudo')], [2, null], 'fora do 🧊 não pede já: as de antes saíram');
    t.rodar("abrir('parado')"); await folga();
    assert.deepStrictEqual([t.saidas(), t.rodar('[pRel.total.parados, pRel.cobertura.length, pRel.cobertura[0].aoTodo].join()')], [4, '0,1,3'], '⚠️ as 3 que sobraram contam com a saída das 20');
    await t.rodar('carregar()'); await folga();
    assert.strictEqual(t.saidas(), 6, 'com o 🧊 aberto, lê já');
    t.rodar('lidoEm = new Date(Date.now() - 600000); desenharParado()');
    assert.strictEqual(t.el('pLido').textContent, 'saídas às 12:00 · estoque às 11:50', 'o horário de cada fonte');
    /* a resposta que ainda vinha quando o estoque mudou não entra */
    let solta = []; const antes = t.caixa.fetch;
    t.caixa.fetch = (u) => (/saidas/.test(u) ? new Promise((ok) => solta.push(() => antes(u).then(ok))) : antes(u));
    t.rodar('carregarParado()'); await folga(); await t.rodar('carregar()'); await folga();
    assert.strictEqual(solta.length, 4, 'pedidas de novo');
    solta[0](); solta[1](); await folga(); assert.strictEqual(t.rodar('pCarregando'), true, 'as de antes não valem');
    solta[2](); solta[3](); await folga(); assert.strictEqual(t.rodar('pCarregando'), false);
    t.caixa.fetch = antes;
    solta = []; t.caixa.fetch = (u) => (/saidas/.test(u) ? new Promise((ok) => solta.push(() => antes(u).then(ok))) : antes(u));
    t.rodar('carregarParado()'); await folga(); t.rodar("abrir('estoque')"); await t.rodar('carregar()'); await folga(); solta.forEach((f) => f()); await folga();
    assert.deepStrictEqual([solta.length, t.rodar('pTudo')], [2, null], 'nem com outro relatório aberto: a resposta de antes do estoque não entra');
    t.caixa.fetch = antes; t.rodar("abrir('parado')"); await folga();
    /* A027: virou o dia */
    let n = t.saidas(); t.ouv.visibilitychange.forEach((f) => f()); await folga(); assert.strictEqual(t.saidas(), n, 'o mesmo dia: não pede');
    t.rel.v = Date.parse('2027-01-13T12:00:00.000Z'); t.rodar('desenharParado()');
    assert.deepStrictEqual([t.saidas(), t.rodar('pRel.hoje')], [n, '2027-01-12'], 'redesenhar não muda a conta');
    ate = '2027-01-13T12:00:00.000Z'; t.ouv.visibilitychange.forEach((f) => f()); await folga();
    assert.deepStrictEqual([t.saidas(), t.rodar('pRel.hoje')], [n + 2, '2027-01-13'], '⚠️ voltou pra tela no dia seguinte: lê de novo');
  }
  {
    /* A032: a GOOD escolhida */
    const linhas = [{ sku: 'V', nome: 'V', endereco: 'A-01-01-01', vezes: 1, unidades: 2, ultima: '2027-01-11T12:00:00.000Z' }];
    const nova = (leituras, extra, emp) => abrir({ r: 'saidas', agora: AG0, guarda: { galpao_relatorio_empresa: emp }, rotas: { '/enderecos-planta': () => ({ ok: true, ruas }), '/localizacao-tudo': () => ({ ok: true, produtos: [produto('V', 1), produto('G', 1, GOOD)], vizinha: { id: 'good', nome: 'GOOD' } }),
      '/galpao-relatorios-saidas': () => Object.assign({ ok: true, dias: 7, desde: '2027-01-06T03:00:00.000Z', ate: '2027-01-12T15:00:00.000Z', completo: true, lido_desde: null, saidas: linhas, por_dia: [], listas: 1, sem_lista: 0, ignoradas: 0, leituras }, extra),
      '/galpao-relatorios-caminho': () => Object.assign({ ok: true, dias: 7, desde: '2027-01-06T03:00:00.000Z', ate: '2027-01-12T15:00:00.000Z', completo: true, lido_desde: null, viagens: [], por_empresa: { girassol: [], good: [] }, ignoradas: 0, leituras }, extra) } });
    let t = nova([L('girassol')], {}, 'good'); await folga();
    assert.ok(t.el('sNumeros').innerHTML === '' && /As saídas da GOOD não carregaram/.test(t.el('sTabela').innerHTML), '⚠️ a GOOD nem consultada: falta, não é zero — ' + t.el('sTabela').innerHTML);
    t.rodar("abrir('caminho')"); await folga();
    assert.ok(t.el('cNumeros').innerHTML === '' && /As viagens da GOOD não carregaram/.test(t.el('cTabela').innerHTML), t.el('cTabela').innerHTML);
    t = nova([L('girassol')], {}, ''); await folga();
    assert.ok(/Sem as saídas da GOOD/.test(t.el('sNotas').innerHTML), 'as duas: diz que faltou a GOOD');
    /* a GOOD com linha estragada e o histórico cortado: só com ela (ou as duas) o aviso aparece */
    const ruim = [L('girassol'), L('good', { ignoradas: 3, completo: false, lido_desde: '2027-01-09T12:00:00.000Z' })], resto = { ignoradas: 3, completo: false, lido_desde: '2027-01-09T12:00:00.000Z', vizinha: { id: 'good', nome: 'GOOD' } };
    for (const [emp, tem] of [['girassol', false], ['good', true], ['', true]]) {
      t = nova(ruim, resto, emp); await folga(); t.rodar("abrir('caminho')"); await folga();
      for (const id of ['sNotas', 'cNotas']) assert.deepStrictEqual([/Período incompleto/.test(t.el(id).innerHTML), /3 linhas do histórico/.test(t.el(id).innerHTML)], [tem, tem], '⚠️ ' + id + ' de ' + (emp || 'as duas') + ': ' + t.el(id).innerHTML);
    }
  }
  _fim = true;
  console.log('OK — 📊 relatórios do galpão por empresa: o corte, a falta e as linhas estragadas são de cada uma (Codex A025 a A035)');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
