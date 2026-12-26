'use strict';
/* 26/12/2026 — A SAÍDA DO GALPÃO FOI BIPADA NA EXPEDIÇÃO? A linha só do admin, no checkout e no dashboard. O caso: de 05/11 em diante só um dia teve
   bipe, e ninguém viu. O dono: "no meu checkout de admin ou no dashboard, uma mensagem dizendo se teve checkout expedição ou não".
   Código de PRODUÇÃO: a conta (expedicao-saida-dia), a pergunta de verdade à Expedição (expedicao-consulta, com a resposta no contrato dela), a rota,
   a peça da tela dentro do checkout e do dashboard montados, e a fábrica das rotas. Pedidos inventados. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const S = require('../lib/checkout/expedicao-saida-dia'), ROTA = require('../lib/checkout/rotas-expedicao-saida'), CONS = require('../lib/checkout/expedicao-consulta');
let fim = false; process.on('exit', (c) => { if (!fim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

const NOITE = Date.parse('2026-12-23T23:30:00Z'), MANHA = Date.parse('2026-12-23T14:00:00Z');   /* 20h30 e 11h de 23/12 em Brasília */
/* n pedidos conferidos às 15h (de Brasília) do dia; os ids seguem de `de` */
const conf = (dia, de, n, extra) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(de + i), Object.assign({ numero: 9000 + de + i, conferido_em: dia + 'T18:00:00Z', marketplace: 'magalu', cliente: 'NOME DO CLIENTE' }, extra)]));
const diz = (estado) => { const idas = []; return { idas, consultar: async (ids) => { idas.push(ids.slice()); return Object.fromEntries(ids.map((id) => [id, typeof estado === 'function' ? estado(Number(id)) : estado])); } }; };
const medir = (conferidos, estado, o) => { const c = typeof estado === 'object' ? estado : diz(estado); return S.medir(Object.assign({ conferidos, consultar: c.consultar, agora: NOITE }, o)); };

(async () => {
  /* ═══ 1) o que a linha diz ═══ (22/12/2026 é terça) */
  let r = await medir(conf('2026-12-22', 1, 102), 'desconhecido');
  assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída de ontem (22/12) NÃO foi registrada na Expedição: 102 pedidos conferidos no checkout, nenhum bipado.'], 'o caso do dono: ninguém abriu a Expedição (ela nunca viu os pedidos)');
  assert.deepStrictEqual([r.dias[0].conferidos, r.dias[0].sairam, r.dias[0].faltam, r.dias[0].pendentes, r.dias[0].por_canal], [102, 0, 102, [], { magalu: 102 }], 'muitos: quantos por canal, sem a lista de números');
  r = await medir(conf('2026-12-22', 1, 1), 'nao_expedido'); assert.strictEqual(r.texto, 'A saída de ontem (22/12) NÃO foi registrada na Expedição: 1 pedido conferido no checkout, nenhum bipado.');
  r = await medir(conf('2026-12-22', 1, 64), 'expedido'); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída de ontem (22/12) registrada na Expedição: 64 de 64 pedidos em lote fechado.']);
  r = await medir(conf('2026-12-22', 1, 64), (i) => (i <= 2 ? 'nao_expedido' : i === 3 ? 'lote_aberto' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12): 61 de 64 pedidos saíram em lote fechado na Expedição. 2 sem bipe. 1 bipado, mas o lote ficou aberto.']);
  assert.deepStrictEqual([r.dias[0].pendentes, r.dias[0].por_canal], [[['9001', false], ['9002', false], ['9003', true]].map(([numero, lote_aberto]) => ({ numero, canal: 'magalu', lote_aberto })), { magalu: 3 }]);
  assert.ok(!JSON.stringify(r).includes('CLIENTE'), 'nada do cliente sai');
  for (const n of [S.MAX_LISTA, S.MAX_LISTA + 1]) assert.strictEqual((await medir(conf('2026-12-22', 1, n, { marketplace: null }), 'nao_expedido')).dias[0].pendentes.length, n > S.MAX_LISTA ? 0 : n);
  /* bipe sem lote fechado NÃO é saída (os 2 bipes soltos do 28/11) */
  r = await medir(conf('2026-12-22', 1, 40), (i) => (i <= 2 ? 'lote_aberto' : 'desconhecido')); assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída de ontem (22/12) NÃO foi registrada na Expedição: 40 pedidos conferidos no checkout, nenhum em lote fechado (2 foram bipados, mas o lote ficou aberto).']);
  r = await medir(conf('2026-12-22', 1, 1), 'lote_aberto'); assert.ok(r.nivel === 'grave' && /nenhum em lote fechado \(1 foi bipado, mas o lote ficou aberto\)\.$/.test(r.texto), r.texto);
  /* ficou no galpão com problema; a Expedição não soube dizer de um */
  r = await medir(conf('2026-12-22', 1, 4), (i) => (i === 1 ? 'retido' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].faltam], ['alerta', 'Saída de ontem (22/12): 3 de 4 pedidos saíram em lote fechado na Expedição. 1 ficou no galpão com problema.', 0]);
  r = await medir(conf('2026-12-22', 1, 4), (i) => (i === 1 ? 'nao_sei' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].incertos], ['alerta', 'Saída de ontem (22/12): 4 pedidos, 3 confirmados em lote fechado na Expedição. De 1 a Expedição não soube dizer.', 1]);
  /* (Codex #2029) com algum sem resposta, nada de "NÃO foi registrada" nem de "nenhum": conta só o que se sabe */
  r = await medir(conf('2026-12-22', 1, 2), (i) => (i === 1 ? 'nao_expedido' : 'nao_sei')); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12): 2 pedidos, 0 confirmados em lote fechado na Expedição. 1 sem bipe. De 1 a Expedição não soube dizer.']);
  r = await medir(conf('2026-12-22', 1, 3), (i) => ['', 'expedido', 'lote_aberto', 'nao_sei'][i]); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12): 3 pedidos, 1 confirmado em lote fechado na Expedição. 1 bipado, mas o lote ficou aberto. De 1 a Expedição não soube dizer.']);
  /* o retido pode ter sido bipado: "nenhum bipado" não é dito */
  r = await medir(conf('2026-12-22', 1, 3), (i) => (i === 1 ? 'retido' : 'nao_expedido')); assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída de ontem (22/12) NÃO foi registrada na Expedição: 3 pedidos conferidos no checkout, nenhum em lote fechado. 1 ficou no galpão com problema.']);
  /* "não sei" nunca vira "não saiu" */
  r = await medir(conf('2026-12-22', 1, 64), 'nao_sei'); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].faltam], ['nao_sei', 'Não consegui confirmar com a Expedição se a saída de ontem (22/12) foi registrada (64 pedidos). Tento de novo sozinho.', 0]);
  r = await medir(conf('2026-12-22', 1, 3), { consultar: async () => { throw new Error('caiu'); } }); assert.strictEqual(r.nivel, 'nao_sei', 'a consulta que estoura também é "não sei"');

  /* ═══ 2) que dia ═══ */
  const hoje = conf('2026-12-23', 500, 12), ontem = conf('2026-12-22', 1, 10);
  r = await medir(hoje, (i) => (i === 500 ? 'lote_aberto' : 'nao_expedido'), { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto, r.dias[0].fechado], ['andando', 'Saída de hoje, até agora: 12 pedidos conferidos no checkout, 1 bipado na Expedição.', false], 'antes das 18h hoje não é cobrado');
  r = await medir(hoje, (i) => (i < 503 ? 'nao_sei' : i === 503 ? 'expedido' : 'nao_expedido'), { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto], ['andando', 'Saída de hoje, até agora: 12 pedidos conferidos no checkout, 1 bipado na Expedição. De 3 a Expedição não soube dizer.']);
  r = await medir(hoje, 'nao_sei', { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto], ['nao_sei', 'Saída de hoje, até agora: 12 pedidos conferidos no checkout. Não consegui confirmar com a Expedição quantos foram bipados.'], 'sem resposta não vira "0 bipados"');
  r = await medir(Object.assign({}, hoje, ontem), (i) => (i >= 500 ? 'nao_expedido' : 'expedido'), { agora: MANHA }); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída de ontem (22/12) registrada na Expedição: 10 de 10 pedidos em lote fechado.'], 'de manhã a linha fala do último dia fechado');
  r = await medir(hoje, 'nao_expedido'); assert.ok(/^A saída de hoje NÃO foi registrada/.test(r.texto), r.texto);
  for (const [t, f] of [['2026-12-23T20:59:00Z', false], ['2026-12-23T21:00:00Z', true]]) assert.strictEqual((await medir(hoje, 'expedido', { agora: Date.parse(t) })).dias[0].fechado, f, '18h de Brasília: ' + t);
  /* o conferido às 17h59 é da coleta do dia; às 18h (e às 22h, que em UTC já é amanhã), da seguinte — que ainda não chegou */
  const em = (iso, canal) => ({ 1: { numero: 1, conferido_em: iso, marketplace: canal || 'ml' } }), dias = async (c, agora) => (await medir(c, 'expedido', { agora: Date.parse(agora) })).dias.map((d) => d.dia);
  assert.deepStrictEqual([await dias(em('2026-12-22T20:59:00Z'), '2026-12-22T23:00:00Z'), await dias(em('2026-12-22T21:00:00Z'), '2026-12-22T23:00:00Z'), await dias(em('2026-12-23T01:00:00Z'), '2026-12-23T14:00:00Z')], [['2026-12-22'], [], ['2026-12-23']]);
  /* o último dia em ordem não esconde o anterior com pacote sem saída */
  r = await medir(Object.assign({}, ontem, conf('2026-12-21', 100, 5), conf('2026-12-18', 200, 5)), (i) => (i >= 200 ? 'lote_aberto' : i >= 100 ? 'desconhecido' : 'expedido'));
  assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12) registrada na Expedição: 10 de 10 pedidos em lote fechado. Ficou pacote sem saída em 21/12 e 18/12.']);
  /* (Codex #2029) do último dia não se sabe nada, e um anterior tem pacote parado confirmado: os dois são ditos */
  const doisDias = Object.assign({}, ontem, conf('2026-12-21', 100, 5));
  r = await medir(doisDias, (i) => (i >= 100 ? 'nao_expedido' : 'nao_sei')); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Não consegui confirmar com a Expedição se a saída de ontem (22/12) foi registrada (10 pedidos). Tento de novo sozinho. Ficou pacote sem saída em 21/12.']);
  r = await medir(doisDias, 'nao_expedido'); assert.ok(r.nivel === 'grave' && r.texto.endsWith('nenhum bipado. Também ficou pacote sem saída em 21/12.'), r.texto);
  r = await medir(doisDias, (i) => (i >= 100 ? 'nao_sei' : 'expedido')); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída de ontem (22/12) registrada na Expedição: 10 de 10 pedidos em lote fechado. De 1 outro dia ela não soube dizer tudo.'], 'o dia antigo sem resposta não some calado');
  r = await medir(doisDias, 'nao_sei'); assert.deepStrictEqual([r.nivel, r.texto.endsWith('sozinho. De 1 outro dia ela não soube dizer tudo.')], ['nao_sei', true], r.texto);
  r = await medir(conf('2026-12-21', 100, 5), 'desconhecido'); assert.ok(r.texto.startsWith('A saída do dia 21/12 NÃO foi registrada'), r.texto);
  /* a janela: 7 dias com o de hoje */
  assert.deepStrictEqual(await dias(Object.assign({}, conf('2026-12-17', 1, 1), conf('2026-12-16', 2, 1), conf('2026-12-24', 3, 1)), '2026-12-23T23:30:00Z'), ['2026-12-17']);
  for (const c of [{}, null, conf('2026-12-01', 1, 3)]) assert.deepStrictEqual([(await medir(c, 'expedido')).nivel, (await medir(c, 'expedido')).texto], ['vazio', ''], 'sem conferido: nada a dizer');

  /* ═══ 2b) O FIM DE SEMANA ═══ (18/12 sexta, 19 sábado, 20 domingo, 21 segunda) */
  const SEX = conf('2026-12-18', 100, 5), DOM10 = '2026-12-20T13:00:00Z', SEG10 = '2026-12-21T13:00:00Z', SEG19 = '2026-12-21T22:00:00Z';
  const sab = (canal, de) => conf('2026-12-19', de, 3, { marketplace: canal });
  /* domingo não existe: o conferido nele (e o de outro canal no sábado) é da segunda */
  assert.deepStrictEqual([await dias(conf('2026-12-20', 1, 2), SEG19), await dias(sab('magalu', 1), SEG19), await dias(sab('tiktok', 1), SEG19), await dias(sab(null, 1), SEG19), await dias(sab('ml', 1), SEG19), await dias(sab('shopee', 1), SEG19)],
    [['2026-12-21'], ['2026-12-21'], ['2026-12-21'], ['2026-12-21'], ['2026-12-19'], ['2026-12-19']]);
  assert.deepStrictEqual([await dias(sab('magalu', 1), DOM10), (await medir(sab('magalu', 1), 'desconhecido', { agora: Date.parse(DOM10) })).nivel], [[], 'vazio'], 'no domingo, o Magalu conferido no sábado ainda não é cobrado');
  assert.deepStrictEqual(await dias(em('2026-12-18T21:30:00Z', 'magalu'), SEG19), ['2026-12-21'], 'a noite da sexta, de canal sem coleta no sábado: segunda');
  /* o sábado em ordem não vira a mensagem (a de sexta fica); com pacote do ML sem sair, vira */
  r = await medir(Object.assign({}, SEX, sab('ml', 1)), 'expedido', { agora: Date.parse(DOM10) }); assert.deepStrictEqual([r.nivel, r.texto], ['ok', 'Saída do dia 18/12 registrada na Expedição: 5 de 5 pedidos em lote fechado.']);
  r = await medir(Object.assign({}, SEX, sab('ml', 1)), (i) => (i < 100 ? 'desconhecido' : 'expedido'), { agora: Date.parse(SEG10) }); assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída de sábado (19/12) NÃO foi registrada na Expedição: 3 pedidos conferidos no checkout, nenhum bipado.'], 'a coleta do ML que falhou no sábado aparece');
  for (const e of ['expedido', 'nao_sei', 'retido']) assert.strictEqual((await medir(sab('shopee', 1), e, { agora: Date.parse(DOM10) })).nivel, 'vazio', 'sábado sem pacote parado: nada a dizer (' + e + ')');
  assert.strictEqual((await medir(sab('ml', 1), 'nao_expedido', { agora: Date.parse('2026-12-19T19:00:00Z') })).nivel, 'vazio', 'o sábado em andamento também não');
  r = await medir(Object.assign({}, conf('2026-12-21', 300, 4), sab('ml', 1)), (i) => (i < 100 ? 'nao_expedido' : 'expedido'), { agora: Date.parse(SEG19) }); assert.deepStrictEqual([r.nivel, / Ficou pacote sem saída em 19\/12\.$/.test(r.texto)], ['alerta', true], 'e não some quando a segunda fecha em ordem');

  /* o dono (26/12): "E se eu so ver na quarta mas eles nao tiverem bipado nem segunda nem terça?" (28/12 segunda, 29 terça, 30 quarta) */
  const SEGTER = Object.assign({}, conf('2026-12-28', 100, 5), conf('2026-12-29', 1, 8)), QUA9 = Date.parse('2026-12-30T12:00:00Z');
  r = await medir(SEGTER, 'desconhecido', { agora: QUA9 }); assert.deepStrictEqual([r.nivel, r.texto, r.dias.map((d) => [d.dia, d.pendentes.length])], ['grave', 'A saída de ontem (29/12) NÃO foi registrada na Expedição: 8 pedidos conferidos no checkout, nenhum bipado. Também ficou pacote sem saída em 28/12.', [['2026-12-29', 8], ['2026-12-28', 5]]], 'os dois dias são ditos');

  /* ═══ 2c) O OK ═══ — por pedido: o que já teve o OK sai do aviso; o resto fica */
  const COLHE = await S.colher({ conferidos: SEGTER, consultar: diz('desconhecido').consultar, agora: QUA9 }), ids = (de, n) => Array.from({ length: n }, (_, i) => String(de + i));
  assert.deepStrictEqual(S.montar(COLHE).a_ver.slice().sort(), ids(1, 8).concat(ids(100, 5)).sort(), 'o OK leva os pedidos dos dois dias');
  r = S.montar(COLHE, new Set(S.montar(COLHE).a_ver)); assert.deepStrictEqual([r.nivel, r.texto, r.a_ver, r.dias.map((d) => d.vistos)], ['vazio', '', [], [8, 5]]);
  r = S.montar(COLHE, new Set(ids(1, 8))); assert.deepStrictEqual([r.nivel, r.texto], ['grave', 'A saída do dia 28/12 NÃO foi registrada na Expedição: 5 pedidos conferidos no checkout, nenhum bipado.'], 'só a terça teve o OK: a segunda vira a mensagem');
  r = S.montar(COLHE, new Set(ids(100, 5))); assert.ok(r.texto.endsWith('nenhum bipado.'), 'só a segunda teve o OK: ' + r.texto);
  r = S.montar(COLHE, new Set(ids(1, 6).concat(ids(100, 5)))); assert.deepStrictEqual([r.nivel, r.texto, r.a_ver], ['alerta', 'Saída de ontem (29/12): 0 de 8 pedidos saíram em lote fechado na Expedição. 2 sem bipe. De 6 você já deu OK.', ['7', '8']], 'pacote novo sem sair no mesmo dia avisa de novo');
  r = await medir(conf('2026-12-22', 1, 2), (i) => (i === 1 ? 'nao_expedido' : 'retido'), { vistos: new Set(['1']) }); assert.deepStrictEqual([r.nivel, r.texto], ['alerta', 'Saída de ontem (22/12): 0 de 2 pedidos saíram em lote fechado na Expedição. 1 ficou no galpão com problema. De 1 você já deu OK.'], 'o com problema que apareceu depois do OK não some');
  /* (Codex #2061) a terça teve o OK, e da segunda ainda falta saber, ou o pacote ficou com problema: a segunda continua sendo dita (o sábado, não) */
  for (const [e, nivel, texto, a_ver] of [['nao_sei', 'nao_sei', 'Não consegui confirmar com a Expedição se a saída do dia 28/12 foi registrada (5 pedidos). Tento de novo sozinho.', 0], ['retido', 'alerta', 'Saída do dia 28/12: 0 de 5 pedidos saíram em lote fechado na Expedição. 5 ficaram no galpão com problema.', 5]]) {
    r = await medir(SEGTER, (i) => (i >= 100 ? e : 'desconhecido'), { agora: QUA9, vistos: new Set(ids(1, 8)) }); assert.deepStrictEqual([r.nivel, r.texto, r.a_ver.length], [nivel, texto, a_ver]);
    r = await medir(Object.assign({}, conf('2026-12-28', 1, 8), conf('2026-12-26', 100, 5, { marketplace: 'ml' })), (i) => (i >= 100 ? e : 'desconhecido'), { agora: QUA9, vistos: new Set(ids(1, 8)) }); assert.deepStrictEqual([r.dias[1].dia, r.nivel, r.a_ver], ['2026-12-26', 'vazio', []], 'sábado, ' + e);
  }
  /* o com problema de outro dia é dito na linha (o OK leva ele junto) */
  r = await medir(SEGTER, (i) => (i === 100 ? 'retido' : 'expedido'), { agora: QUA9 }); assert.deepStrictEqual([r.nivel, r.texto, r.a_ver], ['alerta', 'Saída de ontem (29/12) registrada na Expedição: 8 de 8 pedidos em lote fechado. Ficou pacote sem saída em 28/12.', ['100']]);
  /* saiu depois do OK: conta como saído; a Expedição fora do ar não traz de volta o que teve o OK; o dia novo avisa */
  const tudo = new Set(ids(1, 8).concat(ids(100, 5)));
  r = await medir(SEGTER, 'expedido', { agora: QUA9, vistos: tudo }); assert.deepStrictEqual([r.nivel, r.dias[0].sairam, r.dias[0].vistos], ['ok', 8, 0]);
  r = await medir(SEGTER, 'nao_sei', { agora: QUA9, vistos: tudo }); assert.strictEqual(r.nivel, 'vazio');
  r = await medir(Object.assign({}, SEGTER, conf('2026-12-30', 700, 2)), 'nao_expedido', { agora: Date.parse('2026-12-30T22:00:00Z'), vistos: tudo }); assert.deepStrictEqual([r.nivel, r.texto, r.a_ver], ['grave', 'A saída de hoje NÃO foi registrada na Expedição: 2 pedidos conferidos no checkout, nenhum bipado.', ['700', '701']]);
  /* o dia em andamento não entra no OK; o que ficou com problema entra */
  r = await medir(conf('2026-12-23', 500, 2), 'nao_expedido', { agora: MANHA }); assert.deepStrictEqual(r.a_ver, []);
  r = await medir(conf('2026-12-22', 1, 2), 'retido'); assert.deepStrictEqual([r.nivel, r.a_ver], ['alerta', ['1', '2']]);

  /* ═══ 3) quem fica de fora ═══ */
  r = await medir(Object.assign(conf('2026-12-22', 1, 2), conf('2026-12-22', 10, 3, { full_ml: true }), { abc: { conferido_em: '2026-12-22T18:00:00Z' }, 77: null, 78: { conferido_em: 'x' } }), 'expedido', { tratados: new Set(['2']) });
  assert.strictEqual(r.dias[0].conferidos, 1, 'fora: a venda Full, o cancelado já tratado e o registro torto');

  /* ═══ 4) a pergunta: fatias de 20, o dia mais novo primeiro, e a Expedição fora do ar não segura a tela ═══ */
  let q = diz('expedido'); await medir(Object.assign({}, conf('2026-12-21', 100, 25), conf('2026-12-22', 1, 25)), q);
  assert.deepStrictEqual([q.idas.map((x) => x.length), q.idas[0][0]], [[20, 20, 10], '1']);
  const cai = (quais) => { const c = diz('nao_sei'), v = c.consultar; c.consultar = async (ids, semResposta) => { if (quais(c.idas.length)) semResposta(); return v(ids); }; return c; };
  q = cai(() => true); r = await medir(conf('2026-12-22', 1, 200), q); assert.deepStrictEqual([q.idas.length, r.nivel, r.dias[0].incertos], [2, 'nao_sei', 200], 'duas perguntas seguidas sem resposta: para');
  q = { n: 0, consultar: async () => { q.n++; throw new Error('caiu'); } }; await medir(conf('2026-12-22', 1, 200), q); assert.strictEqual(q.n, 2, 'a que estoura conta igual');
  /* (Codex #2029) o "não sei" RESPONDIDO não é a Expedição fora: o pacote parado de um dia de trás ainda é achado */
  q = diz((i) => (i >= 500 ? 'nao_expedido' : 'nao_sei')); r = await medir(Object.assign({}, conf('2026-12-22', 1, 60), conf('2026-12-21', 500, 3)), q); assert.deepStrictEqual([q.idas.length, r.nivel, r.dias[1].faltam], [4, 'alerta', 3]);
  q = cai((n) => n === 0 || n === 2); await medir(conf('2026-12-22', 1, 100), q); assert.strictEqual(q.idas.length, 5, 'uma pergunta sem resposta no meio não para');

  /* ═══ 5) a rota, com a consulta de verdade no contrato da Expedição ═══ */
  process.env.ADMIN_KEY = 'chave-do-teste';
  const raiz = fs.mkdtempSync(path.join(require('os').tmpdir(), 'exp-ok-')); process.on('exit', () => fs.rmSync(raiz, { recursive: true, force: true })); let pasta = 0;
  const mundo = (o) => { const m = { t: NOITE, dir: path.join(raiz, String(++pasta)), idas: 0, fora: false, pedidos: {}, conf: conf('2026-12-22', 1, 3), admin: true };
    const exp = CONS.criar({ url: 'https://exp.test', chave: 'segredo-da-expedicao', agora: () => m.t, fetch: async (u) => { m.idas++; await null; if (m.fora) throw new Error('fora ' + u);
      return { status: 200, json: async () => ({ ok: true, pedidos: Object.fromEntries(new URL(u).searchParams.get('ids').split(',').map((id) => [id, m.pedidos[id] || { conhecido: false, status: null, coletado: false, bipado: false, lote_fechado: null }])) }) }; } });
    const rota = ROTA.criar(Object.assign({ EMPRESA: 'girassol', PREFIXO: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, lerChaveAdmin: (q2) => q2.headers['x-admin-key'] || null, validarSessao: (c) => c || null, expedicao: exp, temExpedicao: () => true, agora: () => m.t, env: {},
      deps: () => ({ ehAdmin: (s) => s === 'diego' || s === 'outra', CACHE_DIR: m.dir, readBody: async (q2) => q2.corpo, lerConferidos: () => { if (m.estoura) throw new Error('disco'); return m.conf; }, lerTratados: () => new Set() }) }, o));
    m.ok = (ids, cab) => m.ir(cab, 'POST', null, { ids });
    m.ir = async (cab, metodo, p, corpo) => { const res = {}; res.tratou = await rota({ headers: cab || { cookie: 'diego' }, corpo }, res, p || '/g/expedicao-saida', metodo || 'GET', new URL('http://x/')); return res; };
    return m; };
  let m = mundo();
  assert.strictEqual((await m.ir(null, 'GET', '/g/outra')).tratou, false);
  for (const cab of [{}, { cookie: 'estoquista' }, { 'x-admin-key': 'errada' }]) assert.deepStrictEqual([(await m.ir(cab)).st, m.idas], [404, 0], 'só o admin: ' + JSON.stringify(cab));
  assert.strictEqual((await m.ir(null, 'PUT')).st, 405);
  for (const cab of [{}, { cookie: 'estoquista' }]) assert.deepStrictEqual([(await m.ok(['1'], cab)).st, fs.existsSync(m.dir)], [404, false], 'o OK é só do admin');
  const [a, b] = await Promise.all([m.ir(), m.ir({ 'x-admin-key': 'chave-do-teste' })]);
  assert.deepStrictEqual([a.st, a.corpo.usa, a.corpo.ligada, a.corpo.nivel, b.corpo.texto, m.idas], [200, true, true, 'grave', a.corpo.texto, 1], 'dois ao mesmo tempo dividem a conta');
  assert.ok(!/segredo|CLIENTE/.test(JSON.stringify(a.corpo)));
  m.pedidos = { 1: { conhecido: true, status: 'coletado', coletado: true, bipado: true, lote_fechado: true, ciclo: '2026-12-22', retido: false } }; m.t += 4 * 60000; assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'vale 5 min');
  m.t += 2 * 60000; assert.strictEqual((await m.ir()).corpo.texto, 'Saída de ontem (22/12): 1 de 3 pedidos saiu em lote fechado na Expedição. 2 sem bipe.');
  /* (Codex #2029) o bipe sem a Expedição dizer que o lote FECHOU não é saída confirmada — nem na 1ª pergunta, nem na guarda de 2 min que outro usou */
  { const bip = { conhecido: true, status: 'pendente', coletado: false, bipado: true }, certo = Object.assign({}, bip, { lote_fechado: true });
    m = mundo(); m.pedidos = { 1: bip, 2: Object.assign({}, bip, { lote_fechado: null }), 3: certo }; assert.strictEqual((await m.ir()).corpo.texto, 'Saída de ontem (22/12): 3 pedidos, 1 confirmado em lote fechado na Expedição. De 2 a Expedição não soube dizer.');
    let idas = 0; const c1 = CONS.criar({ url: 'https://exp.test', chave: 'x', agora: () => 1, fetch: async () => { idas++; return { status: 200, json: async () => ({ ok: true, pedidos: { 1: bip, 2: certo } }) }; } });
    assert.deepStrictEqual([await c1.consultar(['1', '2']), await c1.consultar(['1', '2'], { loteFechado: true }), await c1.consultar(['1', '2']), idas], [{ 1: 'expedido', 2: 'expedido' }, { 1: 'nao_sei', 2: 'expedido' }, { 1: 'expedido', 2: 'expedido' }, 1], 'quem não pede a prova do lote segue lendo como sempre'); }
  m = mundo(); m.fora = true; assert.strictEqual((await m.ir()).corpo.nivel, 'nao_sei'); m.fora = false; m.t += 61000; assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'a falha vale só 1 min');
  m = mundo(); m.pedidos = { 1: { conhecido: true, status: 'pendente', coletado: false, bipado: true } }; assert.strictEqual((await m.ir()).corpo.nivel, 'alerta'); m.pedidos = {}; m.t += 125000; assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'a resposta pela metade também vale só 1 min');
  m = mundo(); m.conf = conf('2026-12-22', 1, 200); m.fora = true; await m.ir(); assert.strictEqual(m.idas, 2, 'fora do ar: a consulta de verdade avisa, e ninguém espera dez prazos');
  m = mundo(); m.conf = conf('2026-12-22', 1, 200); m.pedidos = Object.fromEntries(Object.keys(m.conf).map((id) => [id, { conhecido: true, vinculo_incerto: true, ciclo: null }])); await m.ir(); assert.strictEqual(m.idas, 10, 'respondeu que não sabe: segue perguntando');
  /* o OK: some pra quem deu, nas duas telas (é a mesma rota); não esconde do outro admin; fica no disco; e não pergunta de novo à Expedição */
  m = mundo(); r = (await m.ir()).corpo; assert.deepStrictEqual([r.nivel, r.a_ver], ['grave', ['1', '2', '3']]);
  let k = await m.ok(r.a_ver); assert.deepStrictEqual([k.st, k.corpo.ok, k.corpo.nivel, k.corpo.texto, m.idas], [200, true, 'vazio', '', 1]);
  assert.deepStrictEqual([(await m.ir()).corpo.nivel, (await m.ir({ cookie: 'outra' })).corpo.nivel, (await m.ir({ 'x-admin-key': 'chave-do-teste' })).corpo.nivel], ['vazio', 'grave', 'grave'], 'o OK de um não esconde do outro');
  await m.ok(['1'], { cookie: 'outra' }); assert.deepStrictEqual([(await m.ir()).corpo.nivel, (await m.ir({ cookie: 'outra' })).corpo.a_ver], ['vazio', ['2', '3']], 'cada um tem o seu');
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(m.dir, 'expedicao-saida-ok.json'), 'utf8'))).sort(), ['diego', 'outra']); assert.deepStrictEqual(fs.readdirSync(m.dir), ['expedicao-saida-ok.json'], 'sem sobra de gravação');
  /* só entra pedido que o checkout conferiu; corpo torto não grava */
  m = mundo(); for (const ruim of [undefined, {}, { ids: 'x' }, { ids: [] }, { ids: ['999', '__proto__', 'a1', null, '1'.repeat(30)] }, 'nada']) assert.strictEqual((await m.ir(null, 'POST', null, ruim)).st, 400, JSON.stringify(ruim)); assert.strictEqual(fs.existsSync(m.dir), false);
  assert.strictEqual((await m.ir(null, 'POST', null, JSON.stringify({ ids: [1] }))).corpo.a_ver.length, 2, 'o corpo em texto e o número também servem');
  assert.strictEqual((await m.ok(['2'], { cookie: 'diego', origin: 'https://outro.site', host: 'nosso' })).st, 403, 'de outro site não grava');
  /* 35 dias depois o OK velho sai do arquivo; estragado, começa outro; sem conseguir gravar, diz que não gravou */
  const guardado = () => JSON.parse(fs.readFileSync(path.join(m.dir, 'expedicao-saida-ok.json'), 'utf8'));
  await m.ok(['2'], { cookie: 'outra' }); m.t += 34 * 86400000; await m.ok(['3']); assert.deepStrictEqual([Object.keys(guardado().diego), Object.keys(guardado().outra)], [['1', '3'], ['2']]); m.t += 2 * 86400000; await m.ok(['3']); assert.deepStrictEqual([Object.keys(guardado().diego), guardado().outra], [['3'], undefined]);
  m = mundo(); fs.mkdirSync(m.dir); for (const lixo of ['{"diego":', '[]', 'null', '{"diego":7}']) { fs.writeFileSync(path.join(m.dir, 'expedicao-saida-ok.json'), lixo); assert.strictEqual((await m.ir()).corpo.nivel, 'grave', lixo); assert.strictEqual((await m.ok(['1', '2', '3'])).corpo.nivel, 'vazio', lixo); }
  m = mundo(); fs.mkdirSync(path.join(m.dir, 'expedicao-saida-ok.json'), { recursive: true }); assert.strictEqual((await m.ir()).corpo.nivel, 'grave', 'não leu os OK: o aviso aparece inteiro'); k = await m.ok(['1']); assert.deepStrictEqual([k.st, k.corpo.erro], [500, 'não consegui gravar o OK']);
  m = mundo(); m.estoura = true; assert.deepStrictEqual([(await m.ir()).st, (await m.ir()).corpo.ok], [500, false]); m.estoura = false; assert.strictEqual((await m.ir()).st, 200, 'e a falha não fica presa');
  /* sem a Expedição ligada */
  assert.deepStrictEqual((await mundo({ expedicao: null, temExpedicao: () => false }).ir()).corpo, { ok: true, empresa: 'girassol', usa: false }, 'a empresa sem o app: nada na tela');
  let c = (await mundo({ expedicao: null }).ir()).corpo; assert.deepStrictEqual([c.usa, c.ligada, c.nivel], [true, false, 'nao_sei']); assert.ok(/faltam as variáveis EXPEDICAO_URL_GIRASSOL e EXPEDICAO_KEY_GIRASSOL\.$/.test(c.texto), c.texto);
  c = (await mundo({ expedicao: null, env: { EXPEDICAO_URL_GIRASSOL: 'https://x', EXPEDICAO_KEY_GIRASSOL: '' } }).ir()).corpo; assert.ok(/falta a variável EXPEDICAO_KEY_GIRASSOL\.$/.test(c.texto), c.texto);
  c = (await mundo({ expedicao: null, env: { EXPEDICAO_URL_GIRASSOL: 'nada', EXPEDICAO_KEY_GIRASSOL: 'segredo' } }).ir()).corpo; assert.ok(/não é válido/.test(c.texto) && !/segredo/.test(c.texto), c.texto);

  /* ═══ 6) a ficha e a fábrica: ligado de verdade nas três ═══ */
  const CE = require('../lib/checkout/config-empresa'); assert.deepStrictEqual(['girassol', 'good', 'ambtotal'].map((e) => CE.configCheckout(e).expedicao), [true, false, false]);
  const fab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'fabrica-rotas-painel.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-expedicao-saida'\)\.criar\(\{ EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, expedicao: _expedicaoCanc,/.test(fab) && fab.includes('deps: () => ({ ehAdmin, CACHE_DIR, readBody, lerConferidos: () => readJson(CONFERIDOS_FILE, {}), lerTratados:') && fab.includes('if (await _rotaExpedicaoSaida(req, res, p, method, urlObj)) return true;'));

  /* ═══ 7) a peça DENTRO das duas telas montadas ═══ */
  const T = require('./_tela-empresa'), P = require('../lib/checkout/painel/painel-galpao');
  const peca = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-saida-expedicao.js'), 'utf8');
  for (const [emp, pasta] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['ambtotal', 'amb-checkout-offline']]) {
    const daEmpresa = peca.split('{{PREFIXO}}').join('/' + pasta);
    for (const [tela, html] of [['checkout', P.renderizar(require('../' + pasta + '/painel-marca'))], ['dashboard', T.telaDaEmpresa(emp)]]) {
      assert.strictEqual(html.split(daEmpresa).length, 2, emp + ' ' + tela + ': a peça entra uma vez, com o prefixo da empresa'); assert.strictEqual(html.split('id="saidaExpedicao"').length, 2, emp + ' ' + tela + ': um espaço só');
      assert.ok(html.split(daEmpresa).join('').includes('saidaExpedicaoLer();'), emp + ' ' + tela + ': a tela chama a leitura');
    }
  }
  /* a peça rodando */
  const tela = (o) => { const el = { style: {}, innerHTML: '' }, x = { t: 1e6, idas: [], admin: true, resp: { status: 200, ok: true, json: async () => ({ ok: true, nivel: 'grave', texto: 'NÃO <b>bipou</b>', dias: [{ dia: '2026-12-22', fechado: true, conferidos: 102, sairam: 0, lote_aberto: 0, retidos: 0, faltam: 102, incertos: 0, por_canal: { magalu: 40, ml: 61, '<x>': 1 }, pendentes: [] },
      { dia: '2026-12-21', fechado: true, conferidos: 9, sairam: 7, lote_aberto: 1, retidos: 0, faltam: 1, incertos: 0, por_canal: { magalu: 1, ml: 1 }, pendentes: [{ numero: '125<381', canal: 'magalu', lote_aberto: false }, { numero: '7', canal: 'ml', lote_aberto: true }] }] }) } };
    const g = { console, JSON, document: { visibilityState: 'visible', addEventListener: (n, f) => { x.volta = n === 'visibilitychange' ? f : null; }, getElementById: (i) => (i === 'saidaExpedicao' ? el : null) }, Date: { now: () => x.t }, esc: (s) => String(s).replace(/</g, '&lt;'), souAdmin: () => x.admin, fetch: (u, opc) => { x.idas.push(u); if (opc && opc.method === 'POST') x.mandou = opc.body; if (x.segura) return new Promise((s) => { x.solta = s; }); return x.resp === 'REDE' ? Promise.reject(new Error('rede')) : Promise.resolve(x.resp); } };
    Object.assign(g, o); vm.createContext(g); vm.runInContext(peca.split('{{PREFIXO}}').join('/g'), g); x.el = el; x.ler = async () => { vm.runInContext('saidaExpedicaoLer()', g); for (let i = 0; i < 12; i++) await null; }; x.ok = () => vm.runInContext('saidaExpedicaoOk()', g); x.tocar = () => vm.runInContext('_saidaExpAberta=!_saidaExpAberta;saidaExpedicaoPintar()', g); return x; };
  let x = tela(); await x.ler();
  assert.deepStrictEqual(x.idas, ['/g/expedicao-saida']); assert.ok(x.el.innerHTML.startsWith('🚨 NÃO &lt;b>bipou') && x.el.innerHTML.includes('>ver<') && !x.el.innerHTML.includes('Sem saída'), x.el.innerHTML);
  x.tocar(); for (const y of ['<b>22/12</b>: conferidos 102 · saíram em lote fechado 0 · sem bipe 102', 'Sem saída: Mercado Livre 61, Magalu 40, &lt;x> 1', 'saíram em lote fechado 7 · bipados com o lote aberto 1 · sem bipe 1', 'Sem saída: 125&lt;381 (Magalu), 7 (Mercado Livre, lote aberto)</div>']) assert.ok(x.el.innerHTML.includes(y), y + ' em ' + x.el.innerHTML);
  await x.ler(); assert.strictEqual(x.idas.length, 1, 'a tela se atualiza sem perguntar de novo'); x.t += 10 * 60000; await x.ler(); assert.strictEqual(x.idas.length, 2);
  x.admin = false; await x.ler(); assert.deepStrictEqual([x.el.innerHTML, x.el.style.display, x.idas.length], ['', 'none', 2], 'deixou de ser admin: some, e não pergunta');
  x.admin = true; await x.ler(); assert.strictEqual(x.idas.length, 3, 'voltou: pergunta na hora');
  /* o botão do OK */
  const comOk = (nivel, a_ver, texto) => ({ status: 200, ok: true, json: async () => ({ ok: true, nivel, texto: texto == null ? 'faltou' : texto, a_ver, dias: [] }) }), anda = async () => { for (let i = 0; i < 12; i++) await null; };
  for (const [n, a_ver, tem] of [['grave', ['1'], true], ['alerta', ['1'], true], ['alerta', [], false], ['ok', ['1'], false], ['nao_sei', [], false]]) { x = tela(); x.resp = comOk(n, a_ver); await x.ler(); assert.strictEqual(x.el.innerHTML.includes('onclick="saidaExpedicaoOk()">OK, já vi<'), tem, n + ' ' + a_ver.length); }
  x = tela(); x.resp = comOk('grave', ['11', '12']); await x.ler(); x.resp = comOk('vazio', [], ''); x.ok(); assert.ok(x.el.innerHTML.includes(' disabled onclick="saidaExpedicaoOk()"')); x.ok(); await anda();
  assert.deepStrictEqual([x.mandou, x.idas.length, x.el.innerHTML, x.el.style.display], ['{"ids":["11","12"]}', 2, '', 'none'], 'manda o que a tela mostrou, uma vez, e some');
  for (const ruim of ['REDE', { status: 500, ok: false, json: async () => ({ ok: false }) }, { status: 404, ok: false, json: async () => ({ error: 'not found' }) }]) { x = tela(); x.resp = comOk('grave', ['1']); await x.ler(); x.resp = ruim; x.ok(); await anda(); assert.ok(/faltou.*O OK não foi gravado/.test(x.el.innerHTML) && !x.el.innerHTML.includes('disabled'), 'não gravou: o aviso fica e diz'); }
  /* o OK no meio de uma leitura: a resposta velha não traz o aviso de volta */
  x = tela(); x.resp = comOk('grave', ['1']); await x.ler(); x.t += 11 * 60000; x.segura = true; await x.ler(); const velha = x.solta; x.segura = false; x.resp = comOk('vazio', [], ''); x.ok(); await anda(); velha(comOk('grave', ['1'])); await anda(); assert.strictEqual(x.el.innerHTML, '');
  /* voltou pra tela (o OK foi dado na outra): lê na hora */
  x = tela(); x.volta(); assert.strictEqual(x.idas.length, 0, 'antes da 1ª leitura, não'); x.resp = comOk('grave', ['1']); await x.ler(); x.resp = comOk('vazio', [], ''); x.volta(); await anda(); assert.deepStrictEqual([x.idas.length, x.el.innerHTML], [2, ''], 'mesmo que tenha acabado de ler (Codex #2061)');
  /* voltou com a 1ª leitura ainda vindo: vale a nova, não a velha; e durante o OK não se lê */
  x = tela(); x.segura = true; await x.ler(); const antiga = x.solta; x.segura = false; x.resp = comOk('vazio', [], ''); x.volta(); await anda(); antiga(comOk('grave', ['1'])); await anda(); assert.deepStrictEqual([x.idas.length, x.el.innerHTML], [2, '']);
  x = tela(); x.resp = comOk('grave', ['1']); await x.ler(); x.segura = true; x.ok(); x.volta(); assert.strictEqual(x.idas.length, 2); x.solta(comOk('vazio', [], '')); await anda(); assert.strictEqual(x.el.innerHTML, '');
  for (const resp of [{ status: 404 }, { status: 401 }, { status: 200, ok: true, json: async () => ({ ok: true, usa: false }) }]) { x = tela(); x.resp = resp; await x.ler(); assert.deepStrictEqual([x.el.innerHTML, x.el.style.display], ['', 'none']); }
  for (const resp of ['REDE', { status: 500, ok: false, json: async () => ({ ok: false }) }, { status: 502, ok: false, json: async () => { throw new Error('html'); } }]) { x = tela(); x.resp = resp; await x.ler(); assert.ok(x.el.innerHTML.startsWith('❔ Não consegui conferir'), x.el.innerHTML); }
  x = tela({ souAdmin: undefined }); await x.ler(); assert.ok(x.el.innerHTML.startsWith('🚨'), 'o dashboard (que não tem o souAdmin) mostra o que o servidor deixar');
  fim = true; console.log('ok — a saída foi registrada na Expedição? só o lote fechado conta, domingo e sábado como o dono disse, "não sei" nunca vira "não saiu", só o admin, nas duas telas');
})().catch((e) => { console.error(e); process.exit(1); });
