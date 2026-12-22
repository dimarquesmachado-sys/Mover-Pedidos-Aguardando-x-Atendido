'use strict';
/* 22/12 (Codex A079) — o arquivo das notas travadas: gravação atômica, leitura estrita, e ninguém diz "resolvido" ou
   "avisado" sem o registro estar no disco. Exercita o código de produção (lib/nf-travadas, lib/fiscal/situacao-vigia,
   a rota /nf-travadas de lib/checkout/rotas-comuns) com o disco de verdade e a falha de gravação injetada no `fs`. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const nfT = require('../lib/nf-travadas');

const vigia = setTimeout(() => { console.error('✗ o teste não terminou em 20 s'); process.exit(1); }, 20000);
const novo = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nft-'));
const arq = (d) => path.join(d, '_nf_travadas.json');
const CEP = 'NFe receiver zipcode must be the same as the sale';
/* disco cheio: toda gravação (direta ou pelo temporário) falha enquanto `fn` roda */
function semDisco(fn) {
  const w = fs.writeFileSync, o = fs.openSync;
  fs.writeFileSync = () => { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; throw e; };
  fs.openSync = (p, flag, ...r) => { if (/w|a/.test(String(flag))) { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; throw e; } return o(p, flag, ...r); };
  try { return fn(); } finally { fs.writeFileSync = w; fs.openSync = o; }
}

(async () => {
  /* 1 — REGISTRAR com disco cheio e OUTRO aviso já guardado: diz que não gravou e o que estava guardado continua inteiro */
  let d = novo();
  assert.ok(nfT.registrar(d, { nfeId: '111', numero: '1', pedidoML: 'P1', erro: CEP }).gravou, 'a 1ª recusa gravada');
  const antes = fs.readFileSync(arq(d), 'utf8');
  let r = semDisco(() => nfT.registrar(d, { nfeId: '222', numero: '2', pedidoML: 'P2', erro: CEP }));
  assert.ok(r.permanente === true && r.gravou === false, 'disco cheio: recusa permanente, mas NÃO gravada');
  assert.strictEqual(fs.readFileSync(arq(d), 'utf8'), antes, 'o arquivo anterior ficou INTEIRO (nada truncado)');
  assert.deepStrictEqual(fs.readdirSync(d), ['_nf_travadas.json'], 'nenhum temporário largado');
  assert.deepStrictEqual(nfT.lista(d).map((t) => t.nfe_id), ['111'], 'depois de "reiniciar", a lista é a de antes');

  /* 2 — RESOLVER (o admin) com disco cheio: não responde "saiu" — lança, e o aviso continua lá */
  assert.throws(() => semDisco(() => nfT.resolver(d, '111')), /ENOSPC/, 'resolver sem gravar lança');
  assert.deepStrictEqual(nfT.lista(d).map((t) => t.nfe_id), ['111'], 'o aviso continua na lista');
  assert.strictEqual(nfT.resolver(d, '999'), false, 'o que não estava na lista: false');
  assert.strictEqual(nfT.resolver(d, '111'), true, 'com disco: saiu');
  assert.deepStrictEqual(nfT.lista(d), [], 'e saiu mesmo do arquivo');

  /* 3 — LEITURA ESTRITA: arquivo cortado no meio não é "nenhuma nota travada" */
  d = novo();
  nfT.registrar(d, { nfeId: '111', numero: '1', pedidoML: 'P1', erro: CEP });
  nfT.registrarAviso(d, { tipo: 'consultar_situacao', nfeId: '333', numero: '3', motivo: 'm', comoResolver: 'c' });
  const cortado = fs.readFileSync(arq(d), 'utf8').slice(0, 60);
  fs.writeFileSync(arq(d), cortado);
  assert.throws(() => nfT.lista(d), (e) => e.ilegivel === true, 'lista: lança `ilegivel`');
  assert.throws(() => nfT.estaTravada(d, '111'), (e) => e.ilegivel === true, 'estaTravada: não responde "não"');
  assert.throws(() => nfT.avisosDoTipo(d, 'consultar_situacao'), (e) => e.ilegivel === true, 'avisosDoTipo: lança');
  assert.throws(() => nfT.resolver(d, '111'), (e) => e.ilegivel === true, 'resolver: lança');
  r = nfT.registrar(d, { nfeId: '222', numero: '2', pedidoML: 'P2', erro: CEP });
  assert.ok(r.permanente && r.gravou === false && r.registro && r.registro.motivo, 'registrar: não grava por cima (gravou false), com o motivo pra quem chama');
  assert.deepStrictEqual(nfT.registrarAviso(d, { tipo: 'consultar_situacao', nfeId: '444', motivo: 'm', comoResolver: 'c' }), { nova: false, gravou: false }, 'registrarAviso: não grava por cima');
  assert.strictEqual(nfT.resolverAviso(d, 'consultar_situacao', '333'), false, 'resolverAviso: não saiu');
  assert.strictEqual(nfT.resolverPorPedido.length >= 2 && (() => { try { return nfT.resolverPorPedido(d, 'P1'); } catch (e) { return e.ilegivel ? 'lancou' : 'outro'; } })(), 'lancou', 'resolverPorPedido: lança (quem chama já trata)');
  assert.strictEqual(fs.readFileSync(arq(d), 'utf8'), cortado, 'ninguém regravou o arquivo ilegível');
  for (const ruim of ['[]', 'null', '"x"', '']) { fs.writeFileSync(arq(d), ruim); assert.throws(() => nfT.lista(d), (e) => e.ilegivel === true, 'conteúdo que não é a lista (' + (ruim || 'vazio') + '): ilegível'); }
  assert.deepStrictEqual(nfT.lista(novo()), [], 'arquivo que NÃO EXISTE é lista vazia (a 1ª vez)');
  { const dd = novo(); fs.mkdirSync(arq(dd)); assert.throws(() => nfT.lista(dd), (e) => e.ilegivel === true, 'existe e o disco não leu (aqui: é uma pasta): ilegível, não vazia'); }
  /* a rodada de conferir envios não derruba o ciclo nem grava por cima */
  await assert.rejects(nfT.conferirEnvios(d, async () => ({ status: 'shipped' })), (e) => e.ilegivel === true, 'conferirEnvios com a lista ilegível: lança (o ciclo já trata)');

  /* 4 — a lista fica ilegível NO MEIO da rodada de envios: nada é gravado por cima, a rodada termina */
  d = novo();
  nfT.registrar(d, { nfeId: '111', numero: '1', pedidoML: 'P1', erro: CEP });
  nfT.registrar(d, { nfeId: '222', numero: '2', pedidoML: 'P2', erro: CEP });
  let rEnv = await nfT.conferirEnvios(d, async (ped) => { fs.writeFileSync(arq(d), '{"cort'); return { status: ped === 'P1' ? 'shipped' : 'ready_to_ship' }; });
  assert.strictEqual(rEnv.resolvidas, 0, 'nenhuma dada como resolvida sem a lista');
  assert.strictEqual(fs.readFileSync(arq(d), 'utf8'), '{"cort', 'e o arquivo não foi regravado');

  /* 5 — A VIGIA só conta o aviso que ficou gravado */
  d = novo();
  const v = require('../lib/fiscal/situacao-vigia').criar({ dirTravadas: d, listar: async () => [], limiteMin: 1, agora: () => Date.parse('2026-12-22T15:00:00-03:00') });
  const nota = [{ id: 777, numero: '7', dataEmissao: '2026-12-20 10:00:00' }];
  /* só a lista de avisos não grava (a memória da própria vigia é outro arquivo) */
  const abrir = fs.openSync;
  fs.openSync = (p, flag, ...x) => { if (String(p).includes('_nf_travadas.json') && /w/.test(String(flag))) { const e = new Error('ENOSPC'); e.code = 'ENOSPC'; throw e; } return abrir(p, flag, ...x); };
  let rv; try { rv = await v.reconciliar(nota); } finally { fs.openSync = abrir; }
  assert.strictEqual(rv.avisadas, 0, 'aviso que não gravou não é contado (veio ' + rv.avisadas + ')');
  assert.deepStrictEqual(nfT.lista(d), [], 'e de fato não está na lista');
  rv = await v.reconciliar(nota);
  assert.strictEqual(rv.avisadas, 1, 'com disco: 1 avisada');
  assert.strictEqual(nfT.lista(d).length, 1, 'e está na lista');

  /* 6 — A ROTA do checkout: resolução falsa não sai, e a lista ilegível chega à tela como `ilegivel` */
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/rotas-comuns.js'), 'utf8');
  assert.ok(/ilegivel: !!\(e && e\.ilegivel\) \|\| undefined/.test(SRC), 'a rota /nf-travadas repassa `ilegivel`');
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/painel-galpao.html'), 'utf8');
  const i = HTML.indexOf('async function checarNFTravadas(){'), f = HTML.indexOf("if(!d || !d.ok || !d.total){ el.style.display='none'; return; }", i);
  assert.ok(i >= 0 && f > i, 'os marcadores da função da tela existem');
  assert.ok(/if\(d && d\.ilegivel\)\{ el\.innerHTML='<b>[^']*N\\u00e3o consegui ler a lista de notas travadas/.test(HTML.slice(i, f)), 'a tela avisa ANTES de esconder o quadro');

  clearTimeout(vigia);
  console.log('ok — notas travadas: gravação atômica, leitura estrita, resolução e aviso só com o registro no disco');
})().catch((e) => { console.error('✗', e && e.stack || e); process.exit(1); });
