'use strict';
/* AS NOTAS × A CONTABILIDADE (24/12/2026 — lib/dre-notas-apurado), com o código de produção. A: a conta · B: a rota, com as peças de verdade · C: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { comparar } = require('../lib/dre-notas-apurado'), DC = require('../lib/dre-config'), DT = require('../lib/dre-tributos'), N = require('../lib/dre-notas');
const cfg = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] }), trib = (m) => DT.doMes(cfg, { revisao: 0, mudancas: [] }, m);
(async () => {
  /* ═══ A ═══ */
  const g = (v, d) => [{ id: 'vendas', impostos: v }, { id: 'devolucoes', impostos: d || {} }, { id: 'compras', impostos: { icms: 777, ipi: 777 } }, { id: 'outras_saidas', impostos: { icms: 999 } }], um = (v, d, a, m) => comparar(g(v, d), trib(m || '2027-01'), a || {}), ap = (n) => ({ debito: n });
  assert.deepStrictEqual(um({ icms: 50000 }, { icms: 8000 }, { icms: ap(42000) }), [{ id: 'icms', nome: 'ICMS próprio', vendas: 50000, devolucoes: 8000, notas: 42000, apurado: 42000, diferenca: 0, bate: true, sem_devolucao: false }], 'só venda menos devolução: compra e outras saídas ficam fora');
  assert.deepStrictEqual([100, -100, 101, -101].map((x) => um({ icms: 50000 }, null, { icms: ap(50000 + x) })[0]).map((x) => [x.diferenca, x.bate]), [[100, true], [-100, true], [101, false], [-101, false]]);
  assert.deepStrictEqual([um({ icms: 50000 }, { icms: 8000 }, { icms: ap(50050) })[0].sem_devolucao, um({ icms: 50000 }, { icms: 50 }, { icms: ap(50000) })[0].sem_devolucao, um({ icms: 50000 }, null, { icms: ap(60000) })[0].sem_devolucao, um({ icms: 50000 }, { icms: 8000 }, { icms: ap(60000) })[0].sem_devolucao], [true, false, false, false]);
  { const x = um({}, null, { pis: ap(900) })[0]; assert.deepStrictEqual([x.id, x.vendas, x.notas, x.diferenca, x.bate], ['pis', null, null, null, null], 'imposto que as notas não trazem não é zero'); }
  { const x = um({ pis: 0 }, null, { pis: ap(0) })[0]; assert.deepStrictEqual([x.notas, x.diferenca, x.bate], [0, 0, true], 'zero escrito é zero'); }
  { const x = um({ difal: 300 })[0]; assert.deepStrictEqual([x.apurado, x.diferenca, x.bate], [null, null, null], 'sem o apurado não há diferença'); }
  assert.deepStrictEqual([um({ cbs: 10, ibs: 1, pis: 5 }).map((x) => x.id), um({ cbs: 10, ibs: 1, pis: 5 }, null, null, '2027-03').map((x) => x.id)], [['pis'], ['cbs', 'ibs']], 'a CBS de janeiro é teste; em março o PIS acabou');
  assert.deepStrictEqual(um({ st: 5, difal: 2, fcp: 1, icms: 9, ipi: 3, cofins: 4 }).map((x) => [x.id, x.notas]), [['icms', 9], ['difal', 2], ['fcp', 1], ['icms-st', 5], ['ipi', 3], ['cofins', 4]]);
  /* ═══ B ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nap-')), T0 = Date.parse('2027-02-10T15:00:00Z'), EU = '11222333000181', dv = (c) => { let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += +c[i] * p; const r = s % 11; return c + (r < 2 ? 0 : 11 - r); };
  const nota = (n, mes, tp, cfop, icms) => { const k = dv('35' + mes.slice(2).replace('-', '') + EU + '55001' + String(n).padStart(9, '0') + '112345678'); return Buffer.from('<nfeProc><NFe><infNFe Id="NFe' + k + '"><ide><serie>1</serie><nNF>' + n + '</nNF><dhEmi>' + mes + '-05T10:00:00-03:00</dhEmi><tpNF>' + tp + '</tpNF><tpAmb>1</tpAmb><finNFe>1</finNFe></ide><emit><CNPJ>' + EU + '</CNPJ></emit><dest><CPF>12345678909</CPF></dest><det nItem="1"><prod><cProd>S</cProd><CFOP>' + cfop + '</CFOP><qCom>1</qCom><vProd>100.00</vProd><indTot>1</indTot></prod><imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>100.00</vBC><pICMS>18.00</pICMS><vICMS>' + icms + '</vICMS></ICMS00></ICMS></imposto></det><total><ICMSTot><vProd>100.00</vProd><vNF>100.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>' + k + '</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>'); };
  const r = await N.importar(dir, '11222333', [nota(1, '2027-01', 1, '5102', '18.00'), nota(2, '2027-01', 1, '5102', '18.00'), nota(3, '2027-01', 0, '1202', '18.00'), nota(4, '2026-12', 1, '5102', '18.00')].map((c, i) => ({ nome: '#' + i, conteudo: c }))); assert.deepStrictEqual([r.novas, r.recusados], [4, []]);
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async (q) => q.corpo, validarSessao: (c) => c, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: dir, ligado: true, cnpjDaEmpresa: () => EU, agora: () => T0 });
  const pede = async (m, u, corpo) => { const res = { writeHead: (st) => { res.st = st; }, end: (b) => { res.fim = b; }, setHeader: () => {} }; await rota({ corpo, headers: { cookie: 'chefe', host: 'x' } }, res, new URL('http://x/g' + u), m); return res; };
  const log = console.log; console.log = () => {}; let html;
  try {
    assert.strictEqual((await pede('POST', '/dre-config-salvar', { revisao: 0, config: cfg })).st, 200);
    assert.deepStrictEqual((await pede('GET', '/dre-notas-ler?mes=2026-12')).corpo.comparacao, null, 'no Simples não se compara');
    const ler = async () => (await pede('GET', '/dre-notas-ler?mes=2027-01')).corpo; assert.deepStrictEqual((await ler()).comparacao.linhas.map((x) => [x.id, x.vendas, x.notas, x.apurado]), [['icms', 3600, 1800, null]]);
    assert.strictEqual((await pede('POST', '/dre-apurados-gravar', { revisao: 0, tributo: 'icms', competencia: '2027-01', debito: 3600 })).st, 200); assert.deepStrictEqual((await ler()).comparacao.linhas.map((x) => [x.apurado, x.diferenca, x.bate, x.sem_devolucao]), [[3600, 1800, false, true]]);
    const ruim = async (a) => { const f = path.join(dir, a), t = fs.existsSync(f) ? fs.readFileSync(f) : null; fs.writeFileSync(f, '{'); const c = await ler(); if (t) fs.writeFileSync(f, t); else fs.unlinkSync(f); return c; };
    for (const a of ['dre-apurados.json', 'dre-tributos.json', path.basename(DC.arquivo(dir))]) { const c = await ruim(a); assert.ok(c.ok && c.comparacao.erro && !c.comparacao.linhas && c.resumo.notas === 3, a + ' estragado: as notas aparecem, a comparação diz que não deu'); }
    html = (await pede('GET', '/dre-notas')).fim;
    /* ═══ C ═══ */
    const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', addEventListener() {}, classList: { toggle() {}, add() {}, remove() {} } });
    const abre = async (corpo) => { new Function('document', 'window', 'location', 'history', 'fetch', 'addEventListener', js)({ getElementById: el, addEventListener() {}, body: el('body'), querySelectorAll: () => [] }, { addEventListener() {} }, { search: '', pathname: '/g' }, { replaceState() {} }, async () => ({ ok: true, status: 200, json: async () => corpo }), () => {}); await new Promise((s) => setTimeout(s, 5)); return els.vista.innerHTML; };
    const c = await ler(); let v = await abre(c); assert.ok(/não descontou as devoluções/.test(v) && /<td class="ruim"><i>Diferença<\/i>\+18,00/.test(v) && !/se informa no/.test(v), v.slice(0, 900));
    v = await abre(Object.assign({}, c, { comparacao: { erro: '<b>x' } })); assert.ok(/Não comparei com a contabilidade: &lt;b/.test(v)); v = await abre(Object.assign({}, c, { comparacao: null })); assert.ok(!/ontabilidade/.test(v));
  } finally { console.log = log; }
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ notas × contabilidade: a conta, a rota e a tela');
})().catch((e) => { process.stderr.write(String((e && e.stack) || e) + '\n'); process.exit(1); });
