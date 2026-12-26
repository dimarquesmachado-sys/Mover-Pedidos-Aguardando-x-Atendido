'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-galpao-cxm-retomada.js — 11/12/2026, Codex (revisão de 11/12), itens 1 e 2: "uma caixa física de 12 peças pode virar 24"
   e "recuperar um cadastro interrompido entre a gravação do estoque e a fila da impressora". Prova, com as peças de produção:
   A. o recibo do cadastro dura RECIBO_DIAS (era só os últimos 200): depois de 205 outros cadastros, o mesmo envio de novo é a MESMA caixa
      — 12 continuam 12; o de mais de RECIBO_DIAS sai;
   B. o servidor caiu DEPOIS de reservar os códigos e ANTES de guardar (2 caixas num cadastro): o mesmo envio de novo GUARDA com os
      mesmos códigos (o estoque uma vez só, as 2 etiquetas na fila); de novo: nada muda; o envio com outra quantidade de caixas: recusa;
   C. o servidor caiu DEPOIS de guardar e ANTES da fila: o mesmo envio (e a consulta) completa a fila — só as que nunca entraram (a
      impressa não sai de novo); o recibo de antes desta versão (sem estágio) não mexe na fila; (Codex #1244) cadastrou e DESFEZ (↩️):
      o mesmo envio de novo NÃO refaz (o estoque que ele tirou não volta) e a consulta diz `desfeita` — o recibo sem estágio também;
   D. o mesmo envio em curso: 409 "ainda gravando" e a consulta diz `andamento`; a consulta de quem não chegou: `nenhum`;
   E. a situação da etiqueta de cada código: na fila, impressa (a baixa do notebook, pela rota), e o apagado volta sem história;
   F. o celular (cadastro-pendente-galpao.js): o envio fica guardado ANTES de ir; abrir o quadro do mesmo produto na mesma posição usa o
      MESMO envio e confere antes de oferecer um novo (feito → um novo, pra outra caixa igual de propósito — a não ser que a fila tenha
      dado erro: o mesmo, e diz; pendente e nenhum (Codex #1244: a consulta pode passar na frente do envio) → o mesmo, com o quadro como
      estava; desfeita → um novo; sem resposta → o mesmo); a resposta que não chegou é incerta (não é "nada foi cadastrado"); a tela que
      abre confere os guardados; guardado vence em DIAS dias; (13/12, Codex — revisão de 13/12, §7 item 1) SEM CONSEGUIR GUARDAR O ENVIO NO
      APARELHO, ELE NÃO VAI: `antes()` devolve false (o armazenamento recusou, gravou e não ficou, ou não existe) e não fica com o envio. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-cxm-retomada-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const LPN = require('../lib/galpao-lpn');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const RE = require('../lib/checkout/rotas-enderecos');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
const ARQ = process.env.GALPAO_LPN_FILE;
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 10, a: 39, p: 29.5 };

(async () => {
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-11T15:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const dir = path.join(tmp, 'girassol');
  const h = R.criar({
    prefixo: '/girassol', json, readBody: async (req) => req.corpo,
    validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
    marca: Object.assign({}, marca, { NOME: 'GIRASSOL', PREFIXO: '/girassol' }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async (sku, loc) => ({ ok: true, sku, localizacao: loc }),
    blingGet: async () => ({ ok: false, status: 404 }), blingEsperaMs: 300, refEsperaMs: 300,
    agora: () => (relogio += 1000), empresaId: 'girassol', empresaNome: 'GIRASSOL', vizinha: () => null,
    ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), souAdmin: (n) => n === 'chefe',
  });
  V._limpar();
  const pedir = async (method, rota, corpo) => { const res = { writeHead(st) { this.st = st; }, end() {} }; await h({ headers: { cookie: 'u=lucas' }, corpo }, res, new URL('http://x/girassol' + rota), method); return res; };
  const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const nova = (corpo) => pedir('POST', '/localizacao-caixa-nova', corpo);
  const consulta = (pid) => pedir('GET', '/localizacao-caixa-pedido?pedido=' + encodeURIComponent(pid));
  const qtd = (end, sku) => { const x = (est.doEndereco(end).itens || []).find((i) => i.sku === sku); return x ? x.qtd : 0; };
  const naFila = () => LPN.fila().itens.map((x) => x.codigo);
  const ultimo = () => LPN.listar().ultimo;

  /* ═══ A — o recibo dura (era só os últimos 200) ═══ */
  let r = await nova({ codigo: 'A-01-01-01', pedido: 'p-orig-01', conteudo: { sku: 'G1', pecas: 12, medida: M1 } });
  assert.deepStrictEqual([r.st, qtd('A-01-01-01', 'G1')], [200, 12], JSON.stringify(r.corpo).slice(0, 200));
  const orig = r.corpo.nova;
  for (let i = 0; i < 205; i++) LPN.gerar({ quantas: 1, quem: 'outro', pedido: 'p-outro-' + String(i).padStart(3, '0'), agora: relogio });
  const ult = ultimo();
  r = await nova({ codigo: 'A-01-01-01', pedido: 'p-orig-01', conteudo: { sku: 'G1', pecas: 12, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.nova, ultimo(), qtd('A-01-01-01', 'G1')], [200, true, orig, ult, 12], 'depois de 205 outros cadastros, o mesmo envio: a MESMA caixa — 12 continuam 12');
  { const t0 = Date.parse('2026-11-01T12:00:00Z');
    LPN.gerar({ quantas: 1, pedido: 'p-velho-01', agora: t0 }); LPN.gerar({ quantas: 1, pedido: 'p-meio-01', agora: t0 + 2 * 864e5 });
    LPN.gerar({ quantas: 1, pedido: 'p-hoje-01', agora: t0 + (LPN.RECIBO_DIAS + 1) * 864e5 });
    assert.deepStrictEqual([LPN.doPedido('p-velho-01').codigo, !!LPN.doPedido('p-meio-01').codigo, !!LPN.doPedido('p-hoje-01').codigo], [null, true, true], 'o recibo de mais de RECIBO_DIAS sai; o de menos fica');
    assert.ok(LPN.RECIBO_DIAS >= 30 && LPN.MAX_PEDIDOS >= 5000, 'o recibo dura mais do que o celular guarda o envio'); }

  /* ═══ B — caiu depois de reservar e antes de guardar ═══ */
  { const g = LPN.gerar({ quantas: 2, quem: 'lucas', pedido: 'p-queda-a', agora: relogio });
    assert.deepStrictEqual([LPN.doPedido('p-queda-a').estagio, qtd('A-01-01-02', 'G2'), naFila().filter((c) => g.codigos.includes(c))], ['reservado', 0, []], 'a queda: os códigos reservados, nada guardado');
    let c = await consulta('p-queda-a');
    assert.deepStrictEqual([c.st, c.corpo.estado, c.corpo.novas], [200, 'pendente', g.codigos], 'a consulta: pela metade');
    const u0 = ultimo();
    r = await nova({ codigo: 'A-01-01-02', pedido: 'p-queda-a', conteudo: { sku: 'G2', pecas: 12, medida: M1 }, quantas: 2 });
    assert.deepStrictEqual([r.st, r.corpo.novas, ultimo(), qtd('A-01-01-02', 'G2'), g.codigos.every((x) => naFila().includes(x)), LPN.doPedido('p-queda-a').estagio],
      [200, g.codigos, u0, 24, true, 'pronto'], 'o mesmo envio de novo: guarda com os MESMOS códigos (2 caixas de 12 = 24, uma vez) e as 2 na fila: ' + JSON.stringify(r.corpo).slice(0, 200));
    const filaAntes = naFila().length;
    r = await nova({ codigo: 'A-01-01-02', pedido: 'p-queda-a', conteudo: { sku: 'G2', pecas: 12, medida: M1 }, quantas: 2 });
    assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.novas, qtd('A-01-01-02', 'G2'), naFila().length], [200, true, g.codigos, 24, filaAntes], 'de novo: nada muda');
    c = await consulta('p-queda-a');
    assert.deepStrictEqual([c.corpo.estado, c.corpo.novas], ['feito', g.codigos]);
    /* o mesmo envio com OUTRA quantidade de caixas: recusa (os códigos reservados eram pra 1) — nada guardado */
    LPN.gerar({ quantas: 1, quem: 'lucas', pedido: 'p-queda-a2', agora: relogio });
    r = await nova({ codigo: 'A-01-02-01', pedido: 'p-queda-a2', conteudo: { sku: 'G3', pecas: 6, medida: M1 }, quantas: 2 });
    assert.deepStrictEqual([r.st, r.corpo.mudou, qtd('A-01-02-01', 'G3')], [409, true, 0], 'outra quantidade de caixas: recusa, nada guardado'); }

  /* ═══ C — caiu depois de guardar e antes da fila ═══ */
  { r = await nova({ codigo: 'A-01-02-02', pedido: 'p-queda-b', conteudo: { sku: 'G4', pecas: 10, medida: M1 }, quantas: 3 });
    assert.strictEqual(r.st, 200, JSON.stringify(r.corpo).slice(0, 200));
    const cods = r.corpo.novas;
    /* o disco como estaria se o servidor caísse logo depois de guardar: o recibo `guardado`, nada na fila; a 1ª já tinha saído
       impressa por outro caminho (a história dela fica). (Na consulta, abaixo, o `reservado` com a caixa guardada: completa igual) */
    const d = readJson(ARQ); const n = (cd) => Number(cd.slice(4));
    d.fila = d.fila.filter((x) => !cods.map(n).includes(x.numero)); d.pedidos.find((x) => x.id === 'p-queda-b').estagio = 'guardado';
    for (const cd of cods.slice(1)) delete d.impressao[n(cd)];
    d.impressao[n(cods[0])] = { estado: 'impressa', em: '2026-12-11T15:00:00.000Z' };
    fs.writeFileSync(ARQ, JSON.stringify(d));
    const q = qtd('A-01-02-02', 'G4');
    r = await nova({ codigo: 'A-01-02-02', pedido: 'p-queda-b', conteudo: { sku: 'G4', pecas: 10, medida: M1 }, quantas: 3 });
    assert.deepStrictEqual([r.st, r.corpo.repetido, qtd('A-01-02-02', 'G4'), cods.map((cd) => naFila().includes(cd)), LPN.doPedido('p-queda-b').estagio],
      [200, true, q, [false, true, true], 'pronto'], 'o mesmo envio: completa a fila — só as que nunca entraram (a impressa não sai de novo); o estoque não muda');
    const it = LPN.fila().itens.find((x) => x.codigo === cods[1]);
    assert.deepStrictEqual([it.sku, it.pecas, it.medida, it.endereco, it.empresa], ['G4', 10, M1, 'A-01-02-02', 'girassol'], 'com o que a caixa tem');
    /* pela CONSULTA também (o celular que abre a tela) */
    const d2 = readJson(ARQ); d2.fila = d2.fila.filter((x) => x.numero !== n(cods[2])); delete d2.impressao[n(cods[2])]; d2.pedidos.find((x) => x.id === 'p-queda-b').estagio = 'reservado'; fs.writeFileSync(ARQ, JSON.stringify(d2));
    const c = await consulta('p-queda-b');
    assert.deepStrictEqual([c.corpo.estado, naFila().includes(cods[2]), LPN.doPedido('p-queda-b').estagio], ['feito', true, 'pronto'], 'a consulta completa a fila');
    /* o recibo de ANTES desta versão (sem estágio): a fila fica como está (a etiqueta dele pode já ter saído) */
    const d3 = readJson(ARQ); d3.fila = d3.fila.filter((x) => x.numero !== n(cods[2])); delete d3.impressao[n(cods[2])]; delete d3.pedidos.find((x) => x.id === 'p-queda-b').estagio; fs.writeFileSync(ARQ, JSON.stringify(d3));
    r = await nova({ codigo: 'A-01-02-02', pedido: 'p-queda-b', conteudo: { sku: 'G4', pecas: 10, medida: M1 }, quantas: 3 });
    assert.deepStrictEqual([r.st, r.corpo.repetido, naFila().includes(cods[2])], [200, true, false], 'o recibo antigo: a mesma caixa, sem mexer na fila'); }
  /* (Codex #1244) a fila que não deu ao cadastrar: o recibo fica `guardado` (não `reservado`) — a consulta completa a fila */
  { const pnf = LPN.porNaFila; LPN.porNaFila = () => ({ ok: false, erro: 'disco cheio' });
    try { r = await nova({ codigo: 'A-01-01-02', pedido: 'p-sem-fila', conteudo: { sku: 'G6', pecas: 3, medida: M1 } }); } finally { LPN.porNaFila = pnf; }
    assert.deepStrictEqual([r.st, /disco cheio/.test(r.corpo.fila_erro), LPN.doPedido('p-sem-fila').estagio, naFila().includes(r.corpo.nova)], [200, true, 'guardado', false], 'guardou, a fila não: guardado');
    const c = await consulta('p-sem-fila');
    assert.deepStrictEqual([c.corpo.estado, c.corpo.fila_erro, naFila().includes(r.corpo.nova), LPN.doPedido('p-sem-fila').estagio], ['feito', undefined, true, 'pronto'], 'a consulta completa a fila'); }
  /* (Codex #1244) CADASTROU 12, DESFEZ (↩️ — a caixa volta a ser só o número) e o mesmo envio chegou de novo: NÃO refaz — antes, voltavam
     12 peças que o estoquista tinha tirado de propósito. A consulta diz `desfeita` (o celular libera um envio novo) */
  { r = await nova({ codigo: 'A-01-01-01', pedido: 'p-desfaz', conteudo: { sku: 'G7', pecas: 12, medida: M1 } });
    assert.deepStrictEqual([r.st, qtd('A-01-01-01', 'G7'), LPN.doPedido('p-desfaz').estagio], [200, 12, 'pronto'], JSON.stringify(r.corpo).slice(0, 200));
    const cod = r.corpo.nova, lanc = await pedir('GET', '/localizacao-desfazer');
    const dz = await pedir('POST', '/localizacao-desfazer', { id: lanc.corpo.ultimo.id });
    assert.deepStrictEqual([dz.st, qtd('A-01-01-01', 'G7'), est.verCaixa(cod).caixa.em_branco], [200, 0, true], 'desfeito: 0, e a caixa em branco ' + JSON.stringify(dz.corpo).slice(0, 200));
    const u0 = ultimo();
    r = await nova({ codigo: 'A-01-01-01', pedido: 'p-desfaz', conteudo: { sku: 'G7', pecas: 12, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.desfeita, r.corpo.em_andamento, qtd('A-01-01-01', 'G7'), ultimo()], [409, true, undefined, 0, u0], 'o mesmo envio de novo: NÃO refaz (12 não voltam)');
    assert.deepStrictEqual([(await consulta('p-desfaz')).corpo.estado, qtd('A-01-01-01', 'G7')], ['desfeita', 0], 'a consulta: desfeita');
    /* o recibo de antes desta versão (sem estágio) com a caixa em branco: também não refaz (não dá pra saber se foi desfeita) */
    const g = LPN.gerar({ quantas: 1, quem: 'lucas', pedido: 'p-legado', agora: relogio });
    const dl = readJson(ARQ); delete dl.pedidos.find((x) => x.id === 'p-legado').estagio; fs.writeFileSync(ARQ, JSON.stringify(dl));
    r = await nova({ codigo: 'A-01-01-01', pedido: 'p-legado', conteudo: { sku: 'G8', pecas: 5, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.desfeita, qtd('A-01-01-01', 'G8'), (await consulta('p-legado')).corpo.estado, est.verCaixa(g.codigos[0]).caixa.em_branco], [409, true, 0, 'desfeita', true], 'sem estágio: não refaz'); }

  /* ═══ D — em curso; e quem não chegou ═══ */
  { assert.strictEqual(LPN.comecarPedido('p-curso-1'), true);
    assert.strictEqual(LPN.comecarPedido('p-curso-1'), false, 'o mesmo envio, um por vez');
    const u0 = ultimo();
    r = await nova({ codigo: 'A-01-01-01', pedido: 'p-curso-1', conteudo: { sku: 'G9', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.em_andamento, ultimo(), qtd('A-01-01-01', 'G9')], [409, true, u0, 0], 'em curso: ainda gravando, nada novo');
    assert.strictEqual((await consulta('p-curso-1')).corpo.estado, 'andamento');
    LPN.terminarPedido('p-curso-1');
    assert.deepStrictEqual([(await consulta('p-curso-1')).corpo.estado, (await consulta('p-nunca-chegou')).corpo.estado, (await consulta('')).corpo.estado], ['nenhum', 'nenhum', 'nenhum'], 'o que não chegou: nenhum');
    /* o envio que o servidor recusou: os números voltam e a consulta diz nenhum (pode cadastrar de novo) */
    r = await nova({ codigo: 'Q-99-99-99', pedido: 'p-recusado', conteudo: { sku: 'G9', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, (await consulta('p-recusado')).corpo.estado], [400, 'nenhum']);
    r = await nova({ codigo: 'A-01-01-01', pedido: 'p-recusado-2', conteudo: { sku: 'G9', pecas: 1, medida: M1 } });
    assert.deepStrictEqual([r.st, (await consulta('p-recusado-2')).corpo.estado, LPN.pedidoEmCurso('p-recusado-2')], [400, 'nenhum', false], 'recusado pelo guardar: nenhum, e não fica em curso'); }

  /* ═══ E — a situação da etiqueta ═══ */
  { const g = LPN.gerar({ quantas: 2, quem: 'lucas' }).codigos;
    assert.deepStrictEqual([LPN.etiqueta(g[0]).estado, LPN.etiqueta('x').ok], [null, false], 'sem situação: nunca entrou na fila');
    LPN.porNaFila({ codigo: g[0], sku: 'E1', agora: Date.parse('2026-12-11T16:00:00Z') }); LPN.porNaFila({ codigo: g[1], sku: 'E2' });
    assert.deepStrictEqual(LPN.etiqueta(g[0]), { ok: true, estado: 'fila', em: '2026-12-11T16:00:00.000Z' });
    LPN.tirarDaFila({ codigos: [g[1]] });
    assert.strictEqual(LPN.etiqueta(g[1]).estado, 'fila', 'tirada sem ser impressa (a caixa apagada): não vira impressa');
    const criar = RE.criar({ prefixo: '/girassol', marca, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => Date.parse('2026-12-11T16:05:00Z') });
    const res = { writeHead() {}, end() {} };
    await criar({ headers: { cookie: 'joao' }, corpo: { codigos: [g[0]] } }, res, new URL('http://x/girassol/enderecos-lpn-impressas'), 'POST');
    assert.deepStrictEqual([res.st, LPN.etiqueta(g[0])], [200, { ok: true, estado: 'impressa', em: '2026-12-11T16:05:00.000Z' }], 'a baixa do notebook: impressa');
    assert.deepStrictEqual([LPN.apagar({ codigo: g[1] }), LPN.etiqueta(g[1]).estado], [{ ok: true, apagadas: [g[1]], em_uso: [], anuladas: [g[1]] }, 'fila'], 'apagada depois da fila (pode ter saído): o número não volta, e a história fica (item 5)');
    const c = LPN.gerar({ quantas: 1, quem: 'lucas', cadastro: true }).codigos[0];
    assert.deepStrictEqual([LPN.apagar({ codigo: c }).anuladas, LPN.etiqueta(c).estado, LPN.gerar({ quantas: 1, cadastro: true }).codigos[0], LPN.etiqueta(c).estado], [[], null, c, null], 'o que volta nunca teve história (nunca entrou na fila)');
    LPN.porNaFila({ codigo: c, sku: 'E3' }); LPN.tirarDaFila({ codigos: [c], impressas: true });
    assert.deepStrictEqual([LPN.apagar({ codigo: c }).anuladas, LPN.etiqueta(c).estado], [[c], 'impressa'], 'a do cadastro já impressa (fora da fila): anulada, com a história'); }

  /* ═══ F — o celular: cadastro-pendente-galpao.js ═══ */
  { const loja = {}; let respostas = {}; const chamadas = [];
    global.localStorage = { getItem: (k) => (k in loja ? loja[k] : null), setItem: (k, v) => { loja[k] = String(v); } };
    global.api = async (u) => { chamadas.push(u); const pid = /pedido=([^&]+)/.exec(u)[1]; const x = respostas[pid]; if (x instanceof Error) throw x; return x; };
    delete require.cache[require.resolve('../lib/checkout/painel/cadastro-pendente-galpao')];
    const P = require('../lib/checkout/painel/cadastro-pendente-galpao');
    const esperar = () => new Promise((ok) => setImmediate(ok));
    const ch = P.chave('g1', 'good');
    assert.strictEqual(ch, 'G1|good', '(Codex #1244) a chave é o produto e a dona — não a posição aberta (o destino pode ser outro)');
    const p0 = P.abrir(ch, () => { throw new Error('sem guardado: não consulta'); });
    assert.ok(/^cx[a-z0-9]{8,}$/.test(p0) && chamadas.length === 0, 'sem envio guardado: um novo, sem consultar');
    /* ANTES de ir, fica guardado — fechar e abrir de novo usa o MESMO */
    P.antes({ pedido: p0, chave: ch, rotulo: 'G1 em A-01-01-01', empresa: 'good', campos: { pecas: 12, quantas: 1, pos: 'A-01-01-01', medida: M1 } });
    assert.deepStrictEqual(P.lista().map((x) => [x.pedido, x.chave, x.empresa]), [[p0, ch, 'good']]);
    let visto = null;
    respostas[p0] = { ok: true, estado: 'andamento' };
    assert.strictEqual(P.abrir(ch, (o) => { visto = o; }), p0, 'abriu de novo o mesmo produto na mesma posição: o MESMO envio');
    await esperar(); await esperar();
    assert.ok(chamadas[0] === '/localizacao-caixa-pedido?pedido=' + p0 + '&empresa=good' && visto.pedido === p0 && /ainda está sendo gravado/.test(visto.texto), 'consultou (na dona) e segue com o mesmo: ' + JSON.stringify(visto));
    respostas[p0] = new Error('sem rede');
    P.abrir(ch, (o) => { visto = o; }); await esperar(); await esperar();
    assert.ok(visto.pedido === p0 && /não deu pra conferir/.test(visto.texto) && P.lista().length === 1, 'sem resposta na consulta: o mesmo, guardado');
    respostas[p0] = { ok: true, estado: 'pendente', nova: 'CXM-000009', novas: ['CXM-000009'] };
    P.abrir(ch, (o) => { visto = o; }); await esperar(); await esperar();
    assert.deepStrictEqual([visto.pedido, visto.campos, /pela metade/.test(visto.texto), P.lista().length], [p0, { pecas: 12, quantas: 1, pos: 'A-01-01-01', medida: M1 }, true, 1], 'pela metade: o mesmo, com o quadro como estava');
    respostas[p0] = { ok: true, estado: 'feito', nova: 'CXM-000009', novas: ['CXM-000009'] };
    P.abrir(ch, (o) => { visto = o; }); await esperar(); await esperar();
    assert.ok(visto.pedido !== p0 && /^cx/.test(visto.pedido) && /foi gravado: CXM-000009/.test(visto.texto) && /OUTRA caixa igual/.test(visto.texto) && P.lista().length === 0, 'feito: diz qual, e libera um envio NOVO (outra caixa igual de propósito)');
    /* 14/12 (revisão do Codex de 14/12, R05) NA HORA DE ENVIAR: `antes` lê o aparelho de novo — o envio guardado deste produto que não
       é o do quadro (o de outra aba; o que a abertura não leu) aparece; o do próprio quadro, outro produto ou outra tela, não */
    { P.antes({ pedido: 'cxabaA00001', chave: ch, rotulo: 'G1 (aba A)', campos: { pecas: 12 } });
      const B = (x) => P.antes(Object.assign({ pedido: 'cxabaB00001', chave: ch, rotulo: 'G1 (aba B)' }, x)), la = () => JSON.parse(loja.cxm_pendentes).map((x) => x.pedido);
      assert.deepStrictEqual([B(), la(), B({ pedido: 'cxabaA00001' }), B({ chave: P.chave('G9', 'good') })], ['conflito', ['cxabaA00001'], true, true], 'o de outra aba é conflito (e fica); o do próprio quadro e o de outro produto, não');
      P.fim('cxabaB00001'); assert.strictEqual(B({ chave: P.chave('g1', '') }), true, 'o de outra dona, não'); P.fim('cxabaB00001');
      global.MOD = '/outra-tela'; assert.strictEqual(B(), true, 'o de outra tela (o mesmo endereço) não'); P.fim('cxabaB00001'); delete global.MOD;
      /* 25/12 (Codex A005) a leitura que FALHA na hora de enviar não é "não tem": não vai, e o da outra aba fica */
      { const g = global.localStorage.getItem;
        for (const [nome, f] of [['falhou', () => { throw new Error('ilegível'); }], ['veio quebrada', () => '{ quebr'], ['não é lista', () => '{}']]) {
          let vez = 0; global.localStorage.getItem = (k) => (++vez === 1 ? f() : g(k));   /* (só a 1ª leitura do clique) */
          const r1 = B(); global.localStorage.getItem = g;
          assert.deepStrictEqual([r1, la()], [false, ['cxabaA00001']], '⚠️ a leitura ' + nome + ' uma vez: nada vai, e o envio da outra aba continua lá');
        }
        assert.strictEqual(B(), 'conflito', 'tocou de novo, leu: confere o da outra aba');
        /* o `fim` sem conseguir ler não grava a lista desta tela por cima da que ele não viu */
        loja.cxm_pendentes = JSON.stringify(JSON.parse(loja.cxm_pendentes).concat({ pedido: 'cxabaC00001', chave: 'G7|good', v: 2, mod: '', rotulo: 'G7 (aba C)', em: Date.now() }));
        global.localStorage.getItem = () => { throw new Error('ilegível'); }; P.fim('cxnaovista1'); global.localStorage.getItem = g;
        assert.deepStrictEqual(la(), ['cxabaA00001', 'cxabaC00001'], '⚠️ o que a outra aba guardou não é apagado por quem não leu'); P.fim('cxabaC00001');
        /* leu pra conferir, mas não conseguiu ler de volta o que gravou: não é "guardado" */
        { let vez = 0; global.localStorage.getItem = (k) => { if (++vez > 1) throw new Error('ilegível'); return g(k); };
          assert.strictEqual(B({ chave: P.chave('G8', '') }), false, 'sem reler o que gravou: não vai'); global.localStorage.getItem = g; loja.cxm_pendentes = JSON.stringify(JSON.parse(loja.cxm_pendentes).filter((x) => x.pedido === 'cxabaA00001')); P.fim('cxabaB00001'); } }
      /* a tranca entre as abas: com ela no navegador, a conferência e o guardar correm dentro; sem ela (ou recusada), direto */
      { const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), por = (locks) => Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true }), reg = [];
        por({ request: async (n, f) => { reg.push(n + ' entrou'); const t0 = Date.now(); await f(); reg.push(Date.now() - t0 >= 300 ? 'soltou depois' : 'soltou já'); } });
        assert.deepStrictEqual([await P.trancado(() => { reg.push('antes'); return B(); }), reg.slice()], ['conflito', ['cxm_pendentes entrou', 'antes']], 'a resposta não espera a tranca soltar');
        await new Promise((r) => setTimeout(r, 600)); assert.deepStrictEqual(reg.slice(2), ['soltou depois'], '⚠️ a tranca segura até a gravação aparecer nas outras abas (Chrome: uns ms)');
        /* (Codex no #1781) DUAS ABAS JUNTAS, a 1ª respondida em 10 ms (antes de a tranca soltar): a 2ª, na fila, ainda vê o envio dela */
        { let fila = Promise.resolve(); por({ request: (n, f) => { const r = fila.then(() => f()); fila = r.catch(() => {}); return r; } });
          const outra = () => { delete require.cache[ondeP]; const m = require(ondeP); return m; }, ondeP = require.resolve('../lib/checkout/painel/cadastro-pendente-galpao.js'), guardaP = require.cache[ondeP];
          const a1 = outra(), a2 = outra(); require.cache[ondeP] = guardaP;
          const vai = (m, pid) => m.trancado(() => m.antes({ pedido: pid, chave: P.chave('G6', ''), rotulo: 'G6' })), r1 = vai(a1, 'cxjunta0001'), r2 = vai(a2, 'cxjunta0002');
          assert.strictEqual(await r1, true); await new Promise((r) => setTimeout(r, 10));
          a1.fim('cxjunta0001'); assert.deepStrictEqual([a1.lista().some((x) => x.pedido === 'cxjunta0001'), la().includes('cxjunta0001')], [false, true], 'pra 1ª já saiu; no aparelho, espera a vez');
          assert.strictEqual(await r2, 'conflito', '⚠️ a 2ª confere o da 1ª — não vira outra caixa');
          await fila; assert.ok(!la().includes('cxjunta0001'), 'na vez dela, saiu');
          assert.strictEqual(await vai(a2, 'cxjunta0002'), true, 'depois de conferir: de propósito, pode');
          a2.fim('cxjunta0002'); assert.strictEqual(a2.antes({ pedido: 'cxjunta0002', chave: P.chave('G6', ''), rotulo: 'G6' }), true); await fila; assert.ok(la().includes('cxjunta0002'), 'mandado de novo enquanto a saída esperava: fica');
          a2.fim('cxjunta0002'); await fila; }
        por({ request: () => Promise.reject(new Error('recusada')) }); assert.strictEqual(await P.trancado(() => B()), 'conflito');
        por(undefined); assert.strictEqual(await P.trancado(() => B()), 'conflito');
        if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator; }
      /* a TELA RECARREGADA (a memória dela vazia) que abre o quadro sem ler o aparelho (a leitura falhou só naquela hora): um envio
         novo — e na hora de enviar o de antes aparece */
      delete require.cache[require.resolve('../lib/checkout/painel/cadastro-pendente-galpao')];
      const P2 = require('../lib/checkout/painel/cadastro-pendente-galpao');
      const gi = global.localStorage.getItem; global.localStorage.getItem = () => { throw new Error('ilegível'); };
      const pIleg = P2.abrir(ch, () => { throw new Error('não leu: não consulta'); });
      global.localStorage.getItem = gi;
      assert.deepStrictEqual([pIleg !== 'cxabaA00001', P2.antes({ pedido: pIleg, chave: ch, rotulo: 'G1' })], [true, 'conflito'], 'abriu sem ler: na hora de enviar, o de antes aparece');
      P.fim('cxabaA00001'); }
    /* (Codex #1244) nenhum: o MESMO — a consulta pode chegar antes do envio (ele ainda subindo); um envio que nunca chegou, mandado de
       novo, cria uma caixa só */
    P.antes({ pedido: 'cxnenhum0001', chave: ch, rotulo: 'G1 em A-01-01-01', campos: { pecas: 6 } }); respostas.cxnenhum0001 = { ok: true, estado: 'nenhum' };
    assert.strictEqual(P.abrir(ch, (o) => { visto = o; }), 'cxnenhum0001'); await esperar(); await esperar();
    assert.deepStrictEqual([visto.pedido, visto.campos, /não chegou ao servidor \(ou ainda está chegando\)/.test(visto.texto), P.lista().map((x) => x.pedido)], ['cxnenhum0001', { pecas: 6 }, true, ['cxnenhum0001']], 'nenhum: o mesmo, com o quadro como estava');
    /* (Codex #1244) feito, mas a etiqueta não entrou na fila: diz, e fica o MESMO (Cadastrar tenta a fila de novo) */
    respostas.cxnenhum0001 = { ok: true, estado: 'feito', nova: 'CXM-000011', novas: ['CXM-000011'], fila_erro: 'CXM-000011: disco cheio' };
    P.abrir(ch, (o) => { visto = o; }); await esperar(); await esperar();
    assert.deepStrictEqual([visto.pedido, /foi gravado \(CXM-000011\), mas a etiqueta NÃO entrou na fila do notebook \(CXM-000011: disco cheio\) — avise o admin/.test(visto.texto), visto.tipo, P.lista().length], ['cxnenhum0001', true, 'erro', 1], 'feito sem a fila: o mesmo, e diz ' + visto.texto);
    /* (Codex #1244) desfeita: um novo */
    respostas.cxnenhum0001 = { ok: true, estado: 'desfeita', nova: 'CXM-000011', novas: ['CXM-000011'] };
    P.abrir(ch, (o) => { visto = o; }); await esperar(); await esperar();
    assert.ok(visto.pedido !== 'cxnenhum0001' && /foi gravado e depois desfeito — se a caixa está aqui, cadastre/.test(visto.texto) && P.lista().length === 0, 'desfeita: um novo');
    /* a resposta que não chegou é incerta; o servidor que disse não, não */
    assert.deepStrictEqual([P.incerto({ semRede: true }), P.incerto(new Error('x')), P.incerto({ resposta: { ok: false, em_andamento: true } }), P.incerto({ resposta: { ok: false, erro: 'kit' } }), P.incerto({ resposta: null }),
      P.incerto({ status: 400, resposta: { ok: false, erro: 'kit' } }), P.incerto({ status: 409, resposta: { ok: false, desfeita: true } }), P.incerto({ status: 500, resposta: { ok: false, erro: 'não consegui ler o cadastro das caixas master' } }), P.incerto({ status: 503, resposta: { ok: false } })],
      [true, true, true, false, true, false, false, true, true], '(Codex #1244) o 5xx não sabe se o de antes gravou: incerto');
    /* a tela abriu: confere os guardados — o feito sai (avisa), o pela metade e o que não chegou ficam (avisam — Codex #1244: o nenhum
       é o mesmo envio), o feito sem a fila fica (avisa), o desfeito sai (avisa), o em andamento fica calado */
    const outra = P.chave('G2', '');
    for (const [pid, chv, est, x] of [['cxfeito0001', ch, 'feito'], ['cxnada00001', outra, 'nenhum'], ['cxmeio00001', P.chave('X', ''), 'pendente'], ['cxandando01', P.chave('Y', ''), 'andamento'],
      ['cxsemfila01', P.chave('Z', ''), 'feito', { fila_erro: 'x' }], ['cxdesfez001', P.chave('W', ''), 'desfeita']]) {
      P.antes({ pedido: pid, chave: chv, rotulo: pid }); respostas[pid] = Object.assign({ ok: true, estado: est, nova: 'CXM-000010' }, x || {});
    }
    const avisos = []; await P.conferirTodos((t, tipo) => avisos.push([tipo, t]));
    assert.deepStrictEqual([avisos.map((a) => a[0]), P.lista().map((x) => x.pedido).sort()], [['ok', 'erro', 'erro', 'erro', 'erro'], ['cxandando01', 'cxmeio00001', 'cxnada00001', 'cxsemfila01']], 'avisos: ' + JSON.stringify(avisos));
    assert.deepStrictEqual([/^✅ .*cxfeito0001/, /^⚠️ o cadastro de cxnada00001 ficou sem resposta e não chegou ao servidor — .*vale o mesmo envio/, /^⚠️ o cadastro de cxmeio00001 ficou pela metade/,
      /^⚠️ o cadastro de cxsemfila01 foi gravado \(CXM-000010\), mas a etiqueta NÃO entrou na fila do notebook \(x\) — avise o admin; abrir a posição e tocar 🔖 tenta a fila de novo$/,
      /^⚠️ o cadastro de cxdesfez001 que tinha ficado sem resposta foi gravado e depois desfeito/].map((re, i) => re.test(avisos[i][1])), [true, true, true, true, true], JSON.stringify(avisos));
    /* guardado vence em DIAS dias; a mesma chave fica só com o envio mais novo */
    const l = JSON.parse(loja.cxm_pendentes); l.find((x) => x.pedido === 'cxandando01').em = Date.now() - (P.DIAS + 1) * 864e5; loja.cxm_pendentes = JSON.stringify(l);
    assert.deepStrictEqual(P.lista().map((x) => x.pedido).sort(), ['cxmeio00001', 'cxnada00001', 'cxsemfila01'], 'o de mais de DIAS dias sai');
    /* (25/12, Codex A005) a mesma chave: o de OUTRA tentativa não é trocado — é conflito, até ele se resolver */
    assert.deepStrictEqual([P.antes({ pedido: 'cxnovo00001', chave: P.chave('X', ''), rotulo: 'x' }), P.lista().map((x) => x.pedido).sort()], ['conflito', ['cxmeio00001', 'cxnada00001', 'cxsemfila01']], 'o envio de antes fica');
    P.fim('cxmeio00001'); assert.strictEqual(P.antes({ pedido: 'cxnovo00001', chave: P.chave('X', ''), rotulo: 'x' }), true);
    assert.deepStrictEqual(P.lista().map((x) => x.pedido).sort(), ['cxnada00001', 'cxnovo00001', 'cxsemfila01'], 'a mesma chave: resolvido o de antes, só o novo');
    for (const pid of ['cxnovo00001', 'cxnada00001', 'cxsemfila01']) P.fim(pid);
    assert.deepStrictEqual(P.lista(), []);
    /* (Codex #1244) o envio é da TELA que mandou: o Mapeamento da Girassol e o da GOOD estão no mesmo endereço e dividem o
       armazenamento — a outra tela não pergunta por ele (perguntaria à empresa errada, ouviria "desfeita" e largaria um envio gravado)
       nem mexe nele */
    global.MOD = '/girassol-backup-offline';
    P.antes({ pedido: 'cxgira00001', chave: P.chave('G1', ''), rotulo: 'G1 em A-01-01-01', campos: { pecas: 2 } });
    respostas.cxgira00001 = { ok: true, estado: 'desfeita', nova: 'CXM-000012' };
    global.MOD = '/good-checkout-offline';
    const nAntes = chamadas.length; let avGood = []; await P.conferirTodos((t) => avGood.push(t));
    const pGood = P.abrir(P.chave('G1', ''), () => { throw new Error('a GOOD não pergunta pelo envio da Girassol'); });
    P.antes({ pedido: 'cxgood00001', chave: P.chave('G1', ''), rotulo: 'G1 (GOOD)' });
    assert.deepStrictEqual([chamadas.length - nAntes, avGood, pGood !== 'cxgira00001', P.lista().map((x) => x.pedido)], [0, [], true, ['cxgood00001']], 'a tela da GOOD: nem pergunta nem larga o da Girassol');
    global.MOD = '/girassol-backup-offline';
    assert.deepStrictEqual(P.lista().map((x) => [x.pedido, x.mod]), [['cxgira00001', '/girassol-backup-offline']], 'a da Girassol continua com o dela (a mesma chave da GOOD não apagou)');
    respostas.cxgira00001 = { ok: true, estado: 'pendente', nova: 'CXM-000012' };
    assert.strictEqual(P.abrir(P.chave('G1', ''), () => {}), 'cxgira00001', 'de volta na Girassol: o mesmo envio');
    P.fim('cxgira00001'); global.MOD = '/good-checkout-offline'; P.fim('cxgood00001'); delete global.MOD;
    /* (Codex #1244) o armazenamento que NÃO grava (cheio) e tinha uma lista de antes: vale a memória da tela, nunca a de antes */
    loja.cxm_pendentes = JSON.stringify([{ pedido: 'cxdeantes01', chave: P.chave('Q', ''), v: 2, mod: '', rotulo: 'Q em B', em: Date.now() }]);
    assert.deepStrictEqual(P.lista().map((x) => x.pedido), ['cxdeantes01']);
    global.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    P.fim('cxdeantes01');
    assert.deepStrictEqual([P.lista(), JSON.parse(loja.cxm_pendentes).length], [[], 1], 'o armazenamento cheio: o que saiu na memória não volta do que ficou lá de antes');
    global.localStorage.setItem = (k, v) => { loja[k] = String(v); };
    assert.strictEqual(P.antes({ pedido: 'cxdepois001', chave: P.chave('Q', ''), rotulo: 'Q em B' }), true, '(25/12) nem vira conflito com ele mesmo já resolvido'); P.fim('cxdepois001');
    loja.cxm_pendentes = JSON.stringify([{ pedido: 'cxdeantes01', chave: P.chave('Q', ''), v: 2, mod: '', rotulo: 'Q em B', em: Date.now() }]); global.localStorage.setItem = () => { throw new Error('QuotaExceededError'); }; P.fim('cxdeantes01');
    /* (13/12, Codex — revisão de 13/12, §7 item 1: "Armazenamento indisponível, resposta perdida e recarga juntos voltaram a produzir
       12 → 24. Se não conseguir salvar o recibo […] suspender o envio e avisar") SEM CONSEGUIR GUARDAR, O ENVIO NÃO VAI: `antes()`
       devolve false e não fica com ele nem na memória (antes: ficava só na memória da tela — a recarga o perdia, e o envio seguinte,
       com outro `pedido`, virava outra caixa). Abrir o quadro de novo é um envio novo, sem consulta (nada foi mandado) */
    { const nCh = chamadas.length;
      const r0 = P.antes({ pedido: 'cxcheio0001', chave: P.chave('Z', ''), rotulo: 'Z em B', campos: { pecas: 12 } });
      const pZ = P.abrir(P.chave('Z', ''), () => { throw new Error('não há envio guardado: não consulta'); });
      assert.deepStrictEqual([r0, P.lista(), P.doPedido('cxcheio0001'), pZ !== 'cxcheio0001' && /^cx[a-z0-9]{8,}$/.test(pZ), chamadas.length - nCh], [false, [], null, true, 0], 'o armazenamento cheio: NÃO guardou — a tela não manda');
      assert.ok(/não conseguiu ler ou guardar o envio/.test(P.SEM_GUARDA) && /^⚠️ NADA foi enviado/.test(P.SEM_GUARDA) && /outro aparelho/.test(P.SEM_GUARDA), 'o aviso diz o que houve, que nada foi e o que fazer: ' + P.SEM_GUARDA);
      /* o que grava "sem erro" e não fica (a leitura de volta não acha), e o navegador sem armazenamento nenhum: também não */
      global.localStorage.setItem = () => {};
      assert.deepStrictEqual([P.antes({ pedido: 'cxsumiu0001', chave: P.chave('Z', ''), rotulo: 'Z em B' }), P.lista()], [false, []], 'gravou "sem erro" e não ficou: não guardou — e vale a memória da tela (o que ficou lá de antes não volta)');
      const ls = global.localStorage; delete global.localStorage;
      assert.deepStrictEqual([P.antes({ pedido: 'cxsemls0001', chave: P.chave('Z', ''), rotulo: 'Z em B' }), P.lista()], [false, []], 'sem armazenamento no navegador');
      global.localStorage = ls;
      /* o envio que JÁ estava guardado (de quando gravava), mandado de novo com o armazenamento ruim: vai — o MESMO `pedido` está lá, e é
         ele que a recarga acha (o que protege); um envio NOVO do mesmo produto, não (o que está lá é de outro `pedido`) */
      global.localStorage.setItem = (k, v) => { loja[k] = String(v); };
      assert.strictEqual(P.antes({ pedido: 'cxjaestava1', chave: P.chave('K', ''), rotulo: 'K em B', campos: { pecas: 6 } }), true);
      global.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
      assert.deepStrictEqual([P.antes({ pedido: 'cxjaestava1', chave: P.chave('K', ''), rotulo: 'K em B', campos: { pecas: 6 } }), P.lista().map((x) => x.pedido), JSON.parse(loja.cxm_pendentes).map((x) => x.pedido)],
        [true, ['cxjaestava1'], ['cxjaestava1']], 'o mesmo envio, que já estava guardado: pode ir');
      assert.deepStrictEqual([P.antes({ pedido: 'cxoutrodok1', chave: P.chave('K', ''), rotulo: 'K em B', campos: { pecas: 6 } }), P.lista().map((x) => x.pedido)], ['conflito', ['cxjaestava1']], 'outro envio do mesmo produto (25/12, Codex A005: conflito): não vai — e o de antes continua lá');
      global.localStorage.setItem = (k, v) => { loja[k] = String(v); };
      P.fim('cxjaestava1');
      /* voltou a gravar: guarda, e aí pode mandar */
      assert.deepStrictEqual([P.antes({ pedido: 'cxcheio0001', chave: P.chave('Z', ''), rotulo: 'Z em B' }), P.lista().map((x) => x.pedido), JSON.parse(loja.cxm_pendentes).map((x) => x.pedido)], [true, ['cxcheio0001'], ['cxcheio0001']], 'voltou a gravar'); }
    global.localStorage.setItem = (k, v) => { loja[k] = String(v); };
    P.fim('cxcheio0001');
    assert.deepStrictEqual([P.lista(), JSON.parse(loja.cxm_pendentes)], [[], []], 'gravou de novo');
    loja.cxm_pendentes = JSON.stringify([{ pedido: 'cxoutraaba1', chave: 'X|Y|', mod: '', rotulo: 'x', em: Date.now() }]);   /* (outra aba gravou) */
    assert.deepStrictEqual(P.lista().map((x) => x.pedido), ['cxoutraaba1'], 'gravou de novo: o armazenamento volta a valer (o que outra aba gravou aparece)');
    P.fim('cxoutraaba1');
    /* (Codex #1247) o envio guardado com a chave ANTIGA (a posição aberta|produto|dona, sem `v`): vira a nova — abrir o produto acha ele (e
       pergunta antes); mandado de novo, fica um só, na chave nova (a nova não vira outra coisa ao ler de novo) */
    loja.cxm_pendentes = JSON.stringify([{ pedido: 'cxantigo001', chave: 'C-01-01-01|G1|good', mod: '', rotulo: 'G1 em A-01-01-01', empresa: 'good', campos: { pecas: 4, pos: 'A-01-01-01' }, em: Date.now() }]);
    respostas.cxantigo001 = { ok: true, estado: 'nenhum' };
    assert.deepStrictEqual([P.lista().map((x) => x.chave), P.abrir(P.chave('G1', 'good'), (o) => { visto = o; })], [['G1|good'], 'cxantigo001'], 'a chave antiga: o MESMO envio');
    await esperar(); await esperar();
    assert.deepStrictEqual([visto.pedido, visto.campos], ['cxantigo001', { pecas: 4, pos: 'A-01-01-01' }], 'a chave antiga: consultou, o quadro como era');
    P.antes({ pedido: 'cxantigo001', chave: P.chave('G1', 'good'), rotulo: 'G1 em A-01-01-01', empresa: 'good', campos: { pecas: 4, pos: 'A-01-01-01' } });
    assert.deepStrictEqual([JSON.parse(loja.cxm_pendentes).map((x) => [x.pedido, x.chave]), P.abrir(P.chave('G1', 'good'), () => {})], [[['cxantigo001', 'G1|good']], 'cxantigo001'], 'mandado de novo: um só, na chave nova — e achado de novo');
    P.fim('cxantigo001');
    /* (Codex #1247) dois envios antigos do MESMO produto em posições diferentes: continuam dois — mandar o mais novo não descarta o mais velho */
    loja.cxm_pendentes = JSON.stringify([
      { pedido: 'cxvelho0001', chave: 'A-01-01-01|G2|good', mod: '', rotulo: 'G2 em A', empresa: 'good', campos: { pos: 'A-01-01-01' }, em: Date.now() - 1000 },
      { pedido: 'cxnovo00001', chave: 'B-01-01-01|G2|good', mod: '', rotulo: 'G2 em B', empresa: 'good', campos: { pos: 'B-01-01-01' }, em: Date.now() }]);
    respostas.cxnovo00001 = { ok: true, estado: 'andamento' };
    P.antes({ pedido: 'cxnovo00001', chave: P.chave('G2', 'good'), rotulo: 'G2 em B', empresa: 'good', campos: { pos: 'B-01-01-01' } });
    assert.deepStrictEqual([P.lista().map((x) => x.pedido), P.abrir(P.chave('G2', 'good'), () => {})], [['cxvelho0001', 'cxnovo00001'], 'cxnovo00001'], 'dois envios antigos do mesmo produto: o mais velho segue guardado');
    P.fim('cxnovo00001');
    assert.deepStrictEqual(P.lista().map((x) => x.pedido), ['cxvelho0001'], 'resolvido o novo, o velho continua achável');
    P.fim('cxvelho0001');
    /* (Codex #1247) o envio com as caixas sem código de lá (converter): vai como ERA — o quadro volta como estava em toda resposta que segue
       com o mesmo envio, o rótulo diz as de lá (o quadro aberto em outra posição não mostra elas) e o converter guardado vale pro MESMO destino */
    const CV = { caixas: 2, pecas: 3, medida: M1 };
    P.antes({ pedido: 'cxconv00001', chave: P.chave('G3', ''), rotulo: 'G3 em A-02-01-02', campos: { pecas: 4, quantas: 1, pos: 'A-02-01-02', converter: CV } });
    assert.deepStrictEqual([P.conversao('cxconv00001', 'a-02-01-02'), P.conversao('cxconv00001', 'B-01-01-01'), P.conversao('cxoutro0001', 'A-02-01-02')], [CV, null, null], 'o converter guardado: só pro mesmo destino');
    for (const [est, x] of [['pendente'], ['nenhum'], ['andamento'], ['sem resposta', new Error('sem rede')]]) {
      respostas.cxconv00001 = x || { ok: true, estado: est };
      visto = null; P.abrir(P.chave('G3', ''), (o) => { visto = o; }); await esperar(); await esperar();
      assert.deepStrictEqual([visto.pedido, visto.campos && visto.campos.converter, /\(G3 em A-02-01-02, com as 2 caixas sem código de lá\)/.test(visto.texto)], ['cxconv00001', CV, true], est + ': o quadro como era — ' + visto.texto);
    }
    P.fim('cxconv00001');
    { const els = {}, v = (id) => (els[id] ? els[id].value : undefined);
      global.document = { getElementById: (id) => (els[id] = els[id] || { value: '' }) }; global.MedidaCaixa = { preencher() {} };
      P.preencher({ pecas: 4, pos: 'A-02-01-02', converter: CV }, 'C-01-01-01');
      const r1 = [v('fNovaPos'), v('fNovaPecas'), v('fConvN')];
      P.preencher({ pecas: 4, pos: 'A-02-01-02', converter: CV }, 'a-02-01-02');
      assert.deepStrictEqual([r1, [v('fConvN'), v('fConvP')]], [['A-02-01-02', '4', undefined], ['2', '3']], 'as de lá vão pros campos das daqui só no quadro aberto LÁ (em outra posição, são de outras caixas)');
      delete global.document; delete global.MedidaCaixa; }
    delete global.localStorage; delete global.api; }

  _fim = true;
  console.log('ok — o cadastro de caixa master não duplica nem fica pela metade: o recibo dura (depois de 205 cadastros, 12 continuam 12); a queda antes de guardar retoma com os mesmos códigos, a queda depois completa a fila sem reimprimir; o mesmo envio um por vez; a situação de cada etiqueta; e o celular guarda o envio (sem conseguir guardar, não manda) e confere antes de oferecer outro');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
