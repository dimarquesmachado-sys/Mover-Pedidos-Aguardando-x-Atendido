'use strict';
/* ⚖️ O PESO CONTRA OS LIMITES (21/12/2026 — passo 6h do docs/NORTE-ESTOQUE-INTELIGENTE.md, D3). O dono, sem plaqueta de carga: o chão
   sem limite, o nível 02 até 1.300 kg, o 03 até 900, o 04 até 800, o 05 até 700, do 06 pra cima 600 kg (por palete — o ajuste do dono de 21/12 de manhã); a bandeja da estante até 50 kg; e "Vc
   consegue me pegar o máximo de quilos q tem hj dos níveis de 2 a 6?".
   A. o limite de cada nível (o chão sem; o tipo que não é palete nem estante, sem)
   B. o peso: quantidade × o peso da peça; o produto sem peso deixa um MÍNIMO; o item sem o campo (os pesos não leram) = não se sabe
   C. a conta: por palete (a posição; a chapa é um) e por bandeja (o nível do prédio somado); o maior de cada nível; o acima (inclusive
      o mínimo que já passou); o perto (> 85%); o que não se sabe; a posição fora da planta; as duas empresas juntas; a outra que não
      carregou = nada
   D. o HTML (tabela, lista com o link da posição, notas) e a tela (a aba, a peça, o desenho) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const PS = require('../lib/checkout/painel/relatorio-peso-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');

/* ═══ A ═══ */
const pal = { codigo: 'A-01', tipo: 'palete', niveis: 6, aptos: 2, chapas: [6] }, est = { codigo: 'A-02', tipo: 'estante', niveis: 4, aptos: 2 };
assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map((n) => PS.limite(pal, n)), [null, { kg: 1300, por: 'palete' }, { kg: 900, por: 'palete' }, { kg: 800, por: 'palete' }, { kg: 700, por: 'palete' }, { kg: 600, por: 'palete' }]);
assert.deepStrictEqual([1, 4].map((n) => PS.limite(est, n)), [{ kg: 50, por: 'bandeja' }, { kg: 50, por: 'bandeja' }], 'a bandeja do chão também');
assert.deepStrictEqual([PS.limite(null, 2), PS.limite(pal, 0), PS.limite(pal, 2.5), PS.limite({ codigo: 'Q', tipo: 'outro', niveis: 2 }, 2)], [null, null, null, null]);

/* ═══ B ═══ */
assert.deepStrictEqual(PS.pesoDe([{ qtd: 3, kg: 2.5 }, { qtd: 2, kg: 10 }]), { kg: 27.5, completo: true, sem_peso: 0, sem_dado: false });
assert.deepStrictEqual(PS.pesoDe([{ qtd: 3, kg: 2.5 }, { qtd: 2, kg: null }, { qtd: 1, kg: 0 }]), { kg: 7.5, completo: false, sem_peso: 2, sem_dado: false }, 'sem peso: um mínimo');
assert.deepStrictEqual(PS.pesoDe([{ qtd: 3 }]), { kg: 0, completo: false, sem_peso: 0, sem_dado: true }, 'sem o campo: não se sabe');
assert.deepStrictEqual(PS.pesoDe([{ qtd: 0, kg: 99 }, null]), { kg: 0, completo: true, sem_peso: 0, sem_dado: false });

/* ═══ C ═══ */
const ruas = [{ rua: 'A', impar: [pal], par: [est] }];
const prod = (sku, kg, locais, extra) => Object.assign({ sku, locais }, kg === undefined ? {} : { kg }, extra || {});
const produtos = [
  prod('X', 10, [{ endereco: 'A-01-02-01', qtd: 101 }, { endereco: 'A-01-03-02', qtd: 80 }, { endereco: 'A-01-01-01', qtd: 9999 }, { endereco: 'A-01-04-01', qtd: 72 }]),
  prod('Y', null, [{ endereco: 'A-01-03-02', qtd: 1 }, { endereco: 'A-01-05-01', qtd: 1 }]),
  /* a da outra empresa no mesmo palete do 02 (carimbada): soma na estrutura */
  prod('W', 3, [{ endereco: 'A-01-02-01', qtd: 100 }, { endereco: 'A-01-06-01', qtd: 210 }], { empresa: 'good', empresa_nome: 'GOOD' }),
  prod('Z', 2, [{ endereco: 'A-02-02-01', qtd: 20 }, { endereco: 'A-02-02-02', qtd: 6 }, { endereco: 'A-02-03-01', qtd: 10 }, { endereco: 'B-01-01-01', qtd: 1 }, { endereco: 'A-01-06-02', qtd: 1 }, { endereco: 'A-01-07-01', qtd: 1 }])];
const ix = INV.indexar(produtos);
const r = PS.analisar(ruas, ix);
const nv = (n) => r.niveis.find((g) => g.nivel === n);
/* 02: X 101×10 + W 100×3 (as duas empresas) = 1.310 > 1.300 */
assert.deepStrictEqual(nv(2), { nivel: 2, limite: 1300, maior: 1310, onde: 'A-01-02-01', completo: true, acima: 1, perto: 0, sem_saber: 0, contadas: 1 });
/* 03: X 80×10 = 800 + Y sem peso → pelo menos 800 (89% de 900): o maior é um mínimo (Codex #1434) e o incompleto não entra no perto */
assert.deepStrictEqual(nv(3), { nivel: 3, limite: 900, maior: 800, onde: 'A-01-03-02', completo: false, acima: 0, perto: 0, sem_saber: 1, contadas: 1 });
/* 04: 720 de 800 = 90%: perto */
assert.deepStrictEqual([nv(4).maior, nv(4).perto, nv(4).acima], [720, 1, 0]);
/* 05: só o Y sem peso: pelo menos 0 · 06 (chapa, um palete): W 210×3 = 630 > 600 */
assert.deepStrictEqual([nv(5).maior, nv(5).completo, nv(5).sem_saber, nv(6).maior, nv(6).acima], [0, false, 1, 630, 1]);
/* a bandeja A-02 nível 02: 20×2 + 6×2 = 52 > 50 (as posições somadas); a do 03: 20 */
assert.deepStrictEqual(r.bandeja, { limite: 50, maior: 52, onde: 'A-02-02', completo: true, acima: 1, perto: 0, sem_saber: 0, contadas: 2 });
assert.deepStrictEqual(r.acima.map((x) => [x.codigo, x.kg, x.limite, x.tipo]), [['A-02-02', 52, 50, 'bandeja'], ['A-01-02-01', 1310, 1300, 'palete'], ['A-01-06-01', 630, 600, 'palete']].sort((a, b) => b[1] / b[2] - a[1] / a[2]),
  'acima: do que mais passou (%) pro que menos');
assert.deepStrictEqual(r.perto.map((x) => x.codigo), ['A-01-04-01']);
/* fora da planta: o prédio B-01 que não existe, o 02 do nível em chapa e o nível 07 que o A-01 não tem */
assert.strictEqual(r.fora_da_planta, 3);
assert.strictEqual(r.sem_dado, 0);
/* o mínimo que já passou do limite: acima, com o "pelo menos" */
{ const ix2 = INV.indexar([prod('X', 10, [{ endereco: 'A-01-03-01', qtd: 95 }]), prod('Y', null, [{ endereco: 'A-01-03-01', qtd: 2 }])]);
  const r2 = PS.analisar(ruas, ix2);
  assert.deepStrictEqual([r2.niveis[0].maior, r2.niveis[0].completo, r2.niveis[0].acima, r2.acima[0].completo], [950, false, 1, false]); }
/* os pesos que não leram (sem o campo): não se sabe, contado */
{ const ix3 = INV.indexar([prod('X', undefined, [{ endereco: 'A-01-02-01', qtd: 85 }])]);
  const r3 = PS.analisar(ruas, ix3);
  assert.deepStrictEqual([r3.niveis[0].maior, r3.niveis[0].sem_saber, r3.sem_dado, r3.acima.length], [null, 1, 1, 0]); }
/* Codex #1434: um de 950 inteiro e outro de 910 sabidos + sem peso (já acima): o maior é "pelo menos 900", e o que tem sem peso conta */
{ const ix4 = INV.indexar([prod('X', 10, [{ endereco: 'A-01-03-01', qtd: 95 }, { endereco: 'A-01-03-02', qtd: 91 }]), prod('Y', null, [{ endereco: 'A-01-03-02', qtd: 1 }]),
    prod('V', undefined, [{ endereco: 'A-01-04-01', qtd: 1 }]), prod('U', 10, [{ endereco: 'A-01-04-02', qtd: 30 }])]);
  const r4 = PS.analisar(ruas, ix4), g3 = r4.niveis.find((g) => g.nivel === 3), g4 = r4.niveis.find((g) => g.nivel === 4);
  assert.deepStrictEqual([g3.maior, g3.onde, g3.completo, g3.sem_saber, g3.acima], [950, 'A-01-03-01', false, 1, 2]);
  assert.ok(PS.tabelaHtml(r4).includes('<b>pelo menos 950 kg</b><small>A-01-03-01 · 1 sem saber</small>'));
  assert.deepStrictEqual([g4.maior, g4.completo, g4.sem_saber], [300, false, 1], 'o de peso que não leu também deixa o maior como mínimo'); }
/* Codex #1434: o limite com o peso sem arredondar — 50,04 kg na bandeja passou dos 50 (e aparece com as casas, nunca "100%") */
{ const ix5 = INV.indexar([prod('Z', 0.01, [{ endereco: 'A-02-01-01', qtd: 5004 }])]);
  const r5 = PS.analisar(ruas, ix5);
  assert.deepStrictEqual([r5.bandeja.acima, r5.perto.length], [1, 0]);
  assert.ok(PS.acimaHtml(r5, '/g').includes('A-02-01 (bandeja) — <b>50,04 kg</b> de 50 kg (>100%)'), PS.acimaHtml(r5, '/g')); }
/* a outra empresa que não carregou, sem planta, sem índice: nada */
assert.deepStrictEqual([PS.analisar(ruas, ix, { falta: 'GOOD' }), PS.analisar(null, ix), PS.analisar(ruas, null)], [null, null, null]);

/* ═══ D ═══ */
const t = PS.tabelaHtml(r);
assert.ok(t.includes('<td>Nível 02<small>palete</small></td><td><b>1.310 kg</b><small>A-01-02-01</small></td><td>1.300 kg</td><td class="pw-acima">1</td>'), t);
assert.ok(t.includes('<td>Nível 03<small>palete</small></td><td><b>pelo menos 800 kg</b><small>A-01-03-02 · 1 sem saber</small></td><td>900 kg</td><td>0</td>'), t);
assert.ok(t.includes('<td>Bandeja<small>estante</small></td>') && t.includes('<b>52 kg</b><small>A-02-02</small>'));
assert.ok(!t.includes('nível 01'), 'o chão não tem limite: fora da tabela');
assert.strictEqual(PS.tabelaHtml(null), '');
const l = PS.acimaHtml(r, '/girassol');
assert.ok(l.includes('<h3>⛔ Acima do limite</h3>') && l.includes('<a href="/girassol/localizacao?pos=A-01-02-01">A-01-02-01</a> — <b>1.310 kg</b> de 1.300 kg (101%)'), l);
assert.ok(l.includes('A-02-02 (bandeja) — <b>52 kg</b> de 50 kg (104%)') && l.includes('<h3>🟠 Perto do limite (mais de 85%)</h3>'));
assert.ok(PS.acimaHtml({ acima: [], perto: [] }, '/g').includes('Nenhum palete nem bandeja acima de 85%'));
const ix2 = INV.indexar([prod('X', 10, [{ endereco: 'A-01-03-01', qtd: 95 }]), prod('Y', null, [{ endereco: 'A-01-03-01', qtd: 2 }])]);
assert.ok(PS.acimaHtml(PS.analisar(ruas, ix2), '/g').includes('<b>pelo menos 950 kg</b> de 900 kg (106%) · 1 produto sem peso'));
assert.ok(PS.tabelaHtml(PS.analisar(ruas, ix2)).includes('<b>pelo menos 950 kg</b><small>A-01-03-01 · 1 sem saber</small>'), 'na tabela também: o mínimo que passou');
const n = PS.notasHtml(r, {});
assert.ok(n.includes('2 paletes ou bandejas têm produto sem peso') && n.includes('3 posições contadas não estão na planta') && n.includes('o nível 02 até 1.300 kg, o 03 até 900 kg, o 04 até 800 kg, o 05 até 700 kg e do 06 pra cima até 600 kg'), n);
assert.ok(PS.notasHtml(null, { falta: 'GOOD', pesosErro: 'os pesos não leram' }).includes('O estoque contado da GOOD não carregou') && PS.notasHtml(null, { pesosErro: '<x>' }).includes('⚖️ &lt;x&gt;'));
/* a tela: a peça entra, a aba existe, o desenho usa a conta das duas empresas (o índice de todos, não o da escolhida) */
const T = require('../lib/checkout/painel/relatorios-galpao');
const tela = T.renderizar({ LOGO: 'l', PREFIXO: '/girassol', NOME: 'G' });
assert.ok(tela.includes('raiz.RelatorioPeso = api') && tela.includes('id="relPeso"') && tela.includes("PSO = window.RelatorioPeso"));
assert.ok(require('../lib/checkout/painel/relatorio-saidas-galpao').relatoriosHtml('peso').includes('data-rel="peso" aria-selected="true">⚖️ Peso</button>'));
const modelo = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'relatorios-galpao.html'), 'utf8');
assert.ok(modelo.includes('PSO.analisar(ruas, indice, { falta: faltaEstoque, limites: L })'), 'a conta é das duas empresas (o índice de todos) e não se diz sem a outra');
assert.ok(modelo.includes("$('relPeso').hidden = aberto !== 'peso';") && modelo.includes("if (aberto === 'peso') desenharPeso();"));

console.log('ok — ⚖️ o peso contra os limites do dono: o maior palete de cada nível (02 até 1.300, 03 até 900, 04 até 800, 05 até 700, 06+ até 600) e a maior bandeja (50), as duas empresas juntas; o sem peso é um mínimo; o que não se sabe fica dito; a lista do que passou e do que está perto');
