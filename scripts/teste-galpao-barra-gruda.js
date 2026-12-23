'use strict';
/* scripts/teste-galpao-barra-gruda.js — A BUSCA DESCE ATÉ O PRODUTO E A BARRA DE CIMA GRUDA (04/12/2026)

   O dono, no 📍 Mapeamento do notebook: "fiz a busca do SKU KJDD-E-538-PRETO-4. aí achou, mas a tela fica parada. faz descer
   automaticamente lá pra baixo na tela, mostrando o resultado" e "tornar esse menuzinho de cima, pra ele grudar na tela,
   descer junto. no dashboard a gte fez isso em alguns menus, qdo descia a tela, ele desprendia do lugar e descia junto".
   O código DE PRODUÇÃO (lib/checkout/painel/localizacao.html) roda aqui:
   A. o estilo: na tela larga a barra (as abas e o campo de bipar) gruda no alto, com o fundo da página e acima do mapa;
      no celular não (lá ela tem duas linhas e taparia um terço da tela);
   B. o ir(): produto achado → desce até ele; a busca velha (outra coisa já na tela) e o que não achou não mexem; posição,
      prédio e rua seguem o caminho deles (sem o descer do produto);
   C. o descer: com o resultado embaixo da tela (ou atrás da barra), rola até ele; à vista, fica onde está; sem resultado,
      nada;
   D. a folga da barra: grudada, o que a tela manda pro alto para EMBAIXO dela (scroll-padding = a altura + 8) e o prédio que
      fica parado do lado (notebook largo) também (--alt-barra); sem ela, nada;
   E. o ▲ ▼: com a barra grudada, cada card para embaixo dela, e o card da busca (que está nela) não é parada; sem ela, como
      sempre;
   F. o recarregar do produto depois de mover não rola a tela (só a busca do campo desce). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const fonte = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/localizacao.html'), 'utf8');
const css = fonte.slice(fonte.indexOf('<style>'), fonte.indexOf('</style>'));
const fn = (re, nome) => { const m = re.exec(fonte); assert.ok(m, 'não achei ' + nome + ' na tela'); return m[0]; };

/* ── A ── o estilo */
const GRUDA = '    .busca-abas{position:sticky;top:0;z-index:40;margin:0;padding:6px 0;background:var(--noite);box-shadow:0 8px 10px -10px rgba(0,0,0,.8)}\n';
assert.strictEqual(css.split(GRUDA).length, 2, 'a barra gruda no alto, com o fundo da página');
{ const largo = css.indexOf('\n  @media (min-width:901px){\n'), fim = css.indexOf('\n  }\n', largo);   /* (o bloco da tela larga, a linha dele — 10/12, v142: o 🖨️ da etiqueta tem um @media de uma linha só, antes) */
  const k = css.indexOf(GRUDA);
  assert.ok(largo > 0 && k > largo && k < fim, 'só na tela larga (dentro do @media (min-width:901px))');
  assert.ok(css.indexOf('position:sticky;top:0;z-index:40') === k + '    .busca-abas{'.length, 'e só a barra');
  /* acima do que rola por baixo (a planta, o prédio, o ▲ ⌂ ▼ fica por cima dela, a caixa de pergunta também) */
  const z = (sel) => { const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*z-index:(\\d+)').exec(css); return m ? Number(m[1]) : null; };
  assert.ok(z('.pl-zoom') < 40 && z('#navCards') > 40 && z('.caixa') > 40 && z('.instr[open]') > 40, 'o zoom do mapa passa por baixo; o ▲ ⌂ ▼, a caixa de pergunta e as instruções por cima');
  /* a altura da barra é a de antes (a margem de 6 px virou recheio de 6 px) */
  assert.ok(css.includes('    .busca-abas{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin:6px 0}\n'), 'a regra de antes continua (a de grudar vem depois e troca a margem)');
  assert.ok(css.indexOf('    .busca-abas{display:flex;') < k, 'a de grudar vem depois'); }

/* ── B ── o ir() */
const IR = fn(/\nasync function ir\(\)\{\n[\s\S]*?\n\}\n/, 'o ir()');
let sons = [];   /* (06/12: o som do bipe — true o lido, false o com erro, outra coisa nenhum) */
function rodarIr(texto, oque, abriu) {
  const chamadas = [];
  sons = [];
  const f = new Function('lerCampo', '$', 'guardarLido', 'detalheEm', 'ehPosicao', 'abrirLocal', 'plantaPronta', 'INV', 'planta', 'abrirPredio', 'descerProPredio', 'abrirGrupo', 'M', 'ondeEsta', 'descerProProduto', 'vezTela', 'carregarTudo', 'somBipe',
    IR + 'return ir();');
  return f(() => texto, () => ({}), () => {}, () => {}, (t) => /^LOC-/.test(t), async (t) => { chamadas.push('local ' + t); return abriu; }, Promise.resolve(), { interpretar: (t) => (t === 'A-02' ? { tipo: 'predio', codigo: 'A-02' } : t === 'A' ? { tipo: 'rua', rua: 'A' } : null) }, [],
    (c) => chamadas.push('predio ' + c), () => chamadas.push('desce predio'), () => chamadas.push('rua'), { grupo: () => [] },
    async (t) => { chamadas.push('produto ' + t); return oque; }, () => chamadas.push('desce produto'), 0, (m) => chamadas.push('estoque contado ' + m), (v) => sons.push(v)).then(() => chamadas);
}
(async () => {
  /* (04/12: a busca do produto pede também o estoque contado de agora — as cores da planta) */
  assert.deepStrictEqual(await rodarIr('KJDD-E-538-PRETO-4', { ok: true }), ['estoque contado toque', 'produto KJDD-E-538-PRETO-4', 'desce produto'], 'achou: desce até o produto');
  assert.deepStrictEqual(await rodarIr('X', { ok: false, velha: true }), ['estoque contado toque', 'produto X'], 'a busca velha (outra coisa já na tela) não mexe na tela');
  assert.deepStrictEqual(await rodarIr('X', { ok: false, erro: 'caiu' }), ['estoque contado toque', 'produto X'], 'não achou: não mexe');
  assert.deepStrictEqual(await rodarIr('LOC-A-02-01-01', { ok: true }), ['local LOC-A-02-01-01'], 'a posição segue o caminho dela');
  assert.deepStrictEqual(await rodarIr('A-02', { ok: true }), ['predio A-02', 'desce predio'], 'o prédio também');
  assert.deepStrictEqual(await rodarIr('A', { ok: true }), ['rua', 'desce predio'], 'e a rua');
  /* (06/12) o som do bipe: o achado no Bling, a pergunta de quem é, o prédio, a rua e a posição que abriu — o lido; o código que o
     Bling não conhece, a busca que caiu e a posição que não abriu — o com erro; a resposta velha — nenhum */
  { const som = async (t, oque, abriu) => { await rodarIr(t, oque, abriu); return sons; };
    assert.deepStrictEqual([await som('P-1', { ok: true, achou: true }), await som('P-1', { ok: false, escolher: true }), await som('A-02', {}), await som('A', {}), await som('LOC-A-02-01-01', {}, true)],
      [[true], [true], [true], [true], [true]], 'o lido');
    assert.deepStrictEqual([await som('P-1', { ok: true, achou: false }), await som('P-1', { ok: false, erro: 'caiu' }), await som('LOC-A-02-01-01', {}, false)], [[false], [false], [false]], 'o com erro');
    assert.deepStrictEqual([await som('P-1', { ok: false, velha: true }), await som('LOC-A-02-01-01', {}, undefined)], [[null], [undefined]], 'a velha: nenhum (o somBipe só toca com true ou false)'); }

  /* ── C ── o descer */
  const DESCE = fn(/\nfunction descerProProduto\(\)\{\n[\s\S]*?\n\}\n/, 'o descerProProduto()');
  const descer = (topo, escondido, barra) => {
    const rolou = [];
    const el = { hidden: !!escondido, getBoundingClientRect: () => ({ top: topo }), scrollIntoView: (o) => rolou.push(o) };
    new Function('$', 'window', 'alturaDaBarra', DESCE + 'descerProProduto();')(() => el, { innerHeight: 760 }, () => barra || 0);
    return rolou;
  };
  assert.deepStrictEqual(descer(1100), [{ block: 'start', behavior: 'smooth' }], 'o resultado embaixo da tela: desce até ele');
  assert.deepStrictEqual(descer(640), [{ block: 'start', behavior: 'smooth' }], 'só a pontinha à vista: desce também');
  assert.deepStrictEqual(descer(300), [], 'à vista: fica onde está');
  assert.deepStrictEqual(descer(30, false, 52), [{ block: 'start', behavior: 'smooth' }], 'atrás da barra grudada: desce até ele');
  assert.deepStrictEqual(descer(1100, true), [], 'sem resultado: nada');

  /* ── D ── a folga da barra */
  const BARRA = fn(/\nfunction alturaDaBarra\(\)\{\n[\s\S]*?\n\}\nfunction folgaDaBarra\(\)\{\n[\s\S]*?\n\}\n/, 'a altura e a folga da barra');
  const folga = (posicao, alt) => {
    const vars = {};
    const doc = { documentElement: { style: { scrollPaddingTop: 'x', setProperty: (k, v) => { vars[k] = v; } } }, querySelector: (s) => (s === '.busca-abas' ? { offsetHeight: alt } : null) };
    const r = new Function('document', 'getComputedStyle', BARRA + 'folgaDaBarra(); return alturaDaBarra();')(doc, () => ({ position: posicao }));
    return [r, doc.documentElement.style.scrollPaddingTop, vars['--alt-barra']];
  };
  assert.deepStrictEqual(folga('sticky', 52), [52, '60px', '52px'], 'grudada: o alto da tela começa embaixo dela');
  assert.deepStrictEqual(folga('sticky', 97), [97, '105px', '97px'], 'em duas linhas (notebook estreito): a altura dela');
  assert.deepStrictEqual(folga('static', 124), [0, '', '0px'], 'no celular (não gruda): nada');
  /* o prédio que fica parado na coluna da esquerda (notebook largo) para embaixo da barra e encolhe o que ela ocupa */
  assert.ok(css.includes('    #detalhe:has(#predio:not([hidden]) .pp-duas) #predio{grid-column:1;grid-row:1 / span 3;position:sticky;top:calc(var(--alt-barra,0px) + 8px)}\n')
    && css.includes('.pp-duas.palete{--alt:clamp(40px,calc((100vh - 210px - var(--alt-barra,0px)) / var(--niveis,5) - 50px),104px)}')
    && css.includes('.pp-duas.estante{--alt:clamp(34px,calc((100vh - 210px - var(--alt-barra,0px)) / var(--niveis,5) - 40px),64px)}'), 'o prédio parado embaixo da barra');
  assert.ok(/\nwindow\.addEventListener\('resize', folgaDaBarra\);\nfolgaDaBarra\(\);\n/.test(fonte), 'a folga é posta ao abrir e refeita ao mudar o tamanho da janela');

  /* ── E ── o ▲ ▼ */
  const IRCARD = fn(/\nfunction irCard\(sentido\)\{\n[\s\S]*?\n\}\n/, 'o irCard()');
  const card = (topo, naBarra) => ({ offsetParent: {}, getBoundingClientRect: () => ({ top: topo }), closest: (s) => (s === '.busca-abas' && naBarra ? {} : null) });
  const irCard = (barra, sentido) => {
    let alvo = null;
    const doc = { querySelectorAll: () => [card(-300, false), card(100, true), card(250, false), card(900, false)], documentElement: { scrollHeight: 5000 } };
    const win = { pageYOffset: 1000, scrollTo: (o) => { alvo = o.top; } };
    new Function('document', 'window', 'alturaDaBarra', 'INV', IRCARD + 'irCard(' + sentido + ');')(doc, win, () => barra, require('../lib/checkout/painel/inventario-galpao'));
    return alvo;
  };
  assert.strictEqual(irCard(52, 1), 1000 + 250 - 10 - 52, '▼ com a barra grudada: o próximo card para embaixo dela (o da busca, na barra, não é parada)');
  assert.strictEqual(irCard(52, -1), 1000 - 300 - 10 - 52, '▲ com a barra: o anterior, embaixo dela');
  assert.strictEqual(irCard(0, 1), 1000 + 100 - 10, 'sem a barra grudada (celular): como sempre, o card da busca conta');

  /* ── F ── só a busca do campo desce */
  assert.deepStrictEqual(fonte.split('descerProProduto()').length - 1, 3, 'o descer: a função, o ir() e a escolha da dona (05/12: o código nas duas empresas — é a busca do campo continuando) — mais ninguém (o recarregar depois de mover não rola)');
  assert.ok(IR.includes("    const r = await ondeEsta(t);\n    if (r.ok || r.escolher) descerProProduto();"), 'no ir(), depois do produto achado (05/12: ou da pergunta de quem é)');

  console.log('ok — a busca desce até o produto achado; na tela larga a barra de cima gruda no alto, e o que desce para embaixo dela');
})().catch((e) => { console.error(e); process.exit(1); });
