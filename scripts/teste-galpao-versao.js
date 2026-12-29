'use strict';
/* A VERSÃO DO WMS À VISTA (02/12/2026). O dono, depois de abrir a tela e não achar um ajuste que ainda não tinha subido:
   "começa a colocar número de versão no WMS, aí não tem mais susto, e dá pra acompanhar data, hora e número da última
   versão".
   11/12 — AUTOMÁTICA (lib/galpao-versao › lib/versao-automatica): nenhum PR sobe número (o dono: "Dá pra trabalhar em mais de um PR
   ao mesmo tempo").
   A. a versão: a marca dos arquivos (12 letras, é a identidade), o dia e a hora (dd/mm hh:mm) — "versão 11/12 14:05"
   B. A MARCA É A DOS ARQUIVOS COMO ESTÃO, calculada quando o servidor sobe
   C. a conta da marca: muda com qualquer letra de qualquer arquivo do WMS; NÃO muda com fim de linha do Windows; a lista de
      arquivos é a das telas do WMS e do que as serve
   D. aparece nas TRÊS telas das três empresas, embaixo do nome da área (uma vez, fora do <title>), e no celular no fim da
      lista do "opções" */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const A = require('../lib/checkout/painel/atalhos-galpao');
const M = require('./galpao-versao-marca');

/* ── A ── */
const V = A.VERSAO_WMS;
assert.deepStrictEqual(Object.keys(V).sort(), ['arquivos', 'id', 'marca', 'quando', 'texto']);
assert.ok(/^[0-9a-f]{12}$/.test(V.marca) && V.id === V.marca && A.versaoId() === V.marca, 'a identidade é a marca: ' + V.marca);
assert.ok(/^\d\d\/\d\d \d\d:\d\d$/.test(V.texto) && !isNaN(Date.parse(V.quando)), 'o dia e a hora: ' + V.texto);
assert.strictEqual(A.VERSAO_TEXTO, 'versão ' + V.texto);
assert.ok(!/VERSAO_WMS = \{/.test(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'atalhos-galpao.js'), 'utf8')), 'nenhum número guardado no código');

/* ── B0 (10/12) — O QUE AS TELAS DO WMS LEEM PRA MONTAR A PÁGINA ESTÁ NA CONTA. A v138 trouxe a 📏 caixa-medida-galpao.js, que
   entra no Mapeamento e no Caixa pendente — e ficou fora da marca, junto com o PDF das etiquetas (Endereços) e a impressão do
   produto (etiqueta-produto.js e o QZ, que o Mapeamento recebe do painel do checkout): mexer só num deles não pedia versão nova,
   e o celular seguia com a tela velha. Cada tela da marca: o arquivo que ela lê e a peça do painel que ela pede (fora o
   painel-galpao.js, que é do checkout: dele, o que a impressão põe na tela) ── */
{ const lista = M.arquivos(), P = 'lib/checkout/painel/';
  const telas = lista.filter((a) => a.startsWith(P) && /\.js$/.test(a) && /function renderizar\(/.test(fs.readFileSync(path.join(raiz, a), 'utf8')));
  assert.ok(['localizacao', 'enderecos', 'galpao-aprovar', 'separar', 'caixa-pendente', 'guardar'].every((n) => telas.includes(P + n + '.js')), 'as telas do WMS: ' + telas.join(' '));
  const lidos = (fonte) => [...fonte.matchAll(/readFileSync\(path\.join\(__dirname, '([^']+)'\)/g)].map((m) => m[1])
    .concat([...fonte.matchAll(/require\('\.\/([^']+)'\)/g)].map((m) => (/\.[a-z]+$/.test(m[1]) ? m[1] : m[1] + '.js')));
  const pg = fs.readFileSync(path.join(raiz, P, 'painel-galpao.js'), 'utf8'), imp = /function incluirImpressao\(html\) \{([\s\S]*?)\n\}/.exec(pg);
  assert.ok(imp, 'a impressão do painel (incluirImpressao) sumiu');
  const daImpressao = [...imp[1].matchAll(/=> (\w+)\)/g)].map((m) => (new RegExp('const ' + m[1] + " = fs\\.readFileSync\\(path\\.join\\(__dirname, '([^']+)'\\)").exec(pg) || [])[1]);
  assert.deepStrictEqual(daImpressao, ['qz-conexao-painel.js', 'etiqueta-produto.js'], 'o que a impressão põe na tela');
  const fora = [];
  for (const t of telas) for (const f of lidos(fs.readFileSync(path.join(raiz, t), 'utf8'))) {
    const nomes = f === 'painel-galpao.js' ? daImpressao : [f];
    for (const n of nomes) if (!lista.includes(P + n)) fora.push(t.slice(P.length) + ' lê ' + n);
  }
  for (const h of lista.filter((a) => /\.html$/.test(a))) for (const [, n] of fs.readFileSync(path.join(raiz, h), 'utf8').matchAll(/\{\{PECA ([^}]+)\}\}/g)) if (!lista.includes(P + n)) fora.push(h.slice(P.length) + ' leva a peça ' + n);   /* 29/12 (Codex A343): a tela em peças */
  assert.deepStrictEqual(fora, [], '\n\n  ⚠ UMA TELA DO WMS LÊ ARQUIVO QUE NÃO ENTRA NA MARCA (mexer nele não daria versão nova — a tela aberta não se atualizaria).\n  Ponha em lib/galpao-versao.js › PASTAS: ' + fora.join(' · ') + '\n'); }

/* ── B ── */
assert.strictEqual(V.marca, M.marca(), 'a versão das telas é a marca dos arquivos do WMS');

/* ── C ── */
{ const lista = M.arquivos();
  for (const a of ['lib/galpao-estoque.js', 'lib/galpao-enderecos.js', 'lib/checkout/rotas-galpao-local.js', 'lib/checkout/rotas-galpao-aprovar.js', 'lib/checkout/rotas-enderecos.js', 'lib/checkout/painel/localizacao.html',
    'lib/checkout/painel/enderecos.html', 'lib/checkout/painel/galpao-aprovar.html', 'lib/checkout/painel/planta-galpao.html', 'lib/checkout/painel/inventario-galpao.js', 'lib/checkout/painel/mapa-galpao.js',
    'lib/checkout/painel/etiqueta-endereco.js', 'lib/checkout/painel/atalhos-galpao.js', 'lib/checkout/painel/localizacao.js']) assert.ok(lista.includes(a), 'fora da marca: ' + a);
  assert.ok(!lista.some((a) => /painel-galpao|dashboard|contagem/.test(a)) && lista.every((a) => fs.existsSync(path.join(raiz, a))), 'só o WMS: ' + lista.join(' '));
  assert.deepStrictEqual(lista, lista.slice().sort((x, y) => (path.dirname(x) === path.dirname(y) ? (x < y ? -1 : 1) : 0)), 'a ordem não depende do disco');
  const fonte = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'atalhos-galpao.js'), 'utf8');
  /* numa cópia: o \r\n não mexe na marca; qualquer letra mexe */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-versao-wms-'));
  try {
    for (const a of lista) { fs.mkdirSync(path.dirname(path.join(tmp, a)), { recursive: true }); fs.copyFileSync(path.join(raiz, a), path.join(tmp, a)); }
    const base = M.marca(tmp), at = path.join(tmp, 'lib', 'checkout', 'painel', 'atalhos-galpao.js');
    assert.deepStrictEqual([base, /^[0-9a-f]{12}$/.test(base)], [M.marca(), true]);
    fs.writeFileSync(at, fonte.replace(/\n/g, '\r\n'));
    assert.strictEqual(M.marca(tmp), base, 'fim de linha do Windows não muda a marca');
    fs.writeFileSync(at, fonte.replace("const AREA = '🏭 Gestão", "const AREA = '🏭 Gestao"));
    assert.notStrictEqual(M.marca(tmp), base, 'outra linha do mesmo arquivo muda a marca');
    fs.writeFileSync(at, fonte);
    for (const a of ['lib/galpao-estoque.js', 'lib/checkout/rotas-galpao-local.js', 'lib/checkout/painel/localizacao.html', 'lib/checkout/painel/etiqueta-endereco.js']) {
      const p = path.join(tmp, a), t = fs.readFileSync(p, 'utf8');
      fs.writeFileSync(p, t + ' '); assert.notStrictEqual(M.marca(tmp), base, 'um espaço a mais em ' + a + ' muda a marca'); fs.writeFileSync(p, t);
    }
    assert.strictEqual(M.marca(tmp), base);
    /* arquivo novo do WMS entra na conta sozinho; arquivo de fora não */
    fs.writeFileSync(path.join(tmp, 'lib', 'checkout', 'galpao-novo.js'), 'x'); assert.notStrictEqual(M.marca(tmp), base, 'arquivo novo do WMS muda a marca');
    fs.rmSync(path.join(tmp, 'lib', 'checkout', 'galpao-novo.js')); fs.writeFileSync(path.join(tmp, 'lib', 'checkout', 'outro.js'), 'x'); assert.strictEqual(M.marca(tmp), base);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); } }

/* ── D ── */
{ const SELO = '<span class="wms-versao" title="Versão do WMS que está no ar: o dia e a hora em que ela subiu">' + A.VERSAO_TEXTO + '</span>';
  assert.strictEqual(A.porArea('<title>T · {{AREA}}</title><span class="wms">{{AREA}}</span><h1>x</h1>'), '<title>T · ' + A.AREA + '</title><span class="wms">' + A.AREA + '</span>' + SELO + '<h1>x</h1>', 'a versão embaixo do nome da área; no <title> só o nome');
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
    const telas = { localizacao: require('../lib/checkout/painel/localizacao').renderizar, enderecos: require('../lib/checkout/painel/enderecos').renderizar, 'galpao-aprovar': require('../lib/checkout/painel/galpao-aprovar').renderizar };
    for (const nome of Object.keys(telas)) {
      assert.strictEqual(typeof telas[nome], 'function', nome + ': não achei o renderizar da tela');
      const h = telas[nome](marca, { admin: true });
      assert.deepStrictEqual([h.split(SELO).length - 1, h.split('<span class="wms">' + A.AREA + '</span>' + SELO + '<h1>').length - 1, /<title>[^<]*versão[^<]*<\/title>/.test(h), h.includes('{{AREA}}')], [1, 1, false, false], pasta + ' ' + nome + ': a versão uma vez, embaixo do nome da área');
      assert.strictEqual(h.split('<small>WMS ' + A.VERSAO_TEXTO + '</small></div></details>').length - 1, 1, pasta + ' ' + nome + ': no celular, no fim da lista do "opções"');
    }
  }
  const est = A.html('/g', 'enderecos', true).split('</style>')[0];
  for (const r of ['.top .wms-versao{display:block;font-size:11px;font-weight:600;line-height:1.25;color:#8f9bb5;white-space:nowrap}',
    '.atalhos-cel[data-barra="galpao"]>div>small{padding:8px 12px 4px;font-size:12px;color:#8f9bb5;border-top:1px solid #273149;margin-top:3px}',
    '@media (max-width:600px){.top .wms-versao{display:none}}', '.top .wms-versao{font-size:10.5px}']) assert.ok(est.includes(r), 'falta o estilo: ' + r);
  /* a regra está escrita pra qualquer conversa: a versão é automática, ninguém sobe número */
  const cm = fs.readFileSync(path.join(raiz, 'CLAUDE.md'), 'utf8');
  assert.ok(/versao-automatica/.test(cm) && !/numero \+ 1/.test(cm), 'o CLAUDE.md diz que a versão é automática (e não manda subir número)'); }

console.log('✓ teste-galpao-versao: a versão do WMS (' + A.VERSAO_TEXTO + ') à vista nas três telas, e a marca fecha com os arquivos');
