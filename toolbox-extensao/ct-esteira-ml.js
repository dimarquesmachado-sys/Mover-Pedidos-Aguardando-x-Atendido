/* ESTEIRA — A COLUNA DO MERCADO LIVRE NA GRADE (Toolbox 2.1.40, 25/12/2026). O dono: "isso pra mercadolivre pelo menos … tudo na tela
   ali da grade" · "e se o anúncio ainda não tiver sido publicado? pq pra saber quanto vender, eu tenho q saber antes qto vou pagar".

   A grade sempre deixou o Mercado Livre de FORA (a gestão dos anúncios dele é à parte: preço de anúncio não se empurra pelo Bling)
   — então a margem do ML da 2.1.38 e da 2.1.39 não aparecia em lugar nenhum. Aqui ele entra como SIMULAÇÃO: um preço, a margem no
   Clássico e no Premium, e a categoria. Mora em `linha.ml`, FORA de `linha.p`: salvar, reajustar, igualar e copiar só enxergam
   `linha.p`. 2.1.61 (28/12): o tipo que TEM anúncio passou a ir pro Mercado Livre ao salvar (ct-esteira-ml-preco.js); sem anúncio, segue simulação.
   2.1.44 — o dono: "o mlivre você tem q deixar 2 caixinhas de preço, pra eu saber a quanto vender no clássico, e a qto vender no PRemium": cada
   tipo tem o preço dele (`precoC`, `precoP`) e a margem dele.
   2.1.70 (29/12) — o dono, com o 1º anúncio publicado pela tela de anunciar: "quando a gente abre de novo o esteira aqui na aba de Mercado Livre, ele não está salvando a categoria, ele mostra a
   categoria automática. Seria legal se ele mostrasse qual que é a categoria que a gente selecionou, né, e ficar com isso salvo". A categoria escolhida lá fica salva no servidor; aqui a grade
   pergunta por ela ao abrir (`esteiraCategoriasDosAnuncios`) e ela vira uma opção do seletor, já escolhida: "★ nome" (`linha.ml.doAnuncio`). A conta do lucro passa a usar ela. */
(function (raiz) {
  'use strict';
  var esteiraEscreverMargem = function (el, t, base) { return raiz.esteiraEscreverMargem(el, t, base); };

  /* a loja do ML entre as do Bling ("MLIVRE", "Mercado Livre"); MercadoShops não é. → { texto, idLoja } | null */
  function esteiraLojaML(lojas) {
    var l = (lojas || []).filter(function (x) { var n = String((x && x.texto) || ''); return /^\s*mlivre\s*$|mercado\s*livre/i.test(n) && !/shops/i.test(n); })[0];
    return l ? { texto: l.texto, idLoja: String(l.valor || '').split(';')[0] } : null;
  }
  /* o que a coluna sabe do produto: o preço de venda do vínculo (a promoção, se há) e a categoria marcada */
  function esteiraDadosML(vinculo, categoria, codigo, precoNum) {
    var promo = vinculo ? precoNum(vinculo.precoPromocional) : null, preco = vinculo ? precoNum(vinculo.preco) : null;
    var ok = function (n) { return n != null && n > 0 ? n : null; };
    var v = ok(promo) != null ? promo : ok(preco);   /* o vínculo não diz de que tipo é o anúncio: os dois começam nele */
    return { precoC: v, precoP: v, cat: categoria || '', catML: codigo || '' };
  }
  var CABECALHO = '<th class="mk g-ml-col">Mercado Livre<br><span style="font-weight:400;color:#f0b429;font-size:10px" title="O preço do Clássico e do Premium vai pra todos os anúncios daquele tipo do SKU, no Bling e no Mercado Livre, quando você salvar e confirmar. Tipo sem anúncio só simula.">salvar muda os anúncios</span></th>';

  /* [letra, tipo no ML, campo da linha, nome] */
  var TIPOS = [['c', 'gold_special', 'precoC', 'Cl\u00e1ssico'], ['p', 'gold_pro', 'precoP', 'Premium']];
  /* quantos anúncios deste tipo o SKU tem (ct-esteira-ml-preco.js) */
  function esteiraRotulo(m, t) { return typeof raiz.esteiraRotuloML === 'function' ? raiz.esteiraRotuloML(m, t) : { conta: '', titulo: '' }; }
  /* 2.1.70 \u2014 a categoria escolhida na tela de anunciar, como op\u00e7\u00e3o do seletor. O valor \u00e9 um c\u00f3digo que nenhum nome de categoria tem */
  var DO_ANUNCIO = '__anuncio__';
  function opcaoDoAnuncio(an, esc, escolhida) { return '<option value="' + DO_ANUNCIO + '" data-an="1"' + (escolhida ? ' selected' : '') + ' title="' + esc('A categoria escolhida na tela de anunciar' + (an.nome ? '' : ' (o Mercado Livre n\u00e3o disse o nome dela agora)')) + '">' + esc('\u2605 ' + (an.nome || an.id)) + '</option>'; }
  /* p\u00f5e na linha a categoria escolhida na tela de anunciar, e a conta passa a usar ela \u2192 true se p\u00f4s. cat: { id: 'MLB\u2026', nome }.
     `daAbertura`: \u00e9 a resposta da pergunta feita quando a grade abriu. Se, enquanto ela vinha, a categoria da linha mudou (a pessoa trocou no seletor, ou a tela de anunciar salvou
     outra \u2014 `catMexeu`), a resposta \u00e9 mais velha que a escolha e n\u00e3o passa por cima (Codex #2513) */
  function esteiraPorCategoriaDoAnuncio(ml, cat, daAbertura) {
    if (!ml || !cat || !/^MLB\d{1,12}$/.test(String(cat.id || '')) || (daAbertura && ml.catMexeu)) return false;
    ml.doAnuncio = { id: String(cat.id), nome: String(cat.nome || '').slice(0, 80) }; ml.cat = ''; ml.catML = ml.doAnuncio.id; ml.semCodigo = false; ml.motivoCat = ''; if (!daAbertura) ml.catMexeu = true; return true;
  }
  /* a grade j\u00e1 est\u00e1 na tela: acerta o seletor da linha e manda refazer a conta (o pr\u00f3prio seletor faz, ao mudar) \u2192 true se achou o seletor */
  function esteiraMostrarCategoriaDoAnuncio(wrap, ri, ml, esc) {
    var sel = wrap && wrap.querySelector('.g-ml[data-mlr="' + ri + '"] .g-ml-cat'); if (!sel || !ml || !ml.doAnuncio) return false;
    var velha = sel.querySelector('option[data-an]'), molde = sel.ownerDocument.createElement('select'); molde.innerHTML = opcaoDoAnuncio(ml.doAnuncio, esc, false); var nova = molde.firstChild;
    if (velha) sel.replaceChild(nova, velha); else sel.insertBefore(nova, sel.options[1] || null);
    sel.value = DO_ANUNCIO; sel.dispatchEvent(new (sel.ownerDocument.defaultView.Event)('change')); return true;
  }
  /* pergunta ao servidor a categoria escolhida de cada produto da grade (em lotes) e p\u00f5e nas linhas \u2192 quantas linhas da grade ganharam.
     o: { linhas() \u2192 as linhas da grade AGORA, copias() \u2192 as da c\u00f3pia de desfazer AGORA, pedir(ids) \u2192 Promise<{ ok, dados: { salvas } }>, vale() \u2192 a grade ainda \u00e9 a mesma?, mostra(ri) }
     As linhas s\u00e3o lidas de novo a cada resposta e achadas PELO PRODUTO: o "cancelar tudo" troca as linhas da grade por c\u00f3pias sem fechar a grade, e a resposta que chegasse depois
     acertaria linhas que j\u00e1 n\u00e3o est\u00e3o na tela (Codex #2513). A linha e a c\u00f3pia, cada uma por si: a linha em que a pessoa j\u00e1 mexeu fica como ela deixou, e a c\u00f3pia ganha a salva */
  async function esteiraCategoriasDosAnuncios(o) {
    var ids = [], ja = {}, n = 0, POR_VEZ = 100; (o.linhas() || []).forEach(function (l) { var id = l && l.ml ? String(l.idp || '') : ''; if (/^\d{1,20}$/.test(id) && !ja[id]) { ja[id] = 1; ids.push(id); } });
    for (var i = 0; i < ids.length; i += POR_VEZ) {
      var parte = ids.slice(i, i + POR_VEZ), r = null; try { r = await o.pedir(parte); } catch (e) { r = null; }
      if (!o.vale()) return n; var s = r && r.ok && r.dados && r.dados.salvas; if (!s || typeof s !== 'object') continue;   /* n\u00e3o respondeu: a grade fica como estava (autom\u00e1tica), sem inventar */
      parte.forEach(function (id) {
        var c = Object.prototype.hasOwnProperty.call(s, id) ? s[id] : null, pos = false; if (!c) return;
        var ri = esteiraNasLinhas([o.linhas(), o.copias ? o.copias() : null], id, function (ml, naCopia) { if (esteiraPorCategoriaDoAnuncio(ml, c, true) && !naCopia) pos = true; });
        if (pos && ri >= 0) { n++; o.mostra(ri); }
      });
    }
    return n;
  }
  /* 2.1.70 \u2014 o dono (29/12): "eu alterei o pre\u00e7o do an\u00fancio cl\u00e1ssico no MLivre e o bot\u00e3o continua sem aparecer pra salvar". O Cl\u00e1ssico tinha sido exclu\u00eddo: sem an\u00fancio, o pre\u00e7o
     digitado \u00e9 s\u00f3 simula\u00e7\u00e3o. O bot\u00e3o de salvar agora fica sempre \u00e0 vista; quando n\u00e3o h\u00e1 o que gravar, este \u00e9 o texto do aviso \u2014 com o porqu\u00ea, se o que a pessoa mexeu foi isso */
  function esteiraNadaPraSalvarML(linhas) {
    var l = [], novos = []; (linhas || []).forEach(function (row) { var ml = row && row.ml, s = ml && ml.simulou; if (!s) return; TIPOS.forEach(function (t) { if (s[t[0]] && !(ml.an || []).some(function (a) { return a.tipo === t[0]; })) (novoNaGrade(ml, t) ? novos : l).push(t[3] + ' de ' + (row.sku || row.nome || '?')); }); });
    if (!l.length && !novos.length) return 'Nada alterado para salvar.';
    var lista = function (x) { return x.slice(0, 3).join(', do ') + (x.length > 3 ? ' e de mais ' + (x.length - 3) : ''); };
    return 'Nada pra gravar.' + (l.length ? ' O pre\u00e7o do ' + lista(l) + ' \u00e9 s\u00f3 simula\u00e7\u00e3o: ' + (l.length > 1 ? 'esses tipos ainda n\u00e3o t\u00eam' : 'esse tipo ainda n\u00e3o tem') + ' an\u00fancio no Mercado Livre. Quem usa esse pre\u00e7o \u00e9 o bot\u00e3o Anunciar, na hora de publicar.' : '') +
      (novos.length ? ' O an\u00fancio do ' + lista(novos) + ' entrou no ar depois que a grade abriu, e ela ainda n\u00e3o o leu: feche e abra a grade pra mudar o pre\u00e7o dele por aqui.' : '');
  }
  /* o que o campo de pre\u00e7o diz ao passar o mouse: o tipo que tem an\u00fancio grava ao salvar; o que n\u00e3o tem \u00e9 s\u00f3 simula\u00e7\u00e3o */
  /* `m.novos[tipo]`: a tela de anunciar publicou (ou achou no ar) um an\u00fancio deste tipo que a grade n\u00e3o leu ao abrir. A grade s\u00f3 grava pre\u00e7o nos an\u00fancios que ELA leu do Bling; ent\u00e3o
     esse tipo segue sem gravar por aqui, mas n\u00e3o se diz que "n\u00e3o tem an\u00fancio" \u2014 diz-se o que \u00e9, e o que fazer */
  function novoNaGrade(m, t) { return !!(m && m.novos && m.novos[t[0]]) && !esteiraRotulo(m, t[0]).conta; }
  function dicaDoPreco(m, t) {
    return esteiraRotulo(m, t[0]).conta ? 'Pre\u00e7o dos an\u00fancios ' + t[3] + ' deste SKU: vai pro Bling e pro Mercado Livre quando voc\u00ea salvar'
      : novoNaGrade(m, t) ? 'O an\u00fancio ' + t[3] + ' deste SKU entrou no ar depois que a grade abriu, e ela ainda n\u00e3o o leu: feche e abra a grade pra mudar o pre\u00e7o dele por aqui'
        : 'Este SKU ainda n\u00e3o tem an\u00fancio ' + t[3] + ': aqui \u00e9 s\u00f3 simula\u00e7\u00e3o, e n\u00e3o h\u00e1 o que salvar. Quem usa este pre\u00e7o \u00e9 o bot\u00e3o Anunciar, na hora de publicar';
  }
  /* a mesma linha na grade e na c\u00f3pia de desfazer, pelo id do produto: o que o servidor CONFIRMOU (o an\u00fancio exclu\u00eddo, a categoria salva) vale nas duas \u2014 sen\u00e3o o "cancelar tudo"
     desfaria na tela o que n\u00e3o se desfaz (Codex #2513). listas: [a grade, a c\u00f3pia]; faz(ml) \u2192 o \u00edndice da linha na grade, ou -1 */
  function esteiraNasLinhas(listas, idp, faz) {
    var ri = -1; (listas || []).forEach(function (l, n) { (l || []).forEach(function (r, i) { if (r && r.ml && String(r.idp) === String(idp)) { faz(r.ml, n > 0); if (!n) ri = i; } }); }); return ri;
  }
  /* os an\u00fancios da linha mudaram com a grade na tela: refaz o "(1)" de cada tipo e a dica de cada campo \u2192 true se achou a linha */
  function esteiraRefazRotulosML(wrap, ri, ml) {
    var caixa = wrap && wrap.querySelector('.g-ml[data-mlr="' + ri + '"]'); if (!caixa || !ml) return false; var nomes = caixa.querySelectorAll('.g-ml-nome'), campos = caixa.querySelectorAll('.g-ml-preco');
    TIPOS.forEach(function (t, i) { var r = esteiraRotulo(ml, t[0]); if (nomes[i]) { nomes[i].textContent = t[3] + r.conta + (novoNaGrade(ml, t) ? ' (novo)' : ''); nomes[i].title = novoNaGrade(ml, t) ? dicaDoPreco(ml, t) : r.titulo; } if (campos[i]) campos[i].title = dicaDoPreco(ml, t); }); return true;
  }
  function esteiraColunaMLHtml(ml, ri, cats, esc, fmt) {
    var m = ml || {}, achou = false, an = m.doAnuncio && m.doAnuncio.id ? m.doAnuncio : null;
    var op = (cats || []).map(function (c) { var s = c.nome === m.cat; if (s) achou = true; return '<option' + (s ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('');
    if (m.cat && !achou) op += '<option selected>' + esc(m.cat) + '</option>';
    return '<td class="mk g-ml-col"><div class="g-ml" data-mlr="' + ri + '">' +
      TIPOS.map(function (t) {
        return '<div class="g-ml-linha"><span class="g-ml-nome" title="' + esc(novoNaGrade(m, t) ? dicaDoPreco(m, t) : esteiraRotulo(m, t[0]).titulo) + '">' + t[3] + esteiraRotulo(m, t[0]).conta + (novoNaGrade(m, t) ? ' (novo)' : '') + '</span><input class="g-preco-inp g-ml-preco" data-r="' + ri + '" data-tipo="' + t[0] + '" value="' + (m[t[2]] != null ? fmt(m[t[2]]) : '') + '" placeholder="simular" inputmode="decimal" title="' + esc(dicaDoPreco(m, t)) + '"></div>' +
          '<span class="g-marg g-mc g-ml-' + t[0] + '"></span>';
      }).join('') +
      '<select class="g-catsel g-ml-cat" data-r="' + ri + '" title="Categoria do Mercado Livre usada na conta (não salva)"><option value="">(categoria automática)</option>' + (an ? opcaoDoAnuncio(an, esc, !m.cat && m.catML === an.id) : '') + op + '</select><button type="button" class="g-ml-anunciar" title="Cadastra um anúncio novo deste produto no Mercado Livre, por aqui mesmo" style="cursor:pointer;border:0;border-radius:5px;padding:3px 8px;margin-top:4px;background:#ffe600;color:#14100a;font-weight:700;font-size:11px">\uD83D\uDCE2 Anunciar</button></div></td>';
  }

  /* 2.1.42 — o dono (25/12): "Ajusta a ordem pra MLivre, Shopee, TikTok, Magalu, Amazon, Madeira Madeira, Leroy Merlin e Shein q aparece no
     esteira grade". O que não está nessa lista vai pro fim, na ordem em que o Bling mostra. */
  var ORDEM = [/^\s*mlivre\s*$|mercado\s*livre/i, /shopee/i, /tik\s*tok/i, /magalu|magazine\s*luiza/i, /amazon/i, /madeira/i, /leroy/i, /shein/i];
  function esteiraOrdemDasLojas(nomes) {
    var lugar = function (n) { for (var i = 0; i < ORDEM.length; i++) if (ORDEM[i].test(n)) return i; return ORDEM.length; };
    return (nomes || []).map(function (n, i) { return { n: n, l: lugar(n), i: i }; }).sort(function (a, b) { return a.l - b.l || a.i - b.i; }).map(function (x) { return x.n; });
  }

  function esteiraFaltaDaCategoria(ml) { if (ml.motivoCat) return 'não consegui ler as categorias do Bling — ' + ml.motivoCat; return 'a categoria "' + ml.cat + '" não tem o código do Mercado Livre no Bling (Categorias de produtos → carrinho → MLIVRE → ID na loja)'; }

  /* escreve a margem do Clássico e a do Premium, cada uma no preço dela (`so`: 'c' ou 'p' — só aquela). O pedido mais novo de cada uma vence;
     preço vazio limpa. O que é da LINHA (sem SKU, categoria sem código) aparece uma vez, no Clássico. */
  function esteiraMargemMLNaCelula(fila, caixa, sku, ml, textoDaMargem, so) {
    var el = {}; TIPOS.forEach(function (t) { el[t[0]] = caixa && caixa.querySelector('.g-ml-' + t[0]); });
    if (!el.c || !el.p) return false;
    var nada = { texto: '', titulo: '', classe: 'mc-falta' }, s = String(sku == null ? '' : sku).trim();
    var por = function (l, t) { esteiraEscreverMargem(el[l], t, 'g-marg g-mc g-ml-' + l); };   /* ct-esteira-margem.js: o MKTP e, embaixo, o FLEX */
    var vezDe = function (l) { var k = 'data-mc-vez-' + l, v = String((Number(caixa.getAttribute(k)) || 0) + 1); caixa.setAttribute(k, v); return v; };
    /* (Codex #1823) categoria ESCOLHIDA sem código do ML: não há conta — mostrar a da outra categoria seria número errado */
    var daLinha = !s ? { texto: 'sem SKU', titulo: '', classe: 'mc-falta' } : ml && ml.semCodigo ? { texto: ml.motivoCat ? 'MC ? não li o Bling' : 'MC ? sem vínculo no ML', titulo: esteiraFaltaDaCategoria(ml), classe: 'mc-falta' } : null;
    if (daLinha) { vezDe('c'); vezDe('p'); por('c', daLinha); por('p', nada); return true; }
    TIPOS.forEach(function (t) {
      var l = t[0], n = Number(ml && ml[t[2]]); if (so && so !== l) return;
      var vez = vezDe(l);
      if (!(n > 0) || !isFinite(n)) { por(l, nada); return; }
      por(l, { texto: 'MC …', titulo: 'Margem de contribuição: calculando', classe: 'mc-falta' });
      if (!fila) return;   /* só marcou a espera: a resposta que estava a caminho morreu */
      fila.pedir(s, 'ml', n, function (r) {
        if (caixa.getAttribute('data-mc-vez-' + l) !== vez) return;
        por(l, textoDaMargem('ml', r, t[1]));
        if (/^MC \?/.test(el.p.textContent) && el.c.textContent === el.p.textContent) por('p', nada);   /* o mesmo "falta" não se repete */
      }, ml.catML || '');
    });
    return true;
  }

  /* liga os campos da coluna. amb: { anunciar?(linha), linhas(), fila(), precoNum, codigoDaCategoria(nome) → Promise, textoDaMargem, mudou(ri), depois, cancelar } */
  function esteiraLigarColunaML(wrap, amb) {
    if (!wrap) return;
    wrap.querySelectorAll('.g-ml').forEach(function (caixa) {
      var linha = amb.linhas()[parseInt(caixa.getAttribute('data-mlr'), 10)];
      if (!linha) return;
      if (!linha.ml) linha.ml = { precoC: null, precoP: null, cat: '', catML: '' };
      var relogios = {};
      var ja = function (so) {
        if (linha.ml.cat && !linha.ml.catML && !linha.ml.semCodigo) return;   /* o código da categoria ainda vem: quem o traz chama de novo */
        esteiraMargemMLNaCelula(amb.fila(), caixa, linha.sku, linha.ml, amb.textoDaMargem, so); };
      var bt = caixa.querySelector('.g-ml-anunciar'); if (bt && amb.anunciar) bt.addEventListener('click', function () { amb.anunciar(linha); });
      var sel = caixa.querySelector('.g-ml-cat');
      caixa.querySelectorAll('.g-ml-preco').forEach(function (inp) {
        var t = TIPOS.filter(function (x) { return x[0] === inp.getAttribute('data-tipo'); })[0]; if (!t) return;
        inp.addEventListener('focus', function () { inp.select(); });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
        inp.addEventListener('input', function () {
          linha.ml[t[2]] = amb.precoNum(inp.value);
          if (linha.ml.an && linha.ml.an.some(function (a) { return a.tipo === t[0]; })) { linha.ml.mexeu[t[0]] = true; if (amb.vaiSalvar) amb.vaiSalvar(); }   /* 2.1.61 */
          else { linha.ml.simulou = linha.ml.simulou || {}; linha.ml.simulou[t[0]] = true; }   /* 2.1.70: o tipo sem an\u00fancio s\u00f3 simula \u2014 o salvar diz isso quando \u00e9 s\u00f3 o que mudou */
          esteiraMargemMLNaCelula(null, caixa, linha.sku, linha.ml, amb.textoDaMargem, t[0]);
          amb.cancelar(relogios[t[0]]); relogios[t[0]] = amb.depois(function () { ja(t[0]); }, 700);
          amb.mudou(parseInt(caixa.getAttribute('data-mlr'), 10));
        });
      });
      var avisar = function () { var ri = parseInt(caixa.getAttribute('data-mlr'), 10); amb.mudou(ri); if (amb.mudouCategoria) amb.mudouCategoria(ri); };   /* 2.1.46: a comissão da Amazon também sai desta categoria */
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
        amb.cancelar(relogios.c); amb.cancelar(relogios.p); linha.ml.catMexeu = true;   /* a categoria desta linha foi escolhida depois que a grade abriu */
        if (sel.value === DO_ANUNCIO && linha.ml.doAnuncio) { linha.ml.cat = ''; linha.ml.catML = linha.ml.doAnuncio.id; linha.ml.semCodigo = false; linha.ml.motivoCat = ''; ja(); avisar(); return; }   /* 2.1.70: a do an\u00fancio j\u00e1 \u00c9 um c\u00f3digo do Mercado Livre */
        linha.ml.cat = sel.value;
        if (sel.value) { resolver(true); return; }
        linha.ml.catML = ''; linha.ml.semCodigo = false; ja(); avisar();
      });
      if (linha.ml.cat && !linha.ml.catML && !linha.ml.semCodigo) resolver(false); else ja();
    });
  }
  var CSS = '.g-ml{display:flex;flex-direction:column;align-items:center;gap:2px}#gradeTbl .g-ml-col{background:rgba(240,180,41,.05)}#gradeTbl thead th.g-ml-col{background:#201e1c}'   /* o cabeçalho fica parado enquanto a tela rola: opaco, senão o texto de baixo aparece nele */
    + '.g-ml-linha{display:flex;align-items:center;gap:5px;justify-content:flex-end;width:132px}.g-ml-nome{font-size:11px;font-weight:700;color:#e7e9ee}.g-ml-linha:not(:first-child){margin-top:4px;padding-top:5px;border-top:1px solid #363c4a}';

  var tudo = { esteiraLojaML: esteiraLojaML, esteiraOrdemDasLojas: esteiraOrdemDasLojas, esteiraDadosML: esteiraDadosML, ESTEIRA_ML_CABECALHO: CABECALHO, esteiraColunaMLHtml: esteiraColunaMLHtml, esteiraMargemMLNaCelula: esteiraMargemMLNaCelula, esteiraFaltaDaCategoria: esteiraFaltaDaCategoria, esteiraLigarColunaML: esteiraLigarColunaML, ESTEIRA_ML_CSS: CSS, esteiraPorCategoriaDoAnuncio: esteiraPorCategoriaDoAnuncio, esteiraMostrarCategoriaDoAnuncio: esteiraMostrarCategoriaDoAnuncio, esteiraCategoriasDosAnuncios: esteiraCategoriasDosAnuncios, ESTEIRA_ML_DO_ANUNCIO: DO_ANUNCIO, esteiraNadaPraSalvarML: esteiraNadaPraSalvarML, esteiraNasLinhas: esteiraNasLinhas, esteiraRefazRotulosML: esteiraRefazRotulosML };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
