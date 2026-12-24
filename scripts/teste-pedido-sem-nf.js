'use strict';
/* 24/12/2026 — PEDIDO SEM NOTA FISCAL NÃO ENTRA NO CHECKOUT (lib/checkout/pedido-sem-nf). O caso: uma venda Flex da Girassol separada,
   conferida e despachada sem nota. O dono: "sem NF não deixa dar entrada não". Código de produção, com o disco de verdade:
   A. a regra (só `tem_nf === false` trava; "não sei" não trava; Full e nota anexada ficam de fora);
   B. a /lista: fora da fila, à vista em sem_nf_pedidos; a nota que chegou (só no pedido.json) devolve o pedido e corrige o manifesto;
   C. as duas listas de separação; D. a finalização recusa e nada é gravado nem movido; E. a liberação: só admin, com motivo;
   F. o painel: o aviso, os cards, a busca, a trava antes de imprimir, a liberação. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const S = require('../lib/checkout/pedido-sem-nf');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sem-nf-'));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const writeJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); return true; };
const pedido = (id, mais) => { const s = Object.assign({ bling_id: Number(id), numero: String(id), marketplace: 'ml', cliente: 'Cliente ' + id, tem_etiqueta: true, tem_nf: true, nf: { id: 1, numero: 'N' + id }, itens: [{ sku: 'SKU-' + id, qtd: 1, tipo: 'simples' }] }, mais); writeJson(path.join(dir, String(id), 'pedido.json'), s); return s; };
const entrada = (s) => ({ numero: s.numero, marketplace: s.marketplace, cliente: s.cliente, tem_etiqueta: s.tem_etiqueta, tem_nf: s.tem_nf, nf_numero: (s.nf && s.nf.numero) || null, nf_id: null, nf_emissao: null, nf_anexada: !!s.nf_anexada, full_ml: !!s.full_ml, flex: !!s.flex, pick: [] });
const SEM = { tem_nf: false, nf: null };

(async () => {
  /* ── A ── */
  assert.deepStrictEqual([{ tem_nf: false }, { tem_nf: false, nf: null, nf_numero: null }].map(S.semNota), [true, true]);
  for (const p of [null, undefined, {}, { tem_nf: true }, { tem_nf: null }, { tem_nf: false, full_ml: true }, { tem_nf: false, nf_anexada: true }, { tem_nf: false, nf_numero: '9' }, { tem_nf: false, nf_id: 3 }, { tem_nf: false, nf: { id: 3 } }, { tem_nf: false, nf: { numero: '4' } }])
    assert.strictEqual(S.semNota(p), false, 'não podia travar: ' + JSON.stringify(p));

  /* ── o galpão: 1 com nota · 2 e 3 sem · 4 Full sem nota · 5 cache antigo (sem o campo) · 6 a nota chegou só no pedido.json · 7 sem etiqueta e sem nota */
  const p = { 1: pedido(1), 2: pedido(2, Object.assign({ flex: true }, SEM)), 3: pedido(3, SEM), 4: pedido(4, Object.assign({ full_ml: true }, SEM)), 5: pedido(5, { tem_nf: undefined, nf: undefined }), 6: pedido(6), 7: pedido(7, Object.assign({}, SEM, { tem_etiqueta: false })) };
  const man = {}; for (const id of Object.keys(p)) man[id] = entrada(p[id]);
  Object.assign(man[6], { tem_nf: false, nf_numero: null });

  /* ── B ── */
  const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns');
  const CONF = path.join(dir, 'conferidos.json'); let resp = null, salvou = 0;
  const o = { prefixo: '/x', tag: 'T', empresa: 'good' }; for (const k of PECAS) o[k] = () => undefined;
  Object.assign(o, { CACHE_DIR: dir, CONFERIDOS_FILE: CONF, manifest: () => man, salvarManifest: () => { salvou++; }, lerReservas: () => ({}), readJson, json: (r, c, b) => { resp = b; } });
  const R = criarRotasComuns(o);
  const lista = async () => { resp = null; await R.handle({ method: 'GET', headers: {} }, {}, '/x/lista', 'GET', new URL('http://h/x/lista')); return resp; };
  const ids = (l) => l.map((x) => String(x.id)).sort().join(',');
  let l = await lista();
  assert.strictEqual(ids(l.pedidos), '1,4,5,6', 'a fila não pode ter pedido sem nota (e o 6, que ganhou a nota, volta): ' + ids(l.pedidos));
  assert.strictEqual(l.prontos, 4);
  assert.strictEqual(ids(l.sem_nf_pedidos), '2,3', 'os sem nota ficam à vista');
  assert.ok(l.sem_nf_pedidos[0].numero === '2' && l.sem_nf_pedidos[0].flex === true && l.sem_nf_pedidos[0].cliente === 'Cliente 2');
  assert.strictEqual(ids(l.sem_etiqueta_pedidos), '7', 'sem etiqueta continua onde estava, uma vez só');
  assert.ok(man[6].tem_nf === true && man[6].nf_numero === 'N6' && salvou > 0, 'o manifesto do 6 é corrigido e gravado');

  /* ── C ── */
  const base = { CACHE_DIR: dir, CONFERIDOS_FILE: CONF, readJson, manifest: () => man, locCache: () => ({}) };
  const sep = require('../lib/checkout/separacao').criarSeparacao(base);
  assert.strictEqual(ids(sep.montarSeparacaoPorPedido().pedidos), '1,4,5,6', 'a separação por pedido');
  assert.strictEqual(sep.montarSeparacaoPorPedido().total_flex, 0);
  assert.deepStrictEqual(sep.montarSeparacao().linhas.map((x) => x.sku).sort(), ['SKU-1', 'SKU-4', 'SKU-5', 'SKU-6'], 'a separação por SKU');

  /* ── D ── */
  const movidos = [], arquivados = [];
  const F = require('../lib/checkout/rotas-conferido').criar({ prefixo: '/x', tag: 'T', json: (r, c, b) => { r.st = c; r.b = b; }, readBody: async (q) => q.body, readJson, writeJson, lerReservas: () => ({}),
    moverSituacao: async (id) => { movidos.push(id); return { ok: true }; }, arquivarFinalizado: (id) => arquivados.push(id), sincronizarConferidos: async () => ({}), rodarCiclo: async () => ({}),
    CONFERIDOS_FILE: CONF, RESERVAS_FILE: path.join(dir, 'r.json'), CACHE_DIR: dir, SIT_VERIFICADO: 24, SYNC_ON: true, VERSAO: 't' });
  const finalizar = async (id) => { const r = {}; await F({ body: { id, user: 'esto' } }, r, new URL('http://h/x/conferido'), 'POST'); return r; };
  let r = await finalizar('2');
  assert.ok(r.st === 409 && r.b.ok === false && r.b.sem_nf === true && /SEM NOTA FISCAL/.test(r.b.erro), 'a finalização tinha que recusar: ' + JSON.stringify(r));
  assert.deepStrictEqual([movidos, arquivados, readJson(CONF, null)], [[], [], null], 'recusou, mas mexeu em alguma coisa');
  r = await finalizar('1'); assert.ok(r.st === 200 && r.b.ok && !('liberado_sem_nf' in readJson(CONF)['1']), 'com nota finaliza como sempre: ' + JSON.stringify(r));
  r = await finalizar('5'); assert.ok(r.b.ok, 'o cache antigo, sem a informação, não trava');

  /* ── E ── */
  const L = S.criarRotas({ prefixo: '/x', CACHE_DIR: dir, json: (q, c, b) => { q.st = c; q.b = b; }, readBody: async (q) => q.body, validarSessao: (c) => c || null, souAdmin: (n) => n === 'dono' });
  const liberar = async (quem, body, cam, met) => { const q = {}; q.tratou = await L({ headers: { cookie: quem }, body }, q, new URL('http://h' + (cam || '/x/sem-nf-liberar')), met || 'POST'); return q; };
  assert.strictEqual((await liberar('dono', {}, '/x/outra')).tratou, false); assert.strictEqual((await liberar('dono', {}, null, 'GET')).tratou, false);
  for (const [quem, b, st] of [['esto', { id: '2', motivo: 'urgente' }, 403], ['', { id: '2', motivo: 'urgente' }, 403], ['dono', { id: '../2', motivo: 'urgente' }, 400], ['dono', { id: '2', motivo: ' a ' }, 400], ['dono', { id: '2' }, 400]])
    assert.strictEqual((await liberar(quem, b)).st, st, JSON.stringify([quem, b]));
  assert.ok(!fs.existsSync(path.join(dir, S.ARQUIVO)), 'recusa não grava');
  fs.writeFileSync(path.join(dir, S.ARQUIVO), '{cortado');
  assert.strictEqual((await liberar('dono', { id: '2', motivo: 'urgente' })).st, 500, 'arquivo ilegível: não passa por cima');
  assert.strictEqual((await finalizar('2')).st, 409, 'e ninguém está liberado');
  fs.writeFileSync(path.join(dir, S.ARQUIVO), JSON.stringify({ 88: { por: 'dono', em: '2020-01-01T00:00:00Z', motivo: 'velha' } }));
  r = await liberar('dono', { id: '2', motivo: 'reposição em garantia' });
  assert.ok(r.st === 200 && r.b.ok && r.b.liberado.por === 'dono' && r.b.liberado.motivo === 'reposição em garantia');
  assert.deepStrictEqual(Object.keys(readJson(path.join(dir, S.ARQUIVO))), ['2'], 'a liberação muito velha sai');
  l = await lista();
  assert.ok(ids(l.pedidos).split(',').includes('2') && ids(l.sem_nf_pedidos) === '3', 'o liberado entra na fila; o outro não: ' + ids(l.pedidos) + ' / ' + ids(l.sem_nf_pedidos));
  assert.ok(ids(sep.montarSeparacaoPorPedido().pedidos).split(',').includes('2'), 'e na separação');
  r = await finalizar('2');
  assert.ok(r.b.ok === true && readJson(CONF)['2'].liberado_sem_nf.por === 'dono' && readJson(CONF)['2'].liberado_sem_nf.motivo === 'reposição em garantia', 'o finalizado guarda quem liberou e por quê');
  /* a ligação das três empresas monta a rota (com a sessão e o admin de cada uma), com o WMS ou não */
  const op = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
  assert.ok(/pedido-sem-nf'\)\.criarRotas\(\{ prefixo, json, readBody, validarSessao, CACHE_DIR, souAdmin: _souAdminGalpao \}\)/.test(op) && op.includes('if (await _rotasSemNf(req, res, urlObj, method)) return true;'));

  /* ── F ── */
  const PG = require('../lib/checkout/painel/painel-galpao'), marca = require('../girassol-backup-offline/painel-marca.js');
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-sem-nf.js'), 'utf8').split('{{PREFIXO}}').join(marca.PREFIXO);
  for (const g of [true, false]) { const h = PG.renderizar(marca, { galpao: g }); assert.ok(h.includes(codigo) && h.includes("chipBtn('🧾 Sem NF', semNFCache.length, 'semnf')") && h.includes('guardarSemNF(d);') && h.includes("if(filtroMkt==='semnf'){ box.innerHTML = cardsSemNF(); return; }"), 'o trecho no painel (WMS ' + g + ')'); }
  { const t = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8'), i = t.indexOf('async function finalizar(modo){'), c = t.slice(i, t.indexOf('\n}\n', i));
    assert.ok(c.indexOf('if(!travaSemNF(pedidoAtual)) return;') > 0 && c.indexOf('travaSemNF(') < c.indexOf('await imprimir'), 'a trava vem antes de imprimir'); }
  const toasts = [], posts = []; let admin = false, motivo = 'garantia', respPost = { ok: true }, recarregou = 0;
  const ctx = { esc: (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'), souAdmin: () => admin, toast: (m) => toasts.push(m), MKT: { ml: { c: '#111', n: 'ML' }, outro: { c: '#222', n: '?' } }, listaCache: [], filtroMkt: null,
    linkBlingPedido: () => '', prompt: () => motivo, postJson: async (u, b) => { posts.push([u, JSON.parse(JSON.stringify(b))]); if (respPost instanceof Error) throw respPost; return respPost; }, carregarLista: async () => { recarregou++; } };
  vm.createContext(ctx); vm.runInContext(codigo, ctx);
  const v = (c) => vm.runInContext(c, ctx);
  assert.strictEqual(v('avisoSemNF()'), '', 'sem nenhum: sem aviso');
  ctx.D = { sem_nf_pedidos: [{ id: '3', numero: '900016', cliente: 'Ana <x>', marketplace: 'ml', numero_loja: '2000', flex: true }] }; v('guardarSemNF(D)');
  assert.ok(v('avisoSemNF()').includes('<b>1</b> sem NF'));
  let h = v('cardsSemNF()'); assert.ok(h.includes('900016') && h.includes('title="FLEX"') && h.includes('Ana &lt;x>') && !h.includes('liberarSemNF') && !h.includes('anexarNF'), 'o estoquista vê, sem os botões do admin');
  admin = true; h = v('cardsSemNF()'); assert.ok(h.includes("liberarSemNF('3','900016')") && h.includes("anexarNF('3','900016')"));
  assert.ok(v("dicaSemNF('1240')").includes('em <b>Sem NF</b>') && v("dicaSemNF('ana')") && v("dicaSemNF('2000')") && v("dicaSemNF('zzz')") === '' && v("dicaSemNF('')") === '');
  const trava = (ped, fila) => { ctx.PED = ped; ctx.listaCache = fila || []; toasts.length = 0; return v('travaSemNF(PED)'); };
  assert.ok(trava({ bling_id: 3, numero: '9', tem_nf: false, nf: null }) === false && /SEM NOTA FISCAL/.test(toasts[0]), 'sem nota e fora da fila: não imprime');
  assert.ok(trava({ bling_id: 3, tem_nf: false, nf: null }, [{ id: '3' }]) === true, 'liberado (o servidor o pôs na fila): segue');
  for (const x of [{ bling_id: 3, tem_nf: true, nf: { id: 1 } }, { bling_id: 3, tem_nf: false, nf_anexada: true }, { bling_id: 3, tem_nf: false, full_ml: true }, { bling_id: 3 }, null]) assert.strictEqual(trava(x), true, JSON.stringify(x));
  posts.length = 0; motivo = null; await v("liberarSemNF('3','900016')"); motivo = ' '; await v("liberarSemNF('3','900016')"); assert.strictEqual(posts.length, 0, 'cancelou ou sem motivo: não pede');
  motivo = ' garantia '; await v("liberarSemNF('3','900016')");
  assert.deepStrictEqual([posts, recarregou], [[[marca.PREFIXO + '/sem-nf-liberar', { id: '3', motivo: 'garantia' }]], 1]);
  for (const ruim of [{ ok: false, erro: 'só admin' }, null, new Error('caiu')]) { respPost = ruim; toasts.length = 0; await v("liberarSemNF('3','900016')"); assert.ok(/não liberou/.test(toasts[0]) && recarregou === 1, 'falha dita: ' + toasts[0]); }
  ctx.filtroMkt = 'semnf'; ctx.D = { sem_nf_pedidos: [] }; v('guardarSemNF(D)'); assert.strictEqual(v('filtroMkt'), null, 'todos com nota: volta pra fila');

  fs.rmSync(dir, { recursive: true, force: true });
  _fim = true;
  console.log('ok — pedido sem nota: fora da fila e das duas separações, à vista em "Sem NF", a finalização recusa sem mexer em nada, só o admin libera com motivo (fica no finalizado); o painel nas três');
})().catch((e) => { console.error('FALHOU: ' + ((e && e.stack) || e)); process.exit(1); });
