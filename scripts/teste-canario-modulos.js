'use strict';
/* 30/11 — CANÁRIO DOS MÓDULOS SEM QUEBRA FALSA. O aviso "Extensão sem sinal: nf/amb, respostas/amb, nf/good" acusava
   QUEBRA ("a página abriu e o módulo não conseguiu aparecer") onde não havia:
   · nf/amb e nf/good tinham "montou" HOJE — o "carregou" da MESMA abertura de página chegou milissegundos depois (os dois
     saem juntos e chegam em qualquer ordem);
   · respostas/amb montou há 3 dias e "carregou" ontem — numa página de /vendas/ que não é conversa (o script é injetado em
     todas, o painel só monta na conversa).
   Prova, com as peças de produção (lib/canario-modulos, a rota, toolbox-extensao/tb-sinal.js e ct-respostas.js):
   A. o registro guarda cada fase e a marca de alvo;
   B. a quebra só com o "carregou" 10 min ou mais depois do último "montou"; o "carregou" sem alvo do Respostas não conta;
      com alvo conta; o caso do dono não acusa nada; quebra de verdade continua acusando;
   C. o diagnóstico mostra os horários de cada fase;
   D. a Toolbox manda alvo:true só no "carregou"; o Respostas só sinaliza "carregou" na página onde o painel monta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canario-mod-'));
process.env.CANARIO_MODULOS_FILE = path.join(tmp, 'canario.json');
const C = require('../lib/canario-modulos');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const arq = process.env.CANARIO_MODULOS_FILE;
const ler = () => JSON.parse(fs.readFileSync(arq, 'utf8'));
const iso = (ms) => new Date(ms).toISOString();
const H = 3600000, D = 86400000, agora = Date.now();
const rotina = (o) => Object.assign({ dias: ['2026-11-01', '2026-11-02', '2026-11-03'], visto: 3 }, o);

(async () => {
  /* ═══ A ═══ */
  assert.strictEqual(C.registrar('nf', 'amb', '2.1.26', 'montou'), true);
  assert.strictEqual(C.registrar('nf', 'amb', '2.1.26', 'carregou', true), true);
  assert.strictEqual(C.registrar('respostas', 'amb', '2.1.25', 'carregou'), true);
  let e = ler();
  assert.ok(e['nf:amb'].ultimoMontou && e['nf:amb'].ultimoCarregouAlvo && e['nf:amb'].ultimoCarregouAlvo === e['nf:amb'].ultimoCarregou, 'carregou com alvo grava as duas marcas');
  assert.ok(e['respostas:amb'].ultimoCarregou && !e['respostas:amb'].ultimoCarregouAlvo, 'carregou sem alvo (Toolbox antiga) não ganha a marca');
  { const e2 = ler(); e2['nf:amb'].ultimoCarregouAlvo = '2026-01-01T00:00:00.000Z'; fs.writeFileSync(arq, JSON.stringify(e2));
    assert.strictEqual(C.registrar('nf', 'amb', '2.1.26', 'carregou', 'true'), true);
    assert.strictEqual(ler()['nf:amb'].ultimoCarregouAlvo, '2026-01-01T00:00:00.000Z', 'só o booleano true é alvo'); }

  /* ═══ B ═══ */
  const casos = (estado) => { fs.writeFileSync(arq, JSON.stringify(estado)); return C.mudos().map((m) => m.modulo + ':' + m.empresa + ':' + m.tipo).sort(); };
  /* o caso do dono, com os horários dele: nada é quebra */
  assert.deepStrictEqual(casos({
    'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 2 * H), ultimoMontou: iso(agora - 2 * H), ultimoCarregou: iso(agora - 2 * H + 120) }),
    'nf:good': rotina({ modulo: 'nf', empresa: 'good', ultimo: iso(agora - 3 * H), ultimoMontou: iso(agora - 3 * H + 40), ultimoCarregou: iso(agora - 3 * H + 90) }),
    'respostas:amb': rotina({ modulo: 'respostas', empresa: 'amb', ultimo: iso(agora - 3 * D), ultimoMontou: iso(agora - 3 * D), ultimoCarregou: iso(agora - 5 * H) }),
  }), [], 'a corrida de milissegundos e o Respostas fora da conversa não são quebra');
  /* quebra de verdade (Toolbox antiga, módulo injetado só onde monta): carregou hoje, montou ontem */
  assert.deepStrictEqual(casos({ 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 20 * H), ultimoMontou: iso(agora - 20 * H), ultimoCarregou: iso(agora - H) }) }), ['nf:amb:quebra']);
  /* a margem: 10 min ou mais é quebra; um segundo a menos, não */
  const margem = (dif) => casos({ 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 2 * H), ultimoMontou: iso(agora - 2 * H), ultimoCarregouAlvo: iso(agora - 2 * H + dif) }) });
  assert.deepStrictEqual([margem(C.MARGEM_CORRIDA_MS), margem(C.MARGEM_CORRIDA_MS - 1000), C.MARGEM_CORRIDA_MS], [['nf:amb:quebra'], [], 600000]);
  /* Respostas com a marca de alvo (2.1.26): carregou na conversa e não montou = quebra */
  assert.deepStrictEqual(casos({ 'respostas:amb': rotina({ modulo: 'respostas', empresa: 'amb', ultimo: iso(agora - 3 * D), ultimoMontou: iso(agora - 3 * D), ultimoCarregou: iso(agora - 5 * H), ultimoCarregouAlvo: iso(agora - 5 * H) }) }), ['respostas:amb:quebra']);
  /* o mais novo dos dois "carregou" é o que vale (alvo velho + antigo novo, num módulo injetado só onde monta) */
  assert.deepStrictEqual(casos({ 'fragil:girassol': rotina({ modulo: 'fragil', empresa: 'girassol', ultimo: iso(agora - 20 * H), ultimoMontou: iso(agora - 20 * H), ultimoCarregouAlvo: iso(agora - 21 * H), ultimoCarregou: iso(agora - H) }) }), ['fragil:girassol:quebra']);
  /* carregou que nunca montou também é quebra (com rotina); sem rotina, nada */
  assert.deepStrictEqual(casos({ 'mm:good': rotina({ modulo: 'mm', empresa: 'good', ultimo: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) }) }), ['mm:good:quebra']);
  assert.deepStrictEqual(casos({ 'mm:good': { modulo: 'mm', empresa: 'good', dias: ['2026-11-01'], visto: 1, ultimo: iso(agora - 2 * D), ultimoMontou: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) } }), []);
  /* o silêncio longo segue igual (o Respostas antigo cai nele) */
  assert.deepStrictEqual(casos({ 'respostas:amb': rotina({ modulo: 'respostas', empresa: 'amb', ultimo: iso(agora - 8 * D), ultimoMontou: iso(agora - 8 * D), ultimoCarregou: iso(agora - H) }) }), ['respostas:amb:silencio']);
  /* data ilegível não vira quebra */
  assert.deepStrictEqual(casos({ 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 2 * H), ultimoMontou: iso(agora - 2 * H), ultimoCarregouAlvo: 'lixo' }) }), []);
  /* e não esconde o "carregou" bom que está do lado */
  assert.deepStrictEqual(casos({ 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 20 * H), ultimoMontou: iso(agora - 20 * H), ultimoCarregouAlvo: 'lixo', ultimoCarregou: iso(agora - H) }) }), ['nf:amb:quebra']);

  /* ═══ C ═══ */
  fs.writeFileSync(arq, JSON.stringify({ 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - H), ultimoMontou: iso(agora - H), ultimoCarregou: iso(agora - H + 5), ultimoCarregouAlvo: iso(agora - H + 5) }) }));
  const ec = C.estadoCompleto().modulos.find((m) => m.chave === 'nf:amb');
  assert.deepStrictEqual([ec.ultimoMontou, ec.ultimoCarregou, ec.ultimoCarregouAlvo], [iso(agora - H), iso(agora - H + 5), iso(agora - H + 5)], 'o diagnóstico mostra os horários de cada fase');
  /* a rota passa a marca (só o booleano true) */
  const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8');
  assert.ok(idx.includes("canario.registrar(body && body.modulo, body && body.empresa, body && body.versao, body && body.fase, !!(body && body.alvo === true));"), 'a rota não passa o alvo');

  /* ═══ D — a Toolbox ═══ */
  const sinal = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'tb-sinal.js'), 'utf8');
  { const enviados = [];
    const win = {};
    const env = { window: win, Blob, JSON, Date, console,
      navigator: { sendBeacon: (u, b) => { enviados.push(b); return true; } },
      fetch: async () => ({}),
      chrome: { runtime: { getManifest: () => ({ version: '2.1.26' }) }, storage: { local: { get: (k, cb) => cb({ tb_empresa: 'amb' }), set() {} } } } };
    vm.createContext(env); vm.runInContext(sinal, env);
    win.tbSinalDeVida('nf', 'carregou'); win.tbSinalDeVida('nf');
    const corpos = await Promise.all(enviados.map((b) => b.text().then(JSON.parse)));
    assert.deepStrictEqual(corpos, [{ modulo: 'nf', empresa: 'amb', fase: 'carregou', versao: '2.1.26', alvo: true }, { modulo: 'nf', empresa: 'amb', fase: 'montou', versao: '2.1.26' }], 'alvo só no carregou'); }
  /* o Respostas: na lista de vendas não sinaliza; na conversa e nas perguntas, sim */
  const resp = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-respostas.js'), 'utf8');
  const rodarResp = async (url) => {
    const sinais = [], timers = [];
    const win = { location: { href: url }, tbSinalDeVida: (m, f) => sinais.push(m + ':' + (f || 'montou')) };
    const env = { window: win, location: win.location, console, Promise, setTimeout: (f) => { timers.push(f); return 0; }, clearTimeout() {},
      MutationObserver: class { observe() {} },
      document: { body: {}, getElementById: () => null, querySelector: () => null },
      chrome: { storage: { sync: { get: () => {} }, local: { get: () => {} } } } };
    vm.createContext(env); vm.runInContext(resp, env);
    const antes = sinais.slice();
    for (const t of timers.splice(0)) t();   /* o init para no storage (que aqui nunca responde) — o sinal sai antes */
    await new Promise((ok) => setImmediate(ok));
    return { antes, depois: sinais };
  };
  let r = await rodarResp('https://www.mercadolivre.com.br/vendas/omni/lista');
  assert.deepStrictEqual([r.antes, r.depois], [[], []], 'lista de vendas: nada de "carregou"');
  r = await rodarResp('https://www.mercadolivre.com.br/vendas/novo/mensagens/2000012345');
  assert.deepStrictEqual([r.antes, r.depois], [[], ['respostas:carregou']], 'conversa: carregou (só quando o init vê que é página do painel)');
  r = await rodarResp('https://www.mercadolivre.com.br/perguntas/vendedor');
  assert.deepStrictEqual(r.depois, ['respostas:carregou'], 'perguntas também');
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'manifest.json'), 'utf8'));
  { const v = man.version.split('.').map(Number); assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 26))), 'a Toolbox precisa ir pra 2.1.26: ' + man.version); }

  _fim = true;
  console.log('ok — canário dos módulos: a corrida de milissegundos e o Respostas fora da conversa não são quebra; quebra de verdade continua; a Toolbox 2.1.26 marca o carregou na página-alvo');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
