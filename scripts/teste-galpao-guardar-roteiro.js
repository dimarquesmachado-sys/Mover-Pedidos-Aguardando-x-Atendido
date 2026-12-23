'use strict';
/* scripts/teste-galpao-guardar-roteiro.js — 22/12/2026 — 🧭 O ROTEIRO DE GUARDAR no 🚚 A guardar.
   O dono: "será q já tem uma lógica? pro funcinoário ir guardando sem fazer muito ping pong e andar desnecessariamente no galpão? … o
   roteiro tb seria legal … (ou melhor, 1 botão Mapa, caso o funcionário queira ver onde é). senão fica muita informação na tela do celular".
   Com a tela de PRODUÇÃO (lib/checkout/painel/guardar › renderizar), o script dela rodando numa caixa, e o servidor de mentira:
     A  o botão só existe com o que planejar; o roteiro junta TODAS as notas em aberto: o mesmo produto em duas notas é pedido UMA vez,
        somado; cada pedido evita as posições já dadas; as paradas saem na ORDEM DE ANDAR (a do endereço), cada uma com o 🗺️ Mapa;
     B  o que o plano não deu lugar é dito (as peças que faltam, a parte sem posição, o produto sem plano) — nunca some;
     C  o servidor que não responde: o roteiro para ali, dito, com o que já veio; fechar e abrir monta outro;
     D  guardou alguma coisa: o roteiro avisa que ficou velho, e o 🔄 Refazer monta com o que falta agora;
     E  os avisos do servidor aparecem uma vez. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-roteiro: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((s) => setImmediate(s)); };
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
function montar(estado) {
  const els = {}, pedidos = [];
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  let ouvClique = null;
  const fetch = async (u) => {
    const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], q = new URLSearchParams(c.split('?')[1] || '');
    if (rota === '/guardar-notas') return { ok: true, status: 200, json: async () => estado.lista() };
    if (rota === '/localizacao-guardar-onde') {
      pedidos.push({ sku: q.get('sku'), qtd: Number(q.get('qtd')), encher: q.get('encher'), evitar: q.get('evitar') });
      const r = estado.onde(q.get('sku'), Number(q.get('qtd')));
      if (!r) throw new Error('Failed to fetch');
      return { ok: !r._st, status: r._st || 200, json: async () => r };
    }
    throw new Error('Failed to fetch');
  };
  const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, activeElement: null }, fetch, location: { reload() {} },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console, URLSearchParams };
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  vm.runInContext('abrindoPlanos = true', caixa);   /* (22/12) o 📍 Onde guardar vem aberto sozinho — tem o teste dele (teste-galpao-guardar-plano-aberto.js); aqui só o roteiro pede */
  const clicar = async (dados) => { ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } }); await folga(); };
  return { el, pedidos, clicar, recarregar: async () => { vm.runInContext('carregar()', caixa); await folga(); } };
}
const EM = '2026-12-22T14:03:00.000Z';
const it = (codigo, quantidade, guardado, extra) => Object.assign({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: guardado || 0, guardas: [], onde: [] }, extra || {});
const nota = (id, itens, extra) => Object.assign({ id: String(id), numero: '0827' + id, data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens }, extra || {});
const LISTA = (notas) => ({ ok: true, notas, atualizado_em: EM, atualizando: false, leitura: null });
const sem = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const paradas = (h) => (h.match(/<b class="pos">[^<]+<\/b>/g) || []).map((x) => x.replace(/<[^>]+>/g, ''));

(async () => {
  /* ═══ A ═══ */
  const est = {
    notas: [nota(57, [it('LTJ30', 1, 0, { devolucao: true })]), nota(56, [it('GLOBO12', 1, 0, { devolucao: true }), it('MESA', 30, 0)]), nota(55, [it('GLOBO12', 2, 0, { devolucao: true })]),
      nota(50, [it('JAFOI', 2, 2)], { completa: true }), nota(49, [it('FORA', 5, 0)], { fora: { quem: 'chefe', em: EM } })],
    lista() { return LISTA(this.notas); },
    onde(sku, qtd) {
      if (sku === 'LTJ30') return { ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: ['produto que vende e ainda sem um lugar fixo de separação'] }, reserva: null, solta: { encher: { posicoes: [{ codigo: 'E-01-01-02', zona: 'ouro', pecas: qtd }], falta: 0 }, avisos: [] }, avisos: ['o giro da Girassol não leu'] };
      if (sku === 'GLOBO12') return { ok: true, divisao: { casa: { codigo: 'C-08-01-01', pecas: qtd, soltas: qtd, caixas_abertas: 0 }, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: ['o giro da Girassol não leu'] };
      if (sku === 'MESA') return { ok: true, divisao: { casa: { codigo: 'B-03-01-01', pecas: 10, soltas: 0, caixas_abertas: 1 }, reserva: { caixas: 2, pecas: 20 }, solta: { pecas: 0 }, avisos: [] },
        reserva: { encher: { posicoes: [{ codigo: 'B-03-04-01', zona: 'alto', pecas: 10, caixas: 1 }, { codigo: 'A-12-03-02', zona: 'alto', pecas: 10, caixas: 1 }], falta: 0 }, avisos: [] }, solta: null, avisos: [] };
      return null;
    } };
  let p = montar(est); await folga();
  assert.strictEqual(p.el('rotBt').innerHTML, '<button type="button" data-acao="roteiro" aria-expanded="false">🧭 Guardar tudo (roteiro)</button>', 'o botão, ao lado do mostrador — o nome diz o que faz (o dono, 23/12: "só roteiro não diz mta coisa")');
  assert.strictEqual(p.el('roteiro').innerHTML, '', 'fechado: nada na tela (o celular não enche)');
  assert.strictEqual(p.pedidos.length, 0, 'e nada é pedido antes do toque');
  await p.clicar({ acao: 'roteiro' });
  assert.deepStrictEqual(p.pedidos, [{ sku: 'LTJ30', qtd: 1, encher: '1', evitar: null }, { sku: 'GLOBO12', qtd: 3, encher: '1', evitar: 'E-01-01-02' }, { sku: 'MESA', qtd: 30, encher: '1', evitar: 'E-01-01-02,C-08-01-01' }],
    'um pedido por PRODUTO (o globo das duas notas somado: 1 + 2), cada um evitando as posições já dadas; a nota guardada e a removida fora');
  let h = p.el('roteiro').innerHTML;
  assert.deepStrictEqual(paradas(h), ['A-12-03-02', 'B-03-01-01', 'B-03-04-01', 'C-08-01-01', 'E-01-01-02'], 'as paradas na ordem de andar (a do endereço), não na ordem das notas');
  assert.ok(h.includes('<div class="pl-tit">🧭 Guardar tudo de uma vez <span class="sub">· todas as notas, na ordem de andar · nada fica reservado</span>'), 'o título diz o que o roteiro é');
  assert.ok(h.includes('<span class="rot-n">1.</span><div class="rot-c"><b class="pos">A-12-03-02</b><div class="lin">📦 <b>1 cx (10)</b> × <b>Produto MESA</b> <span class="sub">· SKU MESA · NF 082756</span> <button type="button" class="rot-g" data-acao="rot-guardar" data-k="MESA" data-pos="A-12-03-02">📥 Guardar</button></div></div>' +
    '<a class="rot-m" href="' + marca.PREFIXO + '/localizacao?pos=A-12-03-02" target="_blank" rel="noopener" title="Ver onde fica no mapa do galpão">🗺️ Mapa</a></div>'), 'a parada: o número, a posição, o que vai nela (caixas e peças), o produto, a nota — e o 🗺️ Mapa dela: ' + h.slice(0, 700));
  assert.ok(h.includes('<b class="pos">B-03-01-01</b><div class="lin">🏠 <b>10</b> × <b>Produto MESA</b> <span class="sub">· SKU MESA · NF 082756</span> <span class="sub">· abra 1 caixa</span> <button type="button" class="rot-g" data-acao="rot-guardar" data-k="MESA" data-pos="B-03-01-01">📥 Guardar</button></div>'), 'a casa, com a caixa pra abrir');
  assert.ok(h.includes('<b class="pos">C-08-01-01</b><div class="lin">🏠 <b>3</b> × <b>Produto GLOBO12</b> <span class="sub">· SKU GLOBO12 · NF 082756, 082755</span> <button type="button" class="rot-g" data-acao="rot-guardar" data-k="GLOBO12" data-pos="C-08-01-01">📥 Guardar</button></div>'), 'o produto das duas notas: uma parada só, com as duas notas');
  assert.ok(h.includes('<div class="pl-tot">Total: 5 paradas · 3 produtos</div>') && !h.includes('montando') && !h.includes('Sem lugar no roteiro') && !h.includes('A lista mudou'), 'o total; nada sem lugar; não está velho');
  assert.strictEqual((h.match(/o giro da Girassol não leu/g) || []).length, 1, 'o aviso do servidor, uma vez só');
  assert.ok(h.includes('<div class="pl-av">⚠️ produto que vende e ainda sem um lugar fixo de separação</div>'), 'o aviso do produto');
  assert.strictEqual(p.el('rotBt').innerHTML, '<button type="button" data-acao="roteiro" aria-expanded="true">▴ Fechar roteiro</button>');
  await p.clicar({ acao: 'roteiro' });
  assert.deepStrictEqual([p.el('roteiro').innerHTML, p.pedidos.length], ['', 3], 'o botão fecha, sem pedir nada');

  /* ═══ B — o que não tem lugar é dito ═══ */
  const estB = { lista: () => LISTA([nota(1, [it('PARTE', 50, 0), it('SEMRES', 24, 0), it('NADA', 7, 0), it('MEIO', 2.5, 0), it('CASAPOUCA', 9, 0)])]),
    onde(sku) {
      if (sku === 'PARTE') return { ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 50 }, avisos: [] }, reserva: null, solta: { encher: { posicoes: [{ codigo: 'D-02-01-01', zona: 'ouro', pecas: 30 }], falta: 20 }, avisos: [] }, avisos: [] };
      if (sku === 'SEMRES') return { ok: true, divisao: { casa: null, reserva: { caixas: 2, pecas: 24 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: [] };
      if (sku === 'NADA') return { ok: true, divisao: {}, reserva: null, solta: null, avisos: [] };
      if (sku === 'CASAPOUCA') return { ok: true, divisao: { casa: { codigo: 'D-04-01-01', pecas: 4, soltas: 4, caixas_abertas: 0 }, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: [] };
      return null;
    } };
  p = montar(estB); await folga(); await p.clicar({ acao: 'roteiro' });
  h = p.el('roteiro').innerHTML;
  assert.deepStrictEqual(p.pedidos.map((x) => x.sku), ['PARTE', 'SEMRES', 'NADA', 'CASAPOUCA'], 'a quantidade que não é em peças (2,5) não vai ao servidor');
  assert.deepStrictEqual(paradas(h), ['D-02-01-01', 'D-04-01-01']);
  const t = sem(h.slice(h.indexOf('Sem lugar no roteiro')));
  assert.ok(/Produto PARTE · SKU PARTE · NF 08271 — 20 peças sem lugar certo \(sem medida, ou sem posição livre\)/.test(t), 'as 20 que não couberam: ' + t);
  assert.ok(/Produto SEMRES · SKU SEMRES · NF 08271 — 2 caixas fechadas sem posição sugerida/.test(t), 'a reserva sem posição');
  assert.ok(/Produto NADA · SKU NADA · NF 08271 — sem posição sugerida/.test(t), 'o produto sem plano nenhum');
  assert.ok(/Produto MEIO · SKU MEIO · NF 08271 — a quantidade não é em peças/.test(t), 'o que não se planeja');
  assert.ok(/Produto CASAPOUCA · SKU CASAPOUCA · NF 08271 — 5 peças sem posição sugerida/.test(t), 'a casa levou 4 das 9: as 5 que ninguém pôs são ditas');
  assert.ok(h.includes('Total: 2 paradas · 5 produtos'));

  /* ═══ C — o servidor que não responde ═══ */
  let cai = true;
  const estC = { lista: () => LISTA([nota(1, [it('A', 1, 0), it('B', 1, 0)])]),
    onde(sku) { if (sku === 'B' && cai) return { _st: 502, ok: false, erro: 'sem a resposta da Girassol' }; return { ok: true, divisao: { casa: { codigo: sku + '-01-01-01', pecas: 1, soltas: 1, caixas_abertas: 0 }, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: [] }; } };
  p = montar(estC); await folga(); await p.clicar({ acao: 'roteiro' });
  h = p.el('roteiro').innerHTML;
  assert.ok(h.includes('⚠️ O roteiro parou aqui: sem a resposta da Girassol') && !h.includes('Total:') && !h.includes('montando'), 'parou, dito — sem total (não é o roteiro inteiro)');
  assert.deepStrictEqual(paradas(h), ['A-01-01-01'], 'o que já veio fica');
  cai = false;
  await p.clicar({ acao: 'roteiro' }); await p.clicar({ acao: 'roteiro' });
  h = p.el('roteiro').innerHTML;
  assert.ok(paradas(h).join() === 'A-01-01-01,B-01-01-01' && h.includes('Total: 2 paradas · 2 produtos'), 'fechar e abrir monta outro, inteiro');

  /* ═══ D — guardou alguma coisa: o roteiro ficou velho ═══ */
  const estD = { notas: [nota(1, [it('A', 3, 0), it('B', 1, 0)])], lista() { return LISTA(this.notas); },
    onde(sku, qtd) { return { ok: true, divisao: { casa: { codigo: sku + '-01-01-01', pecas: qtd, soltas: qtd, caixas_abertas: 0 }, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: [] }; } };
  p = montar(estD); await folga(); await p.clicar({ acao: 'roteiro' });
  assert.ok(!p.el('roteiro').innerHTML.includes('A lista mudou'));
  estD.notas = [nota(1, [it('A', 3, 2), it('B', 1, 1)])];   /* guardou 2 do A e o B inteiro */
  await p.recarregar();
  h = p.el('roteiro').innerHTML;
  assert.ok(h.includes('⚠️ A lista mudou depois deste roteiro (alguma coisa foi guardada, ou chegou nota). <button type="button" data-acao="roteiro-refazer">🔄 Refazer</button>'), 'avisa que ficou velho, com o 🔄 Refazer');
  const antes = p.pedidos.length;
  await p.clicar({ acao: 'roteiro-refazer' });
  h = p.el('roteiro').innerHTML;
  assert.deepStrictEqual([p.pedidos.slice(antes), paradas(h), h.includes('A lista mudou'), h.includes('<b>1</b> × <b>Produto A</b>')], [[{ sku: 'A', qtd: 1, encher: '1', evitar: null }], ['A-01-01-01'], false, true], 'refeito: só o que falta agora (1 do A)');
  /* tudo guardado: o botão some com o roteiro fechado; aberto, dá pra fechar */
  estD.notas = [nota(1, [it('A', 3, 3), it('B', 1, 1)], { completa: true })];
  await p.recarregar();
  assert.strictEqual(p.el('rotBt').innerHTML, '<button type="button" data-acao="roteiro" aria-expanded="true">▴ Fechar roteiro</button>', 'aberto: continua dando pra fechar');
  await p.clicar({ acao: 'roteiro' });
  assert.deepStrictEqual([p.el('rotBt').innerHTML, p.el('roteiro').innerHTML], ['', ''], 'nada a guardar: sem botão');
  _fim = true;
  console.log('ok — 🧭 o roteiro de guardar: todas as notas numa lista, o produto pedido uma vez, as paradas na ordem de andar com o 🗺️ Mapa, o sem lugar dito, o servidor que falha, o roteiro velho e o refazer');
})().catch((e) => { console.error(e); process.exit(1); });
