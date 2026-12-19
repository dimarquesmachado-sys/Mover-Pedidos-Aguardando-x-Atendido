'use strict';
/* 17/12 — ⬇️ A REPOSIÇÃO, A ROTA (passo 8b1b do docs/NORTE-ESTOQUE-INTELIGENTE.md): GET <prefixo>/localizacao-reposicao, com as peças
   de produção (lib/checkout/rotas-galpao-local, lib/galpao-reposicao, lib/galpao-casa, lib/galpao-separacao, lib/galpao-estoque, a
   planta e as medidas). Confere: a sessão (qualquer uma), só GET; a casa do produto e o que tem nela; a DEMANDA DA FILA do checkout (o
   pedido no manifesto, o kit nos componentes, o conferido e o Full fora — e o pedido numa lista aberta conta uma vez); a reserva pelo
   LIVRE (a caixa que a lista aberta abriu não desce; a posição com menos caixas primeiro); a cor (D20: 🔴 a urgente, 🟡 a normal); a
   casa da outra empresa fora; a vizinha fora (502) e o livre que não lê (nada proposto); e que é leitura (a contagem não muda). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-reposicao-rota-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const GS = require('../lib/galpao-separacao');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 17, 15, 0, 0);
const CX = { l: 40, a: 30, p: 30 };

(async () => {
  /* o galpão: a rua A, prédios 02 e 03, níveis 1 a 3 (o 1 é o chão), 2 aptos; as alturas do prédio A-02 (o que cabe vira número) */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  assert.ok(require('../lib/galpao-medidas').salvar({ codigo: 'A-02', mudancas: [{ campo: 'altura', nivel: 2, valor: '150' }, { campo: 'altura', nivel: 3, valor: '300' }, { campo: 'altura', nivel: 4, valor: '450' },
    { campo: 'altura', nivel: 5, valor: '520' }, { campo: 'altura', nivel: 6, valor: '600' }] }, 'teste', AG).ok);
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const mk = (dir) => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const eg = mk(gira), eo = mk(good);
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  /* a LUM (A): 2 soltas na casa (o chão, A-02-01-02); na reserva, 1 caixa master de 10 na A-02-03-01 e 2 na A-02-03-02 */
  ok(eg.definir({ endereco: 'A-02-01-02', sku: 'LUM', qtd: 2, master: false, quem: 'lucas', agora: AG }));
  ok(eg.definir({ endereco: 'A-02-03-01', sku: 'LUM', qtd: 10, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 1000 }));
  ok(eg.definir({ endereco: 'A-02-03-02', sku: 'LUM', qtd: 20, master: true, por_caixa: 10, medida: CX, quem: 'lucas', agora: AG + 2000 }));
  /* a GOOD: a BROCA com casa no chão do prédio A-03 */
  ok(eo.definir({ endereco: 'A-03-01-01', sku: 'BROCA', qtd: 1, master: false, quem: 'ana', agora: AG }));
  const pr = (extra) => Object.assign({ classe: 'A', visitas_dia: 3, pecas_dia: 6, pecas_visita_p95: 4, fluxo_cm3_dia: 2000, volume_peca_cm3: 3600 }, extra || {});
  fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-17T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { LUM: pr() } }));
  fs.writeFileSync(path.join(good, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-17T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos: { BROCA: pr({ classe: 'B' }) } }));
  /* a fila do checkout da Girassol: o pedido 501 (10 LUM), o 502 conferido (fora), o 503 do Full (fora), o 504 com o kit (2 LUM nos
     componentes) */
  const pedido = (id, itens, extra) => { fs.mkdirSync(path.join(gira, String(id)), { recursive: true }); fs.writeFileSync(path.join(gira, String(id), 'pedido.json'), JSON.stringify({ id, itens })); return [String(id), Object.assign({ numero: 'N' + id }, extra || {})]; };
  const man = Object.fromEntries([pedido(501, [{ sku: 'LUM', qtd: 10 }]), pedido(502, [{ sku: 'LUM', qtd: 50 }]), pedido(503, [{ sku: 'LUM', qtd: 70 }], { full_ml: true }),
    pedido(504, [{ sku: 'KIT-LUM', qtd: 1, tipo: 'kit', componentes: [{ sku: 'lum', qtd: 2 }] }])]);
  fs.writeFileSync(path.join(gira, 'manifest.json'), JSON.stringify(man));
  fs.writeFileSync(path.join(gira, 'conferidos.json'), JSON.stringify({ 502: { em: 'x' } }));
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    /* (o readJson de produção — lib/checkout/base-funcoes: qualquer erro vira o padrão, calado) */
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'chefe' } : c === 'est' ? { nome: 'lucas' } : null), souAdmin: (q) => q === 'chefe',
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: viz,
    /* (8b1d1) a planta: a posição que saiu dela e a planta que não lê */
    posicaoNaPlanta: (c) => (foraDaPlanta.has(c) ? { existe: false, erro: c + ' saiu da planta', certo: 'A-02-01-01' } : { existe: true }), erroDaPlanta: () => plantaErro });
  let vizinha = null, plantaErro = null;
  const foraDaPlanta = new Set();
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null));
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  const pedir = async (cookie, method) => { const res = {}; await hGira({ headers: { cookie: cookie || 'est' } }, res, new URL('http://x/girassol/localizacao-reposicao'), method || 'GET'); return res; };
  const resumo = (x) => [x.sku, x.prioridade, x.motivo, x.casa, x.tem, x.descer.map((d) => d.posicao + ':' + d.pecas), x.falta_onda];

  /* o pedido: a sessão; só GET */
  assert.strictEqual((await pedir('nao')).st, 401);
  assert.strictEqual((await pedir('est', 'POST')).st, 405);
  /* (8b1d2) a tela ⬇️ Reposição: o GET do caminho do fazer */
  { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.b = b; } };
    await hGira({ headers: { cookie: 'est' } }, res, new URL('http://x/girassol/localizacao-repor'), 'GET');
    assert.ok(res.st === 200 && /<h1>⬇️ Reposição<\/h1>/.test(res.b) && res.h['Cache-Control'] === 'no-store', 'a tela'); }

  /* ⬇️ a LUM: 2 na casa; a fila pede 12 (o 501 e o kit do 504; o conferido e o Full fora) → URGENTE (🔴): desce até 12 + o mínimo (12
     peças = 2 dias), a posição com MENOS caixas primeiro (A-02-03-01, 1 caixa), depois a outra. Qualquer sessão (o estoquista) */
  const antes = fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8');
  let r = await pedir();
  assert.strictEqual(r.st, 200, JSON.stringify(r.o));
  assert.deepStrictEqual([r.o.reposicoes.map(resumo), r.o.casas, r.o.cobertas, r.o.avisos, r.o.inventario_terminado],
    [[['LUM', 'vermelha', 'repor', 'A-02-01-02', 2, ['A-02-03-01:10', 'A-02-03-02:10', 'A-02-03-02:10'], 0]], 1, 0, [], false], JSON.stringify(r.o));
  assert.deepStrictEqual([r.o.reposicoes[0].nivel, r.o.reposicoes[0].fica, r.o.reposicoes[0].urgente], [24, 22 + 10, true], 'até 24 (12 + o mínimo de 12): 2 → 12 → 22 → 32');
  assert.strictEqual(fs.readFileSync(path.join(gira, 'galpao-estoque.json'), 'utf8'), antes, 'é leitura: a contagem não muda');
  /* a GOOD tem a casa dela: não aparece na reposição da Girassol */
  assert.ok(r.o.reposicoes.every((x) => x.sku !== 'BROCA'));

  /* a fila sem o 501 e o 504: a casa (2) abaixo do mínimo (12), sem pedido → a NORMAL (🟡), até o alvo */
  const man2 = Object.assign({}, man); delete man2[501]; delete man2[504];
  fs.writeFileSync(path.join(gira, 'manifest.json'), JSON.stringify(man2));
  r = await pedir();
  assert.deepStrictEqual(r.o.reposicoes.map((x) => [x.sku, x.prioridade, x.urgente, x.descer[0] && x.descer[0].posicao]), [['LUM', 'amarela', false, 'A-02-03-01']], JSON.stringify(r.o.reposicoes));
  fs.writeFileSync(path.join(gira, 'manifest.json'), JSON.stringify(man));

  /* 📦 a LISTA ABERTA do pedido 501: leva a caixa FECHADA da A-02-03-01 inteira (a regra 3b: a caixa de 10 cabe nos 10) — essa caixa não
     desce mais; a demanda é a mesma (o pedido na lista e na fila conta UMA vez — nada separado ainda) */
  const sep = GS.criar({ arquivo: path.join(gira, 'galpao-separacao.json'), estoque: eg, ehDefeito: (e) => /^K-/.test(e) });
  const L = ok(sep.criarLista({ pedidos: [{ id: '501', numero: 'N501', marketplace: 'ml', itens: [{ sku: 'LUM', qtd: 10 }] }], quem: 'lucas', agora: AG + 5000 })).lista;
  assert.deepStrictEqual(L.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd), ['A-02-03-01:10'], 'a lista: a caixa fechada inteira');
  /* o livre (lib/galpao-separacao › livres): a caixa escolhida sai; com quando a posição foi contada */
  assert.deepStrictEqual(ok(sep.livres(['LUM'])).livres.LUM.map((x) => [x.endereco, x.livre, x.master, x.pc, x.contado_em]),
    [['A-02-01-02', 2, false, null, new Date(AG).toISOString()], ['A-02-03-02', 20, true, 10, new Date(AG + 2000).toISOString()]]);
  assert.deepStrictEqual([ok(sep.livres([])).livres, ok(sep.livres(null)).livres], [{}, {}]);
  r = await pedir();
  assert.deepStrictEqual(r.o.reposicoes.map(resumo), [['LUM', 'vermelha', 'repor', 'A-02-01-02', 2, ['A-02-03-02:10', 'A-02-03-02:10'], 0]], 'a caixa que a lista escolheu não desce: as 2 da A-02-03-02 — ' + JSON.stringify(r.o.reposicoes));
  /* separada a caixa (10 do 501): sai da demanda (12 → 2, o kit do 504) — a casa (2) cobre: não é mais urgente; abaixo do mínimo, 🟡 */
  ok(sep.bipar({ id: L.id, endereco: 'A-02-03-01', sku: 'LUM', qtd: 10, envio: 'env-repo-0001', quem: 'lucas', agora: AG + 6000 }));
  r = await pedir();
  /* (sem o alvo: a casa da GOOD fica no prédio sem medida, a área de picking não se sabe — 6f; a normal desce UMA caixa, dito) */
  assert.deepStrictEqual([r.o.reposicoes.map(resumo), r.o.reposicoes[0].avisos], [[['LUM', 'amarela', 'repor', 'A-02-01-02', 2, ['A-02-03-02:10'], 0]], ['sem o alvo da casa (sem o volume da peça): desce uma caixa só']],
    'o separado não conta: ' + JSON.stringify(r.o.reposicoes));

  /* ═══ (8b1d1) ⬇️ FAZER A REPOSIÇÃO — POST /localizacao-repor: a caixa bipada aberta na casa, conferida contra a reposição de agora ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 1, predioAte: 1, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');   /* (a área de defeito: K) */
  const repor = async (corpo, cookie) => { const res = {}; await hGira({ headers: { cookie: cookie || 'est' }, corpo }, res, new URL('http://x/girassol/localizacao-repor'), 'POST'); return res; };
  const LUM = (extra) => Object.assign({ sku: 'LUM', de: 'A-02-03-02', para: 'A-02-01-02' }, extra || {});
  const arqEst = path.join(gira, 'galpao-estoque.json'), estAntes = fs.readFileSync(arqEst, 'utf8');
  assert.strictEqual((await repor(LUM(), 'nao')).st, 401);
  /* as recusas — nada aberto */
  const recusa = async (corpo, st, erro) => { const x = await repor(corpo); assert.deepStrictEqual([x.st, x.o.erro], [st, erro], JSON.stringify(x.o)); return x; };
  await recusa(LUM({ para: 'Z-99-01-01' }), 400, 'Z-99-01-01 não está cadastrado — imprima a etiqueta em 🏷️ Endereços primeiro');
  await recusa(LUM({ para: 'A-02-01-01' }), 400, 'A-02-01-01 não é a casa de LUM (a casa é A-02-01-02) — nada foi aberto');
  let x = await recusa(LUM({ de: 'A-02-02-01' }), 409, 'a caixa de A-02-02-01 não está na reposição de agora — desça uma caixa de A-02-03-02 (nada foi aberto)');
  assert.deepStrictEqual([x.o.mudou, x.o.descer.map((d) => d.posicao + ':' + d.pecas)], [true, ['A-02-03-02:10']], 'diz quais descer');
  await recusa(LUM({ caixa: 'CXM-000123' }), 409, 'CXM-000123 não está na reposição de agora — desça uma caixa de A-02-03-02 (nada foi aberto)');
  await recusa(LUM({ sku: 'BROCA' }), 409, 'BROCA não precisa de reposição agora (a casa cobre) — nada foi aberto');
  await recusa(LUM({ sku: '' }), 400, 'falta o SKU do produto');
  await recusa(LUM({ de: 'K-01-01-01' }), 400, 'K-01-01-01 é área de DEFEITO — a reposição é do estoque bom (nada foi aberto)');
  foraDaPlanta.add('A-02-01-02');
  x = await recusa(LUM(), 400, 'A-02-01-02 saiu da planta (a etiqueta do A-02-01-02 saiu de uso: lance no A-02-01-01)');
  assert.strictEqual(x.o.fora, true);
  foraDaPlanta.clear();
  plantaErro = 'planta torta';
  await recusa(LUM(), 409, 'a planta do galpão não pôde ser lida (planta torta) — sem saber o que é área de defeito, a reposição fica parada; chame o suporte');
  plantaErro = null;
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'fora do ar' } }) } };
  x = await repor(LUM());
  assert.deepStrictEqual([x.st, /^a reposição de agora não leu \(sem a resposta da GOOD Import \(fora do ar\): .+\) — nada foi aberto$/.test(x.o.erro)], [502, true], JSON.stringify(x.o));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  /* a casa que não recebe caixa agora (a da GOOD, pela vizinha — a dona: sem a medida da casa), dita */
  x = await repor({ sku: 'BROCA', de: 'A-02-03-02', para: 'A-03-01-01', empresa: 'good' });
  assert.deepStrictEqual([x.st, x.o.mudou, /^a casa A-03-01-01 não recebe caixa agora: .+ — nada foi aberto$/.test(x.o.erro), x.o.empresa], [409, true, true, 'good'], JSON.stringify(x.o));
  /* a casa com OUTRA pessoa nela (a posse, como o ➡️ Mover): recusado até tirar */
  const Pres = require('../lib/galpao-presenca');
  Pres.estou({ codigo: 'A-02-01-02', empresa: 'girassol', quem: 'adriano', agora: AG });
  x = await repor(LUM());
  assert.deepStrictEqual([x.st, x.o.ocupada && x.o.ocupada.map((o) => o.codigo + ':' + o.quem)], [409, ['A-02-01-02:adriano']], JSON.stringify(x.o));
  Pres.sai({ empresa: 'girassol', quem: 'adriano' });
  assert.strictEqual(fs.readFileSync(arqEst, 'utf8'), estAntes, 'as recusas não mexeram na contagem');
  /* ABRE a caixa de A-02-03-02 na casa: 2 → 12 soltas; a origem 20 → 10 (o envio guardado) */
  x = await repor(LUM({ envio: 'repor-000000001' }));
  assert.deepStrictEqual([x.st, x.o.de, x.o.para, x.o.pecas, x.o.caixa, x.o.lancamento.motivo], [200, { endereco: 'A-02-03-02', qtd: 10 }, { endereco: 'A-02-01-02', qtd: 12 }, 10, null, '⬇️ reposição: 📦 caixa master aberta na casa'], JSON.stringify(x.o));
  const lan = x.o.lancamento;
  /* (19/12, 10e1) a cor da reposição na hora (aqui 🟡: a casa abaixo do mínimo, a fila coberta) vai na linha do histórico */
  assert.strictEqual(ok(eg.lancamentosDesde({ tipos: ['mover'], desde: '' })).linhas.filter((l) => l.id === lan.id).map((l) => l.prioridade).join(), 'amarela', 'a cor no histórico');
  /* (19/12, 8b4c) a casa aberta não está pra contar (a LUM contada agora): `contar` null — a conta da 🔢 contagem cíclica, a mesma da 📋 fila */
  assert.deepStrictEqual([x.o.contar, x.o.contar_erro], [null, undefined], 'contar: ' + JSON.stringify([x.o.contar, x.o.contar_erro]));
  /* a reposição se refaz: a casa (12) não está mais abaixo do mínimo (12), e a fila (2) cobre → nada a descer — a mesma caixa de novo
     é recusada (não desce o que já desceu); o mesmo envio, o que foi feito (a resposta que se perdeu) */
  r = await pedir();
  assert.deepStrictEqual([r.o.reposicoes, r.o.cobertas], [[], 1], JSON.stringify(r.o.reposicoes));
  await recusa(LUM(), 409, 'LUM não precisa de reposição agora (a casa cobre) — nada foi aberto');
  x = await repor(LUM({ envio: 'repor-000000001' }));
  assert.deepStrictEqual([x.st, x.o.repetido, x.o.para, x.o.contar], [200, true, { endereco: 'A-02-01-02', qtd: 12 }, null], 'a repetição também diz (8b4c)');
  /* o ↩️ Desfazer (o de quem fez) devolve: a casa 2, a reserva 20 — e a reposição volta */
  ok(eg.desfazer({ quem: 'lucas', id: lan.id, agora: AG + 7000 }));
  r = await pedir();
  assert.deepStrictEqual(r.o.reposicoes.map(resumo), [['LUM', 'amarela', 'repor', 'A-02-01-02', 2, ['A-02-03-02:10'], 0]]);
  /* (o Codex, #1393) AO MESMO TEMPO: a conta espera a vizinha — o que acontece NO MEIO não passa. `noMeio` roda dentro da espera de
     um pedido (a vizinha respondendo), antes de ele voltar */
  let noMeio = null;
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (...a) => { if (noMeio) { const f = noMeio; noMeio = null; await f(); } return hGood.atender(...a); } } };
  /* outra reposição abriu a caixa na casa no meio (2 → 12): a conta deste era da casa com 2 — refeita com o estoque de agora (síncrona
     até gravar), a casa não precisa mais: recusado, nada aberto em dobro (nem passando da capacidade) */
  let deOutro = null;
  noMeio = async () => { deOutro = await repor(LUM({ envio: 'repor-000000002' })); };
  x = await repor(LUM({ envio: 'repor-000000003' }));
  assert.deepStrictEqual([deOutro.st, deOutro.o.para, x.st, x.o.mudou, x.o.erro], [200, { endereco: 'A-02-01-02', qtd: 12 }, 409, true,
    'a casa A-02-01-02 ou a reserva mudou agora (outra caixa aberta nela, a separação, uma lista) — LUM não precisa mais dessa caixa (nada foi aberto)'], JSON.stringify([deOutro.o, x.o]));
  assert.deepStrictEqual([eg.ondeEsta('LUM').locais.find((l) => l.endereco === 'A-02-01-02').qtd, eg.ondeEsta('LUM').locais.find((l) => l.endereco === 'A-02-03-02').qtd], [12, 10], 'uma caixa só');
  ok(eg.desfazer({ quem: 'lucas', id: deOutro.o.lancamento.id, agora: AG + 8000 }));
  /* uma LISTA de separação escolheu a caixa no meio (o pedido de 20: as 2 da casa e 18 das caixas de A-02-03-02): ela não desce (a
     conta lê o livre depois da vizinha; e de novo, com o estoque de agora, logo antes de abrir) */
  let L2 = null;
  noMeio = async () => { L2 = ok(sep.criarLista({ pedidos: [{ id: '778', numero: 'N778', marketplace: 'ml', itens: [{ sku: 'LUM', qtd: 20 }] }], quem: 'ana', agora: AG + 8500 })).lista; };
  x = await repor(LUM());
  assert.deepStrictEqual([x.st, x.o.mudou, x.o.erro], [409, true, 'a casa A-02-01-02 não recebe caixa agora: nenhuma caixa do produto na reserva — nada foi aberto'], JSON.stringify(x.o));
  assert.strictEqual(eg.ondeEsta('LUM').locais.find((l) => l.endereco === 'A-02-01-02').qtd, 2, 'nada aberto');
  ok(sep.cancelar({ id: L2.id, quem: 'ana', agora: AG + 8600 }));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  r = await pedir();
  assert.deepStrictEqual(r.o.reposicoes.map(resumo), [['LUM', 'amarela', 'repor', 'A-02-01-02', 2, ['A-02-03-02:10'], 0]], 'tudo como antes');

  /* o que não lê: a vizinha fora (502 — as casas são das duas); o registro dos finalizados ilegível (o livre não lê: nada proposto) */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'fora do ar' } }) } };
  r = await pedir();
  assert.deepStrictEqual([r.st, /^sem a resposta da GOOD Import \(fora do ar\): as casas são escolhidas com as duas empresas/.test(r.o.erro)], [502, true], JSON.stringify(r.o));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  fs.renameSync(path.join(gira, 'galpao-separacao.json'), path.join(gira, 'galpao-separacao.json.bak'));
  fs.writeFileSync(path.join(gira, 'galpao-separacao.json'), '{ torto');
  r = await pedir();
  assert.deepStrictEqual([r.st, /^o que está livre em cada posição não leu \(.+\): sem saber o que as listas reservaram, nenhuma reposição é proposta$/.test(r.o.erro)], [500, true], JSON.stringify(r.o));
  fs.renameSync(path.join(gira, 'galpao-separacao.json.bak'), path.join(gira, 'galpao-separacao.json'));
  /* o giro da GOOD que não lê: dito (as casas dela ficam de fora) — a da Girassol segue */
  const giroGood = fs.readFileSync(path.join(good, GI.ARQUIVO), 'utf8');
  fs.writeFileSync(path.join(good, GI.ARQUIVO), '{ torto');
  r = await pedir();
  assert.deepStrictEqual([r.st, r.o.reposicoes.length, r.o.avisos.length === 1 && /^o giro da GOOD Import não leu \(.+\): as casas dela ficam de fora$/.test(r.o.avisos[0])], [200, 1, true], JSON.stringify(r.o.avisos));
  fs.writeFileSync(path.join(good, GI.ARQUIVO), giroGood);
  /* (o Codex, #1390) A FILA QUE NÃO LÊ — os arquivos de verdade, estragados (o readJson devolveria a fila vazia, calado): a urgência não
     se sabe, dita — vale o mínimo (a casa de 2 abaixo de 12: 🟡) */
  const arqMan = path.join(gira, 'manifest.json'), arqConf = path.join(gira, 'conferidos.json'), arq501 = path.join(gira, '501', 'pedido.json'), arq504 = path.join(gira, '504', 'pedido.json');
  const guardado = Object.fromEntries([arqMan, arqConf, arq501, arq504].map((f) => [f, fs.readFileSync(f, 'utf8')]));
  const naoLe = async (mexe, porque) => {
    mexe();
    const rr = await pedir();
    for (const f of Object.keys(guardado)) fs.writeFileSync(f, guardado[f]);
    assert.deepStrictEqual([rr.st, rr.o.avisos, rr.o.reposicoes.map((x) => [x.prioridade, x.urgente])],
      [200, ['a fila do checkout não leu (' + porque + '): a urgência não se sabe — só o mínimo vale'], [['amarela', false]]], porque + ' — ' + JSON.stringify(rr.o));
  };
  await naoLe(() => fs.writeFileSync(arqMan, '{ torto'), 'manifest.json com o conteúdo estragado');
  await naoLe(() => fs.writeFileSync(arqMan, '[1]'), 'o manifesto não é um mapa de pedidos');
  await naoLe(() => fs.writeFileSync(arqConf, 'null'), 'a lista de finalizados não é um mapa de pedidos');
  await naoLe(() => fs.writeFileSync(arq501, '{ torto'), 'pedido.json com o conteúdo estragado');
  await naoLe(() => fs.unlinkSync(arq504), 'o pedido 504 da fila sem o pedido.json com os itens');
  await naoLe(() => fs.writeFileSync(arq504, JSON.stringify({ id: 504 })), 'o pedido 504 da fila sem o pedido.json com os itens');
  /* o manifesto que AINDA NÃO EXISTE (o checkout novo) é a fila vazia, sem aviso — e o conferidos.json que não existe, nenhum finalizado */
  fs.unlinkSync(arqMan); fs.unlinkSync(arqConf);
  r = await pedir();
  assert.deepStrictEqual([r.st, r.o.avisos, r.o.reposicoes.map((x) => [x.prioridade, x.urgente])], [200, [], [['amarela', false]]], JSON.stringify(r.o));
  for (const f of Object.keys(guardado)) fs.writeFileSync(f, guardado[f]);

  /* (o Codex, #1390) A CASA FIXADA ONDE TEM OUTRO PRODUTO: o admin fixa a LUM na A-02-01-02 e a GOOD guarda a BROCA ali — o porta-palete
     é de um produto só: nada desce (a medida é a da posição inteira), dito */
  const fixar = {};
  await hGira({ headers: { cookie: 'ok' }, corpo: { sku: 'LUM', codigo: 'A-02-01-02' } }, fixar, new URL('http://x/girassol/localizacao-casa-fixar'), 'POST');
  assert.strictEqual(fixar.st, 200, JSON.stringify(fixar.o));
  ok(eo.definir({ endereco: 'A-02-01-02', sku: 'BROCA', qtd: 3, master: false, quem: 'ana', agora: AG + 9000 }));
  r = await pedir();
  assert.deepStrictEqual(r.o.reposicoes.map((x) => [x.sku, x.prioridade, x.motivo, x.casa, x.tem, x.descer.length, x.avisos.slice(-1)]),
    [['LUM', null, 'casa_ocupada', 'A-02-01-02', 2, 0, ['na casa A-02-01-02 tem outro produto contado (BROCA): nada desce pra lá — confira a casa']]], JSON.stringify(r.o));

  _fim = true;
  console.log('ok — ⬇️ reposição, a rota: a casa e o que tem nela, a demanda da fila (conferido e Full fora, o kit nos componentes, a lista e a fila uma vez, o separado sai), a reserva pelo livre (a caixa que a lista abriu não desce; menos caixas primeiro), 🔴 a urgente e 🟡 a normal, a outra empresa fora, a vizinha e o livre que não leem, e que é leitura; (8b1d1) o ⬇️ fazer: a caixa da conta aberta na casa (a casa, a caixa e a planta conferidas; a posse; o envio; o desfazer)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
