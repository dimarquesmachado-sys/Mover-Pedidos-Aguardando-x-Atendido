'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* Teste da SONDA ml-full — exercita as funções de produção (exporta e importa),
   nunca cópia da lógica. Um cenário por saída da matriz declarada no topo do módulo.
   Rodar: node scripts/teste-ml-full.js  →  sai "OK: N cenários" ou explode com o motivo. */

process.env.ML_FULL_DIR = require('os').tmpdir() + '/ml-full-teste-' + Date.now();

const assert = require('assert');
require('../scripts/_porteiro-relogio-de-teste');   /* (A085) a varredura pede a vez ao porteiro: relógio de teste, estado isolado */
const mf = require('../ml-full');
const { sondarVenda, extrairChave, _trocarFetchParaTeste } = mf._interno;
void mf._interno.comPrazo; // usado no cenário 10

const XML = '<?xml version="1.0"?><NFe><infNFe Id="NFe12345678901234567890123456789012345678901234"></infNFe></NFe>';

function resposta(status, corpo) {
  return { status, text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) };
}

/* fetch falso programável por tabela url→resposta. Casa pelo trecho MAIS LONGO
   que a URL contém — senão '/orders/111' engoliria '/invoices/orders/111' e o
   teste mentiria (foi exatamente o 1º furo que este arquivo pegou, em si mesmo). */
function fetchDeTabela(tabela) {
  return async (url) => {
    let melhor = null;
    for (const [trecho, r] of tabela) {
      if (url.includes(trecho) && (!melhor || trecho.length > melhor[0].length)) melhor = [trecho, r];
    }
    if (melhor) return typeof melhor[1] === 'function' ? melhor[1](url) : melhor[1];
    throw new Error('teste não previu chamada para: ' + url);
  };
}

(async () => {
  let cen = 0;

  // 1) ORDER direto, nota com xml_location fora do ML (sem Bearer) → xml_salvo + chave
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/111', resposta(200, { id: 111, status: 'paid' })],
    ['/invoices/orders/111', resposta(200, { id: 555001, xml_location: 'https://storage.exemplo.com/nf.xml' })],
    ['storage.exemplo.com', resposta(200, XML)],
  ]));
  let r = await sondarVenda('tk', 999, 'amb', '111', false);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].resultado, 'xml_salvo');
  assert.strictEqual(r[0].via, 'xml_location');
  assert.strictEqual(r[0].chave, '12345678901234567890123456789012345678901234');
  cen++;

  // 2) PACK (orders/{id} 404 → /packs) com 2 ordens; XML só pelo documents/authorized
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/222', resposta(404, { message: 'not found' })],
    ['/packs/222', resposta(200, { id: 222, orders: [{ id: 21 }, { id: 22 }] })],
    ['/invoices/orders/21', resposta(200, { id: 777021 })],
    ['/invoices/orders/22', resposta(200, { id: 777022 })],
    ['/invoices/documents/xml/777021/authorized', resposta(200, XML)],
    ['/invoices/documents/xml/777022/authorized', resposta(200, XML)],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '222', false);
  assert.strictEqual(r.length, 2, 'pack de 2 ordens vira 2 entradas');
  assert.ok(r.every(e => e.resultado === 'xml_salvo' && e.via === 'documents/authorized'));
  cen++;

  // 3) nota 404 → sem_nota_no_ml_404 (conclusivo, NÃO transitório)
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/333', resposta(200, { id: 333 })],
    ['/invoices/orders/333', resposta(404, { message: 'invoice not found' })],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '333', false);
  assert.strictEqual(r[0].resultado, 'sem_nota_no_ml_404');
  cen++;

  // 4) nota existe mas nenhum caminho de XML serve → nota_encontrada_sem_xml
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/444', resposta(200, { id: 444 })],
    ['/invoices/orders/444', resposta(200, { id: 888444 })],
    ['/invoices/documents/xml/888444/authorized', resposta(400, { message: 'not authorized yet' })],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '444', false);
  assert.strictEqual(r[0].resultado, 'nota_encontrada_sem_xml');
  assert.strictEqual(String(r[0].invoice_id), '888444');
  cen++;

  // 5) 429 nas DUAS tentativas → transitorio_tente_de_novo (nunca vira "não existe")
  //    (o mlGet espera 4s entre tentativas — o teste paga esse tempo de propósito,
  //     porque é o caminho de produção, sem atalho)
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/555', resposta(429, { message: 'local_rate_limited' })],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '555', false);
  assert.strictEqual(r[0].resultado, 'transitorio_tente_de_novo');
  assert.ok(r[0].passos[0].transitorio === true);
  cen++;

  // 6) nem order nem pack → pedido_nao_encontrado
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/666', resposta(404, {})],
    ['/packs/666', resposta(404, {})],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '666', false);
  assert.strictEqual(r[0].resultado, 'pedido_nao_encontrado');
  cen++;

  // 7) erro conclusivo (403) aparece com o status no nome e corpo no passo
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/777', resposta(403, { message: 'forbidden - PolicyAgent' })],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '777', false);
  assert.strictEqual(r[0].resultado, 'erro_403');
  assert.ok(r[0].passos[0].corpo.includes('PolicyAgent'));
  cen++;

  // 8) (Codex r1) nota OK mas os caminhos de XML dão 429 → transitorio, NUNCA "sem xml"
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/888', resposta(200, { id: 888 })],
    ['/invoices/orders/888', resposta(200, { id: 999888 })],
    ['/invoices/documents/xml/999888/authorized', resposta(429, { message: 'rate limited' })],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '888', false);
  assert.strictEqual(r[0].resultado, 'transitorio_tente_de_novo', 'XML transitório propaga');
  cen++;

  // 9) (Codex r1) 2xx com HTML (começa com '<' mas SEM chave NF-e) → não salva, não é xml_salvo
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/999', resposta(200, { id: 999 })],
    ['/invoices/orders/999', resposta(200, { id: 111999, xml_location: 'https://storage.exemplo.com/pagina' })],
    ['storage.exemplo.com', resposta(200, '<html><body>faça login para continuar</body></html>')],
    ['/invoices/documents/xml/111999/authorized', resposta(200, '<html>erro</html>')],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '999', false);
  assert.strictEqual(r[0].resultado, 'nota_encontrada_sem_xml', 'HTML 2xx não vira xml_salvo');
  assert.ok(r[0].passos.some(p => String(p.corpo).includes('SEM chave de NF-e')), 'passo explica a recusa');
  assert.ok(!r[0].arquivo, 'nada foi salvo em disco');
  cen++;

  // 10) (Codex r2) comPrazo: promessa pendurada estoura no prazo com mensagem transitória
  const pendurada = new Promise(() => {});
  let estourou = null;
  try { await mf._interno.comPrazo(pendurada, 120, 'validação do token ML da amb'); }
  catch (e) { estourou = e.message; }
  assert.ok(/demorou/.test(estourou || ''), 'prazo estourado vira erro com "demorou"');
  assert.ok((await mf._interno.comPrazo(Promise.resolve('tk'), 120, 'x')) === 'tk', 'prazo não atrapalha quem responde');
  cen++;

  // extras de unidade
  assert.strictEqual(extrairChave('nada aqui'), null);
  assert.ok(/^ml-full versão \d\d\/\d\d \d\d:\d\d$/.test(mf.VERSAO), 'a versão é a automática (11/12/2026: a hora do deploy — ninguém sobe número): ' + mf.VERSAO);

  // 12) b2: xml_location RELATIVO agora resolve contra a API (bug provado na cobaia)
  _trocarFetchParaTeste(fetchDeTabela([
    ['/orders/888', resposta(200, { id: 888 })],
    ['/invoices/orders/888', resposta(200, { id: 999888, xml_location: '/users/999/invoices/documents/xml/999888/authorized' })],
    ['/users/999/invoices/documents/xml/999888/authorized', resposta(200, XML)],
  ]));
  r = await sondarVenda('tk', 999, 'amb', '888', false);
  assert.strictEqual(r[0].resultado, 'xml_salvo');
  assert.strictEqual(r[0].via, 'xml_location', 'relativo resolvido vira o caminho principal');
  cen++;

  // 13) b2: sondarNota por id — detalhe pode nem existir (404), o XML por id decide
  const { sondarNota } = mf._interno;
  _trocarFetchParaTeste(fetchDeTabela([
    ['/invoices/777001', resposta(404, { message: 'not found' })],
    ['/invoices/documents/xml/777001/authorized', resposta(200, XML)],
  ]));
  let n = await sondarNota('tk', 999, 'amb', '777001', false);
  assert.strictEqual(n.resultado, 'xml_salvo');
  assert.ok(n.arquivo.indexOf('amb-nota-777001') === 0);
  cen++;

  // 14) b2: sondarNota com 429 nas duas tentativas → transitório, nunca 'não existe'
  _trocarFetchParaTeste(fetchDeTabela([
    ['/invoices/777002', resposta(200, {})],
    ['/invoices/documents/xml/777002/authorized', resposta(429, { message: 'rate' })],
  ]));
  n = await sondarNota('tk', 999, 'amb', '777002', false);
  assert.strictEqual(n.resultado, 'transitorio_tente_de_novo');
  cen++;

  // 15) confinamento do sonda-lote: traversal (mesmo duplo-codificado) é recusado
  const { urlDoLote } = mf._interno;
  assert.strictEqual(urlDoLote(999, 'sites/MLB/batch_request/period/stream', 'a=1').ok, true);
  assert.strictEqual(urlDoLote(999, '%2e%2e/%2e%2e/%2e%2e/orders/1', '').ok, false, 'ponto-ponto codificado não escapa');
  assert.strictEqual(urlDoLote(999, '../../../orders/1', '').ok, false);
  assert.strictEqual(urlDoLote(999, 'x/../../../../orders/1', '').ok, false);
  cen++;

  // 16) a sonda dos processos do lote (30/12): lista, o schema de um, e nome que tenta sair do lugar é recusado
  const { urlDoProcesso } = mf._interno;
  assert.strictEqual(urlDoProcesso(true, 'qualquer').url, 'https://api.mercadolibre.com/processes');
  assert.strictEqual(urlDoProcesso(false, '').url, 'https://api.mercadolibre.com/processes/invoice-bra/schema?version=2', 'sem nada, o de sempre');
  assert.strictEqual(urlDoProcesso(false, 'dce').url, 'https://api.mercadolibre.com/processes/dce/schema');
  for (const ruim of ['../users/me', 'dce/../../orders', 'dce?x=1', 'DCE', 'a.b', '-x', 'x'.repeat(41), '%2e%2e']) assert.strictEqual(urlDoProcesso(false, ruim).ok, false, ruim);
  cen++;

  console.log('OK: ' + cen + ' cenários da matriz passaram (' + mf.VERSAO + ')');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });

/* Cenário 11 (fonte, não caixa-preta) — reescrito no r4: o contrato agora é
   ASSIMÉTRICO de propósito. users/me (idempotente) TEM abort (signal); os dois
   POSTs oauth/token (NÃO-idempotentes: o ML rotaciona refresh token de uso
   único) NÃO têm teto e carregam a justificativa por escrito. Reintroduzir
   timeout no refresh — o furo que o Codex pegou no r3 — derruba este teste. */
const fsG = require('fs');
/* 13/09 (passo 2.3 do plano multiloja): os três mlTokenManager viraram FACHADAS e o código
   com os fetch passou a viver em lib/fiscal/ml-token-manager.js. A garantia deste teste não
   muda — ela é sobre o refresh de USO ÚNICO não poder abortar —, só mudou de endereço: agora
   basta olhar a lib uma vez, e as fachadas são conferidas por NÃO terem fetch nenhum (se
   alguém reintroduzir chamada solta numa pasta de empresa, o teste acusa). */
for (const m of ['ambtotal', 'girassol', 'good']) {
  const fach = fsG.readFileSync(__dirname + '/../' + m + '/mlTokenManager.js', 'utf8');
  if (/await fetch\(/.test(fach)) { console.error('FALHOU: ' + m + '/mlTokenManager.js voltou a ter fetch próprio — a regra do refresh tem que ficar na lib'); process.exit(1); }
}
for (const m of ['lib/fiscal']) {
  const src = fsG.readFileSync(__dirname + '/../' + m + '/ml-token-manager.js', 'utf8');
  const partes = src.split('await fetch(');
  if (partes.length !== 4) { console.error('FALHOU: esperava 3 fetch em ' + m + ', achei ' + (partes.length - 1)); process.exit(1); }
  for (let i = 1; i < partes.length; i++) {
    const antes = partes[i - 1].slice(-600);
    const chamada = partes[i].slice(0, 400);
    if (chamada.startsWith("'https://api.mercadolibre.com/oauth/token'")) {
      if (/timeout:|signal:/.test(chamada)) { console.error('FALHOU: oauth/token com teto em ' + m + ' — POST não-idempotente NÃO pode abortar'); process.exit(1); }
      if (!/NÃO-idempotente/.test(antes)) { console.error('FALHOU: oauth/token sem a justificativa escrita em ' + m); process.exit(1); }
    } else if (chamada.startsWith("'https://api.mercadolibre.com/users/me'")) {
      if (!/signal:/.test(chamada)) { console.error('FALHOU: users/me sem AbortController em ' + m); process.exit(1); }
    } else { console.error('FALHOU: fetch inesperado em ' + m + ': ' + chamada.slice(0, 60)); process.exit(1); }
  }
}
if (!/new AbortController\(\)/.test(fsG.readFileSync(__dirname + '/../ml-full.js', 'utf8'))) {
  console.error('FALHOU: mlGet sem AbortController'); process.exit(1);
}
console.log('OK: cenário 11 — abort onde é idempotente, teto nenhum onde o ML rotaciona token');
