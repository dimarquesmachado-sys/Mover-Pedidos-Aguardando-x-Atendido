'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 22/12 (Codex A078) — A VIGIA DAS NOTAS EM "CONSULTAR SITUAÇÃO" NÃO BAIXA AVISO SEM PROVA DE SAÍDA.
   Dois furos da ficha, com o código de produção:
   1. o Bling responde 200 com um objeto SEM a coleção: virava "página vazia" → a conferência individual dizia "a nota saiu";
   2. a nota que a vigia conhece SEM a data de emissão (o resultado da Toolbox chegou antes da listagem): "sem a data não há
      como conferir" bastava pra baixar o aviso. Agora a própria nota é perguntada; sem resposta, o aviso FICA. */
process.env.X_PAUSA = '0';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Module = require('module');
let responder = () => ({ data: [] });
const urls = [];
const fakeFetch = async (url) => { urls.push(String(url)); const c = responder(String(url)); return { ok: true, status: 200, headers: { get: () => null }, text: async () => (typeof c === 'string' ? c : JSON.stringify(c)) }; };
const _load = Module._load;
Module._load = function (req) { return req === 'node-fetch' ? fakeFetch : _load.apply(this, arguments); };
const real = { log: console.log, warn: console.warn, error: console.error };
console.log = () => {}; console.warn = () => {}; console.error = () => {};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vig-'));
const nfT = require('../lib/nf-travadas');
const api = require('../lib/fiscal/nf-bling-api').criarNfBlingApi({ rotulo: 'TESTE', nfTokenManager: {}, envPausa: 'X_PAUSA', intermediadorCnpj: '1', intermediadorNome: 'n', pastaCacheIE: tmp() });
const hoje = new Date().toISOString().slice(0, 10);

(async () => {
  /* ═══ 1. a página sem a coleção ═══ */
  for (const corpo of [{}, { data: null }, { data: {} }, { error: { type: 'X' } }, null]) {
    responder = () => corpo;
    assert.strictEqual(await api.nfEstaEmConsulta('tok', 77, hoje + ' 10:00:00'), null, 'o teste da ficha: 200 com ' + JSON.stringify(corpo) + ' → NÃO SEI (antes: false, "a nota saiu")');
    await assert.rejects(api.getNFsSituacaoConsulta('tok'), /resposta sem a lista de notas/, 'a listagem com ' + JSON.stringify(corpo) + ' falha (não vira lista vazia)');
  }
  /* a resposta de verdade continua valendo: lista vazia = saiu; a nota na lista = segue; e a página 2 inválida depois de uma cheia = não sei */
  responder = () => ({ data: [] });
  assert.strictEqual(await api.nfEstaEmConsulta('tok', 77, hoje + ' 10:00:00'), false, 'coleção vazia de verdade: a nota saiu');
  assert.deepStrictEqual(await api.getNFsSituacaoConsulta('tok'), [], 'e a listagem vazia de verdade é lista vazia');
  responder = () => ({ data: [{ id: 77, dataEmissao: hoje + ' 10:00:00' }] });
  assert.strictEqual(await api.nfEstaEmConsulta('tok', 77, hoje + ' 10:00:00'), true);
  const cheia = { data: Array.from({ length: 100 }, (_, i) => ({ id: 1000 + i, dataEmissao: hoje + ' 10:00:00' })) };
  responder = (u) => (/pagina=1\b/.test(u) ? cheia : {});
  assert.strictEqual(await api.nfEstaEmConsulta('tok', 77, hoje + ' 10:00:00'), null, 'a 2ª página inválida: não sei (a nota podia estar nela)');
  await assert.rejects(api.getNFsSituacaoConsulta('tok'), /pag=2\) resposta sem a lista de notas/, 'a listagem cortada no meio falha dizendo a página');
  await assert.rejects(api.getNFsParaCorrigir('tok'), /resposta sem a lista de notas/, 'a lista da correção também não vira "nada a corrigir"');

  /* ═══ 2. a vigia: nota sem a data de emissão ═══ */
  const montar = (extra) => { const d = tmp(); const o = { lista: [], sit: {}, perguntou: [] };
    const V = require('../lib/fiscal/situacao-vigia').criar(Object.assign({ dirTravadas: d, listar: async () => o.lista, limiteMin: 30,
      confirmar: async () => { throw new Error('sem a data, a conferência pelo dia não se aplica'); },
      situacaoDaNota: async (id) => { o.perguntou.push(id); const r = o.sit[id]; if (r === 'erro') throw new Error('Bling fora'); return r === undefined ? null : r; } }, extra || {}));
    return { V, d, o, aviso: (id) => nfT.lista(d).find((t) => String(t.nfe_id) === String(id)) }; };
  const toolbox = (V, id) => V.receberResultados([{ id, numero: 'N' + id, via: 'nao_autorizada', cStat: '204', xMotivo: 'Duplicidade' }], 'toolbox');

  /* o teste da ficha: resultado da Toolbox sem data → listagem sem a nota */
  let t = montar(); toolbox(t.V, 501);
  assert.ok(t.aviso(501), 'a Toolbox tentou e não destravou: o aviso nasce (a nota ainda sem data de emissão)');
  t.o.sit['501'] = { situacao: 10, dataEmissao: '2026-12-20 09:00:00' };
  let r = await t.V.reconciliar([]);
  assert.deepStrictEqual([r.saiu, !!t.aviso(501), t.o.perguntou], [0, true, ['501']], 'a nota segue em "Consultar situação" (o detalhe diz 10): o aviso FICA (antes: baixava)');
  assert.strictEqual(t.V.estado().nfs['501'].dataEmissao, '2026-12-20 09:00:00', 'e a data que faltava foi guardada');
  /* com a data guardada, a conferência seguinte já é a do dia de emissão */
  { const d2 = t.d; const o2 = { conf: [] };
    const V2 = require('../lib/fiscal/situacao-vigia').criar({ dirTravadas: d2, listar: async () => [], confirmar: async (id, em) => { o2.conf.push([id, em]); return false; }, situacaoDaNota: async () => { throw new Error('não era pra perguntar'); } });
    r = await V2.reconciliar([]);
    assert.deepStrictEqual([o2.conf, r.saiu, nfT.lista(d2).length], [[['501', '2026-12-20 09:00:00']], 1, 0], 'a rodada seguinte confere pelo dia e, com a PROVA de que saiu, baixa'); }

  /* não deu pra saber → o aviso fica: detalhe fora do ar, sem resposta, sem situação, sem ter como perguntar */
  for (const [nome, sit, extra] of [['o detalhe deu erro', 'erro'], ['o detalhe veio vazio', undefined], ['o detalhe veio sem a situação', { dataEmissao: '2026-12-20 09:00:00' }], ['situação que não é número', { situacao: 'x' }], ['a empresa não tem como perguntar', undefined, { situacaoDaNota: undefined }]]) {
    t = montar(extra); toolbox(t.V, 502); if (sit !== undefined) t.o.sit['502'] = sit;
    r = await t.V.reconciliar([]); r = await t.V.reconciliar([]);
    assert.deepStrictEqual([r.saiu, !!t.aviso(502), !!t.V.estado().nfs['502']], [0, true, true], nome + ': NÃO SEI — o aviso e a memória ficam');
  }
  /* prova de saída: autorizada (5), cancelada (2), rejeitada (4)… → baixa */
  for (const sit of [5, 2, 4, '5']) {
    t = montar(); toolbox(t.V, 503); t.o.sit['503'] = { situacao: sit };
    r = await t.V.reconciliar([]);
    assert.deepStrictEqual([r.saiu, !!t.aviso(503), !!t.V.estado().nfs['503']], [1, false, false], 'situação ' + sit + ': saiu de "Consultar situação" — baixa');
  }
  /* o aviso órfão (sem memória e sem data no detalhe) segue a mesma regra */
  t = montar(); nfT.registrarAviso(t.d, { tipo: 'consultar_situacao', nfeId: '504', numero: '9', motivo: 'm', comoResolver: 'c' });
  await t.V.reconciliar([]); assert.ok(t.aviso(504), 'órfão sem data e sem resposta do detalhe: fica');
  t.o.sit['504'] = { situacao: 10 }; await t.V.reconciliar([]); assert.ok(t.aviso(504), 'órfão que segue parado: fica');
  t.o.sit['504'] = { situacao: 5 }; await t.V.reconciliar([]); assert.ok(!t.aviso(504), 'órfão com prova de saída: baixa');
  /* a cota por rodada vale também pra pergunta do detalhe, em rodízio */
  t = montar({ maxConfirmar: 2 }); for (const id of [601, 602, 603]) { toolbox(t.V, id); t.o.sit[String(id)] = { situacao: 10 }; }
  await t.V.reconciliar([]); assert.strictEqual(t.o.perguntou.length, 2, 'no máximo 2 perguntas por rodada (cota do Bling)');
  t.o.perguntou.length = 0; await t.V.reconciliar([]); assert.ok(t.o.perguntou.includes('603'), 'e quem ficou de fora vai primeiro na seguinte: ' + t.o.perguntou);
  assert.strictEqual(nfT.lista(t.d).length, 3, 'nenhum aviso baixado no caminho');
  /* a nota que VOLTA na lista ganha a data e segue o caminho de sempre */
  t = montar(); toolbox(t.V, 505); await t.V.reconciliar([{ id: 505, numero: 'N505', dataEmissao: '2026-12-21 08:00:00' }]);
  assert.deepStrictEqual([t.o.perguntou, t.V.estado().nfs['505'].dataEmissao, !!t.aviso(505)], [[], '2026-12-21 08:00:00', true], 'na lista: não precisa perguntar');

  /* ═══ 3. a montagem de produção liga a pergunta ao detalhe da nota ═══ */
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib/fiscal/criar-modulo.js'), 'utf8');
  assert.ok(src.includes("situacaoDaNota: typeof cfg.pecas.getNFDetalhe === 'function'") && src.includes('return d ? { situacao: d.situacao, dataEmissao: d.dataEmissao || null } : null; }'), 'o módulo fiscal entrega situacaoDaNota à vigia');
  for (const emp of ['girassol', 'good', 'ambtotal']) assert.ok(/getNFDetalhe: require\('\.\/nfBlingApi'\)\.getNFDetalhe/.test(fs.readFileSync(path.join(__dirname, '..', emp, 'index.js'), 'utf8')), emp + ': expõe o detalhe da nota ao módulo');

  console.log = real.log; console.warn = real.warn; console.error = real.error; Module._load = _load;
  console.log('ok — vigia de "Consultar situação": página sem a coleção é "não sei", e a nota sem data de emissão só sai com a prova do detalhe');
})().catch((e) => { console.log = real.log; console.error = real.error; console.error('FALHOU:', e); process.exit(1); });
