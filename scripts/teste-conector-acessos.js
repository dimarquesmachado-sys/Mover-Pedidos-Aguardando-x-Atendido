'use strict';
/* scripts/teste-conector-acessos.js — A CONSULTA `quem_entrou` DO CONECTOR (26/12/2026). O dono: "vc tem acesso por conector, cons3gue ver sim".
   Com as rotas de PRODUÇÃO das três empresas e o conector por cima: o nome que mexeu e não está na lista aparece à parte (com quando e onde);
   o que não deu pra ler é dito; só admin lê; o login certo e a senha errada ficam registrados por dia, sem a senha; cada empresa só vê o
   checkout dela; o registro ilegível é guardado, não apagado; passou de 90 dias, sai. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-acessos-'));
Object.assign(process.env, { ADMIN_KEY: 'chave-de-teste-acessos', SESSOES_CELULAR_ARQUIVO: path.join(TMP, 'celulares.json'), ACESSOS_ARQUIVO: path.join(TMP, 'acessos.json'), TIKTOK_CACHE_DIR: path.join(TMP, 't') });
const TAGS = { girassol: ['GIRABKP', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline'], ambtotal: ['AMBBKP', 'amb-checkout-offline/index.js', '/amb-checkout-offline'], good: ['GOODBKP', 'good-checkout-offline/index.js', '/good-checkout-offline'] };
for (const [t] of Object.values(TAGS)) { process.env[t + '_OPERADORES'] = 'Diego:s1,Lucas:s2'; process.env[t + '_ADMIN'] = 'Diego'; process.env[t + '_CACHE_DIR'] = path.join(TMP, t); fs.mkdirSync(path.join(TMP, t), { recursive: true }); }
{ const k = require.resolve('node-fetch'), d = () => Promise.reject(new Error('rede bloqueada no teste')); d.default = d; require.cache[k] = { id: k, filename: k, loaded: true, exports: d }; global.fetch = d; }
const T = (s) => new Date(s).toISOString();
/* a Girassol com registros de verdade no formato deles; a AMB sem nada */
{ const g = path.join(TMP, 'GIRABKP');
  fs.writeFileSync(path.join(g, 'conferidos.json'), JSON.stringify({ 1: { em: T('2026-12-20T10:00:00Z'), por: 'Lucas', itens: [{ sku: 'X' }] }, 2: { em: T('2026-12-21T10:00:00Z'), por: 'toString' } }));
  fs.writeFileSync(path.join(g, 'galpao-estoque-historico.jsonl'), JSON.stringify({ em: T('2026-12-22T10:00:00Z'), quem: 'Lucas', sku: 'A' }) + '\n' + JSON.stringify({ em: T('2026-12-23T03:00:00Z'), quem: 'Estranho', sku: 'B' }) + '\n{cortado');
  fs.writeFileSync(path.join(g, 'galpao-tarefas.json'), '{"meio');
  fs.writeFileSync(path.join(g, '_vendas_dia.json'), JSON.stringify([{ por: 'nao-e-registro-de-gente' }])); }

(async () => {
  const hs = {}; for (const [id, [, arq]] of Object.entries(TAGS)) hs[id] = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {});
  const pedir = async (id, metodo, caminho, o) => {
    const cab = {}, res = { _s: 200, _b: '', writeHead(s, c) { this._s = s; Object.assign(cab, c || {}); }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += b; }, end(b) { this._b += String(b || ''); } };
    await hs[id]({ method: metodo, url: caminho, headers: Object.assign({ 'cf-connecting-ip': '9.9.9.' + id.length }, (o && o.h) || {}), _corpo: o && o.corpo, socket: {} }, res, new URL('http://x' + caminho));
    let j = null; try { j = JSON.parse(res._b); } catch (e) { /* */ } return { status: res._s, corpo: j, cookie: cab['set-cookie'] ? [].concat(cab['set-cookie'])[0].split(';')[0] : null };
  };
  const login = (id, nome, senha, h) => pedir(id, 'POST', TAGS[id][2] + '/login', { corpo: { nome, senha }, h });
  const luc = await login('girassol', 'Lucas', 's2', { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; SM-A15) Mobile' }), adm = await login('girassol', 'Diego', 's1');
  assert.ok(luc.cookie && adm.cookie, 'os dois entram');
  await login('girassol', 'Lucas', 'senha-errada-digitada'); await login('good', 'Lucas', 's2');

  /* ═══ a rota: só admin ═══ */
  const R = TAGS.girassol[2] + '/quem-mexeu';
  assert.strictEqual((await pedir('girassol', 'GET', R)).status, 401);
  assert.strictEqual((await pedir('girassol', 'GET', R, { h: { cookie: luc.cookie } })).status, 403, 'o estoquista não lê');
  assert.strictEqual((await pedir('girassol', 'GET', R, { h: { cookie: adm.cookie } })).status, 200, 'o admin lê');
  assert.strictEqual((await pedir('girassol', 'POST', R, { h: { cookie: adm.cookie } })).status, 405);

  /* ═══ pelo conector ═══ */
  const empresas = () => Object.entries(TAGS).map(([id, [, , prefixo]]) => ({ id, nome: id, prefixo, aliases: [] }));
  const K = require('../lib/conector-leitura-consultas').criar({ empresas, chamar: (m, c, corpo) => pedir(c.startsWith('/good') ? 'good' : c.startsWith('/amb') ? 'ambtotal' : 'girassol', m, c, { corpo, h: { 'x-admin-key': process.env.ADMIN_KEY } }) });
  const r = await K.executar('quem_entrou', { empresa: 'girassol' });
  assert.ok(r.ok, JSON.stringify(r)); assert.deepStrictEqual(r.operadores, ['Diego', 'Lucas']);
  const fora = Object.fromEntries(r.nomes_fora_da_lista.map((n) => [n.nome, n]));
  assert.deepStrictEqual(Object.keys(fora).sort(), ['Estranho', 'toString'], 'quem não está na lista, à parte');
  assert.deepStrictEqual([fora.Estranho.vezes, fora.Estranho.ultima, fora.Estranho.onde], [1, T('2026-12-23T03:00:00Z'), ['galpao-estoque-historico.jsonl']]);
  const l = r.nomes_da_lista.find((n) => n.nome === 'Lucas'); assert.deepStrictEqual([l.vezes, l.primeira, l.ultima], [2, T('2026-12-20T10:00:00Z'), T('2026-12-22T10:00:00Z')]);
  assert.deepStrictEqual(r.registros_que_nao_deu_pra_ler, ['galpao-estoque-historico.jsonl (1 linha(s))', 'galpao-tarefas.json'], 'o que não deu pra ler é dito');
  const lg = Object.fromEntries(r.logins.map((x) => [x.nome, x]));
  assert.deepStrictEqual([r.logins.length, lg.Lucas.entrou, lg.Lucas.errou_a_senha, lg.Diego.entrou, lg.Lucas.sistema], [2, 1, 1, 1, 'girassol-backup-offline'], 'os logins desta empresa, por nome');
  assert.deepStrictEqual(r.celulares_abertos_agora.map((c) => c.nome.toLowerCase()), ['lucas']);
  assert.ok(!JSON.stringify(r).includes('senha-errada-digitada') && !/s1|"s2"|9\.9\.9/.test(JSON.stringify(r)), 'nem a senha nem o IP');
  const g = await K.executar('quem_entrou', { empresa: 'good' }); assert.deepStrictEqual([g.logins.length, g.celulares_abertos_agora.length, g.nomes_fora_da_lista.length], [1, 0, 0]);
  const a = await K.executar('quem_entrou', { empresa: 'ambtotal' }); assert.ok(a.ok && a.logins.length === 0);
  assert.strictEqual((await K.executar('quem_entrou', {})).ok, false, 'precisa da empresa');

  /* ═══ o registro ═══ */
  const disco = JSON.parse(fs.readFileSync(process.env.ACESSOS_ARQUIVO, 'utf8')), hoje = Object.keys(disco.dias)[0];
  assert.ok(disco.dias[hoje]['girassol-backup-offline|Lucas'].entrou === 1, 'está no disco'); assert.ok(!JSON.stringify(disco).includes('errada-digitada'));
  const Reg = () => { delete require.cache[require.resolve('../lib/acessos-registro')]; return require('../lib/acessos-registro'); };
  process.env.ACESSOS_ARQUIVO = path.join(TMP, 'outro.json');
  let G = Reg(); G.anotar('/x', 'Ana', 'entrou', Date.parse('2026-01-01T12:00:00Z')); G.anotar('/x', 'Ana', 'entrou', Date.parse('2026-06-01T12:00:00Z')); G.anotar('/x', '__proto__', 'errou', Date.parse('2026-06-01T12:00:00Z')); G.anotar('/x', 'Ana', 'outra-coisa');
  assert.deepStrictEqual(Object.keys(G.ler().dias), ['2026-06-01'], 'passou de 90 dias, sai');
  fs.writeFileSync(process.env.ACESSOS_ARQUIVO, '{"dias":'); G = Reg(); G.anotar('/x', 'Bia', 'entrou');
  assert.ok(fs.readdirSync(TMP).some((f) => /^outro\.json\.ilegivel-/.test(f)), 'o registro ilegível fica guardado ao lado');
  assert.ok(Object.values(G.ler().dias).some((d) => d['x|Bia']));
  process.env.ACESSOS_ARQUIVO = path.join(TMP, 'outro.json', 'impossivel', 'x.json'); G = Reg(); G.anotar('/x', 'Cid', 'entrou');   /* o disco falhou: o login não pode cair por isso */
  _fim = true;
  console.log('ok — quem entrou e quem mexeu, pelo conector: os nomes fora da lista à parte, o que não deu pra ler é dito, só admin, sem senha nem IP');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
