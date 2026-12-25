'use strict';
/* 25/12/2026 — auditoria do Codex, A010 (R03): "Uma peça colocada na caixa do pedido A libera o pedido B". Com o 🛒 carrinho, a peça posta
   na caixa de um pedido é dele, e a que está na mão ainda não é de ninguém (lib/galpao-separacao › separacaoDoPedido). Prova, com as
   peças de produção:
     A  o caso da ficha: dois pedidos de 1 peça igual, uma peça pega e posta na caixa do A → o A sai com a caixa dele, o B espera; pela
        trava de verdade da finalização (rotas-galpao-separacao › travaDaFinalizacao)
     B  a peça na mão: ninguém sai, e a recusa diz o porquê (no quadro do painel também); fora da caixa (marcado) vale como posta
     C  as listas SEM carrinho: a peça igual serve a qualquer pedido do grupo, como sempre
     D  as duas juntas: a peça pega sem carrinho pro A não solta o B do carrinho; o resto que voltou noutra lista soma
     E  sorteio (listas com e sem carrinho, encerradas no meio, finalizando quando a trava deixa): ninguém sai com peça de outro, e
        separado tudo, ninguém fica preso */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-a010-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque'), GS = require('../lib/galpao-separacao'), RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 25, 12, 0, 0), nEnv = 0, nDir = 0;
const agora = () => (t += 1000), env = () => 'envio-a010-' + String(++nEnv).padStart(6, '0');
const ok = (r, m) => { assert.ok(r && r.ok, (m || '') + ' ' + JSON.stringify(r).slice(0, 400)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens: Object.keys(itens).map((sku) => ({ sku, qtd: itens[sku] })) });
function mundo() {
  const dir = path.join(tmp, 'm' + (++nDir)), arq = path.join(dir, 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), s = GS.criar({ arquivo: arq, estoque: e, ehDefeito: () => false });
  for (const [k, end] of [['P1', 'A-01-01-01'], ['P2', 'A-02-01-01']]) ok(e.definir({ endereco: end, sku: k, qtd: 500, agora: agora() }));
  const W = { dir, arq, s, end: { P1: 'A-01-01-01', P2: 'A-02-01-01' },
    lista: (pedidos, o) => ok(s.criarLista(Object.assign({ pedidos, quem: 'ana', agora: agora() }, o))).lista,
    pega: (l, sku, qtd) => ok(s.bipar({ id: l.id, endereco: W.end[sku], sku, qtd, envio: env(), quem: 'ana', agora: agora() })).lista,
    poe: (l, sku, caixa) => s.colocar({ id: l.id, sku, caixa, envio: env(), quem: 'ana', agora: agora() }),
    sep: (id, fin) => ok(GS.separacaoDoPedido(arq, id, fin || [])), };
  return W;
}
const CAR1 = { carrinho: { numero: 1, caixas: 6 } }, CAR2 = { carrinho: { numero: 2, caixas: 6 } };
const conta = (r) => [r.separado, r.falta.map((x) => [x.sku, x.pego, x.precisa, !!x.na_mao])];

(async () => {
  /* ═══ A e B ═══ */
  { const W = mundo(), L = W.lista([ped('101', { P1: 1 }), ped('102', { P1: 1 })], CAR1);
    const h = RS.criar({ prefixo: '/g', json: () => {}, readBody: async () => ({}), validarSessao: () => null, CACHE_DIR: W.dir, empresaId: 'girassol', montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }),
      depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({}), erroDaPlanta: () => null, ehDefeito: () => false, agora });
    const trava = (id, caixas, fin) => h.travaDaFinalizacao({ id, visto_em: new Date(t + 9e6).toISOString(), finalizados: fin || [], caixas });
    assert.deepStrictEqual([conta(W.sep('101')), conta(W.sep('102'))], [[false, [['P1', 0, 1, false]]], [false, [['P1', 0, 1, false]]]], 'nada pego');
    W.pega(L, 'P1', 1);
    assert.deepStrictEqual([conta(W.sep('101')), conta(W.sep('102'))], [[false, [['P1', 0, 1, true]]], [false, [['P1', 0, 1, true]]]], '⚠️ na mão: não é de ninguém ainda');
    assert.strictEqual(trava('101', []).erro, 'falta separar pelo WMS: P1 (0 de 1) — tem peça na mão esperando a caixa do 🛒 carrinho');
    ok(W.poe(L, 'P1', 'CAR-1-01'));
    assert.deepStrictEqual([conta(W.sep('101')), conta(W.sep('102'))], [[true, []], [false, [['P1', 0, 1, false]]]], '⚠️ a peça na caixa do A: só o A');
    assert.deepStrictEqual([trava('101', ['CAR-1-01']), trava('102', []).st, trava('102', []).erro], [null, 409, 'falta separar pelo WMS: P1 (0 de 1)'], 'pela trava de verdade');
    assert.strictEqual(trava('101', []).caixa_mudou, true, 'o A sem bipar a caixa: segue recusado');
    assert.strictEqual(W.sep('102', ['101']).separado, false, 'o A finalizado: o B continua esperando a dele');
    W.pega(L, 'P1', 1); ok(W.poe(L, 'P1', 'CAR-1-02'));
    assert.deepStrictEqual([W.sep('101').separado, W.sep('102').separado, trava('102', ['CAR-1-02'], ['101'])], [true, true, null], 'a peça do B chegou'); }
  /* fora da caixa, marcado: vale como posta */
  { const W = mundo(), L = W.lista([ped('111', { P1: 1 }), ped('112', { P1: 1 })], { carrinho: { numero: 1, caixas: 2 } });
    W.pega(L, 'P1', 2);
    const d = JSON.parse(fs.readFileSync(W.arq, 'utf8')), p = d.listas[L.id].pedidos[0]; delete p.caixa; p.fora_da_caixa = true; fs.writeFileSync(W.arq, JSON.stringify(d));
    const s2 = GS.criar({ arquivo: W.arq, estoque: GE.criar({ arquivo: path.join(W.dir, 'galpao-estoque.json') }), ehDefeito: () => false });
    ok(s2.colocar({ id: L.id, sku: 'P1', fora: true, pedido: '111', envio: env(), agora: agora() }));
    assert.deepStrictEqual([W.sep('111').separado, conta(W.sep('112'))], [true, [false, [['P1', 0, 1, true]]]], 'o fora da caixa saiu; o outro espera a caixa'); }
  /* o quadro do painel diz */
  { const el = { classList: { add() {}, remove() {} } }, cx = vm.createContext({ $: () => el, esc: (x) => String(x), souAdmin: () => false, WMS_LIGADO: true });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/painel-trava-separacao.js'), 'utf8'), cx);
    const q = (x) => { vm.runInContext('mostrarTravaSeparacao', cx)('1', { ok: true, falta: [Object.assign({ sku: 'P1', pego: 0, precisa: 1 }, x)] }, () => {}); return el.innerHTML; };
    assert.deepStrictEqual([/tem peça na mão esperando a caixa do carrinho/.test(q({ na_mao: true })), /na mão/.test(q({}))], [true, false]); }

  /* ═══ C — sem carrinho ═══ */
  { const W = mundo(), L = W.lista([ped('201', { P1: 1 }), ped('202', { P1: 1 })]);
    W.pega(L, 'P1', 1);
    assert.deepStrictEqual([W.sep('201').separado, W.sep('202').separado, W.sep('202', ['201']).separado], [true, true, false], 'a peça serve a qualquer um; o que saiu levou a dele'); }

  /* ═══ D — com e sem carrinho no mesmo grupo ═══ */
  { const W = mundo(), L1 = W.lista([ped('301', { P1: 2 })]);
    W.pega(L1, 'P1', 1); ok(W.s.encerrar({ id: L1.id, agora: agora() }));   /* (1 das 2 do A pega sem carrinho; o resto volta) */
    const L2 = W.lista([ped('302', { P1: 1 })], Object.assign({ pendentes: ['301', '302'] }, CAR2));
    assert.deepStrictEqual([conta(W.sep('301')), conta(W.sep('302'))], [[false, [['P1', 1, 2, false]]], [false, [['P1', 0, 1, false]]]], '⚠️ a peça sem carrinho é do A: não solta o B do carrinho');
    let l = W.pega(L2, 'P1', 1); const v = l.linhas[0].vai[0]; ok(W.poe(L2, 'P1', v.caixa));
    const [cheio, espera] = v.numero === 'N301' ? ['301', '302'] : ['302', '301'];
    assert.deepStrictEqual([W.sep(cheio).separado, W.sep(espera).separado], [true, false], 'a do carrinho foi pra um só');
    l = W.pega(L2, 'P1', 1); ok(W.poe(L2, 'P1', l.linhas[0].vai[0].caixa));
    assert.deepStrictEqual([W.sep('301').separado, W.sep('302').separado, W.sep('301', ['302']).separado, W.sep('302', ['301']).separado], [true, true, true, true], 'as 3 peças: o A com 1 + 1, o B com a dele'); }
  /* a lista com carrinho de ANTES do bipe da caixa (sem o `leva` nem peça posta): a conta do grupo, como era */
  { const W = mundo(), L = W.lista([ped('311', { P1: 1 })], CAR1); W.pega(L, 'P1', 1);
    const d = JSON.parse(fs.readFileSync(W.arq, 'utf8')); delete d.listas[L.id].linhas[0].leva; fs.writeFileSync(W.arq, JSON.stringify(d));
    assert.strictEqual(W.sep('311').separado, true); }

  /* ═══ E — o sorteio ═══ */
  let sem = 7; const rnd = (n) => { sem = (sem * 1103515245 + 12345) & 0x7fffffff; return (sem >> 8) % n; };
  let presos = 0, cedo = 0, saidas = 0, mistos = 0;
  for (let rodada = 0; rodada < 300; rodada++) {
    const W = mundo(), itens = {}, fin = [], abertas = new Set();
    let id = 1000;
    const pend = () => Object.keys(itens).filter((x) => !fin.includes(x));
    const ver = (lid) => ok(W.s.ver({ id: lid })).lista;
    const pegar = (l, tudo) => { for (const ln of ver(l).linhas) for (const p of ln.pegar) if (p.resta > 0) W.pega({ id: l }, ln.sku, tudo ? p.resta : 1 + rnd(p.resta)); };
    const por = (l, tudo) => { for (const ln of ver(l).linhas) for (const v of ln.vai || []) if (tudo || rnd(2)) W.poe({ id: l }, ln.sku, v.caixa); };
    const criar = () => {
      const novos = []; for (let i = rnd(3); i > 0; i--) { const x = String(++id); itens[x] = Object.assign({}, rnd(4) ? { P1: 1 + rnd(3) } : {}, { P2: 1 + rnd(2) }); novos.push(ped(x, itens[x])); }
      const n = [1, 2, 3].find((k) => ![...abertas].some((l) => { const c = ver(l).carrinho; return c && c.numero === k; }));
      const r = W.s.criarLista(Object.assign({ pedidos: novos, pendentes: pend(), agora: agora() }, rnd(3) && n ? { carrinho: { numero: n, caixas: 30 } } : {}));
      if (r.ok) abertas.add(r.lista.id); else for (const x of novos) delete itens[x.id];
    };
    const finalizar = () => { for (const x of pend()) {
      if (rnd(2) || !W.sep(x, fin).separado) continue;
      /* a prova por fora: o que foi posto pra ele + o que as listas sem carrinho traziam tem que dar o pedido */
      const d = JSON.parse(fs.readFileSync(W.arq, 'utf8'));
      for (const sku of Object.keys(itens[x])) {
        let posto = 0, semCar = 0, com = false;
        for (const l of Object.values(d.listas)) for (const ln of l.linhas) if (l.estado !== 'cancelada' && ln.sku === sku && ln.por_pedido[x]) { if (l.carrinho) { com = true; posto += (ln.postos && ln.postos[x]) || 0; } else semCar += ln.leva[x] || 0; }
        if (com && semCar) mistos++;
        if (com && posto + semCar < itens[x][sku]) cedo++;
      }
      fin.push(x); saidas++; } };
    const fechadas = () => { for (const l of [...abertas]) if (ver(l).estado !== 'aberta') abertas.delete(l); };
    for (let k = 0; k < 26; k++) {
      const ls = [...abertas], l = ls.length ? ls[rnd(ls.length)] : null, q = rnd(7);
      if (q === 0 || !l) criar(); else if (q === 1) pegar(l); else if (q === 2) por(l); else if (q === 3) { por(l, true); W.s.encerrar({ id: l, agora: agora() }); } else finalizar();
      fechadas();
    }
    /* separa tudo o que falta: ninguém pode ficar preso */
    for (let k = 0; k < 6; k++) {
      for (const l of [...abertas]) { pegar(l, true); por(l, true); }
      fechadas();
      const r = W.s.criarLista({ pedidos: [], pendentes: pend(), agora: agora() }); if (r.ok) abertas.add(r.lista.id); else if (!abertas.size) break;
    }
    for (const x of pend()) if (!W.sep(x, fin).separado) { presos++; if (presos < 3) console.log('preso', rodada, x, itens[x], JSON.stringify(W.sep(x, fin).falta), JSON.stringify(Object.values(JSON.parse(fs.readFileSync(W.arq, 'utf8')).listas).map((l) => [l.estado, !!l.carrinho, l.linhas.map((ln) => [ln.sku, ln.por_pedido, ln.leva, ln.postos, ln.pegar.map((p) => p.pegou + '/' + p.qtd)])]))); }
  }
  assert.deepStrictEqual([cedo, presos], [0, 0], 'ninguém sai com a peça de outro; separado tudo, ninguém fica preso');
  assert.ok(saidas > 100 && mistos > 5, 'o sorteio passou pelos casos: ' + saidas + ' saídas, ' + mistos + ' com as duas listas');
  _fim = true;
  console.log('ok — a peça na caixa do 🛒 carrinho é do pedido dela: não solta outro; na mão não é de ninguém; sem carrinho segue servindo ao grupo; ' + saidas + ' saídas sorteadas (' + mistos + ' com lista com e sem carrinho), nenhuma com peça de outro, ninguém preso');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
