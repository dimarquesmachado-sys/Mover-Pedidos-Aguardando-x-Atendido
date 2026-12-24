/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   🏷️ ETIQUETAR AS CAIXAS MASTER (11/12/2026, WMS v153 — docs/NORTE-WMS.md) — roda no NAVEGADOR (o 📍 Mapeamento injeta este
   arquivo inteiro, no ETIQUETAR_JS — lib/checkout/painel/localizacao.js) e no Node (os testes).

   O dono: "Sempre q tiver cxa master etiquetar. De tamanho igual ou não"; "o prédio todo vai exigir descer todos paletes na
   empilhadeira. então deixa o funcionário escolher se ele quer fazer da posição toda ou se do prédio todo"; e "se o WMS
   identificar que o estoquista vai adicionar algum iten numa posição, ele precisa saber se tem ou não caixa master ali, se levou
   ou não etiqueta … e daí, já aparecer na tela pro estoquista poder imprimir".
     - no card da posição, o produto em caixa master SEM código ganha a linha "🏷️ N caixas master sem etiqueta" (fora a área de
       defeito) com o 🏷️ Etiquetar: o quadro confere quantas caixas, as peças de cada uma e a 📏 (já preenchido com o que a posição
       diz) — a conta tem que fechar com o contado aqui. Cada caixa ganha um código (CXM-…) e a etiqueta vai pra fila 🖨️ do
       notebook (🏷️ Endereços › 📦 Caixas master), com o SKU, as peças e a posição;
     - 🏢 o prédio todo: as caixas master sem código do prédio, numa lista — as prontas (as peças e a 📏 da própria posição)
       ganham código uma posição por vez; a que falta medir abre a posição. A posição com outra pessoa fica pra depois (👤).
   É o /localizacao-caixa-nova com `quantas: 0` e o `converter` (nenhuma caixa chega; o servidor confere a conta de novo).
   (v154: e o "Sim" da contagem já etiqueta — aposContar.)
   Usa o que a tela declara: atual, vezTela, esc, msg, api, apiComPosse, recarregar, umEnvio, dono, carregarTudo, INV, MedidaCaixa, mostrarUltimo.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  /* (12/12, o dono: "o card amarelo ali onde ta etiquetar, ta meio desproporcional, mto grande") a linha do tamanho do texto: o
     🏷️ Etiquetar é botão pequeno (ação secundária) e fica na mesma linha quando cabe (o 🏷️ só no botão) */
  var CSS = '.etq-aviso{box-sizing:border-box;width:100%;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin-top:6px;padding:4px 8px;border:1px dashed var(--girassol,#f2b33d);border-radius:8px;font-size:13px;line-height:1.3;background:var(--girassol-fraco,#3a2e12);color:var(--texto,#e8ecf5)}' +
    '.etq-aviso button{margin-left:auto;min-height:0;padding:3px 9px;font-size:12px;line-height:1.3}' +
    /* (na tela larga o produto é uma grade — localizacao.html: a linha e o quadro descem na largura toda, embaixo de tudo) */
    '.item.com-formas>.etq-aviso{grid-column:1/-1;grid-row:7}.item.com-formas>.etq-quadro{grid-column:1/-1;grid-row:8}' +
    '.etq-quadro{border:1px dashed var(--girassol,#f2b33d);border-radius:10px;padding:10px;margin-top:8px;display:flex;flex-direction:column;gap:8px}.etq-quadro[hidden]{display:none}' +
    '.etq-tit{font-size:14px;font-weight:700;line-height:1.3}.etq-quadro .linha{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px}' +
    '.etq-quadro .linha input{width:64px;text-align:center;font-weight:700}.etq-quadro .linha .junto{display:inline-flex;gap:8px;align-items:center}.etq-conta{font-size:13px;color:var(--calmo,#8d9ab8)}.etq-quadro .med-caixa{margin-top:0}' +
    '.etq-quadro .acoes{display:flex;gap:8px;flex-wrap:wrap}.etq-quadro .acoes button{flex:1 1 auto}' +
    '.etq-lista{display:flex;flex-direction:column;font-size:13px;max-height:50vh;overflow:auto}.etq-lin{padding:5px 2px;border-bottom:1px solid var(--linha,#273149);overflow-wrap:anywhere}' +
    '.etq-lin .etq-st{font-weight:700;white-space:nowrap}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('etqCss')) return;
    var s = document.createElement('style'); s.id = 'etqCss'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* o produto da posição em caixa master SEM código (o que ganha etiqueta) */
  /* (23/12, 6g4b — D22, o Codex #1645) a posição com peças SOLTAS junto das caixas não ganha código: a conta das caixas pelo total viraria
     as soltas em caixa (40 peças, caixas de 10, 10 soltas → 4 códigos), e a posição das caixas com código não guarda peça solta */
  function comSoltas(x) { return !!(x && Number(x.soltas) > 0); }
  function semEtiqueta(x) { return !!(x && x.master === true && !comSoltas(x) && !(Array.isArray(x.lpn) && x.lpn.length) && Number(x.qtd) > 0); }
  /* quantas caixas, pelas peças de cada uma (null: não fecha, ou não se sabe) */
  function caixasDe(qtd, pc) { var q = Number(qtd), p = Number(pc); return Number.isInteger(q) && Number.isInteger(p) && p >= 2 && q > 0 && q % p === 0 ? q / p : null; }
  function medidaOk(m) { return !!(m && Number(m.l) > 0 && Number(m.a) > 0 && Number(m.p) > 0); }
  /* a do prédio que vai sem abrir a posição: as peças por caixa e a 📏 da PRÓPRIA posição (nada adivinhado do produto), fechando
     em caixas inteiras, e no máximo 99 caixas (o que um cadastro aceita) */
  function pronta(x) { var n = comSoltas(x) ? null : caixasDe(x && x.qtd, x && x.por_caixa); return !!(n && n <= 99 && medidaOk(x.medida) && !(Array.isArray(x.falta) && x.falta.length)); }
  /* o pedido pro servidor: nenhuma caixa chega (`quantas: 0`) — as `n` de `p` peças que já estavam aqui ganham código */
  function corpoDe(cod, x, n, p, medida, pedido) {
    var m = { l: medida.l, a: medida.a, p: medida.p };
    return Object.assign({ codigo: cod, pedido: pedido, quantas: 0, conteudo: { sku: x.sku, pecas: p, medida: m }, converter: { caixas: n, pecas: p, medida: m },
      produto: Object.assign({ nome: x.nome || null, ean: x.ean || null, img: x.img || null, id: x.id || null }, x.ean_bling ? { ean_bling: x.ean_bling } : {}) },
      x.empresa ? { empresa: x.empresa } : {});   /* (a da vizinha: grava na dona) */
  }
  /* "3 etiquetas (CXM-000010 a CXM-000012)" */
  function faixa(j) {
    var t = Array.isArray(j && j.novas) && j.novas.length ? j.novas : j && j.nova ? [j.nova] : [];
    return t.length + (t.length === 1 ? ' etiqueta' : ' etiquetas') + (t.length ? ' (' + t[0] + (t.length > 1 ? ' a ' + t[t.length - 1] : '') + ')' : '');
  }
  function novoPedido() { return 'et' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  var aberto = null;   /* o quadro aberto: o índice do produto no card (um de cada vez) */
  var pedidos = {};    /* (como no 🔖: o mesmo envio nas tentativas — a resposta que se perdeu na rede não vira outro código) */
  var predio = null;   /* o 🏢 aberto: { i, pr, lista, vez } */
  function el(id) { return document.getElementById(id); }
  function aviso(t, tipo) { var m = el('etqMsg'); if (m) { m.textContent = t || ''; m.className = 'msg' + (tipo ? ' ' + tipo : ''); } }
  function chave(cod, x) { return cod + '|' + (x.empresa || '') + '|' + String(x.sku || '').toUpperCase(); }

  /* a linha no produto da posição: '' quando não tem o que etiquetar (ou é a área de defeito) */
  function linha(x, i, defeito) {
    if (defeito || !semEtiqueta(x)) return '';
    css();
    var n = caixasDe(x.qtd, x.por_caixa);
    return '<div class="etq-aviso" role="status"><span><b>' + (n ? n + (n === 1 ? ' caixa master' : ' caixas master') : 'Caixa master') + ' sem etiqueta</b></span>' +
      '<button type="button" data-acao="etq-abrir">🏷️ Etiquetar</button></div><div class="etq-quadro" id="etqQ' + i + '" hidden></div>';
  }
  function fechar() {
    var q = aberto == null ? null : el('etqQ' + aberto);
    if (q) { q.innerHTML = ''; q.hidden = true; }
    aberto = null; predio = null;
  }
  /* o quadro da posição: quantas caixas, as peças de cada uma e a 📏 — já com o que a posição diz */
  function abrir(i) {
    var x = atual && atual.itens && atual.itens[i];
    if (!semEtiqueta(x)) return;
    fechar();
    var q = el('etqQ' + i); if (!q) return;
    var n = caixasDe(x.qtd, x.por_caixa), pr = INV.predioDe(atual.endereco.codigo);
    q.innerHTML = '<div class="etq-tit">🏷️ Cada caixa master ganha um código (CXM-…) e a etiqueta sai no notebook (🏷️ Endereços › 📦 Caixas master)</div>' +
      '<div class="linha"><input id="etqN" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Quantas caixas master" value="' + (n || '') + '"><span>caixas de</span>' +
      '<span class="junto"><input id="etqP" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Peças em cada caixa" value="' + (Number(x.por_caixa) >= 2 ? esc(x.por_caixa) : '') + '"><span>peças</span></span></div>' +
      '<div class="etq-conta">= ' + esc(x.qtd) + ' contadas aqui</div>' +
      MedidaCaixa.html('etqMed').replace(' hidden>', '>') +
      '<div class="acoes"><button class="principal" data-acao="etq-ok">🏷️ Etiquetar esta posição</button>' +
      (pr ? '<button data-acao="etq-predio">🏢 O prédio ' + esc(pr) + ' todo</button>' : '') + '<button data-acao="etq-nao">Cancelar</button></div><div id="etqMsg" class="msg"></div>';
    q.hidden = false; aberto = i;
    MedidaCaixa.preencher(el('etqMed'), x.medida);
    var f = !n ? el('etqN') : null; if (f) f.focus();
  }
  /* 🏷️ esta posição */
  function etiquetar() {
    var i = aberto, x = i == null ? null : atual && atual.itens[i];
    if (!semEtiqueta(x) || !el('etqN')) return;
    var ns = String(el('etqN').value || '').trim(), ps = String(el('etqP').value || '').trim();
    if (!/^\d{1,2}$/.test(ns) || Number(ns) < 1) { aviso('⚠️ quantas caixas master estão aqui? (de 1 a 99)', 'erro'); el('etqN').focus(); return; }
    if (!/^\d{1,4}$/.test(ps) || Number(ps) < 2) { aviso('⚠️ quantas peças em cada caixa? (de 2 a 9999)', 'erro'); el('etqP').focus(); return; }
    var n = Number(ns), p = Number(ps);
    if (n * p !== Number(x.qtd)) { aviso('⚠️ ' + n + ' caixas de ' + p + ' dão ' + (n * p) + ', e aqui tem ' + x.qtd + ' contadas — confira as caixas (ou conte a posição de novo antes)', 'erro'); el('etqN').focus(); return; }
    var medida = MedidaCaixa.pedir(el('etqMed'), function (t) { aviso(t, 'erro'); });
    if (!medida) return;
    var cod = atual.endereco.codigo, vez = vezTela, k = chave(cod, x), pedido = pedidos[k] || (pedidos[k] = novoPedido());
    return umEnvio(async function () {
      try {
        aviso('etiquetando…');
        var j = await apiComPosse('/localizacao-caixa-nova', corpoDe(cod, x, n, p, medida, pedido));
        delete pedidos[k];
        aberto = null;
        await recarregar('✅ ' + faixa(j) + ' de ' + x.sku + ' em ' + cod + (j.repetido ? ' (o envio de antes já tinha chegado)' : '') + ': ' +
          (j.fila_erro ? '⚠️ etiqueta que NÃO entrou na fila do notebook (' + j.fila_erro + '): avise o admin' : 'na fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)'), vez, cod);
      } catch (e) {
        /* (o mesmo envio ainda gravando, ou a resposta que não chegou — Codex, revisão de 11/12: não é "nada foi etiquetado"; o mesmo
           envio de novo confere, sem outro código) */
        var andando = !(e.resposta && e.resposta.ok === false && !e.resposta.em_andamento && !(Number(e.status) >= 500));   /* (Codex #1244: o 5xx não sabe se gravou) */
        var gravando = !!(e.resposta && e.resposta.em_andamento);   /* ("ainda gravando": o servidor já diz) */
        if (vez === vezTela && el('etqMsg')) aviso('⚠️ ' + e.message + (!andando ? ' (nada foi etiquetado)' : gravando ? '' : ' — pode ter sido etiquetado: toque ✅ de novo pra conferir (vale o mesmo envio, não gera outro código)'), 'erro');
        else msg('msgIr', '⚠️ as caixas de ' + x.sku + ' em ' + cod + (andando ? ' ficaram sem resposta (podem ter sido etiquetadas — confira a posição): ' : ' NÃO foram etiquetadas: ') + e.message, 'erro');
      }
    });
  }
  /* 11/12 (WMS v154) — O "SIM" DA CONTAGEM JÁ ETIQUETA (o ✏️ lançar e a ✏️ Contagem Total do 📍 Mapeamento). O dono: "onde o estoquista
     mexer, o sistema saber se precisa de caixa master, e já avisar ele que vai imprimir. Pro estoquista então só ir lá pegar as etiquetas
     no notebook". A contagem que acabou de gravar (`x`: o item que o servidor devolveu, com a dona) em caixa master SEM código e pronta
     (as peças e a 📏 desta posição, caixas inteiras, até 99) ganha os códigos na hora — o mesmo pedido do 🏷️ Etiquetar. Roda DENTRO do
     envio da contagem (o umEnvio dela). Área de defeito, a tela que mudou ou o que não está pronto: nada (a linha 🏷️ do card e a 🟢
     tarefa seguem). Sem a pergunta de tirar alguém da posição (api, não apiComPosse): quem acabou de contar está nela; se não está mais,
     fica pro 🏷️ Etiquetar → o pedaço da mensagem da contagem ('' quando não tinha o que etiquetar) */
  async function aposContar(cod, x, vez) {
    if (!semEtiqueta(x) || !pronta(x) || vez !== vezTela || !atual || atual.defeito || atual.endereco.codigo !== cod) return '';
    var n = caixasDe(x.qtd, x.por_caixa), p = Number(x.por_caixa), k = chave(cod, x), pedido = pedidos[k] || (pedidos[k] = novoPedido());
    try {
      var j = await api('/localizacao-caixa-nova', corpoDe(cod, x, n, p, x.medida, pedido));
      delete pedidos[k];
      if (j.lancamento) mostrarUltimo(j.lancamento);   /* (o ↩️ Desfazer: o da contagem deu lugar ao da etiquetagem — lib/galpao-estoque › guardarDesfazer) */
      return ' · 🏷️ ' + faixa(j) + (j.fila_erro ? ' — ⚠️ etiqueta que NÃO entrou na fila do notebook (' + j.fila_erro + '): avise o admin' : ' na fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)');
    } catch (e) {
      /* o servidor disse não: nada foi etiquetado. Sem a resposta (a rede, o mesmo envio ainda gravando): não dá pra saber — o card
         recarregado diz (e o 🏷️ Etiquetar manda o MESMO envio: o que já tinha chegado não ganha outro código) */
      var sabe = !!(e.resposta && e.resposta.ok === false && !e.resposta.em_andamento && !(Number(e.status) >= 500));   /* (Codex #1244: o 5xx não sabe se gravou) */
      return ' · ⚠️ ' + (sabe ? 'as caixas master NÃO ganharam etiqueta (' + e.message + ') — toque em 🏷️ Etiquetar'
        : 'as etiquetas das caixas master: ' + e.message + ' — se o produto ainda disser "sem etiqueta", toque em 🏷️ Etiquetar');
    }
  }

  /* 🏢 o prédio todo: a lista das caixas master sem código do prédio (as das duas empresas, com a vizinha) */
  async function abrirPredio() {
    var i = aberto, q = i == null ? null : el('etqQ' + i);
    if (!q || !atual) return;
    var pr = INV.predioDe(atual.endereco.codigo), vez = vezTela;
    q.innerHTML = '<div class="etq-tit">🏢 As caixas master sem etiqueta do prédio ' + esc(pr) + '</div><div id="etqMsg" class="msg">carregando…</div>';
    var j;
    try { j = await api('/localizacao-caixa-semcodigo'); }
    catch (e) { if (vez === vezTela && aberto === i) q.innerHTML = '<div class="etq-tit">🏢 O prédio ' + esc(pr) + '</div><div id="etqMsg" class="msg erro">⚠️ ' + esc(e.message) + '</div><div class="acoes"><button data-acao="etq-nao">Fechar</button></div>'; return; }
    if (vez !== vezTela || aberto !== i) return;
    var todas = (j.itens || []).filter(function (x) { return x && INV.predioDe(x.endereco) === pr; })
      .sort(function (a, b) { return String(a.endereco).localeCompare(String(b.endereco)) || String(a.sku).localeCompare(String(b.sku)); });
    var vao = todas.filter(pronta), faltam = todas.filter(function (x) { return !pronta(x); });
    var etq = vao.reduce(function (s, x) { return s + caixasDe(x.qtd, x.por_caixa); }, 0);
    predio = { i: i, pr: pr, lista: vao, vez: vez };
    var lin = function (x, k) {
      return '<div class="etq-lin">📍 <b>' + esc(x.endereco) + '</b> · ' + (x.empresa ? esc(x.empresa_nome || x.empresa) + ' · ' : '') + esc(x.sku) + ' · ' + caixasDe(x.qtd, x.por_caixa) + ' cx de ' + esc(x.por_caixa) +
        ' · 📏 ' + esc(MedidaCaixa.texto(x.medida)) + ' <span class="etq-st" id="etqS' + k + '"></span></div>';
    };
    q.innerHTML = '<div class="etq-tit">🏢 As caixas master sem etiqueta do prédio ' + esc(pr) + '</div>' +
      (j.vizinha && j.vizinha.erro ? '<div class="msg erro">⚠️ as caixas da ' + esc(j.vizinha.nome || 'outra empresa') + ' não carregaram (' + esc(j.vizinha.erro) + ') — só as desta aparecem</div>' : '') +
      (vao.length ? '<div class="msg">Cada caixa ganha um código; as etiquetas vão pra fila 🖨️ do notebook na ordem das posições, com o SKU, as peças e a posição — dá pra colar com o palete no chão.</div>' +
        '<div class="etq-lista">' + vao.map(lin).join('') + '</div>' : '<div class="msg">Nenhuma pronta pra etiquetar sem abrir a posição.</div>') +
      (faltam.length ? '<div class="msg alerta">Antes, abra estas e confira (falta a 📏, as peças por caixa ou a conta não fecha em caixas inteiras):</div><div class="etq-lista">' +
        faltam.map(function (x) { return '<div class="etq-lin">📍 <button type="button" data-acao="abrir" data-end="' + esc(x.endereco) + '">' + esc(x.endereco) + '</button> · ' + esc(x.sku) + ' · ' + esc(x.qtd) + ' un.</div>'; }).join('') + '</div>' : '') +
      '<div class="acoes">' + (vao.length ? '<button class="principal" data-acao="etq-predio-ok">🏷️ Etiquetar ' + vao.length + (vao.length === 1 ? ' posição' : ' posições') + ' (' + etq + (etq === 1 ? ' etiqueta' : ' etiquetas') + ')</button>' : '') +
      '<button data-acao="etq-nao">Fechar</button></div><div id="etqMsg" class="msg"></div>';
  }
  /* uma posição por vez; a com outra pessoa fica (👤) e a que der erro também — o resto segue. Sem rede: para */
  function etiquetarPredio() {
    var st = predio;
    if (!st || st.i !== aberto || !st.lista.length) return;
    return umEnvio(async function () {
      var b = document.querySelector && document.querySelector('[data-acao="etq-predio-ok"]'); if (b) b.disabled = true;
      var feitas = 0, etq = 0, ficaram = [], semFila = [], parou = null;
      for (var k = 0; k < st.lista.length; k++) {
        var x = st.lista[k], s = el('etqS' + k), n = caixasDe(x.qtd, x.por_caixa), p = Number(x.por_caixa), ch = chave(x.endereco, x);
        var pedido = pedidos[ch] || (pedidos[ch] = novoPedido());
        if (s) s.textContent = '⏳';
        try {
          var j = await api('/localizacao-caixa-nova', corpoDe(x.endereco, x, n, p, x.medida, pedido));
          delete pedidos[ch];
          /* (Codex #1233) a etiqueta que não entrou na fila: a caixa já tem código (sai da lista das sem etiqueta) — o resumo guarda qual */
          var fora = j.fila_erro ? (String(j.fila_erro).match(/CXM-\d{6}/g) || []).length || 1 : 0;
          feitas++; etq += (Array.isArray(j.novas) && j.novas.length ? j.novas.length : 1) - fora;
          if (j.fila_erro) semFila.push(x.endereco + ' (' + j.fila_erro + ')');
          if (s) s.textContent = '✅ ' + faixa(j) + (j.fila_erro ? ' — ⚠️ fora da fila: avise o admin' : '');
        } catch (e) {
          var oc = e.resposta && Array.isArray(e.resposta.ocupada) && e.resposta.ocupada.length ? e.resposta.ocupada[0] : null;
          if (s) s.textContent = oc ? '👤 com ' + oc.quem + ' — ficou pra depois' : '❌ ' + e.message;
          ficaram.push(x.endereco);
          if (e.semRede) { parou = e.message; break; }
        }
      }
      aviso('✅ ' + etq + (etq === 1 ? ' etiqueta' : ' etiquetas') + ' de ' + feitas + (feitas === 1 ? ' posição' : ' posições') + ' na fila 🖨️ do notebook' +
        (semFila.length ? ' · ⚠️ etiqueta que NÃO entrou na fila do notebook — ' + semFila.join('; ') + ': avise o admin (a caixa já tem código: a etiqueta sai de novo pelo lote, em 🏷️ Endereços › 📦 Caixas master)' : '') +
        (ficaram.length ? ' · ⚠️ ' + ficaram.length + ' não foi(ram): ' + ficaram.join(', ') + (parou ? ' (' + parou + ' — parei aqui)' : '') : ''), ficaram.length || semFila.length ? 'erro' : 'ok');
      if (predio === st) predio = null;   /* (feita: o botão não manda de novo — as que ficaram, o 🏢 de novo lista) */
      if (typeof carregarTudo === 'function') carregarTudo();   /* (os números do prédio e do "todo o estoque") */
      /* a posição aberta etiquetada: o card dela de novo, com o resumo (a lista fecha) */
      if (st.vez === vezTela && atual && st.lista.some(function (x) { return x.endereco === atual.endereco.codigo; })) {
        var resumo = el('etqMsg') ? el('etqMsg').textContent : '';
        aberto = null; predio = null;
        await recarregar(resumo, st.vez, atual.endereco.codigo);
      }
    });
  }
  /* os botões do quadro (o clique do card: data-acao="etq-…") */
  function acao(a, i) {
    if (a === 'etq-abrir') return abrir(i);
    if (a === 'etq-ok') return etiquetar();
    if (a === 'etq-predio') return abrirPredio();
    if (a === 'etq-predio-ok') return etiquetarPredio();
    if (a === 'etq-nao') return fechar();
  }

  var api0 = { linha: linha, acao: acao, aposContar: aposContar, semEtiqueta: semEtiqueta, caixasDe: caixasDe, pronta: pronta, corpoDe: corpoDe, faixa: faixa };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.Etiquetar = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
