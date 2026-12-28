/* 27/12/2026 — a foto só vai pro produto cujo código é IGUAL ao nome da pasta (as três empresas).
   Antes, sem código igual, o módulo ficava com o 1º produto que o Bling devolvesse e trocava as fotos dele.
   Roda as peças de produção (lib/drive-imagens-envio e -bling); só a rede do Bling é falsa.
   Marcador estável [IMAGENS-SKU]. */
const assert = require('assert');

function montar(produtos, detalhes) {
  const chamadas = [];
  const fotos = {};
  const rede = async (url, o) => {
      const u = new URL(url); const m = (o && o.method) || 'GET';
      chamadas.push(m + ' ' + u.pathname);
      const resp = (st, corpo) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(corpo) });
      if (/\/produtos$/.test(u.pathname)) return resp(200, { data: produtos });
      const id = u.pathname.split('/').pop();
      if (m === 'PATCH') { fotos[id] = JSON.parse(o.body).midia.imagens.externa.filter((x) => x.link); return resp(200, {}); }
      if (detalhes[id] === 'FALHA') return resp(500, { erro: 'simulado' });
      return resp(200, { data: Object.assign({ id, formato: 'S', midia: { imagens: { externas: fotos[id] || [] } } }, detalhes[id]) });
    };
  /* desde 28/12 as três usam as mesmas peças do lib: basta uma vez */
  const bling = require('../lib/drive-imagens-bling').criar({ tokens: { garantirToken: async () => 'x' }, conta: 'good', rotulo: 'teste', pausaMs: 1, buscar: rede, porteiro: { chamar: (fn) => fn() } });
  return { servico: require('../lib/drive-imagens-envio').criar({ drive: {}, bling, rotulo: 'teste' }), bling, chamadas, fotos };
}
const urls = ['https://lh3.googleusercontent.com/d/a', 'https://lh3.googleusercontent.com/d/b'];

(async () => {
  {
    const T = '[IMAGENS-SKU] ';
    /* o caso do conserto: a pasta é K10G e o Bling só devolve outro */
    let m = montar([{ id: 5, codigo: 'K10G-AZUL', nome: 'outro' }], { 5: { codigo: 'K10G-AZUL' } });
    let r = await m.servico.enviarUm({ sku: 'K10G', urls });
    assert.ok(r.erro && /K10G-AZUL/.test(r.erro), T + 'recusa e diz o parecido — ' + JSON.stringify(r));
    assert.ok(!m.chamadas.some((c) => c.startsWith('PATCH')), T + 'nada pode ser gravado no produto errado');
    assert.deepStrictEqual(await m.bling.buscarProdutoPorCodigo('K10G'), { encontrado: false, parecido: 'K10G-AZUL' }, T + 'o Verificar diz o mesmo');

    /* o igual, mesmo não sendo o 1º, e sem contar maiúscula nem espaço na ponta */
    m = montar([{ id: 5, codigo: 'K10G-AZUL' }, { id: 7, codigo: 'k10g', nome: 'Kit 10' }], { 7: { codigo: 'k10g' } });
    r = await m.servico.enviarUm({ sku: 'K10G ', urls });
    assert.ok(r.ok && r.idProduto === 7, T + 'vai pro igual — ' + JSON.stringify(r));
    assert.strictEqual(m.fotos[7].length, 2, T + 'as duas fotos no produto certo');
    assert.strictEqual(m.fotos[5], undefined, T + 'o parecido não foi tocado');

    /* variação listada SEM código: confere pelo detalhe */
    m = montar([{ id: 8, codigo: '' }, { id: 9 }], { 8: { codigo: 'OUTRA' }, 9: { codigo: 'CAMISA-P', nome: 'P' } });
    r = await m.servico.enviarUm({ sku: 'CAMISA-P', urls });
    assert.ok(r.ok && r.idProduto === 9, T + 'variação sem código na lista é achada pelo detalhe — ' + JSON.stringify(r));
    m = montar([{ id: 8, codigo: '' }], { 8: { codigo: 'OUTRA' } });
    r = await m.servico.enviarUm({ sku: 'CAMISA-P', urls });
    assert.ok(r.erro && !m.chamadas.some((c) => c.startsWith('PATCH')), T + 'sem código e detalhe diferente: não envia');

    /* não saber não é "não existe" */
    m = montar([{ id: 8, codigo: '' }], { 8: 'FALHA' });
    r = await m.servico.enviarUm({ sku: 'CAMISA-P', urls });
    assert.ok(/500/.test(r.erro || ''), T + 'falha do Bling aparece como falha — ' + JSON.stringify(r));

    /* lista vazia e nome em branco */
    m = montar([], {});
    assert.deepStrictEqual(await m.bling.buscarProdutoPorCodigo('NADA'), { encontrado: false }, T + 'vazio');
    m = montar([{ id: 8, codigo: '' }], { 8: { codigo: '' } });
    assert.deepStrictEqual(await m.bling.buscarProdutoPorCodigo('  '), { encontrado: false }, T + 'SKU em branco nunca casa com produto sem código');
  }
  console.log('[IMAGENS-SKU] ok — a foto só vai pro SKU igual');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
