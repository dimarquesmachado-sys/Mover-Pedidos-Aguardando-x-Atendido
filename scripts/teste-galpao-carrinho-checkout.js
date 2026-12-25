'use strict';
/* 08/12 — A CAIXA DO 🛒 CARRINHO NO CHECKOUT (passo 7d do WMS — docs/NORTE-WMS.md). Separado com o carrinho, o pedido está numa caixa:
   o checkout mostra qual, ao abrir o pedido. Prova, com as peças de produção:
     A  a peça (lib/galpao-separacao › caixasDoPedido): as caixas do pedido nas listas não canceladas, a mais nova primeiro, com as
        peças já postas e se a lista ainda separa; a lista sem carrinho e a cancelada não contam; sem arquivo = nenhuma; o arquivo que
        não lê diz que não leu
     B  a rota (/separar-caixas-do-pedido)
     C  o painel (lib/checkout/painel/painel-carrinho-caixa.js, executado): sem o WMS não pergunta; pergunta pelo pedido aberto e mostra
        no alto dele; o pedido trocado enquanto ela respondia não recebe a caixa do outro; sem caixa, nada muda; a consulta que falha
        avisa (13/12 — o bloco F); o selo
     E  (11/12, item 4 parte B) O BIPE DA CAIXA: a peça (pedidosDaCaixa: o pedido posto na caixa e não liberado), a rota
        (/separar-pedido-da-caixa), o painel (o produto antes da caixa, recusado; a caixa errada, recusada, dizendo a dele; a certa ✅;
        a liberada e a sem peça não pedem o bipe; a caixa bipada na busca abre o pedido dela, da fila deste checkout) e a ligação
     D  a ligação no painel: o trecho entra no painel das empresas com o prefixo de cada uma; o selecionar pergunta depois de abrir o
        pedido; o alto do pedido redesenha o selo; o modelo abaixo do teto de ~3.000 linhas
     F  (13/12 — Codex, revisão de 13/12, item 2.5: "uma falha inicial na consulta da caixa também permite seguir pela conferência
        tradicional sem aviso. Avisar o operador e exigir nova conferência nos pedidos que exigem CAR") A CONSULTA QUE FALHA não é "sem
        caixa": o alto do pedido avisa; o bipe seguinte pergunta de novo antes de valer; a que voltou a responder passa a pedir a caixa
        (o pedido aberto antes da recuperação); a que continua falhando não prende o checkout (pergunta de novo a cada 30 s); quem já
        sabia as caixas continua com elas; o aviso não vai pro pedido errado */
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
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101').caixas, [{ caixa: 'CAR-1-02', carrinho: 1, lista: L1.id, criada_em: L1.criada_em, aberta: true, postos: 2, rev: L1.id + ':0' }], 'a caixa, o carrinho e as postas; a lista ainda separa');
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

  /* 14/12 (revisão do Codex de 14/12, R03) A FINALIZAÇÃO CONFERE A CAIXA DE AGORA (travaDaFinalizacao): o painel diz as caixas que
     conferiu; faltou a de agora (ou nenhuma conferida — a tela aberta antes da 1ª peça): 409 `caixa_mudou` com as de agora; as listas
     que não leem: 503 (sem a prova, não finaliza). (O 101 entrou na fila antes da trava: só a caixa decide aqui) */
  { const tvc = (caixas) => h.travaDaFinalizacao({ id: '101', visto_em: '2020-01-01T00:00:00.000Z', full_ml: false, finalizados: [], caixas });
    assert.deepStrictEqual([tvc(['CAR-1-02']), tvc(['CAR-1-02', 'CAR-1-01'])], [null, null], 'a caixa de agora conferida: finaliza');
    for (const [conf, quando] of [[['CAR-1-01'], 'a de antes'], [[], 'nenhuma'], [null, 'a tela que não diz (a de antes desta versão)']]) {
      assert.deepStrictEqual(tvc(conf), { st: 409, ok: false, trava_wms: true, caixa_mudou: true, caixas: ['CAR-1-02'],
        erro: 'confira a caixa do 🛒 carrinho de novo: bipe a caixa 02 do carrinho 1' + (conf && conf.length ? ' (a conferida não é mais a dele — a caixa mudou em outro aparelho)' : '') + ' — o pedido não foi finalizado' }, 'conferida ' + quando + ': não finaliza');
    }
    assert.deepStrictEqual(h.travaDaFinalizacao({ id: '102', visto_em: '2020-01-01T00:00:00.000Z', full_ml: false, finalizados: [], caixas: [] }), null, 'o pedido sem caixa do carrinho: finaliza como antes');
    /* a caixa 🔓 liberada (as peças já saíram dela) e a sem peça posta não pedem o bipe — o mesmo critério do painel */
    { const salvoL = fs.readFileSync(arqS, 'utf8'), dl = JSON.parse(salvoL);
      dl.listas[L1.id].liberadas = { 'CAR-1-02': { em: '2026-12-14T10:00:00.000Z', quem: 'bia' } }; fs.writeFileSync(arqS, JSON.stringify(dl));
      assert.strictEqual(tvc([]), null, 'liberada: não pede');
      delete dl.listas[L1.id].liberadas; for (const ln of dl.listas[L1.id].linhas) if (ln.postos) ln.postos['101'] = 0;
      fs.writeFileSync(arqS, JSON.stringify(dl));
      assert.strictEqual(tvc([]), null, 'sem peça posta: não pede');
      fs.writeFileSync(arqS, salvoL); }
    const salvo = fs.readFileSync(arqS, 'utf8'); fs.writeFileSync(arqS, '{x');
    try { const x = tvc(['CAR-1-02']); assert.deepStrictEqual([x.st, x.caixa_mudou, /^não deu pra conferir a caixa do 🛒 carrinho deste pedido \(não consegui ler as listas de separação\) — o pedido não foi finalizado$/.test(x.erro)], [503, true, true], JSON.stringify(x)); }
    finally { fs.writeFileSync(arqS, salvo); } }

  /* 25/12 (auditoria do Codex A011) A VERSÃO DA CAIXA: 01 → 03 → 01 é o mesmo código, mas não a mesma conferência; e a pergunta de ANTES de
     imprimir (/separar-do-pedido com `caixas`) */
  { const salvoL = fs.readFileSync(arqS, 'utf8'), dl = JSON.parse(salvoL), V0 = 'CAR-1-02|' + L1.id + ':0', V2 = 'CAR-1-02|' + L1.id + ':2';
    const tvc = (caixas) => h.travaDaFinalizacao({ id: '101', visto_em: '2020-01-01T00:00:00.000Z', full_ml: false, finalizados: [], caixas });
    assert.strictEqual(tvc([V0]), null, 'a versão de agora');
    dl.listas[L1.id].trocas = [{ e: 't1', pid: '101', de: 'CAR-1-02', para: 'CAR-1-03' }, { e: 't2', pid: '101', de: 'CAR-1-03', para: 'CAR-1-02' }, { e: 't3', pid: '100', de: 'CAR-1-01', para: 'CAR-1-04' }];
    fs.writeFileSync(arqS, JSON.stringify(dl));
    assert.deepStrictEqual([GS.caixasDoPedido(arqS, '101').caixas[0].rev, GS.pedidosDaCaixa(arqS, 'CAR-1-02').pedidos[0].rev], [L1.id + ':2', L1.id + ':2'], 'só as trocas dele contam');
    assert.deepStrictEqual([tvc([V0]).caixa_mudou, tvc(['CAR-1-02']).caixa_mudou, tvc([V2])], [true, true, null], '⚠️ foi e voltou: a conferida de antes (e a tela que não diz a versão) não vale; a de agora, sim');
    /* antes de imprimir: o pedido separado (o 101 levou 2 de 3: liberado pelo admin, pra só a caixa decidir) */
    fs.mkdirSync(path.join(dir, '101'), { recursive: true }); fs.writeFileSync(path.join(dir, '101', 'pedido.json'), JSON.stringify({ visto_em: '2020-01-01T00:00:00.000Z', itens: [] }));
    const perg = async (q) => { const x = await pedir('/separar-do-pedido?id=101' + q, 'ana'); return [x.st, x.corpo.ok, x.corpo.pode, x.corpo.caixa_mudou, x.corpo.erro]; };
    assert.deepStrictEqual(await perg('&caixas=' + encodeURIComponent(V0)), [200, true, false, true, 'confira a caixa do 🛒 carrinho de novo: bipe a caixa 02 do carrinho 1 (a conferida não é mais a dele — a caixa mudou em outro aparelho) — nada foi impresso'], '⚠️ não imprime');
    assert.deepStrictEqual([(await perg('&caixas=')).slice(0, 4), (await perg('&caixas=' + encodeURIComponent('x,' + V2))).slice(0, 4), (await perg('')).slice(0, 4)], [[200, true, false, true], [200, true, true, undefined], [200, true, true, undefined]], 'nenhuma: não; a de agora: imprime; a tela de antes (sem o campo): como era');
    fs.rmSync(path.join(dir, '101'), { recursive: true }); fs.writeFileSync(arqS, salvoL); }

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
  /* sem caixa (a resposta válida, vazia): nada muda — e nenhum aviso */
  { const R = rodar({ resp: { ok: true, caixas: [] } }); const a = R.abrir('101'); await a.feito;
    assert.deepStrictEqual([R.el.innerHTML, '_caixas' in a.p, a.p._caixasFalhas, R.avisos], ['', false, 0, []]); }
  /* (13/12 — item 2.5) a consulta que FALHOU (a resposta de erro — mesmo com caixas: não vale —, a sem resposta, a sem a lista, sem rede)
     NÃO é "sem caixa": o alto do pedido avisa, e o pedido fica marcado pra perguntar de novo no bipe (o bloco F) */
  const AVISO_FALHA = '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #f59e0b;border-radius:8px;background:#2a1f0a;color:#fbbf24;font-weight:700;white-space:nowrap" ' +
    'title="a consulta da caixa do carrinho deste pedido falhou — o sistema pergunta de novo no bipe">⚠️ caixa do carrinho não conferida</span>';
  const TOAST_FALHA = '⚠️ não consegui conferir se este pedido está numa caixa do 🛒 carrinho — o próximo bipe confere de novo';
  const TOAST_FALHA2 = '⚠️ a consulta da caixa do 🛒 carrinho continua falhando — o bipe segue: confira a caixa pela etiqueta (tento de novo daqui a pouco)';
  for (const o of [{ resp: { ok: false, erro: 'x', caixas: [cx1] } }, { resp: null }, { resp: { ok: true } }, { semRede: true }]) {
    const R = rodar(o); const a = R.abrir('101'); await a.feito;
    assert.deepStrictEqual([R.el.innerHTML, '_caixas' in a.p, a.p._caixasFalhas, R.avisos, R.sons], [AVISO_FALHA, false, 1, [TOAST_FALHA], []], JSON.stringify(o));
    assert.strictEqual(vm.runInContext('htmlCaixaDoCarrinho(pedidoAtual)', R.ctx), AVISO_FALHA, 'o redesenho do pedido mantém o aviso');
  }
  /* o que vem do servidor entra escapado */
  { const R = rodar({ resp: { ok: true, caixas: [Object.assign({}, cx1, { carrinho: '<b>' })] } }); await R.abrir('101').feito;
    assert.ok(R.el.innerHTML.includes('carrinho &lt;b&gt;') && !R.el.innerHTML.includes('<b>'), R.el.innerHTML); }

  /* ═══ F — (13/12 — Codex, revisão de 13/12, item 2.5) A CONSULTA DA CAIXA QUE FALHA ═══ */
  { const passa = async () => { for (let k = 0; k < 3; k++) await new Promise((ok2) => setImmediate(ok2)); };
    const PRODUTO = '7891234567890', DE_NOVO = '⏳ a consulta da caixa do carrinho deste pedido tinha falhado — conferindo de novo, bipe em um instante';
    /* abriu o pedido com a consulta falhando (as listas de separação não leram); ela continua falhando; depois volta — com a caixa */
    { let modo = 'falha';
      const R = rodar({ resp: () => (modo === 'falha' ? { ok: false, erro: 'não consegui ler as listas de separação' } : { ok: true, caixas: [cx1] }) });
      const a = R.abrir('101'); await a.feito;
      const bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx);
      assert.deepStrictEqual([R.el.innerHTML, R.avisos, R.pedidos.length], [AVISO_FALHA, [TOAST_FALHA], 1], 'abriu com a consulta falhando: o alto do pedido avisa');
      /* o 1º bipe não vale: pergunta de novo (o produto não passa antes de saber da caixa) */
      assert.deepStrictEqual([bipe(PRODUTO), R.sons.slice(-1)[0], R.avisos.slice(-1)[0], R.pedidos.length], [true, false, DE_NOVO, 2], 'o bipe pergunta de novo');
      assert.deepStrictEqual([bipe(PRODUTO), R.avisos.slice(-1)[0], R.pedidos.length], [true, '⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante', 2], 'enquanto ela não volta, o bipe espera');
      await passa();
      /* falhou de novo: avisa de novo — e o bipe seguinte SEGUE, sem perguntar (a consulta que não responde não prende o checkout) */
      assert.deepStrictEqual([a.p._caixasFalhas, R.avisos.slice(-1)[0], bipe(PRODUTO), R.pedidos.length, R.el.innerHTML], [2, TOAST_FALHA2, false, 2, AVISO_FALHA], 'a 2ª falha: diz que continua falhando, e o bipe segue, com o aviso no alto');
      vm.runInContext('pedidoAtual._caixasFalhouEm -= 29000', R.ctx);
      assert.deepStrictEqual([bipe(PRODUTO), R.pedidos.length], [false, 2], 'antes dos 30 s: ainda não pergunta');
      /* 30 s depois da última falha, o bipe pergunta de novo — e a consulta VOLTOU: o pedido aberto antes da recuperação passa a pedir a caixa */
      modo = 'caixa'; vm.runInContext('pedidoAtual._caixasFalhouEm -= 2000', R.ctx);
      assert.deepStrictEqual([bipe(PRODUTO), R.avisos.slice(-1)[0], R.pedidos.length], [true, DE_NOVO, 3], '30 s depois: pergunta de novo');
      await passa();
      assert.deepStrictEqual([a.p._caixasFalhas, R.el.innerHTML.includes('🛒 caixa 02 · carrinho 1 · bipe a caixa'), R.el.innerHTML.includes('não conferida'), bipe(PRODUTO), R.avisos.slice(-1)[0]],
        [0, true, false, true, '🛒 bipe antes a caixa 02 do carrinho 1 (a caixa do carrinho com as peças deste pedido)'], 'a consulta voltou: o aviso sai, o selo da caixa entra e o produto espera a caixa');
      assert.deepStrictEqual([bipe('CAR-1-02'), bipe(PRODUTO), R.pedidos.length], [true, false, 3], 'a caixa certa, e o produto segue — sem perguntar mais'); }
    /* a consulta volta dizendo "nenhuma caixa": o aviso sai e o produto segue (o pedido não é de carrinho) */
    { let modo = 'falha';
      const R = rodar({ resp: () => (modo === 'falha' ? null : { ok: true, caixas: [] }) });
      const a = R.abrir('101'); await a.feito;
      modo = 'vazio';
      assert.strictEqual(vm.runInContext('caixaNoBipe("' + PRODUTO + '")', R.ctx), true);
      await passa();
      assert.deepStrictEqual([R.el.innerHTML, '_caixas' in a.p, a.p._caixasFalhas, vm.runInContext('caixaNoBipe("' + PRODUTO + '")', R.ctx), R.pedidos.length], ['', false, 0, false, 2], 'sem caixa: o aviso sai e o bipe segue'); }
    /* a caixa bipada com a consulta falhada também pergunta de novo antes de dizer que "não é deste pedido" */
    { let modo = 'falha';
      const R = rodar({ resp: () => (modo === 'falha' ? null : { ok: true, caixas: [cx1] }) });
      await R.abrir('101').feito;
      modo = 'caixa';
      assert.deepStrictEqual([vm.runInContext('caixaNoBipe("CAR-1-02")', R.ctx), R.avisos.slice(-1)[0]], [true, DE_NOVO]);
      await passa();
      assert.deepStrictEqual([vm.runInContext('caixaNoBipe("CAR-1-02")', R.ctx), R.avisos.slice(-1)[0]], [true, '✅ caixa 02 do carrinho 1 conferida — bipe os produtos']); }
    /* quem JÁ SABIA as caixas (a reconferida da lista que ainda separa, que falha): continua com as que tinha — sem o aviso de falha */
    { let vez = 0; const ab1 = Object.assign({}, cx1, { caixa: 'CAR-1-01', aberta: true, postos: 1 });
      const R = rodar({ resp: () => (++vez === 1 ? { ok: true, caixas: [ab1] } : { ok: false, erro: 'x' }) });
      const a = R.abrir('101'); await a.feito;
      vm.runInContext('pedidoAtual._caixasEm -= 6000', R.ctx);
      assert.strictEqual(vm.runInContext('caixaNoBipe("CAR-1-02")', R.ctx), true, 'reconfere (a lista ainda separa)');
      await passa();
      assert.deepStrictEqual([a.p._caixasFalhas, a.p._caixas.map((c) => c.caixa), R.el.innerHTML.includes('não conferida'), R.avisos.indexOf(TOAST_FALHA), vm.runInContext('caixaNoBipe("' + PRODUTO + '")', R.ctx), R.avisos.slice(-1)[0]],
        [0, ['CAR-1-01'], false, -1, true, '🛒 bipe antes a caixa 01 do carrinho 1 (a caixa do carrinho com as peças deste pedido)'], 'a reconferida que falhou: valem as caixas que ele já sabia'); }
    /* outro pedido aberto enquanto a consulta falhava: o pedido dela fica marcado, mas o aviso não vai pra tela do outro */
    { let solta; const R = rodar({ semRede: true, espera: new Promise((r2) => { solta = r2; }) });
      const a = R.abrir('101'); R.ctx.pedidoAtual = { bling_id: '999' }; solta(); await a.feito;
      assert.deepStrictEqual([R.el.innerHTML, R.avisos, a.p._caixasFalhas, vm.runInContext('htmlCaixaDoCarrinho(pedidoAtual)', R.ctx), vm.runInContext('caixaNoBipe("' + PRODUTO + '")', R.ctx)], ['', [], 1, '', false],
        'o aviso fica com o pedido dele; o outro pedido segue como estava'); }
    /* sem o WMS: nada disso existe */
    { const R = rodar({ wms: false, semRede: true }); const a = R.abrir('101'); await a.feito;
      assert.deepStrictEqual([R.el.innerHTML, R.avisos, a.p._caixasFalhas, R.pedidos], ['', [], undefined, []]); } }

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
    const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8');   /* (15/12, K1: o selecionar mudou pra lá) */
    const i = tela.indexOf('async function selecionar(id){'), f = tela.indexOf('\n}\n', i), corpo = tela.slice(i, f);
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
  /* 14/12 (revisão do Codex de 14/12, R03) A FINALIZAÇÃO DIZ AS CAIXAS CONFERIDAS (o servidor confere se são as de agora); a recusa
     porque a caixa mudou esquece as conferidas e pergunta de novo; e o bipe da caixa numa lista que AINDA SEPARA confere a de agora por
     trás (o "não coube" em outro aparelho: CAR-1-02 → CAR-1-03) — o bipe dos produtos passa a pedir a nova */
  { const espera = async () => { for (let i = 0; i < 5; i++) await new Promise((ok2) => setImmediate(ok2)); };
    let caixasR = [Object.assign({}, cx1, { aberta: true })];
    const R = rodar({ resp: () => ({ ok: true, caixas: caixasR }) });
    const a = R.abrir('101'); await a.feito;
    const bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx), fin = () => JSON.parse(JSON.stringify(vm.runInContext('caixasDaFinalizacao(pedidoAtual)', R.ctx)));   /* (o objeto vem de outro contexto) */
    assert.deepStrictEqual(fin(), { caixas: [] }, 'nada conferido: a finalização diz nenhuma');
    assert.deepStrictEqual([bipe('CAR-1-02'), fin(), R.pedidos.length], [true, { caixas: ['CAR-1-02'] }, 1], 'conferida (perguntou há pouco: não pergunta de novo)');
    a.p._caixasEm = Date.now() - 6000; caixasR = [Object.assign({}, cx1, { caixa: 'CAR-1-03', aberta: true })];   /* (o "não coube" em outro aparelho) */
    assert.strictEqual(bipe('CAR-1-02'), true, 'a caixa bipada de novo');
    await espera();
    assert.deepStrictEqual([R.pedidos.length, JSON.parse(JSON.stringify(a.p._caixas.map((c) => c.caixa))), bipe('7891234567890'), R.avisos.slice(-1)[0]], [2, ['CAR-1-03'], true, '🛒 bipe antes a caixa 03 do carrinho 1 (a caixa do carrinho com as peças deste pedido)'],
      'a lista ainda separa: conferiu a de agora por trás — o produto pede a nova');
    /* a lista que já fechou: a caixa não muda mais — o bipe não pergunta de novo */
    caixasR = [Object.assign({}, cx1, { caixa: 'CAR-1-03', aberta: false })];
    await vm.runInContext('caixaDoCarrinho(pedidoAtual)', R.ctx); a.p._caixasEm = Date.now() - 6000;
    const nP = R.pedidos.length; bipe('CAR-1-03'); await espera();
    assert.deepStrictEqual([R.pedidos.length - nP, fin()], [0, { caixas: ['CAR-1-03'] }], 'fechada: não pergunta; a finalização diz a conferida (25/12, A011: a 02, que não é mais a dele, caiu)');
    /* a recusa da finalização: a outra recusa não mexe; a da caixa esquece as conferidas e pergunta de novo */
    vm.runInContext('caixaRecusadaNaFinalizacao(pedidoAtual, { ok: false, erro: "o disco" })', R.ctx); vm.runInContext('caixaRecusadaNaFinalizacao(pedidoAtual, null)', R.ctx);
    assert.deepStrictEqual([R.pedidos.length - nP, fin()], [0, { caixas: ['CAR-1-03'] }], 'outra recusa: nada muda');
    caixasR = [Object.assign({}, cx1, { caixa: 'CAR-1-04', aberta: false })];
    vm.runInContext('caixaRecusadaNaFinalizacao(pedidoAtual, { ok: false, caixa_mudou: true, caixas: ["CAR-1-03"] })', R.ctx); await espera();
    assert.deepStrictEqual([R.pedidos.length - nP, fin(), R.el.innerHTML.includes(' · bipe a caixa')], [1, { caixas: [] }, true], 'a caixa mudou: esquece as conferidas, pergunta de novo e o selo pede o bipe'); }
  /* 25/12 (auditoria do Codex A011) O CONTADO ACOMPANHA A CAIXA. O painel com o onScan de mentira que conta 1 por bipe (o de verdade chama o
     caixaNoBipe do mesmo jeito) */
  { const espera = async () => { for (let i = 0; i < 6; i++) await new Promise((ok2) => setImmediate(ok2)); };
    const cx = (n, rev, o) => Object.assign({}, cx1, { caixa: 'CAR-1-0' + n, aberta: true, rev }, o);
    const monta = async (inicio) => {
      const X = { caixas: inicio, falha: false, desenhos: 0, qtd: { value: '1' } };
      const R = X.R = rodar({ resp: () => (X.falha ? { ok: false } : { ok: true, caixas: X.caixas }) });
      const el$ = R.ctx.$; R.ctx.$ = (id) => (id === 'qtdConf' ? X.qtd : el$(id)); R.ctx.renderItens = () => { X.desenhos++; };
      R.ctx.onScan = (c, dB) => { if (vm.runInContext('caixaNoBipe', R.ctx)(c, dB)) return; R.ctx.pedidoAtual.unidades[0].bipado++; X.dB = dB; };
      const a = R.abrir('101'); X.p = a.p; a.p.unidades = [{ sku: 'P1', qtd: 9, bipado: 0 }, { sku: 'GH1T', qtd: 1, bipado: 0, vb: [0, 0] }]; await a.feito;
      X.bipe = async (c, dB) => { R.ctx.onScan(c, dB); await espera(); }; X.velha = () => { X.p._caixasEm = Date.now() - 6000; };
      X.n = () => X.p.unidades.map((u) => u.bipado); X.fin = () => JSON.parse(JSON.stringify(vm.runInContext('caixasDaFinalizacao(pedidoAtual)', R.ctx))).caixas; X.aviso = () => R.avisos.slice(-1)[0];
      return X; };
    /* a caixa troca no meio da contagem (01 → 03), e o caso 01 → 03 → 01: o produto seguinte pergunta, zera e pede a caixa */
    for (const [nome, nova] of [['01 → 03', cx(3, 'L:1')], ['01 → 03 → 01', cx(1, 'L:2')], ['a do carrinho saiu da lista', null]]) {
      const X = await monta([cx(1, 'L:0')]);
      await X.bipe('CAR-1-01'); await X.bipe('P1'); await X.bipe('P1'); X.p.unidades[1].vb = [1, 0];
      assert.deepStrictEqual([X.n(), X.fin()], [[2, 0], ['CAR-1-01|L:0']], nome);
      X.velha(); X.caixas = nova ? [nova] : []; await X.bipe('P1');
      assert.deepStrictEqual([X.n(), X.p.unidades[1].vb, X.fin(), X.desenhos], [[nova ? 0 : 1, 0], [0, 0], [], 1], '⚠️ ' + nome + ': o contado zera' + (nova ? ' e o produto não conta sem a caixa' : ''));
      if (!nova) { assert.ok(X.R.avisos.some((m) => /mudou em outro aparelho — confira os produtos de novo$/.test(m))); continue; }
      assert.ok(X.R.avisos.some((m) => m === '⚠️ a caixa do 🛒 carrinho deste pedido mudou em outro aparelho — bipe a caixa 0' + nova.caixa.slice(-1) + ' do carrinho 1 e confira os produtos de novo'), nome + ': ' + X.R.avisos.join(' | '));
      await X.bipe(nova.caixa); await X.bipe('P1');
      assert.deepStrictEqual([X.n(), X.fin()], [[1, 0], [nova.caixa + '|' + nova.rev]], nome + ': conferida a de agora, conta'); }
    /* aberto ANTES da 1ª peça: contou sem caixa; ela apareceu → zera e pede */
    { const X = await monta([cx(1, 'L:0', { postos: 0 })]);
      await X.bipe('P1'); assert.deepStrictEqual(X.n(), [1, 0]);
      X.velha(); X.caixas = [cx(1, 'L:0')]; await X.bipe('P1');
      assert.deepStrictEqual([X.n(), X.aviso()], [[0, 0], '🛒 bipe antes a caixa 01 do carrinho 1 (a caixa do carrinho com as peças deste pedido)'], '⚠️ a tela aberta antes da 1ª peça'); }
    /* nada mudou: o mesmo bipe conta sozinho, UMA vez, com o que ele trazia; e só pergunta de novo depois do intervalo */
    { const X = await monta([cx(1, 'L:0')]); await X.bipe('CAR-1-01'); X.velha(); const n = X.R.pedidos.length, dB = { q: 1 };
      await X.bipe('P1', dB); assert.deepStrictEqual([X.n(), X.R.pedidos.length - n, X.dB === dB], [[1, 0], 1, true], 'conta sozinho');
      await X.bipe('P1'); assert.deepStrictEqual([X.n(), X.R.pedidos.length - n], [[2, 0], 1], 'dentro do intervalo não pergunta');
      /* a consulta falhou: conta (o servidor confere antes de imprimir) */
      X.velha(); X.falha = true; await X.bipe('P1'); assert.deepStrictEqual([X.n(), X.fin()], [[3, 0], ['CAR-1-01|L:0']], 'sem resposta: conta');
      X.falha = false;
      /* a quantidade mudou enquanto perguntava, ou outro pedido foi aberto: não conta sozinho */
      X.velha(); X.R.ctx.onScan('P1'); X.qtd.value = '5'; await espera(); assert.deepStrictEqual([X.n(), X.aviso()], [[3, 0], '⚠️ a quantidade mudou enquanto conferia a caixa — bipe de novo']);
      X.velha(); X.R.ctx.onScan('P1'); X.R.ctx.pedidoAtual = { bling_id: '7', unidades: [{ bipado: 0 }] }; await espera(); assert.deepStrictEqual([X.n(), X.R.ctx.pedidoAtual.unidades[0].bipado], [[3, 0], 0], 'outro pedido na tela'); }
    /* (Codex no #1804) a resposta que demora mais que o intervalo: o bipe repetido conta — não pergunta de novo sem fim */
    { const X = await monta([cx(1, 'L:0')]); await X.bipe('CAR-1-01'); X.velha(); const n = X.R.pedidos.length, api0 = X.R.ctx.api;
      let k = 0; const D = Date.now(); X.R.ctx.Date = { now: () => D + k * 6000 }; X.R.ctx.api = async (u) => { k++; return k > 5 ? new Promise(() => {}) : api0(u);   /* (sem fim: para aqui, e o teste acusa) */  };
      await X.bipe('P1'); assert.deepStrictEqual([X.n(), X.R.pedidos.length - n], [[1, 0], 1], '⚠️ demorou 6 s: uma pergunta, e contou'); }
    /* uma caixa A MAIS (o resto noutra lista) e a 🔓 liberada: o contado fica; a a mais é pedida. A lista fechada não pergunta */
    { const X = await monta([cx(1, 'L:0')]); await X.bipe('CAR-1-01'); await X.bipe('P1');
      X.velha(); X.caixas = [cx(1, 'L:0', { liberada: { quem: 'bia' } }), Object.assign(cx(2, 'M:0'), { caixa: 'CAR-2-02', carrinho: 2 })]; await X.bipe('P1');
      assert.deepStrictEqual([X.n(), X.aviso()], [[1, 0], '🛒 bipe antes a caixa 02 do carrinho 2 (a caixa do carrinho com as peças deste pedido)'], 'a mais: só ela');
      const Y = await monta([cx(1, 'L:0', { aberta: false })]); await Y.bipe('CAR-1-01'); Y.velha(); await Y.bipe('P1'); assert.deepStrictEqual([Y.n(), Y.R.pedidos.length], [[1, 0], 1], 'fechada: não pergunta'); }
    /* a mesma caixa em duas listas: as duas versões vão */
    { const X = await monta([cx(1, 'M:0'), cx(1, 'L:0')]); await X.bipe('CAR-1-01'); assert.deepStrictEqual(X.fin(), ['CAR-1-01|L:0', 'CAR-1-01|M:0']); }
    /* recusada (antes de imprimir ou na conclusão): a que mudou cai com o contado; a que o servidor só não conseguiu ler, não */
    { const X = await monta([cx(1, 'L:0', { aberta: false })]); await X.bipe('CAR-1-01'); await X.bipe('P1');
      const rec = async () => { vm.runInContext('caixaRecusadaNaFinalizacao', X.R.ctx)(X.p, { ok: false, caixa_mudou: true }); await espera(); };
      await rec(); assert.deepStrictEqual([X.n(), X.fin()], [[1, 0], ['CAR-1-01|L:0']], 'a mesma: fica');
      X.caixas = [cx(1, 'L:2', { aberta: false })]; await rec(); assert.deepStrictEqual([X.n(), X.fin()], [[0, 0], []], '⚠️ mudou: zera o contado também'); } }
  /* (Codex, revisão de 11/12) a pergunta das caixas ainda não voltou: o bipe espera (nem o produto passa); voltou ou falhou, segue */
  { const R = rodar({ resp: { ok: true, caixas: [cx1] } });
    const a = R.abrir('101'), bipe = (c) => vm.runInContext('caixaNoBipe(' + JSON.stringify(c) + ')', R.ctx);
    assert.deepStrictEqual([bipe('7891234567890'), R.sons.slice(-1)[0], R.avisos.slice(-1)[0]], [true, false, '⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante'], 'pergunta pendente: o produto espera');
    await a.feito;
    assert.deepStrictEqual([bipe('7891234567890'), R.avisos.slice(-1)[0].startsWith('🛒 bipe antes')], [true, true], 'voltou: pede a caixa');
    /* (13/12 — item 2.5) a pergunta FALHOU: o bipe seguinte não passa direto — pergunta de novo (o bloco F) */
    const F = rodar({ semRede: true }), b = F.abrir('101');
    await b.feito;
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("7891234567890")', F.ctx), F.pedidos.length], [true, 2], 'a pergunta falhou: o bipe pergunta de novo antes de valer'); }
  /* (#1251) a pergunta que NÃO volta: no prazo ela desiste (o pedido não fica preso no "conferindo") — sem resposta, segue como sempre */
  { let disparar = null, prazo = 0, abortou = false;
    const R = rodar({ resp: { ok: true, caixas: [cx1] }, espera: new Promise(() => {}) });
    R.ctx.setTimeout = (f, ms) => { disparar = f; prazo = ms; return 1; }; R.ctx.clearTimeout = () => {};
    R.ctx.AbortController = function () { const sinal = { aborted: false }; this.signal = sinal; this.abort = () => { sinal.aborted = true; abortou = true; if (sinal.onabort) sinal.onabort(); }; };
    R.ctx.api = (u, op) => new Promise((ok, falha) => { R.pedidos.push(u); if (op && op.signal) op.signal.onabort = () => falha(new Error('abortou')); });
    const a = R.abrir('101');
    assert.deepStrictEqual([prazo, vm.runInContext('caixaNoBipe("7891234567890")', R.ctx)], [8000, true], 'esperando: o produto espera (8 s no máximo)');
    disparar(); for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));   /* (sem esperar o a.feito: a pergunta que não desiste nunca voltaria) */
    /* (13/12 — item 2.5) o prazo passou: desistiu — e isso é uma consulta que FALHOU: o alto do pedido avisa e o bipe pergunta de novo, UMA vez;
       a que de novo não volta desiste no prazo, e aí o checkout segue (o pedido não fica preso no "conferindo") */
    assert.deepStrictEqual([abortou, R.el.innerHTML, R.avisos.slice(-1)[0]], [true, AVISO_FALHA, TOAST_FALHA], 'o prazo passou: desistiu, e avisou');
    disparar = null;
    assert.deepStrictEqual([vm.runInContext('caixaNoBipe("7891234567890")', R.ctx), typeof disparar, R.pedidos.length, vm.runInContext('caixaNoBipe("7891234567890")', R.ctx), R.avisos.slice(-1)[0]],
      [true, 'function', 2, true, '⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante'], 'o bipe pergunta de novo (e espera a resposta)');
    disparar(); for (let k = 0; k < 3; k++) await new Promise((ok) => setImmediate(ok));
    assert.deepStrictEqual([R.avisos.slice(-1)[0], vm.runInContext('caixaNoBipe("7891234567890")', R.ctx), R.pedidos.length, R.el.innerHTML], [TOAST_FALHA2, false, 2, AVISO_FALHA], 'de novo sem voltar: o checkout segue, com o aviso no alto do pedido'); }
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
  { const resp = (u) => (u.includes('/separar-pedido-da-caixa?caixa=CAR-1-02') ? { ok: true, caixa: 'CAR-1-02', pedidos: [{ id: '101', numero: 'N101', rev: 'L:0' }, { id: '777', numero: 'N777' }] } : null);
    const R = rodar({ resp, fila: [{ id: '101' }, { id: '200' }] });
    const el = { value: 'car-1-2' };
    assert.strictEqual(await vm.runInContext('caixaNoBusca', R.ctx)(el), true);
    assert.deepStrictEqual([el.value, R.abertos, R.pedidos, JSON.stringify(vm.runInContext('pedidoAtual._caixasOk', R.ctx))], ['', ['101'], [marca.PREFIXO + '/separar-pedido-da-caixa?caixa=CAR-1-02'], '{"CAR-1-02":"L:0"}'],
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
    const gate = corpo.indexOf('if(!code || !pedidoAtual || caixaNoBipe(code, doBling)) return;'), produto = corpo.indexOf('let u = pedidoAtual.unidades.find(');
    assert.ok(i > 0 && f > i && gate > 0 && produto > gate, 'o onScan: a caixa antes do produto');
    assert.ok(modelo.includes('id="busca" placeholder="🔎 buscar: nº pedido, NF, cliente…" oninput="onBusca(this.value)" onkeydown="if(event.key===\'Enter\'&&caixaCod(this.value)&&WMS_LIGADO){event.preventDefault();caixaNoBusca(this);}"'), 'a busca da lista: a caixa bipada abre o pedido'); }

  _fim = true;
  console.log('ok — a caixa do 🛒 carrinho no checkout: as caixas do pedido (a mais nova primeiro, as postas, a que ainda separa; a cancelada e a sem carrinho não), a rota, o painel (pergunta pelo pedido aberto e mostra no alto; sem WMS ou sem caixa, nada muda; a consulta que FALHA avisa no alto do pedido e o bipe pergunta de novo — sem prender o checkout) e a ligação nas três empresas; (item 4 parte B) o bipe da caixa antes dos produtos (a errada recusada, a certa ✅) e a caixa bipada na busca abrindo o pedido dela');
})().catch((er) => { console.error(er); process.exit(1); });
