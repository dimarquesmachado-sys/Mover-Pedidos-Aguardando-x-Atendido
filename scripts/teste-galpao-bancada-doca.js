'use strict';
/* A 🧰 BANCADA E A 🚚 DOCA NO DESENHO DA PLANTA (20/12/2026 — passo 6e2a do docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D1).
   O dono escolheu: "Você marca uma vez no desenho da planta onde ficam a bancada de embalagem e a doca. Aí a distância de
   cada posição vira metros e a escolha da casa melhora."
   A. lib/galpao-planta-ajustes: as marcas válidas são lidas e gravadas; tipo desconhecido, número em texto, negativo, acima
      do teto ou formato estranho = ERRO (nunca "sem marca")
   B. lib/galpao-planta › mudar 'marco': marcar, igual não grava, mudar o lugar, tirar (e tirar o que não tem), pedido
      inválido = 400, ajustes ilegíveis = 409 sem tocar no arquivo; a planta (ruas e posições) não muda; o histórico diz
      quem marcou. › marcos: o que está gravado, e "não sei" (ok:false) com os ajustes ilegíveis
   C. a rota: só o admin marca; a planta da tela leva as marcas
   D. a tela: o toque vira o ponto do desenho (com o zoom e o esticar), fora do desenho não vira nada; as etiquetas das marcas
      entram no desenho no ponto, esticam junto (--ex, --ey), mudam de lugar e saem; a tela liga o toque antes de escolher
      o prédio, e o cartão do admin tem os botões */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bancada-doca-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
const A = require('../lib/galpao-planta-ajustes');
const P = require('../lib/galpao-planta');
const M = require('../lib/checkout/painel/mapa-galpao');
const ARQ = process.env.GALPAO_PLANTA_FILE;
const base = JSON.stringify(P.ruas());
const limpar = () => { try { fs.unlinkSync(ARQ); } catch (e) { /* já não tinha */ } P.recarregar(); };
const T0 = Date.UTC(2026, 11, 20, 15, 0, 0);

(async () => {
  /* ═══ A ═══ */
  limpar();
  assert.deepStrictEqual(A.ler().ajustes.marcos, {}, 'sem arquivo: nenhuma marca');
  assert.deepStrictEqual(P.marcos(), { ok: true, bancada: null, doca: null }, 'sem arquivo: as duas por marcar');
  for (const [marcos, re] of [[[], /formato desconhecido/], ['x', /formato desconhecido/], [{ mesa: { x: 1, y: 1 } }, /marca inválida: mesa/],
    [{ bancada: { x: '10', y: 5 } }, /marca inválida: bancada/], [{ doca: { x: -1, y: 5 } }, /marca inválida: doca/],
    [{ doca: { x: 5, y: A.MAX_COORD + 1 } }, /marca inválida: doca/], [{ bancada: { x: 1.5, y: 5 } }, /marca inválida/], [{ bancada: [1, 2] }, /marca inválida/],
    [{ bancada: null }, /marca inválida/]]) {
    fs.writeFileSync(ARQ, JSON.stringify({ marcos }));
    const r = A.ler();
    assert.ok(r.ok === false && re.test(r.erro), JSON.stringify(marcos) + ' → ' + JSON.stringify(r));
    P.recarregar();
    assert.strictEqual(P.marcos().ok, false, 'ilegível: não sei onde está (nunca "não marcada")');
  }
  fs.writeFileSync(ARQ, JSON.stringify({ marcos: { bancada: { x: 600, y: 900, lixo: 1 }, doca: { x: 0, y: A.MAX_COORD } } }));
  assert.deepStrictEqual(A.ler().ajustes.marcos, { bancada: { x: 600, y: 900 }, doca: { x: 0, y: A.MAX_COORD } }, 'só os dois números; 0 e o teto valem');
  const lido = A.ler().ajustes;
  assert.deepStrictEqual(A.gravar(lido), { ok: true });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(ARQ, 'utf8')).marcos, { bancada: { x: 600, y: 900 }, doca: { x: 0, y: A.MAX_COORD } }, 'gravar leva as marcas');

  /* ═══ B ═══ */
  limpar();
  let r = P.mudar({ acao: 'marco', tipo: 'bancada', x: 610, y: 905 }, 'chefe', T0);
  assert.deepStrictEqual(r, { ok: true, acao: 'marco', tipo: 'bancada', codigo: 'bancada', marco: { x: 610, y: 905 }, saiu: [], entrou: [] });
  assert.deepStrictEqual(P.marcos(), { ok: true, bancada: { x: 610, y: 905 }, doca: null }, 'quem lê já vê');
  assert.strictEqual(JSON.stringify(P.ruas()), base, 'a marca não mexe na planta');
  assert.deepStrictEqual(A.ler().ajustes.historico, [{ em: new Date(T0).toISOString(), por: 'chefe', acao: 'marco', codigo: 'bancada', de: null, para: { x: 610, y: 905 } }]);
  assert.deepStrictEqual(P.ajustesInfo().ultima.acao, 'marco', 'a última mudança é a marca');
  r = P.mudar({ acao: 'marco', tipo: 'bancada', x: 610, y: 905 }, 'chefe', T0 + 1000);
  assert.deepStrictEqual([r.ok, r.igual, r.marco], [true, true, { x: 610, y: 905 }]);
  assert.strictEqual(A.ler().ajustes.historico.length, 1, 'o "igual" não entra no histórico');
  r = P.mudar({ acao: 'marco', tipo: 'bancada', x: 400, y: 905 }, 'chefe', T0 + 2000);
  assert.deepStrictEqual([r.ok, r.igual, r.marco], [true, undefined, { x: 400, y: 905 }], 'mudar o lugar');
  assert.deepStrictEqual(A.ler().ajustes.historico.slice(-1)[0].de, { x: 610, y: 905 }, 'o histórico guarda de onde saiu');
  r = P.mudar({ acao: 'marco', tipo: 'doca', x: 1100, y: 200 }, 'chefe', T0 + 3000);
  assert.deepStrictEqual(P.marcos(), { ok: true, bancada: { x: 400, y: 905 }, doca: { x: 1100, y: 200 } }, 'as duas');
  r = P.mudar({ acao: 'marco', tipo: 'doca', tirar: true }, 'chefe', T0 + 4000);
  assert.deepStrictEqual([r.ok, r.marco, P.marcos().doca, P.marcos().bancada], [true, null, null, { x: 400, y: 905 }], 'tirar uma não mexe na outra');
  assert.deepStrictEqual(A.ler().ajustes.historico.slice(-1)[0], { em: new Date(T0 + 4000).toISOString(), por: 'chefe', acao: 'marco', codigo: 'doca', de: { x: 1100, y: 200 }, para: null });
  const n = A.ler().ajustes.historico.length;
  r = P.mudar({ acao: 'marco', tipo: 'doca', tirar: true }, 'chefe', T0 + 5000);
  assert.deepStrictEqual([r.ok, r.igual, r.marco, A.ler().ajustes.historico.length], [true, true, null, n], 'tirar a que não tem: nada muda');
  for (const [o, re] of [[{ acao: 'marco', tipo: 'mesa', x: 1, y: 1 }, /a bancada ou a doca/], [{ acao: 'marco', x: 1, y: 1 }, /a bancada ou a doca/],
    [{ acao: 'marco', tipo: 'bancada' }, /ponto do desenho/], [{ acao: 'marco', tipo: 'bancada', x: '10', y: 5 }, /ponto do desenho/],
    [{ acao: 'marco', tipo: 'doca', x: 10, y: -2 }, /ponto do desenho/], [{ acao: 'marco', tipo: 'doca', x: A.MAX_COORD + 1, y: 2 }, /ponto do desenho/],
    [{ acao: 'marco', tipo: 'doca', x: 10.5, y: 2 }, /ponto do desenho/], [{ acao: 'marco', tipo: 'doca', tirar: 'sim', x: 'a' }, /ponto do desenho/]]) {
    const x = P.mudar(o, 'chefe', T0);
    assert.ok(x.ok === false && x.status === 400 && re.test(x.erro), JSON.stringify(o) + ' → ' + JSON.stringify(x));
  }
  assert.deepStrictEqual(P.marcos(), { ok: true, bancada: { x: 400, y: 905 }, doca: null }, 'pedido inválido não muda nada');
  /* os ajustes ilegíveis: 409, o arquivo fica como estava */
  fs.writeFileSync(ARQ, '{');
  P.recarregar();
  r = P.mudar({ acao: 'marco', tipo: 'bancada', x: 1, y: 1 }, 'chefe', T0);
  assert.deepStrictEqual([r.ok, r.status, fs.readFileSync(ARQ, 'utf8')], [false, 409, '{'], 'ilegível: nada é gravado por cima');
  assert.strictEqual(P.marcos().ok, false);
  limpar();
  /* as marcas convivem com as outras mudanças (o editar não apaga a marca, e vice-versa) */
  P.mudar({ acao: 'marco', tipo: 'bancada', x: 500, y: 950 }, 'chefe', T0);
  P.mudar({ acao: 'editar', codigo: 'B-04', niveis: 5, aptos: 2 }, 'chefe', T0 + 1000);
  assert.deepStrictEqual([P.marcos().bancada, P.predio('B-04').niveis], [{ x: 500, y: 950 }, 5], 'editar o prédio mantém a marca');
  P.mudar({ acao: 'marco', tipo: 'doca', x: 1150, y: 300 }, 'chefe', T0 + 2000);
  assert.strictEqual(P.predio('B-04').niveis, 5, 'marcar mantém o prédio mudado');
  limpar();

  /* ═══ C ═══ a rota */
  const rotas = require('../lib/checkout/rotas-enderecos');
  const rodar = async (souAdmin, metodo, caminho, corpo) => {
    let saida = null;
    const h = rotas.criar(Object.assign({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => T0,
      json: (res, st, obj) => { saida = { st, obj }; }, readBody: async () => corpo, validarSessao: () => ({ nome: 'quem' }) }, souAdmin === undefined ? {} : { souAdmin }));
    await h({ headers: {} }, {}, new URL('http://h' + caminho), metodo);
    return saida;
  };
  let s = await rodar(() => false, 'POST', '/x/enderecos-planta-mudar', { acao: 'marco', tipo: 'bancada', x: 300, y: 900 });
  assert.deepStrictEqual([s.st, s.obj, P.marcos().bancada], [403, { ok: false, erro: 'só o admin muda a planta do galpão' }, null], 'o estoquista não marca');
  s = await rodar((nome) => nome === 'quem', 'POST', '/x/enderecos-planta-mudar', { acao: 'marco', tipo: 'bancada', x: 300, y: 900 });
  assert.deepStrictEqual([s.st, s.obj.ok, s.obj.marco, A.ler().ajustes.historico.slice(-1)[0].por], [200, true, { x: 300, y: 900 }, 'quem'], 'o admin marca');
  s = await rodar((nome) => nome === 'quem', 'POST', '/x/enderecos-planta-mudar', { acao: 'marco', tipo: 'bancada', x: 'longe', y: 900 });
  assert.strictEqual(s.st, 400);
  s = await rodar(() => false, 'GET', '/x/enderecos-planta');
  assert.deepStrictEqual([s.st, s.obj.marcos], [200, { ok: true, bancada: { x: 300, y: 900 }, doca: null }], 'a planta da tela leva as marcas (pra quem vê o mapa)');
  fs.writeFileSync(ARQ, '{');
  P.recarregar();
  s = await rodar(() => false, 'GET', '/x/enderecos-planta');
  assert.deepStrictEqual([s.st, s.obj.marcos.ok, typeof s.obj.marcos.erro], [200, false, 'string'], 'ilegível: a tela fica sabendo que não sabe');
  limpar();

  /* ═══ D ═══ a tela */
  /* o desenho tem 1587 × 1123 px; na tela, esticado pros lados 1,2× e com o zoom de 0,5, a partir de (100, 50) */
  const caixa = { left: 100, top: 50, width: 1587 * 1.2 * 0.5, height: 1123 * 0.5 };
  assert.deepStrictEqual(M.pontoDoToque(100 + 600 * 1.2 * 0.5, 50 + 900 * 0.5, caixa, 1587, 1123), { x: 600, y: 900 }, 'com o esticar e o zoom');
  assert.deepStrictEqual(M.pontoDoToque(100, 50, caixa, 1587, 1123), { x: 0, y: 0 }, 'o canto');
  assert.deepStrictEqual(M.pontoDoToque(100 + caixa.width, 50 + caixa.height, caixa, 1587, 1123), { x: 1587, y: 1123 }, 'o outro canto');
  for (const [cx, cy] of [[99, 60], [120, 49], [100 + caixa.width + 2, 60], [120, 50 + caixa.height + 2]]) {
    assert.strictEqual(M.pontoDoToque(cx, cy, caixa, 1587, 1123), null, 'fora do desenho: ' + cx + ',' + cy);
  }
  assert.strictEqual(M.pontoDoToque(120, 60, { left: 0, top: 0, width: 0, height: 10 }, 1587, 1123), null, 'desenho escondido (sem largura)');
  assert.strictEqual(M.pontoDoToque(120, 60, caixa, 0, 1123), null, 'sem o tamanho do desenho');
  assert.strictEqual(M.pontoDoToque(NaN, 60, caixa, 1587, 1123), null);
  /* as etiquetas no desenho: um DOM de mentira com o que a peça usa */
  const elemento = (doc) => {
    const el = { attrs: {}, filhos: [], style: {}, ownerDocument: doc, parentNode: null, className: '', textContent: '' };
    el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
    el.getAttribute = (k) => (k in el.attrs ? el.attrs[k] : null);
    el.appendChild = (f) => { f.parentNode = el; el.filhos.push(f); return f; };
    el.removeChild = (f) => { el.filhos.splice(el.filhos.indexOf(f), 1); f.parentNode = null; return f; };
    el.querySelector = (sel) => {
      const m = /^\[data-marco="(\w+)"\]$/.exec(sel);
      return m ? el.filhos.find((f) => f.getAttribute('data-marco') === m[1]) || null : null;
    };
    return el;
  };
  const doc = { createElement: () => elemento(doc) };
  const des = elemento(doc), tela = { querySelector: (sel) => (sel === '.pl-desenho' ? des : null) };
  assert.strictEqual(M.marcarMarcos(tela, { bancada: { x: 600, y: 900 }, doca: null }), 1);
  assert.strictEqual(des.filhos.length, 1);
  const b = des.filhos[0];
  assert.deepStrictEqual([b.getAttribute('data-marco'), b.className, b.textContent, b.getAttribute('aria-label'), b.style.left, b.style.top],
    ['bancada', 'pl-marco', '🧰 bancada', 'bancada de embalagem', 'calc(var(--ex, 1) * 600px)', 'calc(var(--ey, 1) * 900px)'], 'a bancada no ponto, esticando com o desenho');
  assert.strictEqual(M.marcarMarcos(tela, { bancada: { x: 610, y: 905 }, doca: { x: 1100, y: 200 } }), 2);
  assert.deepStrictEqual(des.filhos.map((f) => [f.getAttribute('data-marco'), f.style.left, f.textContent]),
    [['bancada', 'calc(var(--ex, 1) * 610px)', '🧰 bancada'], ['doca', 'calc(var(--ex, 1) * 1100px)', '🚚 doca']], 'mudou de lugar (sem duplicar) e a doca entrou');
  assert.strictEqual(M.marcarMarcos(tela, { bancada: null, doca: { x: 1100, y: 200 } }), 1);
  assert.deepStrictEqual(des.filhos.map((f) => f.getAttribute('data-marco')), ['doca'], 'a tirada sai do desenho');
  assert.strictEqual(M.marcarMarcos(tela, null), 0);
  assert.strictEqual(des.filhos.length, 0, 'sem marcas (ou sem saber): nenhuma etiqueta');
  assert.deepStrictEqual([M.marcarMarcos(null, {}), M.marcarMarcos({ querySelector: () => null }, { bancada: { x: 1, y: 1 } })], [0, 0], 'sem desenho: nada');
  /* a tela: marcando, o toque do desenho vira o ponto e para ali (não escolhe o prédio); o cartão do admin */
  const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'enderecos.html'), 'utf8');
  assert.ok(/function tocarNoMapa\(ev\)\{\n  if \(marcando\) \{ tocarMarco\(ev\); return; \}/.test(html), 'marcando, o toque não escolhe o prédio');
  assert.ok(/\$\('planta'\)\.addEventListener\('click', tocarNoMapa\);/.test(html), 'o toque do desenho passa pelo tocarNoMapa');
  assert.ok(/M\.marcarMarcos\(\$\('planta'\), marcosPlanta && marcosPlanta\.ok \? marcosPlanta : null\)/.test(html), 'o mapa desenha as marcas que sabe');
  const E = require('../lib/checkout/painel/enderecos');
  const marca = { LOGO: 'l', PREFIXO: '/girassol', NOME: 'Girassol' };
  const doAdmin = E.renderizar(marca, { admin: true }), doEstoquista = E.renderizar(marca, { admin: false });
  for (const id of ['eMarcos', 'btMarcoBancada', 'btMarcoDoca', 'btMarcoBancadaTirar', 'btMarcoDocaTirar']) {
    assert.ok(doAdmin.indexOf('id="' + id + '"') >= 0, 'o cartão do admin tem ' + id);
    assert.ok(doEstoquista.indexOf('id="' + id + '"') < 0, 'o estoquista não tem ' + id);
  }
  /* o CSS: a etiqueta não pega o toque (o prédio embaixo continua tocável) */
  assert.ok(/\.pl-desenho \.pl-marco\{[^}]*pointer-events:none/.test(html), 'a etiqueta não pega o toque');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-galpao-bancada-doca: o admin marca a 🧰 bancada e a 🚚 doca no desenho da planta (o toque vira o ponto, com o zoom e o esticar), muda e tira — inválido é recusado, ilegível é "não sei", a planta não muda, só o admin marca e o mapa mostra');
})().catch((e) => { console.error(e); process.exit(1); });
