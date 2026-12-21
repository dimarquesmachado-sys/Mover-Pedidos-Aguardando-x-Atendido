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
  assert.deepStrictEqual([gh.vb, P.bips.slice(-1)[0], /Esse é o VOLUME 1 do GH1T \(já bipado\) — bipe a etiqueta GH1T-parte2/.test(P.toasts.slice(-1)[0])], [[1, 0], false, true], 'não conta de novo — diz qual código bipar');
  assert.strictEqual(P.bipeDeVolume('GH1T-parte3', 1), false, 'o volume 3 de uma peça de 2: o bipe de sempre (não confere)');
  assert.strictEqual(P.bipeDeVolume('OUTRO-parte2', 1), false, 'a parte de um produto que não é do pedido: o bipe de sempre');
  assert.strictEqual(P.bipeDeVolume('gh1t-PARTE2', 1), true, 'com o Caps Lock do leitor');
  assert.deepStrictEqual([gh.vb, gh.bipado, P.renders > 0], [[1, 1], 1, true], 'o EAN + o GH1T-parte2: a peça pronta');
  assert.strictEqual(P.bipeDeVolume('GH1T-parte2', 1), true);
  assert.ok(/O volume 2 do GH1T já foi bipado/.test(P.toasts.slice(-1)[0]) && P.bips.slice(-1)[0] === false, 'a parte já bipada: avisa, não conta');
  assert.strictEqual(P.bipeDeVolume('7908840168092', 1), false, 'a peça pronta: o bipe de sempre trata (não confere)');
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

  /* ═══ D ═══ o ciclo grava o Volumes do Bling de cada produto que o pedido lê */
  const ciclo = fs.readFileSync(path.join(raiz, 'lib/checkout/ciclo-empresa.js'), 'utf8');
  const iCache = ciclo.indexOf('async function cachearPedido('), iFimItens = ciclo.indexOf('let nf = acharNFnaLista(', iCache);
  assert.ok(iCache > 0 && iFimItens > iCache);
  const trecho = ciclo.slice(iCache, iFimItens);
  assert.ok(trecho.includes("if (sku && prod && prod.volumes != null && Number.isFinite(Number(prod.volumes))) require('../produto-volumes').doBling(CACHE_DIR, sku, Math.floor(Number(prod.volumes)));"), 'o item: o Volumes do produto');
  assert.ok(trecho.includes("if (info.sku && info.volumes_bling != null) require('../produto-volumes').doBling(CACHE_DIR, info.sku, info.volumes_bling);"), 'o componente do kit: o Volumes dele');
  const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x',
    blingGet: async (p) => /\/produtos\/7$/.test(p) ? { ok: true, data: { data: { id: 7, codigo: 'GH1T', nome: 'G', volumes: 2 } } } : /\/produtos\/8$/.test(p) ? { ok: true, data: { data: { id: 8, codigo: 'SEM', nome: 'S' } } } : { ok: false } } });
  assert.deepStrictEqual([(await Pr.infoProduto(7, {})).volumes_bling, (await Pr.infoProduto(8, {})).volumes_bling], [2, null], 'o infoProduto: o Volumes do componente (sem o campo: null)');

  _fim = true;
  console.log('ok — 📦 o checkout espera o bipe de cada volume (o EAN e o SKU-parteN), diz o que falta, e o pedido traz os volumes de cada peça; o ciclo grava o Volumes do Bling');
})().catch((e) => { console.error(e); process.exit(1); });
