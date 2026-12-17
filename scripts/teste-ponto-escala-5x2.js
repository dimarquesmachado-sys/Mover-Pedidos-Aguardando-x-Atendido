'use strict';
/* 15/12/2026 — A ESCALA 5x2 DO PONTO (o documento do dono, "VIGÊNCIA A PARTIR DE 16/12/2026"), pelo código de PRODUÇÃO:
   a peça ponto/ponto-escala-5x2 (o que estava programado em cada dia + a apuração do dia) e o módulo ponto/index.js inteiro
   (o relatório, o tratamento do gestor e o histórico do funcionário) com o Supabase de mentira. Os 20 testes do documento
   (seção 18), mais o rodízio dia a dia contra o calendário de jan/fev/mar, a configuração pelo painel e o histórico. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-5x2-'));
process.env.PONTO_DATA_DIR = TMP;
process.env.PONTO_ADMIN_TOKEN = 'admin-teste-5x2';
process.env.PONTO_SESSION_SECRET = 'segredo-5x2';
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';

const E = require('../ponto/ponto-escala-5x2');
const esc = E.criar({});   /* sem arquivo: o padrão do documento */
const P = (n, d) => esc.programa(n, d);
/* 15/12/2026 (complemento do dono): o almoço é a DURAÇÃO do dia — 96 min nos dias regulares, 60 nos especiais de 24/12, 31/12 e 10/02 */
assert.strictEqual(P('Lucas', '2026-12-16').intervalo_min, 96, 'dia regular: 96 min de intervalo');
for (const [n, d] of [['Adriano', '2026-12-24'], ['Ygor', '2026-12-24'], ['Lucas', '2026-12-31'], ['Adriano', '2026-12-31'], ['Ygor', '2026-12-31'], ['Lucas', '2027-02-10'], ['Ygor', '2027-02-10']])
  assert.strictEqual(P(n, d).intervalo_min, 60, 'especial ' + d + ' ' + n + ': 60 min de intervalo');
assert.strictEqual(P('Adriano', '2026-12-16').intervalo_min, 0, 'folga: sem intervalo');
const tipo = (n, d) => { const p = P(n, d); return p ? p.tipo : null; };

/* ═══ o programa de cada dia ═══ */
/* fora da vigência e fora da lista: null (o cálculo antigo segue) */
assert.strictEqual(P('Adriano', '2026-12-15'), null, 'antes de 16/12: fora da escala nova');
assert.strictEqual(P('Zé do Galpão', '2026-12-16'), null, 'quem não está na lista: fora');
assert.ok(P('adriano silva', '2026-12-16'), 'casa pelo primeiro nome, sem acento/maiúscula');
/* TESTE 1 */
assert.strictEqual(tipo('Adriano', '2026-12-16'), 'folga', 'T1: Adriano 16/12 de folga');
assert.ok(['Lucas', 'Ygor'].every((n) => tipo(n, '2026-12-16') === 'trabalho'), '16/12: Lucas e Ygor trabalham');
/* dezembro, o resumo do documento (seção 7) */
/* (15/12/2026, o ajuste da equipe: os três trabalham 22, 23 e 24 e folgam todos no 26 — antes: folga de Adriano 22, Ygor 23, Lucas 24) */
const DEZ = { Adriano: ['2026-12-16', '2026-12-20', '2026-12-26', '2026-12-27'], Lucas: ['2026-12-19', '2026-12-20', '2026-12-26', '2026-12-27'], Ygor: ['2026-12-17', '2026-12-20', '2026-12-26', '2026-12-27'] };
for (const [n, folgas] of Object.entries(DEZ)) {
  for (let d = 16; d <= 31; d++) {
    const data = '2026-12-' + String(d).padStart(2, '0');
    const t = tipo(n, data);
    const naoTrab = E.NAO_TRABALHA.has(t);
    const esperaFolga = folgas.includes(data) || data === '2026-12-25';
    assert.strictEqual(naoTrab, esperaFolga, `${n} ${data}: ${t}`);
  }
}
/* TESTE 5/6/9: os especiais */
for (const n of ['Adriano', 'Lucas', 'Ygor']) { const p = P(n, '2026-12-24'); assert.ok(p.tipo === 'especial' && p.esperado_min === 360 && p.abono_min === 144, 'T5 ' + n); }
assert.deepStrictEqual(['Lucas', 'Adriano', 'Ygor'].map((n) => P(n, '2026-12-24').previsto.almoco_ini), ['11:00', '12:00', '13:00'], 'T6 (ajuste da equipe): o Lucas trabalha no 24 — o almoço em revezamento, como no 31');
for (const n of ['Adriano', 'Lucas', 'Ygor']) { const p = P(n, '2026-12-31'); assert.ok(p.tipo === 'especial' && p.esperado_min === 360 && p.abono_min === 144, 'T9 ' + n); }
assert.strictEqual(P('Lucas', '2026-12-31').previsto.almoco_ini, '11:00', '31/12: o almoço do Lucas é 11h');
/* TESTE 7, 8, 10 */
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2026-12-25') === 'feriado'), 'T7: 25/12 feriado');
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2026-12-26') === 'folga_semanal' && P(n, '2026-12-26').esperado_min === 0), 'T8 (ajuste da equipe): 26/12 sábado, folga dos três');
assert.ok(['2026-12-22', '2026-12-23'].every((d) => ['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, d) === 'trabalho' && P(n, d).esperado_min === 504)), 'ajuste da equipe: 22 e 23, os três trabalham');
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2027-01-01') === 'feriado' && tipo(n, '2027-01-02') === 'folga_semanal' && tipo(n, '2027-01-03') === 'dsr'), 'T10: 1º feriado, 2 folga semanal, 3 domingo');
/* 15/12/2026 — O AJUSTE DA EQUIPE TAMBÉM NA ESCALA JÁ GRAVADA (E.AJUSTES): o arquivo que ainda tem o calendário de antes nessas datas
   passa pro novo (gravado com histórico); o que já está no novo fica; o que a administração mudou nessas datas não é tocado (aviso) */
{
  const A0 = E.AJUSTES[0];
  const antiga = () => { const c = JSON.parse(JSON.stringify(E.PADRAO)); for (const d of Object.keys(A0.antes)) c.excecoes[d] = JSON.parse(JSON.stringify(A0.antes[d])); return c; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-ajuste-'));
  const montar = (c) => { const arq = path.join(dir, 'e' + Math.random() + '.json'), hist = arq + '.hist'; if (c) fs.writeFileSync(arq, JSON.stringify(c)); return { e: E.criar({ arquivo: arq, historico: hist }), arq, hist }; };
  /* (a) a gravada com o calendário de antes — com as chaves em outra ordem, como o painel grava */
  const c0 = antiga(); c0.excecoes['2026-12-24'] = c0.excecoes['2026-12-24'].map((x) => Object.fromEntries(Object.entries(x).reverse()));
  let m = montar(c0);
  assert.strictEqual(m.e.programa('Lucas', '2026-12-24').tipo, 'folga', '(antes do ajuste: o arquivo manda)');
  const r = m.e.aplicarAjustes();
  assert.deepStrictEqual(r.map((x) => [x.id, x.aplicado]), [[A0.id, true]], 'aplicado na gravada');
  assert.deepStrictEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26'].map((d) => m.e.programa('Lucas', d).tipo + '/' + m.e.programa('Adriano', d).tipo), ['trabalho/trabalho', 'trabalho/trabalho', 'especial/especial', 'folga_semanal/folga_semanal'], 'a gravada ficou com o ajuste');
  assert.ok(/ajuste da equipe/.test(fs.readFileSync(m.hist, 'utf8')) && m.e.config().origem === 'arquivo', 'com histórico, e o resto do arquivo segue valendo');
  assert.deepStrictEqual(m.e.aplicarAjustes(), [], 'já aplicado: nada a fazer');
  /* (b) a administração mudou o 24/12 no painel: o ajuste não é aplicado e o aviso fica */
  const c1 = antiga(); c1.excecoes['2026-12-24'][0] = { quem: 'Lucas', tipo: 'trabalho' };
  m = montar(c1);
  assert.deepStrictEqual(m.e.aplicarAjustes().map((x) => x.aplicado), [false], 'mudada pela administração: não aplica');
  assert.ok(m.e.programa('Lucas', '2026-12-26').tipo === 'trabalho' && m.e.avisosAjuste().length === 1 && !fs.existsSync(m.hist), 'nada mudou, sem histórico, e o aviso fica');
  /* (c) sem arquivo: o padrão, que já é o novo */
  m = montar(null);
  assert.deepStrictEqual(m.e.aplicarAjustes(), [], 'sem arquivo: nada a aplicar');
  fs.rmSync(dir, { recursive: true, force: true });
}
/* TESTE 11, 12, 13 */
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2027-01-04') === 'trabalho' && P(n, '2027-01-04').previsto.entrada === '08:00' && P(n, '2027-01-04').previsto.saida === '18:00'), 'T11: 04/01 retorno 08–18');
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2027-01-25') === 'trabalho'), 'T12: 25/01 (aniversário de SP) é dia normal em Taboão');
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2027-02-08') === 'trabalho' && tipo(n, '2027-02-09') === 'trabalho'), 'T13: Carnaval seg/ter normal');
/* TESTE 14, 15, 16 */
for (const n of ['Lucas', 'Ygor']) { const p = P(n, '2027-02-10'); assert.ok(p.tipo === 'especial' && p.esperado_min === 420 && p.abono_min === 84 && p.previsto.entrada === '10:00', 'T14 ' + n); }
assert.strictEqual(tipo('Adriano', '2027-02-10'), 'folga', 'T15: Adriano 10/02 folga');
assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => tipo(n, '2027-02-19') === 'feriado'), 'T16: 19/02 feriado de Taboão');
/* TESTE 17: o rodízio contra o calendário do documento — jan, fev e a 1ª semana de março, dia a dia */
const FOLGAS = {
  Adriano: ['2027-01-02', '2027-01-03', '2027-01-09', '2027-01-10', '2027-01-14', '2027-01-17', '2027-01-20', '2027-01-24', '2027-01-30', '2027-01-31',
    '2027-02-04', '2027-02-07', '2027-02-10', '2027-02-14', '2027-02-20', '2027-02-21', '2027-02-25', '2027-02-28', '2027-03-03', '2027-03-07'],
  Lucas: ['2027-01-02', '2027-01-03', '2027-01-07', '2027-01-10', '2027-01-13', '2027-01-17', '2027-01-23', '2027-01-24', '2027-01-28', '2027-01-31',
    '2027-02-03', '2027-02-07', '2027-02-13', '2027-02-14', '2027-02-18', '2027-02-21', '2027-02-24', '2027-02-28', '2027-03-06', '2027-03-07'],
  Ygor: ['2027-01-02', '2027-01-03', '2027-01-06', '2027-01-10', '2027-01-16', '2027-01-17', '2027-01-21', '2027-01-24', '2027-01-27', '2027-01-31',
    '2027-02-06', '2027-02-07', '2027-02-11', '2027-02-14', '2027-02-17', '2027-02-21', '2027-02-27', '2027-02-28', '2027-03-04', '2027-03-07'],
};
const FERIADOS = ['2027-01-01', '2027-02-19'];
for (const [n, folgas] of Object.entries(FOLGAS)) {
  let trab = 0;
  for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2027, 2, 7); t += 86400000) {
    const data = new Date(t).toISOString().slice(0, 10);
    const tp = tipo(n, data);
    if (FERIADOS.includes(data)) { assert.strictEqual(tp, 'feriado', `${n} ${data}`); continue; }
    assert.strictEqual(E.NAO_TRABALHA.has(tp), folgas.includes(data), `T17: ${n} ${data} deu ${tp}`);
    if (data < '2027-02-01' && !E.NAO_TRABALHA.has(tp)) trab++;
  }
  assert.strictEqual(trab, 20, `${n}: 20 dias de trabalho em janeiro (o documento)`);
}
/* fevereiro: 159h36 previstas por funcionário (incluindo os abonos) */
for (const n of ['Adriano', 'Lucas', 'Ygor']) {
  let min = 0;
  for (let d = 1; d <= 28; d++) { const p = P(n, '2027-02-' + String(d).padStart(2, '0')); min += p.esperado_min + p.abono_min; }
  assert.strictEqual(min, 159 * 60 + 36, n + ': fevereiro = 159h36');
}

/* ═══ a apuração do dia (apurarDia) ═══ */
const m = (trab, temBatida = true) => ({ trab, almoco: 96, completo: true, temBatida });
const HOJE = '2027-03-01';
{ /* T1: folga sem batida = sem falta, sem débito */
  const r = E.apurarDia(P('Adriano', '2026-12-16'), m(0, false), null, '2026-12-16', HOJE, 10);
  assert.ok(r.esperado === 0 && r.saldo_efetivo === 0 && !r.falta && r.trabalhado === 0, 'T1 apuração ' + JSON.stringify(r)); }
{ /* T2: 08–18 com 1h36 = 504 = jornada, saldo zero */
  const r = E.apurarDia(P('Lucas', '2026-12-16'), m(504), null, '2026-12-16', HOJE, 10);
  assert.ok(r.esperado === 504 && r.trabalhado === 504 && r.saldo === 0, 'T2'); }
{ /* T3: sábado escalado = normal, sem extra por ser sábado */
  const r = E.apurarDia(P('Adriano', '2026-12-19'), m(504), null, '2026-12-19', HOJE, 10);
  assert.ok(r.esperado === 504 && r.saldo_efetivo === 0, 'T3'); }
{ /* T4: sábado de folga sem batida */
  const r = E.apurarDia(P('Lucas', '2026-12-19'), m(0, false), null, '2026-12-19', HOJE, 10);
  assert.ok(r.esperado === 0 && !r.falta && r.saldo_efetivo === 0, 'T4'); }
{ /* T5/T9: 6h trabalhadas + 2h24 de abono, saldo zero, sem extra */
  const r = E.apurarDia(P('Adriano', '2026-12-24'), m(360), null, '2026-12-24', HOJE, 10);
  assert.ok(r.trabalhado === 360 && r.abono_min === 144 && r.saldo === 0 && r.saldo_efetivo === 0, 'T5 ' + JSON.stringify(r)); }
{ /* T14 + a regra do abono: entrou 10h30 em vez de 10h → os 30 min continuam devendo */
  const r = E.apurarDia(P('Lucas', '2027-02-10'), m(390), null, '2027-02-10', HOJE, 10);
  assert.ok(r.abono_min === 84 && r.saldo_efetivo === -30, 'o abono não cobre atraso a mais ' + JSON.stringify(r)); }
{ /* T7: feriado sem batida; com batida = feriado trabalhado, separado */
  const a = E.apurarDia(P('Ygor', '2026-12-25'), m(0, false), null, '2026-12-25', HOJE, 10);
  assert.ok(a.esperado === 0 && !a.falta, 'T7');
  const b = E.apurarDia(P('Ygor', '2026-12-25'), m(240), null, '2026-12-25', HOJE, 10);
  assert.ok(b.feriado_trabalhado === 240 && b.trabalhado === 0 && b.saldo_efetivo === 0, 'feriado trabalhado separado'); }
{ /* folga trabalhada: separada, não vira jornada comum */
  const r = E.apurarDia(P('Adriano', '2026-12-16'), m(300), null, '2026-12-16', HOJE, 10);
  assert.ok(r.folga_trabalhada === 300 && r.trabalhado === 0 && r.saldo_efetivo === 0, 'folga trabalhada'); }
{ /* falta: dia de trabalho que passou sem batida; hoje ainda não é falta */
  const r = E.apurarDia(P('Lucas', '2026-12-16'), m(0, false), null, '2026-12-16', HOJE, 10);
  assert.ok(r.falta && r.saldo_efetivo === -504, 'falta');
  const h = E.apurarDia(P('Lucas', '2026-12-16'), m(0, false), null, '2026-12-16', '2026-12-16', 10);
  assert.ok(!h.falta && h.vazio, 'hoje sem batida ainda não é falta'); }
{ /* lançamento do gestor: atestado credita o previsto; folga manual vira dia sem expediente */
  const a = E.apurarDia(P('Lucas', '2026-12-16'), m(0, false), 'atestado', '2026-12-16', HOJE, 10);
  assert.ok(a.trabalhado === 504 && a.saldo === 0 && !a.falta, 'atestado');
  const f = E.apurarDia(P('Lucas', '2026-12-16'), m(0, false), 'folga', '2026-12-16', HOJE, 10);
  assert.ok(f.esperado === 0 && !f.falta, 'folga lançada pelo gestor'); }
{ /* tolerância: 5 min a menos fica em dia; 20 min a menos é débito */
  assert.strictEqual(E.apurarDia(P('Lucas', '2026-12-16'), m(499), null, '2026-12-16', HOJE, 10).saldo_efetivo, 0);
  assert.strictEqual(E.apurarDia(P('Lucas', '2026-12-16'), m(484), null, '2026-12-16', HOJE, 10).saldo_efetivo, -20); }

/* ═══ a configuração pelo painel: valida, grava, tem histórico, e o arquivo ruim não vira padrão calado ═══ */
{
  const arq = path.join(TMP, 'cfg.json'), hist = path.join(TMP, 'hist.jsonl');
  const e2 = E.criar({ arquivo: arq, historico: hist });
  assert.strictEqual(e2.config().origem, 'padrao');
  const c = JSON.parse(JSON.stringify(E.PADRAO));
  c.excecoes['2027-03-10'] = [{ quem: 'Lucas', tipo: 'folga', obs: 'troca' }];
  c.excecoes['2027-03-12'] = [{ quem: 'todos', tipo: 'trabalho' }, { quem: 'Lucas', tipo: 'folga' }];
  assert.ok(e2.salvar(c, 'gestor', 'teste').ok, 'grava');
  assert.ok(e2.programa('Lucas', '2027-03-12').tipo === 'folga' && e2.programa('Adriano', '2027-03-12').tipo === 'trabalho', 'a exceção do funcionário vale mais que a de "todos"');
  assert.strictEqual(e2.programa('Lucas', '2027-03-10').tipo, 'folga', 'a exceção nova vale');
  assert.strictEqual(e2.programa('Adriano', '2027-03-03').tipo, 'folga', 'e o rodízio segue (sem desconfigurar o futuro)');
  assert.strictEqual(fs.readFileSync(hist, 'utf8').trim().split('\n').length, 1, 'histórico gravado');
  const ruim = JSON.parse(JSON.stringify(c)); ruim.excecoes['2027-03-11'] = [{ quem: 'Fulano', tipo: 'folga' }];
  assert.ok(!e2.salvar(ruim).ok, 'quem não está na lista é recusado');
  const ruim2 = JSON.parse(JSON.stringify(c)); ruim2.jornada_diaria_min = 8.24;
  assert.ok(!e2.salvar(ruim2).ok, '8,24 (decimal) é recusado: jornada em minutos');
  fs.writeFileSync(arq, '{ quebrado');
  const k = e2.config();
  assert.ok(k.origem === 'padrao' && /problema/.test(k.aviso || ''), 'arquivo ilegível: o padrão vale, COM aviso');
  /* Codex #1328: JSON válido com o TIPO errado (texto no lugar da lista) — vira aviso, nunca exceção */
  for (const [campo, valor] of [['funcionarios', 'Adriano'], ['funcionarios', [1, 2]], ['feriados', ['2026-12-25']], ['excecoes', 'x'], ['rodizio', 5]]) {
    const torto = JSON.parse(JSON.stringify(E.PADRAO)); torto[campo] = valor;
    assert.doesNotThrow(() => E.validar(torto), 'validar não estoura com ' + campo + ' = ' + JSON.stringify(valor));
    assert.ok(E.validar(torto).length > 0, campo + ' com tipo errado é problema');
    fs.writeFileSync(arq, JSON.stringify(torto));
    const kt = e2.config();
    assert.ok(kt.origem === 'padrao' && /problema/.test(kt.aviso || ''), 'tipo errado no arquivo (' + campo + '): o padrão vale, COM aviso');
  }
}

/* ═══ o módulo inteiro (ponto/index.js) com o Supabase de mentira: T18, T19, T20 ═══ */
const db = {
  funcionarios: [{ id: 1, nome: 'Adriano Souza', ativo: true }, { id: 2, nome: 'Lucas Lima', ativo: true }, { id: 3, nome: 'Ygor Reis', ativo: true }, { id: 4, nome: 'Zé Antigo', ativo: true }],
  config: [{ id: 1, latitude: -23.6, longitude: -46.7, raio_metros: 300, almoco_minimo: 60, tolerancia_min: 10, jornada_min: { 0: 0, 1: 528, 2: 528, 3: 528, 4: 528, 5: 528, 6: 0 } }],
  batidas: [], lancamentos: [], aprovacoes: [], solicitacoes_batida: [], correcoes_ponto: [], escalas: [], escala_funcionario: [],
};
let id = 1000;
const bat = (fid, data, e, sa, ra, s) => { for (const [t, h] of [['entrada', e], ['saida_almoco', sa], ['retorno_almoco', ra], ['saida', s]]) if (h) db.batidas.push({ id: id++, funcionario_id: fid, data, tipo: t, momento: new Date(`${data}T${h}:00-03:00`).toISOString(), correcao_pendente: false }); };
/* T18: antes da vigência, com a jornada ANTIGA (8h48 seg–sex), o cálculo de sempre */
bat(2, '2026-12-14', '08:00', '12:00', '13:00', '17:48');   /* 528 = a jornada antiga: em dia */
bat(2, '2026-12-15', '08:00', '12:00', '13:00', '18:48');   /* +60 */
bat(2, '2026-12-16', '08:00', '12:00', '13:36', '18:00');   /* 504 na escala nova: em dia */
bat(1, '2026-12-24', '08:00', '12:00', '13:00', '15:00');   /* especial: 6h + 2h24 */
bat(1, '2026-12-16', '09:00', '12:00', '13:00', '14:00');   /* Adriano bateu na folga: folga trabalhada */
bat(4, '2026-12-16', '08:00', '12:00', '13:00', '17:48');   /* fora da lista: cálculo antigo */
bat(2, '2026-12-18', '08:00', '12:00', '13:00', '15:00');   /* Codex #1328: folga lançada À MÃO e ele bateu: segue editável */
db.lancamentos.push({ id: id++, funcionario_id: 2, data: '2026-12-18', tipo: 'folga' });
function filtrar(rows, qs) {
  let out = rows.slice();
  for (const [k, v] of qs) {
    if (['select', 'order', 'limit'].includes(k)) continue;
    const mm = /^(eq|ilike|is|gte|lte|in)\.(.*)$/.exec(v); if (!mm) continue;
    out = out.filter((r) => {
      const x = r[k];
      if (mm[1] === 'eq') return String(x) === String(mm[2]);
      if (mm[1] === 'is') return mm[2] === 'false' ? !x : mm[2] === 'true' ? !!x : x == null;
      if (mm[1] === 'gte') return String(x) >= mm[2];
      if (mm[1] === 'lte') return String(x) <= mm[2];
      if (mm[1] === 'in') return mm[2].replace(/[()]/g, '').split(',').includes(String(x));
      if (mm[1] === 'ilike') return String(x || '').toLowerCase() === decodeURIComponent(mm[2]).toLowerCase();
      return true;
    });
  }
  return out;
}
const resp = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => (body == null ? '' : JSON.stringify(body)) });
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const u = new URL(url); const tab = u.pathname.split('/').pop();
  const qs = [...u.searchParams.entries()];
  if ((opts && opts.method || 'GET') === 'GET') {
    let rows = filtrar(db[tab] || [], qs);
    if (tab === 'batidas' || tab === 'lancamentos') rows = rows.map((r) => Object.assign({}, r, { funcionarios: db.funcionarios.find((f) => f.id === r.funcionario_id) }));
    return resp(200, rows);
  }
  if (opts.method === 'PATCH') {   /* 15/12/2026: o PATCH atualiza de verdade (a recusa do almoço curto empurra o retorno) */
    const rows = filtrar(db[tab] || [], qs); const body = JSON.parse(opts.body || '{}');
    rows.forEach((r) => Object.assign(r, body)); return resp(200, rows);
  }
  return resp(200, []);
} };
const ponto = require('../ponto/index.js');
const handle = ponto.routes(async (req) => req._body || {});
async function get(p) {
  const u = new URL('http://x' + p);
  const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
  await handle({ method: 'GET', url: p, headers: { 'x-admin-token': process.env.PONTO_ADMIN_TOKEN } }, res, u);
  return { s: res._s, j: JSON.parse(res._b) };
}
async function post(p, body) {
  const u = new URL('http://x' + p);
  const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
  await handle({ method: 'POST', url: p, _body: body, headers: { 'x-admin-token': process.env.PONTO_ADMIN_TOKEN } }, res, u);
  return { s: res._s, j: JSON.parse(res._b) };
}
(async () => {
  /* o tratamento do gestor, Lucas: 14 e 15 pelo cálculo de sempre (528), 16 pela escala nova (504) */
  const L = (await get('/ponto/admin/dias?funcionario_id=2&inicio=2026-12-14&fim=2026-12-19')).j.dias;
  const dl = (d) => L.find((x) => x.data === d);
  assert.ok(dl('2026-12-14').esperado === 528 && dl('2026-12-14').saldo_efetivo === 0 && !dl('2026-12-14').prog, 'T18: 14/12 pelo cálculo antigo');
  assert.ok(dl('2026-12-15').saldo_efetivo === 60 && !dl('2026-12-15').prog, 'T18: 15/12 mantém a extra de 1h');
  assert.ok(dl('2026-12-16').esperado === 504 && dl('2026-12-16').saldo_efetivo === 0 && dl('2026-12-16').prog.tipo === 'trabalho', '16/12: escala nova');
  assert.ok(dl('2026-12-19').prog.tipo === 'folga' && dl('2026-12-19').esperado === 0, '19/12: Lucas de folga no tratamento');
  assert.ok(dl('2026-12-18').feriado_trab === true && dl('2026-12-18').abono_tipo === 'folga' && dl('2026-12-18').folga_trabalhada === 360 && dl('2026-12-18').trabalhado === 0, 'Codex #1328: folga lançada à mão com batida — editável e separada ' + JSON.stringify(dl('2026-12-18')));
  assert.ok(dl('2026-12-17').feriado_trab === false, 'dia sem lançamento não vira feriado trabalhado');
  /* Adriano: 16/12 folga trabalhada (separada), 24/12 especial com abono */
  const A = (await get('/ponto/admin/dias?funcionario_id=1&inicio=2026-12-16&fim=2026-12-24')).j.dias;
  const da = (d) => A.find((x) => x.data === d);
  assert.ok(da('2026-12-16').folga_trabalhada === 240 && da('2026-12-16').trabalhado === 0 && da('2026-12-16').saldo_efetivo === 0, 'folga trabalhada no tratamento');
  assert.ok(da('2026-12-24').trabalhado === 360 && da('2026-12-24').abono_min === 144 && da('2026-12-24').saldo_efetivo === 0, 'T5 no tratamento');
  assert.ok(da('2026-12-16').prog.cor === 'verde' && da('2026-12-22').prog.cor === 'branco' && da('2026-12-24').prog.cor === 'amarelo', 'as cores (22/12: dia normal desde o ajuste da equipe)');
  /* fora da lista: o cálculo antigo mesmo depois de 16/12 */
  const Z = (await get('/ponto/admin/dias?funcionario_id=4&inicio=2026-12-16&fim=2026-12-16')).j.dias;
  assert.ok(Z[0].esperado === 528 && !Z[0].prog, 'quem não está na escala nova segue a antiga');
  /* T19/T20: o relatório de dezembro — abono separado, sem extra nem banco de horas por causa dele */
  const R = (await get('/ponto/admin/relatorio?ano=2026&mes=12')).j.relatorio;
  const ra = R.find((x) => x.funcionario_id === 1), rl = R.find((x) => x.funcionario_id === 2);
  assert.ok(ra.abonos === 144 && ra.extras === 0 && ra.folga_trabalhada === 240, 'T19: Adriano — abono 2h24 separado, sem extra ' + JSON.stringify({ abonos: ra.abonos, extras: ra.extras, ft: ra.folga_trabalhada }));
  assert.strictEqual(rl.extras, 60, 'T18/T20: Lucas — a extra de 15/12 (cálculo antigo) continua lá');
  assert.ok(typeof rl.faltas_dias === 'number', 'o relatório traz as faltas');
  /* a programação pelo painel */
  const C = (await get('/ponto/admin/programacao?inicio=2026-12-16&fim=2026-12-20')).j;
  assert.ok(C.dias.length === 5 && C.dias[0].por.Adriano.tipo === 'folga' && C.funcionarios.length === 3, 'a rota da programação');
  assert.deepStrictEqual(C.sem_cadastro, [], 'os três casam com o cadastro');
  /* cadastrar pelo painel: a folga nova do Lucas em 24/12 (ele já tinha) troca só a dele — o especial do Adriano e do Ygor fica */
  const P1 = await post('/ponto/admin/programacao', { acao: 'excecao', inicio: '2026-12-24', quem: 'Lucas', tipo: 'especial', entrada: '08:00', saida: '12:00', trabalho_min: 240, abono_min: 264 });
  assert.strictEqual(P1.s, 200, 'cadastra ' + JSON.stringify(P1.j));
  const C2 = (await get('/ponto/admin/programacao?inicio=2026-12-24&fim=2026-12-24')).j.dias[0].por;
  assert.ok(C2.Lucas.tipo === 'especial' && C2.Adriano.tipo === 'especial' && C2.Adriano.abono_min === 144 && C2.Ygor.tipo === 'especial', 'a exceção nova não apaga a dos outros no mesmo dia ' + JSON.stringify(C2));
  const P2 = await post('/ponto/admin/programacao', { acao: 'excecao', inicio: '2026-12-28', quem: 'Fulano', tipo: 'folga' });
  assert.strictEqual(P2.s, 400, 'quem não está na lista é recusado pelo painel');
  const P3 = await post('/ponto/admin/programacao', { acao: 'remover', data: '2026-12-24', quem: 'Lucas' });
  assert.ok(P3.s === 200 && (await get('/ponto/admin/programacao?inicio=2026-12-24&fim=2026-12-24')).j.dias[0].por.Lucas.tipo === 'trabalho', 'remover a exceção: o dia volta pro padrão');
  assert.ok(fs.existsSync(path.join(TMP, '_escala-5x2-historico.jsonl')), 'o histórico das alterações');
  /* Codex #1328: a exceção sabe de quem é ("todos" ou o nome) — e a de "todos" sai pra todos pelo painel */
  const C3 = (await get('/ponto/admin/programacao?inicio=2026-12-16&fim=2027-01-02')).j.dias;
  assert.ok(C3[0].por.Adriano.quem_excecao === 'Adriano' && C3[C3.length - 1].por.Lucas.quem_excecao === 'todos', 'a dona da exceção vai pro painel');
  await post('/ponto/admin/programacao', { acao: 'remover', data: '2027-01-02', quem: 'todos' });
  const C4 = (await get('/ponto/admin/programacao?inicio=2027-01-02&fim=2027-01-02')).j.dias[0].por;
  assert.ok(['Adriano', 'Lucas', 'Ygor'].every((n) => C4[n].tipo === 'trabalho'), 'remover a exceção de "todos": sai pra todos');
  /* Codex #1328: expediente especial SEM almoço — o "Pela escala" é um turno só (não inventa 1h36 de almoço) */
  await post('/ponto/admin/programacao', { acao: 'excecao', inicio: '2026-12-29', quem: 'Ygor', tipo: 'especial', entrada: '08:00', saida: '15:00', trabalho_min: 420, abono_min: 84 });
  const Dy = (await get('/ponto/admin/dias?funcionario_id=3&inicio=2026-12-28&fim=2026-12-29')).j.dias;
  assert.deepStrictEqual(Dy.find((x) => x.data === '2026-12-29').turnos, [['08:00', '15:00']], 'especial sem almoço: um turno');
  assert.deepStrictEqual(Dy.find((x) => x.data === '2026-12-28').turnos, [['08:00', '12:00'], ['13:36', '18:00']], 'dia normal: os dois turnos com 1h36 de almoço');
  /* Codex #1328: no especial sem almoço o funcionário bate entrada e SAÍDA (a 2ª batida não vira saída pro almoço) */
  const crypto = require('crypto');
  const tokenDe = (fid) => { const pl = `${fid}.${Date.now() + 3600e3}.${crypto.createHash('sha256').update('').digest('hex').slice(0, 12)}`; return Buffer.from(pl).toString('base64') + '.' + crypto.createHmac('sha256', process.env.PONTO_SESSION_SECRET).update(pl).digest('hex'); };
  const Mb = await post('/ponto/minhas-batidas', { token: tokenDe(3), data: '2026-12-29' });
  assert.ok(Mb.s === 200 && JSON.stringify(Mb.j.ordem) === '["entrada","saida"]' && Mb.j.proximo === 'entrada', 'especial sem almoço: só entrada e saída ' + JSON.stringify(Mb.j));
  bat(3, '2026-12-29', '08:00');
  const Mb2 = await post('/ponto/minhas-batidas', { token: tokenDe(3), data: '2026-12-29' });
  assert.strictEqual(Mb2.j.proximo, 'saida', 'depois da entrada, a próxima é a SAÍDA');
  db.batidas = db.batidas.filter((x) => !(x.funcionario_id === 3 && x.data === '2026-12-29'));   /* o Ygor segue sem batida no mês (o teste do relatório abaixo depende disso) */
  const Mn = await post('/ponto/minhas-batidas', { token: tokenDe(3), data: '2026-12-28' });
  assert.strictEqual(Mn.j.ordem.length, 4, 'dia normal: as 4 batidas');
  /* Codex #1328: período acima de 120 dias é recusado (antes cortava em silêncio) */
  const Plong = await post('/ponto/admin/programacao', { acao: 'excecao', inicio: '2027-01-01', fim: '2027-12-31', quem: 'Lucas', tipo: 'folga' });
  assert.strictEqual(Plong.s, 400, 'um ano inteiro de uma vez é recusado ' + JSON.stringify(Plong.j));
  assert.ok((await get('/ponto/admin/programacao?inicio=2027-01-05&fim=2027-01-05')).j.dias[0].por.Lucas.tipo !== 'folga', 'e nada foi gravado');
  const P120 = await post('/ponto/admin/programacao', { acao: 'excecao', inicio: '2027-05-01', fim: '2027-08-28', quem: 'Lucas', tipo: 'folga' });
  assert.strictEqual(P120.s, 200, '120 dias cabem');
  /* 15/12/2026 (complemento do dono): o funcionário vê o retorno previsto pela duração do intervalo DO DIA (saiu 12:30 → volta 14:06) */
  assert.strictEqual((await post('/ponto/minhas-batidas', { token: tokenDe(2), data: '2027-01-05' })).j.almoco_minimo, 96, 'dia regular da 5x2: 96 min');
  assert.strictEqual((await post('/ponto/minhas-batidas', { token: tokenDe(1), data: '2026-12-24' })).j.almoco_minimo, 60, 'especial de 24/12: 60 min');
  assert.strictEqual((await post('/ponto/minhas-batidas', { token: tokenDe(4), data: '2027-01-05' })).j.almoco_minimo, 60, 'fora da escala: o mínimo da configuração');
  /* recusado o almoço curto: o retorno vai pra saída + o intervalo do dia (96 na 5x2), não 1h */
  bat(2, '2027-01-05', '08:00', '12:30', '13:20', '18:00');
  db.aprovacoes.push({ id: 'ap1', funcionario_id: 2, data: '2027-01-05', status: 'pendente' });
  const Rj = await post('/ponto/admin/aprovacoes/ap1', { status: 'rejeitado' });
  assert.strictEqual(Rj.s, 200, 'recusa ' + JSON.stringify(Rj.j));
  const ret = db.batidas.find((x) => x.funcionario_id === 2 && x.data === '2027-01-05' && x.tipo === 'retorno_almoco');
  assert.strictEqual(new Date(ret.momento).toISOString(), new Date('2027-01-05T14:06:00-03:00').toISOString(), 'saiu 12:30 → o retorno vai pra 14:06');
  /* o almoço curto no relatório é pela duração do dia: 60 min num dia regular da 5x2 é curto */
  bat(3, '2027-01-07', '08:00', '12:00', '13:00', '18:24');
  const Rj1 = (await get('/ponto/admin/relatorio?ano=2027&mes=1')).j.relatorio.find((x) => x.funcionario_id === 3);
  assert.strictEqual(Rj1.almocos_curtos, 1, 'almoço de 60 min num dia regular da 5x2 (96) conta como curto');
  db.batidas = db.batidas.filter((x) => !(x.funcionario_id === 3 && x.data === '2027-01-07'));
  /* Codex #1328: quem está na escala entra no relatório mesmo sem nenhuma batida no mês (as faltas dele aparecem) */
  const R2 = (await get('/ponto/admin/relatorio?ano=2026&mes=12')).j.relatorio;
  assert.ok(R2.some((x) => x.funcionario_id === 3), 'o Ygor, sem batida em dezembro, está no relatório');
  const R3 = (await get('/ponto/admin/relatorio?ano=2026&mes=11')).j.relatorio;
  assert.ok(!R3.some((x) => x.funcionario_id === 3), 'mas não em novembro (antes da escala)');
  /* 17/12/2026 (o dono: "qdo eu pegar o resumo do mês, a contabilidade vai conseguir entender"): as férias à parte no relatório —
     os dias corridos (domingo e folga dentro do período contam) e as horas creditadas, que também estão no trabalhado */
  {
    const dias14 = Array.from({ length: 14 }, (_, i) => `2027-02-${String(i + 1).padStart(2, '0')}`);
    for (const d of dias14) db.lancamentos.push({ id: id++, funcionario_id: 3, data: d, tipo: 'ferias' });
    db.lancamentos.push({ id: id++, funcionario_id: 4, data: '2027-02-03', tipo: 'ferias' });   /* fora da escala 5x2: o cálculo antigo */
    bat(4, '2027-02-04', '08:00', '12:00', '13:00', '17:48');
    const Rf = (await get('/ponto/admin/relatorio?ano=2027&mes=2')).j.relatorio;
    const ry = Rf.find((x) => x.funcionario_id === 3), rz = Rf.find((x) => x.funcionario_id === 4);
    const ferY = ry.detalhe.filter((d) => d.abono === 'Férias');
    const credY = ferY.reduce((a, d) => a + d.trabalhado, 0);
    assert.ok(ry.ferias_dias === 14 && ferY.length === 14, 'férias: os 14 dias corridos, domingo e folga dentro (' + ry.ferias_dias + ', ' + ferY.length + ' com "Férias")');
    assert.ok(ry.ferias_min === credY && credY > 0 && ry.faltas_dias === ry.detalhe.filter((d) => d.falta).length && !ferY.some((d) => d.falta),
      'férias: as horas creditadas à parte (' + ry.ferias_min + ' = ' + credY + ') e nenhum dia de férias é falta');
    assert.ok(rz.ferias_dias === 1 && rz.ferias_min === 528, 'férias fora da escala 5x2 (cálculo antigo): 1 dia, 8h48 (' + rz.ferias_dias + ', ' + rz.ferias_min + ')');
    const Dy = (await get('/ponto/admin/dias?funcionario_id=3&inicio=2027-02-01&fim=2027-02-14')).j.dias;
    assert.ok(Dy.every((d) => d.abono_tipo === 'ferias'), 'o tratamento das batidas mostra os 14 dias como férias');
    /* Codex #1378: feriado lançado DENTRO do período de férias — o dia vale pelo feriado nas horas, mas os dias de férias seguem 14 */
    db.lancamentos.push({ id: id++, funcionario_id: 3, data: '2027-02-02', tipo: 'feriado' });
    const Rh = (await get('/ponto/admin/relatorio?ano=2027&mes=2')).j.relatorio.find((x) => x.funcionario_id === 3);
    assert.strictEqual(Rh.ferias_dias, 14, 'férias com feriado dentro do período: continuam 14 dias (' + Rh.ferias_dias + ')');
    const Dh = (await get('/ponto/admin/dias?funcionario_id=3&inicio=2027-02-01&fim=2027-02-28')).j.dias;
    const d02 = Dh.find((d) => d.data === '2027-02-02');
    assert.ok(Dh.filter((d) => d.ferias).length === 14 && d02.ferias === true && d02.abono_tipo === 'feriado' && !Dh.find((d) => d.data === '2027-02-15').ferias,
      'o tratamento (e o espelho impresso, que conta por ele) marca os 14 dias de férias — o dia com feriado também — e nada fora do período');
    db.lancamentos = db.lancamentos.filter((x) => x.tipo !== 'ferias' && x.tipo !== 'feriado'); db.batidas = db.batidas.filter((x) => !(x.funcionario_id === 4 && x.data === '2027-02-04'));
  }
  console.log('ok — escala 5x2 do ponto: os 20 testes do documento, o rodízio de jan/fev/mar dia a dia, a apuração, a configuração e o histórico antigo intacto');
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
