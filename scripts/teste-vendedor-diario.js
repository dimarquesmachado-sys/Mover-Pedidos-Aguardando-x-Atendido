'use strict';
/* Teste do diário do Vendedor Piloto (lib/vendedor-diario.js, 15/12/2026) — Etapa 1 da revisão consolidada do ChatGPT
   (14/12): eventos ligados pelo id, a decisão do dono acrescenta (não reescreve), previsão ≠ simulação ≠ resultado real,
   ganho só com execução de verdade comparada ao Controle, e o fluxo inteiro com o vendedor de produção:
   fichas fictícias → vendedor → diário → decisão simulada do dono → resultado simulado → placar. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const D = require('../lib/vendedor-diario');
const V = require('../lib/vendedor-piloto');
const CFG = require('../lib/agente-preco-config');
const FIX = require(path.join(__dirname, 'fixtures', 'vendedor-piloto', 'cenarios.json'));
const { medirMargem } = require('./fixtures/vendedor-piloto/tarifa-ficticia');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vendedor-diario-'));
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const AGORA = Date.parse('2026-12-15T15:00:00Z');
const copia = (x) => JSON.parse(JSON.stringify(x));
const lanca = (fn, re) => assert.throws(fn, re);

/* a configuração e o vendedor de produção */
const cfgDir = pasta('cfg');
const SKUS = FIX.cenarios.map((c) => c.ficha.sku);
fs.writeFileSync(path.join(cfgDir, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples',
  piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60 }));
const CONF = CFG.carregar(cfgDir, { empresa: 'girassol', env: {} });
const rodada = V.analisar({ empresa: 'girassol', config: CONF, fichas: FIX.cenarios.map((c) => copia(c.ficha)), medirMargem,
  ads_limite: { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 },
  experimental: { teto_dia: 10, teto_total: 150, prazo_dias: 14, cliques_max: 300, teto_carteira: 300 }, historico: [], acoes_hoje: 0, agora: AGORA });

/* ═══ 1. o fluxo inteiro: cada cartão vira UMA recomendação com os MESMOS números que o dono viu ═══ */
{
  const dir = pasta('fluxo');
  const ids = {};
  for (const c of rodada.cartoes) {
    const ev = D.registrar(dir, D.daCartao(c, { empresa: 'gira', rodada: 'R-15-12', versao_estrategia: 'cobertura-1', versao_regras: 'gaiola-59' }), { agora: AGORA });
    ids[c.sku] = ev.id;
    assert.strictEqual(ev.empresa, 'girassol', 'apelido vira o id canônico');
    assert.deepStrictEqual(ev.previsao.ads, c.ads, c.sku + ': o Ads do diário é o do cartão final');
    assert.deepStrictEqual(ev.previsao.preco, c.preco, c.sku);
    /* "não é possível estimar" continua null, nunca zero */
    if (c.contribuicao_adicional.valor_mes === null) assert.strictEqual(ev.previsao.contribuicao_mes, null, c.sku);
  }
  /* o dono decide (simulado): concorda com o aumento de Ads, discorda do corte, pede outra estratégia na promoção, adia o resto */
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: ids.C01, decisao: 'CONCORDO', quem: 'dono' }, { agora: AGORA + 1000 });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: ids.C04, decisao: 'DISCORDO', quem: 'dono', justificativa: 'campanha de marca' }, { agora: AGORA + 2000 });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: ids.C07, decisao: 'OUTRA_ESTRATEGIA', quem: 'dono', estrategia_alternativa: 'NADA_A_FAZER' }, { agora: AGORA + 3000 });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: ids.C05, decisao: 'ADIAR', quem: 'dono' }, { agora: AGORA + 4000 });
  /* o dono muda de ideia: a decisão nova ACRESCENTA, a velha fica */
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: ids.C05, decisao: 'CONCORDO', quem: 'dono' }, { agora: AGORA + 5000 });
  const h5 = D.historia(dir, ids.C05);
  assert.deepStrictEqual([h5.decisao.decisao, h5.decisoes.map((d) => d.decisao)], ['CONCORDO', ['ADIAR', 'CONCORDO']]);
  /* em sombra, tudo é SIMULADA; o resultado simulado é SIMULACAO */
  for (const sku of ['C01', 'C05']) D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: ids[sku], status: 'SIMULADA' }, { agora: AGORA + 6000 });
  /* o resultado traz só o OBSERVADO: a previsão é a da recomendação (C01 e C05 previram melhora; C12, "nada muda", R$ 0) */
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C01, classificacao: 'SIMULACAO', direcao_observada: 'MELHORA', contribuicao_observada: 250 }, { agora: AGORA + 7000 });
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C05, classificacao: 'SIMULACAO', direcao_observada: 'PIORA', contribuicao_observada: -50 }, { agora: AGORA + 8000 });
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C12, classificacao: 'SIMULACAO', direcao_observada: 'NEUTRA', contribuicao_observada: -20 }, { agora: AGORA + 8500 });
  /* (Codex #1319) inconclusivo fica à parte: nem melhora nem piora o placar, mesmo trazendo direção */
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C03, classificacao: 'INCONCLUSIVO', direcao_observada: 'MELHORA', contribuicao_observada: 999 }, { agora: AGORA + 8600 });
  /* e um resultado que tente trocar a previsão (pra parecer que acertou) é recusado */
  lanca(() => D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C05, classificacao: 'SIMULACAO', direcao_prevista: 'PIORA', direcao_observada: 'PIORA' }), /direção prevista é a da recomendação/);
  lanca(() => D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: ids.C12, classificacao: 'SIMULACAO', contribuicao_prevista: -20, contribuicao_observada: -20 }), /contribuição prevista é a da recomendação/);
  const p = D.placar(dir, { empresa: 'girassol' });
  assert.strictEqual(p.recomendacoes, rodada.cartoes.length);
  assert.deepStrictEqual([p.dono.decididas, p.dono.por_decisao.CONCORDO, p.dono.por_decisao.DISCORDO, p.dono.por_decisao.OUTRA_ESTRATEGIA, p.dono.por_decisao.ADIAR], [4, 2, 1, 1, 0]);
  assert.deepStrictEqual([p.previsao.avaliaveis, p.previsao.acerto_direcao_pct, p.previsao.erro_medio_absoluto, p.previsao.vies_medio, p.previsao.inconclusivos], [3, 66.67, 20, -20, 1]);
  /* nada foi executado de verdade: ganho NÃO AVALIÁVEL; a economia projetada do corte (C04) aparece à parte, nunca como ganho */
  assert.deepStrictEqual([p.execucao.executadas_de_verdade, p.ganho_incremental.avaliadas, p.ganho_incremental.total_mes], [0, 0, null]);
  assert.ok(p.projetado_nao_executado.economia_bruta_mes > 0, JSON.stringify(p.projetado_nao_executado));
  assert.strictEqual(p.por_estrategia.AUMENTAR_ADS.acertos, 1);
}

/* o diário leva o valor FINAL do cartão, não o que o otimizador propôs antes das validações (piso pós-Ads 18%: R$ 15,20, não 21,49) */
{
  const d18 = pasta('cfg-18');
  fs.writeFileSync(path.join(d18, CFG.ARQUIVO), JSON.stringify({ modo: 'sombra', empresa: 'girassol', regime: 'simples', piso_margem_pct: 10, piso_margem_rs: 5, skus: SKUS, prazo_dias_padrao: 60, piso_pos_ads_pct: 18 }));
  const c = V.analisar({ empresa: 'girassol', config: CFG.carregar(d18, { empresa: 'girassol', env: {} }), fichas: [copia(FIX.cenarios[0].ficha)], medirMargem,
    ads_limite: { dia: 50, mes: 1500, usado_dia: 0, usado_mes: 0, reservado: 0 }, historico: [], acoes_hoje: 0, agora: AGORA }).cartoes[0];
  assert.deepStrictEqual([c.ads.sugerido, c.ads.otimizador], [15.2, 21.49]);
  const ev = D.registrar(pasta('final'), D.daCartao(c, { empresa: 'girassol' }), { agora: AGORA });
  assert.strictEqual(ev.previsao.ads.sugerido, 15.2);
}

/* ═══ 2. o que o diário recusa ═══ */
{
  const dir = pasta('recusas');
  const card = rodada.cartoes.find((c) => c.sku === 'C01');
  const rec = D.registrar(dir, D.daCartao(card, { empresa: 'girassol' }), { agora: AGORA });
  const ev = (m) => Object.assign({ empresa: 'girassol', id: rec.id }, m);
  lanca(() => D.registrar(dir, ev({ tipo: 'EXECUCAO', status: 'EXECUTADA' })), /SOMBRA/);
  lanca(() => D.registrar(dir, ev({ tipo: 'EXECUCAO', status: 'REVERTIDA' })), /SOMBRA/);
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'SUPERIOR_AO_CONTROLE', contra_controle: { incremental: 100 } })), /sem execução real/);
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'NAO_EXECUTADO', contra_controle: { incremental: 100 } })), /incremental sem execução real/);
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'EQUIVALENTE_AO_CONTROLE' })), /sem execução real/);
  lanca(() => D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'TALVEZ' })), /desconhecida/);
  lanca(() => D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'MINHA_DECISAO' })), /sem a estratégia ou os valores/);
  lanca(() => D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'CONCORDO', id: 'nao-existe' })), /sem a recomendação/);
  lanca(() => D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'CONCORDO', empresa: 'good' })), /outra empresa/);
  lanca(() => D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'CONCORDO', empresa: 'xpto' })), /fora do cadastro/);
  lanca(() => D.registrar(dir, ev({ tipo: 'APAGAR' })), /tipo de evento desconhecido/);
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'GANHOU' })), /classificação desconhecida/);
  lanca(() => D.registrar(dir, Object.assign(D.daCartao(card, { empresa: 'girassol' }), { id: rec.id })), /já existe/);
  lanca(() => D.registrar(dir, Object.assign(D.daCartao(card, { empresa: 'girassol' }), { previsao: { contribuicao_mes: 'muito' } })), /contribuição prevista inválida/);
  lanca(() => D.registrar(dir, Object.assign(D.daCartao(card, { empresa: 'girassol' }), { modo: 'turbo' })), /modo desconhecido/);
  /* campo desconhecido (dado de comprador, por exemplo) não entra */
  const d = D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'EXPLICAR', comprador: 'Fulano', endereco: 'Rua X' }));
  assert.deepStrictEqual([d.comprador, d.endereco, d.decisao], [undefined, undefined, 'EXPLICAR']);
}

/* ═══ 3. execução real (modo aprovar): só com decisão do dono que autorize; aí sim o Controle mede o ganho ═══ */
{
  const dir = pasta('real');
  const card = Object.assign(copia(rodada.cartoes.find((c) => c.sku === 'C01')), { modo: 'aprovar' });
  const a = D.registrar(dir, D.daCartao(card, { empresa: 'girassol' }), { agora: AGORA });
  const ev = (m) => Object.assign({ empresa: 'girassol', id: a.id }, m);
  lanca(() => D.registrar(dir, ev({ tipo: 'EXECUCAO', status: 'EXECUTADA' })), /sem decisão do dono/);
  D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'ADIAR' }));
  lanca(() => D.registrar(dir, ev({ tipo: 'EXECUCAO', status: 'EXECUTADA' })), /sem decisão do dono/);
  D.registrar(dir, ev({ tipo: 'DECISAO', decisao: 'CONCORDO' }));
  D.registrar(dir, ev({ tipo: 'EXECUCAO', status: 'EXECUTADA', antes: { ads: 10 }, aplicado: { ads: 21.49 } }));
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'SUPERIOR_AO_CONTROLE' })), /precisa da comparação com o Controle/);
  /* (Codex #1319) o incremental sozinho não basta: o número do Controle tem que vir junto */
  lanca(() => D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'SUPERIOR_AO_CONTROLE', contra_controle: { incremental: 123 } })), /precisa da comparação com o Controle/);
  D.registrar(dir, ev({ tipo: 'RESULTADO', classificacao: 'SUPERIOR_AO_CONTROLE', contra_controle: { incremental: 700, controle: 800 }, direcao_observada: 'MELHORA' }));
  /* outra, executada mas ainda provisória: não entra no ganho */
  const b = D.registrar(dir, D.daCartao(Object.assign(copia(card), { sku: 'C03' }), { empresa: 'girassol' }), { agora: AGORA });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: b.id, decisao: 'CONCORDO' });
  D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: b.id, status: 'EXECUTADA' });
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: b.id, provisorio: true, classificacao: 'SUPERIOR_AO_CONTROLE', contra_controle: { incremental: 999, controle: 100 } });
  /* executada, mas o resultado é INCONCLUSIVO: o "incremental" dele não vira ganho */
  const c = D.registrar(dir, D.daCartao(Object.assign(copia(card), { sku: 'C06' }), { empresa: 'girassol' }), { agora: AGORA });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: c.id, decisao: 'CONCORDO' });
  D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: c.id, status: 'EXECUTADA' });
  D.registrar(dir, { tipo: 'RESULTADO', empresa: 'girassol', id: c.id, classificacao: 'INCONCLUSIVO', direcao_observada: 'MELHORA', contra_controle: { incremental: 999, controle: 1 } });
  /* (Codex #1319) o dono retira a aprovação depois de aplicar: o desfazer ainda se registra */
  const r = D.registrar(dir, D.daCartao(Object.assign(copia(card), { sku: 'C02' }), { empresa: 'girassol' }), { agora: AGORA });
  lanca(() => D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: r.id, status: 'REVERTIDA' }), /sem nada aplicado antes/);
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: r.id, decisao: 'CONCORDO' });
  D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: r.id, status: 'EXECUTADA' });
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: r.id, decisao: 'DISCORDO' });
  lanca(() => D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: r.id, status: 'EXECUTADA' }), /sem decisão do dono/);
  assert.strictEqual(D.registrar(dir, { tipo: 'EXECUCAO', empresa: 'girassol', id: r.id, status: 'REVERTIDA' }).status, 'REVERTIDA');
  assert.strictEqual(D.historia(dir, r.id).execucao.status, 'REVERTIDA');
  const p = D.placar(dir, { empresa: 'ambtotal' });
  assert.strictEqual(p.recomendacoes, 0, 'o placar de uma empresa não vê a outra');
  const g = D.placar(dir, { empresa: 'girassol' });
  assert.deepStrictEqual([g.execucao.executadas_de_verdade, g.ganho_incremental.avaliadas, g.ganho_incremental.total_mes], [4, 1, 700]);
}

/* ═══ 4. linha cortada (processo morto no meio): contada como ilegível, a próxima entra na linha dela ═══ */
{
  const dir = pasta('cortada');
  const card = rodada.cartoes[0];
  const a = D.registrar(dir, D.daCartao(card, { empresa: 'girassol' }), { agora: AGORA });
  fs.appendFileSync(D.arquivoDoMes(dir, '2026-12'), '{"tipo":"DECISAO","empre');
  D.registrar(dir, { tipo: 'DECISAO', empresa: 'girassol', id: a.id, decisao: 'CONCORDO' }, { agora: AGORA });
  const p = D.placar(dir, { empresa: 'girassol' });
  assert.deepStrictEqual([p.ilegiveis, p.dono.decididas], [1, 1]);
  /* um resultado com "ganho" escrito à mão no arquivo, numa recomendação nunca executada, não entra no placar */
  fs.appendFileSync(D.arquivoDoMes(dir, '2026-12'), JSON.stringify({ em: new Date(AGORA).toISOString(), tipo: 'RESULTADO', empresa: 'girassol', id: a.id,
    classificacao: 'SUPERIOR_AO_CONTROLE', contra_controle: { incremental: 5000, controle: 4000 } }) + '\n');
  assert.deepStrictEqual([D.placar(dir, { empresa: 'girassol' }).ganho_incremental.avaliadas, D.placar(dir, { empresa: 'girassol' }).ganho_incremental.total_mes], [0, null]);
  /* o filtro de datas do placar */
  assert.strictEqual(D.placar(dir, { empresa: 'girassol', de: '2026-12-16' }).recomendacoes, 0);
  assert.strictEqual(D.placar(dir, { empresa: 'girassol', ate: '2026-12-15' }).recomendacoes, 1);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok — diário do vendedor: o fluxo vendedor → diário → decisão do dono → resultado → placar com os números do cartão final, decisão nova acrescenta, sombra não executa, ganho só com execução real contra o Controle, projeção nunca vira ganho, isolamento por empresa e linha cortada');
