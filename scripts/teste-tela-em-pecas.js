'use strict';
/* 29/12/2026 — A TELA GRANDE EM PEÇAS (auditoria do Codex, A343). O dashboard de vendas tinha passado de 4.800 linhas e o Mapeamento de 3.400; a regra do dono é "teto
   de ~3.000 linhas por arquivo". Agora o texto de cada uma mora em mais de um arquivo e é montado por lib/checkout/painel/tela-em-pecas.js, numa tela só.

   O QUE SE PROVA (com a montagem e as telas de produção):
     1. nenhum arquivo do lib/ passa do teto de linhas;
     2. toda peça da pasta entra na tela dela, uma vez, inteira e na ordem dos marcadores; a tela servida compila e leva o estilo no lugar, nas três empresas;
     3. peça que sumiu, marcador repetido ou fora do formato: LANÇA e diz qual é — nunca sai uma tela sem um pedaço. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ler } = require('../lib/checkout/painel/tela-em-pecas');
const { gerarPainel, MODELO } = require('../lib/checkout/dashboard-modelo');
const { telaDaEmpresa } = require('./_tela-empresa');

const raiz = path.join(__dirname, '..'), PASTA = path.dirname(MODELO), TETO = 3000;
const texto = (f) => fs.readFileSync(path.join(PASTA, f), 'utf8');

/* 1. o teto (CLAUDE.md: "Teto de ~3.000 linhas por arquivo: modularize antes de passar") */
{
  const passou = []; let lidos = 0;
  (function andar(d) {
    for (const x of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, x.name);
      if (x.isDirectory()) andar(f);
      else if (/\.(js|html|css)$/.test(x.name)) { lidos++; const n = fs.readFileSync(f, 'utf8').split('\n').length; if (n > TETO) passou.push(path.relative(raiz, f) + ': ' + n); }
    }
  })(path.join(raiz, 'lib'));
  assert.ok(lidos > 400, 'li só ' + lidos + ' arquivos');
  assert.deepStrictEqual(passou, [], 'arquivo do lib/ acima de ' + TETO + ' linhas: divida em peças (lib/checkout/painel/tela-em-pecas.js, se for tela)');
}

/* 2. toda peça entra, uma vez, inteira, na ordem */
const TELAS = { dashboard: 7, localizacao: 1 };
for (const [familia, quantas] of Object.entries(TELAS)) {
  const cru = texto(familia + '.html'), inteira = ler(path.join(PASTA, familia + '.html'));
  const usadas = [...cru.matchAll(/\{\{PECA ([^}]+)\}\}/g)].map((m) => m[1]);
  const pecas = fs.readdirSync(PASTA).filter((f) => new RegExp('^' + familia + '-.*\\.(js|css)$').test(f)).sort();
  assert.ok(pecas.length >= quantas, familia + ': achei só ' + pecas.length + ' peça(s)');
  assert.deepStrictEqual(usadas.slice().sort(), pecas, familia + ': peça na pasta sem marcador, ou marcador sem peça');
  let de = 0, cresceu = 0;
  for (const p of usadas) { const t = texto(p), i = inteira.indexOf(t, de); assert.ok(i >= de && t.length > 1000, p + ' não entrou inteira, na ordem'); de = i + t.length; cresceu += t.length - ('/*{{PECA ' + p + '}}*/\n').length; }
  assert.strictEqual(inteira.length, cru.length + cresceu, familia + ': nada além das peças entrou ou saiu');
}
for (const [e, pasta] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['ambtotal', 'amb-checkout-offline']]) {
  const tela = telaDaEmpresa(e);
  const sc = [...tela.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.strictEqual(sc.length, 1, e + ': o dashboard é um script só (as peças dividem as mesmas variáveis)');
  new vm.Script(sc[0], { filename: e });
  for (const f of ['carregarDespesasML', 'renderCfg', 'calcPL', 'buscarPed', 'renderAnalise', 'renderProjecao', 'renderMapaUF', 'montar']) assert.strictEqual(sc[0].split(new RegExp('^(?:async )?function ' + f + '\\(', 'm')).length, 2, e + ': ' + f + ' uma vez');
  const mapa = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, pasta, 'painel-marca.js')));
  for (const [nome, t, marca] of [['dashboard', tela, /CELULAR ESTREITO/], ['mapeamento', mapa, /\.rk-pos small\{/]]) {
    assert.ok(!t.includes('{{'), e + ', ' + nome + ': marcador na tela servida');
    const css = (/<style>\n([\s\S]*?)<\/style>/.exec(t) || [])[1] || '';
    assert.ok(/^ {2}:root\{/m.test(css) && marca.test(css), e + ', ' + nome + ': o estilo entrou no <style>');
  }
}

/* 3. montagem que não fecha: lança, e diz qual peça */
const lerDeVerdade = fs.readFileSync;
const comTela = (muda, faz) => {
  fs.readFileSync = function (f, ...r) { const t = lerDeVerdade.call(fs, f, ...r); return path.resolve(String(f)) === path.resolve(MODELO) ? muda(String(t)) : t; };
  try { return faz(); } finally { fs.readFileSync = lerDeVerdade; }
};
const M = '/*{{PECA dashboard-analise.js}}*/\n';
assert.ok(texto('dashboard.html').includes(M));
const gerar = () => gerarPainel({ prefixo: '/amb-checkout-offline', identidadeDoModelo: true });
assert.ok(gerar().includes('function renderAnalise('), 'a de verdade gera');
for (const [caso, muda, erro] of [
  ['a peça não existe', (t) => t.replace(M, '/*{{PECA dashboard-que-nao-existe.js}}*/\n'), /dashboard-que-nao-existe\.js/],
  ['a peça em dobro', (t) => t.replace(M, M + M), /dashboard\.html: a peça dashboard-analise\.js aparece duas vezes/],
  ['o marcador com espaço na frente', (t) => t.replace(M, ' ' + M), /sobrou marcador de peça/],
  ['o marcador com código junto', (t) => t.replace(M, M.trim() + ' let x;\n'), /sobrou marcador de peça/],
  ['a peça de outra tela', (t) => t.replace(M, '/*{{PECA localizacao-estilo.css}}*/\n'), /sobrou marcador de peça/],
  ['um arquivo de fora da pasta', (t) => t.replace(M, '/*{{PECA dashboard-/../contagem.js}}*/\n'), /sobrou marcador de peça/],
]) assert.throws(() => comTela(muda, gerar), erro, caso);

console.log('ok — nenhum arquivo do lib/ acima de ' + TETO + ' linhas; o dashboard e o Mapeamento em peças, montados inteiros nas três empresas; peça que falta, repetida ou fora do formato lança.');
