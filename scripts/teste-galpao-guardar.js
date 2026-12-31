'use strict';
/* scripts/teste-galpao-guardar.js — O 📥 GUARDAR (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md: "tudo que entra, entra numa
   posição"). O que veio numa nota de entrada e foi posto numa posição. Com o código de produção:
   A. a contagem (lib/galpao-estoque › guardar): a posição fica com o que tinha MAIS o que entrou (uma contagem dela: a foto do
      Bling nova, tipo `entrada` no 🕘 Histórico com a nota), fora do ↩️ Desfazer, não é recontagem; o envio obrigatório guardado
      até a nota confirmar (a repetição devolve o de antes, mesmo depois de 500 outros envios); a 📦 (o "não" continua, o "sim"
      continua só com caixa inteira, a pendente continua, a posição nova fica pendente); a trava da aprovação; o máximo.
   A2. o que a nota guardou (lib/galpao-entradas › registrarGuarda, jaGuardado, foraDoGalpao, lista): soma por produto, a
      repetição (o mesmo envio: nada muda), o envio de outro produto, o que não vai, a completa (só com produto que dá pra
      guardar), o "não vem" e o voltar, o arquivo que não lê ou não grava (nunca "nada guardado").
   B. a rota (lib/checkout/rotas-galpao-entradas › POST /guardar-posicao e /guardar-fora), nas duas empresas com o WMS: a sessão,
      o corpo, a nota (fora da lista, "não vem pro galpão"), o item (sem código), o envio, a quantidade (no máximo o que falta),
      a posição (não cadastrada, fora da planta, área de defeito, a planta que não lê), quem está na posição (`ocupada`, só com
      `tirar` — o galpão é um só: a da outra empresa também), a soma na posição + a nota + a localização no Bling (só na posição nova), a
      REPETIÇÃO (o mesmo envio: o de antes, sem somar), a nota que não gravou (500 `na_posicao`; mandado de novo, soma uma vez
      só e a nota grava), a nota completa, o "não vem pro galpão" e o voltar, a trava da aprovação, o que a lista mostra.
   C. a tela (lib/checkout/painel/guardar.html, com um documento de mentira): o guardado de cada produto e da nota, as seções
      (✅ Guardadas, 🚫 Removidas do A guardar), o quadro do 📥 Guardar (a etiqueta, a área de defeito, quantas — no máximo o que
      falta —, a pessoa na posição, a resposta que não veio e o MESMO envio de novo, a nota que não gravou, o Bling que caiu), o
      "não vem pro galpão" com a pergunta antes e o voltar. (v122) O guardado sem resposta não vira outro: fechar e abrir de novo
      (e recarregar a tela) volta nele com o MESMO envio — a mesma posição e quantidade; outra só depois da decisão do servidor.
   D. (13/12 — revisão do Codex de 13/12, 2.1) A DEVOLUÇÃO QUE VOLTOU COM DEFEITO vai pra área de defeito (B2, na rota, nas duas
      empresas; e na tela): o item de devolução pelo CFOP dele (a nota mista vale item por item), a confirmação de quem guarda
      (`defeito: true`), a peça com defeito que não entra em posição boa, os dois destinos da mesma nota (2 boas e 1 com
      defeito) e a lista de separação que só acha as boas; o que não é devolução continua recusado.
   E. (17/12, passo 6g2b1) 💡 ONDE GUARDAR no quadro (na tela): a sugestão pro que falta, pedida ao abrir — a casa, a reserva e as
      soltas, com a sugerida, as alternativas e o porquê, montada pela conta de produção (lib/galpao-guardar-onde); os avisos uma vez;
      só na etiqueta; a resposta atrasada que não entra no quadro de outro produto nem fecha a pergunta aberta; a que não veio. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-guardar-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'cad.json');   /* (o cadastro das posições: nunca o de /data) */
const G = require('../lib/galpao-enderecos');
const GEst = require('../lib/galpao-estoque');
const Pres = require('../lib/galpao-presenca');
const RE = require('../lib/checkout/rotas-galpao-entradas');
const GEntr = require('../lib/galpao-entradas');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

let t = Date.UTC(2026, 11, 7, 14, 0, 0);
const agora = () => (t += 1000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };

(async () => {
  /* ═══ A — a contagem: guardar ═══ */
  const arqE = path.join(dir, 'a-estoque.json');
  const e = GEst.criar({ arquivo: arqE });
  const cru = () => JSON.parse(fs.readFileSync(arqE, 'utf8'));
  const onde = (sku) => e.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd + (l.master ? '📦' + (l.por_caixa || '') : ''));
  const item = (end, sku) => (cru().itens[end] || {})[GEst.chaveSku(sku)];
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'LUM-P', qtd: 6, quem: 'joao', agora: agora(), master: false }));
  const contadoEm = item('A-01-01-01', 'LUM-P').contado_em;
  /* a posição que já tinha: o que tinha mais o que entrou; a foto do Bling nova (pendente: a rota tira); quem; a nota */
  let r = ok(e.guardar({ endereco: 'A-01-01-01', sku: 'lum-p', qtd: 500, envio: 'gua-0000001', nota: '27605888439', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.guardado, r.de, r.item.qtd, r.item.master, onde('LUM-P'), r.repetido], [500, 6, 506, false, ['A-01-01-01:506'], undefined], 'tinha 6, entraram 500: 506 (o "não" continua)');
  assert.deepStrictEqual([item('A-01-01-01', 'LUM-P').contado_por, item('A-01-01-01', 'LUM-P').contagem_em, item('A-01-01-01', 'LUM-P').ref.pendente, r.referencia.id === item('A-01-01-01', 'LUM-P').ref.id],
    ['lucas', contadoEm, true, true], 'a última contagem de verdade fica (não é recontagem); a foto do Bling desta, pendente');
  assert.deepStrictEqual([r.lancamento.tipo, r.lancamento.qtd, r.lancamento.nota, r.lancamento.celulas], ['entrada', 500, '27605888439', [{ endereco: 'A-01-01-01', antes: 6, depois: 506 }]], 'no 🕘 Histórico: a entrada, quantas, de que nota');
  assert.deepStrictEqual(e.historico({ limite: 1 }).linhas.map((l) => [l.tipo, l.qtd, l.nota, l.quem]), [['entrada', 500, '27605888439', 'lucas']]);
  assert.deepStrictEqual([e.desfaziveisDe('lucas').lista.length, e.recontagensDe('LUM-P').recontagens['A-01-01-01']], [0, contadoEm], 'fora do ↩️ Desfazer; não é recontagem (a do joão continua a última)');
  /* a posição nova: só o que entrou, com o nome, o EAN e a foto (pra posição nova); a 📦 pendente (a 🗃️ Caixa master pendente pergunta) */
  r = ok(e.guardar({ endereco: 'J-04-02-01', sku: 'LUM-P', qtd: 1536, envio: 'gua-0000002', nota: 'N1', quem: 'lucas', agora: agora(), produto: { nome: 'Luminária Preta', ean: '7898978766010', img: 'https://img/l.jpg' } }));
  assert.deepStrictEqual([r.de, r.item.qtd, 'master' in r.item, r.item.nome, r.item.ean, r.item.img, onde('LUM-P')], [0, 1536, false, 'Luminária Preta', '7898978766010', 'https://img/l.jpg', ['A-01-01-01:506', 'J-04-02-01:1536']]);
  assert.ok(e.pendentesCaixa().itens.some((x) => x.endereco === 'J-04-02-01' && x.sku === 'LUM-P'), 'a posição nova: a caixa master pendente');
  /* A REPETIÇÃO (a resposta perdida): o de antes, sem pôr de novo — guardado até a nota confirmar, mesmo depois de 500 outros envios */
  for (let i = 0; i < 520; i++) ok(e.mover({ de: i % 2 ? 'A-01-01-02' : 'A-01-01-01', para: i % 2 ? 'A-01-01-01' : 'A-01-01-02', sku: 'LUM-P', qtd: 1, envio: 'mov-' + String(i).padStart(6, '0'), quem: 'x', agora: agora() }));
  r = ok(e.guardar({ endereco: 'J-04-02-01', sku: 'LUM-P', qtd: 1536, envio: 'gua-0000002', nota: 'N1', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.repetido, r.guardado, onde('LUM-P').filter((x) => /^J-/.test(x))], [true, 1536, ['J-04-02-01:1536']], 'repetido: não pôs de novo');
  assert.deepStrictEqual(e.guardar({ endereco: 'J-04-02-01', sku: 'LUM-P', qtd: 1, envio: 'gua-0000002', nota: 'N1', quem: 'lucas', agora: agora() }).erro, 'este envio já foi usado em outro movimento — atualize a tela e mova de novo', 'o mesmo envio pra outra coisa: recusado');
  /* a nota confirmou: a contagem esquece o envio (sai do que fica guardado sem prazo) */
  assert.deepStrictEqual([!!cru().separando['gua-0000001'], ok(e.confirmarSeparacao(['gua-0000001', 'gua-0000002'])).confirmados, 'separando' in cru()], [true, 2, false]);
  /* (Codex #1180) a entrada com a ORIGEM (a nota e o produto dela) fica PENDENTE até a nota confirmar — quem guarda registra
     antes de tudo; sem a origem (ou torta), não é pendente de nota nenhuma */
  r = ok(e.guardar({ endereco: 'J-04-02-02', sku: 'LUM-P', qtd: 3, envio: 'gua-0000010', nota: '012648', origem: { nota: '27605888439', item: 1 }, quem: 'lucas', agora: agora() }));
  ok(e.guardar({ endereco: 'A-01-01-01', sku: 'LUM-P', qtd: 1, envio: 'gua-0000011', nota: '012648', origem: { nota: '27605888439', item: 0 }, quem: 'ana', agora: agora() }));
  for (const [i, og] of [[12, { nota: 'x', item: 0 }], [13, { nota: '1', item: -1 }], [14, { nota: '1', item: 1.5 }], [15, null]]) ok(e.guardar({ endereco: 'A-01-01-01', sku: 'LUM-P', qtd: 1, envio: 'gua-00000' + i, origem: og, quem: 'x', agora: agora() }));
  { const p = ok(e.entradasPendentes()).pendentes;
    assert.deepStrictEqual(p.map((x) => [x.envio, x.nota, x.item, x.endereco, x.qtd, x.quem, x.sku, x.nova, !!(x.referencia && x.referencia.id), typeof x.em]),
      [['gua-0000010', '27605888439', 1, 'J-04-02-02', 3, 'lucas', 'LUM-P', true, true, 'string'], ['gua-0000011', '27605888439', 0, 'A-01-01-01', 1, 'ana', 'LUM-P', false, true, 'string']], 'as pendentes, a mais velha primeiro'); }
  ok(e.confirmarSeparacao(['gua-0000010', 'gua-0000011', 'gua-0000012', 'gua-0000013', 'gua-0000014', 'gua-0000015']));
  assert.deepStrictEqual([ok(e.entradasPendentes()).pendentes, 'separando' in cru()], [[], false], 'confirmadas: nada pendente');
  /* a 📦: o "sim" com as peças por caixa continua com caixa inteira; com peça solta vira "não"; a pendente continua pendente */
  ok(e.definir({ endereco: 'B-01-01-01', sku: 'CX', qtd: 24, quem: 'joao', agora: agora(), master: true, por_caixa: 12 }));
  r = ok(e.guardar({ endereco: 'B-01-01-01', sku: 'CX', qtd: 36, envio: 'gua-0000003', nota: 'N2', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.item.qtd, r.item.master, r.item.por_caixa], [60, true, 12], 'entraram 3 caixas de 12: continua fechada');
  r = ok(e.guardar({ endereco: 'B-01-01-01', sku: 'CX', qtd: 5, envio: 'gua-0000004', nota: 'N2', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.item.qtd, r.item.master, 'por_caixa' in r.item], [65, false, false], 'entrou peça solta: não é mais só caixa fechada');
  ok(e.definir({ endereco: 'B-01-01-02', sku: 'PEND', qtd: 3, quem: 'joao', agora: agora() }));
  r = ok(e.guardar({ endereco: 'B-01-01-02', sku: 'PEND', qtd: 2, envio: 'gua-0000005', nota: 'N2', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.item.qtd, 'master' in r.item], [5, false], 'a pendente continua pendente');
  ok(e.definir({ endereco: 'B-01-01-03', sku: 'MSP', qtd: 10, quem: 'joao', agora: agora(), master: true }));
  r = ok(e.guardar({ endereco: 'B-01-01-03', sku: 'MSP', qtd: 10, envio: 'gua-0000006', nota: 'N2', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([r.item.qtd, 'master' in r.item], [20, false], 'a master sem as peças por caixa: pendente (não dá pra saber)');
  assert.deepStrictEqual(cru().caixas.CX, { n: 12, em: cru().caixas.CX.em, quem: 'joao' }, 'a última caixa conhecida do produto não muda');
  /* o produto contado ZERO ("não está aqui" em toda parte) que recebe: deixa de ser zero */
  ok(e.definir({ endereco: 'C-01-01-01', sku: 'Z1', qtd: 2, quem: 'joao', agora: agora() }));
  ok(e.definir({ endereco: 'C-01-01-01', sku: 'Z1', qtd: 0, quem: 'joao', agora: agora() }));
  assert.ok('Z1' in cru().zerados);
  ok(e.guardar({ endereco: 'C-01-01-02', sku: 'Z1', qtd: 4, envio: 'gua-0000007', nota: 'N3', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual(['Z1' in cru().zerados, onde('Z1')], [false, ['C-01-01-02:4']]);
  /* o que não vai: sem posição, SKU torto, quantidade, envio, o máximo, a trava da aprovação */
  const g = (o) => e.guardar(Object.assign({ endereco: 'D-01-01-01', sku: 'P1', qtd: 1, envio: 'gua-0000099', nota: 'N', quem: 'lucas', agora: agora() }, o));
  assert.deepStrictEqual([g({ endereco: '' }).erro, g({ qtd: 0 }).erro, g({ qtd: 1.5 }).erro, g({ qtd: -1 }).erro, g({ envio: '' }).erro, g({ envio: 'x' }).erro, g({ envio: undefined }).erro, g({ sku: 'X'.repeat(200) }).erro.slice(0, 3)],
    ['falta a posição', 'quantidade inválida (número inteiro, pelo menos 1)', 'quantidade inválida (número inteiro, pelo menos 1)', 'quantidade inválida (número inteiro, pelo menos 1)', 'envio inválido', 'envio inválido', 'envio inválido', g({ sku: 'X'.repeat(200) }).erro.slice(0, 3)]);
  ok(e.definir({ endereco: 'D-01-01-01', sku: 'BIG', qtd: 999990, quem: 'joao', agora: agora() }));
  assert.ok(/acima do máximo de uma posição \(999999\)/.test(g({ sku: 'BIG', qtd: 10 }).erro) && item('D-01-01-01', 'BIG').qtd === 999990, 'o máximo: nada muda');
  assert.ok(e.travar('P1'));
  try { const x = g({}); assert.deepStrictEqual([x.ok, x.travado], [false, true], 'o admin lançando o produto: espera'); } finally { e.soltar('P1'); }
  assert.ok(!item('D-01-01-01', 'P1'), 'nada foi gravado');

  /* ═══ A2 — o que a nota guardou ═══ */
  { const arq = path.join(dir, 'a2-entradas.json'), arqG = path.join(dir, 'galpao-guardados.json');
    const en = GEntr.criar({ arquivo: arq, agora: () => Date.parse('2026-12-07T13:00:00Z') });
    const det = { 41: { id: 41, tipo: 0, itens: [{ codigo: 'P1', quantidade: 10, cfop: '3101' }, { codigo: 'P2', quantidade: 5, cfop: '3101' }, { codigo: '', descricao: 'Frete', quantidade: 1, cfop: '3101' }] },
      42: { id: 42, tipo: 0, itens: [{ codigo: '', descricao: 'Serviço', quantidade: 1, cfop: '1949' }] },
      43: { id: 43, tipo: 0, itens: [{ codigo: 'P3', quantidade: 1, cfop: '3101' }, { codigo: 'P4', cfop: '3101' }] },   /* (A004: a sem quantidade) */
      44: { id: 44, tipo: 0, itens: [] } };   /* (a nota sem produto nenhum) */
    const ler = async (c) => (/situacao=6&/.test(c) ? { ok: true, status: 200, data: { data: [41, 42, 43, 44].map((id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-03 20:00:00' })) } }
      : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
    ok(await en.atualizar({ ler, leituras: 10 }));
    const nota = (id) => en.lista().notas.find((n) => n.id === String(id));
    assert.deepStrictEqual([nota(41).completa, nota(42).completa, nota(41).fora, nota(41).itens.map((it) => it.guardado)], [false, false, null, [0, 0, 0]], 'nada guardado; a nota sem produto que dá pra guardar nunca fica "completa"');
    /* 26/12 (a prova da semana): a nota que versões antigas GRAVARAM sem produto nenhum (até ser lida de novo) aparece, e nunca "completa" */
    { const antes = fs.readFileSync(arq, 'utf8'), d = JSON.parse(antes);
      d.notas['44'] = Object.assign({}, d.notas['42'], { numero: '044', itens: [] }); fs.writeFileSync(arq, JSON.stringify(d));
      const vazia = GEntr.criar({ arquivo: arq, agora: () => Date.parse('2026-12-07T13:00:00Z') }).lista().notas.find((n) => n.id === '44');
      assert.deepStrictEqual([vazia.itens, vazia.completa], [[], false], 'sem produto nenhum não é "completa"');
      fs.writeFileSync(arq, antes); }
    const reg = (o) => en.registrarGuarda(Object.assign({ nota: '41', item: 0, endereco: 'A-01-01-01', qtd: 4, envio: 'gua-a2-00001', quem: 'lucas', agora: Date.parse('2026-12-07T14:00:00Z') }, o));
    assert.deepStrictEqual(reg({}), { ok: true, guardado: 4, falta: 6 });
    assert.deepStrictEqual([reg({}), reg({ qtd: 9 })], [{ ok: true, repetido: true, guardado: 4, falta: 6 }, { ok: true, repetido: true, guardado: 4, falta: 6 }], 'o mesmo envio: a repetição (nada muda)');
    assert.deepStrictEqual(reg({ item: 1 }), { ok: false, erro: 'este envio já foi usado em outro produto — feche o quadro e guarde de novo' });
    assert.deepStrictEqual([en.jaGuardado({ nota: '41', item: 0, envio: 'gua-a2-00001' }), en.jaGuardado({ nota: '41', item: 0, envio: 'gua-a2-00009' }), en.jaGuardado({ nota: '41', item: 1, envio: 'gua-a2-00001' }).erro],
      [{ ok: true, repetido: true, guardado: 4, falta: 6 }, null, 'este envio já foi usado em outro produto — feche o quadro e guarde de novo']);
    assert.deepStrictEqual([reg({ envio: 'gua-a2-00002', qtd: 6, endereco: 'B-01-01-01' }), nota(41).itens[0].guardas.map((g) => [g.endereco, g.qtd, g.quem, g.em])],
      [{ ok: true, guardado: 10, falta: 0 }, [['A-01-01-01', 4, 'lucas', '2026-12-07T14:00:00.000Z'], ['B-01-01-01', 6, 'lucas', '2026-12-07T14:00:00.000Z']]], 'soma por produto: onde, quantas, quem, quando');
    assert.deepStrictEqual([reg({ nota: '99', envio: 'gua-a2-00003' }).erro, reg({ item: 2, envio: 'gua-a2-00003' }).erro, reg({ nota: '42', envio: 'gua-a2-00003' }).erro, reg({ qtd: 0, envio: 'gua-a2-00003' }).erro, reg({ envio: 'x' }).erro, reg({ nota: 'abc' }).erro],
      ['esse produto não está na nota (ou não tem código no Bling)', 'esse produto não está na nota (ou não tem código no Bling)', 'esse produto não está na nota (ou não tem código no Bling)', 'quantidade inválida', 'envio inválido', 'nota ou item inválido']);
    ok(reg({ item: 1, qtd: 5, envio: 'gua-a2-00004' }));
    /* 21/12 (auditoria do Codex A004) a linha sem SKU (o "Frete") SEGURA a nota: tudo com SKU guardado não basta */
    assert.deepStrictEqual([nota(41).completa, nota(41).itens.map((it) => it.guardado), nota(41).itens.map((it) => it.pendencia), nota(41).sem_identificacao, nota(41).qtd_desconhecida],
      [false, [10, 5, 0], [null, null, 'sem_identificacao'], 1, 0], 'Codex A004: com a linha sem SKU, a nota continua a guardar (antes: "completa")');
    /* a justificativa explícita, por linha: quem e quando; com ela, completa; o voltar segura de novo */
    const dsp = (o) => en.dispensarItem(Object.assign({ nota: '41', item: 2, quem: 'chefe', agora: Date.parse('2026-12-07T14:30:00Z') }, o));
    assert.deepStrictEqual(dsp({}), { ok: true, dispensa: { quem: 'chefe', em: '2026-12-07T14:30:00.000Z' } });
    assert.deepStrictEqual([nota(41).completa, nota(41).itens[2].dispensa, nota(41).sem_identificacao], [true, { quem: 'chefe', em: '2026-12-07T14:30:00.000Z' }, 0], 'completa: todo produto com SKU guardado e a linha sem SKU dispensada');
    assert.deepStrictEqual([dsp({ voltar: true }), nota(41).completa, nota(41).sem_identificacao], [{ ok: true, dispensa: null }, false, 1], 'o voltar: a linha segura a nota de novo');
    ok(dsp({}));
    /* o que não se dispensa: a linha que dá pra guardar, a que não existe, a nota fora da lista, o corpo torto */
    assert.deepStrictEqual([dsp({ item: 0 }).erro, dsp({ item: 3 }).erro, dsp({ nota: '99' }).erro, dsp({ nota: 'x' }).erro, dsp({ item: -1 }).erro, dsp({ item: 1.5 }).erro],
      ['esse produto tem SKU e quantidade — ele se guarda numa posição', 'esse produto não está na nota', 'essa nota não está na lista', 'nota ou item inválido', 'nota ou item inválido', 'nota ou item inválido']);
    /* a nota só com a linha sem SKU (o "Serviço"): a guardar até dispensar — e aí completa */
    assert.deepStrictEqual([nota(42).completa, nota(42).sem_identificacao], [false, 1]);
    ok(en.dispensarItem({ nota: '42', item: 0, quem: 'chefe' }));
    assert.deepStrictEqual([nota(42).completa, nota(42).sem_identificacao], [true, 0], 'só linha sem SKU, dispensada: completa');
    ok(en.dispensarItem({ nota: '42', item: 0, voltar: true }));
    /* o caso do Codex com a quantidade AUSENTE: a linha com SKU e sem quantidade segura a nota guardada no resto */
    ok(en.registrarGuarda({ nota: '43', item: 0, endereco: 'A-01-01-01', qtd: 1, envio: 'gua-a2-00043', quem: 'lucas' }));
    assert.deepStrictEqual([nota(43).completa, nota(43).itens.map((it) => it.pendencia), nota(43).qtd_desconhecida, nota(43).sem_identificacao, en.registrarGuarda({ nota: '43', item: 1, endereco: 'A-01-01-01', qtd: 1, envio: 'gua-a2-00044', quem: 'lucas' }).erro],
      [false, [null, 'qtd_desconhecida'], 1, 0, 'esse produto não está na nota (ou não tem código no Bling)'], 'Codex A004: a sem quantidade também segura (e não se guarda)');
    ok(en.dispensarItem({ nota: '43', item: 1, quem: 'chefe' }));
    assert.strictEqual(nota(43).completa, true, 'dispensada: completa');
    assert.deepStrictEqual([nota(44), en.lista().ultima.detalhe_incompleto], [undefined, 'o detalhe da NF 044 não veio (veio sem os produtos)'], 'a nota que veio sem os produtos não é "lida": dita na rodada, e lida de novo (25/12, Codex A003)');
    /* 14/12 (revisão do Codex de 14/12, R01) O RECIBO: o guardado nasce sem recibo (com o envio e quem); o recibo da tela tira a
       marca; o envio que não está ali, ou que já tinha o recibo, não muda nada; a repetição não põe a marca de volta */
    assert.deepStrictEqual(nota(41).itens.map((it) => it.sem_recibo.map((x) => [x.envio, x.endereco, x.qtd, x.quem])),
      [[['gua-a2-00001', 'A-01-01-01', 4, 'lucas'], ['gua-a2-00002', 'B-01-01-01', 6, 'lucas']], [['gua-a2-00004', 'A-01-01-01', 5, 'lucas']], []], 'sem recibo: os três guardados');
    assert.deepStrictEqual([en.darRecibo({ nota: '41', item: 0, envio: 'gua-a2-00001' }), en.darRecibo({ nota: '41', item: 0, envio: 'gua-a2-00001' }), en.darRecibo({ nota: '41', item: 1, envio: 'gua-a2-00001' }),
      en.darRecibo({ nota: '41', item: 0, envio: 'gua-a2-00009' }), en.darRecibo({ nota: '41', item: 0, envio: 'x' }).erro, en.darRecibo({ nota: 'abc', item: 0, envio: 'gua-a2-00001' }).erro, en.darRecibo({ nota: '41', item: -1, envio: 'gua-a2-00001' }).erro],
      [{ ok: true, achou: true }, { ok: true, achou: true }, { ok: true, achou: false }, { ok: true, achou: false }, 'envio inválido', 'nota ou item inválido', 'nota ou item inválido']);
    assert.deepStrictEqual([reg({}).repetido, nota(41).itens.map((it) => it.sem_recibo.map((x) => x.envio))], [true, [['gua-a2-00002'], ['gua-a2-00004'], []]], 'com o recibo, sai (e a repetição não traz de volta); os outros ficam');
    /* o "não vem pro galpão" e o voltar */
    assert.deepStrictEqual([en.foraDoGalpao({ nota: '42', quem: 'chefe', agora: Date.parse('2026-12-07T15:00:00Z') }), nota(42).fora], [{ ok: true, fora: { quem: 'chefe', em: '2026-12-07T15:00:00.000Z' } }, { quem: 'chefe', em: '2026-12-07T15:00:00.000Z' }]);
    assert.deepStrictEqual([en.foraDoGalpao({ nota: '42', voltar: true }), nota(42).fora, en.foraDoGalpao({ nota: '99' }).erro, en.foraDoGalpao({ nota: '' }).erro], [{ ok: true, fora: null }, null, 'essa nota não está na lista', 'nota inválida']);
    /* o arquivo dos guardados que não lê: erro — nunca "nada guardado"; o que não grava: erro (e nada muda) */
    const bom = fs.readFileSync(arqG, 'utf8');
    fs.writeFileSync(arqG, '{ quebrado');
    assert.deepStrictEqual([en.lista().ok, /não consegui ler o que já foi guardado/.test(en.lista().erro), reg({ envio: 'gua-a2-00005' }).ok, en.jaGuardado({ nota: '41', item: 0, envio: 'gua-a2-00001' }).ok, en.foraDoGalpao({ nota: '41' }).ok, en.darRecibo({ nota: '41', item: 0, envio: 'gua-a2-00002' }).ok], [false, true, false, false, false, false]);
    fs.writeFileSync(arqG, '[]');
    assert.ok(/ilegível/.test(en.lista().erro));
    fs.writeFileSync(arqG, bom);
    fs.mkdirSync(arqG + '.tmp');
    try { assert.deepStrictEqual([reg({ envio: 'gua-a2-00006', item: 1, qtd: 1 }), en.foraDoGalpao({ nota: '41' }), en.darRecibo({ nota: '41', item: 0, envio: 'gua-a2-00002' })], [{ ok: false, erro: 'não consegui gravar o que foi guardado' }, { ok: false, erro: 'não consegui gravar' }, { ok: false, erro: 'não consegui gravar o recibo' }]); }
    finally { fs.rmdirSync(arqG + '.tmp'); }
    assert.deepStrictEqual([fs.readFileSync(arqG, 'utf8'), en.jaGuardado({ nota: '41', item: 1, envio: 'gua-a2-00006' })], [bom, null], 'o que não gravou não ficou'); }

  /* ═══ B — a rota ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const NOTA = (id, itens) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: { valor: 6 }, dataEmissao: '2026-12-03 20:26:02', contato: { nome: 'FORNECEDOR' }, itens });
  const detalhes = {
    12: NOTA(12, [{ codigo: 'LUM-P', descricao: 'Luminária Preta', unidade: 'PC', quantidade: 3072, cfop: '3101', gtin: '7898978766010' },
      { codigo: 'CUP', descricao: 'Cúpula', unidade: 'PC', quantidade: 84, cfop: '3101', gtin: 'SEM GTIN' }, { codigo: '', descricao: 'Frete', quantidade: 1, cfop: '3101' }]),
    13: NOTA(13, [{ codigo: 'CUP', descricao: 'Cúpula', unidade: 'PC', quantidade: 10, cfop: '3101', gtin: null }]),
  };
  const blingDe = (ids, det) => async (c) => (/^\/nfe\?tipo=0&situacao=6&/.test(c) && /pagina=1$/.test(c) ? { ok: true, status: 200, data: { data: ids.map((id) => ({ id, numero: '0' + id, serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-03 20:26:02' })) } }
    : /^\/nfe\/\d+$/.test(c) ? { ok: true, status: 200, data: { data: det[c.split('/')[2]] } } : { ok: true, status: 200, data: { data: [] } });
  const blingGet = blingDe([12, 13], detalhes);
  let relogio = Date.parse('2026-12-07T13:00:00Z');
  const tr = () => (relogio += 1000);
  const defeitos = new Set(['K-09-01-01']), forasDaPlanta = new Set();
  let plantaErro = null, defeitoQuebra = false;
  let pesoResp = null, pesoConta = 0; const pesoPedidos = [];   /* (21/12, 6h2: a trava do peso de mentira — null: passa) */
  const avisos = []; let avisoResp = { ok: true, via: 'enviado' };   /* (22/12) o e-mail pro admin, de mentira */
  const empresa = async (id, bg) => {   /* (`bg`: o Bling de mentira dela — sem ele, o das notas 12 e 13) */
    const cache = path.join(dir, id), depois = [];
    fs.mkdirSync(cache);
    let falharDepois = false;
    const rota = RE.criar({ prefixo: '/' + id, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => { if (req.ruim) throw new Error('json'); return req.corpo; },
      validarSessao: (c) => { const m = /u=([A-Za-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; }, CACHE_DIR: cache, blingGet: bg || blingGet, empresaId: id, agora: tr,
      souAdmin: (n) => n === 'chefe', marca: { NOME: 'Empresa ' + id }, avisarAdmin: async (o) => { avisos.push(o); if (avisoResp instanceof Error) throw avisoResp; return avisoResp; },
      depoisDaEntrada: async (o) => { depois.push(o); if (falharDepois) throw new Error('o Bling caiu'); return o.novaPosicao ? { ok: true, localizacao: 'x' } : null; },
      ehDefeito: (c) => { if (defeitoQuebra) throw new Error('planta'); return defeitos.has(c); }, erroDaPlanta: () => plantaErro,
      posicaoNaPlanta: (c) => (forasDaPlanta.has(c) ? { existe: false, erro: c + ' não existe mais na planta', certo: 'A-01-02-02' } : { existe: true }),
      conferirPeso: async (quem, cod, o) => {
        pesoPedidos.push([quem, cod, o]);
        /* (o modo "conta": a posição aguenta `pesoConta` peças — lê a contagem ANTES de esperar, como a de verdade lê antes da vizinha) */
        const ja = pesoConta ? (GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }).ondeEsta(o.sku).locais.find((l) => l.endereco === cod) || { qtd: 0 }).qtd : 0;
        await new Promise((r) => setTimeout(r, 5));
        if (pesoConta) return ja + o.qtd > pesoConta ? { passa: false, erro: 'Em ' + cod + ' passaria', kg: ja + o.qtd, limite: pesoConta } : { passa: true };
        return pesoResp || { passa: true };
      } });
    const pedir = async (metodo, caminho, corpo, o) => {
      const op = o || {}, res = {};
      const pegou = await rota({ headers: op.semSessao ? {} : { cookie: 'u=' + (op.quem || 'lucas') }, corpo, ruim: op.ruim }, res, new URL('http://x/' + id + caminho), metodo);
      return Object.assign(res, { pegou });
    };
    await pedir('GET', '/guardar-notas'); ok(await rota.rodada());
    const est = GEst.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    const onde = (sku) => est.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
    const nota = async (nid) => (await pedir('GET', '/guardar-notas')).o.notas.find((n) => n.id === String(nid));
    return { rota, pedir, est, onde, nota, depois, cache, falhar: (v) => { falharDepois = v; } };
  };
  const gi = await empresa('gira'), go = await empresa('good');
  let envioN = 0;
  const novoEnvio = () => 'gua-' + String(++envioN).padStart(8, '0');
  const guardar = (emp, corpo, o) => emp.pedir('POST', '/guardar-posicao', Object.assign({ nota: '12', item: 0, codigo: 'A-01-01-01', qtd: 1, envio: novoEnvio() }, corpo), o);
  assert.deepStrictEqual((await gi.nota(12)).itens.map((it) => [it.codigo, it.quantidade, it.guardado, it.guardas]), [['LUM-P', 3072, 0, []], ['CUP', 84, 0, []], [null, 1, 0, []]], 'a nota lida, nada guardado');
  ok(gi.est.definir({ endereco: 'A-01-01-01', sku: 'LUM-P', qtd: 6, quem: 'joao', agora: tr(), master: false }));
  /* o que não chega a tocar na posição */
  let x = await guardar(gi, {}, { semSessao: true });
  assert.deepStrictEqual([x.pegou, x.st, x.o], [true, 401, { ok: false, erro: 'precisa estar logado' }], 'sem sessão');
  x = await guardar(gi, {}, { ruim: true });
  assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido']);
  const recusa = async (corpo, st, re, msg) => { const r = await guardar(gi, corpo); assert.ok(r.st === st && r.o.ok === false && re.test(r.o.erro), (msg || '') + ' ' + JSON.stringify([r.st, r.o])); return r; };
  /* (21/12, 6h2) ⚖️ a trava do peso recusa: 409, nada guardado (a posição e a nota como estavam); ela recebe quem, a posição e o que entra */
  { const antes = gi.onde('LUM-P');
    pesoResp = { passa: false, erro: 'Em A-01-02-01 ficariam 1.300 kg — o limite é 1.200 kg por palete (o dono, 21/12). Escolha outra posição', kg: 1300, limite: 1200 };
    const r = await guardar(gi, { qtd: 5, codigo: 'A-01-02-01' });
    assert.deepStrictEqual([r.st, r.o.peso, r.o.erro, r.o.kg, r.o.limite], [409, true, 'Em A-01-02-01 ficariam 1.300 kg — o limite é 1.200 kg por palete (o dono, 21/12). Escolha outra posição (nada foi guardado)', 1300, 1200]);
    assert.deepStrictEqual([gi.onde('LUM-P'), (await gi.nota(12)).itens[0].guardado, pesoPedidos.pop()], [antes, 0, ['lucas', 'A-01-02-01', { sku: 'LUM-P', qtd: 5 }]], 'nada guardado');
    pesoResp = null;
    /* o chão do porta-palete não tem limite: não confere */
    const n0 = pesoPedidos.length;
    await guardar(gi, { qtd: 0, codigo: 'A-01-01-01' });
    assert.strictEqual(pesoPedidos.length, n0, 'o chão: sem a conferência'); }
  await recusa({ nota: '99' }, 404, /^essa nota não está na lista/, 'a nota que não está');
  await recusa({ nota: undefined }, 404, /^essa nota não está na lista/);
  await recusa({ item: 2 }, 400, /^esse produto não dá pra guardar por aqui/, 'o item sem código (o frete)');
  await recusa({ item: 7 }, 400, /^esse produto não dá pra guardar/);
  await recusa({ item: '0x' }, 400, /^esse produto não dá pra guardar/);
  await recusa({ envio: 'curto' }, 400, /^envio inválido$/);
  await recusa({ qtd: 0 }, 400, /^quantidade inválida/); await recusa({ qtd: 1.5 }, 400, /^quantidade inválida/); await recusa({ qtd: 'x' }, 400, /^quantidade inválida/);
  x = await recusa({ qtd: 3073 }, 409, /^desta nota faltam guardar 3072 de LUM-P — não 3073$/, 'mais do que a nota trouxe');
  assert.strictEqual(x.o.falta, 3072);
  await recusa({ codigo: 'Z-99-99-99' }, 400, /não está cadastrado$/, 'a posição que não existe');
  forasDaPlanta.add('A-01-02-01');
  await recusa({ codigo: 'A-01-02-01' }, 409, /^A-01-02-01 não existe mais na planta \(a etiqueta do A-01-02-01 saiu de uso: use a A-01-02-02\)$/, 'fora da planta');
  forasDaPlanta.clear();
  x = await recusa({ codigo: 'K-09-01-01' }, 409, /^K-09-01-01 é área de defeito/, 'área de defeito');
  assert.strictEqual(x.o.defeito, true);
  defeitoQuebra = true;
  x = await recusa({}, 409, /^a planta do galpão não pôde ser lida — sem saber se A-01-01-01 é área de defeito, não guarda$/, 'o ehDefeito que estoura');
  defeitoQuebra = false; plantaErro = 'planta.json ilegível';
  x = await recusa({}, 409, /^a planta do galpão não pôde ser lida \(planta\.json ilegível\) — sem saber o que é área de defeito, o guardar fica parado; chame o suporte$/, 'a planta que não lê');
  assert.strictEqual(x.o.planta, true);
  plantaErro = null;
  /* quem está contando na posição: só com `tirar` (as mesmas que a tela mostrou); o da outra empresa não ocupa */
  Pres.estou({ codigo: 'A-01-01-01', empresa: 'gira', quem: 'joao', agora: relogio });
  Pres.estou({ codigo: 'A-01-01-02', empresa: 'good', quem: 'ana', agora: relogio });
  x = await recusa({}, 409, /^A-01-01-01 está com joao — pra guardar aqui, tire ele da posição \(nada foi guardado\)$/, 'ocupada');
  assert.deepStrictEqual(x.o.ocupada, [{ codigo: 'A-01-01-01', quem: 'joao', empresa: 'gira' }]);
  await recusa({ tirar: [{ codigo: 'A-01-01-01', quem: 'joao', empresa: 'good' }] }, 409, /está com joao/, 'o joão da outra empresa não é ele');
  assert.deepStrictEqual([gi.onde('LUM-P'), (await gi.nota(12)).itens[0].guardado, gi.depois.length], ['A-01-01-01:6', 0, 0], 'nada foi guardado até aqui');
  /* GUARDOU: a posição soma, a nota conta, quem estava foi tirado */
  const e1 = novoEnvio();
  x = await guardar(gi, { qtd: 500, envio: e1, tirar: x.o.ocupada });
  assert.deepStrictEqual([x.st, x.o], [200, { ok: true, endereco: 'A-01-01-01', guardado: 500, falta: 2572, na_posicao: 506, bling: null }], JSON.stringify(x.o));
  assert.ok(!('separando' in JSON.parse(fs.readFileSync(path.join(gi.cache, 'galpao-estoque.json'), 'utf8'))), 'a nota gravou: a contagem esqueceu o envio na hora (nada pendente)');
  { const j = Pres.estou({ codigo: 'A-01-01-01', empresa: 'gira', quem: 'joao', agora: relogio });
    assert.deepStrictEqual([gi.onde('LUM-P'), j.tirado_por, j.mudou_por], ['A-01-01-01:506', 'lucas', 'lucas'], 'somou; o joão sabe quem tirou ele e que o número mudou'); }
  Pres.sai({ empresa: 'gira', quem: 'joao' });
  assert.deepStrictEqual(gi.depois.map((o) => [o.sku, o.quem, o.novaPosicao, !!(o.referencia && o.referencia.id)]), [['LUM-P', 'lucas', false, true]], 'a foto do Bling desta contagem; a localização não (a posição já tinha)');
  assert.deepStrictEqual(gi.est.historico({ limite: 1 }).linhas.map((l) => [l.tipo, l.qtd, l.nota, l.quem]), [['entrada', 500, '012', 'lucas']], 'no 🕘 Histórico: a entrada da NF 012 (o número dela)');
  { const INV = require('../lib/checkout/painel/inventario-galpao');
    const h = INV.historicoHtml(gi.est.historico({ limite: 1 }).linhas, { semProduto: true });
    assert.ok(h.includes('<div class="hi-linha t-entrada"><div class="hi-cab"><span class="hi-tipo">📥 Entrada 500 un. · NF 012</span>') && h.includes('<b class="cod">A-01-01-01</b> tinha <b>6</b> → ficou <b>506</b>'), h); }
  let n = await gi.nota(12);
  assert.deepStrictEqual([n.itens[0].guardado, n.itens[0].guardas.map((g) => [g.endereco, g.qtd, g.quem]), n.completa, n.fora], [500, [['A-01-01-01', 500, 'lucas']], false, null]);
  /* 14/12 (revisão do Codex de 14/12, R01) O GUARDADO SEM RECIBO: a lista passa a quem guardou (só a ele) o envio, a posição e
     quantas — a tela volta nele com o MESMO envio (o armazenamento do celular cheio, a tela recarregada, outro celular) */
  const notaDe = async (quem, nid) => (await gi.pedir('GET', '/guardar-notas', undefined, { quem })).o.notas.find((y) => y.id === String(nid));
  assert.deepStrictEqual([n.itens[0].sem_recibo, (await notaDe('ana', 12)).itens[0].sem_recibo, (await notaDe('LUCAS', 12)).itens[0].sem_recibo.length, n.itens[1].sem_recibo],
    [[{ envio: e1, endereco: 'A-01-01-01', qtd: 500 }], [], 1, []], 'o guardado sem recibo: só pra quem guardou (o nome sem diferença de maiúscula); de outra pessoa, nada');
  const recibo = (corpo, o) => gi.pedir('POST', '/guardar-recibo', corpo, o);
  assert.deepStrictEqual([(await recibo({ nota: '12', item: 0, envio: e1 }, { semSessao: true })).st, (await recibo({ nota: '12', item: 0, envio: 'x' })).st, (await recibo({ nota: 'x', item: 0, envio: e1 })).st, (await recibo({}, { ruim: true })).st,
    (await gi.pedir('GET', '/guardar-recibo')).st], [401, 400, 400, 400, 404], 'o recibo: com sessão, o corpo certo, POST');
  assert.deepStrictEqual([(await notaDe('lucas', 12)).itens[0].sem_recibo.length], [1], 'o recibo recusado não tirou a marca');
  x = await recibo({ nota: '12', item: 0, envio: e1 });
  assert.deepStrictEqual([x.st, x.o, (await notaDe('lucas', 12)).itens[0].sem_recibo], [200, { ok: true, achou: true }, []], 'a tela recebeu a resposta: sai da lista');
  /* A REPETIÇÃO (a resposta que se perdeu): o de antes, sem somar nem ir ao Bling */
  x = await guardar(gi, { qtd: 500, envio: e1 });
  assert.deepStrictEqual([x.st, x.o, gi.onde('LUM-P'), gi.depois.length], [200, { ok: true, repetido: true, guardado: 500, falta: 2572, bling: null }, 'A-01-01-01:506', 1], 'repetido');
  await recusa({ item: 1, envio: e1 }, 400, /^este envio já foi usado em outro produto/, 'o mesmo envio em outro produto');
  /* a posição nova pro produto: a localização no Bling (a resposta dela vai pra tela); o Bling que cai não desfaz o guardado */
  x = await guardar(gi, { codigo: 'A-01-02-01', qtd: 1536 });
  assert.deepStrictEqual([x.st, x.o.na_posicao, x.o.falta, x.o.bling, gi.depois[1].novaPosicao, gi.onde('LUM-P')], [200, 1536, 1036, { ok: true, localizacao: 'x' }, true, 'A-01-01-01:506 A-01-02-01:1536']);
  { const it = JSON.parse(fs.readFileSync(path.join(gi.cache, 'galpao-estoque.json'), 'utf8')).itens['A-01-02-01']['LUM-P'];
    assert.deepStrictEqual([it.nome, it.ean], ['Luminária Preta', '7898978766010'], 'a posição nova: o nome e o EAN da nota'); }
  gi.falhar(true);
  x = await guardar(gi, { codigo: 'A-01-02-02', qtd: 36 });
  assert.deepStrictEqual([x.st, x.o.ok, x.o.bling, x.o.falta], [200, true, { ok: false, erro: 'o Bling caiu' }, 1000], 'o Bling que caiu: guardado, e a tela sabe');
  gi.falhar(false);
  /* A NOTA QUE NÃO GRAVOU: a posição já recebeu — 500 `na_posicao`; mandado de novo, a posição não soma outra vez e a nota grava */
  const tmpG = path.join(gi.cache, 'galpao-guardados.json.tmp');
  fs.mkdirSync(tmpG);
  const e2 = novoEnvio();
  x = await guardar(gi, { codigo: 'A-01-02-02', qtd: 64, envio: e2 });
  assert.ok(x.st === 500 && x.o.na_posicao === true && /^64 entraram em A-01-02-02, mas a nota não gravou \(.+\) — toque em ✓ Guardei de novo \(não soma duas vezes\)$/.test(x.o.erro), JSON.stringify(x.o));
  assert.deepStrictEqual([gi.onde('LUM-P'), (await gi.nota(12)).itens[0].guardado, gi.depois.length], ['A-01-01-01:506 A-01-02-01:1536 A-01-02-02:100', 2072, 3], 'somou uma vez; a nota não sabe; o Bling nem foi');
  x = await guardar(gi, { codigo: 'A-01-02-02', qtd: 64, envio: e2 });
  assert.ok(x.st === 500 && x.o.na_posicao === true && x.o.erro === '64 já estão em A-01-02-02, mas a nota ainda não gravou — toque em ✓ Guardei de novo daqui a pouco (não soma duas vezes)' && gi.onde('LUM-P') === 'A-01-01-01:506 A-01-02-01:1536 A-01-02-02:100',
    '(Codex #1180) a nota ainda sem gravar: de novo, a posição não soma — ' + JSON.stringify(x.o));
  fs.rmdirSync(tmpG);
  x = await guardar(gi, { codigo: 'A-01-02-02', qtd: 64, envio: e2 }); await folga();
  assert.deepStrictEqual([x.st, x.o.ok, x.o.repetido, x.o.guardado, x.o.falta, gi.onde('LUM-P'), gi.depois.length, [gi.depois[3].sku, gi.depois[3].quem, gi.depois[3].novaPosicao]],
    [200, true, true, 2136, 936, 'A-01-01-01:506 A-01-02-01:1536 A-01-02-02:100', 4, ['LUM-P', 'lucas', false]], 'de novo: a pendente entrou na nota (antes de tudo), não somou, e o Bling foi');
  assert.ok(!('separando' in JSON.parse(fs.readFileSync(path.join(gi.cache, 'galpao-estoque.json'), 'utf8'))), 'a contagem esqueceu o envio');
  /* (Codex #1180) A PENDENTE CONTA PRO QUE FALTA, de quem for o pedido: nota 13, 10 cúpulas — o Lucas guarda 6, a nota não grava;
     a Ana não guarda 5 (faltam 4, não 10); a nota volta a gravar e o 1º pedido de qualquer um (a lista) registra os 6 */
  fs.mkdirSync(tmpG);
  const e3 = novoEnvio();
  x = await guardar(gi, { nota: '13', item: 0, codigo: 'A-01-02-01', qtd: 6, envio: e3 });
  assert.deepStrictEqual([x.st, x.o.na_posicao, gi.onde('CUP')], [500, true, 'A-01-02-01:6']);
  x = await recusa({ nota: '13', item: 0, codigo: 'A-01-02-02', qtd: 5 }, 409, /^desta nota faltam guardar 4 de CUP — não 5$/, 'a pendente conta (a nota ainda sem gravar)');
  assert.deepStrictEqual([x.o.falta, gi.onde('CUP'), (await gi.nota(13)).itens[0].guardado], [4, 'A-01-02-01:6', 0]);
  fs.rmdirSync(tmpG);
  assert.deepStrictEqual((await gi.nota(13)).itens[0].guardas.map((g) => [g.endereco, g.qtd, g.quem]), [['A-01-02-01', 6, 'lucas']], 'a lista (qualquer pedido) registrou a pendente');
  await recusa({ nota: '13', item: 0, codigo: 'A-01-02-02', qtd: 5 }, 409, /^desta nota faltam guardar 4 de CUP — não 5$/);
  x = await guardar(gi, { nota: '13', item: 0, codigo: 'A-01-02-01', qtd: 6, envio: e3 });
  assert.deepStrictEqual([x.st, x.o.repetido, x.o.guardado, x.o.falta, gi.onde('CUP')], [200, true, 6, 4, 'A-01-02-01:6'], 'o ✓ Guardei de novo de quem guardou: o de antes');
  await folga();
  assert.deepStrictEqual(gi.depois.slice(-1).map((o) => [o.sku, o.novaPosicao]), [['CUP', true]], 'a localização no Bling da posição nova foi com a pendente');
  x = await guardar(gi, { nota: '13', item: 0, codigo: 'A-01-02-02', qtd: 4 });
  assert.deepStrictEqual([x.st, x.o.falta, (await gi.nota(13)).completa], [200, 0, true]);
  /* a contagem que não lê: nada (nem a nota) */
  { const arqE = path.join(gi.cache, 'galpao-estoque.json'), bom = fs.readFileSync(arqE, 'utf8');
    fs.writeFileSync(arqE, '{ quebrado');
    try { await recusa({ qtd: 1 }, 500, /^não consegui ler a contagem do galpão — nada foi gravado$/, 'a contagem que não lê'); } finally { fs.writeFileSync(arqE, bom); } }
  /* a trava da aprovação (o admin lançando o produto no Bling): espera, nada muda */
  assert.ok(gi.est.travar('LUM-P'));
  try { x = await guardar(gi, { qtd: 2 }); assert.deepStrictEqual([x.st, x.o.travado, gi.onde('LUM-P'), (await gi.nota(12)).itens[0].guardado], [409, true, 'A-01-01-01:506 A-01-02-01:1536 A-01-02-02:100', 2136]); }
  finally { gi.est.soltar('LUM-P'); }
  /* a nota completa: tudo de todo produto com código guardado (o frete não conta); depois disso, nada mais */
  x = await guardar(gi, { qtd: 936 });
  /* (o galpão é um só — lib/galpao-presenca: a ana da GOOD na A-01-01-02 ocupa ela pra Girassol também) */
  x = await recusa({ item: 1, codigo: 'A-01-01-02', qtd: 84 }, 409, /^A-01-01-02 está com ana/, 'a da outra empresa: o galpão é um só');
  assert.deepStrictEqual(x.o.ocupada, [{ codigo: 'A-01-01-02', quem: 'ana', empresa: 'good' }]);
  x = await guardar(gi, { item: 1, codigo: 'A-01-01-02', qtd: 84, tirar: x.o.ocupada });
  assert.deepStrictEqual([x.st, x.o.falta, JSON.parse(fs.readFileSync(path.join(gi.cache, 'galpao-estoque.json'), 'utf8')).itens['A-01-01-02'].CUP.ean], [200, 0, null], 'o "SEM GTIN" da nota não vira EAN');
  n = await gi.nota(12);
  /* (21/12, A004) a linha sem SKU segura a nota até a ROTA /guardar-dispensar (a sessão, o corpo, a nota, a linha que se guarda) */
  assert.deepStrictEqual([n.completa, n.itens.map((it) => it.guardado), n.sem_identificacao], [false, [3072, 84, 0], 1], 'Codex A004: tudo com SKU guardado, a linha sem SKU segura');
  const dispensa = (corpo, o) => gi.pedir('POST', '/guardar-dispensar', corpo, o);
  assert.deepStrictEqual([(await dispensa({ nota: '12', item: 2 }, { semSessao: true })).st, (await dispensa({ nota: 'x', item: 2 })).st, (await dispensa({ nota: '99', item: 2 })).st,
    (await dispensa({ nota: '12', item: 0 })).st, (await dispensa({}, { ruim: true })).st, (await gi.pedir('GET', '/guardar-dispensar')).st], [401, 400, 404, 409, 400, 404], 'a rota do dispensar: com sessão, o corpo certo, só a linha sem SKU, POST');
  x = await dispensa({ nota: '12', item: 2 }, { quem: 'chefe' });
  assert.deepStrictEqual([x.st, x.o.dispensa.quem, (await go.nota(12)).itens[2].dispensa], [200, 'chefe', null], 'dispensada por quem — e só na empresa que dispensou');
  n = await gi.nota(12);
  assert.deepStrictEqual([n.completa, n.itens.map((it) => it.guardado)], [true, [3072, 84, 0]], 'completa');
  await recusa({ qtd: 1 }, 409, /^já foi tudo guardado de LUM-P desta nota$/);
  /* "NÃO VEM PRO GALPÃO": sai da lista (e não guarda); voltar */
  const fora = (corpo, o) => gi.pedir('POST', '/guardar-fora', corpo, o);
  assert.deepStrictEqual([(await fora({ nota: '13' }, { semSessao: true })).st, (await fora({ nota: 'x' }, { quem: 'chefe' })).st, (await fora({ nota: '99' }, { quem: 'chefe' })).st, (await fora({}, { ruim: true })).st], [401, 400, 404, 400]);
  /* 22/12 — SÓ O ADMIN REMOVE (o dono: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin. Pq nao é pra ele remover. Nf
     devolucao tem q ser guardada"): o estoquista é recusado (a nota fica); ele PEDE — fica anotado quem pediu, vai UM e-mail pro
     admin (sem dado da nota além do número), e o 2º pedido não manda outro */
  x = await fora({ nota: '13' });
  assert.deepStrictEqual([x.st, x.o.ok, x.o.so_admin, (await gi.nota(13)).fora], [403, false, true, null], 'o estoquista não remove: 403 e a nota continua na lista');
  assert.strictEqual((await gi.pedir('GET', '/guardar-notas')).o.admin, false, 'a lista diz que quem pediu não é admin');
  assert.strictEqual((await gi.pedir('GET', '/guardar-notas', undefined, { quem: 'chefe' })).o.admin, true, 'e ao admin, que é');
  const pedirRem = (corpo, o) => gi.pedir('POST', '/guardar-pedir-remocao', corpo, o);
  assert.deepStrictEqual([(await pedirRem({ nota: '13' }, { semSessao: true })).st, (await pedirRem({ nota: 'x' })).st, (await pedirRem({ nota: '99' })).st, avisos.length], [401, 400, 404, 0], 'o pedido recusado não manda e-mail');
  x = await pedirRem({ nota: '13' });
  assert.deepStrictEqual([x.st, x.o.ok, x.o.pedido.quem, x.o.email, avisos.length], [200, true, 'lucas', { ok: true }, 1], 'pediu: anotado e o e-mail foi');
  assert.deepStrictEqual([avisos[0].assunto, /^lucas pediu pra REMOVER a NF 013 do A guardar\./.test(avisos[0].texto), /só o admin remove/.test(avisos[0].texto)], ['WMS Empresa gira — pedido pra remover a NF 013 do A guardar', true, true], 'o e-mail: a empresa, a nota e quem pediu: ' + JSON.stringify(avisos[0]));
  n = await gi.nota(13);
  assert.deepStrictEqual([n.fora, n.pedido_fora.quem, (await go.nota(13)).pedido_fora], [null, 'lucas', null], 'a nota continua na lista, com quem pediu — só nesta empresa');
  x = await pedirRem({ nota: '13' }, { quem: 'adriano' });
  assert.deepStrictEqual([x.st, x.o.repetido, x.o.pedido.quem, x.o.email, avisos.length], [200, true, 'lucas', undefined, 1], 'o 2º pedido: o 1º vale, sem outro e-mail');
  /* só o admin decide: o estoquista não desfaz o pedido; o admin deixa na lista (some o pedido) */
  x = await pedirRem({ nota: '13', desistir: true });
  assert.deepStrictEqual([x.st, x.o.so_admin, (await gi.nota(13)).pedido_fora.quem], [403, true, 'lucas'], 'o estoquista não apaga o pedido');
  x = await pedirRem({ nota: '13', desistir: true }, { quem: 'chefe' });
  assert.deepStrictEqual([x.st, x.o.pedido, (await gi.nota(13)).pedido_fora, (await gi.nota(13)).fora, avisos.length], [200, null, null, null, 1], 'o admin deixou na lista: o pedido some, a nota fica, sem e-mail');
  /* o e-mail que não sai: o pedido fica anotado do mesmo jeito, e a resposta DIZ (nunca "enviado") — sem destino, falhou, lançou */
  avisoResp = { ok: false, via: 'sem_destino', erro: 'falta o e-mail do admin: crie a env X_EMAIL_ADMIN no Render' };
  x = await pedirRem({ nota: '13' });
  assert.deepStrictEqual([x.st, x.o.ok, x.o.email, (await gi.nota(13)).pedido_fora.quem], [200, true, { ok: false, via: 'sem_destino', erro: 'falta o e-mail do admin: crie a env X_EMAIL_ADMIN no Render' }, 'lucas'], 'sem o e-mail do admin: dito, e o pedido anotado');
  await pedirRem({ nota: '13', desistir: true }, { quem: 'chefe' });
  avisoResp = new Error('smtp usuario:senha');
  x = await pedirRem({ nota: '13' });
  assert.deepStrictEqual([x.st, x.o.email], [200, { ok: false, via: 'falhou', erro: 'o e-mail pro admin não saiu' }], 'o aviso que lança: dito, sem o texto do erro');
  avisoResp = { ok: true, via: 'enviado' };
  /* o admin remove: o pedido atendido some junto */
  x = await fora({ nota: '13' }, { quem: 'chefe' });
  assert.deepStrictEqual([x.st, x.o.ok, x.o.fora.quem], [200, true, 'chefe']);
  assert.deepStrictEqual((await gi.nota(13)).fora.quem, 'chefe', 'a lista mostra quem tirou');
  assert.strictEqual((await recusa({ nota: '13' }, 409, /^essa nota está como "não vem pro galpão"/)).o.fora, true, '(v122) a tela sabe que a repetição não foi conferida');
  assert.strictEqual((await gi.nota(13)).pedido_fora, null, 'removida pelo admin: o pedido do estoquista some');
  assert.strictEqual((await pedirRem({ nota: '13' })).st, 409, 'pedir a remoção da que já foi removida: não');
  x = await fora({ nota: '13', voltar: true });
  assert.deepStrictEqual([x.st, x.o.fora, (await gi.nota(13)).fora, (await gi.nota(13)).pedido_fora], [200, null, null, null], 'voltou pra lista (qualquer um traz de volta), sem pedido velho');
  /* a OUTRA empresa: a mesma nota (o id é do Bling dela), a contagem e a nota dela — nada do que a Girassol guardou */
  assert.deepStrictEqual([(await go.nota(12)).itens[0].guardado, go.onde('LUM-P')], [0, ''], 'a GOOD não viu nada');
  x = await guardar(go, { codigo: 'A-01-02-01', qtd: 3 });
  assert.deepStrictEqual([x.st, x.o.na_posicao, x.o.bling, go.onde('LUM-P'), gi.onde('LUM-P')], [200, 3, { ok: true, localizacao: 'x' }, 'A-01-02-01:3', 'A-01-01-01:1442 A-01-02-01:1536 A-01-02-02:100'],
    'na contagem da GOOD a posição é nova (a localização no Bling dela) — e a da Girassol não muda');
  assert.deepStrictEqual([(await go.nota(12)).itens[0].guardado, (await gi.nota(12)).itens[0].guardado], [3, 3072]);
  /* ═══ (17/12, passo 6g2b2) O MOTIVO de guardar FORA DA SUGESTÃO: o que não é dos da tela, 400 (nada vai) — conferido DEPOIS da repetição
     (o mesmo envio responde o de antes, com o motivo da 1ª vez); o que é, na linha da entrada no 🕘 Histórico ═══ */
  { const INV = require('../lib/checkout/painel/inventario-galpao');
    const gm = (corpo) => guardar(go, Object.assign({ codigo: 'A-01-02-02', qtd: 2 }, corpo));
    for (const c of [{ motivo: 'cansado' }, { motivo: 1 }, { motivo: '' }, { motivo: 'toString' }, { motivo: ['ocupada'] }]) {
      const r = await gm(c);
      assert.deepStrictEqual([r.st, r.o], [400, { ok: false, erro: 'motivo inválido' }], JSON.stringify(c));
    }
    for (const sug of ['A-01-02-01', ['A-01-02-01', 'A-01-02-02', 'A-01-01-02', 'A-02-01-01'], ['a-01-02-01'], ['A-01-02-01<b>'], [7], [null], {}]) {
      const r = await gm({ motivo: 'ocupada', sugeridas: sug });
      assert.deepStrictEqual([r.st, r.o], [400, { ok: false, erro: 'sugeridas inválidas' }], JSON.stringify(sug));
    }
    assert.deepStrictEqual([go.onde('LUM-P'), (await go.nota(12)).itens[0].guardado], ['A-01-02-01:3', 3], 'o motivo recusado: nada foi');
    const eM = novoEnvio();
    let r = await gm({ envio: eM, motivo: 'ocupada', sugeridas: ['A-01-02-01', 'A-01-01-02'] });
    assert.deepStrictEqual([r.st, r.o.guardado, go.onde('LUM-P')], [200, 2, 'A-01-02-01:3 A-01-02-02:2'], JSON.stringify(r.o));
    let l = go.est.historico({ limite: 1 }).linhas[0];
    assert.deepStrictEqual([l.tipo, l.qtd, l.nota, l.motivo], ['entrada', 2, '012', 'fora da sugestão (A-01-02-01, A-01-01-02): estava ocupada'], 'na linha do 🕘 Histórico');
    assert.ok(INV.historicoHtml([l], { semProduto: true }).includes('<span class="hi-tipo">📥 Entrada 2 un. · NF 012 · fora da sugestão (A-01-02-01, A-01-01-02): estava ocupada</span>'), 'e no 🕘 Histórico da tela');
    /* a repetição (o mesmo envio) — com outro motivo, ou com um que nem vale: o de antes, sem somar; o motivo da 1ª vez fica */
    for (const m of ['outro', 'cansado']) {
      r = await gm({ envio: eM, motivo: m });
      assert.deepStrictEqual([r.st, r.o.repetido, go.est.historico({ limite: 1 }).linhas[0].motivo, go.onde('LUM-P')], [200, true, 'fora da sugestão (A-01-02-01, A-01-01-02): estava ocupada', 'A-01-02-01:3 A-01-02-02:2'], m);
    }
    /* sem as sugeridas (vazia, ou faltando), o "não coube" e o "outro"; sem motivo (null): a linha sem ele */
    r = await gm({ qtd: 1, motivo: 'outro' });
    assert.deepStrictEqual([r.st, go.est.historico({ limite: 1 }).linhas[0].motivo], [200, 'fora da sugestão: outro motivo']);
    r = await gm({ qtd: 1, motivo: 'nao_coube', sugeridas: [] });
    assert.deepStrictEqual([r.st, go.est.historico({ limite: 1 }).linhas[0].motivo], [200, 'fora da sugestão: não coube']);
    r = await gm({ qtd: 1, motivo: null, sugeridas: null });
    l = go.est.historico({ limite: 1 }).linhas[0];
    assert.deepStrictEqual([r.st, 'motivo' in l, INV.historicoHtml([l], { semProduto: true }).includes('<span class="hi-tipo">📥 Entrada 1 un. · NF 012</span>')], [200, false, true], 'sem motivo: a linha de sempre');
    assert.deepStrictEqual([go.onde('LUM-P'), (await go.nota(12)).itens[0].guardado], ['A-01-02-01:3 A-01-02-02:5', 8]); }

  /* ═══ B2 — (13/12, revisão do Codex de 13/12, 2.1) A DEVOLUÇÃO QUE VOLTOU COM DEFEITO vai pra área de defeito. A área de defeito
     recusava TODA nota, e a peça devolvida com defeito só tinha a posição boa pra entrar — de onde a separação tira pra vender.
     O caso do parecer, nas duas empresas do galpão: a devolução de 3 peças do mesmo produto, 2 boas e 1 com defeito → dois
     destinos, e a lista de separação só acha as 2 boas ═══ */
  assert.deepStrictEqual(['2202', '1202', '1201', '2203', '1204', '1410', '2411', '2.202', ' 1202 '].map(GEntr.ehDevolucao).concat(['3101', '1102', '2102', '1949', '5202', '6202', '1205', '1412', '202', '12021', '', 'x', null, undefined].map(GEntr.ehDevolucao)),
    Array(9).fill(true).concat(Array(14).fill(false)), 'o item de devolução de venda pelo CFOP dele (o 5202/6202 é saída, não entrada; sem o CFOP, não é)');
  { const detDev = {
      21: NOTA(21, [{ codigo: 'DEV-A', descricao: 'Abajur', unidade: 'PC', quantidade: 3, cfop: '2202', gtin: '7890000000017' }]),
      22: NOTA(22, [{ codigo: 'IMP-B', descricao: 'Importado', unidade: 'PC', quantidade: 5, cfop: '3101', gtin: null }, { codigo: 'DEV-B', descricao: 'Devolvido', unidade: 'PC', quantidade: 2, cfop: '1202', gtin: null }]) };
    const GSep = require('../lib/galpao-separacao');
    for (const id of ['girad', 'goodd']) {
      const dv = await empresa(id, blingDe([21, 22], detDev));
      const gd = (corpo) => dv.pedir('POST', '/guardar-posicao', Object.assign({ nota: '21', item: 0, codigo: 'K-09-01-01', qtd: 1, envio: novoEnvio() }, corpo));
      /* a lista: o item de devolução vem marcado (o da nota mista também — o tipo dela é o do que vale mais; o importado, não) */
      let n21 = await dv.nota(21);
      const n22 = await dv.nota(22);
      assert.deepStrictEqual([n21.tipo, n21.itens.map((it) => it.devolucao), n22.tipo, n22.itens.map((it) => [it.codigo, it.devolucao, 'devolucao' in it])],
        ['devolucao', [true], 'importacao', [['IMP-B', undefined, false], ['DEV-B', true, true]]], id + ': a devolução pelo CFOP do item');
      /* a área de defeito SEM a confirmação: recusa (a tela pergunta ao bipar a posição) — e a confirmação é `true`, nada parecido */
      for (const d of [undefined, false, 'true', 1, 'sim']) {
        const r = await gd(d === undefined ? {} : { defeito: d });
        assert.deepStrictEqual([r.st, r.o], [409, { ok: false, defeito: true, erro: 'K-09-01-01 é área de defeito — só entra aqui a peça da devolução que voltou com defeito: bipe a posição de novo e confirme (nada foi guardado)' }], id + ' sem confirmar: ' + JSON.stringify(d));
      }
      /* disse "com defeito" e a posição é boa: recusa — a peça com defeito não entra no estoque bom */
      x = await gd({ codigo: 'A-01-01-01', defeito: true });
      assert.deepStrictEqual([x.st, x.o], [409, { ok: false, erro: 'A-01-01-01 não é área de defeito — a peça que voltou com defeito não entra no estoque bom: bipe uma posição da área de defeito (nada foi guardado)' }]);
      assert.deepStrictEqual([dv.onde('DEV-A'), (await dv.nota(21)).itens[0].guardado, dv.depois.length], ['', 0, 0], id + ': nada foi guardado até aqui');
      /* a com defeito na área de defeito e as duas boas na posição boa: dois destinos, a nota completa */
      const eD = novoEnvio();
      x = await gd({ defeito: true, envio: eD });
      assert.deepStrictEqual([x.st, x.o], [200, { ok: true, endereco: 'K-09-01-01', guardado: 1, falta: 2, na_posicao: 1, bling: { ok: true, localizacao: 'x' } }], JSON.stringify(x.o));
      assert.deepStrictEqual((await dv.nota(21)).itens[0].sem_recibo, [{ envio: eD, endereco: 'K-09-01-01', qtd: 1, defeito: true }], id + ': (R01) o sem recibo da área de defeito vem marcado (a tela manda de novo com a marca)');
      x = await gd({ codigo: 'A-01-01-01', qtd: 2 });
      assert.deepStrictEqual([x.st, x.o.falta, dv.onde('DEV-A')], [200, 0, 'A-01-01-01:2 K-09-01-01:1'], JSON.stringify(x.o));
      n21 = await dv.nota(21);
      assert.deepStrictEqual([n21.completa, n21.itens[0].guardado, n21.itens[0].guardas.map((g) => [g.endereco, g.qtd, g.defeito]), n21.itens[0].onde],
        [true, 3, [['K-09-01-01', 1, true], ['A-01-01-01', 2, undefined]], [{ endereco: 'A-01-01-01', qtd: 2 }]], id + ': o guardado da área de defeito vem marcado; o "onde já está" continua sem ela');
      /* a repetição do guardado da área de defeito (a resposta que se perdeu): o de antes, sem somar */
      x = await gd({ defeito: true, envio: eD });
      assert.deepStrictEqual([x.st, x.o, dv.onde('DEV-A')], [200, { ok: true, repetido: true, guardado: 3, falta: 0, bling: null }, 'A-01-01-01:2 K-09-01-01:1']);
      /* A LISTA DE SEPARAÇÃO (o critério do parecer: "no máximo duas peças entram em uma onda"): o pedido de 3 só acha as 2 boas */
      { const sp = GSep.criar({ arquivo: path.join(dv.cache, 'galpao-separacao.json'), estoque: dv.est, ehDefeito: (c) => defeitos.has(c) });
        const ln = ok(sp.criarLista({ pedidos: [{ id: 900, numero: 'N900', marketplace: 'ml', itens: [{ sku: 'DEV-A', qtd: 3 }] }], quem: 'maria', agora: tr() })).lista.linhas.find((l) => l.sku === 'DEV-A');
        assert.deepStrictEqual([ln.pegar.map((q) => q.endereco + ':' + q.qtd), ln.sem_posicao], [['A-01-01-01:2'], 1], id + ': a separação só tira as 2 boas — a com defeito não vai pra venda'); }
      /* a NOTA MISTA vale item por item: o importado não entra na área de defeito nem com a marca; o de devolução entra */
      x = await gd({ nota: '22', item: 0, defeito: true });
      assert.deepStrictEqual([x.st, x.o], [409, { ok: false, defeito: true, erro: 'K-09-01-01 é área de defeito — o que entra pela nota vai pro estoque bom' }], id + ': o que não é devolução continua recusado');
      x = await gd({ nota: '22', item: 1, defeito: true, qtd: 2 });
      assert.deepStrictEqual([x.st, x.o.guardado, x.o.falta, dv.onde('DEV-B'), dv.onde('IMP-B')], [200, 2, 0, 'K-09-01-01:2', ''], JSON.stringify(x.o));
      /* sem a planta não se sabe o que é defeito: o guardado vem sem a marca (e o "onde", sem resposta) — nunca no escuro */
      plantaErro = 'planta.json ilegível';
      n21 = await dv.nota(21);
      assert.deepStrictEqual([n21.itens[0].guardas.map((g) => g.defeito), n21.itens[0].onde], [[undefined, undefined], null], id + ': sem a planta');
      plantaErro = null; defeitoQuebra = true;
      try { n21 = await dv.nota(21); } finally { defeitoQuebra = false; }
      assert.deepStrictEqual([n21.itens[0].guardas.map((g) => g.defeito), n21.itens[0].onde], [[undefined, undefined], null], id + ': o ehDefeito que estoura');
    }
  }

  /* Codex #1435: dois pedidos com o MESMO envio ao mesmo tempo (a conferência do peso espera) — a posição soma uma vez só, e a nota também.
     (um produto de nota que ainda tem o que guardar, de uma das duas empresas) */
  { let alvo = null;
    for (const emp of [gi, go]) for (const nid of ['12', '13']) {
      const nt = await emp.nota(nid);
      if (alvo || !nt) continue;
      nt.itens.forEach((it, k) => { if (!alvo && it.codigo && it.quantidade - it.guardado >= 1) alvo = { emp, nid, k, sku: it.codigo }; });
    }
    assert.ok(alvo, 'tem o que guardar');
    const qtdEm = () => (alvo.emp.est.ondeEsta(alvo.sku).locais.find((l) => l.endereco === 'A-01-02-02') || { qtd: 0 }).qtd;
    const qa = qtdEm(), ga = (await alvo.emp.nota(alvo.nid)).itens[alvo.k].guardado, ev = novoEnvio();
    const um = () => guardar(alvo.emp, { nota: alvo.nid, item: alvo.k, qtd: 1, codigo: 'A-01-02-02', envio: ev });
    const [ra, rb] = await Promise.all([um(), um()]);
    assert.deepStrictEqual([ra.st, rb.st, [ra.o.repetido, rb.o.repetido].filter(Boolean).length], [200, 200, 1], JSON.stringify([ra.o, rb.o]));
    assert.deepStrictEqual([qtdEm(), (await alvo.emp.nota(alvo.nid)).itens[alvo.k].guardado], [qa + 1, ga + 1], 'somou uma vez só');
    /* a repetição do que já foi não é conferida (o peso dela já está lá): mesmo com a trava recusando tudo, responde o de antes */
    pesoResp = { passa: false, erro: 'x', kg: 1, limite: 1 };
    const rr = await um();
    assert.deepStrictEqual([rr.st, rr.o.repetido], [200, true], JSON.stringify(rr.o));
    pesoResp = null;
    /* Codex #1435: dois guardar (envios diferentes) ao mesmo tempo na mesma posição, cada um cabendo sozinho e os dois juntos não:
       um de cada vez (a fila da unidade) — o 2º vê o 1º e é recusado */
    const ja = qtdEm();
    pesoConta = ja + 1;
    const um2 = () => guardar(alvo.emp, { nota: alvo.nid, item: alvo.k, qtd: 1, codigo: 'A-01-02-02', envio: novoEnvio() });
    const [x1, x2] = await Promise.all([um2(), um2()]);
    pesoConta = 0;
    assert.deepStrictEqual([[x1.st, x2.st].sort(), qtdEm()], [[200, 409], ja + 1], JSON.stringify([x1.o, x2.o])); }
  for (const p of ['/guardar-posicao', '/guardar-fora']) assert.strictEqual((await gi.pedir('GET', p)).st, 404, 'GET ' + p + ': não');
  /* ═══ C — a tela ═══ */
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  assert.ok(HTML.includes('function botaoCamera(') && HTML.includes('function somBipe(') && !HTML.includes('{{'), 'a câmera e o som do bipe da separação');
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  function montar(rotas, armazem) {
    const els = {}, timers = [], pedidos = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, placeholder: '', ouv: {}, focos: 0,
      addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute() {}, getAttribute() { return null; }, focus() { this.focos++; }, select() {} });
    let ouvClique = null;
    const fetch = async (u, op) => {
      const c = String(u).slice(marca.PREFIXO.length), corpo = op && op.body ? JSON.parse(op.body) : undefined;   /* (25/12: o `visto` do corpo tem teste próprio — teste-galpao-guardar-conferido.js) */
      if (corpo) { delete corpo.visto; delete corpo.sku; }   /* (31/12: e o `sku` que a tela mostrava — teste-galpao-devolucao-trocada.js) */
      pedidos.push({ c, corpo, metodo: (op && op.method) || 'GET' });
      const f = rotas[c.split('?')[0]];
      if (!f) throw new Error('Failed to fetch');
      const r = await f(corpo, c); const st = r._st || 200;
      return { ok: st < 300, status: st, json: async () => r };
    };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; }, activeElement: null }, fetch, location: { reload() {} }, localStorage: armazem || { removeItem() {} },
      setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; }, console };
    caixa.PesoMedida = { html: () => '', ler() {}, pendente: () => false };   /* (24/12: o peso e a medida que faltam no Bling — scripts/teste-galpao-guardar-peso.js) */
    vm.createContext(caixa);
    vm.runInContext(bloco, caixa);
    /* (22/12) o 📍 Onde guardar agora vem ABERTO sozinho (scripts/teste-galpao-guardar-plano-aberto.js prova). Estes testes seguem
       tocando no botão: aqui a fila do "sozinho" fica ocupada, pra cada pedido contado ser o do toque */
    vm.runInContext('abrindoPlanos = true', caixa);
    const clicar = (dados) => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
    const enter = (id) => el(id).ouv.keydown({ key: 'Enter', preventDefault() {} });
    /* (14/12, R01: o recibo — "a tela recebeu a resposta" — vai à parte; `posts` são os que mudam alguma coisa) */
    return { el, clicar, enter, timers, pedidos, posts: () => pedidos.filter((x) => x.metodo === 'POST' && x.c !== '/guardar-recibo'), recibos: () => pedidos.filter((x) => x.c === '/guardar-recibo').map((x) => x.corpo) };
  }
  const EM = '2026-12-07T14:03:00.000Z';
  const NOTAS = () => [
    { id: '12', numero: '012648', data_emissao: '2026-12-03 20:26:02', tipo: 'importacao', cfops: ['3101'], completa: false, fora: null, sem_identificacao: 1, qtd_desconhecida: 0, itens: [
      { codigo: 'LUM-P', descricao: 'Luminária', quantidade: 3072, unidade: 'PC', guardado: 500, guardas: [{ endereco: 'A-01-01-01', qtd: 500, quem: 'lucas', em: EM }], onde: [] },
      { codigo: 'CUP', descricao: 'Cúpula', quantidade: 84, guardado: 84, guardas: [{ endereco: 'A-01-01-02', qtd: 84, quem: 'ana', em: EM }], onde: [] },
      { codigo: null, descricao: 'Frete', quantidade: 1, guardado: 0, guardas: [], onde: null, pendencia: 'sem_identificacao', dispensa: null }] },
    { id: '13', numero: '012700', data_emissao: '2026-12-02 10:00:00', tipo: 'importacao', cfops: ['3101'], completa: true, fora: null, itens: [{ codigo: 'X', descricao: 'X', quantidade: 2, guardado: 2, guardas: [], onde: [] }] },
    { id: '14', numero: '001213', data_emissao: '2026-12-01 10:00:00', tipo: 'outra', cfops: ['1949'], completa: false, fora: { quem: 'chefe', em: EM }, itens: [{ codigo: 'Y', descricao: 'Y', quantidade: 5, guardado: 0, guardas: [], onde: [] }] }];
  /* (22/12) `admin`: quem abriu a tela é admin — o 🚫 Remover do A guardar é só dele (o estoquista: mais abaixo, 'SÓ O ADMIN REMOVE') */
  const LISTA = () => ({ ok: true, admin: true, notas: NOTAS(), atualizado_em: EM, atualizando: false, leitura: null });
  let resp = {};
  let p = montar({ '/guardar-notas': LISTA, '/localizacao-ver': (c, u) => resp.ver(u), '/guardar-posicao': (c) => resp.pos(c), '/guardar-fora': (c) => resp.fora(c), '/guardar-dispensar': (c) => resp.dispensar(c) });
  await folga();
  let h = p.el('notas').innerHTML;
  assert.ok(h.includes('· 3 produtos · 3.157 peças</div><div class="prog">📥 Guardado <b>584</b> de 3.156 · ⚠️ 1 sem SKU</div></div>'), 'a nota: quanto já foi guardado (dos produtos com SKU) e (A004) a linha que segura');
  assert.ok(h.endsWith('<button type="button" class="secao" data-acao="secao" data-s="g" aria-expanded="false">✅ Guardadas (1) ▾</button><button type="button" class="secao" data-acao="secao" data-s="f" aria-expanded="false">🚫 Removidas do A guardar (1) ▾</button>') &&
    !h.includes('012700') && !h.includes('001213'), 'a guardada e a que não vem: nas seções, fechadas');
  /* (21/12: a nota já vem aberta) */
  h = p.el('notas').innerHTML;
  assert.ok(new RegExp('<div class="gu"><div class="prog">📥 Guardado <b>500</b> de 3\\.072 · faltam <b>2\\.572</b></div><button type="button" class="principal" data-acao="guardar" data-id="12" data-i="0">📥 Guardar</button><ul class="guardas"><li>500 em <b>A-01-01-01</b> · lucas · 07/12, \\d\\d:03</li></ul></div></div>').test(h), 'o produto: o guardado, onde, o 📥 Guardar');
  assert.ok(h.includes('<div class="gu"><div class="prog ok">✅ Tudo guardado</div><ul class="guardas">') && !h.includes('data-i="1"'), 'o produto todo guardado: sem o botão');
  assert.ok(h.includes('<div class="gu"><div class="prog">⚠️ Sem o SKU no Bling — não dá pra guardar por aqui</div><button type="button" data-acao="dispensar" data-id="12" data-i="2">✋ Não vai pro estoque</button></div>') && !h.includes('data-acao="guardar" data-id="12" data-i="2"'), 'o sem SKU: o aviso e (A004) o ✋, nunca o 📥');
  assert.ok(h.includes('<div class="nota-acoes"><button type="button" data-acao="plano" data-id="12" aria-expanded="false">📍 Onde guardar</button><button type="button" data-acao="fora" data-id="12">🚫 Remover do A guardar</button></div>'));
  p.clicar({ acao: 'secao', s: 'g' }); p.clicar({ acao: 'secao', s: 'f' }); /* (21/12: a nota já vem aberta) */
  h = p.el('notas').innerHTML;
  assert.ok(h.includes('aria-expanded="true">✅ Guardadas (1) ▴</button><section class="nf aberta"><div class="nota"><div class="dados"><div class="tit">NF 012700 · <span class="nw">Data 02/12/2026</span></div>') && h.includes('<div class="prog ok">✅ Tudo guardado</div></div><button type="button" data-acao="ver" data-id="13"'), 'as guardadas');
  /* (22/12 — o dono: "faz uma divisão melhor entre os cards de cada devolução, mais forte") cada nota inteira num quadro só (.nf): o
     cabeçalho, os produtos, os botões e o que eles abrem dentro dele — nada de uma nota solto entre dois quadros */
  { const hh = p.el('notas').innerHTML, abre = (hh.match(/<section class="nf( aberta)?">/g) || []).length, fecha = (hh.match(/<\/section>/g) || []).length;
    assert.ok(abre >= 1 && abre === fecha && abre === (hh.match(/<div class="nota">/g) || []).length, 'um quadro por nota, aberto e fechado: ' + abre + ' × ' + fecha);
    const soltos = hh.replace(/<section class="nf( aberta)?">[^]*?<\/section>/g, '');
    assert.ok(!/class="(itens|nota-acoes|plano|nota)"/.test(soltos), 'nada da nota fica fora do quadro dela: ' + soltos.slice(0, 200));
    const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'checkout', 'painel', 'guardar.html'), 'utf8');
    assert.ok(/\.nf\{border:2px solid #40507a;border-left:5px solid var\(--girassol\)/.test(css), 'o quadro com a borda forte e a faixa do lado'); }
  assert.ok(/<div class="prog">🚫 Removida do A guardar · chefe · 07\/12, \d\d:03<\/div><\/div><button type="button" data-acao="ver" data-id="14"/.test(h) && h.includes('<div class="nota-acoes"><button type="button" data-acao="voltar" data-id="14">↩ Voltar pra lista</button></div>') &&
    h.includes('<div class="gu"><div class="prog">📥 Nada guardado ainda</div></div>') && !h.includes('data-id="14" data-i'), 'a que não vem: quem tirou, o voltar, sem o 📥 Guardar');
  /* o 📥 GUARDAR: a etiqueta da posição */
  p.clicar({ acao: 'guardar', id: '12', i: '0' });
  assert.deepStrictEqual([p.el('guardar').hidden, p.el('guSub').innerHTML, p.el('guCampoPos').hidden, p.el('guCampoQtd').hidden, p.el('guOk').hidden, p.el('fGuPos').focos > 0],
    [false, '<b>Luminária</b><br>SKU <b>LUM-P</b> · NF 012648 · faltam guardar <b>2.572</b> de 3.072', false, true, true, true]);
  resp.ver = () => ({ ok: true, endereco: null, codigo: 'Z-99-99-99' });
  p.el('fGuPos').value = 'Z-99-99-99'; p.enter('fGuPos'); await folga();
  assert.deepStrictEqual([p.el('msgGuardar').textContent, p.el('msgGuardar').className, p.el('guCampoQtd').hidden], ['Z-99-99-99 não está cadastrado — confira a etiqueta', 'msg erro', true]);
  resp.ver = () => ({ ok: true, endereco: { codigo: 'K-09-01-01' }, defeito: true, itens: [] });
  p.el('fGuPos').value = 'K-09-01-01'; p.enter('fGuPos'); await folga();
  assert.deepStrictEqual([p.el('msgGuardar').textContent, p.el('guCampoQtd').hidden], ['K-09-01-01 é área de defeito — o que entra pela nota vai pro estoque bom', true]);
  resp.ver = (u) => { assert.strictEqual(u, '/localizacao-ver?codigo=a-01-01-01'); return { ok: true, endereco: { codigo: 'A-01-01-01' }, itens: [{ sku: 'LUM-P', qtd: 9, empresa: 'GOOD' }, { sku: 'lum-p', qtd: 506 }] }; };
  p.el('fGuPos').value = 'a-01-01-01'; p.enter('fGuPos'); await folga();
  assert.deepStrictEqual([p.el('guCampoPos').hidden, p.el('guCampoQtd').hidden, p.el('guOk').hidden, p.el('guPos').innerHTML, p.el('fGuQtd').placeholder, p.el('msgGuardar').textContent],
    [true, false, false, '📍 <span class="nw">A-01-01-01</span> · já tem 506 dele aqui', 'até 2572', ''], 'a posição: quantas dele já tem ali (desta empresa)');
  /* quantas: no máximo o que falta (nada vai); a resposta que não veio: o MESMO envio de novo; outra quantidade, outro envio */
  for (const v of ['', '0', '1,5', 'abc']) { p.el('fGuQtd').value = v; p.enter('fGuQtd'); await folga(); assert.ok(/^digite quantas peças de LUM-P você pôs em A-01-01-01/.test(p.el('msgGuardar').textContent), v); }
  p.el('fGuQtd').value = '2573'; p.enter('fGuQtd'); await folga();
  assert.deepStrictEqual([p.el('msgGuardar').textContent, p.posts().length], ['desta nota faltam guardar 2.572 de LUM-P — não 2.573', 0], 'mais do que falta: nada vai');
  resp.pos = () => { throw new Error('Failed to fetch'); };
  p.el('fGuQtd').value = '100'; p.clicar({ acao: 'gu-ok' }); await folga();
  const env1 = p.posts()[0].corpo.envio;
  assert.deepStrictEqual([p.posts()[0].c, p.posts()[0].corpo, /^gua-[a-z0-9]+-[a-z0-9]+$/.test(env1), p.el('msgGuardar').textContent, p.el('guardar').hidden],
    ['/guardar-posicao', { nota: '12', item: 0, codigo: 'A-01-01-01', qtd: 100, envio: env1 }, true, 'Não deu pra saber se guardou (sem resposta do servidor (a internet caiu?) — tente de novo) — toque em ✓ Guardei de novo (se já guardou, não soma duas vezes)', false]);
  resp.pos = () => ({ _st: 500, ok: false, na_posicao: true, erro: '100 entraram em A-01-01-01, mas a nota não gravou (x) — toque em ✓ Guardei de novo (não soma duas vezes)' });
  p.clicar({ acao: 'gu-ok' }); await folga();
  assert.deepStrictEqual([p.posts()[1].corpo.envio, p.el('msgGuardar').textContent], [env1, '100 entraram em A-01-01-01, mas a nota não gravou (x) — toque em ✓ Guardei de novo (não soma duas vezes)'], 'o mesmo envio; a nota que não gravou diz ela mesma');
  /* a pessoa na posição: pergunta; o "tirar" vai com as mesmas pessoas (e o mesmo envio) */
  const oc = [{ codigo: 'A-01-01-01', quem: 'joao', empresa: 'gira' }];
  resp.pos = (c) => (c.tirar ? { ok: true, endereco: 'A-01-01-01', guardado: 100, falta: 2472, na_posicao: 606, bling: { ok: false, erro: 'o Bling caiu' } } : { _st: 409, ok: false, ocupada: oc, erro: 'A-01-01-01 está com joao — …' });
  p.clicar({ acao: 'gu-ok' }); await folga();
  assert.deepStrictEqual([p.el('guPergunta').hidden, 'tirar' in p.posts()[2].corpo, /^👤 <b>A-01-01-01 está com joao<\/b> agora \(contando no Mapeamento\)\. Guardar aqui muda a contagem dele\.<div class="botoes"><button type="button" class="principal" data-acao="gu-tirar">Tirar ele da posição e guardar<\/button>/.test(p.el('guPergunta').innerHTML), p.el('msgGuardar').textContent], [false, false, true, '']);
  p.clicar({ acao: 'gu-ok' }); await folga();
  assert.deepStrictEqual(['tirar' in p.posts()[3].corpo, p.el('guPergunta').hidden], [false, false], 'o ✓ Guardei de novo (não o botão da pergunta): não tira ninguém — pergunta de novo');
  p.clicar({ acao: 'gu-esperar' });
  assert.deepStrictEqual([p.el('guPergunta').hidden, p.el('msgGuardar').textContent], [true, 'Ok — nada foi guardado. Toque em ✓ Guardei quando a posição estiver livre.']);
  p.clicar({ acao: 'gu-ok' }); await folga();
  const antes = p.pedidos.filter((x) => x.c === '/guardar-notas').length;
  p.clicar({ acao: 'gu-tirar' }); await folga();
  assert.deepStrictEqual([p.posts()[5].corpo, p.el('guardar').hidden, p.el('msgAcao').textContent, p.el('msgAcao').className, p.pedidos.filter((x) => x.c === '/guardar-notas').length],
    [{ nota: '12', item: 0, codigo: 'A-01-01-01', qtd: 100, envio: env1, tirar: oc }, true, '✓ Guardou 100 × LUM-P em A-01-01-01 — desta nota faltam 2.472 — ⚠️ a localização no Bling não subiu agora: o Bling caiu', 'msg alerta', antes + 1],
    'guardou: o quadro fecha, o que falta, o Bling que caiu dito; a lista de novo');
  /* outra vez: outra quantidade é outro envio; o servidor que diz que falta menos (outra pessoa guardou nesse meio); o ↩ Outra posição */
  p.clicar({ acao: 'guardar', id: '12', i: '0' });
  resp.ver = () => ({ ok: true, endereco: { codigo: 'A-01-02-01' }, itens: [] });
  p.el('fGuPos').value = 'A-01-02-01'; p.enter('fGuPos'); await folga();
  assert.strictEqual(p.el('guPos').innerHTML, '📍 <span class="nw">A-01-02-01</span>', 'a posição sem ele');
  resp.pos = () => ({ _st: 409, ok: false, falta: 10, erro: 'desta nota faltam guardar 10 de LUM-P — não 2000' });
  p.el('fGuQtd').value = '2000'; p.enter('fGuQtd'); await folga();
  assert.ok(p.posts()[6].corpo.envio !== env1 && p.el('msgGuardar').textContent === 'desta nota faltam guardar 10 de LUM-P — não 2000');
  p.el('fGuQtd').value = '11'; p.enter('fGuQtd'); await folga();
  assert.deepStrictEqual([p.posts().length, p.el('msgGuardar').textContent], [7, 'desta nota faltam guardar 10 de LUM-P — não 11'], 'o que falta agora (do servidor)');
  p.el('fGuQtd').value = '10'; p.enter('fGuQtd'); await folga();
  assert.ok(p.posts()[7].corpo.qtd === 10 && p.posts()[7].corpo.envio !== p.posts()[6].corpo.envio, 'outra quantidade: outro envio');
  /* com o pedido no ar, o Cancelar espera ele voltar */
  { let soltar; resp.pos = () => new Promise((s) => { soltar = s; });
    p.clicar({ acao: 'gu-ok' }); await folga();
    p.clicar({ acao: 'gu-fechar' });
    assert.strictEqual(p.el('guardar').hidden, false, 'no ar: não fecha');
    /* (23/12, 6g4d — D22) a resposta com `soltas`: a peça solta ficou junto das caixas fechadas — a tela diz */
    soltar({ ok: true, endereco: 'A-01-02-01', guardado: 10, falta: 0, na_posicao: 50, soltas: 10, por_caixa: 20, bling: null }); await folga();
    assert.deepStrictEqual([p.el('guardar').hidden, p.el('msgAcao').textContent], [true, '✓ Guardou 10 × LUM-P em A-01-02-01 — LUM-P desta nota está todo guardado — 🧩 junto das caixas fechadas (10 soltas lá)']); }
  p.clicar({ acao: 'guardar', id: '12', i: '0' });
  p.el('fGuPos').value = 'A-01-02-01'; p.enter('fGuPos'); await folga();
  p.clicar({ acao: 'gu-outra' });
  assert.deepStrictEqual([p.el('guCampoPos').hidden, p.el('guCampoQtd').hidden, p.el('fGuPos').value], [false, true, '']);
  p.clicar({ acao: 'gu-fechar' });
  assert.strictEqual(p.el('guardar').hidden, true);
  p.clicar({ acao: 'guardar', id: '12', i: '1' }); p.clicar({ acao: 'guardar', id: '14', i: '0' }); p.clicar({ acao: 'guardar', id: '12', i: '2' });
  assert.strictEqual(p.el('guardar').hidden, true, 'o todo guardado, o da nota que não vem e o sem SKU não abrem');
  /* 22/12 — SÓ O ADMIN REMOVE, NA TELA (o dono: "só o admin pode tirar. Se estoquista. Tem q ir email pro admin"): o estoquista não
     vê o 🚫 Remover — vê o ✉️ Pedir pro admin remover, com a pergunta que diz o que acontece; pedido feito, a nota mostra quem pediu
     e o botão some; o admin vê o pedido, o 🚫 Remover e o ↩ Deixar na lista */
  {
    let pedido = null, respPedir = () => ({ ok: true, pedido: (pedido = { quem: 'lucas', em: EM }), email: { ok: true } });
    const pedidos = [];
    const lista = (adm) => () => { const l = LISTA(); l.admin = adm; if (pedido) l.notas[0].pedido_fora = pedido; return l; };
    const pe = montar({ '/guardar-notas': lista(false), '/guardar-pedir-remocao': (c) => { pedidos.push(c); return respPedir(c); }, '/guardar-fora': () => { throw new Error('o estoquista não chama o remover'); } });
    await folga();
    let he = pe.el('notas').innerHTML;
    assert.ok(!he.includes('🚫 Remover do A guardar') && he.includes('<button type="button" data-acao="fora" data-id="12">✉️ Pedir pro admin remover</button></div>'), 'o estoquista: sem o 🚫 Remover; com o ✉️ Pedir: ' + he.slice(he.indexOf('nota-acoes'), he.indexOf('nota-acoes') + 400));
    pe.clicar({ acao: 'fora', id: '12' });
    he = pe.el('notas').innerHTML;
    assert.ok(he.includes('<div class="pergunta">Só o admin remove nota do A guardar — a mercadoria tem que ser guardada. Pedir pro admin remover a NF 012648? Vai um e-mail pra ele; a nota continua aqui até ele decidir.<div class="botoes"><button type="button" class="principal" data-acao="fora-pedir" data-id="12">✉️ Pedir pro admin</button><button type="button" data-acao="fora-nao">Voltar</button></div></div>')
      && !he.includes('data-acao="fora-sim"'), 'a pergunta do estoquista: diz que é pedido, sem o botão de remover');
    pe.clicar({ acao: 'fora-sim', id: '12' }); await folga();
    assert.strictEqual(pedidos.length, 0, '(o fora-sim que não está na tela não pede nada por conta)');
    pe.clicar({ acao: 'fora-pedir', id: '12' }); await folga();
    he = pe.el('notas').innerHTML;
    assert.deepStrictEqual([pedidos, pe.el('msgAcao').textContent, pe.el('msgAcao').className], [[{ nota: '12' }], '✉️ Pedido enviado ao admin por e-mail — a NF 012648 continua na lista até ele decidir', 'msg ok']);
    assert.ok(he.includes('<div class="prog">✉️ lucas pediu pra remover · ') && he.includes(' · esperando o admin</div>') && !he.includes('data-acao="fora"') && !he.includes('class="pergunta"'), 'pedido feito: a nota diz quem pediu e o botão some: ' + he.slice(he.indexOf('nota-acoes'), he.indexOf('nota-acoes') + 500));
    /* o e-mail que não saiu: dito em vermelho (nunca "enviado"); o pedido repetido: dito */
    pedido = null; respPedir = () => ({ ok: true, pedido: (pedido = { quem: 'lucas', em: EM }), email: { ok: false, via: 'sem_destino', erro: 'falta o e-mail do admin: crie a env GOOD_EMAIL_ADMIN no Render' } });
    const p2 = montar({ '/guardar-notas': lista(false), '/guardar-pedir-remocao': (c) => respPedir(c) });
    await folga();
    p2.clicar({ acao: 'fora', id: '12' }); p2.clicar({ acao: 'fora-pedir', id: '12' }); await folga();
    assert.deepStrictEqual([p2.el('msgAcao').textContent, p2.el('msgAcao').className], ['⚠️ O pedido da NF 012648 ficou anotado pro admin, mas o e-mail NÃO saiu (falta o e-mail do admin: crie a env GOOD_EMAIL_ADMIN no Render). Avise o admin.', 'msg erro']);
    /* o admin: vê o pedido, remove ou deixa na lista */
    const desist = [];
    const pa = montar({ '/guardar-notas': lista(true), '/guardar-pedir-remocao': (c) => { desist.push(c); pedido = null; return { ok: true, pedido: null }; } });
    await folga();
    let ha = pa.el('notas').innerHTML;
    assert.ok(ha.includes('<button type="button" data-acao="fora" data-id="12">🚫 Remover do A guardar</button><button type="button" data-acao="fora-deixar" data-id="12">↩ Deixar na lista</button><div class="prog">✉️ lucas pediu pra remover · ') && !ha.includes('esperando o admin'),
      'o admin: o pedido, o 🚫 Remover e o ↩ Deixar na lista: ' + ha.slice(ha.indexOf('nota-acoes'), ha.indexOf('nota-acoes') + 600));
    pa.clicar({ acao: 'fora-deixar', id: '12' }); await folga();
    ha = pa.el('notas').innerHTML;
    assert.deepStrictEqual([desist, pa.el('msgAcao').textContent, ha.includes('pediu pra remover'), ha.includes('data-acao="fora-deixar"')], [[{ nota: '12', desistir: true }], '↩ A NF 012648 fica na lista', false, false], 'deixou na lista: o pedido some');
  }
  /* "NÃO VEM PRO GALPÃO": pergunta antes; o voltar */
  p.clicar({ acao: 'fora', id: '12' });
  assert.ok(p.el('notas').innerHTML.includes('<div class="pergunta">Remover a NF 012648 do A guardar? Use quando não tem o que guardar desta nota: ela é só fiscal, ou a mercadoria não ficou neste galpão. Ela vai pra 🚫 Removidas do A guardar, e dá pra trazer de volta.<div class="botoes"><button type="button" class="principal" data-acao="fora-sim" data-id="12">🚫 Remover do A guardar</button><button type="button" data-acao="fora-nao">Voltar</button></div></div>'));
  p.clicar({ acao: 'fora-nao' });
  const nPosts = p.posts().length;
  assert.ok(!p.el('notas').innerHTML.includes('class="pergunta"'), 'cancelou');
  resp.fora = () => ({ _st: 500, ok: false, erro: 'não consegui gravar' });
  p.clicar({ acao: 'fora', id: '12' }); p.clicar({ acao: 'fora-sim', id: '12' }); await folga();
  assert.deepStrictEqual([p.posts().length, p.posts()[nPosts].corpo, p.el('msgAcao').textContent, p.el('msgAcao').className], [nPosts + 1, { nota: '12' }, '⚠️ não consegui gravar', 'msg erro']);
  resp.fora = () => ({ ok: true, fora: { quem: 'lucas', em: EM } });
  p.clicar({ acao: 'fora-sim', id: '12' }); await folga();
  assert.deepStrictEqual([p.el('msgAcao').textContent, p.el('notas').innerHTML.includes('class="pergunta"')], ['🚫 A NF 012648 foi removida do A guardar', false]);
  resp.fora = () => ({ ok: true, fora: null });
  p.clicar({ acao: 'voltar', id: '14' }); await folga();
  assert.deepStrictEqual([p.posts()[nPosts + 2].corpo, p.el('msgAcao').textContent], [{ nota: '14', voltar: true }, '↩ A NF 001213 voltou pra lista']);
  /* (21/12, A004) o ✋ "não vai pro estoque" da linha sem SKU: o POST com a nota e a linha; o erro dito; o voltar; a linha dispensada mostra quem */
  resp.dispensar = () => ({ _st: 500, ok: false, erro: 'não consegui gravar' });
  p.clicar({ acao: 'dispensar', id: '12', i: '2' }); await folga();
  assert.deepStrictEqual([p.posts()[nPosts + 3].c, p.posts()[nPosts + 3].corpo, p.el('msgAcao').textContent], ['/guardar-dispensar', { nota: '12', item: 2 }, '⚠️ não consegui gravar']);
  resp.dispensar = () => ({ ok: true, dispensa: { quem: 'lucas', em: EM } });
  p.clicar({ acao: 'dispensar', id: '12', i: '2' }); await folga();
  assert.strictEqual(p.el('msgAcao').textContent, '✋ A linha da NF 012648 não vai pro estoque');
  p.clicar({ acao: 'dispensar-voltar', id: '12', i: '2' }); await folga();
  assert.deepStrictEqual([p.posts()[nPosts + 5].corpo, p.el('msgAcao').textContent], [{ nota: '12', item: 2, voltar: true }, '↩ A linha voltou a segurar a NF 012648']);
  { const L2 = NOTAS(); L2[0].itens[2].dispensa = { quem: 'lucas', em: EM }; L2[0].sem_identificacao = 0;
    const p2 = montar({ '/guardar-notas': () => ({ ok: true, notas: L2, atualizado_em: EM, atualizando: false, leitura: null }) });
    await folga(); /* (21/12: a nota já vem aberta) */
    const h2 = p2.el('notas').innerHTML;
    assert.ok(/<div class="gu"><div class="prog">✋ Não vai pro estoque · lucas · 07\/12, \d\d:\d\d<\/div><button type="button" data-acao="dispensar-voltar" data-id="12" data-i="2">↩ Voltar<\/button><\/div>/.test(h2) && !h2.includes('sem SKU</div>'), 'a linha dispensada: quem, quando e o voltar; a nota sem o aviso');
    /* a sem quantidade */
    const L3 = NOTAS(); Object.assign(L3[0].itens[2], { codigo: 'Q1', quantidade: null, pendencia: 'qtd_desconhecida' }); Object.assign(L3[0], { sem_identificacao: 0, qtd_desconhecida: 1 });
    const p3 = montar({ '/guardar-notas': () => ({ ok: true, notas: L3, atualizado_em: EM, atualizando: false, leitura: null }) });
    await folga(); const h3a = p3.el('notas').innerHTML; /* (21/12: a nota já vem aberta) */
    assert.ok(h3a.includes('📥 Guardado <b>584</b> de 3.156 · ⚠️ 1 sem quantidade</div>') && p3.el('notas').innerHTML.includes('<div class="prog">⚠️ Sem a quantidade na nota — não dá pra guardar por aqui</div><button type="button" data-acao="dispensar" data-id="12" data-i="2">')
      && p3.el('notas').innerHTML.includes('<div class="qq" title="peças que entraram">?</div>'), 'a linha sem quantidade: dita pelo porquê (e "?", nunca 0)'); }
  /* ═══ (v122) O GUARDADO SEM RESPOSTA NÃO VIRA OUTRO — a revisão de 08/12: 10 guardados, o servidor registra, a resposta se perde,
     fecha, abre de novo e manda os mesmos 10: somava 20 (o quadro novo nascia com outro envio). O servidor de mentira registra
     por envio, como o de verdade (o mesmo envio: "já tinha ido") ═══ */
  { const guardado = {};
    const armazem = { getItem: (k) => (Object.prototype.hasOwnProperty.call(guardado, k) ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: (k) => { delete guardado[k]; } };
    const reg = []; let perder = true, decide = null;
    const rotas = { '/guardar-notas': LISTA, '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'B-02-01-01' }, itens: [] }),
      '/guardar-posicao': (c) => {
        if (decide) return decide(c);
        const ja = reg.find((x) => x.envio === c.envio); if (!ja) reg.push(c);
        if (perder) throw new Error('Failed to fetch');
        return ja ? { ok: true, repetido: true, guardado: c.qtd, falta: 2562 } : { ok: true, endereco: c.codigo, guardado: c.qtd, falta: 2562, na_posicao: c.qtd, bling: null }; } };
    const somaReg = () => reg.reduce((t, x) => t + x.qtd, 0);
    const PK = 'gbkp_guardar_pendente' + marca.PREFIXO + '|', salvo = (k) => (guardado[PK + k] == null ? null : JSON.parse(guardado[PK + k]));   /* (a chave tem a empresa e o produto da nota) */
    let t = montar(rotas, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    t.el('fGuQtd').value = '10'; t.clicar({ acao: 'gu-ok' }); await folga();
    const envA = t.posts()[0].corpo.envio;
    assert.deepStrictEqual([somaReg(), /^Não deu pra saber se guardou/.test(t.el('msgGuardar').textContent), t.el('guOutra').hidden, t.el('fGuQtd').readOnly], [10, true, true, true],
      'sem resposta: o servidor registrou; a quantidade não muda e não há outra posição');
    t.clicar({ acao: 'gu-fechar' });
    assert.strictEqual(t.el('guardar').hidden, true, 'fecha');
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guardar').hidden, t.el('guCampoPos').hidden, t.el('guCampoQtd').hidden, t.el('guOk').hidden, t.el('guOutra').hidden, t.el('fGuQtd').value, t.el('fGuQtd').readOnly, t.el('guPos').innerHTML, t.el('msgGuardar').textContent, t.el('msgGuardar').className],
      [false, true, false, false, true, '10', true, '📍 <span class="nw">B-02-01-01</span>', '⚠️ 10 em B-02-01-01 ficou sem resposta do servidor — toque em ✓ Guardei pra mandar de novo (se já tinha ido, não soma duas vezes)', 'msg alerta'],
      'abrir de novo volta na tentativa sem resposta: a mesma posição e quantidade');
    t.clicar({ acao: 'gu-outra' });
    assert.deepStrictEqual([t.el('guCampoPos').hidden, t.el('guCampoQtd').hidden, /^⚠️ 10 em B-02-01-01 ficou sem resposta/.test(t.el('msgGuardar').textContent)], [true, false, true], 'outra posição: só depois');
    const nPost = t.posts().length;
    t.el('fGuQtd').value = '7'; t.enter('fGuQtd'); await folga();
    assert.deepStrictEqual([t.posts().length, t.el('fGuQtd').value, /^⚠️ 10 em B-02-01-01 ficou sem resposta/.test(t.el('msgGuardar').textContent)], [nPost, '10', true], 'outra quantidade: nada vai, volta a de antes');
    perder = false;
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.posts()[nPost].corpo, somaReg(), t.el('guardar').hidden, t.el('msgAcao').textContent],
      [{ nota: '12', item: 0, codigo: 'B-02-01-01', qtd: 10, envio: envA }, 10, true, '✓ Guardou 10 × LUM-P em B-02-01-01 (já tinha ido — não somou de novo) — desta nota faltam 2.562'],
      'o MESMO envio: o servidor diz que já tinha ido — continua 10, não 20');
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guCampoPos').hidden, t.el('guCampoQtd').hidden, t.el('fGuQtd').value, t.el('fGuQtd').readOnly, t.el('msgGuardar').textContent, salvo('12|0')],
      [false, true, '', false, '', null], 'com a resposta: o próximo é outro guardado (e o navegador esqueceu a tentativa)');
    /* recarregar a tela no meio: a tentativa sem resposta volta (o navegador guardou) */
    perder = true;
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    t.el('fGuQtd').value = '5'; t.clicar({ acao: 'gu-ok' }); await folga();
    const envB = t.posts()[t.posts().length - 1].corpo.envio;
    assert.ok(envB !== envA && somaReg() === 15, 'outro guardado: outro envio, registrado');
    t = montar(rotas, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guCampoQtd').hidden, t.el('fGuQtd').value, t.el('guPos').innerHTML], [false, '5', '📍 <span class="nw">B-02-01-01</span>'], 'recarregou: volta na tentativa');
    perder = false;
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.posts()[0].corpo.envio, somaReg(), /\(já tinha ido — não somou de novo\)/.test(t.el('msgAcao').textContent)], [envB, 15, true], 'recarregou: o mesmo envio, soma uma vez só');
    /* a decisão do servidor (o 409, o 400) solta a tentativa; o 5xx, a nota que não gravou e a sessão que caiu, não */
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    t.el('fGuQtd').value = '3';
    const naoDecide = [
      ['a nota que não gravou', { _st: 500, ok: false, na_posicao: true, erro: '3 entraram em B-02-01-01, mas a nota não gravou (x) — toque em ✓ Guardei de novo (não soma duas vezes)' }],
      ['o 5xx', { _st: 503, ok: false, erro: 'fora do ar' }],
      ['a sessão que caiu', { _st: 401, ok: false, erro: 'sem sessão' }],
      /* o que a rota recusa ANTES de conferir a repetição também não é decisão sobre o envio */
      ['a planta que não lê', { _st: 409, ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida (x)' }],
      ['a nota fora da lista', { _st: 404, ok: false, erro: 'essa nota não está na lista (saiu do Bling?) — atualize a tela' }],
      ['a nota que não vem', { _st: 409, ok: false, fora: true, erro: 'essa nota está como "não vem pro galpão" — volte ela pra lista antes de guardar' }]];
    let envC = null;
    for (const [oque, r] of naoDecide) {
      decide = () => r;
      t.clicar({ acao: 'gu-ok' }); await folga();
      const ult = t.posts()[t.posts().length - 1].corpo;
      envC = envC || ult.envio;
      assert.deepStrictEqual([ult.envio, ult.qtd, t.el('guOutra').hidden, t.el('fGuQtd').readOnly, salvo('12|0')], [envC, 3, true, true, { envio: envC, pos: 'B-02-01-01', qtd: 3 }], oque + ': a tentativa continua (o mesmo envio)');
    }
    decide = () => ({ _st: 409, ok: false, falta: 2, erro: 'desta nota faltam guardar 2 de LUM-P — não 3' });
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.el('guOutra').hidden, t.el('fGuQtd').readOnly, salvo('12|0'), t.el('msgGuardar').textContent],
      [false, false, null, 'desta nota faltam guardar 2 de LUM-P — não 3'], 'o servidor recusou: a tentativa sai, dá pra mudar');
    /* o que o navegador guardou e não é uma tentativa (o código, a posição ou a quantidade fora do formato): não volta */
    for (const ruim of [{ envio: 'x', pos: 'B-02-01-01', qtd: 3 }, { envio: 'gua-aaaaaaaa', pos: '', qtd: 3 }, { envio: 'gua-aaaaaaaa', pos: 'B-02-01-01', qtd: 1.5 }, { envio: 'gua-aaaaaaaa', pos: 'B-02-01-01', qtd: 0 }, null, '{quebrado']) {
      guardado[PK + '12|0'] = ruim === '{quebrado' ? ruim : JSON.stringify(ruim);
      t = montar(rotas, armazem); await folga();
      t.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.deepStrictEqual([t.el('guCampoPos').hidden, t.el('fGuQtd').value], [false, ''], 'não volta: ' + JSON.stringify(ruim));
    }
    guardado[PK + '12|0'] = JSON.stringify({ envio: 'gua-aaaaaaaa', pos: 'B-02-01-01', qtd: 3, outro: 1 });
    t = montar(rotas, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guCampoPos').hidden, t.el('fGuQtd').value], [true, '3'], 'a tentativa no formato: volta');
    delete guardado[PK + '12|0'];
    /* o navegador sem o armazenamento (o que joga erro): na memória, fechar e abrir de novo continua voltando nela */
    decide = null; perder = true;
    t = montar(rotas, { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() {} }); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    t.el('fGuQtd').value = '4'; t.clicar({ acao: 'gu-ok' }); await folga();
    t.clicar({ acao: 'gu-fechar' }); t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guCampoQtd').hidden, t.el('fGuQtd').value], [false, '4'], 'sem o armazenamento: na memória');
    perder = false;
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.ok(/já tinha ido/.test(t.el('msgAcao').textContent), 'repetido');
    /* 14/12 (revisão do Codex de 14/12, R01) O ARMAZENAMENTO CHEIO E A TELA RECARREGADA: a tentativa na memória se perde — e a
       repetição saía com outro envio (a NF fechava com 2 + 1 boas quando só havia 2). O servidor guarda o guardado SEM RECIBO e
       a lista passa a quem guardou: a tela volta nele (o mesmo envio: "já tinha ido"); com a resposta, manda o recibo */
    { const semRec = [], regR = []; let perderR = true, reciboCai = false;
      const cheio = { getItem() { return null; }, setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} };
      const rotasR = { '/guardar-notas': () => { const l = LISTA(); l.notas[0].itens[0].sem_recibo = semRec.map((x) => Object.assign({}, x)); return l; },
        '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'B-02-01-01' }, itens: [] }),
        '/guardar-posicao': (c) => {
          const ja = regR.find((y) => y.envio === c.envio);
          if (!ja) { regR.push(c); semRec.push({ envio: c.envio, endereco: c.codigo, qtd: c.qtd }); }
          if (perderR) throw new Error('Failed to fetch');
          return ja ? { ok: true, repetido: true, guardado: c.qtd, falta: 2571 } : { ok: true, endereco: c.codigo, guardado: c.qtd, falta: 2571, na_posicao: c.qtd, bling: null }; },
        '/guardar-recibo': (c) => { if (reciboCai) throw new Error('Failed to fetch'); const k = semRec.findIndex((y) => y.envio === c.envio); if (k >= 0) semRec.splice(k, 1); return { ok: true, achou: k >= 0 }; } };
      const somaR = () => regR.reduce((s2, y) => s2 + y.qtd, 0);
      let r1 = montar(rotasR, cheio); await folga();
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      r1.el('fGuPos').value = 'B-02-01-01'; r1.enter('fGuPos'); await folga();
      r1.el('fGuQtd').value = '1'; r1.clicar({ acao: 'gu-ok' }); await folga();
      const envX = r1.posts()[0].corpo.envio;
      assert.deepStrictEqual([somaR(), semRec.length, /^Não deu pra saber se guardou/.test(r1.el('msgGuardar').textContent)], [1, 1, true], 'o servidor registrou; a resposta se perdeu; o armazenamento cheio');
      r1 = montar(rotasR, cheio); await folga();   /* (recarregou: a memória da aba se foi) */
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.deepStrictEqual([r1.el('guCampoPos').hidden, r1.el('fGuQtd').value, r1.el('fGuQtd').readOnly, r1.el('guOutra').hidden, r1.el('guPos').innerHTML, r1.el('msgGuardar').textContent],
        [true, '1', true, true, '📍 <span class="nw">B-02-01-01</span>', '⚠️ 1 em B-02-01-01 ficou sem resposta do servidor — toque em ✓ Guardei pra mandar de novo (se já tinha ido, não soma duas vezes)'],
        'recarregada, com o armazenamento cheio: a tela volta na tentativa que o SERVIDOR guardou');
      r1.el('fGuQtd').value = '2'; r1.enter('fGuQtd'); await folga();
      assert.deepStrictEqual([r1.posts().length, r1.el('fGuQtd').value], [0, '1'], 'outra quantidade: nada vai, volta a de antes');
      perderR = false;
      r1.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([r1.posts()[0].corpo, somaR(), /\(já tinha ido — não somou de novo\)/.test(r1.el('msgAcao').textContent), r1.recibos(), semRec],
        [{ nota: '12', item: 0, codigo: 'B-02-01-01', qtd: 1, envio: envX }, 1, true, [{ nota: '12', item: 0, envio: envX }], []], 'o MESMO envio: não somou (1, não 2) — e o recibo foi');
      /* a 2ª guarda DE VERDADE do mesmo produto: outro envio, soma */
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.strictEqual(r1.el('guCampoPos').hidden, false, 'sem nada sem recibo: o quadro começa na etiqueta');
      r1.el('fGuPos').value = 'B-02-01-01'; r1.enter('fGuPos'); await folga();
      reciboCai = true;   /* (e o recibo dela se perde) */
      r1.el('fGuQtd').value = '1'; r1.clicar({ acao: 'gu-ok' }); await folga();
      const envY = r1.posts()[1].corpo.envio;
      assert.deepStrictEqual([envY !== envX, somaR(), r1.recibos().length, semRec.map((y) => y.envio)], [true, 2, 2, [envY]], 'a 2ª guarda: outro envio, somou (1 + 1); o recibo dela não chegou');
      /* nesta tela ela já teve a resposta: não volta (a lista ainda a mostra sem recibo); recarregada, volta — e o mesmo envio não soma */
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.deepStrictEqual([r1.el('guCampoPos').hidden, r1.el('fGuQtd').readOnly], [false, false], 'a resposta chegou nesta tela: não volta nela');
      r1.clicar({ acao: 'gu-fechar' });
      reciboCai = false;
      r1 = montar(rotasR, cheio); await folga();
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.deepStrictEqual([r1.el('fGuQtd').value, r1.el('fGuQtd').readOnly], ['1', true], 'recarregada: o recibo não tinha chegado — volta nela');
      r1.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([r1.posts()[0].corpo.envio, somaR(), semRec], [envY, 2, []], 'mandada de novo: o mesmo envio, não soma; o recibo chega');
      /* a área de defeito: a tentativa do servidor vem com a marca, e o envio de novo vai com ela */
      semRec.push({ envio: 'gua-def-0001', endereco: 'K-09-01-01', qtd: 1, defeito: true });
      r1 = montar(rotasR, cheio); await folga();
      r1.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.ok(r1.el('guPos').innerHTML.includes('⚠️ área de defeito'), 'a marca da área de defeito');
      regR.push({ envio: 'gua-def-0001', qtd: 0 });
      r1.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([r1.posts()[0].corpo.envio, r1.posts()[0].corpo.defeito], ['gua-def-0001', true], 'de novo, com a marca');
      /* o que a lista traz fora do formato não vira tentativa */
      for (const ruim of [{ envio: 'x', endereco: 'B-02-01-01', qtd: 1 }, { envio: 'gua-aaaaaaaa', endereco: '', qtd: 1 }, { envio: 'gua-aaaaaaaa', endereco: 'B-02-01-01', qtd: 1.5 }, { envio: 'gua-aaaaaaaa', endereco: 'B-02-01-01', qtd: 0 }, null]) {
        semRec.length = 0; semRec.push(ruim);
        r1 = montar(rotasR, cheio); await folga();
        r1.clicar({ acao: 'guardar', id: '12', i: '0' });
        assert.deepStrictEqual([r1.el('guCampoPos').hidden, r1.el('fGuQtd').value], [false, ''], 'não vira tentativa: ' + JSON.stringify(ruim));
      }
      semRec.length = 0; }
    /* a tentativa que a lista já conta (faltam menos do que ela): o mesmo envio vai mesmo assim — quem diz é o servidor, não a conta da tela */
    perder = true;
    t = montar(rotas, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    t.el('fGuQtd').value = '2000'; t.clicar({ acao: 'gu-ok' }); await folga();
    const envD = t.posts()[t.posts().length - 1].corpo.envio;
    const LISTA2 = () => { const l = LISTA(); l.notas[0].itens[0].guardado = 3000; return l; };
    t = montar(Object.assign({}, rotas, { '/guardar-notas': LISTA2 }), armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    perder = false;
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.posts().length, t.posts()[0] && t.posts()[0].corpo.envio, /já tinha ido/.test(t.el('msgAcao').textContent)], [1, envD, true], 'faltam 72 na lista e a tentativa era de 2.000: vai igual');
    /* (Codex #1185) DUAS ABAS: a A fica sem resposta num produto; a B, aberta ANTES disso, guarda outro produto — a gravação da B
       não apaga a tentativa da A (antes, um mapa só no navegador, regravado inteiro pela foto que cada aba tinha ao abrir) */
    const LISTA3 = () => { const l = LISTA(); Object.assign(l.notas[0].itens[1], { guardado: 0, guardas: [] }); return l; };
    const rotas3 = Object.assign({}, rotas, { '/guardar-notas': LISTA3 });
    const abaA = montar(rotas3, armazem), abaB = montar(rotas3, armazem); await folga();
    perder = true;
    abaA.clicar({ acao: 'guardar', id: '12', i: '0' });
    abaA.el('fGuPos').value = 'B-02-01-01'; abaA.enter('fGuPos'); await folga();
    abaA.el('fGuQtd').value = '6'; abaA.clicar({ acao: 'gu-ok' }); await folga();
    const envE = abaA.posts()[0].corpo.envio;
    perder = false;
    abaB.clicar({ acao: 'guardar', id: '12', i: '1' });
    abaB.el('fGuPos').value = 'B-02-01-01'; abaB.enter('fGuPos'); await folga();
    abaB.el('fGuQtd').value = '5'; abaB.clicar({ acao: 'gu-ok' }); await folga();
    assert.ok(/^✓ Guardou 5 × CUP/.test(abaB.el('msgAcao').textContent), 'a B guardou o outro produto');
    t = montar(rotas3, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([t.el('guCampoQtd').hidden, t.el('fGuQtd').value, salvo('12|0')], [false, '6', { envio: envE, pos: 'B-02-01-01', qtd: 6 }], 'a tentativa da A continua (a B não apagou)');
    /* e a B, abrindo o produto da A, vê a tentativa dela (lida na hora, não a foto de quando a aba abriu) */
    abaB.clicar({ acao: 'guardar', id: '12', i: '0' });
    abaB.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([abaB.posts()[abaB.posts().length - 1].corpo.envio, salvo('12|0')], [envE, null], 'a B manda a mesma tentativa (o mesmo envio) e ela sai');
    /* (Codex #1185) a B com o quadro do MESMO produto aberto ANTES da A mandar: o ✓ dela não manda outro código — o quadro passa a ser
       a tentativa da A (e espera o ✓ de novo); a mesma coisa com outra quantidade */
    for (const qtdB of ['8', '8x']) {
      const A2 = montar(rotas3, armazem), B2 = montar(rotas3, armazem); await folga();
      for (const aba of [A2, B2]) { aba.clicar({ acao: 'guardar', id: '12', i: '0' }); aba.el('fGuPos').value = 'B-02-01-01'; aba.enter('fGuPos'); await folga(); }
      perder = true;
      A2.el('fGuQtd').value = '8'; A2.clicar({ acao: 'gu-ok' }); await folga();
      const envF = A2.posts()[0].corpo.envio, nB = B2.posts().length;
      B2.el('fGuQtd').value = qtdB === '8x' ? '9' : '8'; B2.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([B2.posts().length, B2.el('fGuQtd').value, B2.el('fGuQtd').readOnly, B2.el('guOutra').hidden, /^⚠️ 8 em B-02-01-01 ficou sem resposta/.test(B2.el('msgGuardar').textContent), salvo('12|0').envio],
        [nB, '8', true, true, true, envF], 'a B: nada foi, o quadro dela é a tentativa da A (' + qtdB + ')');
      perder = false;
      B2.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([B2.posts()[nB].corpo.envio, B2.posts()[nB].corpo.qtd, salvo('12|0')], [envF, 8, null], 'o ✓ de novo: o código da A');
    }
    /* (Codex #1185) o que o armazenamento diz vale: a A fica sem resposta; a B manda de novo e ela sai de lá — a A, fechando e abrindo
       de novo, NÃO ressuscita a tentativa (a memória dela é só pra quando o armazenamento falha) */
    { const A3 = montar(rotas3, armazem), B3 = montar(rotas3, armazem); await folga();
      perder = true;
      A3.clicar({ acao: 'guardar', id: '12', i: '0' }); A3.el('fGuPos').value = 'B-02-01-01'; A3.enter('fGuPos'); await folga();
      A3.el('fGuQtd').value = '4'; A3.clicar({ acao: 'gu-ok' }); await folga();
      perder = false;
      B3.clicar({ acao: 'guardar', id: '12', i: '0' }); B3.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([/já tinha ido/.test(B3.el('msgAcao').textContent), salvo('12|0')], [true, null], 'a B resolveu');
      A3.clicar({ acao: 'gu-fechar' }); A3.clicar({ acao: 'guardar', id: '12', i: '0' });
      assert.deepStrictEqual([A3.el('guCampoPos').hidden, A3.el('fGuQtd').value, A3.el('fGuQtd').readOnly], [false, '', false], 'a A: o próximo é outro guardado'); }
    /* (Codex #1185) a tentativa que chega com o quadro da B AINDA NA ETIQUETA: bipada a posição, o quadro passa a ser a tentativa da A
       (a quantidade dela, travada, e o aviso) — e o ✓ manda o código da A */
    { const A4 = montar(rotas3, armazem), B4 = montar(rotas3, armazem); await folga();
      B4.clicar({ acao: 'guardar', id: '12', i: '0' });
      perder = true;
      A4.clicar({ acao: 'guardar', id: '12', i: '0' }); A4.el('fGuPos').value = 'B-02-01-01'; A4.enter('fGuPos'); await folga();
      A4.el('fGuQtd').value = '7'; A4.clicar({ acao: 'gu-ok' }); await folga();
      const envG = A4.posts()[0].corpo.envio;
      B4.el('fGuPos').value = 'B-02-01-01'; B4.enter('fGuPos'); await folga();
      assert.deepStrictEqual([B4.el('guCampoQtd').hidden, B4.el('fGuQtd').value, B4.el('fGuQtd').readOnly, B4.el('guOutra').hidden, /^⚠️ 7 em B-02-01-01 ficou sem resposta/.test(B4.el('msgGuardar').textContent)],
        [false, '7', true, true, true], 'a B, depois da etiqueta: o quadro é a tentativa da A');
      perder = false;
      B4.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([B4.posts()[0].corpo.envio, B4.posts()[0].corpo.qtd, salvo('12|0')], [envG, 7, null], 'o ✓: o código da A'); }
    /* a resposta ATRASADA de um envio não apaga a tentativa que outra aba começou depois (só a dela mesma) */
    { const A5 = montar(rotas3, armazem), B5 = montar(rotas3, armazem); await folga();
      let soltarA = null;
      decide = (c) => new Promise((ok2) => { soltarA = () => ok2({ ok: true, endereco: c.codigo, guardado: c.qtd, falta: 2000, na_posicao: c.qtd, bling: null }); });
      A5.clicar({ acao: 'guardar', id: '12', i: '0' }); A5.el('fGuPos').value = 'B-02-01-01'; A5.enter('fGuPos'); await folga();
      A5.el('fGuQtd').value = '2'; A5.clicar({ acao: 'gu-ok' }); await folga();   /* (no ar) */
      const envH = A5.posts()[0].corpo.envio;
      decide = null; perder = false;
      B5.clicar({ acao: 'guardar', id: '12', i: '0' }); B5.clicar({ acao: 'gu-ok' }); await folga();   /* (a B manda a da A: ela sai) */
      assert.deepStrictEqual([B5.posts()[0].corpo.envio, salvo('12|0')], [envH, null]);
      perder = true;
      B5.clicar({ acao: 'guardar', id: '12', i: '0' }); B5.el('fGuPos').value = 'B-02-01-01'; B5.enter('fGuPos'); await folga();
      B5.el('fGuQtd').value = '3'; B5.clicar({ acao: 'gu-ok' }); await folga();   /* (outra, sem resposta) */
      const envI = B5.posts()[B5.posts().length - 1].corpo.envio;
      soltarA(); await folga();
      assert.deepStrictEqual([/^✓ Guardou 2/.test(A5.el('msgAcao').textContent), salvo('12|0')], [true, { envio: envI, pos: 'B-02-01-01', qtd: 3 }], 'a resposta atrasada da A não apagou a da B');
      perder = false; B5.clicar({ acao: 'gu-ok' }); await folga(); }
    /* (Codex #1185) sem resposta e depois a PESSOA NA POSIÇÃO (409 ocupada — decidiu: nada foi): o quadro destrava junto com a pergunta */
    t = montar(rotas, armazem); await folga();
    t.clicar({ acao: 'guardar', id: '12', i: '0' });
    t.el('fGuPos').value = 'B-02-01-01'; t.enter('fGuPos'); await folga();
    decide = () => { throw new Error('Failed to fetch'); };
    t.el('fGuQtd').value = '2'; t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.el('fGuQtd').readOnly, t.el('guOutra').hidden], [true, true], 'sem resposta: travado');
    decide = () => ({ _st: 409, ok: false, ocupada: [{ codigo: 'B-02-01-01', quem: 'joao', empresa: 'gira' }], erro: 'B-02-01-01 está com joao — …' });
    t.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([t.el('guPergunta').hidden, t.el('fGuQtd').readOnly, t.el('guOutra').hidden, salvo('12|0')], [false, false, false, null], 'a pessoa na posição: a pergunta, e o quadro destravado');
    t.clicar({ acao: 'gu-esperar' });
    assert.deepStrictEqual([t.el('fGuQtd').readOnly, t.el('guOutra').hidden], [false, false], 'o Esperar: continua destravado (dá pra escolher outra posição)');
    decide = null;
  }
  /* ═══ (13/12 — revisão do Codex de 13/12, 2.1) A DEVOLUÇÃO QUE VOLTOU COM DEFEITO, na tela: no produto de devolução a área de
     defeito PERGUNTA; com o Sim a marca vai no envio (e na tentativa sem resposta, que volta igual); o Não volta ao bipe; a
     lista diz "(defeito)" no que foi pra lá. O que não é devolução continua recusado, sem pergunta ═══ */
  { const guardado = {};
    const armazem = { getItem: (k) => (Object.prototype.hasOwnProperty.call(guardado, k) ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: (k) => { delete guardado[k]; } };
    const PK = 'gbkp_guardar_pendente' + marca.PREFIXO + '|', salvo = (k) => (guardado[PK + k] == null ? null : JSON.parse(guardado[PK + k]));
    const NOTAS_D = () => [{ id: '15', numero: '000915', data_emissao: '2026-12-12 09:00:00', tipo: 'devolucao', cfops: ['2202'], completa: false, fora: null, itens: [
      { codigo: 'DEV-A', descricao: 'Abajur', quantidade: 3, unidade: 'PC', cfop: '2202', devolucao: true, guardado: 0, guardas: [], onde: [] },
      { codigo: 'DEV-G', descricao: 'Guardado', quantidade: 3, cfop: '2202', devolucao: true, guardado: 3, guardas: [{ endereco: 'K-09-01-01', qtd: 1, quem: 'lucas', em: EM, defeito: true }, { endereco: 'A-01-01-01', qtd: 2, quem: 'lucas', em: EM }], onde: [] }] }].concat(NOTAS());
    const DEF = () => ({ ok: true, endereco: { codigo: 'K-09-01-01' }, defeito: true, itens: [{ sku: 'DEV-A', qtd: 9, empresa: 'GOOD' }, { sku: 'dev-a', qtd: 1 }] });
    const BOA = () => ({ ok: true, endereco: { codigo: 'A-01-01-01' }, itens: [] });
    let ver = null, pos = null;
    const d = montar({ '/guardar-notas': () => ({ ok: true, notas: NOTAS_D(), atualizado_em: EM, atualizando: false, leitura: null }), '/localizacao-ver': () => ver(), '/guardar-posicao': (c) => pos(c) }, armazem);
    const bipar = async (cod, r) => { ver = r; d.el('fGuPos').value = cod; d.enter('fGuPos'); await folga(); };
    await folga();
    /* a lista: o que foi pra área de defeito diz "(defeito)"; o outro, não */
    /* (21/12: a nota já vem aberta) */
    assert.ok(/<li>1 em <b>K-09-01-01<\/b> \(defeito\) · lucas · 07\/12, \d\d:03<\/li><li>2 em <b>A-01-01-01<\/b> · lucas · 07\/12, \d\d:03<\/li>/.test(d.el('notas').innerHTML), d.el('notas').innerHTML);
    /* o produto de devolução: a dica; a área de defeito PERGUNTA (nada vai, a quantidade não aparece) */
    d.clicar({ acao: 'guardar', id: '15', i: '0' });
    assert.strictEqual(d.el('guDica').hidden, false, 'a dica da devolução');
    await bipar('K-09-01-01', DEF);
    assert.deepStrictEqual([d.el('guSug').hidden, /💡 Sem sugestão agora/.test(d.el('guSug').innerHTML)], [true, true], '(6g2b2) com a pergunta aberta, a sugestão (aqui, a que não veio) sai');
    assert.deepStrictEqual([d.el('guPergunta').hidden, d.el('guPergunta').innerHTML, d.el('guCampoPos').hidden, d.el('guCampoQtd').hidden, d.el('msgGuardar').textContent, d.posts().length],
      [false, '⚠️ <b>K-09-01-01 é área de defeito</b> — o que fica aqui não vai pra venda. Esta peça voltou com defeito?<div class="botoes"><button type="button" class="principal" data-acao="gu-defeito-sim">Sim, com defeito</button><button type="button" data-acao="gu-defeito-nao">Não</button></div>', false, true, '', 0], 'a pergunta');
    /* o Não: volta ao bipe (o campo limpo, com o foco) — e o Sim de uma pergunta que já saiu não vale */
    const focos = d.el('fGuPos').focos;
    d.clicar({ acao: 'gu-defeito-nao' });
    assert.deepStrictEqual([d.el('guPergunta').hidden, d.el('fGuPos').value, d.el('fGuPos').focos, d.el('guCampoPos').hidden, d.el('guCampoQtd').hidden, d.el('guSug').hidden], [true, '', focos + 1, false, true, false], 'o Não (a sugestão volta)');
    d.clicar({ acao: 'gu-defeito-sim' });
    assert.strictEqual(d.el('guCampoQtd').hidden, true, 'a pergunta já saiu: o Sim não vale');
    /* outro bipe com a pergunta aberta (uma etiqueta que não existe): a pergunta sai — e o Sim dela não vale mais */
    await bipar('K-09-01-01', DEF);
    assert.strictEqual(d.el('guPergunta').hidden, false);
    await bipar('Z-99-99-99', () => ({ ok: true, endereco: null, codigo: 'Z-99-99-99' }));
    assert.deepStrictEqual([d.el('guPergunta').hidden, d.el('msgGuardar').textContent], [true, 'Z-99-99-99 não está cadastrado — confira a etiqueta']);
    d.clicar({ acao: 'gu-defeito-sim' });
    assert.strictEqual(d.el('guCampoQtd').hidden, true, 'o bipe novo desfez a pergunta');
    /* a quantidade digitada numa posição boa não sobra pro Sim: a boa → a quantidade → ↩ Outra posição → a área de defeito → Sim */
    await bipar('A-01-01-01', BOA);
    assert.strictEqual(d.el('guPos').innerHTML, '📍 <span class="nw">A-01-01-01</span>');
    d.el('fGuQtd').value = '2';
    d.clicar({ acao: 'gu-outra' });
    await bipar('K-09-01-01', DEF);
    d.clicar({ acao: 'gu-defeito-sim' });
    assert.deepStrictEqual([d.el('guPergunta').hidden, d.el('guCampoPos').hidden, d.el('guCampoQtd').hidden, d.el('guOk').hidden, d.el('guPos').innerHTML, d.el('fGuQtd').value],
      [true, true, false, false, '📍 <span class="nw">K-09-01-01</span> · ⚠️ área de defeito · já tem 1 dele aqui', ''], 'o Sim: a quantidade, e a posição dizendo que é área de defeito');
    /* o envio leva a marca — e a tentativa guardada ANTES de ir também: sem resposta, fechar e abrir de novo volta nela, com a marca */
    pos = () => { throw new Error('Failed to fetch'); };
    d.el('fGuQtd').value = '1'; d.clicar({ acao: 'gu-ok' }); await folga();
    const envD = d.posts()[0].corpo.envio;
    assert.deepStrictEqual([d.posts()[0].corpo, salvo('15|0')], [{ nota: '15', item: 0, codigo: 'K-09-01-01', qtd: 1, envio: envD, defeito: true }, { envio: envD, pos: 'K-09-01-01', qtd: 1, defeito: true }], 'a marca no envio e na tentativa guardada');
    d.clicar({ acao: 'gu-fechar' });
    d.clicar({ acao: 'guardar', id: '15', i: '0' });
    assert.deepStrictEqual([d.el('guCampoQtd').hidden, d.el('guPos').innerHTML, d.el('fGuQtd').value], [false, '📍 <span class="nw">K-09-01-01</span> · ⚠️ área de defeito', '1'], 'abriu de novo: a tentativa, com a marca');
    pos = () => ({ ok: true, repetido: true, guardado: 1, falta: 2, bling: null });
    d.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([d.posts()[1].corpo, d.el('msgAcao').textContent, salvo('15|0')],
      [{ nota: '15', item: 0, codigo: 'K-09-01-01', qtd: 1, envio: envD, defeito: true }, '✓ Guardou 1 × DEV-A em K-09-01-01 (área de defeito) (já tinha ido — não somou de novo) — desta nota faltam 2', null], 'o MESMO envio, com a marca; a mensagem diz que foi pra área de defeito');
    /* depois do Sim, ↩ Outra posição e uma posição boa: o envio vai SEM a marca (a peça boa não é dita "com defeito") */
    d.clicar({ acao: 'guardar', id: '15', i: '0' });
    await bipar('K-09-01-01', DEF);
    d.clicar({ acao: 'gu-defeito-sim' });
    d.clicar({ acao: 'gu-outra' });
    await bipar('A-01-01-01', BOA);
    assert.strictEqual(d.el('guPos').innerHTML, '📍 <span class="nw">A-01-01-01</span>');
    pos = () => ({ ok: true, endereco: 'A-01-01-01', guardado: 2, falta: 0, na_posicao: 2, bling: null });
    d.el('fGuQtd').value = '2'; d.clicar({ acao: 'gu-ok' }); await folga();
    assert.deepStrictEqual([d.posts()[2].corpo.codigo, 'defeito' in d.posts()[2].corpo, d.el('msgAcao').textContent], ['A-01-01-01', false, '✓ Guardou 2 × DEV-A em A-01-01-01 — DEV-A desta nota está todo guardado'], 'a posição boa: sem a marca');
    /* o produto que NÃO é de devolução: sem a dica, e a área de defeito continua recusando — sem pergunta */
    d.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.strictEqual(d.el('guDica').hidden, true);
    await bipar('K-09-01-01', DEF);
    assert.deepStrictEqual([d.el('msgGuardar').textContent, d.el('guPergunta').hidden, d.el('guCampoQtd').hidden], ['K-09-01-01 é área de defeito — o que entra pela nota vai pro estoque bom', true, true]);
    d.clicar({ acao: 'gu-fechar' });
  }
  /* ═══ E — (17/12, passo 6g2b1) 💡 ONDE GUARDAR no quadro do 📥 Guardar: a sugestão do servidor pro que FALTA guardar, pedida ao abrir;
     a casa (quantas, as caixas a abrir), a reserva em caixas fechadas e as soltas, com a sugerida, as alternativas e o porquê; os avisos
     uma vez; só na etiqueta (some na quantidade, volta no ↩ Outra posição); a resposta atrasada não entra no quadro de outro produto nem
     mexe na pergunta aberta; a que não veio é uma linha e o bipe segue. A resposta de mentira é montada pela CONTA DE PRODUÇÃO
     (lib/galpao-guardar-onde): a tela lê os campos que ela escreve ═══ */
  { const W = require('../lib/galpao-guardar-onde');
    const pos = (c, zona, nivel, tipo) => [c, { rua: c[0], andar: Number(c.slice(2, 4)), nivel, tipo: tipo || 'palete', zona }];
    const POS = Object.fromEntries([pos('A-01-01-01', 'ouro', 1), pos('A-01-02-01', 'empilhadeira', 2), pos('A-02-02-01', 'empilhadeira', 2), pos('C-01-05-01', 'escada', 5, 'estante'),
      pos('B-01-01-01', 'ouro', 1), pos('C-01-02-01', 'mao', 2, 'estante')]);
    const EU = { empresa: 'gira', sku: 'LUM-P' };
    const resposta = (casaCap, extra) => {
      const divisao = W.dividir({ chegam: 2572, por_caixa: 100, classe: 'A', casa: { codigo: 'A-01-01-01', tem: 506, alvo: 800, minimo: 300, capacidade: casaCap } });
      const base = { por_caixa: 100, classe: 'A', tem_casa: true, casa: { codigo: 'A-01-01-01', rua: 'A', andar: 1 }, posicoes: POS, ocupacao: {}, casasDeOutros: [], eu: EU, livre: () => 3000 };
      const reserva = divisao.reserva.caixas > 0 ? W.lugares(Object.assign({}, base, { parte: 'reserva', pecas: divisao.reserva.pecas })) : null;
      const solta = divisao.solta.pecas > 0 ? W.lugares(Object.assign({}, base, { parte: 'solta', pecas: divisao.solta.pecas, evitar: reserva ? reserva.sugestoes.map((x) => x.codigo) : [] })) : null;
      return Object.assign({ ok: true, sku: 'LUM-P', qtd: 2572, classe: 'A', por_caixa: 100, kg_caixa: null, avisos: [], casa: { codigo: 'A-01-01-01', zona: 'ouro', ja_esta: true, fixa: false }, divisao, reserva, solta, inventario_terminado: false, embaixo: 'parte' }, extra || {});
    };
    let onde = null;
    const s = montar({ '/guardar-notas': LISTA, '/localizacao-guardar-onde': (c, u) => onde(u), '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-01-02-01' }, itens: [] }) });
    await folga();
    const vezes = () => s.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).map((x) => x.c);
    /* 1. a casa com as caixas a abrir e a reserva com a sugerida, as 2 alternativas e o porquê (a casa de 1.000: 72 soltas + 3 caixas) */
    let soltar = null;
    onde = () => new Promise((ok2) => { soltar = () => ok2(resposta(1000)); });
    s.clicar({ acao: 'guardar', id: '12', i: '0' });
    assert.deepStrictEqual([vezes(), s.el('guSug').hidden, s.el('guSug').innerHTML], [['/localizacao-guardar-onde?sku=LUM-P&qtd=2572'], false, '<div class="sg-tit">💡 Procurando onde guardar…</div>'],
      'pedida ao abrir, pro que FALTA (2.572 de 3.072), com o SKU como o Bling escreve');
    soltar(); await folga();
    assert.strictEqual(s.el('guSug').innerHTML, '<div class="sg-tit">💡 Onde guardar</div>' +
      '<div class="sg-parte">🏠 <b>372</b> pra casa → <span class="sg-pos">📍 A-01-01-01</span><div class="sg-pq">abra 3 caixas lá: as peças ficam soltas na casa</div></div>' +
      '<div class="sg-parte">📦 <b>22 caixas fechadas</b> (2.200 peças) pra reserva → <span class="sg-pos">📍 A-01-02-01</span><div class="sg-pq">🔴 perto da casa (A-01-01-01) · cabe mais 3000</div>' +
      '<div class="sg-alt">ou <b>A-02-02-01</b> · 🔴 perto da casa (A-01-01-01) · cabe mais 3000</div><div class="sg-alt">ou <b>C-01-05-01</b> · 🟠 no alto (reserva) · cabe mais 3000</div></div>', s.el('guSug').innerHTML);
    /* 2. só na etiqueta: bipada a posição, a sugestão sai; o ↩ Outra posição volta com ela (sem pedir de novo) */
    s.el('fGuPos').value = 'A-01-02-01'; s.enter('fGuPos'); await folga();
    assert.deepStrictEqual([s.el('guCampoQtd').hidden, s.el('guSug').hidden], [false, true], 'na quantidade, a sugestão sai');
    s.clicar({ acao: 'gu-outra' });
    assert.deepStrictEqual([s.el('guCampoPos').hidden, s.el('guSug').hidden, /📍 A-01-02-01/.test(s.el('guSug').innerHTML), vezes().length], [false, false, true, 1], 'voltou pra etiqueta: a mesma sugestão');
    s.clicar({ acao: 'gu-fechar' });
    assert.deepStrictEqual([s.el('guSug').hidden, s.el('guSug').innerHTML], [true, ''], 'fechou: a sugestão sai junto');
    /* 3. a casa que não recebe, as soltas (com a posição que não é a da reserva) e os avisos — cada um uma vez; a medida que não leu dita */
    onde = () => resposta(550, { avisos: ['o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão', 'o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão'], medidas_erro: 'as medidas das posições não leram' });
    s.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
    const r550 = resposta(550);
    assert.deepStrictEqual([r550.divisao.casa, r550.divisao.solta, r550.solta.sugestoes.map((x) => x.codigo)], [{ codigo: 'A-01-01-01', pecas: 44, soltas: 44, caixas_abertas: 0 }, { pecas: 28 }, ['B-01-01-01', 'C-01-02-01']], '(a conta: a casa de 550 recebe 44; 28 soltas embaixo)');
    assert.strictEqual(s.el('guSug').innerHTML, '<div class="sg-tit">💡 Onde guardar</div>' +
      '<div class="sg-parte">🏠 <b>44</b> pra casa → <span class="sg-pos">📍 A-01-01-01</span></div>' +
      '<div class="sg-parte">📦 <b>25 caixas fechadas</b> (2.500 peças) pra reserva → <span class="sg-pos">📍 A-01-02-01</span><div class="sg-pq">🔴 perto da casa (A-01-01-01) · cabe mais 3000</div>' +
      '<div class="sg-alt">ou <b>A-02-02-01</b> · 🔴 perto da casa (A-01-01-01) · cabe mais 3000</div><div class="sg-alt">ou <b>C-01-05-01</b> · 🟠 no alto (reserva) · cabe mais 3000</div></div>' +
      '<div class="sg-parte">🧩 <b>28 peças soltas</b> → <span class="sg-pos">📍 B-01-01-01</span><div class="sg-pq">🟢 embaixo, onde a separação pega · cabe mais 3000</div><div class="sg-alt">ou <b>C-01-02-01</b> · 🟡 embaixo, onde a separação pega · cabe mais 3000</div></div>' +
      '<div class="sg-av">⚠️ o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão</div><div class="sg-av">⚠️ as medidas das posições não leram: o que cabe em cada posição não se sabe — confira</div>', s.el('guSug').innerHTML);
    s.clicar({ acao: 'gu-fechar' });
    /* a casa que nada recebe (a casa cheia na conta), a parte sem posição sugerida e o aviso dela */
    onde = () => { const r = resposta(506); r.reserva = { sugestoes: [], avisos: ['nenhuma posição livre onde caiba uma caixa'] }; return r; };
    s.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
    assert.strictEqual(s.el('guSug').innerHTML, '<div class="sg-tit">💡 Onde guardar</div><div class="sg-parte">🏠 Casa <b>A-01-01-01</b>: nada vai pra lá agora</div>' +
      '<div class="sg-parte">📦 <b>25 caixas fechadas</b> (2.500 peças) pra reserva: <b>nenhuma posição sugerida</b></div><div class="sg-parte">🧩 <b>72 peças soltas</b> → <span class="sg-pos">📍 B-01-01-01</span><div class="sg-pq">🟢 embaixo, onde a separação pega · cabe mais 3000</div><div class="sg-alt">ou <b>C-01-02-01</b> · 🟡 embaixo, onde a separação pega · cabe mais 3000</div></div>' +
      '<div class="sg-av">⚠️ nenhuma posição livre onde caiba uma caixa</div>', s.el('guSug').innerHTML);
    s.clicar({ acao: 'gu-fechar' });
    /* 4. a que não veio: uma linha (o que o servidor disse), e o bipe segue */
    onde = () => ({ _st: 502, ok: false, erro: 'sem a resposta da GOOD Import (sem resposta): não dá pra sugerir onde guardar' });
    s.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
    assert.deepStrictEqual([s.el('guSug').hidden, s.el('guSug').innerHTML, s.el('guCampoPos').hidden, s.el('msgGuardar').textContent],
      [false, '<div class="sg-av">💡 Sem sugestão agora (sem a resposta da GOOD Import (sem resposta): não dá pra sugerir onde guardar) — bipe onde você guardar</div>', false, ''], 'a 502: dita, sem mexer na mensagem do quadro');
    s.clicar({ acao: 'gu-fechar' });
    onde = () => { throw new Error('Failed to fetch'); };
    s.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
    assert.strictEqual(s.el('guSug').innerHTML, '<div class="sg-av">💡 Sem sugestão agora (sem resposta do servidor (a internet caiu?) — tente de novo) — bipe onde você guardar</div>', 'sem rede');
    s.el('fGuPos').value = 'A-01-02-01'; s.enter('fGuPos'); await folga();
    assert.strictEqual(s.el('guCampoQtd').hidden, false, 'o bipe segue sem a sugestão');
    s.clicar({ acao: 'gu-fechar' });
    /* a resposta sem nenhuma parte nem aviso não fica em branco */
    onde = () => ({ ok: true, divisao: { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: [] }, reserva: null, solta: null, avisos: [] });
    s.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
    assert.strictEqual(s.el('guSug').innerHTML, '<div class="sg-tit">💡 Sem sugestão pra este produto — bipe onde você guardar</div>');
    s.clicar({ acao: 'gu-fechar' });
    /* 5. a resposta ATRASADA: o quadro fechou e abriu pra outro produto — ela não entra; chegando na quantidade, fica guardada e não aparece;
       chegando com a pergunta da pessoa na posição aberta, a pergunta fica */
    { const LISTA4 = () => { const l = LISTA(); Object.assign(l.notas[0].itens[1], { guardado: 0, guardas: [] }); return l; };
      const sol = [];
      const s2 = montar({ '/guardar-notas': LISTA4, '/localizacao-guardar-onde': () => new Promise((ok2) => sol.push(ok2)), '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-01-02-01' }, itens: [] }),
        '/guardar-posicao': () => ({ _st: 409, ok: false, ocupada: [{ codigo: 'A-01-02-01', quem: 'joao', empresa: 'gira' }], erro: 'A-01-02-01 está com joao — …' }) });
      await folga();
      s2.clicar({ acao: 'guardar', id: '12', i: '0' }); s2.clicar({ acao: 'gu-fechar' });
      s2.clicar({ acao: 'guardar', id: '12', i: '1' });
      assert.deepStrictEqual(s2.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).map((x) => x.c), ['/localizacao-guardar-onde?sku=LUM-P&qtd=2572', '/localizacao-guardar-onde?sku=CUP&qtd=84']);
      sol[0](resposta(1000)); await folga();
      assert.strictEqual(s2.el('guSug').innerHTML, '<div class="sg-tit">💡 Procurando onde guardar…</div>', 'a do produto de antes não entra');
      s2.el('fGuPos').value = 'A-01-02-01'; s2.enter('fGuPos'); await folga();
      s2.el('fGuQtd').value = '5'; s2.clicar({ acao: 'gu-ok' }); await folga();
      assert.strictEqual(s2.el('guPergunta').hidden, false, 'a pergunta da pessoa na posição');
      sol[1](resposta(1000)); await folga();
      assert.deepStrictEqual([s2.el('guPergunta').hidden, s2.el('guSug').hidden, s2.el('guCampoQtd').hidden], [false, true, false], 'chegou na quantidade: a pergunta fica, a sugestão espera a etiqueta');
      s2.clicar({ acao: 'gu-esperar' }); s2.clicar({ acao: 'gu-outra' });
      assert.deepStrictEqual([s2.el('guSug').hidden, /🏠 <b>372<\/b>/.test(s2.el('guSug').innerHTML)], [false, true], 'na etiqueta de novo: a que chegou'); }
    /* 6. a quantidade que não é um número inteiro de peças (kg, metro): nada é pedido, nada aparece */
    { const LISTA5 = () => { const l = LISTA(); Object.assign(l.notas[0].itens[0], { quantidade: 12.5, guardado: 0, guardas: [] }); return l; };
      const s3 = montar({ '/guardar-notas': LISTA5, '/localizacao-guardar-onde': () => { throw new Error('não devia pedir'); } });
      await folga();
      s3.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga();
      assert.deepStrictEqual([s3.el('guardar').hidden, s3.el('guSug').hidden, s3.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).length], [false, true, 0]); }
    /* ═══ 7. (17/12, passo 6g2b2) O MOTIVO DE GUARDAR FORA DA SUGESTÃO: a casa e as sugeridas (alternativas também) seguem direto; outra
       posição pergunta o porquê num toque, e ele vai no envio (e na tentativa sem resposta); no alto, com parte que vai embaixo, a
       confirmação diz "no alto, só caixa fechada"; o ↩ Voltar volta ao bipe; sem a sugestão na tela, nada é perguntado ═══ */
    { const guardado = {};
      const armazem = { getItem: (k) => (Object.prototype.hasOwnProperty.call(guardado, k) ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: (k) => { delete guardado[k]; } };
      const PK = 'gbkp_guardar_pendente' + marca.PREFIXO + '|', salvo = (k) => (guardado[PK + k] == null ? null : JSON.parse(guardado[PK + k]));
      const ALTO = ['A-01-02-01', 'A-02-02-01', 'B-05-03-01', 'C-01-05-01'];
      let resp7 = () => resposta(1000, { alto: ALTO }), pos7 = null;
      const m = montar({ '/guardar-notas': LISTA, '/localizacao-guardar-onde': () => resp7(), '/localizacao-ver': (c, u) => { const cod = decodeURIComponent(u.split('=')[1]).toUpperCase(); return cod === 'Z-99-99-99' ? { ok: true, endereco: null, codigo: cod } : { ok: true, endereco: { codigo: cod }, itens: [] }; },
        '/guardar-posicao': (c) => pos7(c) }, armazem);
      await folga();
      const abrir = async () => { m.clicar({ acao: 'guardar', id: '12', i: '0' }); await folga(); };
      const bipar = async (cod) => { m.el('fGuPos').value = cod; m.enter('fGuPos'); await folga(); };
      const PERG = (cod, sugs) => '📍 <b>' + cod + '</b> não é a sugerida (' + sugs.map((x) => '<b class="nw">' + x + '</b>').join(' · ') + '). Por quê?<div class="botoes"><button type="button" data-acao="gu-motivo" data-m="ocupada">Estava ocupada</button>' +
        '<button type="button" data-acao="gu-motivo" data-m="nao_coube">Não coube</button><button type="button" data-acao="gu-motivo" data-m="outro">Outro</button><button type="button" data-acao="gu-motivo-voltar">↩ Voltar</button></div>';
      /* a casa, a sugerida e as alternativas: direto pra quantidade */
      await abrir();
      for (const cod of ['A-01-01-01', 'A-01-02-01', 'A-02-02-01', 'C-01-05-01']) {
        await bipar(cod);
        assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden, m.el('guPos').innerHTML], [true, false, '📍 <span class="nw">' + cod + '</span>'], cod + ': está na sugestão');
        m.clicar({ acao: 'gu-outra' });
      }
      /* outra posição (no chão): a pergunta, com a 1ª de cada parte; nada vai, a quantidade não aparece */
      await bipar('B-01-01-01');
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guPergunta').innerHTML, m.el('guCampoQtd').hidden, m.el('guCampoPos').hidden, m.posts().length, m.el('guSug').hidden],
        [false, PERG('B-01-01-01', ['A-01-01-01', 'A-01-02-01']), true, false, 0, true], 'fora da sugestão: pergunta (a sugestão sai enquanto ela está aberta — no celular, os botões ficavam embaixo)');
      /* o ↩ Voltar: de volta ao bipe (o campo limpo, com o foco); o toque numa pergunta que já saiu não vale */
      const f0 = m.el('fGuPos').focos;
      m.clicar({ acao: 'gu-motivo-voltar' });
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('fGuPos').value, m.el('fGuPos').focos, m.el('guCampoQtd').hidden, m.el('guSug').hidden], [true, '', f0 + 1, true, false], 'o Voltar');
      m.clicar({ acao: 'gu-motivo', m: 'ocupada' });
      assert.strictEqual(m.el('guCampoQtd').hidden, true, 'a pergunta já saiu: o toque não vale');
      /* outro bipe com a pergunta aberta: ela sai (e a de antes não vale mais) — a etiqueta que não existe: a sugestão volta */
      await bipar('B-01-01-01');
      assert.strictEqual(m.el('guPergunta').hidden, false);
      await bipar('Z-99-99-99');
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guSug').hidden, m.el('msgGuardar').textContent], [true, false, 'Z-99-99-99 não está cadastrado — confira a etiqueta']);
      await bipar('B-01-01-01');
      assert.strictEqual(m.el('guPergunta').hidden, false);
      await bipar('A-01-01-01');
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden, m.el('guPos').innerHTML], [true, false, '📍 <span class="nw">A-01-01-01</span>'], 'o bipe novo (a casa): sem pergunta, sem motivo');
      m.clicar({ acao: 'gu-motivo', m: 'ocupada' });
      assert.strictEqual(m.el('guPos').innerHTML, '📍 <span class="nw">A-01-01-01</span>', 'o toque da pergunta que saiu não muda nada');
      m.clicar({ acao: 'gu-outra' });
      /* o motivo que não é da pergunta não vale */
      await bipar('B-01-01-01');
      m.clicar({ acao: 'gu-motivo', m: 'cansado' });
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden], [false, true], 'motivo fora da lista: nada');
      /* o toque: a quantidade, dizendo o motivo; o envio leva o motivo e as sugeridas — e a tentativa guardada também */
      m.clicar({ acao: 'gu-motivo', m: 'nao_coube' });
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden, m.el('guPos').innerHTML, m.el('fGuQtd').value], [true, false, '📍 <span class="nw">B-01-01-01</span> · fora da sugestão: não coube', '']);
      pos7 = () => { throw new Error('Failed to fetch'); };
      m.el('fGuQtd').value = '12'; m.clicar({ acao: 'gu-ok' }); await folga();
      const envM = m.posts()[0].corpo.envio;
      assert.deepStrictEqual([m.posts()[0].corpo, salvo('12|0')], [{ nota: '12', item: 0, codigo: 'B-01-01-01', qtd: 12, envio: envM, motivo: 'nao_coube', sugeridas: ['A-01-01-01', 'A-01-02-01'] },
        { envio: envM, pos: 'B-01-01-01', qtd: 12, motivo: 'nao_coube', sugeridas: ['A-01-01-01', 'A-01-02-01'] }], 'o motivo no envio e na tentativa guardada');
      /* sem resposta: fechar e abrir de novo volta na tentativa, com o motivo — o mesmo envio vai com ele */
      m.clicar({ acao: 'gu-fechar' }); await abrir();
      assert.deepStrictEqual([m.el('guCampoQtd').hidden, m.el('guPos').innerHTML, m.el('fGuQtd').value, m.el('guPergunta').hidden], [false, '📍 <span class="nw">B-01-01-01</span> · fora da sugestão: não coube', '12', true], 'a tentativa, com o motivo');
      pos7 = (c) => ({ ok: true, repetido: true, guardado: c.qtd, falta: 2560, bling: null });
      m.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([m.posts()[1].corpo, salvo('12|0')], [{ nota: '12', item: 0, codigo: 'B-01-01-01', qtd: 12, envio: envM, motivo: 'nao_coube', sugeridas: ['A-01-01-01', 'A-01-02-01'] }, null], 'o mesmo envio, com o motivo');
      /* a tentativa guardada com um motivo estragado: volta sem ele (o resto da tentativa vale) */
      guardado[PK + '12|0'] = JSON.stringify({ envio: 'gua-motivo-01', pos: 'B-01-01-01', qtd: 3, motivo: 'cansado', sugeridas: ['A-01-01-01'] });
      await abrir();
      assert.deepStrictEqual([m.el('guPos').innerHTML, m.el('fGuQtd').value], ['📍 <span class="nw">B-01-01-01</span>', '3'], 'o motivo estragado não volta');
      pos7 = (c) => ({ ok: true, repetido: true, guardado: c.qtd, falta: 2557, bling: null });
      m.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual(['motivo' in m.posts()[2].corpo, 'sugeridas' in m.posts()[2].corpo], [false, false]);
      /* NO ALTO, com parte que vai embaixo (a casa): a confirmação diz por quê; o motivo escolhido segue */
      await abrir();
      await bipar('B-05-03-01');
      assert.strictEqual(m.el('guPergunta').innerHTML, '⚠️ <b>B-05-03-01 é no alto</b> — a peça da casa e a solta vão embaixo, onde a separação pega; no alto, só caixa fechada. A sugerida: <b class="nw">A-01-01-01</b> · <b class="nw">A-01-02-01</b>. Por que aqui?' +
        PERG('', []).slice(PERG('', []).indexOf('<div class="botoes">')), 'no alto');
      m.clicar({ acao: 'gu-motivo', m: 'outro' });
      assert.strictEqual(m.el('guPos').innerHTML, '📍 <span class="nw">B-05-03-01</span> · fora da sugestão: outro motivo');
      /* o ↩ Outra posição tira o motivo: a sugerida, bipada depois, vai sem ele */
      m.clicar({ acao: 'gu-outra' });
      await bipar('A-01-01-01');
      pos7 = (c) => ({ ok: true, endereco: c.codigo, guardado: c.qtd, falta: 2555, na_posicao: c.qtd, bling: null });
      m.el('fGuQtd').value = '2'; m.clicar({ acao: 'gu-ok' }); await folga();
      assert.deepStrictEqual([m.posts()[3].corpo.codigo, 'motivo' in m.posts()[3].corpo, salvo('12|0')], ['A-01-01-01', false, null], 'na sugerida: sem motivo');
      /* só caixas pra reserva (nada vai embaixo — o C): a posição do alto fora da sugestão é só "não é a sugerida" */
      resp7 = () => { const d = W.dividir({ chegam: 2500, por_caixa: 100, classe: 'C', casa: null });
        return { ok: true, divisao: d, reserva: W.lugares({ parte: 'reserva', pecas: d.reserva.pecas, por_caixa: 100, classe: 'C', tem_casa: false, casa: null, posicoes: POS, ocupacao: {}, casasDeOutros: [], eu: EU, livre: () => 3000 }), solta: null, avisos: [], alto: ALTO, embaixo: null }; };
      await abrir();
      await bipar('B-05-03-01');
      assert.strictEqual(m.el('guPergunta').innerHTML, PERG('B-05-03-01', ['C-01-05-01']), 'só reserva: sem o aviso do alto (a 1ª sem casa: a 🟠 escada, o caminho)');
      m.clicar({ acao: 'gu-fechar' });
      /* o A/B sem casa (só caixas): elas também descem — o servidor diz 'tudo', e o alto pede a confirmação dizendo isso */
      resp7 = () => { const d = W.dividir({ chegam: 2500, por_caixa: 100, classe: 'B', casa: null });
        return { ok: true, divisao: d, reserva: W.lugares({ parte: 'reserva', pecas: d.reserva.pecas, por_caixa: 100, classe: 'B', tem_casa: false, casa: null, posicoes: POS, ocupacao: {}, casasDeOutros: [], eu: EU, livre: () => 3000 }), solta: null, avisos: [], alto: ALTO, embaixo: 'tudo' }; };
      await abrir();
      await bipar('B-05-03-01');
      assert.strictEqual(m.el('guPergunta').innerHTML, '⚠️ <b>B-05-03-01 é no alto</b> — este produto vai todo embaixo, onde a separação pega. A sugerida: <b class="nw">A-01-01-01</b>. Por que aqui?' +
        PERG('', []).slice(PERG('', []).indexOf('<div class="botoes">')), 'o A/B sem casa: tudo embaixo');
      m.clicar({ acao: 'gu-fechar' });
      /* o `embaixo` que não é dos dois: sem o aviso do alto (nunca adivinhado) */
      resp7 = () => resposta(1000, { alto: ALTO, embaixo: 'sim' });
      await abrir();
      await bipar('B-05-03-01');
      assert.strictEqual(m.el('guPergunta').innerHTML, PERG('B-05-03-01', ['A-01-01-01', 'A-01-02-01']), 'o embaixo estranho: a pergunta de sempre');
      m.clicar({ acao: 'gu-fechar' });
      /* sem a sugestão na tela (chegando, ou que não veio): nada é perguntado */
      let soltar7 = null;
      resp7 = () => new Promise((ok2) => { soltar7 = ok2; });
      await abrir();
      await bipar('B-01-01-01');
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden], [true, false], 'a sugestão chegando: sem pergunta');
      soltar7(resposta(1000, { alto: ALTO })); await folga();
      m.clicar({ acao: 'gu-fechar' });
      resp7 = () => ({ _st: 502, ok: false, erro: 'sem a resposta da GOOD Import' });
      await abrir();
      await bipar('B-01-01-01');
      assert.deepStrictEqual([m.el('guPergunta').hidden, m.el('guCampoQtd').hidden], [true, false], 'a sugestão que não veio: sem pergunta');
      m.clicar({ acao: 'gu-fechar' }); }
    /* ═══ 8. (17/12, passo 6g3b) 📋 O PLANO DA NOTA: o botão só na nota com o que guardar; o plano pedido produto por produto, com o que
       falta de cada um, e a posição de um não vai pro seguinte (`evitar`); a casa, as caixas em cada posição, as soltas e o que fica sem
       lugar certo; o total; o botão fecha; fechado no meio, o resto não é pedido; o que falha para o plano ali, dito. A resposta de mentira
       é a da rota, montada pela CONTA DE PRODUÇÃO (dividir, lugares, encher) ═══ */
    { let fora8 = null;
      const LISTA8 = () => { const l = LISTA(); Object.assign(l.notas[0].itens[1], { guardado: 0, guardas: [] }); if (fora8) l.notas[0].fora = fora8; return l; };
      let livreDe = () => 1200, quebra = null, segura = null, medErr = null;
      const respPlano = (u) => {
        const q = new URL('http://x' + u).searchParams, sku = q.get('sku'), qtd = Number(q.get('qtd')), evitar = (q.get('evitar') || '').split(',').filter(Boolean);
        assert.strictEqual(q.get('encher'), '1', 'o plano pede o encher');
        if (quebra && quebra(sku)) return { _st: 502, ok: false, erro: 'sem a resposta da GOOD Import' };
        const comCasa = sku === 'LUM-P', pc = 100;
        const divisao = W.dividir({ chegam: qtd, por_caixa: pc, classe: 'A', casa: comCasa ? { codigo: 'A-01-01-01', tem: 506, alvo: 800, minimo: 300, capacidade: 1000 } : null });
        if (!comCasa) { assert.deepStrictEqual(divisao.avisos, [], '(31/12) sem casa ainda: sem aviso'); divisao.avisos.push('um aviso deste produto'); }
        const base = { por_caixa: pc, classe: 'A', tem_casa: comCasa, casa: comCasa ? { codigo: 'A-01-01-01', rua: 'A', andar: 1 } : null, posicoes: POS, ocupacao: {}, casasDeOutros: comCasa ? [] : ['A-01-01-01'],
          eu: { empresa: 'gira', sku }, livre: (c) => (c === 'C-01-05-01' ? null : livreDe(c)) };
        const L = (o) => W.lugares(Object.assign({}, base, o));
        const reserva = divisao.reserva.caixas > 0 ? L({ parte: 'reserva', pecas: divisao.reserva.pecas, evitar }) : null;
        if (reserva) reserva.encher = W.encher(L({ parte: 'reserva', pecas: divisao.reserva.pecas, evitar, quantas: W.QUANTAS_PLANO }).sugestoes, divisao.reserva.pecas, pc);
        const evS = evitar.concat(reserva ? reserva.sugestoes.map((x) => x.codigo).concat(reserva.encher.posicoes.map((x) => x.codigo)) : []);
        const solta = divisao.solta.pecas > 0 ? L({ parte: 'solta', pecas: divisao.solta.pecas, evitar: evS }) : null;
        if (solta) solta.encher = W.encher(L({ parte: 'solta', pecas: divisao.solta.pecas, evitar: evS, quantas: W.QUANTAS_PLANO }).sugestoes, divisao.solta.pecas, null);
        return Object.assign({ ok: true, sku, qtd, divisao, reserva, solta, avisos: ['o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão'], alto: [], embaixo: 'parte' }, medErr ? { medidas_erro: medErr } : {});
      };
      const pl = montar({ '/guardar-notas': LISTA8, '/localizacao-guardar-onde': (c, u) => (segura ? segura(u) : respPlano(u)), '/guardar-fora': () => { fora8 = { quem: 'chefe', em: EM }; return { ok: true, fora: fora8 }; } });
      await folga();
      const planos8 = () => pl.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).map((x) => x.c);
      /* (21/12: a nota já vem aberta) */
      let h = pl.el('notas').innerHTML;
      assert.ok(h.includes('<div class="nota-acoes"><button type="button" data-acao="plano" data-id="12" aria-expanded="false">📍 Onde guardar</button><button type="button" data-acao="fora" data-id="12">🚫 Remover do A guardar</button></div>'), 'o botão, pequeno, ao lado do "não vem"');
      pl.clicar({ acao: 'secao', s: 'g' }); /* (21/12: a nota já vem aberta) */ pl.clicar({ acao: 'secao', s: 'f' }); /* (21/12: a nota já vem aberta) */
      h = pl.el('notas').innerHTML;
      assert.strictEqual((h.match(/data-acao="plano"/g) || []).length, 1, 'a guardada e a que não vem: sem o botão');
      /* o plano: a LUM-P (2.572 que faltam) e a CUP (84); a posição de uma não vai pra outra */
      pl.clicar({ acao: 'plano', id: '12' });
      assert.ok(pl.el('notas').innerHTML.includes('<div class="plano"><div class="pl-tit">📍 Onde guardar os produtos da NF 012648 <span class="sub">· sugestão: nada fica reservado</span></div>'), 'o plano abre');
      await folga();
      assert.deepStrictEqual(planos8(), ['/localizacao-guardar-onde?sku=LUM-P&qtd=2572&encher=1', '/localizacao-guardar-onde?sku=CUP&qtd=84&encher=1&evitar=' + encodeURIComponent('A-01-01-01,A-01-02-01,A-02-02-01')],
        'produto por produto, com o que falta; a CUP evita a casa, as posições da LUM-P');
      h = pl.el('notas').innerHTML;
      const bloco = h.slice(h.indexOf('<div class="plano">'), h.indexOf('</div></div>', h.indexOf('<div class="pl-tot">')) + 12);
      assert.strictEqual(bloco, '<div class="plano"><div class="pl-tit">📍 Onde guardar os produtos da NF 012648 <span class="sub">· sugestão: nada fica reservado</span></div>' +
        '<div class="pl-it"><div><b>Luminária</b> <span class="nw">· SKU LUM-P</span> <span class="nw">· 2.572</span></div><div>🏠 <b>372</b> → <b class="nw">A-01-01-01</b> · abra 3 caixas</div>' +
        '<div>📦 <b>22 caixas fechadas</b> → <b class="nw">A-01-02-01</b> 12 cx · <b class="nw">A-02-02-01</b> 10 cx</div></div>' +
        '<div class="pl-it"><div><b>Cúpula</b> <span class="nw">· SKU CUP</span> <span class="nw">· 84</span></div><div>🧩 <b>84 soltas</b> → <b class="nw">B-01-01-01</b> 84</div><div class="pl-av">⚠️ um aviso deste produto</div></div>' +
        '<div class="pl-tot">Total: 🏠 1 casa · 📦 22 caixas em 2 posições · 🧩 1 posição de soltas</div><div class="pl-av">⚠️ o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão</div></div>', bloco);
      assert.ok(h.includes('data-acao="plano" data-id="12" aria-expanded="true"'), 'o botão aberto');
      /* o botão fecha; abrir de novo monta outro (pede de novo) */
      pl.clicar({ acao: 'plano', id: '12' });
      assert.ok(!pl.el('notas').innerHTML.includes('<div class="plano">'), 'fechou');
      /* o que fica sem lugar certo, dito: as caixas da LUM-P só no alto (3 em cada; a da escada sem medida não entra) e as soltas da CUP
         embaixo (30 em cada) */
      livreDe = (c) => (['B-01-01-01', 'C-01-02-01'].includes(c) ? 30 : 300);
      pl.clicar({ acao: 'plano', id: '12' }); await folga();
      h = pl.el('notas').innerHTML;
      assert.strictEqual(planos8().length, 4, 'abrir de novo pede de novo');
      assert.ok(h.includes('<div>📦 <b>22 caixas fechadas</b> → <b class="nw">A-01-02-01</b> 3 cx · <b class="nw">A-02-02-01</b> 3 cx<div class="pl-av">⚠️ 1.600 peças sem lugar certo (sem medida, ou sem posição livre) — confira</div></div>'), h);
      assert.ok(h.includes('<div>🧩 <b>84 soltas</b> → <b class="nw">B-01-01-01</b> 30 · <b class="nw">C-01-02-01</b> 30<div class="pl-av">⚠️ 24 peças sem lugar certo (sem medida, ou sem posição livre) — confira</div></div>'), h);
      assert.ok(h.includes('<div class="pl-tot">Total: 🏠 1 casa · 📦 6 caixas em 2 posições · 🧩 2 posições de soltas</div>'), 'o total soma o plano');
      assert.strictEqual((h.match(/o giro da GOOD não leu/g) || []).length, 1, 'o aviso geral uma vez só, no fim (os dois produtos o trazem)');
      pl.clicar({ acao: 'plano', id: '12' }); livreDe = () => 1200;
      /* fechado no meio: o resto não é pedido; a resposta que chega depois não entra */
      { let solta1 = null; segura = (u) => new Promise((ok2) => { solta1 = () => ok2(respPlano(u)); });
        const antes = planos8().length;
        pl.clicar({ acao: 'plano', id: '12' }); await folga();
        pl.clicar({ acao: 'plano', id: '12' });
        segura = null; solta1(); await folga();
        assert.deepStrictEqual([planos8().length, pl.el('notas').innerHTML.includes('<div class="plano">')], [antes + 1, false], 'fechado no meio: nada mais'); }
      /* o que falha para o plano ali (o seguinte dependeria do que não veio), dito; sem total */
      quebra = (sku) => sku === 'CUP';
      pl.clicar({ acao: 'plano', id: '12' }); await folga();
      h = pl.el('notas').innerHTML;
      assert.ok(h.includes('<div class="pl-it pl-av">⚠️ O plano parou aqui: sem a resposta da GOOD Import</div><div class="pl-av">⚠️ o giro da GOOD não leu (x): as classes e as casas dela ficam de fora — confira a sugestão</div></div>') &&
        h.includes('· SKU LUM-P') && !h.includes('· SKU CUP') && !h.includes('pl-tot'), 'parou na CUP — e o aviso geral da LUM-P (que está na tela) fica (o Codex, #1387)');
      pl.clicar({ acao: 'plano', id: '12' }); quebra = null;
      /* as medidas que não leram: ditas uma vez, no fim */
      medErr = 'as medidas das posições não leram';
      pl.clicar({ acao: 'plano', id: '12' }); await folga();
      h = pl.el('notas').innerHTML;
      assert.strictEqual((h.match(/<div class="pl-av">⚠️ as medidas das posições não leram: o que cabe em cada posição não se sabe — confira<\/div>/g) || []).length, 1, h);
      pl.clicar({ acao: 'plano', id: '12' }); medErr = null;
      /* a quantidade que não é em peças: sem plano, dita, sem pedido */
      { const LISTA9 = () => { const l = LISTA8(); Object.assign(l.notas[0].itens[1], { quantidade: 8.5 }); return l; };
        const p9 = montar({ '/guardar-notas': LISTA9, '/localizacao-guardar-onde': (c, u) => respPlano(u) });
        await folga();
        /* (21/12: a nota já vem aberta) */ p9.clicar({ acao: 'plano', id: '12' }); await folga();
        assert.deepStrictEqual([p9.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).map((x) => new URL('http://x' + x.c).searchParams.get('sku')),
          p9.el('notas').innerHTML.includes('<div class="pl-it"><div><b>Cúpula</b> <span class="nw">· SKU CUP</span></div><div>sem plano: a quantidade não é em peças</div></div>')], [['LUM-P'], true]); }
      /* (o Codex, #1387) o MESMO produto em duas linhas da nota: um plano só, com as linhas somadas (senão cada linha mediria a casa vazia
         de novo) — o SKU como o Bling escreve, sem diferença de maiúscula */
      { const LISTA10 = () => { const l = LISTA8(); l.notas[0].itens.push({ codigo: 'lum-p', descricao: 'Luminária (2ª linha)', quantidade: 100, guardado: 0, guardas: [], onde: [] }); return l; };
        const p10 = montar({ '/guardar-notas': LISTA10, '/localizacao-guardar-onde': (c, u) => respPlano(u) });
        await folga();
        /* (21/12: a nota já vem aberta) */ p10.clicar({ acao: 'plano', id: '12' }); await folga();
        const ped = p10.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).map((x) => { const q = new URL('http://x' + x.c).searchParams; return q.get('sku') + '×' + q.get('qtd'); });
        assert.deepStrictEqual([ped, p10.el('notas').innerHTML.includes('<b>Luminária</b> <span class="nw">· SKU LUM-P</span> <span class="nw">· 2.672</span> <span class="nw">· 2 linhas da nota</span>')], [['LUM-P×2672', 'CUP×84'], true]); }
      /* passou de 300 posições já planejadas (o limite da rota): o plano para, dito — nunca o erro da rota */
      { const muitas = Array.from({ length: 301 }, (x, i) => ({ codigo: 'Z-' + String(i).padStart(3, '0') + '-01-01', zona: 'empilhadeira', pecas: 1, caixas: 1 }));
        const p11 = montar({ '/guardar-notas': LISTA8, '/localizacao-guardar-onde': (c, u) => { const r = respPlano(u); if (r.reserva) r.reserva.encher = { posicoes: muitas, falta: 0 }; return r; } });
        await folga();
        /* (21/12: a nota já vem aberta) */ p11.clicar({ acao: 'plano', id: '12' }); await folga();
        const h11 = p11.el('notas').innerHTML;
        assert.deepStrictEqual([p11.pedidos.filter((x) => x.c.indexOf('/localizacao-guardar-onde') === 0).length, h11.includes('<div class="pl-it pl-av">⚠️ O plano parou aqui: a nota é grande demais pro plano (mais de 300 posições já planejadas) — guarde cada produto pelo 📥 Guardar dele</div>')],
          [1, true], 'a CUP não é pedida'); }
      /* a nota que saiu da lista do guardar (não vem — ou toda guardada) não mostra o plano velho */
      pl.clicar({ acao: 'plano', id: '12' }); await folga();
      assert.ok(pl.el('notas').innerHTML.includes('<div class="plano">'));
      pl.clicar({ acao: 'fora', id: '12' }); pl.clicar({ acao: 'fora-sim', id: '12' }); await folga();
      h = pl.el('notas').innerHTML;
      assert.ok(h.includes('<div class="nota-acoes"><button type="button" data-acao="voltar" data-id="12">↩ Voltar pra lista</button></div>') && !h.includes('<div class="plano">'), 'a que não vem: sem o plano'); }
  }
  /* tudo guardado ou fora: "nada a guardar"; as seções continuam */
  p = montar({ '/guardar-notas': () => ({ ok: true, notas: NOTAS().slice(1), atualizado_em: EM, atualizando: false, leitura: null }) });
  await folga();
  assert.ok(p.el('notas').innerHTML.startsWith('<div class="vazio">Nada a guardar agora.</div><button type="button" class="secao"'));

  _fim = true;
  console.log('ok — 📥 guardar: a posição com o que tinha mais o que entrou (a foto do Bling nova, o histórico com a nota, fora do desfazer, não é recontagem), a repetição guardada até a nota confirmar, a 📦, o zero que recebe, o que não vai; a rota (a sessão, a nota, o item, a quantidade até o que falta, a posição, a planta, a área de defeito, quem está na posição, a localização no Bling só na posição nova, a repetição, a nota que não gravou, a completa, o não vem pro galpão, a trava, a outra empresa); a tela (o guardado de cada produto e da nota, as seções, o quadro: a etiqueta, quantas até o que falta, a pessoa na posição, o mesmo envio de novo, o Bling que caiu; o não vem pro galpão e o voltar); a devolução que voltou com defeito (o item pelo CFOP dele, a confirmação, os dois destinos da mesma nota, a separação só com as boas, a pergunta da tela e a marca no envio); 💡 onde guardar no quadro (a casa, a reserva e as soltas com a sugerida, as alternativas e o porquê; só na etiqueta; a resposta atrasada; a que não veio)');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
