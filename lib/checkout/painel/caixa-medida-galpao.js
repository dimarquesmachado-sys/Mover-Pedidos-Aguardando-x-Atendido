/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   📏 A MEDIDA DA CAIXA MASTER (09/12/2026, WMS v138 — docs/NORTE-WMS.md, passo 5) — roda no NAVEGADOR (o 📍 Mapeamento e o
   🗃️ Caixa master pendente injetam este arquivo inteiro, no CAIXA_MEDIDA_JS — lib/checkout/painel/localizacao.js e
   caixa-pendente.js) e no Node (os testes).

   O dono: "1x por produto, questao da cxa master. Qdo responde sim. Nao deixar pra depois"; e "pode ter caixa master em
   tamanhos diferentes. Será q é bom mostrar as medidas?". Com o Sim, junto das peças por caixa, os três campos (largura ×
   altura × profundidade, em cm) — já preenchidos com a caixa desta posição ou com a última conhecida do produto: a pessoa
   digita uma vez, depois só confere (e muda quando a caixa é de outro tamanho). Sem ela, a contagem não vai (a rota recusa
   também — lib/checkout/rotas-galpao-local). A regra do número é a do servidor (lib/galpao-estoque › medidaValida): de 0,1 a
   500 cm, uma casa depois da vírgula no máximo (a vírgula ou o ponto).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var MAX_CM = 500, CAMPOS = [['l', 'larg.', 'largura'], ['a', 'alt.', 'altura'], ['p', 'prof.', 'profundidade']];

  /* os três campos, escondidos até o Sim (`id`: o do bloco — o card de lançar; sem ele, achado pela classe) */
  function html(id) {
    /* (os três campos juntos: no celular estreito, descem inteiros pra linha de baixo do rótulo) */
    return '<div class="med-caixa"' + (id ? ' id="' + id + '"' : '') + ' title="a medida da caixa master, em cm" hidden>📏 caixa em cm <span class="cx-tres">' +
      CAMPOS.map(function (c) { return '<input class="cx-' + c[0] + '" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="' + c[1] + '" aria-label="' + c[2] + ' (cm)">'; }).join(' × ') + '</span></div>';
  }
  function campo(bloco, c) { return bloco ? bloco.querySelector('.cx-' + c) : null; }
  /* o número como a pessoa lê (vírgula) */
  function num(v) { return String(v).replace('.', ','); }
  /* põe a medida `m` ({ l, a, p }) nos campos — só nos vazios (o que a pessoa já digitou fica) */
  function preencher(bloco, m) {
    if (!bloco || !m) return;
    CAMPOS.forEach(function (c) { var x = campo(bloco, c[0]); if (x && !String(x.value || '').trim() && m[c[0]] != null) x.value = num(m[c[0]]); });
  }
  function vazia(bloco) { return CAMPOS.some(function (c) { var x = campo(bloco, c[0]); return !x || !String(x.value || '').trim(); }); }
  /* → { medida: { l, a, p } } | { erro, campo } (o primeiro que não vale) */
  function ler(bloco) {
    var m = {};
    for (var i = 0; i < CAMPOS.length; i++) {
      var c = CAMPOS[i], x = campo(bloco, c[0]), s = String((x && x.value) || '').trim().replace(',', '.');
      var n = /^\d{1,3}(\.\d)?$/.test(s) ? Number(s) : NaN;
      if (!(n > 0 && n <= MAX_CM)) return { erro: '⚠️ a medida da 📦 caixa master: ' + c[2] + ' em cm (largura × altura × profundidade, de 0,1 a ' + MAX_CM + ')', campo: x };
      m[c[0]] = n;
    }
    return { medida: m };
  }
  /* a medida dos campos, ou null — com o aviso (`avisar(texto)`, o da tela) e o foco no campo que não vale */
  function pedir(bloco, avisar) {
    var r = ler(bloco);
    if (r.medida) return r.medida;
    if (typeof avisar === 'function') avisar(r.erro);
    if (r.campo && typeof r.campo.focus === 'function') r.campo.focus();
    return null;
  }
  /* "40 × 30,5 × 20 cm" */
  function texto(m) { return m && m.l != null ? num(m.l) + ' × ' + num(m.a) + ' × ' + num(m.p) + ' cm' : ''; }

  var api = { html: html, preencher: preencher, vazia: vazia, ler: ler, pedir: pedir, texto: texto, MAX_CM: MAX_CM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.MedidaCaixa = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
