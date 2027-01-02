'use strict';
/* 31/12/2026 — A TELA CRIAR KITS (lib/drive-imagens-kit-tela.html): o ANDAMENTO do "Criar no Bling", os "em todos os kits" do topo e os 20 KITS POR VEZ. O dono, na mesma tarde:
     · "quando eu clico lá embaixo Criar no Bling, tenta mostrar uma telinha de atualização de quanto tá indo funcionando. hoje só mostra nno topo da tela 'Criando no Bling…'";
     · "faz um botão no topo tb, se eu quiser, pra abrir variação pra todos os Kits. E tb se eu quiser copiar fotos pra todos";
     · "vi q vc liberou só até 10 kits por vez, não tem como aumentar, até 20 ?".
   Aqui rodam as funções DA TELA de produção (tiradas do arquivo) com uma página de mentira, e as rotas de produção com o Bling falso (scripts/_kit-bling-falso). Marcador estável
   [KIT-ANDAMENTO]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { montar, kit } = require('./_kit-bling-falso');
const raiz = path.join(__dirname, '..'), html = fs.readFileSync(path.join(raiz, 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), tem = (re, o) => assert.ok(re.test(html), 'a tela: ' + o);
const pedaco = (re, o) => { const m = re.exec(html); assert.ok(m, 'achei na tela: ' + o); return m[0]; };
const F_CRIAR = pedaco(/async function criarUmPorUm\([\s\S]*?\n(?=\/\* \(31\/12\) ATÉ 20 KITS POR VEZ)/, 'criarUmPorUm');
const F_PARTES = pedaco(/const MAX_KITS=20,PARTE=5;[\s\S]*?\n(?=\$\('ver'\)\.onclick=)/, 'lerEmPartes');
const F_ANDA = pedaco(/const fechaAnda=[\s\S]*?\n(?=\$\('andaFechar'\)\.onclick=fechaAnda;)/, 'andamento');
const F_TODOS = pedaco(/const TODOS=[\s\S]*?\n(?=\/\* as fotos do produto de origem)/, 'os "em todos os kits"');
const calado = console.log; console.log = () => {};

(async () => {
  /* ══ 1. UM KIT POR PEDIDO ══ (era o lote num pedido só: a tela ficava muda até o fim) */
  { const criarUmPorUm = new Function(F_CRIAR + ';return criarUmPorUm')();
    const roda = async (respostas, n) => { const fez = [], kits = Array.from({ length: n || respostas.length }, (_, i) => ({ vezes: i + 2, sku: 'K' + i })); let i = 0;
      const api = async (rota, c) => { fez.push(['api', rota, c.skuBase, c.kits.map((k) => k.sku)]); const r = respostas[i++]; if (r instanceof Error) throw r; return r; };
      const r = await criarUmPorUm(api, 'PAI', kits, { indo: (j) => fez.push(['indo', j]), feito: (j, x) => fez.push(['feito', j, x]) }); return { r, fez }; };
    const bom = (o) => ({ resultados: [Object.assign({ ok: true, criado: true }, o)] });
    /* todos certos: um pedido por kit, na ordem, cada um com o "indo" antes e o "feito" depois */
    let x = await roda([bom({ id: 1 }), bom({ id: 2 }), bom({ id: 3 })]);
    assert.deepStrictEqual(x.fez.map((f) => f.slice(0, 2).join(' ')), ['indo 0', 'api kit-criar', 'feito 0', 'indo 1', 'api kit-criar', 'feito 1', 'indo 2', 'api kit-criar', 'feito 2']);
    assert.deepStrictEqual([x.fez.filter((f) => f[0] === 'api').map((f) => [f[2], f[3]]), x.r], [[['PAI', ['K0']], ['PAI', ['K1']], ['PAI', ['K2']]], { res: [bom({ id: 1 }).resultados[0], bom({ id: 2 }).resultados[0], bom({ id: 3 }).resultados[0]], parou: null }], 'cada pedido leva UM kit e o produto pai');
    /* o kit que o Bling recusou, o que já existe e o que o servidor não sabe se criou NÃO param a fila (como era no lote): os de depois são pedidos */
    x = await roda([{ resultados: [{ erro: 'o Bling recusou, e nada foi criado' }] }, { resultados: [{ jaExiste: true, erro: 'já existe' }] }, { resultados: [{ incerto: true, erro: 'não sei' }] }, bom()]);
    assert.deepStrictEqual([x.r.res.length, x.r.parou, x.fez.filter((f) => f[0] === 'feito').length], [4, null, 4]);
    /* sem resposta (a rede caiu): NÃO SE SABE — para ali, e os de depois nem são pedidos */
    x = await roda([bom(), new Error('Failed to fetch'), bom()]);
    assert.deepStrictEqual([x.r.res.length, x.r.parou, x.fez.filter((f) => f[0] === 'api').length, x.fez.some((f) => f[0] === 'feito' && f[1] === 1)], [1, { i: 1, incerto: true, texto: 'Failed to fetch' }, 2, false], 'o 3º não foi pedido');
    /* o servidor recusou o pedido inteiro (não leu o produto pai): nada foi criado NESTE kit — para, e diz o motivo dele */
    x = await roda([bom(), { erro: 'o SKU "PAI" não existe no Bling' }, bom()]);
    assert.deepStrictEqual([x.r.res.length, x.r.parou, x.fez.filter((f) => f[0] === 'api').length], [1, { i: 1, incerto: false, texto: 'o SKU "PAI" não existe no Bling' }, 2]);
    /* a resposta que não traz o resultado do kit (vazia, sem a lista, com a lista de outro tamanho): não se sabe */
    for (const torta of [null, {}, { resultados: [] }, { resultados: [{ ok: true }, { ok: true }] }, { resultados: 'x' }, { resultados: [null] }]) { x = await roda([torta, bom()]);
      assert.deepStrictEqual([x.r.parou, x.r.res.length, x.fez.filter((f) => f[0] === 'api').length], [{ i: 0, incerto: true, texto: 'o servidor respondeu sem o resultado' }, 0, 1], JSON.stringify(torta)); }
    assert.deepStrictEqual((await roda([], 0)).r, { res: [], parou: null }); }

  /* ══ 2. O QUADRO DE ANDAMENTO ══ uma linha por kit, o passo com o relógio, a barra e o "Fechar" */
  { const no = (id) => ({ id, className: '', textContent: '', hidden: true, filhos: [], style: {}, append(...x) { this.filhos.push(...x); }, scrollIntoView() { this.rolou = (this.rolou || 0) + 1; } });
    const ids = {}; for (const i of ['anda', 'andaTit', 'andaBarra', 'andaLista', 'andaFechar']) ids[i] = no(i); ids.andaLista.filhos = ['lixo de antes']; Object.defineProperty(ids.andaLista, 'textContent', { set(v) { if (v === '') this.filhos = []; }, get() { return this.filhos.map((f) => f.filhos.map((g) => g.textContent).join(' ')).join(' | '); } });
    const el = (t, cl, tx) => Object.assign(no(), { tag: t, className: cl || '', textContent: tx == null ? '' : tx, hidden: false });
    const corpo = no('body'); let agora = 1000, vivos = new Map(), prox = 1; const relogio = { now: () => agora };
    const P = new Function('$', 'el', 'document', 'setInterval', 'clearInterval', 'Date', F_ANDA + ';return {fechaAnda,andamento}')((i) => ids[i], el, { body: corpo }, (f, ms) => { assert.strictEqual(ms, 1000); vivos.set(prox, f); return prox++; }, (id) => { vivos.delete(id); }, relogio);
    const passa = (s) => { agora += s * 1000; for (const f of [...vivos.values()]) f(); }, linha = (i) => ids.andaLista.filhos[i], estado = (i) => [linha(i).filhos[1].className, linha(i).filhos[1].textContent];
    const A = P.andamento(['80xA-PAI', '90xA-PAI', '100xA-PAI'], 5);
    assert.deepStrictEqual([ids.anda.hidden, ids.andaFechar.hidden, ids.andaBarra.max, ids.andaBarra.value, corpo.style.paddingBottom, ids.andaLista.filhos.length], [false, true, 5, 0, '58vh', 3], 'abre, sem o "Fechar", com a barra zerada, e a página ganha fundo pra o quadro não tapar o último kit');
    assert.deepStrictEqual(ids.andaLista.filhos.map((d) => [d.className, d.filhos[0].tag, d.filhos[0].textContent, d.filhos[1].className, d.filhos[1].textContent]), [['al', 'b', '80xA-PAI', 'estado', 'na fila'], ['al', 'b', '90xA-PAI', 'estado', 'na fila'], ['al', 'b', '100xA-PAI', 'estado', 'na fila']], 'uma linha por kit, na fila (o lixo de antes saiu)');
    /* o passo que está rodando: o texto na hora; os segundos a partir do 3º (pra ver que não travou) */
    A.tit('Criando no Bling: kit 1 de 3'); A.indo(0, 'criando no Bling…');
    assert.deepStrictEqual([ids.andaTit.textContent, ids.andaTit.className, estado(0), vivos.size, linha(0).filhos[1].rolou], ['Criando no Bling: kit 1 de 3', '', ['estado', '⏳ criando no Bling…'], 1, 1]);
    passa(2); assert.deepStrictEqual(estado(0), ['estado', '⏳ criando no Bling…'], '2 s: ainda sem o relógio'); passa(1); assert.deepStrictEqual(estado(0), ['estado', '⏳ criando no Bling… (3 s)']); passa(40); assert.deepStrictEqual(estado(0), ['estado', '⏳ criando no Bling… (43 s)']);
    /* terminou: o relógio para, a linha fica com o resultado e a cor, e a barra anda os passos dele */
    A.fim(0, 'ok', '✔ criado e conferido', 1); assert.deepStrictEqual([estado(0), vivos.size, ids.andaBarra.value], [['estado ok', '✔ criado e conferido'], 0, 1]); passa(5); assert.deepStrictEqual(estado(0), ['estado ok', '✔ criado e conferido'], 'o relógio parado não escreve mais');
    /* o texto que vem de uma função é lido de novo a cada segundo (o "copiando as fotos, 3 de 7…" do cartão) */
    let cartao = 'copiando as fotos…'; A.indo(0, () => cartao); assert.deepStrictEqual(estado(0), ['estado', '⏳ copiando as fotos…']); cartao = 'copiando as fotos, 6 de 7…'; passa(4); assert.deepStrictEqual(estado(0), ['estado', '⏳ copiando as fotos, 6 de 7… (4 s)']);
    /* começar outro passo para o relógio do anterior: nunca dois vivos */
    A.indo(1, 'criando no Bling…'); assert.strictEqual(vivos.size, 1); passa(3); assert.deepStrictEqual([estado(0), estado(1)], [['estado', '⏳ copiando as fotos, 6 de 7… (4 s)'], ['estado', '⏳ criando no Bling… (3 s)']], 'só a linha do passo de agora anda');
    A.fim(0, 'ok', '✔ com as fotos', 1); A.fim(1, 'err', '✖ não sei se foi criado (sem rede)', 2); A.fim(2, 'av', 'não foi enviado', 2); assert.deepStrictEqual([ids.andaBarra.value, estado(2), vivos.size], [5, ['estado av', 'não foi enviado'], 0], 'a barra não passa do fim (2 + 2 + 2 seriam 6)');
    A.indo(2, 'x'); A.acabou('Parei no 90xA-PAI: não sei se foi criado.', 'err'); assert.deepStrictEqual([ids.andaTit.textContent, ids.andaTit.className, ids.andaFechar.hidden, vivos.size], ['Parei no 90xA-PAI: não sei se foi criado.', 'err', false, 0], 'acabou: o resumo em cima, o "Fechar" aparece e nenhum relógio fica vivo');
    P.fechaAnda(); assert.deepStrictEqual([ids.anda.hidden, corpo.style.paddingBottom], [true, '']);
    /* de novo: começa limpo */
    P.andamento(['K10G'], 1); assert.deepStrictEqual([ids.anda.hidden, ids.andaFechar.hidden, ids.andaLista.filhos.length, ids.andaBarra.max, ids.andaBarra.value], [false, true, 1, 1, 0]); }

  /* ══ 3. "EM TODOS OS KITS NOVOS" ══ a variação extra e as fotos, de uma vez */
  { const caixa = (o) => Object.assign({ checked: false, disabled: false, mexeu: 0, onchange() { this.mexeu++; } }, o);
    const monta = (extras, fotos) => { const ids = {}, ouve = {}; for (const i of ['praTodos', 'rExtraTodos', 'extraTodos', 'rFotosTodos', 'fotosTodos', 'lista']) ids[i] = { id: i, hidden: false, checked: false, indeterminate: false, addEventListener(ev, f) { ouve[i + ':' + ev] = f; } };
      const doc = { querySelectorAll: (sel) => (sel === '#lista .card [data-extra]' ? extras : sel === '#lista .card [data-fotos]' ? fotos : (() => { throw new Error('seletor que o teste não conhece: ' + sel); })()) };
      const T = new Function('$', 'document', F_TODOS + ';return {verTodos,dosKits,TODOS}')((i) => ids[i], doc); return { ids, ouve, T, muda: (alvo) => ouve['lista:change']({ target: Object.assign({ matches: (s) => { assert.strictEqual(s, '[data-extra],[data-fotos]'); return true; } }, alvo) }) }; };
    /* três kits novos: a extra desmarcada em todos, as fotos marcadas em todos (é como a tela nasce) */
    let E = [caixa(), caixa(), caixa()], Fo = [caixa({ checked: true }), caixa({ checked: true }), caixa({ checked: true })], p = monta(E, Fo); p.T.verTodos();
    assert.deepStrictEqual([p.ids.praTodos.hidden, p.ids.rExtraTodos.hidden, p.ids.rFotosTodos.hidden, p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate, p.ids.fotosTodos.checked, p.ids.fotosTodos.indeterminate], [false, false, false, false, false, true, false]);
    /* marcar "em todos": cada kit é marcado como se a pessoa tivesse tocado nele (o `onchange` dele abre os campos da extra) */
    p.ids.extraTodos.checked = true; p.ids.extraTodos.onchange(); assert.deepStrictEqual([E.map((x) => [x.checked, x.mexeu]), Fo.map((x) => x.mexeu), p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate], [[[true, 1], [true, 1], [true, 1]], [0, 0, 0], true, false], 'só a extra; as fotos não são mexidas');
    /* a pessoa desmarca um kit: o de cima fica no meio-termo; desmarca os outros: desmarcado */
    E[1].checked = false; p.muda(E[1]); assert.deepStrictEqual([p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate], [false, true]); E[0].checked = E[2].checked = false; p.muda(E[0]); assert.deepStrictEqual([p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate], [false, false]);
    /* do meio-termo, marcar em todos mexe só em quem falta */
    E[0].checked = true; p.muda(E[0]); assert.strictEqual(p.ids.extraTodos.indeterminate, true); E.forEach((x) => { x.mexeu = 0; }); p.ids.extraTodos.checked = true; p.ids.extraTodos.onchange();
    assert.deepStrictEqual([E.map((x) => [x.checked, x.mexeu]), p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate], [[[true, 0], [true, 1], [true, 1]], true, false], 'quem já estava marcado não é tocado de novo, e o de cima sai do meio-termo');
    /* desmarcar as fotos em todos */
    p.ids.fotosTodos.checked = false; p.ids.fotosTodos.onchange(); assert.deepStrictEqual([Fo.map((x) => x.checked), p.ids.fotosTodos.checked, p.ids.fotosTodos.indeterminate, E.map((x) => x.checked)], [[false, false, false], false, false, [true, true, true]]);
    /* o kit que já foi criado (a caixinha travada) fica fora: não é mexido nem contado */
    E = [caixa({ checked: true, disabled: true }), caixa(), caixa()]; p = monta(E, []); p.ids.extraTodos.checked = true; p.ids.extraTodos.onchange(); assert.deepStrictEqual([E.map((x) => [x.checked, x.mexeu]), p.ids.extraTodos.checked], [[[true, 0], [true, 1], [true, 1]], true]);
    E[1].checked = false; E[2].checked = false; p.T.verTodos(); assert.deepStrictEqual([p.ids.extraTodos.checked, p.ids.extraTodos.indeterminate], [false, false], 'o travado marcado não deixa o de cima no meio-termo');
    /* a caixinha sem `onchange` (a das fotos) não quebra; e a mudança de outra coisa na lista não refaz a conta */
    Fo = [{ checked: true, disabled: false }, { checked: false, disabled: false }]; p = monta([], Fo); p.ids.fotosTodos.checked = true; p.ids.fotosTodos.onchange(); assert.deepStrictEqual(Fo.map((x) => x.checked), [true, true]);
    Fo[0].checked = false; p.ouve['lista:change']({ target: { matches: () => false } }); assert.strictEqual(p.ids.fotosTodos.indeterminate, false, 'não era uma das caixinhas: nada muda'); p.ouve['lista:change']({ target: null }); p.ouve['lista:change']({ target: {} });
    /* com UM kit só, a caixinha dele basta: a linha de cima some; a do que não existe na tela também (o pai sem variações não tem extra; o pai sem foto não tem o que copiar) */
    p = monta([caixa()], [caixa({ checked: true })]); p.T.verTodos(); assert.deepStrictEqual([p.ids.praTodos.hidden, p.ids.rExtraTodos.hidden, p.ids.rFotosTodos.hidden], [true, true, true]);
    p = monta([], [caixa(), caixa()]); p.T.verTodos(); assert.deepStrictEqual([p.ids.praTodos.hidden, p.ids.rExtraTodos.hidden, p.ids.rFotosTodos.hidden, p.ids.extraTodos.checked], [false, true, false, false]);
    p = monta([caixa(), caixa()], []); p.T.verTodos(); assert.deepStrictEqual([p.ids.praTodos.hidden, p.ids.rExtraTodos.hidden, p.ids.rFotosTodos.hidden], [false, false, true]);
    p = monta([caixa({ disabled: true }), caixa({ disabled: true })], [caixa({ disabled: true }), caixa()]); p.T.verTodos(); assert.strictEqual(p.ids.praTodos.hidden, true, 'criados os kits (tudo travado), a linha some'); }

  /* ══ 4. ATÉ 20 KITS POR VEZ ══ a leitura em partes, e o teto do servidor */
  { const P = new Function(F_PARTES + ';return {MAX_KITS,PARTE,lerEmPartes}')();
    assert.deepStrictEqual([P.MAX_KITS, P.PARTE], [20, 5]);
    const roda = async (q, falha) => { const pedidos = [], disse = []; const api = async (rota, c) => { pedidos.push([rota, c.skuBase, c.vezes]); const f = falha && falha(pedidos.length); if (f instanceof Error) throw f; return f || { base: { sku: c.skuBase, parte: pedidos.length }, kits: c.vezes.map((v) => ({ vezes: v })) }; };
      let r, erro = null; try { r = await P.lerEmPartes(api, 'PAI', q, (t) => disse.push(t)); } catch (e) { erro = e.message; } return { r, pedidos, disse, erro }; };
    /* 12 kits: três pedidos (5, 5 e 2), dizendo onde está, e os kits juntos na ordem pedida; o produto pai é o do 1º */
    let x = await roda([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    assert.deepStrictEqual([x.pedidos, x.disse, x.r.kits.map((k) => k.vezes), x.r.base], [[['kit-previa', 'PAI', [2, 3, 4, 5, 6]], ['kit-previa', 'PAI', [7, 8, 9, 10, 11]], ['kit-previa', 'PAI', [12, 13]]], ['Lendo no Bling… kits 1 a 5 de 12', 'Lendo no Bling… kits 6 a 10 de 12', 'Lendo no Bling… kits 11 a 12 de 12'], [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], { sku: 'PAI', parte: 1 }]);
    /* até 5: um pedido só, sem recado de parte; o repetido não é pedido duas vezes */
    x = await roda([2, 3, 2, 5, 3]); assert.deepStrictEqual([x.pedidos, x.disse, x.r.kits.length], [[['kit-previa', 'PAI', [2, 3, 5]]], [], 3]); x = await roda([2, 3, 4, 5, 6]); assert.deepStrictEqual([x.pedidos.length, x.disse], [1, []]);
    /* 20 passam (quatro pedidos); 21 não — e nada é pedido ao Bling */
    x = await roda(Array.from({ length: 20 }, (_, i) => i + 2)); assert.deepStrictEqual([x.pedidos.length, x.r.kits.length, x.disse[3]], [4, 20, 'Lendo no Bling… kits 16 a 20 de 20']);
    x = await roda(Array.from({ length: 21 }, (_, i) => i + 2)); assert.deepStrictEqual([x.r, x.pedidos.length], [{ erro: 'no máximo 20 kits por vez (aqui tem 21)' }, 0]);
    x = await roda(Array.from({ length: 30 }, (_, i) => (i % 20) + 2)); assert.strictEqual(x.r.kits.length, 20, '30 escritos, 20 diferentes: passa');
    /* a parte que falha: o erro dela, e a leitura para (a lista pela metade enganaria); sem resposta, quem chama fica sabendo */
    x = await roda([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], (n) => (n === 2 ? { erro: 'o Bling não respondeu direito: timeout' } : null)); assert.deepStrictEqual([x.r, x.pedidos.length], [{ erro: 'o Bling não respondeu direito: timeout' }, 2]);
    for (const torta of [{}, { base: { sku: 'PAI' } }, { base: { sku: 'PAI' }, kits: 'x' }, { kits: [] }]) { x = await roda([2, 3, 4, 5, 6, 7], (n) => (n === 2 ? torta : null)); assert.deepStrictEqual(x.r, { erro: 'o servidor respondeu sem os kits' }, JSON.stringify(torta)); }
    x = await roda([2, 3, 4, 5, 6, 7], (n) => (n === 2 ? new Error('Failed to fetch') : null)); assert.deepStrictEqual([x.erro, x.r], ['Failed to fetch', undefined]);
    /* o teto do servidor é o mesmo da tela: as rotas de produção, com o Bling de mentira */
    assert.ok(/\nconst MAX_KITS = 20;\n/.test(fs.readFileSync(path.join(raiz, 'lib', 'drive-imagens-kit.js'), 'utf8')), 'lib/drive-imagens-kit › MAX_KITS é 20');
    const m = montar('amb-drive-imagens'), n = (q) => Array.from({ length: q }, (_, i) => i + 2);
    let r = await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: n(21) }); assert.deepStrictEqual([r.st, r.j], [400, { erro: 'no máximo 20 kits por vez' }]);
    r = await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: n(20) }); assert.deepStrictEqual([r.st, r.j.kits.length, r.j.kits.every((k) => !k.erro)], [200, 20, true], 'a prévia de 20 kits');
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: n(21).map((v) => kit({ vezes: v, sku: 'K' + v * 5 + 'G' })) }); assert.deepStrictEqual([r.st, r.j, m.posts.length], [400, { erro: 'escolha de 1 a 20 kits' }, 0], 'criar 21 num pedido: nada é criado');
    /* e o pedido de UM kit, como a tela manda agora, cria e devolve o resultado dele sozinho */
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] }); assert.deepStrictEqual([r.st, r.j.resultados.length, r.j.resultados[0].ok, m.posts.length], [200, 1, true, 1]); }

  /* ══ 5. OS FIOS DA TELA ══ */
  tem(/<div id="anda" hidden><div><div class="tit"><span id="andaTit" aria-live="polite"><\/span><button class="sec" id="andaFechar" hidden>Fechar<\/button><\/div><progress id="andaBarra" max="1" value="0"><\/progress><div id="andaLista"><\/div><\/div><\/div>/, 'o quadro de andamento nasce escondido, com o resumo, a barra, a lista e o "Fechar"');
  tem(/#anda\{position:fixed;left:0;right:0;bottom:0;z-index:9;[^}]*max-height:55vh;overflow:auto\}/, 'o quadro fica preso embaixo (o botão é lá embaixo) e rola por dentro se a lista é grande');
  tem(/\$\('andaFechar'\)\.onclick=fechaAnda;/, 'o "Fechar" fecha'); tem(/trava\(1\);limpa\(\);msg\('Lendo no Bling…'\);/, 'lendo, limpa a tela'); tem(/const limpa=\(\)=>\{semFila\(\);fechaAnda\(\);\$\('praTodos'\)\.hidden=\$\('fotosJa'\)\.hidden=true;/, '"Ver os kits" fecha o quadro da criação de antes e a linha "em todos"');
  tem(/const comFoto=cs\.map\(c=>\{const q=c\.querySelector\('\[data-fotos\]'\);return !!\(q&&q\.checked\)\}\)/, 'quem vai ter o passo das fotos é decidido na hora do clique');
  tem(/const A=andamento\(kits\.map\(k=>k\.sku\),tot\+comFoto\.filter\(Boolean\)\.length\);/, 'a barra conta um passo por kit e mais um por kit com fotos');
  tem(/await criarUmPorUm\(api,atual\.base\.sku,kits,\{indo:\(i\)=>\{A\.tit\('Criando no Bling: '\+qual\(i\)\);A\.indo\(i,'criando no Bling…'\)\},feito\}\)/, 'criar é um kit por pedido, com o quadro dizendo qual');
  tem(/qual=\(i\)=>tot>1\?'kit '\+\(i\+1\)\+' de '\+tot:kits\[i\]\.sku,pesa=\(i\)=>comFoto\[i\]\?2:1;/, 'cada kit pesa um passo na barra, e mais um se vai copiar as fotos');
  tem(/A\.fim\(i,cor\(i\),s\.textContent,x\.criado\?1:pesa\(i\)\)\};/, 'o resultado do kit vai pro cartão dele E pra linha dele no quadro; o que não foi criado já conta também o passo das fotos que não vai haver');
  tem(/if\(parou\)\{const i=parou\.i,s=est\(i\);s\.className='estado err';s\.textContent=parou\.incerto\?'✖ não sei se foi criado \('\+parou\.texto\+'\)':'✖ '\+parou\.texto;A\.fim\(i,'err',s\.textContent,pesa\(i\)\);for\(let j=i\+1;j<tot;j\+\+\)A\.fim\(j,'av','não foi enviado',pesa\(j\)\)\}/, 'parou num kit: ele fica dito no cartão e no quadro, e os de depois aparecem como não enviados');
  tem(/\$\('plan'\)\.hidden=!plDaTela\(\)\.length;if\(parou&&parou\.incerto\)\$\('fim'\)\.hidden=true;verTodos\(\);/, 'sem saber se criou, o botão de criar some (como antes): "Ver os kits" primeiro');
  tem(/A\.tit\('Copiando as fotos: '\+qual\(i\)\);A\.indo\(i,\(\)=>s\.textContent\.split\(' · '\)\.pop\(\)\);/, 'nas fotos, a linha do quadro repete o que o cartão diz ("copiando as fotos, 3 de 7…")');
  tem(/else if\(!\/ok\/\.test\(antes\)\)s\.className=antes;A\.fim\(i,cor\(i\),s\.textContent,1\)\}/, 'terminadas as fotos do kit, a linha dele fica com o resultado final');
  tem(/const fim=parou\?\['Parei no '\+kits\[parou\.i\]\.sku\+': '\+\(parou\.incerto\?'não sei se foi criado \('\+parou\.texto\+'\)\. Aperte "Ver os kits" pra conferir antes de repetir\.':parou\.texto\+'\. Os kits de depois dele não foram enviados\.'\),'err'\]/, 'o resumo de quando parou diz em qual kit, por quê e o que fazer');
  tem(/msg\(fim\[0\],fim\[1\]\);A\.acabou\(fim\[0\],fim\[1\]\)\}catch\(e\)\{const t='Não sei se foi criado \('\+e\.message\+'\)\. Aperte "Ver os kits" pra conferir antes de repetir\.';msg\(t,'err'\);A\.acabou\(t,'err'\);\$\('fim'\)\.hidden=true\}finally\{trava\(-1\)\}\};/, 'o resumo vai pro alto e pro quadro; o erro inesperado também fecha o quadro com o aviso');
  tem(/<div class="card" id="praTodos" hidden><div class="linha meio"><span class="nota" style="margin:0">Em todos os kits novos:<\/span>\n<label class="fotos" id="rExtraTodos"><input type="checkbox" id="extraTodos"><span>＋ variação extra<\/span><\/label>\n<label class="fotos" id="rFotosTodos"><input type="checkbox" id="fotosTodos"><span>copiar as fotos do pai<\/span><\/label><\/div><\/div>\n<div id="lista"><\/div>/, 'a linha "em todos os kits novos" fica em cima da lista, e nasce escondida');
  tem(/\$\('fim'\)\.hidden=!algum;verTodos\(\);/, 'desenhada a lista, a linha "em todos" acompanha');
  tem(/const r=await lerEmPartes\(api,\$\('base'\)\.value\.trim\(\),q,\(t\)=>msg\(\(achados\?dizAchados\(achados\)\+'\. ':''\)\+t\)\);\n  if\(r\.erro\)return msg\(r\.erro,'err'\);if\(achados\)r\.kits=semRepetir\(r\.kits,achados\.kits\);atual=r;/, '"Ver os kits" lê em partes, e o recado de cada parte vai pro alto da tela');
  tem(/Pra criar vários de uma vez, separe por vírgula \(até 20\)\./, 'a tela diz o teto');

  console.log = calado; console.log('[KIT-ANDAMENTO] ok — criar é um kit por pedido, com o quadro dizendo onde está; "em todos os kits" marca a extra e as fotos de uma vez; e até 20 kits, lidos em partes');
  process.exit(0);
})().catch((e) => { console.log = calado; console.error('FALHOU', e); process.exit(1); });
