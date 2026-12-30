'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS: A TELA (lib/checkout/painel/relatorios-galpao.{html,js}, lib/checkout/rotas-galpao-relatorios.js).
   O dono: "Tem parte de relatório? … pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios.
   Se é q talvez ja tenha, aí me diz só onde está. Senao, bora criar." — e, sobre o custo: "custo só o admin consegue ver!".

   Com as peças de produção (as contas estão em scripts/teste-galpao-relatorio-estoque.js):
     A  a tela montada (relatorios-galpao › renderizar): a marca da empresa, as três peças do navegador inteiras e uma vez cada,
        de quem é a tela (escapado), o 📊 aceso no menu, nenhum marcador sobrando, o script que compila;
     B  a rota: SÓ ADMIN (sem sessão 401, o estoquista 403), só GET, a tela com a empresa dela (só com o galpão dividido), o erro
        de montar dito (500), o que não é dela não é com ela;
     C  a tela RODANDO (o script dela num navegador de mentira, com a planta de verdade): abre no galpão todo, por rua; as teclas
        (o galpão todo, a rua, limpar), o prédio solto no mapa; as quebras e a ordem (o título da coluna e a lista do celular); o
        que estava marcado fica lembrado no aparelho (e o prédio que não existe mais sai); a planilha com TODAS as linhas, na
        ordem da tela; o pé da tela estreita (o total em pedaços; o toque fecha o mapa e leva pro resultado); não carregou → nenhum
        número (não se sabe) e o "Tentar de novo" — também a resposta que veio sem a planta ou sem o estoque contado; a planta sem
        prédio nenhum; a outra empresa do galpão que não carregou, os pesos e a tabela que faltam são DITOS; a sessão que caiu; sem o
        armazenamento do navegador, segue;
     C1 (13/12) O QUE TEM NO PRÉDIO (o dono: "Relaciona o nome e o q tem d produtos nesses lugares, qtdade, volume, etc pra nao
        precisar sair da tela"): na quebra por prédio, o prédio com estoque abre os produtos dele — o mesmo detalhe no quadro do mapa
        (o notebook) e na linha de baixo (o celular); de novo, o ✕, outra aba, desmarcar, o prédio que ficou vazio: fecha; não fica
        lembrado; a ordem não fecha;
     C2 (13/12, 10b) o 2º relatório — 🔥 O QUE MAIS SAI — rodando: as abas dos relatórios (um aberto por vez; o ?r= da URL e o último
        aberto neste aparelho); o período (outro período pede de novo e os números do de antes SAEM na hora; a resposta e a falha
        atrasadas de um período já trocado não entram), a métrica, o filtro pelo toque no mapa (uma rua, um prédio; de novo, volta),
        as quebras e a ordem (as do 🔥 e as do 📦 não se misturam), a planilha, o pé; não carregou → nenhum número e o Tentar de
        novo (no quadro dele); a resposta sem a lista; o zero de verdade; o que faltou dito; sem a planta;
     C3 (13/12, 10c) o 3º relatório — 🚶 O CAMINHO DO ESTOQUISTA — rodando: a aba, o período (o dele: não mexe no do 🔥, nem o do 🔥
        no dele), quem (uma pessoa; a que não está no período novo deixa de estar escolhida), o lugar pelo toque no mapa das
        passagens (uma rua, uma passagem; de novo, volta), as quebras e a ordem, a planilha, o pé; não carregou → nenhum número e o
        Tentar de novo; a resposta sem a lista; nenhuma viagem de verdade; o que faltou dito; sem a planta (o 🔄 dele pede ela);
     C4 (13/12) 🗺️ O MAPA NA PLANTA rodando: o 🔥 e o 📦 abrem com o desenho do galpão (um só na página: vai pra dentro do relatório
        aberto), um botão por prédio e por rua com o mesmo toque das fileiras; o tamanho (o galpão inteiro no quadro; o teto de altura),
        o + − ⤢ e a pinça (no meio do gesto os botões ficam), o zoom e "planta | ruas" lembrados; o quadro fora da tela; não carregou
        → o desenho sai junto; a planta de agora diferente do desenho (o riscado, a fila do que falta desenhar). Os testes de antes
        olham as FILEIRAS (a caixa de brinquedo deles "lembra" ruas);
     C5 (13/12) 🚶 O CAMINHO NA PLANTA rodando: as setas de uma rua pra outra (as mesmas passagens do quadro), o toque na rua, num prédio dela
        e no número da seta; quem; "planta | quadro"; o desenho indo pro 🔥 e voltando; não carregou; ninguém separou; a rua fora do desenho;
     C6 (13/12, 10d) o 4º relatório — 🧊 PARADO E ESPAÇO — rodando (com o relógio da tela parado: a conta é em dias até hoje): a aba (as saídas
        pedidas DUAS vezes: desde o começo e os últimos 30 dias), o prazo (o que o registro não alcança, apagado), o que o mapa pinta, o filtro
        pelo toque (uma rua, um prédio), as quebras e a ordem, a planilha, o pé, o 🔄 (lê o estoque e a planta de novo); o registro curto → não
        se sabe o que está parado; não carregou (uma das duas respostas basta) → nenhum número e o Tentar de novo; a resposta atrasada; sem a
        planta, sem o estoque; o que o aparelho lembra; o desenho da planta;
     C7 (13/12) A EMPRESA (o dono: "deixa eu escolher girassol, good uma d cada vez ou ver ambas"): as teclas ao lado das abas (só no galpão
        dividido), lembradas no aparelho; os quatro relatórios só da escolhida (o título diz); o que é das duas juntas sai (as listas e as
        saídas por dia do 🔥) ou continua do galpão (o livre); a planilha com o nome dela; a escolhida que não carregou diz isso;
     D  a ligação de verdade (lib/checkout/rotas-operacao): as três empresas — a Girassol e a GOOD (o galpão dividido) com a tela
        delas, a AMB (WMS desligado) com "desligado"; o menu do WMS (o 📊 só pro admin: o ícone na barra, o nome no celular), a
        tela de entrar quando a sessão cai e a versão do WMS com os arquivos novos na conta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-relatorios-'));
const T = require('../lib/checkout/painel/relatorios-galpao');
const RR = require('../lib/checkout/rotas-galpao-relatorios');
const REL = require('../lib/checkout/painel/relatorio-estoque-galpao');
const P = require('../lib/galpao-planta');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));

(async () => {
  /* ═══ A — a tela montada ═══ */
  const telaHtml = T.renderizar(marca, { casa: { id: 'girassol', nome: 'Girassol' } });
  assert.ok(telaHtml.includes("const MOD = '" + marca.PREFIXO + "';") && telaHtml.includes('<title>Relatórios · 🏭 Gestão de Estoque (WMS) · ' + marca.NOME + '</title>') && telaHtml.includes('url(' + marca.LOGO + ')'), 'a marca da empresa');
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(telaHtml), 'sobrou marcador');
  for (const [marcador, arquivo] of T.PECAS) {
    const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', arquivo), 'utf8');
    assert.ok(!telaHtml.includes(marcador) && telaHtml.split(codigo).length === 2, arquivo + ': a peça entra INTEIRA, uma vez (o mesmo arquivo que os testes carregam)');
  }
  assert.deepStrictEqual(T.PECAS.map((p) => p[1]), ['mapa-galpao.js', 'inventario-galpao.js', 'relatorio-estoque-galpao.js', 'relatorio-saidas-galpao.js', 'relatorio-caminho-galpao.js', 'relatorio-planta-galpao.js', 'relatorio-parado-galpao.js', 'relatorio-espaco-galpao.js', 'relatorio-casas-galpao.js', 'relatorio-resultado-galpao.js', 'relatorio-peso-galpao.js'],
    'as contas dependem do inventário (ele entra antes), o relatório das saídas usa as peças do de estoque (entra depois dele), o do caminho usa as dos dois, o mapa na planta não usa nenhuma — e o do parado usa a do inventário, a do estoque e a das saídas (entra depois delas); o do 📏 espaço usa a do estoque (16/12); o das 🏠 casas, a do estoque e a do inventário (17/12); o do 📈 resultado, a do estoque (20/12); o do ⚖️ peso, a do inventário (21/12)');
  { const ordem = T.PECAS.map((q) => telaHtml.indexOf('raiz.' + { 'mapa-galpao.js': 'MapaGalpao', 'inventario-galpao.js': 'InventarioGalpao', 'relatorio-estoque-galpao.js': 'RelatorioEstoque', 'relatorio-saidas-galpao.js': 'RelatorioSaidas', 'relatorio-caminho-galpao.js': 'RelatorioCaminho', 'relatorio-planta-galpao.js': 'RelatorioPlanta', 'relatorio-parado-galpao.js': 'RelatorioParado', 'relatorio-espaco-galpao.js': 'RelatorioEspaco', 'relatorio-casas-galpao.js': 'RelatorioCasas', 'relatorio-resultado-galpao.js': 'RelatorioResultado', 'relatorio-peso-galpao.js': 'RelatorioPeso' }[q[1]] + ' = api;'));
    assert.ok(ordem.every((x, k) => x > 0 && (k === 0 || x > ordem[k - 1])), 'na página as peças entram nessa ordem (cada uma depois das que ela usa): ' + ordem); }
  assert.ok(telaHtml.includes('const CASA = {"id":"girassol","nome":"Girassol"};'), 'de quem é a tela');
  assert.ok(T.renderizar(marca, {}).includes('const CASA = null;') && T.renderizar(marca).includes('const CASA = null;') && T.renderizar(marca, { casa: { id: 'x' } }).includes('const CASA = null;'), 'sem a empresa (galpão de uma só): null');
  assert.ok(T.renderizar(marca, { casa: { id: 'a</script><b>', nome: 'N' } }).includes('const CASA = {"id":"a\\u003c/script>\\u003cb>","nome":"N"};'), 'o que vai pro script não fecha o script');
  assert.ok(telaHtml.includes('<span aria-current="page">📊 Relatórios</span>') && telaHtml.includes('<a href="' + marca.PREFIXO + '/galpao-configuracoes"') && (telaHtml.match(/<button type="button" data-acao="sair" data-rotulo="1600"/g) || []).length === 2, 'o menu do admin, com o 📊 aceso e o 🚪 Sair (na barra e no "opções" do celular)');
  assert.throws(() => T.renderizar({ LOGO: 'x', PREFIXO: '/g' }), /relatorios-galpao: a marca da empresa não tem NOME/);
  assert.throws(() => T.renderizar(null), /relatorios-galpao: a marca da empresa não tem LOGO, PREFIXO, NOME/);
  const scripts = [...telaHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.strictEqual(scripts.length, 12, 'as onze peças e o script da tela');   /* (16/12: + o 📏 espaço; 17/12: + as 🏠 casas; 20/12: + o 📈 resultado; 21/12: + o ⚖️ peso) */
  assert.ok(!telaHtml.includes('\ufeff'), 'nenhum caractere invisível no arquivo (o BOM da planilha é escrito como \\ufeff no script)');
  /* o PÉ da tela estreita: logo depois do mapa, dentro do quadro de marcar (é irmão dele: o estilo só mostra com o mapa ABERTO), escondido
     até a tela ter o que dizer; gruda na beira de baixo; só até 1099 px (acima disso o resultado já está ao lado) */
  assert.ok(telaHtml.includes('<div class="mapa" id="mapa"></div></details>\n      <button type="button" class="rl-pe" id="pe" data-acao="ver" title="Fechar o mapa e ver o resultado" hidden><span id="peTexto"></span><b>ver ▸</b></button>\n    </section>'), 'o pé: depois do mapa, no mesmo quadro, escondido de saída');
  { const css = telaHtml.slice(telaHtml.indexOf('<style>'), telaHtml.indexOf('</style>')), i = css.indexOf('.rl-pe{display:none}'), m = css.indexOf('@media (max-width:1099px){', i), f = css.indexOf('/* os RELATÓRIOS da tela', m);
    assert.ok(i > 0 && m > i && f > m && css.indexOf('.rl-pe', i + 5) > m, 'fora da tela estreita o pé não existe (a regra de mostrar só dentro do @media)');
    const bloco = css.slice(m, f);
    assert.ok(/#mapaBox\[open\] ~ \.rl-pe,\.rl-pe\.sempre\{display:flex;[^}]*position:sticky;bottom:6px;[^}]*background:var\(--girassol\)/.test(bloco) && !/\.rl-pe\{display:flex/.test(bloco) && (bloco.match(/display:flex;align-items:center;gap:8px;position:sticky/g) || []).length === 1,
      'no 📦 Estoque só com o mapa aberto; no 🔥 O que mais sai (o mapa não fecha) sempre — e só essas duas regras mostram o pé; grudado na beira de baixo');
    assert.ok(bloco.includes('.rl-pe>span{flex:1 1 auto;min-width:0;display:flex;flex-wrap:wrap;gap:0 10px}') && bloco.includes('.rl-pe>span>span,.rl-pe b{flex:none;white-space:nowrap}'), 'os pedaços não quebram no meio (a linha quebra entre eles)');
    assert.ok(telaHtml.includes('<section class="carta res" id="resultado" '), 'o resultado tem nome (o pé leva até ele)');
    /* (13/12, 10b) OS RELATÓRIOS: as abas no alto, um quadro por relatório (o 2º escondido de saída); no 2º, as teclas, o mapa de calor,
       a legenda e o pé DENTRO do quadro de marcar (ele gruda na beira de baixo enquanto se rola o mapa), e o resultado com nome */
    assert.ok(/<div id="aviso"[^>]*><\/div>\s*<div class="rl-topo"><div class="rl-rels" role="tablist" aria-label="Relatórios" id="relatorios"><\/div><div class="rl-emp" role="group" aria-label="Empresa" id="empresas"><\/div><\/div>\s*<div class="rel" id="relEstoque">/.test(telaHtml) && (telaHtml.match(/<div class="rel" id="rel/g) || []).length === 8, 'as abas e o quadro do 📦 Estoque (oito relatórios — 16/12: + o 📏 espaço; 17/12: + as 🏠 casas; 20/12: + o 📈 resultado; 21/12: + o ⚖️ peso)');
    const sai = telaHtml.slice(telaHtml.indexOf('<div class="rel" id="relSaidas" hidden>'), telaHtml.indexOf('<div class="rel" id="relCaminho" hidden>'));
    assert.ok(sai.length > 500 && /^<div class="rel" id="relSaidas" hidden>\s*<section class="carta sel"[^>]*>[\s\S]*<div class="cl-teclas" id="sPeriodos"><\/div>\s*<div class="cl-linha"><div class="cl-teclas" id="sMetricas"><\/div><div class="rl-modo" id="sModo" role="group" aria-label="Como ver o mapa"><\/div><\/div>\s*<div id="sPlanta"><\/div>\s*<div class="cl-mapa" id="sCalor"><\/div>\s*<div class="cl-legenda" id="sLegenda" hidden>/.test(sai) &&
      /<button type="button" class="rl-pe sempre" id="sPe" data-acao="s-ver" title="Ver o resultado" hidden><span id="sPeTexto"><\/span><b>ver ▸<\/b><\/button>\s*<\/section>\s*<section class="carta res" id="sResultado"/.test(sai), 'o 2º relatório: escondido de saída; o pé no quadro do mapa');
    for (const id of ['sTitulo', 'sLido', 'sLimpar', 'sAtualizar', 'sAviso', 'sNumeros', 'sDias', 'sNotas', 'sAbc', 'sQuebras', 'sOrdenar', 'sPlanilha', 'sTabela', 'sQuantas']) assert.strictEqual(sai.split('id="' + id + '"').length, 2, 'o 2º relatório tem o ' + id + ', uma vez');
    assert.ok(/id="sLimpar" data-acao="s-limpar"[^>]* hidden>/.test(sai) && /id="sPlanilha" data-acao="s-planilha"[^>]* disabled>/.test(sai) && sai.includes('As saídas são as separações feitas pelo WMS — existem desde 05/12/2026.') && sai.includes('a entrada da rua é do lado do 01'));
    assert.deepStrictEqual((sai.match(/<i class="cl-p q(\d)"><\/i>/g) || []).map((x) => x.replace(/\D/g, '')), ['1', '2', '3', '4', '5'], 'a legenda: os cinco tons, do que sai menos pro que sai mais');
    /* (13/12, 10c) O 3º RELATÓRIO: escondido de saída; as teclas do período e de quem, o mapa das passagens, a legenda e o pé no quadro de
       marcar; o resultado com nome, o aviso dele, a frase e a explicação do que é uma viagem */
    const cam = telaHtml.slice(telaHtml.indexOf('<div class="rel" id="relCaminho" hidden>'), telaHtml.indexOf('<div class="rel" id="relParado" hidden>'));
    assert.ok(cam.length > 500 && /^<div class="rel" id="relCaminho" hidden>\s*<section class="carta sel"[^>]*>[\s\S]*<div class="cl-teclas" id="cPeriodos"><\/div>\s*<div class="cl-linha"><div class="cl-teclas" id="cPessoas"><\/div><div class="rl-modo" id="cModo" role="group" aria-label="Como ver o mapa"><\/div><\/div>\s*<div id="cPlanta"><\/div>\s*<div id="cMatriz"><\/div>\s*<div class="cl-legenda" id="cLegenda" hidden><span id="cLegendaTexto">a linha é de onde saiu · a coluna, pra onde foi<\/span>/.test(cam) &&
      /<button type="button" class="rl-pe sempre" id="cPe" data-acao="c-ver" title="Ver o resultado" hidden><span id="cPeTexto"><\/span><b>ver ▸<\/b><\/button>\s*<\/section>\s*<section class="carta res" id="cResultado"/.test(cam), 'o 3º relatório: escondido de saída; o pé no quadro do mapa');
    for (const id of ['cTitulo', 'cLido', 'cLimpar', 'cAtualizar', 'cAviso', 'cNumeros', 'cNotas', 'cFrase', 'cQuebras', 'cOrdenar', 'cPlanilha', 'cTabela', 'cQuantas', 'cComo']) assert.strictEqual(cam.split('id="' + id + '"').length, 2, 'o 3º relatório tem o ' + id + ', uma vez');
    assert.ok(/id="cLimpar" data-acao="c-limpar"[^>]* hidden>/.test(cam) && /id="cPlanilha" data-acao="c-planilha"[^>]* disabled>/.test(cam) && cam.includes('a linha é de onde saiu · a coluna, pra onde foi'));
    assert.deepStrictEqual((cam.match(/<i class="cl-p q(\d)"><\/i>/g) || []).map((x) => x.replace(/\D/g, '')), ['1', '2', '3', '4', '5'], 'a legenda do 3º: os cinco tons');
    assert.ok(/<span class="cl-escala"><span>menos<\/span>(<i class="cl-p q\d"><\/i>){5}<span>mais vezes<\/span><\/span>/.test(cam) && css.includes('.cl-escala{display:inline-flex;align-items:center;gap:4px}'), 'a escala dos tons é uma peça só (não quebra no meio)');
    /* (13/12, 10d) O 4º RELATÓRIO: escondido de saída; as teclas do prazo, o que o mapa pinta e "planta | ruas" (na mesma linha), o lugar do
       desenho ANTES das fileiras, a legenda e o pé no quadro de marcar; o resultado com nome, o aviso dele e a explicação da cobertura */
    const par = telaHtml.slice(telaHtml.indexOf('<div class="rel" id="relParado" hidden>'), telaHtml.indexOf('<!-- 🗺️ a planta do galpão'));
    assert.ok(cam.length > 500 && cam.indexOf('id="p') < 0 && par.length > 500 && /^<div class="rel" id="relParado" hidden>\s*<section class="carta sel"[^>]*>[\s\S]*<div class="cl-teclas" id="pLimiares"><\/div>\s*<div class="cl-linha"><div class="cl-teclas" id="pPintas"><\/div><div class="rl-modo" id="pModo" role="group" aria-label="Como ver o mapa"><\/div><\/div>\s*<div id="pPlanta"><\/div>\s*<div class="cl-mapa" id="pCalor"><\/div>\s*<div class="cl-legenda" id="pLegenda" hidden><span>menos<\/span>/.test(par) &&
      /<button type="button" class="rl-pe sempre" id="pPe" data-acao="p-ver" title="Ver o resultado" hidden><span id="pPeTexto"><\/span><b>ver ▸<\/b><\/button>\s*<\/section>\s*<section class="carta res" id="pResultado"/.test(par) && /<\/section>\s*<\/div>\s*$/.test(par), 'o 4º relatório: escondido de saída; o pé no quadro do mapa');
    for (const id of ['pLimiares', 'pPintas', 'pModo', 'pPlanta', 'pCalor', 'pLegenda', 'pLegendaTexto', 'pPe', 'pPeTexto', 'pResultado', 'pTitulo', 'pLido', 'pLimpar', 'pAtualizar', 'pAviso', 'pNumeros', 'pNotas', 'pQuebras', 'pOrdenar', 'pPlanilha', 'pTabela', 'pQuantas', 'pComo']) assert.strictEqual(telaHtml.split('id="' + id + '"').length, 2, 'o 4º relatório tem o ' + id + ', uma vez na página');
    assert.ok(/id="pLimpar" data-acao="p-limpar" aria-label="Tirar o filtro" [^>]* hidden>✕<span class="so-largo"> galpão todo<\/span><\/button>/.test(par) && /id="pPlanilha" data-acao="p-planilha"[^>]* disabled>/.test(par) && /id="pAtualizar" data-acao="p-atualizar" aria-label="Atualizar" title="Ler de novo o estoque contado e as saídas">/.test(par) &&
      /<div id="pAviso" class="msg erro" role="status" aria-live="polite"><\/div>/.test(par));
    assert.deepStrictEqual((par.match(/<i class="cl-p q(\d)"><\/i>/g) || []).map((x) => x.replace(/\D/g, '')), ['1', '2', '3', '4', '5'], 'a legenda do 4º: os cinco tons');
    /* o estilo do 4º: o aviso vazio some, a lista de ordenar só na tela estreita (como nos outros), o "mostrando N de M" discreto; na cobertura o
       que está acabando em destaque; no parado, a última saída de quem nunca saiu apagada */
    assert.ok(css.includes('#sAviso:empty,#cAviso:empty,#pAviso:empty{display:none} #sAviso,#cAviso,#pAviso{margin:0 0 8px} #sAviso button,#cAviso button,#pAviso button{margin-left:8px;') && css.includes('#quantas,#sQuantas,#pQuantas{font-size:12px;') && css.includes('#quantas:empty,#sQuantas:empty,#pQuantas:empty{display:none}') &&
      css.includes('.rl-tab[data-quebra="cobertura"] tr[data-acabando] td:last-child{color:var(--pedido);font-weight:700}') && css.includes('.rl-tab[data-quebra="parados"] tr[data-nunca] td.qd{color:var(--calmo)}') &&
      css.includes('.rl-dias{font-size:12.5px;color:var(--calmo);white-space:nowrap;margin-left:2px}'), 'o "dias sem sair" depois das teclas do prazo, discreto e sem quebrar no meio');
    /* (13/12) 🗺️ O MAPA NA PLANTA: UM desenho só na página — escondido de saída, fora dos relatórios (vai pra dentro do que abrir) —, no quadro que
       rola e recorta, com o − + ⤢ por cima dele e, embaixo, a fila do que ainda está fora do desenho; o lugar dele no 📦 (dentro do "Marcar
       prédios soltos") e no 🔥, sempre ANTES das fileiras; e as teclas "planta | ruas" (no 🔥 na linha do "contar": sem gastar outra) */
    const pl = telaHtml.slice(telaHtml.indexOf('<!-- 🗺️ a planta do galpão'), telaHtml.indexOf('<script>'));
    assert.ok(/^<!-- 🗺️ a planta do galpão[^>]*-->\s*<div class="pl-caixa" id="plantaCaixa" hidden>\s*<div class="pl-moldura">\s*<div class="pl-rolagem" id="plantaRolagem"><div class="pl-quadro" id="planta"><!-- lib\/checkout\/painel\/planta-galpao\.html/.test(pl) &&
      /<div class="pl-botoes" id="plantaBotoes"><\/div><\/div>\n<\/div><\/div>\s*<div class="pl-zoom" role="group" aria-label="Zoom da planta">/.test(pl) && /<\/button><\/div>\s*<\/div>\s*<div id="plantaExtras"><\/div>\s*<\/div>\s*<\/div>\s*$/.test(pl), 'o desenho: escondido de saída, o quadro, o zoom por cima e a fila embaixo');
    for (const id of ['plantaCaixa', 'plantaRolagem', 'planta', 'plantaDesenho', 'plantaBotoes', 'plantaExtras', 'plMais', 'plMenos', 'plInteira']) assert.strictEqual(pl.split('id="' + id + '"').length, 2, 'o desenho tem o ' + id + ', uma vez');
    assert.ok(telaHtml.indexOf('<!-- 🗺️ a planta do galpão') > telaHtml.indexOf('id="pComo"') && telaHtml.indexOf('id="pComo"') > telaHtml.indexOf('id="cComo"') && !/id="planta/.test(telaHtml.slice(0, telaHtml.indexOf('<!-- 🗺️ a planta do galpão'))), 'fora dos quatro relatórios (nenhum deles nasce com o desenho dentro)');
    assert.ok(pl.includes('<button type="button" id="plMais" data-acao="pl-mais" aria-label="Aumentar a planta" title="Aumentar">+</button><button type="button" id="plMenos" data-acao="pl-menos" aria-label="Diminuir a planta" title="Diminuir">−</button>' +
      '<button type="button" id="plInteira" data-acao="pl-inteira" aria-label="Ver o galpão inteiro" title="Ver o galpão inteiro" aria-pressed="true">⤢</button></div>'), 'o + em cima, o − embaixo dele e o ⤢ (aceso: abre inteira)');
    assert.ok(telaHtml.includes('<details class="rl-mapa" id="mapaBox"><summary>🗺️ Marcar prédios soltos</summary><div class="cl-linha"><div class="rl-modo" id="modo" role="group" aria-label="Como ver o mapa"></div></div><div id="ePlanta"></div><div class="mapa" id="mapa"></div></details>'), 'no 📦: dentro do "Marcar prédios soltos"');
    assert.ok(sai.includes('<span id="sLegendaRuas">· a entrada da rua é do lado do 01</span>') && sai.split('id="sPlanta"').length === 2 && sai.split('id="sModo"').length === 2);
    /* o estilo: o quadro recorta e rola de lado; as letras do próprio desenho escondidas (não se leem no mapinha); tudo que é letra, borda e
       canto dos botões vai dividido pela escala (--k); os tons como os das fileiras; o marcado de cada mapa; o "em cima" só onde há mouse */
    assert.ok(css.includes('.pl-rolagem{overflow-x:auto;border-radius:10px;touch-action:pan-x pan-y}') && css.includes('.pl-quadro{position:relative;overflow:hidden;') && css.includes('.pl-desenho{position:absolute;left:0;top:0;transform-origin:0 0;--k:1}') &&
      css.includes('.pl-desenho [data-rotulo]>span{visibility:hidden}'), 'o quadro e o desenho');
    assert.ok(css.includes('.pl-camada button{position:absolute;margin:0;padding:0;min-width:0;min-height:0;line-height:1.1;white-space:nowrap;border:calc(1px / var(--k)) solid transparent;border-radius:calc(3px / var(--k))}') &&
      css.includes('.pl-camada .pl{display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;'), 'o botão no lugar que o desenho deu, com a borda da espessura da TELA; o que não cabe não vaza');
    const tonsPl = [1, 2, 3, 4].map((q) => Number((new RegExp('\\.pl-camada \\.pl\\.q' + q + '\\{background:rgba\\(255,128,48,(\\.\\d+)\\)').exec(css) || [])[1]));
    assert.ok(tonsPl.every((x, k) => x > 0 && x < 1 && (k === 0 || x > tonsPl[k - 1])) && css.includes('.pl-camada .pl.q5{background:#ff8030;color:#1a1406}') && /\.pl-camada \.pl\.q4\{background:rgba\(255,128,48,\.\d+\);color:#1a1406\}/.test(css), 'os tons do desenho: ' + tonsPl);
    assert.ok(css.includes('.pl-camada .pl[aria-pressed="true"]{z-index:3;border-color:#fff;box-shadow:0 0 0 calc(2px / var(--k)) #fff}') && css.includes('.pl-camada.marca .pl[aria-pressed="true"]{background:var(--girassol);border-color:var(--girassol);box-shadow:none;color:#1a1406}') &&
      css.includes('.pl-camada .pl-rua{z-index:4;') && css.includes('.pl-camada .pl-rua[aria-pressed="true"]{background:var(--girassol);') && css.includes('.pl-camada .pl-rua[aria-pressed="mixed"]{border-style:dashed;'),
      'o filtrado com o aro branco (a cor do tom fica); o marcado do 📦 cheio; o nome da rua por cima dos prédios, aceso / em parte');
    assert.ok(css.includes('@media (hover:hover){ .pl-camada .pl:hover,.pl-camada .pl-rua:hover{border-color:#fff} }') && (css.match(/\.pl-camada \.pl(-rua|-seta)?:hover/g) || []).length === 3, 'o "em cima" só onde há mouse (no toque ele gruda e parece marcado)');
    assert.ok(css.includes('.pl-zoom{position:absolute;right:5px;bottom:5px;z-index:6;display:flex;flex-direction:column;gap:3px}') && css.includes('.pl-moldura{position:relative}') && css.includes('.pl-zoom button{width:26px;height:24px;'), 'o − + ⤢ pequeno, no canto de baixo do desenho');
    assert.ok(css.includes('@media (max-width:359px){ .rl-modo{gap:3px} .rl-modo button{padding:4px 5px;font-size:12px} }'), 'no celular de 320 as teclas "planta | ruas" encolhem pra caber na linha do "contar"');
    /* (13/12) o 🚶 na planta: as setas por cima dos prédios e SEM toque (o toque é do número da seta e do que está embaixo); os tons crescentes;
       a escolhida branca; o número da seta por cima de tudo; os prédios da rua escolhida acesos de leve; a legenda quebra a linha (é uma frase) */
    assert.ok(css.includes('.pl-setas{position:absolute;left:0;top:0;z-index:2;overflow:visible;pointer-events:none}') && css.includes('.pl-setas .marcada{color:#fff}') && css.includes('.pl-camada .pl-seta{z-index:5;') &&
      css.includes('.pl-camada .pl-seta[aria-pressed="true"]{background:#fff;border-color:#fff;color:#1a1406}') && css.includes('.pl-camada.caminho .pl[aria-pressed="true"]{background:rgba(242,179,61,.4);border-color:transparent;box-shadow:none}') &&
      css.includes('.cl-legenda #cLegendaTexto{white-space:normal;flex:1 1 100%}') && css.includes('@media (hover:hover){ .pl-camada .pl-seta:hover{border-color:#fff} }'));
    const tonsSeta = [1, 2, 3, 4].map((q) => Number((new RegExp('\\.pl-setas \\.q' + q + '\\{color:rgba\\(255,128,48,(\\.\\d+)\\)\\}').exec(css) || [])[1]));
    assert.ok(tonsSeta.every((x, k) => x > 0 && x < 1 && (k === 0 || x > tonsSeta[k - 1])) && css.includes('.pl-setas .q5{color:#ff8030}'), 'os tons das setas: ' + tonsSeta);
    assert.ok(css.includes('.rl-modo:empty{display:none}') && css.includes('#plantaExtras:empty{display:none}') && css.includes('.cl-linha{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-top:6px}'));
    /* o ✕ de tirar o filtro: na tela estreita só o ✕ (o título do resultado não fica espremido), com o nome pra quem usa leitor de tela */
    assert.ok(/id="sLimpar" data-acao="s-limpar" aria-label="Tirar o filtro" [^>]*>✕<span class="so-largo"> galpão todo<\/span><\/button>/.test(sai) && /id="cLimpar" data-acao="c-limpar" aria-label="Tirar o filtro" [^>]*>✕<span class="so-largo"> todas<\/span><\/button>/.test(cam));
    /* o mapa das passagens: uma grade de 24 px (a letra da rua) + uma coluna por rua — encolhe até caber; a casa vazia e a que não existe */
    assert.ok(css.includes('.mz-l{display:grid;grid-template-columns:24px repeat(var(--n),minmax(0,1fr));gap:2px;') && css.includes('.mz-l>.cl-p{min-width:0;max-width:none;padding:0;') && css.includes('.mz-0{background:var(--carta2);opacity:.5}') &&
      /\.mz-x\{background:repeating-linear-gradient\(/.test(css), 'a matriz encolhe com a tela (a casa não tem largura mínima)');
    assert.ok(css.includes('.rl-tab tr[data-volta] td.onde::after,.rl-tab[data-quebra="caminhos"] tr[data-volta] td.nome::after{content:" · vai e volta";'), 'a viagem que voltou a uma rua: dito na célula do caminho');
    assert.ok(css.includes('#ordenar,#sOrdenar,#cOrdenar,#pOrdenar{display:none;') && /@media \(max-width:760px\)\{\s*#ordenar,#sOrdenar,#cOrdenar,#pOrdenar\{display:block\}/.test(css));
    /* os tons do mapa: cada um mais forte que o de antes; os dois mais fortes com a letra escura (o claro em cima do laranja cheio não se lê) */
    const tons = [1, 2, 3, 4].map((q) => Number((new RegExp('\\.cl-p\\.q' + q + '\\{background:rgba\\(255,128,48,(\\.\\d+)\\)').exec(css) || [])[1]));
    assert.ok(tons.every((x, k) => x > 0 && x < 1 && (k === 0 || x > tons[k - 1])) && /\.cl-p\.q5\{background:#ff8030;color:#1a1406\}/.test(css) && /\.cl-p\.q4\{background:rgba\(255,128,48,\.\d+\);color:#1a1406\}/.test(css), 'os tons: ' + tons);
    assert.ok(css.includes('.rl-tab tr[data-fundo] td.onde::after{content:" · fundo da rua";'), 'o produto que sai do fundo da rua: dito na célula de onde ele sai');
    /* as barrinhas por dia: até 62 barras de 2 px (com o vão de 2) cabem na tela de 320 (246 px); o dia que o relatório não leu inteiro tem
       a cara dele — apagado (o que se sabe) ou riscado de alto a baixo (não se sabe de nada): não é o "dia parado" do chão */
    assert.ok(css.includes('.cl-dias{display:flex;align-items:flex-end;gap:2px;height:44px;') && css.includes('.cl-dias i{flex:1 1 0;min-width:2px;max-width:22px;') && css.includes('.cl-dias i.z{height:2px;') &&
      css.includes('.cl-dias i.p{opacity:.45}') && /\.cl-dias i\.n\{height:100%;border-radius:0;background:repeating-linear-gradient\(/.test(css), 'as barrinhas e o dia que não foi lido');
    assert.ok(/\.cl-p\{flex:1 1 0;min-width:22px;max-width:40px;/.test(css) && css.includes('.cl-lado{display:flex;gap:3px;flex-wrap:wrap}'), 'o quadrinho do mapa encolhe até 22 px (os 11 prédios de um lado cabem no celular) e a linha quebra antes de vazar'); }

  /* ═══ B — a rota ═══ */
  assert.throws(() => RR.criar({ prefixo: '/g' }), /rotas-galpao-relatorios: falta json/);
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const criarRota = (extra) => RR.criar(Object.assign({ prefixo: '/g', json, validarSessao: (c) => c || null, marca, souAdmin: (n) => n === 'chefe' }, extra));
  const chamarEm = async (h, method, rota, quem) => {
    const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.html = b; } };
    const atendeu = await h({ headers: { cookie: quem } }, res, new URL('http://x/g' + rota), method);
    return Object.assign(res, { atendeu });
  };
  let hr = criarRota({ empresaId: 'girassol', empresaNome: 'Girassol', vizinha: () => ({ id: 'good' }) });
  for (const rota of ['/galpao-relatorios-x', '/galpao-relatorio', '/galpao-relatorios/', '/localizacao-tudo']) assert.strictEqual((await chamarEm(hr, 'GET', rota, 'chefe')).atendeu, false, rota + ': não é com ela');
  assert.deepStrictEqual([(await chamarEm(hr, 'GET', '/galpao-relatorios', '')).st, (await chamarEm(hr, 'GET', '/galpao-relatorios', '')).corpo, (await chamarEm(hr, 'GET', '/galpao-relatorios', 'lucas')).st, (await chamarEm(hr, 'GET', '/galpao-relatorios', 'lucas')).corpo],
    [401, { ok: false, erro: 'precisa estar logado' }, 403, { ok: false, erro: 'só admin' }], 'sem sessão 401; o estoquista 403 — e nenhum pedaço da tela');
  assert.strictEqual((await chamarEm(hr, 'GET', '/galpao-relatorios', 'lucas')).html, undefined);
  assert.deepStrictEqual([(await chamarEm(hr, 'POST', '/galpao-relatorios', 'chefe')).st, (await chamarEm(hr, 'POST', '/galpao-relatorios', 'lucas')).st, (await chamarEm(hr, 'POST', '/galpao-relatorios', '')).st], [405, 403, 401], 'só GET — e o método errado não fura a regra do admin');
  let x = await chamarEm(hr, 'GET', '/galpao-relatorios', 'chefe');
  assert.deepStrictEqual([x.atendeu, x.st, x.h], [true, 200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }]);
  assert.ok(x.html === telaHtml, 'a tela do admin, com a empresa dela');
  /* admin é o `true` da regra (um "sim" qualquer não abre) */
  assert.strictEqual((await chamarEm(criarRota({ souAdmin: () => 'sim' }), 'GET', '/galpao-relatorios', 'chefe')).st, 403);
  /* a sessão como objeto ({ nome }) — a do checkout — vale igual */
  hr = criarRota({ validarSessao: (c) => (c ? { nome: c } : null), empresaId: 'girassol', empresaNome: 'Girassol', vizinha: () => ({ id: 'good' }) });
  assert.deepStrictEqual([(await chamarEm(hr, 'GET', '/galpao-relatorios', 'chefe')).st, (await chamarEm(hr, 'GET', '/galpao-relatorios', 'lucas')).st], [200, 403]);
  /* de quem é a tela: só com o galpão dividido (a vizinha); sem o nome, o id */
  for (const [extra, casa] of [[{ empresaId: 'amb', empresaNome: 'AMB', vizinha: () => null }, 'null'], [{ empresaId: 'amb', empresaNome: 'AMB' }, 'null'], [{ vizinha: () => ({ id: 'good' }) }, 'null'],
    [{ empresaId: 'good', vizinha: () => ({ id: 'girassol' }) }, '{"id":"good","nome":"good"}'], [{ empresaId: 'good', empresaNome: 'GOOD', vizinha: () => ({ id: 'girassol' }) }, '{"id":"good","nome":"GOOD"}']]) {
    x = await chamarEm(criarRota(extra), 'GET', '/galpao-relatorios', 'chefe');
    assert.ok(x.st === 200 && x.html.includes('const CASA = ' + casa + ';'), JSON.stringify(Object.keys(extra)) + ' → ' + casa);
  }
  x = await chamarEm(criarRota({ marca: { LOGO: 'x', PREFIXO: '/g' } }), 'GET', '/galpao-relatorios', 'chefe');
  assert.deepStrictEqual([x.st, x.corpo], [500, { ok: false, erro: 'tela dos relatórios: relatorios-galpao: a marca da empresa não tem NOME' }], 'o erro de montar é dito');

  /* ═══ C — a tela rodando ═══ */
  const ruas = P.ruas(), todos = REL.prediosDaPlanta(ruas).map((p) => p.codigo);
  const daRua = (l) => { const r = ruas.find((q) => q.rua === l); return r.impar.concat(r.par).map((p) => p.codigo); };
  const loc = (endereco, qtd) => ({ endereco, qtd });
  const PRODUTOS = [
    { sku: 'A', nome: 'Disco 115', total: 18, locais: [loc('D-01-01-01', 10), loc('D-03-01-01', 5), loc('A-01-01-01', 3)], kg: 1, m3: 0.02, custo: 10 },
    { sku: 'B', nome: 'Lixa 80', total: 3, locais: [loc('D-01-02-01', 3)], kg: 0, m3: null, custo: null },
    { sku: 'G', nome: 'Da GOOD', empresa: 'good', empresa_nome: 'GOOD', total: 40, locais: [loc('B-01-01-01', 40)], kg: 2, m3: 0.1, custo: 30 },
  ];
  /* o que saiu (a resposta do GET <prefixo>/galpao-relatorios-saidas): pelo período pedido na URL — 7 dias tem menos que tudo */
  const SAIU = (sku, endereco, vezes, unidades, ultima, extra) => Object.assign({ sku, nome: 'Nome ' + sku, endereco, vezes, unidades, ultima }, extra);
  const SAIDAS_30 = [SAIU('KJ-1', 'D-01-01-01', 10, 120, '2026-12-13T12:00:00.000Z'), SAIU('KJ-1', 'D-03-01-01', 2, 10, '2026-12-10T12:00:00.000Z'), SAIU('GD-9', 'A-01-01-01', 5, 500, '2026-12-12T12:00:00.000Z', { empresa: 'good', empresa_nome: 'GOOD' }),
    SAIU('KJ-8', 'D-01-02-01', 1, 40, '2026-12-11T12:00:00.000Z')];
  const DIAS_30 = [['10', 2, 10], ['11', 1, 40], ['12', 5, 500], ['13', 10, 120]].map((d) => ({ dia: '2026-12-' + d[0], vezes: d[1], unidades: d[2] }));
  function saidasDe(u) {
    const dias = Number((/[?&]dias=(\d+)/.exec(u) || [])[1]) || null;
    const poucas = dias !== null && dias <= 7;
    return { ok: true, dias, desde: dias ? '2026-12-01T03:00:00.000Z' : null, ate: '2026-12-13T14:30:00.000Z', completo: true, lido_desde: null, saidas: poucas ? SAIDAS_30.slice(0, 2) : SAIDAS_30, por_dia: poucas ? DIAS_30.slice(2) : DIAS_30,
      listas: poucas ? 2 : 5, sem_lista: poucas ? 0 : 2, ignoradas: 0, vizinha: { id: 'good', nome: 'GOOD' } };
  }
  /* (13/12, 10c) as viagens que a rota do caminho devolve: 5 nos 30 dias (e no "tudo"), 2 nos períodos curtos */
  const VIAGEM = (quem, lista, inicio, fim, paradas, extra) => Object.assign({ quem, lista, inicio, fim, bipes: paradas.reduce((s, x) => s + x[1], 0), unidades: paradas.reduce((s, x) => s + x[2], 0), paradas }, extra);
  const VIAGENS_30 = [
    VIAGEM('Ana', 'L1', '2026-12-13T12:00:00.000Z', '2026-12-13T12:32:00.000Z', [['A-01', 2, 3], ['A-03', 1, 1], ['B-03', 1, 4], ['A-05', 1, 1]]),
    VIAGEM('Ana', 'L2', '2026-12-13T14:00:00.000Z', '2026-12-13T14:10:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1]]),
    VIAGEM('Beto', '', '2026-12-12T12:00:00.000Z', '2026-12-12T12:00:00.000Z', [['D-21', 1, 3]], { empresa: 'good', empresa_nome: 'GOOD' }),
    VIAGEM('Beto', 'G1', '2026-12-13T15:00:00.000Z', '2026-12-13T15:20:00.000Z', [['A-01', 1, 2], ['B-01', 2, 5], ['D-03', 1, 1]], { empresa: 'good', empresa_nome: 'GOOD' }),
    VIAGEM('', 'L9', '2026-12-13T16:00:00.000Z', '2026-12-13T16:05:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1]])];
  function caminhoDe(u) {
    const dias = Number((/[?&]dias=(\d+)/.exec(u) || [])[1]) || null;
    const poucas = dias !== null && dias <= 7;
    const vs = poucas ? VIAGENS_30.slice(0, 2) : VIAGENS_30;
    /* (Codex #1297) as de cada empresa, como a rota manda: refeitas só com os bipes dela (aqui, sem viagem misturada: as próprias) */
    return { ok: true, dias, desde: dias ? '2026-12-07T03:00:00.000Z' : null, ate: '2026-12-13T19:30:00.000Z', completo: true, lido_desde: null, pausa_min: 30, viagens: vs, ignoradas: 0,
      por_empresa: { girassol: vs.filter((v) => !v.empresa), good: vs.filter((v) => v.empresa === 'good') }, vizinha: { id: 'good', nome: 'GOOD' } };
  }
  /* (13/12, 10d) o relógio da tela parado numa hora (`op.agora`, em ms): o 🧊 conta os dias até HOJE — o teste não pode depender do dia em que roda */
  const relogio = (ms) => class extends Date { constructor(...a) { if (a.length) super(...a); else super(ms); } static now() { return ms; } };
  function abrir(o) {
    const op = o || {};
    const els = {}, pedidos = [], corpos = [], baixadas = [], guardado = { v: op.guardado === undefined ? null : op.guardado };
    /* (13/12, o mapa na planta) o que ela usa do navegador: o estilo (com as variáveis), os atributos, quem é o pai (o desenho muda de relatório) e a
       largura do quadro — `op.larguraPlanta` (px; 0 = fora da tela), a de um celular por padrão */
    const estilo = () => ({ vars: {}, setProperty(k, v) { this.vars[k] = v; } });
    const no = (extra) => Object.assign({ _t: '', innerHTML: '', className: '', hidden: false, disabled: false, open: false, dataset: {}, filhos: [], ouv: {}, attrs: {}, style: estilo(), parentNode: null, scrollLeft: 0,
      addEventListener(tp, f) { this.ouv[tp] = f; }, appendChild(c) { if (c.parentNode) c.parentNode.filhos = c.parentNode.filhos.filter((x) => x !== c); c.parentNode = this; this.filhos.push(c); this.postos = (this.postos || 0) + 1; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getBoundingClientRect() { return { left: 0, top: 0 }; },
      remove() { this.removido = true; }, click() { if (this.download) baixadas.push({ nome: this.download, href: this.href }); } }, extra);
    const comTexto = (e) => Object.defineProperty(e, 'textContent', { get() { return this._t; }, set(v) { this._t = String(v); this.filhos.length = 0; }, enumerable: true });
    const el = (id) => els[id] || (els[id] = comTexto(no({ id })));
    const larguraPlanta = { v: op.larguraPlanta === undefined ? 340 : op.larguraPlanta };
    Object.defineProperty(el('plantaRolagem'), 'clientWidth', { get: () => larguraPlanta.v });
    el('plantaCaixa').hidden = true;   /* (a marcação traz o desenho escondido — conferido lá em cima, na tela montada) */
    let ouvClique = null, ouvTecla = null, recarregou = 0;
    const ouvJanela = {};
    const blobs = [];
    const respostas = { planta: op.planta || (() => ({ ok: true, ruas })), tudo: op.tudo || (() => ({ ok: true, produtos: PRODUTOS, vizinha: { id: 'good', nome: 'GOOD' } })), logout: () => ({ ok: true }),
      saidas: op.saidas || ((u) => saidasDe(u)),   /* (13/12, 10b: o que saiu — a resposta da rota, pelo período pedido na URL) */
      caminho: op.caminho || ((u) => caminhoDe(u)),   /* (13/12, 10c: as viagens) */
      /* (17/12, 6f2c: as 🏠 casas e o 📌 fixar — o corpo do POST vai em `corpos`) */
      casas: op.casas || (() => ({ ok: true, inventario_terminado: true, empresas: [], casas: [], sem_casa: [], uso_rua: {}, area_cm3: null })),
      fixar: op.fixar || ((c) => ({ ok: true, sku: c.sku, fixa: c.codigo ? { codigo: c.codigo, por: 'chefe', em: '2026-12-17T12:00:00.000Z' } : null, antes: c.codigo ? null : { codigo: 'X' } })),
      /* (20/12, 10e3b: o 📈 resultado guardado) */
      resultado: op.resultado || (() => ({ ok: true, hoje: '2026-12-19', empresas: [{ id: 'girassol', nome: 'Girassol', dias: {} }] })) };
    const outros = Object.assign({}, op.outros);   /* (o que mais o aparelho lembra: o relatório aberto, o período das saídas) */   /* (`op.tudo`/`op.planta`: a resposta de quando a tela ABRE) */
    const caixa = { document: { getElementById: el, createElement: (tag) => comTexto(no({ tag, dataset: {} })), addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; if (tp === 'keydown') ouvTecla = f; }, body: no({}) },
      location: { reload() { recarregou++; }, search: op.busca || '' },
      localStorage: op.semArmazenamento ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } }
        /* (o mapa: os testes de antes olham as FILEIRAS — o aparelho deles "lembra" 'ruas'; os do mapa na planta abrem com `mapa: null`, nada lembrado) */
        : { getItem: (k) => (k === 'galpao_relatorio_estoque' ? guardado.v : Object.prototype.hasOwnProperty.call(outros, k) ? outros[k] : k === 'galpao_relatorio_mapa' ? (op.mapa === undefined ? 'ruas' : op.mapa) : null), setItem: (k, v) => { if (k === 'galpao_relatorio_estoque') guardado.v = v; else outros[k] = String(v); },
          removeItem: (k) => { if (k === 'gbkp_logado') guardado.saiu = true; } },
      matchMedia: (q) => ({ matches: op.largo === true && q === '(min-width:1100px)' }),
      addEventListener: (tp, f) => { ouvJanela[tp] = f; }, innerHeight: op.alturaJanela === undefined ? 780 : op.alturaJanela,
      URL: { createObjectURL: (b) => { blobs.push(b); return 'blob:' + blobs.length; }, revokeObjectURL() {} },
      Blob: function (partes, opc) { this.texto = partes.join(''); this.tipo = opc && opc.type; },
      setTimeout: (f) => { f(); }, console, JSON, Date: op.agora === undefined ? Date : relogio(op.agora), String, Array, Object, Error, Number, Math, Promise, encodeURIComponent,
      fetch: async (u, opc) => {
        pedidos.push([u, (opc && opc.method) || 'GET', opc && opc.credentials, opc && opc.cache]);
        if (opc && opc.body) corpos.push([u, opc.headers && opc.headers['Content-Type'], JSON.parse(opc.body)]);
        const c = await (u === marca.PREFIXO + '/localizacao-casas' ? respostas.casas() : u === marca.PREFIXO + '/localizacao-casa-fixar' ? respostas.fixar(JSON.parse(opc.body))
          : u === marca.PREFIXO + '/enderecos-planta' ? respostas.planta() : u === marca.PREFIXO + '/localizacao-tudo' ? respostas.tudo() : u === marca.PREFIXO + '/logout' ? respostas.logout()
          : u.indexOf(marca.PREFIXO + '/galpao-relatorios-saidas') === 0 ? respostas.saidas(u) : u.indexOf(marca.PREFIXO + '/galpao-relatorios-caminho') === 0 ? respostas.caminho(u)
          : u === marca.PREFIXO + '/galpao-relatorios-resultado' ? respostas.resultado() : { _st: 404, ok: false });
        if (c instanceof Error) throw c;
        return { ok: c.ok !== false && !c._st, status: c._st || 200, json: async () => c };
      } };
    caixa.window = caixa; caixa.globalThis = caixa;
    vm.createContext(caixa);
    for (const s of scripts) vm.runInContext(s, caixa);
    const botao = (dataset, classes) => ({ disabled: false, dataset, classList: { contains: (c) => (classes || []).indexOf(c) >= 0 } });
    const clicar = (b) => ouvClique({ target: { closest: (s) => { assert.strictEqual(s, 'button'); return b; } } });
    return { caixa, el, pedidos, corpos, tecla: (ev) => ouvTecla(ev), baixadas, blobs, guardado, outros, respostas, botao, clicar, recarregou: () => recarregou, larguraPlanta, ouvJanela,
      /* (13/12) a planta: os botões que estão no desenho, em que relatório ele está e de que tamanho */
      plBotoes: () => el('plantaBotoes').innerHTML, plCasa: () => (el('plantaCaixa').parentNode ? el('plantaCaixa').parentNode.id : null),
      plTamanho: () => [el('planta').style.width, el('planta').style.height, el('plantaDesenho').style.vars['--k'], el('plantaDesenho').style.transform],
      plModo: (id) => (/data-mapa="([a-z]+)" aria-pressed="true"/.exec(el(id).innerHTML) || [])[1],
      mudarOrdemS: async (valor) => { el('sOrdenar').ouv.change({ target: { value: valor } }); await folga(); },
      mudarOrdemC: async (valor) => { el('cOrdenar').ouv.change({ target: { value: valor } }); await folga(); },
      pNumeros: () => [...el('pNumeros').innerHTML.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => m[1] + ': ' + m[2]),
      pLinhas: () => (el('pTabela').innerHTML.match(/<tr[ >]/g) || []).length - 1,
      pPrimeira: () => (/<tbody><tr[^>]*><td[^>]*>([^<]*)/.exec(el('pTabela').innerHTML) || [])[1],
      pAba: () => (/data-quebra="([a-zA-Z]+)" aria-selected="true"/.exec(el('pQuebras').innerHTML) || [])[1],
      mudarOrdemP: async (valor) => { el('pOrdenar').ouv.change({ target: { value: valor } }); await folga(); },
      cNumeros: () => [...el('cNumeros').innerHTML.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => m[1] + ': ' + m[2]),
      cLinhas: () => (el('cTabela').innerHTML.match(/<tr[ >]/g) || []).length - 1,
      cPrimeira: () => (/<tbody><tr[^>]*><td[^>]*>([^<]*)/.exec(el('cTabela').innerHTML) || [])[1],
      cAba: () => (/data-quebra="([a-z]+)" aria-selected="true"/.exec(el('cQuebras').innerHTML) || [])[1],
      cPessoa: () => (/data-pessoa="([^"]*)" aria-pressed="true"/.exec(el('cPessoas').innerHTML) || [])[1],
      sNumeros: () => [...el('sNumeros').innerHTML.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => m[1] + ': ' + m[2]),
      sLinhas: () => (el('sTabela').innerHTML.match(/<tr[ >]/g) || []).length - 1,
      sPrimeira: () => (/<tbody><tr[^>]*><td[^>]*>([^<]*)/.exec(el('sTabela').innerHTML) || [])[1],
      sAba: () => (/data-quebra="([a-z]+)" aria-selected="true"/.exec(el('sQuebras').innerHTML) || [])[1],
      relAberto: () => (/data-rel="([a-z]+)" aria-selected="true"/.exec(el('relatorios').innerHTML) || [])[1],
      doS: (nome) => JSON.parse(vm.runInContext('JSON.stringify(' + nome + ' === undefined ? null : ' + nome + ')', caixa)),
      toque: async (dataset, classes) => { clicar(botao(dataset, classes)); await folga(); },
      mudarOrdem: async (valor) => { el('ordenar').ouv.change({ target: { value: valor } }); await folga(); },
      marcados: () => JSON.parse(vm.runInContext('JSON.stringify(sel)', caixa)),
      linhas: () => (el('tabela').innerHTML.match(/<tr[ >]/g) || []).length - 1,
      primeira: () => { const m = /<tbody><tr[^>]*><td[^>]*>(?:<(?:a|button) [^>]*>)?([^<]*)/.exec(el('tabela').innerHTML); return m ? m[1].trim() : undefined; },   /* (13/12: o prédio com estoque é um botão — o texto dele) */
      abaAcesa: () => (/data-quebra="([a-z]+)" aria-selected="true"/.exec(el('quebras').innerHTML) || [])[1],
      numeros: () => [...el('numeros').innerHTML.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => m[1] + ': ' + m[2]) };
  }
  { /* abre: lê a planta e o estoque contado (com a sessão), o galpão todo marcado, por rua */
    const t = abrir(); await folga();
    assert.deepStrictEqual(t.pedidos, [[marca.PREFIXO + '/enderecos-planta', 'GET', 'same-origin', 'no-store'], [marca.PREFIXO + '/localizacao-tudo', 'GET', 'same-origin', 'no-store']]);
    assert.deepStrictEqual([t.marcados().length, t.el('titulo').textContent, t.abaAcesa(), t.linhas(), t.el('aviso').textContent, t.el('btPlanilha').disabled, t.el('mapaBox').open],
      [todos.length, '📦 Estoque de: o galpão todo', 'ruas', ruas.length, '', false, false], 'abre no galpão todo, por rua (uma linha por rua marcada); no celular o mapa vem fechado');
    assert.deepStrictEqual(t.numeros(), ['Prédios: ' + todos.length, 'Posições: 5 de 875', 'SKUs: 3', 'Unidades: 61', '⚖️ Peso: 98 kg', '📦 Volume: 4,36 m³', '💰 Custo: R$ 1.380'], 'os números do alto (o que tem "+ N sem…" vai embaixo)');
    assert.ok(/<i>\+ 1 produto sem peso<\/i>/.test(t.el('numeros').innerHTML) && /<i>4 com estoque<\/i>/.test(t.el('numeros').innerHTML));
    assert.ok(t.el('notas').innerHTML.includes('<b>Girassol</b> — 2 SKUs · 21 un.') && t.el('notas').innerHTML.includes('<b>GOOD</b> — 1 SKU · 40 un. · ⚖️ 80 kg · 📦 4 m³ · 💰 R$ 1.200'), 'cada empresa do galpão');
    assert.ok(/^lido às \d\d:\d\d$/.test(t.el('contadoAte').textContent));
    /* o pé da tela estreita: o total do que está marcado, em pedaços; o toque fecha o mapa e leva pro resultado */
    assert.deepStrictEqual([t.el('peTexto').innerHTML, t.el('pe').hidden], ['<span>' + todos.length + ' prédios</span><span>61 un.</span><span>📦 4,36 m³ + ?</span><span>💰 R$ 1.380 + ?</span>', false]);
    { const idas = []; t.el('mapaBox').open = true;
      await t.toque({ acao: 'ver' });
      assert.strictEqual(t.el('mapaBox').open, false, 'o toque no pé fecha o mapa (sem o scrollIntoView do navegador, não quebra)');
      t.el('mapaBox').open = true; t.el('resultado').scrollIntoView = function (o) { idas.push([this.id, JSON.parse(JSON.stringify(o))]); };   /* (o objeto nasce dentro da caixa do script: a cópia é que se compara) */
      await t.toque({ acao: 'ver' });
      assert.deepStrictEqual([t.el('mapaBox').open, idas, t.marcados().length], [false, [['resultado', { block: 'start', behavior: 'smooth' }]], todos.length], 'fecha o mapa e a tela vai pro resultado — sem mexer no que está marcado');
      delete t.el('resultado').scrollIntoView; }
    assert.ok(t.el('atalhos').innerHTML.includes('data-acao="tudo" aria-pressed="true"') && (t.el('mapa').innerHTML.match(/aria-pressed="true"/g) || []).length === todos.length, 'as teclas e o mapa mostram o que está marcado');
    /* limpar → nada; a tecla da rua D → a rua inteira; de novo → desmarca */
    await t.toque({ acao: 'limpar' });
    assert.deepStrictEqual([t.marcados(), t.el('titulo').textContent, t.numeros()[0], t.el('quebras').innerHTML, t.el('btPlanilha').disabled, /Nada marcado/.test(t.el('tabela').innerHTML), t.el('ordenar').hidden],
      [[], '📦 Estoque de: nada marcado', 'Prédios: 0', '', true, true, true]);
    assert.deepStrictEqual([t.el('peTexto').innerHTML, t.el('pe').hidden], ['<span>nada marcado</span>', false], 'o pé acompanha cada toque');
    assert.deepStrictEqual(JSON.parse(t.guardado.v).sel, [], 'cada toque de marcar fica lembrado na hora');
    await t.toque({ grupo: 'D:todos' }, ['rl-rua']);
    assert.deepStrictEqual([t.marcados(), t.el('titulo').textContent, t.abaAcesa(), t.linhas(), t.numeros().slice(2, 4)], [daRua('D'), '📦 Estoque de: Rua D', 'predios', 22, ['SKUs: 2', 'Unidades: 18']], 'uma rua só: por prédio (por rua não faz sentido)');
    assert.ok(!t.el('quebras').innerHTML.includes('data-quebra="ruas"') && !t.el('quebras').innerHTML.includes('data-quebra="empresas"'), 'uma rua, uma empresa: sem essas quebras');
    await t.toque({ grupo: 'D:impar' }, ['lado-bt']);
    assert.deepStrictEqual(t.marcados(), ruas.find((r) => r.rua === 'D').par.map((p) => p.codigo), 'o "esquerda · ímpares" do mapa desmarca o lado que estava todo marcado');
    await t.toque({ grupo: 'D:todos' }, ['rua-bt']);
    assert.deepStrictEqual(t.marcados().slice().sort(), daRua('D').slice().sort(), 'o "rua inteira" completa o que falta');
    /* o prédio solto no mapa: liga e desliga; a linha da tabela (data-predio, mas não é do mapa) não marca nada */
    await t.toque({ predio: 'A-01' }, ['cel']);
    assert.deepStrictEqual([t.marcados().length, t.el('titulo').textContent, t.abaAcesa(), t.linhas()], [23, '📦 Estoque de: Rua D + A-01', 'ruas', 2], 'duas ruas: volta a abrir por rua');
    await t.toque({ predio: 'A-03' }, []);
    assert.strictEqual(t.marcados().length, 23, 'só o prédio do MAPA marca');
    /* as quebras: tocar na aba; a ordem pelo título da coluna (o número começa pelo maior; de novo, inverte) */
    await t.toque({ quebra: 'predios' });
    assert.deepStrictEqual([t.abaAcesa(), t.linhas(), t.primeira()], ['predios', 23, 'A-01'], 'por prédio, na ordem da planta');
    assert.ok(t.el('tabela').innerHTML.includes('<tr data-predio="A-01"') && !/<a\b/.test(t.el('tabela').innerHTML), 'a linha de cada prédio (o código é só texto: o ?pos= do 📍 Mapeamento abre posição, não prédio)');
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.primeira(), /<th class="num" aria-sort="descending"><button type="button" data-ordem="unidades">/.test(t.el('tabela').innerHTML)], ['D-01', true], 'pelas unidades: o de mais primeiro');
    await t.toque({ ordem: 'unidades' });
    assert.ok(t.primeira() !== 'D-01' && /aria-sort="ascending"/.test(t.el('tabela').innerHTML), 'de novo: inverte');
    await t.toque({ ordem: 'codigo' });
    assert.deepStrictEqual([t.primeira(), /<option value="codigo:asc" selected>/.test(t.el('ordenar').innerHTML)], ['A-01', true], 'o texto começa pelo A — e a lista do celular acompanha');
    await t.mudarOrdem('valor:desc');
    assert.strictEqual(t.primeira(), 'D-01', 'a lista do celular: pelo custo, o maior');
    await t.mudarOrdem('');
    assert.strictEqual(t.primeira(), 'A-01', 'a lista do celular: a ordem da planta de volta');
    /* por produto: abre pelo de mais unidades — a ordem que estava no "por prédio" não vem junto; a planilha leva TODAS as linhas, na
       ordem da tela, com o BOM */
    await t.toque({ ordem: 'codigo' });
    assert.ok(/<th class="nome" aria-sort="ascending">/.test(t.el('tabela').innerHTML));
    await t.toque({ quebra: 'produtos' });
    assert.deepStrictEqual([t.abaAcesa(), t.primeira(), t.linhas(), /aria-sort="descending"><button type="button" data-ordem="unidades">/.test(t.el('tabela').innerHTML), (t.el('tabela').innerHTML.match(/aria-sort/g) || []).length],
      ['produtos', 'Disco 115', 2, true, 1]);
    await t.toque({ ordem: 'nome' });
    assert.strictEqual(t.primeira(), 'Disco 115');
    await t.toque({ ordem: 'nome' });
    assert.strictEqual(t.primeira(), 'Lixa 80', 'pelo nome, de trás pra frente');
    await t.toque({ acao: 'planilha' });
    assert.deepStrictEqual([t.blobs.length, t.blobs[0].tipo, t.blobs[0].texto, t.baixadas.map((b) => [/^estoque-rua-d-a-01-por-produto-\d{4}-\d\d-\d\d\.csv$/.test(b.nome), b.href])],
      [1, 'text/csv;charset=utf-8', '\ufeffSKU;Produto;Empresa;Unidades;Posições;Peso (kg);Volume (m³);Custo (R$)\r\nB;Lixa 80;Girassol;3;1;;;\r\nA;Disco 115;Girassol;18;3;18;0,36;180\r\n', [[true, 'blob:1']]]);
    /* lembrado no aparelho: o que estava marcado, a quebra e a ordem */
    assert.deepStrictEqual(JSON.parse(t.guardado.v), { sel: t.marcados(), quebra: 'produtos', ordem: { coluna: 'nome', sentido: 'desc' } });
    /* o 🏭 Galpão todo: marca tudo; com tudo marcado, desmarca */
    await t.toque({ acao: 'tudo' });
    assert.strictEqual(t.marcados().length, todos.length);
    await t.toque({ acao: 'tudo' });
    assert.deepStrictEqual(t.marcados(), []);
    /* o botão parado não faz nada; o que não é botão também não */
    t.clicar({ disabled: true, dataset: { acao: 'tudo' }, classList: { contains: () => false } }); await folga();
    t.clicar(null); await folga();
    assert.deepStrictEqual(t.marcados(), []);
    /* 🔄 Atualizar: lê de novo, e o que está marcado fica */
    await t.toque({ grupo: 'B:todos' }, ['rl-rua']);
    const n = t.pedidos.length;
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.pedidos.length - n, t.el('titulo').textContent, t.numeros()[3]], [2, '📦 Estoque de: Rua B', 'Unidades: 40']);
    /* 🚪 Sair */
    await t.toque({ acao: 'sair' });
    assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1], t.recarregou(), t.guardado.saiu], [[marca.PREFIXO + '/logout', 'POST', 'same-origin', 'no-store'], 1, true]); }
  { /* a 2ª vez neste aparelho: o que estava marcado (o prédio que não existe mais sai), a quebra e a ordem */
    const t = abrir({ guardado: JSON.stringify({ sel: ['D-01', 'D-03', 'QQ-99'], quebra: 'produtos', ordem: { coluna: 'unidades', sentido: 'asc' } }), largo: true }); await folga();
    assert.deepStrictEqual([t.marcados(), t.el('titulo').textContent, t.abaAcesa(), t.primeira(), t.el('mapaBox').open], [['D-01', 'D-03'], '📦 Estoque de: 2 prédios: D-01 e D-03', 'produtos', 'Lixa 80', true], 'no notebook o mapa já vem aberto');
    /* a quebra lembrada que a seleção não tem (por rua, com uma rua só): a da seleção — e a ordem lembrada não vai junto */
    const t2 = abrir({ guardado: JSON.stringify({ sel: ['D-01'], quebra: 'ruas', ordem: { coluna: 'unidades', sentido: 'asc' } }) }); await folga();
    assert.deepStrictEqual([t2.abaAcesa(), /aria-sort/.test(t2.el('tabela').innerHTML)], ['predios', false]);
    /* o guardado estragado, ou de outro formato: o galpão todo */
    for (const g of ['{x', '[]', '"oi"', '{"sel":"D-01"}', 'null']) { const t3 = abrir({ guardado: g }); await folga(); assert.strictEqual(t3.marcados().length, todos.length, g); }
    /* sem o armazenamento do navegador (aba anônima, bloqueado): segue, sem lembrar */
    const t4 = abrir({ semArmazenamento: true }); await folga();
    assert.strictEqual(t4.marcados().length, todos.length);
    await t4.toque({ acao: 'limpar' });
    assert.deepStrictEqual([t4.marcados(), t4.el('titulo').textContent], [[], '📦 Estoque de: nada marcado']); }
  { /* NÃO CARREGOU: nenhum número (não se sabe — nunca zero), o motivo e o "Tentar de novo"; depois, carrega */
    const t = abrir({ tudo: () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem' }) }); await folga();
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('aviso').className, t.el('aviso').filhos.map((b) => [b.tag, b.dataset.acao, b.textContent]), t.el('numeros').innerHTML, t.el('notas').innerHTML, t.el('tabela').innerHTML, t.el('btPlanilha').disabled, t.el('contadoAte').textContent],
      ['⚠️ Não carregou o estoque contado: não consegui ler a contagem', 'msg erro', [['button', 'atualizar', 'Tentar de novo']], '', '', '', true, '']);
    assert.deepStrictEqual([t.el('peTexto').innerHTML, t.el('pe').hidden], ['', true], 'sem os números, o pé não aparece (não há total pra dizer)');
    /* (Codex #1287) a PLANTA veio — ela vale mesmo sem o estoque: o mapa e as teclas desenham (o que estava marcado: o galpão todo), só os
       números é que não se sabem */
    assert.deepStrictEqual([t.marcados().length, /data-acao="tudo" aria-pressed="true"/.test(t.el('atalhos').innerHTML), t.el('mapa').innerHTML.length > 1000, t.el('titulo').textContent],
      [todos.length, true, true, '📦 Estoque de: o galpão todo'], 'a planta que chegou desenha o mapa, mesmo com o estoque fora do ar');
    t.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('aviso').filhos.length, t.numeros()[3]], ['', 0, 'Unidades: 61']);
    /* lendo de novo com a planta MUDADA (um prédio tirado nos 🏷️ Endereços): ele sai do que está marcado — o 🏭 Galpão todo continua
       sendo o galpão todo, e um toque nele desmarca tudo (não fica um prédio fantasma segurando a conta) */
    { const menor = JSON.parse(JSON.stringify(ruas)), rn = menor[menor.length - 1], fora = (rn.par.length ? rn.par : rn.impar).pop().codigo;
      const guardada = t.respostas.planta;
      t.respostas.planta = () => ({ ok: true, ruas: menor });
      await t.toque({ acao: 'atualizar' });
      assert.deepStrictEqual([t.marcados().length, t.marcados().indexOf(fora), t.el('titulo').textContent, t.numeros()[0], /data-acao="tudo" aria-pressed="true"/.test(t.el('atalhos').innerHTML)],
        [todos.length - 1, -1, '📦 Estoque de: o galpão todo', 'Prédios: ' + (todos.length - 1), true], 'o prédio que saiu da planta (' + fora + ') sai do que está marcado');
      await t.toque({ acao: 'tudo' });
      assert.deepStrictEqual(t.marcados(), [], 'um toque no 🏭 Galpão todo desmarca tudo');
      t.respostas.planta = guardada;
      await t.toque({ acao: 'atualizar' }); await t.toque({ acao: 'tudo' });
      assert.strictEqual(t.marcados().length, todos.length); }
    /* depois de ter carregado, a leitura que falha TIRA os números da tela (podem ter mudado) */
    t.respostas.tudo = () => new Error('rede');
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('numeros').innerHTML, t.el('tabela').innerHTML], ['⚠️ Não carregou o estoque contado: sem resposta do servidor (a internet caiu?) — tente de novo', '', '']);
    /* as DUAS pelo mesmo motivo (a internet caiu): dito uma vez só; por motivos diferentes: cada uma com o dela */
    t.respostas.planta = () => new Error('rede');
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('numeros').innerHTML, t.el('mapa').innerHTML.length > 1000], ['⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', '', true], '(a planta de antes continua desenhada)');
    t.respostas.planta = () => ({ _st: 500, ok: false, erro: 'planta fora' });
    await t.toque({ acao: 'atualizar' });
    assert.strictEqual(t.el('aviso').textContent, '⚠️ Não carregou a planta do galpão: planta fora · e o estoque contado: sem resposta do servidor (a internet caiu?) — tente de novo');
    /* o estoque que veio SEM a planta nova não vira número (a conta é feita em cima dela) */
    t.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('numeros').innerHTML, t.el('tabela').innerHTML], ['⚠️ Não carregou a planta do galpão: planta fora', '', '']);
    t.respostas.planta = () => ({ ok: true, ruas });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.numeros()[3]], ['', 'Unidades: 61'], 'as duas de volta: os números voltam');
    /* a planta que não veio: sem mapa e sem números */
    const t2 = abrir({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }) }); await folga();
    assert.deepStrictEqual([t2.el('aviso').textContent, t2.el('mapa').innerHTML, t2.el('atalhos').innerHTML, t2.el('numeros').innerHTML], ['⚠️ Não carregou a planta do galpão: planta', '', '', '']);
    /* a resposta "ok" que veio SEM a lista (a planta ou o estoque contado): não dá pra ler — não é galpão vazio (zero na tela) */
    for (const [o, falta] of [[{ tudo: () => ({ ok: true }) }, 'o estoque contado'], [{ tudo: () => ({ ok: true, produtos: null }) }, 'o estoque contado'], [{ tudo: () => ({ ok: true, produtos: { 0: PRODUTOS[0] } }) }, 'o estoque contado'],
      [{ planta: () => ({ ok: true }) }, 'a planta do galpão'], [{ planta: () => ({ ok: true, ruas: 'x' }) }, 'a planta do galpão']]) {
      const t5 = abrir(o); await folga();
      assert.deepStrictEqual([t5.el('aviso').textContent, t5.el('aviso').filhos.length, t5.el('numeros').innerHTML, t5.el('tabela').innerHTML, t5.el('atalhos').innerHTML === '', t5.el('btPlanilha').disabled],
        ['⚠️ Não carregou: o servidor respondeu sem ' + falta, 1, '', '', falta === 'a planta do galpão', true], 'sem ' + falta + ': nenhum número, o motivo e o Tentar de novo (as teclas e o mapa só com a planta)');
    }
    /* a planta que veio SEM prédio nenhum (todos tirados): a tela diz — não fica em branco */
    { const t6 = abrir({ planta: () => ({ ok: true, ruas: [] }) }); await folga();
      assert.deepStrictEqual([t6.el('aviso').textContent, t6.el('numeros').innerHTML, t6.el('atalhos').innerHTML, t6.el('tabela').innerHTML, t6.el('btPlanilha').disabled],
        ['', '', '', '<div class="msg">A planta do galpão não tem prédio nenhum — eles são cadastrados em 🏷️ Endereços.</div>', true]); }
    /* a sessão que caiu: avisa e abre a tela de entrar */
    const t3 = abrir({ tudo: () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }) }); await folga();
    assert.deepStrictEqual([/^⚠️ Não carregou o estoque contado: a sessão caiu/.test(t3.el('aviso').textContent), t3.recarregou() >= 1], [true, true]);
    /* (a sessão cai pras duas: o motivo, igual, é dito uma vez) */
    const t7 = abrir({ tudo: () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }), planta: () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }) }); await folga();
    assert.deepStrictEqual([/^⚠️ Não carregou: a sessão caiu \(ela cai todo dia à meia-noite\) — abrindo a tela de entrar…$/.test(t7.el('aviso').textContent), t7.recarregou() >= 1], [true, true], t7.el('aviso').textContent); }
  { /* o que o servidor disse que FALTOU é dito: a outra empresa do galpão, os pesos, a tabela do Bling */
    const t = abrir({ tudo: () => ({ ok: true, produtos: PRODUTOS.slice(0, 2), vizinha: { id: 'good', nome: 'GOOD', erro: 'fora' }, pesos_erro: 'sem o estoque contado da GOOD, o peso não fecha', tabela_erro: 'sem a tabela do Bling' }) }); await folga();
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('aviso').className, t.numeros()[3]],
      ['⚠️ O estoque contado da GOOD não carregou: o relatório está SEM os produtos dela.\n⚖️ sem o estoque contado da GOOD, o peso não fecha\n📦 sem a tabela do Bling', 'msg erro', 'Unidades: 21']);
    /* (13/12, anotado no #1291) sem o estoque da GOOD, a posição dela pareceria livre: as posições são "com estoque da Girassol", sem "livres" */
    assert.deepStrictEqual([/% com estoque da Girassol</.test(t.el('numeros').innerHTML), /livre/.test(t.el('numeros').innerHTML)], [true, false], 'sem o estoque da outra empresa, o 📦 contou posições livres: ' + t.el('numeros').innerHTML);
    const t2 = abrir({ tudo: () => ({ ok: true, produtos: PRODUTOS, vizinha: { id: 'good', erro: 'fora' } }) }); await folga();
    assert.strictEqual(t2.el('aviso').textContent, '⚠️ O estoque contado da outra empresa do galpão não carregou: o relatório está SEM os produtos dela.'); }
  { /* o Sair que não saiu: diz (e não recarrega) */
    const t = abrir(); await folga();
    t.respostas.logout = () => ({ _st: 500, ok: false });
    await t.toque({ acao: 'sair' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.recarregou()], ['⚠️ Não saiu: o servidor respondeu HTTP 500', 0]); }

  /* ═══ C1 — o que tem no prédio (13/12) ═══ */
  { const t = abrir(); await folga();
    const linhaDet = () => (t.el('tabela').innerHTML.match(/<tr class="rl-det-linha"><td colspan="7">([\s\S]*?)<\/td><\/tr>/) || [])[1];
    const abertoNaTabela = () => (/<tr data-predio="([^"]+)" data-aberto="1">/.exec(t.el('tabela').innerHTML) || [])[1];
    await t.toque({ quebra: 'predios' });
    assert.deepStrictEqual([(t.el('tabela').innerHTML.match(/class="rl-ver" data-ver-predio="([^"]+)" aria-expanded="false"/g) || []).map((x) => x.split('"')[3]), t.el('eDetalhe').hidden, t.el('eDetalhe').innerHTML, linhaDet()],
      [['A-01', 'B-01', 'D-01', 'D-03'], true, '', undefined], 'os prédios com estoque viram botão; nada aberto');
    await t.toque({ verPredio: 'D-01' });
    const det = t.el('eDetalhe').innerHTML;
    assert.ok(det.startsWith('<div class="rl-det"><div class="rl-det-tit"><b>📦 D-01</b><span>2 SKUs · 13 un.') && /<b>Disco 115<\/b><small>A · Girassol<\/small><span class="rl-det-n">10 un\. · ⚖️ 10 kg · 📦 0,2 m³ · 💰 R\$ 100<\/span><span class="rl-det-onde">📍 D-01-01-01 \(10\)<\/span>/.test(det) &&
      /<b>Lixa 80<\/b><small>B · Girassol<\/small><span class="rl-det-n">3 un\.<\/span><span class="rl-det-onde">📍 D-01-02-01 \(3\)<\/span>/.test(det), det);
    assert.deepStrictEqual([t.el('eDetalhe').hidden, linhaDet() === det, abertoNaTabela(), t.doS('predioAberto'), /data-ver-predio="D-01" aria-expanded="true"/.test(t.el('tabela').innerHTML)], [false, true, 'D-01', 'D-01', true],
      'o mesmo detalhe no quadro do mapa (notebook) e na linha de baixo (celular)');
    await t.toque({ verPredio: 'D-01' });
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden, t.el('eDetalhe').innerHTML, linhaDet(), abertoNaTabela()], [null, true, '', undefined, undefined], 'de novo no mesmo: fecha');
    await t.toque({ verPredio: 'D-03' }); await t.toque({ verPredio: 'B-01' });
    assert.deepStrictEqual([t.doS('predioAberto'), abertoNaTabela(), /<b>📦 B-01<\/b>/.test(t.el('eDetalhe').innerHTML), /<b>Da GOOD<\/b><small>G · GOOD<\/small>/.test(linhaDet())], ['B-01', 'B-01', true, true], 'outro: troca (um aberto por vez)');
    await t.toque({ acao: 'ver-fechar' });
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden, linhaDet()], [null, true, undefined], 'o ✕ fecha');
    /* a ordem não fecha (o aberto vai junto com a linha dele); outra aba fecha — e voltar não reabre */
    await t.toque({ verPredio: 'D-01' }); await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.primeira(), abertoNaTabela(), t.el('eDetalhe').hidden, /<tr data-predio="D-01" data-aberto="1">[\s\S]*?<\/tr><tr class="rl-det-linha">/.test(t.el('tabela').innerHTML)], ['B-01', 'D-01', false, true]);
    await t.toque({ quebra: 'produtos' });
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden, /rl-det-linha|rl-ver/.test(t.el('tabela').innerHTML)], [null, true, false]);
    await t.toque({ quebra: 'predios' });
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden], [null, true]);
    /* desmarcar o prédio aberto fecha; o prédio que ficou sem estoque na leitura nova, também */
    await t.toque({ verPredio: 'D-01' }); await t.toque({ predio: 'D-01' }, ['cel']);
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden, t.marcados().indexOf('D-01')], [null, true, -1]);
    await t.toque({ predio: 'D-01' }, ['cel']); await t.toque({ quebra: 'predios' }); await t.toque({ verPredio: 'D-03' });
    t.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS.map((x) => Object.assign({}, x, { locais: x.locais.filter((l) => !/^D-03/.test(l.endereco)) })) });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.doS('predioAberto'), t.el('eDetalhe').hidden, /data-ver-predio="D-03"/.test(t.el('tabela').innerHTML)], [null, true, false], 'o D-03 ficou vazio: fecha (e deixa de ser botão)');
    /* não fica lembrado no aparelho (é de cada olhada) */
    await t.toque({ verPredio: 'D-01' });
    assert.deepStrictEqual(Object.keys(JSON.parse(t.guardado.v)), ['sel', 'quebra', 'ordem']);
    /* a marcação e o estilo: o quadro do detalhe logo depois do título do quadro de marcar (no notebook ele gruda na tela, ao lado da
       tabela); só no notebook ele aparece e só no celular a linha de baixo; o prédio-botão do tamanho do texto */
    assert.ok(telaHtml.includes('<div class="tit"><h2>📦 Estoque de…</h2><small>marque o que entra</small></div>\n      <div id="eDetalhe" hidden></div>\n      <div class="rl-atalhos" id="atalhos"></div>'));
    const css = telaHtml.slice(telaHtml.indexOf('<style>'), telaHtml.indexOf('</style>')), m = css.indexOf('#eDetalhe{display:none}'), w = css.indexOf('@media (min-width:1100px){', m);
    assert.ok(m > 0 && w > m && css.slice(w, css.indexOf('}\n', css.indexOf('.rl-tab tr.rl-det-linha{display:none}', w)) + 2).includes('#eDetalhe:not([hidden]){display:block;') && css.indexOf('.rl-tab tr.rl-det-linha{display:none}', w) > w &&
      css.indexOf('.rl-tab tr.rl-det-linha{display:none}') === css.indexOf('.rl-tab tr.rl-det-linha{display:none}', w), 'o quadro ao lado só no notebook; a linha de baixo some só lá');
    assert.ok(css.includes('.rl-tab button.rl-ver{margin:0;padding:0;border:0;background:none;') && /@media \(max-width:760px\)\{[\s\S]*\.rl-tab tr\.rl-det-linha td\{flex:0 0 100%;white-space:normal;/.test(css) && css.includes('.rl-det-foto{flex:none;width:34px;height:34px;') &&
      css.includes('.rl-det-lista li{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid #3b4868;'), 'a foto pequena e a divisão entre um produto e outro; no celular a linha de baixo na largura toda');
  }

  /* ═══ C2 — 🔥 O QUE MAIS SAI rodando (13/12, 10b) ═══ */
  const URL_S = marca.PREFIXO + '/galpao-relatorios-saidas';
  const pedS = (t) => t.pedidos.filter((p) => p[0].indexOf(URL_S) === 0).map((p) => p[0].slice(URL_S.length));
  const pedPlanta = (t) => t.pedidos.filter((p) => p[0] === marca.PREFIXO + '/enderecos-planta').length;
  const lemS = (t) => { try { return JSON.parse(t.outros.galpao_relatorio_saidas) || {}; } catch (e) { return {}; } };   /* (o que o aparelho lembra do 🔥; nada lembrado = {}) */
  { /* abre no 📦 Estoque: o 2º relatório nem é pedido; a aba dele abre, pede os 30 dias e desenha */
    const t = abrir(); await folga();
    assert.deepStrictEqual([t.relAberto(), t.el('relEstoque').hidden, t.el('relSaidas').hidden, pedS(t), t.outros], ['estoque', false, true, [], {}], 'abre no 📦 Estoque (e abrir não é "lembrar": nada gravado)');
    assert.strictEqual(t.el('relatorios').innerHTML, '<button type="button" role="tab" data-rel="estoque" aria-selected="true">📦 Estoque</button><button type="button" role="tab" data-rel="saidas" aria-selected="false">🔥 O que mais sai</button><button type="button" role="tab" data-rel="caminho" aria-selected="false">🚶 O caminho</button><button type="button" role="tab" data-rel="parado" aria-selected="false">🧊 Parado e espaço</button><button type="button" role="tab" data-rel="espaco" aria-selected="false">📏 Espaço</button><button type="button" role="tab" data-rel="casas" aria-selected="false">🏠 Casas</button><button type="button" role="tab" data-rel="resultado" aria-selected="false">📈 Resultado</button><button type="button" role="tab" data-rel="peso" aria-selected="false">⚖️ Peso</button>');
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.relAberto(), t.el('relEstoque').hidden, t.el('relSaidas').hidden, pedS(t), t.pedidos[t.pedidos.length - 1].slice(1), t.outros.galpao_relatorio_aberto],
      ['saidas', true, false, ['?dias=30'], ['GET', 'same-origin', 'no-store'], 'saidas'], 'a aba abre o relatório, pede os 30 dias (com a sessão) e fica lembrada');
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros(), t.el('sAbc').textContent, t.sAba(), t.sLinhas(), t.sPrimeira(), t.el('sPlanilha').disabled, t.el('sLimpar').hidden, t.el('sAviso').textContent, t.el('sLegenda').hidden, t.el('sOrdenar').hidden],
      ['🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12)', ['Saídas: 18', 'Unidades: 670', 'Produtos: 3', 'Posições: 4', 'Listas: 5', 'Por dia: 5'], 'Classe A: 2 produtos fazem 94% das saídas · B: 1 · C: 0', 'produtos', 3, 'Nome KJ-1', false, true, '', false, false]);
    assert.ok(/^lido às \d\d:\d\d$/.test(t.el('sLido').textContent) && (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length === todos.length && t.el('sCalor').innerHTML.includes('class="cl-p q5" data-filtro-predio="D-01" aria-pressed="false" title="D-01: 11 saídas · 160 un."><b>01</b><small>11</small>'),
      'o mapa de calor: um quadrinho por prédio da planta; o que mais sai no tom mais forte');
    assert.ok(t.el('sPeriodos').innerHTML.includes('data-dias="30" aria-pressed="true"') && t.el('sMetricas').innerHTML.includes('data-metrica="vezes" aria-pressed="true"') && t.el('sDias').innerHTML.includes('title="13/12: 10 saídas · 120 un."') && t.el('sNotas').innerHTML === '');
    assert.deepStrictEqual([t.el('sPeTexto').innerHTML, t.el('sPe').hidden], ['<span>o galpão todo</span><span>18 saídas</span><span>670 un.</span>', false], 'o pé da tela estreita');
    /* de volta ao 📦 Estoque e de novo ao 🔥: não pede outra vez (já tem) */
    await t.toque({ rel: 'estoque' });
    assert.deepStrictEqual([t.relAberto(), t.el('relEstoque').hidden, t.el('relSaidas').hidden, t.outros.galpao_relatorio_aberto], ['estoque', false, true, 'estoque']);
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([pedS(t), t.sNumeros()[0]], [['?dias=30'], 'Saídas: 18'], 'voltou: o que já tinha, sem pedir de novo');
    await t.toque({ rel: 'nao-existe' });
    assert.strictEqual(t.relAberto(), 'estoque', 'a aba que não existe: o 📦 Estoque');
    await t.toque({ rel: 'saidas' });

    /* o PERÍODO: outro pede de novo — e os números do de antes SAEM na hora (não ficam com o nome do período novo em cima) */
    let soltar = null;
    t.respostas.saidas = (u) => new Promise((ok) => { soltar = () => ok(saidasDe(u)); });
    t.clicar(t.botao({ dias: '7' })); await folga();
    assert.deepStrictEqual([pedS(t).slice(-1), t.el('sNumeros').innerHTML, t.el('sCalor').innerHTML, t.el('sTabela').innerHTML, t.el('sTitulo').textContent, t.el('sAtualizar').disabled, t.el('sPe').hidden, t.el('sPlanilha').disabled, t.el('sPeriodos').innerHTML.includes('data-dias="7" aria-pressed="true"')],
      [['?dias=7'], '', '', '<div class="msg">carregando as saídas…</div>', '🔥 O que mais saiu', true, true, true, true], 'enquanto os 7 dias não chegam: nenhum número dos 30');
    soltar(); await folga();
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros().slice(0, 2), t.sLinhas(), t.el('sAtualizar').disabled, lemS(t)], ['🔥 O que mais saiu — os últimos 7 dias (12/12 a 13/12)', ['Saídas: 12', 'Unidades: 130'], 1, false, { dias: 7, metrica: 'vezes', quebra: null, ordem: null }]);
    /* a resposta ATRASADA de um período que a pessoa já trocou não entra */
    const soltas = [];
    t.respostas.saidas = (u) => new Promise((ok) => { soltas.push(() => ok(saidasDe(u))); });
    t.clicar(t.botao({ dias: '15' })); await folga(); t.clicar(t.botao({ dias: '0' })); await folga();
    soltas[1](); await folga();
    assert.deepStrictEqual([pedS(t).slice(-2), t.el('sTitulo').textContent, t.sNumeros()[0]], [['?dias=15', ''], '🔥 O que mais saiu — desde o começo (10/12 a 13/12)', 'Saídas: 18'], '"tudo" pede sem os dias');
    soltas[0](); await folga();
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.doS('sDias'), t.el('sAtualizar').disabled], ['🔥 O que mais saiu — desde o começo (10/12 a 13/12)', 0, false], 'a dos 15 dias chegou depois: não pisa em cima do "tudo"');
    /* … nem a FALHA atrasada de um período já trocado (não apaga o que chegou depois) */
    const falhas = [];
    t.respostas.saidas = (u) => new Promise((ok, ruim) => { falhas.push([() => ok(saidasDe(u)), () => ruim(new Error('caiu'))]); });
    t.clicar(t.botao({ dias: '15' })); await folga(); t.clicar(t.botao({ dias: '0' })); await folga();
    falhas[1][0](); await folga(); falhas[0][1](); await folga();
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros()[0], t.el('sAviso').textContent, t.el('sAtualizar').disabled], ['🔥 O que mais saiu — desde o começo (10/12 a 13/12)', 'Saídas: 18', '', false], 'a falha dos 15 dias chegou depois: o "tudo" fica');
    t.respostas.saidas = (u) => saidasDe(u);
    /* o mesmo período de novo, ou um que não é tecla: nada é pedido */
    const antes = pedS(t).length;
    await t.toque({ dias: '0' }); await t.toque({ dias: '5' }); await t.toque({ dias: 'x' });
    assert.deepStrictEqual([pedS(t).length, t.doS('sDias')], [antes, 0]);
    /* o 🔄: lê de novo o mesmo período, com o que estava na tela no lugar até chegar */
    t.respostas.saidas = (u) => new Promise((ok) => { soltar = () => ok(saidasDe(u)); });
    t.clicar(t.botao({ acao: 's-atualizar' })); await folga();
    assert.deepStrictEqual([pedS(t).length, t.sNumeros()[0], t.el('sAtualizar').disabled], [antes + 1, 'Saídas: 18', true], 'lendo de novo: o de antes continua na tela (é do mesmo período)');
    soltar(); await folga();
    t.respostas.saidas = (u) => saidasDe(u);

    /* a MÉTRICA: sem pedir nada, o mapa, a ordem e a classe passam a ser das unidades */
    await t.toque({ metrica: 'unidades' });
    assert.deepStrictEqual([pedS(t).length, t.sPrimeira(), t.el('sAbc').textContent, lemS(t).metrica, t.el('sMetricas').innerHTML.includes('data-metrica="unidades" aria-pressed="true"'),
      t.el('sCalor').innerHTML.includes('class="cl-p q5" data-filtro-predio="A-01" aria-pressed="false" title="A-01: 5 saídas · 500 un."><b>01</b><small>500</small>')],
    [antes + 1, 'Nome GD-9', 'Classe A: 2 produtos fazem 94% das unidades · B: 1 · C: 0', 'unidades', true, true]);
    await t.toque({ metrica: 'qualquer' });
    assert.strictEqual(t.doS('sMetrica'), 'vezes', 'a métrica que não existe é "vezes"');

    /* o FILTRO: o toque num prédio do mapa mostra só o dali; de novo no mesmo, volta o galpão todo; a rua; o ✕ */
    await t.toque({ filtroPredio: 'D-01' });
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros(), t.sAba(), t.el('sQuebras').innerHTML.includes('data-quebra="predios"'), t.el('sLimpar').hidden, t.el('sDias').innerHTML, t.el('sPeTexto').innerHTML, pedS(t).length],
      ['🔥 O que mais saiu — desde o começo (10/12 a 13/12) · só prédio D-01', ['Saídas: 11', 'Unidades: 160', 'Produtos: 2', 'Posições: 2'], 'produtos', false, false, '', '<span>prédio D-01</span><span>11 saídas</span><span>160 un.</span>', antes + 1],
      'só o D-01 (sem pedir nada ao servidor): os números dali, sem "por prédio"; as listas e os dias (que são do galpão todo) saem');
    assert.ok(t.el('sCalor').innerHTML.includes('data-filtro-predio="D-01" aria-pressed="true"') && (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length === todos.length && /<i>61% do galpão<\/i>/.test(t.el('sNumeros').innerHTML), 'o mapa continua inteiro, com o prédio marcado');
    await t.toque({ filtroPredio: 'D-01' });
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros()[0], t.el('sLimpar').hidden, t.doS('sFiltro')], ['🔥 O que mais saiu — desde o começo (10/12 a 13/12)', 'Saídas: 18', true, null], 'de novo no mesmo: o galpão todo');
    await t.toque({ filtroRua: 'D' });
    assert.deepStrictEqual([t.el('sTitulo').textContent.slice(-10), t.sNumeros()[0], t.doS('sFiltro'), t.el('sQuebras').innerHTML.includes('data-quebra="predios"'), t.el('sQuebras').innerHTML.includes('data-quebra="ruas"')], ['· só Rua D', 'Saídas: 13', { rua: 'D' }, true, false]);
    await t.toque({ filtroRua: 'D' });
    assert.deepStrictEqual([t.doS('sFiltro'), t.sNumeros()[0], t.el('sLimpar').hidden], [null, 'Saídas: 18', true], 'de novo na mesma rua: o galpão todo');
    await t.toque({ filtroRua: 'D' });
    await t.toque({ filtroPredio: 'A-01' });
    assert.deepStrictEqual(t.doS('sFiltro'), { predio: 'A-01' }, 'o prédio no lugar da rua');
    await t.toque({ filtroRua: 'B' });
    assert.deepStrictEqual([t.doS('sFiltro'), t.sNumeros()[0], t.el('sTabela').innerHTML, t.el('sPlanilha').disabled, t.el('sOrdenar').hidden, t.el('sQuebras').innerHTML], [{ rua: 'B' }, 'Saídas: 0', '<div class="msg">Nada saiu da Rua B neste período.</div>', true, true, ''], 'dali não saiu nada: dito');
    await t.toque({ filtroPredio: 'B-02' });
    assert.strictEqual(t.el('sTabela').innerHTML, '<div class="msg">Nada saiu do prédio B-02 neste período.</div>');
    await t.toque({ filtroPredio: '<img src=x onerror=1>' });
    assert.strictEqual(t.el('sTabela').innerHTML, '<div class="msg">Nada saiu do prédio &lt;img src=x onerror=1&gt; neste período.</div>', 'o nome do filtro (vem do botão tocado) vai escapado pra dentro da página');
    assert.strictEqual(t.el('sTitulo').textContent.slice(-33), '· só prédio <img src=x onerror=1>', '(no título é texto)');
    await t.toque({ acao: 's-limpar' });
    assert.deepStrictEqual([t.doS('sFiltro'), t.sNumeros()[0], t.el('sLimpar').hidden], [null, 'Saídas: 18', true]);

    /* as QUEBRAS e a ORDEM: com o 🔥 aberto são dele — as do 📦 Estoque não mexem (e o contrário) */
    const estoqueAntes = [t.abaAcesa(), t.guardado.v];
    await t.toque({ quebra: 'posicoes' });
    assert.deepStrictEqual([t.sAba(), t.sLinhas(), t.sPrimeira(), [t.abaAcesa(), t.guardado.v], lemS(t).quebra], ['posicoes', 4, 'D-01-01-01', estoqueAntes, 'posicoes'], 'por posição — no 🔥; o 📦 Estoque não mudou');
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.sPrimeira(), t.doS('sOrdem'), /<th class="num" aria-sort="descending"><button type="button" data-ordem="unidades">/.test(t.el('sTabela').innerHTML)], ['A-01-01-01', { coluna: 'unidades', sentido: 'desc' }, true], 'pelas unidades: a de mais primeiro');
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.sPrimeira(), t.doS('sOrdem').sentido], ['D-03-01-01', 'asc'], 'de novo: inverte');
    await t.toque({ ordem: 'endereco' });
    assert.deepStrictEqual([t.sPrimeira(), t.doS('sOrdem')], ['A-01-01-01', { coluna: 'endereco', sentido: 'asc' }], 'a posição (texto) começa pelo A');
    await t.mudarOrdemS('vezes:asc');
    assert.deepStrictEqual([t.sPrimeira(), t.doS('sOrdem'), lemS(t).ordem, t.el('sOrdenar').innerHTML.includes('<option value="vezes:asc" selected>')], ['D-01-02-01', { coluna: 'vezes', sentido: 'asc' }, { coluna: 'vezes', sentido: 'asc' }, true], 'a lista de ordenar do celular');
    await t.mudarOrdemS('');
    assert.deepStrictEqual([t.sPrimeira(), t.doS('sOrdem')], ['D-01-01-01', null], 'a ordem de sempre: o que mais sai primeiro');
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual(t.doS('sOrdem'), { coluna: 'unidades', sentido: 'desc' });
    await t.toque({ quebra: 'produtos' });
    assert.deepStrictEqual([t.sAba(), t.doS('sOrdem'), t.sPrimeira(), /aria-sort/.test(t.el('sTabela').innerHTML)], ['produtos', null, 'Nome KJ-1', false], 'outra quebra: a ordem dela começa do zero (não herda a das posições)');
    /* a quebra que o filtro não tem ("por prédio" com um prédio filtrado): a tela mostra por produto — e a escolha fica pra quando o filtro sair */
    await t.toque({ quebra: 'predios' }); await t.toque({ filtroPredio: 'D-01' });
    assert.deepStrictEqual([t.sAba(), t.doS('sQuebra')], ['produtos', 'predios']);
    await t.toque({ acao: 's-limpar' });
    assert.deepStrictEqual([t.sAba(), t.sPrimeira()], ['predios', 'D-01']);
    /* no 📦 Estoque, a aba e o título da coluna são dele */
    await t.toque({ rel: 'estoque' });
    await t.toque({ quebra: 'produtos' });
    assert.deepStrictEqual([t.abaAcesa(), t.doS('sQuebra')], ['produtos', 'predios'], 'com o 📦 Estoque aberto, a aba é dele');
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.doS('ordem'), t.doS('sOrdem')], [{ coluna: 'unidades', sentido: 'asc' }, null], '… e o título da coluna também (o produto já abre pelo de mais unidades: o toque inverte)');
    await t.toque({ rel: 'saidas' });

    /* a PLANILHA da quebra aberta: todas as linhas, na ordem da tela, com o BOM */
    await t.toque({ quebra: 'ruas' });
    await t.toque({ acao: 's-planilha' });
    assert.deepStrictEqual([t.baixadas.length, /^saidas-tudo-por-rua-\d{4}-\d\d-\d\d\.csv$/.test(t.baixadas[0].nome), t.blobs[0].tipo, t.blobs[0].texto], [1, true, 'text/csv;charset=utf-8', '\ufeffRua;Saídas (vezes);Unidades;% do total;Prédios;Posições;Produtos\r\nD;13;170;72,22;2;3;2\r\nA;5;500;27,78;1;1;1\r\n']);
    await t.toque({ filtroRua: 'D' }); await t.toque({ quebra: 'posicoes' }); await t.toque({ acao: 's-planilha' });
    assert.ok(/^saidas-tudo-rua-d-por-posicao-/.test(t.baixadas[1].nome) && t.blobs[1].texto.split('\r\n').length === 5, 'com o filtro: o nome diz de onde, e só as linhas dali');
    /* o pé leva pro resultado (sem o scrollIntoView do navegador, não quebra) */
    const idas = [];
    await t.toque({ acao: 's-ver' });
    t.el('sResultado').scrollIntoView = function (o) { idas.push([this.id, JSON.parse(JSON.stringify(o))]); };
    await t.toque({ acao: 's-ver' });
    assert.deepStrictEqual([idas, t.doS('sFiltro')], [[['sResultado', { block: 'start', behavior: 'smooth' }]], { rua: 'D' }], 'o pé leva pro resultado, sem mexer no filtro'); }
  { /* NÃO CARREGOU: nenhum número (não se sabe), o motivo e o Tentar de novo — no quadro do relatório (o aviso do alto é do estoque) */
    const t = abrir({ saidas: () => ({ _st: 500, ok: false, erro: 'não consegui ler o histórico do galpão' }) }); await folga();
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.el('sAviso').textContent, t.el('sAviso').filhos.map((b) => [b.tag, b.dataset.acao, b.textContent]), t.el('sNumeros').innerHTML, t.el('sCalor').innerHTML, t.el('sTabela').innerHTML, t.el('sPlanilha').disabled, t.el('sPe').hidden, t.el('sLegenda').hidden, t.el('sAtualizar').disabled, t.el('aviso').textContent],
      ['⚠️ Não carregou: não consegui ler o histórico do galpão', [['button', 's-atualizar', 'Tentar de novo']], '', '', '', true, true, true, false, '']);
    t.respostas.saidas = (u) => saidasDe(u);
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('sAviso').textContent, t.el('sAviso').filhos.length, t.sNumeros()[0]], ['', 0, 'Saídas: 18'], 'tentou de novo: carregou');
    /* depois de ter carregado, a leitura que falha TIRA os números (podem ter mudado) */
    t.respostas.saidas = () => new Error('rede');
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('sAviso').textContent, t.el('sNumeros').innerHTML, t.el('sTabela').innerHTML, t.el('sTitulo').textContent], ['⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', '', '', '🔥 O que mais saiu']);
    /* a resposta "ok" SEM a lista das saídas não é "não saiu nada" */
    for (const resp of [{ ok: true }, { ok: true, saidas: null }, { ok: true, saidas: { 0: SAIDAS_30[0] } }]) {
      t.respostas.saidas = () => resp;
      await t.toque({ acao: 's-atualizar' });
      assert.deepStrictEqual([t.el('sAviso').textContent, t.el('sNumeros').innerHTML, t.el('sTabela').innerHTML], ['⚠️ Não carregou: o servidor respondeu sem as saídas', '', ''], JSON.stringify(resp));
    }
    /* não saiu nada no período: É zero (a rota leu) — dito */
    t.respostas.saidas = () => ({ ok: true, dias: 30, saidas: [], por_dia: [], listas: 0, sem_lista: 0, ignoradas: 0, completo: true });
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('sAviso').textContent, t.sNumeros().slice(0, 2), t.el('sTabela').innerHTML, t.el('sAbc').textContent, t.el('sPlanilha').disabled], ['', ['Saídas: 0', 'Unidades: 0'], '<div class="msg">Nenhuma saída pela separação do WMS neste período.</div>', '', true]);
    /* o produto da classe A que sai do FUNDO da rua é dito embaixo da curva ABC (a entrada do "onde guardar") */
    t.respostas.saidas = (u) => Object.assign(saidasDe(u), { saidas: [SAIU('KJ-1', 'D-21-01-01', 10, 120, ''), SAIU('KJ-8', 'D-01-02-01', 1, 40, '')] });
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('sAbc').textContent, /<tr data-classe="A" data-fundo="1">/.test(t.el('sTabela').innerHTML)], ['Classe A: 1 produto faz 91% das saídas · B: 1 · C: 0\nDa classe A, 1 produto sai do fundo da rua (da metade pra trás): KJ-1 (D-21)', true]);
    /* o que FALTOU é dito: a outra empresa, o período incompleto, as linhas fora da conta */
    t.respostas.saidas = (u) => Object.assign(saidasDe(u), { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora' }, completo: false, lido_desde: '2026-12-10T15:30:00.000Z', ignoradas: 2 });
    await t.toque({ acao: 's-atualizar' });
    assert.ok(t.el('sNotas').innerHTML.includes('<b>⚠️ Sem as saídas da GOOD</b>') && t.el('sNotas').innerHTML.includes('as saídas de antes de 10/12 12:30 podem estar faltando.') && t.el('sNotas').innerHTML.includes('2 linhas do histórico sem posição ou sem quantidade.') && t.sNumeros()[0] === 'Saídas: 18');
    /* a sessão que caiu: avisa e abre a tela de entrar */
    t.respostas.saidas = () => ({ _st: 401, ok: false, erro: 'precisa estar logado' });
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([/^⚠️ Não carregou: a sessão caiu/.test(t.el('sAviso').textContent), t.recarregou() >= 1], [true, true]); }
  { /* SEM A PLANTA o mapa não desenha: o quadro diz (o porquê está no aviso do alto); chegando a planta, desenha */
    const t = abrir({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }), busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.el('sNumeros').innerHTML, t.el('sCalor').innerHTML, t.el('sTabela').innerHTML, t.el('aviso').textContent, t.el('sAviso').textContent],
      ['saidas', ['?dias=30'], '', '', '<div class="msg">Sem a planta do galpão não dá pra montar o relatório — o aviso no alto da tela diz por que ela não veio.</div>', '⚠️ Não carregou a planta do galpão: planta', '']);
    assert.strictEqual(pedPlanta(t), 1, 'a planta foi pedida uma vez só ao abrir (o relatório das saídas e a tela pedem a mesma)');
    t.respostas.planta = () => ({ ok: true, ruas });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.sNumeros()[0], (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length, pedS(t).length], ['Saídas: 18', todos.length, 1], 'a planta chegou: o relatório desenha com as saídas que já tinha');
    /* (Codex #1287) o 🔄 DO PRÓPRIO relatório também recupera: sem a planta, ele pede a planta de novo (antes só relia as saídas — e o
       relatório ficava sem como se montar) */
    const tr = abrir({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }), busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([tr.el('sNumeros').innerHTML, pedPlanta(tr)], ['', 1]);
    await tr.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([tr.el('sNumeros').innerHTML, pedPlanta(tr), tr.el('aviso').textContent], ['', 2, '⚠️ Não carregou a planta do galpão: planta'], 'pediu a planta de novo (e ela falhou de novo: continua dito)');
    tr.respostas.planta = () => ({ ok: true, ruas });
    await tr.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([tr.sNumeros()[0], (tr.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length, pedPlanta(tr), tr.el('aviso').textContent, tr.el('sAviso').textContent, tr.numeros()[3]], ['Saídas: 18', todos.length, 3, '', '', 'Unidades: 61'],
      'a planta chegou pelo 🔄 das saídas: o relatório desenha — e o do estoque também');
    await tr.toque({ acao: 's-atualizar' });
    assert.strictEqual(pedPlanta(tr), 3, 'com a planta na mão, o 🔄 das saídas só relê as saídas');
  }
  { /* (Codex #1287) O ESTOQUE FORA DO AR NÃO DERRUBA O RELATÓRIO DO QUE MAIS SAI: a planta veio e o histórico das saídas também — o estoque
       contado (outro arquivo) é que não leu. Antes a planta só valia se o estoque viesse junto: o relatório ficava sem mapa, sem número e sem
       tabela, com as saídas na mão */
    const t = abrir({ tudo: () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem' }), busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.relAberto(), t.sNumeros()[0], (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length, /<table class="rl-tab" data-quebra="produtos">/.test(t.el('sTabela').innerHTML), t.el('sAviso').textContent, t.el('sLegenda').hidden],
      ['saidas', 'Saídas: 18', todos.length, true, '', false], 'o relatório das saídas inteiro, com o estoque fora do ar');
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('numeros').innerHTML, pedPlanta(t), pedS(t)], ['⚠️ Não carregou o estoque contado: não consegui ler a contagem', '', 1, ['?dias=30']], 'o do estoque diz o que faltou; a planta e as saídas pedidas uma vez');
    /* o toque no mapa e o período funcionam; o estoque que volta devolve os números dele */
    await t.toque({ filtroRua: 'D' });
    assert.strictEqual(t.el('sTitulo').textContent, '🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12) · só Rua D');
    t.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.numeros()[3], t.el('sTitulo').textContent], ['', 'Unidades: 61', '🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12) · só Rua D']);
    const t2 = abrir({ planta: () => ({ ok: true, ruas: [] }), busca: '?r=saidas' }); await folga();
    assert.strictEqual(t2.el('sTabela').innerHTML, '<div class="msg">A planta do galpão não tem prédio nenhum — eles são cadastrados em 🏷️ Endereços.</div>'); }
  { /* por onde ABRE: o ?r= da URL manda; sem ele, o último que estava aberto neste aparelho; e o período, a métrica, a quebra e a ordem lembrados */
    let t = abrir({ busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.relAberto(), t.el('relSaidas').hidden, pedS(t), t.outros], ['saidas', false, ['?dias=30'], {}], '?r=saidas abre direto nele (e abrir pela URL não mexe no que está lembrado)');
    t = abrir({ busca: '?x=1&r=saidas&y=2' }); await folga();
    assert.strictEqual(t.relAberto(), 'saidas');
    t = abrir({ outros: { galpao_relatorio_aberto: 'saidas' } }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedS(t)], ['saidas', ['?dias=30']], 'o último aberto neste aparelho');
    t = abrir({ outros: { galpao_relatorio_aberto: 'saidas' }, busca: '?r=estoque' }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.outros.galpao_relatorio_aberto], ['estoque', [], 'saidas'], 'a URL manda no lembrado');
    for (const o of [{ busca: '?r=outro' }, { outros: { galpao_relatorio_aberto: 'outro' } }, { busca: '?r=' }]) { t = abrir(o); await folga(); assert.strictEqual(t.relAberto(), 'estoque', JSON.stringify(o) + ': o que não existe abre o 📦 Estoque'); }
    t = abrir({ busca: '?r=saidas', outros: { galpao_relatorio_saidas: JSON.stringify({ dias: 7, metrica: 'unidades', quebra: 'posicoes', ordem: { coluna: 'vezes', sentido: 'asc' } }) } }); await folga();
    assert.deepStrictEqual([pedS(t), t.doS('sMetrica'), t.sAba(), t.doS('sOrdem'), t.sPrimeira()], [['?dias=7'], 'unidades', 'posicoes', { coluna: 'vezes', sentido: 'asc' }, 'D-03-01-01'], 'o período, a métrica, a quebra e a ordem de antes');
    /* o lembrado estragado (outro formato, período que não é tecla, quebra que não existe): o de sempre */
    for (const g of ['{{{', '"texto"', '7', JSON.stringify({ dias: 5, metrica: 'x', quebra: 'nao-existe', ordem: { coluna: 9 } }), JSON.stringify({ dias: '7' }), 'null']) {
      t = abrir({ busca: '?r=saidas', outros: { galpao_relatorio_saidas: g } }); await folga();
      assert.deepStrictEqual([pedS(t), t.doS('sMetrica'), t.sAba(), t.doS('sOrdem')], [['?dias=30'], 'vezes', 'produtos', null], g);
    }
    t = abrir({ busca: '?r=saidas', outros: { galpao_relatorio_saidas: JSON.stringify({ dias: 0, ordem: { coluna: 'unidades', sentido: 'qualquer' } }) } }); await folga();
    assert.deepStrictEqual([pedS(t), t.sAba(), t.sPrimeira(), /aria-sort/.test(t.el('sTabela').innerHTML), (t.el('sOrdenar').innerHTML.match(/ selected/g) || []).length], [[''], 'produtos', 'Nome KJ-1', false, 0],
      '"tudo" lembrado; a ordem lembrada SEM a quebra dela não vale (a tabela abre na ordem de sempre)');
    /* sem o armazenamento do navegador: tudo funciona, só não lembra */
    t = abrir({ semArmazenamento: true }); await folga();
    await t.toque({ rel: 'saidas' }); await t.toque({ dias: '7' }); await t.toque({ metrica: 'unidades' }); await t.toque({ quebra: 'posicoes' });
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.sAba(), t.doS('sMetrica')], ['saidas', ['?dias=30', '?dias=7'], 'posicoes', 'unidades']); }

  /* ═══ C3 — 🚶 O CAMINHO DO ESTOQUISTA rodando (13/12, 10c) ═══ */
  const URL_C = marca.PREFIXO + '/galpao-relatorios-caminho';
  const pedC = (t) => t.pedidos.filter((p) => p[0].indexOf(URL_C) === 0).map((p) => p[0].slice(URL_C.length));
  const lemC = (t) => { try { return JSON.parse(t.outros.galpao_relatorio_caminho) || {}; } catch (e) { return {}; } };
  const passagensNoMapa = (t) => (t.el('cMatriz').innerHTML.match(/data-onde-passagem="([^"]*)"/g) || []).map((x) => x.slice(20, -1).replace('&gt;', '>'));
  { /* ABRE pelo ?r=caminho: pede a planta, o estoque e as viagens dos últimos 30 dias (o das saídas, não); o relatório inteiro na tela */
    const t = abrir({ busca: '?r=caminho' }); await folga();
    assert.deepStrictEqual([t.relAberto(), t.el('relCaminho').hidden, t.el('relSaidas').hidden, t.el('relEstoque').hidden, pedC(t), pedS(t), t.outros], ['caminho', false, true, true, ['?dias=30'], [], {}], '?r=caminho abre direto nele — e não lê as saídas');
    assert.deepStrictEqual(t.pedidos.filter((x) => x[0].indexOf(URL_C) === 0)[0].slice(1), ['GET', 'same-origin', 'no-store'], 'com a sessão, sem cache');
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros(), t.cPessoa(), passagensNoMapa(t), t.cAba(), t.cLinhas(), t.cPrimeira(), t.el('cPlanilha').disabled, t.el('cLimpar').hidden, t.el('cAviso').textContent, t.el('cLegenda').hidden],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12)', ['Viagens: 5', 'Bipes: 14', 'Unidades: 24', 'Ruas por viagem: 2', 'Trocas de rua: 6', 'Voltas: 1'], 'todos', ['A>B', 'B>A', 'B>D'], 'passagens', 3, 'Rua A → Rua B', false, true, '', false]);
    assert.deepStrictEqual([t.el('cFrase').textContent, t.el('cPeTexto').innerHTML, t.el('cPe').hidden, /^lido às \d\d:\d\d$/.test(t.el('cLido').textContent), t.el('cQuantas').textContent, t.el('cOrdenar').hidden],
      ['O caminho mais feito: A → B (2 viagens)\nA passagem mais feita: Rua A → Rua B (4 vezes)\nVoltaram a uma rua em que já tinham passado: 1 de 5 viagens (20%)', '<span>todos</span><span>5 viagens</span><span>6 trocas de rua</span>', false, true, '', false]);
    assert.ok(t.el('cComo').textContent.startsWith('Uma viagem são os bipes seguidos da mesma pessoa na mesma lista (mais de 30 minutos parada, começa outra). O caminho é a ordem das ruas'), t.el('cComo').textContent);
    assert.ok(t.el('cPessoas').innerHTML.includes('data-pessoa="p:Ana" aria-pressed="false"') && t.el('cPessoas').innerHTML.includes('data-pessoa="p:" aria-pressed="false"') && t.el('cPeriodos').innerHTML.includes('data-dias="30" aria-pressed="true"') &&
      /data-quebra="pessoas"[^>]*>Pessoa <small>3<\/small>/.test(t.el('cQuebras').innerHTML) && /data-quebra="viagens"[^>]*>Viagem <small>5<\/small>/.test(t.el('cQuebras').innerHTML));
    /* QUEM: uma pessoa — vale pra tudo, o mapa também; com ela, "por pessoa" sai; a sem nome é uma pessoa; "todos" volta */
    await t.toque({ pessoa: 'p:Ana' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.cPessoa(), passagensNoMapa(t), t.el('cQuebras').innerHTML.includes('data-quebra="pessoas"'), t.el('cLimpar').hidden, t.doS('cQuem'), t.el('cPeTexto').innerHTML],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Ana', 'Viagens: 2', 'p:Ana', ['A>B', 'B>A'], false, false, 'Ana', '<span>Ana</span><span>2 viagens</span><span>3 trocas de rua</span>']);
    await t.toque({ pessoa: 'p:' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.cPessoa(), t.doS('cQuem')], ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só (sem nome)', 'Viagens: 1', 'p:', '']);
    await t.toque({ pessoa: 'todos' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.cPessoa(), t.doS('cQuem'), t.el('cLimpar').hidden], ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12)', 'Viagens: 5', 'todos', null, true]);
    /* O LUGAR, pelo toque no mapa: a letra da rua (as viagens que passaram nela) e uma passagem (as que a fizeram); o mapa continua inteiro;
       de novo no mesmo, volta; o ✕ tira a pessoa e o lugar */
    await t.toque({ ondeRua: 'D' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], passagensNoMapa(t), /data-onde-rua="D" aria-pressed="true"/.test(t.el('cMatriz').innerHTML), t.doS('cOnde'), t.cLinhas()],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Rua D', 'Viagens: 2', ['A>B', 'B>A', 'B>D'], true, { rua: 'D' }, 2]);
    await t.toque({ ondeRua: 'D' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.doS('cOnde'), t.cNumeros()[0]], ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12)', null, 'Viagens: 5'], 'de novo na mesma rua: volta tudo');
    await t.toque({ ondePassagem: 'B>A' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], /data-onde-passagem="B&gt;A" aria-pressed="true"/.test(t.el('cMatriz').innerHTML), t.doS('cOnde')], ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Rua B → Rua A', 'Viagens: 1', true, { passagem: 'B>A' }]);
    await t.toque({ ondeRua: 'A' });
    assert.deepStrictEqual(t.doS('cOnde'), { rua: 'A' }, 'a rua no lugar da passagem');
    await t.toque({ ondePassagem: 'B>A' }); await t.toque({ pessoa: 'p:Beto' });
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.el('cTabela').innerHTML, t.el('cPlanilha').disabled, t.el('cQuebras').innerHTML, t.el('cOrdenar').hidden, t.el('cFrase').textContent],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Beto · Rua B → Rua A', 'Viagens: 0', '<div class="msg">Nenhuma viagem de Beto · Rua B → Rua A neste período.</div>', true, '', true, ''], 'a pessoa E o lugar: o Beto não fez essa passagem — zero, dito');
    await t.toque({ ondePassagem: 'B>A' });
    assert.deepStrictEqual([t.doS('cOnde'), t.cNumeros()[0], t.doS('cQuem')], [null, 'Viagens: 2', 'Beto'], 'de novo na mesma passagem: sai o lugar, fica a pessoa');
    await t.toque({ ondeRua: 'D' }); await t.toque({ acao: 'c-limpar' });
    assert.deepStrictEqual([t.doS('cQuem'), t.doS('cOnde'), t.cNumeros()[0], t.el('cLimpar').hidden, pedC(t)], [null, null, 'Viagens: 5', true, ['?dias=30']], 'o ✕ tira a pessoa e o lugar — sem pedir nada de novo ao servidor');
    assert.deepStrictEqual(t.outros, {}, 'a pessoa e o lugar não ficam lembrados no aparelho (são de cada olhada)');
    /* AS QUEBRAS e A ORDEM: a viagem por viagem (a mais nova primeiro); o título da coluna ordena (o número pelo maior; de novo, inverte); a
       lista da tela estreita; ficam lembradas — e não mexem nas dos outros relatórios */
    await t.toque({ quebra: 'viagens' });
    assert.deepStrictEqual([t.cAba(), t.cLinhas(), t.cPrimeira(), lemC(t), /data-volta="1"/.test(t.el('cTabela').innerHTML)], ['viagens', 5, '13/12 13:00 – 13:05', { dias: 30, quebra: 'viagens', ordem: null }, true]);
    await t.toque({ ordem: 'bipes' });
    assert.deepStrictEqual([t.cPrimeira(), t.doS('cOrdem'), lemC(t).ordem, /<th class="num" aria-sort="descending"><button type="button" data-ordem="bipes">/.test(t.el('cTabela').innerHTML)], ['13/12 09:00 – 09:32', { coluna: 'bipes', sentido: 'desc' }, { coluna: 'bipes', sentido: 'desc' }, true]);
    await t.toque({ ordem: 'bipes' });
    assert.deepStrictEqual([t.cPrimeira(), t.doS('cOrdem')], ['12/12 09:00', { coluna: 'bipes', sentido: 'asc' }]);
    await t.toque({ ordem: 'inicio' });
    assert.deepStrictEqual([t.cPrimeira(), t.doS('cOrdem')], ['13/12 13:00 – 13:05', { coluna: 'inicio', sentido: 'desc' }], 'a coluna da hora começa pela mais nova');
    await t.mudarOrdemC('inicio:asc');
    assert.deepStrictEqual([t.cPrimeira(), t.doS('cOrdem'), (t.el('cOrdenar').innerHTML.match(/<option value="inicio:asc" selected>Quando — a mais antiga primeiro<\/option>/g) || []).length], ['12/12 09:00', { coluna: 'inicio', sentido: 'asc' }, 1]);
    await t.mudarOrdemC('');
    assert.deepStrictEqual([t.cPrimeira(), t.doS('cOrdem'), lemC(t)], ['13/12 13:00 – 13:05', null, { dias: 30, quebra: 'viagens', ordem: null }]);
    await t.toque({ quebra: 'pessoas' }); await t.toque({ ordem: 'nome' });
    assert.deepStrictEqual([t.cAba(), t.cPrimeira(), t.doS('cOrdem')], ['pessoas', '(sem nome)', { coluna: 'nome', sentido: 'asc' }], 'o texto começa pelo A');
    /* com uma pessoa escolhida "por pessoa" não existe: a tabela cai na 1ª quebra (sem a ordem da outra) — e volta quando a pessoa sai */
    await t.toque({ pessoa: 'p:Ana' });
    assert.deepStrictEqual([t.cAba(), t.cPrimeira(), /aria-sort/.test(t.el('cTabela').innerHTML), t.doS('cQuebra')], ['passagens', 'Rua A → Rua B', false, 'pessoas']);
    await t.toque({ pessoa: 'todos' });
    assert.deepStrictEqual([t.cAba(), t.cPrimeira()], ['pessoas', '(sem nome)']);
    assert.deepStrictEqual([t.doS('sOrdem'), t.doS('sQuebra'), t.doS('ordem'), t.abaAcesa()], [null, null, null, 'ruas'], 'as quebras e a ordem dos outros relatórios não mudaram');
    /* A PLANILHA: o que está aberto, com todas as linhas, o BOM e o nome */
    await t.toque({ quebra: 'viagens' });
    assert.deepStrictEqual([t.doS('cOrdem'), lemC(t).ordem, t.cPrimeira(), /aria-sort/.test(t.el('cTabela').innerHTML)], [null, null, '13/12 13:00 – 13:05', false], 'trocar a quebra não carrega a ordem da de antes (era "nome", na das pessoas)');
    await t.toque({ acao: 'c-planilha' });
    assert.deepStrictEqual([t.baixadas.length, /^caminho-30-dias-viagem-por-viagem-\d{4}-\d\d-\d\d\.csv$/.test(t.baixadas[0].nome), t.blobs[0].tipo, t.blobs[0].texto.split('\r\n').length, t.blobs[0].texto.split('\r\n')[0], t.blobs[0].texto.split('\r\n')[1]],
      [1, true, 'text/csv;charset=utf-8', 7, '\ufeffComeço;Fim;Quem;Empresa;Lista;Caminho;Ruas;Prédios;Bipes;Unidades;Trocas de rua;Voltas;Minutos', '13/12 13:00;13/12 13:05;(sem nome);Girassol;L9;A → B;2;2;2;2;1;0;5']);
    await t.toque({ pessoa: 'p:Ana' }); await t.toque({ quebra: 'caminhos' }); await t.toque({ acao: 'c-planilha' });
    assert.deepStrictEqual([/^caminho-30-dias-ana-por-caminho-\d{4}-\d\d-\d\d\.csv$/.test(t.baixadas[1].nome), t.blobs[1].texto], [true, '\ufeffCaminho;Viagens;% das viagens;Ruas;Trocas de rua;Voltas;Bipes;Unidades\r\nA → B → A;1;50;2;2;1;5;9\r\nA → B;1;50;2;1;0;2;2\r\n']);
    await t.toque({ acao: 'c-limpar' });
    /* O PÉ da tela estreita leva pro resultado (sem o scrollIntoView do navegador, não quebra) */
    await t.toque({ acao: 'c-ver' });
    { const idas = []; t.el('cResultado').scrollIntoView = function (o) { idas.push([this.id, JSON.parse(JSON.stringify(o))]); };
      await t.toque({ acao: 'c-ver' });
      assert.deepStrictEqual(idas, [['cResultado', { block: 'start', behavior: 'smooth' }]]); }
    /* O PERÍODO: outro período pede de novo, e os números do de antes SAEM na hora; fica lembrado; o mesmo de novo não pede nada */
    let soltar = null;
    t.respostas.caminho = (u) => new Promise((ok) => { soltar = () => ok(caminhoDe(u)); });
    await t.toque({ pessoa: 'p:Beto' }); await t.toque({ dias: '7' });
    assert.deepStrictEqual([pedC(t), t.el('cNumeros').innerHTML, t.el('cMatriz').innerHTML, t.el('cTabela').innerHTML, t.el('cTitulo').textContent, t.el('cAtualizar').disabled, t.el('cPlanilha').disabled, t.el('cPe').hidden, lemC(t).dias, t.doS('cDias')],
      [['?dias=30', '?dias=7'], '', '', '<div class="msg">carregando as viagens…</div>', '🚶 O caminho', true, true, true, 7, 7], 'enquanto o período novo não chega, nada do de antes na tela');
    soltar(); await folga();
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros(), t.el('cPessoas').innerHTML, t.doS('cQuem'), t.el('cAtualizar').disabled, t.cAba()],
      ['🚶 O caminho — os últimos 7 dias (07/12 a 13/12)', ['Viagens: 2', 'Bipes: 7', 'Unidades: 11', 'Ruas por viagem: 2', 'Trocas de rua: 3', 'Voltas: 1'], '', null, false, 'caminhos'],
      'os 7 dias: só a Ana (uma pessoa só: sem as teclas de quem) — e o Beto, que não está neste período, deixou de estar escolhido');
    t.respostas.caminho = (u) => caminhoDe(u);
    await t.toque({ dias: '7' });
    assert.deepStrictEqual(pedC(t), ['?dias=30', '?dias=7'], 'o mesmo período de novo: não pede');
    await t.toque({ dias: '30' });
    assert.deepStrictEqual([pedC(t).length, t.cNumeros()[0], t.doS('cQuem'), t.cPessoa()], [3, 'Viagens: 5', null, 'todos'], 'de volta aos 30 dias: o Beto não volta escolhido sozinho');
    await t.toque({ dias: '0' });
    assert.deepStrictEqual([pedC(t)[3], t.el('cTitulo').textContent, lemC(t).dias], ['', '🚶 O caminho — desde o começo', 0], '"tudo": sem o ?dias');
    await t.toque({ dias: '99' }); await t.toque({ dias: 'x' });
    assert.deepStrictEqual([pedC(t).length, t.doS('cDias')], [4, 0], 'o que não é tecla de período não faz nada');
    /* o período de CADA relatório é dele: o do 🚶 não mexeu no do 🔥 — e o do 🔥 não mexe no do 🚶 */
    assert.deepStrictEqual([t.doS('sDias'), pedS(t)], [30, []]);
    await t.toque({ rel: 'saidas' }); await t.toque({ dias: '15' });
    assert.deepStrictEqual([t.relAberto(), t.doS('sDias'), t.doS('cDias'), pedS(t), pedC(t).length, t.outros.galpao_relatorio_aberto], ['saidas', 15, 0, ['?dias=30', '?dias=15'], 4, 'saidas']);
    assert.deepStrictEqual([t.el('relCaminho').hidden, t.el('relSaidas').hidden, t.el('relEstoque').hidden], [true, false, true], 'um relatório aberto por vez: o quadro do 🚶 some');
    await t.toque({ rel: 'estoque' });
    assert.deepStrictEqual([t.el('relCaminho').hidden, t.el('relSaidas').hidden, t.el('relEstoque').hidden], [true, true, false]);
    await t.toque({ rel: 'caminho' });
    assert.deepStrictEqual([t.relAberto(), t.el('relCaminho').hidden, t.el('relSaidas').hidden, pedC(t).length, t.el('cTitulo').textContent, t.outros.galpao_relatorio_aberto], ['caminho', false, true, 4, '🚶 O caminho — desde o começo', 'caminho'], 'voltar pra aba não pede de novo (já tem a resposta)');
    /* a resposta ATRASADA de um período que a pessoa já trocou não entra (nem a falha dela) */
    const soltas = [];
    t.respostas.caminho = (u) => new Promise((ok, ruim) => { soltas.push([() => ok(caminhoDe(u)), () => ruim(new Error('caiu'))]); });
    await t.toque({ dias: '7' }); await t.toque({ dias: '30' });
    soltas[1][0](); await folga(); soltas[0][0](); await folga();
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.el('cAtualizar').disabled], ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12)', 'Viagens: 5', false], 'a resposta dos 7 dias chegou depois da dos 30: não entra');
    await t.toque({ dias: '7' }); await t.toque({ dias: '15' });
    soltas[3][0](); await folga(); soltas[2][1](); await folga();
    assert.deepStrictEqual([t.cNumeros()[0], t.el('cAviso').textContent], ['Viagens: 5', ''], 'a FALHA atrasada do período de antes também não entra');
    t.respostas.caminho = (u) => caminhoDe(u);
    /* NÃO CARREGOU: nenhum número (não se sabe), o motivo e o "Tentar de novo" no quadro dele; depois, carrega */
    t.respostas.caminho = () => ({ _st: 500, ok: false, erro: 'não consegui ler o histórico do galpão' });
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('cAviso').textContent, t.el('cAviso').filhos.map((b) => [b.tag, b.dataset.acao, b.textContent]), t.el('cNumeros').innerHTML, t.el('cMatriz').innerHTML, t.el('cTabela').innerHTML, t.el('cPlanilha').disabled, t.el('cPe').hidden, t.el('cLegenda').hidden, t.el('cAtualizar').disabled,
      t.el('cFrase').textContent, t.el('cPessoas').innerHTML, t.el('aviso').textContent],
    ['⚠️ Não carregou: não consegui ler o histórico do galpão', [['button', 'c-atualizar', 'Tentar de novo']], '', '', '', true, true, true, false, '', '', ''], 'o aviso é no quadro do relatório (o do alto, do estoque, não muda)');
    t.respostas.caminho = (u) => caminhoDe(u);
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('cAviso').textContent, t.el('cAviso').filhos.length, t.cNumeros()[0]], ['', 0, 'Viagens: 5']);
    t.respostas.caminho = () => new Error('rede');
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('cAviso').textContent, t.el('cNumeros').innerHTML, t.el('cTabela').innerHTML, t.el('cTitulo').textContent], ['⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', '', '', '🚶 O caminho'], 'depois de ter carregado, a leitura que falha TIRA os números (podem ter mudado)');
    /* a resposta "ok" SEM a lista das viagens: não dá pra ler — não é "ninguém separou" */
    for (const resp of [{ ok: true }, { ok: true, viagens: null }, { ok: true, viagens: { 0: VIAGENS_30[0] } }]) {
      t.respostas.caminho = () => resp;
      await t.toque({ acao: 'c-atualizar' });
      assert.deepStrictEqual([t.el('cAviso').textContent, t.el('cNumeros').innerHTML, t.el('cTabela').innerHTML], ['⚠️ Não carregou: o servidor respondeu sem as viagens', '', ''], JSON.stringify(resp));
    }
    /* NENHUMA viagem de verdade no período: zero de verdade, dito */
    t.respostas.caminho = () => ({ ok: true, dias: 15, desde: '2026-12-01T03:00:00.000Z', ate: '2026-12-13T19:30:00.000Z', viagens: [], ignoradas: 0, completo: true, pausa_min: 30 });
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('cAviso').textContent, t.cNumeros()[0], t.el('cTabela').innerHTML, t.el('cPlanilha').disabled, t.el('cQuebras').innerHTML, (t.el('cMatriz').innerHTML.match(/class="mz-0"/g) || []).length, t.el('cFrase').textContent, t.el('cPe').hidden],
      ['', 'Viagens: 0', '<div class="msg">Nenhuma separação pelo WMS neste período.</div>', true, '', 14 * 13, '', false], 'o mapa existe (as 14 ruas), ninguém passou');
    /* o que FALTOU é dito: a outra empresa que não carregou, o histórico que não foi lido até o começo, a linha que não entra, a rua fora da planta */
    t.respostas.caminho = (u) => Object.assign(caminhoDe(u), { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora' }, completo: false, lido_desde: '2026-12-10T15:30:00.000Z', ignoradas: 2,
      viagens: VIAGENS_30.concat([VIAGEM('Ana', 'L5', '2026-12-13T18:00:00.000Z', '2026-12-13T18:01:00.000Z', [['A-01', 1, 1], ['ZZ-99', 1, 1]])]) });
    await t.toque({ acao: 'c-atualizar' });
    assert.ok(t.el('cNotas').innerHTML.includes('<b>⚠️ Sem as viagens da GOOD</b>') && t.el('cNotas').innerHTML.includes('os bipes de antes de 10/12 12:30 podem estar faltando.') && t.el('cNotas').innerHTML.includes('<b>⚠️ Fora do caminho</b> — 2 linhas') &&
      t.el('cNotas').innerHTML.includes('<b>📍 Fora da planta</b> — a rua ZZ não está mais na planta') && passagensNoMapa(t).indexOf('A>ZZ') >= 0 && (t.el('cMatriz').innerHTML.match(/role="columnheader"/g) || []).length === 15, t.el('cNotas').innerHTML);
    /* o nome que viria como marcação (o nome vem do login) não vira marcação na página: nas teclas, na tabela e na frase de "nenhuma viagem" */
    t.respostas.caminho = (u) => Object.assign(caminhoDe(u), { viagens: VIAGENS_30.concat([VIAGEM('<b>x', 'L7', '2026-12-13T18:00:00.000Z', '2026-12-13T18:01:00.000Z', [['A-01', 1, 1]])]) });
    await t.toque({ acao: 'c-atualizar' }); await t.toque({ pessoa: 'p:<b>x' }); await t.toque({ ondeRua: 'N' });
    assert.deepStrictEqual([t.el('cTabela').innerHTML, t.el('cTitulo').textContent, /<b>x/.test(t.el('cPessoas').innerHTML), t.el('cPessoas').innerHTML.includes('data-pessoa="p:&lt;b&gt;x" aria-pressed="true"')],
      ['<div class="msg">Nenhuma viagem de &lt;b&gt;x · Rua N neste período.</div>', '🚶 O caminho — os últimos 15 dias (07/12 a 13/12) · só <b>x · Rua N', false, true], '(o título é texto: vai como veio)');
    await t.toque({ acao: 'c-limpar' });
    /* a sessão que caiu: avisa e abre a tela de entrar */
    t.respostas.caminho = () => ({ _st: 401, ok: false, erro: 'precisa estar logado' });
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([/^⚠️ Não carregou: a sessão caiu/.test(t.el('cAviso').textContent), t.recarregou() >= 1], [true, true]); }
  { /* SEM A PLANTA o mapa não desenha: o quadro diz; o 🔄 DELE pede a planta de novo — e, chegando, o relatório desenha (e o do estoque também) */
    const t = abrir({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }), busca: '?r=caminho' }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedC(t), t.el('cNumeros').innerHTML, t.el('cMatriz').innerHTML, t.el('cTabela').innerHTML, t.el('aviso').textContent, t.el('cAviso').textContent, pedPlanta(t)],
      ['caminho', ['?dias=30'], '', '', '<div class="msg">Sem a planta do galpão não dá pra montar o relatório — o aviso no alto da tela diz por que ela não veio.</div>', '⚠️ Não carregou a planta do galpão: planta', '', 1]);
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('cNumeros').innerHTML, pedPlanta(t), pedC(t).length], ['', 2, 2], 'pediu a planta de novo (falhou de novo)');
    t.respostas.planta = () => ({ ok: true, ruas });
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.cNumeros()[0], passagensNoMapa(t), pedPlanta(t), t.el('aviso').textContent, t.numeros()[3]], ['Viagens: 5', ['A>B', 'B>A', 'B>D'], 3, '', 'Unidades: 61']);
    await t.toque({ acao: 'c-atualizar' });
    assert.strictEqual(pedPlanta(t), 3, 'com a planta na mão, o 🔄 do caminho só relê as viagens');
    const t2 = abrir({ planta: () => ({ ok: true, ruas: [] }), busca: '?r=caminho' }); await folga();
    assert.strictEqual(t2.el('cTabela').innerHTML, '<div class="msg">A planta do galpão não tem prédio nenhum — eles são cadastrados em 🏷️ Endereços.</div>');
    /* o estoque fora do ar não derruba o caminho (a planta e o histórico vieram) */
    const t3 = abrir({ tudo: () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem' }), busca: '?r=caminho' }); await folga();
    assert.deepStrictEqual([t3.cNumeros()[0], passagensNoMapa(t3).length, t3.el('aviso').textContent], ['Viagens: 5', 3, '⚠️ Não carregou o estoque contado: não consegui ler a contagem']); }
  { /* por onde ABRE: o último aberto neste aparelho; o período, a quebra e a ordem lembrados; o lembrado estragado: o de sempre */
    let t = abrir({ outros: { galpao_relatorio_aberto: 'caminho' } }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedC(t), pedS(t)], ['caminho', ['?dias=30'], []], 'o último aberto neste aparelho');
    t = abrir({ outros: { galpao_relatorio_aberto: 'caminho' }, busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedC(t), pedS(t)], ['saidas', [], ['?dias=30']], 'a URL manda no lembrado');
    t = abrir({ busca: '?r=caminho', outros: { galpao_relatorio_caminho: JSON.stringify({ dias: 15, quebra: 'viagens', ordem: { coluna: 'bipes', sentido: 'asc' } }) } }); await folga();
    assert.deepStrictEqual([pedC(t), t.cAba(), t.doS('cOrdem'), t.cPrimeira()], [['?dias=15'], 'viagens', { coluna: 'bipes', sentido: 'asc' }, '12/12 09:00'], 'o período, a quebra e a ordem de antes');
    for (const g of ['{{{', '"texto"', '7', JSON.stringify({ dias: 5, quebra: 'nao-existe', ordem: { coluna: 9 } }), JSON.stringify({ dias: '7' }), 'null']) {
      t = abrir({ busca: '?r=caminho', outros: { galpao_relatorio_caminho: g } }); await folga();
      assert.deepStrictEqual([pedC(t), t.cAba(), t.doS('cOrdem')], [['?dias=30'], 'passagens', null], g);
    }
    /* a ordem lembrada com um sentido que não existe: vale a coluna, pelo maior (nunca um sentido que a tabela não conhece) */
    t = abrir({ busca: '?r=caminho', outros: { galpao_relatorio_caminho: JSON.stringify({ dias: 30, quebra: 'viagens', ordem: { coluna: 'bipes', sentido: 'qualquer' } }) } }); await folga();
    assert.deepStrictEqual([t.cAba(), t.doS('cOrdem'), t.cPrimeira()], ['viagens', { coluna: 'bipes', sentido: 'desc' }, '13/12 09:00 – 09:32']);
    t = abrir({ busca: '?r=caminho', outros: { galpao_relatorio_caminho: JSON.stringify({ dias: 0, ordem: { coluna: 'vezes', sentido: 'qualquer' } }) } }); await folga();
    assert.deepStrictEqual([pedC(t), t.cAba(), t.cPrimeira(), /aria-sort/.test(t.el('cTabela').innerHTML)], [[''], 'passagens', 'Rua A → Rua B', false], '"tudo" lembrado; a ordem lembrada SEM a quebra dela não vale');
    /* sem o armazenamento do navegador: tudo funciona, só não lembra */
    t = abrir({ semArmazenamento: true }); await folga();
    await t.toque({ rel: 'caminho' }); await t.toque({ dias: '7' }); await t.toque({ quebra: 'viagens' }); await t.toque({ ondeRua: 'B' });
    assert.deepStrictEqual([t.relAberto(), pedC(t), t.cAba(), t.doS('cOnde')], ['caminho', ['?dias=30', '?dias=7'], 'viagens', { rua: 'B' }]); }

  /* ═══ C4 — 🗺️ O MAPA NA PLANTA rodando (13/12) ═══ (aqui o aparelho não lembra nada do mapa — `mapa: null` —: vale o padrão, a planta) */
  const nPl = (t, re) => (t.plBotoes().match(re) || []).length;
  const K340 = 340 / 1146;   /* o galpão inteiro nos 340 px do quadro do celular de brinquedo */
  { /* o 🔥 abre na PLANTA: o desenho vai pra dentro dele, com um botão por prédio e por rua; as fileiras NÃO são desenhadas */
    const t = abrir({ mapa: null, busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, t.el('sCalor').innerHTML, t.plModo('sModo'), t.el('sLegenda').hidden, t.el('sLegendaRuas').hidden, t.outros], ['sPlanta', false, '', 'planta', false, true, {}], 'abrir não é "lembrar": nada gravado');
    assert.deepStrictEqual([nPl(t, /class="pl q\d" data-filtro-predio="/g), nPl(t, /class="pl-rua" data-filtro-rua="/g), nPl(t, /class="pl fora"/g), nPl(t, /aria-pressed="true"/g)], [todos.length, ruas.length, 0, 0]);
    assert.ok(t.plBotoes().startsWith('<div class="pl-camada" style="font-size:calc(8px / var(--k))">') && t.plBotoes().includes('class="pl q5" data-filtro-predio="D-01" aria-pressed="false" aria-label="D-01: 11 saídas · 160 un." title="D-01: 11 saídas · 160 un."') &&
      /data-filtro-predio="D-01"[^>]*><small>11<\/small><\/button>/.test(t.plBotoes()) && /class="pl q0" data-filtro-predio="A-03"[^>]*><\/button>/.test(t.plBotoes()), 'o mesmo tom e o mesmo número das fileiras; no mapinha só o valor (o prédio que não saiu, só a cor)');
    /* o tamanho: o galpão inteiro na largura do quadro, recortado na moldura; a escala vai pro desenho (--k: a letra não encolhe junto) */
    assert.deepStrictEqual(t.plTamanho(), ['340px', '281px', String(K340), 'scale(' + K340 + ') translate(-48px,-128px)']);
    assert.deepStrictEqual([t.el('plMenos').disabled, t.el('plMais').disabled, t.el('plInteira').attrs['aria-pressed'], t.el('plantaExtras').innerHTML], [true, false, 'true', ''], 'inteira: o − parado; nada fora do desenho');
    /* O TOQUE no prédio e na rua do desenho filtra como o das fileiras; o mapa continua inteiro, com o marcado; de novo, volta */
    await t.toque({ filtroPredio: 'D-01' }, ['pl', 'q5']);
    assert.deepStrictEqual([t.el('sTitulo').textContent, t.sNumeros()[0], nPl(t, /aria-pressed="true"/g), /data-filtro-predio="D-01" aria-pressed="true"/.test(t.plBotoes()), nPl(t, /class="pl q\d"/g), t.el('sLimpar').hidden],
      ['🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12) · só prédio D-01', 'Saídas: 11', 1, true, todos.length, false]);
    await t.toque({ filtroRua: 'A' }, ['pl-rua']);
    assert.deepStrictEqual([t.el('sTitulo').textContent, nPl(t, /aria-pressed="true"/g), /class="pl-rua" data-filtro-rua="A" aria-pressed="true" aria-label="Rua A: 5 saídas · 500 un\."/.test(t.plBotoes())], ['🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12) · só Rua A', 1, true]);
    await t.toque({ filtroRua: 'A' }, ['pl-rua']);
    assert.deepStrictEqual([t.el('sTitulo').textContent, nPl(t, /aria-pressed="true"/g)], ['🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12)', 0]);
    /* a métrica muda o número e o tom do desenho */
    await t.toque({ metrica: 'unidades' });
    assert.ok(/class="pl q5" data-filtro-predio="A-01"[^>]*;font-size:calc\(7px \/ var\(--k\)\)"><small>500<\/small>/.test(t.plBotoes()) && /class="pl q3" data-filtro-predio="D-01" aria-pressed="false" aria-label="D-01: 11 saídas · 160 un\."[^>]*><\/button>/.test(t.plBotoes()),
      'o "500" cabe na letra menor; o "160" do D-01 (um prédio mais estreito) não cabe nem nela: fica SEM número, com a cor e o título — nunca "16"');
    await t.toque({ metrica: 'vezes' });
    /* O ZOOM: o + (os passos do mapa dos Endereços), o − de volta ao inteiro, o ⤢; fica lembrado; com mais tamanho cabe o número do prédio */
    await t.toque({ acao: 'pl-mais' });
    assert.deepStrictEqual([t.doS('zoomPl'), t.outros.galpao_relatorio_planta_zoom, t.plTamanho(), t.el('plMenos').disabled, t.el('plMais').disabled, t.el('plInteira').attrs['aria-pressed']],
      [0.37, '0.37', ['424px', '350px', '0.37', 'scale(0.37) translate(-48px,-128px)'], false, false, 'false']);
    assert.ok(/data-filtro-predio="D-01"[^>]*><b>01<\/b><small>11<\/small><\/button>/.test(t.plBotoes()), 'os botões são refeitos no tamanho novo: agora cabem as 2 linhas');
    await t.toque({ acao: 'pl-menos' });
    assert.deepStrictEqual([t.doS('zoomPl'), t.outros.galpao_relatorio_planta_zoom, t.plTamanho()[0], t.el('plMenos').disabled, t.el('plInteira').attrs['aria-pressed']], [null, 'inteira', '340px', true, 'true'], 'chegando na largura do quadro volta a ser "inteira" (acompanha a tela)');
    await t.toque({ acao: 'pl-mais' }); await t.toque({ acao: 'pl-mais' });
    assert.deepStrictEqual([t.doS('zoomPl'), t.plTamanho()[0]], [0.46, '527px']);
    await t.toque({ acao: 'pl-inteira' });
    assert.deepStrictEqual([t.doS('zoomPl'), t.outros.galpao_relatorio_planta_zoom, t.plTamanho()[0]], [null, 'inteira', '340px']);
    /* A PINÇA: no meio do gesto só o tamanho muda — os botões FICAM (trocar o que está debaixo do dedo solta o gesto); quando os dedos saem, são refeitos e o zoom fica lembrado */
    { const r = t.el('plantaRolagem'), dedos = (d) => ({ touches: [{ clientX: 100, clientY: 100 }, { clientX: 100 + d, clientY: 100 }], preventDefault() {} }), antes = t.plBotoes();
      r.ouv.touchstart(dedos(100)); r.ouv.touchmove(dedos(200));
      assert.deepStrictEqual([t.doS('zoomPl'), t.plTamanho()[0], t.plTamanho()[2], t.plBotoes() === antes, t.outros.galpao_relatorio_planta_zoom, t.el('plMenos').disabled], [0.59, '676px', '0.59', true, 'inteira', false]);
      r.ouv.touchend({ touches: [] });
      assert.deepStrictEqual([t.outros.galpao_relatorio_planta_zoom, t.plBotoes() === antes, /data-filtro-predio="D-01"[^>]*><b>01<\/b><small>11<\/small><\/button>/.test(t.plBotoes())], ['0.59', false, true]); }
    await t.toque({ acao: 'pl-inteira' });
    /* PLANTA | RUAS: as fileiras de antes no lugar do desenho (um dos dois); a escolha fica lembrada e vale pro 📦 também */
    await t.toque({ mapa: 'ruas' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length, t.plModo('sModo'), t.plModo('modo'), t.outros.galpao_relatorio_mapa, t.el('sLegendaRuas').hidden, t.doS('plCasa')],
      [true, todos.length, 'ruas', 'ruas', 'ruas', false, null]);
    await t.toque({ mapa: 'planta' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('sCalor').innerHTML, t.plModo('sModo'), t.outros.galpao_relatorio_mapa, t.el('sLegendaRuas').hidden, nPl(t, /class="pl q\d" data-filtro-predio="/g)], [false, '', 'planta', 'planta', true, todos.length]);
    await t.toque({ mapa: 'outra-coisa' });
    assert.deepStrictEqual([t.plModo('sModo'), t.outros.galpao_relatorio_mapa], ['planta', 'planta'], 'o que não é "ruas" é a planta');
    /* O DESENHO NÃO PASSEIA: desenhar de novo (o filtro, a métrica, o estoque lido de novo — que redesenha os três relatórios) não tira ele do lugar
       nem põe de novo (mudar de lugar perde a rolagem de lado do zoom): entrou no 🔥 UMA vez (as fileiras só escondem ele, não tiram), nunca no 📦 */
    await t.toque({ acao: 'atualizar' }); await t.toque({ filtroRua: 'D' }, ['pl-rua']); await t.toque({ acao: 's-limpar' });
    assert.deepStrictEqual([t.plCasa(), t.el('sPlanta').postos, t.el('ePlanta').postos || 0, t.el('sPlanta').filhos.length], ['sPlanta', 1, 0, 1]);
    /* NÃO CARREGOU: o desenho sai junto com os números (não fica o mapa do período de antes); o Tentar de novo traz de volta */
    t.respostas.saidas = () => new Error('caiu');
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('sModo').innerHTML, t.el('sLegenda').hidden, t.el('sNumeros').innerHTML, t.el('sAviso').textContent, t.doS('plPinta')], [true, '', true, '', '⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', null]);
    t.respostas.saidas = (u) => saidasDe(u);
    await t.toque({ acao: 's-atualizar' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.plCasa(), t.plModo('sModo'), nPl(t, /class="pl q\d" data-filtro-predio="/g)], [false, 'sPlanta', 'planta', todos.length]);
  }
  { /* o que estava LEMBRADO: o zoom (o que não é número, ou não é zoom, é "inteira"); as fileiras */
    let t = abrir({ mapa: null, busca: '?r=saidas', outros: { galpao_relatorio_planta_zoom: '0.8' } }); await folga();
    assert.deepStrictEqual([t.doS('zoomPl'), t.plTamanho(), t.el('plMenos').disabled, t.el('plInteira').attrs['aria-pressed']], [0.8, ['917px', '758px', '0.8', 'scale(0.8) translate(-48px,-128px)'], false, 'false']);
    t = abrir({ mapa: null, busca: '?r=saidas', outros: { galpao_relatorio_planta_zoom: '9' } }); await folga();
    assert.deepStrictEqual([t.plTamanho()[0], t.el('plMais').disabled, t.el('plMenos').disabled], ['1834px', true, false], 'nunca além do máximo (1,6): o + parado');
    for (const z of ['inteira', 'abc', '-1', '0', '']) { t = abrir({ mapa: null, busca: '?r=saidas', outros: { galpao_relatorio_planta_zoom: z } }); await folga(); assert.deepStrictEqual([t.doS('zoomPl'), t.plTamanho()[0]], [null, '340px'], z); }
    t = abrir({ mapa: 'ruas', busca: '?r=saidas' }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.plBotoes(), t.el('plantaCaixa').hidden, (t.el('sCalor').innerHTML.match(/class="cl-p q/g) || []).length, t.plModo('sModo')], [null, '', true, todos.length, 'ruas'], 'lembrado "ruas": o desenho nem sai do lugar');
    /* …e, fora de uso, não é desenhado por tabela (a janela que muda de tamanho, o "Marcar prédios soltos" que abre, o + tocado por engano) */
    t.ouvJanela.resize(); t.el('mapaBox').ouv.toggle(); await t.toque({ acao: 'pl-mais' });
    assert.deepStrictEqual([t.plBotoes(), t.el('planta').style.width, t.el('plantaExtras').innerHTML, t.doS('zoomPl'), t.outros], ['', undefined, '', null, {}]);
    for (const m of ['planta', 'RUAS', 'x', '']) { t = abrir({ mapa: m, busca: '?r=saidas' }); await folga(); assert.deepStrictEqual([t.plCasa(), t.el('sCalor').innerHTML, t.plModo('sModo')], ['sPlanta', '', 'planta'], m); }
    /* a tela larga de uma coluna só (o tablet deitado): o desenho não passa de 70% da altura da janela */
    t = abrir({ mapa: null, busca: '?r=saidas', larguraPlanta: 1000, alturaJanela: 700 }); await folga();
    assert.deepStrictEqual(t.plTamanho().slice(0, 2), [Math.round(1146 * 490 / 947) + 'px', '490px']);
    t = abrir({ mapa: null, busca: '?r=saidas', larguraPlanta: 1000, alturaJanela: 100 }); await folga();
    assert.deepStrictEqual(t.plTamanho().slice(0, 2), [Math.round(1146 * 260 / 947) + 'px', '260px'], 'a janela baixinha: pelo menos 260 px de altura');
  }
  { /* o quadro FORA DA TELA (sem largura): nada é desenhado — e nada quebra; quando ele aparece (a janela mudou de tamanho), desenha */
    const t = abrir({ mapa: null, busca: '?r=saidas', larguraPlanta: 0 }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.plBotoes(), t.el('planta').style.width, t.sNumeros()[0]], ['sPlanta', '', undefined, 'Saídas: 18']);
    await t.toque({ acao: 'pl-mais' });
    assert.deepStrictEqual([t.doS('zoomPl'), t.outros], [null, {}], 'o + sem o desenho na tela não mexe em nada');
    t.larguraPlanta.v = 300; t.ouvJanela.resize(); await folga();
    assert.deepStrictEqual([nPl(t, /class="pl q\d" data-filtro-predio="/g), t.plTamanho()[0]], [todos.length, '300px']);
    t.larguraPlanta.v = 412; t.ouvJanela.resize(); await folga();
    assert.strictEqual(t.plTamanho()[0], '412px', 'o celular deitado: o desenho acompanha');
    /* a janela muda de tamanho SEM mudar o desenho (no celular, a barra do endereço some ao rolar): os botões FICAM — trocar o que está debaixo do
       dedo perde o toque. Mudou a escala, ou o relatório desenhou de novo (o filtro, a métrica): aí são refeitos */
    const marca0 = '<!-- os de antes -->';
    t.el('plantaBotoes').innerHTML += marca0; t.ouvJanela.resize(); t.ouvJanela.resize();
    assert.ok(t.plBotoes().endsWith(marca0), 'o mesmo tamanho: os mesmos botões');
    await t.toque({ metrica: 'unidades' });
    assert.ok(!t.plBotoes().includes(marca0) && /class="pl q5" data-filtro-predio="A-01"/.test(t.plBotoes()), 'o relatório desenhou de novo (a mesma escala): botões novos');
    t.el('plantaBotoes').innerHTML += marca0; t.larguraPlanta.v = 340; t.ouvJanela.resize();
    assert.ok(!t.plBotoes().includes(marca0) && t.plTamanho()[0] === '340px', 'a escala mudou: botões novos');
    /* o desenho que saiu da tela e voltou (as fileiras e a planta de novo) é refeito */
    t.el('plantaBotoes').innerHTML += marca0; await t.toque({ mapa: 'ruas' }); await t.toque({ mapa: 'planta' });
    assert.ok(!t.plBotoes().includes(marca0) && nPl(t, /class="pl q\d" data-filtro-predio="/g) === todos.length);
  }
  { /* o 📦 ESTOQUE na planta: o mapa de marcar prédios — o toque no prédio marca/desmarca, no nome da rua a rua inteira; as fileiras não são desenhadas */
    const t = abrir({ mapa: null }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, t.el('mapa').innerHTML, t.plModo('modo'), t.outros], ['ePlanta', false, '', 'planta', {}]);
    assert.ok(t.plBotoes().startsWith('<div class="pl-camada marca" style="font-size:calc(8px / var(--k))">'));
    assert.deepStrictEqual([nPl(t, /class="pl q0" data-predio="[^"]*" aria-pressed="true"/g), nPl(t, /class="pl-rua" data-grupo="[A-Z]{1,2}:todos" aria-pressed="true"/g), /data-predio="A-01"[^>]*><b>01<\/b><\/button>/.test(t.plBotoes())], [todos.length, ruas.length, true], 'abre com o galpão todo marcado; no quadrinho, o número do prédio');
    await t.toque({ predio: 'A-01' }, ['pl', 'q0']);
    assert.deepStrictEqual([t.marcados().length, /data-predio="A-01" aria-pressed="false"/.test(t.plBotoes()), /data-grupo="A:todos" aria-pressed="mixed" aria-label="Rua A: 18 de 19 prédios marcados"/.test(t.plBotoes()), JSON.parse(t.guardado.v).sel.length],
      [todos.length - 1, true, true, todos.length - 1], 'desmarca o prédio; a rua fica "em parte"; lembrado na hora');
    await t.toque({ grupo: 'A:todos' }, ['pl-rua']);
    assert.deepStrictEqual([t.marcados().length, /data-grupo="A:todos" aria-pressed="true"/.test(t.plBotoes())], [todos.length, true], 'o nome da rua marca a rua inteira');
    await t.toque({ grupo: 'A:todos' }, ['pl-rua']);
    assert.deepStrictEqual([t.marcados().length, /data-grupo="A:todos" aria-pressed="false"/.test(t.plBotoes()), t.el('titulo').textContent.indexOf('📦 Estoque de: ') === 0], [todos.length - 19, true, true], 'de novo, desmarca a rua');
    /* o prédio que o painel acrescentou (a fila embaixo do desenho) marca igual; o que não é botão de mapa com data-predio, não */
    await t.toque({ predio: 'A-01' }, ['pl-novo', 'q0']);
    assert.ok(t.marcados().indexOf('A-01') >= 0);
    const n = t.marcados().length;
    await t.toque({ predio: 'A-03' }, ['outro']); await t.toque({ predio: 'A-03' }, []);
    assert.strictEqual(t.marcados().length, n);
    /* "Marcar prédios soltos" aberto: o desenho toma o tamanho do quadro que apareceu */
    t.larguraPlanta.v = 400; t.el('mapaBox').ouv.toggle(); await folga();
    assert.strictEqual(t.plTamanho()[0], '400px');
    /* as fileiras no 📦 (a mesma escolha do 🔥) e de volta */
    await t.toque({ mapa: 'ruas' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('mapa').innerHTML.length > 1000, t.plModo('modo')], [true, true, 'ruas']);
    await t.toque({ mapa: 'planta' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('mapa').innerHTML, t.plCasa()], [false, '', 'ePlanta']);
    /* O DESENHO É UM SÓ: vai pra dentro do relatório que abre, pintado por ele — e volta */
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /class="pl q\d" data-filtro-predio="/g), nPl(t, /data-predio="/g), t.plBotoes().startsWith('<div class="pl-camada" style=')], ['sPlanta', todos.length, 0, true]);
    assert.deepStrictEqual([t.el('ePlanta').filhos.length, t.el('sPlanta').filhos.length], [0, 1], 'saiu de um e entrou no outro');
    await t.toque({ rel: 'estoque' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /class="pl q0" data-predio="/g), nPl(t, /data-filtro-predio="/g), t.el('sPlanta').filhos.length], ['ePlanta', todos.length, 0, 0]);
    /* com o 📦 aberto, ler o estoque de novo redesenha o 🔥 também (ele já tem as saídas) — e o 🔥 NÃO leva o desenho embora */
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /class="pl q0" data-predio="/g), t.el('sPlanta').filhos.length, t.el('plantaCaixa').hidden], ['ePlanta', todos.length, 0, false]);
    /* …e pro 🚶 (13/12: as setas do caminho) — onde fica quando o estoque é lido de novo com ele aberto; o quadro das passagens não é desenhado */
    await t.toque({ rel: 'caminho' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /class="pl q\d" data-onde-rua="/g), nPl(t, /data-predio="|data-filtro-predio="/g), t.el('ePlanta').filhos.length, t.el('cMatriz').innerHTML], ['cPlanta', todos.length, 0, 0, '']);
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /class="pl q\d" data-onde-rua="/g), t.el('plantaCaixa').hidden], ['cPlanta', todos.length, false]);
  }
  { /* sem a planta do galpão (não carregou): nem o desenho, nem as teclas "planta | ruas" — no 📦 e no 🔥 */
    const t = abrir({ mapa: null, planta: () => new Error('planta') }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, t.el('modo').innerHTML, t.plBotoes()], [null, true, '', '']);
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.plCasa(), t.el('sModo').innerHTML, t.el('sCalor').innerHTML], [null, '', '']);
    /* a planta chega depois (o Tentar de novo): o desenho aparece no relatório aberto */
    t.respostas.planta = () => ({ ok: true, ruas });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, nPl(t, /class="pl q\d" data-filtro-predio="/g), t.plModo('sModo')], ['sPlanta', false, todos.length, 'planta']);
  }
  { /* a planta de AGORA diferente do desenho: o prédio que o painel tirou sai riscado (sem toque); o que ele acrescentou vai na fila embaixo, com o mesmo toque */
    const outra = ruas.map((r) => (r.rua === 'A' ? Object.assign({}, r, { impar: r.impar.slice(1), par: r.par.concat([Object.assign({}, r.par[0], { codigo: 'A-22', predio: 22 })]) }) : r));
    const t = abrir({ mapa: null, busca: '?r=saidas', planta: () => ({ ok: true, ruas: outra }) }); await folga();
    assert.deepStrictEqual([nPl(t, /class="pl fora" disabled aria-label="A-01: não está mais na planta do galpão"/g), nPl(t, /class="pl q\d" data-filtro-predio="/g), /data-filtro-predio="A-01"/.test(t.plBotoes())], [1, todos.length - 1, false]);
    assert.strictEqual(t.el('plantaExtras').innerHTML, '<div class="pl-novos"><span>Ainda fora do desenho:</span><button type="button" class="pl-novo q0" data-filtro-predio="A-22" aria-pressed="false" title="A-22: nenhuma saída no período"><b>A-22</b></button></div>');
    await t.toque({ filtroPredio: 'A-22' }, ['pl-novo', 'q0']);
    assert.ok(t.el('plantaExtras').innerHTML.includes('data-filtro-predio="A-22" aria-pressed="true"') && / · só prédio A-22$/.test(t.el('sTitulo').textContent));
    await t.toque({ rel: 'estoque' });
    assert.ok(t.el('plantaExtras').innerHTML.startsWith('<div class="pl-novos marca"><span>Ainda fora do desenho:</span><button type="button" class="pl-novo q0" data-predio="A-22" aria-pressed="true" title="A-22: ') && nPl(t, /class="pl fora"/g) === 1);
    /* (Codex #1290) …e no 🚶 o prédio da fila leva a RUA dele, como os do desenho: o toque mostra as viagens da rua A (com o código dele o
       🚶 filtraria uma "rua A-22", que não existe, e mostraria zero viagem) */
    await t.toque({ rel: 'caminho' }); await folga();
    assert.strictEqual(t.el('plantaExtras').innerHTML, '<div class="pl-novos caminho"><span>Ainda fora do desenho:</span><button type="button" class="pl-novo q0" data-onde-rua="A" aria-pressed="false" title="A-22: nenhuma viagem parou aqui — Rua A: as viagens que passaram nela"><b>A-22</b></button></div>');
    await t.toque({ ondeRua: 'A' }, ['pl-novo', 'q0']);
    assert.deepStrictEqual([t.doS('cOnde'), t.el('cTitulo').textContent.replace(/^.* · /, ''), t.cNumeros()[0], t.el('plantaExtras').innerHTML.includes('data-onde-rua="A" aria-pressed="true"'), nPl(t, /<g class="q\d/g)],
      [{ rua: 'A' }, 'só Rua A', 'Viagens: 4', true, 2]);
  }
  /* ═══ C5 — 🚶 O CAMINHO DESENHADO NA PLANTA rodando (13/12) ═══ (o aparelho não lembra nada do mapa: a planta) */
  { /* o 🚶 abre na planta: as SETAS de uma rua pra outra (as mesmas passagens do quadro), os prédios e as ruas com o toque da rua; o quadro NÃO é desenhado */
    const t = abrir({ mapa: null, busca: '?r=caminho' }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, t.el('cMatriz').innerHTML, t.plModo('cModo'), t.el('cLegenda').hidden, t.el('cLegendaTexto').textContent, t.outros],
      ['cPlanta', false, '', 'planta', false, 'a seta vai de uma rua pra outra · o prédio verde é onde pararam (mais forte, mais viagens)', {}]);
    assert.ok(t.el('cModo').innerHTML.includes('data-mapa="ruas" aria-pressed="false" title="O quadro das passagens: a linha é de onde saiu, a coluna pra onde foi">▦ quadro</button>'), 'no 🚶 o outro mapa é o QUADRO');
    assert.ok(t.plBotoes().startsWith('<div class="pl-camada caminho" style='));
    /* (13/12) os prédios onde as viagens pararam em tom (os 7 das 5 viagens; A-01 em 4 delas, o mais forte) — os outros sem; o toque é o da rua */
    assert.deepStrictEqual([(t.plBotoes().match(/class="pl q[1-5]" data-onde-rua="[A-Z]" aria-pressed="false" aria-label="[A-Z]-\d\d/g) || []).map((x) => x.slice(-4)).sort(), /class="pl q5" data-onde-rua="A" aria-pressed="false" aria-label="A-01: 4 viagens pararam aqui/.test(t.plBotoes())],
      [['A-01', 'A-03', 'A-05', 'B-01', 'B-03', 'D-03', 'D-21'], true]);
    assert.deepStrictEqual([nPl(t, /class="pl q\d" data-onde-rua="[A-Z]{1,2}" aria-pressed="false"/g), nPl(t, /class="pl-rua" data-onde-rua="/g), nPl(t, /<g class="q\d/g), [...t.plBotoes().matchAll(/class="pl-seta q(\d)" data-onde-passagem="([A-Z])&gt;([A-Z])" aria-pressed="(true|false)" aria-label="([^"]*)"[^>]*>([^<]*)</g)].map((m) => m.slice(1).join('|'))],
      [todos.length, ruas.length, 3, ['3|B|D|false|Rua B → Rua D: 1 vez|1', '3|B|A|false|Rua B → Rua A: 1 vez|1', '5|A|B|false|Rua A → Rua B: 4 vezes|4']], 'as 3 passagens das 5 viagens; a mais feita por último (por cima)');
    assert.ok(/<svg class="pl-setas" width="1194" height="1075" viewBox="0 0 1194 1075" aria-hidden="true"><g class="q3"><path d="M[-\d. ]+Q[-\d. ]+" fill="none" stroke="currentColor" stroke-width="[\d.]+" stroke-linecap="round"\/><polygon points="[-\d., ]+" fill="currentColor"\/><\/g>/.test(t.plBotoes()));
    /* O TOQUE na letra da rua, num PRÉDIO dela, e no número de uma seta — como no quadro; de novo, volta */
    await t.toque({ ondeRua: 'D' }, ['pl-rua']);
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], t.doS('cOnde'), nPl(t, /<g class="q\d/g), /class="pl-rua" data-onde-rua="D" aria-pressed="true"/.test(t.plBotoes()), nPl(t, /class="pl q\d" data-onde-rua="D" aria-pressed="true"/g), nPl(t, /class="pl q\d" data-onde-rua="[^D]" aria-pressed="true"/g), t.el('cLegendaTexto').textContent],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Rua D', 'Viagens: 2', { rua: 'D' }, 1, true, 22, 0, 'a seta vai de uma rua pra outra · aqui: a passagem da Rua D · o prédio verde é onde pararam (mais forte, mais viagens)'], 'a rua escolhida: só as setas dela, a letra e os prédios dela acesos');
    await t.toque({ ondeRua: 'A' }, ['pl', 'q0']);
    assert.deepStrictEqual([t.doS('cOnde'), nPl(t, /<g class="q\d/g), t.el('cLegendaTexto').textContent], [{ rua: 'A' }, 2, 'a seta vai de uma rua pra outra · aqui: as 2 passagens da Rua A (chegando e saindo) · o prédio verde é onde pararam (mais forte, mais viagens)'], 'o toque num prédio é o toque na rua dele');
    await t.toque({ ondeRua: 'A' }, ['pl', 'q0']);
    assert.deepStrictEqual([t.doS('cOnde'), nPl(t, /<g class="q\d/g), nPl(t, /aria-pressed="true"/g)], [null, 3, 0]);
    await t.toque({ ondePassagem: 'B>D' }, ['pl-seta', 'q3']);
    assert.deepStrictEqual([t.el('cTitulo').textContent, t.cNumeros()[0], nPl(t, /<g class="q\d/g), /<g class="q3 marcada">/.test(t.plBotoes()), /class="pl-seta q3" data-onde-passagem="B&gt;D" aria-pressed="true"/.test(t.plBotoes()), nPl(t, /aria-pressed="true"/g)],
      ['🚶 O caminho — os últimos 30 dias (07/12 a 13/12) · só Rua B → Rua D', 'Viagens: 1', 3, true, true, 1], 'a passagem escolhida fica marcada; o desenho continua com as outras');
    await t.toque({ acao: 'c-limpar' });
    /* QUEM: as setas são as da pessoa */
    await t.toque({ pessoa: 'p:Beto' });
    assert.deepStrictEqual([...t.plBotoes().matchAll(/data-onde-passagem="([A-Z])&gt;([A-Z])"[^>]*>([^<]*)</g)].map((m) => m[1] + m[2] + '=' + m[3]), ['BD=1', 'AB=1']);
    await t.toque({ pessoa: 'todos' });
    /* PLANTA | QUADRO: o quadro de antes no lugar do desenho (um dos dois); a mesma escolha do 🔥 e do 📦 */
    await t.toque({ mapa: 'ruas' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, (t.el('cMatriz').innerHTML.match(/data-onde-passagem="/g) || []).length, t.plModo('cModo'), t.plModo('sModo') || t.plModo('modo'), t.el('cLegendaTexto').textContent, t.outros.galpao_relatorio_mapa],
      [true, 3, 'ruas', 'ruas', 'a linha é de onde saiu · a coluna, pra onde foi', 'ruas']);
    await t.toque({ mapa: 'planta' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('cMatriz').innerHTML, t.plCasa(), nPl(t, /<g class="q\d/g), t.el('cLegendaTexto').textContent], [false, '', 'cPlanta', 3, 'a seta vai de uma rua pra outra · o prédio verde é onde pararam (mais forte, mais viagens)']);
    /* o desenho é um só: vai pro 🔥 (sem seta nenhuma, com o calor) e volta pro 🚶 (com as setas) */
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /pl-seta|pl-setas/g), nPl(t, /class="pl q\d" data-filtro-predio="/g)], ['sPlanta', 0, todos.length]);
    await t.toque({ rel: 'caminho' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /<g class="q\d/g), nPl(t, /data-filtro-predio="/g), t.el('cPlanta').filhos.length, t.el('sPlanta').filhos.length], ['cPlanta', 3, 0, 1, 0]);
    /* com o 🚶 aberto, ler o estoque de novo redesenha os três — e nem o 📦 nem o 🔥 levam o desenho embora */
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /<g class="q\d/g), t.el('cPlanta').postos, t.el('plantaCaixa').hidden], ['cPlanta', 3, 2, false]);
    /* NÃO CARREGOU: o desenho sai junto com os números; o Tentar de novo traz de volta */
    t.respostas.caminho = () => new Error('caiu');
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('cModo').innerHTML, t.el('cLegenda').hidden, t.el('cNumeros').innerHTML, t.doS('plPinta')], [true, '', true, '', null]);
    t.respostas.caminho = (u) => caminhoDe(u);
    await t.toque({ acao: 'c-atualizar' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.plCasa(), nPl(t, /<g class="q\d/g)], [false, 'cPlanta', 3]);
  }
  { /* lembrado "ruas": o 🚶 abre no quadro; ninguém separou: o desenho sem seta e a legenda dizendo; a rua das viagens que o desenho não tem: dita */
    let t = abrir({ mapa: 'ruas', busca: '?r=caminho' }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.plBotoes(), (t.el('cMatriz').innerHTML.match(/data-onde-passagem="/g) || []).length, t.plModo('cModo'), t.el('cLegendaTexto').textContent], [null, '', 3, 'ruas', 'a linha é de onde saiu · a coluna, pra onde foi']);
    t = abrir({ mapa: null, busca: '?r=caminho', caminho: () => ({ ok: true, dias: 30, pausa_min: 30, viagens: [], ignoradas: 0 }) }); await folga();
    assert.deepStrictEqual([t.plCasa(), nPl(t, /pl-seta|pl-setas/g), nPl(t, /class="pl q0" data-onde-rua="/g), t.el('cLegendaTexto').textContent], ['cPlanta', 0, todos.length, 'a seta vai de uma rua pra outra · nenhuma passagem neste período']);
    /* (13/12) quem NÃO TROCA DE RUA — o caso do Lucas ("Pq no lucas nao tem mostrando o caminho?"; "Fala 3 viagens mas só mostra 1
       caminho"): nenhuma seta, mas os prédios onde ele parou acesos em verde, e a legenda dizendo que não houve troca de rua */
    t = abrir({ mapa: null, busca: '?r=caminho', caminho: () => ({ ok: true, dias: 30, pausa_min: 30, ignoradas: 0, viagens: [VIAGEM('Lucas', 'L1', '2026-12-13T12:00:00.000Z', '2026-12-13T12:05:00.000Z', [['A-01', 2, 3], ['A-03', 1, 1]]),
      VIAGEM('Lucas', 'L2', '2026-12-13T14:00:00.000Z', '2026-12-13T14:05:00.000Z', [['A-01', 1, 1]])] }) }); await folga();
    assert.deepStrictEqual([nPl(t, /pl-seta|<g class=/g), (t.plBotoes().match(/class="pl q[1-5]" data-onde-rua="A"[^>]*aria-label="A-\d\d/g) || []).map((x) => x.slice(-4)), nPl(t, /class="pl q5" data-onde-rua="A" aria-pressed="false" aria-label="A-01: 2 viagens pararam aqui/g),
      t.el('cLegendaTexto').textContent, t.cNumeros()[4]], [0, ['A-01', 'A-03'], 1, 'a seta vai de uma rua pra outra · nenhuma troca de rua neste período · o prédio verde é onde pararam (mais forte, mais viagens)', 'Trocas de rua: 0']);
    /* o verde: do mais fraco ao mais forte (o laranja é das setas) — no desenho e na fila do que ainda está fora dele */
    { const css = telaHtml.slice(telaHtml.indexOf('<style>'), telaHtml.indexOf('</style>'));
      for (const quem of ['.pl-camada.caminho .pl', '.pl-novos.caminho button']) {
        const tons = [1, 2, 3, 4, 5].map((q) => Number((new RegExp(quem.replace(/\./g, '\\.') + '\\.q' + q + '\\{background:rgba\\(61,196,160,(\\.\\d+)\\)').exec(css) || [])[1]));
        assert.ok(tons.every((x, k) => x > 0 && x < 1 && (k === 0 || x > tons[k - 1])), quem + ': ' + tons);
      }
      /* (Codex #1293) a rua escolhida continua se vendo nos prédios verdes: o aro amarelo vem DEPOIS dos tons e pesa mais que eles (o
         :not(.q0) — o prédio sem parada fica com o fundo amarelo de antes) */
      const aro = css.indexOf('.pl-camada.caminho .pl[aria-pressed="true"]:not(.q0){border-color:var(--girassol);box-shadow:inset 0 0 0 calc(1.5px / var(--k)) var(--girassol)}');
      assert.ok(aro > css.indexOf('.pl-camada.caminho .pl.q5{') && aro > css.indexOf('.pl-camada.caminho .pl[aria-pressed="true"]{background:rgba(242,179,61,.4)') &&
        css.includes('.pl-novos.caminho button[aria-pressed="true"]:not(.q0){border-color:var(--girassol);box-shadow:inset 0 0 0 1.5px var(--girassol)}'), 'o aro da escolha nos prédios verdes'); }
    t = abrir({ mapa: null, busca: '?r=caminho', caminho: () => ({ ok: true, dias: 30, pausa_min: 30, ignoradas: 0, viagens: [VIAGENS_30[1], { quem: 'Ana', lista: 'L7', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:05:00.000Z', bipes: 2, unidades: 2, paradas: [['A-01', 1, 1], ['ZZ-01', 1, 1]] }] }) }); await folga();
    assert.deepStrictEqual([nPl(t, /<g class="q\d/g), t.el('cLegendaTexto').textContent], [1, 'a seta vai de uma rua pra outra · 1 passagem de rua que não está no desenho: só no quadro e na tabela · o prédio verde é onde pararam (mais forte, mais viagens)'], 'A → ZZ não dá pra desenhar: dito');
  }
  /* ═══ C6 — 🧊 PARADO E ESPAÇO rodando (13/12, 10d) ═══ (o relógio da tela parado em 20/12 ao meio-dia de Brasília — o registro das saídas,
     desde 05/12, tem 15 dias —; o aparelho "lembra" as fileiras, como nos testes de antes do mapa na planta) */
  const AGORA_P = Date.parse('2026-12-20T15:00:00.000Z'), DA_GOOD = { empresa: 'good', empresa_nome: 'GOOD' };
  const prodP = (sku, custo, locais, extra) => Object.assign({ sku, nome: 'Nome ' + sku, custo, locais: locais.map(([endereco, qtd]) => ({ endereco, qtd, contado_em: '2026-12-06T12:00:00.000Z' })) }, extra);
  /* o KJ-1 (espalhado em 3; saiu ontem), o GD-9 (sem custo; nunca saiu), o LX-2 (saiu há 12 dias), o GO-1 e o KJ-1 da GOOD, o DF-1 (na área de
     defeito), o FP-7 (num prédio fora da planta; nunca saiu) e o AC-3 (espalhado; acabando) */
  const PRODUTOS_P = [prodP('KJ-1', 10, [['D-01-01-01', 50], ['D-03-01-01', 20], ['A-01-01-01', 5]]), prodP('GD-9', 0, [['A-01-02-01', 100]]), prodP('LX-2', 3, [['B-03-01-01', 8]]), prodP('GO-1', 7, [['C-01-01-01', 40]], DA_GOOD),
    prodP('KJ-1', 2, [['C-01-02-01', 9]], DA_GOOD), prodP('DF-1', 9, [['J-13-01-01', 6]]), prodP('FP-7', 5, [['ZZ-99-01-01', 4]]), prodP('AC-3', 1, [['D-01-02-01', 6], ['D-01-03-01', 3], ['D-05-01-01', 1]])];
  const SAIDAS_P = [SAIU('KJ-1', 'D-01-01-01', 4, 30, '2026-12-19T12:00:00.000Z'), SAIU('KJ-1', 'D-03-01-01', 1, 5, '2026-12-11T12:00:00.000Z'), SAIU('LX-2', 'B-03-01-01', 1, 2, '2026-12-08T12:00:00.000Z'),
    SAIU('KJ-1', 'C-01-02-01', 2, 6, '2026-12-17T12:00:00.000Z', DA_GOOD), SAIU('AC-3', 'D-01-02-01', 9, 45, '2026-12-19T12:00:00.000Z')];
  const saidasP = (u, extra) => { const dias = Number((/[?&]dias=(\d+)/.exec(u) || [])[1]) || null;
    return Object.assign({ ok: true, dias, desde: dias ? '2026-11-21T03:00:00.000Z' : null, ate: '2026-12-20T15:00:00.000Z', completo: true, lido_desde: null, saidas: SAIDAS_P, por_dia: [], listas: 0, sem_lista: 0, ignoradas: 0, vizinha: { id: 'good', nome: 'GOOD' } }, extra); };
  const abrirP = (o) => abrir(Object.assign({ busca: '?r=parado', agora: AGORA_P, tudo: () => ({ ok: true, produtos: PRODUTOS_P, vizinha: { id: 'good', nome: 'GOOD' } }), saidas: (u) => saidasP(u, o && o.agora ? { ate: new Date(o.agora).toISOString() } : null) }, o));
  const lemP = (t) => { try { return JSON.parse(t.outros.galpao_relatorio_parado) || {}; } catch (e) { return {}; } };
  const pedTudo = (t) => t.pedidos.filter((p) => p[0] === marca.PREFIXO + '/localizacao-tudo').length;
  /* o quadrinho de um prédio no mapa em fileiras → [apertado, o título, o número] */
  const calorP = (t, cod) => (new RegExp('data-parado-predio="' + cod + '" aria-pressed="(true|false)" title="([^"]*)"><b>\\d+</b><small>([^<]*)</small>').exec(t.el('pCalor').innerHTML) || []).slice(1);
  const prazoP = (t) => [(/data-parado-dias="(\d+)" aria-pressed="true"/.exec(t.el('pLimiares').innerHTML) || [])[1], (t.el('pLimiares').innerHTML.match(/ disabled /g) || []).length];
  const abasP = (t) => (t.el('pQuebras').innerHTML.match(/data-quebra="([a-zA-Z]+)"/g) || []).map((x) => x.slice(13, -1));
  const TIT_P = '🧊 Parado e espaço — sem saída há 15 dias ou mais';
  { /* ABRE pelo ?r=parado: pede a planta e o estoque (uma vez) e as saídas DUAS vezes — desde o começo e os últimos 30 dias —; o relatório inteiro */
    const t = abrirP(); await folga();
    assert.deepStrictEqual([t.relAberto(), t.el('relParado').hidden, t.el('relCaminho').hidden, t.el('relSaidas').hidden, t.el('relEstoque').hidden, pedS(t), pedC(t), pedPlanta(t), pedTudo(t), t.outros],
      ['parado', false, true, true, true, ['', '?dias=30'], [], 1, 1, {}], '?r=parado abre direto nele: as saídas de sempre e as da janela — e a planta e o estoque uma vez só');
    assert.deepStrictEqual(t.pedidos.filter((x) => x[0].indexOf(URL_S) === 0).map((x) => x.slice(1)), [['GET', 'same-origin', 'no-store'], ['GET', 'same-origin', 'no-store']], 'com a sessão, sem cache');
    /* o prazo de saída é 30 dias — o registro só tem 15: vale o de 15 (aceso), e os que ele não alcança ficam apagados */
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.pNumeros(), prazoP(t), t.doS('pDias'), t.pAba(), abasP(t), t.pLinhas(), t.pPrimeira(), t.el('pPlanilha').disabled, t.el('pLimpar').hidden, t.el('pAviso').textContent, t.el('pLegenda').hidden, t.el('pLegendaTexto').textContent],
      [TIT_P, ['🧊 Parados: 3 produtos', 'Peças paradas: 144', '💰 Custo parado: R$ 300', '🧩 Espalhados: 2', '⏳ Acabando: 1', '🟩 Posições livres: 859 de 869'], ['15', 3], 30, 'parados', ['parados', 'espalhados', 'cobertura', 'livresRua', 'livresPredio', 'livres'], 3, 'Nome GO-1',
        false, true, '', false, 'mais peças paradas']);
    assert.deepStrictEqual([t.el('pPeTexto').innerHTML, t.el('pPe').hidden, t.el('pLido').textContent, t.el('pQuantas').textContent, t.el('pOrdenar').hidden, t.el('pComo').textContent, t.el('pAtualizar').disabled],
      ['<span>o galpão todo</span><span>3 parados</span><span>859 posições livres</span>', false, 'lido às 12:00', '', false, '⏳ A cobertura é o estoque dividido pelo que saiu por dia de 05/12 até hoje (16 dias). 🧩 Espalhado é o produto em 3 posições ou mais.', false]);
    assert.ok(t.el('pNotas').innerHTML.includes('<b>📅 O registro das saídas</b> — começa em 05/12 (15 dias até hoje).') && t.el('pNotas').innerHTML.includes('<b>🛠️ Área de defeito</b> — fica fora deste relatório: 6 un. em 1 posição') && !/Faltou|ilegíve/.test(t.el('pNotas').innerHTML));
    assert.ok(/<option value="">o parado há mais tempo primeiro<\/option>/.test(t.el('pOrdenar').innerHTML) && (t.el('pTabela').innerHTML.match(/<tr data-nunca="1">/g) || []).length === 3);
    /* o mapa (em fileiras): as peças paradas de cada prédio; "planta | ruas"; o que o mapa pinta */
    assert.deepStrictEqual([calorP(t, 'A-01'), calorP(t, 'D-01'), calorP(t, 'J-13'), (t.el('pCalor').innerHTML.match(/class="cl-p q\d" data-parado-predio="/g) || []).length, t.plCasa(), t.el('plantaCaixa').hidden, t.plModo('pModo'), /data-parado-pinta="parado" aria-pressed="true"/.test(t.el('pPintas').innerHTML)],
      [['false', 'A-01: 100 un. paradas · 8 de 10 posições livres', '100'], ['false', 'D-01: nada parado · 2 de 5 posições livres', ''], ['false', 'J-13: área de defeito — fora deste relatório', ''], todos.length, null, true, 'ruas', true]);
    /* O PRAZO: outro prazo é conta em cima do que já veio (não pede nada ao servidor) e fica lembrado; o que não é prazo não muda nada; o que o
       registro não alcança fica guardado como o pedido — a tela mostra o maior que ele alcança */
    await t.toque({ paradoDias: '7' });
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.pNumeros().slice(0, 3), prazoP(t), t.pLinhas(), t.el('pPeTexto').innerHTML, lemP(t), pedS(t).length],
      ['🧊 Parado e espaço — sem saída há 7 dias ou mais', ['🧊 Parados: 4 produtos', 'Peças paradas: 152', '💰 Custo parado: R$ 324'], ['7', 3], 4, '<span>o galpão todo</span><span>4 parados</span><span>859 posições livres</span>', { dias: 7, pinta: 'parado', quebra: null, ordem: null }, 2]);
    await t.toque({ paradoDias: '8' }); await t.toque({ paradoDias: '' }); await t.toque({ paradoDias: 'x' });
    assert.deepStrictEqual([t.doS('pDias'), prazoP(t), lemP(t).dias], [7, ['7', 3], 7], 'o que não é um dos prazos não muda nada');
    await t.toque({ paradoDias: '90' });
    assert.deepStrictEqual([t.doS('pDias'), prazoP(t), t.el('pTitulo').textContent, lemP(t).dias], [90, ['15', 3], TIT_P, 90]);
    await t.toque({ paradoDias: '15' });
    /* O QUE O MAPA PINTA: as posições livres no lugar das peças paradas (os números de cima não mudam); lembrado */
    await t.toque({ paradoPinta: 'livres' });
    assert.deepStrictEqual([calorP(t, 'A-01'), calorP(t, 'D-01')[2], calorP(t, 'J-13')[2], t.el('pLegendaTexto').textContent, /data-parado-pinta="livres" aria-pressed="true"/.test(t.el('pPintas').innerHTML), t.pNumeros()[0], lemP(t), t.doS('pPinta')],
      [['false', 'A-01: 100 un. paradas · 8 de 10 posições livres', '8'], '2', '', 'mais posições livres', true, '🧊 Parados: 3 produtos', { dias: 15, pinta: 'livres', quebra: null, ordem: null }, 'livres']);
    await t.toque({ paradoPinta: 'outra' });
    assert.deepStrictEqual([t.doS('pPinta'), calorP(t, 'A-01')[2], t.el('pLegendaTexto').textContent, lemP(t).pinta], ['parado', '100', 'mais peças paradas', 'parado'], 'o que não é uma das duas: as peças paradas');
    /* O FILTRO, pelo toque no mapa: uma rua (só o dali — o parado, o espaço), um prédio; de novo no mesmo, volta; um no lugar do outro; o ✕ */
    await t.toque({ paradoRua: 'D' });
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.pNumeros(), abasP(t), t.el('pTabela').innerHTML, t.el('pPlanilha').disabled, t.el('pOrdenar').hidden, t.el('pLimpar').hidden, t.doS('pFiltro'), /data-parado-rua="D" aria-pressed="true"/.test(t.el('pCalor').innerHTML), t.el('pPeTexto').innerHTML],
      [TIT_P + ' · só Rua D', ['🧊 Parados: 0 produtos', 'Peças paradas: 0', '💰 Custo parado: —', '🧩 Espalhados: 2', '⏳ Acabando: 1', '🟩 Posições livres: 134 de 139'], ['parados', 'espalhados', 'cobertura', 'livresPredio', 'livres'],
        '<div class="msg">Nenhum produto com estoque está sem saída há 15 dias ou mais aqui.</div>', true, true, false, { rua: 'D' }, true, '<span>Rua D</span><span>0 parados</span><span>134 posições livres</span>']);
    await t.toque({ paradoRua: 'D' });
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.doS('pFiltro'), t.pNumeros()[0], t.el('pLimpar').hidden], [TIT_P, null, '🧊 Parados: 3 produtos', true], 'de novo na mesma rua: volta o galpão todo');
    await t.toque({ paradoPredio: 'A-01' }, ['cl-p']);
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.pNumeros()[0], t.pNumeros()[5], abasP(t), t.pLinhas(), t.pPrimeira(), calorP(t, 'A-01')[0], t.doS('pFiltro'), t.marcados().length],
      [TIT_P + ' · só prédio A-01', '🧊 Parados: 1 produto', '🟩 Posições livres: 8 de 10', ['parados', 'espalhados', 'cobertura', 'livres'], 1, 'Nome GD-9', 'true', { predio: 'A-01' }, todos.length], '(o prédio do 🧊 não mexe no que está marcado no 📦)');
    await t.toque({ paradoRua: 'A' });
    assert.deepStrictEqual([t.doS('pFiltro'), t.el('pTitulo').textContent], [{ rua: 'A' }, TIT_P + ' · só Rua A'], 'a rua no lugar do prédio');
    await t.toque({ paradoPredio: 'A-01' }); await t.toque({ paradoPredio: 'A-01' });
    assert.deepStrictEqual([t.doS('pFiltro'), t.el('pLimpar').hidden], [null, true], 'de novo no mesmo prédio: volta');
    await t.toque({ paradoPredio: 'B-03' }); await t.toque({ acao: 'p-limpar' });
    assert.deepStrictEqual([t.doS('pFiltro'), t.el('pTitulo').textContent, t.el('pLimpar').hidden, pedS(t).length, Object.keys(lemP(t))], [null, TIT_P, true, 2, ['dias', 'pinta', 'quebra', 'ordem']], 'o ✕ tira o filtro — sem pedir nada ao servidor; o filtro não fica lembrado (é de cada olhada)');
    /* AS QUEBRAS e A ORDEM: a cobertura (o que acaba antes primeiro — o que acaba em 7 dias, marcado); o título da coluna ordena (o número pelo
       maior; de novo, inverte); a lista da tela estreita; lembradas — e não mexem nas dos outros relatórios */
    await t.toque({ quebra: 'cobertura' });
    assert.deepStrictEqual([t.pAba(), t.pLinhas(), t.pPrimeira(), lemP(t), (t.el('pTabela').innerHTML.match(/<tr data-acabando="1">/g) || []).length, /<option value="">o que acaba antes primeiro<\/option>/.test(t.el('pOrdenar').innerHTML)],
      ['cobertura', 4, 'Nome AC-3', { dias: 15, pinta: 'parado', quebra: 'cobertura', ordem: null }, 1, true]);
    await t.toque({ ordem: 'aoTodo' });
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem'), lemP(t).ordem, /<th class="num" aria-sort="descending"><button type="button" data-ordem="aoTodo">/.test(t.el('pTabela').innerHTML)], ['Nome KJ-1', { coluna: 'aoTodo', sentido: 'desc' }, { coluna: 'aoTodo', sentido: 'desc' }, true]);
    await t.toque({ ordem: 'aoTodo' });
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem')], ['Nome LX-2', { coluna: 'aoTodo', sentido: 'asc' }]);
    await t.toque({ ordem: 'nome' });
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem')], ['Nome AC-3', { coluna: 'nome', sentido: 'asc' }], 'o texto começa pelo A');
    await t.toque({ ordem: 'nada' });
    assert.deepStrictEqual(t.doS('pOrdem'), { coluna: 'nome', sentido: 'asc' }, 'a coluna que a tabela não tem não muda a ordem');
    await t.mudarOrdemP('cobre:desc');
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem'), (t.el('pOrdenar').innerHTML.match(/<option value="cobre:desc" selected>Dá pra — maior primeiro<\/option>/g) || []).length, (t.el('pOrdenar').innerHTML.match(/ selected>/g) || []).length], ['Nome LX-2', { coluna: 'cobre', sentido: 'desc' }, 1, 1]);
    await t.mudarOrdemP('saiu:asc');
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem')], ['Nome LX-2', { coluna: 'saiu', sentido: 'asc' }]);
    await t.mudarOrdemP('saiu:outra');
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem')], ['Nome AC-3', { coluna: 'saiu', sentido: 'desc' }], 'o sentido que não é "asc" é do maior pro menor');
    await t.mudarOrdemP('');
    assert.deepStrictEqual([t.pPrimeira(), t.doS('pOrdem'), lemP(t)], ['Nome AC-3', null, { dias: 15, pinta: 'parado', quebra: 'cobertura', ordem: null }]);
    /* com uma rua filtrada "livre por rua" não existe: a tabela cai na 1ª quebra (sem a ordem da outra) — e volta quando o filtro sai */
    await t.toque({ quebra: 'livresRua' }); await t.toque({ ordem: 'rua' }); await t.toque({ ordem: 'rua' });
    assert.deepStrictEqual([t.pAba(), t.pLinhas(), t.pPrimeira(), t.doS('pOrdem')], ['livresRua', ruas.length, 'Rua N', { coluna: 'rua', sentido: 'desc' }]);
    await t.toque({ paradoRua: 'A' });
    assert.deepStrictEqual([t.pAba(), t.pPrimeira(), /aria-sort/.test(t.el('pTabela').innerHTML), t.doS('pQuebra'), /<option value="">o parado há mais tempo primeiro<\/option>/.test(t.el('pOrdenar').innerHTML), / selected>/.test(t.el('pOrdenar').innerHTML)], ['parados', 'Nome GD-9', false, 'livresRua', true, false]);
    /* …e ordenar ali é ordenar a quebra que está NA TELA (ela passa a ser a escolhida) */
    await t.toque({ ordem: 'unidades' });
    assert.deepStrictEqual([t.doS('pQuebra'), t.doS('pOrdem'), t.pAba()], ['parados', { coluna: 'unidades', sentido: 'desc' }, 'parados']);
    await t.toque({ quebra: 'livresRua' }); await t.toque({ paradoRua: 'A' });
    assert.deepStrictEqual([t.pAba(), t.doS('pOrdem'), t.pPrimeira(), /aria-sort/.test(t.el('pTabela').innerHTML)], ['livresRua', null, 'Rua A', false], 'trocar a quebra não carrega a ordem da de antes');
    await t.toque({ paradoRua: 'A' }); await t.mudarOrdemP('livres:asc');
    assert.deepStrictEqual([t.doS('pQuebra'), t.doS('pOrdem')], ['parados', { coluna: 'livres', sentido: 'asc' }], '(a lista da tela estreita também vale pra quebra que está na tela)');
    await t.toque({ acao: 'p-limpar' });
    assert.deepStrictEqual([t.doS('sOrdem'), t.doS('sQuebra'), t.doS('cOrdem'), t.doS('cQuebra'), t.doS('ordem'), t.abaAcesa()], [null, null, null, null, null, 'ruas'], 'as quebras e a ordem dos outros relatórios não mudaram');
    /* A PLANILHA: o que está aberto, com todas as linhas, o BOM e o nome (com o prazo, o filtro e o dia) */
    await t.toque({ quebra: 'parados' }); await t.toque({ acao: 'p-planilha' });
    assert.deepStrictEqual([t.baixadas.length, t.baixadas[0].nome, t.blobs[0].tipo, t.blobs[0].texto],
      [1, 'parado-15-dias-2026-12-20.csv', 'text/csv;charset=utf-8', '﻿SKU;Produto;Empresa;Unidades;Posições;Custo parado (R$);Dias sem sair;Nunca saiu (no registro);Última saída;Contado em;Onde\r\nGO-1;Nome GO-1;GOOD;40;1;280;15;sim;;06/12/26 09:00;C-01-01-01 (40)\r\n' +
        'FP-7;Nome FP-7;Girassol;4;1;20;15;sim;;06/12/26 09:00;ZZ-99-01-01 (4)\r\nGD-9;Nome GD-9;Girassol;100;1;;15;sim;;06/12/26 09:00;A-01-02-01 (100)\r\n']);
    await t.toque({ paradoRua: 'D' }); await t.toque({ quebra: 'livres' });
    assert.deepStrictEqual([t.pLinhas(), t.el('pQuantas').textContent, t.pPrimeira()], [134, '', 'D-01-04-01']);
    await t.toque({ acao: 'p-planilha' });
    assert.deepStrictEqual([t.baixadas[1].nome, t.blobs[1].texto.split('\r\n').length, t.blobs[1].texto.split('\r\n').slice(0, 2)], ['posicoes-livres-rua-d-2026-12-20.csv', 136, ['﻿Posição;Prédio;Rua;Nível;Tipo', 'D-01-04-01;D-01;D;4;porta-palete']]);
    /* a tabela comprida mostra as primeiras 200 e diz — a planilha leva todas, na ordem da tela */
    await t.toque({ acao: 'p-limpar' }); await t.toque({ ordem: 'endereco' }); await t.toque({ ordem: 'endereco' });
    assert.deepStrictEqual([t.pLinhas(), t.el('pQuantas').textContent, t.pPrimeira()], [200, 'mostrando 200 de 859 — a ⬇️ Planilha traz todas', 'N-06-06-01']);
    await t.toque({ acao: 'p-planilha' });
    assert.deepStrictEqual([t.baixadas[2].nome, t.blobs[2].texto.split('\r\n').length, t.blobs[2].texto.split('\r\n')[1]], ['posicoes-livres-2026-12-20.csv', 861, 'N-06-06-01;N-06;N;6;estante']);
    /* a quebra sem linha: a planilha não baixa nada */
    await t.toque({ quebra: 'parados' }); await t.toque({ paradoRua: 'D' }); await t.toque({ acao: 'p-planilha' });
    assert.strictEqual(t.baixadas.length, 3);
    await t.toque({ acao: 'p-limpar' });
    /* O PÉ da tela estreita leva pro resultado (sem o scrollIntoView do navegador, não quebra) */
    await t.toque({ acao: 'p-ver' });
    { const idas = []; t.el('pResultado').scrollIntoView = function (o) { idas.push([this.id, JSON.parse(JSON.stringify(o))]); };
      await t.toque({ paradoRua: 'D' }); await t.toque({ acao: 'p-ver' });
      assert.deepStrictEqual([idas, t.doS('pFiltro')], [[['pResultado', { block: 'start', behavior: 'smooth' }]], { rua: 'D' }], 'o pé leva pro resultado, sem mexer no filtro'); }
    /* O 🔄: lê de novo as saídas (as duas) E o estoque contado e a planta — o relatório é conta em cima dos três; o filtro e o prazo ficam */
    t.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS_P.concat([prodP('NV-1', 4, [['D-07-01-01', 30]])]) });
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([pedS(t), pedPlanta(t), pedTudo(t), t.doS('pFiltro'), t.pNumeros()[0], t.pNumeros()[1], t.pNumeros()[5], prazoP(t)], [['', '?dias=30', '', '?dias=30'], 2, 2, { rua: 'D' }, '🧊 Parados: 1 produto', 'Peças paradas: 30', '🟩 Posições livres: 133 de 139', ['15', 3]]);
    /* os toques do 🧊 não são do 📦 nem do 🔥: o período do 🔥 (data-dias) não é com ele */
    await t.toque({ dias: '7' });
    assert.deepStrictEqual([t.doS('sDias'), pedS(t).length, t.doS('pDias')], [30, 4, 15]);
  }
  { /* AS ABAS: abrir o 🧊 pelo toque lê as saídas dele (o 🔥 não foi lido); ir e voltar não pede de novo; o último aberto fica lembrado */
    const t = abrirP({ busca: '' }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.el('relParado').hidden, t.el('pNumeros').innerHTML], ['estoque', [], true, '']);
    await t.toque({ rel: 'parado' });
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.el('relParado').hidden, t.el('relEstoque').hidden, t.pNumeros()[0], t.outros.galpao_relatorio_aberto, pedPlanta(t)], ['parado', ['', '?dias=30'], false, true, '🧊 Parados: 3 produtos', 'parado', 1]);
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.relAberto(), pedS(t), t.el('relParado').hidden, t.el('relSaidas').hidden], ['saidas', ['', '?dias=30', '?dias=30'], true, false]);
    await t.toque({ rel: 'parado' }); await t.toque({ rel: 'caminho' }); await t.toque({ rel: 'parado' });
    assert.deepStrictEqual([t.relAberto(), pedS(t).length, t.pNumeros()[0], t.el('relCaminho').hidden], ['parado', 3, '🧊 Parados: 3 produtos', true], 'voltar pra ele não pede de novo');
    /* o que o aparelho LEMBRA: o relatório aberto, o prazo, o que o mapa pinta, a quebra e a ordem */
    const t2 = abrirP({ busca: '', outros: { galpao_relatorio_aberto: 'parado', galpao_relatorio_parado: JSON.stringify({ dias: 7, pinta: 'livres', quebra: 'cobertura', ordem: { coluna: 'saiu', sentido: 'asc' } }) } }); await folga();
    assert.deepStrictEqual([t2.relAberto(), prazoP(t2), t2.doS('pPinta'), t2.pAba(), t2.pPrimeira(), t2.doS('pOrdem'), calorP(t2, 'A-01')[2], t2.el('pLegendaTexto').textContent],
      ['parado', ['7', 3], 'livres', 'cobertura', 'Nome LX-2', { coluna: 'saiu', sentido: 'asc' }, '8', 'mais posições livres']);
    const t3 = abrirP({ outros: { galpao_relatorio_parado: JSON.stringify({ dias: 15, ordem: { coluna: 'valor' } }) } }); await folga();
    assert.deepStrictEqual([t3.doS('pDias'), t3.doS('pPinta'), t3.doS('pQuebra'), t3.doS('pOrdem')], [15, 'parado', null, { coluna: 'valor', sentido: 'desc' }]);
    /* o lembrado que não dá pra ler (ou de outra versão) não quebra: vale o de sempre */
    for (const lixo of ['{"dias":8,"pinta":"x","quebra":"nada","ordem":{"coluna":5}}', '{"dias":"7","quebra":7,"ordem":"valor"}', 'lixo', '"texto"', '7', 'null']) {
      const t4 = abrirP({ outros: { galpao_relatorio_parado: lixo } }); await folga();
      assert.deepStrictEqual([t4.doS('pDias'), t4.doS('pPinta'), t4.doS('pQuebra'), t4.doS('pOrdem'), t4.pNumeros()[0], t4.pAba()], [30, 'parado', null, null, '🧊 Parados: 3 produtos', 'parados'], lixo);
    }
    /* a quebra lembrada que o relatório de agora não tem (o parado, com o registro ainda curto): a 1ª que ele tem */
    const t5 = abrirP({ agora: Date.parse('2026-12-09T15:00:00.000Z'), outros: { galpao_relatorio_parado: JSON.stringify({ dias: 30, pinta: 'parado', quebra: 'parados', ordem: { coluna: 'valor', sentido: 'desc' } }) } }); await folga();
    assert.deepStrictEqual([t5.pAba(), t5.doS('pQuebra'), /aria-sort/.test(t5.el('pTabela').innerHTML), t5.pPrimeira()], ['espalhados', 'parados', false, 'Nome AC-3']);
    /* sem o armazenamento do navegador, segue (a escolha vale enquanto a tela está aberta) */
    const t6 = abrirP({ semArmazenamento: true }); await folga();
    await t6.toque({ paradoDias: '7' }); await t6.toque({ paradoPinta: 'livres' }); await t6.toque({ quebra: 'espalhados' }); await t6.toque({ ordem: 'aoTodo' });
    assert.deepStrictEqual([t6.relAberto(), prazoP(t6), t6.doS('pPinta'), t6.pAba(), t6.pPrimeira(), t6.pNumeros()[0]], ['parado', ['7', 3], 'livres', 'espalhados', 'Nome KJ-1', '🧊 Parados: 4 produtos']);
  }
  { /* O REGISTRO CURTO (hoje é 09/12: 4 dias): NÃO SE SABE o que está parado — "—" e o porquê, nenhum prazo aceso, sem a aba; o resto continua */
    const t = abrirP({ agora: Date.parse('2026-12-09T15:00:00.000Z') }); await folga();
    assert.deepStrictEqual([t.el('pTitulo').textContent, t.pNumeros(), prazoP(t), abasP(t), t.pAba(), t.pLinhas(), t.el('pPeTexto').innerHTML, /<div class="rl-n nao-sei"><small>🧊 Parados<\/small><b>—<\/b><i>o registro das saídas só tem 4 dias<\/i>/.test(t.el('pNumeros').innerHTML)],
      ['🧊 Parado e espaço', ['🧊 Parados: —', '🧩 Espalhados: 2', '⏳ Acabando: 1', '🟩 Posições livres: 859 de 869'], [undefined, 5], ['espalhados', 'cobertura', 'livresRua', 'livresPredio', 'livres'], 'espalhados', 2, '<span>o galpão todo</span><span>parados: —</span><span>859 posições livres</span>', true]);
    assert.deepStrictEqual([calorP(t, 'A-01'), t.el('pLegenda').hidden, t.el('pLegendaTexto').textContent, /data-parado-pinta="parado" aria-pressed="false" disabled/.test(t.el('pPintas').innerHTML), t.doS('pPinta')],
      [['false', 'A-01: 8 de 10 posições livres', '8'], false, 'mais posições livres', true, 'parado'], 'o mapa não diz "nada parado" do que não se sabe: pinta o livre (a escolha guardada fica)');
    await t.toque({ paradoRua: 'D' });
    assert.strictEqual(t.el('pTitulo').textContent, '🧊 Parado e espaço · só Rua D');
    await t.toque({ quebra: 'parados' });
    assert.deepStrictEqual([t.pAba(), t.doS('pQuebra')], ['espalhados', 'parados'], '(a aba que o relatório não tem não abre)');
    /* o histórico lido só em parte: o registro vale de onde a leitura alcança — e o que faltou é dito */
    const t2 = abrirP({ saidas: (u) => saidasP(u, { completo: false, lido_desde: '2026-12-12T15:00:00.000Z', ignoradas: 2 }) }); await folga();
    assert.deepStrictEqual([t2.el('pTitulo').textContent, prazoP(t2), t2.pNumeros()[0], t2.pNumeros()[4], abasP(t2)], ['🧊 Parado e espaço — sem saída há 7 dias ou mais', ['7', 4], '🧊 Parados: 4 produtos', '⏳ Acabando: —', ['parados', 'espalhados', 'livresRua', 'livresPredio', 'livres']],
      'a janela lida em parte: a cobertura não se sabe (Codex #1291)');
    assert.ok(t2.el('pNotas').innerHTML.includes('começa em 12/12 (8 dias até hoje)') && t2.el('pNotas').innerHTML.includes('<b>⚠️ O histórico das saídas não foi lido inteiro</b>') && t2.el('pNotas').innerHTML.includes('<b>⚠️ 2 saídas ilegíveis</b>'), t2.el('pNotas').innerHTML);
    /* (14/12, revisão do Codex — R20) "as duas", e só o histórico LONGO da GOOD falha (a resposta sem as linhas dela, com `vizinha.erro`):
       o GO-1 da GOOD era "parado há 15 dias, nunca saiu" sem prova nenhuma. Agora fica fora do parado e da planilha, e os números do
       parado ficam "—" com o porquê; a janela dela veio: a cobertura e o "Acabando" continuam */
    const t3 = abrirP({ saidas: (u) => /dias=/.test(u) ? saidasP(u) : saidasP(u, { saidas: SAIDAS_P.filter((l) => l.empresa !== 'good'), vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' } }) }); await folga();
    assert.deepStrictEqual([t3.pNumeros(), t3.pAba(), t3.pPrimeira()], [['🧊 Parados: —', '🧩 Espalhados: 2', '⏳ Acabando: 1', '🟩 Posições livres: 859 de 869'], 'parados', 'Nome FP-7'],
      'o produto da GOOD sem o histórico dela não pode virar parado (e as somas do parado ficam "—")');
    assert.ok(/faltou o histórico das saídas da GOOD \(2 produtos dela sem prova\)/.test(t3.el('pNumeros').innerHTML) && t3.el('pNotas').innerHTML.includes('<b>⚠️ Faltaram as saídas da GOOD</b> — os produtos dela ficam fora do 🧊 parado —'), t3.el('pNotas').innerHTML);
    await t3.toque({ acao: 'p-planilha' });
    assert.ok(t3.blobs.length === 1 && !/GO-1|GOOD/.test(t3.blobs[0].texto) && /\r\nFP-7;/.test(t3.blobs[0].texto), 'a planilha do parado não leva o produto sem prova: ' + (t3.blobs[0] && t3.blobs[0].texto));
  }
  { /* NÃO CARREGOU: nenhum número (não se sabe), o motivo e o Tentar de novo — no quadro dele (o aviso do alto é do estoque) */
    const t = abrirP({ saidas: () => ({ _st: 500, ok: false, erro: 'não consegui ler o histórico do galpão' }) }); await folga();
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pAviso').filhos.map((b) => [b.tag, b.dataset.acao, b.textContent]), t.el('pNumeros').innerHTML, t.el('pCalor').innerHTML, t.el('pTabela').innerHTML, t.el('pLimiares').innerHTML, t.el('pPintas').innerHTML, t.el('pModo').innerHTML, t.el('pQuebras').innerHTML,
      t.el('pNotas').innerHTML, t.el('pComo').textContent, t.el('pPlanilha').disabled, t.el('pPe').hidden, t.el('pLegenda').hidden, t.el('pOrdenar').hidden, t.el('pAtualizar').disabled, t.el('pLido').textContent, t.el('pTitulo').textContent, t.el('aviso').textContent],
    ['⚠️ Não carregou: não consegui ler o histórico do galpão', [['button', 'p-atualizar', 'Tentar de novo']], '', '', '', '', '', '', '', '', '', true, true, true, true, false, '', '🧊 Parado e espaço', '']);
    t.respostas.saidas = (u) => saidasP(u);
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pAviso').filhos.length, t.pNumeros()[0], pedPlanta(t)], ['', 0, '🧊 Parados: 3 produtos', 2], 'tentou de novo: carregou (e leu o estoque e a planta de novo)');
    /* depois de ter carregado, a leitura que falha TIRA os números (podem ter mudado) — basta UMA das duas respostas faltar */
    t.respostas.saidas = (u) => (/dias=/.test(u) ? new Error('rede') : saidasP(u));
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pNumeros').innerHTML, t.el('pTabela').innerHTML, t.el('pCalor').innerHTML, t.doS('pTudo'), t.doS('pJanela'), t.el('pLido').textContent], ['⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', '', '', '', null, null, '']);
    t.respostas.saidas = (u) => (/dias=/.test(u) ? saidasP(u) : { _st: 502, ok: false });
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pNumeros').innerHTML], ['⚠️ Não carregou: HTTP 502', '']);
    /* a resposta "ok" SEM a lista das saídas não é "não saiu nada" (tudo viraria parado) — em qualquer das duas */
    for (const resp of [{ ok: true }, { ok: true, saidas: null }, { ok: true, saidas: { 0: SAIDAS_P[0] } }]) {
      for (const qual of [true, false]) {
        t.respostas.saidas = (u) => (/dias=/.test(u) === qual ? resp : saidasP(u));
        await t.toque({ acao: 'p-atualizar' });
        assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pNumeros').innerHTML, t.el('pTabela').innerHTML], ['⚠️ Não carregou: o servidor respondeu sem as saídas', '', ''], JSON.stringify(resp) + qual);
      }
    }
    /* não saiu nada (a rota leu): É zero saída — tudo o que tem estoque está parado desde o começo do registro; a cobertura diz que nada saiu */
    t.respostas.saidas = (u) => saidasP(u, { saidas: [] });
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t.el('pAviso').textContent, t.pNumeros()[0], t.pLinhas()], ['', '🧊 Parados: 7 produtos', 7]);
    await t.toque({ quebra: 'cobertura' });
    assert.deepStrictEqual([t.el('pTabela').innerHTML, t.el('pPlanilha').disabled, t.el('pOrdenar').hidden], ['<div class="msg">Nada do que está aqui saiu pela separação de 05/12 pra cá.</div>', true, true]);
    /* a sessão que caiu: avisa e abre a tela de entrar */
    t.respostas.saidas = () => ({ _st: 401, ok: false, erro: 'precisa estar logado' });
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([/^⚠️ Não carregou: a sessão caiu/.test(t.el('pAviso').textContent), t.recarregou() >= 1], [true, true]);
  }
  { /* A RESPOSTA ATRASADA: o 🔄 no meio de uma leitura — a resposta (e a falha) da leitura de antes não entram; enquanto lê, diz que está lendo */
    const fila = [];
    const t = abrirP({ saidas: (u) => new Promise((ok) => { fila.push([u.slice(URL_S.length), ok]); }) }); await folga();
    assert.deepStrictEqual([fila.map((f) => f[0]), t.el('pTabela').innerHTML, t.el('pAtualizar').disabled, t.el('pNumeros').innerHTML, t.el('pAviso').textContent], [['', '?dias=30'], '<div class="msg">carregando o estoque e as saídas…</div>', true, '', '']);
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual(fila.map((f) => f[0]), ['', '?dias=30', '', '?dias=30']);
    fila[0][1](saidasP('', { saidas: [] })); fila[1][1](saidasP('?dias=30', { saidas: [] })); await folga();
    assert.deepStrictEqual([t.el('pNumeros').innerHTML, t.el('pTabela').innerHTML, t.el('pAtualizar').disabled, t.doS('pTudo')], ['', '<div class="msg">carregando o estoque e as saídas…</div>', true, null], 'a resposta da leitura de antes não entra');
    fila[2][1](saidasP('')); fila[3][1](saidasP('?dias=30')); await folga();
    assert.deepStrictEqual([t.pNumeros()[0], t.el('pAtualizar').disabled, t.el('pAviso').textContent], ['🧊 Parados: 3 produtos', false, '']);
    await t.toque({ acao: 'p-atualizar' }); await t.toque({ acao: 'p-atualizar' });
    fila[4][1](new Error('rede')); fila[5][1](saidasP('?dias=30')); await folga();
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pAtualizar').disabled, t.pNumeros()[0]], ['', true, '🧊 Parados: 3 produtos'], 'a FALHA da leitura de antes também não entra (os números de antes ficam até a nova chegar)');
    fila[6][1](saidasP('')); fila[7][1](saidasP('?dias=30')); await folga();
    assert.deepStrictEqual([t.el('pAviso').textContent, t.el('pAtualizar').disabled, t.pNumeros()[0]], ['', false, '🧊 Parados: 3 produtos']);
  }
  { /* SEM A PLANTA ou SEM O ESTOQUE CONTADO o relatório não se monta: o quadro diz qual falta (o porquê está no aviso do alto); o 🔄 dele pede de novo */
    const t = abrirP({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }) }); await folga();
    assert.deepStrictEqual([t.relAberto(), pedS(t), pedPlanta(t), t.el('pNumeros').innerHTML, t.el('pCalor').innerHTML, t.el('pLimiares').innerHTML, t.el('pTabela').innerHTML, t.el('aviso').textContent, t.el('pAviso').textContent],
      ['parado', ['', '?dias=30'], 1, '', '', '', '<div class="msg">Sem a planta do galpão não dá pra montar o relatório — o aviso no alto da tela diz por que não veio.</div>', '⚠️ Não carregou a planta do galpão: planta', '']);
    t.respostas.planta = () => ({ ok: true, ruas });
    await t.toque({ acao: 'atualizar' });
    assert.deepStrictEqual([t.pNumeros()[0], pedS(t).length, calorP(t, 'A-01')[2]], ['🧊 Parados: 3 produtos', 4, '100'], 'a planta e o estoque chegaram (pelo 🔄 do alto): o relatório se monta — com as saídas lidas de novo (25/12, Codex A028: as de antes são mais velhas que o estoque)');
    const t2 = abrirP({ tudo: () => ({ _st: 500, ok: false, erro: 'não consegui ler a contagem' }) }); await folga();
    assert.deepStrictEqual([t2.el('pNumeros').innerHTML, t2.el('pTabela').innerHTML, t2.el('aviso').textContent, t2.el('pAviso').textContent],
      ['', '<div class="msg">Sem o estoque contado não dá pra montar o relatório — o aviso no alto da tela diz por que não veio.</div>', '⚠️ Não carregou o estoque contado: não consegui ler a contagem', '']);
    t2.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS_P });
    await t2.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t2.pNumeros()[0], pedS(t2).length, pedTudo(t2), t2.el('aviso').textContent], ['🧊 Parados: 3 produtos', 4, 2, ''], 'o 🔄 DELE também recupera: pede o estoque e a planta de novo');
    /* o estoque que não veio quando a tela abriu (no 📦): abrir o 🧊 pela aba pede ele de novo, junto com as saídas */
    const t5 = abrirP({ busca: '', tudo: () => ({ _st: 500, ok: false, erro: 'fora' }) }); await folga();
    t5.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS_P });
    await t5.toque({ rel: 'parado' });
    assert.deepStrictEqual([pedTudo(t5), pedS(t5), t5.pNumeros()[0], t5.el('aviso').textContent], [2, ['', '?dias=30'], '🧊 Parados: 3 produtos', '']);
    /* (Codex #1291) o estoque contado da outra empresa que não veio: o livre não se sabe (a posição dela pareceria vazia) — sem a aba, o
       número "—", a tecla apagada e o mapa no parado; voltando o estoque dela, volta tudo */
    const t6 = abrirP({ tudo: () => ({ ok: true, produtos: PRODUTOS_P, vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' } }) }); await folga();
    await t6.toque({ paradoPinta: 'livres' });
    assert.deepStrictEqual([t6.pNumeros()[5], abasP(t6), /data-parado-pinta="livres" aria-pressed="false" disabled/.test(t6.el('pPintas').innerHTML), t6.el('pLegendaTexto').textContent, calorP(t6, 'A-01'), /Faltou o estoque contado da GOOD/.test(t6.el('pNotas').innerHTML)],
      ['🟩 Posições livres: —', ['parados', 'espalhados', 'cobertura'], true, 'mais peças paradas', ['false', 'A-01: 100 un. paradas', '100'], true]);
    t6.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS_P, vizinha: { id: 'good', nome: 'GOOD' } });
    await t6.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t6.pNumeros()[5], calorP(t6, 'A-01')[2], t6.el('pLegendaTexto').textContent], ['🟩 Posições livres: 859 de 869', '8', 'mais posições livres'], 'o estoque dela voltou: o livre volta (e a escolha de pintar o livre, guardada, vale)');
    /* a planta sem prédio nenhum: dito (não é "tudo livre") */
    const t3 = abrirP({ planta: () => ({ ok: true, ruas: [] }) }); await folga();
    assert.deepStrictEqual([t3.el('pNumeros').innerHTML, t3.el('pTabela').innerHTML], ['', '<div class="msg">A planta do galpão não tem prédio nenhum — eles são cadastrados em 🏷️ Endereços.</div>']);
    /* a planta que mudou no meio: o prédio filtrado que saiu dela deixa de estar filtrado */
    const t4 = abrirP(); await folga();
    await t4.toque({ paradoPredio: 'N-06' });
    assert.deepStrictEqual(t4.doS('pFiltro'), { predio: 'N-06' });
    t4.respostas.planta = () => ({ ok: true, ruas: ruas.filter((r) => r.rua !== 'N') });
    await t4.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t4.doS('pFiltro'), t4.el('pTitulo').textContent, t4.el('pLimpar').hidden], [null, TIT_P, true]);
  }
  { /* 🗺️ NA PLANTA (o aparelho não lembra nada do mapa): o desenho do galpão vem pra dentro do 🧊, um botão por prédio e por rua com o mesmo toque
       das fileiras; "planta | ruas"; o desenho indo pro 🔥 e voltando; não carregou → o desenho sai junto */
    const t = abrirP({ mapa: null }); await folga();
    assert.deepStrictEqual([t.plCasa(), t.el('plantaCaixa').hidden, t.el('pCalor').innerHTML, t.plModo('pModo'), nPl(t, /data-parado-predio="/g), nPl(t, /data-parado-rua="/g), nPl(t, /class="pl q5" data-parado-predio="A-01" aria-pressed="false"/g), nPl(t, /class="pl q4" data-parado-predio="C-01"/g), nPl(t, /class="pl q0" data-parado-predio="D-01"/g)],
      ['pPlanta', false, '', 'planta', todos.length, ruas.length, 1, 1, 1]);
    await t.toque({ paradoPredio: 'A-01' }, ['pl']);
    assert.deepStrictEqual([t.doS('pFiltro'), nPl(t, /data-parado-predio="A-01" aria-pressed="true"/g), t.marcados().length, t.el('pTitulo').textContent], [{ predio: 'A-01' }, 1, todos.length, TIT_P + ' · só prédio A-01']);
    await t.toque({ paradoRua: 'D' }, ['pl-rua']);
    assert.deepStrictEqual([t.doS('pFiltro'), nPl(t, /data-parado-rua="D" aria-pressed="true"/g), nPl(t, /data-parado-predio="A-01" aria-pressed="true"/g)], [{ rua: 'D' }, 1, 0]);
    await t.toque({ paradoPinta: 'livres' });
    assert.deepStrictEqual([nPl(t, /class="pl q5" data-parado-predio="A-02"/g), nPl(t, /class="pl q5" data-parado-predio="A-01"/g), t.plCasa()], [1, 1, 'pPlanta']);
    await t.toque({ mapa: 'ruas' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, calorP(t, 'A-01')[2], t.plModo('pModo'), t.outros.galpao_relatorio_mapa], [true, '8', 'ruas', 'ruas'], 'as fileiras: o desenho escondido');
    await t.toque({ mapa: 'planta' });
    assert.deepStrictEqual([t.plCasa(), t.el('pCalor').innerHTML, t.plModo('pModo')], ['pPlanta', '', 'planta']);
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /data-parado-predio="/g)], ['sPlanta', 0], 'o desenho é um só: foi pro 🔥');
    await t.toque({ rel: 'parado' });
    assert.deepStrictEqual([t.plCasa(), nPl(t, /data-parado-predio="/g), nPl(t, /data-parado-rua="D" aria-pressed="true"/g)], ['pPlanta', todos.length, 1], '…e voltou, com o filtro que estava');
    t.respostas.saidas = () => new Error('rede');
    await t.toque({ acao: 'p-atualizar' });
    assert.deepStrictEqual([t.el('plantaCaixa').hidden, t.el('pModo').innerHTML, t.el('pLegenda').hidden], [true, '', true], 'não carregou: o desenho sai junto com os números');
  }
  /* ═══ C7 — a empresa dos relatórios (13/12) ═══ */
  { const emp = (t) => (/data-rel-empresa="([^"]+)" aria-pressed="true"/.exec(t.el('empresas').innerHTML) || [])[1];
    const t = abrir(); await folga();
    assert.deepStrictEqual([[...t.el('empresas').innerHTML.matchAll(/data-rel-empresa="([^"]+)"[^>]*>([^<]*)</g)].map((m) => m[1] + '=' + m[2]), emp(t), t.numeros()[3], t.el('titulo').textContent],
      [['-=as duas', 'girassol=Girassol', 'good=GOOD'], '-', 'Unidades: 61', '📦 Estoque de: o galpão todo'], 'abre nas duas (como sempre foi)');
    /* 📦 só a GOOD: o estoque dela (o G, 40 un. no B-01); o número das posições sem o "livre" (a posição sem o dela pode ter o da Girassol) */
    await t.toque({ relEmpresa: 'good' });
    assert.deepStrictEqual([emp(t), t.el('titulo').textContent, t.numeros().slice(0, 4), t.outros.galpao_relatorio_empresa, /% com estoque da GOOD</.test(t.el('numeros').innerHTML), /livre/.test(t.el('numeros').innerHTML)],
      ['good', '📦 Estoque de: o galpão todo · só GOOD', ['Prédios: ' + todos.length, 'Posições: 1 de 875', 'SKUs: 1', 'Unidades: 40'], 'good', true, false]);
    await t.toque({ quebra: 'predios' }); await t.toque({ verPredio: 'B-01' });
    assert.ok(/<b>Da GOOD<\/b>/.test(t.el('eDetalhe').innerHTML) && !/data-ver-predio="D-01"/.test(t.el('tabela').innerHTML), 'o prédio aberto é o dela (o D-01 só tem da Girassol: nem é botão)');
    await t.toque({ acao: 'planilha' });
    assert.ok(/^estoque-o-galpao-todo-por-predio-\d{4}-\d\d-\d\d-good\.csv$/.test(t.baixadas[0].nome), t.baixadas[0].nome);
    /* 🔥 só a GOOD: as saídas dela (o GD-9: 5 saídas, 500 un.); as listas e as saídas por dia (das duas juntas) saem — e a nota diz */
    await t.toque({ rel: 'saidas' });
    assert.deepStrictEqual([t.sNumeros(), t.el('sDias').innerHTML, t.el('sTitulo').textContent, /<b>Só a GOOD<\/b> — as listas e as saídas por dia são das duas empresas juntas/.test(t.el('sNotas').innerHTML), t.sLinhas()],
      [['Saídas: 5', 'Unidades: 500', 'Produtos: 1', 'Posições: 1'], '', '🔥 O que mais saiu — os últimos 30 dias (10/12 a 13/12) · só GOOD', true, 1]);
    /* 🚶 só a GOOD: as viagens do Beto */
    await t.toque({ rel: 'caminho' }); await t.toque({ pessoa: 'p:Ana' });
    assert.deepStrictEqual([t.cNumeros()[0], t.doS('cQuem'), t.el('cPessoas').innerHTML, /· só GOOD$/.test(t.el('cTitulo').textContent)], ['Viagens: 2', null, '', true], 'a Ana não separou nada da GOOD: deixa de estar escolhida (e com uma pessoa só, nem tem tecla de quem)');
    /* as duas de novo: tudo volta */
    await t.toque({ relEmpresa: '-' });
    assert.deepStrictEqual([emp(t), t.cNumeros()[0], t.outros.galpao_relatorio_empresa, /só GOOD/.test(t.el('cTitulo').textContent)], ['-', 'Viagens: 5', '', false]);
    await t.toque({ rel: 'estoque' });
    assert.deepStrictEqual([t.numeros()[3], t.el('titulo').textContent], ['Unidades: 61', '📦 Estoque de: o galpão todo']);
    /* trocar de empresa tira o filtro que podia não existir na outra (a rua do 🔥, o prédio aberto) */
    await t.toque({ rel: 'saidas' }); await t.toque({ filtroRua: 'D' });
    assert.deepStrictEqual(t.doS('sFiltro'), { rua: 'D' });
    await t.toque({ relEmpresa: 'girassol' });
    assert.deepStrictEqual([t.doS('sFiltro'), t.sNumeros()[0], emp(t)], [null, 'Saídas: 13', 'girassol']);
  }
  { /* (Codex #1297) 🚶 a viagem que MISTURA as duas empresas (o Caio, na mesma lista, bipou 2 da Girassol e 7 da GOOD): "só GOOD" mostra a
       viagem REFEITA pelo servidor com os bipes da GOOD — filtrar as juntadas daria nenhuma (a juntada leva a empresa do 1º bipe) */
    const MISTA = VIAGEM('Caio', 'L5', '2026-12-13T17:00:00.000Z', '2026-12-13T17:10:00.000Z', [['A-01', 2, 2], ['D-21', 1, 7]]);
    const SO_G = VIAGEM('Caio', 'L5', '2026-12-13T17:00:00.000Z', '2026-12-13T17:01:00.000Z', [['A-01', 2, 2]]);
    const SO_GD = VIAGEM('Caio', 'L5', '2026-12-13T17:10:00.000Z', '2026-12-13T17:10:00.000Z', [['D-21', 1, 7]], { empresa: 'good', empresa_nome: 'GOOD' });
    const t = abrir({ outros: { galpao_relatorio_empresa: 'good' }, caminho: (u) => Object.assign(caminhoDe(u), { viagens: [MISTA], por_empresa: { girassol: [SO_G], good: [SO_GD] } }) }); await folga();
    await t.toque({ rel: 'caminho' });
    assert.deepStrictEqual(t.cNumeros().slice(0, 3), ['Viagens: 1', 'Bipes: 1', 'Unidades: 7'], 'só a GOOD: a viagem dela é a refeita pelo servidor, não a juntada filtrada');
    await t.toque({ relEmpresa: 'girassol' });
    assert.deepStrictEqual(t.cNumeros().slice(0, 3), ['Viagens: 1', 'Bipes: 2', 'Unidades: 2'], 'só a Girassol: sem os 7 da GOOD');
    await t.toque({ relEmpresa: '-' });
    assert.deepStrictEqual(t.cNumeros().slice(0, 3), ['Viagens: 1', 'Bipes: 3', 'Unidades: 9'], 'as duas: a viagem inteira');
    /* sem as viagens de cada empresa na resposta: "só GOOD" não se sabe — nunca as juntadas filtradas */
    const t2 = abrir({ outros: { galpao_relatorio_empresa: 'good' }, caminho: (u) => Object.assign(caminhoDe(u), { por_empresa: undefined }) }); await folga();
    await t2.toque({ rel: 'caminho' });
    assert.deepStrictEqual([t2.cNumeros(), /As viagens da GOOD não carregaram/.test(t2.el('cTabela').innerHTML)], [[], true], 'sem as viagens refeitas, a tela filtrou as juntadas');
  }
  { /* 🧊 só a GOOD: o parado dela (o GO-1); o LIVRE continua o do galpão (é espaço — a posição com o estoque da Girassol não está livre) */
    const t = abrirP({ outros: { galpao_relatorio_empresa: 'good' } }); await folga();
    assert.deepStrictEqual([t.pNumeros()[0], t.pNumeros()[5], t.el('pTitulo').textContent, t.pPrimeira()], ['🧊 Parados: 1 produto', '🟩 Posições livres: 859 de 869', '🧊 Parado e espaço — sem saída há 15 dias ou mais · só GOOD', 'Nome GO-1'], 'a escolha lembrada vale ao abrir');
    await t.toque({ acao: 'p-planilha' });
    assert.ok(/^parado-15-dias-2026-12-20-good\.csv$/.test(t.baixadas[0].nome), t.baixadas[0].nome);
    /* a lembrada que não é deste galpão: as duas */
    const t2 = abrirP({ outros: { galpao_relatorio_empresa: 'amb' } }); await folga();
    assert.deepStrictEqual([t2.pNumeros()[0], /aria-pressed="true">as duas</.test(t2.el('empresas').innerHTML)], ['🧊 Parados: 3 produtos', true]);
    /* a escolhida que NÃO CARREGOU (o estoque contado da GOOD fora do ar): não vira "0 parados" — diz */
    const t3 = abrirP({ outros: { galpao_relatorio_empresa: 'good' }, tudo: () => ({ ok: true, produtos: PRODUTOS_P.filter((x) => !x.empresa), vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' } }) }); await folga();
    assert.deepStrictEqual([t3.el('pNumeros').innerHTML, t3.el('pTabela').innerHTML], ['', '<div class="msg">O estoque contado da GOOD não carregou — o aviso no alto da tela (ou o do relatório) diz por quê. Escolha &quot;as duas&quot; pra ver o resto.</div>']);
    await t3.toque({ rel: 'estoque' });
    assert.deepStrictEqual([t3.el('numeros').innerHTML, /O estoque contado da GOOD não carregou/.test(t3.el('tabela').innerHTML)], ['', true]);
    await t3.toque({ relEmpresa: 'girassol' });
    assert.deepStrictEqual([/Unidades: /.test(t3.numeros().join()), t3.el('aviso').textContent.startsWith('⚠️ O estoque contado da GOOD não carregou')], [true, true], 'a Girassol carregou: o relatório dela');
    /* o galpão de UMA empresa (sem vizinha): nenhuma tecla, e a lembrada não vale */
    const t4 = abrir({ outros: { galpao_relatorio_empresa: 'good' }, tudo: () => ({ ok: true, produtos: PRODUTOS.filter((x) => !x.empresa) }), saidas: (u) => Object.assign(saidasDe(u), { vizinha: undefined }), caminho: (u) => Object.assign(caminhoDe(u), { vizinha: undefined }) }); await folga();
    assert.deepStrictEqual([t4.el('empresas').innerHTML, t4.numeros()[3], t4.el('titulo').textContent], ['', 'Unidades: 21', '📦 Estoque de: o galpão todo']);
    /* o prédio com produtos das DUAS: aberto com a Girassol escolhida, só os dela; a leitura nova do estoque refaz o da escolhida */
    const t5 = abrir({ outros: { galpao_relatorio_empresa: 'girassol' }, tudo: () => ({ ok: true, produtos: PRODUTOS.concat([{ sku: 'GX', nome: 'Da GOOD no D-01', empresa: 'good', empresa_nome: 'GOOD', locais: [loc('D-01-03-01', 4)] }]), vizinha: { id: 'good', nome: 'GOOD' } }) }); await folga();
    await t5.toque({ quebra: 'predios' }); await t5.toque({ verPredio: 'D-01' });
    assert.deepStrictEqual([/<b>Disco 115<\/b>/.test(t5.el('eDetalhe').innerHTML), /Da GOOD no D-01/.test(t5.el('eDetalhe').innerHTML), t5.numeros()[3]], [true, false, 'Unidades: 21']);
    t5.respostas.tudo = () => ({ ok: true, produtos: PRODUTOS.concat([{ sku: 'NV', nome: 'Novo', locais: [loc('A-03-01-01', 9)] }]), vizinha: { id: 'good', nome: 'GOOD' } });
    await t5.toque({ acao: 'atualizar' });
    assert.strictEqual(t5.numeros()[3], 'Unidades: 30', 'a leitura nova vale pra escolhida (o índice dela é refeito)');
    /* a outra empresa que só as SAÍDAS disseram (o estoque contado veio sem dizer): as teclas aparecem */
    const t6 = abrir({ busca: '?r=saidas', tudo: () => ({ ok: true, produtos: PRODUTOS.filter((x) => !x.empresa) }) }); await folga();
    assert.deepStrictEqual([...t6.el('empresas').innerHTML.matchAll(/data-rel-empresa="([^"]+)"/g)].map((m) => m[1]), ['-', 'girassol', 'good']);
    /* a marcação e o estilo: na linha das abas, à direita (no celular, na de baixo); a escolhida acesa */
    const css = telaHtml.slice(telaHtml.indexOf('<style>'), telaHtml.indexOf('</style>'));
    assert.ok(css.includes('.rl-emp{display:flex;gap:3px;flex-wrap:wrap;margin-left:auto} .rl-emp:empty{display:none}') && css.includes('.rl-emp button[aria-pressed="true"]{background:var(--girassol);') && css.includes('.rl-topo{display:flex;align-items:center;'));
  }

  { /* (17/12, 6f2c1-2) 🏠 AS CASAS: a aba pede as casas; 📌 Fixar, 🔁 Trocar (o campo, o OK e o Enter), Soltar; o recusado é dito e não
       relê; um toque por vez */
    const CASAS = { ok: true, inventario_terminado: true, area_cm3: 100, uso_rua: {}, empresas: [{ id: 'girassol', nome: 'Girassol', giro: { em: '2026-12-17T06:00:00.000Z', dias_de_dado: 30, com_classe: true } }],
      casas: [{ empresa: 'girassol', sku: 'DISCO', nome: 'Disco', classe: 'A', visitas_dia: 2, codigo: 'A-02-01-02', zona: 'ouro', rua: 'A', andar: 1, ja_esta: true, caixa: 1, alvo: 4, alvo_caixas: 4, minimo: 2, maximo: 10, cobre_dias: 2, avisos: [] }], sem_casa: [] };
    let recusa = null;
    const t = abrir({ outros: { galpao_relatorio_aberto: 'casas' }, casas: () => CASAS, fixar: (c) => (recusa ? recusa : { ok: true, sku: c.sku, fixa: c.codigo ? { codigo: c.codigo.toUpperCase() } : null, antes: c.codigo ? null : { codigo: 'A-02-01-02' } }) });
    await folga();
    const lidas = () => t.pedidos.filter((x) => x[0] === marca.PREFIXO + '/localizacao-casas').length;
    assert.deepStrictEqual([t.relAberto(), t.el('relCasas').hidden, lidas(), /data-acao="k-fixar" data-emp="girassol" data-sku="DISCO" data-cod="A-02-01-02"/.test(t.el('kLista').innerHTML)], ['casas', false, 1, true], 'a aba abre e lê as casas');
    await t.toque({ acao: 'k-fixar', emp: 'girassol', sku: 'DISCO', cod: 'A-02-01-02' });
    assert.deepStrictEqual(t.corpos, [[marca.PREFIXO + '/localizacao-casa-fixar', 'application/json', { empresa: 'girassol', sku: 'DISCO', codigo: 'A-02-01-02' }]]);
    assert.deepStrictEqual(t.pedidos.filter((x) => x[1] === 'POST').map((x) => x.slice(2)), [['same-origin', 'no-store']], 'com a sessão');
    assert.deepStrictEqual([lidas(), t.el('kAviso').textContent, t.el('kAviso').className], [2, '📌 A casa do DISCO agora é A-02-01-02.', 'msg'], 'gravou: lê as casas de novo e diz');
    /* 🔁 Trocar: o campo abre embaixo do produto; vazio não grava; o OK grava o digitado e fecha o campo */
    await t.toque({ acao: 'k-trocar', emp: 'girassol', sku: 'DISCO' });
    assert.ok(t.el('kLista').innerHTML.includes('<div class="cs-troca"><input id="kCod"') && t.el('kAviso').textContent === '', 'o campo abre (e a mensagem de antes sai)');
    t.el('kCod').dataset = { emp: 'girassol', sku: 'DISCO' }; t.el('kCod').value = '  ';
    await t.toque({ acao: 'k-ok' });
    assert.deepStrictEqual([t.corpos.length, t.el('kAviso').textContent, t.el('kAviso').className], [1, 'Digite a posição da casa (ex.: A-02-01-01).', 'msg erro'], 'sem a posição: nada gravado, dito');
    t.el('kCod').value = 'b-04-01-01';
    await t.toque({ acao: 'k-ok' });
    assert.deepStrictEqual([t.corpos[1][2], t.el('kAviso').textContent, t.el('kLista').innerHTML.includes('id="kCod"'), lidas()], [{ empresa: 'girassol', sku: 'DISCO', codigo: 'b-04-01-01' }, '📌 A casa do DISCO agora é B-04-01-01.', false, 3]);
    /* o Enter no campo também grava; o Esc fecha */
    await t.toque({ acao: 'k-trocar', emp: 'girassol', sku: 'DISCO' });
    t.el('kCod').dataset = { emp: 'girassol', sku: 'DISCO' }; t.el('kCod').value = 'A-03-01-01';
    let parou = 0;
    t.tecla({ key: 'Enter', target: { id: 'kCod' }, preventDefault() { parou++; } }); await folga();
    assert.deepStrictEqual([t.corpos[2][2].codigo, parou], ['A-03-01-01', 1]);
    await t.toque({ acao: 'k-trocar', emp: 'girassol', sku: 'DISCO' });
    t.tecla({ key: 'Escape', target: { id: 'kCod' } }); await folga();
    assert.ok(!t.el('kLista').innerHTML.includes('id="kCod"'), 'o Esc fecha o campo');
    t.tecla({ key: 'Enter', target: { id: 'outro' }, preventDefault() { parou++; } }); await folga();
    assert.deepStrictEqual([t.corpos.length, parou], [3, 1], 'o Enter fora do campo não é com ele');
    /* o servidor recusa: dito com o porquê, o campo continua aberto (dá pra corrigir), as casas não são relidas */
    recusa = { _st: 409, ok: false, erro: 'A-02-01-02 já é a casa fixada do X' };
    await t.toque({ acao: 'k-trocar', emp: 'girassol', sku: 'DISCO' });
    t.el('kCod').dataset = { emp: 'girassol', sku: 'DISCO' }; t.el('kCod').value = 'A-02-01-02';
    const antes = lidas();
    await t.toque({ acao: 'k-ok' });
    assert.deepStrictEqual([t.el('kAviso').textContent, t.el('kAviso').className, t.el('kLista').innerHTML.includes('id="kCod"'), lidas()], ['Não gravou: A-02-01-02 já é a casa fixada do X', 'msg erro', true, antes]);
    recusa = null;
    /* Soltar: o código vazio */
    await t.toque({ acao: 'k-soltar', emp: 'girassol', sku: 'DISCO' });
    assert.deepStrictEqual([t.corpos[t.corpos.length - 1][2], t.el('kAviso').textContent], [{ empresa: 'girassol', sku: 'DISCO', codigo: '' }, 'A casa do DISCO foi solta: vale a sugestão.']);
    /* gravou, mas a lista não veio de novo: os dois ditos (nunca o "agora é" sozinho com a lista vazia) */
    { const t2 = abrir({ outros: { galpao_relatorio_aberto: 'casas' }, casas: () => CASAS }); await folga();
      t2.respostas.casas = () => ({ _st: 500, ok: false, erro: 'caiu' });
      await t2.toque({ acao: 'k-fixar', emp: 'girassol', sku: 'DISCO', cod: 'A-02-01-02' });
      assert.deepStrictEqual([t2.el('kAviso').textContent, t2.el('kAviso').className], ['📌 A casa do DISCO agora é A-02-01-02. Mas não deu pra ler as casas de novo: caiu — toque em 🔄.', 'msg erro']); }
    /* um toque por vez: o 2º, enquanto o 1º grava, não manda nada */
    const n = t.corpos.length;
    t.clicar(t.botao({ acao: 'k-fixar', emp: 'girassol', sku: 'DISCO', cod: 'A-02-01-02' })); t.clicar(t.botao({ acao: 'k-fixar', emp: 'girassol', sku: 'DISCO', cod: 'A-02-01-02' }));
    await folga();
    assert.strictEqual(t.corpos.length, n + 1, 'um 📌 só');
  }

  { /* (20/12, 10e3b) 📈 O RESULTADO: a aba pede o resultado guardado uma vez (e de novo no 🔄); a tabela e as notas da conta
       (lib/checkout/painel/relatorio-resultado-galpao — a mesma peça); a empresa escolhida refaz a conta sem pedir de novo; o que não
       carregou: sem tabela (não se sabe), com o motivo; a resposta sem o resultado também é erro */
    const RR = require('../lib/checkout/painel/relatorio-resultado-galpao');
    const dia = { visitas: { total: 10, ouro: 6, mao: 2, escada: 0, empilhadeira: 1, fora: 0, sem_zona: 1 }, descidas: 2, pedidos: 20, reposicoes: { total: 1, vermelha: 0, amarela: 1, sem_cor: 0 },
      guardadas: { total: 2, fora_da_sugestao: 0, motivos: {} }, recontagens: { total: 2, mudou: 1 }, viagens: { total: 2, trocas: 2, voltas: 0, ignoradas: 0 }, espaco: { posicoes: 9, com_conta: 9, mal_usadas: 1, espalhados: 1 } };
    const RESP = { ok: true, hoje: '2026-12-19', empresas: [{ id: 'girassol', nome: 'Girassol', dias: { '2026-12-18': dia, '2026-12-17': dia } },
      { id: 'good', nome: 'GOOD', dias: { '2026-12-18': Object.assign({}, dia, { descidas: 6 }) } }] };
    const t = abrir({ outros: { galpao_relatorio_aberto: 'resultado' }, resultado: () => RESP });
    await folga();
    const lidas = () => t.pedidos.filter((x) => x[0] === marca.PREFIXO + '/galpao-relatorios-resultado').length;
    assert.deepStrictEqual([t.relAberto(), t.el('relResultado').hidden, t.el('relEstoque').hidden, lidas(), t.el('rAviso').textContent, t.el('rAviso').className],
      ['resultado', false, true, 1, '', 'msg'], 'a aba lembrada abre e pede o resultado');
    assert.deepStrictEqual([t.el('rTabela').innerHTML, t.el('rNotas').innerHTML], [RR.tabelaHtml(RR.montar(RESP, null)), RR.notasHtml(RR.montar(RESP, null))], 'as duas empresas: a conta da peça');
    assert.ok(t.el('rTabela').innerHTML.includes('<td>🔴 Descidas da empilhadeira por dia<small>bom é cair</small></td><td><b>8,0</b></td><td>—</td>'), 'o 18 das duas (o 17 só a Girassol gravou): 2 + 6');
    /* a empresa escolhida: a conta de novo, sem pedir de novo */
    t.clicar(t.botao({ relEmpresa: 'girassol' })); await folga();
    assert.deepStrictEqual([lidas(), t.el('rTabela').innerHTML], [1, RR.tabelaHtml(RR.montar(RESP, 'girassol'))]);
    assert.ok(t.el('rTabela').innerHTML.includes('<td><b>2,0</b></td>'), 'só a Girassol: 2 por dia');
    t.clicar(t.botao({ relEmpresa: '-' })); await folga();
    assert.strictEqual(t.el('rTabela').innerHTML, RR.tabelaHtml(RR.montar(RESP, null)), 'de volta às duas');
    /* 🔄 lê de novo; o que não carregou: sem tabela, com o motivo */
    t.respostas.resultado = () => ({ _st: 500, ok: false, erro: 'o arquivo do resultado está estragado' });
    t.clicar(t.botao({ acao: 'r-atualizar' })); await folga();
    assert.deepStrictEqual([lidas(), t.el('rTabela').innerHTML, t.el('rNotas').innerHTML, t.el('rAviso').textContent, t.el('rAviso').className, t.el('rAtualizar').disabled],
      [2, '', '', 'Não deu pra ler o resultado: o arquivo do resultado está estragado', 'msg erro', false]);
    t.respostas.resultado = () => ({ ok: true, hoje: 'x', empresas: [] });
    t.clicar(t.botao({ acao: 'r-atualizar' })); await folga();
    assert.deepStrictEqual([t.el('rTabela').innerHTML, t.el('rAviso').textContent], ['', 'Não deu pra ler o resultado: o servidor respondeu sem o resultado guardado'], 'a resposta sem o resultado: erro');
    t.respostas.resultado = () => RESP;
    t.clicar(t.botao({ acao: 'r-atualizar' })); await folga();
    assert.deepStrictEqual([lidas(), t.el('rAviso').textContent, t.el('rTabela').innerHTML === RR.tabelaHtml(RR.montar(RESP, null)), /^lido às /.test(t.el('rLido').textContent)], [4, '', true, true]);
    /* trocar de aba e voltar: não pede de novo */
    t.clicar(t.botao({ rel: 'estoque' })); await folga();
    t.clicar(t.botao({ rel: 'resultado' })); await folga();
    assert.deepStrictEqual([t.relAberto(), lidas(), t.el('relResultado').hidden], ['resultado', 4, false]);
    /* ?r=resultado abre direto nele */
    const t2 = abrir({ busca: '?r=resultado', resultado: () => RESP }); await folga();
    assert.deepStrictEqual([t2.relAberto(), t2.pedidos.filter((x) => x[0] === marca.PREFIXO + '/galpao-relatorios-resultado').length], ['resultado', 1]);
    /* (o Codex, #1429) a GOOD lembrada no aparelho e o estoque contado que chega DEPOIS do resultado: a escolha vale já pelo resultado
       (ele diz quem é a outra empresa) — e, quando o resultado não diz, vale assim que o estoque contado chega */
    { let solta = null;
      const tudoTarde = () => new Promise((ok) => { solta = () => ok({ ok: true, produtos: [], vizinha: { id: 'good', nome: 'GOOD' } }); });
      const t3 = abrir({ busca: '?r=resultado', outros: { galpao_relatorio_empresa: 'good' }, tudo: tudoTarde, resultado: () => RESP }); await folga();
      assert.deepStrictEqual([typeof solta, t3.el('rTabela').innerHTML === RR.tabelaHtml(RR.montar(RESP, 'good')), /data-rel-empresa="good"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-rel-empresa="good"/.test(t3.el('empresas').innerHTML)],
        ['function', true, true], 'a GOOD já pelo resultado: ' + t3.el('empresas').innerHTML);
      solta(); await folga();
      const SÓ = { ok: true, hoje: '2026-12-19', empresas: [RESP.empresas[0]] };
      const t4 = abrir({ busca: '?r=resultado', outros: { galpao_relatorio_empresa: 'good' }, tudo: tudoTarde, resultado: () => SÓ }); await folga();
      assert.strictEqual(t4.el('rTabela').innerHTML, RR.tabelaHtml(RR.montar(SÓ, null)), 'sem saber da GOOD ainda: as duas');
      solta(); await folga();
      assert.strictEqual(t4.el('rTabela').innerHTML, RR.tabelaHtml(RR.montar(SÓ, 'good')), 'o estoque contado chegou: a GOOD lembrada vale'); }
  }

  /* ═══ D — a ligação de verdade ═══ */
  { process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json'); process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
    const { criar: criarOp, PECAS } = require('../lib/checkout/rotas-operacao');
    const V = require('../lib/checkout/galpao-vizinha'); V._limpar();
    const Pc = (id, pasta) => {
      const pecas = {}; for (const n of PECAS) pecas[n] = () => {};
      return Object.assign(pecas, { tag: id.toUpperCase(), marca: require(path.join(raiz, pasta, 'painel-marca.js')),
        PAUSA_MS: 0, CACHE_DIR: path.join(tmp, 'op-' + id), locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: path.join(tmp, 'op-' + id, 'conf.json'),
        statusValores: {}, statusDetalhes: {}, statusMlSync: {}, ehAdmin: (n) => n === 'chefe', lerAdmins: () => ['chefe'],
        validarSessao: (c) => c || null, readBody: async (req) => req.corpo, json: (res, st, o) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(o)); },
        readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } },
        montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }) });
    };
    const ops = { girassol: criarOp('girassol', Pc('girassol', 'girassol-backup-offline')), good: criarOp('good', Pc('good', 'good-checkout-offline')), amb: criarOp('ambtotal', Pc('amb', 'amb-checkout-offline')) };
    const pref = { girassol: '/girassol-backup-offline', good: '/good-checkout-offline', amb: '/amb-checkout-offline' };
    const op = async (emp, method, rota, quem) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } }; await ops[emp]({ headers: { cookie: quem } }, res, new URL('http://x' + pref[emp] + rota), method); return res; };
    for (const [emp, id] of [['girassol', 'girassol'], ['good', 'good']]) {
      x = await op(emp, 'GET', '/galpao-relatorios', 'chefe');
      assert.ok(x.st === 200 && x.html.includes("const MOD = '" + pref[emp] + "';") && x.html.includes('<span aria-current="page">📊 Relatórios</span>'), emp + ': a tela, com a marca dela — HTTP ' + x.st);
      assert.ok(new RegExp('const CASA = \\{"id":"' + id + '","nome":"[^"]+"\\};').test(x.html), emp + ': o galpão é dividido — a tela sabe de quem é');
      assert.ok(x.html.includes('<div class="rel" id="relSaidas" hidden>') && x.html.includes('<div class="rel" id="relCaminho" hidden>') && x.html.includes('<div class="rel" id="relParado" hidden>') && x.html.includes('raiz.RelatorioSaidas = api;') && x.html.includes('raiz.RelatorioCaminho = api;') && x.html.includes('raiz.RelatorioParado = api;') &&
        x.html.includes('<div class="rel" id="relEspaco" hidden>') && x.html.includes('raiz.RelatorioEspaco = api;') && x.html.includes('<div class="rel" id="relCasas" hidden>') && x.html.includes('raiz.RelatorioCasas = api;') &&
        x.html.includes('<div class="rel" id="relResultado" hidden>') && x.html.includes('raiz.RelatorioResultado = api;'),
        emp + ': a tela de verdade leva os sete relatórios e as peças deles');
      assert.deepStrictEqual([(await op(emp, 'GET', '/galpao-relatorios', 'ana')).st, (await op(emp, 'GET', '/galpao-relatorios', '')).st], [403, 401], emp + ': só o admin');
    }
    /* a AMB (o WMS desligado na ficha): a página de desligado */
    x = await op('amb', 'GET', '/galpao-relatorios', 'chefe');
    assert.ok(x.st === 404 && /está desligada pra/.test(x.html || ''), 'a AMB: a página de desligado — HTTP ' + x.st);
    assert.ok(require('../lib/checkout/rotas-galpao-desligado').TELAS.indexOf('/galpao-relatorios') >= 0);
    /* o menu do WMS: o 📊 só pro admin (na barra larga, só o ícone; o nome no "opções" do celular), antes das ⚙️ Configurações */
    const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((tt) => tt[0] === 'relatorios'), ['relatorios', '📊 Relatórios', '/galpao-relatorios', 'admin']);
    assert.deepStrictEqual(A.TELAS.map((tt) => tt[0]).slice(-2), ['relatorios', 'configuracoes']);
    const adm = A.html('/g', 'localizacao', true), est = A.html('/g', 'localizacao', false);
    assert.ok(adm.slice(adm.indexOf('<nav'), adm.indexOf('</nav>')).includes('<a href="/g/galpao-aprovar">✅ Aprovar contagem</a><a href="/g/sem-cadastro">🚫 Sem cadastro no Bling</a><a href="/g/peso-medida">⚖️ Peso e medida</a><a href="/g/galpao-relatorios">📊 Relatórios</a>') &&
      adm.slice(adm.indexOf('<details class="atalhos-cel"')).includes('<a href="/g/galpao-relatorios">📊 Relatórios</a>') && !est.includes('galpao-relatorios'), 'o admin vê (22/12: com o nome, no grupo 🔐 Admin da barra e do celular); o estoquista não recebe o link');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/galpao-relatorios'], '📊 Relatórios', 'a sessão que caiu abre a tela de entrar dela');
    /* a versão do WMS: os arquivos novos entram na conta (mexeu num deles, a versão muda) */
    const arquivos = require('../lib/galpao-versao').arquivos().map((a) => String(a.arquivo || a).split(path.sep).join('/'));
    for (const a of ['lib/checkout/painel/relatorios-galpao.html', 'lib/checkout/painel/relatorios-galpao.js', 'lib/checkout/painel/relatorio-estoque-galpao.js', 'lib/checkout/painel/relatorio-saidas-galpao.js', 'lib/checkout/painel/relatorio-caminho-galpao.js', 'lib/checkout/painel/relatorio-planta-galpao.js', 'lib/checkout/painel/relatorio-parado-galpao.js', 'lib/checkout/painel/relatorio-espaco-galpao.js', 'lib/checkout/painel/relatorio-casas-galpao.js', 'lib/checkout/rotas-galpao-relatorios.js']) {
      assert.ok(arquivos.some((q) => q.endsWith(a)), a + ' fora da conta da versão do WMS');
    }
    V._limpar(); }

  _fim = true;
  console.log('ok — 📊 a tela de Relatórios do WMS: só admin (401 / 403), a tela com a empresa dela e as peças inteiras; abre no galpão todo, por rua; as teclas, o mapa, as quebras, a ordem e a planilha; lembrado no aparelho; não carregou → nenhum número e o Tentar de novo; o que faltou é dito; o 2º relatório (🔥 o que mais sai): as abas, o período, a métrica, o filtro pelo mapa, a ordem, a planilha e as falhas; o 3º (🚶 o caminho do estoquista): o período dele, quem, o lugar pelo mapa das passagens, a ordem, a planilha e as falhas; 🗺️ o mapa na planta do galpão (o 🔥 e o 📦: o toque, o tamanho, o zoom, a pinça, planta | ruas, o desenho que muda de relatório, o que falta no desenho) e 🚶 o caminho desenhado nela (as setas, o toque, planta | quadro); o que tem no prédio (o detalhe ao lado e embaixo); a empresa (as duas, uma, outra — nos quatro relatórios); o 4º (🧊 parado e espaço): as duas leituras das saídas, o prazo, o que o mapa pinta, o filtro, a ordem, a planilha, o registro curto, as falhas e a resposta atrasada; a ligação nas três empresas, o menu, a tela de entrar e a versão');
})().catch((er) => { console.error(er); process.exit(1); });
