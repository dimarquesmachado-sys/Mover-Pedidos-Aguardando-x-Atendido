'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O LEITOR DE FOTO (29/12/2026) — o dono, com as fotos do aviso de férias: "Pq o sistema nao lê foto? Faz conseguir ler ué."
   Lê o texto de uma foto NO NAVEGADOR de quem está com a tela aberta. A foto não vai pra serviço nenhum de fora, e o servidor (512 MB) não gasta memória.
   A peça é o Tesseract (de código aberto), com os arquivos dele servidos daqui (public/comum/terceiros): uns 5,5 MB, baixados só quando há foto pra ler, e uma vez por aparelho.

     LeitorDeFoto.ler(blob) → Promise<{ texto, certeza }>   certeza de 0 a 100. A foto deitada ou de cabeça pra baixo é virada até dar leitura.
          recusa com e.semLeitor = true: o leitor não abriu neste navegador (não é culpa da foto); sem isso, foi a foto
     LeitorDeFoto.fechar()   solta a memória, quando acabou a fila
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  const PASTA = location.origin + '/comum/terceiros/', PRAZO = 90000, BOA = 70, LADO = 2600, MENOR = 1400;
  let peca = null, linha = null;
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
  async function ler(blob) {
    const l = await abrir(); let img; try { img = await createImageBitmap(blob); } catch (e) { throw new Error('a foto não abriu'); }
    let melhor = { texto: '', certeza: 0 };
    try {
      for (const q of [0, 1, 3, 2]) {
        const c = desenhar(img, q); let r; try { r = await prazo(l.recognize(c, { rotateAuto: true }), PRAZO, () => new Error('demorou')); } catch (e) { await fechar(); throw new Error('a foto não deu leitura'); } finally { c.width = c.height = 0; }
        const x = { texto: String(r.data.text || '').slice(0, 40000), certeza: Math.round(r.data.confidence || 0) }; if (palavras(x.texto) >= 3 && x.certeza > melhor.certeza) melhor = x; if (melhor.certeza >= BOA) break;
      }
    } finally { if (img.close) img.close(); }
    return melhor;
  }
  window.LeitorDeFoto = { ler, fechar };
})();
