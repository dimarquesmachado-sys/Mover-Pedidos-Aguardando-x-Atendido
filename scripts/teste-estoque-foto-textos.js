'use strict';
/* 25/12/2026 — os textos do Estoque do dia, na tela de produção. O dono: "Tirar a de hoje. Tirar o q de hoje? … foto é o q? … Madrugada seguinte, q madrugada, q dia? de que
   horas, quando? tá mto incompleto". Nada de "foto" na tela, e todo aviso diz o dia e a hora. */
const assert = require('assert');
const html = require('../lib/checkout/painel/estoque-foto').renderizar({ LOGO: 'x', PREFIXO: '/amb', NOME: 'L' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const R = (x) => Object.assign({ dia: '2026-12-24', em: '2026-12-25T02:46:00Z', valor: 1000, pecas: 10, skus: 3, sem_custo: 1, sem_m3: 2, m3: 1, sem_peso: 3, kg: 0, depositos: [], negativos: { skus: 0 }, wms: null }, x);
async function abre(lista, resumo) {
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false });
  new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)({ getElementById: el, createElement: () => ({}) }, { search: '', pathname: '/amb/estoque-foto' }, { replaceState() {} },
    async (u) => ({ status: 200, ok: true, json: async () => (u.includes('-lista') ? Object.assign({ ok: true, hora: '23h45', hoje: '2026-12-25', rodando: null, ultima_falha: null, fotos: resumo ? [resumo] : [] }, lista) : { ok: true, itens: [], total: 0, resumo }) }), () => 0, () => {});
  await new Promise((k) => setTimeout(k, 20)); return { msg: el('msg').textContent, notas: el('notas').innerHTML.replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').trim().split('\n'), cartoes: el('cartoes').innerHTML.replace(/<[^>]+>/g, ' '), hora: el('hora').textContent, botoes: el('botoes').innerHTML };
}
(async () => {
  const corpo = html.slice(html.indexOf('<body>'), html.indexOf('<script>')).replace(/<[^>]*(?:title|aria-label)="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ');
  assert.ok(!/foto|tirar|📸/i.test(corpo) && /Guardar o estoque de agora/.test(corpo) && /guarda sozinho, toda noite/.test(corpo), corpo);
  /* no horário: só diz quando leu */
  let t = await abre({}, R()); assert.deepStrictEqual([t.notas, t.hora, t.msg], [['Lido no Bling em 24/12/2026 às 23:46'], ', às 23h45', '']);
  assert.ok(/1 SKU sem custo não entra /.test(t.cartoes) && /2 SKUs sem medida não entram/.test(t.cartoes) && /esta empresa não usa o WMS/.test(t.cartoes) && /Negativos 0/.test(t.botoes), t.cartoes);
  /* o caso dele: lido depois da meia-noite, com o dia e a hora dos dois lados */
  t = await abre({}, R({ em: '2026-12-25T03:02:00Z', atrasada: true, depositos: [{ nome: 'Ge<ral', pecas: 10, valor: 1000 }, { nome: 'Full', pecas: 0, valor: 0, negativas: -11 }] }));
  assert.deepStrictEqual([t.notas[0].replace(/\u00a0/g, ' '), t.notas[1]], ['Lido no Bling em 25/12/2026 às 00:02. Por depósito: Ge&lt;ral: 10 peças, R$ 10,00 · Full: 0 peças, R$ 0,00 (fora o saldo negativo de 11)',
    'O estoque de 24/12/2026 devia ter sido lido às 23h45, mas a leitura só saiu em 25/12/2026 às 00:02, já no dia seguinte. O que entrou ou saiu do estoque nesse intervalo já está contado aqui.']);
  /* guardado no botão, antes do fim do dia: o de hoje vai ser trocado; o de um dia que passou, não */
  t = await abre({}, R({ dia: '2026-12-25', em: '2026-12-25T18:10:00Z' })); assert.strictEqual(t.notas[1], 'Este ainda não é o estoque do fim do dia: foi lido em 25/12/2026 às 15:10. Às 23h45 o sistema lê de novo e troca este.');
  t = await abre({}, R({ em: '2026-12-24T18:10:00Z' })); assert.strictEqual(t.notas[1], 'Este não é o estoque do fim do dia: foi lido em 24/12/2026 às 15:10, e a leitura das 23h45 não aconteceu.');
  /* as mensagens de cima */
  for (const [l, r, x] of [[{ rodando: { dia: '2026-12-25' } }, R(), 'Lendo no Bling o estoque de 25/12/2026… leva alguns minutos.'], [{ ultima_falha: { dia: '2026-12-25', erro: 'o Bling não respondeu' } }, R(), 'Não consegui guardar o estoque de 25/12/2026: o Bling não respondeu'], [{}, null, 'Nenhum dia guardado ainda. O primeiro vai ser guardado sozinho, às 23h45.']]) assert.strictEqual((await abre(l, r)).msg, x);
  console.log('✓ teste-estoque-foto-textos: a tela diz o que é, de que dia e hora, e o que o botão faz');
})().catch((e) => { console.error(e); process.exit(1); });
