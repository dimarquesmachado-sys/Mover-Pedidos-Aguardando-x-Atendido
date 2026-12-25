'use strict';
/* scripts/teste-painel-separacao-wms.js — A 📋 LISTA DE SEPARAÇÃO DO PAINEL COM O WMS: SÓ CONSULTA (06/12/2026)
   O dono (05/12): "Vi que ainda tem na tela de separar, os locais antigos"; escolhendo: "A lista da posição usando o WMS fica só
   visual pra facilitar. Pra realmente usar no sistema, tem que passar pelos bipes de separação da posição e de produto".
   Com o painel de produção (lib/checkout/painel/painel-galpao, montado com a marca da Girassol) e o trecho
   lib/checkout/painel/painel-separacao-wms.js executado de verdade (num contexto com o documento de mentira):
   A. o trecho entra no painel, uma vez, no lugar do marcador; as duas gavetas (por produto e por pedido) carregam as posições
      antes de desenhar e desenham a célula do local por ele;
   B. WMS ligado: as posições do WMS com a quantidade no lugar do local velho do Bling; sem posição ("sem WMS"), sem resposta
      ("WMS ?"); o "sem local" conta pelas do WMS; a consulta vai uma vez, sem repetidos e sem o "(sem SKU)"; o aviso "só
      consulta" com o 📍 Pela posição e o 🖨️ Imprimir escondido;
   C. WMS desligado (a AMB): a célula de antes, sem consulta, sem aviso, com o Imprimir.
   (06/12) com o WMS, o 📋 Separar do alto abre direto o 📍 Pela posição; o 🔎 da tela do Separar volta com #separacao e a
   gaveta (a consulta) abre. Sem o WMS, o 📋 Separar de antes.
   (07/12) o 📍 Pela posição DENTRO da gaveta: a primeira aba e a de início do 📋 Separar; a tela de separar num quadro (uma vez,
   com a câmera), a consulta escondida; as abas da consulta escondem o quadro; abrir de novo recarrega as listas da tela (só
   quando ela está nelas). */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const P = require('../lib/checkout/painel/painel-galpao');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — o trecho no painel ═══ */
  const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-separacao-wms.js'), 'utf8');
  const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
  const h = P.renderizar(marca), hAmb = P.renderizar(marca, { galpao: false });
  const comPrefixo = codigo.split('{{PREFIXO}}').join(marca.PREFIXO);
  assert.ok(h.includes(comPrefixo) && hAmb.includes(comPrefixo) && !h.includes('{{PAINEL_SEPARACAO_WMS}}'), 'o trecho entra no painel (nas duas), com o prefixo da empresa');
  assert.strictEqual(modelo.split('/*{{PAINEL_SEPARACAO_WMS}}*/').length, 2, 'o marcador, uma vez');
  assert.ok(modelo.indexOf('/*{{PAINEL_SEPARACAO_WMS}}*/') > modelo.indexOf('/*{{PAINEL_ATUALIZA}}*/') && modelo.indexOf('/*{{PAINEL_SEPARACAO_WMS}}*/') < modelo.indexOf('async function carregarLista(){'), 'logo depois do PAINEL_ATUALIZA, antes do carregarLista');
  assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
  assert.ok(h.indexOf('let sepPosWms = null') > h.indexOf('const WMS_LIGADO = true;') && h.indexOf('let sepPosWms = null') > h.indexOf('<aside class="sep" id="sep">'), 'o trecho roda depois da constante do WMS e da gaveta');
  /* (06/12) o 📋 Separar do alto que o trecho procura: um só, na barra de ferramentas */
  { const i = h.indexOf('<div class="sbtools">'), f = h.indexOf('</div>', i);
    assert.ok(i > 0 && f > i && h.split('<div class="sbtools">').length === 2, 'a barra de ferramentas, uma');
    assert.ok(h.slice(i, f).includes('<button class="btn sec sm" onclick="abrirSeparacao()" title="lista de produtos a separar (somados por SKU)">📋 Separar</button>') && modelo.split('onclick="abrirSeparacao()"').length === 2, 'o 📋 Separar dentro dela, um só');
    assert.ok(h.indexOf('let sepPosWms = null') > f, 'o trecho roda depois dele'); }
  /* as duas gavetas: as posições antes de desenhar, e a célula do local por ele */
  for (const [trecho, oq] of [
    ["    sepData = d; await carregarPosWms((d.linhas||[]).map(l=>l.sku));", 'por produto: carrega as posições'],
    ["    const semLoc = (d.linhas||[]).filter(l=>!temLocSep(l)).length;", 'por produto: o "sem local"'],
    ["        locSepHtml(l, 'loc')+", 'por produto: a célula'],
    ["    sepData = d; await carregarPosWms([].concat(...(d.pedidos||[]).map(p=>p.itens.map(i=>i.sku))));", 'por pedido: carrega as posições'],
    ["    const semLoc = (d.pedidos||[]).reduce((s,p)=>s+p.itens.filter(i=>!temLocSep(i)).length,0);", 'por pedido: o "sem local"'],
    ["            locSepHtml(it, 'l')+", 'por pedido: a célula'],
  ]) assert.strictEqual(h.split(trecho).length, 2, oq);
  { const i = h.indexOf('async function carregarSeparacao(){'), f = h.indexOf('async function carregarSepPedido(){', i), g = h.indexOf('// edição de localização inline', f);
    assert.ok(i > 0 && f > i && g > f, 'as duas gavetas');
    const prod = h.slice(i, f), ped = h.slice(f, g);
    assert.ok(prod.indexOf('await carregarPosWms(') < prod.indexOf('const semLoc') && ped.indexOf('await carregarPosWms(') < ped.indexOf('const semLoc'), 'carrega antes de contar e desenhar');
    assert.ok(!/l\.loc\?esc\(l\.loc\)|it\.loc\?esc\(it\.loc\)/.test(prod + ped), 'nenhuma célula com o local velho direto'); }

  /* o trecho executado: o documento de mentira com a gaveta (o rodapé com o Imprimir e as visões) */
  /* (06/12) o 📋 Separar do alto (`separar`) e o endereço do painel (`hash`: o #separacao, vindo do 🔎 da tela do Separar) */
  /* (07/12) os elementos da gaveta: as classes, o estilo, os ouvintes */
  class El {
    constructor(id, cls) { this.id = id; this.style = { display: '' }; this.ouvintes = {}; this.attrs = {}; this.filhos = []; this._cls = new Set(cls || []);
      this.classList = { add: (c) => this._cls.add(c), remove: (c) => this._cls.delete(c), contains: (c) => this._cls.has(c), toggle: (c, v) => { if (v) this._cls.add(c); else this._cls.delete(c); } }; }
    addEventListener(tp, f) { this.ouvintes[tp] = f; } setAttribute(k, v) { this.attrs[k] = String(v); }
    insertBefore(n, ref) { this.filhos.push([n, ref]); }
  }
  function rodar(lig, resposta, hash) {
    const chamadas = [], inserido = [], gaveta = [], trocas = [], depois = [], criados = [];
    const imprimir = { style: { display: '' } };
    const separar = { title: 'lista de produtos a separar (somados por SKU)', onclick: 'o de antes' };
    const sepviews = { insertAdjacentHTML: (onde, html) => inserido.push([onde, html]) };
    const els = { sep: new El('sep'), sepback: new El('sepback'), svPos: new El('svPos'), svProd: new El('svProd', ['on']), svPed: new El('svPed'), sepChips: new El('sepChips'), sepInfo: new El('sepInfo'), sepList: new El('sepList') };
    const foot = new El('foot'), aviso = new El('aviso'), sepx = new El('sepx');
    const document = { querySelector: (s) => (s === '#sep .sepfoot button[onclick="imprimirSeparacao()"]' ? imprimir : s === '#sep .sepviews' ? sepviews
      : s === '.sbtools button[onclick="abrirSeparacao()"]' ? separar : s === '#sep .sepfoot' ? foot : s === '#sep .sepaviso' ? aviso : s === '#sep .sepx' ? sepx : null),
      getElementById: (id) => els[id] || null, createElement: (tag) => { const e = new El(null); e.tag = tag; criados.push(e); els.sepPosQuadro = e; return e; } };
    const location = { href: marca.PREFIXO + '/painel' + (hash || ''), pathname: marca.PREFIXO + '/painel', search: '?x=1', hash: hash || '' };
    const history = { replaceState: (a, b, u) => trocas.push(u) };
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const postJson = async (u, o) => { chamadas.push([u, o]); if (resposta === 'sem-rede') throw new Error('Failed to fetch'); return typeof resposta === 'function' ? resposta(o) : resposta; };
    const caixa = { document, esc, postJson, console, Set, Array, Object, String, location, history, setTimeout: (f) => depois.push(f), abrirSeparacao: () => gaveta.push('abriu') };
    vm.createContext(caixa);
    vm.runInContext('const WMS_LIGADO = ' + lig + ';\n' + comPrefixo + '\nthis.carregarPosWms = carregarPosWms; this.locSepHtml = locSepHtml; this.temLocSep = temLocSep;', caixa);
    return { caixa, chamadas, inserido, imprimir, separar, location, gaveta, trocas, depois, els, foot, aviso, criados, sepx };
  }

  /* ═══ B — WMS ligado ═══ */
  let t = rodar(true, { ok: true, posicoes: { 'LX-80': [{ endereco: 'A-04-06-02', qtd: 5 }, { endereco: 'B-01-01-01', qtd: 3 }], 'P<2>': [] } });
  assert.deepStrictEqual([t.imprimir.style.display, t.inserido.length, t.inserido[0] && t.inserido[0][0]], ['none', 1, 'afterend'], 'o Imprimir some; o aviso entra depois das visões');
  /* (07/12) o aviso numa linha — o dono: "dá 1 jeito de fazer caber em 1 linha a orientação" (o texto dele, o mesmo no 📦 Por produto e no 🧾 Por pedido) */
  assert.ok(t.inserido[0][1].includes('>👁️ <b style="color:var(--tx)">Só consulta</b>! Pra separar e bipar produtos no WMS, use "<b style="color:var(--tx)">📍 Pela posição</b>".</div>'), 'o aviso: só consulta, e onde separar');
  assert.ok(t.inserido[0][1].startsWith('<style>@media(max-width:720px){#sep .seprow,#sep .sep-ped .sit{flex-wrap:wrap}#sep .seprow .meta,#sep .sep-ped .sit .m{flex:1 1 100%}}'),
    'no celular, o produto na linha de baixo das posições, nas duas visões (na mesma linha, o EAN saía cortado em 320 e 360)');
  await t.caixa.carregarPosWms(['LX-80', 'P<2>', 'LX-80', '(sem SKU)', '', 'NOVO']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.chamadas)), [[marca.PREFIXO + '/separar-posicoes', { skus: ['LX-80', 'P<2>', 'NOVO'] }]], 'uma consulta, sem repetidos nem o "(sem SKU)"');   /* (o JSON: os objetos vêm do outro contexto) */
  const L = t.caixa.locSepHtml, T = t.caixa.temLocSep;
  assert.strictEqual(L({ sku: 'LX-80', loc: 'PRATELEIRA 9' }, 'loc'), '<div class="loc" title="posições do WMS (quantidade contada) — só consulta">A-04-06-02 <span style="opacity:.75">(5)</span><br>B-01-01-01 <span style="opacity:.75">(3)</span></div>', 'as posições do WMS com a quantidade — não o local velho do Bling');
  assert.strictEqual(L({ sku: 'P<2>', loc: 'X' }, 'l'), '<div class="l vazia" title="sem posição no WMS (ainda não contado no 📍 Mapeamento)">sem WMS</div>', 'sem posição no WMS');
  assert.strictEqual(L({ sku: 'OUTRO', loc: 'X' }, 'loc'), '<div class="loc vazia" title="não consegui ler as posições do WMS">WMS ?</div>', 'o que não veio na resposta');
  assert.deepStrictEqual([T({ sku: 'LX-80' }), T({ sku: 'P<2>', loc: 'X' }), T({ sku: 'OUTRO', loc: 'X' })], [true, false, false], 'o "sem local" conta pelas do WMS');
  /* nada pra consultar: não pede; a resposta de erro e a sem rede: "WMS ?" com o porquê */
  t = rodar(true, { ok: true, posicoes: {} });
  await t.caixa.carregarPosWms(['(sem SKU)']);
  assert.deepStrictEqual([t.chamadas.length, t.caixa.locSepHtml({ sku: 'X', loc: '' }, 'loc')], [0, '<div class="loc vazia" title="não consegui ler as posições do WMS">WMS ?</div>']);
  t = rodar(true, { ok: false, erro: 'a planta do galpão não pôde ser lida' });
  await t.caixa.carregarPosWms(['LX-80']);
  assert.strictEqual(t.caixa.locSepHtml({ sku: 'LX-80', loc: 'PRATELEIRA 9' }, 'loc'), '<div class="loc vazia" title="não consegui ler as posições do WMS: a planta do galpão não pôde ser lida">WMS ?</div>', 'erro do servidor: diz, sem o local velho');
  t = rodar(true, 'sem-rede');
  await t.caixa.carregarPosWms(['LX-80']);
  assert.strictEqual(t.caixa.locSepHtml({ sku: 'LX-80', loc: 'PRATELEIRA 9' }, 'l'), '<div class="l vazia" title="não consegui ler as posições do WMS: Failed to fetch">WMS ?</div>');
  /* (Codex #1148) em lotes de 1.000 (a rota aceita até 2.000): 2.501 SKUs = 3 consultas, juntas; um lote que falha, nada pela metade */
  { const muitos = Array.from({ length: 2501 }, (_, i) => 'S' + i);
    t = rodar(true, (o) => ({ ok: true, posicoes: Object.fromEntries(o.skus.map((k) => [k, [{ endereco: 'A-01-01-01', qtd: 1 }]])) }));
    await t.caixa.carregarPosWms(muitos);
    assert.deepStrictEqual([t.chamadas.map((c) => c[1].skus.length), t.caixa.temLocSep({ sku: 'S0' }), t.caixa.temLocSep({ sku: 'S2500' }), t.caixa.temLocSep({ sku: 'X' })], [[1000, 1000, 501], true, true, false]);
    let n = 0;
    t = rodar(true, (o) => (++n === 2 ? { ok: false, erro: 'falhou no 2º' } : { ok: true, posicoes: Object.fromEntries(o.skus.map((k) => [k, [{ endereco: 'A-01-01-01', qtd: 1 }]])) }));
    await t.caixa.carregarPosWms(muitos);
    assert.deepStrictEqual([t.chamadas.length, t.caixa.temLocSep({ sku: 'S0' }), t.caixa.locSepHtml({ sku: 'S0' }, 'loc')], [2, false, '<div class="loc vazia" title="não consegui ler as posições do WMS: falhou no 2º">WMS ?</div>'], 'o lote que falha: "WMS ?" em tudo, com o porquê'); }
  /* (06/12) o 📋 Separar do alto abre direto o 📍 Pela posição — o dono: "Acho q ja pode abrir direto entao"; e (07/12) DENTRO da
     gaveta — o dono: "deveria ficar tudo visível ali mesmo, sem levar pra outra URL"; "mostrasse Pela Posição de primeira também,
     q ele fosse tb o 1o dos botões": a gaveta abre na aba dele, com a tela de separar num quadro (a câmera junto), a consulta
     escondida e sem carregar */
  t = rodar(true, { ok: true, posicoes: {} });
  assert.strictEqual(typeof t.separar.onclick, 'function', 'o clique do 📋 Separar é outro');
  t.separar.onclick();
  const vis = (tt) => [tt.els.sepChips, tt.aviso, tt.els.sepInfo, tt.els.sepList, tt.foot].map((e) => e.style.display).join(',');
  const q = t.els.sepPosQuadro;
  assert.deepStrictEqual([t.location.href, t.separar.title, t.gaveta.length, t.depois.length, t.trocas.length, t.els.sep.classList.contains('on'), t.els.sepback.classList.contains('on')],
    [marca.PREFIXO + '/painel', 'separar pela posição: a lista diz de qual posição tirar cada peça', 0, 0, 0, true, true], 'a gaveta abre aqui mesmo (a URL não muda), sem carregar a consulta');
  assert.deepStrictEqual([t.criados.length, q.tag, q.id, q.className, q.src, q.attrs.allow, q.title, t.els.sep.filhos.map((f) => [f[0] === q, f[1] === t.foot]), q.style.display, vis(t)],
    [1, 'iframe', 'sepPosQuadro', 'sepquadro', marca.PREFIXO + '/separar', 'camera', 'Separar pela posição', [[true, true]], '', 'none,none,none,none,none'], 'a tela de separar num quadro, antes do rodapé; a consulta escondida');
  assert.deepStrictEqual([t.els.svPos.classList.contains('on'), t.els.svProd.classList.contains('on'), t.els.svPed.classList.contains('on')], [true, false, false], 'a aba do 📍 Pela posição acesa');
  assert.ok(t.inserido[0][1].includes('#sep .sepquadro{flex:1;min-height:0;width:100%;border:0;display:block;background:var(--bg)}'), 'o quadro ocupa o meio da gaveta');
  /* as abas da consulta: escondem o quadro (o onclick delas carrega a consulta, como sempre) */
  t.els.svProd.ouvintes.click();
  assert.deepStrictEqual([q.style.display, vis(t), t.els.svPos.classList.contains('on')], ['none', ',,,,', false]);
  /* o 📍 Pela posição: não vai pra outra página; o mesmo quadro (sem nascer de novo) — a tela que está nas listas recarrega elas */
  const tela = { listas: 0, mkts: 0, carta: { hidden: false } };
  q.contentWindow = { document: { getElementById: (id) => (id === 'cartaListas' ? tela.carta : null) }, carregarListas: () => tela.listas++, carregarMkts: () => tela.mkts++ };
  let parou = 0;
  t.els.svPos.ouvintes.click({ preventDefault: () => parou++ });
  assert.deepStrictEqual([parou, t.criados.length, q.style.display, vis(t), tela.listas, tela.mkts, t.els.svPos.classList.contains('on')], [1, 1, '', 'none,none,none,none,none', 1, 1, true]);
  /* numa lista (as listas escondidas): fica como estava */
  tela.carta.hidden = true;
  t.separar.onclick();
  assert.deepStrictEqual([t.criados.length, tela.listas, tela.mkts], [1, 1, 1]);
  /* (Codex #1169) a câmera aberta no quadro fecha quando ele sai da frente: a aba da consulta, o ✕ e o fundo da gaveta (esconder o
     quadro não esconde o documento dele); o 📍 Pela posição não fecha; o quadro ainda carregando (sem a função), nada */
  { let fechou = 0; q.contentWindow.fecharCamera = () => fechou++;
    t.els.svPos.ouvintes.click({ preventDefault: () => {} });
    const antes = fechou;
    t.els.svPed.ouvintes.click(); t.els.svPos.ouvintes.click({ preventDefault: () => {} });
    t.sepx.ouvintes.click(); t.els.sepback.ouvintes.click();
    assert.deepStrictEqual([antes, fechou], [0, 3], 'a câmera do quadro fecha na consulta, no ✕ e no fundo — não no 📍');
    delete q.contentWindow.fecharCamera; t.sepx.ouvintes.click();
    q.contentWindow.fecharCamera = () => { throw new Error('ainda carregando'); }; t.els.sepback.ouvintes.click();
    q.contentWindow.fecharCamera = undefined; }
  /* o 🔎 da tela do Separar (#separacao): a gaveta abre — depois do script inteiro, não na hora —, na consulta, e o #separacao sai
     do endereço */
  t = rodar(true, { ok: true, posicoes: {} }, '#separacao');
  assert.deepStrictEqual([t.gaveta.length, t.trocas, t.depois.length], [0, [marca.PREFIXO + '/painel?x=1'], 1], 'pra depois, e o endereço sem o #separacao');
  t.separar.onclick();   /* (com o quadro aberto antes — a consulta tira ele da frente) */
  t.depois[0]();
  assert.deepStrictEqual([t.gaveta, t.criados.length, vis(t), t.els.sepPosQuadro.style.display, t.els.svPos.classList.contains('on')], [['abriu'], 1, ',,,,', 'none', false], 'a gaveta (a consulta) abre');
  t = rodar(true, { ok: true, posicoes: {} }, '#outra');
  assert.deepStrictEqual([t.gaveta.length, t.trocas.length, t.depois.length], [0, 0, 0], 'outro # no endereço: nada');

  /* a carga nova esquece a de antes (a gaveta de outro filtro não mostra a posição velha) */
  t = rodar(true, { ok: true, posicoes: { A: [{ endereco: 'A-01-01-01', qtd: 1 }] } });
  await t.caixa.carregarPosWms(['A']);
  t.chamadas.length = 0;
  t.caixa.postJson = async () => { throw new Error('caiu'); };
  vm.runInContext('postJson = this.postJson;', t.caixa);
  await t.caixa.carregarPosWms(['A']);
  assert.strictEqual(t.caixa.temLocSep({ sku: 'A' }), false, 'a carga que falhou não fica com a de antes');

  /* (Codex #1169) o foco do bipe do checkout não é puxado com a gaveta aberta (a separação no quadro dela recebe o bipe): o relógio
     de 1,5 s do painel, executado */
  { const i = h.indexOf('// mantém o foco no campo de bipar'), j = h.indexOf('setInterval(', i), f = h.indexOf('}, 1500);', j);
    assert.ok(i > 0 && j > i && f > j && h.split('// mantém o foco no campo de bipar').length === 2, 'os marcadores do relógio do foco');
    const amb = { focos: 0, aberta: false, modal: false, ae: null };
    const cx = { pedidoAtual: { id: 1 }, modalAberto: () => amb.modal, $: (id) => (id === 'sep' ? { classList: { contains: (c) => c === 'on' && amb.aberta } } : id === 'scan' ? { focus: () => amb.focos++ } : null),
      document: { get activeElement() { return amb.ae; } }, window: { getSelection: () => ({ toString: () => '' }) } };
    vm.createContext(cx);
    const relogio = vm.runInContext('(' + h.slice(j + 'setInterval('.length, f + 1) + ')', cx);
    relogio(); amb.aberta = true; amb.ae = { tagName: 'IFRAME' }; relogio(); amb.ae = { tagName: 'BODY' }; relogio(); amb.aberta = false; relogio(); amb.modal = true; relogio();
    assert.strictEqual(amb.focos, 2, 'com a gaveta aberta (o quadro ou não), o foco não vai pro bipe do checkout; fechada, vai'); }

  /* ═══ C — WMS desligado (a AMB): como era ═══ */
  t = rodar(false, { ok: true, posicoes: { A: [{ endereco: 'A-01-01-01', qtd: 1 }] } });
  await t.caixa.carregarPosWms(['A']);
  assert.deepStrictEqual([t.chamadas.length, t.imprimir.style.display, t.inserido.length], [0, '', 0], 'sem consulta, com o Imprimir, sem aviso');
  /* (06/12) o 📋 Separar abre a gaveta, como sempre (a AMB não tem a tela do Separar); o #separacao não faz nada */
  t = rodar(false, { ok: true, posicoes: {} }, '#separacao');
  assert.deepStrictEqual([t.separar.onclick, t.separar.title, t.gaveta.length, t.trocas.length, t.depois.length], ['o de antes', 'lista de produtos a separar (somados por SKU)', 0, 0, 0], 'o 📋 Separar de antes');
  assert.deepStrictEqual([Object.keys(t.els.svPos.ouvintes), Object.keys(t.els.svProd.ouvintes)], [[], []], '(07/12) sem o quadro: as abas como eram');
  vm.runInContext('verSepPos(true)', t.caixa);
  assert.strictEqual(t.criados.length, 0, 'nem chamado de fora');
  assert.deepStrictEqual([t.caixa.locSepHtml({ sku: 'A', loc: 'PRAT <9>' }, 'loc'), t.caixa.locSepHtml({ sku: 'A', loc: '' }, 'loc'), t.caixa.locSepHtml({ sku: 'A', loc: 'P1' }, 'l'), t.caixa.locSepHtml({ sku: 'A' }, 'l')],
    ['<div class="loc">PRAT &lt;9&gt;</div>', '<div class="loc vazia">—</div>', '<div class="l">P1</div>', '<div class="l vazia">—</div>'], 'a célula de antes, com o local do Bling');
  assert.deepStrictEqual([t.caixa.temLocSep({ loc: 'P1' }), t.caixa.temLocSep({ loc: '' })], [true, false]);
  assert.ok(hAmb.includes('const WMS_LIGADO = false;') && hAmb.includes('<button class="btn" onclick="imprimirSeparacao()">🖨️ Imprimir</button>'), 'a AMB: o WMS desligado e o Imprimir no painel');

  /* ═══ D — 25/12: o 📍 da peça no PEDIDO ABERTO (o dono, com o print do Bling "…/B-17-03-01/+9": "o WMS mandando e sendo o orientador pra
     todo resto, checkout, separação…") ═══ */
  { const monta = (lig, resp) => { const x = rodar(lig, resp); x.desenhos = 0; x.focos = 0; x.caixa.renderItens = () => { x.desenhos++; }; x.els.scan = { focus: () => { x.focos++; } };
      const ped = { unidades: [{ _id: 1, sku: 'PM1', loc: 'A-01-05-01/A-01-05-02/B-14-03-02/B-17-03-01/+9' }, { _id: 2, sku: 'DOIS', loc: 'X' }, { _id: 3, sku: 'NUNCA', loc: 'PRAT <9>' }, { _id: 4, sku: 'ZEROU', loc: 'SEM ESTOQUE' }, { _id: 5, sku: '', loc: '' }, { _id: 6, sku: 'PM1' }] };
      x.caixa.pedidoAtual = ped; x.ped = ped; x.abre = () => x.caixa.posicoesDoPedido(ped);
      x.v = (i) => x.caixa.locDoPedidoHtml(ped.unidades[i], x.caixa.pedidoAtual).replace(/ title="[^"]*"/g, '').replace(/^<span class="locs">(.*)<\/span>$/, '$1'); return x; };
    const p13 = Array.from({ length: 13 }, (_, i) => ({ endereco: 'A-01-05-' + String(i + 1).padStart(2, '0'), qtd: i + 1 }));
    const x = monta(true, { ok: true, posicoes: { PM1: p13, DOIS: p13.slice(0, 2), NUNCA: [], ZEROU: [] } });
    assert.strictEqual(x.v(0), '<span class="loctag">📍 …</span>', 'lendo: nem o texto cortado do Bling');
    await x.abre();
    assert.deepStrictEqual(JSON.parse(JSON.stringify([x.chamadas, x.desenhos])), [[[marca.PREFIXO + '/separar-posicoes', { skus: ['PM1', 'DOIS', 'NUNCA', 'ZEROU'] }]], 1], 'uma consulta, sem repetidos, e redesenha');
    const T = (i) => '<span class="loctag">' + (i === 1 ? '📍 ' : '') + 'A-01-05-' + String(i).padStart(2, '0') + ' (' + i + ')</span>';
    assert.strictEqual(x.v(0), [1, 2].map(T).join('') + '<button type="button" class="locmais" onclick="verPosicoesDaPeca(1)">+11</button>', '⚠️ as do WMS, com a quantidade');
    x.caixa.verPosicoesDaPeca(1);
    assert.deepStrictEqual([x.v(0), x.v(5).includes('>+11<'), x.desenhos, x.focos], [p13.map((_, i) => T(i + 1)).join('') + '<button type="button" class="locmais" onclick="verPosicoesDaPeca(1)">menos</button>', true, 2, 1], '⚠️ o +11 abre as 13 (só desta peça), e o leitor continua no bipe');
    x.caixa.verPosicoesDaPeca(1); assert.ok(x.v(0).includes('>+11<'));
    assert.deepStrictEqual([x.v(1), x.v(2), x.v(3), x.v(4)], [T(1) + T(2), '<span class="locsem">📍 fora do WMS · Bling: PRAT &lt;9&gt;</span>', '<span class="locsem">📍 sem posição no WMS</span>', '<span class="locsem">📍 sem posição no WMS</span>']);
    { const y = monta(true, (o) => ({ ok: true, posicoes: Object.fromEntries(o.skus.map((k) => [k, p13.slice(0, 1)])) }));   /* (Codex no #1810) mais SKUs que o lote */
      y.ped.unidades = Array.from({ length: 2500 }, (_, i) => ({ _id: i, sku: 'S' + i })); await y.abre();
      assert.deepStrictEqual([y.chamadas.map((c) => c[1].skus.length), y.v(2499), y.desenhos], [[1000, 1000, 500], T(1), 1], 'em lotes, e desenha uma vez'); }
    { const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8'), i = tela.indexOf('async function selecionar(id){'), c = tela.slice(i, tela.indexOf('\n}\n', i));
      assert.ok(c.indexOf('posicoesDoPedido(ped);') > c.indexOf('    pedidoAtual = ped;') && c.indexOf('    renderDetail();') > 0 && c.split('posicoesDoPedido(').length === 2, 'ao abrir o pedido, pergunta uma vez'); }
    /* não leu: diz; o pedido trocado no meio não redesenha o outro */
    for (const resp of ['sem-rede', { ok: false, erro: 'a planta "x"' }]) { const y = monta(true, resp); await y.abre(); assert.deepStrictEqual([y.v(0), y.desenhos], ['<span class="locsem">📍 WMS ?</span>', 1]); }
    { const y = monta(true, { ok: true, posicoes: {} }), pr = y.abre(); y.caixa.pedidoAtual = { unidades: [] }; await pr; assert.deepStrictEqual([y.desenhos, !!y.ped._posWms], [0, true], 'trocou de pedido'); }
    /* sem o WMS (a AMB): como era, sem consulta */
    { const y = monta(false, null); await y.abre(); assert.deepStrictEqual([y.chamadas.length, y.v(2), y.v(4)], [0, ' · <span class="loctag">📍 PRAT &lt;9&gt;</span>', ' · <span class="locsem">📍 sem local</span>']); } }

  _fim = true;
  console.log('ok — a 📋 Lista de Separação do painel com o WMS: só consulta, com as posições do WMS e a quantidade (sem posição, "sem WMS"; sem resposta, "WMS ?"), o aviso apontando o 📍 Pela posição e sem o Imprimir; o 📋 Separar direto no 📍 Pela posição, dentro da gaveta (a tela num quadro, a primeira aba), e o #separacao abrindo a gaveta; a AMB como era');
})().catch((e) => { console.error(e); process.exit(1); });
