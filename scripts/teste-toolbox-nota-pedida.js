'use strict';
/* 29/12/2026 — A NOTA DE DEVOLUÇÃO SÓ SAI DA NOTA PEDIDA (Toolbox 2.1.65, auditoria do Codex A326). A extensão pede ao Bling os dados da nota A e salva a devolução
   com o id que VOLTOU na resposta; se voltasse a nota B, a devolução sairia da B. E a resposta sem o "já tem devolução: sim/não" passava como "não tem".

   O QUE SE PROVA, rodando a função de produção que a extensão injeta na aba do Bling, com um Bling de mentira no formato das duas respostas reais que o dono
   capturou (a nota sem devolução e a nota com): a de sempre sai igual, e a resposta que não prova dá ZERO gravação. Números inventados. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'bg-devolucoes.js'), 'utf8');
const i = SRC.indexOf('function fluxoDevolucaoNaPagina(p) {'), f = SRC.indexOf('\n}\n', i);
assert.ok(i > 0 && f > i, 'achei a função que vai pra aba do Bling');
const FONTE = SRC.slice(i, f + 3);

/* a resposta do obter-dados-devolucao: `dadosNota.id` é o mesmo do endereço, como texto, e `devolucaoExistente` vem sempre escrito */
const resposta = (muda) => { const d = { contato: { id: 7, nome: 'Fulano', tipoPessoa: 'F', numeroDocumento: '' }, itens: { 9001: { id: 9001, codigo: 'SKU1', descricao: 'Produto', unidade: 'UN', quantidade: 1, valor: 10 } },
  dadosNota: { id: '5001', idContato: '7', numero: '000123', notaTipo: 'N', idDeposito: '77' }, dadosVenda: { numeroPedido: '1' }, devolucaoExistente: false }; if (muda) muda(d); return { data: d }; };
async function rodar(op) {
  const o = Object.assign({ pedido: '5001', emitir: true }, op), pedidos = []; let fim; const saiu = new Promise((r) => { fim = r; });
  const json = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify(b) });
  const ctx = { console: { log() {} }, encodeURIComponent, Date, JSON, Object, String, Number, Promise, Math, Array, parseFloat, isNaN, window: { localStorage: { length: 0, key: () => null }, sessionStorage: { length: 0, key: () => null } },
    chrome: { runtime: { sendMessage: (m) => fim(m) } },
    fetch: async (url, q) => { pedidos.push([q.method, String(url), q.body || '']);
      if (/obter-dados-devolucao/.test(url)) return json(o.resposta);
      if (/salvarNotaDevolucao/.test(url)) return json({ idNotaDevolucao: '8001', dadosEmissao: { numero: '000900', situacao: '1' } });
      return json({ situacao: 2, mensagem: 'autorizada' }); } };
  vm.createContext(ctx); vm.runInContext(FONTE, ctx);
  ctx.fluxoDevolucaoNaPagina({ execId: 'x', idNFOriginal: o.pedido, idLoja: '0', emitir: o.emitir, idDepositoEscolhido: null, fixos: { idEmpresaControl: '11', idNaturezaOperacao: '22' }, empresa: 'good', apiRevision: '3.1.0', espelho: null });
  const r = await saiu; return { r, escritas: pedidos.filter((x) => x[0] === 'POST'), lidas: pedidos.filter((x) => x[0] === 'GET').map((x) => x[1]) };
}

(async () => {
  /* a de sempre: lê a nota pedida, salva com o id dela e emite */
  for (const [caso, pedido, muda] of [['como o Bling responde', '5001', null], ['o id veio como número', '5001', (d) => { d.dadosNota.id = 5001; }], ['espaço em volta', ' 5001 ', null]]) {
    const t = await rodar({ pedido, resposta: resposta(muda) });
    assert.deepStrictEqual([t.r.ok, t.r.resultado && t.r.resultado.idNotaDevolucao, t.r.resultado && t.r.resultado.emitida, t.escritas.length], [true, '8001', true, 2], caso + ': ' + JSON.stringify(t.r));
    assert.ok(t.escritas[0][2].includes('&xajaxargs[]=5001&'), caso + ': a devolução é da nota pedida');
  }
  assert.strictEqual((await rodar({ emitir: false, resposta: resposta() })).escritas.length, 1, 'só o rascunho');

  /* o que não prova: nada é criado, e a mensagem diz o quê */
  for (const [caso, muda, codigo, diz] of [
    ['A326: respondeu com outra nota', (d) => { d.dadosNota.id = '5002'; d.dadosNota.numero = '000124'; }, undefined, /OUTRA nota: foi pedida a de id 5001 e veio a de id 5002 \(numero 000124\)\. Nada foi criado/],
    ['outra nota, sem número', (d) => { d.dadosNota = { id: 50010 }; }, undefined, /veio a de id 50010\. Nada foi criado/],
    ['outra nota que já tem devolução não vira "a sua já tem"', (d) => { d.dadosNota.id = '5002'; d.devolucaoExistente = true; }, undefined, /OUTRA nota/],
    ['A326: não disse se já tem devolução', (d) => { delete d.devolucaoExistente; }, undefined, /nao informou se esta nota tem ou nao uma devolucao\. Nada foi criado/],
    ['veio nulo', (d) => { d.devolucaoExistente = null; }, undefined, /nao informou/],
    ['veio texto', (d) => { d.devolucaoExistente = 'false'; }, undefined, /nao informou/],
    ['já tem devolução', (d) => { d.devolucaoExistente = true; }, 'JA_EXISTE', /ja possui devolucao/],
    ['já tem devolução, e a resposta veio sem os dados da nota', (d) => { d.devolucaoExistente = true; delete d.dadosNota; }, 'JA_EXISTE', /ja possui devolucao/],
    ['sem os dados da nota', (d) => { delete d.dadosNota; }, undefined, /nao trouxe dadosNota\.id/],
    ['sem itens', (d) => { d.itens = {}; }, undefined, /nao retornou itens/],
    ['a conta logada é de outra empresa', (d) => { d.idEmpresaControl = '99'; }, undefined, /logada em OUTRA empresa/],
  ]) {
    const t = await rodar({ resposta: resposta(muda) });
    assert.deepStrictEqual([t.r.ok, t.r.codigo, t.escritas.length, t.r.resultado], [false, codigo, 0, undefined], caso + ': ' + JSON.stringify(t.r));
    assert.ok(diz.test(t.r.erro), caso + ': ' + t.r.erro);
    if (codigo !== 'JA_EXISTE') assert.ok(!/ja possui devolucao/i.test(t.r.erro), caso + ': o painel leria essa frase como "já existe" e tentaria ligar uma nota que não há');
  }

  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'manifest.json'), 'utf8')).version.split('.').map(Number);
  assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 65))), 'a versão da Toolbox subiu: ' + v.join('.'));
  console.log('ok — Toolbox: a devolução só sai da nota pedida, e só quando o Bling diz que ela ainda não tem; senão, zero gravação e a mensagem do porquê.');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
