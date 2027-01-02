'use strict';
/* 28/12/2026 — o kit nasce com o fornecedor do produto pai (o dono: "Clona o fornecedor do sku origem, o preco de custo e de compra clona o total da
   estrutura, e código é o código do sku kit" … "Descrição deixa o mesmo do SKU. E garantia coloca sempre o valor: 3"), e o que já existe sem ele é corrigido pela mesma tela, um ou todos. Rotas de produção das três;
   só a rede do Bling é falsa. */
const assert = require('assert'), path = require('path'), fs = require('fs');
const F = require('../lib/drive-imagens-kit-fornecedor'), { K5G, montar, kit } = require('./_kit-bling-falso');
const PAI = (o) => Object.assign({ id: 1, produto: { id: 50 }, fornecedor: { id: 900 }, codigo: 'XPTO', precoCusto: 1.27, precoCompra: 1.1, padrao: true }, o);
const DO_KIT = (o) => Object.assign({ id: 2, produto: { id: 70 }, fornecedor: { id: 900 }, codigo: 'K40G', descricao: 'K40G', garantia: 3, precoCusto: 10.16, precoCompra: 10.16, padrao: true }, o);
const EXISTE = () => ({ id: 70, codigo: 'K40G', nome: 'Kit 40', formato: 'E', preco: 159.2, unidade: 'KIT', volumes: 1, itensPorCaixa: 1, dimensoes: { altura: 24, largura: 10, profundidade: 12, unidadeMedida: 1 }, descricaoCurta: '', estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: 50 }, quantidade: 8 }] } });
const calado = console.log; console.log = (t, ...r) => (/KIT\]/.test(String(t)) ? null : calado(t, ...r)); const erro = console.error; console.error = (t, ...r) => (/KIT\]/.test(String(t)) ? null : erro(t, ...r));

(async () => {
  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens', 'girassol-drive-imagens']) {
    const T = pasta + ': ', prev = async (m, v) => (await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: v || [8] })).j, corr = async (m) => (await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K40G', vezes: 8 })).j, cria = async (m, o) => (await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit(Object.assign({ vezes: 8, sku: 'K40G', preco: '159,2' }, o))] })).j.resultados[0];
    const VAI = { fornecedor: { id: 900 }, codigo: 'K40G', descricao: 'K40G', garantia: 3, precoCusto: 10.16, precoCompra: 10.16, padrao: true };

    /* ═ criar ═ */
    let m = montar(pasta, { forn: [PAI()], banco: { 50: Object.assign({}, K5G, { fornecedor: { contato: { id: 900, nome: 'KaQi' } } }) } }), p = await prev(m, [8, 10]);
    assert.deepStrictEqual([p.base.fornecedor, p.base.semFornecedor, p.kits.map((k) => k.custo)], [{ nome: 'KaQi', custo: 1.27 }, null, [10.16, 12.7]], T + 'a prévia diz o custo de cada kit'); assert.strictEqual(m.gravou.length, 0, T + 'olhar não grava');
    let r = await cria(m); assert.ok(r.ok && !r.faltas.length, T + JSON.stringify(r)); assert.deepStrictEqual(m.gravou, [['POST', null, Object.assign({ produto: { id: r.id } }, VAI)]], T + 'o fornecedor do pai, custo e compra 8 × 1,27, código K40G, padrão — nunca o código nem a compra do pai');
    assert.ok(!('fornecedor' in m.posts[0]), T + 'não vai no cadastro, vai na aba');
    /* o preço sai do custo cheio, arredondado só no fim */
    m = montar(pasta, { forn: [PAI({ precoCusto: 0.0375 })] }); r = await cria(m, { vezes: 100, sku: 'K500G', preco: '10' }); assert.strictEqual(m.gravou[0][2].precoCusto, 3.75, T + '100 × 0,0375');
    /* o pai com dois: o padrão; e linha de outro produto que o filtro do Bling deixou passar não conta */
    m = montar(pasta, { forn: [PAI({ fornecedor: { id: 7 }, padrao: false, precoCusto: 9 }), PAI({ id: 3 }), PAI({ id: 4, produto: { id: 99 }, fornecedor: { id: 8 } })], fornSemFiltro: true }); r = await cria(m); assert.ok(r.ok && m.gravou[0][2].fornecedor.id === 900 && m.gravou[0][0] === 'POST', T + JSON.stringify(r));
    /* a lista vazia, com o fornecedor no cadastro do pai */
    m = montar(pasta, { forn: [], banco: { 50: Object.assign({}, K5G, { fornecedor: { contato: { id: 900, nome: 'X' }, precoCusto: 1.27 } }) } }); r = await cria(m); assert.ok(r.ok && m.gravou[0][2].precoCusto === 10.16, T + JSON.stringify(r));
    /* o Bling já tinha posto o fornecedor no kit que acabou de nascer: acerta a linha, não cria outra */
    m = montar(pasta, { forn: [PAI()] }); m.forn.push(DO_KIT({ id: 9, produto: { id: 100 }, codigo: '', precoCusto: 2, precoCompra: 0 })); r = await cria(m); assert.ok(r.ok && m.gravou.length === 1 && m.gravou[0][0] === 'PUT' && m.gravou[0][1] === 9, T + JSON.stringify([r, m.gravou]));

    /* a linha "Não definido" que o próprio Bling põe na composição que nasce (contato 0) não é outro fornecedor: é nela que ele entra (o dono, 28/12, o kit 2x das lixas) */
    const ND = (o) => ({ id: 9, produto: { id: 100 }, fornecedor: { id: 0 }, codigo: '', descricao: '', garantia: 0, precoCusto: 10.16, precoCompra: 0, padrao: true, ...o });
    m = montar(pasta, { forn: [PAI(), ND()] }); r = await cria(m); assert.ok(r.ok && !r.faltas.length, T + JSON.stringify(r)); assert.deepStrictEqual(m.gravou, [['PUT', 9, Object.assign({ produto: { id: 100 } }, VAI)]]);
    m = montar(pasta, { forn: [PAI(), ND()], fornRecusaPut: true }); r = await cria(m); assert.ok(r.ok && m.gravou.map((g) => g[0]).join() === 'PUT,POST', T + 'o Bling não deixou mexer na linha dele: entra uma nova ' + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI(), ND()], fornPerdida: true, fornNaoGrava: true }); r = await cria(m); assert.ok(!r.ok && m.gravou.length === 1, T + 'a resposta perdida não vira uma segunda linha');
    m = montar(pasta, { forn: [PAI(), DO_KIT({ padrao: false }), ND({ produto: { id: 70 } })], banco: { 70: EXISTE() } }); r = await corr(m); assert.ok(r.ok && m.gravou[0][1] === 2 && m.gravou[0][2].padrao === true, T + 'a vazia não segura o lugar de padrão');
    m = montar(pasta, { forn: [ND({ id: 8, produto: { id: 50 } }), PAI({ padrao: false })] }); r = await cria(m); assert.ok(r.ok && m.gravou[0][2].fornecedor.id === 900, T + 'no pai, a vazia também não conta');

    /* ═ o pai que não serve: o kit nasce, sem fornecedor, e a tela diz o que preencher — nunca grava zero ═ */
    for (const [forn, porque] of [[[], /não tem fornecedor no Bling/], [[PAI({ precoCusto: 0 })], /sem preço de custo/], [[PAI({ precoCusto: null })], /sem preço de custo/], [[PAI({ padrao: false }), PAI({ id: 5, padrao: false })], /2 fornecedores e nenhum marcado/]]) {
      m = montar(pasta, { forn }); p = await prev(m); assert.ok(porque.test(p.base.semFornecedor) && p.base.fornecedor === null && p.kits[0].custo === null, T + JSON.stringify(p.base)); r = await cria(m); assert.ok(r.criado && !r.ok && r.faltas.length === 1 && porque.test(r.faltas[0]), T + JSON.stringify(r)); assert.strictEqual(m.gravou.length, 0); }
    m = montar(pasta, { antes: (me, u) => (u.pathname.includes('/fornecedores') ? [403, { error: { type: 'insufficient_scope' } }] : null) }); r = await cria(m); assert.ok(r.criado && /não consegui ler o fornecedor do K5G.*403.*insufficient_scope/.test(r.faltas[0]), T + 'sem permissão: diz o que o Bling disse ' + JSON.stringify(r));

    /* ═ o Bling na hora de gravar ═ */
    m = montar(pasta, { forn: [PAI()], fornRecusa: 400 }); r = await cria(m); assert.ok(r.criado && !r.ok && /o fornecedor não entrou, o Bling recusou:.*VALIDATION_ERROR/.test(r.faltas[0]) && m.gravou.length === 1, T + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI()], fornPerdida: true }); r = await cria(m); assert.ok(r.ok && m.gravou.length === 1, T + 'a resposta se perdeu, mas entrou: a leitura prova, sem repetir ' + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI()], fornPerdida: true, fornNaoGrava: true }); r = await cria(m); assert.ok(!r.ok && /o fornecedor não entrou \(socket/.test(r.faltas[0]) && m.gravou.length === 1, T + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI()], fornNaoGrava: true }); r = await cria(m); assert.ok(!r.ok && /aceitou o fornecedor, mas não mostra/.test(r.faltas[0]), T + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI()], fornTorto: { precoCompra: 0, padrao: false } }); r = await cria(m); assert.deepStrictEqual(r.faltas, ['fornecedor, preço de compra ficou R$ 0,00, e não R$ 10,16', 'fornecedor, padrão ficou não, e não sim'], T);
    { let n = 0; m = montar(pasta, { forn: [PAI()], antes: (me, u) => (me === 'GET' && u.pathname.includes('/fornecedores') && ++n === 3 ? [500, {}] : null) }); r = await cria(m); assert.ok(!r.ok && /não consegui ler o fornecedor de volta/.test(r.faltas[0]), T + JSON.stringify(r)); }

    /* ═ os que já existem (K10G a K50G) ═ */
    m = montar(pasta, { forn: [PAI()], banco: { 70: EXISTE() } }); p = await prev(m); assert.deepStrictEqual([p.kits[0].acertar, p.kits[0].aviso], [['Fornecedor: vazio → o do K5G, custo e compra R$ 10,16 (8 × R$ 1,27), código e descrição K40G, garantia 3'], null], T); assert.strictEqual(m.gravou.length, 0);
    r = await corr(m); assert.ok(r.ok && r.mudou.length === 1 && !m.posts.length, T + 'só o fornecedor faltava: o cadastro não é regravado ' + JSON.stringify(r)); assert.deepStrictEqual(m.gravou, [['POST', null, Object.assign({ produto: { id: 70 } }, VAI)]]);
    r = await corr(m); assert.ok(r.ok && !r.mudou.length && m.gravou.length === 1, T + 'de novo: nada a fazer'); assert.deepStrictEqual((await prev(m)).kits[0].acertar, []);
    /* o custo do pai mudou: a linha que existe é atualizada inteira */
    m = montar(pasta, { forn: [PAI({ precoCusto: 2 }), DO_KIT({ descricao: 'nome na nota', codigo: 'VELHO', padrao: false, garantia: 12 })], banco: { 70: EXISTE() } }); assert.deepStrictEqual((await prev(m)).kits[0].acertar, ['Fornecedor, preço de custo: R$ 10,16 → R$ 16,00', 'Fornecedor, preço de compra: R$ 10,16 → R$ 16,00', 'Fornecedor, código: VELHO → K40G', 'Fornecedor, descrição: nome na nota → K40G', 'Fornecedor, garantia: 12 → 3', 'Fornecedor, padrão: não → sim']);
    r = await corr(m); assert.ok(r.ok && m.gravou.length === 1 && m.gravou[0][0] === 'PUT' && m.gravou[0][1] === 2 && m.gravou[0][2].precoCompra === 16, T + JSON.stringify([r, m.gravou]));
    /* ═ descrição = o SKU e garantia 3 (o dono, vendo o K50G gravado sem elas) ═ */
    const SEM = () => DO_KIT({ descricao: '', garantia: 0 }); m = montar(pasta, { forn: [PAI(), SEM()], banco: { 70: EXISTE() } }); assert.deepStrictEqual((await prev(m)).kits[0].acertar, ['Fornecedor, descrição: vazio → K40G', 'Fornecedor, garantia: 0 → 3'], T + 'os que já ganharam fornecedor de manhã voltam pra lista');
    r = await corr(m); assert.ok(r.ok && r.mudou.length === 2, T + JSON.stringify(r)); assert.deepStrictEqual(m.gravou, [['PUT', 2, Object.assign({ produto: { id: 70 } }, VAI)]], T + 'a linha dele, inteira'); assert.deepStrictEqual((await prev(m)).kits[0].acertar, [], T + 'de novo: nada a fazer');
    m = montar(pasta, { forn: [PAI(), SEM()], banco: { 70: EXISTE() }, fornTorto: { garantia: 0, descricao: '' } }); r = await corr(m); assert.deepStrictEqual([r.ok, r.resta], [false, ['fornecedor, descrição ficou vazio, e não K40G', 'fornecedor, garantia ficou 0, e não 3']], T + 'o Bling não gravou: a tela diz');
    /* a garantia não veio na leitura: não é zero, é não saber — nada gravado, e fica dito */
    for (const veio of [[500, {}], [200, {}], [200, { data: null }]]) { m = montar(pasta, { forn: [PAI(), SEM()], banco: { 70: EXISTE() }, antes: (me, u) => (me === 'GET' && u.pathname.endsWith('/fornecedores/2') ? veio : null) }); r = await corr(m); assert.ok(!r.ok && /Não consegui ler o fornecedor dele/.test(r.resta.join()) && !m.gravou.length, T + JSON.stringify([veio, r])); }
    { let n = 0; m = montar(pasta, { forn: [PAI(), SEM()], banco: { 70: EXISTE() }, antes: (me, u) => (me === 'GET' && u.pathname.endsWith('/fornecedores/2') && ++n === 2 ? [500, {}] : null) }); r = await corr(m); assert.ok(!r.ok && m.gravou.length === 1 && /não consegui ler o fornecedor de volta/.test(r.resta[0]), T + JSON.stringify(r)); }
    /* ligado a outro fornecedor: a escolha da pessoa fica; ao lado de outro padrão, não toma o lugar dele */
    m = montar(pasta, { forn: [PAI(), DO_KIT({ fornecedor: { id: 5 } })], banco: { 70: EXISTE() } }); p = await prev(m); assert.ok(!p.kits[0].acertar.length && /é outro, não o do K5G/.test(p.kits[0].aviso)); r = await corr(m); assert.ok(r.ok && /é outro/.test(r.aviso) && !m.gravou.length, T + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI(), DO_KIT({ fornecedor: { id: 5 } }), DO_KIT({ id: 6, padrao: false, precoCusto: 1 })], banco: { 70: EXISTE() } }); r = await corr(m); assert.ok(r.ok && m.gravou[0][1] === 6 && m.gravou[0][2].padrao === false, T + JSON.stringify([r, m.gravou]));
    /* cadastro e fornecedor juntos; o que um não gravou não esconde o outro */
    m = montar(pasta, { forn: [PAI()], banco: { 70: Object.assign(EXISTE(), { unidade: 'UN' }) } }); r = await corr(m); assert.ok(r.ok && r.mudou.length === 2 && m.posts.length === 1 && m.gravou.length === 1, T + JSON.stringify(r));
    m = montar(pasta, { forn: [PAI()], naoGrava: true, fornRecusa: 400, banco: { 70: Object.assign(EXISTE(), { unidade: 'UN' }) } }); r = await corr(m); assert.ok(!r.ok && r.resta.length === 2, T + JSON.stringify(r));
    /* a composição não é deste pai: nem o fornecedor */
    m = montar(pasta, { forn: [PAI()], banco: { 70: Object.assign(EXISTE(), { estrutura: { componentes: [{ produto: { id: 99 }, quantidade: 8 }] } }) } }); r = await corr(m); assert.ok(/não mexo nele/.test(r.erro) && !m.gravou.length); p = await prev(m); assert.ok(p.kits[0].naoAcerta && !p.kits[0].acertar.length && !p.kits[0].aviso);
    /* a lista do kit não veio: não conclui que está vazia (criaria dois) */
    for (const veio of [[500, {}], [200, {}], [200, { data: null }]]) { m = montar(pasta, { forn: [PAI()], banco: { 70: EXISTE() }, antes: (me, u) => (me === 'GET' && u.searchParams.get('idProduto') === '70' ? veio : null) }); r = await corr(m); assert.ok(!r.ok && !r.mudou.length && /Não consegui ler o fornecedor dele/.test(r.resta.join()) && !r.aviso && !m.gravou.length, T + 'não leu ≠ nada a fazer ' + JSON.stringify([veio, r])); }
    m = montar(pasta, { forn: [PAI()], banco: { 70: EXISTE() }, antes: (me, u) => (me === 'GET' && u.searchParams.get('idProduto') === '50' ? [500, {}] : null) }); r = await corr(m); assert.ok(!r.ok && /não consegui ler o fornecedor do K5G/.test(r.resta.join()) && !m.gravou.length, T + JSON.stringify(r));
    /* o pai sem fornecedor não impede o resto do acerto, e fica dito */
    m = montar(pasta, { forn: [], banco: { 70: Object.assign(EXISTE(), { unidade: 'UN' }) } }); r = await corr(m); assert.ok(r.ok && r.mudou.length === 1 && /Sem fornecedor: o K5G não tem/.test(r.aviso), T + JSON.stringify(r));
  }
  /* ═ a tela, com o código dela (um DOM de mentira) e as rotas de produção ═ (Codex, #2297) */
  { const no = (id) => { let txt = ''; const e = { id, filhos: [], className: '', hidden: false, disabled: false, value: '', dataset: {}, style: {}, append(...x) { e.filhos.push(...x); }, addEventListener() {} }; Object.defineProperty(e, 'textContent', { get: () => txt + e.filhos.map((f) => f.textContent).join(' '), set: (v) => { txt = String(v); e.filhos = []; } }); return e; };
    const abrir = async (m) => { const ids = {}; for (const i of ['base', 'qtds', 'ver', 'achar', 'msg', 'lista', 'fim', 'criar', 'todos', 'corrigirTodos', 'andaTodos', 'plan', 'plBaixar', 'plSubir', 'plArq', 'plDiz', 'plNota', 'praTodos', 'fotosJa', 'copiarJa', 'trocarJa', 'rExtraTodos', 'extraTodos', 'rFotosTodos', 'fotosTodos', 'anda', 'andaTit', 'andaBarra', 'andaLista', 'andaFechar']) ids[i] = no(i); ids.todos.hidden = true; const tela = (await m.pedir('/kits', null, '', 'GET')).txt, js = tela.slice(tela.indexOf('<script>') + 8, tela.indexOf('</script>')), est = { fora: false };
      new Function('document', 'localStorage', 'location', 'fetch', 'innerWidth', 'confirm', js)({ getElementById: (i) => ids[i], createElement: () => no(), querySelectorAll: () => [], body: no('body') }, { getItem: () => 't' }, {}, async (u, o) => { if (est.fora) throw new Error('sem rede'); const x = await m.pedir(u.replace(/^\/[^/]+/, ''), JSON.parse(o.body)); return { status: x.st, json: async () => x.j }; }, 1000, () => true);
      return Object.assign(est, { ids, ver: async (b, q) => { ids.base.value = b; ids.qtds.value = q; await ids.ver.onclick(); }, card: (i) => ids.lista.filhos[i].textContent }); };
    const dois = () => ({ 50: K5G, 70: EXISTE(), 71: Object.assign(EXISTE(), { id: 71, codigo: 'K10G', dimensoes: { altura: 6, largura: 10, profundidade: 12, unidadeMedida: 1 }, estrutura: { componentes: [{ produto: { id: 50 }, quantidade: 2 }] } }) });
    let falha = false, m = montar('amb-drive-imagens', { forn: [PAI()], banco: dois(), antes: (me, u) => (falha && me === 'GET' && u.searchParams.get('idProduto') === '71' ? [500, {}] : null) }), t = await abrir(m); await t.ver('K5G', '8, 2');
    assert.deepStrictEqual([t.ids.todos.hidden, t.ids.corrigirTodos.textContent, t.ids.corrigirTodos.disabled], [false, 'Corrigir os 2 no Bling', false]);
    falha = true; await t.ids.corrigirTodos.onclick(); assert.match(t.ids.andaTodos.textContent, /^1 de 2 corrigidos/, 'o que não deu pra ler não conta como corrigido'); assert.match(t.card(0), /✔ corrigido e conferido/); assert.match(t.card(1), /⚠ não ficou tudo certo\. Ainda falta: Não consegui ler o fornecedor dele/); assert.strictEqual(t.ids.corrigirTodos.disabled, false, 'dá pra tentar de novo');
    falha = false; await t.ids.corrigirTodos.onclick(); assert.strictEqual(t.ids.andaTodos.textContent, '✔ 1 corrigidos e conferidos'); assert.deepStrictEqual([m.gravou.map((g) => g[2].codigo), t.ids.corrigirTodos.disabled], [['K40G', 'K10G'], true], 'só o que faltava');
    /* a leitura nova falhou: os kits da anterior saíram da tela, e o botão deles também */
    m = montar('good-drive-imagens', { forn: [PAI()], banco: dois() }); t = await abrir(m); for (const erra of [() => t.ver('NAOTEM', '2'), async () => { t.fora = true; await t.ver('K5G', '8, 2'); t.fora = false; }]) { await t.ver('K5G', '8, 2'); assert.strictEqual(t.ids.todos.hidden, false); await erra(); assert.strictEqual(t.ids.todos.hidden, true); await t.ids.corrigirTodos.onclick(); assert.ok(!m.gravou.length, 'não mexe no que não está na tela'); assert.strictEqual(t.ids.ver.disabled, false); }
    /* no meio do lote, "Ver os kits" espera; e entre a leitura e o clique o pai perdeu o fornecedor: nada gravado, e a tela não diz corrigido */
    await t.ver('K5G', '8, 2'); const lote = t.ids.corrigirTodos.onclick(); assert.deepStrictEqual([t.ids.ver.disabled, t.ids.criar.disabled], [true, true]); await lote; assert.deepStrictEqual([t.ids.ver.disabled, m.gravou.length], [false, 2]);
    m = montar('amb-drive-imagens', { forn: [PAI()], banco: dois() }); t = await abrir(m); await t.ver('K5G', '8, 2'); m.forn.length = 0; await t.ids.corrigirTodos.onclick(); assert.match(t.ids.andaTodos.textContent, /^0 de 2/); assert.match(t.card(0), /⚠ nada foi gravado\. Sem fornecedor: o K5G não tem fornecedor/); }
  assert.deepStrictEqual(F.plano({ linhas: [], pai: { id: 1, nome: '', custo: 0.001 }, sku: 'A', skuPai: 'B', vezes: 2 }), { nada: true, aviso: 'Sem fornecedor: o custo do B é baixo demais pra somar' });
  /* ═ 31/12 — o dono, vendo "Fornecedor de 16 variações (…): o do produto de origem, custo e compra 3 × o dele…": "podia dizer o q tá hj no Bling, e pelo q vai alterar, pra eu
     conferir". O plano diz o que está HOJE e como VAI FICAR, em texto (`mudar`) e campo a campo (`partes`: [rótulo, hoje | null = ainda não existe, vai, é o SKU?]) ═ */
  { const P = { id: 900, nome: '', custo: 1.27 }, pl = (linhas, o) => F.plano(Object.assign({ linhas, pai: P, sku: 'K40G', skuPai: 'K5G', vezes: 8 }, o)), ND2 = (o) => Object.assign({ id: 9, fornecedor: { id: 0 }, codigo: '', descricao: '', precoCusto: 10.16, precoCompra: 0, padrao: true }, o);
    /* sem linha nenhuma: vazio */
    assert.deepStrictEqual([pl([]).mudar, pl([]).partes], [['Fornecedor: vazio → o do K5G, custo e compra R$ 10,16 (8 × R$ 1,27), código e descrição K40G, garantia 3'],
      [['', 'vazio', 'o do K5G'], ['custo e compra', null, 'R$ 10,16 (8 × R$ 1,27)'], ['código e descrição', null, 'K40G', true], ['garantia', null, 3]]], 'o kit sem fornecedor');
    /* só a linha "Não definido" que o próprio Bling põe: é o que ele vê hoje na aba Fornecedores, com o custo que ela tem — e sem custo lido, não se inventa um */
    assert.deepStrictEqual(pl([ND2()]).mudar, ['Fornecedor: vazio (o Bling tem só a linha "Não definido", com custo R$ 10,16) → o do K5G, custo e compra R$ 10,16 (8 × R$ 1,27), código e descrição K40G, garantia 3']);
    assert.deepStrictEqual([pl([ND2({ precoCusto: 3 })]).partes[0][1], pl([ND2({ precoCusto: null })]).partes[0][1], pl([ND2({ precoCusto: '' })]).partes[0][1], pl([ND2({ precoCusto: 0 })]).partes[0][1]],
      ['vazio (o Bling tem só a linha "Não definido", com custo R$ 3,00)', 'vazio (o Bling tem só a linha "Não definido")', 'vazio (o Bling tem só a linha "Não definido")', 'vazio (o Bling tem só a linha "Não definido", com custo R$ 0,00)'], 'o custo de hoje é o que o Bling tem; sem ele, não se diz');
    /* quem junta várias variações diz de quem é o fornecedor do jeito dele */
    assert.strictEqual(pl([], { origem: 'o da variação igual do PAI' }).mudar[0], 'Fornecedor: vazio → o da variação igual do PAI, custo e compra R$ 10,16 (8 × R$ 1,27), código e descrição K40G, garantia 3');
    /* a linha dele, com o que não bate: campo a campo, o que está → o que vai; o preço que o Bling não tem é "vazio", nunca R$ 0,00 */
    const DELE = (o) => Object.assign({ id: 2, fornecedor: { id: 900 }, codigo: 'K40G', descricao: 'K40G', garantia: 3, precoCusto: 10.16, precoCompra: 10.16, padrao: true }, o);
    assert.deepStrictEqual(pl([DELE({ precoCusto: null, precoCompra: '', codigo: 'VELHO', garantia: null })]).partes, [['preço de custo', 'vazio', 'R$ 10,16'], ['preço de compra', 'vazio', 'R$ 10,16'], ['código', 'VELHO', 'K40G', true], ['garantia', 'vazio', 3]]);
    assert.deepStrictEqual(pl([DELE({ precoCusto: 0 })]).mudar, ['Fornecedor, preço de custo: R$ 0,00 → R$ 10,16'], 'o zero que o Bling TEM é zero');
    assert.deepStrictEqual([pl([DELE()]), 'partes' in pl([DELE()])], [{ nada: true }, false]);
    assert.strictEqual(F.emTexto([['preço de custo', 'R$ 1,00', 'R$ 4,00'], ['garantia', 0, 3]]), 'preço de custo: R$ 1,00 → R$ 4,00 · garantia: 0 → 3'); assert.strictEqual(F.emTexto([]), ''); }
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'); assert.ok(!/fornecedor não vai/i.test(html), 'a tela não diz mais que o fornecedor não vai');
  assert.ok(html.includes("c.append(el('div','nota','Dá pra acertar no Bling (o que está hoje → como vai ficar):'));k.acertar.forEach(t=>c.append(el('div','','• '+t)))"), 'a tela diz como ler a lista: o que está hoje → como vai ficar');
  console.log = calado; console.log('✓ o fornecedor do kit: o do pai, custo e compra no total da estrutura, código e descrição do kit, garantia 3 — ao criar e ao corrigir, nas três');
})().catch((e) => { console.error = erro; console.error(e); process.exit(1); });
