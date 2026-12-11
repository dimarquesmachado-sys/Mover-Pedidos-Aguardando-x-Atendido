'use strict';
/* 11/12 (WMS v155) — 🏷️ AS PEÇAS SEM ETIQUETA EAN. O dono: "os estoquistas tão passando produto sem etiqueta pra não atrasar a contagem.
   Tem como então criar um botão check dizendo se o produto tem ou não etiqueta EAN? Se não tiver, fica pra depois nas tarefas
   pendentes". Prova, com as peças de produção:
   A. lib/galpao-estoque: a contagem marca (`sem_ean` true — a data de quando ficou marcada não muda numa contagem de novo marcada) e
      desmarca (false); quem não pergunta (a separação, a contagem sem a resposta) deixa a de antes; o "0" leva junto; o ➡️ Mover leva a
      marca pro destino (e a do destino fica); o ↩️ Desfazer volta como estava; o ✅ Etiquetei (etiquetouEan: tira a marca — a que mudou,
      a que não está mais, a que já estava, a trava, o arquivo ilegível); a lista da tarefa (semEtiquetaEan);
   B. as rotas, nas duas empresas do galpão: a contagem leva o check (só true/false valem), a posição mostra a marca, o ✅ Etiquetei
      (o da vizinha na dona; o que mudou: 409; sem a posição: 400);
   C. a tela (sem-etiqueta-ean-galpao.js, com o que a tela declara simulado): o check (fora a área de defeito), o que a contagem leva,
      a linha no produto e o ✅ Etiquetei (a vizinha na dona, a falha dita, a tela que mudou). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-sem-ean-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
const SRC = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'sem-etiqueta-ean-galpao.js'), 'utf8');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const T = (h) => Date.parse('2026-12-11T' + h + ':00Z'), ISO = (h) => new Date(T(h)).toISOString();

(async () => {
  /* ═══ A — a contagem do galpão ═══ */
  { const E = GE.criar({ arquivo: path.join(tmp, 'a.json') });
    const it = (end, sku) => (E.doEndereco(end).itens || []).find((x) => x.sku === sku) || null;
    const marcaDe = (end, sku) => { const x = it(end, sku); return x ? x.sem_ean || null : 'sem item'; };
    const conta = (end, sku, qtd, x, h) => { const r = E.definir(Object.assign({ endereco: end, sku, qtd, quem: 'ana', master: false, agora: T(h || '10:00') }, x)); assert.ok(r.ok, JSON.stringify(r)); return r; };
    const c1 = conta('A-01-01-01', 'P1', 10, { sem_ean: true }, '10:00');
    assert.deepStrictEqual([c1.item.sem_ean, marcaDe('A-01-01-01', 'P1')], [{ em: ISO('10:00'), por: 'ana' }, { em: ISO('10:00'), por: 'ana' }], 'marcou: quando e quem');
    conta('A-01-01-01', 'P1', 12, { sem_ean: true, quem: 'bia' }, '10:05');
    assert.deepStrictEqual(marcaDe('A-01-01-01', 'P1'), { em: ISO('10:00'), por: 'ana' }, 'contada de novo, marcada: a de quando ficou sem etiqueta');
    conta('A-01-01-01', 'P1', 12, {}, '10:10');
    assert.deepStrictEqual(marcaDe('A-01-01-01', 'P1'), { em: ISO('10:00'), por: 'ana' }, 'quem não pergunta (sem a resposta): a de antes fica');
    E.separar({ endereco: 'A-01-01-01', sku: 'P1', qtd: 2, quem: 'bia', agora: T('10:12') });
    assert.deepStrictEqual([it('A-01-01-01', 'P1').qtd, marcaDe('A-01-01-01', 'P1')], [10, { em: ISO('10:00'), por: 'ana' }], 'a separação: a marca fica');
    for (const v of ['sim', 1, null]) { conta('A-01-01-01', 'P1', 10, { sem_ean: v }, '10:13'); assert.ok(marcaDe('A-01-01-01', 'P1'), 'só true/false valem: ' + v); }
    const c2 = conta('A-01-01-01', 'P1', 10, { sem_ean: false }, '10:15');
    assert.deepStrictEqual([marcaDe('A-01-01-01', 'P1'), 'sem_ean' in c2.item], [null, false], 'contada sem marcar: as peças têm etiqueta');
    /* o ↩️ Desfazer volta como estava */
    assert.ok(E.desfazer({ quem: 'ana', id: c2.lancamento.id, agora: T('10:16') }).ok);
    assert.deepStrictEqual(marcaDe('A-01-01-01', 'P1'), { em: ISO('10:00'), por: 'ana' }, 'desfez a contagem que tirou: a marca volta');
    for (const v of ['sim', 1]) { conta('A-01-01-02', 'P2', 4, { sem_ean: v }, '10:19'); assert.strictEqual(marcaDe('A-01-01-02', 'P2'), null, 'só o true marca: ' + v); }
    conta('A-01-01-02', 'P2', 0, {}, '10:19');
    const c3 = conta('A-01-01-02', 'P2', 4, { sem_ean: true }, '10:20');
    assert.ok(E.desfazer({ quem: 'ana', id: c3.lancamento.id, agora: T('10:21') }).ok);
    assert.strictEqual(marcaDe('A-01-01-02', 'P2'), 'sem item', 'desfez a contagem que marcou: nada');
    /* o "0" leva junto: contada de novo depois (sem a resposta), não volta */
    conta('A-01-01-02', 'P2', 4, { sem_ean: true }, '10:22');
    conta('A-01-01-02', 'P2', 0, {}, '10:23');
    conta('A-01-01-02', 'P2', 3, {}, '10:24');
    assert.strictEqual(marcaDe('A-01-01-02', 'P2'), null, 'o 0 tirou a marca');
    /* o ➡️ Mover: a marca vai junto pro destino; a do destino fica */
    conta('A-01-02-01', 'P3', 6, { sem_ean: true }, '10:30');
    assert.ok(E.mover({ de: 'A-01-02-01', para: 'A-01-02-02', sku: 'P3', qtd: 2, quem: 'ana', agora: T('10:31') }).ok);
    assert.deepStrictEqual([marcaDe('A-01-02-01', 'P3'), marcaDe('A-01-02-02', 'P3')], [{ em: ISO('10:30'), por: 'ana' }, { em: ISO('10:30'), por: 'ana' }], 'a parte que foi leva a marca; a que ficou também');
    conta('A-01-02-02', 'P3', 2, { sem_ean: false }, '10:32');
    assert.ok(E.mover({ de: 'A-01-02-01', para: 'A-01-02-02', sku: 'P3', qtd: 4, quem: 'ana', agora: T('10:33') }).ok);
    assert.deepStrictEqual([marcaDe('A-01-02-01', 'P3'), marcaDe('A-01-02-02', 'P3')], ['sem item', { em: ISO('10:30'), por: 'ana' }], 'as sem etiqueta chegaram onde não tinha marca: marca');
    conta('A-01-01-01', 'P4', 5, { sem_ean: true }, '10:34'); conta('A-01-01-02', 'P4', 1, { sem_ean: false }, '10:35');
    assert.ok(E.mover({ de: 'A-01-01-02', para: 'A-01-01-01', sku: 'P4', qtd: 1, quem: 'ana', agora: T('10:36') }).ok);
    assert.deepStrictEqual(marcaDe('A-01-01-01', 'P4'), { em: ISO('10:34'), por: 'ana' }, 'a do destino fica');
    /* a lista da tarefa */
    assert.deepStrictEqual(E.semEtiquetaEan(), { ok: true, itens: [
      { endereco: 'A-01-01-01', sku: 'P1', qtd: 10, nome: null, desde: ISO('10:00'), por: 'ana' },
      { endereco: 'A-01-01-01', sku: 'P4', qtd: 6, nome: null, desde: ISO('10:34'), por: 'ana' },
      { endereco: 'A-01-02-02', sku: 'P3', qtd: 6, nome: null, desde: ISO('10:30'), por: 'ana' }] }, 'na ordem do endereço');
    /* ✅ Etiquetei */
    const ok = (o) => E.etiquetouEan(Object.assign({ endereco: 'A-01-01-01', sku: 'P1' }, o));
    assert.deepStrictEqual([ok({ endereco: '' }).erro, ok({ sku: '' }).ok, ok({ endereco: 'A-09-09-09' }).mudou, ok({ desde: ISO('09:00') }).mudou], ['falta a posição', false, true, true], 'sem a posição, sem o SKU, a posição sem ele, a marca que mudou');
    const r1 = ok({ desde: ISO('10:00') });
    assert.deepStrictEqual([r1.ok, 'sem_ean' in r1.item, r1.item.qtd, r1.item.contado_em, marcaDe('A-01-01-01', 'P1')], [true, false, 10, it('A-01-01-01', 'P1').contado_em, null], 'tirou a marca, sem recontar');
    assert.deepStrictEqual([ok({}).ja_estava, ok({ desde: ISO('10:00') }).ok], [true, true], 'já estava: ok');
    assert.ok(E.travar('P4'));
    assert.deepStrictEqual([ok({ sku: 'P4' }).travado, marcaDe('A-01-01-01', 'P4') !== null], [true, true], 'a aprovação lançando: espera');
    E.soltar('P4');
    assert.deepStrictEqual([ok({ sku: 'P4' }).ok, E.semEtiquetaEan().itens.map((x) => x.endereco + ' ' + x.sku)], [true, ['A-01-02-02 P3']], 'sem a data da tela: tira; a lista sem ela');
    /* (Codex #1235) a contagem nova depois que a tela abriu (15 sem etiqueta onde ela viu 10): o ✅ Etiquetei da tela velha não vale */
    conta('A-02-01-01', 'P6', 10, { sem_ean: true }, '11:00');
    const viu = it('A-02-01-01', 'P6').contado_em;
    conta('A-02-01-01', 'P6', 15, { sem_ean: true, quem: 'bia' }, '11:05');
    const r6 = E.etiquetouEan({ endereco: 'A-02-01-01', sku: 'P6', desde: ISO('11:00'), contado_em: viu });
    assert.deepStrictEqual([r6.ok, r6.mudou, /depois que a tela abriu \(agora 15\)/.test(r6.erro), marcaDe('A-02-01-01', 'P6') !== null], [false, true, true, true], 'a marca fica: ' + r6.erro);
    assert.ok(E.etiquetouEan({ endereco: 'A-02-01-01', sku: 'P6', desde: ISO('11:00'), contado_em: it('A-02-01-01', 'P6').contado_em }).ok, 'a tela de agora: vale');
    /* (Codex #1235) o ✅ Etiquetei depois de uma recontagem marcada: desfazer a recontagem volta a quantidade, NÃO a marca (as peças
       continuam etiquetadas) */
    conta('A-02-01-02', 'P7', 4, { sem_ean: true }, '11:10');
    const c7 = conta('A-02-01-02', 'P7', 5, { sem_ean: true }, '11:11');
    assert.ok(E.etiquetouEan({ endereco: 'A-02-01-02', sku: 'P7' }).ok);
    assert.ok(E.desfazer({ quem: 'ana', id: c7.lancamento.id, agora: T('11:12') }).ok);
    assert.deepStrictEqual([it('A-02-01-02', 'P7').qtd, marcaDe('A-02-01-02', 'P7')], [4, null], 'desfez: a quantidade de antes, sem a marca');
    /* … só NESTA posição: desfazer um ➡️ Mover volta a outra posição com a marca dela */
    conta('A-02-02-01', 'P8', 6, { sem_ean: true }, '11:20'); conta('A-02-02-02', 'P8', 2, { sem_ean: true }, '11:21');
    const mv = E.mover({ de: 'A-02-02-01', para: 'A-02-02-02', sku: 'P8', qtd: 1, quem: 'ana', agora: T('11:22') });
    assert.ok(mv.ok && E.etiquetouEan({ endereco: 'A-02-02-01', sku: 'P8' }).ok);
    assert.ok(E.desfazer({ quem: 'ana', id: mv.lancamento.id, agora: T('11:23') }).ok);
    assert.deepStrictEqual([it('A-02-02-01', 'P8').qtd, marcaDe('A-02-02-01', 'P8'), it('A-02-02-02', 'P8').qtd, marcaDe('A-02-02-02', 'P8')], [6, null, 2, { em: ISO('11:21'), por: 'ana' }], 'a etiquetada sem a marca; a outra posição com a dela');
    const bom = fs.readFileSync(path.join(tmp, 'a.json'), 'utf8'); fs.writeFileSync(path.join(tmp, 'a.json'), '{ quebrado');
    assert.deepStrictEqual([E.semEtiquetaEan().ok, ok({ sku: 'P3', endereco: 'A-01-02-02' }).ok, fs.readFileSync(path.join(tmp, 'a.json'), 'utf8')], [false, false, '{ quebrado'], 'ilegível: erro, e não apaga');
    fs.writeFileSync(path.join(tmp, 'a.json'), bom); }

  /* ═══ B — as rotas, nas duas empresas ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = T('11:00');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    const h = R.criar({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id.toUpperCase(), PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async (sku, loc) => ({ ok: true, sku, localizacao: loc }),
      blingGet: async () => ({ ok: false, status: 404 }), blingEsperaMs: 50, refEsperaMs: 50,
      agora: () => (relogio += 1000), empresaId: id, empresaNome: id.toUpperCase(), vizinha: () => V.de(id),
      ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), souAdmin: () => false,
    });
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      await h({ headers: { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return res;
    };
    return { h, pedir, est: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }) };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const marcaNa = (emp, end, sku) => { const x = (emp.est.doEndereco(end).itens || []).find((i) => i.sku === sku); return x ? x.sem_ean || null : 'sem item'; };
  let r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'G1', qtd: 4, master: false, sem_ean: true });
  assert.deepStrictEqual([r.st, (r.corpo.item.sem_ean || {}).por, marcaNa(gira, 'A-01-01-01', 'G1') !== null], [200, 'lucas', true], 'a contagem marcou');
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'G1', qtd: 4, master: false, sem_ean: 'false' });
  assert.ok(marcaNa(gira, 'A-01-01-01', 'G1') !== null, 'só o false tira (texto não vale)');
  r = await gira.pedir('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual(r.corpo.itens.map((x) => [x.sku, !!x.sem_ean]), [['G1', true]], 'a posição mostra a marca');
  /* a da vizinha: a contagem e o ✅ Etiquetei vão pra dona */
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-02', sku: 'D1', qtd: 2, master: false, sem_ean: true, empresa: 'good' });
  assert.deepStrictEqual([r.st, marcaNa(good, 'A-01-01-02', 'D1') !== null, marcaNa(gira, 'A-01-01-02', 'D1')], [200, true, 'sem item'], 'a da GOOD, na GOOD');
  const desde = good.est.doEndereco('A-01-01-02').itens[0].sem_ean.em;
  r = await gira.pedir('POST', '/localizacao-ean-ok', { codigo: 'A-01-01-02', sku: 'D1', desde: '2026-01-01T00:00:00.000Z', empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.mudou, marcaNa(good, 'A-01-01-02', 'D1') !== null], [409, true, true], 'a marca que mudou: 409, e fica');
  r = await gira.pedir('POST', '/localizacao-ean-ok', { codigo: 'A-01-01-02', sku: 'D1', desde, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.ok, marcaNa(good, 'A-01-01-02', 'D1')], [200, true, null], '✅ Etiquetei na dona');
  { const x = gira.est.doEndereco('A-01-01-01').itens[0];
    r = await gira.pedir('POST', '/localizacao-ean-ok', { codigo: 'A-01-01-01', sku: 'G1', contado_em: '2026-01-01T00:00:00.000Z' });
    assert.deepStrictEqual([r.st, r.corpo.mudou, marcaNa(gira, 'A-01-01-01', 'G1') !== null], [409, true, true], 'o item mexido depois que a tela abriu: 409');
    r = await gira.pedir('POST', '/localizacao-ean-ok', { codigo: 'A-01-01-01', sku: 'G1', contado_em: x.contado_em, desde: x.sem_ean.em });
    assert.deepStrictEqual([r.st, marcaNa(gira, 'A-01-01-01', 'G1')], [200, null], 'o que a tela viu: vale');
    gira.est.definir({ endereco: 'A-01-01-01', sku: 'G1', qtd: 4, master: false, sem_ean: true, quem: 'lucas' }); }
  r = await gira.pedir('POST', '/localizacao-ean-ok', { codigo: 'a-01-01-01', sku: 'G1' });
  assert.deepStrictEqual([r.st, marcaNa(gira, 'A-01-01-01', 'G1')], [200, null], 'a daqui (a etiqueta da posição em minúscula vale)');
  for (const [corpo, st] of [[{ codigo: 'A-09-09-09', sku: 'G1' }, 400], [{ codigo: '', sku: 'G1' }, 400], [{ codigo: 'A-01-01-01', sku: '' }, 400], [{ codigo: 'A-01-02-01', sku: 'G1' }, 409]]) {
    r = await gira.pedir('POST', '/localizacao-ean-ok', corpo);
    assert.deepStrictEqual([r.st, r.corpo.ok], [st, false], JSON.stringify(corpo));
  }
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'G1', qtd: 4, master: false, sem_ean: true });
  r = await gira.pedir('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'G1', qtd: 4, master: false, sem_ean: false });
  assert.deepStrictEqual([r.st, marcaNa(gira, 'A-01-01-01', 'G1')], [200, null], 'contada de novo sem marcar: sai');

  /* ═══ C — a tela ═══ */
  const montar = (o) => {
    const obs = { api: [], recarregou: [], msgs: [] };
    const ctx = { console, Object, Array, String, Number, Promise, atual: o.atual, vezTela: 1, document: undefined,
      esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      quando: (iso) => 'Q(' + iso + ')', msg: (id, t, tipo) => obs.msgs.push([id, t, tipo]),
      api: async (u, b) => { obs.api.push([u, b]); const r2 = o.api ? o.api(u, b) : { ok: true }; if (r2 instanceof Error) throw r2; return r2; },
      recarregar: async (t, vez, cod) => { obs.recarregou.push([t, vez, cod]); }, umEnvio: async (fn) => fn() };
    vm.createContext(ctx); vm.runInContext(SRC, ctx);
    return { S: ctx.SemEan, ctx, obs };
  };
  { const t = montar({});
    const CK = '<div class="master-marca sem-ean" title="as peças deste produto, aqui, estão SEM a etiqueta do código de barras (EAN) — fica uma tarefa pra etiquetar depois"><label><input type="checkbox" ';
    assert.deepStrictEqual([t.S.check('fSemEan'), t.S.check(null), t.S.check('fSemEan', true), t.S.check(null, true)],
      [CK + 'id="fSemEan"> 🏷️ Sem etiqueta EAN</label></div>', CK + 'class="qsemean"> 🏷️ Sem etiqueta EAN</label></div>', '', ''], 'o check (desmarcado); na área de defeito, não');
    assert.deepStrictEqual([JSON.stringify(t.S.doCampo({ checked: true })), JSON.stringify(t.S.doCampo({ checked: false })), Object.keys(t.S.doCampo(null)), Object.keys(t.S.doCampo({}))], ['{"sem_ean":true}', '{"sem_ean":false}', [], []], 'o que a contagem leva (sem o check: nada — a marca de antes fica)');
    const X = { sku: 'G1', qtd: 4, sem_ean: { em: '2026-12-11T10:00:00.000Z', por: 'Lu<b>' } };
    assert.strictEqual(t.S.linha(X, 0, false), '<div class="ean-aviso" role="status"><span>🏷️ <b>Sem etiqueta EAN</b> desde Q(2026-12-11T10:00:00.000Z) (Lu&lt;b&gt;)</span><button type="button" data-acao="ean-ok">✅ Etiquetei</button></div>');
    assert.deepStrictEqual([t.S.linha(X, 0, true), t.S.linha(Object.assign({}, X, { sem_ean: null }), 0), t.S.linha(Object.assign({}, X, { qtd: 0 }), 0), t.S.linha(null, 0)], ['', '', '', ''], 'na área de defeito, sem a marca, zerado: nada'); }
  { const X = { sku: 'G1', qtd: 4, contado_em: 'C1', sem_ean: { em: 'E1', por: 'ana' } }, Y = { sku: 'D1', qtd: 2, sem_ean: { em: 'E2' }, empresa: 'good' };
    let resp = { ok: true };
    const t = montar({ atual: { endereco: { codigo: 'A-01-01-01' }, itens: [X, Y, { sku: 'Z', qtd: 1 }] }, api: () => resp });
    await t.S.acao('ean-ok', 0);
    await t.S.acao('ean-ok', 1);
    await t.S.acao('ean-ok', 2); await t.S.acao('outra', 0);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(t.obs.api)), [['/localizacao-ean-ok', { codigo: 'A-01-01-01', sku: 'G1', desde: 'E1', contado_em: 'C1' }], ['/localizacao-ean-ok', { codigo: 'A-01-01-01', sku: 'D1', desde: 'E2', contado_em: null, empresa: 'good' }]], 'a daqui e a da vizinha (na dona) — com a marca e o item que a tela viu; sem a marca, nada');
    assert.deepStrictEqual(t.obs.recarregou[0], ['✅ G1 em A-01-01-01: etiqueta EAN feita — a tarefa saiu', 1, 'A-01-01-01']);
    resp = { ok: true, ja_estava: true }; await t.S.acao('ean-ok', 0);
    assert.strictEqual(t.obs.recarregou[2][0], '✅ G1 em A-01-01-01: a etiqueta EAN já estava marcada como feita');
    resp = Object.assign(new Error('esse produto foi marcado sem etiqueta de novo'), { resposta: { ok: false, mudou: true } }); await t.S.acao('ean-ok', 0);
    assert.deepStrictEqual([t.obs.recarregou.length, t.obs.recarregou[3], t.obs.msgs.pop()], [4, ['', 1, 'A-01-01-01'], ['msgAdd', '⚠️ G1: esse produto foi marcado sem etiqueta de novo', 'erro']], '(Codex #1235) mudou: a posição de novo, e o aviso');
    resp = Object.assign(new Error('a contagem não pôde ser lida'), { resposta: { ok: false } }); await t.S.acao('ean-ok', 0);
    assert.deepStrictEqual([t.obs.recarregou.length, t.obs.msgs.pop()], [4, ['msgAdd', '⚠️ G1: a contagem não pôde ser lida', 'erro']], 'outra falha: dita, nada recarrega');
    t.ctx.api = async () => { t.ctx.vezTela = 2; throw new Error('sem resposta do servidor'); };
    await t.S.acao('ean-ok', 0);
    assert.deepStrictEqual(t.obs.msgs.pop(), ['msgIr', '⚠️ a etiqueta EAN de G1 em A-01-01-01 NÃO foi marcada como feita: sem resposta do servidor', 'erro'], 'a tela mudou na espera: o aviso vai pro alto'); }
  { const html = require('../lib/checkout/painel/localizacao').renderizar(marca);
    assert.ok(html.includes('raiz.SemEan = api0') && html.includes('+ Etiquetar.linha(x, i, atual.defeito) + SemEan.linha(x, i, atual.defeito) +') && html.includes("else if (a.indexOf('ean-') === 0) SemEan.acao(a, i);") &&
      html.includes("SemEan.check('fSemEan', atual && atual.defeito)") && html.includes('SemEan.check(null, atual.defeito)'), 'o módulo, o check nos dois quadros, a linha e o clique'); }
  _fim = true;
  console.log('ok — 🏷️ sem etiqueta EAN (v155): a contagem marca e desmarca (quem não pergunta deixa; o 0 leva; o Mover leva; o Desfazer volta); ✅ Etiquetei (a que mudou, a vizinha na dona); a lista da tarefa; a tela: o check (fora a área de defeito), a linha e o Etiquetei');
})().catch((e) => { console.error(e); process.exit(1); });
