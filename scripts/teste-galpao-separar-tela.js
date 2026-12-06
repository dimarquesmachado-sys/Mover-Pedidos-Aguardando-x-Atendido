'use strict';
/* scripts/teste-galpao-separar-tela.js — A TELA DE SEPARAR PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, parte (b2),
   docs/NORTE-WMS.md). A página de produção (lib/checkout/painel/separar.html, montada por separar.js), rodando com um
   documento de mentira e o servidor respondendo pelo roteiro:
   A. a montagem (a marca, a área e a versão, os atalhos, a câmera; nada de marcador sobrando) e a rota que serve a página;
   B. as listas: o filtro com os marketplaces de hoje, criar (e o "nada pra separar"), abrir — também pelo #lista= ao
      recarregar;
   C. o bipe: a etiqueta da posição (o servidor diz qual é), o produto (SKU ou EAN da linha; um só na posição vai pro
      servidor conferir; vários sem bater: "É este" — só depois de bipar), a quantidade (o que a lista manda tirar ali), ✓
      Tirar com o código do bipe (sem resposta, o MESMO código de novo), a posição com outra pessoa (pergunta, e manda quem
      ela mostrou), o produto errado, a posição que acabou (a próxima), a lista concluída;
   D. "não tem aqui", encerrar, cancelar, a sessão que caiu;
   E. o painel: o 📍 Pela posição na gaveta da 📋 Lista de Separação, só com o WMS ligado. */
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
/* o dono: "O Separar pode colocar no dropdown do layout no celular, q tem em mapeamento": no "opções" do celular de toda tela
   do WMS, logo depois do Mapeamento; na barra da tela larga, só nela mesma (acesa); e a página abre com a tela de entrar
   quando a sessão caiu, como as outras do menu */
{ const A = require('../lib/checkout/painel/atalhos-galpao');
  const barra = (h) => h.slice(h.indexOf('<nav class="atalhos"'), h.indexOf('</nav>')), cel = (h) => h.slice(h.indexOf('<details class="atalhos-cel"'), h.indexOf('</details>'));
  const mapa = require('../lib/checkout/painel/localizacao').renderizar(marca);
  assert.ok(cel(mapa).includes('<a href="' + marca.PREFIXO + '/localizacao">') === false && cel(mapa).includes('<span aria-current="page">📍 Mapeamento de Estoque</span><a href="' + marca.PREFIXO + '/separar">📦 Separar pela posição</a>'), 'no celular do Mapeamento, logo depois dele');
  assert.ok(!barra(mapa).includes('/separar'), 'na barra do Mapeamento (tela larga), não');
  assert.ok(barra(HTML).includes('<span aria-current="page">📦 Separar pela posição</span>') && cel(HTML).includes('<span aria-current="page">📦 Separar pela posição</span>'), 'na própria tela: acesa na barra e no celular');
  assert.strictEqual(A.TELAS.find((t) => t[0] === 'separar')[2], '/separar');
  assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/separar'], '📦 Separar pela posição', 'a sessão que caiu abre a tela de entrar'); }

/* ═══ o documento de mentira ═══ */
const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
class El {
  constructor(id) { this.id = id; this._html = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.disabled = false; this.dataset = {}; this.ouvintes = {}; this.focos = 0; this.selecoes = 0; this.style = {}; }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  addEventListener(tp, f) { this.ouvintes[tp] = f; }
  focus() { this.focos++; } select() { this.selecoes++; }
}
function montar(o) {
  const opc = o || {}, els = {}, pedidos = [], recargas = [], perguntas = [];
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const id of ['cartaLista', 'aqui', 'campoProd', 'confirma', 'pergunta']) el(id).hidden = true;   /* (como na página: nascem escondidos) */
  let ouvClique = null;
  const rotas = Object.assign({}, opc.rotas);
  const fetch = async (u, op2) => {
    const url = String(u), caminho = url.slice(marca.PREFIXO.length).replace(/\?.*/, '');
    const p = { url, caminho, corpo: op2 && op2.body ? JSON.parse(op2.body) : null };
    pedidos.push(p);
    const f = rotas[caminho];
    if (!f) return { ok: false, status: 404, json: async () => ({ ok: false, erro: 'sem rota ' + caminho }) };
    const r = await f(p);
    if (r === 'sem-rede') throw new Error('Failed to fetch');
    const st = r && r._st ? r._st : 200;
    return { ok: st >= 200 && st < 300, status: st, json: async () => { if (r && r._semCorpo) throw new SyntaxError('Unexpected token <'); return r; } };   /* (_semCorpo: o que está na frente do servidor respondeu — o 502 de um deploy) */
  };
  const location = { hash: opc.hash || '', pathname: marca.PREFIXO + '/separar', reload: () => recargas.push(1) };
  const caixa = {
    document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, querySelectorAll: () => [], head: { appendChild() {} }, body: { contains: () => true } },
    window: {}, fetch, location, history: { replaceState: (a, b, u) => { location.hash = String(u).replace(/^[^#]*/, ''); } },
    localStorage: { removeItem() {} }, console, encodeURIComponent, decodeURIComponent, Date, Math, Number, String, JSON, Array, Object, RegExp, Error,
    setTimeout: (f) => { f(); return 1; }, confirm: (t) => { perguntas.push(t); return opc.confirmar !== false; },
  };
  vm.createContext(caixa);
  for (const b of BLOCOS) vm.runInContext(b, caixa);
  const clicar = (dados) => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
  const enter = (id, valor) => { el(id).value = valor; el(id).ouvintes.keydown({ key: 'Enter', preventDefault() {} }); };
  return { caixa, el, pedidos, clicar, enter, recargas, perguntas, rotas, location };
}
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

/* uma lista com dois produtos na A-01-01-01 e um na B-01-01-01 (e um sem posição) */
const pos = (endereco, qtd, pegou, falta) => ({ endereco, qtd, pegou: pegou || 0, falta: falta || 0, resta: qtd - (pegou || 0) - (falta || 0) });
const LISTA = (o) => Object.assign({ id: 'L1', criada_em: '2026-12-05T13:00:00Z', quem: 'ana', mkt: 'ml', estado: 'aberta', aberta: true, a_pegar: 6,
  pedidos: [{ id: '9001', numero: '501', marketplace: 'ml' }, { id: '9002', numero: '502', marketplace: 'ml' }],
  linhas: [
    { chave: 'P1', sku: 'P1', descricao: 'Lixa 80', ean: '7891111111111', qtd: 3, pegar: [pos('A-01-01-01', 2), pos('B-01-01-01', 1)], sem_posicao: 0, img: 'https://img/p1.jpg', loc_bling: '' },
    { chave: 'P2', sku: 'P2', descricao: 'Disco <b>', ean: '', qtd: 2, pegar: [pos('A-01-01-01', 2)], sem_posicao: 0, img: null, loc_bling: '' },
    { chave: 'P3', sku: 'P3', descricao: 'Sem contar', ean: '', qtd: 1, pegar: [], sem_posicao: 1, img: null, loc_bling: 'PRATELEIRA 9' },
  ] }, o);
const semExtras = (l) => Object.assign({}, l, { linhas: l.linhas.map((ln) => { const c = Object.assign({}, ln); delete c.img; delete c.loc_bling; return c; }) });
const ver = (p) => { const c = new URL('http://x' + p.url).searchParams.get('codigo'); return /a-?01-?01-?01/i.test(c) ? { ok: true, endereco: { codigo: 'A-01-01-01' } } : /b-?01/i.test(c) ? { ok: true, endereco: { codigo: 'B-01-01-01' } } : { ok: true, endereco: null, codigo: c.toUpperCase() }; };

(async () => {
  /* ═══ A (2) — a rota serve a página ═══ */
  { const RS = require('../lib/checkout/rotas-galpao-separacao');
    const base = { prefixo: marca.PREFIXO, json: (res, st, c) => { res.st = st; res.corpo = c; }, readBody: async () => ({}), validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: '/tmp/nao-usado', empresaId: 'girassol',
      montarSeparacaoPorPedido: () => ({ pedidos: [] }), depoisDaSeparacao: async () => null };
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
    '/separar-listas': () => ({ ok: true, listas: [{ id: 'L0', criada_em: '2026-12-05T12:00:00Z', quem: 'beto', mkt: null, estado: 'aberta', aberta: true, pedidos: 2, produtos: 3, a_pegar: 4 },
      { id: 'LX', criada_em: '2026-12-04T12:00:00Z', quem: 'ana', mkt: 'shopee', estado: 'concluida', aberta: false, encerrada: true, fechada_por: 'ana', pedidos: 1, produtos: 1, a_pegar: 0 }] }),
    '/separacao-por-pedido': () => ({ ok: true, counts: { shopee: 1, ml: 2 } }),
  } });
  await folga();
  assert.deepStrictEqual(t.pedidos.map((p) => p.caminho), ['/separacao-por-pedido', '/separar-listas']);
  assert.strictEqual(t.el('fMkt').innerHTML, '<option value="">Todos os marketplaces (3)</option><option value="ml">Mercado Livre (2)</option><option value="shopee">Shopee (1)</option>', 'o filtro: os marketplaces de hoje, com quantos pedidos');
  { const h = t.el('listas').innerHTML;
    assert.ok(h.includes('data-acao="abrir" data-id="L0"') && h.includes('Todos os marketplaces') && h.includes('<b>4</b> pra pegar') && h.includes('criada por beto'), 'a aberta, com o botão de abrir');
    assert.ok(h.includes('Fechadas (as mais novas)') && h.includes('encerrada por ana') && !h.includes('data-id="LX"'), 'a fechada, sem abrir'); }
  /* criar: nada pra separar */
  t.rotas['/separar-criar'] = () => ({ _st: 409, ok: false, vazio: true, erro: 'os pedidos da fila já estão em outra lista' });
  t.el('fMkt').value = 'ml';
  t.clicar({ acao: 'criar' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo, t.el('msgListas').textContent, t.el('msgListas').className, t.el('cartaLista').hidden], [{ mkt: 'ml' }, 'os pedidos da fila já estão em outra lista', 'msg alerta', true]);
  /* criar: a lista abre — a INTEIRA, da rota dela (a resposta de criar é o resumo, sem a foto e o local do Bling — Codex #1141) */
  t.rotas['/separar-criar'] = () => ({ ok: true, lista: semExtras(LISTA()) });
  t.rotas['/separar-lista'] = () => ({ ok: true, lista: LISTA() });
  t.clicar({ acao: 'criar' }); await folga();
  assert.strictEqual(t.pedidos[t.pedidos.length - 1].url, marca.PREFIXO + '/separar-lista?id=L1', 'depois de criar, a lista inteira');
  assert.deepStrictEqual([t.el('cartaLista').hidden, t.el('cartaListas').hidden, t.el('bipe').hidden, t.location.hash, t.el('fPos').focos > 0], [false, true, false, '#lista=L1', true], 'a lista aberta, pronta pra bipar a posição');
  assert.strictEqual(t.el('listaSub').textContent, '2 pedido(s): 501, 502 · criada por ana');
  { const h = t.el('linhas').innerHTML;
    assert.ok(h.includes('<span class="cod">A-01-01-01</span> tirar <b>2</b>') && h.includes('<span class="cod">B-01-01-01</span> tirar <b>1</b>'), 'as posições de cada produto');
    assert.ok(h.includes('url(&quot;https://img/p1.jpg&quot;)') && h.includes('Disco &lt;b&gt;') && h.includes('⚠️ 1 sem posição no WMS · no Bling: <b>PRATELEIRA 9</b>'), 'a foto, o nome escapado e o que ficou sem posição com o local do Bling'); }

  /* ═══ C — o bipe ═══ */
  t.rotas['/localizacao-ver'] = ver;
  t.enter('fPos', 'Z-99-99-99'); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('campoProd').hidden], ['Z-99-99-99 não está cadastrado — confira a etiqueta', true]);
  t.enter('fPos', 'loc-a010101'); await folga();
  assert.deepStrictEqual([t.el('fPos').value, t.el('aqui').hidden, t.el('campoProd').hidden, t.el('fProd').focos > 0], ['A-01-01-01', false, false, true], 'a posição que o servidor disse');
  assert.ok(t.el('aqui').innerHTML.includes('📍 A-01-01-01 — tirar daqui:') && (t.el('aqui').innerHTML.match(/data-acao="nao-tem"/g) || []).length === 2, 'os dois produtos dela, cada um com o "não tem aqui"');
  /* (Codex #1141) a etiqueta nova recusada: a posição de antes deixa de valer — o produto bipado depois não vai pra ela */
  t.enter('fPos', 'Z-99-99-99'); await folga();
  assert.deepStrictEqual([t.el('campoProd').hidden, t.el('aqui').hidden, vm.runInContext('posAtual', t.caixa)], [true, true, null], 'a de antes não vale mais (nem por trás do campo)');
  t.enter('fProd', '7891111111111'); await folga();
  assert.deepStrictEqual([t.el('confirma').hidden, t.pedidos.filter((p) => p.caminho === '/separar-bipar').length], [true, 0], 'sem posição valendo, nada');
  /* a resposta velha não vale: bipou A, depois B, e a de A chegou por último */
  { let soltarA;
    t.rotas['/localizacao-ver'] = (p) => (/a-?01/i.test(p.url) ? new Promise((ok) => { soltarA = () => ok(ver(p)); }) : ver(p));
    t.enter('fPos', 'A-01-01-01'); await folga();
    t.enter('fPos', 'B-01-01-01'); await folga();
    soltarA(); await folga();
    assert.strictEqual(t.el('aqui').innerHTML.includes('📍 B-01-01-01'), true, 'vale a última etiqueta bipada');
    t.rotas['/localizacao-ver'] = ver; }
  t.enter('fPos', 'A-01-01-01'); await folga();
  /* vários produtos e o bipe não bate: "É este" — só depois de bipar */
  t.enter('fProd', '7899999999999'); await folga();
  assert.ok(/^Não reconheci 7899999999999/.test(t.el('msgBipe').textContent) && t.el('confirma').hidden);
  t.el('fProd').value = '';
  t.clicar({ acao: 'escolher', i: '1' });
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('confirma').hidden], ['Bipe o produto (ou digite o SKU) antes de escolher', true]);
  t.el('fProd').value = '7895555555555';
  t.clicar({ acao: 'escolher', i: '1' });
  assert.ok(!t.el('confirma').hidden && t.el('confirma').innerHTML.includes('value="2"') && t.el('confirma').innerHTML.includes('✓ Tirar de A-01-01-01'), 'É este: a quantidade que a lista manda tirar ali');
  /* o produto errado: o servidor recusa — volta pro bipe do produto */
  t.rotas['/separar-bipar'] = () => ({ _st: 400, ok: false, lido_errado: true, erro: 'o que foi bipado (7895555555555) não é P2 — confira o produto (nada foi tirado)' });
  t.el('fQtd').value = '2';
  t.clicar({ acao: 'tirar' }); await folga();
  { const c = t.pedidos[t.pedidos.length - 1].corpo;
    assert.deepStrictEqual([c.id, c.endereco, c.sku, c.lido, c.qtd, /^sep-[a-z0-9]+-[a-z0-9]+$/.test(c.envio), 'tirar' in c], ['L1', 'A-01-01-01', 'P2', '7895555555555', 2, true, false]); }
  assert.deepStrictEqual([/^Não tirou: o que foi bipado/.test(t.el('msgBipe').textContent), t.el('confirma').hidden, t.el('fProd').value], [true, true, '']);
  /* o EAN da linha: o produto; sem resposta — o MESMO código do bipe de novo */
  t.enter('fProd', '7891111111111'); await folga();
  assert.ok(!t.el('confirma').hidden && t.el('confirma').innerHTML.includes('SKU P1'));
  t.rotas['/separar-bipar'] = () => 'sem-rede';
  t.el('fQtd').value = '5';
  t.clicar({ acao: 'tirar' }); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.pedidos.filter((p) => p.caminho === '/separar-bipar').length], ['nesta posição a lista manda tirar 2 — não 5', 1], 'acima do que a lista manda: nem pede');
  t.el('fQtd').value = '2';
  t.clicar({ acao: 'tirar' }); await folga();
  const envio1 = t.pedidos[t.pedidos.length - 1].corpo.envio;
  assert.strictEqual(t.el('msgBipe').textContent, 'sem resposta do servidor (a internet caiu?) — tente de novo (toque em ✓ Tirar de novo: não tira duas vezes)');
  /* "voltar" e bipar o mesmo produto de novo: o MESMO código (a peça pode ter saído) */
  t.clicar({ acao: 'desistir' });
  t.enter('fProd', '7891111111111'); await folga();
  assert.ok(t.el('confirma').innerHTML.includes('o bipe de antes ficou sem resposta'), 'diz que é o mesmo bipe');
  /* a posição com outra pessoa: pergunta; "tirar" manda quem ela mostrou, com o MESMO código */
  const OC = [{ codigo: 'A-01-01-01', quem: 'lucas', empresa: 'girassol' }];
  t.rotas['/separar-bipar'] = (p) => (p.corpo.tirar ? { ok: true, separado: 2, lista: semExtras(LISTA({ a_pegar: 4, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) }
    : { _st: 409, ok: false, ocupada: OC, erro: 'A-01-01-01 está com lucas' });
  t.clicar({ acao: 'tirar' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo.envio, t.el('pergunta').hidden, t.el('pergunta').innerHTML.includes('A-01-01-01 está com lucas')], [envio1, false, true], 'o mesmo código; a pergunta');
  /* (Codex #1141) o ✓ Tirar (ou o Enter da quantidade) com a pergunta aberta NÃO tira a pessoa: só o botão da pergunta */
  t.clicar({ acao: 'tirar' }); await folga();
  assert.deepStrictEqual(['tirar' in t.pedidos[t.pedidos.length - 1].corpo, t.el('pergunta').hidden], [false, false], 'sem o botão da pergunta: ninguém é tirado');
  t.el('fQtd').ouvintes.keydown({ key: 'Enter', preventDefault() {} }); await folga();
  assert.strictEqual('tirar' in t.pedidos[t.pedidos.length - 1].corpo, false, 'nem pelo Enter da quantidade');
  t.clicar({ acao: 'tirar-pessoa' }); await folga();
  { const c = t.pedidos[t.pedidos.length - 1].corpo;
    assert.deepStrictEqual([c.envio, c.tirar], [envio1, OC], 'tirou ele, com quem a tela mostrou'); }
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('pergunta').hidden, t.el('confirma').hidden, t.el('aqui').hidden], ['✓ Tirou 2 × P1 de A-01-01-01', 'msg ok', true, true, false], 'tirou; a posição ainda tem o P2');
  assert.ok(t.el('linhas').innerHTML.includes('url(&quot;https://img/p1.jpg&quot;)') && t.el('linhas').innerHTML.includes('<span class="ok">✓ 2</span>'), 'a foto continua (a resposta do bipe não traz) e o pego aparece');
  /* (Codex #1141) com a peça sendo tirada, "voltar" (e bipar outra coisa) não muda nada: a resposta chega e vale */
  { let soltar;
    t.enter('fProd', 'p2'); await folga();
    const n0 = t.pedidos.length;
    t.rotas['/separar-bipar'] = () => new Promise((ok) => { soltar = () => ok({ ok: true, separado: 1, lista: semExtras(LISTA({ a_pegar: 3, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 1)] }), LISTA().linhas[2]] })) }); });
    t.el('fQtd').value = '1';
    t.clicar({ acao: 'tirar' }); await folga();
    t.clicar({ acao: 'desistir' }); t.enter('fPos', 'B-01-01-01'); t.enter('fProd', 'P1'); t.clicar({ acao: 'tirar' });
    assert.deepStrictEqual([t.el('confirma').hidden, vm.runInContext('posAtual', t.caixa), t.pedidos.length - n0], [false, 'A-01-01-01', 1], 'com a peça no ar, o "voltar" e o bipe de outra posição não mexem em nada');
    soltar(); await folga();
    assert.deepStrictEqual([t.pedidos.length - n0, t.el('msgBipe').textContent, t.el('confirma').hidden], [1, '✓ Tirou 1 × P2 de A-01-01-01', true], 'um pedido só; a resposta aplicada, sem erro'); }
  /* a posição acabou: a próxima */
  t.enter('fProd', 'p2'); await folga();
  t.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, bling: { ok: false, erro: 'o Bling não respondeu' }, lista: semExtras(LISTA({ a_pegar: 2, linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 2), pos('B-01-01-01', 1)] }), Object.assign({}, LISTA().linhas[1], { pegar: [pos('A-01-01-01', 2, 2)] }), LISTA().linhas[2]] })) });
  t.el('fQtd').value = '1';
  t.clicar({ acao: 'tirar' }); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('aqui').hidden, t.el('campoProd').hidden, t.el('fPos').value],
    ['✓ Tirou 1 × P2 de A-01-01-01 — ⚠️ a localização no Bling não subiu agora: o Bling não respondeu · próxima posição: B-01-01-01', 'msg alerta', true, true, ''], 'a posição acabou: a próxima; o Bling que falhou, dito');
  /* a última peça: a lista concluída */
  t.enter('fPos', 'B-01-01-01'); await folga();
  t.enter('fProd', '7890000000000'); await folga();   /* (um produto só na posição e o código não é o do pedido: vai pro servidor conferir — o EAN pode ser um que só o catálogo conhece) */
  assert.ok(t.el('confirma').innerHTML.includes('value="1"') && t.el('confirma').innerHTML.includes('SKU P1'), 'na B-01-01-01 a lista manda tirar 1 do P1');
  t.el('fQtd').value = '1';   /* (o campo de mentira não lê o value do HTML novo: o que a pessoa vê) */
  t.rotas['/separar-bipar'] = () => ({ ok: true, separado: 1, bling: { ok: false, erro: 'o Bling caiu' }, lista: semExtras(LISTA({ estado: 'concluida', aberta: false, a_pegar: 0 })) });
  t.clicar({ acao: 'tirar' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo.lido, t.el('msgBipe').textContent, t.el('msgBipe').className, t.el('bipe').hidden],
    ['7890000000000', '✓ Tirou 1 × P1 de B-01-01-01 — ⚠️ a localização no Bling não subiu agora: o Bling caiu · 🎉 Lista concluída!', 'msg alerta', true]);
  /* (Codex #1141) a mensagem fica FORA do bipe: com ele escondido (a lista fechou), o resultado e o aviso continuam à vista */
  assert.ok(/<div id="pergunta" class="pergunta" hidden><\/div>\s*<\/div>[\s\S]*?<div id="msgBipe"/.test(HTML) && HTML.indexOf('id="msgBipe"') < HTML.indexOf('<div id="linhas">'), 'o msgBipe depois do fim do bipe');

  /* ═══ D — não tem aqui, encerrar, cancelar, a sessão que caiu ═══ */
  t = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
  await folga();
  assert.ok(t.pedidos.some((p) => p.url === marca.PREFIXO + '/separar-lista?id=L1') && !t.el('cartaLista').hidden, 'o recarregar com #lista= abre a lista de novo');
  t.enter('fPos', 'A-01-01-01'); await folga();
  t.rotas['/separar-nao-tem'] = () => ({ ok: true, lista: semExtras(LISTA()), recontar: 'A-01-01-01', outras: [{ endereco: 'C-01-01-01', qtd: 2 }], sem_posicao: 0 });
  t.clicar({ acao: 'nao-tem', i: '1' }); await folga();
  assert.deepStrictEqual([t.pedidos[t.pedidos.length - 1].corpo, t.el('msgBipe').textContent, /^Não tem P2 em A-01-01-01\?/.test(t.perguntas[0])], [{ id: 'L1', endereco: 'A-01-01-01', sku: 'P2' }, 'Ok — pegue em C-01-01-01 (2)', true]);
  t.rotas['/separar-cancelar'] = () => ({ _st: 409, ok: false, pegou: true, erro: 'já tem peça separada nesta lista — não dá pra cancelar' });
  t.clicar({ acao: 'cancelar' }); await folga();
  assert.deepStrictEqual([t.el('msgBipe').textContent, t.el('cartaLista').hidden], ['Não cancelou: já tem peça separada nesta lista — não dá pra cancelar', false]);
  t.rotas['/separar-encerrar'] = () => ({ ok: true, lista: LISTA({ estado: 'concluida', aberta: false, encerrada: true }) });
  t.rotas['/separar-listas'] = () => ({ ok: true, listas: [] });
  t.clicar({ acao: 'encerrar' }); await folga();
  assert.deepStrictEqual([t.pedidos.some((p) => p.caminho === '/separar-encerrar' && p.corpo.id === 'L1'), t.el('cartaLista').hidden, t.el('cartaListas').hidden, t.el('msgListas').textContent, t.location.hash], [true, true, false, 'Lista encerrada.', '']);
  /* "não" no confirmar: nada é pedido */
  { const t2 = montar({ hash: '#lista=L1', confirmar: false, rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }) } });
    await folga(); const n = t2.pedidos.length;
    t2.clicar({ acao: 'encerrar' }); await folga();
    assert.strictEqual(t2.pedidos.length, n, 'não confirmou: nada foi pedido'); }
  /* (Codex #1141, 2ª) os bipes sem resposta ficam guardados UM POR PRODUTO: o P1 sem resposta, o P2 dá certo no meio, e o P1 de
     novo vai com o código DELE; e o bipe novo do produto invalida o escolhido antes (o ✓ Tirar não manda o de antes) */
  { const t4 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t4.enter('fPos', 'A-01-01-01'); await folga();
    t4.enter('fProd', '7891111111111'); await folga();
    t4.rotas['/separar-bipar'] = () => 'sem-rede';
    t4.el('fQtd').value = '1';
    t4.clicar({ acao: 'tirar' }); await folga();
    const e1 = t4.pedidos[t4.pedidos.length - 1].corpo.envio;
    t4.enter('fProd', '7899999999999'); await folga();   /* (um código que não bate, com o P1 escolhido) */
    assert.deepStrictEqual([t4.el('confirma').hidden, vm.runInContext('escolhido', t4.caixa)], [true, null], 'o bipe novo invalida o escolhido antes');
    const n = t4.pedidos.length; t4.clicar({ acao: 'tirar' }); await folga();
    assert.strictEqual(t4.pedidos.length, n, 'e o ✓ Tirar não manda o de antes');
    t4.enter('fProd', 'p2'); await folga();
    t4.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LISTA()) });
    t4.el('fQtd').value = '2';
    t4.clicar({ acao: 'tirar' }); await folga();
    assert.notStrictEqual(t4.pedidos[t4.pedidos.length - 1].corpo.envio, e1, 'o P2 com o código dele');
    t4.enter('fProd', '7891111111111'); await folga();
    t4.el('fQtd').value = '1';
    t4.clicar({ acao: 'tirar' }); await folga();
    assert.deepStrictEqual([t4.pedidos[t4.pedidos.length - 1].corpo.sku, t4.pedidos[t4.pedidos.length - 1].corpo.envio], ['P1', e1], 'o P1 de novo: o código dele, mesmo com o P2 no meio'); }
  /* (conferindo a mesma função) a resposta que NÃO é a decisão da separação — o 502 de um deploy, sem o corpo do servidor, ou um
     5xx no meio do bipe: a peça pode ter saído — não diz "não tirou", e o mesmo produto vai com o MESMO código. A decisão dela
     (um 4xx com o corpo): não tirou, e o bipe seguinte é outro */
  { const t6 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t6.enter('fPos', 'A-01-01-01'); await folga();
    const tirarP1 = async (resposta) => { t6.enter('fProd', '7891111111111'); await folga(); t6.rotas['/separar-bipar'] = () => resposta; t6.el('fQtd').value = '1'; t6.clicar({ acao: 'tirar' }); await folga(); return t6.pedidos[t6.pedidos.length - 1].corpo.envio; };
    const e1 = await tirarP1({ _st: 502, _semCorpo: true });
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se tirou (HTTP 502) — toque em ✓ Tirar de novo: não tira duas vezes', 'o 502 sem o corpo do servidor: não diz "não tirou"');
    assert.strictEqual(await tirarP1({ _st: 200, _semCorpo: true }), e1, 'bipando de novo: o mesmo código');
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se tirou (HTTP 200) — toque em ✓ Tirar de novo: não tira duas vezes', 'a resposta sem o corpo: também não');
    assert.strictEqual(await tirarP1({ _st: 500, ok: false, erro: 'falhou no meio' }), e1, 'o mesmo código');
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não deu pra saber se tirou (falhou no meio) — toque em ✓ Tirar de novo: não tira duas vezes', 'o 5xx: também não');
    assert.strictEqual(await tirarP1({ _st: 400, ok: false, erro: 'quantidade inválida' }), e1, 'ainda o mesmo (o 5xx guardou)');
    assert.strictEqual(t6.el('msgBipe').textContent, 'Não tirou: quantidade inválida', 'a decisão da separação: não tirou');
    const e2 = await tirarP1({ _st: 401, ok: false, erro: 'precisa estar logado' });
    assert.deepStrictEqual([e2 !== e1, t6.el('msgBipe').textContent], [true, 'Não tirou: a sessão caiu (ela cai todo dia à meia-noite) — abrindo a tela de entrar…'], 'depois dela o bipe é outro; a sessão que caiu: não tirou');
    assert.notStrictEqual(await tirarP1({ _st: 400, ok: false, erro: 'x' }), e2, 'e o seguinte também é outro (a sessão não chegou na separação)'); }
  /* (Codex #1141, 3ª) o bipe sem resposta vai de novo IGUAL: com outra quantidade no campo (ou bipado pelo SKU em vez do EAN), vai
     a quantidade e o código lido de antes — a repetição diferente o servidor recusa, e a recusa não diz se o de antes tirou */
  { const t7 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t7.enter('fPos', 'A-01-01-01'); await folga();
    t7.enter('fProd', '7891111111111'); await folga();
    t7.rotas['/separar-bipar'] = () => 'sem-rede';
    t7.el('fQtd').value = '1';
    t7.clicar({ acao: 'tirar' }); await folga();
    const e1 = t7.pedidos[t7.pedidos.length - 1].corpo.envio;
    assert.deepStrictEqual([t7.el('fQtd').value, t7.el('fQtd').readOnly], ['1', true], 'logo sem a resposta: o campo trava no que vai de novo');
    t7.enter('fProd', 'p1'); await folga();
    assert.ok(t7.el('confirma').innerHTML.includes('vai o mesmo, com 1') && /id="fQtd"[^>]* readonly>/.test(t7.el('confirma').innerHTML), 'a quantidade de antes, sem mudar');
    const vistos = {};
    t7.rotas['/separar-bipar'] = (p) => { const c = p.corpo; if (vistos[c.envio] && vistos[c.envio] !== c.qtd) return { _st: 400, ok: false, erro: 'este envio já foi usado em outro bipe — atualize a lista e bipe de novo' }; vistos[c.envio] = c.qtd; return { ok: true, repetido: true, separado: c.qtd, lista: semExtras(LISTA()) }; };
    vistos[e1] = 1;   /* (o de antes chegou no servidor: tirou 1) */
    t7.el('fQtd').value = '2';
    t7.clicar({ acao: 'tirar' }); await folga();
    { const c = t7.pedidos[t7.pedidos.length - 1].corpo;
      assert.deepStrictEqual([c.envio, c.qtd, c.lido, /^✓ Tirou 1 × P1 de A-01-01-01 \(já tinha ido\)/.test(t7.el('msgBipe').textContent)], [e1, 1, '7891111111111', true], 'a repetição IGUAL: o servidor responde o de antes'); }
    t7.enter('fProd', '7891111111111'); await folga();
    assert.ok(!t7.el('confirma').innerHTML.includes('readonly'), 'com a resposta, o bipe seguinte é livre');
    t7.el('fQtd').value = '1';
    t7.clicar({ acao: 'tirar' }); await folga();
    assert.notStrictEqual(t7.pedidos[t7.pedidos.length - 1].corpo.envio, e1, 'e vai com outro código'); }
  /* e a repetição IGUAL vai mesmo que a lista, atualizada no meio, mande tirar menos ali agora (a conta dela já pode incluir o de
     antes): barrar aqui deixaria o bipe sem resposta pra sempre */
  { const t8 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    t8.enter('fPos', 'A-01-01-01'); await folga();
    t8.enter('fProd', '7891111111111'); await folga();
    t8.rotas['/separar-bipar'] = () => 'sem-rede';
    t8.el('fQtd').value = '2';
    t8.clicar({ acao: 'tirar' }); await folga();
    const e1 = t8.pedidos[t8.pedidos.length - 1].corpo.envio;
    t8.enter('fProd', 'p2'); await folga();
    t8.rotas['/separar-bipar'] = () => ({ ok: true, separado: 2, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 1), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) });
    t8.clicar({ acao: 'tirar' }); await folga();
    t8.enter('fProd', '7891111111111'); await folga();
    const n = t8.pedidos.length;
    t8.clicar({ acao: 'tirar' }); await folga();
    assert.deepStrictEqual([t8.pedidos.length, t8.pedidos[t8.pedidos.length - 1].corpo.envio, t8.pedidos[t8.pedidos.length - 1].corpo.qtd], [n + 1, e1, 2], 'a repetição igual vai, mesmo acima do que a lista diz agora'); }
  /* (Codex #1141, 4ª) a posição que vale é a que o campo mostra: a etiqueta bipada com a peça no ar não vale e o campo volta pra
     posição de agora (o caso do Codex: o campo dizia B e a peça seguinte saía da A); digitada sem Enter, ou o campo apagado, nada se
     escolhe nem sai até conferir */
  { let solta = null;
    const t9 = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LISTA() }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver,
      '/separar-bipar': () => new Promise((ok) => { solta = () => ok({ ok: true, separado: 1, lista: semExtras(LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { pegar: [pos('A-01-01-01', 2, 1), pos('B-01-01-01', 1)] }), LISTA().linhas[1], LISTA().linhas[2]] })) }); }),
      '/separar-nao-tem': () => ({ ok: true, lista: semExtras(LISTA()), outras: [], sem_posicao: 0 }) } });
    await folga();
    t9.enter('fPos', 'A-01-01-01'); await folga();
    t9.enter('fProd', '7891111111111'); await folga();
    t9.el('fQtd').value = '1';
    t9.clicar({ acao: 'tirar' }); await folga();
    const nVer = t9.pedidos.filter((p) => p.caminho === '/localizacao-ver').length;
    t9.enter('fPos', 'B-01-01-01'); await folga();
    assert.deepStrictEqual([t9.el('fPos').value, t9.pedidos.filter((p) => p.caminho === '/localizacao-ver').length, t9.el('msgBipe').textContent], ['A-01-01-01', nVer, 'espere a resposta — depois bipe de novo'], 'com a peça no ar: a etiqueta não vale e o campo volta pra A');
    t9.enter('fProd', 'p2'); await folga();
    assert.strictEqual(t9.el('fProd').value, '', 'o produto bipado com a peça no ar também não fica no campo');
    solta(); await folga();
    assert.deepStrictEqual([vm.runInContext('posAtual', t9.caixa), t9.el('fPos').value], ['A-01-01-01', 'A-01-01-01'], 'a resposta: a A continua, e o campo diz A');
    const nBip = () => t9.pedidos.filter((p) => p.caminho === '/separar-bipar' || p.caminho === '/separar-nao-tem').length, n0 = nBip();
    t9.el('fPos').value = 'B-01-01-01';   /* (digitada, sem Enter) */
    t9.enter('fProd', 'p2'); await folga();
    assert.deepStrictEqual([t9.el('confirma').hidden, t9.el('msgBipe').textContent], [true, 'o campo da posição está com "B-01-01-01" — bipe a etiqueta pra conferir (a conferida é A-01-01-01)'], 'o produto não se escolhe');
    t9.el('fProd').value = 'p2';
    t9.clicar({ acao: 'escolher', i: '1' });
    t9.clicar({ acao: 'nao-tem', i: '1' }); await folga();
    assert.deepStrictEqual([t9.el('confirma').hidden, nBip()], [true, n0], 'nem pelo "É este", nem o "Não tem aqui"');
    t9.el('fPos').value = 'A-01-01-01';
    t9.enter('fProd', 'p2'); await folga();
    assert.ok(!t9.el('confirma').hidden, 'o campo de volta na A: escolhe');
    t9.el('fPos').value = '';   /* (o campo apagado, com o produto escolhido) */
    t9.clicar({ acao: 'tirar' }); await folga();
    assert.deepStrictEqual([nBip(), /^o campo da posição está com nada/.test(t9.el('msgBipe').textContent)], [n0, true], 'e o ✓ Tirar não manda'); }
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
    const js = "if (WMS_LIGADO && document.getElementById('svPos')) document.getElementById('svPos').style.display = '';";
    for (const [x, lig] of [[h, true], [hAmb, false]]) {
      const a = { style: { display: 'none' } };
      vm.runInNewContext('const WMS_LIGADO = ' + lig + ';\n' + js, { document: { getElementById: () => a } });
      assert.strictEqual(a.style.display, lig ? '' : 'none', 'com o WMS ' + (lig ? 'ligado aparece' : 'desligado (a AMB) fica escondido'));
      assert.ok(x.includes(js), 'o painel mostra o botão pela constante do WMS');
    } }

  /* ═══ 05/12 (passo 3b) — a 📦 caixa fechada inteira e a caixa a abrir: na posição (a linha de baixo dela) e no ✓ Tirar ═══ */
  { const cx = (p) => Object.assign(pos(p.endereco, p.qtd, p.pegou), p);
    const LC = LISTA({ linhas: [Object.assign({}, LISTA().linhas[0], { qtd: 12, pegar: [cx({ endereco: 'A-01-01-01', qtd: 10, por_caixa: 10 }), cx({ endereco: 'B-01-01-01', qtd: 2 })] }),
      Object.assign({}, LISTA().linhas[1], { qtd: 25, pegar: [cx({ endereco: 'A-01-01-01', qtd: 25, por_caixa: 10 })] }),
      Object.assign({}, LISTA().linhas[2], { qtd: 3, pegar: [cx({ endereco: 'B-01-01-01', qtd: 3, por_caixa: 12 })], sem_posicao: 0 })] });
    const tc = montar({ hash: '#lista=L1', rotas: { '/separar-lista': () => ({ ok: true, lista: LC }), '/separacao-por-pedido': () => ({ ok: true, counts: {} }), '/localizacao-ver': ver } });
    await folga();
    const h = tc.el('linhas').innerHTML;
    assert.ok(h.includes('<span class="cod">A-01-01-01</span> tirar <b>10</b><span class="cx">📦 1 caixa fechada de 10</span></div>'), 'a caixa fechada inteira');
    assert.ok(h.includes('<span class="cod">B-01-01-01</span> tirar <b>2</b></div>'), 'a solta: sem o 📦');
    assert.ok(h.includes('tirar <b>25</b><span class="cx">📦 2 fechadas de 10 + abrir 1 e tirar 5</span>'), 'as fechadas e a aberta na mesma posição');
    assert.ok(h.includes('tirar <b>3</b><span class="cx">📦 abrir 1 caixa de 12 e tirar 3</span>'), 'só a aberta');
    const t = vm.runInContext('caixaTxt', tc.caixa);
    assert.deepStrictEqual([t({}), t(null), t({ resta: 0, por_caixa: 10 }), t({ resta: 5, por_caixa: 1 }), t({ resta: 5 }), t({ resta: 18, por_caixa: 6 }), t({ resta: 8, por_caixa: 6 }), t({ resta: 6, por_caixa: 6 })],
      ['', '', '', '', '', '📦 3 caixas fechadas de 6', '📦 1 fechada de 6 + abrir 1 e tirar 2', '📦 1 caixa fechada de 6'], 'do que falta: as fechadas (falta ÷ peças por caixa) e o resto de uma aberta');
    /* (Codex #1147) o bipe parcial: o que falta — tirou 10 dos 25, faltam 15: 1 fechada e 5 de uma aberta (nunca as 2 + 5 de antes) */
    assert.strictEqual(t(cx({ endereco: 'A-01-01-01', qtd: 25, pegou: 10, por_caixa: 10 })), '📦 1 fechada de 10 + abrir 1 e tirar 5');
    assert.strictEqual(t(cx({ endereco: 'A-01-01-01', qtd: 25, pegou: 25, por_caixa: 10 })), '', 'feita: nada');
    /* no ✓ Tirar, logo acima da quantidade */
    tc.enter('fPos', 'A-01-01-01'); await folga();
    tc.enter('fProd', '7891111111111'); await folga();
    assert.ok(tc.el('confirma').innerHTML.includes('<div class="cxq" id="cxq">📦 1 caixa fechada de 10</div><div class="qrow">') && tc.el('confirma').innerHTML.includes('value="10"'), tc.el('confirma').innerHTML.slice(0, 400));
    tc.clicar({ acao: 'desistir' });
    tc.enter('fProd', 'P2'); await folga();
    assert.ok(tc.el('confirma').innerHTML.includes('<div class="cxq" id="cxq">📦 2 fechadas de 10 + abrir 1 e tirar 5</div>'));
    /* (Codex #1147) mudou a quantidade no campo: o 📦 é o da quantidade que vai — 10 é 1 fechada; 7, de uma aberta */
    for (const [v, txt] of [['10', '📦 1 caixa fechada de 10'], ['7', '📦 abrir 1 caixa de 10 e tirar 7'], ['', ''], ['25', '📦 2 fechadas de 10 + abrir 1 e tirar 5']]) {
      tc.el('fQtd').value = v; tc.el('fQtd').ouvintes.input();
      assert.strictEqual(tc.el('cxq').textContent, txt, 'com ' + v);
    }
    /* o bipe de 10 ficou sem resposta: bipou de novo, vai o MESMO (10, sem mudar) — o 📦 é o dos 10, não o dos 25 que faltam */
    tc.rotas['/separar-bipar'] = () => 'sem-rede';
    tc.el('fQtd').value = '10'; tc.el('fQtd').ouvintes.input();
    tc.clicar({ acao: 'tirar' }); await folga();
    tc.clicar({ acao: 'desistir' });
    tc.enter('fProd', 'P2'); await folga();
    assert.ok(tc.el('confirma').innerHTML.includes('o bipe de antes ficou sem resposta') && tc.el('confirma').innerHTML.includes('<div class="cxq" id="cxq">📦 1 caixa fechada de 10</div>') && tc.el('confirma').innerHTML.includes('value="10" readonly'),
      tc.el('confirma').innerHTML.slice(0, 500));
    tc.clicar({ acao: 'desistir' });
    tc.enter('fPos', 'B-01-01-01'); await folga();
    tc.enter('fProd', '7891111111111'); await folga();
    assert.ok(!tc.el('confirma').innerHTML.includes('class="cxq"'), 'a solta: sem o 📦');
    assert.ok(HTML.includes('  .pos .cx{flex-basis:100%;font-size:13px;color:var(--girassol)}') && HTML.includes('  .cxq{font-size:14px;color:var(--girassol);margin:2px 0 4px}'), 'o 📦 na linha de baixo da posição, na cor de destaque'); }

  _fim = true;
  console.log('ok — a tela de separar pela posição: a montagem e a rota, as listas (o filtro de hoje, criar, abrir, o #lista=), o bipe (a posição pelo servidor, o produto pelo SKU/EAN ou "É este" depois de bipar, a quantidade, o mesmo código sem resposta, a posição com outra pessoa, o produto errado, a próxima posição, a lista concluída), não tem aqui, encerrar, cancelar, a sessão que caiu; o botão no painel');
})().catch((e) => { console.error(e); process.exit(1); });
