'use strict';
/* scripts/teste-galpao-caixa-pendente.js — 📦 CAIXA MASTER PENDENTE (05/12/2026 — passo 3b do WMS, parte (b2''),
   docs/NORTE-WMS.md). O dono: "informar se de repente a posição toda tem caixa master ou não, pra não ter que refazer de novo
   item por item, entrar e ajustar" — "no processo deles, pros produtos e posições que eles já informaram no WMS". Prova, com as
   peças de produção:
   A. lib/galpao-estoque: o contado sem a resposta (pendentesCaixa), a resposta de um produto sem recontar (responderCaixa:
      Sim com as peças por caixa, fechando em caixas inteiras, ou Não) e o "nada aqui é caixa master" de uma posição
      (responderPosicao). Só a resposta muda: a quantidade, quem contou e quando ficam;
   B. a rota (rotas-galpao-local), com as duas empresas do galpão: a lista junta as duas (a da vizinha com o nome dela), fora a
      área de defeito; a resposta vai pra contagem da dona; os erros com o status certo; a página servida;
   C. a tela (lib/checkout/painel/caixa-pendente.html, montada por caixa-pendente.js), com um documento de mentira: a lista por
      posição, o filtro de prédio, o Sim (as peças por caixa, já com a última conhecida), o Não, o "nada aqui" (uma vez pra
      cada empresa), o toque no meio de um pedido, o erro, a lista que mudou, a vizinha fora do ar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-caixa-pend-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const tela = require('../lib/checkout/painel/caixa-pendente');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

(async () => {
  /* ═══ A — lib/galpao-estoque ═══ */
  { let t = Date.UTC(2026, 11, 5, 14, 0, 0);
    const agora = () => (t += 1000);
    const arq = path.join(tmp, 'a-estoque.json');
    const e = GE.criar({ arquivo: arq });
    const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
    const def = (end, sku, qtd, extra) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'adriano', agora: agora() }, extra || {})));
    const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);
    const pend = () => ok(e.pendentesCaixa()).itens.map((x) => x.endereco + ':' + x.sku + ':' + x.qtd + (x.por_caixa ? '/' + x.por_caixa : ''));

    /* o contado sem a resposta (a contagem de antes da pergunta) — na ordem do endereço; o respondido e o 0 não entram */
    def('B-01-01-01', 'P2', 12);
    def('A-01-01-02', 'P1', 20);
    def('A-01-01-01', 'P1', 30);
    def('A-01-01-01', 'P3', 7);
    def('A-01-01-03', 'P4', 10, { master: true, por_caixa: 5 });
    def('A-01-01-04', 'P5', 3, { master: false });
    def('A-01-01-05', 'P6', 0);
    assert.deepStrictEqual(pend(), ['A-01-01-01:P1:30', 'A-01-01-01:P3:7', 'A-01-01-02:P1:20', 'B-01-01-01:P2:12'], 'só o sem a resposta, na ordem do endereço');
    { const x = ok(e.pendentesCaixa()).itens[0];
      assert.deepStrictEqual(Object.keys(x).sort(), ['contado_em', 'ean', 'endereco', 'id', 'img', 'nome', 'por_caixa', 'qtd', 'sku'], 'o que a tela precisa, e só isso'); }
    /* as peças por caixa: a última conhecida do PRODUTO (a da contagem com a marca em outra posição) */
    def('C-01-01-01', 'P1', 40, { master: true, por_caixa: 10 });
    assert.deepStrictEqual(pend(), ['A-01-01-01:P1:30/10', 'A-01-01-01:P3:7', 'A-01-01-02:P1:20/10', 'B-01-01-01:P2:12'], 'com a última conhecida do produto');

    /* a versão que a lista mostrou (`contado_em` + `qtd`): é dela a resposta */
    const v = (end, sku) => { const x = ok(e.pendentesCaixa()).itens.find((y) => y.endereco === end && y.sku === sku); return x ? { qtd: x.qtd, contado_em: x.contado_em } : { qtd: 0, contado_em: null }; };
    assert.ok(v('A-01-01-01', 'P1').contado_em && v('A-01-01-01', 'P1').contado_em === item('A-01-01-01', 'P1').contado_em, 'a lista leva a hora da contagem');

    /* o que não é resposta: nada muda */
    const antes = fs.readFileSync(arq, 'utf8');
    const recusa = (o, re) => { const r = e.responderCaixa(Object.assign({ endereco: 'A-01-01-01', sku: 'P1', quem: 'bia', agora: agora() }, v('A-01-01-01', 'P1'), o)); assert.ok(r && r.ok === false && re.test(r.erro), JSON.stringify(o) + ' → ' + JSON.stringify(r)); return r; };
    recusa({ endereco: '' , master: false }, /^falta a posição$/);
    recusa({ sku: '', master: false }, /SKU/);
    for (const torto of ['sim', 1, null, undefined, {}]) recusa({ master: torto }, /^falta a resposta: Sim ou Não$/);
    for (const pc of [undefined, null, '', 1, 0, -10, 2.5, 10000, 'dez']) recusa({ master: true, por_caixa: pc }, /^peças por caixa inválida \(número inteiro de 2 a 9999\)$/);
    recusa({ master: true, por_caixa: 7 }, /^30 peças não fecham caixas de 7 \(4 caixa\(s\) e 2 a mais\) — confira as caixas, ou reconte a posição$/);
    let r = recusa({ sku: 'P9', master: false }, /^esse produto não está mais contado em A-01-01-01 — atualize a lista$/);
    assert.strictEqual(r.mudou, true, 'a lista velha: a tela recarrega');
    r = recusa({ endereco: 'A-01-01-05', sku: 'P6', master: false }, /não está mais contado/);   /* (o zerado também) */
    /* (Codex #1146) a versão que não é a de agora: outra quantidade, outra hora, ou nenhuma — "mudou" */
    for (const outra of [{ qtd: 31 }, { qtd: 'trinta' }, { contado_em: '2026-12-05T13:00:00.000Z' }, { contado_em: undefined }, { qtd: undefined }]) {
      r = recusa(Object.assign({ master: false }, outra), /^esse produto foi contado ou mexido em A-01-01-01 depois que a lista abriu \(agora 30\) — atualize a lista$/);
      assert.strictEqual(r.mudou, true, JSON.stringify(outra));
    }
    assert.ok(e.travar('P1'));
    r = recusa({ master: false }, /o admin está lançando este produto no Bling agora/);
    assert.strictEqual(r.travado, true);
    e.soltar('P1');
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'nada gravado');

    /* o Não: fica a resposta; a quantidade, quem contou e quando ficam */
    const eraP3 = item('A-01-01-01', 'P3');
    r = ok(e.responderCaixa(Object.assign({ endereco: 'A-01-01-01', sku: 'p3', master: false, quem: 'bia', agora: agora() }, v('A-01-01-01', 'P3'))));
    assert.deepStrictEqual(item('A-01-01-01', 'P3'), Object.assign({}, eraP3, { master: false }), 'só a resposta muda');
    assert.deepStrictEqual([r.item.endereco, r.item.sku, r.item.master, r.item.qtd], ['A-01-01-01', 'P3', false, 7], 'a resposta diz o item');
    /* o Sim: com as peças por caixa, que viram a última conhecida do produto */
    const eraP1 = item('A-01-01-01', 'P1'), vP1 = v('A-01-01-01', 'P1');
    r = ok(e.responderCaixa(Object.assign({ endereco: 'A-01-01-01', sku: 'P1', master: true, por_caixa: '6', quem: 'bia', agora: agora() }, vP1)));
    assert.deepStrictEqual(item('A-01-01-01', 'P1'), Object.assign({}, eraP1, { master: true, por_caixa: 6 }));
    assert.deepStrictEqual([r.item.master, r.item.por_caixa, ok(e.caixaDe('P1')).por_caixa], [true, 6, 6], 'o lote desta posição é a última conhecida');
    assert.deepStrictEqual(pend(), ['A-01-01-02:P1:20/6', 'B-01-01-01:P2:12'], 'os respondidos saem da lista');
    /* a mesma lista de novo (outra pessoa, ou o toque que repetiu): já respondido — "mudou", e a resposta de antes fica */
    r = e.responderCaixa(Object.assign({ endereco: 'A-01-01-01', sku: 'P1', master: false, quem: 'caio', agora: agora() }, vP1));
    assert.deepStrictEqual([r.ok, r.mudou, r.erro, item('A-01-01-01', 'P1').master], [false, true, 'esse produto já foi respondido em A-01-01-01 — atualize a lista', true]);
    /* (Codex #1146) contado de novo depois que a lista abriu — aqui, solto: a resposta velha ("Sim, 4") NÃO cai no contado novo */
    const vB = v('B-01-01-01', 'P2');
    def('B-01-01-01', 'P2', 16, { master: false });
    r = e.responderCaixa(Object.assign({ endereco: 'B-01-01-01', sku: 'P2', master: true, por_caixa: 4, quem: 'bia', agora: agora() }, vB));
    assert.deepStrictEqual([r.ok, r.mudou, item('B-01-01-01', 'P2').master, 'por_caixa' in item('B-01-01-01', 'P2')], [false, true, false, false], 'o contado novo fica como foi contado');
    /* … e mexido sem recontar (o ➡️ Mover tirou 5): também */
    const vA2 = v('A-01-01-02', 'P1');
    ok(e.mover({ de: 'A-01-01-02', para: 'A-01-01-04', sku: 'P1', qtd: 5, quem: 'adriano', agora: agora() }));
    r = e.responderCaixa(Object.assign({ endereco: 'A-01-01-02', sku: 'P1', master: false, quem: 'bia', agora: agora() }, vA2));
    assert.deepStrictEqual([r.ok, r.mudou, 'master' in item('A-01-01-02', 'P1')], [false, true, false]);

    /* (Codex #1146) o ↩️ Desfazer de uma contagem de antes não apaga as peças por caixa que alguém respondeu depois */
    def('E-01-01-01', 'R1', 12);
    const cB = def('E-01-01-02', 'R1', 5);   /* (o desfazer guardado do produto: o de E-01-01-02, de antes de saber a caixa) */
    ok(e.responderCaixa(Object.assign({ endereco: 'E-01-01-01', sku: 'R1', master: true, por_caixa: 6, quem: 'bia', agora: agora() }, v('E-01-01-01', 'R1'))));
    ok(e.desfazer({ quem: 'adriano', id: cB.referencia.id, agora: agora() }));
    assert.deepStrictEqual([item('E-01-01-02', 'R1'), ok(e.caixaDe('R1')).por_caixa, item('E-01-01-01', 'R1').por_caixa], [undefined, 6, 6], 'desfeito o de E-01-01-02, as caixas de 6 ficam');

    /* "nada aqui é caixa master": Não pros produtos que a lista mostrou e que continuam como ela mostrou */
    def('D-01-01-01', 'Q1', 4);
    def('D-01-01-01', 'Q2', 9);
    def('D-01-01-01', 'Q3', 10, { master: true, por_caixa: 5 });
    def('D-01-01-01', 'Q4', 0);
    const vista = () => ok(e.pendentesCaixa()).itens.filter((x) => x.endereco === 'D-01-01-01').map((x) => ({ sku: x.sku, qtd: x.qtd, contado_em: x.contado_em }));
    const lista = vista();
    assert.deepStrictEqual(lista.map((x) => x.sku), ['Q1', 'Q2']);
    assert.deepStrictEqual(e.responderPosicao({ endereco: '', itens: lista }), { ok: false, erro: 'falta a posição' });
    for (const torta of [undefined, null, [], 'Q1', Array(501).fill(lista[0])]) assert.deepStrictEqual(e.responderPosicao({ endereco: 'D-01-01-01', itens: torta }), { ok: false, erro: 'falta a lista dos produtos da posição' }, String(torta && torta.length));
    assert.ok(/SKU/.test(e.responderPosicao({ endereco: 'D-01-01-01', itens: [{ sku: '' }] }).erro));
    assert.ok(e.travar('Q2'));
    const antesD = fs.readFileSync(arq, 'utf8');
    assert.strictEqual(e.responderPosicao({ endereco: 'D-01-01-01', itens: lista, quem: 'bia' }).travado, true, 'um travado: nenhum vai (nem os outros)');
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), antesD);
    e.soltar('Q2');
    /* depois que a lista abriu: o Q2 foi contado de novo e o Q5 entrou — os dois ficam como estão */
    def('D-01-01-01', 'Q2', 8);
    def('D-01-01-01', 'Q5', 3);
    const eraQ1 = item('D-01-01-01', 'Q1');
    assert.deepStrictEqual(e.responderPosicao({ endereco: 'D-01-01-01', itens: lista, quem: 'bia' }), { ok: true, respondidos: 1, mudaram: 1 });
    assert.deepStrictEqual([item('D-01-01-01', 'Q1'), 'master' in item('D-01-01-01', 'Q2'), 'master' in item('D-01-01-01', 'Q5'), item('D-01-01-01', 'Q3').master, item('D-01-01-01', 'Q3').por_caixa],
      [Object.assign({}, eraQ1, { master: false }), false, false, true, 5], 'o Q1 vira Não (só a resposta muda); o contado de novo e o novo ficam pendentes; o Sim continua Sim');
    assert.deepStrictEqual(e.responderPosicao({ endereco: 'D-01-01-01', itens: lista }), { ok: true, respondidos: 0, mudaram: 2 }, 'a mesma lista de novo: nada');
    assert.deepStrictEqual(e.responderPosicao({ endereco: 'D-01-01-01', itens: vista(), quem: 'bia' }), { ok: true, respondidos: 2, mudaram: 0 }, 'a lista nova');
    assert.ok(!pend().some((x) => x.startsWith('D-01-01-01')), 'a posição sem pendente');
    /* a contagem ilegível: diz, não inventa lista vazia */
    fs.writeFileSync(arq, '{quebrado');
    assert.deepStrictEqual([e.pendentesCaixa().ok, e.responderCaixa({ endereco: 'A-01-01-02', sku: 'P1', master: false }).erro, e.responderPosicao({ endereco: 'A-01-01-02', itens: [{ sku: 'P1' }] }).erro],
      [false, 'não consegui ler a contagem do galpão — nada foi gravado', 'não consegui ler a contagem do galpão — nada foi gravado']);
  }

  /* ═══ B — a rota, as duas empresas do galpão ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'Z', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-05T10:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const empresa = (id, extra) => {
    const dir = path.join(tmp, id);
    const ctx = Object.assign({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id, PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async () => ({ ok: true }),
      agora: () => (relogio += 1000), empresaId: id, vizinha: () => V.de(id),
      ehDefeito: (end) => /^Z-/.test(end), souAdmin: (n) => n === 'chefe',
    }, extra || {});
    const h = R.criar(ctx);
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      const tratou = await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'joao') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return Object.assign(res, { tratou });
    };
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    return { h, pedir, est, dir };
  };
  V._limpar();
  const gira = empresa('girassol', { lerIndiceEan: () => ({ 'sku:G1': { sku: 'G1', img: 'https://img/g1.jpg' } }) }), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const def = (emp, end, sku, qtd, extra) => { const r = emp.est.definir(Object.assign({ endereco: end, sku, qtd, quem: 'ana', agora: relogio += 1000 }, extra || {})); assert.ok(r.ok, JSON.stringify(r)); };
  def(gira, 'A-01-01-01', 'G1', 10);
  def(gira, 'A-01-01-01', 'G2', 6);
  def(gira, 'A-01-01-01', 'G6', 2, { master: false });   /* (respondido: fora da lista) */
  def(gira, 'Z-09-01-01', 'G3', 5);   /* (área de defeito: de lá a separação não tira) */
  def(good, 'A-01-01-01', 'G1', 8);   /* (o mesmo SKU na vizinha é OUTRO produto) */
  def(good, 'A-01-01-02', 'D1', 12);

  /* a lista: as duas juntas, a da vizinha com o nome dela; fora a área de defeito; cada um com a versão que a lista mostra */
  let r = await gira.pedir('GET', '/localizacao-caixa-pendentes');
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
  assert.deepStrictEqual(r.corpo.itens.map((x) => x.endereco + ':' + x.sku + ':' + x.qtd + ':' + (x.empresa_nome || '')), ['A-01-01-01:G1:10:', 'A-01-01-01:G2:6:', 'A-01-01-01:G1:8:GOOD', 'A-01-01-02:D1:12:GOOD'], 'as duas, sem a de defeito');
  assert.deepStrictEqual([r.corpo.vizinha, r.corpo.itens.map((x) => x.img), r.corpo.itens.every((x) => /^2026-12-05T/.test(x.contado_em))], [{ id: 'good', nome: 'GOOD' }, ['https://img/g1.jpg', null, null, null], true], 'diz a vizinha; a foto do produto daqui sem ela vem do índice do catálogo daqui');
  const vers = {}; for (const x of r.corpo.itens) vers[x.endereco + '|' + (x.empresa || '') + '|' + x.sku] = { qtd: x.qtd, contado_em: x.contado_em };
  r = await good.pedir('GET', '/localizacao-caixa-pendentes');
  assert.deepStrictEqual(r.corpo.itens.map((x) => x.endereco + ':' + x.sku + ':' + (x.empresa || '')), ['A-01-01-01:G1:', 'A-01-01-02:D1:', 'A-01-01-01:G1:girassol', 'A-01-01-01:G2:girassol'], 'do lado da GOOD, a mesma coisa');
  r = await gira.pedir('GET', '/localizacao-caixa-pendentes', undefined, '');
  assert.deepStrictEqual([r.st, r.corpo], [401, { ok: false, erro: 'precisa estar logado' }]);

  /* a resposta vai pra contagem da DONA: o G1 da GOOD não é o G1 daqui */
  r = await gira.pedir('POST', '/localizacao-caixa-responder', Object.assign({ codigo: 'a-01-01-01', sku: 'G1', master: true, por_caixa: 4, medida: { l: 30, a: 20, p: 10 }, empresa: 'good' }, vers['A-01-01-01|good|G1']));
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.item.master, r.corpo.item.por_caixa, r.corpo.item.medida, r.corpo.item.empresa], [200, true, true, 4, { l: 30, a: 20, p: 10 }, 'good'], JSON.stringify(r.corpo));
  assert.deepStrictEqual([good.est.doEndereco('A-01-01-01').itens.find((x) => x.sku === 'G1').master, 'master' in gira.est.doEndereco('A-01-01-01').itens.find((x) => x.sku === 'G1')], [true, false], 'gravou na GOOD; a daqui continua pendente');
  r = await gira.pedir('POST', '/localizacao-caixa-responder', Object.assign({ codigo: 'A-01-01-01', sku: 'G1', master: false }, vers['A-01-01-01||G1']));
  assert.deepStrictEqual([r.st, gira.est.doEndereco('A-01-01-01').itens.find((x) => x.sku === 'G1').master], [200, false], 'sem a dona: a daqui');
  /* os erros, com o status de cada um — e nada gravado */
  const antesG = fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8');
  const st = async (corpo, esperado, re) => { const x = await gira.pedir('POST', '/localizacao-caixa-responder', Object.assign({ codigo: 'A-01-01-01', sku: 'G2' }, vers['A-01-01-01||G2'], corpo)); assert.ok(x.st === esperado && re.test(x.corpo.erro), JSON.stringify(corpo) + ' → ' + x.st + ' ' + JSON.stringify(x.corpo)); };
  await st({ master: 'sim' }, 400, /^falta a resposta/);
  await st({ master: true, por_caixa: 4 }, 400, /^falta a medida da 📦 caixa master: largura × altura × profundidade, em cm$/);   /* (09/12: o Sim leva a 📏) */
  await st({ master: true, por_caixa: 4, medida: { l: 30, a: 20 } }, 400, /^falta a medida/);
  await st({ master: true, por_caixa: 1, medida: { l: 30, a: 20, p: 10 } }, 400, /^peças por caixa inválida/);
  await st({ master: true, por_caixa: 4, medida: { l: 30, a: 20, p: 10 } }, 400, /^6 peças não fecham caixas de 4/);
  await st({ sku: 'NAO-TEM', master: false }, 409, /não está mais contado em A-01-01-01/);
  await st({ sku: 'G6', master: false }, 409, /já foi respondido em A-01-01-01/);
  await st({ master: false, qtd: 5 }, 409, /contado ou mexido em A-01-01-01 depois que a lista abriu/);
  await st({ master: false, contado_em: null }, 409, /contado ou mexido/);
  await st({ codigo: 'A-09-09-09', master: false }, 400, /não está cadastrado/);
  await st({ codigo: 'xx', master: false }, 400, /inválido/);
  await st({ master: false, empresa: 'outra' }, 400, /^não conheço a empresa "outra" neste galpão$/);
  assert.ok(gira.est.travar('G2'));
  await st({ master: false }, 409, /o admin está lançando/);
  gira.est.soltar('G2');
  assert.strictEqual(fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8'), antesG, 'nada gravado');
  r = await gira.pedir('POST', '/localizacao-caixa-responder', Object.assign({ codigo: 'A-01-01-01', sku: 'G2', master: true, por_caixa: '3', medida: { l: '25,5', a: '12', p: '8' } }, vers['A-01-01-01||G2']));
  assert.deepStrictEqual([r.st, r.corpo.item.por_caixa, r.corpo.item.medida], [200, 3, { l: 25.5, a: 12, p: 8 }], 'com a versão certa vai (com a 📏)');
  /* "nada aqui é caixa master": a posição da dona, com os produtos que a lista mostrou */
  def(gira, 'A-01-01-02', 'G4', 3);
  r = await gira.pedir('GET', '/localizacao-caixa-pendentes');
  const noA2 = (emp) => r.corpo.itens.filter((x) => x.endereco === 'A-01-01-02' && (x.empresa || '') === emp).map((x) => ({ sku: x.sku, qtd: x.qtd, contado_em: x.contado_em }));
  const daGood = noA2('good'), daqui = noA2('');
  assert.deepStrictEqual([daGood.map((x) => x.sku), daqui.map((x) => x.sku)], [['D1'], ['G4']]);
  r = await gira.pedir('POST', '/localizacao-caixa-nada', { codigo: 'A-01-01-02', empresa: 'good', itens: daGood });
  assert.deepStrictEqual([r.st, r.corpo.respondidos, r.corpo.mudaram, good.est.doEndereco('A-01-01-02').itens[0].master, 'master' in gira.est.doEndereco('A-01-01-02').itens[0]], [200, 1, 0, false, false], 'a da GOOD; a daqui fica');
  r = await gira.pedir('POST', '/localizacao-caixa-nada', { codigo: 'A-01-01-02', itens: daqui });
  assert.deepStrictEqual([r.st, r.corpo, gira.est.doEndereco('A-01-01-02').itens[0].master], [200, { ok: true, respondidos: 1, mudaram: 0 }, false]);
  for (const [corpo, re] of [[{ codigo: 'A-09-09-09', itens: daqui }, /não está cadastrado/], [{ codigo: 'A-01-01-02' }, /^falta a lista dos produtos da posição$/]]) {
    r = await gira.pedir('POST', '/localizacao-caixa-nada', corpo);
    assert.ok(r.st === 400 && re.test(r.corpo.erro), JSON.stringify(r.corpo));
  }
  r = await gira.pedir('GET', '/localizacao-caixa-pendentes');
  assert.deepStrictEqual(r.corpo.itens, [], 'tudo respondido');
  /* a vizinha fora do ar: o daqui aparece, e a resposta diz */
  def(gira, 'A-01-01-02', 'G5', 2);
  V._limpar(); V.registrar('girassol', 'local', { atender: gira.h.atender });
  r = await gira.pedir('GET', '/localizacao-caixa-pendentes');
  assert.deepStrictEqual([r.st, r.corpo.itens.map((x) => x.sku), r.corpo.vizinha.erro], [200, ['G5'], 'o WMS da GOOD não está no ar']);
  V.registrar('good', 'local', { atender: good.h.atender });
  /* a página: com os atalhos do WMS (o ✅ Aprovar só pra admin) */
  r = await gira.pedir('GET', '/localizacao-caixas');
  assert.deepStrictEqual([r.st, r.h['Content-Type'], r.h['Cache-Control'], r.html.includes('<h1>🗃️ Caixa master pendente</h1>'), r.html.includes("const MOD = '/girassol';"), r.html.includes('/galpao-aprovar"')], [200, 'text/html; charset=utf-8', 'no-store', true, true, false]);
  r = await gira.pedir('GET', '/localizacao-caixas', undefined, 'chefe');
  assert.ok(r.html.includes('/galpao-aprovar"'), 'o admin vê o ✅ Aprovar');
  { const d = path.join(tmp, 'x'), semNome = R.criar({ prefixo: '/x', json, readBody: async () => ({}), validarSessao: () => ({ nome: 'a' }), marca: { LOGO: 'l', PREFIXO: '/x' }, readJson, CACHE_DIR: d, MANIFEST_FILE: path.join(d, 'm.json'), CONFERIDOS_FILE: path.join(d, 'c.json'), empresaId: 'x' });
    const res = {}; await semNome({ headers: {} }, res, new URL('http://x/x/localizacao-caixas'), 'GET');
    assert.deepStrictEqual([res.st, res.corpo && res.corpo.erro], [500, 'tela da caixa master: caixa-pendente: a marca da empresa não tem NOME'], 'a marca sem o nome: 500 dito'); }

  /* ═══ C — a tela ═══ */
  const HTML = tela.renderizar(marca);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(HTML), 'sobrou marcador');
  assert.ok(HTML.includes("const MOD = '" + marca.PREFIXO + "';") && HTML.includes('<span class="empresa">' + marca.NOME + '</span>') && /<title>[^<]*Caixa master pendente/.test(HTML), 'a marca e o nome da tela');
  assert.ok(HTML.includes('<nav class="atalhos" data-barra="galpao"') && HTML.includes('data-acao="sair"') && !HTML.includes('/galpao-aprovar"') && tela.renderizar(marca, { admin: true }).includes('/galpao-aprovar"'), 'os atalhos do WMS');
  assert.throws(() => tela.renderizar({ LOGO: 'x', PREFIXO: '/p' }), /caixa-pendente: a marca da empresa não tem NOME/);
  /* o celular sem linha a mais (o dono, 05/12: "Vc não percebe que fica aumentando linhas a mais???"): o nome comprido em 2
     linhas com …. (06/12) A posição num cartão com os produtos dela dentro (o dono: "deixar um card todos produtos da posição
     dentro, pra dar ideia de que se refere a todos"); as peças por caixa com o campo numa linha e os botões lado a lado embaixo
     (o dono: "esse layout tá esquisito") */
  { const ini = HTML.indexOf('  @media (max-width:600px){'), fim = HTML.indexOf('\n  }\n', ini), cel = HTML.slice(ini, fim);
    assert.ok(ini > 0 && fim > ini, 'a regra do celular');
    /* (06/12, o dono: "da um jeito do nome do produto aparecer inteiro. Hoje corta e mostra 3 pontinhos") o nome inteiro, sem o … */
    assert.ok(HTML.includes('  .nome{font-weight:600;line-height:1.25;overflow-wrap:anywhere}') && !/line-clamp|text-overflow:ellipsis/.test(HTML.slice(HTML.indexOf('  .nome{'), HTML.indexOf('\n', HTML.indexOf('  .nome{')))), 'o nome inteiro');
    /* (06/12) o texto de cima — o dono: "Melhora o texto. Senão o funcionário não entende" — e, sem mensagem, o lugar dela não empurra
       a lista pra baixo ("o card dos produtos ta meio baixo demais") */
    assert.ok(HTML.includes('<p class="intro">Vá até a posição e confirme se há alguma caixa master para os seguintes produtos:</p>'), 'o texto de cima');
    assert.ok(HTML.includes('  #msg:empty{min-height:0}') && HTML.indexOf('  #msg:empty{min-height:0}') > HTML.indexOf('  .msg{font-size:14px;color:var(--calmo);min-height:20px}') && HTML.includes('<div id="msg" class="msg" role="status" aria-live="polite"></div>'), 'a mensagem vazia sem altura');
    assert.ok(HTML.includes('  .posicao{border:1px solid var(--linha);border-radius:12px;') && HTML.includes('  .posicao .prod+.prod{border-top:1px dashed var(--linha)}'), 'a posição é um cartão');
    assert.ok(HTML.includes('  .sim{display:grid;grid-template-columns:1fr 1fr;') && HTML.includes('  .sim label{grid-column:1 / -1;') && cel.includes('    .sim{margin-left:0}'), 'as peças por caixa: o campo numa linha, os botões embaixo'); }
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    const cel = (h) => h.slice(h.indexOf('<details class=\"atalhos-cel\"'), h.indexOf('</details>', h.indexOf('<details class=\"atalhos-cel\"')));
    assert.deepStrictEqual(A.TELAS.find((x) => x[0] === 'caixas'), ['caixas', '🗃️ Caixa master pendente', '/localizacao-caixas'], 'no "opções" do celular, como a Separar (e, 21/12, o ícone na barra larga)');
    assert.ok(cel(require('../lib/checkout/painel/localizacao').renderizar(marca)).includes('<em>Caixas</em><a href="' + marca.PREFIXO + '/localizacao-caixas">🗃️ Caixa master pendente</a><a href="' + marca.PREFIXO + '/localizacao-caixa-codigo">🔖 Caixas com código</a>'), 'no Mapeamento: (22/12) no grupo Caixas do menu');
    assert.ok(cel(HTML).includes('<span aria-current="page">🗃️ Caixa master pendente</span>'), 'na própria tela, acesa');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/localizacao-caixas'], '🗃️ Caixa master pendente', 'a sessão que caiu abre a tela de entrar'); }

  const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.textContent = ''; this.className = ''; this.value = ''; this.ouvintes = {}; this.focos = 0; }
    addEventListener(tp, f) { this.ouvintes[tp] = f; }
    focus() { this.focos++; }
  }
  function montar(rotas, historico) {
    const els = {}, pedidos = [], recargas = [], ouv = {};
    const el = (id) => els[id] || (els[id] = new El(id));
    const campo = new El('campo-sim');
    /* (09/12, v138) a 📏 da caixa: os três campos do Sim aberto — a lista desenhada de novo é um bloco novo (como no navegador) */
    let medHtml = null, medBloco = null;
    const med = () => {
      const h = el('lista').innerHTML;
      if (!h.includes('<div class="sim">')) return null;
      if (h !== medHtml) { const cs = { '.cx-l': new El('cx-l'), '.cx-a': new El('cx-a'), '.cx-p': new El('cx-p') }; medHtml = h; medBloco = { querySelector: (q) => cs[q] || null }; }
      return medBloco;
    };
    /* (06/12) o histórico de mentira: as entradas, a de agora e o voltar (depois, como no navegador) */
    const pilha = historico ? historico.slice() : [null]; let ip = pilha.length - 1, ouvPop = null;   /* (`historico`: a página recarregada) */
    const history = {
      get state() { return pilha[ip]; },
      pushState: (st) => { pilha.splice(ip + 1); pilha.push(st); ip++; },
      back: () => history.go(-1),
      go: (n) => { Promise.resolve().then(() => { ip = Math.max(0, Math.min(pilha.length - 1, ip + n)); if (ouvPop) ouvPop({ state: pilha[ip] }); }); },
    };
    const cabes = []; pedidos.cabes = cabes;
    const fetch = async (u, op) => {
      const url = String(u), caminho = url.slice(marca.PREFIXO.length);
      if (caminho.startsWith('/localizacao-caixa-cabe?')) { cabes.push(caminho); return { ok: true, status: 200, json: async () => ({ ok: true, demais: rotas.cabe || null }) }; }   /* (01/01/2027: o aviso das caixas que não caberiam — fora da conta dos pedidos) */
      const p = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(p);
      const f = rotas[caminho];
      const resp = f ? await f(p) : { _st: 404, ok: false, erro: 'sem rota ' + caminho };
      if (resp === 'sem-rede') throw new Error('Failed to fetch');
      if (resp && resp._esperar) await resp._esperar;
      const st = resp && resp._st ? resp._st : 200;
      return { ok: st >= 200 && st < 300, status: st, json: async () => resp };
    };
    const caixa = {
      document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, querySelector: (s) => (s === '.sim input' && el('lista').innerHTML.includes('<div class="sim">') ? campo : s === '.sim .med-caixa' ? med() : null) },
      fetch, location: { reload: () => recargas.push(1) }, localStorage: { removeItem() {} }, console, setTimeout: (f) => { f(); return 1; },
      Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set, Promise,
      history, window: { addEventListener: (tp, f) => { if (tp === 'popstate') ouvPop = f; } },
    };
    vm.createContext(caixa);
    for (const b of BLOCOS) vm.runInContext(b, caixa);
    const clicar = (dados) => ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
    const enter = (tag) => ouv.keydown({ key: 'Enter', target: { tagName: tag || 'INPUT', closest: (s) => (s === '.sim' ? {} : null) }, preventDefault() {} });
    return { el, campo, med, pedidos, recargas, clicar, enter, rotas, ip: () => ip, voltarCelular: () => history.back(), avancarCelular: () => history.go(1) };
  }
  const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); };
  const ITENS = () => [
    { endereco: 'A-01-01-01', sku: 'G1', qtd: 30, contado_em: '2026-12-05T10:00:01.000Z', nome: 'Lixa <80>', ean: '789', img: 'https://img/g1.jpg', id: 1, por_caixa: 10, medida: { l: 40, a: 30.5, p: 20 } },
    { endereco: 'A-01-01-01', sku: 'G1', qtd: 8, contado_em: '2026-12-05T10:00:02.000Z', nome: 'Outro G1', ean: null, img: null, id: 2, por_caixa: null, empresa: 'good', empresa_nome: 'GOOD' },
    { endereco: 'A-01-01-01', sku: 'G2', qtd: 6, contado_em: '2026-12-05T10:00:03.000Z', nome: null, ean: null, img: null, id: 3, por_caixa: null },
    { endereco: 'B-02-01-01', sku: 'G3', qtd: 4, contado_em: '2026-12-05T10:00:04.000Z', nome: 'Disco', ean: null, img: null, id: 4, por_caixa: null },
  ];
  const k = (x) => x.endereco + '|' + (x.empresa || '') + '|' + x.sku;
  let t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS(), vizinha: { id: 'good', nome: 'GOOD' } }) });
  await folga();
  /* a lista: por posição, com o "nada aqui" de cada uma; o produto com a foto, o nome (escapado), o selo da vizinha, o SKU, o
     EAN e a quantidade; o filtro de prédio com quantos */
  assert.strictEqual(t.el('fPredio').innerHTML, '<option value="">Todos os prédios (4)</option><option value="A-01">A-01 (3)</option><option value="B-02">B-02 (1)</option>');
  assert.strictEqual(t.el('conta').textContent, '4 produtos em 2 posições');
  const L = () => t.el('lista').innerHTML;
  const MED = '<div class="med-caixa" title="a medida da caixa master, em cm">📏 caixa em cm <span class="cx-tres"><input class="cx-l" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="larg." aria-label="largura (cm)"> × <input class="cx-a" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="alt." aria-label="altura (cm)"> × <input class="cx-p" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="prof." aria-label="profundidade (cm)"></span></div>';   /* (09/12, v138: a 📏 da caixa, à vista com o Sim) */
  assert.ok(L().includes('<button type="button" class="nada" data-acao="nada" data-end="A-01-01-01">Nenhum dos 3 é caixa master</button></div><div class="posicao"><div class="pos-topo"><span class="cod">📍 B-02-01-01</span></div><div class="prod">') && !L().includes('data-end="B-02-01-01"'),
    'o "Nenhum dos 3" no pé do cartão da posição; na de 1 produto não tem (é o Não dele)');
  assert.ok(L().startsWith('<div class="posicao"><div class="pos-topo"><span class="cod">📍 A-01-01-01</span><span class="nprod">3 produtos</span></div><div class="prod"><div class="foto" style="background-image:url(&quot;https://img/g1.jpg&quot;)"></div><div class="dados"><div class="nome">Lixa &lt;80&gt;</div><div class="ids">SKU G1 · EAN&nbsp;789</div></div><div class="qtd">30 un.</div><div class="acoes"><button type="button" data-acao="sim" data-k="A-01-01-01||G1">Sim</button><button type="button" data-acao="nao" data-k="A-01-01-01||G1">Não</button></div></div>'), L().slice(0, 700));
  assert.ok(L().includes('<div class="ids"><span class="selo">GOOD</span>SKU G1</div>') && L().includes('data-k="A-01-01-01|good|G1"') && L().includes('<div class="nome">G2</div>') && L().includes('<span class="cod">📍 B-02-01-01</span>'), 'a vizinha com o selo; sem nome, o SKU');
  assert.strictEqual(t.el('msg').textContent, '');
  /* o filtro de prédio */
  t.el('fPredio').value = 'B-02'; t.el('fPredio').ouvintes.change();
  assert.ok(!L().includes('A-01-01-01') && L().includes('B-02-01-01') && t.el('conta').textContent === '1 produto em 1 posição', 'só o prédio escolhido');
  t.el('fPredio').value = ''; t.el('fPredio').ouvintes.change();

  /* o Sim: abre as peças por caixa, já com a última conhecida do produto; o voltar fecha */
  t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
  assert.ok(L().includes('<div class="sim"><label>📦 <input inputmode="numeric" autocomplete="off" maxlength="4" value="10"> peças por caixa</label>' + MED + '<button type="button" class="principal" data-acao="confirmar" data-k="A-01-01-01||G1">Confirmar</button><button type="button" data-acao="fechar">voltar</button></div>') && t.campo.focos === 1, 'o campo aberto, preenchido e com o foco');
  assert.deepStrictEqual(['.cx-l', '.cx-a', '.cx-p'].map((q) => t.med().querySelector(q).value), ['40', '30,5', '20'], '(09/12) e a 📏 da caixa, a última conhecida do produto (com vírgula)');
  t.clicar({ acao: 'fechar' });
  assert.ok(!L().includes('<div class="sim">'));
  /* (06/12, o dono: "quando eu bato no voltar do Android … não tem como só voltar 1 etapa? … ou só desfazer a seleção de um botão")
     o Sim aberto é um passo: o voltar do celular fecha ele (e não sai da tela); o Sim de outro produto troca, sem passo a mais */
  await folga();
  assert.strictEqual(t.ip(), 0, 'o voltar da tela (acima) tirou o passo do Sim');
  t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
  t.clicar({ acao: 'sim', k: 'B-02-01-01||G3' });
  assert.deepStrictEqual([t.ip(), L().includes('data-acao="confirmar" data-k="B-02-01-01||G3"')], [1, true], 'um passo só, com o Sim do último');
  t.voltarCelular(); await folga();
  assert.deepStrictEqual([t.ip(), L().includes('<div class="sim">'), L().includes('B-02-01-01||G3')], [0, false, true], 'o voltar do celular fecha o Sim (o produto fica)');
  t.voltarCelular(); await folga();
  assert.strictEqual(t.ip(), 0, 'sem o Sim aberto, o voltar é o de sair da tela (nada a desfazer aqui)');
  /* (Codex #1154, 2ª) o avançar do navegador de volta pro passo do Sim (a tela não sabe de qual produto): sai dele */
  t.avancarCelular(); await folga();
  assert.deepStrictEqual([t.ip(), L().includes('<div class="sim">')], [0, false], 'o avançar pro Sim: o passo sai');
  /* o voltar da tela fecha o Sim e tira o passo junto */
  t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
  t.clicar({ acao: 'fechar' }); await folga();
  assert.deepStrictEqual([t.ip(), L().includes('<div class="sim">')], [0, false], 'o voltar da tela: o passo sai junto');
  /* o Sim aberto logo depois do voltar da tela (antes de o navegador voltar): o voltar da tela não fecha o novo */
  t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' }); await folga();
  t.clicar({ acao: 'fechar' }); t.clicar({ acao: 'sim', k: 'B-02-01-01||G3' }); await folga();
  assert.ok(L().includes('data-acao="confirmar" data-k="B-02-01-01||G3"'), 'o Sim novo continua aberto');
  t.clicar({ acao: 'fechar' }); await folga();

  t.clicar({ acao: 'sim', k: 'A-01-01-01|good|G1' });
  assert.ok(L().includes('maxlength="4" value=""> peças por caixa</label>' + MED + '<button type="button" class="principal" data-acao="confirmar" data-k="A-01-01-01|good|G1">'), 'sem a última conhecida: vazio');
  assert.deepStrictEqual(['.cx-l', '.cx-a', '.cx-p'].map((q) => t.med().querySelector(q).value), ['', '', ''], '(09/12) a 📏 também');
  /* o que a tela já sabe que não vai: diz, e não pede nada */
  for (const [v, re] of [['', /^⚠️ G1: quantas peças vêm em cada caixa master\? \(de 2 a 9999\)$/], ['1', /de 2 a 9999/], ['2,5', /de 2 a 9999/], ['10000', /de 2 a 9999/], ['3', /^⚠️ G1 em A-01-01-01: 8 peças não fecham caixas de 3 \(2 caixa\(s\) e 2 a mais\) — confira as caixas, ou reconte a posição no 📍 Mapeamento$/]]) {
    t.campo.value = v; t.clicar({ acao: 'confirmar', k: 'A-01-01-01|good|G1' }); await folga();
    assert.ok(re.test(t.el('msg').textContent) && t.el('msg').className === 'msg erro', v + ' → ' + t.el('msg').textContent);
  }
  assert.deepStrictEqual(t.pedidos.map((p) => p.caminho), ['/localizacao-caixa-pendentes'], 'nada foi pedido');
  /* (Codex #1154) a página recarregada com o Sim aberto: o passo dele sai — abrir e fechar o Sim depois não deixa passo a mais */
  { const tr = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS() }) }, [null, { sim: true }]);
    await folga();
    assert.strictEqual(tr.ip(), 0, 'recarregada: o passo do Sim sai');
    tr.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
    assert.strictEqual(tr.ip(), 1);
    tr.clicar({ acao: 'fechar' }); await folga();
    assert.strictEqual(tr.ip(), 0, 'abrir e fechar: na entrada da tela (o voltar seguinte sai)'); }
  /* o Sim confirmado (com o Enter no campo): a dona vai junto; o produto sai da lista */
  t.rotas['/localizacao-caixa-responder'] = () => ({ ok: true, item: {} });
  t.campo.value = '4';
  /* (09/12, v138) sem a 📏 da caixa (ou torta): diz, foca o campo, e não pede nada */
  t.med().querySelector('.cx-l').value = '30'; t.med().querySelector('.cx-a').value = '20';
  t.enter(); await folga();
  assert.deepStrictEqual([t.pedidos.length, t.el('msg').textContent, t.med().querySelector('.cx-p').focos], [1, '⚠️ G1: a medida da 📦 caixa master: profundidade em cm (largura × altura × profundidade, de 0,1 a 500)', 1], 'sem a 📏: não vai');
  t.med().querySelector('.cx-p').value = '10,25'; t.enter(); await folga();
  assert.deepStrictEqual([t.pedidos.length, /profundidade em cm/.test(t.el('msg').textContent)], [1, true], 'duas casas: não vale');
  t.med().querySelector('.cx-p').value = '10';
  t.enter('BUTTON'); await folga();   /* (Codex #1146: o Enter no "voltar" é o voltar, não o Confirmar — com tudo preenchido) */
  assert.strictEqual(t.pedidos.length, 1, 'o Enter fora do campo não responde');
  /* 01/01/2027 — 📦 as caixas que não caberiam: diz, e só grava no 2º toque com os MESMOS números */
  t.rotas.cabe = { vezes: 2.5, caixas: 2 };
  t.enter(); await folga();
  assert.deepStrictEqual([t.pedidos.length, t.pedidos.cabes, t.el('msg').className], [1, ['/localizacao-caixa-cabe?codigo=A-01-01-01&sku=G1&caixas=2&l=30&a=20&p=10&empresa=good'], 'msg erro'], 'avisou e não gravou');
  assert.ok(/^⚠️ G1: 2 caixas de 4 peças, com essa medida, deixariam a A-01-01-01 com 2,5 vezes o espaço.*Se são mesmo 2 caixas, toque em Confirmar de novo\.$/.test(t.el('msg').textContent), t.el('msg').textContent);
  t.campo.value = '2'; t.rotas.cabe = { vezes: 5, caixas: 4 }; t.enter(); await folga(); assert.deepStrictEqual([t.pedidos.length, t.pedidos.cabes.length], [1, 2], 'mudou o número: avisa de novo');
  t.campo.value = '4'; t.rotas.cabe = { vezes: 2.5, caixas: 2 }; t.enter(); await folga(); assert.strictEqual(t.pedidos.length, 1);
  t.enter(); await folga();
  assert.strictEqual(t.pedidos.cabes.length, 3, 'o 2º toque não pergunta de novo'); t.rotas.cabe = null;
  assert.deepStrictEqual(t.pedidos[1], { caminho: '/localizacao-caixa-responder', corpo: { codigo: 'A-01-01-01', sku: 'G1', qtd: 8, contado_em: '2026-12-05T10:00:02.000Z', master: true, por_caixa: 4, medida: { l: 30, a: 20, p: 10 }, empresa: 'good' } }, 'com a versão que a lista mostrou (e a 📏)');
  assert.ok(!L().includes('A-01-01-01|good|G1') && !L().includes('<div class="sim">') && t.el('msg').textContent === '✅ G1 em A-01-01-01: caixa master de 4 · 30 × 20 × 10 cm' && t.el('msg').className === 'msg ok', 'respondido');
  assert.strictEqual(t.el('conta').textContent, '3 produtos em 2 posições');
  assert.strictEqual(t.ip(), 0, 'respondido: o passo do Sim sai junto');
  /* o Não: um toque, sem a dona quando é daqui */
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G2' }); await folga();
  assert.deepStrictEqual(t.pedidos[2].corpo, { codigo: 'A-01-01-01', sku: 'G2', qtd: 6, contado_em: '2026-12-05T10:00:03.000Z', master: false });
  assert.ok(!L().includes('A-01-01-01||G2') && t.el('msg').textContent === '✅ G2 em A-01-01-01: não é caixa master');
  /* o erro do servidor: diz, e o produto fica; a lista que mudou: diz e recarrega */
  t.rotas['/localizacao-caixa-responder'] = () => ({ _st: 400, ok: false, erro: '30 peças não fecham caixas de 7' });
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G1' }); await folga();
  assert.ok(t.el('msg').textContent === '⚠️ G1 em A-01-01-01: 30 peças não fecham caixas de 7' && L().includes('A-01-01-01||G1') && t.pedidos.length === 4, 'fica');
  t.rotas['/localizacao-caixa-responder'] = () => ({ _st: 409, ok: false, mudou: true, erro: 'esse produto não está mais contado em A-01-01-01 — atualize a lista' });
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G1' }); await folga();
  assert.deepStrictEqual(t.pedidos.slice(-2).map((p) => p.caminho), ['/localizacao-caixa-responder', '/localizacao-caixa-pendentes'], 'a lista nova');
  t.rotas['/localizacao-caixa-responder'] = () => 'sem-rede';
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G1' }); await folga();
  assert.strictEqual(t.el('msg').textContent, '⚠️ G1 em A-01-01-01: sem resposta do servidor (a internet caiu?) — tente de novo');

  /* o toque no meio de um pedido não pede de novo (o toque duplo não responde duas vezes) */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS() }) });
  await folga();
  let solta; const esperar = new Promise((ok) => { solta = ok; });
  t.rotas['/localizacao-caixa-responder'] = () => ({ ok: true, item: {}, _esperar: esperar });
  t.clicar({ acao: 'sim', k: 'B-02-01-01||G3' }); t.campo.value = '2'; for (const q of ['.cx-l', '.cx-a', '.cx-p']) t.med().querySelector(q).value = '10';   /* (09/12: tudo preenchido — o Enter no meio só não vai porque espera) */
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G2' }); await folga();
  t.clicar({ acao: 'nao', k: 'A-01-01-01||G2' }); t.clicar({ acao: 'nao', k: 'B-02-01-01||G3' }); t.clicar({ acao: 'nada', end: 'B-02-01-01' }); t.enter(); t.clicar({ acao: 'fechar' }); t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
  t.voltarCelular(); await folga();
  assert.strictEqual(t.ip(), 1, 'com a resposta no ar, o voltar do celular não fecha o Sim: o passo volta');
  assert.ok(L().includes('<div class="sim"><label>📦 <input inputmode="numeric" autocomplete="off" maxlength="4" value=""> peças por caixa</label>' + MED + '<button type="button" class="principal" data-acao="confirmar" data-k="B-02-01-01||G3">'), 'nada muda no meio (nem o Enter no Sim aberto)');
  solta(); await folga();
  assert.deepStrictEqual(t.pedidos.map((p) => p.caminho), ['/localizacao-caixa-pendentes', '/localizacao-caixa-responder'], 'um pedido só');
  t.clicar({ acao: 'nao', k: 'B-02-01-01||G3' }); await folga();
  assert.strictEqual(t.pedidos.length, 3, 'depois da resposta, o próximo vai');

  /* sair: o logout e a tela de entrar; sem resposta, diz */
  t.rotas['/logout'] = () => ({ ok: true });
  t.clicar({ acao: 'sair' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].caminho, t.recargas.length], ['/logout', 1]);
  t.rotas['/logout'] = () => 'sem-rede';
  t.clicar({ acao: 'sair' }); await folga();
  assert.deepStrictEqual([t.recargas.length, t.el('msg').textContent], [1, '⚠️ Não saiu: sem resposta do servidor (a internet caiu?) — tente de novo']);

  /* "nada aqui é caixa master": uma vez pra cada empresa que tem produto na posição, com os produtos dela que a lista mostra
     (e a versão de cada um); todos saem */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS() }), '/localizacao-caixa-nada': () => ({ ok: true, respondidos: 1, mudaram: 0 }) });
  await folga();
  t.clicar({ acao: 'sim', k: 'A-01-01-01||G1' });
  t.clicar({ acao: 'nada', end: 'A-01-01-01' }); await folga();
  assert.deepStrictEqual(t.pedidos.slice(1), [
    { caminho: '/localizacao-caixa-nada', corpo: { codigo: 'A-01-01-01', itens: [{ sku: 'G1', qtd: 30, contado_em: '2026-12-05T10:00:01.000Z' }, { sku: 'G2', qtd: 6, contado_em: '2026-12-05T10:00:03.000Z' }] } },
    { caminho: '/localizacao-caixa-nada', corpo: { codigo: 'A-01-01-01', itens: [{ sku: 'G1', qtd: 8, contado_em: '2026-12-05T10:00:02.000Z' }], empresa: 'good' } }]);
  assert.ok(!L().includes('A-01-01-01') && L().includes('B-02-01-01') && !L().includes('<div class="sim">') && t.el('msg').textContent === '✅ A-01-01-01: nada aqui é caixa master', 'a posição sai');
  /* o que mudou depois que a lista abriu ficou sem a resposta: diz quantos e traz a lista nova */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS() }), '/localizacao-caixa-nada': (p) => (p.corpo.empresa ? { ok: true, respondidos: 1, mudaram: 0 } : { ok: true, respondidos: 1, mudaram: 1 }) });
  await folga();
  t.clicar({ acao: 'nada', end: 'A-01-01-01' }); await folga();
  assert.deepStrictEqual([t.pedidos.map((p) => p.caminho), t.el('msg').textContent, t.el('msg').className],
    [['/localizacao-caixa-pendentes', '/localizacao-caixa-nada', '/localizacao-caixa-nada', '/localizacao-caixa-pendentes'], '⚠️ A-01-01-01: 1 produto(s) mudaram depois que a lista abriu e ficaram sem a resposta — confira na lista nova', 'msg alerta']);
  /* a segunda empresa falhou: a primeira já saiu, a dela fica — e diz */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS() }), '/localizacao-caixa-nada': (p) => (p.corpo.empresa ? { _st: 500, ok: false, erro: 'o WMS da GOOD não está no ar' } : { ok: true, respondidos: 2 }) });
  await folga();
  t.clicar({ acao: 'nada', end: 'A-01-01-01' }); await folga();
  assert.ok(!L().includes('A-01-01-01||G1') && !L().includes('A-01-01-01||G2') && L().includes('A-01-01-01|good|G1') && t.el('msg').textContent === '⚠️ A-01-01-01: o WMS da GOOD não está no ar' && t.el('msg').className === 'msg erro');
  /* o último respondido: a lista diz que acabou */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS().slice(3) }), '/localizacao-caixa-responder': () => ({ ok: true, item: {} }) });
  await folga();
  t.clicar({ acao: 'nao', k: 'B-02-01-01||G3' }); await folga();
  assert.deepStrictEqual([L(), t.el('conta').textContent, t.el('fPredio').innerHTML], ['<div class="vazio">✅ Nenhum produto sem a resposta — tudo respondido.</div>', '', '<option value="">Todos os prédios (0)</option>']);

  /* a vizinha fora do ar: o aviso FICA (responder não apaga), e a lista nunca diz "tudo respondido" sem a dela (Codex #1146) */
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS().slice(3), vizinha: { id: 'good', nome: 'GOOD', erro: 'sem resposta' } }), '/localizacao-caixa-responder': () => ({ ok: true, item: {} }) });
  await folga();
  const aviso = '⚠️ a GOOD não respondeu — os produtos dela não estão na lista (atualize a página daqui a pouco)';
  assert.deepStrictEqual([t.el('aviso').hidden, t.el('aviso').textContent], [false, aviso]);
  t.clicar({ acao: 'nao', k: 'B-02-01-01||G3' }); await folga();
  assert.deepStrictEqual([t.el('aviso').hidden, t.el('aviso').textContent, L()], [false, aviso, '<div class="vazio">Nada sem a resposta na lista — mas falta a da GOOD.</div>']);
  t = montar({ '/localizacao-caixa-pendentes': () => ({ ok: true, itens: ITENS().slice(3), vizinha: { id: 'good', nome: 'GOOD' } }) });
  await folga();
  assert.deepStrictEqual([t.el('aviso').hidden, t.el('aviso').textContent], [true, ''], 'com as duas: sem aviso');
  t = montar({ '/localizacao-caixa-pendentes': () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem do galpão' }) });
  await folga();
  assert.deepStrictEqual([t.el('lista').textContent, t.el('lista').className], ['Não carregou: não consegui ler a contagem do galpão', 'msg erro']);
  t = montar({ '/localizacao-caixa-pendentes': () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }) });
  await folga();
  assert.ok(t.recargas.length === 1 && /a sessão caiu/.test(t.el('lista').textContent), 'a sessão caiu: a tela de entrar');

  _fim = true;
  console.log('ok — 📦 caixa master pendente: o contado sem a resposta (só ele, na ordem do endereço, com a última conhecida), a resposta sem recontar (Sim fechando em caixas inteiras, ou Não — só a resposta muda; recusado não grava) e o "nada aqui" da posição; a rota com as duas empresas (a dona, fora a área de defeito, os status), a página; a tela: por posição, o filtro, o Sim com as peças por caixa, o Não, o "nada aqui" de cada empresa, um pedido por vez, os erros');
})().catch((e) => { console.error(e); process.exit(1); });
