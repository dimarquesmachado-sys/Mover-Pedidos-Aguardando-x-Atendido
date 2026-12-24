'use strict';
/* scripts/teste-galpao-caixa-nova.js — 🔖 A CAIXA NASCE NO 📍 MAPEAMENTO E A ETIQUETA SAI NO NOTEBOOK (10/12/2026 — WMS v149). O dono: "tem
   q dar um jeito de ser nessa tela aí pra cadastrar a nova caixa e já conseguir imprimir"; "do celular, ele dar um comando, q imprima ali
   na zebra conectada ao notebook dele? ou q fique fácil dele achar num clique só … pq ele estará quase sempre na rua contando". Prova,
   com as peças de produção:
   A. lib/galpao-lpn: porNaFila põe a etiqueta na fila 🖨️ (com o produto, as peças, a medida, a posição e a empresa; a mesma não entra
      duas vezes); o lote de sempre não entra; a fila em ordem; impressas saem (tirarDaFila — os tortos, a que não estava); apagada,
      sai; PEGAR (Codex #1225): a aba pega as livres por uns minutos, outra aba não pega as mesmas, o prazo vencido libera, soltar
      devolve; o `pedido` do gerar (doPedido) e a apagada que o esquece;
   B. a rota /localizacao-caixa-nova, nas duas empresas do galpão: o código nasce e a caixa é guardada (a contagem pelas caixas, a dona)
      e SÓ ENTÃO a etiqueta vai pra fila (Codex #1225: nem durante a pergunta de kit ao Bling); recusada pelo guardar (o sem código, o
      kit, a medida, a posição com outra pessoa) → o número volta (o próximo sai com ele); o mesmo `pedido` de novo (a resposta que se
      perdeu): a caixa que já nasceu, nunca uma segunda (Codex #1225); a posição que não existe nem gera; a vizinha; o admin apaga e
      ela sai da fila;
   C. as rotas do 🏷️ Endereços: a fila (401 sem sessão), pegar, soltar e as impressas; (item 5) a remessa marcada e a dúvida resolvida;
   D. a tela (enderecos.html, o script de verdade): a lista da fila; "Imprimir todas" pega, manda pra Zebra na ordem, no tamanho
      escolhido, e tira da fila; a Zebra que falha solta e deixa na fila; o "Imprimir sozinho" (lembrado no navegador) imprime o que
      chega e, depois de uma falha, espera antes de tentar de novo; DUAS ABAS com o sozinho não imprimem a mesma (Codex #1225).
      (11/12, item 5 — a etiqueta impressa em dobro) a remessa marcada no servidor antes da Zebra (só as marcadas vão; a marcação sem
      resposta volta); o QZ fora (nada foi): voltam na hora; o qz.print que falha (pode ter saído): em dúvida — ninguém manda de novo
      sozinho (nem esta tela, nem outra, nem o sozinho), a tela pergunta e "Saíram" dá a baixa, "Não saíram" devolve pra fila; a
      remessa de outra tela no prazo da pega: ⏳, sem a pergunta. Os números: o recusado volta pro próximo (`reusar`) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-caixa-nova-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const LPN = require('../lib/galpao-lpn');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const RE = require('../lib/checkout/rotas-enderecos');
const P = require('../lib/galpao-planta');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
const ARQ = process.env.GALPAO_LPN_FILE;
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 10, a: 39, p: 29.5 };
const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };

(async () => {
  /* ═══ A — a fila no cadastro dos códigos ═══ */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  assert.deepStrictEqual(LPN.fila(), { ok: true, itens: [] }, 'vazia');
  LPN.gerar({ quantas: 3, quem: 'diego' });
  assert.deepStrictEqual(LPN.fila().itens, [], 'o lote de sempre não entra na fila');
  let g = LPN.gerar({ quantas: 1, quem: 'lucas', pedido: 'cx-envio-1' });
  assert.deepStrictEqual([g.codigos, LPN.fila().itens, LPN.doPedido('cx-envio-1'), LPN.doPedido('cx-outro-9'), LPN.doPedido('x').codigo, LPN.doPedido(null)],
    [['CXM-000004'], [], { ok: true, codigo: 'CXM-000004', codigos: ['CXM-000004'], estagio: 'reservado' }, { ok: true, codigo: null, codigos: [] }, null, { ok: true, codigo: null, codigos: [] }], 'o gerar guarda o envio (doPedido), e a etiqueta ainda não entra na fila');
  assert.deepStrictEqual(LPN.porNaFila({ codigo: 'CXM-000004', sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good', quem: 'lucas', agora: Date.parse('2026-12-10T22:40:00Z') }), { ok: true });
  assert.deepStrictEqual([LPN.porNaFila({ codigo: 'CXM-000004', sku: 'OUTRO' }), LPN.fila().itens.length, LPN.porNaFila({ codigo: 'X' }).ok], [{ ok: true }, 1, false], 'a mesma não entra duas vezes');
  LPN.gerar({ quantas: 1, quem: 'ana' });
  LPN.porNaFila({ codigo: 'CXM-000005', sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol', quem: 'ana', agora: Date.parse('2026-12-10T22:41:00Z') });
  assert.deepStrictEqual(LPN.fila().itens, [
    { codigo: 'CXM-000004', numero: 4, em: '2026-12-10T22:40:00.000Z', por: 'lucas', sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good' },
    { codigo: 'CXM-000005', numero: 5, em: '2026-12-10T22:41:00.000Z', por: 'ana', sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol' }], 'a fila, a mais velha primeiro, com o que a etiqueta é');
  for (const [o, e] of [[{}, 'quais etiquetas? (os códigos CXM-…)'], [{ codigos: ['X', ''] }, 'quais etiquetas? (os códigos CXM-…)'], [{ codigos: 'CXM-000004' }, 'quais etiquetas? (os códigos CXM-…)']])
    assert.deepStrictEqual(LPN.tirarDaFila(o), { ok: false, erro: e }, JSON.stringify(o));
  assert.deepStrictEqual(LPN.tirarDaFila({ codigos: ['CXM-000001'] }), { ok: true, tiradas: 0 }, 'a que não estava: nada');
  assert.deepStrictEqual([LPN.tirarDaFila({ codigos: ['cxm-000004'] }), LPN.fila().itens.map((x) => x.codigo)], [{ ok: true, tiradas: 1 }, ['CXM-000005']], 'impressa: sai');
  assert.deepStrictEqual([LPN.apagar({ codigo: 'CXM-000005' }).ok, LPN.fila().itens], [true, []], 'apagada: sai da fila');
  g = LPN.gerar({ quantas: 1, quem: 'lucas', pedido: 'cx-envio-2' });
  LPN.porNaFila({ codigo: g.codigos[0], sku: 'P9', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
  assert.deepStrictEqual([g.codigos, LPN.fila().itens.map((x) => [x.codigo, x.sku])], [['CXM-000006'], [['CXM-000006', 'P9']]], 'a que foi pra fila, apagada: o número não volta (item 5) — o próximo é outro, e entra na fila');
  /* (Codex #1225) PEGAR pra imprimir: a aba pega as livres; outra aba não pega as mesmas; o prazo vencido libera; soltar devolve */
  { LPN.gerar({ quantas: 1, quem: 'lucas' }); LPN.porNaFila({ codigo: 'CXM-000007', sku: 'P8' });
    const t0 = Date.parse('2026-12-10T23:00:00Z');
    assert.deepStrictEqual([LPN.pegarDaFila({ aba: 'x' }).ok, LPN.pegarDaFila({}).erro], [false, 'qual aba? (o identificador da tela)']);
    const a = LPN.pegarDaFila({ aba: 'aba-um-1', quem: 'ana', agora: t0 });
    assert.deepStrictEqual([a.itens.map((x) => x.codigo), a.itens[0].pego], [['CXM-000006', 'CXM-000007'], { aba: 'aba-um-1', quem: 'ana', ate: new Date(t0 + LPN.PEGA_MS).toISOString() }], 'a 1ª aba pega as duas');
    assert.deepStrictEqual(LPN.pegarDaFila({ aba: 'aba-dois-2', quem: 'bia', agora: t0 + 1000 }).itens, [], 'a 2ª aba não pega as mesmas');
    assert.deepStrictEqual(LPN.pegarDaFila({ aba: 'aba-um-1', quem: 'ana', agora: t0 + 2000 }).itens.length, 2, 'a mesma aba pega de novo (renova o prazo)');
    assert.deepStrictEqual([LPN.soltarDaFila({ codigos: ['CXM-000006'], aba: 'aba-dois-2' }).ok, LPN.pegarDaFila({ aba: 'aba-dois-2', agora: t0 + 3000 }).itens], [true, []], 'soltar as de outra aba: nada');
    assert.deepStrictEqual(LPN.soltarDaFila({ codigos: ['cxm-000006'], aba: 'aba-um-1' }), { ok: true });
    assert.deepStrictEqual(LPN.pegarDaFila({ aba: 'aba-dois-2', quem: 'bia', agora: t0 + 4000 }).itens.map((x) => x.codigo), ['CXM-000006'], 'soltou: a outra aba pega');
    assert.deepStrictEqual(LPN.pegarDaFila({ aba: 'aba-tres-3', agora: t0 + 2000 + LPN.PEGA_MS + 1 }).itens.map((x) => x.codigo), ['CXM-000007'], 'o prazo vencido libera');
    assert.deepStrictEqual([LPN.soltarDaFila({ codigos: [], aba: 'aba-um-1' }).ok, LPN.soltarDaFila({ codigos: ['CXM-000007'] }).ok], [false, false], 'soltar torto');
    LPN.tirarDaFila({ codigos: ['CXM-000007'] }); }
  /* a apagada esquece o envio que a pediu */
  assert.deepStrictEqual([LPN.apagar({ codigo: 'CXM-000004' }).ok, LPN.doPedido('cx-envio-1').codigo], [true, null], 'apagada: o envio não acha mais ela');
  { const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    assert.deepStrictEqual([LPN.fila().ok, LPN.tirarDaFila({ codigos: ['CXM-000006'] }).ok, fs.readFileSync(ARQ, 'utf8')], [false, false, '{ quebrado'], 'ilegível: erro, e não apaga');
    fs.writeFileSync(ARQ, bom);
    const tmpTroca = ARQ + '.tmp-' + process.pid; fs.mkdirSync(tmpTroca);
    const r = LPN.tirarDaFila({ codigos: ['CXM-000006'] }); fs.rmdirSync(tmpTroca);
    assert.deepStrictEqual([r, fs.readFileSync(ARQ, 'utf8')], [{ ok: false, erro: 'não consegui gravar o cadastro das caixas master' }, bom], 'não gravou: diz, e a etiqueta continua na fila'); }

  /* ═══ B — a rota /localizacao-caixa-nova, as duas empresas do galpão ═══ */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-10T22:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const kits = new Set(['KIT1']), seguraKit = {};   /* (seguraKit[sku]: a pergunta de kit ao Bling fica no ar até soltar) */
  const BLING = [];   /* (v153: o que foi pedido ao Bling — a localização e a foto da contagem) */
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    const h = R.criar({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id.toUpperCase(), PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async (sku) => { if (seguraKit[sku]) await seguraKit[sku].p; return kits.has(String(sku).toUpperCase()) ? { kit: true, componentes: [{ sku: 'C1' }, { sku: 'C2' }] } : { kit: false, sabido: true }; },
      salvarLocalizacao: async (sku, loc) => { BLING.push('loc ' + sku); return { ok: true, sku, localizacao: loc }; },
      blingGet: async (u) => { BLING.push('get ' + u); return { ok: false, status: 404 }; }, blingEsperaMs: 300, refEsperaMs: 300,
      agora: () => (relogio += 1000), empresaId: id, empresaNome: id.toUpperCase(), vizinha: () => V.de(id),
      ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      souAdmin: (n) => n === 'chefe',
    });
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return res;
    };
    return { h, pedir, est: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), dir };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const nova = (emp, corpo, quem) => emp.pedir('POST', '/localizacao-caixa-nova', corpo, quem);
  const item = (emp, end, sku) => (emp.est.doEndereco(end).itens || []).find((x) => x.sku === sku) || null;
  /* (item 5) os números GASTOS: o último menos os que voltam pro próximo gerar (a numeração não desce mais — o recusado vai pra `reusar`) */
  const gastos = () => { const d = readJson(process.env.GALPAO_LPN_FILE, {}); return d.ultimo - (Array.isArray(d.reusar) ? d.reusar.length : 0); };

  /* o estoquista cadastra: o código nasce, a caixa entra na posição (a contagem pelas caixas), a etiqueta vai pra fila */
  let r = await nova(gira, { codigo: 'a-01-01-01', conteudo: { sku: 'G1', pecas: '12', medida: { l: '10', a: 39, p: '29,5' } }, produto: { nome: 'Luminária', ean: '789' } });
  assert.deepStrictEqual([r.st, r.corpo.nova, r.corpo.item.qtd, r.corpo.item.lpn, r.corpo.caixa.endereco, r.corpo.caixa.pecas, r.corpo.caixa.medida, r.corpo.lancamento.cxm], [200, 'CXM-000001', 12, ['CXM-000001'], 'A-01-01-01', 12, M1, 'CXM-000001'], JSON.stringify(r.corpo));
  assert.deepStrictEqual([LPN.buscar('CXM-000001').caixa.dono, LPN.fila().itens.map((x) => [x.codigo, x.sku, x.pecas, x.medida, x.endereco, x.empresa, x.por])],
    ['girassol', [['CXM-000001', 'G1', 12, M1, 'A-01-01-01', 'girassol', 'lucas']]], 'da Girassol, e na fila');
  /* recusada pelo guardar: o número volta, e sai da fila */
  gira.est.definir({ endereco: 'A-01-01-02', sku: 'G2', qtd: 360, master: true, por_caixa: 12, medida: { l: 46.5, a: 39, p: 29.5 }, quem: 'ana', agora: relogio += 1000 });
  for (const [corpo, st, re, nome] of [
    [{ codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 } }, 400, /sem código/, 'a posição com o produto SEM código'],
    [{ codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 }, substituir: true }, 400, /sem código/, 'nem pedindo substituir (o Mapeamento não tira as sem código)'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'KIT1', pecas: 12, medida: M1 } }, 400, /^KIT1 é kit/, 'o kit'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 12 } }, 400, /^falta a medida da caixa/, 'sem a medida'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 1, medida: M1 } }, 400, /^peças na caixa inválida/, 'caixa de 1'],
  ]) {
    const antes = gastos();
    r = await nova(gira, corpo);
    assert.ok(r.st === st && re.test(r.corpo.erro), nome + ' → ' + r.st + ' ' + JSON.stringify(r.corpo));
    assert.deepStrictEqual([gastos(), LPN.fila().itens.length, item(gira, 'A-01-01-02', 'G2').qtd], [antes, 1, 360], nome + ': o número voltou, a fila e a contagem não mudaram');
  }
  assert.strictEqual(!!(await nova(gira, { codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 } })).corpo.sem_codigo, true, 'o sem código vem dito (a tela pede outra posição)');
  /* a posição que não existe: nem gera */
  r = await nova(gira, { codigo: 'Q-99-99-99', conteudo: { sku: 'G3', pecas: 12, medida: M1 } });
  assert.deepStrictEqual([r.st, gastos()], [400, 1], 'posição que não existe: ' + JSON.stringify(r.corpo));
  /* a posição com outra pessoa: 409, o número volta; confirmando, vai — e sai com o mesmo número */
  assert.strictEqual((await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, 'adriano')).st, 200);
  r = await nova(gira, { codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 6, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.ocupada.map((x) => x.codigo + ':' + x.quem), gastos()], [409, ['A-01-02-01:adriano'], 1]);
  r = await nova(gira, { codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 6, medida: M1 }, tirar: [{ codigo: 'A-01-02-01', quem: 'adriano', empresa: 'girassol' }] });
  assert.deepStrictEqual([r.st, r.corpo.nova, item(gira, 'A-01-02-01', 'G3').qtd], [200, 'CXM-000002', 6], JSON.stringify(r.corpo));
  /* o acima do Bling vai junto */
  r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G4', pecas: 10, medida: M1 }, acima: { bling: 4, total: 10 } });
  assert.deepStrictEqual([r.st, r.corpo.item.acima && [r.corpo.item.acima.bling, r.corpo.item.acima.total]], [200, [4, 10]]);
  /* o produto da vizinha: vai pra ela (a caixa é da GOOD, a fila diz) */
  { const antesG = fs.existsSync(path.join(gira.dir, 'galpao-estoque.json')) ? fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8') : null;
    r = await nova(gira, { codigo: 'A-01-01-01', conteudo: { sku: 'D1', pecas: 8, medida: M1 }, empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.nova, r.corpo.empresa, item(good, 'A-01-01-01', 'D1').lpn, LPN.buscar(r.corpo.nova).caixa.dono, LPN.fila().itens.slice(-1)[0].empresa], [200, 'CXM-000004', 'good', ['CXM-000004'], 'good', 'good'], JSON.stringify(r.corpo));
    assert.strictEqual(fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8'), antesG, 'nada na contagem da Girassol'); }
  /* (Codex #1225) a etiqueta só entra na fila depois de a caixa guardada: nem enquanto o Bling responde se é kit; e o mesmo envio
     (`pedido`) de novo acha a caixa que já nasceu — no meio (ainda gravando: 409) e depois (a mesma, sem outra) */
  { const segura = (sku) => { const h = {}; h.p = new Promise((ok) => { h.soltar = ok; }); seguraKit[sku] = h; return h; };
    let h = segura('KIT1'); const antesFila = LPN.fila().itens.length, antes = gastos();
    let vai = nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-envio-kit', conteudo: { sku: 'KIT1', pecas: 4, medida: M1 } });
    await folga();
    assert.deepStrictEqual([gastos(), LPN.fila().itens.length], [antes + 1, antesFila], 'o código já nasceu, mas a etiqueta NÃO está na fila enquanto o Bling responde');
    r = await nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-envio-kit', conteudo: { sku: 'KIT1', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.em_andamento, r.corpo.nova], [409, true, 'CXM-' + String(antes + 1).padStart(6, '0')], 'o mesmo envio no meio: ainda gravando');
    h.soltar(); r = await vai; delete seguraKit.KIT1;
    assert.deepStrictEqual([r.st, gastos(), LPN.fila().itens.length, LPN.doPedido('cx-envio-kit').codigo], [400, antes, antesFila, null], 'o kit recusado: a etiqueta nunca entrou na fila, e o número e o envio voltaram');
    h = segura('G6'); vai = nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-envio-g6', conteudo: { sku: 'G6', pecas: 4, medida: M1 } });
    await folga();
    assert.strictEqual(LPN.fila().itens.length, antesFila, 'a boa também: nada na fila enquanto o Bling responde');
    h.soltar(); r = await vai; delete seguraKit.G6;
    const cod = r.corpo.nova;
    assert.deepStrictEqual([r.st, LPN.fila().itens.length, LPN.fila().itens.slice(-1)[0].codigo], [200, antesFila + 1, cod], 'guardou: agora sim, na fila');
    /* a resposta se perdeu na rede e o celular manda de novo: a mesma caixa, sem outra (nem as peças contadas duas vezes) */
    const qtd = item(gira, 'A-01-02-02', 'G6').qtd, ult = gastos();
    r = await nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-envio-g6', conteudo: { sku: 'G6', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.nova, r.corpo.caixa.endereco, r.corpo.caixa.pecas, gastos(), item(gira, 'A-01-02-02', 'G6').qtd, LPN.fila().itens.length],
      [200, true, cod, 'A-01-02-02', 4, ult, qtd, antesFila + 1], 'o mesmo envio de novo: a mesma caixa');
    /* outro envio (outro quadro): outra caixa */
    r = await nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-envio-g6b', conteudo: { sku: 'G6', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.nova !== cod, item(gira, 'A-01-02-02', 'G6').qtd], [200, true, qtd + 4], 'outro envio: outra caixa'); }
  /* sem sessão: nada */
  { const antes = gastos(); r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G5', pecas: 4, medida: M1 } }, '');
    assert.deepStrictEqual([r.st, gastos()], [401, antes]); }
  /* o admin apaga a caixa que ainda esperava a etiqueta: sai da fila */
  assert.ok(LPN.fila().itens.some((x) => x.codigo === 'CXM-000002'));
  r = await gira.pedir('POST', '/localizacao-caixa-apagar', { c: 'CXM-000002', de: 'A-01-02-01' }, 'chefe');
  assert.deepStrictEqual([r.st, LPN.fila().itens.some((x) => x.codigo === 'CXM-000002')], [200, false], 'apagada: sai da fila');

  /* ═══ B2 — (v151) as caixas que estavam na posição SEM código ganham código junto; "quantas caixas assim" ═══
     O dono: "toda caixa master na verdade tinha q ter uma etiqueta"; "se to com a posição aberta é pq a caixa tá la" */
  { const M2 = { l: 46.5, a: 39, p: 29.5 };
    const antesU = gastos(), antesF = LPN.fila().itens.length;
    /* A-01-01-02: G2, 360 contadas SEM código (30 caixas de 12). Chega uma caixa de 10 e mais uma igual a ela */
    r = await nova(gira, { codigo: 'A-01-01-02', pedido: 'cx-v151-conv', conteudo: { sku: 'G2', pecas: 10, medida: M1 }, quantas: 2, converter: { caixas: 30, pecas: 12, medida: M2 } });
    const novas = r.corpo.novas || [], lancConv = r.corpo.lancamento;
    assert.deepStrictEqual([r.st, novas.length, r.corpo.nova, novas[0], gastos(), r.corpo.item.qtd, r.corpo.item.lpn.length], [200, 32, novas[0], r.corpo.nova, antesU + 32, 380, 32], 'as 2 novas + as 30 daqui, numa contagem só: ' + JSON.stringify(r.corpo).slice(0, 300));
    const it = item(gira, 'A-01-01-02', 'G2');
    assert.deepStrictEqual([it.qtd, it.lpn.length, it.lpn.slice().sort().join(), novas.slice().sort().join()], [380, 32, novas.slice().sort().join(), novas.slice().sort().join()], 'a posição contada pelas 32 caixas');
    const cx = (c) => gira.est.verCaixa(c).caixa;
    assert.deepStrictEqual([0, 1, 2, 31].map((i) => [cx(novas[i]).pecas, cx(novas[i]).medida, cx(novas[i]).endereco]), [[10, M1, 'A-01-01-02'], [10, M1, 'A-01-01-02'], [12, M2, 'A-01-01-02'], [12, M2, 'A-01-01-02']], 'as novas com a medida delas; as daqui com a delas');
    assert.ok(novas.every((c) => LPN.buscar(c).caixa.dono === 'girassol'), 'todas da Girassol');
    const fila = LPN.fila().itens.slice(antesF);
    assert.deepStrictEqual([fila.length, fila.map((x) => x.codigo).join(), fila[0].pecas, fila[1].pecas, fila[2].pecas, fila[2].medida, fila.every((x) => x.endereco === 'A-01-01-02' && x.sku === 'G2')], [32, novas.join(), 10, 10, 12, M2, true], 'as 32 etiquetas na fila do notebook');
    /* o mesmo envio de novo (a resposta se perdeu): as mesmas, nenhuma a mais */
    r = await nova(gira, { codigo: 'A-01-01-02', pedido: 'cx-v151-conv', conteudo: { sku: 'G2', pecas: 10, medida: M1 }, quantas: 2, converter: { caixas: 30, pecas: 12, medida: M2 } });
    assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.novas, gastos(), item(gira, 'A-01-01-02', 'G2').qtd], [200, true, novas, antesU + 32, 380], 'repetido: as mesmas');
    /* o ↩️ Desfazer da pessoa volta a posição pras 360 sem código (as caixas voltam a ser em branco) */
    assert.ok(lancConv && lancConv.id, 'o lançamento da conversão: ' + JSON.stringify(lancConv));
    { const dz = gira.est.desfazer({ quem: 'lucas', id: lancConv.id, agora: relogio += 1000 });
      assert.ok(dz.ok, 'desfez: ' + JSON.stringify(dz));
      const volta = item(gira, 'A-01-01-02', 'G2');
      assert.deepStrictEqual([volta.qtd, !!(volta.lpn && volta.lpn.length), cx(novas[0]).em_branco, cx(novas[5]).em_branco, cx(novas[31]).em_branco], [360, false, true, true, true], 'desfeito: 360 sem código, as caixas em branco'); }
  }
  /* 23/12 (6g4b — D22, o Codex #1645) — A POSIÇÃO COM SOLTAS JUNTO DAS CAIXAS não ganha código: 72 peças, caixas de 12, 12 soltas (5 caixas +
     12 soltas) — dar código a "6 caixas de 12" faria das soltas uma caixa. Recusa dita, nada muda; e ela não entra na lista do 🏷️ Etiquetar */
  { const M2 = { l: 46.5, a: 39, p: 29.5 };
    assert.ok(gira.est.definir({ endereco: 'A-01-02-02', sku: 'G9', qtd: 72, master: true, por_caixa: 12, soltas: 12, medida: M2, quem: 'ana', agora: relogio += 1000 }).ok);
    const antes = JSON.stringify(item(gira, 'A-01-02-02', 'G9'));
    for (const cv of [{ caixas: 6, pecas: 12, medida: M2 }, { caixas: 5, pecas: 12, medida: M2 }]) {
      const r = await nova(gira, { codigo: 'A-01-02-02', pedido: 'cx-soltas-' + cv.caixas, conteudo: { sku: 'G9', pecas: 12, medida: M2 }, quantas: 0, converter: cv });
      assert.ok(r.st >= 400 && r.st < 500 && r.corpo.ok === false && /^A-01-02-02 tem 12 peça\(s\) solta\(s\) deste produto junto das caixas fechadas — a etiqueta com código é da posição só de caixas: leve as soltas pra outra posição \(➡️ Mover\) antes$/.test(r.corpo.erro), JSON.stringify([r.st, r.corpo]));
    }
    assert.strictEqual(JSON.stringify(item(gira, 'A-01-02-02', 'G9')), antes, 'nada mudou');
    assert.deepStrictEqual([gira.est.caixasSemCodigo().itens.some((x) => x.sku === 'G9'), gira.est.caixasSemCodigo().itens.some((x) => x.sku === 'G2')], [false, true], 'fora da lista do 🏷️ Etiquetar (a só de caixas continua)');
    /* e o 📏 Medir da posição com soltas (contada sem a medida): as caixas são as de (72 − 12) — mede, e as soltas ficam; o que não fecha, dito */
    assert.ok(gira.est.definir({ endereco: 'A-01-02-02', sku: 'G9', qtd: 72, master: true, por_caixa: 12, soltas: 12, quem: 'ana', agora: relogio += 1000 }).ok);
    { const sm = gira.est.caixasSemMedida().itens.find((x) => x.sku === 'G9');
      assert.ok(sm, 'na lista do 📏 Medir');
      const md = (pc) => gira.est.medirCaixa({ endereco: 'A-01-02-02', sku: 'G9', qtd: sm.qtd, contado_em: sm.contado_em, por_caixa: pc, medida: M2, quem: 'ana', agora: relogio += 1000 });
      assert.strictEqual(md(7).erro, '72 peças menos as 12 soltas não fecham caixas de 7 — confira as caixas, ou reconte a posição');
      assert.ok(md(12).ok, JSON.stringify(md(12)));
      const it = item(gira, 'A-01-02-02', 'G9');
      assert.deepStrictEqual([it.qtd, it.master, it.por_caixa, it.soltas, it.medida], [72, true, 12, 12, M2], 'medida, com as soltas no lugar'); }
    assert.ok(gira.est.definir({ endereco: 'A-01-02-02', sku: 'G9', qtd: 0, quem: 'ana', agora: relogio += 1000 }).ok); }
  { const M2 = { l: 46.5, a: 39, p: 29.5 };
    /* a conta das daqui não fecha com a de lá: recusa — nada muda, os números voltam */
    assert.ok(gira.est.definir({ endereco: 'A-01-02-01', sku: 'G7', qtd: 60, master: true, por_caixa: 12, medida: M2, quem: 'ana', agora: relogio += 1000 }).ok, 'G7: 60 sem código (5 caixas de 12)');
    for (const [corpo, st, re, nome] of [
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 4, pecas: 12, medida: M2 } }, 400, /tem 60 peça\(s\) deste produto contadas sem código, e as caixas de lá somam 48/, 'a conta não fecha'],
      [{ codigo: 'A-01-02-02', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 4, pecas: 12, medida: M2 } }, 409, /não tem mais este produto contado sem código/, 'onde não tem o produto sem código'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 5, pecas: 12, medida: { l: 0, a: 1, p: 1 } } }, 400, /^a medida da caixa/, 'a medida das daqui torta'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 60, pecas: 1, medida: M2 } }, 400, /^peças na caixa inválida/, 'caixa de 1 peça'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, quantas: 0 }, 400, /^quantas caixas assim: de 1 a 50$/, 'quantas 0'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, quantas: 51 }, 400, /^quantas caixas assim/, 'quantas 51'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, quantas: '2' }, 400, /^quantas caixas assim/, 'quantas em texto'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, quantas: 2.5 }, 400, /^quantas caixas assim/, 'quantas quebrado'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 0, pecas: 12, medida: M2 } }, 400, /^as caixas que já estavam aqui: de 1 a 99$/, 'converter 0'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, converter: { caixas: 100, pecas: 12, medida: M2 } }, 400, /^as caixas que já estavam aqui/, 'converter 100'],
      [{ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 10, medida: M1 }, quantas: 50, converter: { caixas: 51, pecas: 1, medida: M2 } }, 400, /^caixas demais num cadastro só \(até 100\)$/, 'mais de 100 de uma vez'],
    ]) {
      const antesU = gastos(), antesF = LPN.fila().itens.length;
      r = await nova(gira, corpo);
      assert.ok(r.st === st && re.test(r.corpo.erro), nome + ' → ' + r.st + ' ' + JSON.stringify(r.corpo));
      assert.deepStrictEqual([gastos(), LPN.fila().itens.length, item(gira, 'A-01-02-01', 'G7').qtd, !!item(gira, 'A-01-02-01', 'G7').lpn], [antesU, antesF, 60, false], nome + ': nada mudou, os números voltaram');
    }
    /* ═══ (v153) 🏷️ ETIQUETAR — `quantas: 0` com o `converter`: nenhuma caixa chega, as 5 de 12 daqui ganham código (o dono: "Sempre q
       tiver cxa master etiquetar. De tamanho igual ou não") ═══ */
    { const conv = (n, extra) => Object.assign({ codigo: 'A-01-02-01', conteudo: { sku: 'G7', pecas: 12, medida: M2 }, quantas: 0, converter: { caixas: n, pecas: 12, medida: M2 } }, extra);
      /* a lista do 🏢 prédio todo: toda caixa master SEM código (medida ou não); a com código e a sem caixa master, não */
      const semCod = async () => { const g = await gira.pedir('GET', '/localizacao-caixa-semcodigo', null, 'lucas'); assert.strictEqual(g.st, 200, JSON.stringify(g.corpo)); return g.corpo.itens; };
      let sc = await semCod();
      assert.deepStrictEqual(sc.filter((x) => x.sku === 'G7').map((x) => [x.endereco, x.qtd, x.por_caixa, x.medida, x.falta]), [['A-01-02-01', 60, 12, M2, []]], 'a G7 medida e sem código está na lista');
      assert.ok(!sc.some((x) => x.sku === 'G2' && x.endereco === 'A-01-01-02' && x.qtd === 380) && !sc.some((x) => x.sku === 'G3'), 'a com código fica fora: ' + JSON.stringify(sc.map((x) => [x.endereco, x.sku])));
      /* a conta não fecha (4 de 12 = 48, aqui tem 60): nada muda, os números voltam */
      let antesU = gastos(), antesF = LPN.fila().itens.length;
      r = await nova(gira, conv(4));
      assert.ok(r.st === 400 && /tem 60 peça\(s\) deste produto contadas sem código, e as caixas de lá somam 48/.test(r.corpo.erro), JSON.stringify(r.corpo));
      assert.deepStrictEqual([gastos(), LPN.fila().itens.length, item(gira, 'A-01-02-01', 'G7').qtd, !!item(gira, 'A-01-02-01', 'G7').lpn], [antesU, antesF, 60, false], 'não fechou: nada mudou');
      /* (o "sem_codigo" só entra pela rota da caixa nova — o corpo de fora não liga ele: o guardar de sempre pede a confirmação) */
      { const g0 = LPN.gerar({ quantas: 1, quem: 'lucas' }).codigos[0];
        r = await gira.pedir('POST', '/localizacao-caixa-guardar', { c: g0, codigo: 'A-01-02-01', de: '', conteudo: { sku: 'G7', pecas: 12, medida: M2 }, sem_codigo: true }, 'lucas');
        assert.ok(r.st === 400 && r.corpo.sem_codigo && /confirme que ali ficam só as caixas com código/.test(r.corpo.erro), 'o sem_codigo de fora não vale: ' + JSON.stringify(r.corpo));
        LPN.apagar({ codigo: g0 }); }
      antesU = gastos(); antesF = LPN.fila().itens.length;
      /* (Codex #1233) etiquetar NÃO é contar: a hora e quem contou, a referência do Bling e a recontagem ficam as de antes; nada no Bling */
      const g7antes = item(gira, 'A-01-02-01', 'G7'), g7antesDesfazer = g7antes, recAntes = JSON.stringify(gira.est.recontagensDe('G7')), blingAntes = BLING.length;
      r = await nova(gira, conv(5, { pedido: 'cx-v153-etq', acima: { bling: 1, total: 99 } }));
      { const g7 = item(gira, 'A-01-02-01', 'G7');
        assert.deepStrictEqual([g7.contado_em, g7.contado_por, g7.ref, JSON.stringify(gira.est.recontagensDe('G7')), BLING.slice(blingAntes), r.corpo.bling, r.corpo.lancamento.tipo, r.corpo.lancamento.qtd, 'por_caixa' in g7, 'medida' in g7],
          [g7antes.contado_em, g7antes.contado_por, g7antes.ref, recAntes, [], null, 'etiquetar', 5, false, false], 'etiquetar não é contagem: ' + JSON.stringify(r.corpo.lancamento)); }
      const et = r.corpo.novas || [];
      assert.deepStrictEqual([r.st, et.length, r.corpo.nova, gastos(), r.corpo.item.qtd, r.corpo.item.lpn.length, item(gira, 'A-01-02-01', 'G7').qtd], [200, 5, et[0], antesU + 5, 60, 5, 60], 'as 5 daqui ganham código; a contagem fica 60: ' + JSON.stringify(r.corpo).slice(0, 300));
      assert.ok(et.every((c) => gira.est.verCaixa(c).caixa.pecas === 12 && JSON.stringify(gira.est.verCaixa(c).caixa.medida) === JSON.stringify(M2) && gira.est.verCaixa(c).caixa.endereco === 'A-01-02-01'), 'cada uma: 12 peças, a medida delas, aqui');
      const filaE = LPN.fila().itens.slice(antesF);
      assert.deepStrictEqual(filaE.map((x) => [x.codigo, x.sku, x.pecas, x.endereco]), et.map((c) => [c, 'G7', 12, 'A-01-02-01']), 'as 5 etiquetas na fila do notebook, com o SKU, as peças e a posição');
      assert.ok(!item(gira, 'A-01-02-01', 'G7').acima, 'sem "acima do Bling" (o total não mudou)');
      assert.ok(!(await semCod()).some((x) => x.sku === 'G7'), 'etiquetada: sai da lista');
      /* o mesmo envio de novo: as mesmas */
      r = await nova(gira, conv(5, { pedido: 'cx-v153-etq' }));
      assert.deepStrictEqual([r.st, r.corpo.repetido, r.corpo.novas, gastos()], [200, true, et, antesU + 5], 'repetido: as mesmas');
      /* já com código: não tem mais o que etiquetar */
      r = await nova(gira, conv(5));
      assert.ok(r.st === 409 && /não tem mais este produto contado sem código/.test(r.corpo.erro), JSON.stringify(r.corpo));
      /* a da vizinha: a lista das duas (com a dona), e o 🏷️ Etiquetar dela grava na GOOD */
      assert.ok(good.est.definir({ endereco: 'A-01-01-01', sku: 'D9', qtd: 8, master: true, por_caixa: 4, medida: M2, quem: 'ana', agora: relogio += 1000 }).ok);
      sc = await semCod();
      assert.deepStrictEqual(sc.filter((x) => x.sku === 'D9').map((x) => [x.endereco, x.qtd, x.empresa]), [['A-01-01-01', 8, 'good']], 'a da GOOD na lista da Girassol, com a dona');
      r = await nova(gira, { codigo: 'A-01-01-01', conteudo: { sku: 'D9', pecas: 4, medida: M2 }, quantas: 0, converter: { caixas: 2, pecas: 4, medida: M2 }, empresa: 'good' });
      assert.deepStrictEqual([r.st, (r.corpo.novas || []).length, item(good, 'A-01-01-01', 'D9').lpn.length, item(good, 'A-01-01-01', 'D9').qtd, LPN.buscar(r.corpo.nova).caixa.dono], [200, 2, 2, 8, 'good'], 'etiquetada na dona: ' + JSON.stringify(r.corpo).slice(0, 200));
      /* o ↩️ Desfazer do etiquetar: as caixas voltam em branco, a posição volta a ser contada pelo número — com a contagem de antes */
      { const ld = gira.est.desfaziveisDe('lucas'), l = (ld.lista || ld || []).find ? (ld.lista || ld).find((x) => x.tipo === 'etiquetar' && x.sku === 'G7') : null;
        assert.ok(l, 'o etiquetar está no ↩️ Desfazer: ' + JSON.stringify(ld).slice(0, 300));
        const dz = gira.est.desfazer({ quem: 'lucas', id: l.id, agora: relogio += 1000 });
        const v = item(gira, 'A-01-02-01', 'G7');
        assert.deepStrictEqual([dz.ok, v.qtd, !!(v.lpn && v.lpn.length), v.por_caixa, v.contado_em, et.every((c) => gira.est.verCaixa(c).caixa.em_branco)], [true, 60, false, 12, g7antesDesfazer.contado_em, true], 'desfeito: ' + JSON.stringify(dz).slice(0, 200)); }
    }
    /* "quantas caixas assim" numa posição livre: cada uma com o seu código, e a contagem é a soma */
    const antesF = LPN.fila().itens.length;
    r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G8', pecas: 6, medida: M1 }, quantas: 3 });
    assert.deepStrictEqual([r.st, r.corpo.novas.length, item(gira, 'A-01-02-02', 'G8').qtd, item(gira, 'A-01-02-02', 'G8').lpn.length, LPN.fila().itens.length - antesF], [200, 3, 18, 3, 3], 'as 3 iguais: ' + JSON.stringify(r.corpo).slice(0, 200));
    /* quantas 1 (ou sem dizer): como antes, uma só */
    r = await nova(gira, { codigo: 'A-01-01-01', conteudo: { sku: 'G9', pecas: 6, medida: M1 }, quantas: 1 });
    assert.deepStrictEqual([r.st, r.corpo.novas.length, item(gira, 'A-01-01-01', 'G9').qtd], [200, 1, 6]);
    /* a posição com caixas COM código do produto: as iguais entram junto (somam) */
    r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G8', pecas: 6, medida: M1 }, quantas: 2 });
    assert.deepStrictEqual([r.st, item(gira, 'A-01-02-02', 'G8').qtd, item(gira, 'A-01-02-02', 'G8').lpn.length], [200, 30, 5], 'somam às que já tinham código');
    /* as juntas, direto no estoque: só com uma caixa NOVA, códigos em branco e distintos, do mesmo produto — recusado, nada muda */
    { const C = (o) => Object.assign({ endereco: 'A-01-01-01', caixa: 'CXM-000901', conteudo: { sku: 'G10', pecas: 6, medida: M1 }, quem: 'ana', agora: relogio += 1000 }, o);
      const J = (cx, sku) => ({ caixa: cx, conteudo: { sku: sku || 'G10', pecas: 6, medida: M1 } });
      for (const [o, re, nome] of [
        [{ caixa: 'CXM-000001', conteudo: { sku: 'G1', pecas: 12, medida: M1 }, juntas: [J('CXM-000902', 'G1')] }, /^as caixas juntas entram só com uma caixa nova$/, 'a caixa já cadastrada'],
        [{ juntas: Array.from({ length: 100 }, (x, i) => J('CXM-' + String(902 + i).padStart(6, '0'))) }, /^caixas demais de uma vez \(até 100\)$/, '100 juntas'],
        [{ juntas: [J('CXM-000902'), J('CXM-000902')] }, /^código de caixa inválido ou repetido entre as caixas$/, 'a mesma duas vezes'],
        [{ juntas: [J('CXM-000901')] }, /^código de caixa inválido ou repetido entre as caixas$/, 'a própria caixa'],
        [{ juntas: [J('CXM-000001')] }, /^CXM-000001 já foi cadastrada — não é uma caixa nova$/, 'uma já cadastrada'],
        [{ juntas: [J('CXM-000902', 'G2')] }, /^as caixas cadastradas juntas são do mesmo produto$/, 'outro produto'],
      ]) {
        const g = gira.est.guardarCaixa(C(o));
        assert.ok(!g.ok && re.test(g.erro), nome + ' → ' + JSON.stringify(g));
        assert.deepStrictEqual([item(gira, 'A-01-01-01', 'G10'), (gira.est.verCaixa('CXM-000901').caixa || {}).endereco || null], [null, null], nome + ': nada mudou');
      }
      const g = gira.est.guardarCaixa(C({ juntas: Array.from({ length: 99 }, (x, i) => J('CXM-' + String(902 + i).padStart(6, '0'))) }));
      assert.deepStrictEqual([g.ok, item(gira, 'A-01-01-01', 'G10').qtd, item(gira, 'A-01-01-01', 'G10').lpn.length], [true, 600, 100], '99 juntas + a nova: vale (o limite é 100 de uma vez)'); }
    /* apagada QUALQUER uma do cadastro (não só a primeira): o envio esquece o cadastro inteiro */
    { const g = LPN.gerar({ quantas: 3, quem: 'lucas', pedido: 'cx-v151-meio' });
      assert.deepStrictEqual(LPN.doPedido('cx-v151-meio').codigos, g.codigos, 'o envio acha as 3');
      LPN.apagar({ codigo: g.codigos[1] });
      assert.deepStrictEqual(LPN.doPedido('cx-v151-meio'), { ok: true, codigo: null, codigos: [] }, 'apagada a do meio: o envio não acha mais o cadastro');
      LPN.apagar({ codigo: g.codigos[0] }); LPN.apagar({ codigo: g.codigos[2] }); }
    /* a outra empresa pegou uma das iguais entre o gerar e o guardar: recusa, e TODOS os números deste cadastro voltam */
    { const orig = LPN.reivindicar, antesU = gastos(), antesF = LPN.fila().itens.length;
      LPN.reivindicar = (o) => ({ ok: false, dono: 'good', erro: o.txt + ' é de outra empresa do galpão' });
      try { r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G8', pecas: 6, medida: M1 }, quantas: 2 }); } finally { LPN.reivindicar = orig; }
      assert.ok(r.st === 409 && /acabou de ser guardada na outra empresa — tente de novo$/.test(r.corpo.erro), JSON.stringify([r.st, r.corpo]));
      assert.deepStrictEqual([gastos(), LPN.fila().itens.length, item(gira, 'A-01-02-02', 'G8').qtd], [antesU, antesF, 30], 'nada mudou, os números voltaram'); }
    /* a junta que não ficou desta empresa (o guardar confere cada uma): recusa — nada muda */
    { const orig = LPN.reivindicar, antesU = gastos();
      LPN.reivindicar = (o) => ({ ok: true, dono: o.empresa });   /* (diz que sim, e não grava: as juntas continuam de ninguém) */
      try { r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G8', pecas: 6, medida: M1 }, quantas: 2 }); } finally { LPN.reivindicar = orig; }
      assert.ok(r.st === 409 && /não é desta empresa — atualize a tela$/.test(r.corpo.erro), JSON.stringify([r.st, r.corpo]));
      assert.deepStrictEqual([gastos(), item(gira, 'A-01-02-02', 'G8').qtd], [antesU, 30], 'nada mudou'); }
    /* as juntas só por dentro (o 🔖 do Mapeamento): um corpo JSON com `juntas` no guardar não as leva */
    { const g = LPN.gerar({ quantas: 2, quem: 'lucas' });
      for (const c of g.codigos) LPN.reivindicar({ txt: c, empresa: 'girassol' });
      r = await gira.pedir('POST', '/localizacao-caixa-guardar', { c: g.codigos[0], codigo: 'A-01-02-01', de: '', conteudo: { sku: 'G11', pecas: 6, medida: M1 }, juntas: [{ caixa: g.codigos[1], conteudo: { sku: 'G11', pecas: 6, medida: M1 } }] });
      assert.deepStrictEqual([r.st, item(gira, 'A-01-02-01', 'G11').lpn, (gira.est.verCaixa(g.codigos[1]).caixa || {}).endereco || null], [200, [g.codigos[0]], null], 'só a do corpo: ' + JSON.stringify(r.corpo).slice(0, 200)); }
  }

  /* ═══ C — as rotas do 🏷️ Endereços ═══ */
  { const criar = R2 => RE.criar(Object.assign({ prefixo: '/girassol-backup-offline', marca, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; },
      validarSessao: (c) => (c ? { nome: c } : null), json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => Date.parse('2026-12-10T22:00:00Z') }, R2));
    const h = criar({});
    const chama = async (method, caminho, cookie, corpo) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie }, corpo }, res, new URL('http://x/girassol-backup-offline' + caminho), method); return res; };
    let x = await chama('GET', '/enderecos-lpn-fila', null);
    assert.strictEqual(x.st, 401, 'sem sessão');
    x = await chama('GET', '/enderecos-lpn-fila', 'joao');
    assert.deepStrictEqual([x.st, x.o.itens.map((i) => i.codigo)], [200, LPN.fila().itens.map((i) => i.codigo)], 'a fila, pra quem está logado');
    /* (v153, Codex #1233) a etiqueta sai com o que a caixa tem AGORA (pela dona: esta ou a vizinha) — a corrigida ou mudada depois de
       entrar na fila; a em branco (o ↩️ desfeito) e a que não deu pra conferir saem só com o código */
    { const g8 = item(gira, 'A-01-02-02', 'G8').lpn[0], d9 = item(good, 'A-01-01-01', 'D9').lpn[0], branco = LPN.gerar({ quantas: 1, quem: 'lucas' }).codigos[0];
      for (const [c, emp] of [[g8, 'girassol'], [d9, 'good'], [branco, 'girassol']]) { LPN.tirarDaFila({ codigos: [c] }); LPN.porNaFila({ codigo: c, sku: 'VELHO', pecas: 99, medida: M1, endereco: 'Z-99-99-99', empresa: emp, quem: 'lucas' }); }
      const viz = { id: 'good', nome: 'GOOD', local: { caixasAgora: (c) => good.est.verCaixas(c) } };
      const hA = criar({ caixasAgora: (c) => gira.est.verCaixas(c), empresaId: 'girassol', vizinha: () => viz });
      const pega = async (hh) => { const res = { writeHead() {}, end() {} }; await hh({ headers: { cookie: 'joao' }, corpo: { aba: 'aba-v153-agora' } }, res, new URL('http://x/girassol-backup-offline/enderecos-lpn-pegar'), 'POST');
        LPN.soltarDaFila({ codigos: [g8, d9, branco], aba: 'aba-v153-agora' }); return res; };
      const so = (res) => [g8, d9, branco].map((c) => { const i = res.o.itens.find((x2) => x2.codigo === c); return i && [i.sku, i.pecas, i.endereco, !!i.sem_conteudo]; });
      let y2 = await pega(hA);
      assert.deepStrictEqual(so(y2), [['G8', 6, 'A-01-02-02', false], ['D9', 4, 'A-01-01-01', false], [null, null, null, true]], 'o conteúdo de agora (a da GOOD pela GOOD); a em branco só com o código: ' + JSON.stringify(y2.o).slice(0, 300));
      const res2 = { writeHead() {}, end() {} }; await hA({ headers: { cookie: 'joao' } }, res2, new URL('http://x/girassol-backup-offline/enderecos-lpn-fila'), 'GET');
      assert.deepStrictEqual(so(res2), so(y2), 'a lista mostra o que vai sair');
      y2 = await pega(criar({ caixasAgora: () => { throw new Error('disco'); }, empresaId: 'girassol', vizinha: () => ({ id: 'good', nome: 'GOOD', local: {} }) }));
      assert.deepStrictEqual(so(y2), [[null, null, null, true], [null, null, null, true], [null, null, null, true]], 'sem conferir: só o código (nunca o conteúdo velho)');
      LPN.tirarDaFila({ codigos: [g8, d9, branco] }); LPN.apagar({ codigo: branco }); }
    x = await chama('POST', '/enderecos-lpn-impressas', null, { codigos: ['CXM-000001'] });
    assert.strictEqual(x.st, 401);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', 'torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido']);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: [] });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'quais etiquetas? (os códigos CXM-…)']);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: ['CXM-000001'] });
    assert.deepStrictEqual([x.st, x.o, LPN.fila().itens.some((i) => i.codigo === 'CXM-000001')], [200, { ok: true, tiradas: 1 }, false], 'impressa: sai');
    /* (item 5) a remessa: marcar (só as que esta aba pegou), a dúvida resolvida pela rota — `envio` só mexe na dela; saíram = a baixa */
    { const c = LPN.gerar({ quantas: 2, quem: 'lucas', cadastro: true }).codigos;
      for (const k of c) LPN.porNaFila({ codigo: k, sku: 'R5', quem: 'lucas' });
      for (const cam of ['/enderecos-lpn-enviando', '/enderecos-lpn-incerta']) assert.strictEqual((await chama('POST', cam, null, { codigos: c, aba: 'aba-rota-01', envio: 'env-rota-01' })).st, 401, cam + ': sem sessão');
      LPN.pegarDaFila({ aba: 'aba-rota-01', agora: Date.parse('2026-12-10T22:00:00Z') });
      x = await chama('POST', '/enderecos-lpn-enviando', 'joao', { codigos: c, aba: 'aba-rota-02', envio: 'env-rota-02' });
      assert.deepStrictEqual([x.st, x.o, LPN.etiqueta(c[0]).estado], [200, { ok: true, codigos: [] }, 'fila'], 'a que outra aba pegou: não marca');
      x = await chama('POST', '/enderecos-lpn-enviando', 'joao', { codigos: c.concat(['CXM-000001']), aba: 'aba-rota-01', envio: 'env-rota-01' });
      assert.deepStrictEqual([x.st, x.o, LPN.etiqueta(c[0]), LPN.fila().itens.filter((i) => c.includes(i.codigo)).map((i) => i.envio)],
        [200, { ok: true, codigos: c }, { ok: true, estado: 'enviando', em: '2026-12-10T22:00:00.000Z' }, [{ id: 'env-rota-01', aba: 'aba-rota-01', em: '2026-12-10T22:00:00.000Z' }, { id: 'env-rota-01', aba: 'aba-rota-01', em: '2026-12-10T22:00:00.000Z' }]], 'marcadas: só as que a aba pegou');
      x = await chama('POST', '/enderecos-lpn-enviando', 'joao', { codigos: c, aba: 'aba-rota-01', envio: 'env-rota-03' });
      assert.deepStrictEqual([x.o.codigos, LPN.fila().itens.filter((i) => c.includes(i.codigo)).map((i) => i.envio.id)], [[], ['env-rota-01', 'env-rota-01']], 'já numa remessa: não troca');
      x = await chama('POST', '/enderecos-lpn-enviando', 'joao', { codigos: c, aba: 'x', envio: 'env-rota-01' });
      assert.deepStrictEqual([x.st, x.o.erro], [400, 'quais etiquetas, de qual aba e qual remessa?']);
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: c, saiu: false, envio: 'env-outra-99' });
      assert.deepStrictEqual([x.st, x.o, LPN.fila().itens.filter((i) => c.includes(i.codigo) && i.envio).length], [200, { ok: true, voltaram: 0 }, 2], 'a de outra remessa: nada');
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: c, saiu: false, envios: { [c[0]]: 'env-velha-00', [c[1]]: 'env-velha-00' } });
      assert.deepStrictEqual([x.st, x.o, LPN.fila().itens.filter((i) => c.includes(i.codigo) && i.envio).length], [200, { ok: true, voltaram: 0 }, 2], 'a resposta da remessa que a tela mostrava (e já mudou): nada (Codex #1252)');
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: c, saiu: true, envios: { [c[0]]: 'env-velha-00', [c[1]]: 'env-velha-00' } });
      assert.deepStrictEqual([x.st, x.o, LPN.fila().itens.filter((i) => c.includes(i.codigo) && i.envio).length], [200, { ok: true, tiradas: 0 }, 2], 'o "saíram" de uma remessa que já mudou: sem baixa');
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: [c[0]], saiu: false, envio: 'env-rota-01' });
      assert.deepStrictEqual([x.st, x.o, LPN.etiqueta(c[0]).estado, LPN.fila().itens.filter((i) => c.includes(i.codigo)).map((i) => [i.codigo, !!i.envio, !!i.pego])],
        [200, { ok: true, voltaram: 1 }, 'fila', [[c[0], false, false], [c[1], true, true]]], 'não saiu: volta pra fila, pra quem pegar');
      for (const corpo of [{ codigos: [c[1]], saiu: true }, { codigos: [c[1]], saiu: false, envio: 7 }, { codigos: [c[1]], saiu: true, envios: ['env-rota-01'] }]) {
        x = await chama('POST', '/enderecos-lpn-incerta', 'joao', corpo);
        assert.deepStrictEqual([x.st, x.o.erro, LPN.fila().itens.some((i) => i.codigo === c[1] && i.envio)], [400, 'qual remessa? (o envio da pergunta)', true], 'sem dizer a remessa: recusado (Codex #1252) — ' + JSON.stringify(corpo)); }
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: [c[1]], saiu: true, envio: 'env-outra-99' });
      assert.deepStrictEqual([x.st, x.o, LPN.etiqueta(c[1]).estado], [200, { ok: true, tiradas: 0 }, 'enviando'], '"saiu" de outra remessa: nada');
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: [c[1]], saiu: true, envios: { [c[1]]: 'env-rota-01' } });
      assert.deepStrictEqual([x.st, x.o, LPN.etiqueta(c[1]).estado, LPN.fila().itens.some((i) => i.codigo === c[1])], [200, { ok: true, tiradas: 1 }, 'impressa', false], 'saiu: a baixa');
      x = await chama('POST', '/enderecos-lpn-incerta', 'joao', { codigos: [], saiu: false });
      assert.deepStrictEqual([x.st, x.o.erro], [400, 'quais etiquetas? (os códigos CXM-…)']);
      LPN.tirarDaFila({ codigos: c }); }
    const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    x = await chama('GET', '/enderecos-lpn-fila', 'joao'); const y = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: ['CXM-000003'] });
    assert.deepStrictEqual([x.st, y.st, fs.readFileSync(ARQ, 'utf8')], [500, 500, '{ quebrado'], 'ilegível: 500');
    fs.writeFileSync(ARQ, bom); }

  /* ═══ D — a tela (o script de verdade, DOM de mentira) ═══ */
  const tela = require('../lib/checkout/painel/enderecos');
  const E = require('../lib/checkout/painel/etiqueta-endereco');
  class El {
    constructor(id) { this.id = id; this.textContent = ''; this._html = ''; this.filhos = []; this.className = ''; this.value = ''; this.disabled = false; this.checked = false; this.hidden = false;
      this.attrs = {}; this.ouvintes = {}; this.dataset = {}; this.style = {}; this.firstChild = { nodeValue: '' }; }
    set innerHTML(v) { this._html = String(v); this.filhos = []; }
    get innerHTML() { return this._html; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(t, fn) { this.ouvintes[t] = fn; }
    appendChild(c) { this.filhos.push(c); return c; }
    scrollIntoView() {}
    getContext() { return this.ctx || (this.ctx = {}); }
    click() {}
    remove() {}
  }
  function montar(o) {
    const opc = o || {}, els = {}, pedidos = [], impressos = [], destinos = [];
    let qzFora = false;   /* (item 5: o QZ fora — a Zebra recusa ANTES de mandar) */
    const html = tela.renderizar(marca, { admin: false });
    const el = (id) => els[id] || (els[id] = new El(id));
    for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos'], ['fCarTam', '10x15'], ['fCxmTam', opc.tam || '10x15']]) el(id).value = v;
    const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => '' });
    const rotas = Object.assign({
      '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas(), totais: P.totais() }],
      '/enderecos-lista': () => [200, { ok: true, enderecos: [] }],
      '/enderecos-carrinhos': () => [200, { ok: true, carrinhos: [] }],
      '/enderecos-lpn': () => [200, LPN.listar()],
      '/enderecos-lpn-fila': () => [200, LPN.fila()],
      '/enderecos-lpn-impressas': (p) => { const r = LPN.tirarDaFila(Object.assign({}, p.corpo, { impressas: true })); return [r.ok ? 200 : 400, r]; },   /* (como a rota: a baixa) */
      '/enderecos-lpn-pegar': (p) => { const r = LPN.pegarDaFila(Object.assign({}, p.corpo, { quem: 'notebook' })); return [r.ok ? 200 : 400, r]; },
      '/enderecos-lpn-soltar': (p) => { const r = LPN.soltarDaFila(p.corpo); return [r.ok ? 200 : 400, r]; },
      '/enderecos-lpn-enviando': (p) => { const r = LPN.enviarDaFila(p.corpo); return [r.ok ? 200 : 400, r]; },   /* (item 5: como a rota) */
      '/enderecos-lpn-incerta': (p) => { const r = LPN.resolverEnvio({ codigos: p.corpo.codigos, saiu: p.corpo.saiu === true, envio: p.corpo.envio, envios: p.corpo.envios }); return [r.ok ? 200 : 400, r]; },
    }, opc.rotas);
    const fetch = async (url, op) => {
      const caminho = String(url).replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
      const pedido = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(pedido);
      const r = (rotas[caminho] || (() => [404, { ok: false, erro: 'sem rota ' + caminho }]))(pedido);
      if (r === 'trava') return new Promise(() => {});   /* (a tela pedindo sem parar: a 6ª fica no ar, e o teste conta) */
      return resposta(r[0], r[1]);
    };
    const Ef = Object.assign({}, E, {
      TAMANHOS: { '10x15': { W: 4, H: 4 }, '10x5': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
      desenharLpn: (ctx, it, tam) => { ctx.rotulo = 'lpn:' + tam + ':' + it.codigo; DESENHOS.push([it.codigo, it.sku || null, it.pecas || null, it.endereco || null]); }, zplDoCanvas: (ctx) => '^XA' + ctx.rotulo + (opc.zplGrande ? '^FX' + 'x'.repeat(opc.zplGrande) : '') + '^XZ',
    });
    const qz = {
      api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
      websocket: { isActive: () => !(qzFora = opc.foraQZ ? opc.foraQZ() : false), connect: async () => { if (qzFora === 'trava') return new Promise(() => {}); throw new Error('o QZ Tray não está aberto'); } }, printers: { find: async () => ['Zebra ZD220', 'Pequena'] }, configs: { create: (p) => ({ p }) },
      print: async (cfg, d) => { const f = opc.falhaQZ && opc.falhaQZ(); if (f === 'trava') return new Promise(() => {}); if (f) throw new Error('a impressora não respondeu'); impressos.push(d[0].data); destinos.push(cfg.p); },
    };
    const guardado = Object.assign({ gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Pequena' }, opc.guardado);
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const document = { getElementById: (id) => (ids.has(id) ? el(id) : null), createElement: (t) => new El(t), querySelector: () => null, querySelectorAll: () => [], body: new El('body') };
    const caixa = { document, fetch, EtiquetaEndereco: Ef, qz, console, innerWidth: 1280,
      localStorage: opc.semArmazenamento ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } } : { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
      addEventListener() {}, prompt: () => null, alert() {}, Blob: global.Blob, Response: global.Response, CompressionStream: global.CompressionStream,
      URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, Date: opc.Date || Date, relogios: [],
      setTimeout: (f, ms) => { if (!ms) setImmediate(f); else caixa.relogios.push({ f, ms }); return 0; } };
    caixa.window = caixa;
    vm.createContext(caixa);
    const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    vm.runInContext(blocos.find((b) => b.includes('raiz.MapaGalpao = api')), caixa);
    vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);
    vm.runInContext(blocos.find((b) => b.includes("const MOD = '")), caixa);
    const saiu = () => impressos.flatMap((z, i) => z.split('\n').map((x) => [destinos[i], x.replace(/^\^XA|\^XZ$/g, '')]));
    return { caixa, el, pedidos, saiu, html, guardado };
  }
  const linhasFila = (t) => [...t.el('cxmFila').innerHTML.matchAll(/<span><b>([^<]*)<\/b>((?:(?!<\/span><small)[\s\S])*)<\/span><small class="car-info">([^<]*)</g)].map((m) => m[1] + m[2].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ') + ' | ' + m[3]);
  /* uma caixa que nasceu no Mapeamento: o código e a etiqueta na fila (como a rota faz depois de guardar) */
  const DESENHOS = [];   /* (v153: o que cada etiqueta da fila leva — o SKU, as peças e a posição) */
  const nasce = (o) => { const c = LPN.gerar({ quantas: 1, quem: o.quem, agora: o.agora, cadastro: true }).codigos[0]; LPN.porNaFila(Object.assign({ codigo: c }, o)); return c; };
  /* a fila com três etiquetas */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  nasce({ quem: 'lucas', agora: Date.parse('2026-12-10T22:40:00Z'), sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good' });
  nasce({ quem: 'ana', agora: Date.parse('2026-12-10T22:41:00Z'), sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol' });
  { const t = montar(); await folga();
    assert.ok(t.html.includes('<h3>🖨️ A imprimir <span id="cxmFilaN"></span></h3>') && t.html.includes('id="fFilaAuto" onchange="filaAutoMudou()"> Imprimir sozinho as que chegarem (com esta aba aberta)'), 'a fila na aba 📦 Caixas master');
    const l = linhasFila(t);
    assert.deepStrictEqual([t.el('cxmFilaN').textContent, l.length, l[0].startsWith('🔖 CXM-000001 · PT-E2-PRETO · 12 peças · 10 × 39 × 29,5 cm | 📍 D-09-02-02 · por lucas · '), l[1].startsWith('🔖 CXM-000002 · LX80 · 6 peças · 20 × 20 × 20 cm | 📍 A-01-01-01 · por ana'), t.el('btFilaImp').disabled],
      ['(2)', 2, true, true, false], 'a lista: o código, o produto, as peças, a medida, a posição e quem: ' + JSON.stringify(l));
    t.el('fCxmTam').value = '4x2.5';
    const bt = t.el('btFilaImp'); DESENHOS.length = 0; await t.caixa.filaImprimir(bt); await folga();
    /* (v153) na ordem das POSIÇÕES (a A-01 antes da D-09 — o prédio todo etiquetado sai na ordem de colar), com o SKU, as peças e a posição */
    assert.deepStrictEqual([t.saiu(), t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-impressas').map((p) => p.corpo), LPN.fila().itens, t.el('msgFila').textContent, t.el('cxmFilaN').textContent, bt.disabled, DESENHOS],
      [[['Pequena', 'lpn:4x2.5:CXM-000002'], ['Pequena', 'lpn:4x2.5:CXM-000001']], [{ codigos: ['CXM-000002', 'CXM-000001'] }], [], '✅ 2 enviada(s) pra Zebra: CXM-000002, CXM-000001', '', true,
        [['CXM-000002', 'LX80', 6, 'A-01-01-01'], ['CXM-000001', 'PT-E2-PRETO', 12, 'D-09-02-02']]],
      'imprimir todas: na ordem das posições, com o conteúdo, no tamanho escolhido (a 4×2,5 na pequena), e saem da fila');
    assert.ok(t.el('cxmFila').innerHTML.includes('Nenhuma etiqueta esperando'), 'a fila vazia diz'); }
  /* (item 5) a Zebra que falha NO qz.print (pode ter saído): a remessa fica em dúvida — não volta sozinha; a tela pergunta */
  const incertas = (t) => t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-incerta').map((p) => (p.corpo.envios ? Object.assign({}, p.corpo, { envios: Object.keys(p.corpo.envios) }) : p.corpo));   /* (Codex #1252: o `envios` — só os códigos; o id é sorteado) */
  nasce({ quem: 'lucas', sku: 'P9', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
  { let falha = true; const t = montar({ falhaQZ: () => falha }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => [x.codigo, !!x.envio]), LPN.etiqueta('CXM-000003').estado, t.el('msgFila').textContent, t.pedidos.some((p) => p.caminho === '/enderecos-lpn-impressas'), incertas(t), t.el('btFilaImp').disabled],
      [[['CXM-000003', true]], 'enviando', '⚠️ a Zebra não confirmou CXM-000003 (a impressora não respondeu) — confira se saíram e responda acima (não saem de novo sozinhas)', false, [], true], 'falhou no qz.print: em dúvida, e não sai de novo sozinha');
    assert.ok(t.el('cxmFila').innerHTML.includes('<div class="msg alerta">⚠️ <b>1 etiqueta foi pra Zebra sem a confirmação</b> (CXM-000003) — saíram na Zebra? <span class="acoes"><button onclick="filaIncertas(true)">✅ Saíram</button><button onclick="filaIncertas(false)">🖨️ Não saíram — imprimir de novo</button></span></div>'), 'a pergunta, em cima da fila');
    assert.deepStrictEqual(LPN.pegarDaFila({ aba: 'aba-outra-1', agora: Date.now() + LPN.PEGA_MS + 1000 }).itens, [], 'a em dúvida: nem outra tela pega (nem com o prazo da pega vencido)');
    falha = false; await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual(t.saiu().length, 0, 'nem esta tela manda de novo sem a resposta');
    /* "Não saíram": volta pra fila e sai na próxima — uma vez */
    await t.caixa.filaIncertas(false); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => [x.codigo, !!x.envio, !!x.pego]), LPN.etiqueta('CXM-000003').estado, t.el('msgFila').textContent, t.el('btFilaImp').disabled, t.el('cxmFila').innerHTML.includes('sem a confirmação'), incertas(t)],
      [[['CXM-000003', false, false]], 'fila', '🖨️ CXM-000003: voltaram pra fila — saem na próxima impressão', false, false, [{ codigos: ['CXM-000003'], envios: ['CXM-000003'], saiu: false }]], 'não saíram: de volta na fila');
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().map((x) => x[1]), LPN.fila().itens, LPN.etiqueta('CXM-000003').estado], [['lpn:10x15:CXM-000003'], [], 'impressa'], 'e saiu uma vez'); }
  /* "Saíram": a baixa, e nada vai pra Zebra de novo */
  nasce({ quem: 'lucas', sku: 'P8', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
  { const t = montar({ falhaQZ: () => true }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    await t.caixa.filaIncertas(true); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens, LPN.etiqueta('CXM-000004').estado, t.el('msgFila').textContent, incertas(t)],
      [0, [], 'impressa', '✅ CXM-000004: saíram da fila (impressas)', [{ codigos: ['CXM-000004'], envios: ['CXM-000004'], saiu: true }]], 'saíram: a baixa, sem imprimir de novo'); }
  /* (Codex #1252) DUAS TELAS COM A MESMA PERGUNTA: uma responde e a etiqueta já vai noutra remessa; a resposta velha da outra tela
     não mexe nela (nem "não saíram" — que a soltaria pra uma 3ª tela imprimir de novo —, nem "saíram"), e a tela diz */
  { const c = nasce({ quem: 'lucas', sku: 'P8', pecas: 4, medida: M1, endereco: 'B-01-01-02', empresa: 'good' });
    LPN.pegarDaFila({ aba: 'aba-velha-01', quem: 'diego', agora: Date.now() - LPN.PEGA_MS - 60000 }); LPN.enviarDaFila({ codigos: [c], aba: 'aba-velha-01', envio: 'env-velha-01' });
    const t1 = montar(), t2 = montar(); await folga();
    assert.ok([t1, t2].every((t) => t.el('cxmFila').innerHTML.includes('(' + c + ') — saíram na Zebra?')), 'as duas telas perguntam');
    await t1.caixa.filaIncertas(false); await folga();
    const t3 = montar({ falhaQZ: () => 'trava' }); await folga();
    t3.caixa.filaImprimir(t3.el('btFilaImp')); await folga();
    const nova = () => { const x = LPN.fila().itens.find((i) => i.codigo === c); return x && [x.envio && x.envio.id !== 'env-velha-01', !!x.pego, LPN.etiqueta(c).estado]; };
    assert.deepStrictEqual(nova(), [true, true, 'enviando'], 'a 3ª tela já manda de novo, noutra remessa');
    await t2.caixa.filaIncertas(false); await folga();
    assert.deepStrictEqual([nova(), t2.el('msgFila').textContent], [[true, true, 'enviando'], '⚠️ essa pergunta já tinha resposta em outra tela — a lista foi atualizada'], 'a resposta velha "não saíram": nada, e a tela diz');
    t2.el('cxmFila').innerHTML = ''; await t2.caixa.carregarFila(); assert.ok(!t2.el('cxmFila').innerHTML.includes('sem a confirmação'), 'e a lista dela atualizou');
    const t4 = montar(); await folga(); await t4.caixa.filaImprimir(t4.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t4.saiu().length, nova()], [0, [true, true, 'enviando']], 'nenhuma outra tela manda de novo');
    LPN.tirarDaFila({ codigos: [c] }); }
  /* o QZ fora (a Zebra recusou ANTES de mandar — nada foi): voltam pra fila na hora, sem perguntar */
  { const c5 = nasce({ quem: 'lucas', sku: 'P7', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    const t = montar({ foraQZ: () => true }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => [x.codigo, !!x.envio, !!x.pego]), LPN.etiqueta(c5).estado, t.el('msgFila').textContent, t.el('btFilaImp').disabled, t.el('cxmFila').innerHTML.includes('sem a confirmação')],
      [[[c5, false, false]], 'fila', '⚠️ não imprimiu: o QZ Tray não está aberto — elas continuam na fila', false, false], 'o QZ fora: de volta na fila, sem a pergunta');
    LPN.tirarDaFila({ codigos: [c5] }); }
  /* a marcação da remessa: só as marcadas vão; a que o servidor marcou sem a resposta chegar volta (nada foi pra Zebra) */
  { const c = [nasce({ quem: 'lucas', sku: 'P6', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' }), nasce({ quem: 'lucas', sku: 'P5', pecas: 4, medida: M1, endereco: 'B-01-01-02', empresa: 'good' })];
    let t = montar({ rotas: { '/enderecos-lpn-enviando': (p) => { const r = LPN.enviarDaFila(Object.assign({}, p.corpo, { codigos: p.corpo.codigos.slice(0, 1) })); return [200, r]; } } }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().map((x) => x[1]), LPN.fila().itens.map((x) => [x.codigo, !!x.pego, !!x.envio])], [['lpn:10x15:' + c[0]], [[c[1], false, false]]], 'só a marcada foi pra Zebra; a outra, solta');
    t = montar({ rotas: { '/enderecos-lpn-enviando': (p) => { LPN.enviarDaFila(p.corpo); return [500, { ok: false, erro: 'a resposta se perdeu' }]; } } }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.map((x) => [x.codigo, !!x.envio, !!x.pego]), t.el('msgFila').textContent, t.el('cxmFila').innerHTML.includes('sem a confirmação'), incertas(t).map((x) => [x.codigos, x.saiu, /^env-/.test(x.envio)])],
      [0, [[c[1], false, false]], '⚠️ não imprimiu: a resposta se perdeu — elas continuam na fila', false, [[[c[1]], false, true]]], 'a marcação sem resposta: nada foi pra Zebra — volta (só a daquela remessa)');
    LPN.tirarDaFila({ codigos: [c[1]] }); }
  /* a remessa DESTA tela ainda no ar (a Zebra não respondeu): sem a pergunta, e responder não vale (nem com a lista recarregada) */
  { const c = nasce({ quem: 'lucas', sku: 'P4', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    const t = montar({ falhaQZ: () => 'trava' }); await folga();
    t.caixa.filaImprimir(t.el('btFilaImp')); await folga(); await t.caixa.carregarFila(); await folga();
    await t.caixa.filaIncertas(false); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => [x.codigo, !!x.envio]), t.el('cxmFila').innerHTML.includes('sem a confirmação'), incertas(t)], [[[c, true]], false, []], 'no ar: nem a pergunta, nem a resposta');
    LPN.tirarDaFila({ codigos: [c] }); }
  /* a remessa de OUTRA tela no prazo da pega: ⏳ (ela pode estar imprimindo — "não saíram" agora mandaria de novo); vencido o prazo, a pergunta */
  { const c = nasce({ quem: 'lucas', sku: 'P4', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    LPN.pegarDaFila({ aba: 'aba-de-la-01', quem: 'diego' }); LPN.enviarDaFila({ codigos: [c], aba: 'aba-de-la-01', envio: 'env-de-la-01' });
    const t = montar(); await folga();
    assert.ok(!t.el('cxmFila').innerHTML.includes('sem a confirmação') && linhasFila(t)[0].includes('⏳ imprimindo em outra tela (diego)') && t.el('btFilaImp').disabled, 'a remessa da outra tela: ⏳, sem a pergunta');
    const depois = Date.now() + LPN.PEGA_MS + 1000;
    class D3 extends Date { constructor(...x) { if (x.length) super(...x); else super(depois); } static now() { return depois; } }
    const t2 = montar({ Date: D3 }); await folga();
    assert.ok(t2.el('cxmFila').innerHTML.includes('<b>1 etiqueta foi pra Zebra sem a confirmação</b> (' + c + ')') && t2.el('btFilaImp').disabled, 'a da tela que sumiu (prazo vencido): a pergunta');
    LPN.tirarDaFila({ codigos: [c] }); }
  /* o "Imprimir sozinho": lembrado no navegador; a aba confere a fila a cada 15 s e imprime o que chegou; depois de uma falha, espera 1 minuto */
  { let fora = true, falhaPrint = false, agora = Date.parse('2026-12-10T23:00:00Z'), tentou = 0, nPrint = 0;
    class D extends Date { constructor(...a) { if (a.length) super(...a); else super(agora); } static now() { return agora; } }
    const t = montar({ guardado: { cxm_fila_auto: '1' }, foraQZ: () => (++tentou > 8 ? 'trava' : fora), falhaQZ: () => (++nPrint > 8 ? 'trava' : falhaPrint), Date: D }); await folga();   /* (mandando sem parar, trava: o teste diz quantas foram) */
    assert.strictEqual(LPN.fila().itens.length, 0); tentou = 0;   /* (a tela confere o QZ ao abrir: conta daqui) */
    nasce({ quem: 'lucas', sku: 'P3', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    const c1 = LPN.fila().itens[0].codigo;
    const vig = () => { const v = t.caixa.relogios.filter((x) => x.ms === 15000).slice(-1)[0]; t.caixa.relogios.length = 0; return v.f(); };
    await vig(); await folga();
    assert.deepStrictEqual([t.el('fFilaAuto').checked, t.el('msgFila').textContent, LPN.fila().itens.length, tentou], [true, '⚠️ não imprimiu: o QZ Tray não está aberto — elas continuam na fila', 1, 1], 'ligado (lembrado): tentou UMA vez, e a falha diz');
    fora = false; agora += 30000; await vig(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length], [0, 1], 'menos de 1 minuto depois da falha: não tenta de novo');
    agora += 31000; await vig(); await folga();
    assert.deepStrictEqual([t.saiu(), LPN.fila().itens], [[['Zebra ZD220', 'lpn:10x15:' + c1]], []], 'passou 1 minuto: imprimiu e saiu da fila');
    const c2 = nasce({ quem: 'lucas', sku: 'P2', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    await vig(); await folga();
    assert.deepStrictEqual([t.saiu().map((x) => x[1]), LPN.fila().itens], [['lpn:10x15:' + c1, 'lpn:10x15:' + c2], []], 'a que chegou do celular sai sozinha');
    /* (item 5) no sozinho, o qz.print que falha: em dúvida — nem passado 1 minuto sai de novo; respondido, sai */
    const c3 = nasce({ quem: 'lucas', sku: 'P1', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    falhaPrint = true; await vig(); await folga();
    falhaPrint = false; agora += 61000; await vig(); await folga(); agora += 61000; await vig(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.map((x) => [x.codigo, !!x.envio]), nPrint, t.el('cxmFila').innerHTML.includes('sem a confirmação')], [2, [[c3, true]], 3, true], 'em dúvida: o sozinho não manda de novo (só a pergunta)');
    await t.caixa.filaIncertas(false); await folga();
    assert.deepStrictEqual([t.saiu().map((x) => x[1]).slice(-1), LPN.fila().itens], [['lpn:10x15:' + c3], []], 'não saíram: volta, e o sozinho manda');
    t.el('fFilaAuto').checked = false; t.caixa.filaAutoMudou();
    assert.strictEqual(t.guardado.cxm_fila_auto, '', 'desligar fica lembrado');
    nasce({ quem: 'lucas', sku: 'P0', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    await vig(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length, t.el('cxmFilaN').textContent], [3, 1, '(1)'], 'desligado: só mostra'); }
  { const t = montar({ semArmazenamento: true }); await folga();
    assert.strictEqual(t.el('fFilaAuto').checked, false, 'sem o armazenamento do navegador: desligado, e a tela abre');
    t.el('fFilaAuto').checked = true; t.caixa.filaAutoMudou(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length], [1, 0], 'ligar sem o armazenamento: vale agora (imprime o que esperava)'); }

  /* (Codex #1225) DUAS ABAS com o "Imprimir sozinho": a mesma etiqueta sai UMA vez; a pega por outra tela aparece com ⏳ */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  { const t1 = montar({ guardado: { cxm_fila_auto: '1' } }), t2 = montar({ guardado: { cxm_fila_auto: '1' } }); await folga();
    nasce({ quem: 'lucas', sku: 'P5', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    const v1 = t1.caixa.relogios.find((x) => x.ms === 15000), v2 = t2.caixa.relogios.find((x) => x.ms === 15000);
    await Promise.all([v1.f(), v2.f()]); await folga();
    assert.deepStrictEqual([t1.saiu().length + t2.saiu().length, LPN.fila().itens], [1, []], 'as duas conferiram juntas: saiu uma vez só');
    nasce({ quem: 'lucas', sku: 'P4', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    LPN.pegarDaFila({ aba: 'aba-do-outro-notebook', quem: 'diego' });
    const v3 = t2.caixa.relogios.filter((x) => x.ms === 15000).slice(-1)[0]; await v3.f(); await folga();
    assert.ok(linhasFila(t2)[0].includes('⏳ imprimindo em outra tela (diego)') && t2.el('btFilaImp').disabled && t1.saiu().length + t2.saiu().length === 1, 'a pega por outra tela: ⏳, e esta não manda: ' + JSON.stringify(linhasFila(t2)));
    /* o relógio desta tela adiantado (ela acha que o prazo da outra venceu; o servidor, não): pede UMA vez e espera — não fica pedindo */
    let agora2 = Date.now() + LPN.PEGA_MS + 60000;
    class D2 extends Date { constructor(...x) { if (x.length) super(...x); else super(agora2); } static now() { return agora2; } }
    let nPega = 0;
    const t3 = montar({ guardado: { cxm_fila_auto: '1' }, Date: D2, rotas: { '/enderecos-lpn-pegar': (q) => { if (++nPega > 5) return 'trava'; const r = LPN.pegarDaFila(Object.assign({}, q.corpo, { quem: 'notebook' })); return [r.ok ? 200 : 400, r]; } } }); await folga();
    const pegas = () => t3.pedidos.filter((q) => q.caminho === '/enderecos-lpn-pegar').length;
    assert.deepStrictEqual([pegas(), t3.saiu().length, t3.el('msgFila').textContent], [1, 0, '⏳ as etiquetas da fila estão sendo impressas em outra tela'], 'pegou nada: diz, e não pede de novo');
    const v4 = t3.caixa.relogios.filter((x) => x.ms === 15000).slice(-1)[0]; await v4.f(); await folga();
    assert.strictEqual(pegas(), 1, 'no próximo tique (menos de 1 minuto): ainda espera'); }

  /* (Codex #1225) a fila grande vai pra Zebra em PEDAÇOS: o 2º falhando no qz.print, a do 1º já saiu — a baixa dela; (item 5) a do pedaço
     que falhou fica em dúvida (pode ter saído); a que não foi volta; nenhuma sai duas vezes */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  { const cods = [1, 2, 3].map((i) => nasce({ quem: 'lucas', sku: 'G' + i, pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' }));
    let n = 0; const t = montar({ zplGrande: 1300000, falhaQZ: () => ++n === 2 }); await folga();
    const so = () => t.saiu().map((s) => s[1].split('^FX')[0]), baixas = () => t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-impressas').map((p) => p.corpo);
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([so(), baixas(), LPN.fila().itens.map((x) => [x.codigo, !!x.pego, !!x.envio]), t.el('msgFila').textContent],
      [['lpn:10x15:' + cods[0]], [{ codigos: [cods[0]] }], [[cods[1], true, true], [cods[2], false, false]], '⚠️ 1 saiu (' + cods[0] + '); a Zebra não confirmou ' + cods[1] + ' (a impressora não respondeu) — confira se saíram e responda acima (não saem de novo sozinhas)'],
      'a Zebra parou no 2º pedaço: a baixa da que saiu; a do pedaço que falhou em dúvida; a que não foi, solta');
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([so(), LPN.fila().itens.map((x) => x.codigo)], [['lpn:10x15:' + cods[0], 'lpn:10x15:' + cods[2]], [cods[1]]], 'de novo: só a que não foi — a em dúvida espera a resposta');
    await t.caixa.filaIncertas(false); await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([so(), LPN.fila().itens], [cods.map((c, i) => 'lpn:10x15:' + cods[[0, 2, 1][i]]), []], 'respondido: cada uma saiu UMA vez'); }
  /* o QZ caiu no meio (o 2º pedaço nem foi): a baixa da que saiu, as outras voltam — sem pergunta */
  { const cods = [1, 2, 3].map((i) => nasce({ quem: 'lucas', sku: 'H' + i, pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' }));
    let n = 0; const t = montar({ zplGrande: 1300000, foraQZ: () => ++n === 2 }); await folga(); n = 0;   /* (a conferida do QZ ao abrir não conta) */
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.map((x) => [x.codigo, !!x.pego, !!x.envio]), t.el('msgFila').textContent, t.el('cxmFila').innerHTML.includes('sem a confirmação')],
      [1, [[cods[1], false, false], [cods[2], false, false]], '⚠️ 1 de 3 enviada(s) pra Zebra (' + cods[0] + '); as outras não: o QZ Tray não está aberto — continuam na fila', false], 'o QZ caiu no meio: voltam');
    assert.deepStrictEqual(incertas(t).map((x) => [x.codigos, x.saiu, /^env-/.test(x.envio)]), [[[cods[1], cods[2]], false, true]], 'devolvidas só as desta remessa');
    LPN.tirarDaFila({ codigos: cods }); }
  /* a baixa falhou depois de imprimir: esta tela não manda de novo pra Zebra — dá a baixa antes de pegar */
  { const c = nasce({ quem: 'lucas', sku: 'G4', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    let falhaBaixa = 2;
    const t = montar({ rotas: { '/enderecos-lpn-impressas': (p) => { if (falhaBaixa-- > 0) return [500, { ok: false, erro: 'o servidor não gravou' }]; const r = LPN.tirarDaFila(p.corpo); return [r.ok ? 200 : 400, r]; } } }); await folga();
    const baixas = () => t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-impressas').map((p) => p.corpo), pegas = () => t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-pegar').length;
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().map((s) => s[1]), LPN.fila().itens.map((x) => x.codigo), t.el('msgFila').textContent, t.el('cxmFila').innerHTML.includes('sem a confirmação')], [['lpn:10x15:' + c], [c], '⚠️ 1 enviada(s) pra Zebra, mas não saíram da fila (o servidor não gravou) — esta tela tira na próxima, sem mandar de novo', false],
      'a baixa falhou: diz, e a etiqueta fica na fila (sem a pergunta: esta tela sabe que saiu)');
    assert.strictEqual(t.el('btFilaImp').disabled, false, 'a baixa pendente reabilita o botão (Codex #1252: o imprimir dá a baixa, sem mandar de novo)');
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length, pegas(), t.el('msgFila').textContent], [1, 1, 1, '⚠️ 1 enviada(s) pra Zebra, mas não saíram da fila (o servidor não gravou) — esta tela tira na próxima, sem mandar de novo'],
      'a baixa falhou de novo: nem pega, nem imprime');
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens, baixas(), t.el('msgFila').textContent], [1, [], [{ codigos: [c] }, { codigos: [c] }, { codigos: [c] }], '✅ saíram da fila as que já tinham ido pra Zebra: ' + c],
      'o servidor voltou: a baixa, sem imprimir de novo'); }
  /* (Codex #1252) a baixa que falhou: o "Imprimir sozinho" tenta de novo sozinho (passado o minuto) — sem a tela ficar presa nem mandar pra Zebra de novo */
  { const c = nasce({ quem: 'lucas', sku: 'G3', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    let falhaBaixa = true, agora = Date.parse('2026-12-11T10:00:00Z');
    class D extends Date { constructor(...a) { if (a.length) super(...a); else super(agora); } static now() { return agora; } }
    const t = montar({ guardado: { cxm_fila_auto: '1' }, Date: D, rotas: { '/enderecos-lpn-impressas': (p) => { if (falhaBaixa) return [500, { ok: false, erro: 'o servidor não gravou' }]; const r = LPN.tirarDaFila(p.corpo); return [r.ok ? 200 : 400, r]; } } }); await folga();
    const vig = () => { const v = t.caixa.relogios.filter((x) => x.ms === 15000).slice(-1)[0]; t.caixa.relogios.length = 0; return v.f(); };
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.map((x) => x.codigo), t.el('btFilaImp').disabled], [1, [c], false], 'a baixa falhou: a etiqueta ficou na fila e o botão continua ligado');
    falhaBaixa = false; agora += 61000; await vig(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens], [1, []], 'o sozinho dá a baixa pendente (sem mandar pra Zebra de novo)');
    /* a que saiu da fila por outro caminho (a baixa veio de outra tela): o botão não fica ligado esperando por ela */
    const c2 = nasce({ quem: 'lucas', sku: 'G4', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' });
    falhaBaixa = true; t.el('fFilaAuto').checked = false; await t.caixa.carregarFila(); await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => x.codigo), t.el('btFilaImp').disabled], [[c2], false]);
    LPN.tirarDaFila({ codigos: [c2], impressas: true }); await t.caixa.carregarFila();
    assert.deepStrictEqual([t.el('btFilaImp').disabled, t.saiu().length], [true, 2], 'a baixa veio por outro caminho: o botão desliga'); }

  _fim = true;
  console.log('ok — 🔖 a caixa nasce no 📍 Mapeamento (v149): o código e a fila 🖨️; recusada, o número volta; as duas empresas; a fila no notebook: imprimir todas, a falha, o imprimir sozinho; (item 5) a remessa em dúvida não sai de novo sozinha');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
