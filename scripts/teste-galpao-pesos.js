'use strict';
/* 12/12 — O PESO DE CADA PRODUTO CONTADO NO GALPÃO (lib/galpao-pesos — passos 5 e 6 do WMS). O dono: "Hj ja da pra saber os pesos e termos
   uma noção de cada predio? Depois a gente define os limites?". Prova, com a peça de produção (arquivos temporários, o Bling de mentira):
     A  a rodada: só os contados com peça (o zerado não; o sem id conta à parte); o detalhe do Bling (o bruto e o líquido, em kg; zero ou
        sem o campo = sem peso, nunca 0); o 404 = não achado; cada um lido UMA vez, e depois só o que o Bling dá como alterado (a lista
        desde a véspera da última noite que avançou — o dono: "vai pegar mta cota"), pela MARCA no peso guardado (Codex #1260: o
        andamento com mais alterados que o teto, a mesma lista duas noites, o zerado que mudou e voltou, o SKU renomeado — pelo id —, o
        arquivo de antes da regra); o id que muda; o teto por noite (os nunca lidos primeiro); a pausa entre um e outro; a lista que não
        veio (não avança) ou bateu no teto (relê todos); o Bling que pára no meio (o lido fica, o resto marcado pra próxima); o arquivo e
        a contagem que não leem; duas rodadas juntas; o andamento e a linha;
     B  a madrugada (lib/checkout/noturna-empresa): a etapa antes das fotos, a que pára é erro; a rota do admin (o andamento, o "agora",
        o "já está rodando", sem admin 404); as três empresas montam a peça;
     C  a PLANILHA DO BLING (12/12 — o dono: "Baixa a planilha do bling q ja vem com peso"): as colunas pelo nome (o TAB do código,
        o ID número, o peso "1.234,5", o zero sem peso, o cabeçalho que não é a 1ª linha, o repetido, sem código, a coluna que
        falta); a hora pelo nome do arquivo (Brasília); importar: grava na hora, o lido do Bling depois da exportação fica, a noite
        volta pra véspera da planilha (nunca pra frente), a marca `alterado` fica, quantos dos contados ela trouxe (a de outra
        empresa: 0), espera a leitura da madrugada, a hora que não veio, o arquivo que não lê; a madrugada depois dela só lê o que
        falta; a rota (o .xls no corpo — só admin, a sessão ou a chave; o que não é planilha, o tamanho, a hora do nome ou do
        computador, sem hora). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const GP = require('../lib/galpao-pesos');
const XT = require('./_xls-de-teste');
const { EventEmitter } = require('events');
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
  let falhaEm = null, pausas = 0, alterados = [], listaCai = false, listaCheia = false;
  const blingGet = async (u) => {
    pedidos.push(u);
    if (u.startsWith('/produtos?')) {   /* (a lista dos alterados) */
      if (listaCai) return { ok: false, status: 429, data: null, limite: true };
      if (listaCheia) return { ok: true, status: 200, data: { data: Array.from({ length: 100 }, (_, i) => ({ codigo: 'X' + i })) } };
      const pg = Number(/pagina=(\d+)/.exec(u)[1]);
      return { ok: true, status: 200, data: { data: pg === 1 ? alterados.map((c) => (typeof c === 'string' ? { id: 9, codigo: c } : c)) : [] } };
    }
    const id = u.split('/').pop();
    if (falhaEm === id) return { ok: false, status: 429, data: null, limite: true };
    return respostas[id] || { ok: true, status: 200, data: { data: null } };
  };
  const dia = (n) => (t += n * 86400000);
  const diaSP = (x) => new Date(x).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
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
    ultima: Object.assign({ em: new Date(t).toISOString() }, r), planilha: null });
  /* a noite seguinte: SÓ o que o Bling dá como alterado desde a véspera (o dono: "vai pegar mta cota … Nao da pra fazer igual?"), e
     só o que está contado no galpão; nada alterado: nada lido (só a lista) */
  dia(1); respostas[222] = prod('2,5'); alterados = ['p2', 'XYZ']; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados, pedidos], [1, 1, [lista('2026-12-11'), '/produtos/222']], 'o P2 alterado (o XYZ não está no galpão)');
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
  /* o teto da noite: os NUNCA LIDOS primeiro (sem peso nenhum é pior que o peso talvez velho), depois os alterados; a MARCA guarda o
     que falta reler (Codex #1260): a noite avança com a lista inteira, e a próxima lê o que faltou */
  conta('A-06-01-01', 'A6', 3, '666'); respostas[666] = prod(1);
  dia(1); alterados = ['P1']; pedidos.length = 0;
  const G1 = GP.criar({ CACHE_DIR: dir, blingGet, agora, dorme: async () => {}, maxPorNoite: 1 });
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, r.alterados, pedidos.slice(1), ok(G1.estado()).alterados_em, ok(G1.pesos(['P1'])).pesos.P1.alterado, ok(G1.estado()).a_ler],
    [1, 1, 1, ['/produtos/666'], '2026-12-16', true, 1], 'o nunca lido primeiro; o alterado fica marcado (a ler); a noite avança');
  dia(1); alterados = []; pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados, pedidos.slice(1), ok(G1.pesos(['P1'])).pesos.P1.alterado], [1, 1, ['/produtos/111'], undefined], 'a marca: lido na noite seguinte (a lista de hoje não o traz); a leitura tira a marca');
  /* (Codex #1260) a lista de duas noites seguidas traz os mesmos (a véspera): com o teto de 1, cada noite lê o lido há mais tempo — o
     P2 (lido no dia 15) e depois o P1 (lido no 17), não o P1 toda noite */
  dia(1); alterados = ['P1', 'P2']; pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, pedidos, ok(G1.estado()).alterados_em], [1, 1, [lista('2026-12-16'), '/produtos/222'], '2026-12-18']);
  dia(1); pedidos.length = 0;
  r = await G1.rodar();
  assert.deepStrictEqual([pedidos, ok(G1.estado()).alterados_em], [[lista('2026-12-17'), '/produtos/111'], '2026-12-19'], 'a mesma lista: o outro (desde a véspera da última noite)');
  /* a lista dos alterados que NÃO VEIO: os que já estavam pra ler seguem, a noite não avança, a etapa diz */
  conta('A-07-01-01', 'P7', 1, '777'); respostas[777] = prod(3);
  dia(1); listaCai = true; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.alterados_parou, pedidos, ok(G.estado()).alterados_em],
    [2, 'o Bling não respondeu a página 1 dos alterados (HTTP 429)', [lista('2026-12-18'), '/produtos/777', '/produtos/222'], '2026-12-19'], 'o nunca lido e o marcado de ontem (o P2, que a lista repetiu)');
  assert.ok(GP.texto(r).endsWith(' · ⚠️ o Bling não respondeu a página 1 dos alterados (HTTP 429)'));
  /* a que bateu no TETO de páginas (5 mil alterados: a reindexação de tudo): todos os guardados marcados, relidos aos poucos; avança */
  listaCai = false; listaCheia = true; pausas = 0; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.alterados_todos, r.alterados_parou, r.lidos, pedidos.length, pausas, ok(G.estado()).alterados_em],
    ['a lista dos alterados passou de 5000 produtos', undefined, 5, 55, 54, '2026-12-20'], 'o teto de páginas: relê todos os contados (a pausa entre as páginas e entre os produtos)');
  assert.ok(GP.texto(r).includes(' alterado(s) no Bling · todos os pesos guardados são relidos aos poucos (a lista dos alterados passou de 5000 produtos)'), GP.texto(r));
  listaCheia = false;
  /* o Bling que PÁRA no meio do detalhe: o lido fica, o resto na próxima — com a marca, mesmo que a lista de amanhã não o traga */
  dia(1); alterados = ['P1', 'P5']; respostas[111] = prod(13); falhaEm = '555'; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.parou, r.faltam, pedidos.slice(1), ok(G.estado()).alterados_em],
    [1, 'o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite', 1, ['/produtos/111', '/produtos/555'], '2026-12-21']);
  assert.deepStrictEqual([ok(G.pesos(['P1'])).pesos.P1.bruto, ok(G.pesos(['P5'])).pesos.P5.alterado], [13, true], 'o lido antes de parar ficou gravado; o que faltou, marcado');
  assert.ok(GP.texto(r).endsWith(' · ⚠️ o Bling não respondeu o produto P5 (HTTP 429) — o resto fica pra próxima noite'));
  falhaEm = null; alterados = []; pedidos.length = 0;
  r = await G.rodar();
  assert.deepStrictEqual([r.lidos, r.faltam, r.parou, pedidos, ok(G.pesos(['P5'])).pesos.P5.alterado], [1, 0, undefined, [lista('2026-12-20'), '/produtos/555'], undefined], 'a próxima rodada lê o que faltou');
  /* o que o Bling responde sem o produto também pára (não vira "sem peso"): o peso de antes fica, marcado */
  dia(1); alterados = ['P1']; respostas[111] = { ok: true, status: 200, data: {} };
  r = await G.rodar();
  assert.strictEqual(r.parou, 'o Bling não respondeu o produto P1 (HTTP 200) — o resto fica pra próxima noite');
  assert.deepStrictEqual(ok(G.pesos(['P1'])).pesos.P1, { bruto: 13, liquido: null, em: ok(G.pesos(['P1'])).pesos.P1.em, alterado: true }, 'o peso de antes continua (marcado: mudou no Bling)');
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
  const Gl = GP.criar({ CACHE_DIR: dir, agora, dorme: async () => {}, blingGet: (u) => new Promise((okr) => { solta = () => okr(u.startsWith('/produtos?') ? { ok: true, status: 200, data: { data: [{ codigo: 'P1' }] } } : prod(1)); }) });
  const p1 = Gl.rodar();
  await new Promise((okr) => setImmediate(okr));
  assert.deepStrictEqual([await Gl.rodar(), Gl.estado().rodando], ['PULADO: os pesos já estão sendo lidos', true]);
  while (Gl.estado().rodando) { solta(); await new Promise((okr) => setImmediate(okr)); }
  assert.ok((await p1).lidos > 0);
  /* ═══ A2 — (Codex #1260) o zerado que mudou, o SKU renomeado, o arquivo de antes da regra ═══ */
  { const d2 = path.join(tmp, 'a2'), e2 = GE.criar({ arquivo: path.join(d2, 'galpao-estoque.json') });
    const c2 = (end, sku, qtd, id) => ok(e2.definir({ endereco: end, sku, qtd, quem: 'conta', agora: (t += 1000), produto: { id, nome: 'Produto ' + sku } }));
    c2('B-01-01-01', 'Q1', 2, '101'); c2('B-01-01-02', 'Q2', 2, '102');
    respostas[101] = prod(1); respostas[102] = prod(2);
    const G2 = GP.criar({ CACHE_DIR: d2, blingGet, agora, dorme: async () => {} });
    alterados = []; await G2.rodar();
    /* o Q1 sai do galpão (zerado) e muda no Bling: não é lido (não pesa em nada agora), mas fica marcado */
    c2('B-01-01-01', 'Q1', 0, '101'); respostas[101] = prod(5);
    dia(1); alterados = ['Q1']; pedidos.length = 0;
    r = await G2.rodar();
    assert.deepStrictEqual([r.lidos, pedidos.slice(1), ok(G2.pesos(['Q1'])).pesos.Q1.alterado], [0, [], true], 'o zerado que mudou: marcado, não lido');
    /* volta ao galpão dias depois (a lista não o traz mais): é relido */
    c2('B-01-01-01', 'Q1', 3, '101');
    dia(3); alterados = []; pedidos.length = 0;
    r = await G2.rodar();
    assert.deepStrictEqual([r.lidos, pedidos.slice(1), ok(G2.pesos(['Q1'])).pesos.Q1.bruto], [1, ['/produtos/101'], 5], 'voltou: relido pela marca');
    /* o SKU renomeado no Bling (a lista traz o código novo com o mesmo id): achado pelo id */
    respostas[102] = prod(7);
    dia(1); alterados = [{ id: 102, codigo: 'Q2-NOVO' }]; pedidos.length = 0;
    r = await G2.rodar();
    assert.deepStrictEqual([r.lidos, pedidos.slice(1), ok(G2.pesos(['Q2'])).pesos.Q2.bruto], [1, ['/produtos/102'], 7], 'o renomeado: pelo id');
    /* o arquivo de antes desta regra (pesos guardados, sem a noite): a lista pede desde a véspera do peso mais antigo */
    const arq2 = path.join(d2, GP.ARQUIVO), dd2 = JSON.parse(fs.readFileSync(arq2, 'utf8'));
    delete dd2.alterados_em; dd2.skus.Q1.em = '2026-12-01T06:00:00.000Z'; fs.writeFileSync(arq2, JSON.stringify(dd2));
    dia(1); alterados = ['Q1']; respostas[101] = prod(6); pedidos.length = 0;
    r = await G2.rodar();
    assert.deepStrictEqual([pedidos, ok(G2.pesos(['Q1'])).pesos.Q1.bruto, ok(G2.estado()).alterados_em], [[lista('2026-11-30'), '/produtos/101'], 6, diaSP(t)], 'o arquivo de antes: desde a véspera do mais antigo');
    /* sem a hora de algum peso guardado (não dá pra saber desde quando): relê todos; a entrada torta não derruba */
    const dd3 = JSON.parse(fs.readFileSync(arq2, 'utf8'));
    delete dd3.alterados_em; delete dd3.skus.Q2.em; dd3.skus.LIXO = null; fs.writeFileSync(arq2, JSON.stringify(dd3));
    dia(1); alterados = []; pedidos.length = 0;
    r = await G2.rodar();
    assert.deepStrictEqual([r.alterados_todos, pedidos, ok(G2.estado()).alterados_em], ['peso guardado sem a hora da leitura', ['/produtos/102', '/produtos/101'], diaSP(t)], 'sem a hora: relê todos (o sem hora primeiro), sem pedir a lista');
    alterados = []; }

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
    let not1, not2, not3, not4, R1, R2, R3, R4, R5, cAgora;
    const FU = require('../lib/checkout/contexto-fundo'), jan = FU.janelaRotinaPesada; FU.janelaRotinaPesada = () => ({ ok: true });   /* (28/12, Codex A148) o teste não depende da hora em que roda */
    try {
      not1 = await n.rotinaNoturna('teste');
      resultado = Object.assign({}, resultado, { lidos: 1, faltam: 1, parou: 'o Bling não respondeu o produto X (HTTP 429) — o resto fica pra próxima noite' });
      not2 = await n.rotinaNoturna('teste');
      resultado = { contados: 2, lidos: 0, com_peso: 0, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0, alterados_parou: 'o Bling não respondeu a página 1 dos alterados (HTTP 429)' };
      not3 = await n.rotinaNoturna('teste');
      resultado = { contados: 2, lidos: 2, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0, alterados: 2, alterados_todos: 'a lista dos alterados passou de 5000 produtos' };
      not4 = await n.rotinaNoturna('teste');
      R1 = await rota('', false); R2 = await rota('');
      chamadas.length = 0; R3 = await rota('?agora=1'); cAgora = chamadas.slice();
      rodando = true; R4 = await rota('?agora=1'); rodando = false;
      { const n0 = chamadas.length; FU.janelaRotinaPesada = () => ({ ok: false, esperaMs: 60000 }); R5 = await rota('?agora=1'); assert.deepStrictEqual([R5[1], R5[2].ok, chamadas.length - n0], [409, false, 0], 'com o galpão trabalhando não roda'); }
    } finally { FU.janelaRotinaPesada = jan; solta2.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const nomes = not1.etapas.map((x) => x.nome), ep1 = not1.etapas.find((x) => x.nome === 'pesos dos produtos do galpão'), ep2 = not2.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([nomes.indexOf('pesos dos produtos do galpão'), nomes[nomes.length - 1]], [nomes.length - 2, 'fotos do catálogo'], 'a etapa dos pesos vem logo antes das fotos (que ficam por último)');
    assert.deepStrictEqual([ep1.estado, ep1.detalhe], ['ok', GP.texto({ contados: 2, lidos: 2, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 0 })]);
    assert.deepStrictEqual([ep2.estado, ep2.detalhe.startsWith(GP.texto({ contados: 2, lidos: 1, com_peso: 2, sem_peso: 0, nao_achados: 0, sem_id: 0, faltam: 1 }).split(' · ⚠️')[0].slice(0, 20))], ['erro', true], 'o Bling que parou no meio: erro (o lido ficou)');
    const ep3 = not3.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([ep3.estado, ep3.detalhe.split(' · ⚠️ ')[1]], ['erro', 'o Bling não respondeu a página 1 dos alterados (HTTP 429)'], 'a lista dos alterados que não veio: erro (a noite não avançou)');
    const ep4 = not4.etapas.find((x) => x.nome === 'pesos dos produtos do galpão');
    assert.deepStrictEqual([ep4.estado, ep4.detalhe], ['ok', GP.texto(resultado)], 'a lista no teto (relê todos aos poucos): não é erro');
    assert.deepStrictEqual([R1[0], R1[1]], [true, 404], 'sem admin: 404');
    assert.deepStrictEqual([R2[1], R2[2]], [200, { ok: true, rodando: false, contados: 2 }]);
    assert.deepStrictEqual([R3[1], R3[2].ok, cAgora], [202, true, ['rodar']], 'na hora: roda em segundo plano');
    assert.deepStrictEqual([R4[1], R4[2].erro], [409, 'já está rodando']);
    const nq = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ pesosGalpao: { rodar: async () => resultado, estado: () => ({ ok: false, erro: 'não consegui ler os pesos guardados' }) } }) });
    const res = { c: 0, b: null };
    await nq.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/amb-checkout-offline/galpao-pesos?k=' + encodeURIComponent(process.env.ADMIN_KEY)));
    assert.deepStrictEqual([res.c, res.b], [500, { ok: false, erro: 'não consegui ler os pesos guardados' }]); }
  /* ═══ C — a planilha do Bling ═══ */
  { /* as colunas pelo nome — da planilha gravada por outro programa (o xlwt, como a exportação do Bling) */
    const fx = require('../lib/planilha-xls').ler(fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-xls', 'produtos-bling-teste.xls')));
    const pl = GP.daPlanilha(fx.linhas);
    assert.deepStrictEqual(pl.produtos.slice(0, 5), [
      { chave: 'LIXA-120', id: '16359577690', bruto: 0.5, liquido: 0.45 },
      { chave: 'DISCO-5POL', id: '16359577691', bruto: 6.25, liquido: 6 },
      { chave: 'SEMPESO', id: '16359577692', bruto: null, liquido: null },
      { chave: 'KIT-Ω', id: '16359577693', bruto: 1250.75, liquido: 1234.5 },
      { chave: 'VELHO', id: '7772807335', bruto: 0.0004, liquido: 0.0004 }], 'o TAB do código sai; o ID sem ".0"; "1.234,5"; o zero = sem peso');
    assert.deepStrictEqual([pl.ok, pl.sem_codigo], [true, 60], 'as linhas sem código');
    /* o cabeçalho que não é a 1ª linha, as colunas em outra ordem e sem acento, o ID em texto, o repetido, a linha vazia */
    const p2 = GP.daPlanilha([['Exportação de produtos'], [], ['Peso bruto (KG)', 'codigo', 'Peso Liquido (kg)', ' ID '], ['2,5', ' p1 ', '2', '111.0'], [null, ''], ['3', 'P1', '3', '111'], ['abc', 'P2', '', 'x9'], [7, 'P3', 7, 333], ['1', 'P4', '1', 3.5]]);
    assert.deepStrictEqual(p2, { ok: true, produtos: [{ chave: 'P1', id: '111', bruto: 2.5, liquido: 2 }, { chave: 'P2', id: null, bruto: null, liquido: null }, { chave: 'P3', id: '333', bruto: 7, liquido: 7 }, { chave: 'P4', id: null, bruto: 1, liquido: 1 }], linhas: 5, sem_codigo: 0, repetidos: 1 });
    assert.deepStrictEqual(GP.daPlanilha([['ID', 'Código', 'Peso líquido (Kg)']]), { ok: false, erro: 'a planilha não tem a coluna "Peso bruto (Kg)" — exporte do Bling com os campos Padrão' });
    assert.deepStrictEqual(GP.daPlanilha([['SKU', 'Peso']]), { ok: false, erro: 'não achei o cabeçalho (as colunas "ID" e "Código") — é a exportação de produtos do Bling?' });
    assert.deepStrictEqual(GP.daPlanilha(null), { ok: false, erro: 'a planilha não veio' });
    /* a hora da exportação no nome do arquivo do Bling (Brasília) */
    assert.deepStrictEqual([GP.quandoDoNome('produtos_2026-12-12-10-30-24.xls'), GP.quandoDoNome('6be7cdf8-produtos_2026-12-12-23-59-59 (1).xls'), GP.quandoDoNome('produtos.xls'), GP.quandoDoNome('produtos_2026-13-12-10-30-24.xls'), GP.quandoDoNome(null)],
      [Date.UTC(2026, 11, 12, 13, 30, 24), Date.UTC(2026, 11, 13, 2, 59, 59), null, null, null]); }
  { /* importar: os contados Q1 e Q2 (os IDs batem), Q3 (a planilha tem OUTRO cadastro com esse código), e o que não está contado */
    const dC = path.join(tmp, 'c'), eC = GE.criar({ arquivo: path.join(dC, 'galpao-estoque.json') });
    const cC = (end, sku, qtd, id) => ok(eC.definir({ endereco: end, sku, qtd, quem: 'conta', agora: (t += 1000), produto: { id, nome: 'Produto ' + sku } }));
    cC('C-01-01-01', 'Q1', 2, '101'); cC('C-01-01-02', 'Q2', 2, '102'); cC('C-01-01-03', 'Q3', 1, '103');
    const PL = [{ chave: 'Q1', id: '101', bruto: 1.5, liquido: 1.4 }, { chave: 'Q2', id: '102', bruto: null, liquido: null }, { chave: 'Q3', id: '999', bruto: 9, liquido: 9 }, { chave: 'NOVO', id: '555', bruto: 4, liquido: null }, { chave: 'SEMID', id: null, bruto: 1, liquido: 1 }];
    const GC = GP.criar({ CACHE_DIR: dC, blingGet, agora, dorme: async () => {} });
    const T0 = t - 3600000;   /* (a planilha exportada uma hora antes) */
    r = GC.importar(PL, { quando: T0, quem: 'Diego' });
    assert.deepStrictEqual(r, { ok: true, produtos: 5, gravados: 4, com_peso: 3, sem_peso: 1, mais_novos: 0, sem_id: 1, contados: 3, contados_na_planilha: 2, contados_outro_id: 1, exemplos_outro_id: ['Q3'] }, 'grava na hora (o que não está contado também); 2 dos 3 contados');
    const e1 = ok(GC.estado());
    assert.deepStrictEqual([e1.com_peso, e1.sem_peso, e1.a_ler, e1.alterados_em, e1.planilha], [1, 1, 1, null,
      { em: new Date(t).toISOString(), quem: 'Diego', exportada_em: new Date(T0).toISOString(), produtos: 5, gravados: 4 }], 'o Q3 (outro cadastro) continua a ler');
    assert.deepStrictEqual(ok(GC.pesos(['Q1', 'NOVO'])).pesos, { Q1: { bruto: 1.5, liquido: 1.4, em: new Date(T0).toISOString() }, NOVO: { bruto: 4, liquido: null, em: new Date(T0).toISOString() } });
    /* a madrugada depois: a lista desde a véspera da planilha, e só lê o que falta (o Q3) */
    respostas[103] = prod(3); alterados = []; pedidos.length = 0;
    r = await GC.rodar();
    assert.deepStrictEqual([r.lidos, pedidos, ok(GC.estado()).alterados_em], [1, [lista(diaSP(T0 - 86400000)), '/produtos/103'], diaSP(t)], 'a madrugada só lê o que a planilha não trouxe');
    /* a planilha MAIS VELHA que a leitura do Bling: o lido do Bling fica; a noite (que andou) volta pro dia dela */
    const tR = t;
    dia(3); pedidos.length = 0; await GC.rodar();
    assert.strictEqual(ok(GC.estado()).alterados_em, diaSP(t), 'a noite andou');
    const velha = tR - 1800000;   /* (exportada meia hora antes da leitura do Q3 — e depois da 1ª planilha) */
    r = GC.importar([{ chave: 'Q3', id: '103', bruto: 1, liquido: 1 }, { chave: 'Q1', id: '101', bruto: 2, liquido: 2 }], { quando: velha, quem: 'Diego' });
    assert.deepStrictEqual([r.gravados, r.mais_novos, ok(GC.pesos(['Q3'])).pesos.Q3.bruto, ok(GC.pesos(['Q1'])).pesos.Q1.bruto, ok(GC.estado()).alterados_em],
      [1, 1, 3, 2, diaSP(velha)], 'o Q3 lido do Bling depois fica; o Q1 (da planilha de antes) é trocado; a noite volta');
    /* a MAIS NOVA não leva a noite pra frente; a marca `alterado` fica (não se sabe se a planilha é de antes da mudança) */
    const arqC = path.join(dC, GP.ARQUIVO), dd = JSON.parse(fs.readFileSync(arqC, 'utf8'));
    dd.skus.Q1.alterado = true; fs.writeFileSync(arqC, JSON.stringify(dd));
    r = GC.importar([{ chave: 'Q1', id: '101', bruto: 5, liquido: 5 }], { quando: t, quem: 'Bia' });
    assert.deepStrictEqual([r.gravados, ok(GC.pesos(['Q1'])).pesos.Q1, ok(GC.estado()).alterados_em, ok(GC.estado()).planilha.quem],
      [1, { bruto: 5, liquido: 5, em: new Date(t).toISOString(), alterado: true }, diaSP(velha), 'Bia']);
    /* (12/12) A PLANILHA DE OUTRA EMPRESA (o dono subiu a da Girassol na tela da GOOD: "é bom o sistema recusar e falar"): os contados
       daqui que estão nela têm todos OUTRO ID — recusa, nada gravado */
    { const antesO = fs.readFileSync(path.join(dC, GP.ARQUIVO), 'utf8');
      assert.deepStrictEqual(GC.importar([{ chave: 'Q1', id: '777', bruto: 1, liquido: 1 }], { quando: t, quem: 'x' }),
        { ok: false, status: 409, erro: 'esta planilha é de OUTRA empresa: o produto contado aqui com o mesmo código tem outro ID no Bling — confira se está na tela da empresa certa (nada foi gravado)' });
      assert.deepStrictEqual(GC.importar([{ chave: 'Q1', id: '777', bruto: 1, liquido: 1 }, { chave: 'Q2', id: '778', bruto: 1, liquido: 1 }], { quando: t, quem: 'x', forcar: true }).erro,
        'esta planilha é de OUTRA empresa: os 2 produtos contados aqui com o mesmo código têm outro ID no Bling — confira se está na tela da empresa certa (nada foi gravado)', 'a de outra empresa não tem "subir mesmo assim"');
      /* a GRANDE sem NENHUM dos contados daqui: parece de outra — pergunta; "subir mesmo assim" grava */
      const grande = Array.from({ length: GP.MIN_CONFERE }, (_, i) => ({ chave: 'Z' + i, id: String(9000 + i), bruto: 1, liquido: 1 }));
      assert.deepStrictEqual(GC.importar(grande, { quando: t, quem: 'x' }),
        { ok: false, status: 409, confirmar: true, erro: 'nenhum dos 3 produtos contados aqui está nesta planilha de ' + GP.MIN_CONFERE + ' produtos — parece ser de outra empresa (nada foi gravado)' });
      assert.strictEqual(fs.readFileSync(path.join(dC, GP.ARQUIVO), 'utf8'), antesO, 'recusada: nada gravado');
      assert.match(GC.importar(Array.from({ length: 1200 }, (_, i) => ({ chave: 'Z' + i, id: String(9000 + i), bruto: 1 })), { quando: t, quem: 'x' }).erro, / nesta planilha de 1\.200 produtos — /, 'o número com o ponto do milhar, como na tela');
      r = GC.importar(grande.slice(1), { quando: t, quem: 'x' });
      assert.deepStrictEqual([r.ok, 'contados_fora' in r], [true, false], 'a pequena (um ou outro produto): sobe sem perguntar, e não diz que os contados não estão nela');
      r = GC.importar(grande, { quando: t, quem: 'x', forcar: true });
      assert.deepStrictEqual([r.ok, r.gravados, r.contados_na_planilha, r.contados_fora, r.exemplos_fora], [true, GP.MIN_CONFERE, 0, 3, ['Q1', 'Q2', 'Q3']], 'subir mesmo assim: grava, e diz que os contados não estão nela');
      /* a grande com uns contados: diz quantos não estão nela (com exemplos) e quantos têm outro ID */
      r = GC.importar(grande.concat([{ chave: 'Q1', id: '101', bruto: 1, liquido: 1 }, { chave: 'Q3', id: '555', bruto: 1, liquido: 1 }]), { quando: t, quem: 'x' });
      assert.deepStrictEqual([r.ok, r.contados_na_planilha, r.contados_fora, r.exemplos_fora, r.contados_outro_id, r.exemplos_outro_id], [true, 1, 1, ['Q2'], 1, ['Q3']]);
      fs.writeFileSync(path.join(dC, GP.ARQUIVO), antesO); }
    /* a hora que não veio ou está no futuro; o que não é lista */
    const antes = fs.readFileSync(arqC, 'utf8');
    for (const q of [null, 0, 'x', t + 3600000]) assert.deepStrictEqual(GC.importar(PL, { quando: q }), { ok: false, status: 400, erro: 'não sei a hora da planilha (ou ela está no futuro) — suba o arquivo como veio do Bling' }, String(q));
    assert.deepStrictEqual(GC.importar('x', { quando: t }), { ok: false, status: 400, erro: 'a planilha não veio' });
    /* o arquivo que não lê: nada gravado */
    fs.writeFileSync(arqC, '{ torto');
    assert.deepStrictEqual(GC.importar(PL, { quando: t }), { ok: false, status: 500, erro: 'não consegui ler os pesos guardados (galpao-pesos.json) — nada foi gravado' });
    assert.strictEqual(fs.readFileSync(arqC, 'utf8'), '{ torto');
    fs.writeFileSync(arqC, antes);
    assert.strictEqual(fs.readFileSync(arqC, 'utf8'), antes, 'a hora errada não gravou nada');
    /* (Codex #1262) o disco que não grava: o erro dito, nunca um tombo; o arquivo de antes inteiro */
    const tmpG = arqC + '.tmp-' + process.pid; fs.mkdirSync(tmpG);
    r = GC.importar(PL, { quando: t });
    assert.ok(r.ok === false && r.status === 500 && /^não consegui gravar os pesos \(.+\) — nada foi gravado$/.test(r.erro), JSON.stringify(r));
    assert.strictEqual(fs.readFileSync(arqC, 'utf8'), antes, 'o de antes inteiro');
    fs.rmdirSync(tmpG);
    /* com a leitura da madrugada rodando, a planilha espera */
    let soltaC;
    const GR = GP.criar({ CACHE_DIR: dC, agora, dorme: async () => {}, blingGet: () => new Promise((okr) => { soltaC = () => okr({ ok: true, status: 200, data: { data: [] } }); }) });
    const pr = GR.rodar(); await new Promise((okr) => setImmediate(okr));
    assert.deepStrictEqual(GR.importar(PL, { quando: t }), { ok: false, status: 409, erro: 'a leitura dos pesos no Bling está rodando agora — suba a planilha quando ela terminar' });
    while (GR.estado().rodando) { soltaC(); await new Promise((okr) => setImmediate(okr)); }
    await pr;
    /* a contagem que não lê: grava, sem dizer quantos dos contados */
    const GX = GP.criar({ CACHE_DIR: dC, blingGet, agora, estoque: { resumo: () => ({ ok: false, erro: 'x' }) } });
    r = GX.importar(PL.slice(0, 1), { quando: t });
    assert.deepStrictEqual([r.ok, r.gravados, 'contados' in r, 'contados_na_planilha' in r], [true, 1, false, false]);
    r = GX.importar(Array.from({ length: GP.MIN_CONFERE }, (_, i) => ({ chave: 'W' + i, id: String(7000 + i), bruto: 1, liquido: 1 })), { quando: t });
    assert.deepStrictEqual([r.ok, r.gravados], [true, GP.MIN_CONFERE], 'sem a contagem não dá pra conferir: grava (o mapa só usa o peso quando o ID bate)');
    const GX2 = GP.criar({ CACHE_DIR: dC, blingGet, agora, estoque: { resumo: () => { throw new Error('tombou'); } } });
    r = GX2.importar(PL.slice(0, 1), { quando: t });
    assert.deepStrictEqual([r.ok, r.gravados, 'contados' in r], [true, 1, false], 'a contagem que tomba: a planilha gravada, sem dizer quantos'); }
  { /* a ROTA: o .xls no corpo, só admin (a sessão do admin ou a chave) */
    const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    const dR = path.join(tmp, 'r'), eR = GE.criar({ arquivo: path.join(dR, 'galpao-estoque.json') });
    ok(eR.definir({ endereco: 'R-01-01-01', sku: 'LIXA-120', qtd: 3, quem: 'conta', agora: (t += 1000), produto: { id: '16359577690', nome: 'Lixa' } }));
    const GR = GP.criar({ CACHE_DIR: dR, blingGet, agora });
    process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'adm-pesos';
    const n = NE.criar({ empresa: 'girassol', pecas: pecasFalsas({ pesosGalpao: GR, CACHE_DIR: dR, validarSessao: (c) => (c ? { nome: c } : null), ehAdmin: (s) => s.nome === 'chefe' }) });
    const CATR = require('../lib/galpao-catalogo'), catArq = path.join(dR, CATR.ARQUIVO);
    const pedir = async (rota, quem) => { const res = { c: 0, b: null }; const t0 = await n.rotas({ method: 'GET', headers: quem ? { cookie: quem } : {} }, res, new URL('http://h/girassol-backup-offline' + rota)); return [t0, res.c, res.b]; };
    const FIXB = fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-xls', 'produtos-bling-teste.xls'));
    const subir = async (corpo, q, quem, cab) => {
      const req = new EventEmitter(); req.method = 'POST'; req.headers = Object.assign(quem ? { cookie: quem } : {}, cab || {});
      const res = { c: 0, b: null };
      const tratou = n.rotas(req, res, new URL('http://h/girassol-backup-offline/galpao-pesos-planilha' + q));
      if (res.c === 0) { for (let p = 0; p < corpo.length; p += 65536) req.emit('data', corpo.slice(p, p + 65536)); req.emit('end'); }
      await new Promise((okr) => setImmediate(okr));
      return [tratou, res.c, res.b];
    };
    let x = await subir(FIXB, '?nome=produtos_2026-12-12-10-30-24.xls', 'estoquista');
    assert.deepStrictEqual([x[0], x[1]], [true, 404], 'o estoquista: 404');
    x = await subir(FIXB, '?nome=produtos_2026-12-12-10-30-24.xls&quando=' + (t - 99000), 'chefe');   /* (com as duas horas: vale a do nome — a da exportação) */
    assert.deepStrictEqual([x[1], x[2].ok, x[2].arquivo, x[2].linhas, x[2].sem_codigo, x[2].gravados, x[2].contados_na_planilha, ok(GR.estado()).planilha.exportada_em, ok(GR.estado()).planilha.quem],
      [200, true, 'produtos_2026-12-12-10-30-24.xls', 66, 60, 6, 1, '2026-12-12T13:30:24.000Z', 'chefe'], 'o admin pela sessão: a hora do nome do arquivo');
    /* (12/12) e a tabela inteira guardada (lib/galpao-catalogo — o dono: "Nao limite a tabela") */
    assert.deepStrictEqual(x[2].tabela, { gravados: 6, produtos: 6, colunas: 8 }, 'a tabela do .xls: os 6 com ID, as 8 colunas');
    /* (12/12) a que só PARECE de outra empresa: a rota diz `confirmar`; com `forcar=1` grava */
    { const regs = [XT.LABEL(0, 0, 'ID', false), XT.LABEL(0, 1, 'Código', true), XT.LABEL(0, 2, 'Peso líquido (Kg)', true), XT.LABEL(0, 3, 'Peso bruto (Kg)', false)];
      for (let i = 1; i <= GP.MIN_CONFERE; i++) regs.push(XT.NUMBER(i, 0, 5000 + i), XT.LABEL(i, 1, 'OUTRA-' + i, false), XT.LABEL(i, 2, '1,5', false), XT.LABEL(i, 3, '2,0', false));
      const outra = XT.planilha({ abas: [{ nome: 'P', regs }] });
      const antesCat = fs.readFileSync(catArq, 'utf8');
      x = await subir(outra, '?nome=produtos_2026-12-12-10-30-24.xls', 'chefe');
      assert.strictEqual(fs.readFileSync(catArq, 'utf8'), antesCat, 'a que só parece de outra empresa: a tabela não muda (só depois do "mesmo assim")');
      assert.deepStrictEqual([x[1], x[2]], [409, { ok: false, erro: 'o único produto contado aqui não está nesta planilha de ' + GP.MIN_CONFERE + ' produtos — parece ser de outra empresa (nada foi gravado)', confirmar: true }], 'parece de outra: pergunta');
      x = await subir(outra, '?nome=produtos_2026-12-12-10-30-24.xls&forcar=1', 'chefe');
      assert.deepStrictEqual([x[1], x[2].gravados, x[2].contados_fora, x[2].exemplos_fora], [200, GP.MIN_CONFERE, 1, ['LIXA-120']], 'subir mesmo assim'); }
    x = await subir(FIXB, '?nome=planilha.xls&quando=' + (t - 5000) + '&k=' + encodeURIComponent(process.env.ADMIN_KEY));
    assert.deepStrictEqual([x[1], ok(GR.estado()).planilha.exportada_em, ok(GR.estado()).planilha.quem], [200, new Date(t - 5000).toISOString(), 'admin'], 'pela chave; sem a hora no nome: a do computador');
    x = await subir(FIXB, '?nome=planilha.xls', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'não sei a hora da planilha (ou ela está no futuro) — suba o arquivo como veio do Bling'], 'sem hora nenhuma');
    /* (12/12) o .csv do Bling (o dono: "Pq nao ta deixando eu subir os csv?"): lido pela lib/planilha-csv, gravado igual */
    x = await subir(fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-csv', 'produtos-bling-teste.csv')), '?nome=produtos_2026-12-12-10-31-05.csv', 'chefe');
    const pesosR = () => JSON.parse(fs.readFileSync(path.join(dR, GP.ARQUIVO), 'utf8')).skus;
    assert.deepStrictEqual([x[1], x[2].ok, x[2].arquivo, x[2].linhas, x[2].sem_codigo, x[2].repetidos, x[2].produtos, ok(GR.estado()).planilha.exportada_em],
      [200, true, 'produtos_2026-12-12-10-31-05.csv', 7, 1, 1, 5, '2026-12-12T13:31:05.000Z'], 'o .csv: a hora do nome, os produtos');
    assert.deepStrictEqual([pesosR()['445'].id, pesosR()['445'].bruto, pesosR()['445'].liquido, pesosR()['446'].liquido], ['7795835984', 20.5, 20.5, null], 'o .csv: o peso em kg');
    assert.deepStrictEqual([x[2].tabela.gravados, x[2].tabela.produtos], [7, CATR.estado(dR).produtos], 'o .csv na tabela: os 7 pelo ID');
    /* a tabela pela rota (só o admin): o produto pelo código ou pelo ID, as colunas como a planilha trouxe; e o andamento dos pesos diz dela */
    let g = await pedir('/galpao-catalogo?produto=445', 'estoquista');
    assert.deepStrictEqual([g[0], g[1]], [true, 404], 'o estoquista: 404');
    g = await pedir('/galpao-catalogo?produto=445', 'chefe');
    assert.deepStrictEqual([g[1], g[2].produto.ID, g[2].produto['Peso bruto (Kg)'], g[2].produto['Código'], g[2].exportada_em], [200, '7795835984', '20,500', '445', '2026-12-12T13:31:05.000Z'], 'o produto pelo código');
    g = await pedir('/galpao-catalogo?produto=3011963158', 'chefe');
    assert.deepStrictEqual([g[1], g[2].produto['GTIN/EAN'], 'Descrição Curta' in g[2].produto], [200, '7896777978337', false], 'pelo ID; sem os textos longos');
    g = await pedir('/galpao-catalogo?produto=NAO-TEM', 'chefe');
    assert.deepStrictEqual([g[1], g[2]], [404, { ok: false, erro: 'o produto NAO-TEM não está na tabela guardada' }], 'o que não está');
    g = await pedir('/galpao-catalogo', 'chefe');
    assert.deepStrictEqual([g[1], g[2].ok, g[2].produtos, g[2].colunas, g[2].planilha.arquivo], [200, true, CATR.estado(dR).produtos, CATR.estado(dR).colunas, 'produtos_2026-12-12-10-31-05.csv'], 'sem produto: quantos');
    g = await pedir('/galpao-pesos', 'chefe');
    assert.deepStrictEqual([g[1], g[2].tabela.produtos, g[2].tabela.colunas, g[2].tabela.planilha.quem], [200, CATR.estado(dR).produtos, CATR.estado(dR).colunas, 'chefe'], 'o andamento dos pesos diz da tabela');
    /* a tabela que não grava (o arquivo dela torto): os pesos gravados, a tabela_erro dita; o torto fica como estava */
    { const bom = fs.readFileSync(catArq, 'utf8'); fs.writeFileSync(catArq, '{torto');
      x = await subir(fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-csv', 'produtos-bling-teste.csv')), '?nome=produtos_2026-12-12-10-31-05.csv', 'chefe');
      assert.deepStrictEqual([x[1], x[2].ok, x[2].produtos, 'tabela' in x[2], x[2].tabela_erro, fs.readFileSync(catArq, 'utf8')], [200, true, 5, false, 'não consegui ler a tabela guardada (galpao-catalogo.json) — nada foi gravado nela', '{torto'], 'a tabela torta: os pesos sobem, a tabela diz o erro');
      g = await pedir('/galpao-pesos', 'chefe');
      assert.deepStrictEqual([g[1], g[2].tabela_erro], [200, 'não consegui ler a tabela guardada'], 'o andamento diz que a tabela não lê');
      g = await pedir('/galpao-catalogo?produto=445', 'chefe');
      assert.deepStrictEqual([g[1], g[2]], [500, { ok: false, erro: 'não consegui ler a tabela guardada' }], 'a consulta diz que não lê');
      fs.writeFileSync(catArq, bom); }
    x = await subir(Buffer.from('ID;Código\n'), '?nome=produtos_2026-12-12-10-30-24.csv', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'a planilha não tem a coluna "Peso líquido (Kg)" — exporte do Bling com os campos Padrão'], 'o .csv sem as colunas do peso');
    x = await subir(Buffer.from([0x49, 0x44, 0x00, 0x3B]), '?nome=produtos_2026-12-12-10-30-24.csv', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'não é uma planilha .xls nem .csv (o arquivo não é texto)'], 'o que não é texto');
    x = await subir(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(600)]), '?nome=produtos_2026-12-12-10-30-24.xlsx', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'é um .xlsx (o Excel novo) — suba o .xls ou o .csv como veio do Bling'], 'o .xlsx vai pro leitor de .xls (que diz)');
    const semPeso = XT.planilha({ abas: [{ nome: 'A', regs: [XT.LABEL(0, 0, 'ID', false), XT.LABEL(0, 1, 'Código', true), XT.NUMBER(1, 0, 5), XT.LABEL(1, 1, 'X', false)] }] });
    x = await subir(semPeso, '?nome=produtos_2026-12-12-10-30-24.xls', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'a planilha não tem a coluna "Peso líquido (Kg)" — exporte do Bling com os campos Padrão'], 'sem a coluna do peso');
    /* (12/12) O ARQUIVO GRANDE (o dono: "deixa eu subir arquivo grande se precisar"): o .csv do cadastro inteiro (~29 MB — 8.000
       produtos com a descrição longa) sobe; com o tamanho dito (Content-Length) o corpo vai direto num Buffer só (sem o
       Buffer.concat); sem ele, ou com menos que o corpo (o que já entrou no Buffer vai junto), pelos pedaços; do .csv só as colunas da tabela viram texto (lib/galpao-catalogo — sem os textos longos) */
    { const desc = '"' + 'Descrição longa do anúncio, com HTML <b>e tudo</b>. '.repeat(65) + '"', ls = ['ID;Código;Descrição Curta;Peso líquido (Kg);Peso bruto (Kg)', '16359577690;LIXA-120;' + desc + ';"0,2";"0,25"'];
      for (let i = 0; i < 8000; i++) ls.push((9000000000 + i) + ';"G' + i + '\t";' + desc + ';"1,5";"2,0"');
      const grande = Buffer.from(ls.join('\r\n') + '\r\n');
      assert.ok(grande.length > 25e6 && grande.length < 50 * 1024 * 1024, 'o .csv de teste tem ~29 MB: ' + grande.length);
      const concat = Buffer.concat, CAT = require('../lib/galpao-catalogo'), colunas = CAT.colunasGuardadas;
      let nConcat = 0, nColunas = 0;
      Buffer.concat = (...a) => { nConcat++; return concat.apply(Buffer, a); };
      CAT.colunasGuardadas = (l) => { nColunas++; return colunas(l); };
      try {
        for (const [cab, porPedacos] of [[{ 'content-length': String(grande.length) }, false], [{ 'content-length': String(grande.length + 100) }, false], [{}, true], [{ 'content-length': '100000' }, true], [{ 'content-length': String(60 * 1024 * 1024) }, true]]) {
          nConcat = 0; nColunas = 0;
          x = await subir(grande, '?nome=produtos_2026-12-12-10-31-30.csv', 'chefe', cab);
          assert.deepStrictEqual([x[1], x[2].linhas, x[2].gravados + x[2].mais_novos, x[2].contados_na_planilha, nConcat > 0, nColunas, x[2].tabela && x[2].tabela.gravados === x[2].gravados], [200, 8001, 8001, 1, porPedacos, 1, true], 'o .csv grande, ' + JSON.stringify(cab) + ': ' + JSON.stringify(x[2]).slice(0, 200));
        }
      } finally { Buffer.concat = concat; CAT.colunasGuardadas = colunas; }
      assert.deepStrictEqual([pesosR()['G7999'].id, pesosR()['G7999'].bruto, pesosR()['G7999'].liquido, pesosR()['G0'].bruto], ['9000007999', 2, 1.5, 2], 'o peso do .csv grande'); }
    x = await subir(Buffer.alloc(50 * 1024 * 1024 + 10, 0x41), '?nome=produtos_2026-12-12-10-30-24.csv', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [413, 'o arquivo passa de 50 MB — exporte do Bling em mais de um arquivo'], 'grande demais');
    x = await subir(Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(16 * 1024 * 1024)]), '?nome=produtos_2026-12-12-10-30-24.xls', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [413, 'o .xls passa de 16 MB — o Bling exporta o .xls em blocos de 1.000 produtos; pro arquivo grande, exporte em .csv'], 'o .xls grande demais');
    x = await subir(Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(16 * 1024 * 1024 - 8)]), '?nome=produtos_2026-12-12-10-30-24.xls', 'chefe');
    assert.deepStrictEqual([x[1], x[2].erro], [400, 'o .xls tem um tamanho de setor que não conheço (1)'], 'o .xls de 16 MB ainda vai pro leitor (que diz o que é)');
    let soltaR; const GL = GP.criar({ CACHE_DIR: dR, agora, dorme: async () => {}, blingGet: () => new Promise((okr) => { soltaR = () => okr({ ok: true, status: 200, data: { data: [] } }); }) });
    const n2 = NE.criar({ empresa: 'girassol', pecas: pecasFalsas({ pesosGalpao: GL, validarSessao: (c) => (c ? { nome: c } : null), ehAdmin: () => true }) });
    const prl = GL.rodar(); await new Promise((okr) => setImmediate(okr));
    { const req = new EventEmitter(); req.method = 'POST'; req.headers = { cookie: 'chefe' }; const res = { c: 0, b: null };
      n2.rotas(req, res, new URL('http://h/girassol-backup-offline/galpao-pesos-planilha?nome=produtos_2026-12-12-10-30-24.xls')); req.emit('data', FIXB); req.emit('end');
      assert.deepStrictEqual([res.c, res.b.erro], [409, 'a leitura dos pesos no Bling está rodando agora — suba a planilha quando ela terminar'], 'a madrugada rodando'); }
    while (GL.estado().rodando) { soltaR(); await new Promise((okr) => setImmediate(okr)); }
    await prl;
    /* (Codex #1262) o que tomba depois da resposta da rota (a gravação): a resposta 500 dita, nunca o processo no chão */
    const n3 = NE.criar({ empresa: 'girassol', pecas: pecasFalsas({ pesosGalpao: { rodar: async () => 'x', estado: () => ({ ok: true }), importar: () => { throw new Error('disco cheio'); } }, validarSessao: (c) => (c ? { nome: c } : null), ehAdmin: () => true }) });
    { const req = new EventEmitter(); req.method = 'POST'; req.headers = { cookie: 'chefe' }; const res = { c: 0, b: null };
      const _l = console.log; console.log = () => {};
      try { n3.rotas(req, res, new URL('http://h/girassol-backup-offline/galpao-pesos-planilha?nome=produtos_2026-12-12-10-30-24.xls')); req.emit('data', FIXB); req.emit('end'); }
      finally { console.log = _l; }
      assert.deepStrictEqual([res.c, res.b], [500, { ok: false, erro: 'não consegui gravar a planilha (disco cheio)' }], 'o tombo vira 500'); } }

  /* as três empresas montam a peça, com o Bling e o CACHE_DIR delas */
  for (const f of ['girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'amb-checkout-offline/index.js']) {
    const src = fs.readFileSync(path.join(raiz, f), 'utf8');
    assert.ok(src.includes("pesosGalpao: require('../lib/galpao-pesos').criar({ CACHE_DIR, blingGet }),"), f + ': a peça dos pesos não está montada');
  }

  _fim = true;
  console.log('ok — os pesos dos produtos do galpão: só os contados com peça, o detalhe do Bling em kg (sem peso nunca vira 0; o 404 não achado), cada um lido uma vez e depois só o alterado no Bling (pela marca no peso guardado — o andamento, o zerado, o renomeado, o arquivo de antes), o teto da noite, o Bling que pára no meio (o lido fica), o arquivo e a contagem que não leem, duas rodadas juntas; a etapa da madrugada antes das fotos e a rota do admin; as três empresas; a planilha do Bling (as colunas pelo nome, a hora da exportação, o lido depois fica, a noite volta pra véspera dela, a marca fica, quantos dos contados, espera a madrugada) e a rota que sobe o .xls');
  process.exit(0);
})().catch((er) => { console.error('FALHOU:', (er && er.stack) || er); process.exit(1); });
