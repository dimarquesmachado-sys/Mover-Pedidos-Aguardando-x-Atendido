'use strict';
/* scripts/teste-galpao-soltas-mover-tela.js — 23/12/2026 — 📦+🧩 O QUE VAI NO ➡️ MOVER (lib/checkout/painel/soltas-mover-galpao, a peça
   de produção que o 📍 Mapeamento injeta) — o passo 6g4 do docs/NORTE-ESTOQUE-INTELIGENTE.md (D22).
     A  misto(x): só o item `master` com as peças por caixa, soltas e a conta fechando em caixas inteiras (pelo menos uma); as 📦 caixas
        com código, a peça solta, a caixa master de sempre e o que não fecha: null (o Mover de sempre);
     B  html(x): o campo "O que vai" com as três escolhas e os números da posição; '' quando não é mista;
     C  ler(x, sel, v): sem escolher, o erro; as soltas até as que há; as caixas inteiras até as que há; tudo = a quantidade da posição,
        sem `forma`; null quando não é mista (a tela segue a regra de sempre);
     D  ligar: escolher "tudo" põe a quantidade da posição no campo; trocar de novo tira;
     E  a tela injeta a peça (lib/checkout/painel/localizacao › renderizar) e a versão do WMS conta o arquivo;
     F  o servidor diz `mudou` quando a `forma` chega numa origem que não é mista (a tela recarrega a posição). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-soltas-mover-tela: terminou sem chegar ao fim'); process.exitCode = 1; } });
const O = require('../lib/checkout/painel/soltas-mover-galpao');
const X = { sku: 'LUM', qtd: 32, master: true, por_caixa: 10, soltas: 2 };

/* ═══ A ═══ */
assert.deepStrictEqual(O.misto(X), { caixas: 3, por_caixa: 10, soltas: 2 }, 'A — 3 caixas de 10 + 2 soltas');
assert.deepStrictEqual(O.misto({ qtd: 42, master: true, por_caixa: 10, soltas: 12 }), { caixas: 3, por_caixa: 10, soltas: 12 }, 'as soltas podem passar de uma caixa');
for (const [x, porque] of [[null, 'sem item'], [{ qtd: 30, master: true, por_caixa: 10 }, 'a caixa master de sempre'], [{ qtd: 30, master: true, por_caixa: 10, soltas: 0 }, 'zero soltas'],
  [{ qtd: 7, master: false, soltas: 3 }, 'a peça solta'], [{ qtd: 32, por_caixa: 10, soltas: 2 }, 'sem a resposta (pendente)'], [{ qtd: 32, master: true, soltas: 2 }, 'sem as peças por caixa'],
  [{ qtd: 33, master: true, por_caixa: 10, soltas: 2 }, 'não fecha em caixas'], [{ qtd: 2, master: true, por_caixa: 10, soltas: 2 }, 'nenhuma caixa fechada'],
  [{ qtd: 32, master: true, por_caixa: 10, soltas: '2' }, 'soltas que não é número'], [{ qtd: 32, master: true, por_caixa: 10, soltas: 2, lpn: ['CX-000001'] }, 'as 📦 caixas com código']]) {
  assert.strictEqual(O.misto(x), null, 'A — ' + porque);
  assert.strictEqual(O.html(x), '', 'B — ' + porque + ': sem o campo');
  assert.strictEqual(O.ler(x, { value: 'soltas' }, '2'), null, 'C — ' + porque + ': a regra de sempre');
}

/* ═══ B ═══ */
assert.strictEqual(O.html(X), '<label class="quem oque-mover"><span>O que vai:</span><select class="oque" aria-label="O que vai: caixas fechadas, soltas ou tudo"><option value="">escolha…</option>' +
  '<option value="caixas">📦 caixas (3 de 10)</option><option value="soltas">🧩 soltas (2)</option><option value="tudo">tudo (32)</option></select></label>', 'B — o campo');
assert.ok(O.html({ qtd: 11, master: true, por_caixa: 10, soltas: 1 }).includes('<option value="caixas">📦 caixas (1 de 10)</option>'), 'uma caixa');

/* ═══ C ═══ */
const ler = (o, v, x) => O.ler(x || X, { value: o }, v);
for (const o of ['', 'outra', undefined]) assert.deepStrictEqual(ler(o, '10'), { erro: 'escolha o que vai: 📦 caixas fechadas, 🧩 soltas ou tudo (aqui são 3 caixas de 10 e 2 soltas)' }, 'C — sem escolher: ' + o);
assert.deepStrictEqual(O.ler(X, null, '10'), { erro: 'escolha o que vai: 📦 caixas fechadas, 🧩 soltas ou tudo (aqui são 3 caixas de 10 e 2 soltas)' }, 'sem o campo na tela: não adivinha');
assert.deepStrictEqual([ler('soltas', '1'), ler('soltas', '2'), ler('soltas', ' 2 ')], [{ qtd: 1, forma: 'soltas', nota: '🧩 1 solta' }, { qtd: 2, forma: 'soltas', nota: '🧩 2 soltas' }, { qtd: 2, forma: 'soltas', nota: '🧩 2 soltas' }], 'C — as soltas');
for (const v of ['', '0', '3', '10', 'x', '1.5', '-1']) assert.deepStrictEqual(ler('soltas', v), { erro: 'digite quantas soltas vai mover (1 a 2)' }, 'soltas ' + v);
assert.deepStrictEqual([ler('caixas', '10'), ler('caixas', '30')], [{ qtd: 10, forma: 'caixas', nota: '📦 1 caixa de 10' }, { qtd: 30, forma: 'caixas', nota: '📦 3 caixas de 10' }], 'C — as caixas, em peças');
for (const v of ['', '0', '5', '15', '32', '40', 'x']) assert.deepStrictEqual(ler('caixas', v), { erro: 'caixa fechada vai inteira: digite as peças em caixas de 10 (10 a 30, de 10 em 10)' }, 'caixas ' + v);
assert.deepStrictEqual(ler('caixas', '20', { qtd: 11, master: true, por_caixa: 10, soltas: 1 }), { erro: 'caixa fechada vai inteira: digite as peças em caixas de 10 (só 10)' }, 'uma caixa só');
assert.deepStrictEqual([ler('tudo', ''), ler('tudo', '32')], [{ qtd: 32, nota: 'tudo: 📦 3 caixas de 10 e 🧩 2 soltas' }, { qtd: 32, nota: 'tudo: 📦 3 caixas de 10 e 🧩 2 soltas' }], 'C — tudo: a quantidade da posição, sem `forma`');
assert.ok(!('forma' in ler('tudo', '')), 'tudo não leva forma');
for (const v of ['10', '2', '31', 'x']) assert.deepStrictEqual(ler('tudo', v), { erro: '"tudo" são as 32 peças da posição — pra mover uma parte, escolha 📦 caixas fechadas ou 🧩 soltas' }, 'tudo ' + v);

/* ═══ D ═══ */
{ const ouv = {}, sel = { value: '', addEventListener: (n, f) => { ouv[n] = f; } }, q = { value: '' };
  O.ligar(sel, X, q);
  sel.value = 'tudo'; ouv.change();
  assert.strictEqual(q.value, '32', 'D — "tudo" põe a quantidade da posição');
  sel.value = 'soltas'; ouv.change();
  assert.strictEqual(q.value, '', 'trocar tira a quantidade de "tudo" (não vira 32 soltas)');
  q.value = '2'; sel.value = 'caixas'; ouv.change();
  assert.strictEqual(q.value, '2', 'o que a pessoa digitou fica');
  const sel2 = { value: '', addEventListener: () => { throw new Error('não era pra ligar'); } };
  O.ligar(sel2, { qtd: 30, master: true, por_caixa: 10 }, q); O.ligar(null, X, q); O.ligar(sel, X, null); }

/* ═══ D2 — as soltas na CONTAGEM (6g4b) ═══ */
assert.strictEqual(O.soltasHtml('fSoltas'), '<label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" id="fSoltas" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>');
assert.ok(O.soltasHtml().includes('<input class="qsol" inputmode="numeric"'), 'sem id: a classe (a ✏️ Contagem Total)');
assert.deepStrictEqual([O.soltasDoCampo({ value: '' }, 30), O.soltasDoCampo(null, 30), O.soltasDoCampo({ value: ' 2 ' }, 32), O.soltasDoCampo({ value: '0' }, 30), O.soltasDoCampo({ value: '12' }, 42)],
  [{ soltas: 0 }, { soltas: 0 }, { soltas: 2 }, { soltas: 0 }, { soltas: 12 }], 'vazio: nenhuma; o número');
for (const v of ['x', '1,5', '-1', '12345']) assert.deepStrictEqual(O.soltasDoCampo({ value: v }, 30), { erro: '"soltas junto": digite só o número (ou deixe vazio)' }, v);
assert.deepStrictEqual([O.soltasDoCampo({ value: '40' }, 32), O.soltasDoCampo({ value: '32' }, 32)], [{ erro: 'são 40 soltas em 32 peças — confira' }, { erro: 'as 32 peças estão todas soltas: não é 📦 caixa master fechada — responda Não' }]);
assert.deepStrictEqual(O.soltasDoCampo({ value: '0' }, 0), { soltas: 0 }, 'o zero contado não reclama das soltas');
assert.deepStrictEqual([O.contadoTxt(32, 10, 2), O.contadoTxt(30, 10, 0), O.contadoTxt(11, 10, 1), O.contadoTxt(10, 10), O.contadoTxt(10, null, 0)], [' — 3 caixas de 10 + 🧩 2 soltas', ' — 3 caixas de 10', ' — 1 caixa de 10 + 🧩 1 solta', ' — 1 caixa de 10', '']);
assert.deepStrictEqual([O.tagHtml(X), O.tagHtml({ qtd: 11, master: true, por_caixa: 10, soltas: 1 }), O.tagHtml({ qtd: 30, master: true, por_caixa: 10 }), O.tagHtml({ qtd: 33, master: true, por_caixa: 10, soltas: 2 })], ['<span class="tag-master" title="peças soltas junto das caixas fechadas">🧩 2 soltas</span>', '<span class="tag-master" title="peças soltas junto das caixas fechadas">🧩 1 solta</span>', '', ''], 'o selo: só na posição mista que fecha');

/* ═══ E ═══ */
{ const raiz = path.join(__dirname, '..');
  const html = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
  assert.ok(html.includes('raiz.OQueVai = api0') && !html.includes('/*{{SOLTAS_MOVER_JS}}*/'), 'E — a tela injeta a peça inteira');
  const fonte = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/soltas-mover-galpao.js'), 'utf8');
  assert.ok(html.includes(fonte), 'o arquivo de produção, igual');
  const V = require('../lib/galpao-versao');
  const conta = (V.PASTAS || []).some((p) => p[0] === 'lib/checkout/painel' && p[1].test('soltas-mover-galpao.js'));
  assert.ok(conta, 'a versão do WMS conta o arquivo (a tela aberta se atualiza quando ele muda)'); }

/* ═══ F ═══ */
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'soltas-mover-tela-'));
  process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
  const GE = require('../lib/galpao-estoque'), e = GE.criar({ arquivo: path.join(tmp, 'galpao-estoque.json') });
  assert.ok(e.definir({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 30, master: true, por_caixa: 10, quem: 'lucas' }).ok);
  const r = e.mover({ de: 'A-02-01-01', para: 'A-02-02-01', sku: 'LUM', qtd: 10, forma: 'caixas', quem: 'lucas' });
  assert.deepStrictEqual([r.ok, r.mudou, /atualize a tela e mova de novo/.test(r.erro)], [false, true, true], 'F — a forma na origem que não é mista: `mudou`');
  assert.ok(e.definir({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 32, master: true, por_caixa: 10, soltas: 2, quem: 'lucas' }).ok);
  const r2 = e.mover({ de: 'A-02-01-01', para: 'A-02-02-01', sku: 'LUM', qtd: 10, quem: 'lucas' });
  assert.deepStrictEqual([r2.ok, r2.tem, r2.mudou], [false, { caixas: 3, por_caixa: 10, soltas: 2 }, undefined], 'a parte sem dizer: `tem` (não é `mudou`)'); }

_fim = true;
console.log('ok — 📦+🧩 o que vai no ➡️ Mover: a posição com caixas fechadas e soltas pergunta (caixas, soltas ou tudo) e confere a quantidade de cada um; a de sempre, nada');
