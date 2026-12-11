'use strict';
/* 08/12 — A CAIXA DO 🛒 CARRINHO NO CHECKOUT (passo 7d do WMS — docs/NORTE-WMS.md). Separado com o carrinho, o pedido está numa caixa:
   o checkout mostra qual, ao abrir o pedido. Prova, com as peças de produção:
     A  a peça (lib/galpao-separacao › caixasDoPedido): as caixas do pedido nas listas não canceladas, a mais nova primeiro, com as
        peças já postas e se a lista ainda separa; a lista sem carrinho e a cancelada não contam; sem arquivo = nenhuma; o arquivo que
        não lê diz que não leu
     B  a rota (/separar-caixas-do-pedido)
     C  o painel (lib/checkout/painel/painel-carrinho-caixa.js, executado): sem o WMS não pergunta; pergunta pelo pedido aberto e mostra
        no alto dele; o pedido trocado enquanto ela respondia não recebe a caixa do outro; sem caixa ou sem resposta, nada muda; o selo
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
    const pedidos = [], el = { innerHTML: '' };
    const ctx = { WMS_LIGADO: o.wms !== false, $: (id) => (id === 'cxCarrinho' ? el : null),
      esc: (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      api: async (u) => { pedidos.push(u); if (o.espera) await o.espera; if (o.semRede) throw new Error('caiu'); return o.resp; } };
    vm.createContext(ctx); vm.runInContext(codigo, ctx);
    return { ctx, el, pedidos, abrir: (id) => { const p = { bling_id: id }; ctx.pedidoAtual = p; return { p, feito: ctx.caixaDoCarrinho(p) }; } };
  }
  const SELO = (c, n, extra) => '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho ' +
    n + (extra ? ' — a lista ainda está separando' : '') + '">🛒 caixa ' + c + ' · carrinho ' + n + (extra ? ' ⏳' : '') + '</span>';
  { const R = rodar({ resp: { ok: true, caixas: [cx1, Object.assign({}, cx1, { caixa: 'CAR-2-01', carrinho: 2, aberta: true, postos: 0 })] } });
    const a = R.abrir('101'); await a.feito;
    assert.deepStrictEqual(R.pedidos, [marca.PREFIXO + '/separar-caixas-do-pedido?id=101'], 'pergunta pelo pedido aberto, com o prefixo da empresa');
    assert.strictEqual(R.el.innerHTML, SELO('02', 1) + SELO('01', 2, true), 'no alto do pedido: a caixa e o carrinho (a que ainda separa, dita)');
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

  _fim = true;
  console.log('ok — a caixa do 🛒 carrinho no checkout: as caixas do pedido (a mais nova primeiro, as postas, a que ainda separa; a cancelada e a sem carrinho não), a rota, o painel (pergunta pelo pedido aberto e mostra no alto; sem WMS, sem caixa ou sem resposta, nada muda) e a ligação nas três empresas');
})().catch((er) => { console.error(er); process.exit(1); });
