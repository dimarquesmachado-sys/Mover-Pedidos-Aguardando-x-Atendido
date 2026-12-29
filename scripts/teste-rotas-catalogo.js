'use strict';
/* 15/09 — primeira fatia do passo 4 da Fase 3: as rotas de catálogo (buscar produto e
   indexação de EAN) viram registrador único. Escolhidas por MEDIÇÃO e por COESÃO: das 45
   rotas comuns aos três checkouts, 18 têm corpo idêntico, e estas três andam juntas — buscar
   produto usa o índice que as outras duas constroem e acompanham. Extrair rota solta de um
   grupo que se apoia seria a meia-porta que já aconteceu duas vezes hoje.
   O teste guarda o que a extração arrisca: dependência faltando derruba na criação (não na
   primeira chamada), o prefixo é por empresa (rota da AMB não pode atender caminho da GOOD)
   e nenhuma cópia volta pras pastas. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { criar } = require('../lib/checkout/rotas-catalogo');

const deps = {
  prefixo: '/x', json: () => {}, blingGet: async () => ({}), ehAdmin: () => true,
  skuEanCache: {}, lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {},
  getPossiveisGtins: () => [], produtoDetalhe: async () => ({}), primeiraImagem: () => null,
  locCache: {}, localizacaoDeProduto: () => null, indexarCatalogoCompleto: async () => {},
  getIdxStatus: () => ({}),
};

assert.throws(() => criar({}), /falta prefixo/);
for (const faltando of ['blingGet', 'lerIndiceEan', 'getIdxStatus']) {
  const parcial = Object.assign({}, deps); delete parcial[faltando];
  assert.throws(() => criar(parcial), new RegExp('falta ' + faltando),
    'dependência ausente tem que derrubar na CRIAÇÃO — descobrir na primeira chamada é descobrir em produção');
}

const handle = criar(deps);
assert.strictEqual(typeof handle, 'function');

/* o prefixo isola: a instância de uma empresa não pode atender o caminho de outra */
(async () => {
  const res = {};
  const fora = await handle({ headers: {} }, res, { pathname: '/y/indexar-status', searchParams: new URLSearchParams() }, 'GET');
  assert.strictEqual(fora, false, 'caminho de outra empresa não pode ser capturado');
})();

/* as três pastas não podem ter a cópia de volta, e a delegação tem que vir DEPOIS
   da guarda de sessão — Codex (P1): a lib não valida sessão sozinha (buscar-produto
   e indexar-status saem sem checagem nenhuma), então se a chamada vier antes da
   guarda essas rotas ficam abertas sem cookie. */
for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js']) {
  const s = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
  assert.ok(/_rotasCatalogo/.test(s), arq + ': tem que delegar pra lib');
  for (const rota of ['buscar-produto', 'indexar-catalogo', 'indexar-status']) {
    assert.ok(!new RegExp("p === '/[\\w-]+/" + rota + "'").test(s),
      arq + ': a cópia de /' + rota + ' voltou pra pasta — é por aí que a divergência retorna');
  }
  /* 15/11: o portão e as delegações moram na CABEÇA COMUM (lib/checkout/cabeca-routes), que o arquivo da empresa monta e chama
     PRIMEIRO no tratador — a ordem é conferida na peça (com pedido de verdade: scripts/teste-cabeca-routes.js) */
  assert.ok(/cabeca-routes'\)\.criar\('[a-z]+', \{/.test(s) && s.includes('cabeca: _cabeca,'), arq + ': não monta/chama a cabeça comum');
  const cab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'cabeca-routes.js'), 'utf8');
  const posGuarda = cab.indexOf('portao(req, res, rota, urlObj)');
  const posDelega = cab.indexOf('rotasCatalogo(req, res, urlObj, m)');
  assert.ok(posGuarda !== -1, arq + ': guarda de sessão sumiu do módulo');
  assert.ok(posDelega > posGuarda,
    arq + ': _rotasCatalogo tem que ser chamado DEPOIS da guarda de sessão, senão buscar-produto e indexar-status ficam sem sessão');
}

/* Codex #480 (P1) — A POSIÇÃO DA DELEGAÇÃO É PARTE DA SEGURANÇA.
   A delegação foi parar no TOPO do handle e, com isso, /buscar-produto e /indexar-status
   passaram a responder SEM autenticação: antes da extração esses corpos ficavam ABAIXO do
   portão de sessão do módulo. Corpo idêntico não garante contexto idêntico — conferi que as
   três rotas eram iguais entre as empresas e não conferi o que vinha ANTES delas.
   Este teste trava a posição nos três arquivos. Sem ele, o conserto depende de alguém
   lembrar da regra na próxima extração — e é justamente o que não acontece. */
for (const arq of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js']) {
  const s = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
  /* 15/11: a posição mora na CABEÇA COMUM (lib/checkout/cabeca-routes) — o arquivo da empresa só monta e chama a cabeça
     PRIMEIRO; é a peça que tem o portão antes da delegação (e scripts/teste-cabeca-routes.js prova com pedido: 401 e PARA) */
  assert.ok(s.includes('cabeca: _cabeca,'), arq + ': a cabeça comum tem que ser chamada no tratador');
  const cab = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'cabeca-routes.js'), 'utf8');
  const portao = cab.indexOf('portao(req, res, rota, urlObj)');
  const delega = cab.indexOf('rotasCatalogo(req, res, urlObj, m)');
  assert.ok(portao > 0, arq + ': não achei o portão de sessão');
  assert.ok(delega > 0, arq + ': não achei a delegação');
  assert.ok(delega > portao,
    arq + ': a delegação está ANTES do portão — as rotas de catálogo responderiam sem autenticação');
}

console.log('OK: rotas de catálogo — uma lib para as três, dependência ausente derruba na criação e o prefixo isola cada empresa');

/* 09/11 — `so_indice=1` (pedido pelo Devoluções, no divergente): EAN desconhecido responde "nada
   encontrado" SEM ir ao Bling — nem os 4 filtros, nem as 3 caixas de SKU. Sem o flag, o caminho
   antigo (Bling) continua igual. Conta as chamadas ao blingGet nos dois modos. */
(async () => {
  const chamadas = [];
  const respostas = [];
  const deps2 = Object.assign({}, deps, {
    json: (res, status, corpo) => { respostas.push({ status, corpo }); },
    blingGet: async (u) => { chamadas.push(u); return { ok: true, data: { data: [] } }; },
    skuEanCache: () => ({}),
  });
  const h = criar(deps2);
  await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams('q=7898680302865&so_indice=1') }, 'GET');
  assert.strictEqual(chamadas.length, 0, 'com so_indice=1 um EAN desconhecido NAO pode chamar o Bling (chamou ' + chamadas.length + 'x)');
  const ult = respostas[respostas.length - 1];
  assert.ok(ult && ult.corpo && ult.corpo.ok === false && /nada encontrado/.test(ult.corpo.erro) && /so indice/.test(ult.corpo.erro),
    'com so_indice=1 a resposta e "nada encontrado ... (so indice)"');
  await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams('q=7898680302865') }, 'GET');
  assert.ok(chamadas.length >= 4, 'SEM o flag o caminho antigo (filtros do Bling) continua: chamou ' + chamadas.length + 'x');
  console.log('ok  so_indice=1: EAN desconhecido sem Bling; sem o flag, caminho antigo intacto');
})().catch((e) => { console.error('FALHA so_indice:', e.message); process.exit(1); });

/* 04/12 — O EAN DE UM PRODUTO NOVO (o dono, com o print do 📍 Mapeamento: "7908840144843. Pq mostra q não achou … Esse item
   foi adicionado agorinha ao bling, produto novo"). Fora do índice e do cache, o EAN vai ao Bling pelo filtro da API v3,
   `gtins[]`. O Bling de mentira faz o que o de verdade faz: filtra pelo `gtins[]` e IGNORA os outros nomes (devolve o começo
   do catálogo). E se o `gtins[]` também for ignorado, o detalhe que não tem o EAN não é aceito. */
(async () => {
  const CAT = {
    1: { id: 1, codigo: 'VELHO-1', nome: 'O primeiro do catálogo', gtin: '7890000000001' },
    2: { id: 2, codigo: 'VELHO-2', nome: 'O segundo do catálogo', gtin: '7890000000002' },
    77: { id: 77, codigo: 'LIXA-NOVA-120', nome: 'Lixa nova grão 120', gtin: '7908840144843' },
  };
  const comeco = [{ id: 1, codigo: 'VELHO-1' }, { id: 2, codigo: 'VELHO-2' }];
  function bling(filtra) {
    const chamadas = [];
    return { chamadas, get: async (u) => {
      chamadas.push(u);
      const q = new URLSearchParams(u.split('?')[1] || '');
      if (q.has('codigo')) return { ok: true, data: { data: Object.values(CAT).filter((p) => p.codigo === q.get('codigo')).map((p) => ({ id: p.id, codigo: p.codigo })) } };
      if (filtra && q.has('gtins[]')) return { ok: true, data: { data: Object.values(CAT).filter((p) => q.getAll('gtins[]').includes(p.gtin)).map((p) => ({ id: p.id, codigo: p.codigo })) } };
      return { ok: true, data: { data: comeco.slice() } };   /* parâmetro que o Bling não conhece: o começo do catálogo */
    } };
  }
  async function buscar(b, q) {
    const respostas = [];
    const h = criar(Object.assign({}, deps, {
      json: (res, status, corpo) => { respostas.push(corpo); },
      blingGet: b.get, skuEanCache: () => ({}), lerIndiceEan: () => ({}), locCache: () => ({}),
      getPossiveisGtins: (p) => (p && p.gtin ? [p.gtin] : []),
      produtoDetalhe: async (id) => CAT[id] || null,
    }));
    await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams('q=' + q) }, 'GET');
    return respostas[respostas.length - 1];
  }
  let b = bling(true), r = await buscar(b, '7908840144843');
  assert.deepStrictEqual([r.ok, r.produto && r.produto.sku, r.produto && r.produto.ean], [true, 'LIXA-NOVA-120', '7908840144843'],
    'o produto novo (fora do índice) achado pelo EAN no filtro gtins[] do Bling: ' + JSON.stringify(r));
  assert.strictEqual(b.chamadas[0], '/produtos?gtins[]=7908840144843&limite=5', 'o gtins[] vai primeiro, com os dígitos');
  assert.strictEqual(b.chamadas.length, 1, 'achou no gtins[]: nenhuma chamada a mais');
  b = bling(true); r = await buscar(b, ' 7908840144843 ');
  assert.strictEqual(r.produto && r.produto.sku, 'LIXA-NOVA-120', 'com espaço em volta, o mesmo');
  /* colado da tela ("EAN 7908840144843"): o gtins[] leva só os dígitos */
  b = bling(true); r = await buscar(b, encodeURIComponent('EAN 7908840144843'));
  assert.deepStrictEqual([r.produto && r.produto.sku, b.chamadas.includes('/produtos?gtins[]=7908840144843&limite=5')], ['LIXA-NOVA-120', true], 'colado com o "EAN" na frente: o gtins[] com os dígitos');
  /* o Bling que ignora também o gtins[]: o começo do catálogo não tem o EAN no detalhe — "nada encontrado", não um produto errado */
  b = bling(false); r = await buscar(b, '7908840144843');
  assert.deepStrictEqual([r.ok, /nada encontrado/.test(r.erro)], [false, true], 'nada casa com o EAN: nada encontrado (nunca o primeiro do catálogo)');
  /* EAN que não existe no Bling: o gtins[] volta vazio */
  b = bling(true); r = await buscar(b, '7900000000099');
  assert.deepStrictEqual([r.ok, b.chamadas[0]], [false, '/produtos?gtins[]=7900000000099&limite=5'], 'EAN que não existe: nada encontrado');
  console.log('ok  EAN de produto novo: o filtro gtins[] do Bling acha (fora do índice), e o detalhe sem o EAN não é aceito');
})().catch((e) => { console.error('FALHA gtins:', e && e.stack ? e.stack : e); process.exit(1); });

/* 10/12 (WMS v139) — O PRODUTO PAI (grade) vem marcado, com os FILHOS (o dono: "se digitar o produto pai, dar as opções da grade
   pro funcionário escolher"). O Bling de mentira faz o que o de verdade faz: o pai tem `formato` V e a lista `variacoes`, onde o
   código do filho pode vir vazio — o detalhe de cada filho é lido. O filho que não volta fica de fora; produto comum, nada muda */
(async () => {
  const DET = {
    10: { id: 10, codigo: 'JZDW-5', nome: 'Luminária JZDW-5', formato: 'V', variacoes: [{ id: 11, codigo: '' }, { id: 12, codigo: 'JZDW-5B' }, { id: 13, codigo: 'SUMIU' }, { id: 0 }] },
    11: { id: 11, codigo: 'JZDW-5A', nome: 'Luminária JZDW-5 Cor: Âmbar', formato: 'S', gtin: '7898680300908' },
    12: { id: 12, codigo: 'JZDW-5B', nome: 'Luminária JZDW-5 Cor: Preta', formato: 'S', gtin: '7898680300915' },
    20: { id: 20, codigo: 'COMUM-1', nome: 'Produto comum', formato: 'S', gtin: '7890000000101' },
  };
  const lidos = [];
  const respostas = [];
  const h = criar(Object.assign({}, deps, {
    json: (res, status, corpo) => { respostas.push(JSON.parse(JSON.stringify(corpo))); },
    blingGet: async (u) => {
      const m = /^\/produtos\?codigo=([^&]+)/.exec(u);
      const it = m && Object.values(DET).find((x) => x.codigo === decodeURIComponent(m[1]));
      return { ok: true, data: { data: it ? [{ id: it.id, codigo: it.codigo }] : [] } };
    },
    skuEanCache: () => ({}), lerIndiceEan: () => ({}), locCache: () => ({}),
    getPossiveisGtins: (p) => (p && p.gtin ? [p.gtin] : []),
    produtoDetalhe: async (id) => { lidos.push(id); return DET[id] || null; },
  }));
  const buscar = async (qs) => { await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams(qs) }, 'GET'); return respostas[respostas.length - 1]; };
  let r = await buscar('q=JZDW-5');
  assert.deepStrictEqual([r.ok, r.produto.sku, r.produto.pai, r.produto.grade_total], [true, 'JZDW-5', true, 4], 'o pai achado pelo SKU vem marcado: ' + JSON.stringify(r.produto));
  assert.deepStrictEqual(r.produto.grade.map((g) => [g.sku, g.nome, g.ean, g.pai]), [['JZDW-5A', 'Luminária JZDW-5 Cor: Âmbar', '7898680300908', undefined], ['JZDW-5B', 'Luminária JZDW-5 Cor: Preta', '7898680300915', undefined]],
    'os filhos da grade, como a tela recebe um produto (o código vazio na lista do pai: o do detalhe; o que o Bling não devolveu fica de fora)');
  assert.deepStrictEqual(lidos, [10, 11, 12, 13], 'o detalhe de cada filho (o sem id, não)');
  /* a etiqueta (`sku=1`): só o produto, marcado — sem ler a grade */
  lidos.length = 0; r = await buscar('sku=1&fresco=1&q=JZDW-5');
  assert.deepStrictEqual([r.produto.pai, r.produto.grade, lidos], [true, undefined, [10]], 'a etiqueta confere só o produto (o pai, marcado)');
  /* o filho e o produto comum: sem a marca */
  r = await buscar('q=JZDW-5A');
  assert.deepStrictEqual([r.produto.sku, 'pai' in r.produto, 'grade' in r.produto], ['JZDW-5A', false, false], 'o filho é um produto comum');
  r = await buscar('q=COMUM-1');
  assert.deepStrictEqual([r.produto.sku, 'pai' in r.produto], ['COMUM-1', false]);
  /* um filho que também é pai (grade dentro de grade) não entra como opção */
  DET[11].formato = 'V'; r = await buscar('q=JZDW-5');
  assert.deepStrictEqual(r.produto.grade.map((g) => g.sku), ['JZDW-5B'], 'filho que é pai não é opção');
  DET[11].formato = 'S';
  /* a grade grande: os primeiros 30 (a conta de todos vai junto) */
  DET[10].variacoes = Array.from({ length: 35 }, (_, i) => ({ id: 12 }));
  lidos.length = 0; r = await buscar('q=JZDW-5');
  assert.deepStrictEqual([r.produto.grade.length, r.produto.grade_total, lidos.length], [30, 35, 31], 'até 30 filhos lidos, a conta de todos');
  console.log('ok  o produto pai (grade): vem marcado com os filhos (o detalhe de cada um); a etiqueta só confere; filho e comum, sem marca');
})().catch((e) => { console.error('FALHA pai:', e && e.stack ? e.stack : e); process.exit(1); });
/* 10/12 (WMS passo 5 — o DUN da 📦 caixa; o dono: "coloco um número qqer num DUN de um item e vc tenta alcançá-lo pra descobrir
   a rota"). A rota de depuração do produto cru devolve os VALORES dos campos de caixa/volume do detalhe do Bling (antes só os
   nomes), o código que a lista trouxe (o filtro `codigo=` pode trazer outro produto) e, com `?tudo=1`, o detalhe inteiro. */
(async () => {
  const DET = { id: 55, codigo: 'KJDD-L-013-PRETO', nome: 'Kit teste', formato: 'S', gtin: '7898680309154', gtinEmbalagem: '7898680309161',
    duns: [{ codigo: '17898680309151', quantidade: 12 }], volumes: 2, itensPorCaixa: 12, precoCusto: 9.9 };
  const chamadas = [];
  const respostas = [];
  const h = criar(Object.assign({}, deps, {
    json: (res, status, corpo) => { respostas.push({ status, corpo: JSON.parse(JSON.stringify(corpo)) }); },
    blingGet: async (u) => {
      chamadas.push(u);
      if (u.startsWith('/produtos?codigo=')) return { ok: true, status: 200, data: { data: [{ id: 55, codigo: 'KJDD-L-013-PRETO', nome: 'Kit teste', formato: 'S' }] } };
      if (u === '/produtos/55') return { ok: true, status: 200, data: { data: DET } };
      return { ok: false, status: 404, data: {} };
    },
  }));
  /* 10/12 — o pedido como ele chega de verdade: `/debug-…` passa pela porta da empresa SEM marca de admin (a trava central da raiz
     é que exigiu a chave — conferido abaixo, na porta de produção); a chave vem na URL (ou no header) e a rota confere ela mesma */
  const KEY = process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'chave-teste-debug';
  { const portao = require('../lib/checkout/portao-sessao').criar('good', { validarSessao: () => null, lerChaveAdmin: require('../lib/http/chave-admin').lerChaveAdmin, json: () => {} });
    const req = { method: 'GET', headers: {} }, u = new URL('http://x/good-checkout-offline/debug-produto-cru/X?k=' + KEY);
    assert.deepStrictEqual([portao(req, {}, u.pathname, u), req._admKey, req._op], [false, undefined, undefined], 'a porta deixa o /debug- passar sem marcar admin (é a premissa do conserto)'); }
  const adm = { headers: {} };
  await h(adm, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams('k=' + KEY) }, 'GET');
  let r = respostas[respostas.length - 1];
  assert.deepStrictEqual(chamadas, ['/produtos?codigo=KJDD-L-013-PRETO&limite=100', '/produtos/55'], 'a lista pelo SKU e o detalhe do id achado');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.corpo.embalagem, { gtin: '7898680309154', gtinEmbalagem: '7898680309161', duns: [{ codigo: '17898680309151', quantidade: 12 }], volumes: 2, itensPorCaixa: 12 },
    'os valores do DUN, do GTIN da embalagem, dos volumes e dos itens por caixa, como o Bling mandou: ' + JSON.stringify(r.corpo.embalagem));
  assert.ok(!('outro_codigo' in r.corpo));
  /* 29/12: o Bling que ignora o filtro — vale o do código, mesmo que não seja o 1º; sem ele, o 1º vem MARCADO (`outro_codigo`) */
  { const outros = [{ id: 1, codigo: 'OUTRO', nome: 'Outro' }], ver = async (veio) => { const rs = []; await criar(Object.assign({}, deps, { json: (res, status, corpo) => { rs.push(JSON.parse(JSON.stringify(corpo))); },
      blingGet: async (u) => (/codigo=/.test(u) ? { ok: true, status: 200, data: { data: veio } } : { ok: true, status: 200, data: { data: { id: 0, nome: u } } }) }))({ headers: {} }, {}, { pathname: '/x/debug-produto-cru/ABC', searchParams: new URLSearchParams('k=' + KEY) }, 'GET'); return [rs[0].da_lista && rs[0].da_lista.codigo, rs[0].nome_detalhe, rs[0].outro_codigo]; };
    assert.deepStrictEqual([await ver(outros.concat({ id: 2, codigo: 'ABC' })), await ver(outros), await ver([])], [['ABC', '/produtos/2', undefined], ['OUTRO', '/produtos/1', true], [null, null, undefined]]); }
  assert.strictEqual(r.corpo.da_lista.codigo, 'KJDD-L-013-PRETO', 'o código que a lista trouxe (pra ver se é mesmo o produto pedido)');
  assert.ok(r.corpo.campos_detalhe.includes('duns'), 'os nomes dos campos continuam');
  assert.ok(!('detalhe' in r.corpo), 'sem ?tudo=1 o detalhe inteiro não vai');
  await h(adm, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams('tudo=1&k=' + KEY) }, 'GET');
  r = respostas[respostas.length - 1];
  assert.deepStrictEqual(r.corpo.detalhe, DET, 'com ?tudo=1 o detalhe inteiro (caso o DUN venha com outro nome)');
  /* o campo que o Bling não mandou some (os nomes que vieram estão em campos_detalhe) — nunca um valor inventado */
  delete DET.duns; delete DET.volumes;
  await h({ headers: { 'x-admin-key': KEY } }, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams() }, 'GET');   /* (a chave no header vale igual) */
  r = respostas[respostas.length - 1];
  assert.deepStrictEqual(r.corpo.embalagem, { gtin: '7898680309154', gtinEmbalagem: '7898680309161', itensPorCaixa: 12 }, 'sem o campo no Bling, sem o campo aqui');
  /* sem admin (sem chave, chave errada, a chave com o servidor sem ADMIN_KEY): 403, e o Bling nem é chamado; a marca da porta
     (`_admKey`, nas rotas que passam por ela) continua valendo */
  const antes = chamadas.length;
  for (const qs of ['tudo=1', 'tudo=1&k=errada', 'tudo=1&k=']) {
    await h({ headers: {} }, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams(qs) }, 'GET');
    r = respostas[respostas.length - 1];
    assert.deepStrictEqual([r.status, chamadas.length], [403, antes], 'sem admin (' + qs + '): 403 sem ir ao Bling');
  }
  delete process.env.ADMIN_KEY;
  await h({ headers: {} }, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams('k=') }, 'GET');
  assert.deepStrictEqual([respostas[respostas.length - 1].status, chamadas.length], [403, antes], 'servidor sem ADMIN_KEY: a chave vazia não vale');
  process.env.ADMIN_KEY = KEY;
  await h({ headers: {}, _admKey: true }, {}, { pathname: '/x/debug-produto-cru/KJDD-L-013-PRETO', searchParams: new URLSearchParams() }, 'GET');
  assert.strictEqual(respostas[respostas.length - 1].status, 200, 'a marca da porta continua valendo');
  console.log('ok  debug-produto-cru: os valores do DUN/volumes/itens por caixa, o código da lista e o detalhe inteiro com ?tudo=1 (só admin)');
})().catch((e) => { console.error('FALHA debug-produto-cru:', e && e.stack ? e.stack : e); process.exit(1); });

/* 10/12 (WMS v141) — O KIT vem marcado, com os PRODUTOS DELE e quantos de cada vão no kit (o dono: "checa se KIT no WMS dá
   barrada … mostre os produtos unitários individuais q compõem esse KIT … Mas nunca 1 kit no WMS"). O Bling de mentira faz o
   que o de verdade faz: a composição em `estrutura.componentes` ({ produto: { id }, quantidade }); o detalhe de cada produto é lido */
(async () => {
  const DET = {
    40: { id: 40, codigo: 'KIT-100', nome: 'Kit 100 lixas', formato: 'E', estrutura: { componentes: [{ produto: { id: 41 }, quantidade: 10 }, { produto: { id: 42 }, quantidade: 1 }, { produto: { id: 43 }, quantidade: 2 }, { produto: {} }, { produto: { id: 44 }, quantidade: 1 }] } },
    41: { id: 41, codigo: '10-G40', nome: '10 lixas grão 40', formato: 'S', gtin: '7890000000118', estrutura: { componentes: [] } },
    42: { id: 42, codigo: 'LAMP', nome: 'Lâmpada', formato: 'S', gtin: '7890000000125' },
    43: { id: 43, codigo: 'KIT-10', nome: 'Kit dentro do kit', formato: 'S', estrutura: { componentes: [{ produto: { id: 41 }, quantidade: 1 }] } },
    45: { id: 45, codigo: 'KIT-E', nome: 'Kit só pelo formato', formato: 'E' },
    46: { id: 46, codigo: 'COMUM-2', nome: 'Comum', formato: 'S', estrutura: { componentes: [] } },
  };
  const lidos = [];
  const respostas = [];
  const h = criar(Object.assign({}, deps, {
    json: (res, status, corpo) => { respostas.push(JSON.parse(JSON.stringify(corpo))); },
    blingGet: async (u) => {
      const m = /^\/produtos\?codigo=([^&]+)/.exec(u);
      const it = m && Object.values(DET).find((x) => x.codigo === decodeURIComponent(m[1]));
      return { ok: true, data: { data: it ? [{ id: it.id, codigo: it.codigo }] : [] } };
    },
    skuEanCache: () => ({}), lerIndiceEan: () => ({}), locCache: () => ({}),
    getPossiveisGtins: (p) => (p && p.gtin ? [p.gtin] : []),
    produtoDetalhe: async (id) => { lidos.push(id); return DET[id] || null; },
  }));
  const buscar = async (qs) => { await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams(qs) }, 'GET'); return respostas[respostas.length - 1]; };
  let r = await buscar('q=KIT-100');
  assert.deepStrictEqual([r.produto.sku, r.produto.kit, 'pai' in r.produto, r.produto.grade_total], ['KIT-100', true, false, 5], 'o kit vem marcado: ' + JSON.stringify(r.produto));
  assert.deepStrictEqual(r.produto.grade.map((g) => [g.sku, g.qtd_no_kit, g.ean, 'kit' in g]), [['10-G40', 10, '7890000000118', false], ['LAMP', 1, '7890000000125', false]],
    'os produtos do kit com quantos vão nele (o que também é kit, o sem id e o que o Bling não devolveu ficam de fora)');
  /* 28/12 — a quantidade que o Bling não disse (ou quebrada) vem marcada: a tela não multiplica o pacote por ela */
  { const comp = DET[40].estrutura.componentes, antes = comp[0]; const marca = async (q) => { comp[0] = Object.assign({}, antes, { quantidade: q }); lidos.length = 0; const x = await buscar('q=KIT-100'); return x.produto.grade.map((g) => g.qtd_no_kit_nao_dita === true); };
    assert.deepStrictEqual([await marca(10), await marca(undefined), await marca(0), await marca(2.5)], [[false, false], [true, false], [true, false], [true, false]]); comp[0] = antes; lidos.length = 0; r = await buscar('q=KIT-100'); }
  assert.deepStrictEqual(lidos, [40, 41, 42, 43, 44], 'o detalhe de cada produto do kit, pelo produto.id');
  lidos.length = 0; r = await buscar('sku=1&fresco=1&q=KIT-100');
  assert.deepStrictEqual([r.produto.kit, r.produto.grade, lidos], [true, undefined, [40]], 'a etiqueta confere só o produto (o kit, marcado)');
  r = await buscar('q=KIT-E');
  assert.deepStrictEqual([r.produto.kit, r.produto.grade, r.produto.grade_total], [true, [], 0], 'kit pelo formato, sem a composição: marcado, sem produtos');
  r = await buscar('q=COMUM-2');
  assert.deepStrictEqual(['kit' in r.produto, 'pai' in r.produto], [false, false], 'composição vazia: produto comum');
  r = await buscar('q=10-G40');
  assert.deepStrictEqual(['kit' in r.produto, 'grade' in r.produto], [false, false], 'o produto do kit é comum');
  console.log('ok  o kit: vem marcado com os produtos dele e quantos de cada (o detalhe de cada um); a etiqueta só confere; composição vazia e o produto do kit, sem marca');
})().catch((e) => { console.error('FALHA kit:', e && e.stack ? e.stack : e); process.exit(1); });
