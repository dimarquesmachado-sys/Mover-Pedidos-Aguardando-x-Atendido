'use strict';
/* 26/12/2026 — PONTO: MUDAR A ESCALA DE HOJE NÃO REFAZ OS MESES QUE JÁ PASSARAM (auditoria do Codex, A189). O ponto/index.js inteiro, pelas rotas de produção, com
   um Supabase de mentira que grava, filtra e falha quando o teste manda.
     O caso da ficha: a mesma segunda-feira de novembro tinha previsto de 480 min; trocar a jornada da escala pra 360 hoje a fazia virar 360. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-esc-')); process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
Object.assign(process.env, { PONTO_DATA_DIR: TMP, PONTO_ADMIN_TOKEN: 'admin-esc', PONTO_SESSION_SECRET: 's', PONTO_SUPABASE_URL: 'https://ponto.supabase.teste', PONTO_SUPABASE_SERVICE_KEY: 'k' });
let fim = false; process.on('exit', () => { if (!fim) { process.stderr.write('FALHOU: o teste não chegou ao fim\n'); process.exitCode = 1; } });

const db = {}; let ids = 100, falhar = null; const gravou = [];
const J = (m) => ({ 0: 0, 1: m, 2: m, 3: m, 4: m, 5: m, 6: 0 }), T = (a, b) => ({ 1: [[a, b]] });
const casa = (r, k, v) => { const m = /^(eq|gte|lte|in)\.(.*)$/s.exec(v); if (!m) return true; const x = String(r[k]), y = m[2]; return m[1] === 'eq' ? x === y : m[1] === 'gte' ? x >= y : m[1] === 'lte' ? x <= y : y.replace(/[()]/g, '').split(',').includes(x); };
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, o = {}) => {
  const metodo = o.method || 'GET', u = new URL(url), tab = u.pathname.split('/').pop(), qs = [...u.searchParams.entries()].filter(([k]) => !['select', 'order', 'limit', 'on_conflict'].includes(k)), corpo = o.body ? JSON.parse(o.body) : null;
  const resp = (status, b) => ({ ok: status < 400, status, json: async () => b, text: async () => (b == null ? '' : JSON.stringify(b)) }), t = db[tab] || (db[tab] = []), alvo = t.filter((r) => qs.every(([k, v]) => casa(r, k, v)));
  const f = falhar ? falhar(metodo, tab, corpo, u.search) : null; if (f === 'recusa') return resp(400, { message: 'recusado' }); if (metodo !== 'GET') gravou.push(metodo + ' ' + tab);
  let saida;
  if (metodo === 'GET') { let l = alvo.map((r) => JSON.parse(JSON.stringify(r))); const ord = /^(\w+)\.(asc|desc)/.exec(u.searchParams.get('order') || ''); if (ord) l = l.sort((a, b) => String(a[ord[1]]).localeCompare(String(b[ord[1]])) * (ord[2] === 'asc' ? 1 : -1)); saida = resp(200, l); }
  else if (metodo === 'POST') { const n = [].concat(corpo).map((r) => Object.assign({ id: ids++ }, r)); t.push(...n); saida = resp(201, /representation/.test((o.headers || {}).Prefer || '') ? JSON.parse(JSON.stringify(n)) : null); }
  else if (metodo === 'PATCH') { for (const r of alvo) Object.assign(r, corpo); saida = resp(200, JSON.parse(JSON.stringify(alvo))); }
  else { db[tab] = t.filter((r) => !alvo.includes(r)); saida = resp(204, null); }
  if (f === 'perde') { const e = new Error('socket hang up'); e.code = 'EPROTO'; throw e; }   /* gravou, e a resposta não chegou */
  return saida;
} };
const handle = require('../ponto/index.js').routes(async (req) => req._body || {});
const chamar = async (method, p, body) => { const res = { writeHead(s) { this.s = s; }, setHeader() {}, end(b) { this.b = String(b || ''); } }; await handle({ method, url: p, _body: body, headers: { 'x-admin-token': 'admin-esc' }, socket: {} }, res, new URL('http://x' + p)); let j = null; try { j = JSON.parse(res.b); } catch (e) { j = res.b; } return { s: res.s, j }; };
const HOJE = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), anda = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/* a segunda-feira de n semanas atrás, e a primeira segunda de hoje em diante */
const segunda = (sem) => { let d = anda(HOJE, -7 * sem); while (new Date(d + 'T12:00:00Z').getUTCDay() !== 1) d = anda(d, sem ? -1 : 1); return d; };
const VELHA = segunda(6), NOVA = segunda(0);
const zerar = () => { for (const k of Object.keys(db)) delete db[k]; falhar = null; gravou.length = 0; for (const n of fs.readdirSync(TMP)) fs.rmSync(path.join(TMP, n), { recursive: true, force: true });
  Object.assign(db, { funcionarios: [1, 2, 3].map((id) => ({ id, nome: ['Ana Teste', 'Beto Teste', 'Caio Teste'][id - 1], matricula: String(id), email: id + '@x', ativo: true })), config: [{ id: 1, almoco_minimo: 60, tolerancia_min: 0, jornada_min: J(60) }], batidas: [], lancamentos: [], aprovacoes: [], solicitacoes_batida: [], correcoes_ponto: [],
    escalas: [{ id: 10, nome: 'Padrão', jornada_min: J(480), tolerancia_min: 10, turnos: T('08:00', '16:00') }, { id: 11, nome: 'Meio período', jornada_min: J(240), tolerancia_min: 5, turnos: null }],
    escala_funcionario: [{ id: 50, funcionario_id: 1, escala_id: 10, vigencia_inicio: anda(HOJE, -300) }, { id: 51, funcionario_id: 2, escala_id: 10, vigencia_inicio: anda(HOJE, -300) }, { id: 52, funcionario_id: 2, escala_id: 11, vigencia_inicio: anda(HOJE, -100) }] }); };
/* o previsto do dia, como o tratamento de ponto mostra */
const previsto = async (func, dia) => { db.lancamentos = [{ funcionario_id: func, data: dia, tipo: 'ferias' }]; const r = await chamar('GET', `/ponto/admin/dias?funcionario_id=${func}&inicio=${dia}&fim=${dia}`); db.lancamentos = []; return r.j.dias[0].esperado; };
const editar = (id, o) => chamar('POST', '/ponto/admin/escalas/' + id, o), foto = () => JSON.stringify([db.escalas, db.escala_funcionario]);

(async () => {
  /* ═══ o caso da ficha ═══ */
  zerar(); assert.strictEqual(await previsto(1, VELHA), 480);
  let r = await editar(10, { nome: 'Padrão', jornada_min: J(360), tolerancia_min: 10, turnos: T('08:00', '14:00') }); assert.deepStrictEqual([r.s, r.j.vale_desde, r.j.antiga_ate, r.j.funcionarios], [200, HOJE, anda(HOJE, -1), 1], JSON.stringify(r));
  assert.deepStrictEqual([await previsto(1, VELHA), await previsto(1, anda(NOVA, 7))], [480, 360], 'o mês passado mudou junto com a escala de hoje'); assert.strictEqual(await previsto(2, anda(HOJE, -110) < VELHA ? segunda(20) : VELHA), 480, 'quem já saiu dela tem os dias antigos iguais'); assert.strictEqual(await previsto(2, anda(NOVA, 7)), 240, 'e continua na escala de agora');
  let l = (await chamar('GET', '/ponto/admin/escalas')).j; assert.deepStrictEqual(l.filter((e) => e.nome === 'Padrão').map((e) => [e.jornada_min[1], !!e.guardada, e.ate || null]).sort(), [[360, false, null], [480, true, anda(HOJE, -1)]]);
  assert.strictEqual((await editar(10, { jornada_min: J(100) })).s, 409, 'a antiga não se edita mais'); assert.strictEqual(await previsto(1, VELHA), 480);
  /* de novo, no mesmo dia: a nova ainda não valeu em dia nenhum antes de hoje — muda no lugar, sem empilhar versão */
  const nova = l.find((e) => e.jornada_min[1] === 360).id; r = await editar(nova, { jornada_min: J(300) }); assert.deepStrictEqual([r.s, r.j.mudou_no_lugar, db.escalas.length, await previsto(1, anda(NOVA, 7)), await previsto(1, VELHA)], [200, true, 3, 300, 480]);

  /* ═══ de um dia escolhido, e quem tem atribuição marcada depois ═══ */
  zerar(); db.escala_funcionario.push({ id: 53, funcionario_id: 3, escala_id: 10, vigencia_inicio: anda(HOJE, 20) }, { id: 54, funcionario_id: 1, escala_id: 11, vigencia_inicio: anda(HOJE, 40) }); const DESDE = segunda(3);
  r = await editar(10, { tolerancia_min: 0, jornada_min: J(420), vale_desde: DESDE }); assert.strictEqual(r.j.vale_desde, DESDE);
  assert.deepStrictEqual([await previsto(1, segunda(4)), await previsto(1, DESDE), await previsto(3, anda(NOVA, 28)), await previsto(1, anda(NOVA, 49))], [480, 420, 420, 240], 'antes, no dia, quem começa depois na mesma escala, e a troca marcada pra depois');
  assert.deepStrictEqual(db.escala_funcionario.filter((a) => a.escala_id === 10).map((a) => a.id), [50, 51]); assert.strictEqual(db.escalas.find((e) => e.id === r.j.id).turnos[1][0][0], '08:00', 'o que não foi mandado vem da antiga');
  /* um dia que não existe, dentro do tempo em que a escala valeu: o 31 do último mês curto */
  let falso = anda(HOJE, -1); while (!(falso.endsWith('-30') && anda(falso, 1).endsWith('-01'))) falso = anda(falso, -1); falso = falso.slice(0, 8) + '31';
  for (const [vale, st] of [[anda(HOJE, 1), 400], [falso, 400], ['ontem', 400]]) { const a = foto(); r = await editar(11, { jornada_min: J(1), vale_desde: vale }); assert.deepStrictEqual([r.s, foto() === a], [st, true], vale); if (vale === falso) assert.ok(/dia válido/.test(r.j.erro), r.j.erro); }

  /* ═══ o que muda no lugar ═══ */
  zerar(); r = await editar(10, { nome: 'Padrão 40h', jornada_min: { 6: 0, 5: 480, 4: 480, 3: 480, 2: 480, 1: 480, 0: 0 }, tolerancia_min: 10, turnos: T('08:00', '16:00') }); assert.deepStrictEqual([r.j.mudou_no_lugar, db.escalas.length, db.escalas[0].nome], [true, 2, 'Padrão 40h'], 'só o nome (e as chaves em outra ordem)');
  r = await editar(10, { jornada_min: J(360), corrigir_passado: true }); assert.deepStrictEqual([r.j.mudou_no_lugar, await previsto(1, VELHA)], [true, 360], 'a escala cadastrada errada, dita, corrige o passado');
  db.escalas.push({ id: 12, nome: 'Sem ninguém', jornada_min: J(60), tolerancia_min: 0, turnos: null }); r = await editar(12, { jornada_min: J(90) }); assert.deepStrictEqual([r.j.mudou_no_lugar, db.escalas.length], [true, 3]); assert.strictEqual((await editar(999, { nome: 'x' })).s, 404);

  /* ═══ o banco falha no meio: nada muda ═══ */
  for (const [diz, onde] of [['os vínculos novos', (m, t) => m === 'POST' && t === 'escala_funcionario'], ['os vínculos de depois', (m, t, c) => m === 'PATCH' && t === 'escala_funcionario' && c.escala_id !== 10]]) for (const como of ['recusa', 'perde']) {
    zerar(); db.escala_funcionario.push({ id: 53, funcionario_id: 3, escala_id: 10, vigencia_inicio: anda(HOJE, 20) }); const a = foto(); falhar = (m, t, c) => (onde(m, t, c) ? como : null); r = await editar(10, { jornada_min: J(360) }); falhar = null;
    assert.deepStrictEqual([r.s, foto()], [500, a], diz + ' (' + como + '): sobrou coisa pela metade'); assert.ok(/Nada mudou/.test(r.j.erro)); assert.ok(!(await chamar('GET', '/ponto/admin/escalas')).j.some((e) => e.guardada)); }
  zerar(); falhar = (m, t) => (t === 'escala_funcionario' && m !== 'GET' ? 'recusa' : null); r = await editar(10, { jornada_min: J(360) }); assert.ok(r.s === 500 && /nem desfazer tudo/.test(r.j.erro), 'nem desfazer deu: diz a verdade'); falhar = null;
  /* (Codex #2112) a resposta da escala nova se perde com a linha gravada: não sobra uma repetida, e a de outra pessoa não é tocada */
  zerar(); db.escalas.push({ id: 12, nome: 'Nova', jornada_min: J(60), tolerancia_min: 10, turnos: null });   /* uma igual, de antes e sem ninguém: fica */
  { const a = foto(); falhar = (m, t) => (m === 'POST' && t === 'escalas' ? 'perde' : null); r = await editar(10, { jornada_min: J(360) }); assert.deepStrictEqual([r.s, foto()], [500, a]); assert.ok(/Nada mudou/.test(r.j.erro)); r = await chamar('POST', '/ponto/admin/escalas', { nome: 'Nova', jornada_min: J(60) }); assert.deepStrictEqual([r.s, foto()], [500, a], 'no cadastro também');
    falhar = (m, t) => (m === 'POST' && t === 'escalas' ? 'perde' : m === 'DELETE' ? 'recusa' : null); r = await editar(10, { jornada_min: J(360) }); assert.ok(r.s === 500 && /pode ter sobrado/.test(r.j.erro)); falhar = null; }
  zerar(); r = await chamar('POST', '/ponto/admin/escalas', { nome: 'Nova', jornada_min: J(60) }); assert.deepStrictEqual([r.s, r.j.nome, r.j.tolerancia_min, r.j.turnos, db.escalas.length], [200, 'Nova', 10, null, 3]); assert.strictEqual((await chamar('POST', '/ponto/admin/escalas', { nome: 'x' })).s, 400);
  /* a aba velha do painel ainda oferece a guardada pra atribuir */
  zerar(); await editar(10, { jornada_min: J(360) }); { const a = foto(), atr = (e) => chamar('POST', '/ponto/admin/atribuicoes', { funcionario_ids: [3], escala_id: e, vigencia_inicio: HOJE }); r = await atr(10); assert.deepStrictEqual([r.s, foto() === a], [409, true]); r = await atr(11); assert.deepStrictEqual([r.s, r.j.total, await previsto(3, anda(NOVA, 7))], [200, 1, 240]); assert.strictEqual((await chamar('POST', '/ponto/admin/atribuicoes', { funcionario_ids: [], escala_id: 11, vigencia_inicio: HOJE })).s, 400); }
  /* pedir que a versão de hoje valha desde o mês passado: diz que ela só começou hoje, em vez de salvar valendo de outro dia */
  zerar(); { const n = (await editar(10, { jornada_min: J(360) })).j.id, a = foto(); r = await editar(n, { jornada_min: J(300), vale_desde: VELHA }); assert.deepStrictEqual([r.s, foto() === a], [400, true]); assert.ok(r.j.erro.includes(HOJE.split('-').reverse().join('/')));
    assert.strictEqual((await editar(n, { jornada_min: J(300), vale_desde: HOJE })).s, 200); await chamar('POST', '/ponto/admin/atribuicoes', { funcionario_ids: [1], escala_id: n, vigencia_inicio: VELHA }); assert.strictEqual(await previsto(1, VELHA), 300, 'o caminho que a mensagem ensina funciona'); }
  /* parte entrou antes do dia escolhido e parte depois: a tela diz */
  zerar(); db.escala_funcionario.push({ id: 53, funcionario_id: 3, escala_id: 10, vigencia_inicio: anda(HOJE, -2) }); r = await editar(10, { jornada_min: J(420), vale_desde: segunda(3) }); assert.ok(r.s === 200 && /desde o dia em que entrou/.test(r.j.aviso)); r = (zerar(), await editar(10, { jornada_min: J(420) })); assert.strictEqual(r.j.aviso, undefined);
  /* sem conseguir anotar a antiga: a mudança vale, e a tela diz que a antiga continua na lista */
  zerar(); fs.mkdirSync(path.join(TMP, '_escalas-guardadas.json')); { const c = console.error; console.error = () => {}; try { r = await editar(10, { jornada_min: J(360) }); assert.ok(r.s === 200 && /continua aparecendo/.test(r.j.aviso)); assert.strictEqual((await chamar('GET', '/ponto/admin/escalas')).j.length, 3); } finally { console.error = c; } } assert.strictEqual(await previsto(1, VELHA), 480);
  /* o clique duplo não cria duas versões */
  zerar(); { const [a, b] = await Promise.all([editar(10, { jornada_min: J(360) }), editar(10, { jornada_min: J(360) })]); assert.deepStrictEqual([a.s, b.s, db.escalas.length], [200, 409, 3]); }

  /* ═══ excluir ═══ */
  zerar(); { const a = foto(); r = await chamar('DELETE', '/ponto/admin/escalas/10'); assert.deepStrictEqual([r.s, foto() === a], [409, true]); assert.ok(/Ana Teste/.test(r.j.erro) && !/Beto/.test(r.j.erro), r.j.erro); }
  db.escala_funcionario.push({ id: 60, funcionario_id: 1, escala_id: 11, vigencia_inicio: anda(HOJE, -1) }); r = await chamar('DELETE', '/ponto/admin/escalas/10'); assert.deepStrictEqual([r.s, r.j.guardada, await previsto(1, VELHA), db.escalas.length], [200, true, 480, 2], 'excluir apagou os meses passados'); assert.ok((await chamar('GET', '/ponto/admin/escalas')).j.find((e) => e.id === 10).guardada);
  zerar(); db.escalas.push({ id: 12, nome: 'Só depois', jornada_min: J(60), tolerancia_min: 0, turnos: null }); db.escala_funcionario.push({ id: 61, funcionario_id: 3, escala_id: 12, vigencia_inicio: anda(HOJE, 9) }); r = await chamar('DELETE', '/ponto/admin/escalas/12'); assert.deepStrictEqual([r.s, r.j.guardada, db.escalas.some((e) => e.id === 12), db.escala_funcionario.some((a) => a.id === 61)], [200, undefined, false, false], 'a que nunca valeu some de verdade');
  zerar(); db.escala_funcionario = db.escala_funcionario.filter((a) => a.id !== 50).concat({ id: 62, funcionario_id: 3, escala_id: 10, vigencia_inicio: anda(HOJE, 9) }); r = await chamar('DELETE', '/ponto/admin/escalas/10'); assert.ok(r.s === 409 && /Caio/.test(r.j.erro), 'já valeu, e tem gente marcada pra começar nela');

  /* ═══ tirar a atribuição que já valeu ═══ */
  zerar(); r = await chamar('DELETE', '/ponto/admin/atribuicoes/50'); assert.deepStrictEqual([r.s, r.j.passado, db.escala_funcionario.length], [409, true, 3]); r = await chamar('DELETE', '/ponto/admin/atribuicoes/50?passado=1'); assert.deepStrictEqual([r.s, db.escala_funcionario.length], [200, 2]);
  db.escala_funcionario.push({ id: 63, funcionario_id: 3, escala_id: 10, vigencia_inicio: HOJE }); assert.strictEqual((await chamar('DELETE', '/ponto/admin/atribuicoes/63')).s, 200, 'a de hoje em diante sai direto');
  fim = true; console.log('ok — ponto: editar a escala vale do dia escolhido em diante e os meses passados ficam iguais; corrigir o passado só dizendo; excluir guarda; o banco que falha no meio não deixa nada pela metade'); process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && (e.stack || e)) + '\n'); process.exit(1); });
