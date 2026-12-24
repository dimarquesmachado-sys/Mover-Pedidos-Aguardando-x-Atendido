'use strict';
/* scripts/teste-galpao-relatorio-planta.js — 13/12/2026 · 📊 Relatórios do WMS: O MAPA NA PLANTA DO GALPÃO (as peças puras).
   O dono, com o print do mapa de calor em fileiras: "Aqui me da um mapinha igual da planta pra ficar.facil tb d entender."

   Roda o código de PRODUÇÃO: lib/checkout/painel/relatorio-planta-galpao com o DESENHO DE VERDADE (planta-galpao.html) e a planta de
   verdade (lib/galpao-planta); o `pintaPlanta` do 🔥 (relatorio-saidas-galpao) e o do 📦 (relatorio-estoque-galpao); e quem monta a
   página (relatorios-galpao). A tela rodando está em scripts/teste-galpao-relatorios-tela.js.
     A  o desenho: um retângulo por prédio e por rua da planta (dentro da moldura, nenhum em cima do outro), o fundo sem os botões
        dele, e o desenho estragado ESTOURA (mapa pela metade não vai pra tela)
     B  o tamanho: a escala (a largura do quadro, o teto de altura, o zoom escolhido) e o recorte na moldura
     C  a letra: no tamanho da tela; o que CABE escrito num quadrinho (o valor nunca sai cortado)
     D  os botões: o tom, o número, o título, o marcado, o toque; o prédio fora da planta de agora riscado; a rua com lugar pra letra
     E  o que o painel acrescentou e ainda não está no desenho: a fila embaixo
     F  como ver o mapa: planta | ruas
     G  quem pinta: o 🔥 (o mesmo tom, número e título do mapa em fileiras) e o 📦 (o marcado, a rua inteira / em parte)
     H  a página montada: o fundo uma vez, os retângulos no script
     I  (13/12, o 🚶 caminho) as SETAS de uma rua pra outra: de beira a beira, a curva pro lado esquerdo, a ponta, a grossura, a ordem,
        os números que não ficam um em cima do outro; o que não é seta
     J  quem pinta o 🚶 (relatorio-caminho-galpao › pintaPlanta): as 12 mais feitas, as de uma rua, a escolhida; igual ao quadro; a
        legenda (o que ficou de fora é dito) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const PL = require('../lib/checkout/painel/relatorio-planta-galpao');
const SAI = require('../lib/checkout/painel/relatorio-saidas-galpao');
const REL = require('../lib/checkout/painel/relatorio-estoque-galpao');
const T = require('../lib/checkout/painel/relatorios-galpao');
const P = require('../lib/galpao-planta');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const desenho = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8');
const ruas = P.ruas();
const todos = REL.prediosDaPlanta(ruas).map((p) => p.codigo);

/* ═══ A — o desenho ═══ */
const geo = PL.geometria(desenho);
{
  assert.deepStrictEqual(geo.moldura, [48, 128, 1146, 947], 'o retângulo do galpão dentro do desenho (o resto é margem)');
  assert.deepStrictEqual(geo.predios.map((p) => p[0]).sort(), todos.slice().sort(), 'um retângulo por prédio da planta — nem a mais, nem a menos');
  assert.deepStrictEqual(geo.ruas.map((r) => r[0]).sort(), ruas.map((r) => r.rua).sort(), 'e um por rua');
  assert.deepStrictEqual([geo.predios.length, geo.ruas.length], [137, 14]);   /* (22/12: + o C-00, o palete no chão antes do C-01) */
  assert.deepStrictEqual(geo.predios.filter((p) => p[0] === 'A-01')[0], ['A-01', 766, 286, 55, 62], 'o prédio com o lugar e o tamanho que o desenho deu (px do desenho)');
  assert.deepStrictEqual(geo.ruas.filter((r) => r[0] === 'G')[0], ['G', 1089, 179, 50, 16]);
  const [mx, my, mw, mh] = geo.moldura;
  for (const p of geo.predios.concat(geo.ruas)) {
    assert.ok(p.length === 5 && p.slice(1).every((n) => typeof n === 'number' && isFinite(n)) && p[3] > 0 && p[4] > 0, p[0] + ': com tamanho');
    assert.ok(p[1] >= mx && p[2] >= my && p[1] + p[3] <= mx + mw && p[2] + p[4] <= my + mh, p[0] + ': dentro da moldura (fora dela o mapinha corta)');
  }
  /* nenhum botão em cima do outro (o de baixo não receberia o toque) */
  const todosRet = geo.predios.concat(geo.ruas);
  for (let i = 0; i < todosRet.length; i++) for (let j = i + 1; j < todosRet.length; j++) {
    const a = todosRet[i], b = todosRet[j];
    assert.ok(!(Math.min(a[1] + a[3], b[1] + b[3]) > Math.max(a[1], b[1]) && Math.min(a[2] + a[4], b[2] + b[4]) > Math.max(a[2], b[2])), a[0] + ' em cima de ' + b[0]);
  }
  /* o FUNDO: o desenho sem os botões dele, com nome pra tela achar e a camada dos botões daqui por último (fica por cima) */
  const fundo = PL.fundo(desenho);
  assert.ok(!/<button\b/.test(fundo), 'nenhum botão do desenho sobra (os da tela é que respondem)');
  assert.deepStrictEqual([fundo.split(PL.CAMADA).length, fundo.split('id="plantaDesenho"').length, fundo.split('id="plantaBotoes"').length], [2, 2, 2], 'a camada e o nome do desenho, uma vez cada');
  assert.ok(fundo.endsWith(PL.CAMADA + '</div>\n') && PL.CAMADA === '<div class="pl-botoes" id="plantaBotoes"></div>', 'a camada é a última coisa DENTRO do desenho (encolhe junto com ele)');
  assert.ok(fundo.includes('<div class="pl-desenho" id="plantaDesenho" style="width: 1587px; height: 1123px;') && fundo.includes('data-moldura="48 128 1146 947"'));
  assert.strictEqual((fundo.match(/ data-rotulo="/g) || []).length, (desenho.match(/ data-rotulo="/g) || []).length, 'o resto do desenho fica como é (os rótulos, as setas, as paredes)');
  assert.strictEqual(fundo.length, desenho.length - (desenho.match(/<button [^>]*><\/button>\n/g) || []).join('').length + ' id="plantaDesenho"'.length + PL.CAMADA.length, 'só saem os botões; só entram o nome e a camada');
  assert.ok(!/<\/?script|\{\{/i.test(fundo), 'nada que feche o script ou pareça marcador');
  /* o desenho que não dá pra ler ESTOURA — na geometria e no fundo */
  const ruim = [
    [desenho.replace('data-moldura="48 128 1146 947"', ''), /veio sem a moldura do galpão/],
    [desenho.replace('data-moldura="48 128 1146 947"', 'data-moldura="48 128 0 947"'), /a moldura do galpão veio sem tamanho/],
    [desenho.replace('data-moldura="48 128 1146 947"', 'data-moldura="48 128 1146 0"'), /a moldura do galpão veio sem tamanho/],
    [desenho.replace(/<button type="button" class="pl" [^>]*><\/button>\n/g, ''), /veio sem nenhum prédio/],
    [desenho.replace('class="pl" data-predio="A-01" aria-label="A-01" aria-pressed="false" style="left: 766px;', 'class="pl" data-predio="A-01" aria-label="A-01" aria-pressed="false" style="top: 1px; left: 766px;'), /tem botão que não deu pra ler/],
    [desenho.replace('</div>\n', '<button type="button" class="outro"></button></div>\n'), /tem botão que não deu pra ler/],
    [desenho.replace('data-predio="A-03"', 'data-predio="A-01"'), /A-01 está duas vezes no desenho/],
    [desenho.replace('class="pl" data-predio="A-01"', 'class="pl" data-grupo="A:todos"'), /fora do formato \(A\)/],
    [desenho.replace('class="pl" data-predio="A-01"', 'class="pl-rua" data-predio="A-01"'), /fora do formato \(A-01\)/],
    [desenho.replace('class="pl" data-predio="A-01"', 'class="pl" data-predio="A"'), /fora do formato \(A\)/],
    [desenho.replace('class="pl" data-predio="A-01"', 'class="pl" data-grupo="A-01"'), /fora do formato \(A-01\)/],
    [desenho.replace('class="pl" data-predio="A-01"', 'class="pl" data-predio="A-01:todos"'), /fora do formato \(A-01\)/],
    [desenho.replace('class="pl-rua" data-grupo="A:todos"', 'class="pl-rua" data-grupo="A"'), /fora do formato \(A\)/],
    ['', /veio sem a moldura do galpão/], [null, /veio sem a moldura do galpão/],
  ];
  ruim.forEach(([h, erro], i) => {
    assert.notStrictEqual(h, desenho, 'o caso ' + i + ' mudou o desenho');
    assert.throws(() => PL.geometria(h), erro, 'geometria, caso ' + i);
    assert.throws(() => PL.fundo(h), erro, 'fundo, caso ' + i);
  });
  assert.throws(() => PL.fundo(desenho.replace('<div class="pl-desenho"', '<section class="pl-desenho"')), /não achei onde o desenho abre e fecha/, 'o desenho sem o <div> dele');
}

/* ═══ B — o tamanho ═══ */
{
  /* sem escolha: o galpão INTEIRO na largura do quadro (o mapinha) */
  assert.deepStrictEqual(PL.escala(340, geo, null), { k: 340 / 1146, caber: 340 / 1146, largura: 340, altura: Math.round(947 * 340 / 1146) });
  assert.deepStrictEqual(PL.escala(340, geo, null).altura, 281);
  for (const z of [undefined, 'inteira', NaN, Infinity, '0.8', {}]) assert.strictEqual(PL.escala(340, geo, z).k, 340 / 1146, 'sem número escolhido: inteira (' + String(z) + ')');
  /* o teto de altura (a tela larga de uma coluna só): o que apertar mais manda; 0 = sem teto */
  assert.deepStrictEqual(PL.escala(1000, geo, null, 500), { k: 500 / 947, caber: 500 / 947, largura: Math.round(1146 * 500 / 947), altura: 500 });
  assert.strictEqual(PL.escala(340, geo, null, 500).k, 340 / 1146, 'a largura aperta mais que a altura');
  assert.strictEqual(PL.escala(1000, geo, null, 0).k, 1000 / 1146);
  assert.strictEqual(PL.escala(1000, geo, null, -5).k, 1000 / 1146);
  assert.strictEqual(PL.ZOOM_MAX, 1.6);
  assert.deepStrictEqual([PL.escala(5000, geo, null).k, PL.escala(5000, geo, null, 9000).k], [1.6, 1.6], 'nunca maior que o máximo, por mais tela que sobre');
  /* o zoom escolhido: entre o "inteira" e o máximo */
  assert.deepStrictEqual([PL.escala(340, geo, 0.8).k, PL.escala(340, geo, 0.8).caber, PL.escala(340, geo, 0.8).largura, PL.escala(340, geo, 0.8).altura], [0.8, 340 / 1146, 917, 758]);
  assert.deepStrictEqual([PL.escala(340, geo, 0.1).k, PL.escala(340, geo, 9).k, PL.escala(340, geo, 1.6).k], [340 / 1146, 1.6, 1.6]);
  /* o quadro fora da tela (o relatório fechado), ou sem o desenho: nada a fazer */
  for (const l of [0, -3, undefined, null, NaN]) assert.strictEqual(PL.escala(l, geo, null), null, 'largura ' + String(l));
  assert.deepStrictEqual([PL.escala(340, null, null), PL.escala(340, {}, null), PL.escala(340, { moldura: [0, 0, 0, 10] }, null), PL.escala(340, { moldura: [0, 0, 10, 0] }, null)], [null, null, null, null]);
  assert.strictEqual(PL.transformacao(geo, 0.5), 'scale(0.5) translate(-48px,-128px)', 'o desenho recortado na moldura do galpão');
}

/* ═══ C — a letra ═══ */
{
  assert.deepStrictEqual([0.1, 0.28, 0.6, 0.65, 0.75, 0.86, 1, 1.6].map(PL.letra), [8, 8, 8, 9, 11, 12, 12, 12], 'a letra do mapa em px da TELA: 8 no mapinha, cresce com o zoom até 12');
  assert.strictEqual(PL.LETRA_MIN, 7);
  const perto = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(perto(PL.largura('125'), 1.86) && perto(PL.largura('1,2k'), 2.18) && perto(PL.largura('1.250'), 2.8) && PL.largura('') === 0 && PL.largura(null) === 0 && perto(PL.largura(7), 0.62), 'o algarismo 0,62 da letra; a vírgula e o ponto, 0,32');
  /* quantas linhas cabem e quanto de largura as letras têm */
  const c = PL.cabe(56, 56, 0.279, 8);
  assert.ok(c.linhas === 1 && perto(c.largura, (56 * 0.279 - 2) / 8));
  assert.deepStrictEqual([PL.cabe(56, 56, 0.36, 8).linhas, PL.cabe(31, 30, 0.279, 8).linhas, PL.cabe(31, 30, 0.279, 7).linhas, PL.cabe(31, 30, 0.36, 7).linhas, PL.cabe(56, 80, 1.6, 12).linhas], [2, 0, 0, 1, 9]);
  assert.deepStrictEqual(PL.cabe(2, 2, 0.1, 8), { linhas: 0, largura: 0 }, 'o quadrinho menor que a folga: nada (nunca negativo)');
  /* O QUE VAI ESCRITO. No mapinha do celular (k = 0,279), o prédio do salão (56 × 56 → 15,6 px): só o valor */
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', '10'), { num: '', valor: '10', fs: 8 });
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', '125'), { num: '', valor: '125', fs: 7 }, 'o valor que não cabe na letra do mapa vai na menor');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', '1,2k'), { num: '', valor: '', fs: 8 }, 'nem na menor: NADA escrito (a cor diz) — nunca o valor cortado');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', ''), { num: '', valor: '', fs: 8 }, 'sem valor: o quadrinho fica só com a cor');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', '', true), { num: '06', valor: '', fs: 8 }, 'o mapa de marcar não tem valor: o número do prédio');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', '10', true), { num: '', valor: '10', fs: 8 }, 'com valor, é o valor');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, '06', null), { num: '', valor: '', fs: 8 });
  assert.deepStrictEqual(PL.escrito(56, 56, 0.279, null, '', true), { num: '', valor: '', fs: 8 });
  /* a estante (31 × 30 → 8,6 px): no celular só a cor; no notebook (k = 0,36) o valor na letra menor */
  assert.deepStrictEqual([PL.escrito(31, 30, 0.279, '02', '10'), PL.escrito(31, 30, 0.279, '02', '', true)], [{ num: '', valor: '', fs: 8 }, { num: '', valor: '', fs: 8 }]);
  assert.deepStrictEqual([PL.escrito(31, 30, 0.36, '02', '10'), PL.escrito(31, 30, 0.36, '02', '125'), PL.escrito(31, 30, 0.36, '02', '', true)], [{ num: '', valor: '10', fs: 7 }, { num: '', valor: '', fs: 8 }, { num: '02', valor: '', fs: 7 }]);
  /* com 2 linhas (o notebook; o prédio alto da Rua J no celular): o número do prédio em cima e o valor embaixo */
  assert.deepStrictEqual([PL.escrito(56, 56, 0.36, '06', '10'), PL.escrito(56, 56, 0.36, '06', '125'), PL.escrito(56, 56, 0.36, '06', '1,2k')], [{ num: '06', valor: '10', fs: 8 }, { num: '06', valor: '125', fs: 8 }, { num: '06', valor: '1,2k', fs: 8 }]);
  assert.deepStrictEqual(PL.escrito(44, 72, 0.279, '15', '3'), { num: '15', valor: '3', fs: 8 });
  assert.deepStrictEqual(PL.escrito(56, 56, 0.36, '06', ''), { num: '', valor: '', fs: 8 }, '2 linhas sem valor: nada (o número sozinho é só do mapa de marcar)');
  assert.deepStrictEqual(PL.escrito(56, 56, 0.36, '06', '', true), { num: '06', valor: '', fs: 8 });
  /* 2 linhas de altura, mas o valor é mais largo que o quadrinho nas duas letras: nada */
  assert.deepStrictEqual(PL.escrito(20, 80, 0.36, '06', '12,5k'), { num: '', valor: '', fs: 8 });
  /* 2 linhas de altura, o número do prédio cabe e o VALOR não (nem na letra menor): nada — o número do prédio não vai sozinho no lugar do valor */
  assert.deepStrictEqual([PL.escrito(40, 80, 0.36, '06', '125'), PL.escrito(40, 80, 0.36, '06', '99')], [{ num: '', valor: '', fs: 8 }, { num: '06', valor: '99', fs: 8 }]);
  /* 2 linhas de altura e o NÚMERO DO PRÉDIO é que não cabe: só o valor */
  assert.deepStrictEqual(PL.escrito(20, 80, 0.36, '106', '7'), { num: '', valor: '7', fs: 8 });
  /* largura sobrando e altura que não dá uma linha: nada; a altura que só dá a linha na letra menor: nela */
  assert.deepStrictEqual([PL.escrito(60, 20, 0.3, '06', '10'), PL.escrito(60, 30, 0.34, '06', '10'), PL.escrito(60, 30, 0.34, '06', '', true)], [{ num: '', valor: '', fs: 8 }, { num: '', valor: '10', fs: 7 }, { num: '06', valor: '', fs: 7 }]);
  /* com o zoom a letra cresce junto */
  assert.deepStrictEqual(PL.escrito(56, 56, 1, '06', '1.250'), { num: '06', valor: '1.250', fs: 12 });
}

/* ═══ D — os botões ═══ */
const GEO_T = { moldura: [0, 0, 200, 120], predios: [['A-01', 10, 10, 56, 56], ['A-02', 70, 10, 56, 56], ['A-03', 130, 10, 56, 56], ['G-01', 10, 80, 31, 30]], ruas: [['A', 10, 70, 150, 44], ['G', 130, 90, 50, 16], ['Z', 0, 0, 5, 5]] };
{
  const pinta = { atributoPredio: 'data-filtro-predio', atributoRua: 'data-filtro-rua',
    predio: (c) => (c === 'A-03' ? null : { tom: c === 'A-01' ? 5 : c === 'G-01' ? 2 : 0, valor: c === 'A-01' ? '125' : c === 'A-02' ? '4' : c === 'G-01' ? '9' : '', titulo: c + ': "x" <y>', marcado: c === 'A-02' }),
    rua: (r) => (r === 'Z' ? null : { titulo: 'Rua ' + r + ' & cia', marcado: r === 'G' }) };
  const h = PL.botoesHtml(GEO_T, 0.279, pinta);
  assert.strictEqual(h, '<div class="pl-camada" style="font-size:calc(8px / var(--k))">' +
    '<button type="button" class="pl q5" data-filtro-predio="A-01" aria-pressed="false" aria-label="A-01: &quot;x&quot; &lt;y&gt;" title="A-01: &quot;x&quot; &lt;y&gt;" style="left:10px;top:10px;width:56px;height:56px;font-size:calc(7px / var(--k))"><small>125</small></button>' +
    '<button type="button" class="pl q0" data-filtro-predio="A-02" aria-pressed="true" aria-label="A-02: &quot;x&quot; &lt;y&gt;" title="A-02: &quot;x&quot; &lt;y&gt;" style="left:70px;top:10px;width:56px;height:56px"><small>4</small></button>' +
    '<button type="button" class="pl fora" disabled aria-label="A-03: não está mais na planta do galpão" title="A-03: não está mais na planta do galpão" style="left:130px;top:10px;width:56px;height:56px"></button>' +
    '<button type="button" class="pl q2" data-filtro-predio="G-01" aria-pressed="false" aria-label="G-01: &quot;x&quot; &lt;y&gt;" title="G-01: &quot;x&quot; &lt;y&gt;" style="left:10px;top:80px;width:31px;height:30px"></button>' +
    '<button type="button" class="pl-rua" data-filtro-rua="A" aria-pressed="false" aria-label="Rua A &amp; cia" title="Rua A &amp; cia" style="left:10px;top:70px;width:150px;height:44px">A</button>' +
    '<button type="button" class="pl-rua" data-filtro-rua="G" aria-pressed="true" aria-label="Rua G &amp; cia" title="Rua G &amp; cia" style="left:130px;top:80.08px;width:50px;height:35.84px">G</button>' +
    '</div>',
    'o tom, o valor (só onde cabe — a estante de 8 px fica só com a cor), o título escapado, o marcado; o prédio que saiu da planta riscado e sem toque; a rua que saiu, sem botão; a faixa baixa da rua cresce do meio até caber a letra');
  /* no notebook (k = 0,36) cabem as 2 linhas; a letra continua dividida pela escala DA TELA (--k), não por um número fixo */
  const n = PL.botoesHtml(GEO_T, 0.36, pinta);
  assert.ok(n.includes('data-filtro-predio="A-01" aria-pressed="false" aria-label="A-01: &quot;x&quot; &lt;y&gt;" title="A-01: &quot;x&quot; &lt;y&gt;" style="left:10px;top:10px;width:56px;height:56px"><b>01</b><small>125</small></button>') &&
    n.includes('style="left:10px;top:80px;width:31px;height:30px;font-size:calc(7px / var(--k))"><small>9</small></button>') && n.startsWith('<div class="pl-camada" style="font-size:calc(8px / var(--k))">'));
  assert.ok(PL.botoesHtml(GEO_T, 1, pinta).startsWith('<div class="pl-camada" style="font-size:calc(12px / var(--k))">') && PL.botoesHtml(GEO_T, 1, pinta).includes('width:50px;height:16px">G</button>'), 'com o zoom a letra cresce e a faixa da rua já tem lugar (fica do tamanho do desenho)');
  /* a rua estreita cresce pros lados também (a letra tem largura) */
  assert.ok(PL.botoesHtml({ moldura: [0, 0, 100, 100], predios: [['A-01', 0, 0, 10, 10]], ruas: [['A', 50, 50, 10, 60]] }, 0.279, pinta).includes('style="left:36.36px;top:50px;width:37.28px;height:60px">A</button>'));
  /* o mapa de MARCAR: a classe, o número do prédio sozinho, o valor do atributo da rua, a rua em parte */
  const marca = PL.botoesHtml(GEO_T, 0.279, { classe: 'marca', numeroSozinho: true, atributoPredio: 'data-predio', atributoRua: 'data-grupo', valorRua: (r) => r + ':todos',
    predio: (c) => ({ tom: 0, valor: '', titulo: c, marcado: c === 'A-01' ? true : c === 'A-02' ? 'mixed' : 1 }), rua: (r) => ({ titulo: '', marcado: r === 'A' ? 'mixed' : r === 'G' ? 1 : false }) });
  assert.ok(marca.startsWith('<div class="pl-camada marca" style=') && marca.includes('<button type="button" class="pl q0" data-predio="A-01" aria-pressed="true" aria-label="A-01" title="A-01" style="left:10px;top:10px;width:56px;height:56px"><b>01</b></button>') &&
    marca.includes('data-predio="A-02" aria-pressed="false"') && marca.includes('data-predio="A-03" aria-pressed="false"') && marca.includes('style="left:10px;top:80px;width:31px;height:30px"></button>'), 'só o `true` marca o prédio');
  assert.ok(marca.includes('<button type="button" class="pl-rua" data-grupo="A:todos" aria-pressed="mixed" aria-label="Rua A" title="Rua A"') && marca.includes('data-grupo="G:todos" aria-pressed="false"') && marca.includes('data-grupo="Z:todos" aria-pressed="false"'),
    'a rua: toda (true), em parte (mixed) ou nada; sem título, o nome dela');
  /* o tom fora de 1 a 5 vira "sem tom"; o que vem quebrado não entra no nome da classe */
  const tons = (ts) => { let i = 0; return [...PL.botoesHtml({ moldura: [0, 0, 9, 9], predios: ts.map((_, k) => ['A-0' + k, k, 0, 1, 1]), ruas: [] }, 1, { predio: () => ({ tom: ts[i++], valor: '' }) }).matchAll(/class="pl q([^"]*)"/g)].map((m) => m[1]); };
  assert.deepStrictEqual(tons([0, 1, 5, 6, -1, 2.7, '3', null, undefined, 'x">']), ['0', '1', '5', '0', '0', '2', '3', '0', '0', '0']);
  /* sem dizer os atributos: data-predio e data-rua; a classe vai escapada */
  const padrao = PL.botoesHtml(GEO_T, 0.279, { classe: 'a"b', predio: () => ({}), rua: () => ({}) });
  assert.ok(padrao.startsWith('<div class="pl-camada a&quot;b" style=') && padrao.includes('class="pl q0" data-predio="A-01" aria-pressed="false" aria-label="A-01" title="A-01"') && padrao.includes('class="pl-rua" data-rua="A" aria-pressed="false" aria-label="Rua A" title="Rua A"'));
  /* o prédio sem valor fica SEM nada escrito (o número sozinho é só do mapa de marcar) */
  assert.ok(!/<b>|<small>/.test(PL.botoesHtml(GEO_T, 0.279, { predio: () => ({ valor: '' }), rua: () => null })) && /<b>01<\/b>/.test(PL.botoesHtml(GEO_T, 0.279, { numeroSozinho: true, predio: () => ({ valor: '' }), rua: () => null })) &&
    !/<b>/.test(PL.botoesHtml(GEO_T, 0.279, { numeroSozinho: 1, predio: () => ({ valor: '' }), rua: () => null })));
  /* sem quem pinte, ninguém está na planta: tudo riscado, nenhuma rua */
  assert.deepStrictEqual([(PL.botoesHtml(GEO_T, 0.279, {}).match(/class="pl fora" disabled/g) || []).length, (PL.botoesHtml(GEO_T, 0.279).match(/class="pl fora" disabled/g) || []).length, /pl-rua/.test(PL.botoesHtml(GEO_T, 0.279, {}))], [4, 4, false]);
  for (const [g, k] of [[null, 0.3], [GEO_T, 0], [GEO_T, -1], [GEO_T, NaN], [GEO_T, undefined]]) assert.strictEqual(PL.botoesHtml(g, k, pinta), '', 'sem o desenho ou sem a escala: nada');
  /* o DESENHO DE VERDADE no celular de 320 (o quadro com 278 px): todo prédio e toda rua da planta com o botão dele, nenhum riscado */
  const real = PL.botoesHtml(geo, 278 / 1146, { atributoPredio: 'data-filtro-predio', atributoRua: 'data-filtro-rua', predio: (c) => ({ tom: 3, valor: '88', titulo: c }), rua: (r) => ({ titulo: r }) });
  assert.deepStrictEqual([(real.match(/class="pl q3" data-filtro-predio="/g) || []).length, (real.match(/class="pl-rua" data-filtro-rua="/g) || []).length, /class="pl fora"/.test(real)], [137, 14, false]);
  assert.deepStrictEqual([...real.matchAll(/data-filtro-predio="([A-Z]+-\d\d)"/g)].map((m) => m[1]).sort(), todos.slice().sort());
}

/* ═══ E — o que o painel acrescentou e ainda não está no desenho ═══ */
{
  assert.deepStrictEqual(PL.foraDoDesenho(geo, ruas), { predios: [], ruas: [] }, 'a planta de hoje está toda no desenho');
  assert.strictEqual(PL.extrasHtml(geo, ruas, { predio: () => ({}), rua: () => ({}) }), '', 'nada fora: nenhuma fila');
  const mais = ruas.map((r) => (r.rua === 'A' ? Object.assign({}, r, { par: r.par.concat([{ codigo: 'A-22' }, { codigo: 'A-24' }]) }) : r)).concat([{ rua: 'P', impar: [{ codigo: 'P-01' }], par: [] }]);
  assert.deepStrictEqual(PL.foraDoDesenho(geo, mais), { predios: ['A-22', 'A-24', 'P-01'], ruas: ['P'] });
  assert.deepStrictEqual([PL.foraDoDesenho(null, [{ rua: 'P', impar: [{ codigo: 'P-01' }], par: [] }]), PL.foraDoDesenho(geo, null), PL.foraDoDesenho({}, [])], [{ predios: ['P-01'], ruas: ['P'] }, { predios: [], ruas: [] }, { predios: [], ruas: [] }]);
  const pinta = { atributoPredio: 'data-filtro-predio', atributoRua: 'data-filtro-rua',
    predio: (c) => (c === 'A-24' ? null : { tom: c === 'A-22' ? 4 : 0, valor: c === 'A-22' ? '1,2k' : '', titulo: c + ' <t>', marcado: c === 'P-01' }), rua: (r) => ({ titulo: 'Rua ' + r + ' "t"', marcado: false }) };
  assert.strictEqual(PL.extrasHtml(geo, mais, pinta), '<div class="pl-novos"><span>Ainda fora do desenho:</span>' +
    '<button type="button" class="pl-novo" data-filtro-rua="P" aria-pressed="false" title="Rua P &quot;t&quot;"><b>Rua P</b></button>' +
    '<button type="button" class="pl-novo q4" data-filtro-predio="A-22" aria-pressed="false" title="A-22 &lt;t&gt;"><b>A-22</b><small>1,2k</small></button>' +
    '<button type="button" class="pl-novo q0" data-filtro-predio="P-01" aria-pressed="true" title="P-01 &lt;t&gt;"><b>P-01</b></button></div>',
    'a rua e os prédios novos com o MESMO toque dos do desenho, o código inteiro e o valor inteiro (aqui cabe); o que quem pinta não conhece não entra');
  const marca = PL.extrasHtml(geo, mais, { classe: 'marca', atributoPredio: 'data-predio', atributoRua: 'data-grupo', valorRua: (r) => r + ':todos', predio: (c) => ({ marcado: c === 'A-22' }), rua: () => ({ marcado: 'mixed' }) });
  assert.ok(marca.startsWith('<div class="pl-novos marca"><span>') && marca.includes('<button type="button" class="pl-novo" data-grupo="P:todos" aria-pressed="mixed" title="Rua P"><b>Rua P</b></button>') &&
    marca.includes('<button type="button" class="pl-novo q0" data-predio="A-22" aria-pressed="true" title="A-22"><b>A-22</b></button>') && marca.includes('data-predio="A-24" aria-pressed="false"'));
  assert.ok(PL.extrasHtml(geo, mais, { predio: () => ({}), rua: () => ({}) }).includes('class="pl-novo" data-rua="P"') && PL.extrasHtml(geo, mais, { predio: () => ({}), rua: () => ({}) }).includes('class="pl-novo q0" data-predio="A-22"'), 'sem dizer os atributos: data-predio e data-rua');
  assert.deepStrictEqual([PL.extrasHtml(geo, mais, {}), PL.extrasHtml(geo, mais), PL.extrasHtml(geo, mais, { predio: () => null, rua: () => null })], ['', '', ''], 'ninguém pra pintar: nenhuma fila vazia');
  /* (Codex #1290) o prédio da fila leva o MESMO valor do toque que o do desenho: com `valorPredio` (no 🚶, a rua dele) o A-22 leva "A" — com
     o código, o 🚶 filtraria uma "rua A-22" que não existe e mostraria zero viagem */
  const daRua = { atributoPredio: 'data-onde-rua', valorPredio: (c) => c.split('-')[0], atributoRua: 'data-onde-rua', predio: (c) => (c === 'A-24' ? null : { titulo: c + ' t' }), rua: (r) => ({ titulo: 'Rua ' + r }) };
  assert.strictEqual(PL.extrasHtml(geo, mais, daRua), '<div class="pl-novos"><span>Ainda fora do desenho:</span>' +
    '<button type="button" class="pl-novo" data-onde-rua="P" aria-pressed="false" title="Rua P"><b>Rua P</b></button>' +
    '<button type="button" class="pl-novo q0" data-onde-rua="A" aria-pressed="false" title="A-22 t"><b>A-22</b></button>' +
    '<button type="button" class="pl-novo q0" data-onde-rua="P" aria-pressed="false" title="P-01 t"><b>P-01</b></button></div>');
  assert.ok(PL.botoesHtml(geo, 0.36, daRua).includes('class="pl q0" data-onde-rua="A" aria-pressed="false" aria-label="A-01 t"'), 'igual ao botão do desenho');
}

/* ═══ F — como ver o mapa ═══ */
{
  assert.deepStrictEqual(['ruas', 'planta', null, undefined, '', 'RUAS', 'x', 0, {}].map(PL.modoDe), ['ruas', 'planta', 'planta', 'planta', 'planta', 'planta', 'planta', 'planta', 'planta'], 'sem escolha (ou com outra coisa lembrada): a planta');
  assert.strictEqual(PL.modosHtml('planta'), '<button type="button" data-mapa="planta" aria-pressed="true" title="O galpão desenhado como na planta">🗺️ planta</button><button type="button" data-mapa="ruas" aria-pressed="false" title="As ruas em fileiras, uma embaixo da outra">☰ ruas</button>');
  assert.ok(PL.modosHtml('ruas').includes('data-mapa="planta" aria-pressed="false"') && PL.modosHtml('ruas').includes('data-mapa="ruas" aria-pressed="true"') && PL.modosHtml() === PL.modosHtml('planta') && PL.modosHtml('x') === PL.modosHtml('planta'));
}

/* ═══ G — quem pinta ═══ */
{
  /* o 🔥: o mesmo tom, o mesmo número e o mesmo título do mapa em fileiras (as mesmas saídas, as duas métricas, com e sem filtro) */
  const S = (sku, endereco, vezes, unidades) => ({ sku, nome: 'Nome ' + sku, endereco, vezes, unidades, ultima: '2026-12-13T12:00:00.000Z' });
  const resp = { ok: true, dias: 30, saidas: [S('KJ-1', 'D-01-01-01', 10, 120), S('KJ-1', 'D-03-01-01', 2, 10), S('GD-9', 'A-01-01-01', 5, 1500), S('KJ-8', 'D-01-02-01', 1, 40)], por_dia: [], listas: 1, sem_lista: 0, ignoradas: 0 };
  for (const [metrica, filtro] of [['vezes', null], ['unidades', null], ['vezes', { predio: 'D-01' }], ['unidades', { rua: 'A' }]]) {
    const rel = SAI.montar(ruas, resp, { metrica, filtro }), p = SAI.pintaPlanta(ruas, rel), fileiras = SAI.calorHtml(ruas, rel);
    assert.deepStrictEqual([p.atributoPredio, p.atributoRua, p.classe, p.numeroSozinho, p.valorRua], ['data-filtro-predio', 'data-filtro-rua', undefined, undefined, undefined], 'o toque é o do mapa em fileiras');
    for (const c of todos) {
      const d = p.predio(c), m = new RegExp('class="cl-p q(\\d)" data-filtro-predio="' + c + '" aria-pressed="(true|false)" title="([^"]*)"><b>\\d+</b><small>([^<]*)</small>').exec(fileiras);
      assert.ok(m, c + ' está nas fileiras');
      assert.deepStrictEqual([String(d.tom), String(d.marcado), REL.esc(d.titulo), d.valor], [m[1], m[2], m[3], m[4]], c + ' (' + metrica + ')');
    }
    for (const r of ruas) {
      const d = p.rua(r.rua), m = new RegExp('class="cl-letra" data-filtro-rua="' + r.rua + '" aria-pressed="(true|false)" title="([^"]*)">').exec(fileiras);
      assert.deepStrictEqual([String(d.marcado), d.titulo], [m[1], m[2]], 'a rua ' + r.rua);
    }
    assert.deepStrictEqual([p.predio('QQ-99'), p.predio('D-99'), p.rua('Z'), p.rua('')], [null, null, null, null], 'o que não está na planta de agora: null (o desenho risca)');
  }
  const pv = SAI.pintaPlanta(ruas, SAI.montar(ruas, resp, { metrica: 'vezes', filtro: { predio: 'D-01' } })), pu = SAI.pintaPlanta(ruas, SAI.montar(ruas, resp, { metrica: 'unidades', filtro: { rua: 'A' } }));
  assert.deepStrictEqual([pv.predio('D-01'), pv.predio('D-03'), pv.predio('A-03'), pv.rua('D')],
    [{ tom: 5, valor: '11', titulo: 'D-01: 11 saídas · 160 un.', marcado: true }, { tom: 3, valor: '2', titulo: 'D-03: 2 saídas · 10 un.', marcado: false }, { tom: 0, valor: '', titulo: 'A-03: nenhuma saída no período', marcado: false },
      { titulo: 'Rua D: 13 saídas · 170 un.', marcado: false }], 'o filtro marca o prédio; o mapa continua inteiro');
  assert.deepStrictEqual([pu.predio('A-01'), pu.predio('D-01').valor, pu.rua('A'), pu.rua('B')],
    [{ tom: 5, valor: '1,5k', titulo: 'A-01: 5 saídas · 1.500 un.', marcado: false }, '160', { titulo: 'Rua A: 5 saídas · 1.500 un.', marcado: true }, { titulo: 'Rua B: nenhuma saída no período', marcado: false }], 'por unidades: o número curto no quadrinho, o inteiro no título');
  assert.strictEqual(SAI.pintaPlanta(ruas, null), null, 'sem relatório, nada a pintar');
  assert.strictEqual(SAI.pintaPlanta(null, SAI.montar(ruas, resp, {})).predio('D-01'), null, 'sem a planta, nenhum prédio é dela');
  /* o 📦: o marcado; a rua inteira / em parte / nada — com o MESMO título das teclas das ruas */
  const sel = ['A-01', 'A-03'].concat(ruas.filter((r) => r.rua === 'J')[0].impar.concat(ruas.filter((r) => r.rua === 'J')[0].par).map((p) => p.codigo));
  const e = REL.pintaPlanta(ruas, sel), teclas = REL.atalhosHtml(ruas, sel);
  assert.deepStrictEqual([e.classe, e.numeroSozinho, e.atributoPredio, e.atributoRua, e.valorRua('A')], ['marca', true, 'data-predio', 'data-grupo', 'A:todos'], 'o toque é o do mapa em fileiras e o das teclas');
  assert.deepStrictEqual([e.predio('A-01'), e.predio('A-02'), e.predio('B-01'), e.predio('QQ-99')],
    [{ tom: 0, valor: '', titulo: 'A-01: 10 posições · marcado', marcado: true }, { tom: 0, valor: '', titulo: 'A-02: 12 posições', marcado: false }, { tom: 0, valor: '', titulo: 'B-01: 5 posições', marcado: false }, null]);
  for (const r of ruas) {
    const d = e.rua(r.rua), m = new RegExp('data-grupo="' + r.rua + ':todos" aria-pressed="(true|false|mixed)" title="([^"]*)"').exec(teclas);
    assert.deepStrictEqual([String(d.marcado), d.titulo], [m[1], m[2]], 'a rua ' + r.rua + ' como na tecla dela');
  }
  assert.deepStrictEqual([e.rua('A').marcado, e.rua('J').marcado, e.rua('B').marcado, e.rua('Z')], ['mixed', true, false, null]);
  assert.deepStrictEqual([REL.pintaPlanta(ruas, null).predio('A-01').marcado, REL.pintaPlanta(ruas).rua('A').marcado, REL.pintaPlanta(null, ['A-01']).predio('A-01'), REL.pintaPlanta(null, ['A-01']).rua('A')], [false, false, null, null]);
  assert.deepStrictEqual(REL.pintaPlanta([{ rua: 'V', impar: [], par: [] }, { rua: 'U', impar: [{ codigo: 'U-01', posicoes: 1 }], par: [] }], ['U-01']).rua('V'), { titulo: 'Rua V: 0 de 0 prédios marcados', marcado: false }, 'a rua sem prédio nunca fica "marcada"');
  assert.deepStrictEqual(REL.pintaPlanta([{ rua: 'U', impar: [{ codigo: 'U-01', posicoes: 1 }], par: [] }], ['U-01']).rua('U'), { titulo: 'Rua U: 1 de 1 prédio marcado', marcado: true });
  assert.strictEqual(REL.pintaPlanta([{ rua: 'U', impar: [{ codigo: 'U-01', posicoes: 1 }], par: [] }], []).predio('U-01').titulo, 'U-01: 1 posição');
  /* os dois pintando o desenho de verdade: os botões saem com o que cada um diz */
  const hS = PL.botoesHtml(geo, 0.36, pv), hE = PL.botoesHtml(geo, 0.36, e);
  assert.ok(hS.includes('class="pl q5" data-filtro-predio="D-01" aria-pressed="true" aria-label="D-01: 11 saídas · 160 un." title="D-01: 11 saídas · 160 un."') && /data-filtro-predio="D-01"[^>]*><b>01<\/b><small>11<\/small><\/button>/.test(hS) && hS.includes('class="pl-rua" data-filtro-rua="D" aria-pressed="false" aria-label="Rua D: 13 saídas · 170 un."'));
  assert.deepStrictEqual([(hE.match(/class="pl q0" data-predio="[^"]*" aria-pressed="true"/g) || []).length, (hE.match(/class="pl-rua" data-grupo="[A-Z]:todos" aria-pressed="(true|mixed)"/g) || []).length, hE.startsWith('<div class="pl-camada marca"')], [sel.length, 2, true]);
}

/* ═══ I — as SETAS de uma rua pra outra (o 🚶 caminho) ═══ */
{
  const perto = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.005);
  /* o lugar do nome da rua: o retângulo do desenho, crescido (do meio) até a letra caber — o mesmo do botão dela */
  assert.deepStrictEqual(PL.caixaDaRua(['A', 10, 70, 150, 44], 0.279), [10, 70, 150, 44], 'a faixa que já tem lugar fica como o desenho deu');
  assert.ok(perto(PL.caixaDaRua(['G', 130, 90, 50, 16], 0.279), [130, 80.08, 50, 35.84]) && perto(PL.caixaDaRua(['A', 50, 50, 10, 60], 0.279), [36.36, 50, 37.28, 60]) && perto(PL.caixaDaRua(['G', 130, 90, 50, 16], 1), [130, 90, 50, 16]));
  /* um desenho de brinquedo, na escala 1 (a letra de 12 px): as ruas A e B a 100 px uma da outra, a C colada na A e a Z em cima da A */
  const G = { moldura: [0, -40, 200, 160], predios: [['A-01', 0, 40, 10, 10]], ruas: [['A', 0, 0, 20, 20], ['B', 100, 0, 20, 20], ['C', 22, 0, 20, 20], ['Z', 0, 0, 20, 20]] };   /* (a moldura começa 40 px acima das ruas: o número cabe ali) */
  /* UMA seta, conferida à mão: sai da beira do nome da A (10 + 3 de folga = x 23), chega com a PONTA na beira do da B (x 97); entorta pro lado
     esquerdo de quem vai (pra cima: 18% dos 74 px = 13,32); a mais feita tem 4,5 px; a ponta mede 2,6 × a grossura; o traço para na base dela;
     o número fica no meio da curva (60; 3,34), numa caixa de 13,44 × 16 */
  assert.strictEqual(PL.setasHtml(G, 1, [{ de: 'A', para: 'B', chave: 'A>B', tom: 5, peso: 1, valor: '8', titulo: 'Rua A → Rua B: 8 "vezes"' }], 'data-onde-passagem'),
    '<svg class="pl-setas" width="200" height="120" viewBox="0 0 200 120" aria-hidden="true"><g class="q5"><path d="M23 10 Q60 -3.32 85.99 6.04" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><polygon points="97,10 84.01,11.54 87.97,0.53" fill="currentColor"/></g></svg>' +
    '<button type="button" class="pl-seta q5" data-onde-passagem="A&gt;B" aria-pressed="false" aria-label="Rua A → Rua B: 8 &quot;vezes&quot;" title="Rua A → Rua B: 8 &quot;vezes&quot;" style="left:53.28px;top:-4.66px;width:13.44px;height:16px">8</button>');
  /* a VOLTA entorta pro outro lado (as duas não ficam uma em cima da outra); a escolhida leva a marca e o botão aceso; sem `peso`, a grossura
     vai pelo tom (2 de 5 → 2,52 px); sem a chave, "de>para"; sem o atributo, data-seta; sem título, as duas ruas */
  assert.strictEqual(PL.setasHtml(G, 1, [{ de: 'B', para: 'A', tom: 2, valor: '3', marcado: true }]),
    '<svg class="pl-setas" width="200" height="120" viewBox="0 0 200 120" aria-hidden="true"><g class="q2 marcada"><path d="M97 10 Q60 23.32 29.16 12.22" fill="none" stroke="currentColor" stroke-width="2.52" stroke-linecap="round"/><polygon points="23,10 30.27,9.14 28.06,15.3" fill="currentColor"/></g></svg>' +
    '<button type="button" class="pl-seta q2" data-seta="B&gt;A" aria-pressed="true" aria-label="Rua B → Rua A" title="Rua B → Rua A" style="left:53.28px;top:8.66px;width:13.44px;height:16px">3</button>');
  /* as duas ruas coladas (sem lugar entre os nomes): de meio a meio */
  assert.ok(PL.setasHtml(G, 1, [{ de: 'A', para: 'C', tom: 1, valor: '1' }]).includes('<g class="q1"><path d="M10 10 Q21 6.04 26.35 7.97" fill="none" stroke="currentColor" stroke-width="1.86" stroke-linecap="round"/><polygon points="32,10 25.34,10.79 27.37,5.15" fill="currentColor"/></g>'));
  /* a seta curtinha e GROSSA: a ponta não passa da metade dela */
  assert.ok(PL.setasHtml(G, 1, [{ de: 'A', para: 'C', tom: 5, peso: 1, valor: '' }]).includes('<path d="M10 10 Q21 6.04 21.65 6.27" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><polygon points="32,10 19.79,11.45 23.51,1.1"'));
  /* o "marcado" que não é SIM (1, 'sim') não marca — nem a seta, nem o botão; o número vai escapado */
  const m1 = PL.setasHtml(G, 1, [{ de: 'A', para: 'B', tom: 5, valor: '<1', marcado: 1 }]);
  assert.ok(m1.includes('<g class="q5"><path ') && m1.includes('aria-pressed="false" aria-label="Rua A → Rua B" title="Rua A → Rua B" style="left:49.56px;top:-4.66px;width:20.88px;height:16px">&lt;1</button>'));
  /* a grossura: do peso (0 a 1); o peso que não é peso vale o tom; o tom que não é tom vale o mais fraco */
  const grossuras = (l) => [...PL.setasHtml(G, 1, l.map((x, i) => Object.assign({ de: 'A', para: 'B', chave: 'k' + i, valor: '' }, x))).matchAll(/class="q(\d)[^"]*"><path [^>]*stroke-width="([\d.]+)"/g)].map((m) => m[1] + ':' + m[2]).sort();
  assert.deepStrictEqual(grossuras([{ tom: 5, peso: 1 }, { tom: 3, peso: 0.5 }, { tom: 1, peso: 0.1 }]), ['1:1.53', '3:2.85', '5:4.5']);
  assert.deepStrictEqual(grossuras([{ tom: 4 }, { tom: 4, peso: 0 }, { tom: 4, peso: 2 }, { tom: 4, peso: -1 }, { tom: 4, peso: NaN }, { tom: 4, peso: 'x' }]), ['4:3.84', '4:3.84', '4:3.84', '4:3.84', '4:3.84', '4:3.84']);
  assert.deepStrictEqual(grossuras([{ tom: 0 }, { tom: 9 }, {}]), ['1:1.86', '1:1.86', '1:1.86']);
  /* a ORDEM: a mais forte é desenhada por último (fica por cima) — no desenho e nos números; no empate, a que veio primeiro fica por cima */
  const ordem = (l) => { const h = PL.setasHtml(G, 1, l, 'data-p'); return [[...h.matchAll(/<g class="q(\d)/g)].map((m) => m[1]).join(''), [...h.matchAll(/data-p="([^"]*)"/g)].map((m) => m[1]).join(' ')]; };
  assert.deepStrictEqual(ordem([{ de: 'A', para: 'B', chave: 'forte', tom: 5, peso: 1, valor: '9' }, { de: 'B', para: 'A', chave: 'fraca', tom: 1, peso: 0.1, valor: '1' }, { de: 'A', para: 'C', chave: 'media', tom: 3, peso: 0.5, valor: '5' }]), ['135', 'fraca media forte']);
  assert.deepStrictEqual(ordem([{ de: 'A', para: 'B', chave: 'a', tom: 3, peso: 0.5, valor: '5' }, { de: 'B', para: 'A', chave: 'b', tom: 3, peso: 0.5, valor: '5' }])[1], 'b a');
  assert.deepStrictEqual(ordem([{ de: 'A', para: 'B', chave: 'tom2', tom: 2, peso: 0.5, valor: '' }, { de: 'B', para: 'A', chave: 'tom4', tom: 4, peso: 0.5, valor: '' }])[1], 'tom2 tom4', 'com o mesmo peso, o tom desempata');
  assert.deepStrictEqual(ordem([{ de: 'A', para: 'B', chave: 'p', tom: 2, peso: 0.9, valor: '' }, { de: 'B', para: 'A', chave: 'q', tom: 4, peso: 0.3, valor: '' }]), ['42', 'q p'], 'quem manda é o peso; o tom só desempata');
  /* OS NÚMEROS NÃO FICAM UM EM CIMA DO OUTRO: a mais forte (no empate, a 1ª) fica com o meio da curva; a outra procura lugar ao longo dela — 38% e
     62% ainda encostam no número da 1ª, 27% cai em cima do nome da Rua C: fica nos 73% (x 77,02 → a caixa começa em 70,3) */
  const dois = PL.setasHtml(G, 1, [{ de: 'A', para: 'B', chave: 'x', tom: 5, peso: 1, valor: '8' }, { de: 'A', para: 'B', chave: 'y', tom: 5, peso: 1, valor: '8' }], 'data-p');
  assert.ok(dois.includes('data-p="x" aria-pressed="false" aria-label="Rua A → Rua B" title="Rua A → Rua B" style="left:53.28px;top:-4.66px;width:13.44px;height:16px">8</button>') &&
    dois.includes('data-p="y" aria-pressed="false" aria-label="Rua A → Rua B" title="Rua A → Rua B" style="left:70.3px;top:-3.25px;width:13.44px;height:16px">8</button>'));
  /* NUNCA EM CIMA DO NOME DE UMA RUA (Codex #1290 — o número fica por cima dele: o nome sumiria, e o toque ali escolheria a passagem em vez
     da rua). A seta curtinha entre dois nomes colados: nenhum ponto da curva serve — o número vai pra cima deles (em volta do meio da curva,
     o mais perto que não encosta: 3 meias caixas pro lado de fora) */
  assert.ok(PL.setasHtml(G, 1, [{ de: 'A', para: 'C', tom: 1, valor: '1' }]).includes('style="left:14.28px;top:-23.98px;width:13.44px;height:16px">1</button>'));
  /* …a VOLTA (C → A) entorta pra baixo: o número dela vai pra BAIXO dos nomes (na mesma distância, o lado de fora da curva primeiro) */
  assert.ok(PL.setasHtml(G, 1, [{ de: 'C', para: 'A', tom: 1, valor: '1' }]).includes('style="left:14.28px;top:27.98px;width:13.44px;height:16px">1</button>'));
  /* …e pros LADOS: a seta que desce da A pra V com o nome da rua Y bem no meio da curva — o número cabe igual à esquerda e à direita do Y, e
     vai pra direita (o lado de fora de quem desce) */
  const G3 = { moldura: [-60, -20, 200, 160], predios: [], ruas: [['A', 0, 0, 20, 20], ['V', 0, 100, 20, 20], ['Y', 6.66, 50, 20, 20]] };
  assert.ok(PL.setasHtml(G3, 1, [{ de: 'A', para: 'V', tom: 5, peso: 1, valor: '8' }]).includes('<path d="M10 23 Q23.32 60 13.96 85.99"') && PL.setasHtml(G3, 1, [{ de: 'A', para: 'V', tom: 5, peso: 1, valor: '8' }]).includes('style="left:30.1px;top:52px;width:13.44px;height:16px">8</button>'));
  /* …nem FORA DA MOLDURA do galpão (sairia cortado — número cortado é número errado): no mapinha o número da A → B não cabe na curva (cobre o
     nome da C) nem em cima (passa da moldura): vai pra baixo dos nomes */
  assert.ok(PL.setasHtml(G, 0.279, [{ de: 'A', para: 'B', tom: 5, peso: 1, valor: '8' }]).includes('style="left:40.36px;top:49.3px;width:39.28px;height:43.01px">8</button>'));
  /* SEM LUGAR NENHUM (a moldura mais baixa que o número): a seta é desenhada SEM o número — ele está no quadro e na tabela */
  const apertada = PL.setasHtml({ moldura: [0, 0, 120, 14], predios: [], ruas: [['A', 0, 0, 20, 20], ['B', 100, 0, 20, 20]] }, 1, [{ de: 'A', para: 'B', chave: 'x', tom: 5, peso: 1, valor: '8' }]);
  assert.strictEqual(apertada, '<svg class="pl-setas" width="120" height="14" viewBox="0 0 120 14" aria-hidden="true"><g class="q5"><path d="M23 10 Q60 -3.32 85.99 6.04" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><polygon points="97,10 84.01,11.54 87.97,0.53" fill="currentColor"/></g></svg>');
  /* SEIS setas iguais numa faixa estreita (a moldura só deixa a altura da curva): a 1ª no meio; a 2ª e a 3ª na curva, nos 27% e nos 73%; a 4ª
     e a 5ª em volta, embaixo; pra 6ª não sobra lugar livre — fica onde ENCOSTA MENOS nas outras (nunca em cima do nome de uma rua) */
  const seis = PL.setasHtml({ moldura: [0, -6, 120, 26], predios: [], ruas: [['A', 0, 0, 20, 20], ['B', 100, 0, 20, 20]] }, 1, [0, 1, 2, 3, 4, 5].map((i) => ({ de: 'A', para: 'B', chave: 'k' + i, tom: 5, peso: 1, valor: '8' })), 'data-p');
  assert.deepStrictEqual([...seis.matchAll(/data-p="(k\d)"[^>]*style="left:([-\d.]+)px;top:([-\d.]+)px/g)].map((m) => m.slice(1).join(' ')), ['k5 46.56 3.34', 'k4 26.4 3.34', 'k3 80.16 3.34', 'k2 70.3 -3.25', 'k1 36.26 -3.25', 'k0 53.28 -4.66']);
  /* "encostar" é ter área em comum: o número da seta de baixo (E → F) fica no meio da curva dela, na MESMA coluna do número da de cima e
     60 px abaixo — um não tira o lugar do outro */
  const G4 = { moldura: [0, -40, 200, 200], predios: [], ruas: [['A', 0, 0, 20, 20], ['B', 100, 0, 20, 20], ['E', 0, 60, 20, 20], ['F', 100, 60, 20, 20]] };
  assert.deepStrictEqual([...PL.setasHtml(G4, 1, [{ de: 'A', para: 'B', chave: 'cima', tom: 5, peso: 1, valor: '8' }, { de: 'E', para: 'F', chave: 'baixo', tom: 3, peso: 0.5, valor: '8' }], 'data-p')
    .matchAll(/data-p="(\w+)"[^>]*style="left:([-\d.]+)px;top:([-\d.]+)px/g)].map((m) => m.slice(1).join(' ')), ['baixo 53.28 55.34', 'cima 53.28 -4.66']);
  /* O DESENHO DE VERDADE, o caso do Codex: no celular (a escala 0,25) o "12" da L → N cobria o nome da rua M ([81, 902, 46, 40]) — agora fica
     ao lado dele */
  const caixasDe = (h) => [...h.matchAll(/class="pl-seta[^>]*style="left:([-\d.]+)px;top:([-\d.]+)px;width:([-\d.]+)px;height:([-\d.]+)px"/g)].map((m) => m.slice(1, 5).map(Number));
  const emCima = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  assert.deepStrictEqual([PL.caixaDaRua(geo.ruas.filter((r) => r[0] === 'M')[0], 0.25), caixasDe(PL.setasHtml(geo, 0.25, [{ de: 'L', para: 'N', chave: 'L>N', tom: 5, peso: 1, valor: '12' }]))], [[81, 902, 46, 40], [[144.75, 898.5, 63.68, 48]]]);
  /* …e TODA passagem que o desenho pode ter (de cada rua pra cada outra), do celular de 320 px ao zoom máximo, com o número mais curto e o
     mais comprido: toda seta TEM o número dela, nenhum em cima do nome de uma rua, nenhum fora da moldura */
  for (const k of [0.243, 0.279, 0.36, 0.5, 1, PL.ZOOM_MAX]) {
    const nomes = geo.ruas.map((r) => PL.caixaDaRua(r, k)), m = geo.moldura;
    for (const valor of ['1', '123k']) for (const a of geo.ruas) for (const b of geo.ruas) {
      if (a[0] === b[0]) continue;
      const cs = caixasDe(PL.setasHtml(geo, k, [{ de: a[0], para: b[0], tom: 5, peso: 1, valor }])), c = cs[0], onde = a[0] + ' → ' + b[0] + ' "' + valor + '" na escala ' + k;
      assert.strictEqual(cs.length, 1, 'tem o número: ' + onde);
      assert.ok(!nomes.some((n) => emCima(c, n)), 'fora do nome das ruas: ' + onde + ' ' + c);
      assert.ok(c[0] >= m[0] && c[1] >= m[1] && c[0] + c[2] <= m[0] + m[2] && c[1] + c[3] <= m[1] + m[3], 'dentro da moldura: ' + onde + ' ' + c);
    }
  }
  /* o número mais comprido tem a caixa mais larga (a largura das letras × a letra + 6 de folga) */
  assert.ok(PL.setasHtml(G, 1, [{ de: 'A', para: 'B', tom: 5, valor: '1,2k' }]).includes('width:32.16px;height:16px">1,2k</button>') && PL.setasHtml(G, 1, [{ de: 'A', para: 'B', tom: 5 }]).includes('width:6px;height:16px"></button>'));
  /* no mapinha (a escala 0,279) tudo que é da TELA vai dividido por ela: a grossura (4,5 px → 16,13), a caixa do número (a letra de 8 px) */
  const mini = PL.setasHtml(G, 0.279, [{ de: 'A', para: 'B', tom: 5, peso: 1, valor: '8' }]);
  assert.ok(mini.includes('stroke-width="16.13"') && mini.includes('left:40.36px;top:49.3px;width:39.28px;height:43.01px">8</button>'));
  /* …e a folga de 3 px entre a seta e o nome da rua (3 px da tela = 10,75 do desenho: a seta sai em x 39,39, depois do nome crescido) */
  assert.ok(mini.includes('<path d="M39.39 10 Q60 2.58 61.22 3.02"') && mini.includes('<polygon points="80.61,10 '));
  /* na escala 0,5 a seta FINA: sai a 6 do nome da rua (x 26,4) e a ponta tem o mínimo de 6 px da tela (12 do desenho) */
  assert.ok(PL.setasHtml(G, 0.5, [{ de: 'A', para: 'B', tom: 1, valor: '3' }]).includes('<path d="M26.4 10 Q60 -2.1 82.31 5.94" fill="none" stroke="currentColor" stroke-width="3.72" stroke-linecap="round"/><polygon points="93.6,10 80.28,11.58 84.34,0.29"'));
  /* OUTRO desenho de brinquedo (a moldura começa em −30, −100 e tem 440 × 280 — o <svg> vai até o fim dela, 410 × 180): a X a 26 px da A (as duas folgas dão EXATAMENTE a
     distância: de meio a meio), a V embaixo da A, a W na diagonal e a L longe; a S e a T ficam na MESMA direção do número da seta A → L, mas bem
     abaixo e bem acima dele (não estão em cima: o número não sai do lugar por causa delas) */
  const G2 = { moldura: [-30, -100, 440, 280], predios: [], ruas: [['A', 0, 0, 20, 20], ['X', 26, 0, 20, 20], ['V', 0, 100, 20, 20], ['W', 100, 100, 20, 20], ['L', 300, 0, 20, 20], ['S', 150, 100, 20, 20], ['T', 150, -80, 20, 20]] };
  const s2 = (de, para) => PL.setasHtml(G2, 1, [{ de, para, tom: 5, peso: 1, valor: '8' }]);
  assert.ok(s2('A', 'X').startsWith('<svg class="pl-setas" width="410" height="180" viewBox="0 0 410 180" aria-hidden="true"><g class="q5"><path d="M10 10 Q23 5.32 24.99 6.04"') && s2('A', 'X').includes('<polygon points="36,10 '));
  /* pra BAIXO, o lado esquerdo de quem vai é o da direita do desenho (x 23,32); na DIAGONAL, a seta sai e chega no canto do nome da rua */
  assert.ok(s2('A', 'V').includes('<path d="M10 23 Q23.32 60 13.96 85.99" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><polygon points="10,97 8.46,84.01 19.47,87.97"'));
  assert.ok(s2('A', 'W').includes('<path d="M22.12 22.12 Q73.64 46.36 92.9 87.29" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><polygon points="97.88,97.88 87.6,89.78 98.19,84.8"') &&
    s2('A', 'W').includes('style="left:60.1px;top:45.18px;width:13.44px;height:16px">8</button>'));
  /* na seta COMPRIDA o 2º número cabe logo ao lado do meio (nos 38%, antes de tentar os 62%) */
  const longe = PL.setasHtml(G2, 1, [{ de: 'A', para: 'L', chave: 'x', tom: 5, peso: 1, valor: '8' }, { de: 'A', para: 'L', chave: 'y', tom: 5, peso: 1, valor: '8' }], 'data-p');
  assert.ok(longe.includes('data-p="x" aria-pressed="false" aria-label="Rua A → Rua L" title="Rua A → Rua L" style="left:153.28px;top:-22.66px;') && longe.includes('data-p="y" aria-pressed="false" aria-label="Rua A → Rua L" title="Rua A → Rua L" style="left:120.4px;top:-21.24px;'));
  /* o que NÃO é seta: a rua que o desenho não tem, a rua pra ela mesma, as duas ruas no mesmo lugar (A e Z), o que não é lista */
  assert.deepStrictEqual([PL.setasHtml(G, 1, [{ de: 'A', para: 'Q', tom: 5 }, { de: 'Q', para: 'A', tom: 5 }, { de: 'A', para: 'A', tom: 5 }, { de: 'A', para: 'Z', tom: 5 }, null]), PL.setasHtml(G, 1, []), PL.setasHtml(G, 1, null), PL.setasHtml(G, 1, 'A>B'),
    PL.setasHtml(null, 1, [{ de: 'A', para: 'B' }]), PL.setasHtml(G, 0, [{ de: 'A', para: 'B' }]), PL.setasHtml(G, NaN, [{ de: 'A', para: 'B' }]), PL.setasHtml(G, -1, [{ de: 'A', para: 'B', tom: 5 }])], ['', '', '', '', '', '', '', '']);
  assert.strictEqual((PL.setasHtml(G, 1, [{ de: 'A', para: 'Q', tom: 5 }, { de: 'A', para: 'B', tom: 5, valor: '2' }]).match(/<g /g) || []).length, 1, 'a que não dá pra desenhar não leva as outras junto');
  /* OS BOTÕES do desenho com as setas: elas entram por último (por cima dos prédios); sem `setas`, nada muda; o prédio pode ter o toque da RUA dele */
  const pinta = { atributoPredio: 'data-onde-rua', valorPredio: (c) => c.split('-')[0], atributoRua: 'data-onde-rua', atributoSeta: 'data-onde-passagem', predio: (c) => ({ titulo: c }), rua: (r) => ({ titulo: r }) };
  const sem = PL.botoesHtml(G, 1, pinta), com = PL.botoesHtml(G, 1, Object.assign({ setas: [{ de: 'A', para: 'B', chave: 'A>B', tom: 5, peso: 1, valor: '8' }] }, pinta));
  assert.ok(sem.includes('<button type="button" class="pl q0" data-onde-rua="A" aria-pressed="false" aria-label="A-01" title="A-01"') && !/pl-setas|pl-seta/.test(sem));
  assert.strictEqual(com, sem.slice(0, -'</div>'.length) + PL.setasHtml(G, 1, [{ de: 'A', para: 'B', chave: 'A>B', tom: 5, peso: 1, valor: '8' }], 'data-onde-passagem') + '</div>');
  assert.strictEqual(PL.botoesHtml(G, 1, Object.assign({ setas: 'x' }, pinta)), sem);
  assert.ok(PL.botoesHtml(G, 1, { predio: (c) => ({}), rua: () => null }).includes('class="pl q0" data-predio="A-01"') && PL.botoesHtml(G, 1, { valorPredio: 'rua', predio: (c) => ({}), rua: () => null }).includes('class="pl q0" data-predio="A-01"'),
    'sem o valorPredio (ou com um que não é função), o código do prédio');
  /* as ruas que o desenho tem */
  assert.deepStrictEqual([PL.ruasDoDesenho(G), PL.ruasDoDesenho(geo).slice().sort().join(''), PL.ruasDoDesenho(null), PL.ruasDoDesenho({})], [['A', 'B', 'C', 'Z'], 'ABCDEFGHJKLMMZN', [], []]);
  /* "planta | quadro": no 🚶 o outro mapa é o quadro das passagens (a escolha lembrada é a mesma: data-mapa="ruas") */
  assert.strictEqual(PL.modosHtml('ruas', PL.QUADRO), '<button type="button" data-mapa="planta" aria-pressed="false" title="O galpão desenhado como na planta">🗺️ planta</button><button type="button" data-mapa="ruas" aria-pressed="true" title="O quadro das passagens: a linha é de onde saiu, a coluna pra onde foi">▦ quadro</button>');
  assert.ok(PL.modosHtml('planta', PL.QUADRO).includes('data-mapa="planta" aria-pressed="true"') && PL.modosHtml('planta', ['x']) === PL.modosHtml('planta') && PL.modosHtml('planta', 'quadro') === PL.modosHtml('planta') && PL.modosHtml('planta', null) === PL.modosHtml('planta'));
}

/* ═══ J — quem pinta o 🚶: as setas, as ruas, os prédios e a legenda ═══ */
{
  const CAM = require('../lib/checkout/painel/relatorio-caminho-galpao');
  const V = (quem, paradas) => ({ quem, lista: 'L', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:10:00.000Z', bipes: paradas.length, unidades: paradas.length, paradas: paradas.map((p) => [p, 1, 1]) });
  /* A → B 4 vezes, B → A 1, B → D 1 (a Ana e o Beto) */
  const resp = { ok: true, dias: 30, pausa_min: 30, ignoradas: 0, viagens: [V('Ana', ['A-01', 'B-03', 'A-05']), V('Ana', ['A-01', 'B-01']), V('Beto', ['A-01', 'B-01', 'D-03']), V('Beto', ['A-02', 'B-02'])] };
  const todasAsRuas = ruas.map((r) => r.rua);
  const rel = CAM.montar(ruas, resp, {}), p = CAM.pintaPlanta(ruas, rel, todasAsRuas);
  assert.deepStrictEqual([rel.matriz, rel.max], [{ 'A>B': 4, 'B>A': 1, 'B>D': 1 }, 4]);
  assert.deepStrictEqual([p.classe, p.atributoPredio, p.atributoRua, p.atributoSeta, p.valorPredio('A-01'), p.valorPredio('JJ-12'), p.numeroSozinho, p.valorRua], ['caminho', 'data-onde-rua', 'data-onde-rua', 'data-onde-passagem', 'A', 'JJ', undefined, undefined], 'o toque no prédio é o toque na RUA dele');
  assert.deepStrictEqual(p.setas, [
    { de: 'A', para: 'B', chave: 'A>B', tom: 5, peso: 1, valor: '4', titulo: 'Rua A → Rua B: 4 vezes', marcado: false },
    { de: 'B', para: 'A', chave: 'B>A', tom: 3, peso: 0.25, valor: '1', titulo: 'Rua B → Rua A: 1 vez', marcado: false },
    { de: 'B', para: 'D', chave: 'B>D', tom: 3, peso: 0.25, valor: '1', titulo: 'Rua B → Rua D: 1 vez', marcado: false }], 'as passagens da mais feita pra menos; no empate, na ordem das ruas da planta');
  assert.deepStrictEqual([p.resumo, CAM.legendaPlanta(p)], [{ desenhadas: 3, feitas: 3, foraDoDesenho: 0, rua: '', paradas: 7 }, 'a seta vai de uma rua pra outra · o prédio verde é onde pararam (mais forte, mais viagens)'], 'todas desenhadas: a legenda só diz o que a seta é');
  /* o mesmo número, tom e título das casas do QUADRO (e o título da rua, o da letra dele) */
  const quadro = CAM.matrizHtml(rel);
  for (const s of p.setas) assert.ok(quadro.includes('class="cl-p q' + s.tom + '" data-onde-passagem="' + REL.esc(s.chave) + '" aria-pressed="false" title="' + REL.esc(s.titulo) + '">' + s.valor + '</button>'), s.chave + ' igual ao quadro');
  assert.deepStrictEqual([p.rua('A'), p.rua('Z'), p.predio('A-01'), p.predio('QQ-99'), p.predio('A-99')], [{ titulo: 'Rua A: as viagens que passaram nela', marcado: false }, null, { tom: 5, valor: '', titulo: 'A-01: 3 viagens pararam aqui — Rua A: as viagens que passaram nela', marcado: false }, null, null]);
  /* (13/12) o prédio no tom de em quantas viagens ele foi parada (sem número: o número é das setas); o que nenhuma viagem parou, sem tom */
  assert.deepStrictEqual([p.predio('B-01'), p.predio('A-05').tom, p.predio('A-05').titulo, p.predio('A-03'), rel.maxPredio],
    [{ tom: 5, valor: '', titulo: 'B-01: 2 viagens pararam aqui — Rua B: as viagens que passaram nela', marcado: false }, 3, 'A-05: 1 viagem parou aqui — Rua A: as viagens que passaram nela',
      { tom: 0, valor: '', titulo: 'A-03: nenhuma viagem parou aqui — Rua A: as viagens que passaram nela', marcado: false }, 3]);
  /* a viagem numa rua só (o caso do Lucas): nenhuma seta — o prédio aceso e a legenda dizendo que não trocou de rua */
  const lucas = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: [V('Lucas', ['A-01', 'A-03']), V('Lucas', ['A-01'])] }, {}), todasAsRuas);
  assert.deepStrictEqual([lucas.setas, lucas.predio('A-01').tom, lucas.predio('A-03').tom, lucas.predio('B-01').tom, lucas.resumo, CAM.legendaPlanta(lucas)],
    [[], 5, 4, 0, { desenhadas: 0, feitas: 0, foraDoDesenho: 0, rua: '', paradas: 2 }, 'a seta vai de uma rua pra outra · nenhuma troca de rua neste período · o prédio verde é onde pararam (mais forte, mais viagens)']);
  assert.strictEqual(CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: [V('Lucas', ['ZZ-01'])] }, {}), todasAsRuas).resumo.paradas, 0, 'o prédio que não está na planta não conta (não acende nada)');
  assert.ok(quadro.includes('data-onde-rua="A" aria-pressed="false" title="Rua A: as viagens que passaram nela"'));
  /* uma RUA escolhida: só as setas dela (as que chegam e as que saem), a letra e os prédios dela acesos */
  const pd = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { onde: { rua: 'D' } }), todasAsRuas), pa = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { onde: { rua: 'A' } }), todasAsRuas);
  assert.deepStrictEqual([pd.setas.map((s) => s.chave), pd.rua('D').marcado, pd.rua('A').marcado, pd.predio('D-01').marcado, pd.predio('A-01').marcado, pd.resumo, CAM.legendaPlanta(pd)],
    [['B>D'], true, false, true, false, { desenhadas: 1, feitas: 3, foraDoDesenho: 0, rua: 'D', paradas: 7 }, 'a seta vai de uma rua pra outra · aqui: a passagem da Rua D · o prédio verde é onde pararam (mais forte, mais viagens)']);
  assert.deepStrictEqual([pa.setas.map((s) => s.chave), CAM.legendaPlanta(pa)], [['A>B', 'B>A'], 'a seta vai de uma rua pra outra · aqui: as 2 passagens da Rua A (chegando e saindo) · o prédio verde é onde pararam (mais forte, mais viagens)']);
  const pc = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { onde: { rua: 'C' } }), todasAsRuas);
  assert.deepStrictEqual([pc.setas, CAM.legendaPlanta(pc)], [[], 'a seta vai de uma rua pra outra · a Rua C não tem passagem neste período · o prédio verde é onde pararam (mais forte, mais viagens)']);
  /* uma PASSAGEM escolhida: marcada; o desenho continua com as outras */
  const pp = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { onde: { passagem: 'B>D' } }), todasAsRuas);
  assert.deepStrictEqual([pp.setas.map((s) => s.chave + (s.marcado ? '*' : '')), pp.rua('B').marcado, pp.predio('B-01').marcado, pp.resumo.rua], [['A>B', 'B>A', 'B>D*'], false, false, '']);
  /* a passagem escolhida de uma rua que o DESENHO NÃO TEM continua sem seta (não dá pra desenhar) */
  const semDp = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { onde: { passagem: 'B>D' } }), todasAsRuas.filter((r) => r !== 'D'));
  assert.deepStrictEqual([semDp.setas.map((s) => s.chave), semDp.resumo], [['A>B', 'B>A'], { desenhadas: 2, feitas: 3, foraDoDesenho: 1, rua: '', paradas: 7 }]);
  /* A ORDEM das setas: da mais feita pra menos (não a das ruas, nem a em que apareceram); no empate, a rua de onde sai e depois a pra onde vai,
     na ordem da planta — aqui elas apareceram ao contrário: C>A, B>D, B>A e, 3 vezes, D>A */
  const resp2 = { ok: true, viagens: [V('Ana', ['C-01', 'A-01']), V('Ana', ['B-01', 'D-01']), V('Ana', ['B-01', 'A-01']), V('Ana', ['D-01', 'A-01']), V('Ana', ['D-01', 'A-01']), V('Ana', ['D-01', 'A-01'])] };
  assert.deepStrictEqual(CAM.pintaPlanta(ruas, CAM.montar(ruas, resp2, {}), todasAsRuas).setas.map((s) => s.chave + '=' + s.valor), ['D>A=3', 'B>A=1', 'B>D=1', 'C>A=1']);
  /* o número curto na seta, o inteiro no título; o peso é a parte que ela é da mais feita */
  const mil = []; for (let i = 0; i < 1200; i++) mil.push(V('Ana', ['A-01', 'B-01']));
  assert.deepStrictEqual(CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: mil.concat([V('Ana', ['B-01', 'A-01'])]) }, {}), todasAsRuas).setas.map((s) => [s.chave, s.valor, s.titulo, s.tom, Math.round(s.peso * 10000)]),
    [['A>B', '1,2k', 'Rua A → Rua B: 1.200 vezes', 5, 10000], ['B>A', '1', 'Rua B → Rua A: 1 vez', 1, 8]]);
  /* uma PESSOA: as setas são as dela (o tom e o peso pela mais feita DELA) */
  const pb = CAM.pintaPlanta(ruas, CAM.montar(ruas, resp, { quem: 'Beto' }), todasAsRuas);
  assert.deepStrictEqual(pb.setas.map((s) => [s.chave, s.valor, s.tom, s.peso]), [['A>B', '2', 5, 1], ['B>D', '1', 4, 0.5]]);
  /* a rua que NÃO ESTÁ NO DESENHO: a seta dela não dá pra desenhar — fica de fora, contada e DITA */
  const semD = CAM.pintaPlanta(ruas, rel, todasAsRuas.filter((r) => r !== 'D'));
  assert.deepStrictEqual([semD.setas.map((s) => s.chave), semD.resumo, CAM.legendaPlanta(semD)], [['A>B', 'B>A'], { desenhadas: 2, feitas: 3, foraDoDesenho: 1, rua: '', paradas: 7 }, 'a seta vai de uma rua pra outra · 1 passagem de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)']);
  assert.deepStrictEqual([CAM.pintaPlanta(ruas, rel, []).setas, CAM.pintaPlanta(ruas, rel).resumo, CAM.legendaPlanta(CAM.pintaPlanta(ruas, rel, null))], [[], { desenhadas: 0, feitas: 3, foraDoDesenho: 3, rua: '', paradas: 7 }, 'a seta vai de uma rua pra outra · 3 passagens de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)']);
  /* MUITAS passagens: só as 12 mais feitas (todas juntas viram um novelo) — e a legenda diz de quantas; a escolhida entra sempre, mesmo fora das 12 */
  assert.strictEqual(CAM.MAX_SETAS, 12);
  const letras = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], muitas = [];
  let n = 0; for (const de of letras.slice(0, 4)) for (const para of letras.slice(4)) { n++; for (let i = 0; i < 20 - n; i++) muitas.push(V('Ana', [de + '-01', para + '-01'])); }   /* 16 passagens: A>E 19 vezes … D>H 4 */
  const rm = CAM.montar(ruas, { ok: true, viagens: muitas }, {}), pm = CAM.pintaPlanta(ruas, rm, todasAsRuas);
  assert.deepStrictEqual([pm.setas.length, pm.setas[0].chave + '=' + pm.setas[0].valor, pm.setas[11].chave + '=' + pm.setas[11].valor, pm.resumo, CAM.legendaPlanta(pm)],
    [12, 'A>E=19', 'C>H=8', { desenhadas: 12, feitas: 16, foraDoDesenho: 0, rua: '', paradas: 8 }, 'a seta vai de uma rua pra outra · aqui: as 12 mais feitas, de 16 — toque numa rua pra ver todas as dela · o prédio verde é onde pararam (mais forte, mais viagens)']);
  /* …as 12 MAIS FEITAS de verdade: com as vezes subindo na ordem das ruas (A>E 1 vez … D>H 16), ficam de fora as 4 da rua A */
  const sobe = []; let n2 = 0; for (const de of letras.slice(0, 4)) for (const para of letras.slice(4)) { n2++; for (let i = 0; i < n2; i++) sobe.push(V('Ana', [de + '-01', para + '-01'])); }
  const ps = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: sobe }, {}), todasAsRuas);
  assert.deepStrictEqual([ps.setas.length, ps.setas[0].chave + '=' + ps.setas[0].valor, ps.setas[11].chave + '=' + ps.setas[11].valor, ps.setas.some((s) => s.de === 'A')], [12, 'D>H=16', 'B>E=5', false]);
  const pe = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: muitas }, { onde: { passagem: 'D>H' } }), todasAsRuas);
  assert.deepStrictEqual([pe.setas.length, pe.setas[12].chave, pe.setas[12].marcado, pe.setas.filter((s) => s.marcado).length, pe.resumo.desenhadas], [13, 'D>H', true, 1, 13]);
  const pq = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: muitas }, { onde: { passagem: 'A>E' } }), todasAsRuas);
  assert.deepStrictEqual([pq.setas.length, pq.setas[0].marcado], [12, true], 'a escolhida que já está entre as 12 não entra de novo');
  const ph = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: muitas }, { onde: { rua: 'H' } }), todasAsRuas);
  assert.deepStrictEqual([ph.setas.map((s) => s.chave), CAM.legendaPlanta(ph)], [['A>H', 'B>H', 'C>H', 'D>H'], 'a seta vai de uma rua pra outra · aqui: as 4 passagens da Rua H (chegando e saindo) · o prédio verde é onde pararam (mais forte, mais viagens)'], 'a rua escolhida mostra TODAS as dela (as fracas também)');
  /* as 12 do desenho com 2 ruas fora dele: as 12 saem do que DÁ pra desenhar, e a legenda diz as duas coisas */
  const pf = CAM.pintaPlanta(ruas, rm, todasAsRuas.filter((r) => r !== 'H'));
  assert.deepStrictEqual([pf.setas.length, pf.resumo, CAM.legendaPlanta(pf)], [12, { desenhadas: 12, feitas: 16, foraDoDesenho: 4, rua: '', paradas: 8 }, 'a seta vai de uma rua pra outra · 4 passagens de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)']);
  const pg = CAM.pintaPlanta(ruas, rm, todasAsRuas.filter((r) => r !== 'D'));
  assert.strictEqual(CAM.legendaPlanta(pg), 'a seta vai de uma rua pra outra · 4 passagens de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)');
  const pk = CAM.pintaPlanta(ruas, rm, todasAsRuas.filter((r) => r !== 'G' && r !== 'H'));
  assert.deepStrictEqual([pk.setas.length, pk.resumo.foraDoDesenho, CAM.legendaPlanta(pk)], [8, 8, 'a seta vai de uma rua pra outra · 8 passagens de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)']);
  /* ninguém separou; sem relatório */
  const vazio = CAM.pintaPlanta(ruas, CAM.montar(ruas, { ok: true, viagens: [] }, {}), todasAsRuas);
  assert.deepStrictEqual([vazio.setas, CAM.legendaPlanta(vazio), CAM.pintaPlanta(ruas, null, todasAsRuas), CAM.legendaPlanta(null), CAM.legendaPlanta({}), CAM.LEGENDA_QUADRO], [[], 'a seta vai de uma rua pra outra · nenhuma passagem neste período', null, '', '', 'a linha é de onde saiu · a coluna, pra onde foi']);
  /* pintando o desenho de verdade: os prédios com o toque da rua — os 7 onde as viagens pararam com tom (13/12), os outros sem —, as 13
     ruas, as 3 setas com o número delas */
  const h = PL.botoesHtml(geo, 0.36, pp);
  assert.deepStrictEqual((h.match(/class="pl q[1-5]" data-onde-rua="[A-Z]"[^>]*aria-label="[A-Z]-\d\d/g) || []).map((x) => x.slice(-4)).sort(), ['A-01', 'A-02', 'A-05', 'B-01', 'B-02', 'B-03', 'D-03']);
  assert.deepStrictEqual([(h.match(/class="pl q0" data-onde-rua="[A-Z]{1,2}"/g) || []).length + 7, (h.match(/class="pl-rua" data-onde-rua="/g) || []).length, (h.match(/<g class="q\d/g) || []).length, (h.match(/class="pl-seta q\d" data-onde-passagem="/g) || []).length, h.startsWith('<div class="pl-camada caminho"')], [137, 14, 3, 3, true]);
  assert.ok(h.includes('<g class="q3 marcada">') && h.includes('class="pl-seta q3" data-onde-passagem="B&gt;D" aria-pressed="true" aria-label="Rua B → Rua D: 1 vez"') && /class="pl-seta q5" data-onde-passagem="A&gt;B"[^>]*>4<\/button>/.test(h));
  assert.ok(h.includes('<svg class="pl-setas" width="1194" height="1075" viewBox="0 0 1194 1075" aria-hidden="true">'), 'o <svg> das setas cobre o desenho até o fim da moldura (48 + 1146 por 128 + 947)');
}

/* ═══ H — a página montada ═══ */
{
  const marca = require(path.join(__dirname, '..', 'girassol-backup-offline', 'painel-marca.js'));
  const tela = T.renderizar(marca, {});
  assert.strictEqual(tela.split(PL.fundo(desenho)).length, 2, 'o fundo do desenho entra UMA vez (um desenho só na página)');
  assert.ok(tela.includes('<div class="pl-rolagem" id="plantaRolagem"><div class="pl-quadro" id="planta"><!-- lib/checkout/painel/planta-galpao.html'), 'dentro do quadro que a tela encolhe');
  assert.ok(tela.includes('\nconst GEO = ' + JSON.stringify(geo) + ';'), 'os retângulos vão pro script — os mesmos que a geometria lê');
  assert.ok(!tela.includes('{{PLANTA}}') && !tela.includes('/*{{PLANTA_GEO}}*/'), 'nenhum marcador sobra');
  assert.strictEqual((tela.match(/<button type="button" class="pl(-rua)?" data-(predio|grupo)=/g) || []).length, 0, 'nenhum botão do desenho na página (os da tela é que respondem)');
  assert.strictEqual(T.renderizar(marca, {}), tela, 'a 2ª vez sai igual (o desenho é lido uma vez)');
}

_fim = true;
console.log('ok — 📊 Relatórios do WMS · o mapa na planta do galpão: o desenho de verdade lido (133 prédios e 13 ruas, dentro da moldura, nenhum em cima do outro) e o que não dá pra ler estoura; o fundo sem os botões; a escala (a largura, o teto de altura, o zoom); a letra no tamanho da tela e o que cabe escrito (o valor nunca cortado); os botões (o tom, o marcado, o riscado, a rua com lugar pra letra); o que está fora do desenho; planta | ruas; o 🔥 e o 📦 pintando igual às fileiras; a página montada; as setas do 🚶 caminho (a geometria conferida à mão, os números sem se cobrir) e quem pinta elas (as 12 mais feitas, as de uma rua, o que ficou de fora dito)');
