'use strict';
/* 25/12/2026 — O COFRE DO FINANCEIRO DO MAGALU (lib/magalu-financeiro-cofre + a coleta em magalu-oauth).
   O dono: "nao tem como baixar esses dados e salvar tb em algum lugar? senao fica fazendo backfill baixando infinito. basta
   baixar 1 x e pronto … e criar tb uma rotina de sempre baixar e armazenar, pra ficar fácil de consultar".
   Exerce o código de produção:
     A. a peça — o registro, quem vence quando o pedido chega de novo, o arquivo ilegível que NÃO é regravado, o resumo;
     B. a coleta da API (magalu-oauth › cofre.coletar) com o Magalu de mentira: janelas de 15 dias, páginas, o dia de
        Brasília, e a coleta pela metade que não é registrada como feita;
     C. a carga do relatório do portal pelo DISCO (pedidos inventados): entra uma vez, sobe sem ele, e relatório de verdade NÃO
        fica no repositório, que é público (Codex 25/12, item 19);
     D. a rotina (só empresa conectada; a 1ª vez desde 05/05/2026, depois os últimos 60 dias) e as rotas, nas três. */
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-cofre-'));
for (const n of Object.keys(process.env)) if (/_MAGALU_CLIENT_(ID|SECRET|UUID)$/.test(n)) delete process.env[n];
Object.assign(process.env, { ADMIN_KEY: 'chave-do-teste', MAGALU_CLIENT_ID: 'cid', MAGALU_CLIENT_SECRET: 'segredo-do-teste-123',
  MAGALU_DATA_DIR: dir, MAGALU_NF_DIR: path.join(dir, 'nf'), EMPRESAS: 'girassol,good,amb' });

const L = require('../lib/magalu-financeiro-cofre');
const { resumirTransacoes } = require('../lib/magalu-financeiro-leitura');
const magalu = require('../magalu-oauth');

const tx = (category, subcategory, type, reais) => ({ category, subcategory, type, value: Math.round(reais * 100), normalizer: 100 });
/* um pedido inventado, no formato da API, e uma prévia */
const GRANDE = [tx('SALE', 'PRODUCT', 'CREDIT', 1000.00), tx('SHIPPING_COST', 'FREIGHT', 'DEBIT', 199.90), tx('FEES', 'PLATFORM', 'DEBIT', 11.00), tx('FEES', 'PAYMENT_PROCESSING', 'DEBIT', 20.00),
  tx('COMMISSION', 'SERVICE', 'DEBIT', 32.00), tx('COMMISSION', 'TECHNOLOGY', 'DEBIT', 96.00), tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 145.90)];
const PREVIA = [tx('SALE', 'PRODUCT', 'CREDIT', 100), tx('COMMISSION', 'SERVICE', 'DEBIT', 14.80)];
const semData = (r) => { const o = Object.assign({}, r); delete o.guardado_em; return o; };

/* ═══ A — a peça ═══ */
{
  assert.deepStrictEqual([L.codigoLimpo('LU-1500000000000001'), L.codigoLimpo(' 1500000000000001 '), L.codigoLimpo('lu-123456'), L.codigoLimpo('M-1'), L.codigoLimpo(''), L.codigoLimpo(null), L.codigoLimpo('12345')],
    ['1500000000000001', '1500000000000001', '123456', null, null, null, null], 'o código é o da API: só dígitos, sem o LU- do relatório');
  const g = L.registroDe(L.daApi(resumirTransacoes(GRANDE), '2026-11-24'));
  assert.deepStrictEqual(g, { dia: '2026-11-24', fonte: 'api', liquidado: true, cancelado: null, venda: 1000.00, servicos: 148.00, tarifa_fixa: 11.00, coparticipacao: 145.90, repasse: 695.10, devolucao: 0, frete_dito: true },
    'o pedido: serviços (comissão + intermediação) R$ 148,00 = 14,80%; tarifa fixa R$ 11; coparticipação R$ 145,90; repasse R$ 695,10');
  const pv = L.registroDe(L.daApi(resumirTransacoes(PREVIA), null));
  assert.deepStrictEqual([pv.liquidado, pv.coparticipacao, pv.servicos, pv.dia], [false, null, 14.80, null], 'a prévia: a coparticipação NÃO se sabe (null, nunca zero)');
  assert.strictEqual(L.registroDe({ fonte: 'relatorio', liquidado: true, coparticipacao: null, servicos: 5 }).coparticipacao, 0, 'liquidado sem coparticipação: zero');
  assert.strictEqual(L.registroDe({ fonte: 'relatorio', liquidado: false, coparticipacao: 9 }).coparticipacao, null, 'não liquidado: a coparticipação não vale ainda');
  assert.deepStrictEqual([L.registroDe({ fonte: 'x' }), L.registroDe({}), L.registroDe(null)], [null, null, null], 'sem fonte conhecida não há registro');
  const sinais = L.registroDe({ fonte: 'relatorio', liquidado: true, servicos: -35.21, tarifa_fixa: -5, coparticipacao: -46.9, repasse: -14.40, devolucao: -50, dia: '25/12/2026', cancelado: 'sim', venda: 'x' });
  assert.deepStrictEqual(sinais, { dia: null, fonte: 'relatorio', liquidado: true, cancelado: null, venda: null, servicos: 35.21, tarifa_fixa: 5, coparticipacao: 46.9, repasse: -14.40, devolucao: 50 },
    'o relatório traz as cobranças negativas: guarda positivo; o repasse mantém o sinal; dia e cancelado fora do formato não são inventados');

  const pastaA = fs.mkdtempSync(path.join(os.tmpdir(), 'cofre-a-'));
  let relogio = 0;
  const cofre = L.criarCofre({ pasta: pastaA, agora: () => 'T' + (++relogio) });
  assert.deepStrictEqual([cofre.ler('girassol', '1500000000000001'), cofre.resumo('girassol').pedidos, fs.existsSync(cofre.arquivo('girassol'))], [null, 0, false], 'cofre que não existe é vazio (e ler não cria arquivo)');
  const REL = { fonte: 'relatorio', dia: '2026-11-24', liquidado: true, cancelado: false, venda: 1000.00, servicos: 148.00, tarifa_fixa: 11, coparticipacao: 145.90, repasse: 695.10 };
  assert.strictEqual(cofre.guardar('girassol', 'LU-1500000000000001', REL), 'novo');
  assert.strictEqual(cofre.guardar('girassol', '1500000000000001', REL), 'igual', 'o mesmo de novo não regrava');
  assert.strictEqual(cofre.ler('girassol', '1500000000000001').guardado_em, 'T1', '…a data de guardado é a da 1ª vez');
  /* 1. liquidado nunca é trocado por não liquidado */
  assert.strictEqual(cofre.guardar('girassol', '1500000000000001', L.daApi(resumirTransacoes(PREVIA), null)), 'mantido', 'a prévia da API não desfaz o liquidado do relatório');
  assert.strictEqual(cofre.ler('girassol', '1500000000000001').coparticipacao, 145.90);
  /* 2. entre liquidados, a API vence o relatório — e herda o que só o relatório dizia (o cancelado) */
  const comDev = resumirTransacoes(GRANDE.concat([tx('REFUND', 'PRODUCT', 'DEBIT', 500.00)]));
  assert.strictEqual(cofre.guardar('girassol', '1500000000000001', L.daApi(comDev, null)), 'atualizado', 'a API liquidada (com a devolução que chegou depois) entra por cima do relatório');
  assert.deepStrictEqual(semData(cofre.ler('girassol', '1500000000000001')), { dia: '2026-11-24', fonte: 'api', liquidado: true, cancelado: false, venda: 1000.00, servicos: 148.00, tarifa_fixa: 11, coparticipacao: 145.90, repasse: 195.10, devolucao: 500.00, frete_dito: true },
    '…com a devolução e o repasse novo; o dia e o "não cancelado" do relatório ficam (a API não disse)');
  assert.strictEqual(cofre.guardar('girassol', '1500000000000001', REL), 'mantido', 'e o relatório não volta por cima da API liquidada');
  /* a prévia entra onde não há nada, e o liquidado (de qualquer fonte) a substitui */
  assert.strictEqual(cofre.guardar('girassol', '111111', L.daApi(resumirTransacoes(PREVIA), '2026-12-20')), 'novo');
  assert.strictEqual(cofre.guardar('girassol', '111111', Object.assign({}, REL, { dia: null, cancelado: null })), 'atualizado', 'o relatório liquidado substitui a prévia');
  assert.deepStrictEqual([cofre.ler('girassol', '111111').fonte, cofre.ler('girassol', '111111').dia], ['relatorio', '2026-12-20'], '…e o dia que a prévia sabia fica');
  /* o que ficou aprende o dia que só a fonte nova diz */
  assert.strictEqual(cofre.guardar('girassol', '222222', Object.assign({}, L.daApi(resumirTransacoes(GRANDE), null))), 'novo');
  assert.strictEqual(cofre.guardar('girassol', '222222', Object.assign({}, REL, { dia: '2026-11-25', cancelado: true })), 'atualizado', 'a API fica, mas aprende o dia e o cancelado do relatório');
  assert.deepStrictEqual([cofre.ler('girassol', '222222').fonte, cofre.ler('girassol', '222222').dia, cofre.ler('girassol', '222222').cancelado], ['api', '2026-11-25', true]);
  /* (25/12, os relatórios da AMBTotal e da Girassol) o zero que a API gravou sem a linha da coparticipação não vale como fechado: o relatório o corrige, e a leitura nova da API o desfaz */
  { const zero = { fonte: 'api', dia: '2026-12-12', liquidado: true, venda: 139.4, servicos: 20, tarifa_fixa: 5, coparticipacao: 0, repasse: 90 }, previa = Object.assign({}, zero, { liquidado: false, coparticipacao: null }), rel = Object.assign({}, zero, { fonte: 'relatorio', coparticipacao: 12.73, cancelado: false });
    const vai = (n, ...x) => { for (const y of x) cofre.guardar('zeros', n, y); const r = cofre.ler('zeros', n); return [r.fonte, r.liquidado, r.coparticipacao, r.devolucao]; };
    assert.deepStrictEqual([vai('700001', zero, previa), vai('700002', zero, rel), vai('700003', zero, rel, previa), vai('700004', rel, previa)], [['api', false, null, 0], ['relatorio', true, 12.73, 0], ['relatorio', true, 12.73, 0], ['relatorio', true, 12.73, 0]]);
    assert.deepStrictEqual([vai('700005', Object.assign({}, zero, { coparticipacao: 9 }), previa), vai('700006', Object.assign({}, zero, { coparticipacao: 9 }), rel), vai('700007', zero, Object.assign({}, rel, { liquidado: false }))], [['api', true, 9, 0], ['api', true, 9, 0], ['api', true, 0, 0]], 'o fechado com valor continua valendo, e a prévia do relatório não desfaz nada');
    assert.deepStrictEqual([vai('700008', Object.assign({}, zero, { devolucao: 50 }), rel), vai('700009', rel, Object.assign({}, previa, { devolucao: 50 }))], [['relatorio', true, 12.73, 50], ['relatorio', true, 12.73, 50]], 'a devolução que só a API diz não se perde');
    /* (Codex #1941) nem quando o relatório é lido outra vez; e a devolução maior que chega depois vale */
    assert.deepStrictEqual([vai('700010', rel, Object.assign({}, previa, { devolucao: 50 }), Object.assign({}, rel, { venda: 139.5 })), vai('700011', rel, Object.assign({}, previa, { devolucao: 50 }), Object.assign({}, previa, { devolucao: 80 }))].map((x) => x[3]), [50, 80]);
    /* (Codex #1941) o zero que a API DISSE (cobrou e devolveu) não é trocado pelo relatório velho nem pela prévia */
    const dito = Object.assign({}, zero, { frete_dito: true }); assert.deepStrictEqual([vai('700012', dito, rel), vai('700013', dito, previa), vai('700014', zero, dito, rel)], [['api', true, 0, 0], ['api', true, 0, 0], ['api', true, 0, 0]]);
    const creditado = L.daApi(resumirTransacoes([tx('SALE', 'PRODUCT', 'CREDIT', 50), tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 10), tx('SHIPPING_SHARE', 'FREIGHT', 'CREDIT', 10)]), null); assert.deepStrictEqual([creditado.frete_dito, L.daApi(resumirTransacoes(PREVIA), null).frete_dito, vai('700015', creditado, rel)], [true, false, ['api', true, 0, 0]]); }
  /* vários de uma vez, com o que não dá pra guardar contado */
  const c = cofre.guardarVarios('girassol', [Object.assign({ codigo: '333333' }, REL), Object.assign({ codigo: 'M-1' }, REL), { codigo: '444444', fonte: 'planilha' }, Object.assign({ codigo: '1500000000000001' }, REL), null], { nome: 'teste', de: '2026-11-01', ate: '2026-11-30' });
  assert.deepStrictEqual(c, { novo: 1, atualizado: 0, igual: 0, mantido: 1, recusado: 3 }, 'código ou fonte inválidos são RECUSADOS e contados');
  assert.deepStrictEqual([cofre.coletaDe('girassol', 'teste').de, cofre.coletaDe('girassol', 'teste').resultado.novo, cofre.coletaDe('girassol', 'outra')], ['2026-11-01', 1, null], 'a coleta fica registrada');
  cofre.guardarVarios('girassol', [], { nome: 'com-resultado', resultado: { novo: 7 } }); cofre.guardarVarios('girassol', [], { nome: 'resultado-torto', resultado: 'x' });
  assert.deepStrictEqual([cofre.coletaDe('girassol', 'com-resultado').resultado, cofre.coletaDe('girassol', 'resultado-torto').resultado], [{ novo: 7 }, { novo: 0, atualizado: 0, igual: 0, mantido: 0, recusado: 0 }], 'o resultado que quem coletou informa é o que fica; sem ele (ou torto), o desta gravação');
  const r = cofre.resumo('girassol');
  assert.deepStrictEqual([r.pedidos, r.liquidados, r.por_fonte, Object.keys(r.por_mes).sort(), r.por_mes['2026-11'].pedidos, r.por_mes['2026-11'].coparticipacao],
    [4, 4, { api: 2, relatorio: 2 }, ['2026-11', '2026-12'], 3, 437.70], 'o resumo: total, por fonte e por mês da compra');
  cofre.guardar('girassol', '666666', L.daApi(resumirTransacoes(PREVIA), '2026-12-21'));
  assert.deepStrictEqual([cofre.resumo('girassol').pedidos, cofre.resumo('girassol').liquidados, cofre.resumo('girassol').por_mes['2026-12']], [5, 4, { pedidos: 2, liquidados: 1, venda: 1100.00, servicos: 162.80, tarifa_fixa: 11, coparticipacao: 145.90 }],
    'a prévia conta como pedido, não como liquidado');
  assert.deepStrictEqual([cofre.ler('good', '1500000000000001'), cofre.resumo('good').pedidos], [null, 0], 'cada empresa tem o cofre dela');
  assert.throws(() => cofre.ler('../x', '123456'), /empresa inválida/, 'empresa não vira caminho de arquivo');
  /* outra instância lê o que foi gravado (o disco é a verdade) */
  assert.strictEqual(L.criarCofre({ pasta: pastaA }).ler('girassol', '333333').venda, 1000.00);

  /* (Codex, #1761) a gravação que FALHA não deixa na memória o que o disco não tem */
  {
    const p3 = fs.mkdtempSync(path.join(os.tmpdir(), 'cofre-falha-'));
    const c3 = L.criarCofre({ pasta: p3 });
    c3.guardar('girassol', '777001', REL);
    assert.strictEqual(c3.ler('girassol', '777001').venda, 1000.00);   /* agora o cofre está aberto na memória */
    const renomear = fs.renameSync; let falhas = 0;
    fs.renameSync = () => { falhas++; const er = new Error('ENOSPC: disco cheio'); er.code = 'ENOSPC'; throw er; };
    try {
      assert.throws(() => c3.guardar('girassol', '777002', REL), /ENOSPC/, 'a gravação que falha LANÇA');
      assert.throws(() => c3.guardarVarios('girassol', [], { nome: 'coleta-x', de: '2026-11-01', ate: '2026-11-02' }), /ENOSPC/);
    } finally { fs.renameSync = renomear; }
    assert.strictEqual(falhas, 2);
    assert.deepStrictEqual([c3.ler('girassol', '777002'), c3.coletaDe('girassol', 'coleta-x'), c3.resumo('girassol').pedidos], [null, null, 1], 'depois da falha, o que se lê é o que está no DISCO: o pedido e a coleta não entraram');
    assert.strictEqual(c3.guardar('girassol', '777002', REL), 'novo', 'e a nova tentativa GRAVA (não responde "igual")');
    assert.strictEqual(L.criarCofre({ pasta: p3 }).ler('girassol', '777002').venda, 1000.00, '…está no disco');
    /* quem recebe o resumo não mexe no cofre aberto */
    c3.guardarVarios('girassol', [], { nome: 'c1', de: '2026-11-01', ate: '2026-11-02' });
    c3.resumo('girassol').coletas.c1.de = 'mexido';
    assert.strictEqual(c3.coletaDe('girassol', 'c1').de, '2026-11-01');
  }

  /* arquivo que EXISTE e não pôde ser lido NÃO é regravado */
  for (const ruim of ['{ quebrado', '[]', '{"pedidos":[]}', 'null', '{"x":1}']) {
    const p2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cofre-ruim-'));
    const c2 = L.criarCofre({ pasta: p2 });
    fs.mkdirSync(path.dirname(c2.arquivo('girassol')), { recursive: true });
    fs.writeFileSync(c2.arquivo('girassol'), ruim);
    assert.throws(() => c2.guardar('girassol', '555555', REL), /não mexo nele/, 'cofre ilegível (' + ruim + '): guardar LANÇA');
    assert.throws(() => c2.ler('girassol', '555555'), /não mexo nele/, 'cofre ilegível: ler LANÇA (não responde "não tem")');
    assert.strictEqual(fs.readFileSync(c2.arquivo('girassol'), 'utf8'), ruim, '…e o arquivo fica como estava');
  }
}

function chamar(caminho) {
  return new Promise((ok, erro) => {
    const req = new EventEmitter(); req.method = 'GET'; req.headers = {}; req.url = caminho;
    const res = { _s: 0, _h: {}, setHeader(k, v) { this._h[k] = v; }, writeHead(s, h) { this._s = s; }, end(b) { ok(Object.assign(JSON.parse(String(b)), { _status: this._s })); } };
    magalu.tratar(req, res, new URL('http://x' + caminho)).then((tratou) => { if (!tratou) erro(new Error('ninguém tratou ' + caminho)); }, erro);
    setImmediate(() => req.emit('end'));
  });
}
const conectar = (emp) => fs.writeFileSync(path.join(dir, emp + '.json'), JSON.stringify({ refresh_token: 'r', access_token: 'acesso-do-teste', access_exp: Date.now() + 3600000 }));

(async () => {
  const _fetch = global.fetch;
  const pedidas = [];
  let respondeApi = () => [];
  global.fetch = async (url, o) => {
    const u = new URL(String(url));
    assert.strictEqual(u.origin + u.pathname, 'https://api.magalu.com/seller/v1/financial-analysis/orders', 'só a API financeira é chamada');
    assert.strictEqual(o.headers.Authorization, 'Bearer acesso-do-teste');
    const j = { gte: u.searchParams.get('purchased_at__gte'), lte: u.searchParams.get('purchased_at__lte'), offset: Number(u.searchParams.get('_offset')), limit: u.searchParams.get('_limit') };
    pedidas.push(j);
    const r = respondeApi(j);
    if (r && r.status) return { status: r.status, text: async () => r.corpo || '{}' };
    return { status: 200, text: async () => JSON.stringify({ results: r }) };
  };
  try {
    /* ═══ B — a coleta da API ═══ */
    conectar('good');
    const pedido = (cod, quando, txs) => ({ extras: { order_code: cod }, purchased_at: quando, transactions: txs });
    const cheia = Array.from({ length: 50 }, (_, i) => pedido(String(700000 + i), '2026-11-20T15:00:00Z', PREVIA));
    respondeApi = (j) => {
      if (j.gte > '2026-11-16') return [];                                         /* a janela mais nova: vazia */
      if (j.offset === 0) return cheia;                                            /* a mais velha: 50 + 2 */
      if (j.offset === 50) return [pedido('1500000000000001', '2026-11-25T01:30:00Z', GRANDE), { order_code: '800001', created_at: '2026-11-10T12:00:00Z', transactions: PREVIA }];
      return [];
    };
    const t = await magalu.cofre.coletar('good', '2026-11-01', '2026-11-30', 'api_pedida');
    assert.deepStrictEqual(t, { janelas: 2, vistos: 52, novo: 52, atualizado: 0, igual: 0, mantido: 0, recusado: 0 }, 'duas janelas de 15 dias, 52 pedidos guardados');
    assert.deepStrictEqual(pedidas.map((p) => [p.gte, p.lte, p.offset]), [
      ['2026-11-16T03:00:00.000Z', '2026-12-01T03:00:00.000Z', 0],
      ['2026-11-01T03:00:00.000Z', '2026-11-16T03:00:00.000Z', 0], ['2026-11-01T03:00:00.000Z', '2026-11-16T03:00:00.000Z', 50]],
      'as janelas cobrem o período em horário de BRASÍLIA (00:00 = 03:00Z) e ENCOSTAM uma na outra (nenhum instante fica de fora), e a página cheia pede a seguinte');
    /* (Codex, #1761) a compra na fração de segundo da divisa não cai em buraco: com o filtro inclusivo da API, entra */
    { conectar('amb'); const respostaDeAntes = respondeApi;
      const naDivisa = [pedido('810001', '2026-11-16T02:59:59.500Z', GRANDE), pedido('810002', '2026-12-01T02:59:59.999Z', GRANDE), pedido('810003', '2026-11-01T03:00:00.000Z', GRANDE)];
      respondeApi = (j) => (j.offset ? [] : naDivisa.filter((p) => p.purchased_at >= j.gte && p.purchased_at <= j.lte));
      const td = await magalu.cofre.coletar('amb', '2026-11-01', '2026-11-30', 'divisa');
      assert.deepStrictEqual([td.janelas, !!magalu.cofre.lib.ler('amb', '810001'), !!magalu.cofre.lib.ler('amb', '810002'), !!magalu.cofre.lib.ler('amb', '810003'), magalu.cofre.lib.ler('amb', '810001').dia, magalu.cofre.lib.ler('amb', '810002').dia],
        [2, true, true, true, '2026-11-15', '2026-11-30'], 'a compra das 02:59:59,500Z (23:59:59 de Brasília), a do último instante do período e a do primeiro entram');
      /* período de um dia só, e período que é múltiplo exato de 15 dias: uma janela e duas, sem janela vazia a mais */
      pedidas.length = 0; await magalu.cofre.coletar('amb', '2026-11-10', '2026-11-10', 'um-dia');
      assert.deepStrictEqual(pedidas.map((p) => [p.gte, p.lte]), [['2026-11-10T03:00:00.000Z', '2026-11-11T03:00:00.000Z']]);
      pedidas.length = 0; await magalu.cofre.coletar('amb', '2026-11-01', '2026-11-15', 'quinze');
      assert.deepStrictEqual(pedidas.map((p) => [p.gte, p.lte]), [['2026-11-01T03:00:00.000Z', '2026-11-16T03:00:00.000Z']]);
      pedidas.length = 0; fs.unlinkSync(magalu.cofre.lib.arquivo('amb')); respondeApi = respostaDeAntes; }
    const g = magalu.cofre.lib.ler('good', '1500000000000001');
    assert.deepStrictEqual([g.dia, g.fonte, g.liquidado, g.coparticipacao, g.servicos, g.tarifa_fixa, g.repasse], ['2026-11-24', 'api', true, 145.90, 148.00, 11, 695.10],
      'o pedido das 22h30 de Brasília do dia 24 (01h30Z do dia 25) é do dia 24; os valores são os da leitura de produção');
    assert.deepStrictEqual([magalu.cofre.lib.ler('good', '800001').dia, magalu.cofre.lib.ler('good', '700000').liquidado], ['2026-11-10', false], 'sem purchased_at vale o created_at; a prévia fica como prévia');
    assert.strictEqual(magalu.cofre.lib.coletaDe('good', 'api_pedida').vistos, 52, 'a coleta inteira é registrada');
    assert.deepStrictEqual(magalu.cofre.lib.coletaDe('good', 'api_pedida').resultado, { novo: 52, atualizado: 0, igual: 0, mantido: 0, recusado: 0 }, 'o resultado registrado é o da coleta INTEIRA (em 25/12 saía zerado: era o da última gravação, vazia)');
    /* de novo: nada muda, nada é regravado */
    const antes = fs.statSync(magalu.cofre.lib.arquivo('good')).mtimeMs; pedidas.length = 0;
    const t2 = await magalu.cofre.coletar('good', '2026-11-01', '2026-11-30', 'api_pedida2');
    assert.deepStrictEqual([t2.novo, t2.atualizado, t2.igual], [0, 0, 52], 'a 2ª coleta do mesmo período não muda nada');
    assert.strictEqual(magalu.cofre.lib.resumo('good').pedidos, 52);
    assert.ok(fs.statSync(magalu.cofre.lib.arquivo('good')).mtimeMs >= antes, 'o arquivo segue lá');
    /* a coleta pela metade NÃO é registrada como feita, e o que a janela boa trouxe fica */
    conectar('amb');
    for (const [oQue, resp, re] of [['HTTP 500', { status: 500 }, /respondeu 500/], ['HTTP 429', { status: 429 }, /respondeu 429/], ['corpo que não é JSON', { status: 200, corpo: '<html>' }, /não é JSON/], ['sem a lista', { status: 200, corpo: '{"erro":"x"}' }, /sem a lista/]]) {
      respondeApi = (j) => (j.gte > '2026-11-16' ? [pedido('900001', '2026-11-20T15:00:00Z', GRANDE)] : (resp.corpo ? resp : { status: resp.status }));
      await assert.rejects(() => magalu.cofre.coletar('amb', '2026-11-01', '2026-11-30', 'api_historico'), re, oQue + ': a coleta LANÇA');
      assert.deepStrictEqual([magalu.cofre.lib.coletaDe('amb', 'api_historico'), !!magalu.cofre.lib.ler('amb', '900001')], [null, true], oQue + ': não fica registrada como feita, e a janela que deu certo ficou guardada');
    }
    respondeApi = () => cheia;   /* a janela que nunca acaba */
    await assert.rejects(() => magalu.cofre.coletar('amb', '2026-11-20', '2026-11-30', 'api_historico'), /coleta incompleta/, 'janela que estoura o teto: incompleta, LANÇA');
    for (const [de, ate] of [['2026-11-30', '2026-11-01'], ['30/11/2026', '2026-11-30'], ['', '']]) await assert.rejects(() => magalu.cofre.coletar('amb', de, ate, 'x'), /período inválido/);
    await assert.rejects(() => magalu.cofre.coletar('empresa-que-nao-existe', '2026-11-01', '2026-11-02', 'x'), /empresa inválida/);
    assert.deepStrictEqual([magalu.cofre.diaBrasilia('2026-11-25T02:59:59Z'), magalu.cofre.diaBrasilia('2026-11-25T03:00:00Z'), magalu.cofre.diaBrasilia('x'), magalu.cofre.diaBrasilia(null)], ['2026-11-24', '2026-11-25', null, null]);

    /* ═══ C — a carga do relatório, pelo DISCO (`<MAGALU_DATA_DIR>/carga/`) ═══ */
    conectar('girassol');
    assert.deepStrictEqual(magalu.cofre.carga('girassol'), [], 'sem a pasta da carga (o servidor de hoje, sem o arquivo no repositório): nada a carregar, e não falha');
    const P = (codigo, dia, venda, coparticipacao, cancelado) => ({ codigo, dia, venda, servicos: Math.round(venda * 14.8) / 100, tarifa_fixa: 5, coparticipacao, repasse: Math.round((venda * 0.852 - 5 - coparticipacao) * 100) / 100, cancelado, liquidado: true });
    const doc = { empresa: 'girassol', de: '2026-01-01', ate: '2026-03-31', pedidos: [P('1500000000000101', '2026-01-10', 100, 20, false), P('1500000000000102', '2026-02-11', 200, 0, false), P('1500000000000103', '2026-03-12', 300, 40.90, true)] };
    const pastaCarga = path.join(dir, 'carga'); fs.mkdirSync(pastaCarga);
    assert.deepStrictEqual(magalu.cofre.carga('girassol'), [], 'a pasta vazia também não falha');
    fs.writeFileSync(path.join(pastaCarga, 'relatorio-girassol-2026.json'), JSON.stringify(doc));
    fs.writeFileSync(path.join(pastaCarga, 'anotacao.txt'), 'x');
    const carga = magalu.cofre.carga('girassol');
    assert.deepStrictEqual([carga.length, carga[0].arquivo, carga[0].resultado], [1, 'relatorio-girassol-2026.json', { novo: 3, atualizado: 0, igual: 0, mantido: 0, recusado: 0 }], 'os pedidos do relatório entram no cofre');
    const rg = magalu.cofre.lib.resumo('girassol');
    assert.deepStrictEqual([rg.pedidos, rg.por_fonte, Object.keys(rg.por_mes).length, rg.por_mes.sem_dia, rg.por_mes['2026-03'].coparticipacao], [3, { api: 0, relatorio: 3 }, 3, undefined, 40.90]);
    const um = doc.pedidos[0];
    assert.deepStrictEqual(semData(magalu.cofre.lib.ler('girassol', um.codigo)), { dia: um.dia, fonte: 'relatorio', liquidado: true, cancelado: false, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: 20, repasse: 60.2, devolucao: 0 });
    assert.deepStrictEqual(magalu.cofre.carga('girassol'), [], 'a carga entra UMA vez');
    assert.deepStrictEqual(magalu.cofre.carga('good'), [], 'o relatório da Girassol não entra (nem atrapalha) no cofre da GOOD');
    /* o caso de 25/12: o cofre JÁ tinha a carga e o arquivo saiu — os pedidos ficam, e a rotina segue */
    fs.unlinkSync(path.join(pastaCarga, 'relatorio-girassol-2026.json'));
    assert.deepStrictEqual([magalu.cofre.carga('girassol'), magalu.cofre.lib.resumo('girassol').pedidos, !!magalu.cofre.lib.coletaDe('girassol', 'relatorio:relatorio-girassol-2026.json')], [[], 3, true], 'tirar o arquivo não tira nada do cofre');
    /* relatório de outra empresa com o nome desta, ou sem a lista: LANÇA (não entra) */
    for (const ruim of [Object.assign({}, doc, { empresa: 'good' }), { empresa: 'girassol' }]) {
      fs.writeFileSync(path.join(pastaCarga, 'relatorio-girassol-ruim.json'), JSON.stringify(ruim));
      assert.throws(() => magalu.cofre.carga('girassol'), /não é da empresa girassol ou não tem a lista/);
    }
    fs.unlinkSync(path.join(pastaCarga, 'relatorio-girassol-ruim.json'));
    /* (Codex 25/12, item 19 — P1) o repositório é PÚBLICO: relatório de vendas de verdade não volta. Acusa as pastas antigas e
       qualquer arquivo de dados com muitos pedidos do Magalu (o número tem 16 dígitos e começa com 15; os inventados, com 1500000000) */
    { const raiz = path.join(__dirname, '..');
      for (const velho of ['magalu-oauth/carga', 'magalu-oauth/relatorios', 'scripts/fixtures/magalu-relatorio-girassol-2026.json']) assert.ok(!fs.existsSync(path.join(raiz, velho)), velho + ' não pode voltar pro repositório público: relatório real vai pro Financeiro da empresa');
      const reais = (txt) => new Set((txt.match(/(?<!\d)15\d{14}(?!\d)/g) || []).filter((n) => !n.startsWith('1500000000'))).size;
      assert.deepStrictEqual([reais('"1512345678901234","LU-1512345678901235" 1500000000000001'), reais('15123456789012345')], [2, 0], 'o detector conta pedido, não número maior');
      const cheios = [];
      const varrer = (pasta) => { for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
        if (d.name === 'node_modules' || d.name === '.git') continue;
        const arq = path.join(pasta, d.name);
        if (d.isDirectory()) varrer(arq);
        else if (/\.(json|csv|txt|md|js|tsv)$/i.test(d.name) && reais(fs.readFileSync(arq, 'utf8')) > 5) cheios.push(path.relative(raiz, arq));
      } };
      varrer(raiz);
      assert.deepStrictEqual(cheios, [], 'arquivo com lista de pedidos reais do Magalu no repositório público'); }
    assert.deepStrictEqual(magalu.cofre.carga('good'), [], 'empresa sem relatório: nada');

    /* ═══ D — a rotina e as rotas ═══ */
    fs.unlinkSync(path.join(dir, 'amb.json'));   /* a AMB não está conectada */
    pedidas.length = 0; respondeApi = () => [];
    const HOJE = magalu.cofre.diaBrasilia(new Date().toISOString());
    const rot = await magalu.cofre.rotina('teste');
    assert.deepStrictEqual([rot.amb, rot.girassol.coleta.nome, rot.girassol.coleta.erro, rot.good.coleta.nome], [{ pulou: 'não conectada ao Magalu' }, 'api_historico_2', null, 'api_historico_2'], 'só empresa conectada; a 1ª vez é o histórico');
    assert.strictEqual(pedidas.filter((p) => p.gte === '2026-05-05T03:00:00.000Z').length, 2, 'o histórico começa em 05/05/2026 (onde a API começa), pras duas conectadas');
    pedidas.length = 0;
    const rot2 = await magalu.cofre.rotina('teste');
    assert.deepStrictEqual([rot2.girassol.coleta.nome, rot2.good.coleta.nome], ['api_diaria', 'api_diaria'], 'depois do histórico feito, é a diária');
    const maisVelha = pedidas.map((p) => p.gte).sort()[0];
    assert.strictEqual(Math.round((Date.parse(HOJE + 'T03:00:00Z') - Date.parse(maisVelha)) / 86400000), 60, 'a diária relê só os últimos 60 dias');

    for (const emp of ['girassol', 'good', 'amb']) {
      const st = await chamar('/magalu/financeiro-cofre?empresa=' + emp);
      assert.deepStrictEqual([st.ok, st.api_desde, typeof st.guardado.pedidos, typeof st.guardado.por_mes], [true, '2026-05-05', 'number', 'object'], emp + ': a rota mostra o que tem guardado');
      assert.ok(!/acesso-do-teste|segredo-do-teste|chave-do-teste/.test(JSON.stringify(st)), emp + ': nenhuma credencial na resposta');
    }
    assert.strictEqual((await chamar('/magalu/financeiro-cofre?empresa=girassol')).guardado.pedidos, 3);
    const reg = await chamar('/magalu/financeiro-cofre?empresa=girassol&code=LU-' + um.codigo);
    assert.deepStrictEqual([reg.code, reg.registro.coparticipacao, reg.registro.fonte], [um.codigo, um.coparticipacao, 'relatorio'], 'a rota devolve o registro de um pedido');
    assert.deepStrictEqual([(await chamar('/magalu/financeiro-cofre?empresa=girassol&code=999999999')).registro, (await chamar('/magalu/financeiro-cofre?empresa=girassol&code=abc'))._status, (await chamar('/magalu/financeiro-cofre?empresa=xx'))._status], [null, 400, 400]);
    pedidas.length = 0;
    const disp = await chamar('/magalu/financeiro-coletar?empresa=good&de=2026-12-01&ate=2026-12-10');
    assert.deepStrictEqual([disp.ok, disp.disparou, disp.acompanhe], [true, true, '/magalu/financeiro-cofre?empresa=good'], 'a rota dispara a coleta em segundo plano');
    await magalu.cofre.estado('good').promessa;
    assert.deepStrictEqual([magalu.cofre.estado('good').rodando, magalu.cofre.estado('good').erro, pedidas[0].gte], [false, null, '2026-12-01T03:00:00.000Z']);
    assert.deepStrictEqual([(await chamar('/magalu/financeiro-coletar?empresa=good&de=2026-12-10&ate=2026-12-01'))._status, (await chamar('/magalu/financeiro-coletar?empresa=good&de=2026-12-10'))._status], [400, 400], 'período torto é recusado');
    /* uma coleta de cada vez por empresa */
    let soltar; respondeApi = () => []; const trava = new Promise((r) => { soltar = r; });
    const fetchRapido = global.fetch; global.fetch = async (...a) => { await trava; return fetchRapido(...a); };
    assert.strictEqual(magalu.cofre.disparar('good', '2026-12-01', '2026-12-02', 'a').disparou, true);
    assert.deepStrictEqual(magalu.cofre.disparar('good', '2026-12-01', '2026-12-02', 'b'), { disparou: false, motivo: 'já tem uma coleta desta empresa em andamento' });
    soltar(); await magalu.cofre.estado('good').promessa; global.fetch = fetchRapido;
    /* falha na coleta em segundo plano: fica dita no estado e na rota */
    respondeApi = () => ({ status: 503 });
    const logErro = console.error; console.error = () => {};
    try { magalu.cofre.disparar('good', '2026-12-01', '2026-12-02', 'c'); await magalu.cofre.estado('good').promessa; } finally { console.error = logErro; }
    assert.match((await chamar('/magalu/financeiro-cofre?empresa=good')).coleta_agora.erro, /respondeu 503/, 'a rota mostra o erro da última coleta');
  } finally { global.fetch = _fetch; }

  console.log('ok — o cofre do financeiro do Magalu: cada pedido guardado uma vez por empresa (liquidado não é desfeito, a API vence o relatório, cofre ilegível não é regravado); a coleta da API em janelas de Brasília; o relatório do portal como carga, pelo disco (nunca pelo repositório); a rotina (histórico desde 05/05, depois 60 dias) e as rotas nas três');
  process.exit(0);   /* o módulo do Magalu agenda rotinas: sem isto o teste não termina */
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
