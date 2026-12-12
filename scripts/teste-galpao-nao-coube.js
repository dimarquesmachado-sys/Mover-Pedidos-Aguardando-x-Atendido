'use strict';
/* 12/12 — O "NÃO COUBE" NO 🛒 CARRINHO (Codex, revisão de 11/12: "duas caixas rígidas de 8 × 8 × 6 cm foram aceitas em um vão de 10 × 10 ×
   10 cm … Apresentar a capacidade como estimativa e oferecer ao estoquista a opção 'não coube' com replanejamento"; o dono: "O legal é
   nosso WMS ir aprendendo com o q cabe. Nao virar só uma negativa erro" e, sem caixa livre maior: "Fora da caixa, marcado"). Prova, com
   as peças de produção (arquivos temporários):
     A  a peça (lib/galpao-separacao):
        · as caixas livres do carrinho (caixasLivres): nem desta lista, nem travadas esperando a embalagem, nem travadas na vizinha; as
          maiores primeiro, depois as sem medida, depois as menores; a fila que não leu: erro;
        · a troca (trocarCaixa): as recusas (nada gravado) — o envio, o pedido, a caixa que a tela mostrava, o produto, a caixa torta, de
          outro carrinho, a mesma, que não existe, de outro pedido, travada aqui, travada na vizinha, a fila que não leu; a troca (o
          pedido na nova, o que já estava na de antes pra passar, a repetição); a caixa de antes fica livre e sem o pedido;
        · fora da caixa: o pedido sem caixa, a peça fica com ele (colocar `fora`) — o pedido errado, o que a tela mostrava; a lista fecha;
          encerrar com a peça dele na mão é recusado; o checkout acha o pedido (caixasDoPedido › fora_da_caixa); a caixa de antes não
          fica travada; a lista fechada não troca; o que volta de uma encerrada ganha caixa (sem o fora da caixa);
     B  as rotas (/separar-caixas-livres, /separar-trocar-caixa, /separar-colocar com `fora`): a medida do cadastro, as travadas da
        vizinha, a vizinha que não responde;
     C  as telas: o ↔ Não coube e o ✓ Está com o pedido no separar.html; o selo "✋ fora da caixa" no checkout (sem bipe de caixa). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-nao-coube-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 12, 14, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const caixas = (l) => l.pedidos.map((p) => p.id + ':' + (p.caixa || (p.fora_da_caixa ? 'FORA' : '-')));
const linha = (l, sku) => l.linhas.find((x) => x.sku === sku);
let n = 0;
const env = (p) => p + '-' + String(++n).padStart(6, '0');
const cubo = (x) => ({ l: x, a: x, p: x });

(async () => {
  /* ═══ A — a peça ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 50, quem: 'conta', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'P2', qtd: 50, quem: 'conta', agora: agora() }));
  const pend = ['900', '101', '102', '103', '104'];
  /* a 01 do carrinho 1 travada: o 900 com peça posta, ainda na fila do checkout */
  const L0 = ok(s.criarLista({ pedidos: [ped('900', [{ sku: 'P1', qtd: 1 }])], pendentes: pend, carrinho: { numero: 1, caixas: 6 }, quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: L0.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: L0.id, sku: 'P1', caixa: 'CAR-1-01', envio: env('col'), quem: 'ana', agora: agora() }));
  assert.strictEqual(ok(s.ver({ id: L0.id })).lista.estado, 'concluida');
  /* a lista do 101 (2 × P1) e do 102 (1 × P2) no carrinho 1: a 02 e a 03 */
  const L1 = ok(s.criarLista({ pedidos: [ped('101', [{ sku: 'P1', qtd: 2 }]), ped('102', [{ sku: 'P2', qtd: 1 }])], pendentes: pend, carrinho: { numero: 1, caixas: 6 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(caixas(L1), ['101:CAR-1-02', '102:CAR-1-03']);
  ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-02', envio: env('col'), quem: 'ana', agora: agora() }));
  let r = ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(linha(r.lista, 'P1').vai, [{ caixa: 'CAR-1-02', numero: 'N101', q: 1 }]);

  /* AS CAIXAS LIVRES: a 01 travada (o 900), a 02 e a 03 desta lista, a 05 travada na vizinha; as maiores (pela medida do cadastro) primeiro */
  const medidas = { 1: [cubo(10), cubo(10), cubo(10), cubo(5), cubo(30), null] };
  r = ok(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: pend, medidas, presasFora: { 1: ['CAR-1-05'] } }));
  assert.deepStrictEqual([r.pedido, r.livres], [{ id: '101', numero: 'N101', caixa: 'CAR-1-02', fora_da_caixa: false },
    [{ caixa: 'CAR-1-06', medida: null, maior: null }, { caixa: 'CAR-1-04', medida: cubo(5), maior: false }]], 'a 06 sem medida, depois a 04 (menor)');
  r = ok(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: pend, medidas }));
  assert.deepStrictEqual(r.livres.map((c) => [c.caixa, c.maior]), [['CAR-1-05', true], ['CAR-1-06', null], ['CAR-1-04', false]], 'sem a vizinha: a 05 (maior) na frente');
  assert.deepStrictEqual(ok(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: pend })).livres.map((c) => [c.caixa, c.maior]), [['CAR-1-04', null], ['CAR-1-05', null], ['CAR-1-06', null]],
    'sem a medida do cadastro: todas, na ordem do carrinho');
  assert.deepStrictEqual(ok(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: pend.filter((x) => x !== '900') })).livres.map((c) => c.caixa), ['CAR-1-01', 'CAR-1-04', 'CAR-1-05', 'CAR-1-06'],
    'o 900 finalizado: a 01 está livre');
  assert.deepStrictEqual(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: null }), { ok: false, st: 409, erro: 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho está livre' });
  assert.deepStrictEqual(s.caixasLivres({ id: L1.id, pedido: '999', pendentes: pend }), { ok: false, st: 400, erro: 'esse pedido não está nesta lista' });
  assert.strictEqual(s.caixasLivres({ id: 'nao', pedido: '101', pendentes: pend }).st, 404);

  /* A TROCA — as recusas: nada gravado */
  const base = { id: L1.id, pedido: '101', de: 'CAR-1-02', sku: 'P1', pendentes: pend, presasFora: { 1: ['CAR-1-05'] }, quem: 'ana' };
  const antes = fs.readFileSync(arqS, 'utf8');
  const recusa = (x, st, erro) => { const y = s.trocarCaixa(Object.assign({}, base, { envio: env('nc'), agora: agora() }, x)); assert.deepStrictEqual([y.ok, y.st, y.erro], [false, st, erro], JSON.stringify(x)); return y; };
  assert.deepStrictEqual(s.trocarCaixa(Object.assign({}, base, { para: 'CAR-1-04', envio: 'x' })), { ok: false, st: 400, erro: 'envio inválido' });
  recusa({ pedido: '999', para: 'CAR-1-04' }, 400, 'esse pedido não está nesta lista (nada mudou)');
  assert.strictEqual(recusa({ de: 'CAR-1-03', para: 'CAR-1-04' }, 409, 'o pedido N101 está agora na caixa 02 — confira (nada mudou)').mudou, true, 'a caixa que a tela mostrava não é a dele');
  recusa({ sku: 'P2', para: 'CAR-1-04' }, 400, 'o pedido N101 não leva esse produto nesta lista (nada mudou)');
  recusa({ para: 'P1' }, 400, 'isso não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-01) — nada mudou');
  recusa({ para: 'CAR-2-04' }, 400, 'a caixa CAR-2-04 é do carrinho 2 — esta lista é do carrinho 1 (nada mudou)');
  recusa({ para: 'CAR-1-02' }, 400, 'é a caixa em que não coube — bipe outra caixa livre (ou ✋ fora da caixa)');
  recusa({ para: 'CAR-1-09' }, 400, 'o carrinho 1 tem 6 caixas — não existe a 09 (nada mudou)');
  recusa({ para: 'CAR-1-03' }, 409, 'a caixa 03 é do pedido N102 nesta lista — bipe uma caixa livre (nada mudou)');
  recusa({ para: 'CAR-1-01' }, 409, 'a caixa 01 está travada, esperando a embalagem — bipe uma caixa livre (nada mudou)');
  recusa({ para: 'CAR-1-05' }, 409, 'a caixa 05 está travada, esperando a embalagem — bipe uma caixa livre (nada mudou)');
  recusa({ para: 'CAR-1-04', pendentes: null }, 409, 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho está livre (nada mudou)');
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada gravado');

  /* A TROCA: o 101 vai pra 06; a peça que já estava na 02 a pessoa passa pra 06; a repetição responde a mesma */
  const envT = env('nc');
  r = ok(s.trocarCaixa(Object.assign({}, base, { para: 'car-1-6', envio: envT, agora: agora() })));
  assert.deepStrictEqual([r.trocou, caixas(r.lista), linha(r.lista, 'P1').vai], [{ pedido: '101', numero: 'N101', de: 'CAR-1-02', para: 'CAR-1-06', fora: false, mover: 1 },
    ['101:CAR-1-06', '102:CAR-1-03'], [{ caixa: 'CAR-1-06', numero: 'N101', q: 1 }]]);
  const depois = fs.readFileSync(arqS, 'utf8');
  r = ok(s.trocarCaixa(Object.assign({}, base, { de: 'CAR-1-06', para: 'CAR-1-04', envio: envT, agora: agora() })));
  assert.deepStrictEqual([r.repetido, r.trocou.para], [true, 'CAR-1-06'], 'a repetição (a resposta perdida): a troca de antes');
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), depois, 'a repetição não grava');
  assert.deepStrictEqual(JSON.parse(depois).listas[L1.id].trocas.map((x) => [x.pid, x.sku, x.de, x.para, x.mover, x.quem]), [['101', 'P1', 'CAR-1-02', 'CAR-1-06', 1, 'ana']], 'a troca fica gravada na lista');
  /* a caixa de antes: livre, sem o pedido */
  assert.deepStrictEqual(ok(s.caixasLivres({ id: L1.id, pedido: '101', pendentes: pend })).livres.map((c) => c.caixa), ['CAR-1-02', 'CAR-1-04', 'CAR-1-05']);
  r = s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-02', envio: env('col'), quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.erro], [false, 'a caixa 02 não tem pedido nesta lista (nada foi posto)']);
  assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-1-02').pedidos, [], 'o checkout não acha nada na 02');
  r = ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-06', envio: env('col'), mostrou: { 'CAR-1-06': 1 }, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(r.colocou, { caixa: 'CAR-1-06', pedido: '101', numero: 'N101', qtd: 1 });
  assert.deepStrictEqual(GS.pedidosDaCaixa(arqS, 'CAR-1-06').pedidos.map((x) => [x.id, x.postos]), [['101', 2]], 'o checkout acha o 101 na 06, com as duas peças');

  /* FORA DA CAIXA: nenhuma caixa serve pro 102 — ele fica marcado, a peça fica com ele */
  ok(s.bipar({ id: L1.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
  r = ok(s.trocarCaixa({ id: L1.id, pedido: '102', de: 'CAR-1-03', fora: true, sku: 'P2', pendentes: pend, envio: env('nc'), quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.trocou, caixas(r.lista), linha(r.lista, 'P2').vai], [{ pedido: '102', numero: 'N102', de: 'CAR-1-03', para: null, fora: true, mover: 0 },
    ['101:CAR-1-06', '102:FORA'], [{ caixa: null, numero: 'N102', q: 1, pedido: '102', fora: true }]]);
  r = s.trocarCaixa({ id: L1.id, pedido: '102', de: 'CAR-1-03', para: 'CAR-1-04', sku: 'P2', pendentes: pend, envio: env('nc'), quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.erro], [false, 409, 'o pedido N102 já está fora da caixa — confira (nada mudou)']);
  /* pôr: a caixa de antes não recebe; o pedido errado; o que a tela mostrava a mais */
  r = s.colocar({ id: L1.id, sku: 'P2', caixa: 'CAR-1-03', envio: env('col'), quem: 'ana', agora: agora() });
  assert.strictEqual(r.erro, 'a caixa 03 não tem pedido nesta lista (nada foi posto)');
  r = s.colocar({ id: L1.id, sku: 'P2', fora: true, pedido: '101', envio: env('col'), quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.erro], [false, 400, 'esse pedido não está fora da caixa nesta lista (nada foi posto)']);
  r = s.colocar({ id: L1.id, sku: 'P2', fora: true, pedido: '102', envio: env('col'), mostrou: { 'FORA-102': 2 }, quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.mudou, r.erro], [false, 409, true, 'a tela mostrava 2 pro pedido N102 (fora da caixa), agora vai 1 — confira as peças na mão e confirme de novo (nada foi posto)']);
  const envF = env('col');
  r = ok(s.colocar({ id: L1.id, sku: 'P2', fora: true, pedido: '102', envio: envF, mostrou: { 'FORA-102': 1 }, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.colocou, r.lista.estado], [{ caixa: null, pedido: '102', numero: 'N102', qtd: 1, fora: true }, 'concluida'], 'tudo posto: a lista fecha');
  assert.deepStrictEqual(ok(s.colocar({ id: L1.id, sku: 'P2', fora: true, pedido: '102', envio: envF, quem: 'ana', agora: agora() })).colocou, { caixa: null, pedido: '102', numero: 'N102', qtd: 1, fora: true }, 'a repetição');
  /* o checkout: o 102 fora da caixa (sem caixa pra bipar), o 101 na 06; travadas: a 01 (900) e a 06 (101) — a 03 não */
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '102').caixas.map((c) => [c.caixa, c.fora_da_caixa, c.carrinho, c.postos, c.aberta]), [[null, true, 1, 1, false]]);
  assert.deepStrictEqual(GS.caixasDoPedido(arqS, '101').caixas.map((c) => [c.caixa, c.fora_da_caixa, c.postos]), [['CAR-1-06', undefined, 2]]);
  assert.deepStrictEqual(ok(s.carrinhosEmUso({ pendentes: pend })).presas[1].map((x) => x.caixa + '>' + x.pedido), ['CAR-1-01>900', 'CAR-1-06>101']);
  /* a lista fechada não troca */
  r = s.trocarCaixa({ id: L1.id, pedido: '101', de: 'CAR-1-06', para: 'CAR-1-04', sku: 'P1', pendentes: pend, envio: env('nc'), quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.erro], [false, 409, 'essa lista já foi concluída']);

  /* ENCERRAR com a peça do pedido fora da caixa na mão: recusado — ele confirma antes; e o que VOLTA dela ganha caixa na próxima */
  const L2 = ok(s.criarLista({ pedidos: [ped('103', [{ sku: 'P1', qtd: 2 }])], pendentes: pend, carrinho: { numero: 2, caixas: 2 }, quem: 'bia', agora: agora() })).lista;
  ok(s.bipar({ id: L2.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'bia', agora: agora() }));
  ok(s.trocarCaixa({ id: L2.id, pedido: '103', de: 'CAR-2-01', fora: true, sku: 'P1', pendentes: pend, envio: env('nc'), quem: 'bia', agora: agora() }));
  r = s.encerrar({ id: L2.id, quem: 'bia', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.peca_na_mao, r.erro], [false, 409, true, 'tem peça na mão esperando caixa: 1 × P1 (pedido N103 (fora da caixa)) — ponha nas caixas do carrinho antes de encerrar (nada foi encerrado)']);
  ok(s.colocar({ id: L2.id, sku: 'P1', fora: true, pedido: '103', envio: env('col'), quem: 'bia', agora: agora() }));
  assert.strictEqual(ok(s.encerrar({ id: L2.id, quem: 'bia', agora: agora() })).lista.estado, 'concluida');
  const L3 = ok(s.criarLista({ pedidos: [ped('104', [{ sku: 'P2', qtd: 1 }])], pendentes: pend, carrinho: { numero: 2, caixas: 2 }, quem: 'bia', agora: agora() })).lista;
  const p103 = L3.pedidos.find((p) => p.id === '103');
  assert.deepStrictEqual([caixas(L3), p103.de, p103.fora_da_caixa], [['104:CAR-2-01', '103:CAR-2-02'], L2.id, undefined], 'o 103 volta (a peça que faltou) numa caixa, sem o fora da caixa de antes');

  /* ═══ B — as rotas ═══ */
  ok(CAR.salvar({ numero: 3, caixas: 3, quem: 'diego' }));
  ok(CAR.salvar({ numero: 3, caixas: 3, medidas: [cubo(10), cubo(40), null], quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  let viz = null, pedidosHoje = [];
  const dir = path.join(tmp, 'b');
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: pedidosHoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => viz });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), sb = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: eb, ehDefeito: () => false });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  pedidosHoje = [ped('301', [{ sku: 'P1', qtd: 1, dim: { l: 5, a: 5, p: 5, u: 1 } }])];   /* (com medida: vai no menor lugar em que cabe, a 01) */
  r = await pedir('POST', '/separar-criar', { carrinho: 3 });
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista)], [200, ['301:CAR-3-01']]);
  const idB = r.corpo.lista.id;
  ok(sb.bipar({ id: idB, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
  /* a vizinha com a 03 travada: a livre é a 02 (40 cm: maior) */
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: {}, presas: { 3: [{ caixa: 'CAR-3-03', numero: 'G9', pedido: '9' }] } }) } };
  r = await pedir('GET', '/separar-caixas-livres?id=' + idB + '&pedido=301');
  assert.deepStrictEqual([r.st, r.corpo.livres], [200, [{ caixa: 'CAR-3-02', medida: cubo(40), maior: true }]]);
  r = await pedir('POST', '/separar-trocar-caixa', { id: idB, pedido: '301', de: 'CAR-3-01', para: 'CAR-3-03', sku: 'P1', envio: env('nc') });
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'a caixa 03 está travada, esperando a embalagem — bipe uma caixa livre (nada mudou)'], 'a travada na vizinha');
  /* a vizinha que não responde: nada muda */
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: false, erro: 'caiu' }) } };
  r = await pedir('GET', '/separar-caixas-livres?id=' + idB + '&pedido=301');
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'não deu pra conferir as caixas travadas na GOOD (caiu) — nada mudou']);
  r = await pedir('POST', '/separar-trocar-caixa', { id: idB, pedido: '301', de: 'CAR-3-01', fora: true, sku: 'P1', envio: env('nc') });
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'não deu pra conferir as caixas travadas na GOOD (caiu) — nada mudou']);
  viz = null;
  r = await pedir('POST', '/separar-trocar-caixa', { id: idB, pedido: '301', de: 'CAR-3-01', fora: true, sku: 'P1', envio: env('nc') });
  assert.deepStrictEqual([r.st, r.corpo.trocou.fora, caixas(r.corpo.lista)], [200, true, ['301:FORA']]);
  r = await pedir('POST', '/separar-colocar', { id: idB, sku: 'P1', fora: true, pedido: '301', envio: env('col'), mostrou: { 'FORA-301': 1 } });
  assert.deepStrictEqual([r.st, r.corpo.colocou, r.corpo.lista.estado], [200, { caixa: null, pedido: '301', numero: 'N301', qtd: 1, fora: true }, 'concluida']);
  r = await pedir('GET', '/separar-caixas-do-pedido?id=301');
  assert.deepStrictEqual([r.st, r.corpo.caixas.map((c) => [c.caixa, c.fora_da_caixa])], [200, [[null, true]]]);

  /* ═══ C — as telas ═══ */
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'separar.html'), 'utf8');
  const iniV = HTML.indexOf("  $('colCaixas').innerHTML = vai.length ?"), fimV = HTML.indexOf("  $('bipe').setAttribute('data-vez', 'carrinho');", iniV);
  assert.ok(iniV >= 0 && fimV > iniV, 'os marcadores do que vai pra cada caixa existem e estão na ordem esperada');
  const els = {}, $ = (id) => els[id] || (els[id] = { innerHTML: '', hidden: false });
  const listaAtual = { pedidos: [{ id: '101', numero: 'N101', caixa: 'CAR-1-06' }, { id: '102', numero: 'N102' }] };
  const desenhar = (vai, ncAberto) => new Function('vai', '$', 'esc', 'nc', 'listaAtual', 'return (() => {\n' + HTML.slice(iniV, fimV) + '\nreturn nc;\n})();')(vai, $, (x) => String(x), ncAberto, listaAtual);
  desenhar([{ caixa: 'CAR-1-06', numero: 'N101', q: 1 }, { caixa: null, numero: 'N102', q: 2, pedido: '102', fora: true }], null);
  const cx = els.colCaixas.innerHTML;
  assert.ok(cx.indexOf('<div class="col-cx nc"><b>📦 06</b><span>← 1 peça · <span class="nw">pedido N101</span></span><button type="button" data-acao="nc" data-caixa="CAR-1-06"') >= 0, 'a caixa com o ↔ Não coube: ' + cx);
  assert.ok(cx.indexOf('<div class="col-cx nc fora"><b>✋</b><span>← 2 peças · <span class="nw">pedido N102</span> <span class="nw">(fora da caixa)</span></span><button type="button" data-acao="mao" data-pedido="102">✓ Está com o pedido</button>') >= 0,
    'o fora da caixa com o ✓ Está com o pedido: ' + cx);
  assert.strictEqual(els.campoCaixa.hidden, false, 'sem o "não coube" aberto: o campo da caixa');
  assert.strictEqual(desenhar([{ caixa: 'CAR-1-06', numero: 'N101', q: 1 }], { pedido: '101', de: 'CAR-1-06' }).pedido, '101');
  assert.strictEqual(els.campoCaixa.hidden, true, 'o "não coube" aberto: o campo da caixa nova no lugar');
  assert.strictEqual(desenhar([{ caixa: 'CAR-1-04', numero: 'N101', q: 1 }], { pedido: '101', de: 'CAR-1-06' }), null, 'a caixa dele mudou por trás: o "não coube" aberto fecha');
  listaAtual.pedidos[0].caixa = 'CAR-1-04'; listaAtual.pedidos[1].caixa = 'CAR-1-06';
  assert.strictEqual(desenhar([{ caixa: 'CAR-1-06', numero: 'N102', q: 1 }], { pedido: '101', de: 'CAR-1-06' }), null, 'a caixa é de outro pedido agora: fecha');
  for (const k of ["else if (a === 'nc') naoCoubeAbrir(bt.dataset.caixa);", "else if (a === 'nc-fora') naoCoubeEnviar(null);", "else if (a === 'mao') colocarFora(bt.dataset.pedido);",
    "api('/separar-trocar-caixa', Object.assign({ id: lista, pedido: nc.pedido, de: nc.de, sku: nc.sku, envio: nc.envio }, para === null ? { fora: true } : { para }))",
    "api('/separar-colocar', { id: lista, sku: ln.sku, fora: true, pedido, envio: col.envio, mostrou: Object.fromEntries((ln.vai || []).map((x) => [x.fora ? 'FORA-' + x.pedido : x.caixa, x.q])) })"]) {
    assert.ok(HTML.indexOf(k) >= 0, 'a tela: ' + k);
  }
  /* o checkout: o selo do fora da caixa, e ele não pede bipe de caixa */
  const PC = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-carrinho-caixa.js'), 'utf8');
  const ck = new Function('esc', PC + '\nreturn { caixasAConferir, htmlCaixaDoCarrinho };')((x) => String(x));
  const pf = { _caixas: [{ caixa: null, fora_da_caixa: true, carrinho: 1, postos: 1, aberta: false }, { caixa: 'CAR-1-06', carrinho: 1, postos: 2, aberta: false }] };
  assert.deepStrictEqual(ck.caixasAConferir(pf), ['CAR-1-06'], 'só a caixa de verdade pede o bipe');
  const selo = ck.htmlCaixaDoCarrinho(pf);
  assert.ok(selo.indexOf('✋ fora da caixa · carrinho 1</span>') > 0 && selo.indexOf('🛒 caixa 06 · carrinho 1 · bipe a caixa</span>') > 0, 'o selo: ' + selo);

  /* (Codex #1258) a caixa que o checkout esvaziou, reusada pelo "não coube", fica com a soltura GRAVADA: o pedido reaberto não a retoma */
  {
    const fin = new Set();
    const arqB = path.join(tmp, 'b', 'galpao-separacao.json');
    const eb = GE.criar({ arquivo: path.join(tmp, 'b', 'galpao-estoque.json') });
    const sb = GS.criar({ arquivo: arqB, estoque: eb, ehDefeito: () => false, finalizados: () => fin });
    ok(eb.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 50, quem: 'conta', agora: agora() }));
    const pb = ['900', '101'];
    const LA = ok(sb.criarLista({ pedidos: [ped('900', [{ sku: 'P1', qtd: 1 }])], pendentes: pb, carrinho: { numero: 1, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
    ok(sb.bipar({ id: LA.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
    ok(sb.colocar({ id: LA.id, sku: 'P1', caixa: 'CAR-1-01', envio: env('col'), quem: 'ana', agora: agora() }));
    const LB = ok(sb.criarLista({ pedidos: [ped('101', [{ sku: 'P1', qtd: 1 }])], pendentes: pb, carrinho: { numero: 1, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(caixas(LB), ['101:CAR-1-02']);
    ok(sb.bipar({ id: LB.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip'), quem: 'ana', agora: agora() }));
    fin.add('900');   /* o checkout finalizou o 900 com a lista do 101 aberta */
    ok(sb.trocarCaixa({ id: LB.id, pedido: '101', de: 'CAR-1-02', para: 'CAR-1-01', sku: 'P1', pendentes: ['101'], envio: env('nc'), quem: 'ana', agora: agora() }));
    fin.clear();      /* o 900 reaberto no checkout */
    const gravado = JSON.parse(fs.readFileSync(arqB, 'utf8')).listas[LA.id];
    assert.ok(gravado.liberadas && gravado.liberadas['CAR-1-01'] && gravado.liberadas['CAR-1-01'].checkout === true, 'a soltura do 900 gravada antes de a 01 ir pro 101: ' + JSON.stringify(gravado.liberadas));
  }

  _fim = true;
  console.log('ok — o "não coube": as caixas livres do carrinho (as maiores primeiro; nem desta lista, nem travadas aqui ou na vizinha), a troca (as recusas, a caixa de antes livre, a repetição), o fora da caixa (a peça com ele, a lista fecha, o encerrar recusado com ela na mão, o checkout acha), o que volta ganha caixa, as rotas e as telas');
})().catch((er) => { console.error(er); process.exit(1); });
