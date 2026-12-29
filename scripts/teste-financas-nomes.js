'use strict';
/* O NOME COM O ACENTO QUEBRADO E O "NÃO SEI DE QUEM É" (27/12/2026 — lib/financas-arquivo), com o código de produção. O dono subiu o ano num zip só e 40 arquivos vieram com
   "não sei … ✏️ Dizer". A: o nome · B: de quem, o que é e de que mês · C: o que já estava guardado se acerta sozinho. Nomes, CNPJ e valores inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { PDFDocument, StandardFonts } = require('pdf-lib');
const F = require('../lib/financas-arquivo'), T0 = Date.parse('2026-12-27T12:00:00Z');
const pdf = async (linhas) => { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage(); linhas.forEach((t, i) => p.drawText(t, { x: 10, y: 800 - i * 9, size: 7, font: f })); return Buffer.from(await d.save()); };
/* o mesmo nome, lido pela tabela errada (é o que o zip faz) */
const DOS = { 0xc3: '├', 0xa1: 'í', 0xa2: 'ó', 0xa3: 'ú', 0xa7: 'º', 0xad: '¡', 0xb3: '│', 0x87: 'ç', 0x83: 'â' }, noDos = (t) => [...Buffer.from(t)].map((b) => (b < 128 ? String.fromCharCode(b) : DOS[b] || assert.fail('falta ' + b.toString(16)))).join(''), noLatim = (t) => Buffer.from(t).toString('latin1');
const DAS = (meses) => ['Documento de Arrecadação', 'do Simples Nacional', '11.222.333/0001-44', 'EMPRESA LTDA', 'Pagar este documento até', '22/06/2026'].concat(meses.flatMap((m) => [m, '22/06/2026']));
/* a linha digitável: o fator 1559 é 04/09/2026 */
const BOLETO = (fator) => ['RECIBO DO PAGADOR', '12345.67890 12345.678901 12345.678901 7 ' + fator + '0000500000', 'Data do documento 24/08/2026'];
const base = (b, x) => Object.assign({ ok: true, ext: 'pdf', nome: 'x.pdf', sha: crypto.createHash('sha256').update(b).digest('hex'), de: null, ate: null, geral: false, origem: 'outro', tipo: 'outro', avisos: [] }, x);

(async () => {
  /* ═══ A ═══ */
  for (const n of ['Relatorio_de_Saída.pdf', 'Notas_não_lançadas.pdf', 'DECLARAÇÃO.pdf', 'Relatório.xlsx', 'Apuração.pdf']) assert.deepStrictEqual([F.acertaNome(noDos(n)), F.acertaNome(noLatim(n)), F.acertaNome(n), F.acertaNome(n.normalize('NFD'))], [n, n, n, n.normalize('NFD')]);
  assert.strictEqual(noDos('Saída'), 'Sa├¡da');
  assert.deepStrictEqual(['nome comum.pdf', 'Sa├ da.pdf', 'preço €10.pdf', '日本.pdf', '', null].map(F.acertaNome), ['nome comum.pdf', 'Sa├ da.pdf', 'preço €10.pdf', '日本.pdf', '', ''], 'o que não é acento quebrado fica como veio');

  /* ═══ B ═══ */
  const v = async (nome, b) => { const p = await F.preparar({ nome, conteudo: b }); return [p.origem, p.tipo, p.de, p.ate, p.avisos.length]; }, foto = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]), nada = await pdf(['uma folha qualquer com bastante palavra escrita', 'mas que nada diz sobre ela mesma aqui dentro']);
  assert.strictEqual((await F.preparar({ nome: noDos('09.2026_Relatorio_de_Saída.pdf'), conteudo: nada })).nome, '09.2026_Relatorio_de_Saída.pdf');
  assert.deepStrictEqual([await v(noDos('09.2026_Relatorio_de_Saída.pdf'), nada), await v(noDos('09.2026_Notas_não_lançadas.pdf'), nada), await v(noDos('Loja_2026-02_DECLARAÇÃO_DO_PGDAS.pdf'), await pdf(['Programa Gerador do Documento de Arrecadação', 'do Simples Nacional - Declaratório']))], [['contabilidade', 'contabil', '2026-09', '2026-09', 0], ['contabilidade', 'contabil', '2026-09', '2026-09', 0], ['governo', 'contabil', '2026-02', '2026-02', 0]]);
  assert.deepStrictEqual([await v('SWIFT_22.01.2026.pdf', nada), await v('Contrato_Cambio_22.01.2026.pdf', nada), await v('Contrato_de_Câmbio_22.01.2026.pdf', nada), await v('Comprovante_Pix_GS1_20.01.2026.jpg', foto), await v('pagtoregistrobr.pdf', nada), await v('Boleto_02.2026.jpg', foto), await v('Contrato_Social.pdf', nada)],
    [['fornecedor', 'comprovante', '2026-01', '2026-01', 0], ['fornecedor', 'comprovante', '2026-01', '2026-01', 0], ['fornecedor', 'comprovante', '2026-01', '2026-01', 0], ['fornecedor', 'comprovante', '2026-01', '2026-01', 0], ['fornecedor', 'comprovante', null, null, 0], ['fornecedor', 'boleto', '2026-02', '2026-02', 0], ['outro', 'documento', null, null, 0]]);
  { const cobra = ['Período: jul/26', 'Serviços + Armazenagem', 'Separação de Pedidos - Correios']; assert.deepStrictEqual([await v('Loja_Relatorio_Julho_2026.pdf', await pdf(cobra)), await v('Loja_Relatorio_Julho_2026.pdf', await pdf(cobra.slice(0, 2)))].map((x) => x.slice(0, 3)), [['fornecedor', 'relatorio', '2026-07'], ['outro', 'relatorio', '2026-07']], 'a cobrança do galpão diz as duas coisas; uma só não basta'); }
  /* a guia do Estado, sem nada no nome: quem diz é o papel, e o mês é o do vencimento, dito */
  { const p = await F.preparar({ nome: 'TAXA_DA_JUNTA.pdf', conteudo: await pdf(['Governo do Estado', 'Documento de Arrecadação de Receitas Estaduais', '07 - Data de Vencimento 23/03/2026']) }); assert.deepStrictEqual([p.origem, p.tipo, p.de, p.avisos], ['governo', 'guia', '2026-03', ['o nome não diz o mês: guardei pelo vencimento, 23/03/2026']]); }
  assert.deepStrictEqual((await v('abc.pdf', await pdf(['Programa Gerador do Documento de Arrecadação', 'do Simples Nacional - Declaratório']))).slice(0, 2), ['outro', 'outro'], 'a declaração não é a guia');
  /* o boleto sem mês no nome: a linha digitável; com mês no nome, vale o nome */
  assert.deepStrictEqual([await v('Boleto NF 1234.pdf', await pdf(BOLETO(1559))), await v('Boleto 08.2026.pdf', await pdf(BOLETO(1559))), await v('Boleto NF.pdf', nada)], [['fornecedor', 'boleto', '2026-09', '2026-09', 1], ['fornecedor', 'boleto', '2026-08', '2026-08', 0], ['fornecedor', 'boleto', null, null, 0]]);
  assert.deepStrictEqual([F.vencimentoDe(BOLETO(1559).join(' ')), F.vencimentoDe(BOLETO(1000).join(' ')), F.vencimentoDe(BOLETO(9999).join(' ')), F.vencimentoDe(BOLETO('0000').join(' ')), F.vencimentoDe('Data de Vencimento 23/13/2026'), F.vencimentoDe('')], ['2026-09-04', '2025-02-22', null, null, null, null], 'o fator que daria muito longe é de antes de 2025: não se diz');
  /* a guia do Simples vai pro mês das VENDAS, mesmo que o nome diga o do pagamento */
  { const p = await F.preparar({ nome: 'Lojaboleto22.6.2026DAS.pdf', conteudo: await pdf(DAS(['Maio/2026'])) }); assert.deepStrictEqual([p.de, p.ate, p.avisos], ['2026-05', '2026-05', ['o nome diz 06/2026, mas a guia é das vendas de 05/2026: guardei nesse mês']]); }
  assert.deepStrictEqual([await v('DAS-recalculado.pdf', await pdf(DAS(['abril/2026', 'julho/2026', 'Março/2026']))), await v('DAS_05.2026.pdf', await pdf(DAS(['maio/2026']))), await v('Extrato_DAS_05.2026.pdf', await pdf(['Extrato do Simples Nacional', 'novembro/2026']))], [['governo', 'guia', '2026-03', '2026-07', 0], ['governo', 'guia', '2026-05', '2026-05', 0], ['governo', 'guia', '2026-05', '2026-05', 0]]);

  /* o quadro: a declaração do Simples que chegou uma vez não vira "falta" nos outros meses; a do contador, sim */
  { const d = (id, origem, m) => ({ id, origem, tipo: 'contabil', de: m, ate: m }); assert.deepStrictEqual(F.quadro([d('F1', 'governo', '2026-02'), d('F2', 'contabilidade', '2026-02'), d('F3', 'contabilidade', '2026-04')], '2026', '2026-06').map((x) => [x.origem, x.faltam, x.meses[1]]), [['contabilidade', [3, 5], ['F2']], ['governo', [], ['F1']]]); }

  /* ═══ C ═══ */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-nomes-')), poe = (b, x) => { const g = F.guardar(d, base(b, x), b, 'chefe', T0); assert.ok(g.ok && !g.ja); return g.doc.id; }, doc = (id) => F.lista(d).docs.find((x) => x.id === id), k = (id) => { const x = doc(id); return [x.nome, x.origem, x.tipo, x.de, x.rev]; }; let n = 0; const folha = (l) => pdf(l.concat('folha ' + n++));
    const saida = poe(await folha(['x']), { nome: noDos('07.2026_Relatorio_de_Saída.pdf'), tipo: 'relatorio', de: '2026-07', ate: '2026-07' }), banco = poe(await folha(['Período do extrato 03 / 2026']), { nome: noDos('Banco_do_Brasil_Março_2026_Extrato.pdf'), origem: 'banco-do-brasil', tipo: 'extrato', de: '2026-03', ate: '2026-03' });
    const guia = poe(await folha(DAS(['Maio/2026'])), { nome: 'boleto22.6.2026DAS.pdf', origem: 'governo', tipo: 'guia', de: '2026-06', ate: '2026-06' }), certa = poe(await folha(DAS(['Junho/2026'])), { nome: '06.2026_DAS.pdf', origem: 'governo', tipo: 'guia', de: '2026-06', ate: '2026-06' });
    const boleto = poe(await folha(BOLETO(1559)), { nome: 'Boleto NF 1.pdf', tipo: 'boleto' }), doDono = poe(await folha(['y']), { nome: noDos('08.2026_Relatorio_de_Saída.pdf'), tipo: 'relatorio', de: '2026-08', ate: '2026-08' }), semJeito = poe(await folha(['z']), { nome: 'abc.pdf' });
    /* o que se sabia não é desdito: a pessoa subiu como nota da Shopee, e o nome não diz isso */
    const sabido = poe(await folha(['w']), { nome: 'Boleto 05.2026.pdf', origem: 'shopee', tipo: 'outro', de: '2026-05', ate: '2026-05' });
    assert.ok(F.mudar(d, { id: doDono, rev: 1, acao: 'mudar', origem: 'fornecedor', tipo: 'nf', de: '2026-08', ate: '2026-08', obs: '' }, 'chefe', T0).ok);
    assert.strictEqual(F.quantosPorLer(d), 7); assert.strictEqual(await F.reler(d, T0), 4);
    assert.deepStrictEqual([saida, banco, guia, certa, boleto, doDono, semJeito, sabido].map(k), [['07.2026_Relatorio_de_Saída.pdf', 'contabilidade', 'contabil', '2026-07', 2], ['Banco_do_Brasil_Março_2026_Extrato.pdf', 'banco-do-brasil', 'extrato', '2026-03', 2], ['boleto22.6.2026DAS.pdf', 'governo', 'guia', '2026-05', 2], ['06.2026_DAS.pdf', 'governo', 'guia', '2026-06', 1],
      ['Boleto NF 1.pdf', 'fornecedor', 'boleto', '2026-09', 2], [noDos('08.2026_Relatorio_de_Saída.pdf'), 'fornecedor', 'nf', '2026-08', 2], ['abc.pdf', 'outro', 'outro', null, 1], ['Boleto 05.2026.pdf', 'shopee', 'outro', '2026-05', 1]]);
    assert.strictEqual(doc(saida).veio_como, noDos('07.2026_Relatorio_de_Saída.pdf')); assert.deepStrictEqual([F.quantosPorLer(d), await F.reler(d, T0)], [0, 0], 'uma vez só');
    /* o nome quebrado que, consertado, diz menos do que já se sabia: fica como está */
    const menos = poe(await folha(['v']), { nome: noDos('Saída.pdf'), origem: 'fornecedor', tipo: 'nf', de: '2026-02', ate: '2026-02' }); await F.reler(d, T0); assert.deepStrictEqual(k(menos).slice(1), ['fornecedor', 'nf', '2026-02', 1]); fs.rmSync(d, { recursive: true, force: true }); }
  console.log('✓ teste-financas-nomes: o nome com acento quebrado se conserta, o arquivo diz de quem é, e o que já estava guardado se acerta sozinho');
})().catch((e) => { console.error('✗ FALHOU:', e); process.exit(1); });
