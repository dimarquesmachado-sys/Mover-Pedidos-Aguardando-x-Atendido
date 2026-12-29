'use strict';
/* 28/12/2026 (Codex A121) — A CURVA ABC: o maior faturamento do período é sempre A, e o produto que cruza os 80% também. O único
   produto vendido "passava de 95%" (dele mesmo) e caía em C: filtrando A, o Plano de Compra saía vazio.
   A régua do servidor (lib/curva-abc) e a da tela do dashboard (recortada do HTML) rodam com os mesmos produtos. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { curvaAbc } = require('../lib/curva-abc');
const recorte = (js, ini, fim) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei o cálculo da curva na tela'); return js.slice(a, b); };

const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8');
const bloco = recorte(HTML, "  (function(){\n    if(usaHist && _todosProds.every", "\n  })();\n  const prods = ") + '\n  })();';
const naTela = (fats, usaHist, curvas) => { const _todosProds = fats.map((f, i) => ({ i, fat: f, curva: curvas ? curvas[i] : undefined })); new Function('usaHist', '_todosProds', bloco)(!!usaHist, _todosProds); return _todosProds.map((p) => p.curva).join(''); };
const noServidor = (fats) => { const l = fats.map((f, i) => ({ i, fat: f })), m = curvaAbc(l, (x) => x.fat); assert.strictEqual(m.size, l.length); return l.map((x) => m.get(x)).join(''); };

for (const [fats, esperado, porque] of [
  [[500], 'A', 'o único produto vendido é A'],
  [[97, 3], 'AC', 'o líder com 97% é A; o que vem depois de 95% é C'],
  [[80, 15, 5], 'ABC', 'depois de exatos 80% começa o B; depois de exatos 95%, o C'],
  [[79, 16, 5], 'AAC', 'o que cruza os 80% ainda é A (antes dele, 79%), e com ele a soma já chega a 95%'],
  [[50, 25, 20, 5], 'AAAC', 'o que cruza os 80% (de 75 pra 95) ainda é A'],
  [[5, 80, 15], 'CAB', 'a ordem de entrada não importa'],
  [[10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'AAAAAAAABB', 'dez iguais: oito A (0 a 70%), e os de 80% e 90% são B'],
  [[19.9, 19.9, 19.9, 19.9, 19.9], 'AAAAB', 'quatro de cinco iguais são 80% exatos: a sobra do ponto flutuante (0,7999…) não puxa o quinto pra A'],
  [[100, 0, -20], 'ACC', 'quem não faturou (ou ficou negativo) é C, e o negativo não encolhe o total'],
  [[0, 0], 'CC', 'ninguém faturou'],
  [[], '', 'período sem venda'],
]) {
  assert.strictEqual(noServidor(fats), esperado, 'servidor: ' + porque);
  assert.strictEqual(naTela(fats), esperado, 'tela: ' + porque);
}
assert.strictEqual(naTela([1, 99], true, ['A', 'B']), 'AB', 'no período longo a tela usa a curva que o servidor mandou');
assert.strictEqual(naTela([1, 99], true, ['A', undefined]), 'CA', 'curva faltando: a tela calcula');
{ const l = [{ f: 'x' }, { f: Infinity }, { f: 3 }], m = curvaAbc(l, (x) => x.f); assert.deepStrictEqual([curvaAbc(null, (x) => x).size, l.map((x) => m.get(x)).join('')], [0, 'CCA'], 'faturamento ilegível não vira total'); }
console.log('ok — a curva ABC: o maior faturamento é sempre A, o que cruza os 80% também; a mesma régua no servidor e na tela');
