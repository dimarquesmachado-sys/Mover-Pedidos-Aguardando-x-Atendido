'use strict';
/* Teste da gaiola da verba de Ads (lib/ads-gaiola.js, 14/12/2026) — os critérios da revisão do ChatGPT no #1301:
   limites totais por empresa e por agente (dia e mês), consumo, reservas abertas e exposição das campanhas mantidas
   (inclusive o controle e as de fora do plano), sem duplicar; sem limite total nada expande; o caso dele (R$ 1.500 −
   R$ 1.495 − R$ 2 = R$ 3; exposição de R$ 10 → R$ 7 de excesso, contenção); e duas rodadas simultâneas que não usam a
   mesma folga. O plano vem do otimizador de produção sempre que dá; os planos pequenos são entrada montada à mão. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('../lib/ads-gaiola');
const O = require('../lib/ads-otimizador');

const LOTE = require(path.join(__dirname, 'fixtures', 'ads', 'lote-simulado.json'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-gaiola-'));
const pasta = (nome) => { const d = path.join(tmp, nome); fs.mkdirSync(d, { recursive: true }); return d; };
const FIM_DO_MES = Date.parse('2026-12-31T15:00:00Z');   /* 12h de SP: falta 1 dia (hoje) */
const MEIO_DO_MES = Date.parse('2026-12-14T15:00:00Z');  /* faltam 18 dias */

const prop = (sku, m) => Object.assign({ ciclo: 'T', agente: 'Alfa', sku, anuncio: 'MLB' + sku, campanha: 'C' + sku, orcamento_atual: 10, ads_dia: 10,
  acao: 'MANTER', codigo: 'OK', motivo: '', retorno: 2 }, m || {});
const LIM = (m) => Object.assign({ da_empresa: 'girassol', empresa: { dia: 1000, mes: 30000 }, agentes: { Alfa: { dia: 1000, mes: 30000 } } }, m || {});
const CONS = (mes, dia) => ({ da_empresa: 'girassol', empresa: { mes, dia: dia || 0 }, agentes: { Alfa: { mes, dia: dia || 0 } } });
/* (GPT, 14/12) o plano, os limites e o consumo dizem de qual empresa são; o consumo diz quando foi coletado (sem hora, vale
   a hora da conferência — o teste do consumo velho passa a hora explícita) */
const base = (dir, propostas, extra) => {
  const o = Object.assign({ empresa: 'girassol', dir, plano: { empresa: 'girassol', propostas }, limites: LIM(), consumo: CONS(0),
    fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES }, extra || {});
  if (o.consumo && typeof o.consumo === 'object' && o.consumo.coletado_em === undefined) o.consumo = Object.assign({}, o.consumo, { coletado_em: o.agora });
  return o;
};
const semVersao = (r) => { const { versao, ...o } = r; assert.ok(typeof versao === 'string' && versao, 'a reserva diz a versão'); return o; };
const por = (r) => Object.fromEntries(r.propostas.map((p) => [p.sku, p.acao + ':' + p.codigo + ':' + p.ads_dia]));

(async () => {
  /* 1. o caso do ChatGPT: teto do mês 1.500 − 1.495 consumidos − R$ 2 reservados = R$ 3; o que já roda expõe R$ 10 no que
        falta do mês → R$ 7 de excesso: contenção, nenhuma expansão (e nada mantido é cortado pela gaiola) */
  {
    const dir = pasta('caso-gpt');
    fs.mkdirSync(path.join(dir, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas: [{ id: 'outra-rodada', empresa: 'girassol', dia: '2026-12-31', dia_c: 0, mes_c: 200, por_agente: { Alfa: { dia_c: 0, mes_c: 200 } }, liberada: false }] }));
    const r = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })], { limites: LIM({ empresa: { dia: 1000, mes: 1500 }, agentes: { Alfa: { dia: 1000, mes: 1500 } } }), consumo: CONS(1495), agora: FIM_DO_MES }));
    assert.strictEqual(r.decisao, 'CONTER');
    assert.deepStrictEqual(r.excesso.map((e) => [e.onde, e.folga, e.exposicao, e.excesso]), [['empresa / mês', 3, 10, 7], ['agente Alfa / mês', 3, 10, 7]]);
    assert.deepStrictEqual(por(r), { S1: 'SEM_EXPANSAO:GAIOLA_CONTENCAO:10' });
    assert.strictEqual(r.reserva, null);
  }
  /* 2. verba adicional zero com o orçamento de hoje coberto: a campanha rentável fica, a expansão não entra */
  {
    const r = await G.conferir(base(pasta('sem-folga-nova'), [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })], { limites: LIM({ empresa: { dia: 10, mes: 30000 } }) }));
    assert.deepStrictEqual([r.decisao, por(r)], ['ACEITA_SEM_EXPANSAO', { S1: 'SEM_EXPANSAO:GAIOLA_FOLGA:10' }]);
  }
  /* 3. sem limite total (da empresa ou do agente): nada expande; sem consumo ou sem as de fora: "não sei", nada expande */
  for (const [extra, codigo] of [[{ limites: { da_empresa: 'girassol', agentes: { Alfa: { dia: 100, mes: 100 } } } }, 'GAIOLA_SEM_LIMITE'], [{ limites: { da_empresa: 'girassol', empresa: { dia: 100, mes: 100 }, agentes: {} } }, 'GAIOLA_SEM_LIMITE'],
    [{ consumo: { da_empresa: 'girassol', empresa: { mes: 0, dia: 0 }, agentes: {} } }, 'GAIOLA_NAO_SEI'], [{ consumo: { da_empresa: 'girassol', empresa: { mes: 0 }, agentes: { Alfa: { mes: 0, dia: 0 } } } }, 'GAIOLA_NAO_SEI'], [{ fora_do_piloto: null }, 'GAIOLA_NAO_SEI']]) {
    const r = await G.conferir(base(pasta('falta-' + codigo + Math.random()), [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' }), prop('S2')], extra));
    assert.deepStrictEqual([r.decisao, por(r)], ['ACEITA_SEM_EXPANSAO', { S1: 'SEM_EXPANSAO:' + codigo + ':10', S2: 'MANTER:OK:10' }], JSON.stringify(extra));
  }
  /* 4. a ordem: com folga pra uma expansão só, leva a de maior retorno — chegue ela onde chegar na lista */
  for (const lista of [[prop('S1', { ads_dia: 20, acao: 'AUMENTAR', retorno: 1.5 }), prop('S2', { ads_dia: 20, acao: 'AUMENTAR', retorno: 3 })],
    [prop('S2', { ads_dia: 20, acao: 'AUMENTAR', retorno: 3 }), prop('S1', { ads_dia: 20, acao: 'AUMENTAR', retorno: 1.5 })]]) {
    const r = await G.conferir(base(pasta('ordem' + lista[0].sku), lista, { limites: LIM({ empresa: { dia: 30, mes: 30000 } }) }));
    assert.deepStrictEqual(por(r), { S1: 'SEM_EXPANSAO:GAIOLA_FOLGA:10', S2: 'AUMENTAR:OK:20' });
    assert.deepStrictEqual(r.reserva && [r.reserva.dia, r.reserva.mes], [10, 180], 'R$ 10/dia a mais × 18 dias');
  }
  /* 5. o controle e as campanhas de fora do plano gastam a mesma conta: entram na exposição */
  {
    const com = (extra) => G.conferir(base(pasta('expo' + Math.random()), [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' }), prop('K1', { agente: 'Controle', ads_dia: 40, orcamento_atual: 40 })],
      Object.assign({ limites: LIM({ empresa: { dia: 55, mes: 30000 } }) }, extra || {})));
    assert.deepStrictEqual(por(await com()), { K1: 'MANTER:OK:40', S1: 'AUMENTAR:OK:15' }, '10 + 40 + 5 = 55 cabe');
    const r = await com({ fora_do_piloto: { orcamento_dia: 1, por_agente: {} } });
    assert.deepStrictEqual(por(r).S1, 'AUMENTAR:GAIOLA_FOLGA:14', 'com R$ 1/dia de fora do plano, sobra R$ 4 pra expansão');
    const c = await com({ fora_do_piloto: { orcamento_dia: 6, por_agente: {} } });
    assert.deepStrictEqual([c.decisao, c.excesso[0].onde, c.excesso[0].excesso], ['CONTER', 'empresa / dia', 1]);
  }
  /* 6. DUAS RODADAS AO MESMO TEMPO: a folga de R$ 10/dia não é usada duas vezes — a segunda espera e vê a reserva */
  {
    const dir = pasta('simultaneas');
    const plano = [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })];
    const lim = LIM({ empresa: { dia: 20, mes: 30000 } });
    const [a, b] = await Promise.all([
      G.conferir(base(dir, plano, { limites: lim, rodada: 'rodada-A' })),
      G.conferir(base(dir, plano, { limites: lim, rodada: 'rodada-B' })),
    ]);
    assert.deepStrictEqual([por(a), a.reserva && a.reserva.dia], [{ S1: 'AUMENTAR:OK:20' }, 10]);
    assert.deepStrictEqual([b.decisao, por(b), b.reserva], ['ACEITA_SEM_EXPANSAO', { S1: 'SEM_EXPANSAO:GAIOLA_FOLGA:10' }, null]);
    const livro = JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8'));
    assert.strictEqual(livro.reservas.filter((r) => !r.liberada).reduce((t, r) => t + r.dia_c, 0), 1000, 'só R$ 10/dia reservados no total');
    /* a rodada A é descartada: a reserva sai, e a próxima rodada pode usar a folga */
    assert.strictEqual(await G.liberar(dir, 'rodada-A', 'girassol', a.reserva.versao), true);
    const c = await G.conferir(base(dir, plano, { limites: lim, rodada: 'rodada-C' }));
    assert.deepStrictEqual(por(c), { S1: 'AUMENTAR:OK:20' });
    /* a mesma rodada conferida de novo não briga com a própria reserva */
    const c2 = await G.conferir(base(dir, plano, { limites: lim, rodada: 'rodada-C' }));
    assert.deepStrictEqual(por(c2), { S1: 'AUMENTAR:OK:20' });
  }
  /* 7. livro de reservas ilegível = não sei o que já foi reservado: nada expande */
  {
    const dir = pasta('livro-ruim');
    fs.mkdirSync(path.join(dir, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir), '{ cortado');
    const r = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })]));
    assert.deepStrictEqual([r.decisao, por(r)], ['ACEITA_SEM_EXPANSAO', { S1: 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10' }]);
    await assert.rejects(() => G.liberar(dir, 'x', 'girassol'), /ilegível/);
  }
  /* 8. a reserva não gravou: sem reserva, nada expande (e o temporário não fica pra trás) */
  {
    const dir = pasta('nao-grava');
    const orig = fs.promises.rename;
    fs.promises.rename = async function (de) { if (String(de).startsWith(dir)) { const e = new Error('só leitura'); e.code = 'EROFS'; throw e; } return orig.apply(fs.promises, arguments); };
    let r;
    try { r = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })])); } finally { fs.promises.rename = orig; }
    assert.deepStrictEqual([r.decisao, por(r), r.reserva], ['ACEITA_SEM_EXPANSAO', { S1: 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10' }, null]);
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'agentes-preco')).filter((n) => n.endsWith('.tmp')), []);
  }
  /* 9. o plano de verdade (otimizador de produção, carteira fictícia de 90): com folga larga, aceita e reserva o que
        as expansões expõem; o total do plano conferido nunca passa dos tetos */
  {
    const plano = O.planejar({ empresa: 'girassol', linhas: LOTE.dados, limites: LOTE.limites });
    const agentes = Object.keys(plano.agentes);
    const lim = { da_empresa: 'girassol', empresa: { dia: 1000, mes: 100000 }, agentes: Object.fromEntries(agentes.map((a) => [a, { dia: 1000, mes: 100000 }])) };
    const cons = { da_empresa: 'girassol', coletado_em: MEIO_DO_MES, empresa: { mes: 0, dia: 0 }, agentes: Object.fromEntries(agentes.map((a) => [a, { mes: 0, dia: 0 }])) };
    const r = await G.conferir({ empresa: 'girassol', dir: pasta('lote'), plano, limites: lim, consumo: cons, fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES });
    assert.strictEqual(r.decisao, 'ACEITA');
    assert.strictEqual(r.reserva.dia, plano.carteira.aumentos);
    /* (GPT, 14/12 — caso 01) a carteira RODA R$ 180/dia hoje: com teto de R$ 100 é contenção, mesmo que o plano proponha
       cortes — corte proposto não é corte feito */
    const r2 = await G.conferir({ empresa: 'girassol', dir: pasta('lote-apertado'), plano, limites: Object.assign({}, lim, { empresa: { dia: 100, mes: 100000 } }), consumo: cons, fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES });
    assert.strictEqual(r2.decisao, 'CONTER');
    assert.ok(r2.excesso.some((e) => e.onde === 'empresa / dia' && e.excesso === 80), JSON.stringify(r2.excesso));
    /* com teto de R$ 250: o pior caso (o dono aceita os aumentos e recusa todos os cortes) cabe no teto */
    const r3 = await G.conferir({ empresa: 'girassol', dir: pasta('lote-250'), plano, limites: Object.assign({}, lim, { empresa: { dia: 250, mes: 100000 } }), consumo: cons, fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES });
    const pior = Math.round(r3.propostas.reduce((t, p) => t + Math.max(p.ads_dia, p.orcamento_atual) * 100, 0)) / 100;
    assert.ok(pior <= 250, 'pior caso ' + pior);
    assert.strictEqual(r3.decisao, 'ACEITA_PARCIAL');
  }
  /* 11. (Codex #1312) sem nome de rodada, três conferências no mesmo instante não trocam uma reserva pela outra */
  {
    const dir = pasta('sem-nome');
    const plano = [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })];
    const rs = [];
    for (let i = 0; i < 3; i++) rs.push(await G.conferir(base(dir, plano, { limites: LIM({ empresa: { dia: 30, mes: 30000 } }) })));
    assert.deepStrictEqual(rs.map((r) => por(r).S1), ['AUMENTAR:OK:20', 'AUMENTAR:OK:20', 'SEM_EXPANSAO:GAIOLA_FOLGA:10'], 'R$ 30/dia: 10 mantido + duas expansões de 10, a terceira não cabe');
    const livro = JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8'));
    const reservado = livro.reservas.filter((r) => !r.liberada).reduce((t, r) => t + r.dia_c, 0);
    assert.strictEqual(new Set(livro.reservas.map((r) => r.id)).size, livro.reservas.length, 'ids únicos');
    assert.ok(reservado <= 2000, 'nunca mais que a folga do dia (R$ 30 − 10 mantido = R$ 20): ' + reservado);
    assert.strictEqual(reservado, rs.reduce((t, r) => t + (r.reserva ? Math.round(r.reserva.dia * 100) : 0), 0), 'toda reserva aceita está no livro');
  }
  /* 12. (Codex #1312) o aumento aceito que já virou orçamento não é contado duas vezes */
  {
    const dir = pasta('virou-orcamento');
    const lim = LIM({ empresa: { dia: 20, mes: 30000 } });
    const a = await G.conferir(base(dir, [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })], { limites: lim, rodada: 'R1' }));
    assert.strictEqual(por(a).S1, 'AUMENTAR:OK:20');
    const b = await G.conferir(base(dir, [prop('S1', { orcamento_atual: 20, ads_dia: 20 })], { limites: lim, rodada: 'R2' }));
    assert.deepStrictEqual([b.decisao, por(b).S1], ['ACEITA', 'MANTER:OK:20']);
  }
  /* 13. (Codex #1312) o gasto de hoje conta: R$ 90 já gastos com teto de R$ 100/dia — pausar a campanha não libera R$ 100 novos */
  {
    const r = await G.conferir(base(pasta('gasto-hoje'), [prop('X1', { orcamento_atual: 90, ads_dia: 0, acao: 'PAUSAR', gasto_hoje: 90 }), prop('Y1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR' })],
      { limites: LIM({ empresa: { dia: 100, mes: 30000 }, agentes: { Alfa: { dia: 100, mes: 30000 } } }), consumo: CONS(90, 90) }));
    assert.deepStrictEqual(por(r).Y1, 'AUMENTAR:GAIOLA_FOLGA:10');
    /* o gasto de hoje vale na empresa e no agente, cada um por si */
    const Y = [prop('Y1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR' })];
    const limY = LIM({ empresa: { dia: 100, mes: 30000 }, agentes: { Alfa: { dia: 100, mes: 30000 } } });
    const soEmp = await G.conferir(base(pasta('gasto-hoje-emp'), Y, { limites: limY, consumo: { da_empresa: 'girassol', empresa: { mes: 90, dia: 90 }, agentes: { Alfa: { mes: 0, dia: 0 } } } }));
    /* (o consumo da empresa nunca é menor que a soma dos agentes — GPT, caso 02: o teto da empresa aqui é largo, quem segura é o do agente) */
    const soAg = await G.conferir(base(pasta('gasto-hoje-ag'), Y, { limites: LIM({ agentes: { Alfa: { dia: 100, mes: 30000 } } }), consumo: { da_empresa: 'girassol', empresa: { mes: 90, dia: 90 }, agentes: { Alfa: { mes: 90, dia: 90 } } } }));
    assert.deepStrictEqual([por(soEmp).Y1, por(soAg).Y1], ['AUMENTAR:GAIOLA_FOLGA:10', 'AUMENTAR:GAIOLA_FOLGA:10']);
    /* e a campanha que segue, com R$ 40 do orçamento de R$ 50 já gastos, só expõe R$ 10 hoje: não vira contenção falsa */
    const s2 = await G.conferir(base(pasta('gasto-hoje-2'), [prop('Z1', { orcamento_atual: 50, ads_dia: 50, gasto_hoje: 40 })],
      { limites: LIM({ empresa: { dia: 60, mes: 30000 } }), consumo: CONS(40, 40) }));
    assert.strictEqual(s2.decisao, 'ACEITA');
  }
  /* 14. (Codex #1312) reserva com valor estragado = livro ilegível, nada expande */
  {
    const dir = pasta('valor-ruim');
    fs.mkdirSync(path.join(dir, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas: [{ empresa: 'girassol', id: 'x', dia: '2026-12-14', dia_c: 'broken', mes_c: 'broken', liberada: false }] }));
    const r = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })]));
    assert.deepStrictEqual([r.decisao, por(r).S1], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10']);
  }
  /* 15. (Codex #1312) campanha de fora do Alfa conta no limite do Alfa; sem a divisão por agente = não sei */
  {
    const P = [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })];
    const lim = LIM({ agentes: { Alfa: { dia: 20, mes: 30000 } } });
    const r = await G.conferir(base(pasta('fora-ag'), P, { limites: lim, fora_do_piloto: { orcamento_dia: 90, por_agente: { Alfa: { orcamento_dia: 90 } } } }));
    assert.strictEqual(r.decisao, 'CONTER', 'R$ 10 mantido + R$ 90 de fora do Alfa > R$ 20');
    const semDiv = await G.conferir(base(pasta('fora-sem-div'), P, { limites: lim, fora_do_piloto: { orcamento_dia: 90 } }));
    assert.deepStrictEqual(por(semDiv).S1, 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10');
  }
  /* 16. (Codex #1312) a rodada nomeada que, revista, não expande mais, libera a reserva antiga */
  {
    const dir = pasta('revista');
    const lim = LIM({ empresa: { dia: 20, mes: 30000 } });
    await G.conferir(base(dir, [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })], { limites: lim, rodada: 'R1' }));
    await G.conferir(base(dir, [prop('S1')], { limites: lim, rodada: 'R1' }));
    const r2 = await G.conferir(base(dir, [prop('S2', { ads_dia: 20, acao: 'AUMENTAR' })], { limites: lim, rodada: 'R2' }));
    assert.strictEqual(por(r2).S2, 'AUMENTAR:OK:20');
  }
  /* 15. (Codex #1312) livro com por_agente estragado = ilegível */
  {
    const dir = pasta('por-agente-ruim');
    fs.mkdirSync(path.join(dir, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas: [{ empresa: 'girassol', id: 'x', dia: '2026-12-14', dia_c: 0, mes_c: 0, por_agente: { Alfa: { dia_c: 'x', mes_c: 'y' } }, liberada: false }] }));
    const r = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })]));
    assert.deepStrictEqual([r.decisao, por(r).S1], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10']);
  }
  /* 17. (Codex #1312) campanha pausada hoje que já gastou R$ 90: voltar com R$ 100 só expõe R$ 10 a mais hoje */
  {
    const r = await G.conferir(base(pasta('volta-hoje'), [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 90 })],
      { limites: LIM({ empresa: { dia: 100, mes: 30000 }, agentes: { Alfa: { dia: 100, mes: 30000 } } }), consumo: CONS(90, 90), agora: FIM_DO_MES }));
    assert.deepStrictEqual([r.decisao, por(r).V1], ['ACEITA', 'AUMENTAR:OK:100']);
    /* no meio do mês, os próximos dias contam o aumento inteiro: R$ 10 hoje + R$ 100 × 17 dias = R$ 1.710, + R$ 90 já gastos = teto de R$ 1.800 */
    const m = await G.conferir(base(pasta('volta-meio'), [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 90 })],
      { limites: LIM({ empresa: { dia: 100, mes: 1800 }, agentes: { Alfa: { dia: 100, mes: 30000 } } }), consumo: CONS(90, 90) }));
    assert.deepStrictEqual(por(m).V1, 'AUMENTAR:OK:100');
    const m2 = await G.conferir(base(pasta('volta-meio-2'), [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 90 })],
      { limites: LIM({ empresa: { dia: 100, mes: 1799 }, agentes: { Alfa: { dia: 100, mes: 30000 } } }), consumo: CONS(90, 90) }));
    assert.strictEqual(por(m2).V1.split(':')[1], 'GAIOLA_FOLGA', 'R$ 1 a menos no mês já não cabe tudo');
  }
  /* 18. (Codex #1312) campanhas de fora: o gasto do total não desconta — uma pausada (gastou R$ 90 e parou) não pode
     esconder a outra que ainda vai gastar R$ 100 hoje. Fora R$ 190/dia com R$ 90 gastos: hoje conta R$ 190 inteiro. */
  {
    const P = [prop('S1', { orcamento_atual: 0, ads_dia: 0 })];
    const lim = LIM({ empresa: { dia: 250, mes: 30000 }, agentes: { Alfa: { dia: 1000, mes: 30000 } } });
    const r = await G.conferir(base(pasta('fora-agregado'), P, { limites: lim, consumo: CONS(90, 90), fora_do_piloto: { orcamento_dia: 190, gasto_hoje: 90, por_agente: {} } }));
    assert.strictEqual(r.decisao, 'CONTER', 'R$ 90 consumidos + R$ 190 de fora hoje passa dos R$ 250');
    const f = await G.conferir(base(pasta('fora-agregado-ag'), P, { limites: LIM({ agentes: { Alfa: { dia: 250, mes: 30000 } } }), consumo: CONS(90, 90),
      fora_do_piloto: { orcamento_dia: 190, por_agente: { Alfa: { orcamento_dia: 190, gasto_hoje: 90 } } } }));
    assert.strictEqual(f.decisao, 'CONTER', 'no agente também conta o orçamento de fora inteiro hoje');
  }
  /* 19. (Codex #1312) a reserva guarda só o que a expansão expõe HOJE: V1 (gastou R$ 90, volta com R$ 100) reserva R$ 10 hoje,
     não R$ 100 — a rodada seguinte não pode ser contida por uma exposição que não existe */
  {
    const dir = pasta('reserva-hoje');
    const lim = LIM({ empresa: { dia: 120, mes: 30000 }, agentes: { Alfa: { dia: 1000, mes: 30000 } } });
    const a = await G.conferir(base(dir, [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 90 })], { limites: lim, consumo: CONS(90, 90), agora: FIM_DO_MES, rodada: 'R1' }));
    assert.deepStrictEqual([a.decisao, a.reserva && a.reserva.dia], ['ACEITA', 10]);
    const livro = JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8'));
    assert.strictEqual(livro.reservas[0].itens[0].hoje_c, 1000, 'o item guarda R$ 10 (em centavos) de hoje');
    /* R2: R$ 90 + R$ 10 reservados = R$ 100 → sobram R$ 20 hoje; S2 quer +R$ 15 → cabe */
    const b = await G.conferir(base(dir, [prop('V1', { orcamento_atual: 0, ads_dia: 0, gasto_hoje: 90 }), prop('S2', { orcamento_atual: 0, ads_dia: 15, acao: 'AUMENTAR' })],
      { limites: lim, consumo: CONS(90, 90), agora: FIM_DO_MES, rodada: 'R2' }));
    assert.deepStrictEqual([b.decisao, por(b).S2], ['ACEITA', 'AUMENTAR:OK:15']);
    /* reserva antiga (sem hoje_c) continua valendo inteira hoje */
    const dir2 = pasta('reserva-antiga');
    fs.mkdirSync(path.join(dir2, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir2), JSON.stringify({ reservas: [{ empresa: 'girassol', id: 'velha', dia: '2026-12-31', dia_c: 10000, mes_c: 10000, itens: [{ campanha: 'CV1', agente: 'Alfa', de_c: 0, para_c: 10000 }], por_agente: { Alfa: { dia_c: 10000, mes_c: 10000 } }, liberada: false }] }));
    const c = await G.conferir(base(dir2, [prop('V1', { orcamento_atual: 0, ads_dia: 0, gasto_hoje: 90 }), prop('S2', { orcamento_atual: 0, ads_dia: 15, acao: 'AUMENTAR' })],
      { limites: lim, consumo: CONS(90, 90), agora: FIM_DO_MES, rodada: 'R2' }));
    assert.strictEqual(c.decisao, 'CONTER', 'sem hoje_c, a reserva vale R$ 100 hoje: R$ 190 passa dos R$ 120');
    /* hoje_c estragado (negativo) = livro ilegível, nunca desconta reserva */
    const dir3 = pasta('reserva-hoje-ruim');
    fs.mkdirSync(path.join(dir3, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir3), JSON.stringify({ reservas: [{ empresa: 'girassol', id: 'm', dia: '2026-12-31', dia_c: 5000, mes_c: 5000, itens: [{ campanha: 'CV1', agente: 'Alfa', de_c: 0, para_c: 10000, hoje_c: -5000 }, { campanha: 'CV2', agente: 'Alfa', de_c: 0, para_c: 10000, hoje_c: 10000 }], por_agente: { Alfa: { dia_c: 5000, mes_c: 5000 } }, liberada: false }] }));
    const d3 = await G.conferir(base(dir3, [prop('S2', { orcamento_atual: 0, ads_dia: 15, acao: 'AUMENTAR' })], { limites: lim, consumo: CONS(90, 90), agora: FIM_DO_MES }));
    assert.deepStrictEqual([d3.decisao, por(d3).S2], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:0']);
  }
  /* 20. (Codex #1312) agente que só tem campanha FORA do plano também precisa de limite e consumo — e o teto dele vale */
  {
    const P = [prop('S1')];
    const fora = { orcamento_dia: 50, por_agente: { Beta: { orcamento_dia: 50 } } };
    const semLim = await G.conferir(base(pasta('beta-sem-lim'), P, { fora_do_piloto: fora }));
    assert.strictEqual(semLim.decisao, 'ACEITA_SEM_EXPANSAO');
    assert.ok(/Beta/.test(semLim.motivo), 'falta o limite do Beta: ' + semLim.motivo);
    const lim = LIM({ agentes: { Alfa: { dia: 1000, mes: 30000 }, Beta: { dia: 40, mes: 30000 } } });
    const cons = { da_empresa: 'girassol', empresa: { mes: 0, dia: 0 }, agentes: { Alfa: { mes: 0, dia: 0 }, Beta: { mes: 0, dia: 0 } } };
    const r = await G.conferir(base(pasta('beta-teto'), P, { limites: lim, consumo: cons, fora_do_piloto: fora }));
    assert.strictEqual(r.decisao, 'CONTER', 'R$ 50 de fora do Beta passa do teto de R$ 40 dele');
  }
  /* 21. (Codex #1312) rodada revista cujo aumento o gasto de hoje cobre (R$ 0 hoje, R$ 100/dia depois): é expansão, grava
     reserva nova; se a gravação falhar, nada expande */
  {
    const dir = pasta('revista-coberta');
    const a = await G.conferir(base(dir, [prop('V1', { orcamento_atual: 0, ads_dia: 20, acao: 'AUMENTAR' })], { rodada: 'R1' }));
    assert.strictEqual(a.decisao, 'ACEITA');
    const V = [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 100 })];
    const orig = fs.promises.rename;
    fs.promises.rename = async function (de) { if (String(de).startsWith(dir)) { const e = new Error('só leitura'); e.code = 'EROFS'; throw e; } return orig.apply(fs.promises, arguments); };
    let r;
    try { r = await G.conferir(base(dir, V, { rodada: 'R1', consumo: CONS(100, 100) })); } finally { fs.promises.rename = orig; }
    assert.deepStrictEqual([r.decisao, por(r).V1, r.reserva], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:0', null]);
    const ok = await G.conferir(base(dir, V, { rodada: 'R1', consumo: CONS(100, 100) }));
    assert.deepStrictEqual([ok.decisao, semVersao(ok.reserva)], ['ACEITA', { id: 'R1', dia: 0, mes: 1700 }], 'R$ 0 hoje + R$ 100 × 17 dias');
  }
  /* 22. (Codex #1312) reserva cumprida não ressuscita: R1 aceita R$ 10→R$ 20 (teto do dia R$ 20); R2 vê os R$ 20 no orçamento
     e reduz pra R$ 10; R3 pede R$ 20 de novo — cabe, porque a reserva da R1 já virou orçamento e ficou anotada */
  {
    const dir = pasta('cumprida');
    const lim = LIM({ empresa: { dia: 20, mes: 30000 }, agentes: { Alfa: { dia: 20, mes: 30000 } } });
    const r1 = await G.conferir(base(dir, [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })], { limites: lim, rodada: 'R1', agora: FIM_DO_MES }));
    assert.strictEqual(r1.decisao, 'ACEITA');
    const r2 = await G.conferir(base(dir, [prop('S1', { orcamento_atual: 20, ads_dia: 10, acao: 'REDUZIR' })], { limites: lim, rodada: 'R2', agora: FIM_DO_MES }));
    assert.strictEqual(r2.decisao, 'ACEITA');
    assert.strictEqual(JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8')).reservas.find((r) => r.id === 'R1').itens[0].aplicado_c, 2000);
    const r3 = await G.conferir(base(dir, [prop('S1', { ads_dia: 20, acao: 'AUMENTAR' })], { limites: lim, rodada: 'R3', agora: FIM_DO_MES }));
    assert.deepStrictEqual([r3.decisao, por(r3).S1], ['ACEITA', 'AUMENTAR:OK:20']);
    /* aplicado_c estragado = livro ilegível */
    const dir2 = pasta('cumprida-ruim');
    fs.mkdirSync(path.join(dir2, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir2), JSON.stringify({ reservas: [{ empresa: 'girassol', id: 'm', dia: '2026-12-31', dia_c: 0, mes_c: 0, itens: [{ campanha: 'CS1', agente: 'Alfa', de_c: 1000, para_c: 2000, aplicado_c: -1 }], liberada: false }] }));
    const d = await G.conferir(base(dir2, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })], { agora: FIM_DO_MES }));
    assert.strictEqual(por(d).S1, 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10');
  }
  /* ── revisão consolidada do ChatGPT (14/12): os casos com os números dele ── */
  const T = (dia, mes) => LIM({ empresa: { dia, mes: mes || 30000 }, agentes: { Alfa: { dia, mes: mes || 30000 } } });
  const livroMao = (dir, reservas) => { fs.mkdirSync(path.join(dir, 'agentes-preco'), { recursive: true }); fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas })); };
  /* GPT 01 — economia só proposta não financia aumento: A (R$ 90) propõe pausar, B pede R$ 50, teto R$ 100 → B só R$ 10;
     depois que A aparece pausada, os R$ 50 cabem */
  {
    const r = await G.conferir(base(pasta('gpt01'), [prop('A', { orcamento_atual: 90, ads_dia: 0, acao: 'PAUSAR' }), prop('B', { orcamento_atual: 0, ads_dia: 50, acao: 'AUMENTAR' })], { limites: T(100) }));
    assert.deepStrictEqual([r.decisao, por(r).B, r.aumentos], ['ACEITA_PARCIAL', 'AUMENTAR:GAIOLA_FOLGA:10', { pedido: 50, autorizado: 10 }]);
    const d = await G.conferir(base(pasta('gpt01-depois'), [prop('A', { orcamento_atual: 0, ads_dia: 0 }), prop('B', { orcamento_atual: 0, ads_dia: 50, acao: 'AUMENTAR' })], { limites: T(100) }));
    assert.deepStrictEqual([d.decisao, por(d).B], ['ACEITA', 'AUMENTAR:OK:50']);
  }
  /* GPT 02 — consumo atrasado: A já gastou R$ 80 hoje e o consolidado diz R$ 20 → não expande, pede conciliação */
  {
    const P = () => [prop('A', { orcamento_atual: 80, ads_dia: 80, gasto_hoje: 80 }), prop('B', { orcamento_atual: 0, ads_dia: 50, acao: 'AUMENTAR' })];
    const r = await G.conferir(base(pasta('gpt02'), P(), { limites: T(100), consumo: CONS(20, 20) }));
    assert.deepStrictEqual([r.decisao, r.codigo, por(r).B], ['ACEITA_SEM_EXPANSAO', 'CONSUMO_INCONSISTENTE', 'SEM_EXPANSAO:CONSUMO_INCONSISTENTE:0']);
    /* só no agente (a empresa bate) também pega */
    const ag = await G.conferir(base(pasta('gpt02-ag'), P(), { limites: T(1000), consumo: { da_empresa: 'girassol', empresa: { mes: 80, dia: 80 }, agentes: { Alfa: { mes: 20, dia: 20 } } } }));
    assert.strictEqual(ag.codigo, 'CONSUMO_INCONSISTENTE');
    /* mês menor que o dia, consumo velho e consumo sem hora: também não expande */
    const Q = [prop('B', { orcamento_atual: 0, ads_dia: 50, acao: 'AUMENTAR' })];
    for (const [nome, consumo] of [['mes-menor', CONS(10, 20)], ['velho', Object.assign(CONS(0), { coletado_em: MEIO_DO_MES - G.CONSUMO_VALIDADE_MS - 1 })], ['sem-hora', Object.assign(CONS(0), { coletado_em: null })],
      ['agentes-maior', { da_empresa: 'girassol', empresa: { mes: 20, dia: 10 }, agentes: { Alfa: { mes: 20, dia: 20 } } }]]) {
      const x = await G.conferir(base(pasta('gpt02-' + nome), Q, { limites: T(1000), consumo }));
      assert.deepStrictEqual([x.codigo, por(x).B], ['CONSUMO_INCONSISTENTE', 'SEM_EXPANSAO:CONSUMO_INCONSISTENTE:0'], nome);
    }
    /* o gasto do CONTROLE (que não é de agente nenhum) acima do consumo da empresa também pega */
    const ctl = await G.conferir(base(pasta('gpt02-controle'), [prop('K1', { agente: 'Controle', orcamento_atual: 80, ads_dia: 80, gasto_hoje: 80 }), prop('B', { orcamento_atual: 0, ads_dia: 10, acao: 'AUMENTAR' })],
      { limites: T(1000), consumo: CONS(20, 20) }));
    assert.strictEqual(ctl.codigo, 'CONSUMO_INCONSISTENTE');
    /* mês menor que o dia só na empresa */
    const mesEmp = await G.conferir(base(pasta('gpt02-mes-emp'), Q, { limites: T(1000), consumo: { da_empresa: 'girassol', empresa: { mes: 10, dia: 20 }, agentes: { Alfa: { mes: 5, dia: 5 } } } }));
    assert.strictEqual(mesEmp.codigo, 'CONSUMO_INCONSISTENTE');
    /* e o consumo recente e coerente passa (controle do teste) */
    const ok = await G.conferir(base(pasta('gpt02-ok'), P(), { limites: T(140), consumo: CONS(80, 80) }));
    assert.deepStrictEqual([ok.decisao, por(ok).B], ['ACEITA', 'AUMENTAR:OK:50']);
  }
  /* GPT 03 — a base da reserva caiu: R1 reservou A 20→40; A cai pra R$ 10 antes de aplicar; se a proposta antiga for
     aplicada, A vai a R$ 40 (+R$ 30). Teto R$ 40: B não ganha nada */
  {
    const dir = pasta('gpt03');
    const r1 = await G.conferir(base(dir, [prop('A', { orcamento_atual: 20, ads_dia: 40, acao: 'AUMENTAR' })], { limites: T(40), rodada: 'R1' }));
    assert.strictEqual(r1.decisao, 'ACEITA');
    const r2 = await G.conferir(base(dir, [prop('A', { orcamento_atual: 10, ads_dia: 10 }), prop('B', { orcamento_atual: 0, ads_dia: 10, acao: 'AUMENTAR' })], { limites: T(40), rodada: 'R2' }));
    assert.deepStrictEqual(por(r2).B, 'SEM_EXPANSAO:GAIOLA_FOLGA:0');
    /* liberada a R1 (a proposta antiga morreu), B cabe */
    assert.strictEqual(await G.liberar(dir, 'R1', 'gira', r1.reserva.versao), true);
    const r3 = await G.conferir(base(dir, [prop('A', { orcamento_atual: 10, ads_dia: 10 }), prop('B', { orcamento_atual: 0, ads_dia: 10, acao: 'AUMENTAR' })], { limites: T(40), rodada: 'R2' }));
    assert.deepStrictEqual(por(r3).B, 'AUMENTAR:OK:10');
  }
  /* GPT 04 — livro incoerente por dentro = ilegível, nada expande */
  {
    const it = (m) => Object.assign({ campanha: 'CA', agente: 'Alfa', de_c: 2000, para_c: 4000 }, m || {});
    const r = (m) => Object.assign({ empresa: 'girassol', id: 'R', dia: '2026-12-14', dia_c: 2000, mes_c: 36000, itens: [it()], por_agente: { Alfa: { dia_c: 2000, mes_c: 36000 } }, liberada: false }, m || {});
    const casos = { 'itens-vazio': [r({ itens: [] })], 'dia-nao-bate': [r({ dia_c: 1000 })], 'mes-nao-bate': [r({ mes_c: 30000 })], 'agente-nao-bate': [r({ por_agente: { Alfa: { dia_c: 2000, mes_c: 1 } } })],
      'agente-sobrando': [r({ por_agente: { Alfa: { dia_c: 2000, mes_c: 36000 }, Beta: { dia_c: 0, mes_c: 0 } } })], 'id-repetido': [r(), r()], 'liberada-texto': [r({ liberada: 'nao' })],
      'data-ruim': [r({ dia: '14/12/2026' })], 'data-ruim-sem-itens': [{ empresa: 'girassol', id: 'L', dia: '14/12/2026', dia_c: 2000, mes_c: 36000, liberada: false }],
      'para-menor': [r({ dia: '2026-12-31', dia_c: 2000, mes_c: 2000, itens: [it({ de_c: 2000, para_c: 1000 }), it({ campanha: 'CB', de_c: 0, para_c: 3000 })], por_agente: { Alfa: { dia_c: 2000, mes_c: 2000 } } })], 'aplicado-fora': [r({ itens: [it({ aplicado_c: 9000 })] })],
      'hoje-maior': [r({ itens: [it({ hoje_c: 3000 })], dia_c: 3000, mes_c: 37000, por_agente: { Alfa: { dia_c: 3000, mes_c: 37000 } } })], 'outra-empresa': [r({ empresa: 'good' })] };
    const certo = pasta('gpt04-certo'); livroMao(certo, [r()]);
    const c = await G.conferir(base(certo, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })]));
    assert.strictEqual(por(c).S1, 'AUMENTAR:OK:15', 'o livro coerente é lido');
    for (const [nome, reservas] of Object.entries(casos)) {
      const dir = pasta('gpt04-' + nome); livroMao(dir, reservas);
      const x = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })]));
      assert.strictEqual(por(x).S1, 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10', nome);
    }
  }
  /* GPT 05 — plano, limites e consumo de outra empresa: recusa inteira */
  {
    const P = [prop('S1', { ads_dia: 60, acao: 'AUMENTAR' })];
    for (const [nome, extra] of [['plano', { plano: { empresa: 'good', propostas: P } }], ['limites', { limites: Object.assign(LIM(), { da_empresa: 'good' }) }],
      ['consumo', { consumo: Object.assign(CONS(0), { da_empresa: 'ambtotal' }) }], ['limites-sem-dono', { limites: Object.assign(LIM(), { da_empresa: undefined }) }],
      ['consumo-sem-dono', { consumo: Object.assign(CONS(0), { da_empresa: undefined }) }], ['fora-do-cadastro', { empresa: 'xpto', plano: { empresa: 'xpto', propostas: P } }]]) {
      const x = await G.conferir(base(pasta('gpt05-' + nome), P, extra));
      assert.strictEqual(x.decisao, 'RECUSADA', nome);
      if (nome !== 'fora-do-cadastro') assert.strictEqual(x.codigo, 'EMPRESA_DIVERGENTE', nome);
    }
    /* apelido da mesma empresa vale */
    const a = await G.conferir(base(pasta('gpt05-apelido'), P, { empresa: 'gira', plano: { empresa: 'girassol', propostas: P }, limites: Object.assign(LIM(), { da_empresa: 'Girassol' }) }));
    assert.strictEqual(a.decisao, 'ACEITA');
  }
  /* GPT 06 — apelidos da mesma empresa ao mesmo tempo: uma fila só, a folga usada uma vez (as três empresas) */
  for (const [canon, apelido] of [['girassol', 'gira'], ['good', 'gimpo'], ['ambtotal', 'amb']]) {
    const dir = pasta('gpt06-' + canon);
    const um = (emp, sku) => base(dir, [prop(sku, { orcamento_atual: 0, ads_dia: 10, acao: 'AUMENTAR' })], { empresa: emp, plano: { empresa: emp, propostas: [prop(sku, { orcamento_atual: 0, ads_dia: 10, acao: 'AUMENTAR' })] },
      limites: Object.assign(T(10), { da_empresa: canon }), consumo: Object.assign(CONS(0), { da_empresa: apelido, coletado_em: MEIO_DO_MES }) });
    /* a leitura do livro demora (como o GPT simulou): sem fila única, as duas leriam o livro vazio */
    const orig = fs.promises.readFile;
    /* barreira: cada leitura espera a outra rodada também chegar na leitura (até 300 ms). Em fila única, a 2ª só lê depois
       da 1ª gravar; em filas separadas, as duas leem o livro vazio — determinístico, sem depender de sorte no relógio */
    let esperando = [];
    fs.promises.readFile = async function (arq) {
      if (String(arq).startsWith(dir)) {
        await new Promise((ok) => { esperando.push(ok); if (esperando.length >= 2) { esperando.forEach((f) => f()); esperando = []; } else setTimeout(ok, 300); });
      }
      return orig.apply(fs.promises, arguments);
    };
    let a, b;
    try { [a, b] = await Promise.all([G.conferir(um(canon, 'A')), G.conferir(um(apelido, 'B'))]); } finally { fs.promises.readFile = orig; }
    const total = [a, b].reduce((t, r) => t + r.propostas.reduce((u, p) => u + p.ads_dia, 0), 0);
    assert.strictEqual(total, 10, canon + ': ' + JSON.stringify([por(a), por(b)]));
    assert.strictEqual(JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8')).reservas.length, 1, canon);
  }
  /* o agente cujo único item não expõe nada no mês (último dia, o gasto de hoje cobre o aumento) também vai pros totais
     por agente — senão o livro gravado não fecharia e a rodada seguinte o leria como estragado */
  {
    const dir = pasta('agente-zero');
    const a = await G.conferir(base(dir, [prop('V1', { orcamento_atual: 0, ads_dia: 100, acao: 'AUMENTAR', gasto_hoje: 100 })], { limites: T(1000), consumo: CONS(100, 100), agora: FIM_DO_MES, rodada: 'R1' }));
    assert.deepStrictEqual([a.decisao, semVersao(a.reserva)], ['ACEITA', { id: 'R1', dia: 0, mes: 0 }]);
    const b = await G.conferir(base(dir, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })], { limites: T(1000), consumo: CONS(100, 100), agora: FIM_DO_MES, rodada: 'R2' }));
    assert.strictEqual(por(b).S1, 'AUMENTAR:OK:15', 'o livro da R1 é legível');
  }
  /* GPT 08 — a campanha que saiu do piloto continua conciliada pelo id: A 10→20 aplicada, depois fora do piloto (R$ 20);
     B 10→15, teto R$ 35: cabe. Sem a lista por id, segue conservador (contenção) */
  {
    const dir = pasta('gpt08');
    const r1 = await G.conferir(base(dir, [prop('A', { orcamento_atual: 10, ads_dia: 20, acao: 'AUMENTAR' }), prop('B')], { limites: T(35), rodada: 'R1' }));
    assert.strictEqual(r1.decisao, 'ACEITA');
    const Bp = [prop('B', { ads_dia: 15, acao: 'AUMENTAR' })];
    const fora = (m) => Object.assign({ orcamento_dia: 20, por_agente: { Alfa: { orcamento_dia: 20 } } }, m || {});
    const semLista = await G.conferir(base(dir, Bp, { limites: T(35), rodada: 'R2', fora_do_piloto: fora() }));
    assert.strictEqual(semLista.decisao, 'CONTER');
    const comLista = await G.conferir(base(dir, Bp, { limites: T(35), rodada: 'R2', fora_do_piloto: fora({ campanhas: [{ campanha: 'CA', orcamento_dia: 20 }] }) }));
    assert.deepStrictEqual([comLista.decisao, por(comLista).B], ['ACEITA', 'AUMENTAR:OK:15']);
    /* lista que não fecha com o total, repete id ou traz campanha do plano: não sei */
    for (const campanhas of [[{ campanha: 'CA', orcamento_dia: 30 }], [{ campanha: 'CA', orcamento_dia: 5 }, { campanha: 'CA', orcamento_dia: 5 }], [{ campanha: 'CB', orcamento_dia: 5 }], 'x']) {
      const x = await G.conferir(base(pasta('gpt08-ruim' + Math.random()), Bp, { limites: T(35), fora_do_piloto: fora({ campanhas }) }));
      assert.strictEqual(por(x).B, 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10', JSON.stringify(campanhas));
    }
  }
  /* ── 28/12/2026 — a auditoria do Codex de dezembro (A130, A132 a A135) ── */
  const novo = (sku, para, m) => prop(sku, Object.assign({ orcamento_atual: 0, ads_dia: para, acao: 'AUMENTAR' }, m || {}));
  const livroDe = (dir) => JSON.parse(fs.readFileSync(G.arquivoLivro(dir), 'utf8')).reservas;
  /* A130 — a rodada R1 é revista (A → B): descartar a versão antiga não solta a nova, e a terceira não acha folga */
  {
    const dir = pasta('versoes'), o = (p, rodada) => base(dir, [p], { limites: T(10), rodada, agora: FIM_DO_MES });
    const [a, b] = await Promise.all([G.conferir(o(novo('A', 10), 'R1')), G.conferir(o(novo('B', 10), 'R1'))]);
    assert.deepStrictEqual([a.decisao, b.decisao, a.reserva.id, b.reserva.id, a.reserva.versao !== b.reserva.versao, livroDe(dir).length], ['ACEITA', 'ACEITA', 'R1', 'R1', true, 1]);
    assert.strictEqual(await G.liberar(dir, 'R1', 'girassol', a.reserva.versao), false, 'a versão antiga já não existe');
    const c = await G.conferir(o(novo('C', 10), 'R2'));
    assert.deepStrictEqual([c.decisao, por(c).C, c.reserva], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_FOLGA:0', null], 'a folga segue com a revisão de B');
    /* conferir de novo a MESMA coisa é a mesma reserva (nada muda no livro); sem dizer a versão não solta; com ela, solta uma vez */
    const antes = fs.readFileSync(G.arquivoLivro(dir), 'utf8'), b2 = await G.conferir(o(novo('B', 10), 'R1'));
    assert.deepStrictEqual([b2.reserva, fs.readFileSync(G.arquivoLivro(dir), 'utf8') === antes], [b.reserva, true]);
    await assert.rejects(() => G.liberar(dir, 'R1', 'girassol'), /diga a versão da reserva/); assert.strictEqual(livroDe(dir)[0].liberada, false);
    assert.deepStrictEqual([await G.liberar(dir, 'R1', 'girassol', b.reserva.versao), await G.liberar(dir, 'R1', 'girassol', b.reserva.versao), await G.liberar(dir, 'outra', 'girassol')], [true, false, false]);
    assert.strictEqual((await G.conferir(o(novo('C', 10), 'R2'))).decisao, 'ACEITA', 'solta de verdade, a folga volta');
    /* outro valor é outra versão */
    const d1 = pasta('versoes-valor'), v1 = await G.conferir(base(d1, [novo('A', 5)], { rodada: 'R1' })), v2 = await G.conferir(base(d1, [novo('A', 6)], { rodada: 'R1' }));
    assert.ok(v1.reserva.versao !== v2.reserva.versao && livroDe(d1).length === 1);
    /* reserva que já virou orçamento não é devolvida como se estivesse em aberto: S1 foi a 20 (cumprida), voltou a 10, e a R1 pede 20 de novo */
    const d2 = pasta('versoes-cumprida'), x = (p, rodada) => base(d2, [p], { limites: T(20), rodada, agora: FIM_DO_MES });
    const p1 = await G.conferir(x(prop('S1', { ads_dia: 20 }), 'R1')); await G.conferir(x(prop('S1', { orcamento_atual: 20, ads_dia: 20 }), 'R2'));
    const p2 = await G.conferir(x(prop('S1', { ads_dia: 20 }), 'R1')); assert.ok(p2.reserva.versao !== p1.reserva.versao && livroDe(d2).find((r) => r.id === 'R1').itens[0].aplicado_c === undefined);
    /* a reserva de antes (sem versão) segue podendo ser solta só pelo id */
    const d3 = pasta('versoes-antiga'); livroMao(d3, [{ id: 'V', empresa: 'girassol', dia: '2026-12-31', dia_c: 100, mes_c: 100, liberada: false }]); assert.strictEqual(await G.liberar(d3, 'V', 'girassol'), true);
  }
  /* A132 — a decisão diz o que subiu: parte (ACEITA_PARCIAL, com os valores), tudo ou nada */
  {
    const r = await G.conferir(base(pasta('parcial'), [prop('S1', { ads_dia: 20 })], { limites: T(15), agora: FIM_DO_MES }));
    assert.deepStrictEqual([r.decisao, por(r).S1, r.aumentos, r.reserva.dia], ['ACEITA_PARCIAL', 'AUMENTAR:GAIOLA_FOLGA:15', { pedido: 10, autorizado: 5 }, 5]);
    assert.ok(/pediram R\$ 10\/dia a mais, a folga comporta R\$ 5/.test(r.motivo), r.motivo);
    /* uma sobe inteira e a outra não sobe nada: também é parcial */
    const m = await G.conferir(base(pasta('parcial-2'), [novo('S1', 10, { retorno: 3 }), novo('S2', 10)], { limites: T(10), agora: FIM_DO_MES }));
    assert.deepStrictEqual([m.decisao, por(m), m.aumentos], ['ACEITA_PARCIAL', { S1: 'AUMENTAR:OK:10', S2: 'SEM_EXPANSAO:GAIOLA_FOLGA:0' }, { pedido: 20, autorizado: 10 }]);
    const t = await G.conferir(base(pasta('tudo'), [prop('S1', { ads_dia: 20 })])); assert.deepStrictEqual([t.decisao, t.aumentos], ['ACEITA', { pedido: 10, autorizado: 10 }]);
    const n = await G.conferir(base(pasta('nada'), [prop('S1', { ads_dia: 20 })], { limites: T(10), agora: FIM_DO_MES })); assert.deepStrictEqual([n.decisao, n.aumentos, n.reserva], ['ACEITA_SEM_EXPANSAO', { pedido: 10, autorizado: 0 }, null]);
  }
  /* A133 — valor que não dá pra ler: o plano inteiro é recusado, e ninguém sobe */
  for (const [campo, nome] of [['orcamento_atual', 'orçamento de hoje'], ['ads_dia', 'orçamento proposto'], ['gasto_hoje', 'gasto de hoje']]) {
    for (const v of [undefined, null, -1, '20', NaN, Infinity, 1e300]) {
      if (campo === 'gasto_hoje' && v == null) continue;   /* sem o gasto de hoje conta o orçamento inteiro */
      const dir = pasta('ilegivel-' + campo + String(v)), r = await G.conferir(base(dir, [prop('A', { [campo]: v }), novo('B', 20)], { limites: T(10), agora: FIM_DO_MES }));
      assert.deepStrictEqual([r.decisao, r.codigo, r.propostas, fs.existsSync(G.arquivoLivro(dir))], ['RECUSADA', 'PLANO_INVALIDO', [], false], campo + ' = ' + String(v)); assert.ok(r.motivo.includes('A (' + nome + ')'), r.motivo);
    }
  }
  assert.strictEqual((await G.conferir(base(pasta('vazia'), [null, novo('B', 20)]))).codigo, 'PLANO_INVALIDO');
  /* A134 — a parte dos agentes cabe no total: de fora (R$ 9 do Alfa num total de R$ 1) e no consumo do mês */
  {
    const T2 = LIM({ empresa: { dia: 10, mes: 30000 }, agentes: { Alfa: { dia: 20, mes: 30000 } } });
    const r = await G.conferir(base(pasta('fora-maior'), [novo('A', 20)], { limites: T2, agora: FIM_DO_MES, fora_do_piloto: { orcamento_dia: 1, por_agente: { Alfa: { orcamento_dia: 9 } } } }));
    assert.deepStrictEqual([r.decisao, por(r).A], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:0']); assert.ok(/passa do total de fora/.test(r.motivo), r.motivo);
    /* verba de fora sem agente nenhum continua valendo; e a soma exata também */
    for (const por_agente of [{}, { Alfa: { orcamento_dia: 1 } }]) { const ok = await G.conferir(base(pasta('fora-ok' + Object.keys(por_agente).length), [novo('A', 20)], { limites: T2, agora: FIM_DO_MES, fora_do_piloto: { orcamento_dia: 1, por_agente } })); assert.deepStrictEqual([ok.decisao, por(ok).A], ['ACEITA_PARCIAL', 'AUMENTAR:GAIOLA_FOLGA:9']); }
    const m = await G.conferir(base(pasta('mes-maior'), [novo('A', 5)], { consumo: { da_empresa: 'girassol', empresa: { mes: 100, dia: 0 }, agentes: { Alfa: { mes: 100.01, dia: 0 } } } }));
    assert.deepStrictEqual([m.codigo, por(m).A], ['CONSUMO_INCONSISTENTE', 'SEM_EXPANSAO:CONSUMO_INCONSISTENTE:0']); assert.ok(/mês dos agentes passa do consumo do mês/.test(m.motivo), m.motivo);
  }
  /* A135 — a rodada com nome em número grava um livro que a próxima leitura entende; nome que não serve é recusado */
  {
    const dir = pasta('rodada-numero'), a = await G.conferir(base(dir, [novo('A', 5)], { limites: T(10), rodada: 123, agora: FIM_DO_MES }));
    assert.deepStrictEqual([a.decisao, a.reserva.id], ['ACEITA', '123']);
    const b = await G.conferir(base(dir, [novo('B', 10)], { limites: T(10), rodada: 'R2', agora: FIM_DO_MES })); assert.deepStrictEqual([b.decisao, por(b).B], ['ACEITA_PARCIAL', 'AUMENTAR:GAIOLA_FOLGA:5']);
    assert.strictEqual(await G.liberar(dir, 123, 'girassol', a.reserva.versao), true);
    for (const rodada of [{}, [], true, '  ', 1.5, NaN]) assert.strictEqual((await G.conferir(base(dir, [novo('B', 5)], { rodada }))).codigo, 'RODADA_INVALIDA', JSON.stringify(rodada));
    /* e o que sairia ilegível não é gravado (o agente sem nome): sem reserva, ninguém sobe e o livro de antes fica como estava */
    const antes = fs.readFileSync(G.arquivoLivro(dir), 'utf8');
    const s = await G.conferir(base(dir, [novo('Z', 5, { agente: 7 })], { limites: LIM({ agentes: { 7: { dia: 100, mes: 3000 } } }), consumo: { da_empresa: 'girassol', empresa: { mes: 0, dia: 0 }, agentes: { 7: { mes: 0, dia: 0 } } }, rodada: 'R9' }));
    assert.deepStrictEqual([s.decisao, por(s).Z, s.reserva, fs.readFileSync(G.arquivoLivro(dir), 'utf8') === antes], ['ACEITA_SEM_EXPANSAO', 'SEM_EXPANSAO:GAIOLA_NAO_SEI:0', null, true]);
    /* versão torta no livro = livro ilegível */
    const j = livroDe(dir); j[0].versao = 5; livroMao(dir, j); await assert.rejects(() => G.liberar(dir, 'R2', 'girassol', b.reserva.versao), /ilegível/);
  }
  /* 10. entrada sem plano ou sem empresa: recusa, não inventa */
  assert.strictEqual((await G.conferir({ empresa: 'girassol', dir: tmp })).decisao, 'RECUSADA');
  assert.strictEqual((await G.conferir({ plano: { propostas: [] } })).decisao, 'RECUSADA');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — gaiola da verba de Ads: o caso do ChatGPT (R$ 3 de folga, R$ 7 de excesso → contenção), sem limite total nada expande, controle e campanhas de fora na exposição, maior retorno primeiro, duas rodadas simultâneas sem usar a mesma folga, livro ilegível e reserva que não grava = nada expande');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
