'use strict';
/* scripts/teste-galpao-soltas-guardar.js — 📦+🧩 O 📥 GUARDAR DA PEÇA SOLTA JUNTO DAS CAIXAS FECHADAS (23/12/2026 — passo 6g4d do
   docs/NORTE-ESTOQUE-INTELIGENTE.md, D22). O dono: "se tiver caixa fechada embaixo e espaço disponível, pede pra colocar junto sim, é
   melhor"; no alto, não. Com o código de produção:
   A. a contagem (lib/galpao-estoque › guardar, `junto`): a peça solta que chega na posição só de caixas fechadas — embaixo, a marca
      das caixas fica e as que chegam viram `soltas`; no alto, não entra (nada muda); sem saber a zona, como sempre; a caixa inteira,
      a posição de peça solta, a que já tem soltas, a master sem as peças por caixa e a repetição do envio continuam como eram.
   B. a rota (lib/checkout/rotas-galpao-entradas › POST /guardar-posicao): a zona é a do SERVIDOR (lib/galpao-esforco) — o chão guarda
      junto e diz as soltas na resposta; o alto responde 409 `alto`, nada guardado, a nota como estava.
   C. a sugestão (lib/checkout/rotas-galpao-local › GET /localizacao-guardar-onde): o caso do dono — o produto em caixa fechada embaixo →
      a 1ª sugestão da peça solta é a posição dele ("junto das 📦 caixas fechadas"); o lugar que sobra é o que as caixas deixam, pela
      medida da PEÇA (sem ela: "confira se cabe", nunca um número), menos as soltas que já estão lá; cheia de caixas, não cabe (dito); em
      caixa fechada no alto → posição nova embaixo, e o porquê dito. O detalhe de /localizacao-casas leva as soltas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-soltas-guardar-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const W = require('../lib/galpao-guardar-onde');
const R = require('../lib/checkout/rotas-galpao-local');
const RE = require('../lib/checkout/rotas-galpao-entradas');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let AG = Date.UTC(2026, 11, 23, 15, 0, 0);
const agora = () => (AG += 1000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
const CX = { l: 40, a: 30, p: 30 };

(async () => {
  /* ═══ A — a contagem ═══ */
  { const arq = path.join(tmp, 'a.json'), e = GE.criar({ arquivo: arq });
    const item = (end) => { const it = JSON.parse(fs.readFileSync(arq, 'utf8')).itens[end].KJDD; return [it.qtd, it.master, it.por_caixa, it.soltas, it.medida]; };
    let n = 0;
    const g = (o) => e.guardar(Object.assign({ endereco: 'B-08-01-01', sku: 'KJDD', qtd: 1, envio: 'gua-' + String(++n).padStart(7, '0'), nota: 'N1', quem: 'lucas', agora: agora() }, o));
    ok(e.definir({ endereco: 'B-08-01-01', sku: 'KJDD', qtd: 164, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    /* embaixo: a peça solta entra JUNTO — a marca das caixas, as peças por caixa e a medida ficam */
    let r = ok(g({ junto: true }));
    assert.deepStrictEqual([r.guardado, r.de, r.item.qtd, r.item.master, r.item.por_caixa, r.item.soltas, r.item.medida, 'junto' in r.item], [1, 164, 165, true, 4, 1, CX, false], 'embaixo: 41 caixas de 4 + 1 solta');
    assert.deepStrictEqual(item('B-08-01-01'), [165, true, 4, 1, CX]);
    /* mais uma solta (a posição já tem soltas: soma, com ou sem dizer a zona) e uma caixa inteira (não mexe nas soltas) */
    ok(g({ junto: true, qtd: 2 })); ok(g({ qtd: 1 })); ok(g({ junto: true, qtd: 8 }));
    assert.deepStrictEqual(item('B-08-01-01'), [176, true, 4, 4, CX], '164 + 1 + 2 + 1 soltas + 2 caixas: 43 caixas de 4 + 4 soltas');
    /* a repetição do envio: o de antes, sem somar */
    r = ok(e.guardar({ endereco: 'B-08-01-01', sku: 'KJDD', qtd: 8, envio: 'gua-' + String(n).padStart(7, '0'), nota: 'N1', quem: 'lucas', agora: agora(), junto: true }));
    assert.deepStrictEqual([r.repetido, item('B-08-01-01')[0]], [true, 176]);
    /* a separação continua tirando a solta primeiro (6g4c) */
    r = ok(e.separar({ endereco: 'B-08-01-01', sku: 'KJDD', qtd: 3, envio: 'sep-0000001', lista: 'L1', quem: 'lucas', agora: agora() }));
    assert.deepStrictEqual(item('B-08-01-01'), [173, true, 4, 1, CX]);
    /* NO ALTO: não entra — nada muda, e o porquê */
    ok(e.definir({ endereco: 'B-08-03-01', sku: 'KJDD', qtd: 40, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    const antes = fs.readFileSync(arq, 'utf8');
    r = g({ endereco: 'B-08-03-01', junto: false });
    assert.deepStrictEqual(r, { ok: false, alto: true, erro: 'em B-08-03-01 esse produto está em 📦 caixa fechada de 4, no alto — 1 não é caixa inteira, e peça solta não fica no alto: guarde embaixo (nada foi guardado)' });
    assert.strictEqual(g({ endereco: 'B-08-03-01', junto: false, qtd: 6 }).erro, 'em B-08-03-01 esse produto está em 📦 caixa fechada de 4, no alto — 6 não são caixa inteira, e peça solta não fica no alto: guarde embaixo (nada foi guardado)');
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'a recusa não muda a contagem');
    /* no alto, a caixa INTEIRA entra como sempre */
    ok(g({ endereco: 'B-08-03-01', junto: false, qtd: 8 }));
    assert.deepStrictEqual(item('B-08-03-01'), [48, true, 4, undefined, CX]);
    /* sem saber a zona: como sempre (a posição passa a valer como peça solta) */
    ok(e.definir({ endereco: 'B-09-01-01', sku: 'KJDD', qtd: 40, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    ok(g({ endereco: 'B-09-01-01' }));
    assert.deepStrictEqual(item('B-09-01-01').slice(0, 4), [41, false, undefined, undefined], 'sem a zona: a regra de sempre');
    /* o que não é a posição só de caixas fechadas não muda com `junto`: a de peça solta, a posição nova, a master sem as peças por caixa */
    ok(e.definir({ endereco: 'B-10-01-01', sku: 'KJDD', qtd: 5, master: false, quem: 'lucas', agora: agora() }));
    ok(g({ endereco: 'B-10-01-01', junto: true })); ok(g({ endereco: 'B-10-01-01', junto: false }));
    assert.deepStrictEqual(item('B-10-01-01').slice(0, 4), [7, false, undefined, undefined]);
    r = ok(g({ endereco: 'B-11-01-01', junto: true, qtd: 3 }));
    assert.deepStrictEqual(['master' in r.item, r.item.soltas], [false, undefined], 'a posição nova: pendente, sem soltas');
    ok(e.definir({ endereco: 'B-12-03-01', sku: 'KJDD', qtd: 40, master: true, quem: 'lucas', agora: agora() }));
    r = ok(g({ endereco: 'B-12-03-01', junto: false }));
    assert.deepStrictEqual([r.item.qtd, r.item.soltas], [41, undefined], 'a master sem as peças por caixa: não se sabe se é caixa inteira — como sempre');
  }

  /* ═══ o galpão das rotas: a rua A, prédios 02 e 03, níveis 1 a 3 (o 1 é o chão; 2 e 3, o alto), 2 lugares ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const Z = require('../lib/galpao-esforco').doGalpao().posicoes;
  assert.deepStrictEqual([W.ZONAS_BAIXO.includes(Z['A-03-01-01'].zona), W.ZONAS_ALTO.includes(Z['A-03-03-01'].zona)], [true, true], 'o cenário: o chão embaixo, o nível 3 no alto');

  /* ═══ B — a rota do 📥 Guardar: a zona é a do servidor ═══ */
  { const cache = path.join(tmp, 'b'); fs.mkdirSync(cache);
    const NOTA = { id: 31, numero: '031', serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-22 10:00:00', contato: { nome: 'FORNECEDOR' },
      itens: [{ codigo: 'KJDD', descricao: 'Kit', unidade: 'PC', quantidade: 50, cfop: '3101', gtin: null }] };
    const blingGet = async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: [{ id: 31, numero: '031', serie: 1, tipo: 0, situacao: 6, dataEmissao: NOTA.dataEmissao }] } }
      : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: NOTA } } : { ok: true, status: 200, data: { data: [] } });
    const rota = RE.criar({ prefixo: '/gira', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet,
      empresaId: 'gira', agora, souAdmin: () => false, marca: { NOME: 'Gira' }, depoisDaEntrada: async () => null, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      conferirPeso: async () => ({ passa: true }) });
    const pedir = async (metodo, caminho, corpo) => { const res = {}; await rota({ headers: { cookie: 'u=lucas' }, corpo }, res, new URL('http://x/gira' + caminho), metodo); return res; };
    await pedir('GET', '/guardar-notas'); ok(await rota.rodada());
    const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    const it = (end) => { const x = est.ondeEsta('KJDD').locais.find((l) => l.endereco === end); return x ? [x.qtd, x.master, x.por_caixa, x.soltas] : null; };
    const guardado = async () => (await pedir('GET', '/guardar-notas')).o.notas.find((x) => x.id === '31').itens[0].guardado;
    let n = 0;
    const g = (codigo, qtd) => pedir('POST', '/guardar-posicao', { nota: '31', item: 0, codigo, qtd, envio: 'gub-' + String(++n).padStart(7, '0') });
    ok(est.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 164, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    ok(est.definir({ endereco: 'A-03-03-01', sku: 'KJDD', qtd: 40, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    /* o chão: junto — e a resposta diz as soltas */
    let r = await g('A-03-01-01', 1);
    assert.deepStrictEqual([r.st, r.o.ok, r.o.guardado, r.o.na_posicao, r.o.soltas, r.o.por_caixa, it('A-03-01-01')], [200, true, 1, 165, 1, 4, [165, true, 4, 1]], JSON.stringify(r.o));
    /* a caixa inteira no chão: as soltas ficam */
    r = await g('A-03-01-01', 4);
    assert.deepStrictEqual([r.st, r.o.soltas, it('A-03-01-01')], [200, 1, [169, true, 4, 1]]);
    /* o alto: 409, nada guardado — a posição e a nota como estavam */
    const antes = await guardado();
    r = await g('A-03-03-01', 1);
    assert.deepStrictEqual([r.st, r.o], [409, { ok: false, alto: true, erro: 'em A-03-03-01 esse produto está em 📦 caixa fechada de 4, no alto — 1 não é caixa inteira, e peça solta não fica no alto: guarde embaixo (nada foi guardado)' }]);
    assert.deepStrictEqual([it('A-03-03-01'), await guardado(), antes], [[40, true, 4, undefined], 5, 5]);
    /* a caixa inteira no alto entra, sem soltas na resposta */
    r = await g('A-03-03-01', 4);
    assert.deepStrictEqual([r.st, 'soltas' in r.o, it('A-03-03-01')], [200, false, [44, true, 4, undefined]]);
    /* a altura que o servidor não sabe dizer (o mapa quebrado): guarda, dito como é — as caixas e a solta (01/01/2027, GW07: antes a marca da caixa caía) */
    const rota2 = RE.criar({ prefixo: '/gira', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cache, blingGet,
      empresaId: 'gira', agora, souAdmin: () => false, marca: { NOME: 'Gira' }, depoisDaEntrada: async () => null, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      conferirPeso: async () => ({ passa: true }), embaixoDe: () => { throw new Error('mapa'); } });
    { const res = {}; await rota2({ headers: { cookie: 'u=lucas' } }, res, new URL('http://x/gira/guardar-notas'), 'GET'); ok(await rota2.rodada());
      const res2 = {}; await rota2({ headers: { cookie: 'u=lucas' }, corpo: { nota: '31', item: 0, codigo: 'A-03-03-01', qtd: 1, envio: 'gub-9000001' } }, res2, new URL('http://x/gira/guardar-posicao'), 'POST');
      assert.deepStrictEqual([res2.st, it('A-03-03-01')[0], it('A-03-03-01')[1] === true, it('A-03-03-01')[3]], [200, 45, true, 1], JSON.stringify(res2.o)); }
  }

  /* ═══ C — a sugestão: o caso do dono (o produto em caixa fechada embaixo, chega 1 peça de devolução) ═══ */
  { const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
    const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') });
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 80, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    GE.criar({ arquivo: path.join(good, 'galpao-estoque.json') });
    fs.mkdirSync(good, { recursive: true });
    const pr = (extra) => Object.assign({ classe: 'C', visitas_dia: 0.1, pecas_dia: 1, pecas_visita_p95: 1, fluxo_cm3_dia: 200, volume_peca_cm3: 3600 }, extra || {});
    fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-23T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { KJDD: pr() } }));
    fs.writeFileSync(path.join(good, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-23T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: {} }));
    const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
      readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
      readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null), souAdmin: () => false,
      json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: viz });
    let vizinha = null;
    const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
    const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
    const pedir = async (qs) => { const res = {}; await hGira({ headers: { cookie: 'est' } }, res, new URL('http://x/girassol/localizacao-guardar-onde' + qs), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; };
    const s0 = (o) => o.solta.sugestoes[0];
    /* 1 peça solta: a 1ª sugestão é a posição das caixas fechadas dele, embaixo — sem a medida da peça, "confira se cabe" (nunca um número) */
    let o = await pedir('?sku=KJDD&qtd=1');
    assert.deepStrictEqual([o.divisao.solta.pecas, s0(o).codigo, s0(o).junto, s0(o).cabe_mais, s0(o).porque, o.solta.onde_esta],
      [1, 'A-03-01-01', true, null, '🟢 junto das 📦 caixas fechadas desse produto (80 lá) · sem medida: confira se cabe', undefined], JSON.stringify(o.solta));
    /* com as medidas do prédio e a da peça: o lugar que sobra é o que as 20 caixas deixam, em peças */
    assert.ok(require('../lib/galpao-medidas').salvar({ codigo: 'A-03', mudancas: [{ campo: 'altura', nivel: 2, valor: '150' }, { campo: 'altura', nivel: 3, valor: '300' }, { campo: 'altura', nivel: 4, valor: '450' }] }, 'teste', AG).ok);
    assert.ok(require('../lib/galpao-catalogo').importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['9100', 'KJDD', '20', '15', '15', 'Centímetro']], { quando: AG }).ok);
    o = await pedir('?sku=KJDD&qtd=1&quantas=5');
    const vazia = o.solta.sugestoes.find((x) => x.codigo === 'A-03-01-02');   /* (a vizinha do mesmo nível, vazia: o que cabe de peças na posição inteira) */
    assert.ok(vazia && Number.isInteger(vazia.cabe_mais) && vazia.cabe_mais > 0, JSON.stringify(o.solta.sugestoes));
    const GPAL = require('../lib/galpao-palete'), med = require('../lib/galpao-medidas').todas().medidas;
    const cabemCx = GPAL.capacidadeDoItem(med, 'A-03-01-01', { sku: 'KJDD', master: true }, { medida: CX }, undefined, null).caixas;
    assert.ok(cabemCx > 20, 'o cenário: cabem mais que as 20 caixas (' + cabemCx + ')');
    const sobra = Math.floor(vazia.cabe_mais * (1 - 20 / cabemCx));
    assert.ok(sobra > 0 && sobra < vazia.cabe_mais);
    assert.deepStrictEqual([s0(o).codigo, s0(o).junto, s0(o).cabe_mais, s0(o).porque], ['A-03-01-01', true, sobra, '🟢 junto das 📦 caixas fechadas desse produto (80 lá) · cabe mais ' + sobra], 'o que as caixas deixam, pela medida da peça');
    /* as soltas que já estão lá descontam (82 = 20 caixas + 2 soltas) */
    ok(eg.guardar({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 2, envio: 'guc-0000001', nota: 'N', quem: 'lucas', agora: agora(), junto: true }));
    o = await pedir('?sku=KJDD&qtd=1');
    assert.deepStrictEqual([s0(o).codigo, s0(o).cabe_mais, s0(o).porque], ['A-03-01-01', sobra - 2, '🟢 junto das 📦 caixas fechadas desse produto (82 lá) · cabe mais ' + (sobra - 2)]);
    /* o detalhe das casas leva as soltas (é o que a sugestão lê) */
    { const d = await hGira.atender('lucas', '/localizacao-casas', 'GET', { detalhe: '1', sku: 'KJDD' });
      assert.deepStrictEqual(d.corpo.itens['A-03-01-01'], [{ sku: 'KJDD', qtd: 82, master: true, por_caixa: 4, medida: CX, soltas: 2 }]); }
    /* cheia de caixas (as que cabem): não cabe mais — fora da sugestão, e dito */
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: cabemCx * 4, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    o = await pedir('?sku=KJDD&qtd=1');
    assert.deepStrictEqual([o.solta.sugestoes.some((x) => x.codigo === 'A-03-01-01'), o.solta.onde_esta], [false, [{ codigo: 'A-03-01-01', qtd: cabemCx * 4, motivo: 'pela medida, não cabe mais nenhuma peça lá' }]]);
    /* a caixa sem medida (nem a da posição, nem a do produto — outro produto, que nunca teve): não se sabe o que as caixas ocupam —
       "confira se cabe", mesmo com a medida da peça; e a que só tem a medida do PRODUTO (a última caixa conhecida) vale por ela */
    ok(eg.definir({ endereco: 'A-03-01-02', sku: 'SEMCX', qtd: 40, master: true, por_caixa: 4, quem: 'lucas', agora: agora() }));
    assert.ok(require('../lib/galpao-catalogo').importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['9100', 'KJDD', '20', '15', '15', 'Centímetro'], ['9101', 'SEMCX', '20', '15', '15', 'Centímetro']], { quando: AG }).ok);
    o = await pedir('?sku=SEMCX&qtd=1');
    assert.deepStrictEqual([s0(o).codigo, s0(o).junto, s0(o).cabe_mais, s0(o).porque], ['A-03-01-02', true, null, '🟢 junto das 📦 caixas fechadas desse produto (40 lá) · sem medida: confira se cabe'], JSON.stringify(s0(o)));
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 0, quem: 'lucas', agora: agora() }));
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 80, master: true, por_caixa: 4, quem: 'lucas', agora: agora() }));
    o = await pedir('?sku=KJDD&qtd=1');
    assert.deepStrictEqual([s0(o).codigo, s0(o).cabe_mais], ['A-03-01-01', sobra], 'a posição sem a 📏 da caixa: a última caixa conhecida do produto');
    /* em caixa fechada NO ALTO: posição nova embaixo, e o porquê dito */
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'KJDD', qtd: 0, quem: 'lucas', agora: agora() }));
    ok(eg.definir({ endereco: 'A-03-03-01', sku: 'KJDD', qtd: 40, master: true, por_caixa: 4, medida: CX, quem: 'lucas', agora: agora() }));
    o = await pedir('?sku=KJDD&qtd=1');
    assert.deepStrictEqual([W.ZONAS_BAIXO.includes(s0(o).zona), s0(o).junto, o.solta.sugestoes.some((x) => x.codigo === 'A-03-03-01'), o.solta.onde_esta.map((x) => [x.codigo, x.qtd, /^fica no alto \(.+\): peça solta só vai onde a separação pega sem escada$/u.test(x.motivo)])],
      [true, undefined, false, [['A-03-03-01', 40, true]]]);
  }

  _fim = true;
  console.log('ok — 📦+🧩 o 📥 Guardar da peça solta junto das caixas fechadas (6g4d): embaixo entra junto e fica a marca; no alto não entra; a sugestão manda pra posição das caixas dele embaixo, com o lugar que sobra');
})().catch((e) => { console.error(e); process.exit(1); });
