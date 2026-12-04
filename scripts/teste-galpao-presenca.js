'use strict';
/* scripts/teste-galpao-presenca.js — 👤 QUEM ESTÁ EM CADA POSIÇÃO DO GALPÃO AGORA (lib/galpao-presenca, 04/12/2026)
   O dono: "se o Lucas for contar o A-01-01-01 e tiver com a posição aberta, e o Adriano depois for tb contar essa posição,
   mostra pro Adriano q o Lucas tá lá". A rota (as duas empresas se vendo) está em scripts/teste-galpao-localizacao.js; a
   linha no card, em scripts/teste-galpao-inventario.js */
const assert = require('assert');
const P = require('../lib/galpao-presenca');

const T = Date.parse('2026-12-04T17:00:00Z');
const est = (quem, codigo, empresa, mais) => P.estou({ quem, codigo, empresa: empresa || 'girassol', agora: T + (mais || 0) }).outros;
const sit = (quem, codigo, empresa, mais) => P.estou({ quem, codigo, empresa: empresa || 'girassol', agora: T + (mais || 0) });

P._zerar();
/* o Lucas abre a posição: ninguém mais; o Adriano abre a mesma: o Lucas; o Lucas reavisa: o Adriano */
assert.deepStrictEqual(est('Lucas', 'a-01-01-01'), [], 'sozinho: ninguém mais');
assert.deepStrictEqual(est('Adriano', 'A-01-01-01', 'good', 30000), [{ quem: 'Lucas', ha_min: 0 }], 'o Adriano (da GOOD) vê o Lucas (da Girassol): o galpão é um só');
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'girassol', 100000), [{ quem: 'Adriano', ha_min: 1 }], 'o Lucas vê o Adriano, há quanto tempo ele chegou');
/* quem chegou antes vem primeiro; a mesma pessoa em dois aparelhos é uma só (o nome sem diferença de maiúscula) */
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 110000).map((x) => x.quem), ['Lucas', 'Adriano'], 'quem chegou antes primeiro');
assert.deepStrictEqual(est('LUCAS', 'A-01-01-01', 'girassol', 115000).map((x) => x.quem), ['Adriano', 'Bia'], 'o Lucas noutro aparelho não vê ele mesmo');
/* o mesmo nome noutra empresa é outra pessoa */
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'good', 118000).map((x) => x.quem), ['LUCAS', 'Adriano', 'Bia'], 'o Lucas da GOOD vê o Lucas da Girassol (com o nome do último aviso dele)');
P.sai({ quem: 'Lucas', empresa: 'good' });
est('Adriano', 'A-01-01-01', 'good', 140000);   /* (o reaviso do Adriano — a tela dele avisa a cada 45 s) */
/* reavisando na mesma posição, o "há quanto tempo" conta de quando chegou */
assert.deepStrictEqual(est('Adriano', 'A-01-01-01', 'good', 200000), [{ quem: 'LUCAS', ha_min: 3 }, { quem: 'Bia', ha_min: 1 }], 'o Lucas está lá desde o começo (o reaviso não zera); o Lucas da GOOD saiu');
/* uma posição por vez: abrir outra tira da anterior — e voltar conta de novo */
est('Lucas', 'A-01-01-02', 'girassol', 210000);
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 220000).map((x) => x.quem), ['Adriano'], 'o Lucas foi pra outra posição: saiu desta');
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'girassol', 230000).map((x) => x.quem + ':' + x.ha_min), ['Adriano:3', 'Bia:2'], 'voltou');
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 240000).map((x) => x.quem + ':' + x.ha_min), ['Adriano:3', 'Lucas:0'], 'voltou agora: conta de novo (e vem depois de quem já estava)');
/* saiu (a tela avisou) */
P.sai({ quem: 'Adriano', empresa: 'good' });
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 250000).map((x) => x.quem), ['Lucas'], 'o Adriano saiu');
/* sem aviso por 2 min: sai sozinho (celular bloqueado, aba fechada) — com 2 min certinhos ainda está */
P._zerar();
est('Lucas', 'A-01-01-01', 'girassol', 0);
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', P.TTL_MS).map((x) => x.quem), ['Lucas'], 'com 2 min ainda está');
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', P.TTL_MS + 1), [], 'passou de 2 min sem avisar: saiu');
/* sem posição ou sem nome: nada (e não guarda) */
P._zerar();
assert.deepStrictEqual([est('', 'A-01-01-01'), est('Lucas', '  '), est('Bia', 'A-01-01-01')], [[], [], []], 'sem nome ou sem posição: nada guardado');
/* o nome comprido é cortado */
P._zerar();
est('L'.repeat(200), 'A-01-01-01');
assert.strictEqual(est('Bia', 'A-01-01-01')[0].quem.length, 60, 'nome de no máximo 60');
/* o teto da memória: quem passa dele não aparece (os de dentro continuam reavisando) */
P._zerar();
for (let i = 0; i < P.MAX_PESSOAS; i++) est('p' + i, 'A-01-01-01');
assert.strictEqual(est('fora', 'A-01-01-02').length, 0);
assert.ok(!est('p0', 'A-01-01-02').some((x) => x.quem === 'fora') && est('p1', 'A-01-01-02').some((x) => x.quem === 'p0'), 'passou do teto: não entra; quem já estava muda de posição');

/* ═══ 04/12 (2) — A POSSE: quem lança. O dono: "Ambos até conseguem ver ambos na posição, mas pra lançar, aí um tem q tirar o
   outro" ═══ */
P._zerar();
const pes = (quem, empresa, mais) => ({ quem, empresa: empresa || 'girassol', agora: T + (mais || 0) });
/* quem chega primeiro numa posição livre fica com ela; o segundo vê de quem é */
assert.deepStrictEqual(sit('Lucas', 'A-01-01-01'), { outros: [], dono: true, dono_quem: null, tirado_por: null, mudou_por: null }, 'o Lucas chegou primeiro: é dele');
assert.deepStrictEqual(sit('Adriano', 'A-01-01-01', 'good', 1000), { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null, mudou_por: null }, 'o Adriano vê que é do Lucas');
assert.deepStrictEqual(sit('Lucas', 'A-01-01-01', 'girassol', 2000).dono, true, 'o reaviso do Lucas não muda');
/* lançar nela: o Adriano esbarra no Lucas; o Lucas não esbarra em ninguém; posição livre (ninguém nela), ninguém */
assert.deepStrictEqual(P.ocupadas(['a-01-01-01', 'A-01-01-02', 'A-01-01-01'], pes('Adriano', 'good', 3000)), [{ codigo: 'A-01-01-01', quem: 'Lucas', empresa: 'girassol' }], 'o Adriano: a A-01-01-01 está com o Lucas (a A-01-01-02, livre)');
assert.deepStrictEqual(P.ocupadas(['A-01-01-01'], pes('lucas', 'girassol', 3000)), [], 'o Lucas: é dele');
/* o Adriano tira o Lucas: a posse passa pro Adriano; o Lucas recebe o aviso UMA vez e vê de quem ficou */
P.tomar(['A-01-01-01'], pes('Adriano', 'good', 4000));
assert.deepStrictEqual(P.ocupadas(['A-01-01-01'], pes('Adriano', 'good', 4000)), [], 'agora é do Adriano');
assert.deepStrictEqual(P.ocupadas(['A-01-01-01'], pes('Lucas', 'girassol', 4000)), [{ codigo: 'A-01-01-01', quem: 'Adriano', empresa: 'good' }], 'e o Lucas, pra lançar, tem que tirar o Adriano');
assert.deepStrictEqual(sit('Lucas', 'A-01-01-01', 'girassol', 5000), { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: 'Adriano', mudou_por: null }, 'o Lucas: o aviso de quem tirou ele');
assert.deepStrictEqual(sit('Lucas', 'A-01-01-01', 'girassol', 6000).tirado_por, null, 'o aviso, uma vez só');
assert.strictEqual(sit('Adriano', 'A-01-01-01', 'good', 7000).dono, true, 'o Adriano é o dono');
/* o Lucas tira de volta */
P.tomar(['A-01-01-01'], pes('Lucas', 'girassol', 8000));
assert.deepStrictEqual([sit('Adriano', 'A-01-01-01', 'good', 9000).tirado_por, sit('Lucas', 'A-01-01-01', 'girassol', 9000).dono], ['Lucas', true], 'tirou de volta');
/* quem está com a posse sai dela: fica de quem ficou (no próximo aviso) */
P.sai({ quem: 'Lucas', empresa: 'girassol' });
assert.deepStrictEqual(P.ocupadas(['A-01-01-01'], pes('Adriano', 'good', 10000)), [], 'o Lucas saiu: a posição está livre');
assert.strictEqual(sit('Adriano', 'A-01-01-01', 'good', 11000).dono, true, 'e fica com o Adriano, que está nela');
/* ir pra outra posição solta a de antes */
sit('Lucas', 'A-01-01-01', 'girassol', 12000);
sit('Adriano', 'A-01-01-02', 'good', 13000);
assert.deepStrictEqual([P.ocupadas(['A-01-01-01'], pes('Bia', 'girassol', 14000)), sit('Lucas', 'A-01-01-01', 'girassol', 14000).dono], [[], true], 'o Adriano foi pra outra: a de antes fica do Lucas');
/* sumiu por 2 min (celular bloqueado): solta */
assert.deepStrictEqual(P.ocupadas(['A-01-01-01'], pes('Bia', 'girassol', 14000 + P.TTL_MS + 1)), [], 'o Lucas sumiu por mais de 2 min: livre');
/* tirar pelo Mover da busca do produto (sem estar na posição): o dono recebe o aviso e a posição fica LIVRE — quem está
   nela pega de volta no próximo aviso dele (com o aviso de quem mexeu) */
P._zerar();
sit('Lucas', 'A-01-01-01', 'girassol', 0);
P.tomar(['A-01-01-01'], pes('Adriano', 'good', 1000));
assert.deepStrictEqual(sit('Lucas', 'A-01-01-01', 'girassol', 2000), { outros: [], dono: true, dono_quem: null, tirado_por: 'Adriano', mudou_por: null }, 'mexeu sem estar nela: o Lucas fica com ela de volta, sabendo quem mexeu');
/* o aviso é da posição: se a pessoa já foi pra outra, não aparece lá */
P.tomar(['A-01-01-01'], pes('Adriano', 'good', 3000));
assert.deepStrictEqual(sit('Lucas', 'A-01-01-02', 'girassol', 4000).tirado_por, null, 'foi pra outra posição: o aviso da de antes não aparece');
/* Codex #1130 — depois de GRAVAR: quem mais está nas posições fica sabendo que os números mudaram (uma vez); quem gravou
   não, quem está em outra posição não */
P._zerar();
sit('Lucas', 'A-01-01-01', 'girassol', 0); sit('Adriano', 'A-01-01-01', 'good', 1000); sit('Bia', 'A-01-01-02', 'girassol', 2000);
P.lancou(['A-01-01-01'], pes('Adriano', 'good', 3000));
assert.deepStrictEqual([sit('Lucas', 'A-01-01-01', 'girassol', 4000).mudou_por, sit('Lucas', 'A-01-01-01', 'girassol', 5000).mudou_por, sit('Adriano', 'A-01-01-01', 'good', 5000).mudou_por, sit('Bia', 'A-01-01-02', 'girassol', 5000).mudou_por],
  ['Adriano', null, null, null], 'o Lucas fica sabendo (uma vez); o Adriano (quem gravou) e a Bia (outra posição), não');
/* o aviso é da posição: foi pra outra antes de ler, não aparece lá */
P.lancou(['A-01-01-01'], pes('Adriano', 'good', 6000));
assert.strictEqual(sit('Lucas', 'A-01-01-02', 'girassol', 7000).mudou_por, null, 'foi pra outra posição: o aviso da de antes não aparece');
/* sem nome ou sem posição: a resposta vazia */
assert.deepStrictEqual(sit('', 'A-01-01-01'), { outros: [], dono: false, dono_quem: null, tirado_por: null, mudou_por: null });
P._zerar();
console.log('ok — 👤 quem está em cada posição: o outro aparece (das duas empresas), a pessoa não vê ela mesma, uma posição por vez, sai ao avisar e sozinha em 2 min, há quanto tempo chegou, o teto da memória; a posse (quem chega primeiro lança; o outro tira com aviso; sair ou sumir solta)');
