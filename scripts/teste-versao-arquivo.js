'use strict';
/* 11/12/2026 — O ?v= E A VERSÃO DOS ARQUIVOS QUE A TELA CARREGA, AUTOMÁTICOS (lib/versao-arquivo, pela lib/versao-automatica — o padrão
   do repositório). Eram números escritos à mão: a barra comum `/comum/nav.js?v=2026120102` em quatro telas (o painel do checkout, o
   Frágil, o admin do ponto e as Respostas rápidas), o Frágil (`app.js?v=3.1` e `const VERSAO = "v3.1"`) e a versão de três servidores
   (magalu-oauth "v1 b44", good-mm-diag "v01/12 a7", ml-full "b10"). Provas, rodando o código:
     1) a peça, numa cópia com arquivos de mentira: `{{V:caminho}}` vira a marca do arquivo (muda quando ele muda, e só então),
        `{{T:caminho}}` a hora dele; caminho inválido ou arquivo que não existe derruba;
     2) as quatro telas, entregues pelos servidores DE VERDADE, saem com a marca do nav.js de agora e sem marcador sobrando; o
        app.js do Frágil sai com a hora dele e a tela pede ele com a marca dele;
     3) nenhum número escrito à mão sobrou (as telas e os três servidores), e os servidores dizem "<nome> versão dd/mm hh:mm". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const VA = require('../lib/versao-automatica');
const VARQ = require('../lib/versao-arquivo');
const HORA = /^\d\d\/\d\d \d\d:\d\d$/;

/* 1) a peça, numa cópia */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-arquivo-'));
fs.mkdirSync(path.join(tmp, 'lib'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'public', 'x'), { recursive: true });
for (const f of ['versao-automatica.js', 'versao-arquivo.js']) fs.copyFileSync(path.join(raiz, 'lib', f), path.join(tmp, 'lib', f));
const escrever = (rel, txt, hora) => { const p = path.join(tmp, rel); fs.writeFileSync(p, txt); fs.utimesSync(p, new Date(hora), new Date(hora)); };
const daCopia = () => { for (const k of Object.keys(require.cache)) if (k.startsWith(tmp)) delete require.cache[k]; return require(path.join(tmp, 'lib', 'versao-arquivo.js')); };
escrever('public/x/a.js', 'um', '2026-12-10T12:00:00Z'); escrever('public/x/b.js', 'outro', '2026-12-09T15:30:00Z');
{
  const C = daCopia();
  const html = '<script src="/a.js?v={{V:public/x/a.js}}"></script><script src="/b.js?v={{V:public/x/b.js}}"></script><i>{{T:public/x/a.js}}</i>{{NOME}}';
  const ma = C.marca('public/x/a.js'), mb = C.marca('public/x/b.js');
  assert.ok(/^[0-9a-f]{12}$/.test(ma) && /^[0-9a-f]{12}$/.test(mb) && ma !== mb, 'a marca de cada arquivo: ' + ma + ' ' + mb);
  assert.strictEqual(C.aplicar(html), '<script src="/a.js?v=' + ma + '"></script><script src="/b.js?v=' + mb + '"></script><i>' + VA.textoDa(Date.parse('2026-12-10T12:00:00Z')) + '</i>{{NOME}}',
    'cada marcador vira a marca (V) ou a hora (T) do arquivo dele; o que não é dela fica');
  for (const ruim of ['../segredo.js', '/etc/passwd', 'public/../lib/x.js', 'public//x/a.js', '', 'public/x/a.js?']) assert.throws(() => C.aplicar('{{V:' + ruim + '}}'), /caminho inválido/, 'caminho inválido tem que derrubar: ' + ruim);
  assert.throws(() => C.aplicar('{{V:public/x/nao-existe.js}}'), /ENOENT/, 'arquivo que não existe derruba (nunca um ?v= que não muda)');
}
{
  const antes = daCopia().marca('public/x/a.js'), antesB = daCopia().marca('public/x/b.js');
  escrever('public/x/a.js', 'um mudado', '2026-12-10T12:00:00Z');
  assert.notStrictEqual(daCopia().marca('public/x/a.js'), antes, 'o arquivo mudou e a marca não');
  assert.strictEqual(daCopia().marca('public/x/b.js'), antesB, 'o outro arquivo não mexe na marca deste');
}
fs.rmSync(tmp, { recursive: true, force: true });

/* 2) as telas, pelos servidores de verdade */
const NAV = VARQ.marca('public/comum/nav.js');
const NAV_SRC = 'src="/comum/nav.js?v=' + NAV + '"';
const sobrou = (h) => /\{\{[VT]:/.test(h);
for (const pasta of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
  const h = require('../lib/checkout/painel/painel-galpao').renderizar(require(path.join(raiz, pasta, 'painel-marca.js')), { galpao: pasta !== 'amb-checkout-offline' });
  assert.ok(h.split(NAV_SRC).length === 2 && !sobrou(h), pasta + ': o painel não leva a marca do nav.js de agora (uma vez)');
}
{ const k = require.resolve('node-fetch'); require.cache[k] = { id: k, filename: k, loaded: true, exports: async () => { throw new Error('sem rede no teste'); } }; }
process.env.PONTO_SUPABASE_URL = process.env.PONTO_SUPABASE_URL || 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = process.env.PONTO_SUPABASE_SERVICE_KEY || 'k';
process.env.PONTO_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-arquivo-ponto-'));
const pedir = async (mod, caminho) => {
  const res = { _s: 0, _h: null, _b: '', writeHead(s, h) { this._s = s; this._h = h; }, setHeader() {}, end(b) { this._b = String(b == null ? '' : b); }, on() {}, once() {}, emit() {}, write() { return true; } };
  await mod.routes(async () => ({}))({ method: 'GET', url: caminho, headers: {}, socket: { remoteAddress: '10.0.0.9' } }, res, new URL('http://x' + caminho));
  return res;
};
(async () => {
  const telas = [['fragil', '/fragil/'], ['respostas-rapidas', '/respostas-rapidas/painel'], ['respostas-rapidas', '/respostas-rapidas/girassol/painel'], ['ponto', '/ponto/admin']];
  for (const [mod, caminho] of telas) {
    const r = await pedir(require(path.join(raiz, mod)), caminho);
    assert.ok(r._s === 200 && /^text\/html/.test((r._h || {})['Content-Type'] || ''), caminho + ': a tela não saiu: ' + r._s);
    assert.ok(r._b.split(NAV_SRC).length === 2 && !sobrou(r._b), caminho + ': a tela não leva a marca do nav.js de agora (uma vez), ou sobrou marcador');
  }
  /* o Frágil: a tela pede o app.js com a marca dele, e o app.js sai com a hora dele */
  const fr = await pedir(require(path.join(raiz, 'fragil')), '/fragil/');
  assert.ok(fr._b.includes('<script src="app.js?v=' + VARQ.marca('public/fragil/app.js') + '"></script>'), 'o Frágil não pede o app.js com a marca dele');
  assert.ok(fr._b.includes('id="versao-info">versão ' + VARQ.texto('public/fragil/app.js') + ' · carregando status…</span>'), 'o Frágil, antes do status chegar, não mostra a versão de agora');
  const app = await pedir(require(path.join(raiz, 'fragil')), '/fragil/app.js');
  const v = /const VERSAO = "([^"]*)";/.exec(app._b);
  assert.ok(app._s === 200 && v && v[1] === 'versão ' + VARQ.texto('public/fragil/app.js') && HORA.test(v[1].slice(7)) && !sobrou(app._b), 'o app.js do Frágil não sai com a hora dele: ' + (v && v[1]));

  /* 3) nada escrito à mão */
  for (const t of ['lib/checkout/painel/painel-galpao.html', 'public/fragil/index.html', 'public/ponto/admin.html', 'public/respostas-rapidas/painel.html']) {
    const s = fs.readFileSync(path.join(raiz, t), 'utf8');
    assert.ok(s.includes('/comum/nav.js?v={{V:public/comum/nav.js}}') && !/nav\.js\?v=\d/.test(s), t + ': o ?v= da barra voltou a ser escrito à mão');
  }
  assert.ok(!/app\.js\?v=\d|const VERSAO = "v\d|id="versao-info">v\d/.test(fs.readFileSync(path.join(raiz, 'public', 'fragil', 'index.html'), 'utf8') + fs.readFileSync(path.join(raiz, 'public', 'fragil', 'app.js'), 'utf8')), 'o Frágil voltou a ter número escrito à mão');
  for (const [arq, nome] of [['magalu-oauth/index.js', 'magalu-oauth'], ['good-mm-diag/index.js', 'good-mm-diag'], ['ml-full.js', 'ml-full']]) {
    const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
    assert.ok(new RegExp("const VERSAO = '" + nome + " versão ' \\+ require\\('[./]+lib/versao-automatica'\\)\\.criar\\(").test(s) && !/const VERSAO = '[^']*';/.test(s), arq + ': a versão não é a automática');
  }
  for (const [mod, nome] of [['magalu-oauth', 'magalu-oauth'], ['ml-full.js', 'ml-full']]) {
    const V = require(path.join(raiz, mod)).VERSAO;
    assert.ok(V.startsWith(nome + ' versão ') && HORA.test(V.slice(nome.length + 8)), mod + ': ' + V);
  }
  console.log('ok — o ?v= e a versão dos arquivos que a tela carrega são automáticos: a marca do arquivo (muda só quando ele muda) e a hora dele; as quatro telas da barra comum, pelos servidores de verdade, e o app.js do Frágil; nenhum número escrito à mão (nem nos três servidores)');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
