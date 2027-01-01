/* ═══════════════════════════════════════════════════════════════════════════════
   📦 CABE? — O AVISO NA HORA DE LANÇAR A CAIXA FECHADA (01/01/2027) — roda no NAVEGADOR (o 📍 Mapeamento e a 🗃️ Caixa master pendente injetam este
   arquivo inteiro, no CAIXA_CABE_JS — localizacao.js e caixa-pendente.js) e no Node (os testes).

   O "10" do pacote de 10 lixas entrou como "10 peças por caixa": 200 pacotes viraram 20 caixas numa posição onde elas ocupariam várias vezes o espaço
   (lib/galpao-caixas-conferir, que acha as que já entraram assim). Aqui é antes: a tela pergunta ao servidor se aquelas caixas caberiam e, se não, pede
   pra conferir o "peças por caixa". Nunca trava: a pessoa diz que é isso mesmo e segue. Sem resposta, ou sem a medida da posição: não pergunta.
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  function mil(n) { return Number(n).toLocaleString('pt-BR'); }
  /* `o`: { codigo, sku, caixas, medida, somar } · `dona`: o "&empresa=…" da tela → { vezes, caixas } | null (cabe, ou não se sabe) */
  async function ver(api, o, dona) {
    if (!o || !(o.caixas > 1) || !o.medida) return null;
    try {
      var j = await api('/localizacao-caixa-cabe?codigo=' + encodeURIComponent(o.codigo) + '&sku=' + encodeURIComponent(o.sku) + '&caixas=' + o.caixas + '&l=' + o.medida.l + '&a=' + o.medida.a + '&p=' + o.medida.p + (o.somar ? '&somar=1' : '') + (dona || ''));
      return j && j.demais && j.demais.caixas > 1 ? j.demais : null;
    } catch (e) { return null; }
  }
  /* o aviso em texto puro: `pc`, as peças por caixa que a pessoa disse */
  function frase(d, pc, codigo) {
    return mil(d.caixas) + ' caixas de ' + mil(pc) + ' peças, com essa medida, deixariam a ' + codigo + ' com ' + String(d.vezes).replace('.', ',') + ' vezes o espaço que ela tem. Confira as peças por caixa: é quanto vem na caixa grande fechada, não no pacote do produto.';
  }
  var api0 = { ver: ver, frase: frase };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.CaixaCabe = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
