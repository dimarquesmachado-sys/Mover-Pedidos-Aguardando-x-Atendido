'use strict';
/* 01/12 — o GERADOR da planta clicável (scripts/gerar-planta-tela.js) num desenho pequeno de mentira, no mesmo formato do
   exportado: recorta título, selo e legenda; um botão por prédio na caixa do código; o selo sozinho (1º prédio de um
   porta-palete avulso) vale pela estrutura que o contém; um botão por nome de rua; e recusa o que não sabe desenhar. */
const assert = require('assert');
const { gerar } = require('./gerar-planta-tela');

const caixa = (x, y, w, h, estilo, miolo) => '<div style="position: absolute; left: ' + x + 'px; top: ' + y + 'px; width: ' + w + 'px; height: ' + h + 'px;' + estilo + '">' + miolo + '</div>';
const desenho = (miolo) => [
  '<!doctype html>', '<html>', '<body>', '<x-dc>', '<helmet></helmet>',
  '<div style="position: relative; width: 1587px; height: 1123px; overflow: hidden; background: #F4F6F9">',
  '',
  '<!-- moldura do galpão -->',
  caixa(48, 128, 1146, 947, ' background: #FFFFFF', ''),
  ...miolo,
  '<h1 style="position: absolute; left: 48px; top: 36px">Planta de endereçamento do galpão</h1>',
  '<p style="position: absolute; left: 48px; top: 86px">Vista de cima</p>',
  caixa(1371, 46, 168, 30, ' background: #FFFFFF', 'ESQUEMA SEM ESCALA'),
  '',
  '<!-- legenda -->',
  '<div style="position: absolute; left: 1256px; top: 128px; width: 283px; height: 947px">',
  '  <div>COMO LER O ENDEREÇO</div>', '  <div>A-01-01-01</div>',
  '</div>',
  '',
  '</div>', '</x-dc>', '</body>', '</html>',
].join('\n');

const base = [
  caixa(232, 151, 654, 56, ' background: #DFE7EF; border: 1.5px solid #8DA2B6', ''),
  caixa(234, 151, 61, 56, ' display: flex', '<span><b style="font-size: 13px">A-02</b><br>6 níveis</span>'),
  caixa(300, 151, 61, 56, ' display: flex', '<span><b>A-04</b><br>4 níveis</span>'),
  caixa(852, 286, 48, 128, ' background: #DFE7EF; border: 1.5px solid #8DA2B6', '<span>PP<br>6 níveis</span>'),
  caixa(856, 290, 40, 22, ' background: #FFFFFF; border: 1.5px solid #1D2B3A', 'E-02'),
  caixa(509, 225, 150, 44, ' background: #17624A; border-radius: 10px; color: #FFFFFF', 'RUA A'),
  caixa(1000, 500, 60, 120, ' background: #EEF1F4; border: 1.5px solid #B9C3CD; color: #3E4D5C', 'PORTÃO'),
  caixa(1121, 179, 50, 16, ' background: #5D3F80', 'RUA G'),
];
const r = gerar(desenho(base));
assert.deepStrictEqual([r.predios, r.ruas], [3, 2]);
const bts = [...r.html.matchAll(/data-predio="([^"]+)"[^>]*style="([^"]+)"/g)].map((m) => m[1] + ' ' + m[2]);
assert.deepStrictEqual(bts, [
  'A-02 left: 234px; top: 151px; width: 61px; height: 56px',
  'A-04 left: 300px; top: 151px; width: 61px; height: 56px',
  'E-02 left: 852px; top: 286px; width: 48px; height: 128px',
], 'botão na caixa do código; o selo E-02 vale pela estrutura inteira');
assert.deepStrictEqual([...r.html.matchAll(/data-grupo="([^"]+)"/g)].map((m) => m[1]), ['A:todos', 'G:todos'], 'os nomes das ruas');
assert.ok(r.html.includes('data-moldura="48 128 1146 947"'));
assert.ok(r.html.includes('>RUA A</div>') && r.html.includes('6 níveis'), 'o desenho do galpão fica');
assert.ok(!/Planta de endereçamento|Vista de cima|ESQUEMA SEM ESCALA|COMO LER|<!-- moldura|<h1|<p /.test(r.html), 'sem título, selo, legenda e comentários');
assert.strictEqual(r.html.split('<div class="pl-desenho"').length - 1, 1);
assert.strictEqual((r.html.match(/<div/g) || []).length, (r.html.match(/<\/div>/g) || []).length, 'as caixas fecham');

/* 01/12 — o tema escuro (opção 3, contorno): nenhuma cor clara do desenho sobra; moldura escura; fora do estoque listrado
   e tracejado; o nome da rua com letra escura no verde vivo */
const TEMA = require('./gerar-planta-tela').TEMA;
assert.deepStrictEqual(Object.keys(TEMA).filter((c) => TEMA[c] !== c && r.html.toUpperCase().includes(c)), [], 'nenhuma cor do desenho claro sobra');
assert.ok(r.html.includes('height: 947px; background: #0f1528'), 'a moldura escura');
assert.ok(r.html.includes('background: transparent repeating-linear-gradient(135deg, rgba(141,154,184,.15) 0 6px, transparent 6px 13px); border: 1.5px dashed #33405e; color: #6f7d9c">PORTÃO'), 'fora do estoque: listrado');
assert.ok(r.html.includes('background: #3ddc84; border-radius: 10px; color: #0b1020">RUA A'), 'o nome da rua: letra escura no verde vivo');
assert.ok(r.html.includes('background: transparent; border: 1.5px solid #5b7bb3'), 'o porta-palete só com a borda');

/* o que ele recusa */
const erro = (miolo) => { try { gerar(typeof miolo === 'string' ? miolo : desenho(miolo)); return 'gerou'; } catch (e) { return e.message; } };
assert.strictEqual(erro('<html><body>nada</body></html>'), 'não achei o desenho (a moldura de 1587×1123) no arquivo');
assert.strictEqual(erro(desenho(base).replace('<!-- legenda -->', '')), 'não achei a legenda pra cortar');
assert.strictEqual(erro(base.concat(caixa(400, 151, 61, 56, '', '<b>A-02</b>'))), 'prédio repetido no desenho: A-02');
assert.strictEqual(erro(base.concat(caixa(400, 151, 61, 56, '', '<b>A-06</b> e <b>A-08</b>'))), 'mais de um código numa caixa: A-06, A-08');
assert.strictEqual(erro(base.concat(caixa(1000, 700, 40, 22, ' background: #FFFFFF', 'F-01'))), 'o selo F-01 não está dentro de nenhuma estrutura');
assert.strictEqual(erro(base.concat('<script>x()</script>')), 'o desenho tem <script> ou marcador {{…}}');
assert.strictEqual(erro(base.concat(caixa(400, 400, 10, 10, '', '{{LOGO}}'))), 'o desenho tem <script> ou marcador {{…}}');
assert.strictEqual(erro(base.concat(caixa(400, 400, 10, 10, ' background: #123456', 'x'))), 'o desenho tem cor que o tema não conhece: #123456', 'cor nova no desenho: o tema tem que saber dela');

/* 02/12 — o DESENHO de verdade mora no repositório (docs/planta-galpao-desenho.html) e a planta da tela é exatamente o que
   o gerador tira dele: quem mexer num sem gerar o outro cai aqui. (O dono, 02/12: os portões na mesma linha, as fileiras
   C/D e o F-01 recuados, o banheiro acabando junto com o E-01 e o bloco G/H + estacionamento encostado; 03/12: a parede
   que sai do banheiro, com o E-01 encostado nela.) */
{ const fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..');
  const r = gerar(fs.readFileSync(path.join(raiz, 'docs', 'planta-galpao-desenho.html'), 'utf8'));
  assert.strictEqual(r.html, fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8'), 'a planta da tela não é a que o desenho do repositório gera: rode node scripts/gerar-planta-tela.js docs/planta-galpao-desenho.html');
  assert.deepStrictEqual([r.predios, r.ruas], [137, 14]);   /* (22/12: + o C-00, o palete no chão antes do C-01) */   /* 02/12: a rua N e o L-01 */
  /* as medidas que o dono pediu, no desenho: o portão de cima e os portões de baixo na mesma linha; o F-01 recuado junto */
  const caixaDe = (txt, n) => { const l = r.html.split('\n').filter((s) => s.includes('>' + txt + '<'))[n || 0], m = l && /^<div style="position: absolute; left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px;/.exec(l); return m ? m.slice(1).map(Number) : null; };
  const portao = caixaDe('PORTÃO'), portoes = caixaDe('PORTÕES', 0), banheiro = caixaDe('BANHEIRO'), estac = caixaDe('ESTACIONAMENTO');
  const bt = (c) => { const m = new RegExp('data-predio="' + c + '"[^>]*style="left: (\\d+)px; top: (\\d+)px; width: (\\d+)px; height: (\\d+)px"').exec(r.html); return m.slice(1).map(Number); };
  assert.deepStrictEqual([portao[0], portoes[0]], [1005, 1005], 'os portões na mesma linha');
  assert.ok(bt('F-01')[0] + bt('F-01')[2] < portoes[0] && bt('C-01')[0] + bt('C-01')[2] < bt('F-01')[0] && bt('D-02')[0] + bt('D-02')[2] < bt('F-01')[0], 'C-01 e D-02 acabam antes do F-01, e ele antes dos portões');
  /* 03/12 — a parede da frente (o dono: "essa parede vem do banheiro lá de cima, passando atrás do E-01, E-03 … e desce até
     embaixo"): sai de baixo do banheiro, e o E-01 encosta nela (era "o banheiro acaba junto com o E-01", antes da parede) */
  const parede = (() => { const m = /aria-label="Parede: do banheiro[^"]*" style="position: absolute; left: (\d+)px; top: (\d+)px; width: (\d+)px; height: (\d+)px;/.exec(r.html); return m ? m.slice(1).map(Number) : null; })();
  assert.ok(parede && parede[0] > banheiro[0] && parede[0] + parede[2] < banheiro[0] + banheiro[2] && parede[1] >= banheiro[1] + banheiro[3], 'a parede sai de baixo do banheiro: ' + parede);
  const fimE01 = bt('E-01')[0] + bt('E-01')[2] + 2;   /* (a estrutura do E-01: o botão + a borda) */
  assert.ok(parede[0] >= fimE01 && parede[0] - fimE01 <= 2, 'o E-01 encosta na parede: ' + fimE01 + ' → ' + parede[0]);
  assert.ok(estac[0] - (portao[0] + portao[2]) <= 8 && estac[0] > portao[0] + portao[2], 'o estacionamento encostado no portão'); }

console.log('ok — gerador da planta clicável: recorta título/selo/legenda, um botão por prédio (o selo avulso vale pela estrutura), um por rua, e recusa desenho que não entende');
