'use strict';
/* scripts/teste-galpao-guardar-plano-aberto.js — 22/12/2026 — O 📍 ONDE GUARDAR JÁ VEM ABERTO no 🚚 A guardar.
   O dono, com o print da tela: "faz o botão ONDE GUARDAR já vir explodido, pq o funcionário VAI ter q clicar lá, não é um opcional, ele
   sempre vai clicar. então facilita, faz vir aberto".
   Com a tela de PRODUÇÃO (lib/checkout/painel/guardar › renderizar), o script dela rodando numa caixa, e o servidor de mentira:
     A  cada nota aberta com o que planejar ganha o plano SEM toque, uma nota por vez (a 2ª só é pedida depois de a 1ª terminar);
     B  a nota guardada, a removida e a sem SKU não pedem nada;
     C  a pessoa fechou o plano no botão: fica fechado (a lista que se atualiza sozinha não monta de novo); tocar abre de novo;
     D  a nota fechada (▴ Fechar) não pede; ao abrir, o plano vem;
     E  a lista atualizada não pede de novo o plano que já veio; a nota NOVA que chegou ganha o dela;
     F  o servidor que falha numa nota não segura as outras. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-plano-aberto: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((s) => setImmediate(s)); };
const EM = '2026-12-22T14:03:00.000Z';
const it = (codigo, quantidade, guardado) => ({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: guardado || 0, guardas: [], onde: [] });
const nota = (id, itens, extra) => Object.assign({ id: String(id), numero: '0' + id, data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens }, extra || {});
const plano = (sku, qtd) => ({ ok: true, sku, qtd, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: [] }, reserva: null,
  solta: { encher: { posicoes: [{ codigo: 'A-06-01-01', zona: 'embaixo', pecas: qtd }], falta: 0 }, avisos: [] }, avisos: [] });

for (const emp of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
  const marca = require(path.join(raiz, emp, 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  assert.ok(bloco.includes('abrirPlanosSozinho();   /* (22/12: o 📍 Onde guardar já vem aberto) */'), emp + ': a tela desta empresa é a mesma peça');
}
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
      pedidos.push(q.get('sku') + '×' + q.get('qtd'));
      const r = await estado.onde(q.get('sku'), Number(q.get('qtd')));
      if (!r) throw new Error('Failed to fetch');
      return { ok: true, status: 200, json: async () => r };
    }
    throw new Error('Failed to fetch');
  };
  const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, activeElement: null }, fetch, location: { reload() {} },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console, URLSearchParams };
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  const clicar = async (dados) => { ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } }); await folga(); };
  const h = () => el('notas').innerHTML;
  return { h, pedidos, clicar, recarregar: async () => { vm.runInContext('carregar()', caixa); await folga(); },
    aberto: (id) => h().includes('data-acao="plano" data-id="' + id + '" aria-expanded="true"'), planos: () => (h().match(/<div class="plano">/g) || []).length };
}

(async () => {
  /* ═══ A e B ═══ */
  let notas = [nota(54, [it('LTJ40', 2)]), nota(44, [it('KJDD', 1), it('OUTRO', 3, 1)]), nota(13, [it('X', 2, 2)], { completa: true }), nota(14, [it('Y', 5)], { fora: { quem: 'chefe', em: EM } }), nota(15, [it(null, 1)])];
  const soltar = []; let segurar = true;
  let est = { lista: () => ({ ok: true, notas, atualizado_em: EM, atualizando: false, leitura: null }), onde: (sku, qtd) => (segurar ? new Promise((ok) => soltar.push(() => ok(plano(sku, qtd)))) : plano(sku, qtd)) };
  let p = montar(est); await folga();
  assert.deepStrictEqual(p.pedidos, ['LTJ40×2'], 'A — sem toque nenhum, o plano da 1ª nota já foi pedido; a 2ª espera a 1ª (uma por vez)');
  assert.ok(p.aberto('54') && p.h().includes('📍 Onde guardar os produtos da NF 054') && p.h().includes('montando o plano…') && !p.aberto('44'), 'a 1ª já aparece aberta, montando');
  soltar.shift()(); await folga();
  assert.deepStrictEqual(p.pedidos, ['LTJ40×2', 'KJDD×1'], 'terminou a 1ª: a 2ª começa');
  soltar.shift()(); await folga(); soltar.shift()(); await folga();
  assert.deepStrictEqual(p.pedidos, ['LTJ40×2', 'KJDD×1', 'OUTRO×2'], 'cada produto da nota, com o que falta dele');
  assert.ok(p.aberto('54') && p.aberto('44') && p.planos() === 2 && p.h().includes('<b>2 soltas</b> → <b class="nw">A-06-01-01</b> 2'), 'os dois planos na tela, com a posição do servidor (o print do dono)');
  assert.ok(!p.h().includes('data-acao="plano" data-id="13"') && !p.h().includes('data-acao="plano" data-id="14"') && !p.h().includes('data-acao="plano" data-id="15"'), 'B — guardada, removida e sem SKU: sem plano e sem pedido');
  segurar = false;

  /* ═══ C ═══ */
  await p.clicar({ acao: 'plano', id: '54' });
  assert.ok(!p.aberto('54') && p.planos() === 1, 'C — o botão fecha');
  await p.recarregar(); await p.recarregar();
  assert.deepStrictEqual([p.aberto('54'), p.pedidos.length], [false, 3], 'a lista atualizou duas vezes: o que a pessoa fechou segue fechado, e nada é pedido de novo');
  await p.clicar({ acao: 'plano', id: '54' });
  assert.deepStrictEqual([p.aberto('54'), p.pedidos.slice(3)], [true, ['LTJ40×2']], 'tocar abre de novo (monta com a contagem de agora)');

  /* ═══ D ═══ */
  notas = [nota(81, [it('C1', 4)]), nota(82, [it('D1', 6)])];
  const s2 = []; p = montar({ lista: est.lista, onde: (sku, qtd) => new Promise((ok) => s2.push(() => ok(plano(sku, qtd)))) }); await folga();
  assert.deepStrictEqual(p.pedidos, ['C1×4']);
  await p.clicar({ acao: 'ver', id: '82' });   /* ▴ Fechar a nota 82 enquanto a 81 monta */
  s2.shift()(); await folga();
  assert.deepStrictEqual(p.pedidos, ['C1×4'], 'D — a nota FECHADA não pede o plano');
  await p.clicar({ acao: 'ver', id: '82' });   /* abriu a nota */
  assert.deepStrictEqual(p.pedidos, ['C1×4', 'D1×6'], 'abriu a nota: o plano dela vem');
  s2.shift()(); await folga();
  assert.ok(p.aberto('81') && p.aberto('82'));

  /* (o Codex, #1474) com a 1ª ainda montando, a pessoa ABRE e FECHA o plano da 2ª no botão: quando a 1ª termina, a fila não reabre a 2ª */
  notas = [nota(85, [it('G1', 4)]), nota(86, [it('H1', 6)])];
  const s3 = []; p = montar({ lista: est.lista, onde: (sku, qtd) => new Promise((ok) => s3.push(() => ok(plano(sku, qtd)))) }); await folga();
  await p.clicar({ acao: 'plano', id: '86' });   /* abriu no botão (pede o H1) */
  assert.deepStrictEqual(p.pedidos, ['G1×4', 'H1×6']);
  await p.clicar({ acao: 'plano', id: '86' });   /* e fechou */
  s3.shift()(); await folga(); s3.shift()(); await folga();
  assert.deepStrictEqual([p.pedidos, p.aberto('86'), p.aberto('85')], [['G1×4', 'H1×6'], false, true], 'o plano que a pessoa fechou no botão, no meio da fila, fica fechado e não é pedido de novo');
  /* e o que a pessoa abriu no botão antes da vez dele não é fechado nem pedido duas vezes pela fila */
  notas = [nota(87, [it('I1', 4)]), nota(88, [it('J1', 6)])];
  const s4 = []; p = montar({ lista: est.lista, onde: (sku, qtd) => new Promise((ok) => s4.push(() => ok(plano(sku, qtd)))) }); await folga();
  await p.clicar({ acao: 'plano', id: '88' });
  while (s4.length) { s4.shift()(); await folga(); }
  assert.deepStrictEqual([p.pedidos, p.aberto('87'), p.aberto('88')], [['I1×4', 'J1×6'], true, true], 'aberto no botão antes da vez: segue aberto, pedido uma vez só');

  /* ═══ E ═══ */
  notas = [nota(91, [it('E1', 1)])];
  p = montar(est); await folga();
  assert.deepStrictEqual(p.pedidos, ['E1×1']);
  await p.recarregar();
  assert.deepStrictEqual([p.pedidos, p.aberto('91')], [['E1×1'], true], 'E — a lista atualizada não pede de novo e o plano segue aberto');
  notas = [nota(92, [it('F1', 3)]), nota(91, [it('E1', 1)])];
  await p.recarregar();
  assert.deepStrictEqual([p.pedidos, p.aberto('92'), p.aberto('91')], [['E1×1', 'F1×3'], true, true], 'a nota NOVA que chegou ganha o plano dela (só ela é pedida)');

  /* ═══ F ═══ */
  notas = [nota(95, [it('RUIM', 1)]), nota(96, [it('BOM', 2)])];
  p = montar({ lista: est.lista, onde: (sku, qtd) => (sku === 'RUIM' ? null : plano(sku, qtd)) }); await folga();
  assert.deepStrictEqual(p.pedidos, ['RUIM×1', 'BOM×2'], 'F — a nota que falhou não segura a seguinte');
  assert.ok(p.h().includes('⚠️ O plano parou aqui:') && p.aberto('96') && p.h().includes('📍 Onde guardar os produtos da NF 096'), 'a falha é dita na nota dela; a outra vem inteira');
  await p.recarregar();
  assert.strictEqual(p.pedidos.length, 2, 'e a lista atualizada não fica tentando de novo sozinha (o botão refaz)');

  _fim = true;
  console.log('ok — 📍 Onde guardar já vem aberto: cada nota aberta ganha o plano sem toque, uma por vez; o que a pessoa fechou fica fechado; a nota fechada só pede ao abrir; a lista atualizada não repete');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
