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
  assert.deepStrictEqual(T.PECAS.map((p) => p[1]), ['mapa-galpao.js', 'inventario-galpao.js', 'relatorio-estoque-galpao.js'], 'as contas dependem do inventário: ele entra antes');
  assert.ok(telaHtml.includes('const CASA = {"id":"girassol","nome":"Girassol"};'), 'de quem é a tela');
  assert.ok(T.renderizar(marca, {}).includes('const CASA = null;') && T.renderizar(marca).includes('const CASA = null;') && T.renderizar(marca, { casa: { id: 'x' } }).includes('const CASA = null;'), 'sem a empresa (galpão de uma só): null');
  assert.ok(T.renderizar(marca, { casa: { id: 'a</script><b>', nome: 'N' } }).includes('const CASA = {"id":"a\\u003c/script>\\u003cb>","nome":"N"};'), 'o que vai pro script não fecha o script');
  assert.ok(telaHtml.includes('<span aria-current="page">📊 Relatórios</span>') && telaHtml.includes('<a href="' + marca.PREFIXO + '/galpao-configuracoes"') && (telaHtml.match(/<button type="button" data-acao="sair" data-rotulo="1600"/g) || []).length === 2, 'o menu do admin, com o 📊 aceso e o 🚪 Sair (na barra e no "opções" do celular)');
  assert.throws(() => T.renderizar({ LOGO: 'x', PREFIXO: '/g' }), /relatorios-galpao: a marca da empresa não tem NOME/);
  assert.throws(() => T.renderizar(null), /relatorios-galpao: a marca da empresa não tem LOGO, PREFIXO, NOME/);
  const scripts = [...telaHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.strictEqual(scripts.length, 4, 'as três peças e o script da tela');
  assert.ok(!telaHtml.includes('\ufeff'), 'nenhum caractere invisível no arquivo (o BOM da planilha é escrito como \\ufeff no script)');
  /* o PÉ da tela estreita: logo depois do mapa, dentro do quadro de marcar (é irmão dele: o estilo só mostra com o mapa ABERTO), escondido
     até a tela ter o que dizer; gruda na beira de baixo; só até 1099 px (acima disso o resultado já está ao lado) */
  assert.ok(telaHtml.includes('<div class="mapa" id="mapa"></div></details>\n      <button type="button" class="rl-pe" id="pe" data-acao="ver" title="Fechar o mapa e ver o resultado" hidden><span id="peTexto"></span><b>ver ▸</b></button>\n    </section>'), 'o pé: depois do mapa, no mesmo quadro, escondido de saída');
  { const css = telaHtml.slice(telaHtml.indexOf('<style>'), telaHtml.indexOf('</style>')), i = css.indexOf('.rl-pe{display:none}'), m = css.indexOf('@media (max-width:1099px){', i), f = css.indexOf('/* os números do alto', m);
    assert.ok(i > 0 && m > i && f > m && css.indexOf('.rl-pe', i + 5) > m, 'fora da tela estreita o pé não existe (a regra de mostrar só dentro do @media)');
    const bloco = css.slice(m, f);
    assert.ok(/#mapaBox\[open\] ~ \.rl-pe\{display:flex;[^}]*position:sticky;bottom:6px;[^}]*background:var\(--girassol\)/.test(bloco) && !/\.rl-pe\{display:flex/.test(bloco.replace('#mapaBox[open] ~ .rl-pe{display:flex', '')), 'só com o mapa aberto, grudado na beira de baixo');
    assert.ok(bloco.includes('.rl-pe>span{flex:1 1 auto;min-width:0;display:flex;flex-wrap:wrap;gap:0 10px}') && bloco.includes('.rl-pe>span>span,.rl-pe b{flex:none;white-space:nowrap}'), 'os pedaços não quebram no meio (a linha quebra entre eles)');
    assert.ok(telaHtml.includes('<section class="carta res" id="resultado" '), 'o resultado tem nome (o pé leva até ele)'); }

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
  function abrir(o) {
    const op = o || {};
    const els = {}, pedidos = [], baixadas = [], guardado = { v: op.guardado === undefined ? null : op.guardado };
    const no = (extra) => Object.assign({ _t: '', innerHTML: '', className: '', hidden: false, disabled: false, open: false, dataset: {}, filhos: [], ouv: {},
      addEventListener(tp, f) { this.ouv[tp] = f; }, appendChild(c) { this.filhos.push(c); }, remove() { this.removido = true; }, click() { if (this.download) baixadas.push({ nome: this.download, href: this.href }); } }, extra);
    const comTexto = (e) => Object.defineProperty(e, 'textContent', { get() { return this._t; }, set(v) { this._t = String(v); this.filhos.length = 0; }, enumerable: true });
    const el = (id) => els[id] || (els[id] = comTexto(no({ id })));
    let ouvClique = null, recarregou = 0;
    const blobs = [];
    const respostas = { planta: op.planta || (() => ({ ok: true, ruas })), tudo: op.tudo || (() => ({ ok: true, produtos: PRODUTOS, vizinha: { id: 'good', nome: 'GOOD' } })), logout: () => ({ ok: true }) };   /* (`op.tudo`/`op.planta`: a resposta de quando a tela ABRE) */
    const caixa = { document: { getElementById: el, createElement: (tag) => comTexto(no({ tag, dataset: {} })), addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, body: no({}) },
      location: { reload() { recarregou++; } },
      localStorage: op.semArmazenamento ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } }
        : { getItem: (k) => (k === 'galpao_relatorio_estoque' ? guardado.v : null), setItem: (k, v) => { if (k === 'galpao_relatorio_estoque') guardado.v = v; }, removeItem: (k) => { if (k === 'gbkp_logado') guardado.saiu = true; } },
      matchMedia: (q) => ({ matches: op.largo === true && q === '(min-width:1100px)' }),
      URL: { createObjectURL: (b) => { blobs.push(b); return 'blob:' + blobs.length; }, revokeObjectURL() {} },
      Blob: function (partes, opc) { this.texto = partes.join(''); this.tipo = opc && opc.type; },
      setTimeout: (f) => { f(); }, console, JSON, Date, String, Array, Object, Error, Number, Math, Promise, encodeURIComponent,
      fetch: async (u, opc) => {
        pedidos.push([u, (opc && opc.method) || 'GET', opc && opc.credentials, opc && opc.cache]);
        const c = u === marca.PREFIXO + '/enderecos-planta' ? respostas.planta() : u === marca.PREFIXO + '/localizacao-tudo' ? respostas.tudo() : u === marca.PREFIXO + '/logout' ? respostas.logout() : { _st: 404, ok: false };
        if (c instanceof Error) throw c;
        return { ok: c.ok !== false && !c._st, status: c._st || 200, json: async () => c };
      } };
    caixa.window = caixa; caixa.globalThis = caixa;
    vm.createContext(caixa);
    for (const s of scripts) vm.runInContext(s, caixa);
    const botao = (dataset, classes) => ({ disabled: false, dataset, classList: { contains: (c) => (classes || []).indexOf(c) >= 0 } });
    const clicar = (b) => ouvClique({ target: { closest: (s) => { assert.strictEqual(s, 'button'); return b; } } });
    return { caixa, el, pedidos, baixadas, blobs, guardado, respostas, botao, clicar, recarregou: () => recarregou,
      toque: async (dataset, classes) => { clicar(botao(dataset, classes)); await folga(); },
      mudarOrdem: async (valor) => { el('ordenar').ouv.change({ target: { value: valor } }); await folga(); },
      marcados: () => JSON.parse(vm.runInContext('JSON.stringify(sel)', caixa)),
      linhas: () => (el('tabela').innerHTML.match(/<tr[ >]/g) || []).length - 1,
      primeira: () => (/<tbody><tr[^>]*><td[^>]*>(?:<a [^>]*>)?([^<]*)/.exec(el('tabela').innerHTML) || [])[1],
      abaAcesa: () => (/data-quebra="([a-z]+)" aria-selected="true"/.exec(el('quebras').innerHTML) || [])[1],
      numeros: () => [...el('numeros').innerHTML.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => m[1] + ': ' + m[2]) };
  }
  { /* abre: lê a planta e o estoque contado (com a sessão), o galpão todo marcado, por rua */
    const t = abrir(); await folga();
    assert.deepStrictEqual(t.pedidos, [[marca.PREFIXO + '/enderecos-planta', 'GET', 'same-origin', 'no-store'], [marca.PREFIXO + '/localizacao-tudo', 'GET', 'same-origin', 'no-store']]);
    assert.deepStrictEqual([t.marcados().length, t.el('titulo').textContent, t.abaAcesa(), t.linhas(), t.el('aviso').textContent, t.el('btPlanilha').disabled, t.el('mapaBox').open],
      [todos.length, '📦 Estoque de: o galpão todo', 'ruas', ruas.length, '', false, false], 'abre no galpão todo, por rua (uma linha por rua marcada); no celular o mapa vem fechado');
    assert.deepStrictEqual(t.numeros(), ['Prédios: ' + todos.length, 'Posições: 5 de 871', 'SKUs: 3', 'Unidades: 61', '⚖️ Peso: 98 kg', '📦 Volume: 4,36 m³', '💰 Custo: R$ 1.380'], 'os números do alto (o que tem "+ N sem…" vai embaixo)');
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
      ['⚠️ Não carregou: não consegui ler a contagem', 'msg erro', [['button', 'atualizar', 'Tentar de novo']], '', '', '', true, '']);
    assert.deepStrictEqual([t.el('peTexto').innerHTML, t.el('pe').hidden], ['', true], 'sem os números, o pé não aparece (não há total pra dizer)');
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
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('numeros').innerHTML, t.el('tabela').innerHTML], ['⚠️ Não carregou: sem resposta do servidor (a internet caiu?) — tente de novo', '', '']);
    /* a planta que não veio: sem mapa e sem números */
    const t2 = abrir({ planta: () => ({ _st: 500, ok: false, erro: 'planta' }) }); await folga();
    assert.deepStrictEqual([t2.el('aviso').textContent, t2.el('mapa').innerHTML, t2.el('atalhos').innerHTML, t2.el('numeros').innerHTML], ['⚠️ Não carregou: planta', '', '', '']);
    /* a resposta "ok" que veio SEM a lista (a planta ou o estoque contado): não dá pra ler — não é galpão vazio (zero na tela) */
    for (const [o, falta] of [[{ tudo: () => ({ ok: true }) }, 'o estoque contado'], [{ tudo: () => ({ ok: true, produtos: null }) }, 'o estoque contado'], [{ tudo: () => ({ ok: true, produtos: { 0: PRODUTOS[0] } }) }, 'o estoque contado'],
      [{ planta: () => ({ ok: true }) }, 'a planta do galpão'], [{ planta: () => ({ ok: true, ruas: 'x' }) }, 'a planta do galpão']]) {
      const t5 = abrir(o); await folga();
      assert.deepStrictEqual([t5.el('aviso').textContent, t5.el('aviso').filhos.length, t5.el('numeros').innerHTML, t5.el('tabela').innerHTML, t5.el('atalhos').innerHTML, t5.el('btPlanilha').disabled],
        ['⚠️ Não carregou: o servidor respondeu sem ' + falta, 1, '', '', '', true], 'sem ' + falta + ': nenhum número, o motivo e o Tentar de novo');
    }
    /* a planta que veio SEM prédio nenhum (todos tirados): a tela diz — não fica em branco */
    { const t6 = abrir({ planta: () => ({ ok: true, ruas: [] }) }); await folga();
      assert.deepStrictEqual([t6.el('aviso').textContent, t6.el('numeros').innerHTML, t6.el('atalhos').innerHTML, t6.el('tabela').innerHTML, t6.el('btPlanilha').disabled],
        ['', '', '', '<div class="msg">A planta do galpão não tem prédio nenhum — eles são cadastrados em 🏷️ Endereços.</div>', true]); }
    /* a sessão que caiu: avisa e abre a tela de entrar */
    const t3 = abrir({ tudo: () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }) }); await folga();
    assert.deepStrictEqual([/^⚠️ Não carregou: a sessão caiu/.test(t3.el('aviso').textContent), t3.recarregou() >= 1], [true, true]); }
  { /* o que o servidor disse que FALTOU é dito: a outra empresa do galpão, os pesos, a tabela do Bling */
    const t = abrir({ tudo: () => ({ ok: true, produtos: PRODUTOS.slice(0, 2), vizinha: { id: 'good', nome: 'GOOD', erro: 'fora' }, pesos_erro: 'sem o estoque contado da GOOD, o peso não fecha', tabela_erro: 'sem a tabela do Bling' }) }); await folga();
    assert.deepStrictEqual([t.el('aviso').textContent, t.el('aviso').className, t.numeros()[3]],
      ['⚠️ O estoque contado da GOOD não carregou: o relatório está SEM os produtos dela.\n⚖️ sem o estoque contado da GOOD, o peso não fecha\n📦 sem a tabela do Bling', 'msg erro', 'Unidades: 21']);
    const t2 = abrir({ tudo: () => ({ ok: true, produtos: PRODUTOS, vizinha: { id: 'good', erro: 'fora' } }) }); await folga();
    assert.strictEqual(t2.el('aviso').textContent, '⚠️ O estoque contado da outra empresa do galpão não carregou: o relatório está SEM os produtos dela.'); }
  { /* o Sair que não saiu: diz (e não recarrega) */
    const t = abrir(); await folga();
    t.respostas.logout = () => ({ _st: 500, ok: false });
    await t.toque({ acao: 'sair' });
    assert.deepStrictEqual([t.el('aviso').textContent, t.recarregou()], ['⚠️ Não saiu: o servidor respondeu HTTP 500', 0]); }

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
      assert.deepStrictEqual([(await op(emp, 'GET', '/galpao-relatorios', 'ana')).st, (await op(emp, 'GET', '/galpao-relatorios', '')).st], [403, 401], emp + ': só o admin');
    }
    /* a AMB (o WMS desligado na ficha): a página de desligado */
    x = await op('amb', 'GET', '/galpao-relatorios', 'chefe');
    assert.ok(x.st === 404 && /está desligada pra/.test(x.html || ''), 'a AMB: a página de desligado — HTTP ' + x.st);
    assert.ok(require('../lib/checkout/rotas-galpao-desligado').TELAS.indexOf('/galpao-relatorios') >= 0);
    /* o menu do WMS: o 📊 só pro admin (na barra larga, só o ícone; o nome no "opções" do celular), antes das ⚙️ Configurações */
    const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((tt) => tt[0] === 'relatorios'), ['relatorios', '📊 Relatórios', '/galpao-relatorios', 'admin', 'icone']);
    assert.deepStrictEqual(A.TELAS.map((tt) => tt[0]).slice(-2), ['relatorios', 'configuracoes']);
    const adm = A.html('/g', 'localizacao', true), est = A.html('/g', 'localizacao', false);
    assert.ok(adm.slice(0, adm.indexOf('</nav>')).includes('<a href="/g/galpao-relatorios" aria-label="Relatórios" title="📊 Relatórios">📊</a>') &&
      adm.slice(adm.indexOf('<details')).includes('<a href="/g/galpao-relatorios">📊 Relatórios</a>') && !est.includes('galpao-relatorios'), 'o admin vê (o ícone na barra, o nome no celular); o estoquista não recebe o link');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/galpao-relatorios'], '📊 Relatórios', 'a sessão que caiu abre a tela de entrar dela');
    /* a versão do WMS: os arquivos novos entram na conta (mexeu num deles, a versão muda) */
    const arquivos = require('../lib/galpao-versao').arquivos().map((a) => String(a.arquivo || a).split(path.sep).join('/'));
    for (const a of ['lib/checkout/painel/relatorios-galpao.html', 'lib/checkout/painel/relatorios-galpao.js', 'lib/checkout/painel/relatorio-estoque-galpao.js', 'lib/checkout/rotas-galpao-relatorios.js']) {
      assert.ok(arquivos.some((q) => q.endsWith(a)), a + ' fora da conta da versão do WMS');
    }
    V._limpar(); }

  _fim = true;
  console.log('ok — 📊 a tela de Relatórios do WMS: só admin (401 / 403), a tela com a empresa dela e as peças inteiras; abre no galpão todo, por rua; as teclas, o mapa, as quebras, a ordem e a planilha; lembrado no aparelho; não carregou → nenhum número e o Tentar de novo; o que faltou é dito; a ligação nas três empresas, o menu, a tela de entrar e a versão');
})().catch((er) => { console.error(er); process.exit(1); });
