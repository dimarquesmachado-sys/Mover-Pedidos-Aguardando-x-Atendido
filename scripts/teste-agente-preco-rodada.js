'use strict';
/* 13/12/2026 — AGENTES DE PREÇO: A ESTRATÉGIA, O DIÁRIO E A RODADA (docs/AGENTES-PRECO.md).
   Exercita as peças DE PRODUÇÃO (lib/agente-preco-estrategias, lib/agente-preco-diario, lib/agente-preco-rodada) com
   pastas temporárias e observações de mentira — nenhum marketplace — e prova:
   A  a estratégia cobertura: baixa quando o estoque não acaba no prazo, sobe quando acaba antes, não mexe dentro da
      tolerância, e sem dado não propõe nada (dizendo o que faltou); a controle nunca propõe;
   B  o diário: uma linha por decisão no arquivo do MÊS DE SÃO PAULO; só os campos conhecidos; entrada inválida lança;
      linha cortada contada como ilegível (nunca some calada); o que conta como mudança e o "hoje" de São Paulo;
   C  a rodada inteira em SOMBRA: propõe, mede, julga, registra — e na rodada seguinte o intervalo segura o mesmo anúncio;
      o teto do dia vale DENTRO da rodada; desligado/freado não roda; autônomo sem mão registra SEM_MAOS e não mexe;
      diário com linha ilegível = tudo adiado; diário que não grava = rodada parada; duas rodadas juntas = a 2ª não roda. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../lib/agente-preco-estrategias');
const D = require('../lib/agente-preco-diario');
const R = require('../lib/agente-preco-rodada');
const CFG = require('../lib/agente-preco-config');
const MG = require('../lib/agente-preco-margem');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agente-preco-rodada-'));
const AGORA = Date.parse('2026-12-13T15:00:00Z');   /* 12h de São Paulo */

(async () => {
  /* ═══ A — estratégias ═══ */
  const OBS = (m) => Object.assign({ empresa: 'ambtotal', sku: 'KP16', canal: 'mercado_livre', anuncio: 'MLB1', preco_atual: 100, saldo: 100, venda_dia: 1, prazo_dias: 60 }, m || {});
  {
    const lento = E.cobertura(OBS());              /* 100 dias de cobertura pra 60 de prazo → baixa 3% */
    assert.strictEqual(lento.propostas.length, 1);
    assert.deepStrictEqual([lento.propostas[0].preco_novo, lento.propostas[0].acao, lento.propostas[0].estrategia, lento.pulou], [97, 'preco', 'cobertura', null]);
    assert.ok(/100 em estoque, 1 por dia → cobertura de 100 dias pra um prazo de 60 dias \(±20%\): baixar 3% \(100\.00 → 97\.00\)/.test(lento.propostas[0].motivo), lento.propostas[0].motivo);
    assert.strictEqual(E.cobertura(OBS({ venda_dia: 3 })).propostas[0].preco_novo, 103, '33 dias pra 60 → sobe');
    assert.deepStrictEqual(E.cobertura(OBS({ venda_dia: 100 / 55 })), { propostas: [], pulou: null }, 'dentro da tolerância não mexe');
    assert.deepStrictEqual(E.cobertura(OBS({ venda_dia: 100 / 72 })), { propostas: [], pulou: null }, '72 dias = exatamente +20%: não mexe');
    assert.strictEqual(E.cobertura(OBS({ venda_dia: 0 })).propostas[0].preco_novo, 97, 'parado com estoque → baixa');
    assert.ok(/sem venda no período/.test(E.cobertura(OBS({ venda_dia: 0 })).propostas[0].motivo));
    assert.deepStrictEqual(E.cobertura(OBS({ saldo: 0 })), { propostas: [], pulou: 'sem estoque' });
    assert.deepStrictEqual(E.cobertura(OBS({ saldo: null, venda_dia: undefined })), { propostas: [], pulou: 'sem dado: estoque, venda por dia' });
    assert.deepStrictEqual(E.cobertura(OBS({ prazo_dias: null })), { propostas: [], pulou: 'sem dado: prazo' });
    assert.strictEqual(E.cobertura(OBS({ preco_atual: 19.9 })).propostas[0].preco_novo, 19.31, 'arredonda pro lado do preço de hoje (28/12, Codex A147): 19,303 baixaria mais que os 3%');
    assert.deepStrictEqual([E.cobertura(OBS({ preco_atual: 99.99, venda_dia: 3 }), { passo_pct: 5 }).propostas[0].preco_novo, E.cobertura(OBS({ preco_atual: 120, venda_dia: 3 })).propostas[0].preco_novo, E.cobertura(OBS({ preco_atual: 120 })).propostas[0].preco_novo], [104.98, 123.6, 116.4], 'nunca passa do passo; o que já é centavo exato não muda');
    assert.strictEqual(E.cobertura(OBS({ preco_atual: 0.1 })).propostas.length, 0, 'passo que não muda o centavo não vira proposta');
    assert.strictEqual(E.cobertura(OBS(), { passo_pct: 1 }).propostas[0].preco_novo, 99);
    assert.deepStrictEqual(E.controle(OBS()), { propostas: [], pulou: null });
  }

  /* ═══ B — diário ═══ */
  {
    const dir = path.join(tmp, 'diario');
    const ent = (m) => Object.assign({ empresa: 'ambtotal', sku: 'KP16', anuncio: 'MLB1', decisao: 'sombra', codigo: 'OK', efeito: 'simulada' }, m || {});
    D.registrar(dir, ent({ cliente: 'Fulano', token: 'segredo' }), { agora: AGORA });
    const virada = Date.parse('2027-01-01T02:30:00Z');   /* 23h30 de 31/12 em São Paulo */
    D.registrar(dir, ent({ anuncio: 'MLB2' }), { agora: virada });
    assert.ok(fs.existsSync(D.arquivoDoMes(dir, '2026-12')) && !fs.existsSync(D.arquivoDoMes(dir, '2027-01')), 'o mês é o de São Paulo');
    const lido = D.lerMes(dir, '2026-12');
    assert.deepStrictEqual([lido.entradas.length, lido.ilegiveis], [2, 0]);
    assert.ok(!('cliente' in lido.entradas[0]) && !('token' in lido.entradas[0]), 'campo fora da lista não entra no diário');
    assert.strictEqual(lido.entradas[0].em, new Date(AGORA).toISOString());
    for (const ruim of [{ decisao: 'talvez' }, { efeito: 'quase' }, { codigo: '' }, { empresa: undefined }]) assert.throws(() => D.registrar(dir, ent(ruim), { agora: AGORA }), JSON.stringify(ruim));
    const grande = D.registrar(dir, ent({ motivo_estrategia: 'x'.repeat(40000) }), { agora: AGORA });
    assert.ok(grande.motivo_estrategia.length < 2100, 'texto enorme é cortado, a linha fica');
    /* processo morto no meio da escrita */
    fs.appendFileSync(D.arquivoDoMes(dir, '2026-12'), '{"em":"2026-12-13T15:01:00.000Z","empresa":"amb');
    const cortado = D.lerMes(dir, '2026-12');
    assert.deepStrictEqual([cortado.entradas.length, cortado.ilegiveis], [3, 1]);
    /* (Codex #1294) a decisão seguinte NÃO cola no pedaço cortado: entra na linha dela, e o pedaço segue ilegível */
    D.registrar(dir, ent({ anuncio: 'MLB7' }), { agora: AGORA });
    const depois = D.lerMes(dir, '2026-12');
    assert.deepStrictEqual([depois.entradas.length, depois.ilegiveis, depois.entradas[3].anuncio], [4, 1, 'MLB7']);
    assert.deepStrictEqual(D.lerMes(dir, '2025-01'), { entradas: [], ilegiveis: 0 }, 'mês sem arquivo não é erro');

    const dir2 = path.join(tmp, 'recentes');
    D.registrar(dir2, ent({ anuncio: 'A' }), { agora: Date.parse('2026-11-20T15:00:00Z') });                       /* mês anterior */
    D.registrar(dir2, ent({ anuncio: 'B', efeito: 'executada', decisao: 'executar' }), { agora: AGORA - 3600e3 });     /* hoje */
    D.registrar(dir2, ent({ anuncio: 'C', efeito: 'pendente_aprovacao', decisao: 'aprovar' }), { agora: AGORA });     /* não conta */
    D.registrar(dir2, ent({ anuncio: 'D' }), { agora: Date.parse('2026-12-13T02:00:00Z') });                       /* 23h de 12/12 em SP: não é hoje */
    const rc = D.recentes(dir2, { agora: AGORA });
    assert.deepStrictEqual([rc.historico.map((h) => h.anuncio).sort(), rc.acoes_hoje, rc.ilegiveis], [['A', 'B', 'D'], 1, 0]);
    /* 28/12 (Codex A146): JSON que abre mas não diz QUANDO, o efeito ou o anúncio da mudança não é linha lida — e com uma dessas a rodada não sabe
       quantas mudanças já fez hoje: adia todas, em vez de usar a folga */
    const boa = { em: new Date(AGORA).toISOString(), efeito: 'simulada', anuncio: 'Z' }, dir3 = path.join(tmp, 'diario-torto'), arq = D.arquivoDoMes(dir3, '2026-12');
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    for (const [ruim, n] of [[{}, 1], [[], 1], [[boa], 1], [7, 1], [Object.assign({}, boa, { em: undefined }), 1], [Object.assign({}, boa, { em: 'ontem' }), 1], [Object.assign({}, boa, { em: 1797260400000 }), 1], [Object.assign({}, boa, { efeito: undefined }), 1], [Object.assign({}, boa, { efeito: 'quase' }), 1],
      [Object.assign({}, boa, { anuncio: undefined }), 1], [Object.assign({}, boa, { anuncio: ' ' }), 1], [{ em: boa.em, efeito: 'nenhum' }, 0], [boa, 0]]) {
      fs.writeFileSync(arq, JSON.stringify(boa) + '\n' + JSON.stringify(ruim) + '\n');
      const lido = D.recentes(dir3, { agora: AGORA }); assert.deepStrictEqual([lido.ilegiveis, D.lerMes(dir3, '2026-12').entradas.length], [n, 2 - n], JSON.stringify(ruim));
    }
    assert.throws(() => D.registrar(dir3, ent({ anuncio: undefined }), { agora: AGORA }), /sem dizer em qual anúncio/); assert.ok(D.registrar(dir3, ent({ anuncio: undefined, efeito: 'nenhum', decisao: 'recusar' }), { agora: AGORA }), 'o que não mudou nada pode não dizer o anúncio');
  }

  /* ═══ C — a rodada ═══ */
  const BOA = { modo: 'sombra', empresa: 'amb', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 3, skus: ['KP16', 'LX-80', 'CX9'], prazo_dias_padrao: 60, acoes_max_dia: 2 };
  const pasta = (nome, cfg) => { const d = path.join(tmp, nome); fs.mkdirSync(d, { recursive: true }); if (cfg) fs.writeFileSync(path.join(d, CFG.ARQUIVO), JSON.stringify(cfg)); return d; };
  const ANUNCIO_OK = { status: 'active', automatizado: false, promocao_ativa: false };
  const obsDe = (sku, anuncio, m) => Object.assign({ sku, canal: 'mercado_livre', anuncio, preco_atual: 100, saldo: 100, venda_dia: 1, anuncio_info: ANUNCIO_OK }, m || {});
  const OBS4_BASE = () => [obsDe('KP16', 'MLB1'), obsDe('LX-80', 'MLB2'), obsDe('CX9', 'MLB3'), obsDe('FORA', 'MLB9'), obsDe('KP16', 'MLB4', { saldo: null })];
  const medidas = [];
  const margemDe = async (obs, preco) => {
    medidas.push([obs.anuncio, preco]);
    return MG.margemUnitaria({ preco, custo: 30, tarifa: { valor: preco * 0.165, preco_ref: preco, fonte: 'teste' }, frete: { valor: 12.35, preco_ref: preco, fonte: 'teste' },
      aliquota: { valor: 10, fonte: 'painel' }, folga_imposto_pp: 0 });
  };
  {
    const dir = pasta('sombra', BOA);
    const OBS4 = OBS4_BASE();
    const r1 = await R.rodada({ empresa: 'amb', dir, observacoes: OBS4, margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([r1.rodou, r1.ok, r1.modo, r1.observados, r1.fora_da_lista, r1.propostas, r1.registradas], [true, true, 'sombra', 5, 1, 3, 3]);
    assert.deepStrictEqual(r1.decisoes, { sombra: 2, adiar: 1 }, 'o teto do dia (2) vale DENTRO da rodada: a 3ª mudança fica pra amanhã');
    assert.deepStrictEqual(r1.pulados, [{ sku: 'KP16', anuncio: 'MLB4', motivo: 'sem dado: estoque' }]);
    /* 28/12 (Codex A141): observação que diz ser de outra empresa não é medida, não vira proposta nem linha no diário; o apelido da mesma empresa vale */
    { const dirE = pasta('outra-empresa', BOA), n0 = medidas.length;
      const rE = await R.rodada({ empresa: 'amb', dir: dirE, observacoes: [obsDe('KP16', 'MLB1', { empresa: 'girassol' }), obsDe('LX-80', 'MLB2', { empresa: 'nao-existe' }), obsDe('FORA', 'MLB9', { empresa: 'girassol' })], margemDe, agora: AGORA, env: {} });
      assert.deepStrictEqual([rE.rodou, rE.de_outra_empresa, rE.fora_da_lista, rE.propostas, rE.registradas, medidas.length - n0, fs.existsSync(D.arquivoDoMes(dirE, '2026-12'))], [true, 2, 1, 0, 0, 0, false]);
      const rA = await R.rodada({ empresa: 'amb', dir: dirE, observacoes: [obsDe('KP16', 'MLB1', { empresa: 'ambtotal' }), obsDe('LX-80', 'MLB2', { empresa: 'amb' })], margemDe, agora: AGORA, env: {} }); assert.deepStrictEqual([rA.de_outra_empresa, rA.registradas], [0, 2]); medidas.length = n0; }
    assert.deepStrictEqual(medidas.slice(0, 2), [['MLB3', 97], ['MLB3', 100]], 'mede no preço novo E no de hoje (na ordem fixa: o SKU CX9 vem antes)');
    const linhas = D.lerMes(dir, '2026-12').entradas;
    assert.deepStrictEqual(linhas.map((l) => [l.anuncio, l.decisao, l.codigo, l.efeito]),
      [['MLB3', 'sombra', 'OK', 'simulada'], ['MLB1', 'sombra', 'OK', 'simulada'], ['MLB2', 'adiar', 'TETO_DIA', 'nenhum']],
      'teto apertado: passa pela ordem do SKU (CX9, KP16), não pela ordem em que a lista chegou');
    assert.ok(linhas[0].margem && linhas[0].margem.mc === 28.94 && /cobertura de 100 dias/.test(linhas[0].motivo_estrategia), 'o diário guarda os números e o porquê');
    assert.ok(linhas.every((l) => l.rodada === linhas[0].rodada && l.empresa === 'ambtotal'));

    /* rodada seguinte, 2h depois: o teto do dia segue cheio; o anúncio já mexido está no intervalo. O nunca mexido
       (MLB2) vem primeiro mesmo chegando por último */
    const r2 = await R.rodada({ empresa: 'ambtotal', dir, observacoes: [obsDe('KP16', 'MLB1'), obsDe('LX-80', 'MLB2')], margemDe, agora: AGORA + 2 * 3600e3, env: {} });
    assert.deepStrictEqual(r2.decisoes, { adiar: 2 });
    const ult = D.lerMes(dir, '2026-12').entradas.slice(-2);
    assert.deepStrictEqual(ult.map((l) => [l.anuncio, l.codigo]), [['MLB2', 'TETO_DIA'], ['MLB1', 'INTERVALO']]);

    /* no dia seguinte (25h depois) volta a poder */
    const r3 = await R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA + 25 * 3600e3, env: {} });
    assert.deepStrictEqual(r3.decisoes, { sombra: 1 });

    /* freio e desligado: não roda nem grava */
    const antes = D.lerMes(dir, '2026-12').entradas.length;
    const fr = await R.rodada({ empresa: 'amb', dir, observacoes: OBS4, margemDe, agora: AGORA, env: { AGENTES_PRECO_DESLIGAR: '1' } });
    assert.deepStrictEqual([fr.rodou, fr.motivo], [false, 'freio AGENTES_PRECO_DESLIGAR']);
    const sem = await R.rodada({ empresa: 'girassol', dir: pasta('vazia'), observacoes: OBS4, margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([sem.rodou, sem.motivo], [false, 'sem configuração']);
    const errada = await R.rodada({ empresa: 'girassol', dir, observacoes: OBS4, margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([errada.rodou, errada.motivo], [false, 'configuração recusada'], 'o arquivo da AMB na pasta da Girassol não liga a Girassol');
    assert.strictEqual(D.lerMes(dir, '2026-12').entradas.length, antes);
  }
  {
    /* (13/12, revisão do ChatGPT no Girassol Ads: "a ordem dos produtos influencia as decisões") — a MESMA lista em 20
       ordens diferentes dá as MESMAS decisões, na mesma sequência, quando o teto do dia aperta */
    const referencia = await (async () => {
      const dir = pasta('ordem-ref', BOA);
      await R.rodada({ empresa: 'amb', dir, observacoes: OBS4_BASE(), margemDe, agora: AGORA, env: {} });
      return D.lerMes(dir, '2026-12').entradas.map((l) => [l.anuncio, l.decisao, l.codigo, l.efeito]);
    })();
    assert.deepStrictEqual(referencia.map((l) => l[0] + ':' + l[2]), ['MLB3:OK', 'MLB1:OK', 'MLB2:TETO_DIA']);
    let semente = 7;
    const sorteio = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    for (let i = 0; i < 20; i++) {
      const lista = OBS4_BASE();
      for (let j = lista.length - 1; j > 0; j--) { const k = Math.floor(sorteio() * (j + 1)); [lista[j], lista[k]] = [lista[k], lista[j]]; }
      if (i === 0) lista.reverse();
      const dir = pasta('ordem-' + i, BOA);
      await R.rodada({ empresa: 'amb', dir, observacoes: lista, margemDe, agora: AGORA, env: {} });
      assert.deepStrictEqual(D.lerMes(dir, '2026-12').entradas.map((l) => [l.anuncio, l.decisao, l.codigo, l.efeito]), referencia,
        'ordem ' + i + ': ' + lista.map((o) => o.anuncio).join(','));
    }
    /* o mesmo anúncio chegando duas vezes (com preços diferentes): vale sempre a mesma, qualquer que seja a ordem */
    const duas = [];
    for (const lista of [[obsDe('KP16', 'MLB1', { preco_atual: 120 }), obsDe('KP16', 'MLB1')], [obsDe('KP16', 'MLB1'), obsDe('KP16', 'MLB1', { preco_atual: 120 })]]) {
      const dd = pasta('ordem-dupla-' + duas.length, BOA);
      await R.rodada({ empresa: 'amb', dir: dd, observacoes: lista, margemDe, agora: AGORA, env: {} });
      duas.push(D.lerMes(dd, '2026-12').entradas.map((l) => l.preco_atual + ':' + l.codigo));
    }
    assert.deepStrictEqual(duas, [['100:OK', '120:INTERVALO'], ['100:OK', '120:INTERVALO']]);
    /* e o rodízio: no dia seguinte, o que ficou pra trás passa primeiro — senão os mesmos SKUs ganhariam a vez todo dia */
    const dir = pasta('ordem-rodizio', BOA);
    const TRES = () => [obsDe('KP16', 'MLB1'), obsDe('LX-80', 'MLB2'), obsDe('CX9', 'MLB3')];
    await R.rodada({ empresa: 'amb', dir, observacoes: TRES(), margemDe, agora: AGORA, env: {} });
    await R.rodada({ empresa: 'amb', dir, observacoes: TRES(), margemDe, agora: AGORA + 25 * 3600e3, env: {} });
    assert.deepStrictEqual(D.lerMes(dir, '2026-12').entradas.map((l) => l.anuncio + ':' + l.codigo),
      ['MLB3:OK', 'MLB1:OK', 'MLB2:TETO_DIA', 'MLB2:OK', 'MLB3:OK', 'MLB1:TETO_DIA'], 'dia 2: MLB2 (ficou pra trás) primeiro');
    /* Codex #1298: a mudança de 3 meses atrás (fora da janela de 2 meses do `recentes`) ainda conta na ordem: o nunca mexido passa antes */
    const dirV = pasta('ordem-antigo', BOA);
    D.registrar(dirV, { empresa: 'amb', sku: 'KP16', anuncio: 'MLB1', decisao: 'sombra', codigo: 'OK', efeito: 'simulada' }, { agora: Date.parse('2026-08-20T15:00:00Z') });
    await R.rodada({ empresa: 'amb', dir: dirV, observacoes: TRES(), margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual(D.lerMes(dirV, '2026-12').entradas.map((l) => l.anuncio + ':' + l.codigo),
      ['MLB3:OK', 'MLB2:OK', 'MLB1:TETO_DIA'], 'o mexido há 3 meses fica atrás dos nunca mexidos');
  }
  {
    /* autônomo sem mão: passou na gaiola, mas nada é mexido — e o diário diz isso */
    const dir = pasta('autonomo', Object.assign({}, BOA, { modo: 'autonomo' }));
    const r = await R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual(r.decisoes, { executar: 1 });
    const l = D.lerMes(dir, '2026-12').entradas[0];
    assert.deepStrictEqual([l.decisao, l.codigo, l.efeito], ['executar', 'SEM_MAOS', 'nenhum']);
    assert.strictEqual(D.recentes(dir, { agora: AGORA }).acoes_hoje, 0, 'o que não foi feito não conta como feito');
    /* aprovação: fica pendente e não conta no intervalo */
    const dirA = pasta('aprovacao', Object.assign({}, BOA, { modo: 'aprovacao' }));
    const ra = await R.rodada({ empresa: 'amb', dir: dirA, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([ra.decisoes, D.lerMes(dirA, '2026-12').entradas[0].efeito], [{ aprovar: 1 }, 'pendente_aprovacao']);
  }
  {
    /* margem que não se mede: a medição que falha vira "não sei", não derruba a rodada */
    const dir = pasta('medicao', BOA);
    const r = await R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1')], agora: AGORA, env: {},
      margemDe: async () => { throw new Error('ML respondeu 429'); } });
    const l = D.lerMes(dir, '2026-12').entradas[0];
    assert.deepStrictEqual([r.decisoes, l.codigo, l.detalhes.falta], [{ adiar: 1 }, 'MARGEM_DESCONHECIDA', ['a medição falhou: ML respondeu 429']]);
  }
  {
    /* diário com linha ilegível: não sei o que já foi feito → tudo adiado */
    const dir = pasta('ilegivel', BOA);
    fs.mkdirSync(path.join(dir, D.PASTA), { recursive: true });
    fs.writeFileSync(D.arquivoDoMes(dir, '2026-12'), '{"em":"2026-12-13T14:00:00.000Z","empresa":"ambtotal","anuncio":"MLB1","efeito":"execu');
    const r = await R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1'), obsDe('LX-80', 'MLB2')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([r.diario_ilegivel, r.decisoes], [1, { adiar: 2 }]);
    const lidas = D.lerMes(dir, '2026-12');
    assert.deepStrictEqual([lidas.entradas.length, lidas.ilegiveis], [2, 1], 'as duas decisões registradas se leem de volta; o pedaço cortado segue contado');
    assert.ok(lidas.entradas.every((l) => l.codigo === 'NAO_SEI_HISTORICO'));
  }
  {
    /* o diário não grava (disco cheio): a rodada PARA na primeira proposta — nenhum efeito sem registro */
    const dir = pasta('sem-disco', BOA);
    const orig = fs.appendFileSync;
    let r;
    fs.appendFileSync = () => { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; throw e; };
    try { r = await R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1'), obsDe('LX-80', 'MLB2')], margemDe, agora: AGORA, env: {} }); }
    finally { fs.appendFileSync = orig; }
    assert.deepStrictEqual([r.rodou, r.ok, r.registradas, r.propostas], [true, false, 0, 1], JSON.stringify(r));
    assert.ok(/^o diário não gravou \(ENOSPC.*\) — rodada parada no SKU KP16, anúncio MLB1$/.test(r.parou), r.parou);
    /* o diário que não se LÊ (algo no lugar da pasta): não roda */
    const dir2 = pasta('sem-leitura', BOA);
    fs.writeFileSync(path.join(dir2, D.PASTA), 'um arquivo no lugar da pasta do diário');
    const r2 = await R.rodada({ empresa: 'amb', dir: dir2, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.ok(r2.rodou === false && /^o diário não pôde ser lido: /.test(r2.motivo), JSON.stringify(r2));
  }
  {
    /* duas rodadas juntas na mesma empresa: a segunda não roda */
    const dir = pasta('concorrencia', BOA);
    let soltar;
    const trava = new Promise((ok) => { soltar = ok; });
    const lenta = async (obs, preco) => { await trava; return margemDe(obs, preco); };
    const p1 = R.rodada({ empresa: 'amb', dir, observacoes: [obsDe('KP16', 'MLB1')], margemDe: lenta, agora: AGORA, env: {} });
    const r2 = await R.rodada({ empresa: 'ambtotal', dir, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([r2.rodou, r2.motivo], [false, 'já tem uma rodada em andamento nesta empresa'], 'apelido e id canônico são a mesma trava');
    soltar();
    assert.deepStrictEqual((await p1).decisoes, { sombra: 1 });
    const r3 = await R.rodada({ empresa: 'amb', dir, observacoes: [], margemDe, agora: AGORA, env: {} });
    assert.strictEqual(r3.rodou, true, 'a trava solta no fim');
  }
  {
    const r = await R.rodada({ empresa: 'amb', dir: pasta('sem-margem', BOA), observacoes: [], agora: AGORA, env: {} });
    assert.deepStrictEqual([r.rodou, r.motivo], [false, 'sem a função que mede a margem']);
    assert.deepStrictEqual(await R.rodada({}), { rodou: false, motivo: 'empresa não informada' });
    /* configuração entregue pronta mas não conferida (objeto cru, ou recusada com modo de pé): não roda */
    for (const config of [{ modo_efetivo: 'sombra', ok: false, cfg: null }, { modo_efetivo: 'sombra', ok: true, cfg: { modo: 'sombra' } }]) {
      const rc = await R.rodada({ empresa: 'amb', dir: pasta('crua', null), config, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
      assert.deepStrictEqual([rc.rodou, rc.motivo], [false, 'configuração recusada'], JSON.stringify(config));
    }
    /* (Codex #1294) configuração entregue PRONTA: o freio vale igual, e ela tem que ser desta empresa */
    const dAmb = pasta('pronta-amb', BOA), dGira = pasta('pronta-girassol', null);
    const pronta = CFG.carregar(dAmb, { empresa: 'amb', env: {} });
    assert.strictEqual(pronta.modo_efetivo, 'sombra');
    const fre = await R.rodada({ empresa: 'amb', dir: dAmb, config: pronta, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: { AGENTES_PRECO_DESLIGAR: '1' } });
    assert.deepStrictEqual([fre.rodou, fre.motivo], [false, 'freio AGENTES_PRECO_DESLIGAR']);
    const outra = await R.rodada({ empresa: 'girassol', dir: dGira, config: pronta, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual([outra.rodou, outra.motivo], [false, 'a configuração é de outra empresa (ambtotal)']);
    assert.deepStrictEqual([D.lerMes(dAmb, '2026-12').entradas.length, D.lerMes(dGira, '2026-12').entradas.length], [0, 0], 'nada foi gravado em diário nenhum');
    const vale = await R.rodada({ empresa: 'ambtotal', dir: dAmb, config: pronta, observacoes: [obsDe('KP16', 'MLB1')], margemDe, agora: AGORA, env: {} });
    assert.deepStrictEqual(vale.decisoes, { sombra: 1 }, 'a pronta e certa roda');
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — agentes de preço: a cobertura propõe com o porquê, o diário guarda cada decisão (mês de SP, linha cortada contada), e a rodada em sombra respeita intervalo, teto do dia (na ordem fixa, com rodízio — 20 ordens, mesmas decisões), freio, "não sei" e para se o diário não grava');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
