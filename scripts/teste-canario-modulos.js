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
   D. a Toolbox manda alvo:true só no "carregou"; o Respostas só sinaliza "carregou" na página onde o painel monta.
   19/12 — O AVISO VELHO E O FALSO. O dono, com a Toolbox recém-instalada e tudo funcionando, viu "Extensão sem sinal:
   devolucoes/amb, mm/girassol": "pq aparece isso de extensão sem sinal? será q é msg velha? se sim, remove dali".
   E. o silêncio do módulo do NOSSO site (devolucoes) não alerta — a quebra dele, sim; o silêncio dos outros alerta de 7 a
      21 dias e depois o módulo é dado como fora de uso (sai da barra, fica marcado no diagnóstico); voltou a aparecer,
      volta a ser vigiado;
   F. a rota do alerta manda o tipo, e a barra (public/comum/nav.js, a de produção) diz "sem uso" com os dias no
      silêncio e "QUEBRADA" na quebra — antes dizia "sem sinal" pras duas.
   19/12 (2) — O PAINEL DO MADEIRA SEM LOGIN NÃO É "QUEBRADA". O dono, logo depois: "agora aparece assim: ⚠️ Extensão
   QUEBRADA: mm/girassol". O `mm` "carrega" em qualquer página do painel do Madeira (a de login também) e só "monta" quando
   a leitura dos lotes responde (painel logado, VPN): "carregou sem montar" ali não prova quebra.
   G. o `mm` que abriu e não leu sai como 'sem_leitura', com o que conferir; os outros módulos continuam 'quebra'; leu de
      novo, some; a barra diz "Sem leitura (login? VPN?)", atrás da quebra de verdade e na frente do "sem uso". */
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
  assert.deepStrictEqual(casos({ 'esteira:good': rotina({ modulo: 'esteira', empresa: 'good', ultimo: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) }) }), ['esteira:good:quebra']);
  assert.deepStrictEqual(casos({ 'esteira:good': { modulo: 'esteira', empresa: 'good', dias: ['2026-11-01'], visto: 1, ultimo: iso(agora - 2 * D), ultimoMontou: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) } }), []);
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
    const espera = [];   /* 28/12: o "carregou" espera a página ficar aberta (teste-toolbox-custo-kit.js prova quando) */
    const env = { window: win, Blob, JSON, Date, console, setTimeout: (f) => { espera.push(f); },
      navigator: { sendBeacon: (u, b) => { enviados.push(b); return true; } },
      fetch: async () => ({}),
      chrome: { runtime: { getManifest: () => ({ version: '2.1.26' }) }, storage: { local: { get: (k, cb) => cb({ tb_empresa: 'amb' }), set() {} } } } };
    vm.createContext(env); vm.runInContext(sinal, env);
    win.tbSinalDeVida('nf', 'carregou'); espera.forEach((f) => f()); win.tbSinalDeVida('nf');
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

  /* ═══ E — o aviso falso (o módulo do nosso site) e o aviso velho (fora de uso) ═══ */
  assert.deepStrictEqual([C.DIAS_MUDO, C.DIAS_FORA_DE_USO, C.SITIO_PROPRIO], [7, 21, ['devolucoes']]);
  const comDias = (estado) => { fs.writeFileSync(arq, JSON.stringify(estado)); return C.mudos().map((m) => m.modulo + ':' + m.empresa + ':' + m.tipo + ':' + m.dias).sort(); };
  const calado = (modulo, empresa, dias) => ({ [modulo + ':' + empresa]: rotina({ modulo, empresa, ultimo: iso(agora - dias * D - H), ultimoMontou: iso(agora - dias * D - H) }) });
  /* 27/12 — o dono: "Pq fica mostrando extensao quebrada" (devolucoes/amb). Até a 2.1.48 o módulo só confirmava ao emitir uma NF: dali, o "carregou" não prova quebra */
  { const dev = (versao, modulo) => comDias({ x: rotina({ modulo: modulo || 'devolucoes', empresa: 'amb', versao, ultimo: iso(agora - 12 * D), ultimoMontou: iso(agora - 12 * D), ultimoCarregouAlvo: iso(agora - H) }) });
    assert.deepStrictEqual(['2.1.48', '2.1.9', '2.0.99', '1.9', '', null, undefined].map((v) => dev(v)), [[], [], [], [], [], [], []], 'Toolbox antiga: não é quebra');
    assert.deepStrictEqual(['2.1.49', '2.1.50', '2.2', '2.2.0', '3'].map((v) => dev(v).length), [1, 1, 1, 1, 1], 'da 2.1.49 em diante, é'); assert.deepStrictEqual(dev('2.1.30', 'nf'), ['nf:amb:quebra:12'], 'os outros módulos seguem como eram'); }
  /* o caso do dono: devolucoes/amb calado (ninguém abre o painel no navegador da AMB) e mm/girassol parado há muito (férias) */
  assert.deepStrictEqual(comDias(Object.assign({}, calado('devolucoes', 'amb', 12), calado('mm', 'girassol', 40))), [],
    'o caso do dono: o silêncio do Devoluções (o nosso site) e o módulo parado há 40 dias NÃO vão pra barra (antes: "Extensão sem sinal: devolucoes/amb, mm/girassol")');
  /* o silêncio dos outros: de 7 a 21 dias */
  assert.deepStrictEqual([comDias(calado('mm', 'girassol', 6)), comDias(calado('mm', 'girassol', 7)), comDias(calado('mm', 'girassol', 21)), comDias(calado('mm', 'girassol', 22))],
    [[], ['mm:girassol:silencio:7'], ['mm:girassol:silencio:21'], []], 'o silêncio alerta do 7º ao 21º dia; no 22º o módulo é dado como fora de uso');
  /* o Devoluções calado não alerta com dia nenhum — mas a QUEBRA dele (a página abriu e a ponte não respondeu) continua */
  assert.deepStrictEqual([comDias(calado('devolucoes', 'amb', 7)), comDias(calado('devolucoes', 'good', 21)), comDias(calado('devolucoes', 'girassol', 90))], [[], [], []], 'o silêncio do módulo do nosso site nunca alerta');
  assert.deepStrictEqual(comDias({ 'devolucoes:amb': rotina({ modulo: 'devolucoes', empresa: 'amb', versao: '2.1.49', ultimo: iso(agora - 12 * D), ultimoMontou: iso(agora - 12 * D), ultimoCarregouAlvo: iso(agora - H) }) }), ['devolucoes:amb:quebra:12'],
    'a quebra do Devoluções continua acusando no mesmo dia');
  /* a quebra não tem prazo de validade por causa do silêncio: módulo parado há 40 dias que abriu hoje e não montou = quebra */
  assert.deepStrictEqual(comDias({ 'nf:girassol': rotina({ modulo: 'nf', empresa: 'girassol', ultimo: iso(agora - 40 * D), ultimoMontou: iso(agora - 40 * D), ultimoCarregouAlvo: iso(agora - H) }) }), ['nf:girassol:quebra:40']);
  /* o diagnóstico marca o fora de uso (e só ele) e diz as regras */
  { fs.writeFileSync(arq, JSON.stringify(Object.assign({}, calado('mm', 'girassol', 40), calado('nf', 'amb', 21), calado('fragil', 'good', 2), { '_extensao:amb': { extensao: true, empresa: 'amb', ultimo: iso(agora - 60 * D) },
      'esteira:good': { modulo: 'esteira', empresa: 'good', dias: ['2026-11-01'], visto: 1, ultimo: iso(agora - 60 * D) } })));
    const ec2 = C.estadoCompleto();
    assert.deepStrictEqual([Object.fromEntries(ec2.modulos.map((m) => [m.chave, m.foraDeUso])), ec2.regras],
      [{ 'mm:girassol': true, 'nf:amb': false, 'fragil:good': false, '_extensao:amb': false, 'esteira:good': false }, { DIAS_PADRAO: 3, DIAS_MUDO: 7, DIAS_FORA_DE_USO: 21, SITIO_PROPRIO: ['devolucoes'], LEITURA_COM_SESSAO: ['mm'] }],
      'o diagnóstico diz quem está fora de uso (com rotina e mais de 21 dias) — o batimento da extensão e o módulo sem rotina não'); }
  /* voltou a aparecer: volta a ser vigiado (o sinal de PRODUÇÃO — registrar — e o silêncio de novo) */
  fs.writeFileSync(arq, JSON.stringify(calado('mm', 'girassol', 40)));
  assert.strictEqual(C.registrar('mm', 'girassol', '2.1.33', 'montou'), true);
  assert.deepStrictEqual([C.mudos(), C.estadoCompleto().modulos[0].foraDeUso], [[], false], 'voltou a aparecer: nem alerta, nem fora de uso');
  { const e3 = ler(); e3['mm:girassol'].ultimo = e3['mm:girassol'].ultimoMontou = iso(agora - 9 * D); fs.writeFileSync(arq, JSON.stringify(e3));
    assert.deepStrictEqual(C.mudos().map((m) => m.tipo + ':' + m.dias), ['silencio:9'], 'e, se parar de novo, o silêncio volta a alertar'); }

  /* ═══ F — a rota do alerta manda o tipo, e a BARRA de produção diz o que é ═══ */
  const linhaAlerta = (() => { const i = idx.indexOf("if (path === '/diagnostico/modulos/alerta') {"), f = idx.indexOf('\n  }', i); assert.ok(i >= 0 && f > i, 'não achei a rota do alerta no index.js');
    const m = /return json\(res, 200, (\{ alerta:[^\n]+\})\);/.exec(idx.slice(i, f)); assert.ok(m, 'não achei a resposta da rota do alerta'); return m[1]; })();
  const respostaDaRota = (estado) => { fs.writeFileSync(arq, JSON.stringify(estado)); return new Function('m', 'canario', 'return ' + linhaAlerta + ';')(C.mudos(), C); };
  const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
  const barra = async (alerta) => {
    const filhos = [];
    const elem = () => { const e = { style: {}, dataset: {}, _a: {}, children: [], setAttribute(k, v) { e._a[k] = v; }, getAttribute: (k) => e._a[k], appendChild(c) { e.children.push(c); filhos.push(c); return c; }, addEventListener() {}, insertBefore(c) { e.children.push(c); return c; }, parentNode: null, nextSibling: null }; return e; };
    const body = elem(); body.firstChild = null;
    const doc = { createElement: elem, getElementById: () => null, body, readyState: 'complete', addEventListener() {}, currentScript: { src: '', dataset: {} }, querySelector: () => null, querySelectorAll: () => [] };
    const win = { location: { pathname: '/amb-checkout-offline/painel', origin: 'https://x' } };
    const env = { window: win, document: doc, URL, console, fetch: async (u) => ({ json: async () => (/modulos\/alerta$/.test(u) ? alerta : { alerta: false }) }) };
    vm.createContext(env); vm.runInContext(nav, env);
    for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok));
    return filhos.filter((c) => /^⚠️ (Extensão|Sem leitura)/.test(String(c.textContent || ''))).map((c) => (c.style.cssText ? { texto: c.textContent, dica: c.title, cor: /background:(#[0-9a-f]+)/.exec(c.style.cssText)[1] } : { texto: c.textContent, dica: filhos[filhos.indexOf(c) + 1].textContent, cor: 'pequeno' }));   /* 26/12: o que não é quebra fica dentro de um ⚠️ pequeno (b = o aviso, span = o que fazer) */
  };
  /* silêncio: "sem uso", com os dias de cada um — e a dica diz que some sozinho */
  let rr = respostaDaRota(Object.assign({}, calado('mm', 'girassol', 9), calado('nf', 'amb', 14), calado('devolucoes', 'amb', 12)));
  assert.deepStrictEqual([rr.alerta, rr.mudos, rr.some_em_dias], [true, [{ modulo: 'mm', empresa: 'girassol', dias: 9, tipo: 'silencio' }, { modulo: 'nf', empresa: 'amb', dias: 14, tipo: 'silencio' }], 21], 'a rota manda o tipo e os dias (e o Devoluções calado não vai)');
  let bb = await barra(rr);
  assert.deepStrictEqual([bb.length, bb[0].texto, bb[0].cor], [1, '⚠️ Extensão sem uso: Madeira Madeira/girassol (9 dias), nf/amb (14 dias)', 'pequeno'], 'a barra diz "sem uso" e há quantos dias (antes: "Extensão sem sinal: …", sem os dias)');
  assert.ok(/férias/.test(bb[0].dica) && /depois de 21 dias/.test(bb[0].dica), 'a dica explica e diz quando some: ' + bb[0].dica);
  /* quebra: "QUEBRADA" (o tipo chega) — e ela passa na frente do silêncio */
  rr = respostaDaRota(Object.assign({}, calado('mm', 'girassol', 9), { 'nf:amb': rotina({ modulo: 'nf', empresa: 'amb', ultimo: iso(agora - 20 * H), ultimoMontou: iso(agora - 20 * H), ultimoCarregouAlvo: iso(agora - H) }) }));
  bb = await barra(rr);
  assert.deepStrictEqual([bb.length, bb[0].texto, bb[0].cor, /não conseguiu aparecer/.test(bb[0].dica)], [1, '⚠️ Extensão QUEBRADA: nf/amb', '#c2410c', true], 'a quebra aparece com o nome dela (antes a rota não mandava o tipo: saía "sem sinal")');
  assert.deepStrictEqual(rr.mudos.map((m) => m.desde), [undefined, iso(agora - H)], '27/12: a quebra leva a abertura que falhou (o OK da barra vale pra ela); o silêncio, não');
  /* nada a avisar: nada na barra */
  assert.deepStrictEqual(await barra(respostaDaRota(Object.assign({}, calado('devolucoes', 'amb', 12), calado('mm', 'girassol', 40)))), [], 'o caso do dono: a barra fica sem o aviso');

  /* ═══ G — o painel do Madeira aberto SEM LOGIN não é "QUEBRADA" ═══ */
  assert.deepStrictEqual(Object.keys(C.LEITURA_COM_SESSAO), ['mm']);
  const abriuENaoMontou = (modulo, empresa, diasParado, haHoras) => ({ [modulo + ':' + empresa]: rotina({ modulo, empresa, ultimo: iso(agora - diasParado * D), ultimoMontou: iso(agora - diasParado * D), ultimoCarregouAlvo: iso(agora - haHoras * H) }) });
  /* o caso do dono: a Girassol de férias (o mm parado há 9 dias), o painel do Madeira aberto hoje, sem leitura */
  fs.writeFileSync(arq, JSON.stringify(abriuENaoMontou('mm', 'girassol', 9, 1)));
  let mg = C.mudos();
  assert.deepStrictEqual(mg.map((m) => [m.modulo, m.empresa, m.tipo, m.dias]), [['mm', 'girassol', 'sem_leitura', 9]], 'o caso do dono: o mm que abriu e não leu NÃO é "quebra" (antes: tipo quebra → "Extensão QUEBRADA: mm/girassol")');
  assert.ok(/não leu os lotes/.test(mg[0].detalhe) && /logado/.test(mg[0].detalhe) && /VPN/.test(mg[0].detalhe), 'e o detalhe diz o que conferir: ' + mg[0].detalhe);
  /* os outros módulos, no mesmo estado: quebra, como sempre (e o detalhe de sempre) */
  for (const outro of ['nf', 'fragil', 'respostas', 'esteira', 'devolucoes']) {
    const est = abriuENaoMontou(outro, 'good', 9, 1); for (const r of Object.values(est)) r.versao = '2.1.49';   /* (27/12: o Devoluções só prova a partir dela) */
    fs.writeFileSync(arq, JSON.stringify(est));
    assert.deepStrictEqual(C.mudos().map((m) => [m.tipo, m.detalhe]), [['quebra', 'a página abriu e o módulo não conseguiu aparecer']], outro + ': abriu e não montou continua sendo QUEBRA');
  }
  /* (um nome de módulo que coincide com coisa herdada de todo objeto não vira "sem leitura" por engano) */
  fs.writeFileSync(arq, JSON.stringify(abriuENaoMontou('toString', 'good', 9, 1)));
  assert.deepStrictEqual(C.mudos().map((m) => [m.tipo, m.detalhe]), [['quebra', 'a página abriu e o módulo não conseguiu aparecer']]);
  /* as mesmas réguas da quebra valem pro "sem leitura": o que nunca leu (com rotina) acusa, sem rotina não; a corrida de
     milissegundos não acusa; passou de um dia, cai pro silêncio */
  fs.writeFileSync(arq, JSON.stringify({ 'mm:good': rotina({ modulo: 'mm', empresa: 'good', ultimo: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) }) }));
  assert.deepStrictEqual(C.mudos().map((m) => m.tipo), ['sem_leitura'], 'o mm com rotina que abriu e nunca leu: sem leitura');
  fs.writeFileSync(arq, JSON.stringify({ 'mm:good': { modulo: 'mm', empresa: 'good', dias: ['2026-11-01'], visto: 1, ultimo: iso(agora - 2 * D), ultimoMontou: iso(agora - 2 * D), ultimoCarregouAlvo: iso(agora - H) } }));
  assert.deepStrictEqual(C.mudos(), [], 'sem rotina: nada');
  fs.writeFileSync(arq, JSON.stringify({ 'mm:good': rotina({ modulo: 'mm', empresa: 'good', ultimo: iso(agora - H), ultimoMontou: iso(agora - H), ultimoCarregouAlvo: iso(agora - H + 500) }) }));
  assert.deepStrictEqual(C.mudos(), [], 'o mm que leu AGORA (o "carregou" da mesma abertura chegou meio segundo depois): nada');
  fs.writeFileSync(arq, JSON.stringify(abriuENaoMontou('mm', 'girassol', 9, 49)));
  assert.deepStrictEqual(C.mudos().map((m) => m.tipo + ':' + m.dias), ['silencio:9'], 'o painel aberto há mais de 2 dias, sem abrir de novo: volta a ser só "sem uso"');
  fs.writeFileSync(arq, JSON.stringify(abriuENaoMontou('mm', 'girassol', 40, 49)));
  assert.deepStrictEqual(C.mudos(), [], '…e, parado há mais de 21 dias, sai da barra');
  /* leu de novo (o sinal de PRODUÇÃO — registrar): some na hora */
  fs.writeFileSync(arq, JSON.stringify(abriuENaoMontou('mm', 'girassol', 9, 1)));
  assert.strictEqual(C.registrar('mm', 'girassol', '2.1.33', 'montou'), true);
  assert.deepStrictEqual(C.mudos(), [], 'entrou no painel e a Toolbox leu os lotes: o aviso some');
  /* o diagnóstico diz quais módulos são assim */
  assert.deepStrictEqual(C.estadoCompleto().regras.LEITURA_COM_SESSAO, ['mm']);
  /* a ROTA manda o tipo, e a BARRA de produção diz "Sem leitura (login? VPN?)" — sem os dias, e com a dica do que fazer */
  rr = respostaDaRota(abriuENaoMontou('mm', 'girassol', 9, 1));
  assert.deepStrictEqual(rr.mudos, [{ modulo: 'mm', empresa: 'girassol', dias: 9, tipo: 'sem_leitura' }]);
  bb = await barra(rr);
  assert.deepStrictEqual([bb.length, bb[0].texto, bb[0].cor], [1, '⚠️ Sem leitura (login? VPN?): Madeira Madeira/girassol', 'pequeno'], 'a barra NÃO diz "QUEBRADA" pro Madeira sem leitura (o dono: "agora aparece assim: ⚠️ Extensão QUEBRADA: mm/girassol")');
  assert.ok(/sem login/.test(bb[0].dica) && /VPN/.test(bb[0].dica) && /some/.test(bb[0].dica) && !/não conseguiu aparecer/.test(bb[0].dica), 'e a dica diz o que conferir e que some: ' + bb[0].dica);
  /* a ordem: a quebra de verdade na frente; depois o "sem leitura"; o "sem uso" por último */
  rr = respostaDaRota(Object.assign({}, abriuENaoMontou('mm', 'girassol', 9, 1), abriuENaoMontou('nf', 'amb', 2, 1), calado('fragil', 'good', 10)));
  bb = await barra(rr);
  assert.deepStrictEqual([bb.length, bb[0].texto, bb[0].cor], [1, '⚠️ Extensão QUEBRADA: nf/amb', '#c2410c'], 'com uma quebra de verdade junto, é ela que aparece');
  rr = respostaDaRota(Object.assign({}, abriuENaoMontou('mm', 'girassol', 9, 1), calado('fragil', 'good', 10)));
  bb = await barra(rr);
  assert.deepStrictEqual([bb.length, bb[0].texto], [1, '⚠️ Sem leitura (login? VPN?): Madeira Madeira/girassol'], 'o "sem leitura" passa na frente do "sem uso" (e não leva os dias)');

  _fim = true;
  console.log('ok — canário dos módulos: a corrida de milissegundos e o Respostas fora da conversa não são quebra; quebra de verdade continua; a Toolbox 2.1.26 marca o carregou na página-alvo; o silêncio do módulo do nosso site não alerta, o dos outros alerta de 7 a 21 dias e depois sai da barra (fora de uso, no diagnóstico); a rota manda o tipo e a barra diz "sem uso" com os dias ou "QUEBRADA"; e o painel do Madeira aberto sem login é "sem leitura (login? VPN?)", não "QUEBRADA"');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
