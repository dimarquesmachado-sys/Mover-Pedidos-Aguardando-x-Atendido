'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10c: O CAMINHO DO ESTOQUISTA — o lado do SERVIDOR. O dono: "caminho q o estoquista mais percorre …
   pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios".

   O que o WMS sabe do caminho é a ordem dos bipes: cada separação é uma linha 'separacao' no histórico da empresa dona do produto,
   com quem separou e de que lista. Aqui, com o código de produção:
     A  lib/galpao-estoque › separar: a separação DE VERDADE grava quem separou e a lista — o que a viagem precisa;
     B  lib/galpao-caminho › viagens: uma viagem = os bipes seguidos da mesma pessoa na mesma lista (ou sem lista), na ordem da hora,
        das duas empresas juntas; mais de 30 minutos entre um bipe e o seguinte, outra viagem (30 em ponto ainda é a mesma); os bipes
        seguidos no mesmo prédio são uma parada só; a pessoa sem nome e a viagem sem lista existem; a linha que não dá pra pôr no
        caminho fica de fora e é CONTADA; a empresa da viagem é a do histórico do 1º bipe;
     C  a rota GET <prefixo>/galpao-relatorios-caminho: SÓ ADMIN, só GET; o período (dias); as duas empresas; a vizinha fora do ar
        não esconde o que é daqui — e é DITA; o histórico daqui que não leu é erro (500); `completo` / `lido_desde`; aqui o nome de
        quem separou VAI (e na rota das saídas continua sem ir);
     D  a ligação de verdade (lib/checkout/rotas-operacao): Girassol ↔ GOOD (cada uma vê as viagens das duas), a AMB (WMS desligado)
        responde "desligado". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-caminho-'));
const GE = require('../lib/galpao-estoque');
const C = require('../lib/galpao-caminho');
const RR = require('../lib/checkout/rotas-galpao-relatorios');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
/* uma linha do histórico, como a contagem grava: a hora (de 13/12, UTC), quem, a lista, a posição e quantas saíram */
const sep = (hora, quem, lista, endereco, qtd, extra) => Object.assign({ id: 'x' + hora + endereco, tipo: 'separacao', quando: '2026-12-13T' + hora + (hora.length === 5 ? ':00.000Z' : hora.length === 8 ? '.000Z' : 'Z'), quem, sku: 'KJ-1', chave: 'KJ-1', nome: 'Lixa',
  celulas: [{ endereco, antes: 50, depois: 50 - (qtd || 0) }] }, qtd == null ? {} : { qtd }, lista ? { lista } : {}, extra);

(async () => {
  /* ═══ A — a separação de verdade grava quem separou e a lista ═══ */
  { const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') });
    const t = (h, m) => Date.UTC(2026, 11, 13, h, m, 0);
    assert.ok(e.definir({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 10, quem: 'ana', agora: t(11, 0), produto: { id: 1, nome: 'Lixa 80', codigo: 'KJ-1' } }).ok);
    assert.ok(e.definir({ endereco: 'A-03-02-01', sku: 'KJ-2', qtd: 10, quem: 'ana', agora: t(11, 1), produto: { id: 2, nome: 'Disco', codigo: 'KJ-2' } }).ok);
    assert.ok(e.separar({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 3, quem: 'lu', agora: t(12, 0), lista: 'L1' }).ok);
    assert.ok(e.separar({ endereco: 'A-03-02-01', sku: 'KJ-2', qtd: 2, quem: 'lu', agora: t(12, 4), lista: 'L1' }).ok);
    assert.ok(e.separar({ endereco: 'A-03-02-01', sku: 'KJ-2', qtd: 1, quem: 'bia', agora: t(12, 5) }).ok);
    const r = e.lancamentosDesde({ tipos: ['separacao'] });
    assert.deepStrictEqual(r.linhas.map((l) => [l.quando, l.quem, l.lista || null, l.celulas[0].endereco, l.qtd]),
      [['2026-12-13T12:00:00.000Z', 'lu', 'L1', 'D-01-01-01', 3], ['2026-12-13T12:04:00.000Z', 'lu', 'L1', 'A-03-02-01', 2], ['2026-12-13T12:05:00.000Z', 'bia', null, 'A-03-02-01', 1]], 'a linha de verdade: quando, quem, a lista e a posição');
    assert.deepStrictEqual(C.viagens([{ linhas: r.linhas, dona: null }]), { viagens: [
      { quem: 'lu', lista: 'L1', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:04:00.000Z', bipes: 2, unidades: 5, paradas: [['D-01', 1, 3], ['A-03', 1, 2]] },
      { quem: 'bia', lista: '', inicio: '2026-12-13T12:05:00.000Z', fim: '2026-12-13T12:05:00.000Z', bipes: 1, unidades: 1, paradas: [['A-03', 1, 1]] }], ignoradas: 0 }, 'e as viagens dela'); }

  /* ═══ B — as viagens ═══ */
  { const CASA = [
      sep('12:00', 'Ana', 'L1', 'A-01-01-01', 2),
      sep('12:01', 'Ana', 'L1', ' a-01-02-01 ', 1),               /* outra posição do MESMO prédio, logo depois de um bipe em outro (o A-03, da vizinha): parada nova */
      sep('12:05', 'Ana', 'L1', 'B-03-01-01', 4),
      sep('12:35', 'Ana', 'L1', 'A-05-01-01', 1),                 /* 30 minutos em ponto depois do bipe de antes: ainda a mesma viagem */
      sep('13:05:00.001', 'Ana', 'L1', 'A-01-01-01', 1),          /* 30 minutos e 1 milésimo depois: OUTRA viagem */
      sep('12:02', 'Ana', 'L2', 'C-01-01-01', 1),                 /* outra lista no meio: a viagem dela */
      sep('12:02:10', 'Ana', 'L2', 'C-01-02-01', 2),              /* …e outra posição do mesmo prédio em seguida: a MESMA parada */
      sep('12:03', 'Ana', '', 'C-02-01-01', 5),                   /* sem lista: a viagem dela */
      sep('12:04', '', 'L9', 'D-01-01-01', 1),                    /* sem nome: a pessoa sem nome */
      sep('12:04:30', null, 'L9', 'D-01-01-01', null),            /* sem nome (null) e sem o `qtd`: a quantidade é o antes − depois… */
      sep('12:06', 'Ana', 'L1', 'BALCAO', 3),                     /* a posição que não se lê: fora, contada */
      sep('12:06', 'Ana', 'L1', '', 3),                           /* sem posição: fora, contada */
      Object.assign(sep('12:06', 'Ana', 'L1', 'A-01-01-01', 3), { quando: 'sem data' }),   /* sem data: fora, contada */
      sep('12:06', 'Ana', 'L1', 'A-01-01-01', null, { celulas: [{ endereco: 'A-01-01-01' }] }),   /* sem quantidade que se saiba: fora, contada */
      Object.assign(sep('12:06', 'Ana', 'L1', 'A-01-01-01', 3), { celulas: 'x' }),         /* sem a célula: fora, contada */
      { tipo: 'mover', quando: '2026-12-13T12:06:00.000Z', quem: 'Ana', qtd: 9, celulas: [{ endereco: 'D-21-01-01', antes: 9, depois: 0 }] },   /* não é separação: nem entra, nem é "ignorada" */
      null, 'texto',
    ];
    CASA[9].celulas = [{ endereco: 'D-01-01-01', antes: 8, depois: 5 }];
    const VIZ = [
      sep('12:02:30', 'Beto', 'G1', 'D-21-01-01', 3),
      sep('12:00:30', 'Ana', 'L1', 'A-03-01-01', 7),              /* o bipe da Ana no histórico da vizinha entra na viagem dela, na hora dele */
    ];
    const r = C.viagens([{ linhas: CASA, dona: null }, { linhas: VIZ, dona: { id: 'good', nome: 'GOOD' } }, null, { linhas: 'x' }, {}]);
    assert.deepStrictEqual(r.viagens, [
      { quem: 'Ana', lista: 'L1', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:35:00.000Z', bipes: 5, unidades: 15, paradas: [['A-01', 1, 2], ['A-03', 1, 7], ['A-01', 1, 1], ['B-03', 1, 4], ['A-05', 1, 1]] },
      { quem: 'Ana', lista: 'L2', inicio: '2026-12-13T12:02:00.000Z', fim: '2026-12-13T12:02:10.000Z', bipes: 2, unidades: 3, paradas: [['C-01', 2, 3]] },
      { quem: 'Beto', lista: 'G1', inicio: '2026-12-13T12:02:30.000Z', fim: '2026-12-13T12:02:30.000Z', bipes: 1, unidades: 3, paradas: [['D-21', 1, 3]], empresa: 'good', empresa_nome: 'GOOD' },
      { quem: 'Ana', lista: '', inicio: '2026-12-13T12:03:00.000Z', fim: '2026-12-13T12:03:00.000Z', bipes: 1, unidades: 5, paradas: [['C-02', 1, 5]] },
      { quem: '', lista: 'L9', inicio: '2026-12-13T12:04:00.000Z', fim: '2026-12-13T12:04:30.000Z', bipes: 2, unidades: 4, paradas: [['D-01', 2, 4]] },
      { quem: 'Ana', lista: 'L1', inicio: '2026-12-13T13:05:00.001Z', fim: '2026-12-13T13:05:00.001Z', bipes: 1, unidades: 1, paradas: [['A-01', 1, 1]] },
    ], 'as viagens, na ordem do 1º bipe de cada uma');
    assert.strictEqual(r.ignoradas, 5, 'as 5 linhas que não dá pra pôr no caminho ficam de fora — e são contadas (o que não é separação não conta)');
    /* a empresa da viagem é a do histórico do 1º bipe dela */
    const mista = C.viagens([{ linhas: [sep('12:01', 'Ana', 'L1', 'A-01-01-01', 1)], dona: null }, { linhas: [sep('12:00', 'Ana', 'L1', 'A-03-01-01', 1)], dona: { id: 'good' } }]).viagens;
    assert.deepStrictEqual(mista, [{ quem: 'Ana', lista: 'L1', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:01:00.000Z', bipes: 2, unidades: 2, paradas: [['A-03', 1, 1], ['A-01', 1, 1]], empresa: 'good', empresa_nome: 'good' }], 'sem o nome da empresa, o id');
    /* na mesma hora, a ordem em que as linhas vieram (a parte de antes primeiro) */
    const juntas = C.viagens([{ linhas: [sep('12:00', 'Ana', 'L1', 'A-01-01-01', 1), sep('12:00', 'Ana', 'L1', 'B-01-01-01', 1)], dona: null }, { linhas: [sep('12:00', 'Ana', 'L1', 'C-01-01-01', 1)], dona: { id: 'good', nome: 'GOOD' } }]).viagens[0];
    assert.deepStrictEqual(juntas.paradas.map((p) => p[0]), ['A-01', 'B-01', 'C-01']);
    /* a hora fora de ordem no arquivo: vale a hora */
    assert.deepStrictEqual(C.viagens([{ linhas: [sep('12:10', 'Ana', 'L1', 'B-01-01-01', 1), sep('12:00', 'Ana', 'L1', 'A-01-01-01', 1)], dona: null }]).viagens[0].paradas.map((p) => p[0]), ['A-01', 'B-01']);
    /* duas pessoas na MESMA lista (a lista dividida entre os estoquistas): uma viagem de cada uma */
    const duas = C.viagens([{ linhas: [sep('12:00', 'Ana', 'L1', 'A-01-01-01', 1), sep('12:01', 'Beto', 'L1', 'D-01-01-01', 1), sep('12:02', 'Ana', 'L1', 'A-03-01-01', 1)], dona: null }]).viagens;
    assert.deepStrictEqual(duas.map((v) => [v.quem, v.paradas.map((p) => p[0]).join(' ')]), [['Ana', 'A-01 A-03'], ['Beto', 'D-01']]);
    /* o nome com espaço em volta é a mesma pessoa; a caixa da letra não (o nome vem do login) */
    assert.deepStrictEqual(C.viagens([{ linhas: [sep('12:00', ' Ana ', 'L1', 'A-01-01-01', 1), sep('12:01', 'Ana', 'L1', 'B-01-01-01', 1), sep('12:02', 'ana', 'L1', 'C-01-01-01', 1)], dona: null }]).viagens.map((v) => [v.quem, v.bipes]), [['Ana', 2], ['ana', 1]]);
    assert.deepStrictEqual([C.viagens(null), C.viagens([]), C.viagens('x'), C.viagens([{ linhas: [] }]), C.PAUSA_MIN], [{ viagens: [], ignoradas: 0 }, { viagens: [], ignoradas: 0 }, { viagens: [], ignoradas: 0 }, { viagens: [], ignoradas: 0 }, 30]); }

  /* ═══ C — a rota ═══ */
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const AGORA = Date.parse('2026-12-13T14:30:00.000Z');
  const criarRota = (extra) => RR.criar(Object.assign({ prefixo: '/g', json, validarSessao: (c) => c || null, marca, souAdmin: (n) => n === 'chefe', agora: () => AGORA, empresaId: 'girassol', empresaNome: 'Girassol' }, extra));
  const chamar = async (h, method, rota, quem) => { const res = { writeHead(st) { this.st = st; }, end(b) { this.html = b; } }; const atendeu = await h({ headers: { cookie: quem } }, res, new URL('http://x/g' + rota), method); return Object.assign(res, { atendeu }); };
  const leitor = (linhas, extra) => { const pedidos = []; const f = (o) => { pedidos.push(JSON.parse(JSON.stringify(o))); return Object.assign({ ok: true, linhas: linhas.filter((l) => o.tipos.indexOf(l.tipo) >= 0 && (!o.desde || l.quando >= o.desde)), inteiro: true, antiga: linhas.length ? linhas[0].quando : null }, extra); }; f.pedidos = pedidos; return f; };
  const MEU = [Object.assign(sep('12:00', 'lu', 'L1', 'D-01-01-01', 2), { quando: '2026-12-06T12:00:00.000Z' }), sep('12:00', 'lu', 'L2', 'D-01-01-01', 3), sep('12:03', 'lu', 'L2', 'A-01-01-01', 1)];
  const DELA = [sep('12:01', 'bia', '', 'D-21-01-01', 7)];
  { const meu = leitor(MEU), dela = leitor(DELA);
    const h = criarRota({ lancamentosDesde: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: dela } }) });
    /* só admin, só GET — e o que não é dela não é com ela */
    assert.deepStrictEqual([(await chamar(h, 'GET', '/galpao-relatorios-caminho', '')).st, (await chamar(h, 'GET', '/galpao-relatorios-caminho', 'lu')).st, (await chamar(h, 'GET', '/galpao-relatorios-caminho', 'lu')).corpo,
      (await chamar(h, 'POST', '/galpao-relatorios-caminho', 'chefe')).st, (await chamar(h, 'POST', '/galpao-relatorios-caminho', 'lu')).st], [401, 403, { ok: false, erro: 'só admin' }, 405, 403]);
    assert.strictEqual(meu.pedidos.length + dela.pedidos.length, 0, 'quem não é admin (ou o método errado) nem chega a ler o histórico — o estoquista não vê o caminho dos outros');
    for (const rota of ['/galpao-relatorios-caminh', '/galpao-relatorios-caminho-x', '/galpao-relatorios-caminho/', '/galpao-relatorios-caminhos']) assert.strictEqual((await chamar(h, 'GET', rota, 'chefe')).atendeu, false, rota + ': não é com ela');
    assert.strictEqual((await chamar(criarRota({ lancamentosDesde: meu, souAdmin: () => 'sim' }), 'GET', '/galpao-relatorios-caminho', 'chefe')).st, 403, 'admin é o `true` da regra');
    /* os últimos 7 dias, das duas empresas (a viagem da vizinha carimbada) — a resposta inteira */
    let x = await chamar(h, 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
    assert.deepStrictEqual([x.atendeu, x.st, meu.pedidos, dela.pedidos], [true, 200, [{ tipos: ['separacao'], desde: '2026-12-07T03:00:00.000Z' }], [{ tipos: ['separacao'], desde: '2026-12-07T03:00:00.000Z' }]], 'as duas leem as separações do mesmo período');
    assert.deepStrictEqual(x.corpo, { ok: true, dias: 7, desde: '2026-12-07T03:00:00.000Z', ate: '2026-12-13T14:30:00.000Z', completo: true, lido_desde: null, pausa_min: 30,
      viagens: [{ quem: 'lu', lista: 'L2', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:03:00.000Z', bipes: 2, unidades: 4, paradas: [['D-01', 1, 3], ['A-01', 1, 1]] },
        { quem: 'bia', lista: '', inicio: '2026-12-13T12:01:00.000Z', fim: '2026-12-13T12:01:00.000Z', bipes: 1, unidades: 7, paradas: [['D-21', 1, 7]], empresa: 'good', empresa_nome: 'GOOD' }],
      ignoradas: 0,
      por_empresa: { girassol: [{ quem: 'lu', lista: 'L2', inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:03:00.000Z', bipes: 2, unidades: 4, paradas: [['D-01', 1, 3], ['A-01', 1, 1]] }],
        good: [{ quem: 'bia', lista: '', inicio: '2026-12-13T12:01:00.000Z', fim: '2026-12-13T12:01:00.000Z', bipes: 1, unidades: 7, paradas: [['D-21', 1, 7]], empresa: 'good', empresa_nome: 'GOOD' }] },
      leituras: [{ id: 'girassol', nome: 'Girassol', propria: true, completo: true, lido_desde: null, ignoradas: 0 }, { id: 'good', nome: 'GOOD', completo: true, lido_desde: null, ignoradas: 0 }],
      vizinha: { id: 'good', nome: 'GOOD' } }, 'a resposta inteira');
    /* (13/12, Codex #1297) a MESMA pessoa na MESMA lista bipando produto das duas empresas: a viagem das duas juntas é uma (a empresa do 1º
       bipe); a de cada empresa é refeita SÓ com os bipes dela — 2 da Girassol e 7 da GOOD não viram 9 "só Girassol" */
    { const misto = leitor(DELA.concat([sep('12:02', 'lu', 'L2', 'B-01-01-01', 7)]));
      const y = await chamar(criarRota({ lancamentosDesde: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: misto } }) }), 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
      const resumo = (vs) => vs.map((v) => [v.quem, v.lista, v.bipes, v.unidades, v.paradas.map((p) => p[0]).join(' '), v.empresa || '']);
      assert.deepStrictEqual([resumo(y.corpo.viagens), resumo(y.corpo.por_empresa.girassol), resumo(y.corpo.por_empresa.good)],
        [[['lu', 'L2', 3, 11, 'D-01 B-01 A-01', ''], ['bia', '', 1, 7, 'D-21', 'good']], [['lu', 'L2', 2, 4, 'D-01 A-01', '']], [['bia', '', 1, 7, 'D-21', 'good'], ['lu', 'L2', 1, 7, 'B-01', 'good']]],
        'as viagens de cada empresa não são as juntadas filtradas'); }
    /* sem os dias: desde o começo (a viagem de 06/12 entra) */
    x = await chamar(h, 'GET', '/galpao-relatorios-caminho', 'chefe');
    assert.deepStrictEqual([x.corpo.dias, x.corpo.desde, x.corpo.viagens.map((v) => v.quem + ' ' + v.lista + ' ' + v.inicio.slice(8, 10)), meu.pedidos[meu.pedidos.length - 1].desde], [null, null, ['lu L1 06', 'lu L2 13', 'bia  13'], null]);
    x = await chamar(h, 'GET', '/galpao-relatorios-caminho?dias=99999', 'chefe');
    assert.strictEqual(x.corpo.dias, 366);
    /* a rota das SAÍDAS continua sem o nome de quem separou (a mesma leitura serve as duas) */
    x = await chamar(h, 'GET', '/galpao-relatorios-saidas?dias=7', 'chefe');
    assert.ok(x.st === 200 && x.corpo.saidas.length === 3 && !/"quem"|"lu"|"bia"/.test(JSON.stringify(x.corpo)), JSON.stringify(x.corpo).slice(0, 300));
    /* nada no período: nenhuma viagem de verdade (as duas leram) */
    x = await chamar(criarRota({ lancamentosDesde: leitor([]), vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor([]) } }) }), 'GET', '/galpao-relatorios-caminho?dias=2', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo.viagens, x.corpo.completo, x.corpo.ignoradas, x.corpo.vizinha], [200, [], true, 0, { id: 'good', nome: 'GOOD' }]); }
  { /* a VIZINHA fora do ar não esconde o que é daqui — e a resposta DIZ */
    for (const [viz, erro] of [[{ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }) } }, 'não consegui ler o histórico do galpão'],
      [{ id: 'good', nome: 'GOOD', local: { lancamentosDesde: () => { throw new Error('estourou'); } } }, 'estourou'], [{ id: 'good', nome: 'GOOD', local: {} }, 'o WMS da GOOD não está no ar'], [{ id: 'good', nome: 'GOOD' }, 'o WMS da GOOD não está no ar']]) {
      const x = await chamar(criarRota({ lancamentosDesde: leitor(MEU), vizinha: () => viz }), 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo.viagens.map((v) => v.quem), x.corpo.vizinha], [200, ['lu'], { id: 'good', nome: 'GOOD', erro }], erro);
    }
    /* sem vizinha (o galpão de uma empresa só), a vizinha que é ela mesma e a que estoura ao ser perguntada: só o daqui, sem aviso */
    for (const viz of [undefined, () => null, () => ({ id: 'girassol', nome: 'Girassol', local: { lancamentosDesde: leitor(DELA) } }), () => { throw new Error('x'); }]) {
      const x = await chamar(criarRota({ lancamentosDesde: leitor(MEU), vizinha: viz }), 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo.viagens.length, 'vizinha' in x.corpo], [200, 1, false]);
    }
    /* o histórico DAQUI que não leu: erro — nunca "nenhuma viagem" */
    for (const [meu, erro] of [[() => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }), 'não consegui ler o histórico do galpão'], [() => { throw new Error('disco fora'); }, 'disco fora'], [() => ({ ok: true }), 'sem resposta'], [undefined, 'os relatórios estão sem o histórico do galpão']]) {
      const x = await chamar(criarRota({ lancamentosDesde: meu, vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor(DELA) } }) }), 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
      assert.deepStrictEqual([x.st, x.corpo], [500, { ok: false, erro }], erro);
    } }
  { /* a leitura que cortou antes do começo do período: `completo` false e de quando pra cá o número é inteiro */
    const cortado = leitor(MEU, { inteiro: false, antiga: '2026-12-10T00:00:00.000Z' });
    let x = await chamar(criarRota({ lancamentosDesde: cortado }), 'GET', '/galpao-relatorios-caminho?dias=7', 'chefe');
    assert.deepStrictEqual([x.corpo.completo, x.corpo.lido_desde], [false, '2026-12-10T00:00:00.000Z'], 'os 7 dias começam em 07/12, a leitura em 10/12');
    x = await chamar(criarRota({ lancamentosDesde: cortado }), 'GET', '/galpao-relatorios-caminho?dias=2', 'chefe');
    assert.deepStrictEqual([x.corpo.completo, x.corpo.lido_desde], [true, '2026-12-10T00:00:00.000Z'], 'os 2 dias começam depois do corte: inteiro');
    x = await chamar(criarRota({ lancamentosDesde: leitor(MEU), vizinha: () => ({ id: 'good', nome: 'GOOD', local: { lancamentosDesde: leitor(DELA, { inteiro: false, antiga: '2026-12-12T00:00:00.000Z' }) } }) }), 'GET', '/galpao-relatorios-caminho', 'chefe');
    assert.deepStrictEqual([x.corpo.completo, x.corpo.lido_desde], [false, '2026-12-12T00:00:00.000Z'], 'a da vizinha cortada, sem período: incompleto'); }

  /* ═══ D — a ligação de verdade ═══ */
  { process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json'); process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
    const { criar: criarOp, PECAS } = require('../lib/checkout/rotas-operacao');
    const V = require('../lib/checkout/galpao-vizinha'); V._limpar();
    const Pc = (id, pasta) => {
      const pecas = {}; for (const n of PECAS) pecas[n] = () => {};
      return Object.assign(pecas, { tag: id.toUpperCase(), marca: require(path.join(raiz, pasta, 'painel-marca.js')),
        PAUSA_MS: 0, CACHE_DIR: path.join(tmp, 'op-' + id), locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: path.join(tmp, 'op-' + id, 'conf.json'),
        statusValores: {}, statusDetalhes: {}, statusMlSync: {}, ehAdmin: (n) => n === 'chefe', lerAdmins: () => ['chefe'],
        validarSessao: (c) => c || null, readBody: async (req) => req.corpo, json: (res, st, o) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(o)); },
        readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } },
        montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }) });
    };
    const ops = { girassol: criarOp('girassol', Pc('girassol', 'girassol-backup-offline')), good: criarOp('good', Pc('good', 'good-checkout-offline')), amb: criarOp('ambtotal', Pc('amb', 'amb-checkout-offline')) };
    const pref = { girassol: '/girassol-backup-offline', good: '/good-checkout-offline', amb: '/amb-checkout-offline' };
    const op = async (emp, method, rota, quem) => { const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } }; await ops[emp]({ headers: { cookie: quem } }, res, new URL('http://x' + pref[emp] + rota), method); return res; };
    const hoje = Date.now();
    const eG = GE.criar({ arquivo: path.join(tmp, 'op-girassol', 'galpao-estoque.json') }), eO = GE.criar({ arquivo: path.join(tmp, 'op-good', 'galpao-estoque.json') });
    assert.ok(eG.definir({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 10, quem: 'ana', agora: hoje - 9000, produto: { id: 1, nome: 'Lixa 80', codigo: 'KJ-1' } }).ok);
    assert.ok(eG.definir({ endereco: 'A-03-01-01', sku: 'KJ-1', qtd: 10, quem: 'ana', agora: hoje - 8000, produto: { id: 1, nome: 'Lixa 80', codigo: 'KJ-1' } }).ok);
    assert.ok(eG.separar({ endereco: 'D-01-01-01', sku: 'KJ-1', qtd: 3, quem: 'lu', agora: hoje - 4000, lista: 'L1' }).ok);
    assert.ok(eG.separar({ endereco: 'A-03-01-01', sku: 'KJ-1', qtd: 2, quem: 'lu', agora: hoje - 3500, lista: 'L1' }).ok);
    assert.ok(eO.definir({ endereco: 'D-01-02-01', sku: 'GD-1', qtd: 20, quem: 'bia', agora: hoje - 3000, produto: { id: 2, nome: 'Disco', codigo: 'GD-1' } }).ok);
    assert.ok(eO.separar({ endereco: 'D-01-02-01', sku: 'GD-1', qtd: 8, quem: 'bia', agora: hoje - 2000 }).ok);
    for (const [emp, vizinha] of [['girassol', 'good'], ['good', 'girassol']]) {
      const x = await op(emp, 'GET', '/galpao-relatorios-caminho?dias=1', 'chefe');
      assert.ok(x.st === 200 && x.corpo.ok === true, emp + ': HTTP ' + x.st + ' ' + JSON.stringify(x.corpo).slice(0, 200));
      assert.deepStrictEqual(x.corpo.viagens.map((v) => [v.quem, v.lista, v.bipes, v.unidades, v.paradas, v.empresa || '']),
        [['lu', 'L1', 2, 5, [['D-01', 1, 3], ['A-03', 1, 2]], emp === 'girassol' ? '' : 'girassol'], ['bia', '', 1, 8, [['D-01', 1, 8]], emp === 'good' ? '' : 'good']],
        emp + ': a tela de cada empresa vê as viagens das DUAS, do histórico de verdade de cada uma (a da vizinha com o nome dela)');
      assert.deepStrictEqual([x.corpo.completo, x.corpo.vizinha.id, x.corpo.vizinha.erro, x.corpo.pausa_min, x.corpo.ignoradas], [true, vizinha, undefined, 30, 0]);
      assert.deepStrictEqual([(await op(emp, 'GET', '/galpao-relatorios-caminho', 'ana')).st, (await op(emp, 'GET', '/galpao-relatorios-caminho', '')).st, (await op(emp, 'POST', '/galpao-relatorios-caminho', 'chefe')).st], [403, 401, 405], emp + ': só o admin, só GET');
    }
    /* a AMB (o WMS desligado na ficha): "desligado" — nem lê histórico */
    const x = await op('amb', 'GET', '/galpao-relatorios-caminho', 'chefe');
    assert.deepStrictEqual([x.st, x.corpo && x.corpo.ok, x.corpo && x.corpo.desligado], [404, false, true], 'a AMB: desligado — ' + JSON.stringify(x.corpo));
    assert.ok(require('../lib/galpao-versao').arquivos().map((a) => String(a.arquivo || a).split(path.sep).join('/')).some((q) => q.endsWith('lib/galpao-caminho.js')), 'lib/galpao-caminho.js na conta da versão do WMS');
    V._limpar(); }

  _fim = true;
  console.log('ok — 📊 o caminho do estoquista (servidor): a separação de verdade com quem e a lista; as viagens (a mesma pessoa na mesma lista, na ordem da hora, das duas empresas; a pausa de 30 min; a parada por prédio; o que não entra é contado); a rota só admin com as duas empresas (a vizinha fora do ar é dita; o daqui que não leu é erro), `completo` quando a leitura cortou, e a ligação de verdade nas três empresas');
})().catch((er) => { console.error(er); process.exit(1); });
