/* ESTEIRA — O CARD "3 · PREÇO PELO LUCRO" DA GRADE (Toolbox 2.1.43, 25/12/2026). O dono: "eu coloco lucro mínimo 30% e ele já calcula e preenche
   os dois valores pros marketplaces dos produtos selecionados".

   A conta é do servidor (`preco-pela-margem`, lib/preco-pela-margem.js): o menor preço ,90 que dá pelo menos aquele lucro (o mesmo LUCRO (MC) da
   grade, % sobre o preço de venda) e o preço De, 30% acima, terminando em 4,90 ou 9,90. Aqui: quais produtos e lojas, e preencher.
     · só os produtos MARCADOS e as lojas escolhidas em "marketplaces" que já têm vínculo ou foram ativadas;
     · loja sem tabela de taxas não é mexida, e a tela diz qual; o que faltou em cada produto também;
     · só preenche a grade: nada vai pro Bling antes do Salvar. No Mercado Livre preenche a simulação. */
(function (raiz) {
  'use strict';
  /* "30" / "30,5" → número de 1 a 90 | null */
  function esteiraAlvoDoLucro(t) { var n = Number(String(t == null ? '' : t).replace('%', '').replace(',', '.').trim()); return String(t == null ? '' : t).trim() && isFinite(n) && n >= 1 && n <= 90 ? n : null; }

  /* amb: { alvo, linhas: [linha], lojas: [nome], canalDe(nome) → 'shopee'|…|null, comML, pedir(linha, alvo, canais) → Promise { ok, dados } | { ok:false, motivo },
     vale() → a grade ainda é a mesma, andou(i, total) } → { preenchidos, semTabela: [loja], fora: ['SKU · Loja: motivo'], cancelado } */
  async function esteiraPreencherPeloLucro(amb) {
    var out = { preenchidos: 0, semTabela: [], fora: [], cancelado: false }, feitos = 0, prox = 0;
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
      canais.forEach(function (k) {
        var x = r.dados.canais[k], lojas = k === 'ml' ? ['Mercado Livre'] : porCanal[k];
        if (!x || !x.ok || !(x.preco_por > 0) || !(x.preco_de >= x.preco_por)) { out.fora.push(nome + ' \u00b7 ' + lojas.join(', ') + ': ' + (x && x.falta ? 'falta ' + x.falta.join('; ') : 'sem resposta')); return; }
        if (k === 'ml') { linha.ml.preco = x.preco_por; out.preenchidos++; return; }
        lojas.forEach(function (mk) { var c = linha.p[mk]; c.preco = x.preco_de; c.promo = x.preco_por; c.promoLimpar = false; if (c.vinc) c.alterado = true; out.preenchidos++; });
      });
    }
    async function operario() { while (prox < amb.linhas.length && amb.vale()) { var l = amb.linhas[prox++]; await uma(l); feitos++; amb.andou(feitos, amb.linhas.length); } }
    await Promise.all([operario(), operario()]);
    if (!amb.vale()) out.cancelado = true;
    return out;
  }
  /* o que a tela diz depois */
  function esteiraResumoDoLucro(r, alvo) {
    var t = r.preenchidos ? r.preenchidos + ' pre\u00e7o(s) preenchido(s) com lucro de pelo menos ' + String(alvo).replace('.', ',') + '%. Confira e salve.' : 'Nenhum pre\u00e7o preenchido.';
    if (r.semTabela.length) t += ' N\u00e3o mexi em ' + r.semTabela.join(', ') + ' (sem tabela de taxas).';
    if (r.fora.length) t += ' Ficaram de fora: ' + r.fora.slice(0, 4).join(' | ') + (r.fora.length > 4 ? ' | e mais ' + (r.fora.length - 4) : '') + '.';
    return t;
  }
  var CARD = function (bloco, titulo, linha, campo) {
    return '<div style="' + bloco + '"><div style="' + titulo + '" title="LUCRO (MC) sobre o pre\u00e7o de venda, o mesmo % que a grade mostra. Por: o menor pre\u00e7o final ,90 que d\u00e1 esse lucro. De: 30% acima, terminando em 4,90 ou 9,90. S\u00f3 preenche a grade: nada \u00e9 gravado antes do Salvar.">3 \u00b7 Pre\u00e7o pelo lucro (marcados)</div>' +
      '<div style="' + linha + '"><span style="font-size:12px;color:#c9cdd6">lucro m\u00ednimo</span><input id="gAcLucro" type="text" inputmode="decimal" value="" placeholder="30" style="' + campo + ';width:44px"><span style="font-size:12px;color:#c9cdd6">%</span>' +
      '<button id="gAcLucroBt" style="cursor:pointer;border:1px solid #2ea043;border-radius:5px;background:#2ea043;color:#fff;font-weight:600;padding:5px 12px;font-size:12px">calcular e preencher</button></div></div>';
  };
  var tudo = { esteiraAlvoDoLucro: esteiraAlvoDoLucro, esteiraPreencherPeloLucro: esteiraPreencherPeloLucro, esteiraResumoDoLucro: esteiraResumoDoLucro, esteiraCardDoLucro: CARD };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
