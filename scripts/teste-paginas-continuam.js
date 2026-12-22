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
   · (Codex #1460) a faixa de páginas só anda depois que o FLUXO deu a vez a todos os pedidos dela — pelos ids
     (`cobertura.rodadaFeita(idsAvaliados, idsDaFila)`, no fim da rodada que terminou): com 2.000 pedidos estáveis e lote
     de 60, os 2.000 têm a vez; o fluxo que não gira (o F3) não anda a faixa com nota sem vez; a rodada abortada não conta;
   · a última faixa fechada → recomeça da página 1; janela de datas diferente → recomeça da 1; cada lista e cada empresa têm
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
  const pags = () => pedidas.map((x) => x.split('#')[1].split('@')[0]);
  const ids = (l) => l.map((p) => p.id);
  const todos = (l) => l.cobertura.rodadaFeita(ids(l), ids(l));   /* a rodada deu a vez a toda a fila */
  /* ═══ 1. pedidos: 500 registros de OUTRA situação (páginas 1 a 5 cheias) e o 1º elegível na página 6 ═══ */
  let api = nova('TESTE');
  responder = (u, pag) => (pag <= 5 ? cheia(15, pag * 1000) : pag === 6 ? [{ id: 6001, situacao: { id: 9 } }, { id: 6002, situacao: { id: 15 } }] : []);
  let l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pags(), l.cobertura], [0, ['1', '2', '3', '4', '5'], { de: 1, ate: 5, completa: false, continua_em: 6 }],
    '1ª rodada: o teto de 5 páginas (não sobe), nada elegível, e a lista DIZ que foi cortada e onde continua');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 1 a 5.*continua na página 6/.test(m)), 'o log avisa o corte: ' + logs.join(' | '));
  assert.ok(!Object.keys(l).includes('cobertura') && JSON.stringify(l) === '[]' && JSON.stringify(l.cobertura) === '{"de":1,"ate":5,"completa":false,"continua_em":6}', 'a cobertura não entra na lista (quem percorre não muda) e vai limpa pro diagnóstico');
  assert.strictEqual(l.cobertura.rodadaFeita([], []), true, 'o fluxo não tinha ninguém pra processar nesta faixa: ela fecha');
  pedidas.length = 0; logs.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([ids(l), pags(), l.cobertura], [[6001], ['6'], { de: 6, ate: 6, completa: false, continua_em: null }],
    '2ª rodada: CONTINUA da página 6 e alcança o elegível (o caso da ficha); cobertura parcial (não começou da 1), sem continuação');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 6 a 6.*recomeça da página 1/.test(m)), 'o log diz que depois recomeça: ' + logs.join(' | '));
  assert.strictEqual(todos(l), true, 'o único pendente teve a vez: a faixa fecha');
  pedidas.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([pags(), l.cobertura.de], [['1', '2', '3', '4', '5'], 1], '3ª rodada: a última faixa fechou → recomeça da página 1');

  /* a lista que cabe no teto: uma faixa só, cobertura COMPLETA, sem aviso — e rodadaFeita não anda nada */
  api = nova('TESTE'); pedidas.length = 0; logs.length = 0;
  responder = (u, pag) => (pag === 1 ? cheia(9, 1000) : [{ id: 2001, situacao: { id: 9 } }]);
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.length, l.cobertura, logs.filter((m) => /PARCIAL/.test(m))], [101, 2, { de: 1, ate: 2, completa: true, continua_em: null }, []], 'cabe no teto: inteira, sem aviso');
  assert.deepStrictEqual([l.cobertura.rodadaFeita(ids(l).slice(0, 40), ids(l)), todos(l)], [false, false], 'lista inteira: nada a andar (nem quando todos tiveram a vez)');
  pedidas.length = 0;
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pags(), ['1', '2'], 'e a rodada seguinte começa da 1 de novo');

  /* ═══ (Codex #1460) A FAIXA SÓ ANDA DEPOIS QUE O FLUXO DEU A VEZ A TODOS DELA — pelos IDS, não por conta de lote ═══ */
  /* sem o fluxo avisar, a faixa NÃO anda (a mesma faixa volta) — é o que acontece na rodada que estoura no meio (token vencido) */
  api = nova('TESTE');
  responder = (u, pag) => cheia(9, pag * 1000);
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  pedidas.length = 0; l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([pags()[0], l.cobertura.de], ['1', 1], 'sem rodadaFeita a faixa não anda: a rodada abortada refaz a MESMA faixa');
  /* 500 na faixa, 60 por rodada em rodízio: fecha na 9ª (quando o último teve a vez), não antes */
  { const andou = []; for (let r = 0; r < 9; r++) { l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]); andou.push(l.cobertura.rodadaFeita(ids(l).slice(r * 60, r * 60 + 60), ids(l))); }
    assert.deepStrictEqual(andou, [false, false, false, false, false, false, false, false, true], 'a faixa espera todos terem a vez: ' + andou);
    pedidas.length = 0; l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.deepStrictEqual([pags()[0], l.cobertura.de, l.cobertura.ate], ['6', 6, 10], 'e aí continua da página 6'); }
  /* O CASO DO F3 (Codex #1460): o fluxo que NÃO gira — toda rodada avalia as MESMAS 60 (as mais novas e as mais antigas) de 800
     pendentes que não se resolvem. Contando "60 por rodada" a faixa andava em 14 rodadas com 740 notas sem vez; pelos ids, fica */
  { const a4 = nova('TESTE'); const rr = [];
    for (let r = 0; r < 20; r++) { const x = await a4.getPedidosPorStatus('tk', 9, J[0], J[1]); rr.push(x.cobertura.rodadaFeita(ids(x).slice(0, 50).concat(ids(x).slice(-10)), ids(x))); }
    assert.ok(rr.every((v) => v === false), 'as mesmas 60 de 500, vinte rodadas: 440 seguem sem vez — a faixa NÃO anda: ' + rr);
    /* ...e quando as improdutivas saem da fila (a espera delas) e as outras entram no lote, todas acabam tendo a vez */
    let fila = ids(await a4.getPedidosPorStatus('tk', 9, J[0], J[1])), fechou = false, n = 0;
    while (!fechou && n < 30) { const x = await a4.getPedidosPorStatus('tk', 9, J[0], J[1]); const lote = fila.slice(0, 60); fechou = x.cobertura.rodadaFeita(lote, fila); fila = fila.slice(60); n++; }
    assert.ok(fechou && n <= 9, 'com as avaliadas saindo da fila, a faixa fecha quando a fila esvazia: ' + n); }
  /* a válvula: o fluxo que NUNCA chega em alguém não prende o resto da lista pra sempre — anda, com aviso */
  { const a5 = nova('TESTE'); logs.length = 0; let n = 0, fechou = false;
    while (!fechou && n < 200) { const x = await a5.getPedidosPorStatus('tk', 9, J[0], J[1]); fechou = x.cobertura.rodadaFeita(ids(x).slice(0, 60), ids(x)); n++; }
    assert.deepStrictEqual([fechou, n], [true, 3 * Math.ceil(500 / 60) + 10], 'a válvula: 3 voltas da fila + 10 rodadas (37) e a faixa anda');
    assert.ok(logs.some((m) => /lista pedidos:9: a faixa das páginas 1 a 5 andou depois de 37 rodadas com 440 da fila ainda sem vez/.test(m)), 'e o log diz: ' + logs.filter((m) => /andou depois/.test(m)).join(' | ')); }
  /* a fila que CRESCE no meio da faixa (entraram pedidos): os novos também precisam da vez */
  { const a2 = nova('TESTE'); let x = await a2.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.strictEqual(x.cobertura.rodadaFeita(ids(x).slice(0, 499), ids(x).slice(0, 499)), true, 'controle: 499 de 499');
    const a6 = nova('TESTE'); x = await a6.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.strictEqual(x.cobertura.rodadaFeita(ids(x).slice(0, 100), ids(x).slice(0, 100).concat([777001])), false, 'entrou um pedido novo na fila que ainda não teve a vez: não fecha');
    x = await a6.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.strictEqual(x.cobertura.rodadaFeita([777001], ids(x).slice(0, 100).concat([777001])), true, 'ele teve a vez: fecha (os outros já tinham tido — a peça lembra)'); }
  /* o id em número ou em texto é o mesmo pedido */
  { const a7 = nova('TESTE'); const x = await a7.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.strictEqual(x.cobertura.rodadaFeita(ids(x).map(String), ids(x)), true, 'id em texto × número'); }
  /* a cobertura velha (de uma faixa que já andou) não anda a faixa nova de novo */
  { const a8 = nova('TESTE'); const velha = await a8.getPedidosPorStatus('tk', 9, J[0], J[1]); todos(velha);
    const nv = await a8.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.deepStrictEqual([nv.cobertura.de, velha.cobertura.rodadaFeita([], [])], [6, false], 'a cobertura de uma faixa passada não mexe na atual');
    pedidas.length = 0; await a8.getPedidosPorStatus('tk', 9, J[0], J[1]); assert.strictEqual(pags()[0], '6'); }

  /* O CASO DO CODEX (F1/F2): 2.000 pedidos estáveis, faixas de 500, lote de 60 — o seletor de lote DE PRODUÇÃO (loteRodizio, o do F1;
     o F2 usa a mesma conta) com o cursor que soma o lote a cada rodada: TODO pedido tem a vez */
  { const { loteRodizio } = require('../lib/fiscal/fluxos-etiqueta');
    api = nova('TESTE');
    responder = (u, pag) => (pag <= 20 ? cheia(9, pag * 1000) : []);
    const vez = new Map(); let cursor = 0; const faixas = [];
    for (let r = 0; r < 60; r++) {
      l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
      if (!faixas.length || faixas[faixas.length - 1] !== l.cobertura.de) faixas.push(l.cobertura.de);
      const lote = loteRodizio(l, 60, cursor);
      for (const p of lote) vez.set(p.id, (vez.get(p.id) || 0) + 1);
      cursor += 60;
      l.cobertura.rodadaFeita(ids(lote), ids(l));
    }
    assert.deepStrictEqual(faixas.slice(0, 6), [1, 6, 11, 16, 21, 1], 'as faixas em ordem, cada uma até todos terem a vez, e de volta à 1: ' + faixas);
    assert.strictEqual(vez.size, 2000, 'os 2.000 pedidos tiveram a vez (com a página andando sozinha a cada rodada, 200 dos primeiros 500 nunca tinham): ' + vez.size); }

  /* muitas páginas: 12 cheias + o fim na 13 — três faixas veem TUDO, sem repetir nem pular */
  api = nova('TESTE');
  responder = (u, pag) => (pag <= 12 ? cheia(9, pag * 1000) : pag === 13 ? [{ id: 13001, situacao: { id: 9 } }] : []);
  const vistos = new Set(); const faixas = [];
  for (let r = 0; r < 3; r++) { l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]); faixas.push([l.cobertura.de, l.cobertura.ate, l.cobertura.continua_em]); for (const p of l) { assert.ok(!vistos.has(p.id), 'repetiu ' + p.id); vistos.add(p.id); } todos(l); }
  assert.deepStrictEqual([faixas, vistos.size], [[[1, 5, 6], [6, 10, 11], [11, 13, null]], 1201], 'em três faixas a janela inteira foi vista (1.201 pedidos), 5 páginas por vez');

  /* cada lista tem a sua marca (ATENDIDO × AGUARDANDO); a janela de datas diferente recomeça da 1; cada empresa a sua */
  api = nova('TESTE'); const outra = nova('OUTRA');
  responder = (u, pag) => cheia(Number(u.searchParams.get('idsSituacoes')), pag * 1000);
  todos(await api.getPedidosPorStatus('tk', 9, J[0], J[1]));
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
  todos(await api.getPedidosPorStatus('tk', 9, J[0], J[1]));   /* fechou a 1ª faixa → a próxima é a 6 */
  responder = (u, pag) => (pag === 7 ? { erro: 401 } : cheia(9, pag * 1000));
  await assert.rejects(() => api.getPedidosPorStatus('tk', 9, J[0], J[1]), /TOKEN_EXPIRADO/, 'a falha no meio estoura como antes');
  responder = (u, pag) => cheia(9, pag * 1000);
  pedidas.length = 0; await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#6@9', 'depois da falha, a rodada seguinte REFAZ a mesma faixa (da 6) — nada é pulado');

  /* ═══ 2. NFs autorizadas (F3): 800 notas nas páginas 1 a 8 e a 1ª desejada na página 9 ═══ */
  api = nova('TESTE'); pedidas.length = 0; logs.length = 0;
  responder = (u, pag) => (pag <= 8 ? Array.from({ length: 100 }, (_, i) => ({ id: pag * 1000 + i })) : pag === 9 ? [{ id: 9001 }] : []);
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.map((x) => x.split('#')[1]), l.cobertura], [800, ['1', '2', '3', '4', '5', '6', '7', '8'], { de: 1, ate: 8, completa: false, continua_em: 9 }], 'F3, 1ª faixa: o teto de 8 páginas, com o corte dito');
  assert.ok(logs.some((m) => /NFs autorizadas: cobertura PARCIAL.*páginas 1 a 8.*continua na página 9/.test(m)), 'o log do F3 avisa: ' + logs.join(' | '));
  assert.strictEqual(l.cobertura.rodadaFeita([], []), true, 'nenhuma pendente nesta faixa (todas já resolvidas): fecha');
  pedidas.length = 0;
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([ids(l), pedidas.map((x) => x.split('#')[1]), l.cobertura], [[9001], ['9'], { de: 9, ate: 9, completa: false, continua_em: null }], 'F3, faixa seguinte: continua da 9 e alcança a nota (o caso da ficha)');
  todos(l);
  pedidas.length = 0; l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([pedidas[0], l.cobertura.de], ['/nfe#1', 1], 'F3: depois da última faixa, recomeça da 1');
  /* a marca das NFs não se mistura com a dos pedidos */
  todos(l);
  pedidas.length = 0; responder = (u, pag) => cheia(9, pag * 1000); await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#1@9', 'pedidos e notas: cada lista a sua marca');
  api = nova('TESTE'); responder = (u, pag) => (pag === 1 ? [{ id: 1 }] : []);
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual(l.cobertura, { de: 1, ate: 1, completa: true, continua_em: null }, 'F3 que cabe no teto: completa');

  /* ═══ 3. os fluxos levam a cobertura pro diagnóstico e avisam, no FIM da rodada, QUEM teve a vez e a fila DELES ═══ */
  const fs = require('fs'), path = require('path');
  for (const [arq, n] of [['lib/fiscal/fluxos-pedidos.js', 2], ['girassol/fluxos.js', 2], ['lib/fiscal/nfe-ml-fluxo.js', 1]]) {
    const src = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
    assert.strictEqual(src.split('cobertura: lista.cobertura || null').length - 1, n, arq + ': o estado da rodada (F1/F2/F3) leva a cobertura da lista');
    assert.strictEqual(src.split('.cobertura.rodadaFeita(').length - 1, n, arq + ': um aviso por fluxo');
    if (n === 2) {
      for (const f of ['F1', 'F2']) {
        const iLaco = src.indexOf("    _vez" + f + ".push(p.id);"), iAviso = src.indexOf("if (lista.cobertura && _trava.vigente('" + f + "')) lista.cobertura.rodadaFeita(_vez" + f + ", " + (f === 'F1' ? '_pendF1' : '_lista2') + ".map((x) => x.id));"), iFim = src.indexOf("  _trava.anotar('" + f + "', { movidos");
        assert.ok(iLaco > 0 && iAviso > iLaco && iFim > iAviso && iFim - iAviso < 400, arq + ' ' + f + ': quem teve a vez é anotado no laço, e o aviso sai no FIM da rodada (não na escolha do lote), só se a rodada ainda é a vigente');
        assert.ok(src.slice(src.lastIndexOf('for (const p of batch) {', iLaco), iLaco).includes("if (!_trava.vigente('" + f + "'))"), arq + ' ' + f + ': a vez só conta depois da conferência da trava');
      }
    } else {
      const iLaco = src.indexOf('    _vezF3.push(nfeId);'), iAviso = src.indexOf('  if (lista.cobertura) lista.cobertura.rodadaFeita(_vezF3, pendentes.map((x) => x.id));\n  _trava.anotar(\'F3\','), iEnvios = src.indexOf('enviadas=${enviadas} | sem-pendência');
      assert.ok(iLaco > 0 && iEnvios > iLaco && iAviso > iEnvios, arq + ': o F3 avisa no FIM da rodada, com as notas que tiveram a vez e as pendentes');
    }
  }

  /* ═══ 4. (Codex #1460) os fluxos DE PRODUÇÃO (F1 e F2 da lib): o token vence no detalhe do 1º pedido → a rodada estoura SEM
     avisar; o token é renovado e a rodada refeita lê a MESMA faixa e, chegando ao fim, avisa quem teve a vez e a fila ═══ */
  for (const fluxo of ['F1', 'F2']) {
    const x = 'CONF_NENHUM_' + fluxo; const avisos = []; const lidas = []; let detalhes = 0;
    const SIT = fluxo === 'F1' ? 9 : 7;
    const lista = () => { const L = [{ id: 501, numero: 1, situacao: { id: SIT } }, { id: 502, numero: 2, situacao: { id: SIT } }];
      Object.defineProperty(L, 'cobertura', { enumerable: false, value: { de: 1, ate: 5, completa: false, continua_em: 6, rodadaFeita: (lote, fila) => { avisos.push([lote.slice(), fila.slice()]); return false; } } });
      lidas.push(L); return L; };
    const fl = require('../lib/fiscal/fluxos-pedidos').criarFluxosPedidos({ rotulo: 'pag' + fluxo, envMaxPedidosF1: x, envMaxPedidosF2: x, envF1RemoveMax: x, envF1RemoveEsperaMin: x,
      pecas: { tokenManager: { garantirToken: async () => 'velho', renovarToken: async () => 'novo' }, mlTokenManager: { garantirTokenML: async () => 'tm' }, mlApi: { getShipmentInfo: async () => null, getShipmentSubstatus: async () => null },
        blingApi: { getPeriodo: () => ({ inicial: J[0], final: J[1] }), SITUACAO_ATENDIDO: 9, SITUACAO_AGUARDANDO: 7, getPedidosPorStatus: async () => lista(), isMercadoEnviosPorLoja: () => true,
          getPedidoDetalhe: async (tk, id) => { detalhes++; if (tk === 'velho') throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 }); return { id, situacao: { id: 15 } }; },   /* com o token novo: o pedido já saiu da situação — nada a mover */
          getCodigoRastreio: () => null, alterarSituacao: async () => { throw new Error('não era pra mover'); }, gerarNFeDoPedido: async () => ({ ok: false }),
          jaProcessado: () => false, marcarProcessado: () => {}, limparMemoriaAntiga: () => {} } } });
    await (fluxo === 'F1' ? fl.rotinaExpediente() : fl.rotinaManha());
    assert.strictEqual(lidas.length, 2, fluxo + ': o token venceu no detalhe → a rodada foi refeita (a lista lida duas vezes): ' + lidas.length);
    assert.deepStrictEqual(avisos.map((v) => v.map((w) => w.slice().sort())), [[[501, 502], [501, 502]]], fluxo + ': a rodada que ESTOUROU não avisou nada; a que terminou avisou UMA vez, no fim, com quem teve a vez e a fila: ' + JSON.stringify(avisos));
    assert.ok(detalhes >= 3, fluxo + ': o detalhe foi pedido de novo pros mesmos pedidos');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(fl.estadoFluxos()[fluxo].ultimo.cobertura)), { de: 1, ate: 5, completa: false, continua_em: 6 }, fluxo + ': a cobertura sai no estado da rodada (/diagnostico/fluxos): ' + JSON.stringify(fl.estadoFluxos()[fluxo]));
  }

  console.log = real.log; console.warn = real.warn; console.error = real.error; Module._load = _load;
  _fim = true;
  console.log('ok — listas do Bling do F1/F2/F3: o teto de páginas por rodada fica, a lista anda por faixas (o elegível da página 6 e a nota da página 9 são alcançados), a faixa só anda quando o rodízio do fluxo deu a vez a todos (2.000 pedidos: todos têm a vez), a cobertura parcial é dita, e a marca é por lista, por empresa e por janela');
  process.exit(0);
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
