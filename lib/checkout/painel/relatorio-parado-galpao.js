/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   13/12/2026 — 📊 RELATÓRIOS DO WMS · 10d: O PARADO E O ESPAÇO (roda no NAVEGADOR — a tela injeta este arquivo — e no Node, nos
   testes). O dono: "Tem parte de relatório? … pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de
   relatórios." (O plano está em docs/NORTE-WMS.md, passo 10 — este é o último pedaço dele.)

   Junta o que o galpão TEM (o estoque contado — GET <prefixo>/localizacao-tudo, indexado por inventario-galpao › indexar) com o
   que SAIU pela separação do WMS (GET <prefixo>/galpao-relatorios-saidas: `tudo` = desde o começo; `janela` = os últimos 30
   dias) e com a planta (GET <prefixo>/enderecos-planta). Só as peças PURAS; saem quatro olhares:
     · 🧊 PARADO — o produto com estoque e SEM SAÍDA há N dias ou mais (7, 15, 30, 60, 90): quantas peças, em quantas posições,
       quanto custa o que está parado (só admin: a tela inteira é dele) e desde quando não sai;
     · 🧩 ESPALHADO — o produto em 3 posições ou mais: onde, e qual é a menor (a entrada do "juntar" do passo 8b);
     · ⏳ COBERTURA — do que saiu na janela, pra quantos dias o estoque ainda dá no ritmo dela (o que está acabando primeiro);
     · 🟩 LIVRE — as posições da planta sem estoque: por prédio, por rua e uma a uma.
   O QUE NÃO SE SABE NÃO VIRA NÚMERO:
     · as saídas só existem desde 05/12/2026 (lib/galpao-saidas) — ou desde `lido_desde`, quando o histórico não foi lido inteiro.
       "Sem saída há 30 dias" só dá pra dizer quando o registro TEM 30 dias: a tecla do prazo que o registro não alcança fica
       apagada, e o produto que nunca saiu diz "15+ dias" e "nenhuma registrada" (ao menos isso; não se sabe de antes);
     · o produto sem custo (ou a tabela do Bling que não leu) fica fora da soma do custo parado — e é CONTADO ao lado dela;
     · a ÁREA DE DEFEITO fica de fora (não é estoque de venda: não sai pela separação, e posição dela não é espaço livre) — e é dita;
     · (14/12, revisão do Codex — R20 no docs/NORTE-2026-12.md) a EMPRESA cujas saídas não vieram (a vizinha fora do ar: a resposta
       traz `vizinha.erro`): com "as duas", o produto dela era classificado como se nunca tivesse saído — 3 peças com 10 saídas
       ontem viravam "paradas há 9 dias" (e "nunca saiu" na planilha); faltando só a janela, o "Acabando" dava zero. Agora o
       produto dela fica SEM PROVA: fora do parado (falta o histórico desde o começo) ou da cobertura (falta a janela), e as somas
       que ele mudaria — os números do parado, o "Acabando", as peças paradas do prédio e da rua — ficam "—", com o porquê.
     · (25/12, auditoria do Codex) A LEITURA É DE CADA EMPRESA (`leituras` — relatorio-saidas-galpao › leituraDe). A025: o corte do
       histórico da GOOD encurtava os dias da conta da Girassol (24 dias de estoque viravam 6,4): a quantidade e os dias da cobertura
       são os da mesma empresa. A033: a empresa que a resposta nem consultou virava "nunca saiu" — não consultada é sem prova; e a
       saída que a janela mostra vale como última saída. A026: "acabando" compara estoque × dias com 7 × saídas, sem arredondar antes.
       A027: "hoje" é o dia em que as saídas foram LIDAS, não o do relógio da tela (a meia-noite mudava a conta com o mesmo dado).
     · (01/01/2027, auditoria do GPT — GW09) A LINHA INCOMPLETA DO HISTÓRICO (`incompletas` — lib/galpao-saidas). A que diz o produto é
       saída dele: conta na última saída (e, com a quantidade, na cobertura) — só a posição não se sabe. Sem a data, o produto sai do
       parado e da cobertura (não se sabe há quantos dias); sem a quantidade, fica sem cobertura. A que não diz nem o produto pode ser de qualquer um
       daquela empresa: o "nunca saiu" dela vira "não se sabe" (`nunca: null`), na tela e na planilha.
   Sem conta de reposição: a cobertura é o estoque dividido pela saída por dia da janela — só isso, com a janela dita.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var INV = NODE ? require('./inventario-galpao') : raiz.InventarioGalpao;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var SAI = NODE ? require('./relatorio-saidas-galpao') : raiz.RelatorioSaidas;
  var esc = EST.esc, milhar = EST.milhar;

  var DIA_MS = 86400000;
  var INICIO = '2026-12-05';             /* o 1º dia com saída registrada (os passos 1+2 do WMS — lib/galpao-saidas) */
  var LIMIARES = [7, 15, 30, 60, 90];    /* "sem saída há N dias ou mais" */
  var LIMIAR_PADRAO = 30;
  var MIN_ESPALHADO = 3;                 /* em quantas posições o produto já é "espalhado" */
  var JANELA = 30;                       /* a cobertura olha a saída dos últimos 30 dias (ou do que o registro tem) */
  var ACABANDO = 7;                      /* "acabando": o estoque dá pra 7 dias ou menos */

  /* ── os dias ── */
  var meiaNoite = function (dia) { return Date.parse(dia + 'T00:00:00.000Z'); };
  /* quantos dias de `a` até `b` (dias de Brasília 'AAAA-MM-DD'); o que não é dia → null */
  function diasEntre(a, b) {
    var ta = meiaNoite(String(a || '')), tb = meiaNoite(String(b || ''));
    return isFinite(ta) && isFinite(tb) ? Math.round((tb - ta) / DIA_MS) : null;
  }
  var diaCurto = function (dia) { return String(dia).slice(8, 10) + '/' + String(dia).slice(5, 7); };
  /* desde que dia se sabe das saídas: o começo do registro — ou, com o histórico lido só em parte, de onde a leitura alcança */
  function inicioDe(tudo) {
    var lido = tudo && tudo.completo === false ? SAI.diaBrasilia(tudo.lido_desde) : '';
    return lido && lido > INICIO ? lido : INICIO;
  }
  /* o prazo que vale: o pedido, se o registro alcança; senão o maior que ele alcança | null (o registro ainda não tem nem 7 dias) */
  function limiarDe(pedido, alcance) {
    var cabem = LIMIARES.filter(function (n) { return n <= alcance; });
    if (!cabem.length) return null;
    var p = Number(pedido);
    return cabem.indexOf(p) >= 0 ? p : cabem.filter(function (n) { return n <= LIMIAR_PADRAO; }).pop();   /* (o 7 está sempre: o menor) */
  }

  var chaveDe = function (x) { return String(x.empresa || '') + '|' + String(x.sku || '').toUpperCase(); };
  var ruaDe = function (predio) { return String(predio || '').split('-')[0]; };
  var nivelDe = function (endereco) { return Number(String(endereco || '').split('-')[2]) || 0; };
  var dois = function (n) { return (n < 10 ? '0' : '') + n; };

  /* O RELATÓRIO. `ruas`: a planta; `indice`: o estoque contado (inventario-galpao › indexar); `tudo`: as saídas desde o começo;
     `janela`: as dos últimos JANELA dias (as duas respostas de /galpao-relatorios-saidas); `opc`: { casa, agora (ms), dias (o
     prazo pedido), filtro: { rua } | { predio } | null, faltaEstoque: o nome da empresa do galpão cujo estoque contado não veio | '',
     empresa: o id de UMA empresa do galpão | '' (as duas) — 13/12: o parado, o espalhado e a cobertura só dos produtos dela (e a área
     de defeito só o dela); o LIVRE continua o do galpão (a posição com o estoque da outra não está livre) }
     O QUE NÃO SE SABE (Codex #1291): sem o estoque contado da outra empresa, o que está livre não se sabe — a posição dela pareceria
     livre: `livres`, `livresPredio`, `livresRua` e as contas de ocupado/livre são null; com o histórico das saídas lido só em parte
     (a janela `completo: false`), as quantidades da janela não são todas do mesmo período (uma empresa pode ter sido lida de mais
     longe que a outra): a cobertura é null.
     → null (falta alguma das quatro: NÃO SE SABE) | { hoje, inicio, alcance, limiar, limiares: [{ dias, pode }], filtro,
       parados: [produto…] | null (o registro não alcança prazo nenhum), espalhados, cobertura, livresPredio, livresRua, livres,
       porPredio: { código: { parado (un.), livres, posicoes, ocupadas, soDefeito? } }, porRua, max: { parado, livres }, total: {…}, janela: { dias, de } }
     — porPredio, porRua e max são do galpão TODO (o mapa não muda com o filtro: o filtro é do resultado)
     produto: { sku, nome, empresa, empresa_nome, unidades, posicoes, predios, ruas, onde: [{ endereco, qtd }] (a maior primeiro),
       todas: [{ endereco, qtd }] (as posições do produto no galpão todo, a maior primeiro), menor: { endereco, qtd } (a menor de todas), valor | null, contado, ultima | null, parado (dias sem sair; nunca saiu: os do registro), nunca,
       saiu, porDia | null, cobre | null } — com filtro, `unidades`, `posicoes`, `onde` e `valor` são só os de DENTRO dele
     (`aoTodo`, `posTodo`, `todas` e `menor` dizem o do galpão: o espalhado é o produto inteiro) */
  function montar(ruas, indice, tudo, janela, opc) {
    if (!Array.isArray(ruas) || !indice || !indice.porEnd || !tudo || !Array.isArray(tudo.saidas) || !janela || !Array.isArray(janela.saidas)) return null;
    var o = opc || {}, casa = o.casa || null, agora = isFinite(Number(o.agora)) ? Number(o.agora) : Date.now();
    var hoje = SAI.diaBrasilia(tudo.ate) || SAI.diaBrasilia(new Date(agora).toISOString()), hojeJanela = SAI.diaBrasilia(janela.ate) || hoje;
    /* as empresas deste relatório (a escolhida; ou as que a resposta leu) e desde que dia se sabe das saídas de todas elas: o corte mais novo */
    var ids = o.empresa ? [String(o.empresa)] : Array.isArray(tudo.leituras) ? tudo.leituras.map(function (l) { return l && l.id != null ? String(l.id) : ''; }) : [''];
    var inicio = ids.map(function (id) { return SAI.leituraDe(tudo, id); }).filter(function (l) { return l.ok; }).map(inicioDe).sort().pop() || inicioDe(null), alcance = Math.max(0, diasEntre(inicio, hoje) || 0);
    var limiar = limiarDe(o.dias, alcance);
    /* a planta: os prédios, as posições dela e as que são área de defeito */
    var naPlanta = {}, defeito = {}, ordemPredio = {}, n = 0;
    ruas.forEach(function (r) {
      r.impar.concat(r.par).forEach(function (p) {
        var pos = INV.posicoesDe(p);
        naPlanta[p.codigo] = { p: p, rua: r.rua, posicoes: pos }; ordemPredio[p.codigo] = n++;
        EST.defeitoDoPredio(p, INV.enderecosDoPredio(p, indice)).forEach(function (c) { defeito[c] = 1; });
      });
    });
    var f = o.filtro && (o.filtro.predio ? naPlanta[o.filtro.predio] ? { predio: String(o.filtro.predio) } : null : ruas.some(function (r) { return r.rua === o.filtro.rua; }) ? { rua: String(o.filtro.rua) } : null);
    var dentro = function (endereco) { var pr = INV.predioDe(endereco); return !f || (f.predio ? pr === f.predio : ruaDe(pr) === f.rua); };
    /* as saídas por produto: a última de todas e o que saiu na janela (a linha da resposta que não dá pra ler — sem SKU — não entra) */
    var ultima = {}, saiu = {}, legivel = function (s) { return Boolean(s && s.sku); };
    tudo.saidas.filter(legivel).forEach(function (s) { var k = chaveDe(s); if (SAI.diaBrasilia(s.ultima) && (!ultima[k] || String(s.ultima) > ultima[k])) ultima[k] = String(s.ultima); });
    janela.saidas.filter(legivel).forEach(function (s) {
      var k = chaveDe(s), u = Number(s.unidades);
      if (!(u > 0)) return;
      saiu[k] = (saiu[k] || 0) + u;
      if (SAI.diaBrasilia(s.ultima) && (!ultima[k] || String(s.ultima) > ultima[k])) ultima[k] = String(s.ultima);   /* (A033: saída documentada é saída, em qual das duas respostas ela estiver) */
    });
    /* (GW09) as linhas incompletas que dizem o produto: saiu — em que dia e quantas, o que se souber */
    var meias = {}, comProduto = {}, idDe = function (x) { return String(x.empresa || (casa && casa.id) || ''); }, meia = function (k) { return meias[k] || (meias[k] = { saiu: 0, semDia: false, semQtd: false }); };
    var incompletas = function (r) { return (Array.isArray(r.incompletas) ? r.incompletas : []).filter(legivel); };
    incompletas(tudo).concat(incompletas(janela)).forEach(function (x) {
      var k = chaveDe(x), m = meia(k);
      if (SAI.diaBrasilia(x.ultima) && (!ultima[k] || String(x.ultima) > ultima[k])) ultima[k] = String(x.ultima);
      if (x.sem_dia > 0) m.semDia = true;
    });
    incompletas(janela).forEach(function (x) {
      var m = meia(chaveDe(x));
      if (x.unidades > 0) m.saiu += x.unidades;
      if (x.sem_qtd > 0) m.semQtd = true;
    });
    incompletas(tudo).forEach(function (x) { comProduto[idDe(x)] = (comProduto[idDe(x)] || 0) + x.vezes; });
    /* as linhas da empresa que não dizem nem o produto */
    var semProduto = function (id) { return Math.max(0, lida(id).tudo.ignoradas - (comProduto[id] || 0)); };
    /* a janela: os dias dela são os mesmos pra toda empresa que a leu INTEIRA; a que não leu fica sem ritmo (não encurta a conta das outras) */
    var deJanela = SAI.diaBrasilia(janela.desde), comeco = deJanela && deJanela > INICIO ? deJanela : INICIO;
    var ritmo = ids.some(function (id) { var l = SAI.leituraDe(janela, id); return l.ok && l.completo; });
    /* (14/12, R20) a empresa cujas saídas não vieram: `semTudo` — sem o histórico desde o começo, o parado dela não se sabe;
       `semJanela` — sem a janela, a cobertura dela não se sabe. (A daqui que não leu é erro da rota inteira: nem chega aqui) */
    var lidas = {}, lida = function (id) { var q = String(id || ''); return lidas[q] || (lidas[q] = { tudo: SAI.leituraDe(tudo, q), janela: SAI.leituraDe(janela, q) }); };
    var quais = function (lista, campo) {   /* as empresas dos produtos sem prova (ou sem ritmo) → { id, nome } | null */
      var ja = {}, l = lista.filter(function (r) { if (!r[campo] || ja[r.empresa]) return false; ja[r.empresa] = 1; return true; });
      return l.length ? { id: l[0].empresa, nome: l.map(function (r) { return r.empresa_nome || lida(r.empresa).tudo.nome || r.empresa || 'empresa'; }).join(' e ') } : null;
    };
    var diasJanela = Math.max(1, (diasEntre(comeco, hojeJanela) || 0) + 1);
    /* o estoque por produto (fora a área de defeito) */
    var por = {}, lista = [], emDefeito = { unidades: 0, posicoes: 0 };
    Object.keys(indice.porEnd).sort().forEach(function (c) {
      var itens = indice.porEnd[c] || [];
      if (o.empresa) itens = itens.filter(function (x) { return EST.donaDe(x, casa).id === o.empresa; });   /* (só a escolhida — o livre é contado da planta e do índice inteiro, abaixo) */
      if (defeito[c]) { if (!dentro(c)) return; if (itens.length) emDefeito.posicoes++; itens.forEach(function (x) { emDefeito.unidades += x.qtd; }); return; }
      itens.forEach(function (x) {
        var k = chaveDe(x), r = por[k];
        if (!r) {
          var d = EST.donaDe(x, casa);
          r = por[k] = { chave: k, sku: x.sku, nome: x.nome || '', empresa: d.id, empresa_nome: d.nome, aoTodo: 0, posTodo: 0, unidades: 0, posicoes: 0, onde: [], todas: [], _pr: {}, _ru: {},
            valor: 0, _v: true, contado: '' };
          lista.push(r);
        }
        r.aoTodo += x.qtd; r.posTodo++; r.todas.push({ endereco: c, qtd: x.qtd });
        var pr = INV.predioDe(c);
        r._pr[pr || c] = 1; r._ru[ruaDe(pr) || '?'] = 1;
        if (!dentro(c)) return;
        /* (25/12, Codex A029: com uma rua escolhida, a data é a das posições DALI — saía a de outra rua, mais nova; e a área de defeito, acima, também é só a dali) */
        if (x.contado_em && String(x.contado_em) > r.contado) r.contado = String(x.contado_em);
        r.unidades += x.qtd; r.posicoes++; r.onde.push({ endereco: c, qtd: x.qtd });
        if (x.custo > 0) r.valor += x.qtd * x.custo; else r._v = false;
      });
    });
    lista.forEach(function (r) {
      r.predios = Object.keys(r._pr).length; r.ruas = Object.keys(r._ru).length;
      if (!r._v) r.valor = null;
      delete r._pr; delete r._ru; delete r._v;
      var maiorAntes = function (a, b) { return b.qtd - a.qtd || (a.endereco < b.endereco ? -1 : 1); };
      r.onde.sort(maiorAntes); r.todas.sort(maiorAntes);
      r.menor = r.todas.length ? r.todas[r.todas.length - 1] : null;
      r.semProva = !lida(r.empresa).tudo.ok;   /* (14/12, R20) o histórico da empresa dele não veio */
      r.semRitmo = !(lida(r.empresa).janela.ok && lida(r.empresa).janela.completo);   /* (a janela da empresa dele não veio, ou não veio inteira) */
      var meiaDele = meias[r.chave] || { saiu: 0, semDia: false, semQtd: false };
      r.semDia = meiaDele.semDia;
      r.ultima = ultima[r.chave] || null; r.nunca = r.semProva ? null : r.ultima || r.semDia ? false : semProduto(r.empresa) ? null : true;   /* (a empresa que não leu não manda linha nenhuma: a última dela é null) */
      r.parado = r.semProva || r.semDia ? null : !r.ultima ? alcance : Math.max(0, diasEntre(SAI.diaBrasilia(r.ultima), hoje));   /* (a saída com a data de amanhã — o relógio adiantado — conta como de hoje) */
      r.saiu = (saiu[r.chave] || 0) + meiaDele.saiu; r.semQtd = meiaDele.semQtd;
      r.porDia = !r.semRitmo && !r.semQtd && !r.semDia && r.saiu > 0 ? r.saiu / diasJanela : null;
      r.cobre = r.porDia ? r.aoTodo * diasJanela / r.saiu : null;   /* (A026: multiplica antes de dividir — 17 × 14 ÷ 34 é 7, não 7,000000000000001) */
      r.acabando = r.porDia !== null && r.aoTodo * diasJanela <= ACABANDO * r.saiu;
    });
    var aqui = lista.filter(function (r) { return r.posicoes > 0; });
    var porNome = function (a, b) { return String(a.sku).localeCompare(String(b.sku), 'pt', { numeric: true }) || (a.empresa < b.empresa ? -1 : 1); };
    var parados = limiar === null ? null : aqui.filter(function (r) { return r.parado >= limiar; })   /* (o sem prova — null — não passa: o prazo é 7 ou mais) */
      .sort(function (a, b) { return b.parado - a.parado || (b.valor || 0) - (a.valor || 0) || b.unidades - a.unidades || porNome(a, b); });
    var espalhados = aqui.filter(function (r) { return r.posTodo >= MIN_ESPALHADO; }).sort(function (a, b) { return b.posTodo - a.posTodo || a.aoTodo - b.aoTodo || porNome(a, b); });
    var cobertura = !ritmo ? null : aqui.filter(function (r) { return r.cobre !== null; }).sort(function (a, b) { return a.cobre - b.cobre || b.saiu - a.saiu || porNome(a, b); });
    /* o espaço: as posições da planta sem estoque (fora a área de defeito), por prédio e por rua */
    var sabeLivre = !o.faltaEstoque, livres = [], livresPredio = [], livresRua = [], porPredio = {}, porRua = {}, paradoNoPredio = {}, max = { parado: 0, livres: 0 };
    /* (as peças paradas de cada prédio, pro mapa: de TODO produto parado, em todas as posições dele — com ou sem filtro) */
    if (parados) lista.forEach(function (r) { if (r.parado >= limiar) r.todas.forEach(function (d) { var pr = INV.predioDe(d.endereco); if (pr) paradoNoPredio[pr] = (paradoNoPredio[pr] || 0) + d.qtd; }); });
    /* (14/12, R20) o prédio com peça SEM PROVA: as peças paradas dele não se sabem (null — não o que deu sem ela) */
    var predioSemProva = {};
    lista.forEach(function (r) { if (r.semProva) r.todas.forEach(function (d) { var pr = INV.predioDe(d.endereco); if (pr) predioSemProva[pr] = 1; }); });
    var nSemProva = aqui.filter(function (r) { return r.semProva; }).length, nSemRitmo = aqui.filter(function (r) { return r.semRitmo; }).length;
    var total = { produtos: aqui.length, parados: parados ? parados.length : null, unParadas: 0, valorParado: 0, semCusto: 0, posParadas: 0, nunca: 0,
      espalhados: espalhados.length, cobertura: cobertura ? cobertura.length : null, acabando: cobertura && !nSemRitmo ? cobertura.filter(function (r) { return r.acabando; }).length : null,
      posicoes: 0, ocupadas: sabeLivre ? 0 : null, livres: sabeLivre ? 0 : null, defeitoLivres: sabeLivre ? 0 : null, defeito: emDefeito,
      semProva: nSemProva, semRitmo: nSemRitmo };
    /* (as posições paradas são as DISTINTAS: dois produtos parados na mesma posição são uma posição — Codex #1291) */
    var posParada = {};
    (parados || []).forEach(function (r) { total.unParadas += r.unidades; r.onde.forEach(function (d) { posParada[d.endereco] = 1; }); if (r.nunca) total.nunca++; if (r.valor === null) total.semCusto++; else total.valorParado += r.valor; });
    total.posParadas = Object.keys(posParada).length;
    /* (14/12, R20) com produto sem prova, as somas do parado não se sabem: a lista leva só os classificados, os números ficam "—" */
    if (parados && nSemProva) { total.parados = null; total.unParadas = null; total.valorParado = null; total.semCusto = null; total.posParadas = null; total.nunca = null; }
    ruas.forEach(function (r) {
      var lr = { rua: r.rua, predios: 0, posicoes: 0, ocupadas: sabeLivre ? 0 : null, livres: sabeLivre ? 0 : null, parado: parados ? 0 : null };
      r.impar.concat(r.par).forEach(function (p) {
        /* (o registro curto: as peças paradas do prédio NÃO SE SABEM — null, não zero) */
        var info = naPlanta[p.codigo], lp = { codigo: p.codigo, rua: r.rua, posicoes: 0, ocupadas: 0, livres: 0, parado: parados && !predioSemProva[p.codigo] ? paradoNoPredio[p.codigo] || 0 : null };
        info.posicoes.forEach(function (c) {
          var tem = (indice.porEnd[c] || []).length > 0;
          if (defeito[c]) { if (sabeLivre && !tem && dentro(c)) total.defeitoLivres++; return; }
          lp.posicoes++;
          if (tem) lp.ocupadas++; else { lp.livres++; if (dentro(c)) livres.push({ endereco: c, predio: p.codigo, rua: r.rua, nivel: nivelDe(c), tipo: p.tipo === 'estante' ? 'estante' : 'porta-palete' }); }
        });
        if (!lp.posicoes && info.posicoes.length) lp.soDefeito = true;   /* (o prédio que é TODO área de defeito: fora deste relatório) */
        if (!sabeLivre) { lp.ocupadas = null; lp.livres = null; }   /* (sem o estoque da outra empresa: o ocupado e o livre não se sabem) */
        porPredio[p.codigo] = lp;
        if (lp.parado > max.parado) max.parado = lp.parado;
        if (lp.livres > max.livres) max.livres = lp.livres;
        lr.predios++; lr.posicoes += lp.posicoes; if (parados) lr.parado = lr.parado === null || lp.parado === null ? null : lr.parado + lp.parado;   /* (um prédio que não se sabe: a rua não se sabe) */
        if (sabeLivre) { lr.ocupadas += lp.ocupadas; lr.livres += lp.livres; }
        if (dentro(p.codigo + '-01-01') && !lp.soDefeito) { livresPredio.push(lp); total.posicoes += lp.posicoes; if (sabeLivre) { total.ocupadas += lp.ocupadas; total.livres += lp.livres; } }
      });
      porRua[r.rua] = lr;
      if (!f || (f.rua ? f.rua === r.rua : ruaDe(f.predio) === r.rua)) livresRua.push(lr);
    });
    return { hoje: hoje, inicio: inicio, alcance: alcance, limiar: limiar, limiares: LIMIARES.map(function (d) { return { dias: d, pode: d <= alcance }; }), filtro: f || null,
      parados: parados, espalhados: espalhados, cobertura: cobertura, livresPredio: sabeLivre ? livresPredio : null, livresRua: sabeLivre ? livresRua : null, livres: sabeLivre ? livres : null,
      faltaEstoque: o.faltaEstoque ? String(o.faltaEstoque) : '',
      /* (GW09) as linhas incompletas das empresas deste relatório, e os produtos que por causa delas não têm o dia ou o ritmo */
      meias: { comProduto: ids.reduce(function (s, id) { return s + (comProduto[id || idDe({})] || 0); }, 0), semProduto: ids.reduce(function (s, id) { return s + semProduto(id || idDe({})); }, 0),
        semDia: aqui.filter(function (r) { return r.semDia; }).length, semQtd: aqui.filter(function (r) { return r.semQtd; }).length },
      semSaidas: quais(aqui, 'semProva'), semJanela: cobertura ? quais(aqui, 'semRitmo') : null,   /* (14/12, R20) a empresa sem prova, quando ela tem produto aqui */
      porPredio: porPredio, porRua: porRua, max: max, total: total, janela: { dias: diasJanela, de: comeco } };
  }

  /* ══════════════════════════════════════ A TELA (as peças em texto: a página só põe no lugar) ══════════════════════════════════════ */
  var diasTexto = function (n) { return milhar(n) + (n === 1 ? ' dia' : ' dias'); };
  var unTexto = function (n) { return milhar(n) + ' un.'; };
  var posTexto = function (n) { return milhar(n) + (n === 1 ? ' posição' : ' posições'); };
  /* as teclas do prazo — "7 15 30 60 90 dias sem sair" (o número só: as cinco cabem numa linha do celular): a de agora apertada; a que o
     registro não alcança, apagada (e diz por quê) */
  function limiaresHtml(rel) {
    if (!rel) return '';
    return rel.limiares.map(function (l) {
      return '<button type="button" data-parado-dias="' + l.dias + '" aria-pressed="' + (l.dias === rel.limiar) + '" aria-label="Sem saída há ' + l.dias + ' dias ou mais"' + (l.pode ? ''
        : ' disabled title="' + esc('O registro das saídas começa em ' + diaCurto(rel.inicio) + ': ainda não tem ' + l.dias + ' dias') + '"') + '>' + l.dias + '</button>';
    }).join('') + '<span class="rl-dias">dias sem sair</span>';
  }
  /* o que o mapa pinta: o PARADO (as peças paradas de cada prédio) ou o LIVRE (as posições sem estoque) */
  var PINTAS = [['parado', '🧊 parado', 'As peças paradas de cada prédio'], ['livres', '🟩 livre', 'As posições livres de cada prédio']];
  function pintaDe(v) { return v === 'livres' ? 'livres' : 'parado'; }
  /* o que o mapa pinta DE VERDADE: o que não se sabe não pinta — com o registro curto o parado (o mapa pinta o livre, não "nada parado"
     em todo prédio); sem o estoque da outra empresa, o livre (pinta o parado) */
  function naoSabe(rel, x) { return Boolean(rel && (x === 'parado' ? rel.parados === null : rel.livres === null)); }
  function pintaNaTela(rel, pinta) {
    var p = pintaDe(pinta);
    return naoSabe(rel, p) && !naoSabe(rel, p === 'parado' ? 'livres' : 'parado') ? (p === 'parado' ? 'livres' : 'parado') : p;
  }
  function pintasHtml(pinta, rel) {
    var p = pintaNaTela(rel, pinta);
    return '<span class="rl-por" aria-hidden="true">pintar</span>' + PINTAS.map(function (x) {
      var apagado = naoSabe(rel, x[0]);
      return '<button type="button" data-parado-pinta="' + x[0] + '" aria-pressed="' + (x[0] === p && !apagado) + '"' + (apagado ? ' disabled' : '') + ' title="' +
        esc(!apagado ? x[2] : x[0] === 'parado' ? 'O registro das saídas só tem ' + diasTexto(rel.alcance) + ': ainda não se sabe o que está parado'
          : 'Falta o estoque contado da ' + rel.faltaEstoque + ': não se sabe o que está livre') + '">' + x[1] + '</button>';
    }).join('');
  }
  var NADA = { posicoes: 0, ocupadas: 0, livres: 0, parado: 0 };   /* (o prédio que o relatório não tem — não acontece com a mesma planta: segurança) */
  function quantoTem(l) {
    if (l.soDefeito) return 'área de defeito — fora deste relatório';
    /* (null: não se sabe — nem "nada parado", nem "0 livres": não aparece) */
    return [l.parado === null ? '' : l.parado ? unTexto(l.parado) + (l.parado === 1 ? ' parada' : ' paradas') : 'nada parado',
      l.livres === null ? '' : milhar(l.livres) + ' de ' + posTexto(l.posicoes) + (l.livres === 1 ? ' livre' : ' livres')].filter(Boolean).join(' · ') || posTexto(l.posicoes);
  }
  /* O MAPA NA PLANTA do galpão — o que relatorio-planta-galpao › botoesHtml pinta: o tom e o número de cada prédio (as peças
     paradas ou as posições livres), o toque que filtra (o prédio; no nome da rua, a rua). O que não está na planta: null */
  function pintaPlanta(ruas, rel, pinta) {
    if (!rel) return null;
    var m = pintaNaTela(rel, pinta), f = rel.filtro || {}, tem = {}, temRua = {};
    (ruas || []).forEach(function (r) { temRua[r.rua] = 1; r.impar.concat(r.par).forEach(function (p) { tem[p.codigo] = 1; }); });
    return { atributoPredio: 'data-parado-predio', atributoRua: 'data-parado-rua',
      predio: function (codigo) {
        if (!tem[codigo]) return null;
        var l = rel.porPredio[codigo] || NADA, v = l[m];   /* (null: não se sabe — o tom 0, sem número) */
        return { tom: SAI.tomDe(v, rel.max[m]), valor: v ? SAI.curto(v) : '', titulo: codigo + ': ' + quantoTem(l), marcado: f.predio === codigo };
      },
      rua: function (rua) { return temRua[rua] ? { titulo: 'Rua ' + rua + ': ' + quantoTem(rel.porRua[rua] || NADA), marcado: f.rua === rua } : null; } };
  }
  /* o mesmo mapa com as ruas em FILEIRAS (o de antes da planta): a letra da rua e os prédios dos dois lados, com o mesmo tom,
     número, título e toque */
  function calorHtml(ruas, rel, pinta) {
    var p = pintaPlanta(ruas, rel, pinta);
    if (!p) return '';
    return (ruas || []).map(function (r) {
      var dr = p.rua(r.rua), lado = function (lista) {
        return '<div class="cl-lado">' + lista.map(function (x) {
          var d = p.predio(x.codigo);
          return '<button type="button" class="cl-p q' + d.tom + '" data-parado-predio="' + esc(x.codigo) + '" aria-pressed="' + (d.marcado === true) + '" title="' + esc(d.titulo) + '"><b>' + esc(x.codigo.split('-')[1] || x.codigo) + '</b><small>' + esc(d.valor) + '</small></button>';
        }).join('') + '</div>';
      };
      return '<div class="cl-rua"><button type="button" class="cl-letra" data-parado-rua="' + esc(r.rua) + '" aria-pressed="' + (dr.marcado === true) + '" title="' + esc(dr.titulo) + '">' + esc(r.rua) + '</button><div class="cl-lados">' + lado(r.impar) + lado(r.par) + '</div></div>';
    }).join('');
  }
  /* "sem saída há 30 dias ou mais" | "" (o registro não alcança prazo nenhum) */
  function limiarTexto(rel) { return rel && rel.limiar !== null ? 'sem saída há ' + diasTexto(rel.limiar) + ' ou mais' : ''; }
  /* os números do alto (o que não se sabe fica "—" e diz por quê) */
  function numerosHtml(rel) {
    if (!rel) return '';
    var t = rel.total, N = EST.numero, pct = t.posicoes && t.livres ? Math.round((t.livres / t.posicoes) * 100) : 0;
    if (t.livres > 0 && !pct) pct = 1;
    var sabe = t.parados !== null, v = sabe && t.valorParado > 0 ? INV.reais(t.valorParado) : '';
    return (sabe ? N('🧊 Parados', milhar(t.parados) + (t.parados === 1 ? ' produto' : ' produtos'), 'de ' + milhar(t.produtos) + ' com estoque' + (t.nunca ? ' · ' + milhar(t.nunca) + ' sem saída registrada' : ''))
      : N('🧊 Parados', '—', rel.semSaidas ? 'faltou o histórico das saídas da ' + rel.semSaidas.nome + ' (' + milhar(t.semProva) + (t.semProva === 1 ? ' produto dela sem prova)' : ' produtos dela sem prova)')
        : 'o registro das saídas só tem ' + diasTexto(rel.alcance), 'nao-sei')) +
      (sabe ? N('Peças paradas', milhar(t.unParadas), 'em ' + posTexto(t.posParadas)) : '') +
      (sabe ? (v ? N('💰 Custo parado', v, t.semCusto ? '+ ' + milhar(t.semCusto) + (t.semCusto === 1 ? ' produto sem custo' : ' produtos sem custo') : '')
        : N('💰 Custo parado', '—', t.parados ? 'nenhum dos parados tem custo' : '', 'nao-sei')) : '') +
      N('🧩 Espalhados', milhar(t.espalhados), 'em ' + MIN_ESPALHADO + ' posições ou mais') +
      (t.acabando === null ? N('⏳ Acabando', '—', rel.semJanela ? 'faltaram as saídas recentes da ' + rel.semJanela.nome : 'o histórico das saídas não foi lido inteiro', 'nao-sei') : N('⏳ Acabando', milhar(t.acabando), 'dão pra ' + diasTexto(ACABANDO) + ' ou menos')) +
      (t.livres === null ? N('🟩 Posições livres', '—', 'falta o estoque contado da ' + rel.faltaEstoque, 'nao-sei') : N('🟩 Posições livres', milhar(t.livres) + ' de ' + milhar(t.posicoes), t.posicoes ? pct + '% livre' : ''));
  }
  /* as notas: de quando é o registro, o que ficou de fora e o que faltou */
  function notasHtml(rel, tudo, janela) {
    if (!rel) return '';
    var h = '', nota = function (cls, forte, texto) { h += '<div class="rl-nota' + (cls ? ' ' + cls : '') + '"><b>' + esc(forte) + '</b> — ' + esc(texto) + '</div>'; };
    nota('', '📅 O registro das saídas', 'começa em ' + diaCurto(rel.inicio) + ' (' + diasTexto(rel.alcance) + ' até hoje). O produto que nunca saiu aparece como "' + rel.alcance + '+ dias": de antes disso não se sabe.');
    /* (14/12, R20) o que faltou da outra empresa e o que isso tira do relatório: o produto dela fica fora do que não tem prova */
    var semQue = [rel.semSaidas ? '🧊 parado' : '', rel.semJanela ? '⏳ cobertura' : ''].filter(Boolean), quem = rel.semSaidas || rel.semJanela;
    if (quem) nota('fora', '⚠️ Faltaram as saídas da ' + quem.nome, 'os produtos dela ficam fora do ' + semQue.join(' e da ') + ' — sem as saídas, não dá pra dizer se estão parados' + (rel.semJanela ? ' nem pra quantos dias dão' : '') + '. Os números que eles mudariam ficam "—".');
    else [tudo, janela].some(function (r) {
      if (!r || !r.vizinha || !r.vizinha.erro) return false;
      nota('fora', '⚠️ Faltou a ' + (r.vizinha.nome || 'outra empresa do galpão'), 'as saídas dela não carregaram (nenhum produto dela aqui).');
      return true;
    });
    if (rel.faltaEstoque) nota('fora', '⚠️ Faltou o estoque contado da ' + rel.faltaEstoque, 'os produtos dela não estão aqui, e o que está livre não se sabe (a posição dela pareceria vazia).');
    if (rel.cobertura === null) nota('fora', '⚠️ O histórico das saídas não foi lido inteiro', 'a cobertura não se sabe (o que saiu de cada empresa não é do mesmo período).');
    var m = rel.meias;
    if (m.comProduto) nota('fora', '⚠️ ' + milhar(m.comProduto) + (m.comProduto === 1 ? ' saída incompleta' : ' saídas incompletas') + ' no histórico', (m.comProduto === 1 ? 'diz o produto: ele conta como saído' : 'dizem o produto: ele conta como saído') + ', e só falta a posição, a quantidade ou o dia.' +
      (m.semDia ? ' Sem o dia, ' + milhar(m.semDia) + (m.semDia === 1 ? ' produto ficou' : ' produtos ficaram') + ' fora do 🧊 parado e da ⏳ cobertura.' : '') + (m.semQtd ? ' Sem a quantidade, ' + milhar(m.semQtd) + (m.semQtd === 1 ? ' ficou' : ' ficaram') + ' fora da ⏳ cobertura.' : ''));
    if (m.semProduto) nota('fora', '⚠️ ' + milhar(m.semProduto) + (m.semProduto === 1 ? ' saída ilegível' : ' saídas ilegíveis'), (m.semProduto === 1 ? 'ficou' : 'ficaram') + ' fora da conta: o histórico não diz nem o produto. Por isso o "nunca saiu" não é garantido.');
    var d = rel.total.defeito;
    if (d.unidades || rel.total.defeitoLivres) nota('def', '🛠️ Área de defeito', 'fica fora deste relatório: ' + unTexto(d.unidades) + ' em ' + posTexto(d.posicoes) +
      (rel.total.defeitoLivres ? ' · ' + posTexto(rel.total.defeitoLivres) + ' dela sem nada (não conta como espaço livre)' : '') + '.');
    return h;
  }
  /* o pé da tela estreita: de onde, os parados e o espaço */
  function resumoCurtoHtml(rel) {
    if (!rel) return '';
    var t = rel.total;
    return [SAI.filtroTexto(rel.filtro) || 'o galpão todo', t.parados === null ? 'parados: —' : milhar(t.parados) + (t.parados === 1 ? ' parado' : ' parados'),
      t.livres === null ? 'livres: —' : milhar(t.livres) + (t.livres === 1 ? ' posição livre' : ' posições livres')]
      .map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('');
  }

  /* ── as tabelas. As colunas: [título, o campo da ordem, como escrever a célula, a classe, o que vai na frente/atrás na tela estreita] ── */
  var MAX_ONDE = 4;
  /* (o parado diz as posições de DENTRO do filtro — as das peças paradas dali; o espalhado, TODAS as do produto — é o que se junta) */
  function ondeTexto(lista) {
    var p = lista.slice(0, MAX_ONDE).map(function (d) { return d.endereco + ' (' + milhar(d.qtd) + ')'; }).join(', ');
    return p + (lista.length > MAX_ONDE ? ' e mais ' + (lista.length - MAX_ONDE) : '');
  }
  var ondeAqui = function (l) { return ondeTexto(l.onde); }, ondeTodas = function (l) { return ondeTexto(l.todas); };
  var umaCasa = function (n) { return (Math.round(n * 10) / 10).toLocaleString('pt-BR'); };
  var COL_PROD = [['Produto', 'nome', function (l) { return l.nome || l.sku; }, 'nome'], ['SKU', 'sku', function (l) { return l.sku; }, 'sku', ['SKU ', '']], ['Empresa', 'empresa_nome', function (l) { return l.empresa_nome || ''; }, 'emp']];
  var COL_UN = ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']];
  var n1 = function (campo, um, varios) { return function (l) { return ['', l[campo] === 1 ? um : varios]; }; };
  var TABELAS = {
    parados: COL_PROD.concat([COL_UN, ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', n1('posicoes', ' posição', ' posições')],
      ['💰 Parado', 'valor', function (l) { return l.valor == null ? '—' : INV.reais(l.valor) || '—'; }, 'num', ['💰 ', '']],
      ['Sem sair', 'parado', function (l) { return !l.ultima ? milhar(l.parado) + '+ dias' : diasTexto(l.parado); }, 'num', ['sem sair há ', '']],
      ['Última saída', 'ultima', function (l) { return l.ultima ? SAI.quandoCurto(l.ultima) : 'nenhuma registrada'; }, 'num qd', ['última ', '']],
      ['Onde', 'endereco', ondeAqui, 'onde txt', ['📍 ', '']]]),
    espalhados: COL_PROD.concat([['Posições', 'posTodo', function (l) { return milhar(l.posTodo); }, 'num', ['', ' posições']],
      ['Prédios', 'predios', function (l) { return milhar(l.predios); }, 'num', n1('predios', ' prédio', ' prédios')], ['Ruas', 'ruas', function (l) { return milhar(l.ruas); }, 'num', n1('ruas', ' rua', ' ruas')],
      ['Unidades', 'aoTodo', function (l) { return milhar(l.aoTodo); }, 'num', ['', ' un.']],
      ['A menor', 'menorQtd', function (l) { return l.menor ? l.menor.endereco + ' · ' + milhar(l.menor.qtd) + ' un.' : '—'; }, 'num', ['a menor: ', '']],
      ['Onde', 'endereco', ondeTodas, 'onde txt', ['📍 ', '']]]),
    cobertura: COL_PROD.concat([['Em estoque', 'aoTodo', function (l) { return milhar(l.aoTodo); }, 'num', ['', ' un. em estoque']],
      ['Saiu', 'saiu', function (l) { return milhar(l.saiu); }, 'num', ['saíram ', ' un.']], ['Por dia', 'porDia', function (l) { return umaCasa(l.porDia); }, 'num', ['', ' por dia']],
      ['Dá pra', 'cobre', function (l) { return l.cobre < 1 ? 'menos de 1 dia' : diasTexto(Math.floor(l.cobre)); }, 'num', ['dá pra ', '']]]),
    livresPredio: [['Prédio', 'codigo', function (l) { return l.codigo; }, 'nome'], ['Rua', 'rua', function (l) { return 'Rua ' + l.rua; }, 'emp'],
      ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', n1('posicoes', ' posição', ' posições')], ['Com estoque', 'ocupadas', function (l) { return milhar(l.ocupadas); }, 'num', ['', ' com estoque']],
      ['Livres', 'livres', function (l) { return milhar(l.livres); }, 'num', n1('livres', ' livre', ' livres')], ['🧊 Parado', 'parado', function (l) { return l.parado ? milhar(l.parado) : '—'; }, 'num', ['🧊 ', ' un. paradas']]],
    livresRua: [['Rua', 'rua', function (l) { return 'Rua ' + l.rua; }, 'nome'], ['Prédios', 'predios', function (l) { return milhar(l.predios); }, 'num', n1('predios', ' prédio', ' prédios')],
      ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', n1('posicoes', ' posição', ' posições')], ['Com estoque', 'ocupadas', function (l) { return milhar(l.ocupadas); }, 'num', ['', ' com estoque']],
      ['Livres', 'livres', function (l) { return milhar(l.livres); }, 'num', n1('livres', ' livre', ' livres')], ['🧊 Parado', 'parado', function (l) { return l.parado ? milhar(l.parado) : '—'; }, 'num', ['🧊 ', ' un. paradas']]],
    livres: [['Posição', 'endereco', function (l) { return l.endereco; }, 'nome'], ['Prédio', 'predio', function (l) { return l.predio; }, 'emp'], ['Rua', 'rua', function (l) { return 'Rua ' + l.rua; }, 'emp'],
      ['Nível', 'nivel', function (l) { return dois(l.nivel); }, 'num', ['nível ', '']], ['Tipo', 'tipo', function (l) { return l.tipo; }, 'emp']],
  };
  var NOMES_QUEBRA = { parados: 'Parado', espalhados: 'Espalhado', cobertura: 'Cobertura', livresPredio: 'Livre por prédio', livresRua: 'Livre por rua', livres: 'Posições livres' };
  var NOMES_ABA = { parados: '🧊 Parado', espalhados: '🧩 Espalhado', cobertura: '⏳ Cobertura', livresPredio: '🟩 Por prédio', livresRua: '🟩 Por rua', livres: '🟩 Posições' };   /* (o 🟩 é o livre: as seis cabem na linha do notebook) */
  /* as linhas de uma quebra — com os campos de ORDENAR que a tabela usa: "a menor" pela quantidade dela; "onde" pelo endereço da posição
     que aparece primeiro (a de mais peças), na ordem do galpão (cada coluna com o campo dela: a lista de ordenar não repete) */
  function linhasDe(rel, quebra) {
    var l = rel ? rel[quebra] : null;
    if (!Array.isArray(l)) return [];
    if (quebra !== 'parados' && quebra !== 'espalhados') return l;
    return l.map(function (r) {
      var lista = quebra === 'espalhados' ? r.todas : r.onde;
      return Object.assign({ endereco: lista[0] ? lista[0].endereco : '' }, quebra === 'espalhados' ? { menorQtd: r.menor ? r.menor.qtd : null } : {}, r);
    });
  }
  /* quais quebras o relatório tem: a do parado só quando o registro alcança um prazo; por rua, só sem um prédio (ou uma rua) filtrado */
  function quebrasDe(rel) {
    if (!rel) return [];
    var livre = rel.livres !== null;
    return [].concat(rel.parados ? ['parados'] : [], ['espalhados'], rel.cobertura ? ['cobertura'] : [], livre && !rel.filtro ? ['livresRua'] : [], livre && !(rel.filtro && rel.filtro.predio) ? ['livresPredio'] : [], livre ? ['livres'] : []);
  }
  function quebrasHtml(rel, atual) {
    return quebrasDe(rel).map(function (q) {
      return '<button type="button" role="tab" data-quebra="' + q + '" aria-selected="' + (q === atual) + '" aria-label="' + esc(NOMES_QUEBRA[q]) + '">' + esc(NOMES_ABA[q]) + ' <small>' + esc(milhar(linhasDe(rel, q).length)) + '</small></button>';
    }).join('');
  }
  /* a quebra de quando a tela abre: o parado; sem ele (o registro curto), o espalhado */
  function quebraPadrao(rel) { return quebrasDe(rel)[0] || 'espalhados'; }
  function tabelaHtml(rel, quebra, ordem, limite) {
    var cols = TABELAS[quebra];
    if (!cols || quebrasDe(rel).indexOf(quebra) < 0) return { html: '', total: 0, mostradas: 0, linhas: [] };
    return EST.tabelaDe(cols, linhasDe(rel, quebra), ordem, limite, { quebra: quebra,
      atributos: quebra === 'parados' ? function (l) { return l.nunca ? ' data-nunca="1"' : ''; } : quebra === 'cobertura' ? function (l) { return l.acabando ? ' data-acabando="1"' : ''; } : null });
  }
  /* o que dizer quando a quebra não tem linha nenhuma */
  function vazioTexto(rel, quebra) {
    if (!rel) return '';
    if (quebra === 'parados') return 'Nenhum produto com estoque está ' + limiarTexto(rel) + (rel.filtro ? ' aqui' : '') + (rel.semSaidas ? ' — fora os da ' + rel.semSaidas.nome + ', cujas saídas não vieram' : '') + '.';
    if (quebra === 'espalhados') return 'Nenhum produto em ' + MIN_ESPALHADO + ' posições ou mais.';
    if (quebra === 'cobertura') return 'Nada do que está aqui saiu pela separação de ' + diaCurto(rel.janela.de) + ' pra cá' + (rel.semJanela ? ' — fora os da ' + rel.semJanela.nome + ', cujas saídas não vieram' : '') + '.';
    return 'Nenhuma posição livre.';
  }
  var PADRAO_TEXTO = { parados: 'o parado há mais tempo primeiro', espalhados: 'o mais espalhado primeiro', cobertura: 'o que acaba antes primeiro', livresPredio: 'a ordem da planta', livresRua: 'a ordem da planta', livres: 'a ordem da planta' };
  function ordensHtml(quebra, ordem) { return EST.ordensDe(TABELAS[quebra] || [], ordem, PADRAO_TEXTO[quebra] || 'a ordem de sempre'); }
  function proximaOrdem(quebra, ordem, coluna) { return EST.proximaOrdemDe(TABELAS[quebra] || [], ordem, coluna); }

  /* ── a planilha (.csv) da quebra aberta (a célula é a do relatório de estoque) ── */
  var ondeCsv = function (lista) { return lista.map(function (d) { return d.endereco + ' (' + d.qtd + ')'; }).join(' | '); };
  var CSV_PROD = [['SKU', 'sku'], ['Produto', 'nome'], ['Empresa', 'empresa_nome']];
  var CSV = {
    parados: CSV_PROD.concat([['Unidades', 'unidades'], ['Posições', 'posicoes'], ['Custo parado (R$)', 'valor'], ['Dias sem sair', 'parado'], ['Nunca saiu (no registro)', function (l) { return l.nunca ? 'sim' : l.nunca === null ? 'não se sabe (há saída sem o produto no histórico)' : ''; }],
      ['Última saída', function (l) { return l.ultima ? SAI.quandoCurto(l.ultima, true) : ''; }], ['Contado em', function (l) { return l.contado ? SAI.quandoCurto(l.contado, true) : ''; }], ['Onde', function (l) { return ondeCsv(l.onde); }]]),
    espalhados: CSV_PROD.concat([['Posições', 'posTodo'], ['Prédios', 'predios'], ['Ruas', 'ruas'], ['Unidades', 'aoTodo'], ['A menor posição', function (l) { return l.menor ? l.menor.endereco : ''; }],
      ['Unidades da menor', function (l) { return l.menor ? l.menor.qtd : null; }], ['Onde', function (l) { return ondeCsv(l.todas); }]]),
    cobertura: CSV_PROD.concat([['Em estoque', 'aoTodo'], ['Saiu na janela', 'saiu'], ['Por dia', 'porDia'], ['Dá pra (dias)', function (l) { return Math.floor(l.cobre * 10) / 10; }]]),
    livresPredio: [['Prédio', 'codigo'], ['Rua', 'rua'], ['Posições', 'posicoes'], ['Com estoque', 'ocupadas'], ['Livres', 'livres'], ['Peças paradas', 'parado']],
    livresRua: [['Rua', 'rua'], ['Prédios', 'predios'], ['Posições', 'posicoes'], ['Com estoque', 'ocupadas'], ['Livres', 'livres'], ['Peças paradas', 'parado']],
    livres: [['Posição', 'endereco'], ['Prédio', 'predio'], ['Rua', 'rua'], ['Nível', 'nivel'], ['Tipo', 'tipo']],
  };
  function csv(quebra, linhas) {
    var cols = CSV[quebra];
    if (!cols) return '';
    var ler = function (l, c) { return typeof c === 'function' ? c(l) : l[c]; };
    return [cols.map(function (c) { return EST.celula(c[0]); }).join(';')].concat((linhas || []).map(function (l) {
      return cols.map(function (c) { return EST.celula(ler(l, c[1])); }).join(';');
    })).join('\r\n') + '\r\n';
  }
  /* "parado-rua-d-30-dias-2026-12-13.csv" */
  function nomeDaPlanilha(rel, quebra, dia) {
    return EST.nomeDeArquivo([NOMES_QUEBRA[quebra] || quebra, rel ? SAI.filtroTexto(rel.filtro) : '', quebra === 'parados' && rel && rel.limiar ? rel.limiar + ' dias' : '', String(dia || '').slice(0, 10)]);
  }
  /* a frase embaixo dos números: de quando é a cobertura */
  function comoTexto(rel) {
    if (!rel) return '';
    return '⏳ A cobertura é o estoque dividido pelo que saiu por dia de ' + diaCurto(rel.janela.de) + ' até hoje (' + diasTexto(rel.janela.dias) + '). 🧩 Espalhado é o produto em ' + MIN_ESPALHADO + ' posições ou mais.';
  }

  var api = { montar: montar, diasEntre: diasEntre, inicioDe: inicioDe, limiarDe: limiarDe, limiaresHtml: limiaresHtml, pintaDe: pintaDe, pintaNaTela: pintaNaTela, pintasHtml: pintasHtml, pintaPlanta: pintaPlanta, calorHtml: calorHtml,
    limiarTexto: limiarTexto, numerosHtml: numerosHtml, notasHtml: notasHtml, resumoCurtoHtml: resumoCurtoHtml, quebrasDe: quebrasDe, quebrasHtml: quebrasHtml, quebraPadrao: quebraPadrao, tabelaHtml: tabelaHtml,
    ordensHtml: ordensHtml, proximaOrdem: proximaOrdem, csv: csv, nomeDaPlanilha: nomeDaPlanilha, comoTexto: comoTexto, linhasDe: linhasDe, vazioTexto: vazioTexto,
    NOMES_QUEBRA: NOMES_QUEBRA, LIMIARES: LIMIARES, LIMIAR_PADRAO: LIMIAR_PADRAO, MIN_ESPALHADO: MIN_ESPALHADO, JANELA: JANELA, ACABANDO: ACABANDO, INICIO: INICIO };
  if (NODE) module.exports = api;
  else raiz.RelatorioParado = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
