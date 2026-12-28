/* ESTEIRA — AS MARGENS ABERTAS, EMBAIXO DA LINHA (Toolbox 2.1.40, 25/12/2026). O dono: "73% em verde sem explicar nada, sem mostrar
   nada, o q é frete, comissão, taxa, complica. e pra mlivre, que tem clássico e premium de anúncios, teria q mostrar ambos. Ou cria um
   botão pra mostrar TODAS MC ou um ali no final … que mostra só da linha as MC" · "eu não achei a calculadora de preços. onde fica?".
   A célula mostra só o resultado; quem quer o porquê abre a linha (🧮 margens) ou todas (🧮 Ver todas as margens): uma linha por canal
   com preço, taxas, frete, imposto, custo e o que sobra, no preço que está na grade. O campo "testar um preço em todas" troca o
   preço só ali — SIMULAÇÃO, nada é gravado. A conta é do servidor (rota margem-do-produto), a mesma da célula e com a mesma fila
   (a resposta que a célula já tem não é pedida de novo).
   2.1.44 — o dono: "se eu quero de repente pensar se vendo a 77,90 ou a 99,90, muda aquela questão do frete das taxas … pq a regra muda": o segundo
   campo COMPARA dois preços lado a lado, a tabela diz a faixa que valeu, e o frete da Shopee e do TikTok aparece como "já na taxa" (era R$ 0,00).
   2.1.45 — o dono, dos dois campos de cima ("usa os da grade", "e comparar com"): "tá confuso, quem nunca mexeu não vai saber do q se trata. que
   preços? e comparar com o q depois?" → uma frase diz o que a tabela é; um campo só, "E se eu vender por outro preço?", põe os preços da grade ao lado do
   preço digitado; o segundo preço só aparece pra quem pede. E cada canal com entrega própria ganhou a linha do FLEX (o nosso motoboy).
   2.1.46 (25/12) — a AMAZON, com as páginas oficiais que o dono mandou: a linha dela é pelo DBA (a gente embala, ela entrega) e, embaixo, a do FULL (FBA).
   2.1.56 (28/12) — o dono: "faz considerar o desconto de 50% na nossa esteira!": a linha do Magalu conta com o frete pela metade e, embaixo, enquanto a loja
   não tem o desconto, vem a do frete CHEIO.
   O scripts/teste-toolbox-esteira-calc.js roda as peças de verdade. */
(function (raiz) {
  'use strict';
  var n2 = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
  function reais(v) { if (n2(v) == null) return '—'; var p = Math.abs(v).toFixed(2).split('.'); return (v < 0 ? '\u2212' : '') + 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function pct(v) { return n2(v) == null ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* um valor, ou dois ([de, ate], do menor pro maior: o Flex do ML depende da distância do comprador) */
  function dePraAte(v, f) { if (!Array.isArray(v)) return f(v); var l = v.slice().sort(function (a, b) { return a - b; }); return l[0] === l[l.length - 1] ? f(l[0]) : f(l[0]) + ' a ' + f(l[l.length - 1]); }
  function primeiro(v) { return Array.isArray(v) ? v[0] : v; }

  /* a resposta do servidor → uma linha por canal, e logo abaixo a do FLEX dele, se há. O que falta fica dito em `falta` e NÃO tem número. */
  function esteiraLinhasDaCalc(dados) {
    var c = (dados && dados.canais) || {}, out = [];
    var linha = function (nome, x, detalhe, aviso) {
      if (!x) return;
      var k = x.componentes || {}, f = x.flex || x.full, qual = x.flex ? 'FLEX' : 'FULL';   /* o FULL é o da Amazon (FBA): a mesma linha de baixo, com outro nome */
      if (!x.ok) out.push({ nome: nome, falta: (x.falta || ['dado']).join('; ') });
      else out.push({ nome: nome, preco: n2(x.preco), taxas: n2(k.tarifa), detalhe: detalhe || '', frete: n2(k.frete), freteNaTaxa: x.frete_na_taxa === true, freteTexto: x.frete_texto || '', imposto: n2(k.imposto), custo: n2(k.custo), sobra: n2(x.mc), pct: n2(x.mc_pct), aviso: aviso || '' });
      var so = x.sem50 && x.sem50.nivel === '25' ? 'COM25' : 'CHEIO';
      if (x.ok && x.sem50) out.push({ nome: nome + ' \u00b7 ' + so, flex: so, preco: n2(x.preco), taxas: n2(k.tarifa), detalhe: '', frete: n2(x.sem50.frete), freteTexto: '', imposto: n2(k.imposto), custo: n2(k.custo), sobra: n2(x.sem50.mc), pct: n2(x.sem50.mc_pct), aviso: x.sem50.aproximado ? '\u2248 ' + x.sem50.aproximado : '' });
      if (!f || (!x.ok && !f.ok)) return;   /* (Codex #1940) o anúncio só do Flex não tem a conta do marketplace, e tem a dele; faltando nos dois, a falta aparece uma vez */
      if (!f.ok) { out.push({ nome: nome + ' · ' + qual, flex: qual, falta: (f.falta || ['dado']).join('; ') }); return; }
      out.push({ nome: nome + ' · ' + qual, flex: qual, preco: n2(x.ok ? x.preco : f.preco), taxas: n2(f.tarifa), detalhe: '', frete: f.frete, freteTexto: f.explica || '', imposto: f.imposto, custo: n2(x.ok ? k.custo : f.custo), sobra: f.mc, pct: f.mc_pct, aviso: f.aproximado ? '\u2248 ' + f.aproximado : (x.flex && aviso) || '' });
    };
    var ml = c.ml;
    if (ml) {
      var previsto = ml.categoria_prevista ? '\u2248 categoria prevista pelo nome' + (ml.categoria_prevista.nome ? ': ' + ml.categoria_prevista.nome : '') : '';
      [['Mercado Livre · Clássico', ml.classico], ['Mercado Livre · Premium', ml.premium]].forEach(function (p) {
        var t = p[1];
        linha(p[0], t || { ok: false, falta: ml.falta }, t && t.ok ? pct(t.tarifa_pct) + (t.tarifa_fixa > 0 ? ' + ' + reais(t.tarifa_fixa) : '') : '', previsto);
      });
    }
    [['Shopee', c.shopee], ['TikTok Shop', c.tiktok], ['Magalu', c.magalu], ['Amazon', c.amazon]].forEach(function (p) {
      linha(p[0], p[1], p[1] && p[1].partes ? (p[1].faixa ? 'faixa ' + p[1].faixa + ': ' : '') + p[1].partes.map(function (q) { return q.nome + ' ' + reais(q.valor); }).join(' + ') : '', p[1] && p[1].aproximado ? '\u2248 ' + p[1].aproximado : '');
    });
    return out;
  }

  function textoDoFrete(l, curto) {
    var t = l.freteNaTaxa && !l.frete ? '<span class="na-taxa" title="Este marketplace não cobra o frete à parte: ele já está na comissão">já na taxa</span>' : dePraAte(l.frete, reais);
    return !l.freteTexto ? t : curto ? '<span title="' + esc(l.freteTexto) + '">' + t + '</span>' : t + '<small>' + esc(l.freteTexto) + '</small>';
  }
  /* o nome na 1ª coluna: quem entrega vem escrito */
  var DE_BAIXO = { FULL: ['no FULL', 'a Amazon guarda e entrega (FBA)'], FLEX: ['no FLEX', 'o nosso motoboy entrega'], CHEIO: ['frete cheio', 'sem os 50% de desconto no frete'], COM25: ['frete \u221225%', 'o desconto do n\u00edvel da loja, sem os 50%'] };
  function textoDoNome(l, temFlex) {
    return (l.flex ? '<span class="g-flex-nome">\u21b3 ' + DE_BAIXO[l.flex][0] + '</span><small class="g-quem">' + DE_BAIXO[l.flex][1] + '</small>' : esc(l.nome) + (temFlex ? '<small class="g-quem">o marketplace entrega (MKTP)</small>' : '')) + (l.aviso ? '<small>' + esc(l.aviso) + '</small>' : '');
  }
  function temFlexEm(linhas, l) { return linhas.some(function (x) { return x.flex && x.nome.indexOf(l.nome + ' \u00b7 ') === 0; }); }
  function corDe(l) { var s = primeiro(l.sobra); return s == null ? '' : s < 0 ? 'neg' : (primeiro(l.pct) < 10 ? 'fina' : 'ok'); }
  /* dois preços lado a lado: o que muda de um pro outro em cada canal. a e b: as linhas de esteiraLinhasDaCalc */
  function esteiraTabelaComparada(a, b, nomeA, nomeB) {
    var cab = function (n) { return '<th colspan="4" class="lado">' + esc(n) + '</th>'; }, sub = ['Preço', 'Taxas', 'Frete', 'Lucro (MC)'].map(function (t, i) { return '<th' + (i ? '' : ' class="lado"') + '>' + t + '</th>'; }).join('');
    /* (Codex #1940) a dúvida é de CADA preço: o ≈ vai no lucro do lado dela (o porquê no mouse), e embaixo do nome aparecem as dos dois, sem repetir */
    var duvidas = function (l, o) { var t = []; [l, o].forEach(function (x) { (x && x.aviso ? x.aviso.replace(/^\u2248 /, '').split('; ') : []).forEach(function (p) { if (t.indexOf(p) < 0) t.push(p); }); }); return t.length ? '\u2248 ' + t.join('; ') : ''; };
    var lado = function (l) {
      if (!l) return '<td colspan="4" class="lado">—</td>';
      if (l.falta) return '<td colspan="4" class="falta lado">falta: ' + esc(l.falta) + '</td>';
      return '<td class="lado">' + reais(l.preco) + '</td><td title="' + esc(l.detalhe) + '">' + reais(l.taxas) + '</td><td>' + textoDoFrete(l, true) + '</td><td class="' + corDe(l) + '"' + (l.aviso ? ' title="' + esc(l.aviso) + '"' : '') + '><b>' + (l.aviso ? '\u2248' : '') + dePraAte(l.sobra, reais) + '</b><small>' + dePraAte(l.pct, pct) + '</small></td>';
    };
    /* a linha que só um dos lados tem (o FLEX que só fecha num dos preços) aparece, no lugar dela */
    var nomes = a.map(function (x) { return x.nome; });
    b.forEach(function (x, i) { if (nomes.indexOf(x.nome) < 0) nomes.splice(i ? nomes.indexOf(b[i - 1].nome) + 1 : 0, 0, x.nome); });
    return '<div class="g-calc-rola"><table class="g-calc-t"><thead><tr><th class="e"></th>' + cab(nomeA) + cab(nomeB) + '<th class="lado"></th></tr><tr><th class="e">Canal</th>' + sub + sub + '<th class="lado">Muda</th></tr></thead><tbody>' + nomes.map(function (nome) {
      var de = function (lista) { return lista.filter(function (x) { return x.nome === nome; })[0]; }, l = de(a), o = de(b), q = l || o, d = null;
      if (l && o && l.sobra != null && o.sobra != null) {   /* a mesma distância dos dois lados: o menor com o menor, o maior com o maior */
        var x = [].concat(l.sobra), y = [].concat(o.sobra), difs = x.length > 1 || y.length > 1 ? [y[0] - x[0], y[y.length - 1] - x[x.length - 1]] : [y[0] - x[0]];
        d = difs.map(function (v) { return Math.round(v * 100) / 100; }).sort(function (p, q) { return p - q; });
      }
      var maior = d ? d[d.length - 1] : 0, menor = d ? d[0] : 0, comSinal = function (v) { return (v > 0 ? '+' : '') + reais(v); };
      return '<tr' + (q.flex ? ' class="g-linha-flex"' : '') + '><td class="e">' + textoDoNome({ nome: q.nome, flex: q.flex, aviso: duvidas(l, o) }, temFlexEm(a.concat(b), q)) + '</td>' + lado(l) + lado(o) + '<td class="lado ' + (menor > 0 ? 'ok' : maior < 0 ? 'neg' : '') + '"><b>' + (d ? dePraAte(d, comSinal) : '—') + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function esteiraTabelaDaCalc(linhas) {
    var th = ['Canal', 'Preço', 'Taxas', 'Frete', 'Imposto', 'Custo', 'Lucro (MC)', 'Margem'].map(function (t, i) { return '<th' + (i ? '' : ' class="e"') + '>' + t + '</th>'; }).join('');
    return '<div class="g-calc-rola"><table class="g-calc-t"><thead><tr>' + th + '</tr></thead><tbody>' + linhas.map(function (l) {
      var tr = '<tr' + (l.flex ? ' class="g-linha-flex"' : '') + '><td class="e">' + textoDoNome(l, temFlexEm(linhas, l)) + '</td>', cl = corDe(l);
      if (l.falta) return tr + '<td colspan="7" class="falta">falta: ' + esc(l.falta) + '</td></tr>';
      return tr + '<td>' + reais(l.preco) + '</td><td>' + reais(l.taxas) + (l.detalhe ? '<small>' + esc(l.detalhe) + '</small>' : '') + '</td><td>' + textoDoFrete(l) +
        '</td><td>' + dePraAte(l.imposto, reais) + '</td><td>' + reais(l.custo) + '</td><td class="' + cl + '"><b>' + dePraAte(l.sobra, reais) + '</b></td><td class="' + cl + '"><b>' + dePraAte(l.pct, pct) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function esteiraRodapeDaCalc(d) {
    var f = [];
    if (d && d.custo && d.custo.valor != null) f.push('Custo: ' + d.custo.fonte);
    if (d && d.peso_g && d.peso_g.valor != null) f.push('Peso: ' + String(Math.round(d.peso_g.valor) / 1000).replace('.', ',') + ' kg (' + d.peso_g.fonte + ')');
    if (d && d.aliquota && d.aliquota.valor != null) f.push('Imposto: ' + pct(d.aliquota.valor) + (d.aliquota.usada_de ? ' (de ' + d.aliquota.usada_de + ')' : ''));
    f.push('Não entra: Ads, afiliado, campanha e cupom');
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
  var CANAIS = ['ml_c', 'ml_p', 'shopee', 'tiktok', 'magalu', 'amazon'];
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
    caixa.innerHTML = '<div class="g-calc-q"><div class="g-calc-p"><b class="g-calc-tit"></b><span class="g-calc-sim"><label>\uD83E\uDDEE E se eu vender por outro pre\u00e7o? R$ <input class="g-calc-teste" inputmode="decimal" placeholder="ex.: 99,90" title="Digite um pre\u00e7o: a tabela mostra o lucro de hoje e o lucro nesse pre\u00e7o, lado a lado, em cada marketplace"></label> <button type="button" class="g-calc-mais" title="Compara dois pre\u00e7os que n\u00e3o est\u00e3o na grade, um contra o outro">+ comparar com mais um pre\u00e7o</button><label class="g-calc-seg">contra R$ <input class="g-calc-outro" inputmode="decimal" placeholder="ex.: 77,90"></label> <small>\u00e9 s\u00f3 um teste: n\u00e3o muda a grade e n\u00e3o salva nada</small></span></div><div class="g-calc-corpo"></div></div>';
    var corpo = caixa.querySelector('.g-calc-corpo'), inp = caixa.querySelector('.g-calc-teste'), outro = caixa.querySelector('.g-calc-outro'), vez = 0, relogio = null;
    var tit = caixa.querySelector('.g-calc-tit'), mais = caixa.querySelector('.g-calc-mais'), seg = caixa.querySelector('.g-calc-seg');
    seg.style.display = 'none'; mais.style.display = 'none';
    var falhou = function () { return esteiraJuntarRespostas([{ canal: 'ml', r: null }]); };
    function calcular() {
      var minha = ++vez, teste = amb.precoNum(inp.value), segundo = teste > 0 ? amb.precoNum(outro.value) : null, grade = esteiraPrecosDaLinha(amb.precos()), temGrade = Object.keys(grade).length > 0;
      /* os lados: [preços, nome]. Sem teste: a grade. Um teste: a grade × ele. Dois testes: um × o outro (a grade sai da conta) */
      var lados = (temGrade && !(segundo > 0) ? [[grade, 'Nos preços da grade']] : []).concat(teste > 0 ? [[todosA(teste), 'Vendendo a ' + reais(teste)]] : [], segundo > 0 ? [[todosA(segundo), 'Vendendo a ' + reais(segundo)]] : []);
      if (mais.style.display !== 'none' && !(teste > 0)) mais.style.display = 'none';
      if (teste > 0 && seg.style.display === 'none') mais.style.display = '';
      tit.textContent = lados.length > 1 ? 'Quanto sobra por venda, lado a lado' : teste > 0 ? 'Quanto sobra por venda a ' + reais(teste) : 'Quanto sobra por venda, nos preços que estão na grade';
      if (!lados.length) { corpo.innerHTML = '<div class="g-calc-dica">Digite um preço acima (ou em qualquer loja da linha) pra ver quanto sobra em cada marketplace.</div>'; return Promise.resolve(); }
      corpo.innerHTML = '<div class="g-calc-dica">Calculando…</div>';
      return Promise.all(lados.map(function (x) { return amb.consultar(x[0]).then(function (d) { return d; }, falhou); })).then(function (r) {
        if (minha !== vez) return;
        var d = r[0], l = esteiraLinhasDaCalc(d);
        corpo.innerHTML = (r[1] ? esteiraTabelaComparada(l, esteiraLinhasDaCalc(r[1]), lados[0][1], lados[1][1]) : esteiraTabelaDaCalc(l)) +
          '<div class="g-calc-dica">' + esc(esteiraRodapeDaCalc(d)) + (amb.semTaxas && amb.semTaxas.length ? '<br>Ainda sem a tabela de taxas: ' + esc(amb.semTaxas.join(', ')) : '') + '</div>';
      });
    }
    function atualizar(esperaMs) { vez++; amb.cancelar(relogio); if (esperaMs > 0) relogio = amb.depois(calcular, esperaMs); else return calcular(); }
    [inp, outro].forEach(function (c) {
      c.addEventListener('input', function () { atualizar(600); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter') atualizar(0); });
    });
    mais.addEventListener('click', function () { mais.style.display = 'none'; seg.style.display = ''; if (outro.focus) outro.focus(); });
    return { atualizar: atualizar, pronto: calcular() };
  }
  var CSS = '#gradeTbl tr.g-det,#gradeTbl tr.g-det:hover{background:#0f131b}#gradeTbl tr.g-det>td{border-top:0;padding:0 10px 10px;white-space:normal}.g-calc-q{position:sticky;left:10px;width:min(1200px,calc(100vw - 40px));box-sizing:border-box;background:#171a22;border:1px solid #2a4a6a;border-radius:8px;padding:8px 12px}' +
    '.g-calc-p{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 18px;margin-bottom:6px;font-size:12px;color:#c9cdd6}.g-calc-tit{color:#e7e9ee;font-size:13px}.g-calc-sim{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px 8px}.g-calc-sim small{color:#8b93a3;font-size:11px}.g-calc-mais{cursor:pointer;background:none;border:0;padding:0;color:#7cb3ff;font-size:12px;text-decoration:underline}.g-calc-p input{width:84px;background:#0d1117;border:1px solid #3b82f6;border-radius:6px;color:#e7e9ee;font-size:13px;font-weight:700;padding:4px 8px;text-align:right}' +
    '#gradeTbl .g-calc-t .lado{border-left:1px solid #2a4a6a}#gradeTbl .g-calc-t th.lado[colspan]{text-align:center;color:#e7e9ee}.g-calc-t .na-taxa{color:#9aa2b1;cursor:help}.g-calc-rola{overflow-x:auto}.g-calc-t{color:#e7e9ee;border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}#gradeTbl .g-calc-t th,#gradeTbl .g-calc-t td{position:static;background:none;padding:5px 8px;text-align:right;border:0;border-bottom:1px solid #2a2f3a;white-space:nowrap;vertical-align:top}#gradeTbl .g-calc-t th{color:#9aa2b1;font-weight:600;font-size:11px}#gradeTbl .g-calc-t tr{background:none}' +
    '#gradeTbl .g-calc-t .e{text-align:left}.g-calc-t small{display:block;color:#8b93a3;font-size:10px;white-space:normal;max-width:240px;margin-left:auto}.g-calc-t td.e small{color:#f0b429;margin-left:0}.g-calc-t td.e small.g-quem{color:#8b93a3}.g-calc-t .g-flex-nome{padding-left:10px;font-weight:600}.g-calc-t .g-linha-flex td.e small{padding-left:22px}.g-calc-t td>b{font-size:14px}.g-calc-t .ok{color:#4ade80}.g-calc-t .fina{color:#f0b429}.g-calc-t .neg{color:#ef4444}#gradeTbl .g-calc-t .falta{color:#f0b429;text-align:left;white-space:normal}.g-calc-dica{color:#8b93a3;font-size:11px;margin-top:6px}';

  var tudo = { esteiraLinhasDaCalc: esteiraLinhasDaCalc, esteiraTabelaDaCalc: esteiraTabelaDaCalc, esteiraTabelaComparada: esteiraTabelaComparada, esteiraRodapeDaCalc: esteiraRodapeDaCalc, esteiraJuntarRespostas: esteiraJuntarRespostas, esteiraPrecosDaLinha: esteiraPrecosDaLinha, esteiraMontarDetalhe: esteiraMontarDetalhe, ESTEIRA_CALC_CSS: CSS };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
