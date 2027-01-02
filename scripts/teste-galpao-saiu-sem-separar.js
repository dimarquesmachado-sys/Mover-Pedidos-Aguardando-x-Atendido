'use strict';
/* scripts/teste-galpao-saiu-sem-separar.js — O PEDIDO QUE FOI EMBORA SEM O BIPE DA SEPARAÇÃO (02/01/2027). O dono: "se vai ser abatido certinho … sem contar dobrado". Quem baixa a contagem
   é o bipe da posição; o pedido que o admin libera é finalizado sem ele, e a prateleira do WMS ficava com a mercadoria que já foi. Agora o produto entra na 🔢 fila de contar.
   As peças de produção: a finalização (rotas-conferido), a separação com a trava, a anotação e a fila. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
let fim = false; process.on('exit', (c) => { if (!fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saiu-')); process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');
const RS = require('../lib/checkout/rotas-galpao-separacao'), RC = require('../lib/checkout/rotas-conferido'), GE = require('../lib/galpao-estoque'), GS = require('../lib/galpao-separacao'), T = require('../lib/galpao-trocados'), C = require('../lib/galpao-ciclica'), VOL = require('../lib/produto-volumes');
const ok = (r, m) => { assert.ok(r && r.ok, (m || '') + JSON.stringify(r).slice(0, 300)); return r; };
(async () => {
  let t = Date.parse('2027-01-02T12:00:00Z'), n = 0; const agora = () => (t += 1000), CONF = path.join(dir, 'conf.json'), avisos = []; const cw = console.warn; console.warn = (...x) => avisos.push(x.join(' '));
  const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), sep = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: est, ehDefeito: () => false });
  for (const [pos, sku, q] of [['A-01-01-01', 'X', 20], ['A-01-01-02', 'Y', 20], ['A-01-02-01', 'PECA', 50]]) ok(est.definir({ endereco: pos, sku, qtd: q, quem: 'ana', agora: agora(), master: false }));
  const snap = (id, itens, o) => { fs.mkdirSync(path.join(dir, String(id)), { recursive: true }); fs.writeFileSync(path.join(dir, String(id), 'pedido.json'), JSON.stringify(Object.assign({ id, numero: 'N' + id, nf: { id: 1, numero: '5' }, visto_em: new Date(t + 3600000).toISOString(), itens: itens.map(([sku, qtd, c]) => (c ? { tipo: 'kit', sku, qtd, componentes: c.map(([k, q]) => ({ sku: k, qtd: q })) } : { sku, qtd })) }, o))); };
  const rs = RS.criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'chefe' }), CACHE_DIR: dir, empresaId: 'x', montarSeparacaoPorPedido: () => ({ pedidos: [] }), depoisDaSeparacao: async () => ({}), contarNaPosicao: async () => ({ st: 500 }),
    CONFERIDOS_FILE: CONF, souAdmin: () => true, agora, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }) });
  const le = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }; let apos = (o) => rs.aposFinalizar(o), gravaOk = true;
  const rc = RC.criar({ prefixo: '/x', tag: 'T', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, readJson: le, writeJson: (f, v) => { if (!gravaOk) return false; fs.writeFileSync(f, JSON.stringify(v)); return true; }, lerReservas: () => ({}), moverSituacao: async () => ({ ok: true }), arquivarFinalizado: () => {}, sincronizarConferidos: async () => ({}), rodarCiclo: () => {},
    CONFERIDOS_FILE: CONF, RESERVAS_FILE: path.join(dir, 'rsv.json'), CACHE_DIR: dir, SIT_VERIFICADO: 24, SYNC_ON: false, VERSAO: 'x', travaDaFinalizacao: (o) => rs.travaDaFinalizacao(o), aposFinalizar: (o) => apos(o) });
  const fin = async (id) => { const r = {}; await rc({ method: 'POST', headers: {}, corpo: { id: String(id), user: 'ana' } }, r, new URL('http://x/x/conferido'), 'POST'); return r; };
  const libera = async (id) => { const r = {}; await rs({ headers: {}, corpo: { id: String(id), motivo: 'cliente no balcão' } }, r, new URL('http://x/x/separar-liberar'), 'POST'); assert.strictEqual(r.st, 200, JSON.stringify(r.o)); };
  const anotado = () => { const p = ok(T.ler(dir, t)).produtos; return Object.keys(p).sort().map((k) => k + ':' + p[k].saiu + ':' + p[k].pedido); }, limpa = () => fs.rmSync(path.join(dir, T.ARQUIVO), { force: true });
  const lista = (id, itens, pega) => { const l = ok(sep.criarLista({ pedidos: [{ id: String(id), numero: 'N' + id, itens: itens.map(([sku, qtd]) => ({ sku, qtd })) }], quem: 'ana', agora: agora() })).lista; for (const ln of sep.ver({ id: l.id }).lista.linhas) for (const p of ln.pegar) { const q = Math.min(pega, p.qtd); if (q) ok(sep.bipar({ id: l.id, endereco: p.endereco, sku: ln.sku, qtd: q, envio: 'env-' + String(++n).padStart(8, '0'), quem: 'ana', agora: agora() })); } return l; };

  /* separado direito: nada a recontar */
  snap(1, [['X', 2]]); lista(1, [['X', 2]], 9); assert.strictEqual((await fin(1)).st, 200); assert.deepStrictEqual(anotado(), []);
  /* sem separar e sem liberar: não finaliza, e nada é anotado */
  snap(2, [['X', 2], ['Y', 1]]); assert.strictEqual((await fin(2)).st, 409); assert.deepStrictEqual(anotado(), []);
  /* liberado: finaliza, e o que foi embora entra na fila; a contagem não é mexida sozinha (ninguém disse de onde saiu) */
  await libera(2); gravaOk = false; assert.strictEqual((await fin(2)).st, 503); assert.deepStrictEqual(anotado(), [], 'a finalização que não gravou não anota'); gravaOk = true;
  assert.strictEqual((await fin(2)).st, 200); assert.deepStrictEqual([anotado(), est.ondeEsta('X').total], [['X:2:N2', 'Y:1:N2'], 18]); limpa();
  /* liberado com parte já pega: só o que faltou */
  snap(3, [['X', 5]]); { const l = lista(3, [['X', 5]], 3); ok(sep.encerrar({ id: l.id, quem: 'ana', agora: agora() })); } await libera(3); assert.strictEqual((await fin(3)).st, 200); assert.deepStrictEqual(anotado(), ['X:2:N3']); limpa();
  /* o kit conta pelas peças dele, e o produto em 2 volumes, cada caixa; o sem SKU, não; o Full do ML não sai do galpão */
  ok(VOL.marcar(dir, 'GH1T', 2, 'chefe', t)); snap(4, [['K10', 1, [['PECA', 10]]], ['GH1T', 1], ['', 3]]); await libera(4); assert.strictEqual((await fin(4)).st, 200); assert.deepStrictEqual(anotado(), ['GH1T:1:N4', 'GH1T-PARTE2:1:N4', 'PECA:10:N4']); limpa();
  snap(5, [['X', 1]], { full_ml: true }); assert.strictEqual((await fin(5)).st, 200); assert.deepStrictEqual(anotado(), []);
  /* a anotação que falha não segura a finalização, e vai pro log */
  for (const f of [() => { throw new Error('caiu'); }, () => ({ ok: false, erro: 'caiu' }), () => null]) { const id = 10 + (++n); snap(id, [['X', 1]]); await libera(id); apos = f; avisos.length = 0; assert.strictEqual((await fin(id)).st, 200); assert.ok(avisos.some((a) => /não anotei a recontagem/.test(a))); } apos = (o) => rs.aposFinalizar(o);

  /* a fila: a peça solta do produto; contou depois, sai. O produto que só está em caixa fechada: a caixa. A troca de antes continua como era */
  { const AG = t, d = (h) => new Date(AG - h * 3600000).toISOString(), it = (sku, h, o) => Object.assign({ sku, qtd: 9, contado_em: d(h) }, o), tr = { X: { em: d(2), saiu: 2, pedido: 'N2' }, F: { em: d(1), saiu: 1, pedido: 'N3' }, W: { em: d(3), nota: '7', veio: 'W', dizia: ['Q'] } };
    const p = C.propor({ agora: AG, classes: {}, trocados: tr, posicoes: { A: [it('X', 5)], B: [it('X', 5, { fechada: true })], C: [it('X', 1)], D: [it('F', 5, { fechada: true })], E: [it('W', 5)], G: [it('W', 5, { fechada: true })], H: [it('N', 5)] } });
    assert.deepStrictEqual(p.contar.map((x) => [x.codigo, x.motivo]), [['E', 'trocado'], ['A', 'saiu'], ['D', 'saiu']]); assert.strictEqual(C.porque(p.contar[1]), 'o pedido N2 foi embora sem passar pela separação (2 peças): a contagem ainda tem elas — conte pra acertar (contada hoje)'); assert.ok(/\(1 peça\): a contagem ainda tem ela —/.test(C.porque(p.contar[2]))); }
  /* a mesma anotação não perde a troca que já estava lá */
  { const q = path.join(dir, 'q'); T.anotar(q, { veio: 'X', dizia: ['Y'], nota: '9', em: t }); ok(T.anotarSaida(q, { skus: [{ sku: 'x', qtd: 1 }, { sku: '', qtd: 2 }, { sku: 'Z', qtd: 0 }], pedido: 5, em: t })); const p = T.ler(q, t).produtos; assert.deepStrictEqual([Object.keys(p).sort(), p.X.saiu, p.X.veio, p.Y.nota], [['X', 'Y'], 1, 'X', '9']); }
  console.warn = cw; fs.rmSync(dir, { recursive: true, force: true }); fim = true; console.log('ok — o pedido finalizado sem separar pede a recontagem do que foi embora'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
