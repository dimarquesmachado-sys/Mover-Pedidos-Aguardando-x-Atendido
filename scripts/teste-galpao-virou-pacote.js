'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   📦 O PRODUTO CONTADO NO GALPÃO QUE DEPOIS VIROU PACOTE NO BLING (31/12/2026) — o dono tinha as lixas folha contadas no SKU de 100 ("100-225x275-SECO-G40": 200 em A-09-03-01,
   lançadas pelo Adriano), criou o pacote de 5 ("5x225x275-SECO-G40", 400 no Bling) e fez do de 100 um kit de 20 × o de 5: "Tem q fazer essa passagem sim acontecer, senão some com
   o q o Adriano contou e local". As peças de PRODUÇÃO (lib/galpao-estoque › passarPara com `vezes`, lib/checkout/galpao-virou-pacote, as rotas e a tela do admin); só o Bling, o
   índice de produtos e o relógio são falsos.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const VP = require('../lib/checkout/galpao-virou-pacote'), GE = require('../lib/galpao-estoque');
console.warn = () => {}; const log = console.log;
const P1 = 'A-09-03-01-01', P2 = 'B-01-01-01-01', P3 = 'C-01-01-01-01';
const CEM = '100-225x275-SECO-G40', CINCO = '5x225x275-SECO-G40', EAN5 = '7908840170989', EAN100 = '7908840106278';

function montar() {
  const g = { dir: fs.mkdtempSync(path.join(os.tmpdir(), 'virou-pacote-')), fora: null, urls: [], relogio: Date.parse('2026-12-31T17:00:00Z'), saldo: { 2: 400 }, indice: null };
  /* o Bling: o de 100 (id 1) é kit de 20 × o de 5 (id 2); os outros são os casos que não passam */
  g.CAT = [
    { id: 1, codigo: CEM, nome: '100 x Lixas Folha GRÃO:40', situacao: 'A', formato: 'E', gtin: EAN100, estrutura: { componentes: [{ produto: { id: 2 }, quantidade: 20 }] } },
    { id: 2, codigo: CINCO, nome: '5 x Lixas Folha GRÃO:40', situacao: 'A', formato: 'S', gtin: EAN5 },
    { id: 3, codigo: 'SIMPLES', nome: 's', situacao: 'A', formato: 'S' },
    { id: 4, codigo: 'KIT-DE-2', nome: 'k2', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 2 }, quantidade: 1 }, { produto: { id: 3 }, quantidade: 1 }] } },
    { id: 5, codigo: 'PAI', nome: 'p', situacao: 'A', formato: 'V' },
    { id: 6, codigo: 'KIT-VAZIO', nome: 'kv', situacao: 'A', formato: 'E' },
    { id: 7, codigo: 'KIT-MEIO', nome: 'km', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 2 }, quantidade: 2.5 }] } },
    { id: 8, codigo: 'KIT-DO-PARADO', nome: 'kp', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 9 }, quantidade: 3 }] } },
    { id: 9, codigo: 'PARADO', nome: 'i', situacao: 'I', formato: 'S' },
    { id: 10, codigo: 'KIT-DE-KIT', nome: 'kk', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 1 }, quantidade: 2 }] } },
    { id: 11, codigo: 'INATIVO', nome: 'in', situacao: 'I', formato: 'E', estrutura: { componentes: [{ produto: { id: 2 }, quantidade: 2 }] } },
    { id: 12, codigo: 'KIT-SEM-CODIGO', nome: 'ks', situacao: 'A', formato: 'E', estrutura: { componentes: [{ produto: { id: 13 }, quantidade: 2 }] } },
    { id: 13, codigo: '', nome: 'sem código', situacao: 'A', formato: 'S' },
  ];
  g.blingGet = async (u) => {
    g.urls.push(u);
    if (g.fora && g.fora.test(u)) return { ok: false, status: 503 };
    if (g.noMeio) { const f = g.noMeio; g.noMeio = null; f(); }
    const det = /^\/produtos\/(\d+)$/.exec(u), q = new URLSearchParams(u.split('?')[1] || '');
    if (det) { const x = g.CAT.find((y) => String(y.id) === det[1]); return x ? { ok: true, data: { data: JSON.parse(JSON.stringify(x)) } } : { ok: false, status: 404 }; }
    if (u.startsWith('/estoques/saldos')) { const id = q.get('idsProdutos[]'); return g.saldo[id] === undefined ? { ok: true, data: { data: [] } } : { ok: true, data: { data: [{ produto: { id: 999 }, saldoVirtualTotal: 7 }, { produto: { id: Number(id) }, saldoVirtualTotal: g.saldo[id] }] } }; }
    return { ok: true, data: { data: g.CAT.filter((x) => x.codigo && x.codigo.toUpperCase() === String(q.get('codigo')).toUpperCase()) } };
  };
  /* o índice de produtos que a varredura do checkout mantém: por EAN e por "sku:CÓDIGO", com a marca de kit */
  g.lerIndiceEan = () => { if (g.indice === 'quebrado') throw new Error('disco'); return g.indice || { [EAN100]: { sku: CEM, id: 1, kit: true }, ['sku:' + CEM]: { sku: CEM, id: 1, kit: true }, ['sku:' + CINCO]: { sku: CINCO, id: 2, kit: false, img: 'https://x/cinco.jpg' }, 'sku:SIMPLES': { sku: 'SIMPLES', id: 3, kit: false }, 'sku:KIT-DE-2': { sku: 'KIT-DE-2', id: 4, kit: true }, 'sku:PAI': { sku: 'PAI', id: 5, kit: true }, 'sku:NAO-SEI': { sku: 'NAO-SEI', id: 99, kit: null } }; };
  g.M = VP.criar({ blingGet: g.blingGet, CACHE_DIR: g.dir, lerIndiceEan: g.lerIndiceEan, agora: () => g.relogio });
  g.arq = path.join(g.dir, 'galpao-estoque.json'); g.E = GE.criar({ arquivo: g.arq });
  g.conta = (endereco, sku, id, qtd, o) => g.E.definir(Object.assign({ endereco, sku, qtd, quem: 'Adriano', agora: g.relogio += 1000, produto: { id: String(id), nome: 'Produto ' + sku, ean: id === 1 ? EAN100 : null } }, o));
  g.itens = (e) => (JSON.parse(fs.readFileSync(g.arq, 'utf8')).itens[e] || {});
  g.tudo = () => fs.readFileSync(g.arq, 'utf8');
  return g;
}
const K = (s) => s.toUpperCase();

(async () => {
  console.log = () => {};

  /* ── 1. A CONTAGEM: passarPara com `vezes` (lib/galpao-estoque) ── */
  { const g = montar(), para = { sku: CINCO, id: '2', nome: '5 x Lixas', ean: EAN5, img: null };
    assert.ok(g.conta(P1, CEM, 1, 200).ok); assert.ok(g.conta(P2, CEM, 1, 5).ok); assert.ok(g.conta(P2, CINCO, 2, 4).ok); assert.ok(g.conta(P3, CINCO, 2, 7).ok);
    /* o número de vezes tem que ser inteiro, de 1 pra cima: nada muda com outro */
    const antes = g.tudo();
    for (const v of [0, -1, 1.5, '2', NaN, null === undefined ? 1 : 1e9]) { const r = g.E.passarPara({ de: CEM, para, vezes: v, quem: 'chefe' }); assert.deepStrictEqual([r.ok, /um número inteiro, de 1 pra cima/.test(r.erro)], [false, true], 'vezes ' + v); }
    assert.strictEqual(g.tudo(), antes, 'nada mudou');
    g.relogio += 5000;
    const r = g.E.passarPara({ de: CEM, para, vezes: 2, porque: 'contado antes de virar pacote de 20 × ' + CINCO, quem: 'chefe', agora: g.relogio });
    assert.deepStrictEqual(r, { ok: true, para: CINCO, qtd: 410, posicoes: [P1, P2], de_qtd: 205 }, 'as 205 contadas viram 410 do produto');
    const a = g.itens(P1), b = g.itens(P2), em = new Date(g.relogio).toISOString();
    assert.deepStrictEqual([Object.keys(a), Object.keys(b), a[K(CINCO)].qtd, b[K(CINCO)].qtd, g.itens(P3)[K(CINCO)].qtd], [[K(CINCO)], [K(CINCO)], 400, 14, 7], 'na mesma posição; onde já tinha o produto, somam (4 + 5 × 2); a outra posição dele não muda');
    assert.deepStrictEqual([a[K(CINCO)].sku, a[K(CINCO)].id, a[K(CINCO)].ean, a[K(CINCO)].sem_ean], [CINCO, '2', EAN5, { em, por: 'chefe', de: [{ sku: CEM, ean: EAN100 }] }], 'é o produto do pacote, com a tarefa de trocar a etiqueta (a que está nas peças é a do pacote)');
    assert.deepStrictEqual([a[K(CINCO)].ref.erro, a[K(CINCO)].ref.refeito, a[K(CINCO)].ref.bling], ['as peças vieram do ' + CEM + ', contado antes de virar pacote de 20 × ' + CINCO, true, null], 'a aprovação sabe de onde vieram: a foto do Bling de antes não vale');
    const h = g.E.historico({}).linhas.filter((l) => l.tipo === 'virou');
    assert.deepStrictEqual(h.map((l) => [l.sku, l.quem, l.celulas]).sort(), [[CEM, 'chefe', [{ endereco: P1, antes: 200, depois: 0 }, { endereco: P2, antes: 5, depois: 0 }]], [CINCO, 'chefe', [{ endereco: P1, antes: 0, depois: 400 }, { endereco: P2, antes: 4, depois: 14 }]]].sort(), 'o histórico diz o que saiu de um e entrou no outro');
    assert.deepStrictEqual(g.E.passarPara({ de: CEM, para, vezes: 2, quem: 'chefe' }).erro, 'esse produto não está mais contado no galpão'); }
  /* sem `vezes`, é a passagem de 30/12 (o cadastro excluído): a mesma quantidade, e a resposta de sempre */
  { const g = montar(); g.conta(P1, 'VELHO', 50, 15); const r = g.E.passarPara({ de: 'VELHO', para: { sku: 'Certo', id: '51', nome: 'c' }, quem: 'chefe' });
    assert.deepStrictEqual([r, g.itens(P1).CERTO.qtd, g.itens(P1).CERTO.ref.erro], [{ ok: true, para: 'Certo', qtd: 15, posicoes: [P1] }, 15, 'as peças vieram do VELHO, que não tem cadastro no Bling']);
    const g1 = montar(); g1.conta(P1, 'VELHO', 50, 15); assert.deepStrictEqual(g1.E.passarPara({ de: 'VELHO', para: { sku: 'Certo', id: '51', nome: 'c' }, vezes: 1, quem: 'chefe' }), { ok: true, para: 'Certo', qtd: 15, posicoes: [P1], de_qtd: 15 }, 'vezes 1: igual, e diz as duas contas'); }
  /* a caixa master fechada: as peças de cada caixa e as soltas multiplicam junto; a que passaria do que uma caixa leva volta a "não respondida" */
  { const g = montar(), para = { sku: CINCO, id: '2', nome: 'x' };
    assert.ok(g.conta(P1, CEM, 1, 10, { master: true, por_caixa: 5 }).ok); assert.ok(g.conta(P2, CEM, 1, 10, { master: true, por_caixa: 4, soltas: 2 }).ok); assert.ok(g.conta(P3, CEM, 1, 3, { master: false }).ok);
    const cx = JSON.parse(g.tudo()).caixas[K(CEM)]; assert.ok(cx, 'o pacote tinha a última caixa conhecida');
    assert.strictEqual(g.E.passarPara({ de: CEM, para, vezes: 20, quem: 'chefe' }).qtd, 460);
    const p = (e) => { const x = g.itens(e)[K(CINCO)]; return [x.qtd, x.master, x.por_caixa, x.soltas]; };
    assert.deepStrictEqual([p(P1), p(P2), p(P3)], [[200, true, 100, undefined], [200, true, 80, 40], [60, false, undefined, undefined]]);
    const d = JSON.parse(g.tudo()); assert.deepStrictEqual([d.caixas[K(CEM)], d.caixas[K(CINCO)]], [undefined, undefined], 'a caixa de antes não vira a última conhecida do produto: as peças por caixa são outras');
    const g2 = montar(); g2.conta(P1, CEM, 1, 5000, { master: true, por_caixa: 2500 }); assert.strictEqual(g2.E.passarPara({ de: CEM, para, vezes: 20, quem: 'chefe' }).ok, true);
    const y = g2.itens(P1)[K(CINCO)]; assert.deepStrictEqual([y.qtd, 'master' in y, 'por_caixa' in y, 'soltas' in y], [100000, false, false, false], '50.000 por caixa não é caixa: a pergunta da caixa master volta'); }
  /* o que não passa com `vezes`: a 📦 caixa com código (cada uma tem a contagem dela) e a conta que não cabe numa posição */
  { const g = montar(), para = { sku: CINCO, id: '2', nome: 'x' }; g.conta(P1, CEM, 1, 60000); const antes = g.tudo();
    const r = g.E.passarPara({ de: CEM, para, vezes: 20, quem: 'chefe' }); assert.deepStrictEqual([r.ok, r.endereco, /daria 1200000 peças: é mais do que cabe numa posição/.test(r.erro), g.tudo() === antes], [false, P1, true, true]);
    const d = JSON.parse(antes); d.itens[P1][K(CEM)].lpn = ['CXM-000001']; d.lpn = { 'CXM-000001': { chave: K(CEM), sku: CEM, pecas: 60000 } }; fs.writeFileSync(g.arq, JSON.stringify(d)); const com = g.tudo();
    const r2 = g.E.passarPara({ de: CEM, para, vezes: 2, quem: 'chefe' }); assert.deepStrictEqual([r2.ok, /caixa com código: cada caixa tem a contagem dela/.test(r2.erro), g.tudo() === com], [false, true, true], JSON.stringify(r2));
    /* a caixa com código que já saiu não segura; e fica com o que ela era (não vira do produto com as peças de antes) */
    d.itens[P1][K(CEM)].lpn = undefined; delete d.itens[P1][K(CEM)].lpn; d.lpn['CXM-000001'].saiu = { em: 'x' }; d.itens[P1][K(CEM)].qtd = 10; fs.writeFileSync(g.arq, JSON.stringify(d));
    assert.strictEqual(g.E.passarPara({ de: CEM, para, vezes: 2, quem: 'chefe' }).qtd, 20); assert.strictEqual(JSON.parse(g.tudo()).lpn['CXM-000001'].chave, K(CEM));
    /* a apagada pelo admin também não segura; a que está viva, mesmo fora de posição, segura */
    const g2 = montar(); g2.conta(P1, CEM, 1, 10); const d2 = JSON.parse(g2.tudo()); d2.lpn = { 'CXM-000002': { chave: K(CEM), sku: CEM, pecas: 3, apagada: { em: 'x' } } }; fs.writeFileSync(g2.arq, JSON.stringify(d2)); assert.strictEqual(g2.E.passarPara({ de: CEM, para, vezes: 2, quem: 'chefe' }).qtd, 20);
    const g3 = montar(); g3.conta(P1, CEM, 1, 10); const d3 = JSON.parse(g3.tudo()); d3.lpn = { 'CXM-000003': { chave: K(CEM), sku: CEM, pecas: 3 } }; fs.writeFileSync(g3.arq, JSON.stringify(d3)); assert.match(g3.E.passarPara({ de: CEM, para, vezes: 2, quem: 'chefe' }).erro, /cada caixa tem a contagem dela/);
    assert.strictEqual(g3.E.passarPara({ de: CEM, para, quem: 'chefe' }).ok, true, 'sem `vezes` (a mesma quantidade), a caixa com código passa junto, como em 30/12'); assert.strictEqual(JSON.parse(g3.tudo()).lpn['CXM-000003'].chave, K(CINCO)); }
  log('ok  a contagem passa multiplicada: o total, a caixa fechada e as soltas; o que não dá, não muda nada');

  /* ── 2. QUEM ESTÁ NA LISTA: o contado com peça que o índice diz que é kit (nenhuma pergunta ao Bling) ── */
  { const g = montar(); g.conta(P1, CEM, 1, 200); g.conta(P2, 'SIMPLES', 3, 9); g.conta(P2, 'KIT-DE-2', 4, 1); g.conta(P3, 'NAO-SEI', 99, 2); g.conta(P3, 'FORA-DO-INDICE', 98, 2); g.conta(P3, 'PAI', 5, 1); g.conta(P3, 'PAI', 5, 0);
    assert.deepStrictEqual(g.M.lista(), { ok: true, itens: [{ sku: CEM, nome: 'Produto ' + CEM, img: null, total: 200, locais: [{ endereco: P1, qtd: 200 }] }, { sku: 'KIT-DE-2', nome: 'Produto KIT-DE-2', img: null, total: 1, locais: [{ endereco: P2, qtd: 1 }] }] }, 'só o contado com peça que o índice marca como kit; "não sei" não é kit');
    assert.strictEqual(g.urls.length, 0, 'e nenhuma chamada ao Bling');
    g.indice = 'quebrado'; assert.deepStrictEqual(g.M.lista(), { ok: false, erro: 'disco' }, 'o índice que não lê não é "ninguém virou pacote"'); g.indice = null;
    assert.deepStrictEqual(VP.criar({ blingGet: g.blingGet, CACHE_DIR: g.dir, lerIndiceEan: () => null }).lista(), { ok: false, erro: 'não consegui ler o índice de produtos' }, 'nem o índice que veio vazio'); }

  /* ── 3. VER NO BLING: o caso do dono, e o que não passa por aqui ── */
  { const g = montar(); g.conta(P1, CEM, 1, 200);
    assert.deepStrictEqual(await g.M.ver(CEM.toLowerCase()), { ok: true, pacote: { sku: CEM, nome: 'Produto ' + CEM, img: null, total: 200, locais: [{ endereco: P1, qtd: 200 }] }, produto: { sku: CINCO, nome: '5 x Lixas Folha GRÃO:40', ean: EAN5, img: 'https://x/cinco.jpg', contado: 0 }, por_pacote: 20, bling: 400 });
    g.conta(P3, CINCO, 2, 6); assert.strictEqual((await g.M.ver(CEM)).produto.contado, 6, 'o que o produto já tem contado em outro lugar');
    delete g.saldo[2]; assert.strictEqual((await g.M.ver(CEM)).bling, null, 'o saldo que o Bling não devolveu é "não li", nunca zero'); g.fora = /estoques/; assert.strictEqual((await g.M.ver(CEM)).bling, null); g.fora = null; g.saldo[2] = 0; assert.strictEqual((await g.M.ver(CEM)).bling, 0, 'o zero que o Bling tem é zero');
    const nao = async (sku, id, st, diz) => { if (id) g.conta(P2, sku, id, 3); const r = await g.M.ver(sku); assert.deepStrictEqual([r.ok, r.st, diz.test(r.erro)], [false, st, true], sku + ': ' + JSON.stringify(r)); };
    await nao('NUNCA-CONTADO', 0, 409, /não está contado no galpão/); await nao('', 0, 400, /falta o produto/);
    await nao('SUMIU-DO-BLING', 77, 409, /não achei SUMIU-DO-BLING no Bling/); await nao('INATIVO', 11, 409, /INATIVO está inativo no Bling/);
    await nao('SIMPLES', 3, 409, /SIMPLES não é kit no Bling: a contagem dele está certa onde está/); await nao('KIT-VAZIO', 6, 409, /é kit no Bling, mas sem nenhum produto na composição/);
    await nao('PAI', 5, 409, /é produto pai \(grade\) no Bling/); await nao('KIT-DE-2', 4, 409, /kit de 2 produtos diferentes: a contagem dele não passa sozinha/);
    await nao('KIT-MEIO', 7, 409, /não diz quantos vão no KIT-MEIO \(um número inteiro\)/); await nao('KIT-DO-PARADO', 8, 409, /PARADO não está ativo no Bling/);
    await nao('KIT-DE-KIT', 10, 409, new RegExp(CEM + ' também é kit ou produto pai no Bling')); await nao('KIT-SEM-CODIGO', 12, 409, /está sem código \(SKU\) no Bling/);
    /* o Bling que não respondeu não é "não é kit": 502, em qualquer das perguntas */
    for (const f of [/produtos\?codigo/, /\/produtos\/1$/, /\/produtos\/2$/]) { g.fora = f; const r = await g.M.ver(CEM); assert.deepStrictEqual([r.ok, r.st, /o Bling não respondeu direito agora — nada mudou/.test(r.erro)], [false, 502, true], String(f)); } g.fora = null;
    /* o cadastro que o Bling devolveu não é o pedido (outro código no mesmo id): não se conclui nada */
    g.CAT[0].codigo = 'OUTRO'; g.CAT.push({ id: 1, codigo: CEM, nome: 'falso', situacao: 'A', formato: 'S' }); assert.strictEqual((await g.M.ver(CEM)).st, 502, 'o detalhe veio com outro código'); }
  log('ok  ver no Bling: o pacote de um produto só, com a conta e o saldo; o resto diz por que não passa');

  /* ── 4. PASSAR: o caso do dono (o Adriano contou 200, de 10 em 10: cada unidade vale 2 do pacote de 5) ── */
  { const g = montar(); g.conta(P1, CEM, 1, 200);
    const nao = async (o, st, diz) => { const antes = g.tudo(), r = await g.M.passar(Object.assign({ sku: CEM, total: 200, vezes: 2, quem: 'chefe' }, o)); assert.deepStrictEqual([r.ok, r.st, diz.test(r.erro), g.tudo() === antes], [false, st, true, true], JSON.stringify([o, r])); };
    for (const v of [0, 1.5, '2', undefined, 10001, -3]) await nao({ vezes: v }, 400, /um número inteiro, de 1 a 10000/);
    await nao({ total: 199 }, 409, /a contagem dele mudou depois que a tela abriu/); await nao({ sku: 'SIMPLES' }, 409, /não está contado/);
    g.fora = /produtos/; await nao({}, 502, /não respondeu/); g.fora = null;
    { let foi = null; g.noMeio = () => { foi = g.conta(P1, CEM, 1, 150); }; const antes = null, r = await g.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'chefe' }); assert.deepStrictEqual([foi.ok, r.st, g.itens(P1)[K(CEM)].qtd, antes], [true, 409, 150, null], 'contaram durante a espera do Bling: nada passa'); g.conta(P1, CEM, 1, 200); }
    g.urls.length = 0; g.relogio += 9000;
    const r = await g.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'chefe' });
    assert.deepStrictEqual(r, { ok: true, para: CINCO, qtd: 400, posicoes: [P1], de_qtd: 200 }, 'as 200 do de 100 viram 400 do pacote de 5, em A-09-03-01');
    assert.ok(!g.urls.some((u) => u.startsWith('/estoques')), 'passar não gasta a chamada do saldo');
    const it = g.itens(P1); assert.deepStrictEqual([Object.keys(it), it[K(CINCO)].qtd, it[K(CINCO)].id, it[K(CINCO)].ean, it[K(CINCO)].img, it[K(CINCO)].sem_ean.de, it[K(CINCO)].ref.erro],
      [[K(CINCO)], 400, '2', EAN5, 'https://x/cinco.jpg', [{ sku: CEM, ean: EAN100 }], 'as peças vieram do ' + CEM + ', contado antes de virar pacote de 20 × ' + CINCO]);
    assert.deepStrictEqual(g.M.lista().itens, [], 'saiu da lista'); assert.strictEqual((await g.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'chefe' })).st, 409, 'de novo: não está mais contado');
    /* pela conta do Bling (1 pacote = 20) daria 4.000: o número é o do admin, e o servidor não troca por outro */
    const g2 = montar(); g2.conta(P1, CEM, 1, 20); assert.strictEqual((await g2.M.passar({ sku: CEM, total: 20, vezes: 20, quem: 'chefe' })).qtd, 400, 'contado em pacotes de 100: vale os 20 do Bling');
    /* duas passagens ao mesmo tempo: uma de cada vez — a segunda já não acha o contado */
    const g3 = montar(); g3.conta(P1, CEM, 1, 200); const [x, y] = await Promise.all([g3.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'a' }), g3.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'b' })]);
    assert.deepStrictEqual([x.ok, y.ok, y.st, g3.itens(P1)[K(CINCO)].qtd], [true, false, 409, 400], 'não passa duas vezes'); }
  /* a contagem travada pela aprovação do admin: 423, e nada muda */
  { const g = montar(); g.conta(P1, CEM, 1, 200); assert.ok(g.E.travar(CINCO)); const r = await g.M.passar({ sku: CEM, total: 200, vezes: 2, quem: 'chefe' }); g.E.soltar(CINCO); assert.deepStrictEqual([r.ok, r.st, g.itens(P1)[K(CEM)].qtd], [false, 423, 200]); }
  assert.throws(() => VP.criar({ blingGet: () => {}, CACHE_DIR: '/x' }), /falta lerIndiceEan/);
  log('ok  passar: confere no Bling de novo, só com o número do admin, uma de cada vez');

  /* ── 5. AS ROTAS: só o admin, com a proteção de sempre, na tela do "sem cadastro" ── */
  { const g = montar(); g.conta(P1, CEM, 1, 200);
    const cria = (pacote) => require('../lib/checkout/rotas-sem-cadastro').criar(Object.assign({ prefixo: '/gir', json: (res, st, c) => { res.st = st; res.c = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c, marca: { LOGO: 'x', PREFIXO: '/gir', NOME: 'Girassol' }, souAdmin: (n) => n === 'chefe', CACHE_DIR: g.dir, empresa: 'girassol' }, pacote ? { pacote } : {}));
    const R = cria(g.M), pede = async (rota, quem, corpo, h, m, r) => { const res = {}; const foi = await (r || R)({ headers: Object.assign({ cookie: quem, host: 'x', 'content-type': 'application/json' }, h), method: m || 'POST', corpo }, res, new URL('http://x/gir/' + rota), m || 'POST'); res.foi = foi; return res; };
    const bom = { sku: CEM, total: 200, vezes: 2 };
    assert.deepStrictEqual([(await pede('virou-pacote-passar', '', bom)).st, (await pede('virou-pacote-passar', 'Adriano', bom)).st, (await pede('virou-pacote-passar', 'chefe', bom, { origin: 'https://outro' })).st, (await pede('virou-pacote-passar', 'chefe', bom, {}, 'GET')).st, (await pede('virou-pacote-ver', 'chefe', bom, {}, 'GET')).st, (await pede('virou-pacote-lista', 'chefe', null, {}, 'POST')).st, (await pede('virou-pacote-lista', 'Adriano', null, {}, 'GET')).st], [401, 403, 403, 405, 405, 405, 403]);
    for (const c of [{ sku: CEM, total: 200 }, { sku: CEM, vezes: 2 }, { sku: CEM, total: '200', vezes: 2 }, { sku: CEM, total: 200, vezes: '2' }, { total: 200, vezes: 2 }, { sku: ' ', total: 200, vezes: 2 }]) assert.strictEqual((await pede('virou-pacote-passar', 'chefe', c)).st, 400, JSON.stringify(c));
    assert.strictEqual((await pede('virou-pacote-ver', 'chefe', {})).st, 400); assert.ok(g.itens(P1)[K(CEM)], 'nada passou');
    const l = await pede('virou-pacote-lista', 'chefe', null, {}, 'GET'); assert.deepStrictEqual([l.st, l.c.itens.map((x) => x.sku)], [200, [CEM]]);
    const v = await pede('virou-pacote-ver', 'chefe', { sku: CEM }); assert.deepStrictEqual([v.st, v.c.por_pacote, v.c.produto.sku, v.c.bling], [200, 20, CINCO, 400]);
    const n = await pede('virou-pacote-ver', 'chefe', { sku: 'SIMPLES' }); assert.deepStrictEqual([n.st, n.c.ok, /não está contado/.test(n.c.erro), Object.keys(n.c)], [409, false, true, ['ok', 'erro']], 'o erro sai só com o texto');
    const x = await pede('virou-pacote-passar', 'chefe', bom); assert.deepStrictEqual([x.st, x.c.qtd, x.c.de_qtd, x.c.para, g.itens(P1)[K(CINCO)].sem_ean.por], [200, 400, 200, CINCO, 'chefe']);
    /* a empresa montada sem a peça: as três respondem 404, e as rotas de 30/12 seguem iguais */
    const S = cria(null); assert.deepStrictEqual([(await pede('virou-pacote-lista', 'chefe', null, {}, 'GET', S)).st, (await pede('virou-pacote-ver', 'chefe', { sku: CEM }, {}, 'POST', S)).st, (await pede('virou-pacote-passar', 'chefe', bom, {}, 'POST', S)).st, (await pede('sem-cadastro-lista', 'chefe', null, {}, 'GET', S)).st, (await pede('outra-coisa', 'chefe', null, {}, 'GET', S)).foi], [404, 404, 404, 200, false]);
    /* a tela é a mesma do "sem cadastro", com a seção nova */
    const t = {}; let corpo = ''; t.writeHead = (st) => { t.st = st; }; t.end = (c) => { corpo = c; }; await R({ headers: { cookie: 'chefe', host: 'x' }, method: 'GET' }, t, new URL('http://x/gir/sem-cadastro'), 'GET');
    assert.ok(t.st === 200 && corpo.includes('<h2 class="sec">📦 Contado antes de virar pacote</h2>') && corpo.includes('id="listaPc"') && !/\{\{[A-Z_]+\}\}/.test(corpo), 'a tela monta com a seção do pacote');
    /* a montagem de produção liga a peça em todas as empresas com o WMS */
    const op = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8'); assert.ok(op.includes("pacote: require('./galpao-virou-pacote').criar({ blingGet, CACHE_DIR, lerIndiceEan }) });"), 'rotas-operacao passa a peça pras rotas'); }
  log('ok  as rotas: só do admin, e a tela');

  /* ── 6. A TELA: a conta que o admin vê antes de passar (o JavaScript de produção) ── */
  { const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'sem-cadastro.html'), 'utf8'), js = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
    const fonte = /const pcVezes=?[\s\S]*?\n(?=function pcQuadro\()/.exec(js.replace('const pcVezes = ', 'const pcVezes=')); assert.ok(fonte, 'achei pcVezes e pcConta na tela');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const f = new Function('esc', fonte[0] + ';return { pcVezes, pcConta }')(esc);
    assert.deepStrictEqual(['2', ' 20 ', '1', '10000', '0', '10001', '2,5', '-2', '', 'x', null].map(f.pcVezes), [2, 20, 1, 10000, null, null, null, null, null, null, null]);
    const x = { sku: CEM, total: 200, locais: [{ endereco: P1, qtd: 200 }] }, v = { produto: { sku: CINCO, contado: 0 }, por_pacote: 20, bling: 400 };
    assert.strictEqual(f.pcConta(x, { v, vezes: '20' }), '📍 ' + P1 + ': 200 → <b>4000</b><br>Total: 200 × 20 = <b>4000</b> do ' + CINCO + '. No Bling agora o ' + CINCO + ' tem <b>400</b> <span class="difere">⚠️ não bate: confira o número (a contagem pode ter sido feita em outra unidade).</span>', 'pela conta do Bling não bate: a tela avisa');
    assert.strictEqual(f.pcConta(x, { v, vezes: '2' }), '📍 ' + P1 + ': 200 → <b>400</b><br>Total: 200 × 2 = <b>400</b> do ' + CINCO + '. No Bling agora o ' + CINCO + ' tem <b>400</b> <span class="bate">✓ bate</span>.', 'com o número certo, bate');
    assert.match(f.pcConta({ sku: CEM, total: 15, locais: [{ endereco: P1, qtd: 10 }, { endereco: P2, qtd: 5 }] }, { v: { produto: { sku: CINCO, contado: 6 }, bling: 36 }, vezes: '2' }), /^📍 A-09-03-01-01: 10 → <b>20<\/b> · 📍 B-01-01-01-01: 5 → <b>10<\/b><br>Total: 15 × 2 = <b>30<\/b> do 5x225x275-SECO-G40 \(mais 6 que ele já tem contadas\)\. No Bling agora o 5x225x275-SECO-G40 tem <b>36<\/b> <span class="bate">✓ bate<\/span>\.$/, 'o que o produto já tem contado entra na comparação com o Bling');
    assert.match(f.pcConta(x, { v: Object.assign({}, v, { bling: null }), vezes: '2' }), /Não consegui ler o saldo do 5x225x275-SECO-G40 no Bling agora\.$/, 'sem o saldo, a tela diz que não leu (não diz que bate nem que não bate)');
    assert.match(f.pcConta(x, { v: Object.assign({}, v, { bling: 0 }), vezes: '2' }), /tem <b>0<\/b> <span class="difere">/, 'o zero do Bling é zero');
    assert.match(f.pcConta(x, { v, vezes: '' }), /^<span class="msg erro">Diga quantas do 5x225x275-SECO-G40 vale cada unidade contada do 100-225x275-SECO-G40/, 'sem número: a tela pede, e não mostra conta nenhuma');
    assert.strictEqual(f.pcConta({ sku: '<b>', total: 1, locais: [{ endereco: '<i>', qtd: 1 }] }, { v: { produto: { sku: '<u>', contado: 0 }, bling: 1 }, vezes: '1' }).includes('<i>') || f.pcConta({ sku: '<b>', total: 1, locais: [{ endereco: '<i>', qtd: 1 }] }, { v: { produto: { sku: '<u>', contado: 0 }, bling: 1 }, vezes: '1' }).includes('<u>'), false, 'o que vem do servidor é escapado');
    for (const [re, o] of [[/pcAberto = \{ sku: v\.pacote\.sku, v, vezes: String\(v\.por_pacote\) \};/, 'o campo abre com o que o Bling diz (1 pacote = N)'], [/data-pc="passar"' \+ \(pcOcupado \|\| !pcVezes\(a\.vezes\) \? ' disabled' : ''\)/, 'sem um número que sirva, o botão de passar não aperta'],
      [/await api\('\/virou-pacote-passar', \{ sku: x\.sku, total: x\.total, vezes: n \}\)/, 'passar manda o total que a tela mostrou e o número do campo'], [/if \(b\) b\.disabled = !pcVezes\(pcAberto\.vezes\);/, 'mudou o número: o botão acompanha'],
      [/O estoquista recebe a tarefa de trocar a etiqueta em cada posição\. Não dá pra desfazer\.<\/p>/, 'a tela avisa da tarefa do estoquista e que não dá pra desfazer'], [/if \(!bt \|\| bt\.disabled \|\| pcOcupado\) return;/, 'enquanto uma passagem está no ar, outro toque não entra']]) assert.ok(re.test(js), 'a tela: ' + o); }
  log('ok  a tela mostra a conta, compara com o Bling e só passa com o número do admin');

  console.log = log; console.log('✓ o produto contado antes de virar pacote: o admin passa a contagem e o lugar pro produto do pacote, com a conta à vista');
})().catch((e) => { console.log = log; console.error('FALHOU:', e); process.exit(1); });
