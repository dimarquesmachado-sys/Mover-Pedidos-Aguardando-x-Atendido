/* ════════════════════════════════════════════════════════════════════════
   21/12/2026 — 📊 RELATÓRIOS DO WMS · ⚖️ O PESO EM CADA NÍVEL, CONTRA OS LIMITES (passo 6h do docs/NORTE-ESTOQUE-INTELIGENTE.md, a
   decisão D3). Roda no NAVEGADOR (a tela injeta este arquivo) e no Node, nos testes.

   O dono (21/12), sem plaqueta de carga nos porta-paletes ("Nao tem plaqueta d carga nos porta paletes"), escolheu ele mesmo um
   limite conservador: "Hj sei q tem palete de mais de 1000kg. Queria chegar numa média. Mais alto nunca acima disso. Tipo piso
   primeiro chao tanto faz o peso, depois 2o nivel maximo nao pode ter mais q 1200kg. Depois 3o nivel max 800kg., 4o nivel ou mais
   maximo 600kg"; "Bandeja maximo 50kg"; "Estantes td igual". E perguntou: "Vc consegue me pegar o máximo de quilos q tem hj dos
   níveis de 2 a 6?" — é o que este relatório mostra.

   OS LIMITES (LIMITES — trocar aqui quando houver o número do fabricante):
     · porta-palete, POR PALETE (cada posição do nível — o "palete de mais de 1000kg" do dono é a carga de UM palete): o nível 01
       (o chão) não tem limite; o 02, 1.300 kg; o 03, 900 kg; o 04, 800 kg; o 05, 700 kg; do 06 pra cima, 600 kg — o dono, 21/12 de
       manhã, depois de ver a aba ⚖️ Peso: "Ok ajusta maior peso pra nivel 2 ate 1300kg. Maior peso pra nivel 3 (900 kg). Nivel 4
       800kg, nivel 5 ou mais 700kg, nicel 6 ou mais altos ate 600kg" (era 1.200 / 800 / 600 do 04 pra cima). A posição em CHAPA (o nível de um lugar só,
       lib/galpao-planta) é um palete;
     · estante, POR BANDEJA (o nível inteiro do prédio — as posições dele somadas): 50 kg, em todo nível.
   O PESO de uma posição = a soma de quantidade × o peso de uma peça (lib/galpao-pesos, o que o Bling diz) dos produtos contados
   nela — das DUAS empresas do galpão (a estrutura é uma só: o relatório nunca filtra pela empresa escolhida). Não se sabe (número
   errado é pior que ausente):
     · o produto SEM PESO no cadastro: o peso da posição vira um MÍNIMO ("pelo menos 340 kg") — passou do limite mesmo assim, está
       acima; não passou, não está nem dentro nem perto (não se sabe);
     · os pesos que não leram (o item sem o campo `kg`): a posição fica sem número (`sem_dado`);
     · Codex #1434: o MAIOR do nível só é exato quando TODOS os paletes (ou bandejas) dele têm o peso inteiro — com um só que não
       tem (sem peso ou sem dado), qualquer um pode ser mais pesado: o maior vira "pelo menos" e o `sem_saber` conta todos os que
       não têm, acima do limite ou não. E a comparação com o limite usa o peso SEM arredondar (50,04 kg passou dos 50): o
       arredondamento é só na hora de escrever;
     · a outra empresa do galpão que não carregou: o relatório inteiro não se diz (o peso dela falta em toda posição dividida).
   A posição que não está na planta de agora (o prédio tirado pelo painel) não entra — contada em `fora_da_planta`.

     limite(predio, nivel) → { kg, por: 'palete' | 'bandeja' } | null (sem limite)
     pesoDe(itens) → { kg, completo, sem_peso, sem_dado }   (itens: inventario-galpao › indexar().porEnd[codigo])
     analisar(ruas, indice, op?) → { niveis: [{ nivel, limite, maior, onde, completo, acima, perto, sem_saber, contadas }], bandeja: { … },
       acima: [{ codigo, tipo, nivel, kg, completo, limite }], perto: [...], sem_dado, fora_da_planta } | null (op.falta: a outra
       empresa que não carregou)
     tabelaHtml(r) · acimaHtml(r) · notasHtml(r, op)
   ════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var INV = typeof module !== 'undefined' && module.exports ? require('./inventario-galpao') : raiz.InventarioGalpao;

  var LIMITES = { palete: { 2: 1300, 3: 900, 4: 800, 5: 700, alto: 600 }, bandeja: 50 };   /* (alto: do 06 pra cima) */
  var PERTO = 0.85;   /* (o norte, 10e: "Peso acima de 85% do limite") */
  var MAX_LISTA = 40;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  /* o peso escrito (com casas: 50,04 kg não pode aparecer como os 50 kg do limite — Codex #1434) */
  function kg(v) { return v > 0 ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: v < 100 ? 2 : 1 }) + ' kg' : '0 kg'; }
  /* quanto do limite (o que passou nunca aparece como 100%) */
  function pct(x) { var p = Math.round(x.kg / x.limite * 100); return (x.kg > x.limite && p <= 100 ? '>100' : String(p)) + '%'; }

  function limite(p, nivel) {
    var n = Number(nivel);
    if (!p || !(n >= 1) || Math.floor(n) !== n) return null;
    if (p.tipo === 'palete') {
      if (n === 1) return null;
      return { kg: LIMITES.palete[n] || LIMITES.palete.alto, por: 'palete' };
    }
    if (p.tipo === 'estante') return { kg: LIMITES.bandeja, por: 'bandeja' };
    return null;
  }

  function pesoDe(itens) {
    var r = { kg: 0, completo: true, sem_peso: 0, sem_dado: false };
    (Array.isArray(itens) ? itens : []).forEach(function (x) {
      if (!x || !(x.qtd > 0)) return;
      if (!('kg' in x)) { r.sem_dado = true; r.completo = false; return; }
      if (x.kg > 0) r.kg += x.qtd * x.kg;
      else { r.sem_peso++; r.completo = false; }
    });
    return r;   /* (sem arredondar: Codex #1434 — quem escreve arredonda) */
  }

  var RX_POS = /^([A-Z]{1,2}-\d{2})-(\d{2})-(\d{2})$/;
  function analisar(ruas, indice, op) {
    var o = op || {};
    if (o.falta) return null;
    if (!Array.isArray(ruas) || !indice || !indice.porEnd) return null;
    var porCodigo = {};
    ruas.forEach(function (r) { (r.impar || []).concat(r.par || []).forEach(function (p) { porCodigo[p.codigo] = p; }); });
    /* as unidades que têm limite: cada palete (a posição) e cada bandeja (o prédio-nível da estante, as posições somadas) */
    var unidades = {}, fora = 0;
    Object.keys(indice.porEnd).forEach(function (end) {
      var m = RX_POS.exec(String(end).toUpperCase()), p = m ? porCodigo[m[1]] : null, n = m ? Number(m[2]) : 0;
      if (!p || n < 1 || n > p.niveis || Number(m[3]) < 1 || Number(m[3]) > INV.aptosNoNivel(p, n)) { fora++; return; }
      var ehBandeja = p.tipo === 'estante', chave = ehBandeja ? p.codigo + '-' + dois(n) : end;
      var u = unidades[chave] || (unidades[chave] = { codigo: chave, tipo: ehBandeja ? 'bandeja' : 'palete', predio: p.codigo, nivel: n, itens: [], lim: limite(p, n) });
      u.itens = u.itens.concat(indice.porEnd[end]);
    });
    var niveis = {}, bandeja = { limite: LIMITES.bandeja, maior: null, onde: null, completo: true, acima: 0, perto: 0, sem_saber: 0, contadas: 0 };
    var acima = [], perto = [], semDado = 0;
    Object.keys(unidades).sort().forEach(function (k) {
      var u = unidades[k], w = pesoDe(u.itens);
      if (!u.lim) return;   /* (o chão do porta-palete: sem limite) */
      var g = u.tipo === 'bandeja' ? bandeja : (niveis[u.nivel] || (niveis[u.nivel] = { nivel: u.nivel, limite: u.lim.kg, maior: null, onde: null, completo: true, acima: 0, perto: 0, sem_saber: 0, contadas: 0 }));
      g.contadas++;
      /* (Codex #1434) um só sem o peso inteiro deixa o maior do grupo como mínimo — ele pode ser o mais pesado */
      if (!w.completo) { g.sem_saber++; g.completo = false; }
      if (w.sem_dado) { semDado++; return; }
      var linha = { codigo: u.codigo, tipo: u.tipo, nivel: u.nivel, kg: w.kg, completo: w.completo, sem_peso: w.sem_peso, limite: u.lim.kg };
      if (w.kg > u.lim.kg + 0.000001) { g.acima++; acima.push(linha); }   /* (a soma de decimais erra na última casa — Codex #1435) */   /* (o peso que falta só aumenta: o mínimo acima do limite está acima) */
      else if (w.completo && w.kg > u.lim.kg * PERTO) { g.perto++; perto.push(linha); }
      if (g.maior === null || w.kg > g.maior) { g.maior = w.kg; g.onde = u.codigo; }
    });
    var ordem = function (a, b) { return (b.kg / b.limite) - (a.kg / a.limite) || (a.codigo < b.codigo ? -1 : 1); };
    acima.sort(ordem); perto.sort(ordem);
    return { niveis: Object.keys(niveis).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return niveis[n]; }),
      bandeja: bandeja, acima: acima, perto: perto, sem_dado: semDado, fora_da_planta: fora };
  }

  /* ── o HTML ── */
  function maiorTexto(g) {
    if (g.maior === null) return g.contadas ? '—' : 'nada contado';
    return (g.completo ? '' : 'pelo menos ') + kg(g.maior);
  }
  /* o que fica embaixo do maior: onde ele está, e os que não se sabe (um deles pode ser maior) */
  function embaixo(g) {
    var l = [];
    if (g.onde) l.push(g.onde);
    if (g.sem_saber) l.push(g.sem_saber + ' sem saber');
    return l.length ? '<small>' + esc(l.join(' · ')) + '</small>' : '';
  }
  function tabelaHtml(r) {
    if (!r) return '';
    var cab = '<thead><tr><th>Onde</th><th>Maior hoje</th><th>Limite</th><th>Acima</th></tr></thead>';
    var linhas = r.niveis.map(function (g) {
      return '<tr><td>Nível ' + esc(dois(g.nivel)) + '<small>palete</small></td><td><b>' + esc(maiorTexto(g)) + '</b>' + embaixo(g) + '</td>' +
        '<td>' + esc(kg(g.limite)) + '</td><td' + (g.acima ? ' class="pw-acima"' : '') + '>' + esc(String(g.acima)) + '</td></tr>';
    });
    var b = r.bandeja;
    linhas.push('<tr><td>Bandeja<small>estante</small></td><td><b>' + esc(maiorTexto(b)) + '</b>' + embaixo(b) + '</td>' +
      '<td>' + esc(kg(b.limite)) + '</td><td' + (b.acima ? ' class="pw-acima"' : '') + '>' + esc(String(b.acima)) + '</td></tr>');
    return '<table class="rr-tab pw-tab">' + cab + '<tbody>' + linhas.join('') + '</tbody></table>';
  }
  function listaHtml(l, titulo, mod) {
    if (!l.length) return '';
    var itens = l.slice(0, MAX_LISTA).map(function (x) {
      var link = x.tipo === 'palete' && mod ? '<a href="' + esc(mod) + '/localizacao?pos=' + encodeURIComponent(x.codigo) + '">' + esc(x.codigo) + '</a>' : esc(x.codigo + (x.tipo === 'bandeja' ? ' (bandeja)' : ''));
      return '<li>' + link + ' — <b>' + esc((x.completo ? '' : 'pelo menos ') + kg(x.kg)) + '</b> de ' + esc(kg(x.limite)) +
        ' (' + pct(x) + ')' + (x.sem_peso ? ' · ' + x.sem_peso + (x.sem_peso === 1 ? ' produto sem peso' : ' produtos sem peso') : '') + '</li>';
    }).join('');
    return '<h3>' + esc(titulo) + '</h3><ul class="pw-lista">' + itens + '</ul>' + (l.length > MAX_LISTA ? '<div class="rl-nota">e mais ' + (l.length - MAX_LISTA) + '.</div>' : '');
  }
  function acimaHtml(r, mod) {
    if (!r) return '';
    return listaHtml(r.acima, '⛔ Acima do limite', mod) + listaHtml(r.perto, '🟠 Perto do limite (mais de 85%)', mod) ||
      '<div class="msg">Nenhum palete nem bandeja acima de 85% do limite, entre os que têm o peso.</div>';
  }
  function notasHtml(r, op) {
    var o = op || {}, n = [];
    if (o.falta) n.push('⚠️ O estoque contado da ' + o.falta + ' não carregou: sem ele o peso das posições do galpão não se diz.');
    if (o.pesosErro) n.push('⚖️ ' + o.pesosErro);
    if (r) {
      var semSaber = r.niveis.reduce(function (s, g) { return s + g.sem_saber; }, r.bandeja.sem_saber);
      if (semSaber) n.push(semSaber + (semSaber === 1 ? ' palete ou bandeja tem' : ' paletes ou bandejas têm') + ' produto sem peso no cadastro do Bling (ou os pesos não leram): o peso deles é um mínimo, e o maior do nível onde estão vira "pelo menos".');
      if (r.fora_da_planta) n.push(r.fora_da_planta + (r.fora_da_planta === 1 ? ' posição contada não está' : ' posições contadas não estão') + ' na planta de agora — fora da conta.');
    }
    n.push('Os limites (o dono, 21/12 — sem plaqueta de carga): porta-palete, por palete, o chão sem limite, o nível 02 até 1.300 kg, o 03 até 900 kg, o 04 até 800 kg, o 05 até 700 kg e do 06 pra cima até 600 kg; estante, até 50 kg por bandeja. O peso é o do cadastro do Bling × o que está contado, das duas empresas.');
    return n.map(function (t) { return '<div class="rl-nota">' + esc(t) + '</div>'; }).join('');
  }

  var api = { LIMITES: LIMITES, PERTO: PERTO, MAX_LISTA: MAX_LISTA, limite: limite, pesoDe: pesoDe, analisar: analisar, tabelaHtml: tabelaHtml, acimaHtml: acimaHtml, notasHtml: notasHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.RelatorioPeso = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
