'use strict';
/* 12/12 — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (lib/galpao-pesos — passos 5 e 6 do WMS). O dono: "Hj ja da pra saber os pesos e termos
   uma noção de cada predio? Depois a gente define os limites?". Prova, com a peça de produção (arquivos temporários, o Bling de mentira):
     A  a rodada: só os contados com peça (o zerado não; o sem id conta à parte); o detalhe do Bling (o bruto e o líquido, em kg; zero ou
        sem o campo = sem peso, nunca 0); o 404 = não achado; os nunca lidos primeiro, depois os mais velhos; relido depois de 30 dias e
        quando o id muda; o teto por noite; a pausa entre um e outro; o Bling que pára no meio (o lido fica, o resto na próxima); o
        arquivo que não lê (nada lido, nada gravado); a contagem que não lê; duas rodadas juntas; o andamento (estado) e a linha (texto);
     B  a madrugada (lib/checkout/noturna-empresa): a etapa antes das fotos, a que pára é erro; a rota do admin (o andamento, o "agora",
        o "já está rodando", sem admin 404); as três empresas montam a peça. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const GP = require('../lib/galpao-pesos');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-pesos-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 12, 5, 0, 0);
const agora = () => t;
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const prod = (pb, pl) => ({ ok: true, status: 200, data: { data: { id: 1, pesoBruto: pb, pesoLiquido: pl } } });

(async () => {
  /* ═══ A — a rodada ═══ */
  const dir = path.join(tmp, 'a');
  const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const conta = (end, sku, qtd, id) => ok(e.definir({ endereco: end, sku, qtd, quem: 'conta', agora: (t += 1000), produto: id ? { id, nome: 'Produto ' + sku } : undefined }));
  conta('A-01-01-01', 'P1', 5, '111'); conta('A-01-01-02', 'P1', 2, '111');
  conta('A-02-01-01', 'P2', 3, '222');
  conta('A-03-01-01', 'P3', 4, '333'); conta('A-03-01-01', 'P3', 0, '333');   /* (zerado: não está no galpão) */
  conta('A-04-01-01', 'P4', 2, null);   /* (sem o id do Bling na contagem) */
  conta('A-05-01-01', 'P5', 1, '555');
  const respostas = { 111: prod(12.5, '12,0'), 222: prod(0), 555: { ok: false, status: 404, data: null } };
  const pedidos = [];
  let falhaEm = null, pausas = 0;
  const blingGet = async (u) => { pedidos.push(u); const id = u.split('/').pop(); if (falhaEm === id) return { ok: false, status: 429, data: null, limite: true }; return respostas[id] || { ok: true, status: 200, data: { data: null } }; };
  const G = GP.criar({ CACHE_DIR: dir, blingGet, agora, dorme: async () => { pausas++; }, pausaMs: 0 });
  let r = await G.rodar();
  assert.deepStrictEqual([r, pedidos, pausas], [{ contados: 4, lidos: 3, com_peso: 1, sem_peso: 1, nao_achados: 1, sem_id: 1, faltam: 0 },
    ['/produtos/111', '/produtos/222', '/produtos/555'], 2], 'só os contados com peça e com id, uma pausa entre um e outro');
  assert.deepStrictEqual(ok(G.pesos()).pesos, {
    P1: { bruto: 12.5, liquido: 12, em: new Date(t).toISOString() },
    P2: { bruto: null, liquido: null, em: new Date(t).toISOString() },
    P5: { bruto: null, liquido: null, em: new Date(t).toISOString(), nao_achado: true } }, 'o peso do Bling em kg; zero = sem peso (nunca 0); o 404 = não achado');
  assert.deepStrictEqual(ok(G.pesos(['P1', 'P9'])).pesos, { P1: { bruto: 12.5, liquido: 12, em: new Date(t).toISOString() } }, 'só os pedidos');
  assert.strictEqual(GP.texto(r), '3 produto(s) lido(s) (1 com peso, 1 sem peso no Bling, 1 não achado(s)) · todos os contados lidos · 1 sem o id do Bling na contagem');
  assert.deepStrictEqual(ok(G.estado()), { ok: true, rodando: false, contados: 4, com_peso: 1, sem_peso: 1, nao_achados: 1, sem_id: 1, a_ler: 0,
    ultima: Object.assign({ em: new Date(t).toISOString() }, r) });
  /* lido há pouco: nada a ler; o id que mudou (o cadastro trocado): lê de novo */
  pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, pedidos], [0, []]);
  conta('A-02-01-02', 'P2', 1, '999');
  assert.strictEqual(ok(G.estado()).a_ler, 0, 'a contagem guarda o id do 1º lançamento do produto (o de antes)');
  /* depois de 30 dias: lê de novo — o mais velho primeiro; o teto da noite; o novo (nunca lido) na frente */
  t += 31 * 86400000;
  respostas[222] = prod('2,5');
  conta('A-06-01-01', 'P6', 3, '666'); respostas[666] = prod(1);
  pedidos.length = 0;
  const G1 = GP.criar({ CACHE_DIR: dir, blingGet, agora, dorme: async () => {}, maxPorNoite: 2 });
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, pedidos], [2, 2, ['/produtos/666', '/produtos/111']], 'o nunca lido primeiro, depois o mais velho; o teto da noite');
  /* o Bling que PÁRA no meio: o lido fica, o resto na próxima, a linha diz */
  falhaEm = '555'; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.parou, r.faltam, pedidos], [1, 'o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite', 1, ['/produtos/222', '/produtos/555']]);
  assert.deepStrictEqual(ok(G.pesos(['P2'])).pesos.P2.bruto, 2.5, 'o lido antes de parar ficou gravado');
  assert.ok(GP.texto(r).endsWith(' · ⚠️ o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite'));
  falhaEm = null;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, r.parou], [1, 0, undefined], 'a próxima noite lê o que faltou');
  { const arq = path.join(dir, GP.ARQUIVO), dd = JSON.parse(fs.readFileSync(arq, 'utf8'));
    dd.skus.P2.id = '000'; fs.writeFileSync(arq, JSON.stringify(dd));   /* (o peso guardado é de outro cadastro: o id não bate com a contagem) */
    assert.strictEqual(ok(G.estado()).a_ler, 1);
    pedidos.length = 0;
    r = await G.rodar();
    assert.deepStrictEqual([r.lidos, pedidos], [1, ['/produtos/222']], 'o id que não bate: lê de novo'); }
  /* o que o Bling responde sem o produto também pára (não vira "sem peso") */
  t += 31 * 86400000; respostas[111] = { ok: true, status: 200, data: {} };
  r = await G.rodar();
  assert.strictEqual(r.parou, 'o Bling não respondeu o produto P1 (HTTP 200) — o resto fica pra próxima noite');
  assert.strictEqual(ok(G.pesos(['P1'])).pesos.P1.bruto, 12.5, 'o peso de antes continua');
  respostas[111] = prod(12.5, 12);
  /* o arquivo que não lê: nada lido, nada gravado; a contagem que não lê */
  const arqP = path.join(dir, GP.ARQUIVO), bom = fs.readFileSync(arqP, 'utf8');
  fs.writeFileSync(arqP, '{ quebrado');
  pedidos.length = 0;
  await assert.rejects(G.rodar(), /não consegui ler os pesos guardados \(galpao-pesos\.json\) — nada foi lido do Bling/);
  assert.deepStrictEqual([pedidos, fs.readFileSync(arqP, 'utf8'), G.estado(), G.pesos()], [[], '{ quebrado', { ok: false, erro: 'não consegui ler os pesos guardados' }, { ok: false, erro: 'não consegui ler os pesos guardados' }]);
  fs.writeFileSync(arqP, bom);
  const Gq = GP.criar({ CACHE_DIR: dir, blingGet, agora, estoque: { resumo: () => ({ ok: false, erro: 'não consegui ler a contagem do galpão' }) } });
  await assert.rejects(Gq.rodar(), /não consegui ler a contagem do galpão/);
  assert.deepStrictEqual(Gq.estado(), { ok: false, erro: 'não consegui ler a contagem do galpão' });
  /* duas rodadas juntas: a segunda pula */
  t += 31 * 86400000;
  let solta;
  const Gl = GP.criar({ CACHE_DIR: dir, agora, dorme: async () => {}, blingGet: (u) => new Promise((okr) => { solta = () => okr(respostas[u.split('/').pop()] || prod(1)); }) });
  const p1 = Gl.rodar();
  await new Promise((okr) => setImmediate(okr));
  assert.deepStrictEqual([await Gl.rodar(), Gl.estado().rodando], ['PULADO: os pesos já estão sendo lidos', true]);
  while (Gl.estado().rodando) { solta(); await new Promise((okr) => setImmediate(okr)); }
  assert.ok((await p1).lidos > 0);
  /* o peso do Bling */
  assert.deepStrictEqual([GP.pesoDe('12,5'), GP.pesoDe(0.0004), GP.pesoDe(-1), GP.pesoDe('abc'), GP.pesoDe(null), GP.pesoDe(7)], [12.5, 0.0004, null, null, null, 7], 'a peça leve não vira 0 kg');
  assert.throws(() => GP.criar({ blingGet }), /falta CACHE_DIR ou blingGet/);
  /* o AMB (WMS desligado, sem contagem): nada a ler */
  const Ga = GP.criar({ CACHE_DIR: path.join(tmp, 'amb'), blingGet, agora });
  assert.deepStrictEqual(await Ga.rodar(), { contados: 0, lidos: 0, com_peso: 0, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0 });

  /* ═══ B — a madrugada e a rota ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    assert.ok(NE.PECAS_NOTURNA.includes('pesosGalpao'), 'a peça é obrigatória na madrugada');
    let rodando = false, resultado = { contados: 2, lidos: 2, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0 };
    const chamadas = [];
    const pesos = { rodar: async () => { chamadas.push('rodar'); return resultado; }, estado: () => ({ ok: true, rodando, contados: 2 }) };
    process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'adm-pesos';
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
    const solta2 = [bloq('http'), bloq('https')];
    const n = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ pesosGalpao: pesos }) });
    const rota = async (q, adm) => { const res = { c: 0, b: null }; const okr = await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/amb-checkout-offline/galpao-pesos' + q + (adm === false ? '' : (q ? '&' : '?') + 'k=' + encodeURIComponent(process.env.ADMIN_KEY)))); await new Promise((r2) => setImmediate(r2)); return [okr, res.c, res.b]; };
    let not1, not2, R1, R2, R3, R4, cAgora;
    try {
      not1 = await n.rotinaNoturna('teste');
      resultado = Object.assign({}, resultado, { lidos: 1, faltam: 1, parou: 'o Bling não respondeu o produto X (HTTP 429) — o resto fica pra próxima noite' });
      not2 = await n.rotinaNoturna('teste');
      R1 = await rota('', false); R2 = await rota('');
      chamadas.length = 0; R3 = await rota('?agora=1'); cAgora = chamadas.slice();
      rodando = true; R4 = await rota('?agora=1'); rodando = false;
    } finally { solta2.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const nomes = not1.etapas.map((x) => x.nome), ep1 = not1.etapas.find((x) => x.nome === 'pesos dos produtos do galpão'), ep2 = not2.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([nomes.indexOf('pesos dos produtos do galpão'), nomes[nomes.length - 1]], [nomes.length - 2, 'fotos do catálogo'], 'a etapa dos pesos vem logo antes das fotos (que ficam por último)');
    assert.deepStrictEqual([ep1.estado, ep1.detalhe], ['ok', GP.texto({ contados: 2, lidos: 2, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0 })]);
    assert.deepStrictEqual([ep2.estado, ep2.detalhe], ['erro', GP.texto(resultado)], 'o Bling que parou no meio: erro (o lido ficou)');
    assert.deepStrictEqual([R1[0], R1[1]], [true, 404], 'sem admin: 404');
    assert.deepStrictEqual([R2[1], R2[2]], [200, { ok: true, rodando: false, contados: 2 }]);
    assert.deepStrictEqual([R3[1], R3[2].ok, cAgora], [202, true, ['rodar']], 'na hora: roda em segundo plano');
    assert.deepStrictEqual([R4[1], R4[2].erro], [409, 'já está rodando']);
    const nq = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ pesosGalpao: { rodar: async () => resultado, estado: () => ({ ok: false, erro: 'não consegui ler os pesos guardados' }) } }) });
    const res = { c: 0, b: null };
    await nq.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/amb-checkout-offline/galpao-pesos?k=' + encodeURIComponent(process.env.ADMIN_KEY)));
    assert.deepStrictEqual([res.c, res.b], [500, { ok: false, erro: 'não consegui ler os pesos guardados' }]); }
  /* as três empresas montam a peça, com o Bling e o CACHE_DIR delas */
  for (const f of ['girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'amb-checkout-offline/index.js']) {
    const src = fs.readFileSync(path.join(raiz, f), 'utf8');
    assert.ok(src.includes("pesosGalpao: require('../lib/galpao-pesos').criar({ CACHE_DIR, blingGet }),"), f + ': a peça dos pesos não está montada');
  }

  _fim = true;
  console.log('ok — os pesos dos produtos do galpão: só os contados com peça, o detalhe do Bling em kg (sem peso nunca vira 0; o 404 não achado), os nunca lidos primeiro, de novo depois de 30 dias, o teto da noite, o Bling que pára no meio (o lido fica), o arquivo e a contagem que não leem, duas rodadas juntas; a etapa da madrugada antes das fotos e a rota do admin; as três empresas');
  process.exit(0);
})().catch((er) => { console.error('FALHOU:', (er && er.stack) || er); process.exit(1); });
