'use strict';
/* 12/12 — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (lib/galpao-pesos — passos 5 e 6 do WMS). O dono: "Hj ja da pra saber os pesos e termos
   uma noção de cada predio? Depois a gente define os limites?". Prova, com a peça de produção (arquivos temporários, o Bling de mentira):
     A  a rodada: só os contados com peça (o zerado não; o sem id conta à parte); o detalhe do Bling (o bruto e o líquido, em kg; zero ou
        sem o campo = sem peso, nunca 0); o 404 = não achado; cada um lido UMA vez, e depois só o que o Bling dá como alterado (a lista
        desde a véspera da última noite que avançou — o dono: "vai pegar mta cota"); o id que muda; o teto por noite (os alterados
        primeiro; a noite só avança com todos eles lidos); a pausa entre um e outro; a lista que não veio ou bateu no teto; o Bling que
        pára no meio (o lido fica, o resto na próxima); o arquivo e a contagem que não leem; duas rodadas juntas; o andamento e a linha;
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
  const IDS = { P1: 111, P2: 222, P3: 333, P5: 555, P7: 777, A6: 666, P2NOVO: 222 };   /* (a lista do Bling traz o ID — o SKU pode ter mudado) */
  let falhaEm = null, pausas = 0, alterados = [], listaCai = false, listaCheia = false;
  const blingGet = async (u) => {
    pedidos.push(u);
    if (u.startsWith('/produtos?')) {   /* (a lista dos alterados) */
      if (listaCai) return { ok: false, status: 429, data: null, limite: true };
      if (listaCheia) return { ok: true, status: 200, data: { data: Array.from({ length: 100 }, (_, i) => ({ id: 8000 + i, codigo: 'X' + i })) } };
      const pg = Number(/pagina=(\d+)/.exec(u)[1]);
      return { ok: true, status: 200, data: { data: pg === 1 ? alterados.map((c) => ({ id: IDS[c] || 9, codigo: c })) : [] } };
    }
    const id = u.split('/').pop();
    if (falhaEm === id) return { ok: false, status: 429, data: null, limite: true };
    return respostas[id] || { ok: true, status: 200, data: { data: null } };
  };
  const dia = (n) => (t += n * 86400000);
  const lista = (desde) => '/produtos?pagina=1&limite=100&dataAlteracaoInicial=' + encodeURIComponent(desde + ' 00:00:00');
  const G = GP.criar({ CACHE_DIR: dir, blingGet, agora, dorme: async () => { pausas++; }, pausaMs: 0 });
  /* a 1ª noite: todos nunca lidos — sem a lista dos alterados */
  let r = await G.rodar();
  assert.deepStrictEqual([r, pedidos, pausas], [{ contados: 4, lidos: 3, com_peso: 1, sem_peso: 1, nao_achados: 1, sem_id: 1, faltam: 0 },
    ['/produtos/111', '/produtos/222', '/produtos/555'], 2], 'só os contados com peça e com id, uma pausa entre um e outro; a 1ª noite não pede a lista');
  assert.deepStrictEqual(ok(G.pesos()).pesos, {
    P1: { bruto: 12.5, liquido: 12, em: new Date(t).toISOString() },
    P2: { bruto: null, liquido: null, em: new Date(t).toISOString() },
    P5: { bruto: null, liquido: null, em: new Date(t).toISOString(), nao_achado: true } }, 'o peso do Bling em kg; zero = sem peso (nunca 0); o 404 = não achado');
  assert.deepStrictEqual(ok(G.pesos(['P1', 'P9'])).pesos, { P1: { bruto: 12.5, liquido: 12, em: new Date(t).toISOString() } }, 'só os pedidos');
  assert.strictEqual(GP.texto(r), '3 produto(s) lido(s) (1 com peso, 1 sem peso no Bling, 1 não achado(s)) · todos os contados lidos · 1 sem o id do Bling na contagem');
  assert.deepStrictEqual(ok(G.estado()), { ok: true, rodando: false, contados: 4, com_peso: 1, sem_peso: 1, nao_achados: 1, sem_id: 1, a_ler: 0, alterados_em: '2026-12-12',
    ultima: Object.assign({ em: new Date(t).toISOString() }, r) });
  /* a noite seguinte: SÓ o que o Bling dá como alterado desde a véspera (o dono: "vai pegar mta cota … Nao da pra fazer igual?"), e
     só o que está contado no galpão; nada alterado: nada lido (só a lista) */
  dia(1); respostas[222] = prod('2,5'); alterados = ['P2NOVO', 'XYZ']; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados, pedidos], [1, 1, [lista('2026-12-11'), '/produtos/222']], 'o P2 alterado — achado pelo ID, mesmo com o SKU renomeado no Bling (o XYZ não está no galpão)');
  assert.deepStrictEqual([ok(G.pesos(['P2'])).pesos.P2.bruto, ok(G.estado()).alterados_em], [2.5, '2026-12-13']);
  assert.strictEqual(GP.texto(r), '1 produto(s) lido(s) (1 com peso, 0 sem peso no Bling) · 1 alterado(s) no Bling · todos os contados lidos · 1 sem o id do Bling na contagem');
  dia(1); alterados = []; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados, pedidos], [0, 0, [lista('2026-12-12')]], 'nada alterado: só a lista (uma página)');
  conta('A-02-01-02', 'P2', 1, '999');
  assert.strictEqual(ok(G.estado()).a_ler, 0, 'a contagem guarda o id do 1º lançamento do produto (o de antes)');
  { const arq = path.join(dir, GP.ARQUIVO), dd = JSON.parse(fs.readFileSync(arq, 'utf8'));
    dd.skus.P2.id = '000'; fs.writeFileSync(arq, JSON.stringify(dd));   /* (o peso guardado é de outro cadastro: o id não bate com a contagem) */
    assert.strictEqual(ok(G.estado()).a_ler, 1);
    dia(1); pedidos.length = 0;
    r = await G.rodar();
    assert.deepStrictEqual([r.lidos, pedidos], [1, [lista('2026-12-13'), '/produtos/222']], 'o id que não bate: lê de novo'); }
  /* o teto da noite: os ALTERADOS primeiro; com todos eles lidos a noite avança (o nunca lido que ficou continua "nunca lido") */
  conta('A-06-01-01', 'A6', 3, '666'); respostas[666] = prod(1);   /* (o A6 vem antes do P1 na ordem do SKU: quem decide é ser alterado) */
  dia(1); alterados = ['P1']; pedidos.length = 0;
  const G1 = GP.criar({ CACHE_DIR: dir, blingGet, agora, dorme: async () => {}, maxPorNoite: 1 });
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, pedidos.slice(1), ok(G1.estado()).alterados_em], [1, 1, ['/produtos/111'], '2026-12-16'], 'o alterado primeiro; a noite avança');
  dia(1); alterados = []; pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, pedidos.slice(1)], [1, ['/produtos/666']], 'o nunca lido vai na noite seguinte');
  /* dois alterados e o teto de 1: a noite avança, e o que faltou fica PENDENTE no arquivo (velho) — a próxima noite lê o P2 sem
     reler o P1 (o Codex: o teto relendo sempre os mesmos primeiros e matando de fome o resto) */
  dia(1); alterados = ['P1', 'P2']; pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, ok(G1.estado()).alterados_em, ok(G1.estado()).a_ler], [1, 1, '2026-12-18', 1]);
  dia(1); alterados = []; pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([pedidos, ok(G1.estado()).alterados_em], [[lista('2026-12-17'), '/produtos/222'], '2026-12-19'], 'o P2 que ficou pra trás continua pendente (gravado no cache), mesmo sem estar na lista de hoje');
  /* a lista dos alterados que NÃO VEIO (ou que bateu no teto): os nunca lidos seguem, a noite não avança, a etapa diz */
  conta('A-07-01-01', 'P7', 1, '777'); respostas[777] = prod(3);
  dia(1); listaCai = true; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados_parou, pedidos, ok(G.estado()).alterados_em],
    [1, 'o Bling não respondeu a página 1 dos alterados (HTTP 429)', [lista('2026-12-18'), '/produtos/777'], '2026-12-19']);
  assert.ok(GP.texto(r).endsWith(' · ⚠️ o Bling não respondeu a página 1 dos alterados (HTTP 429)'));
  listaCai = false; listaCheia = true; pausas = 0; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.alterados_parou, pedidos.length, pausas, ok(G.estado()).alterados_em], ['a lista dos alterados passou de 5000 produtos — a noite não avança', 50, 50, '2026-12-19'],
    'o teto de páginas: a noite não avança (a pausa entre as páginas)');
  listaCheia = false;
  /* o Bling que PÁRA no meio do detalhe: o lido fica, o resto na próxima, a linha diz; parou num alterado: a noite não avança */
  dia(1); alterados = ['P1', 'P5']; respostas[111] = prod(13); falhaEm = '555'; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.parou, r.faltam, pedidos.slice(1), ok(G.estado()).alterados_em],
    [1, 'o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite', 1, ['/produtos/111', '/produtos/555'], '2026-12-21'], 'a noite avança (a lista veio inteira): o P5 fica pendente no arquivo');
  assert.deepStrictEqual(ok(G.pesos(['P1'])).pesos.P1.bruto, 13, 'o lido antes de parar ficou gravado');
  assert.ok(GP.texto(r).endsWith(' · ⚠️ o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite'));
  falhaEm = null; alterados = []; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, r.parou, pedidos[0], ok(G.estado()).alterados_em], [1, 0, undefined, lista('2026-12-20'), '2026-12-21'], 'a próxima rodada lê o que faltou, mesmo fora da lista de hoje');
  /* o que o Bling responde sem o produto também pára (não vira "sem peso") */
  dia(1); alterados = ['P1']; respostas[111] = { ok: true, status: 200, data: {} };
  r = await G.rodar();
  assert.strictEqual(r.parou, 'o Bling não respondeu o produto P1 (HTTP 200) — o resto fica pra próxima noite');
  assert.strictEqual(ok(G.pesos(['P1'])).pesos.P1.bruto, 13, 'o peso de antes continua');
  respostas[111] = prod(13, 12);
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
  let solta;
  const Gl = GP.criar({ CACHE_DIR: dir, agora, dorme: async () => {}, blingGet: (u) => new Promise((okr) => { solta = () => okr(u.startsWith('/produtos?') ? { ok: true, status: 200, data: { data: [{ id: 111, codigo: 'P1' }] } } : prod(1)); }) });
  const p1 = Gl.rodar();
  await new Promise((okr) => setImmediate(okr));
  assert.deepStrictEqual([await Gl.rodar(), Gl.estado().rodando], ['PULADO: os pesos já estão sendo lidos', true]);
  while (Gl.estado().rodando) { solta(); await new Promise((okr) => setImmediate(okr)); }
  assert.ok((await p1).lidos > 0);
  /* o produto SEM ESTOQUE na hora da alteração (o Codex): a invalidação fica gravada, e quando ele volta ao galpão é relido */
  { const dirC = path.join(tmp, 'c'), eC = GE.criar({ arquivo: path.join(dirC, 'galpao-estoque.json') });
    const contaC = (end, sku, qtd, id) => ok(eC.definir({ endereco: end, sku, qtd, quem: 'conta', agora: (t += 1000), produto: { id, nome: 'Produto ' + sku } }));
    contaC('A-01-01-01', 'P1', 5, '111'); contaC('A-02-01-01', 'P2', 3, '222');
    respostas[111] = prod(1); respostas[222] = prod(2);
    const GC = GP.criar({ CACHE_DIR: dirC, blingGet, agora, dorme: async () => {}, pausaMs: 0 });
    await GC.rodar();
    contaC('A-02-01-01', 'P2', 0, '222');   /* (acabou o estoque) */
    dia(1); alterados = ['P2']; respostas[222] = prod(7); pedidos.length = 0;
    r = await GC.rodar();
    assert.deepStrictEqual([r.lidos, pedidos.length], [0, 1], 'sem estoque: não lê (só a lista)');
    dia(2); alterados = []; contaC('A-02-01-01', 'P2', 4, '222'); pedidos.length = 0;   /* (voltou, e já fora da janela da lista) */
    r = await GC.rodar();
    assert.deepStrictEqual([r.lidos, pedidos.slice(1), ok(GC.pesos(['P2'])).pesos.P2.bruto], [1, ['/produtos/222'], 7], 'o que mudou enquanto estava zerado é relido ao voltar');
    /* o cache de ANTES da lista dos alterados (tem pesos, não tem a marca da noite): não se sabe o que mudou — todos relidos, aos poucos */
    const arqC = path.join(dirC, GP.ARQUIVO), dd = JSON.parse(fs.readFileSync(arqC, 'utf8'));
    delete dd.alterados_em; for (const k of Object.keys(dd.skus)) delete dd.skus[k].velho; fs.writeFileSync(arqC, JSON.stringify(dd));
    respostas[111] = prod(9); pedidos.length = 0;
    const GC1 = GP.criar({ CACHE_DIR: dirC, blingGet, agora, dorme: async () => {}, pausaMs: 0, maxPorNoite: 1 });
    r = await GC1.rodar();
    assert.deepStrictEqual([r.lidos, r.faltam, pedidos, ok(GC1.pesos(['P1'])).pesos.P1.bruto, ok(GC1.estado()).a_ler, ok(GC1.estado()).alterados_em], [1, 1, ['/produtos/111'], 9, 1, ok(GC1.estado()).alterados_em],
      'cache antigo: relê tudo, um teto por noite, sem pedir a lista');
    assert.ok(ok(GC1.estado()).alterados_em, 'e a marca da noite nasce já');
    pedidos.length = 0; r = await GC1.rodar();
    assert.deepStrictEqual([r.lidos, r.faltam, pedidos.slice(1)], [1, 0, ['/produtos/222']], 'a noite seguinte termina o resto'); }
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
    let not1, not2, not3, R1, R2, R3, R4, cAgora;
    try {
      not1 = await n.rotinaNoturna('teste');
      resultado = Object.assign({}, resultado, { lidos: 1, faltam: 1, parou: 'o Bling não respondeu o produto X (HTTP 429) — o resto fica pra próxima noite' });
      not2 = await n.rotinaNoturna('teste');
      resultado = { contados: 2, lidos: 0, com_peso: 0, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0, alterados_parou: 'o Bling não respondeu a página 1 dos alterados (HTTP 429)' };
      not3 = await n.rotinaNoturna('teste');
      R1 = await rota('', false); R2 = await rota('');
      chamadas.length = 0; R3 = await rota('?agora=1'); cAgora = chamadas.slice();
      rodando = true; R4 = await rota('?agora=1'); rodando = false;
    } finally { solta2.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const nomes = not1.etapas.map((x) => x.nome), ep1 = not1.etapas.find((x) => x.nome === 'pesos dos produtos do galpão'), ep2 = not2.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([nomes.indexOf('pesos dos produtos do galpão'), nomes[nomes.length - 1]], [nomes.length - 2, 'fotos do catálogo'], 'a etapa dos pesos vem logo antes das fotos (que ficam por último)');
    assert.deepStrictEqual([ep1.estado, ep1.detalhe], ['ok', GP.texto({ contados: 2, lidos: 2, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0 })]);
    assert.deepStrictEqual([ep2.estado, ep2.detalhe.startsWith(GP.texto({ contados: 2, lidos: 1, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 1 }).split(' · ⚠️')[0].slice(0, 20))], ['erro', true], 'o Bling que parou no meio: erro (o lido ficou)');
    const ep3 = not3.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([ep3.estado, ep3.detalhe], ['erro', GP.texto(resultado)], 'a lista dos alterados que não veio: erro (a noite não avançou)');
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
  console.log('ok — os pesos dos produtos do galpão: só os contados com peça, o detalhe do Bling em kg (sem peso nunca vira 0; o 404 não achado), cada um lido uma vez e depois só o alterado no Bling (a noite só avança com a lista inteira e os alterados lidos), o teto da noite, o Bling que pára no meio (o lido fica), o arquivo e a contagem que não leem, duas rodadas juntas; a etapa da madrugada antes das fotos e a rota do admin; as três empresas');
  process.exit(0);
})().catch((er) => { console.error('FALHOU:', (er && er.stack) || er); process.exit(1); });
