'use strict';
/* scripts/teste-galpao-mover-solta-junto.js — 01/01/2027 — A PEÇA SOLTA NA POSIÇÃO DAS 📦 CAIXAS FECHADAS, PELO ➡️ MOVER (auditoria do GPT, GW07).
   O defeito: 3 caixas de 10 numa posição, o estoquista move 2 soltas pra lá, o total fica certo (32) e a posição esquecia que eram caixas —
   sem a marca, sem as peças por caixa e sem a 📏. O dono: "é não dá pra deixar esse defeito não". A regra dele: "a preferência é guardar as
   soltas embaixo, fácil de pegar. Se essas caixas mãe estiverem embaixo no piso ou 1 nível acima é tranquilo" … "Se já tem solta, junta com
   as soltas dela" … "Sendo embaixo ou onde o funcionário alcança fácil, tanto faz".
     A  a peça (lib/galpao-estoque › mover): junta, com a marca, as peças por caixa e a 📏; no alto recusa sem gravar; a origem mista; a meia
        caixa; o ↩️ Desfazer; o envio repetido; o que não se sabe (a origem sem resposta, a caixa sem as peças) pergunta antes;
     B  a altura (lib/galpao-esforco › pegaSemSubir): o chão, o 02 baixo e o 02 alto do porta-palete, a estante, a escada, o defeito;
     C  a rota de produção (/localizacao-mover), com as medidas do prédio: junta no chão e no 02 baixo, recusa no 02 alto dizendo onde as
        soltas estão (nunca a área de defeito nem o alto); dentro da área de defeito, junta; o mapa quebrado não para o mover;
     D  juntar o nível em chapa: as caixas e as soltas ficam ditas;
     E  a frase da tela. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'solta-junto-'));
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-mover-solta-junto: terminou sem chegar ao fim'); process.exitCode = 1; } });
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
const GE = require('../lib/galpao-estoque'), ESF = require('../lib/galpao-esforco');
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 400)); return r; };
const MED = { l: 40, a: 30, p: 20 };
let t = Date.parse('2027-01-01T12:00:00Z');
const agora = () => (t += 60000);

(async () => {
  /* ═══ A ═══ */
  { const arq = path.join(tmp, 'a.json'), e = GE.criar({ arquivo: arq });
    const cru = (end, sku) => { const d = JSON.parse(fs.readFileSync(arq, 'utf8')); return (d.itens[end] && d.itens[end][GE.chaveSku(sku || 'LUM')]) || null; };
    const it = (end, sku) => { const x = cru(end, sku); return x ? [x.qtd, x.master, x.por_caixa, x.soltas, !!x.medida] : null; };
    const conta = (end, qtd, extra, sku) => ok(e.definir(Object.assign({ endereco: end, sku: sku || 'LUM', qtd, quem: 'lucas', agora: agora() }, extra || {})));
    const cx = (end, qtd, extra, sku) => conta(end, qtd, Object.assign({ master: true, por_caixa: 10, medida: MED }, extra || {}), sku);
    const mv = (de, para, qtd, extra) => e.mover(Object.assign({ de, para, sku: 'LUM', qtd, quem: 'lucas', agora: agora() }, extra || {}));
    cx('A-01-01-01', 30); conta('A-01-01-02', 5, { master: false });
    /* o caso do relatório: 3 caixas de 10 + 2 soltas */
    let r = ok(mv('A-01-01-02', 'A-01-01-01', 2, { envio: 'junto-000001' }));
    assert.deepStrictEqual([it('A-01-01-01'), it('A-01-01-02'), r.juntou], [[32, true, 10, 2, true], [3, false, undefined, undefined, false], { soltas: 2, soltas_em: [] }], 'A — a marca, as peças por caixa e a 📏 ficam; entram 2 soltas');
    /* de novo, com a mesma resposta perdida: não move outra vez; outra solta: soma (a posição já é mista) */
    r = ok(mv('A-01-01-02', 'A-01-01-01', 2, { envio: 'junto-000001' }));
    assert.deepStrictEqual([r.repetido, r.juntou], [true, { soltas: 2, soltas_em: [] }], 'a repetição (a resposta se perdeu) também diz que juntou — Codex #2718');
    r = ok(mv('A-01-01-02', 'A-01-01-01', 1));
    assert.deepStrictEqual([it('A-01-01-01'), 'juntou' in r], [[33, true, 10, 3, true], false], 'na que já era mista, soma às soltas');
    /* o ↩️ Desfazer do que criou a mistura volta pra só caixas */
    conta('D-01-01-01', 1, { master: false }); cx('A-03-01-01', 20); r = ok(mv('A-01-01-02', 'A-03-01-01', 1));
    assert.deepStrictEqual(it('A-03-01-01'), [21, true, 10, 1, true]);
    assert.deepStrictEqual(r.juntou, { soltas: 1, soltas_em: ['D-01-01-01', 'A-01-01-01'] }, 'onde já há soltas, fora a origem: a posição de peça solta antes da de caixas + soltas');
    ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual([it('A-03-01-01'), it('A-01-01-02')], [[20, true, 10, undefined, true], [2, false, undefined, undefined, false]], 'o ↩️ volta as duas');
    /* no alto: recusa, diz onde as soltas estão, e não grava */
    { const antes = fs.readFileSync(arq, 'utf8');
      r = mv('A-01-01-02', 'A-03-01-01', 2, { junto: false });
      assert.deepStrictEqual(r, { ok: false, erro: 'A-03-01-01 é de 📦 caixa fechada deste produto e fica no alto: peça solta fica embaixo, fácil de pegar', no_alto: true, soltas_em: ['D-01-01-01', 'A-01-01-01'] });
      assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'a recusa não grava'); }
    /* a origem mista inteira: as caixas somam às caixas, as soltas entram; outra capacidade, recusada como sempre */
    r = ok(mv('A-01-01-01', 'A-03-01-01', 33));
    assert.deepStrictEqual([it('A-01-01-01'), it('A-03-01-01'), r.juntou.soltas], [null, [53, true, 10, 3, true], 3]);
    cx('A-05-01-01', 24, { por_caixa: 12 });
    r = mv('A-03-01-01', 'A-05-01-01', 53); assert.ok(!r.ok && /cada capacidade numa posição/.test(r.erro), JSON.stringify(r));
    r = ok(mv('A-03-01-01', 'A-05-01-01', 3, { forma: 'soltas' }));   /* (as soltas não têm capacidade: entram na de 12) */
    assert.deepStrictEqual([it('A-03-01-01'), it('A-05-01-01')], [[50, true, 10, undefined, true], [27, true, 12, 3, true]]);
    /* a meia caixa: 4 de uma caixa de 10 chegam soltas */
    cx('A-07-01-01', 10); r = ok(mv('A-03-01-01', 'A-07-01-01', 4));
    assert.deepStrictEqual(it('A-07-01-01'), [14, true, 10, 4, true]);
    /* dez SOLTAS não são a caixa de 10 */
    conta('A-09-01-01', 10, { master: false }); r = ok(mv('A-09-01-01', 'A-03-01-01', 10));
    { const x = it('A-03-01-01'); assert.deepStrictEqual([x[1], x[3]], [false, undefined], 'na de peça solta (a meia caixa a abriu), tudo solto, como sempre'); }
    cx('B-01-01-01', 30); conta('B-01-01-02', 10, { master: false }); ok(mv('B-01-01-02', 'B-01-01-01', 10));
    assert.deepStrictEqual(it('B-01-01-01'), [40, true, 10, 10, true], 'dez soltas entram como dez soltas, não como mais uma caixa');
    /* a caixa inteira numa de caixas: no alto entra, e não é mistura */
    cx('B-03-01-01', 10); cx('B-03-01-02', 10); r = ok(mv('B-03-01-01', 'B-03-01-02', 10, { junto: false }));
    assert.deepStrictEqual([it('B-03-01-02'), 'juntou' in r], [[20, true, 10, undefined, true], false]);
    /* o que não se sabe, pergunta antes — nada muda */
    conta('B-05-01-01', 3); cx('B-05-01-02', 10);
    { const d = JSON.parse(fs.readFileSync(arq, 'utf8')); d.itens['B-07-01-01'] = { [GE.chaveSku('LUM')]: Object.assign({}, cru('B-05-01-02'), { qtd: 13 }) }; fs.writeFileSync(arq, JSON.stringify(d)); }
    conta('B-07-01-02', 2, { master: false });
    const antes = fs.readFileSync(arq, 'utf8');
    r = mv('B-05-01-01', 'B-05-01-02', 3); assert.ok(!r.ok && /^em B-05-01-01 ainda não foi dito/.test(r.erro), JSON.stringify(r));
    r = mv('B-07-01-02', 'B-07-01-01', 2); assert.ok(!r.ok && /as 13 peças de lá não fecham caixas de 10 — conte B-07-01-01 de novo/.test(r.erro), JSON.stringify(r));
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes); }

  /* ═══ B ═══ */
  const P = (zona, altura, x) => ESF.pegaSemSubir(Object.assign({ zona, altura }, x || {}));
  assert.deepStrictEqual([P('ouro', 0), P('mao', 170), P('escada', 190), P('fora', 560), P(null, null), ESF.pegaSemSubir(undefined), P('ouro', 0, { defeito: true })], [true, true, false, false, null, null, null], 'B — a zona');
  assert.deepStrictEqual([P('empilhadeira', 63), P('empilhadeira', 160), P('empilhadeira', 161), P('empilhadeira', 200), P('empilhadeira', null)], [true, true, false, false, false], 'B — o nível aéreo do porta-palete: a altura da longarina');

  /* ═══ C ═══ */
  { const G = require('../lib/galpao-enderecos'), M = require('../lib/galpao-medidas'), R = require('../lib/checkout/rotas-galpao-local');
    for (const [predio, h] of [['A-01', 90], ['A-03', 200]]) ok(M.salvar({ codigo: predio, mudancas: [{ campo: 'altura', nivel: 2, valor: String(h) }] }, 'teste', agora()));
    for (const rua of ['A', 'K']) G.registrar(G.gerarFaixa({ tipo: 'palete', rua, predioDe: 1, predioAte: 3, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
    const dir = path.join(tmp, 'gira'); fs.mkdirSync(dir);
    const base = { prefixo: '/gira', marca: require('../girassol-backup-offline/painel-marca.js'), CACHE_DIR: dir, empresaId: 'girassol', empresaNome: 'Magazine Girassol',
      readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
      readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; },
      agora, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (c) => /^K-/.test(c), vizinha: () => null };
    const rota = R.criar(base), est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    const mover = async (de, para, qtd, h, envio) => { const res = {}; await (h || rota)({ headers: { cookie: 'est' }, corpo: { de, para, sku: 'KJDD', qtd, envio } }, res, new URL('http://x/gira/localizacao-mover'), 'POST'); return res; };
    const it = (end) => { const x = est.ondeEsta('KJDD').locais.find((l) => l.endereco === end); return x ? [x.qtd, x.master === true, x.por_caixa, x.soltas] : null; };
    const conta = (end, qtd, caixa) => ok(est.definir(Object.assign({ endereco: end, sku: 'KJDD', qtd, quem: 'lucas', agora: agora() }, caixa ? { master: true, por_caixa: 4, medida: MED } : { master: false })));
    conta('A-01-01-02', 9); conta('A-01-01-01', 8, true); conta('A-01-02-01', 8, true); conta('A-03-02-01', 8, true); conta('A-03-02-02', 3); conta('K-01-01-01', 4, true); conta('K-02-01-01', 2);
    let r = await mover('A-01-01-02', 'A-01-01-01', 1);
    assert.deepStrictEqual([r.st, it('A-01-01-01'), r.o.juntou], [200, [9, true, 4, 1], { soltas: 1, soltas_em: [] }], 'C — no chão, junta (a origem não conta como "onde tem soltas"; nem o alto, nem o defeito): ' + JSON.stringify(r.o));
    for (const vez of [1, 2]) { r = await mover('A-01-01-02', 'A-01-02-01', 2, null, 'rota-junto-01'); assert.deepStrictEqual([r.o.repetido === true, r.o.juntou], [vez === 2, { soltas: 2, soltas_em: ['A-01-01-01'] }], 'a resposta repetida traz o mesmo aviso, com as mesmas posições (a do alto e a do defeito, não): ' + JSON.stringify(r.o)); }
    assert.deepStrictEqual([r.st, it('A-01-02-01'), r.o.juntou], [200, [10, true, 4, 2], { soltas: 2, soltas_em: ['A-01-01-01'] }], 'o 02 com a longarina a 90 cm: a mão alcança, junta — e diz onde há outras soltas');
    r = await mover('A-01-01-02', 'A-03-02-01', 1);
    assert.deepStrictEqual([r.st, r.o.no_alto, r.o.soltas_em, r.o.erro, it('A-03-02-01')], [400, true, ['A-01-01-01', 'A-01-02-01'],
      'A-03-02-01 é de 📦 caixa fechada deste produto e fica no alto: peça solta fica embaixo, fácil de pegar — as soltas dele estão em A-01-01-01 e em A-01-02-01: leve pra lá (nada foi movido)', [8, true, 4, undefined]], 'o 02 a 2 m: recusa, e diz pra onde');
    r = await mover('K-02-01-01', 'K-01-01-01', 1);
    assert.deepStrictEqual([r.st, it('K-01-01-01'), r.o.juntou], [200, [5, true, 4, 1], { soltas: 1, soltas_em: [] }], 'dentro da área de defeito: junta, sem perder a marca');
    /* o mapa que não lê: o mover segue, e a marca fica */
    const quebrada = R.criar(Object.assign({}, base, { embaixoDe: () => { throw new Error('mapa'); } }));
    r = await mover('A-01-01-02', 'A-03-02-01', 1, quebrada);
    assert.deepStrictEqual([r.st, it('A-03-02-01')], [200, [9, true, 4, 1]], 'sem saber a altura: entra dito como é'); }

  /* ═══ D ═══ */
  { const arq = path.join(tmp, 'd.json'), e = GE.criar({ arquivo: arq });
    ok(e.definir({ endereco: 'A-01-03-01', sku: 'LUM', qtd: 30, master: true, por_caixa: 10, medida: MED, quem: 'lucas', agora: agora() }));
    ok(e.definir({ endereco: 'A-01-03-02', sku: 'LUM', qtd: 2, master: false, quem: 'lucas', agora: agora() }));
    ok(e.juntar({ de: ['A-01-03-02'], para: 'A-01-03-01', quem: 'diego', agora: agora(), motivo: 'chapa' }));
    const x = e.doEndereco('A-01-03-01').itens[0];
    assert.deepStrictEqual([x.qtd, x.master, x.por_caixa, x.soltas], [32, true, 10, 2], 'D — a chapa: 3 caixas de 10 + 2 soltas'); }

  /* ═══ E ═══ */
  const O = require('../lib/checkout/painel/soltas-mover-galpao');
  assert.deepStrictEqual([O.juntouTxt({ ok: true }), O.juntouTxt(null), O.juntouTxt({ juntou: { soltas: 1, soltas_em: [] } }), O.juntouTxt({ juntou: { soltas: 2, soltas_em: ['A-01-01-02', 'A-01-01-01'] } })],
    ['', '', ' · 🧩 ficou solta junto das caixas fechadas', ' · 🧩 ficaram soltas junto das caixas fechadas — já tem soltas dele em A-01-01-02 e em A-01-01-01: se der, junte lá'], 'E — a frase da tela');
  { const html = require('../lib/checkout/painel/localizacao').renderizar(require('../girassol-backup-offline/painel-marca.js'));
    assert.strictEqual(html.split('+ OQueVai.juntouTxt(j) + lancou(j)').length - 1, 2, 'os dois ➡️ Mover da tela dizem'); }
  _fim = true;
  console.log('ok — 🧩 a peça solta na posição das caixas fechadas: junta sem perder a marca onde a mão alcança, e no alto recusa dizendo onde as soltas estão');
})().catch((e) => { console.error(e); process.exit(1); });
