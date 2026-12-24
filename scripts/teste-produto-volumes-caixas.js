'use strict';
/* scripts/teste-produto-volumes-caixas.js — 22/12/2026 — ⚖️📏 O PESO E A MEDIDA DE CADA CAIXA DO PRODUTO EM MAIS DE UM VOLUME
   (docs/PRODUTO-VOLUMES.md). O dono, perguntado se quem informa é o estoquista no 📍 Mapeamento ou o admin na busca do produto:
   "Os dois … Entao os 2 podem."
   Tudo com o código de PRODUÇÃO:
     A  lib/produto-volumes-caixas: o registro (o que vale, o que recusa, apagar, o arquivo ilegível — "não sei" não vira vazio);
     B  o peso e a medida por cima do Bling (pesoComCaixas, medidasDasLinhas);
     C  a rota POST <prefixo>/produto-volumes-caixa (qualquer pessoa logada; o produto da vizinha grava no registro DELA);
     D  a busca (rotas-catalogo): `vol_caixas` no produto, por código e por nome;
     E  o WMS (rotas-galpao-local): o peso e o volume de cada linha no 🗺️ Mapa e na posição;
     F  as telas: o 📍 Mapeamento (inventario-galpao) e a 🔎 Buscar produto (painel-volumes). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pvc-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const VOL = require('../lib/produto-volumes');
const PVC = require('../lib/produto-volumes-caixas');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const INV = require('../lib/checkout/painel/inventario-galpao');
const T0 = Date.UTC(2026, 11, 22, 12, 0, 0);
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

(async () => {
  /* ═══ A — o registro ═══ */
  const dA = path.join(tmp, 'a'); fs.mkdirSync(dA, { recursive: true });
  assert.deepStrictEqual(PVC.ler(dA), { ok: true, skus: {}, historico: [] }, 'sem arquivo: nenhuma caixa informada');
  let r = PVC.definir(dA, 'GH1T', 2, { kg: 22.5 }, 'joao', T0);
  assert.deepStrictEqual([r.ok, r.st, /não está marcado/.test(r.erro)], [false, 409, true], 'o produto de 1 volume: o peso é o do Bling — recusa');
  VOL.marcar(dA, 'GH1T', 2, 'Diego', T0);
  r = PVC.definir(dA, ' gh1t ', 2, { kg: '22,5', medida: { l: '100', a: '30,5', p: 20 } }, 'joao', T0);
  assert.deepStrictEqual(r, { ok: true, sku: 'GH1T', parte: 2, caixa: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 }, por: 'joao', em: new Date(T0).toISOString() } }, 'a caixa 2: o peso (com vírgula) e a medida');
  assert.strictEqual(PVC.definir(dA, 'GH1T', 2, { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } }, 'maria', T0 + 1).igual, true, 'o mesmo de novo: igual — não regrava');
  assert.deepStrictEqual([PVC.ler(dA).skus.GH1T[2].por, PVC.ler(dA).historico.length], ['joao', 1], '(quem informou continua; o histórico não cresce)');
  r = PVC.definir(dA, 'GH1T', 1, { kg: 37.5 }, 'Diego', T0 + 2);
  assert.deepStrictEqual([r.ok, r.caixa.kg, 'medida' in r.caixa], [true, 37.5, false], 'a caixa 1: só o peso');
  r = PVC.definir(dA, 'GH1T', 1, { medida: { l: 90, a: 40, p: 30 } }, 'Diego', T0 + 3);
  assert.deepStrictEqual([r.caixa.kg, r.caixa.medida], [37.5, { l: 90, a: 40, p: 30 }], 'só a medida: o peso de antes fica');
  r = PVC.definir(dA, 'GH1T', 1, { kg: 38 }, 'Diego', T0 + 3);
  assert.deepStrictEqual([r.caixa.kg, r.caixa.medida], [38, { l: 90, a: 40, p: 30 }], 'só o peso: a medida de antes fica');
  PVC.definir(dA, 'GH1T', 1, { kg: 37.5 }, 'Diego', T0 + 3);
  /* o produto que passou de 3 pra 2 volumes: a caixa 3 informada fica guardada, mas não vale mais */
  VOL.marcar(dA, 'TRIO', 3, 'Diego', T0); PVC.definir(dA, 'TRIO', 3, { kg: 4 }, 'x', T0); PVC.definir(dA, 'TRIO', 2, { kg: 5 }, 'x', T0); VOL.marcar(dA, 'TRIO', 2, 'Diego', T0 + 1);
  assert.deepStrictEqual([Object.keys(PVC.caixasDe(dA, 'TRIO').caixas), PVC.ler(dA).skus.TRIO[3].kg, PVC.pesoComCaixas(dA, { ok: true, skus: {} }).skus['TRIO-PARTE3']], [['2'], 4, undefined], 'a caixa 3 de um produto que agora tem 2: ninguém lê');
  VOL.marcar(dA, 'TRIO', 1, 'Diego', T0 + 2);
  /* o que não vale: nada é gravado */
  const antes = fs.readFileSync(PVC.arquivo(dA), 'utf8');
  for (const [sku, parte, dados, st, rx] of [
    ['GH1T', 3, { kg: 1 }, 409, /tem 2 volumes — não existe a caixa 3/], ['GH1T', 0, { kg: 1 }, 400, /qual caixa/], ['GH1T', 1.5, { kg: 1 }, 400, /qual caixa/],
    ['GH1T-parte2', 2, { kg: 1 }, 400, /sem o -parteN/], ['', 1, { kg: 1 }, 400, /diga o SKU/], ['GH1T', 2, {}, 400, /diga o peso/], ['GH1T', 2, null, 400, /diga o peso/],
    ['GH1T', 2, { kg: 0 }, 400, /peso inválido/], ['GH1T', 2, { kg: '2001' }, 400, /peso inválido/], ['GH1T', 2, { kg: '1,2345' }, 400, /peso inválido/], ['GH1T', 2, { kg: 'abc' }, 400, /peso inválido/], ['GH1T', 2, { kg: -3 }, 400, /peso inválido/],
    ['GH1T', 2, { medida: { l: 10, a: 10 } }, 400, /medida inválida/], ['GH1T', 2, { medida: { l: 10, a: 10, p: 501 } }, 400, /medida inválida/], ['GH1T', 2, { medida: { l: 10, a: 10, p: '1,25' } }, 400, /medida inválida/],
    ['OUTRO', 1, { kg: 1 }, 409, /não está marcado/]]) {
    r = PVC.definir(dA, sku, parte, dados, 'x', T0);
    assert.deepStrictEqual([r.ok, r.st, rx.test(r.erro)], [false, st, true], 'recusa: ' + JSON.stringify([sku, parte, dados]) + ' → ' + JSON.stringify(r));
  }
  assert.strictEqual(fs.readFileSync(PVC.arquivo(dA), 'utf8'), antes, 'nenhuma recusa gravou');
  assert.deepStrictEqual(PVC.caixasDe(dA, 'gh1t'), { ok: true, volumes: 2, caixas: { 1: { kg: 37.5, medida: { l: 90, a: 40, p: 30 }, por: 'Diego', em: new Date(T0 + 3).toISOString() }, 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 }, por: 'joao', em: new Date(T0).toISOString() } } });
  assert.deepStrictEqual(PVC.paraTela(PVC.caixasDe(dA, 'GH1T').caixas), { 1: { kg: 37.5, medida: { l: 90, a: 40, p: 30 } }, 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } }, 'pra tela: sem o nome de quem informou');
  assert.deepStrictEqual(PVC.caixasDe(dA, 'OUTRO'), { ok: true, volumes: 1, caixas: {} }, 'o produto de 1 volume: nenhuma caixa');
  /* apagar: null ou vazio; a caixa sem nada some */
  r = PVC.definir(dA, 'GH1T', 1, { medida: { l: '', a: '', p: '' } }, 'Diego', T0 + 4);
  assert.deepStrictEqual([r.ok, r.caixa.kg, 'medida' in r.caixa], [true, 37.5, false], 'a medida apagada; o peso fica');
  r = PVC.definir(dA, 'GH1T', 1, { kg: null }, 'Diego', T0 + 5);
  assert.deepStrictEqual([r.ok, r.caixa, '1' in PVC.ler(dA).skus.GH1T], [true, null, false], 'o peso apagado: a caixa 1 volta a "não se sabe"');
  assert.deepStrictEqual(PVC.ler(dA).historico.slice(-1)[0], { em: new Date(T0 + 5).toISOString(), por: 'Diego', sku: 'GH1T', parte: 1, de: { kg: 37.5 }, para: null }, 'o histórico diz o que saiu');
  /* o produto que deixou de ter 2 volumes: o informado fica guardado, mas ninguém lê */
  VOL.marcar(dA, 'GH1T', 1, 'Diego', T0 + 6);
  assert.deepStrictEqual([PVC.caixasDe(dA, 'GH1T').caixas, PVC.ler(dA).skus.GH1T[2].kg, PVC.medidasDasLinhas(dA).porChave], [{}, 22.5, {}]);
  VOL.marcar(dA, 'GH1T', 2, 'Diego', T0 + 7);
  /* o arquivo ilegível: "não sei" — não vira vazio, e gravar por cima é recusado */
  const dI = path.join(tmp, 'i'); fs.mkdirSync(dI, { recursive: true }); VOL.marcar(dI, 'GH1T', 2, 'Diego', T0);
  for (const lixo of ['{ nao é json', '[]', '{"skus":[]}', '{"skus":{"gh1t":{"2":{"kg":1}}}}', '{"skus":{"GH1T":{"0":{"kg":1}}}}', '{"skus":{"GH1T":{"2":{"kg":-1}}}}', '{"skus":{"GH1T":{"2":{}}}}', '{"skus":{"GH1T":{"2":{"medida":{"l":1}}}}}']) {
    fs.writeFileSync(PVC.arquivo(dI), lixo);
    assert.strictEqual(PVC.ler(dI).ok, false, 'ilegível: ' + lixo);
    r = PVC.definir(dI, 'GH1T', 2, { kg: 5 }, 'x', T0);
    assert.deepStrictEqual([r.ok, r.st, /nada foi mudado/.test(r.erro), fs.readFileSync(PVC.arquivo(dI), 'utf8')], [false, 409, true, lixo], 'não grava por cima do ilegível: ' + lixo);
    assert.strictEqual(PVC.caixasDe(dI, 'GH1T').ok, false);
    assert.strictEqual(PVC.medidasDasLinhas(dI).ok, false);
  }
  /* o registro dos VOLUMES ilegível: também "não sei" */
  const dV = path.join(tmp, 'v'); fs.mkdirSync(dV, { recursive: true }); fs.writeFileSync(VOL.arquivo(dV), 'x');
  assert.deepStrictEqual([PVC.caixasDe(dV, 'GH1T').ok, PVC.definir(dV, 'GH1T', 2, { kg: 5 }, 'x', T0).st, PVC.medidasDasLinhas(dV).ok], [false, 409, false]);

  /* ═══ B — por cima do Bling ═══ */
  const pzBling = { ok: true, skus: { GH1T: { id: 11, bruto: 60, liquido: 55 }, UM: { id: 12, bruto: 3 } } };
  let pz = PVC.pesoComCaixas(dA, pzBling);
  assert.deepStrictEqual([pz.skus.GH1T, pz.skus['GH1T-PARTE2'], pz.skus.UM, pz.skus['UM-PARTE2']], [{ id: 11, bruto: 60, liquido: 55 }, { bruto: 22.5, liquido: null, da_caixa: true }, { id: 12, bruto: 3 }, undefined],
    'a caixa 1 sem peso informado: o do Bling (o produto inteiro); a caixa 2: o informado; o resto igual');
  assert.deepStrictEqual(pzBling.skus, { GH1T: { id: 11, bruto: 60, liquido: 55 }, UM: { id: 12, bruto: 3 } }, 'o que veio do Bling não é mexido (ele é reaproveitado)');
  PVC.definir(dA, 'GH1T', 1, { kg: 37.5 }, 'Diego', T0 + 8);
  pz = PVC.pesoComCaixas(dA, pzBling);
  const GPESOS = require('../lib/galpao-pesos');
  assert.deepStrictEqual([GPESOS.kgDaPeca(pz.skus.GH1T, 11), GPESOS.kgDaPeca(pz.skus.GH1T, 99), GPESOS.kgDaPeca(pz.skus['GH1T-PARTE2'], null), GPESOS.kgDaPeca(pz.skus.UM, 12)], [37.5, null, 22.5, 3],
    'com a peça de produção (kgDaPeca): a caixa 1 informada pesa o dela, com o ID do produto conferido; a 2, o dela');
  assert.deepStrictEqual([PVC.pesoComCaixas(dA, { ok: false, erro: 'x' }), PVC.pesoComCaixas(dA, null)], [{ ok: false, erro: 'x' }, null], 'os pesos que não leram: passam como vieram');
  { const semId = PVC.pesoComCaixas(dA, { ok: true, skus: {} }); assert.deepStrictEqual(semId.skus.GH1T, { bruto: 37.5, liquido: null, da_caixa: true }, 'o produto que a madrugada ainda não leu: o peso informado vale'); }
  pz = PVC.pesoComCaixas(dI, pzBling);
  assert.deepStrictEqual([pz.ok, typeof pz.caixas_erro, pz.skus['GH1T-PARTE2'], pz.skus.GH1T.bruto], [true, 'string', undefined, 60], 'o registro das caixas ilegível: as caixas sem peso (nunca 0), e o erro dito');
  assert.strictEqual(typeof PVC.pesoComCaixas(dV, pzBling).caixas_erro, 'string');
  PVC.definir(dA, 'GH1T', 1, { medida: { l: 90, a: 40, p: 30 } }, 'Diego', T0 + 9);
  assert.deepStrictEqual(PVC.medidasDasLinhas(dA), { ok: true, porChave: { GH1T: { medida: { l: 90, a: 40, p: 30 }, m3: 0.108 }, 'GH1T-PARTE2': { medida: { l: 100, a: 30.5, p: 20 }, m3: 0.061 } } }, 'a medida de cada LINHA do estoque, em m³');

  /* a medida de UMA peça pras contas de espaço (a capacidade da posição): a informada da caixa; a 2+ sem informar, nenhuma; o resto, a do Bling */
  { const doBling = { l: 100, a: 50, p: 20 }; let chamou = 0; const tab = () => { chamou++; return doBling; };
    assert.deepStrictEqual([PVC.medidaDaPeca(dA, 'gh1t', tab), PVC.medidaDaPeca(dA, 'GH1T-parte2', tab), chamou], [{ l: 90, a: 40, p: 30 }, { l: 100, a: 30.5, p: 20 }, 0], 'as duas caixas informadas: a de cada uma (a tabela nem é lida)');
    assert.deepStrictEqual([PVC.medidaDaPeca(dA, 'UM', tab), PVC.medidaDaPeca(dA, 'UM-parte2', tab), PVC.medidaDaPeca(dA, 'UM', null), chamou], [doBling, doBling, null, 2], 'o produto comum (e o SKU que termina em -parte2 de verdade): a do Bling');
    VOL.marcar(dA, 'TRIO', 3, 'Diego', T0 + 20);
    chamou = 0;
    assert.deepStrictEqual([PVC.medidaDaPeca(dA, 'TRIO', tab), PVC.medidaDaPeca(dA, 'TRIO-parte2', tab), PVC.medidaDaPeca(dA, 'trio-PARTE3', tab), chamou], [doBling, null, null, 1], 'marcado e sem nada informado: a caixa 1 com a do Bling; as caixas 2+ SEM medida — nunca a do produto inteiro');
    PVC.definir(dA, 'TRIO', 2, { medida: { l: 10, a: 10, p: 10 } }, 'x', T0 + 21);
    assert.deepStrictEqual(PVC.medidaDaPeca(dA, 'TRIO-parte2', tab), { l: 10, a: 10, p: 10 }, 'informada depois: o guardado se refaz quando o arquivo muda');
    const g = PVC.medidaDaPeca(dA, 'TRIO-parte2', tab); g.l = 999;
    assert.strictEqual(PVC.medidaDaPeca(dA, 'TRIO-parte2', tab).l, 10, 'quem recebe não mexe no guardado');
    assert.deepStrictEqual([PVC.medidaDaPeca(dI, 'GH1T', tab), PVC.medidaDaPeca(dI, 'GH1T-parte2', tab)], [doBling, null], 'o registro das caixas ilegível: a caixa 1 com a do Bling, a 2 sem');
    VOL.marcar(dA, 'TRIO', 1, 'Diego', T0 + 22); }
  { const rl = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-galpao-local.js'), 'utf8');
    assert.ok(rl.includes("try { return PVC.medidaDaPeca(CACHE_DIR, it.sku, () => pecaDoBling(it)); } catch (e) { return null; } };") && rl.includes("try { return PVC.medidaDaPeca(CACHE_DIR, original, () => pecaBling); } catch (e) { return pecaBling; } })();"), 'a capacidade da posição e o 📥 Guardar leem a medida da peça por aqui'); }

  /* ═══ C — a rota ═══ */
  const R = require('../lib/checkout/rotas-produto-volumes');
  const CAT = require('../lib/checkout/rotas-catalogo');
  const cGood = path.join(tmp, 'good-checkout-offline'), cGira = path.join(tmp, 'girassol-backup-offline');
  fs.mkdirSync(cGood, { recursive: true }); fs.mkdirSync(cGira, { recursive: true });
  VOL.marcar(cGood, 'GH1T', 2, 'Diego', T0); VOL.marcar(cGira, 'DUPLA', 3, 'Diego', T0);
  const jsonR = (res, st, o) => { res.st = st; res.o = o; };
  const rota = R.criar({ prefixo: '/good-checkout-offline', empresa: 'good', json: jsonR, readBody: async (req) => req.corpo, CACHE_DIR: cGood,
    validarSessao: (c) => (c === 'admin' ? { nome: 'Diego' } : c === 'joao' ? { nome: 'Joao' } : null), souAdmin: (n) => n === 'Diego', agora: () => T0 });
  const pedir = async (cookie, metodo, corpo, headers, caminho) => { const res = {}; const tratou = await rota({ headers: Object.assign({ cookie }, headers || {}), corpo }, res, new URL('http://h' + (caminho || '/good-checkout-offline/produto-volumes-caixa')), metodo); return Object.assign(res, { tratou }); };
  assert.deepStrictEqual([(await pedir(undefined, 'POST', { sku: 'GH1T', parte: 2, kg: 5 })).st, (await pedir('joao', 'GET')).st, (await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: 5 }, { 'sec-fetch-site': 'cross-site' })).st], [401, 405, 403], 'sem sessão, sem POST, de outro site: nada');
  assert.strictEqual(fs.existsSync(PVC.arquivo(cGood)), false, '(e nada foi gravado)');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: '22,5', medida: { l: 100, a: 30.5, p: 20 } });
  assert.deepStrictEqual([r.st, r.o], [200, { ok: true, sku: 'GH1T', parte: 2, caixa: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } }], 'o ESTOQUISTA grava (o dono: "os 2 podem") — e a resposta não leva o nome de ninguém');
  assert.strictEqual(PVC.ler(cGood).skus.GH1T[2].por, 'Joao', 'quem informou fica no arquivo');
  r = await pedir('admin', 'POST', { sku: 'GH1T', parte: 1, kg: 37.5 });
  assert.deepStrictEqual([r.st, r.o.caixa], [200, { kg: 37.5 }], 'o ADMIN também');
  r = await pedir('admin', 'POST', { sku: 'GH1T', parte: 1, kg: 37.5 });
  assert.deepStrictEqual([r.st, r.o.igual], [200, true]);
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, medida: null });
  assert.deepStrictEqual([r.st, r.o.caixa], [200, { kg: 22.5 }], 'só a medida apagada (o `kg` que não veio não é mexido)');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: null });
  assert.deepStrictEqual([r.st, r.o.caixa], [200, null], 'tudo apagado: a caixa volta a null');
  for (const [corpo, st] of [[{ sku: 'GH1T', parte: 3, kg: 1 }, 409], [{ sku: 'GH1T', parte: 2, kg: 'x' }, 400], [{ sku: 'GH1T', parte: 2 }, 400], [{ sku: 'UM', parte: 1, kg: 1 }, 409], [[1], 400], [null, 400]]) {
    r = await pedir('joao', 'POST', corpo);
    assert.deepStrictEqual([r.st, r.o.ok, typeof r.o.erro], [st, false, 'string'], 'recusa: ' + JSON.stringify(corpo));
  }
  /* Codex #1700: o envio PARCIAL (só o peso, ou só a medida) é conferido contra o que a caixa já tem */
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, medida: { l: 1, a: 2, p: 3 } });
  assert.strictEqual(r.st, 200, 'só a medida (sem confere): grava');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: 1, confere: true });
  assert.deepStrictEqual([r.st, Array.isArray(r.o.confirmar)], [409, true], 'só o peso: confere contra a medida já gravada (1 kg em 1×2×3 cm) e pede confirmação');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: 1, confere: true, confirmo: true });
  assert.strictEqual(r.st, 200, 'confirmado: grava');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: '1500', confere: true, confirmo: true });
  assert.ok(r.st !== 400 || !/peso inválido/.test(r.o.erro || ''), 'a caixa aceita 4 dígitos de kg');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: null });
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, medida: null });
  assert.strictEqual((await pedir('admin', 'POST', { sku: 'GH1T', volumes: 2 }, {}, '/good-checkout-offline/produto-volumes')).st, 200, 'a rota dos volumes continua a de sempre');
  assert.strictEqual((await pedir('joao', 'POST', { sku: 'GH1T', volumes: 3 }, {}, '/good-checkout-offline/produto-volumes')).st, 403, '(e marcar os volumes continua só do admin)');
  /* o produto da VIZINHA: grava no registro DELA — só a vizinha de verdade */
  r = await pedir('joao', 'POST', { sku: 'DUPLA', parte: 3, kg: 9, empresa: 'girassol' });
  assert.deepStrictEqual([r.st, /não divide o galpão/.test(r.o.erro)], [409, true], 'a vizinha que não se apresentou: recusa, sem gravar aqui');
  const catDe = (empresa, dir, idx) => CAT.criar({ empresa, json: jsonR, blingGet: async () => ({ ok: false }), ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => idx || {}, salvarNoIndiceEan: () => {}, getPossiveisGtins: () => [], produtoDetalhe: async () => null,
    primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), CACHE_DIR: dir });
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  const idxGood = { 789: { sku: 'GH1T', nome: 'Guincho hidráulico', id: 11 }, 'sku:UM': { sku: 'UM', nome: 'Guincho pequeno', id: 12 } };
  const hGood = catDe('good', cGood, idxGood); catDe('girassol', cGira, { 222: { sku: 'DUPLA', nome: 'Bancada dupla', id: 22 } });
  r = await pedir('joao', 'POST', { sku: 'DUPLA', parte: 3, kg: 9, empresa: 'girassol' });
  assert.deepStrictEqual([r.st, r.o, PVC.ler(cGira).skus.DUPLA[3].kg, PVC.ler(cGira).skus.DUPLA[3].por, (PVC.ler(cGood).skus.DUPLA || null)], [200, { ok: true, sku: 'DUPLA', parte: 3, caixa: { kg: 9 } }, 9, 'Joao', null], 'o produto da vizinha: gravado no registro DELA, com quem informou; nada no daqui');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: 9, empresa: 'girassol' });
  assert.deepStrictEqual([r.st, /não está marcado/.test(r.o.erro)], [409, true], 'o GH1T não é de 2 volumes LÁ: o registro dela recusa (não cai no daqui)');
  r = await pedir('joao', 'POST', { sku: 'DUPLA', parte: 2, kg: 9, empresa: 'ambtotal' });
  assert.deepStrictEqual([r.st, /não divide o galpão/.test(r.o.erro), PVC.ler(cGira).skus.DUPLA[2], PVC.ler(cGood).skus.DUPLA], [409, true, undefined, undefined], 'uma empresa que não é a vizinha: recusa — nem aqui, nem na vizinha');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: 22.5, medida: { l: 100, a: 30.5, p: 20 }, empresa: 'good' });
  assert.strictEqual(r.st, 200, 'a própria empresa dita por extenso: a daqui');

  /* ═══ D — a busca ═══ */
  const nome = async (q, viz) => { const rr = {}; await hGood({ headers: {} }, rr, new URL('http://x/good-checkout-offline/buscar-produto-nome?' + (viz ? 'vizinha=1&' : '') + 'q=' + q), 'GET'); const m = {}; for (const it of rr.o.itens) m[(it.empresa || 'good') + ':' + it.sku] = it; return m; };
  let n = await nome('guincho');
  assert.deepStrictEqual([n['good:GH1T'].volumes, n['good:GH1T'].vol_caixas, 'vol_caixas' in n['good:UM']], [2, { 1: { kg: 37.5 }, 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } }, false], 'por nome: o produto de 2 volumes com o peso e a medida de cada caixa');
  n = await nome('bancada', true);
  assert.deepStrictEqual([n['girassol:DUPLA'].volumes, n['girassol:DUPLA'].vol_caixas], [3, { 3: { kg: 9 } }], 'o da vizinha: as caixas do registro DELA');
  fs.writeFileSync(PVC.arquivo(cGira), 'x');
  n = await nome('bancada', true);
  assert.deepStrictEqual([n['girassol:DUPLA'].volumes, n['girassol:DUPLA'].vol_caixas], [3, null], 'o registro das caixas que não leu: null (não se sabe) — nunca {} (ninguém informou)');
  V._limpar();
  /* por código (o detalhe do Bling) */
  { const BLING = [{ id: 11, codigo: 'GH1T', nome: 'Guincho', gtin: '7908840168092', volumes: 2 }, { id: 12, codigo: 'UM', nome: 'Um', gtin: '7900000000017', volumes: 1 }];
    const blingGet = async (p) => {
      const d = /^\/produtos\/(\d+)$/.exec(p);
      if (d) { const x = BLING.find((y) => String(y.id) === d[1]); return x ? { ok: true, data: { data: x } } : { ok: false, status: 404 }; }
      const c = /^\/produtos\?.*codigo=([^&]+)/.exec(p);
      if (c) return { ok: true, data: { data: BLING.filter((x) => x.codigo === decodeURIComponent(c[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
      const g = /^\/produtos\?gtins\[\]=(\d+)/.exec(p);
      if (g) return { ok: true, data: { data: BLING.filter((x) => x.gtin === g[1]).map((x) => ({ id: x.id })) } };
      return { ok: true, data: { data: [] } };
    };
    const Pc = require('../lib/checkout/produtos').criar({ tag: 'TPVC', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
    const h = CAT.criar({ empresa: 'good', json: jsonR, blingGet, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {},
      getPossiveisGtins: Pc.getPossiveisGtins, produtoDetalhe: Pc.produtoDetalhe, esquecerDetalhe: Pc.esquecerDetalhe, primeiraImagem: () => '',
      locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), primeiroEan: Pc.primeiroEan, codigosDaEmbalagem: Pc.codigosDaEmbalagem, CACHE_DIR: cGood });
    const busca = async (q) => { const res = {}; await h({ headers: {} }, res, new URL('http://x/good-checkout-offline/buscar-produto?q=' + encodeURIComponent(q)), 'GET'); return res.o; };
    let b = await busca('GH1T');
    assert.deepStrictEqual([b.ok, b.produto.volumes, b.produto.vol_caixas], [true, 2, { 1: { kg: 37.5 }, 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } }], 'por código: `vol_caixas` no produto de 2 volumes');
    b = await busca('GH1T-parte2');
    assert.deepStrictEqual([b.produto.parte, b.produto.vol_caixas[2].kg], [2, 22.5], 'e no código da caixa');
    /* a tela do 📍 Mapeamento, com o que a busca de produção mandou */
    const linha = INV.caixaDaBusca(b.produto);
    assert.deepStrictEqual(INV.caixaPM(linha), { base: 'GH1T', n: 2, de: 2, sabe: true, kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } }, 'a linha da caixa 2 sabe o peso e a medida DELA');
    b = await busca('UM');
    assert.deepStrictEqual([b.ok, 'vol_caixas' in b.produto, INV.caixaPM(b.produto)], [true, false, null], 'o produto de 1 volume: sem o campo, e a tela não mostra nada');
    fs.writeFileSync(PVC.arquivo(cGood), 'x');
    b = await busca('GH1T');
    assert.deepStrictEqual([b.produto.volumes, b.produto.vol_caixas, INV.caixaPM(b.produto).sabe], [2, null, false], 'o registro que não leu: null — a tela diz que não leu (não mostra campo vazio pra gravar por cima)');
    fs.rmSync(PVC.arquivo(cGood)); V._limpar(); }

  /* ═══ E — o WMS ═══ */
  PVC.definir(cGood, 'GH1T', 2, { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } }, 'joao', T0);
  fs.writeFileSync(path.join(cGood, 'manifest.json'), '{}');
  process.env.TESTE_PVC_DEPOSITO = '55';
  const hL = require('../lib/checkout/rotas-galpao-local').criar({
    prefixo: '/good-checkout-offline', marca: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), readJson, CACHE_DIR: cGood,
    MANIFEST_FILE: path.join(cGood, 'manifest.json'), CONFERIDOS_FILE: path.join(cGood, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'joao' } : null), json: jsonR,
    agora: () => T0, sleep: async () => {}, PAUSA_MS: 0, sitAguardando: null, ehKitNoBling: async () => ({ kit: false, sabido: true }),
    blingGet: async () => ({ ok: false, status: 404 }), produtoDetalhe: async () => null, salvarLocalizacao: async (sku, loc) => ({ ok: true, sku, localizacao: loc }),
    blingEsperaMs: 300, blingPrazoMs: 2000, refEsperaMs: 50, refPrazoMs: 200, envDeposito: 'TESTE_PVC_DEPOSITO', souAdmin: () => true });
  const chamaL = async (method, caminho, corpo) => { const res = { writeHead(st) { this.st = st; }, end() {} }; await hL({ headers: { cookie: 'ok' }, corpo }, res, new URL('http://x/good-checkout-offline' + caminho), method); return res; };
  r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-01-01', sku: 'GH1T', qtd: 4, produto: { nome: 'Guincho', id: 11 }, master: false });
  assert.strictEqual(r.o.ok, true, JSON.stringify(r.o));
  r = await chamaL('POST', '/localizacao-definir', { codigo: 'A-01-02-01', sku: 'GH1T-parte2', qtd: 3, produto: { nome: '📦 CAIXA 2/2 · Guincho' }, master: false });
  assert.strictEqual(r.o.ok, true, JSON.stringify(r.o));
  assert.strictEqual(GPESOS.criar({ CACHE_DIR: cGood, blingGet: async () => ({ ok: false }) }).importar([{ chave: 'GH1T', id: '11', bruto: 60, liquido: 55 }], { quando: T0 - 1000, quem: 'Diego', forcar: true }).ok, true, 'o peso do Bling (a planilha): 60 kg o produto inteiro');
  assert.strictEqual(require('../lib/galpao-catalogo').importar(cGood, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'], ['11', 'GH1T', '100,00', '50,00', '20,00', 'Centímetro', '100,00']], { quando: T0 - 1000 }).ok, true);
  const tudo = async () => { const x = await chamaL('GET', '/localizacao-tudo'); assert.strictEqual(x.st, 200, JSON.stringify(x.o).slice(0, 200)); const m = {}; for (const p of x.o.produtos) m[p.sku] = p; return m; };
  let t = await tudo();
  assert.deepStrictEqual([t.GH1T.kg, t.GH1T.m3, t['GH1T-parte2'].kg, t['GH1T-parte2'].m3, t['GH1T-parte2'].custo, t['GH1T-parte2'].locais[0].volume.m3], [60, 0.1, 22.5, 0.061, null, 0.183],
    'o 🗺️ Mapa: a caixa 1 sem informar = o do Bling (60 kg, 0,1 m³ — o produto inteiro); a caixa 2 = o informado dela (22,5 kg, 0,061 m³; 3 caixas = 0,183 m³), sem custo');
  r = await pedir('joao', 'POST', { sku: 'GH1T', parte: 1, kg: 37.5, medida: { l: 90, a: 40, p: 30 } });
  assert.strictEqual(r.st, 200);
  t = await tudo();
  assert.deepStrictEqual([t.GH1T.kg, t.GH1T.m3, t.GH1T.custo, t.GH1T.locais[0].volume.m3], [37.5, 0.108, 100, 0.432], 'informada a caixa 1: a linha do SKU pesa e ocupa o da caixa 1 (o custo continua o do produto)');
  r = await chamaL('GET', '/localizacao-ver?codigo=A-01-02-01');
  assert.deepStrictEqual([r.st, r.o.itens.map((it) => [it.sku, it.kg])], [200, [['GH1T-parte2', 22.5]]], 'a posição da caixa 2: o peso dela (é o que a ⚖️ trava soma)');
  r = await chamaL('GET', '/localizacao-ver?codigo=A-01-01-01');
  assert.deepStrictEqual(r.o.itens.map((it) => [it.sku, it.kg]), [['GH1T', 37.5]]);
  await pedir('joao', 'POST', { sku: 'GH1T', parte: 2, kg: null, medida: null });
  t = await tudo();
  assert.deepStrictEqual([t['GH1T-parte2'].kg, t['GH1T-parte2'].m3, t['GH1T-parte2'].locais[0].volume], [null, null, { falta: true, m3: 0 }], 'a caixa 2 sem informar: SEM peso e SEM medida (null; o volume da posição marcado com `falta`) — nunca o do produto');
  fs.writeFileSync(PVC.arquivo(cGood), 'x');
  t = await tudo();
  assert.deepStrictEqual([t.GH1T.kg, t.GH1T.m3, t['GH1T-parte2'].kg, t['GH1T-parte2'].m3], [60, 0.1, null, null], 'o registro das caixas ilegível: a caixa 1 volta ao do Bling, a 2 fica sem — o mapa não cai');
  V._limpar();

  /* ═══ F — as telas ═══ */
  /* o 📍 Mapeamento (inventario-galpao) */
  const prod = { sku: 'GH1T', nome: 'Guincho', ean: '789', volumes: 2, caixa: [], vol_caixas: { 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } } };
  assert.deepStrictEqual(INV.caixaPM(prod), { base: 'GH1T', n: 1, de: 2, sabe: true, kg: null, medida: null }, 'o SKU escolhido = a caixa 1 (ainda sem nada)');
  for (const p of [{ sku: 'UM', volumes: 1 }, { sku: 'X' }, { sku: 'K', volumes: 2, kit: true }, { sku: 'P', volumes: 2, pai: true }, null]) assert.strictEqual(INV.caixaPM(p), null, 'nada a informar: ' + JSON.stringify(p));
  assert.strictEqual(INV.caixaPMHtml({ sku: 'UM', volumes: 1 }), '');
  let h1 = INV.caixaPMHtml(prod);
  assert.ok(/⚖️ caixa 1\/2: <b>sem peso · sem medida<\/b>/.test(h1) && /data-acao="cxpm"[^>]*>✏️ Informar</.test(h1) && /class="cx-pm-campos" hidden/.test(h1) && /data-acao="cxpm-salvar"/.test(h1), 'a caixa 1 sem nada: "sem peso · sem medida" e o ✏️ Informar; os campos fechados — ' + h1);
  h1 = INV.caixaPMHtml(INV.caixaDaBusca(Object.assign({ parte: 2 }, prod)));
  assert.ok(/⚖️ caixa 2\/2: <b>22,5 kg · 100 × 30,5 × 20 cm<\/b>/.test(h1) && />✏️ Corrigir</.test(h1) && /class="pm-kg"[^>]*value="22,5"/.test(h1) && /class="pm-a"[^>]*value="30,5"/.test(h1), 'a caixa 2 informada: o que se sabe, com vírgula, e os campos preenchidos — ' + h1);
  h1 = INV.caixaPMHtml(Object.assign({}, prod, { vol_caixas: null }));
  assert.ok(/não deram pra ler agora/.test(h1) && !/data-acao/.test(h1), 'o registro que não leu: diz, e não deixa gravar por cima');
  assert.ok(!/data-acao/.test(INV.caixaPMHtml({ sku: 'GH1T', volumes: 2 })), '(a resposta sem `vol_caixas`: também)');
  assert.deepStrictEqual(INV.caixaPMLer({ kg: ' 22,5 ', l: '100', a: '30,5', p: '20' }), { corpo: { kg: '22.5', medida: { l: '100', a: '30.5', p: '20' } } });
  assert.deepStrictEqual(INV.caixaPMLer({ kg: '', l: '', a: '', p: '' }), { corpo: { kg: null, medida: null } }, 'tudo vazio: apaga os dois');
  assert.deepStrictEqual(INV.caixaPMLer({ kg: '5' }), { corpo: { kg: '5', medida: null } });
  for (const [v, campo] of [[{ kg: 'abc' }, 'kg'], [{ kg: '0' }, 'kg'], [{ kg: '2000,5' }, 'kg'], [{ kg: '1,2345' }, 'kg'], [{ kg: '1', l: '10' }, 'a'], [{ kg: '1', l: '10', a: '10', p: '600' }, 'p'], [{ l: '0', a: '1', p: '1' }, 'l'], [{ l: '1,25', a: '1', p: '1' }, 'l']]) {
    const e = INV.caixaPMLer(v);
    assert.deepStrictEqual([typeof e.erro, e.campo, e.corpo], ['string', campo, undefined], 'não vale: ' + JSON.stringify(v));
  }
  /* o que a tela aceita, o servidor aceita (a mesma regra dos dois lados) */
  { const c = INV.caixaPMLer({ kg: '2000', l: '500', a: '0,1', p: '9,9' }).corpo; assert.strictEqual(PVC.definir(dA, 'GH1T', 2, c, 'x', T0).ok, true, 'o limite da tela é o do servidor'); }
  { const g = INV.caixaPMGravada(prod, 1, { kg: 37.5 }); assert.deepStrictEqual([g.vol_caixas, prod.vol_caixas[1], g.sku], [{ 1: { kg: 37.5 }, 2: prod.vol_caixas[2] }, undefined, 'GH1T'], 'gravou: outro objeto com a caixa nova; o da busca não é mexido');
    assert.deepStrictEqual(INV.caixaPMGravada(g, 1, null).vol_caixas, { 2: prod.vol_caixas[2] }, 'apagou: a caixa sai'); }
  const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8');
  assert.ok(html.includes("    PesoMedida.html(p, atual.defeito) +") && /* (24/12: a linha da caixa sai junto do quadro que a pede — painel/peso-medida-galpao) */ fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'peso-medida-galpao.js'), 'utf8').includes("? INV.caixaPMHtml(p) : ''") && html.includes("else if (a === 'cxpm-salvar') salvarCaixaPM();") && html.includes("const j = await api('/produto-volumes-caixa', Object.assign({ sku: c.base, parte: c.n }, l.corpo, dono(p)));"), 'o 📍 Mapeamento mostra, abre e grava — com a dona do produto');
  /* a 🔎 Buscar produto (painel-volumes, como o navegador roda) */
  { const cx = { console, esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) };
    vm.createContext(cx);
    vm.runInContext(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-volumes.js'), 'utf8') + ';this.__h = volumesCaixasHtml; this.__l = lerCaixaVolume;', cx);
    const hp = cx.__h({ sku: 'GH1T', volumes: 2, vol_caixas: { 2: { kg: 22.5, medida: { l: 100, a: 30.5, p: 20 } } } }, 2);
    assert.ok(/id="cxpm1">[^]*Vol 1:<\/small><b>sem peso · sem medida<\/b>[^]*✏️ Informar/.test(hp) && /id="cxpm2">[^]*Vol 2:<\/small><b>22,5 kg · 100 × 30,5 × 20 cm<\/b>[^]*✏️ Corrigir/.test(hp) && (hp.match(/class="campos" hidden/g) || []).length === 2 && /onclick="salvarCaixaVolume\(2\)"/.test(hp), 'uma linha por caixa, os campos fechados — ' + hp.slice(0, 300));
    assert.ok(/não deram pra ler agora/.test(cx.__h({ sku: 'GH1T', volumes: 2, vol_caixas: null }, 2)) && cx.__h({ sku: 'UM' }, 1) === '');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(cx.__l({ kg: '22,5', l: '100', a: '30,5', p: '20' }))), { corpo: { kg: '22.5', medida: { l: '100', a: '30.5', p: '20' } } });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(cx.__l({ kg: '', l: '', a: '', p: '' }))), { corpo: { kg: null, medida: null } });
    for (const v of [{ kg: 'x' }, { kg: '0' }, { kg: '1', l: '1' }, { l: '1', a: '1', p: '501' }]) assert.strictEqual(typeof cx.__l(v).erro, 'string', JSON.stringify(v));
    const pn = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
    assert.ok(pn.includes("    h += volumesCaixasHtml(p, n);"), 'a 🔎 Buscar produto mostra as caixas'); }
  /* a rota está montada nas empresas pela peça comum, com a empresa dita */
  assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes("require('./rotas-produto-volumes').criar({ prefixo, json, readBody, validarSessao, CACHE_DIR, souAdmin: _souAdminGalpao, empresa: cfg.id });"));
  _fim = true;
  console.log('ok — ⚖️📏 o peso e a medida de cada caixa do produto em mais de um volume: o registro, por cima do Bling no WMS, a rota (o estoquista e o admin; a vizinha), a busca e as duas telas');
})().catch((e) => { console.error(e); process.exit(1); });
