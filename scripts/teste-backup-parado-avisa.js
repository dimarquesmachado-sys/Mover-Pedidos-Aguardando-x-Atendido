'use strict';
/* 25/12/2026 — O BACKUP PARADO AVISA, E A LIMPEZA NÃO LEVA AS ÚLTIMAS CÓPIAS. A última cópia no GitHub era de 15/11, 40 dias
   antes, e nada tinha avisado; e a 1ª que desse certo apagaria de uma vez as 31 que existiam (todas com mais de 30 dias).
   Módulos e barra DE PRODUÇÃO; o GitHub e o navegador são de mentira. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 60s'); process.exit(1); }, 60000);

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-aviso-'));
fs.writeFileSync(path.join(DATA, 'x.json'), '{}');
const SENHA = 'uma-senha-bem-comprida-de-teste-com-mais-de-32-chars';
Object.assign(process.env, { BACKUP_DATA_DIR: DATA, BACKUP_GITHUB_TOKEN: 'ghp_teste', BACKUP_GITHUB_REPO: 'dono/backup-teste', BACKUP_APELIDO: 'aviso' + process.pid, BACKUP_CHAVE: SENHA, ADMIN_KEY: 'admin-do-teste' });
delete process.env.BACKUP_ESTADO_FILE; delete process.env.BACKUP_SEM_CIFRA; delete process.env.BACKUP_TIPO_CRON; delete process.env.BACKUP_EXCLUIR;
const PRE = 'aviso' + process.pid + '-backup-';

let releases = [], apagadas = [], statusUpload = 201;
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const u = String(url), m = (opts && opts.method) || 'GET';
  const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  if (m === 'POST' && /uploads\.github\.com/.test(u)) { for await (const c of opts.body) void c; return resp(statusUpload, { id: 1, message: 'Resource not accessible' }); }
  if (m === 'POST') return resp(201, { id: 77, assets: [] });
  if (m === 'DELETE') { const x = /releases\/(\d+)$/.exec(u); if (x) apagadas.push(Number(x[1])); return resp(204, null); }
  if (/\/releases\/tags\//.test(u)) return resp(404, {});
  if (/per_page/.test(u)) return resp(200, releases);
  return resp(200, { private: true, visibility: 'private', default_branch: 'main' });
} };
const E = require('../lib/backup-estado');
const novo = () => { delete require.cache[require.resolve('../backup-github/index.js')]; return require('../backup-github/index.js'); };
const chamar = async (mod, p) => { let corpo; await mod.routes()({ method: 'GET', headers: { 'x-admin-key': 'admin-do-teste' } }, { writeHead() {}, end: (b) => { corpo = JSON.parse(b); } }, new URL('http://x' + p)); return corpo; };
const H = 3600000, D = 24 * H;
const dia = (n) => new Date(Date.now() - n * D).toISOString().slice(0, 10);
const rel = (id, n, extra) => Object.assign({ id, tag_name: PRE + dia(n), assets: [{ size: 100, state: 'uploaded' }] }, extra || {});

/* a barra de produção: devolve os avisos de backup que ela pôs */
const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
async function barra(resposta, doDevolucoes) {
  const filhos = [];
  const elem = () => { const e = { style: {}, dataset: {}, children: [], setAttribute() {}, getAttribute: () => null, appendChild(c) { filhos.push(c); return c; }, insertBefore(c) { filhos.push(c); return c; }, addEventListener() {} }; return e; };
  const doc = { createElement: elem, getElementById: () => null, body: elem(), readyState: 'complete', addEventListener() {}, currentScript: { src: '', dataset: {} }, querySelector: () => null, querySelectorAll: () => [] };
  const env = { window: { location: { pathname: '/amb-checkout-offline/painel', origin: 'https://x' } }, document: doc, URL, console, fetch: async (u) => ({ json: async () => (/\/diagnostico\/backup\/alerta$/.test(u) ? resposta : u === 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com/api/backup-alerta' && doDevolucoes ? doDevolucoes : { alerta: false }) }) };
  vm.createContext(env); vm.runInContext(nav, env);
  for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok));
  return filhos.filter((c) => c.className === 'aviso-backup').map((c) => c.textContent);
}

(async () => {
  const _log = console.log, _err = console.error; console.log = () => {};
  let falhou = null;
  try {
    /* A. nada em disco: não sei → não avisa. O boot começa a contar; se ninguém rodar, em 50 h avisa (a rotina que nem começa) */
    assert.deepStrictEqual(E.situacao(), { alerta: false, motivo: null, dias: null });
    novo().bootstrap();
    assert.strictEqual(E.situacao(Date.now() + 49 * H).alerta, false);
    assert.deepStrictEqual(E.situacao(Date.now() + 51 * H), { alerta: true, motivo: 'parado', dias: null }, 'a rotina que nunca rodou tem que avisar');
    const desde = E.ler().vigiando_desde; await new Promise((ok) => setTimeout(ok, 5)); novo().bootstrap();
    assert.strictEqual(E.ler().vigiando_desde, desde, 'cada deploy recomeçava a contagem — nunca avisaria');

    /* B. a cópia que não sobe avisa na hora, e sobrevive ao deploy (módulo novo, memória zerada) */
    statusUpload = 403; await novo().rotinas.rodarBackup();
    assert.deepStrictEqual(E.situacao(), { alerta: true, motivo: 'falhou', dias: null });
    let h = await chamar(novo(), '/backup-github/health');
    assert.ok(h.ultimo_backup.ok === false && /upload asset 403/.test(h.ultimo_backup.erro) && h.situacao.motivo === 'falhou' && h.ultimo_que_deu_certo === null, 'depois do deploy o health tinha que dizer o motivo: ' + JSON.stringify(h.ultimo_backup));

    /* C. a que dá certo apaga o aviso; um essencial à mão não cobre a completa da noite, nem pro bem nem pro mal */
    statusUpload = 201; await novo().rotinas.rodarBackup();
    assert.deepStrictEqual(E.situacao(), { alerta: false, motivo: null, dias: 0 });
    const antes = JSON.stringify(E.ler());
    await novo()._interno.rodarBackup('manual', 'essencial');
    assert.strictEqual(JSON.stringify(E.ler()), antes, 'o essencial manual não pode mexer na conta da cópia completa');
    assert.strictEqual(E.situacao(Date.now() + 49 * H).alerta, false);
    assert.deepStrictEqual(E.situacao(Date.now() + 40 * D + H), { alerta: true, motivo: 'parado', dias: 40 }, 'parou sem erro: avisa com os dias');
    statusUpload = 403; await novo().rotinas.rodarBackup();
    assert.ok(E.ler().ultimo_ok && E.situacao(Date.now() + 3 * D).dias === 3, 'a falha não pode apagar a data da última que deu certo');
    statusUpload = 201;

    /* D. a limpeza: 40 dias parado, a 1ª cópia boa fica com as 6 mais novas de antes — não apaga as 31 */
    releases = [rel(1, 0)].concat(Array.from({ length: 31 }, (_, i) => rel(100 + i, 40 + i))); apagadas = [];
    await novo().rotinas.rodarBackup();
    assert.deepStrictEqual(apagadas, Array.from({ length: 25 }, (_, i) => 106 + i), 'tinham que ficar as 7 mais novas');
    /* em dia (31 noites novas): a retenção de sempre — só a que passou dos 30 dias sai */
    releases = Array.from({ length: 32 }, (_, i) => rel(200 + i, i)); apagadas = [];
    await novo().rotinas.rodarBackup();
    assert.deepStrictEqual(apagadas, [231]);
    /* a release vazia (envio que falhou), a que não terminou de subir e a do essencial não contam como cópia */
    releases = Array.from({ length: 7 }, (_, i) => rel(300 + i, 33 + i, { assets: [] }))
      .concat(rel(310, 32, { assets: [{ size: 5, state: 'starter' }] }), rel(311, 32, { tag_name: PRE + dia(32) + '-ess' }), Array.from({ length: 8 }, (_, i) => rel(320 + i, 50 + i)));
    apagadas = []; await novo().rotinas.rodarBackup();
    assert.deepStrictEqual(apagadas.filter((x) => x >= 320), [327], 'as 7 completas de verdade tinham que ficar');
    assert.deepStrictEqual(apagadas.filter((x) => x < 320).length, 9, 'as vazias e a do essencial, velhas, saem');

    /* E. senha curta: o /testar e o health dizem — antes o /testar respondia "ok" — e sem mostrar a senha */
    process.env.BACKUP_CHAVE = 'senha-curta-xyz';
    const t = await chamar(novo(), '/backup-github/testar'); h = await chamar(novo(), '/backup-github/health');
    assert.ok(/curta demais/.test(t.cifra) && /32/.test(t.cifra) && /curta demais/.test(h.cifra), JSON.stringify([t.cifra, h.cifra]));
    assert.ok(!JSON.stringify([t, h]).includes('senha-curta-xyz'), 'a senha apareceu na resposta');
    process.env.BACKUP_CHAVE = SENHA;
    assert.strictEqual((await chamar(novo(), '/backup-github/testar')).cifra, 'ok');

    /* F. a barra do admin */
    assert.deepStrictEqual(await barra({ alerta: false, motivo: null, dias: 0 }), []);
    assert.deepStrictEqual(await barra({ alerta: true, motivo: 'parado', dias: 40 }), ['⚠️ Backup parado · 40 dias sem cópia']);
    assert.deepStrictEqual(await barra({ alerta: true, motivo: 'falhou', dias: 1 }), ['⚠️ Backup falhou · 1 dia sem cópia']);
    assert.deepStrictEqual(await barra({ alerta: true, motivo: 'falhou', dias: null }), ['⚠️ Backup falhou']);
    /* o do Devoluções responde no host dele, e o aviso diz de quem é */
    const calmo = { alerta: false, motivo: null, dias: 0 };
    assert.deepStrictEqual(await barra(calmo, { alerta: true, motivo: 'parado', dias: 3 }), ['⚠️ Backup do Devoluções parado · 3 dias sem cópia']);
    assert.deepStrictEqual(await barra(calmo, { alerta: true, motivo: 'fora', dias: 2 }), ['⚠️ Backup do Devoluções não está saindo do Supabase · 2 dias sem cópia']);
    assert.deepStrictEqual(await barra(calmo, calmo), []);
    /* a rota pública só leva a situação (sem erro, sem nome de repositório) */
    const idx = fs.readFileSync(path.join(raiz, 'index.js'), 'utf8'), i = idx.indexOf("if (path === '/diagnostico/backup/alerta') {"), f = idx.indexOf('\n  }', i);
    assert.ok(i >= 0 && f > i && /return json\(res, 200, require\('\.\/lib\/backup-estado'\)\.situacao\(\)\);/.test(idx.slice(i, f)), 'a rota da barra');
    assert.deepStrictEqual(Object.keys(E.situacao()).sort(), ['alerta', 'dias', 'motivo']);

    /* G. o conector diz a mesma coisa, com o motivo e sem link */
    E.registrar({ em: new Date().toISOString(), ok: false, tipo: 'completo', erro: 'request to https://api.github.com/x?k=SEGREDO failed' }, 'completo');
    const s = (await require('../lib/conector-leitura-consultas').criarSaude({ ritmo: () => { throw new Error('x'); }, magalu: () => { throw new Error('x'); }, mlFull: () => { throw new Error('x'); } })([])).backup_dos_dados;
    assert.ok(s.alerta === true && s.motivo === 'falhou' && s.ultimo.erro === 'request to (link) failed' && s.ultimo_que_deu_certo.ok === true, JSON.stringify(s));

    /* H. arquivo de estado estragado: não derruba nada, e a contagem recomeça */
    fs.writeFileSync(path.join(DATA, 'backup-estado.json'), '{quebrado');
    assert.strictEqual(E.situacao().alerta, false); novo().bootstrap(); assert.ok(E.ler().vigiando_desde);
  } catch (e) { falhou = e; }
  console.log = _log; console.error = _err; clearTimeout(vigia);
  try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (e) { /* segue */ }
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou.message); process.exit(1); }
  console.log('ok — backup que falha ou para avisa na barra, no health e no conector, e o aviso sobrevive ao deploy; a limpeza nunca leva as 7 cópias completas mais novas; senha curta é dita');
  process.exit(0);
})();
