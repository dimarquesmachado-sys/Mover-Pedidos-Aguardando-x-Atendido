/* ═══════════════════════════════════════════════════════════════════════════════
   📦 QUANTAS CAIXAS SÃO DE VERDADE (01/01/2027) — roda no NAVEGADOR (o 📍 Mapeamento injeta este arquivo inteiro, no ACERTAR_CAIXAS_JS —
   lib/checkout/painel/localizacao.js) e no Node (os testes).

   Medido na produção: 120 caixas numa posição em que elas ocupariam 8 vezes o espaço. O "10" do pacote de 10 lixas virou "10 peças por caixa", e 200
   pacotes viraram 20 caixas (lib/galpao-caixas-conferir). A tarefa (lib/checkout/rotas-galpao-tarefas) abre a posição aqui: o produto com
   `conferir_caixas` ganha o quadro — quantas caixas fechadas há de verdade e a medida de uma. O total de peças não muda, e não é uma contagem.
   "Está certo" tira o produto da lista enquanto nada dele mudar. Não trava nada.
   Usa o que a tela declara: atual, vezTela, esc, msg, api, dono, recarregar, umEnvio, $, MedidaCaixa.
   ═══════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var CSS = '.item>.ac-card{flex:1 1 100%;grid-column:1/-1;min-width:0;margin-top:6px;font-size:13px;line-height:1.35;padding:8px 10px;border:1px dashed var(--girassol,#f2b33d);border-radius:8px;color:var(--texto,#e8ecf5)}' +
    '.ac-card p{margin:0 0 6px}.ac-linha{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}.ac-linha>span{display:inline-flex;align-items:center;gap:4px}' +
    '.ac-card input{width:54px;padding:5px 2px;margin:0;text-align:center;font-size:15px}.ac-card .med-caixa{margin:0;font-size:13px}.ac-card .ac-conta{color:var(--suave,#9aa4b8)}.ac-card .ac-conta:empty{display:none}' +
    '.ac-card button{font-size:13px;min-height:0;padding:5px 10px;margin:6px 8px 0 0;width:auto}.ac-card .ac-diz{margin:6px 0 0;font-weight:700}.ac-card .ac-diz:empty{display:none}' +
    '@media (max-width:420px){.item>.ac-card{padding:7px 8px}.ac-card input{width:46px}}';
  function css() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('acertarCaixasCss')) return;
    var s = document.createElement('style'); s.id = 'acertarCaixasCss'; s.textContent = CSS; document.head.appendChild(s);
  }
  function mil(n) { return Number(n).toLocaleString('pt-BR'); }
  function caixas(n) { return mil(n) + (Number(n) === 1 ? ' caixa' : ' caixas'); }
  /* "1 caixa de 200 peças" | o porquê de não dar | '' (ainda não digitou) */
  function conta(pecas, txt) {
    var s = String(txt == null ? '' : txt).trim();
    if (!s) return '';
    if (!/^\d{1,4}$/.test(s) || !(Number(s) > 0)) return 'quantas caixas? só o número';
    var pc = pecas / Number(s);
    return Number.isInteger(pc) ? '= ' + caixas(s) + ' de ' + mil(pc) + ' peças' : mil(pecas) + ' peças não fecham ' + caixas(s) + ' iguais';
  }
  function card(x, defeito) {
    var c = x && x.conferir_caixas;
    if (defeito || !c || !(Number(x.qtd) > 0)) return '';
    css();
    var pc = c.pecas / c.caixas;
    return '<div class="ac-card" role="group" aria-label="conferir quantas caixas são"><p>📦 <b>Confira quantas caixas são.</b> O sistema diz ' + esc(caixas(c.caixas) + (Number.isInteger(pc) ? ' de ' + mil(pc) + ' peças' : '')) +
      ', e as caixas desta posição ocupariam ' + esc(String(c.vezes).replace('.', ',')) + ' vezes o espaço dela. Conte as caixas fechadas deste produto e meça uma. <b>O total de ' + esc(mil(c.pecas)) + ' peças não muda.</b></p>' +
      '<div class="ac-linha"><span><input class="ac-n" inputmode="numeric" autocomplete="off" maxlength="4" aria-label="quantas caixas fechadas"> caixas <i class="ac-conta"></i></span>' + MedidaCaixa.html().replace(' hidden>', '>') + '</div>' +
      '<p class="ac-diz" role="alert"></p><button type="button" class="principal" data-acao="ac-salvar">💾 Salvar</button><button type="button" data-acao="ac-certo">✅ Está certo: são ' + esc(caixas(c.caixas)) + '</button></div>';
  }
  /* depois de desenhar a posição: a medida que o sistema tem vem preenchida, e a conta acompanha o que a pessoa digita */
  function ligar(itens) {
    (itens || []).forEach(function (x, i) {
      var b = x && x.conferir_caixas ? $('local').querySelector('.item[data-i="' + i + '"] .ac-card') : null; if (!b) return;
      MedidaCaixa.preencher(b.querySelector('.med-caixa'), x.conferir_caixas.medida);
      var n = b.querySelector('.ac-n'), t = b.querySelector('.ac-conta');
      n.addEventListener('input', function () { t.textContent = conta(x.conferir_caixas.pecas, n.value); });
    });
  }
  function feito(x, r) {
    var s = '✅ ' + x.sku + ': ' + caixas(r.caixas) + ' de ' + mil(r.por_caixa) + ' peças';
    if (r.sairam && r.sairam.length) s += ' — ' + (r.sairam.length === 1 ? 'a outra etiqueta de caixa não vale mais, jogue fora' : 'as outras ' + mil(r.sairam.length) + ' etiquetas de caixa não valem mais, jogue fora');
    if (r.ficaram && r.ficaram.length) s += r.fila_erro ? '. ⚠️ a etiqueta nova não entrou na fila do notebook: ' + r.fila_erro : '. A etiqueta nova (' + r.ficaram.slice(0, 3).join(', ') + (r.ficaram.length > 3 ? '…' : '') + ') sai no notebook';
    return s;
  }
  function acao(a, i) {
    var x = atual && atual.itens && atual.itens[i], c = x && x.conferir_caixas; if (!c) return;
    var b = $('local').querySelector('.item[data-i="' + i + '"] .ac-card'); if (!b) return;
    var diz = function (t) { var d = b.querySelector('.ac-diz'); if (d) d.textContent = t; }, cod = atual.endereco.codigo, vez = vezTela, corpo, rota;
    if (a === 'ac-certo') { rota = '/localizacao-caixa-certa'; corpo = { codigo: cod, sku: x.sku, ass: c.ass }; }
    else if (a === 'ac-salvar') {
      var n = b.querySelector('.ac-n'), t = String(n.value || '').trim(), q = conta(c.pecas, t);
      if (q.charAt(0) !== '=') { diz(q || 'Quantas caixas fechadas deste produto há aqui?'); n.focus(); return; }
      var m = MedidaCaixa.pedir(b.querySelector('.med-caixa'), diz);
      if (!m) return;
      rota = '/localizacao-caixa-acertar'; corpo = { codigo: cod, sku: x.sku, qtd: x.qtd, contado_em: x.contado_em, tinha: c.caixas, caixas: Number(t), medida: m };
    } else return;
    return umEnvio(async function () {
      try {
        var r = await api(rota, Object.assign(corpo, dono(x)));
        await recarregar(a === 'ac-certo' ? '✅ ' + x.sku + ': conferido, são ' + caixas(c.caixas) : feito(x, r), vez, cod);
      } catch (e) {
        if (vez !== vezTela) { msg('msgIr', '⚠️ as caixas de ' + x.sku + ' NÃO foram gravadas: ' + e.message, 'erro'); return; }
        diz('⚠️ ' + e.message);
      }
    });
  }

  var api0 = { card: card, conta: conta, ligar: ligar, feito: feito, acao: acao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api0;
  else raiz.AcertarCaixas = api0;
})(typeof globalThis !== 'undefined' ? globalThis : this);
