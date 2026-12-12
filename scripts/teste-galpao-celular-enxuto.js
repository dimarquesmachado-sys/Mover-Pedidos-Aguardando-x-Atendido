'use strict';
/* scripts/teste-galpao-celular-enxuto.js — O MAPEAMENTO DE ESTOQUE MAIS ENXUTO NO CELULAR (03/12/2026)

   O dono, com os prints do celular (o aparelho que os estoquistas vão usar):
   - "Pra não ficar essa instrução de toque no prédio… o estoquista vai ler 1 ou 2x e vai aprender a mexer. depois nao presta
     mais e acaba só ocupando área" e "tem ja o submenu de instruções. Qqer coisa coloca lá": a dica do 🗺️ Mapa e a do ☰ Locais
     saem do card e vão pras 📖 Instruções;
   - "Qdo da zoom no mapa, cuidado pra nao conflitar os botões ali da direita embaixo no canto da tela … Veja q acabaram se
     sobrepondo": o − + ⤢ do canto do mapa sobe quando encosta no ▲ ⌂ ▼ do canto da tela (mapa-galpao › subidaZoom, a tela ›
     desviarZoom);
   - "Nessa tela, faz 5 quadradinhos por tela, tá só 4": a ☰ Locais com pelo menos 5 prédios por linha.
   A coluna da quantidade do produto, a lista do prédio e o card da posição no alto estão em teste-galpao-inventario. */
const assert = require('assert');
const M = require('../lib/checkout/painel/mapa-galpao');

const HTML = require('../lib/checkout/painel/localizacao').renderizar({ LOGO: 'x.png', PREFIXO: '/girassol', NOME: 'Girassol' });
const fonte = require('fs').readFileSync(require('path').join(__dirname, '../lib/checkout/painel/localizacao.html'), 'utf8');

/* ── 1. a dica do Mapa e a da Locais: fora dos cards, dentro das 📖 Instruções ── */
{ const card = (p) => { const i = HTML.indexOf('<div class="carta" data-painel="' + p + '" hidden>'); return HTML.slice(i, HTML.indexOf('<div class="carta" data-painel="', i + 10)); };
  for (const p of ['planta', 'mapa']) {
    const c = card(p);
    assert.ok(c.length > 40 && !/class="legenda"|Toque no prédio/.test(c), 'a dica saiu do card ' + p + ': ' + c.slice(0, 200));
  }
  assert.ok(card('planta').includes('<div id="casaPlanta"><div id="plantaRolagem" class="pl-rolagem"><div class="pl-zoom"') && card('mapa').includes('<div id="mapa" class="mapa"></div>'), 'o mapa e a lista continuam nos cards');
  const ins = HTML.slice(HTML.indexOf('<details class="carta dica instr" id="instrucoes">'), HTML.indexOf('</details>', HTML.indexOf('id="instrucoes"')));
  const vale = ins.slice(ins.indexOf('<h3>Vale saber</h3>'));
  assert.ok(vale.includes('<li><b>No 🗺️ Mapa:</b> toque no prédio (ou no nome da rua) pra abrir; toque de novo pra fechar. <i class="cor" style="background:#3ddc84"></i>verde: tem coisa contada — em <b>🥛 Copo d\'água</b> o verde sobe até onde o prédio está cheio (as posições com estoque); em <b>🎨 Cores</b>: verde bastante espaço, amarelo metade, laranja quase cheio, vermelho cheio (e a área de defeito branca) · <i class="cor" style="background:#FFD60A"></i>amarelo: o aberto / onde está o produto (nas cores, o contorno azul). Parar em cima do prédio diz quantas posições têm estoque. No canto do mapa, <b>−</b> e <b>+</b> diminuem e aumentam; <b>⤢</b> mostra o galpão inteiro.</li>'), 'o Mapa nas Instruções');
  assert.ok(vale.includes('<li><b>No ☰ Locais:</b> toque no prédio, num lado ou na rua inteira — abre ali embaixo; toque de novo pra fechar. <i class="cor" style="background:#3ddc84"></i>verde: tem coisa contada.</li>'), 'a Locais nas Instruções');
  assert.ok(HTML.includes('\n  .instr-corpo i.cor{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-1px;margin:0 4px 0 2px}\n'), 'o quadradinho da cor nas Instruções'); }

/* ── 2. o − + ⤢ e o ▲ ⌂ ▼ ── */
{ const R = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
  const nav = R(360, 650, 42, 124);   /* o ▲ ⌂ ▼ no celular de 412 x 800 */
  const casa = R(29, 300, 354, 400);
  /* o zoom acima do ▲ ⌂ ▼: fica onde está */
  assert.strictEqual(M.subidaZoom(R(335, 400, 38, 104), nav, casa), 0, 'longe: não mexe');
  /* encostou (o print do dono: o mapa descendo até o canto da tela): sobe até ficar 6 px acima */
  assert.strictEqual(M.subidaZoom(R(335, 600, 38, 104), nav, casa), 600 + 104 - (650 - M.DESVIO_FOLGA), 'encostou: sobe o que falta');
  assert.strictEqual(M.DESVIO_FOLGA, 6);
  /* exatamente a 6 px: não mexe; 1 px a mais: sobe 1 */
  assert.deepStrictEqual([M.subidaZoom(R(335, 540, 38, 104), nav, casa), M.subidaZoom(R(335, 541, 38, 104), nav, casa)], [0, 1]);
  /* o mapa maior que a tela (com zoom): o zoom lá embaixo, fora da tela, sobe e fica à vista, em cima do ▲ ⌂ ▼ */
  const longe = M.subidaZoom(R(335, 1500, 38, 104), nav, R(29, 100, 354, 1520));
  assert.strictEqual(1500 + 104 - longe, 650 - 6, 'fora da tela: fica logo acima do ▲ ⌂ ▼');
  /* nunca sai de cima do mapa: no máximo até 4 px do alto dele */
  assert.strictEqual(M.subidaZoom(R(335, 640, 38, 104), nav, R(29, 600, 354, 148)), 640 - (600 + 4), 'o mapa quase fora da tela: o zoom para no alto dele');
  assert.strictEqual(M.subidaZoom(R(335, 640, 38, 104), nav, R(29, 650, 354, 100)), 0, 'nem pra baixo: o zoom já no alto do mapa');
  /* lado a lado (o notebook: o ▲ ⌂ ▼ fino na beirada, fora da largura do mapa): nunca mexe, em altura nenhuma */
  assert.strictEqual(M.subidaZoom(R(1290, 700, 34, 104), R(1332, 690, 30, 110), R(33, 200, 1300, 800)), 0, 'de lado: nada');
  assert.strictEqual(M.subidaZoom(R(300, 600, 38, 104), R(338, 650, 42, 124), casa), 0, 'encostado de lado, sem cruzar: nada');
  assert.ok(M.subidaZoom(R(300, 600, 39, 104), R(338, 650, 42, 124), casa) > 0, '1 px de cruzamento já conta');
  /* sem medida (a tela antes de montar): nada */
  assert.deepStrictEqual([M.subidaZoom(null, nav, casa), M.subidaZoom(R(335, 600, 38, 104), null, casa), M.subidaZoom(R(335, 600, 38, 104), nav, null)], [0, 0, 0]);

  /* a tela: a função de verdade, com o mapa e o ▲ ⌂ ▼ de mentira */
  const ini = fonte.indexOf('function desviarZoom(){'), fim = fonte.indexOf('\nlet quadroDesvio', ini);
  assert.ok(ini > 0 && fim > ini, 'desviarZoom na tela');
  const desviar = (zoom, navEl, documento) => new Function('M', '$', 'document', fonte.slice(ini, fim) + '\nreturn desviarZoom;')(M, (id) => (id === 'navCards' ? navEl : null), documento)();
  const elZoom = (natural, casaR) => { const z = { style: { transform: 'translateY(-99px)' }, offsetParent: casaR ? { getBoundingClientRect: () => casaR } : null,
    getBoundingClientRect() { const t = /translateY\((-?\d+)px\)/.exec(this.style.transform || ''), d = t ? Number(t[1]) : 0; return R(natural.left, natural.top + d, natural.right - natural.left, natural.bottom - natural.top); } }; return z; };
  const navEl = { getBoundingClientRect: () => nav };
  let z = elZoom(R(335, 600, 38, 104), casa);
  desviar(z, navEl, { querySelector: (s) => (s === '.pl-zoom' ? z : null) });
  assert.strictEqual(z.style.transform, 'translateY(-60px)', 'encostou: a tela sobe o zoom (medido sem a subida de antes)');
  z = elZoom(R(335, 400, 38, 104), casa);
  desviar(z, navEl, { querySelector: () => z });
  assert.strictEqual(z.style.transform, '', 'desencostou: volta pro canto (a subida de antes sai)');
  z = elZoom(R(335, 600, 38, 104), null);
  desviar(z, navEl, { querySelector: () => z });
  assert.strictEqual(z.style.transform, '', 'mapa escondido (sem moldura): nada');
  assert.doesNotThrow(() => desviar(null, navEl, { querySelector: () => null }), 'sem o zoom na página: nada');
  /* quando confere: a cada rolagem (um quadro por vez) e sempre que o mapa muda de tamanho (zoom, pinça, janela — tudo passa
     pelo ajustarPlanta) */
  const aj = fonte.slice(fonte.indexOf('function ajustarPlanta(){'), fonte.indexOf('\n}\n', fonte.indexOf('function ajustarPlanta(){')));
  assert.ok(/\n  desviarZoom\(\);[^\n]*\n  return e;$/.test(aj), 'o ajustarPlanta confere no fim');
  assert.ok(fonte.includes("let quadroDesvio = 0;\nwindow.addEventListener('scroll', () => {\n  if (typeof requestAnimationFrame !== 'function') { desviarZoom(); return; }\n  if (!quadroDesvio) quadroDesvio = requestAnimationFrame(() => { quadroDesvio = 0; desviarZoom(); });\n}, { passive: true });"), 'a cada rolagem');
  assert.ok(fonte.includes("window.addEventListener('resize', ajustarPlanta);"), 'mudou a janela: o ajustarPlanta (e ele confere)');
  /* o canto de sempre continua: embaixo, à direita do mapa (o desenho do dono) */
  assert.ok(HTML.includes('\n  .pl-zoom{position:absolute;left:auto;right:10px;bottom:18px;z-index:6;flex-direction:column;gap:4px;width:auto;margin:0}\n'), 'o canto do zoom'); }

/* ── 3. a ☰ Locais no celular: pelo menos 5 prédios por linha ── */
{ const cel = HTML.slice(HTML.indexOf('    #navCards{right:1px;bottom:26px;gap:5px}'), HTML.indexOf('\n  }\n', HTML.indexOf('    #navCards{right:1px;bottom:26px;gap:5px}')));
  assert.ok(cel.includes('\n    .cels{flex-wrap:wrap;overflow-x:visible}\n') && cel.includes('\n    .cels{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(58px,calc((100% - 16px) / 5)),1fr))}\n    .cel{min-width:0;padding:5px 3px} .cel small{text-align:center;line-height:1.15}\n'), 'a grade dos prédios no celular');
  assert.ok(/@media \(max-width:600px\)\{\n    #navCards\{right:1px;bottom:26px;gap:5px\}/.test(HTML), 'só no celular');
  /* a conta da grade (auto-fill): coluna mínima = o menor entre 58 px e 1/5 da largura menos os 4 vãos de 4 px (o gap dos .cels) */
  assert.ok(HTML.includes('  .cels{display:flex;gap:4px;'), 'o vão de 4 px entre os prédios');
  for (let w = 200; w <= 560; w += 2) {
    const col = Math.min(58, (w - 16) / 5), n = Math.floor((w + 4) / (col + 4));
    assert.ok(n >= 5 && col * 5 + 16 <= w + 0.001, w + ' px de largura: ' + n + ' por linha');
    if (w <= 330) assert.strictEqual(n, 5, 'celular: 5 por linha (' + w + ')');
  } }

console.log('ok — celular enxuto: a dica do Mapa e da Locais nas 📖 Instruções; o − + ⤢ sobe e não encosta no ▲ ⌂ ▼ (rolando, com zoom, nunca sai do mapa; no notebook nada muda); a Locais com 5 prédios por linha');
