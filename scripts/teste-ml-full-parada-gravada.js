'use strict';
/* 26/12/2026 — A SÉRIE DO ML FULL DEPOIS DE UM REINÍCIO: as fichas A156 e A157 da auditoria do Codex, com o ml-full.js de produção (a varredura é de
   mentira, o disco é de verdade).
     A156  a retomada pulava a AMB ativa: o cadastro chama a empresa de `ambtotal` e a série dela é `amb` (resolvida em 18/12 na lista das
           empresas, lib/empresas, pela ficha A330; aqui fica a prova do lado da retomada);
     A157  o "parar" dizia "retomada cancelada" mesmo com o disco recusando a gravação — e o próximo reinício punha a série pra rodar. */
process.env.ML_FULL_EXPEDIENTE = 'off';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlf-parada-')); process.env.ML_FULL_DIR = dir; process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const k of ['SKIP_EMPRESAS', 'EMPRESAS']) delete process.env[k];
const raiz = path.join(__dirname, '..'), linhas = []; for (const k of ['log', 'warn']) console[k] = (...a) => linhas.push(a.join(' '));
let fim = false; process.on('exit', () => { if (!fim) { process.stderr.write('FALHOU: o teste não chegou ao fim\n'); process.exitCode = 1; } });
/* um processo novo: a memória some, o disco fica */
const renasce = () => { for (const k of Object.keys(require.cache)) if (k.startsWith(raiz) && !k.includes('node_modules') && k !== __filename) delete require.cache[k]; const I = require('../ml-full.js')._interno; I.varridos = []; I._serieDeps.sleep = () => Promise.resolve();
  I._serieDeps.varrerLote = async (e, de) => { I.varridos.push(e + ' ' + de); return { ok: true, ja_no_bling: 1, pendentes_novas: 0, nao_conferidas: 0, novas: [] }; }; return I; };
const acaba = async (I, e) => { for (let i = 0; i < 500 && I._serie[e] && I._serie[e].rodando; i++) await new Promise((r) => setImmediate(r)); return I._serie[e]; };
/* a série que um reinício matou no meio: o 1º de 3 pedaços feito */
const MEIO = (o) => Object.assign({ rodando: true, comecou: '2026-12-20T03:00:00.000Z', janela: { de: '20261201', ate: '20261206' }, passo: 2, teto: 60, respiro_s: 0, resultados: [{ de: '20261201', ate: '20261202', ok: true, nao_conferidas: 0 }] }, o);
const planta = (I, e, o) => { I._salvarSerie(e, MEIO(o)); }, cru = (I, e) => JSON.parse(fs.readFileSync(I._arqSerie(e), 'utf8'));
/* o disco que recusa escrever (o temporário nem nasce) */
const semDisco = (f) => { const de = fs.writeFileSync; fs.writeFileSync = () => { const e = new Error('ENOSPC'); e.code = 'ENOSPC'; throw e; }; try { return f(); } finally { fs.writeFileSync = de; } };

(async () => {
  /* ═══ A156 ═══ */
  let I;
  for (const [env, voltam] of [[{}, ['amb', 'girassol', 'good']], [{ EMPRESAS: 'ambtotal' }, ['amb']], [{ EMPRESAS: 'amb' }, ['amb']], [{ EMPRESAS: 'girassol,good' }, ['girassol', 'good']], [{ SKIP_EMPRESAS: 'amb' }, ['girassol', 'good']], [{ SKIP_EMPRESAS: 'good' }, ['amb', 'girassol']]]) {
    Object.assign(process.env, env); I = renasce(); for (const e of ['amb', 'girassol', 'good']) planta(I, e);
    const f = I.retomarSeriesInterrompidas().map((x) => x.empresa).sort(); assert.deepStrictEqual(f, voltam, JSON.stringify(env) + ' → ' + f); for (const e of voltam) { const st = await acaba(I, e); assert.ok(st.completa && I.varridos.filter((x) => x.startsWith(e)).length === 2, e + ': só os 2 pedaços que faltavam'); }
    for (const e of ['amb', 'girassol', 'good']) if (!voltam.includes(e)) assert.deepStrictEqual([I._lerSerieDoDisco(e).interrompida, cru(I, e).resultados.length], [true, 1], e + ' desligada: o progresso fica guardado');
    assert.deepStrictEqual(I.retomarSeriesInterrompidas(), [], 'retoma uma vez só'); for (const k of Object.keys(env)) delete process.env[k];
  }

  /* ═══ A157 ═══ a série interrompida, e o disco recusa */
  I = renasce(); for (const e of ['amb', 'good', 'girassol']) fs.rmSync(I._arqSerie(e), { force: true }); planta(I, 'good');
  const setT = global.setTimeout, clearT = global.clearTimeout, marcados = []; global.setTimeout = (fn, ms, ...a) => { if (ms !== 60000) return setT(fn, ms, ...a); const h = { fn, solto: false, unref() { return h; } }; marcados.push(h); return h; }; global.clearTimeout = (h) => { if (h && h.fn) h.solto = true; else clearT(h); }; const vivos = () => marcados.filter((h) => !h.solto && !h.foi), minuto = () => { const v = vivos(); assert.strictEqual(v.length, 1, 'uma tentativa marcada por vez'); v[0].foi = true; v[0].fn(); };
  try {
    let r = semDisco(() => I.pararSerie('good')); assert.deepStrictEqual([r.ok, r.resultado], [false, 'parada_nao_gravada']); assert.ok(/so enquanto o servico nao reiniciar/.test(r.mensagem)); assert.ok(I._lerSerieDoDisco('good').interrompida, 'o disco ainda pede a retomada');
    assert.deepStrictEqual(I.retomarSeriesInterrompidas(), [], 'neste processo a retomada fica suspensa'); assert.strictEqual(I.varridos.length, 0);
    semDisco(minuto); assert.ok(I._paradaPendente.has('good') && vivos().length === 1, 'não gravou: tenta de novo');
    semDisco(() => I.pararSerie('good')); assert.strictEqual(vivos().length, 1, 'pedir de novo não empilha tentativas');
    minuto(); assert.deepStrictEqual([I._paradaPendente.has('good'), vivos().length, I._lerSerieDoDisco('good').parada_pelo_dono, !!I._lerSerieDoDisco('good').interrompida], [false, 0, true, false], 'o disco voltou: gravada'); assert.ok(linhas.some((l) => /parada da serie da good gravada/.test(l)));
    I = renasce(); assert.deepStrictEqual(I.retomarSeriesInterrompidas(), [], 'e o reinício não a retoma'); assert.strictEqual(I.pararSerie('good').resultado, 'nada_rodando');
    /* com o disco bom, a confirmação é a de sempre */
    planta(I, 'good'); r = I.pararSerie('good'); assert.deepStrictEqual([r.ok, r.resultado, vivos().length], [true, 'retomada_cancelada', 0]);
    /* o disco disse que gravou e não gravou (a releitura é quem decide) */
    planta(I, 'good'); { const de = fs.renameSync; fs.renameSync = () => {}; try { r = I.pararSerie('good'); } finally { fs.renameSync = de; } } assert.strictEqual(r.resultado, 'parada_nao_gravada'); I.pararSerie('good'); assert.strictEqual(vivos().length, 0, 'a parada que pegou encerra a tentativa');
    /* gravou, mas a releitura falhou: não sei não é "gravado" */
    planta(I, 'good'); { const de = fs.readFileSync, arq = I._arqSerie('good'); let n = 0; fs.readFileSync = (p, ...x) => { if (p === arq && ++n > 2) throw new Error('EIO'); return de(p, ...x); }; try { r = I.pararSerie('good'); } finally { fs.readFileSync = de; } } assert.strictEqual(r.resultado, 'parada_nao_gravada'); minuto(); assert.strictEqual(vivos().length, 0);
    /* a série NOVA encerra a pendência: a tentativa atrasada não mexe no progresso dela */
    planta(I, 'good'); semDisco(() => I.pararSerie('good')); const velha = vivos()[0]; assert.ok(I.iniciarSerie('good', '20261210', '20261211', { passo: 2, teto: 60, respiroS: 0 }).ok); await acaba(I, 'good'); const depois = JSON.stringify(cru(I, 'good')); velha.fn(); assert.deepStrictEqual([I._paradaPendente.has('good'), velha.solto, JSON.stringify(cru(I, 'good'))], [false, true, depois]);
    /* a retomada já AGENDADA (espera do Mercado Livre) também respeita a parada que não gravou */
    { planta(I, 'amb', { proxima_passada_em: new Date(Date.now() + 30000).toISOString() }); let lanca = null; const st2 = global.setTimeout; global.setTimeout = (fn, ms, ...a) => { if (ms > 20000 && ms <= 30000) { lanca = fn; return { unref() {} }; } return st2(fn, ms, ...a); }; let ag; try { ag = I.retomarSeriesInterrompidas(); } finally { global.setTimeout = st2; } assert.ok(ag.length === 1 && ag[0].agendada_para && lanca);
      semDisco(() => I.pararSerie('amb')); const dn = Date.now; Date.now = () => dn() + 40000; try { lanca(); } finally { Date.now = dn; } assert.ok(!(I._serie.amb && I._serie.amb.rodando) && !I.varridos.some((x) => x.startsWith('amb')), 'não relançou'); minuto(); assert.ok(I._lerSerieDoDisco('amb').parada_pelo_dono); }

    /* a série RODANDO: a parada vale na memória; sem gravar, a resposta diz, e a tentativa grava o pedido */
    { let solta; I._serieDeps.varrerLote = () => new Promise((s) => { solta = () => s({ ok: true, ja_no_bling: 1, pendentes_novas: 0, nao_conferidas: 0, novas: [] }); }); I.iniciarSerie('girassol', '20261201', '20261206', { passo: 2, teto: 60, respiroS: 0 }); await new Promise((s) => setImmediate(s));
      r = semDisco(() => I.pararSerie('girassol')); assert.deepStrictEqual([r.ok, r.resultado, r.gravada], [true, 'parada_pedida', false]); assert.ok(/se o servico reiniciar antes de ela parar, a serie volta sozinha/.test(r.mensagem)); assert.ok(!cru(I, 'girassol').parar); minuto(); assert.strictEqual(cru(I, 'girassol').parar, true, 'gravou o pedido com a série ainda rodando');
      { const j = cru(I, 'girassol'); delete j.parar; fs.writeFileSync(I._arqSerie('girassol'), JSON.stringify(j)); semDisco(() => I.pararSerie('girassol')); assert.strictEqual(vivos().length, 1); }
      r = I.pararSerie('girassol'); assert.deepStrictEqual([r.resultado, 'gravada' in r, vivos().length], ['parada_pedida', false, 0]); solta(); const st = await acaba(I, 'girassol'); assert.deepStrictEqual([st.parada_pelo_dono, st.completa, st.resultados.length], [true, false, 1]); }
    /* o progresso que não dá pra ler não é "nenhuma série" */
    fs.writeFileSync(I._arqSerie('amb'), '{'); delete I._serie.amb; r = I.pararSerie('amb'); assert.deepStrictEqual([r.ok, r.resultado], [false, 'nao_sei']);
    /* a rota: o status diz que a parada ainda não foi gravada */
    { const mf = require('../ml-full.js'), pede = async (q) => { let o; await mf.tratar({ method: 'GET', headers: {} }, { setHeader() {} }, new URL('http://x/ml-full/varrer-serie?empresa=good&' + q), (res, c, b) => { o = b; }); return o; };
      planta(I, 'good'); delete I._serie.good; assert.ok(!('parada_ainda_nao_gravada' in await pede('status=1'))); let p; semDisco(() => { p = pede('parar=1'); }); assert.strictEqual((await p).resultado, 'parada_nao_gravada'); assert.strictEqual((await pede('status=1')).parada_ainda_nao_gravada, true); assert.strictEqual((await pede('parar=1')).resultado, 'retomada_cancelada'); assert.strictEqual(vivos().length, 0); }
  } finally { global.setTimeout = setT; global.clearTimeout = clearT; }
  fim = true; process.stdout.write('ok — a série do ML Full: a AMB ativa é retomada depois do reinício, a desligada guarda o progresso, e o "parar" só confirma o que ficou no disco\n'); process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && (e.stack || e)) + '\n'); process.exit(1); });
