'use strict';
/* 15/12/2026 — K1 da conferência das 354 fichas (A014–A017, A020): a etiqueta e a finalização são do pedido que está na tela.

   Roda o código DE PRODUÇÃO do painel (lib/checkout/painel/painel-pedido-da-tela.js e o imprimirEtiquetaZebra do modelo) numa
   caixa (vm), com o servidor de mentira; e as rotas reais (reservar/liberar, conferido):
     A014 — abre A (a etiqueta dele demora), abre B: a resposta de A chega depois e NÃO troca a tela nem a etiqueta; a Zebra
            recebe a etiqueta de B; e a reserva que A fez é solta. Imprimir A com B na tela: recusado.
     A015 — imprimindo A, a tela vai pra B: o quadro "saiu certo?" não abre; e o quadro aberto de A não finaliza B.
     A016 — o /liberar só solta a reserva de quem pede; a reserva que não gravou não é sucesso; o painel para de renovar e
            avisa quando outro assumiu.
     A017 — resposta de erro sem `ok` não vira "✓ finalizado".
     A020 — (no teste-rotas-conferido.js) o pedido fora do cache não é finalizado. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const PREF = '/x';
const arq = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8').split('{{PREFIXO}}').join(PREF);
const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
const fatia = (ini) => { const i = modelo.indexOf(ini), f = modelo.indexOf('\n}\n', i); assert.ok(i > 0 && f > i, 'no modelo: ' + ini); return modelo.slice(i, f + 3).split('{{PREFIXO}}').join(PREF); };
const zebra = fatia('async function imprimirEtiquetaZebra(id){');
const folga = () => new Promise((r) => setImmediate(r));

function montar(o) {
  const ev = { toasts: [], posts: [], impressos: [], confirmacoes: 0, fechou: 0, placeholder: 0 };
  const esperas = {};
  const espera = (k) => new Promise((r) => { esperas[k] = r; });
  const ctx = {
    console, setInterval: () => 1, clearInterval: () => {}, Date, Math, String, Object, Array, Promise, Error, JSON,
    pedidoAtual: null, zplAtual: null, listaCache: [], estoqueSaldos: {}, estoqueCheckout: {}, estoqueCarregado: false,
    WMS_LIGADO: true, modoFinalizando: 'simp', location: { origin: 'https://x' },
    toast: (m) => ev.toasts.push(m), confirm: () => true, opAtual: () => o.op || 'ana',
    api: async (u) => { const id = u.split('/').pop(); if (o.esperaPedido && o.esperaPedido[id]) await espera('ped-' + id); return { bling_id: id, numero: 'N' + id, nf: null, marketplace: 'ml', itens: [] }; },
    postJson: async (u, b) => { ev.posts.push([u, JSON.parse(JSON.stringify(b))]); if (u.endsWith('/conferido')) return ('conferido' in o) ? o.conferido : { ok: true }; return o.reservar ? o.reservar(b) : { ok: true }; },
    fetch: async (u) => { const id = u.split('/').pop(); if (o.esperaEtiqueta && o.esperaEtiqueta[id]) await espera('etq-' + id); if (o.esperarEtq) { const k = 'etq' + (o._n = (o._n || 0) + 1); if (o.esperarEtq.includes(k)) await espera(k); } return { ok: true, text: async () => '^XA ZPL-' + id + ' ^XZ' }; },
    ehZPL: (z) => /\^XA/.test(String(z || '')), etiquetaJaTemDanfe: () => false,
    imprimirZPL: async (z) => { if (o.esperaImpressao) await espera('imp'); ev.impressos.push(z); },
    imprimirPdfNaZebra: async () => {}, imprimirSimplificadoZebra: async () => {}, urlEtiquetaPdf: (id) => id,
    imprimirEtiqueta: async () => {}, imprimirMadeiraZebra: async () => {}, ehPedidoMadeira: () => false, modoEtiqueta: () => 'zebra',
    abrirAbaImpressao: () => {}, travaSeparacao: async () => true, travaSemNF: () => true, faltaLocalizacao: () => false, abrirPopupLocalizacao: () => {},
    prepararPedido: () => {}, renderDetail: () => {}, alertaFragil: () => {}, renderLista: () => {}, carregarEstoque: () => {}, caixaDoCarrinho: () => {},
    carregarLista: () => {}, mostrarPlaceholder: () => { ev.placeholder++; }, caixasDaFinalizacao: (p) => ({ caixas: ['CAR-' + p.bling_id] }), caixaRecusadaNaFinalizacao: (p, r) => { ev.recusadas = (ev.recusadas || []).concat([[p.bling_id, r]]); },
    abrirConfirmacao: () => { ev.confirmacoes++; }, fecharConfirmacao: () => { ev.fechou++; },
  };
  vm.createContext(ctx);
  vm.runInContext(arq + '\n' + zebra, ctx);
  return { ctx, ev, esperas, run: (c) => vm.runInContext(c, ctx) };
}

/* uma espera que ninguém solta deixaria o processo sair "sem erro" no meio do teste: só passa quem chega ao fim */
let terminou = false;
process.on('exit', (c) => { if (!terminou && c === 0) { console.error('FALHOU: o teste parou no meio (uma espera não voltou)'); process.exitCode = 1; } });
(async () => {
  /* ═══ A014 — a resposta atrasada da abertura de A não troca a tela nem a etiqueta ═══ */
  {
    const o1 = { esperaEtiqueta: { 11: true } }, T = montar(o1);
    const a = T.ctx.selecionar('11'); await folga(); await folga();
    await T.ctx.selecionar('22');
    assert.strictEqual(T.ctx.pedidoAtual.bling_id, '22', 'B na tela');
    T.esperas['etq-11'](); await a; o1.esperaEtiqueta = {};
    assert.deepStrictEqual([T.ctx.pedidoAtual.bling_id, T.ctx.zplAtual, T.run('zplDoId')], ['22', '^XA ZPL-22 ^XZ', '22'], 'A014: a resposta atrasada de A NÃO troca a tela nem a etiqueta');
    assert.ok(T.ev.posts.some(([u, b]) => u === PREF + '/liberar' && b.id === '11' && b.user === 'ana'), 'A014: a reserva que A fez é solta (com quem pede)');
    await T.ctx.imprimirEtiquetaZebra('22');
    assert.deepStrictEqual(T.ev.impressos, ['^XA ZPL-22 ^XZ'], 'A014: a Zebra recebe a etiqueta de B');
    let erro = null; try { await T.ctx.imprimirEtiquetaZebra('11'); } catch (e) { erro = e.message; }
    assert.ok(erro && /mudou/.test(erro) && T.ev.impressos.length === 1, 'A014: imprimir A com B na tela é recusado (nada vai pra Zebra)');
    /* a etiqueta guardada de outro pedido não é usada: sem a dele, busca a dele */
    T.ctx.zplAtual = '^XA ZPL-99 ^XZ'; T.run("zplDoId = '99'");
    await T.ctx.imprimirEtiquetaZebra('22');
    assert.strictEqual(T.ev.impressos[1], '^XA ZPL-22 ^XZ', 'A014: a etiqueta guardada de outro pedido não vai pra impressora');
  }
  /* Codex #1331: dois toques no MESMO pedido com a etiqueta carregando — a etiqueta da 1ª (velha) chega ANTES da da 2ª: a velha não
     solta a reserva que a 2ª ainda usa */
  {
    const T = montar({ esperarEtq: ['etq1', 'etq2'] });
    const a = T.ctx.selecionar('11'); await folga(); await folga();
    const b = T.ctx.selecionar('11'); await folga(); await folga();
    T.esperas.etq1(); await a;   /* a velha termina com a nova ainda esperando a etiqueta */
    assert.strictEqual(T.ev.posts.filter(([u]) => u === PREF + '/liberar').length, 0, 'Codex #1331: a abertura velha do mesmo pedido não solta a reserva da nova');
    T.esperas.etq2(); await b;
    assert.deepStrictEqual([T.ctx.pedidoAtual.bling_id, T.ev.posts.filter(([u]) => u === PREF + '/liberar').length], ['11', 0], '…e a nova abre, reservada');
  }
  /* a mais nova falha DEPOIS de a velha terminar: ela solta a reserva que ficou (ninguém mais precisa) */
  {
    const T = montar({ esperarEtq: ['etq1'] });
    let nApi = 0; const apiOrig = T.ctx.api; let soltaPed;
    T.ctx.api = async (u) => { nApi++; if (nApi === 2) { await new Promise((r) => { soltaPed = r; }); return { erro: 'sumiu' }; } return apiOrig(u); };
    const a = T.ctx.selecionar('11'); await folga(); await folga();
    const b = T.ctx.selecionar('11'); await folga();
    T.esperas.etq1(); await a;
    assert.strictEqual(T.ev.posts.filter(([u]) => u === PREF + '/liberar').length, 0, 'a velha não solta (a nova ainda está abrindo)');
    soltaPed(); await b;
    assert.ok(T.ctx.pedidoAtual === null && T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), 'a abertura mais nova que não abriu solta a reserva');
  }
  /* Codex #1331: a abertura velha cuja etiqueta FALHA (com B já aberto) solta a reserva que fez */
  {
    const T = montar({});
    const fetch0 = T.ctx.fetch; let n = 0, falha;
    T.ctx.fetch = async (u) => { n++; if (n === 1) { await new Promise((r) => { falha = r; }); throw new Error('rede caiu'); } return fetch0(u); };
    const a = T.ctx.selecionar('11'); await folga(); await folga();
    await T.ctx.selecionar('22');
    falha(); await a;
    assert.ok(T.ctx.pedidoAtual.bling_id === '22' && T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), 'Codex #1331: a reserva da abertura velha que falhou é solta');
    assert.ok(!T.ev.toasts.some((m) => /rede caiu/.test(m)), '…sem aviso de erro do pedido que já não é o da tela');
  }
  /* Codex #1331: com A na tela, abre B (a etiqueta carregando) e VOLTA pra lista — B não abre depois, não renova, e a reserva dele sai */
  {
    const T = montar({ esperarEtq: ['etq2'] });
    let intervalos = 0; T.ctx.setInterval = () => { intervalos++; return 9; };
    await T.ctx.selecionar('11');
    const b = T.ctx.selecionar('22'); await folga(); await folga();
    T.run('cancelarAberturas()'); T.ctx.pedidoAtual = null;   /* o voltarLista do painel: cancela as aberturas e limpa a tela */
    T.esperas.etq2(); await b;
    assert.deepStrictEqual([T.ctx.pedidoAtual, intervalos, T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '22')], [null, 1, true], 'Codex #1331: voltou pra lista — B não abre, não renova, e solta a reserva');
  }
  /* Codex #1331: com A na tela, a abertura de B FALHA (a etiqueta) — A continua na tela, reservado e renovando */
  {
    const T = montar({});
    let limpou = 0; T.ctx.clearInterval = () => { limpou++; };
    await T.ctx.selecionar('11'); const limpou0 = limpou;
    const f0 = T.ctx.fetch; T.ctx.fetch = async (u) => { if (/\/22$/.test(u)) throw new Error('rede caiu'); return f0(u); };
    await T.ctx.selecionar('22');
    assert.deepStrictEqual([T.ctx.pedidoAtual.bling_id, T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), limpou - limpou0],
      ['11', false, 0], 'Codex #1331: a abertura de B que falhou não tira a reserva (nem a renovação) de A, que segue na tela');
    assert.ok(T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '22'), '…e a reserva que B fez é solta');
    /* e quando B abre de verdade, aí sim A solta */
    T.ctx.fetch = f0; await T.ctx.selecionar('22');
    assert.ok(T.ctx.pedidoAtual.bling_id === '22' && T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), 'B substituiu A: agora A solta');
  }
  /* Codex #1331: o quadro "saiu certo?" de A aberto, uma reabertura de A carregando, e o estoquista finaliza: A não volta pra tela */
  {
    const T = montar({ esperarEtq: ['etq2'] });
    await T.ctx.selecionar('11'); await T.ctx.finalizar('simp');
    const re = T.ctx.selecionar('11'); await folga(); await folga();
    await T.ctx.confirmarFinalizar();
    T.esperas.etq2(); await re;
    assert.strictEqual(T.ctx.pedidoAtual, null, 'Codex #1331: o pedido finalizado não volta pela reabertura que carregava');
  }
  /* Codex #1331: o filtro de marketplace com o 1º pedido ainda abrindo (nenhum na tela) — o que ficou fora do filtro não abre depois;
     e o pedido da tela que sai do filtro solta a reserva e a renovação */
  {
    const T = montar({ esperarEtq: ['etq1'] });
    let intervalos = 0, limpou = 0; T.ctx.setInterval = () => { intervalos++; return 9; }; T.ctx.clearInterval = () => { limpou++; };
    Object.assign(T.ctx, { filtroMkt: null, listaCache: [{ id: '11', marketplace: 'ml' }, { id: '22', marketplace: 'shopee' }], renderChips: () => {},
      filtrar: (l) => l.filter((p) => !T.ctx.filtroMkt || p.marketplace === T.ctx.filtroMkt) });
    T.run(fatia('function setFiltroMkt(v){'));
    const a = T.ctx.selecionar('11'); await folga(); await folga();
    T.run("setFiltroMkt('shopee')");
    T.esperas.etq1(); await a;
    assert.deepStrictEqual([T.ctx.pedidoAtual, intervalos, T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11')], [null, 0, true], 'Codex #1331: o filtro esconde o pedido que abria — ele não abre e solta a reserva');
    /* o da tela sai do filtro: solta a reserva e para a renovação */
    T.run('setFiltroMkt(null)'); await T.ctx.selecionar('11'); const l0 = limpou;
    T.run("setFiltroMkt('shopee')");
    assert.ok(T.ctx.pedidoAtual === null && limpou > l0 && T.ev.posts.filter(([u, bb]) => u === PREF + '/liberar' && bb.id === '11').length === 2, 'o pedido da tela que sai do filtro solta a reserva e para de renovar');
  }
  /* Codex #1331: A aberto duas vezes (a 2ª esperando o /pedido) e o estoquista vai pra B — a reserva de A sai */
  {
    const T = montar({ esperarEtq: ['etq1'] });
    const api0 = T.ctx.api; let nA = 0, solta;
    T.ctx.api = async (u) => { if (/\/11$/.test(u) && ++nA === 2) await new Promise((r) => { solta = r; }); return api0(u); };
    const a1 = T.ctx.selecionar('11'); await folga(); await folga();   /* a 1ª reservou e espera a etiqueta */
    const a2 = T.ctx.selecionar('11'); await folga();                  /* a 2ª espera o /pedido */
    T.esperas.etq1(); await a1;                                         /* a 1ª (velha) termina e deixa a reserva pra 2ª */
    assert.ok(!T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), 'a reserva fica pra 2ª abertura');
    await T.ctx.selecionar('22');
    solta(); await a2;
    assert.ok(T.ctx.pedidoAtual.bling_id === '22' && T.ev.posts.some(([u, bb]) => u === PREF + '/liberar' && bb.id === '11'), 'Codex #1331: a reserva herdada de A sai quando ninguém mais a usa');
  }
  /* Codex #1331: finalizando A, uma reabertura de A termina DURANTE o /conferido (troca o objeto da tela) — A sai da tela mesmo assim */
  {
    const T = montar({ esperarEtq: ['etq2'] });
    let soltaConf; const post0 = T.ctx.postJson;
    T.ctx.postJson = async (u, b) => { if (u.endsWith('/conferido')) { await new Promise((r) => { soltaConf = r; }); } return post0(u, b); };
    await T.ctx.selecionar('11'); await T.ctx.finalizar('simp');
    const re = T.ctx.selecionar('11'); await folga(); await folga();
    const fin = T.ctx.confirmarFinalizar(); await folga();
    T.esperas.etq2(); await re;   /* a reabertura troca o objeto da tela */
    soltaConf(); await fin;
    assert.strictEqual(T.ctx.pedidoAtual, null, 'Codex #1331: o pedido finalizado sai da tela (pelo número, não pelo objeto)');
  }
  /* a pergunta "assumir?" e a abertura que ficou velha nela (a tela saiu do pedido): não toma a reserva do colega; e quem desiste de
     assumir não fica com reserva nenhuma */
  {
    const T = montar({ reservar: (b) => (b.id === '11' && !b.forcar ? { ok: false, reservado_por: 'bia' } : { ok: true }) });
    T.ctx.confirm = () => { T.run('cancelarAberturas()'); return true; };
    await T.ctx.selecionar('11');
    assert.ok(!T.ev.posts.some(([u, bb]) => u === PREF + '/reservar' && bb.forcar) && T.ctx.pedidoAtual === null, 'a abertura que ficou velha na pergunta não força a reserva do colega');
    const T2 = montar({ reservar: (b) => (b.id === '11' && !b.forcar ? { ok: false, reservado_por: 'bia' } : { ok: true }) });
    T2.ctx.confirm = () => false;
    await T2.ctx.selecionar('11');
    assert.ok(T2.ctx.pedidoAtual === null && T2.run('pedidoAbrindo()') === null, 'desistiu de assumir: nada aberto, nada pendente');
  }
  /* a abertura que demora no pedido (antes da reserva) também é descartada, sem reservar nada */
  {
    const T = montar({ esperaPedido: { 11: true } });
    const a = T.ctx.selecionar('11'); await folga();
    await T.ctx.selecionar('22'); T.esperas['ped-11'](); await a;
    assert.deepStrictEqual([T.ctx.pedidoAtual.bling_id, T.ev.posts.filter(([u, b]) => u === PREF + '/reservar' && b.id === '11').length], ['22', 0], 'a abertura velha não reserva nem abre');
  }

  /* ═══ A015 — a tela muda no meio da impressão ═══ */
  {
    const T = montar({ esperaImpressao: true });
    await T.ctx.selecionar('11');
    const f = T.ctx.finalizar('simp'); await folga(); await folga();
    T.ctx.pedidoAtual = { bling_id: '22', numero: 'N22' };   /* o estoquista abriu B enquanto A imprimia */
    T.esperas.imp(); await f;
    assert.strictEqual(T.ev.confirmacoes, 0, 'A015: o quadro "saiu certo?" NÃO abre (a tela é de outro)');
    assert.ok(T.ev.toasts.some((m) => /mudou durante a impressão/.test(m)), 'A015: o estoquista é avisado');
    await T.ctx.confirmarFinalizar();
    assert.strictEqual(T.ev.posts.filter(([u]) => u === PREF + '/conferido').length, 0, 'A015: nada é finalizado');
  }
  {
    const T = montar({});
    await T.ctx.selecionar('11');
    await T.ctx.finalizar('simp');
    assert.strictEqual(T.ev.confirmacoes, 1, 'o caminho de sempre: o quadro abre');
    T.ctx.pedidoAtual = { bling_id: '22', numero: 'N22' };   /* o quadro de A aberto e a tela foi pra B */
    await T.ctx.confirmarFinalizar();
    assert.strictEqual(T.ev.posts.filter(([u]) => u === PREF + '/conferido').length, 0, 'A015: o quadro de A NÃO finaliza B');
    /* e o reimprimir do quadro também não imprime B */
    const antes = T.ev.impressos.length; await T.ctx.reimprimirModal();
    assert.strictEqual(T.ev.impressos.length, antes, 'A015: o reimprimir do quadro de A não imprime B');
  }
  {
    const T = montar({});
    await T.ctx.selecionar('11'); await T.ctx.finalizar('simp'); await T.ctx.confirmarFinalizar();
    const fin = T.ev.posts.filter(([u]) => u === PREF + '/conferido');
    assert.deepStrictEqual([fin.length, fin[0][1].id, fin[0][1].caixas, T.ctx.pedidoAtual, T.ev.placeholder], [1, '11', ['CAR-11'], null, 1], 'o caminho de sempre: finaliza o pedido impresso (com as caixas do 🛒 dele) e limpa a tela');
  }

  /* ═══ A017 — só ok:true é sucesso ═══ */
  for (const resp of [{ erro: 'exemplo' }, {}, null, { ok: 'sim' }]) {
    const T = montar({ conferido: resp });
    await T.ctx.selecionar('11'); await T.ctx.finalizar('simp'); await T.ctx.confirmarFinalizar();
    assert.ok(T.ctx.pedidoAtual && T.ctx.pedidoAtual.bling_id === '11' && T.ev.toasts.some((m) => /NÃO finalizado/.test(m)) && !T.ev.toasts.some((m) => /✓ N11 finalizado/.test(m)), 'A017: resposta ' + JSON.stringify(resp) + ' não vira "finalizado" — o pedido fica na tela');
    assert.deepStrictEqual((T.ev.recusadas || []).map((x) => x[0]), ['11'], 'a recusa passa pela caixa do 🛒 (pede a conferência de novo — R03)');
  }
  { const T = montar({ conferido: { ok: false, ja_finalizado: true, por: 'bia' } });
    await T.ctx.selecionar('11'); await T.ctx.finalizar('simp'); await T.ctx.confirmarFinalizar();
    assert.ok(T.ctx.pedidoAtual === null && T.ev.toasts.some((m) => /já tinha sido finalizado por bia/.test(m)), 'já finalizado: segue como sempre'); }

  /* ═══ A016 — a reserva ═══ */
  {
    /* o painel: a renovação recusada (outro assumiu) para de renovar e avisa */
    let intervalo = null;
    const T = montar({ reservar: (b) => (b.forcar || T.passo === 0 ? { ok: true } : { ok: false, reservado_por: 'bia' }) });
    T.passo = 0; T.ctx.setInterval = (fn) => { intervalo = fn; return 7; }; let limpou = 0; T.ctx.clearInterval = () => { limpou++; };
    await T.ctx.selecionar('11'); T.passo = 1;
    intervalo(); await folga(); await folga();
    assert.ok(T.ev.toasts.some((m) => /bia assumiu este pedido/.test(m)) && limpou >= 1, 'A016: o painel para de renovar e avisa quando outro assumiu');
  }
  {
    /* as rotas reais: o /liberar só solta a reserva de quem pede; a reserva que não grava é 503 */
    let disco = {}, falha = false;
    const { criar } = require(path.join(raiz, 'lib', 'checkout', 'rotas-separacao'));
    const h = criar({ prefixo: '/t', json: (res, st, c) => Object.assign(res, { st, c }), readBody: async (r) => r,
      lerReservas: () => JSON.parse(JSON.stringify(disco)), writeJson: (f, d) => { if (falha) return false; disco = JSON.parse(JSON.stringify(d)); return true; },
      RESERVAS_FILE: 'r', readJson: () => ({}), montarSeparacao: () => ({}), montarSeparacaoPorPedido: () => ({}), tag: 'T', blingGet: async () => ({}), blingWrite: async () => ({}),
      locCache: {}, localizacaoDeProduto: () => null, salvarLoc: () => {}, LOC_LOG_FILE: 'l' });
    const req = async (acao, corpo) => { const res = {}; await h(corpo, res, { pathname: '/t/' + acao, searchParams: new URLSearchParams() }, 'POST'); return res; };
    await req('reservar', { id: '77', user: 'A' });
    await req('reservar', { id: '77', user: 'B', forcar: true });
    const recusa = await req('reservar', { id: '77', user: 'A' });
    assert.deepStrictEqual([recusa.c.ok, recusa.c.reservado_por], [false, 'B'], 'a renovação de A é recusada (B assumiu)');
    const lib = await req('liberar', { id: '77', user: 'A' });
    assert.deepStrictEqual([lib.c.de_outro, disco['77'].user], ['B', 'B'], 'A016: A saindo NÃO solta a reserva de B');
    const semQuem = await req('liberar', { id: '77' });
    assert.strictEqual(disco['77'].user, 'B', 'A016: sem dizer quem é, também não solta a de B (painel velho)');
    assert.ok(semQuem.c.ok, '…e responde sem erro');
    await req('liberar', { id: '77', user: 'B' });
    assert.ok(!disco['77'], 'o dono solta a dele');
    falha = true;
    const r = await req('reservar', { id: '78', user: 'D' });
    assert.deepStrictEqual([r.st, r.c.ok, disco['78']], [503, false, undefined], 'A016: a reserva que não gravou NÃO é sucesso');
    falha = false;
  }

  /* o painel montado (as três empresas) leva o trecho, com o prefixo de cada uma; o modelo segue abaixo do teto */
  const PG = require('../lib/checkout/painel/painel-galpao');
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const mk = require(path.join(raiz, pasta, 'painel-marca.js'));
    const cod = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8').split('{{PREFIXO}}').join(mk.PREFIXO);
    for (const galpao of [true, false]) assert.ok(PG.renderizar(mk, { galpao }).includes(cod), pasta + (galpao ? '' : ' (sem o WMS)') + ': o trecho entra no painel, com o prefixo da empresa');
  }
  assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
  assert.ok(!/async function (selecionar|finalizar|confirmarFinalizar|reimprimirModal)\(/.test(modelo), 'as funções não ficaram em dobro no modelo');
  { const iV = modelo.indexOf('function voltarLista(){'), fV = modelo.indexOf('\n}\n', iV);
    assert.ok(iV > 0 && modelo.slice(iV, fV).includes('cancelarAberturas();') && modelo.includes('if(abrindo && !visivel(abrindo)) cancelarAberturas();'), 'Codex #1331: o ← Voltar e o filtro que esconde o pedido cancelam a abertura que ainda carregava'); }
  terminou = true;
  console.log('ok — o pedido da tela (K1): a resposta atrasada não troca a tela nem a etiqueta e solta a reserva (A014); a impressão e o quadro "saiu certo?" só valem pro pedido impresso (A015); só ok:true finaliza (A017); a reserva só é solta por quem a tem e a que não grava é 503 (A016) — nas três empresas');
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
