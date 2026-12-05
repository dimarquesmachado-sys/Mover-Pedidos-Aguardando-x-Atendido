'use strict';
/* 01/12 (10) — O ↩️ DESFAZER E O 🕘 HISTÓRICO DO GALPÃO. O dono: "cria um botão de Desfazer, caso eles quiserem desfazer
   último lançamento" e "é legal também criar um histórico, por quem lançou, quando, hora, qual item, quantidade, o que
   tinha antes, onde, e quanto ficou daquela alteração". Prova, com as peças de produção:
     A  o arquivo do histórico (lib/galpao-historico): uma linha por lançamento, só acrescenta; lê a mais nova primeiro, com
        limite, pular e "tem mais"; o filtro (cada palavra, sem acento, no produto, na posição, em quem e no que fez); a
        linha estragada fica de fora; o arquivo grande é lido pelo fim; o que não dá pra ler/gravar é dito, não vira vazio;
     B  a contagem (lib/galpao-estoque): cada lançamento devolve o `lancamento` e grava a linha; DESFAZER devolve a posição
        EXATAMENTE como estava (a quantidade, quem tinha contado, quando e a referência da aprovação), o "contado zero" e os
        "não está aqui"; o mover devolve as duas posições; é o último de CADA pessoa, uma vez só; outro lançamento no mesmo
        produto, a aprovação e a trava do admin encerram; a foto do Bling que chega depois entra no que está guardado; a
        linha que não gravou é avisada; o registro curto de antes aparece como "antigo";
     C  as rotas (lib/checkout/rotas-galpao-local): sessão, o último de quem está logado (nunca o de outro), desfazer sobe a
        localização do produto pro Bling de novo, as recusas com 409, o histórico com filtro e página, cada empresa o dela.
   (A tela — a barra, a caixa e a aba — está em scripts/teste-galpao-inventario.js.) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-desf-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const H = require('../lib/galpao-historico');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-01T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const grava = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const ids = (r) => r.linhas.map((l) => l.id);

(async () => {
  /* ═══ A — o arquivo do histórico ═══ */
  { const arq = path.join(tmp, 'h', 'pasta-nova', 'hist.jsonl'), h = H.criar({ arquivo: arq });
    assert.throws(() => H.criar({}), /falta o arquivo/);
    assert.deepStrictEqual(h.ler(), { ok: true, linhas: [], mais: false, inteiro: true }, 'sem arquivo = nenhum lançamento');
    const L = (i, o) => Object.assign({ id: 'l' + i, tipo: 'contagem', quando: iso(T0 + i * 1000), quem: 'joao', sku: 'abc-1', chave: 'ABC-1', nome: 'Lixa 125', celulas: [{ endereco: 'A-01-01-01', antes: i, depois: i + 1 }] }, o);
    assert.strictEqual(h.registrar(L(1)), true, 'cria a pasta e grava');
    h.registrar(L(2, { quem: 'Maria', sku: 'PM1', chave: 'PM1', nome: 'Perna Mecânica Ajustável', celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 0 }] }));
    h.registrar(L(3, { tipo: 'mover', quem: 'ana', qtd: 2, celulas: [{ endereco: 'E-05-03-01', antes: 4, depois: 2 }, { endereco: 'B-02-01-01', antes: 0, depois: 2 }] }));
    h.registrar(L(4, { tipo: 'desfazer', quem: 'ana', desfez: { id: 'l3', tipo: 'mover', quando: iso(T0 + 3000) }, celulas: [{ endereco: 'E-05-03-01', antes: 2, depois: 4 }, { endereco: 'B-02-01-01', antes: 2, depois: 0 }] }));
    /* uma linha por lançamento, na ordem em que aconteceu (só acrescenta) */
    const noDisco = () => fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean);
    const lidas = () => noDisco().map((t) => { try { return JSON.parse(t); } catch (e) { return { id: 'NÃO É JSON: ' + t.slice(0, 40) }; } });
    assert.deepStrictEqual([lidas().map((l) => l.id), fs.readFileSync(arq, 'utf8').endsWith('\n'), lidas()[2]], [['l1', 'l2', 'l3', 'l4'], true, L(3, { tipo: 'mover', quem: 'ana', qtd: 2, celulas: [{ endereco: 'E-05-03-01', antes: 4, depois: 2 }, { endereco: 'B-02-01-01', antes: 0, depois: 2 }] })]);
    /* lê a mais nova primeiro; limite, pular e "tem mais" */
    let r = h.ler();
    assert.deepStrictEqual([ids(r), r.mais, r.inteiro, r.linhas[0].desfez], [['l4', 'l3', 'l2', 'l1'], false, true, { id: 'l3', tipo: 'mover', quando: iso(T0 + 3000) }]);
    r = h.ler({ limite: 2 }); assert.deepStrictEqual([ids(r), r.mais], [['l4', 'l3'], true]);
    r = h.ler({ limite: '2', pular: '2' }); assert.deepStrictEqual([ids(r), r.mais], [['l2', 'l1'], false]);
    r = h.ler({ limite: 1, pular: 1 }); assert.deepStrictEqual([ids(r), r.mais], [['l3'], true]);
    assert.deepStrictEqual([ids(h.ler({ limite: 'x', pular: -3 })), ids(h.ler({ limite: 0 })), ids(h.ler({ pular: 9 }))], [['l4', 'l3', 'l2', 'l1'], ['l4', 'l3', 'l2', 'l1'], []], 'limite/pular inválidos = o padrão');
    /* o filtro: CADA palavra tem que estar na linha — no SKU, no nome, em quem, na posição ou no que fez; sem acento e sem
       diferença de maiúsculas; a contagem que deixou 0 é o "deletar" */
    for (const [f, esperado] of [['pm1', ['l2']], ['PERNA mecanica', ['l2']], ['ajustável', ['l2']], ['maria', ['l2']], ['d-03-04', ['l2']], ['lixa ana', ['l4', 'l3']], ['mover', ['l3']],
      ['desfez', ['l4']], ['desfazer b-02', ['l4']], ['deletar', ['l2']], ['não está aqui', ['l2']], ['contagem', ['l2', 'l1']], ['contagem joao', ['l1']], ['lixa perna', []], ['zzz', []], ['   ', ['l4', 'l3', 'l2', 'l1']]]) {
      assert.deepStrictEqual(ids(h.ler({ filtro: f })), esperado, 'filtro "' + f + '"');
    }
    r = h.ler({ filtro: 'lixa', limite: 1 }); assert.deepStrictEqual([ids(r), r.mais], [['l4'], true], 'o limite conta só o que o filtro achou');
    r = h.ler({ filtro: 'lixa', limite: 1, pular: 2 }); assert.deepStrictEqual([ids(r), r.mais], [['l1'], false]);
    /* linha estragada (a máquina caiu no meio da gravação) ou que não é lançamento: fica de fora, o resto vale */
    fs.appendFileSync(arq, '{"id":"quebrada","celulas":[\nnull\n"texto"\n{"id":"semcelulas"}\n');
    h.registrar(L(5));
    assert.deepStrictEqual(ids(h.ler()), ['l5', 'l4', 'l3', 'l2', 'l1']);
    /* as linhas de ANTES do arquivo existir (o registro curto da contagem) entram atrás de tudo — e passam pelo filtro */
    const velha = L(0, { id: 'velha', quem: 'zeca', antigo: true });
    r = h.ler({ antigas: [velha], limite: 2, pular: 4 }); assert.deepStrictEqual([ids(r), r.mais, r.linhas[1].antigo], [['l1', 'velha'], false, true]);
    assert.deepStrictEqual([ids(h.ler({ antigas: [velha], filtro: 'zeca' })), ids(h.ler({ antigas: [velha], filtro: 'ana' }))], [['velha'], ['l4', 'l3']]);
    /* arquivo grande: lê só o FIM; a 1ª linha do pedaço, cortada no meio, sai — e as antigas não entram (não leu o começo) */
    { const linhas = noDisco(), fim = Buffer.byteLength(linhas.slice(3).join('\n') + '\n');   /* l4, as estragadas e l5 */
      const curto = H.criar({ arquivo: arq, maxLer: fim + 10 });   /* + 10 bytes: um pedaço da l3 */
      r = curto.ler({ antigas: [velha] });
      assert.deepStrictEqual([ids(r), r.inteiro, r.mais], [['l5', 'l4'], false, false]);
      assert.deepStrictEqual([ids(H.criar({ arquivo: arq, maxLer: fim }).ler()), ids(H.criar({ arquivo: arq, maxLer: fim - 1 }).ler())], [['l5', 'l4'], ['l5']], 'o corte certinho entre duas linhas não perde nenhuma; um byte a menos, a l4 fica de fora');
      assert.deepStrictEqual([ids(H.criar({ arquivo: arq, maxLer: 5 }).ler()), ids(H.criar({ arquivo: arq, maxLer: 0 }).ler()).length], [[], 5], 'pedaço sem linha inteira = nada; maxLer inválido = o padrão'); }
    /* Codex #1059 — a gravação anterior parou no meio (sem a quebra de linha do fim): a próxima vai na linha de BAIXO — a
       interrompida fica de fora, a nova não se perde junto */
    { const arqI = path.join(tmp, 'h', 'interrompido.jsonl'), hi = H.criar({ arquivo: arqI });
      hi.registrar(L(1));
      fs.appendFileSync(arqI, '{"id":"l2","tipo":"contagem","celu');   /* a máquina caiu no meio desta */
      assert.strictEqual(hi.registrar(L(3)), true);
      assert.deepStrictEqual([ids(hi.ler()), fs.readFileSync(arqI, 'utf8').split('\n').length], [['l3', 'l1'], 4], 'a nova linha não grudou na interrompida');
      hi.registrar(L(4));   /* (e com o fim certo, não sobra linha em branco no meio) */
      assert.deepStrictEqual([ids(hi.ler()), fs.readFileSync(arqI, 'utf8').split('\n').filter((x) => !x).length], [['l4', 'l3', 'l1'], 1]);
      const arqV = path.join(tmp, 'h', 'vazio.jsonl'); fs.writeFileSync(arqV, '');
      H.criar({ arquivo: arqV }).registrar(L(5));
      assert.strictEqual(fs.readFileSync(arqV, 'utf8'), JSON.stringify(L(5)) + '\n', 'arquivo vazio: sem linha em branco na frente'); }
    /* o que não dá pra ler nem gravar é DITO (o histórico não vira "vazio") */
    const ruim = H.criar({ arquivo: path.join(tmp, 'h', 'pasta-nova') });   /* uma pasta no lugar do arquivo */
    assert.deepStrictEqual([ruim.registrar(L(9)), ruim.ler()], [false, { ok: false, erro: 'não consegui ler o histórico do galpão' }]);
    /* o teto: 200 por pedido sem dizer quantos; no máximo 1000 */
    const muitas = H.criar({ arquivo: path.join(tmp, 'h', 'muitas.jsonl') });
    for (let i = 0; i < H.LIMITE_MAX + 5; i++) muitas.registrar(L(i));
    assert.deepStrictEqual([H.LIMITE_PADRAO, H.LIMITE_MAX, muitas.ler().linhas.length, muitas.ler().mais, muitas.ler({ limite: 99999 }).linhas.length, muitas.ler({ limite: 99999 }).mais, ids(muitas.ler({ limite: 99999, pular: H.LIMITE_MAX }))],
      [200, 1000, 200, true, 1000, true, ['l4', 'l3', 'l2', 'l1', 'l0']]);
  }

  /* ═══ B — a contagem: o lançamento, o histórico e o DESFAZER ═══ */
  { const arq = path.join(tmp, 'b', 'galpao-estoque.json'), arqH = path.join(tmp, 'b', 'galpao-estoque-historico.jsonl'), e = GE.criar({ arquivo: arq });
    const hist = () => fs.readFileSync(arqH, 'utf8').split('\n').filter(Boolean).map((t) => JSON.parse(t));
    const NADA = { ok: false, nada: true, erro: 'não tem lançamento seu pra desfazer (outro lançamento no mesmo produto, ou a aprovação do admin, encerram o desfazer)' };
    assert.deepStrictEqual([e.ultimoDe('joao'), e.desfazer({ quem: 'joao', id: 'x' }), e.desfazer({ quem: '  ', id: 'x' }), e.historico()],
      [{ ok: true, ultimo: null }, NADA, { ok: false, erro: 'não sei de quem é o lançamento — entre de novo no checkout' }, { ok: true, linhas: [], mais: false }]);

    /* o Diego conta 5 (e a foto do Bling daquela hora chega: a referência da aprovação fica fechada) */
    const a = e.definir({ endereco: 'D-03-04-01', sku: 'PM1', qtd: 5, produto: { nome: 'Perna Mecânica', ean: '789', id: 7 }, quem: 'diego', agora: T0 });
    assert.deepStrictEqual(e.referencia({ sku: 'PM1', id: a.referencia.id, bling: 6, fila: { atendido: 1, aguardando: 0 } }), { ok: true, achou: 1 });
    const deAntes = readJson(arq).itens['D-03-04-01'].PM1;
    assert.deepStrictEqual([deAntes.qtd, deAntes.contado_por, deAntes.contado_em, deAntes.ref.bling, deAntes.ref.pendente], [5, 'diego', iso(T0), 6, undefined]);
    /* o João conta 7 por cima: a resposta leva o lançamento (id = o da contagem), o histórico ganha a linha */
    const b = e.definir({ endereco: 'D-03-04-01', sku: 'pm1', qtd: 7, quem: 'Joao', agora: T0 + 60000 });
    const lancB = { id: b.referencia.id, tipo: 'contagem', quando: iso(T0 + 60000), quem: 'Joao', sku: 'PM1', nome: 'Perna Mecânica', celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 7 }] };
    assert.deepStrictEqual(b.lancamento, lancB);
    assert.deepStrictEqual(hist(), [
      { id: a.referencia.id, tipo: 'contagem', quando: iso(T0), quem: 'diego', sku: 'PM1', chave: 'PM1', nome: 'Perna Mecânica', celulas: [{ endereco: 'D-03-04-01', antes: 0, depois: 5 }] },
      Object.assign({}, lancB, { chave: 'PM1' })].map((l) => ({ id: l.id, tipo: l.tipo, quando: l.quando, quem: l.quem, sku: l.sku, chave: l.chave, nome: l.nome, celulas: l.celulas })), 'uma linha por lançamento, com o que tinha e quanto ficou');
    assert.deepStrictEqual(readJson(arq).mov, [], 'o registro curto de dentro da contagem não cresce mais');
    /* o último é de CADA pessoa (o nome sem diferença de maiúsculas); o do Diego acabou: o João lançou no mesmo produto */
    assert.deepStrictEqual([e.ultimoDe('JOAO '), e.ultimoDe('diego'), e.ultimoDe('maria')], [{ ok: true, ultimo: lancB }, { ok: true, ultimo: null }, { ok: true, ultimo: null }]);
    assert.deepStrictEqual([e.desfazer({ quem: 'diego', id: a.referencia.id }), e.desfazer({ quem: 'maria', id: lancB.id })], [NADA, NADA], 'ninguém desfaz o lançamento de outra pessoa');
    /* o id tem que ser o que a tela mostrou; e a trava da aprovação do admin segura */
    const MUDOU = { ok: false, mudou: true, erro: 'esse lançamento já não dá pra desfazer (outro lançamento no mesmo produto, ou a aprovação do admin, encerram o desfazer) — confira a lista do ↩️ Desfazer' };
    assert.deepStrictEqual([e.desfazer({ quem: 'joao', id: 'outro' }), e.desfazer({ quem: 'joao' })], [MUDOU, MUDOU]);
    assert.strictEqual(e.travar('pm1'), true);
    assert.deepStrictEqual(e.desfazer({ quem: 'joao', id: lancB.id }), { ok: false, travado: true, erro: 'o admin está lançando este produto no Bling agora — espere uns segundos e lance de novo' });
    e.soltar('PM1');
    assert.deepStrictEqual([readJson(arq).itens['D-03-04-01'].PM1.qtd, e.ultimoDe('joao').ultimo.id, hist().length], [7, lancB.id, 2], 'as recusas não mexeram em nada');
    /* DESFAZ: a posição volta a ser EXATAMENTE a de antes — os 5 do Diego, de quando ele contou, com a referência dele */
    const u = e.desfazer({ quem: 'joao', id: lancB.id, agora: T0 + 120000 });
    assert.deepStrictEqual(readJson(arq).itens['D-03-04-01'].PM1, deAntes, 'o item inteiro de antes');
    assert.deepStrictEqual([u.ok, u.desfeito, u.sku, u.locais], [true, lancB, 'PM1', [{ endereco: 'D-03-04-01', qtd: 5, contado_em: iso(T0), contado_por: 'diego' }]]);
    assert.deepStrictEqual([typeof u.lancamento.id, u.lancamento.id !== lancB.id, Object.assign({}, u.lancamento, { id: 0 })], ['string', true, { id: 0, tipo: 'desfazer', quando: iso(T0 + 120000), quem: 'joao', sku: 'PM1', nome: 'Perna Mecânica', celulas: [{ endereco: 'D-03-04-01', antes: 7, depois: 5 }] }]);
    assert.deepStrictEqual([hist().length, hist()[2].tipo, hist()[2].desfez, hist()[2].celulas, hist()[2].chave], [3, 'desfazer', { id: lancB.id, tipo: 'contagem', quando: iso(T0 + 60000) }, [{ endereco: 'D-03-04-01', antes: 7, depois: 5 }], 'PM1'], 'o desfazer também é uma linha do histórico');
    assert.deepStrictEqual(e.resumo().produtos.find((p) => p.chave === 'PM1').refs.map((r) => [r.endereco, r.bling, r.em]), [['D-03-04-01', 6, iso(T0)]], 'a diferença que o admin vê volta a ser a de antes');
    /* uma vez só: desfeito, não tem mais o que desfazer (nem "desfazer o desfazer") */
    assert.deepStrictEqual([e.ultimoDe('joao'), e.desfazer({ quem: 'joao', id: lancB.id }), e.desfazer({ quem: 'joao', id: u.lancamento.id })], [{ ok: true, ultimo: null }, NADA, NADA]);
    /* o histórico pela contagem: a mais nova primeiro, o desfazer dizendo o que desfez; o filtro e a página passam */
    let r = e.historico();
    assert.deepStrictEqual([r.ok, r.mais, r.linhas.map((l) => [l.tipo, l.quem, l.sku, l.nome, l.celulas, l.desfez ? l.desfez.tipo : null, 'chave' in l])], [true, false, [
      ['desfazer', 'joao', 'PM1', 'Perna Mecânica', [{ endereco: 'D-03-04-01', antes: 7, depois: 5 }], 'contagem', false],
      ['contagem', 'Joao', 'PM1', 'Perna Mecânica', [{ endereco: 'D-03-04-01', antes: 5, depois: 7 }], null, false],
      ['contagem', 'diego', 'PM1', 'Perna Mecânica', [{ endereco: 'D-03-04-01', antes: 0, depois: 5 }], null, false]]]);
    r = e.historico({ filtro: 'diego', limite: 5 }); assert.deepStrictEqual([r.linhas.length, r.linhas[0].quem, r.mais], [1, 'diego', false]);
    r = e.historico({ limite: 1, pular: 1 }); assert.deepStrictEqual([r.linhas.map((l) => l.quem), r.mais], [['Joao'], true]);

    /* ── o 🗑️ "não está aqui" (a contagem 0) e o "contado zero": desfazer devolve os dois lados ── */
    e.definir({ endereco: 'A-01-01-01', sku: 'x1', qtd: 3, produto: { nome: 'Xis' }, quem: 'ana', agora: T0 });
    const d0 = readJson(arq);
    const z = e.definir({ endereco: 'A-01-01-01', sku: 'x1', qtd: 0, quem: 'ana', agora: T0 + 1000 });
    let d = readJson(arq);
    assert.deepStrictEqual([!!d.itens['A-01-01-01'], d.zerados.X1.em, d.refZero.X1.length, z.lancamento.celulas, e.ultimoDe('ana').ultimo.celulas], [false, 'A-01-01-01', 1, [{ endereco: 'A-01-01-01', antes: 3, depois: 0 }], [{ endereco: 'A-01-01-01', antes: 3, depois: 0 }]]);
    assert.strictEqual(e.desfazer({ quem: 'ana', id: z.lancamento.id, agora: T0 + 2000 }).ok, true);
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['A-01-01-01'], d.zerados.X1, d.refZero.X1], [d0.itens['A-01-01-01'], undefined, undefined], 'apagou sem querer: o produto volta, e deixa de ser "contado zero"');
    /* o contrário: estava "contado zero", contaram de novo ali, desfez → volta a ser contado zero, com o "não está aqui" dele */
    e.definir({ endereco: 'A-01-01-01', sku: 'x1', qtd: 0, quem: 'ana', agora: T0 + 3000 });
    const dz = readJson(arq);
    const c = e.definir({ endereco: 'A-01-01-01', sku: 'X1', qtd: 4, quem: 'bia', agora: T0 + 4000 });
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['A-01-01-01'].X1.qtd, d.zerados.X1, d.refZero.X1, c.lancamento.celulas], [4, undefined, undefined, [{ endereco: 'A-01-01-01', antes: 0, depois: 4 }]]);
    assert.strictEqual(e.desfazer({ quem: 'bia', id: c.lancamento.id, agora: T0 + 5000 }).ok, true);
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['A-01-01-01'], d.zerados.X1, d.refZero.X1], [undefined, dz.zerados.X1, dz.refZero.X1]);
    assert.ok(dz.zerados.X1 && dz.refZero.X1.length === 1, '(o que tinha pra voltar)');

    /* ── o ➡️ MOVER: desfazer devolve as DUAS posições (a referência de cada uma também) ── */
    const y = e.definir({ endereco: 'D-01-02-01', sku: 'PM1', qtd: 2, quem: 'diego', agora: T0 + 200000 });
    e.referencia({ sku: 'PM1', id: y.referencia.id, bling: 9 });   /* outro saldo de referência: juntar as duas vira "misto" */
    e.definir({ endereco: 'A-01-02-02', sku: 'PM1', qtd: 0, quem: 'diego', agora: T0 + 250000 });   /* um "não está aqui" do produto noutra posição */
    const m0 = readJson(arq).itens, z0 = readJson(arq).refZero.PM1;
    assert.strictEqual(z0.length, 1);
    const m = e.mover({ de: 'D-03-04-01', para: 'D-01-02-01', sku: 'pm1', qtd: 2, quem: 'joao', agora: T0 + 300000 });
    assert.deepStrictEqual(Object.assign({}, m.lancamento, { id: 0 }), { id: 0, tipo: 'mover', quando: iso(T0 + 300000), quem: 'joao', sku: 'PM1', nome: 'Perna Mecânica', qtd: 2, celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 3 }, { endereco: 'D-01-02-01', antes: 2, depois: 4 }] });
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['D-03-04-01'].PM1.qtd, d.itens['D-01-02-01'].PM1.qtd, d.itens['D-01-02-01'].PM1.ref.misto, e.ultimoDe('joao').ultimo, e.ultimoDe('diego').ultimo], [3, 4, true, m.lancamento, null]);
    const um = e.desfazer({ quem: 'joao', id: m.lancamento.id, agora: T0 + 400000 });
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['D-03-04-01'], d.itens['D-01-02-01'], um.lancamento.celulas, um.locais.map((l) => [l.endereco, l.qtd, l.contado_por])],
      [m0['D-03-04-01'], m0['D-01-02-01'], [{ endereco: 'D-03-04-01', antes: 3, depois: 5 }, { endereco: 'D-01-02-01', antes: 4, depois: 2 }], [['D-01-02-01', 2, 'diego'], ['D-03-04-01', 5, 'diego']]]);
    assert.deepStrictEqual([d.refZero.PM1, d.zerados.PM1], [z0, undefined], 'desfazer um mover não mexe nos "não está aqui" do produto (mover não é contagem)');
    { const hm = e.historico({ limite: 2 }).linhas;
      assert.deepStrictEqual(hm.map((l) => [l.tipo, l.qtd, l.desfez ? l.desfez.tipo : null, l.celulas.length]), [['desfazer', undefined, 'mover', 2], ['mover', 2, null, 2]]); }
    /* mover TUDO pra uma posição vazia: a origem some do arquivo; desfazer traz ela de volta e o destino some */
    const mt = e.mover({ de: 'D-01-02-01', para: 'E-05-03-01', sku: 'PM1', quem: 'joao', agora: T0 + 500000 });
    d = readJson(arq);
    assert.deepStrictEqual(['D-01-02-01' in d.itens, d.itens['E-05-03-01'].PM1.qtd, mt.lancamento.celulas], [false, 2, [{ endereco: 'D-01-02-01', antes: 2, depois: 0 }, { endereco: 'E-05-03-01', antes: 0, depois: 2 }]]);
    assert.strictEqual(e.desfazer({ quem: 'joao', id: mt.lancamento.id }).ok, true);
    d = readJson(arq);
    assert.deepStrictEqual([d.itens['D-01-02-01'], 'E-05-03-01' in d.itens], [m0['D-01-02-01'], false]);

    /* ── o que ENCERRA o desfazer ── */
    /* outro lançamento no MESMO produto — de qualquer pessoa, em qualquer posição (contagem ou mover) */
    let j = e.definir({ endereco: 'D-03-04-01', sku: 'PM1', qtd: 9, quem: 'joao', agora: T0 + 600000 });
    const dg = e.definir({ endereco: 'A-01-01-02', sku: 'PM1', qtd: 1, quem: 'diego', agora: T0 + 601000 });
    assert.deepStrictEqual([e.ultimoDe('joao').ultimo, e.desfazer({ quem: 'joao', id: j.lancamento.id }), e.ultimoDe('diego').ultimo.id, readJson(arq).itens['D-03-04-01'].PM1.qtd], [null, NADA, dg.lancamento.id, 9]);
    e.mover({ de: 'A-01-01-02', para: 'A-01-02-02', sku: 'PM1', quem: 'ana', agora: T0 + 602000 });
    assert.deepStrictEqual([e.ultimoDe('diego').ultimo, e.ultimoDe('ana').ultimo.tipo], [null, 'mover'], 'o mover de outra pessoa também encerra');
    /* lançamento em OUTRO produto não encerra o dos outros; da mesma pessoa, troca o dela (é sempre o último) */
    const p2 = e.definir({ endereco: 'A-01-01-01', sku: 'P2', qtd: 8, produto: { nome: 'Parafuso' }, quem: 'bia', agora: T0 + 603000 });
    assert.deepStrictEqual([e.ultimoDe('ana').ultimo.tipo, e.ultimoDe('bia').ultimo.id], ['mover', p2.lancamento.id]);
    const p3 = e.definir({ endereco: 'A-01-01-01', sku: 'P3', qtd: 1, quem: 'bia', agora: T0 + 604000 });
    /* 02/12 — A LISTA (o dono: "se deletar mais de 1 item … se abre uma listinha e a pessoa escolhe qual desfazer"): o último
       é o P3, mas o P2 (outro produto) continua na lista dela, e dá pra desfazer ele sem mexer no P3 */
    assert.deepStrictEqual([e.ultimoDe('bia').ultimo.id, e.desfaziveisDe('bia').lista.map((x) => x.id), e.desfaziveisDe('bia').ultimo.id], [p3.lancamento.id, [p3.lancamento.id, p2.lancamento.id], p3.lancamento.id]);
    { const up2 = e.desfazer({ quem: 'bia', id: p2.lancamento.id, agora: T0 + 604500 });
      assert.deepStrictEqual([up2.ok, up2.desfeito.id, !!readJson(arq).itens['A-01-01-01'].P2, readJson(arq).itens['A-01-01-01'].P3.qtd, e.desfaziveisDe('bia').lista.map((x) => x.id), e.desfazer({ quem: 'bia', id: p2.lancamento.id })],
        [true, p2.lancamento.id, false, 1, [p3.lancamento.id], MUDOU], 'desfez o de baixo: o P2 saiu da posição, o P3 ficou, e o P2 não se desfaz duas vezes'); }
    /* a aprovação do admin (o Bling já ficou com o número aprovado) e o acerto das referências */
    assert.strictEqual(e.fixarReferencias('p3', 1, T0 + 605000).ok, true);
    assert.deepStrictEqual([e.ultimoDe('bia'), e.ultimoDe('ana').ultimo.tipo], [{ ok: true, ultimo: null }, 'mover'], 'aprovado: não desfaz mais (só o daquele produto)');
    assert.strictEqual(e.deslocarReferencias('pm1', 2, iso(T0 + 700000)).ok, true);
    assert.deepStrictEqual(e.ultimoDe('ana'), { ok: true, ultimo: null });
    /* a conferência de segurança: a posição não está com o que o lançamento deixou → não desfaz e diz qual */
    j = e.definir({ endereco: 'D-03-04-01', sku: 'PM1', qtd: 6, quem: 'joao', agora: T0 + 800000 });
    { const dd = readJson(arq); dd.itens['D-03-04-01'].PM1.qtd = 99; grava(arq, dd);
      assert.deepStrictEqual(e.desfazer({ quem: 'joao', id: j.lancamento.id }), { ok: false, mudou: true, erro: 'D-03-04-01 mudou depois do seu lançamento — não dá mais pra desfazer (lance a correção)' });
      assert.strictEqual(readJson(arq).itens['D-03-04-01'].PM1.qtd, 99);
      dd.itens['D-03-04-01'].PM1.qtd = 6; grava(arq, dd); assert.strictEqual(e.desfazer({ quem: 'joao', id: j.lancamento.id }).ok, true); }

    /* ── a FOTO do Bling que chega depois: a contagem que esperava a foto e foi trocada por um lançamento que ainda dá pra
       desfazer recebe a foto no que está guardado — desfez, ela volta COM a referência (não "sem referência" pra sempre) ── */
    const f1 = e.definir({ endereco: 'A-01-02-01', sku: 'R9', qtd: 5, quem: 'diego', agora: T0 + 900000 });
    const f2 = e.definir({ endereco: 'A-01-02-01', sku: 'R9', qtd: 7, quem: 'joao', agora: T0 + 901000 });
    assert.deepStrictEqual(e.referencia({ sku: 'R9', id: f1.referencia.id, bling: 4 }), { ok: true, achou: 0 }, 'na contagem de agora ela não entra');
    assert.strictEqual(readJson(arq).itens['A-01-02-01'].R9.ref.pendente, true, '(a do João segue esperando a dele)');
    assert.strictEqual(e.desfazer({ quem: 'joao', id: f2.lancamento.id }).ok, true);
    assert.deepStrictEqual(readJson(arq).itens['A-01-02-01'].R9.ref, { id: f1.referencia.id, em: iso(T0 + 900000), bling: 4, fila: null });
    /* e a foto do lançamento DESFEITO, se chegar depois, não entra em lugar nenhum */
    assert.deepStrictEqual(e.referencia({ sku: 'R9', id: f2.referencia.id, bling: 1 }), { ok: true, achou: 0 });
    assert.strictEqual(readJson(arq).itens['A-01-02-01'].R9.ref.bling, 4);
    /* o "não está aqui" guardado também: zerou (foto pendente), contaram por cima, a foto do zero chega, desfez */
    const g1 = e.definir({ endereco: 'A-01-02-01', sku: 'R9', qtd: 0, quem: 'diego', agora: T0 + 910000 });
    const g2 = e.definir({ endereco: 'A-01-02-01', sku: 'R9', qtd: 2, quem: 'joao', agora: T0 + 911000 });
    e.referencia({ sku: 'R9', id: g1.referencia.id, bling: 3 });
    assert.strictEqual(e.desfazer({ quem: 'joao', id: g2.lancamento.id }).ok, true);
    d = readJson(arq);
    assert.deepStrictEqual([d.refZero.R9.map((x) => [x.endereco, x.bling, x.pendente]), d.zerados.R9.em], [[['A-01-02-01', 3, undefined]], 'A-01-02-01']);

    /* arquivo de ANTES do desfazer (sem `desfaz`): lê e lança normal */
    { const arqV = path.join(tmp, 'b', 'velho.json');
      grava(arqV, { itens: { 'A-01-01-01': { ABC: { sku: 'abc', qtd: 1 } } }, mov: [], zerados: {}, refZero: {} });
      const v = GE.criar({ arquivo: arqV });
      assert.deepStrictEqual(v.ultimoDe('joao'), { ok: true, ultimo: null });
      const k = v.definir({ endereco: 'A-01-01-01', sku: 'abc', qtd: 2, quem: 'joao', agora: T0 });
      assert.deepStrictEqual([k.lancamento.celulas, v.desfazer({ quem: 'joao', id: k.lancamento.id }).ok, readJson(arqV).itens['A-01-01-01'].ABC], [[{ endereco: 'A-01-01-01', antes: 1, depois: 2 }], true, { sku: 'abc', qtd: 1 }]); }

    /* ── 02/12 — A LISTA DO DESFAZER (o dono: "e se deletar mais de 1 item, tinha q pensar como mostrar, se abre uma
       listinha e a pessoa escolhe qual desfazer"): os últimos MAX_DESFAZ de cada pessoa, um por produto ── */
    { const arqL = path.join(tmp, 'b', 'lista.json'), l = GE.criar({ arquivo: arqL }), lanc = [];
      for (let i = 0; i < GE.MAX_DESFAZ + 2; i++) lanc.push(l.definir({ endereco: 'A-01-01-01', sku: 'L' + i, qtd: i + 1, quem: 'rui', agora: T0 + i * 1000 }).lancamento);
      const idsDe = (q) => l.desfaziveisDe(q).lista.map((y) => y.id);
      assert.deepStrictEqual([GE.MAX_DESFAZ, idsDe('RUI '), l.desfaziveisDe('rui').ultimo.id, l.ultimoDe('rui').ultimo.id], [10, lanc.slice(2).reverse().map((x) => x.id), lanc[11].id, lanc[11].id], 'os 10 mais novos, o mais novo primeiro');
      assert.deepStrictEqual([l.desfazer({ quem: 'rui', id: lanc[0].id }), l.desfazer({ quem: 'rui', id: lanc[1].id })], [MUDOU, MUDOU], 'o que passou dos 10 não se desfaz mais');
      /* desfazer um do MEIO: só ele volta (o L5 sai da posição), os outros ficam como estão e na lista */
      const u5 = l.desfazer({ quem: 'rui', id: lanc[5].id, agora: T0 + 99000 });
      assert.deepStrictEqual([u5.ok, readJson(arqL).itens['A-01-01-01'].L5, readJson(arqL).itens['A-01-01-01'].L6.qtd, readJson(arqL).itens['A-01-01-01'].L11.qtd, idsDe('rui')],
        [true, undefined, 7, 12, lanc.slice(2).reverse().map((x) => x.id).filter((id) => id !== lanc[5].id)]);
      assert.deepStrictEqual(l.desfazer({ quem: 'rui', id: lanc[5].id }), MUDOU, 'desfeito, sai da lista (uma vez só)');
      /* lançou de novo num produto da lista: ele sobe pro topo, uma vez só (o de antes dele não volta mais) */
      const de8 = l.definir({ endereco: 'A-01-01-01', sku: 'L8', qtd: 50, quem: 'rui', agora: T0 + 100000 }).lancamento;
      assert.deepStrictEqual([idsDe('rui')[0], idsDe('rui').includes(lanc[8].id), l.desfaziveisDe('rui').lista.filter((x) => x.sku === 'L8').length, idsDe('rui').length], [de8.id, false, 1, 9]);
      /* outra pessoa lança num produto da lista do Rui (ou o admin aprova um): só AQUELE sai da lista dele */
      l.definir({ endereco: 'A-01-01-02', sku: 'L9', qtd: 1, quem: 'eva', agora: T0 + 101000 });
      assert.deepStrictEqual([idsDe('rui').length, idsDe('rui').includes(lanc[9].id), idsDe('eva').length], [8, false, 1]);
      assert.strictEqual(l.fixarReferencias('L10', 11, T0 + 102000).ok, true);
      assert.deepStrictEqual([idsDe('rui').length, idsDe('rui').includes(lanc[10].id), l.desfaziveisDe('ninguem')], [7, false, { ok: true, ultimo: null, lista: [] }]);
      /* o mover entra na lista como os outros */
      const mv = l.mover({ de: 'A-01-01-01', para: 'A-01-02-02', sku: 'L3', quem: 'rui', agora: T0 + 103000 }).lancamento;
      assert.deepStrictEqual([idsDe('rui')[0], idsDe('rui').includes(lanc[3].id), l.desfaziveisDe('rui').lista[0].tipo], [mv.id, false, 'mover']);
      assert.strictEqual(l.desfazer({ quem: 'rui', id: mv.id }).ok, true); }
    /* o arquivo com o desfazer de ANTES da lista (um objeto só por pessoa): é lido como a lista com ele; o próximo
       lançamento entra junto (não apaga o de antes) e o de antes ainda se desfaz */
    { const arqA = path.join(tmp, 'b', 'antes-da-lista.json'), a1 = GE.criar({ arquivo: arqA });
      const x = a1.definir({ endereco: 'A-01-01-01', sku: 'Q1', qtd: 3, quem: 'joao', agora: T0 });
      const dd = readJson(arqA); dd.desfaz.joao = dd.desfaz.joao[0]; grava(arqA, dd);   /* como gravava antes: o objeto */
      assert.ok(!Array.isArray(readJson(arqA).desfaz.joao) && readJson(arqA).desfaz.joao.id === x.lancamento.id);
      assert.deepStrictEqual([a1.desfaziveisDe('joao').lista.map((y) => y.id), a1.ultimoDe('joao').ultimo.id], [[x.lancamento.id], x.lancamento.id]);
      const y = a1.definir({ endereco: 'A-01-01-01', sku: 'Q2', qtd: 1, quem: 'joao', agora: T0 + 1000 });
      assert.deepStrictEqual([a1.desfaziveisDe('joao').lista.map((z) => z.id), Array.isArray(readJson(arqA).desfaz.joao)], [[y.lancamento.id, x.lancamento.id], true]);
      assert.deepStrictEqual([a1.desfazer({ quem: 'joao', id: x.lancamento.id }).ok, readJson(arqA).itens['A-01-01-01'].Q1, readJson(arqA).itens['A-01-01-01'].Q2.qtd], [true, undefined, 1]);
      /* lixo no lugar (não é lançamento): fica de fora, não quebra */
      const de = readJson(arqA); de.desfaz.joao = [null, 7, { id: 'sem-celulas' }].concat(de.desfaz.joao); grava(arqA, de);
      assert.deepStrictEqual(a1.desfaziveisDe('joao').lista.map((z) => z.id), [y.lancamento.id]); }
    /* a foto do Bling que chega depois entra no guardado que NÃO é o último da lista */
    { const arqF = path.join(tmp, 'b', 'foto-lista.json'), f = GE.criar({ arquivo: arqF });
      const d1 = f.definir({ endereco: 'A-01-02-01', sku: 'R1', qtd: 5, quem: 'diego', agora: T0 });
      const j1 = f.definir({ endereco: 'A-01-02-01', sku: 'R1', qtd: 7, quem: 'joao', agora: T0 + 1000 });
      f.definir({ endereco: 'A-01-02-02', sku: 'R2', qtd: 1, quem: 'joao', agora: T0 + 2000 });
      assert.deepStrictEqual(f.referencia({ sku: 'R1', id: d1.referencia.id, bling: 4 }), { ok: true, achou: 0 });
      assert.strictEqual(f.desfazer({ quem: 'joao', id: j1.lancamento.id }).ok, true);
      assert.deepStrictEqual(readJson(arqF).itens['A-01-02-01'].R1.ref, { id: d1.referencia.id, em: iso(T0), bling: 4, fila: null }, 'a foto entrou no guardado de baixo da lista'); }
  }

  /* 05/12 — A PESSOA É A EMPRESA + O NOME (o dono: "é legal ter identificadores únicos no sistema pra cada usuario"): no
     mesmo arquivo, o João daqui e o João que veio da vizinha (`conta`) têm cada um a lista dele; o nome que aparece é o mesmo */
  { const arq = path.join(tmp, 'conta', 'est.json'), e = GE.criar({ arquivo: arq });
    const a = e.definir({ endereco: 'A-01-01-01', sku: 'C1', qtd: 2, quem: 'joao', agora: T0 });
    const GJ = { empresa: 'girassol', nome: 'joao' };
    e.definir({ endereco: 'A-01-01-02', sku: 'C2', qtd: 3, quem: 'joao', conta: GJ, agora: T0 + 1 });
    const m = e.mover({ de: 'A-01-01-02', para: 'A-01-02-01', sku: 'C2', qtd: 1, quem: 'Joao', conta: { empresa: 'Girassol', nome: 'Joao' }, agora: T0 + 2 });
    const lista = (c) => e.desfaziveisDe(c).lista.map((x) => x.sku + ':' + x.tipo);
    assert.deepStrictEqual([lista('joao'), lista(GJ), lista({ empresa: 'good', nome: 'joao' }), m.lancamento.quem, a.lancamento.quem], [['C1:contagem'], ['C2:mover'], [], 'Joao', 'joao'], 'cada João com a lista dele');
    assert.deepStrictEqual(Object.keys(readJson(arq).desfaz).sort(), ['girassol:joao', 'joao'], 'guardado pela conta (sem maiúscula), o daqui pelo nome como sempre');
    /* o João daqui não desfaz o do outro — nem o outro o dele */
    let u = e.desfazer({ quem: 'joao', id: m.lancamento.id, agora: T0 + 3 });
    assert.deepStrictEqual([u.ok, u.mudou, readJson(arq).itens['A-01-02-01'].C2.qtd], [false, true, 1]);
    u = e.desfazer({ quem: 'joao', conta: GJ, id: a.lancamento.id, agora: T0 + 3 });
    assert.deepStrictEqual([u.ok, readJson(arq).itens['A-01-01-01'].C1.qtd], [false, 2]);
    /* cada um desfaz o seu */
    u = e.desfazer({ quem: 'joao', conta: GJ, id: m.lancamento.id, agora: T0 + 4 });
    assert.deepStrictEqual([u.ok, u.lancamento.quem, readJson(arq).itens['A-01-01-02'].C2.qtd, readJson(arq).itens['A-01-02-01']], [true, 'joao', 3, undefined]);
    u = e.desfazer({ quem: 'joao', id: a.lancamento.id, agora: T0 + 5 });
    assert.deepStrictEqual([u.ok, readJson(arq).itens['A-01-01-01']], [true, undefined]);
    /* conta torta (texto, número, sem nome): vale o nome (como sem ela); sem a empresa, o nome */
    e.definir({ endereco: 'A-01-01-01', sku: 'C3', qtd: 1, quem: 'maria', conta: 'good:maria', agora: T0 + 6 });
    e.definir({ endereco: 'A-01-01-01', sku: 'C4', qtd: 1, quem: 'maria', conta: 7, agora: T0 + 7 });
    e.definir({ endereco: 'A-01-01-01', sku: 'C5', qtd: 1, quem: 'maria', conta: { empresa: 'good', nome: '  ' }, agora: T0 + 8 });
    e.definir({ endereco: 'A-01-01-01', sku: 'C6', qtd: 1, quem: 'outro', conta: { nome: 'maria' }, agora: T0 + 9 });
    assert.deepStrictEqual(lista('maria'), ['C6:contagem', 'C5:contagem', 'C4:contagem', 'C3:contagem']);
    /* Codex #1136: dois nomes compridos que só mudam depois do 51º caractere continuam duas pessoas com o prefixo — o nome
       guarda os 60 de sempre, o prefixo fica à parte */
    const n1 = 'x'.repeat(55) + 'a', n2 = 'x'.repeat(55) + 'b';
    const l1 = e.definir({ endereco: 'A-01-02-02', sku: 'C7', qtd: 1, quem: n1, conta: { empresa: 'girassol', nome: n1 }, agora: T0 + 10 });
    e.definir({ endereco: 'A-01-02-02', sku: 'C8', qtd: 1, quem: n2, conta: { empresa: 'girassol', nome: n2 }, agora: T0 + 11 });
    assert.deepStrictEqual([lista({ empresa: 'girassol', nome: n1 }), lista({ empresa: 'girassol', nome: n2 })], [['C7:contagem'], ['C8:contagem']]);
    u = e.desfazer({ quem: n2, conta: { empresa: 'girassol', nome: n2 }, id: l1.lancamento.id, agora: T0 + 12 });
    assert.deepStrictEqual([u.ok, readJson(arq).itens['A-01-02-02'].C7.qtd], [false, 1], 'um não desfaz o do outro'); }

  /* a linha do histórico NÃO gravou: o lançamento vale (e o desfazer também), e a resposta avisa */
  { const arq = path.join(tmp, 's', 'est.json'), e = GE.criar({ arquivo: arq, historico: path.join(tmp, 's') });   /* uma pasta no lugar do arquivo */
    const a = e.definir({ endereco: 'A-01-01-01', sku: 'q1', qtd: 2, quem: 'joao', agora: T0 });
    assert.deepStrictEqual([a.ok, a.lancamento.sem_historico, readJson(arq).itens['A-01-01-01'].Q1.qtd], [true, true, 2]);
    const m = e.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'q1', qtd: 1, quem: 'joao', agora: T0 + 1 });
    const u = e.desfazer({ quem: 'joao', id: m.lancamento.id, agora: T0 + 2 });
    assert.deepStrictEqual([m.lancamento.sem_historico, u.ok, u.lancamento.sem_historico, e.historico()], [true, true, true, { ok: false, erro: 'não consegui ler o histórico do galpão' }]);
    /* gravou: sem o aviso */
    const bom = GE.criar({ arquivo: path.join(tmp, 's2', 'est.json') });
    assert.strictEqual('sem_historico' in bom.definir({ endereco: 'A-01-01-01', sku: 'q1', qtd: 2, quem: 'joao' }).lancamento, false);
  }

  /* o registro curto de ANTES do histórico (o `mov` de dentro da contagem) aparece atrás de tudo, marcado "antigo": a
     contagem com o antes e o depois; o mover só com as posições (os números das duas não eram guardados). O nome do
     produto (e o SKU como o Bling escreve) vêm do que está contado HOJE — o registro curto só tinha o SKU em maiúsculas */
  { const arq = path.join(tmp, 'v', 'est.json');
    grava(arq, { itens: { 'A-01-01-01': { ABC: { sku: 'abc', qtd: 3 } }, 'A-01-02-01': { DUP: { sku: 'dup', qtd: 1 } }, 'B-02-01-01': { ABC: { sku: 'abc', qtd: 1, nome: 'Lixa' }, DUP: { sku: 'dup', qtd: 2, nome: 'Duplo' } } },
      zerados: { ZER: { sku: 'Zer', nome: 'Zerado', em: 'A-01-01-01' } },
      mov: [{ tipo: 'contagem', endereco: 'A-01-01-01', sku: 'ABC', de: 0, para: 5, quem: 'joao', quando: iso(T0) }, { tipo: 'mover', de: 'A-01-01-01', para: 'B-02-01-01', sku: 'ABC', qtd: 2, quem: 'ana', quando: iso(T0 + 1000) }, { tipo: 'velho' }, null,
        { tipo: 'contagem', endereco: 'A-01-01-01', sku: 'ZER', de: 2, para: 0, quem: 'ana', quando: iso(T0 + 1100) }, { tipo: 'contagem', endereco: 'C-01-01-01', sku: 'SUMIU', de: 0, para: 1, quem: 'joao', quando: iso(T0 + 1200) },
        { tipo: 'contagem', endereco: 'A-01-02-01', sku: 'DUP', de: 0, para: 1, quem: 'joao', quando: iso(T0 + 1300) }] });
    const v = GE.criar({ arquivo: arq });
    v.definir({ endereco: 'A-01-01-01', sku: 'abc', qtd: 4, quem: 'bia', agora: T0 + 2000 });
    const r = v.historico();
    assert.deepStrictEqual(r.linhas.map((l) => Object.assign({}, l, { id: l.antigo ? l.id : 'novo' })), [
      { id: 'novo', tipo: 'contagem', quando: iso(T0 + 2000), quem: 'bia', sku: 'abc', nome: 'Lixa', celulas: [{ endereco: 'A-01-01-01', antes: 3, depois: 4 }] },
      /* (o nome está só na 2ª posição do produto: vale o de qualquer uma) */
      { id: 'antigo-6', tipo: 'contagem', quando: iso(T0 + 1300), quem: 'joao', sku: 'dup', nome: 'Duplo', antigo: true, celulas: [{ endereco: 'A-01-02-01', antes: 0, depois: 1 }] },
      /* (o produto não está mais em lugar nenhum: fica como o registro curto guardou) */
      { id: 'antigo-5', tipo: 'contagem', quando: iso(T0 + 1200), quem: 'joao', sku: 'SUMIU', nome: null, antigo: true, celulas: [{ endereco: 'C-01-01-01', antes: 0, depois: 1 }] },
      { id: 'antigo-4', tipo: 'contagem', quando: iso(T0 + 1100), quem: 'ana', sku: 'Zer', nome: 'Zerado', antigo: true, celulas: [{ endereco: 'A-01-01-01', antes: 2, depois: 0 }] },
      { id: 'antigo-1', tipo: 'mover', quando: iso(T0 + 1000), quem: 'ana', sku: 'abc', nome: 'Lixa', qtd: 2, antigo: true, celulas: [{ endereco: 'A-01-01-01', antes: null, depois: null }, { endereco: 'B-02-01-01', antes: null, depois: null }] },
      { id: 'antigo-0', tipo: 'contagem', quando: iso(T0), quem: 'joao', sku: 'abc', nome: 'Lixa', antigo: true, celulas: [{ endereco: 'A-01-01-01', antes: 0, depois: 5 }] }]);
    assert.deepStrictEqual([v.historico({ filtro: 'ana mover' }).linhas.map((l) => l.id), v.historico({ filtro: 'lixa joao' }).linhas.map((l) => l.id), v.historico({ filtro: 'zerado' }).linhas.map((l) => l.id), v.historico({ limite: 1, pular: 1 }).mais, readJson(arq).mov.length],
      [['antigo-1'], ['antigo-0'], ['antigo-4'], true, 7], 'o filtro (pelo nome também) e a página valem pras antigas; o registro curto fica como estava');
  }

  /* ═══ C — as rotas ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  function mundo(pasta) {
    const cache = path.join(tmp, 'rotas', pasta), relogio = { t: T0 }, locBling = [];
    const ctx = {
      prefixo: '/' + pasta, marca: require(path.join(raiz, pasta, 'painel-marca.js')), readJson: (f, dflt) => { try { return readJson(f); } catch (e) { return dflt; } }, CACHE_DIR: cache,
      MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
      readBody: async (req) => { if (req.corpo === 'quebrado') throw new Error('json'); return req.corpo; },
      validarSessao: (c) => (c ? { nome: c } : null),   /* o cookie é o nome de quem está logado */
      json: (res, st, obj) => { res.st = st; res.o = obj; },
      agora: () => relogio.t, sleep: async () => {}, PAUSA_MS: 0, sitAguardando: null,
      ehKitNoBling: async () => ({ kit: false, sabido: true }),
      blingGet: async () => ({ ok: false, status: 404 }), produtoDetalhe: async () => null,
      salvarLocalizacao: async (sku, loc) => { locBling.push([sku, loc]); return { ok: true, sku, localizacao: loc }; },
      blingEsperaMs: 300, blingPrazoMs: 2000,
    };
    const h = R.criar(ctx);
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(bb) { this.corpo = bb; } };
      const tratou = await h({ headers: { cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return Object.assign(res, { tratou });
    };
    return { chama, relogio, locBling, cache };
  }
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline']) {
    const M = mundo(pasta), P = '/' + pasta;
    /* sem sessão: nada */
    for (const [mt, c] of [['GET', '/localizacao-historico'], ['GET', '/localizacao-desfazer'], ['POST', '/localizacao-desfazer']]) {
      const x = await M.chama(mt, P + c, '', { id: 'x' });
      assert.deepStrictEqual([x.tratou, x.st, x.o], [true, 401, { ok: false, erro: 'precisa estar logado' }], pasta + ' ' + mt + ' ' + c);
    }
    let x = await M.chama('GET', P + '/localizacao-desfazer', 'joao');
    assert.deepStrictEqual([x.st, x.o], [200, { ok: true, ultimo: null, lista: [] }]);
    x = await M.chama('GET', P + '/localizacao-historico', 'joao');
    assert.deepStrictEqual([x.st, x.o], [200, { ok: true, linhas: [], mais: false }]);
    x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: 'x' });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.nada], [409, false, true], 'nada pra desfazer = 409');
    /* o Diego conta 5; o João conta 7 (quem lançou vem da SESSÃO); a resposta de cada lançamento leva o `lancamento` */
    x = await M.chama('POST', P + '/localizacao-definir', 'diego', { codigo: 'A-01-01-01', sku: 'PM1', qtd: 5, produto: { nome: 'Perna Mecânica' }, quem: 'outro' });
    assert.deepStrictEqual([x.st, x.o.lancamento.quem, x.o.lancamento.celulas], [200, 'diego', [{ endereco: 'A-01-01-01', antes: 0, depois: 5 }]]);
    M.relogio.t += 60000;
    x = await M.chama('POST', P + '/localizacao-definir', 'joao', { codigo: 'A-01-01-01', sku: 'PM1', qtd: 7 });
    const lanc = x.o.lancamento;
    assert.deepStrictEqual([x.st, Object.assign({}, lanc, { id: 0 })], [200, { id: 0, tipo: 'contagem', quando: iso(T0 + 60000), quem: 'joao', sku: 'PM1', nome: 'Perna Mecânica', celulas: [{ endereco: 'A-01-01-01', antes: 5, depois: 7 }] }]);
    /* o GET diz o último de QUEM ESTÁ LOGADO — o Diego não tem mais (o João lançou no mesmo produto), a Maria nunca teve */
    assert.deepStrictEqual([(await M.chama('GET', P + '/localizacao-desfazer', 'joao')).o, (await M.chama('GET', P + '/localizacao-desfazer', 'diego')).o, (await M.chama('GET', P + '/localizacao-desfazer', 'maria')).o],
      [{ ok: true, ultimo: lanc, lista: [lanc] }, { ok: true, ultimo: null, lista: [] }, { ok: true, ultimo: null, lista: [] }]);
    /* ninguém desfaz o do outro, nem mandando o id; o id errado, o corpo estragado e a trava do admin recusam sem mexer */
    x = await M.chama('POST', P + '/localizacao-desfazer', 'maria', { id: lanc.id, quem: 'joao' });
    assert.deepStrictEqual([x.st, x.o.nada], [409, true], 'a Maria com o id do João (e dizendo no corpo que é o João: quem é vem da SESSÃO)');
    x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: 'outro' });
    assert.deepStrictEqual([x.st, x.o.mudou], [409, true]);
    x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', 'quebrado');
    assert.deepStrictEqual([x.st, x.o], [400, { ok: false, erro: 'corpo inválido' }]);
    x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', null);
    assert.deepStrictEqual([x.st, x.o.mudou], [409, true], 'sem corpo = sem o id');
    { const outro = GE.criar({ arquivo: path.join(M.cache, 'galpao-estoque.json') });   /* a aprovação do admin, noutra peça, travando o mesmo arquivo */
      outro.travar('PM1');
      x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: lanc.id });
      assert.deepStrictEqual([x.st, x.o.travado], [409, true]);
      outro.soltar('PM1'); }
    assert.strictEqual((await M.chama('GET', P + '/localizacao-ver?codigo=A-01-01-01', 'joao')).o.itens[0].qtd, 7, 'as recusas não desfizeram');
    /* DESFAZ: 200, o que voltou, a linha — e a localização do produto sobe pro Bling de novo, como ficou */
    M.relogio.t += 60000; const nBling = M.locBling.length;
    x = await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: lanc.id });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.desfeito, x.o.sku, x.o.locais.map((l) => [l.endereco, l.qtd, l.contado_por]), Object.assign({}, x.o.lancamento, { id: 0 }), x.o.bling.ok],
      [200, true, lanc, 'PM1', [['A-01-01-01', 5, 'diego']], { id: 0, tipo: 'desfazer', quando: iso(T0 + 120000), quem: 'joao', sku: 'PM1', nome: 'Perna Mecânica', celulas: [{ endereco: 'A-01-01-01', antes: 7, depois: 5 }] }, true]);
    assert.deepStrictEqual([M.locBling.length, M.locBling[M.locBling.length - 1][0]], [nBling + 1, 'PM1'], 'subiu a localização do produto de novo');
    { const v = (await M.chama('GET', P + '/localizacao-ver?codigo=A-01-01-01', 'joao')).o.itens[0];
      assert.deepStrictEqual([v.qtd, v.contado_por, v.contado_em], [5, 'diego', iso(T0)], 'a contagem do Diego de volta'); }
    assert.deepStrictEqual([(await M.chama('GET', P + '/localizacao-desfazer', 'joao')).o, (await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: lanc.id })).st], [{ ok: true, ultimo: null, lista: [] }, 409]);
    /* o mover pela rota também leva o lançamento, e desfaz */
    x = await M.chama('POST', P + '/localizacao-mover', 'ana', { de: 'A-01-01-01', para: 'A-01-02-02', sku: 'PM1', qtd: 2 });
    assert.deepStrictEqual([x.st, x.o.lancamento.tipo, x.o.lancamento.quem, x.o.lancamento.qtd, x.o.lancamento.celulas], [200, 'mover', 'ana', 2, [{ endereco: 'A-01-01-01', antes: 5, depois: 3 }, { endereco: 'A-01-02-02', antes: 0, depois: 2 }]]);
    x = await M.chama('POST', P + '/localizacao-desfazer', 'ana', { id: x.o.lancamento.id });
    assert.deepStrictEqual([x.st, x.o.locais.map((l) => [l.endereco, l.qtd])], [200, [['A-01-01-01', 5]]]);
    /* o HISTÓRICO: a mais nova primeiro — quem, quando, o que fez, o produto, a posição, o que tinha e quanto ficou */
    x = await M.chama('GET', P + '/localizacao-historico', 'maria');
    assert.deepStrictEqual([x.st, x.o.ok, x.o.mais, x.o.linhas.map((l) => [l.tipo, l.quem, l.sku, l.nome, l.quando, l.celulas.map((c) => c.endereco + ' ' + c.antes + '→' + c.depois).join(' | '), l.desfez ? l.desfez.tipo : ''])], [200, true, false, [
      ['desfazer', 'ana', 'PM1', 'Perna Mecânica', iso(T0 + 120000), 'A-01-01-01 3→5 | A-01-02-02 2→0', 'mover'],
      ['mover', 'ana', 'PM1', 'Perna Mecânica', iso(T0 + 120000), 'A-01-01-01 5→3 | A-01-02-02 0→2', ''],
      ['desfazer', 'joao', 'PM1', 'Perna Mecânica', iso(T0 + 120000), 'A-01-01-01 7→5', 'contagem'],
      ['contagem', 'joao', 'PM1', 'Perna Mecânica', iso(T0 + 60000), 'A-01-01-01 5→7', ''],
      ['contagem', 'diego', 'PM1', 'Perna Mecânica', iso(T0), 'A-01-01-01 0→5', '']]]);
    /* o filtro (?q=) e a página (?limite= &pular=) */
    x = await M.chama('GET', P + '/localizacao-historico?q=' + encodeURIComponent('joão desfez'), 'maria');
    assert.deepStrictEqual(x.o.linhas.map((l) => [l.tipo, l.quem]), [['desfazer', 'joao']]);
    x = await M.chama('GET', P + '/localizacao-historico?q=a-01-02-02', 'maria'); assert.strictEqual(x.o.linhas.length, 2);
    x = await M.chama('GET', P + '/localizacao-historico?limite=2&pular=1', 'maria');
    assert.deepStrictEqual([x.o.linhas.map((l) => l.tipo), x.o.mais], [['mover', 'desfazer'], true]);
    x = await M.chama('GET', P + '/localizacao-historico?limite=2&pular=3', 'maria');
    assert.deepStrictEqual([x.o.linhas.map((l) => l.quem), x.o.mais], [['joao', 'diego'], false]);
    /* a contagem ilegível: 500 nas três, e nada é apagado */
    { const arq = path.join(M.cache, 'galpao-estoque.json'), bom = fs.readFileSync(arq, 'utf8');
      fs.writeFileSync(arq, '{quebrado');
      assert.deepStrictEqual([(await M.chama('GET', P + '/localizacao-historico', 'joao')).st, (await M.chama('GET', P + '/localizacao-desfazer', 'joao')).st, (await M.chama('POST', P + '/localizacao-desfazer', 'joao', { id: 'x' })).st], [500, 500, 500]);
      assert.strictEqual(fs.readFileSync(arq, 'utf8'), '{quebrado');
      fs.writeFileSync(arq, bom); }
    /* cada empresa na pasta DELA: o histórico é o arquivo ao lado da contagem da empresa */
    assert.ok(fs.existsSync(path.join(M.cache, 'galpao-estoque-historico.jsonl')) && fs.readFileSync(path.join(M.cache, 'galpao-estoque-historico.jsonl'), 'utf8').split('\n').filter(Boolean).length === 5, pasta + ': o arquivo do histórico');
    /* fora do prefixo não é desta peça */
    assert.strictEqual((await M.chama('GET', '/outra/localizacao-historico', 'joao')).tratou, false);
  }

  _fim = true;
  console.log('ok — desfazer e histórico do galpão: o arquivo do histórico (acrescenta, lê do fim, filtra, pagina, diz quando não lê); a contagem devolve o lançamento, grava a linha e DESFAZ exatamente o que o último lançamento da pessoa mexeu (contagem, deletar, mover), com o que encerra; as rotas com sessão, por pessoa, por empresa');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
