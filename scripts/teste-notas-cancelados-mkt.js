'use strict';
/* 25/12/2026 — as notas das vendas que o Magalu cancelou (lib/checkout/notas-cancelados-mkt), com um Bling de mentira. Prova:
   A) cada desfecho: cancelada, devolvida (pelo contato ou pelo documento), valendo, em outra situação, sem nota, fora do Bling, pedido repetido, UUID e LU-;
   B) "valendo" só é certo com todos os meses vistos inteiros: XML que não abre, lista pela metade e teto de leituras ficam em "falta conferir";
   C) em rodadas pequenas chega ao MESMO resultado, sem passar do teto; o que tem resposta final não é lido de novo; a devolução feita depois é vista;
   D) o Bling caindo no meio não inventa nada; horário do galpão não roda; registro estragado é erro; nada de comprador no disco;
   T) a triagem do Devoluções: o que cada resposta quer dizer, e a falha que não vira "não passou";
   E) as três empresas ligadas (depois da varredura, sem derrubá-la), a rota e a tela. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const NC = require('../lib/checkout/notas-cancelados-mkt');
const pastas = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ntc-')); pastas.push(d); return d; };
const COD = (n) => '15000000000000' + String(n).padStart(2, '0'), CH = (n) => String(n).padStart(44, '3'), DOC = '11144477735', UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const xml = (refs, fin) => '<NFe><infNFe Id="x"><finNFe>' + (fin || 4) + '</finNFe>' + refs.map((r) => '<refNFe>' + r + '</refNFe>').join('') + '</infNFe></NFe>';
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });

/* o Bling: pedidos por dia, notas por id. `idas` guarda cada chamada; `cai` = a partir de qual ela falha */
function bling() {
  const B = { ped: {}, nf: {}, xmls: {}, idas: [], cai: Infinity, status: 429 };
  B.venda = (i, dia, o) => { o = o || {}; B.ped[1000 + i] = { id: 1000 + i, numero: 90000 + i, numeroLoja: o.loja || COD(i), data: dia, notaFiscal: { id: o.semNota ? 0 : 2000 + i } };
    if (!o.semNota) B.nf[2000 + i] = { id: 2000 + i, numero: String(500 + i), tipo: 1, situacao: o.sit || 5, dataEmissao: (o.emissao || dia) + ' 10:00:00', valorNota: o.valor === undefined ? 10 + i : o.valor, chaveAcesso: CH(i), contato: { id: 7000 + i, numeroDocumento: o.doc || '' } }; };
  B.entrada = (i, dia, o) => { B.nf[3000 + i] = { id: 3000 + i, numero: String(800 + i), tipo: 0, situacao: o.sit || 5, naLista: o.naLista, dataEmissao: dia + ' 09:00:00', contato: o.contato, xml: 'https://www.bling.com.br/x/' + i }; B.xmls[i] = o.xml; };
  B.get = async (u) => {
    B.idas.push(u); if (B.idas.length > B.cai) return { ok: false, status: B.status };
    const q = new URL('http://x' + u), g = (k) => q.searchParams.get(k), m = /^\/(nfe|pedidos\/vendas)\/(\d+)$/.exec(q.pathname);
    if (m) { const d = (m[1] === 'nfe' ? B.nf : B.ped)[m[2]]; return d ? { ok: true, status: 200, data: { data: JSON.parse(JSON.stringify(d)) } } : { ok: false, status: 404 }; }
    let l = q.pathname === '/nfe' ? Object.values(B.nf).filter((n) => String(n.tipo) === g('tipo') && String(n.naLista || n.situacao) === g('situacao') && n.dataEmissao.slice(0, 10) >= g('dataEmissaoInicial') && n.dataEmissao.slice(0, 10) <= g('dataEmissaoFinal')).map((n) => ({ id: n.id, numero: n.numero, contato: n.contato }))
      : Object.values(B.ped).filter((p) => p.data >= g('dataInicial') && p.data <= g('dataFinal')).map((p) => ({ id: p.id, numero: p.numero, numeroLoja: p.numeroLoja }));
    const pg = +g('pagina'); l = l.slice((pg - 1) * 100, pg * 100); return { ok: true, status: 200, data: { data: l } };
  };
  B.fetch = async (u) => { const x = B.xmls[u.split('/').pop()]; return x ? { ok: true, status: 200, text: async () => x } : { ok: false, status: 500 }; };
  return B;
}
const cancelado = (i, dia, o) => Object.assign({ codigo: COD(i), numeros: [COD(i), 'LU-' + COD(i)], dia, marketplace: 'magalu' }, o);
let hoje = Date.parse('2026-05-20T23:00:00Z');
const monta = (B, pedidos, o) => { const d = pasta(); return { d, N: NC.criar(Object.assign({ empresa: 'girassol', cacheDir: () => d, blingGet: B.get, fetch: B.fetch, cancelados: () => ({ pedidos, avisos: [] }), agora: () => hoje, noGalpao: () => false }, o)) }; };
const jeito = (N) => Object.fromEntries(N.lista().linhas.map((l) => [l.pedido - 90000, l.estado + (l.estado === 'valendo' ? (l.devolucao_conferida ? '!' : '?') : l.devolucao ? ' ' + l.devolucao : '')]));

function caso() {
  const B = bling();
  B.venda(1, '2026-02-03', { sit: 2 }); B.venda(2, '2026-02-03', { doc: DOC }); B.venda(3, '2026-02-05'); B.venda(4, '2026-03-10', { doc: DOC }); B.venda(5, '2026-03-12', { semNota: true });
  B.venda(7, '2026-03-13', { loja: UUID }); B.venda(8, '2026-03-13', { loja: 'LU-' + COD(8), sit: 4 }); B.venda(9, '2026-04-01'); B.venda(10, '2026-04-02', { loja: COD(9), sit: 2 }); B.venda(11, '2026-04-20'); B.venda(12, '2026-04-21', { valor: null });
  B.entrada(3, '2026-03-02', { contato: { id: 7003 }, xml: xml([CH(3)]) });                                  /* a devolução do mesmo contato */
  B.entrada(4, '2026-05-02', { contato: { id: 9, numeroDocumento: '111.444.777-35' }, xml: xml([CH(4)]) });    /* outro contato, o mesmo documento */
  B.entrada(2, '2026-04-02', { contato: { id: 7002 }, xml: xml([CH(77)]) });                                  /* do comprador, mas de outra venda */
  B.entrada(9, '2026-04-10', { contato: { id: 7009 }, sit: 2, naLista: 5, xml: xml([CH(9)]) });                           /* devolução cancelada depois de listada não vale */
  B.entrada(11, '2026-04-25', { contato: { id: 7011 }, xml: null });                                          /* o XML não abre */
  B.entrada(12, '2026-04-26', { contato: { id: 7012 }, xml: xml([CH(12)], 1) });                              /* cita a venda, mas não é devolução */
  B.entrada(50, '2026-04-26', { contato: { id: 1 }, xml: xml([CH(1)]) });                                     /* de outro comprador: nem é lida */
  const P = [1, 2, 3].map((i) => cancelado(i, B.ped[1000 + i].data)).concat(cancelado(4, '2026-03-10'), cancelado(5, '2026-03-12'), cancelado(6, '2026-03-12'), cancelado(7, '2026-03-13', { numeros: [COD(7), UUID] }), cancelado(8, '2026-03-12'), cancelado(9, '2026-04-01'), cancelado(11, '2026-04-20'), cancelado(12, '2026-04-21'));
  return { B, P };
}
const CERTO = { 1: 'cancelada', 2: 'valendo!', 3: 'devolvida 803', 4: 'devolvida 804', 5: 'sem_nota', 7: 'valendo!', 8: 'outra', 9: 'valendo!', 10: 'cancelada', 11: 'valendo?', 12: 'valendo!' };

(async () => {
  /* ═══ A e B ═══ */
  let { B, P } = caso(), { N, d } = monta(B, P); let r = await N.conferir();
  assert.ok(r.ok && !r.parou && r.leituras === B.idas.length, JSON.stringify(r)); assert.deepStrictEqual(jeito(N), CERTO);
  let l = N.lista(); assert.deepStrictEqual([l.total, l.valendo, l.falta_conferir, l.devolvidas, l.canceladas, l.sem_nota, l.outra, l.fora_do_bling, l.valor_valendo, l.sem_valor], [11, 4, 2, 2, 2, 1, 1, 0, 12 + 17 + 19, 1], 'o que falta: o XML que não abriu e o pedido que não achei ainda');
  assert.deepStrictEqual([l.linhas[0].estado, l.linhas[0].nota], ['valendo', '502']); assert.ok(!B.idas.includes('/nfe/3050'), 'a nota de outro comprador não é lida');
  const cru = fs.readFileSync(path.join(d, NC.ARQ), 'utf8'); assert.ok(!cru.includes(DOC) && !/7003|7002/.test(cru), 'nada do comprador no disco');
  assert.ok(B.idas.filter((u) => u.startsWith('/pedidos/vendas?')).length <= 4, 'dias vizinhos na mesma lista'); assert.ok(B.idas.some((u) => u.includes('dataInicial=2026-02-01&dataFinal=2026-02-07')));
  /* o XML volta a abrir; o pedido que não está no Bling desiste na 3ª; o que já tem resposta final não é lido de novo */
  B.idas.length = 0; B.xmls[11] = xml([CH(11)]); await N.conferir(); assert.strictEqual(jeito(N)[11], 'devolvida 811'); assert.ok(!B.idas.some((u) => /\/(2001|2003|2004|1005)$/.test(u)) && !B.idas.includes('/nfe/2002'), 'final não é relida, e a conferida há pouco também não');
  await N.conferir(); l = N.lista(); assert.deepStrictEqual([l.fora_do_bling, l.falta_conferir], [1, 0]);
  /* no dia seguinte: só o mês corrente de novo, e a devolução feita hoje aparece */
  hoje += 864e5; B.entrada(20, '2026-05-21', { contato: { id: 7002 }, xml: xml([CH(2)]) }); B.idas.length = 0; await N.conferir(); assert.strictEqual(jeito(N)[2], 'devolvida 820'); assert.ok(B.idas.filter((u) => u.startsWith('/nfe?')).every((u) => u.includes('dataEmissaoInicial=2026-04-30')), 'os meses já vistos inteiros não voltam');
  hoje += 12 * 864e5; B.idas.length = 0; await N.conferir(); assert.ok(B.idas.some((u) => u.includes('Inicial=2026-04-30')) && B.idas.some((u) => u.includes('Inicial=2026-05-31')), 'virou o mês: o que passou é visto inteiro uma vez'); hoje -= 13 * 864e5;

  /* (Codex #1889) a rodada cortada antes do mês corrente não prova nada pra nota dele */
  for (let teto = 4; teto < 16; teto++) { const c = bling(); c.venda(1, '2026-04-20'); c.venda(2, '2026-05-15'); c.entrada(2, '2026-05-18', { contato: { id: 7002 }, xml: xml([CH(2)]) }); const m = monta(c, [cancelado(1, '2026-04-20'), cancelado(2, '2026-05-15')]);
    for (let i = 0; i < 12; i++) { hoje += 1000; const de = c.idas.length; await m.N.conferir({ leituras: teto }); const j = jeito(m.N), maio = c.idas.slice(de).filter((u) => u.includes('Inicial=2026-04-30')).length; assert.notStrictEqual(j[2], 'valendo!', 'teto ' + teto + ': a nota de maio foi devolvida'); if (j[1] === 'valendo!' && i === 0) assert.strictEqual(maio, 3, 'teto ' + teto + ': confirmou sem ver maio'); } }

  /* (Codex #1889) muitas notas de entrada do mesmo comprador: cada rodada continua de onde a outra parou */
  { const c = bling(); c.venda(1, '2026-05-02'); for (let i = 1; i <= 40; i++) c.entrada(100 + i, '2026-05-10', { contato: { id: 7001 }, xml: xml([i === 40 ? CH(1) : CH(9000 + i)]) }); const m = monta(c, [cancelado(1, '2026-05-02')]); let i = 0; for (; i < 20 && jeito(m.N)[1] !== 'devolvida 940'; i++) { hoje += 1000; await m.N.conferir({ leituras: 15 }); } assert.ok(i < 8, 'chegou na última em ' + i + ' rodadas'); assert.strictEqual(new Set(c.idas.filter((u) => /\/nfe\/31\d\d$/.test(u))).size, c.idas.filter((u) => /\/nfe\/31\d\d$/.test(u)).length, 'cada nota de entrada é lida uma vez'); }

  /* ═══ C: rodadas pequenas ═══ */
  for (const teto of [1, 3, 10, 20]) {
    const c = caso(), m = monta(c.B, c.P); let voltas = 0, falso = false;
    for (; voltas < 150; voltas++) { hoje += 1000; const a = c.B.idas.length, x = await m.N.conferir({ leituras: teto }); assert.ok(c.B.idas.length - a <= teto, 'passou do teto ' + teto); const j = jeito(m.N); for (const k of Object.keys(j)) if (j[k] === 'valendo!' && CERTO[k] !== 'valendo!') falso = true; if (!x.parou) break; }
    assert.ok(!falso, 'nunca disse "valendo" do que estava devolvido'); if (teto > 3) assert.deepStrictEqual(jeito(m.N), CERTO, 'teto ' + teto + ', ' + voltas + ' rodadas');
  }
  /* ═══ D ═══ */
  for (let cai = 0; cai < 40; cai++) { const c = caso(), m = monta(c.B, c.P); c.B.cai = cai; const x = await m.N.conferir(); if (c.B.idas.length <= cai) break; assert.ok(/respondeu 429/.test(x.parou), JSON.stringify(x)); assert.strictEqual(c.B.idas.length, cai + 1, 'o Bling caiu: a rodada para'); const j = jeito(m.N); for (const k of Object.keys(j)) assert.ok(j[k] === CERTO[k] || /^(a_ler|valendo\?)$/.test(j[k]), 'caiu na ' + cai + ': ' + k + ' ' + j[k]); assert.strictEqual(m.N.lista().fora_do_bling, 0);
    c.B.cai = Infinity; c.B.idas.length = 0; await m.N.conferir(); assert.deepStrictEqual(jeito(m.N), CERTO, 'voltou o Bling: o mesmo resultado (' + cai + ')'); }
  { /* (Codex #1889) a leitura que pendura: passa do prazo, é abortada, o que já foi visto fica e a próxima rodada anda */
    const c = caso(); let n = 0, abortou = false; const m = monta(c.B, c.P, { prazoMs: 20, blingGet: (u, t, sinal) => (++n === 8 ? new Promise(() => { sinal.addEventListener('abort', () => { abortou = true; }); }) : c.B.get(u)) }); const x = await m.N.conferir(); assert.ok(/no prazo/.test(x.parou) && abortou && n === 8 && m.N.lista().linhas.length === 11, JSON.stringify(x)); await m.N.conferir(); assert.deepStrictEqual(jeito(m.N), CERTO); }
  { const c = caso(), m = monta(c.B, c.P, { noGalpao: () => true }); assert.ok(/galpão/.test((await m.N.conferir()).erro) && !c.B.idas.length && m.N.lista().rodou_em === null);
    const k = monta(c.B, c.P, { noGalpao: undefined }); hoje = Date.parse('2026-05-20T15:00:00Z'); assert.ok(/galpão/.test((await k.N.conferir()).erro), 'quarta ao meio-dia'); hoje = Date.parse('2026-05-20T23:00:00Z'); const [a, b] = await Promise.all([k.N.conferir(), k.N.conferir()]); assert.ok(a.ok && /em andamento/.test(b.erro));
    fs.writeFileSync(path.join(k.d, NC.ARQ), '{}'); await assert.rejects(k.N.conferir(), /estragado/); assert.throws(() => k.N.lista(), /estragado/); assert.strictEqual(fs.readFileSync(path.join(k.d, NC.ARQ), 'utf8'), '{}', 'estragado não é regravado');
    const z = monta(c.B, [cancelado(1, null)]); assert.ok(/1 cancelado\(s\) sem o dia/.test((await z.N.conferir()).avisos.join())); }
  { /* mais de 100 vendas no dia; a segunda página que não vem não vira "não achei" */
    const c = bling(); for (let i = 1; i <= 99; i++) c.ped[i] = { id: i, numero: i, numeroLoja: 'x' + i, data: '2026-02-03' }; c.venda(1, '2026-02-03', { sit: 2 }); c.venda(2, '2026-02-03', { sit: 2 }); const m = monta(c, [cancelado(2, '2026-02-03')]);
    for (let i = 0; i < 4; i++) { c.idas.length = 0; c.cai = 1; await m.N.conferir(); assert.deepStrictEqual([m.N.lista().linhas.length, m.N.lista().falta_conferir, m.N.lista().fora_do_bling], [0, 1, 0]); } c.cai = Infinity; await m.N.conferir(); assert.deepStrictEqual(jeito(m.N), { 2: 'cancelada' }); }

  /* ═══ T: a triagem ═══ */
  { const TP = require('../lib/devolucoes-triagem-pedido'), card = (pedido, caminho, o) => Object.assign({ pedido, pedido_bling: null, caminho, sem_chegada: false, nf_devolucao: null }, o), idas = []; let resp = { status: 200, json: async () => ({ ok: true, cards: [] }) };
    const cards = [card(COD(1), 'aprovado'), card('LU-' + COD(2), 'problema'), card(null, 'divergente', { pedido_bling: '90003' }), card(COD(4), 'aprovado'), card(COD(4), 'problema'), card(COD(5), null), card(COD(6), 'aprovado', { sem_chegada: true }), card(COD(7), 'problema', { sem_chegada: true }), card(COD(7), 'aprovado')];
    const c = TP.criar({ empresa: 'ambtotal', url: 'https://dev.exemplo/x', chave: 'segredo', prazoMs: 30, buscar: async (u, op) => { idas.push([u, op.method, op.headers['x-admin-key'], JSON.parse(op.body)]); return typeof resp === 'function' ? resp(op) : resp; } }), pede = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ codigo: COD(i), numeros: [COD(i), 'LU-' + COD(i)], pedidos_bling: [String(90000 + i)] }));
    resp = { status: 200, json: async () => ({ ok: true, cards }) };
    assert.deepStrictEqual(await c(pede), { ok: true, por: { [COD(1)]: 'aprovado', [COD(2)]: 'problema', [COD(3)]: 'divergente', [COD(4)]: 'triado', [COD(5)]: 'triado', [COD(6)]: 'sem_chegada', [COD(7)]: 'aprovado', [COD(8)]: 'nao' } }, 'pelo pedido, pelo LU- ou pelo nº do Bling');
    assert.deepStrictEqual([idas.length, idas[0].slice(0, 3), idas[0][3].empresa, idas[0][3].pedidos.length, idas[0][3].pedidos_bling.length], [1, ['https://dev.exemplo/api/interno/triagem-do-pedido', 'POST', 'segredo'], 'ambtotal', 16, 8]);
    idas.length = 0; const muitos = Array.from({ length: 95 }, (_, i) => ({ codigo: 'c' + i, numeros: ['a' + i, 'b' + i, 'd' + i, 'e' + i], pedidos_bling: [] })); assert.strictEqual(Object.keys((await c(muitos)).por).length, 95); assert.ok(idas.length === 3 && idas.every((x) => x[3].pedidos.length <= 200), 'em partes que o Devoluções aceita');
    for (const [r, re] of [[{ status: 403 }, /DEVOLUCOES_KEY foi recusada/], [{ status: 404 }, /HTTP 404/], [{ status: 200, json: async () => ({ ok: true }) }, /fora do combinado/], [{ status: 200, json: async () => ({ ok: true, cards: [card('x', 'outro')] }) }, /fora do combinado/], [{ status: 200, json: async () => { throw new Error('segredo'); } }, /sem resposta/], [() => new Promise(() => {}), /prazo/]]) { resp = r; const e = await c(pede); assert.ok(e.ok === false && !e.por && re.test(e.erro) && !/segredo/.test(e.erro), JSON.stringify(e)); }
    let v = 0; resp = () => (++v === 1 ? { status: 200, json: async () => ({ ok: true, cards: [] }) } : { status: 500 }); assert.ok(!(await c(muitos)).ok, 'a segunda parte falhou: não responde pela metade');
    for (const o of [{ url: '', chave: 'x' }, { url: 'https://a', chave: '' }, { url: 'ftp://a', chave: 'x' }]) assert.ok(/falta ligar/.test((await TP.criar(o)(pede)).erro));
    /* na conferência: guardada por pedido, o nº do Bling vai junto, a falha não apaga o que se sabia */
    const k = caso(); let r2 = null, pedido = null; const m = monta(k.B, k.P, { triagem: async (l) => { pedido = l; if (r2 instanceof Error) throw r2; return r2; } }); r2 = { ok: true, por: { [COD(2)]: 'problema', [COD(7)]: 'nao', [COD(9)]: 'sem_chegada', [COD(3)]: 'aprovado' } }; await m.N.conferir();
    const tri = () => Object.fromEntries(m.N.lista().linhas.map((x) => [x.codigo.slice(-2), x.triagem]).filter((x) => x[1])); assert.deepStrictEqual([tri(), m.N.lista().valendo_triadas, m.N.lista().triagem_erro], [{ '02': 'problema', '07': 'nao', '03': 'aprovado', '09': 'sem_chegada' }, 1, null], 'a devolvida que passou não entra na conta das valendo');
    assert.deepStrictEqual([pedido.length, pedido.find((x) => x.codigo === COD(9)), pedido.find((x) => x.codigo === COD(6)).pedidos_bling], [11, { codigo: COD(9), numeros: [COD(9), 'LU-' + COD(9)], pedidos_bling: ['90009', '90010'] }, []]);
    for (const x of [{ ok: false, erro: 'caiu' }, new Error('x')]) { r2 = x; hoje += 1000; await m.N.conferir(); assert.ok(m.N.lista().triagem_erro && tri()['02'] === 'problema', 'não deu pra perguntar: fica o que se sabia, e é dito'); } r2 = { ok: true, por: {} }; await m.N.conferir(); assert.deepStrictEqual([tri(), m.N.lista().triagem_erro], [{}, null]);
    { const c2 = caso(), m2 = monta(c2.B, c2.P, { triagem: async () => ({ ok: true, por: { [COD(1)]: 'nao' } }) }); await m2.N.conferir({ leituras: 1 }); assert.ok(JSON.parse(fs.readFileSync(path.join(m2.d, NC.ARQ))).triagem.por[COD(1)], 'o teto do Bling não segura a triagem'); } }

  /* ═══ E ═══ */
  { const mg = pasta(); process.env.MAGALU_DATA_DIR = mg; const CE = require('../lib/checkout/cancelados-empresa'), { sellerMagalu } = require('../lib/empresas'), CF = require('../lib/checkout/contexto-fundo'), jan = CF.janelaRotinaPesada, log = console.log, bus = globalThis.fetch, perguntou = []; CF.janelaRotinaPesada = () => ({ ok: true }); process.env.DEVOLUCOES_KEY = 'k'; globalThis.fetch = async (u, op) => { perguntou.push(JSON.parse(op.body).empresa); return { status: 200, json: async () => ({ ok: true, cards: [{ pedido: COD(3), pedido_bling: null, caminho: 'aprovado', sem_chegada: false }] }) }; };
    try { console.log = () => {};
      for (const emp of ['girassol', 'good', 'amb']) {
        fs.writeFileSync(path.join(mg, 'cancelados-' + emp + '.json'), JSON.stringify({ ok_em: new Date().toISOString(), pedidos: { a: { code: COD(1), id: UUID, status: 'cancelled', seller: sellerMagalu(emp), comprado_em: '2026-02-04T01:30:00Z' }, b: { code: COD(2), status: 'delivered', seller: sellerMagalu(emp) } } }));
        require('../lib/magalu-financeiro-cofre').criarCofre({ pasta: mg }).guardarVarios(emp, [{ codigo: COD(1), fonte: 'relatorio', cancelado: true, dia: '2026-02-09' }, { codigo: COD(3), fonte: 'relatorio', cancelado: true, dia: '2026-02-05' }]);
        assert.deepStrictEqual(CE.lerCanceladosDoMagalu(emp), { pedidos: [{ codigo: COD(1), numeros: [COD(1), UUID, 'LU-' + COD(1)], dia: '2026-02-03', marketplace: 'magalu' }, { codigo: COD(3), numeros: [COD(3), 'LU-' + COD(3)], dia: '2026-02-05', marketplace: 'magalu' }], avisos: [] }, 'o dia é o de Brasília');
        const c = bling(), dd = pasta(); c.venda(1, '2026-02-03', { sit: 2 }); c.venda(3, '2026-02-05'); const deps = (get) => ({ CACHE_DIR: dd, CONFERIDOS_FILE: path.join(dd, 'conf.json'), path, readJson: (a, p) => { try { return JSON.parse(fs.readFileSync(a)); } catch (e) { return p; } }, writeJson: () => {}, fetch: async () => { throw new Error('sem rede'); }, blingGet: get, garantirToken: async () => 't', garantirSitCancel: async () => ({ ids: [], nomes: [] }), supaCfg: () => ({}), histCache: {} });
        let v = await CE.criarCanceladosDaEmpresa(emp, { deps: () => deps(async () => { throw new Error('caiu'); }) }).varrerCancelados(45); assert.strictEqual(v.do_magalu, 2, 'a conferência que falha não muda a varredura');
        v = await CE.criarCanceladosDaEmpresa(emp, { deps: () => deps(c.get) }).varrerCancelados(45); assert.strictEqual(v.do_magalu, 2); assert.deepStrictEqual(NC.lista(dd).linhas.map((x) => [x.pedido, x.estado]), [['90003', 'valendo'], ['90001', 'cancelada']], emp); assert.deepStrictEqual([perguntou.pop(), NC.lista(dd).linhas.map((x) => x.triagem)], [{ amb: 'ambtotal' }[emp] || emp, ['aprovado', 'nao']], 'a empresa com o nome que o Devoluções usa');
        fs.writeFileSync(path.join(dd, NC.ARQ), '{}'); const er = console.error; let dito = ''; console.error = (t) => { dito += t; }; try { v = await CE.criarCanceladosDaEmpresa(emp, { deps: () => deps(c.get) }).varrerCancelados(45); } finally { console.error = er; } assert.ok(v.do_magalu === 2 && /notas dos cancelados/.test(dito), 'o registro estragado aparece no log e não derruba a varredura');
      } } finally { console.log = log; CF.janelaRotinaPesada = jan; globalThis.fetch = bus; delete process.env.DEVOLUCOES_KEY; } }
  { const { d: dir, N: n2 } = (() => { const c = caso(); return monta(c.B, c.P); })(); const rota = require('../lib/checkout/rotas-dre-notas').criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = c; }, CACHE_DIR: dir, cnpjDaEmpresa: () => null, mesDeAgora: () => '2026-05', apuracaoDe: () => null, empresa: null });
    const le = async () => { const res = {}; await rota({ headers: {} }, res, new URL('http://x/g/dre-notas-ler'), 'GET', 'chefe'); return res.corpo; };
    assert.strictEqual((await le()).canceladas, null, 'nunca conferiu'); await n2.conferir(); const j = await le(); assert.strictEqual(j.canceladas.valendo, 4);
    const html = require('../lib/checkout/painel/dre-notas').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {}, el = (i) => els[i] || (els[i] = { innerHTML: '', textContent: '', addEventListener() {} });
    const { canceladas } = new Function('document', 'location', 'history', 'addEventListener', 'fetch', js + '\nreturn { canceladas };')({ getElementById: el, body: { classList: { add() {}, remove() {} } } }, { search: '', pathname: '/' }, { replaceState() {} }, () => {}, () => new Promise(() => {}));
    const t = canceladas(j.canceladas).replace(/<[^>]+>/g, '|'); assert.ok(/4 notas ainda valendo, R\$ 48,00 fora 1 sem valor/.test(t) && /2 faltam conferir · 2 devolvidas · 2 canceladas · 1 sem nota · 1 em outra situação/.test(t), t.slice(0, 400)); assert.ok(/✓ devolvida \(803\)/.test(t) && /falta ver devolução/.test(t));
    assert.ok(!/Triagem/.test(canceladas(j.canceladas)), 'sem resposta da triagem, sem a coluna'); { const c3 = JSON.parse(JSON.stringify(j.canceladas)); ['problema', 'nao', 'sem_chegada'].forEach((x, i) => { c3.linhas[i].triagem = x; }); c3.valendo_triadas = 1; c3.triagem_erro = 'não <consegui>'; const h3 = canceladas(c3);
      for (const x of ['<th>Triagem</th>', '✓ passou, com defeito', 'não passou', 'estornada, não chegou', '1 valendo com a peça já triada', '⚠ não &lt;consegui&gt;']) assert.ok(h3.includes(x), x); assert.strictEqual((h3.match(/class="tri nd"/g) || []).length, c3.linhas.length - 3, 'quem não tem resposta fica com o traço'); }
    assert.strictEqual(canceladas(null) + canceladas({ total: 0, ultimo: { avisos: [] } }), '');
    { const a = canceladas({ total: 0, valendo: 0, falta_conferir: 0, linhas: [], ultimo: { avisos: ['a coleta <parada>'] } }); assert.ok(/⚠ Vendas canceladas ou devolvidas no marketplace: nenhuma nota valendo até agora/.test(a) && /⚠ a coleta &lt;parada&gt;/.test(a), 'a fonte que faltou aparece, mesmo sem nenhum cancelado'); } assert.ok(/&lt;b&gt;/.test(canceladas({ erro: '<b>' }))); assert.ok(/nenhuma nota valendo até agora/.test(canceladas({ total: 1, valendo: 0, falta_conferir: 1, linhas: [] })));
    fs.writeFileSync(path.join(dir, NC.ARQ), '{'); assert.ok(/não consegui ler/.test((await le()).canceladas.erro), 'estragado é erro, e o resto da tela vem'); }
  pastas.forEach((x) => fs.rmSync(x, { recursive: true, force: true })); fim = true;
  console.log('ok — as notas dos cancelados: cancelada, devolvida ou valendo, sem dizer que vale antes de ver todas as devoluções');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
