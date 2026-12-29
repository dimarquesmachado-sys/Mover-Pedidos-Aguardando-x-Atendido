'use strict';
/* 29/12/2026 — O RELATÓRIO DO MÊS COM TODAS AS BATIDAS, OU ERRO (auditoria do Codex, A190).

   O caso: o relatório lia as batidas da equipe inteira numa consulta só. O banco corta a resposta num teto de linhas (1.000 no padrão do Supabase) sem avisar:
   12 pessoas × 22 dias × 4 batidas = 1.056, e as 56 do fim do mês sumiam da conta — horas a menos no fechamento, sem nenhum aviso.

   O QUE SE PROVA: o ponto/index.js INTEIRO (as rotas de produção) com um Supabase de mentira que corta no teto, diz quantas linhas tem e falha quando o
   teste manda. O relatório tem que bater, pessoa por pessoa, com o histórico individual. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-a190-'));
process.env.PONTO_DATA_DIR = TMP;
process.env.PONTO_ADMIN_TOKEN = 'admin-a190';
process.env.PONTO_SESSION_SECRET = 'segredo-a190';
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

/* ── o Supabase de mentira, com o teto de linhas ── */
const db = {};
const cfg = { teto: 1000, conta: true, mentir: 0, falhar: null, aoLer: null };
const lidas = [];
function casa(r, k, v) {
  const m = /^(eq|is|gt|gte|lte|in)\.(.*)$/.exec(v); if (!m) return true;
  const x = r[k];
  if (m[1] === 'eq') return String(x) === m[2];
  if (m[1] === 'is') return m[2] === 'false' ? !x : m[2] === 'true' ? !!x : x == null;
  if (m[1] === 'gt') return typeof x === 'number' ? x > Number(m[2]) : String(x) > m[2];
  if (m[1] === 'gte') return String(x) >= m[2];
  if (m[1] === 'lte') return String(x) <= m[2];
  return m[2].replace(/[()]/g, '').split(',').includes(String(x));
}
const corta = (r, sel) => { if (!sel || sel.startsWith('*')) return Object.assign({}, r); const o = {}; for (const c of sel.split(',')) o[c] = r[c]; return o; };
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, o) => {
  const u = new URL(url), tab = u.pathname.split('/').pop(), qs = [...u.searchParams.entries()], g = (k) => u.searchParams.get(k);
  assert.strictEqual((o && o.method) || 'GET', 'GET', 'o relatório só lê');
  lidas.push({ tab, qs: u.search });
  const f = cfg.falhar && cfg.falhar(tab, lidas.filter((l) => l.tab === tab).length);
  if (f) return { ok: false, status: f, headers: { get: () => null }, json: async () => ({}), text: async () => 'recusado' };
  let rows = (db[tab] || []).filter((r) => qs.every(([k, v]) => ['select', 'order', 'limit'].includes(k) || casa(r, k, v)));
  const ord = String(g('order') || '').split(',').filter(Boolean).map((x) => x.split('.'));
  rows = rows.slice().sort((a, b) => { for (const [k, d] of ord) { const c = typeof a[k] === 'number' ? a[k] - b[k] : String(a[k]).localeCompare(String(b[k])); if (c) return d === 'desc' ? -c : c; } return 0; });
  const total = rows.length, contar = cfg.conta && /count=exact/.test((o.headers || {}).Prefer || '');
  rows = rows.slice(0, Math.min(cfg.teto, Number(g('limit')) || Infinity));
  if (cfg.aoLer) cfg.aoLer(tab, rows);
  const faixa = (rows.length ? '0-' + (rows.length - 1) : '*') + '/' + (contar ? total + cfg.mentir : '*');
  return { ok: true, status: 200, headers: { get: (h) => (h.toLowerCase() === 'content-range' ? faixa : null) }, json: async () => rows.map((r) => corta(r, g('select'))), text: async () => '' };
} };

const ponto = require('../ponto/index.js');
const handle = ponto.routes(async (req) => req._body || {});
async function abrir(p) {
  const u = new URL('http://x' + p); let s = 0, b = '';
  await handle({ method: 'GET', url: p, headers: { 'x-admin-token': 'admin-a190' }, socket: {} }, { writeHead(x) { s = x; }, setHeader() {}, end(x) { b = String(x || ''); } }, u);
  return { s, j: JSON.parse(b) };
}

/* outubro de 2026: 22 dias úteis. As batidas entram pessoa por pessoa, de trás pra frente no mês — a ordem do id não é a da hora. */
const MES = '2026-10', DIAS = [];
for (let d = 31; d >= 1; d--) { const dia = MES + '-' + String(d).padStart(2, '0'), dow = new Date(dia + 'T12:00:00Z').getUTCDay(); if (dow && dow < 6) DIAS.push(dia); }
const HORAS = [['saida', '17:00'], ['retorno_almoco', '13:00'], ['saida_almoco', '12:00'], ['entrada', '08:00']];
function montar(pessoas) {
  let id = 1;
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, { funcionarios: [], batidas: [], lancamentos: [], aprovacoes: [], solicitacoes_batida: [], correcoes_ponto: [], escalas: [], escala_funcionario: [],
    config: [{ id: 1, tolerancia_min: 0, almoco_minimo: 60, jornada_min: { 0: 0, 1: 480, 2: 480, 3: 480, 4: 480, 5: 480, 6: 0 } }] });
  for (let f = 1; f <= pessoas; f++) {
    db.funcionarios.push({ id: f, nome: 'Pessoa ' + String(f).padStart(3, '0'), matricula: String(f), ativo: true });
    for (const data of DIAS) for (const [tipo, h] of HORAS) db.batidas.push({ id: id++, funcionario_id: f, data, tipo, momento: new Date(`${data}T${h}:00-03:00`).toISOString(), correcao_pendente: false });
  }
  Object.assign(cfg, { teto: 1000, conta: true, mentir: 0, falhar: null, aoLer: null }); lidas.length = 0;
}
const REL = '/ponto/admin/relatorio?ano=2026&mes=10';
const individual = async (f) => (await abrir(`/ponto/admin/dias?funcionario_id=${f}&inicio=${MES}-01&fim=${MES}-31`)).j;
const DIA = 480, MES_CHEIO = 22 * DIA;

(async () => {
  assert.strictEqual(DIAS.length, 22);

  /* ═══ 1. o caso da auditoria: 12 pessoas, 1.056 batidas, teto de 1.000 ═══ */
  {
    montar(12); assert.strictEqual(db.batidas.length, 1056);
    const r = await abrir(REL);
    assert.strictEqual(r.s, 200, JSON.stringify(r.j).slice(0, 200));
    assert.strictEqual(r.j.relatorio.length, 12);
    for (const p of r.j.relatorio) {
      assert.deepStrictEqual([p.trabalhado, p.esperado, p.deficit, p.dias_pendentes], [MES_CHEIO, MES_CHEIO, 0, 0], 'A190: ' + p.nome + ' com o mês inteiro');
      const ind = await individual(p.funcionario_id), dias = Array.isArray(ind) ? ind : ind.dias;
      assert.strictEqual(dias.reduce((s, d) => s + (d.trabalhado || 0), 0), p.trabalhado, 'A190: o relatório bate com o histórico individual de ' + p.nome);
    }
    assert.strictEqual(lidas.filter((l) => l.tab === 'batidas' && /count|id=gt/.test(l.qs)).length, 1, 'a 2ª página parte da última linha lida');
  }

  /* ═══ 2. o teto do banco menor que o lote pedido, e o banco que não diz quantas tem ═══ */
  for (const conta of [true, false]) {
    montar(12); cfg.teto = 300; cfg.conta = conta;
    const r = await abrir(REL);
    assert.ok(r.s === 200 && r.j.relatorio.length === 12 && r.j.relatorio.every((p) => p.trabalhado === MES_CHEIO && !p.dias_pendentes), 'teto de 300 (contando: ' + conta + '): o mês inteiro');
    assert.strictEqual(lidas.filter((l) => l.tab === 'batidas').length, conta ? 4 : 5, 'contando, para na última; sem contar, só a página vazia diz que acabou');
  }

  /* ═══ 3. o que cabe numa página segue numa leitura só ═══ */
  {
    montar(3);
    const r = await abrir(REL);
    assert.ok(r.s === 200 && r.j.relatorio.every((p) => p.trabalhado === MES_CHEIO));
    assert.deepStrictEqual(['funcionarios', 'batidas', 'lancamentos', 'escala_funcionario'].map((t) => lidas.filter((l) => l.tab === t).length), [1, 1, 1, 1]);
    /* duas entradas no mesmo dia: vale a da hora mais cedo, como no histórico — não a do id menor */
    db.batidas.push({ id: 9001, funcionario_id: 1, data: MES + '-30', tipo: 'entrada', momento: `${MES}-30T10:30:00.000Z`, correcao_pendente: false });
    const dois = (await abrir(REL)).j.relatorio[0].detalhe.find((d) => d.data === MES + '-30');
    assert.strictEqual(dois.horarios.entrada, '07:30', 'a primeira pela hora: ' + dois.horarios.entrada);
  }

  /* ═══ 4. página que falha, ou lista que não fecha com a quantidade: erro, nunca o mês pela metade ═══ */
  {
    montar(12); cfg.falhar = (tab, vez) => (tab === 'batidas' && vez === 2 ? 400 : 0);
    const r = await abrir(REL);
    assert.ok(r.s === 500 && r.j.erro && !r.j.relatorio, 'A190: a 2ª página falhou — sem relatório: ' + r.s);
    montar(12); cfg.mentir = 7;   /* o banco diz ter 7 a mais do que entrega */
    const m = await abrir(REL);
    assert.ok(m.s === 500 && /não veio inteira/.test(m.j.erro) && !m.j.relatorio, 'A190: faltou linha — erro: ' + JSON.stringify(m.j).slice(0, 200));
  }

  /* ═══ 5. alguém bate o ponto (ou o gestor apaga uma batida) no meio da leitura: ninguém some nem conta em dobro ═══ */
  {
    montar(12); let feito = false;
    cfg.aoLer = (tab) => { if (tab !== 'batidas' || feito) return; feito = true;
      db.batidas.splice(db.batidas.findIndex((b) => b.id === 1), 1);   /* uma da página que já foi lida saiu */
      db.batidas.push({ id: 9000, funcionario_id: 12, data: MES + '-31', tipo: 'entrada', momento: `${MES}-31T11:00:00.000Z`, correcao_pendente: false }); };
    const r = await abrir(REL);
    assert.ok(r.s === 200 && r.j.relatorio.slice(1, 11).every((p) => p.trabalhado === MES_CHEIO), 'a remoção na 1ª página não deslocou a 2ª');
    assert.strictEqual(r.j.relatorio[11].trabalhado, MES_CHEIO, 'a última pessoa também está inteira');
    assert.strictEqual(r.j.relatorio[11].dias_pendentes, 1, 'e a batida nova (um sábado, só a entrada) apareceu');
  }

  /* ═══ 6. o que acompanha: lançamentos, pessoas e escalas também passam do teto ═══ */
  {
    montar(12); cfg.teto = 5;
    db.batidas = db.batidas.filter((b) => b.data >= MES + '-30');   /* só um dia, senão são 200 páginas */
    db.lancamentos = db.funcionarios.map((f, i) => ({ id: 500 + i, funcionario_id: f.id, data: MES + '-29', tipo: 'atestado' }));
    db.escalas = [{ id: 1, nome: 'Curta', jornada_min: { 5: 60 }, tolerancia_min: 0 }, { id: 2, nome: 'Seis horas', jornada_min: { 4: 360, 5: 360 }, tolerancia_min: 0 }];
    db.escala_funcionario = []; let id = 1;
    for (const f of db.funcionarios) db.escala_funcionario.push({ id: id++, funcionario_id: f.id, escala_id: 2, vigencia_inicio: '2026-09-01' }, { id: id++, funcionario_id: f.id, escala_id: 1, vigencia_inicio: '2026-01-01' });
    const r = await abrir(REL);
    assert.strictEqual(r.s, 200, JSON.stringify(r.j).slice(0, 200));
    for (const p of r.j.relatorio) assert.deepStrictEqual([p.nome, p.trabalhado, p.esperado, p.extras], [p.nome, 480 + 360, 720, 120], 'A190: o atestado e a escala mais nova de ' + p.nome);
    assert.ok(!r.j.relatorio.some((p) => p.nome === '(removido)'));

    /* as listas do admin, na ordem de sempre */
    const l = (await abrir(`/ponto/admin/lancamentos?inicio=${MES}-01&fim=${MES}-31`)).j; assert.strictEqual(l.length, 12);
    db.lancamentos[0].data = MES + '-02';
    assert.strictEqual((await abrir('/ponto/admin/lancamentos')).j[11].data, MES + '-02', 'lançamentos: o mais novo primeiro');
    const b = (await abrir(`/ponto/admin/batidas?inicio=${MES}-01&fim=${MES}-31`)).j;
    assert.strictEqual(b.length, 48); assert.deepStrictEqual([b[0].tipo, b[47].tipo], ['entrada', 'saida'], 'batidas: pela data e pela hora');
    db.batidas.push({ id: 2000, funcionario_id: 1, data: MES + '-01', tipo: 'entrada', momento: `${MES}-01T23:00:00.000Z` });
    assert.strictEqual((await abrir(`/ponto/admin/batidas?inicio=${MES}-01&fim=${MES}-31`)).j[0].id, 2000);
    const a = (await abrir('/ponto/admin/atribuicoes')).j;
    assert.ok(a.length === 24 && a[0].vigencia_inicio === '2026-09-01' && a[23].vigencia_inicio === '2026-01-01', 'atribuições: a mais nova primeiro');
  }

  console.log('OK — ponto: o relatório do mês lê todas as batidas, lançamentos, pessoas e escalas, página por página, conferindo a quantidade; o que não veio inteiro é erro, não horas a menos.');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
