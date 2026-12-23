/* ═══════════════════════════════════════════════════════════════════════════════
   📦+🧩 O QUE VAI NO ➡️ MOVER (23/12/2026 — passo 6g4 do docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D22) — roda no NAVEGADOR (o
   📍 Mapeamento injeta este arquivo inteiro, no SOLTAS_MOVER_JS — lib/checkout/painel/localizacao.js) e no Node (os testes).

   O dono, sobre a peça solta junto das caixas fechadas do mesmo produto: "pede pra colocar junto sim, é melhor". A posição que tem as
   duas coisas (o item `master` com `soltas` — lib/galpao-forma-item) não se move só pela quantidade: 10 peças são a caixa de 10 ou dez
   soltas? O servidor recusa a parte da posição sem a `forma` (lib/galpao-estoque › levar). Aqui a tela PERGUNTA, no próprio quadro do
   ➡️ Mover (o da posição e o "Mover daqui" do produto), só quando a posição é mista — na de sempre, nada muda:
     · 📦 caixas fechadas — a quantidade em peças, fechando caixas inteiras (até as que há);
     · 🧩 soltas — até as que há;
     · tudo — a posição inteira (a quantidade é a dela; não manda `forma`).
   misto(x)        → { caixas, por_caixa, soltas } | null (não é posição mista: o Mover de sempre)
   html(x)         → o campo "O que vai" ('' quando não é mista)
   ler(x, sel, v)  → null (não é mista) | { erro } | { qtd, forma? ('caixas' | 'soltas'), nota (o que dizer na pergunta e no aviso) }
   ligar(sel, x, q)→ escolher "tudo" já põe a quantidade da posição no campo
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.forma label.oque-mover>span{display:block}.forma label.oque-mover select{min-width:0;max-width:100%}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('oqueMoverCss')) return;
    var s = document.createElement('style'); s.id = 'oqueMoverCss'; s.textContent = CSS; document.head.appendChild(s);
  }
  var inteiro = function (n) { return typeof n === 'number' && Number.isInteger(n); };
  function misto(x) {
    if (!x || x.master !== true || !inteiro(x.qtd) || !inteiro(x.soltas) || !(x.soltas > 0) || !inteiro(x.por_caixa) || x.por_caixa < 2) return null;
    if (Array.isArray(x.lpn) && x.lpn.length) return null;   /* (as 📦 caixas com código não têm soltas) */
    var emCaixa = x.qtd - x.soltas;
    if (!(emCaixa > 0) || emCaixa % x.por_caixa) return null;   /* (não fecha: o servidor diz pra contar de novo) */
    return { caixas: emCaixa / x.por_caixa, por_caixa: x.por_caixa, soltas: x.soltas };
  }
  var cx = function (n) { return n + (n === 1 ? ' caixa' : ' caixas'); }, st = function (n) { return n + (n === 1 ? ' solta' : ' soltas'); };
  function html(x) {
    var m = misto(x);
    if (!m) return '';
    css();
    return '<label class="quem oque-mover"><span>O que vai:</span><select class="oque" aria-label="O que vai: caixas fechadas, soltas ou tudo">' +
      '<option value="">escolha…</option>' +
      '<option value="caixas">📦 caixas (' + m.caixas + ' de ' + m.por_caixa + ')</option>' +   /* (curto: no celular de 320 o texto comprido cortava o número) */
      '<option value="soltas">🧩 soltas (' + m.soltas + ')</option>' +
      '<option value="tudo">tudo (' + x.qtd + ')</option></select></label>';
  }
  function ler(x, sel, v) {
    var m = misto(x);
    if (!m) return null;
    var o = sel ? String(sel.value || '') : '', t = String(v == null ? '' : v).trim(), n = /^\d{1,6}$/.test(t) ? Number(t) : null;
    if (o !== 'caixas' && o !== 'soltas' && o !== 'tudo') return { erro: 'escolha o que vai: 📦 caixas fechadas, 🧩 soltas ou tudo (aqui são ' + cx(m.caixas) + ' de ' + m.por_caixa + ' e ' + st(m.soltas) + ')' };
    if (o === 'tudo') {
      if (t !== '' && n !== x.qtd) return { erro: '"tudo" são as ' + x.qtd + ' peças da posição — pra mover uma parte, escolha 📦 caixas fechadas ou 🧩 soltas' };
      return { qtd: x.qtd, nota: 'tudo: 📦 ' + cx(m.caixas) + ' de ' + m.por_caixa + ' e 🧩 ' + st(m.soltas) };
    }
    if (o === 'soltas') {
      if (n === null || n < 1 || n > m.soltas) return { erro: 'digite quantas soltas vai mover (1 a ' + m.soltas + ')' };
      return { qtd: n, forma: 'soltas', nota: '🧩 ' + st(n) };
    }
    var max = m.caixas * m.por_caixa;
    if (n === null || n < 1 || n > max || n % m.por_caixa) {
      return { erro: 'caixa fechada vai inteira: digite as peças em caixas de ' + m.por_caixa + ' (' + (m.caixas === 1 ? 'só ' + max : m.por_caixa + ' a ' + max + ', de ' + m.por_caixa + ' em ' + m.por_caixa) + ')' };
    }
    return { qtd: n, forma: 'caixas', nota: '📦 ' + cx(n / m.por_caixa) + ' de ' + m.por_caixa };
  }
  function ligar(sel, x, q) {
    if (!sel || !q || !misto(x) || typeof sel.addEventListener !== 'function') return;
    sel.addEventListener('change', function () { if (sel.value === 'tudo') q.value = String(x.qtd); else if (String(q.value) === String(x.qtd)) q.value = ''; });
  }

  var api0 = { misto: misto, html: html, ler: ler, ligar: ligar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.OQueVai = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
