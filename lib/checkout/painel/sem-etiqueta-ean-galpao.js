/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   🏷️ SEM ETIQUETA EAN (11/12/2026, WMS v155 — docs/NORTE-WMS.md) — roda no NAVEGADOR (o 📍 Mapeamento injeta este arquivo inteiro,
   no SEM_EAN_JS — lib/checkout/painel/localizacao.js) e no Node (os testes).

   O dono: "Percebi q os estoquistas tão passando produto sem etiqueta pra não atrasar a contagem. Tem como então criar um botão check
   dizendo se o produto tem ou não etiqueta EAN? Se não tiver, fica pra depois nas tarefas pendentes. … A gente pega essa informação a
   partir de agora". E escolheu: o check só quando falta (não atrasa a contagem — quem não marca, as peças têm etiqueta); a tarefa sai
   no ✅ Etiquetei ou quando a posição é contada de novo sem marcar.
     - o check "🏷️ Sem etiqueta EAN" na ✏️ Contagem Total e no card de lançar (fora a área de defeito) vai junto da contagem
       (`sem_ean`: true ou false — lib/galpao-estoque › definir);
     - o produto marcado ganha a linha "🏷️ Sem etiqueta EAN desde …" no card da posição, com o ✅ Etiquetei (/localizacao-ean-ok);
     - (30/12) as peças que eram de um cadastro excluído no Bling e viraram este produto (`sem_ean.de`): a linha diz a etiqueta que está nelas e o botão é ✅ Reetiquetei — na área de defeito também;
     - a tarefa 🟢 "Etiquetar o EAN em X" (lib/checkout/rotas-galpao-tarefas).
   Usa o que a tela declara: atual, vezTela, esc, msg, api, recarregar, umEnvio, quando.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.sem-ean input[type=checkbox]{width:20px;height:20px;margin:0;padding:0;flex:none;accent-color:var(--girassol,#f2b33d)}' +
    '.ean-aviso{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:6px;padding:6px 8px;border:1px dashed var(--girassol,#f2b33d);border-radius:8px;font-size:13px;color:var(--texto,#e8ecf5)}' +
    '.ean-aviso button{margin-left:auto}.ean-aviso>span{min-width:0;flex:1 1 220px;overflow-wrap:anywhere}' +
    /* (na tela larga o produto é uma grade — localizacao.html: a linha desce na largura toda, embaixo das do 🏷️ Etiquetar) */
    '.item.com-formas>.ean-aviso{grid-column:1/-1;grid-row:9}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('semEanCss')) return;
    var s = document.createElement('style'); s.id = 'semEanCss'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* o check (desmarcado: as peças têm etiqueta). `id`: o do card de lançar; sem, a classe do quadro da ✏️ Contagem Total. Na área de
     defeito não aparece */
  function check(id, defeito) {
    if (defeito) return '';
    css();
    return '<div class="master-marca sem-ean" title="as peças deste produto, aqui, estão SEM a etiqueta do código de barras (EAN) — fica uma tarefa pra etiquetar depois">' +
      '<label><input type="checkbox"' + (id ? ' id="' + id + '"' : ' class="qsemean"') + '> 🏷️ Sem etiqueta EAN</label></div>';
  }
  /* o que a contagem leva: o check marcado ou não; sem o check na tela (a área de defeito), nada — a marca de antes fica */
  function doCampo(c) { return c && typeof c.checked === 'boolean' ? { sem_ean: c.checked } : {}; }

  /* a linha no produto da posição: '' quando não está marcado (ou é a área de defeito) */
  function linha(x, i, defeito) {
    var de = x && x.sem_ean && Array.isArray(x.sem_ean.de) && x.sem_ean.de.length ? x.sem_ean.de : null;
    if ((defeito && !de) || !x || !x.sem_ean || !(Number(x.qtd) > 0)) return '';
    css();
    var q = x.sem_ean.em ? quando(x.sem_ean.em) : '';
    if (de) return '<div class="ean-aviso re" role="status"><span>🏷️ <b>Reetiquetar:</b> as peças com a etiqueta ' + de.map(function (y) { return '<b>' + esc(y.sku) + '</b>' + (y.ean ? ' (EAN ' + esc(y.ean) + ')' : ''); }).join(' ou ') +
      ' agora são <b>' + esc(x.sku) + '</b>. Cole a etiqueta dele em cima da velha.</span><button type="button" data-acao="ean-ok">✅ Reetiquetei</button></div>';
    return '<div class="ean-aviso" role="status"><span>🏷️ <b>Sem etiqueta EAN</b>' + (q ? ' desde ' + esc(q) : '') + (x.sem_ean.por ? ' (' + esc(x.sem_ean.por) + ')' : '') + '</span>' +
      '<button type="button" data-acao="ean-ok">✅ Etiquetei</button></div>';
  }
  /* ✅ Etiquetei: a marca sai (a da vizinha, na dona); o card de novo. Leva a marca e o item que a tela mostrou (`desde`, `contado_em`) */
  function acao(a, i) {
    if (a !== 'ean-ok') return;
    var x = atual && atual.itens && atual.itens[i];
    if (!x || !x.sem_ean) return;
    var cod = atual.endereco.codigo, vez = vezTela;
    return umEnvio(async function () {
      try {
        var j = await api('/localizacao-ean-ok', Object.assign({ codigo: cod, sku: x.sku, desde: x.sem_ean.em || null, contado_em: x.contado_em || null }, x.empresa ? { empresa: x.empresa } : {}));
        await recarregar('✅ ' + x.sku + ' em ' + cod + ': ' + (j.ja_estava ? 'a etiqueta EAN já estava marcada como feita' : (x.sem_ean.de ? 'reetiquetado' : 'etiqueta EAN feita') + ' — a tarefa saiu'), vez, cod);
      } catch (e) {
        /* (Codex #1235) o produto mexido depois que a tela abriu: a posição de novo (o que está lá agora), e o aviso — a pessoa confere */
        if (vez === vezTela && e.resposta && e.resposta.mudou) await recarregar('', vez, cod);
        if (vez === vezTela) msg('msgAdd', '⚠️ ' + x.sku + ': ' + e.message, 'erro');
        else msg('msgIr', '⚠️ a etiqueta EAN de ' + x.sku + ' em ' + cod + ' NÃO foi marcada como feita: ' + e.message, 'erro');
      }
    });
  }

  var api0 = { check: check, doCampo: doCampo, linha: linha, acao: acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.SemEan = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
