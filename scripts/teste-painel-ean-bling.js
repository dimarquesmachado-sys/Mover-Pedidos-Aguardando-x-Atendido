'use strict';
/* scripts/teste-painel-ean-bling.js — A EXPEDIÇÃO COM O EAN TROCADO NO BLING DEPOIS QUE O PEDIDO FOI BAIXADO (07/12/2026)
   O dono, depois do KJDD-E-076-GOLD da GOOD (chegou com o EAN novo, 7898680307983; o Bling tinha o velho, 7898680302803 — já
   corrigido): "O EAN tem q conversar la com o Bling. Senao pode acabar dando erro depois no checkout offline pra expedir pedido".
   O pedido guarda, em cada peça, o EAN do Bling de quando foi baixado. Com o painel de produção (lib/checkout/painel/painel-galpao,
   montado com a marca da Girassol) e o onScan e o trecho lib/checkout/painel/painel-ean-bling.js executados de verdade:
   A. o trecho entra no painel (com e sem o galpão), com o prefixo da empresa; o modelo segue abaixo do teto;
   B. o código de barras que não confere com nenhuma peça que falta: pergunta ao Bling o EAN de agora de cada produto que falta
      (só pelo SKU, com o detalhe lido de novo), uma vez por produto no pedido; o que for dele vale a peça (e o velho deixa de
      valer); o Bling com outro EAN, sem resposta, outro SKU na resposta, sem EAN no Bling; o bipe enquanto pergunta; o pedido
      que mudou no meio; o que não é código de barras; o código que já confere (sem perguntar). */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const P = require('../lib/checkout/painel/painel-galpao');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const NOVO = '7898680307983', VELHO = '7898680302803';
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };

(async () => {
  /* ═══ A — o trecho no painel ═══ */
  const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-ean-bling.js'), 'utf8');
  const modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
  const h = P.renderizar(marca), hAmb = P.renderizar(marca, { galpao: false });
  const comPrefixo = codigo.split('{{PREFIXO}}').join(marca.PREFIXO);
  assert.ok(h.includes(comPrefixo) && hAmb.includes(comPrefixo) && h.split('let conferindoEanPedido = null;').length === 2, 'o trecho entra no painel (com e sem o galpão), uma vez, com o prefixo');
  assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
  /* o onScan e as peças de que ele precisa, do painel montado (dois marcadores cada) */
  const corta = (ini, fim) => { const i = h.indexOf(ini), f = h.indexOf(fim, i); assert.ok(i >= 0 && f > i, 'marcadores: ' + ini); return h.slice(i, f); };
  const onScan = corta('function onScan(code, doBling){', '\nasync function imprimirAtual(');
  const linha = (ini) => corta(ini, '\n');
  const trecho = corta('let conferindoEanPedido = null;', '\n  return true;\n}\n') + '\n  return true;\n}\n';
  /* (11/12, item 4 parte B) o onScan pergunta antes à caixa do 🛒 carrinho (painel-carrinho-caixa.js): o pedido sem caixa segue pro produto */
  const caixa = corta('const RECONFERE = 5000;', '/* bipar a caixa na BUSCA da lista') + '\n' + corta('/* (A011) o bipe do PRODUTO', '/* (Codex #1258) A CAIXA DA LISTA');

  /* ═══ B — o bipe ═══ */
  const sons = [], avisos = [], pedidos = [], campos = { qtdConf: { value: '1' } };
  let responde = () => null, desenhos = 0;
  const cx = { beep: (b) => sons.push(b), toast: (t) => avisos.push(t), renderItens() { desenhos++; }, modalAberto: () => false, setTimeout: () => 0,
    $: (id) => campos[id] || null, api: async (u) => { pedidos.push(u); const r = await responde(u); if (r instanceof Error) throw r; return r; } };
  vm.createContext(cx);
  /* (21/12) o onScan pergunta antes ao bipe de volume (painel-volumes.js): o pedido sem peça de vários volumes segue pro produto */
  const volumes = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-volumes.js'), 'utf8');
  vm.runInContext('var pedidoAtual = null;\n' + linha('const normSku = s =>') + '\n' + linha('const norm = c =>') + '\n' + onScan + '\n' + trecho + '\n' + caixa + '\n' + volumes, cx);
  const un = (sku, ean, qtd) => ({ sku, ean, qtd: qtd || 1, bipado: 0 });
  const pedido = (...u) => { cx.pedidoAtual = { unidades: u }; sons.length = 0; avisos.length = 0; pedidos.length = 0; return cx.pedidoAtual; };
  const bipa = async (c) => { cx.onScan(c); await folga(); };
  const prod = (sku, ean) => ({ ok: true, produto: { sku, nome: 'x', ean_bling: ean, caixa: [] } });

  /* o caso do dono: a peça com o EAN velho, o Bling com o novo — pergunta (só pelo SKU, o de agora) e vale a peça */
  let p = pedido(un('KJDD-E-076-GOLD', VELHO, 2));
  responde = (u) => prod('kjdd-e-076-gold', NOVO);
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos, p.unidades[0].bipado, p.unidades[0].ean, sons, avisos[0]],
    [[marca.PREFIXO + '/buscar-produto?sku=1&fresco=1&q=KJDD-E-076-GOLD'], 1, NOVO, [true], '🔎 conferindo ' + NOVO + ' no Bling…']);
  /* o 2º bipe já confere: sem perguntar */
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos.length, p.unidades[0].bipado], [1, 2]);
  /* o velho não vale mais (o EAN do SKU é o do Bling); e não pergunta de novo */
  p = pedido(un('KJDD-E-076-GOLD', VELHO, 2)); await bipa(NOVO); await bipa(VELHO);
  assert.deepStrictEqual([pedidos.length, p.unidades[0].bipado, sons, avisos.slice(-1)[0]], [1, 1, [true, false], 'código não confere: ' + VELHO]);
  /* o código que já confere: sem perguntar */
  p = pedido(un('KJDD-E-076-GOLD', VELHO)); await bipa(VELHO);
  assert.deepStrictEqual([pedidos.length, p.unidades[0].bipado], [0, 1]);
  /* o Bling com OUTRO EAN: a peça passa a ter o de agora, e o bipado não confere */
  p = pedido(un('KJDD-E-076-GOLD', VELHO)); responde = () => prod('KJDD-E-076-GOLD', '7890000000035');
  await bipa(NOVO);
  assert.deepStrictEqual([p.unidades[0].bipado, p.unidades[0].ean, sons, avisos.slice(-1)[0]], [0, '7890000000035', [false], 'código não confere: ' + NOVO]);
  await bipa('7890000000035');
  assert.deepStrictEqual([pedidos.length, p.unidades[0].bipado], [1, 1], 'o de agora vale, sem perguntar de novo');
  /* sem EAN no Bling: só o SKU */
  p = pedido(un('SEM-EAN', VELHO)); responde = () => prod('SEM-EAN', '');
  await bipa('7890000000042'); await bipa(VELHO);
  assert.deepStrictEqual([p.unidades[0].ean, p.unidades[0].bipado, pedidos.length, sons], [null, 0, 1, [false, false]], 'nem o novo nem o velho');
  await bipa('sem-ean');
  assert.strictEqual(p.unidades[0].bipado, 1, 'o SKU vale');
  /* não deu pra saber (a rota caiu, outro SKU, sem o campo): nada muda, o erro de sempre — e o próximo pergunta de novo */
  for (const ruim of [() => new Error('fora'), () => null, () => ({ ok: false }), () => prod('OUTRO', NOVO), () => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD' } })]) {
    p = pedido(un('KJDD-E-076-GOLD', VELHO)); responde = ruim;
    await bipa(NOVO);
    assert.deepStrictEqual([p.unidades[0].ean, 'eanDeAgora' in p.unidades[0], p.unidades[0].bipado, sons, avisos.slice(-1)[0]], [VELHO, false, 0, [false], 'código não confere: ' + NOVO]);
    responde = () => prod('KJDD-E-076-GOLD', NOVO);
    await bipa(NOVO);
    assert.deepStrictEqual([pedidos.length, p.unidades[0].bipado], [2, 1], 'o próximo pergunta de novo');
  }
  /* dois produtos que faltam: pergunta um por um até achar de quem é (o que já veio fica com o de agora) */
  p = pedido(un('A-1', '7890000000011'), un('B-2', '7890000000028'), un('b-2', '7890000000028'));
  responde = (u) => (/q=A-1/.test(u) ? prod('A-1', '7890000000059') : prod('B-2', NOVO));
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos.map((u) => u.split('q=')[1]), p.unidades.map((x) => [x.ean, x.bipado])], [['A-1', 'B-2'], [['7890000000059', 0], [NOVO, 1], [NOVO, 0]]], 'o mesmo SKU (sem diferença de caixa) pergunta uma vez');
  /* achou no 1º: não pergunta o resto */
  p = pedido(un('A-1', '7890000000011'), un('B-2', '7890000000028'));
  responde = (u) => (/q=A-1/.test(u) ? prod('A-1', NOVO) : prod('B-2', '7890000000066'));
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos.length, p.unidades.map((x) => x.bipado)], [1, [1, 0]]);
  /* o que já foi todo bipado não entra; tudo bipado (ou tudo já conferido): o erro na hora */
  p = pedido(Object.assign(un('A-1', '7890000000011'), { bipado: 1 }), un('B-2', '7890000000028'));
  responde = (u) => prod('B-2', '7890000000028');
  await bipa(NOVO);
  assert.deepStrictEqual(pedidos.map((u) => u.split('q=')[1]), ['B-2']);
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos.length, avisos.slice(-1)[0]], [1, 'código não confere: ' + NOVO], 'tudo conferido: sem perguntar');
  /* o que não é código de barras (um SKU que não está no pedido): o erro na hora */
  p = pedido(un('A-1', '7890000000011')); await bipa('XYZ-9'); await bipa('1234567');
  assert.deepStrictEqual([pedidos.length, sons], [0, [false, false]]);
  /* o bipe que chega enquanto pergunta: não pergunta de novo, avisa */
  p = pedido(un('KJDD-E-076-GOLD', VELHO)); let solta; responde = () => new Promise((ok) => { solta = () => ok(prod('KJDD-E-076-GOLD', NOVO)); });
  cx.onScan(NOVO); await folga(); cx.onScan(NOVO); await folga();
  assert.deepStrictEqual([pedidos.length, sons, avisos.slice(-1)[0]], [1, [false], '⏳ conferindo um código no Bling — bipe de novo em seguida']);
  solta(); await folga();
  assert.deepStrictEqual([p.unidades[0].bipado, sons], [1, [false, true]]);
  /* (Codex #1183) a QUANTIDADE é a do bipe: a Qtd que mudar enquanto o Bling responde é do próximo bipe (e fica no campo) */
  p = pedido(un('KJDD-E-076-GOLD', VELHO, 20)); responde = () => new Promise((ok) => { solta = () => ok(prod('KJDD-E-076-GOLD', NOVO)); });
  campos.qtdConf.value = '3'; cx.onScan(NOVO); await folga();
  campos.qtdConf.value = '10'; solta(); await folga();
  assert.deepStrictEqual([p.unidades[0].bipado, campos.qtdConf.value], [3, '10'], 'os 3 do bipe; o 10 fica pro próximo');
  p = pedido(un('KJDD-E-076-GOLD', VELHO, 20)); campos.qtdConf.value = '3'; cx.onScan(NOVO); await folga(); solta(); await folga();
  assert.deepStrictEqual([p.unidades[0].bipado, campos.qtdConf.value], [3, '1'], 'o campo que não mudou volta pra 1, como sempre');
  campos.qtdConf.value = '1';
  /* (Codex #1183) a peça mostra o EAN de agora — também quando o bipe não confere */
  p = pedido(un('KJDD-E-076-GOLD', VELHO)); responde = () => prod('KJDD-E-076-GOLD', '7890000000035'); desenhos = 0;
  await bipa(NOVO);
  assert.deepStrictEqual([p.unidades[0].ean, p.unidades[0].bipado, desenhos > 0], ['7890000000035', 0, true], 'redesenhou com o de agora');
  /* (Codex #1183) o SKU perguntado com a grafia do pedido (o `?codigo=` do Bling diferencia maiúscula) */
  p = pedido(un('10-AE-8F-125mm-g60', VELHO)); responde = () => prod('10-AE-8F-125mm-g60', NOVO);
  await bipa(NOVO);
  assert.deepStrictEqual([pedidos, p.unidades[0].bipado], [[marca.PREFIXO + '/buscar-produto?sku=1&fresco=1&q=10-AE-8F-125mm-g60'], 1]);
  /* o pedido que mudou no meio: a resposta não mexe no novo, nem bipa */
  p = pedido(un('KJDD-E-076-GOLD', VELHO)); responde = () => new Promise((ok) => { solta = () => ok(prod('KJDD-E-076-GOLD', NOVO)); });
  cx.onScan(NOVO); await folga();
  const outro = pedido(un('KJDD-E-076-GOLD', VELHO));
  solta(); await folga();
  assert.deepStrictEqual([p.unidades[0].ean, outro.unidades[0].ean, outro.unidades[0].bipado, sons], [VELHO, VELHO, 0, []], 'o pedido de antes nem o novo');
  cx.onScan(NOVO); await folga();
  assert.strictEqual(pedidos.length, 1, 'e o novo pergunta (o de antes não travou)');
  _fim = true;
  console.log('ok — a expedição com o EAN trocado no Bling: o código que não confere pergunta ao Bling o EAN de agora (só pelo SKU, uma vez por produto no pedido) e vale a peça; outro EAN, sem resposta, sem EAN, o bipe no meio e o pedido que mudou');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
