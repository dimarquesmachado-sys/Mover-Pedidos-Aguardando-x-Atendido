'use strict';
/* OS PAPÉIS DO MÊS: FOLHA, INSS, FGTS, PLANO DE SAÚDE, ÁGUA, TAXA DA PREFEITURA (28/12/2026 — lib/financas-arquivo, lib/checkout/rotas-financas), com o código de produção.
   O dono: "Tem os arquivos q a contabilidade gera por conta da folha de pagamento … Quero subir mas sem problemas isso e dos outros meses. Me ajuda. senão fica dando mto erro edição
   pra preencher". A: cada papel diz sozinho de quem é, o que é e o mês, tenha o nome que tiver · B: só pelo nome (a foto) · C: o que já estava guardado se acerta · D: o servidor cheio.
   Nomes, CNPJ e valores inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { Readable } = require('stream');
const { PDFDocument, PDFName, StandardFonts } = require('pdf-lib');
const F = require('../lib/financas-arquivo'), T0 = Date.parse('2026-12-28T12:00:00Z');
const pdf = async (linhas) => { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage(); linhas.forEach((t, i) => p.drawText(t, { x: 10, y: 800 - i * 9, size: 7, font: f })); return Buffer.from(await d.save()); };
/* a letra própria, que só a ToUnicode explica: um número por letra (o carnê da prefeitura) ou dois (`t0`, a guia do FGTS). `hexa`: <..> no lugar de (..) */
const letraPropria = async (texto, hexa, t0) => {
  const d = await PDFDocument.create(), p = d.addPage(), c = d.context, letras = [...new Set(texto)], h = (n, k) => n.toString(16).padStart(k, '0');
  const cmap = 'beginbfchar\n' + letras.map((x, i) => '<' + h(i + 1, t0 ? 4 : 2) + '> <' + h(x.charCodeAt(0), 4) + '>').join('\n') + '\nendbfchar', codigos = [...texto].map((x) => letras.indexOf(x) + 1);
  p.node.set(PDFName.of('Resources'), c.obj({ Font: { F9: c.register(c.obj({ Type: 'Font', Subtype: t0 ? 'Type0' : 'TrueType', BaseFont: 'AAAAAA+X', ToUnicode: c.register(c.flateStream(cmap)) })) } }));
  p.node.set(PDFName.of('Contents'), c.register(c.flateStream('BT /F9 8 Tf ' + (hexa ? '<' + codigos.map((n) => h(n, t0 ? 4 : 2)).join('') + '>' : '(' + codigos.map((n) => (t0 ? '\\000' : '') + (n === 10 ? '\\n' : '\\' + n.toString(8).padStart(3, '0'))).join('') + ')') + ' Tj ET'))); return Buffer.from(await d.save());
};
const EMPRESA = ['EMPRESA INVENTADA LTDA', 'CNPJ: 11.222.333/0001-44'];
const MENSAL = ['Emissão: 02/09/2026', 'EXTRATO MENSAL', 'Todos 08/2026', 'Empresa: Competência: Cálculo:', 'Folha Mensal', ...EMPRESA, 'Salário: 1.000,00', 'Adm: 01/11/2017', 'Líquido: 900,00'];
const LIQUIDOS = ['RELAÇÃO GERAL DOS LÍQUIDOS', ...EMPRESA, 'Cálculo: Folha Mensal', 'Competência: 08/2026', 'Emissão: 02/09/2026', 'Empregados', '1 FULANO DE TAL 900,00'];
const RECIBO = (m) => ['Código Descrição Referência', ...EMPRESA, 'Nome do Funcionário', 'Folha Mensal ' + m + ' de 2026', 'Admissão: 01/11/2017', 'Salário Base 1.000,00', '05/09/2026'];
/* (01/01/2027) o extrato mensal e o recibo do ADIANTAMENTO (o 13º), como a contabilidade manda junto do holerite: sem "Extrato Mensal" nem "Folha Mensal" escritos */
const ADIANT_EXTRATO = ['Página: 1/1 Emissão: 20/11/2026 Horas: 10:00:00', 'FULANO 11/2026', 'Empresa: Competência: Cálculo:', '13o Adiantamento', ...EMPRESA, '1 FULANO DE TAL Empr.: 01/11/2017 Adm:', 'Trabalhando CPF: Situação: Celetista Vínculo:', 'Cargo: 1 ESTOQUISTA', 'Descontos 0,00'];
const ADIANT_RECIBO = ['Assinatura do Funcionário', 'Código Descrição Referência Vencimentos Descontos', '13o ADIANTADO 30,00 900,00', ...EMPRESA, 'FULANO DE TAL Nome do Funcionário CBO 414105', 'Departamento 1 Filial 13o. Adiantamento Novembro de 2026', 'Admissão 01/11/2017'];
const RELACAO = ['Vencimento da Guia:', '18/09/2026', 'Detalhe da Guia Emitida', 'Total da Guia (FGTS):', 'Relação de Trabalhadores', '08/2026 FULANO DE TAL 80,00', '08/2026 BELTRANO 80,00'];
const DARF = ['Documento de Arrecadação', 'de Receitas Federais', ...EMPRESA, 'Pagar este documento até', '18/09/2026', 'agosto/2026', '1082 CONTR PREV 100,00'];
const FGTS = ['CPF/CNPJ do Empregador', '08/2026 MENSAL', 'Pagar este documento até', '18/09/2026', 'GFD - Guia do FGTS Digital', '08/2026 2 160,00', 'Total da Guia: 160,00', 'x'.repeat(120)];
const BOLETO = ['PORTO INVENTADO', 'Vencimento', '12345678901234567890112345678901715740000100000'.slice(0, 32) + '7' + '1574' + '0000100000'];
const DE_CONTA = (n) => ['Conta do mês', '8' + n + '000000001 1 22222222222 2 33333333333 3 44444444444 4'];
/* a parcela: 81, dígitos, valor (11), prefeitura (4), o vencimento (8) e o resto, em 4 blocos de 11 com o conferidor de cada um */
const PARCELA = (dia) => ('8160' + '00000010000' + '9999' + dia.split('/').reverse().join('') + '0'.repeat(17)).match(/\d{11}/g).map((x) => x + ' 7').join(' ');
/* (a data do lançamento sai em toda via, como o vencimento) */
const CARNE = ['Prefeitura Municipal de Cidade Inventada', 'CARNE GERAL 2026 TAXA DE LICENCA', ...['28/09/2026', '10/10/2026', '10/01/2027'].flatMap((d) => ['Lançamento 26/06/2026', d, d, PARCELA(d)])];

(async () => {
  const v = async (nome, b) => { const p = await F.preparar({ nome, conteudo: b }); return [p.origem, p.tipo, p.de, p.ate]; }, foto = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]), nada = await pdf(['texto qualquer']);
  const folha = (m) => ['contabilidade', 'folha', m, m], guia = (m, n) => ['governo', 'guia', m, n || m], AGO = '2026-08';

  /* ═══ A — com o nome que a contabilidade deu, e com um nome que não diz nada ═══ */
  for (const [nome, b, quer] of [['Extrato Mensal.pdf', await pdf(MENSAL), folha(AGO)], ['Relatório de Líquidos.pdf', await pdf(LIQUIDOS), folha(AGO)], ['Recibos5.9loja2026Pagamento.pdf', await pdf(RECIBO('Agosto')), folha(AGO)], ['Relação FGTS 08.2026.pdf', await pdf(RELACAO), folha(AGO)], ['546-ExtratoMensal-112026.pdf', await pdf(ADIANT_EXTRATO), folha('2026-11')], ['546-RecibodePagamento-112026.pdf', await pdf(ADIANT_RECIBO), folha('2026-11')],
    ['GUIA INSS 08.2026.pdf', await pdf(DARF), guia(AGO)], ['GUIA FGTS 08.2026.pdf', await letraPropria(FGTS.join(' '), false, true), guia(AGO)], ['Planosaúde14.09.26.pdf', await pdf(BOLETO), ['fornecedor', 'boleto', '2026-09', '2026-09']]]) for (const n of [nome, 'x.pdf']) assert.deepStrictEqual(await v(n, b), quer, nome + ' como ' + n);
  /* (01/01/2027) o do adiantamento só vale com os campos do papel TODOS: faltando um, não é folha (o nome "ExtratoMensal" segue dizendo extrato); e o extrato do banco, que tem saldo, nunca é */
  for (const [l, quer] of [[ADIANT_EXTRATO.filter((x) => !/Adm:/.test(x)), 'extrato'], [ADIANT_EXTRATO.map((x) => x.replace('Competência:', 'Comp.')), 'extrato'], [ADIANT_EXTRATO.map((x) => x.replace('Cálculo:', 'Calc.')), 'extrato'], [ADIANT_EXTRATO.map((x) => x.replace('Situação:', '').replace('Vínculo:', '').replace('Cargo:', '')), 'extrato'], [ADIANT_EXTRATO.concat('Saldo anterior 10,00'), 'extrato'], [ADIANT_EXTRATO.map((x) => x.replace('Adm:', 'Madm:')), 'extrato'],
    [ADIANT_RECIBO.map((x) => x.replace('CBO', 'Cod')), 'outro'], [ADIANT_RECIBO.map((x) => x.replace('CBO', 'ACBOX')), 'outro'], [ADIANT_RECIBO.map((x) => x.replace('Nome do Funcionário', 'Nome')), 'outro'], [ADIANT_RECIBO.map((x) => x.replace('Descontos', 'Desc.')), 'outro'], [ADIANT_RECIBO.concat('Extrato de conta corrente'), 'extrato']]) assert.strictEqual((await F.preparar({ nome: '546-ExtratoMensal.pdf', conteudo: await pdf(l) })).tipo === 'folha' ? 'folha' : quer, quer, l.join(' | ').slice(0, 160));
  assert.deepStrictEqual(await v('x.pdf', await pdf(ADIANT_RECIBO.map((x) => x.replace('Novembro de 2026', 'Novembro')))), ['contabilidade', 'folha', null, null], 'sem o mês escrito, não se inventa');
  /* o nome diz o mês do pagamento; o papel, o trabalhado: vale o do papel, e isso é dito */
  { const p = await F.preparar({ nome: 'Holerites 09.2026.pdf', conteudo: await pdf(RECIBO('Agosto')) }); assert.deepStrictEqual([p.de, p.avisos], [AGO, ['o nome diz 09/2026, mas a folha é de 08/2026: guardei nesse mês']]); }
  { const p = await F.preparar({ nome: 'GUIA INSS 09.2026.pdf', conteudo: await pdf(DARF) }); assert.deepStrictEqual([p.de, p.avisos], [AGO, ['o nome diz 09/2026, mas a guia é da competência de 08/2026: guardei nesse mês']]); }
  /* dois meses empatados na folha: não se escolhe um */
  assert.deepStrictEqual(await v('x.pdf', await pdf(LIQUIDOS.concat('Competência: 07/2026'))), folha(null));
  /* o extrato do banco que fala em folha e salário continua extrato */
  assert.deepStrictEqual((await v('Extrato BB 08.2026.pdf', await pdf(['Extrato de Conta Corrente', 'Saldo Anterior 10,00', '05/08/2026 Pagamento Folha Mensal Salário: empregados']))).slice(0, 2), ['banco-do-brasil', 'extrato']);
  assert.deepStrictEqual((await v('x.pdf', await pdf(['Saldo Anterior 10,00', 'Folha Mensal empregados'])))[1], 'outro');
  /* a conta de consumo e a taxa: quem diz é o 2º número da linha digitável */
  assert.deepStrictEqual([await v('a.pdf', await pdf(DE_CONTA(2))), await v('a.pdf', await pdf(DE_CONTA(3))), await v('a.pdf', await pdf(DE_CONTA(4))), await v('Fatura.pdf', await pdf(DE_CONTA(2))), await v('a.pdf', await pdf(DE_CONTA(5))), await v('a.pdf', await pdf(DE_CONTA(1)))].map((x) => x.slice(0, 2)), [['fornecedor', 'fatura'], ['fornecedor', 'fatura'], ['fornecedor', 'fatura'], ['fornecedor', 'fatura'], ['outro', 'outro'], ['outro', 'outro']]);
  /* o carnê: um vencimento por parcela (a data do lançamento, escrita em cada via, não conta), com a letra própria dele, dos dois jeitos de escrever; e o nome "boleto" não o faz de fornecedor */
  for (const b of [await pdf(CARNE), await letraPropria(CARNE.join(' ')), await letraPropria(CARNE.join(' '), true), await pdf(CARNE.map((x) => (/^816/.test(x) ? x.replace(/ /g, '') : x))), await pdf(CARNE.map((x) => (/^816/.test(x) ? x.replace(/(\d{11}) (\d)/g, '$1-$2') : x)))]) assert.deepStrictEqual(await v('cidadetaxaboleto_avista.pdf', b), guia('2026-09', '2027-01'));
  /* a conta de luz tem a leitura de antes, a de agora e a emissão: não vale por dois meses */
  { const luz = [...DE_CONTA(3), 'Leitura anterior 10/08/2026', 'Leitura atual 10/09/2026', 'Emissão 11/09/2026', 'Proxima leitura 10/10/2026', 'Vencimento 20/09/2026']; for (const n of ['Conta de luz 09.2026.pdf', 'x.pdf']) assert.deepStrictEqual(await v(n, await pdf(luz)), ['fornecedor', 'fatura', '2026-09', '2026-09'], n); }
  /* a linha toda junta e a separada dizem o mesmo vencimento */
  assert.deepStrictEqual([F.vencimentoDe(BOLETO[2]), F.vencimentoDe('12345.67890 12345.678901 12345.678901 7 15740000100000'), F.vencimentoDe('9' + BOLETO[2])], ['2026-09-19', '2026-09-19', null]);

  /* ═══ B — só pelo nome ═══ */
  assert.deepStrictEqual([await v('férias Fulano setembro 2026.jpg', foto), await v('Holerite 10-2026.jpg', foto), await v('Relação FGTS 10.2026.jpg', foto), await v('Fatura_Sabesp16,9,26.pdf', nada), await v('Conta de luz 10-2026.jpg', foto), await v('INSS 10.2026.jpg', foto), await v('Investimentos B.Brasil Setembro 2026.pdf', nada), await v('Movimentação MercadoPago Setembro 2026.pdf', nada), await v('Movimentação Setembro 2026.pdf', nada), await v('Boleto 1.234,10.pdf', nada)],
    [folha('2026-09'), folha('2026-10'), folha('2026-10'), ['fornecedor', 'fatura', '2026-09', '2026-09'], ['fornecedor', 'fatura', '2026-10', '2026-10'], guia('2026-10'), ['banco-do-brasil', 'investimento', '2026-09', '2026-09'], ['mercado-pago', 'relatorio', '2026-09', '2026-09'], ['outro', 'outro', '2026-09', '2026-09'], ['fornecedor', 'boleto', null, null]]);
  /* o nome do imposto não passa por cima do que o nome já diz: o comprovante sozinho não pode esconder a guia que falta */
  assert.deepStrictEqual(['Comprovante FGTS 08.2026.pdf', 'Comprovante INSS 08.2026.jpg', 'Comprovante folha de pagamento 08.2026.pdf', 'NF 123 retenção ISS.pdf', 'GPS 08.2026.pdf', 'IPTU 2026.pdf', 'DAS 08.2026.pdf'].map((n) => F.classificar(n, '').tipo), ['comprovante', 'comprovante', 'comprovante', 'nf', 'guia', 'guia', 'guia']);
  /* todo mês tem folha: o mês sem ela aparece como falta */
  assert.deepStrictEqual(F.quadro([['F1', '2026-08'], ['F2', '2026-10']].map(([id, m]) => ({ id, origem: 'contabilidade', tipo: 'folha', de: m, ate: m })), '2026', '2026-11').map((x) => x.faltam), [[9]]);

  /* ═══ C — o que já estava guardado se acerta sozinho; o que a pessoa disse no ✏️ não muda ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'papeis-')), velho = async (nome, b, x) => { const p = Object.assign(await F.preparar({ nome, conteudo: b }), { origem: 'outro', tipo: 'outro', de: null, ate: null, avisos: [] }, x); return F.guardar(dir, p, b, 'chefe', T0).doc.id; };
  const ind = path.join(dir, 'financas', 'indice.json'), a = await velho('Extrato Mensal.pdf', await pdf(MENSAL), { tipo: 'extrato' }), b = await velho('Relatório de Líquidos.pdf', await pdf(LIQUIDOS), { tipo: 'relatorio' }), c = await velho('Recibos.pdf', await pdf(RECIBO('Agosto')), {}), t = await velho('cidadetaxaboleto_avista.pdf', await pdf(CARNE), { origem: 'fornecedor', tipo: 'boleto' }), e = await velho('Extrato Mensal set.pdf', await pdf(MENSAL.concat('x')), { tipo: 'extrato' });
  const m = F.mudar(dir, { id: e, rev: 1, acao: 'mudar', origem: 'outro-banco', tipo: 'extrato', de: '2026-09' }, 'chefe', T0); assert.ok(m.ok, m.erro);
  { const j = JSON.parse(fs.readFileSync(ind, 'utf8')); for (const d of j.docs) d.leitura = 6; fs.writeFileSync(ind, JSON.stringify(j)); }
  assert.strictEqual(await F.reler(dir, T0), 4); const doc = (id) => { const d = F.lista(dir).docs.find((x) => x.id === id); return [d.origem, d.tipo, d.de, d.ate]; };
  assert.deepStrictEqual(doc(t), guia('2026-09', '2027-01'));
  assert.deepStrictEqual([a, b, c, e].map(doc), [folha(AGO), folha(AGO), folha(AGO), ['outro-banco', 'extrato', '2026-09', '2026-09']]);

  /* ═══ D — o servidor cheio: guarda, diz que vai ler sozinho, não pede nada, e lê quando dá ═══ */
  const cache = path.join(dir, 'g'); fs.mkdirSync(cache); const log = console.log; console.log = () => {};
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, k) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(k)); }, readBody: async (q) => q.corpo, validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: cache, ligado: true, cnpjDaEmpresa: () => '11222333000144', agora: () => T0 });
  const sobe = async (u, h, x) => { const req = Object.assign(Readable.from([x]), { headers: Object.assign({ cookie: 'chefe', host: 'x' }, h) }), res = { setHeader() {}, writeHead(s) { res.st = s; }, end() {} }; await rota(req, res, new URL('http://x/g' + u), 'POST'); return res; }, cab = (nome) => ({ 'x-financas': encodeURIComponent(JSON.stringify({ nome })) });
  const abre = async (u = '', o = 'docs') => { const res = {}; await rota({ headers: { cookie: 'chefe', host: 'x' } }, res, new URL('http://x/g/financas-ler' + u), 'GET'); return res.corpo[o]; };
  const mede = process.memoryUsage; let cheio = true; process.memoryUsage = Object.assign(() => (cheio ? Object.assign(mede(), { rss: 459 * 1048576 }) : Object.assign(mede(), { rss: 100 * 1048576 })), { rss: mede.rss });
  const r = await sobe('/financas-enviar', cab('cod123.pdf'), await pdf(LIQUIDOS)), g = r.corpo.arquivos[0];
  assert.deepStrictEqual([r.st, g.situacao, g.origem, g.vai_ler, /Leio sozinho daqui a pouco, não precisa preencher nada/.test(g.avisos[0])], [200, 'guardado', 'outro', true, true], JSON.stringify(r.corpo));
  for (let i = 0; i < 10; i++) await abre(); { const d = F.lista(cache).docs[0]; assert.deepStrictEqual([d.tentou, d.leitura, F.vaiLer(d)], [undefined, undefined, true], 'servidor cheio não gasta tentativa'); }
  const { cfg } = (() => { const k = require('../lib/dre-config'); return { cfg: k.salvar(k.arquivo(cache), { revisao: 0, config: Object.assign(k.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] }) }, 'chefe') }; })(); assert.ok(cfg.ok, cfg.erro);
  { const x = await sobe('/dre-das-enviar', { 'x-dre-das': encodeURIComponent('{"nome":"DAS.pdf","pago":false}') }, await pdf(DARF)); assert.deepStrictEqual([x.st, /sem memória livre/.test(x.corpo.erro)], [503, true], JSON.stringify(x.corpo)); }
  cheio = false; { const [d] = await abre(); assert.deepStrictEqual([d.origem, d.tipo, d.de, d.avisos], ['contabilidade', 'folha', AGO, []], 'esvaziou: leu sozinho'); assert.strictEqual((await sobe('/financas-enviar', cab('Holerite.pdf'), await pdf(RECIBO('Julho')))).corpo.arquivos[0].vai_ler, undefined); }
  assert.deepStrictEqual([(await abre('?ano=2024&esperando=F1,F99,x', 'esperados')).map((d) => [d.id, d.de, d.sha]), (await abre('?ano=2024')).length, await abre('', 'esperados')], [[['F1', AGO, undefined]], 0, []], 'o que se espera vem de qualquer ano');
  /* a leitura que falhou por conta do arquivo, 8 vezes: aí o aviso passa a pedir a ajuda da pessoa */
  { const dd = path.join(dir, 'h'), x = await pdf(['w']), p = await F.preparar({ nome: 'w.pdf', conteudo: x, semLer: 'depois' }); F.guardar(dd, p, x, 'chefe', T0); const falha = async (q) => F.preparar(Object.assign({ semLer: true }, q)); for (let i = 0; i < 7; i++) await F.reler(dd, T0, falha); assert.ok(/não precisa/.test(F.lista(dd).docs[0].avisos[0])); await F.reler(dd, T0, falha); assert.ok(/confira no ✏️/.test(F.lista(dd).docs[0].avisos[0])); }
  process.memoryUsage = mede;
  /* a tela aberta: a linha do envio acompanha o que foi lido, e também a leitura que desistiu (aí sim aparece o ✏️ — Codex #2346) */
  { const tela = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/financas.html'), 'utf8'), i = tela.indexOf('function pintarEnvio(){'), f = tela.indexOf('const conta = {', i); assert.ok(i > 0 && f > i);
    const sincroniza = new Function('ENVIO', 'acha', 'J', 'olharDeNovo = () => {}', tela.slice(i, f) + '} pintarEnvio(); return ENVIO[0].dentro[0];'), linha = () => [{ dentro: [{ id: 'F1', origem: 'outro', tipo: 'outro', de: null, avisos: ['espera'], vai_ler: true }] }], com = (k) => { const d = sincroniza(linha(), () => k, {}); return [d.origem, d.avisos, d.vai_ler]; };
    assert.deepStrictEqual([com({ origem: 'contabilidade', avisos: [] }), com({ origem: 'outro', avisos: ['confira'] }), com({ origem: 'outro', avisos: ['espera'] }), com(undefined)], [['contabilidade', [], false], ['outro', ['confira'], false], ['outro', ['espera'], true], ['outro', ['espera'], true]]);
    { const d = sincroniza(linha(), () => undefined, { esperados: [{ id: 'F1', origem: 'contabilidade', avisos: [], de: '2025-08' }] }); assert.deepStrictEqual([d.de, d.vai_ler], ['2025-08', false], 'o que é de outro ano não está na lista, e chega do mesmo jeito'); } }

  /* e a tela aberta pergunta de novo até saber de todos: não pergunta com o ✏️ aberto, nem no meio de um envio, e para quando não falta nenhum */
  { const tela = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/financas.html'), 'utf8'), i = tela.indexOf('let olhando = null;'), f = tela.indexOf('function pintarEnvio(){'); assert.ok(i > 0 && f > i);
    const espera = [], c = { editando: null, ocupado: false, abriu: 0, cai: false }, d = { vai_ler: true }, ENVIO = [{ dentro: [{}, d] }], abrir = async (ano) => { assert.strictEqual(ano, '2026'); c.abriu++; if (c.cai) throw new Error('sem rede'); };
    const olhar = new Function('ENVIO', 'abrir', 'J', 'ocupado', 'setTimeout', 'c', tela.slice(i, f).replace(/\beditando\b/g, 'c.editando') + ' return olharDeNovo;')(ENVIO, abrir, { ano: '2026' }, () => c.ocupado, (g, ms) => { espera.push(g); return ms; }, c), passa = async () => { await espera.shift()(); return [c.abriu, espera.length]; };
    olhar(); olhar(); assert.strictEqual(espera.length, 1, 'uma espera só'); assert.deepStrictEqual(await passa(), [1, 1]); c.editando = 'F1'; assert.deepStrictEqual(await passa(), [1, 1]); c.editando = null; c.ocupado = true; assert.deepStrictEqual(await passa(), [1, 1]);
    c.ocupado = false; c.cai = true; assert.deepStrictEqual(await passa(), [2, 1], 'sem rede não para de perguntar'); d.vai_ler = false; assert.deepStrictEqual(await passa(), [3, 0]); olhar(); assert.strictEqual(espera.length, 0); }

  /* a guia que ficou como "não é guia" porque o servidor estava cheio é lida de novo */
  { const FG = require('../lib/financas-guias'), sha = crypto.createHash('sha256').update('g').digest('hex'), p = path.join(dir, 'guias'); fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'guia-' + sha.slice(0, 32) + '.json'), JSON.stringify({ v: 1, guias: [] }));
    let n = 0, livre = false; const l = FG.criar({ pasta: () => p, conteudo: () => ({ ok: true, buf: Buffer.from('g') }), ler: async () => { n++; return livre ? { ok: true, r: { ok: true, guias: [{ numero: '1' }] } } : { ok: false, motivo: 'ocupado', cheio: true }; } }), docs = [{ id: 'F1', nome: 'DAS.pdf', sha, tipo: 'guia', ext: 'pdf' }];
    assert.deepStrictEqual(await l.ler(docs), { guias: [], faltam: 1 }); livre = true; assert.strictEqual((await l.ler(docs)).guias.length, 1); assert.strictEqual(n, 2); }
  console.log = log; fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-financas-papeis: a folha, as guias, as contas do mês e a taxa da prefeitura entram sozinhas, e o servidor cheio não vira trabalho pra ninguém');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
