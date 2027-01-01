'use strict';
/* A NOTA DE SERVIÇO DIZ SOZINHA DE QUEM É, O QUE É E DE QUE MÊS (01/01/2027 — lib/financas-nfse, ligada em lib/financas-arquivo), com o código de produção.
   O dono subiu os documentos de novembro/2026 e 30 arquivos ficaram "não sei de quem é, o que é nem de que mês é".
   A: o XML, nos quatro jeitos · B: o PDF (DANFSe) · C: de quem é e o nome · D: pelo caminho inteiro do Financeiro (preparar) · E: o que já estava guardado se acerta sozinho
   Tudo inventado: nomes, CNPJs (menos a raiz pública do Mercado Livre e a do Mercado Pago, que são a regra), números e valores. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { PDFDocument, StandardFonts } = require('pdf-lib');
const N = require('../lib/financas-nfse'), F = require('../lib/financas-arquivo'), T0 = Date.parse('2027-01-01T12:00:00Z');
const EU = '11222333000181', OUTRA = '44555666000172', FORN = '77888999000155', ML = '03007331000141', MP = '10573521000191';
const pdf = async (linhas) => { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage(); linhas.forEach((t, i) => p.drawText(t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), { x: 10, y: 800 - i * 11, size: 8, font: f })); return Buffer.from(await d.save()); };

/* os quatro jeitos de XML que vieram em novembro/2026 */
const nacional = (o) => { o = Object.assign({ nome: 'Divulga Mais Ltda', cnpj: FORN, toma: EU, n: '321', compet: '2026-11-01', emi: '2026-11-14T09:00:00-03:00', liq: '3.80', serv: '3.80' }, o);
  return '<?xml version="1.0" encoding="utf-8"?><NFSe versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse"><infNFSe Id="NFS1"><xLocEmi>Cidade</xLocEmi><nNFSe>' + o.n + '</nNFSe><emit><CNPJ>' + o.cnpj + '</CNPJ>' + (o.nome === null ? '' : '<xNome>' + o.nome + '</xNome>') + '<enderNac><xLgr>Rua A</xLgr><nro>10</nro></enderNac></emit><valores>' + (o.liq === null ? '' : '<vLiq>' + o.liq + '</vLiq>') + '</valores><DPS><infDPS><dhEmi>' + o.emi + '</dhEmi>' + (o.compet === null ? '' : '<dCompet>' + o.compet + '</dCompet>') + '<prest><CNPJ>' + o.cnpj + '</CNPJ></prest><toma>' + (o.toma === null ? '' : '<CNPJ>' + o.toma + '</CNPJ>') + '<xNome>Loja</xNome></toma><serv><xDescServ>Comissão de afiliado da Shopee e do TikTok</xDescServ></serv><valores><vServPrest><vServ>' + o.serv + '</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>'; };
const dto = (o) => { o = Object.assign({ nome: 'MERCADO LIVRE BRASIL LTDA', cnpj: ML, toma: EU, n: '70000001', emi: '2026-11-12T10:00:00.1234567-08:00', v: '310.25', canc: '' }, o);
  return '<?xml version="1.0"?><NFE xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><NotaFiscalRelatorioDTO><Prestador><CNPJ>' + o.cnpj + '</CNPJ><Nome>' + o.nome + '</Nome><Endereco><Logradouro>Av B</Logradouro><Numero>500</Numero></Endereco></Prestador><Tomador><Id>7</Id><CNPJ>' + o.toma + '</CNPJ><Nome>Loja</Nome><Endereco><Numero>55</Numero></Endereco></Tomador><DataEmissao>' + o.emi + '</DataEmissao>' + (o.canc ? '<DataCancelamento>' + o.canc + '</DataCancelamento>' : '<DataCancelamento xsi:nil="true" />') + '<Serie>E</Serie><Numero>' + o.n + '</Numero><Valor>' + o.v + '</Valor></NotaFiscalRelatorioDTO></NFE>'; };
const abrasfA = (o) => { o = Object.assign({ nome: '', cnpj: ML, toma: EU, n: '6000002', compet: '11/2026', emi: '12/11/2026', v: '4,12' }, o);
  return '<ConsultaSituacaoLoteAsyncResposta><NumeroProtocolo>1</NumeroProtocolo><Nfse><IdentificacaoNfse><NumeroNfse>' + o.n + '</NumeroNfse></IdentificacaoNfse><DataEmissao>' + o.emi + '</DataEmissao>' + (o.compet ? '<Competencia>' + o.compet + '</Competencia>' : '') + '<Servico><Valores><ValorServicos>' + o.v + '</ValorServicos></Valores></Servico><PrestadorServico><IdentificacaoPrestador><CnpjCpf>' + o.cnpj + '</CnpjCpf></IdentificacaoPrestador><RazaoSocial>' + o.nome + '</RazaoSocial><Endereco><Numero></Numero></Endereco></PrestadorServico><TomadorServico><IdentificacaoTomador><CnpjCpf>' + o.toma + '</CnpjCpf></IdentificacaoTomador><RazaoSocial></RazaoSocial></TomadorServico></Nfse></ConsultaSituacaoLoteAsyncResposta>'; };
const abrasfB = (o) => { o = Object.assign({ nome: 'Estúdio &amp; Cia Ltda', cnpj: FORN, toma: EU, n: '7001', compet: '2026-10-01', emi: '2026-10-15T09:00:00', v: '0.91' }, o);
  return '<EnviarLoteRpsSincronoResposta><NumeroLote>44</NumeroLote><ListaNfse><CompNfse><Nfse><InfNfse><Numero>' + o.n + '</Numero><DataEmissao>' + o.emi + '</DataEmissao><PrestadorServico><IdentificacaoPrestador><CpfCnpj><Cnpj>' + o.cnpj + '</Cnpj></CpfCnpj></IdentificacaoPrestador><RazaoSocial>' + o.nome + '</RazaoSocial><Endereco><Numero>12</Numero></Endereco></PrestadorServico><DeclaracaoPrestacaoServico><InfDeclaracaoPrestacaoServico><Competencia>' + o.compet + '</Competencia><Servico><Valores><ValorServicos>' + o.v + '</ValorServicos></Valores></Servico><Tomador><IdentificacaoTomador><CpfCnpj><Cnpj>' + o.toma + '</Cnpj></CpfCnpj></IdentificacaoTomador><RazaoSocial>Loja</RazaoSocial></Tomador></InfDeclaracaoPrestacaoServico></DeclaracaoPrestacaoServico></InfNfse></Nfse></CompNfse></ListaNfse></EnviarLoteRpsSincronoResposta>'; };

(async () => {
  /* ═══ A ═══ */
  const esp = (o) => Object.assign({ emitente: 'Divulga Mais Ltda', cnpj: FORN, numero: '321', mes: '2026-11', valor: 380, tomador: EU.slice(0, 8), cancelada: false }, o);
  assert.deepStrictEqual(N.doXml(nacional()), esp());
  assert.deepStrictEqual(N.doXml(Buffer.from(nacional(), 'utf8')), esp(), 'o arquivo como chega');
  /* a competência manda; sem ela, a emissão; sem nenhuma que se leia, null (nunca um mês inventado) */
  assert.deepStrictEqual([N.doXml(nacional({ compet: '2026-10-31', emi: '2026-11-28T10:00:00-03:00' })).mes, N.doXml(nacional({ compet: null })).mes, N.doXml(nacional({ compet: null, emi: 'ontem' })).mes, N.doXml(nacional({ compet: '2026-13-01' })).mes], ['2026-10', '2026-11', null, null]);
  /* o valor líquido, senão o do serviço; o que não é número é null */
  assert.deepStrictEqual([N.doXml(nacional({ liq: '41.07', serv: '30.00' })).valor, N.doXml(nacional({ liq: null, serv: '30.00' })).valor, N.doXml(nacional({ liq: 'x', serv: '30.00' })).valor, N.doXml(nacional({ liq: '0.7' })).valor], [4107, 3000, null, 70]);
  /* sem a razão social, o CNPJ diz quem é; sem os dois, não é nota que se reconheça. Tomador sem CNPJ: null */
  assert.deepStrictEqual([N.doXml(nacional({ nome: null })).emitente, N.doXml(nacional({ nome: null, cnpj: 'x' })), N.doXml(nacional({ toma: null })).tomador, N.doXml(nacional({ cnpj: '12345678901' })).cnpj, N.doXml(nacional({ cnpj: '123' })).cnpj], ['CNPJ ' + FORN, null, null, '12345678901', null]);
  /* o da prefeitura: o número é o da NOTA (o do endereço do prestador e o do tomador não), a data é a que está escrita, e a cancelada é dita */
  assert.deepStrictEqual(N.doXml(dto()), esp({ emitente: 'MERCADO LIVRE BRASIL LTDA', cnpj: ML, numero: '70000001', valor: 31025 }));
  assert.deepStrictEqual([N.doXml(dto({ canc: '2026-11-20T10:00:00' })).cancelada, N.doXml(dto({ emi: '2026-10-09T10:00:00.1234567-07:00' })).mes, N.doXml(dto({ v: '18250.75' })).valor], [true, '2026-10', 1825075]);
  /* (Codex #2713) as etiquetas com prefixo, a etiqueta vazia antes, e um endereço solto com número: o número é sempre o filho DIRETO da nota */
  { const ns = dto().replace(/<(\/?)(NotaFiscalRelatorioDTO|Prestador|Tomador|Numero|Nome|CNPJ|DataEmissao|Valor|Endereco|Logradouro|Id|Serie)([ >\/])/g, '<$1n2:$2$3');
    assert.ok(ns.includes('<n2:Prestador>') && ns.includes('</n2:Tomador>')); assert.deepStrictEqual(N.doXml(ns), N.doXml(dto()), 'com prefixo dá o mesmo');
    const solto = dto().replace('<DataEmissao>', '<Numero /><LocalPrestacao><Numero>999</Numero><Valor>1.00</Valor></LocalPrestacao><DataEmissao>'); assert.deepStrictEqual([N.doXml(solto).numero, N.doXml(solto).valor], ['70000001', 31025]);
    /* o bloco que não fecha para a leitura ali: o que não se leu é null, nunca o número de outro lugar */
    const torto = dto().replace('</Tomador>', ''); assert.deepStrictEqual([N.doXml(torto).numero, N.doXml(torto).emitente, N.doXml(torto).tomador], [null, 'MERCADO LIVRE BRASIL LTDA', null]);
    assert.strictEqual(N.doXml(nacional().replace('<xNome>Divulga Mais Ltda</xNome>', '<xNome />') ).emitente, 'CNPJ ' + FORN, 'a etiqueta vazia não abre bloco'); assert.strictEqual(N.doXml(nacional().replace('<nNFSe>', '<nNFSe /><nNFSe>')).numero, '321'); }
  /* o ABRASF, nos dois jeitos: competência "11/2026" ou "2026-10-01", valor com vírgula ou com ponto, razão social vazia ou com & */
  assert.deepStrictEqual(N.doXml(abrasfA()), esp({ emitente: 'CNPJ ' + ML, cnpj: ML, numero: '6000002', valor: 412 }));
  assert.deepStrictEqual(N.doXml(abrasfB()), esp({ emitente: 'Estúdio & Cia Ltda', numero: '7001', mes: '2026-10', valor: 91 }));
  assert.deepStrictEqual([N.doXml(abrasfA({ compet: '', emi: '03/12/2026' })).mes, N.doXml(abrasfA({ v: '1.234,56' })).valor, N.doXml(abrasfA({ toma: OUTRA })).tomador], ['2026-12', 123456, OUTRA.slice(0, 8)]);
  /* no ABRASF a competência também manda na emissão; quem emitiu com CPF e sem nome não tem como ser dito; o tomador pessoa física não tem raiz de empresa */
  assert.deepStrictEqual([N.doXml(abrasfB({ compet: '2026-10-01', emi: '2026-11-02T09:00:00' })).mes, N.doXml(nacional({ nome: null, cnpj: '12345678901' })), N.doXml(nacional({ toma: '12345678901' })).tomador], ['2026-10', null, null]);
  /* o que não é nota de serviço segue o caminho de sempre: NF-e de produto, CT-e, XML qualquer, vazio, texto */
  for (const x of ['<nfeProc><NFe><infNFe><emit><CNPJ>' + FORN + '</CNPJ><xNome>Fábrica</xNome></emit></infNFe></NFe></nfeProc>', '<cteProc><CTe><infCte><emit><xNome>T</xNome></emit></infCte></CTe></cteProc>', '<a><PrestadorServico><RazaoSocial>X</RazaoSocial></PrestadorServico></a>', '<x><infNFSe><emit><xNome>Y</xNome></emit></infNFSe></x>', '', 'oi', null]) assert.strictEqual(N.doXml(x), null, String(x).slice(0, 30));
  /* o acento do arquivo em latin1 */
  assert.strictEqual(N.doXml(Buffer.from(nacional({ nome: 'Ação Mídia' }).replace('encoding="utf-8"', 'encoding="ISO-8859-1"'), 'latin1')).emitente, 'Ação Mídia');
  assert.deepStrictEqual([N.mesDe('2026-11-06T10:00:00-03:00'), N.mesDe('06/11/2026'), N.mesDe('11/2026'), N.mesDe('2026-11'), N.mesDe('31/13/2026'), N.mesDe(''), N.mesDe('20261106'), N.centavos('41.07'), N.centavos('4,12'), N.centavos('1.234,56'), N.centavos('10'), N.centavos('1.5'), N.centavos('-1'), N.centavos('1.234'), N.centavos(''), N.centavos(null), N.centavos('R$ 5')],
    ['2026-11', '2026-11', '2026-11', '2026-11', null, null, null, 4107, 412, 123456, 1000, 150, null, null, null, null, null]);

  /* ═══ B ═══ */
  const danfse = ['DANFSe v2.0 Documento Auxiliar da NFS-e', 'NÚMERO DA NFS-e 5566 COMPETÊNCIA DA NFS-e 03/11/2026 DATA E HORA DA EMISSÃO DA NFS-e 05/12/2026 10:00:00', 'EMITENTE DA NFS-e Prestador 77.888.999/0001-55 TOMADOR 11.222.333/0001-81'].join(' ');
  assert.deepStrictEqual(N.doPdf(danfse), { mes: '2026-11', raizes: ['77888999', '11222333'] });
  assert.deepStrictEqual([N.doPdf('DANFSe - Documento Auxiliar da NFS-e Número 321 Competência 2026-11-01').mes, N.doPdf('DANFSe Documento Auxiliar Competência: 10/2026').mes, N.doPdf('Documento Auxiliar da NFSe Data e Hora da emissao da NFS-e 25/11/2026').mes, N.doPdf('DANFSe sem data nenhuma'), N.doPdf('DANFSe Competência 40/13/2026').mes], ['2026-11', '2026-10', '2026-11', { mes: null, raizes: [] }, null]);
  /* o da prefeitura: "nota fiscal de serviços" só vale com o prestador ou o tomador de serviços escritos */
  assert.deepStrictEqual([N.doPdf('PREFEITURA Nota Fiscal de Serviços Eletrônica NFS-e Número da Nota 7001 Emissão 15/10/2026 09:00 PRESTADOR DE SERVIÇOS Nome').mes, N.doPdf('NOTA FISCAL ELETRÔNICA DE SERVIÇOS Data e Hora de Emissão 12/11/2026 TOMADOR DE SERVIÇOS').mes], ['2026-10', '2026-11']);
  for (const t of ['Boleto referente à nota fiscal de serviços 123, vencimento 10/11/2026', 'Comprovante de Pix enviado em 07/11/2026', 'Extrato de conta corrente', 'Nota fiscal eletrônica DANFE de produto, emissão 01/11/2026', '', null]) assert.strictEqual(N.doPdf(t), null, String(t));

  /* ═══ C ═══ */
  /* marketplace só pelo CNPJ ou pelo NOME de quem emitiu — o texto do serviço não conta (o afiliado da Shopee não é a Shopee) */
  assert.deepStrictEqual([{ cnpj: ML, emitente: 'Qualquer' }, { cnpj: MP, emitente: 'Qualquer' }, { cnpj: FORN, emitente: 'MERCADOPAGO INSTITUIÇÃO DE PAGAMENTO LTDA' }, { cnpj: FORN, emitente: 'Ebazar.com.br Ltda' }, { cnpj: null, emitente: 'SHPS Tecnologia e Serviços Ltda' }, { cnpj: FORN, emitente: 'Bytedance Brasil Tecnologia' }, { cnpj: FORN, emitente: 'Magazine Luiza S/A' }, { cnpj: FORN, emitente: 'Amazon Serviços de Varejo' }, { cnpj: FORN, emitente: 'Madeira Madeira Comércio' },
    { cnpj: FORN, emitente: 'Divulga Mais Ltda' }, { cnpj: FORN, emitente: 'Shopeeiro Afiliados' }, { cnpj: FORN, emitente: 'Amazonas Transportes' }, {}, null].map(N.origemDe),
  ['mercado-livre', 'mercado-pago', 'mercado-pago', 'mercado-livre', 'shopee', 'tiktok', 'magalu', 'amazon', 'madeira-madeira', 'fornecedor', 'fornecedor', 'fornecedor', 'fornecedor', 'fornecedor']);
  assert.strictEqual(N.origemDe(N.doXml(nacional())), 'fornecedor', 'a nota do afiliado que cita Shopee e TikTok no serviço é do afiliado');
  /* no PDF, só quando há UM marketplace conhecido entre os CNPJs */
  assert.deepStrictEqual([N.origemDoPdf(['03007331', '11222333']), N.origemDoPdf(['10573521']), N.origemDoPdf(['77888999', '11222333']), N.origemDoPdf(['03007331', '10573521']), N.origemDoPdf([]), N.origemDoPdf(null)], ['mercado-livre', 'mercado-pago', 'fornecedor', 'fornecedor', 'fornecedor', 'fornecedor']);
  assert.deepStrictEqual([N.nomeDe(esp()), N.nomeDe(esp({ numero: null, valor: null, mes: null })), N.nomeDe(esp({ emitente: 'A/B: "C" <D>', valor: 1825075, cancelada: true })), N.nomeDe(esp({ valor: 0 }))],
    ['Nota de serviço - Divulga Mais Ltda - nº 321 - 11-2026 - R$ 3,80', 'Nota de serviço - Divulga Mais Ltda', 'Nota de serviço - A B C D - nº 321 - 11-2026 - R$ 18.250,75 - cancelada', 'Nota de serviço - Divulga Mais Ltda - nº 321 - 11-2026 - R$ 0,00']);
  /* o nome cabe em 80 letras: encolhe quem emitiu, e o número, o mês e o valor ficam inteiros */
  { const longo = N.nomeDe(esp({ emitente: 'Sociedade Brasileira de Divulgação e Intermediação de Negócios Digitais e Serviços Ltda', numero: '123456789', valor: 1825075, cancelada: true })); assert.deepStrictEqual([longo.length <= 80, longo.endsWith(' - nº 123456789 - 11-2026 - R$ 18.250,75 - cancelada'), longo, N.nomeDe(esp({ emitente: 'Sociedade Brasileira de Divulgação e Intermediação de Negócios Digitais e Serviços Ltda' }))], [true, true, 'Nota de serviço - Sociedade - nº 123456789 - 11-2026 - R$ 18.250,75 - cancelada', 'Nota de serviço - Sociedade Brasileira de Divulgaçã - nº 321 - 11-2026 - R$ 3,80']); }

  /* ═══ D ═══ */
  const empresas = [{ id: 'loja', raiz: EU.slice(0, 8), nomes: ['Loja Exemplo'], curtos: [] }, { id: 'irma', raiz: OUTRA.slice(0, 8), nomes: ['Irmã Exemplo'], curtos: [] }];
  const prep = async (nome, conteudo, extra) => { const p = await F.preparar(Object.assign({ nome, conteudo: Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'utf8'), eu: 'loja', empresas }, extra)); assert.ok(p.ok, p.erro); return [p.origem, p.tipo, p.de, p.ate, p.nome, p.outra ? p.outra.id : null, p.avisos.join(' | ')]; };
  assert.deepStrictEqual(await prep('1212.xml', nacional()), ['fornecedor', 'nfs', '2026-11', '2026-11', 'Nota de serviço - Divulga Mais Ltda - nº 321 - 11-2026 - R$ 3,80.xml', null, '']);
  assert.deepStrictEqual(await prep('NotaFiscal_70000001.xml', dto()), ['mercado-livre', 'nfs', '2026-11', '2026-11', 'Nota de serviço - MERCADO LIVRE BRASIL LTDA - nº 70000001 - 11-2026 - R$ 310,25.xml', null, '']);
  /* sem a razão social e de marketplace conhecido: o nome do marketplace; o do Mercado Pago não é o do Mercado Livre; a cancelada avisa */
  assert.deepStrictEqual([(await prep('909090_x.xml', abrasfA()))[4], (await prep('a.xml', dto({ cnpj: MP, nome: 'MERCADOPAGO INSTITUIÇÃO DE PAGAMENTO LTDA' }))).slice(0, 2), (await prep('a.xml', abrasfA({ cnpj: FORN })))[4], (await prep('a.xml', dto({ canc: '2026-11-20' }))).slice(4)],
    ['Nota de serviço - Mercado Livre - nº 6000002 - 11-2026 - R$ 4,12.xml', ['mercado-pago', 'nfs'], 'Nota de serviço - CNPJ ' + FORN + ' - nº 6000002 - 11-2026 - R$ 4,12.xml', ['Nota de serviço - MERCADO LIVRE - nº 70000001 - 11-2026 - R$ 310,25 - cancelada.xml', null, 'esta nota de serviço está cancelada']]);
  /* a nota tomada pela outra empresa do dono é percebida; sem mês por dentro, vale o do nome; a nota que a PRÓPRIA empresa emitiu não é despesa dela: como antes */
  assert.deepStrictEqual([(await prep('a.xml', nacional({ toma: OUTRA })))[5], (await prep('nota 2026-09.xml', nacional({ compet: null, emi: 'x' }))).slice(2, 5), (await prep('a.xml', nacional({ compet: null, emi: 'x' }))).slice(2, 4)], ['irma', ['2026-09', '2026-09', 'Nota de serviço - Divulga Mais Ltda - nº 321 - 09-2026 - R$ 3,80.xml'], [null, null]]);
  { const minha = await prep('NFSe-77.xml', nacional({ cnpj: EU, toma: FORN })); assert.deepStrictEqual([minha[1], minha[4]], ['nf', 'NFSe-77.xml'], 'a emitida pela própria empresa segue o caminho de sempre');
    assert.strictEqual((await prep('NFSe-77.xml', nacional({ cnpj: EU, toma: FORN }), { eu: undefined, empresas: undefined }))[1], 'nfs', 'sem saber quem é a empresa, é nota de serviço'); }
  /* o servidor cheio (semLer) não lê por dentro; o XML que não é nota de serviço fica como era */
  assert.deepStrictEqual([(await prep('1212.xml', nacional(), { semLer: 'depois' })).slice(0, 3), (await prep('1212.xml', '<nfeProc><NFe><infNFe></infNFe></NFe></nfeProc>')).slice(0, 3)], [['outro', 'outro', null], ['outro', 'outro', null]]);
  /* o PDF: nota de serviço, do fornecedor, na competência — com o nome que tiver; com o CNPJ do Mercado Livre, dele */
  const papel = await pdf(['DANFSe v2.0 Documento Auxiliar da NFS-e', 'NUMERO DA NFS-e 5566 COMPETENCIA DA NFS-e 03/11/2026', 'DATA E HORA DA EMISSAO DA NFS-e 05/12/2026 10:00:00', 'EMITENTE DA NFS-e 77.888.999/0001-55 Divulga Mais Ltda', 'TOMADOR DO SERVICO 11.222.333/0001-81 Loja Exemplo', 'Comissao de afiliado da Shopee']);
  assert.deepStrictEqual(await prep('11111111222222223333333344444444555555556666666677.pdf', papel), ['fornecedor', 'nfs', '2026-11', '2026-11', '11111111222222223333333344444444555555556666666677.pdf', null, '']);
  assert.deepStrictEqual((await prep('NFSe-4455.pdf', papel)).slice(0, 4), ['fornecedor', 'nfs', '2026-11', '2026-11'], 'o nome que dizia só "nota" passa a dizer de serviço, com o mês');
  const doMl = await pdf(['PREFEITURA DO MUNICIPIO', 'NOTA FISCAL ELETRONICA DE SERVICOS', 'Data e Hora de Emissao 12/11/2026 10:00:00', 'TOMADOR DE SERVICOS 11.222.333/0001-81', 'PRESTADOR 03.007.331/0001-41']);
  assert.deepStrictEqual((await prep('909090_x_EMAIL.pdf', doMl)).slice(0, 4), ['mercado-livre', 'nfs', '2026-11', '2026-11']);
  /* o que o nome já diz que é outra coisa continua sendo: o comprovante e o boleto que citam a nota; e o PDF que não é nota de serviço */
  assert.deepStrictEqual([(await prep('Comprovante pagamento.pdf', papel))[1], (await prep('boleto novembro.pdf', papel))[1], (await prep('1212.pdf', await pdf(['Relatorio qualquer de novembro', 'sem nada de nota']))).slice(0, 2), (await prep('danfse.pdf', papel, { semLer: 'x' })).slice(0, 2)], ['comprovante', 'boleto', ['outro', 'outro'], ['outro', 'outro']]);
  /* sem competência nem emissão no papel: o mês do nome */
  assert.deepStrictEqual((await prep('nota 10-2026.pdf', await pdf(['DANFSe Documento Auxiliar da NFS-e', 'sem datas']))).slice(0, 4), ['fornecedor', 'nfs', '2026-10', '2026-10']);

  /* ═══ E ═══ */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-nfse-')), base = (b, x) => Object.assign({ ok: true, ext: 'xml', nome: 'x.xml', sha: crypto.createHash('sha256').update(b).digest('hex'), de: null, ate: null, geral: false, origem: 'outro', tipo: 'outro', avisos: [] }, x);
    const poe = (b, x) => { const g = F.guardar(d, base(b, x), b, 'chefe', T0); assert.ok(g.ok && !g.ja, g.erro); return g.doc.id; }, k = (id) => { const x = F.lista(d).docs.find((y) => y.id === id); return [x.nome, x.origem, x.tipo, x.de, x.veio_como || null]; };
    const a = poe(Buffer.from(nacional()), { nome: '1212.xml' }), b = poe(Buffer.from(dto()), { nome: 'NotaFiscal_70000001.xml' }), c = poe(papel, { ext: 'pdf', nome: 'NFSe-4455.pdf', tipo: 'nf' }), m = poe(Buffer.from(nacional({ n: '9' })), { nome: 'minha.xml', origem: 'contabilidade', tipo: 'contabil', de: '2026-11', ate: '2026-11' }), t = poe(Buffer.from(nacional({ n: '8' })), { nome: 'outra.xml', origem: 'fornecedor', tipo: 'boleto', de: null }), g = poe(Buffer.from(nacional({ n: '7' })), { nome: 'do-governo.xml', origem: 'governo', tipo: 'nf', de: null });
    /* (já tinham sido lidos pela leitura de antes, a 9, que não sabia de nota de serviço) */
    { const arq = path.join(d, 'financas', 'indice.json'), i = JSON.parse(fs.readFileSync(arq, 'utf8')); for (const x of i.docs) x.leitura = 9; fs.writeFileSync(arq, JSON.stringify(i)); }
    assert.strictEqual(F.quantosPorLer(d), 5, 'os três sem dono e os dois sem mês esperam a leitura nova; o que já estava inteiro, não'); await F.reler(d, T0);
    assert.deepStrictEqual([k(a), k(b), k(c), k(m), k(t), k(g)], [['Nota de serviço - Divulga Mais Ltda - nº 321 - 11-2026 - R$ 3,80.xml', 'fornecedor', 'nfs', '2026-11', '1212.xml'], ['Nota de serviço - MERCADO LIVRE BRASIL LTDA - nº 70000001 - 11-2026 - R$ 310,25.xml', 'mercado-livre', 'nfs', '2026-11', 'NotaFiscal_70000001.xml'], ['NFSe-4455.pdf', 'fornecedor', 'nfs', '2026-11', 'NFSe-4455.pdf'],
      ['minha.xml', 'contabilidade', 'contabil', '2026-11', null], ['outra.xml', 'fornecedor', 'boleto', null, null], ['do-governo.xml', 'governo', 'nf', null, null]], 'o que se sabia não é desdito: o que alguém classificou de outro jeito fica');
    assert.deepStrictEqual([F.quantosPorLer(d), await F.reler(d, T0)], [0, 0], 'uma vez só'); fs.rmSync(d, { recursive: true, force: true }); }
  /* ═══ F (Codex #2713) — a releitura de verdade (a rota do Financeiro) sabe de que empresa é: a nota que a PRÓPRIA empresa emitiu não vira despesa dela ═══ */
  { const { criar } = require('../lib/checkout/rotas-financas'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-nfse-rota-')), marcas = [];
    const poe = (b, x) => F.guardar(d, Object.assign({ ok: true, ext: 'xml', sha: crypto.createHash('sha256').update(b).digest('hex'), de: null, ate: null, geral: false, origem: 'outro', tipo: 'nf', avisos: [] }, x), b, 'chefe', T0).doc.id;
    const minha = poe(Buffer.from(nacional({ cnpj: EU, toma: FORN, n: '77' })), { nome: 'NFSe-77.xml' }), tomada = poe(Buffer.from(nacional({ n: '78' })), { nome: 'NFSe-78.xml' });
    { const log = console.log; console.log = () => {}; try { criarRota(); } finally { console.log = log; } }
    function criarRota() { criar({ prefixo: '/lj', json() {}, readBody() {}, CACHE_DIR: d, agora: () => T0, mesDeAgora: () => '2027-01', empresa: 'loja', agendar: (f, ms) => { marcas.push([f, ms]); return {}; }, casa: { id: 'loja', nome: 'Loja Exemplo', cnpj: () => EU, razao: () => null } }); }
    { const log = console.log; console.log = () => {}; try { await marcas[0][0](); } finally { console.log = log; } } const k = (id) => { const x = F.lista(d).docs.find((y) => y.id === id); return [x.nome, x.origem, x.tipo, x.de]; };
    assert.deepStrictEqual([k(minha), k(tomada)], [['NFSe-77.xml', 'outro', 'nf', null], ['Nota de serviço - Divulga Mais Ltda - nº 78 - 11-2026 - R$ 3,80.xml', 'fornecedor', 'nfs', '2026-11']]); fs.rmSync(d, { recursive: true, force: true }); }
  console.log('✓ teste-financas-nfse: a nota de serviço (XML nos quatro jeitos e o PDF) diz de quem é, o que é e o mês, e o que já estava guardado se acerta sozinho');
})().catch((e) => { console.error(e); process.exit(1); });
