'use strict';
/* 01/01/2027 — GPT GD09 (docs/AUDITORIA-GPT-2027-01.md, D09): no Top Produtos, a coluna "% M.C." mostrava 3.000% e −3.000% quando a margem total do período era zero (dividia por 1). Roda a função de PRODUÇÃO
   da tela gerada de cada empresa, e a linha que calcula o total. */
const assert = require('assert'), T = require('./_tela-empresa');
const trecho = (h, de, ate) => { const a = h.indexOf(de), b = h.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return h.slice(a, b); };
for (const emp of ['girassol', 'good', 'ambtotal']) {
  const h = T.telaDaEmpresa(emp), parte = new Function(trecho(h, 'function parteDaMargem(mc, total){', '\n}') + '\n}\nreturn parteDaMargem;')(), total = new Function('usaHist', 'HIST', '_todosProds', trecho(h, '  const mcTot = (usaHist', '\n') + '\nreturn mcTot;'), traco = (x) => /^(<span title="[^"]+">)?—(<\/span>)?$/.test(x);
  /* o caso: A +30 e B −30 */
  { const ps = [{ mc: 30 }, { mc: -30 }], t = total(false, null, ps); assert.strictEqual(t, 0); assert.ok(ps.every((p) => traco(parte(p.mc, t))), emp + ': ' + parte(30, t)); assert.match(parte(30, t), /title=/, 'diz por quê'); }
  assert.strictEqual(total(true, { totais: { margem: 0 } }, [{ mc: 30 }]), 0, 'no histórico, o zero do servidor é zero: não cai na soma da lista, que é só uma parte'); assert.strictEqual(total(true, { totais: { margem: 200 } }, [{ mc: 30 }]), 200); assert.strictEqual(total(true, { totais: {} }, [{ mc: 30 }, { mc: null }]), 30); assert.strictEqual(total(false, { totais: { margem: 200 } }, []), 0);
  /* com lucro, a parte de cada um, inclusive do que deu prejuízo */
  assert.deepStrictEqual([parte(30, 120), parte(-30, 120), parte(0, 120), parte(-0.1, 120), parte(150, 120), parte(null, 120), parte(undefined, 0)], ['25%', '-25%', '0%', '0%', '125%', '—', '—'], emp);
  /* prejuízo no período, total quase zero e total que não se sabe: sem número */
  for (const t of [-20, 0, 0.5, NaN, null, undefined]) assert.ok(traco(parte(30, t)), emp + ' total ' + t + ': ' + parte(30, t)); assert.strictEqual(parte(30, 3.01), '997%'); assert.ok(traco(parte(-30, 3)));
  /* é ela que a tabela usa */
  assert.ok(h.includes("'<td class=\"num dim\">'+parteDaMargem(p.mc, mcTot)+'</td>'+"), emp); assert.strictEqual(h.split('mcTot').length - 1, 2, emp + ': mais alguém divide pelo total da margem');
}
console.log('ok — a participação na margem só aparece quando o período deu lucro; total zero, prejuízo ou quase nada não viram 3.000%');
