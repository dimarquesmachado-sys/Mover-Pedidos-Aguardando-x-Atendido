'use strict';
/* 11/12/2026 — A VERSÃO DO CHECKOUT OFFLINE É AUTOMÁTICA (lib/checkout/versao-checkout, pela lib/versao-automatica — o padrão do
   repositório). Antes eram números subidos à mão: o VERSAO do servidor ("good-checkout-offline v26/08 b29", parado desde agosto)
   e o UI_BUILD do painel ("b115"/"b177"/"b185" no painel-marca.js de cada empresa), e todo PR do painel subia os três.
   Provas, rodando o código:
     1) servidor(pasta) → "<pasta> versão dd/mm hh:mm": a hora do arquivo mais novo do lib/checkout e da pasta DA empresa (a de
        outra empresa não conta); pasta inválida derruba;
     2) painel() → 6 letras, a marca das telas do painel: muda quando um arquivo do painel muda, e só então (o servidor e as
        outras telas não mexem nela);
     3) todo arquivo que o painel montado lê (painel-galpao.js) está na conta do painel — senão um arquivo novo do painel mudaria
        a tela sem mudar a versão;
     4) as três empresas usam a peça (servidor com a pasta DELA; o painel e a rota com a mesma marca); a marca de nenhuma tem
        mais UI_BUILD; o painel montado tem a versão automática e o rodapé mostra "versão 11/12 14:05" (sem o nome da pasta). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const VA = require('../lib/versao-automatica');
const VC = require('../lib/checkout/versao-checkout');
const EMPRESAS = [['good', 'good-checkout-offline', 'good-checkout-offline/index.js'], ['girassol', 'girassol-backup-offline', 'girassol-backup-offline/gbo-app.js'],
  ['amb', 'amb-checkout-offline', 'amb-checkout-offline/index.js']];

/* 1) e 2) numa cópia da peça, com arquivos de mentira e as horas na mão */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-checkout-'));
const escrever = (rel, txt, hora) => { const p = path.join(tmp, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt); if (hora) fs.utimesSync(p, new Date(hora), new Date(hora)); };
fs.mkdirSync(path.join(tmp, 'lib', 'checkout', 'painel'), { recursive: true });
fs.copyFileSync(path.join(raiz, 'lib', 'versao-automatica.js'), path.join(tmp, 'lib', 'versao-automatica.js'));
fs.copyFileSync(path.join(raiz, 'lib', 'checkout', 'versao-checkout.js'), path.join(tmp, 'lib', 'checkout', 'versao-checkout.js'));
const H = (s) => Date.parse(s);
const base = [
  ['lib/checkout/rotas-x.js', 'a', '2026-12-10T12:00:00Z'], ['lib/checkout/painel/painel-galpao.html', '<p>', '2026-12-09T12:00:00Z'],
  ['lib/checkout/painel/painel-x.js', 'b', '2026-12-09T12:00:00Z'], ['lib/checkout/painel/qz-conexao-painel.js', 'q', '2026-12-09T12:00:00Z'],
  ['lib/checkout/painel/etiqueta-produto.js', 'e', '2026-12-09T12:00:00Z'], ['lib/checkout/painel/localizacao.html', 'wms', '2026-12-09T12:00:00Z'],
  ['good-checkout-offline/index.js', 'g', '2026-12-10T13:00:00Z'], ['amb-checkout-offline/index.js', 'm', '2026-12-10T14:00:00Z']];
for (const [r, t, h] of base) escrever(r, t, h);
for (const r of ['lib/versao-automatica.js', 'lib/checkout/versao-checkout.js']) fs.utimesSync(path.join(tmp, r), new Date(H('2026-12-01T00:00:00Z')), new Date(H('2026-12-01T00:00:00Z')));
const daCopia = () => { for (const k of Object.keys(require.cache)) if (k.startsWith(tmp)) delete require.cache[k]; return require(path.join(tmp, 'lib', 'checkout', 'versao-checkout.js')); };
{
  const C = daCopia();
  assert.strictEqual(C.servidor('good-checkout-offline'), 'good-checkout-offline versão ' + VA.textoDa(H('2026-12-10T13:00:00Z')), 'a hora é a do arquivo mais novo do checkout e da pasta DA empresa');
  assert.strictEqual(C.servidor('amb-checkout-offline'), 'amb-checkout-offline versão ' + VA.textoDa(H('2026-12-10T14:00:00Z')));
  for (const ruim of ['', null, '../segredos', 'Good', 'good checkout']) assert.throws(() => C.servidor(ruim), /pasta da empresa inválida/, 'pasta inválida tem que derrubar: ' + ruim);
  assert.deepStrictEqual(C.arquivosDoPainel(), ['lib/checkout/painel/etiqueta-produto.js', 'lib/checkout/painel/painel-galpao.html', 'lib/checkout/painel/painel-x.js',
    'lib/checkout/painel/qz-conexao-painel.js'], 'a conta do painel: as telas dele, e só elas');
  assert.ok(/^[0-9a-f]{6}$/.test(C.painel()), 'a versão do painel são 6 letras: ' + C.painel());
}
{
  const antes = daCopia().painel(), antesGood = daCopia().servidor('good-checkout-offline');
  escrever('lib/checkout/rotas-x.js', 'a2', '2026-12-10T12:00:00Z'); escrever('lib/checkout/painel/localizacao.html', 'wms2', '2026-12-09T12:00:00Z');
  escrever('amb-checkout-offline/index.js', 'm2', '2026-12-11T09:00:00Z');
  assert.strictEqual(daCopia().painel(), antes, 'o servidor e as outras telas não mexem na versão do painel');
  assert.strictEqual(daCopia().servidor('good-checkout-offline'), antesGood, 'a pasta de OUTRA empresa não mexe na versão da GOOD');
  escrever('lib/checkout/rotas-x.js', 'a3', '2026-12-11T10:00:00Z');
  assert.strictEqual(daCopia().servidor('good-checkout-offline'), 'good-checkout-offline versão ' + VA.textoDa(H('2026-12-11T10:00:00Z')), 'o lib/checkout entra na hora de todas');
  for (const [arq, txt] of [['lib/checkout/painel/painel-galpao.html', '<p>2'], ['lib/checkout/painel/painel-x.js', 'b2'], ['lib/checkout/painel/qz-conexao-painel.js', 'q2'], ['lib/checkout/painel/etiqueta-produto.js', 'e2']]) {
    const v0 = daCopia().painel();
    escrever(arq, txt, '2026-12-09T12:00:00Z');
    assert.notStrictEqual(daCopia().painel(), v0, arq + ': o painel mudou e a versão dele não');
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

/* 3) tudo o que o painel montado lê está na conta */
const fontePainel = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.js'), 'utf8');
const lidos = [...fontePainel.matchAll(/readFileSync\(path\.join\(__dirname, '([^']+)'\)/g)].map((m) => 'lib/checkout/painel/' + m[1]);
assert.ok(lidos.length >= 10 && lidos.includes('lib/checkout/painel/painel-galpao.html'), 'não achei os arquivos que o painel lê: ' + lidos.join(', '));
const naConta = VC.arquivosDoPainel();
assert.deepStrictEqual(lidos.filter((x) => !naConta.includes(x)), [], 'arquivo que o painel lê e que não muda a versão dele');
assert.ok(/^[0-9a-f]{6}$/.test(VC.painel()) && VC.painel() === VC.painel());

/* 4) as três empresas */
const Pn = require('../lib/checkout/painel/painel-galpao');
for (const [emp, pasta, arq] of EMPRESAS) {
  const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
  assert.strictEqual(s.split("const VERSAO     = require('../lib/checkout/versao-checkout').servidor('" + pasta + "');").length, 2, emp + ': o VERSAO não é o automático da pasta dela (uma vez)');
  assert.strictEqual(s.split("    uiBuild: require('../lib/checkout/versao-checkout').painel(),").length, 2, emp + ': a versão do painel que a rota diz não é a automática (uma vez)');
  assert.ok(!/VERSAO\s*=\s*'[^']*\bb\d+'/.test(s), emp + ': sobrou versão escrita à mão');
  assert.ok(/^[a-z-]+ versão \d\d\/\d\d \d\d:\d\d$/.test(VC.servidor(pasta)) && VC.servidor(pasta).startsWith(pasta + ' versão '), emp + ': ' + VC.servidor(pasta));
  const mk = require(path.join(raiz, pasta, 'painel-marca.js'));
  assert.ok(!('UI_BUILD' in mk) && !/UI_BUILD:/.test(fs.readFileSync(path.join(raiz, pasta, 'painel-marca.js'), 'utf8')), emp + ': a marca ainda tem UI_BUILD escrito à mão');
  const html = Pn.renderizar(mk, { galpao: emp !== 'amb' });
  assert.strictEqual(html.split("const UI_BUILD = '" + VC.painel() + "';").length, 2, emp + ': o painel montado não tem a versão automática');
  /* o rodapé: "versão 11/12 14:05 · ui 60ec8b" — o nome da pasta sai */
  const linhas = html.split('\n').filter((l) => l.trim().startsWith('const _vs  = '));
  assert.strictEqual(linhas.length, 1, emp + ': a linha da versão do rodapé (uma vez)');
  const fim = linhas[0].indexOf(';   //');
  assert.ok(fim > 0, emp + ': o fim da expressão do rodapé');
  const rodape = new Function('d', linhas[0].slice(0, fim + 1) + ' return _vs;');
  assert.strictEqual(rodape({ versao: VC.servidor(pasta) }), VC.servidor(pasta).slice(pasta.length + 1));
  assert.strictEqual(rodape({ versao: pasta + ' versão 11/12 14:05' }), 'versão 11/12 14:05', emp + ': o rodapé tem que mostrar a versão sem o nome da pasta');
  assert.strictEqual(rodape({}), 'v?');
}
console.log('ok — versão automática do checkout offline: a do servidor é a hora do deploy (o lib/checkout e a pasta DA empresa), a do painel é a marca das telas dele (muda quando o painel muda, e só então, com tudo o que ele lê na conta); as três usam a peça, nenhuma marca tem número escrito à mão, e o rodapé mostra "versão dd/mm hh:mm"');
