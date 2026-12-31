'use strict';
/* 29/12/2026 — copiar as fotos do produto de origem pro kit (lib/drive-imagens-kit-fotos). O dono: "acho legal adicionar aqui, também por cada kit no topo quando cria, se
   deseja copiar a foto do produto original". As rotas de produção das três empresas e o trecho da tela que pede as fotos; só a rede do Bling é falsa.
   Marcador estável [KIT-FOTOS]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { montar, K5G } = require('./_kit-bling-falso'), F = require('../lib/drive-imagens-kit-fotos');
const calado = console.log; console.log = () => {};
const url = (n) => 'https://lh3.googleusercontent.com/d/' + n, fora = (...n) => ({ imagens: { externas: n.map((x) => ({ link: url(x) })), internas: [] } }), dentro = (n) => ({ imagens: { externas: [], internas: Array.from({ length: n }, () => ({ link: 'https://orgbling.s3.amazonaws.com/x?Expires=1', validade: '2026-12-30' })) } });
/* como o Bling de verdade: manda-se `externa`, lê-se `externas`; o link vazio tira a foto daquela posição */
const grava = (c) => (c.midia ? { midia: { imagens: { externas: c.midia.imagens.externa.filter((x) => x.link), internas: [] } } } : {});
/* (31/12) o kit de variações do dono: o Bling aceita o "externa" e NÃO grava; pelo campo oficial da API ("imagensURL"), grava */
const soOficial = (c) => (c.midia ? { midia: { imagens: { externas: (c.midia.imagens.imagensURL || []).filter((x) => x.link), internas: [] } } } : {});
const comp = (id, q) => ({ tipoEstoque: 'V', lancamentoEstoque: 'P', componentes: [{ produto: { id }, quantidade: q }] });
const fotosDe = (p) => (((p.midia || {}).imagens || {}).externas || []).map((x) => x.link.split('/').pop());
const grao = (id, g, midia) => ({ id, codigo: '10-G' + g, nome: 'Lixa', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] }, variacao: { nome: 'GRÃO:' + g }, midia });
/* o pai 300 com os grãos, e o kit 3x que já existe no Bling, sem foto */
function lixas(o = {}) {
  const gs = o.graos || [40, 60, 80], b = {}; const ref = (p) => ({ id: p.id, codigo: p.codigo, variacao: p.variacao });
  gs.forEach((g, i) => { b[301 + i] = grao(301 + i, g, g === 80 ? undefined : fora('v' + g, 'medida')); b[401 + i] = { id: 401 + i, codigo: '3x10-G' + g, nome: 'Kit', formato: 'E', situacao: 'A', estrutura: comp(301 + i, 3), variacao: { nome: 'GRÃO:' + g } }; });
  b[300] = { id: 300, codigo: '10-PAI', nome: 'Lixa', formato: 'V', situacao: 'A', preco: 10, midia: fora('capa', 'medida'), variacoes: gs.map((g, i) => ref(b[301 + i])) };
  b[400] = { id: 400, codigo: '3x10-PAI', nome: 'Kit', formato: 'V', situacao: 'A', variacoes: gs.map((g, i) => ref(b[401 + i])) }; return b;
}
(async () => {
  for (const pasta of ['girassol-drive-imagens', 'good-drive-imagens', 'amb-drive-imagens']) {
    const T = '[KIT-FOTOS] ' + pasta + ': ', copia = async (m, o) => (await m.pedir('/api/kit-fotos', Object.assign({ skuBase: '10-PAI', sku: '3x10-PAI', vezes: 3 }, o))).j;
    let m = montar(pasta, { banco: lixas(), torto: grava }); assert.strictEqual((await m.pedir('/api/kit-fotos', {}, 'outro')).st, 401, T + 'sem login não copia');
    /* a prévia diz o que tem pra copiar e quantos estão sem foto; olhar não grava */
    let p = (await m.pedir('/api/kit-previa', { skuBase: '10-PAI', vezes: [3, 4] })).j; assert.deepStrictEqual([p.base.fotos, p.kits[0].produtos, p.kits[0].semFotos, 'semFotos' in p.kits[1], m.posts.length], [{ n: 2, capa: url('capa') }, 4, 4, false, 0], T + JSON.stringify(p));
    /* cada variação leva as da variação igual; a que não tem foto própria, as do pai; na mesma ordem */
    let r = await copia(m); assert.deepStrictEqual([r.total, r.proximo, r.itens], [4, null, [{ qual: '3x10-PAI', copiadas: 2 }, { qual: 'GRÃO:40', copiadas: 2 }, { qual: 'GRÃO:60', copiadas: 2 }, { qual: 'GRÃO:80', copiadas: 2 }]], T + JSON.stringify(r));
    assert.deepStrictEqual([400, 401, 402, 403].map((id) => fotosDe(m.banco[id])), [['capa', 'medida'], ['v40', 'medida'], ['v60', 'medida'], ['capa', 'medida']], T + 'a foto de um grão foi pro outro');
    assert.deepStrictEqual([m.posts[0].estrutura, m.posts[1].estrutura.componentes, Object.keys(m.posts[1]).sort()], [undefined, [{ componente: { id: 301 }, quantidade: 3 }], ['estrutura', 'midia']], T + 'a composição vai junto, e mais nada muda');
    /* de novo: já tem foto, nada é mexido */
    r = await copia(m); assert.deepStrictEqual([r.itens.map((x) => x.jaTinha), m.posts.length], [[2, 2, 2, 2], 4], T + 'mexeu em quem já tinha foto');
    p = (await m.pedir('/api/kit-previa', { skuBase: '10-PAI', vezes: [3] })).j; assert.strictEqual(p.kits[0].semFotos, 0);
    /* (31/12) e no Bling que só grava pelo campo oficial (o kit de variações do dono), nas três empresas */
    { const mo = montar(pasta, { banco: lixas(), torto: soOficial }), ro = await copia(mo); assert.deepStrictEqual([ro.itens.map((x) => x.copiadas), fotosDe(mo.banco[401]), mo.posts.length], [[2, 2, 2, 2], ['v40', 'medida'], 8], T + JSON.stringify(ro)); }
    /* o produto simples */
    m = montar(pasta, { banco: { 50: Object.assign({}, K5G, { midia: fora('a', 'b', 'c') }), 70: { id: 70, codigo: 'K10G', formato: 'E', situacao: 'A', estrutura: comp(50, 2) }, 71: { id: 71, codigo: 'K15G', formato: 'E', situacao: 'A', estrutura: comp(50, 3), midia: fora('minha') }, 72: { id: 72, codigo: 'OUTRO2', formato: 'E', situacao: 'A', estrutura: comp(99, 2) } }, torto: grava });
    p = (await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: [2, 3] })).j; assert.deepStrictEqual([p.base.fotos.n, p.kits.map((k) => [k.produtos, k.semFotos])], [3, [[1, 1], [1, 0]]]);
    r = await copia(m, { skuBase: 'K5G', sku: 'k10g', vezes: 2 }); assert.deepStrictEqual([r, fotosDe(m.banco[70])], [{ total: 1, proximo: null, itens: [{ qual: 'K10G', copiadas: 3 }] }, ['a', 'b', 'c']]);
    r = await copia(m, { skuBase: 'K5G', sku: 'K15G', vezes: 3 }); assert.deepStrictEqual([r.itens, fotosDe(m.banco[71])], [[{ qual: 'K15G', jaTinha: 1 }], ['minha']], T + 'as fotos que ele fez foram trocadas');
    /* o que não é aquele kit não é mexido */
    const antes = m.posts.length; for (const [o, diz] of [[{ sku: 'K10G', vezes: 3 }, /não é 3 x K5G/], [{ sku: 'K5G', vezes: 2 }, /não é 2 x K5G/], [{ sku: 'OUTRO2', vezes: 2 }, /não é 2 x K5G/], [{ sku: 'NADA', vezes: 2 }, /não existe no Bling/], [{ sku: '', vezes: 2 }, /SKU do kit/], [{ sku: 'K10G', vezes: 1 }, /quantos do produto pai/], [{ skuBase: 'K10G', sku: 'K10G', vezes: 2 }, /já é um kit/]]) { r = await copia(m, Object.assign({ skuBase: 'K5G' }, o)); assert.match(r.erro, diz, T + JSON.stringify(o)); }
    assert.strictEqual(m.posts.length, antes);
  }
  const G = 'girassol-drive-imagens', copia = async (m, o) => (await m.pedir('/api/kit-fotos', Object.assign({ skuBase: '10-PAI', sku: '3x10-PAI', vezes: 3 }, o))).j;
  /* muitas variações: de pedaço em pedaço, sem pular nem repetir */
  { const graos = Array.from({ length: 13 }, (_, i) => 100 + i), m = montar(G, { banco: lixas({ graos }), torto: grava }); let desde = 0; const quem = [], voltas = [];
    while (desde != null) { const r = await copia(m, { desde }); voltas.push(r.itens.length); quem.push(...r.itens.map((x) => x.qual)); assert.strictEqual(r.total, 14); desde = r.proximo; }
    assert.deepStrictEqual([F.LOTE, voltas, new Set(quem).size, graos.every((g, i) => fotosDe(m.banco[401 + i])[0] === 'v' + g)], [6, [6, 6, 2], 14, true]);
    for (const d of [-1, 1.5, 'x', null]) assert.strictEqual((await copia(m, { desde: d })).itens[0].qual, '3x10-PAI', 'pedaço torto começa do começo'); }
  /* a foto subida direto no Bling tem link que vence: não vai, e fica dito. A variação que só tem dessas não leva as do pai no lugar */
  { const b = lixas(); b[301].midia = dentro(2); b[302].midia = { imagens: { externas: [{ link: url('x') }], internas: [{ link: 'https://s3/y' }] } }; const m = montar(G, { banco: b, torto: grava }), r = await copia(m);
    assert.deepStrictEqual(r.itens.slice(1, 3), [{ qual: 'GRÃO:40', semFoto: 'as fotos do 10-G40 foram subidas direto no Bling, e essas não dá pra copiar' }, { qual: 'GRÃO:60', copiadas: 1, faltou: 1 }]); assert.ok(!JSON.stringify(m.posts).includes('s3'), 'mandou link que vence'); assert.deepStrictEqual(fotosDe(m.banco[401]), []); }
  { const b = lixas(); b[300].midia = undefined; b[401].midia = dentro(1); const m = montar(G, { banco: b, torto: grava }), r = await copia(m); assert.deepStrictEqual(r.itens.map((x) => x.copiadas || x.jaTinha || x.semFoto), ['o 10-PAI está sem foto no Bling', 1, 2, 'o 10-G80 está sem foto no Bling']); assert.strictEqual(m.posts.length, 1, 'quem tem foto de dentro do Bling também não é mexido'); }
  /* a variação que não é 3 x a do pai fica; as outras seguem */
  { const b = lixas(); b[402].estrutura = comp(302, 4); b[403].estrutura = comp(999, 3); const m = montar(G, { banco: b, torto: grava }), p = (await m.pedir('/api/kit-previa', { skuBase: '10-PAI', vezes: [3] })).j.kits[0], r = await copia(m); assert.deepStrictEqual([p.produtos, p.semFotos], [1, 1]);
    assert.deepStrictEqual(r.itens.map((x) => !!x.copiadas), [false, true, false, false]); assert.match(r.itens[2].semFoto, /^não é 3 x uma variação do 10-PAI/); assert.deepStrictEqual([400, 402, 403].map((id) => fotosDe(m.banco[id])), [[], [], []]);
    assert.strictEqual(r.itens[0].semFoto, 'tem variação que não é 3 x uma do 10-PAI (GRÃO:60, GRÃO:80): confira o kit no Bling'); }
  /* (Codex, #2510) o SKU do kit é de outro produto com variações: nem o pai dele é mexido, nem o botão aparece */
  { const b = lixas(); [401, 402, 403].forEach((id) => { b[id].estrutura = comp(999, 3); }); const m = montar(G, { banco: b, torto: grava }), p = (await m.pedir('/api/kit-previa', { skuBase: '10-PAI', vezes: [3] })).j.kits[0]; assert.deepStrictEqual([p.produtos, p.semFotos], [0, 0]);
    assert.strictEqual((await copia(m)).erro, 'o 3x10-PAI do Bling não é 3 x 10-PAI: não mexo nele'); assert.strictEqual(m.posts.length, 0, 'a foto entrou no produto de outro'); }
  /* a variação torta lá no fim também segura o pai do kit: todas são conferidas antes, uma leitura de cada */
  { const graos = Array.from({ length: 9 }, (_, i) => 100 + i), b = lixas({ graos }); b[409].estrutura = comp(309, 5); const lidas = {}, m = montar(G, { banco: b, torto: grava, antes: (me, u) => { const id = u.pathname.split('/').pop(); if (me === 'GET' && !m2) lidas[id] = (lidas[id] || 0) + 1; return null; } }); let m2 = false;
    const r = await copia(m); m2 = true; assert.match(r.itens[0].semFoto, /\(GRÃO:108\)/); assert.deepStrictEqual([fotosDe(m.banco[400]), fotosDe(m.banco[401])], [[], ['v100', 'medida']]); assert.deepStrictEqual([lidas[409], lidas[401]], [1, 3], 'a conferida não é lida de novo (as outras 2 são de quem grava: antes e depois)');
    m.banco[400].midia = fora('dele'); assert.strictEqual((await copia(m)).itens[0].jaTinha, 1, 'o pai do kit que já tem foto não é falta');
    const s = await copia(m, { desde: 6 }); assert.deepStrictEqual(s.itens.map((x) => !!x.copiadas), [true, true, true, false]); }
  /* o Bling cai em uma: fica dita, e as outras vão; aceitou e não gravou: não é "copiada" */
  { let cai = ['402']; const m = montar(G, { banco: lixas(), torto: grava, antes: (me, u) => (me === 'GET' && cai.includes(u.pathname.split('/').pop()) ? [500, {}] : null) }), r = await copia(m); assert.deepStrictEqual(r.itens.map((x) => !!x.copiadas), [false, true, false, true]); assert.strictEqual(r.itens[0].erro, 'não consegui ler no Bling: GRÃO:60', 'sem ler todas, o pai do kit espera'); assert.match(r.itens[2].erro, /não consegui conferir se a foto entrou/);
    cai = []; assert.deepStrictEqual((await copia(m)).itens.map((x) => x.copiadas || x.jaTinha), [2, 2, 2, 2], 'tentar de novo completa'); cai = ['401', '402', '403']; assert.match((await copia(m)).erro, /não consegui ler as variações do 3x10-PAI/); }
  { const m = montar(G, { banco: lixas(), naoGrava: true }), r = await copia(m); assert.ok(r.itens.every((x) => x.erro && !x.copiadas), JSON.stringify(r));
    /* (31/12) conferido e a foto não está lá: a tela diz que NÃO entrou (não "não consegui conferir") e o que o Bling respondeu junto do 200 — o dono, com 7 de 7 que não copiavam:
       "não tá conseguindo copiar as imagens, pq será?" */
    assert.deepStrictEqual([...new Set(r.itens.map((x) => x.erro))], ['a foto não entrou: o Bling aceitou, mas ficou com 0 foto(s) em vez de 2, pelos dois campos de foto da API dele (e não disse por quê)'], 'sem aviso do Bling, diz que ele não disse por quê');
    assert.deepStrictEqual(m.posts.map((c) => Object.keys(c.midia.imagens)[0]), ['externa', 'imagensURL', 'externa', 'imagensURL', 'externa', 'imagensURL', 'externa', 'imagensURL'], 'antes de dizer que não entrou, tentou pelo campo oficial também');
    const r2 = await copia(montar(G, { banco: lixas(), naoGrava: true, avisa: { warnings: [{ message: 'A imagem não pôde ser salva: dimensões abaixo do mínimo' }, 'e mais esta'] } }));
    assert.strictEqual(r2.itens[1].erro, 'a foto não entrou: o Bling aceitou, mas ficou com 0 foto(s) em vez de 2, pelos dois campos de foto da API dele — o Bling respondeu: A imagem não pôde ser salva: dimensões abaixo do mínimo; e mais esta', 'com aviso, o aviso do Bling vai inteiro pra tela');
    /* o aviso comprido cabe (até 400 letras dele); e o Bling que caiu na leitura de volta continua "não consegui conferir", sem dizer que não entrou */
    const longo = 'x'.repeat(390), r3 = await copia(montar(G, { banco: lixas(), naoGrava: true, avisa: { warnings: [longo] } })); assert.ok(r3.itens[1].erro.endsWith('o Bling respondeu: ' + longo), r3.itens[1].erro); }
  /* (31/12) O CASO DO DONO ("não tá conseguindo copiar as imagens, pq será?"): no kit de variações o Bling aceitava o campo de sempre e os 7 produtos seguiam sem foto — o pai do
     kit, as variações com composição e a extra. Pelo campo oficial da API (imagensURL) a 2ª tentativa vai na hora, com a composição junto, e a foto é conferida de novo */
  { const m = montar(G, { banco: lixas(), torto: soOficial }); let r = await copia(m);
    assert.deepStrictEqual([r.itens, [400, 401, 402, 403].map((id) => fotosDe(m.banco[id]))], [[{ qual: '3x10-PAI', copiadas: 2 }, { qual: 'GRÃO:40', copiadas: 2 }, { qual: 'GRÃO:60', copiadas: 2 }, { qual: 'GRÃO:80', copiadas: 2 }], [['capa', 'medida'], ['v40', 'medida'], ['v60', 'medida'], ['capa', 'medida']]], JSON.stringify(r));
    assert.deepStrictEqual(m.posts.map((c) => Object.keys(c.midia.imagens)[0]), ['externa', 'imagensURL', 'externa', 'imagensURL', 'externa', 'imagensURL', 'externa', 'imagensURL'], 'o de sempre primeiro; o oficial só depois de conferir que não ficou');
    assert.deepStrictEqual([m.posts[1], m.posts[3].estrutura.componentes, m.posts[3].midia], [{ midia: { imagens: { imagensURL: [{ link: url('capa') }, { link: url('medida') }] } } }, [{ componente: { id: 301 }, quantidade: 3 }], { imagens: { imagensURL: [{ link: url('v40') }, { link: url('medida') }] } }], 'os mesmos links, na ordem, e a composição junto');
    r = await copia(m); assert.deepStrictEqual([r.itens.map((x) => x.jaTinha), m.posts.length], [[2, 2, 2, 2], 8], 'de novo: já tem foto, nada é mexido');
    /* o Bling RECUSA o oficial: a foto não entrou, com o que ele disse; o Bling CAI no oficial, ou segura a cota (429) até a última tentativa: não se sabe ("não consegui conferir") */
    const no2o = (st, c) => { const n = {}; return (me, u) => { if (me !== 'PATCH') return null; const id = u.pathname.split('/').pop(); n[id] = (n[id] || 0) + 1; return n[id] >= 2 ? [st, c] : null; }; };
    r = await copia(montar(G, { banco: lixas(), torto: soOficial, antes: no2o(400, { error: { type: 'VALIDATION_ERROR', description: 'a URL da imagem é inválida' } }) }));
    assert.ok(r.itens.every((x) => !x.copiadas && x.erro.startsWith('a foto não entrou: o Bling aceitou pelo campo de sempre e não gravou; pelo campo oficial (imagensURL) ele recusou: Bling PATCH /produtos/40') && x.erro.includes('a URL da imagem é inválida')), JSON.stringify(r));
    for (const st of [500, 429]) { r = await copia(montar(G, { banco: lixas(), torto: soOficial, antes: no2o(st, {}) })); assert.ok(r.itens.every((x) => !x.copiadas && new RegExp('^não consegui conferir se a foto entrou \\(Bling PATCH /produtos/40\\d ' + st).test(x.erro)), st + ': ' + JSON.stringify(r)); } }
  /* o pai com variações e um "kit" simples com aquele SKU: não mexe. Dois cliques juntos: um só copia */
  { const b = lixas(); b[400] = { id: 400, codigo: '3x10-PAI', formato: 'E', estrutura: comp(300, 3) }; assert.match((await copia(montar(G, { banco: b, torto: grava }))).erro, /não é 3 x 10-PAI/); }
  { const m = montar(G, { banco: lixas(), torto: grava }), dois = await Promise.all([copia(m), copia(m)]); assert.deepStrictEqual([dois.filter((x) => x.erro === 'este SKU já está sendo gravado agora').length, m.posts.length], [1, 4]); assert.ok((await copia(m)).itens, 'a trava solta no fim'); }
  /* o que a tela mostra da origem */
  assert.deepStrictEqual([F.origem([{ codigo: 'A' }]), F.origem([{ codigo: 'A', midia: dentro(1) }]), F.origem([{ codigo: 'A' }, { codigo: 'B', midia: fora('b') }]), F.origem([{ codigo: 'A', midia: { imagens: { externas: [{ link: 'javascript:1' }, null, {}] } } }]).n],
    [{ n: 0, motivo: 'o A está sem foto no Bling' }, { n: 0, motivo: 'as fotos do A foram subidas direto no Bling, e essas não dá pra copiar' }, { n: 1, capa: url('b') }, 0]);

  /* a tela: pede todos os pedaços e diz o que aconteceu */
  { const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), fonte = /const juntaFaltas=[\s\S]*?\n(?=\/\* o kit que já está)/.exec(html)[0];
    const roda = async (respostas, antes) => { const pedidos = [], textos = [], s = { set textContent(t) { textos.push(t); }, get textContent() { return textos[textos.length - 1]; } }, api = async (rota, c) => { pedidos.push([rota, c]); const r = respostas.shift(); if (r instanceof Error) throw r; return r; };
      const ok = await new Function('api', 'atual', fonte + ';return copiarFotos')(api, { base: { sku: '10-PAI' } })({ sku: '3x10-PAI', vezes: 3 }, s, antes); return { ok, pedidos, textos, fim: s.textContent, cor: s.className }; };
    const c = (n, o) => Array.from({ length: n }, (_, i) => Object.assign({ qual: 'G' + i, copiadas: 2 }, o));
    let x = await roda([{ total: 8, proximo: 6, itens: c(6) }, { total: 8, proximo: null, itens: c(2) }], '✔ criado e conferido');
    assert.deepStrictEqual([x.ok, x.cor, x.fim, x.pedidos.map((q) => q[1].desde), x.pedidos[0]], ['ok', 'estado ok', '✔ criado e conferido · ✔ fotos copiadas em 8 de 8 produtos (o kit e as variações)', [0, 6], ['kit-fotos', { skuBase: '10-PAI', sku: '3x10-PAI', vezes: 3, desde: 0 }]]); assert.ok(x.textos.includes('✔ criado e conferido · copiando as fotos, 6 de 8…'));
    x = await roda([{ total: 1, proximo: null, itens: c(1) }]); assert.deepStrictEqual([x.ok, x.fim], ['ok', '✔ fotos copiadas']);
    x = await roda([{ total: 1, proximo: null, itens: [{ qual: 'K', jaTinha: 3 }] }]); assert.deepStrictEqual([x.ok, x.fim], ['ok', '✔ já tinha foto, não mexi']);
    x = await roda([{ total: 3, proximo: null, itens: [...c(1), { qual: 'G40', semFoto: 'sem foto lá' }, { qual: 'G60', jaTinha: 1 }] }]); assert.deepStrictEqual([x.ok, x.cor, x.fim], ['falta', 'estado av', '⚠ fotos copiadas em 1 de 3. Faltou: G40: sem foto lá. 1 já tinha foto: não mexi']);
    x = await roda([{ total: 1, proximo: null, itens: c(1, { faltou: 2 }) }]); assert.ok(x.ok === 'falta' && /2 foto\(s\) subidas direto no Bling não vão/.test(x.fim), x.fim);
    x = await roda([{ total: 8, proximo: 6, itens: c(6) }, new Error('caiu')]); assert.ok(x.ok === 'erro' && /em 6 de 8\. Faltou: caiu \(o que já tem foto fica como está/.test(x.fim), x.fim); x = await roda([{ erro: 'não existe' }]); assert.ok(x.ok === 'erro' && /em 0\. Faltou: não existe/.test(x.fim), x.fim);
    x = await roda([{ total: 1, proximo: null, itens: [{ qual: 'K', erro: 'o Bling caiu' }] }]); assert.strictEqual(x.ok, 'erro');
    x = await roda([{ total: 8, proximo: 0, itens: c(6) }]); assert.strictEqual(x.pedidos.length, 1, 'pedaço que não anda não vira volta sem fim');
    /* (31/12) o que faltou sai AGRUPADO pelo motivo: os 7 produtos de um kit com o mesmo motivo (o Bling aceitou e não gravou nenhum) eram o texto repetido 7 vezes */
    const M = 'a foto não entrou: o Bling aceitou, mas ficou com 0 foto(s) em vez de 1 (e não disse por quê)';
    x = await roda([{ total: 4, proximo: null, itens: [{ qual: '80x-PAI', erro: M }, { qual: 'GRÃO:600', erro: M }, { qual: 'GRÃO:800', semFoto: 'o 5x-800 está sem foto no Bling' }, { qual: 'GRÃO:A COMBINAR', erro: M }] }]);
    assert.deepStrictEqual([x.ok, x.fim], ['erro', '⚠ fotos copiadas em 0 de 4. Faltou: 80x-PAI, GRÃO:600, GRÃO:A COMBINAR (3): ' + M + '; GRÃO:800: o 5x-800 está sem foto no Bling'], 'o mesmo motivo uma vez, com os produtos dele e quantos são; a ordem é a de quem apareceu primeiro');
    x = await roda([{ total: 8, proximo: 6, itens: [{ qual: 'A', erro: 'x' }, ...c(5)] }, new Error('x')]); assert.match(x.fim, /Faltou: A: x; x \(o que já tem foto fica como está: dá pra tentar de novo\)$/, 'o erro do pedido (sem produto) não se junta ao do produto');
    const J = new Function(fonte + ';return juntaFaltas')(); assert.deepStrictEqual([J([]), J([['', 'caiu']]), J([['A', 'm'], ['B', 'm']]), J([['A', 'm'], ['', 'm']]), J([['', 'm'], ['', 'm']])], ['', 'caiu', 'A, B (2): m', 'A: m', 'm']); }
  /* (31/12) a caixinha de copiar as fotos do pai JÁ VEM MARCADA no kit novo — o dono, com os kits que nasceram sem foto: "sempre copia a imagem do produto pai origem, olha como tá, não tá
     vindo a imagem(ns)". Desmarcar continua valendo (quem escolhe é a pessoa); sem foto na origem, não há caixinha */
  { const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), fonte = /function marcaFotos\(k\)\{[\s\S]*?\n(?=\/\* \(31\/12\) o que faltou sai AGRUPADO)/.exec(html)[0];
    const el = (t, cl, tx) => { const e = { tag: t, className: cl || '', textContent: tx == null ? '' : tx, dataset: {}, filhos: [], append(...x) { e.filhos.push(...x); } }; return e; };
    const marca = (fotos, k) => new Function('el', 'atual', fonte + ';return marcaFotos')(el, { base: { sku: '5x-PAI', fotos } })(k || {});
    const l = marca({ n: 2, capa: 'https://x/1.jpg' }), cx = l.filhos[0];
    assert.deepStrictEqual([l.tag, l.className, cx.type, cx.checked, cx.dataset.fotos, l.filhos[1].src, l.filhos[2].textContent], ['label', 'fotos', 'checkbox', true, 1, 'https://x/1.jpg', 'Copiar as fotos do 5x-PAI'], 'já marcada');
    assert.strictEqual(marca({ n: 1, capa: 'u' }, { variacoes: [] }).filhos[2].textContent, 'Copiar as fotos do 5x-PAI (cada variação leva as dela)');
    assert.deepStrictEqual([marca({ n: 0, motivo: 'o 5x-PAI está sem foto no Bling' }).textContent, marca({ n: 0, motivo: 'm' }).filhos.length, marca(undefined).textContent], ['Sem foto pra copiar: o 5x-PAI está sem foto no Bling.', 0, ''], 'sem foto na origem: o motivo, e nenhuma caixinha');
    /* e o "Criar no Bling" copia só onde a caixinha está marcada NA HORA do clique (a pessoa pode ter desmarcado) */
    assert.ok(/const comFoto=cs\.map\(c=>\{const q=c\.querySelector\('\[data-fotos\]'\);return !!\(q&&q\.checked\)\}\)/.test(html) && /if\(!comFoto\[i\]\)\{b\(\);continue\}/.test(html), 'a tela: desmarcada, não copia (e deixa o botão de copiar depois)'); }
  console.log = calado; console.log('[KIT-FOTOS] ok — as fotos do produto de origem pro kit, variação com variação; quem já tem foto não é mexido; o link que vence não vai; nas três empresas'); process.exit(0);
})().catch((e) => { console.log = calado; console.error('FALHOU', e); process.exit(1); });
