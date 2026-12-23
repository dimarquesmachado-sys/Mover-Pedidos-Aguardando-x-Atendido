'use strict';
/* 22/12 (Codex A084) — A REVISÃO DIÁRIA DOS XMLs SALVOS DÁ A VEZ A TODO MUNDO.
   Antes: 30 notas normais que seguem ausentes no Bling gastavam as 60 consultas do teto (duas listas cada), toda rodada, e
   a cancelada antiga — sempre por último — nunca era conferida. Aqui, com a função de produção (ml-full.js ›
   reconciliarSalvas), o disco de verdade e o Bling simulado só no `fetch`:
     A. o caso da ficha — 30 ausentes + 1 cancelada antiga, teto 60: a cancelada é consultada JÁ na 1ª revisão;
     B. com o conjunto parado, em 3 revisões TODAS as chaves tiveram a vez, sem passar do teto em nenhuma;
     C. a ordem sobrevive ao reinício (fica em arquivo, por empresa) e uma empresa não mexe na vez da outra;
     D. o que a reserva das canceladas não usa volta pras notas normais; sem cancelada não há reserva. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlfull-rodizio-'));
process.env.ML_FULL_DIR = dir;
require('./_porteiro-relogio-de-teste');   /* (A085) a varredura pede a vez ao porteiro: aqui se mede a ordem e o teto, não o ritmo */
const I = require('../ml-full')._interno;
const vigia = setTimeout(() => { console.error('✗ o teste não terminou em 60 s'); process.exit(1); }, 60000);

const chave = (i) => '3526091234567800019055002' + String(100000000 + i) + '1' + String(100000000 + i);
const xml = (i) => '<nfeProc><NFe><infNFe Id="NFe' + chave(i) + '"><ide><tpNF>1</tpNF></ide></infNFe></NFe></nfeProc>';
const TETO = 60;

(async () => {
  assert.strictEqual(chave(1).length, 44);
  for (const p of ['saida', 'canceladas-ausentes']) fs.mkdirSync(path.join(dir, p), { recursive: true });
  /* 30 notas normais (a 0 é a mais NOVA em disco) e 1 cancelada antiga; a GOOD tem 1 nota só dela */
  for (let i = 0; i < 30; i++) { const a = path.join(dir, 'saida', 'girassol-' + (900 + i) + '-' + chave(i) + '.xml'); fs.writeFileSync(a, xml(i)); const t = new Date(Date.UTC(2026, 10, 30 - i)); fs.utimesSync(a, t, t); }
  fs.writeFileSync(path.join(dir, 'canceladas-ausentes', 'girassol-777-' + chave(500) + '.xml'), xml(500));
  fs.writeFileSync(path.join(dir, 'saida', 'good-1-' + chave(800) + '.xml'), xml(800));
  const tokens = {}; for (const e of ['girassol', 'good']) tokens[e] = () => ({ garantirToken: async () => 'tok' });
  I._trocarBlingTokensParaTeste(tokens);

  /* o Bling: nada existe (as duas listas vazias) — cada chave custa 2 consultas */
  let vistas = [];
  I._trocarFetchParaTeste(async (url) => { const m = /chaveAcesso=(\d{44})/.exec(url); if (m) vistas.push(m[1]); return { status: 200, text: async () => JSON.stringify({ data: [] }) }; });
  /* só encurta a pausa de 350 ms entre as leituras simuladas */
  const espera = global.setTimeout;
  global.setTimeout = (cb, ms, ...a) => espera(cb, ms === 350 ? 0 : ms, ...a);
  const rodada = async (emp) => { vistas = []; const r = await I.reconciliarSalvas(emp, TETO); return { r, chaves: [...new Set(vistas)] }; };
  try {
    /* A — a cancelada antiga tem a vez na 1ª revisão */
    assert.strictEqual(I._reservaCanceladas(60, true, true), 20, 'a reserva é um terço do teto');
    const r1 = await rodada('girassol');
    assert.ok(r1.chaves.includes(chave(500)), 'A: a cancelada antiga NÃO foi consultada na 1ª revisão (consultadas: ' + r1.chaves.length + ')');
    assert.ok(r1.r.consultas <= TETO, 'A: passou do teto (' + r1.r.consultas + ')');
    /* D — a sobra da reserva voltou pras normais: 20 (40 consultas) + cancelada (2) + 9 (18) = 60 */
    assert.strictEqual(r1.r.consultas, 60, 'D: a sobra da reserva tem que ser usada (consultas: ' + r1.r.consultas + ')');
    assert.strictEqual(r1.chaves.length, 30, 'D: 29 normais + a cancelada na 1ª revisão (veio ' + r1.chaves.length + ')');
    assert.strictEqual(r1.r.nao_conferidas, 1, 'a que ficou sem vez conta como não conferida (veio ' + r1.r.nao_conferidas + ')');
    const ficou = [...Array(30).keys()].map(chave).filter((c) => !r1.chaves.includes(c));
    assert.deepStrictEqual(ficou, [chave(29)], 'na 1ª vez (ninguém teve a vez ainda) a ordem é a de antes: fica de fora a mais antiga');

    /* C — "reinício": a ordem está no arquivo da empresa; a GOOD roda no meio e não mexe nela */
    const arqG = I._arqRodizio('girassol');
    assert.ok(fs.existsSync(arqG) && Object.keys(JSON.parse(fs.readFileSync(arqG, 'utf8'))).length === 30, 'C: o rodízio da Girassol ficou gravado (30 chaves)');
    const rg = await rodada('good');
    assert.deepStrictEqual(rg.chaves, [chave(800)], 'C: a GOOD confere só a nota dela');
    assert.strictEqual(Object.keys(JSON.parse(fs.readFileSync(arqG, 'utf8'))).length, 30, 'C: a rodada da GOOD não mexeu no rodízio da Girassol');
    assert.ok(I._arqRodizio('good') !== arqG);

    /* B — 2ª revisão: quem ficou sem vez é a PRIMEIRA; em 3 revisões todo mundo teve a vez */
    const todas = new Set(r1.chaves);
    const r2 = await rodada('girassol');
    assert.strictEqual(r2.chaves[0], chave(29), 'B: a que ficou sem vez é a primeira da 2ª revisão (veio …' + String(r2.chaves[0]).slice(-6) + ')');
    assert.ok(r2.r.consultas <= TETO);
    for (const c of r2.chaves) todas.add(c);
    const r3 = await rodada('girassol');
    assert.ok(r3.r.consultas <= TETO);
    for (const c of r3.chaves) todas.add(c);
    assert.strictEqual(todas.size, 31, 'B: em 3 revisões as 31 chaves tiveram a vez (tiveram ' + todas.size + ')');
    const vezesCanc = [r1, r2, r3].filter((x) => x.chaves.includes(chave(500))).length;
    assert.strictEqual(vezesCanc, 3, 'B: com a reserva, a cancelada é conferida em toda revisão (foi em ' + vezesCanc + ' de 3)');

    /* o arquivo não cresce: nota que saiu do disco sai do rodízio */
    fs.unlinkSync(path.join(dir, 'saida', 'girassol-900-' + chave(0) + '.xml'));
    await rodada('girassol');
    assert.ok(!(chave(0) in JSON.parse(fs.readFileSync(arqG, 'utf8'))), 'a chave que saiu do disco saiu do rodízio');

    /* D — sem cancelada não há reserva: o teto inteiro é das notas normais */
    assert.strictEqual(I._reservaCanceladas(60, false, true), 0);
    assert.strictEqual(I._reservaCanceladas(60, true, false), 0, 'só canceladas: o teto inteiro é delas');
    assert.strictEqual(I._reservaCanceladas(6, true, true), 4, 'teto pequeno: a reserva cobre uma cancelada confirmada (4 chamadas)');
    assert.strictEqual(I._reservaCanceladas(3, true, true), 3, 'a reserva nunca passa do teto');
    fs.unlinkSync(path.join(dir, 'canceladas-ausentes', 'girassol-777-' + chave(500) + '.xml'));
    const r5 = await rodada('girassol');
    assert.ok(r5.r.consultas === 58 && r5.chaves.length === 29, 'D: sem cancelada, as 29 normais cabem no teto (consultas ' + r5.r.consultas + ', chaves ' + r5.chaves.length + ')');

    /* E — as canceladas também rodam entre si: 5 canceladas e teto 6 (3 por revisão) — em 2 revisões as 5 tiveram a vez */
    tokens.amb = tokens.good; I._trocarBlingTokensParaTeste(tokens);
    for (let i = 600; i < 605; i++) fs.writeFileSync(path.join(dir, 'canceladas-ausentes', 'amb-' + i + '-' + chave(i) + '.xml'), xml(i));
    const rodadaAmb = async () => { vistas = []; const r = await I.reconciliarSalvas('amb', 6); return { r, chaves: [...new Set(vistas)] }; };
    const e1 = await rodadaAmb(), e2 = await rodadaAmb();
    assert.ok(e1.chaves.length === 3 && e1.r.consultas === 6 && e1.r.nao_conferidas === 2, 'E: 3 canceladas por revisão no teto 6 (veio ' + e1.chaves.length + ', não conferidas ' + e1.r.nao_conferidas + ')');
    assert.strictEqual(new Set([...e1.chaves, ...e2.chaves]).size, 5, 'E: em 2 revisões as 5 canceladas tiveram a vez');
    assert.ok(!e1.chaves.includes(e2.chaves[0]) && !e1.chaves.includes(e2.chaves[1]), 'E: a 2ª revisão começa pelas que ficaram sem vez');
  } finally { global.setTimeout = espera; }
  clearTimeout(vigia);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — ML Full, revisão dos XMLs salvos: rodízio por empresa e parte do teto reservada às canceladas — todo mundo tem a vez sem subir o teto');
  process.exit(0);
})().catch((e) => { console.error('✗', e && e.stack || e); process.exit(1); });
