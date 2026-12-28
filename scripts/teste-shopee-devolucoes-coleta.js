'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 15/12 — A COLETA DE DEVOLUÇÕES E DA CARTEIRA DA SHOPEE (auditoria do Codex A101, A104, A105 — o 1º PR da fila do dono).
   Roda as funções de PRODUÇÃO (lib/shopee-devolucoes) contra um serviço da Shopee simulado igual ao de verdade (Shopee
   server.js: /interno/devolucoes só devolve a resposta crua com `cru=1`; sem ele, outra rota, outro formato) e prova:
   (1) A101: a coleta pede o formato cru e LÊ as devoluções (antes: "sem resposta" toda noite);
   (2) A104: as janelas de 15 dias se encostam — nenhum segundo fica sem consulta, nenhum se repete;
   (3) A105: parar no teto de páginas com a Shopee dizendo que há mais é ERRO (devoluções e carteira), e a carteira não
       avança o ok_em (a prova de cobertura da conciliação); terminando de verdade, avança. */
const assert = require('assert');
const { coletarDevolucoes, coletarCarteira } = require('../lib/shopee-devolucoes');

const ctxDe = () => { const disco = {}; return { disco, readJson: (a, p) => (a in disco ? JSON.parse(disco[a]) : p), writeJson: (a, v) => { disco[a] = JSON.stringify(v); }, ARQ_DEV: () => 'dev.json', ARQ_CAR: () => 'car.json' }; };
const silencio = async (fn) => { const l = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = l; } };

/* o serviço da Shopee simulado, como o de verdade responde */
function servico(o) {
  const chamadas = [];
  const pedir = async (oQue, params) => {
    chamadas.push(Object.assign({ oQue }, params));
    if (oQue === 'devolucoes') {
      if (params.cru !== '1') return { ok: true, dados: { ok: true, devolucoes: [{ return_sn: 'X' }] } };   /* a outra rota (formato do Devoluções) */
      return { ok: true, dados: { ok: true, resposta: { response: { return: o.devolucoes ? o.devolucoes(params) : [], more: o.mais ? o.mais(params) : false } } } };
    }
    if (oQue === 'carteira') return { ok: true, dados: { ok: true, resposta: { response: { transaction_list: o.transacoes(params), more: o.maisCart ? o.maisCart(params) : false } } } };
    return { ok: false };
  };
  return { pedir, chamadas };
}

(async () => {
  /* (1) A101 */
  { const c = ctxDe();
    const sv = servico({ devolucoes: (p) => (p.page === '0' && Number(p.ate) - Number(p.de) > 0 && sv.chamadas.filter(x => x.page === '0').length === 1 ? [{ return_sn: 'R1', order_sn: 'O1', refund_amount: 50, status: 'ACCEPTED', item: [] }] : []) });
    const r = await silencio(() => coletarDevolucoes(c, 45, sv.pedir));
    assert.strictEqual(r.erro, null, 'A101: a coleta não pode falhar com o serviço respondendo — ' + r.erro);
    assert.ok(r.vistas === 1 && r.novas === 1 && JSON.parse(c.disco['dev.json']).devolucoes.R1.refund_amount === 50, 'A101: a devolução foi lida e guardada ' + JSON.stringify(r));
    assert.ok(sv.chamadas.every(x => x.cru === '1'), 'A101: toda chamada pede o formato cru');
  }

  /* (2) A104: as janelas se encostam, sem buraco nem sobra */
  for (const [nome, fn, dias] of [['devoluções', coletarDevolucoes, 45], ['carteira', coletarCarteira, 30]]) {
    const c = ctxDe();
    const sv = servico({ devolucoes: () => [], transacoes: () => [] });
    const antes = Math.floor(Date.now() / 1000);
    await silencio(() => fn(c, dias, sv.pedir));
    const depois = Math.floor(Date.now() / 1000);
    const jan = [...new Map(sv.chamadas.map(x => [x.de + '-' + x.ate, [Number(x.de), Number(x.ate)]])).values()].sort((a, b) => b[1] - a[1]);
    assert.ok(jan.length >= 2, nome + ': mais de uma janela');
    for (let i = 1; i < jan.length; i++) assert.strictEqual(jan[i][1], jan[i - 1][0] - 1, nome + ': a janela ' + i + ' termina no segundo antes da anterior começar (A104) — ' + JSON.stringify(jan.slice(i - 1, i + 1)));
    for (const [de, ate] of jan) assert.ok(de <= ate && ate - de <= 15 * 86400, nome + ': janela dentro dos 15 dias da Shopee');
    assert.ok(jan[0][1] >= antes && jan[0][1] <= depois, nome + ': a 1ª termina agora');
    assert.ok(jan[jan.length - 1][0] <= depois - dias * 86400 + 1 && jan[jan.length - 1][0] >= antes - dias * 86400, nome + ': a última começa no início do período');
  }

  /* (3) A105: o teto de páginas com mais pela frente é erro */
  { const c = ctxDe();
    let n = 0;
    const sv = servico({ devolucoes: () => [{ return_sn: 'D' + (n++) }], mais: () => true });
    const r = await silencio(() => coletarDevolucoes(c, 15, sv.pedir));
    assert.ok(r.erro && /incompleta/.test(r.erro), 'A105: devoluções — 20 páginas e a Shopee diz que há mais: erro ' + JSON.stringify(r));
    assert.strictEqual(sv.chamadas.length, 20, 'e para no teto (20 páginas)');
  }
  { /* 28/12 (Codex #2299): o saldo que a Shopee não mandou fica vazio, e não zero; e a coleta diz desde quando está inteira */
    const c = ctxDe(), sv = servico({ transacoes: (p) => (Number(p.page) === 1 ? [{ transaction_id: 1, amount: 1 }, { transaction_id: 2, amount: 1, current_balance: 0 }, { transaction_id: 3, amount: 1, current_balance: '7.5' }] : []) }), r = await silencio(() => coletarCarteira(c, 15, sv.pedir)), d = JSON.parse(c.disco['car.json']);
    assert.deepStrictEqual([[1, 2, 3].map((i) => d.transacoes[i].saldo_depois), r.desde], [[null, 0, 7.5], d.ok_desde]);
  }
  { const c = ctxDe();
    let n = 0;
    const cheia = () => Array.from({ length: 100 }, () => ({ transaction_id: n++, amount: 1 }));
    const sv = servico({ transacoes: cheia, maisCart: () => true });
    const r = await silencio(() => coletarCarteira(c, 15, sv.pedir));
    assert.ok(r.erro && /incompleta/.test(r.erro) && !JSON.parse(c.disco['car.json']).ok_em, 'A105: carteira — 40 páginas cheias e mais pela frente: erro e sem ok_em ' + JSON.stringify(r));
  }
  { const c = ctxDe();
    let n = 0;
    const sv = servico({ transacoes: (p) => (Number(p.page) <= 2 ? Array.from({ length: 100 }, () => ({ transaction_id: n++, amount: 1 })) : []) });
    const r = await silencio(() => coletarCarteira(c, 15, sv.pedir));
    assert.ok(r.erro === null && r.vistas === 200 && JSON.parse(c.disco['car.json']).ok_em, 'carteira terminando de verdade: sem erro e com ok_em ' + JSON.stringify(r));
  }
  { const c = ctxDe();
    let n = 0;
    const sv = servico({ devolucoes: (p) => (Number(p.page) < 3 ? [{ return_sn: 'E' + (n++) }] : []), mais: (p) => Number(p.page) < 2 });
    const r = await silencio(() => coletarDevolucoes(c, 15, sv.pedir));
    assert.ok(r.erro === null && r.vistas === 3, 'devoluções terminando de verdade (more=false): sem erro ' + JSON.stringify(r));
  }
  { /* a resposta sem o campo `more` (a Shopee nem sempre manda): a última página não cheia termina a coleta sem erro */
    const c = ctxDe();
    let n = 0;
    const sv = servico({ transacoes: (p) => (Number(p.page) <= 2 ? Array.from({ length: Number(p.page) === 2 ? 50 : 100 }, () => ({ transaction_id: n++, amount: 1 })) : []), maisCart: () => undefined });
    const r = await silencio(() => coletarCarteira(c, 15, sv.pedir));
    assert.ok(r.erro === null && r.vistas === 150 && JSON.parse(c.disco['car.json']).ok_em, 'carteira sem `more`, terminando: sem erro ' + JSON.stringify(r));
  }
  console.log('ok — devoluções e carteira da Shopee: formato cru (A101), janelas encostadas (A104) e teto de páginas acusado (A105)');
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
