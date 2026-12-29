'use strict';
/* OS TRIBUTOS DO PRESUMIDO JÁ CONFIGURADOS (23/12/2026 — P2 de docs/NORTE-DRE-PRESUMIDO.md): lib/dre-tributos, a rota e a tela.
   A: jan–fev e mar–dez de 2027 sozinhos, 2028 pede a CBS · B: o que se edita manda, com histórico · C: desligar, ligar, restaurar
   D: o cadastro à mão é o mesmo tributo · E: 409, disco, estragado · F: a rota (só admin, prévia não grava) · G: a tela */
require('./_relogio-parado').em('2026-12-28T12:00:00-03:00');   /* 29/12: a cena tem data escrita, e o código olha o relógio — sem isto o teste vence sozinho */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../lib/dre-tributos'), DC = require('../lib/dre-config'), P = require('../lib/dre-presumido');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-trib-')), QUANDO = Date.parse('2026-12-24T12:00:00Z');
  const conf = (tributos) => Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }], tributos: tributos || [] });
  const C = conf(), ZERO = { revisao: 0, mudancas: [] };
  let n = 0;
  const novo = () => path.join(dir, 'x' + (++n) + '.json');
  const fazer = (a, o, c) => T.gravar(a, c || C, Object.assign({ revisao: T.ler(a).estado.revisao, acao: 'mudar', motivo: 'a contabilidade informou' }, o), 'chefe', QUANDO);
  const no = (a, mes, id, c) => T.doMes(c || C, T.ler(a).estado, mes)[id];
  const recusa = (r, st, re) => { assert.ok(!r.ok && r.status === st && re.test(r.erro), JSON.stringify(r).slice(0, 300)); };

  /* ═══ A ═══ */
  assert.deepStrictEqual(T.doAno(C, ZERO, 2026).periodos, [], 'no Simples, nada');
  const ano = T.doAno(C, ZERO, 2027).periodos;
  assert.deepStrictEqual(ano.map((x) => [x.de, x.ate]), [['2027-01', '2027-02'], ['2027-03', '2027-12']]);
  const modos = (x) => Object.entries(x.tributos).map(([k, v]) => k + ':' + v.modo).join(' ');
  assert.strictEqual(modos(ano[0]), 'irpj:conta csll:conta faixa:conta pis:conta cofins:conta cbs:teste ibs:teste icms:apuracao difal:apuracao fcp:apuracao icms-st:apuracao ipi:apuracao seletivo:fora pis-importacao:conta cofins-importacao:conta');
  assert.strictEqual(modos(ano[1]), 'irpj:conta csll:conta faixa:conta pis:fora cofins:fora cbs:conta ibs:conta icms:apuracao difal:apuracao fcp:apuracao icms-st:apuracao ipi:zero seletivo:se pis-importacao:fora cofins-importacao:fora');
  const c0 = (i, k) => ano[i].tributos[k].campos;
  assert.deepStrictEqual([c0(0, 'pis').percentual, c0(0, 'cofins').percentual, c0(1, 'cbs').percentual, c0(1, 'ibs')], [0.65, 3, 10.4, { estadual: 0.05, municipal: 0.05 }]);
  assert.deepStrictEqual(c0(0, 'irpj'), { presuncao: 8, percentual: 15, adicional: 10, adicional_mes: 2000000, acrescimo: 20 });
  assert.deepStrictEqual([c0(0, 'csll'), c0(1, 'csll').acrescimo], [{ presuncao: 12, percentual: 9, acrescimo: 10 }, 20]);
  assert.deepStrictEqual(c0(0, 'faixa'), { trimestre: P.LIMITES.trimestre, ano: P.LIMITES.ano }, 'as faixas são as da conta (lib/dre-presumido), não outra cópia');
  assert.deepStrictEqual(['irpj', 'csll', 'faixa', 'cbs', 'ibs'].map((k) => ano[0].tributos[k].texto), ['15% + 10% acima de R$ 20.000 de base por mês · presunção 8% (9,6% no excedente)', '9% · presunção 12% (13,2% no excedente)',
    'acima de R$ 1.250.000 no trimestre · R$ 5.000.000 no ano', '10,4% na nota, só teste: não conta', '0,1% (0,05% estado + 0,05% município) na nota, só teste: não conta']);
  assert.ok(ano[1].tributos.csll.texto.includes('14,4%'));
  assert.deepStrictEqual([c0(0, 'icms'), c0(1, 'icms'), c0(0, 'pis-importacao').percentual, c0(0, 'cofins-importacao')], [{ interna: 18, importado: 4, uf12: 12, uf7: 7 }, { interna: 18, importado: 4, uf12: 12, uf7: 7 }, 2.1, { percentual: 9.65, adicional_itens: 0.4 }], 'os números do arquivo do dono');
  assert.ok(ano[0].tributos.icms.texto.includes('18% em SP; pra outro estado, 4% (importado), 12% (MG, PR, RJ, RS, SC) ou 7%') && ano[0].tributos.pis.grupo !== ano[0].tributos['pis-importacao'].grupo, 'o da importação não é imposto da venda');
  assert.deepStrictEqual(['2026-12', '2027-01', '2027-12', '2028-01'].map((m) => T.pendencias(C, ZERO, m)), [[], [], [], ['Falta o percentual em 01/2028: CBS, IBS']]);
  assert.throws(() => T.doMes(C, ZERO, '2027-13'), /mês/); assert.throws(() => T.doAno(C, ZERO, '2027'), /ano/);
  assert.ok(T.cadastro().every((t) => /^https:\/\//.test(t.fonte.url) && t.fonte.nome), 'toda regra diz a fonte');

  /* ═══ B ═══ o dono: "se a Contabilidade falar que é X, eu entro no sistema e altero e passa a valer X" */
  { const a = novo();
    let r = fazer(a, { tributo: 'csll', de: '2027-01', campos: { acrescimo: 15, percentual: 9 }, previa: true, motivo: '' });
    assert.ok(r.ok && !fs.existsSync(a), 'a prévia não grava');
    assert.deepStrictEqual([r.mudanca.era.texto, r.mudanca.ficou.texto], ['9% · presunção 12% (13,2% no excedente)', '9% · presunção 12% (13,8% no excedente)']);
    assert.deepStrictEqual([r.seguintes, r.lei], [[], [{ de: '2027-03', texto: '9% · presunção 12% (14,4% no excedente)' }]], 'avisa que a lei muda em março');
    r = fazer(a, { tributo: 'csll', de: '2027-01', campos: { acrescimo: 15, percentual: 9 } });
    assert.ok(r.ok, r.erro);
    assert.deepStrictEqual(r.mudanca.campos, { acrescimo: 15 }, 'só o que mudou');
    assert.deepStrictEqual(['2027-01', '2027-03', '2028-06'].map((m) => no(a, m, 'csll').campos.acrescimo), [15, 15, 15], 'o editado continua depois de março');
    assert.ok(no(a, '2027-01', 'csll').editado && !no(a, '2027-01', 'irpj').editado);
    r = fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 1.65 } });
    assert.deepStrictEqual([r.seguintes, r.lei], [[{ de: '2027-03', modo: 'fora', texto: 'não se aplica' }], []]);
    assert.deepStrictEqual([no(a, '2027-02', 'pis').campos.percentual, no(a, '2027-03', 'pis').modo], [1.65, 'fora'], 'mudar o percentual não segura o PIS depois de fevereiro');
    r = fazer(a, { tributo: 'cbs', de: '2027-05', campos: { percentual: 9.9 } });
    assert.deepStrictEqual(['2027-04', '2027-05', '2028-01'].map((m) => [no(a, m, 'cbs').modo, no(a, m, 'cbs').campos.percentual]), [['conta', 10.4], ['conta', 9.9], ['conta', 9.9]]);
    assert.deepStrictEqual(T.doAno(C, T.ler(a).estado, 2027).periodos.map((x) => x.de), ['2027-01', '2027-03', '2027-05'], 'a mudança abre um período');
    fazer(a, { tributo: 'cbs', de: '2027-03', campos: { percentual: 10 } });
    assert.deepStrictEqual(['2027-03', '2027-05'].map((m) => no(a, m, 'cbs').campos.percentual), [10, 9.9], 'a de maio não é atropelada pela de março gravada depois');
    fazer(a, { tributo: 'cbs', de: '2027-05', campos: { percentual: 9.8 } });
    assert.strictEqual(no(a, '2027-06', 'cbs').campos.percentual, 9.8, 'no mesmo mês, a última');
    const h = T.ler(a).estado.mudancas;
    assert.deepStrictEqual([h.length, h[0].por, h[0].motivo, h[0].em], [5, 'chefe', 'a contabilidade informou', '2026-12-24T12:00:00.000Z'], 'nada se perde do histórico');
    assert.deepStrictEqual(T.doMes(C, T.ler(a).estado, '2027-06'), T.doMes(C, JSON.parse(JSON.stringify(T.ler(a).estado)), '2027-06'), 'reabrir dá o mesmo');
    recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 1.65 } }), 400, /nada mudou/);
    recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 2 }, motivo: '  ' }), 400, /motivo/);
    recusa(fazer(a, { tributo: 'pis', de: '2026-12', campos: { percentual: 2 } }), 400, /regime não é/);
    recusa(fazer(a, { tributo: 'pis', de: '2027-1', campos: { percentual: 2 } }), 400, /que mês/);
    recusa(fazer(a, { tributo: 'pis', de: '2027-04', campos: { percentual: 2 } }), 400, /não se aplica em 04\/2027/);
    recusa(fazer(a, { tributo: 'iss', de: '2027-01' }), 400, /desconhecido/);
    recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { presuncao: 2 } }), 400, /não é um campo/);
    for (const v of [-1, 100.1, '2', null, 0.12345]) recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: v } }), 400, /de 0 a 100/);
    recusa(fazer(a, { tributo: 'faixa', de: '2027-01', campos: { ano: 1.5 } }), 400, /valor inválido/);
    recusa(fazer(a, { acao: 'apagar', tributo: 'pis', de: '2027-01' }), 400, /ação/);
    assert.strictEqual(T.ler(a).estado.revisao, 5, 'recusada não grava');
    assert.ok(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 0 } }).ok && no(a, '2027-01', 'pis').modo === 'conta', 'zero escrito é zero, não é falta'); }

  /* ═══ C ═══ */
  { const a = novo();
    assert.ok(fazer(a, { tributo: 'cbs', de: '2027-02', liga: false }).ok);
    assert.deepStrictEqual(['2027-01', '2027-02', '2027-03', '2028-01'].map((m) => no(a, m, 'cbs').modo), ['teste', 'fora', 'fora', 'fora'], 'o desligado não volta sozinho em março');
    assert.ok(fazer(a, { tributo: 'cbs', de: '2027-06', liga: true }).ok);
    assert.deepStrictEqual([no(a, '2027-05', 'cbs').modo, no(a, '2027-06', 'cbs').modo, no(a, '2027-06', 'cbs').campos.percentual], ['fora', 'conta', 10.4]);
    let r = fazer(a, { acao: 'restaurar', tributo: 'cbs', de: '2027-02', previa: true });
    assert.deepStrictEqual([r.mudanca.ficou.modo, r.seguintes.map((x) => x.de)], ['teste', ['2027-03', '2028-01']]);
    assert.ok(fazer(a, { acao: 'restaurar', tributo: 'cbs', de: '2027-02' }).ok);
    assert.deepStrictEqual(T.doMes(C, T.ler(a).estado, '2027-04').cbs, T.doMes(C, ZERO, '2027-04').cbs, 'restaurado: igual ao padrão, e segue a lei');
    recusa(fazer(a, { acao: 'restaurar', tributo: 'cbs', de: '2027-02' }), 400, /já está no padrão/);
    recusa(fazer(a, { tributo: 'cbs', de: '2028-01', liga: false, campos: { percentual: 8 }, revisao: 99 }), 409, /recarregue/);
    recusa(fazer(a, { tributo: 'cofins', de: '2027-01', liga: true }), 400, /nada mudou/);
    recusa(fazer(a, { tributo: 'ibs', de: '2027-01', liga: true, campos: { estadual: 1 } }), 400, /ainda é teste/);
    assert.ok(fazer(a, { tributo: 'ipi', de: '2027-03', liga: true }).ok && no(a, '2027-04', 'ipi').modo === 'apuracao', 'o IPI de março, com a exceção confirmada');
    assert.ok(fazer(a, { tributo: 'seletivo', de: '2027-03', liga: true }).ok && no(a, '2027-04', 'seletivo').modo === 'apuracao');
    assert.ok(fazer(a, { tributo: 'seletivo', de: '2027-06', liga: false }).ok && no(a, '2027-07', 'seletivo').modo === 'fora');
    recusa(fazer(a, { tributo: 'ibs', de: '2028-01', liga: true, campos: {} }), 400, /nada mudou/);
    assert.ok(fazer(a, { tributo: 'ibs', de: '2028-01', campos: { estadual: 1 } }).ok && no(a, '2028-01', 'ibs').modo === 'falta', 'meio preenchido ainda falta');
    assert.ok(fazer(a, { tributo: 'ibs', de: '2028-01', campos: { municipal: 1 } }).ok && no(a, '2028-01', 'ibs').modo === 'conta');
    /* editado antes, restaurado: volta a seguir a lei de março */
    assert.ok(fazer(a, { tributo: 'csll', de: '2027-01', campos: { acrescimo: 0 } }).ok && fazer(a, { acao: 'restaurar', tributo: 'csll', de: '2027-02' }).ok);
    assert.deepStrictEqual(['2027-01', '2027-02', '2027-03'].map((m) => no(a, m, 'csll').campos.acrescimo), [0, 10, 20]);
    const pis = novo(); assert.ok(fazer(pis, { tributo: 'pis', de: '2027-03', liga: true }).ok);
    assert.deepStrictEqual([no(pis, '2027-03', 'pis').modo, no(pis, '2027-03', 'pis').campos.percentual], ['conta', 0.65]); }

  /* restaurar o que hoje dá igual: o editado ainda segurava a lei de 2028 (Codex #1642) */
  { const a = novo();
    fazer(a, { tributo: 'cbs', de: '2027-03', campos: { percentual: 9 } }); fazer(a, { tributo: 'cbs', de: '2027-04', campos: { percentual: 10.4 } });
    assert.deepStrictEqual([no(a, '2027-05', 'cbs').editado, no(a, '2028-01', 'cbs').modo], [false, 'conta']);
    const r = fazer(a, { acao: 'restaurar', tributo: 'cbs', de: '2027-05' });
    assert.ok(r.ok && r.seguintes.length === 1 && r.seguintes[0].de === '2028-01' && no(a, '2028-01', 'cbs').modo === 'falta', JSON.stringify(r));
    recusa(fazer(a, { acao: 'restaurar', tributo: 'cbs', de: '2027-05' }), 400, /já está no padrão/); }

  /* ═══ D ═══ */
  { const t = (o) => Object.assign({ id: 'x', nome: 'Pis', base: 'receita', presuncao: null, percentual: null, periodo: 'mensal', de: '2027-01', ate: null }, o), a = novo();
    const comVazio = conf([t()]), com = conf([t({ percentual: 0.7, ate: '2027-01' }), t({ id: 'y', nome: 'C.S.L.L', percentual: 9, presuncao: 32 })]);
    assert.deepStrictEqual([no(a, '2027-01', 'pis', comVazio).campos.percentual, no(a, '2027-01', 'pis', comVazio).editado], [0.65, false], 'deixado em branco: o padrão');
    assert.deepStrictEqual(['2027-01', '2027-02'].map((m) => [no(a, m, 'pis', com).campos.percentual, no(a, m, 'pis', com).a_mao]), [[0.7, true], [0.65, false]], 'vale no período dele');
    assert.strictEqual(no(a, '2027-04', 'csll', conf([t({ nome: 'CSLL', presuncao: 32 })])).campos.presuncao, 32);
    assert.strictEqual(no(a, '2027-04', 'pis', comVazio).modo, 'fora');
    /* a prévia diz quando o cadastro à mão começa e acaba; o nome é o que a tela mostra (Codex #1642) */
    const ate = conf([t({ nome: 'CSLL', presuncao: 32, de: '2027-02', ate: '2027-04' })]), pv = fazer(novo(), { tributo: 'csll', de: '2027-01', campos: { acrescimo: 15 }, previa: true }, ate);
    assert.deepStrictEqual(pv.seguintes.map((x) => [x.de, x.texto.includes('presunção 32%')]), [['2027-02', true], ['2027-05', false]]);
    const cedo = conf([t({ nome: 'CBS', percentual: 9, de: '2026-12' })]);
    assert.deepStrictEqual(['2027-01', '2027-03', '2028-01'].map((m) => [no(a, m, 'cbs', cedo).modo, no(a, m, 'cbs', cedo).campos.percentual]), [['teste', 9], ['conta', 9], ['conta', 9]], 'começou antes da lei: vale quando ela liga');
    assert.deepStrictEqual([no(a, '2027-04', 'ibs', conf([t({ nome: 'IBS', percentual: 0.2 })])), no(a, '2027-04', 'ibs', conf([t({ nome: 'IBS', percentual: 0.0003 })])).campos].map((x) => x.campos || x), [{ estadual: 0.1, municipal: 0.1 }, { estadual: 0.0001, municipal: 0.0002 }], 'o total do IBS à mão');
    assert.ok(no(a, '2027-04', 'ibs', conf([t({ nome: 'IBS', percentual: 0.2 })])).a_mao);
    assert.deepStrictEqual([no(a, '2027-04', 'icms', conf([t({ nome: 'ICMS', percentual: 17 })])).nao_entra, no(a, '2027-04', 'icms').nao_entra], [17, null], 'o percentual que não se usa é dito');
    /* no Presumido antes de a lei ligar a CBS: ligar sem o número é recusado; com metade do IBS também */
    const antesDaLei = Object.assign(conf(), { regimes: [{ regime: 'presumido', de: '2026-12' }] }), z = novo();
    for (const [id, campos] of [['cbs', {}], ['ibs', {}], ['ibs', { estadual: 0.05 }]]) recusa(fazer(z, { tributo: id, de: '2026-12', liga: true, campos }, antesDaLei), 400, /falta o percentual/);
    assert.ok(fazer(z, { tributo: 'cbs', de: '2026-12', liga: true, campos: { percentual: 9 } }, antesDaLei).ok && no(z, '2026-12', 'cbs', antesDaLei).texto === '9%');
    for (const cf of [C, antesDaLei]) for (let an = 2026; an < 2029; an++) for (const p of T.doAno(cf, T.ler(z).estado, an).periodos) for (const x of Object.values(p.tributos)) assert.ok(!/undefined|NaN|null/.test(x.texto), x.nome + ': ' + x.texto);
    for (const c of T.cadastro()) assert.strictEqual(T.jaVemPronto(c.nome), c.nome);
    assert.strictEqual(no(a, '2027-01', 'pis-importacao', conf([t({ nome: 'PIS na importação', percentual: 3 })])).campos.percentual, 3);
    /* saiu do Presumido e voltou no mesmo ano: o buraco não é período nem virada */
    const volta = Object.assign(conf(), { regimes: [{ regime: 'presumido', de: '2027-01' }, { regime: 'simples', de: '2027-03' }, { regime: 'presumido', de: '2027-09' }] });
    assert.deepStrictEqual(T.doAno(volta, ZERO, 2027).periodos.map((x) => [x.de, x.ate]), [['2027-01', '2027-02'], ['2027-09', '2027-12']]);
    assert.deepStrictEqual(fazer(novo(), { tributo: 'pis', de: '2027-01', campos: { percentual: 1 }, previa: true }, volta).seguintes.map((x) => x.de), ['2027-09']);
    assert.deepStrictEqual([T.jaVemPronto('  pís '), T.jaVemPronto('ICMS DIFAL'), T.jaVemPronto('Taxa do bombeiro')], ['PIS', 'ICMS DIFAL de vendas', null]);
    fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 0.8 } }, com);
    assert.strictEqual(no(a, '2027-01', 'pis', com).campos.percentual, 0.8, 'a mudança feita depois manda'); }

  /* ═══ E ═══ */
  { const a = novo(); assert.ok(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 1 } }).ok);
    recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 2 }, revisao: 0 }), 409, /outra pessoa/);
    recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 2 }, revisao: undefined }), 400, /revisão/);
    const antes = fs.readFileSync(a, 'utf8'), rename = fs.renameSync;
    fs.renameSync = () => { throw Object.assign(new Error('cheio'), { code: 'ENOSPC' }); };
    try { recusa(fazer(a, { tributo: 'pis', de: '2027-01', campos: { percentual: 2 } }), 500, /ENOSPC/); } finally { fs.renameSync = rename; }
    assert.strictEqual(fs.readFileSync(a, 'utf8'), antes);
    for (const ruim of ['', '[]', '{"revisao":1,"mudancas":[]}', antes.replace('"percentual":1', '"percentual":"1"'), antes.replace('"tributo":"pis"', '"tributo":"iss"')]) {
      fs.writeFileSync(a, ruim);
      assert.ok(!T.ler(a).ok, 'estragado e lido: ' + ruim.slice(0, 40));
      recusa(T.gravar(a, C, { revisao: 0, acao: 'mudar', tributo: 'pis', de: '2027-01', campos: { percentual: 2 }, motivo: 'x' }, 'd', QUANDO), 500, /nada foi mudado/);
      assert.strictEqual(fs.readFileSync(a, 'utf8'), ruim);
    } }

  /* ═══ F ═══ */
  const RD = require('../lib/checkout/rotas-dre'), CACHE = path.join(dir, 'f');
  const marca = { LOGO: 'data:image/png;base64,AA', PREFIXO: '/g', NOME: 'Empresa G' };
  const rota = RD.criar({ prefixo: '/g', marca, CACHE_DIR: CACHE, ligado: true, agora: () => QUANDO, json: (res, st, c) => { res.st = st; res.corpo = c; }, readBody: async (q) => q.corpo, validarSessao: (c) => c || null, souAdmin: (x) => x === 'chefe', lerChaveAdmin: () => '' });
  const ped = async (method, p, corpo, quem, headers) => { const res = {}, u = new URL('http://x/g' + p); await rota({ headers: Object.assign({ cookie: quem === undefined ? 'chefe' : quem, host: 'x' }, headers), corpo }, res, u, method); return [res.st, res.corpo]; };
  const log = console.log, logs = []; console.log = (t) => logs.push(String(t));
  try {
    for (const q of ['estoquista', null]) for (const [m, p] of [['GET', '/dre-tributos-ler'], ['POST', '/dre-tributos-gravar']]) assert.deepStrictEqual(await ped(m, p, {}, q), [404, { error: 'not found' }]);
    assert.deepStrictEqual((await ped('GET', '/dre-tributos-ler'))[1].anos, [], 'sem o Presumido, nenhum ano');
    let [st, c] = await ped('POST', '/dre-config-salvar', { revisao: 0, config: C });
    assert.deepStrictEqual([st, c.pendencias], [200, []], 'dezembro e janeiro completos sem ninguém digitar nada');
    [st, c] = await ped('POST', '/dre-config-salvar', { revisao: 1, config: conf([{ nome: 'pis', base: 'receita', presuncao: null, percentual: 1, periodo: 'mensal', de: '2027-01', ate: null }]) });
    assert.ok(st === 400 && /PIS já vem pronto/.test(c.erro));
    [st, c] = await ped('GET', '/dre-tributos-ler');
    assert.deepStrictEqual([st, c.ano, c.anos, c.periodos.length, c.revisao], [200, 2027, [2027, 2028], 2, 0], 'abre no 1º ano do Presumido');
    assert.strictEqual((await ped('GET', '/dre-tributos-ler?ano=2028'))[1].periodos[0].de, '2028-01');
    assert.strictEqual((await ped('GET', '/dre-tributos-ler?ano=27'))[0], 400);
    const muda = { revisao: 0, acao: 'mudar', tributo: 'pis', de: '2027-01', campos: { percentual: 1.65 }, motivo: 'a contabilidade' };
    assert.strictEqual((await ped('POST', '/dre-tributos-gravar', muda, 'chefe', { origin: 'https://outro.site' }))[0], 403);
    assert.strictEqual((await ped('POST', '/dre-tributos-gravar', Object.assign({ previa: true }, muda)))[1].mudanca.ficou.texto, '1,65% sobre a venda, sem o ICMS');
    assert.strictEqual((await ped('GET', '/dre-tributos-ler'))[1].revisao, 0);
    [st, c] = await ped('POST', '/dre-tributos-gravar', muda);
    assert.deepStrictEqual([st, c.ok, c.mudanca.por, c.estado], [200, true, 'chefe', undefined]);
    assert.strictEqual((await ped('POST', '/dre-tributos-gravar', muda))[0], 409);
    assert.ok(logs.some((l) => /pis a partir de 2027-01/.test(l)) && !logs.some((l) => /1[.,]65/.test(l)), 'o log diz o tributo, não o valor');
    /* quem já tinha o PIS em branco à mão, de antes: nada a cobrar, e segue podendo salvar */
    const emBranco = conf([{ nome: 'PIS', base: 'receita', presuncao: null, percentual: null, periodo: 'mensal', de: '2027-01', ate: null }]);
    assert.ok(DC.salvar(DC.arquivo(CACHE), { revisao: 1, config: emBranco }, 'chefe', QUANDO).ok);
    [st, c] = await ped('GET', '/dre-config-ler'); assert.deepStrictEqual(c.pendencias, []);
    assert.strictEqual((await ped('POST', '/dre-config-salvar', { revisao: 2, config: c.config }))[0], 200);
    const novoPis = (o) => Object.assign({ nome: 'PIS', base: 'receita', presuncao: null, percentual: 2, periodo: 'mensal', de: '2028-01', ate: null }, o), meu = c.config.tributos[0];
    for (const ts of [[Object.assign({}, meu, { ate: '2027-12' }), novoPis()], [meu, novoPis({ nome: 'Imposto de Renda' })], [Object.assign({}, meu, { nome: 'Cofins' })]])
      assert.strictEqual((await ped('POST', '/dre-config-salvar', { revisao: 3, config: Object.assign({}, c.config, { tributos: ts }) }))[0], 400, 'ter um à mão não libera outro');
    fs.writeFileSync(T.arquivo(CACHE), '{');
    assert.strictEqual((await ped('GET', '/dre-tributos-ler'))[0], 500);
    assert.ok(/estragado/.test((await ped('GET', '/dre-config-ler'))[1].pendencias[0]), 'o que não leu é dito na configuração');
  } finally { console.log = log; }

  /* ═══ G ═══ a tela com o que o servidor manda (e o ano com um buraco no meio) */
  for (const C2 of [C, Object.assign(conf(), { regimes: [{ regime: 'presumido', de: '2027-01' }, { regime: 'simples', de: '2027-03' }, { regime: 'presumido', de: '2027-09' }] })]) { const html = require('../lib/checkout/painel/dre-configuracao').renderizar(marca), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
    const els = {}, pedidos = [], ouvintes = {}, a = novo(), el = (id) => els[id] || (els[id] = { id, hidden: true, innerHTML: '', textContent: '', className: '', querySelector: () => null });
    const buscar = async (u, o) => { pedidos.push(u); const p = o && o.body ? JSON.parse(o.body) : null; let c;
      if (/tributos-ler/.test(u)) c = Object.assign({ ok: true, revisao: T.ler(a).estado.revisao, anos: [2027, 2028], cadastro: T.cadastro(), mudancas: T.ler(a).estado.mudancas }, T.doAno(C2, T.ler(a).estado, 2027));
      else if (/gravar/.test(u)) { const r = T.gravar(a, C, p, 'chefe', QUANDO); c = r.ok ? { ok: true, mudanca: r.mudanca, seguintes: r.seguintes, lei: r.lei } : { ok: false, erro: r.erro }; }
      else c = { ok: true, revisao: 1, pendencias: [], config: C2 };
      return { ok: c.ok, status: c.ok ? 200 : 400, json: async () => c }; };
    new Function('document', 'window', 'location', 'history', 'fetch', js)({ getElementById: el, addEventListener: (t, f) => { ouvintes[t] = f; }, querySelector: () => null }, { addEventListener() {} }, { search: '', pathname: '/g' }, { replaceState() {} }, buscar);
    const passa = async () => { for (let i = 0; i < 6; i++) await new Promise((s) => setImmediate(s)); };
    const clica = async (d) => { ouvintes.click({ target: { closest: () => ({ disabled: false, dataset: d }) } }); await passa(); };
    const digita = (d, value) => ouvintes.input({ target: { dataset: d, value } });
    await passa();
    const linha = (nome) => els.prontos.innerHTML.split('<div class="pronto">').find((x) => x.startsWith('<b>' + nome + '</b>'));
    if (C2 !== C) { assert.ok(linha('IRPJ').includes('jan–fev 2027') && linha('IRPJ').includes('set–dez 2027'), 'não junta por cima do buraco'); continue; }
    assert.strictEqual(linha('IRPJ').split('class="val').length, 2, 'o que não muda em março aparece uma vez');
    assert.ok(linha('IRPJ').includes('jan–dez 2027') && linha('CSLL').includes('13,2%') && linha('CSLL').includes('14,4%'));
    await clica({ acao: 't-abrir', id: 'csll' }); assert.ok(els.prontos.innerHTML.includes('Editar a partir de') && els.prontos.innerHTML.includes('Restaurar padrão'));
    digita({ t: 'campo', k: 'acrescimo' }, 'x'); await clica({ acao: 't-previa' }); assert.ok(!pedidos.some((u) => /gravar/.test(u)) && /não é um número/.test(els['t-msg'].textContent));
    digita({ t: 'campo', k: 'acrescimo' }, '15,5'); await clica({ acao: 't-previa' });
    assert.ok(els.prontos.innerHTML.includes('13,86%') && els.prontos.innerHTML.includes('o seu valor continua valendo') && T.ler(a).estado.revisao === 0);
    const antes = pedidos.length; await clica({ acao: 't-gravar' }); assert.ok(/motivo/.test(els['t-msg'].textContent) && pedidos.length === antes, 'sem motivo nem pede');
    digita({ t: 'motivo' }, 'a contabilidade'); await clica({ acao: 't-gravar' });
    assert.deepStrictEqual(T.ler(a).estado.mudancas.map((x) => [x.de, x.campos, x.motivo]), [['2027-01', { acrescimo: 15.5 }, 'a contabilidade']]);
    assert.ok(linha('CSLL').includes('editado') && els.historico.innerHTML.includes('a contabilidade') && els.msg.textContent === '✓ mudança gravada');
    await clica({ acao: 't-abrir', id: 'csll' }); await clica({ acao: 't-padrao' }); digita({ t: 'motivo' }, 'engano'); await clica({ acao: 't-gravar' });
    assert.ok(T.ler(a).estado.mudancas[1].restaura && !linha('CSLL').includes('editado'), 'restaurar pela tela'); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — os tributos do Presumido já vêm prontos: jan–fev e mar–dez sozinhos, o que se edita manda, o desligado não volta, restaurar com prévia, histórico e 409');
})().catch((e) => { console.error(e); process.exit(1); });
