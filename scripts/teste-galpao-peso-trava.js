'use strict';
/* ⚖️ A TRAVA DO PESO (21/12/2026 — passo 6h2 do docs/NORTE-ESTOQUE-INTELIGENTE.md, D3). Os limites do dono (por palete: o chão sem limite,
   o 02 até 1.300 kg, o 03 até 900, o 04 até 800, o 05 até 700, do 06 pra cima 600 — o ajuste de 21/12 de manhã; a bandeja até 50 kg) e o norte: "O 📥 Guardar e o ➡️ Mover RECUSAM passar do
   limite, com o porquê. O produto sem peso conta como 'peso não sabido': a posição fica com o aviso e nunca é dada como livre de peso."
   A. a peça pura (lib/galpao-peso-trava): a unidade (o palete; a bandeja inteira; o chão sem limite) e a conferência (o que se sabe
      passar recusa; o que não se sabe inteiro passa com o aviso; a vizinha que não respondeu)
   B. o ➡️ Mover de verdade (rotas-galpao-local, Girassol e GOOD no mesmo galpão): soma o que as DUAS têm no palete; recusa sem mover
      nada; o que cabe vai; a vizinha fora do ar passa com o aviso; mover dentro do chão não confere; a repetição não é travada
   C. o 📥 Guardar: a conta da peça 'local' (conferirPesoGuardar) e o pedido recusado sem guardar (rotas-galpao-entradas) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peso-trava-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
const T = require('../lib/galpao-peso-trava');
const P = require('../lib/galpao-planta');
const G = require('../lib/galpao-enderecos');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A ═══ */
  const a01 = P.predio('A-01');
  assert.deepStrictEqual(T.unidade(a01, 'A-01-02-01'), { codigos: ['A-01-02-01'], nivel: 2, limite: { kg: 1300, por: 'palete' }, nome: 'A-01-02-01' });
  assert.deepStrictEqual(T.unidade(a01, 'A-01-01-02').limite, null, 'o chão não tem limite');
  assert.deepStrictEqual([T.unidade(a01, 'A-01-03-02').limite, T.unidade(a01, 'A-01-04-02').limite], [{ kg: 900, por: 'palete' }, { kg: 800, por: 'palete' }]);
  const est = { codigo: 'J-01', tipo: 'estante', niveis: 4, aptos: 3 };
  assert.deepStrictEqual(T.unidade(est, 'J-01-02-02'), { codigos: ['J-01-02-01', 'J-01-02-02', 'J-01-02-03'], nivel: 2, limite: { kg: 50, por: 'bandeja' }, nome: 'a bandeja 02 do J-01' }, 'a bandeja soma o nível');
  assert.deepStrictEqual([T.unidade(a01, 'A-02-02-01'), T.unidade(a01, 'A-01-09-01'), T.unidade(null, 'A-01-02-01'), T.unidade(a01, 'x')], [null, null, null, null]);
  const lim = { kg: 1200, por: 'palete' };
  assert.deepStrictEqual(T.conferir({ limite: lim, itens: [{ qtd: 100, kg: 5 }], entra: { qtd: 70, kg: 10 }, nome: 'A-01-02-01' }), { passa: true, kg: 1200, completo: true }, 'chegar no limite passa');
  const r1 = T.conferir({ limite: lim, itens: [{ qtd: 100, kg: 5 }], entra: { qtd: 71, kg: 10 }, nome: 'A-01-02-01' });
  assert.deepStrictEqual([r1.passa, r1.kg, r1.erro], [false, 1210, 'Em A-01-02-01 ficariam 1.210 kg — o limite é 1.200 kg por palete (o dono, 21/12). Escolha outra posição']);
  const r2 = T.conferir({ limite: lim, itens: [{ qtd: 100, kg: null }, { qtd: 130, kg: 10 }], entra: { qtd: 1, kg: 0.5 }, nome: 'A-01-02-01' });
  assert.deepStrictEqual([r2.passa, r2.completo, /ficariam pelo menos 1.300,5 kg/.test(r2.erro)], [false, false, true], 'o mínimo já passa: recusa');
  const r3 = T.conferir({ limite: lim, itens: [{ qtd: 100, kg: null }], entra: { qtd: 10, kg: 10 }, nome: 'A-01-02-01' });
  assert.deepStrictEqual([r3.passa, r3.aviso], [true, 'O peso em A-01-02-01 não se sabe inteiro (tem produto sem peso no cadastro do Bling): com o que se sabe, ficam 100 kg de 1.200 kg.']);
  assert.ok(/a GOOD não respondeu/.test(T.conferir({ limite: lim, itens: [], entra: { qtd: 1, kg: 1 }, faltou: 'GOOD' }).aviso));
  assert.ok(/os pesos não leram/.test(T.conferir({ limite: lim, itens: [{ qtd: 1 }], entra: { qtd: 1, kg: 1 } }).aviso));
  assert.deepStrictEqual(T.conferir({ limite: null, itens: [{ qtd: 1, kg: 9999 }] }), { passa: true, kg: null, completo: true });
  /* Codex #1435: a soma de decimais (499 × 0,1 + 0,1 = 50,00000000000001) chega no limite, não passa; 50,04 passa */
  const band = { kg: 50, por: 'bandeja' };
  assert.strictEqual(T.conferir({ limite: band, itens: [{ qtd: 499, kg: 0.1 }], entra: { qtd: 1, kg: 0.1 } }).passa, true, 'os 50 kg da conta de decimais');
  assert.strictEqual(T.conferir({ limite: band, itens: [{ qtd: 5004, kg: 0.01 }] }).passa, false, '50,04 kg passou');
  /* a chave da unidade: o palete, a bandeja (o nível do prédio), nada no chão */
  assert.deepStrictEqual([T.chaveDa('A-01-02-01'), T.chaveDa('a-01-02-02'), T.chaveDa('A-01-01-01'), T.chaveDa('x'), T.chaveDa('A-99-02-01')], ['A-01-02-01', 'A-01-02-02', null, null, null]);
  { const est2 = P.ruas().map((r) => r.impar.concat(r.par)).flat().find((p) => p.tipo === 'estante');
    assert.strictEqual(T.chaveDa(est2.codigo + '-02-01'), est2.codigo + '-02', 'a bandeja: o nível do prédio'); }
  /* a fila: uma de cada vez por chave (a 2ª começa quando a 1ª termina — mesmo se ela falhar); chaves diferentes não esperam */
  { const ordem = [], dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([T.comTrava('K', async () => { ordem.push('a1'); await dorme(15); ordem.push('a2'); throw new Error('x'); }).catch(() => ordem.push('a!')),
      T.comTrava('K', async () => { ordem.push('b1'); await dorme(1); ordem.push('b2'); }), T.comTrava('Q', async () => { ordem.push('q'); })]);
    assert.deepStrictEqual(ordem.filter((x) => x !== 'q'), ['a1', 'a2', 'a!', 'b1', 'b2']);
    assert.ok(ordem.indexOf('q') < ordem.indexOf('a2'), 'outra chave não espera'); }

  /* ═══ B — o ➡️ Mover de verdade ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  let relogio = Date.parse('2026-12-21T10:00:00Z');
  let goodFora = false, goodDevagar = 0;
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    fs.mkdirSync(dir, { recursive: true });
    const h = R.criar({ prefixo: '/' + id, json, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'joao' }), marca: { nome: id },
      readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
      CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async () => ({ kit: false, sabido: true }), salvarLocalizacao: async () => ({ ok: true }),
      agora: () => (relogio += 1000), empresaId: id, vizinha: () => V.de(id) });
    const pedir = async (rota, corpo) => { const res = {}; await h({ headers: { cookie: 'u=joao' }, corpo }, res, new URL('http://x/' + id + rota), 'POST'); return res; };
    const pesos = (skus) => fs.writeFileSync(path.join(dir, 'galpao-pesos.json'), JSON.stringify({ skus }));
    return { h, pedir, pesos, dir };
  };
  const gira = empresa('girassol'), good = empresa('good');
  V._limpar();
  V.registrar('girassol', 'local', { atender: gira.h.atender });
  V.registrar('good', 'local', { atender: async (...a) => { if (goodFora) throw new Error('fora do ar'); if (goodDevagar) await new Promise((r) => setTimeout(r, goodDevagar)); return good.h.atender(...a); } });
  const contar = async (e, codigo, sku, qtd) => { const r = await e.pedir('/localizacao-definir', { codigo, sku, qtd }); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo)); };
  await contar(gira, 'A-01-01-01', 'X', 200);
  await contar(good, 'A-01-02-01', 'W', 100);
  gira.pesos({ X: { bruto: 10 } }); good.pesos({ W: { bruto: 6 } });
  /* 600 (o W da GOOD, 100 × 6) + 80 × 10 = 1.400 > 1.300: recusado, nada movido */
  let r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'X', qtd: 80 });
  assert.deepStrictEqual([r.st, r.corpo.peso, r.corpo.kg, r.corpo.limite], [409, true, 1400, 1300], JSON.stringify(r.corpo));
  assert.strictEqual(r.corpo.erro, 'Em A-01-02-01 ficariam 1.400 kg — o limite é 1.300 kg por palete (o dono, 21/12). Escolha outra posição (nada foi movido)');
  const ver = async (codigo) => { const res = {}; await gira.h({ headers: { cookie: 'u=joao' } }, res, new URL('http://x/girassol/localizacao-ver?codigo=' + codigo), 'GET'); return res.corpo; };
  assert.deepStrictEqual((await ver('A-01-01-01')).itens.map((x) => [x.sku, x.qtd, x.kg]), [['X', 200, 10]], 'nada saiu; a posição diz o peso da peça');
  /* 60 × 10 + 600 = 1.200: vai */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'X', qtd: 60 });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.peso_aviso], [200, true, undefined]);
  /* Codex #1435: dois movimentos AO MESMO TEMPO pro mesmo palete (o A-01-03-02, vazio, até 900 kg) — um de cada vez: o 2º vê o 1º
     (500 + 500 = 1.000) e é recusado. A GOOD responde devagar (a conferência espera ela) */
  { await contar(gira, 'A-01-02-02', 'X', 120);
    goodDevagar = 10;
    const um = () => gira.pedir('/localizacao-mover', { de: 'A-01-02-02', para: 'A-01-03-02', sku: 'X', qtd: 50 });
    const [m1, m2] = await Promise.all([um(), um()]);
    goodDevagar = 0;
    assert.deepStrictEqual([m1.st, m2.st].sort(), [200, 409], JSON.stringify([m1.corpo, m2.corpo]));
    assert.deepStrictEqual((await ver('A-01-03-02')).itens.map((x) => [x.sku, x.qtd]), [['X', 50]], 'um só entrou'); }
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'X', qtd: 11 });
  assert.strictEqual(r.st, 409);
  /* sem qtd = tudo o que está em `de` (140 × 10 = 1.400 a mais): recusado */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'X' });
  assert.deepStrictEqual([r.st, r.corpo.kg], [409, 2600]);
  /* a GOOD fora do ar: o que se sabe (1.200 + 10) não passa — vai, com o aviso */
  goodFora = true;
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-01', sku: 'X', qtd: 1 });
  assert.deepStrictEqual([r.st, /GOOD não respondeu/.test(r.corpo.peso_aviso || '')], [200, true], JSON.stringify(r.corpo));
  goodFora = false;
  /* pro chão (sem limite), e entre o chão e o chão: não confere */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-01-02', sku: 'X', qtd: 100 });
  assert.deepStrictEqual([r.st, r.corpo.peso_aviso], [200, undefined]);
  /* a repetição do que já foi (o mesmo envio): responde o de antes, sem travar (o peso já está lá) */
  const envio = 'mv-peso-1234567890ab';
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-02', para: 'A-01-03-01', sku: 'X', qtd: 70, envio });
  assert.deepStrictEqual([r.st, r.corpo.ok], [200, true], JSON.stringify(r.corpo));   /* (700 de 900 no 03) */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-02', para: 'A-01-03-01', sku: 'X', qtd: 70, envio });
  assert.deepStrictEqual([r.st, r.corpo.repetido], [200, true], 'a repetição não é travada');
  /* o produto sem peso (o Z): o que se sabe (700) + nada não passa — vai, com o aviso, e nunca como "livre de peso" */
  await contar(gira, 'A-01-01-01', 'Z', 5);
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-03-01', sku: 'Z', qtd: 5 });
  assert.deepStrictEqual([r.st, /produto sem peso/.test(r.corpo.peso_aviso || '')], [200, true]);
  /* e daí, qualquer coisa que passe dos 900 com o que se sabe: recusa ("pelo menos") */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-03-01', sku: 'X', qtd: 21 });
  assert.deepStrictEqual([r.st, /ficariam pelo menos 910 kg/.test(r.corpo.erro)], [409, true], r.corpo.erro);
  /* o produto da GOOD movido pela tela da Girassol: a trava é a do WMS dela, com o que a Girassol tem lá (1.200 + 10 da Girassol) */
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-02-01', para: 'A-01-02-02', sku: 'W', qtd: 100, empresa: 'good' });
  assert.deepStrictEqual([r.st, r.corpo.ok], [200, true], '700 (o X da Girassol) + 600 = 1.300 no 02: cabe');
  r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-01', para: 'A-01-02-02', sku: 'X', qtd: 1 });
  assert.deepStrictEqual([r.st, /ficariam 1.310 kg/.test(r.corpo.erro)], [409, true], 'e a Girassol vê o W da GOOD que acabou de entrar');

  /* Codex #1435 (2ª rodada) — no prédio A-02, do zero */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  gira.pesos({ X: { bruto: 10 }, Y: { bruto: 10 } }); good.pesos({ W: { bruto: 6 }, W2: { bruto: 6 } });
  /* (a) o MESMO envio duas vezes ao mesmo tempo (a 2ª passa pela repetição antes da 1ª gravar): a 2ª responde o da 1ª — nunca 409 */
  { await contar(good, 'A-02-02-02', 'W2', 100); await contar(gira, 'A-02-01-02', 'Y', 100);
    goodDevagar = 10;
    const um = () => gira.pedir('/localizacao-mover', { de: 'A-02-01-02', para: 'A-02-02-02', sku: 'Y', qtd: 60, envio: 'mv-peso-mesmo-envio-01' });
    const [m1, m2] = await Promise.all([um(), um()]);
    goodDevagar = 0;
    assert.deepStrictEqual([m1.st, m2.st, [m1.corpo.repetido, m2.corpo.repetido].filter(Boolean).length], [200, 200, 1], JSON.stringify([m1.corpo, m2.corpo]));
    assert.deepStrictEqual((await ver('A-02-02-02')).itens.filter((x) => !x.empresa).map((x) => [x.sku, x.qtd]), [['Y', 60]], 'moveu uma vez'); }
  /* (b) o "mover tudo" (sem qtd) e, enquanto a conferência espera, outro lançamento põe mais em `de`: o que se move é o que se conferiu
     (ou confere de novo) — o palete nunca passa do limite */
  { await contar(good, 'A-02-02-01', 'W2', 100); await contar(gira, 'A-02-01-01', 'Y', 50);
    await contar(gira, 'A-01-01-02', 'Y', 30);
    goodDevagar = 10;
    const [m1, m2] = await Promise.all([gira.pedir('/localizacao-mover', { de: 'A-02-01-01', para: 'A-02-02-01', sku: 'Y' }),
      (async () => { await new Promise((r) => setTimeout(r, 3)); return gira.pedir('/localizacao-mover', { de: 'A-01-01-02', para: 'A-02-01-01', sku: 'Y', qtd: 30 }); })()]);
    goodDevagar = 0;
    assert.strictEqual(m2.st, 200, 'o lançamento no chão vai');
    const y = ((await ver('A-02-02-01')).itens.find((x) => x.sku === 'Y' && !x.empresa) || { qtd: 0 }).qtd;
    assert.ok(600 + y * 10 <= 1300, 'o palete não passa do limite: ' + (600 + y * 10) + ' kg (' + JSON.stringify(m1.corpo).slice(0, 200) + ')');
    assert.ok((m1.st === 409 && y === 0) || (m1.st === 200 && y === 50), JSON.stringify([m1.st, y])); }

  /* ═══ C — o 📥 Guardar ═══ */
  let c = await gira.h.conferirPesoGuardar('joao', 'A-01-03-01', { sku: 'X', qtd: 21 });
  assert.deepStrictEqual([c.passa, /ficariam pelo menos 910 kg/.test(c.erro)], [false, true], 'a peça local confere o guardar com o peso do X');
  c = await gira.h.conferirPesoGuardar('joao', 'A-01-03-01', { sku: 'X', qtd: 19 });
  assert.deepStrictEqual([c.passa, /produto sem peso/.test(c.aviso)], [true, true]);
  c = await gira.h.conferirPesoGuardar('joao', 'A-01-03-01', { sku: 'NOVO', qtd: 3 });
  assert.deepStrictEqual(c.passa, true, 'o produto nunca contado e sem peso: passa (com o aviso)');
  assert.deepStrictEqual(await gira.h.conferirPesoGuardar('joao', 'A-01-01-01', { sku: 'X', qtd: 9999 }), { passa: true }, 'o chão: sem limite');
  /* (a rota do Guardar com a trava: scripts/teste-galpao-guardar.js) */
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('conferirPesoGuardar: _rotasGalpaoLocal.conferirPesoGuardar'), 'a peça local se apresenta com a trava');

  /* ═══ 30/12 (Codex #2539) — o SKU trocado no Bling: o pedido com o código de antes passa pela MESMA trava, no ➡️ Mover, no 📥 Guardar e na leitura */
  { const V9 = { codigo: 'A-01-01-02', sku: 'V-antes', qtd: 200, produto: { id: '9' } }; r = await gira.pedir('/localizacao-definir', V9); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
    assert.ok(require('../lib/galpao-estoque').criar({ arquivo: path.join(gira.dir, 'galpao-estoque.json') }).trocarSku({ id: '9', de: 'V-ANTES', para: 'V-hoje' }).ok); gira.pesos({ X: { bruto: 10 }, 'V-HOJE': { id: '9', bruto: 10 } });
    for (const sku of ['V-hoje', 'v-antes']) { r = await gira.pedir('/localizacao-mover', { de: 'A-01-01-02', para: 'A-01-02-01', sku, qtd: 80 }); assert.deepStrictEqual([r.st, r.corpo.peso], [409, true], sku);
      c = await gira.h.conferirPesoGuardar('joao', 'A-01-03-01', { sku, qtd: 200 }); assert.strictEqual(c.passa, false, sku); }
    const casas = await gira.h.atender('joao', '/localizacao-casas', 'GET', { detalhe: '1', sku: 'V-ANTES' }); assert.deepStrictEqual([casas.corpo.produto.sku, casas.corpo.produto.kg_peca], ['V-HOJE', 10]);
    /* a caixa nova (e as juntas dela) com o código velho: tudo no de hoje */
    r = await gira.pedir('/localizacao-caixa-nova', { codigo: 'A-01-03-02', conteudo: { sku: 'V-ANTES', pecas: 5, medida: { l: 30, a: 20, p: 20 } }, produto: { id: '9' }, quantas: 2, pedido: 'pedido-troca-0001', acima: true });
    assert.strictEqual(r.st, 200, JSON.stringify(r.corpo)); assert.deepStrictEqual((await ver('A-01-03-02')).itens.map((x) => [x.sku, x.qtd]).sort(), [['V-hoje', 10], ['X', 50]]); }

  /* ═══ 30/12 — a posição aberta diz, em cada produto, o que falta de peso e medida (o quadro no card); fora a área de defeito, e a tabela que não lê não pede nada */
  { const CAT = require('../lib/galpao-catalogo'), V7 = { id: 9, codigo: 'V-hoje', nome: 'v', formato: 'S', pesoBruto: 10, pesoLiquido: 10, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }, pm = async () => (await gira.h.atender('joao', '/localizacao-ver', 'GET', { codigo: 'A-01-03-02' })).corpo.itens.map((x) => [x.sku, x.pm_falta, x.pm_bling]).sort();
    assert.ok(CAT.doDetalhe(gira.dir, [V7]).ok); assert.deepStrictEqual(await pm(), [['V-hoje', ['medida'], { kg: 10 }], ['X', undefined, undefined]]);
    const f = path.join(gira.dir, CAT.ARQUIVO), x = fs.readFileSync(f); fs.writeFileSync(f, '{'); assert.deepStrictEqual(await pm(), [['V-hoje', undefined, undefined], ['X', undefined, undefined]]); fs.writeFileSync(f, x); }

  _fim = true;
  console.log('ok — ⚖️ a trava do peso: o ➡️ Mover e o 📥 Guardar recusam o que se sabe passar do limite do dono (as duas empresas somadas no palete), o que não se sabe vai com o aviso, o chão não tem limite e a repetição não é travada');
})().catch((e) => { console.error(e); process.exit(1); });
