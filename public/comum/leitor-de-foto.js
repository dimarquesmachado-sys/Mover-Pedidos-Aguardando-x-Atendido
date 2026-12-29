'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O LEITOR DE FOTO (29/12/2026) — o dono, com as fotos do aviso de férias: "Pq o sistema nao lê foto? Faz conseguir ler ué."
   e o PDF que é só papel escaneado, sem texto dentro ("Passar a subir tudo na verdade").
   Lê o texto de uma foto NO NAVEGADOR de quem está com a tela aberta. A foto não vai pra serviço nenhum de fora, e o servidor (512 MB) não gasta memória.
   A peça é o Tesseract (de código aberto), com os arquivos dele servidos daqui (public/comum/terceiros): uns 5,5 MB, baixados só quando há foto pra ler, e uma vez por aparelho.
   Quem transforma a página do PDF em imagem é o PDF.js (da Mozilla, de código aberto), mais 1,8 MB, só quando há PDF.

     LeitorDeFoto.ler(blob) → Promise<{ texto, certeza, parcial? }>   foto ou PDF. certeza de 0 a 100. parcial: o PDF tem página que não foi lida (passa de 12, ou não deu leitura). A foto deitada ou de cabeça pra baixo é virada até dar leitura.
          recusa com e.semLeitor = true: o leitor não abriu neste navegador (não é culpa da foto); sem isso, foi a foto
     LeitorDeFoto.fechar()   solta a memória, quando acabou a fila
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  const PASTA = location.origin + '/comum/terceiros/', PRAZO = 90000, BOA = 70, RUIM = 50, LADO = 2600, MENOR = 1400, PAGINAS = 12, LETRAS = 40000;   /* (40 mil letras é o que o servidor aceita: lib/financas-foto) */
  let peca = null, linha = null, doPdf = null;
  const semLeitor = (m) => Object.assign(new Error(m), { semLeitor: true });
  const prazo = (p, ms, erro) => { let t; return Promise.race([p, new Promise((_, ruim) => { t = setTimeout(() => ruim(erro()), ms); })]).finally(() => clearTimeout(t)); };
  function carregar() {
    if (window.Tesseract) return Promise.resolve();
    return peca || (peca = new Promise((ok, ruim) => { const s = document.createElement('script'); s.src = PASTA + 'tesseract-7.0.0.min.js'; s.onload = ok; s.onerror = () => { peca = null; s.remove(); ruim(semLeitor('o leitor de foto não baixou')); }; document.head.appendChild(s); }));
  }
  async function abrir() {
    if (linha) return linha;
    await prazo(carregar(), PRAZO, () => semLeitor('o leitor de foto demorou demais pra baixar'));
    try {
      linha = await prazo(window.Tesseract.createWorker('por', 1, { workerPath: PASTA + 'tesseract-worker-7.0.0.min.js', corePath: PASTA + 'tesseract-core-simd-lstm-7.0.0.wasm.js', langPath: PASTA + 'por-4.0.0.best', gzip: true, workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {} }), PRAZO, () => new Error('demorou'));
    } catch (e) { throw semLeitor('o leitor de foto não abriu neste navegador'); }
    return linha;
  }
  async function fechar() { const l = linha; linha = null; if (l) try { await l.terminate(); } catch (e) { /* já tinha caído */ } }
  /* a foto na tela de desenho: no tamanho em que a letra se lê (a de celular vem enorme; o print, pequeno), virada em quartos de volta */
  function desenhar(img, quartos) {
    const maior = Math.max(img.width, img.height), k = maior > LADO ? LADO / maior : maior < MENOR ? Math.min(2, MENOR / maior) : 1, w = Math.round(img.width * k), h = Math.round(img.height * k), c = document.createElement('canvas'), deitada = quartos % 2 === 1;
    c.width = deitada ? h : w; c.height = deitada ? w : h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2); x.rotate(quartos * Math.PI / 2); x.drawImage(img, -w / 2, -h / 2, w, h); return c;
  }
  const palavras = (t) => (t.match(/[a-zà-ú]{3,}/gi) || []).length;
  async function daImagem(img) {
    const l = await abrir(); let melhor = { texto: '', certeza: 0 };
    for (const q of [0, 1, 3, 2]) {
      const c = desenhar(img, q); let r; try { r = await prazo(l.recognize(c, { rotateAuto: true }), PRAZO, () => new Error('demorou')); } catch (e) { await fechar(); throw new Error('a foto não deu leitura'); } finally { c.width = c.height = 0; }
      const x = { texto: String(r.data.text || '').slice(0, 40000), certeza: Math.round(r.data.confidence || 0) }; if (palavras(x.texto) >= 3 && x.certeza > melhor.certeza) melhor = x; if (melhor.certeza >= BOA) break;
    }
    return melhor;
  }
  /* a folha está mesmo em branco? Conta, numa cópia pequena e sem a beirada, o que é mais escuro que o papel. A que tem alguma coisa e não se leu NÃO é folha em branco (Codex #2495) */
  function emBranco(c) {
    const w = 400, h = Math.max(1, Math.round(c.height * w / c.width)), t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'); x.drawImage(c, 0, 0, w, h);
    const bx = Math.round(w * 0.05), by = Math.round(h * 0.05), d = x.getImageData(bx, by, w - 2 * bx, h - 2 * by).data, tons = []; for (let i = 0; i < d.length; i += 4) tons.push((d[i] + d[i + 1] + d[i + 2]) / 3); t.width = t.height = 0;
    const papel = Float32Array.from(tons).sort()[Math.floor(tons.length / 2)]; return tons.filter((v) => v < papel - 25).length < tons.length * 0.0005;
  }
  /* cada página vira imagem e é lida como foto. A certeza é a das palavras, somadas todas as páginas: a folha em branco no fim não derruba a leitura */
  async function daPagina(doc, n) {
    const p = await doc.getPage(n), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: LADO / Math.max(v1.width, v1.height) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    try { await prazo(p.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise, PRAZO, () => new Error('demorou')); if (emBranco(c)) return null; return await daImagem(c); } finally { c.width = c.height = 0; p.cleanup(); }
  }
  async function lerPdf(dados) {
    await abrir(); let doc;
    if (!doPdf) try { const m = await prazo(import(PASTA + 'pdf-4.10.38.min.js'), PRAZO, () => new Error('demorou')); m.GlobalWorkerOptions.workerSrc = PASTA + 'pdf-worker-4.10.38.min.js'; doPdf = m; } catch (e) { throw semLeitor('o leitor de PDF não abriu neste navegador'); }
    const abrindo = doPdf.getDocument({ data: dados, isEvalSupported: false, verbosity: 0 });
    try {
      try { doc = await prazo(abrindo.promise, PRAZO, () => new Error('demorou')); } catch (e) { throw new Error('o PDF não abriu'); }   /* (com senha, ou estragado) */
      let texto = '', soma = 0, n = 0, parcial = doc.numPages > PAGINAS;
      for (let i = 1; i <= Math.min(doc.numPages, PAGINAS); i++) { const r = await daPagina(doc, i), q = r ? palavras(r.texto) : 0; if (!r) continue; if (!q || r.certeza < RUIM) { parcial = true; continue; } texto += r.texto + '\n'; soma += r.certeza * q; n += q; if (texto.length > LETRAS) { parcial = true; break; } }
      return Object.assign({ texto: texto.slice(0, LETRAS), certeza: n ? Math.round(soma / n) : 0 }, parcial ? { parcial: true } : {});
    } finally { try { await abrindo.destroy(); } catch (e) { /* já tinha fechado */ } }
  }
  async function ler(blob) {
    const comeco = new Uint8Array(await blob.slice(0, 1024).arrayBuffer()); if (String.fromCharCode(...comeco).includes('%PDF-')) return lerPdf(new Uint8Array(await blob.arrayBuffer()));
    let img; await abrir(); try { img = await createImageBitmap(blob); } catch (e) { throw new Error('a foto não abriu'); }
    try { return await daImagem(img); } finally { if (img.close) img.close(); }
  }
  window.LeitorDeFoto = { ler, fechar };
})();
