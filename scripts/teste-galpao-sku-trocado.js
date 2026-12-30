'use strict';
/* 30/12 — O SKU TROCADO NO BLING, E O WMS ACOMPANHA SOZINHO. O caso: o dono trocou o código das lixas de 225 mm um dia depois de contadas (10-AE-8f-225mm-G100 → 10-AE-8f-g100-225mm).
   Com as peças de produção: o relógio que lê os alterados do Bling, a contagem, a lista de separação, o histórico e o que é guardado por SKU ao lado. O produto não some, não se conta
   em dobro, e quem chega com o código velho acha; quando não dá pra saber, nada muda e o motivo é dito. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../lib/galpao-sku-trocado'), GE = require('../lib/galpao-estoque'), SEP = require('../lib/galpao-separacao'), PN = require('../lib/checkout/produtos-novos-indice');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-trocado-')); process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson = (f, v) => { fs.writeFileSync(f, JSON.stringify(v)); return true; };
let hora = Date.parse('2026-12-30T04:00:00Z');
const agora = () => (hora += 1000), VELHO = '10-AE-8f-225mm-G100', NOVO = '10-AE-8f-g100-225mm', A = 'A-07-03-01', B = 'A-04-06-01', C = 'B-01-01-01';
let n = 0;
function galpao() {
  const dir = path.join(tmp, 'g' + (++n)); fs.mkdirSync(dir);
  const E = () => GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), e = E();
  const conta = (sku, id, end, qtd, mais) => { const r = e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'Adriano', agora: agora(), produto: id ? { id, nome: 'Lixa' } : {} }, mais)); assert.ok(r.ok, r.erro); return r; };
  const troca = (...ps) => T.acompanhar({ CACHE_DIR: dir, agora, produtos: ps.map(([id, codigo, situacao]) => ({ id, codigo, situacao: situacao || 'A' })) });
  return { dir, e, E, conta, troca, onde: (s) => { const r = e.ondeEsta(s); return r.locais.map((l) => l.endereco + ':' + l.qtd).join(' '); }, cru: () => readJson(path.join(dir, 'galpao-estoque.json')) };
}

(async () => {
  /* 1. o caso: as duas posições passam pro código novo, com quem contou e quando; o velho leva ao mesmo produto; a foto do Bling que estava a caminho chega */
  let g = galpao();
  g.conta(VELHO, 100, A, 140, { master: false }); const ult = g.conta(VELHO, 100, B, 360, { master: true, por_caixa: 120, medida: { l: 24, a: 47, p: 70 } });
  g.conta('OUTRO', 200, A, 7);
  const antes = g.cru().itens[B][VELHO.toUpperCase()];
  assert.deepStrictEqual(g.troca([100, NOVO], [200, 'OUTRO'], [300, 'NINGUEM']), { ok: true, trocados: [{ de: VELHO, para: NOVO }], pendentes: [] });
  let d = g.cru(); assert.deepStrictEqual([Object.keys(d.itens[A]).sort(), d.itens[B][NOVO.toUpperCase()]], [[NOVO.toUpperCase(), 'OUTRO'], Object.assign({}, antes, { sku: NOVO })]);
  assert.deepStrictEqual([g.onde(NOVO), g.onde(VELHO), g.e.ondeEsta(VELHO).codigo, g.e.resumo().produtos.length, g.e.caixaDe(VELHO).por_caixa], [B + ':360 ' + A + ':140', B + ':360 ' + A + ':140', NOVO, 2, 120]);
  assert.strictEqual(g.e.referencia({ sku: ult.referencia.sku, id: ult.referencia.id, bling: 500 }).achou, 1, 'a foto do Bling pedida com o código velho');
  assert.deepStrictEqual([g.e.ondeEstao([VELHO]).locais[VELHO.toUpperCase()].length, Object.keys(g.e.contagensDeVarios([VELHO]).contagens[VELHO.toUpperCase()]).length, !!g.e.caixasDe([VELHO]).caixas[VELHO.toUpperCase()], Object.keys(g.e.contagensDe(VELHO).contagens).length, Object.keys(g.e.recontagensDe(VELHO).recontagens).length], [2, 2, true, 2, 2]);
  assert.deepStrictEqual(g.troca([100, NOVO]), { ok: true, trocados: [], pendentes: [] }, 'já passou: nada');
  /* o histórico do produto traz o de antes e diz a troca; os relatórios somam no mesmo produto */
  const h = g.e.historico({ sku: NOVO }).linhas; assert.deepStrictEqual([h.map((l) => l.tipo), h[0].de_sku, h[0].quem, h[0].celulas.map((c) => c.antes === c.depois)], [['sku', 'contagem', 'contagem'], VELHO, 'Bling', [true, true]]);
  assert.strictEqual(g.e.historico({ sku: VELHO }).linhas.length, 3); assert.ok(g.e.lancamentosDesde({ tipos: ['contagem'] }).linhas.filter((l) => l.chave !== 'OUTRO').every((l) => l.sku === NOVO));
  { const html = require('../lib/checkout/painel/inventario-galpao').historicoHtml(h, {}); assert.ok(html.includes('Código trocado no Bling: ' + VELHO + ' → ' + NOVO)); }
  /* contar, mover e tirar com o código velho é no mesmo produto; o desfazer de antes da troca não volta com o código velho */
  assert.deepStrictEqual(g.e.desfaziveisDe('Adriano').lista.map((x) => x.sku), ['OUTRO']);
  g.conta(VELHO, null, A, 139); assert.ok(g.e.mover({ de: A, para: C, sku: VELHO, qtd: 9, quem: 'x', agora: agora() }).ok); assert.deepStrictEqual([g.onde(NOVO), g.e.resumo().produtos.length], [B + ':360 ' + A + ':130 ' + C + ':9', 2]);
  /* trocou de novo (o g1800 que virou g180): todos os códigos de antes levam ao de agora; e voltar pro primeiro também */
  g.troca([100, 'G180']); assert.deepStrictEqual([g.onde(VELHO), g.onde(NOVO), g.e.skuDeHoje(VELHO), g.e.skusDeAntes('g180').sort()], [g.onde('G180'), g.onde('G180'), 'G180', [VELHO.toUpperCase(), NOVO.toUpperCase()].sort()]);
  g.troca([100, VELHO]); assert.deepStrictEqual([g.e.skuDeHoje(VELHO), g.e.skuDeHoje('G180'), g.e.ondeEsta('G180').total, g.e.skusDeAntes(VELHO).sort()], [VELHO, VELHO, 499, ['G180', NOVO.toUpperCase()].sort()], 'e ele não é um código de antes dele mesmo');
  /* só a grafia (o Bling diferencia maiúscula) */
  g.troca([200, 'Outro']); assert.deepStrictEqual([g.e.ondeEsta('OUTRO').codigo, g.e.skuDeHoje('OUTRO'), g.e.historico({ sku: 'OUTRO' }).linhas.length], ['Outro', 'OUTRO', 1]);
  /* o código velho dado a OUTRO produto: é o dele, e deixa de levar ao primeiro */
  g = galpao(); g.conta('A', 1, A, 5); g.troca([1, 'A2']); g.conta('A', 9, B, 3);
  assert.deepStrictEqual([g.onde('A'), g.onde('A2'), g.e.skuDeHoje('A')], [B + ':3', A + ':5', 'A']);

  /* (Codex #2539) e sem ninguém ter contado o outro: o catálogo do Bling dizendo de quem é o código já solta */
  g = galpao(); g.conta('A', 1, A, 5); g.troca([1, 'A2']); g.troca([1, 'A2'], [9, 'A']); assert.deepStrictEqual([g.onde('A'), g.onde('A2'), g.e.skuDeHoje('A')], ['', A + ':5', 'A']);
  g.troca([1, 'A3']); g.troca([1, 'A3'], [9, 'A2', 'E']); assert.strictEqual(g.e.skuDeHoje('A2'), 'A3', 'o excluído não toma o código');

  /* 2. a repetição de um envio de antes da troca é a mesma: não conta nem tira duas vezes */
  g = galpao(); g.conta('A', 1, A, 10, { envio: 'envio-contagem-1' });
  assert.ok(g.e.mover({ de: A, para: B, sku: 'A', qtd: 2, quem: 'x', envio: 'envio-mover-0001', agora: agora() }).ok);
  assert.ok(g.e.separar({ endereco: A, sku: 'A', qtd: 3, quem: 'x', lista: 'L1', envio: 'envio-separa-001', agora: agora() }).ok);
  g.troca([1, 'Z']);
  assert.deepStrictEqual([g.e.separar({ endereco: A, sku: 'A', qtd: 3, quem: 'x', lista: 'L1', envio: 'envio-separa-001', agora: agora() }).repetido, g.e.separacaoJaFeita({ endereco: A, sku: 'A', qtd: 3, lista: 'L1', envio: 'envio-separa-001' }).ok, g.e.moverJaFeito({ de: A, para: B, sku: 'A', qtd: 2, envio: 'envio-mover-0001' }).repetido, g.e.definir({ endereco: A, sku: 'A', qtd: 10, envio: 'envio-contagem-1', quem: 'x' }).repetido, g.onde('Z')], [true, true, true, true, B + ':2 ' + A + ':5']);

  /* 3. o contado zero, a caixa com código e o "não está aqui" vão junto */
  g = galpao(); g.conta('A', 1, A, 4); g.conta('A', 1, A, 0); g.troca([1, 'Z']);
  { const z = g.e.resumo().produtos[0]; assert.deepStrictEqual([z.sku, z.total, z.refs.length, z.refs[0].zero, g.e.ondeEsta('A').zerado], ['Z', 0, 1, true, true]); }
  g = galpao(); { const r = g.e.guardarCaixa({ caixa: 'CXM-000123', endereco: A, conteudo: { sku: 'A', pecas: 12, medida: { l: 10, a: 10, p: 10 } }, produto: { id: 1 }, quem: 'x', agora: agora() }); assert.ok(r.ok, r.erro); }
  g.troca([1, 'Z']); { const x = g.e.verCaixa('CXM-000123').caixa; assert.deepStrictEqual([x.sku, x.chave, x.endereco, x.pecas], ['Z', 'Z', A, 12]); }
  { const r = g.e.guardarCaixa({ caixa: 'CXM-000124', endereco: A, conteudo: { sku: 'A', pecas: 5, medida: { l: 10, a: 10, p: 10 } }, produto: { id: 1 }, quem: 'x', agora: agora() }); assert.ok(r.ok, r.erro); assert.strictEqual(g.onde('Z'), A + ':17'); }

  /* 4. já contado com o código novo: noutra posição, soma; na mesma, a contagem nova vale no lugar da velha */
  g = galpao(); g.conta('A', 1, A, 10); g.conta('A', 1, B, 20); g.conta('Z', 1, B, 19); g.conta('Z', 1, C, 5);
  assert.deepStrictEqual([g.troca([1, 'Z']).trocados.length, g.onde('Z')], [1, B + ':19 ' + A + ':10 ' + C + ':5']);
  /* mas a peça que ENTROU por uma nota com o código novo não é contagem: não dá pra saber o total — nada muda, e o motivo é dito */
  g = galpao(); g.conta('A', 1, A, 10); assert.ok(g.e.guardar({ endereco: A, sku: 'Z', qtd: 3, quem: 'x', envio: 'envio-entrada-01', nota: '1', produto: { id: 1 }, agora: agora() }).ok);
  let antesTxt = fs.readFileSync(path.join(g.dir, 'galpao-estoque.json'), 'utf8'), r = g.troca([1, 'Z']);
  assert.deepStrictEqual([r.trocados, r.pendentes.length, /A-07-03-01 tem o produto contado com os dois códigos/.test(r.pendentes[0].motivo), fs.readFileSync(path.join(g.dir, 'galpao-estoque.json'), 'utf8') === antesTxt], [[], 1, true, true]);
  /* a contagem velha feita DEPOIS da nova também não */
  g = galpao(); g.conta('Z', 1, A, 9); g.conta('A', 1, A, 10); assert.strictEqual(g.troca([1, 'Z']).pendentes.length, 1);

  /* (Codex #2539) o ZERO contado depois com o código novo vale; o de antes da contagem velha, não; e o que saiu de lá movido não é zero contado */
  g = galpao(); g.conta('A', 1, A, 10); g.conta('A', 1, B, 2); g.conta('Z', 1, A, 0); assert.deepStrictEqual([g.troca([1, 'Z']).trocados.length, g.onde('Z'), g.e.resumo().produtos.length], [1, B + ':2', 1]);
  g = galpao(); g.conta('A', 1, A, 10); g.conta('Z', 1, A, 0); g.troca([1, 'Z']); assert.deepStrictEqual([g.onde('Z'), g.e.ondeEsta('Z').zerado, g.cru().itens], ['', true, {}]);
  g = galpao(); g.conta('Z', 1, A, 0); g.conta('A', 1, A, 10); g.troca([1, 'Z']); assert.strictEqual(g.onde('Z'), A + ':10');
  g = galpao(); g.conta('A', 1, A, 10); g.conta('Z', 1, A, 4); assert.ok(g.e.mover({ de: A, para: C, sku: 'Z', quem: 'x', agora: agora() }).ok); assert.deepStrictEqual([g.troca([1, 'Z']).pendentes.length, g.onde('A')], [1, A + ':10']);

  /* 5. o que não dá pra saber não muda: o código novo é de outro produto; a troca em cadeia espera a vez; o cruzado fica dito; o de 2+ volumes; o excluído; o sem id */
  g = galpao(); g.conta('A', 1, A, 1); g.conta('B', 2, B, 2);
  assert.deepStrictEqual([g.troca([1, 'B']).pendentes[0].motivo, g.onde('A')], ['o código B já é de outro produto na contagem', A + ':1']);
  assert.deepStrictEqual([g.troca([1, 'B'], [2, 'C']), g.onde('B'), g.onde('C')], [{ ok: true, trocados: [{ de: 'B', para: 'C' }, { de: 'A', para: 'B' }], pendentes: [] }, A + ':1', B + ':2']);
  assert.strictEqual(g.troca([1, 'C'], [2, 'B']).pendentes.length, 2);
  const marca2 = () => assert.ok(require('../lib/produto-volumes').marcar(g.dir, 'GH', 2, 'x', hora).ok);
  g = galpao(); marca2(); g.conta('GH', 1, A, 1); g.conta('GH-parte2', 1, B, 1); assert.strictEqual(g.e.trocarSku({ id: 1, de: 'GH', para: 'GX' }).motivo, 'volumes'); r = g.troca([1, 'GX']); assert.deepStrictEqual([/mais de um volume/.test(r.pendentes[0].motivo), g.onde('GH'), g.onde('GH-parte2')], [true, A + ':1', B + ':1']);
  g = galpao(); marca2(); g.conta('GH-parte2', 1, B, 1); assert.deepStrictEqual(g.troca([1, 'GX']), { ok: true, trocados: [], pendentes: [] }, 'a caixa 2 sozinha não é o produto');
  /* (Codex #2539) o SKU que termina em -parteN de verdade (ninguém marcou volumes): troca como outro, e vira código de caixa só se o produto for marcado */
  g = galpao(); g.conta('REAL-parte2', 3, A, 4); assert.deepStrictEqual([g.troca([3, 'NOVO']).trocados.length, g.onde('NOVO')], [1, A + ':4']); marca2(); assert.deepStrictEqual([/mais de um volume/.test(g.troca([3, 'GH-parte2']).pendentes[0].motivo), g.onde('NOVO')], [true, A + ':4']);
  g = galpao(); g.conta('A', 1, A, 1); g.conta('S', null, B, 1); assert.deepStrictEqual([g.troca([1, 'X', 'E'], [5, 'S2'], [1, '']).trocados, g.onde('A'), g.onde('S')], [[], A + ':1', B + ':1']);
  assert.ok(g.e.travar('A')); assert.deepStrictEqual([/admin está lançando/.test(g.troca([1, 'X']).pendentes[0].motivo), g.onde('A')], [true, A + ':1']); g.e.soltar('A'); assert.strictEqual(g.troca([1, 'X']).trocados.length, 1);
  assert.deepStrictEqual(T.acompanhar({ CACHE_DIR: path.join(tmp, 'nada'), produtos: [{ id: 1, codigo: 'A' }] }), { ok: true, trocados: [], pendentes: [] });
  fs.writeFileSync(path.join(g.dir, 'galpao-estoque.json'), '{'); assert.strictEqual(g.troca([1, 'Y']).ok, false);

  /* (Codex #2539) marcado com 2 volumes, só a caixa 1 contada: não troca (a separação deixaria de mandar buscar a caixa 2) */
  g = galpao(); g.conta('GH', 1, A, 1); assert.ok(require('../lib/produto-volumes').marcar(g.dir, 'GH', 2, 'x', hora).ok); assert.deepStrictEqual([/mais de um volume/.test(g.troca([1, 'GX']).pendentes[0].motivo), g.onde('GH')], [true, A + ':1']);

  /* 6. o que é guardado por SKU ao lado: vai junto; o do código novo fica; o arquivo que não lê segura a troca inteira, e a próxima termina */
  g = galpao(); g.conta('A', 1, A, 1); const f = (nome) => path.join(g.dir, nome);
  writeJson(f('galpao-casas-fixas.json'), { versao: 1, fixas: { A: { codigo: A } } }); writeJson(f('produto-peso-medida.json'), { skus: { A: { id: '1', kg: 2, medida: null }, Z: { id: '1', kg: 3 } }, historico: [] });
  writeJson(f('galpao-pesos.json'), { skus: { A: { id: '1', bruto: 50, liquido: null, em: '2026-12-29T00:00:00.000Z' } } });
  writeJson(f('galpao-aprovacoes.json'), { aprovacoes: { A: [{ id: 'a', quando: '2' }], Z: [{ id: 'z', quando: '1' }] } }); writeJson(f('galpao-ja-coube.json'), { produtos: { A: [1], Z: [2] } }); fs.writeFileSync(f('produto-nao-coube.json'), '{');
  /* (Codex #2539) tudo ou nada: o que não lê, e o que não grava (um arquivo ao lado ou a própria contagem), deixam o peso e o resto com o código em que o estoque está */
  { const nomes = ['galpao-casas-fixas.json', 'galpao-pesos.json', 'produto-peso-medida.json', 'galpao-ja-coube.json', 'galpao-aprovacoes.json', 'galpao-estoque.json'].filter((n) => fs.existsSync(f(n))), foto = () => nomes.map((n) => fs.readFileSync(f(n), 'utf8')), antes = foto(), ren = fs.renameSync;
    assert.ok(nomes.length >= 5); assert.deepStrictEqual([/não consegui ler produto-nao-coube/.test(g.troca([1, 'Z']).pendentes[0].motivo), g.onde('A'), foto()], [true, A + ':1', antes]);
    const nc = fs.readFileSync(f('produto-nao-coube.json')); fs.unlinkSync(f('produto-nao-coube.json'));
    for (const ruim of ['galpao-aprovacoes.json', 'galpao-estoque.json']) { let uma = true; fs.renameSync = (de, para) => { if (uma && path.basename(para) === ruim) { uma = false; throw new Error('disco cheio'); } return ren(de, para); };
      try { r = g.troca([1, 'Z']); } finally { fs.renameSync = ren; } assert.deepStrictEqual([uma, r.trocados, r.pendentes.length, foto()], [false, [], 1, antes], ruim); }
    fs.writeFileSync(f('produto-nao-coube.json'), nc); }
  writeJson(f('produto-nao-coube.json'), { skus: { A: { medida: { l: 1, a: 1, p: 1 } } }, historico: [] }); assert.strictEqual(g.troca([1, 'Z']).trocados.length, 1);
  { const GP = require('../lib/galpao-pesos'); assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(g.dir).skus.Z, 1), 50, 'o peso segue valendo na trava da posição'); }
  assert.deepStrictEqual([readJson(f('galpao-casas-fixas.json')).fixas, readJson(f('produto-peso-medida.json')).skus.Z.kg, Object.keys(readJson(f('produto-peso-medida.json')).skus), readJson(f('galpao-aprovacoes.json')).aprovacoes, readJson(f('galpao-ja-coube.json')).produtos, Object.keys(readJson(f('produto-nao-coube.json')).skus)],
    [{ Z: { codigo: A } }, 3, ['Z'], { Z: [{ id: 'z', quando: '1' }, { id: 'a', quando: '2' }] }, { Z: [1, 2] }, ['Z']]);

  /* 7. a separação: a lista aberta antes da troca continua, a reserva vale pros dois códigos, e o pedido já separado não trava */
  g = galpao(); g.conta('A', 1, A, 5); g.conta('A', 1, B, 5); const arq = path.join(g.dir, 'galpao-separacao.json'), S = SEP.criar({ arquivo: arq, estoque: g.e, ehDefeito: () => false });
  const ped = (id, sku, qtd) => ({ id, numero: id, marketplace: 'ml', itens: [{ sku, ean: '', descricao: 'x', qtd }] }), bipa = (S2, l, sku, end, e) => S2.bipar({ id: l.id, sku, endereco: end, posicao: end, qtd: 1, quem: 'x', envio: e, agora: agora() });
  let l1 = S.criarLista({ pedidos: [ped('P1', 'A', 4)], quem: 'x', agora: agora() }); assert.ok(l1.ok, l1.erro); const end1 = l1.lista.linhas[0].pegar[0].endereco;
  g.troca([1, 'Z']);
  assert.deepStrictEqual(Object.values(S.livres(['Z']).livres.Z.reduce((m, c) => { m[c.endereco] = c.livre; return m; }, {})).sort(), [1, 5], 'o que a lista de antes reservou não está livre');
  const l2 = S.criarLista({ pedidos: [ped('P2', 'A', 2), ped('P3', 'Z', 1)], quem: 'x', agora: agora() }); assert.ok(l2.ok, l2.erro); assert.deepStrictEqual(l2.lista.linhas.map((x) => [x.sku, x.qtd, x.sem_posicao]), [['Z', 3, 0]], 'o pedido de antes e o de depois são o mesmo produto');
  for (let i = 0; i < 4; i++) { const b = bipa(S, l1.lista, i % 2 ? 'A' : 'Z', end1, 'envio-bipe-000' + i); assert.ok(b.ok, b.erro); }
  assert.strictEqual(g.e.ondeEsta('Z').total, 6);
  const itens = (s, q) => [{ sku: s, qtd: q, descricao: '', ean: '' }];
  for (const s of ['A', 'Z']) assert.deepStrictEqual([SEP.separacaoDoPedido(arq, 'P1', [], itens(s, 4), g.e.skuDeHoje).separado], [true], s);
  assert.strictEqual(SEP.separadoDaFila(arq, 'Z', ['P1'], (k) => g.e.recontagensDe(k), g.e.skusDeAntes('Z')), 4);
  /* a lista fechada antes da troca, com o arquivo ainda no código velho */
  g = galpao(); g.conta('A', 1, A, 5); { const a2 = path.join(g.dir, 'galpao-separacao.json'), S2 = SEP.criar({ arquivo: a2, estoque: g.e, ehDefeito: () => false }); const l = S2.criarLista({ pedidos: [ped('P1', 'A', 1)], quem: 'x', agora: agora() }).lista; assert.ok(bipa(S2, l, 'A', A, 'envio-bipe-0009').ok); g.troca([1, 'Z']);
    assert.deepStrictEqual([SEP.separacaoDoPedido(a2, 'P1', [], itens('Z', 1), g.e.skuDeHoje).separado, SEP.separadoDaFila(a2, 'Z', ['P1'], (k) => g.e.recontagensDe(k), g.e.skusDeAntes('Z')), readJson(a2).listas[l.id].linhas[0].chave], [true, 1, 'A']); }
  /* (Codex #2539) a lista com uma linha de cada código vira uma só: a reserva, os pedidos e o bipe nas duas posições */
  g = galpao(); g.conta('A', 1, A, 5); g.conta('Z', 1, B, 5); { const a4 = path.join(g.dir, 'galpao-separacao.json'), S4 = SEP.criar({ arquivo: a4, estoque: g.e, ehDefeito: () => false }), l = S4.criarLista({ pedidos: [ped('P1', 'A', 3), ped('P2', 'Z', 2)], quem: 'x', agora: agora() }).lista; assert.strictEqual(l.linhas.length, 2);
    assert.ok(bipa(S4, l, 'A', A, 'envio-bipe-0020').ok); g.troca([1, 'Z']);
    assert.deepStrictEqual(S4.livres(['Z']).livres.Z.map((c) => c.endereco + ':' + c.livre).sort(), [B + ':3', A + ':2'].sort());
    for (const [i, s, e] of [[21, 'A', A], [22, 'Z', A], [23, 'A', B], [24, 'Z', B]]) { const b = bipa(S4, l, s, e, 'envio-bipe-00' + i); assert.ok(b.ok, b.erro); }
    const ln = readJson(a4).listas[l.id]; assert.deepStrictEqual([ln.linhas.length, ln.linhas[0].qtd, ln.linhas[0].por_pedido, ln.linhas[0].pegar.map((p) => p.endereco + ':' + p.pegou).sort(), ln.estado !== 'aberta', g.onde('Z')], [1, 5, { P1: 3, P2: 2 }, [A + ':3', B + ':2'].sort(), true, B + ':3 ' + A + ':2']);
    assert.deepStrictEqual(['P1', 'P2'].map((p) => SEP.separacaoDoPedido(a4, p, [], itens('Z', p === 'P1' ? 3 : 2), g.e.skuDeHoje).separado), [true, true]); }
  /* (Codex #2539) na mesma leva o Bling dá o código velho a outro produto: a lista de antes já ficou com o do primeiro, e as listas que não leem seguram a soltura */
  g = galpao(); g.conta('A', 1, A, 5); { const a6 = path.join(g.dir, 'galpao-separacao.json'), S6 = SEP.criar({ arquivo: a6, estoque: g.e, ehDefeito: () => false }), l = S6.criarLista({ pedidos: [ped('P1', 'A', 1)], quem: 'x', agora: agora() }).lista, bom = fs.readFileSync(a6, 'utf8');
    for (const ruim of ['{', '{"listas":[]}']) { fs.writeFileSync(a6, ruim); assert.strictEqual(g.troca([1, 'Z'], [2, 'A']).ok, false, ruim); } assert.strictEqual(g.e.skuDeHoje('A'), 'Z'); fs.writeFileSync(a6, bom);
    assert.ok(g.troca([1, 'Z'], [2, 'A']).ok); assert.deepStrictEqual([g.e.skuDeHoje('A'), readJson(a6).listas[l.id].linhas[0].chave], ['A', 'Z']); g.conta('A', 2, A, 7);
    assert.ok(bipa(S6, l, 'Z', A, 'envio-bipe-0040').ok); assert.deepStrictEqual([g.onde('Z'), g.onde('A')], [A + ':4', A + ':7']); }
  /* (Codex #2539) em cadeia na mesma leva: o 1 vira B e o B de antes (o 2) vira C — a lista que pedia o 2 pelo B passa pro C antes de o B ser do 1; sem ler as listas, o 1 espera */
  g = galpao(); g.conta('A', 1, A, 5); g.conta('B', 2, A, 7); { const a7 = path.join(g.dir, 'galpao-separacao.json'), S7 = SEP.criar({ arquivo: a7, estoque: g.e, ehDefeito: () => false }), l = S7.criarLista({ pedidos: [ped('P1', 'A', 1), ped('P2', 'B', 2)], quem: 'x', agora: agora() }).lista, bom = fs.readFileSync(a7, 'utf8');
    fs.writeFileSync(a7, '{'); g.troca([1, 'B'], [2, 'C']); assert.deepStrictEqual([g.onde('A'), g.onde('C'), g.e.skuDeHoje('B')], [A + ':5', A + ':7', 'C']); fs.writeFileSync(a7, bom); assert.ok(g.troca([1, 'B'], [2, 'C']).ok);
    assert.deepStrictEqual(S7.ver({ id: l.id }).lista.linhas.map((x) => x.sku + ':' + x.qtd).sort(), ['B:1', 'C:2']); assert.ok(bipa(S7, l, 'C', A, 'envio-bipe-0050').ok); assert.deepStrictEqual([g.onde('B'), g.onde('C')], [A + ':5', A + ':6']); }
  /* (Codex #2539) um pedido com os dois códigos, já todo pego: a fila desconta a soma, não o maior */
  { const a8 = path.join(tmp, 'dois.json'), em = new Date(hora).toISOString(), ln = (chave, q) => ({ chave, sku: chave, qtd: q, por_pedido: { P1: q }, pegar: [{ endereco: A, qtd: q, pegou: q, envios: [{ e: 'x' + chave, q, em }] }] }); writeJson(a8, { listas: { L: { estado: 'concluida', criada_em: em, pedidos: [{ id: 'P1' }], linhas: [ln('OLD', 2), ln('NEW', 3)] } } });
    const rec = () => ({ ok: true, recontagens: {}, desde: '2026-01-01T00:00:00.000Z' }); assert.deepStrictEqual([SEP.separadoDaFila(a8, 'NEW', ['P1'], rec, ['OLD']), SEP.separadoDaFila(a8, 'NEW', ['P1'], rec), SEP.separadoDaFila(a8, 'NEW', ['P1'], rec, ['OLD'])], [5, 3, 5]); }
  /* (Codex #2539) o peso que só está na tabela do catálogo (o detalhe do Bling): vale no código novo assim que a contagem passa, a planilha exportada antes não devolve o velho, e o cadastro
     que saiu desse código também anda; a contagem que não grava deixa a tabela como estava */
  g = galpao(); g.conta('OLD', 1, A, 10); { const CAT = require('../lib/galpao-catalogo'), GP = require('../lib/galpao-pesos'), kg = (s) => GP.kgDaPeca(GP.lerArquivo(g.dir).skus[s], 1), det = (id, codigo, kgs) => ({ id, codigo, nome: 'x', formato: 'S', pesoBruto: kgs }), t0 = hora, arqT = path.join(g.dir, CAT.ARQUIVO);
    assert.ok(CAT.doDetalhe(g.dir, [det(1, 'OLD', 50), det(2, 'NEW', 7)], t0).ok); assert.strictEqual(kg('OLD'), 50); const antes = fs.readFileSync(arqT, 'utf8'), ren = fs.renameSync; let uma = true;
    fs.renameSync = (a, b2) => { if (uma && path.basename(b2) === 'galpao-estoque.json') { uma = false; throw new Error('disco cheio'); } return ren(a, b2); }; try { assert.strictEqual(g.troca([1, 'NEW'], [2, 'NOVISSIMO']).pendentes.length, 1); } finally { fs.renameSync = ren; } assert.deepStrictEqual([fs.readFileSync(arqT, 'utf8') === antes, kg('OLD')], [true, 50]);
    assert.strictEqual(g.troca([1, 'NEW'], [2, 'NOVISSIMO']).trocados.length, 1); assert.deepStrictEqual([kg('NEW'), g.onde('NEW')], [50, A + ':10']);
    CAT.importar(g.dir, [['ID', 'Código', 'Descrição'], ['1', 'OLD', 'x']], { quando: t0 + 1 }); assert.strictEqual(kg('NEW'), 50); assert.ok(CAT.doDetalhe(g.dir, [det(1, 'OLD', 60)], t0 + 2).ok); assert.strictEqual(kg('NEW'), 60, 'o detalhe pedido antes da troca, gravado depois: o peso entra, o código velho não'); fs.writeFileSync(arqT, '{'); assert.deepStrictEqual([/não consegui ler/.test(g.troca([1, 'OUTRO']).pendentes[0].motivo), g.onde('NEW')], [true, A + ':10']); }
  /* (Codex #2539) o código velho contado pra OUTRO produto antes de a lista do Bling chegar: as listas passam antes; sem elas, a contagem não entra */
  g = galpao(); g.conta('OLD', 1, A, 5); { const a9 = path.join(g.dir, 'galpao-separacao.json'), S9 = SEP.criar({ arquivo: a9, estoque: g.e, ehDefeito: () => false }), l = S9.criarLista({ pedidos: [ped('P1', 'OLD', 2)], quem: 'x', agora: agora() }).lista, bom = fs.readFileSync(a9, 'utf8'), de2 = () => g.e.definir({ endereco: A, sku: 'OLD', qtd: 9, quem: 'x', agora: agora(), produto: { id: 2, nome: 'outro' } });
    assert.ok(g.troca([1, 'NEW']).ok); fs.writeFileSync(a9, '{'); assert.deepStrictEqual([de2().ok, g.e.skuDeHoje('OLD'), g.onde('NEW')], [false, 'NEW', A + ':5']); fs.writeFileSync(a9, bom); assert.ok(de2().ok);
    assert.deepStrictEqual([readJson(a9).listas[l.id].linhas[0].chave, g.onde('OLD')], ['NEW', A + ':9']); assert.ok(bipa(S9, l, 'NEW', A, 'envio-bipe-0060').ok); assert.deepStrictEqual([g.onde('NEW'), g.onde('OLD')], [A + ':4', A + ':9']); }
  /* (Codex #2539) o histórico de cada um: o código velho dado depois a outro produto não leva o que o 1º fez, nem na tela nem nos relatórios; em cadeia também */
  g = galpao(); g.conta('OLD', 1, A, 5); g.troca([1, 'NEW']); g.troca([1, 'NEW'], [2, 'OLD']); g.conta('OLD', 2, B, 9);
  { const de = (s) => g.e.historico({ sku: s }).linhas.map((l) => l.tipo + ':' + l.celulas[0].depois), rel = () => g.e.lancamentosDesde({ tipos: ['contagem'] }).linhas.map((l) => l.chave + ':' + l.celulas[0].depois);
    assert.deepStrictEqual([de('NEW'), de('OLD'), rel()], [['sku:5', 'contagem:5'], ['contagem:9'], ['NEW:5', 'OLD:9']]);
    g.troca([1, 'MAIS'], [2, 'NEW']); assert.deepStrictEqual([de('MAIS'), de('NEW'), rel()], [['sku:5', 'sku:5', 'contagem:5'], ['sku:9', 'contagem:9'], ['MAIS:5', 'NEW:9']]);
    /* a linha da troca que não gravou: o código velho ainda ativo diz */
    const hq = fs.readdirSync(g.dir).find((x) => /historico/.test(x)), p = path.join(g.dir, hq); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split('\n').filter((x) => !/"tipo":"sku"/.test(x)).join('\n')); assert.deepStrictEqual(rel(), ['NEW:5', 'NEW:9']); }
  /* (Codex #2539) o que está ao lado com o código novo é de OUTRO produto: o deste entra no lugar, e o do outro vai pro código em que ele está */
  { const cena = () => { g = galpao(); g.conta('OLD', 1, A, 10); writeJson(path.join(g.dir, 'galpao-pesos.json'), { skus: { OLD: { id: '1', bruto: 50 }, NEW: { id: '2', bruto: 7 } } }); writeJson(path.join(g.dir, 'produto-peso-medida.json'), { skus: { OLD: { id: '1', kg: 50 }, NEW: { id: '2', kg: 7 } } }); };
    const lado = (n) => { const s = readJson(path.join(g.dir, n)).skus; return Object.keys(s).sort().map((k) => k + ':' + s[k].id); }; cena(); assert.strictEqual(g.troca([1, 'NEW'], [2, 'OTHER']).trocados.length, 1);
    for (const n of ['galpao-pesos.json', 'produto-peso-medida.json']) assert.deepStrictEqual(lado(n), ['NEW:1', 'OTHER:2'], n);
    cena(); r = g.troca([1, 'NEW']); assert.deepStrictEqual([/produto-peso-medida.json com o código NEW é de outro/.test(r.pendentes[0].motivo), g.onde('OLD'), lado('galpao-pesos.json')], [true, A + ':10', ['NEW:2', 'OLD:1']], 'sem saber onde o outro está: o informado pela equipe segura');
    fs.unlinkSync(path.join(g.dir, 'produto-peso-medida.json')); assert.strictEqual(g.troca([1, 'NEW']).trocados.length, 1); assert.deepStrictEqual(lado('galpao-pesos.json'), ['NEW:1']);
    g = galpao(); g.conta('OLD', 1, A, 10); writeJson(path.join(g.dir, 'galpao-pesos.json'), { skus: { OLD: { id: '9', bruto: 5 } } }); g.troca([1, 'NEW']); assert.deepStrictEqual(lado('galpao-pesos.json'), ['OLD:9'], 'o do código velho que já é de outro não vai junto'); }
  /* a mesma posição nas duas linhas: as peças e o que já foi pego somam */
  { const a5 = path.join(tmp, 'mesma.json'), p = (chave, qtd, pid) => ({ chave, sku: chave, descricao: '', ean: '', qtd, sem_posicao: 1, por_pedido: { [pid]: qtd + 1 }, pegar: [{ endereco: A, qtd, pegou: 1, falta: 0, envios: [{ e: 'e' + pid, q: 1 }] }] });
    g = galpao(); g.conta('A', 1, A, 9); g.troca([1, 'Z']); writeJson(a5, { listas: { L: { id: 'L', estado: 'aberta', criada_em: new Date(hora).toISOString(), pedidos: [{ id: 'P1' }, { id: 'P2' }], linhas: [p('A', 2, 'P1'), p('Z', 3, 'P2')] } }, recontar: {} });
    const S5 = SEP.criar({ arquivo: a5, estoque: g.e, ehDefeito: () => false }); assert.deepStrictEqual(S5.livres(['Z']).livres.Z.map((c) => c.livre), [6]); assert.ok(S5.bipar({ id: 'L', sku: 'Z', endereco: A, qtd: 3, quem: 'x', envio: 'envio-bipe-0030', agora: agora() }).ok);
    const ln = readJson(a5).listas.L.linhas; assert.deepStrictEqual([ln.length, ln[0].qtd, ln[0].sem_posicao, ln[0].pegar.length, ln[0].pegar[0].qtd, ln[0].pegar[0].pegou, ln[0].pegar[0].envios.length], [1, 5, 2, 1, 5, 5, 3]); }
  /* o "não tem aqui" de antes da troca continua valendo */
  g = galpao(); g.conta('A', 1, A, 5); { const S3 = SEP.criar({ arquivo: path.join(g.dir, 'galpao-separacao.json'), estoque: g.e, ehDefeito: () => false }), l = S3.criarLista({ pedidos: [ped('P1', 'A', 1)], quem: 'x', agora: agora() }).lista;
    const nt = S3.naoTem({ id: l.id, sku: 'A', endereco: A, posicao: A, quem: 'x', agora: agora() }); assert.ok(nt.ok, nt.erro); g.troca([1, 'Z']); assert.deepStrictEqual([S3.livres(['Z']).livres.Z, S3.recontarAbertos().itens.map((x) => x.sku)], [[], ['Z']]); }

  /* 8. pelo relógio de produção: a lista dos alterados do Bling troca a contagem e o índice da busca, sem chamada a mais por quem não mudou; e a 1ª passada volta pra pegar os de antes */
  g = galpao(); const IDX = path.join(g.dir, 'idx.json'), b = { produtos: [], pedidos: [] }, prod = (id, codigo, mais) => Object.assign({ id, codigo, nome: 'Lixa ' + codigo, gtin: '', formato: 'S', situacao: 'A' }, mais);
  const blingGet = async (u) => { b.pedidos.push(u); const id = /^\/produtos\/(\d+)$/.exec(u); if (id) return { ok: true, data: { data: b.produtos.find((x) => String(x.id) === id[1]) } }; return { ok: true, data: { data: /dataAlteracaoInicial/.test(u) ? b.produtos.map((x) => ({ id: x.id, codigo: x.codigo, nome: x.nome, situacao: 'A' })) : [] } }; };
  const lerIndiceEan = () => readJson(IDX, {}), P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: g.dir } });
  PN.registrar('girassol', { blingGet, lerIndiceEan, salvarNoIndiceEan: P.salvarNoIndiceEan, produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, CACHE_DIR: g.dir, agora: () => hora, dorme: async () => {} });
  b.produtos = [prod(100, VELHO), prod(101, 'COM-EAN', { gtin: '7908840105165' }), prod(102, 'IGUAL')]; writeJson(IDX, { 'sku:X': { sku: 'X', id: 9 } }); await PN.tocar('girassol'); g.conta(VELHO, 100, A, 140);
  writeJson(path.join(g.dir, PN.ARQUIVO), { desde: '2026-12-29', pagina: 1, comecou: new Date(hora).toISOString(), falhas: {} });
  b.produtos[0].codigo = NOVO; b.produtos[1].codigo = 'COM-EAN-2'; b.produtos = JSON.parse(JSON.stringify(b.produtos)); b.pedidos.length = 0;
  r = await PN.tocar('girassol');
  assert.deepStrictEqual([r.trocas, g.onde(NOVO), Object.keys(lerIndiceEan()).sort(), lerIndiceEan()['7908840105165'].sku], [{ trocados: [{ de: VELHO, para: NOVO }], pendentes: [] }, A + ':140', ['7908840105165', 'sku:' + NOVO, 'sku:IGUAL', 'sku:X'], 'COM-EAN-2']);
  assert.ok(b.pedidos.some((u) => u.includes('dataAlteracaoInicial=2026-12-23')), 'volta 7 dias uma vez'); assert.deepStrictEqual(b.pedidos.filter((u) => /\/\d+$/.test(u)).sort(), ['/produtos/100', '/produtos/101']);
  b.pedidos.length = 0; r = await PN.tocar('girassol'); assert.deepStrictEqual([r.trocas, b.pedidos.length, b.pedidos[1].includes('2026-12-29'), PN.estado('girassol').trocas.trocados.length], [undefined, 2, true, 1]);
  /* (Codex #2539) o índice que não gravou o código novo: diz, o ponto não anda, e a próxima grava */
  { const p0 = fs.readFileSync(path.join(g.dir, PN.ARQUIVO), 'utf8'), dep = { blingGet, lerIndiceEan, produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, CACHE_DIR: g.dir, agora: () => hora, dorme: async () => {} };
    b.produtos = JSON.parse(JSON.stringify(b.produtos)); b.produtos[2].codigo = 'IGUAL-2'; hora += 3 * 86400000; PN.registrar('girassol', Object.assign({}, dep, { salvarNoIndiceEan: () => {} })); r = await PN.tocar('girassol');
    assert.deepStrictEqual([r.ok, /não consegui gravar o índice/.test(r.erro), fs.readFileSync(path.join(g.dir, PN.ARQUIVO), 'utf8')], [false, true, p0]);
    PN.registrar('girassol', Object.assign({}, dep, { salvarNoIndiceEan: P.salvarNoIndiceEan })); assert.deepStrictEqual([(await PN.tocar('girassol')).ok, lerIndiceEan()['sku:IGUAL-2'].id], [true, 102]); }
  /* (Codex #2539) o código e o EAN trocados juntos: a etiqueta velha da caixa segue achando o produto, com o código de hoje — um nome só na busca, e a volta ao código de antes é percebida */
  { const so = JSON.parse(JSON.stringify(b.produtos)); b.produtos = JSON.parse(JSON.stringify(so)); Object.assign(b.produtos[1], { codigo: 'EAN-2', gtin: '7898680308751' }); await PN.tocar('girassol');
    const doId = () => Object.entries(lerIndiceEan()).filter(([, x]) => String(x.id) === '101').map(([k, x]) => [k, x.sku]).sort(); assert.deepStrictEqual(doId(), [['7898680308751', 'EAN-2'], ['7908840105165', 'EAN-2']]);
    b.produtos = JSON.parse(JSON.stringify(b.produtos)); b.produtos[1].codigo = 'COM-EAN-2'; await PN.tocar('girassol'); assert.deepStrictEqual(doId(), [['7898680308751', 'COM-EAN-2'], ['7908840105165', 'COM-EAN-2']]); }
  /* (Codex #2539) o detalhe do trocado que não veio 3 vezes: segue anotado (o id já está no índice, com o código velho) e entra no outro dia, mesmo fora da lista */
  { let mudo = true; const semDet = async (u) => (mudo && u === '/produtos/102' ? { ok: false, status: 500 } : blingGet(u)), P2 = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet: semDet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: g.dir } });
    PN.registrar('girassol', { blingGet: semDet, lerIndiceEan, salvarNoIndiceEan: P2.salvarNoIndiceEan, produtoDetalhe: P2.produtoDetalhe, esquecerDetalhe: P2.esquecerDetalhe, CACHE_DIR: g.dir, agora: () => hora, dorme: async () => {} });
    b.produtos = JSON.parse(JSON.stringify(b.produtos)); b.produtos[2].codigo = 'IGUAL-3'; for (let i = 0; i < 4; i++) await PN.tocar('girassol'); assert.ok(lerIndiceEan()['sku:IGUAL-2']);
    const so = b.produtos; b.produtos = []; mudo = false; hora += 86400000 + 1; const um = so[2]; b.produtos = { map: () => [], find: () => um }; await PN.tocar('girassol'); b.produtos = so;
    assert.deepStrictEqual([!!lerIndiceEan()['sku:IGUAL-3'], !!lerIndiceEan()['sku:IGUAL-2'], readJson(path.join(g.dir, PN.ARQUIVO)).falhas], [true, false, {}]); }
  /* (Codex #2539) a troca que não pôde ser feita fica anotada: consertado o motivo muitos dias depois, com o produto já fora da lista dos alterados, a contagem passa — e o motivo igual é dito uma vez só */
  { const nc = path.join(g.dir, 'produto-nao-coube.json'), guardado = () => readJson(path.join(g.dir, PN.ARQUIVO)).presas, so = b.produtos, avisos = [], w = console.warn; writeJson(nc, { skus: {} }); fs.writeFileSync(nc, '{'); console.warn = (m) => avisos.push(String(m));
    try { b.produtos = JSON.parse(JSON.stringify(so)); b.produtos[0].codigo = 'LX-3'; r = await PN.tocar('girassol'); assert.deepStrictEqual([r.ok, r.trocas.pendentes.map((x) => [x.id, x.de, x.para]), guardado()], [true, [['100', NOVO.toUpperCase(), 'LX-3']], { 100: 'LX-3' }]);
      const cheia = b.produtos; b.produtos = { map: () => [], find: (f) => cheia.find(f) }; for (let i = 0; i < 3; i++) { hora += 5 * 86400000; r = await PN.tocar('girassol'); assert.deepStrictEqual([r.ok, r.trocas.pendentes.length, guardado()], [true, 1, { 100: 'LX-3' }]); }
      assert.strictEqual(avisos.filter((m) => /não passou/.test(m)).length, 1); fs.unlinkSync(nc);
      r = await PN.tocar('girassol'); assert.deepStrictEqual([r.trocas, g.onde('LX-3'), guardado()], [{ trocados: [{ de: NOVO, para: 'LX-3' }], pendentes: [] }, A + ':140', {}]); assert.strictEqual((await PN.tocar('girassol')).trocas, undefined);
      /* presa, e o Bling desfaz a troca (a lista diz o código de agora): sai da fila, e o conserto não troca mais nada */
      fs.writeFileSync(nc, '{'); b.produtos = JSON.parse(JSON.stringify(cheia)); b.produtos[0].codigo = 'LX-4'; await PN.tocar('girassol'); assert.deepStrictEqual(guardado(), { 100: 'LX-4' }); b.produtos = JSON.parse(JSON.stringify(cheia)); r = await PN.tocar('girassol'); assert.deepStrictEqual([r.trocas, guardado()], [undefined, {}]);
    } finally { console.warn = w; if (fs.existsSync(nc)) fs.unlinkSync(nc); } }
  /* a contagem que não lê: a passada diz, e o ponto não anda */
  { const e = path.join(g.dir, 'galpao-estoque.json'), t = fs.readFileSync(e), p0 = fs.readFileSync(path.join(g.dir, PN.ARQUIVO), 'utf8'); fs.writeFileSync(e, '{'); hora += 3 * 86400000; r = await PN.tocar('girassol'); assert.deepStrictEqual([r.ok, /contagem do galpão/.test(r.erro), fs.readFileSync(path.join(g.dir, PN.ARQUIVO), 'utf8')], [false, true, p0]); fs.writeFileSync(e, t); }
  console.log = log; console.log('ok — o SKU trocado no Bling: a contagem, a separação, o histórico e o que é guardado ao lado acompanham pelo id; quando não dá pra saber, nada muda e o motivo é dito');
})().catch((e) => { console.log = log; console.warn = warn; console.error(e); process.exit(1); });
