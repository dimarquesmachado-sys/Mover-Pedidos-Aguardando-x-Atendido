'use strict';
/* 18/12 — 🧩 JUNTAR, A ROTA (passo 8b2b1 do docs/NORTE-ESTOQUE-INTELIGENTE.md): GET <prefixo>/localizacao-juntar, com as peças de
   produção (lib/checkout/rotas-galpao-local, lib/galpao-juntar, lib/galpao-casa, lib/galpao-palete, lib/galpao-separacao, a planta, as
   medidas e a tabela do Bling). Confere: a sessão (qualquer uma), só GET; o 📏 espaço das duas empresas com a forma de cada item (a
   rota do espaço manda as peças, a caixa e a medida de cada caixa com código); a peça solta do alto pra casa; as caixas da reserva mal
   usada; o produto da outra empresa na posição; a lista aberta (o livre); a vizinha fora (502); o livre que não lê (nada); a área de
   defeito fora; e que é leitura (a contagem não muda). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-juntar-rota-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const GS = require('../lib/galpao-separacao');
const CAT = require('../lib/galpao-catalogo');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 18, 15, 0, 0);
const CX = { l: 40, a: 30, p: 30 };

(async () => {
  /* o galpão: a rua A, prédios 02 e 03, níveis 1 a 3 (o 1 é o chão), 2 aptos; as alturas dos dois prédios (o que cabe vira número) */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  for (const [c, n] of [['A-02', 6], ['A-03', 5]]) {   /* (o A-03 da planta tem 5 níveis) */
    const alt = { 2: '150', 3: '300', 4: '450', 5: '520', 6: '600' };
    const r0 = require('../lib/galpao-medidas').salvar({ codigo: c, mudancas: Object.keys(alt).filter((k) => Number(k) <= n).map((k) => ({ campo: 'altura', nivel: Number(k), valor: alt[k] })) }, 'teste', AG);
    assert.ok(r0.ok, JSON.stringify(r0));
  }
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const mk = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const eg = mk(gira), eo = mk(good);
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  /* a LUM (A): a casa no chão (A-02-01-02, 2 soltas) e 3 soltas lá no alto (A-02-03-01); a medida da peça na tabela do Bling */
  ok(eg.definir({ endereco: 'A-02-01-02', sku: 'LUM', qtd: 2, master: false, quem: 'lucas', agora: AG }));
  ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 3, master: false, quem: 'lucas', agora: AG + 1000 }));
  assert.strictEqual(CAT.importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['11', 'LUM', '20,00', '20,00', '20,00', 'Centímetro']], { quando: AG - 1000 }).ok, true);
  /* o DISCO (B, sem casa: o inventário andando e ele só no alto): 1 caixa master na A-03-02-01 e 3 na A-03-02-02, todas iguais */
  ok(eg.definir({ endereco: 'A-03-02-01', sku: 'DISCO', qtd: 10, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 2000 }));
  ok(eg.definir({ endereco: 'A-03-02-02', sku: 'DISCO', qtd: 30, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 3000 }));
  /* a GOOD: a BROCA solta no chão do A-03 */
  ok(eo.definir({ endereco: 'A-03-01-01', sku: 'BROCA', qtd: 1, master: false, quem: 'ana', agora: AG }));
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 3, pecas_dia: 6, pecas_visita_p95: 4, fluxo_cm3_dia: 2000, volume_peca_cm3: 3600 }, extra || {});
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-18T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { LUM: pr(), DISCO: pr({ classe: 'B' }) } }));
  fs.writeFileSync(path.join(good, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-18T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { BROCA: pr({ classe: 'B' }) } }));
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => defeitos.has(e), vizinha: viz,
    posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => plantaErro });
  let vizinha = null, plantaErro = null, relogio = AG;
  const defeitos = new Set();
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  const vzOk = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  vizinha = vzOk;
  const pedir = async (cookie, method) => { const res = {}; await hGira({ headers: { cookie: cookie || 'est' } }, res, new URL('http://x/girassol/localizacao-juntar'), method || 'GET'); return res; };
  const resumo = (x) => [x.tipo, x.sku, x.de, x.para, x.qtd, x.caixas, x.libera, x.do_alto];

  /* o pedido: a sessão; só GET */
  assert.strictEqual((await pedir('nao')).st, 401);
  assert.strictEqual((await pedir('est', 'POST')).st, 405);

  /* o 📏 espaço manda a forma de cada item (a rota do espaço é do admin; a forma vai junto, a tela não usa) */
  { const res = {};
    await hGira({ headers: { cookie: 'ok' } }, res, new URL('http://x/girassol/localizacao-espaco'), 'GET');
    const d = res.o.itens.find((x) => x.endereco === 'A-03-02-01'), l = res.o.itens.find((x) => x.endereco === 'A-02-03-01');
    assert.deepStrictEqual([d.qtd, d.master, d.por_caixa, d.medida, 'lpn' in d, l.qtd, l.master, 'por_caixa' in l], [10, true, 10, CX, false, 3, false, false]); }

  /* 🧩 qualquer sessão (o estoquista): as 3 soltas do alto vão pra casa (a posição fica livre); a caixa do DISCO sozinha vai pra que tem 3 */
  const antes = fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8');
  let r = await pedir();
  assert.strictEqual(r.st, 200, JSON.stringify(r.o));
  assert.deepStrictEqual(r.o.propostas.map(resumo), [['pra_casa', 'LUM', 'A-02-03-01', 'A-02-01-02', 3, undefined, true, true], ['reserva', 'DISCO', 'A-03-02-01', 'A-03-02-02', 10, 1, true, false]], JSON.stringify(r.o));
  assert.deepStrictEqual([r.o.resumo, r.o.avisos, r.o.inventario_terminado, 'medidas_erro' in r.o, r.o.propostas.every((p) => p.empresa === 'girassol')], [{ pra_casa: 1, reserva: 1, posicoes_livres: 2 }, [], false, false, true]);
  /* (18/12, 8b2c) a que precisa da empilhadeira (a origem ou o destino no nível dela — a zona da planta): a ⬇️ Reposição mostra na
     mesma volta. Aqui as duas saem do nível 2 e 3 do porta-palete */
  const zona = (c) => { const p = require('../lib/galpao-esforco').doGalpao().posicoes[c]; return p ? p.zona : null; };
  assert.deepStrictEqual(r.o.propostas.map((p) => [p.de, zona(p.de), p.para, zona(p.para), p.empilhadeira]),
    [['A-02-03-01', 'empilhadeira', 'A-02-01-02', 'ouro', true], ['A-03-02-01', 'empilhadeira', 'A-03-02-02', 'empilhadeira', true]]);
  assert.strictEqual(fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8'), antes, 'leitura: a contagem não muda');
  /* a GOOD pede a dela: nada (a BROCA está numa posição só) */
  { const res = {};
    await hGood({ headers: { cookie: 'est' } }, res, new URL('http://x/good/localizacao-juntar'), 'GET');
    assert.deepStrictEqual([res.st, res.o.propostas], [200, []]); }

  /* o produto da OUTRA empresa na posição de destino: o DISCO da Girassol não se junta com a BROCA da GOOD */
  ok(eo.definir({ endereco: 'A-03-02-02', sku: 'BROCA', qtd: 1, master: false, quem: 'ana', agora: AG + 4000 }));
  r = await pedir();
  assert.deepStrictEqual(r.o.propostas.map(resumo), [['pra_casa', 'LUM', 'A-02-03-01', 'A-02-01-02', 3, undefined, true, true]], 'a BROCA da GOOD na A-03-02-02: nada se junta lá');
  ok(eo.definir({ endereco: 'A-03-02-02', sku: 'BROCA', qtd: 0, quem: 'ana', agora: AG + 5000 }));

  /* a LISTA aberta escolheu 2 das 3 soltas do alto: só 1 vai pra casa, e a posição não fica livre */
  const sep = GS.criar({ arquivo: path.join(gira, 'galpao-separacao.json'), estoque: eg, ehDefeito: (e) => defeitos.has(e) });
  const L = ok(sep.criarLista({ pedidos: [{ id: '601', numero: 'N601', marketplace: 'ml', itens: [{ sku: 'LUM', qtd: 4 }] }], quem: 'lucas', agora: AG + 6000 })).lista;
  assert.deepStrictEqual(L.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd).sort(), ['A-02-01-02:2', 'A-02-03-01:2'], 'a lista: as 2 da casa e 2 do alto');
  r = await pedir();
  assert.deepStrictEqual(r.o.propostas.filter((p) => p.sku === 'LUM').map(resumo), [['pra_casa', 'LUM', 'A-02-03-01', 'A-02-01-02', 1, undefined, false, true]], JSON.stringify(r.o.propostas));
  /* (a lista fica aberta: o resto não depende dela) */

  /* as 📦 caixas com código (a medida de CADA caixa vem do registro dela): 1 na A-03-03-01 e 2 na A-03-03-02, todas iguais */
  ok(eg.guardarCaixa({ caixa: 'CXM-000901', endereco: 'A-03-03-01', de: '', conteudo: { sku: 'TAMPA', pecas: 6, medida: CX }, quem: 'ana', agora: AG + 8000 }));
  ok(eg.guardarCaixa({ caixa: 'CXM-000902', endereco: 'A-03-03-02', de: '', conteudo: { sku: 'TAMPA', pecas: 6, medida: CX }, quem: 'ana', agora: AG + 8001 }));
  ok(eg.guardarCaixa({ caixa: 'CXM-000903', endereco: 'A-03-03-02', de: '', conteudo: { sku: 'TAMPA', pecas: 6, medida: CX }, quem: 'ana', agora: AG + 8002 }));
  { const res = {};
    await hGira({ headers: { cookie: 'ok' } }, res, new URL('http://x/girassol/localizacao-espaco'), 'GET');
    const t = res.o.itens.find((x) => x.endereco === 'A-03-03-02');
    assert.deepStrictEqual([t.lpn, t.caixas_medidas, t.qtd], [true, [CX, CX], 12], 'a medida de cada caixa'); }
  r = await pedir();
  assert.deepStrictEqual(r.o.propostas.filter((p) => p.sku === 'TAMPA').map(resumo), [['reserva', 'TAMPA', 'A-03-03-01', 'A-03-03-02', 6, 1, true, false]], JSON.stringify(r.o.propostas));
  /* a área de defeito: o que está lá não é origem nem destino */
  defeitos.add('A-02-03-01'); defeitos.add('A-03-02-01'); defeitos.add('A-03-03-01');
  r = await pedir();
  assert.deepStrictEqual([r.st, r.o.propostas], [200, []], JSON.stringify(r.o.propostas));
  defeitos.clear();

  /* a vizinha fora: nada (a posição pode ter o produto dela) — nas duas leituras dela */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  r = await pedir();
  assert.deepStrictEqual([r.st, r.o.ok, r.o.erro], [502, false, 'sem a resposta da GOOD Import (caiu): o galpão é das duas — sem ela, nada é juntado (a posição pode ter o produto dela)']);
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (q, rota, ...a) => (rota === '/localizacao-espaco' ? { st: 500, corpo: { ok: false, erro: 'o espaço caiu' } } : hGood.atender(q, rota, ...a)) } };
  r = await pedir();
  assert.deepStrictEqual([r.st, /\(o espaço caiu\)/.test(r.o.erro)], [502, true]);
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (q, rota, ...a) => (rota === '/localizacao-casas' ? { st: 500, corpo: { ok: false, erro: 'as casas caíram' } } : hGood.atender(q, rota, ...a)) } };
  r = await pedir();
  assert.deepStrictEqual([r.st, /\(as casas caíram\)/.test(r.o.erro)], [502, true], 'só as casas dela fora: nada');
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (q, rota, ...a) => (rota === '/localizacao-espaco' ? { st: 200, corpo: { ok: true } } : hGood.atender(q, rota, ...a)) } };
  assert.strictEqual((await pedir()).st, 502, 'a resposta sem os itens');
  vizinha = vzOk;

  /* o livre que não lê: nada (sem saber o que as listas reservaram) */
  fs.renameSync(path.join(gira, 'galpao-separacao.json'), path.join(gira, 'galpao-separacao.json.bak'));
  fs.writeFileSync(path.join(gira, 'galpao-separacao.json'), '{ torto');
  r = await pedir();
  assert.deepStrictEqual([r.st, /^o que está livre em cada posição não leu \(.+\): sem saber o que as listas reservaram, nada é juntado$/.test(r.o.erro)], [500, true], JSON.stringify(r.o));
  fs.renameSync(path.join(gira, 'galpao-separacao.json.bak'), path.join(gira, 'galpao-separacao.json'));

  /* a planta que não lê: parado, dito (sem saber o que é área de defeito, nada se propõe) */
  plantaErro = 'arquivo torto';
  r = await pedir();
  assert.deepStrictEqual([r.st, /a planta do galpão não pôde ser lida \(arquivo torto\)/.test(r.o.erro)], [409, true], JSON.stringify(r.o));
  plantaErro = null;
  /* as medidas que não leem: nenhuma conta do quanto cabe — nada proposto, dito */
  { const arq = process.env.GALPAO_MEDIDAS_FILE, bom = fs.readFileSync(arq, 'utf8');
    fs.writeFileSync(arq, '{ torto');
    r = await pedir();
    fs.writeFileSync(arq, bom);
    assert.deepStrictEqual([r.st, r.o.propostas, typeof r.o.medidas_erro], [200, [], 'string'], JSON.stringify(r.o)); }
  /* o giro que não lê: as casas dela ficam de fora (dito) — sem casa, a solta não tem pra onde ir; a reserva segue */
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), '{x');
  r = await pedir();
  assert.deepStrictEqual([r.st, r.o.propostas.map((p) => p.tipo), r.o.avisos], [200, ['reserva', 'reserva'], ['o giro da Magazine Girassol não leu (o arquivo do giro está ilegível): as casas dela ficam de fora']], JSON.stringify(r.o));

  /* (18/12, 8b2b2) a conta das 📋 TAREFAS (juntarParaTarefas): a mesma, guardada por 2 minutos; quem pede junto espera a mesma; a que
     falhou não fica; `calculado_em` é quando ela começou */
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-18T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { LUM: pr(), DISCO: pr({ classe: 'B' }) } }));
  { let chamadas = 0;
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => { chamadas++; return hGood.atender(...a); } } };
    relogio = AG + 100000;
    const [a, b] = await Promise.all([hGira.juntarParaTarefas('lucas'), hGira.juntarParaTarefas('ana')]);
    assert.strictEqual(a, b, 'quem pede junto espera a mesma');
    assert.deepStrictEqual([a.st, a.calculado_em, chamadas], [200, new Date(AG + 100000).toISOString(), 2], 'uma conta só (as casas e o espaço da vizinha)');
    assert.deepStrictEqual(a.corpo.propostas.map((p) => p.sku).sort(), ['DISCO', 'LUM', 'TAMPA']);
    relogio += 119000;
    assert.strictEqual(await hGira.juntarParaTarefas('lucas'), a, 'dentro dos 2 minutos: a guardada');
    assert.strictEqual(chamadas, 2);
    relogio += 1000;
    const c = await hGira.juntarParaTarefas('lucas');
    assert.deepStrictEqual([c === a, c.calculado_em, chamadas], [false, new Date(AG + 220000).toISOString(), 4], 'passou: conta de novo');
    /* o relógio que voltou (outra máquina, o ajuste): conta de novo */
    relogio -= 5000;
    assert.notStrictEqual(await hGira.juntarParaTarefas('lucas'), c);
    /* a que falha não fica guardada */
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => { chamadas++; return { st: 500, corpo: { ok: false, erro: 'caiu' } }; } } };
    relogio += 200000;
    const f1 = await hGira.juntarParaTarefas('lucas');
    vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a2) => { chamadas++; return hGood.atender(...a2); } } };
    const f2 = await hGira.juntarParaTarefas('lucas');
    assert.deepStrictEqual([f1.st, f2.st], [502, 200], 'a que falhou não fica: a próxima conta de novo'); }
  vizinha = vzOk;

  /* (18/12, 8b2c) a que fica toda no chão (1 caixa do PRATO no A-03-01-02 pra as 3 do A-02-01-01): sem a empilhadeira — fica só na
     📋 fila */
  ok(eg.definir({ endereco: 'A-03-01-02', sku: 'PRATO', qtd: 10, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 9000 }));
  ok(eg.definir({ endereco: 'A-02-01-01', sku: 'PRATO', qtd: 30, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 9001 }));
  relogio = AG + 900000;
  r = await pedir();
  assert.deepStrictEqual(r.o.propostas.map((p) => [p.sku, p.de, zona(p.de), p.para, zona(p.para), p.empilhadeira]),
    [['DISCO', 'A-03-02-01', 'empilhadeira', 'A-03-02-02', 'empilhadeira', true], ['PRATO', 'A-03-01-02', 'ouro', 'A-02-01-01', 'ouro', false],
      ['TAMPA', 'A-03-03-01', 'empilhadeira', 'A-03-03-02', 'empilhadeira', true], ['LUM', 'A-02-03-01', 'empilhadeira', 'A-02-01-02', 'ouro', true]], JSON.stringify(r.o.propostas));
  /* e a que sai do chão e SOBE (as 3 caixas do PRATO no A-02-02-01): só o destino é da empilhadeira — vai na volta também */
  ok(eg.definir({ endereco: 'A-02-01-01', sku: 'PRATO', qtd: 0, quem: 'lucas', agora: AG + 9100 }));
  ok(eg.definir({ endereco: 'A-02-02-01', sku: 'PRATO', qtd: 30, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 9101 }));
  r = await pedir();
  assert.deepStrictEqual(r.o.propostas.filter((p) => p.sku === 'PRATO').map((p) => [p.de, zona(p.de), p.para, zona(p.para), p.empilhadeira]),
    [['A-03-01-02', 'ouro', 'A-02-02-01', 'empilhadeira', true]], JSON.stringify(r.o.propostas));
  /* ⚖️ (24/12, 6h3) o limite de peso do nível 02 (1.300 kg): as 30 do PRATO com 40 kg já são 1.200 — mais 10 (400 kg) não vão; com 32 kg, vão (1.280) */
  { const pesar = (kg) => fs.writeFileSync(path.join(gira, 'galpao-pesos.json'), JSON.stringify({ skus: { PRATO: { bruto: kg, liquido: null } } }));
    const doPrato = async () => { relogio += 900000; return (await pedir()).o.propostas.filter((p) => p.sku === 'PRATO').map((p) => p.de + '>' + p.para); };
    pesar(40); assert.deepStrictEqual(await doPrato(), ['A-02-02-01>A-03-01-02'], 'passaria do limite de peso: as de cima descem pro chão, que não tem limite');
    pesar(32); assert.deepStrictEqual(await doPrato(), ['A-03-01-02>A-02-02-01']);
    fs.unlinkSync(path.join(gira, 'galpao-pesos.json')); }

  _fim = true;
  console.log('ok — 🧩 juntar, a rota: qualquer sessão, só GET; o 📏 espaço das duas com a forma de cada item; a solta do alto pra casa e a caixa sozinha pra que tem mais; o produto da outra empresa segura; a lista aberta (o livre); a área de defeito fora; a vizinha fora e o livre que não lê: nada; o giro que não lê, dito; leitura');
})().catch((e) => { console.error(e); process.exit(1); });
