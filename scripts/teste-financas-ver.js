'use strict';
/* 02/01/2027 — a tela do Financeiro, com a lista comprida. O dono:
     "eu tive q baixar o documento pra visualizar. Não tem nada mais fácil pra eu só clicar e conseguir uma mini visualização?"
     "qdo clico no lapis … a barrinha lateral, ela sobe tudo lá pro início, e como a conta está no meio, eu tenho q descer d novo até a metade. tinha q fazer já abrir embaixo."
   A tela de produção (lib/checkout/painel/financas.html), com as respostas da rota e um PDF.js de mentira no lugar do de verdade. Nenhum dado real. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const h = require('../lib/checkout/painel/financas').renderizar({ LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }), js = h.slice(h.indexOf('<script>') + 8, h.lastIndexOf('</script>'));
/* o PDF.js de mentira: um documento de N páginas, que desenha quando o teste deixa */
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-ver-')); fs.mkdirSync(path.join(PASTA, 'comum', 'terceiros'), { recursive: true }); fs.writeFileSync(path.join(PASTA, 'comum', 'terceiros', 'package.json'), '{"type":"module"}');
fs.writeFileSync(path.join(PASTA, 'comum', 'terceiros', 'pdf-4.10.38.min.js'), 'export const GlobalWorkerOptions = {};\nexport function getDocument(o) { return globalThis.__pdfDeTeste(o, GlobalWorkerOptions); }\n');
const espera = (ms) => new Promise((k) => setTimeout(k, ms || 15));
function tela(o) {
  o = o || {}; const els = {}, ouve = {}, idas = [], criados = [];
  const el = (id) => els[id] || (els[id] = (() => { let html = ''; const e = { id, textContent: '', className: '', hidden: id === 'ver', scrollTop: 0, filhos: [], rolou: [], click() {}, appendChild(x) { e.filhos.push(x); }, scrollIntoView(q) { e.rolou.push(q); } };
    /* como no navegador: refazer o HTML de um quadro joga fora o que havia dentro, e a lista nova nasce no começo */
    Object.defineProperty(e, 'innerHTML', { get: () => html, set: (v) => { html = v; e.filhos = []; if (id === 'lista') el('arqs').scrollTop = 0; } }); return e; })());
  const doc = (id, ext, mes) => ({ id, rev: 1, nome: id + '<.' + ext, ext, de: mes || '2026-11', ate: mes || '2026-11', origem: 'banco', tipo: 'nf', bytes: 2048, avisos: [], obs: '', geral: false });
  const docs = o.docs || [doc('F1', 'pdf'), doc('F2', 'jpg'), doc('F3', 'xlsx'), doc('F4', 'png', '2026-10'), doc('F5', 'webp', '2026-10')];
  const document = { getElementById: el, addEventListener: (t, f) => { ouve[t] = f; }, body: { classList: { add() {}, remove() {} } }, createElement: (tag) => { const x = { tag, filhos: [], getContext: () => ({ de: tag }), appendChild(y) { x.filhos.push(y); } }; criados.push(x); return x; } };
  const fetch = async (u, op) => {
    idas.push({ u, op });
    if (u.startsWith('/g/financas-arquivo')) return (o.arquivo || (() => ({ ok: true, blob: async () => new Blob(['%PDF-de-teste']) })))(u);
    const x = u.startsWith('/g/financas-ler') ? { ok: true, ano: '2026', anos: ['2026'], hoje: '2026-12', origens: { banco: 'Banco', outro: 'Outro' }, tipos: { nf: 'Nota', outro: 'Outro' }, docs: JSON.parse(JSON.stringify(docs)), tirados: [], magalu: null,
        quadro: [{ origem: 'banco', tipo: 'nf', faltam: [], meses: Array.from({ length: 12 }, (_, i) => docs.filter((d) => +d.de.slice(5) === i + 1).map((d) => d.id)) }] }
      : u.startsWith('/g/financas-mudar') ? (() => { const c = JSON.parse(op.body), d = docs.find((y) => y.id === c.id); Object.assign(d, { rev: d.rev + 1, obs: c.obs }); return { ok: true, doc: Object.assign({}, d) }; })()
      : u.startsWith('/g/financas-movimento') ? { ok: true, contas: [], fora: [], faltam: 0 } : { ok: true, quem: [], saques: [], pagamentos: [] };
    return { status: 200, json: async () => x };
  };
  new Function('document', 'location', 'history', 'fetch', 'addEventListener', 'matchMedia', js)(document, { search: o.chave ? '?k=' + o.chave : '', pathname: '/g/financas', origin: 'file://' + PASTA }, { replaceState() {} }, fetch, () => {}, () => ({ matches: false }));
  const clica = (id, data) => ouve.click({ target: { closest: () => ({ id: id || '', dataset: data || {} }) }, preventDefault() {} });
  return { els: new Proxy({}, { get: (_, id) => el(id) }), clica, ouve, idas, criados, arquivos: () => idas.filter((x) => x.u.startsWith('/g/financas-arquivo')) };
}
(async () => {
  const NAO = 'Não consegui abrir este arquivo aqui. Ele continua guardado: baixe no ⬇ aqui em cima.';
  /* ═══ A — o botão de ver: só no que dá pra mostrar (PDF e foto), antes do de baixar, e os outros três continuam ═══ */
  { const t = tela(); await espera(); const [, f1, f2, f3, f4, f5] = t.els.lista.innerHTML.split('<div class="it">');
    const ordem = (x, id) => new RegExp('<span class="bt"><button type="button" data-ver="' + id + '" title="Ver aqui, sem baixar" aria-label="Ver ' + id + '&lt;\\.[a-z]+">👁</button><a [^>]*>⬇</a><button[^>]*data-ed="' + id + '"[^>]*>✏️</button><button[^>]*data-tirar="' + id + '"[^>]*>✕</button></span>').test(x);
    assert.ok(ordem(f1, 'F1') && ordem(f2, 'F2') && ordem(f4, 'F4') && ordem(f5, 'F5'), 'PDF, jpg, png e webp têm o 👁, na frente dos outros');
    assert.ok(!f3.includes('data-ver') && /<span class="bt"><a [^>]*>⬇<\/a><button[^>]*data-ed="F3"/.test(f3), 'a planilha não tem o que mostrar: só baixa');
    assert.ok(t.els.ver.hidden && !t.arquivos().length, 'nada abre sozinho'); }

  /* ═══ B — a foto: vem pela rota de baixar (com a chave de quem abriu pela chave, no cabeçalho), e é mostrada numa imagem ═══ */
  { const soltos = [], de = URL.revokeObjectURL; URL.revokeObjectURL = (u) => { soltos.push(u); de.call(URL, u); };
    try {
      const t = tela({ chave: 'abc', arquivo: () => ({ ok: true, blob: async () => new Blob(['foto']) }) }); await espera(); t.clica('', { ver: 'F2' }); await espera();
      const ida = t.arquivos()[0], img = t.els.verdentro.filhos[0];
      assert.deepStrictEqual([t.arquivos().length, ida.u, ida.op.headers['x-admin-key'], ida.op.credentials], [1, '/g/financas-arquivo?id=F2', 'abc', 'same-origin'], 'a chave vai no cabeçalho, nunca no endereço do pedido');
      assert.ok(!t.els.ver.hidden && t.els.vernome.textContent === 'F2<.jpg' && t.els.verbaixa.href === '/g/financas-arquivo?id=F2&k=abc', 'o quadro abre com o nome e o ⬇ do arquivo');
      assert.ok(t.els.verdentro.filhos.length === 1 && img.tag === 'img' && /^blob:/.test(img.src) && img.alt === 'F2<.jpg' && t.els.verdentro.innerHTML === '', 'a foto é uma imagem; o nome entra como texto, nunca como HTML');
      /* a foto que o navegador não abre é dita, com o ⬇ ainda ali */
      img.onerror(); assert.ok(t.els.verdentro.innerHTML.includes(NAO) && !t.els.ver.hidden);
      /* outro arquivo no lugar: o de antes é solto; fechar (no ✕ ou no Esc) solta o último e esvazia */
      t.clica('', { ver: 'F4' }); await espera(); assert.deepStrictEqual([soltos.length, soltos[0], t.els.verdentro.filhos.length, t.els.vernome.textContent], [1, img.src, 1, 'F4<.png']);
      t.clica('verfecha'); assert.ok(t.els.ver.hidden && soltos.length === 2 && !t.els.verdentro.filhos.length && t.els.verdentro.innerHTML === '');
      t.clica('', { ver: 'F5' }); await espera(); t.ouve.keydown({ key: 'a' }); assert.ok(!t.els.ver.hidden); t.ouve.keydown({ key: 'Escape' }); assert.ok(t.els.ver.hidden && soltos.length === 3);
      /* o que não se mostra não se pede, nem com o clique forjado; o que não existe, também não */
      const antes = t.arquivos().length; t.clica('', { ver: 'F3' }); t.clica('', { ver: 'F99' }); await espera(); assert.ok(t.els.ver.hidden && t.arquivos().length === antes);
    } finally { URL.revokeObjectURL = de; } }

  /* ═══ C — a rota recusou, ou a rede caiu: diz, e não mostra nada pela metade ═══ */
  for (const arquivo of [() => ({ ok: false, blob: async () => new Blob(['{"ok":false}']) }), () => { throw new Error('rede'); }]) { const t = tela({ arquivo }); await espera(); t.clica('', { ver: 'F2' }); await espera();
    assert.ok(!t.els.ver.hidden && t.els.verdentro.innerHTML === '<p class="nota" style="color:var(--difere)">' + NAO + '</p>' && !t.els.verdentro.filhos.length && !t.criados.length); }

  /* ═══ D — o PDF: desenhado página por página pelo PDF.js da casa, até 15; o que passa é dito ═══ */
  { let paginas = 3, destruidos = 0, opcoes = null, trabalhador = null, solta = null, recusa = false; const desenhadas = [];
    globalThis.__pdfDeTeste = (o, g) => { opcoes = o; trabalhador = g.workerSrc; return { destroy() { destruidos++; }, promise: recusa ? Promise.reject(new Error('com senha')) : Promise.resolve({ numPages: paginas,
      getPage: async (i) => ({ getViewport: ({ scale }) => ({ width: 500 * scale, height: 700 * scale }), render: ({ canvasContext, viewport }) => ({ promise: (solta ? new Promise((k) => { solta.push(k); }) : Promise.resolve()).then(() => { desenhadas.push([i, canvasContext.de, Math.round(viewport.width)]); }) }) }) }) }; };
    const t = tela(); await espera(); t.clica('', { ver: 'F1' }); await espera(60); let c = t.els.verdentro;
    assert.deepStrictEqual([c.filhos.map((x) => x.tag + ' ' + x.width + 'x' + x.height), desenhadas], [Array(3).fill('canvas 584x818'), [[1, 'canvas', 584], [2, 'canvas', 584], [3, 'canvas', 584]]], 'cada página numa tela de desenho, na largura do quadro');
    assert.ok(opcoes.data instanceof Uint8Array && opcoes.isEvalSupported === false && trabalhador === 'file://' + PASTA + '/comum/terceiros/pdf-worker-4.10.38.min.js' && !t.els.ver.hidden && t.els.vernome.textContent === 'F1<.pdf');
    /* o PDF comprido: as 15 primeiras, e a frase que diz quantas são */
    paginas = 40; desenhadas.length = 0; t.clica('', { ver: 'F1' }); await espera(80); c = t.els.verdentro; const fim = c.filhos[15];
    assert.deepStrictEqual([destruidos, c.filhos.length, desenhadas.length, fim.tag, fim.textContent], [1, 16, 15, 'p', 'Mostrei as 15 primeiras páginas, de 40. Pra ver todas, baixe no ⬇ aqui em cima.']);
    paginas = 15; t.clica('', { ver: 'F1' }); await espera(80); assert.ok(t.els.verdentro.filhos.length === 15 && t.els.verdentro.filhos.every((x) => x.tag === 'canvas'), 'com 15 certinhas, nenhuma frase');
    /* fechou (ou abriu outro) no meio do desenho: o PDF de antes para, e não põe página no que veio depois */
    paginas = 5; solta = []; desenhadas.length = 0; const ate = destruidos; t.clica('', { ver: 'F1' }); await espera(40); assert.ok(solta.length === 1 && !t.els.verdentro.filhos.length);
    t.clica('', { ver: 'F2' }); await espera(40); assert.ok(destruidos === ate + 2 && t.els.verdentro.filhos.length === 1 && t.els.verdentro.filhos[0].tag === 'img');
    solta.shift()(); await espera(40); assert.ok(t.els.verdentro.filhos.length === 1 && t.els.verdentro.filhos[0].tag === 'img' && t.els.vernome.textContent === 'F2<.jpg' && solta.length === 0, 'a página atrasada não entra na foto');
    solta = []; t.clica('', { ver: 'F1' }); await espera(40); t.clica('verfecha'); solta.shift()(); await espera(40); assert.ok(t.els.ver.hidden && !t.els.verdentro.filhos.length && t.els.verdentro.innerHTML === '', 'fechado fica fechado');
    /* o PDF que não abre (com senha, estragado): diz por quê, e o ⬇ continua ali */
    solta = null; recusa = true; t.clica('', { ver: 'F1' }); await espera(60);
    assert.ok(!t.els.ver.hidden && t.els.verdentro.innerHTML === '<p class="nota" style="color:var(--difere)">' + NAO + ' Se o PDF tem senha, é por isso.</p>' && !t.els.verdentro.filhos.length); }

  /* ═══ E — o lápis abre ali, e a lista fica onde a pessoa estava ═══ */
  { const t = tela(), e = t.els; await espera(); const arqs = e.arqs, ed = e.naedicao;
    arqs.scrollTop = 120; t.clica('', { ed: 'F2' });
    assert.ok(/<div class="it" id="naedicao"><span class="nome">F2&lt;\.jpg<\/span><form class="ed" data-id="F2">/.test(e.lista.innerHTML) && (e.lista.innerHTML.match(/id="naedicao"/g) || []).length === 1, 'o formulário fica na linha do arquivo');
    assert.deepStrictEqual([arqs.scrollTop, ed.rolou], [120, [{ block: 'nearest' }]], 'a lista não volta pro começo, e o formulário aparece inteiro sem pular');
    /* cancelar e salvar: continua no mesmo lugar */
    arqs.scrollTop = 130; t.clica('desiste'); assert.ok(arqs.scrollTop === 130 && !e.lista.innerHTML.includes('<form'));
    t.clica('', { ed: 'F2' }); arqs.scrollTop = 140; t.ouve.submit({ target: { closest: () => ({ dataset: { id: 'F2' }, elements: { origem: { value: 'banco' }, tipo: { value: 'nf' }, de: { value: '2026-11' }, ate: { value: '2026-11' }, obs: { value: 'visto' }, geral: { checked: false } } }) }, preventDefault() {} });
    await espera(40); assert.ok(e.msg.textContent === 'mudado' && arqs.scrollTop === 140 && e.lista.innerHTML.includes('visto') && !e.lista.innerHTML.includes('<form'), 'depois de salvar, também');
    /* tirar um arquivo: a lista é a mesma, fica onde estava */
    arqs.scrollTop = 90; t.clica('', { ver: 'F4' }); await espera(); assert.ok(arqs.scrollTop === 90, 'ver um documento não mexe na lista');
    /* outra lista (um mês do quadro) começa do começo; voltar pro ano, também */
    arqs.scrollTop = 150; t.clica('', { l: '0', m: '9' }); assert.ok(arqs.scrollTop === 0 && /out\/2026 · Banco · Nota/.test(e.lista.innerHTML) && /2 arquivos/.test(e.lista.innerHTML));
    arqs.scrollTop = 60; t.clica('', { ed: 'F4' }); assert.ok(arqs.scrollTop === 60, 'dentro do mês, a mesma regra'); t.clica('desiste');
    arqs.scrollTop = 70; t.clica('limpar'); assert.ok(arqs.scrollTop === 0 && /Tudo de 2026/.test(e.lista.innerHTML));
    /* o lápis de cima (do resultado do envio) abre em cima: a lista não ganha formulário nem é rolada */
    const n = ed.rolou.length; arqs.scrollTop = 110; t.clica('', { ed: 'F1', cima: '1' }); assert.ok(!e.lista.innerHTML.includes('<form') && ed.rolou.length === n && arqs.scrollTop === 110); }

  /* ═══ F — o que é do desenho da tela: o quadro de ver nasce fechado, os dois quadros de cima têm a mesma altura no computador, e o calendário do campo segue a tela escura ═══ */
  assert.ok(/<aside id="ver" hidden /.test(h) && /<div class="lados iguais"><section class="carta" id="quadro"><\/section><section class="carta" id="lista"><\/section><\/div>/.test(h) && /<div class="lados" id="movimento" hidden>/.test(h));
  assert.ok(/@media \(min-width:861px\)\{ \.lados\.iguais\{align-items:stretch\} [^\n]*\.iguais #arqs\{flex:1 1 0;height:0;min-height:340px;max-height:none\} \}/.test(h) && /#arqs\{max-height:340px;overflow:auto\}/.test(h) && /form\.ed input\{color-scheme:dark\}/.test(h));
  fs.rmSync(PASTA, { recursive: true, force: true });
  console.log('✓ teste-financas-ver: o PDF e a foto abrem na tela sem baixar, e o lápis abre ali, sem a lista voltar pro começo');
})().catch((e) => { console.error(e); process.exit(1); });
