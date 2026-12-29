'use strict';
/* 29/12 (revisão geral do WMS) — O DISCO QUE NÃO RESPONDE NÃO É "AINDA NÃO TEM NADA". O `fs.existsSync` diz `false` pra qualquer erro do
   disco; a contagem do galpão (e os cadastros) lia isso como arquivo novo, e a gravação seguinte trocava TUDO por um arquivo com um
   lançamento só. Prova, com as peças de produção e o disco que falha na leitura de um arquivo que EXISTE: ninguém grava por cima (os bytes
   são os de antes), ninguém responde "vazio", e quando o disco volta está tudo lá. O arquivo que não existe mesmo segue começando do zero.
   E o id de lista malformado ('constructor', '__proto__') é "lista não encontrada", nunca erro do servidor. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-disco-'));
const em = (n) => path.join(tmp, n);
process.env.GALPAO_ENDERECOS_FILE = em('enderecos.json');
process.env.GALPAO_CARRINHOS_FILE = em('carrinhos.json');
process.env.GALPAO_LPN_FILE = em('lpn.json');
const raizLib = path.join(__dirname, '..', 'lib');
const l = (n) => require(path.join(raizLib, n));
const existe = l('arquivo-existe'), GE = l('galpao-estoque'), SEP = l('galpao-separacao'), CAR = l('galpao-carrinhos'), END = l('galpao-enderecos'), LPN = l('galpao-lpn');
const PES = l('galpao-pesos'), CAT = l('galpao-catalogo'), HIS = l('galpao-historico');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* o disco de mentira: o arquivo `alvo` está lá, mas nenhuma leitura dele responde (EIO) — como o existsSync de verdade: false */
let alvo = null;
const eh = (a) => alvo !== null && String(a) === alvo, eio = () => Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
for (const n of ['statSync', 'readFileSync', 'openSync']) { const antes = fs[n]; fs[n] = (...a) => { if (eh(a[0])) throw eio(); return antes(...a); }; }
const existsAntes = fs.existsSync; fs.existsSync = (a) => (eh(a) ? false : existsAntes(a));
const semDisco = (arq, f) => { alvo = arq; try { return f(); } finally { alvo = null; } };
/* `f` com o disco do `arq` falhando: não muda um byte do arquivo */
const intacto = (nome, arq, f) => { const antes = fs.readFileSync(arq, 'utf8'); const r = semDisco(arq, f); assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, nome + ': o disco falhou e a gravação passou por cima do que existia'); return r; };

(async () => {
  assert.deepStrictEqual([existe(em('nao-tem')), existe(tmp)], [false, true]);
  fs.writeFileSync(em('x'), 'x');
  assert.strictEqual(existe(path.join(em('x'), 'y.json')), false, 'o caminho por dentro de um arquivo: não existe (a gravação é que falha)');
  assert.throws(() => semDisco(em('x'), () => existe(em('x'))), /EIO/, 'o disco que falha não é "não existe"');

  /* a contagem */
  const arqE = em('galpao-estoque.json'), e = GE.criar({ arquivo: arqE }), T = Date.parse('2026-12-29T10:00:00Z');
  assert.ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 7, quem: 'Ana', agora: T }).ok && e.definir({ endereco: 'A-01-02-01', sku: 'P2', qtd: 5, quem: 'Ana', agora: T + 1 }).ok, 'o arquivo que não existe começa do zero');
  for (const [nome, f] of [['contar', () => e.definir({ endereco: 'B-01-01-01', sku: 'P3', qtd: 1, quem: 'Ana', agora: T + 2 })], ['guardar', () => e.guardar({ endereco: 'B-01-01-01', sku: 'P3', qtd: 1, quem: 'Ana', agora: T + 2, envio: 'envio-000001', nota: 'N1' })], ['resumo', () => e.resumo()]]) {
    const r = intacto('a contagem (' + nome + ')', arqE, f);
    assert.ok(r && r.ok === false && /não consegui ler/.test(r.erro), nome + ': ' + JSON.stringify(r));
  }
  assert.strictEqual(e.resumo().produtos.length, 2, 'o disco voltou: está tudo lá');

  /* o histórico */
  const arqH = arqE.replace(/\.json$/, '-historico.jsonl'), h = HIS.criar({ arquivo: arqH });
  assert.ok(h.ler({}).ok && h.ler({}).linhas.length === 2);
  assert.strictEqual(semDisco(arqH, () => h.ler({})).ok, false, 'o histórico que não leu não é "sem movimento"');
  assert.strictEqual(semDisco(arqH, () => h.varrer(() => {})).ok, false);

  /* as listas de separação */
  const arqS = em('galpao-separacao.json');
  const lista = (o) => Object.assign({ id: 'L1', estado: 'aberta', criada_em: new Date(T).toISOString(), quem: 'Ana', pedidos: [{ id: '9', numero: '9', caixa: 'CAR-1-01' }], carrinho: { numero: 1, caixas: 4 }, linhas: [{ chave: 'P1', sku: 'P1', qtd: 2, pegar: [{ endereco: 'A-01-01-01', qtd: 2 }], por_pedido: { 9: 2 } }] }, o);
  fs.writeFileSync(arqS, JSON.stringify({ listas: { L1: lista() }, recontar: {} }));
  const s = SEP.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  for (const [nome, f] of [['criar lista', () => s.criarLista({ pedidos: [{ id: '10', numero: '10', itens: [{ sku: 'P2', qtd: 1 }] }], quem: 'Bia', agora: T + 5 })], ['listas', () => s.listas()], ['separação do pedido', () => SEP.separacaoDoPedido(arqS, '9', [], {})],
    ['caixas do pedido', () => SEP.caixasDoPedido(arqS, '9')], ['pedidos da caixa', () => SEP.pedidosDaCaixa(arqS, 'CAR-1-01')]]) assert.strictEqual(intacto(nome, arqS, f).ok, false, nome + ': não leu e respondeu como se não houvesse lista');
  for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', '', null]) for (const f of ['ver', 'bipar', 'naoTem', 'realocar', 'fecharCaixa', 'pegarParte', 'cancelar', 'encerrar', 'colocar', 'trocarCaixa']) {
    let r; try { r = s[f]({ id, quem: 'Ana', admin: true, linha: 0, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, agora: T + 6, pedido: '9', caixa: 'CAR-1-01', para: 'CAR-1-02' }); } catch (x) { r = 'caiu: ' + x.message; }
    assert.ok(r && r.ok === false, f + '(' + id + '): ' + JSON.stringify(r));
  }
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(arqS, 'utf8')).listas), ['L1']);
  /* (Codex #2474) o arquivo com a coleção nula é ilegível, nunca "nenhuma lista": a reserva e o carrinho ocupado sumiriam */
  { const certo = fs.readFileSync(arqS, 'utf8');
    for (const ruim of ['{"listas":null}', '{"listas":[]}', '{"listas":1}', '{}', 'null']) {
      fs.writeFileSync(arqS, ruim);
      const r = [s.listas(), s.reservas(), s.carrinhosEmUso(), SEP.separacaoDoPedido(arqS, '9', [], {}), SEP.caixasDoPedido(arqS, '9'), SEP.pedidosDaCaixa(arqS, 'CAR-1-01')];
      assert.deepStrictEqual([r.map((x) => (x && x.ok === false) || x === null), fs.readFileSync(arqS, 'utf8')], [[true, true, true, true, true, true], ruim], ruim + ': ' + JSON.stringify(r).slice(0, 300));
    }
    fs.writeFileSync(arqS, certo); }
  const indice = () => SEP.separadoDaFila(arqS, { chave: 'P1', naFila: ['9'] });
  assert.doesNotThrow(() => semDisco(arqS, indice));

  /* os cadastros */
  assert.ok(CAR.salvar({ numero: 1, caixas: 4, quem: 'Ana' }).ok && LPN.gerar({ quantas: 3, quem: 'Ana' }).ok && END.registrar([{ codigo: 'A-01-01-01', tipo: 'palete' }], 'Ana', T).ok);
  assert.strictEqual(intacto('os carrinhos', em('carrinhos.json'), () => CAR.salvar({ numero: 2, caixas: 4, quem: 'Ana' })).ok, false);
  assert.strictEqual(intacto('as caixas master', em('lpn.json'), () => LPN.gerar({ quantas: 1, quem: 'Ana' })).ok, false, 'repetiria o número já colado');
  assert.strictEqual(intacto('os endereços', em('enderecos.json'), () => END.registrar([{ codigo: 'A-01-02-01', tipo: 'palete' }], 'Ana', T)).ok, false);
  const plan = (id) => [['ID', 'Código', 'Descrição'], [id, 'P' + id, 'x']];
  assert.ok(CAT.importar(tmp, plan('1'), { quando: T }).ok);
  assert.strictEqual(intacto('o cadastro do Bling', em(CAT.ARQUIVO), () => CAT.importar(tmp, plan('2'), { quando: T + 1 })).ok, false);
  const arqP = em(PES.ARQUIVO); fs.writeFileSync(arqP, JSON.stringify({ skus: { P1: { id: '1', bruto: 2, liquido: 2, em: new Date(T).toISOString() } }, ultima: null }));
  const pes = PES.criar({ CACHE_DIR: tmp, blingGet: async () => ({ ok: false }), estoque: e, agora: () => T + 1000 });
  assert.strictEqual(pes.pesos().pesos.P1.bruto, 2);
  assert.strictEqual(intacto('os pesos', arqP, () => pes.importar([{ chave: 'P9', id: '9', bruto: 1, liquido: 1 }], { quando: T + 500, quem: 'Ana' })).ok, false);
  assert.strictEqual(semDisco(arqP, () => pes.pesos()).ok, false);
  fs.writeFileSync(arqP, '{"skus":null}');
  assert.strictEqual(pes.pesos().ok, false, 'os pesos nulos: ilegível');

  /* as rotas: a aprovação no Bling e a contagem de antes */
  const json = (res, st, b) => { res.st = st; res.b = b; };
  const chama = async (rota, m, p, corpo) => { const res = { writeHead(c) { this.st = c; }, end(x) { this.b = x; } }; ctxCorpo = corpo || {}; await rota({ headers: { cookie: 'ok' }, method: m }, res, new URL('http://h/x' + p), m); return res; };
  let ctxCorpo = {};
  const base = { prefixo: '/x', json, validarSessao: () => ({ nome: 'chefe' }), CACHE_DIR: tmp, readBody: async () => ctxCorpo, ehAdmin: () => true, lerAdmins: () => ['chefe'], sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: true, data: { data: [] } }), blingWrite: async () => ({ ok: false }) };
  const cont = l('checkout/rotas-contagem').criar({ ...base, lerIndiceEan: () => ({}), getIdxStatus: () => ({}), readJson: (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (x) { return d; } }, writeJson: (a, d) => fs.writeFileSync(a, JSON.stringify(d)),
    produtoDetalhe: async () => null, localizacaoDeProduto: () => null, locCache: {}, marca: require('../good-checkout-offline/painel-marca'), empresa: { pasta: 'good-checkout-offline', envDeposito: 'X' } });
  const arqC = fs.readFileSync(path.join(raizLib, 'checkout', 'rotas-contagem.js'), 'utf8').match(/const ARQ = \(\) => path\.join\(CACHE_DIR, '([^']+)'\)/);
  assert.ok(arqC, 'o arquivo da contagem de antes');
  const um = { sku: 'P1', nome: 'x', contado: 3 };
  let r = await chama(cont, 'POST', '/contagem-lancar', um);
  assert.ok(r.b && r.b.ok, 'a contagem de antes começa do zero: ' + JSON.stringify(r.b));
  { const antes = fs.readFileSync(em(arqC[1]), 'utf8'); alvo = em(arqC[1]);
    try { r = await chama(cont, 'POST', '/contagem-lancar', um); } catch (x) { r = { b: { ok: false } }; } finally { alvo = null; }
    assert.deepStrictEqual([!!(r.b && r.b.ok), fs.readFileSync(em(arqC[1]), 'utf8') === antes], [false, true], 'a contagem de antes: gravou por cima'); }
  _fim = true;
  console.log('ok — o disco que não respondeu não é arquivo vazio: contagem, histórico, separação, carrinhos, caixas master, endereços, cadastro e pesos não gravam por cima; id de lista malformado é "não encontrada"');
})().catch((x) => { console.error('FALHOU: ' + x.message); process.exit(1); });
