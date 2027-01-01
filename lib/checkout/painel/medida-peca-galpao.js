/* ═══════════════════════════════════════════════════════════════════════════════
   📏 MEDIR A PEÇA SOLTA COMO ELA ESTÁ GUARDADA (01/01/2027) — roda no NAVEGADOR (o 📍 Mapeamento injeta este arquivo inteiro, no MEDIDA_PECA_JS —
   lib/checkout/painel/localizacao.js) e no Node (os testes).

   Medido na produção: 4.801 folhas de lixa numa posição onde a conta dizia caber 222 — a medida do Bling é a da embalagem de envio. O dono: "Se
   precisar, manda medir novamente. Coloca na rotina de tarefas dos funcionários." A tarefa (lib/checkout/rotas-galpao-tarefas) abre a posição aqui:
     - o produto com `medir_peca` ganha o quadro: quantas peças tem o monte e a medida dele (a folha não se mede uma a uma);
     - medido (`medida_peca`), fica a linha com a medida, quem mediu e o ✏️ pra medir de novo;
     - a medida que ainda não fecha com o que está ali volta com o porquê e o botão de quem mediu de novo.
   Não trava nada: dá pra lançar, contar e mover sem medir. Vale só no WMS (lib/galpao-medida-peca).
   Usa o que a tela declara: atual, vezTela, esc, msg, api, dono, recarregar, umEnvio, quando, $.
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.item>.mp-card{flex:1 1 100%;grid-column:1/-1;min-width:0;margin-top:6px;font-size:13px;line-height:1.35}' +
    '.mp-box{padding:8px 10px;border:1px dashed var(--girassol,#f2b33d);border-radius:8px;color:var(--texto,#e8ecf5)}.mp-box p{margin:0 0 6px}' +
    '.mp-linha{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}.mp-linha span{display:inline-flex;align-items:center;gap:4px}' +
    '.mp-box input{width:54px;padding:5px;margin:0;text-align:center;font-size:15px}.mp-box input.mp-n{width:76px}' +
    '.mp-box button{font-size:13px;min-height:0;padding:5px 10px;margin:6px 8px 0 0;width:auto}.mp-box .mp-diz{margin:6px 0 0;font-weight:700}.mp-box .mp-diz:empty{display:none}' +
    '.mp-ja{color:var(--suave,#9aa4b8)}.mp-ja button{font-size:12px;min-height:0;padding:2px 8px;margin:0 0 0 6px;width:auto}' +
    '@media (max-width:420px){.mp-box{padding:7px 8px}.mp-box input{width:44px;padding:5px 1px}.mp-box input.mp-n{width:72px}}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('medidaPecaCss')) return;
    var s = document.createElement('style'); s.id = 'medidaPecaCss'; s.textContent = CSS; document.head.appendChild(s);
  }
  function br(n) { return String(n).replace('.', ','); }
  function mil(n) { return Number(n).toLocaleString('pt-BR'); }
  function quadro(x) {
    var c = x.capacidade || {}, campo = function (k, rot, dica) { return '<input class="mp-' + k + '" inputmode="' + (k === 'n' ? 'numeric' : 'decimal') + '" autocomplete="off" maxlength="5" placeholder="' + rot + '" aria-label="' + dica + '">'; };
    return '<div class="mp-box" role="group" aria-label="medir a peça como ela está guardada"><p>📏 <b>Meça este produto como ele está guardado.</b> ' +
      (x.medir_peca && c.tem != null && c.caixas != null ? 'Pela medida do Bling (a da embalagem de envio) caberiam ' + mil(c.caixas) + ' aqui, e tem ' + mil(c.tem) + '. ' : '') +
      'Peça pequena: junte um monte, conte quantas são e meça o monte inteiro. Peça grande: meça 1. <b>Vale só no galpão: não muda o Bling nem o frete.</b></p>' +
      '<div class="mp-linha"><span>' + campo('n', 'quantas', 'quantas peças tem o monte') + ' peças</span><span>📏 ' + campo('l', 'larg', 'largura do monte') + ' × ' + campo('a', 'alt', 'altura do monte') + ' × ' + campo('p', 'prof', 'profundidade do monte') + ' cm</span></div>' +
      '<p class="mp-diz" role="alert"></p><button type="button" class="principal" data-acao="mp-salvar">💾 Salvar medida</button><button type="button" data-acao="mp-confirmo" hidden>✅ Medi de novo: é isso mesmo</button></div>';
  }
  /* o que vai no card do produto ('' quando não é caso de medir) */
  function card(x, defeito) {
    if (defeito || !x || !(Number(x.qtd) > 0)) return '';
    var m = x.medida_peca;
    if (!x.medir_peca && !(m && m.medida)) return '';
    css();
    if (x.medir_peca) return '<div class="mp-card">' + quadro(x) + '</div>';
    return '<div class="mp-card mp-ja">📏 ' + esc(mil(m.n) + (m.n === 1 ? ' peça' : ' peças') + ' = ' + br(m.medida.l) + ' × ' + br(m.medida.a) + ' × ' + br(m.medida.p) + ' cm') +
      (m.por ? ' · ' + esc(m.por) : '') + (m.em ? ', ' + esc(quando(m.em)) : '') + '<button type="button" data-acao="mp-editar" title="medir de novo" aria-label="Medir de novo ' + esc(x.sku) + '">✏️ Medir de novo</button></div>';
  }
  /* o que a pessoa digitou → { corpo: { n, medida } } | { erro, campo } */
  function doCampo(v) {
    var t = function (k) { return String((v && v[k]) == null ? '' : v[k]).trim().replace(',', '.'); }, nomes = { l: 'LARGURA', a: 'ALTURA', p: 'PROFUNDIDADE' };
    if (!/^\d{1,5}$/.test(t('n')) || !(Number(t('n')) > 0)) return { erro: 'Quantas peças tem o que você mediu? (1, se mediu uma só)', campo: 'n' };
    for (var k in nomes) if (!/^\d{1,3}(\.\d)?$/.test(t(k)) || !(Number(t(k)) > 0)) return { erro: (t(k) ? '' : 'Falta a ') + nomes[k] + (t(k) ? '' : ' do monte') + ' em centímetros, uma casa depois da vírgula no máximo (ex.: 30,5).', campo: k };
    return { corpo: { n: t('n'), medida: { l: t('l'), a: t('a'), p: t('p') } } };
  }
  function acao(a, i) {
    var x = atual && atual.itens && atual.itens[i]; if (!x) return;
    var b = $('local').querySelector('.item[data-i="' + i + '"] .mp-card'); if (!b) return;
    if (a === 'mp-editar') { b.className = 'mp-card'; b.innerHTML = quadro(x); b.querySelector('.mp-n').focus(); return; }
    if (a !== 'mp-salvar' && a !== 'mp-confirmo') return;
    var v = {}, diz = function (t) { var d = b.querySelector('.mp-diz'); if (d) d.textContent = t; }, bt = b.querySelector('[data-acao="mp-confirmo"]');
    ['n', 'l', 'a', 'p'].forEach(function (k) { var c = b.querySelector('.mp-' + k); v[k] = c ? c.value : ''; });
    if (bt) bt.hidden = true;
    var l = doCampo(v);
    if (l.erro) { diz(l.erro); var c0 = b.querySelector('.mp-' + l.campo); if (c0) c0.focus(); return; }
    var cod = atual.endereco.codigo, vez = vezTela, c = x.capacidade || {};
    return umEnvio(async function () {
      try {
        await api('/galpao-medida-peca', Object.assign({ sku: x.sku, id: x.id }, l.corpo, c.lugar && c.tem != null ? { contra: { tem: c.tem, lugar: c.lugar } } : {}, dono(x), a === 'mp-confirmo' ? { confirmo: true } : {}));
        await recarregar('✅ ' + x.sku + ': medida gravada — vale só no galpão', vez, cod);
      } catch (e) {
        if (vez !== vezTela) { msg('msgIr', '⚠️ a medida de ' + x.sku + ' NÃO foi gravada: ' + e.message, 'erro'); return; }
        diz('⚠️ ' + e.message);
        if (bt && e.resposta && Array.isArray(e.resposta.confirmar)) bt.hidden = false;
      }
    });
  }

  var api0 = { card: card, quadro: quadro, doCampo: doCampo, acao: acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.MedidaPeca = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
