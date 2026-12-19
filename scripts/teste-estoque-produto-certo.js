'use strict';
/* 19/12 — auditoria do Codex, A008: "A busca por EAN pode direcionar a baixa a outro produto".
   A peça que escreve no estoque do Bling (lib/checkout/estoque-entrada), sem achar o código, caía na busca por EAN e levava o
   PRIMEIRO resultado que tivesse código — sem conferir se aquele cadastro tem mesmo esse EAN, nem se era o único; e a aprovação
   da contagem (lib/checkout/rotas-galpao-aprovar) calculava a diferença com o saldo de um id e mandava gravar "pelo código",
   que podia levar a outro. Prova, com as peças de produção:
   A. acharProduto: o código EXATO (`via: 'codigo'`); as 5 páginas cheias sem ele = busca INCOMPLETA (não "não encontrado", e não
      cai no EAN); a leitura por EAN (`via: 'ean'`) só vale com UM produto cujo cadastro traz ESSE EAN (o `gtin` ou o tributário,
      com ou sem zero à esquerda) — o caso da ficha (o Bling devolve um produto com OUTRO EAN), dois com o mesmo EAN, a página da
      busca cheia, o cadastro que não deu pra ler e o código que leva a outro id: nada disso é usado;
   B. entrada e saída: com o id do cálculo (`produtoId`), só gravam NELE — o código que hoje leva a outro cadastro não lança nada;
   C. a foto da contagem guarda de qual cadastro é o saldo (lib/galpao-estoque › referencia), duas fotos de cadastros diferentes
      não se juntam nem servem de base, e a de antes desta versão continua valendo;
   D. a aprovação, nas três empresas: pelo Bling de agora, pela foto com o id da contagem e pela foto com o id que ELA guardou —
      o código que mudou de dono entre o saldo e a gravação é recusado sem lançar; a de sempre (mesmo id) lança. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'est-prod-certo-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-aprovar');
const { criar: criarEntrada } = require('../lib/checkout/estoque-entrada');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-19T13:00:00Z');

/* um Bling de mentira: produtos (id, codigo, gtin…), a busca por código ("contém", paginada de 100), a busca por EAN (o que o
   teste mandar devolver — o Bling de verdade pode ignorar o filtro), o cadastro pelo id e o saldo */
function blingFalso() {
  const B = { lista: [], saldo: {}, lancados: [], gets: [], porEan: null, eanStatus: 200, semCadastro: new Set(), codigoFalha: null };
  B.add = (id, codigo, o) => { const p = Object.assign({ id, codigo, formato: 'S', precoCusto: 10 }, o || {}); B.lista.push(p); return p; };
  B.get = async (p) => {
    B.gets.push(p);
    let m = /^\/produtos\?codigo=([^&]+)&limite=100&pagina=(\d+)$/.exec(p);
    if (m) {
      if (B.codigoFalha) return { ok: false, status: B.codigoFalha };
      const c = decodeURIComponent(m[1]).toUpperCase(), pg = Number(m[2]);
      if (B.codigoFalhaDe && B.codigoFalhaDe === c) return { ok: false, status: 429 };
      const todos = B.lista.filter((x) => String(x.codigo).toUpperCase().includes(c));
      return { ok: true, status: 200, data: { data: todos.slice((pg - 1) * 100, pg * 100).map((x) => ({ id: x.id, codigo: x.codigo })) } };
    }
    m = /^\/produtos\?gtin=([^&]+)&limite=(\d+)$/.exec(p);
    if (m) {
      if (B.eanStatus !== 200) return { ok: false, status: B.eanStatus };
      const ean = decodeURIComponent(m[1]);
      const achados = B.porEan ? B.porEan(ean) : B.lista.filter((x) => x.gtin === ean);
      return { ok: true, status: 200, data: { data: achados.slice(0, Number(m[2])).map((x) => ({ id: x.id, codigo: x.codigo })) } };   /* (a lista NÃO traz o gtin: quem diz é o cadastro) */
    }
    m = /^\/produtos\/(\d+)$/.exec(p);
    if (m) {
      if (B.semCadastro.has(m[1])) return { ok: false, status: 503 };
      const x = B.lista.find((y) => String(y.id) === m[1]);
      return x ? { ok: true, status: 200, data: { data: x } } : { ok: false, status: 404 };
    }
    m = /^\/estoques\/saldos\/(\d+)\?(.*)$/.exec(p);
    if (m) {
      const ids = m[2].split('&').map((x) => x.replace('idsProdutos[]=', ''));
      return { ok: true, status: 200, data: { data: ids.filter((id) => B.saldo[id] !== undefined).map((id) => ({ produto: { id: Number(id) }, saldoFisicoTotal: B.saldo[id] })) } };
    }
    return { ok: false, status: 404 };
  };
  B.write = async (metodo, p, corpo, op) => {
    B.lancados.push({ metodo, p, corpo, op });
    const id = String(corpo.produto.id);
    B.saldo[id] = (B.saldo[id] || 0) + (corpo.operacao === 'E' ? corpo.quantidade : -corpo.quantidade);
    return { ok: true, status: 201, data: { data: { id: 1 } } };
  };
  B.buscasEan = () => B.gets.filter((g) => g.indexOf('/produtos?gtin=') === 0);
  B.cadastros = () => B.gets.filter((g) => /^\/produtos\/\d+$/.test(g));
  return B;
}
const peca = (B) => criarEntrada({ blingGet: B.get, blingWrite: B.write, PAUSA_MS: 0, sleep: async () => {} });
const EAN = '7891234567895', OUTRO_EAN = '7890000000017';

(async () => {
  /* ═══ A — acharProduto ═══ */
  { let B = blingFalso(), L = peca(B), r;
    B.add(10, 'LIXA-100'); B.add(11, 'LIXA-1000'); B.add(12, EAN);   /* (um SKU que É um número de 13 dígitos: é código, não EAN) */
    r = await L.acharProduto('lixa-100');
    assert.deepStrictEqual([r.produto.id, r.via, B.buscasEan().length], [10, 'codigo', 0], 'o código exato, dito como veio');
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto.id, r.via, B.buscasEan().length], [12, 'codigo', 0], 'número que é CÓDIGO de um produto: acha pelo código, sem ir ao EAN');

    /* O CASO DA FICHA: o código não existe; a busca por EAN devolve o produto Y, que tem OUTRO EAN (o filtro foi ignorado, ou a
       busca é aproximada). Antes: Y era reconferido "pelo código dele" e a baixa ia pro id de Y. Agora: não é este produto */
    B = blingFalso(); L = peca(B);
    const Y = B.add(20, 'PROD-Y', { gtin: OUTRO_EAN }); B.saldo['20'] = 9;
    B.porEan = () => [Y];
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, /não encontrado no Bling \(nem por código exato, nem por EAN\)/.test(r.erro), B.cadastros()], [undefined, true, ['/produtos/20']], 'o Bling devolveu um produto de OUTRO EAN: não é ele (e quem diz é o cadastro, lido pelo id): ' + JSON.stringify(r));
    for (const escrever of ['saida', 'entrada']) {
      r = await L[escrever]({ sku: EAN, quantidade: 3, depositoId: 9 });
      assert.deepStrictEqual([r.ok, /não encontrado no Bling/.test(r.erro), B.lancados.length, B.saldo['20']], [false, true, 0, 9], escrever + ' de 3 no produto errado (a prova da ficha): NADA lançado');
    }

    /* a leitura por EAN que vale: UM produto, com ESSE EAN no cadastro — e a resposta diz que veio pelo EAN */
    B = blingFalso(); L = peca(B);
    B.add(30, 'PROD-A', { gtin: EAN });
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto.id, r.produto.codigo, r.via], [30, 'PROD-A', 'ean']);
    assert.deepStrictEqual(B.buscasEan(), ['/produtos?gtin=' + EAN + '&limite=5'], 'uma busca por EAN, com folga pra ver se há mais de um');
    /* o EAN tributário (o `gtinEmbalagem` da API) e o zero à esquerda (GTIN-14 de um EAN-13) também são o EAN do produto */
    B = blingFalso(); L = peca(B);
    const T = B.add(31, 'PROD-T', { gtin: '', gtinEmbalagem: EAN }); B.porEan = () => [T];
    assert.deepStrictEqual([(await L.acharProduto(EAN)).produto.id, (await L.acharProduto('0' + EAN)).produto.id], [31, 31]);
    B = blingFalso(); L = peca(B);
    const Z = B.add(32, 'PROD-Z', { gtin: '0' + EAN }); B.porEan = () => [Z];
    assert.strictEqual((await L.acharProduto(EAN)).produto.id, 32, 'cadastro com o zero na frente, leitura sem: o mesmo código');
    /* cadastro SEM EAN nenhum nunca casa (vazio não é igual a vazio) */
    B = blingFalso(); L = peca(B);
    const V = B.add(33, 'PROD-V', { gtin: '', gtinEmbalagem: null }); B.porEan = () => [V];
    assert.ok(/não encontrado/.test((await L.acharProduto(EAN)).erro));

    /* DOIS produtos com o mesmo EAN (acontece neste catálogo): não dá pra saber qual — recusa dizendo quais */
    B = blingFalso(); L = peca(B);
    B.add(40, 'DUP-1', { gtin: EAN }); B.add(41, 'DUP-2', { gtin: EAN }); B.saldo['40'] = 5;
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, r.ean_repetido, /está em mais de um produto no Bling \(DUP-1, DUP-2\)/.test(r.erro)], [undefined, true, true], JSON.stringify(r));
    r = await L.saida({ sku: EAN, quantidade: 1, depositoId: 9 });
    assert.deepStrictEqual([r.ok, /mais de um produto/.test(r.erro), B.lancados.length], [false, true, 0], 'EAN repetido: nada lançado');
    /* …mas dois devolvidos e só UM com o EAN no cadastro: é esse */
    B = blingFalso(); L = peca(B);
    const C1 = B.add(42, 'CERTO', { gtin: EAN }), C2 = B.add(43, 'VIZINHO', { gtin: OUTRO_EAN }); B.porEan = () => [C2, C1];
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto.id, r.via], [42, 'ean'], 'o primeiro da lista NÃO é o critério: é o que tem o EAN');
    /* o mesmo produto duas vezes na resposta é um só */
    B = blingFalso(); L = peca(B);
    const U = B.add(44, 'UNICO', { gtin: EAN }); B.porEan = () => [U, U];
    assert.strictEqual((await L.acharProduto(EAN)).produto.id, 44);

    /* a página da busca por EAN veio CHEIA: pode haver mais — não dá pra garantir que é o único; nem lê cadastro */
    B = blingFalso(); L = peca(B);
    for (let i = 0; i < 5; i++) B.add(50 + i, 'CHEIA-' + i, { gtin: i === 0 ? EAN : OUTRO_EAN });
    B.porEan = () => B.lista;
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, r.incompleta, /devolveu 5 produtos ou mais/.test(r.erro), B.cadastros().length], [undefined, true, true, 0], JSON.stringify(r));

    /* não deu pra LER o cadastro de um candidato: não sei se ele tem o EAN — "a busca falhou", nunca "não encontrado" nem o outro */
    B = blingFalso(); L = peca(B);
    B.add(60, 'LE-1', { gtin: EAN }); B.add(61, 'LE-2', { gtin: EAN }); B.semCadastro.add('61');
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, /não consegui ler no Bling o cadastro do produto LE-2 .*HTTP 503.*a busca falhou/.test(r.erro)], [undefined, true], JSON.stringify(r));
    /* a busca por EAN falhou: idem */
    B = blingFalso(); L = peca(B); B.eanStatus = 500;
    assert.ok(/não consegui consultar o Bling pelo EAN .*HTTP 500.*a busca falhou/.test((await L.acharProduto(EAN)).erro));

    /* o produto do EAN tem um código que, na busca por código, leva a OUTRO cadastro (código repetido): não uso */
    B = blingFalso(); L = peca(B);
    B.add(70, 'REPETIDO', { gtin: OUTRO_EAN }); const D = B.add(71, 'REPETIDO', { gtin: EAN }); B.porEan = () => [D];
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, /é do produto REPETIDO \(id 71\), mas esse código aponta pra OUTRO cadastro no Bling \(id 70\)/.test(r.erro)], [undefined, true], JSON.stringify(r));
    /* produto do EAN sem código no cadastro: não há como reconferir — não encontrado */
    B = blingFalso(); L = peca(B);
    const S = B.add(72, '', { gtin: EAN }); B.porEan = () => [S];
    assert.ok(/não encontrado/.test((await L.acharProduto(EAN)).erro));
    /* a reconferência é SÓ pelo código: o produto do EAN cujo código é outro número (que não se acha como código) não manda
       procurar por EAN de novo */
    B = blingFalso(); L = peca(B);
    const N = { id: 73, codigo: OUTRO_EAN, gtin: EAN, formato: 'S' };   /* existe pelo id, mas a busca por código não devolve */
    B.porEan = () => [N]; const getDeAntes = B.get;
    B.get = async (p) => (p === '/produtos/73' ? (B.gets.push(p), { ok: true, status: 200, data: { data: N } }) : getDeAntes(p));
    L = peca(B);
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, /não encontrado/.test(r.erro), B.buscasEan().length], [undefined, true, 1], 'uma busca por EAN só: ' + JSON.stringify(B.gets));
    /* `soCodigo`: quem só quer o código exato não vai ao EAN */
    B = blingFalso(); L = peca(B); B.add(74, 'PROD-K', { gtin: EAN });
    r = await L.acharProduto(EAN, undefined, { soCodigo: true });
    assert.deepStrictEqual([r.produto, B.buscasEan().length], [undefined, 0]);

    /* A BUSCA DE CÓDIGO CORTADA NOS 500: as 5 páginas cheias sem o código exato — INCOMPLETA (o produto pode estar na 6ª). Não é
       "não encontrado", não cai no EAN, e nada é lançado */
    for (const alvo of ['PARAF', EAN]) {
      B = blingFalso(); L = peca(B);
      for (let i = 0; i < 500; i++) B.add(1000 + i, alvo + '-' + i);
      B.add(9000, alvo, { gtin: EAN });   /* o exato existe — na página 6 */
      B.add(9001, 'OUTRO-COM-EAN', { gtin: EAN });
      r = await L.acharProduto(alvo);
      assert.deepStrictEqual([r.produto, r.incompleta, /passou de 500 produtos parecidos sem chegar ao código exato — busca incompleta/.test(r.erro), B.buscasEan().length, B.gets.length], [undefined, true, true, 0, 5], alvo + ': ' + JSON.stringify(r));
      r = await L.entrada({ sku: alvo, quantidade: 1, depositoId: 9 });
      assert.deepStrictEqual([r.ok, /busca incompleta/.test(r.erro), B.lancados.length], [false, true, 0]);
    }
    /* 4 páginas cheias e a 5ª com o exato: acha (o teto é de páginas VISTAS sem achar) */
    B = blingFalso(); L = peca(B);
    for (let i = 0; i < 450; i++) B.add(2000 + i, 'ARR-' + i);
    B.add(2999, 'ARR');
    assert.deepStrictEqual([(await L.acharProduto('ARR')).produto.id, B.gets.length], [2999, 5]);
    /* 4 páginas cheias e a 5ª pela metade, SEM o exato: a busca foi até o fim — aí sim "não encontrado" (não é incompleta) */
    B = blingFalso(); L = peca(B);
    for (let i = 0; i < 420; i++) B.add(3000 + i, 'FIM-' + i);
    r = await L.acharProduto('FIM');
    assert.deepStrictEqual([r.incompleta, /não encontrado no Bling/.test(r.erro), B.gets.length], [undefined, true, 5], JSON.stringify(r));
    /* o produto do EAN cuja reconferência pelo código é CORTADA nos 500: incompleta — não "não encontrado" */
    B = blingFalso(); L = peca(B);
    for (let i = 0; i < 500; i++) B.add(4000 + i, 'COD-' + i);
    const RC = B.add(4999, 'COD', { gtin: EAN }); B.porEan = () => [RC];
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, r.incompleta, /busca pelo código COD .*busca incompleta/.test(r.erro)], [undefined, true, true], JSON.stringify(r));
    /* …e a reconferência que FALHA (o Bling não respondeu a busca do código do produto do EAN): "a busca falhou" — não "não encontrado" */
    B = blingFalso(); L = peca(B);
    B.add(4500, 'RECONF', { gtin: EAN }); B.codigoFalhaDe = 'RECONF';
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([r.produto, r.falhou, /pra achar RECONF \(HTTP 429\) — a busca falhou/.test(r.erro)], [undefined, true, true], JSON.stringify(r));
    /* um "EAN" só de zeros não casa com o cadastro que não tem EAN (vazio não é igual a vazio) */
    B = blingFalso(); L = peca(B);
    const SE = B.add(5000, 'SEM-EAN', { gtin: '', gtinEmbalagem: '0000000000000' }); B.porEan = () => [SE];
    assert.ok(/não encontrado/.test((await L.acharProduto('0000000000000')).erro));
    /* a consulta de código que FALHA continua sendo "a busca falhou" (e não vai ao EAN) */
    B = blingFalso(); L = peca(B); B.codigoFalha = 401;
    r = await L.acharProduto(EAN);
    assert.deepStrictEqual([/HTTP 401.*a busca falhou/.test(r.erro), B.buscasEan().length], [true, 0]);
  }

  /* ═══ B — a gravação é no produto do cálculo ═══ */
  { let B = blingFalso(), L = peca(B), r;
    B.add(80, 'GRAVA-1', { gtin: EAN }); B.saldo['80'] = 10;
    r = await L.saida({ sku: 'GRAVA-1', quantidade: 2, depositoId: 9, produtoId: '80' });
    assert.deepStrictEqual([r.ok, r.produto_id, B.saldo['80']], [true, 80, 8], 'o mesmo id (texto ou número): grava');
    r = await L.entrada({ sku: 'GRAVA-1', quantidade: 1, depositoId: 9, produtoId: 80 });
    assert.deepStrictEqual([r.ok, B.saldo['80'], B.lancados.length], [true, 9, 2]);
    /* o código hoje leva a OUTRO cadastro (o produto foi recriado, o SKU mudou de dono): a diferença era do id antigo — não lança */
    for (const escrever of ['saida', 'entrada']) {
      r = await L[escrever]({ sku: 'GRAVA-1', quantidade: 3, depositoId: 9, produtoId: '79' });
      assert.deepStrictEqual([r.ok, r.ambiguo, r.erro, B.lancados.length, B.saldo['80']],
        [false, undefined, 'o código GRAVA-1 leva hoje a outro produto no Bling (id 80), mas a diferença foi calculada com o saldo do id 79 — nada foi lançado; atualize e confira', 2, 9], escrever + ': ' + JSON.stringify(r));
    }
    /* pela leitura de EAN: só no MESMO id do cálculo */
    r = await L.saida({ sku: EAN, quantidade: 1, depositoId: 9, produtoId: '80' });
    assert.deepStrictEqual([r.ok, B.saldo['80']], [true, 8], 'achado pelo EAN e é o produto do cálculo: grava');
    r = await L.saida({ sku: EAN, quantidade: 1, depositoId: 9, produtoId: '55' });
    assert.deepStrictEqual([r.ok, /leva hoje a outro produto no Bling \(id 80, achado pelo EAN\).*saldo do id 55/.test(r.erro), B.saldo['80']], [false, true, 8], JSON.stringify(r));
    /* sem o id do cálculo (quem lança sem ter lido saldo — o app de lançar estoque): vale o achado, como sempre */
    for (const semId of [undefined, null, '']) {
      const antes = B.lancados.length;
      r = await L.entrada({ sku: 'GRAVA-1', quantidade: 1, depositoId: 9, produtoId: semId });
      assert.deepStrictEqual([r.ok, B.lancados.length], [true, antes + 1], 'sem produtoId (' + JSON.stringify(semId) + ')');
    }
  }

  /* ═══ C — a foto guarda de qual cadastro é o saldo ═══ */
  { const est = GE.criar({ arquivo: path.join(tmp, 'c', 'galpao-estoque.json') });
    const conta = (end, sku, qtd, ref) => { const r = est.definir({ endereco: end, sku, qtd, quem: 'joao', agora: T0 }); assert.ok(r.ok, JSON.stringify(r)); if (ref) est.referencia(Object.assign({ sku, id: r.referencia.id }, ref)); return r; };
    const refs = (sku) => est.resumo().produtos.find((p) => p.chave === sku).refs;
    conta('A-01-01-01', 'FOTO', 5, { bling: 7, deposito: '555', produto_id: 41 });
    assert.deepStrictEqual([refs('FOTO')[0].bling, refs('FOTO')[0].produto_id], [7, '41'], 'o id do cadastro fica na foto, como texto');
    conta('A-01-01-02', 'FOTO', 2, { bling: 7, deposito: '555', produto_id: 'abc' });
    conta('A-01-02-01', 'FOTO', 1, { bling: 7, deposito: '555' });
    assert.deepStrictEqual(refs('FOTO').map((r) => [r.endereco, 'produto_id' in r]), [['A-01-01-01', true], ['A-01-01-02', false], ['A-01-02-01', false]], 'id que não é número não entra; sem id fica sem');
    conta('A-01-02-02', 'SEMSALDO', 1, { erro: 'o Bling não respondeu', produto_id: 9 });
    assert.strictEqual('produto_id' in refs('SEMSALDO')[0], false, 'foto sem saldo não guarda cadastro (não há base nenhuma ali)');
    /* a base da diferença (referenciaDe): o id comum das fotos; as de antes (sem id) não atrapalham; ids DIFERENTES não são base */
    const p = (rs) => ({ refs: rs });
    assert.deepStrictEqual(R.referenciaDe(p(refs('FOTO')), '555'), { ok: true, bling: 7, em: new Date(T0).toISOString(), fila: { atendido: 0, aguardando: 0, incompleto: false }, id: '41' });
    assert.strictEqual(R.referenciaDe(p([{ endereco: 'X', em: 'a', bling: 3 }]), '555').id, null, 'foto de antes desta versão: base válida, sem id');
    const dif = R.referenciaDe(p([{ endereco: 'A-01-01-01', em: 'a', bling: 3, produto_id: '41' }, { endereco: 'B-02-01-01', em: 'b', bling: 3, produto_id: '99' }]), '555');
    assert.deepStrictEqual(dif, { ok: false, motivo: 'as contagens deste produto leram o saldo de cadastros DIFERENTES do Bling (ids 41 e 99) — reconte — B-02-01-01' });
    /* juntar no destino do Mover: mesmo saldo e mesmo cadastro (ou um deles sem dizer) continua uma referência só, com o id;
       cadastros DIFERENTES viram "misto" (o admin só aprova um a um) */
    conta('B-01-01-01', 'JUNTA', 4, { bling: 9, deposito: '555', produto_id: 77 });
    conta('B-01-01-02', 'JUNTA', 3, { bling: 9, deposito: '555' });
    conta('B-01-02-01', 'JUNTA', 2, { bling: 9, deposito: '555', produto_id: 78 });
    assert.ok(est.mover({ de: 'B-01-01-01', para: 'B-01-01-02', sku: 'JUNTA', agora: T0 + 1 }).ok);
    let j = refs('JUNTA').find((r) => r.endereco === 'B-01-01-02');
    assert.deepStrictEqual([j.bling, j.misto, j.produto_id], [9, undefined, '77'], 'a que não dizia o cadastro junta com a que diz — e passa a dizer: ' + JSON.stringify(j));
    assert.ok(est.mover({ de: 'B-01-02-01', para: 'B-01-01-02', sku: 'JUNTA', agora: T0 + 2 }).ok);
    j = refs('JUNTA').find((r) => r.endereco === 'B-01-01-02');
    assert.deepStrictEqual([j.misto, j.bling], [true, null], 'mesmo saldo, cadastros DIFERENTES: não é a mesma referência');
  }

  /* ═══ D — a aprovação, nas três empresas ═══ */
  const ENV = 'TESTE_A008_DEPOSITO_GERAL';
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const P = '/' + pasta, cache = path.join(tmp, 'd-' + pasta), B = blingFalso(), relogio = { t: T0 };
    process.env[ENV] = '555';
    const ctx = {
      prefixo: P, marca: require(path.join(raiz, pasta, 'painel-marca.js')), CACHE_DIR: cache, envDeposito: ENV,
      readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'adm' ? { nome: 'diego' } : null),
      json: (res, st, obj) => { res.st = st; res.o = obj; }, ehAdmin: (n) => n === 'diego', lerAdmins: () => ['diego'],
      blingGet: B.get, blingWrite: B.write, PAUSA_MS: 0, sleep: async () => {}, agora: () => relogio.t, blingPrazoMs: 2000,
      filaDe: async () => ({ atendido: 0, aguardando: 0, pedidos: 0 }),
    };
    const h = R.criar(ctx);
    const chama = async (method, caminho, corpo) => { const res = { writeHead(st) { this.st = st; }, end() {} }; await h({ headers: { cookie: 'adm' }, corpo }, res, new URL('http://x' + caminho), method); return res; };
    const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    const conta = (end, sku, qtd, o) => {
      const r = est.definir({ endereco: end, sku, qtd, produto: o.produto, quem: 'joao', agora: T0 - 5e5 });
      assert.ok(r.ok, JSON.stringify(r));
      if (o.ref) est.referencia(Object.assign({ sku, id: r.referencia.id, deposito: '555' }, o.ref));
    };
    const aplicar = async (item) => (await chama('POST', P + '/galpao-aprovar-aplicar', { itens: [item] })).o.itens[0];
    const trocarDono = (codigo, idNovo) => { const x = B.lista.find((y) => y.codigo === codigo); x.codigo = codigo + '-ANTIGO'; B.add(idNovo, codigo); B.saldo[String(idNovo)] = 500; };

    /* 1. pelo Bling de AGORA (contagem sem foto), com o id guardado na contagem: o saldo é do id 201; o código passou pro 901 */
    B.add(201, 'AGORA-1'); B.saldo['201'] = 10;
    conta('A-01-01-01', 'agora-1', 12, { produto: { id: 201 } });
    trocarDono('AGORA-1', 901);
    let r = await aplicar({ chave: 'AGORA-1', contado: 12, bling: 10, base: 'agora', um_a_um: true });
    assert.deepStrictEqual([r.ok, r.ambiguo, /o código agora-1 leva hoje a outro produto no Bling \(id 901\).*saldo do id 201 — nada foi lançado/.test(r.erro), B.lancados.length, B.saldo['901'], B.saldo['201']],
      [false, undefined, true, 0, 500, 10], pasta + ' (agora): ' + JSON.stringify(r));

    /* 2. pela FOTO, com o id guardado na contagem (a foto de antes desta versão não diz o cadastro — leu por ele) */
    B.add(202, 'FOTO-2'); B.saldo['202'] = 20;
    conta('A-01-01-02', 'foto-2', 17, { produto: { id: 202 }, ref: { bling: 20 } });
    trocarDono('FOTO-2', 902);
    r = await aplicar({ chave: 'FOTO-2', contado: 17, bling: 20, base: 'contagem' });
    assert.deepStrictEqual([r.ok, /leva hoje a outro produto no Bling \(id 902\).*saldo do id 202/.test(r.erro), B.lancados.length, B.saldo['902']], [false, true, 0, 500], pasta + ' (foto, id da contagem): ' + JSON.stringify(r));

    /* 3. pela FOTO que guardou o cadastro (contagem SEM id: a foto achou pelo código naquela hora — id 203) */
    B.add(203, 'FOTO-3'); B.saldo['203'] = 8;
    conta('A-01-02-01', 'foto-3', 5, { produto: {}, ref: { bling: 8, produto_id: 203 } });
    trocarDono('FOTO-3', 903);
    r = await aplicar({ chave: 'FOTO-3', contado: 5, bling: 8, base: 'contagem' });
    assert.deepStrictEqual([r.ok, /leva hoje a outro produto no Bling \(id 903\).*saldo do id 203/.test(r.erro), B.lancados.length, B.saldo['903']], [false, true, 0, 500], pasta + ' (foto com o cadastro): ' + JSON.stringify(r));
    /* …e o que foi recusado continua PENDENTE na lista (não virou aprovado nem "confira") */
    const lista = (await chama('GET', P + '/galpao-aprovar-lista')).o;
    assert.deepStrictEqual([lista.produtos.map((p) => p.chave).sort(), lista.aprovados.length], [['AGORA-1', 'FOTO-2', 'FOTO-3'], 0]);

    /* 4. o de sempre: o código leva ao MESMO cadastro — lança a diferença nele (pelas duas bases, e a foto com o cadastro) */
    B.add(204, 'CERTO-4'); B.saldo['204'] = 10;
    conta('B-01-01-01', 'certo-4', 13, { produto: {}, ref: { bling: 10, produto_id: 204 } });
    r = await aplicar({ chave: 'CERTO-4', contado: 13, bling: 10, base: 'contagem' });
    assert.deepStrictEqual([r.ok, r.delta, r.operacao, B.saldo['204']], [true, 3, 'E', 13], pasta + ': ' + JSON.stringify(r));
    B.add(205, 'CERTO-5'); B.saldo['205'] = 6;
    conta('B-01-01-02', 'certo-5', 4, { produto: { id: 205 } });
    r = await aplicar({ chave: 'CERTO-5', contado: 4, bling: 6, base: 'agora', um_a_um: true });
    assert.deepStrictEqual([r.ok, r.delta, r.operacao, B.saldo['205']], [true, -2, 'S', 4], pasta + ': ' + JSON.stringify(r));
    /* a foto de antes desta versão, de contagem sem id (não há como dizer o cadastro): vale o achado pelo código, como sempre */
    B.add(206, 'VELHA-6'); B.saldo['206'] = 3;
    conta('B-01-02-01', 'velha-6', 5, { produto: {}, ref: { bling: 3 } });
    r = await aplicar({ chave: 'VELHA-6', contado: 5, bling: 3, base: 'contagem' });
    assert.deepStrictEqual([r.ok, r.delta, B.saldo['206'], B.lancados.map((l) => l.corpo.produto.id)], [true, 2, 5, [204, 205, 206]], pasta + ': ' + JSON.stringify(r));
    /* 5. quando a busca NÃO acha e não é um "não existe" limpo, a tela diz o porquê (não "produto não achado"): a busca de código
       cortada nos 500 e o EAN em dois produtos — na lista e ao aprovar, sem lançar; o "não existe" de verdade continua o de sempre */
    for (let i = 0; i < 500; i++) B.add(7000 + i, 'MUITOS-' + i);
    conta('C-01-01-01', 'muitos', 3, { produto: {} });
    B.add(8001, 'DUPL-1', { gtin: EAN }); B.add(8002, 'DUPL-2', { gtin: EAN });
    conta('C-01-01-02', EAN, 2, { produto: {} });
    conta('C-01-02-01', 'nao-existe', 1, { produto: {} });
    const antes = B.lancados.length;
    const l5 = (await chama('GET', P + '/galpao-aprovar-lista')).o, por = (k) => l5.produtos.find((x) => x.chave === k);
    assert.ok(/busca pelo código muitos .*busca incompleta, o produto pode existir — sem o número não há diferença pra aprovar$/.test(por('MUITOS').bloqueio), pasta + ': ' + por('MUITOS').bloqueio);
    assert.ok(/está em mais de um produto no Bling \(DUPL-1, DUPL-2\).* — sem o número não há diferença pra aprovar$/.test(por(EAN).bloqueio), pasta + ': ' + por(EAN).bloqueio);
    assert.strictEqual(por('NAO-EXISTE').bloqueio, 'produto não achado no Bling pelo código — sem o número não há diferença pra aprovar');
    r = await aplicar({ chave: 'MUITOS', contado: 3, bling: 0, base: 'agora', um_a_um: true });
    assert.deepStrictEqual([r.ok, /busca incompleta/.test(r.erro)], [false, true], pasta + ': ' + JSON.stringify(r));
    r = await aplicar({ chave: EAN, contado: 2, bling: 0, base: 'agora', um_a_um: true });
    assert.deepStrictEqual([r.ok, /mais de um produto/.test(r.erro)], [false, true], pasta + ': ' + JSON.stringify(r));
    r = await aplicar({ chave: 'NAO-EXISTE', contado: 1, bling: 0, base: 'agora', um_a_um: true });
    assert.deepStrictEqual([r.ok, r.erro, B.lancados.length], [false, 'produto não achado no Bling pelo código nao-existe', antes], pasta + ': ' + JSON.stringify(r));
    /* …e o motivo não fica grudado: o produto passou a existir (o código exato apareceu) — some o aviso */
    B.add(8500, 'MUITOS'); B.lista.unshift(B.lista.pop()); B.saldo['8500'] = 3;
    assert.strictEqual(((await chama('GET', P + '/galpao-aprovar-lista')).o.produtos.find((x) => x.chave === 'MUITOS') || {}).bloqueio, null, pasta + ': achou depois');
    /* …nem depois que o motivo deixa de valer: os dois cadastros do EAN saíram do Bling — agora é o "não existe" de sempre */
    B.lista = B.lista.filter((x) => x.codigo !== 'DUPL-1' && x.codigo !== 'DUPL-2');
    assert.strictEqual((await chama('GET', P + '/galpao-aprovar-lista')).o.produtos.find((x) => x.chave === EAN).bloqueio, 'produto não achado no Bling pelo código — sem o número não há diferença pra aprovar', pasta + ': o porquê velho não fica');
    delete process.env[ENV];
  }

  _fim = true;
  console.log('ok — estoque no produto certo (A008): código exato ou busca incompleta; EAN só com UM produto que tem esse EAN no cadastro; a gravação só no cadastro do cálculo; a foto guarda o cadastro; a aprovação recusa o código que mudou de dono — nas três');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
