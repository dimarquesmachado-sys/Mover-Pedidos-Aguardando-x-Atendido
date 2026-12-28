/* ESTEIRA — O CARD "3 · PREÇO PELO LUCRO" DA GRADE (Toolbox 2.1.43, 25/12/2026). O dono: "eu coloco lucro mínimo 30% e ele já calcula e preenche
   os dois valores pros marketplaces dos produtos selecionados".

   A conta é do servidor (`preco-pela-margem`, lib/preco-pela-margem.js): o menor preço ,90 que dá pelo menos aquele lucro (o mesmo LUCRO (MC) da
   grade, % sobre o preço de venda) e o preço De, 30% acima, terminando em 4,90 ou 9,90. Aqui: quais produtos e lojas, e preencher.
     · só os produtos MARCADOS e as lojas escolhidas em "marketplaces" que já têm vínculo ou foram ativadas;
     · loja sem tabela de taxas não é mexida, e a tela diz qual; o que faltou em cada produto também;
     · só preenche a grade: nada vai pro Bling antes do Salvar. No Mercado Livre preenche a simulação: um preço no Clássico e outro no Premium.
   2.1.44 (25/12) — o dono: "vem com 30 meio apagadinho e engana … deixa sem nada"; "colocar margem de 95% buga não vai" (agora diz o máximo que
   existe em cada marketplace); e o DE nunca fica menor que o POR.
   2.1.45 (25/12) — "coloca tb opção de marcar quantos R$ de lucro, ao invés de só %. mas deixa o % primeiro lugar se fizer dropdown".
   2.1.56 (28/12) — "faz considerar o desconto de 50% na nossa esteira!": o preço do Magalu sai contando com metade do frete; a tela diz, e diz em quantos
   produtos vira prejuízo sem o desconto. */
(function (raiz) {
  'use strict';
  /* em % (o padrão): "30" / "30,5" → número de 1 a 99 | null. Em reais (`em` 'rs'): "10" / "10,50" / "1.250,00" → de 0,01 a 9.999 | null */
  function esteiraAlvoDoLucro(t, em) {
    var rs = em === 'rs', s = String(t == null ? '' : t).replace(rs ? /r\$|\s/gi : /%|\s/g, '');
    if (rs && (s.indexOf(',') >= 0 || /^\d{1,3}(\.\d{3})+$/.test(s))) s = s.replace(/\./g, '');
    var n = Number(s.replace(',', '.'));
    if (!s || !isFinite(n)) return null;
    if (rs) { n = Math.round(n * 100) / 100; return n >= 0.01 && n <= 9999 ? n : null; }
    return n >= 1 && n <= 99 ? n : null;
  }
  /* o lucro pedido, escrito: "30%" ou "R$ 10,50" */
  function alvoEscrito(alvo, em) { return em === 'rs' ? 'R$ ' + Number(alvo).toFixed(2).replace('.', ',') : String(alvo).replace('.', ',') + '%'; }
  /* o preço DE: 30% acima do POR, pra cima até terminar em 4,90 ou 9,90 — a mesma conta do servidor (lib/preco-pela-margem › precoDe) */
  function esteiraPrecoDe(por) {
    var c = Math.round(Number(por) * 100); if (!(c > 0)) return null;
    var n = Math.ceil((Math.round(c * 1.3) - 90) / 100); while (((n % 10) + 10) % 5 !== 4) n++;
    return (n * 100 + 90) / 100;
  }
  /* a pessoa acabou de digitar um preço. POR maior que o DE não existe em marketplace nenhum: digitou o POR, o DE sobe junto; digitou o DE, só avisa.
     → '' | 'subiu' (c.preco mudou) | 'menor' */
  function esteiraConferirDePor(c, campo) {
    if (!c || c.promo == null || c.preco == null || !(c.promo > c.preco)) return '';
    if (campo !== 'promo') return 'menor';
    c.preco = esteiraPrecoDe(c.promo); return 'subiu';
  }


  /* amb: { alvo, em ('pct' | 'rs'), linhas: [linha], lojas: [nome], canalDe(nome) → 'shopee'|…|null, comML, pedir(linha, alvo, canais) → Promise { ok, dados } | { ok:false, motivo },
     vale() → a grade ainda é a mesma, andou(i, total) } → { preenchidos, semTabela: [loja], fora: ['SKU · Loja: motivo'], maximos: { nome: % }, cancelado } */
  async function esteiraPreencherPeloLucro(amb) {
    var out = { preenchidos: 0, semTabela: [], fora: [], maximos: {}, cancelado: false }, feitos = 0, prox = 0;
    async function uma(linha) {
      var nome = linha.sku || linha.nome || 'produto', porCanal = {}, canais = [];
      amb.lojas.forEach(function (mk) {
        var c = linha.p[mk]; if (!c || (!c.vinc && !c.ativar)) return;
        var k = amb.canalDe(mk);
        if (!k) { if (out.semTabela.indexOf(mk) < 0) out.semTabela.push(mk); return; }
        if (!porCanal[k]) { porCanal[k] = []; canais.push(k); }
        porCanal[k].push(mk);
      });
      if (amb.comML && linha.ml) { if (linha.ml.semCodigo) out.fora.push(nome + ' \u00b7 Mercado Livre: categoria sem o c\u00f3digo'); else canais.push('ml'); }
      if (!canais.length) { if (!amb.lojas.some(function (mk) { var c = linha.p[mk]; return c && (c.vinc || c.ativar); })) out.fora.push(nome + ': nenhuma loja ativa'); return; }
      if (!linha.sku) { out.fora.push(nome + ': sem SKU no Bling'); return; }
      var r = null; try { r = await amb.pedir(linha, amb.alvo, canais); } catch (e) { r = null; }
      if (!amb.vale()) { out.cancelado = true; return; }
      if (!r || !r.ok || !r.dados || !r.dados.canais) { out.fora.push(nome + ': ' + ((r && r.motivo) || 'o servidor n\u00e3o respondeu')); return; }
      /* servidor de antes da 2.1.45 n\u00e3o conhece o R$: leria "10 reais" como 10% e preencheria o pre\u00e7o errado */
      if (amb.em === 'rs' && r.dados.em !== 'rs') { out.fora.push(nome + ': o servidor ainda n\u00e3o calcula em R$ (falta a atualiza\u00e7\u00e3o dele); use o %'); return; }
      /* a resposta de um canal serve? O lucro que não existe em preço nenhum não é falha do produto: vai pro `maximos`, dito uma vez só */
      var serve = function (x, onde) {
        if (x && x.ok && x.preco_por > 0 && x.preco_de >= x.preco_por) return true;
        if (x && x.maximo > 0) out.maximos[onde] = Math.min(x.maximo, out.maximos[onde] || 100);
        else out.fora.push(nome + ' \u00b7 ' + onde + ': ' + (x && x.falta ? 'falta ' + x.falta.join('; ') : 'sem resposta'));
        return false;
      };
      canais.forEach(function (k) {
        var x = r.dados.canais[k];
        if (k === 'ml') {
          [['classico', 'precoC', 'Mercado Livre Cl\u00e1ssico'], ['premium', 'precoP', 'Mercado Livre Premium']].forEach(function (t) { if (serve(x && x[t[0]], t[2])) { linha.ml[t[1]] = x[t[0]].preco_por; out.preenchidos++; } });
          return;
        }
        if (!serve(x, porCanal[k].join(', '))) return;
        if (x.sem50) { var m = out.magalu50 = out.magalu50 || { prejuizo: 0, sabido: true }; if (x.sem50.mc < 0) m.prejuizo++; if (!x.sem50.sabido) m.sabido = false; }
        porCanal[k].forEach(function (mk) { var c = linha.p[mk]; c.preco = x.preco_de; c.promo = x.preco_por; c.promoLimpar = false; if (c.vinc) c.alterado = true; out.preenchidos++; });
      });
    }
    async function operario() { while (prox < amb.linhas.length && amb.vale()) { var l = amb.linhas[prox++]; await uma(l); feitos++; amb.andou(feitos, amb.linhas.length); } }
    await Promise.all([operario(), operario()]);
    if (!amb.vale()) out.cancelado = true;
    return out;
  }
  /* o que a tela diz depois */
  function esteiraResumoDoLucro(r, alvo, em) {
    var quanto = alvoEscrito(alvo, em);
    var t = r.preenchidos ? r.preenchidos + ' pre\u00e7o(s) preenchido(s) com lucro de pelo menos ' + quanto + (em === 'rs' ? ' por unidade' : '') + '. Confira e salve.' : 'Nenhum pre\u00e7o preenchido.';
    var m = Object.keys(r.maximos || {});
    if (m.length) t += ' ' + quanto + ' n\u00e3o existe em pre\u00e7o nenhum: tirando comiss\u00e3o e imposto, o m\u00e1ximo \u00e9 ' + m.map(function (k) { return r.maximos[k] + '% em ' + k; }).join(', ') + '. Digite um lucro menor.';
    var g = r.magalu50;
    if (g) t += ' No Magalu contei com os 50% de desconto no frete' + (g.sabido ? ', que a loja n\u00e3o tem hoje' : '; n\u00e3o sei se a loja tem hoje') + ': sem esse desconto o lucro \u00e9 menor' + (g.prejuizo ? ', e em ' + g.prejuizo + ' produto(s) vira preju\u00edzo' : '') + '.';
    if (r.semTabela.length) t += ' N\u00e3o mexi em ' + r.semTabela.join(', ') + ' (sem tabela de taxas).';
    if (r.fora.length) t += ' Ficaram de fora: ' + r.fora.slice(0, 4).join(' | ') + (r.fora.length > 4 ? ' | e mais ' + (r.fora.length - 4) : '') + '.';
    return t;
  }
  var CARD = function (bloco, titulo, linha, campo) {
    return '<div style="' + bloco + '"><div style="' + titulo + '" title="O LUCRO (MC) da grade com o envio do marketplace (MKTP): em % do pre\u00e7o de venda ou em R$ por unidade. Por: o menor pre\u00e7o final ,90 que d\u00e1 esse lucro. De: 30% acima, terminando em 4,90 ou 9,90. S\u00f3 preenche a grade: nada \u00e9 gravado antes do Salvar.">3 \u00b7 Pre\u00e7o pelo lucro (marcados)</div>' +
      '<div style="' + linha + '"><span style="font-size:12px;color:#c9cdd6">lucro m\u00ednimo</span><input id="gAcLucro" type="text" inputmode="decimal" value="" title="Digite o lucro que voc\u00ea quer: por exemplo 30 em % ou 10,50 em R$" style="' + campo + ';width:58px"><select id="gAcLucroEm" title="% do pre\u00e7o de venda, ou R$ de lucro por unidade" style="' + campo + ';cursor:pointer"><option value="pct">%</option><option value="rs">R$</option></select>' +
      '<button id="gAcLucroBt" style="cursor:pointer;border:1px solid #2ea043;border-radius:5px;background:#2ea043;color:#fff;font-weight:600;padding:5px 12px;font-size:12px">calcular e preencher</button></div></div>';
  };
  var tudo = { esteiraAlvoDoLucro: esteiraAlvoDoLucro, esteiraPrecoDe: esteiraPrecoDe, esteiraConferirDePor: esteiraConferirDePor, esteiraPreencherPeloLucro: esteiraPreencherPeloLucro, esteiraResumoDoLucro: esteiraResumoDoLucro, esteiraCardDoLucro: CARD };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
