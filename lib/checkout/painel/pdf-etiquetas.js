/* ───────────────────────────────────────────────────────────────────────────────
   PDF DAS ETIQUETAS DO GALPÃO (01/12/2026). O dono, de outro computador (sem a Zebra nem o QZ Tray): "se eu quiser
   imprimir do meu, preciso do PDF. disponibiliza por favor essa opção".

   Um PDF com UMA ETIQUETA POR PÁGINA, cada página do tamanho da etiqueta no rolo (10×15 cm, 10×5 cm, 4×2,5 cm) e a
   imagem exatamente como a Zebra recebe: preto e branco, 8 pontos por milímetro. Dá pra imprimir de qualquer computador
   em "tamanho real".

   Este arquivo só ESCREVE o PDF (sem biblioteca: é um arquivo de páginas com uma imagem cada). Quem desenha a etiqueta
   é etiqueta-endereco.js; quem comprime a imagem é o navegador (CompressionStream) — aqui entra o resultado. O mesmo
   arquivo roda no navegador (window.PdfEtiquetas) e no Node (os testes).
   ─────────────────────────────────────────────────────────────────────────────── */
(function (raiz) {
  'use strict';
  var PT_POR_MM = 72 / 25.4;

  /* bits (1 = preto), W × H → a imagem do PDF: 1 bit por ponto, o primeiro ponto no bit mais alto, cada linha fechando
     em byte inteiro. 1 = preto (a página diz /Decode [1 0]) */
  function empacotar(bits, W, H) {
    if (!(W > 0) || !(H > 0) || W !== Math.floor(W) || H !== Math.floor(H)) throw new Error('pdf: tamanho da imagem inválido (' + W + ' x ' + H + ')');
    if (!bits || bits.length !== W * H) throw new Error('pdf: a imagem não tem ' + W + ' x ' + H + ' pontos');
    var porLinha = Math.ceil(W / 8), saida = new Uint8Array(porLinha * H);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) if (bits[y * W + x]) saida[y * porLinha + (x >> 3)] |= 0x80 >> (x & 7);
    }
    return saida;
  }

  function num(n) { return String(Math.round(n * 100) / 100); }
  /* texto do arquivo → bytes; só ASCII (o que tem acento vai em hexadecimal, pelo textoHex) */
  function ascii(s) {
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c > 126) throw new Error('pdf: texto fora do ASCII'); b[i] = c; }
    return b;
  }
  /* um texto qualquer (com acento) como string do PDF: UTF-16 em hexadecimal, com a marca de ordem na frente */
  function textoHex(s) {
    var h = 'FEFF';
    for (var i = 0; i < String(s).length; i++) h += ('000' + String(s).charCodeAt(i).toString(16).toUpperCase()).slice(-4);
    return '<' + h + '>';
  }

  /* paginas: [{ larguraMm, alturaMm, W, H, dados, comprimida }] — `dados` é a imagem empacotada (empacotar), crua ou
     já comprimida em zlib (`comprimida: true`). `titulo` vai nas propriedades do arquivo.
     → { pedacos: [Uint8Array…], tamanho, paginas } — os pedaços, juntos e na ordem, são o arquivo */
  function montar(paginas, titulo) {
    if (!paginas || !paginas.length) throw new Error('pdf: nenhuma etiqueta pra pôr no arquivo');
    var pedacos = [], pos = 0, inicio = [];           /* inicio[n] = em que byte começa o objeto n */
    function por(b) { pedacos.push(b); pos += b.length; }
    function objeto(n, corpo) { inicio[n] = pos; por(ascii(n + ' 0 obj\n' + corpo + '\nendobj\n')); }
    var N = paginas.length, total = 3 + 3 * N, i;
    /* depois do cabeçalho, uma linha de comentário com 4 bytes acima de 127: avisa quem transporta o arquivo de que ele
       é binário */
    por(ascii('%PDF-1.4\n')); por(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
    var filhas = [];
    for (i = 0; i < N; i++) filhas.push((4 + 3 * i) + ' 0 R');
    objeto(2, '<< /Type /Pages /Count ' + N + ' /Kids [' + filhas.join(' ') + '] >>');
    objeto(3, '<< /Title ' + textoHex(titulo || 'Etiquetas do galpão') + ' /Producer (Mover-Pedidos) >>');
    for (i = 0; i < N; i++) {
      var p = paginas[i], pag = 4 + 3 * i, cont = pag + 1, img = pag + 2;
      if (!(p.larguraMm > 0) || !(p.alturaMm > 0)) throw new Error('pdf: etiqueta ' + (i + 1) + ' sem tamanho');
      if (!(p.W > 0) || !(p.H > 0) || !p.dados || !p.dados.length) throw new Error('pdf: etiqueta ' + (i + 1) + ' sem imagem');
      if (!p.comprimida && p.dados.length !== Math.ceil(p.W / 8) * p.H) throw new Error('pdf: a imagem da etiqueta ' + (i + 1) + ' não confere com o tamanho dela');
      var lp = num(p.larguraMm * PT_POR_MM), ap = num(p.alturaMm * PT_POR_MM);
      objeto(pag, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + lp + ' ' + ap + '] /Resources << /XObject << /Im ' + img + ' 0 R >> >> /Contents ' + cont + ' 0 R >>');
      var desenho = 'q ' + lp + ' 0 0 ' + ap + ' 0 0 cm /Im Do Q';
      objeto(cont, '<< /Length ' + desenho.length + ' >>\nstream\n' + desenho + '\nendstream');
      inicio[img] = pos;
      por(ascii(img + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.W + ' /Height ' + p.H + ' /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [1 0]' +
        (p.comprimida ? ' /Filter /FlateDecode' : '') + ' /Length ' + p.dados.length + ' >>\nstream\n'));
      por(p.dados);
      por(ascii('\nendstream\nendobj\n'));
    }
    /* a tabela de onde começa cada objeto (cada linha tem exatamente 20 bytes) */
    var tabela = pos, linhas = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (i = 1; i <= total; i++) linhas += ('0000000000' + inicio[i]).slice(-10) + ' 00000 n \n';
    por(ascii(linhas + 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + tabela + '\n%%EOF\n'));
    return { pedacos: pedacos, tamanho: pos, paginas: N };
  }

  var api = { empacotar: empacotar, montar: montar, textoHex: textoHex, PT_POR_MM: PT_POR_MM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.PdfEtiquetas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
