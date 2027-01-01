'use strict';
/* 16/12 — 📏 O RETRATO DO ESPAÇO (passo 6c do docs/NORTE-ESTOQUE-INTELIGENTE.md). O dono: "A ideia é ver os espaços no galpão e
   checar c cada produto, seja cxa master, caixa solta, e ate ambos juntos, e ate produtos misturados de diferentes SKUs"; e
   "Lembrando q os estoquistas ainda tao fazendo inventario. Entao pode ter mais coisa ainda pra se contar". Pelas peças de produção:
   a conta (lib/galpao-palete › retratoDoEspaco), a leitura de todas as posições (lib/galpao-estoque › porPosicao), a rota
   /localizacao-espaco (as duas empresas do galpão) e a aba 📏 Espaço dos 📊 Relatórios. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-retrato-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const PL = require('../lib/galpao-palete');
const GM = require('../lib/galpao-medidas');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-local');
const ESP = require('../lib/checkout/painel/relatorio-espaco-galpao');

const AG = Date.parse('2026-12-16T12:00:00Z');
const cap = (caixas, tem, extra) => Object.assign({ caixas, camadas: 1, por_camada: caixas, limitado_por: null, tem, fonte: 'posicao' }, extra || {});

(async () => {
  /* ═══ retratoDoEspaco ═══ */
  { const itens = [
      /* A-01: uma caixa só onde cabem 20 → 5%: mal usada */
      { endereco: 'A-01-01-01', sku: 'BALDE', nome: 'Balde', contado_em: '2026-12-15T10:00:00Z', capacidade: cap(20, 1) },
      /* A-02: CAIXA MASTER + PEÇA NA CAIXA DELA + OUTRO SKU juntos: 2/20 + 3/40 + 1/10 = 0,275 → não é mal usada */
      { endereco: 'A-01-02-01', sku: 'X', capacidade: cap(20, 2) }, { endereco: 'A-01-02-01', sku: 'Y', capacidade: cap(40, 3, { fonte: 'unidade' }) },
      { endereco: 'A-01-02-01', sku: 'Z', capacidade: cap(10, 1, { fonte: 'caixas' }) },
      /* A-03: os mesmos dois, com pouco: 1/20 + 1/40 = 0,075 → mal usada, a mais vazia vem primeiro? (não: a A-01 tem 0,05) */
      { endereco: 'A-01-03-01', sku: 'X', capacidade: cap(20, 1), contado_em: '2026-12-10T09:00:00Z' }, { endereco: 'A-01-03-01', sku: 'Y', capacidade: cap(40, 1, { fonte: 'unidade' }), contado_em: '2026-12-16T09:00:00Z' },
      /* A-04: um item sem a conta (sem medida) → a posição inteira sem conta, mesmo com o outro pouco */
      { endereco: 'A-01-04-01', sku: 'X', capacidade: cap(20, 1) }, { endereco: 'A-01-04-01', sku: 'W', capacidade: null },
      /* A-05: caixas de tamanhos diferentes */
      { endereco: 'A-01-05-01', sku: 'K', capacidade: { caixas: null, motivo: 'caixas_diferentes' } },
      /* A-06: sem saber quantas caixas (peças que não fecham) */
      { endereco: 'A-01-06-01', sku: 'K', capacidade: cap(20, null) },
      /* A-07: NÃO FECHA — tem 25 onde a conta diz 20 (e não é mal usada: 125%) */
      { endereco: 'A-01-07-01', sku: 'M', nome: 'Mesa', capacidade: cap(20, 25), contado_em: '2026-12-14T10:00:00Z' },
      /* A-08: em pé não cabe, deitada cabe 8 (D4: a conta já vem deitada): tem 1 → 1/8 = 12,5% (mal usada) */
      { endereco: 'A-01-08-01', sku: 'D', capacidade: cap(8, 1, { sentido: 'deitada', outro: { sentido: 'em_pe', caixas: 0, camadas: 0, por_camada: 10 } }) },
      /* A-09: não cabe nem deitada, com 2 caixas lá → não fecha (2 > 0) e sem conta (não cabe) */
      { endereco: 'A-01-09-01', sku: 'N', capacidade: cap(0, 2, { limitado_por: 'altura' }) },
      /* A-10: exatamente 20% → não é mal usada (abaixo de 20%) */
      { endereco: 'A-01-10-01', sku: 'Q', capacidade: cap(10, 2) },
      /* o da vizinha, carimbado */
      { endereco: 'B-01-01-01', sku: 'V', empresa: 'good', empresa_nome: 'GOOD Import', capacidade: cap(30, 3) },
      null, { sku: 'sem endereço', capacidade: cap(10, 1) }];
    const r = PL.retratoDoEspaco(itens);
    assert.strictEqual(r.limiar, 0.2);
    assert.strictEqual(r.vizinha_ok, true);
    assert.strictEqual(r.posicoes, 11, 'as posições com algo contado (o item sem endereço não entra)');
    assert.deepStrictEqual(r.sem_conta, { sem_medida: 1, caixas_diferentes: 1, sem_quantas: 1, nao_cabe: 1 }, JSON.stringify(r.sem_conta));
    assert.strictEqual(r.com_conta, 7);
    assert.deepStrictEqual(r.mal_usadas.map((p) => [p.endereco, p.ocupacao]), [['A-01-01-01', 0.05], ['A-01-03-01', 0.075], ['B-01-01-01', 0.1], ['A-01-08-01', 0.125]],
      'as mal usadas, da mais vazia: a caixa só, os SKUs misturados com pouco, a da vizinha e a deitada');
    assert.deepStrictEqual(r.mal_usadas[1].itens.map((l) => [l.sku, l.tem, l.cabem, l.fonte]), [['X', 1, 20, 'posicao'], ['Y', 1, 40, 'unidade']], 'cada produto: tem de cabem');
    assert.strictEqual(r.mal_usadas[1].contado_em, '2026-12-16T09:00:00Z', 'a contagem mais nova da posição');
    assert.deepStrictEqual([r.mal_usadas[2].itens[0].empresa, r.mal_usadas[2].itens[0].empresa_nome], ['good', 'GOOD Import']);
    assert.deepStrictEqual(r.nao_fecham.map((l) => [l.endereco, l.sku, l.tem, l.cabem]), [['A-01-07-01', 'M', 25, 20], ['A-01-09-01', 'N', 2, 0]], 'os que não fecham, do maior excesso');
    assert.strictEqual(r.nao_fecham[0].contado_em, '2026-12-14T10:00:00Z');
    /* SEM A VIZINHA: nenhuma "mal usada" (a posição pode ter o dela); o "não fecha" fica */
    const s = PL.retratoDoEspaco(itens, { vizinha_ok: false });
    assert.deepStrictEqual([s.vizinha_ok, s.mal_usadas.length, s.nao_fecham.length, s.com_conta], [false, 0, 2, 7]);
    /* o limiar de outro jeito (D7 do dono) */
    assert.strictEqual(PL.retratoDoEspaco(itens, { limiar: 0.3 }).mal_usadas.length, 6);
    for (const lx of [0, 1, -1, 'x']) assert.strictEqual(PL.retratoDoEspaco(itens, { limiar: lx }).limiar, 0.2, 'limiar inválido: o padrão');
    /* (20/12, 10e4) a ocupação das posições contadas: a média das que têm a conta, cada uma até 100%; do galpão e por rua; sem a
       vizinha, não se diz; a posição sem a conta (e a sem nada contado) não entra */
    { const cap2 = (cabem, tem) => ({ caixas: cabem, tem });
      const its = [{ endereco: 'A-01-01-01', sku: 'X', capacidade: cap2(10, 5) }, { endereco: 'A-01-01-01', sku: 'Y', capacidade: cap2(4, 1) },
        { endereco: 'A-03-01-01', sku: 'X', capacidade: cap2(10, 15) }, { endereco: 'B-02-01-01', sku: 'Z', capacidade: cap2(20, 2) },
        { endereco: 'B-04-01-01', sku: 'Z', capacidade: null }];
      const ro = PL.retratoDoEspaco(its);
      /* A-01: 0,5 + 0,25 = 0,75 · A-03: 1,5 → 1 · B-02: 0,1 · B-04: sem a conta */
      assert.deepStrictEqual([ro.com_conta, ro.ocupacao, ro.ocupacao_rua], [3, Math.round((0.75 + 1 + 0.1) / 3 * 1000) / 1000, { A: 0.875, B: 0.1 }]);
      assert.deepStrictEqual([PL.retratoDoEspaco(its, { vizinha_ok: false }).ocupacao, PL.retratoDoEspaco(its, { vizinha_ok: false }).ocupacao_rua], [null, null]);
      assert.deepStrictEqual([PL.retratoDoEspaco([its[4]]).ocupacao, PL.retratoDoEspaco([its[4]]).ocupacao_rua], [null, {}], 'nenhuma com a conta: não se diz'); }
    assert.deepStrictEqual(PL.retratoDoEspaco(null), { limiar: 0.2, vizinha_ok: true, posicoes: 0, com_conta: 0, sem_conta: {}, mal_usadas: [], nao_fecham: [], ocupacao: null, ocupacao_rua: {} }); }
  assert.strictEqual(PL.cabemDe(null), null);
  assert.strictEqual(PL.cabemDe({ caixas: null, motivo: 'chapa' }), null);
  assert.strictEqual(PL.cabemDe({ caixas: 0 }), 0);
  /* (16/12) a ocupação de UMA posição (a do 📍 Mapeamento, com tudo o que está nela) */
  assert.deepStrictEqual((({ ocupacao, motivo }) => [ocupacao, motivo])(PL.ocupacaoDaPosicao([{ sku: 'X', capacidade: cap(20, 2) }, { sku: 'Y', capacidade: cap(40, 3, { fonte: 'unidade' }) }])), [0.175, null]);
  assert.deepStrictEqual(PL.ocupacaoDaPosicao([]), { ocupacao: null, motivo: 'vazia', linhas: [] });
  assert.deepStrictEqual(PL.ocupacaoDaPosicao(null).motivo, 'vazia');
  for (const [its, motivo] of [[[{ sku: 'X', capacidade: cap(20, 2) }, { sku: 'W' }], 'sem_medida'], [[{ sku: 'K', capacidade: { caixas: null, motivo: 'chapa' } }], 'chapa'],
    [[{ sku: 'K', capacidade: { caixas: null } }], 'sem_medida'], [[{ sku: 'K', capacidade: cap(20, null) }], 'sem_quantas'], [[{ sku: 'N', capacidade: cap(0, 2) }], 'nao_cabe']]) {
    assert.deepStrictEqual([PL.ocupacaoDaPosicao(its).ocupacao, PL.ocupacaoDaPosicao(its).motivo], [null, motivo], motivo);
  }
  assert.strictEqual(PL.ocupacaoDaPosicao([{ sku: 'M', capacidade: cap(20, 25) }]).ocupacao, 1.25, 'passa da conta: o número diz (a tela avisa)');
  /* (D4, 16/12) a conta já vem do jeito que cabe mais: "cabem" é ela, e o outro jeito não muda nada */
  assert.strictEqual(PL.cabemDe({ caixas: 9, sentido: 'deitada', outro: { sentido: 'em_pe', caixas: 7 } }), 9);
  assert.strictEqual(PL.cabemDe({ caixas: 0, limitado_por: 'altura' }), 0, 'não cabe de jeito nenhum: 0');

  /* ═══ 01/01/2027 (GPT GW08) — as PEÇAS SOLTAS junto das caixas do mesmo produto também ocupam ═══ */
  { const mista = (soltas, o) => Object.assign(cap(8, 1, { fonte: 'posicao' }), { soltas }, o), oc = (c) => { const r = PL.ocupacaoDaPosicao([{ sku: 'X', capacidade: c }]); return [r.ocupacao, r.motivo]; };
    assert.deepStrictEqual(oc(mista({ tem: 8, cabem: 64 })), [0.25, null], '⚠️ 1 caixa de 8 + 8 soltas: 12,5% + 12,5%, não só a caixa');
    assert.deepStrictEqual(oc(mista({ tem: 8, cabem: null })), [null, 'soltas_sem_medida'], 'sem a medida da peça não se sabe — nunca a metade como se fosse tudo');
    assert.deepStrictEqual(oc(mista({ tem: 8, cabem: 0 })), [null, 'nao_cabe']);
    assert.deepStrictEqual(PL.fracaoDoItem(null), { fracao: null, motivo: 'sem_medida' });
    const rt = PL.retratoDoEspaco([{ endereco: 'A-01-01-01', sku: 'X', capacidade: mista({ tem: 8, cabem: 64 }) }, { endereco: 'A-01-01-02', sku: 'X', capacidade: mista({ tem: 1, cabem: null }) }, { endereco: 'A-01-01-03', sku: 'X', capacidade: mista({ tem: 1, cabem: 64 }) }]);
    assert.deepStrictEqual([rt.mal_usadas.map((p) => [p.endereco, p.ocupacao, p.itens[0].soltas]), rt.sem_conta], [[['A-01-01-03', 0.141, 1]], { soltas_sem_medida: 1 }], 'a de 25% saiu das mal usadas; a sem medida fica sem conta, dita');
    const ESPm = require('../lib/checkout/painel/relatorio-espaco-galpao');
    assert.ok(ESPm.malUsadasHtml(rt, '').includes('<b>1</b> de 8 caixas + 1 solta</div>') && ESPm.notasHtml(rt).includes('1 com peças soltas junto das caixas, sem a medida da peça')); }
  { /* a conta de verdade: 80 × 40 × 20 cm úteis — 8 caixas de 20 cm, ou 64 peças de 10 cm */
    const medE = { 'A-01': { tipo: 'estante', prof: 40, niveis_med: [{ nivel: 1, largura: 80, livre: 20 + PL.FOLGA_BANDEJA }] } }, it = { sku: 'X', qtd: 16, master: true, por_caixa: 8, medida: { l: 20, a: 20, p: 20 }, soltas: 8 };
    const c = PL.capacidadeDoItem(medE, 'A-01-01-01', it, null, undefined, { l: 10, a: 10, p: 10 });
    assert.deepStrictEqual([c.caixas, c.tem, c.soltas], [8, 1, { tem: 8, cabem: 64 }]);
    assert.deepStrictEqual(PL.capacidadeDoItem(medE, 'A-01-01-01', it, null, undefined, null).soltas, { tem: 8, cabem: null });
    assert.ok(!('soltas' in PL.capacidadeDoItem(medE, 'A-01-01-01', Object.assign({}, it, { qtd: 8, soltas: undefined }), null, undefined, { l: 10, a: 10, p: 10 })), 'só caixa fechada: como sempre'); }

  /* ═══ 01/01/2027 — A PEÇA SOLTA QUE PASSA DO VOLUME DA POSIÇÃO (4.801 folhas onde cabiam 222): a medida do Bling é a da embalagem, a ocupação não se sabe ═══ */
  { const medL = { 'A-13': { tipo: 'estante', prof: 40, niveis_med: [{ nivel: 1, largura: 80, livre: 20 + PL.FOLGA_BANDEJA }] } }, folha = { l: 10, a: 10, p: 10 };   /* (80 × 40 × 20 cm: 64 peças, no volume exato) */
    const c = (qtd, pc) => PL.capacidadeDoItem(medL, 'A-13-01-01', { sku: 'F', qtd, master: false }, null, undefined, pc || folha), oc = (x) => { const r = PL.ocupacaoDaPosicao([{ sku: 'F', capacidade: x }]); return [r.ocupacao, r.motivo]; };
    assert.deepStrictEqual([c(65).impossivel, oc(c(65))], [true, [null, 'medida_da_embalagem']], '⚠️ não sai "100% cheia": não se sabe');
    assert.deepStrictEqual(['impossivel' in c(64), oc(c(64))], [false, [1, null]], 'no volume exato ainda é possível');
    { const x = c(15, { l: 15, a: 15, p: 15 }); assert.ok(x.tem > x.caixas && !x.impossivel && oc(x)[0] > 1, 'passou da conta, mas não do volume (a equipe arruma melhor): a conta fica, como antes'); }
    /* a caixa master, medida pela equipe: a conta fica (o "não fecha" pede pra conferir) */
    const cx = PL.capacidadeDoItem(medL, 'A-13-01-01', { sku: 'M', qtd: 20, master: true, por_caixa: 2, medida: { l: 20, a: 20, p: 20 } });
    assert.deepStrictEqual([cx.tem, cx.caixas, 'impossivel' in cx, oc(cx)[0]], [10, 8, false, 1.25]);
    /* as soltas junto das caixas que passam do volume: a medida da peça também não serve */
    const mx = (soltas) => PL.capacidadeDoItem(medL, 'A-13-01-01', { sku: 'M', qtd: 2 + soltas, master: true, por_caixa: 2, medida: { l: 20, a: 20, p: 20 }, soltas }, null, undefined, folha).soltas;
    assert.deepStrictEqual([mx(64), mx(65)], [{ tem: 64, cabem: 64 }, { tem: 65, cabem: null }]);
    const E2 = require('../lib/checkout/painel/relatorio-espaco-galpao'), rt = PL.retratoDoEspaco([{ endereco: 'A-13-01-01', sku: 'F', capacidade: c(4801) }, { endereco: 'B-01-01-01', sku: 'M', capacidade: cx }, { endereco: 'B-01-01-02', sku: 'M', capacidade: Object.assign({}, cx, { tem: 4 }) }]);
    assert.deepStrictEqual([rt.ocupacao, rt.com_conta, rt.sem_conta, rt.nao_fecham.map((l) => [l.sku, l.tem, l.cabem, l.impossivel])], [0.75, 2, { medida_da_embalagem: 1 }, [['M', 10, 8, undefined], ['F', 4801, 64, true]]], 'fora da média; segue no "não fecha", depois do que dá pra conferir');
    const nf = E2.naoFechamHtml(rt, '');
    assert.ok(nf.split('a medida do Bling parece ser a da embalagem de envio, não a da peça').length === 2 && E2.notasHtml(rt).includes('não mude lá pra acertar aqui') && E2.notasHtml(rt).includes('1 com mais peças soltas do que o espaço comporta pela medida do Bling'), nf); }

  /* ═══ porPosicao ═══ */
  const cache = path.join(tmp, 'girassol'), est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  assert.ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 120 }] }, 'teste', AG).ok);
  const TOPO = GM.todas().medidas['A-02'].niveis, P1 = 'A-02-' + String(TOPO).padStart(2, '0') + '-01', P2 = 'A-02-' + String(TOPO).padStart(2, '0') + '-02';
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: TOPO, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const CX = { l: 40, a: 30, p: 30 };
  assert.ok(est.definir({ endereco: P1, sku: 'DISCO', qtd: 3, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* 1 caixa de 30 */
  assert.ok(est.definir({ endereco: P1, sku: 'LIXA', qtd: 2, master: false, quem: 'lucas', agora: AG }).ok);   /* 2 peças na caixa delas */
  assert.ok(est.definir({ endereco: P2, sku: 'DISCO', qtd: 90, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* 30 caixas de 30: cheia */
  assert.ok(est.definir({ endereco: 'K-09-01-01', sku: 'DISCO', qtd: 3, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* (defeito) */
  { /* (a posição que ficou vazia no arquivo — de um arquivo antigo, ou mexido à mão — não entra: não tem nada contado) */
    const arqE = path.join(cache, 'galpao-estoque.json'), d0 = JSON.parse(fs.readFileSync(arqE, 'utf8'));
    d0.itens['A-02-01-02'] = {}; fs.writeFileSync(arqE, JSON.stringify(d0));
    const pp = est.porPosicao();
    assert.deepStrictEqual(Object.keys(pp.posicoes).sort(), [P1, P2, 'K-09-01-01'].sort(), 'só as posições com algo contado');
    assert.deepStrictEqual(pp.posicoes[P1].map((x) => x.sku).sort(), ['DISCO', 'LIXA']); }

  /* ═══ a rota /localizacao-espaco ═══ */
  require('../lib/galpao-catalogo').importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
    ['77', 'LIXA', '50', '20', '25', 'Centímetro']], { quando: AG });
  let vizinha = null, medidasQuebram = false;
  const ctx = { prefixo: '/girassol-backup-offline', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: cache, empresaId: 'girassol',
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo,
    validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: () => vizinha };
  const h = R.criar(ctx);
  const pedir = async (cookie) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: cookie || 'ok' } }, res, new URL('http://x/girassol-backup-offline/localizacao-espaco'), 'GET'); return res; };
  const todasOrig = GM.todas;
  GM.todas = function () { if (medidasQuebram) throw new Error('arquivo'); return todasOrig.apply(this, arguments); };
  assert.strictEqual((await pedir('nao')).st, 401, 'precisa estar logado');
  /* SÓ ADMIN, como os 📊 Relatórios: o estoquista leva 403 (e a vizinha nem é chamada) */
  { let chamou = false; vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => { chamou = true; return { st: 200, corpo: { ok: true, itens: [] } }; } } };
    const e = await pedir('est');
    assert.deepStrictEqual([e.st, e.o.erro, chamou], [403, 'só o admin vê o espaço do galpão', false]);
    vizinha = null; }
  let r = await pedir();
  assert.strictEqual(r.st, 200);
  assert.ok(r.o.itens.every((x) => !/^K-/.test(x.endereco)), 'a área de defeito não entra');
  { const rt = r.o.retrato;
    /* P1: 1 caixa de 30 (DISCO, a da posição) + 2 peças de 40 (LIXA, a da embalagem do Bling) = 1/30 + 2/40 = 0,083 → mal usada */
    assert.deepStrictEqual([rt.posicoes, rt.com_conta, rt.mal_usadas.map((p) => [p.endereco, p.ocupacao])], [2, 2, [[P1, 0.083]]], JSON.stringify(rt));
    assert.deepStrictEqual(rt.mal_usadas[0].itens.map((l) => [l.sku, l.tem, l.cabem, l.fonte]).sort(), [['DISCO', 1, 30, 'posicao'], ['LIXA', 2, 40, 'unidade']]);
    assert.ok(rt.mal_usadas[0].contado_em, 'a data da contagem vem');
    assert.deepStrictEqual(rt.nao_fecham, []); }
  /* (01/01/2027, GW08) pela ROTA: a LIXA em 1 caixa de 2 com 3 soltas junto — a medida da peça (a do Bling) entra, e sem ela a posição fica sem conta */
  { const arqE = path.join(cache, 'galpao-estoque.json'), antes = fs.readFileSync(arqE, 'utf8');
    assert.ok(est.definir({ endereco: P1, sku: 'LIXA', qtd: 5, master: true, por_caixa: 2, medida: CX, soltas: 3, quem: 'lucas', agora: AG + 1 }).ok);
    const x = (await pedir()).o, l = x.itens.find((i) => i.endereco === P1 && i.sku === 'LIXA');
    assert.deepStrictEqual([l.capacidade.tem, l.capacidade.soltas, x.retrato.mal_usadas.map((p) => [p.endereco, p.ocupacao])], [1, { tem: 3, cabem: 40 }, [[P1, 0.142]]], '1/30 (DISCO) + 1/30 (a caixa) + 3/40 (as soltas)');
    fs.writeFileSync(arqE, antes); }
  /* a data é a da CONTAGEM de verdade (o ➡️ Mover e a separação mudam o `contado_em` e guardam a de antes em `contagem_em`) */
  { const arqE = path.join(cache, 'galpao-estoque.json'), d1 = JSON.parse(fs.readFileSync(arqE, 'utf8'));
    d1.itens[P1].DISCO.contagem_em = '2026-12-01T10:00:00.000Z'; fs.writeFileSync(arqE, JSON.stringify(d1));
    r = await pedir();
    assert.strictEqual(r.o.itens.find((x) => x.endereco === P1 && x.sku === 'DISCO').contado_em, '2026-12-01T10:00:00.000Z', 'a da contagem, não a do mover'); }
  /* um item sem contar como "contado": o item do inventário que ainda não terminou (a LIXA sem a medida dela) → a P1 fica sem conta */
  fs.rmSync(path.join(cache, require('../lib/galpao-catalogo').ARQUIVO), { force: true });
  r = await pedir();
  assert.deepStrictEqual([r.o.retrato.com_conta, r.o.retrato.sem_conta, r.o.retrato.mal_usadas.length], [1, { sem_medida: 1 }, 0], 'a peça sem a medida deixa a posição sem conta (nunca "mal usada" pela metade)');
  /* as medidas que não leem: tudo sem conta, dito */
  medidasQuebram = true; r = await pedir(); medidasQuebram = false;
  assert.deepStrictEqual([r.st, r.o.medidas_erro, r.o.retrato.com_conta, r.o.retrato.mal_usadas.length], [200, 'as medidas das posições não leram', 0, 0]);
  /* AS DUAS EMPRESAS: o da vizinha entra nas mesmas posições — P1 com o dela fica mais cheia */
  require('../lib/galpao-catalogo').importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['77', 'LIXA', '50', '20', '25', 'Centímetro']], { quando: AG + 1 });
  let pedidoDaVizinha = null;
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (quem, rota, method, params) => { pedidoDaVizinha = [rota, method]; return { st: 200, corpo: { ok: true, itens: [{ endereco: P1, sku: 'BANQUETA', capacidade: { caixas: 10, tem: 5, fonte: 'posicao' } }] } }; } } };
  r = await pedir();
  assert.deepStrictEqual(pedidoDaVizinha, ['/localizacao-espaco', 'GET']);
  assert.deepStrictEqual([r.o.vizinha, r.o.retrato.vizinha_ok, r.o.retrato.mal_usadas.length], [{ id: 'good', nome: 'GOOD Import' }, true, 0], 'P1 com o da vizinha: 0,083 + 5/10 = 0,583 — não é mal usada');
  assert.ok(r.o.itens.some((x) => x.sku === 'BANQUETA' && x.empresa === 'good' && x.empresa_nome === 'GOOD Import'), 'o item dela vem carimbado');
  /* a vizinha fora do ar: o "mal usada" não se diz (pode ter o dela); o retrato diz por quê */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  r = await pedir();
  assert.deepStrictEqual([r.o.vizinha.erro, r.o.retrato.vizinha_ok, r.o.retrato.mal_usadas.length, r.o.retrato.com_conta], ['caiu', false, 0, 2]);
  vizinha = null;

  /* ═══ 22/12 — a rota /localizacao-ocupacao: QUANTO CADA POSIÇÃO ESTÁ CHEIA, PRO 🗺️ MAPA ═══ (o dono, com o D-09 "100% · cheio" e
     18 unidades no nível 01: "como vc sabe q tá cheio? vc analisou posição por posição e comparou tamanho das caixas com o tamanho
     do vão …?"). A conta por medida de cada posição ({ P1: 8 }), das duas empresas; de quem está logado (só o número da posição —
     nem produto, nem quantidade); sem a vizinha ou sem as medidas, não se diz */
  { const pedirOc = async (cookie) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: cookie || 'est' } }, res, new URL('http://x/girassol-backup-offline/localizacao-ocupacao'), 'GET'); return res; };
    assert.strictEqual((await pedirOc('nao')).st, 401, 'precisa estar logado');
    let o = await pedirOc('est');
    assert.deepStrictEqual([o.st, o.o.ok, Object.keys(o.o).sort(), o.o.posicoes[P1], Object.keys(o.o.posicoes).length], [200, true, ['calculado_em', 'ok', 'posicoes'], 8, 2], 'o estoquista lê; a P1: 1/30 + 2/40 = 8%: ' + JSON.stringify(o.o));
    assert.ok(Object.keys(o.o.posicoes).every((e) => !/^K-/.test(e)) && Object.values(o.o.posicoes).every((n) => Number.isInteger(n)), 'sem a área de defeito; só número');
    assert.ok(!/DISCO|LIXA|sku|tem|cabem|custo/.test(JSON.stringify(o.o)), 'nem produto, nem quantidade: ' + JSON.stringify(o.o));
    /* as DUAS empresas: com o da vizinha, a P1 fica mais cheia (0,083 + 5/10 = 58%) — e NADA fica guardado (Codex #1494): quem pede
       logo depois de um lançamento recebe o de agora, não o de antes */
    let chamadas = 0;
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (quem, rota, method) => { chamadas++; assert.deepStrictEqual([rota, method], ['/localizacao-espaco', 'GET']); return { st: 200, corpo: { ok: true, itens: [{ endereco: P1, sku: 'BANQUETA', capacidade: { caixas: 10, tem: 5, fonte: 'posicao' } }] } }; } } };
    o = await pedirOc();
    assert.deepStrictEqual([o.o.posicoes[P1], chamadas], [58, 1], 'o pedido seguinte, no mesmo instante: já com o da vizinha');
    o = await pedirOc('ok'); assert.deepStrictEqual([o.o.posicoes[P1], chamadas], [58, 2], 'cada pedido lê de novo (o admin também lê)');
    /* a posição em que um item não tem a conta: NÃO entra (não se sabe — o mapa trata) */
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 200, corpo: { ok: true, itens: [{ endereco: P1, sku: 'SEM', capacidade: null }] } }) } };
    o = await pedirOc();
    assert.deepStrictEqual([o.o.posicoes[P1], Object.keys(o.o.posicoes).length], [undefined, 1], 'a P1 com um item sem a conta: fora');
    /* a vizinha fora do ar, ou as medidas dela sem ler: não se diz (a posição pode ter o dela) — e o que não leu não fica guardado */
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu segredo-interno' } }) } };
    o = await pedirOc();
    assert.deepStrictEqual([o.st, o.o.ok, o.o.posicoes, o.o.erro], [200, true, null, 'sem o estoque contado da GOOD Import'], 'sem a vizinha: não se diz, e o erro dela não vaza');
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => { throw new Error('estourou segredo-interno'); } } };
    o = await pedirOc();
    assert.deepStrictEqual([o.st, o.o.ok, o.o.posicoes, /segredo/.test(JSON.stringify(o.o))], [200, true, null, false], 'a vizinha que estoura: não se diz, sem o texto do erro');
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 200, corpo: { ok: true, itens: [], medidas_erro: 'as medidas das posições não leram' } }) } };
    o = await pedirOc();
    assert.deepStrictEqual([o.o.posicoes, o.o.erro], [null, 'sem o estoque contado da GOOD Import'], 'as medidas da vizinha sem ler: idem');
    vizinha = null;
    o = await pedirOc();
    assert.strictEqual(o.o.posicoes[P1], 8, 'voltou: lê na hora');
    /* as medidas daqui que não leem: não se diz */
    medidasQuebram = true; o = await pedirOc(); medidasQuebram = false;
    assert.deepStrictEqual([o.st, o.o.posicoes, o.o.erro], [200, null, 'as medidas das posições não leram']);
    /* e o retrato inteiro continua só do admin */
    assert.strictEqual((await pedir('est')).st, 403); }
  GM.todas = todasOrig;

  /* ═══ a aba 📏 Espaço (as peças de produção e a tela montada) ═══ */
  { const rt = PL.retratoDoEspaco([
      { endereco: 'A-01-01-01', sku: 'BALDE', nome: 'Balde', contado_em: '2026-12-15T13:00:00Z', capacidade: cap(20, 1) },
      { endereco: 'B-01-01-01', sku: 'V', empresa: 'good', empresa_nome: 'GOOD Import', capacidade: cap(40, 3, { fonte: 'unidade' }) },
      { endereco: 'A-01-07-01', sku: 'M', nome: 'Mesa', capacidade: cap(20, 25), contado_em: '2026-12-14T13:00:00Z' },
      { endereco: 'A-01-04-01', sku: 'W', capacidade: null }, { endereco: 'A-01-05-01', sku: 'K', capacidade: { caixas: null, motivo: 'chapa' } }]);
    assert.strictEqual(ESP.numerosHtml(rt), '<div class="rl-n"><b>5</b><small>posições contadas</small></div><div class="rl-n"><b>3</b><small>com a conta</small></div>' +
      '<div class="rl-n"><b>2</b><small>mal usadas (&lt;20%)</small></div><div class="rl-n"><b>1</b><small>não fecham</small></div>');
    const notas = ESP.notasHtml(rt, null);
    assert.ok(notas.includes('O inventário ainda está em andamento: a posição que ninguém contou não entra aqui — não é "vazia", só não foi contada.'), notas);
    assert.ok(notas.includes('❔ 2 posições ficaram sem a conta: 1 sem a medida da posição ou da caixa · 1 no nível de chapa (o fundo da chapa não está medido).') || notas.includes('❔ 2 posições ficaram sem a conta: 1 no nível de chapa (o fundo da chapa não está medido) · 1 sem a medida da posição ou da caixa.'), notas);
    assert.ok(!notas.includes('não respondeu'));
    const mal = ESP.malUsadasHtml(rt, '/girassol-backup-offline');
    assert.ok(mal.includes('<div class="esp-lin"><div class="esp-cab"><a class="rl-pos" href="/girassol-backup-offline/localizacao?pos=A-01-01-01" title="Abrir no 📍 Mapeamento">A-01-01-01</a><b>5% ocupado</b><small>contada 15/12</small></div><div class="esp-it">Balde · BALDE — <b>1</b> de 20 caixas</div></div>'), mal);
    assert.ok(mal.includes('<div class="esp-it">V (GOOD Import) — <b>3</b> de 40 un.</div>') && mal.includes('<b>8% ocupado</b></div>'), 'o da vizinha com o nome dela; a peça em un.; sem data, sem o "contada": ' + mal);
    const nf = ESP.naoFechamHtml(rt, '/girassol-backup-offline');
    assert.ok(nf.includes('<b>tem 25, cabem 20 caixas</b><small>contada 14/12</small></div><div class="esp-it">Mesa · M</div></div>'), nf);
    assert.strictEqual(ESP.naoFechamHtml(PL.retratoDoEspaco([]), ''), '', 'sem nada que não fecha: nada');
    /* sem a vizinha: o número das mal usadas é "—", a nota diz, e a lista não sai */
    const sv = PL.retratoDoEspaco([{ endereco: 'A-01-01-01', sku: 'BALDE', capacidade: cap(20, 1) }], { vizinha_ok: false });
    assert.ok(ESP.numerosHtml(sv).includes('<b>—</b><small>mal usadas'), ESP.numerosHtml(sv));
    assert.ok(ESP.notasHtml(sv, { nome: 'GOOD Import', erro: 'caiu' }).includes('⚠️ GOOD Import não respondeu: sem o estoque dela, não dá pra dizer que uma posição está mal usada'));
    assert.strictEqual(ESP.malUsadasHtml(sv, ''), '');
    assert.strictEqual(ESP.malUsadasHtml(PL.retratoDoEspaco([{ endereco: 'A', sku: 'X', capacidade: cap(10, 9) }]), ''), '<div class="msg">Nenhuma posição mal usada entre as que têm a conta. 👍</div>');
    assert.strictEqual(ESP.malUsadasHtml(PL.retratoDoEspaco([{ endereco: 'A', sku: 'X', capacidade: null }]), ''), '<div class="msg">Nenhuma posição com a conta ainda (falta medida).</div>');
    /* a lista longa corta e diz quantas ficaram */
    const muitas = []; for (let i = 0; i < ESP.MAX_LINHAS + 3; i++) muitas.push({ endereco: 'P' + String(i).padStart(4, '0'), sku: 'X', capacidade: cap(100, 1) });
    const lm = ESP.malUsadasHtml(PL.retratoDoEspaco(muitas), '');
    assert.strictEqual((lm.match(/<div class="esp-lin">/g) || []).length, ESP.MAX_LINHAS);
    assert.ok(lm.includes('<div class="msg">e mais 3…</div>'));
    assert.strictEqual(ESP.dataCurta('lixo'), ''); assert.strictEqual(ESP.dataCurta(null), ''); }
  { const html = require('../lib/checkout/painel/relatorios-galpao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(html.includes('raiz.RelatorioEspaco = api') && !html.includes('{{RELATORIO_ESPACO_JS}}'), 'a peça entra inteira na tela');
    assert.ok(html.includes('#relEspaco{grid-template-columns:minmax(0,1fr)}'), 'no notebook, o resultado na largura toda (sem o quadro do mapa ao lado — visto no print)');
    assert.ok(html.includes('<div class="rel" id="relEspaco" hidden>') && html.includes("await api('/localizacao-espaco')") && html.includes("$('relEspaco').hidden = aberto !== 'espaco';"), 'a aba, a rota e o abrir');
    assert.ok(html.includes("if (aberto === 'espaco') { if (!eResp && !eCarregando) carregarEspaco(); else desenharEspaco(); }") && html.includes("if (d.acao === 'e-atualizar') { carregarEspaco(); return; }"));
    assert.ok(require('../lib/checkout/painel/relatorio-saidas-galpao').relatoriosHtml('espaco').includes('<button type="button" role="tab" data-rel="espaco" aria-selected="true">📏 Espaço</button>'), 'o botão da aba');
    assert.ok(/relatorio-espaco-galpao/.test(fs.readFileSync(path.join(raiz, 'lib/galpao-versao.js'), 'utf8')), 'o arquivo novo entra na versão do WMS'); }

  console.log('✅ teste-galpao-retrato-espaco: OK');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
