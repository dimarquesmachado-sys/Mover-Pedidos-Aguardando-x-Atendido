'use strict';
/* 15/12 — 🧱 QUANTO CABE NA POSIÇÃO, no 📍 Mapeamento (passo 6b2 — docs/NORTE-ESTOQUE-INTELIGENTE.md): a conta de cada item em caixa
   master de uma posição (lib/galpao-palete › capacidadeDoItem), a rota /localizacao-ver que a manda e o selo da tela. O dono: "evitar
   … fazer perder espaço deixando uma caixa só onde cabem 20". Pelas peças de produção (a planta, as medidas, a contagem, a rota). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-cap-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const PL = require('../lib/galpao-palete');
const GM = require('../lib/galpao-medidas');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-local');

const CX = { l: 40, a: 30, p: 30 };
const AG = Date.parse('2026-12-15T12:00:00Z');

(async () => {
  /* a A-02 (porta-palete de 2 paletes, vão 229) com a folga até o ferro medida: o último nível tem 120 de livre → carga 95,6 */
  assert.ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 120 }] }, 'teste', AG).ok);
  const med = GM.todas().medidas, A02 = med['A-02'], TOPO = A02.niveis, POS = 'A-02-' + String(TOPO).padStart(2, '0') + '-01';

  /* ═══ capacidadeDoItem ═══ */
  /* sem código, com a 📏 da posição: a caixa dela; `tem` = as peças ÷ as peças por caixa (fechando em caixas inteiras) */
  { const c = PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: true, por_caixa: 3, medida: CX });
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.fonte, c.tem, c.caixa], [30, 3, 10, 'posicao', 8, CX], JSON.stringify(c)); }
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 25, master: true, por_caixa: 3, medida: CX }).tem, null, 'não fecha em caixas inteiras: sem `tem`');
  /* sem a da posição: a última conhecida do produto — sem `tem` (não se sabe se a desta posição é igual) */
  { const c = PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: true, por_caixa: 3 }, { por_caixa: 3, medida: CX });
    assert.deepStrictEqual([c.caixas, c.fonte, c.tem], [30, 'produto', null]); }
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: true, por_caixa: 3 }, { por_caixa: 3 }), null, 'sem medida nenhuma: nada');
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: true, por_caixa: 3 }, null), null);
  /* a posição prefere a 📏 dela à do produto */
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: true, por_caixa: 3, medida: CX }, { medida: { l: 60, a: 60, p: 60 } }).fonte, 'posicao');
  /* COM CÓDIGO: as caixas dele, cada uma com a medida dela (o registro) — iguais (até 0,5 cm): a conta, e `tem` = quantas caixas */
  { const cs = [{ codigo: 'CXM-000001', pecas: 3, medida: CX }, { codigo: 'CXM-000002', pecas: 3, medida: { l: 40.5, a: 29.5, p: 30 } }];
    const c = PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 6, master: true, lpn: ['CXM-000001', 'CXM-000002'], caixas: cs });
    assert.deepStrictEqual([c.caixas, c.fonte, c.tem, c.caixa], [30, 'caixas', 2, CX], 'iguais até 0,5 cm: ' + JSON.stringify(c)); }
  /* de medidas diferentes, alguma sem medida, ou as caixas que não vieram: sem conta (a soma de tamanhos diferentes não diz nada) */
  for (const cs of [[{ medida: CX }, { medida: { l: 41, a: 30, p: 30 } }], [{ medida: CX }, { medida: null }], [{ medida: CX }, null], [{ medida: CX }], undefined]) {
    assert.deepStrictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 6, lpn: ['CXM-000001', 'CXM-000002'], caixas: cs }, { medida: CX }), { caixas: null, motivo: 'caixas_diferentes' }, JSON.stringify(cs));
  }
  /* a peça solta SEM a medida da embalagem dela: não é contada (mesmo com a caixa master do produto conhecida) */
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24, master: false }, { medida: CX }), null);
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 24 }, { medida: CX }), null);
  /* 16/12 — A PEÇA SOLTA NA CAIXA DELA (o dono: "Marteletes, plantadeiras, tem mtos itens q vem só a caixa unitaria sem estar em
     caixa mae"): com a medida da embalagem de uma peça (a do Bling), cada peça é uma caixa — `fonte: 'unidade'`, `tem` = as peças */
  const PECA = { l: 50, a: 20, p: 25 };   /* (camada 103 × 125 → 2 × 5 = 10; 95,6 de carga → 4 camadas de 20 = 40) */
  { const c = PL.capacidadeDoItem(med, POS, { sku: 'MARTELETE', qtd: 12, master: false }, null, undefined, PECA);
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.fonte, c.tem, c.caixa], [40, 4, 10, 'unidade', 12, PECA], JSON.stringify(c)); }
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 12 }, null, undefined, PECA).fonte, 'unidade', 'sem o master: é solta');
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 2.5 }, null, undefined, PECA).tem, null, 'peças que não são inteiras: sem `tem`');
  for (const pc of [null, {}, { l: 50, a: 20 }, { l: 0, a: 20, p: 25 }]) assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 12 }, null, undefined, pc), null, 'sem a medida da peça: nada — ' + JSON.stringify(pc));
  /* a caixa master (com ou sem código) nunca vira conta da peça: ela vem em caixa mãe */
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 12, master: true, por_caixa: 3 }, null, undefined, PECA), null, 'master sem a medida da caixa: nada (nunca a da peça)');
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 12, master: true, por_caixa: 3, medida: CX }, null, undefined, PECA).fonte, 'posicao');
  assert.strictEqual(PL.capacidadeDoItem(med, POS, { sku: 'M', qtd: 6, lpn: ['CXM-000001'], caixas: [{ medida: CX }] }, null, undefined, PECA).fonte, 'caixas');
  /* a posição fora do galpão medido: endereço inválido, prédio fora da planta, nível sem medida → nada */
  assert.strictEqual(PL.capacidadeDoItem(med, 'lixo', { master: true, medida: CX }), null);
  assert.strictEqual(PL.capacidadeDoItem(med, 'Z-99-01-01', { master: true, medida: CX }), null);
  assert.strictEqual(PL.capacidadeDoItem(med, 'A-02-01-01', { master: true, medida: CX }), null, 'o nível 01 da A-02 ainda sem a altura das longarinas: nada');
  assert.strictEqual(PL.capacidadeDoItem(med, 'A-02-' + String(TOPO + 1).padStart(2, '0') + '-01', { master: true, medida: CX }), null, 'nível que o prédio não tem');
  assert.strictEqual(PL.capacidadeDoItem(null, POS, { master: true, medida: CX }), null, 'sem as medidas: nada');
  /* a caixa que não cabe: 0, com o porquê (a tela diz "não cabe") */
  { const c = PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 2, master: true, por_caixa: 2, medida: { l: 100, a: 100, p: 100 } });
    assert.deepStrictEqual([c.caixas, c.limitado_por, c.tem], [0, 'altura', 1], 'mais alta que o lugar de todo jeito'); }
  /* (D4, 16/12) a que em pé não cabe e deitada cabe: vale a deitada — o estoquista arruma do jeito que cabe */
  { const c = PL.capacidadeDoItem(med, POS, { sku: 'X', qtd: 2, master: true, por_caixa: 2, medida: { l: 40, a: 120, p: 30 } });
    assert.deepStrictEqual([c.caixas > 0, c.sentido, c.tem], [true, 'deitada', 1], JSON.stringify(c)); }
  /* o NÍVEL DE CHAPA: sem número, com o motivo (a tela não diz nada) */
  { const ch = JSON.parse(JSON.stringify(med));
    const n = ch['A-02'].niveis_med.find((x) => x.nivel === TOPO); n.aptos = 1;
    assert.deepStrictEqual(PL.capacidadeDoItem(ch, POS, { master: true, medida: CX }), { caixas: null, motivo: 'chapa' }); }

  /* ═══ a rota /localizacao-ver ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: TOPO, aptos: 2 }).enderecos, 'x');
  const cache = path.join(tmp, 'girassol'), est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  assert.ok(est.definir({ endereco: POS, sku: 'DISCO', qtd: 24, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);
  assert.ok(est.definir({ endereco: POS, sku: 'LIXA', qtd: 5, master: false, quem: 'lucas', agora: AG }).ok);
  let defeito = false, medidasQuebram = false, vizinha = null;
  const ctx = { prefixo: '/girassol-backup-offline', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: cache,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
    MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo,
    validarSessao: (c) => (c === 'ok' ? { nome: 'lucas' } : null), json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: () => defeito, vizinha: () => vizinha };
  const h = R.criar(ctx);
  const ver = async (cod) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: 'ok' } }, res, new URL('http://x/girassol-backup-offline/localizacao-ver?codigo=' + cod), 'GET'); return res; };
  const todasOrig = GM.todas;
  GM.todas = function () { if (medidasQuebram) throw new Error('arquivo'); return todasOrig.apply(this, arguments); };
  /* (16/12) a tabela do Bling guardada, com a medida da embalagem da LIXA (a peça solta na caixa dela) */
  require('../lib/galpao-catalogo').importar(cache, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'],
    ['77', 'LIXA', '50', '20', '25', 'Centímetro'], ['78', 'DISCO', '1', '1', '1', 'Centímetro']], { quando: AG });
  let r = await ver(POS);
  const it = (sku) => r.o.itens.find((x) => x.sku === sku);
  assert.strictEqual(r.st, 200);
  assert.deepStrictEqual([it('DISCO').capacidade.caixas, it('DISCO').capacidade.tem, it('DISCO').capacidade.fonte], [30, 8, 'posicao'], 'o item em caixa master leva quanto cabe aqui: ' + JSON.stringify(it('DISCO')));
  assert.deepStrictEqual([it('LIXA').capacidade.fonte, it('LIXA').capacidade.caixas, it('LIXA').capacidade.tem], ['unidade', 40, 5],
    '(16/12) a peça solta conta pela embalagem dela (a medida do Bling): ' + JSON.stringify(it('LIXA').capacidade));
  assert.strictEqual(it('DISCO').capacidade.fonte, 'posicao', 'a caixa master usa a dela, nunca a da peça do Bling');
  assert.ok(!('caixas' in it('DISCO')) && !('caixas' in it('LIXA')), 'as caixas de cada uma (só pra conta) não vão pra tela');
  /* (16/12) QUANTO A POSIÇÃO ESTÁ CHEIA, com todos os itens dela: 8 de 30 + 5 de 40 = 0,267 + 0,125 */
  assert.deepStrictEqual(r.o.ocupacao, { ocupacao: 0.392, motivo: null });
  /* com a outra empresa do galpão: o que ela tem na posição entra na conta; sem a resposta dela, não se diz */
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async (q, rota) => (rota === '/localizacao-ver'
    ? { st: 200, corpo: { ok: true, endereco: r.o.endereco, codigo: POS, itens: [{ sku: 'V', qtd: 2, capacidade: { caixas: 10, tem: 2, fonte: 'posicao' } }], ocupacao: { ocupacao: 0.2, motivo: null } } }
    : { st: 200, corpo: { ok: true } }) } };
  { const rv = await ver(POS);
    assert.deepStrictEqual([rv.o.itens.length, rv.o.ocupacao], [3, { ocupacao: 0.592, motivo: null }], 'as duas empresas: + 2 de 10'); }
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'caiu' } }) } };
  assert.deepStrictEqual((await ver(POS)).o.ocupacao, { ocupacao: null, motivo: 'sem_vizinha' }, 'sem a outra empresa: pode ter o dela na posição');
  vizinha = null;
  /* a caixa conhecida do produto (sem a 📏 desta posição): a conta com ela, `fonte: 'produto'` */
  assert.ok(est.definir({ endereco: 'A-02-' + String(TOPO).padStart(2, '0') + '-02', sku: 'TAMPA', qtd: 4, master: true, por_caixa: 2, medida: CX, quem: 'lucas', agora: AG }).ok);
  { const d = JSON.parse(fs.readFileSync(path.join(cache, 'galpao-estoque.json'), 'utf8'));
    d.itens[POS].TAMPA = Object.assign({}, d.itens['A-02-' + String(TOPO).padStart(2, '0') + '-02'].TAMPA, { endereco: POS });
    delete d.itens[POS].TAMPA.medida;
    fs.writeFileSync(path.join(cache, 'galpao-estoque.json'), JSON.stringify(d)); }
  r = await ver(POS);
  assert.deepStrictEqual([it('TAMPA').capacidade.fonte, it('TAMPA').capacidade.tem], ['produto', null], JSON.stringify(it('TAMPA')));
  assert.deepStrictEqual(r.o.ocupacao, { ocupacao: null, motivo: 'sem_quantas' }, 'um item sem saber quantas caixas: a posição sem conta');
  /* a tabela que estoura: a posição abre do mesmo jeito, a peça sem conta */
  { const CATm = require('../lib/galpao-catalogo'), orig = CATm.medidaDaPeca;
    CATm.medidaDaPeca = () => { throw new Error('tabela'); };
    try { r = await ver(POS); } finally { CATm.medidaDaPeca = orig; }
    assert.deepStrictEqual([r.st, 'capacidade' in it('LIXA'), it('DISCO').capacidade.fonte], [200, false, 'posicao'], 'a tabela que estoura: sem a conta da peça'); }
  /* a peça solta sem a medida na tabela: sem conta */
  assert.ok(est.definir({ endereco: POS, sku: 'ROLO', qtd: 3, master: false, quem: 'lucas', agora: AG }).ok);
  r = await ver(POS);
  assert.ok(!('capacidade' in it('ROLO')), 'sem a medida da peça: nada');
  /* a área de defeito: não é lugar de guardar — sem a conta */
  defeito = true; r = await ver(POS); defeito = false;
  assert.ok(r.o.itens.every((x) => !('capacidade' in x)) && !('ocupacao' in r.o), 'defeito: nada');
  /* as medidas que não leem: a posição abre do mesmo jeito, sem a conta (nunca um número inventado) */
  medidasQuebram = true; r = await ver(POS); medidasQuebram = false;
  assert.deepStrictEqual([r.st, r.o.itens.length, r.o.itens.some((x) => 'capacidade' in x)], [200, 4, false]);
  /* COM CÓDIGO: o doEndereco com as caixas (a de cada uma) e a conta pelas caixas dela */
  { const P2 = 'A-02-' + String(TOPO).padStart(2, '0') + '-02';
    let t = AG; const gc = (o) => est.guardarCaixa(Object.assign({ quem: 'lucas', agora: (t += 1000) }, o));
    for (const c of ['CXM-000101', 'CXM-000102']) assert.ok(gc({ caixa: c, endereco: P2, conteudo: { sku: 'BALDE', pecas: 4, medida: CX } }).ok, c);
    const de = est.doEndereco(P2, { caixas: true }).itens.find((x) => x.sku === 'BALDE');
    assert.deepStrictEqual(de.caixas, [{ codigo: 'CXM-000101', pecas: 4, medida: CX }, { codigo: 'CXM-000102', pecas: 4, medida: CX }], 'cada caixa com as peças e a medida dela');
    assert.ok(!('caixas' in est.doEndereco(P2).itens.find((x) => x.sku === 'BALDE')), 'sem a opção, como antes');
    r = await ver(P2);
    assert.deepStrictEqual([it('BALDE').capacidade.fonte, it('BALDE').capacidade.tem, it('BALDE').capacidade.caixas, 'caixas' in it('BALDE')], ['caixas', 2, 30, false], JSON.stringify(it('BALDE')));
    /* uma caixa de outro tamanho na mesma posição: sem conta de tamanho (a tela não diz nada) */
    assert.ok(gc({ caixa: 'CXM-000103', endereco: P2, conteudo: { sku: 'BALDE', pecas: 4, medida: { l: 50, a: 30, p: 30 } } }).ok);
    r = await ver(P2);
    assert.deepStrictEqual(it('BALDE').capacidade, { caixas: null, motivo: 'caixas_diferentes' }); }
  /* o nível sem medida: sem a conta */
  assert.ok(est.definir({ endereco: 'A-02-01-01', sku: 'DISCO', qtd: 3, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);
  r = await ver('A-02-01-01');
  assert.ok(!('capacidade' in it('DISCO')), 'nível sem medida: nada');
  GM.todas = todasOrig;

  /* ═══ o selo da tela (o capTag do Mapeamento, rodado do HTML de produção) ═══ */
  { const vm = require('vm');
    const html = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
    const ini = html.indexOf('const CAP_PORQUE'), fim = html.indexOf('const deCaixa = ');
    assert.ok(ini > 0 && fim > ini, 'o capTag está na tela');
    const cx = { MedidaCaixa: require('../lib/checkout/painel/caixa-medida-galpao.js'), esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;') };
    vm.createContext(cx); vm.runInContext(html.slice(ini, fim) + ';this.capTag = capTag; this.ocupacaoTag = ocupacaoTag;', cx);
    const T = (c, varios) => cx.capTag(c, varios);
    assert.strictEqual(T({ caixas: 222, tem: 4801, fonte: 'unidade', camadas: 1, por_camada: 222, impossivel: true }), '', '01/01: a medida da embalagem não diz quanto cabe da peça — nada de "cabem 222 · tem 4801"');
    /* (16/12) com mais de um produto na posição, o "cabem" de cada um some (só o "não cabe aqui" fica); o quanto a posição está
       cheia vai no alto (o dono: "essa informação boiando la qdo tem mais várias outras caixas na posicao, nao vale de nada") */
    assert.strictEqual(T({ caixas: 4250, camadas: 50, por_camada: 85, limitado_por: null, caixa: CX, fonte: 'unidade', tem: 88 }, true), '');
    assert.strictEqual(T({ caixas: 40, camadas: 3, por_camada: 10, limitado_por: null, caixa: CX, fonte: 'posicao', tem: 27, calculada: 30, ja_coube: { caixas: 40 } }, true), '', 'nem o já coube');
    assert.strictEqual(T({ caixas: 0, limitado_por: 'altura', caixa: CX, fonte: 'posicao', tem: 1 }, true),
      '<span class="tag-cap nao" title="a caixa 40 × 30 × 30 cm não cabe nesta posição: a caixa é mais alta que o lugar">🧱 não cabe aqui</span>', 'o que não cabe continua dito');
    const O = (o) => cx.ocupacaoTag(o);
    assert.strictEqual(O({ ocupacao: 0.132, motivo: null }), '<span class="tag-cap" title="pela conta das medidas: a soma de quanto cada produto ocupa do que caberia dele sozinho">🧱 13% cheia</span>');
    assert.strictEqual(O({ ocupacao: 1, motivo: null }).includes('🧱 100% cheia'), true);
    assert.strictEqual(O({ ocupacao: 1.2, motivo: null }), '<span class="tag-cap nao" title="pela conta das medidas, o que está aqui passa do que cabe: confira a medida da posição, a das caixas ou a contagem">🧱 120% cheia</span>');
    for (const nada of [null, undefined, { ocupacao: null, motivo: 'sem_medida' }, { ocupacao: null, motivo: 'sem_vizinha' }, { ocupacao: -1 }, { ocupacao: '0.5' }]) assert.strictEqual(O(nada), '', JSON.stringify(nada));
    assert.ok(html.includes("(it.length > 1 ? ocupacaoTag(atual.ocupacao) : '')") && html.includes('capTag(x.capacidade, it.length > 1)'), 'a tela usa os dois: a ocupação no alto e o selo de cada item só sozinho');
    assert.strictEqual((html.match(/atual = \{ endereco/g) || []).length, 3, 'os lugares que montam a posição aberta (se mudar, conferir a ocupação nele)');
    assert.strictEqual((html.match(/ocupacao: j\.ocupacao \|\| null \}; escolhido = null;/g) || []).length, 3, 'a ocupação guardada ao abrir, ao recarregar depois de gravar e ao atualizar sozinha');
    assert.strictEqual(T({ caixas: 30, camadas: 3, por_camada: 10, limitado_por: null, caixa: CX, fonte: 'posicao', tem: 8 }),
      '<span class="tag-cap" title="3 camadas de 10, em pé · a caixa 40 × 30 × 30 cm">🧱 cabem 30 caixas · tem 8</span>');
    assert.strictEqual(T({ caixas: 1, camadas: 1, por_camada: 1, limitado_por: null, caixa: CX, fonte: 'produto', tem: null }),
      '<span class="tag-cap" title="1 camada de 1, em pé · a caixa 40 × 30 × 30 cm (a última medida do produto)">🧱 cabem 1 caixa</span>');
    /* (D4, 16/12) do jeito que cabe mais: a deitada que vale diz "deitada" no título; o número é um só */
    assert.strictEqual(T({ caixas: 20, camadas: 2, por_camada: 10, limitado_por: null, caixa: CX, fonte: 'caixas', tem: 2, sentido: 'deitada', outro: { sentido: 'em_pe', caixas: 18, camadas: 3, por_camada: 6 } }),
      '<span class="tag-cap" title="2 camadas de 10, deitada · a caixa 40 × 30 × 30 cm">🧱 cabem 20 caixas · tem 2</span>');
    assert.strictEqual(T({ caixas: 0, limitado_por: 'altura', caixa: CX, fonte: 'posicao', tem: 1 }),
      '<span class="tag-cap nao" title="a caixa 40 × 30 × 30 cm não cabe nesta posição: a caixa é mais alta que o lugar">🧱 não cabe aqui</span>');
    assert.strictEqual(T({ caixas: 8, camadas: 1, por_camada: 8, limitado_por: null, caixa: CX, fonte: 'posicao', tem: null, sentido: 'deitada', outro: { sentido: 'em_pe', caixas: 0, camadas: 0, por_camada: 10 } }),
      '<span class="tag-cap" title="1 camada de 8, deitada · a caixa 40 × 30 × 30 cm">🧱 cabem 8 caixas</span>', 'em pé não cabe, deitada cabe: cabem 8');
    assert.strictEqual(T({ caixas: 16, camadas: 2, por_camada: 10, limitado_por: 'peso', caixa: CX, fonte: 'posicao', tem: null }),
      '<span class="tag-cap" title="2 camadas de 10, em pé · a caixa 40 × 30 × 30 cm · limitado pelo peso">🧱 cabem 16 caixas</span>');
    /* (16/12) a peça solta na caixa dela: em unidades, pela medida do Bling */
    assert.strictEqual(T({ caixas: 40, camadas: 4, por_camada: 10, limitado_por: null, caixa: { l: 50, a: 20, p: 25 }, fonte: 'unidade', tem: 12 }),
      '<span class="tag-cap" title="4 camadas de 10, em pé · a caixa do produto 50 × 20 × 25 cm (medida do Bling)">🧱 cabem 40 un. · tem 12</span>');
    assert.strictEqual(T({ caixas: 592, camadas: 4, por_camada: 148, limitado_por: null, caixa: { l: 28, a: 3, p: 23 }, fonte: 'unidade', tem: 5, sentido: 'deitada', outro: { sentido: 'em_pe', caixas: 558, camadas: 31, por_camada: 18 } }),
      '<span class="tag-cap" title="4 camadas de 148, deitada · a caixa do produto 28 × 3 × 23 cm (medida do Bling)">🧱 cabem 592 un. · tem 5</span>', 'a peça deitada: também em un.');
    for (const nada of [null, undefined, { caixas: null, motivo: 'chapa' }, { caixas: null, motivo: 'caixas_diferentes' }]) assert.strictEqual(T(nada), '', JSON.stringify(nada));
    /* (16/12, passo 6c3) o que JÁ COUBE passou da conta: "já couberam N"; cortado por uma trava, "cabem N" e o porquê */
    assert.strictEqual(T({ caixas: 40, camadas: 3, por_camada: 10, limitado_por: null, caixa: CX, fonte: 'posicao', tem: 27, calculada: 30, ja_coube: { caixas: 40, endereco: 'A-02-06-02', contado_em: '2026-12-15T13:00:00Z' } }),
      '<span class="tag-cap" title="a equipe já guardou 40 num lugar de mesma medida (A-02-06-02, contada 15/12); a conta das medidas dá 30 · a caixa 40 × 30 × 30 cm">🧱 já couberam 40 caixas · tem 27</span>');
    assert.strictEqual(T({ caixas: 35, camadas: 3, por_camada: 10, limitado_por: 'peso', caixa: CX, fonte: 'caixas', tem: null, calculada: 30, ja_coube: { caixas: 40, endereco: null, contado_em: null } }),
      '<span class="tag-cap" title="a equipe já guardou 40 num lugar de mesma medida; a conta das medidas dá 30 · a caixa 40 × 30 × 30 cm · limitado pelo peso">🧱 cabem 35 caixas</span>', 'cortado pelo peso');
    assert.strictEqual(T({ caixas: 33, por_camada: 10, limitado_por: 'empilhamento', fonte: 'posicao', tem: 1, calculada: 30, ja_coube: { caixas: 40, endereco: 'A-02-06-02', contado_em: 'lixo' } }),
      '<span class="tag-cap" title="a equipe já guardou 40 num lugar de mesma medida (A-02-06-02); a conta das medidas dá 30 · limitado pelo empilhamento">🧱 cabem 33 caixas · tem 1</span>', 'a data que não lê: sem a data');
    assert.ok(html.includes("capTag(x.capacidade, it.length > 1) + '</div>'"), 'o selo vai na linha do "contado dia", depois da 📏');
    assert.ok(html.includes('@media (max-width:360px){.tag-cap{white-space:normal}}'), 'no celular estreito (320 px) o selo quebra dentro dele, sem vazar a tela (visto no print)');
  }

  console.log('✅ teste-galpao-capacidade-posicao: OK');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
