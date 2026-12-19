'use strict';
/* 19/12 — 🔢 A CONTAGEM CÍCLICA NA 📋 FILA (passo 8b4b do docs/NORTE-ESTOQUE-INTELIGENTE.md), com as peças de produção: a contagem
   de verdade (lib/galpao-estoque — definir e o ↩️ desfazer, com a marca da contagem que mudou o número), o giro gravado (galpao-giro.json), a conta
   (lib/galpao-ciclica), a rota (lib/checkout/rotas-galpao-local › ciclicaParaTarefas) e a tarefa (lib/checkout/rotas-galpao-tarefas
   + lib/galpao-tarefas). Confere: o produto A vencido (30 dias) e o sem classe vencido como B (60) viram 🟢, o B ainda no prazo não;
   a recontagem que mudou o número vira 🟡 uma semana depois; a 1ª contagem do produto na posição e a recontagem desfeita não são
   divergência; a quase vazia entra; a contada some; a área de defeito e a posição excluída ficam fora; a fila de 10 não se embaralha
   (quem está fica até ser contada, a vaga é da próxima) e o arquivo dela; a caixa com código fica fora; o que não lê (a planta
   também) vira aviso, nunca "nenhuma tarefa" calado. (8b4c) a casa da ⬇️ reposição está pra contar? — a mesma conta, fora da fila
   de 10, só leitura; sem a conta, `contar_erro`. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-ciclica-tarefa-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GC = require('../lib/galpao-ciclica');
const R = require('../lib/checkout/rotas-galpao-local');
const RT = require('../lib/checkout/rotas-galpao-tarefas');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const DIA = 86400000;
const AG = Date.UTC(2026, 11, 19, 12, 0, 0);

(async () => {
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 2, predioAte: 7, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  const gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') }), eo = GE.criar({ arquivo: path.join(good, 'galpao-estoque.json') });
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  let relogio = AG, defeitos = [];
  const ctxDe = (dir, id, nome) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null), souAdmin: () => false,
    json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => defeitos.indexOf(e) >= 0, vizinha: () => null,
    posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => null });
  const hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol'));
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import'));
  let ciclica = (q, ex) => hGira.ciclicaParaTarefas(ex);
  const hTar = RT.criar({ prefixo: '/girassol', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null),
    souAdmin: () => false, CACHE_DIR: gira, agora: () => relogio, ehDefeito: (e) => defeitos.indexOf(e) >= 0, ciclica: (q, ex) => ciclica(q, ex) });
  const fila = async () => { const res = {}; await hTar({ headers: { cookie: 'est' } }, res, new URL('http://x/girassol/galpao-tarefas'), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; };
  const contar = (o) => o.tarefas.filter((t) => t.tipo === 'contar');
  const porId = (o) => { const m = {}; for (const t of contar(o)) m[t.id] = t; return m; };
  const conta = (e, sku, qtd, dias, quem, est) => ok((est || eg).definir({ endereco: e, sku, qtd, master: false, produto: { nome: sku, img: null }, quem: quem || 'teste', agora: AG - dias * DIA }));
  const giro = (dir, produtos) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'galpao-giro.json'), JSON.stringify({ em: new Date(AG).toISOString(), produtos })); };
  giro(gira, { AAA: { classe: 'A' }, BBB: { classe: 'B' }, DIV: { classe: 'C' }, NOVO: { classe: 'C' }, UND: { classe: 'C' }, POU: { classe: 'A' } });

  /* ═══ o galpão ═══ */
  conta('A-02-01-01', 'AAA', 10, 31);   /* A, 31 dias: vencido (30) */
  conta('A-02-01-02', 'BBB', 10, 31);   /* B, 31 dias: no prazo (60) */
  conta('A-02-02-01', 'SEM', 10, 61);   /* fora do giro (vale B), 61 dias: vencido */
  conta('A-02-02-02', 'DIV', 5, 20); conta('A-02-02-02', 'DIV', 8, 8);   /* a recontagem que mudou o número, há 8 dias */
  conta('A-02-03-01', 'NOVO', 7, 10);   /* a 1ª contagem do produto ali (antes 0): não é divergência */
  conta('A-02-03-02', 'UND', 5, 20);
  const und = conta('A-02-03-02', 'UND', 9, 10, 'ana');   /* a recontagem que mudou… */
  ok(eg.desfazer({ quem: 'ana', id: und.referencia.id, agora: AG - 10 * DIA + 60000 }));   /* …e foi desfeita: o 5 de antes voltou */
  conta('A-03-01-01', 'POU', 2, 8);   /* A no prazo, quase vazia (2 peças), 8 dias sem contar */

  /* ═══ 1. a conta, pela rota: a ordem (divergência, classe pelo atraso relativo, barata) ═══ */
  { const r = await hGira.ciclicaParaTarefas([]);
    assert.ok(r.ok, JSON.stringify(r));
    assert.deepStrictEqual(r.contar.map((x) => [x.codigo, x.motivo, x.classe, x.dias, x.skus, x.pecas]), [
      ['A-02-02-02', 'divergencia', 'C', 8, ['DIV'], 8],
      ['A-02-01-01', 'classe', 'A', 31, ['AAA'], 10],
      ['A-02-02-01', 'classe', 'B', 61, ['SEM'], 10],
      ['A-03-01-01', 'barata', 'A', 8, ['POU'], 2]], JSON.stringify(r.contar));
    assert.deepStrictEqual([r.resumo, r.aviso], [{ divergencia: 1, classe: 2, barata: 1, total: 4 }, undefined]);
    assert.deepStrictEqual(GC.lerFila(path.join(gira, GC.ARQUIVO)), { ok: true, fila: ['A-02-02-02', 'A-02-01-01', 'A-02-02-01', 'A-03-01-01'] }, 'a fila gravada'); }

  /* ═══ 1b. (8b4c) a casa da ⬇️ reposição está pra contar? — a mesma conta, com o porquê; a que não precisa: null ═══ */
  { const filaAntes = fs.readFileSync(path.join(gira, GC.ARQUIVO), 'utf8');
    assert.deepStrictEqual(await hGira.contarNaReposicao('A-02-01-01'), { contar: { codigo: 'A-02-01-01', motivo: 'classe', classe: 'A', dias: 31, skus: ['AAA'], pecas: 10,
      porque: 'contagem de rotina: produto A (o A é a cada 30 dias), contada há 31 dias' } });
    assert.strictEqual((await hGira.contarNaReposicao('A-02-02-02')).contar.porque, 'a última contagem daqui mudou o número — conte de novo pra confirmar (contada há 8 dias)');
    assert.deepStrictEqual([await hGira.contarNaReposicao('A-02-01-02'), await hGira.contarNaReposicao('Z-99'), await hGira.contarNaReposicao(undefined)], [{ contar: null }, { contar: null }, { contar: null }], 'o B no prazo, a que não existe');
    assert.strictEqual(fs.readFileSync(path.join(gira, GC.ARQUIVO), 'utf8'), filaAntes, 'só leitura: a fila não mexe'); }

  /* ═══ 2. a tarefa na 📋 fila: 🟡 a divergência, 🟢 as outras; o texto, a posição e o link ═══ */
  { const o = await fila(), t = porId(o);
    assert.deepStrictEqual(o.avisos || [], []);
    assert.deepStrictEqual(Object.keys(t).sort(), ['sis:cc:A-02-01-01', 'sis:cc:A-02-02-01', 'sis:cc:A-02-02-02', 'sis:cc:A-03-01-01']);
    const v = (id) => [t[id].prioridade, t[id].titulo, t[id].detalhe, t[id].posicao, t[id].link];
    assert.deepStrictEqual(v('sis:cc:A-02-02-02'), ['amarela', 'Contar a posição A-02-02-02 (DIV)',
      'a última contagem daqui mudou o número — conte de novo pra confirmar (contada há 8 dias) — conte com o ✏️ no 📍 Mapeamento', 'A-02-02-02', '/girassol/localizacao?pos=A-02-02-02']);
    assert.deepStrictEqual(v('sis:cc:A-02-01-01'), ['verde', 'Contar a posição A-02-01-01 (AAA)',
      'contagem de rotina: produto A (o A é a cada 30 dias), contada há 31 dias — conte com o ✏️ no 📍 Mapeamento', 'A-02-01-01', '/girassol/localizacao?pos=A-02-01-01']);
    assert.deepStrictEqual(v('sis:cc:A-02-02-01')[2], 'contagem de rotina: produto B (o B é a cada 60 dias), contada há 61 dias — conte com o ✏️ no 📍 Mapeamento', 'o sem classe vale B');
    assert.deepStrictEqual(v('sis:cc:A-03-01-01').slice(0, 3), ['verde', 'Contar a posição A-03-01-01 (POU)',
      'quase vazia (2 peças): contar é rápido (contada há 8 dias) — conte com o ✏️ no 📍 Mapeamento']);
    assert.ok(t['sis:cc:A-02-01-01'].criada_em, 'nasce quando a lista a vê (tem data)'); }
  /* (quem pega a tarefa: a fonte leu — a pega vale) */
  { const res = {}; await hTar({ headers: { cookie: 'est' }, corpo: { id: 'sis:cc:A-02-01-01' } }, res, new URL('http://x/girassol/galpao-tarefas-pegar'), 'POST');
    assert.deepStrictEqual([res.st, res.o.tarefa && res.o.tarefa.estado], [200, 'minha'], JSON.stringify(res.o)); }

  /* ═══ 3. contou: some (a de rotina e a de divergência — a recontagem igual também vale) ═══ */
  conta('A-02-01-01', 'AAA', 10, 0); conta('A-02-02-02', 'DIV', 8, 0);
  relogio = AG + 60000;   /* (a leitura que diz que sumiu é DEPOIS da que a viu) */
  { const t = porId(await fila()); assert.deepStrictEqual(Object.keys(t).sort(), ['sis:cc:A-02-02-01', 'sis:cc:A-03-01-01']); }
  /* venceu de novo (31 dias depois): é outra volta — a pega de antes (do lucas) não vale mais, a fonte leu sem ela */
  relogio = AG + 31 * DIA;
  { const t = porId(await fila()); assert.deepStrictEqual([!!t['sis:cc:A-02-01-01'], t['sis:cc:A-02-01-01'] && t['sis:cc:A-02-01-01'].estado], [true, 'livre'], JSON.stringify(t['sis:cc:A-02-01-01'])); }
  relogio = AG;
  /* a recontagem que mudou o número DE NOVO: volta uma semana depois */
  conta('A-02-02-02', 'DIV', 6, 0);
  relogio = AG + 6 * DIA;
  { const t = porId(await fila()); assert.strictEqual(t['sis:cc:A-02-02-02'], undefined, '6 dias: ainda não'); }
  relogio = AG + 7 * DIA;
  { const t = porId(await fila()); assert.strictEqual(t['sis:cc:A-02-02-02'].prioridade, 'amarela', '7 dias: de novo'); }
  relogio = AG;

  /* ═══ 4. a área de defeito e a posição excluída (a que já tem o recontar) ficam fora ═══ */
  defeitos = ['A-02-02-01'];
  { const t = porId(await fila()); assert.strictEqual(t['sis:cc:A-02-02-01'], undefined, 'defeito: fora'); }
  defeitos = [];
  { const r = await hGira.ciclicaParaTarefas(['A-03-01-01']); assert.deepStrictEqual(r.contar.map((x) => x.codigo), ['A-02-02-01']); }
  { const t = porId(await fila()); assert.ok(t['sis:cc:A-03-01-01'], 'o excluir de antes não fica'); }

  /* ═══ 5. a fila de 10 não se embaralha (D21), na GOOD: quem está fica até ser contada; a vaga é da próxima ═══ */
  giro(good, {});
  const ruaB = []; for (let p = 2; p <= 7; p++) for (let a = 1; a <= 2; a++) ruaB.push('B-0' + p + '-01-0' + a);
  for (let i = 0; i < 11; i++) conta(ruaB[i], 'R' + (i + 1), 10, 61 + i, 'teste', eo);   /* R11 a mais atrasada, R1 a menos */
  const codigos = async () => { const r = await hGood.ciclicaParaTarefas([]); assert.ok(r.ok, JSON.stringify(r)); return r.contar.map((x) => x.skus[0]); };
  assert.deepStrictEqual(await codigos(), ['R11', 'R10', 'R9', 'R8', 'R7', 'R6', 'R5', 'R4', 'R3', 'R2'], 'as 10 que mais precisam');
  conta(ruaB[11], 'R12', 10, 200, 'teste', eo);   /* a nova, a mais atrasada de todas */
  assert.deepStrictEqual(await codigos(), ['R11', 'R10', 'R9', 'R8', 'R7', 'R6', 'R5', 'R4', 'R3', 'R2'], 'a nova não toma a vaga de quem está');
  /* (8b4c) a casa aberta na reposição conta mesmo FORA da fila de 10 (a hora é esta): a R1 ficou de fora, e precisa */
  assert.deepStrictEqual([(await hGood.contarNaReposicao(ruaB[0])).contar.skus, (await hGood.contarNaReposicao(ruaB[11])).contar.skus], [['R1'], ['R12']]);
  conta(ruaB[4], 'R5', 10, 0, 'teste', eo);   /* contou a R5 */
  assert.deepStrictEqual(await codigos(), ['R12', 'R11', 'R10', 'R9', 'R8', 'R7', 'R6', 'R4', 'R3', 'R2'], 'contou uma: a vaga é da próxima (a R12, não a R1)');
  /* o arquivo da fila estragado: só reordena — vai como aviso, e é gravado de novo */
  fs.writeFileSync(path.join(good, GC.ARQUIVO), '{estragado');
  { const r = await hGood.ciclicaParaTarefas([]);
    assert.deepStrictEqual([r.ok, /estragado.*recomeçou pela ordem de agora/.test(r.aviso), r.contar.length], [true, true, 10], JSON.stringify(r));
    assert.strictEqual(GC.lerFila(path.join(good, GC.ARQUIVO)).ok, true, 'gravou de novo'); }

  /* ═══ 6. o que não lê vira aviso (nunca "nenhuma tarefa" calado) ═══ */
  fs.writeFileSync(path.join(gira, 'galpao-giro.json'), '{estragado');
  { const r = await hGira.ciclicaParaTarefas([]); assert.deepStrictEqual([r.ok, /o giro da Magazine Girassol não leu/.test(r.erro)], [false, true], JSON.stringify(r));
    const rc = await hGira.contarNaReposicao('A-03-01-01');   /* (8b4c) na reposição: sem a conta, null com o porquê */
    assert.deepStrictEqual([rc.contar, /^o giro da Magazine Girassol não leu/.test(rc.contar_erro)], [null, true], JSON.stringify(rc));
    const o = await fila();
    assert.deepStrictEqual([contar(o), o.avisos.some((a) => /as 🔢 contagens de rotina não carregaram: o giro da Magazine Girassol não leu/.test(a))], [[], true], JSON.stringify(o.avisos)); }
  /* o giro que nunca rodou: sem classe — vale B (a A no prazo de B: fora) */
  fs.unlinkSync(path.join(gira, 'galpao-giro.json'));
  { const r = await hGira.ciclicaParaTarefas([]); assert.ok(r.ok, JSON.stringify(r)); assert.deepStrictEqual(r.contar.map((x) => [x.codigo, x.classe]), [['A-02-02-01', 'B'], ['A-03-01-01', 'B']]); }
  giro(gira, { POU: { classe: 'A' } });
  ciclica = async () => { throw new Error('caiu'); };
  { const o = await fila(); assert.ok(o.avisos.some((a) => /as 🔢 contagens de rotina não carregaram: caiu/.test(a)), JSON.stringify(o.avisos)); }
  ciclica = async () => ({ ok: true, contar: 'x' });
  { const o = await fila(); assert.ok(o.avisos.some((a) => /as 🔢 contagens de rotina não carregaram/.test(a)), 'a resposta torta também'); }
  ciclica = async () => ({ ok: true, contar: [{ codigo: 'A-02-02-01', motivo: 'classe', classe: 'B', dias: 61, skus: ['SEM'], pecas: 10 }], aviso: 'a fila recomeçou' });
  { const o = await fila(); assert.deepStrictEqual([contar(o).length, o.avisos.indexOf('a fila recomeçou') >= 0], [1, true], 'o aviso do arquivo da fila chega na fila'); }
  /* a planta que não leu (o ehDefeito não falha: cai na planta de fábrica — o Codex, #1420): erro, sem saber o que é área de defeito */
  const hPl = R.criar(Object.assign(ctxDe(gira, 'girassol', 'Magazine Girassol'), { erroDaPlanta: () => 'ilegível' }));
  { const r = await hPl.ciclicaParaTarefas([]); assert.deepStrictEqual([r.ok, r.erro], [false, 'a planta do galpão não leu (ilegível): sem saber o que é área de defeito, nenhuma contagem'], JSON.stringify(r)); }

  /* ═══ 7. numa empresa só pra isso: o ➡️ Mover não é contagem; o arquivo da fila estragado é gravado de novo mesmo sem nada a
     contar; a contagem que não lê é erro ═══ */
  { const amb = path.join(tmp, 'amb'), ea = GE.criar({ arquivo: path.join(amb, 'galpao-estoque.json') });
    giro(amb, {});
    const hAmb = R.criar(ctxDe(amb, 'amb', 'AMBTotal'));
    fs.writeFileSync(path.join(amb, GC.ARQUIVO), '{estragado');
    { const r = await hAmb.ciclicaParaTarefas([]); assert.deepStrictEqual([r.ok, r.contar, /estragado/.test(r.aviso)], [true, [], true], JSON.stringify(r)); }
    assert.deepStrictEqual(GC.lerFila(path.join(amb, GC.ARQUIVO)), { ok: true, fila: [] }, 'nada a contar: o estragado foi gravado de novo (o aviso não fica pra sempre)');
    { const r = await hAmb.ciclicaParaTarefas([]); assert.strictEqual(r.aviso, undefined); }
    conta('A-02-01-01', 'MOV', 10, 61, 'teste', ea);
    ok(ea.mover({ de: 'A-02-01-01', para: 'A-02-01-02', sku: 'MOV', qtd: 10, quem: 'teste', agora: AG }));
    { const r = await hAmb.ciclicaParaTarefas([]); assert.deepStrictEqual(r.contar.map((x) => [x.codigo, x.motivo, x.dias]), [['A-02-01-02', 'classe', 61]], 'o Mover leva a data da última contagem: ' + JSON.stringify(r)); }
    /* (o Codex, #1420) a 📦 caixa com código fica fora (a ✏️ não conta o número dela e bipar a caixa que já está lá não muda a data:
       a tarefa nunca sairia da fila); a posição com caixa com código e peças soltas de outro produto entra pelas soltas */
    ok(ea.guardarCaixa({ caixa: 'CXM-000201', endereco: 'A-02-02-01', conteudo: { sku: 'CXA', pecas: 6, medida: { l: 30, a: 20, p: 10 } }, quem: 'ana', agora: AG - 100 * DIA }));
    ok(ea.guardarCaixa({ caixa: 'CXM-000202', endereco: 'A-02-02-02', conteudo: { sku: 'CXA', pecas: 6, medida: { l: 30, a: 20, p: 10 } }, quem: 'ana', agora: AG - 100 * DIA }));
    conta('A-02-02-02', 'SOL', 10, 61, 'teste', ea);
    { const r = await hAmb.ciclicaParaTarefas([]); assert.deepStrictEqual(r.contar.map((x) => [x.codigo, x.skus]), [['A-02-01-02', ['MOV']], ['A-02-02-02', ['SOL']]], 'a caixa com código fora: ' + JSON.stringify(r)); }
    const arqE = path.join(amb, 'galpao-estoque.json'), g2 = arqE + '.guarda';
    fs.renameSync(arqE, g2); fs.mkdirSync(arqE);
    { const r = await hAmb.ciclicaParaTarefas([]); assert.deepStrictEqual([r.ok, typeof r.erro], [false, 'string'], 'a contagem que não lê: ' + JSON.stringify(r)); }
    fs.rmdirSync(arqE); fs.renameSync(g2, arqE); }
  /* a área de defeito que não lê: erro */
  const hErr = R.criar(Object.assign(ctxDe(gira, 'girassol', 'Magazine Girassol'), { ehDefeito: () => { throw new Error('a planta caiu'); } }));
  { const r = await hErr.ciclicaParaTarefas([]); assert.deepStrictEqual([r.ok, /a área de defeito não leu \(a planta caiu\)/.test(r.erro)], [false, true], JSON.stringify(r)); }

  _fim = true;
  console.log('ok — 🔢 a contagem cíclica na 📋 fila: o A vencido e o sem classe (vale B) viram 🟢, o B no prazo não; a recontagem que mudou o número vira 🟡 uma semana depois; a 1ª contagem e a recontagem desfeita não são divergência; a quase vazia entra; a contada some; defeito e excluída fora; a fila de 10 não se embaralha; o que não lê vira aviso');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
