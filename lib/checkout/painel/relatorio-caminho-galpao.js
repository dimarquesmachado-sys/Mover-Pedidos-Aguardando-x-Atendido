/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   13/12/2026 — 📊 RELATÓRIOS DO WMS · 10c: O CAMINHO DO ESTOQUISTA (roda no NAVEGADOR — a tela injeta este arquivo — e no Node,
   nos testes). O dono: "caminho q o estoquista mais percorre … pense td q da pra bolar e entregar de relatorio e dados e
   apresentar nessa tela de relatórios."

   De onde vem: GET <prefixo>/galpao-relatorios-caminho?dias=N (lib/checkout/rotas-galpao-relatorios › lib/galpao-caminho) — as
   VIAGENS do período, das duas empresas do galpão: { viagens: [{ quem, lista, inicio, fim, bipes, unidades, paradas: [[prédio,
   bipes, unidades], …], empresa?, empresa_nome? }], pausa_min, ignoradas, completo, lido_desde, vizinha? }.
   Uma viagem = os bipes seguidos da mesma pessoa na mesma lista (mais de `pausa_min` parado, começa outra); as paradas são os
   prédios na ordem em que ela bipou. O WMS sabe a ORDEM DOS BIPES — não de onde a pessoa veio antes do 1º nem pra onde foi
   depois do último (a bancada), e a planta não tem metro: aqui NÃO HÁ DISTÂNCIA, só a ordem das ruas.

   Aqui só as peças PURAS:
     · montar: de cada viagem, o CAMINHO (as ruas na ordem: "A → B → A"), as TROCAS de rua e as VOLTAS (entrou de novo numa rua
       em que já tinha passado naquela viagem — o vai e volta); e a soma: as PASSAGENS de uma rua pra outra (a matriz de → pra),
       os caminhos mais feitos, as ruas (as visitas, onde as viagens começam e terminam), por pessoa e viagem por viagem.
       O filtro: uma pessoa (vale pra tudo, o mapa também) e um lugar — uma rua ou uma passagem (vale pros números e pras
       tabelas: as viagens que passaram ali; o mapa continua inteiro);
     · o MAPA DAS PASSAGENS: a matriz das ruas da planta — a linha é de onde saiu, a coluna pra onde foi, a cor o quanto;
     · os números, a frase do que mais se repete, as notas (o que faltou é DITO), as tabelas (a peça é a do relatório de estoque
       — relatorio-estoque-galpao › tabelaDe) e a planilha.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var SAI = NODE ? require('./relatorio-saidas-galpao') : raiz.RelatorioSaidas;
  var esc = EST.esc, milhar = EST.milhar;
  var SETA = ' → ', SEM_NOME = '(sem nome)';

  var ruaDoPredio = function (predio) { return String(predio || '').split('-')[0]; };
  var chavePassagem = function (de, para) { return de + '>' + para; };

  /* UMA VIAGEM em ruas: as visitas (bipes seguidos na mesma rua = uma visita), as trocas (de uma rua pra outra), as voltas (a
     visita a uma rua em que ela já tinha passado nesta viagem) e os prédios diferentes */
  function percurso(paradas) {
    var visitas = [], vistas = {}, predios = {}, nPredios = 0, voltas = 0;
    (Array.isArray(paradas) ? paradas : []).forEach(function (p) {
      if (!Array.isArray(p) || !p[0]) return;
      var rua = ruaDoPredio(p[0]), ult = visitas[visitas.length - 1], b = Number(p[1]) || 0, u = Number(p[2]) || 0;
      if (!predios[p[0]]) { predios[p[0]] = 1; nPredios++; }
      if (ult && ult.rua === rua) { ult.bipes += b; ult.unidades += u; return; }
      visitas.push({ rua: rua, bipes: b, unidades: u, volta: !!vistas[rua] });
      if (vistas[rua]) voltas++;
      vistas[rua] = 1;
    });
    return { visitas: visitas, ruas: Object.keys(vistas).length, predios: nPredios, quais: Object.keys(predios), trocas: Math.max(0, visitas.length - 1), voltas: voltas,
      caminho: visitas.map(function (x) { return x.rua; }).join(SETA) };
  }

  /* O RELATÓRIO. `ruas`: a planta (a ordem das ruas); `resp`: a resposta da rota (null/sem as viagens = não chegou: NÃO SE SABE →
     null); `opc.casa`: { id, nome } da empresa da tela (a viagem sem carimbo é dela); `opc.quem`: o nome de uma pessoa (null/
     undefined = todas; '' é a pessoa sem nome); `opc.onde`: { rua } | { passagem: 'A>B' } | null
     → { filtro: { quem, onde }, pessoasDoPeriodo: [{ quem, nome, viagens }] (todas, pra escolher), ordemRuas: ['A', …] (as da planta
         e, no fim, as que só aparecem nas viagens), foraDaPlanta: ['ZZ'], matriz: { 'A>B': vezes } e max (da pessoa escolhida, sem o
         filtro do lugar), noPredio: { 'A-01': viagens } e maxPredio (13/12: em quantas viagens da pessoa escolhida cada prédio foi
         parada — o desenho acende onde ela parou, mesmo sem trocar de rua), total, passagens, caminhos, ruas, pessoas, viagens } */
  function montar(ruas, resp, opc) {
    if (!resp || !Array.isArray(resp.viagens)) return null;
    var o = opc || {}, casa = o.casa || null, naPlanta = {}, ordemRuas = [];
    (ruas || []).forEach(function (r) { if (r && r.rua && !naPlanta[r.rua]) { naPlanta[r.rua] = 1; ordemRuas.push(r.rua); } });
    var todas = resp.viagens.filter(function (v) { return v && Array.isArray(v.paradas) && v.paradas.length; }).map(function (v, i) {
      var p = percurso(v.paradas), dona = EST.donaDe(v, casa), ti = Date.parse(String(v.inicio || '')), tf = Date.parse(String(v.fim || ''));
      var quem = String(v.quem == null ? '' : v.quem);
      return { n: i, quem: quem, nome: quem || SEM_NOME, lista: String(v.lista || ''), inicio: String(v.inicio || ''), fim: String(v.fim || ''),
        minutos: isFinite(ti) && isFinite(tf) && tf >= ti ? Math.round((tf - ti) / 60000) : 0, bipes: Number(v.bipes) || 0, unidades: Number(v.unidades) || 0,
        visitas: p.visitas, ruas: p.ruas, predios: p.predios, quais: p.quais, trocas: p.trocas, voltas: p.voltas, caminho: p.caminho, empresa: dona.id, empresa_nome: dona.nome };
    });
    /* as pessoas do período (pra escolher): a que mais viajou primeiro */
    var porNome = {}, pessoasDoPeriodo = [];
    todas.forEach(function (v) { var x = porNome['=' + v.quem]; if (!x) { x = porNome['=' + v.quem] = { quem: v.quem, nome: v.nome, viagens: 0 }; pessoasDoPeriodo.push(x); } x.viagens++; });
    pessoasDoPeriodo.sort(function (a, b) { return b.viagens - a.viagens || a.nome.localeCompare(b.nome, 'pt', { numeric: true }); });
    /* a pessoa escolhida (só a que existe no período; senão, todas) */
    var quem = typeof o.quem === 'string' && porNome['=' + o.quem] ? o.quem : null;
    var daPessoa = quem === null ? todas : todas.filter(function (v) { return v.quem === quem; });
    /* o MAPA: as passagens de todas as viagens da pessoa escolhida (o filtro do lugar não mexe nele) — e (13/12) os prédios onde elas
       pararam: o dono, com o print do Lucas: "Pq no lucas nao tem mostrando o caminho?" / "Fala 3 viagens mas só mostra 1 caminho" — a
       viagem que fica numa rua só não tem seta (a seta é a troca de rua); o prédio aceso mostra por onde ela andou */
    var matriz = {}, max = 0, extras = {}, noPredio = {}, maxPredio = 0;
    daPessoa.forEach(function (v) {
      v.quais.forEach(function (c) { noPredio[c] = (noPredio[c] || 0) + 1; if (noPredio[c] > maxPredio) maxPredio = noPredio[c]; });
      v.visitas.forEach(function (x, i) {
        if (!naPlanta[x.rua]) extras[x.rua] = 1;
        if (!i) return;
        var k = chavePassagem(v.visitas[i - 1].rua, x.rua);
        matriz[k] = (matriz[k] || 0) + 1;
        if (matriz[k] > max) max = matriz[k];
      });
    });
    var foraDaPlanta = Object.keys(extras).sort();
    ordemRuas = ordemRuas.concat(foraDaPlanta);
    var lugarDaRua = {};
    ordemRuas.forEach(function (r, i) { lugarDaRua[r] = i; });
    /* o lugar escolhido: as viagens que passaram naquela rua, ou que fizeram aquela passagem */
    var onde = o.onde && typeof o.onde.passagem === 'string' && /^[^>]+>[^>]+$/.test(o.onde.passagem) ? { passagem: o.onde.passagem } : o.onde && o.onde.rua ? { rua: String(o.onde.rua) } : null;
    var fezPassagem = function (v, k) { return v.visitas.some(function (x, i) { return i > 0 && chavePassagem(v.visitas[i - 1].rua, x.rua) === k; }); };
    var dentro = !onde ? daPessoa : daPessoa.filter(function (v) { return onde.passagem ? fezPassagem(v, onde.passagem) : v.visitas.some(function (x) { return x.rua === onde.rua; }); });

    var total = { viagens: dentro.length, bipes: 0, unidades: 0, trocas: 0, voltas: 0, comVolta: 0, ruas: 0, minutos: 0, semLista: 0, pessoas: 0 };
    var passagens = {}, caminhos = {}, porRua = {}, porPessoa = {}, nPassagens = 0;
    var umaRua = function (rua) { return porRua[rua] || (porRua[rua] = { rua: rua, visitas: 0, viagens: 0, bipes: 0, unidades: 0, comeca: 0, termina: 0, fora: !naPlanta[rua] }); };
    dentro.forEach(function (v) {
      total.bipes += v.bipes; total.unidades += v.unidades; total.trocas += v.trocas; total.voltas += v.voltas; total.ruas += v.ruas; total.minutos += v.minutos;
      if (v.voltas) total.comVolta++;
      if (!v.lista) total.semLista++;
      var jaNaViagem = {}, passou = {};
      v.visitas.forEach(function (x, i) {
        var r = umaRua(x.rua);
        r.visitas++; r.bipes += x.bipes; r.unidades += x.unidades;
        if (!jaNaViagem[x.rua]) { jaNaViagem[x.rua] = 1; r.viagens++; }
        if (!i) r.comeca++;
        if (i === v.visitas.length - 1) r.termina++;
        if (!i) return;
        var de = v.visitas[i - 1].rua, k = chavePassagem(de, x.rua), p = passagens[k] || (passagens[k] = { chave: k, de: de, para: x.rua, vezes: 0, viagens: 0, volta: 0 });
        p.vezes++; nPassagens++;
        if (x.volta) p.volta++;
        if (!passou[k]) { passou[k] = 1; p.viagens++; }
      });
      var c = caminhos[v.caminho] || (caminhos[v.caminho] = { caminho: v.caminho, viagens: 0, bipes: 0, unidades: 0, ruas: v.ruas, trocas: v.trocas, voltas: v.voltas });
      c.viagens++; c.bipes += v.bipes; c.unidades += v.unidades;
      var g = porPessoa['=' + v.quem] || (porPessoa['=' + v.quem] = { quem: v.quem, nome: v.nome, viagens: 0, bipes: 0, unidades: 0, trocas: 0, voltas: 0, comVolta: 0, minutos: 0, ruas: 0, ultima: '', _r: {} });
      g.viagens++; g.bipes += v.bipes; g.unidades += v.unidades; g.trocas += v.trocas; g.voltas += v.voltas; g.minutos += v.minutos;
      if (v.voltas) g.comVolta++;
      if (v.fim > g.ultima) g.ultima = v.fim;
      v.visitas.forEach(function (x) { if (!g._r[x.rua]) { g._r[x.rua] = 1; g.ruas++; } });
    });
    var lista = function (mapa) { return Object.keys(mapa).map(function (k) { return mapa[k]; }); };
    var pelaPlanta = function (a, b) { return (lugarDaRua[a] === undefined ? 1e9 : lugarDaRua[a]) - (lugarDaRua[b] === undefined ? 1e9 : lugarDaRua[b]) || (a < b ? -1 : a > b ? 1 : 0); };
    var lp = lista(passagens), lc = lista(caminhos), lr = lista(porRua), lg = lista(porPessoa);
    lp.forEach(function (p) { p.parte = nPassagens ? p.vezes / nPassagens : 0; });
    lc.forEach(function (c) { c.parte = total.viagens ? c.viagens / total.viagens : 0; });
    lg.forEach(function (g) { delete g._r; });
    total.pessoas = lg.length;
    lp.sort(function (a, b) { return b.vezes - a.vezes || b.viagens - a.viagens || pelaPlanta(a.de, b.de) || pelaPlanta(a.para, b.para); });
    lc.sort(function (a, b) { return b.viagens - a.viagens || b.bipes - a.bipes || (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0); });
    lr.sort(function (a, b) { return b.visitas - a.visitas || b.bipes - a.bipes || pelaPlanta(a.rua, b.rua); });
    lg.sort(function (a, b) { return b.viagens - a.viagens || b.bipes - a.bipes || a.nome.localeCompare(b.nome, 'pt', { numeric: true }); });
    var lv = dentro.slice().sort(function (a, b) { return (a.inicio < b.inicio ? 1 : a.inicio > b.inicio ? -1 : 0) || a.n - b.n; });
    return { filtro: { quem: quem, onde: onde }, pessoasDoPeriodo: pessoasDoPeriodo, ordemRuas: ordemRuas, foraDaPlanta: foraDaPlanta, matriz: matriz, max: max, noPredio: noPredio, maxPredio: maxPredio, total: total,
      nPassagens: nPassagens, passagens: lp, caminhos: lc, ruas: lr, pessoas: lg, viagens: lv };
  }

  /* ── os textos ── */
  var viagensTexto = function (n) { return milhar(n) + (n === 1 ? ' viagem' : ' viagens'); };
  var vezesTexto = function (n) { return milhar(n) + (n === 1 ? ' vez' : ' vezes'); };
  var umaCasa = function (x) { return (Math.round(x * 10) / 10).toLocaleString('pt-BR'); };
  /* 95 → "1 h 35"; 32 → "32 min"; 0 → "menos de 1 min" */
  function tempoTexto(min) {
    var m = Math.max(0, Math.round(Number(min) || 0));
    if (m < 1) return 'menos de 1 min';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  }
  /* "13/12 08:10 – 08:42" (a hora de Brasília; outro dia no fim: "13/12 23:50 – 14/12 00:10") */
  function quandoTexto(v, comAno) {
    var a = SAI.quandoCurto(v.inicio, comAno), b = SAI.quandoCurto(v.fim, comAno);
    if (!a) return '';
    if (!b || b === a) return a;
    var da = a.slice(0, a.lastIndexOf(' ')), db = b.slice(0, b.lastIndexOf(' '));
    return a + ' – ' + (da === db ? b.slice(b.lastIndexOf(' ') + 1) : b);
  }
  /* o período em palavras: "hoje (13/12)", "os últimos 7 dias (07/12 a 13/12)", "desde o começo" (sem o dia do começo: ele não vem) */
  function periodoTexto(resp) {
    if (!resp) return '';
    var de = SAI.diaBrasilia(resp.desde), ate = SAI.diaBrasilia(resp.ate), ano = !!de && !!ate && de.slice(0, 4) !== ate.slice(0, 4);
    var faixa = de && ate ? ' (' + (de === ate ? SAI.diaRotulo(de, false) : SAI.diaRotulo(de, ano) + ' a ' + SAI.diaRotulo(ate, ano)) + ')' : '';
    return (resp.dias === 1 ? 'hoje' : resp.dias ? 'os últimos ' + resp.dias + ' dias' : 'desde o começo') + faixa;
  }
  /* o que o filtro diz: "Adriano", "Rua D", "Rua A → Rua B", "Adriano · Rua D" | '' */
  function ondeTexto(onde) {
    if (!onde) return '';
    if (onde.passagem) { var p = onde.passagem.split('>'); return 'Rua ' + p[0] + SETA + 'Rua ' + p[1]; }
    return onde.rua ? 'Rua ' + onde.rua : '';
  }
  function filtroTexto(f) {
    if (!f) return '';
    return [f.quem === null || f.quem === undefined ? '' : (f.quem || SEM_NOME), ondeTexto(f.onde)].filter(Boolean).join(' · ');
  }

  /* ══════════════════════════════════════ A TELA (as peças em texto: a página só põe no lugar) ══════════════════════════════════════ */
  /* quem: "todos" e uma tecla por pessoa do período (com quantas viagens) — o valor é 'p:' + o nome (a pessoa sem nome é 'p:') */
  function pessoasHtml(rel) {
    if (!rel || rel.pessoasDoPeriodo.length < 2) return '';
    var q = rel.filtro.quem;
    return '<span class="rl-por" aria-hidden="true">quem</span><button type="button" data-pessoa="todos" aria-pressed="' + (q === null) + '">todos</button>' + rel.pessoasDoPeriodo.map(function (p) {
      return '<button type="button" data-pessoa="' + esc('p:' + p.quem) + '" aria-pressed="' + (q === p.quem) + '" title="' + esc(p.nome + ': ' + viagensTexto(p.viagens)) + '">' + esc(p.nome) + ' <small>' + esc(milhar(p.viagens)) + '</small></button>';
    }).join('');
  }
  /* O MAPA DAS PASSAGENS: a matriz das ruas — a LINHA é de onde a pessoa saiu, a COLUNA pra onde foi; a casa leva quantas vezes
     (no tom do quanto: o mais forte é a passagem mais feita). O toque na casa filtra as viagens que fizeram aquela passagem; o
     toque na letra da linha, as que passaram naquela rua. A rua com ela mesma não existe (bipes seguidos na mesma rua são uma
     visita só) */
  function matrizHtml(rel) {
    if (!rel || !rel.ordemRuas.length) return '';
    var rs = rel.ordemRuas, onde = rel.filtro.onde || {};
    var h = '<div class="mz" role="table" aria-label="Passagens de uma rua pra outra: a linha é de onde saiu, a coluna pra onde foi" style="--n:' + rs.length + '">';
    h += '<div class="mz-l" role="row"><i class="mz-c" aria-hidden="true">↘</i>' + rs.map(function (r) { return '<b role="columnheader">' + esc(r) + '</b>'; }).join('') + '</div>';
    rs.forEach(function (de) {
      h += '<div class="mz-l" role="row"><button type="button" class="cl-letra" role="rowheader" data-onde-rua="' + esc(de) + '" aria-pressed="' + (onde.rua === de) + '" title="' + esc(tituloRua(de)) + '">' + esc(de) + '</button>' +
        rs.map(function (para) {
          if (para === de) return '<i class="mz-x" role="cell"></i>';
          var k = chavePassagem(de, para), v = rel.matriz[k] || 0;
          if (!v) return '<i class="mz-0" role="cell"></i>';
          return '<button type="button" role="cell" class="cl-p q' + SAI.tomDe(v, rel.max) + '" data-onde-passagem="' + esc(k) + '" aria-pressed="' + (onde.passagem === k) + '" title="' + esc(tituloPassagem(de, para, v)) + '">' + esc(SAI.curto(v)) + '</button>';
        }).join('') + '</div>';
    });
    return h + '</div>';
  }
  /* (13/12) O CAMINHO DESENHADO NA PLANTA do galpão — o que relatorio-planta-galpao › botoesHtml pinta: as SETAS de uma rua pra outra
     (o mesmo número, tom e título das casas do quadro), o nome de cada rua (o toque: as viagens que passaram nela) e os prédios,
     sem tom (o toque num prédio é o toque na rua dele; os da rua escolhida ficam acesos).
     Quais setas: sem lugar escolhido, as MAX_SETAS mais feitas (todas juntas viram um novelo — o quadro e a tabela têm todas); com
     uma RUA escolhida, todas as dela (as que chegam e as que saem); a PASSAGEM escolhida entra sempre, marcada. `noDesenho`: as ruas
     que o desenho tem — a seta de/pra uma rua que não está nele não dá pra desenhar: é contada e DITA (legendaPlanta) */
  var MAX_SETAS = 12, LEGENDA_QUADRO = 'a linha é de onde saiu · a coluna, pra onde foi';
  function tituloRua(rua) { return 'Rua ' + rua + ': as viagens que passaram nela'; }
  function tituloPassagem(de, para, vezes) { return 'Rua ' + de + SETA + 'Rua ' + para + ': ' + vezesTexto(vezes); }
  function pintaPlanta(ruas, rel, noDesenho) {
    if (!rel) return null;
    var onde = rel.filtro.onde || {}, tem = {}, temRua = {}, desenhada = {}, lugar = {};
    (ruas || []).forEach(function (r) { temRua[r.rua] = 1; r.impar.concat(r.par).forEach(function (p) { tem[p.codigo] = 1; }); });
    (noDesenho || []).forEach(function (r) { desenhada[r] = 1; });
    rel.ordemRuas.forEach(function (r, i) { lugar[r] = i; });
    var todas = Object.keys(rel.matriz).map(function (k) { var p = k.split('>'); return { chave: k, de: p[0], para: p[1], vezes: rel.matriz[k] }; });
    todas.sort(function (a, b) { return b.vezes - a.vezes || lugar[a.de] - lugar[b.de] || lugar[a.para] - lugar[b.para]; });
    var cabem = todas.filter(function (s) { return desenhada[s.de] && desenhada[s.para]; });
    var escolhidas = onde.rua ? cabem.filter(function (s) { return s.de === onde.rua || s.para === onde.rua; }) : cabem.slice(0, MAX_SETAS);
    if (onde.passagem && !escolhidas.some(function (s) { return s.chave === onde.passagem; })) escolhidas = escolhidas.concat(cabem.filter(function (s) { return s.chave === onde.passagem; }));
    return { classe: 'caminho', atributoPredio: 'data-onde-rua', valorPredio: ruaDoPredio, atributoRua: 'data-onde-rua', atributoSeta: 'data-onde-passagem',
      /* (13/12) o prédio no tom de em quantas viagens ele foi parada (o verde: o laranja é das setas); o número fica pras setas */
      predio: function (codigo) {
        var rua = ruaDoPredio(codigo), n = rel.noPredio[codigo] || 0;
        return tem[codigo] ? { tom: SAI.tomDe(n, rel.maxPredio), valor: '', titulo: codigo + ': ' + (n ? viagensTexto(n) + (n === 1 ? ' parou aqui' : ' pararam aqui') : 'nenhuma viagem parou aqui') + ' — ' + tituloRua(rua), marcado: onde.rua === rua } : null;
      },
      rua: function (rua) { return temRua[rua] ? { titulo: tituloRua(rua), marcado: onde.rua === rua } : null; },
      setas: escolhidas.map(function (s) { return { de: s.de, para: s.para, chave: s.chave, tom: SAI.tomDe(s.vezes, rel.max), peso: s.vezes / rel.max, valor: SAI.curto(s.vezes), titulo: tituloPassagem(s.de, s.para, s.vezes), marcado: onde.passagem === s.chave }; }),
      resumo: { desenhadas: escolhidas.length, feitas: todas.length, foraDoDesenho: todas.length - cabem.length, rua: onde.rua ? String(onde.rua) : '',
        paradas: Object.keys(rel.noPredio).filter(function (c) { return tem[c]; }).length } };
  }
  /* a legenda do desenho: o que as setas são, QUAIS estão desenhadas (as mais feitas de quantas; as de uma rua) e o que ficou de fora */
  function legendaPlanta(pinta) {
    var r = pinta && pinta.resumo;
    if (!r) return '';
    var n = r.desenhadas, plural = function (k) { return k === 1 ? ' passagem' : ' passagens'; }, l = ['a seta vai de uma rua pra outra'];
    if (r.rua) l.push(n ? 'aqui: ' + (n === 1 ? 'a' : 'as ' + milhar(n)) + plural(n) + ' da Rua ' + r.rua + (n === 1 ? '' : ' (chegando e saindo)') : 'a Rua ' + r.rua + ' não tem passagem neste período');
    else if (!r.feitas) l.push(r.paradas ? 'nenhuma troca de rua neste período' : 'nenhuma passagem neste período');
    else if (n < r.feitas - r.foraDoDesenho) l.push('aqui: as ' + milhar(n) + ' mais feitas, de ' + milhar(r.feitas) + ' — toque numa rua pra ver todas as dela');
    if (r.foraDoDesenho) l.push(milhar(r.foraDoDesenho) + plural(r.foraDoDesenho) + ' de rua que não está no desenho: só no quadro e na tabela');
    if (r.paradas) l.push('o prédio verde é onde pararam (mais forte, mais viagens)');
    return l.join(' · ');
  }
  /* os números do alto */
  function numerosHtml(rel) {
    if (!rel) return '';
    var t = rel.total, n = EST.numero;
    return n('Viagens', milhar(t.viagens), [t.pessoas > 1 ? milhar(t.pessoas) + ' pessoas' : '', t.semLista ? milhar(t.semLista) + ' sem lista' : ''].filter(Boolean).join(' · ')) +
      n('Bipes', milhar(t.bipes), t.viagens ? 'média de ' + umaCasa(t.bipes / t.viagens) + ' por viagem' : '') +
      n('Unidades', milhar(t.unidades), '') +
      n('Ruas por viagem', t.viagens ? umaCasa(t.ruas / t.viagens) : '0', '') +
      n('Trocas de rua', milhar(t.trocas), t.viagens ? 'média de ' + umaCasa(t.trocas / t.viagens) + ' por viagem' : '') +
      n('Voltas', milhar(t.voltas), t.comVolta ? 'em ' + viagensTexto(t.comVolta) + ' (' + SAI.pctTexto(t.comVolta / t.viagens) + ')' : '');
  }
  /* o que mais se repete, numa frase por linha: o caminho mais feito (só quando se repetiu), a passagem mais feita e o vai e volta */
  function fraseTexto(rel) {
    if (!rel || !rel.total.viagens) return '';
    var l = [], c = rel.caminhos[0], p = rel.passagens[0], t = rel.total;
    if (c && c.viagens > 1) l.push('O caminho mais feito: ' + c.caminho + ' (' + viagensTexto(c.viagens) + ')');
    if (p) l.push('A passagem mais feita: Rua ' + p.de + SETA + 'Rua ' + p.para + ' (' + vezesTexto(p.vezes) + ')');
    if (t.comVolta) l.push('Voltaram a uma rua em que já tinham passado: ' + milhar(t.comVolta) + ' de ' + viagensTexto(t.viagens) + ' (' + SAI.pctTexto(t.comVolta / t.viagens) + ')');
    return l.join('\n');
  }
  /* as notas: o que FALTOU é dito */
  function notasHtml(rel, resp) {
    if (!rel || !resp) return '';
    var h = '', nota = function (cls, forte, texto) { h += '<div class="rl-nota' + (cls ? ' ' + cls : '') + '"><b>' + esc(forte) + '</b> — ' + esc(texto) + '</div>'; };
    if (resp.vizinha && resp.vizinha.erro) nota('fora', '⚠️ Sem as viagens da ' + (resp.vizinha.nome || 'outra empresa do galpão'), 'o histórico dela não carregou: os números são só os daqui.');
    if (resp.completo === false) nota('fora', '⚠️ Período incompleto', 'o histórico é maior do que o relatório lê de uma vez' + (resp.lido_desde ? ': os bipes de antes de ' + SAI.quandoCurto(resp.lido_desde) + ' podem estar faltando.' : '.'));
    if (Number(resp.ignoradas) > 0) nota('fora', '⚠️ Fora do caminho', milhar(resp.ignoradas) + (Number(resp.ignoradas) === 1 ? ' linha do histórico sem posição que se leia, sem data ou sem quantidade.' : ' linhas do histórico sem posição que se leia, sem data ou sem quantidade.'));
    if (rel.foraDaPlanta.length) nota('', '📍 Fora da planta', (rel.foraDaPlanta.length === 1 ? 'a rua ' : 'as ruas ') + rel.foraDaPlanta.join(', ') + (rel.foraDaPlanta.length === 1 ? ' não está' : ' não estão') + ' mais na planta: ' +
      (rel.foraDaPlanta.length === 1 ? 'entra' : 'entram') + ' no caminho mesmo assim.');
    return h;
  }
  /* o que é uma viagem e o que o relatório NÃO sabe — dito embaixo da tabela (a pausa é a da resposta: lib/galpao-caminho › PAUSA_MIN) */
  function comoTexto(resp) {
    var min = resp && Number(resp.pausa_min) > 0 ? Number(resp.pausa_min) : null;
    return 'Uma viagem são os bipes seguidos da mesma pessoa na mesma lista' + (min ? ' (mais de ' + min + ' minutos parada, começa outra)' : '') +
      '. O caminho é a ordem das ruas em que ela bipou — sem distância: o WMS não sabe de onde ela veio antes nem pra onde foi depois, e a planta não tem metro. As separações pelo WMS existem desde 05/12/2026.';
  }
  /* o total em pedaços curtos, pro pé da tela estreita */
  function resumoCurtoHtml(rel) {
    if (!rel) return '';
    return [filtroTexto(rel.filtro) || 'todos', viagensTexto(rel.total.viagens), milhar(rel.total.trocas) + (rel.total.trocas === 1 ? ' troca de rua' : ' trocas de rua')].map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('');
  }

  /* ── as tabelas. As colunas: [título, o campo da ordem, como escrever a célula, a classe (`qd` = coluna de data), o que vai na frente/atrás na
     tela estreita] ── */
  var n1 = function (campo, um, varios) { return function (l) { return ['', l[campo] === 1 ? um : varios]; }; };
  var num = function (titulo, campo, um, varios) { return [titulo, campo, function (l) { return milhar(l[campo]); }, 'num', n1(campo, um, varios)]; };
  var COL_PARTE = ['%', 'parte', function (l) { return SAI.pctTexto(l.parte); }, 'num', ['', ' do total']];
  var TABELAS = {
    passagens: [['De → pra', 'chave', function (l) { return 'Rua ' + l.de + SETA + 'Rua ' + l.para; }, 'nome'], num('Vezes', 'vezes', ' vez', ' vezes'), COL_PARTE, num('Viagens', 'viagens', ' viagem', ' viagens'),
      ['De volta', 'volta', function (l) { return l.volta ? milhar(l.volta) : ''; }, 'num', n1('volta', ' vez de volta a uma rua já passada', ' vezes de volta a uma rua já passada')]],
    caminhos: [['Caminho', 'caminho', function (l) { return l.caminho; }, 'nome'], num('Viagens', 'viagens', ' viagem', ' viagens'), COL_PARTE, num('Ruas', 'ruas', ' rua', ' ruas'),
      num('Trocas', 'trocas', ' troca', ' trocas'), ['Voltas', 'voltas', function (l) { return l.voltas ? milhar(l.voltas) : ''; }, 'num', n1('voltas', ' volta', ' voltas')], num('Bipes', 'bipes', ' bipe', ' bipes')],
    ruas: [['Rua', 'rua', function (l) { return 'Rua ' + l.rua + (l.fora ? ' (fora da planta)' : ''); }, 'nome'], num('Visitas', 'visitas', ' visita', ' visitas'), num('Viagens', 'viagens', ' viagem', ' viagens'), num('Bipes', 'bipes', ' bipe', ' bipes'),
      ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']],
      ['Começam', 'comeca', function (l) { return l.comeca ? milhar(l.comeca) : ''; }, 'num', n1('comeca', ' viagem começa aqui', ' viagens começam aqui')],
      ['Terminam', 'termina', function (l) { return l.termina ? milhar(l.termina) : ''; }, 'num', n1('termina', ' termina aqui', ' terminam aqui')]],
    pessoas: [['Quem', 'nome', function (l) { return l.nome; }, 'nome'], num('Viagens', 'viagens', ' viagem', ' viagens'), num('Bipes', 'bipes', ' bipe', ' bipes'), ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']],
      num('Ruas', 'ruas', ' rua', ' ruas'), num('Trocas', 'trocas', ' troca de rua', ' trocas de rua'),
      ['Voltas', 'voltas', function (l) { return l.voltas ? milhar(l.voltas) : ''; }, 'num', n1('voltas', ' volta', ' voltas')],
      ['Em viagem', 'minutos', function (l) { return tempoTexto(l.minutos); }, 'num', ['', ' em viagem']], ['Última', 'ultima', function (l) { return SAI.quandoCurto(l.ultima); }, 'num qd', ['última ', '']]],
    viagens: [['Quando', 'inicio', function (l) { return quandoTexto(l); }, 'nome qd'], ['Quem', 'nome', function (l) { return l.nome; }, 'emp'], ['Empresa', 'empresa_nome', function (l) { return l.empresa_nome || ''; }, 'emp'],
      ['Caminho', 'caminho', function (l) { return l.caminho; }, 'onde', ['🚶 ', '']], num('Bipes', 'bipes', ' bipe', ' bipes'), ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']],
      num('Trocas', 'trocas', ' troca', ' trocas'), ['Voltas', 'voltas', function (l) { return l.voltas ? milhar(l.voltas) : ''; }, 'num', n1('voltas', ' volta', ' voltas')],
      ['Tempo', 'minutos', function (l) { return tempoTexto(l.minutos); }, 'num', ['', '']]],
  };
  var NOMES_QUEBRA = { passagens: 'Por passagem', caminhos: 'Por caminho', ruas: 'Por rua', pessoas: 'Por pessoa', viagens: 'Viagem por viagem' };
  var NOMES_ABA = { passagens: 'Passagem', caminhos: 'Caminho', ruas: 'Rua', pessoas: 'Pessoa', viagens: 'Viagem' };
  /* as quebras que o relatório tem: com uma pessoa escolhida, "por pessoa" não diz nada (uma linha só) */
  function quebrasDe(rel) {
    if (!rel || !rel.total.viagens) return [];
    return ['passagens', 'caminhos', 'ruas'].concat(rel.filtro.quem === null ? ['pessoas'] : [], ['viagens']).filter(function (q) { return q !== 'passagens' || rel.passagens.length; });
  }
  function quebrasHtml(rel, atual) {
    var l = quebrasDe(rel);
    return (l.length ? '<span class="rl-por" aria-hidden="true">por</span>' : '') + l.map(function (q) {
      return '<button type="button" role="tab" data-quebra="' + q + '" aria-selected="' + (q === atual) + '" aria-label="' + esc(NOMES_QUEBRA[q]) + '">' + esc(NOMES_ABA[q]) + ' <small>' + esc(milhar((rel[q] || []).length)) + '</small></button>';
    }).join('');
  }
  /* `ordem` null = como veio do montar (o que mais se repete primeiro; as viagens, a mais nova primeiro) */
  function tabelaHtml(rel, quebra, ordem, limite) {
    var cols = TABELAS[quebra];
    if (!cols) return { html: '', total: 0, mostradas: 0, linhas: [] };
    return EST.tabelaDe(cols, rel ? (rel[quebra] || []) : [], ordem, limite, { quebra: quebra,
      atributos: quebra === 'viagens' || quebra === 'caminhos' ? function (l) { return l.voltas ? ' data-volta="1"' : ''; } : null });
  }
  function ordensHtml(quebra, ordem) { return EST.ordensDe(TABELAS[quebra] || [], ordem, quebra === 'viagens' ? 'a mais nova primeiro' : 'o que mais se repete primeiro'); }
  function proximaOrdem(quebra, ordem, coluna) { return EST.proximaOrdemDe(TABELAS[quebra] || [], ordem, coluna); }

  /* ── a planilha (.csv) da quebra aberta ── */
  var pctNum = function (l) { return Math.round(l.parte * 10000) / 100; };
  var COLUNAS = {
    passagens: [['Da rua', 'de'], ['Pra rua', 'para'], ['Vezes', 'vezes'], ['% das passagens', pctNum], ['Viagens', 'viagens'], ['De volta a uma rua já passada', 'volta']],
    caminhos: [['Caminho', 'caminho'], ['Viagens', 'viagens'], ['% das viagens', pctNum], ['Ruas', 'ruas'], ['Trocas de rua', 'trocas'], ['Voltas', 'voltas'], ['Bipes', 'bipes'], ['Unidades', 'unidades']],
    ruas: [['Rua', 'rua'], ['Visitas', 'visitas'], ['Viagens', 'viagens'], ['Bipes', 'bipes'], ['Unidades', 'unidades'], ['Viagens que começam aqui', 'comeca'], ['Viagens que terminam aqui', 'termina']],
    pessoas: [['Quem', 'nome'], ['Viagens', 'viagens'], ['Bipes', 'bipes'], ['Unidades', 'unidades'], ['Ruas', 'ruas'], ['Trocas de rua', 'trocas'], ['Voltas', 'voltas'], ['Viagens com volta', 'comVolta'], ['Minutos em viagem', 'minutos'],
      ['Última', function (l) { return SAI.quandoCurto(l.ultima); }]],
    viagens: [['Começo', function (l) { return SAI.quandoCurto(l.inicio); }], ['Fim', function (l) { return SAI.quandoCurto(l.fim); }], ['Quem', 'nome'], ['Empresa', 'empresa_nome'], ['Lista', 'lista'], ['Caminho', 'caminho'], ['Ruas', 'ruas'],
      ['Prédios', 'predios'], ['Bipes', 'bipes'], ['Unidades', 'unidades'], ['Trocas de rua', 'trocas'], ['Voltas', 'voltas'], ['Minutos', 'minutos']],
  };
  function csv(quebra, linhas) {
    var cols = COLUNAS[quebra];
    if (!cols) return '';
    var ler = function (l, c) { return typeof c === 'function' ? c(l) : l[c]; };
    return [cols.map(function (c) { return EST.celula(c[0]); }).join(';')].concat((linhas || []).map(function (l) {
      return cols.map(function (c) { return EST.celula(ler(l, c[1])); }).join(';');
    })).join('\r\n') + '\r\n';
  }
  /* "caminho-7-dias-adriano-rua-d-por-passagem-2026-12-13.csv" */
  function nomeDaPlanilha(resp, rel, quebra, dia) {
    return EST.nomeDeArquivo(['caminho', resp && resp.dias === 1 ? 'hoje' : resp && resp.dias ? resp.dias + ' dias' : 'tudo', rel ? filtroTexto(rel.filtro) : '', NOMES_QUEBRA[quebra] || quebra, String(dia || '').slice(0, 10)]);
  }

  var api = { montar: montar, percurso: percurso, periodoTexto: periodoTexto, filtroTexto: filtroTexto, tempoTexto: tempoTexto, quandoTexto: quandoTexto, pessoasHtml: pessoasHtml, matrizHtml: matrizHtml, pintaPlanta: pintaPlanta, legendaPlanta: legendaPlanta, LEGENDA_QUADRO: LEGENDA_QUADRO, MAX_SETAS: MAX_SETAS, numerosHtml: numerosHtml,
    fraseTexto: fraseTexto, notasHtml: notasHtml, comoTexto: comoTexto, resumoCurtoHtml: resumoCurtoHtml, quebrasDe: quebrasDe, quebrasHtml: quebrasHtml, tabelaHtml: tabelaHtml, ordensHtml: ordensHtml, proximaOrdem: proximaOrdem, csv: csv,
    nomeDaPlanilha: nomeDaPlanilha, NOMES_QUEBRA: NOMES_QUEBRA, SEM_NOME: SEM_NOME };
  if (NODE) module.exports = api;
  else raiz.RelatorioCaminho = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
