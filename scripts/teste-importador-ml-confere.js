'use strict';
require('./_porteiro-relogio-de-teste');
/* scripts/teste-importador-ml-confere.js — O IMPORTADOR SÓ CRIA O QUE CONFIRMOU (25/12/2026 — auditoria do Codex A045 a A048). A peça
   DE PRODUÇÃO (lib/importar-pedido-ml), com o ML e o Bling de mentira. Em TODO caso recusado: zero escrita no Bling (nem o contato).
     1  A045 produto: filtro ignorado, homônimos, ausência, 429, sem SKU → não cria; código igual na 2ª posição → o id dele
     2  A046 carrinho: pacote ou irmã que não deu pra ler, não paga, sem itens, sem quantidade, sem preço → não cria; irmã cancelada: fica de fora
     3  A047 cliente: cobrança fora do ar, outro contato na busca, busca fora do ar → não usa nem cria; o do documento, sim
     4  A048 endereço: os dois formatos do ML dão a mesma etiqueta; incompleto, mascarado ou sem envio → não cria
     5  leitura que falha uma vez e volta: cria (a queda passageira não vira aviso) */
const assert = require('assert');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
process.env.AMB_ME_LOJA_IDS = '204400000';
const clone = (o) => JSON.parse(JSON.stringify(o));
const END = { street_name: 'Rua A', street_number: 10, comment: 'casa 2', neighborhood: { name: 'Centro' }, city: { name: 'Osasco' }, state: { id: 'BR-SP' }, zip_code: '06000-000' };
const item = (sku, q, v) => ({ item: { id: 'M' + sku, seller_sku: sku, title: 'Produto ' + sku }, quantity: q, unit_price: v });
const DOC = '12345678909';
const BASE = {
  '/orders/1': { id: 1, status: 'paid', date_created: '2026-10-20T10:00:00.000-03:00', pack_id: 9, shipping: { id: 5 }, buyer: { nickname: 'APELIDO' }, order_items: [item('X', 2, 50)] },
  '/orders/2': { id: 2, status: 'paid', order_items: [item('Y', 1, 30)] },
  '/packs/9': { id: 9, orders: [{ id: 1 }, { id: 2 }] },
  '/orders/1/billing_info': { buyer: { billing_info: { identification: { type: 'CPF', number: DOC }, name: 'Maria', last_name: 'Silva' } } },
  '/shipments/5': { receiver_name: 'Maria Silva', receiver_address: END },
  '/produtos?limite=1': { data: [] },
  '/produtos?codigo=X&limite=100': { data: [{ id: 901, codigo: 'X', unidade: 'UN' }] },
  '/produtos?codigo=Y&limite=100': { data: [{ id: 902, codigo: 'Y', unidade: 'PC' }] },
  ['/contatos?pesquisa=' + DOC + '&limite=100']: { data: [{ id: 70, nome: 'Outro', numeroDocumento: '99999999999' }, { id: 71, nome: 'Maria', numeroDocumento: '123.456.789-09' }] },
};
const ERRO = (st) => ({ __st: st });
/* `muda` troca respostas; função = responde na vez (n) */
async function rodar(muda) {
  const mapa = Object.assign(clone(BASE), muda || {}), n = {}, escritas = [];
  const fetchFalso = async (url, op) => {
    const m = (op && op.method) || 'GET', c = url.replace('https://api.mercadolibre.com', '').replace('https://api.bling.com.br/Api/v3', '');
    const r = (st, b) => ({ status: st, ok: st < 300, headers: { get: () => null }, json: async () => b });
    if (m !== 'GET') { escritas.push([m + ' ' + c, JSON.parse(op.body)]); return r(201, { data: { id: c === '/contatos' ? 555 : 777, numero: 9001 } }); }
    n[c] = (n[c] || 0) + 1;
    let v = mapa[c]; if (typeof v === 'function') v = v(n[c]);
    if (v === undefined) return r(/^\/(produtos|contatos)\?/.test(c) ? 200 : 404, { data: [] });
    if (v === 'cai') throw new Error('ECONNRESET');
    return v && v.__st ? r(v.__st, {}) : r(200, v);
  };
  const imp = require('../lib/importar-pedido-ml').criarImportadorMl({ rotulo: 'AMB', fetch: fetchFalso, envMeLojaIds: 'AMB_ME_LOJA_IDS',
    tokenManager: { garantirToken: async () => 'b' }, mlTokenManager: { garantirTokenML: async () => 'm' }, nfBlingApi: { intermediador: () => ({ cnpj: '1', nome: 'AMBTOTAL' }) } });
  let ok = null, erro = null;
  try { ok = await imp.testarImportarPedido('1', true); } catch (e) { erro = e.message; }
  const ped = (escritas.find((e) => e[0] === 'POST /pedidos/vendas') || [])[1] || null;
  return { ok, erro, escritas, ped, n };
}
async function recusa(nome, muda, motivo) {
  const x = await rodar(muda);
  assert.deepStrictEqual(x.escritas, [], '⚠️ ' + nome + ': nada pode ser escrito no Bling: ' + JSON.stringify(x.escritas));
  assert.ok(x.ok === null && motivo.test(x.erro), nome + ': o motivo fica dito: ' + x.erro);
}
const P = (l) => ({ data: l });

(async () => {
  let x = await rodar();
  assert.deepStrictEqual([x.erro, x.ped.numeroLoja, x.ped.contato, x.ped.itens.map((i) => [i.codigo, i.produto.id, i.quantidade, i.valor])], [null, '1', { id: 71 }, [['X', 901, 2, 50], ['Y', 902, 1, 30]]], 'a venda completa: cria: ' + x.erro);
  assert.strictEqual(x.escritas.length, 1, 'o contato já existe: só o pedido é escrito');
  const etiqueta = x.ped.transporte.etiqueta;
  assert.deepStrictEqual(etiqueta, { nome: 'Maria Silva', endereco: 'Rua A', numero: '10', complemento: 'casa 2', bairro: 'Centro', municipio: 'Osasco', uf: 'SP', cep: '06000000' });

  /* ═══ 1 ═══ */
  const X = '/produtos?codigo=X&limite=100', XP = '/produtos?pesquisa=X&limite=100';
  await recusa('filtro ignorado', { [X]: P([{ id: 902, codigo: 'Y' }]) }, /produto X: NAO achou/);
  await recusa('homônimos', { [X]: P([{ id: 1, codigo: 'X' }, { id: 2, codigo: 'X' }]) }, /2 produtos no Bling com o mesmo código/);
  await recusa('ausente', { [X]: P([]) }, /produto X: NAO achou/);
  await recusa('429', { [X]: ERRO(429) }, /não consegui procurar o produto no Bling \(codigo=, HTTP 429\)/);
  await recusa('200 sem lista', { [X]: {} }, /sem lista/);
  await recusa('pesquisa fora do ar', { [X]: P([]), [XP]: ERRO(503) }, /\(pesquisa=, HTTP 503\)/);
  await recusa('sem SKU', { '/orders/2': Object.assign(clone(BASE['/orders/2']), { order_items: [{ item: { id: 'MLB9' }, quantity: 1, unit_price: 5 }] }) }, /produto MLB9: item sem SKU/);
  x = await rodar({ [X]: P([{ id: 902, codigo: 'Y' }, { id: 901, codigo: 'X' }]) });
  assert.strictEqual(x.ped && x.ped.itens[0].produto.id, 901, '⚠️ o código igual na 2ª posição: ' + x.erro);
  x = await rodar({ [X]: P([]), [XP]: P([{ id: 5, codigo: 'X-1' }, { id: 901, codigo: 'X' }]) });
  assert.strictEqual(x.ped && x.ped.itens[0].produto.id, 901, 'pela pesquisa, também só o igual');

  /* ═══ 2 ═══ */
  const irma = (o) => ({ '/orders/2': Object.assign(clone(BASE['/orders/2']), o) }), linha = (q, v) => irma({ order_items: [item('Y', q, v)] });
  await recusa('irmã 503', { '/orders/2': ERRO(503) }, /não consegui ler a venda 2 do mesmo carrinho/);
  await recusa('pacote 503', { '/packs/9': ERRO(503) }, /carrinho inteiro/);
  await recusa('pacote sem a própria venda', { '/packs/9': { orders: [{ id: 2 }] } }, /carrinho inteiro/);
  await recusa('pacote sem lista', { '/packs/9': {} }, /carrinho inteiro/);
  await recusa('irmã é outra venda', irma({ id: 3 }), /não consegui ler a venda 2/);
  await recusa('irmã pagando', irma({ status: 'payment_in_process' }), /a venda 2 não está paga/);
  await recusa('irmã sem situação', irma({ status: null }), /sem situação/);
  await recusa('irmã sem itens', irma({ order_items: [] }), /a venda 2 veio sem itens/);
  await recusa('sem quantidade', linha(null, 30), /sem quantidade/);
  await recusa('quantidade quebrada', linha(0.5, 30), /sem quantidade/);
  await recusa('sem preço', linha(1, null), /sem preço/);
  await recusa('preço zero', linha(1, 0), /sem preço/);
  await recusa('a própria venda cancelada', { '/orders/1': Object.assign(clone(BASE['/orders/1']), { status: 'cancelled' }) }, /a venda 1 não está paga/);
  x = await rodar(irma({ status: 'cancelled' }));
  assert.deepStrictEqual(x.ped && x.ped.itens.map((i) => i.codigo), ['X'], 'a irmã cancelada fica de fora: ' + x.erro);

  /* ═══ 3 ═══ */
  const B = '/orders/1/billing_info', C = '/contatos?pesquisa=' + DOC + '&limite=100';
  await recusa('cobrança 503', { [B]: ERRO(503), '/contatos?pesquisa=Maria%20Silva&limite=1': P([{ id: 3, nome: 'Generico' }]) }, /não deu o CPF\/CNPJ do comprador \(HTTP 503\)/);
  await recusa('cobrança sem documento', { [B]: { buyer: { billing_info: { name: 'Maria' } } } }, /CPF\/CNPJ/);
  await recusa('busca do cliente fora do ar', { [C]: ERRO(503) }, /não consegui procurar o cliente/);
  await recusa('busca sem lista', { [C]: {} }, /não consegui procurar o cliente/);
  await recusa('cadastro que não abre', { [C]: P([{ id: 80, nome: 'Maria' }]), '/contatos/80': ERRO(503) }, /abrir o cadastro/);
  await recusa('cadastros demais', { [C]: P(Array.from({ length: 100 }, (_, k) => ({ id: k + 1, numeroDocumento: '1' }))) }, /cadastros demais/);
  await recusa('não existe e a cobrança veio sem nome', { [C]: P([]), [B]: { buyer: { billing_info: { identification: { number: DOC } } } } }, /não deu o nome/);
  x = await rodar({ [C]: P([{ id: 80, nome: 'Maria' }]), '/contatos/80': { data: { id: 80, numeroDocumento: DOC } } });
  assert.deepStrictEqual([x.ped && x.ped.contato, x.escritas.length], [{ id: 80 }, 1], 'a lista sem documento: abre o cadastro e confere: ' + x.erro);
  x = await rodar({ [C]: P([{ id: 70, nome: 'Outro', numeroDocumento: '99999999999' }]) });
  assert.deepStrictEqual([x.escritas.map((e) => e[0]), x.escritas[0] && x.escritas[0][1], x.ped && x.ped.contato], [['POST /contatos', 'POST /pedidos/vendas'], { nome: 'Maria Silva', tipo: 'F', numeroDocumento: DOC }, { id: 555 }], '⚠️ o contato de outro documento não serve: cadastra o certo');

  /* ═══ 4 ═══ */
  const S = '/shipments/5', env = (o) => ({ [S]: { receiver_name: 'Maria Silva', receiver_address: Object.assign(clone(END), o) } });
  x = await rodar({ [S]: { destination: { receiver_name: 'Maria Silva', shipping_address: clone(END) } } });
  assert.deepStrictEqual(x.ped && x.ped.transporte.etiqueta, etiqueta, '⚠️ o formato novo dá a mesma etiqueta: ' + x.erro);
  await recusa('sem CEP', env({ zip_code: null }), /incompleto do ML \(falta: CEP\)/);
  await recusa('mascarado', env({ street_name: 'XXXXXXX', city: { name: 'Xxxxx' } }), /falta: rua, cidade/);
  await recusa('sem UF', env({ state: null }), /falta: UF/);
  await recusa('envio sem endereço', { [S]: {} }, /falta: endereço/);
  await recusa('envio 503', { [S]: ERRO(503) }, /não consegui ler o envio/);
  await recusa('sem envio', { '/orders/1': Object.assign(clone(BASE['/orders/1']), { shipping: null }) }, /não tem envio/);

  /* ═══ 5 ═══ */
  const umaVez = (c, f) => ({ [c]: (n) => (n === 1 ? f : clone(BASE[c])) });
  for (const [c, f] of [['/orders/2', ERRO(503)], ['/packs/9', 'cai'], [B, ERRO(429)], [S, 'cai'], [X, ERRO(429)], [C, 'cai']]) {
    x = await rodar(umaVez(c, f));
    assert.ok(x.ped && x.n[c] === 2, '⚠️ ' + c + ' falhou uma vez e voltou: cria: ' + x.erro);
  }
  global.setTimeout = _st; _fim = true;
  console.log('ok — o importador do ML só cria com o carrinho inteiro, o produto do código, o cliente do documento e o endereço completo; sem isso, nada é escrito no Bling e o motivo fica dito');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
