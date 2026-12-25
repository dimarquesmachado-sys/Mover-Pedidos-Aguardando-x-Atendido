/* ESTEIRA — AS MARGENS ABERTAS, EMBAIXO DA LINHA (Toolbox 2.1.40, 25/12/2026). O dono: "73% em verde sem explicar nada, sem mostrar
   nada, o q é frete, comissão, taxa, complica. e pra mlivre, que tem clássico e premium de anúncios, teria q mostrar ambos. Ou cria um
   botão pra mostrar TODAS MC ou um ali no final … que mostra só da linha as MC" · "eu não achei a calculadora de preços. onde fica?".
   A célula mostra só o resultado; quem quer o porquê abre a linha (🧮 margens) ou todas (🧮 Ver todas as margens): uma linha por canal
   com preço, taxas, frete, imposto, custo e o que sobra, no preço que está na grade. O campo "testar um preço em todas" troca o
   preço só ali — SIMULAÇÃO, nada é gravado. A conta é do servidor (rota margem-do-produto), a mesma da célula e com a mesma fila
   (a resposta que a célula já tem não é pedida de novo). O scripts/teste-toolbox-esteira-calc.js roda as peças de verdade. */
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
      out.push({ nome: nome, preco: n2(x.preco), taxas: n2(k.tarifa), detalhe: detalhe || '', frete: n2(k.frete), imposto: n2(k.imposto), custo: n2(k.custo), sobra: n2(x.mc), pct: n2(x.mc_pct), aviso: aviso || '' });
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
      linha(p[0], p[1], p[1] && p[1].partes ? p[1].partes.map(function (q) { return q.nome + ' ' + reais(q.valor); }).join(' + ') : '', p[1] && p[1].aproximado ? '\u2248 ' + p[1].aproximado : '');
    });
    return out;
  }

  function esteiraTabelaDaCalc(linhas) {
    var th = ['Canal', 'Preço', 'Taxas', 'Frete', 'Imposto', 'Custo', 'Lucro (MC)', 'Margem'].map(function (t, i) { return '<th' + (i ? '' : ' class="e"') + '>' + t + '</th>'; }).join('');
    return '<div class="g-calc-rola"><table class="g-calc-t"><thead><tr>' + th + '</tr></thead><tbody>' + linhas.map(function (l) {
      if (l.falta) return '<tr><td class="e">' + esc(l.nome) + '</td><td colspan="7" class="falta">falta: ' + esc(l.falta) + '</td></tr>';
      var cl = l.sobra == null ? '' : l.sobra < 0 ? 'neg' : (l.pct < 10 ? 'fina' : 'ok');
      return '<tr><td class="e">' + esc(l.nome) + (l.aviso ? '<small>' + esc(l.aviso) + '</small>' : '') + '</td><td>' + reais(l.preco) + '</td><td>' + reais(l.taxas) + (l.detalhe ? '<small>' + esc(l.detalhe) + '</small>' : '') + '</td><td>' + reais(l.frete) +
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

  /* as respostas de cada canal (uma consulta por canal, da fila das células) → uma resposta só. O canal que falhou diz por quê. */
  function esteiraJuntarRespostas(lista) {
    var d = { canais: {} };
    (lista || []).forEach(function (x) {
      var r = x.r;
      if (!r || r.ok !== true || !r.dados) { d.canais[x.canal] = { ok: false, falta: [(r && r.motivo) || 'a extensão não respondeu (recarregue a página)'] }; return; }
      ['custo', 'peso_g', 'aliquota'].forEach(function (k) { if (!d[k] && r.dados[k]) d[k] = r.dados[k]; });
      d.canais[x.canal] = (r.dados.canais && r.dados.canais[x.canal]) || { ok: false, falta: ['o servidor não devolveu este canal'] };
    });
    return d;
  }
  /* o preço de cada canal: o dele na grade; canal sem preço usa o primeiro que houver (é pra comparar); sem nenhum, {} */
  function esteiraPrecosDaLinha(porCanal) {
    var canais = ['ml', 'shopee', 'tiktok', 'magalu'], c = porCanal || {}, ref = null, out = {};
    canais.concat(Object.keys(c)).forEach(function (k) { if (ref == null && c[k] > 0) ref = c[k]; });
    if (ref != null) canais.forEach(function (k) { out[k] = c[k] > 0 ? c[k] : ref; });
    return out;
  }

  /* monta o detalhe dentro de `caixa`. amb: { precos() → {canal: preço}, consultar(precos) → Promise da resposta junta, semTaxas: [nomes],
     precoNum, depois, cancelar }. → { atualizar(esperaMs) } — o pedido mais novo vence. */
  function esteiraMontarDetalhe(caixa, amb) {
    caixa.innerHTML = '<div class="g-calc-q"><label class="g-calc-p">\uD83E\uDDEE Testar um preço em todas: R$ <input class="g-calc-teste" inputmode="decimal" placeholder="usa os da grade"></label><div class="g-calc-corpo"></div></div>';
    var corpo = caixa.querySelector('.g-calc-corpo'), inp = caixa.querySelector('.g-calc-teste'), vez = 0, relogio = null;
    function calcular() {
      var minha = ++vez, teste = amb.precoNum(inp.value), precos = teste > 0 ? { ml: teste, shopee: teste, tiktok: teste, magalu: teste } : esteiraPrecosDaLinha(amb.precos());
      if (!Object.keys(precos).length) { corpo.innerHTML = '<div class="g-calc-dica">Digite um preço acima (ou em qualquer loja da linha) pra ver quanto sobra em cada marketplace.</div>'; return Promise.resolve(); }
      corpo.innerHTML = '<div class="g-calc-dica">Calculando…</div>';
      return amb.consultar(precos).then(function (d) { return d; }, function () { return esteiraJuntarRespostas([{ canal: 'ml', r: null }]); }).then(function (d) {
        if (minha !== vez) return;
        corpo.innerHTML = esteiraTabelaDaCalc(esteiraLinhasDaCalc(d)) + '<div class="g-calc-dica">' + esc(esteiraRodapeDaCalc(d)) + (amb.semTaxas && amb.semTaxas.length ? '<br>Ainda sem a tabela de taxas: ' + esc(amb.semTaxas.join(', ')) : '') + '</div>';
      });
    }
    function atualizar(esperaMs) { vez++; amb.cancelar(relogio); if (esperaMs > 0) relogio = amb.depois(calcular, esperaMs); else return calcular(); }
    inp.addEventListener('input', function () { atualizar(600); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') atualizar(0); });
    return { atualizar: atualizar, pronto: calcular() };
  }
  var CSS = '#gradeTbl tr.g-det,#gradeTbl tr.g-det:hover{background:#0f131b}#gradeTbl tr.g-det>td{border-top:0;padding:0 10px 10px;white-space:normal}.g-calc-q{position:sticky;left:10px;width:min(960px,calc(100vw - 40px));box-sizing:border-box;background:#171a22;border:1px solid #2a4a6a;border-radius:8px;padding:8px 12px}' +
    '.g-calc-p{display:block;margin-bottom:6px;font-size:12px;color:#c9cdd6}.g-calc-p input{width:130px;background:#0d1117;border:1px solid #3b82f6;border-radius:6px;color:#e7e9ee;font-size:13px;font-weight:700;padding:4px 8px;text-align:right}' +
    '.g-calc-rola{overflow-x:auto}.g-calc-t{color:#e7e9ee;border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}#gradeTbl .g-calc-t th,#gradeTbl .g-calc-t td{position:static;background:none;padding:5px 8px;text-align:right;border:0;border-bottom:1px solid #2a2f3a;white-space:nowrap;vertical-align:top}#gradeTbl .g-calc-t th{color:#9aa2b1;font-weight:600;font-size:11px}#gradeTbl .g-calc-t tr{background:none}' +
    '#gradeTbl .g-calc-t .e{text-align:left}.g-calc-t small{display:block;color:#8b93a3;font-size:10px;white-space:normal;max-width:190px;margin-left:auto}.g-calc-t td.e small{color:#f0b429;margin-left:0}.g-calc-t td>b{font-size:14px}.g-calc-t .ok{color:#4ade80}.g-calc-t .fina{color:#f0b429}.g-calc-t .neg{color:#ef4444}#gradeTbl .g-calc-t .falta{color:#f0b429;text-align:left;white-space:normal}.g-calc-dica{color:#8b93a3;font-size:11px;margin-top:6px}';

  var tudo = { esteiraLinhasDaCalc: esteiraLinhasDaCalc, esteiraTabelaDaCalc: esteiraTabelaDaCalc, esteiraRodapeDaCalc: esteiraRodapeDaCalc, esteiraJuntarRespostas: esteiraJuntarRespostas, esteiraPrecosDaLinha: esteiraPrecosDaLinha, esteiraMontarDetalhe: esteiraMontarDetalhe, ESTEIRA_CALC_CSS: CSS };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
