'use strict';
/* 18/12 — 🧩 JUNTAR E LIBERAR ESPAÇO: A CONTA (passo 8b2a do docs/NORTE-ESTOQUE-INTELIGENTE.md), pela peça de produção
   (lib/galpao-juntar › propor): os papéis primeiro (a casa nunca é origem e só recebe a peça solta dela; a reserva guarda caixa fechada
   da mesma forma; a solta de A/B não sobe), a regra de ganho (libera posição inteira, tira a solta do alto, leva a solta pra casa), só
   o que cabe pela conta (das duas empresas na posição) e só o que nenhuma lista escolheu. */
const assert = require('assert');
const J = require('../lib/galpao-juntar');

const EU = 'girassol';
const solta = (sku, qtd, cabem, extra) => Object.assign({ empresa: EU, sku, qtd, master: false, capacidade: cabem == null ? null : { caixas: cabem, tem: qtd, fonte: 'unidade' } }, extra || {});
const CX = { l: 40, a: 30, p: 30 };
const master = (sku, caixas, pc, cabem, extra) => Object.assign({ empresa: EU, sku, qtd: caixas * pc, master: true, por_caixa: pc, medida: CX,
  capacidade: cabem == null ? null : { caixas: cabem, tem: caixas, fonte: 'posicao' } }, extra || {});
const lpn = (sku, caixas, cabem, medida, extra) => Object.assign({ empresa: EU, sku, qtd: caixas * 6, master: true, lpn: true, caixas_medidas: Array.from({ length: caixas }, () => medida || CX),
  capacidade: { caixas: cabem, tem: caixas, fonte: 'caixas' } }, extra || {});
const Z = (zona, tipo) => ({ zona, tipo: tipo || (zona === 'empilhadeira' ? 'porta_palete' : 'estante') });
const tudoLivre = (itens) => {   /* (nenhuma lista aberta: tudo o que está contado está livre) */
  const l = {};
  for (const c of Object.keys(itens)) for (const it of itens[c]) if (it.empresa === EU) (l[it.sku] || (l[it.sku] = [])).push({ endereco: c, livre: it.qtd });
  return l;
};

/* ═══ 1. PRA CASA ═══ */
{ const posicoes = { 'A-01-01-01': Z('ouro'), 'C-07-03-01': Z('empilhadeira'), 'B-02-01-01': Z('ouro'), 'B-02-02-01': Z('mao') };
  const itens = {
    'A-01-01-01': [solta('LIXA', 5, 20)],                                   /* a casa: 5 de 20 */
    'C-07-03-01': [solta('LIXA', 4, 30)],                                   /* no alto, sozinha: sai toda e a posição fica livre */
    'B-02-01-01': [solta('LIXA', 30, 40), solta('FITA', 2, 10)],            /* embaixo, com outro produto: só o que cabe */
    'B-02-02-01': [solta('LIXA', 1, 40)],                                   /* (não sobra lugar pra ela) */
  };
  const casas = [{ empresa: EU, sku: 'LIXA', codigo: 'A-01-01-01', ja_esta: true, fixa: true }];
  const base = { empresa: EU, posicoes, itens, casas, livres: tudoLivre(itens), classes: { LIXA: 'A' } };
  let r = J.propor(base);
  assert.deepStrictEqual(r.propostas, [
    { empresa: EU, sku: 'LIXA', tipo: 'pra_casa', de: 'C-07-03-01', para: 'A-01-01-01', qtd: 4, libera: true, do_alto: true, para_tem: 5, para_cabem: 20 },
    { empresa: EU, sku: 'LIXA', tipo: 'pra_casa', de: 'B-02-02-01', para: 'A-01-01-01', qtd: 1, libera: true, do_alto: false, para_tem: 9, para_cabem: 20 },
    { empresa: EU, sku: 'LIXA', tipo: 'pra_casa', de: 'B-02-01-01', para: 'A-01-01-01', qtd: 10, libera: false, do_alto: false, para_tem: 10, para_cabem: 20 }],
    'o do alto primeiro, depois o que libera a posição, depois o resto até encher a casa (20)');
  assert.deepStrictEqual(r.resumo, { pra_casa: 3, reserva: 0, posicoes_livres: 2 });
  /* a casa com produto da outra empresa: a ocupação é do galpão */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 5, 20), { empresa: 'good', sku: 'BROCA', qtd: 5, master: false, capacidade: { caixas: 10, tem: 5, fonte: 'unidade' } }] }) }));
  assert.deepStrictEqual(r.propostas.map((p) => [p.de, p.qtd]), [['C-07-03-01', 4], ['B-02-02-01', 1]], 'a casa meio ocupada pela BROCA da GOOD: cabem 20 × (1 − 0,25 − 0,5) = 5');
  /* (o Codex, #1400) D6: a casa no porta-palete com outro produto, ou a bandeja com 2 outros: nada vai pra lá */
  { const comOutros = (outros, tipo) => J.propor(Object.assign({}, base, { posicoes: Object.assign({}, posicoes, { 'A-01-01-01': Z('ouro', tipo) }),
      itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 1, 100)].concat(outros) }) })).propostas.length;
    const outro = (empresa, sku) => ({ empresa, sku, qtd: 1, master: false, capacidade: { caixas: 100, tem: 1, fonte: 'unidade' } });
    assert.strictEqual(comOutros([outro('good', 'BROCA')], 'porta_palete'), 0, 'o palete é de um produto (a BROCA da GOOD)');
    assert.strictEqual(comOutros([outro(EU, 'FITA')], 'porta_palete'), 0, 'nem com o outro desta empresa');
    assert.strictEqual(comOutros([outro('good', 'BROCA'), outro(EU, 'FITA')], 'estante'), 0, 'a bandeja já com 2 outros');
    assert.strictEqual(comOutros([outro('good', 'LIXA'), outro(EU, 'FITA')], 'estante'), 0, 'o mesmo SKU da outra empresa é outro produto');
    assert.strictEqual(comOutros([outro('good', 'BROCA')], 'estante'), 3, 'a bandeja com 1 outro: até o que a ocupação deixa');
    assert.strictEqual(comOutros([], 'porta_palete'), 3, 'o palete só dele: vale'); }
  /* (o Codex, #1400) a ocupação exata: 1 de 3000 deixa 2999 (a arredondada dava 0% e mandava as 3000); 1 de 6 deixa 5 (a arredondada, 4) */
  { const ex = (tem, cabem, fonte) => J.propor({ empresa: EU, posicoes, casas, classes: {}, itens: { 'A-01-01-01': [solta('LIXA', tem, cabem)], 'B-02-02-01': [solta('LIXA', fonte, cabem)] },
      livres: { LIXA: [{ endereco: 'B-02-02-01', livre: fonte }] } }).propostas.map((p) => [p.qtd, p.libera]);
    assert.deepStrictEqual(ex(1, 3000, 3000), [[2999, false]]);
    assert.deepStrictEqual(ex(1, 6, 9), [[5, false]]);
    assert.deepStrictEqual(ex(1, 6, 5), [[5, true]]); }
  /* o da outra empresa sem a conta: não se sabe quanto sobra — nada */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 5, 20), { empresa: 'good', sku: 'BROCA', qtd: 5, master: false, capacidade: null }] }) }));
  assert.deepStrictEqual(r.propostas, [], 'a casa sem a conta de tudo o que tem: nada');
  /* o outro sem saber quantas caixas tem (a conta sem `tem`): nada */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 5, 20), { empresa: 'good', sku: 'BROCA', qtd: 5, master: true, capacidade: { caixas: 10, tem: null, fonte: 'produto' } }] }) }));
  assert.deepStrictEqual(r.propostas, [], 'sem quantas caixas o outro tem');
  /* 01/01/2027 (GPT GW08) o outro em caixas COM soltas junto: as soltas também ocupam; sem a medida da peça dele, nada */
  for (const [soltas, n] of [[{ tem: 10, cabem: 100 }, 3], [{ tem: 1, cabem: null }, 0]]) {
    r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 5, 20), { empresa: 'good', sku: 'BROCA', qtd: 60, master: true, capacidade: { caixas: 10, tem: 5, fonte: 'posicao', soltas } }] }) }));
    assert.strictEqual(r.propostas.reduce((t, p) => t + p.qtd, 0), n, '20 × (1 − 0,25 − 0,5 − 0,1) = 3; sem a medida, nenhuma');
  }
  /* a casa sem a conta da peça solta: nada */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 5, null)] }) }));
  assert.deepStrictEqual(r.propostas, []);
  /* a casa cheia: nada */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [solta('LIXA', 20, 20)] }) }));
  assert.deepStrictEqual(r.propostas, [], 'cheia');
  /* só o que está livre: a lista escolheu 3 das 4 do alto; a de baixo, toda */
  r = J.propor(Object.assign({}, base, { livres: { LIXA: [{ endereco: 'C-07-03-01', livre: 1 }, { endereco: 'B-02-01-01', livre: 30 }] } }));
  assert.deepStrictEqual(r.propostas.map((p) => [p.de, p.qtd, p.libera]), [['C-07-03-01', 1, false], ['B-02-01-01', 14, false]], 'a reservada fica (e a posição não fica livre)');
  /* a casa com caixa fechada dele: a solta não se mistura */
  r = J.propor(Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [master('LIXA', 1, 10, 4)] }) }));
  assert.deepStrictEqual(r.propostas, []);
  /* a casa sugerida onde ele NÃO está (o admin ainda não fixou): não é destino */
  r = J.propor(Object.assign({}, base, { casas: [{ empresa: EU, sku: 'LIXA', codigo: 'A-01-01-01', ja_esta: false, fixa: false }] }));
  assert.deepStrictEqual(r.propostas, []);
  /* a casa fixada no alto: a solta de A/B não sobe; a do C pode */
  const noAlto = Object.assign({}, base, { posicoes: Object.assign({}, posicoes, { 'A-01-01-01': Z('escada') }) });
  assert.deepStrictEqual(J.propor(noAlto).propostas, [], 'A no alto: nada');
  assert.strictEqual(J.propor(Object.assign({}, noAlto, { classes: { LIXA: 'C' } })).propostas.length, 3, 'o C pode');
  assert.strictEqual(J.propor(Object.assign({}, noAlto, { classes: {} })).propostas.length, 3, 'sem classe: pode');
  /* a casa fora das posições (defeito, sem cadastro): nada */
  assert.deepStrictEqual(J.propor(Object.assign({}, base, { posicoes: { 'C-07-03-01': Z('empilhadeira') } })).propostas, []);
  /* a casa VAZIA: só com o inventário terminado (D18) e a conta da peça ali */
  const vazia = Object.assign({}, base, { itens: Object.assign({}, itens, { 'A-01-01-01': [] }), casas: [{ empresa: EU, sku: 'LIXA', codigo: 'A-01-01-01', ja_esta: false, fixa: true }],
    cabeVazia: (c, s) => (c === 'A-01-01-01' && s === 'LIXA' ? { caixas: 6 } : null) });
  assert.deepStrictEqual(J.propor(vazia).propostas, [], 'o inventário andando: a casa sem nada contado pode só não ter sido contada');
  r = J.propor(Object.assign({}, vazia, { inventario_terminado: true }));
  assert.deepStrictEqual(r.propostas.map((p) => [p.de, p.qtd, p.para_tem]), [['C-07-03-01', 4, 0], ['B-02-02-01', 1, 4], ['B-02-01-01', 1, 5]], 'cabem 6');
  assert.deepStrictEqual(J.propor(Object.assign({}, vazia, { inventario_terminado: true, cabeVazia: () => { throw new Error('x'); } })).propostas, []);
  assert.deepStrictEqual(J.propor(Object.assign({}, vazia, { inventario_terminado: true, cabeVazia: undefined })).propostas, []);
  /* a outra empresa: as propostas são só da empresa pedida */
  assert.deepStrictEqual(J.propor(Object.assign({}, base, { empresa: 'good' })).propostas, []);
  /* o mesmo SKU da outra empresa na mesma posição (em caixa): é outro produto — a solta desta sai */
  r = J.propor(Object.assign({}, base, { itens: { 'A-01-01-01': [solta('LIXA', 5, 20)], 'B-02-01-01': [master('LIXA', 1, 10, 10, { empresa: 'good' }), solta('LIXA', 3, 40)] } , livres: { LIXA: [{ endereco: 'B-02-01-01', livre: 3 }] } }));
  assert.deepStrictEqual(r.propostas.map((p) => [p.de, p.qtd, p.libera]), [['B-02-01-01', 3, false]], 'a caixa da GOOD fica (e a posição não fica livre)');
  /* duas casas na mesma estante (D6): o que uma recebe conta na outra */
  { const it2 = { 'A-01-01-01': [solta('LIXA', 5, 20), solta('FITA', 2, 10)], 'C-07-03-01': [solta('LIXA', 4, 30)], 'B-02-02-01': [solta('FITA', 10, 40)] };
    r = J.propor(Object.assign({}, base, { itens: it2, livres: tudoLivre(it2), casas: casas.concat([{ empresa: EU, sku: 'FITA', codigo: 'A-01-01-01', ja_esta: true }]) }));
    assert.deepStrictEqual(r.propostas.map((p) => [p.sku, p.de, p.qtd]), [['LIXA', 'C-07-03-01', 4], ['FITA', 'B-02-02-01', 3]], '45% + 4/20 da LIXA = 65%: sobram 3 das 10 da FITA'); } }

/* ═══ 2. RESERVA ═══ */
{ const posicoes = { 'D-01-02-01': Z('empilhadeira'), 'D-01-03-01': Z('empilhadeira'), 'D-02-02-01': Z('empilhadeira'), 'A-02-01-01': Z('ouro') };
  const itens = {
    'D-01-02-01': [master('DISCO', 2, 10, 20)],    /* 10% — mal usada */
    'D-01-03-01': [master('DISCO', 12, 10, 20)],   /* 60% */
    'D-02-02-01': [master('DISCO', 5, 10, 20)],    /* 25% */
    'A-02-01-01': [solta('DISCO', 3, 40)],         /* a casa */
  };
  const casas = [{ empresa: EU, sku: 'DISCO', codigo: 'A-02-01-01', ja_esta: true, fixa: false }];
  const base = { empresa: EU, posicoes, itens, casas, livres: tudoLivre(itens), classes: { DISCO: 'A' } };
  let r = J.propor(base);
  assert.deepStrictEqual(r.propostas, [
    { empresa: EU, sku: 'DISCO', tipo: 'reserva', de: 'D-01-02-01', para: 'D-01-03-01', qtd: 20, caixas: 2, libera: true, do_alto: false, para_tem: 12, para_cabem: 20 },
    { empresa: EU, sku: 'DISCO', tipo: 'reserva', de: 'D-02-02-01', para: 'D-01-03-01', qtd: 50, caixas: 5, libera: true, do_alto: false, para_tem: 12, para_cabem: 20 }],
    'em 4 posições (espalhado): as menores vão pra que já tem mais, até onde cabe (12 + 2 + 5 = 19 de 20)');
  assert.deepStrictEqual(r.resumo, { pra_casa: 0, reserva: 2, posicoes_livres: 2 });
  /* sem estar espalhado (2 de reserva + a casa = 3: ainda espalhado) — tira a casa: só a mal usada sai */
  const so2 = Object.assign({}, base, { itens: { 'D-01-02-01': itens['D-01-02-01'], 'D-01-03-01': itens['D-01-03-01'] }, casas: [] });
  so2.livres = tudoLivre(so2.itens);
  assert.deepStrictEqual(J.propor(so2).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-01-03-01']]);
  /* (23/12, 6g4a2 — D22) a posição com peças SOLTAS junto das caixas (lib/galpao-forma-item) não é só de caixa fechada: o juntar não mexe
     nela — nem de origem (as 20 peças "fecham" 2 caixas de 10, mas 10 delas estão soltas), nem de destino */
  { const comSoltas = (cod) => Object.assign({}, base, { itens: Object.assign({}, itens, { [cod]: [Object.assign({}, itens[cod][0], { soltas: 10 })] }) });
    assert.deepStrictEqual(J.propor(comSoltas('D-01-02-01')).propostas.map((p) => [p.de, p.para]), [['D-02-02-01', 'D-01-03-01']], 'a origem com soltas fica onde está');
    assert.deepStrictEqual(J.propor(comSoltas('D-01-03-01')).propostas.filter((p) => p.de === 'D-01-03-01' || p.para === 'D-01-03-01'), [], 'o destino com soltas não recebe (nem sai)'); }
  const dois = Object.assign({}, so2, { itens: { 'D-01-03-01': itens['D-01-03-01'], 'D-02-02-01': itens['D-02-02-01'] } });
  dois.livres = tudoLivre(dois.itens);
  assert.deepStrictEqual(J.propor(dois).propostas, [], 'nenhuma mal usada (25% e 60%) e só 2 posições: mexer não paga');
  /* o destino sem lugar: nada */
  const cheia = Object.assign({}, so2, { itens: { 'D-01-02-01': itens['D-01-02-01'], 'D-01-03-01': [master('DISCO', 19, 10, 20)] } });
  cheia.livres = tudoLivre(cheia.itens);
  assert.deepStrictEqual(J.propor(cheia).propostas, [], '19 de 20: não cabem as 2');
  /* a casa nunca é origem, mesmo mal usada, e não recebe caixa de reserva */
  const casaCx = Object.assign({}, so2, { casas: [{ empresa: EU, sku: 'DISCO', codigo: 'D-01-02-01', ja_esta: true, fixa: true }] });
  assert.deepStrictEqual(J.propor(casaCx).propostas, [], 'a casa (2 caixas, 10%) não se esvazia');
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { casas: [{ empresa: EU, sku: 'DISCO', codigo: 'D-01-03-01', ja_esta: true, fixa: true }] })).propostas, [], 'nem recebe');
  /* (o Codex, #1400) a casa de outro produto (a fixada da GOOD, sem nada dela lá ainda) não recebe; sair dela pode */
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { casas: [{ empresa: 'good', sku: 'BROCA', codigo: 'D-01-03-01', ja_esta: false, fixa: true }] })).propostas, [], 'não recebe');
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { casas: [{ empresa: EU, sku: 'FITA', codigo: 'D-01-03-01', ja_esta: false, fixa: true }] })).propostas, [], 'nem a de outro produto desta empresa');
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { casas: [{ empresa: 'good', sku: 'DISCO', codigo: 'D-01-03-01', ja_esta: false, fixa: true }] })).propostas, [], 'nem a do mesmo SKU da GOOD');
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { casas: [{ empresa: 'good', sku: 'BROCA', codigo: 'D-01-02-01', ja_esta: false, fixa: true }] })).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-01-03-01']],
    'a casa da BROCA com as caixas do DISCO: elas saem (e a casa fica livre pra ela)');
  /* uma lista escolheu peça da que sairia: não sai */
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { livres: { DISCO: [{ endereco: 'D-01-02-01', livre: 19 }, { endereco: 'D-01-03-01', livre: 120 }] } })).propostas, []);
  /* com outro produto (da outra empresa) na origem ou no destino: nada fica livre / nada se mistura */
  const comOutro = (cod) => { const it = Object.assign({}, so2.itens); it[cod] = it[cod].concat([{ empresa: 'good', sku: 'BROCA', qtd: 1, master: false, capacidade: { caixas: 100, tem: 1, fonte: 'unidade' } }]); return Object.assign({}, so2, { itens: it }); };
  assert.deepStrictEqual(J.propor(comOutro('D-01-02-01')).propostas, [], 'a origem com a BROCA da GOOD não fica livre');
  assert.deepStrictEqual(J.propor(comOutro('D-01-03-01')).propostas, [], 'o destino com a BROCA: não se junta produto diferente');
  /* a forma: medida diferente, peças por caixa diferentes, com código × sem código — não se juntam */
  const forma = (b) => { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': itens['D-01-02-01'], 'D-01-03-01': [b] } }); o.livres = tudoLivre(o.itens); return J.propor(o).propostas; };
  assert.deepStrictEqual(forma(master('DISCO', 12, 10, 20, { medida: { l: 50, a: 30, p: 30 } })), [], 'outra medida');
  assert.strictEqual(forma(master('DISCO', 12, 10, 20, { medida: { l: 31, a: 41, p: 29 } })).length, 1, 'a mesma caixa (até 2 cm, em qualquer ordem)');
  assert.deepStrictEqual(forma(master('DISCO', 6, 20, 20)), [], 'outras peças por caixa');
  assert.deepStrictEqual(forma(lpn('DISCO', 12, 20)), [], 'com código × sem');
  /* as caixas com código: com as do destino da mesma medida */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [lpn('DISCO', 2, 20)], 'D-01-03-01': [lpn('DISCO', 12, 20)] } });
    o.livres = tudoLivre(o.itens);
    assert.deepStrictEqual(J.propor(o).propostas.map((p) => [p.de, p.para, p.caixas, p.qtd]), [['D-01-02-01', 'D-01-03-01', 2, 12]]);
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20, { l: 60, a: 40, p: 40 })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'caixas com código de outra medida');
    /* (o Codex, #1400) só com a medida IGUAL: a conta usa uma caixa de referência (a parecida muda a conta da posição juntada) */
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20, { l: 42, a: 30, p: 30 })];
    assert.deepStrictEqual(J.propor(o).propostas, [], '42 × 30 × 30 com 40 × 30 × 30: caixas diferentes');
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20, { l: 30, a: 40, p: 30 })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'as mesmas medidas em outra ordem: a conta não aceita');
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20, { l: 40.4, a: 30, p: 30 })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'a de 40,4 (a conta da posição juntada pode mudar: a caixa de referência)');
    /* cada caixa conta: uma diferente na origem ou no destino segura */
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20)];
    assert.strictEqual(J.propor(o).propostas.length, 1, 'todas iguais: juntam');
    o.itens['D-01-02-01'] = [Object.assign(lpn('DISCO', 2, 20), { caixas_medidas: [CX, { l: 40.2, a: 30, p: 30 }] })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'uma da origem diferente');
    o.itens['D-01-02-01'] = [lpn('DISCO', 2, 20)];
    o.itens['D-01-03-01'] = [Object.assign(lpn('DISCO', 12, 20), { caixas_medidas: Array.from({ length: 11 }, () => CX).concat([{ l: 40, a: 30, p: 30.3 }]) })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'uma do destino diferente');
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20)];
    o.itens['D-01-02-01'] = [Object.assign(lpn('DISCO', 2, 20), { caixas_medidas: [CX] })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'sem a medida de cada caixa: nada');
    o.itens['D-01-02-01'] = [Object.assign(lpn('DISCO', 2, 20), { caixas_medidas: [CX, { l: 40, a: 30 }] })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'uma caixa sem um lado: nada');
    o.itens['D-01-02-01'] = [lpn('DISCO', 2, 20, { l: 0, a: 30, p: 30 })];
    o.itens['D-01-03-01'] = [lpn('DISCO', 12, 20, { l: 0, a: 30, p: 30 })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'o lado zero não é medida (mesmo igual nas duas)');
    o.itens['D-01-03-01'] = [Object.assign(lpn('DISCO', 12, 20), { capacidade: { caixas: null, motivo: 'caixas_diferentes' } })];
    assert.deepStrictEqual(J.propor(o).propostas, [], 'o destino de caixas diferentes (sem conta)'); }
  /* (a outra mão) as com código não vão pra posição de caixa master sem código */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [lpn('DISCO', 2, 20)], 'D-01-03-01': [master('DISCO', 12, 10, 20)] } });
    o.livres = tudoLivre(o.itens);
    assert.deepStrictEqual(J.propor(o).propostas, [], 'com código pra sem'); }
  /* o destino conta o que já recebeu: 12 + 2 = 14 de 20 — as 7 não cabem mais */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [master('DISCO', 2, 10, 20)], 'D-01-03-01': [master('DISCO', 12, 10, 20)], 'D-02-02-01': [master('DISCO', 7, 10, 20)] } });
    o.livres = tudoLivre(o.itens);
    assert.deepStrictEqual(J.propor(o).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-01-03-01']]); }
  /* sem corrente: a que recebeu não sai, mesmo com outra que a comporta (a D-02-02-01, segura por uma lista) */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [master('DISCO', 1, 10, 20)], 'D-01-03-01': [master('DISCO', 5, 10, 20)], 'D-02-02-01': [master('DISCO', 2, 10, 20)] } });
    o.livres = { DISCO: [{ endereco: 'D-01-02-01', livre: 10 }, { endereco: 'D-01-03-01', livre: 50 }, { endereco: 'D-02-02-01', livre: 5 }] };
    assert.deepStrictEqual(J.propor(o).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-01-03-01']], 'a D-01-03-01 recebeu: não vai pra D-02-02-01'); }
  /* nem recebe a que vai sair: a "mesma caixa" de até 2 cm não é de mão dupla (40 ≈ 42, 40 ≈ 38, mas 42 ≠ 38) */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [master('DISCO', 1, 10, 20)], 'D-01-03-01': [master('DISCO', 5, 10, 20, { medida: { l: 42, a: 30, p: 30 } })],
    'D-02-02-01': [master('DISCO', 2, 10, 20, { medida: { l: 38, a: 30, p: 30 } })] } });
    o.livres = tudoLivre(o.itens);
    assert.deepStrictEqual(J.propor(o).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-01-03-01']], 'a de 38 não vai pra D-01-02-01, que vai ficar livre'); }
  /* a caixa master aberta (as peças não fecham caixas inteiras) não é caixa fechada */
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { itens: { 'D-01-02-01': [Object.assign(master('DISCO', 2, 10, 20), { qtd: 15 })], 'D-01-03-01': itens['D-01-03-01'] } })).propostas, []);
  /* sem a conta: nada */
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { itens: { 'D-01-02-01': [master('DISCO', 2, 10, null)], 'D-01-03-01': itens['D-01-03-01'] } })).propostas, []);
  /* a posição fora das cadastradas (defeito): não é origem nem destino */
  assert.deepStrictEqual(J.propor(Object.assign({}, so2, { posicoes: { 'D-01-03-01': Z('empilhadeira') } })).propostas, []);
  /* a de outra empresa não entra nas propostas desta */
  { const o = { empresa: EU, posicoes, itens: { 'D-01-02-01': [master('DISCO', 2, 10, 20, { empresa: 'good' })], 'D-01-03-01': [master('DISCO', 12, 10, 20, { empresa: 'good' })] }, casas: [], livres: {}, classes: {} };
    assert.deepStrictEqual(J.propor(o).propostas, []);
    assert.strictEqual(J.propor(Object.assign({}, o, { empresa: 'good', livres: { DISCO: [{ endereco: 'D-01-02-01', livre: 20 }, { endereco: 'D-01-03-01', livre: 120 }] } })).propostas.length, 1); }
  /* a posição que vai ficar livre não recebe; a que recebe não sai (sem corrente) */
  { const o = Object.assign({}, so2, { itens: { 'D-01-02-01': [master('DISCO', 1, 10, 20)], 'D-01-03-01': [master('DISCO', 2, 10, 20)], 'D-02-02-01': [master('DISCO', 3, 10, 20)] } });
    o.livres = tudoLivre(o.itens);
    assert.deepStrictEqual(J.propor(o).propostas.map((p) => [p.de, p.para]), [['D-01-02-01', 'D-02-02-01'], ['D-01-03-01', 'D-02-02-01']], 'as duas menores vão pra maior'); } }

/* ═══ a ordem e as entradas ruins ═══ */
{ const posicoes = { 'A-01-01-01': Z('ouro'), 'B-02-01-01': Z('ouro'), 'D-01-02-01': Z('empilhadeira'), 'D-01-03-01': Z('empilhadeira'), 'C-07-03-01': Z('empilhadeira') };
  const itens = { 'A-01-01-01': [solta('LIXA', 1, 50)], 'B-02-01-01': [solta('LIXA', 3, 40), solta('FITA', 1, 10)], 'C-07-03-01': [solta('LIXA', 2, 30), solta('FITA', 1, 10)],
    'D-01-02-01': [master('DISCO', 1, 10, 20)], 'D-01-03-01': [master('DISCO', 5, 10, 20)] };
  const r = J.propor({ empresa: EU, posicoes, itens, casas: [{ empresa: EU, sku: 'LIXA', codigo: 'A-01-01-01', ja_esta: true }], livres: tudoLivre(itens), classes: {} });
  assert.deepStrictEqual(r.propostas.map((p) => [p.tipo, p.de, p.libera, p.do_alto]), [['reserva', 'D-01-02-01', true, false], ['pra_casa', 'C-07-03-01', false, true], ['pra_casa', 'B-02-01-01', false, false]],
    'primeiro o que libera posição, depois o que tira do alto, depois o resto');
  assert.deepStrictEqual(J.propor(), { propostas: [], resumo: { pra_casa: 0, reserva: 0, posicoes_livres: 0 } });
  assert.deepStrictEqual(J.propor({ empresa: EU, posicoes, itens: { 'A-01-01-01': [null, { sku: '' }, { empresa: EU, sku: 'X', qtd: 0 }] }, casas: [null, { empresa: EU }], livres: null }).propostas, []);
  assert.deepStrictEqual([J.LIMIAR, J.ESPALHADO, J.ZONAS_ALTO], [0.2, 3, ['escada', 'empilhadeira']]); }

console.log('ok — 🧩 juntar (8b2a): a peça solta fora da casa vai pra casa até onde cabe (a do alto primeiro; a casa com caixa fechada, sugerida onde ele não está, no alto pra A/B, sem a conta ou vazia com o inventário andando: não); as caixas fechadas da reserva mal usada ou espalhada vão todas pra que já tem mais, da mesma forma e com lugar (a casa nunca sai nem recebe; outro produto, das duas empresas, segura); só o que nenhuma lista escolheu');
