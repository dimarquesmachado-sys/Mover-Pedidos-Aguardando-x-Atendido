'use strict';
/* 30/12/2026 — as vendas do Mercado Livre com dinheiro devolvido, pelo extrato do Mercado Pago (lib/checkout/devolvidos-ml-extrato), e a entrada delas na
   conferência das notas (lib/checkout/notas-cancelados-mkt). O dono: "Nao da pra fazer no achismo. Tem.q ser no centavo, real, com prova e conferência".
   Com um Mercado Pago, um Mercado Livre e um Bling de mentira. Prova:
   A) o devolvido é `mediation` menos `mediation_cancel`, no centavo; tarifa devolvida e reserva não entram; o carrinho é um pedido só; duas linhas iguais são duas;
   B) valor ilegível = sem número (nunca zero); o ML voltou atrás por inteiro = `desfeito`; devolução sem o nº da venda é aviso;
   C) o dia da compra vem do ML uma vez por venda; o ML que recusa (429) para a rodada e a seguinte continua; o teto; o 404 desiste na 3ª e diz;
   D) sem o acesso ao Mercado Pago, extrato que não abre, relatório que falha e dia sem relatório no meio viram aviso, e o livro continua valendo;
      antes do 1º relatório não é buraco; livro estragado é erro; nada de comprador nem de segredo no disco;
   E) na conferência: a fonte assíncrona, o devolvido ao lado da nota (e a soma das que estão valendo), o desfeito sai, a fonte que falhou não apaga o número;
   F) as três empresas ligadas: o Mercado Livre que falha não tira o Magalu; e a tela (coluna, canal, título). */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const D = require('../lib/checkout/devolvidos-ml-extrato');
const NC = require('../lib/checkout/notas-cancelados-mkt');
const EXT = require('../lib/checkout/chat-extrato-mp');
const pastas = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dml-')); pastas.push(d); return d; };
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });

const TOKEN_MP = 'APP_USR-segredo-mp-123456789', TOKEN_ML = 'APP_USR-segredo-ml-987654321';
const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,SHIPPING_ID,SHIPMENT_MODE,ORDER_ID,PACK_ID,PAYMENT_METHOD_TYPE';
const L = (dia, mov, desc, cred, deb, venda, pacote) => [dia + 'T10:00:00.000-03:00', mov, '', 'release', desc, cred, deb, '0.00', '0.00', '0.00', '0.00', '0.00', '0.00', '', '', venda || '', pacote || '', 'account_money'].join(',');
const V = (n) => '20000190000000' + String(n).padStart(2, '0'), PAC = '2000015000000077';
/* o relatório de 01 a 10/12 */
const DEZ = [CAB,
  L('2026-12-02', '901', 'mediation', '0.00', '200.00', V(1)), L('2026-12-02', '902', 'refund', '40.10', '0.00', V(1)), L('2026-12-02', '903', 'reserve_for_dispute', '0.00', '200.00', V(1)), L('2026-12-03', '904', 'reserve_for_dispute', '200.00', '0.00', V(1)),
  L('2026-12-03', '905', 'mediation', '0.00', '50.10', V(2), PAC), L('2026-12-03', '906', 'mediation', '0.00', '30.20', V(3), PAC),
  L('2026-12-04', '907', 'mediation', '0.00', '100.00', V(4)), L('2026-12-05', '908', 'mediation_cancel', '100.00', '0.00', V(4)),
  L('2026-12-04', '909', 'mediation', '0.00', 'abc', V(5)),
  L('2026-12-05', '910', 'mediation', '0.00', '10.00', V(6)),
  L('2026-12-06', '911', 'mediation', '0.00', '74.90', V(7)),
  L('2026-12-06', '912', 'mediation', '0.00', '15.00', V(8)), L('2026-12-06', '912', 'mediation', '0.00', '15.00', V(8)),
  L('2026-12-07', '913', 'mediation', '0.00', '9.99', ''),
  L('2026-12-07', '914', 'payment', '500.00', '0.00', V(9)),
].join('\n') + '\n';
const rel = (nome, de, ate) => ({ id: 1, file_name: nome, begin_date: de + 'T03:00:00Z', end_date: new Date(Date.parse(ate + 'T03:00:00Z') + 864e5 - 1000).toISOString().replace('.000', ''), generation_date: ate + 'T09:00:00Z', status: 'enabled' });
const ORDENS = () => ({ [V(1)]: { dia: '2026-11-20T10:00:00.000-04:00' }, [V(2)]: { dia: '2026-11-21T10:00:00.000-04:00', pack: PAC }, [V(3)]: { dia: '2026-11-21T10:05:00.000-04:00', pack: PAC }, [V(4)]: { dia: '2026-11-22T10:00:00.000-04:00' },
  [V(5)]: { dia: '2026-11-23T10:00:00.000-04:00' }, [V(7)]: { dia: '2026-11-25T00:30:00.000-04:00' }, [V(8)]: { dia: '2026-11-26T10:00:00.000-04:00' } });

function mundo(extra) {
  const m = Object.assign({ lista: [rel('lib-dez.csv', '2026-12-01', '2026-12-10')], arq: { 'lib-dez.csv': DEZ }, ordens: ORDENS(), mlStatus: {}, mpStatus: {}, idasML: [], idasMP: [] }, extra || {});
  m.fetch = async (url, op) => {
    if (url.startsWith('https://api.mercadopago.com')) {
      const c = url.replace('https://api.mercadopago.com', ''); m.idasMP.push(c); assert.strictEqual(op.headers.Authorization, 'Bearer ' + TOKEN_MP);
      let st = 200, corpo;
      if (m.mpStatus[c]) { st = m.mpStatus[c]; corpo = '{}'; } else if (c === '/v1/account/release_report/list') corpo = JSON.stringify(m.lista);
      else { const nome = c.replace('/v1/account/release_report/', ''); if (nome in m.arq) corpo = m.arq[nome]; else { st = 404; corpo = '{}'; } }
      return { status: st, headers: { get: () => null }, body: (async function* () { yield Buffer.from(corpo, 'utf8'); })() };
    }
    const k = url.replace('https://api.mercadolibre.com/orders/', ''); m.idasML.push(k); assert.strictEqual(op.headers.Authorization, 'Bearer ' + TOKEN_ML);
    const st = m.mlStatus[k] || (m.ordens[k] ? 200 : 404);
    return { ok: st === 200, status: st, json: async () => (st === 200 ? { id: Number(k), date_created: m.ordens[k].dia, pack_id: m.ordens[k].pack ? Number(m.ordens[k].pack) : null, buyer: { id: 777, nickname: 'COMPRADOR' } } : { message: 'x' }) };
  };
  m.dir = pasta(); m.agora = Date.parse('2026-12-20T15:00:00Z');
  m.cria = (o) => { EXT._listas.clear(); return D.criar(Object.assign({ empresa: 'girassol', cacheDir: () => m.dir, fetch: m.fetch, tokenML: async () => TOKEN_ML, tokenMP: TOKEN_MP, agora: () => m.agora, dorme: async () => {} }, o)); };
  return m;
}
const porCodigo = (r) => Object.fromEntries(r.pedidos.map((p) => [p.codigo, p]));

(async () => {
  /* ── A, B: o que o extrato diz ── */
  { const m = mundo(), r = await m.cria().ler(), p = porCodigo(r);
    assert.deepStrictEqual(p[V(1)], { marketplace: 'ml', codigo: V(1), numeros: [V(1)], dia: '2026-11-20', devolvido: 200 }, 'só o débito da reclamação: a tarifa devolvida e as reservas não entram');
    assert.deepStrictEqual(p[PAC], { marketplace: 'ml', codigo: PAC, numeros: [PAC, V(2), V(3)], dia: '2026-11-21', devolvido: 80.3 }, 'o carrinho é um pedido só, com a soma no centavo');
    assert.ok(!p[V(2)] && !p[V(3)], 'as vendas do carrinho não saem sozinhas');
    assert.deepStrictEqual(p[V(4)], { marketplace: 'ml', codigo: V(4), desfeito: true }, 'o ML voltou atrás por inteiro');
    assert.strictEqual(p[V(5)].devolvido, null, 'valor que não se lê fica sem número, nunca zero'); assert.strictEqual(p[V(5)].dia, '2026-11-23');
    assert.deepStrictEqual([p[V(6)].dia, p[V(6)].devolvido], [null, 10], 'o ML não achou a venda: vai sem o dia');
    assert.deepStrictEqual([p[V(7)].dia, p[V(7)].devolvido], ['2026-11-25', 74.9], 'o dia é o de Brasília');
    assert.strictEqual(p[V(8)].devolvido, 30, 'duas linhas iguais no relatório são dois lançamentos');
    assert.ok(!p[V(9)], 'venda sem reclamação não entra'); assert.strictEqual(r.pedidos.length, 7);
    assert.ok(r.avisos.some((a) => /1 devolução\(ões\) de dinheiro no extrato sem o número da venda/.test(a)), r.avisos.join(' | '));
    assert.ok(!r.avisos.some((a) => /sem relatório/.test(a)), 'antes do 1º relatório não é buraco: ' + r.avisos.join(' | '));
    assert.ok(m.idasMP.every((c) => c.startsWith('/v1/account/release_report/')), 'só leitura dos relatórios');
    const disco = fs.readFileSync(path.join(m.dir, D.ARQ), 'utf8'); assert.ok(!/COMPRADOR|777|segredo/.test(disco), 'nada do comprador nem do acesso no disco');
    /* de novo: o mesmo resultado, sem perguntar ao ML o que já sabe (só a que ele não achou) */
    m.idasML.length = 0; const r2 = await m.cria().ler(); assert.deepStrictEqual(r2.pedidos, r.pedidos); assert.deepStrictEqual(m.idasML, [V(6)]);
    /* a 3ª vez que o ML não acha: desiste, e diz */
    m.idasML.length = 0; const r3 = await m.cria().ler(); assert.deepStrictEqual(m.idasML, [V(6)]); assert.ok(r3.avisos.some((a) => /1 venda\(s\) com dinheiro devolvido que o Mercado Livre não mostra mais/.test(a)) && !r3.avisos.some((a) => /continuam na próxima rodada/.test(a)), r3.avisos.join(' | '));
    m.idasML.length = 0; const r4 = await m.cria().ler(); assert.deepStrictEqual(m.idasML, [], 'não pergunta mais'); assert.ok(r4.avisos.some((a) => /1 venda\(s\) com dinheiro devolvido que o Mercado Livre não mostra mais/.test(a)), r4.avisos.join(' | '));
    /* o ML volta atrás DEPOIS (relatório novo): a venda passa a `desfeito` */
    m.lista.push(rel('lib-11.csv', '2026-12-11', '2026-12-11')); m.arq['lib-11.csv'] = [CAB, L('2026-12-11', '950', 'mediation_cancel', '200.00', '0.00', V(1))].join('\n') + '\n';
    assert.deepStrictEqual(porCodigo(await m.cria().ler())[V(1)], { marketplace: 'ml', codigo: V(1), desfeito: true });
    /* e o que volta atrás só em parte fica com o resto */
    m.lista.push(rel('lib-12.csv', '2026-12-12', '2026-12-12')); m.arq['lib-12.csv'] = [CAB, L('2026-12-12', '951', 'mediation_cancel', '4.90', '0.00', V(7))].join('\n') + '\n';
    assert.strictEqual(porCodigo(await m.cria().ler())[V(7)].devolvido, 70); }

  /* ── C: o ML que recusa para a rodada; a seguinte continua; o teto ── */
  { const m = mundo({ mlStatus: { [V(3)]: 429 } }), r = await m.cria().ler(), p = porCodigo(r);
    assert.deepStrictEqual(m.idasML, [V(1), V(2), V(3)], 'parou na recusa');
    assert.ok(p[V(1)].dia && p[PAC].numeros.join() === [PAC, V(2)].join() && p[V(3)].dia === null, 'o que não foi lido vai sem dia, fora do carrinho por enquanto');
    assert.ok(r.avisos.some((a) => /ainda sem o dia da compra \(o Mercado Livre respondeu 429\), continuam na próxima rodada/.test(a)), r.avisos.join(' | '));
    m.mlStatus = {}; m.idasML.length = 0; const p2 = porCodigo(await m.cria().ler()); assert.deepStrictEqual(m.idasML, [V(3), V(4), V(5), V(6), V(7), V(8)]); assert.deepStrictEqual(p2[PAC].numeros, [PAC, V(2), V(3)]); assert.strictEqual(p2[PAC].devolvido, 80.3); assert.ok(!p2[V(3)]);
    const t = mundo(), rt = await t.cria({ tetoML: 2 }).ler(); assert.strictEqual(t.idasML.length, 2); assert.ok(rt.avisos.some((a) => /o teto da rodada/.test(a)));
    const s = mundo(), rs = await s.cria({ tokenML: async () => { throw new Error('sem refresh'); } }).ler(); assert.strictEqual(s.idasML.length, 0); assert.ok(rs.avisos.some((a) => /sem o acesso à conta, 8 venda\(s\)/.test(a)), rs.avisos.join(' | ')); assert.ok(rs.pedidos.every((x) => x.desfeito || x.dia === null));
    const c = mundo({ ordens: Object.assign(ORDENS(), { [V(1)]: { dia: '2026-11-20' } }) }), rc = await c.cria().ler(); assert.deepStrictEqual(c.idasML, [V(1)], 'data sem hora não é resposta: para'); assert.ok(rc.avisos.some((a) => /respondeu 200/.test(a))); }

  /* ── D: o que não deu pra ler é aviso, e o livro continua valendo ── */
  { const m = mundo(), r = await m.cria().ler();
    const semToken = await m.cria({ tokenMP: '' }).ler(); assert.deepStrictEqual(semToken.pedidos, r.pedidos, 'o livro segue valendo'); assert.ok(semToken.avisos.some((a) => /sem o acesso ao Mercado Pago desta empresa/.test(a)));
    m.mpStatus['/v1/account/release_report/list'] = 500; const caiu = await m.cria().ler(); assert.deepStrictEqual(caiu.pedidos, r.pedidos); assert.ok(caiu.avisos.some((a) => /o extrato do Mercado Pago não abriu/.test(a)), caiu.avisos.join(' | ')); m.mpStatus = {};
    assert.ok(!JSON.stringify(caiu).includes('segredo')); }
  { const m = mundo(); m.lista.push(rel('lib-15.csv', '2026-12-15', '2026-12-15')); const r = await m.cria().ler();   /* o arquivo do dia 15 não existe (404), e de 11 a 14 não há relatório */
    assert.ok(r.avisos.some((a) => /1 relatório\(s\) do Mercado Pago não foram lidos/.test(a)), r.avisos.join(' | ')); assert.strictEqual(r.pedidos.length, 7); }
  { const m = mundo(); m.lista.push(rel('lib-15.csv', '2026-12-15', '2026-12-15')); m.arq['lib-15.csv'] = CAB + '\n'; const r = await m.cria().ler();
    assert.ok(r.avisos.some((a) => /4 dia\(s\) sem relatório do Mercado Pago \(2026-12-11 … 2026-12-14\)/.test(a)), r.avisos.join(' | ')); }
  { const m = mundo({ lista: [] }), r = await m.cria().ler(); assert.deepStrictEqual(r.pedidos, []); assert.ok(r.avisos.some((a) => /nenhum relatório do Mercado Pago cobre/.test(a))); }
  { const m = mundo(); fs.writeFileSync(path.join(m.dir, D.ARQ), '{"vendas":[]}'); await assert.rejects(() => m.cria().ler(), /estragado/); fs.writeFileSync(path.join(m.dir, D.ARQ), '{'); await assert.rejects(() => m.cria().ler()); }
  assert.throws(() => D.criar({ empresa: 'x', cacheDir: '/tmp' }), /falta fetch/);

  /* ── E: na conferência das notas ── */
  const CH = (n) => String(n).padStart(44, '4');
  function bling() {
    const B = { ped: {}, nf: {}, idas: [] };
    B.venda = (i, loja, dia, valor, sit) => { B.ped[1000 + i] = { id: 1000 + i, numero: 80000 + i, numeroLoja: loja, data: dia, notaFiscal: { id: 2000 + i } }; B.nf[2000 + i] = { id: 2000 + i, numero: String(600 + i), tipo: 1, situacao: sit || 5, dataEmissao: dia + ' 10:00:00', valorNota: valor, chaveAcesso: CH(i), contato: { id: 7000 + i, numeroDocumento: '11144477735' } }; };
    B.get = async (u) => { B.idas.push(u); const q = new URL('http://x' + u), g = (k) => q.searchParams.get(k), mm = /^\/(nfe|pedidos\/vendas)\/(\d+)$/.exec(q.pathname);
      if (mm) { const d = (mm[1] === 'nfe' ? B.nf : B.ped)[mm[2]]; return d ? { ok: true, status: 200, data: { data: JSON.parse(JSON.stringify(d)) } } : { ok: false, status: 404 }; }
      const l = q.pathname === '/nfe' ? [] : Object.values(B.ped).filter((p) => p.data >= g('dataInicial') && p.data <= g('dataFinal')).map((p) => ({ id: p.id, numero: p.numero, numeroLoja: p.numeroLoja }));
      return { ok: true, status: 200, data: { data: +g('pagina') === 1 ? l : [] } }; };
    return B;
  }
  { const B = bling(); B.venda(1, PAC, '2026-11-21', 224.7); B.venda(2, V(7), '2026-11-24', 74.9); B.venda(3, V(1), '2026-11-20', 200, 2); B.venda(4, V(5), '2026-11-23', 55);
    let feed = { pedidos: [{ marketplace: 'ml', codigo: PAC, numeros: [PAC, V(2), V(3)], dia: '2026-11-21', devolvido: 80.3 }, { marketplace: 'ml', codigo: V(7), numeros: [V(7)], dia: '2026-11-25', devolvido: 74.9 },
      { marketplace: 'ml', codigo: V(1), numeros: [V(1)], dia: '2026-11-20', devolvido: 200 }, { marketplace: 'ml', codigo: V(5), numeros: [V(5)], dia: '2026-11-23', devolvido: null }, { marketplace: 'ml', codigo: V(4), desfeito: true }], avisos: ['Mercado Livre: aviso da fonte'] };
    const d = pasta(), N = NC.criar({ empresa: 'girassol', cacheDir: () => d, blingGet: B.get, fetch: async () => ({ ok: false, status: 500 }), cancelados: async () => feed, agora: () => Date.parse('2026-12-20T23:00:00Z'), noGalpao: () => false });
    const r = await N.conferir(); assert.ok(r.ok && r.avisos.includes('Mercado Livre: aviso da fonte'), 'a fonte assíncrona é esperada, e o aviso dela chega');
    let l = N.lista(), por = Object.fromEntries(l.linhas.map((x) => [x.codigo, x]));
    assert.deepStrictEqual([por[PAC].marketplace, por[PAC].valor, por[PAC].devolvido, por[PAC].estado], ['ml', 224.7, 80.3, 'valendo'], 'a devolução de parte da venda aparece como é: 80,30 de 224,70');
    assert.deepStrictEqual([por[V(7)].valor, por[V(7)].devolvido], [74.9, 74.9]); assert.deepStrictEqual([por[V(1)].estado, por[V(1)].devolvido], ['cancelada', 200]); assert.strictEqual(por[V(5)].devolvido, null, 'sem número é sem número');
    assert.deepStrictEqual([l.valendo, l.valor_valendo, l.com_devolvido, l.devolvido_valendo], [3, 354.6, 2, 155.2], 'a soma do devolvido é só das valendo que têm o número, e diz quantas são');
    /* a fonte que falhou (não trouxe a venda) não apaga o número; a que diz "não sei mais" apaga; a que desfaz tira da lista */
    feed = { pedidos: [{ marketplace: 'ml', codigo: V(7), numeros: [V(7)], dia: '2026-11-25', devolvido: null }, { marketplace: 'ml', codigo: V(1), desfeito: true }], avisos: [] }; await N.conferir();
    l = N.lista(); por = Object.fromEntries(l.linhas.map((x) => [x.codigo, x]));
    assert.strictEqual(por[PAC].devolvido, 80.3); assert.strictEqual(por[V(7)].devolvido, null); assert.ok(!por[V(1)], 'o desfeito saiu'); assert.ok(!JSON.parse(fs.readFileSync(path.join(d, NC.ARQ), 'utf8')).buscas[V(1)]);
    assert.ok(!/11144477735/.test(fs.readFileSync(path.join(d, NC.ARQ), 'utf8')), 'nada do comprador no disco');

    /* ── F: a tela ── */
    const html = require('../lib/checkout/painel/dre-notas').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {}, el = (i) => els[i] || (els[i] = { innerHTML: '', textContent: '', addEventListener() {} });
    const { canceladas } = new Function('document', 'location', 'history', 'addEventListener', 'fetch', js + '\nreturn { canceladas };')({ getElementById: el, body: { classList: { add() {}, remove() {} } } }, { search: '', pathname: '/' }, { replaceState() {} }, () => {}, () => new Promise(() => {}));
    feed = { pedidos: [{ marketplace: 'ml', codigo: V(7), numeros: [V(7)], dia: '2026-11-25', devolvido: 74.9 }], avisos: [] }; await N.conferir();
    const h = canceladas(N.lista()), t = h.replace(/<[^>]+>/g, '|');
    for (const x of ['Vendas canceladas ou devolvidas no marketplace: ', '<th>Devolvido</th>', '<i>Devolvido</i>80,30', '<i>Devolvido</i>74,90', 'Mercado Livre ' + PAC, 'Dinheiro que o marketplace já devolveu ao comprador nas notas valendo: R$ 155,20 (2 vendas).', 'menor que a nota é devolução de parte da venda']) assert.ok(h.includes(x), x + ' → ' + t.slice(0, 600));
    assert.strictEqual((h.match(/class="dev nd"/g) || []).length, 1, 'quem não tem o número fica com o traço');
    const semDev = JSON.parse(JSON.stringify(N.lista())); semDev.linhas.forEach((x) => { x.devolvido = null; x.marketplace = 'magalu'; }); semDev.com_devolvido = 0; const h2 = canceladas(semDev);
    assert.ok(!/Devolvido/.test(h2) && /Magalu /.test(h2), 'sem nenhum devolvido, sem a coluna'); assert.ok(/\.canc td\.dev ~ td\.tri\{grid-row:4\}/.test(html), 'no celular o devolvido tem a linha dele'); }

  /* ── E (Codex #2544): o mesmo pedido duas vezes no Bling, cada um com a nota dele valendo: são duas notas, e UMA devolução de dinheiro ── */
  { const B = bling(); B.venda(1, V(7), '2026-11-24', 74.9); B.venda(2, V(7), '2026-11-25', 74.9); B.venda(3, V(8), '2026-11-26', 30);
    const d = pasta(), N = NC.criar({ empresa: 'girassol', cacheDir: () => d, blingGet: B.get, fetch: async () => ({ ok: false, status: 500 }), agora: () => Date.parse('2026-12-20T23:00:00Z'), noGalpao: () => false,
      cancelados: async () => ({ pedidos: [{ marketplace: 'ml', codigo: V(7), numeros: [V(7)], dia: '2026-11-25', devolvido: 74.9 }, { marketplace: 'ml', codigo: V(8), numeros: [V(8)], dia: '2026-11-26', devolvido: 30 }], avisos: [] }) });
    await N.conferir(); const l = N.lista();
    assert.deepStrictEqual([l.valendo, l.valor_valendo, l.com_devolvido, l.devolvido_valendo], [3, 179.8, 2, 104.9], 'as duas notas pagam imposto; o dinheiro devolvido é um só'); assert.deepStrictEqual(l.linhas.map((x) => x.devolvido), [74.9, 74.9, 30], 'cada linha mostra o devolvido da venda dela'); }

  /* ── F: as três empresas ligadas. O livro pronto na pasta: o Mercado Livre entra junto do Magalu; estragado, o Magalu segue e a tela avisa ── */
  { const CE = require('../lib/checkout/cancelados-empresa'), CF = require('../lib/checkout/contexto-fundo'), jan = CF.janelaRotinaPesada, log = console.log, bus = globalThis.fetch, mg = pasta(); process.env.MAGALU_DATA_DIR = mg; console.log = () => {}; CF.janelaRotinaPesada = () => ({ ok: true });
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' });
    try { for (const emp of ['girassol', 'good', 'amb']) {
      const B = bling(), dd = pasta(); B.venda(2, V(7), '2026-11-24', 74.9);
      fs.writeFileSync(path.join(dd, D.ARQ), JSON.stringify({ vendas: { [V(7)]: { lanc: { a: { d: '2026-12-06', c: 7490 } }, dia: '2026-11-25', pacote: null } } }));
      const deps = () => ({ CACHE_DIR: dd, CONFERIDOS_FILE: path.join(dd, 'conf.json'), path, readJson: (a, p) => { try { return JSON.parse(fs.readFileSync(a)); } catch (e) { return p; } }, writeJson: () => {}, fetch: async () => { throw new Error('sem rede'); }, blingGet: B.get, garantirToken: async () => 't', garantirSitCancel: async () => ({ ids: [], nomes: [] }), supaCfg: () => ({}), histCache: {} });
      const c = CE.criarCanceladosDaEmpresa(emp, { deps }); await c.conferirNotas();
      let l = NC.lista(dd); assert.deepStrictEqual(l.linhas.map((x) => [x.marketplace, x.codigo, x.devolvido, x.valor]), [['ml', V(7), 74.9, 74.9]], emp); assert.ok(l.ultimo.avisos.some((a) => /Mercado Livre: sem o acesso ao Mercado Pago/.test(a)), emp + ': ' + l.ultimo.avisos.join(' | '));
      fs.writeFileSync(path.join(dd, D.ARQ), '{'); const r = await c.conferirNotas().catch(() => ({ ok: false, avisos: [] })); assert.ok(r.ok && r.avisos.some((a) => /Mercado Livre: não consegui ler as vendas com dinheiro devolvido/.test(a)), emp + ': o livro estragado é aviso, e a conferência segue');
      assert.strictEqual(NC.lista(dd).linhas.length, 1, 'o que já estava conferido continua'); } }
    finally { console.log = log; CF.janelaRotinaPesada = jan; globalThis.fetch = bus; delete process.env.MAGALU_DATA_DIR; } }

  pastas.forEach((x) => fs.rmSync(x, { recursive: true, force: true })); fim = true;
  console.log('ok — as vendas do Mercado Livre com dinheiro devolvido: do extrato, no centavo, pra conferência das notas');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
