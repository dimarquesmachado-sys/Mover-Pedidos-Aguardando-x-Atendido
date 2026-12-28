'use strict';
/* TOOLBOX 2.1.36 — OS AJUSTES DA ESTEIRA PEDIDOS PELA EQUIPE (Angélica, trazidos pelo dono em 23/12/2026) E O MADEIRA MADEIRA
   FORA DA GOOD (o dono, 23/12: "pode remover o madeira madeira da GOOD, a gente encerrou o contrato lá").
   Código de PRODUÇÃO: toolbox-extensao/ct-esteira-tela.js (as duas funções rodam aqui), tb-empresas.js, o manifest, e o
   ct-esteira.js lido (as peças de cada pedido têm que estar lá). A tela inteira foi rodada no Chromium (notebook e celular)
   com um Bling de mentira — o roteiro está no PR. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const tela = require(path.join(T, 'ct-esteira-tela.js'));
const E = require(path.join(T, 'tb-empresas.js'));
const src = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8');
const manifesto = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8'));
const trecho = (ini, fim) => { const i = src.indexOf(ini); assert.ok(i >= 0, 'marcador sumiu: ' + ini); const j = src.indexOf(fim, i + ini.length); assert.ok(j > i, 'marcador sumiu: ' + fim); return src.slice(i, j); };

/* ═══ 1. o Madeira Madeira saiu da GOOD (e só dela); a Esteira continua nas três ═══ */
assert.strictEqual(E.tbTem('good', 'mm'), false, 'a GOOD encerrou o contrato com o Madeira Madeira: o módulo sai dela');
assert.strictEqual(E.tbTem('girassol', 'mm'), true, 'a Girassol continua com o Madeira Madeira');
assert.deepStrictEqual(E.tbQuemTem('mm'), ['girassol']);
assert.deepStrictEqual(E.tbQuemTem('esteira'), ['girassol', 'good', 'amb']);

/* ═══ 2. o manifest: a peça da tela carrega antes da Esteira; versão ═══ */
const bloco = manifesto.content_scripts.find((c) => (c.js || []).includes('ct-esteira.js'));
assert.ok(bloco.js.indexOf('ct-esteira-tela.js') !== -1 && bloco.js.indexOf('ct-esteira-tela.js') < bloco.js.indexOf('ct-esteira.js'), 'o ct-esteira-tela.js tem que carregar antes da Esteira');
const v = manifesto.version.split('.').map(Number);
assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 36))), 'a versão da Toolbox não subiu: ' + manifesto.version);

/* ═══ 3. a foto do produto: a miniatura que o Bling mostra na linha da lista ═══ */
const linhaCom = (imgs) => ({ querySelectorAll: (s) => (s === 'img' ? imgs : []) });
const doc = (mapa) => ({ getElementById: (id) => (mapa[id] ? { closest: (s) => (s === 'tr' ? mapa[id] : null) } : null) });
const D = doc({ marcadodatatable101: linhaCom([{ src: 'https://orgbling.s3.amazonaws.com/x/t/101.jpg' }]),
  marcadodatatable102: linhaCom([{ src: '' , getAttribute: () => '' }, { currentSrc: 'https://cdn.exemplo.com/102.webp', src: 'https://cdn.exemplo.com/outra.webp' }]),
  marcadodatatable103: linhaCom([]),
  marcadodatatable104: linhaCom([{ src: 'javascript:alert(1)' }, { src: 'http://sem-https.exemplo.com/a.jpg' }, { src: 'data:text/html;base64,PGI+' }]),
  marcadodatatable105: linhaCom([{ src: 'data:image/png;base64,iVBORw0KGgo=' }]),
  marcadodatatable106: null,
  /* se o id estranho chegasse a ser procurado, ACHARIA estas — a função tem que recusar antes */
  marcadodatatable: linhaCom([{ src: 'https://x.exemplo.com/vazio.jpg' }]), 'marcadodatatable101;x': linhaCom([{ src: 'https://x.exemplo.com/injetado.jpg' }]), marcadodatatableabc: linhaCom([{ src: 'https://x.exemplo.com/abc.jpg' }]) });
assert.strictEqual(tela.esteiraFotoDaLinha(D, 101), 'https://orgbling.s3.amazonaws.com/x/t/101.jpg');
assert.strictEqual(tela.esteiraFotoDaLinha(D, '102'), 'https://cdn.exemplo.com/102.webp', 'pula a imagem vazia e usa a que o navegador está mostrando');
assert.strictEqual(tela.esteiraFotoDaLinha(D, 103), '', 'linha sem foto: sem foto (a grade mostra só o texto)');
assert.strictEqual(tela.esteiraFotoDaLinha(D, 104), '', 'endereço que não é https nem imagem embutida não entra na grade');
assert.strictEqual(tela.esteiraFotoDaLinha(D, 105), 'data:image/png;base64,iVBORw0KGgo=');
assert.strictEqual(tela.esteiraFotoDaLinha(D, 999), '', 'produto que não está na lista');
for (const ruim of ['', null, undefined, 'abc', '10 OR 1', '101;x']) assert.strictEqual(tela.esteiraFotoDaLinha(D, ruim), '', 'id estranho: ' + ruim);
assert.strictEqual(tela.esteiraFotoDaLinha(null, 101), '');
assert.strictEqual(tela.esteiraFotoDaLinha({ getElementById: () => { throw new Error('x'); } }, 101), '', 'a tela que estoura não derruba a grade');
assert.strictEqual(tela.esteiraFotoDaLinha({ getElementById: () => ({}) }, 101), '', 'caixinha fora de uma linha');
/* a Esteira lê as fotos antes de montar a grade, guarda na linha e desenha escapando o endereço */
assert.ok(/fotos\[String\(id\)\] = \(typeof window\.esteiraFotoDaLinha === 'function'\) \? window\.esteiraFotoDaLinha\(document, id\) : '';/.test(src));
assert.ok(src.includes("foto: gradeFotos[String(id)] || '',") && src.includes("row.foto ? '<img class=\"g-foto\" src=\"' + escId(row.foto) + '\""), 'a foto tem que ir na linha da grade, com o endereço escapado');
assert.ok(/\.g-foto\{width:88px;height:88px;flex:0 0 88px;object-fit:contain;/.test(src), 'a foto ocupa a altura da linha (o dono, 25/12: \"deixa a imagem maior\")');
assert.ok(/td\.g-prod\{[^}]*white-space:normal/.test(src) && !/\.g-prod-nome\{[^}]*ellipsis/.test(src), 'o nome do produto aparece por completo (o dono, 25/12)');

/* ═══ 4. o quadro encolhe mais e ROLA em vez de cortar ═══ */
assert.deepStrictEqual(tela.ESTEIRA_PAINEL_MIN, { w: 220, h: 110 });
assert.ok(/var MIN_W = \(window\.ESTEIRA_PAINEL_MIN && window\.ESTEIRA_PAINEL_MIN\.w\) \|\| 220, MIN_H = \(window\.ESTEIRA_PAINEL_MIN && window\.ESTEIRA_PAINEL_MIN\.h\) \|\| 110;/.test(src), 'o mínimo do quadro voltou a ser grande');
assert.deepStrictEqual(tela.esteiraCaberNaJanela(420, 560, 1366, 700), { w: 420, h: 560 });
assert.deepStrictEqual(tela.esteiraCaberNaJanela(1800, 1200, 1366, 700), { w: 1339, h: 686 }, 'o tamanho guardado no monitor grande não abre maior que a janela do notebook');
assert.deepStrictEqual(tela.esteiraCaberNaJanela(50, 20, 1366, 700), { w: 220, h: 110 });
assert.deepStrictEqual(tela.esteiraCaberNaJanela('x', null, 1366, 700), { w: 220, h: 110 }, 'número ilegível cai no mínimo');
assert.deepStrictEqual(tela.esteiraCaberNaJanela(400, 400, 0, NaN), { w: 400, h: 400 }, 'janela ilegível não zera o quadro');
assert.deepStrictEqual(tela.esteiraCaberNaJanela(400, 400, 200, 100), { w: 220, h: 110 }, 'janela menor que o mínimo: fica no mínimo');
assert.ok(src.includes("window.esteiraCaberNaJanela(r.esteira_tam.w, r.esteira_tam.h, window.innerWidth, window.innerHeight)"), 'o tamanho restaurado tem que passar pela janela');
const corpo = trecho("corpo.id = 'esteiraCorpo';", 'painel.appendChild(corpo);');
assert.ok(/overflow:auto/.test(corpo) && /flex:0 1000 auto;min-height:max\(0px,min\(45%,100% - 104px\)\)/.test(corpo), 'o corpo do quadro tem que rolar (2.1.58: guarda 45% do quadro, o resto é dos avisos)');
assert.ok(/\[contadorSkuEl, btnGrade, resumoEl, linhaAcao, configBox, linhaBtns2, linhaBtns3, linhaBtns4, matrizEl\]\.forEach\(function \(el\) \{\s*el\.style\.flexShrink = '0';\s*corpo\.appendChild\(el\);/.test(corpo), 'toda peça do quadro mora no corpo que rola, sem ser esmagada');
assert.ok(/cabecalho\.style\.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:0 0 auto;'/.test(src), 'quadro estreito: os botões do cabeçalho quebram a linha, não somem');

/* ═══ 5. abrir a grade minimiza o quadro; a grade recolhe sem perder nada ═══ */
const abrir = trecho('  function abrirGrade() {', '  function lerMkOcultos() {');
assert.ok(/montarOverlayGrade\(\);\s*\/\*[^*]*\*\/\s*minimizarPainel\(\);/.test(abrir), 'abrir a grade tem que minimizar o quadro da Esteira');
assert.ok(/if \(gradeOverlay && gradeTemAlteracao\) \{\s*gradeRecolher\(false\);[\s\S]{0,260}return;\s*\}/.test(abrir), 'grade recolhida com alteração não salva: abrir de novo só a traz de volta');
assert.ok(abrir.indexOf('if (gradeOverlay && gradeTemAlteracao)') < abrir.indexOf('gradeTemAlteracao = false;') && abrir.indexOf('gradeTemAlteracao = false;') < abrir.indexOf('montarOverlayGrade();'), 'a ordem: primeiro protege a grade com alteração, depois a nova nasce limpa');
const recolher = trecho('  function gradeRecolher(recolher) {', '\n  }\n');
assert.ok(/gradeOverlay\.style\.display = 'none';/.test(recolher) && !/gradeOverlay\.remove\(\)/.test(recolher) && !/gradeDados = /.test(recolher), 'recolher só esconde: não apaga a grade nem os dados');
assert.ok(/gradeOverlay\.style\.display = 'flex';\s*if \(gradePill\) \{ gradePill\.remove\(\); gradePill = null; \}/.test(recolher));
assert.ok(src.includes("btnRecolher.addEventListener('click', function () { gradeRecolher(true); });") && src.includes('topo.appendChild(btnRecolher);'));
assert.ok(/if \(gradeTemAlteracao && !confirm\('Fechar a grade e PERDER as alteracoes nao salvas\?'\)\) return;/.test(src), 'fechar com alteração tem que perguntar');
const salvar = trecho('  async function salvarGrade(modo) {', '  function iniciar() {');
assert.ok(/if \(gradeOverlay\) \{ gradeOverlay\.remove\(\); gradeOverlay = null; \}\s*if \(gradePill\) \{ gradePill\.remove\(\); gradePill = null; \}\s*gradeTemAlteracao = false;/.test(salvar), 'salvar tira a grade, o botão de voltar e a marca de alteração');

/* ═══ 6. reajuste: começa em R$ e vazio; vazio não aplica ═══ */
const acoes = trecho("acoesBar.innerHTML =", "var wrap = document.createElement('div');");
assert.ok(/<input id="gAcVal" type="number" step="0\.5" value="" title="Quanto subir ou descer"/.test(acoes) && !/id="gAcVal"[^>]*placeholder/.test(acoes), 'o valor do reajuste nasce vazio, sem número apagado fingindo que está escrito (25/12)');
assert.ok(/<select id="gAcTipo"[^>]*>'?[^<]*<option value="rs-up">/.test(acoes.replace(/' \+ inpStyle \+ '/g, '')), 'o reajuste começa em R$ (a 1ª opção), não em %');
assert.ok(acoes.indexOf('value="rs-dn"') < acoes.indexOf('value="pct-up"') && acoes.indexOf('value="pct-up"') < acoes.indexOf('value="pct-dn"'));
assert.ok(src.includes("if (!(val > 0)) { gradeAviso('Digite o valor do reajuste (maior que zero) antes de aplicar.'); return; }"), 'valor vazio, zero ou negativo não reajusta');
/* ═══ 7. o card de opções vem ANTES do "2 · Copiar" ═══ */
assert.ok(acoes.indexOf('1 \\u00b7 Reajustar') < acoes.indexOf('Op\\u00e7\\u00f5es') && acoes.indexOf('Op\\u00e7\\u00f5es') < acoes.indexOf('2 \\u00b7 Copiar'), 'a ordem dos cards: 1 · Reajustar, Opções, 2 · Copiar');
assert.ok(/colar nos marcados<\/button>' \+\s*'<\/div>' \+\s*'<\/div>' \+/.test(acoes) && /ESTEIRA_MARGEM_LEGENDA \+ '<\/div>' : ''\);\s*$/.test(acoes.trimEnd()), 'a barra de ações tem que fechar certo depois da troca de ordem');
/* ═══ 8. a origem dá pra desmarcar ═══ */
assert.ok(/<button id="gAcLimparOrigem"[^>]*style="display:none;/.test(acoes), 'o botão de tirar a origem nasce escondido');
assert.ok(src.includes("document.getElementById('gAcLimparOrigem').addEventListener('click', gradeTirarOrigem);"));
const tirar = trecho('  function gradeTirarOrigem() {', '\n  }\n');
assert.ok(/gradeOrigemRi = null;\s*gradeModoOrigem = false;/.test(tirar) && /renderGrade\(\);\s*atualizarContadorAcoes\(\);/.test(tirar));
assert.ok(src.includes("gradeOrigemRi = (gradeOrigemRi === ri) ? null : ri;"), 'clicar na própria origem a desmarca');
assert.ok(src.includes("btnLimpaOrg.style.display = (gradeOrigemRi != null && gradeDados[gradeOrigemRi]) ? '' : 'none';"));
/* ═══ 9. cancelar tudo ═══ */
assert.ok(/<button id="gAcVoltar"[^>]*>\\u2715 cancelar tudo<\/button>/.test(acoes), 'o "desfazer" virou "cancelar tudo"');
const desf = trecho('  function desfazerGrade() {', '\n  }\n');
for (const z of ['gradeDados = JSON.parse(JSON.stringify(gradeSnapshot));', 'gradeTemAlteracao = false;', 'gradeOrigemRi = null;', 'gradeModoOrigem = false;', 'gradeMarcados = {};', 'gradeMkAlvo = {};'])
  assert.ok(desf.includes(z), 'cancelar tudo tem que zerar: ' + z);
assert.ok(/if \(gradeTemAlteracao && !confirm\(/.test(desf), 'cancelar tudo com alteração pede confirmação');

/* a Esteira continua sem nome de empresa e a peça nova não tem rede nem storage */
const telaSrc = fs.readFileSync(path.join(T, 'ct-esteira-tela.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
assert.ok(!/fetch\(|XMLHttpRequest|chrome\.|localStorage/.test(telaSrc), 'a peça da tela é pura');

console.log('✓ Toolbox 2.1.36: Madeira Madeira fora da GOOD; o quadro da Esteira encolhe (220×110) e rola; a grade minimiza o quadro, recolhe sem perder nada, mostra a foto da lista, reajusta em R$ a partir de vazio, tem as opções antes do copiar, tira a origem e cancela tudo');
