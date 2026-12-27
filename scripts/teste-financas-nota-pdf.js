'use strict';
/* O PDF DAS NOTAS DE SERVIÇO DO MAGALU SE IDENTIFICA SOZINHO (27/12/2026 — lib/financas-nota-pdf, lib/nfse-sp-imagem e lib/financas-arquivo), com o código de produção.
   O dono: "adicionei no financeiro mas deu erro de quem é, data etc, mta dificuldade". A: a nota da prefeitura de SP, que é imagem · B: os PDFs com texto · C: entra certo, e a mesma nota
   não entra duas vezes · D: o que já estava guardado se acerta sozinho. Valores, números e CNPJ inventados (menos o do Magalu, que é público) */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), AdmZip = require('adm-zip');
const { PDFDocument, StandardFonts, PDFName } = require('pdf-lib');
const SP = require('../lib/nfse-sp-imagem'), { notaPdf } = require('../lib/financas-nota-pdf'), F = require('../lib/financas-arquivo'), L = require('./fixtures/nfse-sp-letras.json');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fnp-')); dirs.push(d); return d; };
const MAG = '47.960.950/0578-24', CASAS = [{ id: 'aqui', raiz: '11222333', nomes: ['Loja Daqui'], curtos: [] }, { id: 'la', raiz: '55666777', nomes: ['Loja De La'], curtos: [] }];

/* ── a nota de mentira: as letras de verdade, no lugar de verdade ── */
async function pdfDaImagem(px, o = {}) {
  const w = o.largura || 1016, d = await PDFDocument.create(); d.setProducer('teste ' + (o.vez || 1)); d.addPage();
  d.context.register(d.context.stream(zlib.deflateSync(px), { Type: 'XObject', Subtype: 'Image', Filter: 'FlateDecode', BitsPerComponent: 8, Width: w, Height: 1406, ColorSpace: o.cor || 'DeviceRGB' }));
  if (o.paginas) d.addPage(); return Buffer.from(await d.save({ useObjectStreams: false }));
}
function desenha({ prestador = MAG, tomador = '11.222.333/0001-44', titulo = true, linhas, borrao }) {
  const px = Buffer.alloc(1016 * 1406 * 3, 255), ponto = (x, y) => { px.fill(0, (y * 1016 + x) * 3, (y * 1016 + x) * 3 + 3); };
  const carimba = (l, x, y) => { l.forEach((s, j) => [...s].forEach((c, i) => { if (c !== ' ') ponto(x + i, y + j); })); return x + Math.max(...l.map((s) => s.length)); };
  const escreve = (t, moldes, x, y, vao) => { for (let i = 0; i < t.length;) { const dois = t.slice(i, i + 2), k = moldes[dois] ? dois : t[i]; if (moldes[k]) x = carimba(moldes[k], x, y) + vao; else if (t[i] === ' ') x += 8; else { for (let j = 3; j < 9; j++) ponto(x, y + j); x += 1 + vao; } i += k.length; } };
  escreve(prestador, L.negrito, 115, 186, 2); escreve(tomador, L.negrito, 115, 357, 2);
  if (titulo) carimba(L.titulo, 12, 514); linhas.forEach((t, i) => { if (t) escreve(t, L.descricao, 16, 514 + 19 * i, 3); }); if (borrao) ponto(...borrao); return px;
}
const imagem = async (x, o) => pdfDaImagem(desenha(x), o), DO_MES = (m, a) => 'X 01/' + m + '/' + a + ' a 30/' + m + '/' + a, SET = ['', '', DO_MES('09', '2026'), 'V $1142.30', 'D $232.16', 'T $910.14'];
/* ── o PDF com texto ── */
async function pdfTexto(t, vez) { const d = await PDFDocument.create(); d.setProducer('teste ' + (vez || 1)); const f = await d.embedFont(StandardFonts.Helvetica); d.addPage().drawText(t, { x: 5, y: 700, size: 8, font: f }); return Buffer.from(await d.save({ useObjectStreams: false })); }
const danfse = (x) => { const o = Object.assign({ numero: '7001', emissao: '16/10/2026', descr: 'COMISSAO MARKET PLACE 120801 - REF TRANSACOES DO PERIODO DE 01/09/2026 a 30/09/2026 - DESCONTO INCONDICIONADOo', serv: '329,38', base: '251,97', desc: 'R$ 77,41', prest: '47.960.950/0001-21', tom: '11.222.333/0001-44' }, x);
  return 'DANFSe v2.0 Documento Auxiliar da NFS-e Número da NFS-e ' + o.numero + ' 351620012' + o.prest.replace(/\D/g, '') + '00 Competência da NFS-e 01/10/2026 Data e Hora da emissão da NFS-e ' + o.emissao + ' 00:00:00 Nome Empresarial LOJA ' + o.tom + ' ' + o.prest + ' MAGAZINE LUIZA S/A SERVIÇO PRESTADO ' + o.descr + ' Código de Tributação Valor do Serviço R$ ' + o.serv + ' R$ ' + o.base + ' BC ISSQN ' + o.desc + ' Desconto Incondicionado'; };
const debito = (x) => { const o = Object.assign({ n: '4100001', per: '01/09/2026 a 30/09/2026', v: '1.147,88', tom: '11222333000144' }, x); return 'NOTA DE DÉBITO Magazine Luiza S.A. CNPJ: 47.960.950/0001-21 Referente: repasse a título de reembolso de despesas logísticas, referente ao período ' + o.per + ' Vencimento: 13/10/2026 Nº da Nota: ' + o.n + ' Valor Devido: R$ ' + o.v + ' Fornecedor: LOJA CNPJ: ' + o.tom; };
/* ── a planilha da nota: `vez` muda os bytes, não as linhas ── */
function planilha(linhas, vez) { const z = new AdmZip(), cel = (v) => (typeof v === 'number' ? '<c><v>' + v + '</v></c>' : '<c t="inlineStr"><is><t>' + v + '</t></is></c>');
  z.addFile('xl/worksheets/sheet1.xml', Buffer.from('<worksheet><sheetData>' + [['Data', 'Lojista', 'ID do Pedido', 'Valor da comissão']].concat(linhas).map((l) => '<row>' + l.map(cel).join('') + '</row>').join('') + '</sheetData></worksheet>')); z.addFile('docProps/x.txt', Buffer.from('vez ' + (vez || 1))); return z.toBuffer(); }
const linhas = (n) => [['01/09/2026', 'Loja Daqui', '15' + n, 10.5], ['02/09/2026', 'Loja Daqui', '16' + n, 5]];

(async () => {
  /* ═══ A ═══ */
  { const pdf = await imagem({ linhas: SET }), x = await SP.ler(pdf); assert.deepStrictEqual([x.prestador, x.tomador, x.tecnologia, x.de, x.ate, x.valor], ['47960950', '11222333', true, '2026-09-01', '2026-09-30', 910.14]);
    assert.strictEqual((await SP.ler(await imagem({ linhas: SET }, { vez: 2 }))).marca, x.marca, 'baixada de novo, o PDF muda e a nota é a mesma'); assert.ok(!(await imagem({ linhas: SET }, { vez: 2 })).equals(pdf)); }
  const v = async (l, x) => { const r = await SP.ler(await imagem(Object.assign({ linhas: l }, x))); return [r.valor, r.de, r.ate]; };
  assert.deepStrictEqual([await v(['', DO_MES('08', '2026'), 'T $7053.49']), await v(['', DO_MES('08', '2026'), 'V $68.20', 'T $68.20']), await v(['', DO_MES('08', '2026'), 'V $68.20', 'T $68.21']), await v(['', DO_MES('08', '2026'), 'V $1142.30', 'D $232.16', 'T $910.15']), await v(['', DO_MES('08', '2026')])].map((x) => x[0]),
    [7053.49, 68.2, null, null, null], 'sem desconto é um valor só, ou dois iguais; a conta que não fecha não vira número');
  assert.deepStrictEqual((await v(['', 'X 01/08/2026 a', '31/08/2026', 'T $1.00'])).slice(1), ['2026-08-01', '2026-08-31'], 'a descrição quebrada em duas linhas');
  assert.deepStrictEqual(await v(['', DO_MES('08', '2026'), 'T $910.14'], { borrao: [31, 540] }), [910.14, null, null], 'um ponto fora do lugar: aquilo não se lê, e o resto sim');
  /* (Codex #2154) um desenho desconhecido no meio do número: nunca o pedaço que sobrou. E a última linha escrita é a do total */
  const PER = DO_MES('08', '2026'); assert.deepStrictEqual((await Promise.all([['', PER, 'T $1#42.30'], ['', PER, 'T $#142.30'], ['', PER, 'T $1142.3#'], ['', PER, 'T $1142#30'], ['', PER, 'V $11#2.30', 'D $232.16', 'T $910.14'], ['', PER, 'V $1142.30', 'D $2#2.16', 'T $910.14'], ['', PER, 'T $1142.30', '#'], ['', PER, '#142.30']].map((l) => v(l)))).map((x) => x[0]), Array(8).fill(null));
  { const r = await SP.ler(await imagem({ linhas: SET, prestador: '47.960.950.0578-24', tomador: '98.765.432/0001-10', titulo: false })); assert.deepStrictEqual([r.prestador, r.tomador, r.tecnologia], [null, '98765432', false]); }
  assert.deepStrictEqual([await SP.ler(await pdfDaImagem(Buffer.alloc(1017 * 1406 * 3, 255), { largura: 1017 })), await SP.ler(await imagem({ linhas: SET }, { paginas: 2 })), await SP.ler(await pdfDaImagem(Buffer.alloc(1016 * 1406 * 3, 255), { cor: 'DeviceCMYK' })), await SP.ler(await pdfDaImagem(Buffer.alloc(900, 255)))], [null, null, null, null], 'outra imagem não é esta nota');

  /* ═══ B ═══ */
  const n = async (t) => { const r = await notaPdf({ texto: t, pdf: Buffer.from('') }); return r && [r.mes, r.valor, r.servico, r.marca]; };
  assert.deepStrictEqual(await n(danfse()), ['2026-09', 251.97, 'marketplace', 'nfse:47960950:7001'], 'o que foi cobrado, já sem o desconto');
  assert.deepStrictEqual(await n(danfse({ descr: 'COMISSAO MAGALU ENTREGAS 120303 - transacoes realizadas no periodo de 01/08/2026 a 31/08/2026o', serv: '1.062,11', base: '1.062,11', desc: '-' })), ['2026-08', 1062.11, 'comissão da entrega', 'nfse:47960950:7001']);
  assert.deepStrictEqual([await n(danfse({ descr: 'COMISSAO REFERENTE TRANSACOES DE FRETEo', serv: '593,30', base: '593,30', desc: '-' })), (await n(danfse({ descr: 'COMISSAO REFERENTE TRANSACOES DE FRETEo', emissao: '09/01/2027' })))[0]], [['2026-09', 593.3, 'comissão da coparticipação', 'nfse:47960950:7001'], '2026-12'], 'sem período escrito: o mês anterior ao da emissão');
  assert.deepStrictEqual([(await n(danfse({ descr: 'COMISSAO MARKET PLACE 120801o' })))[0], (await n(danfse({ descr: 'COMISSAO MARKET PLACE DO PERIODO DE 01/08/2026 a 30/09/2026' })))[0], (await n(danfse({ base: '251,98' })))[1], (await n(danfse({ base: '400,00' })))[1]], [null, null, null, null], 'o que não está escrito não se inventa');
  assert.deepStrictEqual(await n(debito()), ['2026-09', 1147.88, 'nota de débito', 'debito:47960950:4100001']);
  assert.deepStrictEqual([await n(danfse({ prest: '12.345.678/0001-99' })), await n(danfse({ descr: 'HONORARIOS CONTABEIS' })), await n('Recibo. ' + debito()), await n(debito().replace('47.960.950', '47.960.951')), await notaPdf({ texto: '', pdf: await imagem({ linhas: SET, prestador: '12.345.678/0001-99' }) }), await notaPdf({ texto: ' ', pdf: Buffer.from('não é pdf') })], [null, null, null, null, null, null], 'só a nota do Magalu');

  /* ═══ C ═══ */
  const prep = (nome, conteudo, eu) => F.preparar({ nome, conteudo, eu: eu || 'aqui', empresas: CASAS });
  const imgs = [await imagem({ linhas: SET }), await imagem({ linhas: SET }, { vez: 2 })], txt = [await pdfTexto(danfse()), await pdfTexto(danfse(), 2)], deb = await pdfTexto(debito());
  { const a = await prep('6b30f6ff.pdf', imgs[0]), b = await prep('6b30f6fc.pdf', txt[0]), c = await prep('6b30f6fb.pdf', deb);
    assert.deepStrictEqual([a, b, c].map((p) => [p.nome, p.de, p.ate, p.origem, p.tipo, p.avisos, p.outra]), [['Magalu - nota de serviço - 09-2026 - R$ 910,14 - tecnologia.pdf', '2026-09', '2026-09', 'magalu', 'nfs', [], null], ['Magalu - nota de serviço - 09-2026 - R$ 251,97 - marketplace.pdf', '2026-09', '2026-09', 'magalu', 'nfs', [], null], ['Magalu - nota de serviço - 09-2026 - R$ 1.147,88 - nota de débito.pdf', '2026-09', '2026-09', 'magalu', 'nfs', [], null]]);
    assert.deepStrictEqual([(await prep('a.pdf', imgs[0], 'la')).outra, (await prep('a.pdf', txt[0], 'la')).outra], [{ id: 'aqui', como: 'cnpj' }, { id: 'aqui', como: 'cnpj' }], 'subiu na empresa errada: o CNPJ de quem recebeu diz, inclusive na imagem');
    assert.strictEqual((await F.preparar({ nome: 'x.pdf', conteudo: imgs[0], semLer: true })).origem, 'outro'); }
  { const d = pasta(), sobe = async (nome, c) => { const p = await prep(nome, c), g = F.guardar(d, p, c, 't', 1e12); return [g.doc.id, g.ja]; }, x = planilha(linhas(1)), x2 = planilha(linhas(1).reverse(), 2);
    assert.deepStrictEqual([await sobe('a.xlsx', x), await sobe('b.xlsx', x2), await sobe('c.xlsx', planilha(linhas(2))), await sobe('d.pdf', imgs[0]), await sobe('e.pdf', imgs[1]), await sobe('f.pdf', txt[0]), await sobe('g.pdf', txt[1])], [['F1', false], ['F1', true], ['F2', false], ['F3', false], ['F3', true], ['F4', false], ['F4', true]], 'a mesma nota baixada de novo não entra repetida; a planilha e o PDF dela são dois papéis');
    F.mudar(d, { id: 'F1', rev: 1, acao: 'tirar' }, 'p', 1e12); { const g = F.guardar(d, await prep('b.xlsx', x2), x2, 't', 1e12); assert.deepStrictEqual([g.doc.id, g.ja, !!g.doc.tirado], ['F1', true, true], 'a que a pessoa tirou não volta calada'); }
    { const y = [1, 2].map((v2) => planilha(linhas(3), v2)), p1 = await prep('a.xlsx', y[0]), p2 = Object.assign(await prep('b.xlsx', y[1]), { marca: undefined }); const a = F.guardar(d, p1, y[0], 't', 1e12).doc, b = F.guardar(d, p2, y[1], 't', 1e12).doc, j = JSON.parse(fs.readFileSync(path.join(d, 'financas', 'indice.json'), 'utf8')); j.docs.find((q) => q.id === b.id).marca = p1.marca; fs.writeFileSync(path.join(d, 'financas', 'indice.json'), JSON.stringify(j));
      F.mudar(d, { id: a.id, rev: 1, acao: 'tirar' }, 'p', 1e12); const y3 = planilha(linhas(3), 3), g = F.guardar(d, await prep('c.xlsx', y3), y3, 't', 1e12); assert.deepStrictEqual([g.ja, g.doc.id], [true, b.id], 'a que está valendo responde, não a tirada'); }
    /* valor que não se leu: sem marca, não se compara */
    const ruim = [['01/09/2026', 'Loja Daqui', '15', 'sem valor']]; assert.deepStrictEqual([(await prep('r.xlsx', planilha(ruim))).marca, (await prep('r.xlsx', planilha([]))).marca], [undefined, undefined]); }

  /* ═══ D ═══ — o que ele subiu antes desta leitura existir */
  { const d = pasta(), idx = path.join(d, 'financas', 'indice.json'), le = () => JSON.parse(fs.readFileSync(idx, 'utf8')), poe = (f) => { const j = le(); f(j.docs); fs.writeFileSync(idx, JSON.stringify(j)); }, um = (id) => le().docs.find((x) => x.id === id);
    const velho = async (nome, c, muda) => { const p = Object.assign(await prep(nome, c), { marca: undefined }, muda); const id = F.guardar(d, p, c, 't', 1e12).doc.id; return id; }, solto = { nome: '6b30.pdf', origem: 'outro', tipo: 'outro', de: null, ate: null, outra: null };
    const P = [1, 2, 3].map((v2) => planilha(linhas(7), v2)), Q = [1, 2].map((v2) => planilha(linhas(8), v2)), R = [1, 2].map((v2) => planilha(linhas(9), v2));
    const ids = []; for (const [c, m] of [[P[0]], [P[1]], [P[2]], [Q[0]], [Q[1]], [R[0]], [R[1]], [imgs[0], solto], [txt[0], solto], [deb, solto], [await pdfTexto('Recibo do condomínio'), solto]]) ids.push(await velho(m ? '6b30.pdf' : 'p.xlsx', c, m));
    poe((docs) => { for (const x of docs) { if (x.ext === 'pdf') x.leitura = 2; x.vista = 1; } const a = (id) => docs.find((x) => x.id === id); a(ids[4]).mudou = { em: 'x', por: 'p' }; a(ids[4]).obs = 'a boa'; a(ids[5]).obs = 'uma'; a(ids[6]).obs = 'outra'; });
    assert.strictEqual(F.quantosPorLer(d), 11); const mudou = await F.reler(d, 2e12, (x) => F.preparar(x)); assert.strictEqual(mudou, 6, 'três PDFs reconhecidos e três repetidas tiradas'); assert.strictEqual(F.quantosPorLer(d), 0);
    assert.deepStrictEqual(ids.slice(0, 7).map((id) => { const t = um(id).tirado; return t && [t.por, t.igual_a]; }), [null, ['sistema', ids[0]], ['sistema', ids[0]], ['sistema', ids[4]], null, null, null], 'fica a primeira, ou a que a pessoa mexeu; duas em que ela escreveu ficam as duas');
    assert.deepStrictEqual(ids.slice(7).map((id) => [um(id).nome, um(id).de, um(id).tirado]), [['Magalu - nota de serviço - 09-2026 - R$ 910,14 - tecnologia.pdf', '2026-09', null], ['Magalu - nota de serviço - 09-2026 - R$ 251,97 - marketplace.pdf', '2026-09', null], ['Magalu - nota de serviço - 09-2026 - R$ 1.147,88 - nota de débito.pdf', '2026-09', null], ['6b30.pdf', null, null]]);
    assert.deepStrictEqual([um(ids[4]).obs, um(ids[0]).nome, um(ids[0]).rev], ['a boa', 'Magalu - nota de serviço - 09-2026 - R$ 15,50 - 2 pedidos.xlsx', 1], 'quem só ganhou a marca não muda'); assert.deepStrictEqual([um(ids[0]).vista, um(ids[7]).vista, um(ids[10]).vista], [1, 0, 1], 'o que passou a ser reconhecido é olhado de novo: de que empresa é');
    /* a pessoa quis a repetida de volta: fica, e o que estava guardado agora também recusa a terceira */
    const t = um(ids[1]); assert.ok(F.mudar(d, { id: t.id, rev: t.rev, acao: 'voltar' }, 'p', 2e12).ok); assert.strictEqual(await F.reler(d, 3e12, (x) => F.preparar(x)), 0); assert.strictEqual(um(ids[1]).tirado, null);
    const outro = await velho('6b31.pdf', await pdfTexto(debito({ n: '4100002' })), solto); assert.strictEqual(await F.reler(d, 3e12, (x) => F.preparar(x)), 1); assert.deepStrictEqual([um(ids[1]).tirado, um(outro).tipo], [null, 'nfs'], 'nem quando chega outro arquivo pra ler');
    const novo = planilha(linhas(7), 9), g = F.guardar(d, await prep('z.xlsx', novo), novo, 't', 3e12); assert.deepStrictEqual([g.ja, g.doc.id], [true, ids[0]]);
    /* e a marca não sai do servidor */
    const res = {}, rota = require('../lib/checkout/rotas-financas').criar({ prefixo: '/x', json: (r, st, x) => { r.st = st; r.x = x; }, readBody: async () => ({}), CACHE_DIR: d, agora: () => 3e12, mesDeAgora: () => '2026-12' });
    await rota({ headers: {} }, res, new URL('http://x/x/financas-ler?ano=2026'), 'GET', 'p'); assert.strictEqual(res.st, 200); assert.ok(res.x.docs.length && res.x.tirados.length === 2 && ![...res.x.docs, ...res.x.tirados].some((x) => 'marca' in x || 'sha' in x)); assert.strictEqual(res.x.tirados[0].tirado.igual_a, ids[0]);
  }
  /* (Codex #2154) a imagem que subiu na empresa errada antes desta leitura: já tinha sido "olhada" sem ninguém conseguir ler. Agora o CNPJ dela diz, também quando quem dispara é a tela aberta */
  for (const pelaTela of [false, true]) {
    const d = pasta(), marcas = [], p = Object.assign(await prep('6b30.pdf', imgs[0]), { marca: undefined, nome: '6b30.pdf', origem: 'outro', tipo: 'outro', de: null, ate: null, outra: null, vista: 1 }); F.guardar(d, p, imgs[0], 't', 1e12);
    const casa = (id, cnpj) => ({ id, nome: id, cnpj: () => cnpj, razao: () => null }), monta = (id, cnpj, dir, agendar) => require('../lib/checkout/rotas-financas').criar({ prefixo: '/' + id, json: (r, st, x) => { r.st = st; r.x = x; }, readBody() {}, CACHE_DIR: dir, agora: () => 2e12, mesDeAgora: () => '2026-12', empresa: id, agendar, casa: casa(id, cnpj) });
    monta('girassol', '11.222.333/0001-44', pasta(), () => ({})); const rota = monta('ambtotal', '55.666.777/0001-88', d, (f, ms) => { marcas.push(f); return {}; }), le = () => F.lista(d).docs[0], nova = marcas.shift();
    if (pelaTela) { await nova(); fs.writeFileSync(path.join(d, 'financas', 'indice.json'), JSON.stringify({ v: 1, seq: 1, docs: [Object.assign({}, le(), { origem: 'outro', tipo: 'outro', leitura: 2, vista: 1, outra: undefined })] })); assert.strictEqual(marcas.length, 0); await rota({ headers: {} }, {}, new URL('http://x/ambtotal/financas-ler?ano=2026'), 'GET', 'p'); assert.strictEqual(marcas.length, 1, 'a tela reconheceu: a conferência da empresa fica marcada'); await marcas[0](); }
    else await nova();
    assert.deepStrictEqual([le().tipo, le().outra, le().vista], ['nfs', { id: 'girassol', como: 'cnpj' }, 1]);
  }
  dirs.forEach((x) => fs.rmSync(x, { recursive: true, force: true }));
  console.log('✓ as notas de serviço do Magalu em PDF se identificam sozinhas (inclusive a da prefeitura, que é imagem), e a mesma nota não fica repetida'); process.exit(0);
})().catch((e) => { console.error('✗ FALHOU:', e && e.stack || e); process.exit(1); });
