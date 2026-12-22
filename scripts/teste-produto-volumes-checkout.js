'use strict';
/* 📦 O BIPE DO PRODUTO EM MAIS DE UM VOLUME NO CHECKOUT (21/12/2026 — parte 2 de 5; docs/PRODUTO-VOLUMES.md). O dono: "no checkout, o
   funcionário … consegue fazer o bipe de checkout do pedido lendo os 2 cód d barras, do SKU principal e do SKU-parte2". Prova:
     A  lib/checkout/painel/painel-volumes.js (o código do painel, rodado como o navegador roda): a peça de 2 volumes só fica pronta
        com o EAN E o GH1T-parte2; o EAN de novo, com o volume 1 já bipado, diz qual código falta (não conta); a parte que não é
        deste pedido e o volume que não existe seguem pro bipe de sempre; a Qtd vale pro volume bipado; o código com o Caps Lock;
        o +1 do admin é a unidade inteira; a linha da peça; o "não se sabe" (null) conta 1 com o aviso; pedido sem peça de vários
        volumes = nada muda
     B  o painel de verdade (lib/checkout/painel/painel-galpao — a página montada): o prepararPedido, o onScan, o unitRow e o
        manualUnit chamam a peça, e o onScan pergunta a ela ANTES do bipe de sempre
     C  a rota do pedido (GET <prefixo>/pedido/:id, lib/checkout/rotas-comuns): cada peça bipada leva os `volumes` (o item simples;
        no kit, cada componente); 1 volume = nada a mais; o registro ilegível = null
     D  o ciclo (lib/checkout/ciclo-empresa › cachearPedido) grava o Volumes do Bling de cada produto que o pedido lê (o item e os
        componentes do kit), e o infoProduto devolve o Volumes do componente */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VOL = require('../lib/produto-volumes');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volumes-checkout-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A ═══ a peça do painel, como o navegador roda (dentro do <script> do painel: usa pedidoAtual, norm, normSku, esc, beep, toast, renderItens) */
  const fonte = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/painel-volumes.js'), 'utf8');
  const montar = () => {
    const ctx = { pedidoAtual: null, bips: [], toasts: [], renders: 0 };
    const f = new Function('ctx', 'var pedidoAtual; const norm = c => String(c||"").trim().replace(/\\s+/g,""); const normSku = s => String(s||"").trim().toUpperCase();' +
      'const esc = s => String(s).replace(/[&<>"\']/g, c => "&#"+c.charCodeAt(0)+";"); const beep = ok => ctx.bips.push(ok); const toast = t => ctx.toasts.push(t); const renderItens = () => { ctx.renders++; };' +
      fonte + ';return { set: p => { pedidoAtual = p; }, volumesDaPeca, prepararVolumesDaPeca, bipeDeVolume, maisUmComVolumes, volumesDaPecaHtml };');
    return Object.assign(ctx, f(ctx));
  };
  const peca = (o) => Object.assign({ _id: 0, sku: 'GH1T', ean: '7908840168092', qtd: 1, bipado: 0 }, o);
  let P = montar();
  const gh = P.prepararVolumesDaPeca(peca({ volumes: 2 }));
  const simples = P.prepararVolumesDaPeca(peca({ _id: 1, sku: 'CABO', ean: '7900000000011', qtd: 2, volumes: 1 }));
  P.set({ unidades: [gh, simples] });
  assert.deepStrictEqual([gh.vb, simples.vb, P.volumesDaPeca(gh), P.volumesDaPeca(simples)], [[0, 0], undefined, 2, 1]);
  assert.strictEqual(P.bipeDeVolume('7900000000011', 1), false, 'a peça de um volume: o bipe de sempre');
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), true);
  assert.deepStrictEqual([gh.vb, gh.bipado, P.bips.slice(-1)[0]], [[1, 0], 0, true], 'o EAN: o volume 1 — a peça ainda não está pronta');
  assert.ok(/Volume 1 de 2 do GH1T ✓ — falta GH1T-parte2/.test(P.toasts.slice(-1)[0]), P.toasts.slice(-1)[0]);
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), true, 'o EAN de novo: é desta peça (avisa)');
  assert.deepStrictEqual([gh.vb, P.bips.slice(-1)[0], /O volume 1 do GH1T já foi bipado — bipe GH1T-parte2/.test(P.toasts.slice(-1)[0])], [[1, 0], false, true], 'não conta de novo — diz qual código bipar');
  assert.strictEqual(P.bipeDeVolume('GH1T-parte3', 1), false, 'o volume 3 de uma peça de 2: o bipe de sempre (não confere)');
  assert.strictEqual(P.bipeDeVolume('OUTRO-parte2', 1), false, 'a parte de um produto que não é do pedido: o bipe de sempre');
  assert.strictEqual(P.bipeDeVolume('gh1t-PARTE2', 1), true, 'com o Caps Lock do leitor');
  assert.deepStrictEqual([gh.vb, gh.bipado, P.renders > 0], [[1, 1], 1, true], 'o EAN + o GH1T-parte2: a peça pronta');
  assert.strictEqual(P.bipeDeVolume('GH1T-parte2', 1), false, 'a peça pronta: a parte de novo segue pro bipe de sempre (não confere)');
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), false, 'a peça pronta: o bipe de sempre trata (não confere)');
  /* (Codex #1438) o mesmo produto em DUAS linhas (dois kits com o GH1T): EAN, parte2, EAN, EAN — a 2ª linha não fica pronta sem a parte 2 dela */
  P = montar();
  const l1 = P.prepararVolumesDaPeca(peca({ _id: 1, volumes: 2 })), l2 = P.prepararVolumesDaPeca(peca({ _id: 2, volumes: 2 }));
  P.set({ unidades: [l1, l2] });
  P.bipeDeVolume('7908840168092', 1); P.bipeDeVolume('GH1T-parte2', 1);
  assert.deepStrictEqual([l1.vb, l1.bipado, l2.vb], [[1, 1], 1, [0, 0]]);
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), true);
  assert.deepStrictEqual([l2.vb, l2.bipado], [[1, 0], 0], 'o EAN de novo: o volume 1 da 2ª linha');
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), true, 'o EAN mais uma vez: avisa (a 2ª linha ainda espera a parte 2) — NÃO vai pro bipe de sempre');
  assert.deepStrictEqual([l2.vb, l2.bipado, /bipe GH1T-parte2/.test(P.toasts.slice(-1)[0])], [[1, 0], 0, true]);
  P.bipeDeVolume('GH1T-parte2', 1);
  assert.deepStrictEqual([l1.bipado, l2.vb, l2.bipado], [1, [1, 1], 1], 'a parte 2 vai pra linha que falta');
  assert.strictEqual(P.bipeDeVolume('GH1T-parte2', 1), false, 'as duas prontas: o bipe de sempre');
  /* (Codex #1438) o SKU de verdade que termina em "-parte2" (sem EAN), de 2 volumes, sem o "pai" no pedido: o volume 1 DELE */
  P = montar();
  const lit = P.prepararVolumesDaPeca(peca({ sku: 'PECA-parte2', ean: null, volumes: 2 })); P.set({ unidades: [lit] });
  assert.strictEqual(P.bipeDeVolume('PECA-parte2', 1), true, 'o SKU dela: conta, não vai pro bipe de sempre');
  assert.deepStrictEqual([lit.vb, lit.bipado], [[1, 0], 0]);
  P.bipeDeVolume('PECA-parte2-parte2', 1);
  assert.deepStrictEqual([lit.vb, lit.bipado], [[1, 1], 1], 'e o volume 2 dela: PECA-parte2-parte2');
  /* a parte 2 antes do EAN, numa linha só ainda sem nada: a parte vai, e o EAN depois completa */
  P = montar();
  const l3 = P.prepararVolumesDaPeca(peca({ _id: 3, volumes: 2 })); P.set({ unidades: [l3] });
  P.bipeDeVolume('GH1T-parte2', 1);
  assert.strictEqual(P.bipeDeVolume('GH1T-parte2', 1), true, 'a parte 2 de novo, com o volume 1 faltando: avisa');
  assert.ok(/O volume 2 do GH1T já foi bipado — bipe o volume 1 \(EAN\)/.test(P.toasts.slice(-1)[0]), P.toasts.slice(-1)[0]);
  /* a Qtd vale pro volume bipado; a peça com 3 de 3 volumes */
  P = montar();
  const tres = P.prepararVolumesDaPeca(peca({ qtd: 3, volumes: 3 }));
  P.set({ unidades: [tres] });
  P.bipeDeVolume('GH1T-parte3', 5);
  assert.deepStrictEqual([tres.vb, tres.bipado], [[0, 0, 3], 0], 'a Qtd 5 de uma peça de 3: até as 3');
  P.bipeDeVolume('7908840168092', 2); P.bipeDeVolume('GH1T-parte2', 2);
  assert.deepStrictEqual([tres.vb, tres.bipado], [[2, 2, 3], 2], 'pronta: o MENOR dos volumes');
  assert.ok(/falta o volume 1 \(EAN\) e GH1T-parte2/.test(P.toasts.slice(-1)[0]), P.toasts.slice(-1)[0]);
  P.bipeDeVolume('GH1T', 1);
  assert.deepStrictEqual(tres.vb, [3, 2, 3], 'o SKU no lugar do EAN: o volume 1');
  /* o +1 do admin: a unidade inteira */
  assert.strictEqual(P.maisUmComVolumes(tres), true);
  assert.deepStrictEqual([tres.vb, tres.bipado], [[3, 3, 3], 3]);
  assert.strictEqual(P.maisUmComVolumes(simples), false, 'a peça de um volume: o +1 de sempre');
  /* a linha da peça */
  const linha = P.volumesDaPecaHtml(P.prepararVolumesDaPeca(peca({ volumes: 2, vb: null })));
  assert.ok(linha.includes('<b>2 volumes</b>') && linha.includes('vol 1 (EAN) 0/1') && linha.includes('GH1T-parte2 0/1'), linha);
  assert.ok(P.volumesDaPecaHtml(tres).includes('<span class="ok">GH1T-parte3 3/3</span>'));
  assert.strictEqual(P.volumesDaPecaHtml(simples), '');
  assert.ok(P.volumesDaPecaHtml(peca({ sku: '<b>', volumes: 2, vb: [0, 0] })).includes('&#60;b&#62;-parte2'), 'o SKU escapado');
  /* o "não se sabe" (null): conta 1, com o aviso */
  const nulo = P.prepararVolumesDaPeca(peca({ volumes: null }));
  assert.deepStrictEqual([nulo.vb, P.volumesDaPeca(nulo)], [undefined, 1]);
  assert.ok(P.volumesDaPecaHtml(nulo).includes('Não deu pra saber se este produto vem em mais de uma caixa'));
  for (const v of [0, 10, 2.5, '2', undefined]) assert.strictEqual(P.volumesDaPeca(peca({ volumes: v })), 1, 'volumes ' + v + ': 1');
  P = montar(); P.set({ unidades: [simples] });
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), false, 'pedido sem peça de vários volumes: nada muda');
  P.set(null);
  assert.strictEqual(P.bipeDeVolume('X', 1), false);

  /* ═══ B ═══ o painel montado */
  const pagina = require('../lib/checkout/painel/painel-galpao').renderizar(require('../girassol-backup-offline/painel-marca.js'));
  assert.ok(pagina.includes('function bipeDeVolume(code, q){'), 'a peça entra na página');
  const iScan = pagina.indexOf('function onScan(code, doBling){'), iBip = pagina.indexOf('if(bipeDeVolume(code, q)){', iScan), iComum = pagina.indexOf('let u = pedidoAtual.unidades.find(', iScan);
  assert.ok(iScan > 0 && iBip > iScan && iComum > iBip, 'o onScan pergunta à peça ANTES do bipe de sempre');
  assert.ok(/volumes: o\.volumes===undefined \? 1 : o\.volumes \}; prepararVolumesDaPeca\(u\); unidades\.push\(u\)/.test(pagina), 'o prepararPedido: os volumes de cada peça');
  assert.ok(pagina.includes("'<div class=\"estoque\">'+estTags(u.sku)+'</div>'+volumesDaPecaHtml(u)+'</div>'"), 'o unitRow: a linha dos volumes');
  assert.ok(pagina.includes('if(!maisUmComVolumes(u)) u.bipado++;'), 'o +1 do admin');
  const roda = new Function(pagina.slice(pagina.indexOf('<script>') + 8, pagina.lastIndexOf('</script>')).replace(/\{\{[A-Z_]+\}\}/g, 'X') + ';return 1');
  assert.ok(typeof roda === 'function', 'o script da página compila');

  /* ═══ C ═══ a rota do pedido */
  const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns');
  const CACHE_DIR = path.join(tmp, 'cache');
  fs.mkdirSync(path.join(CACHE_DIR, '123'), { recursive: true });
  fs.writeFileSync(path.join(CACHE_DIR, '123', 'pedido.json'), JSON.stringify({ id: 123, itens: [
    { sku: 'GH1T', ean: '7908840168092', qtd: 1, tipo: 'simples' },
    { sku: 'CABO', qtd: 2, tipo: 'simples' },
    { sku: 'KIT1', qtd: 1, tipo: 'kit', componentes: [{ sku: 'GH1T', qtd: 1 }, { sku: 'CABO', qtd: 1 }] }] }));
  VOL.doBling(CACHE_DIR, 'GH1T', 2, Date.now());
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const o = { prefixo: '/amb-checkout-offline', tag: 'AMBBKP', empresa: 'amb' };
  for (const k of PECAS) o[k] = () => undefined;
  Object.assign(o, { CACHE_DIR, CONFERIDOS_FILE: path.join(tmp, 'conf.json'), readJson, writeJson: () => {}, ensureDir: () => {}, locCache: () => ({}),
    json: (res, code, body) => { res._s = code; res._b = body; }, readBody: async () => ({}), validarSessao: () => 'ygor', ehAdmin: () => false, lerChaveAdmin: () => null });
  const rc = criarRotasComuns(o);
  const pedido = async () => { const res = { writeHead() {}, setHeader() {}, end() {} }; await rc.handle({ method: 'GET', headers: {} }, res, '/amb-checkout-offline/pedido/123', 'GET', new URL('http://x/amb-checkout-offline/pedido/123')); return res._b; };
  let ped = await pedido();
  assert.deepStrictEqual(ped.itens.map((it) => [it.sku, it.volumes, (it.componentes || []).map((c) => [c.sku, c.volumes])]),
    [['GH1T', 2, []], ['CABO', undefined, []], ['KIT1', undefined, [['GH1T', 2], ['CABO', undefined]]]], 'a peça bipada leva os volumes (o kit não: os componentes)');
  fs.writeFileSync(VOL.arquivo(CACHE_DIR), '{');
  ped = await pedido();
  assert.deepStrictEqual([ped.itens[0].volumes, ped.itens[1].volumes, ped.itens[2].componentes[0].volumes], [null, null, null], 'o registro ilegível: não se sabe');

  /* ═══ D ═══ o ciclo: o trecho dos itens do cachearPedido (entre dois marcadores), rodado como no ciclo, com o Bling de mentira */
  const SRC = fs.readFileSync(path.join(raiz, 'lib/checkout/ciclo-empresa.js'), 'utf8');
  const ini = SRC.indexOf('    const itens = [];\n    let temKit = false;\n'), fimT = SRC.indexOf('    let nf = acharNFnaLista(', ini);
  assert.ok(ini >= 0 && fimT > ini, 'os marcadores do trecho dos itens');
  const rodar = new Function('ped', 'produtoDetalhe', 'sleep', 'PAUSA_MS', 'primeiroEan', 'eanDoItem', 'cacheEan', 'locC', 'localizacaoDeProduto', 'primeiraImagem',
    'kitCache', 'infoProduto', 'dimDoBling', 'require', '_kitMedidaRelida', 'CACHE_DIR', 'id', 'LOG', 'return (async () => {\n' + SRC.slice(ini, fimT) + '\nreturn { itens, temKit };\n})();');
  const MD = { largura: 10, altura: 10, profundidade: 10, unidadeMedida: 1 };
  const PROD = {
    1: { id: 1, codigo: 'GH1T', nome: 'guincho', volumes: 2, dimensoes: MD },
    2: { id: 2, codigo: 'KITG', nome: 'kit', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 1 }] } },
    11: { id: 11, codigo: 'MESA', nome: 'mesa em 3 caixas', volumes: 3, dimensoes: MD },
    3: { id: 3, codigo: 'UM', nome: 'um volume', volumes: 1, dimensoes: MD } };
  const { dimDoBling } = require('../lib/checkout/medida-produto');
  const ir = async (o) => {
    const lidos = [];
    const det = async (id) => { lidos.push(id); return PROD[id] || null; };
    const Pk = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x',
      blingGet: async (u) => { const id = Number(u.split('/').pop()); lidos.push(id); return { ok: true, data: { data: PROD[id] } }; } } });
    const req = (m) => (m === './contexto-fundo' ? { janelaRotinaPesada: () => ({ ok: !o.galpao }) } : m === '../produto-volumes' ? VOL : m === '../pedidos-volumes' ? require('../lib/pedidos-volumes') : require(m));
    const r = await rodar(o.ped, det, async () => {}, 0, () => '789', async () => null, {}, {}, () => '', () => '', o.kc, Pk.infoProduto, dimDoBling, req, new Map(), o.dir, o.id || 900, 'T');
    return { r, lidos };
  };
  const pedG = { itens: [{ produto: { id: 1 }, codigo: 'GH1T', quantidade: 1 }, { produto: { id: 2 }, codigo: 'KITG', quantidade: 1 }, { produto: { id: 3 }, codigo: 'UM', quantidade: 1 }] };
  let dD = path.join(tmp, 'd1'), kc = {};
  await ir({ ped: pedG, kc, dir: dD, galpao: true });
  assert.deepStrictEqual([VOL.volumesDe(dD, 'GH1T'), VOL.volumesDe(dD, 'MESA'), VOL.volumesDe(dD, 'UM'), kc[2].map((c) => [c.sku, c.volumes_bling])], [2, 3, 1, [['MESA', 3]]], 'o item e o componente do kit lido agora: gravados; o kit guarda o Volumes do componente');
  /* (22/12) e as CAIXAS do pedido ficam anotadas pra Expedição (lib/pedidos-volumes): 1 GH1T (2) + o kit com 1 MESA (3) = 5 */
  assert.deepStrictEqual(Object.assign({}, require('../lib/pedidos-volumes').ler(dD).pedidos[900], { em: 0 }), { caixas: 5, numero: null, em: 0 }, 'o ciclo anota as caixas do pedido (o item e o componente do kit)');
  await ir({ ped: { itens: [{ produto: { id: 3 }, codigo: 'UM', quantidade: 4 }] }, kc: {}, dir: dD, galpao: true, id: 901 });
  assert.strictEqual(require('../lib/pedidos-volumes').ler(dD).pedidos[901], undefined, 'o pedido só com produto de 1 volume não é anotado');
  /* o kit JÁ guardado (com o Volumes): grava do guardado, sem reler o componente */
  dD = path.join(tmp, 'd2');
  let x = await ir({ ped: pedG, kc, dir: dD, galpao: true });
  assert.deepStrictEqual([x.lidos.includes(11), VOL.volumesDe(dD, 'MESA')], [false, 3], 'o kit guardado: grava do guardado, sem ler o Bling');
  /* (Codex #1438) o kit guardado ANTES do Volumes (o componente sem `volumes_bling`): no galpão, não relê (a cota é da operação) */
  const antigo = () => ({ 2: [{ sku: 'MESA', ean: '', descricao: 'mesa', img: '', loc: '', qtd: 1, dim: { l: 10, a: 10, p: 10, u: 1 } }] });
  dD = path.join(tmp, 'd3'); kc = antigo();
  x = await ir({ ped: pedG, kc, dir: dD, galpao: true });
  assert.deepStrictEqual([x.lidos.includes(11), VOL.volumesDe(dD, 'MESA')], [false, 1], 'no galpão: o guardado, sem reler');
  /* fora do galpão: relê, grava, e o kit passa a guardar o Volumes */
  x = await ir({ ped: pedG, kc, dir: dD, galpao: false });
  assert.deepStrictEqual([x.lidos.includes(11), VOL.volumesDe(dD, 'MESA'), kc[2][0].volumes_bling], [true, 3, 3], 'fora do galpão: relê o kit de antes e grava');
  /* (Codex #1438) o guardado com o kit NÃO desfaz uma leitura nova: o registro com 2 (a busca do produto) e o kit guardado com 1 → 2;
     e o "1" de quando o Bling voltou pra 1, com o kit guardado com 2 → 1 */
  dD = path.join(tmp, 'd4');
  VOL.doBling(dD, 'MESA', 2, Date.now());
  await ir({ ped: pedG, kc: { 2: [{ sku: 'MESA', qtd: 1, dim: { l: 1, a: 1, p: 1, u: 1 }, volumes_bling: 1 }] }, dir: dD, galpao: true });
  assert.strictEqual(VOL.volumesDe(dD, 'MESA'), 2, 'o 1 guardado no kit não apaga o 2 lido depois');
  VOL.doBling(dD, 'MESA', 1, Date.now());
  await ir({ ped: pedG, kc: { 2: [{ sku: 'MESA', qtd: 1, dim: { l: 1, a: 1, p: 1, u: 1 }, volumes_bling: 3 }] }, dir: dD, galpao: true });
  assert.strictEqual(VOL.volumesDe(dD, 'MESA'), 1, 'o 3 guardado no kit não volta depois de o Bling dizer 1');
  /* e o kit LIDO AGORA vale por cima: o registro com 2, o Bling agora diz 3 (MESA) → 3 */
  dD = path.join(tmp, 'd5'); VOL.doBling(dD, 'MESA', 2, Date.now());
  await ir({ ped: pedG, kc: {}, dir: dD, galpao: true });
  assert.strictEqual(VOL.volumesDe(dD, 'MESA'), 3, 'o componente lido agora: o Volumes de agora');
  const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x',
    blingGet: async (p) => /\/produtos\/7$/.test(p) ? { ok: true, data: { data: { id: 7, codigo: 'GH1T', nome: 'G', volumes: 2 } } } : /\/produtos\/8$/.test(p) ? { ok: true, data: { data: { id: 8, codigo: 'SEM', nome: 'S' } } } : { ok: false } } });
  assert.deepStrictEqual([(await Pr.infoProduto(7, {})).volumes_bling, (await Pr.infoProduto(8, {})).volumes_bling], [2, null], 'o infoProduto: o Volumes do componente (sem o campo: null)');

  _fim = true;
  console.log('ok — 📦 o checkout espera o bipe de cada volume (o EAN e o SKU-parteN), diz o que falta, e o pedido traz os volumes de cada peça; o ciclo grava o Volumes do Bling');
})().catch((e) => { console.error(e); process.exit(1); });
