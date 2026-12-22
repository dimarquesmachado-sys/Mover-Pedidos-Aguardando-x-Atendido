'use strict';
/* scripts/teste-galpao-volume-separacao.js — 22/12/2026 — 📦 A SEPARAÇÃO DO PRODUTO EM MAIS DE UM VOLUME (docs/PRODUTO-VOLUMES.md).
   O dono (22/12), perguntado o que a lista de separação faz com o produto de 2 caixas: "Mandar buscar as 2 caixas (Recomendado)".
   Tudo com o código de PRODUÇÃO:
     A  lib/galpao-volume › itensComCaixas: a linha a mais de cada caixa 2+ (o kit pelos componentes; "não sei" não inventa);
     B  as rotas da separação (lib/checkout/rotas-galpao-separacao) sobre a lista (lib/galpao-separacao) e a contagem
        (lib/galpao-estoque): a lista manda buscar cada caixa na posição DELA, o bipe é o da etiqueta DELA, a baixa é na linha DELA;
        a lista só fecha com as duas; a caixa 2 que ninguém contou fica "sem posição" (não some);
     C  o registro dos volumes que não lê: a lista sai sem a caixa 2 e AVISA (a separação não para);
     D  a tela diz o aviso. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vol-sep-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GVOL = require('../lib/galpao-volume');
const VOL = require('../lib/produto-volumes');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  /* ═══ A — os itens com as caixas ═══ */
  const dA = path.join(tmp, 'a'); fs.mkdirSync(dA, { recursive: true });
  VOL.marcar(dA, 'GH1T', 2, 'Diego', 1); VOL.marcar(dA, 'TRIO', 3, 'Diego', 1); VOL.marcar(dA, 'UMSO', 1, 'Diego', 1);
  const itens = [{ sku: 'GH1T', ean: '789', descricao: 'Guincho', qtd: 2, dim: { l: 1 } }, { sku: 'P1', ean: '111', descricao: 'Parafuso', qtd: 5, dim: null }, { sku: 'trio', ean: '', descricao: '', qtd: 1, dim: null }, { sku: 'UMSO', qtd: 4 }, { sku: '(sem SKU)', qtd: 1 }];
  let c = GVOL.itensComCaixas(dA, itens);
  assert.deepStrictEqual(c, { itens: [itens[0], { sku: 'GH1T-parte2', ean: '', descricao: '📦 CAIXA 2/2 · Guincho', qtd: 2, dim: null, do_volume: 'GH1T' }, itens[1],
    itens[2], { sku: 'trio-parte2', ean: '', descricao: '📦 CAIXA 2/3 · trio', qtd: 1, dim: null, do_volume: 'trio' }, { sku: 'trio-parte3', ean: '', descricao: '📦 CAIXA 3/3 · trio', qtd: 1, dim: null, do_volume: 'trio' }, itens[3], itens[4]] },
    'cada caixa 2+ logo depois do produto, na mesma quantidade, SEM o EAN (é o da caixa 1) e sem a medida (é a do produto inteiro); o de 1 volume e o resto, como vieram');
  assert.strictEqual(c.itens[0], itens[0], 'o item do pedido não é mexido');
  assert.deepStrictEqual([GVOL.itensComCaixas(dA, []), GVOL.itensComCaixas(dA, null)], [{ itens: [] }, { itens: [] }]);
  fs.writeFileSync(VOL.arquivo(dA), 'x');
  c = GVOL.itensComCaixas(dA, itens);
  assert.deepStrictEqual([c.itens, typeof c.erro], [itens, 'string'], 'o registro que não lê: os itens como vieram e o erro — "não sei" não inventa caixa');

  /* ═══ B — a lista, o bipe e a baixa ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-22T13:00:00Z');
  const agora = () => (relogio += 1000);
  const dir = path.join(tmp, 'good'); fs.mkdirSync(dir, { recursive: true });
  VOL.marcar(dir, 'GH1T', 2, 'Diego', 1);
  let pedidos = [];
  const depois = [];
  const h = RS.criar({ prefixo: '/good', json, readBody: async (req) => req.corpo, validarSessao: (ck) => { const m = /u=([a-z]+)/.exec(ck || ''); return m ? { nome: m[1] } : null; },
    CACHE_DIR: dir, empresaId: 'good', agora, ehDefeito: () => false, erroDaPlanta: () => null,
    montarSeparacaoPorPedido: (mkt) => ({ ok: true, pedidos: pedidos.filter((p) => !mkt || p.marketplace === mkt) }),
    depoisDaSeparacao: async (o) => { depois.push(o.sku); return null; },
    contarNaPosicao: async () => ({ st: 500, corpo: { ok: false, erro: 'sem a contagem' } }),
    lerIndiceEan: () => ({ 7890000000011: { sku: 'GH1T', img: 'https://img/gh1t.jpg' }, 'sku:GH1T': { sku: 'GH1T', img: 'https://img/gh1t.jpg' } }),
    locCache: () => ({ GH1T: 'CORREDOR 7' }) });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'u=ana' }, corpo }, res, new URL('http://x/good' + rota), method); return res; };
  const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const contar = (end, sku, qtd) => assert.ok(est.definir({ endereco: end, sku, qtd, quem: 'conta', agora: agora() }).ok, end + ' ' + sku);
  const onde = (sku) => est.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
  contar('A-01-01-01', 'GH1T', 5); contar('A-01-02-01', 'GH1T-parte2', 4); contar('A-01-01-02', 'P1', 10);
  pedidos = [{ id: 501, numero: 'N501', marketplace: 'ml', itens: [{ sku: 'GH1T', ean: '7890000000011', descricao: 'Guincho', qtd: 2, dim: null }, { sku: 'P1', ean: '', descricao: 'Parafuso', qtd: 1, dim: null }] }];
  let r = await pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([r.st, r.corpo.ok, 'aviso_volumes' in r.corpo], [200, true, false], JSON.stringify(r.corpo).slice(0, 300));
  const id = r.corpo.lista.id;
  r = await pedir('GET', '/separar-lista?id=' + id);
  const linha = (sku) => r.corpo.lista.linhas.find((l) => l.sku === sku);
  assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.qtd, l.pegar.map((p) => p.endereco + ':' + p.qtd).join(' '), l.sem_posicao]).sort(),
    [['GH1T', 2, 'A-01-01-01:2', 0], ['GH1T-parte2', 2, 'A-01-02-01:2', 0], ['P1', 1, 'A-01-01-02:1', 0]], 'a lista: o GH1T na posição dele E a caixa 2 na posição DELA, as duas na quantidade do pedido');
  assert.deepStrictEqual([linha('GH1T-parte2').descricao, linha('GH1T-parte2').img, linha('GH1T-parte2').loc_bling, linha('GH1T-parte2').codigos, linha('GH1T-parte2').ean, linha('GH1T').codigos, linha('GH1T').img],
    ['📦 CAIXA 2/2 · Guincho', 'https://img/gh1t.jpg', 'CORREDOR 7', [], '', ['7890000000011'], 'https://img/gh1t.jpg'], 'a linha da caixa 2: o nome diz qual caixa, a foto e o local do Bling do PRODUTO — e nenhum EAN (só a etiqueta dela vale)');
  /* o bipe: a etiqueta da caixa 2 só vale na linha DELA; o EAN do produto não vale na caixa 2 */
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-02-01', sku: 'GH1T-parte2', lido: '7890000000011', qtd: 1, envio: 'env-cx2-ean01' });
  assert.deepStrictEqual([r.st, r.corpo.lido_errado, onde('GH1T-parte2')], [400, true, 'A-01-02-01:4'], 'o EAN (o da caixa 1) bipado na linha da caixa 2: recusado, nada sai');
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-01-01', sku: 'GH1T', lido: 'GH1T-parte2', qtd: 1, envio: 'env-cx1-errad' });
  assert.deepStrictEqual([r.st, r.corpo.lido_errado, onde('GH1T')], [400, true, 'A-01-01-01:5'], 'a etiqueta da caixa 2 bipada na linha do produto (a caixa 1): recusada');
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-01-01', sku: 'GH1T-parte2', lido: 'GH1T-parte2', qtd: 1, envio: 'env-cx2-posic' });
  assert.deepStrictEqual([r.st >= 400, onde('GH1T-parte2')], [true, 'A-01-02-01:4'], 'a caixa 2 na posição da caixa 1: a lista não mandou pegar ali — ' + JSON.stringify(r.corpo).slice(0, 160));
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-02-01', sku: 'GH1T-parte2', lido: 'gh1t-PARTE2', qtd: 2, envio: 'env-cx2-certo' });
  assert.deepStrictEqual([r.st, r.corpo.ok, onde('GH1T-parte2'), onde('GH1T'), r.corpo.lista.estado], [200, true, 'A-01-02-01:2', 'A-01-01-01:5', 'aberta'], 'a etiqueta da caixa 2 na posição dela: a baixa é na linha DELA (a caixa 1 não mexe) — e a lista continua aberta');
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-01-01', sku: 'GH1T', lido: '7890000000011', qtd: 2, envio: 'env-cx1-certo' });
  assert.deepStrictEqual([r.st, onde('GH1T'), r.corpo.lista.estado], [200, 'A-01-01-01:3', 'aberta']);
  r = await pedir('POST', '/separar-bipar', { id, endereco: 'A-01-01-02', sku: 'P1', lido: 'P1', qtd: 1, envio: 'env-p1-certo0' });
  assert.deepStrictEqual([r.st, r.corpo.lista.estado], [200, 'concluida'], 'pegou as duas caixas e o resto: a lista fecha');
  assert.deepStrictEqual(depois.slice().sort(), ['GH1T', 'GH1T-parte2', 'P1'], 'cada peça pega passa pelo "depois da separação" com o código da linha (a caixa não vai pro Bling: lib/checkout/rotas-galpao-local › escreverBling)');
  /* a caixa 2 que ninguém contou: fica "sem posição" na lista — não some, e a lista não fecha sem ela */
  pedidos = [{ id: 502, numero: 'N502', marketplace: 'ml', itens: [{ sku: 'GH1T', ean: '7890000000011', descricao: 'Guincho', qtd: 3, dim: null }] }];
  r = await pedir('POST', '/separar-criar', {});
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo).slice(0, 200));
  const id2 = r.corpo.lista.id;
  r = await pedir('GET', '/separar-lista?id=' + id2);
  assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.qtd, l.pegar.map((p) => p.endereco + ':' + p.qtd).join(' '), l.sem_posicao]).sort(),
    [['GH1T', 3, 'A-01-01-01:3', 0], ['GH1T-parte2', 3, 'A-01-02-01:2', 1]], 'pedem 3 e só há 2 caixas 2 contadas: 2 da posição e 1 "sem posição" — dito, não escondido');
  r = await pedir('POST', '/separar-bipar', { id: id2, endereco: 'A-01-01-01', sku: 'GH1T', lido: 'GH1T', qtd: 3, envio: 'env-502-cx1ok' });
  assert.deepStrictEqual([r.st, r.corpo.lista.estado], [200, 'aberta'], 'só a caixa 1 pega: a lista NÃO fecha');

  /* a TRAVA DA FINALIZAÇÃO do checkout (lib/galpao-separacao › separacaoDoPedido, com os itens do pedido como o checkout os vê — sem
     as caixas): o pedido cuja lista levou a caixa 2 só está separado com ELA pega; o 501 (as duas pegas) passa */
  { const { separacaoDoPedido } = require('../lib/galpao-separacao');
    const arq = path.join(dir, 'galpao-separacao.json');
    const s1 = separacaoDoPedido(arq, 501, [], [{ sku: 'GH1T', qtd: 2 }, { sku: 'P1', qtd: 1 }]);
    assert.deepStrictEqual([s1.ok, s1.separado, s1.falta], [true, true, []], 'o 501: as duas caixas e o resto pegos — separado: ' + JSON.stringify(s1));
    const s2 = separacaoDoPedido(arq, 502, [501], [{ sku: 'GH1T', qtd: 3 }]);
    assert.deepStrictEqual([s2.ok, s2.separado, s2.falta.map((f) => [f.sku, f.precisa, f.pego, f.mudou === true])], [true, false, [['GH1T-parte2', 3, 0, false]]], 'o 502: a caixa 1 pega e a caixa 2 não — NÃO está separado, e a falta diz a caixa 2 (sem "mudou": o pedido não mudou): ' + JSON.stringify(s2)); }

  /* o produto marcado como 2 volumes DEPOIS de o pedido já estar numa lista: a próxima lista criada leva a caixa 2 como a diferença
     do pedido (`mudou`), e a trava da finalização passa a esperar por ela */
  { const d2 = path.join(tmp, 'depois'); fs.mkdirSync(d2, { recursive: true });
    let fila = [{ id: 601, numero: 'N601', marketplace: 'ml', itens: [{ sku: 'DUO', ean: '', descricao: 'Duo', qtd: 1, dim: null }] }];
    const h2 = RS.criar({ prefixo: '/d', json, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'ana' }), CACHE_DIR: d2, empresaId: 'good', agora, ehDefeito: () => false, erroDaPlanta: () => null,
      montarSeparacaoPorPedido: () => ({ ok: true, pedidos: fila }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: { ok: false } }) });
    const p2 = async (rota, corpo) => { const res = {}; await h2({ headers: { cookie: 'x' }, corpo }, res, new URL('http://x/d' + rota), 'POST'); return res; };
    const e2 = GE.criar({ arquivo: path.join(d2, 'galpao-estoque.json') });
    assert.ok(e2.definir({ endereco: 'A-02-01-01', sku: 'DUO', qtd: 5, quem: 'c', agora: agora() }).ok && e2.definir({ endereco: 'A-02-02-01', sku: 'DUO-parte2', qtd: 5, quem: 'c', agora: agora() }).ok);
    let x = await p2('/separar-criar', {});
    assert.deepStrictEqual([x.st, x.corpo.lista.linhas.map((l) => l.sku)], [200, ['DUO']], 'antes de marcar: só o produto');
    VOL.marcar(d2, 'DUO', 2, 'Diego', 1);
    x = await p2('/separar-criar', {});
    assert.deepStrictEqual([x.st, x.corpo.lista.linhas.map((l) => [l.sku, l.qtd]), x.corpo.lista.pedidos.map((q) => [q.id, q.mudou])], [200, [['DUO-parte2', 1]], [['601', true]]], 'marcado depois: a próxima lista leva só a caixa 2 daquele pedido, como diferença');
    const tr = require('../lib/galpao-separacao').separacaoDoPedido(path.join(d2, 'galpao-separacao.json'), 601, [], [{ sku: 'DUO', qtd: 1 }]);
    assert.deepStrictEqual(tr.falta.map((f) => f.sku).sort(), ['DUO', 'DUO-parte2'], 'e a finalização espera as duas'); }

  /* ═══ C — o registro dos volumes que não lê ═══ */
  fs.writeFileSync(VOL.arquivo(dir), 'x');
  pedidos = [{ id: 503, numero: 'N503', marketplace: 'ml', itens: [{ sku: 'P1', ean: '', descricao: 'Parafuso', qtd: 1, dim: null }] }];
  r = await pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([r.st, r.corpo.ok, /SEM a caixa 2/.test(r.corpo.aviso_volumes), r.corpo.lista.produtos != null || Array.isArray(r.corpo.lista.linhas)], [200, true, true, true], 'os volumes não leram: a lista SAI (a separação não para) e a resposta avisa — ' + JSON.stringify(r.corpo).slice(0, 200));
  VOL.marcar(path.join(tmp, 'limpo'), 'X', 2, 'x', 1);
  fs.copyFileSync(VOL.arquivo(path.join(tmp, 'limpo')), VOL.arquivo(dir));

  /* ═══ D — a tela ═══ */
  const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'separar.html'), 'utf8');
  assert.ok(tela.includes("if (r.aviso_volumes) dizer('msgListas', r.aviso_volumes, 'alerta');") && tela.includes("textoDaOnda(r) + (r.aviso_volumes ? ' ' + r.aviso_volumes : '')"), 'a tela diz o aviso dos volumes (na lista e na onda)');
  const rotas = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-galpao-separacao.js'), 'utf8');
  assert.ok(rotas.includes('if (r.ok && fh.aviso_volumes) r.aviso_volumes = fh.aviso_volumes;'), 'a onda leva o aviso');
  _fim = true;
  console.log('ok — 📦 a separação do produto em mais de um volume: a lista manda buscar cada caixa na posição dela, o bipe é o da etiqueta dela, a baixa é na linha dela; "não sei" avisa e não para');
})().catch((e) => { console.error(e); process.exit(1); });
