'use strict';
/* scripts/teste-conector-financas.js — A CONSULTA `financeiro_guardado` DO CONECTOR (26/12/2026, F3 de docs/NORTE-FINANCAS.md). O dono: "As NFs de serviço eu
   subi no finanças, consulte la". A guarda do DRE, a rota, o arquivo no disco, a leitura da planilha e a consulta são os de PRODUÇÃO; de mentira, só os arquivos.
   O que segura: o que está guardado aparece por mês, com o que falta; a nota de serviço é lida linha por linha; o que não deu pra ler é DITO, nunca some da conta;
   o nome e a observação saem (o dono, 26/12: "ver tudo leitura 100%"), com CPF, e-mail e telefone cobertos; quem subiu e o conteúdo do extrato, não; loja sem o DRE não vira "nada guardado"; e a consulta não grava nada. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Zip = require('adm-zip');
process.env.ADMIN_KEY = 'chave-do-teste';
const F = require('../lib/financas-arquivo'), K = require('../lib/conector-leitura-consultas'), C = require('../lib/conector-leitura-financas');
const T0 = Date.parse('2026-12-26T12:00:00Z'), PED = (n) => '15000000001' + String(n).padStart(5, '0');
const TOPO = ['Data', 'Lojista', 'ID do Pedido', 'Forma de pagamento', 'Parcelamento', 'Valor da comissão'];
const celula = (v) => (v == null ? '<c/>' : typeof v === 'number' ? '<c><v>' + v + '</v></c>' : '<c t="inlineStr"><is><t>' + v + '</t></is></c>');
const planilha = (linhas) => { const z = new Zip(); z.addFile('xl/workbook.xml', Buffer.from('<x/>')); z.addFile('xl/worksheets/sheet1.xml', Buffer.from('<sheetData>' + linhas.map((l) => '<row>' + l.map(celula).join('') + '</row>').join('') + '</sheetData>')); return z.toBuffer(); };
const nota = (l) => planilha([TOPO].concat(l.map(([d, p, v]) => [d, 'MARIA DE TAL 12345678900', p, 'Pix', '0', v])));
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'con-fin-')); dirs.push(d); return d; };
const retrato = (d) => { const o = {}; for (const f of fs.readdirSync(path.join(d, 'financas')).sort()) { const s = fs.statSync(path.join(d, 'financas', f)); o[f] = s.mtimeMs + ':' + s.size; } return o; };

(async () => {
  const mundo = (dir, o) => {
    const m = Object.assign({ caminhos: [], ligado: true, chave: 'chave-do-teste' }, o);
    const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, x) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(x)); }, readBody: async () => null, validarSessao: () => null, lerChaveAdmin: (req) => req.headers['x-admin-key'], marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: () => false, CACHE_DIR: dir, ligado: m.ligado, agora: () => T0 });
    m.rota = async (q, metodo, cab) => { const res = { setHeader: () => {} }; await rota({ headers: cab || { 'x-admin-key': m.chave } }, res, new URL('http://x/g/financas-consulta' + q), metodo || 'GET'); return res; };
    const con = K.criar({ empresas: () => [{ id: 'girassol', nome: 'Magazine Girassol', prefixo: '/g' }], chamar: async (metodo, caminho, corpo) => { m.caminhos.push(metodo + ' ' + caminho); assert.strictEqual(corpo, null); if ('quebra' in m) return m.quebra; const r = await m.rota(new URL('http://x' + caminho).search, metodo); return { status: r.st, corpo: r.corpo }; } });
    m.ver = (args) => con.executar('financeiro_guardado', Object.assign({ empresa: 'girassol' }, args)); m.con = con; return m;
  };
  const dir = pasta(), poe = async (nome, b, muda) => { const p = await F.preparar({ nome, conteudo: b }); assert.ok(p.ok, p.erro); const g = F.guardar(dir, Object.assign(p, muda), b, 'Fulana', T0); assert.ok(g.ok && !g.ja); return g.doc.id; };

  /* ═══ nada guardado, e o que há por ano ═══ */
  let m = mundo(dir), r = await m.ver();
  assert.deepStrictEqual([r.ok, r.periodo, r.total_de_arquivos, r.arquivos, r.chega_todo_mes, r.notas_de_servico_do_magalu, m.caminhos], [true, '2026', 0, [], [], undefined, ['GET /g/financas-consulta']]); assert.ok(/não tudo o que existe/.test(r.leia));
  const N1 = await poe('6b2f98.xlsx', nota([['05/10/2026', PED(1), 'R$ 100,10'], ['06/10/2026', PED(1), '-R$ 89,99'], ['07/10/2026', Number(PED(2)), 7.5]]));
  const N2 = await poe('6b2f99.xlsx', nota([['06/10/2026', PED(1), '-R$ 30,00'], [46302, PED(3), 'R$ 1.200,00']]));
  const EX = await poe('Extrato de João da Silva 08.2026.txt', Buffer.from('extrato 01/08/2026 Pix de João da Silva'), { de: '2026-08', ate: '2026-08', origem: 'mercado-pago', tipo: 'extrato' });
  const DOC = await poe('Contrato social Fulana 123.456.789-09.txt', Buffer.from('contrato'), { de: null, ate: null, geral: true, origem: 'outro', tipo: 'documento' });
  const TIR = await poe('tirado.xlsx', nota([['08/10/2026', PED(1), 'R$ 999,00']]));
  assert.ok(F.mudar(dir, { id: EX, rev: 1, acao: 'mudar', de: '2026-08', origem: 'mercado-pago', tipo: 'extrato', obs: 'conferir com o contador (11) 98888-7777 conta@teste.com' }, 'Fulana', T0).ok && F.mudar(dir, { id: TIR, rev: 1, acao: 'tirar' }, 'Fulana', T0).ok);
  const antes = retrato(dir);
  m = mundo(dir); r = await m.ver({ ano: '2026' });
  assert.deepStrictEqual(r.arquivos.map((x) => [x.id, x.de_quem, x.o_que_e, x.de, x.da_empresa, x.formato]), [[N1, 'Magalu', 'Nota de serviço', '2026-10', false, 'xlsx'], [N2, 'Magalu', 'Nota de serviço', '2026-10', false, 'xlsx'], [EX, 'Mercado Pago', 'Extrato', '2026-08', false, 'txt'], [DOC, 'Outro', 'Documento da empresa', null, true, 'txt']], 'o tirado não aparece');
  assert.deepStrictEqual(r.chega_todo_mes, [{ de_quem: 'Mercado Pago', o_que_e: 'Extrato', arquivos_por_mes: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], meses_que_faltam: [9, 10, 11] }, { de_quem: 'Magalu', o_que_e: 'Nota de serviço', arquivos_por_mes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0], meses_que_faltam: [11] }]);
  assert.deepStrictEqual(r.arquivos.slice(1).map((x) => [x.nome, x.observacao]), [['Magalu - nota de serviço - 10-2026 - R$ 1.170,00 - 2 pedidos.xlsx', null], ['Extrato de João da Silva 08.2026.txt', 'conferir com o contador [telefone] [e-mail]'], ['Contrato social Fulana [CPF].txt', null]]); assert.ok(!r.arquivos.some((x) => 'nota' in x)); assert.deepStrictEqual((await m.ver({ ano: '2025' })).arquivos.map((x) => x.id), [DOC]);

  /* ═══ o mês: as notas por dentro ═══ */
  m = mundo(dir); r = await m.ver({ mes: '2026-10' });
  assert.deepStrictEqual([r.periodo, r.arquivos.map((x) => x.id), r.notas_de_servico_do_magalu, r.linhas, r.chega_todo_mes], ['2026-10', [N1, N2], [{ id: N1, lida: true, total: 17.61, pedidos: 2, linhas: 3 }, { id: N2, lida: true, total: 1170, pedidos: 2, linhas: 2 }], undefined, undefined]); assert.ok(/negativo = abatido/.test(r.leia_as_notas));
  r = await m.ver({ mes: '2026-10', linhas: true });
  assert.deepStrictEqual([r.total_de_linhas, r.soma_das_linhas, r.pagina, r.total_paginas, r.linhas], [5, 1187.61, 1, 1, [{ nota: N1, dia: '2026-10-05', pedido: PED(1), valor: 100.1 }, { nota: N1, dia: '2026-10-06', pedido: PED(1), valor: -89.99 }, { nota: N1, dia: '2026-10-07', pedido: PED(2), valor: 7.5 }, { nota: N2, dia: '2026-10-06', pedido: PED(1), valor: -30 }, { nota: N2, dia: '2026-10-07', pedido: PED(3), valor: 1200 }]]);
  r = await m.ver({ mes: '2026-10', pedido: PED(1) }); assert.deepStrictEqual([r.pedido, r.total_de_linhas, r.soma_das_linhas, r.linhas.map((x) => x.nota)], [PED(1), 3, -19.89, [N1, N1, N2]]);
  r = await m.ver({ mes: '2026-10', pedido: '999' }); assert.deepStrictEqual([r.ok, r.total_de_linhas, r.soma_das_linhas, r.linhas], [true, 0, null, []], 'nenhuma linha não é soma zero');
  assert.deepStrictEqual((await m.ver({ mes: '2026-08', linhas: 'true' })).notas_de_servico_do_magalu, []);
  assert.deepStrictEqual(m.caminhos, ['?mes=2026-10', '?mes=2026-10&linhas=1&pagina=1', '?mes=2026-10&linhas=1&pagina=1&pedido=' + PED(1), '?mes=2026-10&linhas=1&pagina=1&pedido=999', '?mes=2026-08&linhas=1&pagina=1'].map((x) => 'GET /g/financas-consulta' + x));

  /* ═══ nada do conteúdo do extrato, do lojista, nem de quem subiu; e nada foi gravado ═══ */
  for (const a of [{}, { mes: '2026-10', linhas: true }, { mes: '2026-08' }]) { const v = await m.ver(a), t = JSON.stringify(v); assert.ok(!/MARIA|12345678900|Pix|"por"|"sha"|98888|conta@teste|123\.456\.789/.test(t), t.slice(0, 300)); assert.ok(!/"por"|"sha"|Pix|MARIA/.test(JSON.stringify((await m.rota(a.mes ? '?mes=' + a.mes + (a.linhas ? '&linhas=1' : '') : '')).corpo))); }
  assert.deepStrictEqual(retrato(dir), antes, 'consultar não mexe no disco');

  /* ═══ a nota que não dá pra ler é dita ═══ */
  { const e = pasta(); fs.cpSync(path.join(dir, 'financas'), path.join(e, 'financas'), { recursive: true });
    const outra = planilha([['Coluna', 'Qualquer'], ['01/10/2026', 'x']]), g = F.guardar(e, Object.assign(await F.preparar({ nome: 'x.xlsx', conteudo: outra }), { de: '2026-10', ate: '2026-10', origem: 'magalu', tipo: 'nfs' }), outra, 'x', T0); assert.ok(g.ok);
    const semValor = nota([['09/10/2026', PED(4), null], ['10/10/2026', PED(4), 'R$ 1,00']]), h = F.guardar(e, await F.preparar({ nome: 'y.xlsx', conteudo: semValor }), semValor, 'x', T0);
    fs.writeFileSync(path.join(e, 'financas', N1 + '.xlsx'), 'trocado');
    r = await mundo(e).ver({ mes: '2026-10', linhas: true });
    assert.deepStrictEqual(r.notas_de_servico_do_magalu, [{ id: N1, lida: false, motivo: 'o arquivo no disco não é o que foi guardado' }, { id: N2, lida: true, total: 1170, pedidos: 2, linhas: 2 }, { id: g.doc.id, lida: false, motivo: 'este arquivo não é a planilha de nota de serviço do Magalu' }, { id: h.doc.id, lida: true, total: null, pedidos: 1, linhas: 2 }]);
    assert.deepStrictEqual([r.total_de_linhas, r.soma_das_linhas, r.linhas[2]], [4, null, { nota: h.doc.id, dia: '2026-10-09', pedido: PED(4), valor: null }], 'faltou um valor: sem soma, não uma soma menor');
    fs.writeFileSync(path.join(e, 'financas', 'indice.json'), '{'); r = await mundo(e).ver(); assert.ok(r.ok === false && /estragada/.test(r.erro), 'lista estragada não é "nada guardado"'); }
  /* muitas notas no mês: as que passam do teto são ditas */
  { const e = pasta(); for (let i = 0; i < 42; i++) { const b = nota([['01/10/2026', PED(100 + i), 'R$ 1,00']]); assert.ok(F.guardar(e, await F.preparar({ nome: i + '.xlsx', conteudo: b }), b, 'x', T0).ok); }
    r = await mundo(e).ver({ mes: '2026-10', linhas: true }); assert.deepStrictEqual([r.total_de_linhas, r.notas_de_servico_do_magalu.filter((x) => !x.lida).map((x) => x.motivo)], [40, Array(2).fill('são mais de 40 notas neste mês: esta não foi lida')]); }
  /* as páginas são cortadas na ROTA (Codex #2114: a resposta por dentro tem teto de 8 MB, e o mês inteiro ia nela) */
  { const e = pasta(), P = C.POR_PAGINA, muitas = (n, de) => nota(Array.from({ length: n }, (_, i) => ['01/10/2026', PED(de + i), 'R$ 0,01']));
    for (const b of [muitas(P - 1, 0), muitas(3, 20000), muitas(P, 30000)]) assert.ok(F.guardar(e, await F.preparar({ nome: 'x.xlsx', conteudo: b }), b, 'x', T0).ok);
    const w = mundo(e), v = (o) => w.ver(Object.assign({ mes: '2026-10', linhas: true }, o)), p1 = await v(), p2 = await v({ pagina: 2 }), p3 = await v({ pagina: 3 }), fim = await v({ pagina: 4 });
    assert.deepStrictEqual([p1, p2, p3].map((x) => [x.pagina, x.total_paginas, x.linhas.length, x.total_de_linhas, x.soma_das_linhas, x.linhas[0].nota + ' ' + x.linhas[0].pedido]), [[1, 3, P, 2 * P + 2, 10.02, 'F1 ' + PED(0)], [2, 3, P, 2 * P + 2, 10.02, 'F2 ' + PED(20001)], [3, 3, 2, 2 * P + 2, 10.02, 'F3 ' + PED(30000 + P - 2)]]);
    assert.strictEqual(new Set([p1, p2, p3].flatMap((x) => x.linhas.map((l) => l.pedido))).size, 2 * P + 2, 'nenhuma linha repetida nem perdida'); assert.ok(fim.ok === false && /são 3/.test(fim.erro));
    const cru = (await w.rota('?mes=2026-10&linhas=1&pagina=2')).corpo; assert.deepStrictEqual([cru.linhas.linhas.length, cru.notas.length, cru.notas.some((x) => 'linhas' in x)], [P, 3, false], 'da rota só sai a página pedida');
    const um = (await w.rota('?mes=2026-10&linhas=1&pedido=' + PED(20001))).corpo; assert.deepStrictEqual([um.linhas.total, um.linhas.linhas], [1, [{ nota: 'F2', dia: '2026-10-01', pedido: PED(20001), valor: 0.01 }]]); }

  /* muito arquivo no mês: a lista vai em páginas, cabe na resposta do conector (400 mil letras), e a nota que está noutra página é lida do mesmo jeito (Codex #2118) */
  { const e = pasta(), N = C.ARQUIVOS_POR_PAGINA, ind = path.join(e, 'financas', 'indice.json'), b = nota([['01/10/2026', PED(1), 'R$ 5,00']]); assert.ok(F.guardar(e, await F.preparar({ nome: 'n.xlsx', conteudo: b }), b, 'x', T0).ok);
    const j = JSON.parse(fs.readFileSync(ind, 'utf8')), um = j.docs[0], outros = Array.from({ length: 2 * N + 4 }, (_, i) => Object.assign({}, um, { id: 'F' + (i + 1), sha: 's' + i, ext: 'pdf', origem: 'outro', tipo: 'boleto', nome: 'Boleto do fornecedor de embalagem ' + (i + 1) + ' com um nome bem comprido.pdf', obs: 'x'.repeat(300) })); j.docs = outros.concat(Object.assign({}, um, { id: 'F' + (outros.length + 1) })); j.seq = j.docs.length;
    fs.renameSync(path.join(e, 'financas', 'F1.xlsx'), path.join(e, 'financas', 'F' + j.seq + '.xlsx')); fs.writeFileSync(ind, JSON.stringify(j)); const w = mundo(e), ids = [];
    for (const p of [1, 2, 3]) { r = await w.ver({ mes: '2026-10', linhas: true, pagina_dos_arquivos: p }); assert.deepStrictEqual([r.ok, r.total_de_arquivos, r.pagina_dos_arquivos, r.total_paginas_dos_arquivos, r.arquivos.length, r.notas_de_servico_do_magalu.length, r.soma_das_linhas], [true, 2 * N + 5, p, 3, p < 3 ? N : 5, 1, 5]); assert.ok(JSON.stringify(r).length < 200000, 'cabe na resposta'); ids.push(...r.arquivos.map((x) => x.id)); }
    assert.deepStrictEqual(ids, j.docs.map((x) => x.id)); assert.ok(/são 3/.test((await w.ver({ pagina_dos_arquivos: 4 })).erro)); r = await w.ver({ pagina_dos_arquivos: 3 }); assert.deepStrictEqual([r.arquivos.length, r.chega_todo_mes.length, w.caminhos.pop()], [5, 1, 'GET /g/financas-consulta?arquivos=3']); }

  /* ═══ pedido torto não vira caminho; a guarda; e a resposta torta ═══ */
  for (const a of [{ mes: '2026-13' }, { mes: '2026-10&ano=2026' }, { ano: '26' }, { ano: '2026', mes: '2026-10' }, { linhas: true }, { mes: '2026-10', linhas: 'sim' }, { pedido: PED(1) }, { mes: '2026-10', pedido: 'LU-1' }, { mes: '2026-10', linhas: true, pagina: 0 }, { mes: '2026-10', pagina: 2 }, { ano: {} }, { pagina_dos_arquivos: 0 }, { mes: '2026-10', pagina_dos_arquivos: '1.5' }]) { m = mundo(dir); r = await m.ver(a); assert.deepStrictEqual([r.ok, m.caminhos.length], [false, 0], JSON.stringify(a)); }
  m = mundo(dir); for (const q of ['?mes=x', '?ano=26', '?ano=2026&mes=2026-10', '?linhas=1', '?ano=2026&linhas=1', '?mes=2026-10&linhas=1&pagina=0', '?mes=2026-10&linhas=1&pagina=x', '?mes=2026-10&linhas=1&pedido=LU-1', '?mes=2026-10&pagina=2', '?mes=2026-10&pedido=1', '?arquivos=0', '?mes=2026-10&arquivos=x']) assert.strictEqual((await m.rota(q)).st, 400, q);
  assert.deepStrictEqual([(await m.rota('', 'GET', {})).st, (await m.rota('', 'GET', { 'x-admin-key': 'outra' })).st, (await m.rota('', 'POST')).st], [404, 404, 405], 'só o admin, e só leitura');
  r = await mundo(dir, { ligado: false }).ver(); assert.ok(r.ok === false && /não tem o Financeiro ligado/.test(r.erro), 'loja sem o DRE não é "nada guardado"');
  for (const quebra of [null, { status: 500, corpo: { ok: false, erro: 'x' } }, { status: 200, corpo: { ok: false } }, { status: 200, corpo: { ok: true } }, { status: 200, corpo: { ok: true, docs: [] } }, { status: 200, corpo: { ok: true, docs: [], quadro: [], total_docs: 0 } }, { status: 200, corpo: { ok: true, docs: [], notas: [], total_docs: 0 } }, { status: 200, corpo: { ok: true, docs: [], notas: [], quadro: [] } }]) assert.strictEqual((await mundo(dir, { quebra }).ver()).ok, false, JSON.stringify(quebra));
  { const semLinhas = { status: 200, corpo: { ok: true, mes: '2026-10', docs: [], total_docs: 0, notas: [], quadro: [], linhas: null } }; r = await mundo(dir, { quebra: semLinhas }).ver({ mes: '2026-10', linhas: true }); assert.ok(r.ok === false && /as linhas das notas não vieram/.test(r.erro)); }
  const ficha = m.con.catalogo().find((x) => x.name === 'financeiro_guardado'); assert.deepStrictEqual([ficha.inputSchema.required, Object.keys(ficha.inputSchema.properties)], [['empresa'], ['empresa', 'ano', 'mes', 'linhas', 'pedido', 'pagina', 'pagina_dos_arquivos']]);

  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ teste-conector-financas: o Claude vê o que há no Financeiro e lê as notas de serviço do Magalu, sem nome de ninguém');
})().catch((e) => { console.error(e); process.exit(1); });
