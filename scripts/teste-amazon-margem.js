'use strict';
/* 25/12/2026 — a AMAZON na calculadora: as cobranças (lib/amazon-cobrancas), a margem (lib/amazon-margem) e a calculadora inteira (lib/margem-do-produto). O dono:
   "segue toda lógica de precificação da Amazon … refinarmos nossa calculadora na esteira para o marketplace amazon". As contas foram feitas à mão, com os
   exemplos das próprias páginas da Amazon onde há. */
const assert = require('assert');
const A = require('../lib/amazon-cobrancas'), G = require('../lib/amazon-margem'), MARGEM = require('../lib/margem-do-produto');
const HOJE = '2026-12-25', AL = { valor: 10, fonte: 'painel' };

/* 1) A COMISSÃO — o % da categoria, o degrau, o mínimo e a vigência */
{
  const C = (preco, categoria, dia) => { const x = A.comissao({ preco, categoria, dia: dia || HOJE }); return x.ok ? x.valor : x.motivo; };
  /* as vendas da GOOD e da Girassol, ao centavo */
  assert.deepStrictEqual([C(78.9, 'ferramentas'), C(217.9, 'ferramentas'), C(24.9, 'ferramentas'), C(69.9, 'ferramentas'), C(49.9, 'casa'), C(148.9, 'casa')], [8.68, 23.97, 2.74, 7.69, 5.99, 17.87]);
  assert.deepStrictEqual([C(100, 'acessorios_eletronicos'), C(100.01, 'acessorios_eletronicos'), C(150, 'acessorios_eletronicos'), C(200, 'moveis'), C(300, 'moveis')], [15, 15, 20, 30, 40], '15% até o corte, 10% só do que passa');
  assert.deepStrictEqual([C(5, 'ferramentas'), C(9.09, 'ferramentas'), C(10, 'ferramentas')], [1, 1, 1.1], 'nunca menos de R$ 1,00');
  assert.deepStrictEqual([C(100, 'ferramentas', '2026-10-31'), C(100, 'ferramentas', '2026-10-30'), C(100, 'x'), C(100, 'toString'), C(0, 'casa'), C('10', 'casa'), C(100, 'casa', 'x')], [11, 'sem_regra_nesse_dia', 'categoria_sem_comissao', 'categoria_sem_comissao', 'preco_invalido', 'preco_invalido', 'sem_regra_nesse_dia']);
  /* a página, categoria por categoria: 35 linhas; as duas com degrau */
  const pct = {}; for (const [k, v] of Object.entries(A.COMISSAO)) (pct[v[1]] = pct[v[1]] || []).push(k);
  assert.deepStrictEqual(pct, { 10: ['tv_audio', 'pneus', 'alimentos'], 11: ['celulares', 'camera', 'games', 'ferramentas', 'linha_branca', 'ar_condicionado', 'alcoolicas'],
    12: ['casa', 'pc', 'esportes', 'brinquedos', 'bebes', 'saude', 'cuidado_pessoal', 'jardim', 'musicais', 'automotivo', 'pet', 'industria'], 13: ['relogios', 'eletronicos', 'escritorio', 'beleza'],
    14: ['roupas', 'calcados', 'bagagem', 'joias', 'beleza_luxo'], 15: ['midia', 'acessorios_eletronicos', 'moveis', 'outras'] });
  assert.strictEqual(Object.keys(A.COMISSAO).length, 35);
  assert.deepStrictEqual(Object.entries(A.COMISSAO).filter(([, v]) => v[2]).map(([k, v]) => [k, v[2]]), [['acessorios_eletronicos', [100, 10]], ['moveis', [200, 10]]]);
  assert.strictEqual(A.comissao({ preco: 250, categoria: 'moveis', dia: HOJE }).texto, '15% até R$ 200 e 10% do que passa'); assert.strictEqual(A.comissao({ preco: 200, categoria: 'moveis', dia: HOJE }).texto, '15%');
}
/* 2) O VANTAGENS — de R$ 40 a R$ 10.000 a Amazon liga sozinha; o que a loja disser vale */
{
  const V = (preco, pct) => { const x = A.vantagens({ preco, pct }); return [x.valor, x.presumido]; };
  assert.deepStrictEqual([V(39.99), V(40), V(100), V(10000), V(10000.01), V(null)], [[0, false], [1, true], [2.5, true], [250, true], [0, false], [0, false]]);
  assert.deepStrictEqual([V(100, 1.5), V(100, 0), V(100, 2.5), V(39, 1.5), V(100, null)], [[1.5, false], [0, false], [2.5, false], [0, false], [2.5, true]]);
}
/* 3) O FRETE — as tabelas inteiras, célula a célula, como estão nas páginas */
{
  const F = (programa, preco, pesoKg, o) => { const x = A.frete(Object.assign({ programa, preco, pesoKg, dia: HOJE }, o)); return x.ok ? x.valor : x.motivo; };
  assert.deepStrictEqual([0.01, 29.99, 30, 49.99, 50, 78.99].map((p) => [F('dba', p), F('fba', p)]), [[4.5, 5.65], [4.5, 5.65], [6.5, 5.85], [6.5, 5.85], [6.75, 6.05], [6.75, 6.05]], 'abaixo de R$ 79 não precisa do peso');
  const br = (t) => t.trim().split('\n').map((l) => l.trim().split(/\s+/).map((v) => Number(v.replace(',', '.'))));
  const kgs = [0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], DBA = br(`11,95 13,95 15,95 17,95
    12,85 15,00 17,15 19,30
    13,45 15,70 17,95 20,20
    14,00 16,35 18,75 21,10
    14,95 17,45 19,95 22,40
    16,15 18,85 21,55 24,20
    17,00 19,90 22,75 25,60
    25,00 30,00 34,00 38,00
    26,00 31,00 35,00 39,00
    27,00 32,00 36,00 40,00
    28,00 33,00 37,00 41,00
    39,50 46,00 52,75 59,00`), DBA200 = br(`19,95 19,95 20,45 20,45
    20,45 20,45 20,95 20,95
    21,45 21,45 21,95 21,95
    22,95 22,95 23,45 23,45
    23,95 23,95 24,45 24,45
    25,95 25,95 25,95 25,95
    27,95 27,95 27,95 27,95
    36,95 36,95 36,95 36,95
    39,45 39,45 39,45 39,45
    40,45 40,45 40,45 40,45
    45,45 46,95 46,95 46,95
    59,95 61,45 65,95 65,95`);
  kgs.forEach((kg, i) => { assert.deepStrictEqual([79, 100, 120, 150].map((p) => F('dba', p, kg)), DBA[i], 'DBA até ' + kg + ' kg'); assert.deepStrictEqual([0, 1, 2, 3].map((origem) => F('dba', 200, kg, { origem })), DBA200[i], 'DBA de R$ 200 até ' + kg + ' kg'); });
  const kf = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10], FBA = br(`10,05 12,05 14,05 15,05 15,55
    10,45 12,45 14,45 15,45 16,05
    10,95 12,95 14,95 15,95 16,55
    11,45 13,45 15,45 16,95 17,15
    11,95 13,95 15,95 17,05 17,85
    12,05 14,05 16,05 18,45 18,55
    12,45 14,45 16,45 19,05 19,25
    12,95 14,95 16,95 19,45 20,35
    13,05 15,05 17,05 19,95 21,35
    14,05 16,05 18,05 20,05 22,35
    15,05 17,05 19,05 21,95 23,35
    16,05 18,05 20,05 22,95 24,35
    24,05 27,05 29,05 30,05 30,35
    25,05 28,05 30,05 31,05 33,35
    26,05 29,05 31,05 32,05 35,35
    27,05 30,05 32,05 33,05 37,35
    35,05 40,05 46,05 51,05 51,35`);
  kf.forEach((kg, i) => assert.deepStrictEqual([99.99, 119.99, 149.99, 199.99, 200].map((p) => F('fba', p, kg)), FBA[i], 'FBA até ' + kg + ' kg'));
  /* o kg a mais, cheio ou quebrado; os limites de peso; a origem de casa (interior do Sudeste) */
  assert.deepStrictEqual([F('dba', 100, 10.001), F('dba', 100, 11), F('dba', 100, 11.01), F('dba', 199.99, 12), F('dba', 250, 12), F('fba', 100, 12), F('fba', 250, 12)], [49.05, 49.05, 52.1, 66, 73.95, 46.15, 58.35]);
  assert.deepStrictEqual([F('dba', 250, 0.2), F('dba', 250, 30), F('dba', 250, 30.01), F('fba', 250, 22), F('fba', 250, 22.01), F('dba', 50, 31), F('dba', 79, null), F('fba', 79), F('dba', 78.99, null)], [20.45, 145.95, 'acima_do_limite', 93.35, 'acima_do_limite', 'acima_do_limite', 'sem_peso', 'sem_peso', 6.75]);
  assert.deepStrictEqual([A.frete({ programa: 'dba', preco: 100, pesoKg: 22, dia: HOJE }).duvida, /22 kg/.test(A.frete({ programa: 'dba', preco: 100, pesoKg: 22.01, dia: HOJE }).duvida), /22 kg/.test(A.frete({ programa: 'dba', preco: 50, pesoKg: 25, dia: HOJE }).duvida), F('dba', null, 1), F('dba', 100, 1, { dia: '2025-08-01' }), F('dba', 100, 1, { dia: '2025-07-31' })], [undefined, true, true, 'preco_invalido', 15.7, 'sem_regra_nesse_dia'], 'o frete vale desde agosto de 2025; a comissão, desde 31/10/2026');
  /* o exemplo da página: 2 kg, caixa de 18.000 cm³ (3 kg cúbicos), mais 20 g = 3,02 kg: a R$ 100, R$ 18,85 */
  const P = A.pesoConsiderado; assert.strictEqual(F('dba', 100, P({ pesoG: 2000, cm3: 18000 })), 18.85);
  assert.deepStrictEqual([P({ pesoG: 230 }), F('dba', 79, P({ pesoG: 230 })), F('dba', 79, P({ pesoG: 231 })), P({ cm3: 6000 }), P({}), P(null), P({ pesoG: 0, cm3: -1 })], [0.25, 11.95, 12.85, 1.02, null, null, null], 'os 20 g da embalagem entram na faixa');
  assert.deepStrictEqual([A.armazenagemPorMes(3000), A.armazenagemPorMes(9999), A.armazenagemPorMes(10000), A.armazenagemPorMes(null)], [0.23, 0.75, 0.38, null]);
}
/* 4) A CATEGORIA — do caminho do Mercado Livre pra comissão da Amazon */
{
  const c = (...n) => G.categoriaPeloML(n), casos = [
    [['Ferramentas', 'Ferramentas Elétricas', 'Lixadeiras'], 'ferramentas'], [['Construção', 'Pintura'], 'ferramentas'], [['Casa, Móveis e Decoração', 'Iluminação para Casa', 'Arandelas'], 'ferramentas'], [['Casa, Móveis e Decoração', 'Cozinha'], 'casa'],
    [['Casa, Móveis e Decoração', 'Móveis para Casa', 'Banquetas'], 'moveis'], [['Casa, Móveis e Decoração', 'Jardim e Ar Livre'], 'jardim'], [['Acessórios para Veículos', 'Pneus e Acessórios'], 'pneus'], [['Acessórios para Veículos', 'Ferramentas para Veículos'], 'automotivo'],
    [['Beleza e Cuidado Pessoal', 'Barbearia', 'Máquinas de Cortar Cabelo'], 'cuidado_pessoal'], [['Beleza e Cuidado Pessoal', 'Perfumes'], 'beleza'], [['Celulares e Telefones', 'Celulares e Smartphones'], 'celulares'], [['Celulares e Telefones', 'Acessórios para Celulares'], 'acessorios_eletronicos'],
    [['Calçados, Roupas e Bolsas', 'Camisetas'], 'roupas'], [['Calçados, Roupas e Bolsas', 'Calçados'], 'calcados'], [['Eletrodomésticos', 'Pequenos Eletrodomésticos'], 'casa'], [['Eletrodomésticos', 'Refrigeração', 'Geladeiras'], 'linha_branca'], [['Eletrodomésticos', 'Ar e Ventilação', 'Ar Condicionado'], 'ar_condicionado'],
    [['Informática', 'Notebooks'], 'pc'], [['Informática', 'Cabos e Hubs USB'], 'acessorios_eletronicos'], [['Joias e Relógios', 'Relógios'], 'relogios'], [['Joias e Relógios', 'Anéis'], 'joias'], [['Eletrônicos, Áudio e Vídeo', 'Televisores'], 'tv_audio'], [['Eletrônicos, Áudio e Vídeo', 'Drones'], 'eletronicos'],
    [['Alimentos e Bebidas', 'Bebidas', 'Cervejas'], 'alcoolicas'], [['Alimentos e Bebidas', 'Mercearia'], 'alimentos'], [['Pet Shop', 'Cães', 'Máquinas de Tosa'], 'pet'], [['Bebês', 'Cadeiras'], 'bebes'], [['Brinquedos e Hobbies'], 'brinquedos'], [['Esportes e Fitness'], 'esportes'], [['Saúde'], 'saude'],
    [['Indústria e Comércio'], 'industria'], [['Agro'], 'jardim'], [['Arte, Papelaria e Armarinho'], 'escritorio'], [['Games'], 'games'], [['Câmeras e Acessórios'], 'camera'], [['Instrumentos Musicais'], 'musicais'], [['Livros, Revistas e Comics'], 'midia'], [['Mais Categorias'], 'outras'], [['Imóveis', 'Casas'], null], [['Serviços'], null], [[''], null], [[], null]];
  for (const [n, k] of casos) { assert.strictEqual(c(...n), k, n.join(' › ')); if (k) assert.ok(A.COMISSAO[k], k); }
  assert.strictEqual(G.categoriaPeloML(null), null);
}
/* 5) A MARGEM — o martelo do dono: R$ 100, custo R$ 30, 800 g, Ferramentas */
const CAT = { ok: true, chave: 'ferramentas', de: 'do anúncio no Mercado Livre', caminho: 'Ferramentas' };
const X = (o) => G.margemNaAmazon(Object.assign({ preco: 100, custo: 30, pesoG: 800, cm3: 3000, aliquota: AL, dia: HOJE, categoria: CAT }, o));
{
  let r = X(); assert.deepStrictEqual([r.mc, r.mc_pct, r.componentes.tarifa, r.componentes.frete, r.componentes.imposto], [30.8, 30.8, 13.5, 15.7, 10], '100 − 30 − (11 + 2,50) − 15,70 − 10');
  assert.deepStrictEqual(r.partes, [{ nome: 'comissão 11%', valor: 11 }, { nome: 'Vantagens 2,5%', valor: 2.5 }]);
  assert.strictEqual(r.aproximado, 'comissão de 11% (Ferramentas e Construção), pela categoria do anúncio no Mercado Livre; com os 2,5% do Amazon Mais Vantagens, que a Amazon liga sozinha (sem ele, sobram mais R$ 2,50)');
  assert.deepStrictEqual([r.full.ok, r.full.mc, r.full.mc_pct, r.full.tarifa, r.full.frete, r.full.imposto, r.full.explica], [true, [32.05], [32.05], 13.5, [14.45], [10], 'tarifa do FBA; fora a armazenagem, R$ 0,23 por peça por mês'], 'no FBA muda só o frete');
  assert.ok(/0,82 kg considerados/.test(r.avisos[0]) && r.avisos[1] === 'no Full (FBA) o lucro seria R$ 32,05, com R$ 14,45 de frete' && r.nao_inclui.includes('Ads') && /^DBA/.test(r.frete_texto));
  assert.deepStrictEqual(r.categoria_amazon, { chave: 'ferramentas', nome: 'Ferramentas e Construção', de: CAT.de, caminho: 'Ferramentas' });
  /* a loja disse o plano dela: a conta usa e não avisa */
  r = X({ vantagensPct: 0 }); assert.deepStrictEqual([r.mc, r.partes.length, /Vantagens/.test(r.aproximado)], [33.3, 1, false]); r = X({ vantagensPct: 1.5 }); assert.deepStrictEqual([r.mc, /Vantagens/.test(r.aproximado)], [31.8, false]);
  /* abaixo de R$ 79 não precisa do peso; abaixo de R$ 40 não tem o Vantagens; prejuízo com o sinal */
  r = X({ preco: 29.9, custo: 20, pesoG: null, cm3: null }); assert.deepStrictEqual([r.ok, r.mc, r.componentes.frete, r.partes.length, r.full.mc, r.full.explica, /peso/.test(r.aproximado)], [true, -0.88, 4.5, 1, [-2.03], 'tarifa do FBA; fora a armazenagem', false]); assert.ok(/lucro seria −R\$ 2,03/.test(r.avisos[1]) && /sem peso/.test(r.avisos[0]));
  /* o que não é certo aparece */
  assert.match(X({ cm3: null }).aproximado, /frete só pelo peso: caixa grande pode subir de faixa$/); assert.match(X({ pesoG: null }).aproximado, /falta o peso no Bling$/); assert.match(X({ pesoG: 23000 }).aproximado, /ajuda da Amazon diz que o DBA não leva/); assert.deepStrictEqual(X({ pesoG: 23000 }).full, { ok: false, falta: ['acima de 22 kg não entra no FBA'] });
  /* sem alguma parcela não há número */
  for (const [o, re] of [[{ pesoG: null, cm3: null }, /peso/], [{ pesoG: 31000 }, /acima de 30 kg/], [{ custo: null }, /^custo$/], [{ aliquota: {} }, /aliquota/], [{ categoria: null }, /categoria do produto/], [{ categoria: { ok: false, motivo: 'x y' } }, /x y$/], [{ categoria: { ok: true, chave: 'z' } }, /comissão da Amazon/], [{ dia: '2026-10-01' }, /comissão da Amazon \(sem_regra/]]) { const f = X(o); assert.ok(f.ok === false && f.mc === undefined && f.full === undefined && re.test(f.falta[0]), JSON.stringify(f)); }
}
/* 6) NA CALCULADORA — a categoria vem do Mercado Livre: a do anúncio, a marcada no cadastro, a prevista pelo nome */
(async () => {
  const montar = (o) => { const ped = [], x = Object.assign({ anuncio: null, caminho: ['Ferramentas', 'Martelos'], prevista: 'MLB9' }, o);
    const pedirML = async (c) => { ped.push(c); if (c === '/users/me') return { corpo: { id: 1, site_id: 'MLB', seller_reputation: { level_id: '5_green' } } };
      if (/items\/search/.test(c)) return x.buscaFalha ? { erro: 'HTTP 500' } : { corpo: { results: x.anuncio ? ['MLB1111111', 'MLB2222222'] : [], paging: { total: x.anuncio ? 2 : 0 } } };
      if (/items\/bulk/.test(c)) return { corpo: x.anuncio.map((b, i) => ({ status_code: 200, body: Object.assign({ id: ['MLB1111111', 'MLB2222222'][i], price: 90, listing_type_id: 'gold_pro', shipping: { logistic_type: 'cross_docking' } }, b) })) };
      if (/domain_discovery/.test(c)) return x.prevista ? { corpo: [{ category_id: x.prevista, category_name: 'N' }] } : { corpo: [] };
      const m = /^\/categories\/(\w+)$/.exec(c); if (m) return x.caminho ? { corpo: { id: m[1], path_from_root: x.caminho.map((name) => ({ id: 'x', name })) } } : { erro: 'HTTP 404' }; throw new Error(c); };
    return { ped, c: MARGEM.criar({ pedirML, agora: () => x.agora || 0 }), x }; };
  const base = { sku: 'A', titulo: 'Martelo', custo: 30, pesoG: 800, cm3: 3000, aliquota: AL, dia: HOJE }, pede = async (m, o) => (await m.c.doProduto(Object.assign({ precos: { amazon: 100 } }, base, o))).canais.amazon;
  let m = montar({ anuncio: [{ status: 'paused', category_id: 'MLB5' }, { status: 'active', category_id: 'MLB7' }] }), r = await pede(m);
  assert.deepStrictEqual([r.preco, r.mc, r.categoria_amazon.de, r.categoria_amazon.caminho, m.ped.filter((q) => /categories/.test(q))], [100, 30.8, 'do anúncio no Mercado Livre', 'Ferramentas › Martelos', ['/categories/MLB7']], 'vale o anúncio ativo');
  const n = m.ped.length; await pede(m, { precos: { amazon: 120 } }); assert.strictEqual(m.ped.length, n, 'a categoria do produto fica guardada: outro preço não pergunta de novo'); m.x.agora = 61 * 60000; await pede(m); assert.ok(m.ped.length > n, 'e é relida depois de uma hora');
  m = montar({}); r = await pede(m, { categoriaML: 'MLB8' }); assert.deepStrictEqual([r.categoria_amazon.de, m.ped.some((q) => /discovery/.test(q)), m.ped.includes('/categories/MLB8')], ['marcada no cadastro do Bling', false, true]);
  r = await pede(m, { categoriaML: 'MLA8' }); assert.strictEqual(r.categoria_amazon.de, 'que o Mercado Livre prevê pelo nome', 'código de outro país não é categoria nossa');
  const falha = async (o, re, e) => { const y = await pede(montar(o), e); assert.ok(y.ok === false && re.test(y.falta[0]), JSON.stringify(y)); };
  await falha({ prevista: null }, /não achou categoria/); await falha({ caminho: null }, /nome da categoria \(HTTP 404\)/); await falha({ caminho: [] }, /sem o caminho/); await falha({ caminho: ['Imóveis'] }, /não sei a comissão da Amazon pra "Imóveis"/); await falha({ buscaFalha: true }, /HTTP 500/);
  await falha({ anuncio: [{ status: 'active', category_id: null }, { status: 'active' }] }, /não mandou a categoria do anúncio/);
  { const y = (await MARGEM.criar({}).doProduto(Object.assign({ precos: { amazon: 100 } }, base))).canais.amazon; assert.ok(!y.ok && /Mercado Livre ligada/.test(y.falta[0])); }
  assert.strictEqual((await pede(montar({}), { amazonVantagens: 0 })).mc, 33.3, 'o plano da ficha da empresa chega na conta');
  /* do lucro pro preço: o menor preço ,90 que serve, com UMA leitura da categoria */
  m = montar({}); const v = (await m.c.precoPelaMargem(Object.assign({ alvo: 25, canais: ['amazon'] }, base))).canais.amazon, em = async (preco) => (await pede(m, { precos: { amazon: preco } })).mc_pct;
  assert.ok(v.ok && v.mc_pct >= 25, JSON.stringify(v)); for (let p = 30.9; p < v.preco_por - 0.01; p++) assert.ok(await em(Math.round(p * 100) / 100) < 25, 'R$ ' + p + ' já servia'); assert.strictEqual(m.ped.filter((q) => /categories/.test(q)).length, 1);
  assert.match((await montar({ prevista: null }).c.precoPelaMargem(Object.assign({ alvo: 25, canais: ['amazon'] }, base))).canais.amazon.falta[0], /não achou categoria/);
  /* a ficha da empresa: ninguém disse o plano ainda */
  const { configCheckout } = require('../lib/checkout/config-empresa'); assert.deepStrictEqual(['girassol', 'good', 'amb'].map((e) => configCheckout(e).amazonVantagens), [null, null, null]);
  console.log('ok — a Amazon na calculadora: comissão por categoria, Vantagens, DBA e FBA célula a célula, a categoria do Mercado Livre, e o que não se sabe aparece (≈) ou não vira número');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
