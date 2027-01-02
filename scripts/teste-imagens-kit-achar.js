'use strict';
/* 01/01/2027 — "Trazer os que já existem" no Criar kits (lib/drive-imagens-kit-achar). O dono: "digito 60x115x22-FIBRA-PAI e ter um botão pra já trazer todas variações composições q
   tiver. ao invés de eu precisar ter q digitar lá 2, 3, 5 etc". As rotas de produção das três empresas e a tela de produção, com o Bling falso. Marcador estável [KIT-ACHAR]. */
const assert = require('assert'), { montar } = require('./_kit-bling-falso'), T = (t) => '[KIT-ACHAR] ' + t;
const calado = console.log; console.log = () => {};
const clona = (x) => JSON.parse(JSON.stringify(x));
/* a origem (5 discos) com 3 grãos; kits de 2, 12 e 4 (este com o SKU fora do padrão) */
function fibra() {
  const b = {}, dim = { altura: 1, largura: 11, profundidade: 11, unidadeMedida: 1 }, base = { situacao: 'A', preco: 20, unidade: 'UN', dimensoes: dim, pesoBruto: 0.1, pesoLiquido: 0.1, tributacao: {}, midia: { imagens: { externas: [{ link: 'x' }] } } }, g = ['16', '24', '40'];
  const familia = (id, sku, nome, item, vezes, graos) => { const vs = graos.map((x, i) => ({ id: id + 1 + i, codigo: item + '-G' + x, nome: nome + ' GRÃO:' + x, formato: vezes ? 'E' : 'S', variacao: { nome: 'GRÃO:' + x, produtoPai: { id } }, estrutura: { componentes: vezes ? [{ produto: { id: 1001 + g.indexOf(x) }, quantidade: vezes }] : [] } }));
    b[id] = Object.assign({}, clona(base), { id, codigo: sku, nome, formato: 'V', variacoes: vs.map((v) => ({ id: v.id, codigo: v.codigo, variacao: { nome: v.variacao.nome } })) }); for (const v of vs) b[v.id] = Object.assign({}, clona(base), v); };
  familia(1000, '5x115x22-FIBRA-PAI', '5 x Discos Lixa Fibra', '5x115x22-FIBRA', 0, g);
  familia(2000, '60x115x22-FIBRA-PAI', '60 x Discos Lixa Fibra', '60x115x22-FIBRA', 12, g); familia(3000, '10x115x22-FIBRA-PAI', '10 x Discos Lixa Fibra', '10x115x22-FIBRA', 2, ['24', '40']); familia(4000, 'DISCO-VINTE', '20 x Discos Lixa Fibra', 'DISCO-VINTE', 4, g);
  /* a extra do kit de 12, sem composição */
  b[2009] = Object.assign({}, clona(base), { id: 2009, codigo: '60x115x22-FIBRA-COMBINAR', nome: '60 x Discos Lixa Fibra GRÃO:A COMBINAR', formato: 'S', variacao: { nome: 'GRÃO:A COMBINAR', produtoPai: { id: 2000 } }, estrutura: { componentes: [] } }); b[2000].variacoes.unshift({ id: 2009, codigo: '60x115x22-FIBRA-COMBINAR', variacao: { nome: 'GRÃO:A COMBINAR' } });
  return b;
}
const pgDe = (u) => Number(u.searchParams.get('pagina'));
/* o filtro do Bling: as composições que usam o produto */
function ligar(pasta, banco, o = {}) {
  const buscas = [], m0 = { codigos: [] }, m = montar(pasta, { forn: [], banco, antes: (me, u) => { if (u.searchParams.has('codigos[]')) { const cs = u.searchParams.getAll('codigos[]'); m0.codigos.push(cs); assert.ok(cs.length <= 61 && u.searchParams.get('criterio') === '2' && u.searchParams.get('limite') === '100' && u.search.length < 6000); return o.codigos ? o.codigos(cs) : [200, { data: Object.values(banco).filter((p) => cs.includes(p.codigo) && (!p.situacao || p.situacao === 'A')).map((p) => ({ id: p.id, codigo: p.codigo })) }]; }
    if (!u.searchParams.has('idComponente')) return null; const id = u.searchParams.get('idComponente'); buscas.push(id);
    assert.deepStrictEqual([me, u.searchParams.get('tipo'), u.searchParams.get('criterio'), u.searchParams.get('limite')], ['GET', 'E', '2', '100']); if (o.resposta) return o.resposta;
    if (o.soO) return [200, { data: pgDe(u) === 1 && Number(id) === o.soO[0] ? [{ id: o.soO[1] }] : [] }];
    const pg = pgDe(u), tudo = Object.values(banco).filter((p) => o.ignora ? p.id !== 1000 : (p.estrutura && p.estrutura.componentes || []).some((c) => String(c.produto.id) === id)).map((p) => ({ id: p.id, codigo: p.codigo, idProdutoPai: p.variacao && p.variacao.produtoPai && !o.semPai ? p.variacao.produtoPai.id : undefined })); if (o.cheia) return [200, { data: pg > o.cheia ? tudo : Array.from({ length: 100 }, () => ({ id: 1001 + 0 * pg, idProdutoPai: 2000 })).map((x, i) => (i ? { id: 2001, idProdutoPai: 2000 } : x)) }];
    return [200, { data: pg === 1 ? tudo : [] }]; } });
  return Object.assign(m, { buscas, codigos: m0.codigos, achar: async (sku, tk) => { const r = await m.pedir('/api/kit-achar', { sku }, tk); return Object.assign({ st: r.st }, r.j); } });
}
const DOIS = [{ vezes: 2, sku: '10x115x22-FIBRA-PAI' }, { vezes: 4, sku: 'DISCO-VINTE' }, { vezes: 12, sku: '60x115x22-FIBRA-PAI' }];
(async () => {
  for (const pasta of ['girassol-drive-imagens', 'good-drive-imagens', 'amb-drive-imagens']) {
    let m = ligar(pasta, fibra());
    assert.deepStrictEqual(await m.achar(' 5x115x22-FIBRA-PAI '), { st: 200, base: '5x115x22-FIBRA-PAI', deKit: null, kits: DOIS, outros: [], faltou: 0, cortou: false }, T('pela origem; o kit de 2 não tem o grão 16 e veio pelo 24'));
    assert.deepStrictEqual(m.buscas, ['1001', '1002', '1003']);
    for (const sku of ['60x115x22-FIBRA-PAI', '60x115x22-FIBRA-G40', '60x115x22-FIBRA-COMBINAR']) assert.deepStrictEqual(await m.achar(sku), { st: 200, base: '5x115x22-FIBRA-PAI', deKit: sku, kits: DOIS, outros: [], faltou: 0, cortou: false }, T('por um kit: ' + sku));
    assert.deepStrictEqual([m.posts, m.gravou], [[], []], T('só leitura')); assert.strictEqual((await m.achar('5x115x22-FIBRA-PAI', '')).st, 401, T('sem login'));
  }
  const G = 'girassol-drive-imagens'; let b, r, m;
  /* a lista sem o pai: quem diz é o cadastro lido; não repete o kit */
  r = await ligar(G, fibra(), { semPai: true }).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual(r.kits, DOIS, T('sem idProdutoPai na lista ' + JSON.stringify(r)));
  /* a 1ª variação do kit sem composição (a A COMBINAR) */
  b = fibra(); b[2001].estrutura.componentes = []; b[2001].formato = 'S'; r = await ligar(G, b).achar('60x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.base, r.kits], ['5x115x22-FIBRA-PAI', DOIS]);
  /* a variação da própria origem também leva à família; o kit que só tem o ÚLTIMO grão aparece */
  assert.deepStrictEqual((await ligar(G, fibra()).achar('5x115x22-FIBRA-G24')).kits, DOIS);
  b = fibra(); for (const x of ['60', '80']) { const id = 1000 + Number(x); b[id] = Object.assign({}, clona(b[1003]), { id, codigo: '5x115x22-FIBRA-G' + x }); b[1000].variacoes.push({ id, codigo: b[id].codigo, variacao: { nome: 'GRÃO:' + x } }); } for (const id of [4001, 4002, 4003]) b[id].estrutura.componentes = [{ produto: { id: 1080 }, quantidade: 4 }];
  assert.deepStrictEqual((await ligar(G, b).achar('5x115x22-FIBRA-PAI')).kits, DOIS, T('só o último grão'));
  /* as primeiras variações do kit todas sem composição: olha até achar (pelo pai e por uma delas) */
  b = fibra(); for (const n of [1, 2, 3]) { b[2009 + n] = Object.assign({}, clona(b[2009]), { id: 2009 + n, codigo: '60x115x22-FIBRA-X' + n }); b[2000].variacoes.unshift({ id: 2009 + n, codigo: '60x115x22-FIBRA-X' + n, variacao: { nome: 'GRÃO:X' + n } }); }
  for (const sku of ['60x115x22-FIBRA-PAI', '60x115x22-FIBRA-X2']) { r = await ligar(G, b).achar(sku); assert.deepStrictEqual([r.base, r.kits], ['5x115x22-FIBRA-PAI', DOIS], T(sku + ' ' + JSON.stringify(r))); }
  /* a 1ª variação do kit leva outro produto junto, e a 2ª serve: o kit aparece, e não em `outros`, em qualquer ordem; nenhuma serve: uma vez só em `outros` */
  for (const errada of [2001, 2003]) { b = fibra(); b[errada].estrutura.componentes.push({ produto: { id: 77 }, quantidade: 1 }); r = await ligar(G, b).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.outros], [DOIS, []], T('mistura na ' + errada)); }
  b = fibra(); for (const id of [2001, 2002, 2003]) b[id].estrutura.componentes.push({ produto: { id: 77 }, quantidade: 1 }); r = await ligar(G, b).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.outros], [DOIS.slice(0, 2), ['60x115x22-FIBRA-PAI']]);
  /* a variação INATIVA com composição antiga não faz da origem um kit; tudo inativo: vale a composição que há */
  b = fibra(); b[999] = { id: 999, codigo: 'ANTIGO', nome: 'Antigo', formato: 'S', situacao: 'A', preco: 1, estrutura: { componentes: [] } }; b[1001].situacao = 'I'; b[1001].estrutura.componentes = [{ produto: { id: 999 }, quantidade: 5 }]; r = await ligar(G, b).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.base, r.kits], ['5x115x22-FIBRA-PAI', DOIS]);
  b = fibra(); for (const id of [2001, 2002, 2003, 2009]) b[id].situacao = 'I'; assert.strictEqual((await ligar(G, b).achar('60x115x22-FIBRA-PAI')).base, '5x115x22-FIBRA-PAI');
  /* o Bling não devolveu as variações do pai; o kit inativo com variação ainda ativa */
  for (const vs of [undefined, []]) { b = fibra(); b[1000].variacoes = vs; assert.match((await ligar(G, b).achar('5x115x22-FIBRA-PAI')).erro, /não devolveu nenhuma/); }
  b = fibra(); b[4000].situacao = 'I'; r = await ligar(G, b).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.outros, r.faltou], [[DOIS[0], DOIS[2]], [], 0]);
  /* o teto de leitura no meio de uma família que até ali não servia: pode faltar, e diz */
  b = { 50: { id: 50, codigo: 'K5G', nome: 'Kit 5 Ganchos', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] } }, 5000: { id: 5000, codigo: 'MUITAS', nome: 'x', formato: 'V', variacoes: [], estrutura: {} } }; for (let i = 1; i <= 61; i++) b[5000 + i] = { id: 5000 + i, codigo: 'M' + i, nome: 'x', formato: 'E', situacao: 'A', variacao: { produtoPai: { id: 5000 } }, estrutura: { componentes: [{ produto: { id: 50 }, quantidade: i === 61 ? 2 : 1 }] } };
  r = await ligar(G, b).achar('K5G'); assert.deepStrictEqual([r.kits, r.outros, r.cortou], [[], ['MUITAS'], true]);
  /* mais de uma página; e páginas demais: diz que pode faltar */
  r = await ligar(G, fibra(), { cheia: 2 }).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.cortou], [DOIS, false], T('a 3ª página')); r = await ligar(G, fibra(), { cheia: 9 }).achar('5x115x22-FIBRA-PAI'); assert.strictEqual(r.cortou, true);
  /* produto simples; 1 só e junto com outro não são kit; o que é feito de dois não tem origem */
  b = { 50: { id: 50, codigo: 'K5G', nome: 'Kit 5 Ganchos', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] } } }; const comp = (id, sku, cs) => { b[id] = { id, codigo: sku, nome: sku, formato: 'E', situacao: 'A', preco: 1, estrutura: { componentes: cs.map(([x, q]) => ({ produto: { id: x }, quantidade: q })) } }; };
  comp(60, 'K10G', [[50, 2]]); comp(61, 'K10G-B', [[50, 2]]); comp(62, 'UM', [[50, 1]]); comp(63, 'MISTO', [[50, 2], [99, 1]]);
  r = await ligar(G, b).achar('K5G'); assert.deepStrictEqual([r.kits, r.outros], [[{ vezes: 2, sku: 'K10G' }, { vezes: 2, sku: 'K10G-B' }], ['UM', 'MISTO']]);
  assert.strictEqual((await ligar(G, b).achar('K10G')).base, 'K5G'); assert.match((await ligar(G, b).achar('MISTO')).erro, /feito de 2 produtos diferentes/);
  /* mais do que a tela mostra */
  for (let i = 3; i <= 24; i++) comp(100 + i, 'K' + i * 5 + 'G', [[50, i]]); r = await ligar(G, b).achar('K5G'); assert.deepStrictEqual([new Set(r.kits.map((k) => k.vezes)).size, Math.max(...r.kits.map((k) => k.vezes)), r.faltou], [20, 21, 3]);
  for (let i = 25; i <= 90; i++) comp(100 + i, 'K' + i * 5 + 'G', [[50, i]]); r = await ligar(G, b).achar('K5G'); assert.strictEqual(r.kits.length + r.outros.length + r.faltou, 92, T('nenhum some calado'));
  { const c = { 50: b[50] }; for (let i = 2; i <= 71; i++) c[300 + i] = { id: 300 + i, codigo: 'ZZ' + i, nome: 'x', formato: 'E', situacao: 'A', estrutura: { componentes: [{ produto: { id: 50 }, quantidade: i }] } }; r = await ligar(G, c).achar('K5G'); assert.deepStrictEqual([r.kits.length, r.faltou], [20, 50], T('fora do padrão e além do teto de leitura: contados')); }
  /* o Bling ignorou o filtro, não devolveu a lista, ou caiu: diz, e não vira "nenhum" */
  b = fibra(); for (let i = 0; i < 9; i++) b[9000 + i] = { id: 9000 + i, codigo: 'ALHEIO' + i, nome: 'x', formato: 'E', situacao: 'A', estrutura: { componentes: [{ produto: { id: 77 }, quantidade: 2 }] } }; for (const id of Object.keys(b)) if (/^[234]00/.test(id)) delete b[id];
  assert.match((await ligar(G, b, { ignora: true }).achar('5x115x22-FIBRA-PAI')).erro, /não soube filtrar/);
  for (const n of [1, 4]) assert.match((await ligar(G, b, { resposta: [200, { data: Array.from({ length: n }, (_, i) => ({ id: 9000 + i })) }] }).achar('5x115x22-FIBRA-PAI')).erro, /não soube filtrar/, T('veio só ' + n));
  m = ligar(G, b, { ignora: true }); await m.achar('5x115x22-FIBRA-PAI'); assert.strictEqual(m.buscas.length, 1, T('ignorou o filtro: para logo, sem varrer as outras variações'));
  for (const [x, st] of [[[200, {}], 502], [[500, {}], 502]]) { r = await ligar(G, fibra(), { resposta: x }).achar('5x115x22-FIBRA-PAI'); assert.ok(r.st === st && /não respondeu direito/.test(r.erro), T(JSON.stringify(r))); }
  /* ═ o Bling de verdade (01/01/2027): pela composição só veio o de 10. Os do padrão vêm pelo SKU; o fora do padrão, não ═ */
  const PADRAO = [DOIS[0], DOIS[2]], SO10 = { soO: [1002, 3001] };
  m = ligar(G, fibra(), SO10); r = await m.achar('60x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.cortou, r.faltou], [PADRAO, false, 0], T('o de 60 não some ' + JSON.stringify(r)));
  assert.ok(m.codigos.every((c) => c[0] === '5x115x22-FIBRA-PAI') && ['10x115x22-FIBRA-PAI', '500x115x22-FIBRA-PAI', '2x5x115x22-FIBRA-PAI'].every((s) => m.codigos.flat().includes(s)), T('de 2 a 100 vezes, no padrão de hoje e nos de antes'));
  b = fibra(); b[2000].codigo = '60X115x22-fibra-pai'; r = await ligar(G, b, Object.assign({ codigos: () => [200, { data: [{ id: 1000, codigo: '5x115x22-FIBRA-PAI' }, { id: 2000, codigo: '60X115x22-fibra-pai' }, { id: 7, codigo: 'ALHEIO' }] }] }, SO10)).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual(r.kits.map((k) => k.vezes), [2, 12], T('a caixa não importa, e o alheio não entra'));
  /* o Bling não atendeu a lista de SKUs: um por um nas quantidades comuns, e diz que pode faltar */
  for (const x of [[200, { data: [] }], [200, {}], [200, { data: [{ id: 7, codigo: 'ALHEIO' }] }]]) { r = await ligar(G, fibra(), Object.assign({ codigos: () => x }, SO10)).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.cortou], [PADRAO, true], T(JSON.stringify([x, r]))); }
  r = await ligar(G, fibra(), Object.assign({ codigos: () => [500, {}] }, SO10)).achar('5x115x22-FIBRA-PAI'); assert.strictEqual(r.st, 502);
  /* a composição não filtrou, mas pelo SKU achou: mostra, dizendo que pode faltar */
  r = await ligar(G, fibra(), { resposta: [200, { data: [{ id: 1002 }] }] }).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.cortou], [PADRAO, true]);
  /* o SKU só diz onde olhar: quem diz se é kit dele, e de quantos, é a composição */
  const pelaComp = async (mexe) => { b = fibra(); mexe(b); r = await ligar(G, b, SO10).achar('5x115x22-FIBRA-PAI'); return [r.kits.map((k) => k.vezes), r.outros]; }, seis = (x, cs) => { for (const id of [2001, 2002, 2003]) x[id].estrutura.componentes = clona(cs); };
  assert.deepStrictEqual(await pelaComp((x) => seis(x, [{ produto: { id: 77 }, quantidade: 12 }])), [[2], []], T('o mesmo SKU, de outro produto')); assert.deepStrictEqual(await pelaComp((x) => seis(x, [{ produto: { id: 1001 }, quantidade: 6 }])), [[2, 6], []], T('a quantidade é a da composição'));
  assert.deepStrictEqual(await pelaComp((x) => seis(x, [{ produto: { id: 1001 }, quantidade: 12 }, { produto: { id: 77 }, quantidade: 1 }])), [[2], ['60x115x22-FIBRA-PAI']]); assert.deepStrictEqual(await pelaComp((x) => { x[2001].estrutura.componentes.push({ produto: { id: 77 }, quantidade: 1 }); }), [[2, 12], []], T('a 2ª variação serve'));
  assert.deepStrictEqual(await pelaComp((x) => { x[2001].situacao = 'I'; x[2001].estrutura.componentes = [{ produto: { id: 77 }, quantidade: 1 }]; }), [[2, 12], []], T('a inativa não decide'));
  assert.deepStrictEqual(await pelaComp((x) => { x[2001].situacao = 'I'; x[2001].estrutura.componentes = [{ produto: { id: 1001 }, quantidade: 7 }]; }), [[2, 12], []], T('a inativa com outra quantidade do mesmo produto não decide'));
  assert.deepStrictEqual(await pelaComp((x) => { x[2000].formato = 'S'; x[2000].variacoes = []; }), [[2], []], T('sem composição nenhuma'));
  /* a 1ª variação é de outro produto e a última serve; e a composição só trouxe a que não serve */
  assert.deepStrictEqual(await pelaComp((x) => { x[2001].estrutura.componentes = [{ produto: { id: 77 }, quantidade: 3 }]; x[2002].estrutura.componentes = [{ produto: { id: 77 }, quantidade: 3 }]; }), [[2, 12], []]);
  for (const [vs, quer] of [[[2001], [[12], []]], [[2001, 2002, 2003], [[], ['60x115x22-FIBRA-PAI']]]]) { b = fibra(); for (const id of Object.keys(b)) if (/^3/.test(id)) delete b[id]; for (const id of vs) b[id].estrutura.componentes[0].quantidade = 1; r = await ligar(G, b, { soO: [1001, 2001] }).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits.map((k) => k.vezes), r.outros], quer, T('provisório em outros ' + JSON.stringify(r))); }
  /* o 2º lote não foi atendido: o que o 1º achou fica (60 não está nas quantidades comuns) */
  b = { 50: { id: 50, codigo: 'K5G', nome: 'Ganchos', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] } } }; comp(60, '60xK5G', [[50, 60]]); comp(61, '2xK5G', [[50, 2]]); let vez = 0;
  r = await ligar(G, b, { resposta: [200, { data: [] }], codigos: (cs) => [200, { data: ++vez === 1 ? [b[50], b[60]].filter((p) => cs.includes(p.codigo)) : [] }] }).achar('K5G'); assert.deepStrictEqual([vez, r.kits.map((k) => k.vezes), r.cortou], [2, [2, 60], true], T(JSON.stringify(r)));
  /* mais do que dá pra abrir: contado */
  b = { 50: b[50] }; for (let i = 2; i <= 41; i++) comp(200 + i, i + 'xK5G', [[50, i]]); r = await ligar(G, b, { resposta: [200, { data: [] }] }).achar('K5G'); assert.deepStrictEqual([r.kits.length, r.faltou], [20, 20], T(JSON.stringify(r)));
  const SEM = () => { const x = fibra(); for (const id of Object.keys(x)) if (/^[234]0/.test(id)) delete x[id]; return x; }; r = await ligar(G, SEM()).achar('5x115x22-FIBRA-PAI'); assert.deepStrictEqual([r.kits, r.cortou], [[], false]);
  assert.match((await ligar(G, fibra()).achar('NADA')).erro, /não existe no Bling/); assert.match((await ligar(G, fibra()).achar(' ')).erro, /digite o SKU/);
  b = fibra(); b[1000].formato = 'X'; b[1000].preco = 0; m = ligar(G, b); r = await m.achar('60x115x22-FIBRA-PAI'); const p = await m.pedir('/api/kit-previa', { skuBase: '5x115x22-FIBRA-PAI', vezes: [2] }); assert.strictEqual(r.erro, p.j.erro, T('a origem que não serve: o mesmo motivo do "Ver os kits"'));

  /* ═ a tela ═ */
  const no = (id) => { let txt = ''; const e = { id, filhos: [], className: '', hidden: false, disabled: false, value: '', dataset: {}, style: {}, append(...x) { e.filhos.push(...x); }, insertBefore(x) { e.filhos.push(x); }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} }; Object.defineProperty(e, 'textContent', { get: () => txt + e.filhos.map((f) => f.textContent).join(' '), set: (v) => { txt = String(v); e.filhos = []; } }); return e; };
  const abrir = async (mm) => { const tela = (await mm.pedir('/kits', null, '', 'GET')).txt, ids = {}; for (const x of tela.matchAll(/ id="(\w+)"/g)) ids[x[1]] = no(x[1]); const js = tela.slice(tela.indexOf('<script>') + 8, tela.indexOf('</script>')), pedidos = [], est = { fora: false };
    new Function('document', 'localStorage', 'location', 'fetch', 'innerWidth', 'confirm', js)({ getElementById: (i) => ids[i], createElement: () => no(), querySelectorAll: () => [], body: no('body') }, { getItem: () => 't' }, {}, async (u, o) => { if (est.fora) throw new Error('sem rede'); const rota = u.replace(/^\/[^/]+/, ''); pedidos.push(rota); assert.strictEqual(ids.achar.disabled, true, T('o botão trava enquanto lê')); const x = await mm.pedir(rota, JSON.parse(o.body)); return { status: x.st, json: async () => x.j }; }, 1000, () => true);
    return { tela, ids, pedidos, est }; };
  m = ligar(G, fibra()); let t = await abrir(m); assert.ok(!/placeholder="K5G"/.test(t.tela) && /<input id="base" autocapitalize/.test(t.tela), T('o campo do SKU vazio'));
  t.ids.base.value = '60x115x22-FIBRA-PAI'; await t.ids.achar.onclick(); assert.deepStrictEqual([t.ids.base.value, t.ids.qtds.value, t.pedidos], ['5x115x22-FIBRA-PAI', '2, 4, 12', ['/api/kit-achar', '/api/kit-previa']]);
  assert.match(t.ids.msg.textContent, /^3 kits no Bling, feitos do 5x115x22-FIBRA-PAI\. 5 x Discos/); const cartoes = t.ids.lista.filhos.map((c) => c.textContent);
  assert.ok(/já existe no Bling/.test(cartoes[0]) && /o kit de 4 já existe no Bling com outro SKU \(DISCO-VINTE\): não crio outro igual/.test(cartoes[1]) && /60x115x22-FIBRA-PAI = 12 x[\s\S]*Variações com composição \(3\): GRÃO:16, GRÃO:24, GRÃO:40\.[\s\S]*Variação extra, sem composição: GRÃO:A COMBINAR/.test(cartoes[2]), T(JSON.stringify(cartoes))); assert.deepStrictEqual([t.ids.fim.hidden, t.ids.achar.disabled, t.ids.ver.disabled], [true, false, false], T('nada pra criar'));
  /* digitando a quantidade continua igual: o de 4 com outro SKU não é conhecido por ali */
  b = { 50: { id: 50, codigo: 'K5G', nome: 'Kit 5 Ganchos', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] } } }; comp(60, 'TRES', [[50, 3]]); const S = await abrir(ligar(G, b)); S.ids.base.value = 'K5G'; S.ids.qtds.value = '3'; await S.ids.ver.onclick(); assert.ok(S.ids.lista.filhos.length === 1 && !/outro SKU/.test(S.ids.lista.filhos[0].textContent) && !/no Bling, feito/.test(S.ids.msg.textContent), T(S.ids.msg.textContent));
  await S.ids.achar.onclick(); assert.ok(/outro SKU \(TRES\)/.test(S.ids.lista.filhos[0].textContent) && /^1 kit no Bling, feito do K5G\. /.test(S.ids.msg.textContent) && S.ids.fim.hidden, T(S.ids.msg.textContent));
  /* dois kits da mesma quantidade: o do padrão abre, e o outro também aparece */
  b = { 50: b[50], }; comp(70, 'K10G', [[50, 2]]); comp(71, 'K10G-B', [[50, 2]]); const Q = await abrir(ligar(G, b)); Q.ids.base.value = 'K5G'; await Q.ids.achar.onclick(); assert.ok(Q.ids.lista.filhos.length === 2 && /K10G = 2 x K5G/.test(Q.ids.lista.filhos[0].textContent) && /tem outro kit de 2 no Bling: K10G-B\./.test(Q.ids.lista.filhos[1].textContent), T(Q.ids.lista.textContent + Q.ids.msg.textContent));
  /* sem SKU, sem kit, com erro e sem rede: diz, limpa a lista e não lê os kits */
  for (const [sku, frase, antes] of [['', /^Digite o SKU/], ['NADA', /não existe no Bling/], ['1001', /não existe/], ['60x115x22-FIBRA-PAI', /^Não deu: sem rede/, () => { t.est.fora = true; }]]) { t.pedidos.length = 0; if (antes) antes(); t.ids.base.value = sku; await t.ids.achar.onclick(); assert.ok(frase.test(t.ids.msg.textContent) && !t.pedidos.includes('/api/kit-previa') && !t.ids.achar.disabled, T(sku + ': ' + t.ids.msg.textContent)); }
  m = ligar(G, SEM()); t = await abrir(m); t.ids.base.value = '5x115x22-FIBRA-PAI'; await t.ids.achar.onclick(); assert.strictEqual(t.ids.msg.textContent, 'Nenhum kit ativo feito do 5x115x22-FIBRA-PAI no Bling.'); assert.ok(!t.pedidos.includes('/api/kit-previa'));
  console.log = calado; console.log('[KIT-ACHAR] ok — do produto pai ou de um kit dele, todos os que existem no Bling, sem digitar a quantidade e sem oferecer criar repetido'); process.exit(0);
})().catch((e) => { console.log = calado; console.error('FALHOU', e.stack); process.exit(1); });
