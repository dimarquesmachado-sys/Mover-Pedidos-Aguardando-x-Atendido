'use strict';
/* 27/12/2026 — O MERCADO LIVRE RECUSOU DE VEZ A LEITURA DAS NOTAS DO FULL (ml-full.js › iniciarSerie, alertaRecusa). Na noite em que ele desligou o download antigo, a vigia da Girassol
   bateu nos 12 pedaços, 6 passadas seguidas, e o status só dizia "não fechou". O pedido: "tratar como recusa conclusiva — parar e gritar o alarme na hora".
   A: o que é recusa da conta · B: a série para na 2ª seguida, e só nela · C: o aviso (a data em que começou, some quando volta) · D: a rota e a barra, com o OK */
process.env.ML_FULL_EXPEDIENTE = 'off';   /* aqui não se mede a hora do galpão */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlf-rec-')); process.env.ML_FULL_DIR = dir;
const mf = require('../ml-full'), I = mf._interno, erro = console.error, log = [];
const OK = { ok: true, ja_no_bling: 1, pendentes_novas: 0, nao_conferidas: 0, novas: [] }, R403 = { ok: false, resultado: 'sem_permissao_403', status_ml: 403, detalhe: 'forbidden: At least one policy returned UNAUTHORIZED. https://x.y/z?token=segredo' };
/* responde(dia, vez) → a resposta daquele pedaço; roda a série inteira e devolve { st, idas, esperas } */
async function serie(responde, ate, extra) {
  const idas = [], esperas = []; I._serieDeps.sleep = async (ms) => { esperas.push(ms); }; I._serieDeps.reconciliarSalvas = async () => ({ salvas: 0 });
  I._serieDeps.varrerLote = async (e, de) => { idas.push(de.slice(6)); return responde(de.slice(6), idas.filter((x) => x === de.slice(6)).length); };
  console.error = (...a) => log.push(a.join(' ')); try { assert.ok(I.iniciarSerie('girassol', '20261201', ate || '20261208', Object.assign({ passo: 2, respiroS: 0, origem: 'vigia' }, extra)).ok); while (I._serie.girassol.rodando) await new Promise((r) => setImmediate(r)); } finally { console.error = erro; }
  return { st: I._serie.girassol, idas, esperas };
}
(async () => {
  /* ═══ A ═══ */
  const rec = (resultado, ok) => I._recusaDaConta({ ok: ok === true, resultado });
  assert.deepStrictEqual(['sem_permissao_401', 'sem_permissao_403', 'erro_users_me_401', 'erro_users_me_403', 'pedido_do_lote_404', 'pedido_do_lote_405'].map((x) => rec(x)), Array(6).fill(true));
  assert.deepStrictEqual(['transitorio_tente_de_novo', 'pedido_do_lote_400', 'lote_404', 'lote_expirou_410', 'lote_falhou', 'lote_demorou', 'erro_users_me_500', 'erro_varredura', 'zip_ilegivel', undefined].map((x) => rec(x)), Array(10).fill(false), 'o que é daquele período, ou passa sozinho, não para a série');
  assert.deepStrictEqual([rec('sem_permissao_403', true), I._recusaDaConta(null)], [false, false]);

  /* ═══ B ═══ */
  I._salvarVigia('girassol', { cobrir_desde: '20261201' });
  { const { st, idas, esperas } = await serie(() => R403); assert.deepStrictEqual([idas, esperas, st.passada, st.completa, st.rodando], [['01', '03'], [], 1, false, false], 'duas recusas seguidas, e acabou: nem os outros pedaços, nem outra passada');
    assert.ok(/^sem_permissao_403 · forbidden: .*UNAUTHORIZED\. \(link\)$/.test(st.recusada.motivo), st.recusada.motivo); assert.ok(log.length === 1 && /girassol: o Mercado Livre recusou/.test(log[0]) && !log[0].includes('segredo'), 'dito no log, uma vez');
    const d = I._lerSerieDoDisco('girassol'); assert.deepStrictEqual([d.recusada.desde, !!d.interrompida, I._lerVigia('girassol').cobrir_desde], [st.recusada.desde, false, '20261201'], 'no disco; o reinício não a retoma; o período continua faltando');
    const s = I.resumoSerie('girassol'); assert.deepStrictEqual(s.recusada, { desde: st.recusada.desde, motivo: st.recusada.motivo }); assert.strictEqual(I.retomarSeriesInterrompidas().length, 0); }
  { const { st, idas } = await serie((d) => (d === '03' ? R403 : OK)); assert.deepStrictEqual([idas.length, st.recusada, st.fechados], [4 + 5, null, 3], 'a recusa de um período só não para os outros; ele é tentado nas 6 passadas'); }
  { const { st, idas } = await serie((d, n) => (n === 1 && d !== '07' ? (d === '03' ? { ok: false, resultado: 'lote_falhou' } : R403) : OK)); assert.deepStrictEqual([idas.join(), st.completa, st.recusada], ['01,03,05,07,01,03,05', true, null], 'uma recusa, outro erro, outra recusa: não são seguidas'); }
  { const { st, idas } = await serie((d) => (d === '01' || d === '03' ? OK : R403)); assert.deepStrictEqual([idas.join(), !!st.recusada, st.fechados], ['01,03,05,07', true, 2], 'ele fechou a porta no meio da série: para igual'); }
  /* Codex #2253: a retomada depois do reinício carrega o que já foi lido. Faltando só o período recusado, ele segue nas passadas dele; faltando dois recusados, é a conta */
  { const lido = (de, ate) => ({ de: '202612' + de, ate: '202612' + ate, ok: true, nao_conferidas: 0 }), previos = [lido('01', '02'), lido('05', '06'), lido('07', '08')];
    let t = await serie(() => R403, null, { retomada: 'reinício', resultadosPrevios: previos }); assert.deepStrictEqual([t.idas.length, t.st.recusada, t.st.fechados], [I.MAX_PASSADAS, null, 3]);
    t = await serie(() => R403, null, { retomada: 'reinício', resultadosPrevios: previos.slice(1) }); assert.deepStrictEqual([t.idas, !!t.st.recusada], [['01', '03'], true]);
    t = await serie(() => R403, '20261202', { retomada: 'reinício', resultadosPrevios: [{ de: '20261201', ate: '20261202', ok: false, resultado: 'sem_permissao_403' }] }); assert.deepStrictEqual([t.idas.length, !!t.st.recusada], [2, true], 'o recusado de antes não conta como lido'); }
  { const { st, idas, esperas } = await serie(() => R403, '20261202'); assert.deepStrictEqual([idas, esperas, !!st.recusada], [['01', '01'], [120000], true], 'um pedaço só: a 2ª recusa é a da passada seguinte'); }
  { const t = await serie(() => ({ ok: false, resultado: 'transitorio_tente_de_novo' }), '20261204'); assert.deepStrictEqual([t.idas.length, t.st.recusada], [2 * 3 * I.MAX_PASSADAS, null], 'o que passa sozinho continua insistindo'); }

  /* 28/12: "completa" é toda nota conferida; se falta alguma no Bling, quem diz é a contagem — e ela vem do disco também */
  { await serie((d) => Object.assign({}, OK, d === '03' ? { pendentes_novas: 2, ja_baixadas: 1, canceladas_ausentes: [{}], canceladas_vivas_no_bling: [{}, {}] } : { ja_no_bling: 5 })); const quer = { ja_no_bling: 16, faltam_no_bling: 3, nao_conferidas: 0, canceladas_que_faltam: 1, canceladas_que_valem_no_bling: 2 }, s = I.resumoSerie('girassol');
    assert.deepStrictEqual([s.completa, s.notas], [true, quer]); delete I._serie.girassol; assert.deepStrictEqual(I.resumoSerie('girassol').notas, quer); I._serie.girassol = { resultados: [], total_ja_no_bling: 0 };
    assert.deepStrictEqual(I.resumoSerie('girassol').notas, { ja_no_bling: 0, faltam_no_bling: null, nao_conferidas: null, canceladas_que_faltam: null, canceladas_que_valem_no_bling: null }, 'o que não foi contado não é zero'); delete I._serie.girassol; }

  /* ═══ C ═══ */
  const lerAviso = () => { const a = mf.alertaRecusa(); return [a.alerta, a.itens.map((x) => x.empresa), a.itens[0] && a.itens[0].desde]; };
  { await serie(() => OK); assert.deepStrictEqual(lerAviso(), [false, [], undefined]); const primeira = (await serie(() => R403)).st.recusada; await new Promise((r) => setTimeout(r, 5));
    assert.deepStrictEqual(lerAviso(), [true, ['Magazine Girassol'], primeira.desde]); const j = JSON.stringify(mf.alertaRecusa()); assert.ok(!/forbidden|segredo|403/.test(j), 'a rota pública diz só a empresa e desde quando');
    delete I._serie.girassol; assert.strictEqual(lerAviso()[2], primeira.desde, 'depois do reinício, do disco');
    const segunda = (await serie(() => R403)).st.recusada; assert.ok(segunda.desde === primeira.desde && segunda.em > primeira.em, 'a mesma recusa, na outra noite: a data é a de quando começou');
    await serie(() => ({ ok: false, resultado: 'lote_falhou' }), '20261202'); assert.strictEqual(lerAviso()[0], false); assert.strictEqual((await serie(() => R403)).st.recusada.desde, primeira.desde, 'uma noite com outro erro no meio não prova que ele voltou a deixar');
    await serie((d) => (d === '01' ? OK : { ok: false, resultado: 'lote_falhou' })); await new Promise((r) => setTimeout(r, 5)); assert.ok((await serie(() => R403)).st.recusada.desde > segunda.em, 'leu um período: a recusa de antes acabou, e a de agora é nova');
    await serie(() => OK); assert.strictEqual(lerAviso()[0], false, 'fechou tudo: o aviso some'); }

  /* ═══ D ═══ */
  { const IX = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8'), i = IX.indexOf("if (path === '/diagnostico/ml-full/alerta') {"), trecho = IX.slice(i, IX.indexOf('\n  }', i) + 4); assert.ok(i > 0);
    const rota = (req) => { const res = { h: {}, setHeader(k, v) { this.h[k] = v; } }; new Function('path', 'res', 'json', 'require', trecho)('/diagnostico/ml-full/alerta', res, (r, st, b) => { r.st = st; r.b = b; }, req); return res; };
    const aviso = { alerta: true, itens: [{ empresa: 'X', desde: 'd' }] }, r = rota((m) => (assert.strictEqual(m, './ml-full'), { alertaRecusa: () => aviso })); assert.deepStrictEqual([r.st, r.b, r.h['Access-Control-Allow-Origin']], [200, aviso, '*'], 'o painel do Devoluções também mostra'); assert.deepStrictEqual(rota(() => { throw new Error('x'); }).b, { alerta: false, itens: [] }); }
  { const NAV = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8'), M = 'https://mover.exemplo', guarda = {};
    const abre = async (resposta, semGuardar) => {
      const el = (tag) => ({ tag, className: '', textContent: '', filhos: [], style: {}, setAttribute() {}, getAttribute() {}, addEventListener() {}, appendChild(x) { this.filhos.push(x); }, removeChild(x) { this.filhos = this.filhos.filter((y) => y !== x); } }), corpo = [];
      const win = { location: { pathname: '/girassol-backup-offline/painel', origin: M }, localStorage: { getItem: (k) => (semGuardar ? (() => { throw new Error('não'); })() : guarda[k] || null), setItem: (k, v) => { if (semGuardar) throw new Error('não'); guarda[k] = v; } } };
      const doc = { currentScript: { src: M + '/comum/nav.js', dataset: { soAdmin: '' } }, readyState: 'complete', createElement: el, getElementById: () => null, querySelectorAll: () => [], addEventListener() {}, head: el('head'), body: { firstChild: null, insertBefore: (x) => { corpo.push(x); x.parentNode = doc.body; }, appendChild: (x) => corpo.push(x) } };
      const idas = []; new Function('window', 'document', 'fetch', 'URL', NAV)(win, doc, (u) => { idas.push(u); return /\/diagnostico\/ml-full\/alerta$/.test(u) ? Promise.resolve({ json: async () => resposta }) : new Promise(() => {}); }, URL); win.navPaineisMostrar(); for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
      assert.strictEqual(idas.filter((u) => u === '/diagnostico/ml-full/alerta').length, 1, idas.join()); return { ver: () => corpo[0].filhos.filter((x) => x.className === 'aviso-ml-notas') };
    };
    const item = (desde) => ({ empresa: 'Magazine Girassol', desde }), A1 = { alerta: true, itens: [item('2026-12-28T02:30:00.000Z')] };
    let t = await abre(A1); assert.strictEqual(t.ver()[0].textContent, '⚠️ Mercado Livre recusou as notas do Full: Magazine Girassol (desde 27/12)', 'o dia é o de São Paulo'); assert.ok(/tenta de novo toda noite/.test(t.ver()[0].title));
    t.ver()[0].filhos.find((x) => x.className === 'np-ok').onclick(); assert.strictEqual(t.ver().length, 0, 'o OK tira da frente'); assert.strictEqual((await abre(A1)).ver().length, 0, 'e não volta na outra tela');
    assert.strictEqual((await abre({ alerta: true, itens: [item('2027-01-10T06:00:00.000Z')] })).ver().length, 1, 'outra recusa, aviso novo'); assert.strictEqual((await abre({ alerta: true, itens: [A1.itens[0], { empresa: 'GOOD', desde: 'x' }] })).ver()[0].textContent, '⚠️ Mercado Livre recusou as notas do Full: GOOD', 'a já vista não volta junto; sem a data, sem a data');
    for (const nada of [{ alerta: false, itens: [] }, null, { alerta: true }]) assert.strictEqual((await abre(nada)).ver().length, 0); t = await abre(A1, true); assert.strictEqual(t.ver().length, 1); t.ver()[0].filhos[0].onclick(); assert.strictEqual(t.ver().length, 0, 'sem guardar no navegador, sai desta página'); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ ML Full: a recusa que é da conta para a série na 2ª seguida, e a barra avisa, com OK, até o Mercado Livre deixar ler de novo');
  process.exit(0);
})().catch((e) => { console.error = erro; console.error(e); process.exit(1); });
