/* 27/12/2026 — Toolbox 2.1.50: a tela Criar fotos manda o pedido e a foto pro campo do GPT e do Gemini (o dono: "só abriu. A foto e o prompt não foram").
   A peça de produção (bg-fotos.js) com o navegador e a página de mentira. Marcador estável [TOOLBOX-FOTOS]. */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const F = require('../toolbox-extensao/bg-fotos');
const dir = path.join(__dirname, '..', 'toolbox-extensao');
const DE = { url: 'https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-drive-imagens/fotos#pastinha' };
const FOTO = 'data:image/png;base64,' + Buffer.from('foto').toString('base64');

function navegador(o = {}) {
  const g = {}, abas = {}, log = { criou: [], inj: [], foco: [] }; let prox = 10;
  return { log, abas, passo: 1, sobra: o.sobra || 0, storage: { local: { get: async (k) => ({ [k]: g[k] }), set: async (x) => { Object.assign(g, JSON.parse(JSON.stringify(x))); } } },
    tabs: { update: async (id, c) => { log.foi = c.url; abas[id].url = c.url; }, get: async (id) => { if (!abas[id]) throw new Error('No tab'); return abas[id]; }, query: async () => [] },
    windows: { get: async (id) => { if (!o.jan || !o.jan[id]) throw new Error('No window'); return Object.assign({ id }, o.jan[id]); }, update: async (id, c) => { if (c.width) { log.medidas = (log.medidas || []).concat([[id, c.left, c.width, c.height]]); if (o.jan && o.jan[id]) Object.assign(o.jan[id], c); return; } log.foco.push(id); log.como = (log.como || []).concat([[id, c.state || '']]); }, create: async (c) => { log.criou.push(c); const id = prox++; if (o.jan && !o.semJanela) o.jan[id + 100] = o.jan[id + 100] || { type: 'popup', state: 'normal', left: c.left, width: c.width }; abas[id] = { id, windowId: id + 100, status: o.carregando ? 'loading' : 'complete', url: o.login ? 'https://accounts.google.com/x' : c.url }; return { id: id + 100, left: o.torta ? 5 : c.left, width: c.width, tabs: [abas[id]] }; } },
    scripting: { executeScript: async (x) => { log.inj.push(x); if (o.nega) throw new Error(o.nega); return [{ result: 'r' in o ? o.r : { foto: x.args[1] ? 'sim' : null, texto: true } }]; } } };
}
const T = (t) => '[TOOLBOX-FOTOS] ' + t;

/* a página: um campo que trata o Ctrl+V como o site, e o botão de enviar */
async function pagina(o, ...args) {
  const antes = {}, g = globalThis, reg = { colou: [], enviou: 0, mini: 2 };
  const campo = { innerText: o.texto || '', focus() {}, closest: () => ({ querySelectorAll: (q) => ({ length: q.includes('blob:') ? (o.anexo ? 1 : 0) : reg.mini }) }), dispatchEvent(ev) { const d = ev.clipboardData; if (d.arq.length) { reg.colou.push('foto:' + d.arq[0].type); if (!o.recusaFoto && !o.engole) reg.mini++; return !!o.recusaFoto; } if (o.corta && reg.colou.length >= o.corta) return false; reg.maior = Math.max(reg.maior || 0, d.txt.length); campo.innerText += d.txt; reg.colou.push('texto'); return false; }, click() { reg.enviou++; } };
  const falsos = { setTimeout: (f) => setImmediate(f), document: { querySelector: (s) => (!o.semCampo && s.includes(o.sel) ? campo : null) },
    ClipboardEvent: class { constructor(t, x) { if (!o.ignora) this.clipboardData = x.clipboardData; } }, DataTransfer: class { constructor() { this.arq = []; this.txt = ''; this.items = { add: (f) => this.arq.push(f) }; } setData(t, v) { this.txt = v; } } };
  for (const k of Object.keys(falsos)) { antes[k] = g[k]; g[k] = falsos[k]; }
  try { return { r: await F.preencher(...args), reg, campo }; } finally { for (const k of Object.keys(antes)) { if (antes[k] === undefined) delete g[k]; else g[k] = antes[k]; } }
}

(async () => {
  /* os dois de uma vez, encaixados ao lado da pastinha */
  let n = navegador(), p = F.criar(n);
  const ped = { destinos: ['gpt', 'gemini'], pedido: 'troca o fundo', foto: FOTO, tela: { x: 0, y: 0, w: 2000, h: 1000 } };
  let r = await p.atender(ped, DE);
  assert.deepStrictEqual(r, { ok: true, textos: ['GPT: foto e prompt no lugar. É só enviar.', 'Gemini: foto e prompt no lugar. É só enviar.'] }, T(JSON.stringify(r)));
  assert.deepStrictEqual(n.log.criou.map((c) => [c.url, c.left, c.width]), [['https://chatgpt.com/', 0, 720], ['https://gemini.google.com/app', 720, 720]], T('as janelas'));
  assert.ok(n.log.inj.every((x) => x.world === 'MAIN' && x.args[0] === 'troca o fundo' && x.args[1] === FOTO), T('o que vai pra página'));

  /* sem vão: a pastinha (com zoom de 120% no Firefox a página enxerga a tela menor) encosta na direita, e as outras dividem o resto */
  { const DEp = { url: DE.url, tab: { id: 50, windowId: 150 } }, tela = { a: 600, x: 0, y: 0, w: 2000, h: 1000 }, jan = () => ({ 150: { type: 'popup', width: 720, left: 1700 } });
    let k = navegador({ jan: jan() }), q = F.criar(k); await q.atender({ ...ped, tela, destinos: ['gpt'] }, DEp);
    assert.deepStrictEqual([k.log.criou.map((c) => [c.left, c.top, c.width, c.height]), k.log.medidas], [[[0, 0, 1680, 1200]], [[150, 1680, 720, 1200]]], T('uma só: ocupa todo o resto — ' + JSON.stringify([k.log.criou, k.log.medidas])));
    k.log.medidas = []; await q.atender({ ...ped, tela, destinos: ['gemini'] }, DEp);
    assert.deepStrictEqual([k.log.criou[1].left, k.log.criou[1].width, k.log.medidas], [840, 840, [[110, 0, 840, 1200], [150, 1680, 720, 1200]]], T('chegou a outra: dividem — ' + JSON.stringify([k.log.criou[1], k.log.medidas])));
    k.log.medidas = []; await q.atender({ ...ped, tela }, DEp); assert.deepStrictEqual([k.log.criou.length, k.log.medidas], [2, []], T('nada novo: não mexe no lugar de ninguém'));
    k = navegador({ jan: jan(), sobra: 8, torta: true }); await F.criar(k).atender({ ...ped, tela: { ...tela, a: 720, x: -2000 } }, DEp);
    assert.deepStrictEqual(k.log.criou.map((c) => [c.left, c.width]), [[-2000, 648], [-1360, 648]], T('2º monitor, sem zoom, com a beirada do Windows')); assert.strictEqual(k.log.medidas.filter((x) => x[0] !== 150).length, 2, T('abriu fora da medida: acerta'));
    /* "Os dois" manda dois recados ao mesmo tempo */
    for (const juntos of [undefined, ['gpt', 'gemini']]) { const J = jan(); k = navegador({ jan: J }); q = F.criar(k); await Promise.all(['gpt', 'gemini'].map((d) => q.atender({ ...ped, destinos: [d], tela: { ...tela, juntos } }, DEp)));
      assert.deepStrictEqual([110, 111].map((i) => [J[i].left, J[i].width]), [[0, 840], [840, 840]], T('ao mesmo tempo, dividem — ' + JSON.stringify(J))); if (juntos) assert.strictEqual(k.log.criou[0].width, 840, T('já abre na metade')); }
    /* pastinha estreita, que a Toolbox alarga: o 2º recado traz a medida de antes, e isso não é zoom */
    { const J = { 150: { type: 'popup', width: 280, left: 744 } }; k = navegador({ jan: J }); q = F.criar(k); await Promise.all(['gpt', 'gemini'].map((d) => q.atender({ ...ped, destinos: [d], tela: { a: 280, x: 0, y: 0, w: 1024, h: 768, juntos: ['gpt', 'gemini'] } }, DEp)));
      assert.deepStrictEqual([J[150].left, J[150].width, J[150].height, k.log.criou.map((c) => c.height)], [694, 330, 768, [768, 768]], T('dentro da tela — ' + JSON.stringify(J))); }
    k = navegador({ jan: { 150: { type: 'normal', width: 1900 } } }); await F.criar(k).atender({ ...ped, tela }, DEp); assert.ok(!k.log.medidas && k.log.criou[1].left === 720, T('painel numa aba comum: não mexe na janela do navegador')); }

  /* de novo: a mesma janela; saiu do site ou fechou: outra */
  r = await p.atender({ ...ped, destinos: ['gpt'], foto: null }, DE);
  assert.ok(r.ok && /GPT: prompt no lugar/.test(r.textos[0]) && n.log.criou.length === 2 && n.log.foco.length === 1, T('reaproveita — ' + JSON.stringify(r)));
  await p.atender({ ...ped, destinos: ['gemini'] }, DE);
  assert.strictEqual(n.log.criou.length, 2, T('a janela do Gemini também ficou anotada'));
  n.abas[n.log.inj[0].target.tabId].url = 'https://outro.com/';
  await p.atender({ ...ped, destinos: ['gpt'] }, DE);
  assert.strictEqual(n.log.criou.length, 3, T('a aba que mudou de site não é usada'));

  /* a conta do Gemini: abre na escolhida, e troca na mesma janela */
  n = navegador(); p = F.criar(n); await p.atender({ ...ped, destinos: ['gemini'], conta: 1 }, DE); assert.strictEqual(n.log.criou[0].url, 'https://gemini.google.com/u/1/app', T('2ª conta'));
  await p.atender({ ...ped, destinos: ['gemini'], conta: 1 }, DE); assert.ok(!n.log.foi && n.log.criou.length === 1, T('mesma conta: não recarrega'));
  await p.atender({ ...ped, destinos: ['gemini'], conta: 0 }, DE); assert.deepStrictEqual([n.log.foi, n.log.criou.length], ['https://gemini.google.com/app', 1], T('volta pra 1ª na mesma janela'));
  for (const conta of ['x', -1, 99, undefined]) { n = navegador(); await F.criar(n).atender({ ...ped, destinos: ['gemini'], conta }, DE); assert.strictEqual(n.log.criou[0].url, 'https://gemini.google.com/app', T('conta ruim: a 1ª')); }
  /* a página que nunca acaba de carregar também é preenchida */
  n = navegador({ carregando: true }); r = await F.criar(n).atender({ ...ped, destinos: ['gpt'] }, DE); assert.ok(r.ok, T('carregando — ' + JSON.stringify(r)));

  /* as três juntas */
  { const jan = { 110: { type: 'popup' }, 111: { type: 'popup', state: 'minimized' }, 150: { type: 'popup' }, 900: { type: 'normal' } };
    n = navegador({ jan }); p = F.criar(n); await p.atender(ped, DE); n.abas[50] = { id: 50, windowId: 150, url: DE.url }; await p.ola({ url: DE.url, tab: { id: 50 } });
    n.log.foco.length = 0; n.log.como = [];
    assert.strictEqual(await p.focou(900, 1000), false); assert.strictEqual(await p.focou(150, 5000), true, T('veio do navegador pra pastinha'));
    assert.deepStrictEqual(n.log.como, [[110, ''], [111, 'normal'], [150, '']], T('traz as outras (a minimizada volta) e devolve o foco — ' + JSON.stringify(n.log.como)));
    assert.strictEqual(await p.focou(110, 5100), false, T('o foco que ela mesma causou não conta'));
    await p.focou(-1, 5150); assert.strictEqual(await p.focou(150, 5900), false, T('nem com a passada no meio'));
    assert.strictEqual(await p.focou(111, 9000), false, T('de uma pra outra do grupo: não mexe'));
    await p.focou(-1, 9100); assert.strictEqual(await p.focou(110, 9200), false, T('só passou de uma janela pra outra'));
    await p.focou(-1, 9300); assert.strictEqual(await p.focou(110, 20000), true, T('voltou de outro programa'));
    delete n.abas[50]; await p.focou(-1, 30000); n.log.como = []; await p.focou(111, 40000); assert.deepStrictEqual(n.log.como.map((x) => x[0]), [110, 111], T('a fechada sai do grupo'));
    jan[110].type = 'normal'; await p.focou(-1, 50000); assert.strictEqual(await p.focou(111, 60000), false, T('aba arrastada pro navegador comum não vem'));
    await p.ola({ url: 'https://golpe.com/', tab: { id: 77 } }); assert.strictEqual(await p.focou(900, 70000), false); }

  /* só a nossa tela manda, e só com pedido direito */
  n = navegador(); p = F.criar(n);
  for (const url of ['https://mover-pedidos-aguardando-x-atendido.onrender.com/fragil/', 'https://golpe.com/amb-drive-imagens/fotos', undefined]) assert.ok(/recusado/.test((await p.atender(ped, { url })).textos[0]), T('recusa ' + url));
  for (const x of [{ destinos: ['outro'] }, { destinos: ['toString'] }, { pedido: ' ' }, { foto: 'https://x/y.png' }]) assert.strictEqual((await p.atender({ ...ped, ...x }, DE)).ok, false, T(JSON.stringify(x)));
  assert.strictEqual(n.log.criou.length + n.log.inj.length, 0, T('e não abre nada'));

  /* pediu login em outro endereço: nada é posto lá */
  n = navegador({ login: true }); r = await F.criar(n).atender({ ...ped, destinos: ['gemini'] }, DE);
  assert.ok(!r.ok && n.log.inj.length === 0 && /não respondeu/.test(r.textos[0]), T('login — ' + JSON.stringify(r)));
  /* cada falha tem a frase dela, nunca "no lugar" */
  for (const [o, esp] of [[{ nega: 'Cannot access contents of the page' }, /permissão/], [{ nega: 'Frame with ID 0 is showing error page' }, /não abriu/], [{ r: { motivo: 'cheio' } }, /não enviados/], [{ r: { motivo: 'sem-campo' } }, /logado/], [{ r: { foto: 'nao', texto: true } }, /a foto não/], [{ r: { foto: 'nao-vi', texto: true } }, /não vi a foto/], [{ r: { foto: 'sim', texto: false } }, /o prompt não/], [{ r: { foto: 'sim', texto: true, fim: false } }, /cortado/], [{ r: null }, /não respondeu/]]) {
    r = await F.criar(navegador(o)).atender({ ...ped, destinos: ['gpt'] }, DE); assert.ok(!r.ok && esp.test(r.textos[0]), T(JSON.stringify([o, r])));
  }

  /* dentro da página */
  for (const sel of ['#prompt-textarea', 'rich-textarea', 'main .ProseMirror', 'main [contenteditable="true"][role="textbox"]']) {
    const x = await pagina({ sel }, 'troca o fundo\npor branco', FOTO);
    assert.deepStrictEqual([x.r, x.reg.colou, x.reg.enviou], [{ foto: 'sim', texto: true, fim: true }, ['foto:image/png', 'texto'], 0], T(sel + ' ' + JSON.stringify(x.r)));
  }
  /* prompt comprido: em partes, sem perder nada, quebrando na linha */
  { const longo = Array.from({ length: 400 }, (_, i) => 'linha ' + i + ' do prompt comprido').join('\n'), y = await pagina({ sel: '#prompt-textarea' }, longo, null);
    assert.ok(y.r.texto && y.r.fim && y.reg.colou.length > 2 && y.campo.innerText === longo && y.reg.maior <= 3500, T('comprido — ' + JSON.stringify([y.reg, y.campo.innerText.length, longo.length])));
    const z = await pagina({ sel: '#prompt-textarea', corta: 2 }, longo, null); assert.ok(z.r.fim === false, T('chegou cortado — ' + JSON.stringify(z.r))); }
  let x = await pagina({ sel: 'rich-textarea', ignora: true }, 'novo', FOTO); assert.deepStrictEqual(x.r, { foto: 'sim', texto: true, fim: true }, T('Firefox: o evento criado sem a foto dentro'));
  x = await pagina({ sel: '#prompt-textarea', texto: 'rascunho dele' }, 'novo', FOTO);
  assert.ok(x.r.motivo === 'cheio' && !x.reg.colou.length && x.campo.innerText === 'rascunho dele', T('não mexe no que ele já escreveu'));
  x = await pagina({ sel: '#prompt-textarea', anexo: true }, 'novo', FOTO); assert.ok(x.r.motivo === 'cheio' && !x.reg.colou.length, T('foto antiga não enviada: não mistura'));
  x = await pagina({ sel: '#prompt-textarea', recusaFoto: true }, 'novo', FOTO); assert.ok(x.r.foto === 'nao' && x.r.texto, T('o site não pegou a foto'));
  x = await pagina({ sel: '#prompt-textarea', engole: true }, 'novo', FOTO); assert.ok(x.r.foto === 'nao-vi' && x.r.texto, T('o site aceitou o Ctrl+V e a foto não apareceu — ' + JSON.stringify(x.r)));
  x = await pagina({ sel: 'x', semCampo: true }, 'novo', null); assert.strictEqual(x.r.motivo, 'sem-campo', T('sem campo'));

  /* carregada nos dois navegadores, e sem script fixo nos sites (só na janela que ela abriu) */
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.ok(man.background.scripts.includes('bg-fotos.js') && /importScripts\([^)]*'bg-fotos\.js'/.test(fs.readFileSync(path.join(dir, 'bg-toolbox.js'), 'utf8')), T('o fundo'));
  assert.ok(!man.content_scripts.some((c) => c.matches.some((s) => /chatgpt|gemini/.test(s))), T('nenhum script nas outras abas do GPT/Gemini'));
  console.log('[TOOLBOX-FOTOS] ok — preenche os dois, reaproveita a janela, não envia, não apaga rascunho e diz cada falha');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
