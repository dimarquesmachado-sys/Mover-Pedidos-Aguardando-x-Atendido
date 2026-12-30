'use strict';
/* O ZIP DOS COMPROVANTES DE DIFAL DO MERCADO LIVRE NO FINANCEIRO (30/12/2026 — lib/financas-difal-ml), com o código de produção e um zip montado como o que o
   dono mandou (uma pasta por venda: guia, comprovante e nota). A: o que se lê · B: as letras separadas do leitor de PDF · C: o que não é · D: o que não deu
   pra ler · E: no Financeiro (lib/financas-arquivo › preparar) */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { Readable } = require('stream'), Zip = require('adm-zip'), { PDFDocument, StandardFonts } = require('pdf-lib');
const D = require('../lib/financas-difal-ml'), F = require('../lib/financas-arquivo');
const EU = '11222333000181', OUTRA = '55666777000199';
const pdf = async (linhas) => { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage(); linhas.forEach((t, i) => p.drawText(t, { x: 20, y: 800 - i * 12, size: 9, font: f })); return Buffer.from(await d.save({ useObjectStreams: false })); };
const dv = (c) => { let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += +c[i] * p; const r = s % 11; return c + (r < 2 ? 0 : 11 - r); };
const CH = (n, cnpj) => dv('352611' + (cnpj || EU) + '55001' + String(n).padStart(9, '0') + '112345678');
const nfe = (n, cnpj) => { const k = CH(n, cnpj); return '<nfeProc><NFe><infNFe Id="NFe' + k + '"><ide><serie>1</serie><nNF>' + n + '</nNF><dhEmi>2026-11-20T10:00:00-03:00</dhEmi><tpNF>1</tpNF><tpAmb>1</tpAmb><finNFe>1</finNFe><verProc>Bling</verProc></ide><emit><CNPJ>' + (cnpj || EU) + '</CNPJ></emit><dest><CPF>12345678909</CPF></dest><det nItem="1"><prod><cProd>S</cProd><CFOP>6108</CFOP><qCom>1</qCom><vProd>100.00</vProd><indTot>1</indTot></prod><imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>100.00</vBC><pICMS>12.00</pICMS><vICMS>12.00</vICMS></ICMS00></ICMS></imposto></det><total><ICMSTot><vProd>100.00</vProd><vNF>100.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>' + k + '</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>'; };
/* a GNRE e o recibo, com as linhas do papel de verdade (as três vias repetem) */
const GUIA = (o) => { const via = ['Guia Nacional de Recolhimento de Tributos Estaduais - GNRE', 'UF Favorecida Código da Receita', o.uf + ' 100102', 'Dados do Contribuinte Emitente', 'Razão Social: CNPJ/CPF/Insc. Est.:', 'Loja de Teste Ltda ' + (o.cnpj || EU), 'Endereço: Rua Um', 'Dados do Destinatário', 'CNPJ/CPF/Insc. Est.: 12345678909', 'Nº de Controle 0000111122223333', 'Data de Vencimento 20/11/2026', 'Nº Documento de Origem ' + (o.n || 1), 'Valor Principal R$ ' + o.principal, 'Atualização Monetária R$ 0,00', 'Juros R$ ' + (o.juros || '0,00'), 'Multa R$ ' + (o.multa || '0,00'), 'Total a Recolher R$ ' + o.total]; return via.concat(['1ª via - Banco'], via.map((l) => l.replace(o.total, '9.999,99'))); };
const RECIBO = (o) => ['16/12/2026 - Smart Online - 18:07:12', 'PROTOCOLO 123', 'DATA DE PAGAMENTO ' + (o.pago_em || '16/12/2026') + ' 18:07', 'GNRE ON LINE', 'DATA DE VENCIMENTO VALOR COBRADO', '16/12/2026 ' + o.pago, 'LIQUIDADO POR: BANCO', 'VALIDO COMO RECIBO DE PAGAMENTO'];
const RAIZ = '2026-12-01_2026-12-31 - Comprovantes do DIFAL/';
async function zipa(vendas, o) {
  const z = new Zip();
  for (const v of vendas) {
    const k = v.chave || CH(v.n, v.cnpj), p = ((o && o.raiz) === undefined ? RAIZ : o.raiz) + (v.pasta || v.dia + ' - Chave da NF-e ' + k) + '/';
    if (v.guia !== false) z.addFile(p + 'guia-de-pagamento123456789to162-0000111122223333.pdf', v.guia ? Buffer.from(v.guia) : await pdf(GUIA(Object.assign({ n: v.n }, v, v.cnpjGuia ? { cnpj: v.cnpjGuia } : null))));
    if (v.recibo !== false) z.addFile(p + 'comprovante-de-pagamento123456789to162-0000111122223333.pdf', v.recibo ? Buffer.from(v.recibo) : await pdf(RECIBO(Object.assign({ pago: v.total }, v))));
    if (v.xml !== false) z.addFile(p + k + '-9876543210-authorized.xml', Buffer.from(v.xml || nfe(v.n, v.cnpj)));
    z.addFile(p + k + '-9876543210-authorized.pdf', Buffer.from('%PDF-1.4 nota'));
  }
  for (const [n, b] of (o && o.mais) || []) z.addFile(n, Buffer.from(b));
  return z.toBuffer();
}
const V1 = { n: 4321, dia: '19 de dezembro 2026', uf: 'TO', principal: '150,00', multa: '12,50', total: '162,50' }, V2 = { n: 4400, dia: '3 de dezembro 2026', uf: 'ba', principal: '1.000,00', total: '1.000,00' };
(async () => {
  /* ═══ A ═══ */
  { const b = await zipa([V1, V2]), r = await D.doZip(b, F.textoDoPdf);
    assert.deepStrictEqual([r.vendas, r.total, r.encargos, r.de, r.ate, r.raiz], [2, 116250, 1250, '2026-12', '2026-12', '11222333']);
    assert.deepStrictEqual(r.itens, [{ chave: CH(4400), dia: '2026-12-03', uf: 'BA', principal: 100000, atualizacao: 0, juros: 0, multa: 0, total: 100000, pago_em: '2026-12-16', pago: 100000, confere: true, nota: { numero: 4400, dia: '2026-11-20' } },
      { chave: CH(4321), dia: '2026-12-19', uf: 'TO', principal: 15000, atualizacao: 0, juros: 0, multa: 1250, total: 16250, pago_em: '2026-12-16', pago: 16250, confere: true, nota: { numero: 4321, dia: '2026-11-20' } }], 'só a 1ª via da guia, em centavos, na ordem do débito');
    assert.strictEqual(D.nomeDe(r), 'Mercado Livre DIFAL dez-2026 - 2 vendas - R$ 1.162,50 (multa e juros R$ 12,50).zip'); assert.ok(!/12345678909|Loja de Teste/.test(JSON.stringify(r)), 'nada do comprador nem o que está escrito no papel');
    /* baixado de novo (outros bytes, outra ordem): a mesma marca; outra seleção, outra marca */
    const de_novo = await D.doZip(await zipa([V2, V1]), F.textoDoPdf); assert.ok(/^difal-ml:[0-9a-f]{32}$/.test(r.marca) && de_novo.marca === r.marca); assert.notStrictEqual((await D.doZip(await zipa([V1]), F.textoDoPdf)).marca, r.marca);
    /* o mês é o do DÉBITO (a pasta), não o do pagamento nem o da nota; de um mês pro outro, o intervalo */
    const dois = await D.doZip(await zipa([V1, Object.assign({}, V2, { dia: '5 de janeiro 2027' })]), F.textoDoPdf); assert.deepStrictEqual([dois.de, dois.ate, D.nomeDe(dois)], ['2026-12', '2027-01', 'Mercado Livre DIFAL dez-2026 a jan-2027 - 2 vendas - R$ 1.162,50.zip'], 'a multa só entra no nome se couber inteira');
    assert.strictEqual(D.nomeDe({ vendas: 1, total: 16250, encargos: 0, de: '2026-03', ate: '2026-03' }), 'Mercado Livre DIFAL mar-2026 - 1 venda - R$ 162,50.zip'); assert.strictEqual(D.nomeDe({ vendas: 3, total: null, encargos: null, de: null, ate: null }), 'Mercado Livre DIFAL - 3 vendas.zip'); }
  /* ═══ B ═══ o leitor de PDF devolve as letras separadas, como no papel de verdade */
  { const sep = (l) => l.join(' ').split('').join(' '), b = await zipa([Object.assign({}, V1, { guia: 'G', recibo: 'R' })]), r = await D.doZip(b, async (x) => (String(x) === 'G' ? sep(GUIA(V1)) : sep(RECIBO({ pago: '162,50' }))));
    assert.deepStrictEqual([r.itens[0].uf, r.itens[0].principal, r.itens[0].multa, r.itens[0].total, r.itens[0].pago, r.itens[0].pago_em, r.itens[0].confere, r.total, r.encargos], ['TO', 15000, 1250, 16250, 16250, '2026-12-16', true, 16250, 1250]);
    assert.deepStrictEqual(D.guia('boleto do banco'), null); assert.deepStrictEqual(D.comprovante('qualquer coisa'), null); assert.strictEqual(D.comprovante('DATA DE PAGAMENTO 31/02/2026 VALIDO COMO RECIBO DE PAGAMENTO').pago_em, null, 'dia que não existe não é dia'); }
  /* ═══ C ═══ */
  { const z = new Zip(); z.addFile('Autorizadas/1_' + CH(1) + '-procNFe.xml', Buffer.from(nfe(1))); z.addFile('leia.txt', Buffer.from('x'));
    for (const b of [z.toBuffer(), Buffer.from('não é zip'), Buffer.from('PK\u0003\u0004estragado'), Buffer.alloc(0), null, await zipa([Object.assign({}, V1, { guia: false, recibo: false })]), await zipa([Object.assign({}, V1, { pasta: 'vendas de dezembro' })])]) assert.strictEqual(await D.doZip(b, F.textoDoPdf), null);
    /* sem a pasta de cima (a pessoa zipou de novo no Mac), continua sendo; com OUTRO documento junto, não: cada arquivo entra por si (Codex #2587) */
    const r = await D.doZip(await zipa([V1], { raiz: '', mais: [['__MACOSX/._x', 'x'], ['.DS_Store', 'x']] }), F.textoDoPdf); assert.deepStrictEqual([r.vendas, r.total], [1, 16250]);
    for (const mais of [[['Extrato Banco 2026-11.csv', 'a;b']], [[RAIZ + 'leia.txt', 'x']], [[RAIZ + 'outra pasta/guia-de-pagamento1.pdf', 'x']]]) { const b = await zipa([V1], { mais }); assert.deepStrictEqual([await D.doZip(b, F.textoDoPdf), D.ehDoDifal(b)], [null, false]); }
    /* a chave de empresa com CNPJ de letra e número: a venda conta, em maiúscula */
    { const k = '352611AB12CD34000181550010000045001123456780', z2 = new Zip(); z2.addFile(RAIZ + '2 de dezembro 2026 - Chave da NF-e ' + k + '/guia-de-pagamento1.pdf', await pdf(GUIA({ uf: 'RJ', principal: '100,00', total: '100,00' }))); z2.addFile(RAIZ + '4 de dezembro 2026 - Chave da NF-e ' + CH(4400) + '/guia-de-pagamento1.pdf', await pdf(GUIA({ uf: 'RJ', principal: '100,00', total: '100,00' })));
      const a = await D.doZip(z2.toBuffer(), F.textoDoPdf); assert.deepStrictEqual([a.vendas, a.total, a.itens[0].chave], [2, 20000, k]); } }
  /* ═══ D ═══ o que não deu pra ler é null, nunca zero */
  { const le = F.textoDoPdf;
    let r = await D.doZip(await zipa([Object.assign({}, V1, { recibo: 'não é pdf' })]), le); assert.deepStrictEqual([r.itens[0].pago, r.itens[0].pago_em, r.itens[0].confere, r.total, r.encargos], [null, null, null, 16250, 1250], 'sem o recibo, vale o total da guia');
    r = await D.doZip(await zipa([Object.assign({}, V1, { guia: 'x' })]), le); assert.deepStrictEqual([r.itens[0].total, r.itens[0].uf, r.itens[0].confere, r.total, r.encargos], [null, null, null, 16250, null], 'sem a guia, vale o que o banco recebeu, e não se sabe a multa');
    r = await D.doZip(await zipa([V2, Object.assign({}, V1, { guia: 'x', recibo: 'y' })]), le); assert.deepStrictEqual([r.vendas, r.total, r.encargos, D.nomeDe(r)], [2, null, null, 'Mercado Livre DIFAL dez-2026 - 2 vendas.zip'], 'uma venda sem número tira o total');
    r = await D.doZip(await zipa([Object.assign({}, V1, { pago: '200,00' })]), le); assert.deepStrictEqual([r.itens[0].confere, r.total, r.encargos], [false, 20000, 5000], 'o banco recebeu outro valor: vale o do banco, e é dito');
    r = await D.doZip(await zipa([V1]), async () => { throw new Error('leitor caiu'); }); assert.deepStrictEqual([r.vendas, r.total], [1, null]);
    /* a nota de outra chave, ou estragada, não diz nada; a empresa então é a da guia */
    r = await D.doZip(await zipa([Object.assign({}, V1, { xml: nfe(7) })]), le); assert.deepStrictEqual([r.itens[0].nota, r.raiz], [null, '11222333']); r = await D.doZip(await zipa([Object.assign({}, V1, { xml: '<x/>' })]), le); assert.deepStrictEqual([r.itens[0].nota, r.raiz], [null, '11222333']);
    r = await D.doZip(await zipa([Object.assign({}, V1, { xml: false, guia: 'x' })]), le); assert.strictEqual(r.raiz, null);
    /* vendas de duas empresas no mesmo zip (com nota, ou uma com nota e a outra só com a guia): não se diz de quem é — a ordem não escolhe o dono (Codex #2587) */
    for (const par of [[V2, Object.assign({}, V1, { cnpj: OUTRA })], [Object.assign({}, V1, { cnpj: OUTRA }), V2], [V2, Object.assign({}, V1, { cnpj: OUTRA, xml: false })]]) { r = await D.doZip(await zipa(par), le); assert.strictEqual(r.raiz, null); }
    r = await D.doZip(await zipa([Object.assign({}, V1, { cnpjGuia: OUTRA })]), le); assert.strictEqual(r.raiz, '11222333', 'na mesma venda, quem diz o dono é a nota (a guia é lida de um PDF)');
    assert.deepStrictEqual([D.ehDoDifal(await zipa([V1])), D.ehDoDifal(Buffer.from('x')), D.ehDoDifal(null)], [true, false, false]);
    /* o dia da pasta que não existe: sem mês (o Financeiro usa o do nome) */
    r = await D.doZip(await zipa([Object.assign({}, V1, { dia: '31 de fevereiro 2026' })]), le); assert.deepStrictEqual([r.de, r.ate, r.itens[0].dia], ['2026-12', '2026-12', null], 'sem o dia do débito, o do pagamento'); r = await D.doZip(await zipa([Object.assign({}, V1, { dia: '31 de fevereiro 2026', recibo: 'x' })]), le); assert.deepStrictEqual([r.de, r.ate], [null, null]);
    /* a guia que não escreve um valor: aquele valor não se sabe (não é zero); uma venda sem dia tira o mês do zip; guias de empresas diferentes, sem nota, não dizem de quem é */
    { const g = D.guia('Guia Nacional de Recolhimento de Tributos Estaduais - GNRE Valor Principal R$ 10,00'); assert.deepStrictEqual([g.principal, g.multa, g.juros, g.total, g.uf, g.vencimento, g.raiz], [1000, null, null, null, null, null, null]); }
    r = await D.doZip(await zipa([V2, Object.assign({}, V1, { dia: '31 de fevereiro 2026', recibo: 'x' })]), le); assert.deepStrictEqual([r.de, r.ate, r.total], [null, null, 116250]);
    r = await D.doZip(await zipa([Object.assign({}, V2, { xml: false }), Object.assign({}, V1, { xml: false, cnpj: OUTRA })]), le); assert.strictEqual(r.raiz, null); r = await D.doZip(await zipa([Object.assign({}, V2, { xml: false }), Object.assign({}, V1, { xml: false })]), le); assert.strictEqual(r.raiz, '11222333');
    /* vendas demais pra ler uma a uma: é reconhecido, sem total */
    const z = new Zip(); for (let i = 1; i <= D.MAX_VENDAS + 1; i++) z.addFile(RAIZ + '1 de dezembro 2026 - Chave da NF-e ' + CH(i) + '/guia-de-pagamento1.pdf', Buffer.from('x')); let leu = 0; r = await D.doZip(z.toBuffer(), async () => { leu++; return ''; }); assert.deepStrictEqual([r.vendas, r.total, leu], [D.MAX_VENDAS + 1, null, 0]); }
  /* ═══ E ═══ */
  { const empresas = [{ id: 'girassol', raiz: '11222333', nomes: ['Loja de Teste'] }, { id: 'ambtotal', raiz: '55666777', nomes: ['Outra Loja'] }], NOME = '2026-12-01_2026-12-31 - Comprovantes do DIFAL.zip', b = await zipa([V1]);
    let r = await F.preparar({ nome: NOME, conteudo: b, eu: 'girassol', empresas });
    assert.deepStrictEqual([r.ok, r.ext, r.origem, r.tipo, r.de, r.ate, r.geral, r.nome, r.outra, r.avisos, /^difal-ml:/.test(r.marca)], [true, 'zip', 'mercado-livre', 'comprovante', '2026-12', '2026-12', false, 'Mercado Livre DIFAL dez-2026 - 1 venda - R$ 162,50 (multa e juros R$ 12,50).zip', null, [], true]);
    r = await F.preparar({ nome: NOME, conteudo: b, eu: 'ambtotal', empresas }); assert.deepStrictEqual(r.outra, { id: 'girassol', como: 'cnpj' }, 'subido na empresa errada: é dito de quem é');
    r = await F.preparar({ nome: 'baixado.zip', conteudo: await zipa([Object.assign({}, V1, { cnpj: OUTRA })]), eu: 'girassol', empresas }); assert.deepStrictEqual([r.origem, r.outra && r.outra.id], ['mercado-livre', 'ambtotal']);
    /* sem o dia do débito nem o do pagamento, o mês é o do nome do arquivo */
    r = await F.preparar({ nome: NOME, conteudo: await zipa([Object.assign({}, V1, { dia: '31 de fevereiro 2026', recibo: 'x' })]), eu: 'girassol', empresas }); assert.deepStrictEqual([r.de, r.ate, r.nome], ['2026-12', '2026-12', 'Mercado Livre DIFAL dez-2026 - 1 venda - R$ 162,50 (multa e juros R$ 12,50).zip']);
    /* o zip que não é do DIFAL entra como antes; e o que o servidor não pôde ler por dentro não é aberto */
    const z = new Zip(); z.addFile('a.txt', Buffer.from('x')); r = await F.preparar({ nome: 'coisas.zip', conteudo: z.toBuffer(), eu: 'girassol', empresas }); assert.ok(r.ok && r.origem !== 'mercado-livre' && !r.marca);
    r = await F.preparar({ nome: NOME, conteudo: b, eu: 'girassol', empresas, semLer: true }); assert.ok(r.ok && r.origem !== 'mercado-livre' && !r.marca, 'sem ler, não inventa'); }
  /* ═══ F ═══ pela rota de verdade: o zip do DIFAL é guardado INTEIRO (um documento), e o zip comum continua sendo aberto arquivo por arquivo (Codex #2587) */
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'difal-')), log = console.log; console.log = () => {};
    try {
      const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, x) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(x)); }, readBody: async (q) => q.corpo, validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: dir, ligado: true, agora: () => Date.parse('2027-01-03T12:00:00Z') });
      const sobe = async (nome, arquivo) => { const req = Readable.from([arquivo]), res = { h: {}, writeHead: (st) => { res.st = st; }, end: () => {}, setHeader: () => {} }; req.headers = { cookie: 'chefe', host: 'x', origin: 'http://x', 'content-length': String(arquivo.length), 'x-financas': encodeURIComponent(JSON.stringify({ nome })) }; await rota(req, res, new URL('http://x/g/financas-enviar'), 'POST'); return res; };
      const b = await zipa([V1, V2]); let r = await sobe('2026-12-01_2026-12-31 - Comprovantes do DIFAL.zip', b);
      assert.deepStrictEqual([r.st, r.corpo.arquivos.length, r.corpo.arquivos[0].situacao, r.corpo.arquivos[0].nome, r.corpo.arquivos[0].origem, r.corpo.arquivos[0].tipo, r.corpo.arquivos[0].de], [200, 1, 'guardado', 'Mercado Livre DIFAL dez-2026 - 2 vendas - R$ 1.162,50 (multa e juros R$ 12,50).zip', 'mercado-livre', 'comprovante', '2026-12'], JSON.stringify(r.corpo));
      r = await sobe('baixei de novo.zip', await zipa([V2, V1])); assert.deepStrictEqual([r.corpo.arquivos.length, r.corpo.arquivos[0].situacao], [1, 'ja'], 'a mesma seleção baixada de novo não entra repetida');
      const z = new Zip(); z.addFile('a.txt', Buffer.from('um')); z.addFile('b.txt', Buffer.from('dois')); r = await sobe('coisas.zip', z.toBuffer()); assert.strictEqual(r.corpo.arquivos.length, 2, 'o zip comum continua aberto arquivo por arquivo');
      /* o DIFAL com outro documento junto: nada some — cada arquivo entra por si */
      r = await sobe('misturado.zip', await zipa([Object.assign({}, V1, { n: 4600 })], { mais: [['Extrato do banco 2026-11.csv', 'data;valor\n01/11/2026;10,00']] })); assert.ok(r.corpo.arquivos.length === 5 && r.corpo.arquivos.some((a) => /Extrato do banco/.test(a.nome)), JSON.stringify(r.corpo.arquivos.map((a) => a.nome)));
      /* o zip do DIFAL maior que um arquivo (25 MB) não é recusado inteiro: abre um a um, como sempre foi */
      const grande = await zipa([Object.assign({}, V1, { n: 4500 })], { mais: [[RAIZ + '19 de dezembro 2026 - Chave da NF-e ' + CH(4500) + '/peso.bin', require('crypto').randomBytes(F.MAX_BYTES + 1024)]] }); assert.ok(grande.length > F.MAX_BYTES && D.ehDoDifal(grande)); r = await sobe('grande.zip', grande); assert.ok(r.st === 200 && r.corpo.arquivos.length > 1 && r.corpo.arquivos.some((a) => a.situacao === 'guardado'), JSON.stringify(r.corpo).slice(0, 300));
    } finally { console.log = log; fs.rmSync(dir, { recursive: true, force: true }); } }
  console.log('✓ zip do DIFAL do Mercado Livre no Financeiro: o que se lê da guia e do recibo, as letras separadas, o que não é, o que não deu pra ler, e de quem é');
  process.exit(0);   /* (a rota do Financeiro deixa relógios ligados) */
})().catch((e) => { console.error(e); process.exit(1); });
