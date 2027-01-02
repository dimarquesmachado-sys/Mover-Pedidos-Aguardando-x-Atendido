'use strict';
/* 01/01/2027 — TROCAR as fotos dos kits, e todos os kits que já existem de uma vez (lib/drive-imagens-kit-fotos e a tela Criar kits). O dono, com fotos provisórias em 36 kits:
   "essas fotos fiz só meia boca pra aparecer no bling. depois pra exportar pro mlivre a gente vai melhorar". As rotas de produção das três empresas e as funções da tela; só a rede
   do Bling é falsa. Marcador estável [KIT-TROCAR]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { montar } = require('./_kit-bling-falso');
const calado = console.log; console.log = () => {};
const url = (n) => 'https://lh3.googleusercontent.com/d/' + n, fora = (...n) => ({ imagens: { externas: n.map((x) => ({ link: url(x) })), internas: [] } }), s3 = { link: 'https://orgbling.s3.amazonaws.com/x?Expires=1' };
const grava = (c) => (c.midia ? { midia: { imagens: { externas: (c.midia.imagens.externa || []).filter((x) => x.link), internas: [] } } } : {});
const comp = (id, q) => ({ tipoEstoque: 'V', lancamentoEstoque: 'P', componentes: [{ produto: { id }, quantidade: q }] });
const fotosDe = (p) => (((p.midia || {}).imagens || {}).externas || []).map((x) => x.link.split('/').pop());
/* o pai 300 com os grãos 40 e 60, e o kit 3x, já com as fotos provisórias (e a extra, sem composição) */
function banco(graos = [40, 60]) {
  const b = {}, ref = (p) => ({ id: p.id, codigo: p.codigo, variacao: p.variacao });
  graos.forEach((g, i) => { b[301 + i] = { id: 301 + i, codigo: '10-G' + g, nome: 'Lixa', formato: 'S', situacao: 'A', preco: 10, estrutura: { componentes: [] }, variacao: { nome: 'GRÃO:' + g }, midia: fora('boa' + g, 'medida') };
    b[401 + i] = { id: 401 + i, codigo: '3x10-G' + g, nome: 'Kit', formato: 'E', situacao: 'A', estrutura: comp(301 + i, 3), variacao: { nome: 'GRÃO:' + g }, midia: fora('velha') }; });
  b[490] = { id: 490, codigo: '3x10-COMBINAR', nome: 'Kit', formato: 'S', situacao: 'A', estrutura: { componentes: [] }, variacao: { nome: 'GRÃO:A COMBINAR' }, midia: fora('velha') };
  b[300] = { id: 300, codigo: '10-PAI', nome: 'Lixa', formato: 'V', situacao: 'A', preco: 10, midia: fora('capa', 'medida'), variacoes: graos.map((g, i) => ref(b[301 + i])) };
  b[400] = { id: 400, codigo: '3x10-PAI', nome: 'Kit', formato: 'V', situacao: 'A', midia: fora('velha', 'v2', 'v3'), variacoes: graos.map((g, i) => ref(b[401 + i])).concat(ref(b[490])) };
  return b;
}
(async () => {
  const pede = async (m, o) => (await m.pedir('/api/kit-fotos', Object.assign({ skuBase: '10-PAI', sku: '3x10-PAI', vezes: 3 }, o))).j, troca = (m, o) => pede(m, Object.assign({ trocar: true }, o));
  for (const pasta of ['girassol-drive-imagens', 'good-drive-imagens', 'amb-drive-imagens']) {
    const T = '[KIT-TROCAR] ' + pasta + ': ', m = montar(pasta, { banco: banco(), torto: grava });
    /* só o pedido de trocar troca: sem ele (ou com outra coisa no lugar) quem já tem foto não é mexido */
    for (const o of [{}, { trocar: false }, { trocar: 'true' }, { trocar: 1 }]) assert.deepStrictEqual([(await pede(m, o)).itens.map((x) => x.jaTinha), m.posts.length], [[3, 1, 1, 1], 0], T + JSON.stringify(o));
    /* cada um com as da origem dele; as que sobravam (3 → 2) saem; a composição vai junto */
    let r = await troca(m); assert.deepStrictEqual(r, { total: 4, proximo: null, itens: [{ qual: '3x10-PAI', copiadas: 2 }, { qual: 'GRÃO:40', copiadas: 2 }, { qual: 'GRÃO:60', copiadas: 2 }, { qual: 'GRÃO:A COMBINAR', copiadas: 2 }] }, T + JSON.stringify(r));
    assert.deepStrictEqual([400, 401, 402, 490].map((id) => fotosDe(m.banco[id])), [['capa', 'medida'], ['boa40', 'medida'], ['boa60', 'medida'], ['capa', 'medida']], T);
    assert.deepStrictEqual(m.posts[1].estrutura.componentes, [{ componente: { id: 301 }, quantidade: 3 }]);
    /* de novo: já está com elas, nada é gravado. A mesma quantidade com outra foto, ou as mesmas em outra ordem, é troca */
    const n = m.posts.length; r = await troca(m); assert.deepStrictEqual([r.itens.map((x) => x.jaIgual), m.posts.length], [[2, 2, 2, 2], n], T);
    m.banco[401].midia = fora('medida', 'boa40'); m.banco[402].midia = fora('boa60', 'outra'); r = await troca(m); assert.deepStrictEqual([r.itens.map((x) => x.copiadas || 0), fotosDe(m.banco[401]), fotosDe(m.banco[402])], [[0, 2, 2, 0], ['boa40', 'medida'], ['boa60', 'medida']], T);
  }
  const G = 'girassol-drive-imagens';
  /* foto subida direto no Bling, no kit ou na origem: não mexe, e diz; a origem sem foto também não tira as do kit */
  { const b = banco(); b[401].midia = { imagens: { externas: [{ link: url('velha') }], internas: [s3] } }; b[302].midia = { imagens: { externas: [{ link: url('nova') }], internas: [s3] } }; const m = montar(G, { banco: b, torto: grava }), r = await troca(m);
    assert.match(r.itens[1].semFoto, /^tem foto subida direto no Bling/); assert.match(r.itens[2].semFoto, /^a origem tem foto subida direto/); assert.deepStrictEqual([fotosDe(m.banco[401]), fotosDe(m.banco[402]), r.itens[3].copiadas], [['velha'], ['velha'], 2]); }
  { const b = banco(); b[300].midia = b[301].midia = undefined; const m = montar(G, { banco: b, torto: grava }), r = await troca(m); assert.deepStrictEqual([r.itens.map((x) => x.semFoto || x.copiadas), fotosDe(m.banco[400]).length, fotosDe(m.banco[401])], [['o 10-PAI está sem foto no Bling', 'o 10-G40 está sem foto no Bling', 2, 'o 10-PAI está sem foto no Bling'], 3, ['velha']]); }
  /* o kit que não confere com o produto: nem a variação errada nem o pai do kit perdem a foto */
  { const b = banco(); b[402].estrutura = comp(302, 4); const m = montar(G, { banco: b, torto: grava }), r = await troca(m); assert.match(r.itens[0].semFoto, /^tem variação que não é 3 x/); assert.match(r.itens[2].semFoto, /não mexo/); assert.deepStrictEqual([fotosDe(m.banco[400]).length, fotosDe(m.banco[402])], [3, ['velha']]); }
  { const b = banco(); [401, 402].forEach((id) => { b[id].estrutura = comp(999, 3); }); const m = montar(G, { banco: b, torto: grava }); assert.match((await troca(m)).erro, /não mexo nele/); assert.strictEqual(m.posts.length, 0); }
  /* o Bling aceita e APAGA sem gravar: para no 1º, e os outros seguem com a foto deles. A cópia (que não apaga nada) segue tentando todos */
  { const graos = Array.from({ length: 9 }, (_, i) => 100 + i), some = (c) => (c.midia ? { midia: { imagens: { externas: [], internas: [] } } } : {}), m = montar(G, { banco: banco(graos), torto: some }), r = await troca(m);
    assert.deepStrictEqual([r.itens.length, r.parou, r.proximo, r.total], [1, true, null, 11]); assert.match(r.itens[0].erro, /^a foto não entrou/); assert.deepStrictEqual(graos.map((g, i) => fotosDe(m.banco[401 + i])[0]), graos.map(() => 'velha'));
    const b = banco(); for (const id of [400, 401, 402, 490]) b[id].midia = undefined; const c = await pede(montar(G, { banco: b, torto: some })); assert.deepStrictEqual([c.itens.length, 'parou' in c], [4, false]); }
  /* de pedaço em pedaço */
  { const graos = Array.from({ length: 9 }, (_, i) => 100 + i), m = montar(G, { banco: banco(graos), torto: grava }), a = await troca(m), b = await troca(m, { desde: a.proximo }); assert.deepStrictEqual([a.proximo, b.proximo, a.itens.length + b.itens.length, graos.every((g, i) => fotosDe(m.banco[401 + i])[0] === 'boa' + g)], [6, null, 11, true]); }

  /* ══ A TELA ══ */
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), acha = (re) => { const x = re.exec(html); assert.ok(x, String(re)); return x[0]; };
  /* o pedido e o que ela diz */
  { const fonte = acha(/const juntaFaltas=[\s\S]*?\n(?=\/\* o kit que já está)/), roda = async (resp, trocar) => { const ped = [], s = {}; const ok = await new Function('api', 'atual', fonte + ';return copiarFotos')(async (r, c) => { ped.push(c); const x = resp.shift(); if (x instanceof Error) throw x; return x; }, { base: { sku: 'P' } })({ sku: 'K', vezes: 2 }, s, '', trocar); return { ok, ped, fim: s.textContent }; };
    let x = await roda([{ total: 2, proximo: null, itens: [{ qual: 'A', copiadas: 1 }, { qual: 'B', jaIgual: 1 }] }], true); assert.deepStrictEqual(x, { ok: 'ok', ped: [{ skuBase: 'P', sku: 'K', vezes: 2, desde: 0, trocar: true }], fim: '✔ fotos trocadas em 1 de 2 produtos (o kit e as variações). 1 já estava com essas' });
    x = await roda([{ total: 1, proximo: null, itens: [{ qual: 'A', jaIgual: 1 }] }], true); assert.deepStrictEqual([x.ok, x.fim], ['ok', '✔ já estava com essas fotos']);
    x = await roda([{ total: 5, proximo: null, parou: true, itens: [{ qual: 'A', erro: 'não entrou' }] }], true); assert.deepStrictEqual([x.ok, x.fim], ['erro', '⚠ fotos trocadas em 0 de 5. Faltou: A: não entrou; parei aqui e não mexi nos que vêm depois']);
    x = await roda([new Error('caiu')], true); assert.match(x.fim, /caiu \(o que já foi trocado fica/); x = await roda([{ total: 1, proximo: null, itens: [{ qual: 'A', copiadas: 1 }] }]); assert.strictEqual('trocar' in x.ped[0], false, 'copiar não pede troca'); }
  /* os botões: quem entra em cada um, a pergunta antes de trocar, e parar no 1º kit com erro */
  { const fonte = acha(/const podeFoto=[\s\S]*?\n\$\('trocarJa'\)\.onclick=.*\n/);
    const cria = (kits, o = {}) => { const ids = {}, $ = (i) => ids[i] || (ids[i] = { hidden: true }), log = { fotos: [], perg: [], trava: 0, fim: [], acabou: null, nos: [] };
      const el = (t, c, x) => { const e = { tag: t, className: c, textContent: x, style: {}, append() {} }; log.nos.push(e); return e; };
      const atual = { base: { sku: 'P', fotos: 'fotos' in o ? o.fotos : { n: 1 } }, kits };
      const P = new Function('$', 'atual', 'el', 'confirm', 'trava', 'msg', 'andamento', 'copiarFotos', fonte + ';return {verFotosJa,botaoTrocar}')($, atual, el, (t) => { log.perg.push(t); return o.sim !== false; }, (d) => { log.trava += d; }, () => {},
        () => ({ tit() {}, indo() {}, fim: (i, c, t) => log.fim.push([i, c, t]), acabou: (t, c) => { log.acabou = [t, c]; } }), async (k, s, a, tr) => { assert.strictEqual(log.trava, 1); log.fotos.push([k.sku, !!tr]); const d = (o.da || {})[k.sku] || 'ok'; s.className = 'estado ' + (d === 'ok' ? 'ok' : 'av'); s.textContent = d; return d; });
      P.verFotosJa(); return { ids, log, P }; };
    const k = (sku, semFotos, x) => Object.assign({ sku, jaExiste: true, produtos: 3, semFotos }, x), todos = () => [k('A', 0), k('B', 3), k('C', 1), k('D', 0, { naoAcerta: 'outro' }), { erro: 'x' }, { sku: 'N', jaExiste: false }, k('E', 0, { produtos: 0 })];
    let t = cria(todos()); assert.deepStrictEqual([t.ids.fotosJa.hidden, t.ids.copiarJa.hidden, t.ids.trocarJa.hidden, t.ids.copiarJa.textContent, t.ids.trocarJa.textContent], [false, false, false, 'Copiar as fotos do pai pros 2 kits que estão sem', 'Trocar as fotos dos 2 kits que já têm']);
    let feitos = []; const ks = todos(); ks[1].comFoto = () => feitos.push('B'); t = cria(ks); await t.ids.copiarJa.onclick(); assert.deepStrictEqual([t.log.fotos, t.log.perg, t.log.trava, t.log.acabou, feitos], [[['B', false], ['C', false]], [], 0, ['✔ Fotos copiadas e conferidas em 2 kits', 'ok'], ['B']]);
    await t.ids.trocarJa.onclick(); assert.deepStrictEqual([t.log.fotos.slice(2), t.log.perg.length, t.log.trava, t.log.acabou], [[['A', true], ['C', true]], 1, 0, ['✔ Fotos trocadas e conferidas em 2 kits', 'ok']]); assert.match(t.log.perg[0], /de 2 kits \(A, C\) pelas do P\?[\s\S]*mostra a quantidade[\s\S]*Não dá pra desfazer/);
    t = cria(todos(), { sim: false }); await t.ids.trocarJa.onclick(); assert.deepStrictEqual([t.log.fotos, t.log.trava], [[], 0], 'disse não: nada muda');
    t = cria([k('A', 0), k('B', 0), k('C', 0)], { da: { A: 'falta', B: 'erro' } }); await t.ids.trocarJa.onclick(); assert.deepStrictEqual([t.log.fotos.map((x) => x[0]), t.log.fim[2], t.log.acabou, t.log.trava], [['A', 'B'], [2, 'av', 'não mexi'], ['Parei no 1º erro, pra não mexer nos outros. 0 de 3 kits ficaram certos: veja o motivo na lista', 'av'], 0]);
    t = cria([k('A', 1), k('B', 1), k('C', 1)], { da: { A: 'erro' } }); await t.ids.copiarJa.onclick(); assert.deepStrictEqual([t.log.fotos.length, t.log.acabou[0]], [3, '2 de 3 kits ficaram certos: veja o motivo na lista'], 'copiar não apaga nada: segue nos outros');
    assert.strictEqual(cria([k('A', 0)]).ids.fotosJa.hidden, true, 'um kit só: bastam os botões do cartão dele'); assert.deepStrictEqual([{ n: 0 }, undefined].map((fotos) => cria(todos(), { fotos }).ids.fotosJa.hidden), [true, true], 'a origem sem foto: nada a oferecer');
    t = cria([k('A', 0), k('B', 0)]); assert.deepStrictEqual([t.ids.copiarJa.hidden, t.ids.trocarJa.hidden], [true, false]);
    /* o botão do cartão */
    for (const sim of [true, false]) { t = cria([k('A', 0)], { sim }); t.P.botaoTrocar({ append() {} }, k('A', 0)); const b = t.log.nos.find((e) => e.tag === 'button'); await b.onclick(); assert.deepStrictEqual([b.textContent, t.log.perg.length, t.log.fotos, t.log.trava], ['Trocar as fotos pelas do P', 1, sim ? [['A', true]] : [], 0]); }
    t = cria([k('A', 3)]); t.P.botaoTrocar({ append() {} }, k('A', 3)); assert.strictEqual(t.log.nos.length, 0, 'sem foto nenhuma: o que vale é copiar'); }
  console.log = calado; console.log('[KIT-TROCAR] ok — trocar as fotos do kit só quando a pessoa pede, com as conferências da cópia, parando no 1º erro; e todos os kits que já existem de uma vez; nas três empresas'); process.exit(0);
})().catch((e) => { console.log = calado; console.error('FALHOU', e); process.exit(1); });
