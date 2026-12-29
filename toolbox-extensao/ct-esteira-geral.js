/* ESTEIRA — TODAS AS LINHAS DE UMA VEZ (Toolbox 2.1.54, 28/12/2026). O dono: "tenta fazer um ATIVAR GERAL, mas pra todos SKUs, e não só pra linha do
   SKU. e faz 1 possibilidade de eu selecionar 1 dos marketplaces e selecionar tudo q eu preenchi já. senão eu tenho q ir linha por linha, clicando
   IGUALAR TODOS … a linha 1 eu preenchi 1 valor e quero copiar pra todos outros marketplaces. A linha 2 eu preenchi outro preço e quero copiar pra
   todos outros marketplaces do sku da linha 2".

   No CABEÇALHO da tabela:
     · em cada loja, "⇄ copiar pras outras": cada linha copia o preço DELA naquela loja (DE e POR) pras outras lojas ativadas da mesma linha;
       o Mercado Livre também recebe, no Clássico e no Premium (2.1.63); como origem, ele tem um preço só: o do Clássico ou o do Premium vira o POR, e o DE sai pela regra da grade (30% acima);
     · em Ações, "+ ativar geral": ativa as lojas que faltam em todos os SKUs; com tudo ativado, vira "✕ tirar as vazias" (o Salvar não aceita loja
       nova sem preço, e antes só o "cancelar tudo" desfazia).
   Vale nos SKUs marcados, se há algum marcado, e nas lojas de "marketplaces". Copiar não ativa loja nenhuma (ativar cria vínculo no Salvar), e linha
   sem o DE, ou com o POR maior que o DE, não é copiada: a tela diz qual. Nada vai pro Bling antes do Salvar.
   Aqui só a conta e os textos, sem tela: o scripts/teste-toolbox-esteira-geral.js roda de verdade. */
(function (raiz) {
  'use strict';
  function ativa(c) { return !!c && (!!c.vinc || !!c.ativar); }
  function nomeDe(row) { return row.sku || row.nome || 'produto'; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function lista(l) { return l.slice(0, 6).join(', ') + (l.length > 6 ? ' e mais ' + (l.length - 6) : ''); }

  /* as linhas em que o "geral" vale: as marcadas; sem nenhuma marcada, todas */
  function esteiraLinhasDoGeral(linhas, marcados) {
    var m = linhas.filter(function (_, i) { return !!(marcados && marcados[i]); });
    return { linhas: m.length ? m : linhas.slice(), marcadas: m.length > 0 };
  }

  /* ── ativar ── */
  function cada(linhas, lojas, f) { var n = 0; linhas.forEach(function (row) { lojas.forEach(function (mk) { if (f(row, mk, row.p[mk])) n++; }); }); return n; }
  function falta(row, mk, c) { return !ativa(c); }
  function vazia(row, mk, c) { return !!c && !c.vinc && !!c.ativar && c.preco == null && c.promo == null; }
  function esteiraContarGeral(linhas, lojas) { return { faltam: cada(linhas, lojas, falta), vazias: cada(linhas, lojas, vazia) }; }
  function esteiraAtivarGeral(linhas, lojas) {
    var skus = linhas.filter(function (row) { return lojas.some(function (mk) { return falta(row, mk, row.p[mk]); }); }).length;
    return { skus: skus, lojas: cada(linhas, lojas, function (row, mk, c) { if (ativa(c)) return false; if (!c) c = row.p[mk] = { vinc: false }; c.ativar = true; return true; }) };
  }
  function esteiraTirarVazias(linhas, lojas) { return cada(linhas, lojas, function (row, mk, c) { if (!vazia(row, mk, c)) return false; c.ativar = false; return true; }); }

  /* ── igualar ── */
  var ORIGENS_ML = { ml_c: ['precoC', 'Mercado Livre Cl\u00e1ssico'], ml_p: ['precoP', 'Mercado Livre Premium'] };
  function esteiraNomeDaOrigem(origem) { return ORIGENS_ML[origem] ? ORIGENS_ML[origem][1] : origem; }
  /* o que a linha tem na origem → { mk, preco, promo, cat } ou { motivo }. No ML, um preço só: ele é o POR */
  function esteiraBaseDaLinha(row, origem, precoDe) {
    var ml = ORIGENS_ML[origem];
    if (ml) { var v = row.ml && row.ml[ml[0]]; return v > 0 ? { mk: origem, preco: precoDe(v), promo: v, cat: '' } : { motivo: 'sem pre\u00e7o' }; }
    var c = row.p[origem];
    if (!ativa(c)) return { motivo: 'loja n\u00e3o ativada' };
    if (c.preco == null) return { motivo: c.promo == null ? 'sem pre\u00e7o' : 'falta o DE' };
    if (c.promo != null && c.promo > c.preco) return { motivo: 'o POR est\u00e1 maior que o DE' };
    return { mk: origem, preco: c.preco, promo: c.promo == null ? null : c.promo, cat: c.cat || '' };
  }
  /* o que o cliente paga: o POR, ou o DE quando não há POR */
  function venda(c) { return c.promo != null ? c.promo : c.preco == null ? null : c.preco; }
  /* o que a loja já tem é igual ao da base? */
  function igual(c, base) { return c.preco === base.preco && (c.promo == null ? null : c.promo) === base.promo; }
  /* copia a base pras lojas ATIVADAS da linha. É a mesma peça do "igualar" de uma linha só; `amb.geral` = todas as linhas de uma vez: aí a loja que já
     tem aquele preço não entra no Salvar (senão o robô regravaria a grade inteira), e a categoria só preenche a que está vazia.
     amb: { geral, temCategoria(mk, nome), catML(mk, nome) } */
  function esteiraCopiarNaLinha(row, base, lojas, amb) {
    lojas.forEach(function (mk) {
      var c = row.p[mk]; if (!ativa(c)) return;
      var ja = amb.geral && igual(c, base);
      c.preco = base.preco;
      /* (Codex #238 r4) origem SEM promoção + destino COM: "igualar" tem que apagar a antiga no Bling (promoLimpar) */
      if (base.promo != null) { c.promo = base.promo; c.promoLimpar = false; }
      else if (c.promo != null) { c.promo = null; c.promoLimpar = true; }
      if (c.vinc && !ja) c.alterado = true;
      if (base.cat && !(amb.geral && c.cat) && amb.temCategoria(mk, base.cat)) { c.cat = base.cat; c.catAlterada = true; c.catML = amb.catML(mk, base.cat); }
    });
  }
  /* o que vai acontecer, sem mexer em nada: { itens: [{ row, base }], fora: ['SKU (motivo)'], precos, trocas, desligadas, destinos } —
     `trocas` = lojas que já têm outro preço e vão perder (o DE, ou o que o cliente paga: ganhar um POR também muda o preço — Codex #2348); `desligadas` = lojas não ativadas, que não recebem; `destinos` = as lojas fora a de origem; `anunciosML` = anúncios do Mercado Livre que mudam (trocasNoML(ml, preco), quando ele está escolhido) */
  function esteiraPlanoIgualar(linhas, origem, lojas, precoDe, trocasNoML) {
    var outras = lojas.filter(function (mk) { return mk !== origem; }), ml = !ORIGENS_ML[origem] && trocasNoML, p = { itens: [], fora: [], precos: 0, trocas: 0, desligadas: 0, destinos: outras.length + (ml ? 1 : 0), anunciosML: 0 };
    linhas.forEach(function (row) {
      var base = esteiraBaseDaLinha(row, origem, precoDe);
      if (base.motivo) { p.fora.push(nomeDe(row) + ' (' + base.motivo + ')'); return; }
      p.itens.push({ row: row, base: base });
      if (ml && row.ml) { p.precos += 2; p.anunciosML += ml(row.ml, venda(base)); }   /* o Clássico e o Premium */
      outras.forEach(function (mk) {
        var c = row.p[mk];
        if (!ativa(c)) { p.desligadas++; return; }
        p.precos++;
        if ((c.preco != null && c.preco !== base.preco) || (venda(c) != null && venda(c) !== venda(base))) p.trocas++;
      });
    });
    return p;
  }
  function esteiraPerguntaIgualar(p, origem) {
    var l = [];
    if (p.trocas) l.push(plural(p.trocas, 'loja j\u00e1 tem outro pre\u00e7o e ele vai ser trocado', 'lojas j\u00e1 t\u00eam outro pre\u00e7o e ele vai ser trocado') + '.');
    if (p.anunciosML) l.push('No Mercado Livre, ' + plural(p.anunciosML, 'an\u00fancio vai', 'an\u00fancios v\u00e3o') + ' pro mesmo pre\u00e7o, no Cl\u00e1ssico e no Premium.');
    return 'Copiar o pre\u00e7o de ' + esteiraNomeDaOrigem(origem) + ' pras outras lojas em ' + plural(p.itens.length, 'SKU', 'SKUs') + '?\n\n' + l.join(' ') + ' Nada vai pro Bling antes do Salvar.';
  }
  function esteiraResumoIgualar(p, origem) {
    var nome = esteiraNomeDaOrigem(origem), t;
    if (!p.destinos) t = 'S\u00f3 ' + nome + ' est\u00e1 escolhida em "marketplaces": escolha tamb\u00e9m as lojas que v\u00e3o receber.';
    else if (!p.itens.length) t = 'Nada pra copiar de ' + nome + '.' + (p.fora.length ? '' : ' Preencha o pre\u00e7o nessa coluna primeiro.');
    else if (!p.precos) t = 'As outras lojas ainda n\u00e3o est\u00e3o ativadas nestes SKUs. Clique em "+ ativar geral", \u00e0 direita, e copie de novo.';
    else t = nome + ' copiado pras outras lojas em ' + plural(p.itens.length, 'SKU', 'SKUs') + ' (' + plural(p.precos, 'pre\u00e7o', 'pre\u00e7os') + '). Confira e salve.' +
      (p.desligadas ? ' ' + plural(p.desligadas, 'loja n\u00e3o ativada n\u00e3o recebeu', 'lojas n\u00e3o ativadas n\u00e3o receberam') + '.' : '');
    return t + (p.fora.length ? ' Ficaram de fora: ' + lista(p.fora) + '.' : '');
  }

  /* ── o cabeçalho ── */
  var CSS = '.g-geral{cursor:pointer;margin-top:4px;border:1px solid #3b82f6;border-radius:5px;background:#132a4a;color:#7fb2ff;font-family:inherit;font-size:10.5px;font-weight:600;line-height:1.2;padding:4px 8px;white-space:nowrap}' +
    '.g-geral:hover{background:#1d3d6b;color:#fff}.g-geral+.g-geral{margin-left:4px}.g-geral.g-geral-at{border-color:#2ea043;background:#0f2a1a;color:#4ade80}.g-geral.g-geral-at:hover{background:#123b1f}' +
    '.g-geral.g-geral-tira{border-color:#d29922;background:#2b2410;color:#f0b429}';
  function botao(origem, texto, nome, esc) {
    return '<button class="g-geral" data-geral="' + esc(origem) + '" title="Em cada linha, copia o pre\u00e7o dela em ' + esc(nome) + ' pras outras lojas ativadas da mesma linha. Vale nos marcados; sem nenhum marcado, em todas as linhas. Nada vai pro Bling antes do Salvar.">\u21c4 ' + texto + '</button>';
  }
  function esteiraBotaoDaLoja(mk, esc) { return '<br>' + botao(mk, 'copiar pras outras', mk, esc); }
  function esteiraBotoesDoML(esc) { return '<br>' + botao('ml_c', 'copiar Cl\u00e1ssico', ORIGENS_ML.ml_c[1], esc) + botao('ml_p', 'copiar Premium', ORIGENS_ML.ml_p[1], esc); }
  function esteiraBotaoAtivarGeral() { return '<br><button class="g-geral g-geral-at" id="gGeralAtivar"></button>'; }
  /* o botão de Ações conforme o que falta: { texto, titulo, tirar } | null = nada a fazer */
  function esteiraRotuloAtivar(cont, marcadas, nLinhas) {
    var onde = marcadas ? ' (' + plural(nLinhas, 'marcado', 'marcados') + ')' : '';
    if (cont.faltam) return { texto: '+ ativar geral' + onde, titulo: 'Ativa todas as lojas que faltam em ' + (marcadas ? 'todos os SKUs marcados' : 'todos os SKUs da grade') + '. Depois \u00e9 s\u00f3 p\u00f4r o pre\u00e7o.', tirar: false };
    if (cont.vazias) return { texto: '\u2715 tirar as vazias' + onde, titulo: 'Desativa as lojas novas que ficaram sem pre\u00e7o (o Salvar n\u00e3o aceita loja nova sem pre\u00e7o)', tirar: true };
    return null;
  }

  var tudo = { esteiraLinhasDoGeral: esteiraLinhasDoGeral, esteiraContarGeral: esteiraContarGeral, esteiraAtivarGeral: esteiraAtivarGeral, esteiraTirarVazias: esteiraTirarVazias, esteiraNomeDaOrigem: esteiraNomeDaOrigem,
    esteiraBaseDaLinha: esteiraBaseDaLinha, esteiraCopiarNaLinha: esteiraCopiarNaLinha, esteiraPlanoIgualar: esteiraPlanoIgualar, esteiraPerguntaIgualar: esteiraPerguntaIgualar, esteiraResumoIgualar: esteiraResumoIgualar,
    ESTEIRA_GERAL_CSS: CSS, esteiraBotaoDaLoja: esteiraBotaoDaLoja, esteiraBotoesDoML: esteiraBotoesDoML, esteiraBotaoAtivarGeral: esteiraBotaoAtivarGeral, esteiraRotuloAtivar: esteiraRotuloAtivar };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
