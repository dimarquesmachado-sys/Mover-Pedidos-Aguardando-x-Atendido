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
     H  a página montada: o fundo uma vez, os retângulos no script */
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
  assert.deepStrictEqual([geo.predios.length, geo.ruas.length], [133, 13]);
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
  assert.deepStrictEqual([(real.match(/class="pl q3" data-filtro-predio="/g) || []).length, (real.match(/class="pl-rua" data-filtro-rua="/g) || []).length, /class="pl fora"/.test(real)], [133, 13, false]);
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
console.log('ok — 📊 Relatórios do WMS · o mapa na planta do galpão: o desenho de verdade lido (133 prédios e 13 ruas, dentro da moldura, nenhum em cima do outro) e o que não dá pra ler estoura; o fundo sem os botões; a escala (a largura, o teto de altura, o zoom); a letra no tamanho da tela e o que cabe escrito (o valor nunca cortado); os botões (o tom, o marcado, o riscado, a rua com lugar pra letra); o que está fora do desenho; planta | ruas; o 🔥 e o 📦 pintando igual às fileiras; a página montada');
