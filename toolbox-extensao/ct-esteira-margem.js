/* ESTEIRA — A MARGEM DE CONTRIBUIÇÃO DE VERDADE NA GRADE (Toolbox 2.1.38, 25/12/2026), fora do ct-esteira.js (que já passa
   do teto de linhas).
   O dono, 24/12/2026: "será q não tinha como a gente colocar um calculador de margem de contribuição? … em R$ e %. …
   Talvez até na esteira mesmo … lá mesmo mostrasse a MC em R$ e %"; 25/12: "a gente tem tudo, é só rodar mm a esteira,
   atualizar a toolbox, e mandar bala na nossa calculadora".
   A "margem" que a grade mostrava era (preço − custo) ÷ preço: sem comissão, tarifa fixa, frete nem imposto. Aqui cada
   célula pede ao servidor (pelo FUNDO da extensão — bg-margem.js; a chave nunca passa por esta página) a margem de
   contribuição daquele SKU naquele preço e mostra em R$ e %. Enquanto não chega, ou quando falta dado, a célula diz —
   não mostra a conta antiga com cara de margem.
   As funções de cima são PURAS (o scripts/teste-toolbox-esteira-margem.js as roda de verdade); a de baixo é a fila. */
(function (raiz) {
  'use strict';

  /* o nome do marketplace na grade (a loja do Bling) → o canal da calculadora | null (canal que ela não conhece) */
  function esteiraCanalDoMarketplace(nome) {
    var n = String(nome == null ? '' : nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/mercado\s*livre|mercadolivre|\bmlivre\b|\bmeli\b|(^|[^a-z])ml([^a-z]|$)/.test(n)) return 'ml';
    if (/shopee/.test(n)) return 'shopee';
    if (/tik\s*tok/.test(n)) return 'tiktok';
    if (/magalu|magazine\s*luiza/.test(n)) return 'magalu';
    /* 2.1.46: a loja "Amazon Full" (FBA) paga outro frete: a célula dela não mostra a conta do DBA; o FBA está em "margens" */
    if (/amazon/.test(n)) return /full|fba/.test(n) ? null : 'amazon';
    return null;
  }

  function brl(v) { var n = Number(v); var p = Math.abs(n).toFixed(2).split('.'); return (n < 0 ? '\u2212' : '') + 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function pct(v) { return (Math.round(Number(v) * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '') + '%'; }
  function linhaDaConta(nome, m) {
    if (!m) return nome + ': sem dado';
    if (!m.ok) return nome + ': falta ' + (m.falta || []).join(', ');
    var c = m.componentes || {};
    return nome + ': ' + brl(m.mc) + ' (' + pct(m.mc_pct) + ') = preço ' + brl(m.preco) + ' − custo ' + brl(c.custo) + ' − tarifa ' + brl(c.tarifa) + ' − frete ' + brl(c.frete) + ' − imposto ' + brl(c.imposto);
  }
  /* a cor da célula pela MC em % do preço: negativa = vermelho; até 10% = amarelo; acima = verde */
  function classeDaMc(mcPct) { var p = Number(mcPct); return !(p >= 0) ? 'mc-neg' : (p < 10 ? 'mc-fina' : 'mc-ok'); }

  /* o que a célula mostra a partir da resposta do fundo ({ ok, dados } | { ok:false, motivo }) pra UM canal
     → { texto, titulo, classe } — texto curto (cabe embaixo do preço); o título é a conta inteira */
  /* 2.1.40 (o print do dono, 25/12: "MC ?" sem dizer nada na Shopee e no TikTok): o porquê, curto, na própria célula */
  function motivoCurto(falta) {
    var t = (Array.isArray(falta) ? falta : [falta]).join(' | ').toLowerCase();
    if (/admin_key|empresa na central/.test(t)) return ' ver Central';
    if (/coparticipa/.test(t)) return ' sem tabela';
    if (/custo/.test(t)) return ' sem custo';
    if (/al[ií]quota|imposto/.test(t)) return ' sem imposto';
    if (/peso/.test(t)) return ' sem peso';
    if (/categoria|nenhum an[uú]ncio/.test(t)) return ' sem categoria';
    if (/servidor|extens[aã]o|respond/.test(t)) return ' sem resposta';
    return '';
  }

  /* 2.1.45 (25/12) — o dono: "na verdade é MC MKTP e MC quando FLEX. dá pra vc colocar uma linha embaixo dos MC em mlivre, shopee e até magalu … e deixar
     claro ali qto seria nosso lucro se o envio não fosse pelo mktp, mas sim FLEX". `f` = o `flex` que o servidor manda (lib/margem-no-flex): um número, ou
     dois quando depende da distância do comprador (nunca a média; a cor é a do menor). → { texto, classe, linha (a conta, pro título) } | null
     (Codex #1940) o FLEX não depende da conta pelo marketplace: anúncio que é só do Flex tem o dele e não tem o outro. `semMktp`: aí só aparece se
     fechou (o "?" dos dois diria a mesma falta). `previsto`: a categoria é previsão, e a dúvida vale pra tarifa do Flex também */
  function doFlex(f, semMktp, previsto) {
    if (!f || (semMktp && !f.ok)) return null;
    if (!f.ok) return { texto: '?', classe: 'mc-falta', linha: 'No FLEX: falta ' + (f.falta || []).join(', ') };
    var mc = f.mc, dois = mc.length > 1, de = brl(mc[0]) + (dois ? ' a ' + brl(mc[1]).replace('R$ ', '') : '');
    return { texto: (f.aproximado || previsto ? '\u2248' : '') + de + (dois ? '' : ' \u00b7 ' + pct(f.mc_pct[0])), classe: classeDaMc(f.mc_pct[0]),
      linha: 'No FLEX (nosso motoboy entrega): ' + de + ' (' + f.mc_pct.map(pct).join(' a ') + ') \u00b7 tarifa ' + brl(f.tarifa) + ' \u00b7 ' + f.explica + (f.aproximado ? ' \u00b7 \u2248 ' + f.aproximado : '') };
  }
  /* 2.1.56 (28/12) — o dono: "faz considerar o desconto de 50% na nossa esteira!". O Magalu dá metade do frete a quem passa de 97% no despacho no prazo: o
     número de cima conta com ela. `s` = o `sem50` do servidor, que só vem quando a loja não tem o desconto (ou não se sabe): o lucro com o frete que ela paga — cheio ou, se o Magalu disser que o nível é o de 25%, com ele (o dono:
     "88% não é frete cheio, é reduzido. Atenção quanto a isso"; nas vendas de setembro a dezembro não apareceu nenhuma com 25%) */
  function freteCheio(s) {
    if (!s) return null;
    var nome = s.nivel === '25' ? 'FRETE \u221225%' : 'FRETE CHEIO';
    return { nome: nome, texto: (s.aproximado ? '\u2248' : '') + brl(s.mc) + ' \u00b7 ' + pct(s.mc_pct), classe: classeDaMc(s.mc_pct),
      linha: 'Com o ' + nome + ' (' + brl(s.frete) + (s.sabido ? ', o que a loja paga hoje' : '') + '): ' + brl(s.mc) + ' (' + pct(s.mc_pct) + '). Os 50% s\u00f3 valem acima de 97% no despacho no prazo' };
  }
  /* escreve na célula: o lucro pelo envio do marketplace e, embaixo, o do frete cheio (Magalu) e o do FLEX, cada um com o nome. `base`: as classes que são do elemento */
  function esteiraEscreverMargem(el, t, base) {
    el.textContent = t.texto; el.title = t.titulo; el.className = base + ' ' + t.classe;
    var doc = el.ownerDocument; if ((!t.flex && !t.cheio) || !doc || !el.insertBefore) return;
    var no = function (classe, texto) { var s = doc.createElement('span'); s.className = classe; s.textContent = texto; return s; };
    el.insertBefore(no('g-mc-r', t.cheio ? 'FRETE \u221250%' : 'MKTP'), el.firstChild);
    [[t.cheio && t.cheio.nome, t.cheio], ['FLEX', t.flex]].forEach(function (p) { if (!p[1]) return; var x = no('g-mc-flex ' + p[1].classe, p[1].texto); x.insertBefore(no('g-mc-r', p[0]), x.firstChild); el.appendChild(x); });
  }

  /* `tipo` ('gold_special' | 'gold_pro'), só no ML: mostra ESSE tipo, e não o do anúncio (a coluna do ML mostra os dois) */
  function esteiraTextoDaMargem(canal, resposta, tipo) {
    if (!resposta || resposta.ok !== true || !resposta.dados) return { texto: 'MC ?' + motivoCurto((resposta && resposta.motivo) || 'sem resposta'), titulo: 'Margem de contribuição: ' + ((resposta && resposta.motivo) || 'sem resposta'), classe: 'mc-falta' };
    var d = resposta.dados, c = d.canais ? d.canais[canal] : null;
    if (!c) return { texto: 'MC ?', titulo: 'Margem de contribuição: o servidor não devolveu este canal', classe: 'mc-falta' };
    var rodape = [];
    if (d.custo && d.custo.valor != null) rodape.push('custo: ' + d.custo.fonte);
    if (d.aliquota && d.aliquota.valor != null) rodape.push('imposto ' + pct(d.aliquota.valor) + (d.aliquota.aviso ? ' (' + d.aliquota.aviso + ')' : ''));
    var avisos = (c.avisos || []).slice(0, 4);
    if (canal === 'ml') {
      var tipoPremium = c.tipo_do_anuncio === 'gold_pro';
      var querPremium = tipo ? tipo === 'gold_pro' : tipoPremium;
      var meu = querPremium ? c.premium : c.classico, letra = querPremium ? 'P' : 'C', fx = doFlex(meu ? meu.flex : null, !(meu && meu.ok), c.categoria_prevista);
      var linhas = ['Margem de contribuição no Mercado Livre (1 unidade)', linhaDaConta('Clássico', c.classico), linhaDaConta('Premium', c.premium)];
      if (c.anuncio_de_referencia) linhas.push('anúncio: ' + c.anuncio_de_referencia + (c.tipo_do_anuncio ? ' (' + (tipoPremium ? 'Premium' : 'Clássico') + ')' : ''));
      if (!meu || !meu.ok) {
        var falta = (meu && meu.falta) || c.falta || ['sem dado'];
        return { texto: 'MC ?' + motivoCurto(falta), titulo: linhas.concat(['falta: ' + falta.join(', ')], fx ? [fx.linha] : [], avisos, rodape).join('\n'), classe: 'mc-falta', flex: fx };
      }
      /* 2.1.39 — sem anúncio e com a categoria só PREVISTA pelo nome: o número leva o ≈ (pode mudar se a categoria for outra) */
      return { texto: (c.categoria_prevista ? '\u2248' : '') + (tipo ? '' : letra + ' ') + brl(meu.mc) + ' · ' + pct(meu.mc_pct), titulo: linhas.concat(fx ? [fx.linha] : [], avisos, rodape, ['não inclui: ' + (meu.nao_inclui || []).join('; ')]).join('\n'), classe: classeDaMc(meu.mc_pct), flex: fx };
    }
    var fl = doFlex(c.flex, !c.ok);
    if (!c.ok) return { texto: 'MC ?' + motivoCurto(c.falta || ['dado']), titulo: ['Margem de contribuição: falta ' + (c.falta || ['dado']).join(', ')].concat(fl ? [fl.linha] : [], rodape).join('\n'), classe: 'mc-falta', flex: fl };
    var ch = freteCheio(c.sem50);
    /* 2.1.42 — `aproximado` (texto do servidor): o número leva o ≈, e o porquê vem logo embaixo da conta */
    return { texto: (c.aproximado ? '\u2248' : '') + brl(c.mc) + ' · ' + pct(c.mc_pct), titulo: [linhaDaConta('Margem de contribuição (1 unidade)', c)].concat(c.aproximado ? ['\u2248 ' + c.aproximado] : [], ch ? [ch.linha] : [], fl ? [fl.linha] : [], avisos, rodape, ['não inclui: ' + (c.nao_inclui || []).join('; ')]).join('\n'), classe: classeDaMc(c.mc_pct), cheio: ch, flex: fl };
  }

  /* A FILA: uma consulta por (SKU, canal, preço), guardada; no máximo 2 ao mesmo tempo (cada uma do ML são ~5 chamadas
     do servidor ao ML). `mandar(msg)` → Promise da resposta do fundo. */
  function criarEsteiraMargem(mandar, opcoes) {
    var o = opcoes || {}, MAX = o.simultaneas > 0 ? o.simultaneas : 2, VALE_MS = o.valeMs > 0 ? o.valeMs : 10 * 60 * 1000;
    var agora = typeof o.agora === 'function' ? o.agora : function () { return Date.now(); };
    var guardado = {}, fila = [], rodando = 0;
    function chave(sku, canal, preco, cat) { return String(sku) + '|' + canal + '|' + (Math.round(Number(preco) * 100) / 100) + (cat ? '|' + cat : ''); }
    function proximo() {
      while (rodando < MAX && fila.length) {
        (function (item) {
          rodando++;
          var precos = {}; precos[item.canal] = item.preco;
          var fim = function (resp) {
            rodando--;
            var r = resp && typeof resp === 'object' ? resp : { ok: false, motivo: 'a extensão não respondeu (recarregue a página)' };
            /* só o que deu certo fica guardado: a falha (servidor fora, chave) é tentada de novo no próximo pedido */
            if (r.ok) guardado[item.k] = { em: agora(), r: r }; else delete guardado[item.k];
            var esperando = item.esperando; item.esperando = [];
            for (var i = 0; i < esperando.length; i++) { try { esperando[i](r); } catch (e) { /* uma célula que sumiu não derruba as outras */ } }
            proximo();
          };
          var p;
          try { var msg = { tipo: 'TB_MARGEM_PRODUTO', sku: item.sku, precos: precos }; if (item.cat) msg.categoria_ml = item.cat; p = mandar(msg); } catch (e) { p = null; }
          if (p && typeof p.then === 'function') p.then(fim, function () { fim(null); }); else fim(null);
        })(fila.shift());
      }
    }
    /* pede a margem; `pronto(resposta)` é chamado uma vez. Devolve false quando não há o que pedir. */
    function pedir(sku, canal, preco, pronto, categoriaML) {
      var s = String(sku == null ? '' : sku).trim(), n = Number(preco);
      if (!s || !canal || !isFinite(n) || !(n > 0)) return false;
      var cat = (canal === 'ml' || canal === 'amazon') && typeof categoriaML === 'string' && /^[A-Z]{3}\d{1,12}$/.test(categoriaML) ? categoriaML : '';
      var k = chave(s, canal, n, cat), g = guardado[k];
      if (g && g.r && (agora() - g.em) < VALE_MS) { pronto(g.r); return true; }
      if (g && g.item) { g.item.esperando.push(pronto); return true; }
      var item = { k: k, sku: s, canal: canal, preco: Math.round(n * 100) / 100, cat: cat, esperando: [pronto] };
      guardado[k] = { item: item };
      fila.push(item); proximo();
      return true;
    }
    return { pedir: pedir, pendentes: function () { return fila.length + rodando; } };
  }

  /* Escreve a margem numa célula da grade. `el` = o <span class="g-marg">; o pedido mais novo da célula vence (quem digita
     rápido não vê a resposta do preço anterior). Canal que a calculadora não conhece → devolve false e a célula fica como está. */
  /* O preço MUDOU e a consulta nova ainda vai esperar a pessoa parar de digitar: a resposta que está a caminho é do preço
     velho e não pode ser escrita ao lado do preço novo (Codex, #1805). A vez da célula sobe JÁ, não só quando a consulta sai. */
  /* 2.1.39 (25/12/2026) — o dono: "no cadastro do Bling, ANTES de exportar pra qqer marketplace, a gente sempre preenche a
     categoria. que já tem associação com uma no marketplace" (na tela da categoria: MLIVRE → "ID na loja" MLB277421). O
     vínculo de categoria que o Bling devolve pro produto (`vinculosCategoriasLojas`) → o código da categoria no ML, ou ''.
     Só vale o que TEM a cara de um código do ML (MLB + números): primeiro nos campos conhecidos, depois em qualquer campo
     de texto do vínculo. Não achou → '' (o servidor prevê pelo nome e diz que é previsão). */
  function esteiraCategoriaMLDoVinculo(c) {
    if (!c || typeof c !== 'object') return '';
    var ehCodigo = function (v) { return (typeof v === 'string' || typeof v === 'number') && /^ML[A-Z]\d{1,12}$/.test(String(v).trim()); };
    var conhecidos = ['idCategoria', 'idCategoriaLoja', 'idNaLoja', 'codigo', 'codigoCategoria', 'idExterno'];
    for (var i = 0; i < conhecidos.length; i++) if (ehCodigo(c[conhecidos[i]])) return String(c[conhecidos[i]]).trim();
    var achados = [];
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k) && ehCodigo(c[k]) && achados.indexOf(String(c[k]).trim()) < 0) achados.push(String(c[k]).trim());
    return achados.length === 1 ? achados[0] : '';   /* dois códigos diferentes no mesmo vínculo: não sei qual é */
  }

  function esteiraMargemEspera(el) {
    if (!el) return false;
    el.setAttribute('data-mc-vez', String((Number(el.getAttribute('data-mc-vez')) || 0) + 1));
    el.textContent = 'MC …'; el.title = 'Margem de contribuição: calculando'; el.className = 'g-marg g-mc mc-falta';
    return true;
  }

  function esteiraMargemNaCelula(fila, el, sku, nomeDoMarketplace, preco, categoriaML) {
    var canal = esteiraCanalDoMarketplace(nomeDoMarketplace);
    if (!el || !canal) return false;
    var n = Number(preco), s = String(sku == null ? '' : sku).trim();
    var vez = String((Number(el.getAttribute('data-mc-vez')) || 0) + 1);
    el.setAttribute('data-mc-vez', vez);
    var por = function (t) { esteiraEscreverMargem(el, t, 'g-marg g-mc'); };
    if (!s || !isFinite(n) || !(n > 0)) { por({ texto: '', titulo: '', classe: 'mc-falta' }); return true; }
    por({ texto: 'MC …', titulo: 'Margem de contribuição: calculando', classe: 'mc-falta' });
    fila.pedir(s, canal, n, function (resp) {
      if (el.getAttribute('data-mc-vez') !== vez) return;
      por(esteiraTextoDaMargem(canal, resp));
    }, categoriaML);
    return true;
  }

  /* o estilo das três cores (entra uma vez, junto do estilo da grade) */
  /* 2.1.43 (o dono, 25/12: "tenta deixar a Margem de Contribuição, Lucro, melhor informado, só mostra um número verde e mais nada, tá mto solto.
     Deixa o número tb um pouco maior"): o nome em cima (Lucro / Prejuízo), o número grande e um fundo da cor dele. O nome é do CSS: o texto da
     célula continua sendo só o valor. Sem número (calculando, falta alguma coisa), fica pequeno e cinza, sem o nome */
  var NUMERO = '.g-marg.g-mc.mc-ok,.g-marg.g-mc.mc-fina,.g-marg.g-mc.mc-neg';
  var ESTEIRA_MARGEM_CSS = '.g-marg.g-mc{white-space:nowrap;cursor:help;height:auto;line-height:1.25;font-size:10.5px}' +
    NUMERO + '{font-size:13.5px;font-weight:700;padding:3px 8px;border-radius:6px;text-align:center;margin:2px 0}' +
    NUMERO.replace(/mc-(ok|fina|neg)/g, '$&::before') + '{content:"LUCRO (MC)";display:block;font-size:8.5px;font-weight:600;letter-spacing:.4px;color:#9aa2b1}' +
    '.g-marg.g-mc.mc-neg::before{content:"PREJU\u00cdZO (MC)"}' +
    /* 2.1.45: as duas linhas, MKTP e FLEX, com o nome pequeno na frente do n\u00famero */
    '.g-mc-r{font-size:9px;font-weight:600;letter-spacing:.3px;color:#9aa2b1;margin-right:5px;vertical-align:1px}.g-mc-flex{display:block;font-size:12.5px;border-top:1px solid rgba(255,255,255,.1);margin-top:2px;padding-top:2px}' +
    '.g-marg.g-mc .g-mc-flex.mc-ok{color:#4ade80}.g-marg.g-mc .g-mc-flex.mc-fina{color:#f0b429}.g-marg.g-mc .g-mc-flex.mc-neg{color:#ff6b6b}.g-marg.g-mc .g-mc-flex.mc-falta{color:#8b93a3}' +
    '.g-marg.g-mc.mc-ok{color:#4ade80;background:rgba(34,197,94,.13)}.g-marg.g-mc.mc-fina{color:#f0b429;background:rgba(240,180,41,.13)}.g-marg.g-mc.mc-neg{color:#ff6b6b;background:rgba(239,68,68,.16)}.g-marg.g-mc.mc-falta{color:#8b93a3}' +
    '.g-cell .g-marg.g-mc.mc-ok{color:#4ade80}.g-cell .g-marg.g-mc.mc-fina{color:#f0b429}.g-cell .g-marg.g-mc.mc-neg{color:#ff6b6b}.g-cell .g-marg.g-mc.mc-falta{color:#8b93a3;font-weight:400}';
  /* a legenda no alto da grade: o que é o número e o que ele não desconta */
  var ESTEIRA_MARGEM_LEGENDA = '<b style="color:#4ade80">Lucro (MC)</b> = pre\u00e7o \u2212 custo \u2212 taxas \u2212 frete \u2212 imposto, por unidade. N\u00e3o desconta Ads, afiliado, cupom e campanha.<br>' +
    '<b>MKTP</b>: o marketplace entrega \u00b7 <b>FLEX</b>: o nosso motoboy entrega<br>' +
    '<b>FRETE \u221250%</b> (Magalu): com o desconto do despacho no prazo \u00b7 <b>FRETE CHEIO</b>: sem ele<br>' +
    '<span style="color:#4ade80">verde</span>: acima de 10% \u00b7 <span style="color:#f0b429">amarelo</span>: at\u00e9 10% \u00b7 <span style="color:#ff6b6b">vermelho</span>: preju\u00edzo \u00b7 \u2248: aproximado (passe o mouse)';

  /* 28/12 (o dono, com sete kits novos na grade: "pq deu erro nessa esteira? é um produto KIT a maioria"): o kit recém-criado não tem fornecedor, e a coluna
     Custo ficava em "—". O que o Bling não deu, pergunta ao servidor: o custo do dashboard ou a soma dos componentes do kit. Produto simples COM fornecedor
     e sem custo continua "erro cadastro": quem corrige é a pessoa. `achado`: { custo, temFornecedor, erro }; `volta.fora`: o servidor não respondeu, não
     insiste nas outras linhas → o mesmo achado, ou { custo, doServidor: true }; `motivo` diz de onde veio, ou por que não há */
  function esteiraCustoQueFaltou(achado, linha, volta, pedir) {
    var sem = function (motivo) { return Object.assign({}, achado, { motivo: motivo }); }, SEM = 'o servidor n\u00e3o respondeu';
    if (achado.custo != null || (achado.temFornecedor && !linha.kit) || !linha.sku) return Promise.resolve(achado);
    if (volta.fora) return Promise.resolve(sem(volta.fora));
    return Promise.resolve().then(function () { return pedir({ tipo: 'TB_CUSTO_DO_PRODUTO', sku: linha.sku }); }).catch(function () { return null; }).then(function (r) {
      var c = r && r.ok && r.dados && r.dados.custo, v = Number(c && c.valor);
      if (!r || !r.ok) { volta.fora = (r && r.motivo) || SEM; return sem(volta.fora); }
      return v > 0 ? { custo: v, temFornecedor: achado.temFornecedor, erro: false, doServidor: true, motivo: String(c.fonte || '') } : sem(String((c && c.motivo) || SEM));
    });
  }
  /* a célula do custo → { texto, embaixo, titulo } (`linha`: custo, custoFonte, custoMotivo, kit) */
  function esteiraCelulaDoCusto(linha, moeda) {
    if (linha.custo == null) return { texto: '\u2014', embaixo: linha.kit && linha.custoMotivo ? 'falta custo' : '', titulo: linha.custoMotivo ? 'Sem custo: ' + linha.custoMotivo : '' };
    var servidor = linha.custoFonte === 'servidor', soma = servidor && /^a soma dos componentes/.test(linha.custoMotivo || '');
    return { texto: moeda(linha.custo), embaixo: soma ? 'soma do kit' : servidor ? 'dashboard' : linha.custoFonte === 'kit' ? 'kit' : 'simples', titulo: servidor ? 'O custo \u00e9 ' + (linha.custoMotivo || 'o do servidor') : '' };
  }

  raiz.esteiraCustoQueFaltou = esteiraCustoQueFaltou; raiz.esteiraCelulaDoCusto = esteiraCelulaDoCusto;
  raiz.esteiraCanalDoMarketplace = esteiraCanalDoMarketplace;
  raiz.esteiraTextoDaMargem = esteiraTextoDaMargem; raiz.esteiraEscreverMargem = esteiraEscreverMargem;
  raiz.criarEsteiraMargem = criarEsteiraMargem;
  raiz.esteiraMargemNaCelula = esteiraMargemNaCelula;
  raiz.esteiraMargemEspera = esteiraMargemEspera;
  raiz.esteiraCategoriaMLDoVinculo = esteiraCategoriaMLDoVinculo;
  raiz.ESTEIRA_MARGEM_CSS = ESTEIRA_MARGEM_CSS; raiz.ESTEIRA_MARGEM_LEGENDA = ESTEIRA_MARGEM_LEGENDA;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraCustoQueFaltou: esteiraCustoQueFaltou, esteiraCelulaDoCusto: esteiraCelulaDoCusto, ESTEIRA_MARGEM_CSS: ESTEIRA_MARGEM_CSS, ESTEIRA_MARGEM_LEGENDA: ESTEIRA_MARGEM_LEGENDA, esteiraMargemEspera: esteiraMargemEspera, esteiraCategoriaMLDoVinculo: esteiraCategoriaMLDoVinculo, esteiraCanalDoMarketplace: esteiraCanalDoMarketplace, esteiraTextoDaMargem: esteiraTextoDaMargem, esteiraEscreverMargem: esteiraEscreverMargem, criarEsteiraMargem: criarEsteiraMargem, esteiraMargemNaCelula: esteiraMargemNaCelula, ESTEIRA_MARGEM_CSS: ESTEIRA_MARGEM_CSS };
})(typeof window !== 'undefined' ? window : globalThis);
