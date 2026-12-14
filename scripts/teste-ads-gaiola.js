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
const LIM = (m) => Object.assign({ empresa: { dia: 1000, mes: 30000 }, agentes: { Alfa: { dia: 1000, mes: 30000 } } }, m || {});
const CONS = (mes, dia) => ({ empresa: { mes, dia: dia || 0 }, agentes: { Alfa: { mes, dia: dia || 0 } } });
const base = (dir, propostas, extra) => Object.assign({ empresa: 'girassol', dir, plano: { propostas }, limites: LIM(), consumo: CONS(0),
  fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES }, extra || {});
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
  for (const [extra, codigo] of [[{ limites: { agentes: { Alfa: { dia: 100, mes: 100 } } } }, 'GAIOLA_SEM_LIMITE'], [{ limites: { empresa: { dia: 100, mes: 100 }, agentes: {} } }, 'GAIOLA_SEM_LIMITE'],
    [{ consumo: { empresa: { mes: 0, dia: 0 }, agentes: {} } }, 'GAIOLA_NAO_SEI'], [{ consumo: { empresa: { mes: 0 }, agentes: { Alfa: { mes: 0, dia: 0 } } } }, 'GAIOLA_NAO_SEI'], [{ fora_do_piloto: null }, 'GAIOLA_NAO_SEI']]) {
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
    assert.strictEqual(await G.liberar(dir, 'rodada-A', 'girassol'), true);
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
    const lim = { empresa: { dia: 1000, mes: 100000 }, agentes: Object.fromEntries(agentes.map((a) => [a, { dia: 1000, mes: 100000 }])) };
    const cons = { empresa: { mes: 0, dia: 0 }, agentes: Object.fromEntries(agentes.map((a) => [a, { mes: 0, dia: 0 }])) };
    const r = await G.conferir({ empresa: 'girassol', dir: pasta('lote'), plano, limites: lim, consumo: cons, fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES });
    assert.strictEqual(r.decisao, 'ACEITA');
    assert.strictEqual(r.reserva.dia, plano.carteira.aumentos);
    /* apertando o teto da empresa em R$ 100/dia: o total conferido cabe nele */
    const r2 = await G.conferir({ empresa: 'girassol', dir: pasta('lote-apertado'), plano, limites: Object.assign({}, lim, { empresa: { dia: 100, mes: 100000 } }), consumo: cons, fora_do_piloto: { orcamento_dia: 0 }, agora: MEIO_DO_MES });
    const total = Math.round(r2.propostas.reduce((t, p) => t + p.ads_dia * 100, 0)) / 100;
    assert.ok(total <= 100, 'total ' + total);
    assert.strictEqual(r2.decisao, 'ACEITA_SEM_EXPANSAO');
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
    const soEmp = await G.conferir(base(pasta('gasto-hoje-emp'), Y, { limites: limY, consumo: { empresa: { mes: 90, dia: 90 }, agentes: { Alfa: { mes: 0, dia: 0 } } } }));
    const soAg = await G.conferir(base(pasta('gasto-hoje-ag'), Y, { limites: limY, consumo: { empresa: { mes: 90, dia: 0 }, agentes: { Alfa: { mes: 90, dia: 90 } } } }));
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
    fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas: [{ id: 'x', dia: '2026-12-14', dia_c: 'broken', mes_c: 'broken', liberada: false }] }));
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
    fs.writeFileSync(G.arquivoLivro(dir), JSON.stringify({ reservas: [{ id: 'x', dia: '2026-12-14', dia_c: 0, mes_c: 0, por_agente: { Alfa: { dia_c: 'x', mes_c: 'y' } }, liberada: false }] }));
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
    fs.writeFileSync(G.arquivoLivro(dir2), JSON.stringify({ reservas: [{ id: 'velha', dia: '2026-12-31', dia_c: 10000, mes_c: 10000, itens: [{ campanha: 'CV1', agente: 'Alfa', de_c: 0, para_c: 10000 }], por_agente: { Alfa: { dia_c: 10000, mes_c: 10000 } }, liberada: false }] }));
    const c = await G.conferir(base(dir2, [prop('V1', { orcamento_atual: 0, ads_dia: 0, gasto_hoje: 90 }), prop('S2', { orcamento_atual: 0, ads_dia: 15, acao: 'AUMENTAR' })],
      { limites: lim, consumo: CONS(90, 90), agora: FIM_DO_MES, rodada: 'R2' }));
    assert.strictEqual(c.decisao, 'CONTER', 'sem hoje_c, a reserva vale R$ 100 hoje: R$ 190 passa dos R$ 120');
    /* hoje_c estragado (negativo) = livro ilegível, nunca desconta reserva */
    const dir3 = pasta('reserva-hoje-ruim');
    fs.mkdirSync(path.join(dir3, 'agentes-preco'), { recursive: true });
    fs.writeFileSync(G.arquivoLivro(dir3), JSON.stringify({ reservas: [{ id: 'm', dia: '2026-12-31', dia_c: 0, mes_c: 0, itens: [{ campanha: 'CV1', agente: 'Alfa', de_c: 0, para_c: 10000, hoje_c: -5000 }], liberada: false }] }));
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
    const cons = { empresa: { mes: 0, dia: 0 }, agentes: { Alfa: { mes: 0, dia: 0 }, Beta: { mes: 0, dia: 0 } } };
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
    assert.deepStrictEqual([ok.decisao, ok.reserva], ['ACEITA', { id: 'R1', dia: 0, mes: 1700 }], 'R$ 0 hoje + R$ 100 × 17 dias');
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
    fs.writeFileSync(G.arquivoLivro(dir2), JSON.stringify({ reservas: [{ id: 'm', dia: '2026-12-31', dia_c: 0, mes_c: 0, itens: [{ campanha: 'CS1', agente: 'Alfa', de_c: 1000, para_c: 2000, aplicado_c: -1 }], liberada: false }] }));
    const d = await G.conferir(base(dir2, [prop('S1', { ads_dia: 15, acao: 'AUMENTAR' })], { agora: FIM_DO_MES }));
    assert.strictEqual(por(d).S1, 'SEM_EXPANSAO:GAIOLA_NAO_SEI:10');
  }
  /* 10. entrada sem plano ou sem empresa: recusa, não inventa */
  assert.strictEqual((await G.conferir({ empresa: 'girassol', dir: tmp })).decisao, 'RECUSADA');
  assert.strictEqual((await G.conferir({ plano: { propostas: [] } })).decisao, 'RECUSADA');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — gaiola da verba de Ads: o caso do ChatGPT (R$ 3 de folga, R$ 7 de excesso → contenção), sem limite total nada expande, controle e campanhas de fora na exposição, maior retorno primeiro, duas rodadas simultâneas sem usar a mesma folga, livro ilegível e reserva que não grava = nada expande');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
