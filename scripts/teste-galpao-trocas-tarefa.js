'use strict';
/* 19/12 — 🔁 A TROCA DE LUGAR NA 📋 FILA E A CASA GRAVADA NO MOVIMENTO (passo 8b3c do docs/NORTE-ESTOQUE-INTELIGENTE.md), com as peças
   de produção: a lista da semana guardada (lib/galpao-troca), o estado de agora (lib/checkout/rotas-galpao-local › trocasParaTarefas),
   a tarefa (lib/checkout/rotas-galpao-tarefas + lib/galpao-tarefas) e o ➡️ Mover de verdade (POST /localizacao-mover, que no fim
   grava a casa — casasDasTrocas). Confere: os dois por trocar viram a tarefa 🟢 com a data da lista; quem desceu primeiro → "falta o Y
   subir"; quem subiu primeiro → "falta o X descer"; o lançamento que termina grava a casa fixada de quem desce (com quem lançou) e a
   tarefa some; a casa que outro produto ganhou na semana (daqui ou da vizinha) não é tomada; a vizinha que não responde não deixa
   gravar (e o próximo lançamento grava); a casa dele fixada em outro lugar tira a troca; o que não lê vira aviso, nunca "nenhuma
   tarefa" calado, e não trava o lançamento; e a área de defeito fica fora. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-trocas-tarefa-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GT = require('../lib/galpao-troca');
const GFIX = require('../lib/galpao-casas-fixas');
const R = require('../lib/checkout/rotas-galpao-local');
const RT = require('../lib/checkout/rotas-galpao-tarefas');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 19, 12, 0, 0);
const EM = '2026-12-19T06:40:00.000Z';

(async () => {
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') }), eo = GE.criar({ arquivo: path.join(good, 'galpao-estoque.json') });
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  let relogio = AG, defeitos = [], foraPlanta = [], plantaErro = null;
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => defeitos.indexOf(e) >= 0, vizinha: viz,
    posicaoNaPlanta: (c) => (foraPlanta.indexOf(c) >= 0 ? { existe: false, erro: c + ' saiu da planta' } : { existe: true }), erroDaPlanta: () => plantaErro });
  let vizinha = null;
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  const vzOk = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  vizinha = vzOk;
  const hTar = RT.criar({ prefixo: '/girassol', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null),
    souAdmin: () => false, CACHE_DIR: gira, agora: () => relogio, ehDefeito: (e) => defeitos.indexOf(e) >= 0, trocas: (q) => hGira.trocasParaTarefas(q) });
  const fila = async () => { const res = {}; await hTar({ headers: { cookie: 'est' } }, res, new URL('http://x/girassol/galpao-tarefas'), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; };
  const daTroca = (o) => o.tarefas.filter((t) => t.tipo === 'troca');
  const mover = async (de, para, sku, qtd) => { const res = {}; await hGira({ headers: { cookie: 'est' }, corpo: { de, para, sku, qtd } }, res, new URL('http://x/girassol/localizacao-mover'), 'POST'); return res; };
  const fixas = (dir) => GFIX.ler(GFIX.arquivo(dir)).fixas;
  const ARQ = GT.arquivo(gira);
  const PROPOSTA = { empresa: 'girassol', sku: 'LUM', nome: 'Luminária', classe: 'A', visitas_semana: 42, de: 'A-02-03-01', de_zona: 'empilhadeira', para: 'A-02-01-02', para_zona: 'ouro',
    qtd: 6, solta: true, ganho_semana: 42, sobe: { qtd: 3, solta: true, sku: 'COLA', classe: null, visitas_semana: 0, nome: 'Cola' }, peso_nao_sabido: true };
  const lista = (props) => ok(GT.gravar(ARQ, { em: EM, propostas: props || [PROPOSTA], resumo: { trocas: 1, ganho_semana: 42, sem_casa_no_alto: 1, sem_par: 0 }, avisos: [], inventario_terminado: true }));
  /* o galpão como a lista o viu: a LUM (6 soltas) no alto, a COLA (3 soltas) embaixo; e a lista de novo, sem as marcas (`props`: as
     propostas; false: sem a lista) */
  const montar = (props) => {
    if (props === false) { try { fs.unlinkSync(ARQ); } catch (e) { /* (não tinha) */ } } else lista(props);
    for (const [e, s] of [['A-02-03-01', 'COLA'], ['A-02-01-02', 'LUM'], ['A-02-02-02', 'LUM']]) eg.definir({ endereco: e, sku: s, qtd: 0, quem: 'teste', agora: relogio++ });
    ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 6, master: false, produto: { nome: 'Luminária', img: null }, quem: 'teste', agora: relogio++ }));
    ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 3, master: false, produto: { nome: 'Cola', img: null }, quem: 'teste', agora: relogio++ }));
    for (const d of [gira, good]) { try { fs.unlinkSync(GFIX.arquivo(d)); } catch (e) { /* (não tinha) */ } }
  };

  /* ═══ sem a lista: nenhuma troca, sem aviso ═══ */
  montar(false);
  { const o = await fila(); assert.deepStrictEqual([daTroca(o), o.avisos], [[], []]); }

  /* ═══ 1. os dois por trocar: a tarefa 🟢, com a data da lista; o peso que não se sabe, dito ═══ */
  lista();
  { const t = daTroca(await fila());
    assert.deepStrictEqual(t.map((x) => [x.id, x.prioridade, x.titulo, x.detalhe, x.posicao, x.sku, x.criada_em, x.link]), [['sis:tr:A-02-03-01|LUM', 'verde',
      'Trocar de lugar: LUM (A-02-03-01) ↔ COLA (A-02-01-02)',
      'o LUM desce pra A-02-01-02 (a casa nova dele) e o COLA sobe pra A-02-03-01 — 42 idas ao alto a menos por semana — confira o peso do COLA antes de subir; leve com o ➡️ Mover no 📍 Mapeamento',
      'A-02-03-01', 'LUM', EM, '/girassol/localizacao?pos=A-02-03-01']], JSON.stringify(t)); }
  /* (quem pega a tarefa: a fonte leu — a pega vale) */
  { const res = {}; await hTar({ headers: { cookie: 'est' }, corpo: { id: 'sis:tr:A-02-03-01|LUM' } }, res, new URL('http://x/girassol/galpao-tarefas-pegar'), 'POST');
    assert.deepStrictEqual([res.st, res.o.tarefa && res.o.tarefa.estado, res.o.tarefa && res.o.tarefa.pegou.quem], [200, 'minha', 'lucas'], JSON.stringify(res.o)); }

  /* ═══ 2. quem desce primeiro: "falta o COLA subir"; a casa ainda não ═══ */
  { const r = await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    assert.strictEqual(r.st, 200, JSON.stringify(r.o));
    const t = daTroca(await fila());
    assert.deepStrictEqual(t.map((x) => [x.detalhe, x.posicao, x.link]), [['o LUM já desceu — falta o COLA subir pra A-02-03-01 — 42 idas ao alto a menos por semana — confira o peso do COLA antes de subir; leve com o ➡️ Mover no 📍 Mapeamento',
      'A-02-01-02', '/girassol/localizacao?pos=A-02-01-02']]);
    assert.deepStrictEqual(fixas(gira), {}, 'a casa só no fim'); }
  /* ═══ 3. o lançamento que termina: a casa nova gravada, com quem lançou; a tarefa some ═══ */
  { relogio += 1000;
    const r = await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.strictEqual(r.st, 200, JSON.stringify(r.o));
    const f = fixas(gira);
    assert.deepStrictEqual(f, { LUM: { codigo: 'A-02-01-02', por: 'lucas (🔁 troca)', em: new Date(relogio).toISOString() } });
    /* (o Codex, #1417) a troca fica MARCADA como feita na lista: o admin que solta a casa depois não a vê voltar */
    assert.deepStrictEqual(GT.ler(ARQ).lista.feitas, { 'A-02-03-01|LUM': { em: new Date(relogio).toISOString(), por: 'lucas (🔁 troca)', casa: 'A-02-01-02' } });
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: '', quem: 'chefe', agora: relogio }));
    await hGira.depoisDaSeparacao({ sku: 'PRATO', quem: 'ana', esvaziou: false });
    assert.deepStrictEqual([fixas(gira), (await hGira.trocasParaTarefas('x')).trocas.map((x) => x.estado)], [{}, ['feita']], 'solta: fica solta');
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: 'A-02-01-02', quem: 'chefe', agora: relogio }));
    const pegas = () => (JSON.parse(fs.readFileSync(require('../lib/galpao-tarefas').arquivo(gira), 'utf8')).pegas || {});
    assert.ok(pegas()['sis:tr:A-02-03-01|LUM'], 'a pega estava lá');
    assert.deepStrictEqual(daTroca(await fila()), []);
    /* a pega da troca que terminou sai quando alguém pega outra (a fonte das trocas leu: ela acabou mesmo) */
    ok(eg.definir({ endereco: 'A-03-03-01', sku: 'PRATO', qtd: 2, master: false, quem: 'teste', agora: relogio++ }));
    ok(eg.definir({ endereco: 'A-03-01-01', sku: 'FITA', qtd: 2, master: false, quem: 'teste', agora: relogio++ }));
    lista([PROPOSTA, Object.assign({}, PROPOSTA, { sku: 'PRATO', de: 'A-03-03-01', para: 'A-03-01-01', sobe: Object.assign({}, PROPOSTA.sobe, { sku: 'FITA' }) })]);
    relogio += 1000;
    const res = {}; await hTar({ headers: { cookie: 'est' }, corpo: { id: 'sis:tr:A-03-03-01|PRATO' } }, res, new URL('http://x/girassol/galpao-tarefas-pegar'), 'POST');
    assert.strictEqual(res.st, 200, JSON.stringify(res.o));
    assert.deepStrictEqual(Object.keys(pegas()), ['sis:tr:A-03-03-01|PRATO'], 'a pega da troca que terminou saiu');
    lista();
    for (const [e, s] of [['A-03-03-01', 'PRATO'], ['A-03-01-01', 'FITA']]) ok(eg.definir({ endereco: e, sku: s, qtd: 0, quem: 'teste', agora: relogio++ }));
    assert.deepStrictEqual((await hGira.trocasParaTarefas('x')).trocas.map((x) => x.estado), ['feita']);
    /* (outro lançamento depois: nada muda) */
    ok(eg.definir({ endereco: 'A-02-02-02', sku: 'LUM', qtd: 1, master: false, quem: 'teste', agora: relogio++ }));
    assert.strictEqual((await mover('A-02-02-02', 'A-02-01-02', 'LUM', 1)).st, 200);
    assert.deepStrictEqual(fixas(gira).LUM.codigo, 'A-02-01-02'); }

  /* ═══ 4. quem sobe primeiro: "falta o LUM descer"; e o lançamento da contagem (não só o Mover) também termina ═══ */
  montar();
  { assert.strictEqual((await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3)).st, 200);
    const t = daTroca(await fila());
    assert.deepStrictEqual(t.map((x) => [x.detalhe, x.posicao]), [['o COLA já saiu — falta o LUM descer pra A-02-01-02 (a casa nova dele) — 42 idas ao alto a menos por semana — confira o peso do COLA antes de subir; leve com o ➡️ Mover no 📍 Mapeamento', 'A-02-03-01']]);
    const res = {}; await hGira({ headers: { cookie: 'est' }, corpo: { codigo: 'A-02-01-02', sku: 'LUM', qtd: 6, master: false } }, res, new URL('http://x/girassol/localizacao-definir'), 'POST');
    assert.strictEqual(res.st, 200, JSON.stringify(res.o));
    assert.deepStrictEqual(fixas(gira).LUM.codigo, 'A-02-01-02', 'a contagem que deixou a troca pronta grava a casa'); }

  /* ═══ 5. a posição virou a casa de OUTRO produto na semana: não é tomada ═══ */
  /* (daqui: a casa fixada do PRATO) */
  montar();
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'PRATO', codigo: 'A-02-01-02', quem: 'chefe', agora: relogio }));
  { assert.deepStrictEqual(daTroca(await fila()), [], 'a troca sai da fila');
    await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6); await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.deepStrictEqual(Object.keys(fixas(gira)), ['PRATO'], 'a do PRATO fica'); }
  /* (da vizinha: a casa fixada da BROCA, da GOOD) — a tarefa segue (a vizinha só é lida pra gravar), a casa não é gravada */
  montar();
  ok(GFIX.gravar(GFIX.arquivo(good), { sku: 'BROCA', codigo: 'A-02-01-02', quem: 'chefe', agora: relogio }));
  { assert.strictEqual(daTroca(await fila()).length, 1);
    await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6); await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.deepStrictEqual(fixas(gira), {}, 'a casa da GOOD fica');
    assert.deepStrictEqual(daTroca(await fila()), [], 'pronta: nada mais a fazer na fila'); }

  /* ═══ 6. a vizinha que não responde não deixa gravar — o próximo lançamento grava ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
    const r = await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.strictEqual(r.st, 200, 'o lançamento segue');
    assert.deepStrictEqual(fixas(gira), {});
    vizinha = vzOk;
    ok(eg.definir({ endereco: 'A-02-02-02', sku: 'LUM', qtd: 1, master: false, quem: 'teste', agora: relogio++ }));
    assert.strictEqual((await mover('A-02-02-02', 'A-02-01-02', 'LUM', 1)).st, 200);
    assert.deepStrictEqual(fixas(gira).LUM.codigo, 'A-02-01-02', 'o próximo lançamento gravou'); }

  /* ═══ 7. a casa dele fixada em outro lugar (o admin, na semana): a troca sai ═══ */
  montar();
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: 'A-03-01-01', quem: 'chefe', agora: relogio }));
  { assert.deepStrictEqual(daTroca(await fila()), []);
    await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6); await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.strictEqual(fixas(gira).LUM.codigo, 'A-03-01-01', 'a do admin fica'); }
  /* quem desce sumiu dos dois lugares (vendeu tudo, foi pra outra posição): a troca sai */
  montar();
  { await mover('A-02-03-01', 'A-03-02-02', 'LUM', 6);
    assert.deepStrictEqual(daTroca(await fila()), []);
    assert.deepStrictEqual((await hGira.trocasParaTarefas('x')).trocas.map((x) => x.estado), ['mudou']); }

  /* ═══ 8. o que não lê: aviso (nunca "nenhuma tarefa" calado), e o lançamento não trava ═══ */
  montar();
  { fs.writeFileSync(GFIX.arquivo(gira), '{ torto');
    const o = await fila();
    assert.deepStrictEqual([daTroca(o), o.avisos.filter((a) => /trocas/.test(a)).map((a) => /^as 🔁 trocas de lugar não carregaram: as casas fixadas daqui não leram \(.+\)$/.test(a))], [[], [true]], JSON.stringify(o.avisos));
    await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    const r = await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.strictEqual(r.st, 200, 'o lançamento segue');
    assert.strictEqual(fs.readFileSync(GFIX.arquivo(gira), 'utf8'), '{ torto', 'nada gravado por cima'); }
  montar();
  fs.writeFileSync(ARQ, '{ torto');
  { const o = await fila();
    assert.deepStrictEqual(o.avisos.filter((a) => /trocas/.test(a)).map((a) => /^as 🔁 trocas de lugar não carregaram: o arquivo das 🔁 trocas está estragado/.test(a)), [true]);
    assert.strictEqual((await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6)).st, 200); }
  /* (o Codex, #1417) a contagem que não lê é erro (nunca "a troca mudou"): a fila avisa e a pega fica */
  lista();
  montar();
  { const res = {}; await hTar({ headers: { cookie: 'est' }, corpo: { id: 'sis:tr:A-02-03-01|LUM' } }, res, new URL('http://x/girassol/galpao-tarefas-pegar'), 'POST');
    assert.strictEqual(res.st, 200, JSON.stringify(res.o));
    const arqE = path.join(gira, 'galpao-estoque.json'), bom = fs.readFileSync(arqE, 'utf8');
    fs.writeFileSync(arqE, '{ torto');
    const t = await hGira.trocasParaTarefas('x');
    const o = await fila();
    fs.writeFileSync(arqE, bom);
    assert.deepStrictEqual([t.ok, /^a contagem do galpão não leu \(.+\)$/.test(t.erro)], [false, true], JSON.stringify(t));
    assert.deepStrictEqual(o.avisos.filter((a) => /trocas/.test(a)).map((a) => /^as 🔁 trocas de lugar não carregaram: a contagem do galpão não leu/.test(a)), [true], JSON.stringify(o.avisos));
    /* (de volta a contagem: a tarefa volta, ainda com quem pegou) */
    assert.deepStrictEqual(daTroca(await fila()).map((x) => x.estado), ['minha']);
    /* (o cadastro das posições que não lê, também) */
    const arqC = process.env.GALPAO_ENDERECOS_FILE, cad = fs.readFileSync(arqC, 'utf8');
    fs.writeFileSync(arqC, '{ torto');
    const t2 = await hGira.trocasParaTarefas('x');
    fs.writeFileSync(arqC, cad);
    assert.deepStrictEqual([t2.ok, /^o cadastro das posições não leu \(.+\)$/.test(t2.erro)], [false, true], JSON.stringify(t2)); }
  /* a proposta torta da lista não vira tarefa */
  montar([PROPOSTA, null, Object.assign({}, PROPOSTA, { sku: '' }), Object.assign({}, PROPOSTA, { sobe: null }), Object.assign({}, PROPOSTA, { de: 'A-03-03-01', sobe: { sku: 5 } })]);
  { assert.strictEqual(daTroca(await fila()).length, 1); }

  /* ═══ 10. (o Codex, #1417) o admin fixa a casa enquanto a vizinha responde: a dele fica (tudo é lido de novo depois de esperar) ═══ */
  lista();
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => {
      if (a[1] === '/localizacao-casas') ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: 'A-03-01-01', quem: 'chefe', agora: relogio }));
      return hGood.atender(...a);
    } } };
    assert.strictEqual((await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3)).st, 200);
    vizinha = vzOk;
    assert.deepStrictEqual(fixas(gira), { LUM: { codigo: 'A-03-01-01', por: 'chefe', em: new Date(relogio).toISOString() } }, 'a do admin, que chegou no meio, fica'); }
  /* e alguém lança no meio (quem sobe volta pra lá): nada gravado */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => {
      if (a[1] === '/localizacao-casas') ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 1, master: false, quem: 'teste', agora: relogio++ }));
      return hGood.atender(...a);
    } } };
    assert.strictEqual((await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3)).st, 200);
    vizinha = vzOk;
    assert.deepStrictEqual(fixas(gira), {}, 'a COLA voltou no meio: não está pronta'); }

  /* ═══ 11. (o Codex, #1417) a posição que virou área de defeito, saiu da planta, ou a planta que não lê: a casa não vai pra lá ═══ */
  for (const [nome, antes, depois] of [['defeito', () => { defeitos = ['A-02-01-02']; }, () => { defeitos = []; }],
    ['fora da planta', () => { foraPlanta = ['A-02-01-02']; }, () => { foraPlanta = []; }], ['a planta ilegível', () => { plantaErro = 'ilegível'; }, () => { plantaErro = null; }]]) {
    montar();
    await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    antes();
    ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 0, quem: 'teste', agora: relogio++ }));
    await hGira.depoisDaSeparacao({ sku: 'COLA', quem: 'lucas', esvaziou: false });
    const t = await hGira.trocasParaTarefas('x');
    depois();
    assert.deepStrictEqual(fixas(gira), {}, nome);
    if (nome === 'a planta ilegível') assert.deepStrictEqual(t, { ok: false, erro: 'a planta do galpão não leu (ilegível): sem saber o que é área de defeito, nenhuma troca' });
    else assert.deepStrictEqual(t.trocas.map((x) => x.estado), ['mudou'], nome);
  }
  /* (a de origem também: quem sobe não vai pra área de defeito) */
  montar();
  defeitos = ['A-02-03-01'];
  assert.deepStrictEqual((await hGira.trocasParaTarefas('x')).trocas.map((x) => x.estado), ['mudou']);
  defeitos = [];

  /* ═══ 12. (o Codex, #1417) a separação (e a entrada) que termina a troca também grava ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    /* a separação tirou as 3 da COLA (a contagem, sem a rota da 📍 Localização) e chama o depois dela */
    ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 0, quem: 'separacao', agora: relogio++ }));
    assert.deepStrictEqual(fixas(gira), {});
    await hGira.depoisDaSeparacao({ sku: 'COLA', quem: 'ana', esvaziou: true });
    assert.deepStrictEqual(fixas(gira).LUM, { codigo: 'A-02-01-02', por: 'ana (🔁 troca)', em: new Date(relogio).toISOString() }); }
  /* ═══ 13. e o que escapou, a madrugada grava (antes de a lista do sábado trocar) ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 0, quem: 'outro', agora: relogio++ }));
    const r0 = relogio; relogio = Date.UTC(2026, 11, 25, 6, 30, 0);   /* (a madrugada de sexta 25/12) */
    const n = await hGira.trocasDaNoite();
    assert.deepStrictEqual([n, fixas(gira).LUM && fixas(gira).LUM.codigo, fixas(gira).LUM && fixas(gira).LUM.por],
      [{ ok: true, texto: 'só no sábado (D8) — a lista da semana fica como está · 🏠 a casa nova de 1 troca gravada' }, 'A-02-01-02', 'madrugada (🔁 troca)']);
    assert.deepStrictEqual(await hGira.trocasDaNoite(), { ok: true, texto: 'só no sábado (D8) — a lista da semana fica como está' }, 'a outra noite: nada a gravar');
    relogio = r0; }

  /* ═══ 14. (o Codex, #1417) a troca que terminou pela casa que o admin fixou também fica marcada (soltar depois não a refaz) ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: 'A-02-01-02', quem: 'chefe', agora: relogio }));
    await hGira.depoisDaSeparacao({ sku: 'PRATO', quem: 'ana', esvaziou: false });
    assert.deepStrictEqual(GT.ler(ARQ).lista.feitas, { 'A-02-03-01|LUM': { em: new Date(relogio).toISOString(), por: null, casa: 'A-02-01-02' } });
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: '', quem: 'chefe', agora: relogio }));
    await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    assert.deepStrictEqual(fixas(gira), {}, 'a troca já estava feita: a casa solta fica'); }

  /* ═══ 15. (o Codex, #1417) a casa que não gravou segura a lista no sábado; a madrugada seguinte grava e troca a lista atrasada ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
    await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    const r0 = relogio, antes = fs.readFileSync(ARQ, 'utf8');
    relogio = Date.UTC(2026, 11, 26, 6, 40, 0);   /* (o sábado seguinte, 26/12) */
    const n = await hGira.trocasDaNoite();
    assert.deepStrictEqual(n, { ok: false, erro: 'as 🔁 trocas que terminaram não foram conferidas ou gravadas (sem as casas fixadas da GOOD Import (caiu)) — a lista da semana fica até dar certo' });
    assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'a lista não trocou');
    vizinha = vzOk;
    relogio = Date.UTC(2026, 11, 27, 6, 40, 0);   /* (o domingo: a lista é da semana passada — troca agora, depois de gravar a casa) */
    const n2 = await hGira.trocasDaNoite();
    assert.deepStrictEqual([fixas(gira).LUM && fixas(gira).LUM.codigo, n2.ok, /^o giro da Magazine Girassol não leu/.test(n2.erro)], ['A-02-01-02', false, true], JSON.stringify(n2));
    assert.ok(GT.ler(ARQ).lista.feitas['A-02-03-01|LUM'], 'marcada antes de tentar a lista nova');
    relogio = r0; }

  /* ═══ 16. a casa gravou mas a marca não (a lista não deu pra regravar): pendente — a lista fica; a madrugada seguinte marca ═══ */
  montar();
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 0, quem: 'outro', agora: relogio++ }));
    const tranca = ARQ + '.tmp-' + process.pid;
    fs.mkdirSync(tranca);
    const r0 = relogio, antes = fs.readFileSync(ARQ, 'utf8');
    relogio = Date.UTC(2026, 11, 26, 6, 40, 0);
    const n = await hGira.trocasDaNoite();
    fs.rmdirSync(tranca);
    assert.deepStrictEqual([n.ok, /^as 🔁 trocas que terminaram não foram conferidas ou gravadas \(não gravou a lista das 🔁 trocas .+\) — a lista da semana fica até dar certo · 🏠 a casa nova de 1 troca gravada$/.test(n.erro),
      fs.readFileSync(ARQ, 'utf8') === antes, fixas(gira).LUM && fixas(gira).LUM.codigo], [false, true, true, 'A-02-01-02'], JSON.stringify(n));
    relogio = Date.UTC(2026, 11, 26, 12, 0, 0);
    await hGira.depoisDaSeparacao({ sku: 'PRATO', quem: 'ana', esvaziou: false });
    assert.deepStrictEqual(GT.ler(ARQ).lista.feitas['A-02-03-01|LUM'], { em: new Date(relogio).toISOString(), por: null, casa: 'A-02-01-02' }, 'a próxima vez marca');
    relogio = r0; }

  /* ═══ 17. (o Codex, #1417) a troca que virou 'mudou' pela casa fixada da vizinha não segura a lista da semana ═══ */
  montar();
  ok(GFIX.gravar(GFIX.arquivo(good), { sku: 'BROCA', codigo: 'A-02-01-02', quem: 'chefe', agora: relogio }));
  { await mover('A-02-03-01', 'A-02-01-02', 'LUM', 6);
    await mover('A-02-01-02', 'A-02-03-01', 'COLA', 3);
    const r0 = relogio;
    relogio = Date.UTC(2026, 11, 26, 6, 40, 0);
    const n = await hGira.trocasDaNoite();
    relogio = r0;
    try { fs.unlinkSync(GFIX.arquivo(good)); } catch (e) { /* (não tinha) */ }
    assert.deepStrictEqual([n.ok, /^o giro da Magazine Girassol não leu/.test(n.erro || ''), fixas(gira)], [false, true, {}], 'não segura: vai até a conta nova (que aqui para no giro) — ' + JSON.stringify(n)); }

  /* ═══ 9. a área de defeito fica fora ═══ */
  defeitos = ['A-02-01-02'];
  { assert.deepStrictEqual(daTroca(await fila()), []); }
  defeitos = [];

  /* as três empresas recebem as trocas nas tarefas (a peça única das rotas de operação) */
  assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('trocas: (quem) => _rotasGalpaoLocal.trocasParaTarefas(quem) });'), 'as tarefas sem as trocas');

  _fim = true;
  console.log('ok — 🔁 a troca na 📋 fila: a tarefa 🟢 com a data da lista e o que falta (subir, descer); o lançamento que termina (o Mover ou a contagem) grava a casa nova com quem lançou e a tarefa some; a casa de outro produto (daqui ou da vizinha) não é tomada; a vizinha que não responde segura e o próximo grava; a casa dele fixada em outro lugar e quem sumiu tiram a troca; o que não lê é aviso e não trava o lançamento; a área de defeito fica fora');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
