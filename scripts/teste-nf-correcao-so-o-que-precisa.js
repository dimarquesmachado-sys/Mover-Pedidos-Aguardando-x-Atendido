'use strict';
/* 25/12/2026 — auditoria do Codex A064, A065 e A066: corrigir uma nota não estraga outra coisa dela. Com o fluxo e o cliente de NF de
   produção, só a rede trocada:
   A064: a inscrição é a do estado da nota JÁ corrigida, e o cadastro de outro estado não é mexido;
   A065: o intermediador e as parcelas da nota ficam os dela (o da empresa só completa venda do ML que veio sem);
   A066: inscrição desabilitada (ou de outro estado) nunca vai pra nota nem pro cadastro. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.BLING_RITMO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nfc-r-'));
process.env.X_P = '1'; process.env.SINTEGRA_TOKEN = 'tk';
const _st = global.setTimeout; global.setTimeout = (f, ms, ...a) => _st(f, ms > 20000 ? ms : 0, ...a);   /* as pausas não contam; o prazo de 30 s fica */
const diz = console.log; console.log = console.warn = console.error = () => {};
require('../lib/fiscal/porteiro-fiscal').criarPorteiroFiscal = () => ({ vez: async () => ({}), ok() {}, aviso429() {}, chamar: (f) => f() });
require('../lib/cepResolver').getCidadePorCEP = async (cep) => cen.cidade || null;
let cen;
const http = (status, corpo) => { const t = typeof corpo === 'string' ? corpo : JSON.stringify(corpo === undefined ? {} : corpo); return { ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => t }; };
require.cache[require.resolve('node-fetch')] = { id: 'nf', filename: 'nf', loaded: true, exports: async (u, o) => {
  u = String(u); const m = (o && o.method) || 'GET';
  if (/open\.cnpja\.com/.test(u)) { cen.fontes.push('cnpja'); return http(200, { registrations: cen.regs || [] }); }
  if (/sintegraws/.test(u)) { cen.fontes.push('sintegra'); return http(200, Object.assign({ status: 'OK' }, cen.sint || {})); }
  if (m === 'PUT' && /\/nfe\//.test(u)) { cen.puts.push(JSON.parse(o.body)); return cen.respPut ? cen.respPut(cen.puts.length) : http(200); }
  if (m === 'PUT' && /\/contatos\//.test(u)) { cen.cadastro.push(JSON.parse(o.body)); return http(200); }
  if (m === 'POST') { cen.envios++; return http(200); }
  if (/\/contatos\//.test(u)) return http(200, { data: cen.contato });
  if (/\/nfe\?/.test(u)) return http(200, { data: /situacao=1&/.test(u) ? [{ id: 5, dataEmissao: new Date(Date.now() - 20 * 60000).toISOString() }] : [] });
  if (/\/nfe\/5$/.test(u)) return http(200, { data: cen.nota });
  throw new Error('rede inesperada: ' + m + ' ' + u);
} };
const { criarNfBlingApi } = require('../lib/fiscal/nf-bling-api'), { criarFluxoNF } = require('../lib/fiscal/nf-fluxos');
const ML = 203146903, PADRAO = { cnpj: '03007331000141', nomeUsuario: 'GIMPO' }, PARC = [{ data: '2026-12-25', valor: 50, formaPagamento: { id: 7 } }];
const nota = (x) => Object.assign({ id: 5, numero: '9', situacao: 1, serie: 2, numeroPedidoLoja: '260101ABC', loja: { id: 111 }, itens: [{ codigo: 'A' }], intermediador: { cnpj: '35635824000112', nomeUsuario: 'loja-shopee' }, parcelas: PARC,
  contato: { id: 77, numeroDocumento: '11222333000181', ie: '100', endereco: { endereco: 'Rua Tal', cep: '20000000', municipio: 'São Paulo', uf: 'SP' } } }, x);
async function rodar(c, lojasML) {
  cen = Object.assign({ puts: [], cadastro: [], envios: 0, fontes: [], contato: { id: 77, nome: 'X', endereco: { geral: { uf: 'RJ' } } }, cidade: { municipio: 'Rio de Janeiro', uf: 'RJ' }, nota: nota() }, c);
  const tm = { garantirTokenNF: async () => 't', renovarTokenNF: async () => 't' };
  const api = criarNfBlingApi({ rotulo: 'GOOD', nfTokenManager: tm, envPausa: 'X_P', intermediadorCnpj: PADRAO.cnpj, intermediadorNome: PADRAO.nomeUsuario, pastaCacheIE: fs.mkdtempSync(path.join(os.tmpdir(), 'nfc-ie-')) });
  const f = criarFluxoNF({ envCooldown: 'X_CD', nfTokenManager: tm, nfBlingApi: api, lojasML: lojasML === undefined ? [ML] : lojasML });
  await f.corrigirNFsPendentes();
  assert.strictEqual(f.getEstadoRetrySEFAZ().ultima_rodada.erros, 0, 'a rodada não pode errar aqui');
  return cen;
}
const SP_RJ = [{ state: 'SP', number: '111', enabled: true }, { state: 'RJ', number: '222', enabled: true }];

(async () => {
  // ── A064 ──
  let r = await rodar({ regs: SP_RJ });
  assert.deepStrictEqual([r.puts[0].contato.endereco.uf, r.puts[0].contato.ie, r.cadastro.map((c) => c.ie), r.envios], ['RJ', '222', ['222'], 1], 'SP → RJ: a inscrição é a do RJ, na nota e no cadastro');
  r = await rodar({ regs: SP_RJ, contato: { id: 77, endereco: { geral: { uf: 'SP' } } } });
  assert.deepStrictEqual([r.puts[0].contato.ie, r.cadastro.length], ['222', 0], 'cadastro em outra UF: corrige a nota, não o cadastro');
  r = await rodar({ regs: SP_RJ, contato: { id: 77 } });
  assert.deepStrictEqual([r.puts[0].contato.ie, r.cadastro.length], ['222', 0], 'cadastro sem UF: não dá pra saber, não mexe');
  { const n = nota(); n.contato.endereco.uf = ''; r = await rodar({ regs: SP_RJ, nota: n }); assert.strictEqual(r.puts[0].contato.ie, '222', 'nota que veio sem UF: vale a do CEP'); }

  // ── A065 ──
  r = await rodar({});
  assert.deepStrictEqual([r.puts[0].intermediador, r.puts[0].parcelas], [{ cnpj: '35635824000112', nomeUsuario: 'loja-shopee' }, PARC], 'nota de outro canal: o intermediador e as parcelas ficam os dela');
  assert.deepStrictEqual((await rodar({ nota: nota({ loja: { id: ML }, intermediador: { cnpj: '10573521000191', nomeUsuario: 'outra-conta' } }) })).puts[0].intermediador, { cnpj: '10573521000191', nomeUsuario: 'outra-conta' }, 'venda do ML com o intermediador dela: não troca');
  for (const i of [undefined, null, {}, { cnpj: '', nomeUsuario: '' }, { cnpj: '03.007.331/0001-41', nomeUsuario: '' }]) {
    assert.deepStrictEqual((await rodar({ nota: nota({ loja: { id: ML }, intermediador: i }) })).puts[0].intermediador, PADRAO, 'venda do ML sem intermediador (' + JSON.stringify(i) + '): completa com o da empresa');
    assert.notDeepStrictEqual((await rodar({ nota: nota({ intermediador: i }) })).puts[0].intermediador, PADRAO, 'venda de outro canal, ou sem canal, não ganha o do ML');
  }
  assert.deepStrictEqual((await rodar({ nota: nota({ loja: { id: 1 }, numeroPedidoLoja: '2000016131728867', intermediador: null }) }, [])).puts[0].intermediador, PADRAO, 'empresa sem a lista de lojas: vale a cara do número da venda');
  assert.deepStrictEqual((await rodar({ nota: nota({ parcelas: undefined }) })).puts[0].parcelas, [], 'nota sem parcelas segue sem');
  r = await rodar({ respPut: (n) => (n === 1 ? http(400, { error: { fields: [{ msg: 'Forma de pagamento da parcela inválida' }] } }) : http(200)) });
  assert.deepStrictEqual([r.puts.length, r.puts[1].parcelas, r.puts[1].intermediador.nomeUsuario, r.envios], [2, [], 'loja-shopee', 1], 'o Bling recusou as parcelas: vai sem elas, e a nota não para');
  { const api = criarNfBlingApi({ rotulo: 'GOOD', nfTokenManager: {}, envPausa: 'X_P', intermediadorCnpj: '1', intermediadorNome: 'n', pastaCacheIE: os.tmpdir() });
    for (const [st, corpo] of [[400, 'CEP inválido'], [500, 'parcela']]) { cen = { puts: [], respPut: () => http(st, corpo) }; await assert.rejects(api.salvarNF('t', 5, nota()), new RegExp('HTTP ' + st)); assert.strictEqual(cen.puts.length, 1, 'outra recusa (' + st + '), ou dúvida, não repete'); }
    cen = { puts: [], respPut: () => http(400, 'parcela') }; await assert.rejects(api.salvarNF('t', 5, nota()), /HTTP 400/); assert.strictEqual(cen.puts.length, 2, 'e só uma vez'); }

  // ── A066 ──
  const semNada = { cidade: null, nota: nota({ contato: { id: 77, numeroDocumento: '11222333000181', ie: '100', endereco: { endereco: 'Rua Tal', cep: '20000000', municipio: 'Rio', uf: 'RJ' } } }) };
  for (const reg of [{ state: 'RJ', number: '222', enabled: false }, { state: 'RJ', number: '222' }]) {
    r = await rodar(Object.assign({ regs: [reg] }, semNada));
    assert.deepStrictEqual([r.puts.length, r.cadastro.length, r.fontes], [0, 0, ['cnpja', 'sintegra']], JSON.stringify(reg) + ': não vai pra nota nem pro cadastro, e a 2ª fonte é ouvida');
  }
  r = await rodar(Object.assign({ regs: [{ state: 'RJ', number: '222', enabled: false }], sint: { inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '333' }] } }, semNada));
  assert.deepStrictEqual([r.puts[0].contato.ie, r.puts[0].contato.contribuinte, r.cadastro[0].ie], ['333', 1, '333'], 'a 2ª fonte tem a ativa: vale ela');
  r = await rodar(Object.assign({ regs: [{ state: 'RJ', number: '222', enabled: false }, { state: 'RJ', number: '444', enabled: true }] }, semNada));
  assert.deepStrictEqual([r.puts[0].contato.ie, r.fontes], ['444', ['cnpja']], 'a habilitada do estado vale, sem gastar a consulta paga');
  for (const sint of [{ inscricao_estadual: '333', uf: 'SP' }, { inscricao_estadual: '333', uf: 'RJ', situacao_ie: 'Não Habilitado' }, { inscricao_estadual: '333', situacao_ie: 'BAIXADA' }, { inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '333', situacao_ie: 'Inativo' }] },
    { inscricao_estadual: '333', inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '333', situacao_ie: 'Inativo' }] }, { inscricao_estadual: '333', uf: 'SP', inscricoes_estaduais: [{ uf: 'SP', inscricao_estadual: '333' }] }]) {
    r = await rodar(Object.assign({ sint }, semNada)); assert.strictEqual(r.puts.length, 0, JSON.stringify(sint) + ': não serve');
  }
  for (const sint of [{ inscricao_estadual: '333' }, { inscricao_estadual: '333', uf: 'RJ', situacao_ie: 'Habilitado' }, { inscricao_estadual: '333', uf: 'rj', situacao_ie: 'Ativo' },
    /* Codex #1931: a do topo é de outro estado, ou está inativa, mas a lista traz a do RJ */
    { inscricao_estadual: '111', uf: 'SP', inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '333' }] }, { inscricao_estadual: '111', situacao_ie: 'Inativo', inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '333', situacao_ie: 'Ativo' }] },
    { inscricoes_estaduais: [{ uf: 'RJ', inscricao_estadual: '222', situacao_ie: 'Baixada' }, { uf: 'RJ', inscricao_estadual: '333' }] }]) {
    r = await rodar(Object.assign({ sint }, semNada)); assert.strictEqual(r.puts[0].contato.ie, '333', JSON.stringify(sint) + ': serve');
  }
  diz('ok — corrigir uma nota não estraga outra coisa dela: inscrição do estado certo e só a ativa, cadastro de outro estado intocado, intermediador e parcelas os da própria nota');
  process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && e.stack) + '\n'); process.exit(1); });
