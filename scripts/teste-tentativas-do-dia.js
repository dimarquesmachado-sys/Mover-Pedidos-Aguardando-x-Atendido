'use strict';
/* Auditoria do Codex de 12/2026, ficha A091 — "O limite diário de tentativas do F1 muda às 21h de São Paulo".
   O teto por pedido por dia e a memória do dia usavam o dia UTC, que vira às 21h de Brasília. O teste põe o relógio em
   São Paulo, bate no teto, avança de 20h59 pra 21h01 (nada pode mudar) e depois atravessa a meia-noite (aí zera) — inclusive
   na virada do mês. Exercita o código de PRODUÇÃO: a peça, a memória de lib/fiscal/bling-api e a ligação das três empresas. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { criarTentativasDoDia, hojeSP, LIMPAR_ACIMA_DE } = require('../lib/fiscal/tentativas-do-dia');
const { criarBlingApi } = require('../lib/fiscal/bling-api');

const real = Date.now;
/* São Paulo é UTC−3 (sem horário de verão desde 2019): hh:mm de lá = hh+3 em UTC */
const sp = (dia, hhmm) => new Date(dia + 'T' + hhmm + ':00-03:00').getTime();
const relogio = (t) => { Date.now = () => t; };

try {
  /* 1) o dia é o de São Paulo */
  relogio(sp('2026-12-23', '20:59')); assert.strictEqual(hojeSP(), '2026-12-23');
  relogio(sp('2026-12-23', '21:01')); assert.strictEqual(hojeSP(), '2026-12-23', 'às 21h01 de Brasília ainda é dia 23 (em UTC já é 24)');
  relogio(sp('2026-12-23', '23:59')); assert.strictEqual(hojeSP(), '2026-12-23');
  relogio(sp('2026-12-24', '00:01')); assert.strictEqual(hojeSP(), '2026-12-24');

  /* 2) o teto: bateu às 20h59, continua batido às 21h01 e só zera depois da meia-noite */
  const tent = criarTentativasDoDia(() => ({ n: 0, ultimo: 0 }));
  relogio(sp('2026-12-23', '20:59'));
  const r1 = tent(777); r1.n = 8; r1.ultimo = Date.now();
  relogio(sp('2026-12-23', '21:01'));
  assert.strictEqual(tent(777), r1, 'às 21h01 o registro do pedido é o MESMO (o teto não se renova)');
  assert.strictEqual(tent(777).n, 8);
  relogio(sp('2026-12-23', '23:59'));
  assert.strictEqual(tent(777).n, 8, 'até 23h59 o teto vale');
  relogio(sp('2026-12-24', '00:01'));
  const r2 = tent(777);
  assert.notStrictEqual(r2, r1, 'depois da meia-noite de São Paulo o registro é novo');
  assert.deepStrictEqual(r2, { dia: '2026-12-24', n: 0, ultimo: 0 }, 'zerado, com os campos de quem usa');
  assert.strictEqual(tent(777), r2, 'e fica o mesmo no resto do dia');

  /* 3) fim do mês e do ano: 31/12 21h01 ainda é 31/12 */
  const tentMes = criarTentativasDoDia(() => ({ n: 0 }));
  relogio(sp('2026-12-31', '20:59')); tentMes('a').n = 3;
  relogio(sp('2026-12-31', '21:01')); assert.strictEqual(tentMes('a').n, 3, '31/12 às 21h01: mesmo dia');
  assert.strictEqual(tentMes('a').dia, '2026-12-31');
  relogio(sp('2027-01-01', '00:01')); assert.deepStrictEqual(tentMes('a'), { dia: '2027-01-01', n: 0 });

  /* 4) a chave é o id como veio (o F2 passa String(id)); cada pedido tem o seu registro */
  const tentK = criarTentativasDoDia(() => ({ n: 0 }));
  relogio(sp('2026-12-23', '10:00'));
  tentK('5').n = 2;
  assert.strictEqual(tentK('5').n, 2); assert.strictEqual(tentK('6').n, 0); assert.strictEqual(tentK(5).n, 0, 'número e texto são chaves diferentes');

  /* 5) a limpeza: passou do limite, os registros de OUTRO dia saem; os de hoje ficam */
  const tentL = criarTentativasDoDia(() => ({ n: 0 }));
  relogio(sp('2026-12-22', '10:00'));
  const velhos = []; for (let i = 0; i <= LIMPAR_ACIMA_DE; i++) { const r = tentL('v' + i); r.n = 1; velhos.push(r); }
  relogio(sp('2026-12-23', '10:00'));
  const hojeA = tentL('hojeA'); hojeA.n = 4;      // este pedido dispara a limpeza dos de ontem
  assert.strictEqual(tentL('hojeA'), hojeA, 'o de hoje fica');
  relogio(sp('2026-12-22', '10:00'));              // se os de ontem ainda estivessem no mapa, voltariam com n=1
  assert.strictEqual(tentL('v0').n, 0, 'o registro de ontem foi jogado fora na limpeza');

  /* 6) a memória "já processei hoje" de lib/fiscal/bling-api (as três empresas usam esta peça) */
  const api = criarBlingApi({ rotulo: 'TESTE', envPausaMs: 'T_P', envGetPausaMs: 'T_G', envMaxPaginas: 'T_M', envMaxPaginasNfe: 'T_MN', envJanelaUltimosDias: 'T_J', envMeLojaIds: 'T_L', envSituacaoAguardando: 'T_S' });
  const logReal = console.log; console.log = () => {};
  try {
    relogio(sp('2026-12-23', '20:59')); api.marcarProcessado('f1', 123);
    relogio(sp('2026-12-23', '21:01')); assert.strictEqual(api.jaProcessado('f1', 123), true, 'às 21h01 o pedido continua "já processado hoje"');
    api.limparMemoriaAntiga();           assert.strictEqual(api.jaProcessado('f1', 123), true, 'e a limpeza das 21h01 não o apaga (é do dia)');
    relogio(sp('2026-12-24', '00:01')); assert.strictEqual(api.jaProcessado('f1', 123), false, 'depois da meia-noite é outro dia');
    api.limparMemoriaAntiga();
    relogio(sp('2026-12-23', '22:00')); assert.strictEqual(api.jaProcessado('f1', 123), false, 'a limpeza da virada apagou de fato o registro de ontem');
  } finally { console.log = logReal; }
} finally { Date.now = real; }

/* 7) as três empresas estão ligadas na peça e ninguém voltou a cortar o instante em UTC pra dizer "hoje" */
const raiz = path.join(__dirname, '..');
for (const [emp, arq, req] of [['AMB/GOOD (lib)', 'lib/fiscal/fluxos-pedidos.js', "require('./tentativas-do-dia')"], ['girassol', 'girassol/fluxos.js', "require('../lib/fiscal/tentativas-do-dia')"]]) {
  const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
  assert.ok(s.includes(req), emp + ': não usa a peça do dia');
  assert.strictEqual((s.match(/criarTentativasDoDia\(/g) || []).length, 2, emp + ': F1 e F2 contam pela peça');
  assert.ok(!/new Date\(\)\.toISOString\(\)\.(slice\(0, ?10\)|split\('T'\))/.test(s), emp + ': sobrou "hoje" em UTC');
}
/* o módulo carrega de verdade (pega variável usada antes de existir) */
require('../girassol/fluxos');
require('../lib/fiscal/fluxos-pedidos');

console.log('OK: A091 — o teto de tentativas e a memória do dia viram no dia de São Paulo (20h59 → 21h01 não renova; meia-noite renova; fim do mês; as três empresas)');
