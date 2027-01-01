'use strict';
/* 29/12/2026 — SALVAR E CONTINUAR, E A CATEGORIA SUGERIDA, na tela "Anunciar no Mercado Livre" da Esteira (Toolbox 2.1.69), com o código de produção.
   O dono, depois do 1º anúncio sem planilha (o K10G): "vale também ter um botão de salvar, para se de repente a gente parar no meio, quiser salvar e depois voltar, não perder tudo
   que a gente já fez" e "kit 10 ganchos. Depois a gente vai cadastrar um kit 15 ganchos … Será que tem como aprender? … já vir sugerida a categoria … se amanhã a gente for fazer um
   carrinho de mecânico que tem 10 modelos diferentes, mas que servem todos na mesma categoria".
   Aqui: a sugestão (lib/ml-anuncio-sugestao), o cofre do preenchido (lib/ml-anuncio-memoria › PREENCHIDOS), as duas rotas (salvar/esquecer e guardado/sugerir), o fundo da extensão e,
   da tela, o que não precisa de navegador: o que se guarda e volta (esteiraGuardar/esteiraVoltar) e quem decide quando salvar e o que dizer (esteiraSalvador). */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('../lib/ml-anuncio-sugestao'), MEM = require('../lib/ml-anuncio-memoria'), CAD = require('../lib/checkout/rotas-ml-anuncio-cadastro'), NOVO = require('../lib/checkout/rotas-ml-anuncios-preco'), FOTO = require('../lib/ml-anuncios-leitura');
const T = path.join(__dirname, '..', 'toolbox-extensao'), M = require(path.join(T, 'ct-esteira-ml-novo.js')), BG = require(path.join(T, 'bg-margem.js'));
const RAIZ = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-salvar-')); let nP = 0; const pasta = () => { const p = path.join(RAIZ, String(++nP)); fs.mkdirSync(p, { recursive: true }); return p; };
const GANCHO = (n) => 'Kit ' + n + ' Ganchos Metálicos p/ Painel Lateral Porta Ferramentas Acessórios Carrinho Oficina Mecânico K' + n + 'G';

(async () => {
  /* ═ 1. parecido: o mesmo produto em outra quantidade, a mesma família, o nome ═ */
  { const CASA = [{ sku: 'K10G', nome: GANCHO(10), categoria: 'MLB1' }, { sku: 'LIXA-225', nome: 'Lixa 225mm Grão 80 Velcro', categoria: 'MLB2' }, { sku: 'CAR-01', nome: 'Carrinho de Ferramentas Mecânico 7 Gavetas', categoria: 'MLB3' }];
    const p = (nome, sku, l = CASA) => S.parecidos({ nome, sku }, l), so = (l) => l.map((x) => [x.categoria, x.forte, x.de.sku]);
    assert.deepStrictEqual(so(p(GANCHO(15), 'K15G')), [['MLB1', true, 'K10G'], ['MLB3', false, 'CAR-01']], 'o kit de 15 depois do de 10: a mesma categoria, forte; a que só tem palavras em comum vem depois, fraca');
    assert.deepStrictEqual(so(p('Carrinho de Ferramentas Mecânico 5 Gavetas Vermelho', 'CAR-02')).slice(0, 1), [['MLB3', true, 'CAR-01']], 'o carrinho em outro modelo');
    assert.deepStrictEqual(so(p('Lixa 125mm Grão 120 Velcro', 'LIXA-125')), [['MLB2', true, 'LIXA-225']], 'os números (a medida, o grão) não contam: é o mesmo produto');
    assert.deepStrictEqual(p('Carrinho Mecânico Esteira Deitar', 'EST-1'), [], 'duas palavras soltas em comum não bastam');
    assert.deepStrictEqual(p('Furadeira de Impacto 650W', 'FUR-1'), [], 'nada parecido: nada sugerido');
    assert.deepStrictEqual(p('Furadeira de Impacto', 'K15G'), [], 'a família do SKU sem nenhuma palavra do nome em comum não basta');
    assert.deepStrictEqual(so(p('Nome que não tem nada a ver', 'k10g')), [['MLB1', true, 'K10G']], 'o mesmo SKU (o próprio produto, já anunciado): a categoria dele');
    assert.deepStrictEqual(so(p('Gancho Painel Oficina', 'X-1', [{ sku: 'Y', nome: 'Suporte Gancho Painel Azul', categoria: 'MLB7' }])), [['MLB7', false, 'Y']], 'parecido só pelo nome, sem ser quase igual: sugere, mas não escolhe sozinho');
    assert.deepStrictEqual(so(p('Suporte Gancho Painel Azul Grande', 'X-1', [{ sku: 'Y', nome: 'Suporte Gancho Painel Azul', categoria: 'MLB7' }])), [['MLB7', true, 'Y']], 'o nome quase todo igual, sem família de SKU: forte');
    /* a categoria fora do formato não é sugerida; a mesma categoria vem uma vez (do mais parecido); no máximo 3 */
    assert.deepStrictEqual(p(GANCHO(15), 'K15G', [{ sku: 'K10G', nome: GANCHO(10), categoria: 'lixo' }, { sku: 'K10G', nome: GANCHO(10), categoria: '' }, null, { sku: 'K10G', nome: GANCHO(10) }]), []);
    assert.deepStrictEqual(so(p(GANCHO(15), 'K15G', [{ sku: 'ZZ', nome: 'Ganchos Painel Ferramentas', categoria: 'MLB1' }, { sku: 'K20G', nome: GANCHO(20), categoria: 'MLB1' }])), [['MLB1', true, 'K20G']]);
    assert.strictEqual(p(GANCHO(15), 'K15G', [1, 2, 3, 4, 5].map((i) => ({ sku: 'K' + i + '0G', nome: GANCHO(i * 10), categoria: 'MLB' + i }))).length, 3);
    assert.deepStrictEqual([S.parecidos(null, CASA), S.parecidos({ nome: GANCHO(15) }, null), S.parecidos({ nome: '', sku: '' }, CASA)], [[], [], []], 'sem o que comparar: nada, sem quebrar');
    assert.deepStrictEqual([[...S.palavras('Kit 10 Ganchos Metálicos p/ Painel K10G 225mm')], S.familia('10-AE-8f-225mm-PAI'), S.familia('K10G'), S.familia('12345'), S.familia('LIXA')], [['ganchos', 'metalicos', 'painel'], '#-AE-#F-#MM-PAI', 'K#G', '', '']); }

  /* ═ 2. de onde a casa aprende: o que já foi anunciado, o que ficou salvo na tela, e a foto diária dos anúncios ═ */
  { const p = pasta(); assert.deepStrictEqual(S.conhecidosDe(p), { lista: [], avisos: [] }, 'pasta nova: nada, e sem aviso');
    MEM.criar(p).salvar({ id: '500', sku: 'K10G', nome: GANCHO(10), categoria: 'MLB1', quando: '2026-12-29T10:00:00Z' }); MEM.criar(p).salvar({ id: '501', sku: 'X', nome: 'sem categoria', quando: '2026-12-29T10:00:01Z' });
    MEM.criar(p, MEM.PREENCHIDOS).salvar({ id: '7', sku: 'CAR-01', nome: 'Carrinho 7 Gavetas', quando: '2026-12-29T10:00:02Z', dados: { v: 1, cat: 'MLB3' } }); MEM.criar(p, MEM.PREENCHIDOS).salvar({ id: '8', sku: 'S', nome: 'salvo sem categoria', quando: '2026-12-29T10:00:03Z', dados: { v: 1, cat: '' } });
    fs.mkdirSync(path.join(p, FOTO.PASTA), { recursive: true }); fs.writeFileSync(path.join(p, FOTO.PASTA, '2026-12-29.json'), JSON.stringify({ anuncios: [{ id: 'MLB9', titulo: 'Lixa 225mm', categoria: 'MLB2', skus: ['LIXA-225', 'outro'] }, { id: 'MLB8', titulo: '', categoria: 'MLB4', skus: [] }], tarifas: {}, pesos: {} }));
    const c = S.conhecidosDe(p); assert.deepStrictEqual(c.avisos, []); assert.deepStrictEqual(c.lista, [{ sku: 'K10G', nome: GANCHO(10), categoria: 'MLB1' }, { sku: 'CAR-01', nome: 'Carrinho 7 Gavetas', categoria: 'MLB3' }, { sku: 'LIXA-225', nome: 'Lixa 225mm', categoria: 'MLB2' }]);
    /* o arquivo que não se lê é DITO, e o resto continua valendo: "não li" não é "não tem" */
    fs.writeFileSync(path.join(p, MEM.ARQUIVO), '{quebrado'); let x = S.conhecidosDe(p); assert.deepStrictEqual([x.avisos, x.lista.map((y) => y.sku)], [['não li o que já foi anunciado por aqui'], ['CAR-01', 'LIXA-225']]);
    fs.writeFileSync(path.join(p, MEM.PREENCHIDOS.arquivo), '[]'); x = S.conhecidosDe(p); assert.deepStrictEqual([x.avisos, x.lista.map((y) => y.sku)], [['não li o que já foi anunciado por aqui', 'não li o que estava salvo na tela de anunciar'], ['LIXA-225']]); }

  /* ═ 3. o cofre do preenchido: outro arquivo, o mesmo cuidado ═ */
  { const p = pasta(), ped = MEM.criar(p), pre = MEM.criar(p, MEM.PREENCHIDOS); ped.salvar({ id: '1', tipo: 'x' }); pre.salvar({ id: '1', dados: { v: 1 } }); pre.salvar({ id: '2', dados: { v: 1 } });
    assert.deepStrictEqual([ped.ler('1').tipo, pre.ler('1').dados, ped.todos().length, pre.todos().length, fs.readdirSync(p).sort()], ['x', { v: 1 }, 1, 2, ['ml-anuncio-pedidos.json', 'ml-anuncio-preenchidos.json']], 'o preenchido não se mistura com o pedido do rascunho');
    for (const ruim of ['../fora.json', 'x.txt', 'A.json', 'a b.json', '/etc/x.json']) assert.throws(() => MEM.criar(p, { arquivo: ruim }), /nome de arquivo inválido/, ruim);
    const muitos = {}; for (let i = 1; i <= MEM.PREENCHIDOS.max + 3; i++) muitos[i] = { id: String(i), quando: new Date(1e12 + i * 1000).toISOString() }; fs.writeFileSync(path.join(p, MEM.PREENCHIDOS.arquivo), JSON.stringify({ v: 1, itens: muitos }));
    pre.salvar({ id: '99999', quando: new Date(2e12).toISOString() }); assert.deepStrictEqual([pre.todos().length, pre.ler('1'), !!pre.ler('4'), !!pre.ler('5'), !!pre.ler('99999')], [MEM.PREENCHIDOS.max, null, false, true, true], 'o teto do preenchido é o dele (500): saem os mais antigos');
    fs.writeFileSync(path.join(p, MEM.PREENCHIDOS.arquivo), 'lixo'); assert.throws(() => pre.todos(), /não se lê/); assert.throws(() => pre.salvar({ id: '5' }), /não se lê/); assert.strictEqual(fs.readFileSync(path.join(p, MEM.PREENCHIDOS.arquivo), 'utf8'), 'lixo', 'o que não se lê não é trocado por um vazio'); }

  /* ═ 4. as rotas: salvar e esquecer (POST ml-anuncio-cadastro), o guardado e a sugestão (GET ml-anuncio-novo) ═ */
  { process.env.ADMIN_KEY = 'chave-de-mentira'; let dir = pasta(), corpo = null, mlFora = false; const pedidos = [];
    const CATS = { MLB1: ['Ferramentas', 'Organização', 'Ganchos'], MLB5: ['Casa', 'Ganchos de Parede'] };
    const ml = async (u) => { pedidos.push(u); if (mlFora) throw new Error('fora'); let x; if ((x = /^\/categories\/(MLB\d+)$/.exec(u))) { if (!CATS[x[1]]) return { status: 404, body: { message: 'not found' } }; return { status: 200, body: { id: x[1], name: 'x', path_from_root: CATS[x[1]].map((name) => ({ name })) } }; } if (/^\/sites\/MLB\/domain_discovery\/search\?limit=8&q=/.test(u)) return { status: 200, body: [{ category_id: 'MLB5' }, { category_id: 'MLB1' }] }; return { status: 404, body: {} }; };
    const deps = () => ({ ehAdmin: (s) => s.nome === 'diego', CACHE_DIR: dir, readBody: async () => corpo, garantirTokenML: async () => 't', pausaMs: 0, dorme: async () => {}, fetch: async (u) => { const r = await ml(u.replace(/^https:\/\/[^/]+/, '')); return { ok: r.status === 200, status: r.status, headers: { get: () => null }, json: async () => r.body, text: async () => JSON.stringify(r.body) }; } });
    const base = { EMPRESA: 'good', PREFIXO: '/g', json: (z, s, c) => { z.s = s; z.c = c; }, lerChaveAdmin: (q) => q.headers.k, validarSessao: (k) => (k ? { nome: k } : null), deps };
    const PROD = { 2: { id: 2, codigo: 'K15G', nome: GANCHO(15), formato: 'S', descricaoCurta: 'd', gtin: '', midia: { imagens: { externas: [{ link: 'https://f/1' }], internas: [] } } } };
    const cad = CAD.criar(Object.assign({ bling: () => { throw new Error('salvar não vai ao Bling'); }, lojas: () => [77] }, base)), novo = NOVO.criar(Object.assign({ bling: () => ({ buscarProdutoPorId: async (id) => PROD[id] || null }) }, base));
    const post = async (b, k = 'chave-de-mentira') => { corpo = b; const z = {}; assert.strictEqual(await cad({ headers: { k } }, z, '/g/ml-anuncio-cadastro', 'POST', new URL('http://x/')), true); return z; };
    const get = async (q, k = 'chave-de-mentira') => { const z = {}; assert.strictEqual(await novo({ headers: { k } }, z, '/g/ml-anuncio-novo', 'GET', new URL('http://x/?' + q)), true); return z; };
    const DADOS = { v: 1, cat: 'MLB1', vai: { c: true, p: false }, titulos: { c: 'Kit 15 Ganchos', p: '' }, valores: { BRAND: 'G' }, medidas: {}, eixo: {}, vars: {}, fez: { c: { id: '500', pedido: 'abc', mlb: '', situacao: null, aguardando: false, aviso: '', faltas: [] }, p: null } };
    /* nada salvo: o produto vem com guardado null */
    let r = await get('produto=2'); assert.deepStrictEqual([r.s, r.c.produto.sku, r.c.guardado, 'guardado_erro' in r.c], [200, 'K15G', null, false]);
    /* salva, lê de volta, salva por cima, esquece */
    r = await post({ acao: 'salvar', produto: '2', sku: ' K15G ', nome: GANCHO(15), dados: DADOS }); assert.ok(r.s === 200 && r.c.ok === true && r.c.empresa === 'good' && !isNaN(Date.parse(r.c.quando)), JSON.stringify(r.c)); const q1 = r.c.quando;
    assert.deepStrictEqual(MEM.criar(dir, MEM.PREENCHIDOS).ler('2'), { id: '2', quando: q1, sku: 'K15G', nome: GANCHO(15), dados: DADOS }); assert.ok(!fs.existsSync(path.join(dir, MEM.ARQUIVO)), 'o salvar não mexe na memória dos pedidos');
    r = await get('produto=2'); assert.deepStrictEqual(r.c.guardado, { quando: q1, dados: DADOS }, 'reabrindo o produto, o que foi salvo volta');
    r = await post({ acao: 'salvar', produto: 2, dados: Object.assign({}, DADOS, { cat: 'MLB5' }) }); assert.strictEqual(r.c.ok, true); assert.deepStrictEqual([(await get('produto=2')).c.guardado.dados.cat, MEM.criar(dir, MEM.PREENCHIDOS).todos().length], ['MLB5', 1], 'salvar de novo fica por cima: um por produto');
    r = await post({ acao: 'esquecer', produto: '2' }); assert.deepStrictEqual([r.c.ok, r.c.esquecido, (await get('produto=2')).c.guardado], [true, true, null]); r = await post({ acao: 'esquecer', produto: '2' }); assert.strictEqual(r.c.ok, true, 'esquecer o que já não está: é o que se queria');
    /* o que não se salva, dito */
    for (const [b, erro] of [[{ acao: 'salvar', produto: 'abc', dados: DADOS }, /id do produto/], [{ acao: 'salvar', dados: DADOS }, /id do produto/], [{ acao: 'salvar', produto: '2' }, /não veio o que salvar/], [{ acao: 'salvar', produto: '2', dados: [1] }, /não veio o que salvar/], [{ acao: 'salvar', produto: '2', dados: 'x' }, /não veio o que salvar/], [{ acao: 'salvar', produto: '2', dados: { v: 1, x: 'a'.repeat(CAD.MAX_PREENCHIDO) } }, /passou do tamanho/], [{ acao: 'esquecer', produto: '../2' }, /id do produto/]]) { r = await post(b); assert.ok(r.s === 200 && r.c.ok === false && erro.test(r.c.erro), JSON.stringify(b).slice(0, 80) + ' → ' + JSON.stringify(r.c)); }
    assert.strictEqual(MEM.criar(dir, MEM.PREENCHIDOS).todos().length, 0, 'nada do que foi recusado ficou gravado');
    /* só o admin: a chave, ou a sessão de admin; a sessão comum e a chave errada não entram */
    r = await post({ acao: 'salvar', produto: '2', dados: DADOS }, 'outra'); assert.strictEqual(r.s, 404); r = await post({ acao: 'salvar', produto: '2', dados: DADOS }, null); assert.strictEqual(r.s, 404); r = await post({ acao: 'esquecer', produto: '2' }, 'outra'); assert.strictEqual(r.s, 404); assert.strictEqual(MEM.criar(dir, MEM.PREENCHIDOS).todos().length, 0);
    /* o arquivo que não se lê: salvar DIZ que não salvou (e não troca o arquivo), e o produto vem com o aviso — não é "nada salvo" */
    { const arq = path.join(dir, MEM.PREENCHIDOS.arquivo), calado = console.error; fs.writeFileSync(arq, '{quebrado'); console.error = () => {};
      try { r = await post({ acao: 'salvar', produto: '2', dados: DADOS }); assert.deepStrictEqual([r.c.ok, r.c.erro], [false, 'não consegui salvar no servidor']); r = await post({ acao: 'esquecer', produto: '2' }); assert.deepStrictEqual([r.c.ok, r.c.erro], [false, 'não consegui apagar o que estava salvo']); } finally { console.error = calado; }
      assert.strictEqual(fs.readFileSync(arq, 'utf8'), '{quebrado'); r = await get('produto=2'); assert.deepStrictEqual([r.c.produto.sku, r.c.guardado, r.c.guardado_erro], ['K15G', null, 'não consegui ler o que estava salvo'], 'o produto abre mesmo assim'); fs.rmSync(arq); }
    /* sem a pasta de dados: dito, e o produto abre sem guardado */
    { const d = dir; dir = undefined; r = await post({ acao: 'salvar', produto: '2', dados: DADOS }); assert.ok(r.c.ok === false && /sem a pasta de dados/.test(r.c.erro)); assert.deepStrictEqual((await get('produto=2')).c.guardado, null); dir = d; }

    /* a sugestão: a que a casa já usou em produto parecido vem primeiro, com o porquê e o caminho lido no Mercado Livre; depois as que o Mercado Livre sugere pelo nome */
    r = await get('sugerir=' + encodeURIComponent(GANCHO(15)) + '&sku=K15G'); assert.deepStrictEqual([r.s, r.c.ok, r.c.avisos, r.c.sugestoes], [200, true, [], [{ id: 'MLB5', caminho: CATS.MLB5, origem: 'ml', forte: false }, { id: 'MLB1', caminho: CATS.MLB1, origem: 'ml', forte: false }]], 'a casa ainda não anunciou nada parecido: só as do Mercado Livre');
    await post({ acao: 'salvar', produto: '10', sku: 'K10G', nome: GANCHO(10), dados: Object.assign({}, DADOS, { cat: 'MLB1' }) });   /* o dono escolheu a categoria do kit de 10 */
    r = await get('sugerir=' + encodeURIComponent(GANCHO(15)) + '&sku=K15G'); assert.deepStrictEqual(r.c.sugestoes, [{ id: 'MLB1', caminho: CATS.MLB1, origem: 'casa', forte: true, de: { sku: 'K10G', nome: GANCHO(10) } }, { id: 'MLB5', caminho: CATS.MLB5, origem: 'ml', forte: false }], 'o kit de 15 já vem com a categoria do kit de 10, e ela não se repete na lista do Mercado Livre');
    /* a categoria da casa que o Mercado Livre não reconhece mais não é sugerida — e é dito */
    MEM.criar(dir).salvar({ id: '600', sku: 'K20G', nome: GANCHO(20), categoria: 'MLB404', quando: '2026-12-29T10:00:00Z' }); r = await get('sugerir=' + encodeURIComponent(GANCHO(15)) + '&sku=K15G');
    assert.deepStrictEqual([r.c.sugestoes.map((x) => x.id), r.c.avisos], [['MLB1', 'MLB5'], ['não consegui ler a categoria MLB404 no Mercado Livre']]);
    /* o que a casa não conseguiu ler (o arquivo dos pedidos quebrado) chega à tela como aviso, e o resto da sugestão vale */
    { const arq = path.join(dir, MEM.ARQUIVO), bom = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '{quebrado'); r = await get('sugerir=' + encodeURIComponent(GANCHO(15)) + '&sku=K15G'); fs.writeFileSync(arq, bom);
      assert.deepStrictEqual([r.c.ok, r.c.sugestoes.map((x) => x.id + ':' + x.origem), r.c.avisos], [true, ['MLB1:casa', 'MLB5:ml'], ['não li o que já foi anunciado por aqui']]); }
    /* o Mercado Livre fora: o que não deu pra sugerir é DITO; nada vira "não tem" calado */
    mlFora = true; r = await get('sugerir=' + encodeURIComponent(GANCHO(15)) + '&sku=K15G'); assert.strictEqual(r.c.ok, true); assert.deepStrictEqual(r.c.sugestoes, []); assert.ok(r.c.avisos.length === 3 && /não sugeriu pelo nome/.test(r.c.avisos[2]), JSON.stringify(r.c.avisos)); mlFora = false;
    /* um pedido de cada vez, só leitura, só admin */
    assert.deepStrictEqual([(await get('sugerir=abc&produto=2')).s, (await get('sugerir=abc', 'outra')).s, (await get('sugerir=')).s], [400, 404, 400]); assert.ok(pedidos.every((u) => /^\/(categories|sites)\//.test(u))); }

  /* ═ 5. a tela, sem navegador: o que se guarda e o que volta ═ */
  { const prod = (x) => Object.assign({ sku: 'LIXA-PAI', nome: 'Lixas', marca: 'G', medidas: { largura: 22.5, altura: 23, profundidade: 1, peso_g: 390 }, fotos: { links: ['a'] }, variacoes: [{ sku: 'G40', opcoes: [{ nome: 'GRÃO', valor: '40' }], fotos: { links: [] } }, { sku: 'G120', opcoes: [{ nome: 'GRÃO', valor: '120' }], fotos: { links: [] } }] }, x), linha = { idp: 7, ml: { an: [], precoC: 50, precoP: 60 } };
    const CAT = { id: 'MLB9', folha: true, caminho: ['Lixas'], campos: [{ id: 'BRAND', nome: 'Marca', valores: [] }, { id: 'GRITS_NUMBER', nome: 'Grão', valores: [] }] };
    const it = M.esteiraItemNovo(linha, prod()); assert.deepStrictEqual(M.esteiraGuardar(it), { v: 1, cat: '', vai: { c: true, p: true }, titulos: { c: '', p: '' }, valores: {}, medidas: {}, eixo: {}, vars: { G40: { vai: true, c: null, p: null }, G120: { vai: true, c: null, p: null } }, fez: { c: null, p: null } }, 'o item recém-aberto: nada da pessoa ainda (as medidas são as do cadastro)');
    it.catPedida = 'MLB9'; assert.strictEqual(M.esteiraGuardar(it).cat, 'MLB9', 'a categoria que ainda está chegando já é a escolhida'); it.cat = CAT;
    it.vai.p = false; it.titulos.c = 'Kit 10 Lixas'; it.valores = { BRAND: 'Girassol' }; it.eixo = { 'GRÃO': 'GRITS_NUMBER' }; it.medidas.largura = 30; it.medidas.altura = null; it.vars.G40 = { vai: false, c: 45.5, p: null }; it.precos.c = 999;
    it.fez.c = { id: '500', pedido: 'h1', faltas: ['x'.repeat(400)], andando: '', erro: 'já foi', rascunho: '9' }; it.fez.p = { id: '501', mlb: 'MLB1234567', situacao: 'active', aguardando: false, aviso: '', faltas: [], pedido: 'h2' };
    const g = M.esteiraGuardar(it), ida = JSON.parse(JSON.stringify(g));
    assert.deepStrictEqual(g, { v: 1, cat: 'MLB9', vai: { c: true, p: false }, titulos: { c: 'Kit 10 Lixas', p: '' }, valores: { BRAND: 'Girassol' }, medidas: { largura: 30 }, eixo: { 'GRÃO': 'GRITS_NUMBER' }, vars: { G40: { vai: false, c: 45.5, p: null }, G120: { vai: true, c: null, p: null } },
      fez: { c: { id: '500', pedido: 'h1', mlb: '', situacao: null, aguardando: false, aviso: '', faltas: ['x'.repeat(300)] }, p: { id: '501', pedido: 'h2', mlb: 'MLB1234567', situacao: 'active', aguardando: false, aviso: '', faltas: [] } } }, 'só o que é da pessoa: sem preço (vem da grade), só a medida que ela mudou, sem o erro e o "andando" da hora');
    assert.ok(!/999|precos/.test(JSON.stringify(g)));
    /* volta num item recém-lido — o cadastro do Bling mudou no meio-tempo: a altura foi corrigida, saiu uma variação e entrou outra */
    const p2 = prod({ medidas: { largura: 22.5, altura: 25, profundidade: 1, peso_g: 390 }, variacoes: [{ sku: 'G40', opcoes: [{ nome: 'GRÃO', valor: '40' }], fotos: { links: [] } }, { sku: 'G80', opcoes: [{ nome: 'GRÃO', valor: '80' }], fotos: { links: [] } }] });
    const v = M.esteiraVoltar(M.esteiraItemNovo({ idp: 7, ml: { an: [], precoC: 70, precoP: 80 } }, p2), ida);
    assert.deepStrictEqual([v.vai, v.titulos, v.valores, v.eixo, v.vars, v.medidas, v.precos, v.cat], [{ c: true, p: false }, { c: 'Kit 10 Lixas', p: '' }, { BRAND: 'Girassol' }, { 'GRÃO': 'GRITS_NUMBER' }, { G40: { vai: false, c: 45.5, p: null }, G80: { vai: true, c: null, p: null } }, { largura: 30, altura: 25, profundidade: 1, peso_g: 390 }, { c: 70, p: 80 }, null],
      'a medida que a pessoa mudou volta; a que ela não mudou é a do cadastro de HOJE; a variação que saiu não volta; o preço é o da grade de hoje; a categoria chega depois, pelo servidor');
    assert.deepStrictEqual(v.fez, g.fez, 'o rascunho e o anúncio que já existem seguem lembrados');
    /* ida e volta sem perder nada (com o mesmo cadastro) */
    { const w = M.esteiraVoltar(M.esteiraItemNovo(linha, prod()), ida); w.catPedida = ida.cat; assert.deepStrictEqual(M.esteiraGuardar(w), g); }
    /* o que veio torto não derruba nem entra */
    const limpo = () => JSON.stringify(M.esteiraGuardar(M.esteiraItemNovo(linha, prod())));
    for (const torto of [null, undefined, 'x', [], { v: 2, titulos: { c: 'x' } }, {}]) assert.strictEqual(JSON.stringify(M.esteiraGuardar(M.esteiraVoltar(M.esteiraItemNovo(linha, prod()), torto))), limpo(), JSON.stringify(torto));
    { const w = M.esteiraVoltar(M.esteiraItemNovo(linha, prod()), { v: 1, vai: { c: 'sim', p: 0 }, titulos: { c: 5, p: ['x'] }, valores: { BRAND: 7, MODEL: 'ok' }, medidas: { largura: 'abc', altura: -1, peso_g: 5e9, profundidade: 4.2 }, eixo: { 'GRÃO': {} }, vars: { G40: 'x', G120: { vai: false, c: 'abc', p: -2 } }, fez: { c: { id: 'abc', mlb: 'x' }, p: { id: '9; rm', mlb: 'MLB1234567', faltas: 'x' } } });
      assert.deepStrictEqual([w.vai, w.titulos, w.valores, w.medidas, w.eixo, w.vars, w.fez], [{ c: true, p: true }, { c: '', p: '' }, { MODEL: 'ok' }, { largura: 23, altura: 23, profundidade: 5, peso_g: 390 }, {}, { G40: { vai: true, c: null, p: null }, G120: { vai: false, c: null, p: null } }, { c: null, p: { id: '', pedido: '', mlb: 'MLB1234567', situacao: null, aguardando: false, aviso: '', faltas: [] } }], 'cada coisa fora do formato fica de fora; o resto entra'); }
    /* a data do salvo, na hora de São Paulo (01/01/2027), em qualquer computador */
    { const d = new Date('2026-12-29T14:05:00-03:00'); assert.deepStrictEqual([M.esteiraQuandoFoi(d.toISOString()), M.esteiraQuandoFoi(''), M.esteiraQuandoFoi('?'), M.esteiraQuandoFoi(null), M.esteiraQuandoFoi(new Date('2026-01-03T09:30:00-03:00').toISOString())], ['29/12 14:05', '', '', '', '03/01 09:30']); } }

  /* ═ 6. o salvador: quando salvar e o que dizer — nunca "salvo" com algo por salvar, indo ou com erro ═ */
  { const mundo = () => { const w = { sv: { a: {}, b: {} }, foto: { a: 'A1', b: 'B1' }, idas: [], fila: [], rel: [], avisos: 0 };
      w.S = M.esteiraSalvador({ espera: 1500, de: (id) => w.sv[id] || null, foto: (id) => w.foto[id], mudou: () => { w.avisos++; }, relogio: { poe: (f, ms) => { const r = { f, ms, vivo: true }; w.rel.push(r); return r; }, tira: (r) => { if (r) r.vivo = false; } },
        manda: (id, foto) => { w.idas.push([id, foto]); return new Promise((ok, erro) => { w.fila.push({ ok, erro }); }); } });
      w.vivos = () => w.rel.filter((r) => r.vivo); w.dispara = () => { const r = w.vivos()[0]; r.vivo = false; r.f(); }; w.responde = async (x) => { const p = w.fila.shift(); if (x instanceof Error) p.erro(x); else p.ok(x); await new Promise((r) => setImmediate(r)); }; w.diz = (clicou) => w.S.estado(['a', 'b', 'nao-lido'], clicou); return w; };
    const Q = new Date('2026-12-29T14:05:00-03:00').toISOString(), SALVO = { classe: 'n-ok', texto: '✔ salvo em 29/12 14:05' }, PEND = { classe: 'n-x', texto: 'tem mudança sem salvar' }, INDO = { classe: 'n-x', texto: 'salvando...' };
    let w = mundo(); assert.deepStrictEqual([w.diz(), w.diz(true)], [{ classe: 'n-ok', texto: '' }, { classe: 'n-ok', texto: 'nada pra salvar ainda' }], 'nada mexido, nada salvo: não diz "salvo"');
    /* mexeu: espera 1,5 s da ÚLTIMA mudança (o relógio anterior é desfeito), manda uma vez, e só diz salvo quando o servidor disse */
    w.S.tocou('a'); w.S.tocou('a'); assert.deepStrictEqual([w.vivos().length, w.vivos()[0].ms, w.idas, w.diz()], [1, 1500, [], PEND]); w.dispara(); assert.deepStrictEqual([w.idas, w.diz()], [[['a', 'A1']], INDO]);
    await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.diz(), w.sv.a.ultimo, w.sv.a.pend, w.vivos().length], [SALVO, 'A1', false, 0]); assert.ok(w.avisos >= 3, 'a tela é avisada a cada passo');
    /* mexeu enquanto ia: o que voltou não é mais o que está na tela — continua por salvar e vai de novo */
    w.foto.a = 'A2'; w.S.tocou('a'); w.dispara(); w.foto.a = 'A3'; w.S.tocou('a'); assert.strictEqual(w.idas.length, 2); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.sv.a.ultimo, w.diz(), w.vivos().length], ['A2', PEND, 1], 'salvo o A2, e o A3 por salvar');
    w.dispara(); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.idas.map((x) => x[1]), w.diz()], [['A1', 'A2', 'A3'], SALVO]);
    /* clicou duas vezes com um indo: não vão dois juntos */
    w.foto.a = 'A4'; w.S.tocou('a', true); w.S.tocou('a', true); w.S.salvar('a'); assert.strictEqual(w.idas.length, 4); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.idas.length, w.vivos().length, w.diz()], [4, 0, SALVO], 'a segunda não tinha nada novo: não repete');
    /* mexeu e voltou ao que já está no servidor: não manda de novo */
    w.S.tocou('a'); w.dispara(); assert.deepStrictEqual([w.idas.length, w.diz()], [4, SALVO]);
    /* o erro é DITO, fica por salvar e não fica tentando sozinho; o botão tenta de novo */
    w.foto.b = 'B2'; w.S.tocou('b', true); await w.responde({ ok: false, motivo: 'o servidor respondeu 502' }); assert.deepStrictEqual([w.diz(), w.sv.b.pend, w.vivos().length, w.idas.length], [{ classe: 'n-er', texto: 'Não salvou: o servidor respondeu 502. Clique em Salvar.' }, true, 0, 5], 'com um item salvo e outro com erro, o rodapé diz o erro — nunca "salvo"');
    w.S.tudo(['a', 'b', 'nao-lido'], true); assert.deepStrictEqual(w.idas.slice(5), [['b', 'B2']], 'o botão manda o que falhou; o que já está igual ao servidor não'); await w.responde(new Error('caiu')); assert.strictEqual(w.diz().texto, 'Não salvou: o servidor não respondeu. Clique em Salvar.');
    w.S.tudo(['a', 'b'], true); await w.responde(null); assert.strictEqual(w.diz().classe, 'n-er', 'resposta vazia não é "salvo"'); w.S.tudo(['a', 'b'], true); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.diz(), w.sv.b.ultimo], [SALVO, 'B2'], 'depois do erro, o botão salvou');
    w = mundo(); w.S.tocou('a', true); await w.responde({ ok: true }); assert.ok(/^✔ salvo em \d\d\/\d\d \d\d:\d\d$/.test(w.diz().texto), 'o servidor não disse a hora: vale a de agora — ' + w.diz().texto);
    /* o botão salva também o que não foi mexido (a categoria que veio sugerida); o salvar sozinho, não */
    w = mundo(); w.S.tudo(['a', 'b']); assert.deepStrictEqual([w.idas, w.diz()], [[], { classe: 'n-ok', texto: '' }], 'ninguém mexeu: fechar a tela não cria nada no servidor'); w.S.tudo(['a', 'b'], true); assert.deepStrictEqual(w.idas, [['a', 'A1'], ['b', 'B1']]);
    await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual(w.diz(), INDO, 'um salvo e outro indo: ainda não é "salvo"'); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual(w.diz(), SALVO);
    /* veio do que estava salvo: o que está na tela É o que está no servidor */
    w = mundo(); w.S.veio('a', Q); assert.deepStrictEqual([w.diz(), w.sv.a.ultimo], [SALVO, 'A1']); w.S.tocou('a'); w.dispara(); w.S.tudo(['a'], true); assert.deepStrictEqual(w.idas, [], 'sem mudança, nem o botão manda de novo'); w.foto.a = 'A9'; w.S.tocou('a', true); assert.deepStrictEqual(w.idas, [['a', 'A9']]); await w.responde({ ok: true, quando: Q });
    /* o item que ainda não foi lido não é salvo */
    w.S.tocou('nao-lido'); w.S.salvar('nao-lido'); w.S.veio('nao-lido', Q); w.S.suspende('nao-lido'); w.S.retoma('nao-lido'); assert.deepStrictEqual([w.idas.length, w.vivos().length], [1, 0]);
    /* COMEÇAR DO ZERO: enquanto o apagar não volta, nada do item sai — nem pelo relógio, nem pelo botão, nem fechando a tela ou saindo da página. O salvar chegaria depois do apagar
       e traria de volta o que a pessoa pediu pra apagar (Codex #2509) */
    w.foto.b = 'B7'; w.S.tocou('b'); assert.strictEqual(w.vivos().length, 1); w.S.suspende('b'); assert.deepStrictEqual([w.vivos().length, w.diz()], [0, PEND], 'suspenso: o relógio é desfeito, e continua dito que tem mudança sem salvar');
    w.S.sair(['a', 'b']); w.S.tudo(['a', 'b'], true); w.S.salvar('b'); w.S.tocou('b'); assert.deepStrictEqual([w.idas.length, w.vivos().length], [1, 0], 'suspenso, a mudança não arma o relógio'); w.S.tocou('b', true); assert.deepStrictEqual([w.idas.length, w.vivos().length], [1, 0], 'suspenso, nada sai');
    /* o apagar não confirmou: volta a valer e o que ficou por salvar é armado de novo */
    w.S.retoma('b'); assert.deepStrictEqual([w.vivos().length, w.idas.length, w.sv.b.parado], [1, 1, false]); w.dispara(); assert.deepStrictEqual(w.idas[1], ['b', 'B7']); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual(w.diz(), SALVO);
    /* …e mesmo sem nada por salvar: não se sabe se o servidor apagou (a resposta pode ter se perdido) e a pessoa continua vendo o item — o que está na tela é salvo de novo, em vez
       de seguir dizendo "salvo" de uma coisa que pode não estar mais lá */
    w.S.suspende('b'); w.S.retoma('b'); assert.deepStrictEqual([w.sv.b.ultimo, w.vivos().length, w.diz()], [null, 1, PEND]); w.dispara(); assert.deepStrictEqual(w.idas[2], ['b', 'B7']); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.diz(), w.sv.b.ultimo], [SALVO, 'B7']);
    /* O SALVAR QUE NÃO CONFIRMOU: o A está confirmado; o B foi e a resposta se perdeu (o servidor pode ter ficado com o B); a pessoa volta pro A. Não se sabe mais o que está no
       servidor: o A VAI de novo — não se diz "salvo" por ele ser igual ao último confirmado (Codex #2509) */
    w = mundo(); w.S.tocou('a', true); await w.responde({ ok: true, quando: Q }); w.foto.a = 'B'; w.S.tocou('a', true); await w.responde(new Error('a resposta se perdeu')); assert.deepStrictEqual([w.sv.a.ultimo, w.diz().classe], [null, 'n-er']);
    w.foto.a = 'A1'; w.S.tocou('a'); assert.strictEqual(w.diz().classe, 'n-er', 'voltou ao que era: o erro continua dito até o servidor confirmar'); w.dispara(); assert.deepStrictEqual(w.idas.map((x) => x[1]), ['A1', 'B', 'A1'], 'o A é mandado de novo'); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.diz(), w.sv.a.ultimo], [SALVO, 'A1']);
    /* o mesmo pelo botão e pela saída da página */
    w = mundo(); w.S.tocou('a', true); await w.responde({ ok: true, quando: Q }); w.foto.a = 'B'; w.S.tocou('a', true); await w.responde({ ok: false, motivo: 'o servidor respondeu 502' }); w.foto.a = 'A1'; w.S.tudo(['a'], true); assert.strictEqual(w.idas.length, 3); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual(w.diz(), SALVO);
    w = mundo(); w.S.tocou('a', true); await w.responde({ ok: true, quando: Q }); w.foto.a = 'B'; w.S.tocou('a', true); await w.responde(null); w.foto.a = 'A1'; w.S.sair(['a']); assert.deepStrictEqual(w.idas.map((x) => x[1]), ['A1', 'B', 'A1'], 'saindo com erro, tenta mais uma vez — e manda o que está na tela');
    /* SAINDO DA PÁGINA (F5, fechou a aba) com um salvar no ar e mais uma mudança: a resposta do primeiro não volta pra uma página que morreu — o mais novo vai JÁ, atrás dele (Codex #2509) */
    w = mundo(); w.S.tocou('a', true); w.foto.a = 'A2'; w.S.tocou('a'); w.S.tudo(['a', 'b']); assert.deepStrictEqual(w.idas, [['a', 'A1']], 'com a página viva, um por vez: o A2 espera o A1 voltar');
    w.S.sair(['a', 'b', 'nao-lido']); assert.deepStrictEqual([w.idas, w.vivos().length], [[['a', 'A1'], ['a', 'A2']], 0], 'saindo, o A2 vai sem esperar; o que ninguém mexeu (b) não vai'); w.S.sair(['a']); w.S.sair(['a']); assert.strictEqual(w.idas.length, 2, 'o que já está indo não vai de novo');
    /* a página não morreu (voltou do cache do navegador): as duas respostas chegam na ordem e o estado fica certo */
    await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.sv.a.ultimo, w.diz()], ['A1', INDO], 'voltou o 1º, o 2º ainda no ar: não é "salvo"'); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.sv.a.ultimo, w.sv.a.pend, w.sv.a.indo, w.diz(), w.vivos().length], ['A2', false, 0, SALVO, 0]);
    /* saindo sem nada no ar: o que estava esperando o relógio vai na hora; o que não mudou não vai */
    w = mundo(); w.S.veio('b', Q); w.S.tocou('a'); w.S.tocou('b'); w.S.sair(['a', 'b']); assert.deepStrictEqual([w.idas, w.vivos().length], [[['a', 'A1']], 0]); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual(w.diz(), SALVO);
    /* dos dois no ar, o 1º falhou e o 2º entrou: está salvo (o mais novo). O 1º entrou e o 2º falhou: o erro é dito, e fica por salvar */
    w = mundo(); w.S.tocou('a', true); w.foto.a = 'A2'; w.S.tocou('a'); w.S.sair(['a']); await w.responde({ ok: false, motivo: 'caiu' }); assert.strictEqual(w.diz().classe, 'n-er'); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.sv.a.ultimo, w.diz(), w.vivos().length], ['A2', SALVO, 0]);
    w = mundo(); w.S.tocou('a', true); w.foto.a = 'A2'; w.S.tocou('a'); w.S.sair(['a']); await w.responde({ ok: true, quando: Q }); await w.responde({ ok: false, motivo: 'caiu' }); assert.deepStrictEqual([w.sv.a.ultimo, w.sv.a.pend, w.diz().texto, w.vivos().length], [null, true, 'Não salvou: caiu. Clique em Salvar.', 0]);
    /* mexeu de novo com os dois no ar (a página seguiu viva): depois do último voltar, o que está na tela vai */
    w = mundo(); w.S.tocou('a', true); w.foto.a = 'A2'; w.S.tocou('a'); w.S.sair(['a']); w.foto.a = 'A3'; await w.responde({ ok: true, quando: Q }); assert.strictEqual(w.vivos().length, 0, 'com um ainda no ar, não arma o relógio'); await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([w.sv.a.ultimo, w.diz(), w.vivos().length], ['A2', PEND, 1]);
    /* o item foi trocado (começar do zero) com um salvar no ar: a resposta é do antigo, e o novo não herda nada */
    w = mundo(); const velho = w.sv.a; w.S.tocou('a', true); w.sv.a = {}; w.foto.a = 'ZERO'; await w.responde({ ok: true, quando: Q }); assert.deepStrictEqual([velho.ultimo, w.sv.a, w.vivos().length, w.idas.length], ['A1', {}, 0, 1]); }

  /* ═ 7. o fundo da extensão: pede a sugestão e manda salvar e esquecer, com a chave no cabeçalho ═ */
  { const f = [], amb = { ler: async () => ({ tb_empresa: 'amb', sceKey: 'CH' }), ficha: () => ({ checkout: 'amb-checkout-offline' }), fetch: async (u, o) => { f.push([u.split('offline')[1], o.method, o.headers['X-Admin-Key'], o.body ? JSON.parse(o.body) : null]); return { ok: true, status: 200, json: async () => ({ ok: true, quando: 'q' }) }; } };
    for (const m of [{ sugerir: ' Kit 15 Ganchos & cia ', sku: ' K15G ' }, { sugerir: 'Lixa 225' }, { sugerir: 'ab', sku: 'X' }, { sugerir: '' }, { sugerir: 'x'.repeat(300), sku: 'y'.repeat(200) }]) await BG.tbAnuncioNovoPedir(m, amb);
    assert.deepStrictEqual(f.map((x) => x.slice(0, 3)), [['/ml-anuncio-novo?sugerir=Kit%2015%20Ganchos%20%26%20cia&sku=K15G', 'GET', 'CH'], ['/ml-anuncio-novo?sugerir=Lixa%20225&sku=', 'GET', 'CH'], ['/ml-anuncio-novo?sugerir=' + 'x'.repeat(200) + '&sku=' + 'y'.repeat(80), 'GET', 'CH']], 'o nome curto demais não é pedido; o comprido é cortado; a chave vai no cabeçalho');
    f.length = 0; const S1 = { acao: 'salvar', produto: '2', sku: 'K15G', nome: 'Kit', dados: { v: 1 } }, E1 = { acao: 'esquecer', produto: '2' };
    assert.deepStrictEqual([await BG.tbCadastroPedir({ pedido: S1 }, amb), await BG.tbCadastroPedir({ pedido: E1 }, amb)], [{ ok: true, dados: { ok: true, quando: 'q' } }, { ok: true, dados: { ok: true, quando: 'q' } }]);
    assert.deepStrictEqual(f, [['/ml-anuncio-cadastro', 'POST', 'CH', S1], ['/ml-anuncio-cadastro', 'POST', 'CH', E1]]);
    /* salvar e esquecer do MESMO produto vão ao servidor um de cada vez, na ordem em que chegaram (saindo da página, a tela manda o mais novo com o anterior no ar): o mais velho
       nunca chega depois. Produtos diferentes não esperam um pelo outro; a falha de um não segura o seguinte; criar e publicar não entram nessa fila (Codex #2509) */
    { const ev = [], solta = {}, lento = { ler: amb.ler, ficha: amb.ficha, fetch: (u, o) => { const b = JSON.parse(o.body), k = b.acao + ':' + b.produto + ':' + ((b.dados && b.dados.n) || ''); ev.push('foi ' + k); return new Promise((ok, erro) => { solta[k] = (x) => { ev.push('voltou ' + k); if (x instanceof Error) erro(x); else ok({ ok: true, status: 200, json: async () => ({ ok: true }) }); }; }); } };
      const vez = () => new Promise((r) => setImmediate(r)), S = (produto, n) => BG.tbCadastroPedir({ pedido: { acao: 'salvar', produto, dados: { v: 1, n } } }, lento);
      const p1 = S('2', 1), p2 = S('2', 2), p3 = BG.tbCadastroPedir({ pedido: { acao: 'esquecer', produto: '2' } }, lento), q1 = S('3', 1), c1 = BG.tbCadastroPedir({ pedido: { acao: 'criar', produto: '2' } }, lento); await vez(); await vez();
      assert.deepStrictEqual(ev, ['foi criar:2:', 'foi salvar:2:1', 'foi salvar:3:1'], 'do produto 2 só o 1º salvar saiu; o do produto 3 e o criar não esperam'); solta['salvar:2:1'](new Error('caiu')); await vez(); await vez(); await vez();
      assert.deepStrictEqual(ev.slice(3), ['voltou salvar:2:1', 'foi salvar:2:2'], 'o 1º falhou: o 2º vai mesmo assim, e só depois dele'); solta['salvar:2:2'](); await vez(); await vez(); await vez(); assert.deepStrictEqual(ev.slice(5), ['voltou salvar:2:2', 'foi esquecer:2:']); solta['esquecer:2:'](); solta['salvar:3:1'](); solta['criar:2:']();
      const r = await Promise.all([p1, p2, p3, q1, c1]); assert.deepStrictEqual(r.map((x) => x.ok), [false, true, true, true, true]); assert.strictEqual(r[0].sem_resposta, true);
      /* a empresa foi trocada na Central com um salvar esperando a vez: os dois pedidos que chegaram com a AMB vão pra AMB; só o que chegou depois vai pra GOOD (Codex #2509) */
      { let emp = 'amb'; const urls = [], sol = [], troca = { ler: async () => ({ tb_empresa: emp, sceKey: 'CH-' + emp }), ficha: (e) => ({ checkout: e + '-checkout-offline' }), fetch: (u, o) => { urls.push(u.replace(/^https:\/\/[^/]+/, '') + ' ' + o.headers['X-Admin-Key'] + ' n' + JSON.parse(o.body).dados.n); return new Promise((ok) => { sol.push(() => ok({ ok: true, status: 200, json: async () => ({ ok: true }) })); }); } };
        const G = (n) => BG.tbCadastroPedir({ pedido: { acao: 'salvar', produto: '8', dados: { v: 1, n } } }, troca), a = G(1), b = G(2); await vez(); emp = 'good'; const c = G(3); await vez(); sol.shift()(); await vez(); await vez(); await vez(); sol.shift()(); await vez(); await vez(); await vez(); sol.shift()(); await Promise.all([a, b, c]);
        assert.deepStrictEqual(urls, ['/amb-checkout-offline/ml-anuncio-cadastro CH-amb n1', '/amb-checkout-offline/ml-anuncio-cadastro CH-amb n2', '/good-checkout-offline/ml-anuncio-cadastro CH-good n3']); }
      /* o 1º quebrou antes de sair (a leitura da configuração falhou): o 2º, que esperava na fila, vai assim mesmo */
      { let n = 0; const torto = Object.assign({}, lento, { ler: async () => { if (++n === 1) throw new Error('storage'); return amb.ler(); } }), a = BG.tbCadastroPedir({ pedido: { acao: 'salvar', produto: '5', dados: { v: 1, n: 1 } } }, torto), b = BG.tbCadastroPedir({ pedido: { acao: 'salvar', produto: '5', dados: { v: 1, n: 2 } } }, torto);
        await assert.rejects(a, /storage/); await vez(); await vez(); assert.strictEqual(ev[ev.length - 1], 'foi salvar:5:2', 'o que quebrou não segura o seguinte'); solta['salvar:5:2'](); assert.strictEqual((await b).ok, true); }
      /* a fila não fica presa depois: o próximo salvar do produto sai na hora */
      const p4 = S('2', 9); await vez(); await vez(); assert.strictEqual(ev[ev.length - 1], 'foi salvar:2:9'); solta['salvar:2:9'](); assert.strictEqual((await p4).ok, true); } for (const acao of ['guardar', 'ler', '', undefined]) assert.strictEqual((await BG.tbCadastroPedir({ pedido: { acao, produto: '2' } }, amb)).ok, false); assert.strictEqual(f.length, 2, 'ação desconhecida não sai daqui'); }

  /* ═ 8. a tela ligada ao que foi testado acima (o resto é no navegador de verdade) ═ */
  { const src = fs.readFileSync(path.join(T, 'ct-esteira-ml-novo.js'), 'utf8');
    for (const [nome, re] of [['o botão de salvar no rodapé', /data-a="salvar"/], ['o lugar do estado do salvamento', /<span data-sv><\/span>/], ['depois de criar, publicar ou apagar, salva na hora', /finally \{ f\.andando = ''; avisaAGrade\(it\); o\.mudou\(id\); o\.tocou\(id, true\); ver\(id\); \}/], ['cada mudança de campo marca pra salvar', /situacao\(c\.dataset\.i\); tocou\(c\.dataset\.i\);/],
      ['fechar a tela manda já o que falta, como quem sai da página (não sobra relógio)', /a === 'fechar'\) \{ saindo\(\); naTela = null;/], ['sair da página salva o que falta de todo produto aberto, mesmo com um salvar no ar', /function saindo\(\) \{ S\.sair\(Object\.keys\(itens\)\); \}[\s\S]*aoSair = saindo;[\s\S]*addEventListener\('pagehide', function \(\) \{ if \(aoSair\) aoSair\(\); \}\)/], ['o ouvinte de saída não é desligado ao fechar a tela', /^(?![\s\S]*removeEventListener\('pagehide')/], ['o produto lido traz o que estava salvo', /esteiraVoltar\(it, g\.dados\); it\.voltou = g\.quando \|\| '\?'; S\.veio\(id, g\.quando\);/], ['sem categoria no cadastro, pede a sugestão', /if \(cat\) await porCat\(id, cat\); else await sugerir\(id\);/],
      ['a sugerida da casa só vem escolhida quando é forte', /l\[0\]\.origem === 'casa' && l\[0\]\.forte && l\[0\]\.de \? l\[0\] : null/], ['começar do zero mantém o rascunho e o anúncio que existem', /novo\.fez = it\.fez;/], ['a categoria escolhida fica por salvar na hora do clique, antes de ela chegar', /a === 'cat'\) \{ var pc = porCat\(id, b\.dataset\.v\); tocou\(id\); pc\.then\(function \(\) \{ tocou\(id\); \}\); \}/],
      ['o rascunho apagado deixa de ser lembrado antes de criar o novo', /it\.fez\[t\] = f = \{ andando: f\.andando, sabia: f\.sabia \}; o\.tocou\(id, true\); if \(acao === 'apagar'\) return;/], ['começar do zero suspende o salvar do item até o apagar voltar, e retoma se não apagou', /S\.suspende\(id\); var r = null; try \{ r = await amb\.cadastrar\(\{ acao: 'esquecer'[\s\S]{0,400}S\.retoma\(id\); mudou\(id\); return; \}/],
      ['o estado do salvar é mostrado pela janela que está na tela agora (a que pediu pode ter sido fechada e reaberta)', /mudou: function \(\) \{ if \(naTelaSalvo\) naTelaSalvo\(\); \}[\s\S]*naTela = null; naTelaSalvo = null; tela\.remove\(\);[\s\S]*naTela = redesenha; naTelaSalvo = estado;/]]) assert.ok(re.test(src), nome);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8')).version, '2.1.73'); }

  fs.rmSync(RAIZ, { recursive: true, force: true });
  console.log('✓ anunciar no ML: o que a pessoa preenche fica salvo e volta (sozinho e no botão), e a categoria vem sugerida pelo que a casa já usou em produto parecido'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
