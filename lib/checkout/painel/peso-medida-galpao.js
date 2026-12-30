/* ═══════════════════════════════════════════════════════════════════════════════
   ⚖️📏 O PRODUTO SEM PESO OU SEM MEDIDA NO BLING (24/12/2026) — roda no NAVEGADOR (o 📍 Mapeamento injeta este arquivo inteiro, no
   PESO_MEDIDA_JS — lib/checkout/painel/localizacao.js) e no Node (os testes).

   O dono: "obrigatório, se tiver sem peso e sem medidas, pede pro estoquista fazer isso. Coloca um aviso, ATENÇÃO, favor informar os
   dados reais do produto" — "senão eles informam qqer besteira, e esses dados são enviados depois do Bling pros marketpalces, pode dar
   erro, problema de frete, infração, e problemas até de suspensão de conta".
     - o produto escolhido vem da busca com `pm_falta` (['kg', 'medida'], só o que falta — lib/produto-peso-medida › falta); sem o campo
       (veio da lista por nome), a tela pergunta à empresa dele (`ler`). Não deu pra saber: ninguém é obrigado;
     - faltando, o card de lançar ganha o quadro, e o Lançar só segue com o que falta informado (`garantir` grava junto);
     - o valor estranho volta com o motivo e o botão de quem mediu de novo.
   A área de defeito não pede (a peça quebrada ou incompleta não é o produto), nem o "0" (nada entra).
     - 24/12 — O PRODUTO EM 2+ VOLUMES também (o dono: "eh só pegar pelo SKU … já vai ter um SKU pro 2o volume … entao nao teria problema"):
       cada caixa tem o código dela (GH1T = a 1; GH1T-parte2 = a 2) e o peso e a medida DELA (`vol_caixas`, lib/produto-volumes-caixas);
       bipou uma caixa sem eles, o mesmo quadro pede os daquela caixa.
   Usa o que a tela declara: api, esc, dono, donoUrl, INV (caixaPM, caixaPMHtml, caixaPMGravada).
     - 30/12 — NO CARD DO PRODUTO da posição ("Já está nesta posição"). O dono, com a posição aberta: "AONDE ELE INFORMA A MEDIDA?" — o quadro só abria
       bipando o produto de novo, e o ✏️ Total lançava sem pedir. O servidor diz o que falta em cada um (`pm_falta`, lib/checkout/completar-tabela-wms ›
       faltaDe); o quadro nasce no card com o 💾 dele (`card`), e o ✏️ Total também só segue com ele informado (`garantir` com `onde` = o quadro do card).
   O 📥 Guardar da nota (painel/guardar.html) também usa a peça, sem o INV: lá a caixa do produto em 2+ volumes não é pedida.
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.item>.pm-card{flex:1 1 100%;grid-column:1/-1;min-width:0}.pm-card .pm-box{margin-top:4px}.pm-card [data-acao="pm-salvar"]{margin-right:8px;font-weight:700}' +
    '.pm-box{margin-top:6px;padding:8px 10px;border:2px solid var(--erro,#e5484d);border-radius:8px;font-size:13px;line-height:1.35;color:var(--texto,#e8ecf5)}' +
    '.pm-box p{margin:0 0 6px}.pm-linha{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}.pm-linha span{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px}' +
    '.pm-box input{width:54px;padding:5px;margin:0;text-align:center;font-size:15px}.pm-box input.pmp-kg{width:66px}.pm-box button{font-size:13px;min-height:0;padding:5px 10px;margin:6px 0 0;width:auto}' +
    '.pm-box .pm-diz{margin:6px 0 0;font-weight:700}.pm-box .pm-diz:empty{display:none}.pm-ok{margin-top:4px;font-size:13px}' +
    '@media (max-width:420px){.pm-box{padding:7px 8px}.pm-linha span{gap:3px}.pm-linha i{display:none}.pm-box input{width:42px;padding:5px 1px}.pm-box input.pmp-kg{width:60px}}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('pesoMedidaCss')) return;
    var s = document.createElement('style'); s.id = 'pesoMedidaCss'; s.textContent = CSS; document.head.appendChild(s);
  }
  /* a caixa do que está escolhido, no produto de 2+ volumes ({ base, n, de, sabe, kg, medida }) | null (o produto de 1 volume) */
  function caixa(p) { return typeof INV !== 'undefined' && p ? INV.caixaPM(p) : null; }
  /* o produto que tem peso e medida DELE no cadastro: o de 2+ volumes tem os de cada caixa (acima) */
  function vale(p) { return !!(p && p.sku && !p.pai && !p.kit && !p.vol && !p.parte && p.volumes !== null && !(Number(p.volumes) >= 2)); }
  function faltas(p) {
    var c = caixa(p);
    if (c) return c.sabe ? [].concat(c.kg == null ? ['kg'] : [], c.medida ? [] : ['medida']) : [];   /* (o registro das caixas que não leu: não se sabe — não obriga) */
    return vale(p) && Array.isArray(p.pm_falta) ? p.pm_falta.filter(function (c) { return c === 'kg' || c === 'medida'; }) : [];
  }

  function quadro(p, noCard) {
    var f = faltas(p); if (!f.length) return '';
    var campo = function (k, rot) { return '<input class="pmp-' + k + '" inputmode="decimal" autocomplete="off" maxlength="7" placeholder="' + rot + '" aria-label="' + rot + ' de uma peça">'; };
    var cx = caixa(p), kg = f.indexOf('kg') >= 0, med = f.indexOf('medida') >= 0, oque = kg && med ? 'peso e sem medida' : kg ? 'peso' : 'medida';
    return '<div class="pm-box" role="group" aria-label="peso e medida do produto"><p>⚠️ <b>ATENÇÃO: ' + (cx ? 'caixa ' + cx.n + (cx.de ? '/' + cx.de : '') + ' sem ' + oque + '.' : 'produto sem ' + oque + ' no Bling.') + '</b> ' + (kg && med ? 'Pese e meça' : kg ? 'Pese' : 'Meça') +
      (cx ? ' ESTA caixa fechada (só ela, não o produto inteiro) e informe os <b>dados REAIS</b>.</p>' : ' UMA peça embalada e informe os <b>dados REAIS</b>: eles vão pros marketplaces, e dado errado dá problema de frete, infração e até suspensão da conta.</p>') +
      '<div class="pm-linha">' + (kg ? '<span>⚖️ ' + campo('kg', 'peso') + ' kg</span>' : '') +
      (med ? '<span><i style="font-style:normal">📏</i> ' + campo('l', 'larg') + ' × ' + campo('a', 'alt') + ' × ' + campo('p', 'prof') + ' cm</span>' : '') + '</div>' +
      '<p class="pm-diz" role="alert"></p>' + (noCard ? '<button type="button" class="principal" data-acao="pm-salvar">💾 Salvar ' + (kg && med ? 'peso e medida' : kg ? 'peso' : 'medida') + '</button>' : '') + '<button type="button" data-acao="pm-confirmo" hidden>✅ Medi de novo: é isso mesmo</button></div>';
  }
  /* o lugar do quadro no card (vazio quando não falta nada, ou enquanto não se sabe) */
  function html(p, defeito) { css(); return '<div id="pmLugar">' + ((defeito ? '' : quadro(p)) || linhaDaCaixa(p)) + '</div>'; }
  /* o quadro no card de um produto da posição ('' quando não falta nada nele) */
  function card(p, defeito) { var q = defeito ? '' : quadro(p, true); if (!q) return ''; css(); return '<div class="pm-card">' + q + '</div>'; }
  /* a linha ⚖️ da caixa (o que se sabe dela e o ✏️ Corrigir), quando o quadro não está pedindo */
  function linhaDaCaixa(p) { return typeof INV !== 'undefined' ? INV.caixaPMHtml(p) : ''; }
  function lugar() { return typeof document !== 'undefined' ? document.getElementById('pmLugar') : null; }

  /* o que a pessoa digitou → { corpo: { kg?, medida? } } | { erro, campo } — só o que falta neste produto */
  function doCampo(v, f, daCaixa) {
    var t = function (k) { return String((v && v[k]) == null ? '' : v[k]).trim().replace(',', '.'); }, corpo = {};
    if (f.indexOf('kg') >= 0) {
      if (!t('kg')) return { erro: 'Falta o PESO de uma peça, em quilos (500 gramas = 0,5).', campo: 'kg' };
      /* Codex #1700: a caixa pesa até 2.000 kg (4 dígitos, como o editor da caixa); a peça, até 3 */
      if (!(daCaixa ? /^\d{1,4}(\.\d{1,3})?$/ : /^\d{1,3}(\.\d{1,3})?$/).test(t('kg')) || !(Number(t('kg')) > 0)) return { erro: 'Peso em quilos, até 3 casas depois da vírgula (500 gramas = 0,5).', campo: 'kg' };
      corpo.kg = t('kg');
    }
    if (f.indexOf('medida') >= 0) {
      var nomes = { l: 'LARGURA', a: 'ALTURA', p: 'PROFUNDIDADE' };
      for (var k in nomes) {
        if (!t(k)) return { erro: 'Falta a ' + nomes[k] + ' de uma peça, em centímetros.', campo: k };
        if (!/^\d{1,3}(\.\d)?$/.test(t(k)) || !(Number(t(k)) > 0)) return { erro: nomes[k] + ' em centímetros, uma casa depois da vírgula no máximo (ex.: 30,5).', campo: k };
      }
      corpo.medida = { l: t('l'), a: t('a'), p: t('p') };
    }
    return { corpo: corpo };
  }

  /* o produto que veio sem `pm_falta` (a lista por nome lê só o índice): pergunta à empresa dele, uma vez. Sem resposta: não se sabe */
  function ler(p, defeito, aindaE) {
    if (defeito || !vale(p) || p.pm_falta !== undefined || p._pm || p._pmVi) return;
    var demora = new Promise(function (ok) { setTimeout(ok, ESPERA_MS); });
    p._pm = Promise.race([demora, Promise.resolve(api('/buscar-produto?vizinha=1&sku=1&q=' + encodeURIComponent(p.sku) + donoUrl(p)))]).then(function (j) {
      p._pm = null; p._pmVi = !!j;
      var x = j && j.produto;
      if (!x || String(x.sku || '').toUpperCase() !== String(p.sku).toUpperCase() || String(x.empresa || '') !== String(p.empresa || '') || !vale(x) || !Array.isArray(x.pm_falta)) return;
      p.pm_falta = x.pm_falta; if (x.pm_bling) p.pm_bling = x.pm_bling;
      if (x.id != null && p.id == null) p.id = x.id;
      if (aindaE() && lugar()) lugar().innerHTML = quadro(p);
    }, function () { p._pm = null; });   /* (não respondeu, ou demorou: não se sabe — não trava; a próxima vez pergunta de novo) */
  }

  var ESPERA_MS = 10000;
  function diz(t, onde) { var b = onde || lugar(), d = b && b.querySelector('.pm-diz'); if (d) d.textContent = t; }
  var gravando = null;
  /* tem o que resolver antes de lançar? (falta, ou a pergunta ainda está no ar) */
  function pendente(p, defeito) { return !defeito && !!p && (!!p._pm || faltas(p).length > 0); }
  /* antes de lançar: → true (não falta nada, ou acabou de gravar) | false (falta — o quadro diz o quê) | null (já está gravando) */
  function garantir(p, defeito, aindaE, confirmo, onde) {   /* (`onde`: o quadro do card; sem ele, o do lançar) */
    if (gravando) return Promise.resolve(null);
    gravando = passo(p, defeito, aindaE, confirmo, onde).then(function (r) { gravando = null; return r; }, function (e) { gravando = null; throw e; });
    return gravando;
  }
  async function passo(p, defeito, aindaE, confirmo, onde) {
    if (defeito || !p) return true;
    if (p._pm) await p._pm;
    if (!aindaE()) return false;
    var f = faltas(p); if (!f.length) return true;
    var b = onde || lugar(); if (!b) return false;
    if (!b.querySelector('.pm-box')) b.innerHTML = quadro(p, !!onde);
    var v = {}; ['kg', 'l', 'a', 'p'].forEach(function (k) { var c = b.querySelector('.pmp-' + k); v[k] = c ? c.value : ''; });
    var c = caixa(p), l = doCampo(v, f, !!c), bt = b.querySelector('[data-acao="pm-confirmo"]');
    if (bt) bt.hidden = true;
    if (l.erro) { diz(l.erro, onde); var x = b.querySelector('.pmp-' + l.campo); if (x) x.focus(); return false; }
    var j;
    try {
      if (c) j = await api('/produto-volumes-caixa', Object.assign({ sku: c.base, parte: c.n, confere: true }, l.corpo, dono(p), confirmo === true ? { confirmo: true } : {}));
      else await api('/produto-peso-medida', Object.assign({ sku: p.sku, id: p.id }, l.corpo, p.pm_bling ? { bling: p.pm_bling } : {}, dono(p), confirmo === true ? { confirmo: true } : {}));
    } catch (e) {
      if (aindaE()) {
        diz('⚠️ ' + e.message, onde);
        if (bt && e.resposta && Array.isArray(e.resposta.confirmar)) bt.hidden = false;
      }
      return false;
    }
    if (c) p.vol_caixas = INV.caixaPMGravada(p, c.n, j && j.caixa).vol_caixas; else p.pm_falta = [];
    var fim = onde || lugar(); if (aindaE() && fim) fim.innerHTML = '<div class="pm-ok" role="status">✅ peso e medida gravados</div>' + (onde ? '' : linhaDaCaixa(p));
    return aindaE();
  }

  var api0 = { html: html, card: card, ler: ler, pendente: pendente, garantir: garantir, doCampo: doCampo, faltas: faltas, quadro: quadro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.PesoMedida = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
