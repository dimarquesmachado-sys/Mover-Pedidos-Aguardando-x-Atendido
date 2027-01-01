'use strict';
/* scripts/teste-galpao-guardar-triagem.js — 📥 O GUARDAR OBEDECE A TRIAGEM (22/12/2026 — auditoria do Codex de 14/12, A001: "Uma
   devolução entra no estoque bom antes de comprovar a chegada e a triagem"). O dono: "tb tem q dizer se um produto defeito vai ser
   guardado numa posição onde seja de Defeitos tb … Pra nao misturar com produto bom" e "Sistema quem dita regra o máximo possivel.
   Evita erro do estoquista". O código de produção:
   A. lib/galpao-triagem-devolucao › criar — a pergunta ao serviço de Devoluções (a chave no cabeçalho, nunca no erro), o formato
      combinado, a resposta boa guardada uns segundos, e "não sei" (sem resposta, prazo, HTTP de erro, fora do combinado) que nunca
      vira "sem triagem";
   B. › conferirGuarda — a regra: boas → posição boa, defeito → área de defeito, nunca mais do que a triagem recebeu, a estornada
      sem retorno não tem peça, a nota sem triagem só entra em posição boa pelo admin;
   C. a rota POST /guardar-posicao (lib/checkout/rotas-galpao-entradas) nas duas empresas do galpão: o caso do parecer (3 peças, 2
      boas e 1 com defeito), a recusa que NÃO guarda nada, a nota de compra que não pergunta nada, o serviço sem as variáveis. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-guardar-triagem-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const TD = require('../lib/galpao-triagem-devolucao');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const GEst = require('../lib/galpao-estoque');
const CHAVE = 'chave-de-teste-do-devolucoes-0123456789';
const IT = (sku, boas, defeito, indefinido, sem) => ({ sku, boas: boas || 0, defeito: defeito || 0, indefinido: indefinido || 0, sem_chegada: sem || 0 });

(async () => {
  /* ═══ A — a pergunta ao Devoluções ═══ */
  const idas = [];
  const rede = (resp) => async (u, o) => { idas.push([u, o]); const r = typeof resp === 'function' ? await resp() : resp; return { status: r.st == null ? 200 : r.st, json: async () => { if (r.quebra) throw new Error('json'); return r.j; } }; };
  const td = (resp, extra) => TD.criar(Object.assign({ url: 'https://dev.exemplo.com/qualquer/caminho?x=1', chave: '  ' + CHAVE + ' ', buscar: rede(resp), prazoMs: 30, guardaMs: 0 }, extra || {}));
  let r = await td({ j: { ok: true, triagens: { 77: { registros: 2, itens: [Object.assign({ cliente: 'Fulana', valor: 9 }, IT('KIT', 2, 1)), IT('  cabo  ', 1, 0)] } } } }).triagemDe({ empresa: 'good', nota: '77' });
  assert.deepStrictEqual(r, { ok: true, triada: true, itens: [IT('KIT', 2, 1), IT('cabo', 1, 0)] }, 'só os cinco campos combinados (o que veio a mais fica); o SKU sem espaço nas pontas');
  assert.deepStrictEqual([idas[0][0], idas[0][1].method, idas[0][1].headers, JSON.parse(idas[0][1].body)],
    ['https://dev.exemplo.com/api/interno/triagem-da-devolucao', 'POST', { 'Content-Type': 'application/json', 'x-admin-key': CHAVE }, { empresa: 'good', ids: ['77'] }],
    'a rota do serviço (só a origem da URL), a chave no cabeçalho, a empresa e o id da nota no corpo');
  assert.ok(!idas[0][0].includes(CHAVE) && !idas[0][1].body.includes(CHAVE), 'a chave não vai na URL nem no corpo');
  assert.deepStrictEqual(await td({ j: { ok: true, triagens: {} } }).triagemDe({ empresa: 'good', nota: '77' }), { ok: true, triada: false, itens: [] }, 'o Devoluções respondeu e NÃO tem triagem desta nota');
  assert.deepStrictEqual(await td({ j: { ok: true, triagens: { 78: { itens: [IT('X', 1)] } } } }).triagemDe({ empresa: 'good', nota: '77' }), { ok: true, triada: false, itens: [] }, 'a triagem de OUTRA nota não serve pra esta');
  assert.deepStrictEqual(await td({ j: { ok: true, triagens: { 77: { itens: [] } } } }).triagemDe({ empresa: 'good', nota: '77' }), { ok: true, triada: true, itens: [] }, 'triada, sem produto (todos os cards excluídos): triada e vazia');
  /* não sei — nunca "sem triagem" */
  const NS = (p) => ({ ok: false, erro: 'não consegui perguntar ao Devoluções o que a triagem decidiu (' + p + ') — tente de novo' });
  for (const [resp, porque] of [[{ st: 500, j: { ok: false } }, 'HTTP 500'], [{ st: 403, j: { ok: false } }, 'a chave DEVOLUCOES_KEY foi recusada'], [{ st: 404, j: {} }, 'HTTP 404'],
    [{ j: null }, 'resposta fora do combinado'], [{ j: { ok: false, triagens: {} } }, 'resposta fora do combinado'], [{ j: { ok: true } }, 'resposta fora do combinado'], [{ j: { ok: true, triagens: [] } }, 'resposta fora do combinado'],
    [{ j: { ok: true, triagens: { 77: 'x' } } }, 'resposta fora do combinado'], [{ j: { ok: true, triagens: { 77: { itens: 'x' } } } }, 'resposta fora do combinado'], [{ j: { ok: true, triagens: { 77: { itens: ['x'] } } } }, 'resposta fora do combinado'],
    [{ j: { ok: true, triagens: { 77: { itens: [{ sku: 'A', boas: '2', defeito: 0, indefinido: 0, sem_chegada: 0 }] } } } }, 'resposta fora do combinado'],
    [{ j: { ok: true, triagens: { 77: { itens: [{ sku: 'A', boas: 1, defeito: 0, indefinido: 0 }] } } } }, 'resposta fora do combinado'],
    [{ j: { ok: true, triagens: { 77: { itens: [{ sku: 'A', boas: -1, defeito: 0, indefinido: 0, sem_chegada: 0 }] } } } }, 'resposta fora do combinado'],
    [{ quebra: true }, 'sem resposta'], [() => { throw new Error('ECONNRESET ' + CHAVE); }, 'sem resposta'], [() => new Promise(() => {}), 'passou do prazo']]) {
    r = await td(resp).triagemDe({ empresa: 'good', nota: '77' });
    assert.deepStrictEqual(r, NS(porque), porque);
    assert.ok(!JSON.stringify(r).includes(CHAVE), 'a chave nunca vai no erro');
  }
  /* sem as variáveis: dito, e nada é pedido */
  const n0 = idas.length;
  for (const cfg of [{ url: '', chave: CHAVE }, { url: 'https://dev.exemplo.com', chave: '   ' }, { url: 'ftp://dev.exemplo.com', chave: CHAVE }, {}]) {
    r = await TD.criar(Object.assign({ buscar: rede({ j: {} }) }, cfg)).triagemDe({ empresa: 'good', nota: '77' });
    assert.deepStrictEqual(r, { ok: false, sem_config: true, erro: 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)' }, JSON.stringify(cfg));
  }
  for (const o of [{ empresa: 'good', nota: '7a' }, { empresa: '', nota: '77' }, null]) assert.deepStrictEqual(await td({ j: {} }).triagemDe(o), { ok: false, erro: 'nota inválida' });
  assert.strictEqual(idas.length, n0, 'sem as variáveis, ou com a nota inválida, nada é pedido');
  /* a resposta BOA fica guardada uns segundos (o guardar pergunta a cada peça); o "não sei" nunca */
  { let agora = 1000, vez = 0;
    const c = TD.criar({ url: 'https://dev.exemplo.com', chave: CHAVE, guardaMs: 20000, agora: () => agora, prazoMs: 30,
      buscar: async () => { vez++; return vez === 1 ? { status: 500, json: async () => ({}) } : { status: 200, json: async () => ({ ok: true, triagens: { 77: { itens: [IT('A', vez)] } } }) }; } });
    assert.strictEqual((await c.triagemDe({ empresa: 'good', nota: '77' })).ok, false, 'a 1ª não respondeu');
    assert.deepStrictEqual((await c.triagemDe({ empresa: 'good', nota: '77' })).itens, [IT('A', 2)], 'o "não sei" não ficou guardado: perguntou de novo');
    agora += 19000;
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'good', nota: '77' })).itens, vez], [[IT('A', 2)], 2], 'dentro do prazo: a guardada, sem ir de novo');
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'ambtotal', nota: '77' })).itens, vez], [[IT('A', 3)], 3], 'outra EMPRESA, a mesma nota: pergunta (a guardada é por empresa)');
    agora += 2000;
    assert.deepStrictEqual([(await c.triagemDe({ empresa: 'good', nota: '77' })).itens, vez], [[IT('A', 4)], 4], 'passado o prazo: pergunta de novo (a triagem pode ter mudado)'); }

  /* ═══ B — a regra ═══ */
  const T = (itens) => ({ ok: true, triada: true, itens });
  const cg = (o) => TD.conferirGuarda(Object.assign({ codigo: 'KIT', defeito: false, qtd: 1, jaBoa: 0, jaDefeito: 0, admin: false }, o));
  const tri21 = T([IT('kit', 2, 1)]);   /* o caso do parecer: 3 voltaram, 2 boas e 1 com defeito (o SKU casa sem ligar pra maiúscula) */
  assert.deepStrictEqual(cg({ tri: tri21, qtd: 2 }), { pode: true }, 'as 2 boas em posição boa');
  assert.deepStrictEqual(cg({ tri: tri21, defeito: true, qtd: 1 }), { pode: true }, 'a 1 com defeito na área de defeito');
  r = cg({ tri: tri21, qtd: 3 });
  assert.ok(r.pode === false && /aprovou 2 de KIT como boas/.test(r.erro) && /só cabem mais 2/.test(r.erro) && /área de defeito/.test(r.erro) && /nada foi guardado/.test(r.erro), '⚠️ as 3 em posição boa: não — a com defeito não vai junto do bom: ' + r.erro);
  r = cg({ tri: tri21, qtd: 1, jaBoa: 2 });
  assert.ok(r.pode === false && /2 já estão em posição boa/.test(r.erro) && !/cabem? mais/.test(r.erro), '⚠️ as 2 boas já guardadas: a 3ª não entra em posição boa: ' + r.erro);
  r = cg({ tri: tri21, defeito: true, qtd: 2 });
  assert.ok(r.pode === false && /registrou 1 de KIT com defeito/.test(r.erro) && /só cabe mais 1/.test(r.erro) && /posição boa/.test(r.erro), '⚠️ 2 na área de defeito: não — a triagem só registrou 1 com defeito: ' + r.erro);
  r = cg({ tri: T([IT('KIT', 0, 3)]), qtd: 1 });
  assert.ok(r.pode === false && /registrou KIT desta nota COM DEFEITO/.test(r.erro), '⚠️ tudo com defeito (problema ou divergente): posição boa nunca: ' + r.erro);
  r = cg({ tri: T([IT('KIT', 3, 0)]), defeito: true, qtd: 1 });
  assert.ok(r.pode === false && /APROVOU KIT/.test(r.erro), '⚠️ tudo aprovado: a área de defeito não recebe (peça boa não some do estoque de venda): ' + r.erro);
  r = cg({ tri: T([IT('KIT', 2, 0)]), qtd: 1, jaBoa: 1, jaDefeito: 1 });
  assert.ok(r.pode === false && /recebeu 2 de KIT/.test(r.erro), '⚠️ nunca mais peças do que a triagem recebeu (a nota de 3 em que voltaram 2): ' + r.erro);
  r = cg({ tri: T([IT('KIT', 0, 0, 0, 2)]), qtd: 1 });
  assert.ok(r.pode === false && /ESTORNADA SEM RETORNO/.test(r.erro) && /admin remover/.test(r.erro), '⚠️ a estornada sem retorno não tem peça pra guardar: ' + r.erro);
  assert.ok(cg({ tri: T([IT('KIT', 0, 0, 0, 2)]), defeito: true, qtd: 1 }).pode === false, '  nem na área de defeito');
  /* card antigo (indefinido): vale pros dois lados, sem passar do total */
  assert.deepStrictEqual([cg({ tri: T([IT('KIT', 0, 0, 2)]), qtd: 2 }).pode, cg({ tri: T([IT('KIT', 0, 0, 2)]), defeito: true, qtd: 2 }).pode, cg({ tri: T([IT('KIT', 0, 0, 2)]), defeito: true, qtd: 1, jaBoa: 2 }).pode], [true, true, false],
    'o que a triagem não sabe dizer (card antigo): quem guarda diz, como antes — mas não passa do que voltou');
  /* a nota sem triagem, e o produto que a triagem não tem */
  const ST = { ok: true, triada: false, itens: [] };
  r = cg({ tri: ST });
  assert.ok(r.pode === false && r.sem_triagem === true && /ainda não passou pela triagem/.test(r.erro) && /só o admin/.test(r.erro), '⚠️ a nota sem triagem não entra em posição boa pelo estoquista: ' + r.erro);
  assert.deepStrictEqual(cg({ tri: ST, defeito: true }), { pode: true }, 'sem triagem, na área de defeito (quem guarda disse "com defeito"): entra, como antes');
  r = cg({ tri: ST, admin: true });
  assert.ok(r.pode === true && /pelo admin/.test(r.aviso), 'sem triagem, o ADMIN guarda em posição boa (a exceção tem saída pelo sistema) — com o aviso');
  r = cg({ tri: T([IT('OUTRO', 1)]) });
  assert.ok(r.pode === false && r.sem_triagem === true && /não tem o produto KIT/.test(r.erro), '⚠️ a triagem da nota não tem este produto: como a sem triagem');
  assert.ok(cg({ tri: T([IT('OUTRO', 1)]), admin: true }).pode === true, '  e o admin guarda');
  /* não sei: não guarda; sem as variáveis: como era, com o aviso */
  for (const tri of [{ ok: false, erro: 'não consegui perguntar ao Devoluções o que a triagem decidiu (HTTP 500) — tente de novo' }, null, undefined]) {
    for (const o of [{}, { defeito: true }, { admin: true }]) { r = cg(Object.assign({ tri }, o)); assert.ok(r.pode === false && /tente de novo/.test(r.erro) && /nada foi guardado/.test(r.erro) && !r.sem_triagem, '⚠️ não sei: não guarda (nem o admin), e não diz "sem triagem"'); }
  }
  r = cg({ tri: { ok: false, sem_config: true, erro: 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)' } });
  assert.deepStrictEqual(r, { pode: true, sem_config: true }, 'o serviço sem as variáveis: guarda como antes (a rota avisa no log)');
  assert.deepStrictEqual(TD.doProduto(T([IT('kit', 1, 0), IT('KIT', 1, 1), IT('X', 5)]), 'Kit'), { boas: 2, defeito: 1, indefinido: 0, sem_chegada: 0 }, 'o mesmo produto em duas linhas soma');

  /* ═══ C — a rota ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const NOTA = (id, itens) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-21 20:26:02', contato: { nome: 'X' }, itens });
  const det = {
    21: NOTA(21, [{ codigo: 'DEV-A', descricao: 'Abajur', unidade: 'PC', quantidade: 3, cfop: '2202', gtin: null }]),
    22: NOTA(22, [{ codigo: 'IMP-B', descricao: 'Importado', unidade: 'PC', quantidade: 5, cfop: '3101', gtin: null }, { codigo: 'DEV-B', descricao: 'Devolvido', unidade: 'PC', quantidade: 2, cfop: '1202', gtin: null }]),
    23: NOTA(23, [{ codigo: 'DEV-C', descricao: 'Sem triagem', unidade: 'PC', quantidade: 2, cfop: '1202', gtin: null }]),
    24: NOTA(24, [{ codigo: 'DEV-D', descricao: 'Sem resposta', unidade: 'PC', quantidade: 2, cfop: '1202', gtin: null }]),
    25: NOTA(25, [{ codigo: 'DEV-E', descricao: 'Duas linhas', unidade: 'PC', quantidade: 1, cfop: '1202', gtin: null }, { codigo: 'dev-e', descricao: 'Duas linhas', unidade: 'PC', quantidade: 1, cfop: '1202', gtin: null }]),
  };
  const blingGet = async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: [21, 22, 23, 24, 25].map((id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-21 20:26:02' })) } }
    : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
  let relogio = Date.parse('2026-12-22T13:00:00Z'), envioN = 0;
  const novoEnvio = () => 'gua-' + String(++envioN).padStart(8, '0');
  for (const id of ['gira', 'good']) {
    const cache = path.join(dir, id); fs.mkdirSync(cache);
    const perguntas = [];
    let respostas = { 21: T([IT('dev-a', 2, 1)]), 22: T([IT('DEV-B', 2, 0)]), 23: ST, 25: T([IT('DEV-E', 1, 1)]) };
    const montar = (extra) => RE.criar(Object.assign({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; }, CACHE_DIR: cache, blingGet, empresaId: id, agora: () => (relogio += 1000),
      souAdmin: (n) => n === 'chefe', depoisDaEntrada: async () => null, ehDefeito: (c) => c === 'K-09-01-01', erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }),
      triagemDaDevolucao: { triagemDe: async (o) => { perguntas.push(o); const x = respostas[o.nota]; if (x instanceof Error) throw x; return x; } } }, extra || {}));
    const rota = montar();
    const pedirEm = (rt) => async (metodo, caminho, corpo, quem) => { const res = {}; await rt({ headers: { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x/' + id + caminho), metodo); return res; };
    const pedir = pedirEm(rota);
    await pedir('GET', '/guardar-notas'); assert.ok(await rota.rodada());
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    const onde = (sku) => est.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
    const guardado = async (nid, i) => (await pedir('GET', '/guardar-notas')).o.notas.find((n) => n.id === String(nid)).itens[i].guardado;
    const gd = (corpo, quem) => pedir('POST', '/guardar-posicao', Object.assign({ nota: '21', item: 0, codigo: 'A-01-01-01', qtd: 1, envio: novoEnvio() }, corpo), quem);
    const BOA = 'A-01-01-01', DEF = 'K-09-01-01';

    /* o caso do parecer: 3 voltaram, a triagem disse 2 boas e 1 com defeito */
    r = await gd({ qtd: 3 });
    assert.ok(r.st === 409 && r.o.ok === false && r.o.triagem === true && /aprovou 2 de DEV-A/.test(r.o.erro), '⚠️ ' + id + ': as 3 em posição boa → 409 (a triagem aprovou 2): ' + r.st + ' ' + (r.o && r.o.erro));
    assert.deepStrictEqual([onde('DEV-A'), await guardado(21, 0)], ['', 0], '⚠️ ' + id + ': a recusa NÃO guardou nada (nem na posição, nem na nota)');
    assert.deepStrictEqual(perguntas[0], { empresa: id, nota: '21', fresca: true }, id + ': pergunta pela EMPRESA desta montagem e pelo id da nota — e NA HORA (01/01/2027, GPT GW03: quem grava não decide pela resposta guardada)');
    r = await gd({ qtd: 2 });
    assert.deepStrictEqual([r.st, r.o.ok, r.o.guardado, r.o.falta, 'triagem_aviso' in r.o], [200, true, 2, 1, false], id + ': as 2 boas em posição boa: guardou');
    r = await gd({ qtd: 1 });
    assert.ok(r.st === 409 && /2 já estão em posição boa/.test(r.o.erro), '⚠️ ' + id + ': a 3ª (a com defeito) em posição boa → 409, mesmo sem ninguém dizer "com defeito": ' + (r.o && r.o.erro));
    r = await gd({ qtd: 1, codigo: 'A-01-01-02' });
    assert.strictEqual(r.st, 409, '⚠️ ' + id + ': nem em OUTRA posição boa (o que conta é boa × defeito, não a posição)');
    r = await gd({ qtd: 1, codigo: DEF });
    assert.ok(r.st === 409 && r.o.defeito === true, id + ': a área de defeito segue pedindo a confirmação de quem guarda (como antes)');
    r = await gd({ qtd: 1, codigo: DEF, defeito: true });
    assert.deepStrictEqual([r.st, r.o.guardado, r.o.falta], [200, 1, 0], id + ': a com defeito na área de defeito: guardou — a nota fechou');
    assert.deepStrictEqual([onde('DEV-A'), await guardado(21, 0)], [BOA + ':2 ' + DEF + ':1', 3], id + ': 2 na posição boa, 1 na área de defeito');

    /* a triagem aprovou tudo: a área de defeito não recebe, mesmo com quem guarda dizendo "com defeito" */
    r = await gd({ nota: '22', item: 1, qtd: 1, codigo: DEF, defeito: true });
    assert.ok(r.st === 409 && /APROVOU DEV-B/.test(r.o.erro) && onde('DEV-B') === '', '⚠️ ' + id + ': aprovado pela triagem não vai pra área de defeito: ' + (r.o && r.o.erro));
    r = await gd({ nota: '22', item: 1, qtd: 2 });
    assert.deepStrictEqual([r.st, r.o.guardado], [200, 2], id + ': as 2 aprovadas em posição boa');
    /* a nota de COMPRA/importação (e o item importado da nota mista) não pergunta nada ao Devoluções */
    const nPerg = perguntas.length;
    r = await gd({ nota: '22', item: 0, qtd: 5 });
    assert.deepStrictEqual([r.st, r.o.guardado, perguntas.length], [200, 5, nPerg], '⚠️ ' + id + ': o item de importação guarda como sempre, sem perguntar pela triagem');

    /* a nota SEM triagem (lançada direto no Bling) */
    r = await gd({ nota: '23', qtd: 1 });
    assert.ok(r.st === 409 && r.o.sem_triagem === true && r.o.triagem === true && /ainda não passou pela triagem/.test(r.o.erro) && onde('DEV-C') === '', '⚠️ ' + id + ': sem triagem, o estoquista não guarda em posição boa: ' + (r.o && r.o.erro));
    r = await gd({ nota: '23', qtd: 1, codigo: DEF, defeito: true });
    assert.strictEqual(r.st, 200, id + ': sem triagem, a área de defeito recebe (quem guarda disse "com defeito")');
    r = await gd({ nota: '23', qtd: 1 }, 'chefe');
    assert.ok(r.st === 200 && /pelo admin/.test(r.o.triagem_aviso), '⚠️ ' + id + ': sem triagem, o ADMIN guarda em posição boa, com o aviso: ' + JSON.stringify(r.o.triagem_aviso));
    assert.strictEqual(onde('DEV-C'), BOA + ':1 ' + DEF + ':1');

    /* o MESMO SKU em duas linhas da nota: a franquia da triagem (1 boa + 1 com defeito) é do SKU, não da linha (Codex #1488) */
    r = await gd({ nota: '25', item: 0, qtd: 1 });
    assert.strictEqual(r.st, 200, id + ': a 1ª linha usa a boa aprovada');
    r = await gd({ nota: '25', item: 1, qtd: 1 });
    assert.ok(r.st === 409 && r.o.triagem === true && onde('DEV-E') === BOA + ':1', '⚠️ ' + id + ': a 2ª linha do mesmo SKU NÃO gasta a mesma boa de novo: ' + r.st + ' ' + (r.o && r.o.erro));
    r = await gd({ nota: '25', item: 1, qtd: 1, codigo: DEF, defeito: true });
    assert.strictEqual(r.st, 200, id + ': a 2ª linha, a com defeito, na área de defeito');

    /* não sei (o Devoluções não respondeu, ou a peça estourou): não guarda — 409 (o servidor decidiu), nunca "sem triagem" */
    for (const ruim of [{ ok: false, erro: 'não consegui perguntar ao Devoluções o que a triagem decidiu (passou do prazo) — tente de novo' }, new Error('boom ' + CHAVE)]) {
      respostas = { 24: ruim };
      for (const [corpo, quem] of [[{}, 'lucas'], [{}, 'chefe'], [{ codigo: DEF, defeito: true }, 'lucas']]) {
        r = await gd(Object.assign({ nota: '24', qtd: 1 }, corpo), quem);
        assert.ok(r.st === 409 && r.o.triagem === true && !r.o.sem_triagem && /tente de novo/.test(r.o.erro) && /nada foi guardado/.test(r.o.erro) && !JSON.stringify(r.o).includes(CHAVE),
          '⚠️ ' + id + ': não sei → 409 "tente de novo" (nem o admin guarda no escuro; a chave não sai): ' + JSON.stringify(r.o));
      }
    }
    assert.deepStrictEqual([onde('DEV-D'), await guardado(24, 0)], ['', 0], '⚠️ ' + id + ': e nada foi guardado');
    const envioRep = novoEnvio();
    /* o serviço SEM as variáveis (a peça de produção, sem DEVOLUCOES_URL): guarda como antes, dizendo que não conferiu */
    const antes = [process.env.DEVOLUCOES_URL, process.env.DEVOLUCOES_KEY];
    delete process.env.DEVOLUCOES_URL; delete process.env.DEVOLUCOES_KEY;
    const cacheS = path.join(dir, id + '-sem'); fs.mkdirSync(cacheS);
    const rotaS = RE.criar({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: cacheS, blingGet, empresaId: id,
      agora: () => (relogio += 1000), depoisDaEntrada: async () => null, ehDefeito: (c) => c === DEF, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }) });
    const pedirS = pedirEm(rotaS);
    await pedirS('GET', '/guardar-notas'); assert.ok(await rotaS.rodada());
    const avisos = []; const warnDeAntes = console.warn; console.warn = (...a) => avisos.push(a.join(' '));
    try {
      r = await pedirS('POST', '/guardar-posicao', { nota: '23', item: 0, codigo: 'A-01-02-01', qtd: 1, envio: envioRep });
      assert.ok(r.st === 200 && !('triagem_aviso' in r.o) && !('triagem' in r.o), id + ': sem as variáveis do Devoluções, guarda como antes (a mesma resposta de sempre): ' + JSON.stringify(r.o));
      await pedirS('POST', '/guardar-posicao', { nota: '24', item: 0, codigo: 'A-01-02-01', qtd: 1, envio: novoEnvio() });
    } finally { console.warn = warnDeAntes; }
    assert.ok(avisos.length === 1 && /TRIAGEM das devoluções não está sendo conferida/.test(avisos[0]) && /DEVOLUCOES_URL/.test(avisos[0]), '⚠️ ' + id + ': e o log diz, UMA vez, que a triagem não está sendo conferida: ' + JSON.stringify(avisos));
    r = await pedirS('POST', '/guardar-posicao', { nota: '23', item: 0, codigo: 'A-01-02-01', qtd: 1, envio: envioRep });
    assert.deepStrictEqual([r.st, r.o.repetido], [200, true], id + ': o mesmo envio de novo: "já tinha ido", sem somar');
    if (antes[0] !== undefined) process.env.DEVOLUCOES_URL = antes[0];
    if (antes[1] !== undefined) process.env.DEVOLUCOES_KEY = antes[1];
  }
  _fim = true;
  console.log('OK — o guardar obedece a triagem: boa em posição boa, defeito na área de defeito, sem triagem só o admin');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
