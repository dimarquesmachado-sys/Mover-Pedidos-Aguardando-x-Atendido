'use strict';
/* 07/12 — SONDA: a nota de compra (entrada, importação) como a API e o XML do Bling a trazem (lib/checkout/sonda-nf-compra + a
   rota <prefixo>/sonda-nf-compra?numero=). Passo 4 do WMS (docs/NORTE-WMS.md): antes do "📥 A guardar", ver o dado.

   O que se prova (o código de produção):
   A. a nota pelo número — de ENTRADA (tipo=0 na pergunta), com os zeros da frente como o Bling guarda (o filtro dele é exato) e
      as outras formas até achar; sem achar, a das recentes com esse número (07/12, a nota 12648 da AMB): só as do número
      pedido; a de entrada é a lida; o detalhe diz situação, finalidade,
      natureza, datas, os nomes dos campos e os itens (código, unidade, quantidade, id do produto, CFOP) — e quantos sem
      código ou sem o id do produto;
   B. o XML só do host do Bling, sem seguir redirecionamento: finalidade, tipo, CFOPs, importação (<DI>) e, por item, a
      unidade e a quantidade comercial e a tributável (e se alguma é diferente);
   C. as notas de entrada recentes, uma situação por vez, na janela folgada; o detalhe das mais novas (finalidade, natureza);
   D. falhas viram "não li" — nunca "não tem";
   E. NUNCA sai o contato (fornecedor: nome, documento, endereço); a rota é só do admin e pede o número. */
const assert = require('assert');
const S = require('../lib/checkout/sonda-nf-compra');

const AGORA = Date.parse('2026-12-07T13:00:00Z');
const NOTA = (extra) => Object.assign({ id: 501, numero: '001234', serie: 1, tipo: 0, finalidade: 1, situacao: { valor: 6 }, naturezaOperacao: { id: 77, descricao: 'Compra para comercialização (importação)' },
  dataEmissao: '2026-12-05 10:00:00', dataOperacao: '2026-12-05 10:00:00', xml: 'https://www.bling.com.br/relatorios/nfe.xml.php?chaveAcesso=1',
  contato: { nome: 'FORNECEDOR CHINA LTDA', numeroDocumento: '11222333000144', endereco: { endereco: 'RUA Y' } }, transporte: { etiqueta: { nome: 'FULANO' } },
  itens: [{ codigo: '10-LISA-G100', descricao: 'Lixa 100', unidade: 'UN', quantidade: 200, cfop: '3102', gtin: '7898693941822', produto: { id: 9001 } },
    { codigo: 'CX-ESP', descricao: 'Esponja', unidade: 'CX', quantidade: 5, cfop: '3102' }, { codigo: '', descricao: 'sem código', unidade: 'UN', quantidade: 1, cfop: '3102' }] }, extra || {});
const XML = '<nfeProc><NFe><infNFe Id="NFe1"><ide><natOp>COMPRA IMPORTACAO</natOp><tpNF>0</tpNF><finNFe>1</finNFe></ide><dest><xNome>FORNECEDOR CHINA LTDA</xNome></dest>' +
  '<det nItem="1"><prod><cProd>10-LISA-G100</cProd><cEAN>7898693941822</cEAN><CFOP>3102</CFOP><uCom>UN</uCom><qCom>200.0000</qCom><uTrib>UN</uTrib><qTrib>200.0000</qTrib><DI><nDI>1</nDI></DI></prod></det>' +
  '<det nItem="2"><prod><cProd>CX-ESP</cProd><cEAN>SEM GTIN</cEAN><CFOP>3102</CFOP><uCom>CX</uCom><qCom>5.0000</qCom><uTrib>UN</uTrib><qTrib>60.0000</qTrib></prod></det></infNFe></NFe></nfeProc>';

function mundo(op) {
  op = op || {};
  const cx = { idas: [], baixou: [], xml: op.xml === undefined ? XML : op.xml };
  cx.blingGet = async (c) => {
    cx.idas.push(c);
    if (op.estoura && op.estoura.test(c)) throw new Error('rede');
    if (op.falha && op.falha.test(c)) return { ok: false, status: 429, data: null };
    /* (o filtro do Bling é EXATO no número como ele guarda — com os zeros da frente — e no tipo; `solto`: um que devolve tudo) */
    const mn = /^\/nfe\?numero=(\d+)&tipo=(\d)&limite=20$/.exec(c);
    if (mn) { const todas = op.procura || [{ id: 500, numero: '001234', tipo: 1, situacao: 6, contato: { nome: 'CLIENTE X' } }, { id: 501, numero: '001234', tipo: 0, situacao: 6, dataEmissao: '2026-12-05' }, { id: 502, numero: '012340', tipo: 0 }];
      return { ok: true, status: 200, data: { data: op.solto ? todas : todas.filter((n) => String(n.numero) === mn[1] && String(n.tipo) === mn[2]) } }; }
    const ms = /^\/nfe\?tipo=0&situacao=(\d)&/.exec(c);
    if (ms) { const x = (op.recentes || {})[ms[1]]; return x === null ? { ok: false, status: 500, data: null } : { ok: true, status: 200, data: { data: x || [] } }; }
    if (c === '/nfe/501') return op.nota === null ? { ok: false, status: 404, data: null } : { ok: true, status: 200, data: { data: op.nota || NOTA() } };
    if (c === '/nfe/500') return { ok: true, status: 200, data: { data: NOTA({ id: 500, tipo: 1 }) } };
    const md = /^\/nfe\/(\d+)$/.exec(c);
    if (md) return (op.detalhes || {})[md[1]] ? { ok: true, status: 200, data: { data: op.detalhes[md[1]] } } : { ok: false, status: 404, data: null };
    return { ok: false, status: 404, data: null };
  };
  cx.fetch = async (u, o) => { cx.baixou.push([u, o]); if (cx.xml === 'ESTOURA') throw new Error('rede'); if (cx.xml === 403) return { ok: false, status: 403, text: async () => 'negado' };
    if (cx.xml && cx.xml.redireciona) return { ok: false, status: 302, headers: { get: () => cx.xml.redireciona }, text: async () => { throw new Error('não era pra ler'); } };
    return { ok: true, status: 200, text: async () => cx.xml }; };
  cx.rodar = (numero) => S.sondar({ blingGet: cx.blingGet, fetch: cx.fetch, numero: numero === undefined ? '1234' : numero, agora: () => AGORA });
  return cx;
}

(async () => {
  /* ═══ A. a nota pelo número ═══ */
  let m = mundo(), r = await m.rodar();
  assert.deepStrictEqual(r.procura, { veio: true, notas: [{ id: '501', numero: '001234', serie: null, tipo: 0, situacao: 6, data_emissao: '2026-12-05' }],
    tentativas: [{ forma: '001234', veio: true, notas: 1, com_o_numero: 1 }] }, 'a de entrada, com o número com os zeros como o Bling guarda');
  /* o filtro que devolvesse outras: só as do número pedido (o 12340 não) */
  m = mundo({ solto: true }); r = await m.rodar();
  assert.deepStrictEqual([r.procura.notas.map((n) => n.id), r.procura.tentativas], [['500', '501'], [{ forma: '001234', veio: true, notas: 3, com_o_numero: 2 }]]);
  assert.deepStrictEqual([r.nota.lida, r.nota.e_de_entrada, r.nota.id, r.nota.numero, r.nota.serie, r.nota.tipo, r.nota.situacao, r.nota.finalidade, r.nota.natureza_operacao, r.nota.data_emissao, r.nota.data_operacao],
    [true, true, '501', '001234', '1', 0, 6, 1, { id: '77', descricao: 'Compra para comercialização (importação)' }, '2026-12-05 10:00:00', '2026-12-05 10:00:00'], 'a de entrada é a lida');
  assert.deepStrictEqual(r.nota.itens.amostra, [
    { codigo: '10-LISA-G100', descricao: 'Lixa 100', unidade: 'UN', quantidade: 200, produto_id: '9001', cfop: '3102', gtin: '7898693941822' },
    { codigo: 'CX-ESP', descricao: 'Esponja', unidade: 'CX', quantidade: 5, produto_id: null, cfop: '3102', gtin: null },
    { codigo: null, descricao: 'sem código', unidade: 'UN', quantidade: 1, produto_id: null, cfop: '3102', gtin: null }]);
  assert.deepStrictEqual([r.nota.itens.n, r.nota.itens.sem_codigo, r.nota.itens.sem_produto_id], [3, 1, 2]);
  assert.deepStrictEqual(r.nota.itens.campos, ['cfop', 'codigo', 'descricao', 'gtin', 'produto.id', 'quantidade', 'unidade'], 'os nomes dos campos do item');
  assert.ok(r.nota.campos.includes('itens[].produto.id') && r.nota.campos.includes('naturezaOperacao.descricao') && !r.nota.campos.some((c) => /^contato|^transporte/.test(c)), 'os nomes dos campos da nota, sem o contato: ' + r.nota.campos.join(','));
  assert.deepStrictEqual([m.idas[0], m.idas.filter((c) => /^\/nfe\/\d+$/.test(c))[0]], ['/nfe?numero=001234&tipo=0&limite=20', '/nfe/501']);
  /* (07/12) o caso da AMB: ?numero=12648 volta vazio, ?numero=012648 acha — a de 6 dígitos primeiro, uma ida só */
  m = mundo({ procura: [{ id: 501, numero: '012648', tipo: 0 }] }); r = await m.rodar('12648');
  assert.deepStrictEqual([r.nota.lida, r.nota.id, m.idas.filter((c) => /numero=/.test(c))], [true, '501', ['/nfe?numero=012648&tipo=0&limite=20']]);
  /* guardado de outro jeito (sem zeros, 7 ou 9 dígitos): tenta até achar, e para */
  for (const [guardado, idas] of [['1234', ['001234', '1234']], ['0001234', ['001234', '1234', '0001234']], ['000001234', ['001234', '1234', '0001234', '000001234']], ['1234567', ['1234567']]]) {
    m = mundo({ procura: [{ id: 501, numero: guardado, tipo: 0 }] }); r = await m.rodar(guardado.replace(/^0+/, ''));
    assert.deepStrictEqual([r.nota.lida, r.procura.tentativas.map((x) => x.forma + ':' + x.com_o_numero), m.idas.filter((c) => /numero=/.test(c))],
      [true, idas.map((f, i) => f + ':' + (i === idas.length - 1 ? 1 : 0)), idas.map((f) => '/nfe?numero=' + f + '&tipo=0&limite=20')], guardado); }
  /* nenhuma em nenhuma forma: "nenhuma nota", com o que tentou */
  m = mundo({ procura: [] }); r = await m.rodar();
  assert.deepStrictEqual([r.procura.veio, r.procura.notas, r.procura.tentativas.map((x) => x.forma), r.nota], [true, [], ['001234', '1234', '0001234', '000001234'], { lida: false, motivo: 'nenhuma nota com esse número' }]);
  /* uma forma que não veio e as outras sem nada: "não sei", nunca "não tem"; a que não veio e a seguinte que acha: achou */
  m = mundo({ procura: [], falha: /numero=001234&/ }); r = await m.rodar();
  assert.deepStrictEqual([r.procura.veio, r.procura.http, r.procura.tentativas.length, r.nota], [false, 429, 4, { lida: false, motivo: 'a procura não veio' }]);
  m = mundo({ procura: [{ id: 501, numero: '1234', tipo: 0 }], falha: /numero=001234&/ }); r = await m.rodar();
  assert.deepStrictEqual([r.procura.veio, r.procura.tentativas, r.nota.id], [true, [{ forma: '001234', veio: false, http: 429 }, { forma: '1234', veio: true, notas: 1, com_o_numero: 1 }], '501']);
  /* só a de saída com esse número: não é a de compra — "nenhuma nota" (e o tipo vai na pergunta) */
  m = mundo({ procura: [{ id: 500, numero: '001234', tipo: 1 }] }); r = await m.rodar(); assert.deepStrictEqual([r.nota, m.idas.includes('/nfe/500')], [{ lida: false, motivo: 'nenhuma nota com esse número' }, false]);
  /* o filtro que devolvesse a de saída junto: a de entrada é a lida; só a de saída — ela, e diz que não é de entrada */
  m = mundo({ solto: true, procura: [{ id: 500, numero: '001234', tipo: 1 }] }); r = await m.rodar(); assert.deepStrictEqual([r.nota.lida, r.nota.e_de_entrada, r.nota.id], [true, false, '500']);
  /* (07/12, 2ª rodada: a 012648 da AMB não voltou pelo número) o número não acha: a das recentes com esse número é a lida */
  m = mundo({ procura: [], recentes: { 6: [{ id: 501, numero: '012648', tipo: 0, situacao: 6, dataEmissao: '2026-12-03 20:26:02' }], 7: [{ id: 777, numero: '012649', tipo: 0 }] } }); r = await m.rodar('12648');
  assert.deepStrictEqual([r.procura.veio, r.procura.notas, r.procura.na_lista_recente, r.nota.lida, r.nota.id, r.xml.lido],
    [true, [], [{ id: '501', numero: '012648', serie: null, tipo: 0, situacao: 6, data_emissao: '2026-12-03 20:26:02' }], true, '501', true]);
  /* a procura que não veio e a lista que tem: lê da lista (e a procura continua dizendo que não veio) */
  m = mundo({ procura: [], falha: /numero=/, recentes: { 6: [{ id: 501, numero: '012648', tipo: 0 }] } }); r = await m.rodar('12648');
  assert.deepStrictEqual([r.procura.veio, r.procura.na_lista_recente.length, r.nota.id], [false, 1, '501']);
  /* nem pelo número nem na lista: "nenhuma nota" (sem a lista no que achou) */
  m = mundo({ procura: [], recentes: { 7: [{ id: 777, numero: '012649', tipo: 0 }] } }); r = await m.rodar('12648');
  assert.deepStrictEqual([r.nota, 'na_lista_recente' in r.procura], [{ lida: false, motivo: 'nenhuma nota com esse número' }, false]);
  /* número com zeros, letras: só os dígitos, sem os zeros da frente */
  m = mundo(); r = await m.rodar('NF 0001234'); assert.deepStrictEqual([r.numero, m.idas[0]], ['1234', '/nfe?numero=001234&tipo=0&limite=20']);
  m = mundo(); r = await m.rodar(''); assert.deepStrictEqual([r.erro, m.idas], ['falta o número da nota', []], 'sem número: não pergunta nada');
  /* item com o código só dentro do produto */
  assert.deepStrictEqual(S.itemDaNota({ produto: { id: 5, codigo: 'P5', nome: 'Pê' }, quantidade: '3' }), { codigo: 'P5', descricao: 'Pê', unidade: null, quantidade: '3', produto_id: '5', cfop: null, gtin: null });

  /* ═══ B. o XML ═══ */
  m = mundo(); r = await m.rodar();
  assert.deepStrictEqual(r.xml, { tem_link: true, host: 'www.bling.com.br', http: 200, e_nfe: true, lido: true, finalidade: '1', tipo: '0', natureza: 'COMPRA IMPORTACAO', importacao: true, n_itens: 2, cfops: ['3102'],
    itens: [{ cProd: '10-LISA-G100', uCom: 'UN', qCom: '200.0000', uTrib: 'UN', qTrib: '200.0000', cEAN: '7898693941822' }, { cProd: 'CX-ESP', uCom: 'CX', qCom: '5.0000', uTrib: 'UN', qTrib: '60.0000', cEAN: 'SEM GTIN' }],
    unidade_diferente: true });
  assert.deepStrictEqual(m.baixou[0][1], { timeout: 15000, redirect: 'manual' }, 'não segue redirecionamento');
  /* link de fora do Bling: não baixa */
  m = mundo({ nota: NOTA({ xml: 'https://malicioso.example/x.xml' }) }); r = await m.rodar(); assert.deepStrictEqual([r.xml.lido, r.xml.motivo, m.baixou.length], [false, 'link_de_fora', 0]);
  m = mundo({ nota: NOTA({ xml: 'http://www.bling.com.br/x' }) }); r = await m.rodar(); assert.deepStrictEqual([r.xml, m.baixou.length], [{ tem_link: false }, 0], 'só https');
  m = mundo({ nota: NOTA({ xml: null }) }); r = await m.rodar(); assert.deepStrictEqual(r.xml, { tem_link: false });
  /* ═══ D. falhas: "não li", nunca "não tem" ═══ */
  for (const [x, esperado] of [[403, { lido: false, http: 403 }], ['ESTOURA', { lido: false, motivo: 'rede' }], ['<html>entrar</html>', { lido: false, motivo: 'nao_e_nfe', http: 200, e_nfe: false }],
    [{ redireciona: 'https://outro.example/' }, { lido: false, http: 302 }]]) {
    m = mundo({ xml: x }); r = await m.rodar();
    for (const k of Object.keys(esperado)) assert.deepStrictEqual(r.xml[k], esperado[k], JSON.stringify(x) + ' › ' + k);
    assert.ok(!('importacao' in r.xml) && !('itens' in r.xml), 'falha não vira "não é importação" nem "sem itens"');
  }
  const nenhumaVeio = (http) => ['001234', '1234', '0001234', '000001234'].map((forma) => ({ forma, veio: false, http }));
  m = mundo({ falha: /^\/nfe\?numero=/ }); r = await m.rodar(); assert.deepStrictEqual([r.procura, r.nota], [{ veio: false, http: 429, tentativas: nenhumaVeio(429) }, { lida: false, motivo: 'a procura não veio' }]);
  m = mundo({ estoura: /^\/nfe\?numero=/ }); r = await m.rodar(); assert.deepStrictEqual(r.procura, { veio: false, http: 0, tentativas: nenhumaVeio(0) });
  m = mundo({ procura: [] }); r = await m.rodar(); assert.deepStrictEqual(r.nota, { lida: false, motivo: 'nenhuma nota com esse número' });
  m = mundo({ nota: null }); r = await m.rodar(); assert.deepStrictEqual([r.nota, r.xml], [{ lida: false, http: 404 }, null]);

  /* ═══ C. as notas de entrada recentes ═══ */
  const rec = (id, data, extra) => Object.assign({ id, numero: String(id), tipo: 0, situacao: 6, dataEmissao: data, contato: { nome: 'ALGUÉM' } }, extra || {});
  m = mundo({ recentes: { 5: [rec(601, '2026-12-01')], 6: Array.from({ length: 100 }, (_, i) => rec(700 + i, '2026-11-' + String(10 + (i % 18)).padStart(2, '0'))), 7: null },
    detalhes: { 601: NOTA({ id: 601, finalidade: 1, naturezaOperacao: { id: 77 }, itens: [{ cfop: '3102' }, { cfop: '3102' }] }), 717: NOTA({ id: 717, finalidade: 4, naturezaOperacao: { id: 12 }, itens: [{ cfop: '1202' }] }) } });
  r = await m.rodar();
  assert.deepStrictEqual(r.recentes.janela, '2026-10-22 a 2026-12-09', 'a janela folgada (45 dias + a véspera, dois dias à frente)');
  assert.deepStrictEqual(r.recentes.por_situacao, { 5: { veio: true, notas: 1, pagina_cheia: false }, 6: { veio: true, notas: 100, pagina_cheia: true }, 7: { veio: false, http: 500 } });
  assert.ok(m.idas.includes('/nfe?tipo=0&situacao=5&dataEmissaoInicial=2026-10-22&dataEmissaoFinal=2026-12-09&limite=100&pagina=1'), 'uma situação por vez');
  assert.deepStrictEqual([r.recentes.total_visto, r.recentes.amostra.length, r.recentes.amostra[0].id], [101, 8, '601'], 'as 8 mais novas, a mais nova primeiro');
  assert.deepStrictEqual(r.recentes.amostra[0].detalhe, { lido: true, finalidade: 1, natureza_operacao: '77', n_itens: 2, cfops: ['3102'] });
  const d717 = r.recentes.amostra.find((x) => x.id === '717');
  assert.deepStrictEqual(d717 && d717.detalhe, { lido: true, finalidade: 4, natureza_operacao: '12', n_itens: 1, cfops: ['1202'] }, 'a devolução na lista: finalidade 4');
  assert.ok(r.recentes.amostra.some((x) => x.detalhe.lido === false && x.detalhe.http === 404), 'o detalhe que não veio: "não li"');

  /* ═══ E. nunca o contato; a rota só do admin ═══ */
  m = mundo({ recentes: { 6: [rec(601, '2026-12-01')] }, detalhes: { 601: NOTA({ id: 601 }) } }); r = await m.rodar();
  const txt = JSON.stringify(r);
  for (const gente of ['FORNECEDOR CHINA', '11222333000144', 'RUA Y', 'CLIENTE X', 'ALGUÉM', 'FULANO']) assert.ok(!txt.includes(gente), 'saiu dado do contato: ' + gente);

  const { criarDiagnostico } = require('../lib/checkout/diagnostico-empresa');
  const SN = require('../lib/checkout/sonda-nf-compra'), sondarReal = SN.sondar;
  for (const [emp, pref] of [['amb', '/amb-checkout-offline'], ['good', '/good-checkout-offline'], ['girassol', '/girassol-backup-offline']]) {
    const respostas = [], pedidos = [];
    const fake = { LOJA_MKT: {}, CACHE_DIR: '/tmp', ehAdmin: () => true, readJson: (f, d) => d, writeJson: () => {}, json: (res, code, o) => respostas.push({ code, o }), blingGet: async () => ({ ok: false, status: 404 }) };
    const base = new Proxy(fake, { get: (t, k) => (k in t ? t[k] : () => undefined) });
    let sess = null;
    const d = criarDiagnostico({ prefixo: pref, empresa: emp, base, nf: {}, comum: {}, produtos: {}, ciclo: {}, danfeSimplificado: {}, mlTokenManager: () => ({ garantirTokenML: async () => null }) });
    const h = d.rotasDiagnostico({ VERSAO: 'x', validarSessao: () => sess, supaCfg: () => ({}), readBody: async () => ({}) });
    const chamar = async (q) => { const u = new URL('http://x' + pref + '/sonda-nf-compra' + q); respostas.length = 0; const tratou = await h({ method: 'GET', url: u.pathname + u.search, headers: { cookie: 's=1' } }, {}, u); return [tratou, respostas[0]]; };
    process.env.ADMIN_KEY = 'adm';
    SN.sondar = async (o) => { pedidos.push(o.numero); assert.strictEqual(o.blingGet, fake.blingGet, emp + ': o Bling da empresa'); return { numero: o.numero, nota: { lida: false } }; };
    try {
      let [t, x] = await chamar('?numero=1234');
      assert.deepStrictEqual([t, x.code, x.o, pedidos], [true, 404, { error: 'not found' }, []], emp + ': sem admin, 404 e não pergunta ao Bling');
      [t, x] = await chamar('?numero=1234&k=errada'); assert.deepStrictEqual([x.code, pedidos], [404, []]);
      [t, x] = await chamar('?k=adm'); assert.deepStrictEqual([x.code, x.o, pedidos], [200, { ok: false, erro: 'passe ?numero=NUMERO_DA_NOTA_DE_COMPRA' }, []], emp + ': sem o número');
      [t, x] = await chamar('?k=adm&numero=NF%20001234'); assert.deepStrictEqual([x.code, x.o, pedidos], [200, { ok: true, numero: '001234', nota: { lida: false } }, ['001234']], emp + ': com a chave');
      sess = 'diego'; pedidos.length = 0;
      [t, x] = await chamar('?numero=77'); assert.deepStrictEqual([x.code, pedidos], [200, ['77']], emp + ': com a sessão de admin');
      SN.sondar = async () => { throw new Error('quebrou'); };
      [t, x] = await chamar('?numero=77'); assert.deepStrictEqual(x.o, { ok: false, erro: 'quebrou' }, emp + ': o erro vira resposta');
    } finally { SN.sondar = sondarReal; }
  }

  console.log('ok — sonda da nota de compra: a de entrada pelo número, os itens (código, unidade, quantidade, produto, CFOP), o XML (finalidade, importação, unidade comercial × tributável), as entradas recentes; falha é "não li"; sem o contato; só admin, nas três');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
