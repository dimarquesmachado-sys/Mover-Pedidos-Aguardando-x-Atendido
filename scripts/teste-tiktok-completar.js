'use strict';
/* 28/12/2026 — A TARIFA DO TIKTOK NO HISTÓRICO (lib/tiktok-completar), auditoria do Codex: A098 (sem o imposto, a margem não é número), A099 (só conta o
   que o banco confirmou) e A100 (dois itens do mesmo pedido na virada de página). Um banco de mentira que ordena, corta e grava como o de verdade.
   Roda com: node scripts/teste-tiktok-completar.js */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { completarTarifas } = require('../lib/tiktok-completar');
const HOJE = new Date().toISOString().slice(0, 10); let _id = 1;
const L = (loja, o) => Object.assign({ id: _id++, numero_pedido: 'B' + loja, numero_loja: loja, canal: 'tiktok', data_venda: HOJE, valor_nota: 100, valor_produto: 100, custo: 40, comissao: 12, frete_vendedor: 0, imposto: 10, margem: 38, comissao_fonte: 'estimado', frete_fonte: 'real' }, o);
/* op.falhaPatch(id) → o banco recusa; op.some(id) → grava zero linhas; op.antesDe(metodo, caminho, hist) → outro mexe no meio; op.get(caminho) → resposta trocada */
function banco(hist, op = {}) {
  const b = { hist, patches: [], gets: 0 };
  b.req = async (emp, metodo, caminho, corpo) => {
    assert.strictEqual(emp, 'amb'); if (op.antesDe) op.antesDe(metodo, caminho, b);
    const q = Object.fromEntries(caminho.split('?')[1].split('&').map((p) => [p.slice(0, p.indexOf('=')), decodeURIComponent(p.slice(p.indexOf('=') + 1))]));
    if (metodo === 'PATCH') { const id = Number(q.id.slice(3)); b.patches.push(id); if (op.falhaPatch && op.falhaPatch(id, b)) return { ok: false, status: 503, body: '' }; const l = op.some && op.some(id) ? null : b.hist.find((x) => x.id === id); if (l) Object.assign(l, JSON.parse(JSON.stringify(corpo))); return { ok: true, status: 200, body: JSON.stringify(l ? [{ id }] : []) }; }
    b.gets++; if (op.get) { const r = op.get(caminho, b); if (r) return r; }
    assert.ok(q.canal === 'eq.tiktok' && q.empresa === 'eq.amb' && /^gte\./.test(q.data_venda), caminho);
    let r = b.hist.filter((l) => l.canal === 'tiktok' && l.data_venda >= q.data_venda.slice(4));
    if (q.numero_loja) r = r.filter((l) => q.numero_loja.replace(/^in\.\(|\)$/g, '').split(',').includes('"' + l.numero_loja + '"'));
    if (q.id) r = r.filter((l) => l.id > Number(q.id.slice(3)));
    /* a ordem que não desempata volta diferente a cada consulta — como o banco pode fazer */
    r = r.slice().sort((x, y) => (q.order === 'id.asc' ? x.id - y.id : (x.numero_loja < y.numero_loja ? -1 : x.numero_loja > y.numero_loja ? 1 : (b.gets % 2 ? x.id - y.id : y.id - x.id))));
    r = r.slice(Number(q.offset) || 0).slice(0, Number(q.limit));
    return { ok: true, status: 200, body: JSON.stringify(q.select === 'id' ? r.map((l) => ({ id: l.id })) : r) };
  };
  return b;
}
const roda = (b, fin, o) => completarTarifas({ empresa: 'amb', supaReq: b.req, lerFinanceiro: () => fin }, 45, o);
const ver = (b) => b.hist.map((l) => [l.comissao, l.frete_vendedor, l.margem]);

(async () => {
  /* ═══ A098 ═══ produto 100, custo 40, comissão 15, frete 2 */
  const F = { V1: { tarifa: 15, frete_liquido: -2 } };
  for (const [o, margem, porque] of [[{}, 33, 'com o imposto de R$ 10'], [{ imposto: null }, null, 'sem o imposto'], [{ imposto: 0 }, null, 'zero numa venda de R$ 100 não é imposto'], [{ imposto: null, margem: null }, null, 'sem o imposto, e já sem margem'],
    [{ imposto: 0, valor_nota: null }, null, 'nem com a nota ausente'], [{ custo: null, margem: 60 }, null, 'sem o custo'], [{ custo: 'x' }, null, 'o custo ilegível não é zero'], [{ valor_produto: null }, null, 'sem o valor do produto']]) {
    const b = banco([L('V1', o)]), r = await roda(b, F); assert.deepStrictEqual([ver(b), r.pedidos_corrigidos, r.falhas], [[[15, 2, margem]], 1, 0], 'A098: ' + porque); assert.deepStrictEqual([b.hist[0].comissao_fonte, b.hist[0].frete_fonte], ['real', 'real']);
    const p = b.patches.length, r2 = await roda(b, F); assert.deepStrictEqual([b.patches.length, r2.ja_estavam_certos, r2.linhas_atualizadas], [p, 1, 0], 'de novo: nada a fazer — ' + porque);
  }
  { const b = banco([L('V1', { valor_nota: 0.1, valor_produto: 0.1, custo: 0.05, imposto: 0, comissao: 12 }), L('V1')]); await roda(b, F); assert.ok(b.hist[0].margem != null && b.hist[1].margem != null, 'a linha de centavos: o imposto dela arredonda pra zero mesmo'); }
  { const b = banco([L('V1', { comissao: 15, frete_vendedor: 2, imposto: null, margem: 43, comissao_fonte: 'real' })]), r = await roda(b, F); assert.deepStrictEqual([ver(b), r.pedidos_corrigidos, r.tarifa_a_mais_reconhecida], [[[15, 2, null]], 1, 0], 'a que já ficou inflada (os R$ 43) é consertada'); }

  /* ═══ A099 ═══ */
  { const b = banco([L('V1', { comissao: 12 })], { falhaPatch: () => true }), r = await roda(b, F); assert.deepStrictEqual([r.ok, r.falhas, r.linhas_atualizadas, r.pedidos_corrigidos, r.pedidos_pela_metade, r.tarifa_a_mais_reconhecida, r.exemplos], [true, 1, 0, 0, 0, 0, []], 'A099: nada gravou, nada conta'); }
  { const b = banco([L('V1')], { some: () => true }), r = await roda(b, F); assert.deepStrictEqual([r.falhas, r.linhas_atualizadas, r.pedidos_corrigidos], [1, 0, 0], 'o banco disse ok sem gravar linha nenhuma'); }
  { let ruim = true; const G = { V1: { tarifa: 30, frete_liquido: 0 } }, b = banco([L('V1', { comissao: 10 }), L('V1', { comissao: 10 })], { falhaPatch: (id, x) => ruim && id === x.hist[1].id });
    const a = await roda(b, G); assert.deepStrictEqual([a.linhas_atualizadas, a.falhas, a.pedidos_corrigidos, a.pedidos_pela_metade, a.tarifa_a_mais_reconhecida], [1, 1, 0, 1, 5], 'a metade que gravou');
    ruim = false; b.patches.length = 0; const c = await roda(b, G); assert.deepStrictEqual([c.linhas_atualizadas, c.falhas, c.pedidos_corrigidos, c.pedidos_pela_metade, c.tarifa_a_mais_reconhecida, b.patches], [1, 0, 1, 0, 5, [b.hist[1].id]], 'só a que faltava');
    assert.deepStrictEqual([a.tarifa_a_mais_reconhecida + c.tarifa_a_mais_reconhecida, ver(b)], [10, [[15, 0, 35], [15, 0, 35]]], 'a soma das duas rodadas é a diferença inteira'); }
  { const b = banco([L('V1'), L('V2')]), r = await roda(b, F, { simular: true }); assert.deepStrictEqual([r.simulacao, r.pedidos_a_corrigir, r.linhas_a_atualizar, r.tarifa_a_reconhecer, r.pedidos_corrigidos, r.linhas_atualizadas, r.tarifa_a_mais_reconhecida, r.sem_financeiro_ainda, b.patches.length], [true, 1, 1, 3, 0, 0, 0, 1, 0], 'a simulação não diz que corrigiu'); }

  /* ═══ A100 ═══ os itens A e B nas posições 1.000 e 1.001 */
  { _id = 1; const h = []; for (let i = 0; i < 999; i++) h.push(L('A' + String(i).padStart(4, '0'))); h.push(L('M'), L('M'), L('Z')); const b = banco(h), r = await roda(b, { M: { tarifa: 30, frete_liquido: -4 } });
    assert.deepStrictEqual([b.patches, ver(b).slice(999, 1001), r.pedidos_corrigidos, r.pedidos_no_historico], [[1000, 1001], [[15, 2, 33], [15, 2, 33]], 1, 1001], 'cada item uma vez, e a tarifa inteira'); }
  { const h = [L('V1'), L('V1')]; let trocou = false; const b = banco(h, { antesDe: (m, c, x) => { if (/select=id&/.test(c) && !trocou) { trocou = true; x.hist = [L('V1'), L('V1')]; } } }), r = await roda(b, F);
    assert.deepStrictEqual([b.patches, r.mudaram_no_meio, r.pedidos_corrigidos, r.falhas], [[], 1, 0, 0], 'o período foi refeito no meio: não mexe'); const d = await roda(b, F); assert.deepStrictEqual([d.pedidos_corrigidos, ver(b)], [1, [[7.5, 1, 41.5], [7.5, 1, 41.5]]], 'na próxima, sim'); }
  { const b = banco([L('V1'), L('V1')], { get: (c) => (/select=id&/.test(c) ? { ok: false, status: 500, body: '' } : null) }), r = await roda(b, F); assert.deepStrictEqual([b.patches, r.falhas, r.pedidos_corrigidos, r.mudaram_no_meio], [[], 2, 0, 0], 'não conseguiu conferir: é falha, não é "mudou"'); }
  { const cheia = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1 })); let n = 0; const b = banco([], { get: () => { n++; return { ok: true, status: 200, body: JSON.stringify(cheia) }; } }), r = await roda(b, F); assert.ok(r.ok === false && /mais de 60000/.test(r.erro) && n === 60, 'a lista cortada no teto é dita: ' + n + ' ' + r.erro); }
  for (const [resp, erro] of [[{ ok: false, status: 503, body: '' }, /não consegui ler.*503/], [{ ok: true, status: 200, body: '<html>' }, /não veio como lista/], [{ ok: true, status: 200, body: '{"a":1}' }, /não veio como lista/], [{ ok: true, status: 200, body: '[{"numero_loja":"V1"}]' }, /sem o id/]]) { const b = banco([L('V1')], { get: () => resp }), r = await roda(b, F); assert.ok(r.ok === false && erro.test(r.erro) && !b.patches.length, JSON.stringify(r)); }

  /* ═══ a madrugada diz o que aconteceu ═══ */
  { const s = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'noturna-empresa.js'), 'utf8'), i = s.indexOf('const r = await completarTarifaTikTok(DIAS_TIKTOK);'), f = s.indexOf('      });', i); assert.ok(i > 0 && f > i);
    const etapa = (r) => new Function('completarTarifaTikTok', 'DIAS_TIKTOK', 'return (async () => {' + s.slice(i, f) + '})()')(async () => r), B = { ok: true, linhas_atualizadas: 3, pedidos_corrigidos: 2, tarifa_a_mais_reconhecida: 5, sem_financeiro_ainda: 4, falhas: 0, pedidos_pela_metade: 0, mudaram_no_meio: 0 };
    assert.strictEqual(await etapa(B), '2 pedido(s) corrigido(s) · R$ 5.00 de tarifa reconhecida · 4 ainda sem extrato'); assert.ok(/ainda sem extrato · 1 mudaram durante a leitura/.test(await etapa(Object.assign({}, B, { mudaram_no_meio: 1 }))));
    await assert.rejects(etapa(Object.assign({}, B, { falhas: 1, pedidos_pela_metade: 1 })), /1 linha\(s\) não gravaram \(1 pedido\(s\) pela metade\); gravaram 3/); }
  console.log('ok — a tarifa do TikTok refeita: sem imposto não há margem, só conta o que gravou, e nenhum item sai duas vezes ou fica de fora');
})().catch((e) => { console.error('✗', (e && e.stack) || e); process.exit(1); });
