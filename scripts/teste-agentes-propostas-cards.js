'use strict';
/* 27/12/2026 — AS PROPOSTAS DO MESMO PRODUTO NUM CARD, E O CAMPO DA SUGESTÃO VAZIO, com a tela de produção.
   O dono: "Se os sku produto forem os mesmos, deixa agrupado em cards, fica mais facil visualizar" · "Nao faz vir com um numero ali no campo de numero, parece q ja ta digitado e confunde" */
const assert = require('assert'), fs = require('fs'), path = require('path');
const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1];
const p = (n, sku, estoque, o) => Object.assign({ chave: 'subir_preco|MLB' + n, tipo: 'subir_preco', anuncio: 'MLB' + n, sku, titulo: 'Título <' + n + '>', tipo_anuncio: n % 2 ? 'Clássico' : 'Premium', estoque, nivel: 'atencao', de: 10 + n, para: 12 + n, fazer: 'Subir o preço', motivo: 'porque', depois: [], foto: null, resposta: null }, o);
(async () => {
  const el = {}, ouve = {}, S = { autorizada: true, dia: '2026-12-27', feito_em: '2026-12-27T10:00:00Z', analisados: 6, avisos: [], placar: { sim: 0, nao: 0, outro: 0 }, propostas: [p(1, 'CM6', 98), p(2, 'KIT', 7), p(3, 'cm6', 98), p(4, 'KIT', 9), p(5, null, 3), p(6, null, 4)] };
  const doc = { getElementById: (i) => el[i] || (el[i] = { id: i, value: '', innerHTML: '', focus() {}, addEventListener() {} }), querySelectorAll: () => [], addEventListener: (t, f) => { (ouve[t] = ouve[t] || []).push(f); } };
  const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { lista: vListaP, ver: (x) => { r = x; }, filtro: fProposta };')(doc, { search: '', pathname: '/' }, {}, async () => ({ status: 200, json: async () => ({ ok: false }) }), () => 0, () => {});
  for (let i = 0; i < 6; i++) await new Promise((y) => setImmediate(y)); api.ver({ simulacao: S });
  const cards = () => api.lista().split('<div class="sku">').slice(1), t = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), quais = () => cards().map((c) => [t(/<div class="skut">([\s\S]*?)<\/div>/.exec(c)[1]), [...c.matchAll(/class="lin s"[\s\S]*?&lt;(\d)&gt;/g)].map((m) => +m[1])]);
  /* um card por produto, no lugar do primeiro dele; maiúscula não separa; sem SKU, cada um no seu */
  assert.deepStrictEqual(quais(), [['CM6 estoque 98 2 anúncios', [1, 3]], ['KIT estoque 7 a 9, conforme o anúncio 2 anúncios', [2, 4]], ['Sem SKU estoque 3', [5]], ['Sem SKU estoque 4', [6]]]);
  /* o SKU e o estoque ficam na faixa; na linha, só o estoque que não é igual */
  const [cm6, kit] = cards(), corpo = (c) => c.split('</div>').slice(1).join(''); assert.ok(!/CM6|estoque/i.test(t(corpo(cm6))), t(corpo(cm6))); assert.ok(/estoque 7/.test(corpo(kit)) && /estoque 9/.test(corpo(kit)) && /Clássico/.test(cm6) && /MLB3/.test(cm6));
  /* a busca e o filtro valem dentro do card; nada vira "undefined" */
  api.filtro.busca = 'mlb3'; assert.deepStrictEqual(quais(), [['cm6 estoque 98', [3]]]); api.filtro.busca = 'zzz'; assert.ok(/Nenhuma aqui/.test(api.lista())); api.filtro.busca = ''; assert.ok(!/undefined|NaN|Infinity/.test(api.lista()));
  /* 27/12, "tenta manter o modelinho": uma linha por preço, com o preço dela em destaque e o prejuízo em vermelho. O texto é escapado */
  { const q = S.propostas[0], m = q.motivo; q.perfil = { diz: 'visto e vende' }; q.motivo = 'Hoje, a R$\u00a019,90: lucro de R$\u00a03,78 <i>. No Flex, de R$\u00a0-0,83 a R$\u00a00,97.\nA R$\u00a018,90: lucro de R$\u00a04,24.'; const h = api.lista().replace(/\u00a0/g, ' ');
    assert.ok(h.includes('<b>Visto e vende.</b>\n<b>Hoje, a R$ 19,90</b>: lucro de R$ 3,78 &lt;i&gt;. No Flex, de <span class="ruim">R$ -0,83</span> a R$ 0,97.\n<b>A R$ 18,90</b>: lucro'), h.slice(0, 1500)); q.motivo = m; q.perfil = null; }
  /* o campo do valor abre vazio, sem número de exemplo, no preço e na margem */
  for (const f of ouve.click) f({ target: { closest: () => ({ dataset: { opina: 'outro', chave: S.propostas[0].chave, de: '11', para: '13' } }) } });
  const campo = () => /<input id="sugValor"[^>]*>/.exec(api.lista())[0]; assert.ok(/value=""/.test(campo()) && !/placeholder/.test(campo()), campo());
  for (const f of ouve.change) f({ target: { id: 'sugTipo', value: '%', dataset: {} } }); assert.ok(!/placeholder/.test(campo()) && !el.sugValor.placeholder, campo());
  console.log('ok — as propostas do mesmo produto saem num card só, com o estoque uma vez, e o campo da sugestão abre vazio');
})().catch((e) => { console.error(e); process.exit(1); });
