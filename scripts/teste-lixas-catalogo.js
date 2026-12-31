'use strict';
/* 31/12/2026 — o CATÁLOGO do robô das lixas num lugar só (lib/lixas-catalogo): o do código mais o que a tela Criar kits cadastra em disco. O dono: "Lembro q pra associar
   quais sku tinha o a combinar … eu passei anúncio por anúncio aqui no claude. Só q seria mto mais facil se eu criando os kits, marcar a variação extra A COMBINAR e o
   sistema ja saber". Roda o módulo de produção, e os dois leitores de produção (o robô, lixas-combinar/lixasService, e a trava da nota, lib/fiscal/lixas-a-combinar);
   só o arquivo em disco é de mentira (uma pasta temporária). Marcador estável [LIXAS-CATALOGO]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'lixas-cat-')), ARQ_TELA = path.join(pasta, 'sub', 'catalogo-da-tela.json');
process.env.LIXAS_CATALOGO_DA_TELA = ARQ_TELA;
const CAT = require('../lib/lixas-catalogo'), SERVICO = require('../lixas-combinar/lixasService'), FISCAL = require('../lib/fiscal/lixas-a-combinar'), ML = require('../auto-mensagens/mlApi');
/* 31/12/2026 — o dono: "pra economizar letras, o final, pode ser também 100-225x275-SECO-COMBINAR ao invés de 100-225x275-SECO-A-COMBINAR?": "COMBINAR" como um pedaço inteiro */
const CURTOS = ['100-225x275-SECO-COMBINAR', 'combinar-100-lisa', 'X_Combinar.Y', '100-AE-8F-180mm-COMBINAR'];
const calado = console.log, erroDe = console.error; console.log = () => {}; const erros = []; console.error = (...a) => { erros.push(a.join(' ')); };
const doCodigo = JSON.parse(fs.readFileSync(CAT.ARQ, 'utf8')).catalogo, UM_DO_CODIGO = Object.keys(doCodigo)[0];
const noDisco = () => JSON.parse(fs.readFileSync(ARQ_TELA, 'utf8')).catalogo;
const zera = () => { try { fs.rmSync(path.dirname(ARQ_TELA), { recursive: true, force: true }); } catch (e) { /* não existia */ } CAT.esquecer(); erros.length = 0; };
const BOM = { sku: '100-LIXA-A-COMBINAR', pai: '10-LIXA', lixasPorKit: 100, porPacote: 10, descricao: '  9 polegadas   Lisa ' };

(async () => {
  /* o arquivo é o da variável (em produção, o disco do serviço) — conferido ANTES de qualquer gravação: este teste nunca escreve fora da pasta dele */
  assert.strictEqual(CAT.arquivoDaTela(), ARQ_TELA); { const v = process.env.LIXAS_CATALOGO_DA_TELA; delete process.env.LIXAS_CATALOGO_DA_TELA; try { assert.strictEqual(CAT.arquivoDaTela(), '/data/lixas-combinar/catalogo-da-tela.json'); } finally { process.env.LIXAS_CATALOGO_DA_TELA = v; } }
  assert.strictEqual(CAT.arquivoDaTela(), ARQ_TELA);

  /* ── o grão, como o robô lê: o último número do texto ── */
  assert.deepStrictEqual(['GRÃO:g24', '10-lisa-125mm-80', 'GRÃO: 100', '100 X Lixas Disco 225mm 9 Polegadas GRÃO:120', 'GRÃO:A COMBINAR', '', null, 'g1500'].map(CAT.extrairGrao), ['24', '80', '100', '120', null, null, null, '1500']);
  /* a definição é UMA: o robô usa a do catálogo */
  { const fonte = fs.readFileSync(path.join(__dirname, '..', 'lixas-combinar', 'blingProdutos.js'), 'utf8');
    assert.ok(!/function extrairGrao/.test(fonte) && /const \{ extrairGrao \} = require\('\.\.\/lib\/lixas-catalogo'\);/.test(fonte), 'o robô lê o grão pela função do catálogo, sem uma cópia');
    assert.ok(/v\.grao = extrairGrao\(v\.nome\) \|\| extrairGrao\(v\.codigo\);/.test(fonte), 'e do mesmo jeito de sempre: o nome; sem número nele, o SKU'); }
  /* o robô é de UMA empresa, a dona do módulo das lixas */
  assert.strictEqual(CAT.EMPRESA, require('../config/empresas').DONO_DA_APLICACAO['lixas-combinar'], 'a empresa do robô é a dona de lixas-combinar em config/empresas');

  /* ── o catálogo do CÓDIGO, SKU por SKU: as três relações de que o robô depende (31/12/2026 — o dono: "pra nao quebrar nada, rele por favor todas as relações onde o robô
     mensageiro atua hoje") ── */
  { const venda = (sku, nome) => ({ order_items: [{ quantity: 1, item: { title: '100 Lixas Disco', seller_sku: sku, variation_attributes: [{ name: 'GRÃO', value_name: nome }] } }] });
    /* o único SKU que o robô NÃO reconhece pelo SKU é o antigo do kit 7 pol anti-empastamento: a variação se chamava "COMBINAR" (sem o "A") e o SKU não dizia. O dono trocou o
       SKU no Bling e nos dois anúncios em 31/12; o antigo fica no catálogo por garantia */
    const ANTIGO = '100-AE-8F-180mm-KIT97', NOVO = '100-AE-8F-180mm-COMBINAR';
    for (const [sku, e] of Object.entries(doCodigo)) {
      assert.ok(e.ativo === true && e.pai_10_lixas_codigo && Number.isInteger(e.lixas_por_kit) && Number.isInteger(e.unidades_por_pacote) && e.lixas_por_kit % e.unidades_por_pacote === 0 && e.descricao, sku + ': o cadastro está inteiro');
      assert.strictEqual(FISCAL.temLixaACombinar([{ codigo: sku }]), true, sku + ': a trava da nota automática enxerga o pedido');
      /* 1) a venda é reconhecida mesmo que só o SKU diga (a variação com o nome que o dono pôs: "A COMBINAR" ou, no kit antigo, "COMBINAR") */
      assert.strictEqual(ML.temVariacaoACombinar(venda(sku, 'COMBINAR')), sku !== ANTIGO, sku + ': a venda reconhecida pelo SKU');
      /* 2) e o SKU que o robô tira da venda é a chave do catálogo */
      if (sku !== ANTIGO) assert.deepStrictEqual([ML.extrairSkuACombinar(venda(sku, 'COMBINAR')).sku, CAT.estado(sku).estado, CAT.estado(sku).de], [sku, 'ligado', 'codigo'], sku + ': da venda ao catálogo');
    }
    assert.deepStrictEqual([doCodigo[NOVO].pai_10_lixas_codigo, doCodigo[NOVO].lixas_por_kit, doCodigo[NOVO].unidades_por_pacote, doCodigo[NOVO].descricao, ANTIGO in doCodigo], [doCodigo[ANTIGO].pai_10_lixas_codigo, doCodigo[ANTIGO].lixas_por_kit, doCodigo[ANTIGO].unidades_por_pacote, doCodigo[ANTIGO].descricao, true],
      'o SKU novo do kit 7 pol anti-empastamento leva ao mesmo produto pai do antigo, que segue no catálogo');
    assert.deepStrictEqual([doCodigo[NOVO].pai_10_lixas_codigo, Object.keys(doCodigo).length], ['10-AE-8F-180mm-PAI', 9]); }

  /* ── sem nada em disco: o catálogo é o do código, inteiro ── */
  zera(); let r = CAT.ler();
  assert.deepStrictEqual([r.catalogo, r.daTela, r.completo, r.erro], [doCodigo, {}, true, null], 'ninguém cadastrou pela tela: o do código, e isso é uma resposta completa');
  assert.deepStrictEqual(SERVICO.listarCatalogo(), doCodigo, 'o robô lê por aqui');
  assert.deepStrictEqual([CAT.estado(UM_DO_CODIGO).estado, CAT.estado(UM_DO_CODIGO).de, CAT.estado(' ' + UM_DO_CODIGO + ' ').entrada, CAT.estado('NAO-EXISTE-A-COMBINAR')], ['ligado', 'codigo', doCodigo[UM_DO_CODIGO], { estado: 'fora', de: null, entrada: null }]);
  assert.deepStrictEqual(CAT.estado(UM_DO_CODIGO.toLowerCase() === UM_DO_CODIGO ? UM_DO_CODIGO.toUpperCase() : UM_DO_CODIGO.toLowerCase()).estado, 'fora', 'a chave é o SKU como está escrito: é assim que o robô procura a venda');

  /* ── o que serve pra cadastrar ── */
  assert.deepStrictEqual(CAT.conferir(BOM), { sku: '100-LIXA-A-COMBINAR', entrada: { descricao: '9 polegadas Lisa', pai_10_lixas_codigo: '10-LIXA', lixas_por_kit: 100, unidades_por_pacote: 10, ativo: true } });
  /* 31/12 — o SKU que termina em "-COMBINAR" (sem o "A-") passou a servir: o dono, "pra economizar letras". Até então este teste dizia que "100-DISCO-COMBINAR" não entrava */
  for (const sku of [...CURTOS, '100-DISCO-COMBINAR', '100-LIXA-A COMBINAR']) assert.deepStrictEqual([CAT.conferir(Object.assign({}, BOM, { sku })).sku, CAT.conferir(Object.assign({}, BOM, { sku })).erro], [sku, undefined], sku);
  for (const [muda, diz] of [[{ sku: '' }, /o SKU da variação "A COMBINAR" não serve/], [{ sku: null }, /não serve/], [{ sku: 'x'.repeat(121) + '-A-COMBINAR' }, /não serve/], [{ sku: 'A\nCOMBINAR-A-COMBINAR' }, /não serve/],
    [{ sku: '100-LIXA-KIT97' }, /o SKU 100-LIXA-KIT97 não tem "COMBINAR" no nome: é esse pedaço que segura a nota automática .* \(ex\.: 100-LIXA-KIT97-COMBINAR ou 100-LIXA-KIT97-A-COMBINAR\)/], [{ sku: '100-DISCO-COMBINARIA' }, /não tem "COMBINAR"/], [{ sku: '100-DISCOCOMBINAR' }, /não tem "COMBINAR"/], [{ sku: 'RECOMBINAR-100' }, /não tem "COMBINAR"/],
    [{ pai: '' }, /o SKU do produto pai não serve/], [{ pai: undefined }, /produto pai não serve/], [{ pai: '100-lixa-a-combinar' }, /não podem ter o mesmo SKU/],
    [{ porPacote: 0 }, /quantas lixas vêm em cada unidade do produto pai \(de 1 a 1000\)/], [{ porPacote: 1001 }, /de 1 a 1000/], [{ porPacote: 2.5 }, /de 1 a 1000/], [{ porPacote: '10' }, /de 1 a 1000/], [{ porPacote: null }, /de 1 a 1000/],
    [{ lixasPorKit: 95 }, /o total de lixas do kit \(95\) tem que ser um múltiplo do que vem em cada unidade do produto pai \(10\)/], [{ lixasPorKit: 0 }, /o total de lixas do kit \(0\) não serve: de 1 a 100000/], [{ lixasPorKit: 100010 }, /\(100010\) não serve/], [{ lixasPorKit: '100' }, /não serve: de 1 a 100000/], [{ lixasPorKit: 100.5 }, /não serve/],
    [{ descricao: '' }, /diga como o robô chama este produto na conversa com o cliente/], [{ descricao: ' \n ' }, /diga como o robô chama/], [{ descricao: undefined }, /diga como o robô chama/], [{ descricao: 'x'.repeat(51) }, /tem 51 letras: cabe até 50/]]) assert.match(CAT.conferir(Object.assign({}, BOM, muda)).erro, diz, JSON.stringify(muda));
  assert.deepStrictEqual([CAT.conferir(Object.assign({}, BOM, { sku: ' 100-furo-ACOMBINAR ' })).sku, CAT.conferir(Object.assign({}, BOM, { sku: 'a-combinar-100' })).sku, CAT.conferir(Object.assign({}, BOM, { descricao: 'x'.repeat(50) })).entrada.descricao.length, CAT.conferir(Object.assign({}, BOM, { lixasPorKit: 7, porPacote: 1 })).entrada.lixas_por_kit], ['100-furo-ACOMBINAR', 'a-combinar-100', 50, 7], 'o marcador em qualquer lugar e em qualquer caixa, com ou sem o hífen; o nome no limite; folha avulsa (de 1 em 1)');
  assert.deepStrictEqual([CAT.motivoDoSku('100-LIXA-A-COMBINAR'), /não serve/.test(CAT.motivoDoSku('')), /não tem "COMBINAR"/.test(CAT.motivoDoSku('X'))], [null, true, true]);
  /* a trava da nota (lib/fiscal) reconhece TODO SKU que entra pela tela, sem depender de arquivo nenhum: é por isso que a tela exige o marcador */
  { const leu = fs.readFileSync; fs.readFileSync = () => { throw new Error('disco fora'); };
    try { for (const sku of ['100-LIXA-A-COMBINAR', '100-furo-ACOMBINAR', 'a-combinar-100', 'X-a-Combinar-Y', ...CURTOS]) { assert.strictEqual(CAT.motivoDoSku(sku), null, sku); assert.strictEqual(FISCAL.temLixaACombinar([{ codigo: sku }]), true, sku + ': a nota automática é segurada mesmo sem ler catálogo nenhum'); assert.strictEqual(FISCAL.temLixaACombinar([{ codigo: 'KP28' }, { produto: { codigo: ' ' + sku + ' ' } }]), true, sku + ': no meio de um carrinho, com o SKU aninhado'); } }
    finally { fs.readFileSync = leu; } }
  /* o que NÃO é o marcador: "COMBINAR" grudado em outra palavra. Não entra pela tela, e a trava da nota não segura o pedido (com o catálogo lido: "não" mesmo, não "não sei") */
  for (const sku of ['RECOMBINAR-1', '100-COMBINARIA', '100-COMBINAR2', '100-XCOMBINAR', 'COMBINADO-100', '100-LIXA-KIT97', 'KP28', '']) { assert.notStrictEqual(CAT.motivoDoSku(sku), null, sku); assert.strictEqual(FISCAL.temLixaACombinar([{ codigo: sku }]), false, sku + ': a trava da nota não segura'); assert.strictEqual(CAT.MARCADOR.test(sku), false, sku); }
  assert.strictEqual(CAT.MARCADOR, FISCAL.MARCADOR, 'o marcador da tela É o da trava da nota (o mesmo objeto): não há duas regras');
  assert.ok(!CAT.MARCADOR.global && !CAT.MARCADOR.sticky, 'e não guarda posição entre uma conferência e outra');
  assert.strictEqual(FISCAL.ARQ, CAT.ARQ, 'os dois leem o mesmo arquivo do código');

  /* ── cadastrar: grava em disco, lê de volta, e o robô vê NA HORA (a leitura guardada de 1 minuto é zerada) ── */
  zera(); CAT.ler(); r = CAT.registrar(BOM, 'diego');
  assert.deepStrictEqual([r.ok, r.sku, r.de, r.novo, r.entrada.descricao, r.entrada.pai_10_lixas_codigo, r.entrada.lixas_por_kit, r.entrada.unidades_por_pacote, r.entrada.ativo, r.entrada.cadastrado_por, /^\d{4}-\d\d-\d\dT/.test(r.entrada.cadastrado_em)], [true, '100-LIXA-A-COMBINAR', 'tela', true, '9 polegadas Lisa', '10-LIXA', 100, 10, true, 'diego', true]);
  assert.deepStrictEqual([Object.keys(noDisco()), noDisco()['100-LIXA-A-COMBINAR'], fs.readdirSync(path.dirname(ARQ_TELA))], [['100-LIXA-A-COMBINAR'], r.entrada, ['catalogo-da-tela.json']], 'o arquivo da tela só tem o que a tela cadastrou, e não sobra temporário');
  assert.deepStrictEqual([SERVICO.listarCatalogo()['100-LIXA-A-COMBINAR'], Object.keys(SERVICO.listarCatalogo()).length, CAT.estado('100-LIXA-A-COMBINAR').estado, CAT.estado('100-LIXA-A-COMBINAR').de], [r.entrada, Object.keys(doCodigo).length + 1, 'ligado', 'tela'], 'o robô já enxerga, sem esperar o minuto');
  assert.deepStrictEqual(CAT.ler().catalogo[UM_DO_CODIGO], doCodigo[UM_DO_CODIGO], 'e o do código segue lá');
  /* de novo, com outros dados: acerta (não é novo), e o outro SKU da tela fica como estava */
  CAT.registrar(Object.assign({}, BOM, { sku: '50-LIXA-A-COMBINAR', lixasPorKit: 50 }), 'diego');
  r = CAT.registrar(Object.assign({}, BOM, { porPacote: 5, descricao: 'outra' }), 'ana');
  assert.deepStrictEqual([r.ok, r.novo, r.entrada.unidades_por_pacote, r.entrada.cadastrado_por, Object.keys(noDisco()).sort(), noDisco()['50-LIXA-A-COMBINAR'].lixas_por_kit, noDisco()['100-LIXA-A-COMBINAR'].descricao], [true, false, 5, 'ana', ['100-LIXA-A-COMBINAR', '50-LIXA-A-COMBINAR'], 50, 'outra']);
  /* 31/12 — o SKU terminado em "-COMBINAR" (sem o "A-"), de ponta a ponta: a tela cadastra, o arquivo é lido de volta (a linha vale), o robô enxerga, a venda desse SKU é
     reconhecida e a chave tirada dela é a do catálogo, e a trava da nota segura o pedido */
  { const CURTO = '100-225x275-SECO-COMBINAR', rc = CAT.registrar(Object.assign({}, BOM, { sku: CURTO, pai: '10-225x275-SECO-PAI', descricao: 'Folha Seco 225x275' }), 'diego');
    assert.deepStrictEqual([rc.ok, rc.sku, rc.de, rc.novo], [true, CURTO, 'tela', true], JSON.stringify(rc)); CAT.esquecer();
    assert.deepStrictEqual([CAT.estado(CURTO).estado, CAT.estado(CURTO).de, CURTO in CAT.ler().daTela, SERVICO.listarCatalogo()[CURTO].pai_10_lixas_codigo], ['ligado', 'tela', true, '10-225x275-SECO-PAI'], 'lido do disco de novo, o SKU curto vale');
    const venda = (nome) => ({ order_items: [{ quantity: 1, item: { title: '100 Folhas de Lixa Seco', seller_sku: CURTO, variation_attributes: [{ name: 'GRÃO', value_name: nome }] } }] });
    for (const nome of ['A COMBINAR', 'COMBINAR', 'Sortido']) assert.deepStrictEqual([ML.temVariacaoACombinar(venda(nome)), ML.extrairSkuACombinar(venda(nome)).sku], [true, CURTO], 'a venda, com a variação chamada "' + nome + '"');
    assert.strictEqual(FISCAL.temLixaACombinar([{ codigo: CURTO }]), true, 'e a nota automática não sai antes de o cliente escolher');
    assert.deepStrictEqual([CAT.desligar(CURTO, 'diego').ok, CAT.estado(CURTO).estado, Object.keys(noDisco()).sort()], [true, 'desligado', ['100-225x275-SECO-COMBINAR', '100-LIXA-A-COMBINAR', '50-LIXA-A-COMBINAR']]);
    /* tira do arquivo pra o resto do teste seguir com os dois de sempre */
    { const d = noDisco(); delete d[CURTO]; fs.writeFileSync(ARQ_TELA, JSON.stringify({ catalogo: d })); CAT.esquecer(); } }
  /* o que não serve não chega ao disco */
  { const antes = fs.readFileSync(ARQ_TELA, 'utf8'); assert.match(CAT.registrar(Object.assign({}, BOM, { porPacote: 0 }), 'diego').erro, /quantas lixas/); assert.match(CAT.registrar(null, 'diego').erro, /não serve/); assert.strictEqual(fs.readFileSync(ARQ_TELA, 'utf8'), antes); }

  /* ── o que está no CÓDIGO só muda no código ── */
  { const e = doCodigo[UM_DO_CODIGO], igual = { sku: UM_DO_CODIGO, pai: e.pai_10_lixas_codigo, lixasPorKit: e.lixas_por_kit, porPacote: e.unidades_por_pacote, descricao: 'qualquer' }, antes = fs.readFileSync(ARQ_TELA, 'utf8');
    if (CAT.motivoDoSku(UM_DO_CODIGO) === null) {
      r = CAT.registrar(igual, 'diego'); assert.deepStrictEqual([r.ok, r.de, r.novo, r.entrada], [true, 'codigo', false, e], 'o mesmo que já está no código: está avisado, e nada é gravado');
      assert.match(CAT.registrar(Object.assign({}, igual, { lixasPorKit: e.lixas_por_kit * 2 }), 'diego').erro, /já está no catálogo do robô, no código, com outros dados \(pai .*\): aqui não dá pra mudar/);
      assert.match(CAT.registrar(Object.assign({}, igual, { pai: 'OUTRO-PAI' }), 'diego').erro, /no código, com outros dados/);
    }
    assert.match(CAT.desligar(UM_DO_CODIGO, 'diego').erro, /está no catálogo do robô pelo código: quem desliga é uma mudança no código/); assert.strictEqual(fs.readFileSync(ARQ_TELA, 'utf8'), antes, 'nada do código vai pro arquivo da tela'); }
  /* o SKU do código repetido no arquivo da tela (alguém editou o arquivo): vale o do código */
  { const sujo = noDisco(); sujo[UM_DO_CODIGO] = { descricao: 'falso', pai_10_lixas_codigo: 'FALSO', lixas_por_kit: 1, unidades_por_pacote: 1, ativo: false }; fs.writeFileSync(ARQ_TELA, JSON.stringify({ catalogo: sujo })); CAT.esquecer();
    assert.deepStrictEqual([CAT.ler().catalogo[UM_DO_CODIGO], UM_DO_CODIGO in CAT.ler().daTela, CAT.estado(UM_DO_CODIGO).de, CAT.estado(UM_DO_CODIGO).estado], [doCodigo[UM_DO_CODIGO], false, 'codigo', 'ligado']); }

  /* ── desligar: fica no catálogo, inativo; o robô diz "inativo" sem ir ao Bling; ligar de novo religa ── */
  zera(); CAT.registrar(BOM, 'diego'); r = CAT.desligar(' 100-LIXA-A-COMBINAR ', 'ana');
  assert.deepStrictEqual([r.ok, r.sku, r.entrada.ativo, r.entrada.desligado_por, noDisco()['100-LIXA-A-COMBINAR'].ativo, CAT.estado('100-LIXA-A-COMBINAR').estado, CAT.estado('100-LIXA-A-COMBINAR').de], [true, '100-LIXA-A-COMBINAR', false, 'ana', false, 'desligado', 'tela']);
  assert.deepStrictEqual(await SERVICO.getGraosDisponiveisPorSkuACombinar('100-LIXA-A-COMBINAR'), { ok: false, erro: 'SKU "100-LIXA-A-COMBINAR" está marcado como inativo no catalogo' }, 'o robô não conversa pelo SKU desligado');
  assert.match((await SERVICO.getGraosDisponiveisPorSkuACombinar('NUNCA-VI-A-COMBINAR')).erro, /não está cadastrado no catalogo das lixas/);
  for (const [sku, diz] of [['', /diga o SKU/], [null, /diga o SKU/], ['NUNCA-VI-A-COMBINAR', /não está no catálogo do robô/]]) assert.match(CAT.desligar(sku, 'ana').erro, diz);
  r = CAT.registrar(BOM, 'diego'); assert.deepStrictEqual([r.ok, r.novo, r.entrada.ativo, 'desligado_por' in r.entrada, CAT.estado('100-LIXA-A-COMBINAR').estado], [true, false, true, false, 'ligado'], 'cadastrar de novo religa');
  CAT.registrar(Object.assign({}, BOM, { sku: '50-LIXA-A-COMBINAR', lixasPorKit: 50 }), 'diego'); CAT.desligar('50-LIXA-A-COMBINAR', 'ana');
  assert.deepStrictEqual([Object.keys(noDisco()).sort(), noDisco()['100-LIXA-A-COMBINAR'].ativo, noDisco()['50-LIXA-A-COMBINAR'].ativo, noDisco()['50-LIXA-A-COMBINAR'].lixas_por_kit], [['100-LIXA-A-COMBINAR', '50-LIXA-A-COMBINAR'], true, false, 50], 'desligar um não mexe no outro');

  /* ── "não sei" não é "ninguém cadastrou": o arquivo da tela que não dá pra ler ── */
  for (const [ruim, diz] of [['{ isto não é json', /o conteúdo não é um JSON/], ['[]', /falta a lista "catalogo"/], ['{"catalogo":[]}', /falta a lista "catalogo"/], ['{"outra":{}}', /falta a lista/]]) {
    zera(); fs.mkdirSync(path.dirname(ARQ_TELA), { recursive: true }); fs.writeFileSync(ARQ_TELA, ruim); r = CAT.ler();
    assert.deepStrictEqual([r.catalogo, r.completo, diz.test(r.erro), /feito pela tela/.test(r.erro), erros.length], [doCodigo, false, true, true, 1], ruim + ': o do código segue valendo sozinho, e o erro fica dito (uma vez no log)');
    CAT.ler(); assert.strictEqual(erros.length, 1, 'a leitura guardada não repete o erro no log a cada consulta');
    assert.deepStrictEqual([CAT.estado(UM_DO_CODIGO).estado, 'erro' in CAT.estado('100-LIXA-A-COMBINAR'), CAT.estado('100-LIXA-A-COMBINAR').estado], ['ligado', true, undefined], 'o que está no código se responde; o resto NÃO é "fora"');
    assert.match(CAT.registrar(BOM, 'diego').erro, /o cadastro das lixas feito pela tela não pôde ser lido \(.*\): não gravei por cima dele/); assert.match(CAT.desligar('100-LIXA-A-COMBINAR', 'diego').erro, /não gravei por cima dele/);
    assert.strictEqual(fs.readFileSync(ARQ_TELA, 'utf8'), ruim, 'o arquivo que não deu pra ler fica como estava');
  }
  /* a entrada que não é um cadastro (alguém editou o arquivo) não entra */
  zera(); fs.mkdirSync(path.dirname(ARQ_TELA), { recursive: true }); fs.writeFileSync(ARQ_TELA, JSON.stringify({ catalogo: { 'X-A-COMBINAR': 'texto', 'Y-A-COMBINAR': null, 'Z-A-COMBINAR': { ativo: true, pai_10_lixas_codigo: 'P', lixas_por_kit: 10, unidades_por_pacote: 10 }, 'SEM-O-MARCADOR': { ativo: true, pai_10_lixas_codigo: 'P', lixas_por_kit: 10, unidades_por_pacote: 10 } } }));
  assert.deepStrictEqual([Object.keys(CAT.ler().daTela), 'SEM-O-MARCADOR' in CAT.ler().catalogo, CAT.estado('SEM-O-MARCADOR').estado], [['Z-A-COMBINAR'], false, 'fora'], 'a linha sem o marcador no SKU (a trava da nota não a seguraria) não vale pro robô');
  assert.strictEqual(CAT.conferir(Object.assign({}, BOM, { lixasPorKit: 100000, porPacote: 1000 })).entrada.lixas_por_kit, 100000, 'o maior que cabe');
  /* o disco que não deixa gravar: diz, e não fica meio arquivo */
  zera(); fs.mkdirSync(pasta, { recursive: true }); fs.writeFileSync(path.join(pasta, 'sub'), 'isto é um arquivo, não uma pasta');
  r = CAT.registrar(BOM, 'diego'); assert.strictEqual(r.erro, 'o cadastro das lixas feito pela tela não pôde ser lido (não consegui abrir (ENOTDIR)): não gravei por cima dele'); assert.deepStrictEqual([CAT.estado(UM_DO_CODIGO).estado, fs.readdirSync(pasta)], ['ligado', ['sub']]);
  fs.rmSync(path.join(pasta, 'sub'));
  /* só o arquivo que NÃO EXISTE é "ninguém cadastrou": o que existe e não abre (aqui, é uma pasta) é "não sei" */
  zera(); fs.mkdirSync(ARQ_TELA, { recursive: true }); r = CAT.ler(); assert.deepStrictEqual([r.completo, r.catalogo, /não consegui abrir \(EISDIR\)/.test(r.erro), 'erro' in CAT.estado('100-LIXA-A-COMBINAR')], [false, doCodigo, true, true]);
  /* a troca do arquivo falhou: diz, não deixa o temporário, e o que estava gravado segue como estava */
  { zera(); CAT.registrar(BOM, 'diego'); const antes = fs.readFileSync(ARQ_TELA, 'utf8'), troca = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('sem espaço'), { code: 'ENOSPC' }); };
    try { r = CAT.registrar(Object.assign({}, BOM, { sku: 'OUTRO-A-COMBINAR' }), 'diego'); } finally { fs.renameSync = troca; }
    assert.deepStrictEqual([r, fs.readFileSync(ARQ_TELA, 'utf8'), fs.readdirSync(path.dirname(ARQ_TELA)), CAT.estado('OUTRO-A-COMBINAR').estado], [{ erro: 'não consegui gravar o cadastro das lixas no disco (ENOSPC)' }, antes, ['catalogo-da-tela.json'], 'fora']); }
  /* a leitura guardada vale 1 minuto: o que mudou no disco por fora aparece depois disso */
  { zera(); CAT.registrar(BOM, 'diego'); CAT.ler(); const j = noDisco(); j['POR-FORA-A-COMBINAR'] = j['100-LIXA-A-COMBINAR']; fs.writeFileSync(ARQ_TELA, JSON.stringify({ catalogo: j })); const agora = Date.now;
    try { assert.strictEqual('POR-FORA-A-COMBINAR' in CAT.ler().catalogo, false, 'dentro do minuto, a guardada'); const t = agora() + 61000; Date.now = () => t; assert.strictEqual('POR-FORA-A-COMBINAR' in CAT.ler().catalogo, true, 'passou o minuto: lê de novo'); } finally { Date.now = agora; } }
  /* gravou, mas ao ler de volta não é o que mandou: não diz que gravou */
  { zera(); const escreve = fs.writeFileSync; fs.writeFileSync = (arq, txt) => escreve(arq, String(txt).replace('"lixas_por_kit": 100', '"lixas_por_kit": 10'));
    try { assert.match(CAT.registrar(BOM, 'diego').erro, /gravei o cadastro das lixas, mas ao ler de volta ele não está como devia/); } finally { fs.writeFileSync = escreve; } }

  /* ── o catálogo do código que não dá pra ler: ninguém inventa um vazio pra gravar por cima, e o robô segue como sempre foi (sem catálogo) ── */
  { zera(); CAT.registrar(BOM, 'diego'); CAT.esquecer(); const leu = fs.readFileSync; fs.readFileSync = (arq, ...a) => { if (arq === CAT.ARQ) throw Object.assign(new Error('sumiu'), { code: 'EIO' }); return leu(arq, ...a); };
    try { r = CAT.ler(); assert.deepStrictEqual([r.catalogo, r.completo, /o catálogo das lixas no código: não consegui abrir \(EIO\)/.test(r.erro)], [null, false, true]);
      assert.deepStrictEqual([CAT.estado('100-LIXA-A-COMBINAR'), SERVICO.listarCatalogo()], [{ erro: r.erro }, {}]);
      assert.match(CAT.registrar(Object.assign({}, BOM, { sku: 'NOVO-A-COMBINAR' }), 'diego').erro, /não consegui ler o catálogo das lixas no código \(.*\): não gravei/); assert.match(CAT.desligar('100-LIXA-A-COMBINAR', 'diego').erro, /não gravei/); }
    finally { fs.readFileSync = leu; }
    /* e a falha não fica guardada: voltou a dar pra ler, a consulta seguinte já tem o catálogo (sem esperar o minuto) */
    assert.deepStrictEqual([Object.keys(CAT.ler().catalogo).length, CAT.estado('100-LIXA-A-COMBINAR').estado, Object.keys(noDisco())], [Object.keys(doCodigo).length + 1, 'ligado', ['100-LIXA-A-COMBINAR']]); }

  fs.rmSync(pasta, { recursive: true, force: true }); console.log = calado; console.error = erroDe;
  console.log('[LIXAS-CATALOGO] ok — o catálogo do robô das lixas: o do código mais o da tela, e "não sei" não vira "ninguém cadastrou"');
  process.exit(0);   /* config/empresas carrega os módulos do serviço, e os relógios deles seguram o processo (como nos outros testes das lixas) */
})().catch((e) => { console.log = calado; console.error = erroDe; console.error(e); process.exit(1); });
