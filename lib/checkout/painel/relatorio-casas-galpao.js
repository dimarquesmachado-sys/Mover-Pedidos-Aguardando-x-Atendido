/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   17/12/2026 — 📊 RELATÓRIOS DO WMS · 🏠 AS CASAS (passo 6f2c1 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Roda no NAVEGADOR (a tela
   injeta este arquivo) e no Node, nos testes. O dono, 15/12: "não mexer a empilhadeira à toa … o estoquista andar o mínimo".

   A CASA é a posição 🟢/🟡 de onde a separação tira o produto A ou B; o resto dele fica de reserva (o C não tem casa fixa). A escolha
   vem pronta da rota (GET <prefixo>/localizacao-casas → lib/galpao-casa › juntar — UMA pras duas empresas do galpão, que disputam as
   mesmas posições boas). Esta peça só DESENHA:
     · os NÚMEROS: quantos produtos têm casa, quantos ficam onde já estão, quantos é pra levar, os sem casa e as casas pequenas demais;
     · as NOTAS: o inventário andando (D18: só onde o produto já está), o giro de cada empresa (a data, ou o que não leu), as medidas
       que não leram, a área de picking sem número e as visitas da classe A por rua (D14, ~40%);
     · a LISTA, na ordem da escolha (o COI: muito visitado e pequeno primeiro): a foto, o nome, o SKU, a empresa (com as duas), a
       classe e as visitas por dia; a casa (o toque abre o 📍 Mapeamento nela), a zona, se ele já está lá ou é pra levar; o ALVO (até
       quanto encher), o MÍNIMO (abaixo disso, repor), o que CABE (a trava) e pra quantos dias o alvo dá; e o que precisa de olho
       (pequena demais, o mínimo cortado, a rua cheia de visitas A, o par que sai junto perto);
     · os SEM CASA, com o porquê.
   O que não se sabe fica "—" (nunca zero).
   (17/12, 6f2c2) 📌 FIXAR E TROCAR: na linha da casa, "📌 Fixar" (a sugerida vira a casa dele, até soltar) e "🔁 Trocar" (abre o campo
   da posição embaixo, só daquele produto — `opcoes.trocando`); a fixada diz "📌 fixada" (por quem, quando) e tem "Soltar". O produto
   sem casa tem "🏠 Escolher". A fixada que não vale (fora da planta, área de defeito, já é a de outro) e a fixada fora da zona boa ou
   com outro produto contado vão ditas, fortes. Quem grava é a tela (POST <prefixo>/localizacao-casa-fixar).
   (18/12, 6d4b) 📅 A TEMPORADA: o produto cuja classe veio do mesmo período do ano passado (lib/galpao-temporada) diz "📅 temporada"
   junto da classe, com a de hoje ("hoje C"); a nota conta quantos são; a temporada que não leu de madrugada vai dita (só vale a classe
   dos últimos 30 dias). A empresa sem dias de venda bastantes ainda tem os da temporada.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var INV = NODE ? require('./inventario-galpao') : raiz.InventarioGalpao;
  var esc = EST.esc, milhar = EST.milhar;

  var ZONAS = { ouro: '🟢', mao: '🟡', escada: '🟠', empilhadeira: '🔴' };
  var NOMES_ZONA = { ouro: 'ouro', mao: 'mão', escada: 'escada', empilhadeira: 'empilhadeira' };
  var MAX_LINHAS = 300;   /* (a lista longa corta aqui e diz quantas ficaram de fora) */
  var SEM_AREA = 'sem o volume da área de picking: sem alvo';   /* (vai uma vez nas notas, não em cada linha) */

  function num(n) { return typeof n === 'number' && isFinite(n) ? milhar(n) : '—'; }
  function decimal(n) { return typeof n === 'number' && isFinite(n) ? n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—'; }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function dataCurta(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
  }
  function lista(r, k) { return r && Array.isArray(r[k]) ? r[k] : []; }
  function nomeEmpresa(r, id) { var e = lista(r, 'empresas').filter(function (x) { return x && x.id === id; })[0]; return e ? e.nome || e.id : id; }
  function duas(r) { return lista(r, 'empresas').length > 1; }
  function linkPos(prefixo, endereco) {
    return '<a class="rl-pos" href="' + esc(prefixo + '/localizacao?pos=' + encodeURIComponent(endereco)) + '" title="Abrir no 📍 Mapeamento">' + esc(endereco) + '</a>';
  }

  function numerosHtml(r) {
    if (!r) return '';
    /* (quatro quadrinhos: no celular, dois por linha — o "já estão nela" é o com casa menos o pra levar) */
    var cs = lista(r, 'casas'), levar = cs.filter(function (c) { return c.ja_esta !== true; }).length;
    var n = function (v, t) { return '<div class="rl-n"><b>' + milhar(v) + '</b><small>' + esc(t) + '</small></div>'; };
    return n(cs.length, 'com casa') + n(levar, 'pra levar') + n(lista(r, 'sem_casa').length, 'sem casa') + n(cs.filter(function (c) { return c.pequena_demais === true; }).length, 'pequenas demais');
  }

  function notasHtml(r) {
    if (!r) return '';
    var h = '', emps = lista(r, 'empresas');
    if (r.inventario_terminado !== true) {
      h += '<div class="rl-nota">📋 O inventário ainda anda: a casa só vai pra onde o produto já está. As posições vazias entram quando o 📋 Inventário terminado for ligado nas ⚙️ Configurações' +
        (emps.length > 1 ? ' das duas empresas' : '') + '.</div>';
    }
    var giros = [], temp = lista(r, 'casas').concat(lista(r, 'sem_casa')).filter(function (c) { return c && c.temporada; });
    emps.forEach(function (e) {
      var nome = e.nome || e.id;
      var daTemp = temp.filter(function (c) { return c.empresa === e.id; }).length;
      if (e.giro_erro) h += '<div class="rl-nota erro">⚠️ O giro da ' + esc(nome) + ' não leu (' + esc(e.giro_erro) + '): os produtos dela ficam de fora.</div>';
      else if (!e.giro) h += '<div class="rl-nota">⏳ A ' + esc(nome) + ' ainda não tem o giro (ele é feito de madrugada): os produtos dela ficam de fora.</div>';
      else if (e.giro.com_classe !== true) h += '<div class="rl-nota">⏳ A ' + esc(nome) + ' ainda não tem dias de venda bastantes pra classe A, B e C: os produtos dela ficam de fora' +
        (daTemp ? ' (menos ' + milhar(daTemp) + ' da 📅 temporada)' : '') + '.</div>';
      else giros.push(esc(nome) + (dataCurta(e.giro.em) ? ' de ' + esc(dataCurta(e.giro.em)) : '') + (typeof e.giro.dias_de_dado === 'number' ? ' (' + milhar(e.giro.dias_de_dado) + ' dias)' : ''));
      if (e.giro && e.giro.temporada_erro) h += '<div class="rl-nota erro">⚠️ A 📅 temporada da ' + esc(nome) + ' não leu de madrugada (' + esc(e.giro.temporada_erro) + '): só vale a classe dos últimos 30 dias.</div>';
      if (e.config_erro) h += '<div class="rl-nota erro">⚠️ As ⚙️ Configurações da ' + esc(nome) + ' não leram (' + esc(e.config_erro) + '): conta como inventário andando.</div>';
    });
    if (giros.length) h += '<div class="rl-nota">🔄 O giro: ' + giros.join(' · ') + '.</div>';
    if (temp.length) h += '<div class="rl-nota">📅 ' + milhar(temp.length) + (temp.length === 1 ? ' produto vende' : ' produtos vendem') + ' muito nesta época (o mesmo período do ano passado): ' +
      (temp.length === 1 ? 'ele vale' : 'eles valem') + ' a classe de lá, pra casa vir antes de a venda subir.</div>';
    if (r.medidas_erro) h += '<div class="rl-nota erro">⚠️ As medidas das posições não leram (' + esc(r.medidas_erro) + '): as casas ficam sem o que cabe e sem o alvo.</div>';
    else if (lista(r, 'casas').length && r.area_cm3 == null) h += '<div class="rl-nota">❔ Alguma casa está sem a conta do que cabe (falta a medida da posição ou da caixa master): sem o tamanho da área de picking, o alvo fica sem número pra todos.</div>';
    var ruas = r.uso_rua && typeof r.uso_rua === 'object' ? Object.keys(r.uso_rua).filter(function (k) { return typeof r.uso_rua[k] === 'number'; }) : [];
    if (ruas.length) h += '<div class="rl-nota">🚶 As visitas da classe A por rua: ' + ruas.sort(function (a, b) { return r.uso_rua[b] - r.uso_rua[a]; }).map(function (k) { return '<b>' + esc(k) + '</b> ' + pct(r.uso_rua[k]); }).join(' · ') + ' (cada rua até ~40%, pra não amontoar).</div>';
    emps.forEach(function (e) { if (e.fixas_erro) h += '<div class="rl-nota erro">⚠️ As casas fixadas da ' + esc(e.nome || e.id) + ' não leram (' + esc(e.fixas_erro) + '): vale a sugestão pros produtos dela, e fixar fica travado.</div>'; });
    h += '<div class="rl-nota">A casa é a posição 🟢/🟡 de onde a separação tira o produto (o resto fica de reserva). <b>Alvo</b>: até quanto encher · <b>mínimo</b>: abaixo disso, repor · <b>cabe</b>: o máximo ali. ' +
      '<b>📌 Fixar</b>: a casa fica onde você pôs até soltar — a sugestão não mexe nela, e a 📦 separação tira dela primeiro.</div>';
    return h;
  }

  /* o produto: a foto, o nome (ou o SKU) e, embaixo, o SKU, a empresa (com as duas), a classe e as visitas por dia */
  function produtoHtml(r, c) {
    return INV.foto(c.img, 'rl-det-foto') + '<div class="cs-txt"><b class="cs-nome">' + esc(c.nome || c.sku) + '</b><small>' + esc(c.sku) + (duas(r) ? ' · ' + esc(nomeEmpresa(r, c.empresa)) : '') +
      (c.classe ? ' · ' + esc(c.classe) : '') + (c.temporada ? ' 📅 temporada (hoje ' + (c.temporada.classe_hoje ? esc(c.temporada.classe_hoje) : 'sem classe') + ')' : '') + (typeof c.visitas_dia === 'number' ? ' · ' + decimal(c.visitas_dia) + (c.visitas_dia === 1 ? ' visita/dia' : ' visitas/dia') : '') + '</small>';
  }
  function tamanhoTxt(c) {
    var cx = typeof c.caixa === 'number' && c.caixa > 1 && typeof c.alvo_caixas === 'number' ? ' (' + milhar(c.alvo_caixas) + ' cx)' : '';
    return 'alvo <b>' + num(c.alvo) + '</b>' + (c.alvo != null ? cx : '') + ' · mínimo <b>' + num(c.minimo) + '</b> · cabe <b>' + num(c.maximo) + '</b>' +
      (typeof c.cobre_dias === 'number' ? ' · ≈ ' + decimal(c.cobre_dias) + (c.cobre_dias === 1 ? ' dia' : ' dias') : '');
  }
  function avisosHtml(r, c) {
    var a = (Array.isArray(c.avisos) ? c.avisos : []).filter(function (t) { return !(t === SEM_AREA && r.area_cm3 == null); });
    var h = a.map(function (t) {
      var forte = /pequena demais|passa da casa/.test(t);
      return '<div class="cs-av' + (forte ? ' forte' : '') + '">' + (forte ? '⚠️ ' : '') + esc(t) + '</div>';
    }).join('');
    if (c.fixa_nao_vale) h += '<div class="cs-av forte">⚠️ ' + esc(c.fixa_nao_vale) + '</div>';
    if (c.fixa && c.zona !== 'ouro' && c.zona !== 'mao') h += '<div class="cs-av forte">📌 fixada fora da zona boa (' + (ZONAS[c.zona] ? ZONAS[c.zona] + ' ' + esc(NOMES_ZONA[c.zona]) : 'a altura não é sabida') + ')</div>';
    if (Array.isArray(c.outros) && c.outros.length) h += '<div class="cs-av forte">📦 tem outro produto contado aqui: ' + esc(c.outros.join(', ')) + '</div>';
    if (c.congestiona) h += '<div class="cs-av forte">🚦 a rua ' + esc(c.rua || '') + ' passa de ~40% das visitas da classe A</div>';
    if (c.perto_de) h += '<div class="cs-av">🤝 perto do ' + esc(c.perto_de) + ' (saem juntos)</div>';
    return h;
  }
  /* os botões de quem decide (o admin — a aba é só dele) e o campo da posição do produto que está trocando */
  function dadosDe(c) { return ' data-emp="' + esc(c.empresa || '') + '" data-sku="' + esc(c.sku) + '"'; }
  function chaveDe(c) { return (c.empresa || '') + '|' + c.sku; }
  /* (`o.salvando`: um 📌 gravando — os botões vêm apagados, o 2º toque não grava em dobro) */
  function bt(acao, c, texto, titulo, cod, o) {
    return '<button type="button" class="cs-bt" data-acao="' + acao + '"' + dadosDe(c) + (cod ? ' data-cod="' + esc(cod) + '"' : '') + ' title="' + esc(titulo) + '"' + (o && o.salvando ? ' disabled' : '') + '>' + texto + '</button>';
  }
  function trocaHtml(c, o) {
    if (!o || o.trocando !== chaveDe(c)) return '';
    return '<div class="cs-troca"><input id="kCod" type="text" inputmode="text" autocomplete="off" spellcheck="false" placeholder="a posição, ex.: A-02-01-01" aria-label="A posição da casa do ' + esc(c.sku) + '"' + dadosDe(c) + '>' +
      bt('k-ok', c, '📌 Fixar', 'Fixar a casa nesta posição', null, o) + '<button type="button" class="cs-bt" data-acao="k-fechar" aria-label="Fechar" title="Fechar">✕</button></div>';
  }
  function listaHtml(r, prefixo, opcoes) {
    if (!r) return '';
    var o = opcoes || {};
    var cs = lista(r, 'casas');
    if (!cs.length) return '<div class="msg">' + (lista(r, 'sem_casa').length ? 'Nenhum produto com casa ainda — os motivos estão embaixo.' : 'Nenhum produto A ou B pra ter casa ainda.') + '</div>';
    var lin = cs.slice(0, MAX_LINHAS).map(function (c) {
      var onde = c.ja_esta === true ? '<small>já está aqui</small>' : '<b class="cs-levar">➡️ levar pra cá</b>';
      var fixa = c.fixa === true ? '<b class="cs-fixa" title="' + esc('fixada' + (c.fixa_por ? ' por ' + c.fixa_por : '') + (dataCurta(c.fixa_em) ? ' em ' + dataCurta(c.fixa_em) : '')) + '">📌 fixada</b>' : '';
      var acoes = c.fixa === true ? bt('k-trocar', c, '🔁 Trocar', 'Fixar a casa em outra posição', null, o) + bt('k-soltar', c, 'Soltar', 'Soltar a casa: volta a valer a sugestão', null, o)
        : bt('k-fixar', c, '📌 Fixar', 'Fixar a casa aqui: fica até você soltar', c.codigo, o) + bt('k-trocar', c, '🔁 Trocar', 'Fixar a casa em outra posição', null, o);
      return '<div class="cs-lin">' + produtoHtml(r, c) +
        '<div class="cs-casa">🏠 ' + linkPos(prefixo, c.codigo) + ' ' + (ZONAS[c.zona] || '') + ' ' + onde + fixa + '<span class="cs-acoes">' + acoes + '</span></div>' +
        trocaHtml(c, o) + '<div class="cs-tam">' + tamanhoTxt(c) + '</div>' + avisosHtml(r, c) + '</div></div>';
    }).join('');
    var fora = cs.length - MAX_LINHAS;
    return lin + (fora > 0 ? '<div class="msg">e mais ' + milhar(fora) + '…</div>' : '');
  }
  function semCasaHtml(r, opcoes) {
    var sc = lista(r, 'sem_casa');
    if (!sc.length) return '';
    var lin = sc.slice(0, MAX_LINHAS).map(function (c) {
      return '<div class="cs-lin">' + produtoHtml(r, c) + '<div class="cs-casa"><span class="cs-av">' + esc(c.motivo || '') + '</span><span class="cs-acoes">' + bt('k-trocar', c, '🏠 Escolher', 'Escolher a casa dele (fixada)', null, opcoes) + '</span></div>' +
        trocaHtml(c, opcoes) + (c.fixa_nao_vale ? '<div class="cs-av forte">⚠️ ' + esc(c.fixa_nao_vale) + '</div>' : '') + '</div></div>';
    }).join('');
    var fora = sc.length - MAX_LINHAS;
    return '<h3 class="rl-sub">❔ Sem casa</h3>' + lin + (fora > 0 ? '<div class="msg">e mais ' + milhar(fora) + '…</div>' : '');
  }

  var api = { numerosHtml: numerosHtml, notasHtml: notasHtml, listaHtml: listaHtml, semCasaHtml: semCasaHtml, tamanhoTxt: tamanhoTxt, chaveDe: chaveDe, MAX_LINHAS: MAX_LINHAS };
  if (NODE) module.exports = api;
  else raiz.RelatorioCasas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
