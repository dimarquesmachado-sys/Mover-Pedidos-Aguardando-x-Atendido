'use strict';
/* 19/12 — 🔁 AS TROCAS DE LUGAR DA SEMANA, A ROTA E A MADRUGADA (passo 8b3b do docs/NORTE-ESTOQUE-INTELIGENTE.md), com as peças de
   produção (lib/checkout/rotas-galpao-local › trocasAgora / trocasDaNoite, lib/galpao-troca, lib/galpao-casa, lib/galpao-palete, a
   planta, as medidas, a tabela do Bling, os pesos, as listas, e a madrugada — lib/checkout/noturna-empresa). Confere: o GET lê a lista
   GUARDADA (qualquer sessão; só GET; nunca calculada: vazia com `em` null; o arquivo torto: erro); a madrugada só calcula no SÁBADO de
   São Paulo e guarda; a troca com o galpão das duas (o da outra empresa na posição segura), o giro daqui com todas as classes, o peso de
   quem sobe, as listas abertas; o inventário que não terminou (nenhuma, dito); o que não lê (a vizinha, o giro, as listas) não grava
   nada e a lista da semana passada fica; e a etapa da madrugada pelo WMS da empresa (o desligado, o não montado, a que falha). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-trocas-rota-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const GS = require('../lib/galpao-separacao');
const GT = require('../lib/galpao-troca');
const GCF = require('../lib/galpao-configuracoes');
const CAT = require('../lib/galpao-catalogo');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const SEXTA = Date.UTC(2026, 11, 18, 15, 0, 0);            /* (sexta 18/12, meio-dia em São Paulo) */
const SABADO = Date.UTC(2026, 11, 19, 6, 40, 0);           /* (sábado 19/12, 03:40 em São Paulo — a madrugada) */
const CX = { l: 40, a: 30, p: 30 };

(async () => {
  /* o galpão: a rua A, prédios 02 e 03, níveis 1 a 3 (o 1 é o chão), 2 aptos; as alturas (o que cabe vira número) */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  for (const [c, n] of [['A-02', 6], ['A-03', 5]]) {
    const alt = { 2: '150', 3: '300', 4: '450', 5: '520', 6: '600' };
    const r0 = require('../lib/galpao-medidas').salvar({ codigo: c, mudancas: Object.keys(alt).filter((k) => Number(k) <= n).map((k) => ({ campo: 'altura', nivel: Number(k), valor: alt[k] })) }, 'teste', SEXTA);
    assert.ok(r0.ok, JSON.stringify(r0));
  }
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const mk = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const eg = mk(gira), eo = mk(good);
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  /* a LUM (A, 6 visitas/dia): 6 soltas lá no alto (A-02-03-01) — as posições do chão estão todas tomadas: sem casa */
  ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 6, master: false, produto: { nome: 'Luminária', img: null }, quem: 'lucas', agora: SEXTA }));
  /* embaixo: a FITA (C, 0,1/dia) com 2 caixas na A-02-01-01; a COLA (sem visita: fora do giro) solta na A-02-01-02; o PRATO (B) na casa
     dele, A-03-01-02; a BROCA da GOOD na A-03-01-01 */
  ok(eg.definir({ endereco: 'A-02-01-01', sku: 'FITA', qtd: 20, master: true, por_caixa: 10, medida: CX, produto: { nome: 'Fita', img: null }, quem: 'lucas', agora: SEXTA + 1 }));
  ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 3, master: false, produto: { nome: 'Cola', img: null }, quem: 'lucas', agora: SEXTA + 2 }));
  ok(eg.definir({ endereco: 'A-03-01-02', sku: 'PRATO', qtd: 4, master: false, quem: 'lucas', agora: SEXTA + 3 }));
  ok(eo.definir({ endereco: 'A-03-01-01', sku: 'BROCA', qtd: 1, master: false, quem: 'ana', agora: SEXTA }));
  assert.strictEqual(CAT.importar(gira, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
    ['11', 'LUM', '20,00', '20,00', '20,00', 'Centímetro'], ['12', 'COLA', '10,00', '10,00', '10,00', 'Centímetro']], { quando: SEXTA - 1000 }).ok, true);
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 6, pecas_dia: 6, pecas_visita_p95: 4, fluxo_cm3_dia: 2000, volume_peca_cm3: 8000 }, extra || {});
  const giroGira = { versao: 1, em: '2026-12-18T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { LUM: pr(), PRATO: pr({ classe: 'B', visitas_dia: 2 }), FITA: pr({ classe: 'C', visitas_dia: 0.1 }) } };
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify(giroGira));
  fs.writeFileSync(path.join(good, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-18T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { BROCA: pr({ classe: 'B', visitas_dia: 1 }) } }));
  for (const d of [gira, good]) ok(GCF.salvar(GCF.arquivo(d), { inventario_terminado: true }, 'admin', SEXTA));
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: () => false, vizinha: viz,
    posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => null });
  let vizinha = null, relogio = SEXTA;
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  const vzOk = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  vizinha = vzOk;
  const pedir = async (cookie, method) => { const res = {}; await hGira({ headers: { cookie: cookie || 'est' } }, res, new URL('http://x/girassol/localizacao-trocas'), method || 'GET'); return res; };
  const ARQ = GT.arquivo(gira);
  const curto = (l) => l.propostas.map((p) => [p.sku, p.nome, p.de, p.para, p.sobe.sku, p.sobe.nome, p.ganho_semana]);

  /* ═══ o GET: a sessão, só GET; nunca calculada → vazia, `em` null ═══ */
  assert.strictEqual((await pedir('nao')).st, 401);
  assert.strictEqual((await pedir('est', 'POST')).st, 405);
  { const r = await pedir();
    assert.deepStrictEqual([r.st, r.o], [200, { ok: true, em: null, propostas: [], resumo: null }]); }

  /* ═══ a madrugada: na sexta, nada (só no sábado — D8) ═══ */
  assert.deepStrictEqual(await hGira.trocasDaNoite(), { ok: true, texto: 'só no sábado (D8) — a lista da semana fica como está' });
  assert.ok(!fs.existsSync(ARQ), 'na sexta nada é gravado');
  /* (o sábado de São Paulo: sexta 23h em São Paulo é sábado em UTC — não conta) */
  relogio = Date.UTC(2026, 11, 19, 2, 30, 0);
  assert.strictEqual((await hGira.trocasDaNoite()).texto, 'só no sábado (D8) — a lista da semana fica como está');

  /* ═══ no sábado: calcula e guarda. A LUM desce pra posição da COLA (sem visita: mais ganho que a FITA, C), a COLA sobe ═══ */
  relogio = SABADO;
  const antes = fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8');
  let n = await hGira.trocasDaNoite();
  assert.deepStrictEqual(n, { ok: true, texto: '1 troca pra esta semana — 42 idas ao alto a menos por semana (1 A/B sem casa no alto)' }, JSON.stringify(n));
  assert.strictEqual(fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8'), antes, 'a conta não mexe na contagem');
  let r = await pedir();
  assert.deepStrictEqual([r.st, r.o.ok, r.o.em, curto(r.o), r.o.resumo, r.o.inventario_terminado, 'espera_inventario' in r.o, r.o.avisos],
    [200, true, new Date(SABADO).toISOString(), [['LUM', 'Luminária', 'A-02-03-01', 'A-02-01-02', 'COLA', 'Cola', 42]], { trocas: 1, ganho_semana: 42, sem_casa_no_alto: 1, sem_par: 0 }, true, false, []], JSON.stringify(r.o));
  assert.deepStrictEqual(r.o.propostas[0], { empresa: 'girassol', sku: 'LUM', classe: 'A', visitas_semana: 42, de: 'A-02-03-01', de_zona: 'empilhadeira', para: 'A-02-01-02', para_zona: 'ouro',
    qtd: 6, solta: true, ganho_semana: 42, sobe: { qtd: 3, solta: true, sku: 'COLA', classe: null, visitas_semana: 0, nome: 'Cola' }, peso_nao_sabido: true, nome: 'Luminária' });
  assert.strictEqual(JSON.parse(fs.readFileSync(ARQ, 'utf8')).versao, 1);
  /* a semana inteira lê a guardada: mudou o galpão, a lista não muda até o próximo sábado */
  relogio = SABADO + 86400000;
  ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 5, master: false, quem: 'lucas', agora: relogio }));
  assert.strictEqual((await hGira.trocasDaNoite()).texto, 'só no sábado (D8) — a lista da semana fica como está');
  assert.deepStrictEqual((await pedir()).o.em, new Date(SABADO).toISOString());
  ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 6, master: false, quem: 'lucas', agora: relogio + 1 }));
  /* (8b3c) a lista que ficou da semana passada (o sábado passou sem trocá-la): a madrugada seguinte troca */
  { const l = GT.ler(ARQ).lista;
    ok(GT.gravar(ARQ, Object.assign({}, l, { em: new Date(SABADO - 7 * 86400000).toISOString() })));
    const n3 = await hGira.trocasDaNoite();
    assert.deepStrictEqual([n3.ok, GT.ler(ARQ).lista.em], [true, new Date(relogio).toISOString()], JSON.stringify(n3)); }
  relogio = SABADO;

  /* ═══ o peso de quem sobe (D3): a COLA de 30 kg a peça não vai pro nível 03 — vai a FITA (o peso dela não se sabe: dito) ═══ */
  fs.writeFileSync(path.join(gira, 'galpao-pesos.json'), JSON.stringify({ skus: { COLA: { bruto: 30, liquido: 29 }, FITA: { bruto: 0.5, liquido: 0.4 } } }));
  n = await hGira.trocasDaNoite();
  r = await pedir();
  assert.deepStrictEqual([curto(r.o), 'peso_nao_sabido' in r.o.propostas[0]], [[['LUM', 'Luminária', 'A-02-03-01', 'A-02-01-01', 'FITA', 'Fita', 41.3]], false], JSON.stringify(r.o));
  assert.deepStrictEqual(r.o.propostas[0].sobe, { qtd: 20, caixas: 2, solta: false, sku: 'FITA', classe: 'C', visitas_semana: 0.7, nome: 'Fita' });
  /* ⚖️ (24/12, 6h3) o limite de peso: a COLA de 20 kg a peça (3 = 60 kg) não sobe pro nível 03 com o limite do painel em 50 kg — vai a FITA */
  { const PL = require('../lib/galpao-planta'), lp = PL.limitesPeso, L0 = lp().limites, com = (kg) => { PL.limitesPeso = () => ({ ok: true, limites: { palete: Object.assign({}, L0.palete, { 3: kg }), bandeja: L0.bandeja } }); };
    fs.writeFileSync(path.join(gira, 'galpao-pesos.json'), JSON.stringify({ skus: { COLA: { bruto: 20, liquido: 19 }, FITA: { bruto: 0.5, liquido: 0.4 } } }));
    com(60); await hGira.trocasDaNoite(); assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[4]), ['COLA'], 'cabem os 60');
    com(50); await hGira.trocasDaNoite(); assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[4]), ['FITA'], 'passaria do limite de peso');
    PL.limitesPeso = lp; }
  /* os pesos que não leem: dito, o peso não se sabe */
  fs.writeFileSync(path.join(gira, 'galpao-pesos.json'), '{ torto');
  n = await hGira.trocasDaNoite();
  r = await pedir();
  assert.deepStrictEqual([curto(r.o)[0][4], r.o.propostas[0].peso_nao_sabido, r.o.avisos], ['COLA', true, ['os pesos dos produtos não leram (não consegui ler os pesos guardados): o peso de quem sobe não se sabe']], JSON.stringify(r.o));
  fs.unlinkSync(path.join(gira, 'galpao-pesos.json'));

  /* ═══ a lista aberta que escolheu a COLA: ela não sai — vai a FITA ═══ */
  const sep = GS.criar({ arquivo: path.join(gira, 'galpao-separacao.json'), estoque: eg, ehDefeito: () => false });
  ok(sep.criarLista({ pedidos: [{ id: '701', numero: 'N701', marketplace: 'ml', itens: [{ sku: 'COLA', qtd: 1 }] }], quem: 'lucas', agora: SABADO }));
  n = await hGira.trocasDaNoite();
  assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[4]), ['FITA'], 'a COLA escolhida por uma lista');
  /* o livre que não lê: nada gravado (fica a da última vez), a etapa diz */
  { const bom = fs.readFileSync(ARQ, 'utf8');
    fs.renameSync(path.join(gira, 'galpao-separacao.json'), path.join(gira, 'galpao-separacao.json.bak'));
    fs.writeFileSync(path.join(gira, 'galpao-separacao.json'), '{ torto');
    n = await hGira.trocasDaNoite();
    assert.deepStrictEqual([n.ok, /^o que está livre em cada posição não leu \(.+\): sem saber o que as listas reservaram, nenhuma troca$/.test(n.erro), fs.readFileSync(ARQ, 'utf8') === bom], [false, true, true], JSON.stringify(n));
    fs.unlinkSync(path.join(gira, 'galpao-separacao.json')); }

  /* ═══ o da outra empresa na posição boa não sobe (a troca é de uma empresa) — nem a posição com os dois ═══ */
  ok(eo.definir({ endereco: 'A-02-01-02', sku: 'BROCA', qtd: 1, master: false, quem: 'ana', agora: SABADO }));
  n = await hGira.trocasDaNoite();
  assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[4]), ['FITA'], 'a COLA com a BROCA da GOOD junto');
  ok(eo.definir({ endereco: 'A-02-01-02', sku: 'BROCA', qtd: 0, quem: 'ana', agora: SABADO + 1 }));

  /* ═══ o inventário que não terminou (D18): nenhuma, dito ═══ */
  ok(GCF.salvar(GCF.arquivo(good), { inventario_terminado: false }, 'admin', SABADO));
  n = await hGira.trocasDaNoite();
  r = await pedir();
  assert.deepStrictEqual([n, r.o.propostas, r.o.espera_inventario, r.o.inventario_terminado], [{ ok: true, texto: 'nenhuma troca: espera o 📋 inventário terminado (D18)' }, [], true, false]);
  ok(GCF.salvar(GCF.arquivo(good), { inventario_terminado: true }, 'admin', SABADO));
  n = await hGira.trocasDaNoite();
  assert.strictEqual((await pedir()).o.propostas.length, 1);

  /* ═══ (o Codex, #1415) as casas que não leram (as fixadas, o giro — das duas empresas): nenhuma troca, a lista da semana fica ═══ */
  { const GFIX = require('../lib/galpao-casas-fixas');
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'PRATO', codigo: 'A-02-01-02', quem: 'chefe', agora: SABADO }));
    n = await hGira.trocasDaNoite();
    assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[3]), ['A-02-01-01'], 'a casa fixada do PRATO (com a COLA lá) não entra');
    const guardada2 = fs.readFileSync(ARQ, 'utf8');
    for (const [arq, txt, re] of [
      /* (as daqui tortas: nem dá pra conferir se uma troca da semana terminou — a lista fica, 8b3c) */
      [GFIX.arquivo(gira), '{ torto', /^as 🔁 trocas que terminaram não foram conferidas ou gravadas \(as casas fixadas daqui não leram \(.+\)\) — a lista da semana fica até dar certo$/],
      [GFIX.arquivo(good), '{ torto', /^sem as casas das duas empresas \(as casas fixadas da GOOD Import não leram: .+\): sem saber/],
      [path.join(good, GI.ARQUIVO), '{x', /^sem as casas das duas empresas \(o giro da GOOD Import não leu: .+\): sem saber/],
      [path.join(good, GI.ARQUIVO), null, /^sem as casas das duas empresas \(o giro da GOOD Import ainda não foi calculado\): sem saber/]]) {
      const bom = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null;
      if (txt === null) fs.unlinkSync(arq); else fs.writeFileSync(arq, txt);
      n = await hGira.trocasDaNoite();
      if (bom === null) fs.unlinkSync(arq); else fs.writeFileSync(arq, bom);
      assert.deepStrictEqual([n.ok, re.test(n.erro), fs.readFileSync(ARQ, 'utf8') === guardada2], [false, true, true], JSON.stringify(n));
    }
    ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'PRATO', codigo: '', quem: 'chefe', agora: SABADO }));
    n = await hGira.trocasDaNoite();
    assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[3]), ['A-02-01-02'], 'solta: a posição da COLA volta'); }

  /* ═══ o que não lê não grava nada: a lista da semana passada fica ═══ */
  const guardada = fs.readFileSync(ARQ, 'utf8');
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  n = await hGira.trocasDaNoite();
  assert.deepStrictEqual([n, fs.readFileSync(ARQ, 'utf8') === guardada], [{ ok: false, erro: 'sem a resposta da GOOD Import (caiu): o galpão é das duas — sem ela, nenhuma troca (a posição pode ter o produto dela)' }, true]);
  vizinha = vzOk;
  /* o giro daqui que não lê: nenhuma (nunca "ninguém sai" no escuro) */
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), '{x');
  n = await hGira.trocasDaNoite();
  assert.deepStrictEqual([n.ok, /^o giro da Magazine Girassol não leu \(.+\): sem saber quem quase não sai, nenhuma troca$/.test(n.erro), fs.readFileSync(ARQ, 'utf8') === guardada], [false, true, true], JSON.stringify(n));
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify(Object.assign({}, giroGira, { produtos: null })));
  assert.strictEqual((await hGira.trocasDaNoite()).ok, false, 'o giro sem os produtos');
  fs.unlinkSync(path.join(gira, GI.ARQUIVO));
  assert.deepStrictEqual(await hGira.trocasDaNoite(), { ok: false, erro: 'o giro da Magazine Girassol não leu (ainda não foi calculado): sem saber quem quase não sai, nenhuma troca' }, 'o giro que nunca rodou');
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify(giroGira));
  /* as medidas que não leem: sem a conta do quanto cabe — nenhuma (a lista vazia tomaria o lugar da semana passada) */
  { const arqM = process.env.GALPAO_MEDIDAS_FILE, bom = fs.readFileSync(arqM, 'utf8');
    fs.writeFileSync(arqM, '{ torto');
    n = await hGira.trocasDaNoite();
    fs.writeFileSync(arqM, bom);
    assert.deepStrictEqual([n.ok, /^as medidas das posições não leram \(.+\): sem a conta do quanto cabe, nenhuma troca$/.test(n.erro), fs.readFileSync(ARQ, 'utf8') === guardada], [false, true, true], JSON.stringify(n)); }
  /* o arquivo que não grava (no lugar dele, uma pasta): dito, e a de antes... não há o que ficar */
  { fs.renameSync(ARQ, ARQ + '.bak'); fs.mkdirSync(ARQ);
    n = await hGira.trocasDaNoite();
    assert.deepStrictEqual([n.ok, /^não gravou a lista das 🔁 trocas \(.+\) — fica a da semana passada$/.test(n.erro)], [false, true], JSON.stringify(n));
    fs.rmdirSync(ARQ); fs.renameSync(ARQ + '.bak', ARQ); }

  /* ═══ a caixa com código que sobe: o peso da MAIS PESADA (as peças de cada uma, da contagem daqui) ═══ */
  ok(eg.definir({ endereco: 'A-02-01-02', sku: 'COLA', qtd: 0, quem: 'lucas', agora: SABADO + 10 }));
  ok(eg.guardarCaixa({ caixa: 'CXM-000901', endereco: 'A-02-01-02', de: '', conteudo: { sku: 'COPO', pecas: 12, medida: CX }, quem: 'ana', agora: SABADO + 11 }));
  ok(eg.guardarCaixa({ caixa: 'CXM-000902', endereco: 'A-02-01-02', de: '', conteudo: { sku: 'COPO', pecas: 4, medida: CX }, quem: 'ana', agora: SABADO + 12 }));
  { const arqP = path.join(gira, 'galpao-pesos.json');
    fs.writeFileSync(arqP, JSON.stringify({ skus: { COPO: { bruto: 2.5, liquido: 2.4 } } }));
    n = await hGira.trocasDaNoite();
    assert.deepStrictEqual(curto((await pedir()).o).map((x) => x[4]), ['FITA'], 'a caixa de 12 × 2,5 kg = 30 kg não sobe pro nível 03');
    fs.writeFileSync(arqP, JSON.stringify({ skus: { COPO: { bruto: 2, liquido: 1.9 } } }));
    n = await hGira.trocasDaNoite();
    r = await pedir();
    assert.deepStrictEqual([curto(r.o).map((x) => x[4]), r.o.propostas[0].sobe.caixas, r.o.propostas[0].sobe.qtd, 'peso_nao_sabido' in r.o.propostas[0]], [['COPO'], 2, 16, false], JSON.stringify(r.o));
    fs.unlinkSync(arqP); }

  /* ═══ (o Codex, #1417) a troca da lista velha que termina ENQUANTO a conta nova roda: a casa grava antes de a lista trocar; e, se não
     grava, a lista fica ═══ */
  { const GFIX = require('../lib/galpao-casas-fixas');
    const velha = { em: new Date(SABADO - 7 * 86400000).toISOString(), propostas: [{ empresa: 'girassol', sku: 'LUM', de: 'A-02-03-01', para: 'A-02-01-01', sobe: { sku: 'FITA', qtd: 20 } }], resumo: { trocas: 1 }, avisos: [] };
    const guarda = fs.readFileSync(ARQ, 'utf8'), arqEst = path.join(gira, 'galpao-estoque.json'), estAntes = fs.readFileSync(arqEst, 'utf8');
    for (const falha of [false, true]) {
      ok(GT.gravar(ARQ, velha));
      fs.writeFileSync(arqEst, estAntes);
      ok(eg.definir({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 1, master: false, quem: 'lucas', agora: SABADO + 20 }));   /* (a LUM já desceu) */
      try { fs.unlinkSync(GFIX.arquivo(gira)); } catch (e) { /* (não tinha) */ }
      /* no meio da conta nova (a leitura da vizinha), a FITA sai: a troca da lista velha termina (e, na falha, a vizinha cai: a casa
         dela não dá pra conferir) */
      let caiu = false;
      vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => {
        if (caiu) return { st: 500, corpo: { ok: false, erro: 'caiu' } };
        if (a[1] === '/localizacao-espaco') {
          ok(eg.definir({ endereco: 'A-02-01-01', sku: 'FITA', qtd: 0, quem: 'lucas', agora: SABADO + 21 }));
          const r = await hGood.atender(...a);
          caiu = falha;
          return r;
        }
        return hGood.atender(...a);
      } } };
      n = await hGira.trocasDaNoite();
      vizinha = vzOk;
      if (falha) {
        assert.deepStrictEqual([n, GT.ler(ARQ).lista.em, GFIX.ler(GFIX.arquivo(gira)).fixas], [{ ok: false, erro: 'as 🔁 trocas que terminaram não foram conferidas ou gravadas (sem as casas fixadas da GOOD Import (caiu)) — a lista da semana fica até dar certo' }, velha.em, {}]);
      } else {
        assert.deepStrictEqual([n.ok, / · 🏠 a casa nova de 1 troca gravada$/.test(n.texto), GFIX.ler(GFIX.arquivo(gira)).fixas.LUM && GFIX.ler(GFIX.arquivo(gira)).fixas.LUM.codigo, GT.ler(ARQ).lista.em],
          [true, true, 'A-02-01-01', new Date(SABADO).toISOString()], JSON.stringify(n));
      }
    }
    fs.writeFileSync(arqEst, estAntes);
    try { fs.unlinkSync(GFIX.arquivo(gira)); } catch (e) { /* (não tinha) */ }
    fs.writeFileSync(ARQ, guarda); }

  /* ═══ o GET com o arquivo torto: erro (nunca "nenhuma troca" calado) ═══ */
  for (const torto of ['{ x', '{}', JSON.stringify({ em: 'ontem', propostas: [], resumo: {} }), JSON.stringify({ em: '2026-12-19T06:40:00.000Z', propostas: {}, resumo: {} }), JSON.stringify({ em: '2026-12-19T06:40:00.000Z', propostas: [] }), 'null']) {
    fs.writeFileSync(ARQ, torto);
    r = await pedir();
    assert.deepStrictEqual([r.st, r.o.ok, /^o arquivo das 🔁 trocas está estragado/.test(r.o.erro)], [500, false, true], torto);
  }
  fs.writeFileSync(ARQ, guardada);
  assert.strictEqual((await pedir()).st, 200);

  /* ═══ a etapa da madrugada: pelo WMS da empresa (lib/checkout/galpao-vizinha › propria) ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    const GV = require('../lib/checkout/galpao-vizinha');
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
    const solta = [bloq('http'), bloq('https')];
    let resposta = { ok: true, texto: '1 troca pra esta semana — 42 idas ao alto a menos por semana' };
    const chamou = [];
    GV._limpar();
    GV.registrar('girassol', 'local', { atender: async () => ({ st: 500, corpo: {} }), trocasDaNoite: async () => { chamou.push('girassol'); return resposta; } });
    const etapa = (no) => no.etapas.find((x) => x.nome === 'as 🔁 trocas de lugar da semana');
    let n1, n2, n3, nGood, nAmb;
    try {
      n1 = await NE.criar({ empresa: 'girassol', pecas: pecasFalsas() }).rotinaNoturna('teste');
      resposta = { ok: false, erro: 'sem a resposta da GOOD Import (caiu)' };
      n2 = await NE.criar({ empresa: 'girassol', pecas: pecasFalsas() }).rotinaNoturna('teste');
      resposta = null;
      n3 = await NE.criar({ empresa: 'girassol', pecas: pecasFalsas() }).rotinaNoturna('teste');
      nGood = await NE.criar({ empresa: 'good', pecas: pecasFalsas() }).rotinaNoturna('teste');
      nAmb = await NE.criar({ empresa: 'amb', pecas: pecasFalsas() }).rotinaNoturna('teste');
    } finally { solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; GV._limpar(); }
    assert.deepStrictEqual([etapa(n1).estado, etapa(n1).detalhe], ['ok', '1 troca pra esta semana — 42 idas ao alto a menos por semana']);
    assert.deepStrictEqual([etapa(n2).estado, etapa(n2).detalhe], ['erro', 'sem a resposta da GOOD Import (caiu)']);
    assert.deepStrictEqual([etapa(n3).estado, etapa(n3).detalhe], ['erro', 'sem resposta']);
    assert.deepStrictEqual([etapa(nGood).estado, etapa(nGood).detalhe], ['ok', 'o WMS desta empresa não está montado neste processo — sem troca'], 'a GOOD sem o WMS montado aqui');
    assert.deepStrictEqual([etapa(nAmb).estado, etapa(nAmb).detalhe], ['ok', 'o WMS está desligado pra esta empresa (a ficha) — sem troca']);
    assert.deepStrictEqual(chamou, ['girassol', 'girassol', 'girassol']);
    /* depois do giro (a classe nova), antes dos pesos */
    const nomes = n1.etapas.map((x) => x.nome);
    assert.strictEqual(nomes.indexOf('as 🔁 trocas de lugar da semana'), nomes.indexOf('o giro de cada produto') + 1, nomes.join(' | ')); }
  /* as três empresas se apresentam com a lista da madrugada (a peça única das rotas de operação) */
  assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes("lancamentosDesde: _rotasGalpaoLocal.lancamentosDesde, trocasDaNoite: _rotasGalpaoLocal.trocasDaNoite,"), 'o WMS da empresa não entrega a lista da madrugada');

  _fim = true;
  console.log('ok — 🔁 as trocas da semana: o GET lê a guardada (qualquer sessão, só GET, nunca calculada vazia, a torta é erro); a madrugada só no sábado de São Paulo calcula e guarda (a semana lê a guardada); o C sem visita antes do C; o peso de quem sobe; a lista aberta; o da outra empresa na posição; o inventário que não terminou; o que não lê (a vizinha, o giro, as listas, o arquivo) não grava; a etapa da madrugada pelo WMS da empresa');
  process.exit(0);   /* (a madrugada montada deixa relógios no ar) */
})().catch((e) => { console.error(e); process.exit(1); });
