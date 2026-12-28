'use strict';
/* 28/12/2026 — a consulta `anuncios_no_bling` do conector (lib/conector-leitura-anuncios-bling), pelo catálogo e pelo executar de produção, com um Bling de mentira.
   Prova: só GET; o SKU exato; a falta de permissão é dita (não vira "sem anúncio"); cada acesso responde por si; e o teto de anúncios. */
const assert = require('assert'); const CONS = require('../lib/conector-leitura-consultas'), A = require('../lib/conector-leitura-anuncios-bling');
const pedidos = []; let n = 2, detalheCai = false;
const bling = (nome, nega) => ({ acesso: nome, pedir: () => async (metodo, caminho) => {
  pedidos.push([nome, metodo, caminho]);
  if (caminho.startsWith('/produtos?codigo=VAR')) return { data: [{ id: 8, codigo: '' }] };
  if (caminho === '/produtos/8') { if (detalheCai) throw new Error('Bling fora do ar (503)'); return { data: { id: 8, codigo: 'VAR' } }; }
  if (caminho.startsWith('/produtos?')) return { data: [{ id: 9, codigo: 'K5G-OUTRO' }, { id: 7, codigo: 'K5G', formato: 'E' }] };
  if (nega) throw new Error('Bling GET ' + caminho + ' 403: insufficient_scope');
  if (caminho.startsWith('/anuncios?')) return { data: Array.from({ length: n }, (_, i) => ({ id: 100 + i, preco: { valor: 10 + i } })) };
  return { data: { id: 100, descricao: 'x'.repeat(5000), mercadoLivre: { modalidade: 'gold_pro' } } };
} });
const cria = (acessosBling, lojasML) => CONS.criar({ empresas: () => [{ id: 'girassol', nome: 'G', prefixo: '/g' }, { id: 'nova', nome: 'N', prefixo: '/n' }], chamar: async () => { throw new Error('não passa pela loja'); }, acessosBling, lojasML });
(async () => {
  const K = cria([bling('pedidos', true), bling('imagens')], [203]);
  const f = K.catalogo().find((x) => x.name === 'anuncios_no_bling'); assert.deepStrictEqual(f.inputSchema.required, ['empresa', 'sku']);
  const r = await K.executar('anuncios_no_bling', { empresa: 'girassol', sku: ' k5g ' }), [p, i] = r.acessos;
  assert.strictEqual(r.ok, true); assert.deepStrictEqual([p.produto.id, p.anuncios.length], [7, 0], 'o SKU exato, não o parecido'); assert.ok(p.passos.some((x) => /403/.test(x.erro || '')) && !p.passos.some((x) => x.vazio), 'sem permissão não é "sem anúncio"');
  assert.deepStrictEqual([i.anuncios.length, i.anuncios[1].na_lista.preco.valor, i.anuncios[0].inteiro.data.mercadoLivre.modalidade], [2, 11, 'gold_pro'], 'um acesso negado não derruba o outro');
  assert.ok(/5000 letras/.test(i.anuncios[0].inteiro.data.descricao)); assert.ok(pedidos.every((x) => x[1] === 'GET'), 'só leitura');
  assert.ok(pedidos.some((x) => x[2] === '/anuncios?tipoIntegracao=MercadoLivre&idLoja=203&idProduto=7&pagina=1&limite=100') && pedidos.some((x) => x[2] === '/anuncios/100?tipoIntegracao=MercadoLivre&idLoja=203'));
  pedidos.length = 0; n = 30; const m = (await cria([bling('imagens')], [203]).executar('anuncios_no_bling', { empresa: 'girassol', sku: 'K5G' })).acessos[0];
  assert.deepStrictEqual([m.anuncios.length, pedidos.length, m.passos[m.passos.length - 1].de], [A.MAX_ANUNCIOS, A.MAX_ANUNCIOS + 2, 30], 'o teto de consultas ao Bling, e diz quantos havia');
  n = 0; const z = (await cria([bling('imagens')], [203]).executar('anuncios_no_bling', { empresa: 'girassol', sku: 'K5G' })).acessos[0]; assert.ok(z.passos.some((x) => x.vazio) && !z.anuncios.length);
  assert.ok((await cria([bling('imagens')], [203]).executar('anuncios_no_bling', { empresa: 'girassol', sku: 'K5' })).acessos[0].passos.some((x) => /nenhum produto/.test(x.erro || '')));
  { const v = async () => (await cria([bling('imagens')], [203]).executar('anuncios_no_bling', { empresa: 'girassol', sku: 'VAR' })).acessos[0]; assert.strictEqual((await v()).produto.id, 8, 'a variação listada sem código');
    detalheCai = true; const c = await v(); assert.ok(c.passos.some((x) => /503/.test(x.erro || '')) && !c.passos.some((x) => /nenhum produto/.test(x.erro || '')), 'não ler o detalhe não é "não existe"'); }
  pedidos.length = 0; for (const sku of ['', undefined, 'x'.repeat(61)]) assert.strictEqual((await K.executar('anuncios_no_bling', { empresa: 'girassol', sku })).ok, false);
  assert.strictEqual((await cria([bling('imagens')], []).executar('anuncios_no_bling', { empresa: 'girassol', sku: 'K5G' })).ok, false, 'sem a loja do ML não pergunta'); assert.strictEqual(pedidos.length, 0);
  assert.ok(/acesso ao Bling/.test((await cria(undefined, [1]).executar('anuncios_no_bling', { empresa: 'nova', sku: 'K5G' })).erro));
  /* as três empresas têm os dois acessos, e os dois abrem de verdade (sem pedir nada) */
  for (const id of ['girassol', 'good', 'ambtotal']) { const l = A.acessosDe(id); assert.deepStrictEqual(l.map((x) => x.acesso), ['pedidos', 'imagens']); for (const x of l) assert.strictEqual(typeof x.pedir(), 'function', id + ' ' + x.acesso); }
  console.log('✓ conector: anuncios_no_bling — só leitura, SKU exato, falta de permissão dita, teto de consultas, as três empresas'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
