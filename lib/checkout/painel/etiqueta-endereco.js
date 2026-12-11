/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   ETIQUETA DE ENDEREÇO DO GALPÃO (30/11/2026) — roda no NAVEGADOR (a tela de endereços injeta este arquivo) e no Node
   (os testes). O dono perguntou "como empresas grandes fazem": endereço GRANDE pra ler de longe, código de barras pra
   bipar, SETA pra dizer se a posição é acima ou abaixo da etiqueta, e o NÍVEL em destaque.

   Por que a etiqueta é DESENHADA (canvas) e vai pra Zebra como IMAGEM (^GFA), e não como texto ZPL: a etiqueta de
   10x15 vai DEITADA na viga, então o conteúdo precisa sair girado — com imagem, o que a tela mostra na prévia é
   exatamente o que a Zebra imprime (a mesma matriz de pontos), sem depender das fontes da impressora nem de acertar
   coordenada girada às cegas. Impressora de 203 dpi = 8 pontos por mm (a mesma conta da etiqueta de produto, ^PW320
   pra 40 mm).

   Peças puras (testadas no Node): code128 (o desenho das barras), zplDeBits (a imagem → ^GFA com a compressão ASCII da
   própria Zebra), girar (a etiqueta deitada → a orientação do rolo). desenhar(ctx…) só existe com canvas (navegador).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  /* as larguras (barra, espaço, barra…) de cada símbolo do Code 128, valores 0–106 (106 = parada) */
  var C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
    '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
    '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
    '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
    '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];

  /* texto (ASCII 32–126) → string de módulos '1' (barra) / '0' (espaço), conjunto B, com o dígito verificador.
     `curto`: os dígitos do FIM (em número par, 4 ou mais) vão no conjunto C, 2 por símbolo — o que faz o código da etiqueta
     pequena (LOC-G030201) caber em 4 cm com a barra de 2 pontos (01/12; a mesma barra da etiqueta de produto) */
  function code128(texto, curto) {
    var s = String(texto == null ? '' : texto);
    if (!s.length) throw new Error('code128: texto vazio');
    var cauda = curto ? (/\d+$/.exec(s) || [''])[0] : '';
    if (cauda.length % 2) cauda = cauda.slice(1);
    if (cauda.length < 4) cauda = '';
    var corpo = s.slice(0, s.length - cauda.length);
    var vals = [corpo.length ? 104 : 105];
    for (var i = 0; i < corpo.length; i++) {
      var c = corpo.charCodeAt(i);
      if (c < 32 || c > 126) throw new Error('code128: caractere fora do conjunto B');
      vals.push(c - 32);
    }
    if (cauda.length) {
      if (corpo.length) vals.push(99);   /* CODE C */
      for (var d = 0; d < cauda.length; d += 2) vals.push(Number(cauda.substr(d, 2)));
    }
    var soma = vals[0];   /* o início (104 = B, 105 = C) conta com peso 1 */
    for (var j = 1; j < vals.length; j++) soma += vals[j] * j;
    vals.push(soma % 103);
    vals.push(106);
    var out = '';
    for (var k = 0; k < vals.length; k++) {
      var w = C128[vals[k]];
      for (var t = 0; t < w.length; t++) out += (t % 2 === 0 ? '1' : '0').repeat(Number(w[t]));
    }
    return out;
  }

  /* ── a imagem → ZPL ──
     bits: Uint8Array (ou array) com 1 = ponto preto, linha a linha, `largura` múltiplo de 8.
     Compressão ASCII da Zebra (ZPL II, ^GFA): G..Y = repete 1..19 vezes; g..z = 20, 40 … 400; "," completa a linha com 0;
     "!" completa com F; ":" repete a linha de cima. Etiqueta é quase toda branca: cai de ~240 KB pra poucos KB. */
  var CONT_BAIXO = 'GHIJKLMNOPQRSTUVWXY';      /* 1..19 */
  var CONT_ALTO = 'ghijklmnopqrstuvwxyz';      /* 20, 40 … 400 */
  function contagem(n) {
    var s = '';
    while (n >= 400) { s += 'z'; n -= 400; }
    if (n >= 20) { s += CONT_ALTO[Math.floor(n / 20) - 1]; n %= 20; }
    if (n > 0) s += CONT_BAIXO[n - 1];
    return s;
  }
  function linhaHex(bits, largura, y) {
    var h = '', base = y * largura;
    for (var x = 0; x < largura; x += 4) {
      var v = (bits[base + x] ? 8 : 0) | (bits[base + x + 1] ? 4 : 0) | (bits[base + x + 2] ? 2 : 0) | (bits[base + x + 3] ? 1 : 0);
      h += v.toString(16).toUpperCase();
    }
    return h;
  }
  function comprimirLinha(h) {
    var fim = h.length;
    var cauda = '';
    if (/0+$/.test(h)) { fim = h.search(/0+$/); cauda = ','; }
    else if (/F+$/.test(h)) { fim = h.search(/F+$/); cauda = '!'; }
    var s = '';
    for (var i = 0; i < fim;) {
      var c = h[i], n = 1;
      while (i + n < fim && h[i + n] === c) n++;
      s += (n >= 3 ? contagem(n) + c : c.repeat(n));
      i += n;
    }
    return s + cauda;
  }
  function zplDeBits(bits, largura, altura) {
    if (largura % 8) throw new Error('zplDeBits: a largura tem que ser múltiplo de 8');
    var porLinha = largura / 8, total = porLinha * altura;
    var dados = '', anterior = null;
    for (var y = 0; y < altura; y++) {
      var h = linhaHex(bits, largura, y);
      if (h === anterior) { dados += ':'; continue; }
      dados += comprimirLinha(h);
      anterior = h;
    }
    return '^XA^PW' + largura + '^LL' + altura + '^LH0,0^FO0,0^GFA,' + total + ',' + total + ',' + porLinha + ',' + dados + '^FS^XZ';
  }

  /* a etiqueta deitada (W x H) → a orientação do rolo (H de largura, W de comprimento): 90° no sentido horário */
  function girar(bits, W, H) {
    var out = new Uint8Array(W * H);
    for (var y = 0; y < W; y++) for (var x = 0; x < H; x++) out[y * H + x] = bits[(H - 1 - x) * W + y];
    return out;
  }

  /* o rolo tem 100 mm (800 pontos) de largura; 10x15 sai deitada (girada), 10x5 já sai deitada; a PLACA DE COLUNA é a
     10x15 em pé (todos os níveis de um prédio, pro estoquista bipar do chão — o dono viu galpão fazendo assim) */
  var TAMANHOS = {
    '10x15': { W: 1200, H: 800, girar: true },
    '10x5': { W: 800, H: 400, girar: false },
    'placa': { W: 800, H: 1200, girar: false },
    /* a BANDEJA da estante (01/12, o dono: "um formato tipo de etiqueta de produto"): 4×2,5 cm, o rolo da etiqueta de
       produto (^PW320 ^LL200), sai na impressora da etiqueta de produto */
    '4x2.5': { W: 320, H: 200, girar: false },
  };

  /* o código de barras CURTO da etiqueta pequena: LOC- + o endereço sem os hífens do meio (LOC-G030201) — o mesmo
     endereço; lib/galpao-enderecos.ler aceita (só com o LOC- na frente) */
  function barrasCurto(codigo) { return 'LOC-' + String(codigo).replace(/-/g, ''); }

  /* endereços → placas de coluna. 01/12 — o dono, com a placa do D-06 na mão (4 níveis × 2 paletes = 8 códigos juntos):
     "olha como fica apertado. correndo o risco de bipar errado"; mostrou a de um galpão profissional ("pra não colocar
     tudo junto, eles botam uma na esquerda lateral, e outra na lateral direita também") e escolheu: UMA PLACA POR LADO.
     Cada placa é UMA COLUNA de paletes do prédio (um apartamento): um código por nível, de CIMA pra baixo como a
     estrutura — nunca dois códigos do mesmo nível juntos. No porta-palete de 2 paletes a do 01 é a "PALETE DA ESQUERDA"
     (vai no poste da esquerda; a seta → aponta pro palete) e a do 02 a "PALETE DA DIREITA" (poste da direita, seta ←).
     No máximo 3 CÓDIGOS por placa (o dono, vendo a de 4: "deixa mais espaçado, faz máximo placa com 3 cód de barras. não
     4. acho que evita bipagem errada"); passou disso, sai em PARTES, enchendo de CIMA pra baixo de 3 em 3 — o que sobra
     vai pra etiqueta seguinte NO MESMO DESENHO (4 níveis = 3 + 1, não 2 + 2). O dono: "não é melhor, quando passar 1 a
     mais só pra outra etiqueta, seguir o padrãozinho das 3 etiquetas mesmo? o estoquista pode cortar com o estilete […]
     senão vai ficar muito estranho, muitos tamanhos diferentes" → { ok, placas } */
  var PLACA_MAX_NIVEIS = 3;
  function repartirPlaca(niveis) {
    var partes = [];
    for (var pos = 0; pos < niveis.length; pos += PLACA_MAX_NIVEIS) partes.push(niveis.slice(pos, pos + PLACA_MAX_NIVEIS));
    return partes;
  }
  function doisDigitos(n) { return String(n).padStart(2, '0'); }
  function agruparPlacas(enderecos) {
    var mapa = {}, ordem = [];
    for (var i = 0; i < (enderecos || []).length; i++) {
      var e = enderecos[i];
      var k = e.rua + '-' + doisDigitos(e.predio);   /* o prédio como no código (A-03) */
      if (!mapa[k]) { mapa[k] = { rua: e.rua, predio: e.predio, tipo: e.tipo, aptos: {}, lista: [] }; ordem.push(k); }
      var ap = Number(e.apto) || 1;
      if (!mapa[k].aptos[ap]) { mapa[k].aptos[ap] = []; mapa[k].lista.push(ap); }
      mapa[k].aptos[ap].push({ nivel: e.nivel, seta: e.seta, codigos: [e.codigo] });
    }
    var placas = [];
    for (var j = 0; j < ordem.length; j++) {
      var pl = mapa[ordem[j]], aptos = pl.lista.slice().sort(function (a, b) { return a - b; });
      /* "esquerda"/"direita" só quando o que veio é o prédio de 2 paletes inteiro (01 e 02); fora disso a placa diz o
         número do apartamento — nunca afirma um lado que os endereços recebidos não provam */
      var par = pl.tipo !== 'estante' && aptos.length === 2 && aptos[0] === 1 && aptos[1] === 2;
      for (var a = 0; a < aptos.length; a++) {
        var apto = aptos[a], linhas = pl.aptos[apto];
        linhas.sort(function (x, y) { return y.nivel - x.nivel || (x.codigos[0] < y.codigos[0] ? -1 : x.codigos[0] > y.codigos[0] ? 1 : 0); });
        var partes = repartirPlaca(linhas);
        var titulo = par ? (apto === 1 ? 'PALETE DA ESQUERDA' : 'PALETE DA DIREITA') : (pl.tipo !== 'estante' || aptos.length > 1 ? 'APARTAMENTO ' + doisDigitos(apto) : '');
        var lado = pl.tipo === 'estante' ? null : (apto === 1 ? 'esquerda' : (par ? 'direita' : null));
        for (var p = 0; p < partes.length; p++) {
          placas.push({ rua: pl.rua, predio: pl.predio, tipo: pl.tipo, codigo: pl.rua + '-' + doisDigitos(pl.predio), apto: apto,
            titulo: titulo, lado: lado, parte: p + 1, partes: partes.length, niveis: partes[p] });
        }
      }
    }
    return { ok: true, placas: placas };
  }

  /* a PRIMEIRA IMPRESSÃO (01/12 — o dono: "pra 1ª impressão, tem algum atalho rápido que já venha o que preciso? Já as
     etiquetinhas do prédio pra colar na coluna e as etiquetas de longarina pra saírem já tudo de uma vez?"). Os endereços
     de uma rua → a FILA na ordem de colar, prédio por prédio: a(s) placa(s) de coluna dele e, em seguida, as posições.
     Porta-palete: a posição sai na 10×15 (o mesmo rolo da placa — as duas vão intercaladas na Zebra); estante: na
     pequena 4×2,5 (a impressora da etiqueta de produto).
     opc = { placaPalete, posPalete, posEstante, placaEstante } (só `true` liga)
     → { ok, fila: [{ tamanho, item }], total: { placas, grandes, pequenas } } | { ok: false, erro }
     (fila vazia = a rua não tem nada do que foi marcado) */
  function filaPrimeira(enderecos, opc) {
    var o = opc || {}, porPredio = {}, ordem = [], fila = [], total = { placas: 0, grandes: 0, pequenas: 0 };
    for (var i = 0; i < (enderecos || []).length; i++) {
      var e = enderecos[i], k = e.rua + '-' + String(e.predio).padStart(2, '0');
      if (!porPredio[k]) { porPredio[k] = []; ordem.push(k); }
      porPredio[k].push(e);
    }
    for (var j = 0; j < ordem.length; j++) {
      var lista = porPredio[ordem[j]], est = lista[0].tipo === 'estante';
      if ((est ? o.placaEstante : o.placaPalete) === true) {
        var pls = agruparPlacas(lista).placas;
        for (var p = 0; p < pls.length; p++) { fila.push({ tamanho: 'placa', item: pls[p] }); total.placas++; }
      }
      if ((est ? o.posEstante : o.posPalete) !== true) continue;
      for (var t = 0; t < lista.length; t++) {
        if (!est) { fila.push({ tamanho: '10x15', item: lista[t] }); total.grandes++; continue; }
        if (!cabePequena(lista[t].codigo)) return { ok: false, erro: lista[t].codigo + ' não cabe na etiqueta pequena (4×2,5): rua de duas letras — imprima essa rua pelo mapa, na 10×5 ou na 10×15' };
        fila.push({ tamanho: '4x2.5', item: lista[t] }); total.pequenas++;
      }
    }
    return { ok: true, fila: fila, total: total };   /* fila vazia = essa rua não tem nada do que foi marcado (quem chama decide) */
  }

  /* um código de barras com o módulo dado, centrado em [x0, x0+larg]; `curto` = os dígitos do fim no conjunto C */
  function barras(ctx, texto, x0, larg, y, h, mod, curto) {
    var mods = code128(texto, curto);
    var bw = mods.length * mod, bx = x0 + Math.floor((larg - bw) / 2);
    for (var i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx + i * mod, y, mod, h);
    return bw;
  }
  function triangulo(ctx, cx, topo, base, meia, paraBaixo) {
    ctx.beginPath();
    if (paraBaixo) { ctx.moveTo(cx - meia, topo); ctx.lineTo(cx + meia, topo); ctx.lineTo(cx, base); }
    else { ctx.moveTo(cx, topo); ctx.lineTo(cx + meia, base); ctx.lineTo(cx - meia, base); }
    ctx.closePath(); ctx.fill();
  }

  /* a placa de coluna (800 x 1200, em pé). A 1ª etiqueta do lado leva o cabeçalho com o prédio e a faixa do lado (com a
     seta); depois, um ESPAÇO por nível (seta + N#, o código escrito e as barras embaixo dele), sempre do mesmo
     tamanho — cabem 3 — com branco entre um código e o outro.
     01/12 — a CONTINUAÇÃO (parte 2 em diante) não repete o cabeçalho. O dono: "não colocar tipo prédio D-06 em todas as
     placas de prédio, só em uma, pois o estoquista pode cortar a sobra, e o resto vem colando embaixo. vai parecer que é
     tudo uma só coisa, apesar de ter impresso em 2 ou mais etiquetas". Ela começa DIRETO no 1º código (com a linha que
     separa do nível de cima) e segue com os espaços no mesmo tamanho da 1ª. Onde sobra etiqueta em branco vem a linha
     tracejada "CORTE AQUI": cortou no estilete, colou embaixo da 1ª, vira uma tira só.
     01/12 (2) — a linha que diz de quem é a continuação saiu do ALTO e foi pro RODAPÉ, abaixo do corte. O dono: "onde tá
     prédio d-01 apartamento 01 parte 2-2, tira do topo, deixa lá embaixo no rodapé (senão o estoquista vai ter que cortar
     também o alto da etiqueta do prédio quando mais de 1 folha de etiqueta)". Solta, a continuação ainda diz de quem é;
     cortada, a sobra leva o texto embora.
     E o N# com a setinha fica na MESMA ALTURA do código de barras (o dono: "deixa centralizado a altura entre o cód de
     barras e a abreviatura do Nível e sua setinha. veja que um tá mais acima do que o outro"): os dois blocos — seta + N#
     e código escrito + barras — com o mesmo centro. */
  /* 01/12 — TUDO O QUE IMPORTA NOS 8 CM DO MEIO. O dono: "tenta deixar um pouco mais justo o enquadre na etiqueta, porque
     tem coluna um pouco no limite. acho que dava pra centralizar tudo em 8 cm. o resto fica só complemento, enfeite na
     etiqueta […] aí não tem erro de colar na coluna e acabar passando". O texto, a seta, o N# e as barras ficam entre
     x = 80 e x = 720 (PLACA_MARGEM = 1 cm de cada lado); só a faixa preta do cabeçalho vai de ponta a ponta. Pra caber sem
     afinar a barra (3 pontos), o código de barras é o CURTO (LOC-D060401 — o mesmo endereço; lib/galpao-enderecos.ler lê
     os dois). Todo texto encolhe até caber na largura dele (o Arial Black do notebook é mais largo que o do teste). */
  var PLACA_BARRA_MAX = 112, PLACA_TOPO_CONTINUA = 12, PLACA_MARGEM = 80, PLACA_COD_MAX = 90, PLACA_FAIXA = 128, PLACA_FAIXA_SETA = 184, PLACA_LINHA1 = 66;
  /* a maior fonte (até `max`, nunca abaixo de `min`) em que o texto cabe em `largura` — e deixa ela no contexto */
  function fonteQueCabe(ctx, texto, familia, max, min, largura) {
    var px = max;
    ctx.font = 'bold ' + px + 'px ' + familia;
    while (px > min && ctx.measureText(texto).width > largura) { px -= 2; ctx.font = 'bold ' + px + 'px ' + familia; }
    return px;
  }
  function desenharPlaca(ctx, placa) {
    var W = 800, H = 1200, m = PLACA_MARGEM, util = W - 2 * m;
    var FONTE = '"Arial Black", "Arial Bold", Arial, Helvetica, sans-serif', COMUM = 'Arial, Helvetica, sans-serif';
    var continua = placa.parte > 1;
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    var total = 0;
    for (var a = 0; a < placa.niveis.length; a++) total += placa.niveis[a].codigos.length;
    /* onde começam os espaços na 1ª etiqueta (com a faixa do lado ou sem ela) — é isso que dá o tamanho do espaço, igual
       em todas as etiquetas do mesmo lado */
    var topoCheia = placa.titulo ? 170 + PLACA_FAIXA + 12 : 182, topo = topoCheia;
    if (continua) {
      topo = PLACA_TOPO_CONTINUA;
    } else {
      ctx.fillRect(0, 0, W, 170);                                   /* a faixa preta, de ponta a ponta: é só enfeite */
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
      /* 02/12 — sem o "PARTE 1 DE 2" no cabeçalho (o dono: "isso de parte 1 de 2 tem que tirar!!!"): a continuação é colada
         embaixo e vira uma tira só; quem diz de quem ela é, enquanto está solta, é o rodapé DELA (que sai no corte) */
      var linha1 = (placa.tipo === 'estante' ? 'ESTANTE' : 'PORTA-PALETE') + ' · RUA ' + placa.rua;
      /* 02/12 (2) — o dono, vendo a prévia: "Porta Palete Rua C tem que centralizar e deixa menos longe de distância de PRÉDIO
         C-01". As duas linhas do cabeçalho ficam NO MEIO da etiqueta, e a de cima desce pra perto da de baixo (a base dela
         em PLACA_LINHA1; a letra maiúscula do PRÉDIO começa perto de 89) */
      ctx.textAlign = 'center';
      fonteQueCabe(ctx, linha1, COMUM, 30, 14, util - 8);
      ctx.fillText(linha1, W / 2, PLACA_LINHA1);
      fonteQueCabe(ctx, 'PRÉDIO ' + placa.codigo, FONTE, 88, 30, util - 8);
      ctx.fillText('PRÉDIO ' + placa.codigo, W / 2, 152);
      ctx.fillStyle = '#000';
      /* a faixa que diz de qual coluna de paletes é a placa e, quando ela tem lado, a SETA apontando pro palete: a da
         esquerda vai no poste da esquerda (o palete fica à direita do poste: →); a da direita, no poste da direita (←) */
      if (placa.titulo) {
        /* 02/12 — MAIS RESPIRO na faixa do lado (o dono, com o desenho dele: "olha como dei um espaçamentozinho melhor pra
           setinha e o escrito PALETE DA DIREITA, fica melhor também"): a faixa ficou mais alta (PLACA_FAIXA: a seta e o
           texto soltos do cabeçalho preto e da linha de baixo) e o texto guarda distância da seta (PLACA_FAIXA_SETA) */
        var fy = 170, fh = PLACA_FAIXA, cy = fy + fh / 2, naDireita = placa.lado === 'direita';
        ctx.fillRect(m, fy + fh - 6, util, 6);
        if (placa.lado) {
          var sx = naDireita ? m + 10 : W - m - 150;
          ctx.fillRect(sx + (naDireita ? 50 : 0), cy - 11, 90, 22);                           /* a haste */
          ctx.beginPath();
          if (naDireita) { ctx.moveTo(sx, cy); ctx.lineTo(sx + 56, cy - 34); ctx.lineTo(sx + 56, cy + 34); }
          else { ctx.moveTo(sx + 140, cy); ctx.lineTo(sx + 84, cy - 34); ctx.lineTo(sx + 84, cy + 34); }
          ctx.closePath(); ctx.fill();
        }
        ctx.textAlign = naDireita ? 'right' : 'left';
        fonteQueCabe(ctx, placa.titulo, FONTE, 44, 18, util - 8 - (placa.lado ? PLACA_FAIXA_SETA : 0));   /* sem pisar na seta */
        ctx.fillText(placa.titulo, naDireita ? W - m - 4 : m + 4, cy + 16);
      }
    }
    /* o espaço de cada código: o da etiqueta cheia (3 por etiqueta), tenha esta quantos tiver. Só se vier mais código do
       que cabe (o que agruparPlacas não manda) é que os espaços encolhem pra caber todos */
    var alturaLinha = Math.floor((H - topoCheia - 8) / Math.max(total, PLACA_MAX_NIVEIS)), col = 130;
    var y = topo, larg = util - col;
    for (var i = 0; i < placa.niveis.length; i++) {
      var nv = placa.niveis[i], hNivel = alturaLinha * nv.codigos.length;
      /* a linha que separa do nível de cima — na continuação, também a do 1º nível (o de cima está na etiqueta anterior) */
      if (i || continua) ctx.fillRect(m, y - 5, util, 5);
      /* seta + N# com o MESMO CENTRO do bloco "código escrito + barras" (que fica 6 pontos abaixo do meio do espaço):
         a seta em cima, 12 pontos de respiro, o N# embaixo (a letra maiúscula tem 0,72 da fonte de altura) */
      ctx.textAlign = 'center';
      var pxN = fonteQueCabe(ctx, 'N' + nv.nivel, FONTE, 64, 24, col - 8), altN = Math.round(pxN * 0.72);
      var altSeta = Math.min(70, hNivel / 2 - 10), topoN = Math.round(y + hNivel / 2 + 6 - (altSeta + 12 + altN) / 2);
      ctx.fillText('N' + nv.nivel, m + col / 2, topoN + altSeta + 12 + altN);
      triangulo(ctx, m + col / 2, topoN, topoN + altSeta, 36, nv.seta === 'baixo');
      for (var j = 0; j < nv.codigos.length; j++) {
        var yl = y + j * alturaLinha, cod = nv.codigos[j], curto = barrasCurto(cod);
        /* a barra tem no máximo 10 mm de altura: o que sobra da linha vira ESPAÇO EM BRANCO acima e abaixo — é a
           distância entre um código e o outro que evita bipar o vizinho, não a altura da barra */
        /* 02/12 — O CÓDIGO ESCRITO MAIOR. O dono, com a prévia: "a fonte, o texto, tem espaço sobrando… C-01-04-01 por exemplo,
           tá muito pequeno e tem espaço sobrando pra deixar maior dentro da margem nossa. Reajusta a fonte pra ficar maior".
           A letra vai até PLACA_COD_MAX (era 36; no desenho que ele mandou, perto de 3/4 da largura das barras): a maior que
           cabe na largura das barras (dentro dos 8 cm) e na altura do espaço — o que ela cresce sai do branco de cima e de baixo; a barra continua com a altura e a largura dela. Em
           espaço apertado (mais códigos do que cabem) volta aos 36 de antes. `altC` = a altura da letra maiúscula */
        var pxMax = Math.max(36, Math.min(PLACA_COD_MAX, Math.floor((alturaLinha - PLACA_BARRA_MAX - 90) / 0.72)));
        /* 02/12 (3) — AINDA MAIOR. O dono, com a 1ª linha da etiqueta editada por ele: "ainda acho que dá pra deixar maior, olha a
           edição na 1ª linha que fiz, veja como prefiro que você deixe". No desenho dele o código escrito tem a LARGURA DAS
           BARRAS e as barras são mais altas: a letra vai até PLACA_COD_MAX = 90 e cabe na largura das próprias barras; a
           barra sobe pra PLACA_BARRA_MAX = 112 pontos (14 mm; eram 10). A largura da barra não muda (3 pontos por módulo: é
           o que cabe nos 8 cm). Entre uma barra e a de baixo ainda sobram mais de 2 cm de branco */
        var mods = code128(curto, true).length;
        var mod = Math.max(2, Math.min(3, Math.floor(larg / (mods + 20))));
        var altC = Math.round(fonteQueCabe(ctx, cod, COMUM, pxMax, 16, Math.min(larg - 8, mods * mod)) * 0.72), reserva = altC + 22;
        var hBarra = Math.min(alturaLinha - reserva - 12, PLACA_BARRA_MAX), folga = Math.floor((alturaLinha - reserva - hBarra) / 2);
        ctx.fillText(cod, m + col + larg / 2, yl + folga + altC + 12);
        barras(ctx, curto, m + col, larg, yl + folga + reserva, hBarra, mod, true);
      }
      y += hNivel;
    }
    /* sobrou etiqueta em branco (mais de 1,5 cm): a linha de corte, logo abaixo do último código */
    if (H - y > 120) {
      for (var x = m; x < W - m; x += 40) ctx.fillRect(x, y + 12, 24, 4);
      ctx.textAlign = 'center'; ctx.font = 'bold 26px ' + COMUM;
      ctx.fillText('CORTE AQUI', W / 2, y + 52);
      /* a continuação diz de quem é no RODAPÉ — na sobra, abaixo do corte (ela sempre tem sobra: não leva o cabeçalho) */
      if (continua) {
        var dono = 'PRÉDIO ' + placa.codigo + (placa.titulo ? ' · ' + placa.titulo : '') + ' · PARTE ' + placa.parte + ' DE ' + placa.partes;
        fonteQueCabe(ctx, dono, COMUM, 28, 14, util - 8);
        ctx.fillText(dono, W / 2, H - 24);
      }
    }
    ctx.restore();
  }

  /* a etiqueta pequena (320 x 200 = 4×2,5 cm): o endereço o maior que couber, a linha "▲ ESTANTE · NÍVEL 02" e o código
     de barras curto com a barra de 2 pontos. A área útil é a da etiqueta de produto (x 20…304: a Zebra come uns 2 mm da
     direita) e as barras ficam com folga de 10 módulos de cada lado */
  /* cabe na pequena? a barra de 2 pontos dentro da área útil (x 20…304) e com 10 módulos (20 pontos) de folga até a borda
     da direita. Rua de DUAS letras não cabe: o curto fica com 145 módulos, 290 pontos (Codex #1033) — a tela recusa e
     manda usar a 10×5 ou a 10×15, em vez de imprimir a barra cortada */
  function cabePequena(codigo) {
    var bw = code128(barrasCurto(codigo), true).length * 2, bx = 20 + Math.floor((284 - bw) / 2);
    return bw <= 284 && bx >= 20 && 320 - (bx + bw) >= 20;
  }
  function desenharPequena(ctx, e) {
    if (!cabePequena(e.codigo)) throw new Error(e.codigo + ' não cabe na etiqueta pequena (4×2,5): rua de duas letras — use a 10×5 ou a 10×15');
    var W = 320, H = 200, x0 = 20, larg = 284;
    var FONTE = '"Arial Black", "Arial Bold", Arial, Helvetica, sans-serif';
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    var px = 62;
    do { ctx.font = 'bold ' + px + 'px ' + FONTE; px -= 2; } while (ctx.measureText(e.codigo).width > larg && px > 16);
    ctx.fillText(e.codigo, x0, 60);
    var dois = function (n) { return String(n).padStart(2, '0'); };
    triangulo(ctx, x0 + 9, 70, 88, 9, e.seta === 'baixo');
    var leg = (e.tipo === 'estante' ? 'ESTANTE' : 'PORTA-PALETE') + ' · NÍVEL ' + dois(e.nivel) + ' · APTO ' + dois(e.apto);
    var pl = 18;
    do { ctx.font = 'bold ' + pl + 'px Arial, Helvetica, sans-serif'; pl -= 1; } while (ctx.measureText(leg).width > larg - 26 && pl > 9);
    ctx.fillText(leg, x0 + 26, 87);
    var txt = barrasCurto(e.codigo), mods = code128(txt, true), mod = 2;
    var bw = mods.length * mod, bx = x0 + Math.floor((larg - bw) / 2);
    for (var i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx + i * mod, 98, mod, 78);
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
    ctx.fillText(txt, x0 + larg / 2, 194);
    ctx.restore();
  }

  /* ── o desenho (só com canvas) ──
     e: { codigo, rua, predio, nivel, apto, tipo, seta } · ctx: CanvasRenderingContext2D de W x H */
  function desenhar(ctx, e, tamanho) {
    if (tamanho === '4x2.5') return desenharPequena(ctx, e);
    var T = TAMANHOS[tamanho] || TAMANHOS['10x15'];
    var W = T.W, H = T.H, g = W === 1200;   /* g = etiqueta grande */
    var FONTE = '"Arial Black", "Arial Bold", Arial, Helvetica, sans-serif';
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    var col = g ? 300 : 170, m = g ? 30 : 15;
    /* a seta */
    var ax = col / 2, aTopo = g ? 40 : 18, aBase = g ? 380 : 190, meia = g ? 120 : 62;
    ctx.beginPath();
    if (e.seta === 'baixo') { ctx.moveTo(ax - meia, aTopo); ctx.lineTo(ax + meia, aTopo); ctx.lineTo(ax, aBase); }
    else { ctx.moveTo(ax, aTopo); ctx.lineTo(ax + meia, aBase); ctx.lineTo(ax - meia, aBase); }
    ctx.closePath(); ctx.fill();
    /* o nível em destaque: bloco preto, número branco */
    var bTopo = g ? 420 : 210, bFim = H - m;
    ctx.fillRect(m, bTopo, col - 2 * m, bFim - bTopo);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold ' + (g ? 44 : 24) + 'px ' + FONTE;
    ctx.fillText('NÍVEL', col / 2, bTopo + (g ? 60 : 32));
    /* o número do nível em destaque, o maior que couber no bloco (nível de 2 dígitos encolhe) */
    var pn = g ? 250 : 130, largN = col - 2 * m - (g ? 16 : 8);
    do { ctx.font = 'bold ' + pn + 'px ' + FONTE; pn -= 6; } while (ctx.measureText(String(e.nivel)).width > largN && pn > 30);
    ctx.fillText(String(e.nivel), col / 2, bFim - (g ? 40 : 18));
    ctx.fillStyle = '#000';
    /* o endereço, o maior que couber */
    var x0 = col + (g ? 30 : 15), larg = W - x0 - m;
    var px = g ? 250 : 140;
    ctx.textAlign = 'left';
    do { ctx.font = 'bold ' + px + 'px ' + FONTE; px -= 4; } while (ctx.measureText(e.codigo).width > larg && px > 20);
    ctx.fillText(e.codigo, x0, g ? 280 : 150);
    /* a legenda */
    var dois = function (n) { return String(n).padStart(2, '0'); };
    var leg = 'RUA ' + e.rua + ' · PRÉDIO ' + dois(e.predio) + ' · NÍVEL ' + dois(e.nivel) + ' · APTO ' + dois(e.apto);
    var pl = g ? 44 : 26;
    do { ctx.font = 'bold ' + pl + 'px Arial, Helvetica, sans-serif'; pl -= 2; } while (ctx.measureText(leg).width > larg && pl > 10);
    ctx.fillText(leg, x0, g ? 350 : 188);
    /* o código de barras: o maior módulo inteiro que cabe, com 10 módulos de margem de cada lado */
    var mods = code128('LOC-' + e.codigo);
    var mod = Math.max(2, Math.floor(larg / (mods.length + 20)));
    var bw = mods.length * mod, bx = x0 + Math.floor((larg - bw) / 2);
    var by = g ? 400 : 205, bh = g ? 300 : 150;
    for (var i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx + i * mod, by, mod, bh);
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + (g ? 34 : 22) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText('LOC-' + e.codigo + (e.tipo === 'estante' ? '  ·  ESTANTE' : '  ·  PORTA-PALETE'), x0 + larg / 2, H - (g ? 40 : 12));
    ctx.restore();
  }

  /* 08/12 — A ETIQUETA DA CAIXA DO CARRINHO DE PICKING (passo 7a do WMS — lib/galpao-carrinhos): o número da caixa o maior que
     couber, num bloco preto (como o nível do endereço — é o que o estoquista procura de longe), o carrinho ao lado e o código
     de barras CAR-1-07 (bipado depois do produto). c: { carrinho, caixa, codigo }. A pequena (4×2,5) na área útil da etiqueta
     de produto (x 20…304), com a barra de 2 pontos */
  function desenharCaixa(ctx, c, tamanho) {
    var FONTE = '"Arial Black", "Arial Bold", Arial, Helvetica, sans-serif';
    var dois = function (n) { return String(n).padStart(2, '0'); };
    var mods = code128(c.codigo), i;
    ctx.save();
    if (tamanho === '4x2.5') {
      var W0 = 320, H0 = 200, x = 20, l = 284;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W0, H0);
      ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.fillRect(x, 8, 96, 82);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      var pq = 72;
      do { ctx.font = 'bold ' + pq + 'px ' + FONTE; pq -= 2; } while (ctx.measureText(dois(c.caixa)).width > 86 && pq > 20);
      ctx.fillText(dois(c.caixa), x + 48, 78);
      ctx.fillStyle = '#000'; ctx.textAlign = 'left';
      ctx.font = 'bold 20px Arial, Helvetica, sans-serif'; ctx.fillText('CAIXA', x + 108, 36);
      ctx.font = 'bold 26px ' + FONTE; ctx.fillText('CARRINHO ' + c.carrinho, x + 108, 76);
      var bw0 = mods.length * 2, bx0 = x + Math.floor((l - bw0) / 2);
      for (i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx0 + i * 2, 100, 2, 74);
      ctx.textAlign = 'center'; ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
      ctx.fillText(c.codigo, x + l / 2, 194);
      ctx.restore();
      return;
    }
    var T = TAMANHOS[tamanho] && tamanho !== 'placa' ? TAMANHOS[tamanho] : TAMANHOS['10x5'];
    var W = T.W, H = T.H, k = W / 800, m = Math.round(20 * k);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    /* o número da caixa: bloco preto à esquerda */
    var col = Math.round(W * 0.36);
    ctx.fillRect(m, m, col - m, H - 2 * m);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(40 * k) + 'px ' + FONTE;
    ctx.fillText('CAIXA', (m + col) / 2, m + Math.round(56 * k));
    var pn = Math.round(H * 0.7), largN = col - m - Math.round(24 * k);
    do { ctx.font = 'bold ' + pn + 'px ' + FONTE; pn -= 4; } while (ctx.measureText(dois(c.caixa)).width > largN && pn > 20);
    ctx.fillText(dois(c.caixa), (m + col) / 2, H - m - Math.round(30 * k));
    /* o carrinho e o código de barras à direita */
    ctx.fillStyle = '#000';
    var x0 = col + Math.round(30 * k), larg = W - x0 - m;
    var txt = 'CARRINHO ' + c.carrinho, pc = Math.round(90 * k);
    ctx.textAlign = 'left';
    do { ctx.font = 'bold ' + pc + 'px ' + FONTE; pc -= 4; } while (ctx.measureText(txt).width > larg && pc > 16);
    ctx.fillText(txt, x0, Math.round(H * 0.27));
    var mod = Math.max(2, Math.floor(larg / (mods.length + 20)));
    var bw = mods.length * mod, bx = x0 + Math.floor((larg - bw) / 2), by = Math.round(H * 0.36), bh = Math.round(H * 0.44);
    for (i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx + i * mod, by, mod, bh);
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(30 * k) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText(c.codigo, x0 + larg / 2, H - m);
    ctx.restore();
  }

  /* 10/12 (WMS v143) — A ETIQUETA DA CAIXA MASTER (LPN — lib/galpao-lpn): o número da caixa num bloco preto (o que se procura
     de longe), "CAIXA MASTER" ao lado e o código de barras CXM-000123 (bipado no 📍 Mapeamento). c: { numero, codigo }. A
     pequena (4×2,5) na área útil da etiqueta de produto (x 20…304), com a barra de 2 pontos, como a do carrinho; a 10×15 com
     o mesmo desenho, maior. A caixa nasce em branco: o SKU e as peças entram no sistema quando ela é bipada.
     11/12 (v153) — a da caixa que já tem conteúdo (a fila 🖨️ do notebook: c.sku, c.pecas, c.endereco) leva o SKU, as peças e a
     posição no lugar do "CAIXA MASTER" (o dono, pra etiquetar o prédio todo com o palete no chão: cada etiqueta diz de qual caixa é) */
  function desenharLpn(ctx, c, tamanho) {
    var FONTE = '"Arial Black", "Arial Bold", Arial, Helvetica, sans-serif';
    var num = String(c.numero), mods = code128(c.codigo, true), i;   /* (os 6 dígitos no conjunto C: cabe na 4×2,5 com a barra de 2 pontos) */
    var com = !!(c && c.sku), info = com ? [String(c.sku), c.pecas ? c.pecas + ' peças' : '', c.endereco ? String(c.endereco) : ''] : null;
    /* o texto na largura `larg`: a letra diminui até caber (de `max` até `min`); não cabendo nem assim, corta com "…" */
    var caber = function (t, larg, max, min) {
      var p = max;
      do { ctx.font = 'bold ' + p + 'px ' + FONTE; p -= 1; } while (ctx.measureText(t).width > larg && p >= min);
      while (ctx.measureText(t).width > larg && t.length > 2) t = t.slice(0, -2) + '…';
      return t;
    };
    ctx.save();
    if (tamanho === '4x2.5') {
      var W0 = 320, H0 = 200, x = 20, l = 284;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W0, H0);
      ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
      ctx.fillRect(x, 8, 130, 82);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      var pq = 64;
      do { ctx.font = 'bold ' + pq + 'px ' + FONTE; pq -= 2; } while (ctx.measureText(num).width > 118 && pq > 14);
      ctx.fillText(num, x + 65, 72);
      ctx.fillStyle = '#000'; ctx.textAlign = 'left';
      if (com) {   /* (v153) o SKU, as peças e a posição ao lado do número */
        [[info[0], 30, 22, 10], [info[1], 56, 18, 10], [info[2], 84, 18, 10]].forEach(function (z) { if (z[0]) ctx.fillText(caber(z[0], l - 142, z[2], z[3]), x + 142, z[1]); });
      } else { ctx.font = 'bold 22px ' + FONTE; ctx.fillText('CAIXA', x + 142, 40); ctx.fillText('MASTER', x + 142, 72); }
      var bw0 = mods.length * 2, bx0 = x + Math.floor((l - bw0) / 2);
      for (i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx0 + i * 2, 100, 2, 74);
      ctx.textAlign = 'center'; ctx.font = 'bold 15px Arial, Helvetica, sans-serif';
      ctx.fillText(c.codigo, x + l / 2, 194);
      ctx.restore();
      return;
    }
    var T = TAMANHOS['10x15'], W = T.W, H = T.H, k = W / 800, m = Math.round(20 * k);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    /* o número da caixa: bloco preto à esquerda */
    var col = Math.round(W * 0.42);
    ctx.fillRect(m, m, col - m, H - 2 * m);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(40 * k) + 'px ' + FONTE;
    ctx.fillText('CAIXA Nº', (m + col) / 2, m + Math.round(56 * k));
    var pn = Math.round(H * 0.5), largN = col - m - Math.round(24 * k);
    do { ctx.font = 'bold ' + pn + 'px ' + FONTE; pn -= 4; } while (ctx.measureText(num).width > largN && pn > 20);
    ctx.fillText(num, (m + col) / 2, H - m - Math.round(40 * k));
    /* "CAIXA MASTER" e o código de barras à direita */
    ctx.fillStyle = '#000';
    var x0 = col + Math.round(30 * k), larg = W - x0 - m, pc = Math.round(80 * k);
    ctx.textAlign = 'left';
    if (com) {   /* (v153) o SKU grande; embaixo, as peças e a posição */
      ctx.fillText(caber(info[0], larg, Math.round(80 * k), 16), x0, Math.round(H * 0.14));
      var linha2 = [info[1], info[2]].filter(Boolean).join(' · ');
      if (linha2) ctx.fillText(caber(linha2, larg, Math.round(48 * k), 14), x0, Math.round(H * 0.26));
    } else {
      do { ctx.font = 'bold ' + pc + 'px ' + FONTE; pc -= 4; } while (ctx.measureText('MASTER').width > larg && pc > 16);
      ctx.fillText('CAIXA', x0, Math.round(H * 0.14)); ctx.fillText('MASTER', x0, Math.round(H * 0.26));
    }
    var mod = Math.max(2, Math.floor(larg / (mods.length + 20)));
    var bw = mods.length * mod, bx = x0 + Math.floor((larg - bw) / 2), by = Math.round(H * 0.34), bh = Math.round(H * 0.5);
    for (i = 0; i < mods.length; i++) if (mods[i] === '1') ctx.fillRect(bx + i * mod, by, mod, bh);
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(30 * k) + 'px Arial, Helvetica, sans-serif';
    ctx.fillText(c.codigo, x0 + larg / 2, H - m);
    ctx.restore();
  }

  /* o canvas → bits (1 = preto) NA ORIENTAÇÃO DO ROLO (a 10x15 deitada sai girada) → { bits, W, H }. É a imagem que a
     Zebra recebe; o PDF das etiquetas (pdf-etiquetas.js) usa a mesma */
  function bitsDoCanvas(ctx, tamanho) {
    var T = TAMANHOS[tamanho] || TAMANHOS['10x15'];
    var img = ctx.getImageData(0, 0, T.W, T.H).data;
    var bits = new Uint8Array(T.W * T.H);
    for (var i = 0, p = 0; p < bits.length; i += 4, p++) {
      var lum = 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
      bits[p] = lum < 160 ? 1 : 0;
    }
    if (T.girar) return { bits: girar(bits, T.W, T.H), W: T.H, H: T.W };
    return { bits: bits, W: T.W, H: T.H };
  }
  /* … → ZPL */
  function zplDoCanvas(ctx, tamanho) {
    var b = bitsDoCanvas(ctx, tamanho);
    return zplDeBits(b.bits, b.W, b.H);
  }

  var api = { cabePequena: cabePequena, barrasCurto: barrasCurto, code128: code128, zplDeBits: zplDeBits, girar: girar, desenhar: desenhar, desenharPlaca: desenharPlaca, desenharCaixa: desenharCaixa, desenharLpn: desenharLpn, agruparPlacas: agruparPlacas, filaPrimeira: filaPrimeira, zplDoCanvas: zplDoCanvas, bitsDoCanvas: bitsDoCanvas, TAMANHOS: TAMANHOS, contagem: contagem, PLACA_MAX_NIVEIS: PLACA_MAX_NIVEIS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.EtiquetaEndereco = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
