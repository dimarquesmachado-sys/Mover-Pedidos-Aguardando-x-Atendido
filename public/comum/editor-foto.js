/* O MINI EDITOR DA FOTO (tela Criar fotos) — 28/12/2026. O dono: "a 1a foto não pode ter logo, escrito. tinha q ter um jeito de mini edição dessas imagens".
   Apagar: a pessoa passa um quadro em cima do logo ou do escrito; o programa procura ao redor o pedaço de fundo que melhor continua a beirada, copia ele pro lugar e
   acerta a cor da emenda. Serve pra fundo liso ou repetido. Em cima do produto quem resolve é a IA (o botão da tela). Recortar: o quadro vira a foto.
   Sem serviço de fora: tudo no navegador. `apagar` é pura (recebe { data, width, height }) e é a que o teste exercita. */
(function (raiz) {
  'use strict';
  const PAINEL = 700;   /* a procura é numa cópia pequena; a cópia do pedaço é no tamanho cheio */

  /** O quadro inteiro, dentro da foto e em números inteiros. */
  function quadro(q, W, H) {
    const x0 = Math.max(0, Math.min(W, Math.round(Math.min(q.x, q.x + q.w)))), x1 = Math.max(0, Math.min(W, Math.round(Math.max(q.x, q.x + q.w))));
    const y0 = Math.max(0, Math.min(H, Math.round(Math.min(q.y, q.y + q.h)))), y1 = Math.max(0, Math.min(H, Math.round(Math.max(q.y, q.y + q.h))));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function reduz(im, f) {
    const w = Math.max(1, Math.floor(im.width / f)), h = Math.max(1, Math.floor(im.height / f)), d = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += im.data[((y * f + j) * im.width + x * f + i) * 4 + c];
      d[(y * w + x) * 3 + c] = s / (f * f);
    }
    return { d, w, h };
  }
  /** Quanto o pedaço deslocado (dx, dy) continua a beirada do quadro: diferença média num anel em volta. */
  function custo(p, q, dx, dy, anel, teto) {
    let s = 0, n = 0;
    for (const [x, y] of anel) {
      const a = (y * p.w + x) * 3, b = ((y + dy) * p.w + x + dx) * 3;
      for (let c = 0; c < 3; c++) { const v = p.d[a + c] - p.d[b + c]; s += v * v; }
      n++; if (n % 64 === 0 && s / anel.length > teto) return Infinity;
    }
    return s / anel.length;
  }
  /** Onde está o melhor pedaço de fundo: { dx, dy } na foto cheia, ou null se o quadro ocupa quase tudo. */
  function procurar(im, q) {
    const f = Math.max(1, Math.ceil(Math.max(im.width, im.height) / PAINEL)), p = reduz(im, f), B = 4;
    const x0 = Math.floor(q.x / f), y0 = Math.floor(q.y / f), x1 = Math.min(p.w, Math.ceil((q.x + q.w) / f)), y1 = Math.min(p.h, Math.ceil((q.y + q.h) / f)), w = x1 - x0, h = y1 - y0;
    const anel = [], passo = Math.max(1, Math.round((w + h) / 160));
    let k = 0; for (let y = Math.max(0, y0 - B); y < Math.min(p.h, y1 + B); y++) for (let x = Math.max(0, x0 - B); x < Math.min(p.w, x1 + B); x++) if ((x < x0 || x >= x1 || y < y0 || y >= y1) && k++ % passo === 0) anel.push([x, y]);
    if (!anel.length) return null;
    const ax = Math.min(B, x0), ay = Math.min(B, y0), bx = Math.min(B, p.w - x1), by = Math.min(B, p.h - y1);
    let m = null;
    const tenta = (dx, dy) => {
      if (x0 - ax + dx < 0 || y0 - ay + dy < 0 || x1 + bx + dx > p.w || y1 + by + dy > p.h) return;
      if (Math.abs(dx) < w + B && Math.abs(dy) < h + B) return;   /* encostaria no que é pra apagar */
      const longe = Math.hypot(dx, dy) / (p.w + p.h) * 30, c = custo(p, q, dx, dy, anel, m ? m.c : Infinity) + longe;   /* empate: o mais perto */
      if (!m || c < m.c) m = { dx, dy, c };
    };
    const salto = Math.max(2, Math.round(Math.min(w, h) / 12));
    for (let y = -y0; y <= p.h - y1; y += salto) for (let x = -x0; x <= p.w - x1; x += salto) tenta(x, y);
    if (!m) return null;
    for (let s = Math.ceil(salto / 2); s >= 1; s = s === 1 ? 0 : Math.ceil(s / 2)) { const { dx, dy } = m; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) tenta(dx + i * s, dy + j * s); }
    return { dx: m.dx * f, dy: m.dy * f };
  }
  /** Apaga o que está no quadro, mudando `im` no lugar. Devolve false se não dá (quadro vazio, ou quase a foto toda). */
  function apagar(im, pedido) {
    const W = im.width, H = im.height, q = quadro(pedido, W, H), D = im.data;
    if (q.w < 2 || q.h < 2 || q.w * q.h > W * H * 0.6) return false;
    const o = procurar(im, q), copia = o ? new Uint8ClampedArray(D) : null;
    /* a cor de cada beirada, e o quanto o pedaço copiado difere dela: a diferença se espalha pra dentro do quadro */
    const lados = [['x', q.y, q.h, q.x - 1], ['x', q.y, q.h, q.x + q.w], ['y', q.x, q.w, q.y - 1], ['y', q.x, q.w, q.y + q.h]].map(([eixo, ini, n, fixo]) => {
      if (fixo < 0 || fixo >= (eixo === 'x' ? W : H)) return null;   /* o quadro encosta na borda da foto */
      const cru = new Float32Array(n * 3), v = new Float32Array(n * 3), r = Math.max(2, Math.round(n / 12));
      for (let i = 0; i < n; i++) { const x = eixo === 'x' ? fixo : ini + i, y = eixo === 'x' ? ini + i : fixo, a = (y * W + x) * 4, X = o ? x + o.dx : 0, Y = o ? y + o.dy : 0, tem = o && X >= 0 && Y >= 0 && X < W && Y < H, b = (Y * W + X) * 4; for (let c = 0; c < 3; c++) cru[i * 3 + c] = D[a + c] - (o ? D[(tem ? b : a) + c] : 0); }
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - r), z = Math.min(n - 1, i + r); for (let c = 0; c < 3; c++) { let s = 0; for (let j = a; j <= z; j++) s += cru[j * 3 + c]; v[i * 3 + c] = s / (z - a + 1); } }
      return v;
    });
    if (!lados.some(Boolean)) return false;
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      const d = [x + 1, q.w - x, y + 1, q.h - y], onde = [y, y, x, x], a = ((q.y + y) * W + q.x + x) * 4, b = o ? ((q.y + y + o.dy) * W + q.x + x + o.dx) * 4 : 0;
      for (let c = 0; c < 3; c++) { let s = 0, p = 0; for (let l = 0; l < 4; l++) if (lados[l]) { const k = 1 / (d[l] * d[l]); s += lados[l][onde[l] * 3 + c] * k; p += k; } D[a + c] = (o ? copia[b + c] : 0) + s / p; }
    }
    return true;
  }

  /** Abre o editor por cima da tela. Devolve { foto (canvas, ou null se não mudou), ia (pediu pra IA limpar) }, ou null se cancelou. */
  function abrir(foto, titulo) {
    return new Promise((pronto) => {
      const el = (t, p, ...f) => { const e = Object.assign(document.createElement(t), p); e.append(...f); return e; };
      const e0 = Math.min(1, 2400 / Math.max(foto.width, foto.height));
      let c = el('canvas', { width: Math.max(1, Math.round(foto.width * e0)), height: Math.max(1, Math.round(foto.height * e0)) }); { const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(foto, 0, 0, c.width, c.height); }   /* foto sem fundo: sobre branco, como na pastinha (Codex #2267) */
      const volta = [], w0 = c.width, h0 = c.height; let q = null, ini = null;
      const palco = el('div', { style: 'flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none' });
      const marca = el('div', { style: 'position:absolute;border:2px solid #fff;outline:2px solid #0d47a1;background:#0d47a133;pointer-events:none;display:none' });
      const diz = el('div', { style: 'color:#fff;min-height:32px;line-height:1.2;flex:none' }); diz.setAttribute('aria-live', 'polite');
      const bt = (t, f, b) => el('button', { type: 'button', textContent: t, className: b ? 'b' : '', onclick: f, style: 'flex:1' });
      const mostra = (t) => { diz.textContent = t; };
      const desenha = () => { c.style.cssText = 'max-width:100%;max-height:100%;display:block'; palco.replaceChildren(c, marca); marca.style.display = 'none'; q = null; bA.disabled = bR.disabled = true; bD.disabled = bS.disabled = !volta.length; };
      const guarda = () => { const k = el('canvas', { width: c.width, height: c.height }); k.getContext('2d').drawImage(c, 0, 0); volta.push(k); if (volta.length > 8) volta.splice(1, 1); };
      const bA = bt('Apagar isto', () => { const x = c.getContext('2d', { willReadFrequently: true }), im = x.getImageData(0, 0, c.width, c.height); if (!apagar(im, q)) return mostra('Esse quadro é grande demais pra apagar. Marque só o logo ou o escrito.'); guarda(); x.putImageData(im, 0, 0); desenha(); mostra('Apagado. Ficou marca? Desfaça e marque mais justo, ou use Limpar com a IA.'); });
      const bR = bt('Recortar', () => { const r = quadro(q, c.width, c.height); if (r.w < 40 || r.h < 40) return mostra('Esse quadro é pequeno demais pra virar a foto.'); guarda(); const k = el('canvas', { width: r.w, height: r.h }); k.getContext('2d', { willReadFrequently: true }).drawImage(c, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); c = k; desenha(); mostra('Recortada.'); });
      const bD = bt('Desfazer', () => { const k = volta.pop(); if (!k) return; c = k; desenha(); mostra('Desfeito.'); }, true);
      const fim = (r) => { removeEventListener('keydown', tecla, true); fundo.remove(); pronto(r); };
      const bS = bt('Salvar', () => fim(volta.length ? { foto: c, recortou: c.width !== w0 || c.height !== h0 } : null));
      const sair = () => { if (volta.length && !confirm('Sair sem salvar o que mudou nesta foto?')) return; fim(null); };
      const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sair(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); bD.click(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (!bA.disabled) bA.click(); } };
      const linha = (...f) => el('div', { style: 'display:flex;gap:6px;flex:none' }, ...f);
      const fundo = el('div', { style: 'position:fixed;inset:0;z-index:16;background:#111;padding:8px;display:flex;flex-direction:column;gap:6px' }, el('b', { textContent: titulo, style: 'color:#fff;flex:none' }), palco, diz, linha(bA, bR, bD), linha(bt('Cancelar', sair, true), bt('Limpar com a IA', () => fim({ foto: volta.length ? c : null, recortou: c.width !== w0 || c.height !== h0, ia: true }), true), bS));
      fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-label', titulo);
      /* o quadro: da tela pros pontos da foto */
      const ponto = (e) => { const r = c.getBoundingClientRect(); return { x: Math.max(0, Math.min(c.width, (e.clientX - r.left) * c.width / r.width)), y: Math.max(0, Math.min(c.height, (e.clientY - r.top) * c.height / r.height)) }; };
      palco.onpointerdown = (e) => { if (e.button > 0) return; ini = ponto(e); try { palco.setPointerCapture(e.pointerId); } catch { /* o ponteiro já saiu */ } };
      palco.onpointermove = (e) => { if (!ini) return; const p = ponto(e), r = c.getBoundingClientRect(), b = palco.getBoundingClientRect(), k = r.width / c.width; q = { x: Math.min(ini.x, p.x), y: Math.min(ini.y, p.y), w: Math.abs(p.x - ini.x), h: Math.abs(p.y - ini.y) }; marca.style.cssText += ';display:block;left:' + (r.left - b.left + q.x * k) + 'px;top:' + (r.top - b.top + q.y * k) + 'px;width:' + q.w * k + 'px;height:' + q.h * k + 'px'; };
      palco.onpointerup = palco.onpointercancel = () => { ini = null; const ok = q && q.w > 3 && q.h > 3; if (!ok) { q = null; marca.style.display = 'none'; } bA.disabled = bR.disabled = !ok; };
      addEventListener('keydown', tecla, true);
      document.body.append(fundo); desenha(); mostra('Arraste um quadro em cima do logo ou do escrito e clique em Apagar isto.'); bA.focus();
    });
  }
  /* ═══ O AJUSTE RÁPIDO (28/12, o dono, com o print do Canva: "dar 2 cliques e entrar bem de leve num mini edição super hiper simples, q deixasse eu tipo só aumentar um
     pouco a imagem dentro do recorte … puxo as pontas da foto e expando" · "clarear um pouco, contrase, brancos, temperatura"). Nada disso mexe na foto guardada: é um
     registro { z, px, py, luz, con, bra, tem } ao lado dela, que a tela aplica ao montar — dá pra voltar e mudar quantas vezes quiser. */
  const ZERO = { z: 1, px: 0, py: 0, luz: 0, con: 0, bra: 0, tem: 0 }, entre = (v, a, b, p) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : p; };
  const limpo = (a) => { const o = a || {}; return { z: entre(o.z, 0.5, 4, 1), px: entre(o.px, -4, 4, 0), py: entre(o.py, -4, 4, 0), luz: entre(o.luz, -50, 50, 0), con: entre(o.con, -50, 50, 0), bra: entre(o.bra, -50, 50, 0), tem: entre(o.tem, -50, 50, 0) }; };
  const mudou = (a) => { const l = limpo(a); return Object.keys(ZERO).some((k) => l[k] !== ZERO[k]); };
  /** Onde a foto (W x H) cai no quadro (w x h): maior que o quadro, nunca deixa vão; menor, nunca sai dele. px/py voltam já no limite. */
  function enquadra(W, H, w, h, cheio, aj) {
    const a = limpo(aj), k = (cheio ? Math.max : Math.min)(w / W, h / H) * a.z, fw = W * k, fh = H * k;
    const lado = (q, f, p) => { const meio = (q - f) / 2, v = meio + p * q; return f >= q ? Math.min(0, Math.max(q - f, v)) : Math.max(0, Math.min(q - f, v)); };
    const lx = lado(w, fw, a.px), ly = lado(h, fh, a.py);
    return { lx, ly, fw, fh, px: (lx - (w - fw) / 2) / w, py: (ly - (h - fh) / 2) / h };
  }
  /** As cores, mudando `im` no lugar. Luz mexe no meio-tom (não estoura o branco); brancos, só no que já é claro; temperatura, pra + mais quente. */
  function cores(im, aj) {
    const a = limpo(aj); if (!a.luz && !a.con && !a.bra && !a.tem) return im;
    const t = [1 + a.tem / 50 * 0.12, 1, 1 - a.tem / 50 * 0.12].map((g) => { const l = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) {
      let v = Math.min(1, i / 255 * g); v = Math.pow(v, Math.pow(2, -a.luz / 50)); v = (v - 0.5) * (1 + a.con / 100) + 0.5; v = Math.max(0, Math.min(1, v)); v *= 1 + a.bra / 50 * 0.3 * v * v; l[i] = v * 255; } return l; });
    const d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = t[0][d[i]]; d[i + 1] = t[1][d[i + 1]]; d[i + 2] = t[2][d[i + 2]]; }
    return im;
  }
  /** O ajuste por cima da tela. `pinta(ctx, w, h, aj)` desenha a foto como ela vai ficar; `caixa(aj)` é o enquadra dela.
      Devolve { aj, apagar } (apagar: a pessoa quer o apagador) ou null (cancelou). */
  function ajustar({ titulo, w, h, aj, pinta, caixa }) {
    return new Promise((pronto) => {
      const el = (t, p, ...f) => { const x = Object.assign(document.createElement(t), p); x.append(...f); return x; }, r0 = Math.min(1, 900 / Math.max(w, h)), W = Math.round(w * r0), H = Math.round(h * r0);
      const c = el('canvas', { width: W, height: H, style: 'max-width:100%;max-height:100%;display:block' }), x = c.getContext('2d', { willReadFrequently: true }), ini = JSON.stringify(limpo(aj)); let a = limpo(aj), vai = 0;
      const pontas = ['nwse', 'nesw', 'nesw', 'nwse'].map((k) => { const b = el('i', { style: 'position:absolute;width:26px;height:26px;margin:-13px;border-radius:50%;background:#fff;border:3px solid #7d4cff;box-shadow:0 1px 4px #0008;cursor:' + k + '-resize' }); b.dataset.ponta = '1'; return b; });
      const palco = el('div', { style: 'flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;margin:14px' }, c, ...pontas);
      const lugar = () => { const r = c.getBoundingClientRect(), b = palco.getBoundingClientRect(); pontas.forEach((p, i) => { p.style.left = r.left - b.left + (i % 2 ? r.width : 0) + 'px'; p.style.top = r.top - b.top + (i > 1 ? r.height : 0) + 'px'; }); };
      const barras = {};
      const mostra = () => { const k = caixa(a); a.px = k.px; a.py = k.py; for (const n in barras) { const v = n === 'z' ? Math.round(a.z * 100) : a[n]; barras[n].b.value = v; barras[n].v.textContent = n === 'z' ? v + '%' : (v > 0 ? '+' : '') + v; } if (!vai) vai = requestAnimationFrame(() => { vai = 0; pinta(x, W, H, a); lugar(); }); };
      /* o zoom é em volta do meio do quadro */
      const zoom = (z) => { const n = entre(z, 0.5, 4, 1); a.px *= n / a.z; a.py *= n / a.z; a.z = n; mostra(); };
      const barra = (n, nome, min, max) => { const b = el('input', { type: 'range', min, max, step: 1, style: 'width:100%;min-width:0;margin:0' }), v = el('span', { style: 'text-align:right' }); b.setAttribute('aria-label', nome); b.oninput = () => { if (n === 'z') zoom(b.value / 100); else { a[n] = Number(b.value); mostra(); } }; barras[n] = { b, v }; return [el('span', { textContent: nome }), b, v]; };
      const bt = (t, f, b) => el('button', { type: 'button', textContent: t, className: b ? 'b' : '', onclick: f, style: 'flex:1' }), linha = (...f) => el('div', { style: 'display:flex;gap:6px;flex:none' }, ...f);
      const fim = (r) => { cancelAnimationFrame(vai); removeEventListener('keydown', tecla, true); removeEventListener('resize', lugar); fundo.remove(); pronto(r); };
      const sair = () => { if (JSON.stringify(a) !== ini && !confirm('Sair sem salvar o ajuste desta foto?')) return; fim(null); };
      const tecla = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); sair(); } };
      const fundo = el('div', { style: 'position:fixed;inset:0;z-index:16;background:#111;color:#fff;padding:8px;display:flex;flex-direction:column;gap:6px' }, el('div', { style: 'flex:none;line-height:1.2' }, el('b', { textContent: titulo }), el('div', { textContent: 'Puxe pelas pontas pra dar zoom e arraste a foto pra mudar o pedaço que aparece.', style: 'font-size:11px;color:#ccc' })), palco,
        el('div', { style: 'flex:none;display:grid;grid-template-columns:auto 1fr 40px;gap:3px 8px;align-items:center;font-size:12px' }, ...barra('z', 'Zoom', 50, 400), ...barra('luz', 'Luz', -50, 50), ...barra('con', 'Contraste', -50, 50), ...barra('bra', 'Brancos', -50, 50), ...barra('tem', 'Temperatura', -50, 50)),
        linha(bt('Voltar ao original', () => { a = limpo(); mostra(); }, true), bt('Apagar ou recortar', () => fim({ aj: a, apagar: true }), true)), linha(bt('Cancelar', sair, true), bt('Salvar', () => fim({ aj: a }))));
      fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-label', titulo);
      /* um dedo (ou o mouse) arrasta, ou puxa a ponta; dois dedos dão zoom */
      const dedos = new Map(); let g = null;
      const comeca = (ponta) => { const l = [...dedos.values()], r = c.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2; g = l.length > 1 ? { d: Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) || 1, z: a.z, dois: true } : l.length ? (ponta ? { d: Math.max(10, Math.hypot(l[0].x - mx, l[0].y - my)), z: a.z, mx, my } : { x: l[0].x, y: l[0].y, px: a.px, py: a.py, r }) : null; };
      palco.onpointerdown = (ev) => { if (ev.button > 0) return; ev.preventDefault(); dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); try { palco.setPointerCapture(ev.pointerId); } catch { /* o ponteiro já saiu */ } comeca(!!ev.target.dataset.ponta); };
      palco.onpointermove = (ev) => { if (!dedos.has(ev.pointerId) || !g) return; dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); const l = [...dedos.values()];
        if (g.dois) zoom(g.z * Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) / g.d); else if (g.mx != null) zoom(g.z * Math.hypot(ev.clientX - g.mx, ev.clientY - g.my) / g.d); else { a.px = g.px + (ev.clientX - g.x) / g.r.width; a.py = g.py + (ev.clientY - g.y) / g.r.height; mostra(); } };
      palco.onpointerup = palco.onpointercancel = (ev) => { dedos.delete(ev.pointerId); comeca(false); };
      palco.addEventListener('wheel', (ev) => { ev.preventDefault(); zoom(a.z * Math.exp(-ev.deltaY * 0.0012)); }, { passive: false });
      addEventListener('keydown', tecla, true); addEventListener('resize', lugar);
      document.body.append(fundo); mostra(); barras.z.b.focus();
    });
  }
  raiz.editorFoto = { abrir, apagar, quadro, ajustar, enquadra, cores, limpo, mudou };
})(typeof window !== 'undefined' ? window : globalThis);
