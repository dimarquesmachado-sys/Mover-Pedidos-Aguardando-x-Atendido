'use strict';
/* 15/12/2026 — O LUCRO DO TOPO: FONTE QUE FALTA É "PARCIAL", NÃO ZERO; VOLTAR AO PERÍODO DÁ O MESMO LUCRO; O FRETE SAI UMA VEZ.
   (parecer do Codex de 13/12, A092–A096 — o D1 da fila.)

   A092: o cache das despesas do ML e da Shopee redesenhava o detalhe, mas só a resposta da REDE trocava a cópia que o topo
         lia — ir a outro período e voltar descontava ZERO; e a resposta atrasada de um período velho pintava a tela nova.
   A093: o faturamento do ML ou o resumo da Shopee fora do ar viravam despesa ZERO no topo, sem aviso, e o card ainda dizia
         "histórico completo".
   A094: Magalu de coparticipação provisória — o pedido descontava o frete previsto e o topo não (topo 40, pedido 32).
   A095: Shopee de escrow fechado — o frete do Bling repetido saía de novo da margem (22 nos dois; o certo é 30).
   A096: Shopee com repasse e sem tarifa destacada nem % do canal — o pedido dava 30 e o topo deixava de fora.

   O QUE SE PROVA (as funções de PRODUÇÃO, recortadas da tela gerada de cada uma das três empresas):
   1. os carregadores com a rede simulada: A → B → A dá sempre as mesmas despesas confirmadas em A (R$ 15 + R$ 10); a
      resposta de B que chega depois de a tela ter voltado pra A fica no cache e não pinta nem refaz a tela;
   2. os estados de cada fonte: carregando, falha (503), sem cobertura, zero confirmado e canal que a empresa não usa —
      os dois cards de cima (Lucro Bruto e Taxas e Fretes) dizem "total PARCIAL" e qual fonte falta só nos três primeiros,
      e o Lucro Bruto não diz "histórico completo" enquanto falta;
   3. o cálculo do topo (MC) e o do pedido (calcPL) dão o MESMO número nos casos do Codex: 32/32, 30/30 (com e sem o frete
      do Bling repetido), 30/30 sem tarifa; o frete da plataforma aparece UMA vez; o motoboy do Flex continua saindo. */
const assert = require('assert');
const T = require('./_tela-empresa');
const { despesasDaTela } = require('./_despesas-periodo');

const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const recorte = (js, ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };
const linha = (js, re, oQue) => { const m = re.exec(js); assert.ok(m, 'não achei ' + oQue + ' na tela'); return m[0]; };
const espera = () => new Promise((r) => setImmediate(r));

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const js = scriptDe(T.telaDaEmpresa(emp));
    const BASICO = [linha(js, /^const BRL = [^\n]+$/m, 'o BRL'), linha(js, /^const N = [^\n]+$/m, 'o N')].join('\n');

    /* ═══ 1. A092 — os carregadores de produção, com a rede simulada ═══ */
    {
      const VARS = [linha(js, /^let _mlbCache = [^\n]+$/m, 'o cache do ML'), linha(js, /^let _shpCache = [^\n]+$/m, 'o cache da Shopee'),
        'const _tkFalha = {}, _tkCache = new Proxy({}, { get: () => ({ ok: true, custo_total: 0 }) });'].join('\n');   /* o TikTok lido e zerado: o carregador dele é o 1b */
      const ML = recorte(js, 'async function carregarDespesasML(){', '// ── 06/08 (d191)', 'o carregador do ML');
      const SHP = recorte(js, 'async function carregarDespesasShopee(){', '/* ── DESPESAS DA SHOPEE: vêm da peça', 'o carregador da Shopee');
      const DESP = recorte(js, 'function _despCk(){', '// d193 — a tabela dos SKUs', 'as despesas do período');
      let periodo = 'A';
      const pend = [];   /* os pedidos à rede, na ordem: cada um responde quando o teste manda */
      const fetch = (url) => new Promise((res) => pend.push({ url, res }));
      const el = { mlbCards: { innerHTML: '' }, shpCards: { innerHTML: '' } };
      const desenhos = [];
      const timers = [];   /* as novas tentativas agendadas (o teste dispara na mão) */
      let renders = 0;
      const ctx = {
        intervalo: () => ({ de: periodo, ate: periodo }), MOD: '/x', fetch, render: () => { renders++; },
        document: { getElementById: (id) => el[id] || null },
        desenharDespesasML: (d) => { desenhos.push('ml:' + d.de); el.mlbCards.innerHTML = 'ml:' + d.de; }, desenharDespesasShopee: (d) => { desenhos.push('shp:' + d.de); el.shpCards.innerHTML = 'shp:' + d.de; },
        window: { __CAPAC: {} }, setTimeout: (fn, ms) => { timers.push({ fn, ms, vivo: true }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].vivo = false; },
      };
      const f = new Function(...Object.keys(ctx), VARS + '\n' + ML + '\n' + SHP + '\n' + DESP + '\nreturn { carregarDespesasML, carregarDespesasShopee, despesasDoPeriodo, envelhecer(ms){ for (const k in _mlbFalha) _mlbFalha[k] -= ms; for (const k in _shpFalha) _shpFalha[k] -= ms; } };')(...Object.values(ctx));
      const valores = { A: [15, 10], B: [1, 1] };
      const responder = (i, falha) => {
        const p = pend.splice(i, 1)[0];
        const per = /de=([A-Z])/.exec(p.url)[1];
        const ml = p.url.includes('/ml-billing-resumo');
        p.res({ status: falha ? 503 : 200, json: async () => falha ? { erro: 'fora' } : (ml
          ? { ok: true, de: per, categorias: { ads: valores[per][0], credito: 99 }, atualizado: '2026-12-15T03:00:00Z' }
          : { ok: true, de: per, carteira: { sai_do_bolso: valores[per][1] }, atualizado: { carteira: '2026-12-15T03:00:00Z' } }) });
      };
      /* envelhece a marca de falha (o teste não espera 1 minuto de verdade) */
      const falhaHa = (ms) => { f.envelhecer(ms); };
      const ler = () => { const d = f.despesasDoPeriodo(); return [d.ml.valor, d.shp.valor, d.parcial]; };
      const carregar = () => { f.carregarDespesasML(); f.carregarDespesasShopee(); };

      carregar();
      assert.deepStrictEqual(ler(), [null, null, true], emp + ': antes da resposta as despesas não são zero — são PARCIAL');
      assert.ok(el.mlbCards.innerHTML.includes('carregando') && el.shpCards.innerHTML.includes('carregando'), emp + ': o detalhe tem que dizer que está carregando');
      while (pend.length) responder(0);
      await espera();
      assert.deepStrictEqual(ler(), [15, 10, false], emp + ': A lido — R$ 15 do ML (sem o crédito) e R$ 10 da Shopee');
      periodo = 'B'; carregar(); while (pend.length) responder(0); await espera();
      assert.deepStrictEqual(ler(), [1, 1, false], emp + ': B lido');
      const d0 = desenhos.length;
      periodo = 'A'; carregar();
      assert.strictEqual(pend.length, 0, emp + ': A já está no cache — não vai à rede de novo');
      assert.deepStrictEqual(ler(), [15, 10, false], emp + ': A092 — voltar a A pelo cache tem que dar as despesas de A (o topo descontava ZERO)');
      assert.deepStrictEqual(desenhos.slice(d0), ['ml:A', 'shp:A'], emp + ': o detalhe de A redesenhado do cache');

      /* a resposta chegando por último: a tela pede um período novo (C) e volta pra A antes de C responder */
      valores.C = [7, 7];
      periodo = 'C'; carregar();
      assert.deepStrictEqual(ler(), [null, null, true], emp + ': C ainda não chegou — PARCIAL');
      periodo = 'A'; carregar();
      const rAntes = renders, dAntes = desenhos.length;
      pend.splice(0).forEach((p) => p.res({ status: 200, json: async () => (p.url.includes('/ml-billing-resumo')
        ? { ok: true, de: 'C', categorias: { ads: 7 }, atualizado: 'x' } : { ok: true, de: 'C', carteira: { sai_do_bolso: 7 }, atualizado: { carteira: 'x' } }) }));
      await espera();
      assert.strictEqual(desenhos.length, dAntes, emp + ': a resposta atrasada de C não pode pintar o detalhe de A');
      assert.strictEqual(renders, rAntes, emp + ': nem refazer o topo de A');
      assert.deepStrictEqual(ler(), [15, 10, false], emp + ': A segue com as despesas de A depois da resposta atrasada');
      periodo = 'C'; carregar();
      assert.strictEqual(pend.length, 0, emp + ': a resposta de C ficou guardada — voltar a C não vai à rede');
      assert.deepStrictEqual(ler(), [7, 7, false], emp + ': C pelo cache');

      /* 503: falha marcada, o detalhe diz, o topo refaz (pra mostrar PARCIAL) e não volta à rede no mesmo minuto */
      periodo = 'D'; valores.D = [3, 3];
      carregar();
      const rD = renders;
      responder(pend.findIndex((p) => p.url.includes('/ml-billing-resumo')), true);
      responder(0);
      await espera();
      const dD = f.despesasDoPeriodo();
      assert.deepStrictEqual([dD.ml.estado, dD.ml.valor, dD.shp.estado, dD.shp.valor, dD.parcial], ['falha', null, 'ok', 3, true], emp + ': A093 — 503 no ML não é zero: ' + JSON.stringify(dD).slice(0, 200));
      assert.ok(el.mlbCards.innerHTML.includes('não consegui ler o faturamento do ML'), emp + ': o detalhe do ML tem que dizer que falhou');
      assert.strictEqual(renders, rD + 2, emp + ': as duas respostas refazem o topo (a falha também — senão ele fica em "carregando")');
      carregar();
      assert.strictEqual(pend.length, 0, emp + ': a falha não pode virar um laço de pedidos (o render chama o carregador)');

      /* Codex #1345: o pedido de E falha DEPOIS de a tela ter ido pra A (a resposta de fora da tela não agenda nada); voltar pra
         E dentro do minuto tem que mostrar a falha de E no detalhe (ficava o de A) e agendar a nova tentativa de E */
      valores.E = [4, 4];
      periodo = 'E'; carregar();
      periodo = 'A'; carregar();
      responder(pend.findIndex((p) => p.url.includes('/ml-billing-resumo')), true);
      responder(0);
      await espera();
      assert.strictEqual(el.mlbCards.innerHTML, 'ml:A', emp + ': a falha de E, fora da tela, não pinta o detalhe de A');
      periodo = 'E'; carregar();
      assert.ok(el.mlbCards.innerHTML.includes('n\u00e3o consegui ler o faturamento do ML'), emp + ': de volta a E, o detalhe do ML tem que dizer que E falhou (ficava o de A): ' + el.mlbCards.innerHTML);
      const vivos = timers.filter((t) => t.vivo);
      assert.strictEqual(vivos.length, 1, emp + ': UMA nova tentativa agendada (a do período na tela): ' + JSON.stringify(timers.map((t) => [t.ms, t.vivo])));
      assert.ok(vivos[0].ms > 0 && vivos[0].ms <= 61000, emp + ': a tentativa vem quando o minuto vencer');
      falhaHa(60001);   /* o minuto venceu */
      vivos[0].fn();
      assert.ok(pend.some((p) => p.url.includes('/ml-billing-resumo') && p.url.includes('de=E')), emp + ': a nova tentativa de E não foi à rede');
      responder(pend.findIndex((p) => p.url.includes('/ml-billing-resumo')));
      await espera();
      assert.deepStrictEqual(ler(), [4, 4, false], emp + ': E recuperado na nova tentativa');
    }

    /* ═══ 1b. 01/01/2027 — o carregador do TikTok, igual: o que as devoluções dele custaram sai do lucro ═══ */
    {
      const codigo = [linha(js, /^let _tkCache = [^\n]+$/m, 'o cache do TikTok'), 'const P0 = new Proxy({}, { get: () => ({ ok: true, categorias: {}, carteira: { sai_do_bolso: 0 }, atualizado: { carteira: 1 } }) }), _mlbCache = P0, _shpCache = P0, _mlbFalha = {}, _shpFalha = {};',
        recorte(js, 'async function carregarDespesasTikTok(){', 'function desenharDespesasTikTok(d){', 'o carregador do TikTok'), recorte(js, 'function _despCk(){', '// d193 — a tabela dos SKUs', 'as despesas do período')].join('\n');
      let periodo = 'A', renders = 0; const pend = [], el = { innerHTML: '' }, timers = [], desenhos = [], ctx = { intervalo: () => ({ de: periodo, ate: periodo }), MOD: '/x', render: () => { renders++; }, document: { getElementById: (id) => (id === 'tkCards' ? el : null) }, desenharDespesasTikTok: (d) => { desenhos.push(d.de); el.innerHTML = 'tk:' + d.de; }, window: {},
        fetch: (url) => new Promise((res) => pend.push({ url, res })), setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {} };
      const f = new Function(...Object.keys(ctx), codigo + '\nreturn { carregar: carregarDespesasTikTok, ler(){ const d = despesasDoPeriodo(); return [d.tk.estado, d.tk.valor, d.parcial]; }, envelhecer(){ for (const k in _tkFalha) _tkFalha[k] -= 60001; } };')(...Object.values(ctx));
      const responde = async (corpo, st) => { const p = pend.shift(); p.res({ status: st || 200, json: async () => (corpo === undefined ? Promise.reject(new Error('x')) : Object.assign({ de: /de=(\w)/.exec(p.url)[1] }, corpo)) }); await espera(); };
      f.carregar(); assert.ok(pend[0].url.startsWith('/x/tiktok-custo-devolucoes?de=A&ate=A')); assert.deepStrictEqual(f.ler(), ['carregando', null, true], emp + ': antes da resposta não é zero'); f.carregar(); assert.strictEqual(pend.length, 1, 'não pede duas vezes');
      await responde({ ok: true, custo_total: 12.5 }); assert.deepStrictEqual([f.ler(), renders, el.innerHTML], [['ok', 12.5, false], 1, 'tk:A'], emp + ': lido, e o topo é refeito');
      periodo = 'B'; f.carregar(); periodo = 'A'; f.carregar(); await responde({ ok: true, custo_total: -3 }); assert.deepStrictEqual([f.ler(), renders, el.innerHTML], [['ok', 12.5, false], 1, 'tk:A'], emp + ': a resposta de B que chega depois não pinta a tela de A'); periodo = 'B'; f.carregar(); assert.deepStrictEqual([f.ler(), pend.length], [['ok', -3, false], 0], emp + ': e fica guardada; custo negativo soma no lucro');
      periodo = 'C'; f.carregar(); await responde({ ok: false, indisponivel: 'cache ausente', custo_total: null }); assert.deepStrictEqual(f.ler(), ['sem_cobertura', null, true], emp + ': sem coleta não é zero'); periodo = 'H'; f.carregar(); await responde({ ok: true, custo_total: 0, nunca_coletou: ['financeiro'] }); assert.deepStrictEqual(f.ler(), ['sem_cobertura', null, true], emp + ': a coleta que nunca terminou bem também não (Codex #2687)'); periodo = 'D'; f.carregar(); await responde({ ok: false, sem_canal: true, indisponivel: 'x', custo_total: null }); assert.deepStrictEqual(f.ler(), ['nao_aplica', 0, false], emp + ': quem não vende no TikTok não tem despesa faltando');
      for (const [per, corpo] of [['E', undefined], ['F', { ok: false, erro: 'caiu', custo_total: null }], ['G', { error: 'not found' }]]) { periodo = per; f.carregar(); await responde(corpo, 500); assert.deepStrictEqual(f.ler(), ['falha', null, true], emp + ': ' + per); assert.ok(el.innerHTML.includes('tento de novo em 1 minuto')); f.carregar(); assert.strictEqual(pend.length, 0, 'não insiste na hora'); }
      f.envelhecer(); timers[timers.length - 1].fn(); assert.strictEqual(pend.length, 1, emp + ': e tenta de novo sozinho'); await responde({ ok: true, custo_total: 1 }); assert.deepStrictEqual(f.ler(), ['ok', 1, false]);
    }

    /* ═══ 2. A093 — os cards de cima em cada estado ═══ */
    {
      const DPm = despesasDaTela(js);
      const util = new Function(BASICO + '\n' + recorte(js, 'function brlMeio(v){', '/* o render pede quando', 'a partição') + '\nreturn { BRL, N, brlMeio, separarTaxaFrete, deOndeVemTaxa, balao };')();
      const cardTF = recorte(js, '(function(){\n      const dp3=despesasDoPeriodo();', '\n    })() +', 'o card Taxas e Fretes') + '\n    })()';
      const cardLB = recorte(js, "    (MC.temCfg\n      ? (function(){", "\n      : '<div class=\"kpi\" style=\"--kc:#64748b;cursor:pointer\"", 'o card do Lucro Bruto').replace("    (MC.temCfg\n      ? ", '');
      const MC = { imp: 10, cus: 40, mc: 40, tar: 10, frV: 0, fRecP: 0, credML: 0 };
      const TF = (est) => { const D = DPm(est); return new Function('despesasDoPeriodo', 'avisoDespParcial', 'usaHist', 'HIST', 'MC', 'fat', 'BRL', 'N', 'separarTaxaFrete', 'brlMeio', 'deOndeVemTaxa', 'balao', 'linhaParcial',
        'return ' + cardTF + ';')(D.despesasDoPeriodo, D.avisoDespParcial, false, null, MC, 100, util.BRL, util.N, util.separarTaxaFrete, util.brlMeio, util.deOndeVemTaxa, util.balao, D.linhaParcial); };
      const LB = (est, usaHist) => { const D = DPm(est); return new Function('usaHist', 'HIST', 'MC', 'fat', 'despesasDoPeriodo', 'avisoDespParcial', 'BRL', '_avMg', '_recMg', 'balao', 'linhaParcial',
        'return ' + cardLB + ';')(!!usaHist, { totais: { margem: 40, faturamento: 100 } }, MC, 100, D.despesasDoPeriodo, D.avisoDespParcial, util.BRL, [], '', util.balao, D.linhaParcial); };
      const casos = [
        [{ ml: { ads: 15 }, shp: 10 }, null, 'R$ 15,00'],
        [{ ml: {}, shp: 0 }, null, 'R$ 40,00'],                              // zero confirmado: sem aviso
        [{ ml: {}, shp: 'nao_aplica' }, null, 'R$ 40,00'],                   // a empresa não usa a Shopee: sem aviso
        [{ ml: 'carregando', shp: 0 }, 'despesas do ML carregando\u2026', 'R$ 40,00'],
        [{ ml: 'falha', shp: 0 }, 'despesas do ML não consegui ler', 'R$ 40,00'],
        [{ ml: {}, shp: 'falha' }, 'despesas da Shopee não consegui ler', 'R$ 40,00'],
        /* 01/01/2027: o custo das devoluções do TikTok */
        [{ ml: { ads: 15 }, shp: 10, tk: 5 }, null, 'R$ 10,00'], [{ ml: {}, shp: 0, tk: -5 }, null, 'R$ 45,00'], [{ ml: {}, shp: 0, tk: 'nao_aplica' }, null, 'R$ 40,00'],
        [{ ml: {}, shp: 0, tk: 'falha' }, 'devoluções do TikTok não consegui ler', 'R$ 40,00'], [{ ml: {}, shp: 0, tk: 'sem_cobertura' }, 'devoluções do TikTok ainda não coletadas', 'R$ 40,00'],
        [{ ml: 'sem_cobertura', shp: 'sem_cobertura' }, 'despesas do ML ainda não coletadas · despesas da Shopee ainda não coletadas', 'R$ 40,00'],
      ];
      for (const [est, aviso, lucro] of casos) {
        const tf = TF(est), lb = LB(est), lbH = LB(est, true);
        const tem = (h) => h.includes('⚠ total PARCIAL</span> — ' + aviso + '</div>') && h.split('<button')[0].includes('<div class="tfDe"><span class="warn">⚠ total PARCIAL</span></div>') && h.includes('class="blB al"');   /* 28/12: qual fonte falta vai no balão; o PARCIAL segue à vista no card */
        if (aviso) {
          assert.ok(tem(tf) && tem(lb), emp + ': A093 — os dois cards têm que dizer PARCIAL e qual fonte falta (' + JSON.stringify(est) + '):\n' + tf + '\n' + lb);
          assert.ok(!lbH.includes('histórico completo') && tem(lbH), emp + ': com fonte faltando o Lucro Bruto não diz "histórico completo": ' + lbH);
        } else {
          assert.ok(!tf.includes('PARCIAL') && !lb.includes('PARCIAL'), emp + ': sem fonte faltando não há aviso (' + JSON.stringify(est) + '): ' + lb);
          assert.ok(lbH.includes('histórico completo'), emp + ': com tudo lido o período longo segue dizendo "histórico completo"');
        }
        { const quais = [est.ml && Object.keys(est.ml).length && typeof est.ml === 'object' ? 'ML' : '', est.shp > 0 ? 'Shopee' : '', typeof est.tk === 'number' && est.tk ? 'TikTok' : ''].filter(Boolean), diz = quais.length ? ' − despesas ' + quais.join(', ').replace(/, ([^,]*)$/, ' e $1') : ''; assert.ok(lb.includes('<div class="s">venda − imposto − comissão − frete − custo' + diz + '</div>'), emp + ': o card diz de quem são as despesas que descontou (' + diz + '): ' + lb); }
        if (typeof est.tk === 'number') assert.ok(tf.includes('<span class="nq">' + util.BRL(10 + (est.ml.ads || 0) + est.shp + est.tk) + '</span>'), emp + ': as taxas levam o que o lucro descontou: ' + tf);
        if (typeof est.tk === 'number') assert.ok(tf.includes('<span>devoluções do TikTok</span><b>' + util.BRL(est.tk) + '</b>'), emp + ': e o balão das taxas mostra a parte do TikTok: ' + tf);
        assert.ok(lb.includes('>' + lucro + '<'), emp + ': o lucro do caso ' + JSON.stringify(est) + ' tinha que ser ' + lucro + ': ' + lb);
      }
    }

    /* ═══ 3. A094/A095/A096 — o topo (MC) e o pedido (calcPL) pela mesma decisão do frete ═══ */
    {
      const pecas = [linha(js, /^const DEFAULT_FLEX = [^\n]+$/m, 'o DEFAULT_FLEX'), linha(js, /^const flexDe = [^\n]+(?:\n[^\n]+)*?\n};$/m, 'o flexDe'),
        linha(js, /^const CANAIS_CFG = [^\n]+$/m, 'os canais'), linha(js, /^const canalKey = [^\n]+$/m, 'o canalKey'),
        recorte(js, 'function freteDoPedido(h){', '/* 14/12 (o Diego:', 'a decisão do frete')].join('\n');
      const mcSrc = recorte(js, '  const MC = (function(){', '\n  })();', 'o cálculo dos cards (MC)') + '\n  })();';
      const plSrc = recorte(js, 'function calcPL(h){', '\nlet _bqTimer', 'o cálculo do pedido (calcPL)');
      const rodar = (h, taxas) => new Function('TODOS', 'SKUINFO', 'CFG', 'aliqDe', 'diaVenda', 'tarifaEstimadaTikTok', 'nomeCanal', '_plMLFee', 'h',
        require('./_imposto-da-tela') + pecas + '\n' + mcSrc + '\n' + plSrc + '\nconst p = calcPL(h); return { MC, p };')([h], {}, { taxas: taxas || { outro: 1 }, aliquotas: {}, flex: {} }, () => 10, () => '2026-12-01', () => null, (k) => k, {}, h);
      const item = { valor: 100, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100 }] };
      const r2 = (v) => Math.round(v * 100) / 100;
      const bate = (nome, h, esperado, frete, taxas) => {
        const { MC, p } = rodar(Object.assign({}, item, h), taxas);
        assert.deepStrictEqual([r2(MC.mc), r2(p.mc)], [esperado, esperado], emp + ': ' + nome + ' — o topo e o pedido têm que dar R$ ' + esperado + ' (deu topo ' + MC.mc + ', pedido ' + p.mc + ')');
        if (frete) assert.deepStrictEqual([r2(MC.frV), r2(MC.frEmb)], frete, emp + ': ' + nome + ' — o frete (que sai da margem, que já veio no repasse) tinha que ser ' + frete + ': ' + JSON.stringify([MC.frV, MC.frEmb]));
        return p;
      };
      const mag = bate('A094 Magalu provisória', { marketplace: 'magalu', tarifa_ml: 10, mag_frete_copart: 8, mag_frete_fonte: 'prov' }, 32, [8, 0]);
      assert.deepStrictEqual([mag.frFonte, mag.magFreteFonte], ['magalu', 'prov'], emp + ': o pedido segue marcando a estimativa da Magalu');
      bate('Magalu liquidada (repasse já líquido do frete: não desconta de novo)', { marketplace: 'magalu', tarifa_ml: 10, mag_frete_copart: 8, mag_frete_fonte: 'real', renda_canal: 72 }, 22, [0, 8]);
      /* (Codex, #1741) coparticipação ZERO liquidada é fato: o frete do Bling (frete_mkt, o do comprador) não sai da margem */
      const mz = bate('Magalu liquidada com coparticipação zero e frete_mkt no Bling', { marketplace: 'magalu', tarifa_ml: 10, mag_frete_copart: 0, mag_frete_fonte: 'real', frete_mkt: 12.9, renda_canal: 80 }, 30, [0, 0]);
      assert.strictEqual(mz.frFonte, 'magalu', emp + ': o zero liquidado é a fonte do frete (não cai no Bling)');
      /* 26/12: o zero PREVISTO (o Vapt, que não paga coparticipação) também é o frete: 100 − 10 − 10 − 40; sem saber ('sem'), o do Bling continua valendo */
      const mv = bate('Magalu Vapt ainda aberta, com frete_mkt no Bling', { marketplace: 'magalu', tarifa_ml: 10, mag_frete_copart: 0, mag_frete_fonte: 'prov', frete_mkt: 12.9 }, 40, [0, 0]);
      assert.deepStrictEqual([mv.frFonte, mv.magFreteFonte], ['magalu', 'prov'], emp + ': o zero previsto do Vapt caiu no frete do Bling');
      bate('Magalu sem previsão, com frete_mkt no Bling', { marketplace: 'magalu', tarifa_ml: 10, mag_frete_copart: 0, mag_frete_fonte: 'sem', frete_mkt: 12.9 }, 27.1, [12.9, 0]);
      const shp = { marketplace: 'shopee', escrow_final: 1, renda_canal: 80 };
      const s1 = bate('A095 Shopee fechada com o frete do Bling repetido', Object.assign({ tarifa_ml: 12, frete_mkt: 8, frete_vendedor_shopee: 8 }, shp), 30, [0, 8]);
      assert.strictEqual(s1.frFonte, 'escrow', emp + ': com o escrow fechado o frete é o do escrow, não o do Bling');
      bate('A095 Shopee fechada sem o frete do Bling', Object.assign({ tarifa_ml: 12, frete_vendedor_shopee: 8 }, shp), 30, [0, 8]);
      bate('A096 Shopee com repasse e sem tarifa nem % do canal', shp, 30, [0, 0]);
      /* o motoboy do Flex é serviço de fora: continua saindo da margem mesmo com o escrow fechado */
      const fx = bate('Shopee Flex fechada (o motoboy sai)', Object.assign({ flex: true, tarifa_ml: 12, frete_vendedor_shopee: 8 }, shp), 21, [9, 8]);   /* Codex #1345: o frete do escrow segue sendo frete (8) além do motoboy (9) */
      assert.strictEqual(fx.frFonte, 'flex', emp + ': no Flex o frete é o do motoboy');
      /* escrow ainda aberto: o frete do Bling continua valendo (não há repasse fechado que o contenha) */
      bate('Shopee de escrow aberto', { marketplace: 'shopee', tarifa_ml: 12, frete_mkt: 8 }, 30, [8, 0]);
      bate('ML com frete do envio', { marketplace: 'mercadolivre', tarifa_ml: 12, frete_ml: 9 }, 29, [9, 0]);
    }
  }
  console.log('ok — o lucro do topo (as três empresas): voltar ao período dá as mesmas despesas e a resposta atrasada não pinta a tela; fonte carregando, fora do ar ou sem coleta = "total PARCIAL" nos dois cards (zero confirmado e canal que a empresa não usa, não); topo e pedido com a mesma decisão do frete (Magalu provisória 32, Shopee fechada 30 com e sem o frete do Bling, sem tarifa 30, Flex com o motoboy)');
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
