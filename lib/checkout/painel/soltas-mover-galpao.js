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

   E AS SOLTAS NA CONTAGEM (23/12, passo 6g4b): quem conta uma posição de 📦 caixa master (o Sim, com as peças por caixa) diz também
   quantas peças do produto estão SOLTAS ali, junto das caixas — o campo "soltas junto" (vazio: nenhuma), no card de lançar e na ✏️
   Contagem Total. A quantidade continua o TOTAL da posição; as caixas são (total − soltas) ÷ peças por caixa (lib/galpao-estoque ›
   definir confere de novo).
   soltasHtml(id)            → o campo (some junto com o "peças por caixa", pelo CSS)
   soltasDoCampo(campo, qtd) → { soltas } (0: vazio) | { erro }
   juntouTxt(j)              → " · 🧩 ficaram soltas junto das caixas fechadas…" (o aviso do ➡️ Mover; '' quando não juntou)
   contadoTxt(qtd, pc, s)    → " — 3 caixas de 10 + 🧩 2 soltas" (o aviso de gravado); tagHtml(x) → o selo "🧩 2 soltas" do produto na posição
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.forma label.oque-mover>span{display:block}.forma label.oque-mover select{min-width:0;max-width:100%}' +
    '.por-caixa[hidden]~.sol-junto{display:none}';   /* (as soltas só aparecem com o "peças por caixa": o Sim da caixa master) */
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

  function soltasHtml(id) {
    css();
    return '<label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol"' + (id ? ' id="' + id + '"' : '') +
      ' inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>';
  }
  function soltasDoCampo(campo, qtd) {
    var v = String((campo && campo.value) || '').trim();
    if (v === '') return { soltas: 0 };
    if (!/^\d{1,4}$/.test(v)) return { erro: '"soltas junto": digite só o número (ou deixe vazio)' };
    var n = Number(v);
    if (n >= qtd && n > 0) return { erro: n > qtd ? 'são ' + n + ' soltas em ' + qtd + ' peças — confira' : 'as ' + qtd + ' peças estão todas soltas: não é 📦 caixa master fechada — responda Não' };
    return { soltas: n };
  }
  /* 01/01/2027 (GW07) — a solta que entrou na posição das 📦 caixas fechadas: a mensagem do ➡️ Mover diz como ficou e onde as outras soltas do
     produto estão (o dono: "a preferência mm é guardar junto de outras caixas dela q já estejam soltas"). `j`: a resposta do servidor */
  function juntouTxt(j) {
    const t = j && j.juntou, em = (t && t.soltas_em) || [];
    return !t ? '' : ' · 🧩 ' + (t.soltas === 1 ? 'ficou solta' : 'ficaram soltas') + ' junto das caixas fechadas' + (em.length ? ' — já tem soltas dele em ' + em.join(' e em ') + ': se der, junte lá' : '');
  }
  function contadoTxt(qtd, pc, s) {
    if (!pc) return '';
    var n = (qtd - (s || 0)) / pc;
    return ' — ' + cx(n) + ' de ' + pc + (s > 0 ? ' + 🧩 ' + st(s) : '');
  }
  /* (um selo à parte, do lado do 📦: no celular de 320 o selo único ("📦 caixa master de 10 + 🧩 2 soltas") vazava do card) */
  function tagHtml(x) { return misto(x) ? '<span class="tag-master" title="peças soltas junto das caixas fechadas">🧩 ' + st(x.soltas) + '</span>' : ''; }

  var api0 = { misto: misto, html: html, ler: ler, ligar: ligar, soltasHtml: soltasHtml, soltasDoCampo: soltasDoCampo, contadoTxt: contadoTxt, juntouTxt: juntouTxt, tagHtml: tagHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.OQueVai = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
