'use strict';
/* A INSCRIÇÃO ESTADUAL POR ESTADO (24/12/2026 — lib/dre-ie), com o código de produção. A: marcar · B: o disco · C: separar o DIFAL das notas · D: as rotas e as telas */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const IE = require('../lib/dre-ie'), N = require('../lib/dre-notas');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ie-')), arq = IE.arquivo(dir), T0 = Date.parse('2026-12-24T21:00:00Z');
const rev = () => IE.ler(arq).estado.revisao, est = () => IE.ler(arq).estado, marca = (ufs, tem, dia, o) => IE.gravar(arq, Object.assign({ revisao: rev(), ufs, tem, dia }, o), 'chefe', T0);
(async () => {
  /* ═══ A ═══ */
  assert.strictEqual(new Set(IE.UFS).size, 27); assert.deepStrictEqual([est(), IE.temEm(est(), 'RJ', '2027-01-01')], [{ revisao: 0, ufs: {}, historico: [] }, false], 'ninguém marcou = sem IE');
  assert.ok(marca(['RJ', 'ES'], true, '2027-01-15').ok); assert.deepStrictEqual(['2027-01-14', '2027-01-15', '2030-01-01'].map((d) => IE.temEm(est(), 'RJ', d)), [false, true, true]);
  assert.ok(marca(['RJ'], true, '2027-02-01').ok); assert.deepStrictEqual([est().ufs.RJ, est().ufs.ES], [[{ de: '2027-02-01', ate: null }], [{ de: '2027-01-15', ate: null }]], 'marcar de novo corrige a data, e só daquele estado');
  assert.ok(marca(['RJ'], false, '2027-06-01').ok); assert.deepStrictEqual(['2027-05-31', '2027-06-01'].map((d) => IE.temEm(est(), 'RJ', d)), [true, false], 'acabou: até a véspera');
  assert.ok(/já teve a inscrição até 31\/05\/2027/.test(marca(['RJ'], true, '2027-05-31').erro)); assert.ok(marca(['RJ'], true, '2027-08-01').ok); assert.strictEqual(est().ufs.RJ.length, 2, 'voltou a ter');
  assert.ok(/já teve/.test(marca(['RJ'], true, '2027-03-01').erro), 'corrigir a data não passa por cima do período de antes');
  assert.ok(marca(['ES'], false, '2027-01-15').ok); assert.strictEqual(est().ufs.ES, undefined, 'a marca errada sai');
  const antes = fs.readFileSync(arq, 'utf8');
  for (const [o, re] of [[{ revisao: 0 }, /outra pessoa/], [{ revisao: '1' }, /revisão/], [{ ufs: [] }, /escolha/], [{ ufs: ['XX'] }, /escolha/], [{ ufs: ['constructor'] }, /escolha/], [{ ufs: ['MG', 'MG'] }, /escolha/], [{ ufs: 'MG' }, /escolha/], [{ tem: 'sim' }, /tem ou não/], [{ dia: '2027-02-30' }, /que dia/], [{ dia: '' }, /que dia/], [{ tem: false }, /nada mudou/], [{ ufs: ['RJ'], dia: '2027-08-01' }, /nada mudou/]]) { const r = marca(['MG'], true, '2027-01-01', o); assert.ok(!r.ok && re.test(r.erro), JSON.stringify([o, r])); }
  assert.strictEqual(marca(['MG'], true, '2027-01-01', { revisao: 0 }).status, 409); assert.strictEqual(fs.readFileSync(arq, 'utf8'), antes, 'recusado não grava');
  { const r = marca(['MG', 'RJ'], true, '2027-08-01'); assert.deepStrictEqual(r.estado.historico[r.estado.historico.length - 1], { ufs: ['MG'], tem: true, dia: '2027-08-01', por: 'chefe', em: '2026-12-24T21:00:00.000Z' }, 'o histórico diz só o que mudou'); }
  { const a = fs.readFileSync(arq, 'utf8'), r = marca(['BA', 'RJ'], true, '2027-03-01'); assert.ok(!r.ok); assert.strictEqual(fs.readFileSync(arq, 'utf8'), a, 'um estado recusado: nenhum grava'); }
  /* ═══ B ═══ */
  for (const t of ['{', '[]', '{"revisao":1,"ufs":{},"historico":[]}', '{"revisao":0,"ufs":{"RJ":[{"de":"2027-01-01","ate":null},{"de":"2027-02-01","ate":null}]},"historico":[]}', '{"revisao":0,"ufs":{"XX":[]},"historico":[]}']) { const a = path.join(dir, 'x.json'); fs.writeFileSync(a, t); assert.ok(!IE.ler(a).ok, t); assert.strictEqual(IE.gravar(a, { revisao: 0, ufs: ['MG'], tem: true, dia: '2027-01-01' }, 'x').status, 500); assert.strictEqual(fs.readFileSync(a, 'utf8'), t, 'o estragado não é trocado'); }
  { const rn = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); }; const a = fs.readFileSync(arq, 'utf8'); try { assert.ok(/ENOSPC.*nada foi mudado/.test(marca(['BA'], true, '2027-01-01').erro)); } finally { fs.renameSync = rn; } assert.strictEqual(fs.readFileSync(arq, 'utf8'), a); }
  /* ═══ C ═══ */
  const dv = (c) => { let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += +c[i] * p; const r = s % 11; return c + (r < 2 ? 0 : 11 - r); }, EU = '11222333000181';
  const nota = (n, uf, dia, difal, o) => { const x = Object.assign({ tp: 1, cfop: '6108', emit: EU, dest: '<CPF>12345678909</CPF>' }, o), k = dv('352701' + x.emit + '55001' + String(n).padStart(9, '0') + '112345678');
    return '<nfeProc><NFe><infNFe Id="NFe' + k + '"><ide><serie>1</serie><nNF>' + n + '</nNF><dhEmi>' + dia + 'T10:00:00-03:00</dhEmi><tpNF>' + x.tp + '</tpNF><tpAmb>1</tpAmb><finNFe>1</finNFe></ide><emit><CNPJ>' + x.emit + '</CNPJ></emit><dest>' + x.dest + '<enderDest>' + (uf ? '<UF>' + uf + '</UF>' : '') + '</enderDest></dest>' +
      [1, 2].map((i) => '<det nItem="' + i + '"><prod><cProd>S</cProd><CFOP>' + x.cfop + '</CFOP><qCom>1</qCom><vProd>50.00</vProd><indTot>1</indTot></prod><imposto>' + (difal ? '<ICMSUFDest><vICMSUFDest>' + difal + '</vICMSUFDest><vFCPUFDest>1.00</vFCPUFDest></ICMSUFDest>' : '') + '</imposto></det>').join('') + '<total><ICMSTot><vProd>100.00</vProd><vNF>100.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>' + k + '</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>'; };
  const xs = [nota(1, 'BA', '2027-01-05', '7.00'), nota(2, 'BA', '2027-01-06', '7.00'), nota(3, 'MG', '2027-01-09', '5.00'), nota(4, 'MG', '2027-01-10', '5.00'), nota(5, 'SP', '2027-01-10', null, { cfop: '5102' }), nota(6, 'RS', '2027-01-10', '9.00', { tp: 0, cfop: '2202' }), nota(7, null, '2027-01-11', '2.00'), nota(8, 'PR', '2027-01-11', '3.00', { cfop: '6949' }), nota(9, 'PR', '2027-01-11', '3.00', { emit: '99888777000166', dest: '<CNPJ>' + EU + '</CNPJ>' })];
  const r = await N.importar(dir, '11222333', xs.map((x, i) => ({ nome: '#' + i, conteudo: Buffer.from(x) }))); assert.deepStrictEqual([r.novas, r.recusados], [9, []]);
  const difal = N.doMes(dir, '2027-01').difal; assert.deepStrictEqual(difal, { BA: { '2027-01-05': { notas: 1, valor: 1600 }, '2027-01-06': { notas: 1, valor: 1600 } }, MG: { '2027-01-09': { notas: 1, valor: 1200 }, '2027-01-10': { notas: 1, valor: 1200 } }, '?': { '2027-01-11': { notas: 1, valor: 600 } } }, 'só venda nossa com DIFAL; DIFAL + FCP dos itens; a nota conta uma vez');
  const com = { ufs: { MG: [{ de: '2027-01-10', ate: null }] } };
  assert.deepStrictEqual(IE.separar(difal, com), [{ uf: 'BA', mensal: false, notas: 2, valor: 3200 }, { uf: 'MG', mensal: false, notas: 1, valor: 1200 }, { uf: '?', mensal: false, notas: 1, valor: 600 }, { uf: 'MG', mensal: true, notas: 1, valor: 1200 }], 'a IE que saiu no meio do mês');
  /* ═══ D ═══ */
  const logs = [], rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async (q) => q.corpo, validarSessao: (c) => c, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: dir, ligado: true, cnpjDaEmpresa: () => EU, agora: () => T0 });
  const pede = async (m, u, corpo, h) => { const res = { writeHead: (st) => { res.st = st; }, end: (b) => { res.fim = b; }, setHeader: () => {} }; await rota({ corpo, headers: Object.assign({ cookie: 'chefe', host: 'x' }, h) }, res, new URL('http://x/g' + u), m); return res; };
  const log = console.log; console.log = (t) => logs.push(String(t));
  try {
    for (const [m, u] of [['GET', '/dre-ie-ler'], ['POST', '/dre-ie-gravar']]) assert.strictEqual((await pede(m, u, {}, { cookie: 'zé' })).st, 404);
    assert.strictEqual((await pede('POST', '/dre-ie-gravar', {}, { origin: 'https://outro' })).st, 403); assert.strictEqual((await pede('GET', '/dre-ie-gravar')).st, 405);
    const l = (await pede('GET', '/dre-ie-ler')).corpo; assert.deepStrictEqual([l.revisao, l.todas.length, l.ufs.MG], [rev(), 27, [{ de: '2027-08-01', ate: null }]]);
    const g = await pede('POST', '/dre-ie-gravar', { revisao: l.revisao, ufs: ['BA'], tem: true, dia: '2027-01-06' }); assert.deepStrictEqual([g.st, g.corpo.revisao, g.corpo.ufs.BA[0].de], [200, l.revisao + 1, '2027-01-06']); assert.strictEqual((await pede('POST', '/dre-ie-gravar', { revisao: l.revisao, ufs: ['BA'], tem: true, dia: '2027-01-06' })).st, 409);
    const n = (await pede('GET', '/dre-notas-ler?mes=2027-01')).corpo; assert.deepStrictEqual(n.difal.linhas.filter((x) => x.uf === 'BA').map((x) => [x.mensal, x.valor]), [[false, 1600], [true, 1600]]); assert.strictEqual(n.resumo.difal, undefined); assert.ok(N.doMes(dir, '2027-01').difal.BA, 'o resumo guardado fica inteiro');
    fs.writeFileSync(arq, '{'); const e = (await pede('GET', '/dre-notas-ler?mes=2027-01')).corpo; assert.ok(e.ok && /estragado/.test(e.difal.erro) && !e.difal.linhas, 'sem saber da IE, não diz que é GNRE'); assert.strictEqual((await pede('GET', '/dre-ie-ler')).st, 500);
    for (const t of ['/dre-configuracao', '/dre-notas']) { const h = (await pede('GET', t)).fim; for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]); }
  } finally { console.log = log; }
  assert.strictEqual(logs.filter((x) => /inscrição estadual/.test(x)).length, 1);
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ inscrição estadual por estado: marcar, corrigir, encerrar, separar o DIFAL, rotas');
})().catch((e) => { process.stderr.write(String((e && e.stack) || e) + '\n'); process.exit(1); });
