'use strict';
/* 08/11 — NF TRAVADA DE PEDIDO QUE JÁ FOI EMBORA. Caso real (NF 130031, Girassol): o pedido saiu do galpão e o aviso
   vermelho continuou no checkout. Prova (lib/nf-travadas, a função de produção, com o ML de mentira):
   · envio "shipped"/"delivered"/"not_delivered"/"cancelled" → a NF travada do pedido SAI do aviso;
   · envio ainda "ready_to_ship" → FICA, e o pedido só é perguntado de novo depois de 30 min;
   · o ML sem resposta certa (erro, 429, timeout) → FICA e é perguntado de novo na próxima rodada ("não sei" ≠ "já foi");
   · o número do envio guardado na travada é o usado na pergunta;
   · e o ciclo do checkout chama a conferência com o token do ML da empresa (a pergunta é feita no ciclo, não à mão). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { mock } = require('node:test');
const trav = require('../lib/nf-travadas');

/* 25/12 (docs/OTIMIZACAO-ACTIONS.md, etapa 4) — os prazos correm no relógio SIMULADO: com o de verdade, a máquina do CI engasgava e o teste
   ficava vermelho sem defeito ("a rodada inteira tinha que respeitar o teto", 21 e 22/12). Aqui o tempo só anda quando mandamos, de 1 em
   1 ms, até a promessa assentar — e o tempo gasto é conferido exato, não "menos que tanto". */
async function comRelogio(fn) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-11-08T10:00:00Z') });
  const andar = async (ms) => { for (let i = 0; i < ms; i++) { mock.timers.tick(1); await new Promise((r) => setImmediate(r)); } };
  const ate = async (promessa) => {   /* devolve quanto levou (ms do relógio simulado) */
    const ini = Date.now(); let fim = false; const marca = () => { fim = true; }; promessa.then(marca, marca);
    for (let i = 0; i < 5000 && !fim; i++) { await new Promise((r) => setImmediate(r)); if (!fim) mock.timers.tick(1); }
    assert.ok(fim, 'a promessa não assentou em 5 s de relógio simulado');
    return Date.now() - ini;
  };
  try { await fn({ andar, ate }); } finally { mock.timers.reset(); }
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trav-'));
  const erro = '{"error":"wrong_receiver_zipcode","message":"zipcode must be the same"}';
  trav.registrar(dir, { nfeId: 130031, numero: '130031', pedidoML: '2000019330050780', shipment: '44001', erro });
  trav.registrar(dir, { nfeId: 2, numero: '2', pedidoML: 'B-PRONTO', shipment: null, erro });
  trav.registrar(dir, { nfeId: 3, numero: '3', pedidoML: 'C-SEM-RESPOSTA', shipment: null, erro });
  trav.registrar(dir, { nfeId: 4, numero: '4', pedidoML: 'D-CANCELADO', shipment: null, erro });
  assert.strictEqual(trav.lista(dir).length, 4);

  const perguntas = [];
  const ml = async (ped, ship) => {
    perguntas.push([ped, ship]);
    if (ped === '2000019330050780') return { status: 'delivered' };
    if (ped === 'B-PRONTO') return { status: 'ready_to_ship' };
    if (ped === 'D-CANCELADO') return { status: 'cancelled' };
    throw new Error('HTTP 429');
  };
  const t0 = Date.parse('2026-11-08T10:00:00Z');
  const r1 = await trav.conferirEnvios(dir, ml, { agora: t0 });
  const ficaram = trav.lista(dir).map((t) => t.pedido_ml).sort();
  assert.deepStrictEqual(ficaram, ['B-PRONTO', 'C-SEM-RESPOSTA'], 'o que já foi embora (entregue, cancelado) tinha que sair; o resto ficar: ' + ficaram);
  assert.strictEqual(r1.resolvidas, 2);
  assert.ok(perguntas.some(([p, s]) => p === '2000019330050780' && s === '44001'), 'o envio guardado na travada tinha que ser o usado na pergunta');
  const b = trav.lista(dir).find((t) => t.pedido_ml === 'B-PRONTO');
  assert.ok(b.envio_status === 'ready_to_ship' && b.envio_conferido_em, 'a conferência sem saída tinha que ficar anotada');

  /* 10 min depois: B (conferido, ainda não saiu) não é perguntado; C (sem resposta) é perguntado de novo */
  perguntas.length = 0;
  await trav.conferirEnvios(dir, ml, { agora: t0 + 10 * 60 * 1000 });
  assert.ok(!perguntas.some(([p]) => p === 'B-PRONTO'), 'B já foi conferido há 10 min — não podia perguntar de novo antes de 30 min');
  assert.ok(perguntas.some(([p]) => p === 'C-SEM-RESPOSTA'), 'C ficou sem resposta — tinha que perguntar de novo');
  /* 31 min depois, B saiu: some do aviso */
  const ml2 = async (ped) => (ped === 'B-PRONTO' ? { status: 'shipped' } : (() => { throw new Error('timeout'); })());
  await trav.conferirEnvios(dir, ml2, { agora: t0 + 31 * 60 * 1000 });
  assert.deepStrictEqual(trav.lista(dir).map((t) => t.pedido_ml), ['C-SEM-RESPOSTA'], 'B enviado tinha que sair; C (sem resposta) continua');

  /* Codex #810: o token do ML renovando TRAVADO não segura o ciclo — a pergunta tem prazo (a renovação não é cancelada,
     só deixa de ser esperada) e a rodada inteira também; a travada sem resposta fica pra próxima */
  await comRelogio(async ({ andar, ate }) => {
    let renovou = false;
    const nunca = new Promise((ok) => setTimeout(() => { renovou = true; ok('token'); }, 400));   /* a renovação demora */
    const desiste = trav.comPrazo(nunca, 50, 'o ML não respondeu em 20s');
    const levou = await ate(desiste);
    await assert.rejects(desiste, /não respondeu/, 'a espera com prazo tinha que desistir no prazo');
    assert.ok(levou === 50 && !renovou, 'desistiu no prazo — e a renovação NÃO foi cancelada, só deixou de ser esperada');
    await andar(400);
    assert.ok(renovou, 'a renovação seguiu sozinha até o fim');
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'trav2-'));
    for (const p of ['P1', 'P2', 'P3', 'P4']) trav.registrar(dir2, { nfeId: p, numero: p, pedidoML: p, erro });
    const perg = [];
    const lento = (ped) => trav.comPrazo(new Promise(() => {}), 40, 'sem resposta').catch((e) => { perg.push(ped); throw e; });
    const rodada = await ate(trav.conferirEnvios(dir2, lento, { prazoTotalMs: 90 }));
    /* 40 ms por pedido: começa em 0, 40 e 80; aos 120 o teto de 90 já passou e o 4º não é perguntado */
    assert.strictEqual(rodada, 120, 'a rodada inteira tinha que respeitar o teto (levou ' + rodada + ' ms)');
    assert.deepStrictEqual(perg, ['P1', 'P2', 'P3'], 'com o teto da rodada, os pedidos que faltam ficam pra próxima (perguntou ' + perg.join(', ') + ')');
    assert.strictEqual(trav.lista(dir2).length, 4, 'sem resposta, nenhuma travada sai');
    fs.rmSync(dir2, { recursive: true, force: true });
  });
  /* Codex #810 (r2): RODÍZIO — 3 pedidos que sempre estouram o prazo na frente e um 4º já entregue: com o teto da rodada
     cabendo ~2 perguntas, o 4º tem que ser perguntado (e sair do aviso) em poucas rodadas */
  await comRelogio(async ({ ate }) => {
    const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'trav3-'));
    for (const p of ['L1', 'L2', 'L3', 'OK4']) trav.registrar(dir3, { nfeId: p, numero: p, pedidoML: p, erro });
    const perg3 = (ped) => (ped === 'OK4' ? Promise.resolve({ status: 'delivered' }) : trav.comPrazo(new Promise(() => {}), 30, 'sem resposta'));
    let rodadas = 0;
    for (; rodadas < 4 && trav.lista(dir3).some((t) => t.pedido_ml === 'OK4'); rodadas++) await ate(trav.conferirEnvios(dir3, perg3, { prazoTotalMs: 45 }));
    assert.ok(!trav.lista(dir3).some((t) => t.pedido_ml === 'OK4'), 'o pedido já entregue (de trás da fila) nunca foi perguntado — os que estouram o prazo comeram toda rodada');
    assert.strictEqual(rodadas, 2, 'duas perguntas por rodada: o 4º é da 2ª (levou ' + rodadas + ')');
    assert.strictEqual(trav.lista(dir3).length, 3, 'os que não responderam continuam no aviso');
    fs.rmSync(dir3, { recursive: true, force: true });
  });
  const _ciclo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
  assert.ok(/_trv\.conferirEnvios\(CACHE_DIR, \(pedML, shipGuardado\) => _trv\.comPrazo\(\(async \(\) => \{[\s\S]{0,1200}\}\)\(\), 20000, [^)]*\), \{ prazoTotalMs: 60000 \}\)/.test(_ciclo),
    'no ciclo, a pergunta inteira (token + envio + status) tem que estar dentro do prazo, e a rodada com teto');
  /* o ciclo do checkout faz a conferência, com o token e o envio do ML da empresa */
  const ciclo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
  assert.ok(/_trv\.conferirEnvios\(CACHE_DIR,/.test(ciclo) && /o\.mlTokenManager\(\)[\s\S]{0,200}garantirTokenML\(\)[\s\S]{0,200}getShipmentInfo\(tok, pedML\)[\s\S]{0,300}api\.mercadolibre\.com\/shipments\//.test(ciclo),
    'o ciclo do checkout não chama a conferência dos envios com o token do ML da empresa');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — NF travada de pedido que já foi embora sai do aviso (entregue/enviado/cancelado); o que não saiu fica e espera 30 min; sem resposta certa fica e pergunta de novo');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
