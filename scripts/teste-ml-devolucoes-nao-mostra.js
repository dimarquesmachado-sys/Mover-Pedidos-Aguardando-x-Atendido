'use strict';
require('./_relogio-que-adianta');   /* a pausa entre uma reclamação e outra, sem ficar parado */
/* A RECLAMAÇÃO QUE O MERCADO LIVRE NÃO DEIXA MAIS LER (31/12/2026). Lido no resumo da madrugada de 30/12: "3 devoluções com a leitura do detalhe
   falhando (a 1ª: … o ML respondeu 404 pro retorno de uma devolução que já tinha o retorno guardado)" na Girassol e "o retorno: HTTP 403" na
   AMBTotal — as mesmas toda noite: a etapa reprovava e o "atualizado com sucesso" do painel não andava. Com o código de produção e um ML de mentira,
   um dia depois do outro:
     A. a recusa em 3 dias tira da fila sem mexer no que estava guardado, e a coleta sai como boa;  B. ela é relida depois de 7 dias, quando o ML diz
     que mudou e quando se pede pra refazer;  C. o que NÃO é recusa (500, rede, permissão da conta, o mesmo dia);  D. o que o painel diz. */
const assert = require('assert'), path = require('path');
const ML = require('../lib/ml-devolucoes');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const resp = (corpo, st) => ({ ok: (st || 200) < 400, status: st || 200, json: async () => corpo, text: async () => '', headers: { get: () => null } });
const DIA = 86400000, agoraDeVerdade = Date.now;
let adianta = 0; Date.now = () => agoraDeVerdade() + adianta;

/* m = { claims: { id: { status, mexeu } }, retorno: { id: status HTTP | 'rede' }, pedido: { id: status HTTP } } — sem nada: responde bem */
function mundo(claims) {
  adianta = 0;   /* cada mundo começa hoje: a janela da coleta é de 60 dias */
  const arquivo = { v: null }, idas = [], m = { claims, retorno: {}, pedido: {} };
  const inicio = new Date(agoraDeVerdade() - 2 * DIA).toISOString();
  const quando = (st) => { if (st === 'rede') throw new Error('rede'); return st ? resp({}, st) : null; };
  const f = async (url) => {
    const u = String(url).replace('https://api.mercadolibre.com', ''); let x;
    if (u === '/users/me') return resp({ id: 7 });
    if (/claims\/search/.test(u)) { const st = /status=(\w+)/.exec(u)[1];
      return resp({ data: /offset=0$/.test(u) ? Object.keys(m.claims).filter((k) => m.claims[k].status === st).map((k) => ({ id: k, type: 'returns', resource_id: 'O' + k, status: st, stage: 'claim', reason_id: 'PDD9939', date_created: inicio, last_updated: m.claims[k].mexeu || inicio })) : [] }); }
    if ((x = /claims\/(\w+)\/returns$/.exec(u))) { idas.push(x[1]); return quando(m.retorno[x[1]]) || resp({ status: 'delivered', status_money: 'refunded', subtype: 'return_total', orders: [{ order_id: 'O' + x[1], item_id: 'MLB1', return_quantity: 1, total_quantity: 1 }] }); }
    if ((x = /^\/orders\/O(\w+)$/.exec(u))) return quando(m.pedido[x[1]]) || resp({ id: 'O' + x[1], status: 'paid', order_items: [{ item: { id: 'MLB1', title: 'Produto', seller_sku: 'S-' + x[1] }, quantity: 1, unit_price: 10 }] });
    return resp({ amount: 0 });
  };
  const ctx = { CACHE_DIR: '/c', path, token: 't', readJson: (a, p) => (arquivo.v ? JSON.parse(JSON.stringify(arquivo.v)) : p), writeJson: (a, v) => { arquivo.v = JSON.parse(JSON.stringify(v)); }, dorme: async () => {} };
  const w = { m, ctx, arquivo, dev: (id) => arquivo.v.devolucoes[id],
    coleta: async (opts) => { const salvo = global.fetch; global.fetch = f; idas.length = 0; try { const r = await ML.coletarDevolucoesML(ctx, 60, opts || { esperar: true }); return Object.assign(r, { pediu: idas.slice().sort().join(',') }); } finally { global.fetch = salvo; } },
    /* um dia depois do outro */
    dias: async (n) => { let r; for (let i = 0; i < n; i++) { adianta += DIA; r = await w.coleta(); } return r; },
    resumo: () => { const d = (n) => new Date(agoraDeVerdade() + n * DIA).toISOString().slice(0, 10); return ML.resumoDevolucoesML(ctx, d(-5), d(1)); } };
  return w;
}
const FECHADA = () => ({ status: 'closed' }), ABERTA = () => ({ status: 'opened' });   /* a aberta é relida toda noite: é ela que mostra que o ML está respondendo */

(async () => {
  /* ═══ A. três dias de recusa ═══ */
  let w = mundo({ A: ABERTA(), S404: ABERTA(), S403: ABERTA(), P403: ABERTA(), N403: ABERTA() });
  w.m.retorno.N403 = 403;                                       /* esta o ML nunca deixou ler (a da AMBTotal) */
  let r = await w.coleta();
  assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra, r.sem_detalhe, r.na_fila], [false, 1, 0, 1, 0], JSON.stringify(r));
  Object.assign(w.m.retorno, { S404: 404, S403: 403 }); w.m.pedido.P403 = 403;
  const antes = JSON.stringify(['S404', 'S403', 'P403'].map((k) => [w.dev(k).itens, w.dev(k).valor_item, w.dev(k).detalhe_em, w.dev(k).status_retorno, w.dev(k).dinheiro]));
  r = await w.dias(1);                                          /* a 2ª recusa da N403, a 1ª das outras */
  assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra], [false, 4, 0], 'recusou uma vez: ainda é falha');
  assert.ok(/4 devoluções com a leitura do detalhe falhando \(a 1ª: reclamação \w+ — /.test(r.erro), r.erro);
  const okDeAntes = w.arquivo.v.ok_em;
  r = await w.dias(1);
  assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra, r.sem_detalhe, r.na_fila], [false, 3, 1, 0, 0], 'a de três dias sai da conta das falhas, as outras não');
  assert.strictEqual(w.arquivo.v.ok_em, okDeAntes, 'com falha o "atualizado com sucesso" não anda');
  r = await w.dias(1);
  assert.deepStrictEqual([r.ok, r.erro, r.detalhes_falharam, r.ml_nao_mostra, r.detalhados_agora, r.sem_detalhe, r.na_fila], [true, null, 0, 4, 1, 0, 0], JSON.stringify(r));
  assert.ok(w.arquivo.v.ok_em && w.arquivo.v.ok_em === w.arquivo.v.atualizado, 'a coleta boa anda o "atualizado com sucesso"');
  assert.strictEqual(JSON.stringify(['S404', 'S403', 'P403'].map((k) => [w.dev(k).itens, w.dev(k).valor_item, w.dev(k).detalhe_em, w.dev(k).status_retorno, w.dev(k).dinheiro])), antes, 'o que estava guardado não muda');
  assert.strictEqual(ML.textoDaColeta(r), '0 novas de 5 vistas · 1 detalhadas · 5 no total · 4 que o ML não deixa mais ler (ficam com o que já estava guardado)');
  assert.ok(/1 que o ML não deixa mais ler \(fica com/.test(ML.textoDaColeta({ ml_nao_mostra: 1 })));

  /* ═══ B. quando ela volta pra fila ═══ */
  r = await w.dias(1); assert.deepStrictEqual([r.pediu, r.ok], ['A', true], 'na noite seguinte só a que o ML responde é pedida');
  r = await w.dias(5); assert.strictEqual(r.pediu, 'A,N403', 'a N403 (recusada um dia antes das outras) completa os sete dias');
  assert.deepStrictEqual([r.ok, r.ml_nao_mostra], [true, 4], 'a releitura recusada não reprova a noite');
  r = await w.dias(1); assert.strictEqual(r.pediu, 'A,P403,S403,S404'); assert.ok(r.ok);
  r = await w.dias(1); assert.strictEqual(r.pediu, 'A', 'e descansa de novo');
  /* o ML diz que a reclamação mudou: relida na hora */
  w.m.claims.S404.mexeu = '2026-12-31T10:00:00.000Z'; r = await w.dias(1);
  assert.deepStrictEqual([r.pediu, r.ok, r.ml_nao_mostra], ['A,S404', true, 4], 'mudou: pede de novo');
  r = await w.dias(1); assert.strictEqual(r.pediu, 'A', 'uma vez só');
  delete w.m.retorno.S404; w.m.claims.S404.mexeu = '2026-12-31T11:00:00.000Z'; r = await w.dias(1);
  assert.deepStrictEqual([r.ok, r.ml_nao_mostra, w.dev('S404').recusado, w.dev('S404').valor_item], [true, 3, undefined, 10], 'voltou a responder: lida e fora da lista');
  w.m.retorno.S404 = 404; r = await w.dias(1); assert.deepStrictEqual([r.ok, r.detalhes_falharam], [false, 1], 'e recomeça do zero');
  /* pediram pra refazer: tenta já, e o pedido não fica preso */
  r = await w.coleta({ refazer: true, esperar: true }); assert.deepStrictEqual([r.pediu, w.dev('S403').refazer, w.dev('S404').refazer], ['A,N403,P403,S403,S404', undefined, true], JSON.stringify(r));
  r = await w.coleta(); assert.strictEqual(r.pediu, 'A,S404');
  /* a releitura que falha por outro motivo é falha: aparece, e tenta na noite seguinte */
  w.m.retorno.S403 = 500; w.m.retorno.N403 = 500; r = await w.dias(7);
  assert.ok(!r.ok && /reclamação (S403|N403) — o retorno: HTTP 500/.test(r.erro), JSON.stringify(r));
  assert.deepStrictEqual([r.detalhes_falharam, r.na_fila, r.sem_detalhe], [2, 0, 0], 'a que nunca foi lida não faz a fila ficar negativa');

  /* ═══ C. o que não é recusa ═══ */
  for (const [nome, st] of [['o erro do ML', 500], ['a rede', 'rede'], ['o token', 401]]) {
    w = mundo({ A: ABERTA(), X: ABERTA() }); await w.coleta(); w.m.retorno.X = st; r = await w.dias(5);
    assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra, w.dev('X').recusado], [false, 1, 0, undefined], nome + ' não é recusa'); }
  w = mundo({ A: ABERTA(), X: ABERTA() }); await w.coleta(); w.m.retorno.X = 403; w.m.pedido.X = 500; r = await w.dias(5);
  assert.deepStrictEqual([r.ok, r.ml_nao_mostra], [false, 0], 'recusou o retorno, mas o pedido falhou: ainda não se sabe');
  w = mundo({ X: ABERTA(), Y: ABERTA() }); await w.coleta(); w.m.retorno.X = 403; w.m.retorno.Y = 403; r = await w.dias(5);
  assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra, r.pediu], [false, 2, 0, 'X,Y'], 'recusou TODAS: é a permissão da conta, e segue sendo erro');
  /* (Codex #2615) o retorno responde, mas o pedido é recusado em todas: é a permissão dos pedidos — não some como recusa de cada uma */
  w = mundo({ X: ABERTA(), Y: ABERTA() }); await w.coleta(); w.m.pedido.X = 403; w.m.pedido.Y = 403; r = await w.dias(5);
  assert.deepStrictEqual([r.ok, r.detalhes_falharam, r.ml_nao_mostra, r.pediu, w.dev('X').recusado], [false, 2, 0, 'X,Y', undefined], 'nenhum pedido lido: segue sendo erro');
  delete w.m.pedido.Y; r = await w.dias(3); assert.deepStrictEqual([r.ok, r.ml_nao_mostra], [true, 1], 'o pedido da outra responde: aí é só aquela');
  w = mundo({ X: ABERTA(), Y: ABERTA() }); await w.coleta(); w.m.retorno.X = 403; w.m.pedido.X = 403; w.m.pedido.Y = 403; r = await w.dias(5);
  assert.deepStrictEqual([r.ok, r.ml_nao_mostra], [false, 0], 'recusou o retorno e o pedido dela: precisa ter mostrado os dois de outra');
  /* (Codex #2615, 2ª) as que já estavam fora da fila, na releitura: a conta perdeu a permissão dos pedidos (ou de tudo) — tem que aparecer */
  for (const de of ['pedido', 'retorno']) {
    w = mundo({ A: ABERTA(), X: ABERTA(), Y: ABERTA() }); await w.coleta(); w.m.retorno.X = 403; w.m.retorno.Y = 403; r = await w.dias(3); assert.deepStrictEqual([r.ok, r.ml_nao_mostra], [true, 2]);
    w.m.retorno = {}; for (const k of ['A', 'X', 'Y']) w.m[de][k] = 403; r = await w.dias(7);
    assert.deepStrictEqual([r.pediu, r.ok, r.detalhes_falharam, r.na_fila], ['A,X,Y', false, 3, 0], de + ': ' + JSON.stringify(r)); assert.strictEqual(w.dev('X').recusado.dias, 3, 'e o dia não conta');
    r = await w.dias(1); assert.strictEqual(r.pediu, 'A,X,Y', 'sem a prova, tenta de novo na noite seguinte'); }
  w = mundo({ A: ABERTA(), X: ABERTA() }); await w.coleta(); w.m.retorno.X = 404; for (let i = 0; i < 5; i++) r = await w.coleta();
  assert.deepStrictEqual([r.ok, w.dev('X').recusado.dias], [false, 1], 'cinco vezes no mesmo dia é um dia');

  /* ═══ D. o resumo do painel ═══ */
  w = mundo({ A: ABERTA(), V: ABERTA(), N: ABERTA(), M: ABERTA() }); w.m.retorno.N = 403; w.m.retorno.M = 403; await w.coleta();
  w.m.retorno.V = 404; const v = w.dev('V'); delete v.regra; v.valor_item = 30;     /* guardada pela conta antiga: a madrugada não refaz mais */
  w.ctx.buscarNoHistorico = async () => ({ ON: { sku: 'DO-HIST', nome: 'H', valor: 5 } });
  let s = await w.resumo(); assert.deepStrictEqual([s.quantidade, s.na_regra_antiga, s.ml_nao_mostra, s.sem_valor, s.valor_devolvido], [4, 3, 0, 0, 45]);
  r = await w.dias(3); assert.ok(r.ok && r.ml_nao_mostra === 3 && r.na_regra_antiga === 0 && r.sem_detalhe === 0 && r.na_fila === 0, JSON.stringify(r));
  s = await w.resumo(); assert.deepStrictEqual([s.quantidade, s.na_regra_antiga, s.ml_nao_mostra, s.sem_valor, s.valor_devolvido], [4, 0, 3, 1, 45], 'o total é o mesmo; a sem valor nenhum é dita: ' + JSON.stringify(s));
  _fim = true;
  console.log('ok — devoluções do ML: a reclamação que o Mercado Livre recusa em 3 dias sai da fila com o que estava guardado, não reprova a madrugada e volta em 7 dias ou quando muda; erro, rede e permissão seguem sendo falha');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
