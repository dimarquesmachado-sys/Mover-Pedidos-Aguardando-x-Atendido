'use strict';
/* 29/12 — O PRODUTO NOVO DO BLING ENTRA SOZINHO NA BUSCA POR NOME (lib/checkout/produtos-novos-indice). O dono: "tem como forçar pra integrar
   no WMS, pra já aparecer agora pros estoquistas?". Com as peças de produção (a busca, o índice e o relógio) e o Bling falso: cadastrou no
   Bling, uma passada depois o nome acha; quem já estava não é lido de novo; o Bling que falha não perde ninguém. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const PN = require('../lib/checkout/produtos-novos-indice');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'produtos-novos-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
let hora = Date.parse('2026-12-29T20:20:00Z');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson = (f, v) => { fs.writeFileSync(f, JSON.stringify(v)); return true; };

function montar(nome) {
  const dir = path.join(tmp, nome); fs.mkdirSync(dir);
  const IDX = path.join(dir, 'idx.json');
  const b = { produtos: [], alterados: null, pedidos: [], falha: null, semDetalhe: new Set() };
  const blingGet = async (u) => {
    b.pedidos.push(u);
    const q = new URL('http://b' + u), id = /^\/produtos\/(\d+)$/.exec(q.pathname);
    if (id) { const p = b.produtos.find((x) => String(x.id) === id[1]); return p && !b.semDetalhe.has(p.id) ? { ok: true, data: { data: p } } : { ok: false, status: 500 }; }
    if (b.falha) { const f = b.falha(u); if (f) return f; }
    if (q.searchParams.get('codigo')) return { ok: true, data: { data: b.produtos.filter((x) => x.codigo === q.searchParams.get('codigo')) } };
    const lista = q.searchParams.get('dataAlteracaoInicial') ? (b.alterados || []) : b.produtos, pg = Number(q.searchParams.get('pagina'));
    return { ok: true, data: { data: lista.slice((pg - 1) * 100, pg * 100).map((x) => ({ id: x.id, codigo: x.codigo, nome: x.nome, formato: x.formato, situacao: x.situacao })) } };   /* (a lista não traz o EAN) */
  };
  const lerIndiceEan = () => readJson(IDX, {});
  const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: dir } });
  const deps = { blingGet, lerIndiceEan, salvarNoIndiceEan: P.salvarNoIndiceEan, produtoDetalhe: P.produtoDetalhe, CACHE_DIR: dir };
  return { b, P, deps, dir, idx: lerIndiceEan, gravar: (v) => writeJson(IDX, v) };
}
const prod = (id, codigo, nome, mais) => Object.assign({ id, codigo, nome, gtin: '', formato: 'S', situacao: 'A' }, mais);
const detalhes = (b) => b.pedidos.filter((u) => /^\/produtos\/\d+$/.test(u)).length;

(async () => {
  /* 1. pelas rotas de produção: cadastrou → a busca por nome não acha → uma passada → acha (com o EAN) */
  const M = montar('girassol');
  M.gravar({ 'sku:VELHO': { sku: 'VELHO', nome: 'Produto velho', id: 1, kit: false, img: 'x' } });
  const res = () => ({}), json = (r, st, c) => { r.c = c; };
  const rota = require('../lib/checkout/rotas-catalogo').criar({ prefixo: require('../lib/checkout/config-empresa').prefixoDe('girassol'), empresa: 'girassol', json, ehAdmin: () => true, skuEanCache: () => ({}), getPossiveisGtins: M.P.getPossiveisGtins,
    primeiraImagem: M.P.primeiraImagem, locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({ fim: 'x' }), ...M.deps });
  assert.ok(PN.estado('girassol'), 'a busca registra a empresa sozinha');
  /* as três montagens passam a pasta da empresa e o id que o agendador usa */
  for (const [arq, emp] of [['girassol-backup-offline/gbo-app.js', 'girassol'], ['good-checkout-offline/index.js', 'good'], ['amb-checkout-offline/index.js', 'amb']]) {
    const t = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8'), i = t.indexOf("checkout/rotas-catalogo').criar({"), c = t.slice(i, t.indexOf('});', i)), j = t.indexOf("checkout/agendador').criarAgendador({");
    assert.ok(i > 0 && j > 0 && /\bCACHE_DIR\b/.test(c) && c.includes("empresa: '" + emp + "'") && t.slice(j, j + 200).includes("empresa: '" + emp + "'"), arq);
  }
  const pede = async (c) => { const r = res(), u = new URL('http://h' + require('../lib/checkout/config-empresa').prefixoDe('girassol') + c); await rota({ headers: {} }, r, u, 'GET'); return r.c; };
  M.b.produtos = [prod(3, 'NOVO-1', 'Furadeira Azul', { gtin: '7908840144843' }), prod(2, 'KIT-9', 'Kit Furadeira', { formato: 'E' }), prod(1, 'VELHO', 'Produto velho')];
  assert.strictEqual((await pede('/buscar-produto-nome?q=furadeira')).itens.length, 0, 'antes da passada, o nome não acha');
  PN.registrar('girassol', Object.assign({ dorme: async () => {}, agora: () => hora }, M.deps));
  const r1 = await PN.tocar('girassol');
  assert.deepStrictEqual([r1.ok, r1.novos, r1.faltam], [true, ['NOVO-1', 'KIT-9'], false]);
  const achou = (await pede('/buscar-produto-nome?q=furadeira')).itens;
  assert.deepStrictEqual(achou.map((x) => [x.sku, x.ean]), [['NOVO-1', '7908840144843']], 'o nome acha o produto novo, com o EAN; o kit entra marcado e não aparece');
  assert.strictEqual(M.idx()['sku:VELHO'].img, 'x', 'quem já estava não é tocado');
  assert.deepStrictEqual((await pede('/indexar-status')).produtos_novos, { rodando: false, em: new Date(hora).toISOString(), novos_total: 2, ultimo: { em: new Date(hora).toISOString(), novos: ['NOVO-1', 'KIT-9'] }, erro: null });

  /* 2. nada de novo: duas chamadas, nenhum detalhe; os alterados desde a véspera */
  M.b.pedidos.length = 0;
  assert.deepStrictEqual((await PN.tocar('girassol')).novos, []);
  assert.deepStrictEqual(M.b.pedidos, ['/produtos?pagina=1&limite=100', '/produtos?pagina=1&limite=100&criterio=5&dataAlteracaoInicial=' + encodeURIComponent('2026-12-28 00:00:00')]);

  /* 3. inativo, excluído e sem código não entram */
  M.b.produtos.unshift(prod(4, 'INAT', 'Furadeira i', { situacao: 'I' }), prod(5, 'EXC', 'Furadeira e', { situacao: 'E' }), prod(6, '', 'Furadeira s'));
  assert.deepStrictEqual((await PN.tocar('girassol')).novos, []);

  /* 4. o que só veio na lista dos alterados também entra */
  M.b.alterados = [prod(7, 'ALT-1', 'Serra')]; M.b.produtos.push(M.b.alterados[0]); M.b.produtos = Array.from({ length: 100 }, () => M.b.produtos[5]).concat(M.b.produtos);
  assert.deepStrictEqual((await PN.tocar('girassol')).novos, ['ALT-1']);

  /* 5. o Bling que falha (ou responde sem a lista) não é "acabou": o ponto não anda, e na volta ninguém se perdeu */
  const N = montar('good'), arqN = path.join(N.dir, PN.ARQUIVO);
  PN.registrar('good', Object.assign({ dorme: async () => {}, agora: () => hora }, N.deps));
  N.gravar({});
  { const r = await PN.tocar('good'); assert.deepStrictEqual([r.ok, /índice do catálogo está vazio/.test(r.erro), N.b.pedidos.length, Object.keys(N.idx()).length], [false, true, 0, 0], 'índice vazio: nada é lido nem gravado'); }
  N.gravar({ 'sku:A': { sku: 'A', id: 1, nome: 'a' } });
  N.b.alterados = Array.from({ length: 150 }, (_, i) => prod(1000 + i, 'P' + i, 'Item ' + i)); N.b.produtos = N.b.alterados.slice(149);
  for (const ruim of [{ ok: false, status: 429 }, { ok: true, data: null }]) {
    N.b.falha = (u) => (/dataAlteracaoInicial/.test(u) ? ruim : null);
    const r = await PN.tocar('good');
    assert.ok(r.ok === false && /Bling/.test(r.erro) && PN.estado('good').erro, 'a falha é dita');
    assert.strictEqual(fs.existsSync(arqN), false, 'o ponto não anda com a lista que não veio');
  }
  N.b.falha = null;
  N.b.produtos = N.b.alterados.slice();
  let voltas = 0, r5; do { const antes = detalhes(N.b); r5 = await PN.tocar('good'); voltas++; assert.ok(r5.ok && detalhes(N.b) - antes <= PN.MAX_DETALHES, 'teto por passada'); } while (r5.faltam && voltas < 20);
  assert.deepStrictEqual([Object.keys(N.idx()).length, voltas > 1, PN.estado('good').erro], [151, true, null], 'os 150 entram, em partes');

  /* 6. mais páginas do que cabem numa passada: a seguinte continua de onde parou; terminou, volta a olhar desde a véspera de quando começou */
  const G = montar('amb'), arqG = path.join(G.dir, PN.ARQUIVO);
  PN.registrar('amb', Object.assign({ dorme: async () => {}, agora: () => hora }, G.deps));
  G.gravar(Object.fromEntries(Array.from({ length: 700 }, (_, i) => ['sku:Q' + i, { sku: 'Q' + i, id: 5000 + i, nome: 'q' }])));
  G.b.alterados = Array.from({ length: 700 }, (_, i) => prod(5000 + i, 'Q' + i, 'q')); G.b.alterados.push(prod(9999, 'ULTIMO', 'Lixadeira')); G.b.produtos = G.b.alterados.slice(700);
  G.b.produtos = [prod(5000, 'Q0', 'q')]; G.b.produtos[0].id = 5000;
  assert.strictEqual((await PN.tocar('amb')).faltam, true);
  assert.deepStrictEqual([readJson(arqG).pagina, readJson(arqG).desde], [6, '2026-12-22'], 'a 1ª vez olha uma semana');
  hora += 3 * 86400000;
  G.b.produtos.push(G.b.alterados[700]); G.b.falha = (u) => (/pagina=1&limite=100$/.test(u) ? { ok: true, data: { data: [] } } : null);
  assert.deepStrictEqual((await PN.tocar('amb')).novos, ['ULTIMO']);
  assert.deepStrictEqual([readJson(arqG).pagina, readJson(arqG).desde], [1, '2026-12-28'], 'desde a véspera de quando a leitura COMEÇOU, não de quando acabou');

  /* 7. o detalhe que não vem: tenta 3 vezes, depois espera um dia — e não prende quem vem atrás */
  G.b.falha = null; G.b.alterados = []; G.b.produtos = [prod(20, 'RUIM', 'Ruim'), prod(21, 'BOM', 'Bom')]; G.b.semDetalhe.add(20);
  assert.deepStrictEqual([(await PN.tocar('amb')).novos, (await PN.tocar('amb')).novos, (await PN.tocar('amb')).novos], [[], [], ['BOM']]);
  const d7 = detalhes(G.b); await PN.tocar('amb'); assert.strictEqual(detalhes(G.b), d7, 'não insiste no mesmo dia');
  /* (Codex #2514) saiu da lista (o ponto andou) e o serviço reiniciou: continua anotado, um pedido por dia, e entra quando o Bling voltar */
  const religa = () => PN.registrar('amb', Object.assign({ dorme: async () => {}, agora: () => hora }, G.deps));
  assert.deepStrictEqual(Object.keys(readJson(arqG).falhas), ['20']);
  const lista7 = G.b.produtos; G.b.produtos = []; const some = (u) => (/^\/produtos\?/.test(u) ? { ok: true, data: { data: [] } } : null); G.b.falha = some;
  religa(); hora += 86400000 + 1; await PN.tocar('amb'); await PN.tocar('amb');
  const antes7 = G.b.pedidos.filter((u) => u === '/produtos/20').length; await PN.tocar('amb');
  assert.strictEqual(G.b.pedidos.filter((u) => u === '/produtos/20').length, antes7, 'um pedido por dia');
  G.b.produtos = lista7; G.b.semDetalhe.clear(); religa(); hora += 86400000 + 1;
  assert.deepStrictEqual([(await PN.tocar('amb')).novos, Object.keys(readJson(arqG).falhas)], [['RUIM'], []], 'no dia em que o Bling responde, entra — sem a lista trazer');
  /* (Codex #2514) o anotado que respondeu com o disco cheio: segue anotado, e entra quando o disco voltar — sem a lista trazer */
  { G.b.falha = null; G.b.produtos = [prod(24, 'FILA', 'Fila')]; G.b.semDetalhe.add(24); for (let i = 0; i < 3; i++) await PN.tocar('amb');
    G.b.falha = some; G.b.semDetalhe.delete(24); hora += 86400000 + 1;
    PN.registrar('amb', Object.assign({ dorme: async () => {}, agora: () => hora }, G.deps, { salvarNoIndiceEan: (d) => { if (!G.cheio) return G.deps.salvarNoIndiceEan(d); } }));
    G.cheio = true; assert.strictEqual((await PN.tocar('amb')).ok, false);
    G.cheio = false; assert.deepStrictEqual([(await PN.tocar('amb')).novos, readJson(arqG).falhas], [['FILA'], {}]); religa(); }
  /* o que foi apagado do Bling não é pedido pra sempre */
  G.b.falha = null; G.b.produtos = [prod(22, 'SUMIU', 'Sumiu')]; G.b.semDetalhe.add(22); for (let i = 0; i < 3; i++) await PN.tocar('amb');
  G.b.falha = some; for (let i = 0; i < 12; i++) { hora += 86400000 + 1; await PN.tocar('amb'); }
  assert.deepStrictEqual(readJson(arqG).falhas, {}, 'dez dias sem resposta: larga');
  G.b.falha = null; G.b.produtos = [];

  /* a gravação do índice que falha (disco cheio) é dita, o ponto não anda, e na passada seguinte o produto entra */
  { const ponto = fs.readFileSync(arqG, 'utf8'), novo8 = prod(23, 'CHEIO', 'Cheio'); G.b.produtos = [novo8]; hora += 86400000 * 2;
    PN.registrar('amb', Object.assign({ dorme: async () => {}, agora: () => hora }, G.deps, { salvarNoIndiceEan: () => {} }));
    const r8 = await PN.tocar('amb');
    assert.deepStrictEqual([r8.ok, r8.novos, /não consegui gravar/.test(r8.erro), fs.readFileSync(arqG, 'utf8')], [false, [], true, ponto]);
    religa(); assert.deepStrictEqual((await PN.tocar('amb')).novos, ['CHEIO']); }

  /* (Codex #2514) a variação com o nome só do atributo é achada pelo nome do produto; o nome já inteiro fica; o pai que o Bling não devolve não a perde */
  { const pai = (id, nome) => prod(id, 'PAI-' + id, nome, { formato: 'V' }), filho = (id, nome, p) => prod(id, 'V' + id, nome, { variacao: { nome: 'x', produtoPai: { id: p } } });
    G.b.produtos = [filho(31, 'GRÃO:g100', 30), filho(32, 'Lixas Disco Grão Liso 125mm GRÃO:g80', 30), pai(30, 'Lixas Disco Grão Liso 125mm')];
    await PN.tocar('amb');
    assert.deepStrictEqual([G.idx()['sku:V31'].nome, G.idx()['sku:V32'].nome], ['Lixas Disco Grão Liso 125mm GRÃO:g100', 'Lixas Disco Grão Liso 125mm GRÃO:g80']);
    G.b.produtos = [filho(41, 'COR:AZUL', 40)];
    assert.deepStrictEqual([(await PN.tocar('amb')).novos, (await PN.tocar('amb')).novos, (await PN.tocar('amb')).novos, G.idx()['sku:V41'].nome], [[], [], ['V41'], 'COR:AZUL']); }

  /* 8. uma passada por vez; empresa sem registro não faz nada; o agendador toca a dele */
  const dois = await Promise.all([PN.tocar('amb'), PN.tocar('amb')]);
  assert.deepStrictEqual([!!dois[0], dois[1], await PN.tocar('nenhuma'), PN.estado('nenhuma')], [true, null, null, null]);
  assert.throws(() => PN.registrar('x', { blingGet: 1 }), /falta lerIndiceEan/);
  const nada = async () => {}, ints = [];
  require('../lib/checkout/agendador').criarAgendador({ empresa: 'girassol', mlSyncFees: nada, custoSync: nada, custoDiario: nada, varrerCancelados: nada, mlBillingSync: nada, vendasSync: nada, rodarCiclo: nada, log: () => {},
    plano: { motor: { tocar: nada }, criarPlano: () => null, existe: () => false }, setTimeout: () => 0, setInterval: (fn, ms) => { ints.push({ fn, ms }); return 0; } })();
  const M2 = PN.estado('girassol').em; hora += 60000;
  await ints.find((x) => x.ms === 600000).fn();
  assert.notStrictEqual(PN.estado('girassol').em, M2, 'o agendador da Girassol toca a da Girassol');
  console.log = log; console.warn = warn;
  console.log('ok — o produto novo do Bling entra sozinho na busca por nome, em até 10 minutos, sem reler quem já estava');
})().catch((e) => { console.log = log; console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
