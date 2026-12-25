/* ESTEIRA — A COLUNA DO MERCADO LIVRE NA GRADE (Toolbox 2.1.40, 25/12/2026). O dono: "isso pra mercadolivre pelo menos … tudo na tela
   ali da grade" · "e se o anúncio ainda não tiver sido publicado? pq pra saber quanto vender, eu tenho q saber antes qto vou pagar".

   A grade sempre deixou o Mercado Livre de FORA (a gestão dos anúncios dele é à parte: preço de anúncio não se empurra pelo Bling)
   — então a margem do ML da 2.1.38 e da 2.1.39 não aparecia em lugar nenhum. Aqui ele entra como SIMULAÇÃO: um preço, a margem no
   Clássico e no Premium, e a categoria. Mora em `linha.ml`, FORA de `linha.p`: salvar, reajustar, igualar e copiar só enxergam
   `linha.p` — nada desta coluna é gravado no Bling nem no Mercado Livre. */
(function (raiz) {
  'use strict';

  /* a loja do ML entre as do Bling ("MLIVRE", "Mercado Livre"); MercadoShops não é. → { texto, idLoja } | null */
  function esteiraLojaML(lojas) {
    var l = (lojas || []).filter(function (x) { var n = String((x && x.texto) || ''); return /^\s*mlivre\s*$|mercado\s*livre/i.test(n) && !/shops/i.test(n); })[0];
    return l ? { texto: l.texto, idLoja: String(l.valor || '').split(';')[0] } : null;
  }
  /* o que a coluna sabe do produto: o preço de venda do vínculo (a promoção, se há) e a categoria marcada */
  function esteiraDadosML(vinculo, categoria, codigo, precoNum) {
    var promo = vinculo ? precoNum(vinculo.precoPromocional) : null, preco = vinculo ? precoNum(vinculo.preco) : null;
    var ok = function (n) { return n != null && n > 0 ? n : null; };
    return { preco: ok(promo) != null ? promo : ok(preco), cat: categoria || '', catML: codigo || '' };
  }
  var CABECALHO = '<th class="mk g-ml-col">Mercado Livre<br><span style="font-weight:400;color:#f0b429;font-size:10px" title="Muda o preço pra ver a margem. Nada desta coluna é gravado no Bling nem no Mercado Livre.">simulação · não salva</span></th>';

  function esteiraColunaMLHtml(ml, ri, cats, esc, fmt) {
    var m = ml || {}, achou = false;
    var op = (cats || []).map(function (c) { var s = c.nome === m.cat; if (s) achou = true; return '<option' + (s ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('');
    if (m.cat && !achou) op += '<option selected>' + esc(m.cat) + '</option>';
    return '<td class="mk g-ml-col"><div class="g-ml" data-mlr="' + ri + '">' +
      '<input class="g-preco-inp g-ml-preco" data-r="' + ri + '" value="' + (m.preco != null ? fmt(m.preco) : '') + '" placeholder="simular" inputmode="decimal" title="Preço pra simular (não salva)">' +
      '<span class="g-marg g-mc g-ml-c"></span><span class="g-marg g-mc g-ml-p"></span>' +
      '<select class="g-catsel g-ml-cat" data-r="' + ri + '" title="Categoria do Mercado Livre usada na conta (não salva)"><option value="">(categoria automática)</option>' + op + '</select></div></td>';
  }

  /* 2.1.42 — o dono (25/12): "Ajusta a ordem pra MLivre, Shopee, TikTok, Magalu, Amazon, Madeira Madeira, Leroy Merlin e Shein q aparece no
     esteira grade". O que não está nessa lista vai pro fim, na ordem em que o Bling mostra. */
  var ORDEM = [/^\s*mlivre\s*$|mercado\s*livre/i, /shopee/i, /tik\s*tok/i, /magalu|magazine\s*luiza/i, /amazon/i, /madeira/i, /leroy/i, /shein/i];
  function esteiraOrdemDasLojas(nomes) {
    var lugar = function (n) { for (var i = 0; i < ORDEM.length; i++) if (ORDEM[i].test(n)) return i; return ORDEM.length; };
    return (nomes || []).map(function (n, i) { return { n: n, l: lugar(n), i: i }; }).sort(function (a, b) { return a.l - b.l || a.i - b.i; }).map(function (x) { return x.n; });
  }

  function esteiraFaltaDaCategoria(ml) { if (ml.motivoCat) return 'não consegui ler as categorias do Bling — ' + ml.motivoCat; return 'a categoria "' + ml.cat + '" não tem o código do Mercado Livre no Bling (Categorias de produtos → carrinho → MLIVRE → ID na loja)'; }

  /* escreve o Clássico e o Premium de UMA consulta. O pedido mais novo da célula vence; preço vazio limpa as duas. */
  function esteiraMargemMLNaCelula(fila, caixa, sku, ml, textoDaMargem) {
    var c = caixa && caixa.querySelector('.g-ml-c'), p = caixa && caixa.querySelector('.g-ml-p');
    if (!c || !p) return false;
    var vez = String((Number(caixa.getAttribute('data-mc-vez')) || 0) + 1); caixa.setAttribute('data-mc-vez', vez);
    var por = function (el, t) { el.textContent = t.texto; el.title = t.titulo; el.className = 'g-marg g-mc ' + (el === c ? 'g-ml-c ' : 'g-ml-p ') + t.classe; };
    var os2 = function (t) { por(c, t); por(p, t.texto === 'MC …' ? { texto: '', titulo: '', classe: 'mc-falta' } : t); };
    var n = Number(ml && ml.preco), s = String(sku == null ? '' : sku).trim();
    if (!s || !(n > 0) || !isFinite(n)) { por(c, { texto: s ? '' : 'sem SKU', titulo: '', classe: 'mc-falta' }); por(p, { texto: '', titulo: '', classe: 'mc-falta' }); return true; }
    /* (Codex #1823) categoria ESCOLHIDA sem código do ML: não há conta — mostrar a da outra categoria seria número errado */
    if (ml.semCodigo) { por(c, { texto: ml.motivoCat ? 'MC ? não li o Bling' : 'MC ? sem vínculo no ML', titulo: esteiraFaltaDaCategoria(ml), classe: 'mc-falta' }); por(p, { texto: '', titulo: '', classe: 'mc-falta' }); return true; }
    os2({ texto: 'MC …', titulo: 'Margem de contribuição: calculando', classe: 'mc-falta' });
    if (!fila) return true;   /* só marcou a espera: a resposta que estava a caminho morreu */
    fila.pedir(s, 'ml', n, function (r) {
      if (caixa.getAttribute('data-mc-vez') !== vez) return;
      por(c, textoDaMargem('ml', r, 'gold_special'));
      var tp = textoDaMargem('ml', r, 'gold_pro');
      por(p, /^MC \?/.test(tp.texto) && c.textContent === tp.texto ? { texto: '', titulo: '', classe: 'mc-falta' } : tp);   /* o mesmo "falta" não se repete */
    }, ml.catML || '');
    return true;
  }

  /* liga os campos da coluna. amb: { linhas(), fila(), precoNum, codigoDaCategoria(nome) → Promise, textoDaMargem, mudou(ri), depois, cancelar } */
  function esteiraLigarColunaML(wrap, amb) {
    if (!wrap) return;
    wrap.querySelectorAll('.g-ml').forEach(function (caixa) {
      var linha = amb.linhas()[parseInt(caixa.getAttribute('data-mlr'), 10)];
      if (!linha) return;
      if (!linha.ml) linha.ml = { preco: null, cat: '', catML: '' };
      var relogio = null;
      var ja = function () {
        if (linha.ml.cat && !linha.ml.catML && !linha.ml.semCodigo) return;   /* o código da categoria ainda vem: quem o traz chama de novo */
        esteiraMargemMLNaCelula(amb.fila(), caixa, linha.sku, linha.ml, amb.textoDaMargem); };
      var inp = caixa.querySelector('.g-ml-preco'), sel = caixa.querySelector('.g-ml-cat');
      inp.addEventListener('focus', function () { inp.select(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
      inp.addEventListener('input', function () {
        linha.ml.preco = amb.precoNum(inp.value);
        esteiraMargemMLNaCelula(null, caixa, linha.sku, linha.ml, amb.textoDaMargem);
        amb.cancelar(relogio); relogio = amb.depois(ja, 700);
        amb.mudou(parseInt(caixa.getAttribute('data-mlr'), 10));
      });
      var avisar = function () { amb.mudou(parseInt(caixa.getAttribute('data-mlr'), 10)); };
      /* o código do ML da categoria mostrada (o Bling pode ter que ser consultado). Enquanto não vem: "MC …", sem consultar */
      var resolver = function (escolhida) {
        var nome = linha.ml.cat;
        linha.ml.catML = ''; linha.ml.semCodigo = false;
        esteiraMargemMLNaCelula(null, caixa, linha.sku, linha.ml, amb.textoDaMargem);
        amb.codigoDaCategoria(nome).then(function (cod) { return cod; }, function () { return ''; }).then(function (cod) {
          if (linha.ml.cat !== nome) return;   /* trocou de novo enquanto vinha */
          linha.ml.catML = cod || '';
          linha.ml.motivoCat = cod ? '' : ((amb.motivoDaCategoria && amb.motivoDaCategoria()) || '');
          if (!cod && escolhida) linha.ml.semCodigo = true;
          else if (!cod) { linha.ml.cat = ''; sel.value = ''; }   /* a que veio marcada do Bling: volta pra automática, e a tela diz isso */
          ja(); avisar();
        });
      };
      sel.addEventListener('change', function () {
        amb.cancelar(relogio); linha.ml.cat = sel.value;
        if (sel.value) { resolver(true); return; }
        linha.ml.catML = ''; linha.ml.semCodigo = false; ja(); avisar();
      });
      if (linha.ml.cat && !linha.ml.catML && !linha.ml.semCodigo) resolver(false); else ja();
    });
  }
  var CSS = '.g-ml{display:flex;flex-direction:column;align-items:center;gap:2px}#gradeTbl .g-ml-col{background:rgba(240,180,41,.05)}'
    /* 2.1.43: qual dos dois anúncios é, em cima do número (as cores e o tamanho são do ct-esteira-margem.js) */
    + ['ok', 'fina', 'neg'].map(function (c) { var n = c === 'neg' ? 'PREJU\u00cdZO' : 'LUCRO (MC)'; return '.g-marg.g-mc.g-ml-c.mc-' + c + '::before{content:"CL\u00c1SSICO \u00b7 ' + n + '"}.g-marg.g-mc.g-ml-p.mc-' + c + '::before{content:"PREMIUM \u00b7 ' + n + '"}'; }).join('');

  var tudo = { esteiraLojaML: esteiraLojaML, esteiraOrdemDasLojas: esteiraOrdemDasLojas, esteiraDadosML: esteiraDadosML, ESTEIRA_ML_CABECALHO: CABECALHO, esteiraColunaMLHtml: esteiraColunaMLHtml, esteiraMargemMLNaCelula: esteiraMargemMLNaCelula, esteiraFaltaDaCategoria: esteiraFaltaDaCategoria, esteiraLigarColunaML: esteiraLigarColunaML, ESTEIRA_ML_CSS: CSS };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
