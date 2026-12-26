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
Object.assign(process.env, { ADMIN_KEY: 'chave-de-teste-acessos', SESSOES_CELULAR_ARQUIVO: path.join(TMP, 'celulares.json'), ACESSOS_ARQUIVO: path.join(TMP, 'acessos.json'), TIKTOK_CACHE_DIR: path.join(TMP, 't'), GALPAO_ENDERECOS_FILE: path.join(TMP, 'galpao-enderecos.json'), GALPAO_PLANTA_FILE: path.join(TMP, 'p.json'), GALPAO_MEDIDAS_FILE: path.join(TMP, 'm.json'), GALPAO_LPN_FILE: path.join(TMP, 'galpao-lpn.json'), GALPAO_CARRINHOS_FILE: path.join(TMP, 'c.json') });
const TAGS = { girassol: ['GIRABKP', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline'], ambtotal: ['AMBBKP', 'amb-checkout-offline/index.js', '/amb-checkout-offline'], good: ['GOODBKP', 'good-checkout-offline/index.js', '/good-checkout-offline'] };
for (const [t] of Object.values(TAGS)) { process.env[t + '_OPERADORES'] = 'Diego:s1,Lucas:s2'; process.env[t + '_ADMIN'] = 'Diego'; process.env[t + '_CACHE_DIR'] = path.join(TMP, t); fs.mkdirSync(path.join(TMP, t), { recursive: true }); }
{ const k = require.resolve('node-fetch'), d = () => Promise.reject(new Error('rede bloqueada no teste')); d.default = d; require.cache[k] = { id: k, filename: k, loaded: true, exports: d }; global.fetch = d; }
const T = (s) => new Date(s).toISOString();
/* a Girassol com registros de verdade no formato deles; a AMB sem nada */
{ const g = path.join(TMP, 'GIRABKP');
  fs.writeFileSync(path.join(g, 'conferidos.json'), JSON.stringify({ 1: { user: 'Lucas', conferido_em: T('2026-12-20T10:00:00Z'), sincronizado_em: T('2026-12-25T10:00:00Z'), itens: [{ sku: 'X' }] }, 2: { user: 'toString', conferido_em: T('2026-12-21T10:00:00Z') } }));
  /* a lista criada por um e fechada por outro: cada um com a hora dele (Codex #2008) */
  fs.writeFileSync(path.join(g, 'galpao-separacao.json'), JSON.stringify({ listas: [{ criada_em: T('2026-12-10T10:00:00Z'), quem: 'Lucas', fechada_em: T('2026-12-24T10:00:00Z'), fechada_por: 'ExFuncionario', linhas: [{ pegas: [{ quem: 'Diego' }] }] },
    { criada_em: T('2026-12-11T10:00:00Z'), quem: 'Lucas', mudou_por: 'SemHora' }] }));
  fs.writeFileSync(path.join(g, 'galpao-estoque-historico.jsonl'), JSON.stringify({ em: T('2026-12-22T10:00:00Z'), quem: 'Lucas', sku: 'A' }) + '\n' + JSON.stringify({ em: T('2026-12-23T03:00:00Z'), quem: 'Estranho', sku: 'B' }) + '\n{cortado');
  fs.writeFileSync(path.join(g, 'galpao-tarefas.json'), '{"meio');
  fs.writeFileSync(path.join(g, 'localizacao-log.json'), JSON.stringify([{ op: 'DaLocalizacao', sku: 'A', de: '', para: 'B', em: T('2026-12-19T10:00:00Z') }]));   /* rotas-separacao */
  fs.writeFileSync(path.join(g, '_liberados-sem-nf.json'), JSON.stringify({ 9: { por: 'DoSemNota', em: T('2026-12-17T10:00:00Z'), motivo: 'x' } }));   /* pedido-sem-nf */
  fs.writeFileSync(path.join(g, 'produto-volumes.json'), JSON.stringify({ GH1T: { volumes: 2, por: 'DosVolumes', em: T('2026-12-16T10:00:00Z') } }));   /* lib/produto-volumes */
  fs.writeFileSync(path.join(g, 'registro-novo.json'), JSON.stringify([{ quem: 'DoNovo', em: T('2026-12-15T10:00:00Z'), limitado_por: 'largura' }]));   /* um que ainda não existe */
  fs.writeFileSync(process.env.GALPAO_LPN_FILE, JSON.stringify({ caixas: { 'CXM-000001': { por: 'DaCaixa', em: T('2026-12-18T10:00:00Z') } } }));   /* o cadastro do galpão, fora da pasta da empresa */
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
  assert.deepStrictEqual(Object.keys(fora).sort(), ['DaCaixa', 'DaLocalizacao', 'DoNovo', 'DoSemNota', 'DosVolumes', 'Estranho', 'ExFuncionario', 'SemHora', 'toString'], 'quem não está na lista, à parte');
  assert.deepStrictEqual([fora.Estranho.vezes, fora.Estranho.ultima, fora.Estranho.onde], [1, T('2026-12-23T03:00:00Z'), ['galpao-estoque-historico.jsonl']]);
  const l = r.nomes_da_lista.find((n) => n.nome === 'Lucas'); assert.deepStrictEqual([l.vezes, l.primeira, l.ultima], [4, T('2026-12-10T10:00:00Z'), T('2026-12-22T10:00:00Z')]);
  assert.deepStrictEqual([fora.ExFuncionario.primeira, fora.SemHora.ultima, fora.toString.ultima], [T('2026-12-24T10:00:00Z'), null, T('2026-12-21T10:00:00Z')], 'a hora é a da ação de cada um; sem a dela, sem hora');
  assert.strictEqual(r.nomes_da_lista.find((n) => n.nome === 'Diego').ultima, null, 'a peça sem hora não ganha a de outra ação');
  assert.deepStrictEqual(r.registros_que_nao_deu_pra_ler, ['galpao-estoque-historico.jsonl (1 linha(s))', 'galpao-tarefas.json'], 'o que não deu pra ler é dito');
  const lg = Object.fromEntries(r.logins.map((x) => [x.nome, x]));
  assert.deepStrictEqual([r.logins.length, lg.Lucas.acertou_a_senha, lg.Lucas.errou_a_senha, lg.Diego.acertou_a_senha, lg.Lucas.sistema], [2, 1, 1, 1, 'girassol-backup-offline'], 'os logins desta empresa, por nome');
  assert.deepStrictEqual(r.celulares_abertos_agora.map((c) => c.nome.toLowerCase()), ['lucas']);
  assert.ok(!JSON.stringify(r).includes('senha-errada-digitada') && !/s1|"s2"|9\.9\.9/.test(JSON.stringify(r)), 'nem a senha nem o IP');
  const g = await K.executar('quem_entrou', { empresa: 'good' }); assert.deepStrictEqual([g.logins.length, g.celulares_abertos_agora.length, g.nomes_fora_da_lista.map((n) => n.nome)], [1, 0, ['DaCaixa']], 'a GOOD divide o galpão: o cadastro dele aparece');
  const a = await K.executar('quem_entrou', { empresa: 'ambtotal' }); assert.ok(a.ok && a.logins.length === 0 && a.nomes_fora_da_lista.length === 0, 'a AMB está fora do galpão');
  assert.strictEqual((await K.executar('quem_entrou', {})).ok, false, 'precisa da empresa');

  /* os outros sistemas (Codex #2008): o login do estoque, pela rota dele */
  { process.env.ESTOQUE_USUARIOS = 'Rui:s9'; const h = require('../estoque').routes(async (req) => req._corpo), ir = (usuario, senha) => h({ method: 'POST', url: '/estoque/api/login', headers: { 'cf-connecting-ip': '7.7.7.7' }, _corpo: { usuario, senha }, socket: {} }, { writeHead() {}, setHeader() {}, end() {} }, new URL('http://x/estoque/api/login'));
    await ir('rui', 'nao'); await ir('RUI', 's9'); await ir('texto-digitado', 'x');
    for (const id of ['girassol', 'ambtotal']) { const x = await K.executar('quem_entrou', { empresa: id }), e = x.logins.filter((z) => z.sistema === 'estoque'); assert.deepStrictEqual(e.map((z) => [z.nome, z.acertou_a_senha, z.errou_a_senha]), [['Rui', 1, 1]], 'o estoque aparece, com o nome da lista'); } }
  /* mais logins do que cabem numa página: nada some calado */
  { const dias = {}; for (let i = 1; i <= 90; i++) { const d = new Date(Date.UTC(2026, 8, i)).toISOString().slice(0, 10); dias[d] = {}; for (const n of ['A', 'B', 'C', 'D', 'E']) dias[d]['girassol-backup-offline|' + n] = { certa: 1, errada: 0, primeira: d, ultima: d }; }
    const M = require('../lib/conector-leitura-acessos').montar, pg = (pagina) => M({ id: 'girassol', prefixo: '/girassol-backup-offline', mexeu: { operadores: [], nomes: [], arquivos: [] }, registro: { desde: 'x', dias }, celulares: [], pagina });
    assert.deepStrictEqual([pg().total_de_logins, pg().total_paginas_de_logins, pg().logins.length, pg(3).logins.length], [450, 3, 200, 50]);
    assert.strictEqual(new Set([1, 2, 3].flatMap((p) => pg(p).logins.map((x) => x.dia + x.nome))).size, 450); assert.ok(pg(4).ok === false && pg('x').ok === false && pg(0).ok === false); }

  /* a tarefa mandada, a tarefa pega, e o nome comprido (Codex #2008) */
  { const V = require('../lib/checkout/rotas-quem-mexeu').varrer, p = path.join(TMP, 'varrer'), longo = 'Maria Aparecida de Oliveira dos Santos Silva', maior = 'Joaquim Pereira da Conceição Albuquerque Cavalcanti de Melo Neto Junior'; fs.mkdirSync(p);
    fs.writeFileSync(path.join(p, 'galpao-tarefas.json'), JSON.stringify({ tarefas: [{ quem: 'Diego', em: T('2026-12-01T10:00:00Z'), para: 'Ausente', pegou: { quem: 'Ausente', em: T('2026-12-01T10:00:00Z') } }, { quem: 'Diego', em: T('2026-12-01T10:00:00Z'), pegou: { quem: 'Pegou', em: T('2026-12-02T10:00:00Z') } },
      { quem: 'Diego', em: T('2026-12-01T10:00:00Z'), para: 'Ausente', pegou: { quem: 'Trocou', em: T('2026-12-03T10:00:00Z') } }] }));
    fs.writeFileSync(path.join(p, 'produto-volumes.json'), JSON.stringify({ a: { por: longo }, b: { por: maior.slice(0, 60) } }));
    fs.writeFileSync(path.join(p, 'dre-lancamentos.json'), JSON.stringify({ recorrentes: [{ id: 'R1', trocado_por: 'R2', criado_por: 'Diego' }] }));
    for (const x of ['catalogo', 'pesos']) fs.writeFileSync(path.join(p, 'galpao-' + x + '.json'), JSON.stringify({ planilha: { em: '2026-12-05T10:00:00Z', quem: 'Subiu ' + x }, produtos: { 1: { op: 'coluna do produto' } } }));
    fs.mkdirSync(path.join(p, 'dre-fechados')); fs.writeFileSync(path.join(p, 'dre-fechados', '2026-11.json'), JSON.stringify({ versoes: [{ por: 'Fechou', em: '2026-12-05T10:00:00Z' }] })); 
    fs.mkdirSync(path.join(p, 'financas')); fs.writeFileSync(path.join(p, 'financas', 'indice.json'), JSON.stringify([{ por: 'Guardou', em: '2026-12-05T10:00:00Z' }]));
    fs.mkdirSync(path.join(p, 'agentes-preco', 'promocoes-envio'), { recursive: true }); fs.writeFileSync(path.join(p, 'agentes-preco', 'promocoes-envio', '2026-12.jsonl'), JSON.stringify({ quem: 'Enviou', em: '2026-12-05T10:00:00Z' }) + '\n');
    fs.mkdirSync(path.join(p, '123')); fs.writeFileSync(path.join(p, '123', 'pedido.json'), JSON.stringify({ user: 'do pedido' }));
    { const ler = fs.readdirSync; let r; fs.readdirSync = (d, ...x) => { if (/financas$/.test(d)) throw new Error('sem permissão'); return ler(d, ...x); }; try { r = V(p, {}); } finally { fs.readdirSync = ler; } assert.deepStrictEqual(r.ilegiveis, ['financas/'], 'a subpasta que não abriu é dita'); }
    const v = V(p, { Diego: 1, [longo]: 1, [maior]: 1 }).nomes, nl = (sim) => v.filter((n) => n.na_lista === sim).map((n) => n.nome).sort();
    assert.deepStrictEqual(nl(false), ['Enviou', 'Fechou', 'Guardou', 'Pegou', 'Subiu catalogo', 'Subiu pesos', 'Trocou'], 'mandar uma tarefa não é ação de quem recebeu'); assert.deepStrictEqual(nl(true), ['Diego', maior.slice(0, 60).trim(), longo].sort()); }

  /* ═══ o registro ═══ */
  const disco = JSON.parse(fs.readFileSync(process.env.ACESSOS_ARQUIVO, 'utf8')), hoje = Object.keys(disco.dias)[0];
  assert.ok(disco.dias[hoje]['girassol-backup-offline|Lucas'].certa === 1, 'está no disco'); assert.ok(!JSON.stringify(disco).includes('errada-digitada'));
  const Reg = () => { delete require.cache[require.resolve('../lib/acessos-registro')]; return require('../lib/acessos-registro'); };
  process.env.ACESSOS_ARQUIVO = path.join(TMP, 'outro.json');
  let G = Reg(); G.anotar('/x', 'Ana', 'certa', Date.parse('2026-01-01T12:00:00Z')); G.anotar('/x', 'Ana', 'certa', Date.parse('2026-06-01T12:00:00Z')); G.anotar('/x', '__proto__', 'errada', Date.parse('2026-06-01T12:00:00Z')); G.anotar('/x', 'Ana', 'outra-coisa');
  assert.deepStrictEqual(Object.keys(G.ler().dias), ['2026-06-01'], 'passou de 90 dias, sai');
  fs.writeFileSync(process.env.ACESSOS_ARQUIVO, '{"dias":'); G = Reg(); G.anotar('/x', 'Bia', 'certa');
  assert.ok(fs.readdirSync(TMP).some((f) => /^outro\.json\.ilegivel-/.test(f)), 'o registro ilegível fica guardado ao lado');
  assert.ok(Object.values(G.ler().dias).some((d) => d['x|Bia']));
  process.env.ACESSOS_ARQUIVO = path.join(TMP, 'outro.json', 'impossivel', 'x.json'); G = Reg(); G.anotar('/x', 'Cid', 'certa');   /* o disco falhou: o login não pode cair por isso */
  _fim = true;
  console.log('ok — quem entrou e quem mexeu, pelo conector: os nomes fora da lista à parte, o que não deu pra ler é dito, só admin, sem senha nem IP');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
