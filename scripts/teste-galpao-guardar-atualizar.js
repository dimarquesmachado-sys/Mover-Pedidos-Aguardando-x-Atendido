'use strict';
/* scripts/teste-galpao-guardar-atualizar.js — 22/12/2026 — 🔄 ATUALIZAR AGORA no 🚚 A guardar.
   O dono: "teria como criar um botão de Atualizar Agora, ao invés de esperar o cron, digo, pra refletir os pedidos q tiveram
   triagem-> NF devolução emitida, pra não ter q esperar e só depois o funcionário poder ver refletido no A GUARDAR … caso quisesse
   guardar na hora alguma coisa q foi triada e NF já estiver devolvida".
   Com a rota de PRODUÇÃO (lib/checkout/rotas-galpao-entradas) e um Bling de mentira:
     A  o botão lê o Bling JÁ (sem esperar os 10 min) e responde depois da leitura: a nota de devolução nova já está na lista;
     B  a cota do Bling: toque repetido em menos de AGORA_MS não vai ao Bling (`recente`); passado isso, vai;
     C  uma rodada por vez: com uma no ar, o botão espera a MESMA;
     D  o Bling que não respondeu: `problema` e `leu: false` — nunca "atualizada" no escuro;
     E  o Bling lento: passado o tempo de espera, responde sem `leu` nem `problema` (ainda lendo) e a rodada segue;
     F  sem sessão: 401, sem ir ao Bling;
     G  a tela tem o botão, na linha do título, ligado à rota. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardar-atualizar-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-guardar-atualizar: terminou sem chegar ao fim'); process.exitCode = 1; } });
const AGORA = Date.parse('2026-12-22T15:00:00Z');
const naLista = (id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-22 11:30:00' });
const detalhe = (id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-22 11:30:00', itens: [{ codigo: '418-VAR', descricao: 'Luminária', unidade: 'UN', quantidade: 1, cfop: '1202' }] });
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };

(async () => {
  let tr = AGORA, notas = [], falhar = false, segurar = null, logado = true;
  const idas = [];
  const blingGet = async (c) => {
    idas.push(c);
    if (segurar) await segurar;
    if (falhar) return { ok: false, status: 429, data: null };
    if (/situacao=6&/.test(c)) return { ok: true, status: 200, data: { data: notas.map(naLista) } };
    const m = /^\/nfe\/(\d+)$/.exec(c);
    if (m) return { ok: true, status: 200, data: { data: detalhe(Number(m[1])) } };
    return { ok: true, status: 200, data: { data: [] } };
  };
  const criar = (extra) => RE.criar(Object.assign({ readBody: async () => ({}), empresaId: 'good', depoisDaEntrada: async () => null, prefixo: '/p',
    json: (res, st, o) => { res.st = st; res.o = o; }, validarSessao: () => (logado ? { nome: 'lucas' } : null), CACHE_DIR: dir, agora: () => tr, blingGet,
    ehDefeito: () => false, erroDaPlanta: () => null, esperaAgoraMs: 2000 }, extra || {}));
  const rota = criar();
  const pedir = async (metodo, caminho, r) => { const res = {}; const foi = await (r || rota)({ method: metodo, headers: {} }, res, new URL('http://x/p/' + caminho), metodo); assert.strictEqual(foi, true, caminho + ': a rota é dela'); return res; };
  const ver = async () => (await pedir('GET', 'guardar-notas')).o;
  assert.ok(RE.AGORA_MS >= 20000 && RE.AGORA_MS < RE.PROXIMA_MS + 1 && RE.AGORA_MS < RE.ATUALIZAR_MS && RE.ESPERA_AGORA_MS >= 10000 && RE.ESPERA_AGORA_MS <= 28000, 'o piso do botão protege a cota e é menor que a espera de sempre; a espera cabe no prazo de um pedido');

  /* ═══ A — a 1ª leitura (abrir a tela) e, 2 min depois, a devolução nova: só com o botão ═══ */
  let o = await ver(); await rota.rodada(); o = await ver();
  assert.deepStrictEqual([o.notas.length, o.atualizado_em], [0, new Date(AGORA).toISOString()], 'a tela aberta: lida, nenhuma nota');
  notas = [91];   /* a triagem terminou e a NF de devolução foi autorizada no Bling */
  tr += 2 * 60 * 1000;
  let n0 = idas.length;
  o = await ver();
  assert.deepStrictEqual([o.notas.length, o.atualizando, idas.length, rota.rodada()], [0, false, n0, null], 'sem o botão: antes dos 10 min a lista não vai ao Bling e a nota não aparece');
  let r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.st, r.o], [200, { ok: true, leu: true, atualizado_em: new Date(tr).toISOString() }], 'o botão: leu o Bling e respondeu depois');
  assert.ok(idas.length > n0 && rota.rodada() === null, 'foi ao Bling, e a rodada terminou antes da resposta');
  o = await ver();
  assert.deepStrictEqual([o.notas.map((n) => [n.id, n.tipo, n.itens[0].codigo, n.itens[0].devolucao]), o.atualizando], [[['91', 'devolucao', '418-VAR', true]], false], 'a nota de devolução já está na lista');

  /* ═══ B — a cota: de novo em menos de AGORA_MS não vai ao Bling ═══ */
  n0 = idas.length; const lida = o.atualizado_em;
  tr += RE.AGORA_MS - 1;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.st, r.o, idas.length], [200, { ok: true, leu: false, atualizado_em: lida, recente: true }, n0], 'toque repetido: não gasta cota, e diz a hora da última');
  tr += 1;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.o.leu, r.o.recente, idas.length > n0, r.o.atualizado_em], [true, undefined, true, new Date(tr).toISOString()], 'passado o piso: lê de novo');
  /* o botão não atrasa nem adianta a leitura de sempre: a lista continua indo ao Bling 10 min depois da última rodada */
  n0 = idas.length; tr += RE.ATUALIZAR_MS - 1; await ver(); assert.deepStrictEqual([rota.rodada(), idas.length], [null, n0], 'os 10 min contam da última rodada (a do botão)');
  tr += 1; await ver(); assert.ok(rota.rodada(), 'e, aos 10 min, a leitura de sempre'); await rota.rodada();

  /* ═══ C — uma rodada por vez ═══ */
  { let soltar; segurar = new Promise((s) => { soltar = s; });
    tr += RE.ATUALIZAR_MS; await ver(); await folga();
    const r1 = rota.rodada(), antes = idas.length;
    assert.ok(r1, 'a leitura de sempre no ar');
    const p = pedir('POST', 'guardar-atualizar'); await folga();
    assert.ok(rota.rodada() === r1 && idas.length === antes, 'o botão não abre outra: espera a mesma');
    segurar = null; soltar();
    r = await p;
    assert.deepStrictEqual([r.o.leu, r.o.recente], [true, undefined], 'e responde quando ela termina'); }

  /* ═══ D — o Bling que não respondeu ═══ */
  falhar = true; tr += RE.AGORA_MS;
  const antesDaFalha = (await ver()).atualizado_em;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.st, r.o.ok, r.o.leu, /situação 5, página 1 \(429\)/.test(r.o.problema), r.o.atualizado_em], [200, true, false, true, antesDaFalha], 'não leu: o problema dito, e a hora continua a da última lista inteira — ' + JSON.stringify(r.o));
  o = await ver();
  assert.deepStrictEqual([o.notas.length, o.leitura.inteira], [1, false], 'a lista de antes continua; a tela avisa a leitura que falhou');
  /* o toque logo em seguida não vai ao Bling — e NÃO diz que a lista é a de agora: repete o problema da rodada de segundos atrás */
  n0 = idas.length; falhar = false; tr += 1000;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.o.recente, r.o.leu, /429/.test(r.o.problema), idas.length], [true, false, true, n0], 'recente, com o problema da última: ' + JSON.stringify(r.o));
  tr += RE.AGORA_MS;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.o.leu, r.o.problema], [true, undefined], 'de novo, passado o piso: leu');

  /* ═══ E — o Bling lento: a resposta não espera pra sempre ═══ */
  { const lenta = criar({ CACHE_DIR: fs.mkdtempSync(path.join(dir, 'lento-')), esperaAgoraMs: 30 });
    let soltar; segurar = new Promise((s) => { soltar = s; });
    const t0 = Date.now();
    r = await pedir('POST', 'guardar-atualizar', lenta);
    assert.ok(Date.now() - t0 < 1500, 'respondeu no prazo da espera');
    assert.deepStrictEqual([r.st, r.o, !!lenta.rodada()], [200, { ok: true, leu: false, atualizado_em: null }, true], 'ainda lendo: nem "leu", nem "problema", nem "recente" — e a rodada segue');
    assert.strictEqual((await pedir('GET', 'guardar-notas', lenta)).o.atualizando, true, 'a lista diz que está lendo (a tela pergunta de novo)');
    const rd = lenta.rodada(); segurar = null; soltar(); await rd;
    assert.strictEqual((await pedir('GET', 'guardar-notas', lenta)).o.notas.length, 1, 'e a nota chega'); }
  /* a espera de produção quando o contexto não diz (ou diz bobagem) */
  { const padrao = criar({ CACHE_DIR: fs.mkdtempSync(path.join(dir, 'padrao-')), esperaAgoraMs: -5 });
    r = await pedir('POST', 'guardar-atualizar', padrao);
    assert.strictEqual(r.o.leu, true, 'com o Bling respondendo, a espera padrão não atrasa'); }

  /* ═══ (Codex #1465) mais notas novas do que uma rodada lê: terminou bem, e NÃO é "lida" — diz quantas faltam ═══ */
  { const muitas = criar({ CACHE_DIR: fs.mkdtempSync(path.join(dir, 'muitas-')) });
    const guardadas = notas; notas = []; for (let i = 0; i < RE.LEITURAS + 1; i++) notas.push(1000 + i);
    r = await pedir('POST', 'guardar-atualizar', muitas);
    let v = (await pedir('GET', 'guardar-notas', muitas)).o;
    assert.deepStrictEqual([r.st, r.o.leu, r.o.faltam_ler, r.o.problema, v.notas.length, v.leitura.ficaram_pra_proxima], [200, false, 1, undefined, RE.LEITURAS, 1], 'a 41ª ficou pra próxima: ' + JSON.stringify(r.o));
    /* o toque logo em seguida (não vai ao Bling) repete que falta */
    tr += 1000; r = await pedir('POST', 'guardar-atualizar', muitas);
    assert.deepStrictEqual([r.o.recente, r.o.leu, r.o.faltam_ler], [true, false, 1]);
    /* passado o piso, o botão lê a que faltava: agora sim */
    tr += RE.AGORA_MS; r = await pedir('POST', 'guardar-atualizar', muitas);
    v = (await pedir('GET', 'guardar-notas', muitas)).o;
    assert.deepStrictEqual([r.o.leu, r.o.faltam_ler, v.notas.length], [true, undefined, RE.LEITURAS + 1], 'a rodada seguinte completa');
    notas = guardadas; }

  /* ═══ F — sem sessão ═══ */
  logado = false; n0 = idas.length; tr += RE.ATUALIZAR_MS;
  r = await pedir('POST', 'guardar-atualizar');
  assert.deepStrictEqual([r.st, r.o.ok, idas.length], [401, false, n0], 'sem sessão: 401 e nada de Bling');
  logado = true;
  r = await pedir('GET', 'guardar-atualizar');
  assert.ok(r.st !== 200 && idas.length === n0, 'só por POST (o GET não lê o Bling): ' + r.st);

  /* ═══ G — a tela ═══ */
  const tela = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'guardar.html'), 'utf8');
  assert.ok(tela.includes('<div class="tit-linha"><h2>Notas de entrada</h2><button type="button" data-acao="atualizar" id="btAtualizar">🔄 Atualizar agora</button></div>'), 'o botão na linha do título');
  assert.ok(tela.includes(": r.faltam_ler > 0 ? '🔄 Leu o Bling, mas ainda faltam ler '") && tela.indexOf("r.problema ? '⚠️ O Bling não respondeu") < tela.indexOf(": r.faltam_ler > 0 ?") && tela.indexOf(": r.faltam_ler > 0 ?") < tela.indexOf(": r.recente ?"), 'a tela diz as que faltam ler, antes do "acabou de ser lido"');
  assert.ok(tela.includes("else if (a === 'atualizar') atualizarAgora(bt);") && tela.includes("await api('/guardar-atualizar', {});"), 'ligado à rota');
  _fim = true;
  console.log('ok — 🔄 Atualizar agora no A guardar: lê o Bling já e espera a leitura, a cota (uma rodada a cada ' + (RE.AGORA_MS / 1000) + ' s), uma por vez, o Bling que falha ou demora, a sessão e a tela');
})().catch((e) => { console.error(e); process.exit(1); });
