/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   19/12/2026 — 📊 RELATÓRIOS DO WMS · 📈 O RESULTADO: O GALPÃO ESTÁ MELHORANDO? (passo 10e3 do docs/NORTE-ESTOQUE-INTELIGENTE.md).
   Roda no NAVEGADOR (a tela injeta este arquivo) e no Node, nos testes.

   De onde vem: GET <prefixo>/galpao-relatorios-resultado (lib/checkout/rotas-galpao-relatorios) — o resultado de cada dia que a
   madrugada de cada empresa guardou (lib/galpao-resultado): { ok, hoje, empresas: [{ id, nome, dias | null, erro? }] }.

   Aqui só as peças PURAS:
     · semanas(hoje): ESTA semana são os 7 dias até ONTEM (o de hoje ainda não foi gravado) e a ANTERIOR, os 7 de antes;
     · montar(resp, escolha): cada MEDIDA do norte (10e) nas duas semanas e se melhorou ou piorou (o "bom é" de cada uma). As duas
       empresas juntas (escolha null — o galpão) ou uma só (escolha: o id). Só valem os dias que TODAS as empresas da conta gravaram
       (o dia de uma só seria o galpão pela metade) — e quantos foram é dito. A empresa que não respondeu: com "as duas", nada se diz
       (o galpão sem ela seria número errado — escolha uma empresa); a FOTO do espaço (as mal usadas) é do galpão nas duas;
     · as contas de cada medida, somando os dias: a % é a soma de cima ÷ a soma de baixo (nunca a média das %); o "por dia" é a soma ÷
       os dias. A medida que um dia não tem (o registro de antes dela existir), ou que não tem de onde dividir, fica "—": não se sabe.
       As reposições 🔴: o dia com reposição sem a cor (as de antes de a cor ser guardada) deixa o 🔴 sem número naquela semana;
     · o HTML: a tabela (a medida, esta semana, a anterior, ▲▼ melhor/pior) e as notas.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var esc = EST.esc, milhar = EST.milhar;
  var DIA_MS = 86400000;
  var objeto = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };

  /* o dia `n` dias depois (n negativo: antes) — pelo meio-dia em UTC, sem fuso no caminho */
  function diaMais(dia, n) { var t = Date.parse(String(dia) + 'T12:00:00Z'); return isNaN(t) ? null : new Date(t + n * DIA_MS).toISOString().slice(0, 10); }
  function semanas(hoje) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(hoje || '')) || !diaMais(hoje, 0)) return null;
    var atual = [], anterior = [];
    for (var i = 7; i >= 1; i--) atual.push(diaMais(hoje, -i));
    for (var j = 14; j >= 8; j--) anterior.push(diaMais(hoje, -j));
    return { atual: atual, anterior: anterior };
  }
  function diaCurto(dia) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || '')); return m ? m[3] + '/' + m[2] : ''; }

  /* AS MEDIDAS (o norte, 10e). `conta(s)`: a soma dos dias da semana → o número | null (não se sabe). `foto`: a do espaço (o último
     dia da semana que tem a foto) */
  var MEDIDAS = [
    { id: 'perto', nome: '🟢🟡 Visitas da separação embaixo e perto', bom: 'subir', fmt: 'pct', meta: 0.9,
      conta: function (s) { var b = s.visitas - s.sem_zona; return s.tem.visitas && b > 0 ? (s.ouro + s.mao) / b : null; } },
    { id: 'descidas_dia', nome: '🔴 Descidas da empilhadeira por dia', bom: 'cair', fmt: 'dec',
      conta: function (s) { return s.tem.descidas && s.dias > 0 ? s.descidas / s.dias : null; } },
    { id: 'descidas_100', nome: '🔴 Descidas por 100 pedidos', bom: 'cair', fmt: 'dec',
      conta: function (s) { return s.tem.descidas && s.pedidos > 0 ? s.descidas_com_pedido / s.pedidos * 100 : null; } },
    { id: 'rep_vermelha', nome: '⬇️ Reposições na hora (🔴) por dia', bom: 'cair', fmt: 'dec',
      conta: function (s) { return s.tem.reposicoes && s.dias > 0 && s.sem_cor === 0 ? s.vermelha / s.dias : null; } },
    { id: 'rep_total', nome: '⬇️ Reposições por dia', bom: 'cair', fmt: 'dec',
      conta: function (s) { return s.tem.reposicoes && s.dias > 0 ? s.reposicoes / s.dias : null; } },
    { id: 'trocas', nome: '🚶 Trocas de rua por viagem', bom: 'cair', fmt: 'dec2',
      conta: function (s) { return s.tem.viagens && s.viagens > 0 ? s.trocas / s.viagens : null; } },
    { id: 'voltas', nome: '🚶 Voltas por viagem', bom: 'cair', fmt: 'dec2',
      conta: function (s) { return s.tem.viagens && s.viagens > 0 ? s.voltas / s.viagens : null; } },
    /* (20/12, 10e4) a ocupação das posições contadas pelo que cabe (lib/galpao-palete › retratoDoEspaco). O norte: "subir sem passar
       de ~85%" — acima do teto, subir é pior */
    { id: 'ocupacao', nome: '📦 Ocupação das posições contadas (pelo que cabe)', bom: 'subir', fmt: 'pct', teto: 0.85, foto: true },
    { id: 'mal_usadas', nome: '📉 Posições com menos de 20% do que cabe', bom: 'cair', fmt: 'int', foto: true },
    { id: 'espalhados', nome: '🧩 Produtos em 3 posições ou mais', bom: 'cair', fmt: 'int', foto: true },
    { id: 'fora_sugestao', nome: '📥 Guardado fora da sugestão', bom: 'cair', fmt: 'pct',
      conta: function (s) { return s.tem.guardadas && s.guardadas > 0 ? s.fora / s.guardadas : null; } },
    { id: 'contagem_dif', nome: '🔢 Recontagens que mudaram o número', bom: 'cair', fmt: 'pct',
      conta: function (s) { return s.tem.recontagens && s.recontagens > 0 ? s.mudou / s.recontagens : null; } }];

  /* A SOMA de uma semana: só os dias que TODAS as empresas da conta gravaram → { dias, quais, ...as somas, tem: { campo: todos os
     registros têm }, motivos, foto: { mal_usadas, espalhados, ocupacao, ocupacao_rua, dia } } */
  function somar(emps, dias) {
    var s = { dias: 0, quais: [], visitas: 0, ouro: 0, mao: 0, sem_zona: 0, descidas: 0, descidas_com_pedido: 0, pedidos: 0, reposicoes: 0, vermelha: 0,
      sem_cor: 0, viagens: 0, trocas: 0, voltas: 0, guardadas: 0, fora: 0, recontagens: 0, mudou: 0, motivos: {},
      tem: { visitas: true, descidas: true, reposicoes: true, viagens: true, guardadas: true, recontagens: true }, foto: null };
    var n = function (v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : null; };
    dias.forEach(function (d) {
      if (!emps.length || !emps.every(function (e) { return objeto(e.dias[d]); })) return;
      s.dias++; s.quais.push(d);
      emps.forEach(function (e) {
        var r = e.dias[d];
        var vi = objeto(r.visitas) ? r.visitas : null;
        if (vi && n(vi.total) !== null && n(vi.ouro) !== null && n(vi.mao) !== null && n(vi.sem_zona) !== null) { s.visitas += vi.total; s.ouro += vi.ouro; s.mao += vi.mao; s.sem_zona += vi.sem_zona; } else s.tem.visitas = false;
        if (n(r.descidas) !== null) { s.descidas += r.descidas; if (n(r.pedidos) !== null) { s.descidas_com_pedido += r.descidas; s.pedidos += r.pedidos; } } else s.tem.descidas = false;
        var rp = objeto(r.reposicoes) ? r.reposicoes : null;
        if (rp && n(rp.total) !== null && n(rp.vermelha) !== null && n(rp.sem_cor) !== null) { s.reposicoes += rp.total; s.vermelha += rp.vermelha; s.sem_cor += rp.sem_cor; } else s.tem.reposicoes = false;
        var vg = objeto(r.viagens) ? r.viagens : null;
        if (vg && n(vg.total) !== null && n(vg.trocas) !== null && n(vg.voltas) !== null) { s.viagens += vg.total; s.trocas += vg.trocas; s.voltas += vg.voltas; } else s.tem.viagens = false;
        var gd = objeto(r.guardadas) ? r.guardadas : null;
        if (gd && n(gd.total) !== null && n(gd.fora_da_sugestao) !== null) {
          s.guardadas += gd.total; s.fora += gd.fora_da_sugestao;
          if (objeto(gd.motivos)) Object.keys(gd.motivos).forEach(function (k) { if (n(gd.motivos[k]) !== null) s.motivos[k] = (s.motivos[k] || 0) + gd.motivos[k]; });
        } else s.tem.guardadas = false;
        var rc = objeto(r.recontagens) ? r.recontagens : null;
        if (rc && n(rc.total) !== null && n(rc.mudou) !== null) { s.recontagens += rc.total; s.mudou += rc.mudou; } else s.tem.recontagens = false;
      });
      /* a foto do espaço: a do dia mais novo em que TODAS têm a foto. As mal usadas são do galpão (as duas empresas, o mesmo número
         nas duas): vale a da 1ª que tem; os espalhados são de cada empresa: somados */
      if (emps.every(function (e) { return objeto(e.dias[d].espaco); })) {
        var mal = null, esp = 0, temEsp = true, ocup = null, ocupRua = null;
        emps.forEach(function (e) {
          var f = e.dias[d].espaco;
          if (mal === null && n(f.mal_usadas) !== null) mal = f.mal_usadas;
          if (n(f.espalhados) !== null) esp += f.espalhados; else temEsp = false;
          /* (20/12, 10e4) a ocupação também é do galpão (as duas empresas): vale a da 1ª que tem */
          if (ocup === null && n(f.ocupacao) !== null && f.ocupacao <= 1) { ocup = f.ocupacao; ocupRua = objeto(f.ocupacao_rua) ? f.ocupacao_rua : null; }
        });
        s.foto = { dia: d, mal_usadas: mal, espalhados: temEsp ? esp : null, ocupacao: ocup, ocupacao_rua: ocupRua };
      }
    });
    return s;
  }

  /* O RELATÓRIO. `resp`: a resposta da rota (sem ela: null — não se sabe); `escolha`: null (o galpão: as duas) | o id de uma empresa
     → { semanas, empresas: [{ id, nome, erro? }], escolha, falta: [nomes] (a que não respondeu e entra na conta), linhas: [{ id, nome,
         bom, fmt, meta?, atual, anterior, tendencia: 'melhor' | 'pior' | 'igual' | null }], atual, anterior (as somas), motivo (o
         mais comum do fora da sugestão nesta semana | null) } */
  function montar(resp, escolha) {
    if (!objeto(resp) || resp.ok !== true || !Array.isArray(resp.empresas)) return null;
    var sem = semanas(resp.hoje);
    if (!sem) return null;
    var todas = resp.empresas.filter(function (e) { return objeto(e) && e.id; });
    var daConta = escolha ? todas.filter(function (e) { return String(e.id) === String(escolha); }) : todas;
    var falta = daConta.filter(function (e) { return !objeto(e.dias); }).map(function (e) { return String(e.nome || e.id); });
    var emps = falta.length ? [] : daConta;
    var atual = somar(emps, sem.atual), anterior = somar(emps, sem.anterior);
    var valor = function (m, s) { return m.foto ? (s.foto ? s.foto[m.id] : null) : m.conta(s); };
    var linhas = MEDIDAS.map(function (m) {
      var a = valor(m, atual), b = valor(m, anterior), t = null;
      if (typeof a === 'number' && typeof b === 'number') {
        var d = a - b;
        /* (com teto — "subir sem passar de ~85%") o que passou do teto conta primeiro: menos excesso é melhor (Codex #1433: de 95% pra
           85% é melhor, não pior — o lado em que cada semana está decide, não só o da semana de agora); sem excesso nas duas, o "bom é" */
        var ea = m.teto != null ? Math.max(0, a - m.teto) : 0, eb = m.teto != null ? Math.max(0, b - m.teto) : 0;
        if (Math.abs(d) < 1e-9) t = 'igual';
        else if (Math.abs(ea - eb) > 1e-9) t = ea < eb ? 'melhor' : 'pior';
        else t = (m.bom === 'subir' ? d > 0 : d < 0) ? 'melhor' : 'pior';
      }
      var l = { id: m.id, nome: m.nome, bom: m.bom, fmt: m.fmt, atual: typeof a === 'number' ? a : null, anterior: typeof b === 'number' ? b : null, tendencia: t };
      if (m.meta != null) l.meta = m.meta;
      if (m.teto != null) l.teto = m.teto;
      return l;
    });
    var motivo = null;
    Object.keys(atual.motivos).forEach(function (k) { if (!motivo || atual.motivos[k] > motivo.vezes) motivo = { texto: k, vezes: atual.motivos[k] }; });
    return { semanas: sem, empresas: todas.map(function (e) { return Object.assign({ id: String(e.id), nome: String(e.nome || e.id) }, e.erro ? { erro: String(e.erro) } : {}); }),
      escolha: escolha || null, falta: falta, linhas: linhas, atual: atual, anterior: anterior, motivo: motivo };
  }

  /* o número como a tela mostra (o "—" é o não se sabe) */
  function numero(v, fmt) {
    if (typeof v !== 'number' || !isFinite(v)) return '—';
    if (fmt === 'pct') return Math.round(v * 100) + '%';
    if (fmt === 'int') return milhar(Math.round(v));
    var casas = fmt === 'dec2' ? 2 : 1;
    return v.toFixed(casas).replace('.', ',');
  }
  var TENDENCIA = { melhor: '▲ melhor', pior: '▼ pior', igual: '= igual' };
  function tabelaHtml(m) {
    if (!m) return '';
    var cab = '<thead><tr><th>Medida</th><th>Esta semana</th><th>A anterior</th></tr></thead>';
    var corpo = m.linhas.map(function (l) {
      var t = l.tendencia ? ' <span class="rr-t rr-' + l.tendencia + '">' + esc(TENDENCIA[l.tendencia]) + '</span>' : '';
      var bom = l.bom === 'subir' ? 'bom é subir' + (l.teto != null ? ' até ' + numero(l.teto, l.fmt) : '') : 'bom é cair';
      return '<tr><td>' + esc(l.nome) + '<small>' + esc(bom) + (l.meta != null ? ' · meta ' + esc(numero(l.meta, l.fmt)) : '') + '</small></td>' +
        '<td><b>' + esc(numero(l.atual, l.fmt)) + '</b>' + t + '</td><td>' + esc(numero(l.anterior, l.fmt)) + '</td></tr>';
    }).join('');
    return '<table class="rr-tab">' + cab + '<tbody>' + corpo + '</tbody></table>';
  }
  function periodo(dias) { return diaCurto(dias[0]) + ' a ' + diaCurto(dias[dias.length - 1]); }
  /* as notas (texto do servidor escapado): o que não carregou, quantos dias cada semana tem, a cor das reposições, o motivo mais comum
     do fora da sugestão, de quando é a foto do espaço, e o que ainda não é medido */
  function notasHtml(m) {
    if (!m) return '';
    var n = [];
    var dias = function (s) { return s.dias === 7 ? 'os 7 dias gravados' : s.dias === 0 ? 'nenhum dia gravado ainda' : s.dias + ' de 7 dias gravados'; };
    if (m.falta.length) n.push('⚠️ O resultado da ' + m.falta.join(' e da ') + ' não carregou — sem ' + (m.falta.length === 1 ? 'ele' : 'eles') + ', o do galpão não se diz. Escolha uma empresa pra ver a dela.');
    else {
      n.push('Esta semana (' + periodo(m.semanas.atual) + '): ' + dias(m.atual) + ' · a anterior (' + periodo(m.semanas.anterior) + '): ' + dias(m.anterior) + '. ' +
        'O dia conta quando ' + (m.escolha ? 'a empresa gravou' : 'as empresas do galpão gravaram') + ' ele (de madrugada).');
      if (m.atual.sem_cor > 0 || m.anterior.sem_cor > 0) n.push('As reposições 🔴: a cor da hora só é guardada desde 19/12 — a semana com reposição sem cor fica sem esse número.');
      if (m.motivo) n.push('O motivo mais comum de guardar fora da sugestão nesta semana: ' + m.motivo.texto + ' (' + milhar(m.motivo.vezes) + (m.motivo.vezes === 1 ? ' vez' : ' vezes') + ').');
      if (m.atual.foto) n.push('📦, 📉 e 🧩: a foto do espaço da madrugada de ' + diaCurto(m.atual.foto.dia) + (m.escolha ? ' (a ocupação e as posições mal usadas são do galpão: as duas empresas)' : '') + '.');
      /* (20/12, 10e4) a ocupação de cada rua, da mesma foto */
      var ru = m.atual.foto && objeto(m.atual.foto.ocupacao_rua) ? m.atual.foto.ocupacao_rua : null;
      var ks = ru ? Object.keys(ru).filter(function (k) { return typeof ru[k] === 'number' && isFinite(ru[k]) && ru[k] >= 0 && ru[k] <= 1; }).sort() : [];
      if (ks.length) n.push('📦 Por rua: ' + ks.map(function (k) { return k + ' ' + numero(ru[k], 'pct'); }).join(' · ') + '.');
      n.push('📦 A ocupação conta só as posições já contadas e com a medida (a caixa e a posição): durante o inventário, a que falta contar não é vazia.');
    }
    n.push('Ainda não medido: o peso perto do limite (quando os limites existirem).');
    return n.map(function (t) { return '<div class="rl-nota">' + esc(t) + '</div>'; }).join('');
  }

  var api = { semanas: semanas, montar: montar, somar: somar, numero: numero, tabelaHtml: tabelaHtml, notasHtml: notasHtml, diaCurto: diaCurto, MEDIDAS: MEDIDAS };
  if (NODE) module.exports = api;
  else raiz.RelatorioResultado = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
