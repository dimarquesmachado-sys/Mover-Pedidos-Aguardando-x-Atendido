/* ════════════════════════════════════════════════════════════════════════════
   DEVOLUÇÕES DO MERCADO LIVRE no painel — peça compartilhada (02/10).

   Mesmo desenho que deu certo no Plano de Compra (#582/#583): a seção é ESCRITA aqui contra a
   resposta real da rota `/ml-devolucoes`, com a empresa como parâmetro, e servida como script.
   Nada de extrair do painel da AMB — ele monta a tela concatenando strings dentro do JS, e
   tentar recortar daquilo foi o que me custou o #581 inteiro.

   Campos que a rota devolve (lib/ml-devolucoes.js → resumoDevolucoesML): quantidade,
   valor_devolvido, custo_retorno_informado, nao_concretizadas, ainda_com_dinheiro_retido,
   reclamacoes_sem_devolucao, por_motivo, por_status, por_sku.
   13/12 (Codex, revisão de 13/12, 6.1): o valor passou a ser POR ITEM (o que voltou × o preço unitário). A rota diz
   também `sem_valor` (devoluções com item sem valor: fora do total), `na_regra_antiga` (as que ainda estão pela conta
   de antes, até a madrugada refazer) e `demais_skus` (o que passa dos 30 SKUs da lista, somado) — a tela diz os dois
   avisos na linha do resumo e fecha a tabela com a linha dos demais: a soma da tabela bate com o total.
   31/12: e `ml_nao_mostra` (as que o Mercado Livre não deixa mais consultar: na conta com o que já estava guardado).
   ════════════════════════════════════════════════════════════════════════════ */

'use strict';

function scriptDasDevolucoes(base) {
  const BASE = JSON.stringify(String(base || ''));
  return `(function () {
  'use strict';
  var BASE = ${BASE};
  var alvo = document.getElementById('devolucoesMlAqui');
  if (!alvo) return;

  var carregando = false, seq = 0;

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function brl(v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(v) { return (Number(v) || 0).toLocaleString('pt-BR'); }
  /* 28/12 (Codex A111): o que não se sabe é traço; o que se sabe em parte vai com o "+?" e o porquê */
  function ouTraco(v, faltam, mostra, oQue) {
    if (v == null || (!v && faltam)) return '<span title="' + oQue + '">—</span>';
    return mostra(v) + (faltam ? '<span style="opacity:.7;font-size:10px;margin-left:2px;white-space:nowrap" title="' + num(faltam) + ' devolução(ões) ' + oQue + '">+?</span>' : '');
  }

  alvo.innerHTML =
    '<div class="card" style="grid-column:1/-1;margin-top:14px">' +
      '<div class="card-tit">↩️ Devoluções do Mercado Livre ' +
        '<span style="opacity:.6;font-weight:400;font-size:12px">do período escolhido acima</span></div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin:8px 0">' +
        '<button id="dvCalc" type="button">carregar</button>' +
        '<span id="dvInfo" style="font-size:13px;opacity:.75">clique em carregar</span>' +
      '</div>' +
      '<div id="dvTab" style="overflow:auto"></div>' +
    '</div>';

  var elInfo = document.getElementById('dvInfo');
  var elTab = document.getElementById('dvTab');
  var bt = document.getElementById('dvCalc');

  /* usa o MESMO período que o resto do painel já escolheu, em vez de inventar outro. O estado
     do painel da GOOD é PERIODO + janela() (e P_DE/P_ATE no "custom"); não existem campos
     #de/#ate. Os dois vivem em script clássico, então enxergam-se daqui. */
  function periodo() {
    try {
      if (typeof janela === 'function' && typeof PERIODO !== 'undefined') {
        var j = janela(PERIODO);
        if (j && j.de && j.ate) return { de: j.de, ate: j.ate };
      }
    } catch (e) {}
    /* AMB e Girassol guardam o período em intervalo() (de/ate), não em janela(PERIODO) */
    try {
      if (typeof intervalo === 'function') {
        var i = intervalo();
        if (i && i.de && i.ate) return { de: i.de, ate: i.ate };
      }
    } catch (e) {}
    return { de: '', ate: '' };
  }
  function dmy(iso) { return String(iso || '').slice(0, 10).split('-').reverse().join('/'); }

  function bloco(titulo, pares) {
    var linhas = Object.keys(pares || {}).map(function (k) { return [k, pares[k]]; })
      .sort(function (x, y) { return (Number(y[1]) || 0) - (Number(x[1]) || 0); });
    if (!linhas.length) return '';
    return '<div style="margin-top:10px"><b style="font-size:13px">' + titulo + '</b>' +
      '<table style="width:100%;font-size:13px;margin-top:4px"><tbody>' +
      linhas.map(function (l) {
        return '<tr><td style="padding:2px 0">' + esc(l[0] || 'sem motivo') + '</td>' +
          '<td style="text-align:right">' + num(l[1]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* por SKU: a embutida da AMB/Girassol lista os 10 que mais voltaram — sem isso o dono perde
     de vista QUAL produto está puxando a devolução */
  function blocoSku(lista, total, demais, semValor) {
    var sk = (lista || []).slice(0, 10);
    if (!sk.length) return '';
    var tot = Number(total || 0) || 1;
    /* (13/12) o que não coube nas 10 linhas vai SOMADO na última: a tabela fecha com o total (antes o resto sumia) */
    var fora = (lista || []).slice(10), rN = fora.length + (Number(demais && demais.skus) || 0), rQ = Number(demais && demais.qtd) || 0, rV = Number(demais && demais.valor) || 0;
    fora.forEach(function (x) { rQ += Number(x.qtd) || 0; rV += Number(x.valor) || 0; });
    var rSq = Number(demais && demais.sem_qtd) || 0, rSv = Number(demais && demais.sem_valor) || 0;
    fora.forEach(function (x) { rSq += Number(x.sem_qtd) || 0; rSv += Number(x.sem_valor) || 0; });
    /* sem o valor inteiro da linha, a porcentagem não existe */
    var pct = function (v, faltam) { return v == null || faltam ? '—' : (Math.round((Number(v) || 0) / tot * 1000) / 10) + '%'; };
    var SEMQ = 'sem a quantidade', SEMV = 'sem o valor (não deu pra casar com o pedido)';
    return '<table style="width:100%;margin-top:10px;font-size:13px"><thead><tr>' +
      '<th style="text-align:left">SKU que mais voltou</th><th style="text-align:right">un.</th>' +
      '<th style="text-align:right">R$ que voltou</th><th style="text-align:right"' + (semValor ? ' title="do que tem valor: ' + num(semValor) + ' devolução(ões) estão sem">% valor' : '>% do total') + '</th></tr></thead><tbody>' +
      sk.map(function (x) {
        return '<tr><td title="' + esc(x.nome) + '">' + esc(x.sku) + '</td>' +
          '<td style="text-align:right">' + ouTraco(x.qtd, x.sem_qtd, num, SEMQ) + '</td>' +
          '<td style="text-align:right">' + ouTraco(x.valor, x.sem_valor, brl, SEMV) + '</td>' +
          '<td style="text-align:right;opacity:.7">' + pct(x.valor, x.sem_valor) + '</td></tr>';
      }).join('') +
      (rN ? '<tr id="dvDemais" style="opacity:.75"><td>demais ' + num(rN) + ' SKU(s)</td><td style="text-align:right">' + ouTraco(rQ, rSq, num, SEMQ) + '</td>' +
        '<td style="text-align:right">' + ouTraco(rV, rSv, brl, SEMV) + '</td><td style="text-align:right;opacity:.7">' + pct(rV, rSv) + '</td></tr>' : '') +
      '</tbody></table>';
  }

  /* 09/10 — CACHE POR PERIODO e CARGA AUTOMATICA. A tela embutida da AMB/Girassol ja faz as
     duas (medido em docs/paridade-pecas.md): carrega sozinha ao trocar o periodo e guarda o que
     ja consultou. Sem isso a peca entregaria MENOS — o dono clicaria a cada troca e esperaria
     de novo pelo mesmo dado. */
  /* 28/12 (Codex A113): o clique no botão SEMPRE pergunta de novo, e o guardado vale 10 minutos — a aba aberta não mostrava o que a
     madrugada (ou um conserto no servidor) já tinha atualizado */
  var cache = {}, VALE = 10 * 60 * 1000;

  /* o desenho era INLINE no .then, entao o cache nao tinha como reusa-lo. Virou funcao: quem
     vem do cache e quem vem da rede desenham pelo MESMO caminho. */
  function aplicar(d, p) {
        /* a rota recusa explicando quando falta peça (token do ML) — mostrar o motivo é melhor
           que tabela vazia, que pareceria "não teve devolução" */
        if (!d || !d.ok) { elInfo.textContent = '⚠️ ' + ((d && d.erro) || 'não consegui carregar'); elTab.innerHTML = ''; return; }
        /* cache nunca coletado: zero ali NÃO é "sem devolução"; coleta velha também merece aviso */
        var ok = d.coleta_ok_em ? new Date(d.coleta_ok_em) : null;
        if (!ok || isNaN(ok.getTime())) {
          elInfo.textContent = '⚠️ as devoluções do ML ainda não foram coletadas — zero aqui não significa que não houve devolução';
          elTab.innerHTML = ''; return;
        }
        var aviso = (Date.now() - ok.getTime()) > 36 * 3600 * 1000
          ? ' · ⚠️ última coleta com sucesso em ' + dmy(d.coleta_ok_em) + ' — pode estar desatualizado' : '';
        elInfo.textContent = dmy(p.de) + ' → ' + dmy(p.ate) + ': ' + num(d.quantidade) + ' devolução(ões) · ' + brl(d.valor_devolvido) + ' devolvidos' +
          (d.custo_retorno_informado ? ' · ' + brl(d.custo_retorno_informado) + ' de frete de retorno' : '') +
          (d.ainda_com_dinheiro_retido ? ' · ' + num(d.ainda_com_dinheiro_retido) + ' com dinheiro ainda retido' : '') +
          (d.reclamacoes_sem_devolucao ? ' · ' + num(d.reclamacoes_sem_devolucao) + ' reclamação(ões) sem retorno físico' : '') +
          (d.nao_concretizadas ? ' · ' + num(d.nao_concretizadas) + ' não concretizada(s) (expirada/cancelada: o ML devolveu o dinheiro, ficam fora do total)' : '') +
          /* (13/12) número errado é pior que ausente: o que ficou sem valor é DITO, e o que ainda está pela conta antiga também */
          (d.sem_valor ? ' · ' + num(d.sem_valor) + ' com item sem valor (não deu pra casar com o pedido: fora do total)' : '') +
          (d.na_regra_antiga ? ' · ⚠️ ' + num(d.na_regra_antiga) + ' ainda pela conta antiga (1º item × quantidade comprada) — a madrugada refaz' : '') +
          /* (31/12) a que o ML não deixa mais ler fica na conta com o que já estava guardado: é dito, e não segura o "atualizado" */
          (d.ml_nao_mostra ? ' · ' + num(d.ml_nao_mostra) + ' que o Mercado Livre não deixa mais consultar (ficam como estavam)' : '') + aviso +
          /* como a embutida: a data da coleta aparece SEMPRE, não só quando passa de 36h */
          ' · ML atualizado em ' + dmy(d.atualizado || d.coleta_ok_em);
        elTab.innerHTML = bloco('por motivo', d.por_motivo) + bloco('por status', d.por_status) + blocoSku(d.por_sku, d.valor_devolvido, d.demais_skus, d.sem_valor);
  }

  /* devolve true quando tratou o período (pintou, pediu ou avisou) e false quando adiou por
     haver outra consulta em voo — o automático só marca o período como visto no true */
  function carregar(auto) {
    var p = periodo();
    var ck = String(p.de) + '|' + String(p.ate);
    if (auto && cache[ck] && Date.now() - cache[ck].em < VALE) { pintar(cache[ck].d, p); return true; }
    if (auto && carregando) return false;
    var meu = ++seq;
    carregando = true;
    if (bt) { bt.disabled = true; bt.textContent = 'carregando…'; }
    var solta = function () { if (bt) { bt.disabled = false; bt.textContent = 'carregar'; } };
    /* sem período a rota recusa (400) — melhor dizer do que pedir sem datas */
    if (!p.de || !p.ate) {
      carregando = false; solta();
      elTab.innerHTML = ''; elInfo.textContent = '⚠️ não consegui ler o período do painel';
      return true;
    }
    elInfo.textContent = '⏳ consultando as reclamações do ML…';
    fetch(BASE + '/ml-devolucoes?de=' + encodeURIComponent(p.de) + '&ate=' + encodeURIComponent(p.ate), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (meu !== seq) return;
        carregando = false; solta();
        /* cache sob a chave do que foi PEDIDO: o painel pode ter trocado de período no meio */
        if (d && d.ok) cache[ck] = { d: d, em: Date.now() };
        aplicar(d, p);
      })
      .catch(function (e) { if (meu !== seq) return; carregando = false; solta(); elTab.innerHTML = '';
        elInfo.textContent = '⚠️ ' + (e && e.message ? e.message : e); });
    return true;
  }

  /* pintar: reaproveita o cache pelo MESMO caminho do desenho. ++seq invalida a consulta em voo,
     então também solta o botão — senão ficaria em "carregando…" pra sempre. */
  function pintar(d, p) {
    ++seq;
    carregando = false;
    if (bt) { bt.disabled = false; bt.textContent = 'carregar'; }
    aplicar(d, p);
  }

  bt.addEventListener('click', function () { carregar(false); });

  /* carrega sozinha ao abrir e quando o periodo do painel muda — e o que a tela embutida faz.
     O painel nao emite evento de periodo, entao observo o periodo num intervalo. ⚠️ Ele nao pode
     viver pra sempre (travou a bateria da casa e, em producao, seguiria consultando o ML depois
     de a secao sair da tela): se encerra sozinho quando o alvo sai do documento e fica quieto
     enquanto a aba esta oculta. */
  (function () {
    var visto = '';
    var timer = null;
    var olhar = function () {
      if (alvo.isConnected === false) { if (timer !== null) clearInterval(timer); return; }
      if (typeof document !== 'undefined' && document.hidden) return;
      var p = periodo();
      var ck = String(p.de) + '|' + String(p.ate);
      if (!p.de || !p.ate || ck === visto) return;
      if (carregar(true)) visto = ck;
    };
    olhar();
    timer = setInterval(olhar, 1500);
  })();
})();`;
}

module.exports = { scriptDasDevolucoes };
