'use strict';
/* scripts/teste-paginas-continuam.js — O TETO DE PÁGINAS NÃO CORTA MAIS PRA SEMPRE (22/12/2026 — auditoria do Codex de 12/2026,
   A057: "O teto de páginas corta pedidos antes do rodízio").
   As listas do Bling que alimentam o F1/F2 (pedidos por situação) e o F3 (NFs autorizadas) param num teto de páginas por
   rodada (a cota do Bling é da conta). O que ficava depois do teto NUNCA era visto — o rodízio dos fluxos gira dentro do que
   recebeu — e a lista voltava sem dizer que foi cortada. As funções DE PRODUÇÃO (lib/fiscal/bling-api), com a rede trocada:
   · o caso da ficha: 500 registros de outras situações e o 1º elegível na página 6 → a rodada seguinte CONTINUA e o alcança;
     a 1ª nota desejada na página 9 → idem;
   · o teto por rodada não sobe (nunca mais que MAX páginas por chamada);
   · a lista leva a `cobertura` ({ de, ate, completa, continua_em }) — inteira só quando começou na 1 e chegou ao fim;
   · chegou ao fim → a seguinte recomeça da página 1; janela de datas diferente → recomeça da 1; cada lista e cada empresa têm
     a sua marca; a página que falha não avança a marca. */
const assert = require('assert');
const Module = require('module');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

let responder = null; const pedidas = [];
const _load = Module._load;
Module._load = function (req) {
  if (req === 'node-fetch') return async (url) => {
    const u = new URL(url); const pag = Number(u.searchParams.get('pagina')); pedidas.push(u.pathname.replace('/Api/v3', '') + '#' + pag + (u.searchParams.get('idsSituacoes') ? '@' + u.searchParams.get('idsSituacoes') : ''));
    const r = responder(u, pag);
    if (r && r.erro) return { status: r.erro, ok: false, headers: { get: () => null }, text: async () => 'erro', json: async () => ({}) };
    return { status: 200, ok: true, headers: { get: () => null }, text: async () => JSON.stringify({ data: r }), json: async () => ({ data: r }) };
  };
  return _load.apply(this, arguments);
};
process.env.T_PAUSA = '0'; process.env.T_GETPAUSA = '0'; process.env.T_MP = '5'; process.env.T_MPN = '8'; process.env.T_SIT = '745122';
const { criarBlingApi } = require('../lib/fiscal/bling-api');
const nova = (rotulo) => criarBlingApi({ rotulo, envPausaMs: 'T_PAUSA', envGetPausaMs: 'T_GETPAUSA', envMaxPaginas: 'T_MP', envMaxPaginasNfe: 'T_MPN', envJanelaUltimosDias: 'T_JAN', envMeLojaIds: 'T_ME', envSituacaoAguardando: 'T_SIT' });
const logs = []; const real = { log: console.log, warn: console.warn, error: console.error };
console.log = () => {}; console.warn = (m) => logs.push(String(m)); console.error = () => {};
const cheia = (sit, base) => Array.from({ length: 100 }, (_, i) => ({ id: base + i, situacao: { id: sit } }));
const J = ['2026-12-07', '2026-12-22'];

(async () => {
  /* ═══ 1. pedidos: 500 registros de OUTRA situação (páginas 1 a 5 cheias) e o 1º elegível na página 6 ═══ */
  let api = nova('TESTE');
  responder = (u, pag) => (pag <= 5 ? cheia(15, pag * 1000) : pag === 6 ? [{ id: 6001, situacao: { id: 9 } }, { id: 6002, situacao: { id: 15 } }] : []);
  let l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.map((x) => x.split('#')[1].split('@')[0]), l.cobertura], [0, ['1', '2', '3', '4', '5'], { de: 1, ate: 5, completa: false, continua_em: 6 }],
    '1ª rodada: o teto de 5 páginas (não sobe), nada elegível, e a lista DIZ que foi cortada e onde continua');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 1 a 5.*continua na página 6/.test(m)), 'o log avisa o corte: ' + logs.join(' | '));
  assert.ok(!Object.keys(l).includes('cobertura') && JSON.stringify(l) === '[]', 'a cobertura não entra na lista (quem percorre a lista não muda)');
  pedidas.length = 0; logs.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.map((p) => p.id), pedidas.map((x) => x.split('#')[1].split('@')[0]), l.cobertura], [[6001], ['6'], { de: 6, ate: 6, completa: false, continua_em: null }],
    '2ª rodada: CONTINUA da página 6 e alcança o elegível (o caso da ficha); cobertura parcial (não começou da 1), sem continuação');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 6 a 6.*recomeça da página 1/.test(m)), 'o log diz que a próxima recomeça: ' + logs.join(' | '));
  pedidas.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([pedidas.map((x) => x.split('#')[1].split('@')[0]), l.cobertura.de], [['1', '2', '3', '4', '5'], 1], '3ª rodada: chegou ao fim na anterior → recomeça da página 1');

  /* a lista que cabe no teto: uma rodada só, cobertura COMPLETA e sem aviso */
  api = nova('TESTE'); pedidas.length = 0; logs.length = 0;
  responder = (u, pag) => (pag === 1 ? cheia(9, 1000) : [{ id: 2001, situacao: { id: 9 } }]);
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.length, l.cobertura, logs.filter((m) => /PARCIAL/.test(m))], [101, 2, { de: 1, ate: 2, completa: true, continua_em: null }, []], 'cabe no teto: inteira, sem aviso');
  pedidas.length = 0;
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas.map((x) => x.split('#')[1].split('@')[0]), ['1', '2'], 'e a rodada seguinte começa da 1 de novo');

  /* muitas páginas: 12 cheias + o fim na 13 — três rodadas veem TUDO, sem repetir nem pular */
  api = nova('TESTE');
  responder = (u, pag) => (pag <= 12 ? cheia(9, pag * 1000) : pag === 13 ? [{ id: 13001, situacao: { id: 9 } }] : []);
  const vistos = new Set(); const faixas = [];
  for (let r = 0; r < 3; r++) { l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]); faixas.push([l.cobertura.de, l.cobertura.ate, l.cobertura.continua_em]); for (const p of l) { assert.ok(!vistos.has(p.id), 'repetiu ' + p.id); vistos.add(p.id); } }
  assert.deepStrictEqual([faixas, vistos.size], [[[1, 5, 6], [6, 10, 11], [11, 13, null]], 1201], 'em três rodadas a janela inteira foi vista (1.201 pedidos), 5 páginas por vez');

  /* cada lista tem a sua marca (ATENDIDO × AGUARDANDO); a janela de datas diferente recomeça da 1; cada empresa a sua */
  api = nova('TESTE'); const outra = nova('OUTRA');
  responder = (u, pag) => cheia(Number(u.searchParams.get('idsSituacoes')), pag * 1000);
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  pedidas.length = 0; await api.getPedidosPorStatus('tk', 745122, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#1@745122', 'a outra situação começa da 1 (a marca é por lista)');
  pedidas.length = 0; await outra.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#1@9', 'a outra EMPRESA começa da 1 (a marca é por instância)');
  pedidas.length = 0; await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#6@9', 'a mesma lista, na mesma janela, continua da 6');
  pedidas.length = 0; l = await api.getPedidosPorStatus('tk', 9, '2026-12-08', '2026-12-23');
  assert.deepStrictEqual([pedidas[0], l.cobertura.de], ['/pedidos/vendas#1@9', 1], 'virou o dia (outra janela de datas): recomeça da página 1');

  /* a página que falha: a chamada estoura (como antes) e a marca NÃO avança */
  api = nova('TESTE');
  responder = (u, pag) => cheia(9, pag * 1000);
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);                       /* parou na 5 → continua na 6 */
  responder = (u, pag) => (pag === 7 ? { erro: 401 } : cheia(9, pag * 1000));
  await assert.rejects(() => api.getPedidosPorStatus('tk', 9, J[0], J[1]), /TOKEN_EXPIRADO/, 'a falha no meio estoura como antes');
  responder = (u, pag) => cheia(9, pag * 1000);
  pedidas.length = 0; await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#6@9', 'depois da falha, a rodada seguinte REFAZ a mesma faixa (da 6) — nada é pulado');

  /* ═══ 2. NFs autorizadas (F3): 800 notas nas páginas 1 a 8 e a 1ª desejada na página 9 ═══ */
  api = nova('TESTE'); pedidas.length = 0; logs.length = 0;
  responder = (u, pag) => (pag <= 8 ? Array.from({ length: 100 }, (_, i) => ({ id: pag * 1000 + i })) : pag === 9 ? [{ id: 9001 }] : []);
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.map((x) => x.split('#')[1]), l.cobertura], [800, ['1', '2', '3', '4', '5', '6', '7', '8'], { de: 1, ate: 8, completa: false, continua_em: 9 }], 'F3, 1ª rodada: o teto de 8 páginas, com o corte dito');
  assert.ok(logs.some((m) => /NFs autorizadas: cobertura PARCIAL.*páginas 1 a 8.*continua na página 9/.test(m)), 'o log do F3 avisa: ' + logs.join(' | '));
  pedidas.length = 0;
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([l.map((n) => n.id), pedidas.map((x) => x.split('#')[1]), l.cobertura], [[9001], ['9'], { de: 9, ate: 9, completa: false, continua_em: null }], 'F3, 2ª rodada: continua da 9 e alcança a nota (o caso da ficha)');
  pedidas.length = 0; l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([pedidas[0], l.cobertura.de], ['/nfe#1', 1], 'F3, 3ª rodada: recomeça da 1');
  /* a marca das NFs não se mistura com a dos pedidos */
  pedidas.length = 0; responder = (u, pag) => cheia(9, pag * 1000); await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#1@9', 'pedidos e notas: cada lista a sua marca');
  api = nova('TESTE'); responder = (u, pag) => (pag === 1 ? [{ id: 1 }] : []);
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual(l.cobertura, { de: 1, ate: 1, completa: true, continua_em: null }, 'F3 que cabe no teto: completa');

  /* ═══ 3. os fluxos levam a cobertura pro diagnóstico (/diagnostico/fluxos) ═══ */
  const fs = require('fs'), path = require('path');
  for (const [arq, n] of [['lib/fiscal/fluxos-pedidos.js', 2], ['girassol/fluxos.js', 2], ['lib/fiscal/nfe-ml-fluxo.js', 1]]) {
    const src = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
    assert.strictEqual(src.split('cobertura: lista.cobertura || null').length - 1, n, arq + ': o estado da rodada (F1/F2/F3) leva a cobertura da lista');
  }

  console.log = real.log; console.warn = real.warn; console.error = real.error; Module._load = _load;
  _fim = true;
  console.log('ok — listas do Bling do F1/F2/F3: o teto de páginas por rodada fica, a rodada seguinte continua de onde parou (o elegível da página 6 e a nota da página 9 são alcançados), a cobertura parcial é dita, e a marca é por lista, por empresa e por janela');
  process.exit(0);
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
