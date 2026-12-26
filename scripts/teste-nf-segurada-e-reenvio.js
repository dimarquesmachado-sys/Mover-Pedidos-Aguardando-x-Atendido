'use strict';
/* 26/12/2026 — auditoria do Codex A068 a A071, com o fluxo de NF, o classificador e a peça de API do ML de produção (só a rede trocada):
   A068: o que o ML confirmou (Full, prazo de disponibilidade) continua segurado depois de reiniciar com o ML fora;
   A069: resposta vazia do ML não solta nota segurada; A070: à mão, só pendente ou rejeitada; A071: uma transmissão por nota de cada vez. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const diz = console.log; const logs = []; console.log = console.warn = console.error = (...a) => logs.push(a.join(' '));
process.env.T_CD = '0';
process.on('beforeExit', () => { process.stderr.write('FALHOU: o teste parou no meio (uma chamada ficou esperando a outra)\n'); process.exit(1); });
let ml;   /* o que o ML responde no envio: [status HTTP, corpo] | 'fora' */
let consultas = 0;
require.cache[require.resolve('node-fetch')] = { id: 'nf', filename: 'nf', loaded: true, exports: async (u) => {
  if (/\/shipments\//.test(String(u))) { consultas++; if (ml === 'fora') throw new Error('ECONNRESET'); return { ok: ml[0] === 200, status: ml[0], headers: { get: () => null }, json: async () => { if (ml[1] === 'html') throw new Error('não é JSON'); return ml[1]; }, text: async () => JSON.stringify(ml[1]) }; }
  if (ml === 'fora') throw new Error('ECONNRESET');
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 1, shipping: { id: 77 } }), text: async () => '{}' };
} };
const { criarFluxoNF } = require('../lib/fiscal/nf-fluxos'), { criarClassificadorFullML } = require('../lib/fiscal/classificar-full-ml');
const LOJA = 203146903, VENDA = '2000018992779962';
const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nfs-'));
const nota = (id, x) => Object.assign({ id, numero: '00' + id, serie: 1, situacao: 1, numeroPedidoLoja: VENDA, loja: { id: LOJA }, contato: { id: 9, numeroDocumento: '', endereco: { endereco: 'Rua X' } } }, x);
/* um fluxo novo = o servidor subindo */
function subir(dir, notas, op) {
  const o = op || {}, enviadas = [];
  const f = criarFluxoNF({ envCooldown: o.cd || 'T_CD', dirConserto: dir, nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' }, lojasML: [LOJA],
    ehVendaFullML: o.semML ? undefined : criarClassificadorFullML({ mlTokenManager: { garantirTokenML: async () => 'tk' } }),
    nfBlingApi: { sleepNF: async () => {}, getNFsParaCorrigir: async () => notas.map((n) => ({ id: n.id, dataEmissao: new Date(Date.now() - 20 * 60000).toISOString() })),
      getNFDetalhe: async (t, id) => { const n = notas.find((x) => String(x.id) === String(id)); return n ? JSON.parse(JSON.stringify(n)) : null; }, salvarNF: async () => { enviadas.push('salvar'); },
      enviarNF: async (t, id) => { enviadas.push(String(id)); if (o.enviar) await o.enviar(); }, getContato: async () => null, atualizarIEContato: async () => {}, getCidadePorCEP: async () => null, getIEPorCNPJ: async () => null } });
  return { f, enviadas };
}
const FULL = [200, { status: 'ready_to_ship', logistic: { type: 'fulfillment' } }], FAB = [200, { status: 'pending', substatus: 'manufacturing', logistic: { type: 'drop_off' } }];
const LIVRE = [200, { status: 'ready_to_ship', substatus: 'invoice_pending', logistic: { type: 'drop_off' } }];
const reg = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, '_nf_seguradas.json'), 'utf8')); } catch (e) { return null; } };

(async () => {
  for (const [qual, confirma, re] of [['Full', FULL, /venda FULL/], ['prazo de disponibilidade', FAB, /prazo de disponibilidade/]]) {
    // ── A068 ──
    const d = pasta(); ml = confirma;
    let s = subir(d, [nota(1)]); await s.f.corrigirNFsPendentes();
    assert.ok(!s.enviadas.length && reg(d)[1].pedido_ml === VENDA, qual + ': confirmada vai pro disco');
    ml = 'fora'; s = subir(d, [nota(1)]); await s.f.corrigirNFsPendentes();
    const r = await s.f.retryNFManual('1');
    assert.deepStrictEqual(s.enviadas, [], qual + ': reiniciou com o ML fora — continua segurada');
    assert.ok(r.ok === false && re.test(r.erro) && re.test(s.f.getEstadoRetrySEFAZ().full_seguradas[0].motivo), qual + ': e diz por quê: ' + r.erro);
    // ── A069: resposta que não prova nada, na mesma subida e em outra ──
    for (const vazio of [[200, {}], [200, null], [200, 'html'], [200, { status: '' }], [500, {}], [404, {}], [200, { substatus: 'invoice_pending' }]]) {
      ml = vazio; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, [], qual + ': ' + JSON.stringify(vazio) + ' não solta');
    }
    ml = LIVRE; await s.f.corrigirNFsPendentes();
    assert.deepStrictEqual([s.enviadas, reg(d)], [['1'], {}], qual + ': o ML respondeu que mudou — segue, e sai do registro');
    // a nota passou a ser de outra venda: o confirmado era da outra
    ml = confirma; const d2 = pasta(); s = subir(d2, [nota(1)]); await s.f.corrigirNFsPendentes();
    ml = 'fora'; s = subir(d2, [nota(1, { numeroPedidoLoja: '2000018992770000' })]); await s.f.corrigirNFsPendentes();
    assert.deepStrictEqual([s.enviadas, reg(d2)], [['1'], {}], qual + ': outra venda não herda');
  }
  { const d = pasta(); ml = FAB; let s = subir(d, [nota(1)]); await s.f.corrigirNFsPendentes();
    for (const st of ['pending', 'handling']) { ml = [200, { status: st, logistic: { type: 'drop_off' } }]; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, [], st + ' sem dizer por quê não prova que liberou'); }
    ml = [200, { status: 'handling', substatus: 'ready_to_pack', logistic: { type: 'drop_off' } }]; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1']); }
  /* Codex #1963: os dois motivos são independentes — cada um só cai com a prova dele, em qualquer ordem, com reinício entre as respostas */
  const SO = (status, substatus, type) => [200, Object.assign({ status, substatus }, type ? { logistic: { type } } : {})];
  for (const [nome, passos, manda] of [
    ['Full, depois fabricação sem o tipo, depois pronta sem o tipo', [FULL, SO('pending', 'manufacturing'), SO('ready_to_ship', 'invoice_pending')], 0],
    ['idem, e aí o ML diz que não é Full', [FULL, SO('pending', 'manufacturing'), SO('ready_to_ship', 'invoice_pending'), LIVRE], 1],
    ['Full em fabricação, depois não é Full mas parada sem dizer por quê', [SO('pending', 'manufacturing', 'fulfillment'), SO('pending', null, 'drop_off')], 0],
    ['idem, e aí libera', [SO('pending', 'manufacturing', 'fulfillment'), SO('pending', null, 'drop_off'), SO('ready_to_ship', 'invoice_pending')], 1],
    ['prazo, depois vira Full, depois só diz que liberou', [FAB, FULL, SO('ready_to_ship', 'x')], 0]]) for (const reinicia of [false, true]) {
    const d = pasta(); let s = subir(d, [nota(1)]), total = 0;
    for (const p of passos) { ml = p; if (reinicia) { total += s.enviadas.length; s = subir(d, [nota(1)]); } await s.f.corrigirNFsPendentes(); }
    assert.strictEqual(total + s.enviadas.length, manda, nome + (reinicia ? ' (reiniciando)' : ''));
  }
  /* a nota que perde o pedido e depois o recupera não perde o que já se sabia dela */
  { const d = pasta(), n = nota(1), s = subir(d, [n]); ml = FULL; await s.f.corrigirNFsPendentes(); n.numeroPedidoLoja = ''; await s.f.corrigirNFsPendentes(); n.numeroPedidoLoja = VENDA; ml = 'fora'; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, []); }
  /* o registro ficou ilegível com um motivo na memória: o outro pode estar lá */
  { const d = pasta(), s = subir(d, [nota(1)]); fs.writeFileSync(path.join(d, '_nf_seguradas.json'), '['); ml = SO('pending', 'manufacturing'); await s.f.corrigirNFsPendentes(); ml = SO('ready_to_ship', 'invoice_pending'); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, []); ml = LIVRE; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1']); }
  /* a 1ª vez sem resposta continua seguindo, como sempre */
  ml = 'fora'; { const d = pasta(), s = subir(d, [nota(1)]); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual([s.enviadas, reg(d)], [['1'], null]); }
  /* registro que não se lê: com o ML respondendo, vale o ML; sem ele, espera — e não grava por cima */
  { const d = pasta(), arq = path.join(d, '_nf_seguradas.json'); fs.writeFileSync(arq, '{quebrado');
    ml = 'fora'; const s = subir(d, [nota(1)]); await s.f.corrigirNFsPendentes(); await s.f.corrigirNFsPendentes(); const r = await s.f.retryNFManual(1);
    assert.ok(!s.enviadas.length && /não sei se é venda FULL/.test(r.erro) && !/exclua/.test(r.erro), r.erro);
    /* Codex #1963: negar só um dos dois motivos não basta */
    for (const meia of [[200, { status: 'pending', substatus: null, logistic: { type: 'drop_off' } }], [200, { status: 'ready_to_ship', substatus: 'invoice_pending' }], [200, {}]]) {
      ml = meia; await s.f.corrigirNFsPendentes(); await s.f.retryNFManual(1); assert.deepStrictEqual(s.enviadas, [], 'registro ilegível e ' + JSON.stringify(meia[1]) + ': espera');
    }
    ml = 'fora'; fs.rmSync(arq); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1'], 'o registro voltou (sem nada desta nota): 1ª vez, segue');
    fs.writeFileSync(arq, '{quebrado'); ml = LIVRE; const s2 = subir(d, [nota(1)]); await s2.f.corrigirNFsPendentes(); assert.deepStrictEqual(s2.enviadas, ['1']);
    ml = FULL; const s3 = subir(d, [nota(1)]); await s3.f.corrigirNFsPendentes(); assert.deepStrictEqual([s3.enviadas, fs.readFileSync(arq, 'utf8')], [[], '{quebrado']); }
  /* empresa que só tem o "é Full?" (sem o envio inteiro): o "não" basta */
  { const d = pasta(); fs.writeFileSync(path.join(d, '_nf_seguradas.json'), '['); const env = [], so = (resp) => criarFluxoNF({ envCooldown: 'T_CD', dirConserto: d, nfTokenManager: { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' }, lojasML: [LOJA], ehVendaFullML: async () => resp,
      nfBlingApi: { sleepNF: async () => {}, getNFsParaCorrigir: async () => [], getNFDetalhe: async () => nota(1), enviarNF: async () => { env.push(1); } } });
    assert.strictEqual((await so(null).retryNFManual(1)).ok, false); assert.strictEqual((await so(false).retryNFManual(1)).ok, true); assert.strictEqual(env.length, 1); }
  /* loja que não é do ML nem pergunta, com registro ruim ou não */
  { const d = pasta(); fs.writeFileSync(path.join(d, '_nf_seguradas.json'), '['); ml = 'fora'; const s = subir(d, [nota(1, { loja: { id: 5 } })]); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1']); }
  /* empresa sem a pasta: como antes, na memória */
  { ml = FULL; const s = subir(undefined, [nota(1)]); await s.f.corrigirNFsPendentes(); ml = 'fora'; await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, []); }
  /* a que tem mais de 180 dias sai quando outra é guardada */
  { const { criarNotasSeguradas } = require('../lib/fiscal/nf-seguradas'), d = pasta(), N = criarNotasSeguradas(() => d);
    N.guardar(1, { motivos: ['full'], pedido_ml: 'a', em: new Date(Date.now() - 181 * 86400000).toISOString() }); N.guardar(2, { motivos: ['full'], pedido_ml: 'b', em: new Date().toISOString() }); assert.deepStrictEqual(Object.keys(reg(d)), ['2']); }

  // ── A070 ──
  const S2 = (sit) => nota(1, { serie: 2, situacao: sit });
  for (const sit of [10, 3, 8, 11, null, undefined, '', 'x', {}, '5', 6, 7, '10', { valor: 5 }, 0]) {
    const s = subir(pasta(), [S2(sit)]), r = await s.f.retryNFManual('1');
    assert.ok(r.ok === false && r.erro && !s.enviadas.length, 'situação ' + JSON.stringify(sit) + ' não vai pra SEFAZ: ' + JSON.stringify(r));
  }
  for (const sit of [1, 4, '1', '4', { valor: 4 }]) { const s = subir(pasta(), [S2(sit)]), r = await s.f.retryNFManual('1'); assert.deepStrictEqual([r.ok, s.enviadas], [true, ['1']], 'situação ' + JSON.stringify(sit)); }

  // ── A071 ──
  process.env.T_CD30 = '30';
  for (const errou of [false, true]) {   /* à mão (id em texto) e o robô logo depois (id em número) */
    const s = subir(pasta(), [S2(1)], { cd: 'T_CD30', enviar: async () => { if (errou) throw Object.assign(new Error('sem resposta'), { incerto: true }); } });
    await s.f.retryNFManual('1'); await s.f.corrigirNFsPendentes();
    assert.deepStrictEqual([s.enviadas, s.f.getEstadoRetrySEFAZ().lista.length], [['1'], 1], 'uma nota, uma transmissão, uma linha no estado');
    await s.f.retryNFManual('1'); assert.strictEqual(s.enviadas.length, 2, 'à mão de novo, depois de terminada, pode');
  }
  { const s = subir(pasta(), [S2(1)]); await s.f.retryNFManual('1'); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1'], 'mesmo sem descanso, a tentativa à mão conta na espera do robô'); }
  { const n = S2(4); n.contato.endereco.endereco = ''; const s = subir(pasta(), [n], { cd: 'T_CD30' }); await s.f.retryNFManual('1'); await s.f.corrigirNFsPendentes(); assert.deepStrictEqual(s.enviadas, ['1'], 'nem pelo caminho da correção'); }
  { let soltar; const trava = new Promise((r) => { soltar = r; }), s = subir(pasta(), [S2(1)], { enviar: () => trava });
    const a = s.f.retryNFManual('1'), b = await s.f.retryNFManual(1); await s.f.corrigirNFsPendentes();
    assert.ok(b.ok === false && b.em_andamento && s.enviadas.length === 1, 'duas à mão ao mesmo tempo, e o robô no meio: uma só'); soltar(); assert.strictEqual((await a).ok, true); }
  { let soltar; const trava = new Promise((r) => { soltar = r; }), s = subir(pasta(), [S2(1)], { enviar: () => trava });
    const robo = s.f.corrigirNFsPendentes(); while (!s.enviadas.length) await new Promise((r) => setImmediate(r));
    assert.ok((await s.f.retryNFManual('1')).em_andamento && s.enviadas.length === 1, 'o robô mandando: à mão espera'); soltar(); await robo; assert.strictEqual((await s.f.retryNFManual('1')).ok, true, 'e depois libera'); }
  { const s = subir(pasta(), [S2(1)], { enviar: async () => { throw new Error('caiu'); } }); await assert.rejects(s.f.retryNFManual('1'), /caiu/); await assert.rejects(s.f.retryNFManual('1'), /caiu/, 'erro não deixa a nota presa'); }
  diz('ok — nota segurada continua segurada depois de reiniciar e com resposta vazia do ML; à mão só pendente ou rejeitada, e uma transmissão por nota de cada vez');
  process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && e.stack) + '\n' + logs.slice(-6).join('\n') + '\n'); process.exit(1); });
