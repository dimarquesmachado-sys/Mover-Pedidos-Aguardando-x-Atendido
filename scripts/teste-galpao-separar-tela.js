'use strict';
/* scripts/teste-galpao-separar-tela.js — A TELA DE SEPARAR PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, parte (b2),
   docs/NORTE-WMS.md). A página de produção (lib/checkout/painel/separar.html, montada por separar.js), rodando com um
   documento de mentira e o servidor respondendo pelo roteiro:
   A. a montagem (a marca, a área e a versão, os atalhos, a câmera; nada de marcador sobrando) e a rota que serve a página;
   B. as listas: o filtro com os marketplaces de hoje, criar (e o "nada pra separar"), abrir — também pelo #lista= ao
      recarregar;
   C. o bipe: a etiqueta da posição (o servidor diz qual é), o produto UMA VEZ POR PEÇA (06/12 — o SKU, o EAN da linha ou um do
      catálogo; o que não é de nenhum produto da posição não conta), o "k/N" e o ×N como na conferência do checkout, a peça saindo sozinha
      no último bipe com o código do bipe (sem resposta, o MESMO código de novo, pelo ↻ Enviar de novo), a posição com outra
      pessoa (pergunta, e manda quem ela mostrou), o produto errado, a posição que acabou (a próxima), a lista concluída (o
      aviso e o OK), os campos sem o teclado do celular;
   D. "não tem aqui" (com o que já foi bipado saindo antes), encerrar, cancelar, a sessão que caiu;
   E. o painel: o 📍 Pela posição na gaveta da 📋 Lista de Separação, só com o WMS ligado;
   P. (06/12, passo 9) a lista dividida: criar em 2 ou 3, a parte a escolher (o trecho, o que falta, com quem), a tela só com a
      parte pegada (a etiqueta de outra parte diz de quem é), trocar, a lista inteira, a parte que acabou, o #lista=…&parte= e a
      caixa aberta de outra parte que não segura;
   X. (06/12, b3 2ª parte) a 📦 caixa aberta pela lista: o passo que segura a tela (quantas tinha — só esta ou todas da posição —,
      as que sobraram pra posição das soltas, bipada; sem sobra, o Pronto), o mesmo envio sem resposta, e a trava (outra
      posição, o ← Listas e o voltar do celular não vão; recarregar não solta);
   R. (08/12, passo 7c) pôr na caixa do carrinho: as caixas de cada peça na mão, a posição e o produto esperando, a caixa errada, o
      mesmo bipe sem resposta, a lista que fecha;
   Q. (08/12, passo 7b) o 🛒 carrinho ao criar a lista (o em uso não se escolhe, com ele não se divide, o rodapé com as caixas);
   K. (07/12) o fora do WMS: o 📍 Contar e separar (a etiqueta da posição, quantas tem ali, a posição com outra pessoa, a lista
      mudou, sem resposta) e a tela indo pra posição contada; o que falta contar nas listas, nas partes e no fim da posição. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tela = require('../lib/checkout/painel/separar');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ A — a montagem ═══ */
const HTML = tela.renderizar(marca);
assert.ok(!/\{\{[A-Z_]+\}\}|\/\*\{\{/.test(HTML), 'sobrou marcador');
assert.ok(HTML.includes("const MOD = '" + marca.PREFIXO + "';") && HTML.includes('url(' + marca.LOGO + ')') && HTML.includes('<span class="empresa">' + marca.NOME + '</span>'), 'a marca da empresa');
assert.ok(/<title>Separar pela posição · 🏭 Gestão de Estoque \(WMS\) · /.test(HTML) && HTML.includes('<span class="wms-versao"'), 'a área e a versão do WMS');
assert.ok(HTML.includes('<nav class="atalhos" data-barra="galpao"') && HTML.includes('href="' + marca.PREFIXO + '/localizacao"') && HTML.includes('data-acao="sair"') && !HTML.includes('/galpao-aprovar"'), 'os atalhos do WMS, sem o ✅ Aprovar pra quem não é admin');
assert.ok(tela.renderizar(marca, { admin: true }).includes('href="' + marca.PREFIXO + '/galpao-aprovar"'), 'o admin vê o ✅ Aprovar');
assert.ok(HTML.includes('function botaoCamera(') && HTML.includes("botaoCamera($('fPos')); botaoCamera($('fProd'));"), 'a câmera do celular nos dois campos de bipar');
assert.throws(() => tela.renderizar({ LOGO: 'x', PREFIXO: '/p' }), /a marca da empresa não tem NOME/);
/* (06/12) com o WMS, o 📋 Separar do painel abre direto esta tela: a consulta (por produto / por pedido) é o 🔎 das listas, que
   volta pro painel com a gaveta aberta (scripts/teste-painel-separacao-wms.js) */
{ const i = HTML.indexOf('<section class="carta" id="cartaListas">'), f = HTML.indexOf('</section>', i);
  assert.ok(i > 0 && f > i, 'a carta das listas');
  assert.strictEqual(HTML.slice(i, f).split('<a class="consulta" href="' + marca.PREFIXO + '/painel#separacao">🔎 Só consultar (por produto / pedido)</a>').length, 2, 'o 🔎 da consulta, nas listas, com o prefixo da empresa'); }
/* o dono: "O Separar pode colocar no dropdown do layout no celular, q tem em mapeamento": no "opções" do celular de toda tela
   do WMS, logo depois do Mapeamento; na barra da tela larga, só nela mesma (acesa); e a página abre com a tela de entrar
   quando a sessão caiu, como as outras do menu */
{ const A = require('../lib/checkout/painel/atalhos-galpao');
  const barra = (h) => h.slice(h.indexOf('<nav class="atalhos"'), h.indexOf('</nav>')), cel = (h) => h.slice(h.indexOf('<details class=\"atalhos-cel\"'), h.indexOf('</details>', h.indexOf('<details class=\"atalhos-cel\"')));
  const mapa = require('../lib/checkout/painel/localizacao').renderizar(marca);
  assert.ok(cel(mapa).includes('<a href="' + marca.PREFIXO + '/localizacao">') === false && cel(mapa).includes('<span aria-current="page">📍 Mapeamento de Estoque</span><a href="' + marca.PREFIXO + '/guardar">🚚 A guardar</a><a href="' + marca.PREFIXO + '/separar">📦 Separar pela posição</a>'), 'no celular do Mapeamento: (22/12) no grupo "Dia a dia"');
  assert.ok(barra(mapa).includes('<a href="' + marca.PREFIXO + '/separar">📦 Separar</a>'), '(21/12: o mesmo menu no celular e no notebook; 22/12: com o nome escrito) na barra do Mapeamento (tela larga)');
  assert.ok(barra(HTML).includes('<span aria-current="page">📦 Separar</span>') && cel(HTML).includes('<span aria-current="page">📦 Separar pela posição</span>'), 'na própria tela: acesa na barra (22/12: o nome curto) e no celular');
  assert.strictEqual(A.TELAS.find((t) => t[0] === 'separar')[2], '/separar');
  assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/separar'], '📦 Separar pela posição', 'a sessão que caiu abre a tela de entrar'); }

/* (07/12) NUM QUADRO — a gaveta do 📋 Separar do checkout (painel-separacao-wms.js): a página se vê num quadro e some com a barra de
   cima (o nome, os atalhos do WMS, o 🚪 Sair) e o 🔎 da consulta; aberta sozinha, como sempre */
{ const s0 = HTML.slice(HTML.indexOf('<script>/* (07/12) num quadro'), HTML.indexOf('</script>', HTML.indexOf('<script>/* (07/12) num quadro')));
  assert.ok(s0.length > 20 && HTML.indexOf('<script>/* (07/12) num quadro') < HTML.indexOf('<style>'), 'no <head>, antes do estilo (a barra não pisca)');
  for (const [dentro, quer] of [[true, ['embutido']], [false, []]]) {
    const cls = [], w = {}, ctx = { window: Object.assign(w, { self: w, top: dentro ? {} : w }), document: { documentElement: { classList: { add: (c) => cls.push(c) } } } };
    vm.runInNewContext(s0.replace('<script>', ''), ctx);
    assert.deepStrictEqual(cls, quer, dentro ? 'num quadro: embutido' : 'sozinha: nada muda'); }
  assert.ok(HTML.includes('html.embutido .top,html.embutido .consulta{display:none}'), 'embutida: sem a barra de cima e sem o 🔎'); }

/* ═══ o documento de mentira ═══ */
const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
class El {
  constructor(id) { this.id = id; this._html = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.disabled = false; this.dataset = {}; this.ouvintes = {}; this.focos = 0; this.selecoes = 0; this.saidas = 0; this.style = {}; this.attrs = {}; }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  addEventListener(tp, f) { this.ouvintes[tp] = f; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  focus() { this.focos++; } select() { this.selecoes++; } blur() { this.saidas++; }
}
/* o texto da pergunta da tela, como a pessoa lê (sem os botões): o título, o produto e a posição, um item por linha */
const textoDaPergunta = (h) => String(h).replace(/<div class="botoes">[\s\S]*$/, '').replace(/<br>/g, '\n').replace(/<li>/g, '\n• ').replace(/<\/div>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n+/g, '\n').trim();
function montar(o) {
  const opc = o || {}, els = {}, pedidos = [], recargas = [], perguntas = [], sons = [], vibrou = [];
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const id of ['cartaLista', 'aqui', 'campoProd', 'pergunta', 'concluida', 'caixa', 'campoSolta', 'cxVoltar', 'partes', 'listaParte', 'listaFechada', 'contar', 'ctPos', 'ctCampoQtd', 'ctOk', 'ctOutra', 'ctPergunta']) el(id).hidden = true;   /* (como na página: nascem escondidos) */
  let ouvClique = null;
  /* (06/12) a pergunta da tela (#quadro, no lugar da janela do navegador): o texto dela vai pra `perguntas` e ela é respondida
     sozinha — o "sim", ou o "não" com `confirmar: false`; com `confirmar: 'manual'` fica aberta pro teste responder */
  { const c = el('quadro'); let h = true;
    Object.defineProperty(c, 'hidden', { get: () => h, set: (v) => {
      h = !!v;
      if (h || opc.confirmar === 'manual') return;
      perguntas.push(textoDaPergunta(c.innerHTML));
      const acao = opc.confirmar === false ? 'conf-nao' : 'conf-sim';
      Promise.resolve().then(() => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: { acao }, disabled: false } : null) } }));
    } }); }
  const rotas = Object.assign({}, opc.rotas);
  const fetch = async (u, op2) => {
    const url = String(u), caminho = url.slice(marca.PREFIXO.length).replace(/\?.*/, '');
    const p = { url, caminho, corpo: op2 && op2.body ? JSON.parse(op2.body) : null };
    if (caminho === '/guardar-no-caminho') return { ok: true, status: 200, json: async () => ({ ok: true, itens: [] }) };   /* (24/12, as 2 vias: tem teste próprio — teste-galpao-no-caminho.js) */
    pedidos.push(p);
    const f = rotas[caminho];
    if (!f) return { ok: false, status: 404, json: async () => ({ ok: false, erro: 'sem rota ' + caminho }) };
    const r = await f(p);
    if (r === 'sem-rede') throw new Error('Failed to fetch');
    const st = r && r._st ? r._st : 200;
    return { ok: st >= 200 && st < 300, status: st, json: async () => { if (r && r._semCorpo) throw new SyntaxError('Unexpected token <'); return r; } };   /* (_semCorpo: o que está na frente do servidor respondeu — o 502 de um deploy) */
  };
  const location = { hash: opc.hash || '', pathname: marca.PREFIXO + '/separar', reload: () => recargas.push(1) };
  /* (06/12) o histórico de mentira: as entradas, a de agora e o voltar (o go é depois, como no navegador) */
  const pilha = opc.historico ? opc.historico.map((e) => Object.assign({}, e)) : [{ s: null, u: location.pathname + location.hash }];
  let ip = pilha.length - 1, ouvPop = null;   /* (o `historico` de antes: a página recarregada com os passos que o navegador guardou) */
  const irHash = (u) => { location.hash = String(u).replace(/^[^#]*/, ''); };
  const history = {
    get state() { return pilha[ip].s; },
    replaceState: (st, b, u) => { pilha[ip] = { s: st, u: String(u) }; irHash(u); },
    pushState: (st, b, u) => { pilha.splice(ip + 1); pilha.push({ s: st, u: String(u) }); ip++; irHash(u); },
    go: (n) => { Promise.resolve().then(() => { ip = Math.max(0, Math.min(pilha.length - 1, ip + n)); irHash(pilha[ip].u); if (ouvPop) ouvPop({ state: pilha[ip].s }); }); },
  };
  /* (06/12) o som do bipe (som-bipe.js, rodando aqui): o arquivo do bipe lido que toca e o "bzzz" do com erro (o serrote) */
  class Audio { constructor(u) { this.src = u; } play() { sons.push(this.src === 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg' && this.currentTime === 0 ? 'ok' : 'ok?'); return Promise.resolve(); } }
  const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  class AudioContext { constructor() { this.currentTime = 0; this.destination = {}; this.state = 'running'; }
    createOscillator() { const o = { type: '', frequency: param(), connect() {}, start() { sons.push(o.type === 'sawtooth' ? 'erro' : 'tom'); }, stop() {} }; return o; }
    createGain() { return { gain: param(), connect() {} }; } }
  const caixa = {
    document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, querySelectorAll: () => [], head: { appendChild() {} }, body: { contains: () => true }, activeElement: null },
    window: { addEventListener: (tp, f) => { if (tp === 'popstate') ouvPop = f; }, AudioContext }, fetch, location, history, Audio, navigator: { vibrate: (p) => vibrou.push(p) },
    localStorage: { removeItem() {} }, console, encodeURIComponent, decodeURIComponent, Date, Math, Number, String, JSON, Array, Object, RegExp, Error,
    setTimeout: (f) => { f(); return 1; }, confirm: (t) => { perguntas.push(t); return opc.confirmar !== false; },
  };
  vm.createContext(caixa);
  for (const b of BLOCOS) vm.runInContext(b, caixa);
  const clicar = (dados) => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
  const enter = (id, valor) => { el(id).value = valor; el(id).ouvintes.keydown({ key: 'Enter', preventDefault() {} }); };
  const pilhaTxt = () => pilha.map((e) => (e.s ? e.s.etapa + ' ' + e.s.id + (e.s.pos ? ' ' + e.s.pos : '') : null));
  return { caixa, el, pedidos, clicar, enter, recargas, perguntas, rotas, location, sons, vibrou, pilha: pilhaTxt, ip: () => ip, voltarCelular: () => history.go(-1), avancarCelular: () => history.go(1) };
}
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

/* uma lista com dois produtos na A-01-01-01 e um na B-01-01-01 (e um sem posição) */
/* (07/12) a lista em grupos (a posição é o título do grupo; o fora do WMS, "Sem posição no WMS"): cada linha com a posição do grupo
   dela ('fora'), o SKU, o quanto separar e o bloco dela (depois de '<div class="linha') */
const porGrupo = (h) => h.split('<div class="grupo').slice(1).flatMap((g) => {
  const e = (/^(?: feito)?">📍 <span class="cod">([^<]+)<\/span><\/div>/.exec(g) || [, /^ fora-tit">Sem posição no WMS<\/div>/.test(g) ? 'fora' : '?'])[1];
  return g.split('<div class="linha').slice(1).map((b) => ({ e, b, sku: (/<div class="sku">SKU ([^<]+)<\/div>/.exec(b) || [])[1], q: (/<div class="qq" title="o que separar">([\d.]+)<\/div>/.exec(b) || [])[1] }));
});
const pos = (endereco, qtd, pegou, falta) => ({ endereco, qtd, pegou: pegou || 0, falta: falta || 0, resta: qtd - (pegou || 0) - (falta || 0) });
const LISTA = (o) => Object.assign({ id: 'L1', criada_em: '2026-12-05T13:00:00Z', quem: 'ana', mkt: 'ml', estado: 'aberta', aberta: true, a_pegar: 6,
  pedidos: [{ id: '9001', numero: '501', marketplace: 'ml' }, { id: '9002', numero: '502', marketplace: 'ml' }],
  linhas: [
    { chave: 'P1', sku: 'P1', descricao: 'Lixa 80', ean: '7891111111111', qtd: 3, pegar: [pos('A-01-01-01', 2), pos('B-01-01-01', 1)], sem_posicao: 0, img: 'https://img/p1.jpg', loc_bling: '', codigos: ['7890000000000'], caixa_codigos: [], skus_antes: ['P1-VELHO'] },   /* (o EAN do pedido não vem do catálogo: só a linha o conhece) */
    { chave: 'P2', sku: 'P2', descricao: 'Disco <b>', ean: '', qtd: 2, pegar: [pos('A-01-01-01', 2)], sem_posicao: 0, img: null, loc_bling: '', codigos: ['7895555555555'], caixa_codigos: [] },
    { chave: 'P3', sku: 'P3', descricao: 'Sem contar', ean: '', qtd: 1, pegar: [], sem_posicao: 1, img: null, loc_bling: 'PRATELEIRA 9', codigos: [], caixa_codigos: [] },
  ] }, o);
const semExtras = (l) => Object.assign({}, l, { linhas: l.linhas.map((ln) => { const c = Object.assign({}, ln); delete c.img; delete c.loc_bling; delete c.codigos; delete c.caixa_codigos; delete c.skus_antes; return c; }) });
const ver = (p) => { const c = new URL('http://x' + p.url).searchParams.get('codigo'); return /a-?01-?01-?01/i.test(c) ? { ok: true, endereco: { codigo: 'A-01-01-01' } } : /b-?01/i.test(c) ? { ok: true, endereco: { codigo: 'B-01-01-01' } } : { ok: true, endereco: null, codigo: c.toUpperCase() }; };

(async () => {
  /* ═══ A (2) — a rota serve a página ═══ */
  { const RS = require('../lib/checkout/rotas-galpao-separacao');
    const base = { prefixo: marca.PREFIXO, json: (res, st, c) => { res.st = st; res.corpo = c; }, readBody: async () => ({}), validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: '/tmp/nao-usado', empresaId: 'girassol',
      montarSeparacaoPorPedido: () => ({ pedidos: [] }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: { ok: false } }) };
    const pedir = async (ctx, quem) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(c) { this.c = c; } }; await RS.criar(ctx)({ headers: { cookie: quem } }, res, new URL('http://x' + marca.PREFIXO + '/separar'), 'GET'); return res; };
    let r = await pedir(Object.assign({}, base, { marca, souAdmin: (n) => n === 'chefe' }), 'ana');
    assert.deepStrictEqual([r.st, r.h['Content-Type'], r.h['Cache-Control'], r.c.includes('<h1>📦 Separar pela posição</h1>'), r.c.includes('/galpao-aprovar"')], [200, 'text/html; charset=utf-8', 'no-store', true, false]);
    r = await pedir(Object.assign({}, base, { marca, souAdmin: (n) => n === 'chefe' }), 'chefe');
    assert.ok(r.c.includes('/galpao-aprovar"'), 'o admin (pela regra da aprovação) vê o ✅ Aprovar');
    r = await pedir(base, 'ana');
    assert.deepStrictEqual([r.st, /^tela da separação: /.test(r.corpo.erro)], [500, true], 'sem a marca: 500 dito');
    r = await pedir(Object.assign({}, base, { marca }), '');
    assert.deepStrictEqual([r.st, r.corpo], [401, { ok: false, erro: 'precisa estar logado' }]); }

  /* ═══ B — as listas ═══ */
  let t = montar({ rotas: {
    '/separar-listas': () => ({ ok: true, listas: [{ id: 'L0', criada_em: '2026-12-05T12:00:00Z', quem: 'beto', mkt: null, estado: 'aberta', aberta: true, pedidos: 2, produtos: 3, a_pegar: 4, sobras: 1, sobra_levada: null },
      { id: 'LX', criada_em: '2026-12-04T12:00:00Z', quem: 'ana', mkt: 'shopee', estado: 'concluida', aberta: false, encerrada: true, fechada_por: 'ana', pedidos: 1, produtos: 1, a_pegar: 0, sobras: 0, sobra_levada: 'L0' },
      { id: 'LC', criada_em: '2026-12-04T11:00:00Z', quem: 'ana', mkt: 'tiktok', estado: 'cancelada', aberta: false, fechada_por: 'ana', pedidos: 4, produtos: 4, a_pegar: 0 },
      { id: 'LY', criada_em: '2026-12-04T10:00:00Z', quem: 'ana', mkt: 'ml', estado: 'concluida', aberta: false, fechada_por: 'beto', pedidos: 3, produtos: 2, a_pegar: 0 }] }),
    '/separacao-por-pedido': () => ({ ok: true, counts: { shopee: 1, ml: 2 }, total_flex: 1 }),
  } });
  await folga();
  assert.deepStrictEqual(t.pedidos.map((p) => p.caminho), ['/separacao-por-pedido', '/separar-carrinhos', '/separar-listas'], '(08/12: e os 🛒 carrinhos, pra escolha ao criar)');
  /* (06/12) o filtro em botões — o dono: "mais intuitivo, por botoes ao inves de dropdown … destaque pra todos no começo, logo depois
     FLEX e os demais" */
  const BT = (v, rot, n, cls, on, cor) => '<button type="button" class="' + cls + (on ? ' on' : '') + '" data-acao="mkt" data-mkt="' + v + '" aria-pressed="' + !!on + '"' + '>' +
    (cor ? '<span class="cdot" style="background:' + cor + '"></span>' : '') + rot + (n == null ? '' : ' <b>' + n + '</b>') + '</button>';
  assert.strictEqual(t.el('fMkt').innerHTML, BT('', 'Todos', 3, 'todos', true) + BT('flex', '⚡ FLEX', 1, 'flex') + BT('ml', 'ML', 2, 'mkt', false, '#ffe600') + BT('shopee', 'Shopee', 1, 'mkt', false, '#ee4d2d'),
    'o filtro: o Todos escolhido, o ⚡ FLEX e os marketplaces de hoje, com quantos pedidos');
  { const h = t.el('listas').innerHTML;
    assert.ok(h.includes('data-acao="abrir" data-id="L0"') && h.includes('Todos os marketplaces') && h.includes('<b>4</b> pra pegar') && h.includes('criada por beto'), 'a aberta, com o botão de abrir');
    /* (07/12) a fechada: o 👁️ Ver (o dono: "botaozinho "Ver" pra ver as listas encerradas?"); a aberta, o Abrir de sempre */
    assert.ok(h.includes('Fechadas (as mais novas)') && h.includes('encerrada por ana') && h.includes('<button type="button" data-acao="abrir" data-id="LX">👁️ Ver</button>') &&
      h.includes('<button type="button" data-acao="abrir" data-id="LY">👁️ Ver</button>') && h.includes('<button type="button" class="principal" data-acao="abrir" data-id="L0">Abrir</button>'), 'a fechada, com o Ver');
    /* (06/12) o que faltou da encerrada: na nova, de quantas veio; na encerrada, que foi pra outra */
    assert.ok(h.includes('<b>4</b> pra pegar · + o que faltou de 1 lista encerrada · criada por beto') && h.includes('encerrada por ana · o que faltou foi pra outra lista · criada por ana'), h);
    /* (06/12) a concluída (tudo saiu): a borda verde; a encerrada não */
    assert.ok(h.includes('<div class="uma fechada ok"><div class="dados"><div class="tit">✅ ') && h.includes('<span class="fim-ok">concluída</span> por beto') && (h.match(/ ok"/g) || []).length === 1, 'a concluída em verde, só ela');
    /* (06/12) a cancelada não aparece — o dono: "só polui, ja q nao da pra abrir nem ver mais nada dela" */
    assert.ok(!h.includes('TikTok') && !h.includes('cancelada') && !h.includes('4 pedido(s)') && (h.match(/<div class="uma/g) || []).length === 3, 'a cancelada, fora'); }
  /* (07/12) O 👁️ VER DA LISTA FECHADA — o dono: "Sem possibilidade de editar ou alterar, só ver mesmo o q foi separado nela, q horas,
     por quem, etc foi encerrada... E acho q dava pra diferenciar por cor tb a fechada da aberta" */
  { const L0 = LISTA().linhas, comPor = (p, quem, em) => Object.assign(p, { quem_pegou: quem, pegou_em: em });
    const FECH = LISTA({ id: 'LX', estado: 'concluida', aberta: false, encerrada: true, a_pegar: 0, fechada_em: '2026-12-05T18:40:00Z', fechada_por: 'beto', sobra_levada: 'L9',
      linhas: [Object.assign({}, L0[0], { pegar: [comPor(pos('A-01-01-01', 2, 2), ['ana', 'beto'], '2026-12-05T17:05:00Z'), Object.assign(comPor(pos('B-01-01-01', 3, 1, 1), ['ana'], '2026-12-05T16:20:00Z'), { por_caixa: 10 })] }),
        Object.assign({}, L0[1], { pegar: [pos('A-01-01-01', 2)] }), L0[2]] });
    const tv = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: FECH }) } });
    await folga();
    tv.clicar({ acao: 'abrir', id: 'LX' }); await folga();
    assert.deepStrictEqual([tv.pedidos[tv.pedidos.length - 1].url, tv.el('cartaLista').hidden, tv.el('bipe').hidden, tv.el('listaBts').hidden, tv.el('listaFechada').hidden, tv.location.hash],
      [marca.PREFIXO + '/separar-lista?id=LX', false, true, true, false, '#lista=LX'], 'abre só pra ver: sem o bipe, sem o Encerrar e o Cancelar');
    assert.ok(/^👁️ Só consulta · <b>⏹ Encerrada<\/b> em 05\/12, \d\d:40 por beto · <b>3<\/b> de 7 pegas das posições · o que faltou foi pra outra lista$/.test(tv.el('listaFechada').innerHTML), tv.el('listaFechada').innerHTML);
    const h = tv.el('linhas').innerHTML, dela = (sku, e) => h.slice(h.indexOf('<span class="cod">' + e + '</span>')).split('<div class="linha').find((x) => x.includes('SKU ' + sku + '<')) || '';
    assert.ok(/<div class="feito-ok">✅ separado por ana e beto · 05\/12, \d\d:05<\/div>/.test(dela('P1', 'A-01-01-01')) && !dela('P1', 'A-01-01-01').includes('<div class="pos">'), 'tudo separado dali: por quem e quando');
    assert.ok(/<div class="pos"> <span class="nt">não tinha 1<\/span><span class="nt">faltou 1<\/span><span class="por">separado por ana · 05\/12, \d\d:20<\/span><\/div>/.test(dela('P1', 'B-01-01-01')), dela('P1', 'B-01-01-01'));
    assert.ok(dela('P2', 'A-01-01-01').includes('<div class="pos"><span class="nt">faltou 2</span></div>') && !dela('P2', 'A-01-01-01').includes('separado'), 'nada saiu dali: o que faltou, sem quem');
    assert.ok(!h.includes('📦') && !h.includes('data-acao="contar"'), 'nada pra fazer: sem a caixa a abrir, sem o Cadastrar posição');
    /* o servidor de antes (sem quem nem quando): só o separado */
    vm.runInContext('mostrarLista(' + JSON.stringify(Object.assign({}, FECH, { linhas: [Object.assign({}, L0[0], { pegar: [pos('A-01-01-01', 2, 2)] })] })) + ')', tv.caixa);
    assert.ok(tv.el('linhas').innerHTML.includes('<div class="feito-ok">✅ separado</div>'));
    /* como fechou: a concluída (quem deu o último bipe) e a cancelada */
    const fim = (o) => vm.runInContext('fimDaLista(' + JSON.stringify(Object.assign({}, FECH, o)) + ')', tv.caixa).replace(/\d\d:40/, 'hh:40');
    assert.deepStrictEqual([fim({ encerrada: false, sobra_levada: null }), fim({ estado: 'cancelada', encerrada: false, fechada_por: null, sobra_levada: null, linhas: [] }), fim({ aberta: true })],
      ['👁️ Só consulta · <b><span class="fim-ok">✅ Concluída</span></b> em 05/12, hh:40 por beto · <b>3</b> de 7 pegas das posições', '👁️ Só consulta · <b>✖ Cancelada</b> em 05/12, hh:40', '']);
    assert.strictEqual(fim({ sobra_levada: null, linhas: [Object.assign({}, L0[0], { pegar: [pos('A-01-01-01', 2, 1)] })] }), '👁️ Só consulta · <b>⏹ Encerrada</b> em 05/12, hh:40 por beto · <b>1</b> de 2 pega das posições');
    /* volta e abre uma aberta: o Encerrar e o Cancelar de volta; quem separou, só na fechada */
    tv.rotas['/separar-lista'] = () => ({ ok: true, lista: LISTA({ linhas: [Object.assign({}, L0[0], { pegar: [comPor(pos('A-01-01-01', 2, 2), ['ana'], '2026-12-05T17:05:00Z'), comPor(pos('B-01-01-01', 3, 1), ['ana'], '2026-12-05T17:06:00Z')] })] }) });
    tv.clicar({ acao: 'voltar' }); await folga();
    tv.clicar({ acao: 'abrir', id: 'L1' }); await folga();
    assert.deepStrictEqual([tv.el('bipe').hidden, tv.el('listaBts').hidden, tv.el('listaFechada').hidden, tv.el('listaFechada').innerHTML, tv.el('linhas').innerHTML.includes('separado por')],
      [false, false, true, '', false], 'a aberta: como sempre');
    assert.ok(tv.el('linhas').innerHTML.includes('<div class="feito-ok">✅ separado</div>') && !tv.el('linhas').innerHTML.includes('faltou'), 'sem o "faltou" (ainda dá pra pegar)');
    /* a cor de cada uma: a aberta amarela, a encerrada apagada, a concluída verde (a concluída depois da encerrada: ela é as duas) */
    assert.ok(HTML.includes('  #listas .uma{border:2px solid var(--girassol);border-radius:10px;padding:10px 12px;margin:8px 0;background:#221c10}\n') &&
      HTML.indexOf('  #listas .uma.fechada{border:1px solid var(--linha);background:var(--noite)}\n') > 0 &&
      HTML.indexOf('  #listas .uma.ok{border:2px solid var(--confere);background:#0d1f17}\n') > HTML.indexOf('  #listas .uma.fechada{'), 'as cores'); }
  /* (06/12) O ANDAMENTO DA LISTA ABERTA — o dono: "mostrar o andamento, tipo o quanto ja pegou. Assim quem ta d fora acompanhando
     consegue ter noção se falta mto ou pouco do total": a barra e as pegas do total (as pegas + as que faltam pegar); a fechada e o
     servidor de antes (sem as pegas) não têm; a lista sem nada das posições (tudo fora do WMS) também não */
  { const and = (l) => vm.runInContext('htmlDasListas(' + JSON.stringify([Object.assign({ id: 'A1', criada_em: '2026-12-06T22:07:00Z', quem: 'ana', mkt: 'ml', estado: 'aberta', aberta: true, pedidos: 6, produtos: 12 }, l)]) + ')', t.caixa);
    const barra = (h) => { const m = /<div class="andamento" title="peças pegas das posições"><div class="barra"><span style="width:(\d+)%"><\/span><\/div><span>(.*?)<\/span><\/div>/.exec(h); return m ? m[1] + '% ' + m[2] : null; };
    assert.strictEqual(barra(and({ a_pegar: 33, pegou: 12 })), '27% <b>12</b> de 45 pegas', '12 de 45');
    assert.ok(and({ a_pegar: 33, pegou: 12 }).includes(' · criada por ana</div><div class="andamento"'), 'embaixo do texto da lista, ao lado do Abrir');
    assert.deepStrictEqual([barra(and({ a_pegar: 9, pegou: 0 })), barra(and({ a_pegar: 2, pegou: 1 })), barra(and({ a_pegar: 0, pegou: 7 }))], ['0% <b>0</b> de 9 pegas', '33% <b>1</b> de 3 pega', '100% <b>7</b> de 7 pegas'], 'nenhuma, uma, todas');
    assert.deepStrictEqual([and({ a_pegar: 5 }), and({ a_pegar: 0, pegou: 0 }), and({ a_pegar: 0, pegou: 9, aberta: false, estado: 'concluida' })].map((h) => h.includes('andamento')), [false, false, false], 'sem as pegas, sem nada das posições, a fechada: sem a barra');
    assert.ok(HTML.includes('  .uma .dados{min-width:0;flex:1 1 auto}\n') && HTML.includes('  .uma .barra>span{display:block;height:100%;background:var(--confere)}\n'), 'a barra: a largura do texto da lista, o verde do separado'); }
  /* (06/12) e não toma o lugar das fechadas: as 8 mais novas são as 8 que não foram canceladas */
  { const fech = (i, estado) => ({ id: 'F' + i, criada_em: '2026-12-0' + (i < 9 ? 4 : 3) + 'T' + String(10 + (i % 10)).padStart(2, '0') + ':00:00Z', quem: 'ana', mkt: 'q' + i, estado, aberta: false, fechada_por: 'ana', pedidos: 1, produtos: 1, a_pegar: 0 });
    const t2 = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => fech(i, 'cancelada')).concat([9, 10, 11, 12, 13, 14, 15, 16, 17].map((i) => fech(i, 'concluida'))) }),
      '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    const h = t2.el('listas').innerHTML;
    assert.deepStrictEqual([...h.matchAll(/ · (q\d+)<\/div>/g)].map((m) => m[1]), ['q9', 'q10', 'q11', 'q12', 'q13', 'q14', 'q15', 'q16'], 'as 8 fechadas, sem as canceladas');
    assert.ok(h.includes('<div class="vazio">Nenhuma lista aberta.</div>'), h);
    const t3 = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [fech(1, 'cancelada')] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    assert.strictEqual(t3.el('listas').innerHTML, '<div class="vazio">Nenhuma lista aberta.</div>', 'só canceladas: nenhuma aberta, e nada mais'); }
  /* (06/12) o filtro em botões, por inteiro */
  { const r = { ok: true, counts: { zeta: 1, outro: 2, magalu: 0, shopee: 3, ml: 4, madeira: 1, tiktok: 2 }, total_flex: 0 };
    const t2 = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => r } });
    await folga();
    /* a ordem do checkout (o de fora dela no fim); o de zero não aparece; o que não é das lojas (a venda direta do Bling e o resto) é "Outro" (como no 🛒 Checkout Offline e no app de Expedição); sem FLEX hoje, (07/12) nem o botão dele — o dono: "se FLEX tá zerado, pq aparece o botão dele. Não deveria estar oculto?" */
    assert.strictEqual(t2.el('fMkt').innerHTML, BT('', 'Todos', 13, 'todos', true) + BT('ml', 'ML', 4, 'mkt', false, '#ffe600') +
      BT('shopee', 'Shopee', 3, 'mkt', false, '#ee4d2d') + BT('tiktok', 'TikTok', 2, 'mkt', false, '#69c9d0') + BT('madeira', 'Madeira', 1, 'mkt', false, '#ff7a18') +
      BT('outro', 'Outro', 2, 'mkt', false, '#94a3b8') + BT('zeta', 'zeta', 1, 'mkt', false, '#94a3b8'), 'a ordem, o sem loja, sem o FLEX de zero');
    /* o ⚡ FLEX escolhido vai no criar; o escolhido que sumiu da separação de hoje volta pro Todos, à vista */
    r.total_flex = 2;
    vm.runInContext('carregarMkts()', t2.caixa); await folga();
    t2.clicar({ acao: 'mkt', mkt: 'flex' });
    assert.ok(t2.el('fMkt').innerHTML.startsWith(BT('', 'Todos', 13, 'todos') + BT('flex', '⚡ FLEX', 2, 'flex', true)), 'o FLEX aceso');
    t2.rotas['/separar-criar'] = () => ({ _st: 409, ok: false, vazio: true, erro: 'nada' });
    t2.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual(t2.pedidos[t2.pedidos.length - 1].corpo, { mkt: 'flex' }, 'criar com o FLEX');
    r.total_flex = 0;
    vm.runInContext('carregarMkts()', t2.caixa); await folga();
    assert.ok(t2.el('fMkt').innerHTML.startsWith(BT('', 'Todos', 13, 'todos', true) + BT('ml', 'ML', 4, 'mkt', false, '#ffe600')) && !t2.el('fMkt').innerHTML.includes('data-mkt="flex"'), 'o FLEX sumiu: o Todos, e o botão dele some');
    t2.clicar({ acao: 'mkt', mkt: 'madeira' });
    r.counts.madeira = 0;
    vm.runInContext('carregarMkts()', t2.caixa); await folga();
    assert.ok(t2.el('fMkt').innerHTML.startsWith(BT('', 'Todos', 12, 'todos', true)) && !t2.el('fMkt').innerHTML.includes('data-mkt="madeira"'), 'a Madeira sumiu: o Todos');
    t2.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual(t2.pedidos[t2.pedidos.length - 1].corpo, { mkt: '' }, 'e o criar vai com todos');
    /* a leitura que falha: fica a de antes, com o escolhido */
    t2.clicar({ acao: 'mkt', mkt: 'tiktok' });
    t2.rotas['/separacao-por-pedido'] = () => 'sem-rede';
    vm.runInContext('carregarMkts()', t2.caixa); await folga();
    assert.ok(t2.el('fMkt').innerHTML.includes(BT('tiktok', 'TikTok', 2, 'mkt', true, '#69c9d0')), 'sem rede: os botões de antes, o TikTok aceso');
    /* a primeira leitura que falha: só o Todos, sem número */
    const t3 = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => 'sem-rede' } });
    await folga();
    assert.strictEqual(t3.el('fMkt').innerHTML, BT('', 'Todos', null, 'todos', true), 'sem os números: só o Todos');
    /* o título da lista: o FLEX e o Outro pelo nome */
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ mkt: 'flex' })) + ')', t3.caixa);
    assert.ok(t3.el('listaTit').textContent.endsWith(' · ⚡ FLEX'), t3.el('listaTit').textContent);
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ mkt: 'outro' })) + ')', t3.caixa);
    assert.ok(t3.el('listaTit').textContent.endsWith(' · Outro'), t3.el('listaTit').textContent); }
  /* criar: nada pra separar */
  t.rotas['/separar-criar'] = () => ({ _st: 409, ok: false, vazio: true, erro: 'os pedidos da fila já estão em outra lista' });
  t.clicar({ acao: 'mkt', mkt: 'ml' });
  assert.strictEqual(t.el('fMkt').innerHTML, BT('', 'Todos', 3, 'todos') + BT('flex', '⚡ FLEX', 1, 'flex') + BT('ml', 'ML', 2, 'mkt', true, '#ffe600') + BT('shopee', 'Shopee', 1, 'mkt', false, '#ee4d2d'), 'o ML aceso, o Todos não');
  t.clicar({ acao: 'criar' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo, t.el('msgListas').textContent, t.el('msgListas').className, t.el('cartaLista').hidden], [{ mkt: 'ml' }, 'os pedidos da fila já estão em outra lista', 'msg alerta', true]);
  /* criar: a lista abre — a INTEIRA, da rota dela (a resposta de criar é o resumo, sem a foto e o local do Bling — Codex #1141) */
  t.rotas['/separar-criar'] = () => ({ ok: true, lista: semExtras(LISTA()) });
  t.rotas['/separar-lista'] = () => ({ ok: true, lista: LISTA() });
  t.clicar({ acao: 'criar' }); await folga();
  assert.strictEqual(t.pedidos[t.pedidos.length - 1].url, marca.PREFIXO + '/separar-lista?id=L1', 'depois de criar, a lista inteira');
  assert.deepStrictEqual([t.el('cartaLista').hidden, t.el('cartaListas').hidden, t.el('bipe').hidden, t.location.hash, t.el('fPos').focos > 0], [false, true, false, '#lista=L1', true], 'a lista aberta, pronta pra bipar a posição');
  /* (07/12) os números dos pedidos no rodapé — o dono: "e se eu tiver 60 pedidos no dia, 100 pedidos? vai bugar tumultuar tudo ali a
     parte de cima … deixa esses informes de toda relação de pedidos, no rodapé da lista, em último lá embaixão" */
  assert.deepStrictEqual([t.el('listaSub').textContent, t.el('listaPedidos').textContent], ['2 pedido(s) · criada por ana', 'Pedidos desta lista (2): 501, 502']);
  assert.ok(HTML.indexOf('id="listaPedidos"') > HTML.indexOf('data-acao="cancelar">✖ Cancelar lista</button>') && HTML.indexOf('id="listaPedidos"') < HTML.indexOf('<!-- (06/12) a lista que terminou'), 'no rodapé: depois do Encerrar e do Cancelar');
  vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ sobras: [{ id: 'LE', criada_em: '2026-12-04T19:30:00Z', quem: 'beto' }] })) + ')', t.caixa);
  assert.ok(/^2 pedido\(s\) · criada por ana · \+ o que faltou da lista de \d\d\/12, \d\d:30$/.test(t.el('listaSub').textContent), '(06/12) ' + t.el('listaSub').textContent);
  vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ pedidos: [] })) + ')', t.caixa);
  assert.strictEqual(t.el('listaPedidos').textContent, '', 'sem pedido: nada no rodapé');
  vm.runInContext('mostrarLista(' + JSON.stringify(LISTA()) + ')', t.caixa);
  { const h = t.el('linhas').innerHTML;
    /* (06/12, o dono: "Faz ficar separação por ordem de posição. Todos primeiro de uma mesma posição, aí entra a próxima") por posição,
       na ordem de andar: a A-01 com o P1 e o P2, depois a B-01 com o P1; o que ficou fora do WMS no fim */
    const linhas = porGrupo(h).map((x) => x.sku + ' ' + x.q + ' ' + x.e);
    assert.deepStrictEqual(linhas, ['P1 2 A-01-01-01', 'P2 2 A-01-01-01', 'P1 1 B-01-01-01', 'P3 1 fora'], 'por posição, e o fora do WMS no fim');
    /* (07/12, o dono, com o desenho dele: "agora há uma coluna de Separar e outra de Bipado") as colunas em cima; a posição, o título
       do grupo dos produtos dela (uma vez só); o fora do WMS, o grupo "Sem posição no WMS" */
    assert.ok(h.startsWith('<div class="colunas"><span>Produto</span><span>Separar</span><span>Bipado</span></div><div class="grupo">📍 <span class="cod">A-01-01-01</span></div><div class="linha'), h.slice(0, 200));
    assert.deepStrictEqual([(h.match(/<div class="grupo/g) || []).length, (h.match(/A-01-01-01/g) || []).length, (h.match(/<div class="colunas">/g) || []).length], [3, 1, 1], 'um grupo por posição e o do fora do WMS; a posição uma vez; as colunas uma vez');
    /* (06/12, o dono: "tá repetindo o número … e embaixo tirar X … a localização … à direita embaixo da quantidade. SKU numa linha,
       EAN noutra") o nome; o SKU e o quadrado; o EAN e a posição — sem o "tirar N" embaixo */
    assert.ok(h.includes('<div class="nome">Lixa 80</div><div class="sku">SKU P1</div><div class="qq" title="o que separar">2</div><div class="ean">EAN 7891111111111</div></div>') && !/tirar <b>/.test(h), 'a linha: o nome, o SKU e o quanto, o EAN (a posição está no grupo)');
    assert.ok(h.includes('url(&quot;https://img/p1.jpg&quot;)') && h.includes('Disco &lt;b&gt;') && h.includes('⚠️ 1 unidade sem posição · no Bling: <b>PRATELEIRA 9</b>'), 'a foto, o nome escapado e o que ficou sem posição com o local do Bling');
    assert.strictEqual(vm.runInContext('htmlDasLinhas(' + JSON.stringify(LISTA({ linhas: [] })) + ')', t.caixa), '<div class="vazio">Lista sem produtos.</div>', 'sem produtos: sem as colunas'); }
  /* (06/12) O JÁ SEPARADO DE CADA POSIÇÃO — o dono: "Se uma separação ficar pela metade, é legal q nesta primeira tela ja mostre o qto
     ja tem separado. por exemplo o 0/5 … o 5 da qtdade total pra separar laranja embaixo da imagem … e à direita outro quadrinho com
     o quanto ja separou": o quadrinho ✓ N (verde quando tem; o da posição toda pega, cheio), o total embaixo da foto; o fora do WMS
     sem ele (a lista não sabe); o texto de baixo sem o ✓ N e o "falta N" de antes (o quadrinho diz) */
  { vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 1), pos('B-01-01-01', 3, 2, 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) + ')', t.caixa);
    const gr = porGrupo(t.el('linhas').innerHTML), linhas = gr.map((x) => x.b);
    const pg = (b) => { const m = /<div class="pg( tem)?" title="já bipado">(\d+)<\/div>/.exec(b); return m ? m[2] + (m[1] ? ' tem' : '') : null; };
    assert.deepStrictEqual(gr.map((x) => x.sku + ' ' + pg(x.b) + ' ' + x.e), ['P1 1 tem A-01-01-01', 'P2 0 A-01-01-01', 'P1 2 tem B-01-01-01', 'P3 null fora'], 'o bipado de cada posição; o fora do WMS sem (a coluna vazia, nunca um 0 inventado)');
    assert.ok(!/<div class="pos">[^]*?✓/.test(t.el('linhas').innerHTML) && !t.el('linhas').innerHTML.includes('falta') && linhas[2].includes('<div class="pos"> <span class="nt">não tinha 1</span></div>'), 'embaixo, só o "não tinha" (e a 📦 caixa): ' + linhas[2]);
    assert.ok(linhas[0].startsWith('"><div class="foto" style="background-image:url(&quot;https://img/p1.jpg&quot;)"></div><div class="pg tem" title="já bipado">1</div><div class="nome">'), linhas[0].slice(0, 200));
    /* (07/12) as colunas: o Separar e o Bipado com a largura das colunas do título; no celular, o nome em cima, na largura toda */
    assert.ok(HTML.includes('  .linha,.colunas{display:grid;grid-template-columns:56px minmax(0,1fr) 72px 72px;column-gap:12px}\n  .linha{grid-template-areas:"f n q g" "f s q g" "f e q g";') &&
      HTML.includes('    .linha,.colunas{grid-template-columns:44px minmax(0,1fr) 48px 48px;column-gap:7px}\n    .linha{grid-template-areas:"n n n n" "f s q g" "f e q g"}\n') &&
      HTML.includes('  .linha .qq{grid-area:q;justify-self:stretch;') && HTML.includes('  .linha .pg{grid-area:g;justify-self:stretch;') &&
      HTML.includes('  .linha .pg.tem{border-color:var(--confere);color:var(--confere)}\n  .linha.ok .pg{background:var(--confere);border-color:var(--confere);color:#0b2414}\n'), 'o Separar e o Bipado nas colunas (verde quando tem; cheio na posição toda pega)');
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA()) + ')', t.caixa); }

  /* (06/12) a ordem por posição, mesmo com os produtos fora dela (a lista ordena o produto pela 1ª posição dele): a A-05 do Q2, a
     B-02 do Q1, a C-01 do Q2 — e as próximas posições, na mesma ordem */
  { const LO = LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { chave: 'Q1', sku: 'Q1', qtd: 1, pegar: [pos('B-02-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { chave: 'Q2', sku: 'Q2', qtd: 3, pegar: [pos('C-01-01-01', 2), pos('A-05-01-01', 1)] })] });
    const to = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LO }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    assert.deepStrictEqual(porGrupo(to.el('linhas').innerHTML).map((x) => x.sku + ' ' + x.e), ['Q2 A-05-01-01', 'Q1 B-02-01-01', 'Q2 C-01-01-01']);
    assert.strictEqual(JSON.stringify(vm.runInContext('proximas()', to.caixa)), '["A-05-01-01","B-02-01-01","C-01-01-01"]', 'as próximas, na ordem das posições'); }

  /* (06/12, o dono: "quando eu bato no voltar do Android … não tem como só voltar 1 etapa? … desfazer a seleção de um botão ou
     card") O VOLTAR DO CELULAR: uma etapa de cada vez — da posição pra lista, da lista pras listas */
  { const tv = montar({ hash: '#lista=L1', rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/localizacao-ver': ver } });
    await folga();
    assert.deepStrictEqual([tv.pilha(), tv.ip(), tv.location.hash], [[null, 'lista L1'], 1, '#lista=L1'], 'aberta pelo #lista=: a entrada da tela é a das listas, e a lista o passo seguinte');
    tv.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([tv.pilha(), tv.ip()], [[null, 'lista L1', 'pos L1 A-01-01-01'], 2], 'a posição: mais um passo');
    tv.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([tv.pilha(), tv.ip()], [[null, 'lista L1', 'pos L1 B-01-01-01'], 2], 'outra posição: no lugar da de antes');
    tv.enter('fPos', 'Z-99-99-99'); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tv.caixa), tv.ip()], [null, 1], 'a etiqueta que não é de posição: o passo da posição sai');
    tv.enter('fPos', 'B-01-01-01'); await folga();
    tv.voltarCelular(); await folga();
    assert.deepStrictEqual([tv.el('cartaLista').hidden, tv.el('aqui').hidden, vm.runInContext('posAtual', tv.caixa), tv.el('fPos').value, tv.ip()], [false, true, null, '', 1], 'o voltar: só a posição sai (a lista fica)');
    tv.voltarCelular(); await folga();
    assert.deepStrictEqual([tv.el('cartaLista').hidden, tv.el('cartaListas').hidden, tv.ip(), tv.location.hash], [true, false, 0, ''], 'o voltar de novo: as listas');
    /* o ← Listas da tela, com a posição: o histórico volta junto (o voltar seguinte sai da tela, não cai numa etapa que já foi) */
    vm.runInContext('abrirLista("L1")', tv.caixa); await folga();
    tv.enter('fPos', 'A-01-01-01'); await folga();
    tv.clicar({ acao: 'voltar' }); await folga();
    assert.deepStrictEqual([tv.el('cartaListas').hidden, tv.ip(), tv.el('cartaLista').hidden], [false, 0, true], 'o ← Listas: o histórico na entrada da tela');
    /* a posição que acabou (tudo separado dela): o passo dela sai */
    vm.runInContext('abrirLista("L1")', tv.caixa); await folga();
    tv.enter('fPos', 'B-01-01-01'); await folga();
    tv.rotas['/separar-bipar'] = () => ({ ok: true, separado: 1, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2), pos('B-01-01-01', 1, 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });
    tv.rotas['/separar-lista'] = () => ({ ok: true, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2), pos('B-01-01-01', 1, 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });   /* (06/12: o servidor, depois do bipe — a etiqueta confere por ela) */
    tv.enter('fProd', 'p1'); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tv.caixa), tv.ip(), tv.el('msgBipe').textContent], [null, 1, '✓ Separou 1 × P1 de B-01-01-01 · próxima posição: A-01-01-01'], 'a posição acabou: o passo dela sai (e o aviso fica)');
    /* da posição, bipar uma que a lista não manda mais: o passo da posição sai */
    tv.enter('fPos', 'A-01-01-01'); await folga();
    tv.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tv.caixa), tv.ip(), tv.el('msgBipe').textContent], [null, 1, 'A lista não manda separar nada de B-01-01-01 — as próximas: A-01-01-01'], 'a posição sem nada: o passo dela sai');
    /* a trava (o bipe sem resposta): o voltar não sai da posição dele — a etapa volta */
    tv.enter('fPos', 'A-01-01-01'); await folga();
    tv.rotas['/separar-bipar'] = () => 'sem-rede';
    tv.enter('fProd', 'p2'); tv.enter('fProd', 'p2'); await folga();
    tv.voltarCelular(); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tv.caixa), tv.ip(), /^⚠️ Antes de seguir: 2 × P2 de A-01-01-01/.test(tv.el('msgBipe').textContent), tv.el('cartaLista').hidden], ['A-01-01-01', 2, true, false], 'a trava: a etapa volta');
    /* o pedido no ar: também */
    let solta; tv.rotas['/separar-bipar'] = () => new Promise((ok) => { solta = () => ok({ ok: true, separado: 2, lista: semExtras(LISTA()) }); });
    tv.clicar({ acao: 'tirar', i: '1' }); await folga();
    tv.voltarCelular(); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tv.caixa), tv.ip(), tv.el('msgBipe').textContent], ['A-01-01-01', 2, 'espere a resposta — depois volte'], 'o pedido no ar: a etapa volta');
    solta(); await folga();
    /* a lista concluída: o voltar fecha o aviso e vai pras listas */
    vm.runInContext('mostrarConcluida(' + JSON.stringify(LISTA({ estado: 'concluida', aberta: false })) + '); limparBipe()', tv.caixa); await folga();
    tv.voltarCelular(); await folga();
    assert.deepStrictEqual([tv.el('concluida').hidden, tv.el('cartaListas').hidden, tv.ip()], [true, false, 0], 'o aviso de concluída: o voltar vai pras listas');
    /* (Codex #1153) o avançar do navegador reabrindo a lista, e o voltar antes da resposta: a lista não abre */
    { let solta; tv.rotas['/separar-lista'] = () => new Promise((ok) => { solta = () => ok({ ok: true, lista: LISTA() }); });
      tv.avancarCelular(); await folga();
      tv.voltarCelular(); await folga();
      solta(); await folga();
      assert.deepStrictEqual([tv.el('cartaListas').hidden, tv.el('cartaLista').hidden, tv.ip(), tv.el('msgListas').textContent], [false, true, 0, ''], 'o voltar antes da resposta: a lista não abre'); }
    /* a lista que não abre no avançar: o passo dela sai */
    tv.rotas['/separar-lista'] = () => ({ _st: 404, ok: false, erro: 'lista não encontrada' });
    tv.avancarCelular(); await folga();
    assert.deepStrictEqual([tv.el('cartaListas').hidden, tv.ip(), /^Não abriu: /.test(tv.el('msgListas').textContent)], [false, 0, true], 'não abriu: o passo dela sai'); }
  /* (Codex #1153/#1154) a página recarregada no meio, com os passos que o navegador guardou: segue deles, sem passo a mais */
  { const P = marca.PREFIXO + '/separar', rotas = { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: LISTA() }) };
    const ini = [{ s: null, u: P }, { s: { etapa: 'lista', id: 'L1' }, u: P + '#lista=L1' }];
    const t1 = montar({ hash: '#lista=L1', historico: ini, rotas });
    await folga();
    assert.deepStrictEqual([t1.el('cartaLista').hidden, t1.pilha(), t1.ip()], [false, [null, 'lista L1'], 1], 'recarregada na lista: o mesmo passo');
    const t2 = montar({ hash: '#lista=L1', historico: ini.concat([{ s: { etapa: 'pos', id: 'L1', pos: 'A-01-01-01' }, u: P + '#lista=L1' }]), rotas });
    await folga();
    assert.deepStrictEqual([t2.el('cartaLista').hidden, t2.ip(), vm.runInContext('posAtual', t2.caixa)], [false, 1, null], 'recarregada na posição: a lista abre, e o passo da posição sai');
    t2.voltarCelular(); await folga();
    assert.deepStrictEqual([t2.el('cartaListas').hidden, t2.ip()], [false, 0], 'e o voltar vai pras listas (não pra lista de novo)');
    /* (Codex #1153, 2ª) recarregada na lista, e o voltar antes de ela abrir: as listas carregam (a lista não abre depois) */
    let solta; const t3 = montar({ hash: '#lista=L1', historico: ini, rotas: Object.assign({}, rotas, { '/separar-lista': () => new Promise((ok) => { solta = () => ok({ ok: true, lista: LISTA() }); }) }) });
    await folga();
    t3.voltarCelular(); await folga();
    solta(); await folga();
    assert.deepStrictEqual([t3.pedidos.some((p) => p.caminho === '/separar-listas'), t3.el('cartaListas').hidden, t3.el('cartaLista').hidden, t3.el('msgListas').textContent, t3.ip()], [true, false, true, '', 0], 'as listas carregam, e a lista não abre'); }

  /* ═══ C — o bipe ═══ */
  /* (06/12) os campos de bipar não chamam o teclado do celular: o foco da tela fica sem ele; o toque da pessoa (não o mouse) pede */
  for (const id of ['fPos', 'fProd']) {
    const c = t.el(id);
    assert.strictEqual(c.getAttribute('inputmode'), 'none', id + ': sem o teclado no foco da tela');
    c.ouvintes.pointerdown({ pointerType: 'mouse' });
    assert.strictEqual(c.getAttribute('inputmode'), 'none', id + ': o mouse não pede teclado');
    t.caixa.document.activeElement = c; const f0 = c.focos;
    c.ouvintes.pointerdown({ pointerType: 'touch' });
    assert.deepStrictEqual([c.getAttribute('inputmode'), c.saidas, c.focos - f0], ['text', 1, 1], id + ': o toque pede o teclado (solta e pega o foco de novo)');
    c.ouvintes.blur();
    assert.strictEqual(c.getAttribute('inputmode'), 'none', id + ': saiu do campo, o teclado volta a não subir sozinho');
    t.caixa.document.activeElement = null;
  }
  t.rotas['/localizacao-ver'] = ver;
  /* (06/12, o dono: "as 2 câmeras estão verdes, deixa só a da vez verde") o 📷 da vez: o da posição até ela ser conferida */
  assert.strictEqual(t.el('bipe').getAttribute('data-vez'), 'pos', 'a vez da posição');
  t.enter('fPos', 'Z-99-99-99'); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('campoProd').hidden, t.el('bipe').getAttribute('data-vez')], ['Z-99-99-99 não está cadastrado — confira a etiqueta', true, 'pos']);
  t.enter('fPos', 'loc-a010101'); await folga();
  assert.deepStrictEqual([t.el('fPos').value, t.el('aqui').hidden, t.el('campoProd').hidden, t.el('fProd').focos > 0, t.el('bipe').getAttribute('data-vez')], ['A-01-01-01', false, false, true, 'prod'], 'a posição que o servidor disse; a vez do produto');
  assert.ok(HTML.includes('<div class="bipe" id="bipe" data-vez="pos">') && HTML.includes('  #bipe button.bt-cam{border-color:var(--linha)}') && HTML.includes('  #bipe[data-vez="pos"] #fPos+button.bt-cam,#bipe[data-vez="prod"] #fProd+button.bt-cam,#bipe[data-vez="solta"] #fSolta+button.bt-cam{border-color:var(--confere)}'), 'o 📷 verde é só o do campo da vez');
  { const h = t.el('aqui').innerHTML;
    assert.ok(h.includes('📍 A-01-01-01 — separar daqui:') && (h.match(/<button type="button" class="nt-bt" data-acao="nao-tem" data-i="\d" title="Não tem aqui" aria-label="Não tem aqui">!<\/button>/g) || []).length === 2 && !h.includes('>Não tem aqui<'), 'os dois produtos dela, cada um com o ! (o "não tem aqui", pequeno)');
    /* (06/12) como o item da conferência do checkout: o 0/2 grande do lado da foto e o ×2 (laranja, mais de 1) do lado do SKU */
    assert.ok(h.includes('<div class="prod"><div class="foto" style="background-image:url(&quot;https://img/p1.jpg&quot;)"></div><div class="cnt" title="bipados / o que a lista manda separar daqui"><span>0</span>/2</div><div class="dados"><div class="nome">Lixa 80</div><div class="ids">SKU P1 <span class="sqtd sqtd-mais">×2</span> · EAN&nbsp;7891111111111</div></div>'), h.slice(0, 700));
    assert.ok(!h.includes('data-acao="escolher"') && !h.includes('data-acao="tirar"') && !HTML.includes('id="fQtd"') && !HTML.includes('id="confirma"'), 'sem o "É este", sem o ✓ Separar antes de bipar e sem a quantidade digitada'); }
  /* (Codex #1141) a etiqueta nova recusada: a posição de antes deixa de valer — o produto bipado depois não vai pra ela */
  t.enter('fPos', 'Z-99-99-99'); await folga();
  assert.deepStrictEqual([t.el('campoProd').hidden, t.el('aqui').hidden, vm.runInContext('posAtual', t.caixa)], [true, true, null], 'a de antes não vale mais (nem por trás do campo)');
  t.enter('fProd', '7891111111111'); await folga();
  assert.deepStrictEqual([vm.runInContext('JSON.stringify(bipados)', t.caixa), t.pedidos.filter((p) => p.caminho === '/separar-bipar').length], ['{}', 0], 'sem posição valendo, nada conta');
  /* a resposta velha não vale: bipou A, depois B, e a de A chegou por último */
  { let soltarA;
    t.rotas['/localizacao-ver'] = (p) => (/a-?01/i.test(p.url) ? new Promise((ok) => { soltarA = () => ok(ver(p)); }) : ver(p));
    t.enter('fPos', 'A-01-01-01'); await folga();
    t.enter('fPos', 'B-01-01-01'); await folga();
    soltarA(); await folga();
    assert.strictEqual(t.el('aqui').innerHTML.includes('📍 B-01-01-01'), true, 'vale a última etiqueta bipada');
    t.rotas['/localizacao-ver'] = ver; }
  t.enter('fPos', 'A-01-01-01'); await folga();
  /* o código que não é de nenhum produto da posição: não conta (nada de "É este") */
  t.enter('fProd', '7899999999999'); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('msgBipe').className, vm.runInContext('JSON.stringify(bipados)', t.caixa), t.el('fProd').value],
    ['7899999999999 não é de nenhum produto desta posição — confira o produto (nada foi contado)', 'msg erro', '{}', ''], 'não conta, e o campo fica pronto pro próximo');
  /* (a guarda da saída) mais do que a lista manda tirar ali nunca vai — nem que os bipados passem por um caminho que a tela não tem */
  vm.runInContext('escolher(daPosicao(posAtual)[0]); escolhido.q = 3; tirar();', t.caixa); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.pedidos.filter((p) => p.caminho === '/separar-bipar').length], ['nesta posição a lista manda separar 2 — não 3', 0]);
  vm.runInContext('escolhido = null; envio = null;', t.caixa);
  /* um código do catálogo (a lista inteira traz os do produto): conta uma peça — e a peça não sai antes do último */
  t.enter('fProd', '7895555555555'); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('msgBipe').className, t.pedidos.filter((p) => p.caminho === '/separar-bipar').length, t.el('fProd').value], ['✓ P2: 1 de 2', 'msg ok', 0, ''], 'uma peça; nada sai ainda');
  assert.ok(t.el('aqui').innerHTML.includes('<div class="prod"><div class="foto vazia"></div><div class="cnt" title="bipados / o que a lista manda separar daqui"><span>1</span>/2</div>'), 'o P2: 1/2');
  /* o último bipe (o SKU digitado, sem diferença de caixa): sai sozinho — o produto errado, o servidor recusa: os bipados zeram */
  t.rotas['/separar-bipar'] = () => ({ _st: 400, ok: false, lido_errado: true, erro: 'o que foi bipado (p2) não é P2 — confira o produto (nada foi separado)' });
  t.enter('fProd', 'p2'); await folga();
  { const c = t.pedidos[t.pedidos.length - 1].corpo;
    assert.deepStrictEqual([c.id, c.endereco, c.sku, c.lido, c.qtd, /^sep-[a-z0-9]+-[a-z0-9]+$/.test(c.envio), 'tirar' in c], ['L1', 'A-01-01-01', 'P2', 'p2', 2, true, false], 'as 2, com o último código lido'); }
  assert.deepStrictEqual([/^Não separou: o que foi bipado .* — bipe as peças de novo$/.test(t.el('msgBipe').textContent), t.el('aqui').innerHTML.includes('<div class="prod"><div class="foto vazia"></div><div class="cnt" title="bipados / o que a lista manda separar daqui"><span>0</span>/2</div>') && t.el('aqui').innerHTML.includes('<button type="button" class="nt-bt" data-acao="nao-tem" data-i="1" title="Não tem aqui" aria-label="Não tem aqui">!</button>')], [true, true], 'não separou: os bipados zeram');
  /* o EAN da linha; sem resposta — o MESMO código de novo, pelo ↻ Enviar de novo (bipar de novo não conta: diz) */
  t.enter('fProd', '7891111111111'); await folga();
  t.rotas['/separar-bipar'] = () => 'sem-rede';
  t.enter('fProd', '7891111111111'); await folga();
  const envio1 = t.pedidos[t.pedidos.length - 1].corpo.envio;
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo.qtd, t.el('msgBipe').textContent], [2, 'sem resposta do servidor (a internet caiu?) — tente de novo (toque em ↻ Enviar de novo: não separa duas vezes)']);
  assert.ok(t.el('aqui').innerHTML.includes('<button type="button" class="principal" data-acao="tirar" data-i="0">↻ Enviar de novo</button>') && t.el('aqui').innerHTML.includes('<div class="prod cheio"><div class="foto" style="background-image:url(&quot;https://img/p1.jpg&quot;)"></div><div class="cnt" title="bipados / o que a lista manda separar daqui"><span class="b">2</span>/2</div>'), 'o ↻ Enviar de novo; todo bipado: o 2/2 e a borda do sem confirmação');
  /* (06/12, o dono: "o card tá verde, o estoquista vai pensar que tá tudo OK") o que ficou sem resposta diz no card o que fazer; o
     produto que só falta bipar, não */
  assert.deepStrictEqual([t.el('aqui').innerHTML.split('<div class="nconf">⚠️ Não confirmou — toque em ↻ Enviar de novo (não separa duas vezes)</div>').length, t.el('aqui').innerHTML.split('class="nconf"').length], [2, 2], 'o aviso no card do P1, só nele');
  { const n = t.pedidos.length;
    t.enter('fProd', 'P1'); await folga();
    assert.deepStrictEqual([t.pedidos.length, t.el('msgBipe').textContent], [n, 'o bipe de P1 aqui ficou sem resposta — toque em ↻ Enviar de novo (vai o mesmo, com 2: não separa duas vezes)'], 'bipar de novo não conta nem manda'); }
  /* (06/12, o dono: "e se o estoquista não clicar … obrigar o estoquista a tratar e finalizar esse problema antes de deixar seguir
     pra outra separação") A TRAVA: com o sem resposta, outra posição, outro produto, as listas, encerrar e cancelar não vão */
  { const n = t.pedidos.length, nPerg = t.perguntas.length, msg = () => t.el('msgBipe').textContent, limpar = () => vm.runInContext("dizer('msgBipe', '')", t.caixa);
    const TRAVA = '⚠️ Antes de seguir: 2 × P1 de A-01-01-01 ficou sem resposta do servidor — toque em ↻ Enviar de novo (não separa duas vezes)';
    t.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([msg(), t.el('fPos').value, vm.runInContext('posAtual', t.caixa), t.el('aqui').innerHTML.includes('↻ Enviar de novo')], [TRAVA, 'A-01-01-01', 'A-01-01-01', true], 'outra posição: nem vai conferir, e o campo volta pra do sem resposta');
    limpar(); t.enter('fProd', 'P2'); await folga();
    assert.deepStrictEqual([msg(), vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")] || 0', t.caixa)], [TRAVA, 0], 'outro produto: não conta');
    for (const c of [{ acao: 'voltar' }, { acao: 'encerrar' }, { acao: 'cancelar' }, { acao: 'nao-tem', i: '1' }]) {
      limpar(); t.clicar(c); await folga();
      assert.deepStrictEqual([msg(), t.el('cartaLista').hidden], [TRAVA, false], c.acao + ': não vai'); }
    assert.deepStrictEqual([t.pedidos.length, t.perguntas.length], [n, nPerg], 'nada foi pedido nem perguntado');
    /* o "não tem aqui" do próprio produto sem resposta: diz pra enviar antes (não manda o resto pra outra posição) */
    t.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    assert.deepStrictEqual([t.pedidos.length, msg()], [n, 'o bipe de P1 aqui ficou sem resposta — toque em ↻ Enviar de novo antes (não dá pra saber se ele separou)']); }
  /* a posição com outra pessoa: pergunta; "tirar" manda quem ela mostrou, com o MESMO código */
  const OC = [{ codigo: 'A-01-01-01', quem: 'lucas', empresa: 'girassol' }];
  const DEPOIS_P1 = () => semExtras(LISTA({ a_pegar: 4, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] }));
  t.rotas['/separar-bipar'] = (p) => (p.corpo.tirar ? { ok: true, separado: 2, lista: DEPOIS_P1() } : { _st: 409, ok: false, ocupada: OC, erro: 'A-01-01-01 está com lucas' });
  t.clicar({ acao: 'tirar', i: '0' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo.envio, t.pedidos[t.pedidos.length - 1].corpo.qtd, t.el('pergunta').hidden, t.el('pergunta').innerHTML.includes('A-01-01-01 está com lucas')], [envio1, 2, false, true], 'o mesmo código; a pergunta');
  /* (Codex #1141) o ✓ Separar (ou o bipe) com a pergunta aberta NÃO tira a pessoa: só o botão da pergunta */
  t.clicar({ acao: 'tirar', i: '0' }); await folga();
  assert.deepStrictEqual(['tirar' in t.pedidos[t.pedidos.length - 1].corpo, t.el('pergunta').hidden], [false, false], 'sem o botão da pergunta: ninguém é tirado');
  t.clicar({ acao: 'tirar-pessoa' }); await folga();
  { const c = t.pedidos[t.pedidos.length - 1].corpo;
    assert.deepStrictEqual([c.envio, c.tirar, c.qtd], [envio1, OC, 2], 'tirou ele, com quem a tela mostrou'); }
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('pergunta').hidden, t.el('aqui').hidden], ['✓ Separou 2 × P1 de A-01-01-01', 'msg ok', true, false], 'tirou; a posição ainda tem o P2');
  assert.ok(t.el('linhas').innerHTML.includes('url(&quot;https://img/p1.jpg&quot;)') && porGrupo(t.el('linhas').innerHTML).some((x) => x.e === 'A-01-01-01' && x.b.includes('<div class="sku">SKU P1</div><div class="qq" title="o que separar">2</div><div class="ean">EAN 7891111111111</div><div class="feito-ok">✅ separado</div>')), 'a foto continua (a resposta do bipe não traz) e o separado aparece (só o ✅, sem repetir o bipado)');
  assert.ok(!t.el('aqui').innerHTML.includes('SKU P1') && t.el('aqui').innerHTML.includes('SKU P2'), 'na posição, só o que falta');
  /* (Codex #1141) com a peça saindo, a etiqueta de outra posição, o bipe e o ✓ Separar não mudam nada: a resposta chega e vale */
  { let soltar;
    t.enter('fProd', 'p2'); await folga();
    const n0 = t.pedidos.length;
    t.rotas['/separar-bipar'] = () => new Promise((ok) => { soltar = () => ok({ ok: true, separado: 2, bling: { ok: false, erro: 'o Bling não respondeu' }, lista: semExtras(LISTA({ a_pegar: 1, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 2)] }), LISTA().linhas[2]] })) }); });
    t.enter('fProd', '7895555555555'); await folga();
    t.enter('fPos', 'B-01-01-01'); t.enter('fProd', 'P2'); t.clicar({ acao: 'tirar', i: '0' }); t.clicar({ acao: 'voltar' }); t.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', t.caixa), t.el('fPos').value, t.el('fProd').value, t.pedidos.length - n0, t.el('msgBipe').textContent], ['A-01-01-01', 'A-01-01-01', '', 1, 'espere a resposta — depois bipe de novo'], 'com a peça no ar, nada muda');
    soltar(); await folga();
    /* a posição acabou: a próxima */
    assert.deepStrictEqual([t.pedidos.length - n0, t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('aqui').hidden, t.el('campoProd').hidden, t.el('fPos').value],
      [1, '✓ Separou 2 × P2 de A-01-01-01 — ⚠️ a localização no Bling não subiu agora: o Bling não respondeu · próxima posição: B-01-01-01', 'msg alerta', true, true, ''], 'um pedido só; a posição acabou: a próxima; o Bling que falhou, dito'); }
  /* a última peça (um código do catálogo, num produto só na posição): a lista concluída — o aviso e o OK */
  t.enter('fPos', 'B-01-01-01'); await folga();
  assert.ok(t.el('aqui').innerHTML.includes('<span>0</span>/1</div>') && t.el('aqui').innerHTML.includes('SKU P1 <span class="sqtd">×1</span>'), 'na B-01-01-01 a lista manda tirar 1 do P1 (o ×1 sem o laranja, como no checkout)');
  const FIM = LISTA({ estado: 'concluida', aberta: false, a_pegar: 0, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1, 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 2)] }), LISTA().linhas[2]] });
  t.rotas['/separar-bipar'] = () => ({ ok: true, separado: 1, bling: { ok: false, erro: 'o Bling caiu' }, lista: semExtras(FIM) });
  assert.deepStrictEqual(['p1-velho', 'P2-VELHO'].map((x) => vm.runInContext('codigoDe({ chave: "P1", sku: "P1" }, ' + JSON.stringify(x) + ')', t.caixa)), ['peca', null], '30/12: a etiqueta com o código que o produto tinha antes no Bling');
  t.enter('fProd', '7890000000000'); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo.lido, t.pedidos[t.pedidos.length - 1].corpo.qtd, t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('bipe').hidden],
    ['7890000000000', 1, '✓ Separou 1 × P1 de B-01-01-01 — ⚠️ a localização no Bling não subiu agora: o Bling caiu', 'msg alerta', true]);
  { const h = t.el('concluida').innerHTML;
    assert.ok(!t.el('concluida').hidden && h.includes('<div class="ok-tit">✅ Separação concluída</div>') && h.includes('2 pedido(s) · 5 peça(s) separada(s) das posições') && h.includes('data-acao="ok-concluida">OK</button>'), h);
    assert.ok(h.includes('⚠️ Fora do WMS: pegue 1 × P3 no local do Bling <b>PRATELEIRA 9</b>'), 'o que ficou fora do WMS: "concluída" não quer dizer que já está na mão'); }
  /* (06/12) o produto todo tirado: a borda verde e o "✅ tudo tirado"; o que ficou fora do WMS, não */
  { const blocos = t.el('linhas').innerHTML.split('<div class="linha');
    assert.deepStrictEqual(blocos.slice(1).map((b) => [/^ pronta ok"/.test(b), b.includes('✅ separado'), (/SKU (P\d)/.exec(b) || [])[1]]), [[true, true, 'P1'], [true, true, 'P2'], [true, true, 'P1'], [false, false, 'P3']]);
    /* (07/12) a posição toda tirada: o título do grupo riscado; o do fora do WMS, não */
    assert.deepStrictEqual(t.el('linhas').innerHTML.match(/<div class="grupo[^"]*">/g), ['<div class="grupo feito">', '<div class="grupo feito">', '<div class="grupo fora-tit">']);
    /* (06/12) a borda e o recuo da linha verde ficam pra fora dela (a margem negativa do tamanho deles: 2 + 8 = 10): o que vai
       dentro tem a largura das outras — no celular de 320 o EAN quebrava no meio do número (medido num Chromium de verdade) */
    assert.ok(HTML.includes('  .linha.ok{border:2px solid var(--confere);border-radius:10px;padding:10px 8px;margin:8px -10px}'), 'a linha verde com a largura das outras'); }
  t.rotas['/separar-listas'] = () => ({ ok: true, listas: [] });
  t.clicar({ acao: 'ok-concluida' }); await folga();
  assert.deepStrictEqual([t.el('concluida').hidden, t.el('cartaLista').hidden, t.el('cartaListas').hidden], [true, true, false], 'o OK volta pras listas');
  /* (Codex #1141) a mensagem fica FORA do bipe: com ele escondido (a lista fechou), o resultado e o aviso continuam à vista */
  assert.ok(/<div id="pergunta" class="pergunta" hidden><\/div>\s*<\/div>[\s\S]*?<div id="msgBipe"/.test(HTML) && HTML.indexOf('id="msgBipe"') < HTML.indexOf('<div id="linhas">'), 'o msgBipe depois do fim do bipe');
  /* a lista que acabou sem nada fora do WMS e sem "não tinha": "com sucesso" */
  { const tz = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA({ linhas: [LISTA().linhas[1]] }) }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => ({ ok: true, separado: 2, lista: semExtras(LISTA({ estado: 'concluida', aberta: false, a_pegar: 0, linhas: [Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 2)] })] })) }) } });
    await folga();
    tz.enter('fPos', 'A-01-01-01'); await folga();
    tz.enter('fProd', 'P2'); tz.enter('fProd', 'P2'); await folga();
    assert.ok(tz.el('concluida').innerHTML.includes('<div class="ok-tit">✅ Separação concluída com sucesso</div>') && tz.el('concluida').innerHTML.includes('2 pedido(s) · 2 peça(s) separada(s) das posições') && !tz.el('concluida').innerHTML.includes('⚠️'), tz.el('concluida').innerHTML); }

  /* ═══ D — não tem aqui, encerrar, cancelar, a sessão que caiu ═══ */
  t = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
  await folga();
  assert.ok(t.pedidos.some((p) => p.url === marca.PREFIXO + '/separar-lista?id=L1') && !t.el('cartaLista').hidden, 'o recarregar com #lista= abre a lista de novo');
  t.enter('fPos', 'A-01-01-01'); await folga();
  t.rotas['/separar-nao-tem'] = () => ({ ok: true, lista: semExtras(LISTA()), recontar: 'A-01-01-01', outras: [{ endereco: 'C-01-01-01', qtd: 2 }], sem_posicao: 0 });
  t.clicar({ acao: 'nao-tem', i: '1' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo, t.el('msgBipe').textContent, t.perguntas[0]],
    [{ id: 'L1', endereco: 'A-01-01-01', sku: 'P2' }, 'Ok — pegue em C-01-01-01 (2)', '⚠️ Não tem aqui?\nP2\nposição A-01-01-01\n• as 2 que faltam: o sistema procura em outra posição\n• A-01-01-01 fica marcada pra recontar']);
  /* (06/12) com peças já bipadas: elas saem desta posição (estão na mão) e o resto vai pra outra — nessa ordem */
  { const n0 = t.pedidos.length;
    t.enter('fProd', '7891111111111'); await folga();
    t.rotas['/separar-bipar'] = () => ({ ok: true, separado: 1, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 1), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });
    t.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    const ps = t.pedidos.slice(n0);
    assert.deepStrictEqual([ps.map((p) => p.caminho), ps[0].corpo.qtd, ps[1].corpo, t.perguntas[1]],
      [['/separar-bipar', '/separar-nao-tem'], 1, { id: 'L1', endereco: 'A-01-01-01', sku: 'P1' }, '⚠️ Não tem mais aqui?\nP1\nposição A-01-01-01\n• as 1 que você já bipou ficam separadas\n• as 1 que faltam: o sistema procura em outra posição\n• A-01-01-01 fica marcada pra recontar'], 'o bipado sai, depois o resto vai pra outra');
    /* o bipado que não saiu: o resto espera (não manda pra outra o que pode estar na mão) */
    const n1 = t.pedidos.length;
    t.enter('fProd', '7891111111111'); await folga();
    t.rotas['/separar-bipar'] = () => 'sem-rede';
    t.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    assert.deepStrictEqual(t.pedidos.slice(n1).map((p) => p.caminho), ['/separar-bipar'], 'sem resposta: o "não tem aqui" não vai');
    t.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    assert.deepStrictEqual([t.pedidos.slice(n1).length, t.el('msgBipe').textContent], [1, 'o bipe de P1 aqui ficou sem resposta — toque em ↻ Enviar de novo antes (não dá pra saber se ele separou)'], 'nem depois, enquanto o bipe não tiver resposta');
    /* (a trava: o cancelar e o encerrar só depois do ↻ Enviar de novo com resposta) */
    t.clicar({ acao: 'cancelar' }); await folga();
    assert.deepStrictEqual([t.pedidos.slice(n1).length, /^⚠️ Antes de seguir: 1 × P1 de A-01-01-01 ficou sem resposta/.test(t.el('msgBipe').textContent)], [1, true], 'o cancelar espera o sem resposta');
    t.rotas['/separar-bipar'] = () => ({ ok: true, separado: 1, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });
    t.clicar({ acao: 'tirar', i: '0' }); await folga();
    assert.strictEqual(t.el('msgBipe').textContent, '✓ Separou 1 × P1 de A-01-01-01', 'o ↻ Enviar de novo teve resposta: a trava solta'); }
  t.rotas['/separar-cancelar'] = () => ({ _st: 409, ok: false, pegou: true, erro: 'já tem peça separada nesta lista — não dá pra cancelar' });
  t.clicar({ acao: 'cancelar' }); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('cartaLista').hidden], ['Não cancelou: já tem peça separada nesta lista — não dá pra cancelar', false]);
  t.rotas['/separar-encerrar'] = () => ({ ok: true, lista: LISTA({ estado: 'concluida', aberta: false, encerrada: true }) });
  t.rotas['/separar-listas'] = () => ({ ok: true, listas: [] });
  t.clicar({ acao: 'encerrar' }); await folga();
  /* (07/12, o dono: "é melhor deixar mais claro o texto, pq eu li e não entendi no app") quando usar, e o que acontece */
  assert.strictEqual(t.perguntas[t.perguntas.length - 1], '⏹ Encerrar esta lista?\nUse quando já começaram a separar e não vão terminar esta lista.\n• o que já foi bipado fica separado\n• o que faltou bipar entra sozinho na próxima lista criada, junto com os pedidos novos\n• o que ficou sem posição no WMS também', '(06/12) o que faltou volta na próxima');
  assert.deepStrictEqual([t.pedidos.some((p) => p.caminho === '/separar-encerrar' && p.corpo.id === 'L1'), t.el('cartaLista').hidden, t.el('cartaListas').hidden, t.el('msgListas').textContent, t.location.hash], [true, true, false, 'Lista encerrada.', '']);
  /* "não" no confirmar: nada é pedido */
  { const t2 = montar({ hash: '#lista=L1', confirmar: false, rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga(); const n = t2.pedidos.length;
    t2.clicar({ acao: 'encerrar' }); await folga();
    assert.strictEqual(t2.pedidos.length, n, 'não confirmou: nada foi pedido'); }
  /* (06/12) A PERGUNTA É UM QUADRO DA TELA, não a janela do navegador — o dono: "A msg ta um pop up esquisito informação difícil
     de entender, tem um negócio de moverpedidos diz, q nao faz sentido algum pro estoquista" */
  { assert.ok(!/\bconfirm\(/.test(BLOCOS.join('\n')), 'nenhuma janela do navegador (confirm) na tela');
    const tq = montar({ hash: '#lista=L1', confirmar: 'manual', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-nao-tem': () => ({ ok: true, lista: semExtras(LISTA()), recontar: 'A-01-01-01', outras: [{ endereco: 'C-01-01-01', qtd: 2 }], sem_posicao: 0 }),
      '/separar-cancelar': () => ({ ok: true }), '/separar-listas': () => ({ ok: true, listas: [] }) } });
    await folga();
    const cf = () => tq.el('quadro'), naoTem = () => tq.pedidos.filter((p) => p.caminho === '/separar-nao-tem').length;
    tq.enter('fPos', 'A-01-01-01'); await folga();
    tq.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    assert.deepStrictEqual([cf().hidden, naoTem(), textoDaPergunta(cf().innerHTML)], [false, 0, '⚠️ Não tem aqui?\nP2\nposição A-01-01-01\n• as 2 que faltam: o sistema procura em outra posição\n• A-01-01-01 fica marcada pra recontar'], 'aberta, nada pedido ainda');
    assert.ok(cf().innerHTML.includes('<button type="button" class="perigo" data-acao="conf-sim">Sim, não tem mais</button><button type="button" data-acao="conf-nao">Não</button>'), cf().innerHTML);
    /* o Não: fecha, nada pedido */
    tq.clicar({ acao: 'conf-nao' }); await folga();
    assert.deepStrictEqual([cf().hidden, cf().innerHTML, naoTem()], [true, '', 0]);
    /* o voltar do celular com ela aberta: fecha (é o "não") e a tela fica onde estava */
    tq.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    tq.voltarCelular(); await folga();
    assert.deepStrictEqual([cf().hidden, naoTem(), tq.el('cartaLista').hidden, vm.runInContext('posAtual', tq.caixa)], [true, 0, false, 'A-01-01-01'], 'o voltar fecha a pergunta e fica na posição');
    /* a tela mudou com ela aberta (o leitor bipou outra etiqueta): o sim não manda o de antes */
    tq.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    tq.enter('fPos', 'B-01-01-01'); await folga();
    tq.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([cf().hidden, naoTem(), tq.el('msgBipe').textContent], [true, 0, 'a tela mudou enquanto a pergunta estava aberta — toque no ! de novo'], 'o sim não vale mais');
    /* e outra peça bipada com ela aberta (a quantidade perguntada mudou): idem */
    tq.enter('fPos', 'A-01-01-01'); await folga();
    tq.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    tq.enter('fProd', '7891111111111'); await folga();
    tq.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([naoTem(), tq.el('msgBipe').textContent], [0, 'a tela mudou enquanto a pergunta estava aberta — toque no ! de novo']);
    /* o sim: vai */
    tq.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    tq.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([cf().hidden, naoTem(), tq.pedidos[tq.pedidos.length - 1].corpo, tq.el('msgBipe').textContent], [true, 1, { id: 'L1', endereco: 'A-01-01-01', sku: 'P2' }, 'Ok — pegue em C-01-01-01 (2)']);
    /* cancelar a lista: o quadro dela; outra pergunta por cima fecha a de antes (é o "não" dela) */
    tq.clicar({ acao: 'cancelar' }); await folga();
    assert.ok(textoDaPergunta(cf().innerHTML) === '✖ Cancelar esta lista?\nUse quando a lista foi criada errada e ninguém bipou nada dela.\n• a lista é apagada\n• os pedidos ficam livres pra entrar numa lista nova\n• já tem peça bipada? Não dá pra cancelar: use o ⏹ Encerrar' && cf().innerHTML.includes('data-acao="conf-sim">Sim, cancelar a lista</button>'), cf().innerHTML);
    tq.clicar({ acao: 'encerrar' }); await folga();
    assert.ok(cf().innerHTML.includes('⏹ Encerrar esta lista?') && cf().innerHTML.includes('Sim, encerrar a lista'), 'a de encerrar no lugar');
    tq.clicar({ acao: 'conf-nao' }); await folga();
    assert.deepStrictEqual([cf().hidden, tq.pedidos.some((p) => /separar-(cancelar|encerrar)/.test(p.caminho))], [true, false], 'nenhuma das duas foi');
    tq.clicar({ acao: 'cancelar' }); await folga();
    tq.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([tq.pedidos.some((p) => p.caminho === '/separar-cancelar' && p.corpo.id === 'L1'), tq.el('cartaListas').hidden, tq.el('msgListas').textContent], [true, false, 'Lista cancelada.']); }
  /* (06/12) o produto na pergunta é dado: vai escapado; e a lista que mudou com a pergunta de cancelar aberta: o sim não cancela a outra */
  { const comMenor = () => LISTA({ linhas: [LISTA().linhas[0], Object.assign({}, LISTA().linhas[1], { chave: 'P<2>', sku: 'P<2>' }), LISTA().linhas[2]] });
    const te = montar({ hash: '#lista=L1', confirmar: 'manual', rotas: { '/separar-lista': () => ({ ok: true, lista: comMenor() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    te.enter('fPos', 'A-01-01-01'); await folga();
    te.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    assert.ok(te.el('quadro').innerHTML.includes('<b>P&lt;2&gt;</b><br>posição') && !te.el('quadro').innerHTML.includes('P<2>'), te.el('quadro').innerHTML);
    te.clicar({ acao: 'conf-nao' }); await folga();
    te.clicar({ acao: 'cancelar' }); await folga();
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ id: 'L7' })) + ')', te.caixa);
    te.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual(te.pedidos.filter((p) => p.caminho === '/separar-cancelar').length, 0, 'abriu outra lista: o cancelar não vai'); }
  /* (Codex #1161) com a pergunta aberta o leitor segue bipando: o bipe que ficou sem resposta nesse meio segura o sim — encerrar
     e o "não tem aqui" de OUTRO produto não vão, como no toque; depois do ↻ Enviar de novo, vão */
  for (const qual of ['encerrar', 'nao-tem']) {
    const tw = montar({ hash: '#lista=L1', confirmar: 'manual', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => 'sem-rede', '/separar-encerrar': () => ({ ok: true }), '/separar-listas': () => ({ ok: true, listas: [] }),
      '/separar-nao-tem': () => ({ ok: true, lista: semExtras(LISTA()), recontar: 'A-01-01-01', outras: [], sem_posicao: 2 }) } });
    await folga();
    const foi = () => tw.pedidos.filter((p) => p.caminho === '/separar-' + qual).length;
    tw.enter('fPos', 'A-01-01-01'); await folga();
    tw.enter('fProd', '7891111111111'); await folga();   /* (1 das 2 do P1) */
    const abrir = () => tw.clicar(qual === 'encerrar' ? { acao: 'encerrar' } : { acao: 'nao-tem', i: String(vm.runInContext("daPosicao(posAtual).findIndex((x) => x.ln.sku === 'P2')", tw.caixa)) });
    abrir(); await folga();
    tw.enter('fProd', '7891111111111'); await folga();   /* (a 2ª, com a pergunta aberta: vai pro servidor e fica sem resposta) */
    assert.deepStrictEqual([tw.pedidos.filter((p) => p.caminho === '/separar-bipar').length, tw.el('quadro').hidden], [1, false], qual + ': o bipe foi, a pergunta segue aberta');
    tw.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([foi(), /^⚠️ Antes de seguir: 2 × P1 de A-01-01-01 ficou sem resposta do servidor/.test(tw.el('msgBipe').textContent), tw.el('cartaLista').hidden],
      [0, true, false], qual + ': o sim não vai — a trava, e a lista fica aberta (' + tw.el('msgBipe').textContent + ')');
    tw.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });
    tw.clicar({ acao: 'tirar', i: '0' }); await folga();   /* (o ↻ Enviar de novo) */
    abrir(); await folga();
    tw.clicar({ acao: 'conf-sim' }); await folga();
    assert.strictEqual(foi(), 1, qual + ': resolvido, vai (' + tw.el('msgBipe').textContent + ')');
  }
  /* (06/12) O SOM DO BIPE — o dono: "Faz sair aquele som de bipe lido, e bipe com erro. Igual tinha na extensão do estoque celular":
     a etiqueta que não é posição, a posição que a lista não manda separar, o produto que não é da posição, a separação recusada e
     o bipe com a resposta ainda no ar — o com erro (e vibra); a posição da lista, a peça contada e a separação feita — o lido. A
     peça que fecha o produto toca o da separação (o da resposta do servidor), não um antes */
  { const verC = (p) => (/c-?01/i.test(p.url) ? { ok: true, endereco: { codigo: 'C-01-01-01' } } : ver(p));
    const ts = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': verC,
      '/separar-bipar': () => ({ _st: 400, ok: false, erro: 'quantidade inválida' }) } });
    await folga();
    const som = async (f) => { ts.sons.length = 0; f(); await folga(); return ts.sons.slice(); };
    assert.deepStrictEqual(await som(() => ts.enter('fPos', 'Z-99')), ['erro'], 'a etiqueta que não é posição');
    assert.deepStrictEqual(await som(() => ts.enter('fPos', 'C-01-01-01')), ['erro'], 'a posição que a lista não manda separar');
    assert.deepStrictEqual(await som(() => ts.enter('fPos', 'A-01-01-01')), ['ok'], 'a posição da lista');
    assert.deepStrictEqual(await som(() => ts.enter('fProd', '7899999999999')), ['erro'], 'o produto que não é da posição');
    assert.deepStrictEqual(await som(() => ts.enter('fProd', '7891111111111')), ['ok'], 'a peça contada (1 de 2)');
    assert.deepStrictEqual(await som(() => ts.enter('fProd', '7891111111111')), ['erro'], 'a que fecha, recusada: só o com erro');
    assert.strictEqual(JSON.stringify(ts.vibrou[ts.vibrou.length - 1]), '[200,100,200]', 'e vibra duas vezes, como o do Estoque (celular)');
    ts.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LISTA()) });
    assert.deepStrictEqual([await som(() => ts.enter('fProd', 'p1')), await som(() => ts.enter('fProd', 'p1'))], [['ok'], ['ok']], 'a contada; a que fecha, separada: o lido (um só)');
    ts.rotas['/separar-bipar'] = () => new Promise(() => {});   /* (a resposta que não chega) */
    assert.deepStrictEqual([await som(() => ts.enter('fProd', 'p2')), await som(() => ts.enter('fProd', 'p2'))], [['ok'], []], 'a 2ª vai pro servidor');
    assert.deepStrictEqual([await som(() => ts.enter('fPos', 'B-01-01-01')), await som(() => ts.enter('fProd', 'p2'))], [['erro'], ['erro']], 'com a resposta no ar: o com erro'); }
  /* (06/12) a etiqueta bipada com a lista fechada por outra pessoa no meio (a lista de agora vem junto com a etiqueta): a tela das
     listas de novo — o com erro */
  { const tf = montar({ hash: '#lista=L1', rotas: { '/separar-lista': (p) => ({ ok: true, lista: /leve=1/.test(p.url) ? LISTA({ estado: 'concluida', aberta: false }) : LISTA() }),
      '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver, '/separar-listas': () => ({ ok: true, listas: [] }) } });
    await folga();
    tf.sons.length = 0; tf.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([tf.sons.slice(), vm.runInContext('posAtual', tf.caixa)], [['erro'], null], 'a lista que fechou: o com erro'); }
  /* (06/12) e o com erro do resto: a etiqueta sem resposta, o campo da posição mexido, o código de dois produtos, o da 📦 caixa (sem
     as peças por caixa; com mais peças que faltam), o bipe sem resposta e a trava dele */
  { const lista = () => LISTA({ linhas: [
      Object.assign({}, LISTA().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 2), { por_caixa: 5 }), pos('B-01-01-01', 1)], caixa_codigos: ['17891111111118'] }),
      Object.assign({}, LISTA().linhas[1], { codigos: ['7895555555555', '7890000000000'], caixa_codigos: ['17895555555555'] }), LISTA().linhas[2]] });
    const tr = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: lista() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': () => 'sem-rede', '/separar-bipar': () => 'sem-rede' } });
    await folga();
    const som = async (f) => { tr.sons.length = 0; f(); await folga(); return tr.sons.slice(); };
    assert.deepStrictEqual(await som(() => tr.enter('fPos', 'A-01-01-01')), ['erro'], 'a etiqueta sem resposta do servidor');
    tr.rotas['/localizacao-ver'] = ver;
    assert.deepStrictEqual(await som(() => tr.enter('fPos', 'A-01-01-01')), ['ok']);
    tr.el('fPos').value = 'A-01-01-0';
    assert.deepStrictEqual(await som(() => tr.enter('fProd', 'p1')), ['erro'], 'o campo da posição com outra coisa');
    tr.el('fPos').value = 'A-01-01-01';
    assert.deepStrictEqual(await som(() => tr.enter('fProd', '7890000000000')), ['erro'], 'o código de dois produtos da posição');
    assert.deepStrictEqual(await som(() => tr.enter('fProd', '17895555555555')), ['erro'], 'a 📦 caixa sem as peças por caixa');
    assert.deepStrictEqual(await som(() => tr.enter('fProd', '17891111111118')), ['erro'], 'a 📦 caixa de 5 com 2 faltando');
    assert.deepStrictEqual([await som(() => tr.enter('fProd', 'p1')), await som(() => tr.enter('fProd', 'p1'))], [['ok'], ['erro']], 'a que fecha, sem resposta');
    assert.deepStrictEqual(await som(() => tr.enter('fProd', 'p1')), ['erro'], 'o mesmo produto de novo: o ↻ Enviar de novo antes');
    assert.deepStrictEqual(await som(() => tr.enter('fProd', 'p2')), ['erro'], 'outro produto: a trava');
    assert.deepStrictEqual(await som(() => tr.enter('fPos', 'B-01-01-01')), ['erro'], 'outra posição: a trava'); }
  /* (Codex #1141, 2ª) os bipes sem resposta ficam guardados UM POR PRODUTO, e o P1 de novo vai com o código DELE; e o bipe novo
     invalida o produto da pergunta (o ✓ Separar da pergunta não manda o de antes). (06/12) Com a trava, o P2 não vai no meio */
  { const t4 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t4.enter('fPos', 'A-01-01-01'); await folga();
    t4.rotas['/separar-bipar'] = () => 'sem-rede';
    t4.enter('fProd', '7891111111111'); t4.enter('fProd', '7891111111111'); await folga();
    const e1 = t4.pedidos[t4.pedidos.length - 1].corpo.envio;
    t4.enter('fProd', '7899999999999'); await folga();   /* (um código que não bate) */
    assert.strictEqual(vm.runInContext('escolhido', t4.caixa), null, 'o bipe novo invalida o escolhido antes');
    const n = t4.pedidos.length; t4.clicar({ acao: 'tirar-pessoa' }); await folga();
    assert.strictEqual(t4.pedidos.length, n, 'e o botão da pergunta não manda o de antes');
    t4.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LISTA()) });
    t4.enter('fProd', 'p2'); t4.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([t4.pedidos.length, /^⚠️ Antes de seguir: 2 × P1 /.test(t4.el('msgBipe').textContent)], [n, true], 'o P2 não vai com o P1 sem resposta');
    /* (o "um por produto" ainda vale quando a trava solta sem a resposta: a lista, atualizada, não manda mais tirar o P1 dali — o
       P2 dá certo no meio — e volta a mandar) */
    vm.runInContext('mostrarLista(' + JSON.stringify(semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] }))) + ')', t4.caixa);
    t4.enter('fProd', 'p2'); t4.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([t4.pedidos[t4.pedidos.length - 1].corpo.sku, t4.pedidos[t4.pedidos.length - 1].corpo.envio !== e1], ['P2', true], 'o P2 com o código dele');
    t4.clicar({ acao: 'tirar', i: '0' }); await folga();
    assert.deepStrictEqual([t4.pedidos[t4.pedidos.length - 1].corpo.sku, t4.pedidos[t4.pedidos.length - 1].corpo.envio], ['P1', e1], 'o P1 de novo: o código dele, mesmo com o P2 no meio'); }
  /* (conferindo a mesma função) a resposta que NÃO é a decisão da separação — o 502 de um deploy, sem o corpo do servidor, ou um
     5xx no meio do bipe: a peça pode ter saído — não diz "não tirou", e o mesmo produto vai com o MESMO código. A decisão dela
     (um 4xx com o corpo): não tirou, e o bipe seguinte é outro */
  { const t6 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t6.enter('fPos', 'A-01-01-01'); await folga();
    /* (o P1 todo bipado — ou o ↻ Enviar de novo, quando o de antes ficou sem resposta) */
    const tirarP1 = async (resposta) => { t6.rotas['/separar-bipar'] = () => resposta;
      if (t6.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0"')) t6.clicar({ acao: 'tirar', i: '0' }); else { t6.enter('fProd', '7891111111111'); t6.enter('fProd', '7891111111111'); }
      await folga(); return t6.pedidos[t6.pedidos.length - 1].corpo.envio; };
    const e1 = await tirarP1({ _st: 502, _semCorpo: true });
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se separou (HTTP 502) — toque em ↻ Enviar de novo: não separa duas vezes', 'o 502 sem o corpo do servidor: não diz "não tirou"');
    assert.strictEqual(await tirarP1({ _st: 200, _semCorpo: true }), e1, 'de novo: o mesmo código');
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se separou (HTTP 200) — toque em ↻ Enviar de novo: não separa duas vezes', 'a resposta sem o corpo: também não');
    assert.strictEqual(await tirarP1({ _st: 500, ok: false, erro: 'falhou no meio' }), e1, 'o mesmo código');
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se separou (falhou no meio) — toque em ↻ Enviar de novo: não separa duas vezes', 'o 5xx: também não');
    assert.strictEqual(await tirarP1({ _st: 400, ok: false, erro: 'quantidade inválida' }), e1, 'ainda o mesmo (o 5xx guardou)');
    assert.deepStrictEqual([t6.el('msgBipe').textContent, t6.el('aqui').innerHTML.includes('data-acao="tirar"')], ['Não separou: quantidade inválida — bipe as peças de novo', false], 'a decisão da separação: não tirou, e os bipados zeram');
    const e2 = await tirarP1({ _st: 401, ok: false, erro: 'precisa estar logado' });
    assert.deepStrictEqual([e2 !== e1, t6.el('msgBipe').textContent], [true, 'Não separou: a sessão caiu (ela cai todo dia à meia-noite) — abrindo a tela de entrar…'], 'depois dela o bipe é outro; a sessão que caiu: não tirou');
    assert.notStrictEqual(await tirarP1({ _st: 400, ok: false, erro: 'x' }), e2, 'e o seguinte também é outro (a sessão não chegou na separação)'); }
  /* a posição que virou área de defeito: a mensagem aponta o ! (o "não tem aqui", que manda pra outra posição) */
  { const td = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => ({ _st: 409, ok: false, defeito: true, erro: 'A-01-01-01 virou área de defeito depois da lista' }) } });
    await folga(); td.enter('fPos', 'A-01-01-01'); await folga();
    td.enter('fProd', 'p2'); td.enter('fProd', 'p2'); await folga();
    assert.strictEqual(td.el('msgBipe').textContent, 'Não separou: A-01-01-01 virou área de defeito depois da lista — bipe as peças de novo — toque no ! (não tem aqui)'); }
  /* (Codex #1141, 3ª) o bipe sem resposta vai de novo IGUAL (a quantidade e o código lido de antes): a repetição diferente o
     servidor recusa, e a recusa não diz se o de antes tirou */
  { const t7 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t7.enter('fPos', 'A-01-01-01'); await folga();
    t7.rotas['/separar-bipar'] = () => 'sem-rede';
    t7.enter('fProd', 'p1'); t7.enter('fProd', '7891111111111'); await folga();
    const e1 = t7.pedidos[t7.pedidos.length - 1].corpo.envio;
    const vistos = {};
    t7.rotas['/separar-bipar'] = (p) => { const c = p.corpo; if (vistos[c.envio] && vistos[c.envio] !== c.qtd) return { _st: 400, ok: false, erro: 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo' }; vistos[c.envio] = c.qtd; return { ok: true, repetido: true, separado: c.qtd, lista: semExtras(LISTA()) }; };
    vistos[e1] = 2;   /* (o de antes chegou no servidor: tirou 2) */
    t7.clicar({ acao: 'tirar', i: '0' }); await folga();
    { const c = t7.pedidos[t7.pedidos.length - 1].corpo;
      assert.deepStrictEqual([c.envio, c.qtd, c.lido, t7.el('msgBipe').textContent], [e1, 2, '7891111111111', '✓ Separou 2 × P1 de A-01-01-01 (já tinha ido)'], 'a repetição IGUAL: o servidor responde o de antes'); }
    t7.enter('fProd', '7891111111111'); t7.enter('fProd', '7891111111111'); await folga();
    assert.notStrictEqual(t7.pedidos[t7.pedidos.length - 1].corpo.envio, e1, 'com a resposta, o bipe seguinte vai com outro código'); }
  /* e a repetição IGUAL vai mesmo que a lista, atualizada no meio, mande tirar menos ali agora (a conta dela já pode incluir o de
     antes): barrar aqui deixaria o bipe sem resposta pra sempre. Os bipados que passaram do que a lista manda agora (sem bipe no
     ar) não valem: bipa de novo */
  { const t8 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t8.enter('fPos', 'A-01-01-01'); await folga();
    t8.rotas['/separar-bipar'] = () => 'sem-rede';
    t8.enter('fProd', '7891111111111'); t8.enter('fProd', '7891111111111'); await folga();
    const e1 = t8.pedidos[t8.pedidos.length - 1].corpo.envio;
    vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")] = 2', t8.caixa);   /* (o P2 com 2 bipados — e a lista, atualizada por trás, vai mandar 1) */
    vm.runInContext('mostrarLista(' + JSON.stringify(semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 1), pos('B-01-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 0, 1)] }), LISTA().linhas[2]] }))) + ')', t8.caixa);
    assert.deepStrictEqual([t8.el('msgBipe').textContent, t8.el('aqui').innerHTML.includes('<span>0</span>/1</div>'), t8.el('aqui').innerHTML.includes('↻ Enviar de novo')],
      ['a lista mudou e manda separar menos daqui — bipe de novo as peças', true, true], 'o P2: os bipados zeram; o P1 sem resposta continua com o ↻ Enviar de novo');
    const n = t8.pedidos.length;
    t8.clicar({ acao: 'tirar', i: '0' }); await folga();
    assert.deepStrictEqual([t8.pedidos.length, t8.pedidos[t8.pedidos.length - 1].corpo.envio, t8.pedidos[t8.pedidos.length - 1].corpo.qtd], [n + 1, e1, 2], 'a repetição igual vai, mesmo acima do que a lista diz agora');
    /* (06/12) a trava só vale pro que a lista ainda manda tirar dali (o que ela não manda mais não tem o botão pra resolver)… */
    t8.enter('fPos', 'B-01-01-01'); await folga();
    assert.ok(/^⚠️ Antes de seguir: /.test(t8.el('msgBipe').textContent), 'ainda travada');
    { const l8 = semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] }));
      vm.runInContext('mostrarLista(' + JSON.stringify(l8) + ')', t8.caixa);
      t8.rotas['/separar-lista'] = () => ({ ok: true, lista: l8 }); }   /* (06/12: o servidor diz o mesmo — a etiqueta confere por ele) */
    t8.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([t8.pedidos.slice(-2).map((p) => p.caminho), vm.runInContext('posAtual', t8.caixa)], [['/localizacao-ver', '/separar-lista'], 'B-01-01-01'], 'a lista não manda mais tirar o P1 de A: a trava solta');
    /* …e só na lista aberta (a encerrada por outra tela não tem o bipe) */
    vm.runInContext('mostrarLista(' + JSON.stringify(semExtras(LISTA({ estado: 'encerrada', aberta: false, encerrada: true }))) + ')', t8.caixa);
    t8.rotas['/separar-listas'] = () => ({ ok: true, listas: [] });
    t8.clicar({ acao: 'voltar' }); await folga();
    assert.deepStrictEqual([t8.el('cartaLista').hidden, t8.el('cartaListas').hidden], [true, false], 'a encerrada: o voltar vai');
    /* …e só nesta lista: outra lista com o mesmo produto na mesma posição não fica presa ao sem resposta da de antes */
    vm.runInContext('mostrarLista(' + JSON.stringify(semExtras(LISTA({ id: 'L2' }))) + ')', t8.caixa);
    t8.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([t8.pedidos.slice(-2).map((p) => p.caminho), vm.runInContext('posAtual', t8.caixa), vm.runInContext('listaAtual.id', t8.caixa)], [['/localizacao-ver', '/separar-lista'], 'B-01-01-01', 'L2'], 'outra lista: sem trava (e a lista que veio, de outro id, não vale)'); }
  /* (Codex #1141, 4ª) a posição que vale é a que o campo mostra: a etiqueta bipada com a peça no ar não vale e o campo volta pra
     posição de agora (o caso do Codex: o campo dizia B e a peça seguinte saía da A); digitada sem Enter, ou o campo apagado, nada se
     conta nem sai até conferir */
  { let solta = null;
    const t9 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => new Promise((ok) => { solta = () => ok({ ok: true, separado: 2, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) }); }),
      '/separar-nao-tem': () => ({ ok: true, lista: semExtras(LISTA()), outras: [], sem_posicao: 0 }) } });
    await folga();
    t9.enter('fPos', 'A-01-01-01'); await folga();
    t9.enter('fProd', '7891111111111'); t9.enter('fProd', '7891111111111'); await folga();
    const nVer = t9.pedidos.filter((p) => p.caminho === '/localizacao-ver').length;
    t9.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([t9.el('fPos').value, t9.pedidos.filter((p) => p.caminho === '/localizacao-ver').length, t9.el('msgBipe').textContent], ['A-01-01-01', nVer, 'espere a resposta — depois bipe de novo'], 'com a peça no ar: a etiqueta não vale e o campo volta pra A');
    t9.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([t9.el('fProd').value, vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")] || 0', t9.caixa)], ['', 0], 'o produto bipado com a peça no ar também não fica no campo nem conta');
    solta(); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', t9.caixa), t9.el('fPos').value], ['A-01-01-01', 'A-01-01-01'], 'a resposta: a A continua, e o campo diz A');
    const nBip = () => t9.pedidos.filter((p) => p.caminho === '/separar-bipar' || p.caminho === '/separar-nao-tem').length, n0 = nBip();
    t9.el('fPos').value = 'B-01-01-01';   /* (digitada, sem Enter) */
    t9.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")] || 0', t9.caixa), t9.el('msgBipe').textContent], [0, 'o campo da posição está com "B-01-01-01" — bipe a etiqueta pra conferir (a conferida é A-01-01-01)'], 'o produto não conta');
    t9.clicar({ acao: 'nao-tem', i: '0' }); await folga();
    assert.strictEqual(nBip(), n0, 'nem o "Não tem aqui"');
    t9.el('fPos').value = 'A-01-01-01';
    t9.rotas['/separar-bipar'] = () => ({ _st: 409, ok: false, ocupada: [{ codigo: 'A-01-01-01', quem: 'lucas', empresa: 'girassol' }], erro: 'A-01-01-01 está com lucas' });
    t9.enter('fProd', 'p2'); t9.enter('fProd', 'p2'); await folga();
    assert.ok(t9.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0">✓ Separar os 2</button>') && !t9.el('aqui').innerHTML.includes('nconf') && !t9.el('pergunta').hidden, 'o campo de volta na A: conta, e a peça foi (a pessoa na posição: pergunta; os bipados ficam)');
    t9.clicar({ acao: 'nao-tirar' });
    assert.strictEqual(t9.el('msgBipe').textContent, 'Ok — nada foi separado. Toque em ✓ Separar quando a posição estiver livre.');
    const n1 = nBip();
    t9.el('fPos').value = '';   /* (o campo apagado, com o produto todo bipado) */
    t9.clicar({ acao: 'tirar', i: '0' }); await folga();
    assert.deepStrictEqual([nBip(), /^o campo da posição está com nada/.test(t9.el('msgBipe').textContent)], [n1, true], 'e o ✓ Separar não manda');
    t9.clicar({ acao: 'tirar-pessoa' }); await folga();
    assert.strictEqual(nBip(), n1, 'nem o botão da pergunta'); }
  /* (Codex #1150) o mesmo código de barras em dois produtos da posição (EAN repetido no catálogo): não conta em nenhum — o SKU
     (a etiqueta do produto) diz qual */
  { const LA = LISTA({ linhas: [LISTA().linhas[0], Object.assign({}, LISTA().linhas[1], { codigos: ['7895555555555', '7891111111111'] }), LISTA().linhas[2]] });
    const ta = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LA }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    ta.enter('fPos', 'A-01-01-01'); await folga();
    ta.enter('fProd', '7891111111111'); await folga();
    assert.deepStrictEqual([ta.el('msgBipe').textContent, vm.runInContext('JSON.stringify(bipados)', ta.caixa)],
      ['7891111111111 é de mais de um produto desta posição (P1, P2) — bipe a etiqueta do produto (o SKU) pra dizer qual (nada foi contado)', '{}'], 'o código dos dois: não conta');
    ta.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([ta.el('msgBipe').textContent, vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")]', ta.caixa)], ['✓ P2: 1 de 2', 1], 'o SKU diz qual');
    ta.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LA) });
    ta.enter('fProd', '7895555555555'); await folga();
    { const c = ta.pedidos.filter((p) => p.caminho === '/separar-bipar').pop().corpo;
      assert.deepStrictEqual([c.sku, c.qtd], ['P2', 2], 'o código só dele: conta (e as 2 saem)'); }
    /* (06/12) as cores do ×N: as da conferência do checkout (o estoquista associa). O todo bipado e ainda sem a confirmação do
       servidor: laranja, nunca verde (o dono: "o card tá verde, o estoquista vai pensar que tá tudo OK") */
    { const ck = require('fs').readFileSync(path.join(raiz, 'lib/checkout/painel/painel-galpao.html'), 'utf8');
      for (const regra of ['  .sqtd{color:#fde68a;font-weight:800;font-size:1.12em;font-family:ui-monospace,monospace;margin-left:2px}', '  .sqtd-mais{background:#b45309;color:#fff;padding:0 6px;border-radius:6px}'])
        assert.ok(ck.includes(regra) && HTML.includes(regra), 'a mesma do checkout: ' + regra);
      assert.ok(HTML.includes('  .prod.cheio{border:2px solid var(--pedido);') && HTML.includes('  .prod .cnt .b{color:var(--pedido)}') && HTML.includes('  .prod .nconf{margin-top:6px;color:var(--pedido);'), 'o todo bipado sem confirmação: laranja');
      assert.ok(!/\.prod[ .,{][^{}]*\{[^}]*--confere/.test(HTML), 'nenhuma regra do produto da posição em verde (ele sai da posição quando o servidor confirma)'); }
    assert.ok(HTML.includes('.concluida .ok-carta{background:var(--carta);border:2px solid var(--confere);border-radius:14px;padding:22px 18px;width:100%;max-width:420px;text-align:center;max-height:100%;overflow-y:auto}'),
      '(Codex #1150) o aviso de concluída rola dentro da tela (o OK sempre alcançável)'); }
  /* (Codex #1141, 2ª) abrir uma lista e logo outra: a resposta atrasada da primeira não vale (nem a da etiqueta conferida antes de trocar) */
  { const seguradas = {};
    const t5 = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }),
      '/separar-lista': (p) => { const id = new URL('http://x' + p.url).searchParams.get('id'); const l = LISTA({ id });
        return id === 'L1' ? new Promise((ok) => { seguradas.L1 = () => ok({ ok: true, lista: l }); }) : { ok: true, lista: l }; },
      '/localizacao-ver': (p) => new Promise((ok) => { seguradas.ver = () => ok(ver(p)); }) } });
    await folga();
    t5.clicar({ acao: 'abrir', id: 'L1' }); await folga();
    t5.clicar({ acao: 'abrir', id: 'L2' }); await folga();
    t5.enter('fPos', 'A-01-01-01'); await folga();
    seguradas.L1(); await folga();
    assert.strictEqual(vm.runInContext('listaAtual.id', t5.caixa), 'L2', 'a L1 que chegou depois não toma o lugar da L2');
    t5.clicar({ acao: 'voltar' }); t5.clicar({ acao: 'abrir', id: 'L2' }); await folga();
    seguradas.ver(); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', t5.caixa), t5.el('campoProd').hidden], [null, true], 'a etiqueta conferida antes de trocar de lista não vale na nova'); }
  /* a sessão caiu: recarrega (a tela de entrar) */
  { const t3 = montar({ rotas: { '/separar-listas': () => ({ _st: 401, ok: false, erro: 'precisa estar logado' }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    assert.deepStrictEqual([t3.recargas.length, /a sessão caiu/.test(t3.el('listas').textContent)], [1, true]); }

  /* ═══ E — o painel ═══ */
  { const P = require('../lib/checkout/painel/painel-galpao');
    const h = P.renderizar(marca), hAmb = P.renderizar(marca, { galpao: false });
    assert.ok(h.includes('<a class="svbtn" id="svPos" href="' + marca.PREFIXO + '/separar" style="display:none;') && h.includes('const WMS_LIGADO = true;'), 'o 📍 Pela posição na gaveta da separação');
    /* (07/12, o dono: "q ele fosse tb o 1o dos botões") a primeira aba */
    { const i = h.indexOf('<div class="sepviews">'), f = h.indexOf('</div>', i), abas = h.slice(i, f);
      assert.ok(i > 0 && f > i && abas.indexOf('id="svPos"') >= 0 && abas.indexOf('id="svPos"') < abas.indexOf('id="svProd"') && abas.indexOf('id="svProd"') < abas.indexOf('id="svPed"'), '📍 Pela posição, 📦 Por produto, 🧾 Por pedido'); }
    const js = "if (WMS_LIGADO && document.getElementById('svPos')) document.getElementById('svPos').style.display = '';";
    for (const [x, lig] of [[h, true], [hAmb, false]]) {
      const a = { style: { display: 'none' } };
      vm.runInNewContext('const WMS_LIGADO = ' + lig + ';\n' + js, { document: { getElementById: () => a } });
      assert.strictEqual(a.style.display, lig ? '' : 'none', 'com o WMS ' + (lig ? 'ligado aparece' : 'desligado (a AMB) fica escondido'));
      assert.ok(x.includes(js), 'o painel mostra o botão pela constante do WMS');
    } }

  /* ═══ 05/12 (passo 3b) — a 📦 caixa fechada inteira e a caixa a abrir: na posição (a linha de baixo dela) e no produto da posição ═══ */
  { const cx = (p) => Object.assign(pos(p.endereco, p.qtd, p.pegou), p);
    const LC = LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { qtd: 12, pegar: [cx({ endereco: 'A-01-01-01', qtd: 10, por_caixa: 10 }), cx({ endereco: 'B-01-01-01', qtd: 2 })], caixa_codigos: ['17891111111118'] }),
      Object.assign({}, LISTA().linhas[1], { qtd: 25, pegar: [cx({ endereco: 'A-01-01-01', qtd: 25, por_caixa: 10 })], caixa_codigos: ['17895555555552'] }),
      Object.assign({}, LISTA().linhas[2], { qtd: 3, pegar: [cx({ endereco: 'B-01-01-01', qtd: 3, por_caixa: 12 })], sem_posicao: 0 })] });
    const tc = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LC }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    const h = tc.el('linhas').innerHTML;
    const daLinha = (sku, q) => '<div class="sku">SKU ' + sku + '</div><div class="qq" title="o que separar">' + q + '</div><div class="ean">' + (sku === 'P1' ? 'EAN 7891111111111' : '') + '</div>';
    const naPos = (e, sku, q, resto) => porGrupo(h).some((x) => x.e === e && x.sku === sku && x.b.includes(daLinha(sku, q) + resto));
    assert.ok(naPos('A-01-01-01', 'P1', 10, '<div class="pos"><span class="cx">📦 1 caixa fechada de 10</span></div>'), 'a caixa fechada inteira');
    assert.ok(naPos('B-01-01-01', 'P1', 2, '</div>'), 'a solta: sem o 📦');
    assert.ok(naPos('A-01-01-01', 'P2', 25, '<div class="pos"><span class="cx">📦 2 fechadas de 10 + abrir 1 e separar 5</span></div>'), 'as fechadas e a aberta na mesma posição');
    assert.ok(naPos('B-01-01-01', 'P3', 3, '<div class="pos"><span class="cx">📦 abrir 1 caixa de 12 e separar 3</span></div>'), 'só a aberta');
    const t = vm.runInContext('caixaTxt', tc.caixa);
    assert.deepStrictEqual([t({}), t(null), t({ resta: 0, por_caixa: 10 }), t({ resta: 5, por_caixa: 1 }), t({ resta: 5 }), t({ resta: 18, por_caixa: 6 }), t({ resta: 8, por_caixa: 6 }), t({ resta: 6, por_caixa: 6 })],
      ['', '', '', '', '', '📦 3 caixas fechadas de 6', '📦 1 fechada de 6 + abrir 1 e separar 2', '📦 1 caixa fechada de 6'], 'do que falta: as fechadas (falta ÷ peças por caixa) e o resto de uma aberta');
    /* (Codex #1147) o bipe parcial: o que falta — tirou 10 dos 25, faltam 15: 1 fechada e 5 de uma aberta (nunca as 2 + 5 de antes) */
    assert.strictEqual(t(cx({ endereco: 'A-01-01-01', qtd: 25, pegou: 10, por_caixa: 10 })), '📦 1 fechada de 10 + abrir 1 e separar 5');
    assert.strictEqual(t(cx({ endereco: 'A-01-01-01', qtd: 25, pegou: 25, por_caixa: 10 })), '', 'feita: nada');
    /* (06/12) no produto da posição, embaixo do nome; e o código da 📦 caixa (o GTIN da embalagem) conta a caixa inteira */
    tc.enter('fPos', 'A-01-01-01'); await folga();
    { const h = tc.el('aqui').innerHTML;
      assert.ok(h.includes('<span>0</span>/10</div><div class="dados"><div class="nome">Lixa 80</div><div class="ids">SKU P1 <span class="sqtd sqtd-mais">×10</span> · EAN&nbsp;7891111111111</div><div class="cxq"><span class="cxi">📦</span>1 caixa fechada de 10</div></div>'), h.slice(0, 900));
      assert.ok(h.includes('<div class="cxq"><span class="cxi">📦</span>2 fechadas de 10 + abrir 1 e separar 5</div>'), 'as fechadas e a aberta (a caixa em destaque)'); }
    tc.rotas['/separar-bipar'] = (p) => ({ ok: true, separado: p.corpo.qtd, lista: semExtras(LC) });
    tc.enter('fProd', '17895555555552'); await folga();
    assert.deepStrictEqual([tc.el('msgBipe').textContent, tc.pedidos.filter((p) => p.caminho === '/separar-bipar').length], ['✓ P2: 10 de 25 (📦 caixa de 10)', 0], 'a caixa: 10 de uma vez');
    tc.enter('fProd', '17895555555552'); await folga();
    tc.enter('fProd', '17895555555552'); await folga();
    assert.deepStrictEqual([tc.el('msgBipe').textContent, vm.runInContext('bipados[chaveDoBipe("L1", "A-01-01-01", "P2")]', tc.caixa)], ['a 📦 caixa tem 10 e faltam 5 — abra a caixa e bipe as peças (a caixa não foi contada)', 20], 'a 3ª caixa passaria dos 25: não conta');
    for (let i = 0; i < 5; i++) tc.enter('fProd', '7895555555555');
    await folga();
    { const c = tc.pedidos.filter((p) => p.caminho === '/separar-bipar').pop().corpo;
      assert.deepStrictEqual([c.sku, c.qtd, c.lido], ['P2', 25, '7895555555555'], 'as 2 caixas e as 5 soltas: saem as 25, no último bipe'); }
    tc.enter('fProd', '17891111111118'); await folga();
    assert.deepStrictEqual([tc.pedidos.filter((p) => p.caminho === '/separar-bipar').pop().corpo.sku, tc.pedidos.filter((p) => p.caminho === '/separar-bipar').pop().corpo.qtd], ['P1', 10], 'a caixa fechada inteira: um bipe');
    /* a posição que não diz as peças por caixa: o código da caixa não conta */
    tc.enter('fPos', 'B-01-01-01'); await folga();
    const nB = tc.pedidos.length;
    tc.enter('fProd', '17891111111118'); await folga();
    assert.deepStrictEqual([tc.el('msgBipe').textContent, tc.pedidos.length], ['esse é o código da 📦 caixa, e esta posição não diz quantas peças vêm nela — abra a caixa e bipe as peças', nB]);
    assert.ok(!/SKU P1[^]*?<div class="cxq">/.test(tc.el('aqui').innerHTML.split('SKU P3')[0]), 'a solta: sem o 📦');
    /* o código da caixa nunca conta como peça (mesmo que seja o único do produto que a pessoa achou) */
    assert.deepStrictEqual([vm.runInContext('codigoDe', tc.caixa)(LC.linhas[1], '17895555555552'), vm.runInContext('codigoDe', tc.caixa)(LC.linhas[1], '7895555555555'), vm.runInContext('codigoDe', tc.caixa)(LC.linhas[1], 'p2'), vm.runInContext('codigoDe', tc.caixa)(LC.linhas[1], '789')], ['caixa', 'peca', 'peca', null]);
    assert.ok(HTML.includes('  .pos .cx{flex-basis:100%;font-size:13px;color:var(--girassol)}') && HTML.includes('  .cxq{display:inline-flex;align-items:center;gap:6px;margin-top:4px;padding:3px 9px 3px 5px;border-radius:8px;background:#3a2a10;border:1px solid var(--girassol);') && HTML.includes('  .cxq .cxi{font-size:22px;line-height:1}'),
      'o 📦 na linha de baixo da posição, na cor de destaque; no produto da posição, a caixa grande num destaque (o dono: "a imagenzinha da caixa com um destaquezinho")'); }

  /* ═══ P — (06/12, passo 9) A LISTA DIVIDIDA. O dono: "Dividir a lista em 1, 2 ou 3 acho legal. Pq lá são 3 estoquistas. Daria pra
     cada um no começo do dia ir pegando um pouco" ═══ */
  { const comPartes = (o, quem2) => { const l = LISTA(o); for (const ln of l.linhas) for (const p of ln.pegar) p.parte = p.endereco === 'B-01-01-01' ? 2 : 1;
      l.partes = [{ n: 1, de: 'A-01-01-01', ate: 'A-01-01-01', quem: 'ana', em: '2026-12-05T13:01:00Z', posicoes: 1, a_pegar: 4, caixas_abertas: 0 },
        { n: 2, de: 'B-01-01-01', ate: 'B-01-01-01', quem: quem2 || null, em: null, posicoes: 1, a_pegar: l.linhas[0].pegar[1].resta, caixas_abertas: 0 }];
      return l; };
    let partePedida = null, depois = null;
    const rotas = { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: comPartes() }), '/localizacao-ver': ver,
      '/separar-parte': (p) => { partePedida = p.corpo; return { ok: true, lista: semExtras(comPartes({}, 'beto')) }; }, '/separar-bipar': () => depois };
    const tp = montar({ hash: '#lista=L1', rotas });
    await folga();
    const pt = () => tp.el('partes').innerHTML;
    assert.deepStrictEqual([tp.el('partes').hidden, tp.el('bipe').hidden, tp.el('linhas').hidden, tp.el('listaParte').hidden], [false, true, true, true], 'aberta sem parte: a pergunta (qual é a sua)');
    assert.ok(pt().includes('Esta lista está dividida em 2 partes — qual é a sua?') && pt().includes('Parte 1 · <span class="nw">A-01-01-01</span>') && /1 posição · <b>4<\/b> pra pegar · \+ o que está fora do WMS · com <b>ana<\/b>/.test(pt()) &&
      pt().includes('data-acao="parte" data-n="2">Pegar</button>') && pt().includes('data-acao="parte" data-n="0">Ver a lista inteira</button>') && !/Parte 2[^]*com <b>/.test(pt()), pt());
    tp.clicar({ acao: 'parte', n: '2' }); await folga();
    assert.deepStrictEqual([partePedida, tp.el('partes').hidden, tp.el('bipe').hidden, tp.el('listaParte').hidden, tp.el('listaParte').innerHTML, tp.location.hash, tp.pilha().slice(-1)[0]],
      [{ id: 'L1', parte: 2 }, true, false, false, '<b>Parte 2 de 2</b><button type="button" data-acao="trocar-parte">trocar</button><br><span class="nw">B-01-01-01</span>', '#lista=L1&parte=2', 'lista L1'], 'a parte 2: dita ao servidor, no endereço');
    assert.deepStrictEqual(porGrupo(tp.el('linhas').innerHTML).map((x) => x.e), ['B-01-01-01'], 'a lista: só a parte 2');
    /* o voltar do celular (as listas) e o avançar: a lista de novo, na parte que estava */
    tp.voltarCelular(); await folga();
    assert.deepStrictEqual([tp.el('cartaListas').hidden, vm.runInContext('parteAtual', tp.caixa)], [false, null]);
    tp.avancarCelular(); await folga();
    assert.deepStrictEqual([tp.el('cartaLista').hidden, tp.el('partes').hidden, vm.runInContext('parteAtual', tp.caixa)], [false, true, 2], 'o avançar: a parte 2 de novo, sem perguntar');
    tp.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([tp.el('msgBipe').textContent, tp.el('aqui').hidden], ['A-01-01-01 é da parte 1 (com ana) — a sua parte: as próximas: B-01-01-01', true]);
    tp.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([tp.el('aqui').hidden, /SKU P1/.test(tp.el('aqui').innerHTML), /SKU P2/.test(tp.el('aqui').innerHTML)], [false, true, false]);
    /* a parte que acaba: o aviso (a lista continua com a outra) e o OK, que volta pras listas */
    depois = { ok: true, separado: 1, lista: semExtras((() => { const l = comPartes({}, 'beto'); l.linhas[0].pegar[1] = Object.assign(pos('B-01-01-01', 1, 1), { parte: 2 }); l.partes[1].a_pegar = 0; return l; })()) };
    tp.enter('fProd', 'P1'); await folga();
    assert.deepStrictEqual([tp.el('concluida').hidden, tp.el('bipe').hidden, /✅ Sua parte terminou/.test(tp.el('concluida').innerHTML), /Parte 2 de 2 · 1 peça\(s\) separada\(s\) dela · a lista continua com a parte 1 \(com ana\)/.test(tp.el('concluida').innerHTML)],
      [false, true, true, true], tp.el('concluida').innerHTML);
    tp.clicar({ acao: 'ok-concluida' }); await folga();
    assert.deepStrictEqual([tp.el('cartaListas').hidden, tp.el('cartaLista').hidden, tp.location.hash], [false, true, ''], 'o OK: as listas');
    vm.runInContext('abrirLista("L1")', tp.caixa); await folga();
    assert.strictEqual(tp.el('partes').hidden, false, 'abrir de novo pelas listas: pergunta a parte');
    /* recarregada na parte (#lista=…&parte=2): direto nela; trocar: a pergunta de novo; a lista inteira: tudo, sem dizer ao servidor */
    const tq = montar({ hash: '#lista=L1&parte=2', rotas });
    await folga();
    assert.deepStrictEqual([tq.el('partes').hidden, /<b>Parte 2 de 2<\/b>/.test(tq.el('listaParte').innerHTML)], [true, true]);
    tq.clicar({ acao: 'trocar-parte' }); await folga();
    assert.deepStrictEqual([tq.el('partes').hidden, tq.el('bipe').hidden], [false, true]);
    partePedida = null;
    tq.clicar({ acao: 'parte', n: '0' }); await folga();
    assert.deepStrictEqual([partePedida, tq.el('listaParte').innerHTML, porGrupo(tq.el('linhas').innerHTML).map((x) => x.e), tq.location.hash],
      [null, '<b>A lista inteira</b> (2 partes)<button type="button" data-acao="trocar-parte">trocar</button>', ['A-01-01-01', 'A-01-01-01', 'B-01-01-01', 'fora'], '#lista=L1&parte=0']);
    /* a caixa aberta de OUTRA parte não segura a tela; a da parte pegada, sim */
    const comCx = () => { const l = comPartes(); l.linhas[1].pegar[0] = Object.assign(pos('A-01-01-01', 2, 2), { parte: 1, por_caixa: 10, caixa_aberta: { tirado: 2, por_caixa: 10, soltas: [] } }); l.partes[0].caixas_abertas = 1; return l; };
    const tr = montar({ hash: '#lista=L1&parte=2', rotas: Object.assign({}, rotas, { '/separar-lista': () => ({ ok: true, lista: comCx() }) }) });
    await folga();
    assert.deepStrictEqual([tr.el('caixa').hidden, tr.el('campoPos').hidden], [true, false], 'a caixa da parte 1 não segura a parte 2');
    const ts = montar({ hash: '#lista=L1&parte=1', rotas: Object.assign({}, rotas, { '/separar-lista': () => ({ ok: true, lista: comCx() }) }) });
    await folga();
    assert.deepStrictEqual([ts.el('caixa').hidden, ts.el('campoPos').hidden], [false, true], 'a da parte 1, sim');
    ts.clicar({ acao: 'trocar-parte' }); await folga();
    assert.deepStrictEqual([ts.el('partes').hidden, ts.el('msgBipe').textContent], [true, '⚠️ Antes de seguir: feche a 📦 caixa aberta de A-01-01-01 (ou ⏹ Encerrar a lista)'], 'trocar de parte com a caixa aberta: não');
    /* criar dividida: o número de partes vai junto (em 1, como antes: sem ele) */
    const tc2 = montar({ rotas: Object.assign({}, rotas, { '/separar-criar': (p) => { partePedida = p.corpo; return { ok: true, lista: semExtras(comPartes()) }; } }) });
    await folga();
    tc2.el('fPartes').value = '3'; tc2.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual([partePedida, tc2.el('partes').hidden], [{ mkt: '', partes: 3 }, false], 'criou dividida: a pergunta da parte');
    /* (Codex #1158) a lista criada devagar: nesse meio, abriu uma dividida e pegou a parte 2 — a criação que volta depois não mexe
       na parte (a etiqueta da parte 1 continua dizendo de quem é) */
    let soltar = null;
    const tv = montar({ rotas: Object.assign({}, rotas, { '/separar-criar': () => new Promise((res) => { soltar = () => res({ ok: true, lista: semExtras(LISTA({ id: 'L9' })) }); }) }) });
    await folga();
    tv.clicar({ acao: 'criar' }); await folga();
    vm.runInContext('abrirLista("L1")', tv.caixa); await folga();
    tv.clicar({ acao: 'parte', n: '2' }); await folga();
    soltar(); await folga();
    assert.deepStrictEqual([vm.runInContext('parteAtual', tv.caixa), vm.runInContext('listaAtual.id', tv.caixa)], [2, 'L1'], 'a parte 2 continua');
    tv.enter('fPos', 'A-01-01-01'); await folga();
    assert.strictEqual(tv.el('msgBipe').textContent, 'A-01-01-01 é da parte 1 (com ana) — a sua parte: as próximas: B-01-01-01');
    /* (Codex #1158) o fora do WMS de cada parte (o "não tem aqui" da parte 2 que não achou outra posição é dela): cada parte vê o
       seu; a lista inteira, tudo; o aviso do fim — da parte e da lista — diz só o da parte (não manda duas pessoas pegar o mesmo) */
    const comFora = () => { const l = comPartes(); l.linhas[2].fora_por_parte = [1, 0];
      l.linhas.push({ chave: 'P4', sku: 'P4', descricao: 'Disco 4', ean: '', qtd: 2, pegar: [], sem_posicao: 2, fora_por_parte: [0, 2], img: null, loc_bling: 'PRAT 4', codigos: [], caixa_codigos: [] }); return l; };
    const rf = Object.assign({}, rotas, { '/separar-lista': () => ({ ok: true, lista: comFora() }) });
    const foraNa = (t) => porGrupo(t.el('linhas').innerHTML).filter((x) => x.e === 'fora').map((x) => x.sku + '×' + x.q);
    const tf0 = montar({ hash: '#lista=L1', rotas: rf }); await folga();
    assert.ok(/Parte 1 ·[^]*\+ o que está fora do WMS[^]*Parte 2 ·[^]*\+ o que está fora do WMS/.test(tf0.el('partes').innerHTML), 'na pergunta: as duas partes com fora do WMS');
    const tf1 = montar({ hash: '#lista=L1&parte=1', rotas: rf }), tf2 = montar({ hash: '#lista=L1&parte=2', rotas: rf }), tfi = montar({ hash: '#lista=L1&parte=0', rotas: rf });
    await folga();
    assert.deepStrictEqual([foraNa(tf1), foraNa(tf2), foraNa(tfi)], [['P3×1'], ['P4×2'], ['P3×1', 'P4×2']], 'cada parte, o seu; a lista inteira, tudo');
    const avisos = (t) => [...t.el('concluida').innerHTML.matchAll(/Fora do WMS: pegue (\d+) × (P\d)/g)].map((m) => m[2] + '×' + m[1]);
    vm.runInContext('mostrarConcluida(listaAtual)', tf2.caixa); vm.runInContext('mostrarConcluida(listaAtual)', tf1.caixa); vm.runInContext('mostrarConcluida(listaAtual)', tfi.caixa);
    assert.deepStrictEqual([avisos(tf2), avisos(tf1), avisos(tfi)], [['P4×2'], ['P3×1'], ['P3×1', 'P4×2']], 'a lista que conclui: o fora do WMS de quem está na parte');
    vm.runInContext('mostrarParteFeita(listaAtual)', tf2.caixa);
    assert.deepStrictEqual(avisos(tf2), ['P4×2'], 'a parte 2 que acaba: o dela');
    /* a lista de antes (sem o fora de cada parte): o fora do WMS é da parte 1 */
    const tg2 = montar({ hash: '#lista=L1&parte=2', rotas }), tg1 = montar({ hash: '#lista=L1&parte=1', rotas }); await folga();
    vm.runInContext('mostrarConcluida(listaAtual)', tg2.caixa); vm.runInContext('mostrarConcluida(listaAtual)', tg1.caixa);
    assert.deepStrictEqual([avisos(tg2), avisos(tg1)], [[], ['P3×1']]); }

  /* (Codex #1165) a recusa que vem com a lista onde a SUA parte acabou (outra pessoa pegou o resto dela): o "Sua parte terminou" abre por
     cima — e o que fazer com as peças na mão vai nele (o OK dele volta pras listas: a mensagem de baixo some com a tela) */
  { const partes = (pegouA) => { const l = LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, pegouA), pos('B-01-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, pegouA)] }), LISTA().linhas[2]] });
      for (const ln of l.linhas) for (const p of ln.pegar) p.parte = p.endereco === 'B-01-01-01' ? 2 : 1;
      l.partes = [{ n: 1, de: 'A-01-01-01', ate: 'A-01-01-01', quem: 'ana', posicoes: 1, a_pegar: pegouA ? 0 : 4, caixas_abertas: 0 }, { n: 2, de: 'B-01-01-01', ate: 'B-01-01-01', quem: null, posicoes: 1, a_pegar: 1, caixas_abertas: 0 }];
      return l; };
    const tr = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: partes(0) }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-parte': () => ({ ok: true, lista: partes(0) }),
      '/separar-bipar': () => ({ _st: 400, ok: false, mudou: true, resta: 0, por: ['beto'], lista: semExtras(partes(2)), erro: 'nesta posição a lista manda separar 0 — não 2 (beto já separou daqui)' }) } });
    await folga();
    tr.clicar({ acao: 'parte', n: '1' }); await folga();
    tr.enter('fPos', 'A-01-01-01'); await folga();
    tr.enter('fProd', '7891111111111'); tr.enter('fProd', '7891111111111'); await folga();
    const q = tr.el('concluida');
    assert.ok(!q.hidden && q.innerHTML.includes('✅ Sua parte terminou') &&
      q.innerHTML.includes('<div class="sem">⚠️ Não separou: nesta posição a lista manda separar 0 — não 2 (beto já separou daqui) — devolva as 2 peças na posição</div>'), q.innerHTML);
    assert.strictEqual(tr.el('msgBipe').textContent, '⚠️ Não separou: nesta posição a lista manda separar 0 — não 2 (beto já separou daqui) — devolva as 2 peças na posição', 'e embaixo também'); }
  /* ═══ J — (06/12) DUAS PESSOAS NA MESMA LISTA AO MESMO TEMPO. O dono: "Reve essa parte da separação dos estoquistas, to c medo q
     de erro, bipando ao mesmo tempo" ═══ */
  { const comA = (pegouP1) => semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, pegouP1), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] }));
    let doServidor = comA(0), bipe = null;
    const rotas = { '/separar-lista': () => ({ ok: true, lista: doServidor }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver, '/separar-bipar': () => bipe };
    const tj = montar({ hash: '#lista=L1', rotas });
    await folga();
    const produtos = () => [...tj.el('aqui').innerHTML.matchAll(/SKU (P\d)/g)].map((m) => m[1]);
    /* a etiqueta da posição: a lista de AGORA junto — a outra pessoa separou os 2 P1 da A-01: só o P2 aparece */
    doServidor = comA(2);
    tj.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([tj.pedidos.slice(-2).map((p) => p.url), produtos()], [[marca.PREFIXO + '/localizacao-ver?codigo=A-01-01-01', marca.PREFIXO + '/separar-lista?id=L1&leve=1'], ['P2']], 'o P1 que o outro separou não aparece');
    /* sem ela (a rede piscou): segue com a da tela */
    doServidor = comA(0);
    vm.runInContext('mostrarLista(' + JSON.stringify(comA(0)) + ')', tj.caixa);
    tj.rotas['/separar-lista'] = () => 'sem-rede';
    tj.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tj.caixa), produtos()], ['A-01-01-01', ['P1', 'P2']], 'sem a lista de agora: a da tela');
    tj.rotas['/separar-lista'] = () => ({ ok: true, lista: doServidor });
    /* a lista que a outra pessoa concluiu: a tela de concluída, sem a posição */
    doServidor = Object.assign(comA(2), { estado: 'concluida', aberta: false, fechada_por: 'beto' });
    tj.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tj.caixa), tj.el('bipe').hidden], [null, true], 'fechou: sem bipe');
    /* O BIPE RECUSADO PORQUE O OUTRO PEGOU PRIMEIRO: a tela se atualiza e diz o que fazer com as peças na mão */
    { const tk = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver, '/separar-bipar': () => bipe } });
      await folga();
      tk.enter('fPos', 'A-01-01-01'); await folga();
      tk.rotas['/separar-lista'] = () => ({ ok: true, lista: comA(1) });
      bipe = { _st: 400, ok: false, mudou: true, resta: 1, por: ['beto'], lista: comA(1), erro: 'nesta posição a lista manda separar 1 — não 2 (beto já separou daqui)' };
      tk.enter('fProd', 'P1'); await folga(); tk.enter('fProd', 'P1'); await folga();
      assert.deepStrictEqual([tk.el('msgBipe').textContent, tk.el('msgBipe').className, vm.runInContext('listaAtual.linhas[0].pegar[0].resta', tk.caixa), /<span>0<\/span>\/1<\/div>/.test(tk.el('aqui').innerHTML)],
        ['⚠️ Não separou: nesta posição a lista manda separar 1 — não 2 (beto já separou daqui) — bipe de novo só 1 e devolva 1 na posição', 'msg erro', 1, true], 'a tela com o 1 que falta, e o que fazer');
      /* já foi tudo: devolva as que pegou; a posição sai */
      bipe = { _st: 400, ok: false, mudou: true, resta: 0, por: ['beto'], lista: comA(2), erro: 'desta posição já foi tudo o que a lista mandava (beto já separou daqui)' };
      tk.enter('fProd', 'P1'); await folga();
      assert.deepStrictEqual([tk.el('msgBipe').textContent, [...tk.el('aqui').innerHTML.matchAll(/SKU (P\d)/g)].map((m) => m[1])],
        ['⚠️ Não separou: desta posição já foi tudo o que a lista mandava (beto já separou daqui) — devolva a peça na posição', ['P2']], 'já foi tudo: devolva; a posição sem o P1');
      /* com 2 na mão: as 2 peças */
      tk.rotas['/separar-lista'] = () => ({ ok: true, lista: LISTA() });
      vm.runInContext('mostrarLista(' + JSON.stringify(LISTA()) + ')', tk.caixa);
      tk.enter('fPos', 'A-01-01-01'); await folga();
      bipe = { _st: 400, ok: false, mudou: true, resta: 0, por: ['beto'], lista: comA(2), erro: 'desta posição já foi tudo o que a lista mandava (beto já separou daqui)' };
      tk.enter('fProd', 'P1'); await folga(); tk.enter('fProd', 'P1'); await folga();
      assert.strictEqual(tk.el('msgBipe').textContent, '⚠️ Não separou: desta posição já foi tudo o que a lista mandava (beto já separou daqui) — devolva as 2 peças na posição');
      /* a recusa que não é da lista que mudou (sem a lista): como antes */
      bipe = { _st: 400, ok: false, erro: 'o que foi bipado (X) não é P2 — confira o produto (nada foi separado)' };
      tk.enter('fProd', 'P2'); await folga(); tk.enter('fProd', 'P2'); await folga();
      assert.ok(/^Não separou: /.test(tk.el('msgBipe').textContent), tk.el('msgBipe').textContent); }
    /* A PARTE QUE ESTÁ COM OUTRA PESSOA: pergunta; o sim pega (forcar), o não fica */
    { const comPartes = () => { const l = LISTA(); for (const ln of l.linhas) for (const p of ln.pegar) p.parte = p.endereco === 'B-01-01-01' ? 2 : 1;
        l.partes = [{ n: 1, de: 'A-01-01-01', ate: 'A-01-01-01', quem: null, posicoes: 1, a_pegar: 4, caixas_abertas: 0 }, { n: 2, de: 'B-01-01-01', ate: 'B-01-01-01', quem: 'beto', posicoes: 1, a_pegar: 1, caixas_abertas: 0 }]; return l; };
      const pedidosParte = [];
      const tp = montar({ hash: '#lista=L1', confirmar: 'manual', rotas: { '/separar-lista': () => ({ ok: true, lista: comPartes() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
        '/separar-parte': (p) => { pedidosParte.push(p.corpo); return p.corpo.forcar ? { ok: true, lista: semExtras(comPartes()) } : { _st: 409, ok: false, com: 'beto', erro: 'a parte 2 está com beto' }; } } });
      await folga();
      tp.clicar({ acao: 'parte', n: '2' }); await folga();
      assert.deepStrictEqual([pedidosParte, tp.el('quadro').hidden, textoDaPergunta(tp.el('quadro').innerHTML), vm.runInContext('parteAtual', tp.caixa)],
        [[{ id: 'L1', parte: 2 }], false, '👤 A parte 2 está com beto\n• se você pegar, vocês dois vão às mesmas posições\n• pegue só se for ajudar ou cobrir beto', null], 'pergunta');
      tp.clicar({ acao: 'conf-nao' }); await folga();
      assert.deepStrictEqual([pedidosParte.length, vm.runInContext('parteAtual', tp.caixa), tp.el('partes').hidden], [1, null, false], 'o não: fica na pergunta das partes');
      tp.clicar({ acao: 'parte', n: '2' }); await folga();
      tp.clicar({ acao: 'conf-sim' }); await folga();
      assert.deepStrictEqual([pedidosParte.slice(1), vm.runInContext('parteAtual', tp.caixa), tp.el('partes').hidden], [[{ id: 'L1', parte: 2 }, { id: 'L1', parte: 2, forcar: true }], 2, true], 'o sim: pega'); } }

  /* ═══ (v123 — revisão de 08/12) A 📦 CAIXA ABERTA DE OUTRA LISTA: o produto fica parado na posição — o aviso no card, sem o ✓ e
     sem o !, e o bipe dele não conta (nada vai pro servidor); o outro produto da posição segue ═══ */
  { const comTrava = () => { const l = LISTA(); l.linhas[0].pegar[0] = Object.assign(pos('A-01-01-01', 2, 0), { caixa_de_outra: { quem: 'adriano' } }); return l; };
    const posts = [];
    const tt = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: comTrava() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': (p) => { posts.push(p.corpo); return { ok: true, separado: p.corpo.qtd, lista: comTrava() }; } } });
    await folga();
    tt.enter('fPos', 'A-01-01-01'); await folga();
    const h = tt.el('aqui').innerHTML;
    assert.deepStrictEqual([h.split('<div class="nconf">🔒 A 📦 caixa aberta aqui é de outra lista (com adriano) — ela fecha antes. Separe as outras posições e volte aqui</div>').length, (h.match(/data-acao="nao-tem"/g) || []).length, h.includes('data-acao="nao-tem" data-i="0"')],
      [2, 1, false], 'o aviso no card do P1, sem o ! dele (o P2 continua com o dele)');
    tt.enter('fProd', 'P1'); await folga(); tt.enter('fProd', 'P1'); await folga();
    assert.deepStrictEqual([tt.el('msgBipe').textContent, tt.el('msgBipe').className, posts.length, /<span>0<\/span>\/2<\/div>/.test(tt.el('aqui').innerHTML), tt.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0"')],
      ['🔒 a 📦 caixa aberta de P1 aqui é de outra lista (com adriano) — ela fecha antes: não pegue daqui agora (nada foi contado)', 'msg erro', 0, true, false], 'o bipe do P1: não conta, nada vai');
    tt.enter('fProd', 'P2'); await folga(); tt.enter('fProd', 'P2'); await folga();
    assert.deepStrictEqual(posts.map((x) => [x.sku, x.qtd]), [['P2', 2]], 'o P2 da mesma posição segue');
    /* o todo bipado que esperava (a pessoa na posição — "Esperar"): com a caixa de outra lista, o ✓ Separar some */
    const tu = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => ({ _st: 409, ok: false, ocupada: [{ codigo: 'A-01-01-01', quem: 'lucas', empresa: 'girassol' }], erro: 'A-01-01-01 está com lucas' }) } });
    await folga();
    tu.enter('fPos', 'A-01-01-01'); await folga();
    tu.enter('fProd', 'P1'); await folga(); tu.enter('fProd', 'P1'); await folga();
    assert.ok(tu.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0">✓ Separar os 2</button>'), 'a pessoa na posição: o ✓ Separar espera');
    tu.rotas['/separar-lista'] = () => ({ ok: true, lista: comTrava() });
    tu.enter('fPos', 'A-01-01-01'); await folga();
    assert.deepStrictEqual([tu.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0"'), tu.el('aqui').innerHTML.includes('🔒 A 📦 caixa aberta aqui é de outra lista')], [false, true], 'a caixa de outra lista: sem o ✓ Separar');
    /* o bipe SEM RESPOSTA continua: o ↻ Enviar de novo é o mesmo bipe (se ele tirou, o servidor diz o de antes) */
    const tv = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver, '/separar-bipar': () => 'sem-rede' } });
    await folga();
    tv.enter('fPos', 'A-01-01-01'); await folga();
    tv.enter('fProd', 'P1'); await folga(); tv.enter('fProd', 'P1'); await folga();
    vm.runInContext('listaAtual = ' + JSON.stringify(comTrava()) + '; mostrarPosicao();', tv.caixa);   /* (a lista de agora com a caixa de outra — a trava do sem resposta segura a etiqueta) */
    assert.deepStrictEqual([tv.el('aqui').innerHTML.includes('data-acao="tirar" data-i="0">↻ Enviar de novo</button>'), tv.el('aqui').innerHTML.includes('🔒 A 📦 caixa aberta aqui é de outra lista')], [true, true], 'sem resposta: o ↻ Enviar de novo continua');
    tv.enter('fProd', 'P1'); await folga();
    assert.ok(/^o bipe de P1 aqui ficou sem resposta/.test(tv.el('msgBipe').textContent), 'o bipe dele: o aviso do sem resposta vem antes'); }
  /* ═══ X — (06/12, b3 2ª parte) A 📦 CAIXA ABERTA. O dono: "abrir uma, separar o necessário, dizer pra onde vão as peças que
     sobraram (a posição de unidade solta daquele produto) … Nunca deixar uma caixa master semiaberta"; "pergunta pro estoquista
     confirmar se só aquela que mudou ou se todas da posição também mudam" ═══ */
  { const comCaixa = (o) => LISTA(Object.assign({ a_pegar: 0, caixas_abertas: 1, linhas: [
      { chave: 'P1', sku: 'P1', descricao: 'Lixa 80', ean: '7891111111111', qtd: 3, pegar: [Object.assign(pos('A-01-01-01', 3, 3), { por_caixa: 10, caixa_aberta: { tirado: 3, por_caixa: 10, soltas: ['B-01-01-01'] } })], sem_posicao: 0, img: null, loc_bling: '', codigos: [], caixa_codigos: [] },
    ] }, o));
    let resposta = null;
    const rotas = { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: comCaixa() }), '/localizacao-ver': ver,
      '/separar-caixa': () => resposta };
    const tx = montar({ hash: '#lista=L1', rotas });
    await folga();
    const passo = () => tx.el('cxPasso').innerHTML;
    assert.deepStrictEqual([tx.el('caixa').hidden, tx.el('campoPos').hidden, tx.el('cxTit').innerHTML, /A caixa tinha <b>10<\/b>\?/.test(passo()), /data-acao="cx-sim">Sim, tinha 10</.test(passo()), /data-acao="cx-nao">Não</.test(passo()), tx.el('campoSolta').hidden, tx.el('cxVoltar').hidden],
      [false, true, '📦 Você abriu uma caixa em <span class="nw">A-01-01-01</span> e separou 3 dela<div class="cx-sku">P1</div>', true, true, true, true, true], 'a lista com a caixa aberta: o passo 1, no lugar da etiqueta da posição');
    assert.ok(/📦 caixa aberta: falta fechar/.test(tx.el('linhas').innerHTML) && !/✅ separado/.test(tx.el('linhas').innerHTML), 'na lista: falta fechar a caixa (ainda não é o verde)');
    /* a trava: o ← Listas e o voltar do celular não vão (a etiqueta de outra posição nem tem campo) */
    tx.clicar({ acao: 'voltar' }); await folga();
    assert.deepStrictEqual([tx.el('cartaLista').hidden, tx.el('msgBipe').textContent], [false, '⚠️ Antes de seguir: feche a 📦 caixa aberta de A-01-01-01 (ou ⏹ Encerrar a lista)']);
    tx.voltarCelular(); await folga();
    assert.deepStrictEqual([tx.el('cartaLista').hidden, tx.ip(), tx.pilha()], [false, 1, [null, 'lista L1']], 'o voltar do celular: a lista fica');
    vm.runInContext('posicaoBipada', tx.caixa)();
    tx.sons.length = 0; tx.el('fPos').value = 'B-01-01-01'; vm.runInContext('posicaoBipada()', tx.caixa); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', tx.caixa), tx.pedidos.filter((x) => x.caminho === '/localizacao-ver').length, tx.sons.slice()], [null, 0, ['erro']], 'a etiqueta de outra posição: nada (o som do bipe com erro)');
    /* Sim, tinha 10: leve as 7 pra B-01-01-01 (a sugestão) e bipe a etiqueta */
    tx.clicar({ acao: 'cx-sim' });
    assert.deepStrictEqual([/Leve as <b>7<\/b> que sobraram pra <b class="nw">B-01-01-01<\/b> \(as soltas dele\) e bipe a etiqueta dela\./.test(passo()), tx.el('campoSolta').hidden, tx.el('cxVoltar').hidden, tx.el('bipe').getAttribute('data-vez'), tx.el('fSolta').focos > 0],
      [true, false, false, 'solta', true], 'o passo 2: o campo da posição das soltas (o 📷 dele aceso)');
    /* sem resposta: o mesmo envio de novo (não muda duas vezes); a recusa (4xx): o próximo é outro */
    resposta = 'sem-rede';
    tx.sons.length = 0; tx.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual(tx.sons.slice(), ['erro'], '(06/12) sem resposta: o som do bipe com erro');
    const p1 = tx.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo;
    assert.deepStrictEqual([p1.id, p1.endereco, p1.sku, p1.tinha, p1.todas, p1.para, /^cxa-/.test(p1.envio), /Não deu pra saber se fechou/.test(tx.el('msgBipe').textContent)], ['L1', 'A-01-01-01', 'P1', 10, false, 'B-01-01-01', true, true]);
    resposta = 'sem-rede';
    tx.enter('fSolta', 'B-01-01-01'); await folga();
    assert.strictEqual(tx.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.envio, p1.envio, 'o mesmo envio');
    resposta = { _st: 400, ok: false, erro: 'B-01-01-01 é área de defeito — as que sobraram da caixa vão pra uma posição do estoque bom' };
    tx.sons.length = 0; tx.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual(tx.sons.slice(), ['erro'], '(06/12) a recusa: o com erro');
    assert.deepStrictEqual([tx.el('msgBipe').textContent, tx.el('caixa').hidden], ['Não fechou: B-01-01-01 é área de defeito — as que sobraram da caixa vão pra uma posição do estoque bom', false]);
    resposta = { ok: true, fechadas: 2, por_caixa: 10, sobra: 7, para: 'B-01-01-01', ajuste: 0, bling: { ok: true }, lista: comCaixa({ estado: 'concluida', aberta: false, caixas_abertas: 0 }) };
    tx.sons.length = 0; tx.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual(tx.sons.slice(), ['ok'], '(06/12) fechou: o lido');
    const p2 = tx.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo;
    assert.deepStrictEqual([p2.para, p2.envio !== p1.envio, tx.el('msgBipe').textContent, tx.el('concluida').hidden, tx.el('bipe').hidden], ['B-01-01-01', true, '✓ Caixa fechada: 7 em B-01-01-01', false, true], 'depois da recusa, o mesmo pedido é outro envio; fechou: a lista concluiu');
    /* Não: quantas tinha, e só esta ou todas — (o número que não serve, e "todas" com caixa de 1) */
    const ty = montar({ hash: '#lista=L1', rotas: Object.assign({}, rotas, { '/separar-caixa': () => resposta }) });
    await folga();
    ty.clicar({ acao: 'cx-nao' });
    assert.ok(/<input id="fCxTinha" inputmode="numeric"/.test(ty.el('cxPasso').innerHTML) && /data-acao="cx-so">Só esta era diferente</.test(ty.el('cxPasso').innerHTML) && /data-acao="cx-todas">Todas têm essa quantidade</.test(ty.el('cxPasso').innerHTML) && !ty.el('cxVoltar').hidden);
    ty.el('fCxTinha').value = '2'; ty.clicar({ acao: 'cx-so' });
    assert.strictEqual(ty.el('msgBipe').textContent, 'quantas peças tinha a caixa? (pelo menos as 3 que saíram dela)');
    ty.el('fCxTinha').value = '12'; ty.clicar({ acao: 'cx-todas' });
    assert.deepStrictEqual([/A caixa tinha 12 — e todas de <span class="nw">A-01-01-01<\/span> também\./.test(ty.el('cxPasso').innerHTML), /Leve as <b>9<\/b>/.test(ty.el('cxPasso').innerHTML)], [true, true]);
    ty.clicar({ acao: 'cx-voltar' });
    assert.deepStrictEqual([/A caixa tinha <b>10<\/b>\?/.test(ty.el('cxPasso').innerHTML), ty.el('campoSolta').hidden], [true, true], 'o voltar do passo: a pergunta de novo');
    ty.clicar({ acao: 'cx-nao' }); ty.el('fCxTinha').value = '12'; ty.clicar({ acao: 'cx-so' });
    assert.ok(/A caixa tinha 12 — só ela\./.test(ty.el('cxPasso').innerHTML));
    resposta = { ok: true, fechadas: 2, por_caixa: 10, sobra: 9, para: 'B-01-01-01', ajuste: 2, bling: { ok: false, erro: 'o Bling caiu' }, lista: comCaixa({ linhas: LISTA().linhas, caixas_abertas: 0, a_pegar: 6 }) };
    ty.sons.length = 0; ty.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual(ty.sons.slice(), ['ok'], '(06/12) fechou, só o Bling não subiu: o lido (a caixa fechou)');
    assert.deepStrictEqual([ty.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.tinha, ty.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.todas, ty.el('msgBipe').textContent, ty.el('caixa').hidden, ty.el('campoPos').hidden, ty.el('bipe').getAttribute('data-vez')],
      [12, false, '✓ Caixa fechada: 9 em B-01-01-01 · A-01-01-01 ficou com 2 × 10 — ⚠️ a localização no Bling não subiu agora: o Bling caiu', true, false, 'pos'], 'fechou, a lista segue: a etiqueta da posição de novo');
    /* a caixa que tinha só as que saíram: sem sobra, o ✓ Pronto (sem posição) */
    const tz = montar({ hash: '#lista=L1', rotas: Object.assign({}, rotas, { '/separar-caixa': () => resposta }) });
    await folga();
    tz.clicar({ acao: 'cx-nao' }); tz.el('fCxTinha').value = '3'; tz.clicar({ acao: 'cx-so' });
    assert.deepStrictEqual([/Não sobrou nada: a caixa vazia sai/.test(tz.el('cxPasso').innerHTML), /data-acao="cx-pronto"/.test(tz.el('cxPasso').innerHTML), tz.el('campoSolta').hidden], [true, true, true]);
    resposta = { ok: true, mudou: true, aviso: 'A-01-01-01 foi contada ou mexida depois da separação (tem 24) — a caixa não fecha por aqui: quem contou depois manda', lista: comCaixa({ linhas: LISTA().linhas, caixas_abertas: 0, a_pegar: 6 }) };
    tz.sons.length = 0; tz.clicar({ acao: 'cx-pronto' }); await folga();
    assert.deepStrictEqual(tz.sons.slice(), ['erro'], '(06/12) a posição mudou: a caixa não fechou — o com erro');
    assert.deepStrictEqual([tz.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.para, tz.el('msgBipe').textContent, tz.el('msgBipe').className],
      [undefined, '⚠️ A-01-01-01 foi contada ou mexida depois da separação (tem 24) — a caixa não fecha por aqui: quem contou depois manda', 'msg alerta']);
    /* a lista que não gravou: o passo continua, com o mesmo envio */
    const tw = montar({ hash: '#lista=L1', rotas: Object.assign({}, rotas, { '/separar-caixa': () => resposta }) });
    await folga();
    tw.clicar({ acao: 'cx-sim' });
    resposta = { ok: true, fechadas: 2, sobra: 7, para: 'B-01-01-01', lista_sem_gravar: true, aviso: 'a caixa fechou na contagem, mas a lista não gravou — faça de novo (não muda duas vezes)', lista: comCaixa() };
    tw.sons.length = 0; tw.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual(tw.sons.slice(), ['erro'], '(06/12) a lista não gravou (o passo continua): o com erro');
    const e1 = tw.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.envio;
    assert.deepStrictEqual([tw.el('caixa').hidden, tw.el('campoSolta').hidden, /a lista não gravou/.test(tw.el('msgBipe').textContent)], [false, false, true]);
    tw.enter('fSolta', 'B-01-01-01'); await folga();
    assert.strictEqual(tw.pedidos.filter((x) => x.caminho === '/separar-caixa').pop().corpo.envio, e1, 'de novo: o mesmo envio');
    /* (06/12) a posição das soltas bipada com o fechar ainda no ar: não vai, e é o com erro */
    tw.rotas['/separar-caixa'] = () => new Promise(() => {});
    tw.enter('fSolta', 'B-01-01-01'); await folga();
    const nCx = tw.pedidos.filter((x) => x.caminho === '/separar-caixa').length;
    tw.sons.length = 0; tw.enter('fSolta', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([tw.sons.slice(), tw.pedidos.filter((x) => x.caminho === '/separar-caixa').length], [['erro'], nCx], 'com a resposta no ar');
    assert.ok(HTML.includes("botaoCamera($('fSolta'))") && HTML.includes("semTeclado($('fSolta'))"), 'a câmera e o campo sem o teclado também na posição das soltas');
    /* o ÚLTIMO bipe da posição abre a caixa: a resposta traz a caixa aberta — a tela vai direto pra ela (não pra próxima posição) */
    const antes = LISTA({ linhas: [{ chave: 'P1', sku: 'P1', descricao: 'Lixa 80', ean: '7891111111111', qtd: 3, pegar: [Object.assign(pos('A-01-01-01', 3), { por_caixa: 10 })], sem_posicao: 0, img: null, loc_bling: '', codigos: [], caixa_codigos: [] }] });
    const tb = montar({ hash: '#lista=L1', rotas: Object.assign({}, rotas, { '/separar-lista': () => ({ ok: true, lista: antes }), '/separar-bipar': () => ({ ok: true, separado: 3, lista: semExtras(comCaixa()) }) }) });
    await folga();
    tb.enter('fPos', 'A-01-01-01'); await folga();
    for (let i = 0; i < 3; i++) { tb.enter('fProd', 'P1'); await folga(); }
    assert.deepStrictEqual([tb.el('msgBipe').textContent, tb.el('caixa').hidden, tb.el('campoPos').hidden, tb.el('aqui').hidden, tb.el('campoProd').hidden, vm.runInContext('posAtual', tb.caixa), tb.el('bipe').getAttribute('data-vez'), tb.ip()],
      ['✓ Separou 3 × P1 de A-01-01-01 · agora feche a 📦 caixa aberta', false, true, true, true, null, 'cx', 1]); }

  /* ═══ K — (07/12) O FORA DO WMS: CONTAR NA POSIÇÃO E SEPARAR DELA. O dono: "Se tiver sem WMS, manda o funcionário informar e só
     depois libera … ele vai contar, informar a posição. aí DEPOIS ele vai pegar e bipar a separação WMS" ═══ */
  { const LK = LISTA({ a_contar: 1 });
    const verK = (p) => { const c = new URL('http://x' + p.url).searchParams.get('codigo').toUpperCase();
      return c === 'B-01-01-01' ? { ok: true, endereco: { codigo: 'B-01-01-01' }, itens: [{ sku: 'P3', qtd: 9, empresa: 'good' }, { sku: 'p3', qtd: 2 }] }
        : c === 'D-01-01-01' ? { ok: true, endereco: { codigo: 'D-01-01-01' }, defeito: true, itens: [] } : { ok: true, endereco: null, codigo: c }; };
    const depois = LISTA({ a_contar: 0, linhas: [LK.linhas[0], LK.linhas[1], Object.assign({}, LK.linhas[2], { pegar: [pos('B-01-01-01', 1)], sem_posicao: 0 })] });
    let respContar = [{ _st: 409, ok: false, ocupada: [{ codigo: 'B-01-01-01', quem: 'lucas', empresa: 'gira' }], erro: 'B-01-01-01 está com lucas — pra contar, tire ele da posição (nada foi contado)' },
      { ok: true, contou: { codigo: 'B-01-01-01', qtd: 4 }, achou: 1, sem_posicao: 0, pegar: [{ endereco: 'B-01-01-01', qtd: 1 }], lista: semExtras(depois), bling: { ok: true } }];
    const tk = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LK }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': verK,
      '/separar-contar': () => respContar.shift() } });
    await folga();
    /* a linha fora do WMS: o que fazer e o botão */
    assert.ok(tk.el('linhas').innerHTML.includes('⚠️ 1 unidade sem posição · no Bling: <b>PRATELEIRA 9</b></div><div class="ct-linha"><button type="button" class="principal" data-acao="contar" data-k="P3">📍 Cadastrar posição</button></div>'));
    assert.deepStrictEqual([tk.el('fContPos').getAttribute('inputmode'), HTML.includes("botaoCamera($('fContPos'));")], ['none', true], 'a etiqueta pelo leitor (sem o teclado) e a câmera do celular');
    /* a quantidade quebrada e o sem SKU: como hoje, sem o botão */
    { const h = vm.runInContext('htmlDasLinhas(' + JSON.stringify(LISTA({ linhas: [LISTA().linhas[0], { chave: 'M', sku: 'M', descricao: 'Metro', ean: '', qtd: 1.5, pegar: [], sem_posicao: 1.5, fracionada: true }, { chave: '', sku: '(sem SKU)', descricao: 'x', ean: '', qtd: 1, pegar: [], sem_posicao: 1 }] })) + ')', tk.caixa);
      assert.ok(h.includes('quantidade quebrada — separe como hoje') && h.includes('⚠️ 1 unidade sem posição</div>') && !h.includes('data-acao="contar"'), h);
      assert.ok(vm.runInContext('htmlDasLinhas(' + JSON.stringify(LISTA({ linhas: [{ chave: 'K', sku: 'K', descricao: 'k', ean: '', qtd: 5, pegar: [], sem_posicao: 5 }] })) + ')', tk.caixa).includes('⚠️ 5 unidades sem posição'), 'o plural'); }
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    assert.deepStrictEqual([tk.el('contar').hidden, tk.el('ctSub').innerHTML, tk.el('ctCampoPos').hidden, tk.el('ctCampoQtd').hidden, tk.el('ctOk').hidden, tk.el('fContPos').focos > 0],
      [false, '<b>Sem contar</b><br>SKU <b>P3</b> · 1 pra separar · no Bling: <b>PRATELEIRA 9</b>', false, true, true, true], 'o quadro: o produto e a etiqueta da posição');
    /* a etiqueta que não está cadastrada, a área de defeito: não segue */
    tk.enter('fContPos', 'zz-1'); await folga();
    assert.deepStrictEqual([tk.el('msgContar').textContent, tk.el('ctCampoQtd').hidden, tk.sons.slice(-1)], ['ZZ-1 não está cadastrado — confira a etiqueta', true, ['erro']]);
    tk.enter('fContPos', 'd-01-01-01'); await folga();
    assert.deepStrictEqual([tk.el('msgContar').textContent, tk.el('ctCampoQtd').hidden], ['D-01-01-01 é área de defeito — conte P3 onde está o estoque bom', true]);
    /* a posição: o que o WMS tinha dela ali (o da vizinha, não) e quantas tem */
    tk.enter('fContPos', 'b-01-01-01'); await folga();
    assert.deepStrictEqual([tk.el('ctPos').innerHTML, tk.el('ctCampoPos').hidden, tk.el('ctCampoQtd').hidden, tk.el('ctOk').hidden, tk.el('ctOutra').hidden, tk.el('msgContar').textContent, tk.sons.slice(-1)],
      ['📍 <span class="nw">B-01-01-01</span> · o WMS tinha 2 aqui', true, false, false, false, '', ['ok']]);
    for (const v of ['', '0', 'x', '1.5']) { tk.el('fContQtd').value = v; tk.clicar({ acao: 'ct-ok' }); await folga(); }
    assert.deepStrictEqual([tk.el('msgContar').textContent, tk.pedidos.filter((p) => p.caminho === '/separar-contar').length],
      ['conte as peças de P3 em B-01-01-01 e digite quantas (pelo menos 1 — não está aqui? ↩ Outra posição)', 0], 'quantas: um número, pelo menos 1');
    /* a posição com outra pessoa contando: pergunta (nada contado); tirar ela manda quem a tela mostrou */
    tk.enter('fContQtd', '4'); await folga();
    assert.deepStrictEqual([tk.el('ctPergunta').hidden, /👤 <b>B-01-01-01 está com lucas<\/b> agora \(contando no Mapeamento\)/.test(tk.el('ctPergunta').innerHTML), tk.el('contar').hidden], [false, true, false]);
    tk.clicar({ acao: 'ct-tirar' }); await folga();
    const cts = tk.pedidos.filter((p) => p.caminho === '/separar-contar').map((p) => p.corpo), semEnvio = (c) => { const o = Object.assign({}, c); delete o.envio; return o; };
    /* (Codex #1167) o código do envio: o mesmo enquanto vai a MESMA contagem (a repetição não conta duas vezes) */
    assert.ok(/^cnt-[a-z0-9]+-[a-z0-9]+$/.test(cts[0].envio) && cts[0].envio.length >= 8 && cts[1].envio === cts[0].envio, 'o envio da contagem: ' + JSON.stringify(cts));
    assert.deepStrictEqual(cts.map(semEnvio), [{ id: 'L1', sku: 'P3', parte: 0, codigo: 'B-01-01-01', qtd: 4 }, { id: 'L1', sku: 'P3', parte: 0, codigo: 'B-01-01-01', qtd: 4, tirar: [{ codigo: 'B-01-01-01', quem: 'lucas', empresa: 'gira' }] }]);
    /* contou: o quadro fecha, a lista é a de agora e a tela vai pra posição contada — as peças saem bipando */
    assert.deepStrictEqual([tk.el('contar').hidden, vm.runInContext('posAtual', tk.caixa), tk.el('fPos').value, tk.el('msgBipe').textContent, tk.el('msgBipe').className, /SKU P3 <span class="sqtd">×1<\/span>/.test(tk.el('aqui').innerHTML), tk.el('linhas').innerHTML.includes('data-acao="contar"')],
      [true, 'B-01-01-01', 'B-01-01-01', '✓ Contou 4 × P3 em B-01-01-01 — agora separe daqui: bipe as peças', 'msg ok', true, false]);
    /* o voltar do celular e o Cancelar fecham o quadro; o ↩ Outra posição volta pra etiqueta */
    tk.el('linhas').innerHTML = '';
    vm.runInContext('mostrarLista(' + JSON.stringify(LK) + ')', tk.caixa);
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    tk.enter('fContPos', 'B-01-01-01'); await folga();
    tk.clicar({ acao: 'ct-outra' }); await folga();
    assert.deepStrictEqual([tk.el('ctCampoPos').hidden, tk.el('ctCampoQtd').hidden, tk.el('fContPos').value], [false, true, '']);
    tk.voltarCelular(); await folga();
    assert.strictEqual(tk.el('contar').hidden, true, 'o voltar do celular fecha o quadro');
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    tk.clicar({ acao: 'ct-fechar' }); await folga();
    assert.strictEqual(tk.el('contar').hidden, true, 'o Cancelar fecha');
    /* a lista mudou (outra pessoa contou antes): o quadro fecha e a lista é a de agora; sem resposta: diz e deixa tentar de novo;
       contou e a lista não gravou: o motivo, no quadro */
    respContar = [{ _st: 409, ok: false, nada: true, lista: semExtras(depois), erro: 'nada de P3 está fora do WMS — a lista mudou' }];
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    tk.enter('fContPos', 'B-01-01-01'); await folga();
    tk.enter('fContQtd', '4'); await folga();
    assert.deepStrictEqual([tk.el('contar').hidden, tk.el('msgBipe').textContent, tk.el('linhas').innerHTML.includes('data-acao="contar"')], [true, 'nada de P3 está fora do WMS — a lista mudou', false]);
    vm.runInContext('mostrarLista(' + JSON.stringify(LK) + ')', tk.caixa);
    respContar = ['sem-rede', { _st: 500, ok: false, contou: true, erro: 'a contagem gravou (4 em B-01-01-01), mas a lista não: não consegui gravar — toque em ✓ Contei de novo (a contagem não se repete)' },
      { ok: true, repetido: true, contou: { codigo: 'B-01-01-01', qtd: 4 }, achou: 0, sem_posicao: 1, pegar: [], lista: semExtras(LK), bling: { ok: true } }];
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    tk.enter('fContPos', 'B-01-01-01'); await folga();
    tk.enter('fContQtd', '4'); await folga();
    assert.deepStrictEqual([tk.el('contar').hidden, tk.el('msgContar').textContent], [false, 'Não deu pra saber se contou (sem resposta do servidor (a internet caiu?) — tente de novo) — toque em ✓ Contei de novo (se já contou, não conta duas vezes)']);
    tk.clicar({ acao: 'ct-ok' }); await folga();
    assert.deepStrictEqual([tk.el('contar').hidden, tk.el('msgContar').textContent], [false, 'a contagem gravou (4 em B-01-01-01), mas a lista não: não consegui gravar — toque em ✓ Contei de novo (a contagem não se repete)']);
    /* de novo: o MESMO envio (o servidor reconhece a contagem que já foi) — e diz que não contou de novo */
    tk.clicar({ acao: 'ct-ok' }); await folga();
    { const ult = tk.pedidos.filter((p) => p.caminho === '/separar-contar').slice(-3).map((p) => p.corpo.envio);
      assert.ok(ult[0] && ult[0] === ult[1] && ult[1] === ult[2] && ult[0] !== cts[0].envio, 'a mesma contagem, o mesmo envio (outra contagem, outro): ' + JSON.stringify(ult)); }
    assert.deepStrictEqual([tk.el('contar').hidden, tk.el('msgBipe').textContent, tk.el('msgBipe').className], [true, '✓ Contou 4 × P3 em B-01-01-01 (já tinha ido — não contou de novo)', 'msg alerta']);
    tk.clicar({ acao: 'ct-fechar' }); await folga();
    /* a lista dividida: vai a parte de quem conta */
    respContar = [{ _st: 409, ok: false, erro: 'x' }, { _st: 409, ok: false, erro: 'x' }];
    vm.runInContext('parteAtual = 1; mostrarLista(' + JSON.stringify(LISTA({ a_contar: 1, partes: [{ n: 1, de: 'A-01-01-01', ate: 'A-01-01-01', quem: 'ana', posicoes: 1, a_pegar: 4, caixas_abertas: 0, a_contar: 1 }, { n: 2, de: 'B-01-01-01', ate: 'B-01-01-01', quem: null, posicoes: 1, a_pegar: 1, caixas_abertas: 0, a_contar: 0 }],
      linhas: [LISTA().linhas[0], LISTA().linhas[1], Object.assign({}, LISTA().linhas[2], { fora_por_parte: [1, 0] })].map((ln) => Object.assign({}, ln, { pegar: ln.pegar.map((p) => Object.assign({}, p, { parte: p.endereco === 'B-01-01-01' ? 2 : 1 })) })) })) + ')', tk.caixa);
    tk.clicar({ acao: 'contar', k: 'P3' }); await folga();
    tk.enter('fContPos', 'B-01-01-01'); await folga();
    tk.enter('fContQtd', '3'); await folga();
    assert.strictEqual(tk.pedidos.filter((p) => p.caminho === '/separar-contar').slice(-1)[0].corpo.parte, 1, 'a parte 1');
    /* outra quantidade no mesmo quadro: outra contagem, outro envio */
    tk.el('fContQtd').value = '2'; tk.clicar({ acao: 'ct-ok' }); await folga();
    { const ult = tk.pedidos.filter((p) => p.caminho === '/separar-contar').slice(-2).map((p) => p.corpo);
      assert.ok(ult[1].qtd === 2 && ult[0].envio && ult[1].envio && ult[0].envio !== ult[1].envio, 'outra quantidade, outro envio: ' + JSON.stringify(ult)); }
    tk.clicar({ acao: 'ct-fechar' }); await folga(); }
  /* a 📦 caixa aberta segura o Contar (como segura o resto) */
  { const LC = LISTA({ a_contar: 1, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 2, 2), { por_caixa: 10, caixa_aberta: { tirado: 2, por_caixa: 10, soltas: [] } }), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] });
    const tc = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LC }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    tc.clicar({ acao: 'contar', k: 'P3' }); await folga();
    assert.deepStrictEqual([tc.el('contar').hidden, /^⚠️ Antes de seguir: feche a 📦 caixa aberta de A-01-01-01/.test(tc.el('msgBipe').textContent)], [true, true]); }
  /* o que falta contar: nas listas (o andamento conta ele), nas partes, e no fim das posições */
  { const tl = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga();
    const h = vm.runInContext('htmlDasListas(' + JSON.stringify([{ id: 'L1', criada_em: '2026-12-07T03:00:00Z', quem: 'ana', mkt: 'ml', estado: 'aberta', aberta: true, pedidos: 2, produtos: 3, a_pegar: 0, a_contar: 2, pegou: 6 }]) + ')', tl.caixa);
    assert.ok(h.includes('<b>0</b> pra pegar · <b>2</b> pra contar') && h.includes('<span style="width:75%"></span>') && h.includes('<b>6</b> de 8 pegas'), h);
    vm.runInContext('listaAtual = ' + JSON.stringify(LISTA({ partes: [{ n: 1, de: 'A-01-01-01', ate: 'A-01-01-01', quem: null, posicoes: 1, a_pegar: 0, caixas_abertas: 0, a_contar: 1 }, { n: 2, de: 'B-01-01-01', ate: 'B-01-01-01', quem: null, posicoes: 1, a_pegar: 0, caixas_abertas: 0, a_contar: 0 }] })) + '; mostrarPartes(listaAtual)', tl.caixa);
    const ps = tl.el('partes').innerHTML.split('<div class="uma').slice(1);
    assert.deepStrictEqual([/falta contar o que está fora do WMS/.test(ps[0]), /fechada/.test(ps[0].slice(0, 12)), /✅ feita/.test(ps[1])], [true, false, true], 'a parte com o fora do WMS não está feita');
    vm.runInContext('parteAtual = 1', tl.caixa);
    assert.strictEqual(vm.runInContext('parteFeita(listaAtual)', tl.caixa), false, 'nem "Sua parte terminou"');
    /* a posição que já foi toda: o que falta é contar */
    vm.runInContext('parteAtual = null; mostrarLista(' + JSON.stringify(LISTA({ a_pegar: 0, a_contar: 1, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1, 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 2)] }), LISTA().linhas[2]] })) + ')', tl.caixa);
    tl.rotas['/localizacao-ver'] = ver; tl.rotas['/separar-lista'] = () => null;
    tl.enter('fPos', 'A-01-01-01'); await folga();
    assert.strictEqual(tl.el('msgBipe').textContent, 'A lista não manda separar nada de A-01-01-01 — falta contar o que está fora do WMS (📍 Cadastrar posição, no fim da lista)'); }

  /* ═══ Q — (08/12, passo 7b) o 🛒 CARRINHO ao criar a lista: o do cadastro, o em uso (aqui e na vizinha) não se escolhe, com ele a
     lista não se divide; a lista diz o carrinho e o rodapé, a caixa de cada pedido ═══ */
  { const carr = [{ numero: 1, caixas: 3, nome: 'azul', em_uso: null }, { numero: 2, caixas: 12, nome: null, em_uso: { lista: 'LG', quem: 'lucas', criada_em: '2026-12-08T11:00:00Z', empresa: 'GOOD' } },
      { numero: 3, caixas: 1, nome: '<b>', em_uso: { lista: 'LX', quem: 'ana', criada_em: '2026-12-08T10:00:00Z' } }];
    const comCar = LISTA({ id: 'LQ', carrinho: { numero: 1, caixas: 3 }, pedidos: [{ id: '9001', numero: '501', marketplace: 'ml', caixa: 'CAR-1-01' }, { id: '9002', numero: '502', marketplace: 'ml', caixa: 'CAR-1-02' }] });
    let resp = () => ({ ok: true, carrinhos: carr }), criar = () => ({ ok: true, lista: comCar });
    const q = montar({ rotas: {
      '/separar-listas': () => ({ ok: true, listas: [{ id: 'LQ', criada_em: '2026-12-08T12:00:00Z', quem: 'ana', mkt: null, estado: 'aberta', aberta: true, pedidos: 2, produtos: 3, a_pegar: 6, carrinho: 1 },
        { id: 'LS', criada_em: '2026-12-08T11:00:00Z', quem: 'ana', mkt: null, estado: 'aberta', aberta: true, pedidos: 4, produtos: 3, a_pegar: 6, carrinho: null }] }),
      '/separacao-por-pedido': () => ({ ok: true, counts: { ml: 2 }, total_flex: 0 }),
      '/separar-carrinhos': () => resp(), '/separar-criar': (p) => criar(p), '/separar-lista': () => ({ ok: true, lista: comCar }) } });
    await folga();
    assert.strictEqual(q.el('fCarrinho').innerHTML, '<option value="">sem carrinho</option><option value="1">🛒 1 · azul · 3 caixas</option>' +
      '<option value="2" disabled>🛒 2 · 12 caixas — em uso na GOOD (lucas)</option><option value="3" disabled>🛒 3 · &lt;b&gt; · 1 caixa — em uso (ana)</option>', 'os carrinhos: o em uso não se escolhe (e diz onde)');
    assert.deepStrictEqual([q.el('rotCarrinho').hidden, q.el('carAviso').hidden, q.el('fPartes').disabled], [false, true, false]);
    const sub = q.el('listas').innerHTML;
    assert.ok(sub.includes('2 pedido(s) no 🛒 carrinho&nbsp;1 · 3 produto(s)') && sub.includes('4 pedido(s) · 3 produto(s)'), 'nas listas, o carrinho de cada uma');
    /* escolheu o carrinho: a lista não se divide */
    assert.strictEqual(typeof q.el('fCarrinho').ouvintes.change, 'function', 'a escolha do carrinho tem quem ouve');
    q.el('fPartes').value = '3'; q.el('fCarrinho').value = '1'; q.el('fCarrinho').ouvintes.change();
    assert.deepStrictEqual([q.el('fPartes').value, q.el('fPartes').disabled], ['1', true]);
    q.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual(q.pedidos.filter((p) => p.caminho === '/separar-criar').map((p) => p.corpo), [{ mkt: '', carrinho: 1 }], 'manda o carrinho (e não as partes)');
    assert.ok(q.el('listaSub').textContent.startsWith('2 pedido(s) no 🛒 carrinho\u00a01 · criada por ana'), q.el('listaSub').textContent);
    assert.strictEqual(q.el('listaPedidos').textContent, 'Caixas do 🛒 carrinho\u00a01 (2 pedidos): 01\u00a0→\u00a0501\u00a0· 02\u00a0→\u00a0502', 'o rodapé: a caixa de cada pedido (o par não se parte na quebra de linha)');
    /* tirou o carrinho: divide de novo */
    q.el('fCarrinho').value = ''; q.el('fCarrinho').ouvintes.change();
    assert.strictEqual(q.el('fPartes').disabled, false);
    /* alguém pegou o carrinho antes: o erro, e a escolha se atualiza (ele sai) */
    carr[0].em_uso = { lista: 'LZ', quem: 'beto', criada_em: '2026-12-08T12:30:00Z' };
    criar = () => ({ _st: 409, ok: false, em_uso: carr[0].em_uso, erro: 'o carrinho 1 está numa lista aberta (de beto) — feche ela ou escolha outro carrinho' });
    vm.runInContext('voltar()', q.caixa); await folga();
    carr[0].em_uso = null; vm.runInContext('carregarCarrinhos()', q.caixa); await folga();
    q.el('fCarrinho').value = '1'; q.el('fCarrinho').ouvintes.change();
    carr[0].em_uso = { lista: 'LZ', quem: 'beto', criada_em: '2026-12-08T12:30:00Z' };
    const antes = q.pedidos.filter((p) => p.caminho === '/separar-carrinhos').length;
    q.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual([q.el('msgListas').textContent, q.pedidos.filter((p) => p.caminho === '/separar-carrinhos').length - antes, q.el('fCarrinho').value, q.el('fPartes').disabled],
      ['Não criou: o carrinho 1 está numa lista aberta (de beto) — feche ela ou escolha outro carrinho', 1, '', false], 'o carrinho em uso sai da escolha');
    /* (09/12) o carrinho DESLIGADO nas ⚙️ Configurações com a tela aberta: o erro, e a escolha some */
    carr[0].em_uso = null; vm.runInContext('carregarCarrinhos()', q.caixa); await folga();
    q.el('fCarrinho').value = '1'; q.el('fCarrinho').ouvintes.change();
    resp = () => ({ ok: true, desligado: true, carrinhos: [] });
    criar = () => ({ _st: 409, ok: false, desligado: true, erro: 'o 🛒 carrinho de picking está desligado nas ⚙️ Configurações do WMS — crie a lista sem carrinho' });
    q.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual([q.el('msgListas').textContent, q.el('rotCarrinho').hidden, q.el('fCarrinho').value, q.el('fPartes').disabled],
      ['Não criou: o 🛒 carrinho de picking está desligado nas ⚙️ Configurações do WMS — crie a lista sem carrinho', true, '', false], 'o carrinho desligado: a escolha some');
    /* o aviso do servidor (a vizinha não respondeu), a rota que falha, e nenhum carrinho cadastrado (a escolha some) */
    resp = () => ({ ok: true, carrinhos: carr, aviso: 'não deu pra conferir os carrinhos da GOOD (o WMS da GOOD não está no ar) — ao criar a lista, o sistema confere de novo' });
    vm.runInContext('carregarCarrinhos()', q.caixa); await folga();
    assert.deepStrictEqual([q.el('carAviso').hidden, q.el('carAviso').textContent], [false, 'não deu pra conferir os carrinhos da GOOD (o WMS da GOOD não está no ar) — ao criar a lista, o sistema confere de novo']);
    resp = () => ({ _st: 500, ok: false, erro: 'não consegui ler o cadastro dos carrinhos' });
    vm.runInContext('carregarCarrinhos()', q.caixa); await folga();
    assert.deepStrictEqual([q.el('carAviso').textContent, q.el('rotCarrinho').hidden, q.el('fCarrinho').innerHTML], ['Não carregou os carrinhos: não consegui ler o cadastro dos carrinhos', true, '<option value="">sem carrinho</option>']);
    resp = () => ({ ok: true, carrinhos: [] });
    vm.runInContext('carregarCarrinhos()', q.caixa); await folga();
    assert.deepStrictEqual([q.el('carAviso').hidden, q.el('rotCarrinho').hidden], [true, true], 'sem carrinho cadastrado: a escolha nem aparece');
    /* a lista sem carrinho: o rodapé de sempre */
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA()) + ')', q.caixa);
    assert.strictEqual(q.el('listaPedidos').textContent, 'Pedidos desta lista (2): 501, 502'); }

  /* ═══ Q2 — (Codex, revisão de 11/12 — item 4) AS CAIXAS-ENDEREÇO TRAVADAS: o carrinho com caixa esperando o checkout sai de novo com as
     outras — escolher ele pergunta (o "desbloquear"; o dono escreveu o texto), Não tira a escolha; o 🔓 libera a que já foi esvaziada; a
     onda pergunta também; o rodapé da lista diz as bloqueadas ═══ */
  { const carr = [{ numero: 1, caixas: 12, nome: null, em_uso: null, presas: [{ caixa: 'CAR-1-01', numero: '101', pedido: '9101' }, { caixa: 'CAR-1-03', numero: '103', pedido: '9103' },
      { caixa: 'CAR-1-07', numero: 'G7', pedido: '7', empresa: 'GOOD' }] }, { numero: 2, caixas: 1, nome: null, em_uso: null, presas: [{ caixa: 'CAR-2-01', numero: '201', pedido: '9201' }] },
      { numero: 3, caixas: 2, nome: null, em_uso: null }];
    let liberou = null, onda = 0;
    const comCar = LISTA({ id: 'LQ2', carrinho: { numero: 1, caixas: 12, presas: ['CAR-1-01', 'CAR-1-03', 'CAR-1-07'] }, pedidos: [{ id: '9002', numero: '502', marketplace: 'ml', caixa: 'CAR-1-02' }] });
    const q = montar({ confirmar: 'manual', rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: { ml: 2 }, total_flex: 0 }),
      '/separar-carrinhos': () => ({ ok: true, carrinhos: carr }), '/separar-criar': () => ({ ok: true, lista: comCar }), '/separar-lista': () => ({ ok: true, lista: comCar }),
      '/separar-caixas-liberar': (p) => { liberou = p.corpo; return { ok: true, liberou: carr.find((c) => c.numero === p.corpo.numero).presas.map((x) => Object.assign({}, x)) }; },
      '/separar-onda': () => { onda++; return { ok: true, listas: [], volumosos: [], fora: null, esperam: 0, livres: 1 }; } } });
    await folga();
    assert.strictEqual(q.el('fCarrinho').innerHTML, '<option value="">sem carrinho</option><option value="1">🛒 1 · 12 caixas — 3 esperando o checkout</option>' +
      '<option value="2" disabled>🛒 2 · 1 caixa — 1 esperando o checkout</option><option value="3">🛒 3 · 2 caixas</option>', 'o carrinho com caixa travada se escolhe (o com todas, não)');
    /* (Codex, revisão de 11/12) o carrinho 2, todo travado, não se escolhe mas se libera: o 🔓 dele aparece sem escolha */
    assert.ok(!q.el('carTravados').hidden && q.el('carTravados').innerHTML.includes('O carrinho 2 tem') && q.el('carTravados').innerHTML.includes('data-acao="liberar-presas" data-numero="2">🔓'), q.el('carTravados').innerHTML);
    q.clicar({ acao: 'liberar-presas', numero: '2' }); await folga();
    assert.ok(q.el('quadro').innerHTML.includes('🔓 Liberar as caixas do carrinho 2?'), q.el('quadro').innerHTML);
    q.clicar({ acao: 'conf-nao' }); await folga();
    /* escolheu o 1: a pergunta (o texto do dono); Não tira a escolha */
    q.el('fCarrinho').value = '1'; q.el('fCarrinho').ouvintes.change(); await folga();
    const quadro = q.el('quadro').innerHTML;
    assert.ok(quadro.includes('<div class="conf-tit">Deseja desbloquear o carrinho 1?</div>') && quadro.includes('O carrinho 1 tem <b>3 caixas-endereço</b> esperando o checkout dos pedidos <b>101, 103 e G7 (GOOD)</b> (caixas 01, 03 e 07).') &&
      quadro.includes('<li>esses endereços ficam <b>bloqueados</b></li><li>para separar os pedidos novos, usaremos os outros <b>9</b> endereços do carrinho</li>') && quadro.includes('>Sim, desbloquear</button>') && quadro.includes('>Não</button>'), quadro);
    q.clicar({ acao: 'conf-nao' }); await folga();
    assert.deepStrictEqual([q.el('fCarrinho').value, q.el('carPresas').hidden, q.el('fPartes').disabled], ['', true, false], 'Não: sem carrinho');
    /* Sim: fica, e diz as bloqueadas com o 🔓; o criar não pergunta de novo */
    q.el('fCarrinho').value = '1'; q.el('fCarrinho').ouvintes.change(); await folga();
    q.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([q.el('fCarrinho').value, q.el('carPresas').hidden, q.el('fPartes').disabled], ['1', false, true]);
    assert.ok(q.el('carPresas').innerHTML.startsWith('🔒 O carrinho 1 tem <b>3 caixas-endereço</b>') && q.el('carPresas').innerHTML.includes('data-acao="liberar-presas">🔓 já esvaziei, liberar</button>'), q.el('carPresas').innerHTML);
    /* (Codex #1248) o 🔓 do 2 (todo travado), com o 1 escolhido e desbloqueado: pergunta pelo 2, libera o 2 — e o 1 segue escolhido, sem
       perguntar de novo */
    q.clicar({ acao: 'liberar-presas', numero: '2' }); await folga();
    assert.ok(q.el('quadro').innerHTML.includes('🔓 Liberar as caixas do carrinho 2?') && q.el('quadro').innerHTML.includes('caixa <b>01</b> → pedido <b>201</b>'), q.el('quadro').innerHTML);
    q.clicar({ acao: 'conf-sim' }); await folga(); await folga();
    assert.deepStrictEqual([liberou, q.el('msgListas').textContent, q.el('fCarrinho').value, q.el('quadro').hidden], [{ numero: 2, confirmadas: [{ caixa: 'CAR-2-01', pedido: '9201' }] }, '🔓 a caixa 01 do carrinho 2 está livre', '1', true], 'liberou o 2; o 1 segue escolhido, sem perguntar de novo');
    liberou = null;
    q.clicar({ acao: 'criar' }); await folga();
    assert.deepStrictEqual([q.el('quadro').hidden, q.pedidos.filter((p) => p.caminho === '/separar-criar').map((p) => p.corpo)], [true, [{ mkt: '', carrinho: 1 }]], 'o criar não pergunta de novo');
    assert.strictEqual(q.el('listaPedidos').textContent, 'Caixas do 🛒 carrinho\u00a01 (1 pedido): 02\u00a0→\u00a0502 · 🔒 bloqueadas (esperando o checkout): 01, 03, 07', 'o rodapé diz as bloqueadas');
    /* o 🔓: pergunta (perigo), Sim libera e a escolha se atualiza */
    vm.runInContext('voltar()', q.caixa); await folga();
    q.el('fCarrinho').value = '1'; vm.runInContext('carDesbloqueado = "1"; mostrarPresas()', q.caixa);
    q.clicar({ acao: 'liberar-presas' }); await folga();
    assert.ok(q.el('quadro').innerHTML.includes('🔓 Liberar as caixas do carrinho 1?') && q.el('quadro').innerHTML.includes('caixa <b>07</b> → pedido <b>G7</b> (GOOD)') &&
      q.el('quadro').innerHTML.includes('class="perigo" data-acao="conf-sim">Sim, liberar</button>'), q.el('quadro').innerHTML);
    q.clicar({ acao: 'conf-nao' }); await folga();
    assert.strictEqual(liberou, null, 'Não: nada liberado');
    q.clicar({ acao: 'liberar-presas' }); await folga();
    const nC = q.pedidos.filter((p) => p.caminho === '/separar-carrinhos').length;
    q.clicar({ acao: 'conf-sim' }); await folga();
    assert.deepStrictEqual([liberou, q.el('msgListas').textContent, q.pedidos.filter((p) => p.caminho === '/separar-carrinhos').length - nC], [{ numero: 1, confirmadas: [{ caixa: 'CAR-1-01', pedido: '9101' }, { caixa: 'CAR-1-03', pedido: '9103' }, { caixa: 'CAR-1-07', pedido: '7' }] }, '🔓 as caixas 01, 03 e 07 do carrinho 1 estão livres', 1]);
    /* a onda: o carrinho livre com caixa travada (o 1) pergunta; Não: nada criado; Sim: cria */
    q.clicar({ acao: 'onda' }); await folga();
    assert.ok(q.el('quadro').innerHTML.includes('Deseja desbloquear o carrinho 1?') && q.el('quadro').innerHTML.includes('a onda usa os outros endereços de cada carrinho') && !q.el('quadro').innerHTML.includes('carrinho 2 tem'), q.el('quadro').innerHTML);
    q.clicar({ acao: 'conf-nao' }); await folga();
    assert.strictEqual(onda, 0, 'Não: a onda não sai');
    q.clicar({ acao: 'onda' }); await folga(); q.clicar({ acao: 'conf-sim' }); await folga();
    assert.strictEqual(onda, 1, 'Sim: a onda sai'); }

  /* ═══ R — (08/12, passo 7c) PÔR NA CAIXA DO 🛒 CARRINHO: depois do produto, a tela diz pra qual caixa vai cada peça na mão e o
     estoquista bipa a caixa; até pôr tudo, a posição e o produto esperam; a errada é recusada; sem resposta, o mesmo bipe vai igual ═══ */
  { const cxs = { P1: [{ caixa: 'CAR-1-01', numero: '501', falta: 2 }, { caixa: 'CAR-1-02', numero: '502', falta: 1 }], P2: [{ caixa: 'CAR-1-02', numero: '502', falta: 2 }] };
    const LK = (mao, o) => { const b = LISTA({ id: 'LK', carrinho: { numero: 1, caixas: 2 },
      pedidos: [{ id: '9001', numero: '501', marketplace: 'ml', caixa: 'CAR-1-01' }, { id: '9002', numero: '502', marketplace: 'ml', caixa: 'CAR-1-02' }] });
      /* (o `vai` do servidor: as caixas na ordem, cada uma com o que o pedido ainda leva, até acabar o da mão) */
      const vaiDe = (cx, n) => { let r = n; return cx.map((c) => { const q = Math.min(c.falta, r); r -= q; return { caixa: c.caixa, numero: c.numero, q }; }).filter((x) => x.q > 0); };
      b.linhas = b.linhas.map((ln) => Object.assign({}, ln, ln.chave === 'P3' ? {} : { caixas: (mao[ln.chave + '_cx'] || cxs[ln.chave]), a_colocar: mao[ln.chave] || 0,
        vai: mao[ln.chave + '_vai'] || vaiDe(mao[ln.chave + '_cx'] || cxs[ln.chave], mao[ln.chave] || 0) }));
      b.a_colocar = (mao.P1 || 0) + (mao.P2 || 0);
      return Object.assign(semExtras(b), o || {}); };
    let atual = LK({}), colocar = null;
    const k = montar({ hash: '#lista=LK', rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-carrinhos': () => ({ ok: true, carrinhos: [] }),
      '/separar-lista': () => ({ ok: true, lista: atual }), '/localizacao-ver': ver, '/separar-colocar': (p) => colocar(p),
      '/separar-bipar': () => { atual = LK({ P2: 2 }, { linhas: LK({ P2: 2 }).linhas.map((ln) => (ln.chave === 'P2' ? Object.assign({}, ln, { pegar: [pos('A-01-01-01', 2, 2)] }) : ln)) }); return { ok: true, separado: 2, lista: atual }; } } });
    await folga();
    assert.deepStrictEqual([k.el('colocar').hidden, k.el('campoPos').hidden], [true, false], 'nada na mão: o bipe de sempre');
    /* o produto todo bipado sai da posição: a tela vai pras caixas */
    k.enter('fPos', 'A-01-01-01'); await folga();
    k.enter('fProd', 'P2'); k.enter('fProd', 'P2'); await folga();
    assert.strictEqual(k.el('msgBipe').textContent, '✓ Separou 2 × P2 de A-01-01-01 · agora ponha nas caixas do 🛒 carrinho');
    assert.deepStrictEqual([k.el('colocar').hidden, k.el('campoPos').hidden, k.el('aqui').hidden, k.el('campoProd').hidden], [false, true, true, true], 'as caixas no lugar da posição e do produto');
    assert.strictEqual(k.el('colTit').innerHTML, '🛒 Ponha nas caixas do carrinho 1: <b>2</b> × P2<div class="cx-sku">Disco &lt;b&gt;</div>');
    assert.strictEqual(k.el('colCaixas').innerHTML, '<div class="col-cx nc"><b>📦 02</b><span>← 2 peças · <span class="nw">pedido 502</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-02" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div>');
    /* com peça na mão, a posição e o produto esperam */
    const n0 = k.pedidos.length;
    k.enter('fPos', 'B-01-01-01'); await folga();
    k.enter('fProd', 'P1'); await folga();
    assert.deepStrictEqual([k.pedidos.length - n0, k.el('msgBipe').textContent], [0, '⚠️ Antes de seguir: ponha nas caixas as 2 peças de P2 que estão na mão'], 'nada foi pro servidor');
    assert.strictEqual(typeof k.el('fCaixa').ouvintes.keydown, 'function', 'o campo da caixa tem quem ouve o Enter');
    /* a caixa errada: o servidor recusa, nada posto, a tela continua nas caixas */
    colocar = () => ({ _st: 400, ok: false, errada: true, erro: 'a caixa 01 é do pedido 501, que não leva P2 — confira a caixa (nada foi posto)' });
    k.enter('fCaixa', 'CAR-1-01'); await folga();
    const c1 = k.pedidos[k.pedidos.length - 1];
    assert.deepStrictEqual([c1.caminho, c1.corpo.id, c1.corpo.sku, c1.corpo.caixa, /^col-[a-z0-9]+-[a-z0-9]+$/.test(c1.corpo.envio), c1.corpo.mostrou], ['/separar-colocar', 'LK', 'P2', 'CAR-1-01', true, { 'CAR-1-02': 2 }],
      '(Codex, revisão de 11/12) junto, o que a tela mostrava pra cada caixa');
    assert.deepStrictEqual([k.el('msgBipe').textContent, k.el('colocar').hidden], ['⚠️ a caixa 01 é do pedido 501, que não leva P2 — confira a caixa (nada foi posto)', false]);
    /* sem resposta: o mesmo bipe vai IGUAL (o mesmo envio); outra caixa é outro */
    colocar = () => 'sem-rede';
    k.enter('fCaixa', 'car-1-02'); await folga();
    const e1 = k.pedidos[k.pedidos.length - 1].corpo.envio;
    assert.ok(e1 !== c1.corpo.envio && /Não deu pra saber se pôs na caixa \(.*\) — bipe a mesma caixa de novo: não põe duas vezes/.test(k.el('msgBipe').textContent), k.el('msgBipe').textContent);
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    assert.strictEqual(k.pedidos[k.pedidos.length - 1].corpo.envio, e1, 'a mesma caixa: o mesmo envio');
    k.enter('fCaixa', 'CAR-1-01'); await folga();
    assert.notStrictEqual(k.pedidos[k.pedidos.length - 1].corpo.envio, e1, 'outra caixa: outro envio');
    /* (Codex #1199, 3ª) a lista aberta de novo: sem mostrar que o de antes foi, o mesmo envio; mostrando (`postos`), o lote que está na
       mão agora é outro envio — o de antes responderia "já tinha ido" e a peça nova ficaria na mão */
    const ultimo = () => k.pedidos[k.pedidos.length - 1].corpo.envio;
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    const e2 = ultimo();
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P2: 2 })) + ')', k.caixa);
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    assert.strictEqual(ultimo(), e2, 'a lista de novo, sem nada posto: o mesmo envio');
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P2: 2 }, { linhas: LK({ P2: 2 }).linhas.map((ln) => (ln.chave === 'P2' ? Object.assign({}, ln, { postos: { 9002: 2 } }) : ln)) })) + ')', k.caixa);
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    assert.notStrictEqual(ultimo(), e2, 'o de antes foi (postos): o lote novo é outro envio');
    /* (Codex, revisão de 11/12 — item 3) a quantidade mudou desde que a tela carregou: nada posto, a lista de agora na tela, e o
       próximo bipe é outro envio, com o que a tela mostra agora */
    colocar = () => ({ _st: 409, ok: false, mudou: true, erro: 'a tela mostrava 2 pra caixa 02, agora vai 1 — confira as peças na mão e bipe a caixa de novo (nada foi posto)', lista: LK({ P2: 1 }) });
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    const e3 = ultimo();
    assert.deepStrictEqual([k.el('msgBipe').textContent, k.el('colCaixas').innerHTML, k.el('colocar').hidden],
      ['⚠️ a tela mostrava 2 pra caixa 02, agora vai 1 — confira as peças na mão e bipe a caixa de novo (nada foi posto)', '<div class="col-cx nc"><b>📦 02</b><span>← 1 peça · <span class="nw">pedido 502</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-02" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div>', false]);
    /* pôs: a tela volta pro bipe (a posição continua — o resto dela) */
    colocar = () => { atual = LK({}, { linhas: atual.linhas.map((ln) => Object.assign({}, ln, { a_colocar: 0 })), a_colocar: 0 }); return { ok: true, colocou: { caixa: 'CAR-1-02', pedido: '9002', numero: '502', qtd: 2 }, lista: atual }; };
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    assert.deepStrictEqual([k.el('msgBipe').textContent, k.el('colocar').hidden, k.el('campoPos').hidden, vm.runInContext('posAtual', k.caixa)],
      ['✓ 2 × P2 na caixa 02 (pedido 502)', true, false, 'A-01-01-01'], 'pôs: o bipe volta, na mesma posição');
    assert.deepStrictEqual([k.pedidos[k.pedidos.length - 1].corpo.envio !== e3, k.pedidos[k.pedidos.length - 1].corpo.mostrou], [true, { 'CAR-1-02': 1 }], 'depois do "mudou": outro envio, com a tela de agora');
    /* duas caixas pro que está na mão (01 leva 2, 02 leva 1), e a que leva menos que o da mão */
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P1: 3 })) + ')', k.caixa);
    assert.strictEqual(k.el('colCaixas').innerHTML, '<div class="col-cx nc"><b>📦 01</b><span>← 2 peças · <span class="nw">pedido 501</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-01" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div><div class="col-cx nc"><b>📦 02</b><span>← 1 peça · <span class="nw">pedido 502</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-02" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div>');
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P1: 1, P1_cx: [{ caixa: 'CAR-1-01', numero: '501', falta: 0 }, { caixa: 'CAR-1-02', numero: '502', falta: 1 }] })) + ')', k.caixa);
    assert.strictEqual(k.el('colCaixas').innerHTML, '<div class="col-cx nc"><b>📦 02</b><span>← 1 peça · <span class="nw">pedido 502</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-02" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div>', 'a caixa que já tem tudo não aparece');
    /* (Codex #1199) a tela mostra o `vai` do servidor (não refaz a conta); nenhuma caixa espera: o que fazer */
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P1: 2, P1_vai: [{ caixa: 'CAR-1-02', numero: '502', q: 2 }] })) + ')', k.caixa);
    assert.strictEqual(k.el('colCaixas').innerHTML, '<div class="col-cx nc"><b>📦 02</b><span>← 2 peças · <span class="nw">pedido 502</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-02" title="a medida é uma estimativa — se a peça não coube nesta caixa, toque aqui">↔ Não coube</button></div>');
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P1: 2, P1_vai: [] })) + ')', k.caixa);
    assert.strictEqual(k.el('colCaixas').innerHTML, '<div class="cx-q">Nenhuma caixa espera essas peças — devolva na posição e ⏹ Encerre a lista (o que faltar volta na próxima).</div>');
    vm.runInContext('mostrarLista(' + JSON.stringify(LK({ P1: 1, P1_cx: [{ caixa: 'CAR-1-01', numero: '501', falta: 0 }, { caixa: 'CAR-1-02', numero: '502', falta: 1 }] })) + ')', k.caixa);
    assert.strictEqual(k.el('colTit').innerHTML.slice(0, 50), '🛒 Ponha nas caixas do carrinho 1: <b>1</b> × P1<d');
    k.enter('fPos', 'A-01-01-01'); await folga();
    assert.strictEqual(k.el('msgBipe').textContent, '⚠️ Antes de seguir: ponha nas caixas a peça de P1 que está na mão');
    /* a última peça: a lista fecha (o aviso de concluída) */
    colocar = () => ({ ok: true, colocou: { caixa: 'CAR-1-02', pedido: '9002', numero: '502', qtd: 1 }, lista: LK({}, { estado: 'concluida', aberta: false, a_pegar: 0 }) });
    k.enter('fCaixa', 'CAR-1-02'); await folga();
    assert.deepStrictEqual([k.el('concluida').hidden, k.el('msgBipe').textContent, k.el('colocar').hidden], [false, '✓ 1 × P1 na caixa 02 (pedido 502)', true], 'a lista concluída');
    /* a lista sem carrinho não tem nada disso (mesmo com a_colocar vindo) */
    vm.runInContext('mostrarLista(' + JSON.stringify(LISTA({ linhas: LISTA().linhas.map((ln) => Object.assign({}, ln, { a_colocar: 2 })) })) + ')', k.caixa);
    assert.strictEqual(k.el('colocar').hidden, true); }

  /* (v146) a 📦 CAIXA COM CÓDIGO: a etiqueta dela bipada no campo do produto — o servidor diz o que ela tem e onde está; cabe no que
     falta → sai inteira (o bipe com a caixa); tem mais → o quadro de abrir (a posição das soltas); a peça na posição das caixas não
     conta; a repetição sem resposta vai igual (a mesma caixa, a mesma posição das soltas) */
  { const LC = () => semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 6), { caixas: [{ codigo: 'CXM-000001', pecas: 4 }, { codigo: 'CXM-000002', pecas: 5, abrir: 2 }] })] }), LISTA().linhas[2]] }));
    const caixas = { 'CXM-000001': { codigo: 'CXM-000001', sku: 'P1', chave: 'P1', pecas: 4, endereco: 'A-01-01-01' }, 'CXM-000002': { codigo: 'CXM-000002', sku: 'P1', chave: 'P1', pecas: 5, endereco: 'A-01-01-01' },
      'CXM-000003': { codigo: 'CXM-000003', sku: 'P1', chave: 'P1', pecas: 4, endereco: 'B-01-01-01' }, 'CXM-000004': { codigo: 'CXM-000004', sku: 'P1', chave: 'P1', pecas: 3, endereco: 'A-01-01-01', saiu: { em: 'x' } },
      'CXM-000005': { codigo: 'CXM-000005', sku: 'P1', chave: 'P1', pecas: 3, endereco: null, saiu: { em: 'x', reposicao: { casa: 'C-01-01-01' } } } };
    const tc = montar({ rotas: { '/separar-listas': () => ({ ok: true, listas: [] }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/separar-lista': () => ({ ok: true, lista: LC() }), '/localizacao-ver': ver,
      '/localizacao-caixa': (p) => ({ ok: true, caixa: caixas[new URL('http://x' + p.url).searchParams.get('c')] || { codigo: 'CXM-000009', em_branco: true } }) } });
    await folga();
    vm.runInContext('abrirLista("L1")', tc.caixa); await folga();
    tc.enter('fPos', 'A-01-01-01'); await folga();
    assert.ok(tc.el('aqui').innerHTML.includes('<span class="cxi">📦</span>CXM-000001 inteira + abrir CXM-000002 e separar 2</div>'), 'as caixas que a lista escolheu');
    /* a peça, não */
    tc.enter('fProd', 'p1'); await folga();
    assert.deepStrictEqual([tc.el('msgBipe').textContent, tc.pedidos.some((p) => p.caminho === '/separar-bipar')], ['aqui as peças de P1 estão nas 📦 caixas com código — bipe a etiqueta da caixa (CXM), não a peça (nada foi contado)', false]);
    /* a de outra posição, a que saiu, a em branco: nada */
    for (const [c, m] of [['CXM-000003', 'CXM-000003 está em B-01-01-01 — não em A-01-01-01 (nada foi separado)'], ['cxm-000004', 'CXM-000004 já saiu na separação — esta etiqueta não vale mais (nada foi separado)'],
      ['CXM-000005', 'CXM-000005 foi aberta na casa C-01-01-01 (⬇️ reposição) — esta etiqueta não vale mais (nada foi separado)'],   /* (17/12, 8b1c) */ ['CXM-000009', 'CXM-000009 está em branco — ela não entrou no estoque (nada foi separado)']]) {
      tc.enter('fProd', c); await folga();
      assert.strictEqual(tc.el('msgBipe').textContent, m);
    }
    assert.strictEqual(tc.pedidos.some((p) => p.caminho === '/separar-bipar'), false);
    /* inteira: a sem resposta guarda a caixa — o ↻ Enviar de novo vai igual */
    tc.rotas['/separar-bipar'] = () => 'sem-rede';
    tc.enter('fProd', 'CXM-000001'); await folga();
    const b1 = tc.pedidos.filter((p) => p.caminho === '/separar-bipar').map((p) => p.corpo);
    assert.deepStrictEqual([b1.length, b1[0].caixa, b1[0].qtd, b1[0].para, b1[0].lido], [1, 'CXM-000001', 4, null, 'CXM-000001']);
    tc.rotas['/separar-bipar'] = () => ({ ok: true, separado: 4, caixa: 'CXM-000001', sobra: 0, lista: semExtras(LISTA({ linhas: [Object.assign({}, LC().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 6, 4), { caixas: [{ codigo: 'CXM-000002', pecas: 5, abrir: 2 }] })] }), LISTA().linhas[2]] })) });
    tc.clicar({ acao: 'tirar', i: '0' }); await folga();
    const b2 = tc.pedidos.filter((p) => p.caminho === '/separar-bipar').map((p) => p.corpo);
    assert.deepStrictEqual([b2.length, b2[1].envio === b2[0].envio, b2[1].caixa, b2[1].qtd], [2, true, 'CXM-000001', 4], 'o ↻ Enviar de novo: o mesmo bipe, com a caixa');
    /* tem mais do que falta (5 > 2): o quadro de abrir; sem a posição das soltas, nada; com ela, o bipe com a caixa e o para */
    tc.enter('fProd', 'CXM-000002'); await folga();
    assert.ok(!tc.el('pergunta').hidden && tc.el('pergunta').innerHTML.includes('Abra a caixa CXM-000002</b> (tem 5): separe <b>2</b>. As <b>3</b> que sobram'), tc.el('pergunta').innerHTML);
    tc.clicar({ acao: 'cx-abrir' }); await folga();
    assert.deepStrictEqual([tc.el('msgBipe').textContent, tc.pedidos.filter((p) => p.caminho === '/separar-bipar').length], ['bipe a posição pra onde vão as 3 que sobram', 2]);
    tc.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, caixa: 'CXM-000002', sobra: 3, para: 'S-01-01-01', lista: semExtras(LISTA({ linhas: [Object.assign({}, LC().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 6, 6), { caixas: [] })] }), LISTA().linhas[2]] })) });
    tc.el('fParaCx').value = 's-01-01-01'; tc.clicar({ acao: 'cx-abrir' }); await folga();
    const b3 = tc.pedidos.filter((p) => p.caminho === '/separar-bipar').map((p) => p.corpo).slice(-1)[0];
    assert.deepStrictEqual([b3.caixa, b3.qtd, b3.para, tc.el('pergunta').hidden], ['CXM-000002', 2, 's-01-01-01', true], 'aberta: a caixa, o que falta e a posição das soltas');
    /* o "Não abrir": nada sai */
    tc.rotas['/separar-lista'] = () => ({ ok: true, lista: semExtras(LISTA({ linhas: [Object.assign({}, LC().linhas[0], { pegar: [Object.assign(pos('A-01-01-01', 6, 4), { caixas: [{ codigo: 'CXM-000002', pecas: 5, abrir: 2 }] })] }), LISTA().linhas[2]] })) });
    tc.enter('fPos', 'A-01-01-01'); await folga();
    const nb = tc.pedidos.filter((p) => p.caminho === '/separar-bipar').length;
    tc.enter('fProd', 'CXM-000002'); await folga();
    tc.clicar({ acao: 'cx-abrir-nao' }); await folga();
    assert.deepStrictEqual([tc.el('pergunta').hidden, tc.el('msgBipe').textContent, tc.pedidos.filter((p) => p.caminho === '/separar-bipar').length], [true, 'Ok — nada foi separado.', nb]); }

  _fim = true;
  console.log('ok — a tela de separar pela posição: a montagem e a rota, as listas (o filtro de hoje, criar, abrir, o #lista=, a concluída em verde), o bipe (a posição pelo servidor, cada peça bipada pelo SKU/EAN — a 📦 caixa pelas peças por caixa —, o "k/N" e o ×N como no checkout (todo bipado e sem a confirmação em laranja, com o ↻ Enviar de novo; o verde só no confirmado), a peça saindo no último bipe, o mesmo código sem resposta pelo ↻ Enviar de novo, a posição com outra pessoa, o produto errado, a próxima posição, a lista concluída com o aviso e o OK, o produto todo tirado em verde, os campos sem o teclado do celular), não tem aqui (com os bipados saindo antes), encerrar, cancelar, a sessão que caiu; o botão no painel; a 📦 caixa aberta (quantas tinha — só esta ou todas —, as soltas bipadas, o Pronto sem sobra, o mesmo envio sem resposta, a trava)');
})().catch((e) => { console.error(e); process.exit(1); });
