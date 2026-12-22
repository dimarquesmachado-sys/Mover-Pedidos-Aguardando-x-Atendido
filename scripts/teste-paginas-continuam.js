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
   · (Codex #1460) a faixa de páginas só anda depois que o rodízio do FLUXO deu a vez a todos os pedidos dela
     (`cobertura.rodadaFeita(lote, fila)`): com 2.000 pedidos estáveis e lote de 60, os 2.000 têm a vez;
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
  /* ═══ 1. pedidos: 500 registros de OUTRA situação (páginas 1 a 5 cheias) e o 1º elegível na página 6 ═══ */
  let api = nova('TESTE');
  responder = (u, pag) => (pag <= 5 ? cheia(15, pag * 1000) : pag === 6 ? [{ id: 6001, situacao: { id: 9 } }, { id: 6002, situacao: { id: 15 } }] : []);
  let l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pags(), l.cobertura], [0, ['1', '2', '3', '4', '5'], { de: 1, ate: 5, completa: false, continua_em: 6 }],
    '1ª rodada: o teto de 5 páginas (não sobe), nada elegível, e a lista DIZ que foi cortada e onde continua');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 1 a 5.*continua na página 6/.test(m)), 'o log avisa o corte: ' + logs.join(' | '));
  assert.ok(!Object.keys(l).includes('cobertura') && JSON.stringify(l) === '[]' && JSON.stringify(l.cobertura) === '{"de":1,"ate":5,"completa":false,"continua_em":6}', 'a cobertura não entra na lista (quem percorre não muda) e vai limpa pro diagnóstico');
  assert.strictEqual(l.cobertura.rodadaFeita(40, 0), true, 'o fluxo não tinha nada pra processar nesta faixa: ela fecha');
  pedidas.length = 0; logs.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.map((p) => p.id), pags(), l.cobertura], [[6001], ['6'], { de: 6, ate: 6, completa: false, continua_em: null }],
    '2ª rodada: CONTINUA da página 6 e alcança o elegível (o caso da ficha); cobertura parcial (não começou da 1), sem continuação');
  assert.ok(logs.some((m) => /cobertura PARCIAL.*páginas 6 a 6.*recomeça da página 1/.test(m)), 'o log diz que depois recomeça: ' + logs.join(' | '));
  assert.strictEqual(l.cobertura.rodadaFeita(40, 1), true, 'o único pendente coube na rodada: a faixa fecha');
  pedidas.length = 0;
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([pags(), l.cobertura.de], [['1', '2', '3', '4', '5'], 1], '3ª rodada: a última faixa fechou → recomeça da página 1');

  /* a lista que cabe no teto: uma faixa só, cobertura COMPLETA, sem aviso — e rodadaFeita não anda nada */
  api = nova('TESTE'); pedidas.length = 0; logs.length = 0;
  responder = (u, pag) => (pag === 1 ? cheia(9, 1000) : [{ id: 2001, situacao: { id: 9 } }]);
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([l.length, pedidas.length, l.cobertura, logs.filter((m) => /PARCIAL/.test(m))], [101, 2, { de: 1, ate: 2, completa: true, continua_em: null }, []], 'cabe no teto: inteira, sem aviso');
  assert.deepStrictEqual([l.cobertura.rodadaFeita(40, 101), l.cobertura.rodadaFeita(1000, 101)], [false, false], 'lista inteira: nada a andar (nem quando tudo cabe na rodada)');
  pedidas.length = 0;
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pags(), ['1', '2'], 'e a rodada seguinte começa da 1 de novo');

  /* ═══ (Codex #1460) A FAIXA SÓ ANDA DEPOIS QUE O RODÍZIO DO FLUXO DEU A VEZ A TODOS DELA ═══ */
  /* sem o fluxo avisar, a faixa NÃO anda (a mesma faixa volta) */
  api = nova('TESTE');
  responder = (u, pag) => cheia(9, pag * 1000);
  await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  pedidas.length = 0; l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual([pags()[0], l.cobertura.de], ['1', 1], 'sem rodadaFeita a faixa não anda');
  /* 500 pendentes na faixa, lote de 60: a faixa fica 9 rodadas (540 ≥ 500) e só então passa pra seguinte */
  { const andou = []; for (let r = 0; r < 9; r++) { l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]); andou.push([l.cobertura.de, l.cobertura.rodadaFeita(60, 500)]); }
    assert.deepStrictEqual(andou, [[1, false], [1, false], [1, false], [1, false], [1, false], [1, false], [1, false], [1, false], [1, true]], 'a faixa espera o rodízio dar a volta inteira: ' + JSON.stringify(andou));
    pedidas.length = 0; l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.deepStrictEqual([pags()[0], l.cobertura.de, l.cobertura.ate], ['6', 6, 10], 'e aí continua da página 6'); }
  /* a fila que ENCOLHE (o fluxo resolve os pedidos): fecha quando o que sobrou cabe na rodada */
  api = nova('TESTE'); responder = (u, pag) => cheia(9, pag * 1000);
  l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.strictEqual(l.cobertura.rodadaFeita(60, 150), false, '150 pendentes, lote de 60: ainda não');
  assert.strictEqual((await api.getPedidosPorStatus('tk', 9, J[0], J[1])).cobertura.rodadaFeita(60, 20), true, 'na rodada seguinte sobraram 20 (cabem no lote): a faixa fecha, sem esperar a volta dos 150');
  /* a fila que CRESCE no meio da faixa (entraram pedidos): a volta alonga — 100, depois 200 pendentes, lote de 60 */
  { const a2 = nova('TESTE'); const rr = [];
    for (const f of [100, 200, 200, 200]) rr.push((await a2.getPedidosPorStatus('tk', 9, J[0], J[1])).cobertura.rodadaFeita(60, f));
    assert.deepStrictEqual(rr, [false, false, false, true], 'a faixa só fecha quando o rodízio andou a MAIOR fila vista (240 ≥ 200): ' + rr); }
  /* a fila que encolhe mas ainda não cabe (200 → 100, lote de 60): a volta NÃO encurta — quem estava no fim ainda não teve a vez */
  { const a3 = nova('TESTE'); const rr = [];
    for (const f of [200, 100, 100, 100]) rr.push((await a3.getPedidosPorStatus('tk', 9, J[0], J[1])).cobertura.rodadaFeita(60, f));
    assert.deepStrictEqual(rr, [false, false, false, true], 'a volta é a da maior fila (240 ≥ 200), não a da fila que sobrou: ' + rr); }
  /* a cobertura velha (de uma faixa que já andou) não anda a faixa nova de novo */
  { const velha = l.cobertura; const nv = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
    assert.deepStrictEqual([nv.cobertura.de, velha.rodadaFeita(60, 0)], [6, false], 'a cobertura de uma faixa passada não mexe na atual');
    pedidas.length = 0; await api.getPedidosPorStatus('tk', 9, J[0], J[1]); assert.strictEqual(pags()[0], '6'); }

  /* O CASO DO CODEX: 2.000 pedidos estáveis em AGUARDANDO, faixas de 500, lote de 60 — o seletor de lote DE PRODUÇÃO (loteRodizio,
     o do F1; o F2 usa a mesma conta) com o cursor que soma o lote a cada rodada: TODO pedido tem a vez, e ninguém fica de fora */
  { const { loteRodizio } = require('../lib/fiscal/fluxos-etiqueta');
    api = nova('TESTE');
    responder = (u, pag) => (pag <= 20 ? cheia(9, pag * 1000) : []);
    const vez = new Map(); let cursor = 0; const faixas = [];
    for (let r = 0; r < 60; r++) {
      l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
      if (!faixas.length || faixas[faixas.length - 1] !== l.cobertura.de) faixas.push(l.cobertura.de);
      for (const p of loteRodizio(l, 60, cursor)) vez.set(p.id, (vez.get(p.id) || 0) + 1);
      cursor += 60;
      l.cobertura.rodadaFeita(60, l.length);
    }
    assert.deepStrictEqual(faixas.slice(0, 6), [1, 6, 11, 16, 21, 1], 'as faixas em ordem, cada uma até o rodízio fechar, e de volta à 1: ' + faixas);
    assert.strictEqual(vez.size, 2000, 'os 2.000 pedidos tiveram a vez (com a página andando sozinha a cada rodada, 200 dos primeiros 500 nunca tinham): ' + vez.size); }

  /* muitas páginas: 12 cheias + o fim na 13 — três faixas veem TUDO, sem repetir nem pular */
  api = nova('TESTE');
  responder = (u, pag) => (pag <= 12 ? cheia(9, pag * 1000) : pag === 13 ? [{ id: 13001, situacao: { id: 9 } }] : []);
  const vistos = new Set(); const faixas = [];
  for (let r = 0; r < 3; r++) { l = await api.getPedidosPorStatus('tk', 9, J[0], J[1]); faixas.push([l.cobertura.de, l.cobertura.ate, l.cobertura.continua_em]); for (const p of l) { assert.ok(!vistos.has(p.id), 'repetiu ' + p.id); vistos.add(p.id); } l.cobertura.rodadaFeita(1000, l.length); }
  assert.deepStrictEqual([faixas, vistos.size], [[[1, 5, 6], [6, 10, 11], [11, 13, null]], 1201], 'em três faixas a janela inteira foi vista (1.201 pedidos), 5 páginas por vez');

  /* cada lista tem a sua marca (ATENDIDO × AGUARDANDO); a janela de datas diferente recomeça da 1; cada empresa a sua */
  api = nova('TESTE'); const outra = nova('OUTRA');
  responder = (u, pag) => cheia(Number(u.searchParams.get('idsSituacoes')), pag * 1000);
  (await api.getPedidosPorStatus('tk', 9, J[0], J[1])).cobertura.rodadaFeita(1000, 500);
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
  (await api.getPedidosPorStatus('tk', 9, J[0], J[1])).cobertura.rodadaFeita(1000, 500);   /* fechou a 1ª faixa → a próxima é a 6 */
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
  assert.strictEqual(l.cobertura.rodadaFeita(60, 0), true, 'nenhuma pendente nesta faixa (todas já resolvidas): fecha');
  pedidas.length = 0;
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([l.map((n) => n.id), pedidas.map((x) => x.split('#')[1]), l.cobertura], [[9001], ['9'], { de: 9, ate: 9, completa: false, continua_em: null }], 'F3, faixa seguinte: continua da 9 e alcança a nota (o caso da ficha)');
  l.cobertura.rodadaFeita(60, 1);
  pedidas.length = 0; l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual([pedidas[0], l.cobertura.de], ['/nfe#1', 1], 'F3: depois da última faixa, recomeça da 1');
  /* a marca das NFs não se mistura com a dos pedidos */
  l.cobertura.rodadaFeita(60, 0);
  pedidas.length = 0; responder = (u, pag) => cheia(9, pag * 1000); await api.getPedidosPorStatus('tk', 9, J[0], J[1]);
  assert.deepStrictEqual(pedidas[0], '/pedidos/vendas#1@9', 'pedidos e notas: cada lista a sua marca');
  api = nova('TESTE'); responder = (u, pag) => (pag === 1 ? [{ id: 1 }] : []);
  l = await api.getNFesAutorizadas('tk', J[0], J[1]);
  assert.deepStrictEqual(l.cobertura, { de: 1, ate: 1, completa: true, continua_em: null }, 'F3 que cabe no teto: completa');

  /* ═══ 3. os fluxos levam a cobertura pro diagnóstico (/diagnostico/fluxos) e avisam a rodada feita, com a fila DELES ═══ */
  const fs = require('fs'), path = require('path');
  for (const [arq, n] of [['lib/fiscal/fluxos-pedidos.js', 2], ['girassol/fluxos.js', 2], ['lib/fiscal/nfe-ml-fluxo.js', 1]]) {
    const src = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
    assert.strictEqual(src.split('cobertura: lista.cobertura || null').length - 1, n, arq + ': o estado da rodada (F1/F2/F3) leva a cobertura da lista');
    if (n === 2) {
      assert.ok(src.includes('  _cursorF1 += MAX_F1;\n  if (lista.cobertura) lista.cobertura.rodadaFeita(MAX_F1, _pendF1.length);'), arq + ': o F1 avisa a rodada com o lote e os PENDENTES dele');
      assert.ok(src.includes('  _cursorF2 += MAX_F2;\n  if (lista.cobertura) lista.cobertura.rodadaFeita(MAX_F2, _lista2.length);'), arq + ': o F2 avisa a rodada com o lote e a fila dele');
    } else assert.ok(src.includes('if (lista.cobertura) lista.cobertura.rodadaFeita(LIMITE_LOTE > 0 ? LIMITE_LOTE : pendentes.length, pendentes.length);\n  _trava.anotar(\'F3\','), arq + ': o F3 avisa a rodada no FIM dela, com as pendentes');
  }

  console.log = real.log; console.warn = real.warn; console.error = real.error; Module._load = _load;
  _fim = true;
  console.log('ok — listas do Bling do F1/F2/F3: o teto de páginas por rodada fica, a lista anda por faixas (o elegível da página 6 e a nota da página 9 são alcançados), a faixa só anda quando o rodízio do fluxo deu a vez a todos (2.000 pedidos: todos têm a vez), a cobertura parcial é dita, e a marca é por lista, por empresa e por janela');
  process.exit(0);
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
