/* ESTEIRA — AS MARGENS ABERTAS, EMBAIXO DA LINHA (Toolbox 2.1.40, 25/12/2026). O dono: "73% em verde sem explicar nada, sem mostrar
   nada, o q é frete, comissão, taxa, complica. e pra mlivre, que tem clássico e premium de anúncios, teria q mostrar ambos. Ou cria um
   botão pra mostrar TODAS MC ou um ali no final … que mostra só da linha as MC" · "eu não achei a calculadora de preços. onde fica?".
   A célula mostra só o resultado; quem quer o porquê abre a linha (🧮 margens) ou todas (🧮 Ver todas as margens): uma linha por canal
   com preço, taxas, frete, imposto, custo e o que sobra, no preço que está na grade. O campo "testar um preço em todas" troca o
   preço só ali — SIMULAÇÃO, nada é gravado. A conta é do servidor (rota margem-do-produto), a mesma da célula e com a mesma fila
   (a resposta que a célula já tem não é pedida de novo).
   2.1.44 — o dono: "se eu quero de repente pensar se vendo a 77,90 ou a 99,90, muda aquela questão do frete das taxas … pq a regra muda": o segundo
   campo COMPARA dois preços lado a lado, a tabela diz a faixa que valeu, e o frete da Shopee e do TikTok aparece como "já na taxa" (era R$ 0,00). O scripts/teste-toolbox-esteira-calc.js roda as peças de verdade. */
(function (raiz) {
  'use strict';
  var n2 = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
  function reais(v) { if (n2(v) == null) return '—'; var p = Math.abs(v).toFixed(2).split('.'); return (v < 0 ? '\u2212' : '') + 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function pct(v) { return n2(v) == null ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* a resposta do servidor → uma linha por canal. O que falta fica dito em `falta` e NÃO tem número. */
  function esteiraLinhasDaCalc(dados) {
    var c = (dados && dados.canais) || {}, out = [];
    var linha = function (nome, x, detalhe, aviso) {
      if (!x) return;
      if (!x.ok) { out.push({ nome: nome, falta: (x.falta || ['dado']).join('; ') }); return; }
      var k = x.componentes || {};
      out.push({ nome: nome, preco: n2(x.preco), taxas: n2(k.tarifa), detalhe: detalhe || '', frete: n2(k.frete), freteNaTaxa: x.frete_na_taxa === true, imposto: n2(k.imposto), custo: n2(k.custo), sobra: n2(x.mc), pct: n2(x.mc_pct), aviso: aviso || '' });
    };
    var ml = c.ml;
    if (ml) {
      var previsto = ml.categoria_prevista ? '\u2248 categoria prevista pelo nome' + (ml.categoria_prevista.nome ? ': ' + ml.categoria_prevista.nome : '') : '';
      [['Mercado Livre · Clássico', ml.classico], ['Mercado Livre · Premium', ml.premium]].forEach(function (p) {
        var t = p[1];
        linha(p[0], t || { ok: false, falta: ml.falta }, t && t.ok ? pct(t.tarifa_pct) + (t.tarifa_fixa > 0 ? ' + ' + reais(t.tarifa_fixa) : '') : '', previsto);
      });
    }
    [['Shopee', c.shopee], ['TikTok Shop', c.tiktok], ['Magalu', c.magalu]].forEach(function (p) {
      linha(p[0], p[1], p[1] && p[1].partes ? (p[1].faixa ? 'faixa ' + p[1].faixa + ': ' : '') + p[1].partes.map(function (q) { return q.nome + ' ' + reais(q.valor); }).join(' + ') : '', p[1] && p[1].aproximado ? '\u2248 ' + p[1].aproximado : '');
    });
    return out;
  }

  function textoDoFrete(l) { return l.freteNaTaxa && !l.frete ? '<span class="na-taxa" title="Este marketplace não cobra o frete à parte: ele já está na comissão">já na taxa</span>' : reais(l.frete); }
  /* dois preços lado a lado: o que muda de um pro outro em cada canal. a e b: as linhas de esteiraLinhasDaCalc */
  function esteiraTabelaComparada(a, b, nomeA, nomeB) {
    var cab = function (n) { return '<th colspan="4" class="lado">' + esc(n) + '</th>'; }, sub = ['Preço', 'Taxas', 'Frete', 'Lucro (MC)'].map(function (t, i) { return '<th' + (i ? '' : ' class="lado"') + '>' + t + '</th>'; }).join('');
    var cor = function (l) { return l.sobra == null ? '' : l.sobra < 0 ? 'neg' : (l.pct < 10 ? 'fina' : 'ok'); };
    var lado = function (l) {
      if (!l) return '<td colspan="4" class="lado">—</td>';
      if (l.falta) return '<td colspan="4" class="falta lado">falta: ' + esc(l.falta) + '</td>';
      return '<td class="lado">' + reais(l.preco) + '</td><td title="' + esc(l.detalhe) + '">' + reais(l.taxas) + '</td><td>' + textoDoFrete(l) + '</td><td class="' + cor(l) + '"><b>' + reais(l.sobra) + '</b><small>' + pct(l.pct) + '</small></td>';
    };
    return '<div class="g-calc-rola"><table class="g-calc-t"><thead><tr><th class="e"></th>' + cab(nomeA) + cab(nomeB) + '<th class="lado"></th></tr><tr><th class="e">Canal</th>' + sub + sub + '<th class="lado">Diferença</th></tr></thead><tbody>' + a.map(function (l) {
      var o = b.filter(function (x) { return x.nome === l.nome; })[0], d = o && l.sobra != null && o.sobra != null ? Math.round((o.sobra - l.sobra) * 100) / 100 : null;
      return '<tr><td class="e">' + esc(l.nome) + (l.aviso ? '<small>' + esc(l.aviso) + '</small>' : '') + '</td>' + lado(l) + lado(o) + '<td class="lado ' + (d == null || !d ? '' : d > 0 ? 'ok' : 'neg') + '"><b>' + (d > 0 ? '+' : '') + reais(d) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function esteiraTabelaDaCalc(linhas) {
    var th = ['Canal', 'Preço', 'Taxas', 'Frete', 'Imposto', 'Custo', 'Lucro (MC)', 'Margem'].map(function (t, i) { return '<th' + (i ? '' : ' class="e"') + '>' + t + '</th>'; }).join('');
    return '<div class="g-calc-rola"><table class="g-calc-t"><thead><tr>' + th + '</tr></thead><tbody>' + linhas.map(function (l) {
      if (l.falta) return '<tr><td class="e">' + esc(l.nome) + '</td><td colspan="7" class="falta">falta: ' + esc(l.falta) + '</td></tr>';
      var cl = l.sobra == null ? '' : l.sobra < 0 ? 'neg' : (l.pct < 10 ? 'fina' : 'ok');
      return '<tr><td class="e">' + esc(l.nome) + (l.aviso ? '<small>' + esc(l.aviso) + '</small>' : '') + '</td><td>' + reais(l.preco) + '</td><td>' + reais(l.taxas) + (l.detalhe ? '<small>' + esc(l.detalhe) + '</small>' : '') + '</td><td>' + textoDoFrete(l) +
        '</td><td>' + reais(l.imposto) + '</td><td>' + reais(l.custo) + '</td><td class="' + cl + '"><b>' + reais(l.sobra) + '</b></td><td class="' + cl + '"><b>' + pct(l.pct) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function esteiraRodapeDaCalc(d) {
    var f = [];
    if (d && d.custo && d.custo.valor != null) f.push('Custo: ' + d.custo.fonte);
    if (d && d.peso_g && d.peso_g.valor != null) f.push('Peso: ' + String(Math.round(d.peso_g.valor) / 1000).replace('.', ',') + ' kg (' + d.peso_g.fonte + ')');
    if (d && d.aliquota && d.aliquota.valor != null) f.push('Imposto: ' + pct(d.aliquota.valor) + (d.aliquota.usada_de ? ' (de ' + d.aliquota.usada_de + ')' : ''));
    f.push('Não entra: Ads, afiliado, campanha, cupom e motoboy do Flex');
    return f.join(' · ');
  }

  /* as respostas de cada canal (uma consulta por canal, da fila das células) → uma resposta só. O canal que falhou diz por quê.
     No Mercado Livre cada tipo tem o preço dele: `ml_c` (Clássico) e `ml_p` (Premium) — de cada consulta vale só o lado dela. */
  function esteiraJuntarRespostas(lista) {
    var d = { canais: {} };
    (lista || []).forEach(function (x) {
      var r = x.r, lado = x.canal === 'ml_c' ? 'classico' : x.canal === 'ml_p' ? 'premium' : null, canal = lado ? 'ml' : x.canal, c;
      if (!r || r.ok !== true || !r.dados) c = { ok: false, falta: [(r && r.motivo) || 'a extensão não respondeu (recarregue a página)'] };
      else {
        ['custo', 'peso_g', 'aliquota'].forEach(function (k) { if (!d[k] && r.dados[k]) d[k] = r.dados[k]; });
        c = (r.dados.canais && r.dados.canais[canal]) || { ok: false, falta: ['o servidor não devolveu este canal'] };
      }
      if (!lado) { d.canais[canal] = c; return; }
      var m = d.canais.ml = d.canais.ml || {};
      if (c.categoria_prevista) m.categoria_prevista = c.categoria_prevista;
      m[lado] = c[lado] || { ok: false, falta: c.falta || ['sem dado'] };
    });
    return d;
  }
  /* o preço de cada canal: o dele na grade; canal sem preço usa o primeiro que houver (é pra comparar); sem nenhum, {} */
  var CANAIS = ['ml_c', 'ml_p', 'shopee', 'tiktok', 'magalu'];
  function esteiraPrecosDaLinha(porCanal) {
    var c = porCanal || {}, ref = null, out = {};
    CANAIS.concat(Object.keys(c)).forEach(function (k) { if (ref == null && c[k] > 0) ref = c[k]; });
    if (ref != null) CANAIS.forEach(function (k) { out[k] = c[k] > 0 ? c[k] : ref; });
    return out;
  }
  function todosA(preco) { var o = {}; CANAIS.forEach(function (k) { o[k] = preco; }); return o; }

  /* monta o detalhe dentro de `caixa`. amb: { precos() → {canal: preço}, consultar(precos) → Promise da resposta junta, semTaxas: [nomes],
     precoNum, depois, cancelar }. → { atualizar(esperaMs) } — o pedido mais novo vence. */
  function esteiraMontarDetalhe(caixa, amb) {
    caixa.innerHTML = '<div class="g-calc-q"><div class="g-calc-p"><label>\uD83E\uDDEE Testar um pre\u00e7o em todas: R$ <input class="g-calc-teste" inputmode="decimal" placeholder="usa os da grade"></label> <label>e comparar com: R$ <input class="g-calc-outro" inputmode="decimal" placeholder="outro pre\u00e7o"></label></div><div class="g-calc-corpo"></div></div>';
    var corpo = caixa.querySelector('.g-calc-corpo'), inp = caixa.querySelector('.g-calc-teste'), outro = caixa.querySelector('.g-calc-outro'), vez = 0, relogio = null;
    var falhou = function () { return esteiraJuntarRespostas([{ canal: 'ml', r: null }]); };
    function calcular() {
      var minha = ++vez, teste = amb.precoNum(inp.value), segundo = amb.precoNum(outro.value), precos = teste > 0 ? todosA(teste) : esteiraPrecosDaLinha(amb.precos());
      if (!Object.keys(precos).length) { corpo.innerHTML = '<div class="g-calc-dica">Digite um preço acima (ou em qualquer loja da linha) pra ver quanto sobra em cada marketplace.</div>'; return Promise.resolve(); }
      corpo.innerHTML = '<div class="g-calc-dica">Calculando…</div>';
      return Promise.all([precos].concat(segundo > 0 ? [todosA(segundo)] : []).map(function (p) { return amb.consultar(p).then(function (d) { return d; }, falhou); })).then(function (r) {
        if (minha !== vez) return;
        var d = r[0], l = esteiraLinhasDaCalc(d);
        corpo.innerHTML = (r[1] ? esteiraTabelaComparada(l, esteiraLinhasDaCalc(r[1]), teste > 0 ? 'Vendendo a ' + reais(teste) : 'Nos preços da grade', 'Vendendo a ' + reais(segundo)) : esteiraTabelaDaCalc(l)) +
          '<div class="g-calc-dica">' + esc(esteiraRodapeDaCalc(d)) + (amb.semTaxas && amb.semTaxas.length ? '<br>Ainda sem a tabela de taxas: ' + esc(amb.semTaxas.join(', ')) : '') + '</div>';
      });
    }
    function atualizar(esperaMs) { vez++; amb.cancelar(relogio); if (esperaMs > 0) relogio = amb.depois(calcular, esperaMs); else return calcular(); }
    [inp, outro].forEach(function (c) {
      c.addEventListener('input', function () { atualizar(600); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter') atualizar(0); });
    });
    return { atualizar: atualizar, pronto: calcular() };
  }
  var CSS = '#gradeTbl tr.g-det,#gradeTbl tr.g-det:hover{background:#0f131b}#gradeTbl tr.g-det>td{border-top:0;padding:0 10px 10px;white-space:normal}.g-calc-q{position:sticky;left:10px;width:min(960px,calc(100vw - 40px));box-sizing:border-box;background:#171a22;border:1px solid #2a4a6a;border-radius:8px;padding:8px 12px}' +
    '.g-calc-p{display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:6px;font-size:12px;color:#c9cdd6}.g-calc-p input{width:130px;background:#0d1117;border:1px solid #3b82f6;border-radius:6px;color:#e7e9ee;font-size:13px;font-weight:700;padding:4px 8px;text-align:right}' +
    '#gradeTbl .g-calc-t .lado{border-left:1px solid #2a4a6a}#gradeTbl .g-calc-t th.lado[colspan]{text-align:center;color:#e7e9ee}.g-calc-t .na-taxa{color:#9aa2b1;cursor:help}.g-calc-rola{overflow-x:auto}.g-calc-t{color:#e7e9ee;border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}#gradeTbl .g-calc-t th,#gradeTbl .g-calc-t td{position:static;background:none;padding:5px 8px;text-align:right;border:0;border-bottom:1px solid #2a2f3a;white-space:nowrap;vertical-align:top}#gradeTbl .g-calc-t th{color:#9aa2b1;font-weight:600;font-size:11px}#gradeTbl .g-calc-t tr{background:none}' +
    '#gradeTbl .g-calc-t .e{text-align:left}.g-calc-t small{display:block;color:#8b93a3;font-size:10px;white-space:normal;max-width:190px;margin-left:auto}.g-calc-t td.e small{color:#f0b429;margin-left:0}.g-calc-t td>b{font-size:14px}.g-calc-t .ok{color:#4ade80}.g-calc-t .fina{color:#f0b429}.g-calc-t .neg{color:#ef4444}#gradeTbl .g-calc-t .falta{color:#f0b429;text-align:left;white-space:normal}.g-calc-dica{color:#8b93a3;font-size:11px;margin-top:6px}';

  var tudo = { esteiraLinhasDaCalc: esteiraLinhasDaCalc, esteiraTabelaDaCalc: esteiraTabelaDaCalc, esteiraTabelaComparada: esteiraTabelaComparada, esteiraRodapeDaCalc: esteiraRodapeDaCalc, esteiraJuntarRespostas: esteiraJuntarRespostas, esteiraPrecosDaLinha: esteiraPrecosDaLinha, esteiraMontarDetalhe: esteiraMontarDetalhe, ESTEIRA_CALC_CSS: CSS };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
