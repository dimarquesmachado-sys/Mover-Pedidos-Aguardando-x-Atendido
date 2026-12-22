'use strict';
/* scripts/teste-sync-excluido-so-confirmado.js — SÓ A CONSULTA DO PEDIDO DIZ QUE ELE FOI EXCLUÍDO (22/12/2026 — auditoria do
   Codex de 12/2026, A024: "Uma tentativa sem resposta conclusiva pode encerrar a fila como pedido excluído").
   A sincronização dos finalizados (lib/checkout/ciclo-empresa › sincronizarConferidos — a função DE PRODUÇÃO, tirada da peça):
   quando a troca de situação falha, ela consulta o pedido. O 404 da troca não diz o que faltou; com a consulta sem resposta
   (429, 503, rede, exceção, outro pedido no lugar) o pedido era dado por excluído e saía da fila pra sempre.
   · troca 404 + consulta 429/503/sem resposta/exceção → a pendência FICA (sem `sincronizado`), com a causa em `sync_erro`,
     e o ciclo seguinte tenta de novo;
   · controle: 404 na PRÓPRIA consulta → encerra como `pedido-excluido-no-bling` (continua valendo);
   · a situação só vale da resposta boa que é DESTE pedido: "já avançou" não nasce de erro nem de outro pedido. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  const src = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
  const i = src.indexOf('  async function sincronizarConferidos(pular) {');
  assert.ok(i > 0, 'não achei a sincronização dos conferidos na peça do ciclo');
  const corpo = src.slice(i, src.indexOf('\n  }\n', i) + 4);
  const fn = new Function('readJson', 'writeJson', 'CONFERIDOS_FILE', 'MANIFEST_FILE', 'FULL_DESPACHADOS_FILE', '_fullDespachadosNoProcesso', 'moverSituacao', 'blingGet',
    'SIT_VERIFICADO', 'SIT_ATENDIDO', 'SIT_DESPACHADOS', 'LOG', 'sleep', 'PAUSA_MS', 'require', 'console', corpo + '\nreturn sincronizarConferidos;');
  const reqLib = (m) => require(m.startsWith('.') ? path.join(raiz, 'lib', 'checkout', m) : m);
  const CF = '/s/conferidos.json', SIT_V = 24, SIT_A = 9;
  /* uma rodada: o pedido 7 na fila; a troca responde `troca`; a consulta responde `consulta` (função) */
  async function rodada(troca, consulta, antes) {
    const disco = { [CF]: { 7: Object.assign({ conferido_em: '2026-12-22T10:00:00.000Z' }, antes || {}) } }, logs = [], consultas = [];
    const readJson = (f, d) => (f in disco ? JSON.parse(JSON.stringify(disco[f])) : d), writeJson = (f, o) => { disco[f] = JSON.parse(JSON.stringify(o)); };
    const sinc = fn(readJson, writeJson, CF, '/s/m.json', '/s/fd.json', new Set(), async () => troca, async (u) => { consultas.push(u); return consulta(); },
      SIT_V, SIT_A, 0, 'T', async () => {}, 0, reqLib, { log: (m) => logs.push(m) });
    const r = await sinc();
    return { e: disco[CF]['7'], r, logs: logs.join('\n'), consultas };
  }
  const PED = (id, sit) => ({ ok: true, status: 200, data: { data: { id, situacao: { id: sit } } } });
  const T404 = { ok: false, status: 404, raw: '{"error":"not found"}' };

  /* ═══ 1. o caso da ficha: troca 404 + consulta sem resposta conclusiva → a pendência fica, com a causa ═══ */
  for (const [nome, consulta, causa] of [
    ['429', () => ({ ok: false, status: 429, data: null }), '429'], ['503', () => ({ ok: false, status: 503, data: null }), '503'], ['500', () => ({ ok: false, status: 500, data: { error: {} } }), '500'],
    ['401 (token)', () => ({ ok: false, status: 401, data: null, erro: 'token' }), '401'], ['sem status', () => ({ ok: false, status: 0, data: null }), 'sem resposta'],
    ['nada', () => null, 'sem resposta'], ['exceção', () => { throw new Error('ECONNRESET'); }, 'sem resposta'],
    ['200 sem corpo', () => ({ ok: true, status: 200, data: null }), null], ['outro pedido no lugar', () => PED(8, 15), 'outro pedido'],
    ['erro com corpo que parece pedido', () => ({ ok: false, status: 503, data: { data: { id: 7, situacao: { id: 15 } } } }), '503']]) {
    const x = await rodada(T404, consulta);
    assert.ok(!x.e.sincronizado && !x.e.sync_resolvido, nome + ': o pedido NÃO pode sair da fila sem a confirmação: ' + JSON.stringify(x.e));
    assert.strictEqual(x.e.sync_erro, '404' + (causa ? ' · consulta do pedido: ' + causa : ''), nome + ': a causa fica dita');
    assert.deepStrictEqual([x.r.falhas, x.r.jaAvancados, x.r.ok, x.consultas], [1, 0, 0, ['/pedidos/vendas/7']], nome + ': conta como falha (o ciclo seguinte tenta de novo)');
    if (causa) assert.ok(x.logs.includes('sync 7 FALHOU (404)') && x.logs.includes('consulta do pedido: ' + causa + '; fica na fila, tenta no próximo ciclo'), nome + ': o log diz a causa: ' + x.logs);
    assert.ok(!x.logs.includes('excluído'), nome + ': não pode dizer que foi excluído');
  }
  /* e a pendência que ficou é tentada de novo na rodada seguinte — e resolve quando o Bling responde */
  { const x = await rodada({ ok: true }, () => { throw new Error('não era pra consultar'); }, { sync_erro: '404 · consulta do pedido: 503' });
    assert.deepStrictEqual([x.e.sincronizado, x.e.sync_erro, x.r.ok, x.consultas], [true, undefined, 1, []], 'a pendência volta a ser tentada e sincroniza'); }

  /* ═══ 2. o controle: 404 na PRÓPRIA consulta encerra (com qualquer erro da troca) ═══ */
  for (const troca of [T404, { ok: false, status: 400, raw: 'x' }, { ok: false, status: 429 }]) {
    const x = await rodada(troca, () => ({ ok: false, status: 404, data: { error: { type: 'RESOURCE_NOT_FOUND' } } }));
    assert.deepStrictEqual([x.e.sincronizado, x.e.sync_resolvido, x.e.sync_erro, x.r.jaAvancados, x.r.falhas], [true, 'pedido-excluido-no-bling', undefined, 1, 0], 'troca ' + troca.status + ' + consulta 404: encerrado como excluído');
    assert.ok(x.logs.includes('sync 7: pedido não existe mais no Bling (excluído)'));
  }

  /* ═══ 3. a situação: só da resposta boa DESTE pedido ═══ */
  let x = await rodada(T404, () => PED(7, 15));
  assert.deepStrictEqual([x.e.sincronizado, x.e.sync_resolvido, x.r.jaAvancados], [true, 'ja-avancado:15', 1], 'o pedido que já saiu de ATENDIDO: resolvido');
  x = await rodada(T404, () => PED('7', 15));
  assert.strictEqual(x.e.sync_resolvido, 'ja-avancado:15', 'o id em texto é o mesmo pedido');
  x = await rodada(T404, () => ({ ok: true, status: 200, data: { id: 7, situacao: { id: 15 } } }));
  assert.strictEqual(x.e.sync_resolvido, 'ja-avancado:15', 'a resposta sem o envelope também');
  x = await rodada({ ok: false, status: 500, raw: 'x' }, () => PED(7, SIT_A));
  assert.deepStrictEqual([x.e.sincronizado, x.e.sync_erro, x.r.falhas], [undefined, '500', 1], 'ainda em ATENDIDO e a troca falhou: falha simples (a consulta respondeu, sem causa extra)');
  x = await rodada(T404, () => PED(7, SIT_A));
  assert.deepStrictEqual([x.e.sincronizado, x.e.sync_erro], [undefined, '404'], 'troca 404 com o pedido AINDA em ATENDIDO: não é excluído — fica na fila');
  x = await rodada(T404, () => PED(8, 15));
  assert.ok(!x.e.sincronizado, 'o "já avançou" de OUTRO pedido não resolve este');
  x = await rodada({ ok: false, status: 0 }, () => ({ ok: false, status: 0, data: null }));
  assert.deepStrictEqual([x.e.sincronizado, x.e.sync_erro], [undefined, 'err · consulta do pedido: sem resposta'], 'tudo fora do ar: fica na fila');

  _fim = true;
  console.log('ok — sincronização dos finalizados: "pedido excluído" só com o 404 da própria consulta; consulta sem resposta deixa a pendência com a causa; "já avançou" só da resposta deste pedido');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
