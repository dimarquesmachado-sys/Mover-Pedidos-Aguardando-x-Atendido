'use strict';
/* scripts/teste-galpao-guardar-roteiro-bipando.js — 23/12/2026 — O 🧭 ROTEIRO É A LISTA DE TRABALHO do 🚚 A guardar.
   O dono, com o roteiro aberto em cima e os cards das notas embaixo: "o estoquista cria o roteiro, depois embaixo tem q ficar caçando
   procurando o produto, aí sim bipar, depois subir de novo pro roteiro, ver qual o próximo item … olha como é o fluxo do separação de
   produtos do checkout … o estoquista vai caminhando e só bipando … q ele também consiga parar … qqer coisa remonta numa próxima lista".
   Com a tela de PRODUÇÃO (lib/checkout/painel/guardar › renderizar), o script dela numa caixa, e o servidor de mentira:
     A  cada linha de cada parada tem o 📥 Guardar dela; a 1ª parada com o que fazer é a próxima; montando, sem botão;
     B  o botão abre o quadro do produto CERTO (a nota e a linha dele), com a posição da parada — sem pedir outra sugestão ao servidor;
     C  bipada a posição da parada: a quantidade dela já vem, nada é perguntado; guardou → a linha vira ✅, o roteiro NÃO é refeito, sem o
        aviso de "a lista mudou"; o total diz quantas paradas foram;
     D  bipada OUTRA posição: pergunta o porquê, dizendo a da parada; outra posição que o roteiro deu ao mesmo produto não pergunta;
     E  o produto em duas notas: uma nota por vez (a quantidade é a que falta naquela), a linha diz o que já foi;
     F  outra pessoa guardou (a lista mudou sem o roteiro): o aviso de refazer aparece;
     G  guardado em outra posição (com o porquê): a linha da parada fica "já guardado", sem aviso de lista mudada;
     H  parar é fechar: abrir de novo monta só com o que falta;
     I  tudo guardado: o total diz;
     J  (o Codex, #1571) guardado em OUTRA parada do mesmo produto: conta na parada em que foi (o que já foi é o `guardas` do servidor);
     K  a tentativa antiga confirmada (`repetido`) não vira guardado do roteiro;
     L  "tudo guardado" só com tudo guardado: as paradas feitas com peça ainda sem lugar é dito;
     M  o que já estava na parada antes do roteiro não é "feito" dele. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-roteiro-bipando: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 40; i++) await new Promise((s) => setImmediate(s)); };
const EM = '2026-12-23T16:39:00.000Z';
const it = (codigo, quantidade, guardado) => ({ codigo, descricao: 'Produto ' + codigo, quantidade, guardado: guardado || 0, guardas: [], onde: [] });
const nota = (id, itens) => ({ id: String(id), numero: '0827' + id, data_emissao: '2026-12-22 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens });
const planoSolta = (sku, qtd, posicoes) => ({ ok: true, sku, qtd, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: qtd }, avisos: [] }, reserva: null,
  solta: { sugestoes: posicoes.map(([codigo]) => ({ codigo, zona: 'ouro', porque: 'embaixo', cabe_mais: 9, cobre: true })), encher: { posicoes: posicoes.map(([codigo, pecas]) => ({ codigo, zona: 'ouro', pecas })), falta: 0 }, avisos: [] }, avisos: [], alto: [], embaixo: 'tudo' });

for (const emp of ['good-checkout-offline', 'girassol-backup-offline', 'amb-checkout-offline']) {
  const marca = require(path.join(raiz, emp, 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  assert.ok(HTML.includes('function guardarDoRoteiro(k, pos){') && HTML.includes("else if (a === 'rot-guardar' && ultima) guardarDoRoteiro(bt.dataset.k, bt.dataset.pos);"), emp + ': a tela desta empresa é a mesma peça');
}
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));

/* o servidor de mentira: as notas (que o guardado muda), o plano de cada produto e o guardar */
function montar(est) {
  const els = {}, pedidos = [], ouv = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', placeholder: '', hidden: false, ouv: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const fetch = async (u, op) => {
    const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], q = new URLSearchParams(c.split('?')[1] || ''), corpo = op && op.body ? JSON.parse(op.body) : undefined;
    const ok = (r) => ({ ok: true, status: 200, json: async () => r });
    if (rota === '/guardar-notas') return ok({ ok: true, notas: est.notas, atualizado_em: EM, atualizando: false, leitura: null });
    if (rota === '/localizacao-guardar-onde') {
      pedidos.push((q.get('encher') === '1' ? 'plano ' : 'sugestão ') + q.get('sku') + '×' + q.get('qtd'));
      if (est.segura) await new Promise((s) => est.segura.push(s));
      return ok(est.plano(q.get('sku'), Number(q.get('qtd'))));
    }
    if (rota === '/localizacao-ver') return ok({ ok: true, endereco: { codigo: String(q.get('codigo')).toUpperCase() }, itens: [] });
    if (rota === '/guardar-posicao') {
      pedidos.push('guardar ' + JSON.stringify([corpo.nota, corpo.item, corpo.codigo, corpo.qtd, corpo.motivo || null]));
      const n = est.notas.find((x) => x.id === corpo.nota), i = n.itens[corpo.item];
      /* (a tentativa antiga confirmada: o servidor diz `repetido` e NÃO guarda de novo) */
      if (est.repetido) return ok({ ok: true, repetido: true, endereco: corpo.codigo, guardado: corpo.qtd, falta: i.quantidade - i.guardado });
      est.notas = est.notas.map((x) => (x !== n ? x : Object.assign({}, n, { itens: n.itens.map((y, k) => (k !== corpo.item ? y : Object.assign({}, y, { guardado: y.guardado + corpo.qtd, guardas: y.guardas.concat([{ endereco: corpo.codigo, qtd: corpo.qtd, quem: 'lucas', em: EM }]) }))) })));
      return ok({ ok: true, endereco: corpo.codigo, guardado: corpo.qtd, falta: i.quantidade - i.guardado - corpo.qtd });
    }
    if (rota === '/guardar-recibo') return ok({ ok: true });
    throw new Error('Failed to fetch');
  };
  const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, activeElement: null, hidden: false }, fetch, location: { reload() {} },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console, URLSearchParams };
  caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false };   /* (24/12: o peso e a medida que faltam no Bling — scripts/teste-galpao-guardar-peso.js) */
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  vm.runInContext('abrindoPlanos = true', caixa);   /* (o 📍 Onde guardar de cada nota fica fechado: aqui cada pedido contado é do roteiro) */
  const clicar = async (dados) => { ouv.click({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false, textContent: '' } : null) } }); await folga(); };
  const enter = async (id, valor) => { if (valor !== undefined) el(id).value = valor; el(id).ouv.keydown({ key: 'Enter', preventDefault() {} }); await folga(); };
  const rot = () => el('roteiro').innerHTML;
  return { el, pedidos, clicar, enter, rot, js: (x) => vm.runInContext(x, caixa),
    paradas: () => (rot().match(/<div class="rot-p[^"]*">.*?🗺️ Mapa<\/a><\/div>/g) || []).map((x) => ({ classe: x.match(/^<div class="(rot-p[^"]*)"/)[1], pos: x.match(/<b class="pos">([^<]+)</)[1], botoes: (x.match(/data-acao="rot-guardar"/g) || []).length, texto: x.replace(/<[^>]+>/g, '').replace('🗺️ Mapa', '').trim() })),
    recarregar: async () => { vm.runInContext('carregar()', caixa); await folga(); } };
}
const ONDE = { KJDD: [['A-13-01-02', 1]], KJTD: [['A-15-01-02', 1]], LTJ40: [['B-08-01-01', 2]], GLOBO: [['C-01-01-01', 3]], DUAS: [['D-01-01-01', 4], ['D-02-01-01', 2]], MEIO: [['E-01-01-01', 4]], VELHO: [['F-01-01-01', 4]] };
const guardou = (n, i, endereco, qtd) => Object.assign({}, n, { itens: n.itens.map((y, k) => (k !== i ? y : Object.assign({}, y, { guardado: y.guardado + qtd, guardas: y.guardas.concat([{ endereco, qtd, quem: 'ana', em: EM }]) }))) });

(async () => {
  const est = { notas: [nota(54, [it('LTJ40', 2)]), nota(44, [it('KJDD', 1), it('GLOBO', 2)]), nota(42, [it('KJTD', 1), it('GLOBO', 1)])], plano: (sku, qtd) => planoSolta(sku, qtd, ONDE[sku]), segura: [] };
  const p = montar(est); await folga();
  /* ═══ A ═══ */
  await p.clicar({ acao: 'roteiro' });
  assert.ok(p.rot().includes('montando o roteiro…') && !p.rot().includes('data-acao="rot-guardar"'), 'A — montando: sem botão de guardar');
  est.segura.shift()(); await folga();
  assert.ok(p.paradas().length === 1 && p.rot().includes('montando o roteiro… (1 de 4 produtos)') && !p.rot().includes('data-acao="rot-guardar"'), 'com a 1ª parada já na tela e o resto chegando: ainda sem botão (o roteiro não está inteiro)');
  while (est.segura.length) { est.segura.shift()(); await folga(); }
  est.segura = null;
  assert.deepStrictEqual(p.paradas().map((x) => [x.pos, x.classe, x.botoes]), [['A-13-01-02', 'rot-p prox', 1], ['A-15-01-02', 'rot-p', 1], ['B-08-01-01', 'rot-p', 1], ['C-01-01-01', 'rot-p', 1]],
    'cada parada na ordem de andar, com o 📥 Guardar dela; a 1ª é a próxima');
  assert.ok(p.rot().includes('<button type="button" class="rot-g" data-acao="rot-guardar" data-k="KJTD" data-pos="A-15-01-02">📥 Guardar</button>'), 'o botão leva o produto e a posição da parada');
  const planosAntes = p.pedidos.length;
  /* ═══ B ═══ */
  await p.clicar({ acao: 'rot-guardar', k: 'KJTD', pos: 'A-15-01-02' });
  assert.deepStrictEqual([p.el('guardar').hidden, p.el('guSub').innerHTML], [false, '<b>Produto KJTD</b><br>SKU <b>KJTD</b> · NF 082742 · faltam guardar <b>1</b>'], 'B — o quadro do produto certo: a nota 42, a linha dele');
  assert.deepStrictEqual([p.el('guSug').innerHTML, p.el('guSug').hidden], ['<div class="sg-tit">🧭 Do roteiro</div><div class="sg-parte">🧩 <b>1</b> → <span class="sg-pos">📍 A-15-01-02</span></div>', false], 'com a posição e a quantidade da parada');
  assert.strictEqual(p.pedidos.length, planosAntes, 'e nada foi pedido de novo ao servidor (a resposta é a do roteiro)');
  /* ═══ C ═══ */
  await p.enter('fGuPos', 'a-15-01-02');
  assert.deepStrictEqual([p.el('fGuQtd').value, p.js('!!(gu && gu.perguntaMot)'), p.js('gu.passo')], ['1', false, 'qtd'], 'C — a posição da parada: a quantidade dela já vem, nada é perguntado');
  await p.enter('fGuQtd');
  assert.deepStrictEqual(p.pedidos.slice(planosAntes), ['guardar ["42",0,"A-15-01-02",1,null]'], 'guardou na nota e na linha certas — e o roteiro NÃO foi pedido de novo');
  assert.deepStrictEqual(p.paradas().map((x) => [x.pos, x.classe, x.botoes]), [['A-13-01-02', 'rot-p prox', 1], ['A-15-01-02', 'rot-p feita', 0], ['B-08-01-01', 'rot-p', 1], ['C-01-01-01', 'rot-p', 1]], 'a parada guardada fica ✅ (sem botão); as outras não mudam de lugar');
  assert.ok(p.paradas()[1].texto.startsWith('2.A-15-01-02✅ 1 × Produto KJTD'), p.paradas()[1].texto);
  assert.ok(!p.rot().includes('A lista mudou') && p.rot().includes('Total: 4 paradas · 4 produtos · ✅ 1 de 4</div>'), 'sem o aviso de lista mudada (foi o roteiro que guardou); o total diz quantas foram');
  await p.clicar({ acao: 'rot-guardar', k: 'KJTD', pos: 'A-15-01-02' });
  assert.strictEqual(p.el('guardar').hidden, true, 'a parada já guardada não abre o quadro de novo');
  /* ═══ D ═══ */
  est.notas = est.notas.concat([nota(40, [it('DUAS', 6)])]); await p.recarregar();
  assert.ok(p.rot().includes('⚠️ A lista mudou depois deste roteiro'), 'chegou nota com um produto que o roteiro não tem: avisa (🔄 Refazer)');
  await p.clicar({ acao: 'roteiro-refazer' });
  assert.deepStrictEqual(p.paradas().map((x) => x.pos), ['A-13-01-02', 'B-08-01-01', 'C-01-01-01', 'D-01-01-01', 'D-02-01-01'], 'refeito com a nota nova: o DUAS em duas posições');
  await p.clicar({ acao: 'rot-guardar', k: 'DUAS', pos: 'D-01-01-01' });
  await p.enter('fGuPos', 'D-02-01-01');
  assert.deepStrictEqual([p.js('!!(gu && gu.perguntaMot)'), p.el('fGuQtd').value], [false, ''], 'D — a outra posição que o roteiro deu ao MESMO produto não é "fora da sugestão" (e a quantidade não vem: não é a parada)');
  p.js('fecharGuardar()');
  /* o produto em DUAS paradas: guardou as 4 da 1ª → ela fica ✅ sem botão (mesmo com o produto ainda por guardar); a 2ª segue aberta */
  await p.clicar({ acao: 'rot-guardar', k: 'DUAS', pos: 'D-01-01-01' }); await p.enter('fGuPos', 'D-01-01-01');
  assert.strictEqual(p.el('fGuQtd').value, '4'); await p.enter('fGuQtd');
  { const d = p.paradas().filter((x) => x.pos[0] === 'D');
    assert.deepStrictEqual(d.map((x) => [x.pos, x.classe, x.botoes]), [['D-01-01-01', 'rot-p feita', 0], ['D-02-01-01', 'rot-p', 1]], 'a parada que recebeu o dela fecha; a outra do mesmo produto continua');
    assert.ok(d[0].texto.includes('✅ 4 × Produto DUAS') && d[1].texto.includes('🧩 2 × Produto DUAS'), d.map((x) => x.texto).join(' / ')); }
  await p.clicar({ acao: 'rot-guardar', k: 'DUAS', pos: 'D-02-01-01' });
  await p.enter('fGuPos', 'Z-09-01-01');
  assert.deepStrictEqual([p.js('!!(gu && gu.perguntaMot)'), p.js('gu.perguntaMot.sugeridas.join()')], [true, 'D-02-01-01'], 'uma posição de fora: pergunta o porquê, dizendo a da parada');
  /* ═══ G — guardou em outra posição, com o porquê ═══ */
  await p.clicar({ acao: 'gu-motivo', m: 'ocupada' });
  assert.strictEqual(p.js('gu.passo'), 'qtd');
  await p.enter('fGuQtd', '2');
  assert.strictEqual(p.pedidos[p.pedidos.length - 1], 'guardar ["40",0,"Z-09-01-01",2,"ocupada"]');
  { const d = p.paradas().filter((x) => x.pos[0] === 'D');
    assert.deepStrictEqual(d.map((x) => [x.classe, x.botoes]), [['rot-p feita', 0], ['rot-p feita', 0]], 'G — o produto todo guardado em outro lugar: as paradas dele não têm mais o que fazer');
    assert.ok(d[0].texto.includes('✅ 4 × Produto DUAS') && !d[0].texto.includes('já guardado') && d[1].texto.includes('✅ 2 × Produto DUAS') && d[1].texto.endsWith('· já guardado'), d.map((x) => x.texto).join(' / '));
    assert.ok(!p.rot().includes('A lista mudou'), 'e sem aviso de lista mudada (foi o roteiro)'); }
  /* ═══ E — o produto em duas notas ═══ */
  assert.ok(p.paradas()[2].texto.startsWith('3.C-01-01-01🧩 3 × Produto GLOBO'), p.paradas()[2].texto);
  await p.clicar({ acao: 'rot-guardar', k: 'GLOBO', pos: 'C-01-01-01' });
  assert.ok(p.el('guSub').innerHTML.includes('NF 082744 · faltam guardar <b>2</b>') && p.el('guSug').innerHTML.includes('🧩 <b>2</b> → '), 'E — a 1ª nota que tem o produto: a quantidade é a que falta NELA (2 das 3)');
  await p.enter('fGuPos', 'C-01-01-01'); assert.strictEqual(p.el('fGuQtd').value, '2');
  await p.enter('fGuQtd');
  assert.deepStrictEqual([p.paradas()[2].classe, p.paradas()[2].botoes], ['rot-p', 1]);
  assert.ok(p.paradas()[2].texto.startsWith('3.C-01-01-01🧩 1 × Produto GLOBO') && p.paradas()[2].texto.includes('· já foram 2'), 'a linha diz o que falta e o que já foi: ' + p.paradas()[2].texto);
  await p.clicar({ acao: 'rot-guardar', k: 'GLOBO', pos: 'C-01-01-01' });
  assert.ok(p.el('guSub').innerHTML.includes('NF 082742 · faltam guardar <b>1</b>'), 'o toque seguinte: a outra nota');
  await p.enter('fGuPos', 'C-01-01-01'); await p.enter('fGuQtd');
  assert.strictEqual(p.pedidos[p.pedidos.length - 1], 'guardar ["42",1,"C-01-01-01",1,null]');
  assert.deepStrictEqual([p.paradas()[2].classe, p.paradas()[2].botoes, p.rot().includes('A lista mudou')], ['rot-p feita', 0, false]);
  /* ═══ F — outra pessoa guardou ═══ */
  est.notas = est.notas.map((n) => (n.id !== '54' ? n : guardou(n, 0, 'B-08-01-01', 1))); await p.recarregar();
  assert.ok(!p.rot().includes('A lista mudou') && p.paradas()[1].texto.startsWith('2.B-08-01-01🧩 1 × Produto LTJ40') && p.paradas()[1].texto.includes('· já foram 1'), 'F — outra pessoa guardou NA parada do roteiro: a linha anda (o servidor diz), sem aviso: ' + p.paradas()[1].texto);
  est.notas = est.notas.map((n) => (n.id !== '44' ? n : guardou(n, 0, 'Q-07-01-01', 1))); await p.recarregar();
  assert.ok(p.rot().includes('⚠️ A lista mudou depois deste roteiro'), 'outra pessoa guardou em OUTRO lugar (fora do roteiro): o aviso de refazer aparece');
  assert.deepStrictEqual([p.paradas()[0].classe, p.paradas()[0].botoes], ['rot-p feita', 0], 'e a parada do que já não tem o que guardar fecha');
  await p.clicar({ acao: 'roteiro-refazer' });
  /* ═══ H — parar é fechar; abrir de novo monta com o que falta ═══ */
  await p.clicar({ acao: 'roteiro' });
  assert.strictEqual(p.rot(), '', 'H — fechado');
  const antes = p.pedidos.length;
  await p.clicar({ acao: 'roteiro' });
  assert.deepStrictEqual(p.pedidos.slice(antes), ['plano LTJ40×1'], 'abrir de novo: só o que falta');
  assert.deepStrictEqual(p.paradas().map((x) => [x.pos, x.classe, x.botoes]), [['B-08-01-01', 'rot-p prox', 1]]);
  assert.ok(p.paradas()[0].texto.startsWith('1.B-08-01-01🧩 1 × Produto LTJ40') && !p.paradas()[0].texto.includes('já foram'), 'o que já estava guardado ANTES deste roteiro não conta como feito por ele: ' + p.paradas()[0].texto);
  /* ═══ I — tudo guardado ═══ */
  await p.clicar({ acao: 'rot-guardar', k: 'LTJ40', pos: 'B-08-01-01' }); await p.enter('fGuPos', 'B-08-01-01'); await p.enter('fGuQtd');
  assert.ok(p.rot().includes('Total: 1 parada · 1 produto · ✅ tudo guardado</div>') && !p.rot().includes('data-acao="rot-guardar"') && !p.rot().includes('A lista mudou'), 'I — tudo guardado, dito: ' + p.rot().slice(-200));

  /* ═══ J — (o Codex, #1571) guardado em OUTRA parada do mesmo produto: conta na parada em que FOI ═══ */
  { const e2 = { notas: [nota(40, [it('DUAS', 6)])], plano: (sku, qtd) => planoSolta(sku, qtd, ONDE[sku]), segura: null };
    const q = montar(e2); await folga(); await q.clicar({ acao: 'roteiro' });
    await q.clicar({ acao: 'rot-guardar', k: 'DUAS', pos: 'D-01-01-01' });   /* o botão da 1ª parada… */
    await q.enter('fGuPos', 'D-02-01-01'); await q.enter('fGuQtd', '2');      /* …mas ele bipou a 2ª e pôs 2 lá */
    assert.deepStrictEqual(q.paradas().map((x) => [x.pos, x.classe, x.botoes]), [['D-01-01-01', 'rot-p prox', 1], ['D-02-01-01', 'rot-p feita', 0]], 'J — a 2ª parada (onde foi) fecha; a 1ª continua com as 4 dela');
    assert.ok(q.paradas()[0].texto.includes('🧩 4 × Produto DUAS') && !q.rot().includes('A lista mudou'), q.paradas()[0].texto);
    /* ═══ K — a tentativa antiga confirmada (`repetido`): nada foi guardado agora — a linha e o aviso não mudam ═══ */
    e2.repetido = true; const antesK = q.rot();
    await q.clicar({ acao: 'rot-guardar', k: 'DUAS', pos: 'D-01-01-01' }); await q.enter('fGuPos', 'Z-09-01-01'); await q.clicar({ acao: 'gu-motivo', m: 'outro' }); await q.enter('fGuQtd', '3');
    assert.strictEqual(q.el('guardar').hidden, true);
    e2.repetido = false; await q.recarregar();
    assert.strictEqual(q.rot(), antesK, 'K — o repetido fora das paradas não vira "guardado do roteiro": o roteiro fica como estava');
    e2.notas = e2.notas.map((n) => guardou(n, 0, 'Q-07-01-01', 1)); await q.recarregar();
    assert.ok(q.rot().includes('⚠️ A lista mudou depois deste roteiro'), 'e o que entrar depois fora das paradas continua avisando (o repetido não deixou crédito)'); }

  /* ═══ L — (o Codex, #1571) "tudo guardado" só com tudo guardado: o plano que só deu lugar a uma parte ═══ */
  { const e3 = { notas: [nota(41, [it('MEIO', 6)])], segura: null, plano: (sku, qtd) => Object.assign(planoSolta(sku, qtd, [['E-01-01-01', Math.min(4, qtd)]]), { solta: Object.assign(planoSolta(sku, qtd, [['E-01-01-01', Math.min(4, qtd)]]).solta, { encher: { posicoes: [{ codigo: 'E-01-01-01', zona: 'ouro', pecas: Math.min(4, qtd) }], falta: Math.max(0, qtd - 4) } }) }) };
    const q = montar(e3); await folga(); await q.clicar({ acao: 'roteiro' });
    assert.ok(q.rot().includes('Sem lugar no roteiro') && q.rot().includes('2 peças sem lugar certo'), 'o que não teve lugar é dito');
    await q.clicar({ acao: 'rot-guardar', k: 'MEIO', pos: 'E-01-01-01' }); await q.enter('fGuPos', 'E-01-01-01'); await q.enter('fGuQtd');
    assert.ok(q.rot().includes('Total: 1 parada · 1 produto · ✅ as paradas foram · ⚠️ 2 peças ainda por guardar (sem lugar no roteiro)</div>') && !q.rot().includes('tudo guardado'), 'L — as paradas foram, mas faltam 2: dito (nunca "tudo guardado"): ' + q.rot().slice(-220)); }

  /* ═══ M — o que já estava guardado numa parada ANTES do roteiro não é "feito" dele ═══ */
  { const e4 = { notas: [Object.assign(nota(43, [it('VELHO', 6, 2)]), {})], segura: null, plano: (sku, qtd) => planoSolta(sku, qtd, [['F-01-01-01', qtd]]) };
    e4.notas[0].itens[0].guardas = [{ endereco: 'F-01-01-01', qtd: 2, quem: 'ana', em: EM }];
    const q = montar(e4); await folga(); await q.clicar({ acao: 'roteiro' });
    assert.ok(q.paradas()[0].texto.startsWith('1.F-01-01-01🧩 4 × Produto VELHO') && !q.paradas()[0].texto.includes('já foram') && q.paradas()[0].botoes === 1 && !q.rot().includes('A lista mudou'), 'M — ' + q.paradas()[0].texto); }

  _fim = true;
  console.log('ok — 🧭 o roteiro como lista de trabalho: o 📥 Guardar de cada parada, o quadro com a posição dela, ✅ no que foi, sem refazer, o produto em duas notas, parar e remontar');
})().catch((e) => { console.error('✗ teste-galpao-guardar-roteiro-bipando:', e && e.stack || e); process.exit(1); });
