/* ESTEIRA — A PLANILHA: GERAR E LER O XLSX (Toolbox 2.1.66, 29/12/2026), tirado do ct-esteira.js, que tinha passado de 4.000 linhas (o teto da casa é ~3.000; Codex A343).
   As funções são as mesmas, sem mudar uma linha: fazer o arquivo (zip e XML, sem biblioteca), ler a planilha que a pessoa sobe e os números dela.
   Não conhece a tela nem o Bling. */
(function (raiz) {
  'use strict';

  /* ---- mini gerador de XLSX (sem bibliotecas) ---- */

  var tabelaCrc = (function () {
    var c, t = [];
    for (var n = 0; n < 256; n++) {
      c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = tabelaCrc[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function numLE(v, nBytes) {
    var out = new Uint8Array(nBytes);
    for (var i = 0; i < nBytes; i++) { out[i] = v & 0xFF; v = Math.floor(v / 256); }
    return out;
  }

  function zipSemCompressao(arquivos) { // [{nome, texto}]
    var enc = new TextEncoder();
    var partes = [];
    var centrais = [];
    var offset = 0;
    arquivos.forEach(function (f) {
      var nome = enc.encode(f.nome);
      var dados = enc.encode(f.texto);
      var crc = crc32(dados);
      var cab = [];
      cab.push(numLE(0x04034b50, 4), numLE(20, 2), numLE(0x0800, 2), numLE(0, 2),
        numLE(0, 2), numLE(0, 2), numLE(crc, 4), numLE(dados.length, 4),
        numLE(dados.length, 4), numLE(nome.length, 2), numLE(0, 2));
      var cabecalho = concatBytes(cab);
      partes.push(cabecalho, nome, dados);
      centrais.push({ nome: nome, crc: crc, tam: dados.length, off: offset });
      offset += cabecalho.length + nome.length + dados.length;
    });
    var inicioCentral = offset;
    centrais.forEach(function (c) {
      var e = concatBytes([numLE(0x02014b50, 4), numLE(20, 2), numLE(20, 2), numLE(0x0800, 2),
        numLE(0, 2), numLE(0, 2), numLE(0, 2), numLE(c.crc, 4), numLE(c.tam, 4), numLE(c.tam, 4),
        numLE(c.nome.length, 2), numLE(0, 2), numLE(0, 2), numLE(0, 2), numLE(0, 2),
        numLE(0, 4), numLE(c.off, 4)]);
      partes.push(e, c.nome);
      offset += e.length + c.nome.length;
    });
    var fim = concatBytes([numLE(0x06054b50, 4), numLE(0, 2), numLE(0, 2),
      numLE(centrais.length, 2), numLE(centrais.length, 2),
      numLE(offset - inicioCentral, 4), numLE(inicioCentral, 4), numLE(0, 2)]);
    partes.push(fim);
    return new Blob(partes, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function concatBytes(lista) {
    var total = 0;
    lista.forEach(function (a) { total += a.length; });
    var out = new Uint8Array(total);
    var p = 0;
    lista.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;')
      .split('"').join('&quot;').split("'").join('&apos;');
  }

  function colLetra(n) { // 0 -> A
    var s = '';
    n++;
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; }
    return s;
  }

  function chaveMk(texto) {
    var limpo = String(texto || '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return 'MK_' + (limpo || 'X');
  }

  function precoNum(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    /* Codex #238 (P1): "99.90" digitado com PONTO decimal (inputmode=decimal permite) era
       lido como milhar e virava 9990 — e ia pro marketplace 100x maior. Sem virgula e com
       um unico ponto seguido de 1-2 casas, o ponto E o decimal. */
    if (s.indexOf(',') < 0 && /^\d+\.\d{1,2}$/.test(s)) {
      var nD = parseFloat(s);
      return isNaN(nD) ? null : Math.round(nD * 100) / 100;
    }
    s = s.split('.').join('').split(',').join('.');
    var n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * 100) / 100;
  }

  function celTexto(ref, v) {
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
  }
  function celNum(ref, v) {
    return v == null ? '' : '<c r="' + ref + '"><v>' + v + '</v></c>';
  }

  function gerarXlsxPreenchimento(linhasDados, categorias) {
    // linhasDados: [{sku, prod, idp, mk, vinc, preco, promo, chave}]
    // categorias: { 'NOME MARKETPLACE': [{id, nome}] }
    var chaves = Object.keys(categorias || {});
    var mapaChave = {};
    chaves.forEach(function (nomeMk) { mapaChave[nomeMk] = chaveMk(nomeMk); });

    // ---- sheet2: Categorias (uma coluna por marketplace) ----
    var maxLin = 1;
    chaves.forEach(function (nomeMk) { maxLin = Math.max(maxLin, categorias[nomeMk].length + 1); });
    var linhas2 = [];
    for (var r = 0; r < maxLin; r++) {
      var cels = [];
      chaves.forEach(function (nomeMk, j) {
        var ref = colLetra(j) + (r + 1);
        if (r === 0) cels.push(celTexto(ref, nomeMk));
        else {
          var cat = categorias[nomeMk][r - 1];
          if (cat) cels.push(celTexto(ref, cat.nome));
        }
      });
      linhas2.push('<row r="' + (r + 1) + '">' + cels.join('') + '</row>');
    }
    var sheet2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetData>' + linhas2.join('') + '</sheetData></worksheet>';

    // ---- definedNames (um por marketplace com categorias) ----
    var nomesDef = chaves.map(function (nomeMk, j) {
      var qtd = categorias[nomeMk].length;
      var col = colLetra(j);
      var fim = Math.max(2, qtd + 1);
      return '<definedName name="' + mapaChave[nomeMk] + '">Categorias!$' + col + '$2:$' + col + '$' + fim + '</definedName>';
    }).join('');

    // ---- sheet1: Preenchimento ----
    var cab = ['SKU', 'Produto', 'IdProduto', 'Marketplace', 'Vinculado', 'Preco', 'PrecoPromocional', 'Categoria', 'chave'];
    var larguras = [20, 100, 15, 22, 11, 12, 18, 45, 6];
    var cols = '<cols>' + larguras.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"' + (i === 8 ? ' hidden="1"' : '') + '/>';
    }).join('') + '</cols>';

    var linhasXml = ['<row r="1">' + cab.map(function (h, i) { return celTexto(colLetra(i) + '1', h); }).join('') + '</row>'];
    linhasDados.forEach(function (d, i) {
      var r = i + 2;
      var cels = [
        celTexto('A' + r, d.sku),
        celTexto('B' + r, d.prod),
        celTexto('C' + r, d.idp),
        celTexto('D' + r, d.mk),
        celTexto('E' + r, d.vinc),
        celNum('F' + r, d.preco),
        celNum('G' + r, d.promo),
        celTexto('H' + r, d.cat || ''),
        celTexto('I' + r, d.chave || '')
      ].join('');
      linhasXml.push('<row r="' + r + '">' + cels + '</row>');
    });

    var ultimaLinha = linhasDados.length + 1;
    var validacao = chaves.length
      ? '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="H2:H' + ultimaLinha + '"><formula1>INDIRECT($I2)</formula1></dataValidation></dataValidations>'
      : '';

    var sheet1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      cols +
      '<sheetData>' + linhasXml.join('') + '</sheetData>' +
      validacao +
      '</worksheet>';

    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Preenchimento" sheetId="1" r:id="rId1"/><sheet name="Categorias" sheetId="2" r:id="rId2"/></sheets>' +
      (nomesDef ? '<definedNames>' + nomesDef + '</definedNames>' : '') +
      '</workbook>';

    var estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border/></borders>' +
      '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>';

    var tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    var relsRaiz = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';

    var relsWb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    return zipSemCompressao([
      { nome: '[Content_Types].xml', texto: tipos },
      { nome: '_rels/.rels', texto: relsRaiz },
      { nome: 'xl/workbook.xml', texto: workbook },
      { nome: 'xl/_rels/workbook.xml.rels', texto: relsWb },
      { nome: 'xl/styles.xml', texto: estilos },
      { nome: 'xl/worksheets/sheet1.xml', texto: sheet1 },
      { nome: 'xl/worksheets/sheet2.xml', texto: sheet2 }
    ]);
  }

  /* ---- ler a planilha que a pessoa sobe ---- */

  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('navegador sem DecompressionStream (atualize o Chrome/Edge)');
    }
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([u8]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function lerZip(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    var u8 = new Uint8Array(arrayBuffer);
    var i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Error('arquivo nao e um .xlsx valido');
    var qtd = dv.getUint16(i + 10, true);
    var p = dv.getUint32(i + 16, true);
    var saida = {};
    var dec = new TextDecoder();
    for (var k = 0; k < qtd; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip corrompido');
      var metodo = dv.getUint16(p + 10, true);
      var csize = dv.getUint32(p + 20, true);
      var nlen = dv.getUint16(p + 28, true);
      var elen = dv.getUint16(p + 30, true);
      var clen = dv.getUint16(p + 32, true);
      var offLocal = dv.getUint32(p + 42, true);
      var nome = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnlen = dv.getUint16(offLocal + 26, true);
      var lelen = dv.getUint16(offLocal + 28, true);
      var ini = offLocal + 30 + lnlen + lelen;
      var comp = u8.subarray(ini, ini + csize);
      var dados;
      if (metodo === 0) dados = comp;
      else if (metodo === 8) dados = await inflateRaw(comp);
      else throw new Error('compressao nao suportada no zip: ' + metodo);
      saida[nome] = dados;
      p += 46 + nlen + elen + clen;
    }
    return saida;
  }

  function xmlDoc(u8) {
    return new DOMParser().parseFromString(new TextDecoder().decode(u8), 'application/xml');
  }

  function tagsXml(no, nome) {
    var out = [];
    var todos = no.getElementsByTagName('*');
    for (var i = 0; i < todos.length; i++) {
      if (todos[i].localName === nome) out.push(todos[i]);
    }
    return out;
  }

  function textoDe(no) {
    return no ? (no.textContent || '') : '';
  }

  function numeroDePlanilha(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    if (s.indexOf(',') !== -1) s = s.split('.').join('').split(',').join('.');
    var n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * 100) / 100;
  }

  async function lerPlanilhaXlsx(buf) {
    var arqs = await lerZip(buf);
    function doc(nome) { return arqs[nome] ? xmlDoc(arqs[nome]) : null; }

    var wb = doc('xl/workbook.xml');
    if (!wb) throw new Error('workbook.xml ausente (arquivo nao parece um xlsx)');
    var ridAlvo = null;
    tagsXml(wb, 'sheet').forEach(function (s) {
      if ((s.getAttribute('name') || '').toLowerCase() === 'preenchimento') {
        ridAlvo = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      }
    });
    if (!ridAlvo) throw new Error('aba "Preenchimento" nao encontrada no arquivo');

    var rels = doc('xl/_rels/workbook.xml.rels');
    var alvoPath = null;
    if (rels) {
      tagsXml(rels, 'Relationship').forEach(function (r) {
        if (r.getAttribute('Id') === ridAlvo) alvoPath = r.getAttribute('Target');
      });
    }
    if (!alvoPath) throw new Error('caminho da aba nao encontrado');
    alvoPath = alvoPath.replace(/^[.]?[\/]+/, '');
    if (alvoPath.indexOf('xl/') !== 0) alvoPath = 'xl/' + alvoPath;

    var compartilhadas = [];
    var ss = doc('xl/sharedStrings.xml');
    if (ss) {
      tagsXml(ss, 'si').forEach(function (si) {
        var partes = tagsXml(si, 't').map(textoDe);
        compartilhadas.push(partes.join(''));
      });
    }

    var sh = doc(alvoPath);
    if (!sh) throw new Error('aba de dados nao encontrada no zip');

    var linhasBrutas = [];
    tagsXml(sh, 'row').forEach(function (row) {
      var mapa = {};
      tagsXml(row, 'c').forEach(function (c) {
        var ref = c.getAttribute('r') || '';
        var m = ref.match(/[A-Z]+/);
        if (!m) return;
        var col = m[0];
        var t = c.getAttribute('t') || '';
        var valor = '';
        if (t === 'inlineStr') {
          valor = tagsXml(c, 't').map(textoDe).join('');
        } else {
          var vNo = tagsXml(c, 'v')[0];
          var vTxt = textoDe(vNo);
          if (t === 's') valor = compartilhadas[parseInt(vTxt, 10)] || '';
          else valor = vTxt;
        }
        mapa[col] = valor;
      });
      linhasBrutas.push(mapa);
    });
    if (linhasBrutas.length < 2) throw new Error('planilha sem linhas de dados');

    // header -> letra da coluna
    var cab = linhasBrutas[0];
    var colDe = {};
    Object.keys(cab).forEach(function (col) {
      colDe[String(cab[col]).trim().toLowerCase()] = col;
    });
    var precisa = ['sku', 'idproduto', 'marketplace', 'vinculado', 'preco', 'precopromocional', 'categoria'];
    for (var i = 0; i < precisa.length; i++) {
      if (!colDe[precisa[i]]) throw new Error('coluna "' + precisa[i] + '" nao encontrada no cabecalho');
    }

    var saida = [];
    for (var r = 1; r < linhasBrutas.length; r++) {
      var lm = linhasBrutas[r];
      var idp = String(lm[colDe.idproduto] || '').trim();
      if (!idp) continue;
      saida.push({
        sku: String(lm[colDe.sku] || '').trim(),
        prod: String(lm[colDe.produto] || '').trim(),
        idp: idp,
        mk: String(lm[colDe.marketplace] || '').trim(),
        vinc: String(lm[colDe.vinculado] || '').trim(),
        preco: numeroDePlanilha(lm[colDe.preco]),
        promo: numeroDePlanilha(lm[colDe.precopromocional]),
        cat: String(lm[colDe.categoria] || '').trim()
      });
    }
    return saida;
  }

  var esteiraPlanilha = { zipSemCompressao: zipSemCompressao, xmlEsc: xmlEsc, colLetra: colLetra, chaveMk: chaveMk, precoNum: precoNum, gerarXlsxPreenchimento: gerarXlsxPreenchimento, lerPlanilhaXlsx: lerPlanilhaXlsx };
  raiz.esteiraPlanilha = esteiraPlanilha;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraPlanilha: esteiraPlanilha };
})(typeof window !== 'undefined' ? window : globalThis);
