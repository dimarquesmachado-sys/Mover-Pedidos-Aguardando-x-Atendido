'use strict';
/* 08/12 — A CAIXA DO 🛒 CARRINHO NO CHECKOUT (passo 7d do WMS — docs/NORTE-WMS.md). Separado com o carrinho, o pedido está numa caixa:
   o checkout mostra qual, ao abrir o pedido. Prova, com as peças de produção:
     A  a peça (lib/galpao-separacao › caixasDoPedido): as caixas do pedido nas listas não canceladas, a mais nova primeiro, com as
        peças já postas e se a lista ainda separa; a lista sem carrinho e a cancelada não contam; sem arquivo = nenhuma; o arquivo que
        não lê diz que não leu
     B  a rota (/separar-caixas-do-pedido)
     C  o painel (lib/checkout/painel/painel-carrinho-caixa.js, executado): sem o WMS não pergunta; pergunta pelo pedido aberto e mostra
        no alto dele; o pedido trocado enquanto ela respondia não recebe a caixa do outro; sem caixa ou sem resposta, nada muda; o selo
     E  (11/12, item 4 parte B) O BIPE DA CAIXA: a peça (pedidosDaCaixa: o pedido posto na caixa e não liberado), a rota
        (/separar-pedido-da-caixa), o painel (o produto antes da caixa, recusado; a caixa errada, recusada, dizendo a dele; a certa ✅;
        a liberada e a sem peça não pedem o bipe; a caixa bipada na busca abre o pedido dela, da fila deste checkout) e a ligação
     D  a ligação no painel: o trecho entra no painel das empresas com o prefixo de cada uma; o selecionar pergunta depois de abrir o
        pedido; o alto do pedido redesenha o selo; o modelo abaixo do teto de ~3.000 linhas */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-checkout-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 8, 16, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });

(async () => {
  /* ═══ A — a peça ═══ */
  const dir = path.join(tmp, 'gira'), arqS = path.join(dir, 'galpao-separacao.json');
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101'), { ok: true, caixas: [] }, 'sem arquivo: nenhuma caixa');
  const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  /* o 101 (P1×3) numa lista com o carrinho 1 (caixa 02): 2 pegas e postas, a lista encerrada; o resto numa lista com o carrinho 2 */
  const L1 = ok(s.criarLista({ pedidos: [ped('100', [{ sku: 'P1', qtd: 1 }]), ped('101', [{ sku: 'P1', qtd: 3 }])], carrinho: { numero: 1, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 3, envio: 'bip-chk-0001', quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-01', envio: 'col-chk-0001', quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-02', envio: 'col-chk-0002', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101').caixas, [{ caixa: 'CAR-1-02', carrinho: 1, lista: L1.id, criada_em: L1.criada_em, aberta: true, postos: 2 }], 'a caixa, o carrinho e as postas; a lista ainda separa');
  ok(s.encerrar({ id: L1.id, quem: 'ana', agora: agora() }));
  const L2 = ok(s.criarLista({ pedidos: [], pendentes: ['101'], carrinho: { numero: 2, caixas: 1 }, quem: 'beto', agora: agora() })).lista;
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, ' 101 ').caixas.map((c) => [c.caixa, c.carrinho, c.aberta, c.postos]), [['CAR-2-01', 2, true, 0], ['CAR-1-02', 1, false, 2]], 'as duas caixas: a mais nova primeiro');
  /* a cancelada não conta; a lista sem carrinho também não */
  ok(s.cancelar({ id: L2.id, quem: 'beto', agora: agora() }));
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101').caixas.map((c) => c.caixa), ['CAR-1-02']);
  ok(s.criarLista({ pedidos: [ped('102', [{ sku: 'P1', qtd: 1 }])], quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([GS.caixasDoPedido(arqS, '102'), GS.caixasDoPedido(arqS, ''), GS.caixasDoPedido(arqS, null)], [{ ok: true, caixas: [] }, { ok: true, caixas: [] }, { ok: true, caixas: [] }]);
  /* o arquivo que não lê: diz (nunca "nenhuma caixa") */
  { const salvo = fs.readFileSync(arqS, 'utf8');
    for (const torto of ['{x', '[]', '{"listas":[]}']) { fs.writeFileSync(arqS, torto); assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101'), { ok: false, erro: 'não consegui ler as listas de separação' }, torto); }
    fs.writeFileSync(arqS, salvo); }

  /* ═══ B — a rota ═══ */
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }), erroDaPlanta: () => null, ehDefeito: () => false, agora });
  const pedir = async (rota, cookie) => { const res = {}; const tratou = await h({ headers: { cookie } }, res, new URL('http://x/g' + rota), 'GET'); return Object.assign(res, { tratou }); };
  let r = await pedir('/separar-caixas-do-pedido?id=101', 'ana');
  assert.deepStrictEqual([r.st, r.corpo.caixas.map((c) => c.caixa)], [200, ['CAR-1-02']]);
  r = await pedir('/separar-caixas-do-pedido?id=101', null);
  assert.deepStrictEqual([r.st, r.corpo.erro], [401, 'precisa estar logado']);
  { const salvo = fs.readFileSync(arqS, 'utf8'); fs.writeFileSync(arqS, '{x');
    r = await pedir('/separar-caixas-do-pedido?id=101', 'ana');
    assert.deepStrictEqual([r.st, r.corpo], [500, { ok: false, erro: 'não consegui ler as listas de separação' }]);
    fs.writeFileSync(arqS, salvo); }

  /* ═══ C — o painel ═══ */
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
  const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-carrinho-caixa.js'), 'utf8').split('{{PREFIXO}}').join(marca.PREFIXO);
  const cx1 = { caixa: 'CAR-1-02', carrinho: 1, lista: 'L1', criada_em: '2026-12-08T16:00:00.000Z', aberta: false, postos: 2 };
  function rodar(o) {
    const pedidos = [], el = { innerHTML: '' }, sons = [], avisos = [], abertos = [];
    const ctx = { WMS_LIGADO: o.wms !== false, $: (id) => (id === 'cxCarrinho' ? el : null), beep: (b) => sons.push(b), toast: (m) => avisos.push(m), listaCache: o.fila || [],
      onBusca: () => {}, selecionar: async (id) => { abertos.push(id); ctx.pedidoAtual = { bling_id: id }; },
      esc: (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      api: async (u) => { pedidos.push(u); if (o.espera) await o.espera; if (o.semRede) throw new Error('caiu'); return typeof o.resp === 'function' ? o.resp(u) : o.resp; } };
    vm.createContext(ctx); vm.runInContext(codigo, ctx);
    return { ctx, el, pedidos, sons, avisos, abertos, abrir: (id) => { const p = { bling_id: id }; ctx.pedidoAtual = p; return { p, feito: ctx.caixaDoCarrinho(p) }; } };
  }
  const SELO = (c, n, extra, fim) => '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho ' +
    n + (extra ? ' — a lista ainda está separando' : '') + '">🛒 caixa ' + c + ' · carrinho ' + n + (extra ? ' ⏳' : '') + (fim || '') + '</span>';
  { const R = rodar({ resp: { ok: true, caixas: [cx1, Object.assign({}, cx1, { caixa: 'CAR-2-01', carrinho: 2, aberta: true, postos: 0 })] } });
    const a = R.abrir('101'); await a.feito;
    assert.deepStrictEqual(R.pedidos, [marca.PREFIXO + '/separar-caixas-do-pedido?id=101'], 'pergunta pelo pedido aberto, com o prefixo da empresa');
    assert.strictEqual(R.el.innerHTML, SELO('02', 1, false, ' · bipe a caixa') + SELO('01', 2, true), 'no alto do pedido: a caixa e o carrinho (a que ainda separa, dita; a com peça pede o bipe)');
    assert.strictEqual(vm.runInContext('htmlCaixaDoCarrinho(pedidoAtual)', R.ctx), R.el.innerHTML, 'o redesenho do pedido mostra de novo (o selo fica no pedido)'); }
  /* (Codex, revisão de 11/12 — item 4) a caixa 🔓 liberada antes do checkout: o pedido continua achado por ela, e o selo diz que as peças
     já saíram dela (outro pedido pode estar nela agora) */
  { const R = rodar({ resp: { ok: true, caixas: [Object.assign({}, cx1, { liberada: { em: '2026-12-11T15:40:00.000Z', quem: 'Ana <b>' } })] } });
    await R.abrir('101').feito;
    assert.strictEqual(R.el.innerHTML, '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho 1 — liberada por Ana &lt;b&gt;: as peças foram pra embalagem">🛒 caixa 02 · carrinho 1 · 🔓 já tirada da caixa</span>'); }
  /* sem o WMS: nem pergunta */
  { const R = rodar({ wms: false, resp: { ok: true, caixas: [cx1] } }); await R.abrir('101').feito;
    assert.deepStrictEqual([R.pedidos, R.el.innerHTML], [[], '']); }
  /* outro pedido aberto enquanto ela respondia: o aberto agora não recebe a caixa do outro */
  { let solta; const R = rodar({ resp: { ok: true, caixas: [cx1] }, espera: new Promise((r2) => { solta = r2; }) });
    const a = R.abrir('101'); R.ctx.pedidoAtual = { bling_id: '999' }; solta(); await a.feito;
    assert.deepStrictEqual([R.el.innerHTML, a.p._caixas.length, vm.runInContext('htmlCaixaDoCarrinho(pedidoAtual)', R.ctx)], ['', 1, ''], 'o selo fica com o pedido dele'); }
  /* sem caixa, a resposta de erro, sem resposta: nada muda */
  for (const o of [{ resp: { ok: true, caixas: [] } }, { resp: { ok: false, erro: 'x', caixas: [cx1] } }, { resp: null }, { semRede: true }]) {   /* (a de erro, mesmo com caixas: não vale) */
    const R = rodar(o); const a = R.abrir('101'); await a.feito;
    assert.deepStrictEqual([R.el.innerHTML, '_caixas' in a.p], ['', false], JSON.stringify(o));
  }
  /* o que vem do servidor entra escapado */
  { const R = rodar({ resp: { ok: true, caixas: [Object.assign({}, cx1, { carrinho: '<b>' })] } }); await R.abrir('101').feito;
    assert.ok(R.el.innerHTML.includes('carrinho &lt;b&gt;') && !R.el.innerHTML.includes('<b>'), R.el.innerHTML); }

  /* ═══ D — a ligação no painel ═══ */
  { const PG = require('../lib/checkout/painel/painel-galpao');
    const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
    for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
      const mk = require(path.join(raiz, pasta, 'painel-marca.js'));
      const cod = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-carrinho-caixa.js'), 'utf8').split('{{PREFIXO}}').join(mk.PREFIXO);
      assert.ok(PG.renderizar(mk).includes(cod), pasta + ': o trecho entra no painel, com o prefixo da empresa');
    }
    assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
    /* o selecionar: abre o pedido (pedidoAtual) e só então pergunta a caixa dele */
    const i = modelo.indexOf('async function selecionar(id){'), f = modelo.indexOf('\n}\n', i), corpo = modelo.slice(i, f);
    assert.ok(i > 0 && f > i, 'o selecionar');
    const abriu = corpo.indexOf('    pedidoAtual = ped;'), pergunta = corpo.indexOf('caixaDoCarrinho(ped);');
    assert.ok(abriu > 0 && pergunta > abriu && corpo.split('caixaDoCarrinho(').length === 2, 'pergunta a caixa do pedido aberto, uma vez');
    /* o alto do pedido: o lugar do selo, redesenhado com ele */
    const j = modelo.indexOf('function renderDetail(){'), g = modelo.indexOf('\n}\n', j);
    assert.ok(j > 0 && modelo.slice(j, g).includes("'<div class=\"cli\">'+esc(p.cliente||'')+'<span id=\"cxCarrinho\">'+htmlCaixaDoCarrinho(p)+'</span></div>'+"), 'o selo no alto do pedido (na linha do cliente: a do número já enche o celular)'); }

  /* ═══ E — (11/12, item 4 parte B) O BIPE DA CAIXA ═══ */
  /* a peça: o pedido posto na caixa e não liberado (a etiqueta lida sem o zero); a caixa sem nada, nenhum; o que não é caixa: 400 */
  { const r1 = GS.pedidosDaCaixa(arqS, ' car-1-2 ');
    assert.deepStrictEqual([r1.ok, r1.caixa, r1.pedidos.map((x) => [x.id, x.numero, x.postos, x.aberta])], [true, 'CAR-1-02', [['101', 'N101', 2, false]]], 'o 101 na 02');
    assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-1-01').pedidos.map((x) => x.id), ['100'], 'o 100 na 01');
    assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-2-01').pedidos, [], 'a lista cancelada (o 101 na 01 do carrinho 2) não põe ninguém na caixa');
    /* a lista fechada sem peça posta pra ele (encerrada sem pegar): a caixa não tem nada dele; a lista ainda separando, tem */
    const L3 = ok(s.criarLista({ pedidos: [ped('103', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 3, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-3-01').pedidos.map((x) => [x.id, x.aberta, x.postos]), [['103', true, 0]], 'separando: o 103');
    ok(s.encerrar({ id: L3.id, quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([GS.pedidosDaCaixa(arqS, 'CAR-3-01').pedidos, GS.pedidosDaCaixa(path.join(tmp, 'nada.json'), 'CAR-1-01').pedidos], [[], []], 'encerrada sem nada posto; sem arquivo');
    assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'P1'), { ok: false, st: 400, erro: 'não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-03)' });
    /* a 🔓 liberada: a caixa não tem mais o pedido */
    const salvo = fs.readFileSync(arqS, 'utf8'), d = JSON.parse(salvo);
    d.listas[L1.id].liberadas = { 'CAR-1-02': { em: '2026-12-11T15:00:00.000Z', quem: 'bia' } }; fs.writeFileSync(arqS, JSON.stringify(d));
    assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-1-02').pedidos, [], 'liberada: nenhum');
    fs.writeFileSync(arqS, '{x'); assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-1-02'), { ok: false, st: 500, erro: 'não consegui ler as listas de separação' });
    fs.writeFileSync(arqS, salvo); }
  /* a rota */
  r = await pedir('/separar-pedido-da-caixa?caixa=CAR-1-02', 'ana');
  assert.deepStrictEqual([r.st, r.corpo.pedidos.map((x) => x.id)], [200, ['101']]);
  r = await pedir('/separar-pedido-da-caixa?caixa=P1', 'ana');
  assert.deepStrictEqual([r.st, r.corpo], [400, { ok: false, erro: 'não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-03)' }]);
  /* o painel: o pedido com peça na 02 do carrinho 1 */
  { const R = rodar({ resp: { ok: true, caixas: [cx1, Object.assign({}, cx1, { caixa: 'CAR-2-01', carrinho: 2, postos: 0 }), Object.assign({}, cx1, { caixa: 'CAR-3-04', carrinho: 3, liberada: { em: 'x', quem: 'bia' } })] } });
    await R.abrir('101').feito;
    const bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx);
    assert.deepStrictEqual([bipe('7891234567890'), R.sons.slice(-1)[0], R.avisos.slice(-1)[0]], [true, false, '🛒 bipe antes a caixa 02 do carrinho 1 (a caixa do carrinho com as peças deste pedido)'], 'o produto antes da caixa: recusado');
    assert.deepStrictEqual([bipe('CAR-1-05'), R.sons.slice(-1)[0], R.avisos.slice(-1)[0]], [true, false, '⚠️ a caixa 05 do carrinho 1 NÃO é deste pedido — a dele é a caixa 02 do carrinho 1'], 'a caixa errada: recusada, diz a dele');
    assert.deepStrictEqual([bipe('CAR-3-04'), R.sons.slice(-1)[0]], [true, false], 'a liberada (as peças já saíram dela) não é a dele agora');
    assert.ok(!R.el.innerHTML.includes('✅'), 'nada conferido ainda');
    assert.deepStrictEqual([bipe('car-1-2'), R.sons.slice(-1)[0], R.avisos.slice(-1)[0]], [true, true, '✅ caixa 02 do carrinho 1 conferida — bipe os produtos'], 'a certa (lida sem o zero)');
    assert.ok(R.el.innerHTML.includes('🛒 caixa 02 · carrinho 1 ✅</span>') && !R.el.innerHTML.includes('bipe a caixa'), 'o selo marca a conferida: ' + R.el.innerHTML);
    assert.strictEqual(bipe('7891234567890'), false, 'conferida: o produto segue pro bipe de sempre'); }
  /* (Codex, revisão de 11/12) a pergunta das caixas ainda não voltou: o bipe espera (nem o produto passa); voltou ou falhou, segue */
  { const R = rodar({ resp: { ok: true, caixas: [cx1] } });
    const a = R.abrir('101'), bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx);
    assert.deepStrictEqual([bipe('7891234567890'), R.sons.slice(-1)[0], R.avisos.slice(-1)[0]], [true, false, '⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante'], 'pergunta pendente: o produto espera');
    await a.feito;
    assert.deepStrictEqual([bipe('7891234567890'), R.avisos.slice(-1)[0].startsWith('🛒 bipe antes')], [true, true], 'voltou: pede a caixa');
    const F = rodar({ semRede: true }), b = F.abrir('101');
    await b.feito;
    assert.strictEqual(vm.runInContext('caixaNoBipe("7891234567890")', F.ctx), false, 'a pergunta falhou: o checkout segue como sempre'); }
  /* (#1251) a pergunta que NÃO volta: no prazo ela desiste (o pedido não fica preso no "conferindo") — sem resposta, segue como sempre */
  { let disparar = null, prazo = 0, abortou = false;
    const R = rodar({ resp: { ok: true, caixas: [cx1] }, espera: new Promise(() => {}) });
    R.ctx.setTimeout = (f, ms) => { disparar = f; prazo = ms; return 1; }; R.ctx.clearTimeout = () => {};
    R.ctx.AbortController = function () { const sinal = { aborted: false }; this.signal = sinal; this.abort = () => { sinal.aborted = true; abortou = true; if (sinal.onabort) sinal.onabort(); }; };
    R.ctx.api = (u, op) => new Promise((ok, falha) => { R.pedidos.push(u); if (op && op.signal) op.signal.onabort = () => falha(new Error('abortou')); });
    const a = R.abrir('101');
    assert.deepStrictEqual([prazo, vm.runInContext('caixaNoBipe("7891234567890")', R.ctx)], [8000, true], 'esperando: o produto espera (8 s no máximo)');
    disparar(); for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));   /* (sem esperar o a.feito: a pergunta que não desiste nunca voltaria) */
    assert.deepStrictEqual([abortou, vm.runInContext('caixaNoBipe("7891234567890")', R.ctx), R.el.innerHTML], [true, false, ''], 'o prazo passou: desistiu, e o checkout segue como sempre'); }
  /* duas caixas com peça: as duas pedem o bipe */
  { const R = rodar({ resp: { ok: true, caixas: [cx1, Object.assign({}, cx1, { caixa: 'CAR-2-01', carrinho: 2, postos: 1 })] } });
    await R.abrir('101').feito;
    vm.runInContext('caixaNoBipe("CAR-2-01")', R.ctx);
    assert.deepStrictEqual([R.avisos.slice(-1)[0], vm.runInContext('caixaNoBipe("P1")', R.ctx), R.avisos.slice(-1)[0]],
      ['✅ caixa 01 do carrinho 2 conferida — falta bipar a caixa 02 do carrinho 1', true, '🛒 bipe antes a caixa 02 do carrinho 1 (a caixa do carrinho com as peças deste pedido)']); }
  /* (Codex #1258) a caixa da lista que AINDA SEPARA mudou com o pedido aberto aqui (o "não coube"): o bipe que não bate pergunta de
     novo antes de recusar (uma vez a cada 5 s); ficou fora da caixa: o produto segue; a lista fechada não pergunta */
  { let vez = 0; const ab1 = Object.assign({}, cx1, { caixa: 'CAR-1-01', aberta: true, postos: 1 });
    const R = rodar({ resp: () => (++vez === 1 ? { ok: true, caixas: [ab1] } : { ok: true, caixas: [Object.assign({}, ab1, { caixa: 'CAR-1-02' })] }) });
    await R.abrir('101').feito;
    const bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx);
    assert.deepStrictEqual([bipe('CAR-1-02'), R.avisos.slice(-1)[0], R.pedidos.length], [true, '⚠️ a caixa 02 do carrinho 1 NÃO é deste pedido — a dele é a caixa 01 do carrinho 1', 1], 'acabou de perguntar: recusa como antes');
    vm.runInContext('pedidoAtual._caixasEm -= 6000', R.ctx);
    assert.deepStrictEqual([bipe('CAR-1-02'), R.avisos.slice(-1)[0], R.pedidos.length], [true, '⏳ conferindo de novo a caixa do carrinho deste pedido (a lista ainda separa) — bipe de novo em um instante', 2],
      'passou o tempo: pergunta de novo antes de recusar');
    for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));
    assert.deepStrictEqual([bipe('CAR-1-02'), R.avisos.slice(-1)[0]], [true, '✅ caixa 02 do carrinho 1 conferida — bipe os produtos'], 'a caixa nova vale');
    assert.ok(R.el.innerHTML.includes('🛒 caixa 02 · carrinho 1 ⏳ ✅'), 'o selo com a nova: ' + R.el.innerHTML); }
  { let vez = 0; const ab1 = Object.assign({}, cx1, { caixa: 'CAR-1-01', aberta: true, postos: 1 });
    const R = rodar({ resp: () => (++vez === 1 ? { ok: true, caixas: [ab1] } : { ok: true, caixas: [{ caixa: null, fora_da_caixa: true, carrinho: 1, lista: 'L1', criada_em: ab1.criada_em, aberta: true, postos: 1 }] }) });
    await R.abrir('101').feito;
    vm.runInContext('pedidoAtual._caixasEm -= 6000', R.ctx);
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("P1")', R.ctx), R.pedidos.length], [true, 2], 'o produto antes da caixa: pergunta de novo');
    for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));
    assert.strictEqual(vm.runInContext('caixaNoBipe("P1")', R.ctx), false, 'ficou fora da caixa: o produto segue');
    assert.ok(R.el.innerHTML.includes('✋ fora da caixa · carrinho 1 ⏳'), R.el.innerHTML); }
  { const R = rodar({ resp: { ok: true, caixas: [cx1] } }); await R.abrir('101').feito;
    vm.runInContext('pedidoAtual._caixasEm -= 6000', R.ctx);
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("CAR-1-05")', R.ctx), R.pedidos.length], [true, 1], 'a lista fechada não muda: recusa sem perguntar'); }
  { let vez = 0; const ab1 = Object.assign({}, cx1, { caixa: 'CAR-1-01', aberta: true, postos: 1 });
    const R = rodar({ resp: () => (++vez === 1 ? { ok: true, caixas: [ab1] } : { ok: true, caixas: [] }) });
    await R.abrir('101').feito;
    vm.runInContext('pedidoAtual._caixasEm -= 6000', R.ctx);
    vm.runInContext('caixaNoBipe("P1")', R.ctx);
    for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("P1")', R.ctx), R.el.innerHTML], [false, ''], 'a lista que separa não tem mais o pedido (cancelada): sem caixa, o produto segue'); }
  /* sem caixa (sem WMS, sem carrinho, sem resposta): o produto segue; a caixa bipada não é dele */
  { const R = rodar({ resp: { ok: true, caixas: [] } }); await R.abrir('101').feito;
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("P1")', R.ctx), vm.runInContext('caixaNoBipe("CAR-1-02")', R.ctx), R.avisos.slice(-1)[0]], [false, true, '⚠️ a caixa 02 do carrinho 1 NÃO é deste pedido']); }
  /* a caixa bipada na BUSCA da lista: abre o pedido dela (o da fila deste checkout), já conferida */
  { const resp = (u) => (u.includes('/separar-pedido-da-caixa?caixa=CAR-1-02') ? { ok: true, caixa: 'CAR-1-02', pedidos: [{ id: '101', numero: 'N101' }, { id: '777', numero: 'N777' }] } : null);
    const R = rodar({ resp, fila: [{ id: '101' }, { id: '200' }] });
    const el = { value: 'car-1-2' };
    assert.strictEqual(await vm.runInContext('caixaNoBusca', R.ctx)(el), true);
    assert.deepStrictEqual([el.value, R.abertos, R.pedidos, JSON.stringify(vm.runInContext('pedidoAtual._caixasOk', R.ctx))], ['', ['101'], [marca.PREFIXO + '/separar-pedido-da-caixa?caixa=CAR-1-02'], '{"CAR-1-02":1}'],
      'abre o 101 (o 777 não está na fila deste checkout), e a caixa vale como conferida');
    assert.strictEqual(await vm.runInContext('caixaNoBusca', R.ctx)({ value: 'P1' }), false, 'o que não é caixa: a busca de sempre');
    const R2 = rodar({ resp, fila: [{ id: '101' }, { id: '777' }] });
    assert.strictEqual(await vm.runInContext('caixaNoBusca', R2.ctx)({ value: 'CAR-1-02' }), true);
    assert.deepStrictEqual([R2.abertos, R2.avisos.slice(-1)[0]], [[], '⚠️ a caixa 02 do carrinho 1 tem 2 pedidos (N101, N777) — abra pelo número'], 'dois na fila: diz, não abre');
    const R3 = rodar({ resp, fila: [{ id: '200' }] });
    await vm.runInContext('caixaNoBusca', R3.ctx)({ value: 'CAR-1-02' });
    assert.deepStrictEqual([R3.abertos, R3.avisos.slice(-1)[0]], [[], '⚠️ a caixa 02 do carrinho 1 não tem pedido na fila deste checkout']);
    const R4 = rodar({ semRede: true, fila: [{ id: '101' }] });
    await vm.runInContext('caixaNoBusca', R4.ctx)({ value: 'CAR-1-02' });
    assert.deepStrictEqual([R4.abertos, R4.avisos.slice(-1)[0]], [[], '⚠️ não deu pra achar o pedido da caixa 02 do carrinho 1: caiu']);
    const R5 = rodar({ wms: false, resp, fila: [{ id: '101' }] });
    assert.deepStrictEqual([await vm.runInContext('caixaNoBusca', R5.ctx)({ value: 'CAR-1-02' }), R5.pedidos], [false, []], 'sem o WMS: nada'); }
  /* a ligação: o onScan pergunta à caixa antes do produto; a busca da lista manda a caixa bipada pra ela */
  { const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
    const i = modelo.indexOf('function onScan(code, doBling){'), f = modelo.indexOf('\n}\n', i), corpo = modelo.slice(i, f);
    const gate = corpo.indexOf('if(!code || !pedidoAtual || caixaNoBipe(code)) return;'), produto = corpo.indexOf('let u = pedidoAtual.unidades.find(');
    assert.ok(i > 0 && f > i && gate > 0 && produto > gate, 'o onScan: a caixa antes do produto');
    assert.ok(modelo.includes('id="busca" placeholder="🔎 buscar: nº pedido, NF, cliente…" oninput="onBusca(this.value)" onkeydown="if(event.key===\'Enter\'&&caixaCod(this.value)&&WMS_LIGADO){event.preventDefault();caixaNoBusca(this);}"'), 'a busca da lista: a caixa bipada abre o pedido'); }

  _fim = true;
  console.log('ok — a caixa do 🛒 carrinho no checkout: as caixas do pedido (a mais nova primeiro, as postas, a que ainda separa; a cancelada e a sem carrinho não), a rota, o painel (pergunta pelo pedido aberto e mostra no alto; sem WMS, sem caixa ou sem resposta, nada muda) e a ligação nas três empresas; (item 4 parte B) o bipe da caixa antes dos produtos (a errada recusada, a certa ✅) e a caixa bipada na busca abrindo o pedido dela');
})().catch((er) => { console.error(er); process.exit(1); });
