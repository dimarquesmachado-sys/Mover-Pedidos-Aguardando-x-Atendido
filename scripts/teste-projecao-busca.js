'use strict';
/* 13/12 — parecer do Codex de 13/12, passo 09 · 6.3: o 📦 PROJEÇÃO DE ESTOQUE E MARGEM do dashboard cortava em 40 SKUs ANTES da
   busca (topSkus14 devolvia só os 40 que mais saíram e o campo procurava dentro deles): o SKU vendido fora do topo dava "nenhum
   SKU com esse filtro". Conferido no código antes do conserto. E, no mesmo trecho, o Excel levava a linha crua do ritmo — as
   colunas de vendas, média por dia, dias de cobertura e margem % saíam em branco.
   O QUE SE PROVA (as funções de PRODUÇÃO, recortadas da tela gerada das três empresas):
   A. topSkus14 devolve todos os SKUs do ritmo (do que mais saiu pro que menos saiu);
   B. a tabela mostra os 40 primeiros do que a busca achou e diz quantos ficaram de fora; a busca acha o de fora do topo;
   C. o Excel leva as linhas da tabela, com as contas e na ordem dela;
   D. o saldo/custo do Bling do achado fora dos 40 é pedido depois que a digitação para — uma vez cada, de 8 em 8, só o que
      falta, nunca junto da carga dos 40 nem antes dela;
   F. (Codex #1303) o ↻ "recarregar do Bling" refaz também o que a busca carregou fora dos 40 (e o que veio com falha), com
      `fresh`, quando ele aparece na tabela — uma vez por ↻;
   G. (Codex #1303) com texto selecionado quando o saldo chega, a tabela não é redesenhada por cima da seleção, mas o
      redesenho fica marcado e acontece quando a seleção acaba (a tabela e o Excel com o que chegou). */
const assert = require('assert');
const T = require('./_tela-empresa');
const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

let _chegouAoFim = false;
process.on('exit', (code) => { if (!_chegouAoFim && code === 0) { console.error('FALHOU: o teste acabou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const js = scriptDe(T.telaDaEmpresa(emp));
    const a0 = js.indexOf('const PROJ_TOP = 40;'), a1 = js.indexOf('function sincCustos(', a0);
    const r0 = js.indexOf('function renderProjecao(){'), r1 = js.indexOf('\nboot();', r0);
    const b0 = js.indexOf('const _norm = t =>'), b1 = js.indexOf('// 28/07: nos períodos LONGOS', b0);
    const c0 = js.indexOf('async function carregarSkuInfo('), c1 = js.indexOf('// ══════════ MAPA DO BRASIL', c0);
    assert.ok(a0 > 0 && a1 > a0 && r0 > 0 && r1 > r0 && b0 > 0 && b1 > b0 && c0 > 0 && c1 > c0, emp + ': não achei os trechos da projeção na tela');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const N = (v) => Number(v).toLocaleString('pt-BR');
    const BRL = (v) => 'R$ ' + (Math.round(v * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const cmpNull = (a, b, dir) => { const an = (a == null || !isFinite(a)), bn = (b == null || !isFinite(b)); if (an && bn) return 0; if (an) return 1; if (bn) return -1; return (a - b) * dir; };
    const HOJE = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
    /* 45 SKUs vendidos hoje: o S0 saiu 100, o S44 saiu 56 */
    const DADOS = Array.from({ length: 45 }, (_, i) => ({ conferido_em: HOJE, dia: HOJE, itens: [{ sku: 'S' + i, descricao: 'Produto ' + (i === 44 ? 'plantadeira' : i), qtd: 100 - i, valor_total: (100 - i) * 10 }] }));
    const montar = (o) => {
      const amb = { pedidos: [], corpos: [], relogios: [], limpos: 0, els: {}, respostas: (o && o.respostas) || [], sel: false };
      const el = (id) => amb.els[id] || (amb.els[id] = { innerHTML: '', textContent: '', value: '', style: {} });
      const fetchFalso = (url, opts) => { amb.pedidos.push(JSON.parse(opts.body).skus); amb.corpos.push(JSON.parse(opts.body)); const r = amb.respostas.shift() || { skus: {} }; return Promise.resolve({ json: () => Promise.resolve(r) }); };
      const api = new Function('document', '$', 'DADOS', 'SINT', 'projDias', 'spDate', 'hojeSP', 'diaVenda', 'SKUINFO', '_anTried', 'skuInfoCarregado', '_skuLoading', 'fetch', 'MOD',
        'setTimeout', 'clearTimeout', 'selAtiva', 'esc', 'N', 'BRL', 'cmpNull', 'sortProj', 'seta', '_skuRefazer', 'renderSafe',
        'let _projBase = [];\n' + js.slice(b0, b1) + js.slice(a0, a1) + js.slice(c0, c1) + js.slice(r0, r1) + '\nreturn { topSkus14, pedirSkuInfoDaProjecao, renderProjecao, carregarSkuInfo, projBase: () => _projBase, tentados: () => _projTentados };')(
        { getElementById: el }, el, DADOS, [], 14, (ms) => new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10), () => HOJE, (h) => h.dia,
        (o && o.SKUINFO) || {}, (o && o.tentados) || {}, o && 'carregado' in o ? o.carregado : true, !!(o && o.carregando), fetchFalso, '/loja',
        (fn, ms) => { amb.relogios.push({ fn, ms }); return amb.relogios.length; }, () => { amb.limpos++; }, () => amb.sel, esc, N, BRL, cmpNull, { col: 'qtd14', dir: -1 }, () => '', false, () => {});
      return Object.assign(amb, api);
    };
    const esperar = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

    /* A. todos os SKUs do ritmo */
    {
      const a = montar();
      const t = a.topSkus14();
      assert.deepStrictEqual([t.length, t[0].sku, t[44].sku], [45, 'S0', 'S44'], emp + ': topSkus14 voltou a cortar antes da busca');
    }
    /* B e C. a tabela: os 40 primeiros, o que ficou de fora dito, a busca acha o de fora do topo; o Excel com as contas */
    {
      const a = montar({ SKUINFO: { S0: { saldo: 50, custo: 4 } } });
      a.els.qProj = { value: '' };
      a.renderProjecao();
      let tab = a.els.tProj.innerHTML;
      assert.deepStrictEqual([(tab.match(/<div class="sku">/g) || []).length, /mostrando 40 de 45 — a busca procura em todos/.test(tab), /<div class="sku">S44</.test(tab)], [40, true, false], emp + ': a tabela sem busca não é a dos 40 primeiros com o resto dito');
      const xl = a.projBase();
      assert.deepStrictEqual([xl.length, xl[0].sku, xl[0].qtd14, xl[0].md, xl[0].mgPct, xl[1].mgPct, typeof xl[0].diasR], [40, 'S0', 100, 100 / 14, 60, null, 'number'],
        emp + ': o Excel não leva as linhas da tabela com as contas (vendas, média, cobertura, margem %)');
      a.els.qProj.value = 'plantadeira';
      a.renderProjecao();
      tab = a.els.tProj.innerHTML;
      assert.deepStrictEqual([(tab.match(/<div class="sku">/g) || []).length, /<div class="sku">S44</.test(tab), /mostrando/.test(tab), a.projBase().map((x) => x.sku)], [1, true, false, ['S44']],
        emp + ': a busca não acha o SKU vendido fora dos 40 que mais saíram — é o achado do parecer');
      a.els.qProj.value = 'nada-disso';
      a.renderProjecao();
      assert.ok(/nenhum SKU com esse filtro/.test(a.els.tProj.innerHTML) && a.projBase().length === 0, emp + ': a busca sem resultado não diz (ou o Excel guardou a de antes)');
    }
    /* D. o saldo/custo do Bling do que a tela mostra e ainda não tem */
    {
      /* o S1 já tem o saldo; o S2 a análise marcou como tentado sem pedir (ela marca o que passa do 40º da página dela) */
      const SKUINFO = { S1: { saldo: 1 } }, tentadosDaAnalise = { S2: 1 };
      const a = montar({ SKUINFO, tentados: tentadosDaAnalise, respostas: [{ skus: { S3: { saldo: 9 } } }, { skus: {} }] });
      const lista = (n) => Array.from({ length: n }, (_, i) => ({ sku: 'S' + i }));
      a.pedirSkuInfoDaProjecao(lista(3)); a.pedirSkuInfoDaProjecao(lista(12));
      assert.deepStrictEqual([a.pedidos.length, a.relogios.length, a.limpos, a.relogios.every((r) => r.ms >= 500)], [0, 2, 2, true], emp + ': o pedido ao Bling não espera a digitação parar');
      a.relogios[1].fn(); await esperar();
      /* falta S0 e S2..S11 (o S1 já tem): 11 SKUs, de 8 em 8 */
      assert.deepStrictEqual(a.pedidos, [['S0', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'], ['S9', 'S10', 'S11']], emp + ': pediu ao Bling o que já tinha, deixou de pedir o que a análise marcou, ou não de 8 em 8');
      assert.deepStrictEqual([SKUINFO.S3, a.tentados().S11, a.tentados().S1], [{ saldo: 9 }, 1, undefined], emp + ': o que veio não entrou (ou o tentado não ficou marcado)');
      /* de novo: nada (cada SKU uma vez) — e a tabela foi redesenhada com o que chegou */
      a.pedirSkuInfoDaProjecao(lista(12)); a.relogios[a.relogios.length - 1].fn(); await esperar();
      assert.deepStrictEqual([a.pedidos.length, a.relogios.length], [2, 4], emp + ': pediu de novo o SKU já tentado (ou não redesenhou depois de chegar)');
      /* o ↻ do Bling (fresh) esquece os tentados */
      await a.carregarSkuInfo(true);
      assert.deepStrictEqual(Object.keys(a.tentados()), [], emp + ': o ↻ recarregar do Bling não esquece os tentados da projeção');
      /* nunca junto da carga dos 40, nem antes dela */
      for (const o of [{ carregando: true }, { carregado: false }]) {
        const b = montar(o);
        b.pedirSkuInfoDaProjecao(lista(3)); b.relogios[0].fn(); await esperar();
        assert.strictEqual(b.pedidos.length, 0, emp + ': pediu ao Bling junto da carga dos 40 (ou antes dela): ' + JSON.stringify(o));
      }
    }
    /* F. o ↻ refaz o que a busca carregou fora dos 40 (o S44, e o S43 que veio com falha), com fresh, uma vez */
    {
      const SKUINFO = { S44: { saldo: 1, custo: 2 }, S43: { saldo: null } };
      const a = montar({ SKUINFO, respostas: [{ skus: {} }, { skus: {} }, { skus: {} }, { skus: {} }, { skus: {} }, { skus: { S44: { saldo: 7, custo: 3 }, S43: { saldo: 4 } } }] });
      await a.carregarSkuInfo(true);
      assert.deepStrictEqual([a.corpos.length, a.corpos.every((c) => c.fresh === true), [].concat(...a.pedidos).includes('S44')], [5, true, false], emp + ': o ↻ não é a carga dos 40 com fresh');
      a.pedirSkuInfoDaProjecao([{ sku: 'S44' }, { sku: 'S43' }]); a.relogios[a.relogios.length - 1].fn(); await esperar();
      assert.deepStrictEqual(a.corpos[5], { skus: ['S44', 'S43'], fresh: true }, emp + ': o ↻ não refez (com fresh) o que a busca carregou fora dos 40 — o saldo e o custo ficavam velhos');
      assert.deepStrictEqual([SKUINFO.S44, SKUINFO.S43], [{ saldo: 7, custo: 3 }, { saldo: 4 }], emp + ': o que veio do ↻ não entrou');
      a.pedirSkuInfoDaProjecao([{ sku: 'S44' }, { sku: 'S43' }]); a.relogios[a.relogios.length - 1].fn(); await esperar();
      assert.strictEqual(a.corpos.length, 6, emp + ': o refeito foi pedido de novo (é uma vez por ↻)');
      /* sem ↻, o que já tem não é refeito */
      const b = montar({ SKUINFO: { S44: { saldo: 1 } } });
      b.pedirSkuInfoDaProjecao([{ sku: 'S44' }]); b.relogios[b.relogios.length - 1].fn(); await esperar();
      assert.strictEqual(b.corpos.length, 0, emp + ': sem o ↻, pediu de novo o que já tinha');
    }
    /* G. com texto selecionado: não redesenha por cima, e redesenha quando a seleção acaba */
    {
      const a = montar({ respostas: [{ skus: { S44: { saldo: 5, custo: 2 } } }] });
      a.els.qProj = { value: 'plantadeira' };
      a.sel = true;
      a.pedirSkuInfoDaProjecao([{ sku: 'S44' }]); a.relogios[a.relogios.length - 1].fn(); await esperar();
      const espera = a.relogios[a.relogios.length - 1];
      assert.deepStrictEqual([a.corpos.length, (a.els.tProj || {}).innerHTML || '', espera.ms >= 1000], [1, '', true], emp + ': com texto selecionado, redesenhou por cima da seleção (ou não deixou o redesenho marcado)');
      a.sel = false;
      espera.fn();
      assert.ok(/<div class="sku">S44</.test(a.els.tProj.innerHTML), emp + ': acabada a seleção, a tabela não foi redesenhada com o que chegou — o "?" ficava');
      assert.deepStrictEqual(a.projBase().map((x) => [x.sku, x.saldo]), [['S44', 5]], emp + ': o Excel ficou sem o saldo que chegou durante a seleção');
    }
    /* E. a carga do Bling da abertura continua sendo a dos 40 que mais saem (não os 45 do ritmo) */
    {
      const a = montar({ carregado: false });
      await a.carregarSkuInfo(false);
      assert.deepStrictEqual([a.pedidos.length, [].concat(...a.pedidos).length, a.pedidos[0][0], [].concat(...a.pedidos).includes('S40')], [5, 40, 'S0', false], emp + ': a carga da abertura pediu ao Bling mais que os 40 que mais saem');
    }
  }
  _chegouAoFim = true;
  console.log('ok — 📦 Projeção (6.3): a busca procura em todos os SKUs do ritmo e a tabela mostra os 40 primeiros do que achou (o resto dito); o Excel leva as linhas com as contas; o saldo do Bling do achado fora dos 40 é pedido depois da digitação, uma vez cada, de 8 em 8, refeito pelo ↻ e redesenhado depois da seleção de texto — nas três empresas');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
