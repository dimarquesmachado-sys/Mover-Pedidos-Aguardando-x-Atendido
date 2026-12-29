'use strict';
/* O COMPROVANTE RECONHECIDO POR DENTRO (29/12/2026 — lib/financas-arquivo › ehComprovante, pagoEm). O dono: "Quase nunca tiro foto. Mas tem arquivos q sao fotos, comprovantes às vezes."
   A: o que é e o que não é comprovante · B: o dia do pagamento · C: guardar, sem perguntar de quem é · D: a tela. Nomes, valores e códigos inventados; os títulos são os que os bancos escrevem. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const F = require('../lib/financas-arquivo'), T0 = Date.parse('2026-12-29T12:00:00Z'), HOJE = '2026-12', CEL = 'WhatsApp Image 2026-12-15 at 10.11.12.jpg';
let k = 0; const foto = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('foto inventada numero ' + (++k))]);
const prep = async (texto, nome = CEL) => F.preparar({ nome, conteudo: foto(), daFoto: texto }), ve = async (texto, nome) => { const p = await prep(texto, nome); return [p.origem, p.tipo, p.de, p.ate]; };
const PIX = 'Banco Inventado 10:12\nComprovante de Pix\nValor R$ 1.200,00\nData e hora 05/11/2026 às 10:12\nPara Fulano de Tal\nID da transação E123';

(async () => {
  /* ═══ A ═══ */
  for (const [t, origem] of [[PIX, 'outro'], ['Pix enviado! R$ 50,00 para Fulano em 05/11/2026', 'outro'], ['Comprovante de transferência\n05 NOV 2026 - 10:12:13\nValor R$ 10,00', 'outro'], ['Transferência realizada com sucesso quinta-feira, 5 de novembro de 2026 às 10:12', 'outro'],
    ['AUTOATENDIMENTO SEGUNDA VIA COMPROVANTE DE PAGAMENTO DE TITULOS CLIENTE: LOJA DATA DE VENCIMENTO 10/12/2026 DATA DO PAGAMENTO 05/11/2026 VALOR COBRADO 10,00', 'fornecedor'], ['Pagamento efetuado Boleto de Fornecedor Inventado pago em 05/11/2026', 'fornecedor'],
    ['COMPROVANTE DE PAGAMENTO DARF Documento de Arrecadação de Receitas Federais data do pagamento 05/11/2026', 'governo'], ['Comprovante de pagamento Simples Nacional 05/11/2026', 'governo']]) assert.deepStrictEqual(await ve(t), [origem, 'comprovante', '2026-11', '2026-11'], t);
  for (const t of ['Extrato de conta corrente 05/11/2026 Pix enviado Fulano 10,00', 'Movimentos do mês total de entradas 10,00 total de saídas 5,00 pix enviado Fulano 05/11/2026', 'Pix enviado Fulano saldo do dia 10,00', 'Comprovante de agendamento Pix enviado em 05/11/2026', 'Pagamento realizado: agendado para 05/11/2026',
    'Boleto. De posse do comprovante de pagamento, contate o gerente 05/11/2026', 'Este papel não vale como comprovante de pagamento 05/11/2026', 'Recibo do pagador comprovante de pagamento local de pagamento qualquer banco', 'Comprovante de entrega 05/11/2026', 'x '.repeat(250) + 'comprovante de pagamento 05/11/2026'])
    assert.notStrictEqual((await prep(t)).tipo, 'comprovante', t);
  /* a guia começa pelo documento, mesmo dizendo depois que serve de comprovante */
  assert.strictEqual((await prep('Documento de Arrecadação do Simples Nacional via comprovante de pagamento Período de Apuração Novembro/2026')).tipo, 'guia');
  /* o que o nome diz: "boleto" ou "DAS" que por dentro é o comprovante é comprovante; extrato e nota, não */
  assert.deepStrictEqual([await ve(PIX, 'boleto galpão 10-2026.jpg'), (await ve(PIX, 'DAS pago.jpg')).slice(0, 2), (await ve(PIX, 'extrato 10-2026.jpg'))[1]], [['fornecedor', 'comprovante', '2026-10', '2026-10'], ['governo', 'comprovante'], 'extrato']);

  /* ═══ B ═══ */
  const dia = async (t, nome) => { const p = await prep('Comprovante de pagamento ' + t, nome); return [p.de, (p.avisos.find((a) => /pagamento/.test(a)) || '').split(', ')[1] || null]; };
  assert.deepStrictEqual(await dia('emitido 29/12/2026 data da transferência: 05/11/2026'), ['2026-11', '05/11/2026'], 'a data de quem imprimiu a 2ª via não é a do pagamento');
  assert.deepStrictEqual(await dia('vencimento: 10/12/2026 05/11/2026'), ['2026-11', '05/11/2026']); assert.deepStrictEqual(await dia('realizado em sexta-feira, 06 de novembro de 2026 consultado 29/12/2026'), ['2026-11', '06/11/2026']);
  assert.deepStrictEqual([await dia('03/11/2026 04/11/2026'), await dia('03/11/2026 04/12/2026'), await dia('sem data nenhuma'), await dia('31/02/2026'), await dia('vencimento 10/12/2026')], [['2026-11', '11/2026'], [null, null], [null, null], [null, null], [null, null]], 'na dúvida, sem mês');
  assert.deepStrictEqual([await dia('05/11/26 05.11.2026'), await dia('1 fev. 2026'), await dia('05-11-2026'), await dia('5/dez/2026')], [['2026-11', '05/11/2026'], ['2026-02', '01/02/2026'], ['2026-11', '05/11/2026'], ['2026-12', '05/12/2026']]);
  /* o mês que a pessoa escreveu manda: o aluguel de outubro, pago em novembro */
  assert.deepStrictEqual(await ve(PIX, 'comprovante aluguel outubro 2026.jpg'), ['outro', 'comprovante', '2026-10', '2026-10']); assert.deepStrictEqual((await ve(PIX, 'comprovante aluguel.jpg')).slice(1), ['comprovante', '2026-11', '2026-11']);

  /* ═══ C ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-')), sobe = async (nome, texto) => { const b = foto(), p = await F.preparar({ nome, conteudo: b }), x = F.guardar(dir, p, b, 'chefe', T0).doc; return texto ? (await F.daFoto(dir, { id: x.id, texto, certeza: 90 }, T0, HOJE)).doc : x; };
  { const x = await sobe(CEL, PIX); assert.deepStrictEqual([x.origem, x.tipo, x.de, x.avisos], ['outro', 'comprovante', '2026-11', ['li pela foto: confira se está certo', 'o nome não diz o mês: guardei pelo dia do pagamento, 05/11/2026']]); }
  { const x = await sobe('comprovante aluguel 10-2026.jpg'); assert.deepStrictEqual([F.queFoto(x), x.avisos], [false, []], 'o nome já diz o que é e o mês: não precisa ler, nem perguntar de quem é'); }
  /* guardada pelo nome como boleto, guia ou fatura: a leitura diz que é o comprovante, e isso vale. O dono que já se sabia não é trocado (Codex #2503) */
  for (const [nome, origem] of [['boleto.jpg', 'fornecedor'], ['DAS pago.jpg', 'governo'], ['fatura.jpg', 'outro']]) { const x = await sobe(nome); assert.notStrictEqual(x.tipo, 'comprovante'); const y = await sobe(nome, PIX); assert.deepStrictEqual([y.origem, y.tipo, y.de, y.avisos[0]], [origem, 'comprovante', '2026-11', 'li pela foto: confira se está certo'], nome); }
  { const y = await sobe('mercado pago boleto.jpg', PIX); assert.deepStrictEqual([y.origem, y.tipo], ['mercado-pago', 'comprovante']); }
  /* o agendado que se chama "comprovante" não ganha o mês, nem a frase de que foi pago; e sem o título, só vale a data que o papel chama de pagamento */
  { const y = await sobe('comprovante agendamento.jpg', 'Comprovante de agendamento Pix data do pagamento 05/11/2026 valor banco inventado fulano de tal'); assert.deepStrictEqual([y.tipo, y.de, y.avisos.some((a) => /guardei pelo/.test(a))], ['comprovante', null, false]); }
  assert.deepStrictEqual([(await prep('um papel qualquer de 05/11/2026', 'comprovante x.jpg')).de, (await prep('um papel qualquer impresso 29/12/2026 pago em 05/11/2026', 'comprovante x.jpg')).de], [null, '2026-11']);
  /* a foto que já tinha sido lida, sem ninguém reconhecer, é lida de novo; o que a pessoa disse, não */
  { const a = await sobe(CEL, 'folha qualquer com bastante palavra mas que nada diz sobre conta'), ind = path.join(dir, 'financas/indice.json'), j = JSON.parse(fs.readFileSync(ind, 'utf8')); assert.strictEqual(F.queFoto(a), false); for (const x of j.docs) if (x.id === a.id) x.foto = 1; fs.writeFileSync(ind, JSON.stringify(j)); assert.strictEqual(F.queFoto(F.lista(dir).docs.find((x) => x.id === a.id)), true); }
  /* o PDF guardado antes, que ninguém reconheceu, se acerta sozinho */
  { const { PDFDocument, StandardFonts } = require('pdf-lib'), d = await PDFDocument.create(), pg = d.addPage([400, 600]), f = await d.embedFont(StandardFonts.Helvetica); PIX.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split('\n').forEach((t, n) => pg.drawText(t, { x: 20, y: 560 - n * 20, size: 10, font: f })); const b = Buffer.from(await d.save()), p = await F.preparar({ nome: 'arquivo.pdf', conteudo: b });
    const x = F.guardar(dir, Object.assign({}, p, { tipo: 'outro', de: null, ate: null, avisos: [] }), b, 'chefe', T0).doc, ind = path.join(dir, 'financas/indice.json'), j = JSON.parse(fs.readFileSync(ind, 'utf8')); j.docs.find((y) => y.id === x.id).leitura = 8; fs.writeFileSync(ind, JSON.stringify(j)); await F.reler(dir, T0); const y = F.lista(dir).docs.find((z) => z.id === x.id); assert.deepStrictEqual([y.tipo, y.de], ['comprovante', '2026-11']); }

  /* ═══ D ═══ */
  const tela = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/financas.html'), 'utf8'), i = tela.indexOf('function faltaDizer(d){'), f = tela.indexOf('\n}', i) + 2; assert.ok(i > 0 && f > i);
  const falta = new Function('esc', 'acha', 'editando', 'emCima', tela.slice(i, f) + ' return faltaDizer;')(String, () => null, null, false), d = (o) => Object.assign({ id: 'F1', origem: 'outro', tipo: 'comprovante', de: '2026-11', ate: '2026-11' }, o);
  assert.strictEqual(falta(d()), ''); assert.ok(/de que mês é/.test(falta(d({ de: null }))) && !/de quem é/.test(falta(d({ de: null })))); assert.ok(/de quem é/.test(falta(d({ tipo: 'boleto' }))));
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ teste-financas-comprovante: o comprovante é reconhecido pelo título, guardado no mês em que se pagou, e o extrato, a guia e o boleto não se passam por ele'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
