'use strict';
/* 📸 A FOTO DO ESTOQUE DE CADA DIA (24/12/2026), com o código de produção.
   A: a conta (o que entra, o que fica de fora, sem dado não é zero) · B: a guarda (o dia passado não muda, a poda) · C: a planilha
   D: a leitura do Bling e o relógio (nada pela metade, a hora, a repetição, uma empresa por vez) · E: as rotas (só admin) · F: a ligação */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const F = require('../lib/estoque-foto'), RF = require('../lib/checkout/rotas-estoque-foto'), trava = require('../lib/checkout/trava-pesada');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'foto-')); dirs.push(d); return d; };
const SP = (t) => Date.parse(t + '-03:00');
(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual(F.saldoDoBling({ saldoFisicoTotal: 10, saldoVirtualTotal: 7, depositos: [{ id: 1, saldoFisico: 8 }, { id: 2, saldoFisico: 2 }, { id: 3, saldoFisico: 0 }] }), { fis: 10, vir: 7, dep: { 1: 8, 2: 2 } });
  assert.strictEqual(F.saldoDoBling({ depositos: [{ id: 1, saldoFisico: 8 }, { id: 2, saldoFisico: 2 }] }).fis, 10, 'sem o total: a soma dos depósitos');
  assert.deepStrictEqual([F.saldoDoBling({ saldoVirtualTotal: 7 }), F.saldoDoBling({ depositos: [{ id: 1, saldoFisico: 8 }, { id: 2 }] }), F.saldoDoBling(null)], [null, null, null], 'o disponível não faz as vezes do físico; um depósito sem número não fecha a soma');
  const P = (id, codigo, o) => Object.assign({ id, codigo, nome: 'Produto ' + codigo, tipo: 'P', formato: 'S', situacao: 'A' }, o), S = (f, d) => ({ fis: f, vir: f, dep: d || (f ? { 1: f } : {}) });
  const base = (o) => Object.assign({ dia: '2026-12-31', em: SP('2026-12-31T23:48:00'), saldos: new Map(), depositos: [{ id: 1, nome: 'Geral' }, { id: 2, nome: 'Full' }], wms: null, ehDefeito: (e) => e === 'Z-01-01-01', caixaDe: () => null, custoDe: () => null, daPeca: () => null, kgDe: () => null, eanDe: () => null }, o);
  const l = (endereco, qtd, o) => Object.assign({ endereco, qtd, contado_em: '2026-12-24T12:00:00Z', contado_por: 'Zé' }, o);
  const foto = F.montar(base({
    produtos: [P(1, 'A'), P(2, 'B', { precoCusto: 3 }), P(3, 'C'), P(4, 'KIT', { formato: 'E' }), P(5, 'PAI', { formato: 'V' }), P(6, 'NEG'), P(7, 'ZERO'), P(8, 'SEM'), P(9, 'VELHO', { situacao: 'E' }), P(10, 'SERV', { tipo: 'S' }), P(11, 'D', { situacao: 'I' })],
    saldos: new Map([['1', S(10, { 1: 6, 2: 4 })], ['2', S(5)], ['3', S(2)], ['4', S(99)], ['5', S(99)], ['6', S(-3)], ['7', S(0)], ['11', S(1)]]),
    custoDe: (s) => ({ A: 12.345, NEG: 10 })[s] || null, daPeca: (id) => ({ 1: { m3: 0.01, custo: 99 }, 3: { m3: 0.5, custo: 7 } })[id] || null, kgDe: (s) => (s === 'A' ? 2 : null), eanDe: (s) => (s === 'A' ? '7891' : null),
    caixaDe: (s) => (/-parte2$/i.test(s) ? { base: 'A', parte: 2 } : null),
    wms: { produtos: [{ sku: 'a', id: 1, ultimo_em: '2026-12-24T12:00:00Z', locais: [l('B-01-01-01', 6, { master: true, por_caixa: 3, medida: { l: 100, a: 10, p: 100 } }), l('A-01-01-01', 3)] }, { sku: 'C', id: 3, locais: [l('Z-01-01-01', 2)] }, { sku: 'A-parte2', id: 1, nome: 'cx', locais: [l('C-00-01-01', 9)] }, { sku: 'SOLTO', id: null, nome: 'fora do Bling', locais: [l('A-02-01-01', 1)] }] } }));
  const it = (s) => foto.itens.find((x) => x.sku === s), r = foto.resumo;
  assert.deepStrictEqual(foto.itens.map((x) => x.sku), ['A', 'A-parte2', 'B', 'C', 'D', 'NEG', 'SEM', 'SOLTO'], 'kit, pai, serviço, excluído e o zerado sem contagem não são linha');
  assert.deepStrictEqual([it('A').custo, it('A').custo_de, it('A').valor, it('B').custo_de, it('B').valor, it('C').custo_de, it('D').custo, it('D').valor], [12.345, 'dashboard', 12345, 'bling', 1500, 'tabela', null, null], 'o custo do dashboard vence; sem custo não é zero');
  assert.deepStrictEqual([it('A').contado, it('A').pos.map((p) => p.e), it('A').pos[1].m3, it('C').defeito, it('A').ean], [9, ['A-01-01-01', 'B-01-01-01'], 0.2, 2, '7891']);
  assert.deepStrictEqual([it('SEM').fis, it('SEM').valor, r.sem_saldo], [null, null, 2], 'o saldo que o Bling não trouxe é "não lido", nunca zero (o SEM e o SOLTO)');
  assert.deepStrictEqual([it('A-parte2').caixa_de, it('A-parte2').fis, it('A-parte2').valor, it('A-parte2').contado], ['A', null, null, 9], 'a caixa 2 é o mesmo produto: posição sim, valor não');
  assert.deepStrictEqual([r.skus, r.pecas, r.valor, r.m3, r.kg, r.sem_custo, r.sem_m3, r.sem_peso, r.zerados], [4, 18, 12345 + 1500 + 1400, 1.1, 20, 1, 2, 3, 1]);
  assert.deepStrictEqual([r.negativos, r.fora], [{ skus: 1, pecas: -3, valor: -3000 }, { kit: 1, pai: 1, servico: 1, excluido: 1 }], 'o negativo não abate o valor');
  assert.deepStrictEqual(r.depositos, [{ id: '1', nome: 'Geral', skus: 4, pecas: 14, valor: 7407 + 1500 + 1400, negativas: -3 }, { id: '2', nome: 'Full', skus: 1, pecas: 4, valor: 4938 }]);
  assert.deepStrictEqual([r.wms.pecas, r.wms.nao_contados, r.wms.valor_nao_contado, r.wms.diferentes, r.wms.posicoes], [12, 2, 1500, 1, 5], 'não contado ≠ contado zero');
  { const s = F.montar(base({ produtos: [P(1, 'A')], saldos: new Map([['1', S(1)]]) })).resumo; assert.strictEqual(s.wms, null); }
  { const k = F.montar(base({ produtos: [P(4, 'KIT', { formato: 'E' })], wms: { produtos: [{ sku: 'KIT', id: 4, locais: [l('A-01-01-01', 2)] }] } })); assert.deepStrictEqual([k.itens[0].fora, k.resumo.sem_saldo, k.resumo.wms.pecas], ['kit', 0, 2], 'o kit contado no WMS aparece, e o saldo dele não é "não lido"'); }
  { const v = (pai) => F.montar(base({ produtos: [P(5, 'PAI', { formato: 'V' }), P(6, 'F', { idProdutoPai: pai })], saldos: new Map([['5', S(8)], ['6', S(8)]]) })).resumo; assert.deepStrictEqual([v(5).avisos, v(5).pecas], [undefined, 8]); assert.ok(/1 produto\(s\) com variação.*8 peças.*PAI/.test(v(0).avisos.join()), 'a variação que não veio é dita'); }
  { const k = F.montar(base({ produtos: [P(5, 'PAI', { formato: 'V' }), P(6, 'F', { idProdutoPai: 5, precoCusto: 10 }), P(7, 'VAI')], saldos: new Map([['5', S(5)], ['6', S(5)], ['7', S(0, { 1: 5, 2: -5 })]]), wms: { produtos: [{ sku: 'PAI', id: 5, locais: [l('A-01-01-01', 5)] }] } }));
    assert.deepStrictEqual(k.resumo.depositos, [{ id: '1', nome: 'Geral', skus: 2, pecas: 10, valor: 5000 }, { id: '2', nome: 'Full', skus: 0, pecas: 0, valor: 0, negativas: -5 }], 'o pai contado no WMS não soma no depósito; o +5 e −5 não some'); { const ab = F.abas(k)[0], c = ab.colunas.findIndex((x) => x.titulo === 'Depósito: Full'); assert.strictEqual(ab.linhas[2][c], -5, 'a coluna do depósito só negativo vai na planilha'); } assert.deepStrictEqual([k.itens.map((x) => x.sku), k.itens[1].fis], [['F', 'PAI', 'VAI'], null]); }
  for (const [so, n] of [['nao_contados', r.wms.nao_contados], ['diferentes', r.wms.diferentes], ['sem_custo', r.sem_custo], ['negativos', r.negativos.skus], ['', 8], ['constructor', 8]]) assert.strictEqual(F.filtrar(foto.itens, so, '').length, n, 'o filtro bate com o total: ' + so);
  assert.deepStrictEqual([F.filtrar(foto.itens, '', '7891').length, F.filtrar(foto.itens, '', 'b-01-01').map((x) => x.sku), F.filtrar(foto.itens, '', 'produto c').map((x) => x.sku)], [1, ['A'], ['C']]);

  /* ═══ B ═══ */
  { const d = pasta(), f = (dia) => ({ resumo: { dia, em: 'x', valor: 1 }, itens: [] });
    assert.deepStrictEqual([F.dias(d), F.ler(d, '2026-12-31').status, F.ler(d, '../../x').status], [[], 404, 404]);
    assert.ok(F.gravar(d, foto, '2026-12-31').ok && F.gravar(d, foto, '2026-12-31').ok, 'a de hoje pode ser refeita');
    const n = F.gravar(d, f('2026-12-31'), '2027-01-01'); assert.ok(!n.ok && /não é trocada/.test(n.erro), 'a de 31/12 não muda depois'); assert.strictEqual(F.ler(d, '2026-12-31').itens.length, 8);
    const gz = () => fs.readdirSync(path.join(d, F.PASTA)).filter((x) => x.endsWith('.gz')); assert.strictEqual(gz().length, 1, 'uma versão só por dia');
    { const rn = fs.renameSync, um = Object.assign({}, foto, { itens: [] }); let v = 0; fs.renameSync = (...a) => { if (++v === 2) throw Object.assign(new Error('x'), { code: 'ENOSPC' }); return rn(...a); }; try { assert.ok(!F.gravar(d, { resumo: Object.assign({}, foto.resumo, { valor: 1 }), itens: um.itens }, '2026-12-31').ok); } finally { fs.renameSync = rn; }
      const x = F.ler(d, '2026-12-31'); assert.deepStrictEqual([x.resumo.valor, x.itens.length, F.lista(d)[0].valor, gz().length], [foto.resumo.valor, 8, foto.resumo.valor, 1], 'caiu entre os dois arquivos: a de antes inteira'); }
    fs.writeFileSync(path.join(d, F.PASTA, gz()[0]), 'x'); assert.strictEqual(F.ler(d, '2026-12-31').status, 500); fs.writeFileSync(path.join(d, F.PASTA, '2026-12-31.resumo.json'), '{'); assert.ok(F.lista(d)[0].erro, 'a ilegível aparece');
    const e = pasta(); for (const x of ['2025-10-30', '2025-10-31', '2025-11-28', '2026-12-30']) F.gravar(e, f(x), x);
    assert.deepStrictEqual([F.podar(e, '2026-12-31'), F.dias(e)], [['2025-10-30'], ['2026-12-30', '2025-11-28', '2025-10-31']], 'fica o último guardado de cada mês');
    const rn = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); }; try { assert.ok(/ENOSPC/.test(F.gravar(e, f('2026-12-31'), '2026-12-31').erro)); } finally { fs.renameSync = rn; } assert.ok(!F.existe(e, '2026-12-31')); }

  /* ═══ C ═══ */
  { const x = F.montar(base({ produtos: [P(1, '00123', { nome: '=1+1 <b> & "x"\u0001' })], saldos: new Map([['1', S(2)]]), eanDe: () => '7891234567895' })), z = new (require('adm-zip'))(require('../lib/planilha-xlsx').gerar(F.abas(x)));
    const t = z.readAsText('xl/worksheets/sheet1.xml'); assert.ok(t.includes('t="inlineStr"><is><t xml:space="preserve">00123</t>') && t.includes('>7891234567895</t>') && t.includes('>=1+1 &lt;b&gt; &amp; &quot;x&quot;</t>'), 'SKU, EAN e título são texto');
    assert.ok(!/<f>/.test(t) && !t.includes('\u0001')); assert.ok(!z.getEntry('xl/worksheets/sheet3.xml'), 'sem WMS, sem a aba das posições');
    const abas = F.abas(foto), cab = abas[0].colunas.map((c) => c.titulo), a = Object.fromEntries(cab.map((c, i) => [c, abas[0].linhas[0][i]])), sem = abas[0].linhas.find((y) => y[0] === 'SEM');
    assert.deepStrictEqual(abas.map((y) => y.nome), ['Produtos', 'Posições', 'Resumo']); assert.deepStrictEqual([a.SKU, a['Quantidade (Bling)'], a['Depósito: Full'], a['Contado no WMS'], a['Diferença (WMS − Bling)'], a['Valor (R$)'], a['m³ total'], a['Peso total (kg)']], ['A', 10, 4, 9, -1, 123.45, 0.1, 20]);
    assert.ok(sem[cab.indexOf('Quantidade (Bling)')] === null && sem[cab.indexOf('Valor (R$)')] === null && /não lido/.test(sem[cab.length - 1])); assert.strictEqual(abas[1].linhas.length, 5); assert.ok(abas.every((y) => y.linhas.every((c) => c.length === y.colunas.length)), 'cada valor na coluna dele'); }

  /* ═══ D ═══ */
  let hora = SP('2026-12-31T21:00:00'), bling = null, urls = [];
  const bom = (u) => { if (u.startsWith('/depositos')) return [{ id: 1, descricao: 'Geral' }]; if (u.startsWith('/produtos')) return /pagina=1&/.test(u) ? Array.from({ length: 100 }, (_, i) => P(i + 1, 'S' + (i + 1), { precoCusto: 2 })) : [P(101, 'S101'), P(102, 'K', { formato: 'E' }), P(103, 'V', { formato: 'V' })];
    return [...u.matchAll(/\]=(\d+)/g)].map((m) => ({ produto: { id: +m[1] }, saldoFisicoTotal: 1, saldoVirtualTotal: 1, depositos: [{ id: 1, saldoFisico: 1 }] })); };
  const nova = (empresa, o) => { const CACHE_DIR = pasta(); return Object.assign(RF.criar(Object.assign({ prefixo: '/' + empresa, empresa, CACHE_DIR, galpao: true, marca: { LOGO: 'x', PREFIXO: '/' + empresa, NOME: 'Loja' }, readJson: (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return p; } }, lerIndiceEan: () => ({ 7891234567895: { sku: 'S1', img: 'https://f/1.jpg' }, 17891234567892: { sku: 'S2', emb: true } }),
    json: (res, st, c) => { res.st = st; res.corpo = c; }, validarSessao: (c) => c, lerChaveAdmin: (q) => q.headers['x-admin-key'], souAdmin: (n) => n === 'chefe', agora: () => hora, dorme: async () => {}, pausaMs: 0, blingGet: async (u) => { urls.push(u); const d = (bling || bom)(u); return d ? { ok: true, status: 200, data: { data: d } } : { ok: false, status: 429 }; } }, o)), { CACHE_DIR }); };
  const log = console.log, err = console.error; console.log = console.error = () => {};
  const G = nova('girassol'); fs.writeFileSync(path.join(G.CACHE_DIR, '_custos-vigencia.json'), JSON.stringify({ s1: [{ custo: 9, de: '2026-01-01', ate: '2026-12-30' }, { custo: 5, de: '2026-12-31', ate: null }], S3: [{ custo: 9, de: '2026-01-01', ate: '2026-12-30' }] }));
  fs.writeFileSync(path.join(G.CACHE_DIR, 'galpao-estoque.json'), JSON.stringify({ mov: [], itens: { 'A-01-01-01': { S1: { sku: 'S1', id: 1, nome: 'x', qtd: 1, contado_em: '2026-12-24T12:00:00Z', contado_por: 'Zé' } } } }));
  assert.strictEqual(G.devido(), null, 'antes das 23h45, nada'); hora = SP('2026-12-31T23:44:59'); assert.strictEqual(G.devido(), null); hora = SP('2026-12-31T23:45:00'); assert.strictEqual(G.devido(), '2026-12-31');
  bling = (u) => (/saldos/.test(u) && u.includes('=41&') ? null : bom(u)); assert.deepStrictEqual(await RF.passada(), [{ empresa: 'girassol', dia: '2026-12-31', ok: false }]);
  assert.ok(!F.existe(G.CACHE_DIR, '2026-12-31'), 'um lote que não veio: não há foto pela metade'); assert.strictEqual(trava.quemEsta(), null, 'a trava solta na falha');
  assert.strictEqual(G.devido(), null, 'espera 2 minutos'); hora += 2 * 60000; bling = null; urls = [];
  const t = trava.tentarEntrar('outra'); assert.ok(t.ok); assert.strictEqual((await RF.passada())[0].ok, false, 'com outra rotina pesada, não entra junto'); trava.sair('outra'); assert.strictEqual(urls.length, 0); assert.strictEqual(G.devido(), '2026-12-31', 'e tenta no minuto seguinte');
  assert.deepStrictEqual(await RF.passada(), [{ empresa: 'girassol', dia: '2026-12-31', ok: true }]);
  { const f = F.ler(G.CACHE_DIR, '2026-12-31'), s1 = f.itens.find((x) => x.sku === 'S1'); assert.deepStrictEqual([f.resumo.skus, f.resumo.fora.kit, s1.custo, s1.ean, s1.contado, f.itens.find((x) => x.sku === 'S2').ean, f.resumo.atrasada], [101, 1, 5, '7891234567895', 1, null, undefined]);
    assert.deepStrictEqual((({ custo, custo_de }) => [custo, custo_de])(f.itens.find((x) => x.sku === 'S3')), [2, 'bling'], 'a faixa que acabou ontem não vale hoje');
    assert.deepStrictEqual([urls.filter((u) => /saldos/.test(u)).length, urls.some((u) => u.includes('=102')) || !urls.some((u) => u.includes('=103')), urls.filter((u) => /produtos\?/.test(u)).every((u) => /criterio=5/.test(u))], [3, false, true], 'o kit não gasta consulta; os inativos entram'); }
  assert.strictEqual(G.devido(), null, 'uma por dia'); hora = SP('2027-01-01T01:00:00'); assert.strictEqual(G.devido(), null);
  { const A = nova('amb', { galpao: false }); fs.writeFileSync(path.join(A.CACHE_DIR, 'galpao-estoque.json'), '{'); assert.strictEqual(A.devido(), '2026-12-31', 'virou o dia sem foto: ainda dá'); await RF.passada(); const f = F.ler(A.CACHE_DIR, '2026-12-31').resumo; assert.deepStrictEqual([f.atrasada, f.wms, f.wms_erro], [true, null, undefined], 'dita atrasada; sem WMS não lê o galpão'); hora = SP('2027-01-01T06:00:00'); assert.strictEqual(nova('x1').devido(), null, 'depois das 6h já não é o estoque de ontem'); }
  { RF._limpar(); hora = SP('2026-12-27T23:49:00'); const c = nova('custo'); assert.ok(trava.tentarEntrar('custo-diario').ok); assert.strictEqual((await c.tirar('2026-12-27')).ocupado, true, 'até 23h50 espera a rodada de custo');
    hora = SP('2026-12-27T23:50:00'); const rv = trava.renovar; let sinais = 0; trava.renovar = () => { sinais++; }; try { assert.ok((await c.tirar('2026-12-27')).ok, 'às 23h50 sai de qualquer jeito: o dia não volta'); } finally { trava.renovar = rv; }
    assert.deepStrictEqual([trava.quemEsta().nome, sinais, F.resumoDe(c.CACHE_DIR, '2026-12-27').atrasada], ['custo-diario', 0, undefined], 'a trava continua da outra'); trava.sair('custo-diario');
    hora = SP('2026-12-28T00:10:00'); bling = () => null; const x = nova('caiu'); await x.tirar('2026-12-27'); hora += 9 * 60000; assert.strictEqual(x.devido(), null, 'virado o dia, a cada 10 minutos'); hora += 60000; assert.strictEqual(x.devido(), '2026-12-27'); bling = null; }
  RF._limpar(); hora = SP('2026-12-30T19:00:00'); const M = nova('good'); fs.writeFileSync(path.join(M.CACHE_DIR, 'galpao-estoque.json'), '{'); assert.ok((await M.tirar('2026-12-30', { origem: 'admin' })).ok); assert.ok(/não consegui ler a contagem/.test(F.ler(M.CACHE_DIR, '2026-12-30').resumo.wms_erro), 'o WMS ilegível é dito'); hora = SP('2026-12-30T23:45:00'); assert.strictEqual(M.devido(), '2026-12-30', 'a tirada à tarde não é a do fim do dia'); hora = SP('2026-12-31T00:20:00'); assert.strictEqual(M.devido(), '2026-12-30', 'nem na madrugada, se a noite falhou'); assert.ok((await RF.passada())[0].ok); assert.deepStrictEqual([M.devido(), F.resumoDe(M.CACHE_DIR, '2026-12-30').atrasada], [null, true]); assert.ok(!(await M.tirar('2026-12-30')).ok, 'a do fim do dia fica');
  { hora = SP('2026-12-29T23:46:00'); let juntas = 0, max = 0; RF._limpar(); const lento = async (u) => { juntas++; max = Math.max(max, juntas); await new Promise((x) => setTimeout(x, 1)); juntas--; return { ok: true, data: { data: bom(u) } }; }; nova('e1', { blingGet: lento }); nova('e2', { blingGet: lento }); const [p1, p2] = await Promise.all([RF.passada(), RF.passada()]); assert.deepStrictEqual([p1.map((x) => x.ok), p2, max], [[true, true], [], 1], 'uma empresa depois da outra'); }
  { hora = SP('2026-12-28T23:00:00'); const v = nova('vazia'); bling = (u) => (/saldos/.test(u) ? [] : bom(u)); assert.ok(!(await v.tirar('2026-12-28')).ok, 'saldo nenhum não é estoque zerado'); bling = (u) => (/produtos\?/.test(u) ? [] : bom(u)); assert.ok(!(await v.tirar('2026-12-28')).ok); bling = (u) => (/depositos/.test(u) ? null : bom(u)); assert.ok(/depósitos/.test((await v.tirar('2026-12-28')).resumo.avisos.join())); bling = null; }

  /* ═══ E ═══ */
  hora = SP('2026-12-31T23:55:00');
  const pede = async (m, u, h) => { const res = { writeHead: (st, c) => { res.st = st; res.cab = c; }, end: (b) => { res.fim = b; } }, url = new URL('http://x' + u); const pegou = await G({ headers: Object.assign({ cookie: 'chefe', host: 'x' }, h) }, res, url, m); return pegou ? res : null; };
  assert.strictEqual(await pede('GET', '/girassol/outra'), null);
  for (const rota of ['-lista', '-dia?dia=2026-12-31', '-planilha?dia=2026-12-31']) assert.deepStrictEqual((({ st, corpo }) => [st, corpo])(await pede('GET', '/girassol/estoque-foto' + rota, { cookie: 'zé' })), [404, { error: 'not found' }]);
  assert.strictEqual((await pede('POST', '/girassol/estoque-foto-tirar', { cookie: 'zé' })).st, 404); assert.strictEqual((await pede('GET', '/girassol/estoque-foto', { cookie: '' })).cab.Location, '/girassol/painel');
  { const k = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'segredo'; try { assert.strictEqual((await pede('GET', '/girassol/estoque-foto-lista', { cookie: '', 'x-admin-key': 'segredo' })).st, 200); assert.strictEqual((await pede('GET', '/girassol/estoque-foto-lista', { cookie: '', 'x-admin-key': 'x' })).st, 404); } finally { if (k === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = k; } }
  { const x = (await pede('GET', '/girassol/estoque-foto-lista')).corpo; assert.deepStrictEqual([x.fotos.length, x.fotos[0].dia, x.hora, x.rodando], [1, '2026-12-31', '23h45', null]); }
  { const x = (await pede('GET', '/girassol/estoque-foto-dia?dia=2026-12-31')).corpo, y = (await pede('GET', '/girassol/estoque-foto-dia?dia=2026-12-31&pular=100')).corpo; assert.deepStrictEqual([x.total, x.itens.length, y.itens.length, x.itens.find((q) => q.sku === 'S1').img], [101, 100, 1, 'https://f/1.jpg']); assert.strictEqual((await pede('GET', '/girassol/estoque-foto-dia?dia=2026-12-01')).st, 404); }
  { const x = await pede('GET', '/girassol/estoque-foto-planilha?dia=2026-12-31'); assert.ok(x.cab['Content-Disposition'].includes('estoque-girassol-2026-12-31.xlsx') && x.fim.subarray(0, 2).toString() === 'PK'); }
  assert.strictEqual((await pede('POST', '/girassol/estoque-foto-tirar', { origin: 'https://outro' })).st, 403); assert.strictEqual((await pede('GET', '/girassol/estoque-foto-tirar')).st, 405);
  hora = SP('2026-12-30T10:00:00'); { const x = await pede('POST', '/girassol/estoque-foto-tirar'); assert.ok(x.st === 409 && /galpão está aberto/.test(x.corpo.erro), 'a cota do Bling é do galpão de dia'); }
  hora = SP('2026-12-30T20:00:00'); assert.strictEqual((await pede('POST', '/girassol/estoque-foto-tirar')).st, 202); assert.strictEqual((await pede('POST', '/girassol/estoque-foto-tirar')).st, 409); for (let i = 0; i < 200 && !F.existe(G.CACHE_DIR, '2026-12-30'); i++) await new Promise((x) => setTimeout(x, 5)); assert.strictEqual(F.ler(G.CACHE_DIR, '2026-12-30').resumo.origem, 'admin');

  /* ═══ G ═══ o peso e a medida do cadastro do Bling, onde a planilha e o WMS não dizem (25/12, o dono: "Tosos prosutos tem peso, e nao mostra ali") */
  { const CAD = require('../lib/estoque-foto-cadastro'), arqCad = (x) => path.join(x.CACHE_DIR, CAD.ARQUIVO); RF._limpar(); bling = null; let lidos = [], st = {};
    const fichas = { 1: { pesoBruto: 2.5, pesoLiquido: 2, dimensoes: { largura: 10, altura: 20, profundidade: 50, unidadeMedida: 1 } }, 2: { pesoBruto: 0, pesoLiquido: 0.4, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }, 3: { pesoBruto: 9, dimensoes: { largura: 190, altura: 190, profundidade: 190, unidadeMedida: 1 } } };
    const produtos = [P(1, 'A'), P(2, 'B'), P(3, 'C'), P(4, 'KIT', { formato: 'E' }), P(5, 'ZERO'), P(6, 'PLAN')];
    const bg = async (u) => { const m = /^\/produtos\/(\d+)$/.exec(u); if (m) { lidos.push(m[1]); if (st[m[1]]) return { ok: false, status: st[m[1]] }; return { ok: true, status: 200, data: { data: Object.assign({ id: +m[1] }, fichas[m[1]]) } }; }
      if (u.startsWith('/produtos?')) return { ok: true, status: 200, data: { data: produtos } }; if (u.startsWith('/depositos')) return { ok: true, data: { data: [] } };
      return { ok: true, status: 200, data: { data: [...u.matchAll(/\]=(\d+)/g)].map((q) => ({ produto: { id: +q[1] }, saldoFisicoTotal: q[1] === '5' ? 0 : 2 })) } }; };
    hora = SP('2026-12-25T19:00:00'); const A = nova('amb', { galpao: false, blingGet: bg }); fs.writeFileSync(path.join(A.CACHE_DIR, 'galpao-pesos.json'), JSON.stringify({ skus: { PLAN: { id: 6, bruto: 7 } } }));
    require('../lib/galpao-catalogo').importar(A.CACHE_DIR, [['ID', 'Código', 'Largura do Produto', 'Altura do Produto', 'Profundidade do Produto', 'Unidade de Medida', 'Preço de custo'], ['6', 'PLAN', 100, 100, 10, 'Centímetro', 4]], { quando: hora });
    const itens = (dia) => Object.fromEntries(F.ler(A.CACHE_DIR, dia).itens.map((x) => [x.sku, [x.kg, x.m3]])), foto = async (dia, origem) => (await A.tirar(dia, { origem })).resumo;
    let r1 = await foto('2026-12-25', 'relogio'); assert.deepStrictEqual([lidos, r1.sem_peso, r1.sem_m3], [[], 3, 3], 'a do relógio não lê produto por produto');
    r1 = await foto('2026-12-25', 'admin'); assert.deepStrictEqual([lidos, itens('2026-12-25')], [['1', '2', '3'], { A: [2.5, 0.01], B: [0.4, null], C: [9, null], PLAN: [7, 0.1] }], 'no botão: só quem tem estoque e falta (nem kit, nem zerado, nem o da planilha); sem medida ou medida absurda não vira número');
    assert.deepStrictEqual([r1.sem_peso, r1.sem_m3, r1.kg, r1.m3, r1.avisos, F.ler(A.CACHE_DIR, '2026-12-25').itens.find((x) => x.sku === 'PLAN').custo], [0, 2, 2 * (2.5 + 0.4 + 9 + 7), 0.22, undefined, 4]);
    lidos = []; r1 = await foto('2026-12-25', 'relogio'); assert.deepStrictEqual([lidos, r1.sem_peso], [[], 0], 'a do relógio usa o guardado');
    await foto('2026-12-25', 'admin'); assert.deepStrictEqual(lidos, [], 'lido uma vez'); hora += 864e5; await foto('2026-12-26', 'admin'); assert.deepStrictEqual(lidos, ['2', '3'], 'o incompleto é perguntado de novo no dia seguinte');
    lidos = []; hora += 30 * 864e5; st = { 2: 429 }; r1 = await foto('2027-01-25', 'admin'); assert.deepStrictEqual([lidos, r1.sem_peso], [['2'], 0], 'o 429 para, e o que se sabia fica'); assert.ok(/peso e a medida de 3 produto\(s\) ainda não foram lidos.*429/.test(r1.avisos.join()));
    st = { 2: 404 }; lidos = []; r1 = await foto('2027-01-25', 'admin'); assert.deepStrictEqual([lidos, r1.avisos, r1.sem_peso], [['2', '3', '1'], undefined, 1], 'incompleto antes do velho; o que não existe no Bling não trava a fila');
    /* a noite: 1h às 5h, uma vez, uma rotina pesada por vez, e nunca antes da foto que falta */
    st = {}; lidos = []; fs.writeFileSync(arqCad(A), '{'); hora = SP('2027-01-26T00:59:00'); assert.strictEqual(A.devidaNoite(), false); hora = SP('2027-01-26T01:05:00');
    F.gravar(A.CACHE_DIR, Object.assign({}, F.ler(A.CACHE_DIR, '2027-01-25'), { resumo: Object.assign({}, F.resumoDe(A.CACHE_DIR, '2027-01-25'), { em: new Date(SP('2027-01-25T23:50:00')).toISOString() }) }), '2027-01-25'); assert.deepStrictEqual([A.devido(), A.devidaNoite()], [null, true]);
    const t = trava.tentarEntrar('outra'); await RF.passada(); assert.deepStrictEqual([lidos, A.devidaNoite()], [[], true], 'com outra rotina pesada, espera'); trava.sair('outra');
    await RF.passada(); assert.deepStrictEqual([lidos, A.devidaNoite(), trava.quemEsta(), CAD.valores(CAD.ler(A.CACHE_DIR)[1])], [['1', '2', '3'], false, null, { kg: 2.5, m3: 0.01 }], 'o arquivo ilegível é refeito; uma vez por noite'); assert.ok(t.ok);
    hora = SP('2027-01-27T05:00:00'); assert.strictEqual(A.devidaNoite(), false, 'antes de o galpão abrir'); hora = SP('2027-01-27T01:00:00'); assert.strictEqual(A.devido(), '2027-01-26'); lidos = []; await RF.passada(); assert.ok(F.existe(A.CACHE_DIR, '2027-01-26') && !lidos.length, 'a foto que falta vem antes');
    { let n = 0; const d = pasta(), x = await CAD.completar({ CACHE_DIR: d, ids: ['1', '2', 'x', '2', '3'], max: 2, dorme: async () => {}, blingGet: async (u) => { n++; return { ok: true, data: { data: { id: u.split('/').pop() === '1' ? 99 : 2 } } }; } }); assert.deepStrictEqual([n, x.lidos, x.faltam, /não respondeu/.test(x.parou)], [1, 0, 3, true], 'a ficha de outro produto não serve'); } }
  console.log = log; console.error = err;

  /* ═══ F ═══ */
  { const html = (await pede('GET', '/girassol/estoque-foto')).fim; assert.ok(!/\{\{/.test(html)); for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
    assert.ok(/const minha = mais \? vez : \+\+vez; \$\('mais'\)\.disabled = true;/.test(html) && html.includes("api(consulta + '&pular='"), 'o Mostrar mais segue a consulta da tela');
    let ms = 0; RF.iniciarRelogio({ setInterval: (f, n) => { ms = n; } }); assert.strictEqual(ms, 60000); assert.ok(/rotas-estoque-foto'\)\.iniciarRelogio\(\)/.test(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8')), 'o processo liga o relógio');
    const op = fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-operacao.js'), 'utf8'); assert.ok(op.includes('await _rotasEstoqueFoto(req') && op.includes('galpao: cfg.galpao !== false'));
    const PS = require('../lib/checkout/portao-sessao'); if (PS.publicasDe) for (const e of ['girassol', 'good', 'amb']) { const p = PS.publicasDe(require('../lib/checkout/config-empresa').configCheckout(e)); assert.ok(p.some((x) => x.endsWith('/estoque-foto')) && !p.some((x) => /estoque-foto-/.test(x)), 'só a página é pública; os dados, não'); } }
  dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
  console.log('✓ foto do estoque: a conta, a guarda, a planilha, o relógio, as rotas');
})().catch((e) => { process.stderr.write(String((e && e.stack) || e) + '\n'); process.exit(1); });
