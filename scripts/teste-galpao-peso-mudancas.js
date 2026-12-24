'use strict';
/* scripts/teste-galpao-peso-mudancas.js — ⚖️ A ⬇️ REPOSIÇÃO, O 🧩 JUNTAR E A 🔁 TROCA RESPEITAM O LIMITE DE PESO (24/12/2026 — passo 6h3,
   2ª parte, do docs/NORTE-ESTOQUE-INTELIGENTE.md). Com o código de produção:
   A. lib/galpao-peso-trava › contaDasSugestoes: o que ainda pode ir pra cada posição, com o que a mesma lista já mandou.
   B. as três contas (lib/galpao-reposicao, lib/galpao-juntar, lib/galpao-troca) com o limite; sem saber o peso, como antes.
   C. a reposição na rota: o peso das DUAS empresas, a bandeja, a área de defeito, e o ⬇️ fazer (que abre a caixa) com a mesma conta.
   (O 🧩 e a 🔁 na rota: scripts/teste-galpao-juntar-rota.js e scripts/teste-galpao-trocas-rota.js.) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-peso-mudancas-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const T = require('../lib/galpao-peso-trava');
const RP = require('../lib/galpao-reposicao');
const J = require('../lib/galpao-juntar');
const TR = require('../lib/galpao-troca');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
/* a unidade de cada posição: { codigo: [chave, resto] } */
const pesoDe = (tab) => (c) => (tab[c] ? { chave: tab[c][0], resto: tab[c][1], codigos: Object.keys(tab).filter((k) => tab[k][0] === tab[c][0]) } : null);

/* ═══ A — a conta de uma lista de sugestões ═══ */
{ const c = T.contaDasSugestoes(pesoDe({ 'J-01-02-01': ['J-01-02', 20], 'J-01-02-02': ['J-01-02', 20], 'A-02-02-01': ['A-02-02-01', -5] }));
  assert.deepStrictEqual([c.cabe('J-01-02-01', 'X', 3), c.cabe('J-01-02-01', 'X', null), c.cabe('A-02-01-01', 'X', 3)], [6, null, null], 'sem o peso da peça, ou sem limite: não se sabe');
  assert.deepStrictEqual([c.cabe('A-02-02-01', 'X', 3), c.cabe('A-02-02-01', 'X', null)], [0, 0], 'a que já passou: nada, nem a sem peso');
  assert.strictEqual(c.cabe('J-01-02-01', 'J-01-02-02', 3), null, 'dentro da mesma bandeja o peso não muda');
  c.entra('J-01-02-02', 'J-01-02-01', 99);
  assert.strictEqual(c.cabe('J-01-02-01', 'X', 3), 6, 'o que andou dentro dela não gasta');
  c.entra('J-01-02-02', 'X', 12);
  assert.strictEqual(c.cabe('J-01-02-01', 'X', 3), 2, 'o que foi pro outro lugar da bandeja gasta o mesmo limite');
  assert.strictEqual(T.contaDasSugestoes().cabe('A', 'B', 1), null); }

/* ═══ B1 — a reposição ═══ */
{ const caixas = (...p) => p.map((pecas, i) => ({ lpn: 'C' + (i + 1), pecas }));
  const rep = (cabe, cx) => RP.repor({ casa: { codigo: 'J-01-02-01', tem: 5, minimo: 20, alvo: 100, maximo: 300 }, demanda: 0, reserva: [{ posicao: 'B', caixas: cx || caixas(40, 40, 40) }], pesoCabe: () => cabe });
  const s = (r) => [r.motivo, r.descer.map((d) => d.lpn), r.fica, r.avisos];
  assert.deepStrictEqual(s(rep(null)), ['repor', ['C1', 'C2', 'C3'], 125, []], 'sem limite');
  assert.deepStrictEqual(s(rep(80)), ['repor', ['C1', 'C2'], 85, ['⚖️ a casa J-01-02-01 não aguenta todas as caixas que faltam: passaria do limite de peso']]);
  assert.deepStrictEqual(s(rep(39)), ['nao_cabe', [], 5, ['⚖️ a casa J-01-02-01 não aguenta mais uma caixa: passaria do limite de peso']]);
  assert.deepStrictEqual(s(rep(30, caixas(40, 30)))[1], ['C2'], 'a pesada é pulada, a mais leve desce');
  /* duas casas na mesma bandeja: 50 peças de 1 kg no total — a mais vazia primeiro */
  const casa = (sku, codigo) => ({ empresa: 'g', sku, codigo, classe: 'A', minimo: 20, alvo: 40, maximo: 300 });
  const lv = (e) => [{ endereco: e, livre: 80, master: true, pc: 40 }];
  const duas = (x) => RP.daEmpresa(Object.assign({ empresa: 'g', casas: [casa('P', 'J-01-02-01'), casa('Q', 'J-01-02-02')], itens: { 'J-01-02-01': [{ sku: 'P', qtd: 9 }], 'J-01-02-02': [{ sku: 'Q', qtd: 3 }] },
    demanda: {}, livres: { P: lv('B-1'), Q: lv('B-2') } }, x)).reposicoes.map((r) => [r.sku, r.prioridade, r.motivo, r.descer.length]);
  assert.deepStrictEqual(duas({}), [['Q', 'amarela', 'repor', 1], ['P', 'amarela', 'repor', 1]]);
  const peso = pesoDe({ 'J-01-02-01': ['J-01-02', 50], 'J-01-02-02': ['J-01-02', 50] });
  assert.deepStrictEqual(duas({ peso, kgPeca: () => 1 }), [['Q', 'amarela', 'repor', 1], ['P', null, 'nao_cabe', 0]], 'a segunda passaria do que a primeira deixou');
  assert.deepStrictEqual(duas({ peso, kgPeca: () => null }).map((r) => r[2]), ['repor', 'repor'], 'o peso que não se sabe não tira nada'); }

/* ═══ B2 — o juntar ═══ */
{ const EU = 'g', CX = { l: 40, a: 30, p: 30 }, cap = (caixas, tem) => ({ caixas, tem, fonte: 'x' });
  const solta = (qtd) => ({ empresa: EU, sku: 'LIXA', qtd, master: false, capacidade: cap(100, qtd) });
  const itens = { 'J-01-02-01': [solta(5)], 'B-1': [solta(4)], 'B-2': [solta(7)] };
  const livres = { LIXA: [{ endereco: 'B-1', livre: 4 }, { endereco: 'B-2', livre: 7 }] };
  const Z = { zona: 'mao', tipo: 'estante' }, posicoes = { 'J-01-02-01': Z, 'B-1': Z, 'B-2': Z };
  const pc = (resto, kg) => J.propor({ empresa: EU, posicoes, itens, casas: [{ empresa: EU, sku: 'LIXA', codigo: 'J-01-02-01', fixa: true, ja_esta: true }], livres, classes: {},
    peso: pesoDe({ 'J-01-02-01': ['J-01-02', resto] }), kgPeca: () => kg }).propostas.map((p) => [p.de, p.qtd, p.libera]);
  assert.deepStrictEqual(pc(1000, 2), [['B-1', 4, true], ['B-2', 7, true]]);
  assert.deepStrictEqual(pc(12, 2), [['B-1', 4, true], ['B-2', 2, false]], '12 kg = 6 peças: 4 de uma e 2 da outra');
  assert.deepStrictEqual([pc(1, 2), pc(-1, null), pc(1, null).length], [[], [], 2], 'nada cabe; a que já passou; o peso que não se sabe');
  const m = (n) => ({ empresa: EU, sku: 'DISCO', qtd: n * 10, master: true, por_caixa: 10, medida: CX, capacidade: cap(30, n) });
  const rs = (resto) => J.propor({ empresa: EU, posicoes: { 'B-1': Z, 'B-2': Z, 'B-3': Z }, itens: { 'B-1': [m(1)], 'B-2': [m(4)], 'B-3': [m(3)] }, casas: [], livres: { DISCO: [{ endereco: 'B-1', livre: 10 }, { endereco: 'B-2', livre: 40 }, { endereco: 'B-3', livre: 30 }] },
    classes: {}, peso: pesoDe({ 'B-2': ['B-2', resto] }), kgPeca: () => 2 }).propostas.map((p) => [p.de, p.para]);
  assert.deepStrictEqual([rs(80), rs(20), rs(19)], [[['B-1', 'B-2'], ['B-3', 'B-2']], [['B-1', 'B-2']], [['B-1', 'B-3'], ['B-2', 'B-3']]], 'cabem as duas; só a primeira; nenhuma — vão pra outra'); }

/* ═══ B3 — a troca: a LUM (6 × 5 kg = 30) desce de B-05-03-01, a FITA (20 × 2 = 40) sobe ═══ */
{ const EU = 'g', CX = { l: 40, a: 30, p: 30 }, P = (zona, nivel) => ({ zona, nivel, andar: 1, rua: 'A' });
  const tr = (tab, kg, extra) => TR.propor(Object.assign({ empresa: EU, posicoes: { 'B-05-03-01': P('empilhadeira', 3), 'A-02-01-01': P('ouro', 1) },
    itens: { 'B-05-03-01': [{ empresa: EU, sku: 'LUM', qtd: 6, master: false }], 'A-02-01-01': [{ empresa: EU, sku: 'FITA', qtd: 20, master: true, por_caixa: 10, medida: CX }] }, casas: [],
    sem_casa: [{ empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: 6 }], produtos: { LUM: { classe: 'A', visitas_dia: 6 }, FITA: { classe: 'C', visitas_dia: 0.1 } },
    livres: { LUM: [{ endereco: 'B-05-03-01', livre: 6 }], FITA: [{ endereco: 'A-02-01-01', livre: 20 }] }, capacidade: () => ({ caixas: 40, tem: 1 }), inventario_terminado: true,
    kgPeca: (s) => kg[s], peso: pesoDe(tab) }, extra));
  const t = (...a) => tr(...a).propostas.length;
  const kg = { LUM: 5, FITA: 2 }, D = 'B-05-03-01', A = 'A-02-01-01';
  assert.deepStrictEqual([t({}, kg), t({ [D]: [D, 40] }, kg), t({ [D]: [D, 9] }, kg)], [1, 1, 0], 'em cima cabem os 40; com 9 livres nem depois de a LUM descer (+10)');
  assert.strictEqual(tr({ [D]: [D, 9] }, kg).resumo.sem_par, 1, 'dita como a que não achou par');
  assert.strictEqual(t({ [D]: [D, 10] }, kg), 1, 'com 10: a LUM desce primeiro (o chão não tem limite)');
  assert.strictEqual(t({ [D]: [D, 10], [A]: [A, 29] }, kg), 0, 'nem em cima cabem os dois, nem embaixo: a trava recusaria nas duas ordens');
  assert.strictEqual(t({ [D]: [D, 10], [A]: [A, 30] }, kg), 1);
  assert.strictEqual(t({ [D]: [D, 40], [A]: [A, 0] }, kg), 1, 'a FITA sobe primeiro, e embaixo fica mais leve');
  assert.strictEqual(t({ [D]: ['U', 0], [A]: ['U', 0] }, kg), 1, 'a mesma unidade: nada muda');
  assert.strictEqual(t({ [D]: [D, 0], [A]: [A, 0] }, {}), 1, 'o peso que não se sabe não trava');
  /* duas trocas cujos pesados sobem pra mesma bandeja (+10 kg cada, 40 pra caber): com 50 cabem as duas; com 49, só uma */
  const dois = (resto) => { const D2 = 'B-05-03-02', A2 = 'A-02-01-02', l = (s, q) => ({ empresa: EU, sku: s, qtd: q, master: false });
    return t({ [D]: ['U', resto], [D2]: ['U', resto] }, { LUM: 5, FITA: 2, LUZ: 5, COLA: 2 }, { posicoes: { [D]: P('empilhadeira', 3), [D2]: P('empilhadeira', 3), [A]: P('ouro', 1), [A2]: P('ouro', 1) },
      itens: { [D]: [l('LUM', 6)], [D2]: [l('LUZ', 6)], [A]: [l('FITA', 20)], [A2]: [l('COLA', 20)] }, sem_casa: ['LUM', 'LUZ'].map((sku) => ({ empresa: EU, sku, classe: 'A', visitas_dia: 6 })),
      produtos: { LUM: { classe: 'A', visitas_dia: 6 }, LUZ: { classe: 'A', visitas_dia: 5 }, FITA: { classe: 'C', visitas_dia: 0.1 }, COLA: { classe: 'C', visitas_dia: 0.1 } },
      livres: { LUM: [{ endereco: D, livre: 6 }], LUZ: [{ endereco: D2, livre: 6 }], FITA: [{ endereco: A, livre: 20 }], COLA: [{ endereco: A2, livre: 20 }] } }); };
  /* (o Codex, #1719) cada posição lida uma vez só; e o peso é o do item daquela posição */
  { const lidas = [], de = [];
    tr({}, kg, { peso: (c) => { lidas.push(c); return null; }, kgPeca: (s, c) => { de.push(s + '|' + c); return kg[s]; } });
    assert.deepStrictEqual(lidas.sort(), [A, D]);
    assert.deepStrictEqual([...new Set(de)].sort(), ['FITA|' + A, 'LUM|' + D]); }
  assert.deepStrictEqual([dois(20), dois(19)], [2, 1], 'as trocas da mesma lista dividem o limite'); }

/* ═══ C — a reposição na rota: a casa da LUM (1 kg) na bandeja G-03-02 (50 kg) ═══ */
(async () => {
  const PL = require('../lib/galpao-planta'), G = require('../lib/galpao-enderecos'), GE = require('../lib/galpao-estoque'), GI = require('../lib/galpao-giro'), GP = require('../lib/galpao-pesos'), GFIX = require('../lib/galpao-casas-fixas'), R = require('../lib/checkout/rotas-galpao-local');
  /* a planta de hoje tem 1 lugar por bandeja nas estantes: aqui, 3 (a bandeja é de todos) */
  const prOrig = PL.predio;
  PL.predio = (c) => { const p = prOrig(c); return p && c === 'G-03' ? Object.assign({}, p, { aptos: 3 }) : p; };
  let AG = Date.UTC(2026, 11, 24, 15, 0, 0);
  const agora = () => (AG += 1000), ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 2, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'G', predioDe: 3, nivelDe: 2, nivelAte: 2, aptos: 3 }).enderecos, 'x');
  ok(require('../lib/galpao-medidas').salvar({ codigo: 'G-03', mudancas: [{ campo: 'vao', valor: '90' }, { campo: 'prof', valor: '45' }, { campo: 'altura', nivel: 2, valor: '60' }, { campo: 'altura', nivel: 3, valor: '110' }, { campo: 'altura', nivel: 4, valor: '160' }, { campo: 'altura', nivel: 5, valor: '210' }] }, 'x', AG));
  const CX = { l: 10, a: 10, p: 10 }, gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') }), eo = GE.criar({ arquivo: path.join(good, 'galpao-estoque.json') });
  const def = (e, endereco, sku, qtd, x) => ok(e.definir(Object.assign({ endereco, sku, qtd, master: false, quem: 'lucas', agora: agora() }, x)));
  def(eg, 'G-03-02-01', 'LUM', 2);
  def(eg, 'A-02-03-01', 'LUM', 40, { master: true, por_caixa: 10, medida: CX });
  def(eo, 'G-03-02-02', 'BROCA', 2);
  const pr = (classe) => ({ classe, visitas_dia: 3, pecas_dia: 15, pecas_visita_p95: 4, fluxo_cm3_dia: 200, volume_peca_cm3: 100 });
  for (const [d, produtos] of [[gira, { LUM: pr('A') }], [good, { BROCA: pr('B') }]]) fs.writeFileSync(path.join(d, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-24T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos }));
  const pesar = (d, skus) => fs.writeFileSync(path.join(d, GP.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-24T06:00:00.000Z', skus: Object.fromEntries(Object.keys(skus).map((k) => [k, { id: null, bruto: skus[k], liquido: null, em: '2026-12-24T06:00:00.000Z' }])) }));
  pesar(gira, { LUM: 1 }); pesar(good, { BROCA: 10 });
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'LUM', codigo: 'G-03-02-01', quem: 'chefe', agora: AG }));
  /* a fila pede 32 LUM */
  fs.mkdirSync(path.join(gira, '501'), { recursive: true });
  fs.writeFileSync(path.join(gira, '501', 'pedido.json'), JSON.stringify({ id: 501, itens: [{ sku: 'LUM', qtd: 32 }] }));
  fs.writeFileSync(path.join(gira, 'manifest.json'), JSON.stringify({ 501: { numero: 'N501' } }));
  const defeitos = new Set(['G-03-02-03']);
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (c) => defeitos.has(c), vizinha: viz, posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => null });
  let vizinha = null, noMeio = null;
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null)), hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => { const r = await hGood.atender(...a); if (noMeio && (!noMeio.na || noMeio.na === a[1])) { const f = noMeio; noMeio = null; f(); } return r; } } };
  const chamar = async (rota, corpo) => { const res = {}; await hGira({ headers: { cookie: 'x' }, corpo }, res, new URL('http://x/girassol/localizacao-' + rota), corpo ? 'POST' : 'GET'); return res; };
  const conta = async () => { const r = await chamar('reposicao'); assert.strictEqual(r.st, 200, JSON.stringify(r.o)); const x = r.o.reposicoes[0]; return [x.motivo, x.descer.length, x.avisos.filter((a) => /⚖️/.test(a)).length]; };
  /* 2 kg dela + 20 kg da BROCA da GOOD, no outro lugar da bandeja: sobram 28 kg = 2 caixas de 10 (a fila e o mínimo pedem 4) */
  assert.deepStrictEqual(await conta(), ['repor', 2, 1]);
  pesar(good, {});
  assert.strictEqual((await conta())[1], 4, 'sem o peso da BROCA: não tira nada');
  pesar(good, { BROCA: 10 });
  /* (o Codex, #1719) a contagem da casa com o ID de um cadastro antigo e a da reserva com o de agora: o peso é o da caixa que desce */
  { const arqE = path.join(gira, 'galpao-estoque.json'), arqP = path.join(gira, GP.ARQUIVO), e0 = fs.readFileSync(arqE, 'utf8'), p0 = fs.readFileSync(arqP, 'utf8');
    const e = JSON.parse(e0), p = JSON.parse(p0);
    e.itens['G-03-02-01'].LUM.id = '111'; e.itens['A-02-03-01'].LUM.id = '222'; p.skus.LUM.id = '222';
    fs.writeFileSync(arqE, JSON.stringify(e)); fs.writeFileSync(arqP, JSON.stringify(p));
    assert.deepStrictEqual(await conta(), ['repor', 3, 1], 'as 2 da casa, sem o peso, não contam: 30 kg livres = 3 caixas');
    fs.writeFileSync(arqE, e0); fs.writeFileSync(arqP, p0); }
  /* a área de defeito da GOOD na mesma bandeja também pesa: mais 10 kg → 1 caixa */
  def(eo, 'G-03-02-03', 'BROCA', 1);
  assert.deepStrictEqual(await conta(), ['repor', 1, 1]);
  /* o ⬇️ fazer: outra pessoa pôs 9 LUM na casa enquanto a conta esperava a GOOD (41 kg): a caixa de 10 não cabe mais — nada é aberto */
  noMeio = () => def(eg, 'G-03-02-01', 'LUM', 11);
  const arq = path.join(gira, 'galpao-estoque.json');
  let r = await chamar('repor', { sku: 'LUM', de: 'A-02-03-01', para: 'G-03-02-01' });
  assert.strictEqual(r.st, 409, JSON.stringify(r.o));
  assert.ok(!/A-02-03-01":\{"LUM":\{"qtd":30/.test(fs.readFileSync(arq, 'utf8')) && eg.doEndereco('A-02-03-01').itens[0].qtd === 40, 'nada aberto');
  assert.deepStrictEqual(await conta(), ['nao_cabe', 0, 1]);
  r = await chamar('repor', { sku: 'LUM', de: 'A-02-03-01', para: 'G-03-02-01' });
  assert.ok(r.st === 409 && /passaria do limite de peso — nada foi aberto/.test(r.o.erro), JSON.stringify(r.o));
  /* saiu o defeito: cabe uma */
  def(eo, 'G-03-02-03', 'BROCA', 0);
  /* (o Codex, #1719) a GOOD pôs mais 20 kg na bandeja DEPOIS de responder: o fazer relê a vizinha e recusa — nada é aberto */
  const LUM = { sku: 'LUM', de: 'A-02-03-01', para: 'G-03-02-01' }, naCasa = () => eg.doEndereco('G-03-02-01').itens[0].qtd;
  noMeio = () => def(eo, 'G-03-02-02', 'BROCA', 4);
  r = await chamar('repor', LUM);
  assert.deepStrictEqual([r.st, r.o.peso, r.o.limite, naCasa()], [409, true, 50, 11], JSON.stringify(r.o));
  assert.ok(/\(nada foi aberto\)$/.test(r.o.erro), r.o.erro);
  def(eo, 'G-03-02-02', 'BROCA', 2);
  /* a caixa trocada por outra, de outro tamanho, enquanto o peso era conferido: confere de novo (nada é aberto) */
  noMeio = Object.assign(() => def(eg, 'A-02-03-01', 'LUM', 40, { master: true, por_caixa: 8, medida: CX }), { na: '/localizacao-ver' });
  r = await chamar('repor', LUM);
  assert.ok(r.st === 409 && /a caixa mudou enquanto o peso era conferido/.test(r.o.erro) && naCasa() === 11, JSON.stringify(r.o));
  def(eg, 'A-02-03-01', 'LUM', 40, { master: true, por_caixa: 10, medida: CX });
  /* e espera quem está mexendo na mesma bandeja (a fila da trava): a GOOD ainda grava quando o fazer chega */
  { let solta; const segura = T.comTrava(T.chaveDa('G-03-02-02'), async () => { await new Promise((f) => { solta = f; }); def(eo, 'G-03-02-02', 'BROCA', 4); });
    const espera = chamar('repor', LUM);
    await new Promise((f) => setTimeout(f, 80));
    assert.strictEqual(naCasa(), 11, 'não passa na frente');
    solta(); await segura; r = await espera;
    assert.deepStrictEqual([r.st, r.o.peso, naCasa()], [409, true, 11], JSON.stringify(r.o));
    def(eo, 'G-03-02-02', 'BROCA', 2); }
  /* cabe: abre. O mesmo envio duas vezes ao mesmo tempo: uma caixa só */
  { const com = Object.assign({ envio: 'env-peso-0001' }, LUM), [a, b] = await Promise.all([chamar('repor', com), chamar('repor', com)]);
    assert.deepStrictEqual([a.st, b.st, naCasa(), [a, b].filter((x) => x.o.repetido).length], [200, 200, 21, 1], JSON.stringify([a.o, b.o])); }
  _fim = true;
  console.log('ok — ⚖️ a reposição, o juntar e a troca não oferecem a posição que passaria do limite de peso (as duas empresas, a bandeja inteira, a área de defeito; o peso que não se sabe não tira nada)');
})().catch((e) => { console.error(e); process.exit(1); });
