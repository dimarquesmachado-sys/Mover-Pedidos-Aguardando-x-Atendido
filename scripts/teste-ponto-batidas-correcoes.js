'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 15/12/2026 — O PONTO SEM BATIDA TROCADA NEM CORREÇÃO PERDIDA (parecer do Codex de 13/12, A181–A188 — o P1 da fila).

   A181: o toque repetido (a resposta da entrada se perdeu) virava a SAÍDA PRO ALMOÇO.
   A182: o servidor repetia o POST que o banco já tinha gravado (resposta perdida) — batida, pedido, aprovação em dobro.
   A183: sinalizar a batida a escondia ANTES de criar o pedido; o pedido falhando, ela sumia sem nada pro gestor decidir.
   A184: a decisão saía da lista antes do efeito; o efeito falhando, ficava "aprovado" sem o ponto; e a mesma decisão valia 2×.
   A185: jornada com uma batida do almoço faltando aparecia COMPLETA e o que faltava virava déficit.
   A186: trocar o abono do dia apagava o anterior ANTES de validar o novo.
   A187: com dois lançamentos no mesmo dia, valia o último que o banco devolvia — o feriado trabalhado aparecia ou sumia.
   A188: a edição do dia mudava a batida ANTES de registrar o horário original; falhando no meio, o original se perdia.

   O QUE SE PROVA: o ponto/index.js INTEIRO (as rotas de produção) com um Supabase de mentira que grava, filtra e falha
   quando o teste manda; e a apuração (ponto/ponto-escala-5x2.apurarDia) no dia incompleto. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-p1-'));
process.env.PONTO_DATA_DIR = TMP;
process.env.PONTO_ADMIN_TOKEN = 'admin-p1';
process.env.PONTO_SESSION_SECRET = 'segredo-p1';
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';
process.env.PONTO_FOTO_PROB_ENTRADA = '0'; process.env.PONTO_FOTO_PROB_OUTROS = '0';
process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

/* ── o Supabase de mentira ── */
const db = {};
let ids = 1;
function zerar() {
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, {
    funcionarios: [{ id: 1, nome: 'Fulano Teste', matricula: '1', email: 'f@x', ativo: true, senha_definida: true, senha_hash: '' }],
    config: [{ id: 1, latitude: -23.6, longitude: -46.7, raio_metros: 300, almoco_minimo: 60, tolerancia_min: 0, jornada_min: { 0: 0, 1: 480, 2: 480, 3: 480, 4: 480, 5: 480, 6: 0 }, ips_galpao: '' }],
    batidas: [], lancamentos: [], aprovacoes: [], solicitacoes_batida: [], correcoes_ponto: [], escalas: [], escala_funcionario: [], fotos_batida: [],
  });
}
let falhar = null;          /* (metodo, tabela, corpo, filtros) → 'rede' (grava e perde a resposta) | 'erro' (HTTP 500 sem gravar) | 'recusa' (400) | null */
const chamadas = [];
function casa(r, k, v) {
  const mm = /^(eq|neq|is|gte|lte|in)\.(.*)$/.exec(v); if (!mm) return true;
  const x = r[k];
  if (mm[1] === 'eq') return String(x) === decodeURIComponent(mm[2]);
  if (mm[1] === 'neq') return String(x) !== decodeURIComponent(mm[2]);
  if (mm[1] === 'is') return mm[2] === 'false' ? !x : mm[2] === 'true' ? !!x : x == null;
  if (mm[1] === 'gte') return String(x) >= mm[2];
  if (mm[1] === 'lte') return String(x) <= mm[2];
  if (mm[1] === 'in') return mm[2].replace(/[()]/g, '').split(',').includes(String(x));
  return true;
}
const filtrar = (rows, qs) => rows.filter((r) => qs.every(([k, v]) => ['select', 'order', 'limit', 'on_conflict'].includes(k) || casa(r, k, v)));
const resp = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => (body == null ? '' : JSON.stringify(body)) });
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const o = opts || {}; const metodo = o.method || 'GET';
  const u = new URL(url); const tab = u.pathname.split('/').pop(); const qs = [...u.searchParams.entries()];
  const corpo = o.body ? JSON.parse(o.body) : null;
  chamadas.push({ metodo, tab, qs: u.search });
  let f = falhar ? falhar(metodo, tab, corpo, u.search) : null;
  if (f && typeof f.then === 'function') f = await f;   /* o teste pode segurar a resposta até outra coisa acontecer */
  if (f === 'erro') return resp(500, { message: 'falhou' });
  if (f === 'recusa') return resp(400, { message: 'recusado' });
  const t = db[tab] || (db[tab] = []);
  let saida;
  if (metodo === 'GET') {
    let rows = filtrar(t, qs);
    const ord = u.searchParams.get('order');
    if (ord && /momento\.desc/.test(ord)) rows = rows.slice().sort((a, b) => String(b.momento).localeCompare(String(a.momento)));
    else if (ord && /momento\.asc/.test(ord)) rows = rows.slice().sort((a, b) => String(a.momento).localeCompare(String(b.momento)));
    const lim = Number(u.searchParams.get('limit')); if (lim) rows = rows.slice(0, lim);
    saida = resp(200, rows.map((r) => Object.assign({}, r)));
  } else if (metodo === 'POST') {
    const novos = [];
    const onc = u.searchParams.get('on_conflict');
    for (const r of [].concat(corpo)) {
      if (onc && t.some((x) => onc.split(',').every((k) => String(x[k]) === String(r[k])))) continue;   /* ignore-duplicates */
      const n = Object.assign({ id: ids++, correcao_pendente: false }, r); if (tab !== 'batidas') delete n.correcao_pendente;
      t.push(n); novos.push(Object.assign({}, n));
    }
    saida = resp(201, /return=representation/.test((o.headers || {}).Prefer || '') ? novos : null);
  } else if (metodo === 'PATCH') {
    const alvo = filtrar(t, qs); for (const r of alvo) Object.assign(r, corpo);
    saida = resp(200, alvo.map((r) => Object.assign({}, r)));
  } else if (metodo === 'DELETE') {
    const alvo = new Set(filtrar(t, qs)); db[tab] = t.filter((r) => !alvo.has(r));
    saida = resp(204, null);
  }
  if (f === 'rede') { const e = new Error('socket hang up'); e.code = 'ECONNRESET'; throw e; }   /* gravou e a resposta se perdeu */
  return saida;
} };

const ponto = require('../ponto/index.js');
const E = require('../ponto/ponto-escala-5x2');
const handle = ponto.routes(async (req) => req._body || {});
const chamar = async (method, p, body, adm) => {
  const u = new URL('http://x' + p);
  const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b || ''); } };
  await handle({ method, url: p, _body: body, headers: adm ? { 'x-admin-token': process.env.PONTO_ADMIN_TOKEN } : {}, socket: {} }, res, u);
  let j = null; try { j = JSON.parse(res._b); } catch (e) { j = res._b; } return { s: res._s, j };
};
const pl = `1.${Date.now() + 3600e3}.${crypto.createHash('sha256').update('').digest('hex').slice(0, 12)}`;
const TOKEN = Buffer.from(pl).toString('base64') + '.' + crypto.createHmac('sha256', process.env.PONTO_SESSION_SECRET).update(pl).digest('hex');
const LOC = { latitude: -23.6, longitude: -46.7 };
const hojeSP = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const momento = (d, h) => new Date(`${d}T${h}:00-03:00`).toISOString();
const bat = (d, tipo, h, extra) => { const b = Object.assign({ id: ids++, funcionario_id: 1, data: d, tipo, momento: momento(d, h), correcao_pendente: false }, extra || {}); db.batidas.push(b); return b; };
const tipos = (d) => db.batidas.filter((b) => b.data === d && !b.correcao_pendente).map((b) => b.tipo);

(async () => {
  /* ═══ A181 — o toque repetido não adianta a jornada ═══ */
  {
    zerar();
    const r1 = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN, tipo_esperado: 'entrada' }, LOC));
    assert.ok(r1.s === 200 && r1.j.tipo === 'entrada', 'a entrada foi batida: ' + JSON.stringify(r1.j));
    const r2 = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN, tipo_esperado: 'entrada' }, LOC));
    assert.ok(r2.s === 200 && r2.j.repetida === true && r2.j.tipo === 'entrada', 'A181: repetir o toque da entrada devolve a entrada de antes: ' + JSON.stringify(r2.j));
    assert.deepStrictEqual(tipos(hojeSP()), ['entrada'], 'A181: o toque repetido não gravou a saída pro almoço');
    const r3 = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN, tipo_esperado: 'retorno_almoco' }, LOC));
    assert.ok(r3.s === 409 && r3.j.desatualizada && r3.j.proximo === 'saida_almoco', 'A181: a tela velha (pulando um ponto) é recusada e diz o próximo: ' + JSON.stringify(r3.j));
    assert.deepStrictEqual(tipos(hojeSP()), ['entrada']);
    const r4 = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN }, LOC));
    assert.ok(r4.s === 200 && r4.j.tipo === 'saida_almoco', 'o celular de antes (sem o campo) segue como sempre');
  }

  /* ═══ A182 — o POST que o banco gravou não é repetido pelo servidor ═══ */
  {
    zerar(); chamadas.length = 0;
    let primeira = true;
    falhar = (m, tab) => (m === 'POST' && tab === 'batidas' && primeira ? (primeira = false, 'rede') : null);
    const r = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN, tipo_esperado: 'entrada' }, LOC));
    falhar = null;
    assert.strictEqual(chamadas.filter((c) => c.metodo === 'POST' && c.tab === 'batidas').length, 1, 'A182: o servidor repetiu o POST da batida');
    assert.ok(r.s === 500 && db.batidas.length === 1, 'a resposta perdida vira erro (o banco gravou uma vez)');
    const rr = await chamar('POST', '/ponto/bater-ponto', Object.assign({ token: TOKEN, tipo_esperado: 'entrada' }, LOC));
    assert.ok(rr.s === 200 && rr.j.repetida && db.batidas.length === 1, 'A181+A182: o celular repete o toque e recebe a entrada que já estava lá — uma batida só');
    /* leitura e upsert (idempotentes) seguem repetindo */
    let n = 0; falhar = (m, tab) => (m === 'GET' && tab === 'config' && n++ === 0 ? 'erro' : null);
    const rl = await chamar('POST', '/ponto/minhas-batidas', { token: TOKEN }); falhar = null;
    assert.strictEqual(rl.s, 200, 'a leitura com 500 passageiro segue repetindo');
    let nu = 0; falhar = (m, tab) => (m === 'POST' && tab === 'lancamentos' && nu++ === 0 ? 'erro' : null);
    const lu = await chamar('POST', '/ponto/admin/lancamentos', { funcionario_id: 1, inicio: '2026-12-08', tipo: 'folga' }, true); falhar = null;
    assert.ok(lu.s === 200 && db.lancamentos.length === 1, 'o upsert (ignora o que já existe) segue repetindo');
  }

  /* ═══ A183 — sinalizar cria o pedido antes de esconder; a falha não some com a batida ═══ */
  {
    zerar();
    const d = '2026-12-08'; const b = bat(d, 'entrada', '08:00');
    falhar = (m, tab) => (m === 'POST' && tab === 'solicitacoes_batida' ? 'recusa' : null);
    const r = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: d, tipo: 'entrada', justificativa: 'bati errado' });
    falhar = null;
    assert.ok(r.s === 500 && !db.batidas[0].correcao_pendente, 'A183: o pedido falhou — a batida continua aparecendo: ' + JSON.stringify(db.batidas));
    falhar = (m, tab) => (m === 'PATCH' && tab === 'batidas' ? 'recusa' : null);
    const r2 = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: d, tipo: 'entrada', justificativa: 'bati errado' });
    falhar = null;
    assert.ok(r2.s === 500 && !db.batidas[0].correcao_pendente && db.solicitacoes_batida.length === 0, 'A183: esconder falhou — o pedido é desfeito (nada pela metade)');
    const r3 = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: d, tipo: 'entrada', justificativa: 'bati errado' });
    assert.ok(r3.s === 200 && db.batidas[0].correcao_pendente && db.solicitacoes_batida.length === 1 && db.solicitacoes_batida[0].batida_id === b.id, 'deu certo: escondida COM pedido');
    /* o estrago de antes: escondida SEM pedido volta a aparecer (na lista do gestor e ao sinalizar de novo) */
    const orfa = bat('2026-12-09', 'saida', '17:00', { correcao_pendente: true });
    await chamar('GET', '/ponto/admin/solicitacoes', null, true);
    assert.ok(!orfa.correcao_pendente && db.batidas[0].correcao_pendente, 'A183: a batida escondida sem pedido volta; a que tem pedido segue escondida');
    const orfa2 = bat('2026-12-10', 'entrada', '08:00', { correcao_pendente: true });
    const r4 = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: '2026-12-10', tipo: 'entrada', justificativa: 'outra vez' });
    assert.ok(r4.s === 200 && orfa2.correcao_pendente && db.solicitacoes_batida.some((s) => s.batida_id === orfa2.id), 'A183: a escondida órfã pode ser sinalizada de novo (e agora com pedido)');
    const r5 = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: '2026-12-10', tipo: 'entrada', justificativa: 'outra vez' });
    assert.ok(r5.s === 400 && db.solicitacoes_batida.filter((s) => s.batida_id === orfa2.id).length === 1, 'sinalizar duas vezes não cria dois pedidos');
    /* esconder falhou E desfazer o pedido falhou: fica o pedido com a batida à vista; sinalizar de novo usa o MESMO pedido */
    const b6 = bat('2026-12-11', 'entrada', '08:00');
    falhar = (m, tab) => ((m === 'PATCH' && tab === 'batidas') || (m === 'DELETE' && tab === 'solicitacoes_batida') ? 'recusa' : null);
    await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: '2026-12-11', tipo: 'entrada', justificativa: 'de novo' });
    falhar = null;
    assert.ok(!b6.correcao_pendente && db.solicitacoes_batida.filter((s) => s.batida_id === b6.id).length === 1, 'o pedido ficou, a batida à vista');
    const r7 = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: '2026-12-11', tipo: 'entrada', justificativa: 'de novo' });
    assert.ok(r7.s === 200 && b6.correcao_pendente && db.solicitacoes_batida.filter((s) => s.batida_id === b6.id).length === 1, 'sinalizar de novo usa o mesmo pedido (não cria outro)');
  }

  /* ═══ A184 — a decisão só vale com o efeito, e uma vez ═══ */
  {
    zerar();
    db.solicitacoes_batida.push({ id: 501, funcionario_id: 1, data: '2026-12-08', tipo: 'entrada', momento: momento('2026-12-08', '08:00'), status: 'pendente', acao: 'adicionar' });
    falhar = (m, tab) => (m === 'POST' && tab === 'batidas' ? 'recusa' : null);
    const r = await chamar('POST', '/ponto/admin/solicitacoes/501', { status: 'aprovado' }, true);
    falhar = null;
    assert.ok(r.s === 500 && db.solicitacoes_batida[0].status === 'pendente' && !db.batidas.length, 'A184: o efeito falhou — o pedido volta pra lista (não fica "aprovado" sem o ponto)');
    const ok1 = await chamar('POST', '/ponto/admin/solicitacoes/501', { status: 'aprovado' }, true);
    assert.ok(ok1.s === 200 && db.batidas.length === 1 && db.solicitacoes_batida[0].status === 'aprovado', 'aprovado com o ponto');
    const ok2 = await chamar('POST', '/ponto/admin/solicitacoes/501', { status: 'rejeitado' }, true);
    assert.ok(ok2.s === 409 && db.solicitacoes_batida[0].status === 'aprovado', 'A184: a 2ª decisão do mesmo pedido é recusada');
    /* o almoço: rejeitar e depois aprovar o mesmo dá um resultado só; o efeito que falha devolve */
    const d = '2026-12-09'; bat(d, 'saida_almoco', '12:00'); const ra = bat(d, 'retorno_almoco', '12:20');
    db.aprovacoes.push({ id: 601, funcionario_id: 1, data: d, minutos_almoco: 20, status: 'pendente' });
    falhar = (m, tab, c, q) => (m === 'PATCH' && tab === 'batidas' ? 'recusa' : null);
    const a1 = await chamar('POST', '/ponto/admin/aprovacoes/601', { status: 'rejeitado' }, true);
    falhar = null;
    assert.ok(a1.s === 500 && db.aprovacoes[0].status === 'pendente' && ra.momento === momento(d, '12:20'), 'A184: o retorno não foi empurrado — a aprovação volta pra pendente');
    const a2 = await chamar('POST', '/ponto/admin/aprovacoes/601', { status: 'rejeitado' }, true);
    assert.ok(a2.s === 200 && db.aprovacoes[0].status === 'rejeitado' && ra.momento === momento(d, '13:00'), 'rejeitado: o retorno vai pro mínimo (1 h)');
    const a3 = await chamar('POST', '/ponto/admin/aprovacoes/601', { status: 'aprovado' }, true);
    assert.ok(a3.s === 409 && db.aprovacoes[0].status === 'rejeitado', 'A184: aprovar depois de rejeitar não vale');
    /* Codex #1351: o banco grava a decisão e a resposta se perde (o PATCH repete e volta vazio) — a decisão é NOSSA e o efeito
       acontece (na solicitação e no almoço) */
    db.solicitacoes_batida.push({ id: 502, funcionario_id: 1, data: '2026-12-10', tipo: 'saida', momento: momento('2026-12-10', '17:00'), status: 'pendente', acao: 'adicionar' });
    let um = true; falhar = (m, tab) => (m === 'PATCH' && tab === 'solicitacoes_batida' && um ? (um = false, 'rede') : null);
    const rl = await chamar('POST', '/ponto/admin/solicitacoes/502', { status: 'aprovado' }, true); falhar = null;
    assert.ok(rl.s === 200 && db.batidas.some((x) => x.data === '2026-12-10' && x.tipo === 'saida'), 'Codex #1351: resposta perdida na decisão — o ponto foi lançado: ' + JSON.stringify(rl));
    const d2 = '2026-12-11'; bat(d2, 'saida_almoco', '12:00'); const ra2 = bat(d2, 'retorno_almoco', '12:10');
    db.aprovacoes.push({ id: 602, funcionario_id: 1, data: d2, minutos_almoco: 10, status: 'pendente' });
    let um2 = true; falhar = (m, tab) => (m === 'PATCH' && tab === 'aprovacoes' && um2 ? (um2 = false, 'rede') : null);
    const al = await chamar('POST', '/ponto/admin/aprovacoes/602', { status: 'rejeitado' }, true); falhar = null;
    assert.ok(al.s === 200 && ra2.momento === momento(d2, '13:00'), 'Codex #1351: resposta perdida no almoço — o retorno foi empurrado');
    /* e a decisão de OUTRO (mesmo status, outra marca) segue sendo 409 */
    db.solicitacoes_batida.push({ id: 503, funcionario_id: 1, data: '2026-12-12', tipo: 'saida', momento: momento('2026-12-12', '17:00'), status: 'aprovado', decidido_em: '2026-12-12T20:00:00.000Z', acao: 'adicionar' });
    assert.strictEqual((await chamar('POST', '/ponto/admin/solicitacoes/503', { status: 'aprovado' }, true)).s, 409, 'decidida antes por outro: 409');
    /* Codex #1351: rejeitar a REMOÇÃO enquanto outro painel reconcilia (e desesconde a mesma batida): a batida fica — não é
       tomada por "bateu de novo" e apagada */
    const bx = bat('2026-12-13', 'entrada', '08:00', { correcao_pendente: true });
    db.solicitacoes_batida.push({ id: 504, funcionario_id: 1, data: '2026-12-13', tipo: 'entrada', momento: bx.momento, status: 'pendente', acao: 'remover', batida_id: bx.id });
    falhar = (m, tab, c, q) => { if (m === 'GET' && tab === 'batidas' && /tipo=eq\.entrada/.test(q)) bx.correcao_pendente = false; return null; };   /* o outro painel desescondeu */
    const rj = await chamar('POST', '/ponto/admin/solicitacoes/504', { status: 'rejeitado' }, true); falhar = null;
    assert.ok(rj.s === 200 && db.batidas.includes(bx) && !bx.correcao_pendente, 'Codex #1351: a remoção rejeitada apagou a batida original');
    /* e a reconciliação não desesconde a batida de uma decisão EM CURSO: a aprovação da remoção falha no efeito e volta pra
       pendente — com outro painel reconciliando no meio, a batida tem que seguir escondida (o pedido voltou a valer) */
    const by = bat('2026-12-14', 'entrada', '08:00', { correcao_pendente: true });
    db.solicitacoes_batida.push({ id: 505, funcionario_id: 1, data: '2026-12-14', tipo: 'entrada', momento: by.momento, status: 'pendente', acao: 'remover', batida_id: by.id });
    let outroPainel = null;
    falhar = (m, tab) => { if (m === 'DELETE' && tab === 'batidas' && !outroPainel) { outroPainel = chamar('GET', '/ponto/admin/solicitacoes', null, true); return outroPainel.then(() => 'recusa'); } return null; };   /* o outro painel reconcilia ENQUANTO o efeito roda */
    const ap5 = await chamar('POST', '/ponto/admin/solicitacoes/505', { status: 'aprovado' }, true);
    await outroPainel; falhar = null;
    const s505 = db.solicitacoes_batida.find((x) => x.id === 505);
    assert.ok(ap5.s === 500 && s505.status === 'pendente' && by.correcao_pendente === true, 'Codex #1351: a reconciliação desescondeu a batida de uma decisão em curso: ' + JSON.stringify({ st: s505.status, esc: by.correcao_pendente }));
    /* Codex #1351 (acerto): a decisão GRAVA com a resposta atrasada — a reconciliação no meio (antes de o efeito rodar) não
       desesconde a batida; o efeito falha e o pedido volta pra pendente com a batida ainda escondida */
    const bw = bat('2026-12-18', 'entrada', '08:00', { correcao_pendente: true });
    db.solicitacoes_batida.push({ id: 508, funcionario_id: 1, data: '2026-12-18', tipo: 'entrada', momento: bw.momento, status: 'pendente', acao: 'remover', batida_id: bw.id });
    let painel2 = null;
    falhar = (m, tab) => {
      if (m === 'PATCH' && tab === 'solicitacoes_batida' && !painel2) { painel2 = chamar('GET', '/ponto/admin/solicitacoes', null, true); return 'rede'; }   /* gravou; a resposta atrasa (repete em 400 ms) */
      if (m === 'DELETE' && tab === 'batidas') return 'recusa';
      return null;
    };
    const ap8 = await chamar('POST', '/ponto/admin/solicitacoes/508', { status: 'aprovado' }, true);
    await painel2; falhar = null;
    const s508 = db.solicitacoes_batida.find((x) => x.id === 508);
    assert.ok(ap8.s === 500 && s508.status === 'pendente' && bw.correcao_pendente === true, 'Codex #1351: a reconciliação na janela da decisão desescondeu a batida: ' + JSON.stringify({ s: ap8.s, st: s508.status, esc: bw.correcao_pendente }));

    /* Codex #1351 (3ª rodada): o EFEITO grava e a resposta se perde — a decisão NÃO volta pra pendente (senão uma rejeição
       depois deixaria o ponto que a aprovação já lançou) */
    db.solicitacoes_batida.push({ id: 506, funcionario_id: 1, data: '2026-12-15', tipo: 'entrada', momento: momento('2026-12-15', '08:00'), status: 'pendente', acao: 'adicionar' });
    falhar = (m, tab) => (m === 'POST' && tab === 'batidas' ? 'rede' : null);
    const e1 = await chamar('POST', '/ponto/admin/solicitacoes/506', { status: 'aprovado' }, true); falhar = null;
    const s506 = db.solicitacoes_batida.find((x) => x.id === 506);
    assert.ok(e1.s === 200 && s506.status === 'aprovado' && db.batidas.filter((x) => x.data === '2026-12-15').length === 1, 'Codex #1351: o ponto entrou com a resposta perdida — a aprovação fica: ' + JSON.stringify({ s: e1.s, st: s506.status }));
    assert.strictEqual((await chamar('POST', '/ponto/admin/solicitacoes/506', { status: 'rejeitado' }, true)).s, 409, 'e a rejeição depois é recusada');
    const bz = bat('2026-12-16', 'entrada', '08:00', { correcao_pendente: true });
    db.solicitacoes_batida.push({ id: 507, funcionario_id: 1, data: '2026-12-16', tipo: 'entrada', momento: bz.momento, status: 'pendente', acao: 'remover', batida_id: bz.id });
    falhar = (m, tab) => (m === 'DELETE' && tab === 'batidas' ? 'rede' : null);
    const e2 = await chamar('POST', '/ponto/admin/solicitacoes/507', { status: 'aprovado' }, true); falhar = null;
    assert.ok(e2.s === 200 && db.solicitacoes_batida.find((x) => x.id === 507).status === 'aprovado' && !db.batidas.includes(bz), 'Codex #1351: a remoção entrou com a resposta perdida — a aprovação fica');
    const d3 = '2026-12-17'; bat(d3, 'saida_almoco', '12:00'); const ra3 = bat(d3, 'retorno_almoco', '12:15');
    db.aprovacoes.push({ id: 603, funcionario_id: 1, data: d3, minutos_almoco: 15, status: 'pendente' });
    falhar = (m, tab) => (m === 'PATCH' && tab === 'batidas' ? 'rede' : null);   /* toda tentativa grava e perde a resposta */
    const e3 = await chamar('POST', '/ponto/admin/aprovacoes/603', { status: 'rejeitado' }, true); falhar = null;
    assert.ok(e3.s === 200 && db.aprovacoes.find((x) => x.id === 603).status === 'rejeitado' && ra3.momento === momento(d3, '13:00'), 'Codex #1351: o retorno foi empurrado com a resposta perdida — a rejeição fica: ' + JSON.stringify(e3));
  }

  /* ═══ Codex #1351 (3ª rodada) — sinalizar × decidir o pedido da mesma batida: um de cada vez ═══ */
  {
    zerar();
    const d = '2026-12-11'; const b = bat(d, 'entrada', '08:00');
    let decisao = null;
    falhar = (m, tab, c) => {
      if (m === 'PATCH' && tab === 'batidas' && c && c.correcao_pendente === true && !decisao) {
        const sol = db.solicitacoes_batida.find((x) => x.batida_id === b.id);
        decisao = chamar('POST', '/ponto/admin/solicitacoes/' + sol.id, { status: 'rejeitado' }, true);   /* o admin rejeita no meio */
        return new Promise((r) => setTimeout(() => r(null), 30));
      }
      return null;
    };
    const rs = await chamar('POST', '/ponto/sinalizar-batida', { token: TOKEN, data: d, tipo: 'entrada', justificativa: 'errei' });
    const rd = await decisao; falhar = null;
    const sol = db.solicitacoes_batida.find((x) => x.batida_id === b.id);
    assert.ok(rs.s === 200 && rd.s === 200 && sol.status === 'rejeitado' && b.correcao_pendente === false, 'Codex #1351: a rejeição no meio do sinalizar deixou a batida escondida sem pedido: ' + JSON.stringify({ rs: rs.s, rd: rd.s, st: sol.status, esc: b.correcao_pendente }));
  }

  /* ═══ A185 — jornada parcial é pendência, não déficit ═══ */
  {
    zerar();
    const d = '2026-12-07';
    bat(d, 'entrada', '08:00'); bat(d, 'saida_almoco', '12:00'); bat(d, 'saida', '17:00');
    const d2 = '2026-12-08'; bat(d2, 'entrada', '08:00'); bat(d2, 'saida', '17:00');   /* sem almoço nenhum: jornada sem intervalo */
    const d3 = '2026-12-09'; bat(d3, 'entrada', '08:00'); bat(d3, 'saida_almoco', '07:00'); bat(d3, 'retorno_almoco', '13:00'); bat(d3, 'saida', '17:00');   /* fora de ordem */
    const h = (await chamar('POST', '/ponto/meu-historico', { token: TOKEN, ano: 2026, mes: 12 })).j;
    const dd = (x) => h.detalhe.find((y) => y.data === x);
    assert.deepStrictEqual([dd(d).completo, dd(d).pendente, dd(d).saldo_efetivo], [false, true, 0], 'A185: almoço pela metade = pendência (não completo, sem saldo): ' + JSON.stringify(dd(d)));
    assert.deepStrictEqual([dd(d2).completo, dd(d2).trabalhado], [true, 540], 'a jornada sem as duas batidas do almoço segue valendo (sem intervalo)');
    assert.deepStrictEqual([dd(d3).completo, dd(d3).pendente], [false, true], 'A185: batidas fora de ordem = pendência');
    assert.ok(h.dias_pendentes === 2 && h.deficit === 0 && h.trabalhado === 540, 'A185: os pendentes ficam fora dos totais (déficit 0; trabalhado só o dia fechado): ' + JSON.stringify({ p: h.dias_pendentes, d: h.deficit, t: h.trabalhado }));
    const ad = (await chamar('GET', '/ponto/admin/dias?funcionario_id=1&inicio=' + d + '&fim=' + d, null, true)).j.dias[0];
    assert.ok(ad.pendente === true && ad.saldo === 0, 'A185: o tratamento do gestor mostra a pendência, sem saldo');
    /* a escala 5x2: o dia incompleto é pendência na apuração dela também */
    const prog = { tipo: 'trabalho', esperado_min: 504, rotulo: 'Trabalho', intervalo_min: 96 };
    const r5 = E.apurarDia(prog, { trab: 240, almoco: 0, completo: false, temBatida: true }, null, '2026-12-17', '2026-12-20', 0);
    assert.deepStrictEqual([r5.pendente, r5.saldo, r5.saldo_efetivo, r5.falta], [true, 0, 0, false], 'A185: escala 5x2 — incompleto = pendência');
    const r6 = E.apurarDia(prog, { trab: 504, almoco: 96, completo: true, temBatida: true }, null, '2026-12-17', '2026-12-20', 0);
    assert.ok(!r6.pendente && r6.saldo === 0, 'o dia completo segue apurado');
    /* e pelo histórico de quem está na escala 5x2 (o Lucas): o dia pela metade fica fora dos totais */
    zerar(); db.funcionarios[0].nome = 'Lucas Teste';
    bat('2026-12-17', 'entrada', '08:00'); bat('2026-12-17', 'saida_almoco', '12:00'); bat('2026-12-17', 'saida', '17:00');
    const h5 = (await chamar('POST', '/ponto/meu-historico', { token: TOKEN, ano: 2026, mes: 12 })).j;
    const d17 = h5.detalhe.find((y) => y.data === '2026-12-17');
    assert.ok(d17.prog && d17.pendente === true && h5.dias_pendentes >= 1 && h5.trabalhado === 0, 'A185: 5x2 — o dia pela metade é pendência e fica fora dos totais: ' + JSON.stringify({ p: d17.pendente, t: h5.trabalhado, n: h5.dias_pendentes }));
    db.funcionarios[0].nome = 'Fulano Teste';
  }

  /* ═══ A186 — trocar o abono não apaga o anterior antes de validar e gravar o novo ═══ */
  {
    zerar();
    db.lancamentos.push({ id: 701, funcionario_id: 1, data: '2026-12-08', tipo: 'folga' });
    const r = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-08', tipo: 'invalido' }, true);
    assert.ok(r.s === 400 && db.lancamentos.length === 1 && db.lancamentos[0].tipo === 'folga', 'A186: tipo inválido não apaga o abono de antes');
    falhar = (m, tab) => (m === 'POST' && tab === 'lancamentos' ? 'recusa' : null);
    const r2 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-08', tipo: 'atestado' }, true);
    falhar = null;
    assert.ok(r2.s === 500 && db.lancamentos.length === 1 && db.lancamentos[0].tipo === 'folga', 'A186: a gravação do novo falhou — o antigo fica');
    const r3 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-08', tipo: 'atestado' }, true);
    assert.ok(r3.s === 200 && db.lancamentos.length === 1 && db.lancamentos[0].tipo === 'atestado', 'a troca deu certo: só o novo');
    const r4 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-08', tipo: '' }, true);
    assert.ok(r4.s === 200 && db.lancamentos.length === 0, 'só a remoção pedida deixa o dia sem lançamento');
    /* Codex #1351: duas trocas JUNTAS do mesmo dia — uma de cada vez: o dia fica com um lançamento (o da última) */
    const [c1, c2] = await Promise.all([
      chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-09', tipo: 'folga' }, true),
      chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-09', tipo: 'atestado' }, true)]);
    assert.ok(c1.s === 200 && c2.s === 200 && db.lancamentos.filter((l) => l.data === '2026-12-09').map((l) => l.tipo).join() === 'atestado', 'Codex #1351: as duas trocas juntas deixaram o dia com: ' + JSON.stringify(db.lancamentos));
    /* Codex #1351 (acerto): o novo entrou e o antigo NÃO saiu — a troca não fica pela metade: o dia volta a ser o de antes */
    db.lancamentos.push({ id: 702, funcionario_id: 1, data: '2026-12-10', tipo: 'folga' });
    falhar = (m, tab, c, q) => (m === 'DELETE' && tab === 'lancamentos' && /tipo=neq/.test(q) ? 'recusa' : null);
    const t1 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-10', tipo: 'feriado' }, true); falhar = null;
    assert.ok(t1.s === 500 && db.lancamentos.filter((l) => l.data === '2026-12-10').map((l) => l.tipo).join() === 'folga', 'Codex #1351: a troca falhou na remoção e o dia ficou com: ' + JSON.stringify(db.lancamentos.filter((l) => l.data === '2026-12-10')));
    /* … e se a remoção ENTROU com a resposta perdida, a troca está feita (não desfaz o novo deixando o dia vazio) */
    falhar = (m, tab, c, q) => (m === 'DELETE' && tab === 'lancamentos' && /tipo=neq/.test(q) ? 'rede' : null);
    const t2 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-10', tipo: 'feriado' }, true); falhar = null;
    assert.ok(t2.s === 200 && db.lancamentos.filter((l) => l.data === '2026-12-10').map((l) => l.tipo).join() === 'feriado', 'Codex #1351: a remoção entrou com a resposta perdida — o dia tem que ficar com o novo: ' + JSON.stringify(t2));
    /* … e sem CONFIRMAR que o antigo ficou (a releitura falha), não desfaz: a remoção pode ter entrado e o dia ficaria vazio */
    db.lancamentos.push({ id: 705, funcionario_id: 1, data: '2026-12-12', tipo: 'folga' });
    falhar = (m, tab, c, q) => (tab === 'lancamentos' && ((m === 'DELETE' && /tipo=neq/.test(q)) ? 'rede' : (m === 'GET' && /select=tipo$/.test(q)) ? 'erro' : null));
    const t4 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-12', tipo: 'feriado' }, true); falhar = null;
    assert.ok(t4.s === 500 && db.lancamentos.filter((l) => l.data === '2026-12-12').map((l) => l.tipo).join() === 'feriado', 'Codex #1353: sem confirmar o antigo, o desfazer zerou o dia: ' + JSON.stringify(db.lancamentos.filter((l) => l.data === '2026-12-12')));
    /* … e o tipo que JÁ ESTAVA no dia não é apagado pelo desfazer */
    db.lancamentos.push({ id: 703, funcionario_id: 1, data: '2026-12-11', tipo: 'folga' }, { id: 704, funcionario_id: 1, data: '2026-12-11', tipo: 'feriado' });
    falhar = (m, tab, c, q) => (m === 'DELETE' && tab === 'lancamentos' && /tipo=neq/.test(q) ? 'recusa' : null);
    const t3 = await chamar('POST', '/ponto/admin/lancamento-dia', { funcionario_id: 1, data: '2026-12-11', tipo: 'feriado' }, true); falhar = null;
    assert.ok(t3.s === 500 && db.lancamentos.filter((l) => l.data === '2026-12-11').length === 2, 'o desfazer apagou o lançamento que já existia');
  }

  /* ═══ A187 — folga + feriado no mesmo dia: o feriado vale em qualquer ordem ═══ */
  for (const ordem of [['folga', 'feriado'], ['feriado', 'folga']]) {
    zerar();
    const d = '2026-12-08';
    for (const t of ordem) db.lancamentos.push({ id: ids++, funcionario_id: 1, data: d, tipo: t });
    bat(d, 'entrada', '08:00'); bat(d, 'saida', '12:00');
    const h = (await chamar('POST', '/ponto/meu-historico', { token: TOKEN, ano: 2026, mes: 12 })).j;
    const rel = (await chamar('GET', '/ponto/admin/relatorio?ano=2026&mes=12', null, true)).j.relatorio[0];
    const dia = (await chamar('GET', '/ponto/admin/dias?funcionario_id=1&inicio=' + d + '&fim=' + d, null, true)).j.dias[0];
    assert.deepStrictEqual([h.feriado_trabalhado, rel.feriado_trabalhado, dia.feriado_trabalhado], [240, 240, 240], 'A187: com ' + ordem.join(' e ') + ', o feriado trabalhado tem que valer igual no histórico, no relatório e no tratamento');
  }

  /* ═══ A188 — a edição do dia guarda o original antes de mexer ═══ */
  {
    zerar();
    const d = '2026-12-08';
    bat(d, 'entrada', '08:00'); bat(d, 'saida_almoco', '12:00'); bat(d, 'retorno_almoco', '13:00'); bat(d, 'saida', '17:00');
    const novo = { entrada: '09:00', saida_almoco: '12:30', retorno_almoco: '13:30', saida: '18:00' };
    let n = 0;
    falhar = (m, tab) => (m === 'POST' && tab === 'correcoes_ponto' && ++n === 2 ? 'recusa' : null);   /* falha no 2º horário */
    const r = await chamar('POST', '/ponto/admin/dia', { funcionario_id: 1, data: d, horarios: novo }, true);
    falhar = null;
    assert.strictEqual(r.s, 500, 'a edição falhou no meio');
    assert.strictEqual(db.batidas.find((b) => b.tipo === 'saida_almoco').momento, momento(d, '12:00'), 'A188: a batida do horário que falhou ao registrar NÃO mudou');
    const r2 = await chamar('POST', '/ponto/admin/dia', { funcionario_id: 1, data: d, horarios: novo }, true);
    assert.strictEqual(r2.s, 200, 'repetir termina a edição');
    const orig = Object.fromEntries(db.correcoes_ponto.map((c) => [c.tipo, c.hora_original]));
    assert.deepStrictEqual(orig, { entrada: '08:00', saida_almoco: '12:00', retorno_almoco: '13:00', saida: '17:00' }, 'A188: a origem dos quatro horários é a batida de verdade: ' + JSON.stringify(orig));
    assert.deepStrictEqual(db.batidas.map((b) => b.momento), ['09:00', '12:30', '13:30', '18:00'].map((h) => momento(d, h)), 'e as quatro com o horário novo');
    /* voltar ao horário batido tira o registro de alteração */
    const r3 = await chamar('POST', '/ponto/admin/dia', { funcionario_id: 1, data: d, horarios: Object.assign({}, novo, { entrada: '08:00' }) }, true);
    assert.ok(r3.s === 200 && !db.correcoes_ponto.some((c) => c.tipo === 'entrada') && db.batidas[0].momento === momento(d, '08:00'), 'voltar ao original tira a marca');
  }

  /* Codex #1351: as telas somam os totais sem o dia pendente (como o servidor) — o cabeçalho do tratamento (admin), o espelho
     impresso (admin) e o do funcionário */
  {
    const adm = fs.readFileSync(path.join(__dirname, '..', 'public', 'ponto', 'admin.html'), 'utf8');
    const ini = adm.indexOf('function buildHeader(){'), fim = adm.indexOf('\nfunction ', ini + 10);
    const hhmm = (m) => String(m);
    const head = new Function('diasCache', 'hhmm', adm.slice(ini, fim) + '\nreturn buildHeader();')(
      [{ vazio: false, trabalhado: 480, esperado: 480, saldo_efetivo: 0 }, { vazio: false, pendente: true, trabalhado: 240, esperado: 480, saldo_efetivo: 0 }], hhmm);
    assert.ok(/<span>Trabalhado<\/span><b>480<\/b>/.test(head) && /<span>Previsto<\/span><b>480<\/b>/.test(head), 'Codex #1351: o cabeçalho do tratamento somou o dia pendente: ' + head.slice(0, 300));
    assert.ok(/dd\.filter\(d=>!d\.vazio && !d\.pendente\)\.forEach/.test(adm), 'o espelho impresso do admin soma o pendente');
    const func = fs.readFileSync(path.join(__dirname, '..', 'public', 'ponto', 'index.html'), 'utf8');
    assert.ok(/const reais=j\.detalhe\.filter\(d=>!d\.vazio && !d\.pendente\);/.test(func), 'o espelho do funcionário soma o pendente');
    /* Codex #1351: o resumo do dia pendente (no tratamento) não aparece como "Em dia" — no dia normal e no da escala 5x2 */
    const iR = adm.indexOf('function buildRes(d){'), fR = adm.indexOf('\nfunction ', iR + 10);
    const res = (d) => new Function('hhmm', 'apTag', 'esc', adm.slice(iR, fR) + '\nreturn buildRes;')(hhmm, () => '', (x) => String(x))(d);
    for (const d of [{ pendente: true, trabalhado: 420, saldo_efetivo: 0, saldo: 0, esperado: 480 },
      { pendente: true, trabalhado: 420, saldo_efetivo: 0, saldo: 0, esperado: 480, prog: { cor: 'branco', rotulo: 'x' } }]) {
      const h = res(d);
      assert.ok(/Pendente/.test(h) && !/Em dia/.test(h), 'Codex #1351: o dia pendente aparece como em dia: ' + h);
    }
    assert.ok(/Em dia/.test(res({ trabalhado: 480, saldo_efetivo: 0, saldo: 0, esperado: 480 })), 'o dia completo com saldo zero segue "Em dia"');
    /* 16/12/2026 (o dono): folga, feriado e domingo da escala dizem que não há nada a preencher — e o dia de trabalho, não */
    for (const cor of ['verde', 'laranja']) {
      const h = res({ esperado: 0, trabalhado: 0, saldo: 0, saldo_efetivo: 0, prog: { cor, rotulo: 'Folga' } });
      assert.ok(/dia sem lançamento — nada a preencher/.test(h), 'o dia sem expediente não diz que não há nada a lançar: ' + h);
    }
    assert.ok(!/nada a preencher/.test(res({ esperado: 504, vazio: true, trabalhado: 0, saldo: 0, saldo_efetivo: 0, prog: { cor: 'branco', rotulo: 'x' } })), 'o dia de trabalho não diz "nada a preencher"');
    /* 17/12/2026 (o dono: "Podia ter uma cor especificando férias"): o cartão do dia de férias tem a cor dele; os outros abonos não */
    {
      const iC = adm.indexOf('function cardCls(d){'), fC = adm.indexOf('\nfunction ', iC + 10);
      const cls = new Function(adm.slice(iC, fC) + '\nreturn cardCls;')();
      assert.ok(/\bferias\b/.test(cls({ abono_tipo: 'ferias', prog: { cor: 'branco' } })) && /\bferias\b/.test(cls({ abono_tipo: 'ferias' })), 'o dia de férias ganha a cor de férias');
      assert.ok(!/\bferias\b/.test(cls({ abono_tipo: 'atestado' })) && !/\bferias\b/.test(cls({ prog: { cor: 'verde' } })), 'atestado e folga não ganham a cor de férias');
      assert.ok(/\.diaCard\.ferias\{background:/.test(adm), 'a cor de férias existe no estilo');
      assert.ok(/'Ferias_dias','Ferias_horas_creditadas_no_trabalhado'\]\]/.test(adm) && /f\.ferias_dias\|\|0,hhmm\(f\.ferias_min\|\|0\)\]\);/.test(adm), 'o CSV da contabilidade traz as férias à parte');
      assert.ok(/<th>Férias<\/th>/.test(adm) && /o\.nFer\?`<span>Férias: <b>\$\{o\.nFer\} dia\(s\)<\/b>/.test(adm), 'o resumo do mês e o espelho impresso trazem as férias');
      assert.ok(/const nFer=dd\.filter\(d=>d\.ferias\|\|d\.abono_tipo==='ferias'\)\.length/.test(adm), 'Codex #1378: o espelho conta os dias de férias pelos lançamentos crus (d.ferias), como o relatório');
    }
    /* 17/12/2026 (o dono): os atalhos "Mês atual" e "Mês anterior" das batidas — o mês inteiro, e já carrega */
    {
      const iP = adm.indexOf('function periodoMes('), fP = adm.indexOf('\nasync function carregarBatidas(', iP);
      assert.ok(iP >= 0 && fP > iP, 'a função dos atalhos de mês existe');
      const campos = { batIni: { value: '' }, batFim: { value: '' } };
      let carregou = 0;
      const per = new Function('$', 'carregarBatidas', adm.slice(iP, fP) + '\nreturn periodoMes;')((id) => campos[id], () => { carregou++; });
      const caso = (desloc, hoje, ini, fim) => { per(desloc, hoje); assert.ok(campos.batIni.value === ini && campos.batFim.value === fim, 'atalho ' + desloc + ' em ' + hoje.toDateString() + ': ' + campos.batIni.value + ' a ' + campos.batFim.value); };
      caso(0, new Date(2026, 11, 17), '2026-12-01', '2026-12-31');
      caso(-1, new Date(2026, 11, 17), '2026-11-01', '2026-11-30');
      caso(-1, new Date(2027, 0, 5), '2026-12-01', '2026-12-31');   // janeiro: o anterior é dezembro do ano passado
      caso(-1, new Date(2028, 2, 31), '2028-02-01', '2028-02-29');  // 31/03 → fevereiro bissexto inteiro
      assert.ok(carregou === 4, 'cada atalho já carrega as batidas (' + carregou + ')');
      assert.ok(/onclick="periodoMes\(0\)">Mês atual</.test(adm) && /onclick="periodoMes\(-1\)">Mês anterior</.test(adm), 'os dois botões estão na tela das batidas');
    }
  }
  /* Codex #1351: salvar um dia no tratamento relê o dia do servidor (pendente/completo e saldo vêm dele) — também o dia normal */
  {
    const adm = fs.readFileSync(path.join(__dirname, '..', 'public', 'ponto', 'admin.html'), 'utf8');
    const ini = adm.indexOf('async function salvarDiaSilencioso(data){'), fim = adm.indexOf('\nfunction ', ini + 10);
    const diasCache = [{ data: '2026-12-08', pendente: true, horarios: {}, trabalhado: 240, esperado: 480 }];
    const el = () => ({ value: '', innerHTML: '', className: '', contains: () => false });
    const fetch = async (u) => (/admin\/dias/.test(u)
      ? { ok: true, json: async () => ({ dias: [{ data: '2026-12-08', pendente: false, completo: true, trabalhado: 480, esperado: 480, horarios: {} }] }) }
      : { ok: true, json: async () => ({ ok: true, correcoes: {} }) });
    await new Function('diasCache', '$', 'fetch', 'API', 'H', 'SLOT_ORDEM', 'cardCls', 'buildAbonoBanner', 'buildSlots', 'buildRes', 'buildHeader', 'document',
      adm.slice(ini, fim) + '\nreturn salvarDiaSilencioso("2026-12-08");')(diasCache, el, fetch, '', () => ({}), ['entrada', 'saida_almoco', 'retorno_almoco', 'saida'], () => '', () => '', () => '', () => '', () => '', { activeElement: null });
    assert.ok(diasCache[0].pendente === false && diasCache[0].trabalhado === 480, 'Codex #1351: o dia salvo não foi relido do servidor (o pendente velho ficou): ' + JSON.stringify(diasCache[0]));
  }
  console.log('ok — o ponto (P1, Codex A181–A188): toque repetido devolve a batida de antes e tela velha é recusada; o servidor não repete POST gravado (leitura e upsert repetem); sinalizar cria o pedido antes de esconder e as escondidas órfãs voltam; decisão só com o efeito e uma vez; jornada parcial é pendência (nas duas apurações); trocar o abono não apaga antes; feriado + folga dá o mesmo em toda leitura; a edição do dia guarda o original antes de mexer');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
