/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   16/12/2026 — 📊 RELATÓRIOS DO WMS · 📏 O ESPAÇO (passo 6c do docs/NORTE-ESTOQUE-INTELIGENTE.md). Roda no NAVEGADOR (a tela
   injeta este arquivo) e no Node, nos testes. O dono: "A ideia é ver os espaços no galpão e checar c cada produto, seja cxa master,
   caixa solta, e ate ambos juntos, e ate produtos misturados de diferentes SKUs"; "evitar … fazer perder espaço deixando uma caixa só
   onde cabem 20"; e "Lembrando q os estoquistas ainda tao fazendo inventario. Entao pode ter mais coisa ainda pra se contar".

   Só as peças PURAS de desenhar o retrato que vem pronto da rota (GET <prefixo>/localizacao-espaco → `retrato`, de lib/galpao-palete
   › retratoDoEspaco — as duas empresas do galpão juntas):
     · os NÚMEROS: as posições com algo contado, as que têm a conta, as mal usadas, as que não fecham;
     · as NOTAS: o inventário em andamento (a posição sem contagem não entra: não é vazia), o que ficou sem conta e por quê, e a outra
       empresa que não respondeu (sem ela, o "mal usada" não se diz);
     · 📉 MAL USADAS: a posição, quanto do que cabe ela ocupa, o que tem (cada produto: tem / cabem) e quando foi contada — o toque na
       posição abre o 📍 Mapeamento nela;
     · ⚠️ NÃO FECHA: o produto com mais do que a conta diz que cabe — confira a medida da posição, a da caixa ou a contagem.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var esc = EST.esc, milhar = EST.milhar;

  var MOTIVOS = { sem_medida: 'sem a medida da posição ou da caixa', sem_caixa: 'sem a medida da caixa', caixas_diferentes: 'com caixas de tamanhos diferentes',
    chapa: 'no nível de chapa (o fundo da chapa não está medido)', sem_quantas: 'sem saber quantas caixas tem (peças que não fecham em caixas)', nao_cabe: 'com caixa que não cabe pela conta',
    contagem_ou_posicao: 'com mais peças do que o espaço comporta, mesmo com a medida da equipe (confira a contagem ou a 📏 da posição)',
    medida_da_embalagem: 'com mais peças soltas do que o espaço comporta pela medida do Bling (é a da embalagem de envio, não a da peça)',
    soltas_sem_medida: 'com peças soltas junto das caixas, sem a medida da peça' };   /* (01/01, GW08) */
  var MAX_LINHAS = 200;   /* (a lista longa corta aqui e diz quantas ficaram de fora) */

  function pct(x) { return Math.round(x * 100) + '%'; }
  function dataCurta(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
  }
  function unidade(fonte, n) { return fonte === 'unidade' ? ' un.' : n === 1 ? ' caixa' : ' caixas'; }
  function produtoTxt(l) { return (l.nome ? l.nome + ' · ' : '') + l.sku + (l.empresa_nome ? ' (' + l.empresa_nome + ')' : ''); }   /* (o da vizinha vem carimbado: empresa_nome) */

  function numerosHtml(r) {
    if (!r) return '';
    var n = function (v, t) { return '<div class="rl-n"><b>' + (typeof v === 'number' ? milhar(v) : esc(v)) + '</b><small>' + esc(t) + '</small></div>'; };   /* ("—": não se sabe) */
    /* (os rótulos curtos: no celular de 320 px os compridos cortavam — visto no print) */
    return n(r.posicoes, 'posições contadas') + n(r.com_conta, 'com a conta') + n(r.vizinha_ok ? r.mal_usadas.length : '—', 'mal usadas (<' + pct(r.limiar) + ')') + n(r.nao_fecham.length, 'não fecham');
  }
  function notasHtml(r, vizinha) {
    if (!r) return '';
    var h = '<div class="rl-nota">📋 O inventário ainda está em andamento: a posição que ninguém contou não entra aqui — não é "vazia", só não foi contada.</div>';
    var ks = Object.keys(r.sem_conta || {});
    if (ks.length) {
      var tot = ks.reduce(function (s, k) { return s + r.sem_conta[k]; }, 0);
      h += '<div class="rl-nota">❔ ' + milhar(tot) + (tot === 1 ? ' posição ficou' : ' posições ficaram') + ' sem a conta: ' + ks.sort(function (a, b) { return r.sem_conta[b] - r.sem_conta[a]; })
        .map(function (k) { return milhar(r.sem_conta[k]) + ' ' + esc(MOTIVOS[k] || k); }).join(' · ') + '. A medida entra pela 📏 Medidas do galpão e pela contagem da caixa master; a da peça vem do Bling, que guarda a da embalagem do frete — não mude lá pra acertar aqui.</div>';
    }
    if (!r.vizinha_ok) h += '<div class="rl-nota erro">⚠️ ' + esc((vizinha && vizinha.nome) || 'A outra empresa do galpão') + ' não respondeu: sem o estoque dela, não dá pra dizer que uma posição está mal usada (pode ter o dela). O "não fecha" vale.</div>';
    h += '<div class="rl-nota">A ocupação soma cada produto da posição — caixa master, peça solta e SKUs diferentes juntos: quanto cada um ocupa do que caberia dele sozinho ali. Quando a equipe já guardou mais caixas num lugar de mesma medida, vale o que já coube.</div>';   /* (16/12, 6c3) */
    return h;
  }
  function linkPos(prefixo, endereco) {
    return '<a class="rl-pos" href="' + esc(prefixo + '/localizacao?pos=' + encodeURIComponent(endereco)) + '" title="Abrir no 📍 Mapeamento">' + esc(endereco) + '</a>';
  }
  function malUsadasHtml(r, prefixo) {
    if (!r) return '';
    if (!r.vizinha_ok) return '';
    if (!r.mal_usadas.length) return '<div class="msg">' + (r.com_conta ? 'Nenhuma posição mal usada entre as que têm a conta. 👍' : 'Nenhuma posição com a conta ainda (falta medida).') + '</div>';
    /* uma linha por posição: a posição (abre o 📍 Mapeamento), quanto ocupa e quando foi contada; embaixo, cada produto — tem de cabem */
    var lin = r.mal_usadas.slice(0, MAX_LINHAS).map(function (p) {
      var tem = p.itens.map(function (l) { return '<div class="esp-it">' + esc(produtoTxt(l)) + ' — <b>' + milhar(l.tem) + '</b> de ' + milhar(l.cabem) + esc(unidade(l.fonte, l.cabem)) + (l.soltas ? ' + ' + milhar(l.soltas) + (l.soltas === 1 ? ' solta' : ' soltas') : '') + '</div>'; }).join('');
      var dt = dataCurta(p.contado_em);
      return '<div class="esp-lin"><div class="esp-cab">' + linkPos(prefixo, p.endereco) + '<b>' + pct(p.ocupacao) + ' ocupado</b>' + (dt ? '<small>contada ' + esc(dt) + '</small>' : '') + '</div>' + tem + '</div>';
    }).join('');
    var fora = r.mal_usadas.length - MAX_LINHAS;
    return lin + (fora > 0 ? '<div class="msg">e mais ' + milhar(fora) + '…</div>' : '');
  }
  function naoFechamHtml(r, prefixo) {
    if (!r || !r.nao_fecham.length) return '';
    var lin = r.nao_fecham.slice(0, MAX_LINHAS).map(function (l) {
      var dt = dataCurta(l.contado_em);
      return '<div class="esp-lin"><div class="esp-cab">' + linkPos(prefixo, l.endereco) + '<b>tem ' + milhar(l.tem) + ', cabem ' + milhar(l.cabem) + esc(unidade(l.fonte, l.cabem)) + '</b>' + (dt ? '<small>contada ' + esc(dt) + '</small>' : '') + '</div>' +
        '<div class="esp-it">' + esc(produtoTxt(l)) + (l.impossivel ? (l.equipe ? ' — a equipe já mediu: confira a contagem ou a medida da posição' : ' — a medida do Bling parece ser a da embalagem de envio, não a da peça (📋 tarefa: medir)') : '') + '</div></div>';
    }).join('');
    var fora = r.nao_fecham.length - MAX_LINHAS;
    return '<h3 class="rl-sub">⚠️ Não fecha com a medida</h3><div class="rl-nota">Tem mais do que a conta diz que cabe: confira a medida da posição (📏), a da caixa ou a contagem.</div>' +
      lin + (fora > 0 ? '<div class="msg">e mais ' + milhar(fora) + '…</div>' : '');
  }

  var api = { numerosHtml: numerosHtml, notasHtml: notasHtml, malUsadasHtml: malUsadasHtml, naoFechamHtml: naoFechamHtml, dataCurta: dataCurta, MOTIVOS: MOTIVOS, MAX_LINHAS: MAX_LINHAS };
  if (NODE) module.exports = api;
  else raiz.RelatorioEspaco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
