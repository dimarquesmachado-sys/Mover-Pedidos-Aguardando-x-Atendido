'use strict';
/* 02/01/2027 — o IPI da nota de cada venda fica guardado com a nota, no checkout. No Lucro Presumido o IPI é de cada produto (NCM, origem, exceção) e o kit sai na nota aberto nos
   produtos dele: só a nota sabe. O XML já passa pelo checkout (lib/checkout/nf-pedido › dadosNFSimp); daqui sai o total dela, em centavos, pro dashboard descontar.
   O código de produção, com o Bling e o XML de mentira. Nenhum dado real. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-ipi-'));
  const item = (v) => '<det nItem="1"><prod><cProd>X</cProd></prod><imposto><IPI><cEnq>999</cEnq><IPITrib><CST>50</CST><vBC>100.00</vBC><pIPI>13.00</pIPI><vIPI>' + v + '</vIPI></IPITrib></IPI></imposto></det>';
  const XML = (total, itens) => '<nfeProc><NFe><infNFe><emit><CNPJ>12345678000190</CNPJ><xNome>EMPRESA TESTE</xNome><CRT>3</CRT></emit>' + (itens || '') + '<total>' + total + '</total></infNFe></NFe></nfeProc>', tot = (dentro) => '<ICMSTot><vBC>100.00</vBC><vICMS>18.00</vICMS>' + dentro + '<vNF>100.00</vNF></ICMSTot>';
  let xml = '';
  const base = Object.assign({}, require('../good-checkout-offline/base'), { CACHE_DIR: d, fetch: async () => ({ ok: true, text: async () => xml }), blingGet: async () => ({ ok: true, data: { data: { numero: '081900', dataEmissao: '2027-01-02 10:00:00', xml: 'https://x/nf.xml', itens: [] } } }) });
  const N = require('../lib/checkout/nf-pedido').criarNfDaEmpresa(base, { rotulo: 'TESTE', emitenteFallback: {} });
  const ipi = async (x) => { xml = x; return (await N.dadosNFSimp(1, 2)).ipi; };
  /* o total da nota, em centavos inteiros */
  for (const [v, r] of [['11.50', 1150], ['0.00', 0], ['0', 0], ['7', 700], ['0.07', 7], ['1234.5', 123450], ['19.99', 1999], ['1130.10', 113010]]) assert.strictEqual(await ipi(XML(tot('<vIPI>' + v + '</vIPI>'))), r, 'vIPI ' + v);
  /* "não sei" não é zero: sem o XML, sem o bloco dos totais, sem o campo, ou com o que não é dinheiro */
  for (const x of ['', XML(''), XML(tot('')), XML(tot('<vIPI></vIPI>')), XML(tot('<vIPI>abc</vIPI>')), XML(tot('<vIPI>-5.00</vIPI>')), XML(tot('<vIPI>1,50</vIPI>')), XML(tot('<vIPI>1.505</vIPI>')), XML(tot('<vIPIDevol>3.00</vIPIDevol>'))])
    assert.strictEqual(await ipi(x), undefined, 'não se sabe: ' + x.slice(-70));
  /* é o TOTAL da nota: o IPI de um item não se passa por ele, venha antes ou falte o total */
  assert.strictEqual(await ipi(XML(tot('<vIPI>26.00</vIPI>'), item('13.00') + item('13.00'))), 2600, 'dois itens: vale o total');
  assert.strictEqual(await ipi(XML(tot(''), item('13.00'))), undefined, 'o IPI do item, sem o total da nota, não vira o da nota');
  assert.strictEqual(await ipi(XML('', item('13.00'))), undefined);
  /* o resto da nota segue chegando como antes */
  xml = XML(tot('<vIPI>5.20</vIPI>')); const n = await N.dadosNFSimp(1, 2); assert.deepStrictEqual([n.crt, n.numero, n.emitente.cnpj, n.ipi], ['3', '081900', '12345678000190', 520]);
  assert.deepStrictEqual([N.parseXmlNF(''), N.parseXmlNF(xml).ipi], [{}, 520]);
  fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ teste-nf-ipi-da-nota: o IPI de cada nota fica guardado em centavos, e o que não se sabe não vira zero');
})().catch((e) => { console.error(e); process.exit(1); });
