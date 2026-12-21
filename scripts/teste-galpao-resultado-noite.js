'use strict';
/* 19/12 — 📈 O RESULTADO DO DIA, GRAVADO DE MADRUGADA (passo 10e1 do docs/NORTE-ESTOQUE-INTELIGENTE.md), com as peças de produção:
   a contagem e o histórico de verdade (lib/galpao-estoque — a separação, a ⬇️ caixa aberta na casa com a cor, o ↩️ desfazer), a
   planta e o cadastro (a zona — lib/galpao-esforco), os conferidos do checkout, a rota (lib/checkout/rotas-galpao-local ›
   resultadoDaNoite), o arquivo (lib/galpao-resultado) e a etapa da madrugada (lib/checkout/noturna-empresa, pelo WMS da empresa —
   galpao-vizinha › propria). Confere: ontem e anteontem gravados (os dias de antes ficam como foram); o desfazer da manhã tira o de
   ontem; a cor da reposição vai pro histórico; sem os conferidos, pedidos null; o que não lê é erro e nada é gravado por cima.
   (10e2) As viagens do 🚶 caminho e a foto do espaço: o produto em 3+ posições (só desta empresa), a vizinha que não responde (o mal
   usada não se diz), a foto que não sai (o dia vale pelo resto), o anteontem refeito que fica com a foto dele. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-resultado-noite-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GR = require('../lib/galpao-resultado');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const sp = (dia, hhmm) => Date.parse(dia + 'T' + hhmm + ':00-03:00');
const ONTEM = '2026-12-18', ANTEONTEM = '2026-12-17', HOJE = '2026-12-19';
const M = { l: 40, a: 30, p: 20 };

(async () => {
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const gira = path.join(tmp, 'girassol');
  const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') });
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  let relogio = sp(HOJE, '03:30'), plantaErro = null;
  const ctx = { prefixo: '/girassol', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: gira, empresaId: 'girassol', empresaNome: 'Magazine Girassol',
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(gira, 'manifest.json'), CONFERIDOS_FILE: path.join(gira, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), souAdmin: () => false,
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: () => false, vizinha: () => null,
    posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => plantaErro };
  const h = R.criar(ctx);
  const conta = (e, sku, qtd, quando) => ok(eg.definir({ endereco: e, sku, qtd, master: false, produto: { nome: sku, img: null }, quem: 'ana', agora: quando }));
  const separa = (e, sku, qtd, quando, lista) => ok(eg.separar(Object.assign({ endereco: e, sku, qtd, quem: 'lucas', agora: quando, envio: 'sep-' + e + '-' + quando }, lista ? { lista } : {})));
  const conferidos = (o) => fs.writeFileSync(ctx.CONFERIDOS_FILE, JSON.stringify(o));

  /* ═══ o galpão: A-02-01-01 (nível 01: 🟢 ouro) e A-02-02-01 / A-02-03-01 (aéreo: 🔴 empilhadeira) ═══ */
  conta('A-02-01-01', 'P', 10, sp('2026-12-10', '10:00'));   /* (a 1ª contagem: não é recontagem; e de outro dia) */
  conta('A-02-02-01', 'Q', 10, sp('2026-12-10', '10:00'));
  separa('A-02-01-01', 'P', 1, sp(ANTEONTEM, '10:00'));                     /* anteontem: 1 visita no ouro */
  separa('A-02-01-01', 'P', 1, sp(ONTEM, '09:00'));                         /* ontem: ouro */
  separa('A-02-02-01', 'Q', 1, sp(ONTEM, '09:10'));                         /* ontem: aéreo sem lista — 1 descida */
  conta('A-02-01-01', 'P', 6, sp(ONTEM, '15:00'));                          /* ontem: recontagem que mudou (8 → 6) */
  const desfeita = conta('A-02-01-01', 'P', 7, sp(ONTEM, '16:00'));         /* …e outra, desfeita hoje cedo (some do dia) */
  ok(eg.desfazer({ quem: 'ana', id: desfeita.referencia.id, agora: sp(HOJE, '02:00') }));
  /* ⬇️ a caixa (com código, no aéreo) aberta na casa, 🔴 */
  ok(eg.guardarCaixa({ caixa: 'CXM-000001', endereco: 'A-02-03-01', de: '', conteudo: { sku: 'P', pecas: 12, medida: M }, quem: 'ana', agora: sp('2026-12-10', '11:00') }));
  const ab = ok(eg.abrirCaixa({ de: 'A-02-03-01', para: 'A-02-01-01', sku: 'P', caixa: 'CXM-000001', quem: 'lucas', agora: sp(ONTEM, '11:00'), prioridade: 'vermelha' }));
  assert.ok(ab.lancamento, 'a linha da caixa aberta');
  { const l = ok(eg.lancamentosDesde({ tipos: ['mover'], desde: '' })).linhas.find((x) => /reposição/.test(x.motivo || ''));
    assert.strictEqual(l && l.prioridade, 'vermelha', 'a cor da reposição vai pro histórico: ' + JSON.stringify(l)); }
  /* (o Codex, #1424) a 📦 caixa com código ABERTA na separação, no aéreo: a separação e a sobra (o 'mover' "sobra da …") — UMA descida */
  ok(eg.guardarCaixa({ caixa: 'CXM-000002', endereco: 'A-02-02-02', de: '', conteudo: { sku: 'R', pecas: 12, medida: M }, quem: 'ana', agora: sp('2026-12-10', '11:00') }));
  const sc = ok(eg.separar({ endereco: 'A-02-02-02', sku: 'R', qtd: 2, caixa: 'CXM-000002', para: 'A-02-01-02', quem: 'lucas', agora: sp(ONTEM, '12:00'), envio: 'sep-cx-0001' }));
  assert.ok(ok(eg.lancamentosDesde({ tipos: ['mover'], desde: '' })).linhas.some((l) => /^sobra da 📦 caixa CXM-000002/.test(l.motivo || '')), 'a sobra gravada: ' + JSON.stringify(sc).slice(0, 200));
  conferidos({ a: { conferido_em: new Date(sp(ONTEM, '10:00')).toISOString() }, b: { conferido_em: new Date(sp(ONTEM, '20:00')).toISOString() },
    c: { conferido_em: new Date(sp(ONTEM, '12:00')).toISOString(), full_ml: true }, d: { conferido_em: new Date(sp(ANTEONTEM, '12:00')).toISOString() } });

  /* ═══ 1. a madrugada: ontem e anteontem gravados ═══ */
  const arq = path.join(gira, GR.ARQUIVO);
  fs.mkdirSync(gira, { recursive: true });
  fs.writeFileSync(arq, JSON.stringify({ em: null, dias: { '2026-12-01': { dia: '2026-12-01', guardado: true }, [ONTEM]: { dia: ONTEM, velho: true } } }));
  let r = await h.resultadoDaNoite();
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual([Object.keys(r.gravados).sort(), r.faltou], [[ANTEONTEM, ONTEM], []]);
  const o = r.gravados[ONTEM];
  assert.deepStrictEqual(o, { dia: ONTEM,
    visitas: { total: 3, ouro: 1, mao: 0, escada: 0, empilhadeira: 2, fora: 0, sem_zona: 0 },
    descidas: 3,   /* (as duas separações no aéreo — a da caixa aberta é UMA, sem a sobra — e a caixa que desceu do aéreo pra casa) */
    pedidos: 2,    /* (o Full fora) */
    reposicoes: { total: 1, vermelha: 1, amarela: 0, sem_cor: 0 },
    guardadas: { total: 0, fora_da_sugestao: 0, motivos: {} },
    recontagens: { total: 1, mudou: 1 },
    viagens: { total: 2, trocas: 0, voltas: 0, ignoradas: 0 },   /* (o lucas sem lista: 09:00 e 09:10 na rua A — uma viagem; 12:00, depois de 30 min: outra) */
    espaco: { posicoes: 3, com_conta: 0, mal_usadas: 0, espalhados: 0, ocupacao: null, ocupacao_rua: {} } }, JSON.stringify(o));   /* (10e2: a foto da madrugada — A-02-01-01, A-02-02-01 e a A-02-01-02 da sobra; sem as medidas das posições, nada tem a conta — e a ocupação, 10e4, não se diz) */
  assert.deepStrictEqual([r.gravados[ANTEONTEM].visitas.total, r.gravados[ANTEONTEM].pedidos, 'espaco' in r.gravados[ANTEONTEM]], [1, 1, false], 'a foto do espaço só em ontem');
  const g = GR.ler(arq);
  assert.deepStrictEqual([g.ok, Object.keys(g.dados.dias).sort(), g.dados.dias['2026-12-01'], g.dados.dias[ONTEM].velho, g.dados.em],
    [true, ['2026-12-01', ANTEONTEM, ONTEM], { dia: '2026-12-01', guardado: true }, undefined, new Date(relogio).toISOString()], 'o de antes fica; ontem refeito por cima');
  assert.strictEqual(GR.texto(r), 'gravado: 2026-12-17 (1 visita, 0 descidas, 0 reposições) · 2026-12-18 (3 visitas, 3 descidas, 1 reposição)');

  /* ═══ 1b. (10e2) a foto do espaço: o produto em 3+ posições; a vizinha que não responde (o mal usada não se diz); a foto que não
     sai (o dia vale pelo resto, com o porquê); a madrugada seguinte refaz este dia sem apagar a foto dele ═══ */
  conta('A-03-01-01', 'Q', 1, sp(ONTEM, '17:00')); conta('A-03-01-02', 'Q', 1, sp(ONTEM, '17:01'));   /* (a Q em 3 posições) */
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual(r.gravados[ONTEM].espaco, { posicoes: 5, com_conta: 0, mal_usadas: 0, espalhados: 1, ocupacao: null, ocupacao_rua: {} }, JSON.stringify(r.gravados[ONTEM].espaco));
  const hV = R.criar(Object.assign({}, ctx, { vizinha: () => ({ id: 'good', nome: 'GOOD Import', local: { atender: async () => ({ st: 500, corpo: { ok: false, erro: 'fora do ar' } }) } }) }));
  r = await hV.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, r.gravados[ONTEM].espaco], [true, { posicoes: 5, com_conta: 0, mal_usadas: null, espalhados: 1, ocupacao: null, ocupacao_rua: null }], 'sem a vizinha: o mal usada (e a ocupação) não se diz');
  /* a vizinha que responde: os itens dela entram no retrato (as posições do galpão), mas o espalhado é só desta empresa (o P dela
     em mais duas posições não faz o P daqui espalhado) */
  const daVz = [{ endereco: 'A-03-02-01', sku: 'P', capacidade: null }, { endereco: 'A-03-02-02', sku: 'P', capacidade: null }];
  const hV2 = R.criar(Object.assign({}, ctx, { vizinha: () => ({ id: 'good', nome: 'GOOD Import', local: { atender: async (q, rota) => (rota === '/localizacao-espaco' ? { st: 200, corpo: { ok: true, itens: daVz.map((x) => Object.assign({}, x)) } } : { st: 404, corpo: { ok: false } }) } }) }));
  r = await hV2.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, r.gravados[ONTEM].espaco], [true, { posicoes: 7, com_conta: 0, mal_usadas: 0, espalhados: 1, ocupacao: null, ocupacao_rua: {} }], JSON.stringify(r.gravados[ONTEM].espaco));
  const arqEst = path.join(gira, 'galpao-estoque.json'), est = fs.readFileSync(arqEst, 'utf8');
  fs.writeFileSync(arqEst, '{estragado');
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, r.gravados[ONTEM].espaco, typeof r.gravados[ONTEM].espaco_erro, r.gravados[ONTEM].visitas.total, /sem a foto do espaço: /.test(GR.texto(r))], [true, null, 'string', 3, true], JSON.stringify(r).slice(0, 400));
  fs.writeFileSync(arqEst, est);
  r = await h.resultadoDaNoite();
  const fotoDe18 = r.gravados[ONTEM].espaco;
  relogio = sp('2026-12-20', '03:30');   /* a madrugada seguinte: o 18 é anteontem (refeito), o 19 é ontem */
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([Object.keys(r.gravados).sort(), 'espaco' in r.gravados[ONTEM], GR.ler(arq).dados.dias[ONTEM].espaco, GR.ler(arq).dados.dias[HOJE].espaco.espalhados], [[ONTEM, HOJE], false, fotoDe18, 1], 'o 18 refeito fica com a foto dele');
  relogio = sp(HOJE, '03:30');

  /* ═══ 2. sem os conferidos: pedidos null (sem dado, nunca zero) ═══ */
  fs.unlinkSync(ctx.CONFERIDOS_FILE);
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, r.gravados[ONTEM].pedidos], [true, null]);

  /* ═══ 3. o que não lê é erro — e nada é gravado por cima ═══ */
  const guardado = fs.readFileSync(arq, 'utf8');
  fs.writeFileSync(ctx.CONFERIDOS_FILE, '{estragado');
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /conferidos\.json com o conteúdo estragado/.test(r.erro)], [false, true], JSON.stringify(r));
  for (const torto of ['[]', '7', 'null']) {   /* (o Codex, #1424: lê, mas não é o mapa dos pedidos — estragado, nada gravado por cima) */
    fs.writeFileSync(ctx.CONFERIDOS_FILE, torto);
    r = await h.resultadoDaNoite();
    assert.deepStrictEqual([r.ok, r.erro, fs.readFileSync(arq, 'utf8')], [false, 'conferidos.json com o conteúdo estragado (não é o mapa dos pedidos)', guardado], torto + ': ' + JSON.stringify(r));
  }
  fs.unlinkSync(ctx.CONFERIDOS_FILE);
  plantaErro = 'ilegível';
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /a planta do galpão não pôde ser lida \(ilegível\)/.test(r.erro)], [false, true], JSON.stringify(r));
  plantaErro = null;
  /* (o Codex, #1424) as medidas que não leem (o ponto de partida com aviso): a zona não se sabe — erro, nada gravado */
  fs.writeFileSync(process.env.GALPAO_MEDIDAS_FILE, '{estragado');
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /^as medidas do galpão não leram \(.+\) — sem a zona de verdade, nada gravado$/.test(r.erro), fs.readFileSync(arq, 'utf8')], [false, true, guardado], JSON.stringify(r));
  fs.unlinkSync(process.env.GALPAO_MEDIDAS_FILE);
  fs.writeFileSync(arq, '{estragado');
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, r.erro, fs.readFileSync(arq, 'utf8')], [false, 'o arquivo do resultado está estragado', '{estragado'], 'o guardado estragado não é apagado');
  fs.writeFileSync(arq, guardado);
  const hist = path.join(gira, fs.readdirSync(gira).find((f) => /hist/.test(f)) || 'x');
  assert.ok(fs.existsSync(hist), fs.readdirSync(gira).join(','));
  fs.renameSync(hist, hist + '.g'); fs.mkdirSync(hist);
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /^o histórico do galpão não leu/.test(r.erro), fs.readFileSync(arq, 'utf8')], [false, true, guardado], JSON.stringify(r));
  fs.rmdirSync(hist); fs.renameSync(hist + '.g', hist);
  /* o arquivo que não lê (uma pasta no lugar): erro; o que lê mas não grava (o temporário sem lugar): erro, e o guardado fica */
  fs.unlinkSync(arq); fs.mkdirSync(arq);
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /^não consegui ler o resultado guardado/.test(r.erro)], [false, true], JSON.stringify(r));
  fs.rmdirSync(arq);
  fs.writeFileSync(arq, guardado);
  const tmpArq = arq + '.tmp-' + process.pid;
  fs.mkdirSync(tmpArq);
  r = await h.resultadoDaNoite();
  assert.deepStrictEqual([r.ok, /^não gravou o resultado/.test(r.erro), fs.readFileSync(arq, 'utf8')], [false, true, guardado], JSON.stringify(r));
  fs.rmdirSync(tmpArq);
  fs.unlinkSync(arq);

  /* ═══ 4. a etapa da madrugada, pelo WMS da empresa ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    const GV = require('../lib/checkout/galpao-vizinha');
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const Mo = require(m); const og = { request: Mo.request, get: Mo.get }; Mo.request = () => { throw new Error('rede bloqueada'); }; Mo.get = Mo.request; return () => Object.assign(Mo, og); };
    const solta = [bloq('http'), bloq('https')];
    let resposta = null;
    const chamou = [];
    GV._limpar();
    GV.registrar('girassol', 'local', { atender: async () => ({ st: 500, corpo: {} }), resultadoDaNoite: async () => { chamou.push('girassol'); return resposta || h.resultadoDaNoite(); } });
    const etapa = (no) => no.etapas.find((x) => x.nome === 'o 📈 resultado do galpão (ontem)');
    let n1, n2, nGood, nAmb;
    try {
      n1 = await NE.criar({ empresa: 'girassol', pecas: pecasFalsas() }).rotinaNoturna('teste');
      resposta = { ok: false, erro: 'o histórico do galpão não leu (x)' };
      n2 = await NE.criar({ empresa: 'girassol', pecas: pecasFalsas() }).rotinaNoturna('teste');
      nGood = await NE.criar({ empresa: 'good', pecas: pecasFalsas() }).rotinaNoturna('teste');
      nAmb = await NE.criar({ empresa: 'amb', pecas: pecasFalsas() }).rotinaNoturna('teste');
    } finally { solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; GV._limpar(); }
    assert.deepStrictEqual([etapa(n1).estado, /^gravado: 2026-12-17 .* · 2026-12-18 \(3 visitas, 3 descidas, 1 reposição\)$/.test(etapa(n1).detalhe)], ['ok', true], etapa(n1).detalhe);
    assert.deepStrictEqual([etapa(n2).estado, etapa(n2).detalhe], ['erro', 'o resultado do dia não foi gravado: o histórico do galpão não leu (x)']);
    assert.deepStrictEqual([etapa(nGood).estado, etapa(nGood).detalhe], ['ok', 'nenhum dia gravado · ficou de fora: — — o WMS desta empresa não está montado neste processo'], 'a GOOD sem o WMS montado aqui');
    assert.deepStrictEqual([etapa(nAmb).estado, etapa(nAmb).detalhe], ['ok', 'o WMS está desligado pra esta empresa (a ficha) — sem resultado']);
    assert.deepStrictEqual(chamou, ['girassol', 'girassol']);
    const nomes = n1.etapas.map((x) => x.nome);
    assert.strictEqual(nomes.indexOf('o 📈 resultado do galpão (ontem)'), nomes.indexOf('as 🔁 trocas de lugar da semana') + 1, 'depois das trocas: ' + nomes.join(' | ')); }
  /* ═══ 5. o histórico GRANDE (o fim lido — lib/galpao-historico › MAX_LER — começa no meio de anteontem): anteontem fica de fora,
     dito; ontem, que o fim lido cobre inteiro, é gravado ═══ */
  { const GH = require('../lib/galpao-historico');
    const corte = new Date(sp(ANTEONTEM, '12:00')).toISOString();
    const linhas = fs.readFileSync(hist, 'utf8').split('\n').filter(Boolean);
    const antes = linhas.filter((l) => JSON.parse(l).quando < corte), depois = linhas.filter((l) => JSON.parse(l).quando >= corte);
    const enche = JSON.stringify({ id: 'enche', tipo: 'contagem', quando: corte, quem: 'ana', sku: 'Z', chave: 'Z', nome: 'enchimento '.repeat(30), celulas: [{ endereco: 'A-03-01-01', antes: 0, depois: 1 }] }) + '\n';
    fs.writeFileSync(hist, antes.join('\n') + '\n' + enche.repeat(Math.ceil((GH.MAX_LER + 50000) / enche.length)) + depois.join('\n') + '\n');
    r = await h.resultadoDaNoite();
    assert.deepStrictEqual([r.ok, Object.keys(r.gravados), r.faltou.map((f) => f.dia), r.gravados[ONTEM] && r.gravados[ONTEM].visitas.total], [true, [ONTEM], [ANTEONTEM], 3], JSON.stringify(r.faltou));
    assert.ok(/ficou de fora: 2026-12-17 — o histórico lido não chega no começo do dia/.test(GR.texto(r)), GR.texto(r)); }
  /* as três empresas se apresentam com o resultado da madrugada (a peça única das rotas de operação) */
  assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8').includes('resultadoDaNoite: _rotasGalpaoLocal.resultadoDaNoite,'), 'o WMS da empresa não entrega o resultado da madrugada');

  _fim = true;
  console.log('ok — 📈 o resultado do dia, de madrugada: ontem e anteontem gravados (o de antes fica); o desfazer da manhã tira o de ontem; a cor da reposição no histórico; sem os conferidos, pedidos null; o que não lê é erro, nada gravado por cima; a etapa pelo WMS da empresa (a GOOD sem ele, a AMB desligada)');
  process.exit(0);   /* (a madrugada montada deixa relógios no ar) */
})().catch((e) => { console.error(e); process.exit(1); });
