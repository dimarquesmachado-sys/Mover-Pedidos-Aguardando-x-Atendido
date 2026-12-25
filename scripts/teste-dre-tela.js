'use strict';
/* 23/12/2026 — A TELA DO DRE (lib/checkout/painel/dre, D7 de docs/NORTE-DRE.md): o código da tela de produção, com o mês montado por lib/dre-mes
   e lib/dre-resultado de verdade.
     A  as linhas fecham: a soma até cada total é o total, com e sem o previsto; o que está fora da soma é dito;
     B  sem dado nunca vira zero nem variação; o mês em andamento não ganha %; a linha que só o outro mês tem aparece;
     C  a leitura: mês futuro não é pedido, o que já veio não é pedido de novo, a resposta atrasada não entra, os 12 meses um de cada vez e
        nada antes do 1º regime; o que falhou é dito e pode ser pedido de novo;
     D  o texto de fora entra escapado; a chave vai no header. */
const assert = require('assert');
const DM = require('../lib/dre-mes');
const DR = require('../lib/dre-resultado');
const DC = require('../lib/dre-config');
const config = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-09' }], socios: [{ id: 'um', nome: 'Um <b>', ativo: true }] });
const lanc = (extra) => [['aluguel', 100, 'confirmado'], ['aluguel', 50, 'previsto'], ['energia-eletrica', 30, 'previsto'], ['outras-receitas', 20, 'confirmado'], ['motoboy-flex', 900, 'confirmado'], ['retirada-de-lucro', 40, 'previsto', 'um']].concat(extra || [])
  .map(([categoria, v, status, socio], i) => ({ id: 'L' + i, categoria, centavos: v * 100, status, socio: socio || null, descricao: 'd' + i + '<i>', fornecedor: '', vencimento: null, anexos: [] }));
function mesPronto(m, o) {
  o = o || {}; const k = o.k || 1, bom = '2026-12-23T07:00:00Z', prox = m === '2026-12' ? '2027-01-01' : m.slice(0, 5) + String(+m.slice(5) + 1).padStart(2, '0') + '-01';
  const r = DM.montar({ mes: m, hoje: '2026-12-23', regime: { ok: true, regime: 'simples' }, guias: { ok: true, pagas: o.guia ? [{ id: 'g', centavos: o.guia, anexos: 1 }] : [], previstas: 0 },
    vendas: { status: 200, corpo: { ok: true, aliquotas_usadas: { [m]: { valor: 10 } }, totais: { faturamento: 5000 * k, imposto: 500 * k, custo: 1500 * k, frete: 400 * k, margem: 1600 * k, pedidos: 9, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 9, completo: true } } } },
    ml: { status: 200, corpo: { ok: true, periodos_ok: { [m + '-01']: bom, [prox]: bom }, categorias: { ads: 200 * k, credito: -7 } } },
    shopee: { status: 200, corpo: { ok: true, carteira_cobre: o.semShopee ? null : { de: '2026-01-01', ate: '2026-12-22' }, carteira: { sai_do_bolso: 60, custo_por_tipo: { SPM_DEDUCT: 50, FBS_FEE: 10 } } } } });
  r.resultado = o.semLanc ? null : DR.fechar({ margem: r.margem_contribuicao, receita: r.linhas[0].centavos, lancado: { lancamentos: lanc(o.mais) }, config });
  return r;
}
const html = require('../lib/checkout/painel/dre').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'Empresa G' });
const fonte = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
function abrirTela(busca) {
  const els = {}, pedidos = [];
  const el = (id) => els[id] || (els[id] = { id, textContent: '', innerHTML: '', className: '', hidden: false, inert: false, disabled: false, at: {}, setAttribute(k, v) { this.at[k] = v; }, append() {}, after() {} });
  const doc = { getElementById: el, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  const fetch = (u, o) => /dre-lembretes-ler/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, hoje: '2026-12-25', itens: [] }) }) : new Promise((ok, nao) => { const p = { u, chave: o.headers['x-admin-key'], volta: (c, st) => ok({ ok: !st, status: st || 200, json: async () => c }), nao }; pedidos.push(p); });
  const T = new Function('document', 'window', 'location', 'history', 'fetch', fonte + '\nreturn { linhasDoMes, foraDaSoma, variacao, noOutro, acao, tocou, abrir, ver: () => ({ mes, atual, ano, aberto }) };')(doc, {}, { search: busca || '', pathname: '/g/dre' }, { replaceState() {} }, fetch);
  return { T, els, pedidos };
}
const volta = async () => { for (let i = 0; i < 6; i++) await new Promise((k) => setImmediate(k)); };
const inicio = async (t) => { t.pedidos[0].volta({ ok: true, config }); t.pedidos[1].volta({ ok: true, mes: '2026-12', lancamentos: [] }); await volta(); };
const linhaDe = (h, nome) => h.split('<div class="lin').find((x) => x.includes('>' + nome) || x.includes('= ' + nome)) || '';

(async () => {
  const { T } = abrirTela();
  /* ═══ A ═══ */
  for (const [cen, liq] of [['com_previsto', 1340 + 20 - 180 - 40], ['confirmado', 1340 + 20 - 100]]) for (const o of [{}, { guia: 62000 }]) {
    const d = mesPronto('2026-11', o), l = T.linhasDoMes(d, cen); let s = 0;
    for (const x of l) if (x.total) assert.strictEqual(x.v, s, cen + ': a soma até "' + x.nome + '" não é o total'); else s += x.v;
    assert.strictEqual(s, (liq - (o.guia ? 120 : 0)) * 100, cen);
    assert.ok(l[l.length - 1].fim && l.filter((x) => x.total).length === 4 && !l.some((x) => /Motoboy/.test(x.nome)));
  }
  assert.deepStrictEqual(T.linhasDoMes(mesPronto('2026-11'), 'com_previsto').filter((x) => x.previsto).map((x) => x.id), ['despesa:aluguel', 'despesa:energia-eletrica', 'retirada:um']);
  assert.ok(!T.linhasDoMes(mesPronto('2026-11'), 'confirmado').some((x) => x.id === 'despesa:energia-eletrica' || x.previsto), 'só o confirmado: o previsto some');
  { const f = T.foraDaSoma(mesPronto('2026-11', { guia: 62000 })); assert.ok(/trocado pela guia/.test(f[0].nome) && f[0].v === 50000 && /120,00 maior/.test(f[0].porque) && f.some((x) => x.nome === 'Motoboy (Flex)' && /sem dado/.test(x.porque)) && f.some((x) => /devolvidas/.test(x.nome))); }

  /* ═══ B ═══ */
  assert.deepStrictEqual([T.variacao(120, 100, true), T.variacao(-50, -100, true), T.variacao(100, 100, true), T.variacao(120, 100, false), T.variacao(null, 100, true), T.variacao(100, null, true), T.variacao(100, 0, true), T.variacao(100, -50, true), T.variacao(1e6, 1, true)], ['+20%', '-50%', '0%', '', '', '', '', '', '']);
  { const l = T.linhasDoMes(mesPronto('2026-11', { semShopee: true }), 'com_previsto'), v = (id) => l.find((x) => x.id === id).v;
    assert.deepStrictEqual([v('shopee'), v('margem'), v('lucro_operacional'), v('lucro_liquido'), v('despesa:aluguel')], [null, null, null, null, -15000]);
    const n = T.linhasDoMes(mesPronto('2026-10'), 'com_previsto');
    assert.deepStrictEqual([T.noOutro(n.find((x) => x.id === 'shopee_ads'), l), T.noOutro(l.find((x) => x.id === 'shopee'), n), T.noOutro({ id: 'despesa:iptu' }, n)], [null, -6000, 0], 'a fonte não lida é sem dado; a carteira aberta em linhas é a soma; a despesa que não teve é zero');
    const s = T.linhasDoMes(mesPronto('2026-11', { semLanc: true }), 'confirmado'); assert.deepStrictEqual(s.slice(-2).map((x) => x.v), [null, null], 'sem ler os lançamentos não há lucro'); }

  /* Codex #1627: a Shopee sem dado num mês e aberta no outro não conta duas vezes; os lançamentos não lidos não viram "não teve" */
  { const t = abrirTela(); await inicio(t); t.pedidos[2].volta(mesPronto('2026-12', { semShopee: true })); await volta(); t.pedidos[3].volta(mesPronto('2026-11')); await volta(); const h = t.els.cascata.innerHTML;
    assert.ok(/60,00/.test(linhaDe(h, 'Débitos da carteira')) && !/Publicidade da Shopee|Full da Shopee/.test(h), 'uma linha só pra carteira');
    const l = T.linhasDoMes(mesPronto('2026-11', { semLanc: true }), 'com_previsto'), n = T.linhasDoMes(mesPronto('2026-10'), 'com_previsto'); for (const id of ['despesa:aluguel', 'receita:outras-receitas', 'retirada:um']) assert.strictEqual(T.noOutro(n.find((x) => x.id === id), l), null, id);
    const u = abrirTela(); await inicio(u); u.pedidos[2].volta(mesPronto('2026-12', { semLanc: true })); await volta(); u.pedidos[3].volta(mesPronto('2026-11')); await volta(); const a = linhaDe(u.els.cascata.innerHTML, 'Aluguel'); assert.ok(/sem dado/.test(a) && /150,00/.test(a) && !/—/.test(a), a); }

  /* ═══ C ═══ */
  let t = abrirTela('?k=segredo'); assert.deepStrictEqual(t.pedidos.map((p) => [p.u, p.chave]), [['/g/dre-config-ler', 'segredo'], ['/g/dre-lancamentos-ler', 'segredo']]);
  await inicio(t); const so = () => t.pedidos.slice(2).map((p) => p.u.split('=')[1]);
  assert.deepStrictEqual(so(), ['2026-12'], 'primeiro o mês, depois o anterior'); assert.ok(t.els.depois.disabled);
  t.T.acao('depois'); assert.strictEqual(t.T.ver().mes, '2026-12', 'mês futuro, não');
  t.pedidos[2].volta(mesPronto('2026-12')); await volta(); assert.deepStrictEqual(so(), ['2026-12', '2026-11']); assert.ok(t.els['vista-mes'].hidden === false && /= Lucro líquido/.test(t.els.cascata.innerHTML), 'o mês já aparece sem esperar o anterior');
  t.pedidos[3].volta(mesPronto('2026-11', { k: 2, mais: [['iptu', 9, 'confirmado']] })); await volta();
  { const h = t.els.cascata.innerHTML; assert.ok(/10\.000,00/.test(linhaDe(h, 'Receita bruta')) && !/%<\/span><\/div>$/.test(linhaDe(h, 'Receita bruta')) && !/-50%/.test(h), 'mês em andamento: o anterior aparece, sem variação'); assert.ok(/—/.test(linhaDe(h, 'IPTU')) && /9,00/.test(linhaDe(h, 'IPTU')), 'a despesa que só o anterior teve aparece'); assert.ok(!h.includes('<b>,') && h.includes('Um &lt;b&gt;'), 'nome do sócio escapado'); }
  t.T.acao('antes'); await volta(); assert.deepStrictEqual(so(), ['2026-12', '2026-11', '2026-10'], 'novembro já tinha vindo');
  t.T.acao('antes'); await volta(); t.pedidos[4].volta(mesPronto('2026-10')); await volta(); assert.ok(/out\/2026/.test(t.els.cascata.innerHTML) && t.T.ver().mes === '2026-10');
  assert.deepStrictEqual(so(), ['2026-12', '2026-11', '2026-10', '2026-09']);
  t.T.acao('antes'); t.T.acao('antes'); await volta();   /* foi pra agosto antes de setembro chegar */
  t.pedidos[5].volta(mesPronto('2026-09')); await volta(); assert.ok(!t.els.cascata.innerHTML.includes('<span></span><span>set/2026') && t.els['vista-mes'].inert, 'a resposta atrasada não entra na tela do outro mês, e a velha fica parada');
  t.pedidos[6].volta({ ok: false, erro: 'caiu <x>' }, 500); await volta(); assert.ok(/Não carregou ago\/2026: caiu/.test(t.els.msg.textContent) && t.els['vista-mes'].hidden);
  t.T.acao('previsto'); await volta(); assert.strictEqual(so().filter((x) => x === '2026-08').length, 2, 'o que falhou é pedido de novo'); assert.strictEqual(t.els.previsto.at['aria-pressed'], 'false');
  /* os 12 meses */
  t = abrirTela(); await inicio(t); t.pedidos[2].volta(mesPronto('2026-12')); await volta(); t.pedidos[3].volta(mesPronto('2026-11')); await volta();
  t.T.acao('ano'); await volta(); assert.deepStrictEqual(so(), ['2026-12', '2026-11', '2026-10'], 'um de cada vez, sem repetir'); assert.ok(/na fila/.test(t.els['vista-ano'].innerHTML));
  t.pedidos[4].volta(mesPronto('2026-10', { semShopee: true })); await volta(); assert.deepStrictEqual(so().slice(3), ['2026-09']); t.pedidos[5].volta({ ok: false, erro: 'x' }, 500); await volta();
  assert.strictEqual(so().length, 4, 'antes do 1º regime nem pede');
  { const h = t.els['vista-ano'].innerHTML; assert.strictEqual((h.match(/antes do 1º regime/g) || []).length, 8); assert.ok(/não carregou: x/.test(h) && /Somados: 2 meses/.test(h) && />10\.000</.test(h.slice(h.indexOf('Soma</span>'))), 'a soma leva só os meses que fecham: ' + h.slice(h.indexOf('Soma'), h.indexOf('Soma') + 200)); }
  t.T.tocou({ dataset: { mes: '2026-11' } }); await volta(); assert.ok(!t.T.ver().ano && t.T.ver().mes === '2026-11');
  /* os lançamentos da linha */
  t.T.abrir('despesa', 'aluguel'); await volta(); const p = t.pedidos[t.pedidos.length - 1]; assert.strictEqual(p.u, '/g/dre-lancamentos-ler?mes=2026-11');
  p.volta({ ok: true, mes: '2026-11', lancamentos: lanc(), categorias: config.categorias, socios: config.socios }); await volta();
  { const h = t.els.lado.innerHTML; assert.ok((h.match(/class="det"/g) || []).length === 3 && h.includes('d0&lt;i&gt;') && /previsto/.test(h) && h.includes('/g/dre-lancamentos?mes=2026-11'), h); }
  console.log('ok — a tela do DRE: a cascata fecha, sem dado não vira zero nem variação, um mês de cada vez e a resposta atrasada não entra');
})().catch((e) => { console.error(e); process.exit(1); });
