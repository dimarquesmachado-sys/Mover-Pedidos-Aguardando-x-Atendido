/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   O CÓDIGO BIPADO TEM QUE SER O QUE A EXPEDIÇÃO ACEITA (07/12/2026, WMS v120) — roda no NAVEGADOR (a tela do 📍 Mapeamento
   injeta este arquivo inteiro, no EAN_BLING_JS — lib/checkout/painel/localizacao.js) e no Node (os testes).

   O dono, depois de um EAN trocado no Bling da GOOD (o produto chegou com o EAN novo, o Bling ainda tinha o velho, e o WMS
   aceitou o novo calado): "O ideal é o ean do SKU valer. Assim evita erro de etiquetagem… Tinha q ter uma tela de erro. O
   EAN tem q conversar la com o Bling. Senao pode acabar dando erro depois no checkout offline pra expedir pedido" — e "ate
   no bling erp só deixa 1 ean".

   A expedição (o painel do checkout) aceita, na peça, o EAN do produto no Bling (lib/checkout/produtos › primeiroEan — o
   mesmo que ela guarda em cada peça do pedido) ou o SKU; a separação pela posição aceita também o da 📦 caixa (o "GTIN da
   embalagem"). O produto que a busca acha vem com os dois (`ean_bling`, `caixa` — lib/checkout/rotas-catalogo): o código
   bipado pra achar o produto tem que ser um desses — senão, a TELA DE ERRO (o que foi bipado, o que está no Bling) e nada é
   lançado. O código que não é de barras (um nome, um SKU digitado) não passa por aqui.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function dig(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }

  /* o código `lido` confere com o produto `p` achado por ele? → null (confere — ou não é código de barras) | undefined (não
     dá pra saber: o produto veio sem o EAN do Bling, o do índice) | { lido, sku, nome, bling, empresa } (NÃO confere) */
  function conferir(lido, p) {
    var l = String(lido == null ? '' : lido).trim();
    if (!l || !p || typeof p !== 'object') return undefined;
    if (l.toUpperCase() === String(p.sku == null ? '' : p.sku).trim().toUpperCase()) return null;   /* (o SKU) */
    if (!/^\d{8,14}$/.test(l)) return null;   /* (não é código de barras) */
    if (typeof p.ean_bling !== 'string' || !Array.isArray(p.caixa)) return undefined;
    if (p.ean_bling === l || p.caixa.some(function (c) { return dig(c) === l; })) return null;
    return { lido: l, sku: String(p.sku || ''), nome: String(p.nome || ''), bling: p.ean_bling, empresa: p.empresa_nome || null };
  }
  /* o código só está na VIZINHA (`dela`) e o MESMO SKU daqui (`aqui`, a rota manda `mesmo_sku_aqui`) tem outro EAN no Bling
     daqui → o erro, com as duas */
  function divergente(lido, aqui, dela) {
    return { lido: String(lido == null ? '' : lido).trim(), sku: String((aqui && aqui.sku) || ''), nome: String((aqui && aqui.nome) || ''),
      bling: aqui && typeof aqui.ean_bling === 'string' ? aqui.ean_bling : '', empresa: null, dela: (dela && dela.empresa_nome) || 'outra empresa' };
  }

  /* o texto da tela de erro (HTML). `casa`: o nome desta empresa (a tela do galpão dividido sabe; sem: "no Bling") */
  function htmlErro(e, casa) {
    var onde = e.empresa ? ' no Bling da ' + esc(e.empresa) : casa ? ' no Bling da ' + esc(casa) : ' no Bling';
    var noBling = e.bling ? 'lá está <b class="ean-cod">' + esc(e.bling) + '</b>' : 'lá ele está <b>sem EAN</b>';
    return '<div class="ean-tit">⛔ Código diferente do Bling</div>' +
      '<p>Você bipou <b class="ean-cod">' + esc(e.lido) + '</b>, mas esse não é o EAN do <b>' + esc(e.sku) + '</b>' + onde + ' — ' + noBling + '.</p>' +
      (e.dela ? '<p>Esse código é do ' + esc(e.sku) + ' na <b>' + esc(e.dela) + '</b>.</p>' : '') +
      (e.nome ? '<p class="ean-nome">' + esc(e.nome) + '</p>' : '') +
      '<p>Corrija o EAN no Bling e bipe de novo — sem isso, a expedição no checkout não reconhece a peça.</p>' +
      '<p class="ean-nada">Nada foi lançado.</p>';
  }

  /* a tela (por cima de tudo, até o OK) — só no navegador. `aoFechar`: depois do OK (a tela volta o foco pro campo) */
  function estilo(doc) {
    if (doc.getElementById('eanEstilo')) return;
    var st = doc.createElement('style');
    st.id = 'eanEstilo';
    st.textContent = '.ean-erro{position:fixed;inset:0;z-index:70;background:rgba(5,8,16,.85);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.ean-erro[hidden]{display:none}' +
      '.ean-carta{box-sizing:border-box;width:100%;max-width:440px;max-height:100%;overflow-y:auto;background:var(--carta,#141b2e);border:2px solid var(--difere,#ff6b6b);border-radius:14px;padding:20px 18px;color:var(--texto,#e8ecf5)}' +
      '.ean-tit{font-size:21px;font-weight:800;color:var(--difere,#ff6b6b);line-height:1.25}' +
      '.ean-carta p{margin:10px 0 0;line-height:1.4;overflow-wrap:anywhere}.ean-cod{white-space:nowrap}' +
      '.ean-nome{color:var(--calmo,#8d9ab8);font-size:14px}.ean-nada{font-weight:700}' +
      '.ean-ok{display:block;width:100%;margin-top:16px;min-height:48px;font-size:18px;font-weight:700;border-radius:9px;border:1px solid var(--difere,#ff6b6b);background:var(--carta2,#1b2439);color:var(--texto,#e8ecf5);cursor:pointer}';
    doc.head.appendChild(st);
  }
  function mostrar(e, casa, aoFechar) {
    var doc = raiz.document;
    if (!doc || !e) return;
    estilo(doc);
    var q = doc.getElementById('eanErro');
    if (!q) {
      q = doc.createElement('div');
      q.id = 'eanErro'; q.className = 'ean-erro';
      q.setAttribute('role', 'alertdialog'); q.setAttribute('aria-modal', 'true');
      doc.body.appendChild(q);
    }
    q.innerHTML = '<div class="ean-carta">' + htmlErro(e, casa) + '<button type="button" class="ean-ok">OK</button></div>';
    q.hidden = false;
    if (doc.activeElement && typeof doc.activeElement.blur === 'function') doc.activeElement.blur();   /* (o próximo bipe não vai pro campo por trás) */
    var bt = q.querySelector('.ean-ok');
    bt.addEventListener('click', function () { q.hidden = true; if (typeof aoFechar === 'function') aoFechar(); });
    bt.focus();
  }
  /* a tela está aberta (o bipe espera o OK) */
  function aberta() { var q = raiz.document && raiz.document.getElementById('eanErro'); return !!(q && !q.hidden); }

  /* o achado pelo código `lido` NÃO confere (o do mesmo SKU daqui, `aqui`, quando veio) → true; confere ou não dá pra saber →
     false (Codex #1181: a tela pergunta de novo ao Bling antes de dizer que não confere) */
  function naoConfere(lido, p, aqui) { return !!(aqui ? divergente(lido, aqui, p) : conferir(lido, p)); }

  /* 07/12 (v121) — o EAN do produto `p` no Bling de AGORA: a busca SÓ pelo SKU, com o detalhe lido de novo (lib/checkout/rotas-
     catalogo: `sku=1&fresco=1`), na MESMA dona (`p.empresa`: a vizinha; sem, esta empresa). `pedir(url)` → a resposta da rota.
     → '' (o produto está sem EAN no Bling) | o EAN | null (não deu pra saber: a rota não respondeu, ou o produto que veio não é
     o mesmo SKU da mesma dona) */
  function eanDeAgora(p, pedir) {
    var url = '/buscar-produto?vizinha=1&sku=1&fresco=1&q=' + encodeURIComponent(String(p.sku || '')) + (p.empresa ? '&empresa=' + encodeURIComponent(p.empresa) : '');
    return Promise.resolve().then(function () { return pedir(url); }).then(function (j) {
      var x = j && j.produto;
      return x && String(x.sku || '').toUpperCase() === String(p.sku || '').toUpperCase() && String(x.empresa || '') === String(p.empresa || '') &&
        typeof x.ean_bling === 'string' ? x.ean_bling : null;
    }, function () { return null; });
  }

  /* (v121) o campo da quantidade com o produto sem o EAN do Bling (o da posição, guardado quando foi contado): pergunta o de
     agora UMA vez por vez (o bipe que chega enquanto ela não volta não pergunta de novo) e guarda no produto (`ean_bling`);
     `depois(true)` = o produto tem o EAN de agora, `depois(false)` = não deu pra saber */
  function deAgoraUmaVez(p, pedir, depois) {
    if (p.conferindo) return;
    p.conferindo = true;
    eanDeAgora(p, pedir).then(function (e) { p.conferindo = false; if (e != null) p.ean_bling = e; depois(e != null); });
  }

  var api = { conferir: conferir, divergente: divergente, naoConfere: naoConfere, eanDeAgora: eanDeAgora, deAgoraUmaVez: deAgoraUmaVez, htmlErro: htmlErro, mostrar: mostrar, aberta: aberta };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.EanBling = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
