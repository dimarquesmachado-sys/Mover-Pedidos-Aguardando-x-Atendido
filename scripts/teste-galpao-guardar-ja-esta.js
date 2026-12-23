'use strict';
/* scripts/teste-galpao-guardar-ja-esta.js — 23/12/2026 — POR QUE NÃO FOI PRA ONDE O PRODUTO JÁ ESTÁ, no 📍 Onde guardar do 🚚 A guardar.
   O dono, com o KJDD-E-187 que já estava em D-18-01-02 (164) e foi sugerido em B-08-01-01: "o aonde guardar, sempre deve procurar guardar
   onde já tenha o produto no estoque. agrupando os SKUs juntos. Isso q tem q priorizar".
   A conta (lib/galpao-guardar-onde › lugares › `onde_esta`) está em scripts/teste-galpao-guardar-onde.js. Aqui, a TELA de produção
   (lib/checkout/painel/guardar › renderizar) rodando numa caixa, com o servidor de mentira:
     A  a posição em que o produto está e não serviu é dita no plano dele: a posição, quantas tem lá e o porquê (o do servidor);
     B  sem `onde_esta`, nada aparece (o plano de sempre);
     C  com caixas E soltas, cada linha diz de qual parte fala;
     D  até 3 linhas; o resto, contado;
     E  linha torta do servidor não é mostrada; o texto do servidor não vira HTML. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-ja-esta: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 40; i++) await new Promise((s) => setImmediate(s)); };
const EM = '2026-12-23T13:04:00.000Z';
const it = (codigo, quantidade) => ({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: 0, guardas: [], onde: [] });
const nota = (id, itens) => ({ id: String(id), numero: '0' + id, data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens });

for (const emp of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
  const marca = require(path.join(raiz, emp, 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  assert.ok(HTML.includes('function jaEstaHtml(r){') && HTML.includes('+ jaEstaHtml(r) +'), emp + ': a tela desta empresa é a mesma peça');
}
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
async function tela(notas, resposta) {
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const fetch = async (u) => {
    const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], q = new URLSearchParams(c.split('?')[1] || '');
    if (rota === '/guardar-notas') return { ok: true, status: 200, json: async () => ({ ok: true, notas, atualizado_em: EM, atualizando: false, leitura: null }) };
    if (rota === '/localizacao-guardar-onde') return { ok: true, status: 200, json: async () => resposta(q.get('sku'), Number(q.get('qtd'))) };
    throw new Error('Failed to fetch');
  };
  const caixa = { document: { getElementById: el, addEventListener() {}, activeElement: null, hidden: false }, fetch, location: { reload() {} },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console, URLSearchParams };
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  await folga();
  return el('notas').innerHTML;
}
const ja = (h) => (h.match(/<div class="pl-ja">.*?<\/div>/g) || []);
const soSolta = (qtd, onde_esta) => ({ ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: [] }, reserva: null,
  solta: Object.assign({ sugestoes: [], encher: { posicoes: [{ codigo: 'B-08-01-01', zona: 'ouro', pecas: qtd }], falta: 0 }, avisos: [] }, onde_esta ? { onde_esta } : {}), avisos: [] });

(async () => {
  /* ═══ A — o caso do dono ═══ */
  const CAIXA = 'lá ele está em 📦 caixa fechada: a peça solta junto apagaria a marca das caixas';
  let h = await tela([nota(44, [it('KJDD-E-187', 1)])], (sku, qtd) => soSolta(qtd, [{ codigo: 'D-18-01-02', qtd: 164, motivo: CAIXA }]));
  assert.deepStrictEqual(ja(h), ['<div class="pl-ja">📍 Já está em <b class="nw">D-18-01-02</b> (164), mas ' + CAIXA + '</div>'], 'A — a posição, quantas tem lá e o porquê do servidor');
  assert.ok(h.includes('<b>1 solta</b> → <b class="nw">B-08-01-01</b> 1</div><div class="pl-ja">'), 'logo abaixo de pra onde vai, dentro do produto dele');
  /* ═══ B ═══ */
  h = await tela([nota(44, [it('KJDD-E-187', 1)])], (sku, qtd) => soSolta(qtd));
  assert.ok(ja(h).length === 0 && h.includes('<b class="nw">B-08-01-01</b>'), 'B — sem onde_esta, o plano de sempre');
  h = await tela([nota(44, [it('KJDD-E-187', 1)])], (sku, qtd) => soSolta(qtd, []));
  assert.strictEqual(ja(h).length, 0, 'lista vazia: nada');
  /* ═══ C — caixas e soltas ═══ */
  h = await tela([nota(45, [it('LUM', 25)])], () => ({ ok: true, divisao: { casa: null, reserva: { caixas: 2, pecas: 20 }, solta: { pecas: 5 }, avisos: [] },
    reserva: { sugestoes: [], encher: { posicoes: [{ codigo: 'A-01-03-01', zona: 'empilhadeira', pecas: 20, caixas: 2 }], falta: 0 }, avisos: [], onde_esta: [{ codigo: 'B-02-01-01', qtd: 7, motivo: 'fica embaixo: a caixa fechada de reserva vai pro alto' }] },
    solta: { sugestoes: [], encher: { posicoes: [{ codigo: 'B-02-01-01', zona: 'ouro', pecas: 5 }], falta: 0 }, avisos: [], onde_esta: [{ codigo: 'A-01-03-01', motivo: 'fica no alto (🔴): peça solta só vai onde a separação pega sem escada' }] }, avisos: [] }));
  assert.deepStrictEqual(ja(h), ['<div class="pl-ja">📍 📦 Já está em <b class="nw">B-02-01-01</b> (7), mas fica embaixo: a caixa fechada de reserva vai pro alto</div>',
    '<div class="pl-ja">📍 🧩 Já está em <b class="nw">A-01-03-01</b>, mas fica no alto (🔴): peça solta só vai onde a separação pega sem escada</div>'], 'C — com as duas partes, cada linha diz de qual fala; sem a quantidade, sem parênteses');
  /* ═══ D — até 3 ═══ */
  const varias = (n) => Array.from({ length: n }, (_, i) => ({ codigo: 'C-0' + (i + 1) + '-01-01', qtd: i + 1, motivo: 'pela medida, não cabe mais nenhuma peça lá' }));
  h = await tela([nota(46, [it('P', 1)])], (sku, qtd) => soSolta(qtd, varias(5)));
  assert.deepStrictEqual([ja(h).length, ja(h)[2].includes('C-03-01-01'), ja(h)[3]], [4, true, '<div class="pl-ja">… e em mais 2 posições que também não servem</div>'], 'D — 3 linhas e o resto contado');
  h = await tela([nota(46, [it('P', 1)])], (sku, qtd) => soSolta(qtd, varias(4)));
  assert.strictEqual(ja(h)[3], '<div class="pl-ja">… e em mais 1 posição que também não serve</div>');
  h = await tela([nota(46, [it('P', 1)])], (sku, qtd) => soSolta(qtd, varias(3)));
  assert.strictEqual(ja(h).length, 3, 'exatamente 3: sem a linha do resto');
  /* ═══ E — torto e HTML ═══ */
  h = await tela([nota(47, [it('P', 1)])], (sku, qtd) => soSolta(qtd, [null, { codigo: '', motivo: 'x' }, { codigo: 'C-01-01-01' }, { codigo: 'C-02-01-01', motivo: '' }, { codigo: 'C-03-01-01', qtd: 'muitas', motivo: '<b>oi</b>' }]));
  assert.deepStrictEqual(ja(h), ['<div class="pl-ja">📍 Já está em <b class="nw">C-03-01-01</b>, mas &lt;b&gt;oi&lt;/b&gt;</div>'], 'E — a linha sem posição ou sem porquê não aparece; o texto do servidor é texto');
  h = await tela([nota(47, [it('P', 1)])], (sku, qtd) => soSolta(qtd, { codigo: 'C-01-01-01', motivo: 'x' }));
  assert.ok(ja(h).length === 0 && h.includes('<b class="nw">B-08-01-01</b>'), 'o que não é lista: nada — e o plano continua na tela');

  _fim = true;
  console.log('ok — 📍 por que não foi pra onde o produto já está: a posição, quantas tem lá e o porquê do servidor, por parte, até 3 linhas, sem HTML do servidor');
})().catch((e) => { console.error('✗ teste-galpao-guardar-ja-esta:', e && e.stack || e); process.exit(1); });
