'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 15/12 — A COLETA DE DEVOLUÇÕES E DA CARTEIRA DA SHOPEE (auditoria do Codex A101, A104, A105 — o 1º PR da fila do dono).
   Roda as funções de PRODUÇÃO (lib/shopee-devolucoes) contra um serviço da Shopee simulado igual ao de verdade (Shopee
   server.js: /interno/devolucoes só devolve a resposta crua com `cru=1`; sem ele, outra rota, outro formato) e prova:
   (1) A101: a coleta pede o formato cru e LÊ as devoluções (antes: "sem resposta" toda noite);
   (2) A104: as janelas de 15 dias se encostam — nenhum segundo fica sem consulta, nenhum se repete;
   (3) A105: parar no teto de páginas com a Shopee dizendo que há mais é ERRO (devoluções e carteira), e a carteira não
       avança o ok_em (a prova de cobertura da conciliação); terminando de verdade, avança;
   (4) 31/12: o ano inteiro, uma vez: do que está guardado pra trás, sem dizer que cobre o que veio vazio, e parando onde a Shopee recusa. */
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
  /* (4) 31/12: O ANO INTEIRO, uma vez, do que já está guardado pra trás */
  { const { coletarAno } = require('../lib/shopee-devolucoes'), DIA = 86400, AGORA = Date.parse('2026-12-31T23:00:00Z'), S = AGORA / 1000, iso = (n) => new Date((S - n * DIA) * 1000).toISOString();
    const ano = (c, sv, em, dias) => coletarAno(c, sv.pedir, { agora: () => em || AGORA, pausa: 0, dias }), car = (c) => JSON.parse(c.disco['car.json']), dev = (c) => JSON.parse(c.disco['dev.json']);
    const janelas = (sv, oQue) => [...new Map(sv.chamadas.filter((x) => x.oQue === oQue).map((x) => [x.de + '-' + x.ate, [Number(x.de), Number(x.ate)]])).values()];
    const pronto = (mais) => { const c = ctxDe(); c.writeJson('dev.json', { devolucoes: { V1: { return_sn: 'V1', order_sn: 'O1', status: 'PROCESSING' } } }); c.writeJson('car.json', Object.assign({ ok_desde: iso(180), ok_em: iso(0), transacoes: { 1: { id: '1', tipo: 'A', valor: 1 } } }, mais)); return c; };
    /* sem a coleta de cada noite, ou com ela ainda incompleta: não inventa de onde começar */
    { const c = ctxDe(), sv = servico({ transacoes: () => [] }), r = await ano(c, sv); assert.ok(/ainda não há/.test(r.carteira.pulou) && /ainda não há/.test(r.devolucoes.pulou) && !sv.chamadas.length); const d = pronto({ ok_desde: undefined }); assert.ok(/não terminou inteira/.test((await ano(d, sv)).carteira.pulou)); }
    /* tudo: as janelas se encostam até 400 dias; o lançamento entra; e, terminada inteira, a cobertura vale desde o primeiro dia perguntado, mesmo sem movimento no começo (01/01/2027: o DRE de abril da AMBTotal) */
    { const c = pronto(), tem = S - 300 * DIA, sv = servico({ devolucoes: (p) => (p.page === '0' && Number(p.de) <= S - 40 * DIA && S - 40 * DIA <= Number(p.ate) ? [{ return_sn: 'V1', order_sn: 'O1', status: 'ACCEPTED', item: [] }] : []), transacoes: (p) => (p.page === '1' && Number(p.de) <= tem && tem <= Number(p.ate) ? [{ transaction_id: 77, transaction_type: 'ADJUSTMENT_FOR_RR', amount: -9, order_sn: 'O9', create_time: tem }] : []) });
      const r = await ano(c, sv), j = janelas(sv, 'carteira'), d = janelas(sv, 'devolucoes'); assert.deepStrictEqual([r.carteira.novas, r.carteira.completo, r.devolucoes.novas, r.devolucoes.completo], [1, true, 0, true]);
      assert.strictEqual(j[0][1], S - 180 * DIA - 1, 'começa no segundo antes do que já está guardado'); for (const l of [j, d]) { for (let i = 1; i < l.length; i++) assert.strictEqual(l[i][1], l[i - 1][0] - 1); assert.ok(l.every(([de, ate]) => de < ate && ate - de < 15 * DIA)); assert.strictEqual(l[l.length - 1][0], S - 400 * DIA); } assert.strictEqual(d[0][1], S - 30 * DIA - 1);
      const k = car(c); assert.deepStrictEqual([k.transacoes['77'].valor, k.transacoes['77'].order_sn, k.transacoes['1'].valor, k.ok_em], [-9, 'O9', 1, iso(0)]); assert.strictEqual(k.ok_desde, iso(400), 'todas as janelas responderam: a vazia do começo é mês sem movimento'); assert.strictEqual(dev(c).devolucoes.V1.status, 'ACCEPTED', 'a devolução antiga fica com a situação de hoje');
      const n = sv.chamadas.length, r2 = await ano(c, sv); assert.ok(r2.carteira.pulou && r2.devolucoes.pulou && sv.chamadas.length === n, 'lido, não pergunta mais');
      /* a que terminou antes desta regra: acerta a marca sem perguntar nada, uma vez, e não anda pra frente */
      const arruma = async (x) => { c.writeJson('car.json', Object.assign(car(c), x)); await ano(c, sv); return car(c).ok_desde; }; assert.deepStrictEqual([await arruma({ ok_desde: iso(260) }), await arruma({ ok_desde: iso(420) }), sv.chamadas.length], [iso(400), iso(420), n]); assert.strictEqual(dev(c).ok_desde, undefined, 'a marca é só da carteira');
      c.writeJson('car.json', Object.assign(car(c), { ok_desde: iso(260) })); assert.strictEqual((await ano(Object.assign({}, c, { writeJson: () => false }), sv)).carteira.parou, 'não gravei'); }
    /* a noite ficou meses parada e recomeçou: entre a volta de antes e o que ela cobre agora há um buraco. A volta não vale por cima dele: começa de novo e lê tudo (Codex #2689) */
    { const c = pronto(), sv = servico({ devolucoes: () => [], transacoes: () => [] }); await ano(c, sv); assert.deepStrictEqual([car(c).ok_desde, car(c).ano.ate], [iso(400), iso(0)]); const depois = (n) => new Date((S + n * DIA) * 1000).toISOString(), para = (x) => c.writeJson('car.json', Object.assign(car(c), x));
      para({ ok_desde: depois(32), ok_ate: depois(212), ok_em: depois(212) }); const n = sv.chamadas.length, r = await ano(c, sv, AGORA + 212 * DIA * 1000); assert.strictEqual(r.carteira.completo, true); const novas = sv.chamadas.slice(n).filter((x) => x.oQue === 'carteira'); assert.strictEqual(Number(novas[0].ate), S + 32 * DIA - 1, 'do que a noite cobre agora pra trás, o buraco junto'); assert.deepStrictEqual([car(c).ok_desde, car(c).ano.ate], [iso(188), depois(212)]);
      /* emendou (a noite voltou antes de abrir buraco): a volta de antes continua valendo, sem perguntar */
      para({ ok_desde: depois(200), ok_ate: depois(230) }); const n2 = sv.chamadas.length; await ano(c, sv, AGORA + 230 * DIA * 1000); assert.deepStrictEqual([sv.chamadas.length, car(c).ok_desde], [n2, iso(188)]);
      /* a que parou no meio, e o buraco abriu antes de ela continuar; recusada logo na primeira: não fica dita inteira */
      const d = pronto(), nega = { pedir: async (q, p) => (q === 'carteira' && Number(p.de) < S - 240 * DIA ? { ok: false, status: 400 } : sv.pedir(q, p)) }; await ano(d, nega); d.writeJson('car.json', Object.assign(car(d), { ok_desde: depois(50), ok_ate: depois(60) })); const r3 = await ano(d, { pedir: async (q, p) => (q === 'carteira' ? { ok: false, status: 400 } : sv.pedir(q, p)) }, AGORA + 60 * DIA * 1000); assert.ok(r3.carteira.parou); assert.deepStrictEqual([car(d).ok_desde, car(d).ano.desde, car(d).ano.completo, car(d).ano.ate], [depois(50), depois(50), false, depois(60)]);
      c.writeJson('car.json', Object.assign(car(c), { ok_desde: depois(300), ok_ate: depois(310) })); await ano(c, { pedir: async (q, p) => (q === 'carteira' ? { ok: false, status: 400 } : sv.pedir(q, p)) }, AGORA + 310 * DIA * 1000); assert.deepStrictEqual([car(c).ano.completo, car(c).ok_desde], [false, depois(300)], 'a volta nova que a Shopee recusou não herda o "inteira" da velha'); }
    /* a noite recomeçou com buraco ENQUANTO a volta andava: a marca dela não é passada por cima */
    { const c = pronto(); let n = 0; const sv = servico({ devolucoes: () => [], transacoes: () => { if (++n === 3) c.writeJson('car.json', Object.assign(car(c), { ok_desde: new Date((S + 40 * DIA) * 1000).toISOString() })); return []; } }); await ano(c, sv); assert.strictEqual(car(c).ok_desde, new Date((S + 40 * DIA) * 1000).toISOString()); }
    /* a Shopee recusa daqui pra trás: guarda o que veio e o motivo, e só tenta de novo depois de uma semana, da mesma janela */
    { const c = pronto(), muro = S - 220 * DIA; let aberto = false; const base = servico({ devolucoes: () => [], transacoes: (p) => (p.page === '1' ? [{ transaction_id: 't' + p.de, amount: 1 }] : []) }), sv = { chamadas: base.chamadas, pedir: async (q, p) => { const r = await base.pedir(q, p); return q === 'carteira' && !aberto && Number(p.de) < muro ? { ok: false, dados: { ok: false, resposta: { error: 'error_param', message: 'time range too old', response: { transaction_list: [] } } } } : r; } };
      const r = await ano(c, sv); assert.deepStrictEqual([r.carteira.novas, r.carteira.parou, r.devolucoes.completo], [2, 'time range too old', true]); const k = car(c); assert.deepStrictEqual([k.ok_desde, k.ano.desde, k.ano.completo], [iso(210), iso(210), false], 'a cobertura para na última janela boa');
      let n = base.chamadas.length; assert.ok(/recusou há pouco/.test((await ano(c, sv, AGORA + 6 * DIA * 1000)).carteira.pulou)); assert.strictEqual(base.chamadas.length, n); aberto = true; const r3 = await ano(c, sv, AGORA + 8 * DIA * 1000); assert.strictEqual(r3.carteira.completo, true); assert.strictEqual(Number(base.chamadas[n].ate), S - 210 * DIA - 1, 'continua da mesma janela'); assert.strictEqual(car(c).ano.parou, null); }
    /* parou depois de janelas vazias: continua de onde PERGUNTOU, não de onde tinha lançamento */
    { const c = pronto(), sv = servico({ devolucoes: () => [], transacoes: () => [] }); let muro = S - 250 * DIA; const com = { pedir: async (q, p) => (q === 'carteira' && Number(p.de) < muro ? { ok: false, status: 400 } : sv.pedir(q, p)) }; await ano(c, com); assert.deepStrictEqual([car(c).ok_desde, car(c).ano.desde], [iso(180), iso(240)], 'parou no meio: a janela vazia não é prova de mês sem movimento'); muro = 0; const n = sv.chamadas.length; await ano(c, com, AGORA + 8 * DIA * 1000); assert.strictEqual(Number(sv.chamadas[n].ate), S - 240 * DIA - 1); }
    /* sem resposta, e página demais: também para, e diz */
    for (const [ruim, re] of [[async () => { throw new Error('rede caiu'); }, /rede caiu/], [async () => ({ ok: false, status: 502 }), /502/], [async () => ({ ok: true, dados: { resposta: { response: { transaction_list: [{ transaction_id: Math.random() }] } } } }), /páginas em 15 dias/]]) { const c = pronto(), r = await ano(c, { pedir: async (q, p) => (q === 'carteira' ? ruim(p) : { ok: true, dados: { resposta: { response: { return: [] } } } }) }); assert.ok(re.test(r.carteira.parou), JSON.stringify(r)); assert.deepStrictEqual([car(c).ok_desde, Object.keys(car(c).transacoes)], [iso(180), ['1']]); }
    /* a coleta da noite gravou no meio da janela: o dela fica */
    { const c = pronto(); let pos = false; const sv = servico({ devolucoes: () => [], transacoes: () => { if (!pos) { pos = true; const a = car(c); a.transacoes.noite = { id: 'noite' }; c.writeJson('car.json', a); } return []; } }); await ano(c, sv); assert.ok(car(c).transacoes.noite); }
    /* disco cheio (o writeJson de produção devolve false): não finge que leu */
    { const c = pronto(), sv = servico({ devolucoes: () => [], transacoes: () => [] }); const r = await ano(Object.assign({}, c, { writeJson: () => false }), sv); assert.deepStrictEqual([r.carteira.parou, r.devolucoes.parou], ['não gravei', 'não gravei']); }
  }

  console.log('ok — devoluções e carteira da Shopee: formato cru (A101), janelas encostadas (A104), teto de páginas acusado (A105) e o ano inteiro uma vez');
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
