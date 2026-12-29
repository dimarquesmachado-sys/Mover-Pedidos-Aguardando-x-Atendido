'use strict';
/* 15/09 — segunda fatia do passo 4: separação e localização. Seis rotas de corpo idêntico
   nas três empresas e coesas de verdade — localização física do produto, log de quem mudou o
   quê, montagem da separação, e o par reservar/liberar que impede dois estoquistas de pegarem
   o mesmo pedido.
   Esta fatia foi escolhida com o critério CORRIGIDO depois do P1 do #480: além do corpo
   igual, conferi que as seis ficam DEPOIS do portão de sessão nas três empresas. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { criar } = require('../lib/checkout/rotas-separacao');

const deps = {
  prefixo: '/x', tag: 'XBKP', json: () => {}, readBody: async () => ({}), readJson: () => ({}), writeJson: () => {},
  blingGet: async () => ({}), blingWrite: async () => ({}), lerReservas: () => ({}),
  locCache: {}, localizacaoDeProduto: () => null, salvarLoc: () => {},
  montarSeparacao: async () => [], montarSeparacaoPorPedido: async () => [],
  RESERVAS_FILE: '/tmp/r.json', LOC_LOG_FILE: '/tmp/l.json',
};

assert.throws(() => criar({}), /falta prefixo/);
for (const faltando of ['tag', 'lerReservas', 'montarSeparacao', 'RESERVAS_FILE']) {
  const parcial = Object.assign({}, deps); delete parcial[faltando];
  assert.throws(() => criar(parcial), new RegExp('falta ' + faltando),
    'dependência ausente derruba na criação, não na primeira chamada');
}
assert.strictEqual(typeof criar(deps), 'function');

/* A POSIÇÃO É PARTE DA SEGURANÇA — a lição do #480, aplicada aqui desde o começo.
   Sem este teste, a delegação pode subir num refactor e as seis rotas passam a responder sem
   autenticação, sem nada quebrar e sem nada logar. */
for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js']) {
  const s = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
  /* 15/11: o portão e as delegações moram na CABEÇA COMUM (lib/checkout/cabeca-routes), que o arquivo da empresa monta e chama
     PRIMEIRO no tratador — a ordem é conferida na peça (com pedido de verdade: scripts/teste-cabeca-routes.js) */
  assert.ok(/cabeca-routes'\)\.criar\('[a-z]+', \{/.test(s) && s.includes('cabeca: _cabeca,'), arq + ': não monta/chama a cabeça comum');
  const cab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'cabeca-routes.js'), 'utf8');
  const portao = cab.indexOf('portao(req, res, rota, urlObj)');
  /* 14/11: quem o arquivo da empresa chama agora é a peça lib/checkout/rotas-operacao (a ligação das cinco peças de rota
     da operação, uma pras três) — é ELA que tem que estar depois do portão, e é dentro dela que esta peça é chamada.
     (Com pedido de verdade, pelo routes real das três: scripts/teste-rotas-operacao-respondem.js.) */
  const delega = cab.indexOf('rotasOperacao(req, res, urlObj, m)');
  assert.ok(portao > 0 && delega > 0, arq + ': faltou o portão ou a delegação');
  assert.ok(delega > portao, arq + ': a delegação está ANTES do portão — as rotas responderiam sem autenticação');
  assert.ok(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('if (await _rotasSeparacao(req, res, urlObj, method)) return true;'), 'a peça rotas-operacao não chama mais esta peça de rota');

  /* e nenhuma cópia pode voltar pras pastas */
  for (const rota of ['salvar-localizacao', 'localizacoes-log', 'separacao-por-pedido', 'reservar', 'liberar']) {
    assert.ok(!new RegExp("p === '/[\\w-]+/" + rota + "'").test(s),
      arq + ': a cópia de /' + rota + ' voltou — é por aí que a divergência retorna');
  }
}

/* Codex #482 (P2) + o boot que quebrou no CI: o log de /salvar-localizacao dizia [AMB] fixo,
   e o conserto foi passar o `tag` da empresa. Só que `base.tag` era UNDEFINED nas três — o
   valor existia dentro do base.js, passado pro base-funcoes, mas nunca foi exportado. O boot
   inteiro morria na primeira empresa a montar, e passou aqui porque eu testei com a lib já
   carregada em memória; só o clone limpo do CI reproduziu.
   Este teste trava o conserto na origem: cada base tem que EXPORTAR o próprio tag. */
for (const [pasta, esperado] of [['amb-checkout-offline', 'AMBBKP'], ['girassol-backup-offline', 'GIRABKP'], ['good-checkout-offline', 'GOODBKP']]) {
  const base = require('../' + pasta + '/base');
  assert.strictEqual(base.tag, esperado,
    pasta + ': base.tag tem que ser "' + esperado + '" — undefined aqui derruba o boot de todas');
}

/* 04/12 — COM O WMS LIGADO, A LOCALIZAÇÃO É DO 📍 MAPEAMENTO. O dono: "tem q ajustar tb o checkout offline, pq lá dentro na
   separação, tinha como o funcionário editar localizações dos produtos a separar". Com cfg.wmsLigado, o /salvar-localizacao
   recusa (410) sem ler o pedido e sem tocar no Bling; a gravação do WMS (handle.salvarLocalizacao, chamada direto) segue. Sem
   o WMS (a AMB), a rota grava como sempre */
(async () => {
  const montar = (wms) => {
    const chamadas = [], respostas = []; let leu = 0;
    const h = criar(Object.assign({}, deps, { wmsLigado: wms,
      json: (res, st, corpo) => respostas.push([st, corpo]), readBody: async () => { leu++; return { sku: 'LIXA-80', localizacao: 'PRATELEIRA 3' }; },
      blingGet: async (u) => { chamadas.push(u); return { ok: false, status: 503 }; } }));
    return { h, chamadas, respostas, leu: () => leu };
  };
  const pedir = (m) => m.h({ headers: {}, _op: 'joao' }, {}, { pathname: '/x/salvar-localizacao', searchParams: new URLSearchParams() }, 'POST');
  { const m = montar(true);
    assert.strictEqual(await pedir(m), true);
    assert.deepStrictEqual([m.respostas, m.leu(), m.chamadas], [[[410, { ok: false, wms: true, erro: 'a localização agora é lançada no 📍 Mapeamento de Estoque (WMS) — nada foi gravado no Bling' }]], 0, []],
      'WMS ligado: o /salvar-localizacao recusa sem ler o pedido e sem o Bling');
    await m.h.salvarLocalizacao('LIXA-80', 'A-02-01-01', 'joao');
    assert.deepStrictEqual(m.chamadas, ['/produtos?codigo=LIXA-80&limite=100'], 'a gravação do WMS (chamada direto) continua indo ao Bling'); }
  for (const wms of [false, undefined]) {
    const m = montar(wms);
    assert.strictEqual(await pedir(m), true);
    assert.deepStrictEqual([m.leu(), m.chamadas, m.respostas.length && m.respostas[0][0]], [1, ['/produtos?codigo=LIXA-80&limite=100'], 200], 'WMS desligado (' + wms + '): grava como sempre');
  }
  /* quem passa o liga/desliga é a ligação das rotas da operação, pela ficha da empresa */
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('    wmsLigado: cfg.galpao !== false,'), 'a ligação passa o WMS da ficha');
  console.log('OK: rotas de separação — uma lib para as três, dependência ausente derruba na criação e a delegação fica depois do portão; com o WMS ligado, a localização não se edita por aqui');
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
