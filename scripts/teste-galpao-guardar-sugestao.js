'use strict';
/* 17/12 — 📥 ONDE GUARDAR, A ROTA (passo 6g2 do docs/NORTE-ESTOQUE-INTELIGENTE.md): GET <prefixo>/localizacao-guardar-onde, com as
   peças de produção (lib/checkout/rotas-galpao-local, lib/galpao-guardar-onde, lib/galpao-casa, lib/galpao-estoque, a planta e as
   medidas de partida). Confere: a sessão (qualquer uma — é o estoquista), o pedido (SKU, quantidade, só GET); a divisão com a casa do
   produto (a sugerida e a fixada); a reserva no alto completando a caixa master igual dele (nunca a de outra medida, nunca a posição
   com o produto da OUTRA empresa); a solta embaixo; o produto C e o sem classe; a vizinha fora (502, nada no escuro); e que é leitura
   (a contagem não muda). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-guardar-sugestao-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const GFIX = require('../lib/galpao-casas-fixas');
const W = require('../lib/galpao-guardar-onde');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 17, 15, 0, 0);
const CX = { l: 40, a: 30, p: 30 };

(async () => {
  /* o galpão: a rua A, prédios 02 e 03, níveis 1 a 3 (o 1 é o chão; 2 e 3, o alto), 2 aptos */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const mk = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const eg = mk(gira), eo = mk(good);
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  /* o DISCO (A): 5 soltas no chão (a casa dele) e 2 caixas master de 10 no alto */
  ok(eg.definir({ endereco: 'A-02-01-01', sku: 'DISCO', qtd: 5, master: false, quem: 'lucas', agora: AG }));
  ok(eg.definir({ endereco: 'A-02-02-01', sku: 'DISCO', qtd: 20, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG }));
  /* o PARADO (C) com caixa master conhecida; a GOOD com a BROCA num palete do alto */
  ok(eg.definir({ endereco: 'A-03-01-02', sku: 'PARADO', qtd: 10, master: true, por_caixa: 5, medida: { l: 30, a: 20, p: 20 }, quem: 'lucas', agora: AG }));
  ok(eo.definir({ endereco: 'A-02-02-02', sku: 'BROCA', qtd: 4, master: false, quem: 'ana', agora: AG }));
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 3, pecas_dia: 6, pecas_visita_p95: 4, fluxo_cm3_dia: 2000, volume_peca_cm3: 3600 }, extra || {});
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-17T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { DISCO: pr(), PARADO: pr({ classe: 'C', visitas_dia: 0.1 }) } }));
  fs.writeFileSync(path.join(good, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-17T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { BROCA: pr({ classe: 'B' }) } }));
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: viz });
  let vizinha = null;
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  const pedir = async (qs, cookie, method) => { const res = {}; await hGira({ headers: { cookie: cookie || 'est' } }, res, new URL('http://x/girassol/localizacao-guardar-onde' + qs), method || 'GET'); return res; };

  /* o pedido */
  assert.strictEqual((await pedir('?sku=DISCO&qtd=1', 'nao')).st, 401);
  assert.deepStrictEqual([(await pedir('?sku=DISCO&qtd=1', 'est', 'POST')).st], [405]);
  assert.deepStrictEqual((await pedir('?qtd=3')).o, { ok: false, erro: 'falta o SKU do produto' });
  for (const qq of ['0', '2.5', 'x', '', '1000001']) assert.strictEqual((await pedir('?sku=DISCO&qtd=' + qq)).st, 400, qq);

  /* o DISCO: chegam 35 = 3 caixas de 10 + 5 soltas. Qualquer sessão (o estoquista) */
  const antes = fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8');
  let r = await pedir('?sku=disco&qtd=35');
  assert.strictEqual(r.st, 200, JSON.stringify(r.o));
  /* (24/12, as 2 vias) a mesma resposta pro caminho da separação, e o destino que sai dela (lib/galpao-no-caminho): 35 têm caixa fechada; 5 soltas vão pra casa */
  const JS = (x) => JSON.parse(JSON.stringify(x)), NC = require('../lib/galpao-no-caminho');
  assert.deepStrictEqual(JS(await hGira.ondeGuardar('est', 'disco', 35)), JS({ st: 200, corpo: r.o }), 'ondeGuardar: a resposta da rota');
  assert.deepStrictEqual([NC.destino(r.o, 35), NC.destino((await hGira.ondeGuardar('est', 'DISCO', 5)).corpo, 5)], [null, { posicao: 'A-02-01-01', pecas: 5 }], 'o destino lido da resposta de verdade');
  const o = r.o;
  assert.deepStrictEqual([o.sku, o.qtd, o.classe, o.por_caixa, o.casa && o.casa.codigo, o.casa && o.casa.ja_esta, o.casa && o.casa.fixa], ['DISCO', 35, 'A', 10, 'A-02-01-01', true, false], 'a casa: onde ele está solto, no chão');
  assert.strictEqual(o.divisao.casa.codigo, 'A-02-01-01');
  assert.strictEqual(o.divisao.casa.pecas + o.divisao.reserva.pecas + o.divisao.solta.pecas, 35, 'a divisão fecha: ' + JSON.stringify(o.divisao));
  assert.strictEqual(o.divisao.reserva.pecas % 10, 0, 'a reserva em caixas inteiras');
  /* o que a divisão daria com a casa que a rota leu (a mesma conta, a função de produção) */
  assert.ok(o.divisao.casa.soltas === 5 || o.divisao.solta.pecas > 0, 'as soltas na casa (até caber)');
  if (o.divisao.reserva.caixas > 0) {
    const s = o.reserva.sugestoes;
    assert.ok(s.length > 0 && s.every((x) => W.ZONAS_ALTO.includes(x.zona)), 'a reserva no alto: ' + JSON.stringify(s));
    assert.deepStrictEqual([s[0].codigo, /^🔴 completa a posição que já tem 20 desse produto/.test(s[0].porque)], ['A-02-02-01', true], 'completa a caixa master igual dele: ' + s[0].porque);
    assert.ok(!s.some((x) => x.codigo === 'A-02-02-02'), 'nunca o palete com a BROCA da GOOD');
  }
  assert.strictEqual(fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8'), antes, 'é leitura: a contagem não muda');
  /* (17/12, 6g2b2) `alto`: as posições cadastradas no 🔴/🟠 (a zona do servidor — lib/galpao-esforco), em ordem — a tela confirma ali a
     peça que vai embaixo. Nunca a do chão, nunca a da planta sem etiqueta */
  { const Z = require('../lib/galpao-esforco').doGalpao().posicoes, cad = new Set(require('../lib/galpao-enderecos').listar().enderecos.map((e) => e.codigo));
    const esperado = Object.keys(Z).filter((c) => cad.has(c) && W.ZONAS_ALTO.includes(Z[c].zona)).sort();
    assert.ok(esperado.length > 0 && esperado.includes('A-02-02-01') && !esperado.includes('A-02-01-01'), 'o cenário tem alto e chão');
    assert.ok(Object.keys(Z).some((c) => !cad.has(c) && W.ZONAS_ALTO.includes(Z[c].zona)), 'o cenário tem posição no alto sem etiqueta');
    assert.deepStrictEqual(o.alto, esperado, 'as cadastradas no alto, em ordem'); }

  /* COM AS MEDIDAS (as alturas das longarinas do prédio A-02): o que cabe em cada posição vira número */
  assert.ok(require('../lib/galpao-medidas').salvar({ codigo: 'A-02', mudancas: [{ campo: 'altura', nivel: 2, valor: '150' }, { campo: 'altura', nivel: 3, valor: '300' }, { campo: 'altura', nivel: 4, valor: '450' },
    { campo: 'altura', nivel: 5, valor: '520' }, { campo: 'altura', nivel: 6, valor: '600' }] }, 'teste', AG).ok);
  r = await pedir('?sku=DISCO&qtd=35');
  assert.deepStrictEqual([r.o.divisao.casa, r.o.divisao.reserva, r.o.reserva, r.o.divisao.avisos], [{ codigo: 'A-02-01-01', pecas: 35, soltas: 5, caixas_abertas: 3 }, { caixas: 0, pecas: 0 }, null, []],
    'a casa (30 caixas de 10 no palete do chão) abaixo do alvo: as 5 soltas e as 3 caixas abertas lá');
  assert.strictEqual(r.o.embaixo, 'tudo', '(6g2b2) tudo pra casa: nada sobe');
  /* tudo pra reserva (a casa já cheia de soltas não abre caixa): 100 caixas — várias sugestões, todas no alto, nunca a da GOOD */
  r = await pedir('?sku=DISCO&qtd=1000');
  /* a casa abre até caber (5 + 29 caixas = 295 de 300); as 71 caixas fechadas, pra reserva: completa a dele (280 de lugar = 300 − 20), e
     perto da casa, no alto da mesma rua — nunca o palete com a BROCA da GOOD (A-02-02-02) */
  assert.deepStrictEqual([r.o.divisao.casa.caixas_abertas, r.o.divisao.reserva.caixas, r.o.embaixo], [29, 71, 'parte'], '(6g2b2) a casa embaixo e as caixas da reserva no alto: parte');
  assert.deepStrictEqual(r.o.reserva.sugestoes.map((x) => [x.codigo, x.cabe_mais, x.porque]), [
    ['A-02-02-01', 280, '🔴 completa a posição que já tem 20 desse produto · cabem 280 de 710: o resto vai em outra'],
    ['A-02-03-01', 300, '🔴 perto da casa (A-02-01-01) · cabem 300 de 710: o resto vai em outra'],
    ['A-02-03-02', 300, '🔴 perto da casa (A-02-01-01) · cabem 300 de 710: o resto vai em outra']]);
  assert.ok(r.o.reserva && r.o.reserva.sugestoes.length === 3 && r.o.reserva.sugestoes.every((x) => x.zona === 'empilhadeira' && x.codigo !== 'A-02-02-02'), JSON.stringify(r.o.reserva));
  assert.strictEqual('encher' in r.o.reserva, false, '(6g3) sem o plano pedido, sem o plano');
  /* (17/12, 6g3) O PLANO: `encher=1` — as 71 caixas nas posições, na ordem, até cobrir (a última leva o resto), em caixas inteiras */
  { const pl = await pedir('?sku=DISCO&qtd=1000&encher=1');
    assert.deepStrictEqual([pl.st, pl.o.reserva.sugestoes, pl.o.reserva.encher], [200, r.o.reserva.sugestoes, { posicoes: [
      { codigo: 'A-02-02-01', zona: 'empilhadeira', pecas: 280, caixas: 28 }, { codigo: 'A-02-03-01', zona: 'empilhadeira', pecas: 300, caixas: 30 }, { codigo: 'A-02-03-02', zona: 'empilhadeira', pecas: 130, caixas: 13 }], falta: 0 }],
      'as sugeridas de sempre + o plano');
    /* `evitar`: as que o plano já deu a outro produto da nota ficam de fora (da sugestão e do plano) */
    const ev = await pedir('?sku=DISCO&qtd=1000&encher=1&evitar=' + encodeURIComponent('A-02-03-01,A-02-02-01'));
    assert.deepStrictEqual([ev.st, ev.o.reserva.sugestoes.map((x) => x.codigo).filter((c) => c === 'A-02-03-01' || c === 'A-02-02-01'), ev.o.reserva.encher.posicoes.map((x) => x.codigo).filter((c) => c === 'A-02-03-01' || c === 'A-02-02-01')], [200, [], []]);
    assert.strictEqual(ev.o.reserva.encher.posicoes.reduce((t, x) => t + x.pecas, 0) + ev.o.reserva.encher.falta, 710, 'o plano fecha com as 710 peças');
    for (const e of ['a-02-03-01', 'A-02-03-01;x', '<b>', Array(302).fill('A-01-01-01').join(',')]) {
      const x = await pedir('?sku=DISCO&qtd=10&evitar=' + encodeURIComponent(e));
      assert.deepStrictEqual([x.st, x.o.erro], [400, 'evitar inválido (códigos de posição separados por vírgula)'], e.slice(0, 30));
    }
    assert.strictEqual((await pedir('?sku=DISCO&qtd=10&evitar=')).st, 200, 'o evitar vazio vale'); }

  /* a caixa que chega é de OUTRA medida (o produto mudou de caixa): a posição das caixas de 40 × 30 × 30 não é completada */
  ok(eg.definir({ endereco: 'A-03-02-01', sku: 'DISCO', qtd: 30, master: true, por_caixa: 10, medida: { l: 60, a: 40, p: 40 }, quem: 'lucas', agora: AG + 1000 }));
  r = await pedir('?sku=DISCO&qtd=1000');
  const s2 = r.o.reserva.sugestoes;
  assert.ok(!(s2[0].codigo === 'A-02-02-01' && /completa/.test(s2[0].porque)), 'a última medida do produto (60 × 40 × 40) não junta com a de 40 × 30 × 30: ' + JSON.stringify(s2));

  /* a casa FIXADA pelo admin vale */
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'DISCO', codigo: 'A-03-01-01', quem: 'chefe', agora: AG }));
  r = await pedir('?sku=DISCO&qtd=7');
  assert.deepStrictEqual([r.o.casa.codigo, r.o.casa.fixa, r.o.divisao.casa.codigo], ['A-03-01-01', true, 'A-03-01-01']);
  fs.unlinkSync(GFIX.arquivo(gira));

  /* o C: sem casa — a reserva no alto */
  r = await pedir('?sku=PARADO&qtd=20');
  assert.deepStrictEqual([r.st, r.o.classe, r.o.casa, r.o.divisao.reserva.caixas, r.o.embaixo], [200, 'C', null, 4, null], '(6g2b2) o C: nada desce');
  assert.ok(r.o.reserva.sugestoes.every((x) => W.ZONAS_ALTO.includes(x.zona)) && r.o.reserva.sugestoes[0].codigo !== 'A-02-02-02');

  /* o produto NOVO (sem giro, sem caixa conhecida): sem classe — vale B; tudo solto, embaixo; sem a medida da peça: dito */
  r = await pedir('?sku=NOVO&qtd=6');
  assert.deepStrictEqual([r.st, r.o.classe, r.o.casa, r.o.por_caixa, r.o.divisao.solta.pecas, r.o.reserva, r.o.embaixo], [200, null, null, null, 6, null, 'tudo']);
  assert.ok(r.o.solta.sugestoes.length > 0 && r.o.solta.sugestoes.every((x) => W.ZONAS_BAIXO.includes(x.zona) && x.sem_medida), JSON.stringify(r.o.solta));
  assert.ok(r.o.divisao.avisos.includes('produto que vende e ainda sem um lugar fixo de separação: guarde tudo embaixo (🟢 entre o joelho e o ombro, ou 🟡 no alcance da mão), onde a separação pega sem escada'));
  assert.ok(r.o.solta.avisos.includes('nenhuma das posições tem a medida: confira se cabe'));
  assert.ok(r.o.solta.sugestoes.every((x) => /^A-0[23]-01-0[12]$/.test(x.codigo)), 'só as posições CADASTRADAS (a planta tem a A-01, sem etiqueta: não se bipa): ' + JSON.stringify(r.o.solta.sugestoes.map((x) => x.codigo)));

  /* (o Codex, #1380) o produto SEM CLASSE e sem casa com caixa master conhecida: a caixa fechada E as soltas vão embaixo — nunca na
     mesma posição (misturar perde a marca da caixa master). 13 = 1 caixa de 10 + 3 soltas */
  ok(eg.definir({ endereco: 'A-03-02-02', sku: 'NOVOCX', qtd: 10, master: true, por_caixa: 10, medida: { l: 30, a: 20, p: 20 }, quem: 'lucas', agora: AG }));
  r = await pedir('?sku=NOVOCX&qtd=13');
  assert.deepStrictEqual([r.st, r.o.classe, r.o.casa, r.o.divisao.reserva.caixas, r.o.divisao.solta.pecas, r.o.embaixo], [200, null, null, 1, 3, 'tudo'], '(6g2b2) o sem classe sem casa: a caixa fechada também desce');
  { const cr = r.o.reserva.sugestoes.map((x) => x.codigo), cs = r.o.solta.sugestoes.map((x) => x.codigo);
    assert.deepStrictEqual(cr, ['A-02-01-02', 'A-03-01-01'], 'a caixa fechada embaixo');
    assert.deepStrictEqual([cs, r.o.solta.avisos], [[], ['nenhuma posição 🟢/🟡 livre pra peça solta']], 'as soltas NÃO vão pra posição da caixa fechada (as outras embaixo: a casa do DISCO, o palete do PARADO) — dito');
    assert.ok(r.o.reserva.sugestoes.concat(r.o.solta.sugestoes).every((x) => W.ZONAS_BAIXO.includes(x.zona)), 'as duas embaixo (sem classe = B, sem casa)');
    /* (6g3) com o plano: a caixa vai pra A-02-01-02 (a medida do prédio A-02 é conhecida); a A-03-01-01 (sugerida, sem medida) fica fora do
       plano — e as soltas continuam longe dela também (a sugerida pra caixa fechada não vira lugar de peça solta) */
    const pl = await pedir('?sku=NOVOCX&qtd=13&encher=1');
    assert.deepStrictEqual([pl.o.reserva.sugestoes.map((x) => x.codigo), pl.o.reserva.encher, pl.o.solta.sugestoes.map((x) => x.codigo), pl.o.solta.encher],
      [cr, { posicoes: [{ codigo: 'A-02-01-02', zona: 'ouro', pecas: 10, caixas: 1 }], falta: 0 }, cs, { posicoes: [], falta: 3 }]); }
  /* (17/12, 6g2b2) só a caixa fechada, sem solta nem casa: ela também desce — o `embaixo` diz 'tudo' (a tela confirma o alto) */
  r = await pedir('?sku=NOVOCX&qtd=10');
  assert.deepStrictEqual([r.st, r.o.divisao.reserva.caixas, r.o.divisao.solta.pecas, r.o.divisao.casa, r.o.embaixo], [200, 1, 0, null, 'tudo']);
  /* (17/12, 6g3) o plano das soltas não vai pra posição da caixa fechada (nem a do plano dela, nem a sugerida): o MISTO — sem classe, sem
     casa (as duas partes embaixo), com a caixa master conhecida e a medida da peça; 23 = 2 caixas de 10 + 3 soltas */
  ok(eg.definir({ endereco: 'A-03-02-01', sku: 'MISTO', qtd: 10, master: true, por_caixa: 10, medida: { l: 30, a: 20, p: 20 }, quem: 'lucas', agora: AG }));
  assert.ok(require('../lib/galpao-catalogo').importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['9003', 'MISTO', '20', '20', '20', 'Centímetro']], { quando: AG }).ok);
  { const pl = await pedir('?sku=MISTO&qtd=23&encher=1');
    assert.deepStrictEqual([pl.st, pl.o.classe, pl.o.casa, pl.o.divisao.reserva.caixas, pl.o.divisao.solta.pecas, pl.o.embaixo], [200, null, null, 2, 3, 'tudo'], JSON.stringify(pl.o.divisao));
    /* a caixa fechada embaixo (A-02-01-02, a que tem medida; a A-03-01-01 é sugerida sem medida) — e as soltas sem lugar: as outras de
       baixo são a casa do DISCO e o palete do PARADO; nunca as duas da caixa fechada (falta 3, dito) */
    assert.deepStrictEqual([pl.o.reserva.sugestoes.map((x) => [x.codigo, x.porque]), pl.o.reserva.encher, pl.o.solta.sugestoes, pl.o.solta.encher],
      [[['A-02-01-02', '🟢 embaixo, onde a separação pega · cabe mais 1000'], ['A-03-01-01', '🟢 embaixo, onde a separação pega · sem medida: confira se cabe']],
        { posicoes: [{ codigo: 'A-02-01-02', zona: 'ouro', pecas: 20, caixas: 2 }], falta: 0 }, [], { posicoes: [], falta: 3 }], JSON.stringify([pl.o.reserva, pl.o.solta])); }
  ok(eg.definir({ endereco: 'A-03-02-01', sku: 'MISTO', qtd: 0, quem: 'lucas', agora: AG }));   /* (sai: o resto do teste não conta com ele) */
  /* (o Codex, #1380) a bandeja da estante dividida com OUTRO produto: o que sobra não se sabe, mas a caixa que não cabe nem na bandeja
     VAZIA continua fora (nunca "confira se cabe" pro impossível) */
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'G', predioDe: 3, predioAte: 3, nivelDe: 1, nivelAte: 2, aptos: 1 }).enderecos, 'x');
  assert.ok(require('../lib/galpao-medidas').salvar({ codigo: 'G-03', mudancas: [{ campo: 'vao', valor: '90' }, { campo: 'prof', valor: '45' },
    { campo: 'altura', nivel: 2, valor: '55' }, { campo: 'altura', nivel: 3, valor: '100' }, { campo: 'altura', nivel: 4, valor: '185' }] }, 'teste', AG).ok);
  ok(eo.definir({ endereco: 'G-03-02-01', sku: 'FITA', qtd: 2, master: false, quem: 'ana', agora: AG }));
  ok(eg.definir({ endereco: 'A-03-03-01', sku: 'GRANDE', qtd: 4, master: true, por_caixa: 2, medida: { l: 500, a: 500, p: 500 }, quem: 'lucas', agora: AG }));
  r = await pedir('?sku=GRANDE&qtd=4');
  assert.ok(!r.o.reserva.sugestoes.some((x) => x.codigo === 'G-03-02-01'), 'a caixa de 5 m não cabe na bandeja: ' + JSON.stringify(r.o.reserva.sugestoes));
  /* a caixa que cabe, na bandeja dividida (o MIUDO já está lá, com a FITA da GOOD): completa, sem a conta do que sobra ("confira se cabe") */
  ok(eg.definir({ endereco: 'G-03-02-01', sku: 'MIUDO', qtd: 5, master: true, por_caixa: 5, medida: { l: 20, a: 20, p: 20 }, quem: 'lucas', agora: AG }));
  r = await pedir('?sku=MIUDO&qtd=10');
  assert.deepStrictEqual([r.o.reserva.sugestoes[0].codigo, r.o.reserva.sugestoes[0].sem_medida, r.o.reserva.sugestoes[0].cabe_mais], ['G-03-02-01', true, null], JSON.stringify(r.o.reserva.sugestoes));
  /* (o Codex, #1380) a medida da peça pelo código COMO O BLING ESCREVE (a tabela procura na caixa exata): o "minusculo" de 60 cm não
     cabe na bandeja de 45 de fundo — sai da lista (nunca "confira se cabe") */
  assert.ok(require('../lib/galpao-catalogo').importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['9001', 'minusculo', '60', '60', '60', 'Centímetro']], { quando: AG }).ok);
  r = await pedir('?sku=minusculo&qtd=1');
  assert.deepStrictEqual([r.st, r.o.sku, r.o.divisao.solta.pecas], [200, 'MINUSCULO', 1]);
  assert.ok(!r.o.solta.sugestoes.some((x) => /^G-03/.test(x.codigo)), 'a peça de 60 cm não cabe nas bandejas: ' + JSON.stringify(r.o.solta.sugestoes));
  /* (o Codex, #1380) a bandeja dividida que SÓ ELE já enche (40 = 8 caixas de 5, a conta da bandeja): não cabe mais — nunca "confira" */
  ok(eg.definir({ endereco: 'G-03-02-01', sku: 'MIUDO', qtd: 40, master: true, por_caixa: 5, medida: { l: 20, a: 20, p: 20 }, quem: 'lucas', agora: AG }));
  r = await pedir('?sku=MIUDO&qtd=10');
  assert.ok(!r.o.reserva.sugestoes.some((x) => x.codigo === 'G-03-02-01'), JSON.stringify(r.o.reserva.sugestoes));
  /* (o Codex, #1380) a casa do produto SEM caixa master: a capacidade pela medida da peça (20 cm: 16 cabem na bandeja G-03-01-01) — cheia,
     o que chega vai pra outra posição */
  assert.ok(require('../lib/galpao-catalogo').importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
    ['9001', 'minusculo', '60', '60', '60', 'Centímetro'], ['9002', 'PECA', '20', '20', '20', 'Centímetro']], { quando: AG + 1 }).ok);
  { const g = JSON.parse(fs.readFileSync(path.join(gira, GI.ARQUIVO), 'utf8')); g.produtos.PECA = pr(); fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify(g)); }
  ok(eg.definir({ endereco: 'G-03-01-01', sku: 'PECA', qtd: 16, master: false, quem: 'lucas', agora: AG }));
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'PECA', codigo: 'G-03-01-01', quem: 'chefe', agora: AG }));
  r = await pedir('?sku=PECA&qtd=3');
  assert.deepStrictEqual([r.o.casa.codigo, r.o.divisao.casa.pecas, r.o.divisao.solta.pecas], ['G-03-01-01', 0, 3], JSON.stringify(r.o.divisao));
  ok(eg.definir({ endereco: 'G-03-01-01', sku: 'PECA', qtd: 10, master: false, quem: 'lucas', agora: AG }));
  r = await pedir('?sku=PECA&qtd=9');
  assert.deepStrictEqual([r.o.divisao.casa.pecas, r.o.divisao.solta.pecas], [6, 3], 'cabem 6 (16 − 10) na casa; o resto, em outra');
  /* (6g3) o plano das soltas: as posições, na ordem, peça por peça — o que se sabe que cabe; a sem medida fica de fora (falta) */
  { const pl = await pedir('?sku=PECA&qtd=9&encher=1'), sg = pl.o.solta.sugestoes, en = pl.o.solta.encher;
    assert.deepStrictEqual(sg.map((x) => x.codigo), r.o.solta.sugestoes.map((x) => x.codigo), 'as sugeridas de sempre');
    assert.ok(en.posicoes.length > 0 && en.posicoes.every((x) => !('caixas' in x) && Number.isInteger(x.pecas) && x.pecas > 0), JSON.stringify(en));
    assert.strictEqual(en.posicoes.reduce((t, x) => t + x.pecas, 0) + en.falta, 3, 'o plano fecha com as 3 soltas');
    assert.ok(en.posicoes.every((x) => W.ZONAS_BAIXO.includes(x.zona)), 'as soltas embaixo'); }
  /* (o Codex, #1380) a casa dividida com o produto da GOOD: a capacidade da peça (16) continua teto — cheia, nada vai pra lá */
  ok(eg.definir({ endereco: 'G-03-01-01', sku: 'PECA', qtd: 16, master: false, quem: 'lucas', agora: AG }));
  ok(eo.definir({ endereco: 'G-03-01-01', sku: 'FITA', qtd: 1, master: false, quem: 'ana', agora: AG }));
  r = await pedir('?sku=PECA&qtd=3');
  assert.deepStrictEqual([r.o.casa.outros, r.o.divisao.casa.pecas, r.o.divisao.solta.pecas], [['FITA'], 0, 3], JSON.stringify(r.o.divisao));
  ok(eo.definir({ endereco: 'G-03-01-01', sku: 'FITA', qtd: 0, quem: 'ana', agora: AG }));
  fs.unlinkSync(GFIX.arquivo(gira));
  /* (o Codex, #1380) o GIRO que não leu: a sugestão sai, mas dita — o C não passa calado por "sem classe" */
  { const gtxt = fs.readFileSync(path.join(gira, GI.ARQUIVO), 'utf8');
    fs.writeFileSync(path.join(gira, GI.ARQUIVO), '{x');
    r = await pedir('?sku=PARADO&qtd=20');
    assert.ok(r.st === 200 && typeof r.o.giro_erro === 'string' && r.o.avisos.some((a) => /^o giro da Magazine Girassol não leu \(.+\): as classes e as casas dela ficam de fora — confira a sugestão$/.test(a)), JSON.stringify([r.o.giro_erro, r.o.avisos]));
    fs.writeFileSync(path.join(gira, GI.ARQUIVO), gtxt);
    r = await pedir('?sku=PARADO&qtd=20');
    assert.deepStrictEqual([r.o.giro_erro, r.o.avisos], [undefined, []]); }
  /* (o Codex, #1380) a CASA FIXADA com outro produto contado (a GOOD com o OUTRO no palete): nada vai pra lá, dito; a resposta diz quem */
  ok(eo.definir({ endereco: 'A-02-01-02', sku: 'OUTRO', qtd: 100, master: false, quem: 'ana', agora: AG }));
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'DISCO', codigo: 'A-02-01-02', quem: 'chefe', agora: AG }));
  r = await pedir('?sku=DISCO&qtd=7');
  assert.deepStrictEqual([r.o.casa.codigo, r.o.casa.outros, r.o.divisao.casa.pecas, r.o.divisao.avisos], ['A-02-01-02', ['OUTRO'], 0, ['na casa A-02-01-02 tem outro produto contado (OUTRO): nada vai pra lá — confira a casa']]);
  fs.unlinkSync(GFIX.arquivo(gira));
  ok(eo.definir({ endereco: 'A-02-01-02', sku: 'OUTRO', qtd: 0, quem: 'ana', agora: AG }));
  /* (o Codex, #1380) a PLANTA que não lê (as áreas de defeito do admin somem): nada sugerido — nem as casas */
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, '{x'); require('../lib/galpao-planta').recarregar();
  r = await pedir('?sku=DISCO&qtd=35');
  assert.deepStrictEqual([r.st, /^a planta do galpão não pôde ser lida \(.+\) — sem saber o que é área de defeito, nada é sugerido; chame o suporte$/.test(r.o.erro)], [409, true], JSON.stringify(r.o));
  { const res = {}; await hGira({ headers: { cookie: 'ok' } }, res, new URL('http://x/girassol/localizacao-casas'), 'GET'); assert.strictEqual(res.st, 409, 'a 🏠 Casas também'); }
  fs.unlinkSync(process.env.GALPAO_PLANTA_FILE); require('../lib/galpao-planta').recarregar();
  assert.strictEqual((await pedir('?sku=DISCO&qtd=35')).st, 200);
  /* a vizinha fora do ar: nada sugerido no escuro */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  r = await pedir('?sku=DISCO&qtd=35');
  assert.deepStrictEqual([r.st, r.o.erro], [502, 'sem a resposta da GOOD Import (caiu): não dá pra sugerir onde guardar — a posição que parece livre pode ter o produto dela']);
  /* sem vizinha (a AMB, o galpão de uma empresa só): sugere com o que é daqui */
  vizinha = null;
  assert.strictEqual((await pedir('?sku=DISCO&qtd=35')).st, 200);

  /* o cadastro das etiquetas que não lê: erro dito (nunca "nenhuma posição" calado) */
  const cadTxt = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, '{x');
  r = await pedir('?sku=DISCO&qtd=35');
  assert.deepStrictEqual([r.st, r.o.ok], [500, false], JSON.stringify(r.o));
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, cadTxt);
  assert.strictEqual((await pedir('?sku=DISCO&qtd=35')).st, 200);
  /* a parte de cada empresa: o detalhe só com `detalhe=1` (a 🏠 Casas não leva), o produto só com o SKU */
  const pt = await hGira.atender('chefe', '/localizacao-casas', 'GET', {});
  assert.ok(!('itens' in pt.corpo) && !('produto' in pt.corpo));
  const pd = await hGira.atender('chefe', '/localizacao-casas', 'GET', { detalhe: '1', sku: 'disco' });
  assert.deepStrictEqual(pd.corpo.itens['A-02-02-01'], [{ sku: 'DISCO', qtd: 20, master: true, por_caixa: 10, medida: CX }]);
  assert.deepStrictEqual([pd.corpo.produto.sku, pd.corpo.produto.classe, pd.corpo.produto.caixa.por_caixa, pd.corpo.produto.kg_peca], ['DISCO', 'A', 10, null]);
  assert.ok(!('produto' in (await hGira.atender('chefe', '/localizacao-casas', 'GET', { detalhe: '1' })).corpo));

  _fim = true;
  console.log('ok — 📥 onde guardar, a rota: qualquer sessão, o pedido conferido; a divisão com a casa (sugerida e fixada); a reserva no alto completando a caixa igual dele (nunca outra medida, nunca a posição da outra empresa); o C, o sem classe; a vizinha fora: 502; leitura');
})().catch((e) => { console.error(e); process.exit(1); });
