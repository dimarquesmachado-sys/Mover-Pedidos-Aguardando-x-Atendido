'use strict';
/* 11/12 (WMS v153) — 🏷️ ETIQUETAR AS CAIXAS MASTER no 📍 Mapeamento (lib/checkout/painel/etiquetar-caixas-galpao.js, o arquivo de
   produção, rodado com o que a tela declara simulado e uma página de mentira). Prova:
   A. a linha no produto: só a caixa master SEM código (com peças), fora a área de defeito; quantas caixas quando a conta fecha;
   B. o quadro da posição: já preenchido (as caixas, as peças, a 📏); um quadro por vez;
   C. etiquetar esta posição: confere antes de mandar (as caixas, as peças, a conta com o contado, a 📏); o pedido ao servidor
      (`quantas: 0` + `converter`, a dona da vizinha); o mesmo envio nas tentativas e um novo depois de dar certo; o card de novo;
   D. 🏢 o prédio todo: só as do prédio e prontas (as peças e a 📏 da própria posição, caixas inteiras, até 99); a que falta abre a
      posição; uma por vez — a com outra pessoa fica (👤), o erro fica (❌), sem rede para; o resumo; a posição aberta recarrega;
      o botão não manda de novo; o aviso da vizinha que não carregou;
   E. a tela: o módulo entra no 📍 Mapeamento, a linha no produto e o clique "etq-…". */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'etiquetar-caixas-galpao.js'), 'utf8');
const MedidaCaixa = require('../lib/checkout/painel/caixa-medida-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
let _fim = false;
process.on('exit', (c) => { if (c === 0 && !_fim) { console.error('o teste parou no meio (promessa que nunca resolveu)'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

function montar(o) {
  o = o || {};
  const els = new Map(), obs = { posse: [], api: [], recarregou: [], msgs: [], tudo: 0, focos: [], ultimos: [] };
  class El {
    constructor(id) { this.id = id; this.value = ''; this.hidden = false; this.textContent = ''; this.className = ''; this._h = ''; this.filhos = {}; }
    set innerHTML(h) {
      this._h = String(h); this.filhos = {};
      for (const m of this._h.matchAll(/<(\w+)([^>]*?)\sid="([A-Za-z0-9]+)"([^>]*)>/g)) {
        const e = new El(m[3]), v = /\svalue="([^"]*)"/.exec(m[2] + ' ' + m[4]);
        e.value = v ? v[1].replace(/&amp;/g, '&') : ''; els.set(m[3], e);
      }
    }
    get innerHTML() { return this._h; }
    querySelector(sel) { return this.filhos[sel] || (this.filhos[sel] = new El(sel)); }
    focus() { obs.focos.push(this.id); }
  }
  const document = { getElementById: (id) => els.get(id) || null, createElement: () => new El('estilo'), head: { appendChild: (e) => { els.set(e.id, e); } }, querySelector: () => null };
  const resposta = (u, b) => { const r = o.api ? o.api(u, b) : null; if (r instanceof Error) throw r; return r; };
  const ctx = {
    document, console, Object, Array, String, Number, Math, Date, JSON, Promise, RegExp,
    atual: o.atual, vezTela: 1, INV, MedidaCaixa,
    esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    msg: (id, t, tipo) => obs.msgs.push([id, t, tipo]),
    api: async (u, b) => { obs.api.push([u, JSON.parse(JSON.stringify(b === undefined ? null : b))]); if (o.segura) await o.segura; return resposta(u, b); },
    apiComPosse: async (u, b) => { obs.posse.push([u, JSON.parse(JSON.stringify(b))]); return resposta(u, b); },
    recarregar: async (t, vez, cod) => { obs.recarregou.push([t, vez, cod]); },
    umEnvio: async (fn) => fn(),
    carregarTudo: () => { obs.tudo++; },
    mostrarUltimo: (l) => obs.ultimos.push(l),
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  /* o card desenhado: o quadro de cada produto (o que a linha monta) */
  const card = (n) => { for (let i = 0; i < n; i++) els.set('etqQ' + i, Object.assign(new El('etqQ' + i), { hidden: true })); };
  return { E: ctx.Etiquetar, ctx, el: (id) => els.get(id) || null, obs, card };
}
const M2 = { l: 46.5, a: 39, p: 29.5 };
const G7 = { sku: 'G7', nome: 'Carrinho <3>', qtd: 60, master: true, por_caixa: 12, medida: M2, ean: '789', img: 'f.jpg', id: 9 };
const POS = (itens, cod) => ({ endereco: { codigo: cod || 'A-01-02-01' }, itens, defeito: false });
const medidaDe = (t) => ['l', 'a', 'p'].map((c) => t.el('etqMed').querySelector('.cx-' + c).value);
const poeMedida = (t, v) => ['l', 'a', 'p'].forEach((c, i) => { t.el('etqMed').querySelector('.cx-' + c).value = v[i]; });

(async () => {
  /* ═══ A — a linha ═══ */
  { const t = montar();
    assert.strictEqual(t.E.linha(G7, 2, false), '<div class="etq-aviso" role="status"><span><b>5 caixas master sem etiqueta</b></span><button type="button" data-acao="etq-abrir">🏷️ Etiquetar</button></div><div class="etq-quadro" id="etqQ2" hidden></div>');
    assert.ok(t.el('etqCss'), 'o estilo entra');
    /* (12/12, o dono: "o card amarelo ali onde ta etiquetar, ta meio desproporcional, mto grande") a linha do tamanho do texto, o
       🏷️ Etiquetar pequeno (ação secundária) — na mesma linha quando cabe — e a linha na largura toda do produto */
    { const css = String(t.el('etqCss').textContent || '');
      assert.ok(css.includes('.etq-aviso{box-sizing:border-box;width:100%;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin-top:6px;padding:4px 8px;') &&
        css.includes('.etq-aviso button{margin-left:auto;min-height:0;padding:3px 9px;font-size:12px;line-height:1.3}'), 'a linha e o botão pequenos'); }
    assert.ok(t.E.linha(Object.assign({}, G7, { qtd: 12 }), 0).includes('<b>1 caixa master sem etiqueta</b>'), 'uma');
    assert.deepStrictEqual([t.E.pronta(G7), t.E.pronta(Object.assign({}, G7, { qtd: 72, soltas: 12 })), t.E.semEtiqueta(Object.assign({}, G7, { qtd: 72, soltas: 12 }))], [true, false, false], '(23/12, 6g4b — o Codex #1645) a posição com soltas não vai pro 🏢 prédio todo');
    assert.ok(t.E.linha(Object.assign({}, G7, { por_caixa: null }), 0).includes('<b>Caixa master sem etiqueta</b>') && t.E.linha(Object.assign({}, G7, { qtd: 61 }), 0).includes('<b>Caixa master sem etiqueta</b>'), 'sem as peças, ou não fecha: sem o número');
    for (const [x, def, nome] of [[Object.assign({}, G7, { lpn: ['CXM-000001'] }), false, 'com código'], [Object.assign({}, G7, { master: false }), false, 'não é caixa master'],
      [Object.assign({}, G7, { master: undefined }), false, 'sem a resposta'], [Object.assign({}, G7, { qtd: 0 }), false, 'zerado'], [Object.assign({}, G7, { qtd: 72, soltas: 12 }), false, '(23/12, 6g4b) com soltas junto das caixas: não ganha código'], [G7, true, 'área de defeito'], [null, false, 'nada']]) assert.strictEqual(t.E.linha(x, 0, def), '', nome);
    assert.deepStrictEqual([t.E.caixasDe(60, 12), t.E.caixasDe(61, 12), t.E.caixasDe(60, 1), t.E.caixasDe('60', '12'), t.E.caixasDe(0, 12)], [5, null, null, 5, null]); }

  /* ═══ B — o quadro da posição ═══ */
  { const t = montar({ atual: POS([G7, Object.assign({}, G7, { sku: 'G8', qtd: 30, por_caixa: null, medida: null })]) }); t.card(2);
    await t.E.acao('etq-abrir', 0);
    const q = t.el('etqQ0').innerHTML;
    assert.ok(t.el('etqQ0').hidden === false && q.includes('data-acao="etq-ok">🏷️ Etiquetar esta posição</button>') && q.includes('data-acao="etq-predio">🏢 O prédio A-01 todo</button>') && q.includes('<div class="etq-conta">= 60 contadas aqui</div>'), q);
    assert.deepStrictEqual([t.el('etqN').value, t.el('etqP').value, medidaDe(t)], ['5', '12', ['46,5', '39', '29,5']], 'já preenchido com o que a posição diz');
    /* outro produto: o primeiro fecha; sem as peças, o foco nas caixas */
    t.obs.focos.length = 0;
    await t.E.acao('etq-abrir', 1);
    assert.deepStrictEqual([t.el('etqQ0').innerHTML, t.el('etqQ0').hidden, t.el('etqQ1').hidden, t.el('etqN').value, t.el('etqP').value, medidaDe(t), t.obs.focos], ['', true, false, '', '', ['', '', ''], ['etqN']], 'um quadro por vez');
    await t.E.acao('etq-nao');
    assert.deepStrictEqual([t.el('etqQ1').innerHTML, t.el('etqQ1').hidden], ['', true], 'Cancelar fecha');
    await t.E.acao('etq-ok'); assert.deepStrictEqual(t.obs.posse, [], 'fechado: o ok não manda nada'); }

  /* ═══ C — etiquetar esta posição ═══ */
  { let resp = null;
    const t = montar({ atual: POS([G7]), api: () => resp }); t.card(1);
    await t.E.acao('etq-abrir', 0);
    const tenta = async (n, p, med, re, nome) => {
      t.el('etqN').value = n; t.el('etqP').value = p; if (med) poeMedida(t, med);
      await t.E.acao('etq-ok');
      assert.ok(re.test(t.el('etqMsg').textContent) && t.el('etqMsg').className === 'msg erro' && !t.obs.posse.length, nome + ': ' + t.el('etqMsg').textContent);
    };
    await tenta('', '12', null, /quantas caixas master estão aqui/, 'sem as caixas');
    await tenta('0', '12', null, /quantas caixas master estão aqui/, 'zero caixas');
    await tenta('5', '1', null, /quantas peças em cada caixa/, 'caixa de 1');
    await tenta('4', '12', null, /^⚠️ 4 caixas de 12 dão 48, e aqui tem 60 contadas/, 'a conta não fecha');
    await tenta('5', '12', ['', '39', '29'], /medida/, 'sem a medida');
    /* o servidor recusa: o aviso, e o mesmo envio na próxima tentativa */
    poeMedida(t, ['46,5', '39', '29,5']);
    resp = Object.assign(new Error('A-01-02-01 está com Lucas'), { resposta: { ok: false } });
    await t.E.acao('etq-ok');
    assert.deepStrictEqual([t.obs.posse.length, t.el('etqMsg').textContent, t.obs.recarregou], [1, '⚠️ A-01-02-01 está com Lucas (nada foi etiquetado)', []]);
    const [u, b] = t.obs.posse[0];
    assert.deepStrictEqual([u, b.codigo, b.quantas, b.conteudo, b.converter, b.produto, 'empresa' in b, /^et[a-z0-9]{8,}$/.test(b.pedido)],
      ['/localizacao-caixa-nova', 'A-01-02-01', 0, { sku: 'G7', pecas: 12, medida: M2 }, { caixas: 5, pecas: 12, medida: M2 }, { nome: 'Carrinho <3>', ean: '789', img: 'f.jpg', id: 9 }, false, true], 'o pedido: nenhuma caixa chega, as 5 daqui ganham código');
    resp = Object.assign(new Error('ainda gravando'), { resposta: { ok: false, em_andamento: true } });
    await t.E.acao('etq-ok');
    assert.deepStrictEqual([t.obs.posse[1][1].pedido, t.el('etqMsg').textContent], [b.pedido, '⚠️ ainda gravando'], 'o mesmo envio; "ainda gravando" não é "nada foi"');
    resp = { ok: true, nova: 'CXM-000010', novas: ['CXM-000010', 'CXM-000011', 'CXM-000012', 'CXM-000013', 'CXM-000014'] };
    await t.E.acao('etq-ok');
    assert.deepStrictEqual(t.obs.recarregou, [['✅ 5 etiquetas (CXM-000010 a CXM-000014) de G7 em A-01-02-01: na fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)', 1, 'A-01-02-01']]);
    /* depois de dar certo: o próximo é outro envio (a posição pode ter sido desfeita e etiquetada de novo) */
    t.card(1); await t.E.acao('etq-abrir', 0); resp = { ok: true, nova: 'CXM-000020', repetido: true, fila_erro: 'CXM-000020: disco' };
    await t.E.acao('etq-ok');
    assert.ok(t.obs.posse[3][1].pedido !== b.pedido, 'novo envio');
    assert.strictEqual(t.obs.recarregou[1][0], '✅ 1 etiqueta (CXM-000020) de G7 em A-01-02-01 (o envio de antes já tinha chegado): ⚠️ etiqueta que NÃO entrou na fila do notebook (CXM-000020: disco): avise o admin');
  }
  /* a tela mudou na espera (o estoquista foi pra outra posição): o aviso vai pro alto */
  { const t = montar({ atual: POS([G7]), api: () => { t.ctx.vezTela = 2; return new Error('sem rede'); } }); t.card(1);
    await t.E.acao('etq-abrir', 0); poeMedida(t, ['46,5', '39', '29,5']);
    await t.E.acao('etq-ok');
    /* (Codex, revisão de 11/12) sem resposta NÃO é "não foram etiquetadas": pode ter gravado */
    assert.deepStrictEqual([t.obs.msgs.slice(-1), t.el('etqMsg').textContent], [[['msgIr', '⚠️ as caixas de G7 em A-01-02-01 ficaram sem resposta (podem ter sido etiquetadas — confira a posição): sem rede', 'erro']], 'etiquetando…']); }
  { const t = montar({ atual: POS([G7]), api: () => { t.ctx.vezTela = 2; return Object.assign(new Error('a conta não fecha'), { resposta: { ok: false, erro: 'a conta não fecha' } }); } }); t.card(1);
    await t.E.acao('etq-abrir', 0); poeMedida(t, ['46,5', '39', '29,5']);
    await t.E.acao('etq-ok');
    assert.deepStrictEqual(t.obs.msgs.slice(-1), [['msgIr', '⚠️ as caixas de G7 em A-01-02-01 NÃO foram etiquetadas: a conta não fecha', 'erro']], 'o servidor disse não: aí sim, não foram'); }
  /* (Codex #1244) o erro do SERVIDOR (5xx — ele não conseguiu ler o recibo): não sabe se o envio de antes gravou — "sem resposta", não "não foram" */
  { const t = montar({ atual: POS([G7]), api: () => { t.ctx.vezTela = 2; return Object.assign(new Error('não consegui ler o cadastro das caixas master'), { status: 500, resposta: { ok: false, erro: 'não consegui ler o cadastro das caixas master' } }); } }); t.card(1);
    await t.E.acao('etq-abrir', 0); poeMedida(t, ['46,5', '39', '29,5']);
    await t.E.acao('etq-ok');
    assert.deepStrictEqual(t.obs.msgs.slice(-1), [['msgIr', '⚠️ as caixas de G7 em A-01-02-01 ficaram sem resposta (podem ter sido etiquetadas — confira a posição): não consegui ler o cadastro das caixas master', 'erro']]); }
  /* a da vizinha: vai pra dona */
  { const t = montar({ atual: POS([Object.assign({}, G7, { empresa: 'good', empresa_nome: 'GOOD' })]), api: () => ({ ok: true, nova: 'CXM-000030', novas: ['CXM-000030'] }) }); t.card(1);
    await t.E.acao('etq-abrir', 0); await t.E.acao('etq-ok');
    assert.strictEqual(t.obs.posse[0][1].empresa, 'good'); }

  /* ═══ D — 🏢 o prédio todo ═══ */
  { const IT = (end, sku, qtd, pc, med, x) => Object.assign({ endereco: end, sku, qtd, por_caixa: pc, medida: med, falta: [] }, x);
    const LISTA = { ok: true, vizinha: { id: 'good', nome: 'GOOD' }, itens: [
      IT('A-01-02-02', 'P2', 24, 12, M2), IT('A-01-01-01', 'P1', 10, 5, M2), IT('A-02-01-01', 'Z9', 12, 6, M2),   /* (o A-02 é outro prédio) */
      IT('A-01-01-01', 'P0', 8, 4, M2, { empresa: 'good', empresa_nome: 'GOOD' }),
      IT('A-01-01-02', 'P3', 9, 4, M2), IT('A-01-01-02', 'P4', 8, 4, null, { falta: ['medida'] }), IT('A-01-02-01', 'P5', 8, 4, M2, { falta: ['por_caixa'] }),
      IT('A-01-02-01', 'P6', 200, 2, M2), IT('A-01-02-02', 'P9', 8, 4, null) ] };   /* (a P9 veio sem a 📏 — mesmo sem o `falta`: não vai) */
    let lista = LISTA; const seq = [];
    const t = montar({ atual: POS([G7], 'A-01-02-02'), api: (u, b) => {
      if (u === '/localizacao-caixa-semcodigo') return lista;
      seq.push(b.codigo + ' ' + b.conteudo.sku);
      if (b.conteudo.sku === 'P1') return Object.assign(new Error('A-01-01-01 está com Lucas'), { resposta: { ok: false, ocupada: [{ codigo: 'A-01-01-01', quem: 'Lucas' }] } });
      if (b.conteudo.sku === 'P0') return Object.assign(new Error('a conta não fecha'), { resposta: { ok: false } });
      const cs = Array.from({ length: b.converter.caixas }, (_, k) => 'CXM-' + String(100 + seq.length * 10 + k).padStart(6, '0')); return Object.assign({ ok: true, nova: cs[0], novas: cs }, b.conteudo.sku === 'P2' ? { fila_erro: cs[1] + ': disco' } : {});
    } }); t.card(1);
    await t.E.acao('etq-abrir', 0); await t.E.acao('etq-predio'); await folga();
    let q = t.el('etqQ0').innerHTML;
    const linhas = [...q.matchAll(/<div class="etq-lin">📍 <b>([^<]+)<\/b> · ([^<]*?) <span class="etq-st" id="etqS(\d)">/g)].map((m) => m[1] + ' · ' + m[2] + ' #' + m[3]);
    assert.deepStrictEqual(linhas, ['A-01-01-01 · GOOD · P0 · 2 cx de 4 · 📏 46,5 × 39 × 29,5 cm #0', 'A-01-01-01 · P1 · 2 cx de 5 · 📏 46,5 × 39 × 29,5 cm #1', 'A-01-02-02 · P2 · 2 cx de 12 · 📏 46,5 × 39 × 29,5 cm #2'],
      'as prontas do prédio A-01, na ordem das posições (a da vizinha com o nome dela): ' + q);
    const falta = [...q.matchAll(/data-acao="abrir" data-end="([^"]+)">[^<]+<\/button> · ([^ ]+)/g)].map((m) => m[1] + ' ' + m[2]);
    assert.deepStrictEqual(falta, ['A-01-01-02 P3', 'A-01-01-02 P4', 'A-01-02-01 P5', 'A-01-02-01 P6', 'A-01-02-02 P9'], 'a que não fecha, sem a 📏, sem as peças da posição e mais de 99 caixas: abrir a posição');
    assert.ok(q.includes('data-acao="etq-predio-ok">🏷️ Etiquetar 3 posições (6 etiquetas)</button>') && !q.includes('não carregaram'), q);
    await t.E.acao('etq-predio-ok');
    assert.deepStrictEqual(seq, ['A-01-01-01 P0', 'A-01-01-01 P1', 'A-01-02-02 P2'], 'uma por vez, todas (a com outra pessoa e o erro não param)');
    const bodies = t.obs.api.filter((x) => x[0] === '/localizacao-caixa-nova').map((x) => x[1]);
    assert.deepStrictEqual(bodies.map((b) => [b.quantas, b.converter.caixas, b.converter.pecas, b.empresa || null]), [[0, 2, 4, 'good'], [0, 2, 5, null], [0, 2, 12, null]], 'pela api de sempre, a da vizinha na dona');
    assert.deepStrictEqual(['etqS0', 'etqS1', 'etqS2'].map((s) => t.el(s).textContent), ['❌ a conta não fecha', '👤 com Lucas — ficou pra depois', '✅ 2 etiquetas (CXM-000130 a CXM-000131) — ⚠️ fora da fila: avise o admin'], 'o que houve em cada uma');
    /* (Codex #1233) a etiqueta que não entrou na fila fica no resumo — que é o que sobra depois que o card recarrega */
    const RESUMO = '✅ 1 etiqueta de 1 posição na fila 🖨️ do notebook · ⚠️ etiqueta que NÃO entrou na fila do notebook — A-01-02-02 (CXM-000131: disco): avise o admin (a caixa já tem código: a etiqueta sai de novo pelo lote, em 🏷️ Endereços › 📦 Caixas master) · ⚠️ 2 não foi(ram): A-01-01-01, A-01-01-01';
    assert.deepStrictEqual([t.el('etqMsg').textContent, t.el('etqMsg').className], [RESUMO, 'msg erro']);
    assert.deepStrictEqual([t.obs.tudo, t.obs.recarregou.map((r) => r[2]), t.obs.recarregou.map((r) => r[0])], [1, ['A-01-02-02'], [RESUMO]], 'os números do prédio; a posição aberta estava na lista: o card de novo, com o resumo (e o aviso da fila)');
    const n = seq.length; await t.E.acao('etq-predio-ok'); assert.strictEqual(seq.length, n, 'feita: o botão não manda de novo');
    /* sem rede: para ali */
    t.card(1); seq.length = 0; lista = { ok: true, itens: [IT('A-01-01-01', 'P7', 8, 4, M2), IT('A-01-01-02', 'P8', 8, 4, M2)], vizinha: { id: 'good', nome: 'GOOD', erro: 'sem resposta' } };
    const t2 = montar({ atual: POS([G7], 'A-01-02-02'), api: (u) => (u === '/localizacao-caixa-semcodigo' ? lista : (seq.push(1), Object.assign(new Error('sem rede'), { semRede: true }))) }); t2.card(1);
    await t2.E.acao('etq-abrir', 0); await t2.E.acao('etq-predio'); await folga();
    q = t2.el('etqQ0').innerHTML;
    assert.ok(q.includes('⚠️ as caixas da GOOD não carregaram (sem resposta) — só as desta aparecem'), 'a vizinha que não carregou: o aviso');
    await t2.E.acao('etq-predio-ok');
    assert.deepStrictEqual([seq.length, t2.el('etqMsg').textContent, t2.obs.recarregou], [1, '✅ 0 etiquetas de 0 posições na fila 🖨️ do notebook · ⚠️ 1 não foi(ram): A-01-01-01 (sem rede — parei aqui)', []], 'sem rede: parou na 1ª; a posição aberta não estava na lista');
    await t2.E.acao('etq-predio-ok'); assert.strictEqual(seq.length, 1, 'terminou: o mesmo botão não manda de novo (o 🏢 de novo lista as que ficaram)');
    /* a lista que não veio */
    const t3 = montar({ atual: POS([G7]), api: () => new Error('não consegui ler a contagem') }); t3.card(1);
    await t3.E.acao('etq-abrir', 0); await t3.E.acao('etq-predio'); await folga();
    assert.ok(t3.el('etqQ0').innerHTML.includes('<div id="etqMsg" class="msg erro">⚠️ não consegui ler a contagem</div>'), t3.el('etqQ0').innerHTML);
    /* nada pronto */
    const t4 = montar({ atual: POS([G7]), api: () => ({ ok: true, itens: [IT('A-01-01-02', 'P4', 8, 4, null, { falta: ['medida'] })] }) }); t4.card(1);
    await t4.E.acao('etq-abrir', 0); await t4.E.acao('etq-predio'); await folga();
    q = t4.el('etqQ0').innerHTML;
    assert.ok(q.includes('Nenhuma pronta pra etiquetar sem abrir a posição.') && !q.includes('etq-predio-ok'), q); }

  /* ═══ E2 — (Codex #1233) o 🏷️ Etiquetou no 🕘 Histórico e no ↩️ Desfazer (não é uma contagem: a quantidade não muda) ═══ */
  { const l = { tipo: 'etiquetar', qtd: 5, sku: 'G7', nome: 'Carrinho', cxm: 'CXM-000010', quando: '2026-12-11T12:00:00.000Z', quem: 'lucas', celulas: [{ endereco: 'A-01-02-01', antes: 60, depois: 60 }] };
    const h = INV.historicoHtml([l, { tipo: 'desfazer', sku: 'G7', quando: '2026-12-11T12:01:00.000Z', quem: 'lucas', celulas: [{ endereco: 'A-01-02-01', antes: 60, depois: 60 }], desfez: { id: 'x', tipo: 'etiquetar', quando: '2026-12-11T12:00:00.000Z' } }], { semProduto: true });
    assert.ok(h.includes('<span class="hi-tipo">🏷️ Etiquetou 5 caixas master · 📦 CXM-000010</span>') && h.includes('↩️ Desfez um etiquetar'), h);
    assert.deepStrictEqual([INV.fraseLancamento(l), INV.rotuloDesfazer(l)], ['🏷️ Etiquetou 5 caixa(s) master de G7 em A-01-02-01', '↩️ Desfazer\nEtiquetagem']); }

  /* ═══ F — (v154) o "Sim" da contagem já etiqueta: aposContar, de dentro do envio da contagem, com o item que o servidor devolveu ═══ */
  { let resp = null;
    const t = montar({ atual: POS([G7]), api: () => resp });
    const vai = (x, cod, vez) => t.E.aposContar(cod || 'A-01-02-01', x, vez == null ? 1 : vez);
    for (const [x, nome] of [[Object.assign({}, G7, { lpn: ['CXM-000001'] }), 'já com código'], [Object.assign({}, G7, { master: false }), 'não é caixa master'], [Object.assign({}, G7, { qtd: 61 }), 'não fecha em caixas'],
      [Object.assign({}, G7, { medida: null }), 'sem a 📏'], [Object.assign({}, G7, { soltas: 12 }), '(23/12, 6g4b) com soltas junto das caixas'], [Object.assign({}, G7, { qtd: 200, por_caixa: 2 }), 'mais de 99 caixas'], [{}, 'sem o item']]) assert.strictEqual(await vai(x), '', nome);
    assert.deepStrictEqual([await vai(G7, 'A-01-02-01', 2), await vai(G7, 'A-09-09-09')], ['', ''], 'a tela mudou; outra posição');
    t.ctx.atual = Object.assign(POS([G7]), { defeito: true }); assert.strictEqual(await vai(G7), '', 'área de defeito');
    t.ctx.atual = null; assert.strictEqual(await vai(G7), '', 'sem a posição aberta');
    assert.deepStrictEqual([t.obs.api, t.obs.posse], [[], []], 'nada a etiquetar: nada pedido');
    t.ctx.atual = POS([G7]);
    resp = Object.assign(new Error('A-01-02-01 está com Lucas'), { resposta: { ok: false, ocupada: [{ codigo: 'A-01-02-01', quem: 'Lucas' }] } });
    assert.strictEqual(await vai(G7), ' · ⚠️ as caixas master NÃO ganharam etiqueta (A-01-02-01 está com Lucas) — toque em 🏷️ Etiquetar', 'o servidor disse não');
    assert.deepStrictEqual([t.obs.api.length, t.obs.posse.length], [1, 0], 'pela api — sem a pergunta de tirar alguém da posição');
    const [u, b] = t.obs.api[0];
    assert.deepStrictEqual([u, b.codigo, b.quantas, b.conteudo, b.converter, b.produto, 'empresa' in b, /^et[a-z0-9]{8,}$/.test(b.pedido), t.obs.posse.length],
      ['/localizacao-caixa-nova', 'A-01-02-01', 0, { sku: 'G7', pecas: 12, medida: M2 }, { caixas: 5, pecas: 12, medida: M2 }, { nome: 'Carrinho <3>', ean: '789', img: 'f.jpg', id: 9 }, false, true, 0],
      'o pedido do 🏷️ Etiquetar — sem a pergunta de tirar alguém da posição');
    resp = Object.assign(new Error('sem resposta do servidor'), { semRede: true });
    assert.strictEqual(await vai(G7), ' · ⚠️ as etiquetas das caixas master: sem resposta do servidor — se o produto ainda disser "sem etiqueta", toque em 🏷️ Etiquetar', 'sem resposta: não dá pra saber');
    resp = Object.assign(new Error('não consegui ler o cadastro das caixas master'), { status: 500, resposta: { ok: false, erro: 'não consegui ler o cadastro das caixas master' } });
    assert.strictEqual(await vai(G7), ' · ⚠️ as etiquetas das caixas master: não consegui ler o cadastro das caixas master — se o produto ainda disser "sem etiqueta", toque em 🏷️ Etiquetar', '(Codex #1244) o 5xx: não dá pra saber');
    resp = Object.assign(new Error('CXM-000010 (deste cadastro) ainda está sendo gravada'), { resposta: { ok: false, em_andamento: true } });
    assert.strictEqual(await vai(G7), ' · ⚠️ as etiquetas das caixas master: CXM-000010 (deste cadastro) ainda está sendo gravada — se o produto ainda disser "sem etiqueta", toque em 🏷️ Etiquetar', 'ainda gravando: não dá pra saber');
    assert.deepStrictEqual([t.obs.api.map((a) => a[1].pedido), t.obs.ultimos], [[b.pedido, b.pedido, b.pedido, b.pedido], []], 'o mesmo envio nas tentativas; o ↩️ Desfazer não muda');
    /* o 🏷️ Etiquetar do card manda o MESMO envio: o que já tinha chegado não ganha outro código */
    t.card(1); await t.E.acao('etq-abrir', 0); resp = { ok: true, nova: 'CXM-000010', novas: ['CXM-000010'], repetido: true };
    await t.E.acao('etq-ok');
    assert.strictEqual(t.obs.posse[0][1].pedido, b.pedido);
    const L = { id: 'e1', tipo: 'etiquetar', sku: 'G7', qtd: 5 };
    resp = { ok: true, nova: 'CXM-000040', novas: ['CXM-000040', 'CXM-000041', 'CXM-000042', 'CXM-000043', 'CXM-000044'], lancamento: L };
    assert.strictEqual(await vai(G7), ' · 🏷️ 5 etiquetas (CXM-000040 a CXM-000044) na fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)');
    const p1 = t.obs.api[t.obs.api.length - 1][1].pedido;
    assert.deepStrictEqual([p1 !== b.pedido, t.obs.ultimos], [true, [L]], 'um envio novo; o ↩️ Desfazer fica o da etiquetagem (o da contagem o servidor esqueceu)');
    resp = { ok: true, nova: 'CXM-000050', novas: ['CXM-000050'], fila_erro: 'CXM-000050: disco' };
    const um = Object.assign({}, G7, { qtd: 12 });
    assert.strictEqual(await vai(um), ' · 🏷️ 1 etiqueta (CXM-000050) — ⚠️ etiqueta que NÃO entrou na fila do notebook (CXM-000050: disco): avise o admin');
    assert.deepStrictEqual([t.obs.api[t.obs.api.length - 1][1].pedido !== p1, t.obs.ultimos.length], [true, 1], 'depois de dar certo, outro envio; sem o lançamento na resposta, o ↩️ fica');
    resp = { ok: true, nova: 'CXM-000060', novas: ['CXM-000060'] };
    await vai(Object.assign({}, um, { empresa: 'good', empresa_nome: 'GOOD' }));
    assert.strictEqual(t.obs.api[t.obs.api.length - 1][1].empresa, 'good', 'a da vizinha: na dona'); }

  /* ═══ E — a tela ═══ */
  { const html = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    assert.ok(html.includes('raiz.Etiquetar = api0') && html.includes("'</span></div>' + Etiquetar.linha(x, i, atual.defeito) +") && html.includes("else if (a.indexOf('etq-') === 0) Etiquetar.acao(a, i);"), 'o módulo, a linha no produto e o clique'); }
  _fim = true;
  console.log('ok — 🏷️ etiquetar as caixas master (v153): a linha só na caixa master sem código (fora a área de defeito); o quadro já preenchido, um por vez; confere antes de mandar (quantas: 0 + converter, a dona da vizinha, o mesmo envio nas tentativas); 🏢 o prédio todo: só as prontas, uma por vez — a com outra pessoa e o erro ficam, sem rede para —, o resumo, a posição aberta de novo');
})().catch((e) => { console.error(e); process.exit(1); });
