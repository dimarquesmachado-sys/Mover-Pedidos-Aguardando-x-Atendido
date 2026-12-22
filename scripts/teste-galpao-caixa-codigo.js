'use strict';
/* scripts/teste-galpao-caixa-codigo.js — 📦 A CAIXA COM CÓDIGO (10/12/2026 — WMS v144, a 2ª parte do LPN; docs/NORTE-WMS.md). O
   dono, com um SKU em 4 caixas master de tamanhos diferentes: "deixa eu cadastrar um cód interno nosso de caixa master … e ele vai
   lançando as medidas, o código da caixa master e a qtdade no sistema"; e "esse LPN tem q funcionar só pra qdo tiver caixas master
   diferente" (as iguais seguem como sempre). Prova, com as peças de produção:
   A. lib/galpao-estoque: a caixa nasce com o produto, as peças e a medida e entra na posição (a contagem dela, pelas caixas); a
      posição com caixa com código fica só com as caixas com código daquele produto (contar com peças, mover parte, guardar a
      entrada e juntar com o sem código: recusado, com o porquê); a caixa muda de posição (o ➡️ dela), é corrigida, sai; o ↩️
      Desfazer volta a posição E o conteúdo da caixa; a separação sai pela caixa (v146: sem ela, recusada);
   B. lib/galpao-lpn: a caixa é da 1ª empresa que guarda (reivindicar);
   C. a rota (rotas-galpao-local), com as duas empresas do galpão: a leitura vai pra dona; o em branco, o kit, a medida, a posse
      (alguém na posição), a área de defeito, a posição fora da planta, a outra empresa; a foto do Bling e a localização;
   D. a tela (lib/checkout/painel/caixa-codigo.html), com um documento de mentira: a caixa em branco (o produto — com o EAN do
      Bling —, as peças, a medida, a posição), a conhecida (mudar de lugar, a mesma posição de antes, corrigir, tirar), as perguntas
      (o sem código, o acima do Bling, a posição com outra pessoa) e a resposta velha;
   E. o 📍 Mapeamento: bipar CXM- no campo de cima abre a tela da caixa. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-caixa-cod-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const LPN = require('../lib/galpao-lpn');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const tela = require('../lib/checkout/painel/caixa-codigo');
const INV = require('../lib/checkout/painel/inventario-galpao');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 40, a: 30, p: 20 }, M2 = { l: 50, a: 35, p: 25 };

(async () => {
  /* ═══ A — lib/galpao-estoque ═══ */
  { let t = Date.UTC(2026, 11, 10, 14, 0, 0);
    const agora = () => (t += 1000);
    const arq = path.join(tmp, 'a-estoque.json');
    const e = GE.criar({ arquivo: arq });
    const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 400)); return r; };
    const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku.toUpperCase() === sku.toUpperCase()) || null;
    const gc = (o) => e.guardarCaixa(Object.assign({ quem: 'ana', agora: agora() }, o));
    const nada = (f, msg) => { const antes = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null; const r = f(); assert.strictEqual(fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null, antes, msg + ': gravou'); return r; };

    /* o que não é caixa, a posição que falta e o conteúdo torto: nada muda */
    for (const c of ['', 'CXM-12', 'CXM-0000001', 'LOC-A010101', null]) assert.deepStrictEqual(nada(() => gc({ caixa: c, endereco: 'A-01-01-01' }), String(c)), { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' });
    assert.deepStrictEqual(gc({ caixa: 'CXM-000001' }), { ok: false, erro: 'falta a posição' });
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: '' }), 'em branco'), { ok: false, em_branco: true, erro: 'CXM-000001 está em branco — diga o produto, as peças e a medida dela' });
    for (const [c, re] of [[{ pecas: 10, medida: M1 }, /^falta o SKU/], [{ sku: 'P1', pecas: 1, medida: M1 }, /^peças na caixa inválida \(número inteiro de 2 a 9999\)$/], [{ sku: 'P1', pecas: '10000', medida: M1 }, /^peças na caixa inválida/],
      [{ sku: 'P1', pecas: 2.5, medida: M1 }, /^peças na caixa inválida/], [{ sku: 'P1', pecas: 10 }, /^a medida da caixa: largura × altura × profundidade, em cm/], [{ sku: 'P1', pecas: 10, medida: { l: 40, a: 30 } }, /^a medida da caixa/]]) {
      const r = nada(() => gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', conteudo: c }), JSON.stringify(c));
      assert.ok(r.ok === false && re.test(r.erro), JSON.stringify(c) + ' → ' + JSON.stringify(r));
    }
    assert.strictEqual(gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', conteudo: { sku: 'P1', pecas: 10 } }).falta_medida, true, 'a medida que falta diz');

    /* a caixa NASCE: o produto, as peças, a medida — e entra na posição (a contagem dela, pelas caixas) */
    let r = ok(gc({ caixa: 'cxm-000001', endereco: 'A-01-01-01', de: '', conteudo: { sku: 'P1', pecas: '12', medida: { l: '40', a: 30, p: '20,0' } }, produto: { nome: 'Banqueta azul', ean: '7890001' } }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.item.master, 'por_caixa' in r.item, 'medida' in r.item, r.de], [12, ['CXM-000001'], true, false, false, 0], 'a posição: as peças da caixa, Sim, sem "peças por caixa" (cada uma tem as suas)');
    assert.deepStrictEqual(r.caixa, { codigo: 'CXM-000001', sku: 'P1', chave: 'P1', pecas: 12, medida: M1, em: r.caixa.em, quem: 'ana', endereco: 'A-01-01-01', nome: 'Banqueta azul', ean: '7890001', img: null, id: null, junto: [], na_posicao: 12 });
    assert.deepStrictEqual([r.lancamento.tipo, r.lancamento.cxm, r.lancamento.celulas], ['contagem', 'CXM-000001', [{ endereco: 'A-01-01-01', antes: 0, depois: 12 }]], 'a contagem no 🕘 Histórico, com a caixa');
    assert.ok(r.referencia && r.referencia.id, 'a contagem leva a referência (a foto do Bling)');
    /* a 2ª caixa (de outro tamanho) na MESMA posição: soma */
    r = ok(gc({ caixa: 'CXM-000002', endereco: 'A-01-01-01', de: '', conteudo: { sku: 'p1', pecas: 20, medida: M2 } }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.caixa.sku, r.caixa.junto, r.caixa.na_posicao, r.de], [32, ['CXM-000001', 'CXM-000002'], 'P1', ['CXM-000001'], 32, 12], 'o SKU como já está escrito; a posição soma as duas');
    assert.deepStrictEqual(e.ondeEsta('P1').locais.map((l) => [l.endereco, l.qtd, l.master, l.lpn]), [['A-01-01-01', 32, true, ['CXM-000001', 'CXM-000002']]], 'onde está o produto: as caixas com código da posição');
    /* já está ali, igual: nada muda (nem o arquivo) */
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: 'A-01-01-01' }), 'já estava').ja_estava, true);
    assert.strictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: 'A-01-01-01', conteudo: { sku: 'P1', pecas: 12, medida: M1 } }), 'o mesmo conteúdo').ja_estava, true, 'o mesmo conteúdo: nada');
    /* onde a tela viu ≠ onde está: mudou (quem chama conferiu a posse das posições que a tela viu) */
    for (const de of ['', 'B-01-01-01']) assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000001', endereco: 'B-01-01-01', de }), 'mudou'), { ok: false, mudou: true, erro: 'CXM-000001 está em A-01-01-01 — atualize a tela (alguém mexeu nela)' });

    /* misturar, não: contar com peças, mover parte, juntar com o sem código, a entrada */
    r = nada(() => e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 40, quem: 'ana', agora: agora() }), 'contar com peças');
    assert.deepStrictEqual(r, { ok: false, com_codigo: true, na_posicao: 32, erro: 'A-01-01-01 tem 2 caixa(s) com código deste produto (CXM-000001, CXM-000002) — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)' });
    assert.strictEqual(nada(() => e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 32, master: true, por_caixa: 16, medida: M1, quem: 'ana', agora: agora() }), 'nem com o Sim').com_codigo, true);
    /* (Codex #1231) o total que junta caixas de tamanhos diferentes (32 nas com código + uma de 12 = 44, que não fecha em caixas de 12): a recusa
       é a das caixas com código (a que leva ao 🔖 com as peças que já têm código), não a das caixas inteiras */
    assert.deepStrictEqual((({ com_codigo, na_posicao }) => [com_codigo, na_posicao])(nada(() => e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 44, master: true, por_caixa: 12, medida: M1, quem: 'ana', agora: agora() }), '44 em caixas de 12')), [true, 32]);
    assert.deepStrictEqual(nada(() => e.mover({ de: 'A-01-01-01', para: 'B-01-01-01', sku: 'P1', qtd: 12, quem: 'ana', agora: agora() }), 'mover parte'),
      { ok: false, erro: 'em A-01-01-01 estão as caixas com código deste produto (CXM-000001, CXM-000002) — mude cada uma de lugar no 🔖 Caixas com código, ou mova todas de uma vez' });
    assert.deepStrictEqual(nada(() => e.guardar({ endereco: 'A-01-01-01', sku: 'P1', qtd: 5, envio: 'entrada-001', nota: '77', quem: 'ana', agora: agora() }), 'a entrada'),
      { ok: false, com_codigo: true, erro: 'em A-01-01-01 estão as caixas com código deste produto (CXM-000001, CXM-000002) — guarde em outra posição' });
    ok(e.definir({ endereco: 'B-01-01-01', sku: 'P1', qtd: 7, master: false, quem: 'ana', agora: agora() }));   /* (as soltas, em outra posição) */
    assert.deepStrictEqual(nada(() => e.mover({ de: 'B-01-01-01', para: 'A-01-01-01', sku: 'P1', quem: 'ana', agora: agora() }), 'as soltas pra cá'),
      { ok: false, erro: 'em A-01-01-01 estão as caixas com código deste produto (CXM-000001, CXM-000002) — o que não tem código vai pra outra posição' });
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000002', endereco: 'B-01-01-01', de: 'A-01-01-01' }), 'a caixa pra posição das soltas'),
      { ok: false, erro: 'em B-01-01-01 tem este produto sem código — as caixas com código ficam numa posição só delas', com_codigo: true });
    assert.deepStrictEqual(nada(() => e.mover({ de: 'A-01-01-01', para: 'B-01-01-01', sku: 'P1', quem: 'ana', agora: agora() }), 'todas pra posição das soltas').ok, false);
    /* o produto de uma caixa que está numa posição não troca */
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000002', endereco: 'A-01-01-01', de: 'A-01-01-01', conteudo: { sku: 'P9', pecas: 20, medida: M2 } }), 'trocar o produto'),
      { ok: false, erro: 'CXM-000002 está em A-01-01-01 com P1 — pra trocar o produto da caixa, tire ela de lá antes (🗑️)' });
    assert.deepStrictEqual(nada(() => gc({ caixa: 'CXM-000002', endereco: 'C-01-01-01', de: 'A-01-01-01', conteudo: { sku: 'P1', pecas: 18, medida: M2 } }), 'corrigir e mudar junto'),
      { ok: false, erro: 'corrija a caixa em A-01-01-01 (onde ela está) antes de mudar ela de lugar' });

    /* o ➡️ da caixa: ela muda de posição (a referência vai junto — mover não é contar) */
    const refA = item('A-01-01-01', 'P1').ref;
    r = ok(gc({ caixa: 'CXM-000002', endereco: 'C-01-01-01', de: 'A-01-01-01' }));
    assert.deepStrictEqual([r.movida, r.de, r.para, item('A-01-01-01', 'P1').lpn, item('A-01-01-01', 'P1').qtd, item('C-01-01-01', 'P1').lpn, item('C-01-01-01', 'P1').master, item('C-01-01-01', 'P1').ref],
      [true, { endereco: 'A-01-01-01', qtd: 12 }, { endereco: 'C-01-01-01', qtd: 20 }, ['CXM-000001'], 12, ['CXM-000002'], true, refA]);
    assert.deepStrictEqual([r.lancamento.tipo, r.lancamento.qtd, r.lancamento.cxm, r.caixa.endereco, 'referencia' in r], ['mover', 20, 'CXM-000002', 'C-01-01-01', false], 'no Histórico, o mover da caixa');
    /* o ↩️ Desfazer do mover da caixa: as duas posições voltam (com as caixas de antes) */
    ok(e.desfazer({ quem: 'ana', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual([item('A-01-01-01', 'P1').lpn, item('A-01-01-01', 'P1').qtd, item('C-01-01-01', 'P1'), e.verCaixa('CXM-000002').caixa.endereco], [['CXM-000001', 'CXM-000002'], 32, null, 'A-01-01-01']);
    ok(gc({ caixa: 'CXM-000002', endereco: 'C-01-01-01', de: 'A-01-01-01' }));
    /* mover TUDO (o ➡️ de sempre, ou o nível que virou chapa): as caixas vão juntas */
    ok(e.mover({ de: 'C-01-01-01', para: 'A-01-01-01', sku: 'P1', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([item('A-01-01-01', 'P1').lpn, item('A-01-01-01', 'P1').qtd, item('C-01-01-01', 'P1')], [['CXM-000001', 'CXM-000002'], 32, null], 'o mover de tudo leva as caixas');
    ok(gc({ caixa: 'CXM-000002', endereco: 'C-01-01-01', de: 'A-01-01-01' }));
    ok(e.juntar({ de: ['C-01-01-01'], para: 'C-01-01-02', quem: 'admin', motivo: 'chapa', agora: agora() }));
    assert.deepStrictEqual([item('C-01-01-02', 'P1').lpn, e.verCaixa('CXM-000002').caixa.endereco], [['CXM-000002'], 'C-01-01-02'], 'a chapa junta as caixas também');

    /* corrigir na posição: as peças de novo = a contagem da posição de novo */
    r = ok(gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: 'A-01-01-01', conteudo: { sku: 'P1', pecas: 10, medida: { l: 41, a: 30, p: 20 } } }));
    assert.deepStrictEqual([r.item.qtd, r.de, r.caixa.pecas, r.caixa.medida, r.lancamento.tipo, r.lancamento.cxm], [10, 12, 10, { l: 41, a: 30, p: 20 }, 'contagem', 'CXM-000001']);
    /* o ↩️ Desfazer da correção: a posição E o conteúdo da caixa voltam */
    ok(e.desfazer({ quem: 'ana', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual([item('A-01-01-01', 'P1').qtd, e.verCaixa('CXM-000001').caixa.pecas, e.verCaixa('CXM-000001').caixa.medida], [12, 12, M1], 'desfez: 12 e a medida de antes');
    /* só a medida corrigida (as peças iguais): muda a caixa — e o desfazer volta */
    r = ok(gc({ caixa: 'CXM-000001', endereco: 'A-01-01-01', de: 'A-01-01-01', conteudo: { sku: 'P1', pecas: 12, medida: M2 } }));
    assert.deepStrictEqual([r.item.qtd, r.caixa.medida, e.verCaixa('CXM-000001').caixa.medida], [12, M2, M2], 'a medida nova (as peças iguais)');
    ok(e.desfazer({ quem: 'ana', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual(e.verCaixa('CXM-000001').caixa.medida, M1);

    /* a posição com o produto SEM código: só confirmando (o número de antes sai) — e o ↩️ Desfazer volta tudo (a caixa, em branco) */
    r = nada(() => gc({ caixa: 'CXM-000003', endereco: 'B-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 6, medida: M1 } }), 'sem código');
    assert.deepStrictEqual(r, { ok: false, sem_codigo: { qtd: 7, endereco: 'B-01-01-01' }, erro: 'B-01-01-01 tem 7 peça(s) deste produto contadas sem código — confirme que ali ficam só as caixas com código' });
    r = ok(gc({ caixa: 'CXM-000003', endereco: 'B-01-01-01', de: '', substituir: true, conteudo: { sku: 'P1', pecas: 6, medida: M1 } }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.item.master, r.de], [6, ['CXM-000003'], true, 7]);
    ok(e.desfazer({ quem: 'ana', id: r.lancamento.id, agora: agora() }));
    assert.deepStrictEqual([item('B-01-01-01', 'P1').qtd, item('B-01-01-01', 'P1').master, 'lpn' in item('B-01-01-01', 'P1'), e.verCaixa('CXM-000003').caixa], [7, false, false, { codigo: 'CXM-000003', em_branco: true, endereco: null }], 'desfez: as 7 sem código, e a caixa em branco');

    /* 🗑️ tirar: a contagem da posição pelas que ficaram; a última que sai deixa o "não está aqui" */
    assert.deepStrictEqual(e.tirarCaixa({ caixa: 'xx' }), { ok: false, erro: 'código de caixa inválido (é CXM- e 6 números)' });
    assert.deepStrictEqual(nada(() => e.tirarCaixa({ caixa: 'CXM-000001', de: 'B-01-01-01', quem: 'ana', agora: agora() }), 'tirar de onde não está').mudou, true);
    r = ok(e.tirarCaixa({ caixa: 'CXM-000002', de: 'C-01-01-02', quem: 'ana', agora: agora(), defeito: false }));
    assert.deepStrictEqual([r.item, r.de, r.lancamento.cxm, r.caixa.endereco, r.caixa.pecas, item('C-01-01-02', 'P1')], [null, 20, 'CXM-000002', null, 20, null], 'a última que sai: a posição fica sem o produto; a caixa continua sabida');
    assert.deepStrictEqual(e.tirarCaixa({ caixa: 'CXM-000002', de: '', quem: 'ana', agora: agora() }), { ok: true, ja_fora: true, caixa: e.verCaixa('CXM-000002').caixa });
    /* a caixa sabida, fora de posição, volta pra uma: é só guardar (sem dizer o conteúdo de novo) */
    r = ok(gc({ caixa: 'CXM-000002', endereco: 'A-01-01-01', de: '' }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn], [32, ['CXM-000001', 'CXM-000002']]);
    r = ok(e.tirarCaixa({ caixa: 'CXM-000001', de: 'A-01-01-01', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.de], [20, ['CXM-000002'], 32], 'tirar uma: a posição fica com as outras');
    /* fora de posição, o produto da caixa troca (a etiqueta foi pra outra caixa) */
    r = ok(gc({ caixa: 'CXM-000001', endereco: 'D-01-01-01', de: '', conteudo: { sku: 'P2', pecas: 4, medida: M2 } }));
    assert.deepStrictEqual([r.item.sku, r.item.qtd, r.caixa.sku, r.caixa.nome], ['P2', 4, 'P2', null], 'o produto novo (o nome do P1 não vem junto)');

    /* contar 0 na posição das caixas (não tem mais nada dele ali): vale — as caixas ficam fora de posição */
    ok(e.definir({ endereco: 'D-01-01-01', sku: 'P2', qtd: 0, quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([item('D-01-01-01', 'P2'), e.verCaixa('CXM-000001').caixa.endereco, e.verCaixa('CXM-000001').caixa.pecas], [null, null, 4]);
    /* (v146) a SEPARAÇÃO numa posição de caixas sai PELA CAIXA (a peça não diz de qual caixa saiu — a separação de antes esquecia
       onde elas estavam): sem a caixa, recusada; com ela, inteira — a etiqueta não vale mais (teste-galpao-separar-caixa) */
    ok(gc({ caixa: 'CXM-000003', endereco: 'A-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 6, medida: M1 } }));
    assert.strictEqual(nada(() => e.separar({ endereco: 'A-01-01-01', sku: 'P1', qtd: 2, quem: 'lu', agora: agora(), lista: 'L1' }), 'sem a caixa').com_codigo, true);
    r = ok(e.separar({ endereco: 'A-01-01-01', sku: 'P1', qtd: 6, caixa: 'CXM-000003', quem: 'lu', agora: agora(), lista: 'L1' }));
    assert.deepStrictEqual([r.item.qtd, r.item.lpn, r.separado, e.verCaixa('CXM-000003').caixa.endereco, !!e.verCaixa('CXM-000003').caixa.saiu], [20, ['CXM-000002'], 6, null, true], 'a separação da caixa inteira');
    /* o produto travado pela aprovação; a contagem ilegível */
    ok(gc({ caixa: 'CXM-000002', endereco: 'F-01-01-01', de: 'A-01-01-01' }));
    assert.ok(e.travar('P1'));
    assert.strictEqual(nada(() => gc({ caixa: 'CXM-000006', endereco: 'E-01-01-01', de: '', conteudo: { sku: 'P1', pecas: 6, medida: M1 } }), 'travado').travado, true, 'guardar a caixa do produto travado');
    assert.strictEqual(nada(() => gc({ caixa: 'CXM-000002', endereco: 'E-01-01-01', de: 'F-01-01-01' }), 'travado').travado, true, 'mudar de lugar a caixa do produto travado');
    assert.strictEqual(nada(() => e.tirarCaixa({ caixa: 'CXM-000002', de: 'F-01-01-01', quem: 'ana', agora: agora() }), 'travado').travado, true, 'tirar a caixa do produto travado');
    ok(gc({ caixa: 'CXM-000004', endereco: 'E-01-01-01', de: '', conteudo: { sku: 'P5', pecas: 3, medida: M1 } }));   /* (outro produto: segue) */
    ok(e.tirarCaixa({ caixa: 'CXM-000004', de: 'E-01-01-01', quem: 'ana', agora: agora() }));   /* (a trava é do produto, não da caixa) */
    assert.strictEqual(nada(() => e.tirarCaixa({ caixa: 'CXM-000003', de: '', quem: 'ana', agora: agora() }), 'tirar a travada').ok, true, 'fora de posição: nada a tirar (ja_fora)');
    e.soltar('P1');
    ok(e.tirarCaixa({ caixa: 'CXM-000002', de: 'F-01-01-01', quem: 'ana', agora: agora() }));
    { const sAntes = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '{quebrado');
      assert.deepStrictEqual([e.guardarCaixa({ caixa: 'CXM-000002', endereco: 'A-01-01-01' }).erro, e.tirarCaixa({ caixa: 'CXM-000002' }).erro, e.verCaixa('CXM-000002').ok],
        ['não consegui ler a contagem do galpão — nada foi gravado', 'não consegui ler a contagem do galpão — nada foi gravado', false]);
      fs.writeFileSync(arq, sAntes); }
    /* o arquivo de antes da caixa com código (sem `lpn`): lê e grava como sempre */
    { const arqV = path.join(tmp, 'a-velho.json'); fs.writeFileSync(arqV, JSON.stringify({ itens: { 'A-01-01-01': { X1: { sku: 'X1', qtd: 3 } } }, mov: [] }));
      const ev = GE.criar({ arquivo: arqV });
      assert.deepStrictEqual(ev.verCaixa('CXM-000009'), { ok: true, caixa: { codigo: 'CXM-000009', em_branco: true, endereco: null } });
      ok(ev.guardarCaixa({ caixa: 'CXM-000009', endereco: 'B-01-01-01', conteudo: { sku: 'X1', pecas: 5, medida: M1 }, quem: 'ana', agora: agora() })); }
    /* (Codex #1220) a caixa que troca de produto: o ↩️ Desfazer guardado do produto de antes não vale mais (poria a caixa de volta
       numa posição dele, com o conteúdo do outro produto) */
    { ok(gc({ caixa: 'CXM-000005', endereco: 'G-01-01-01', de: '', conteudo: { sku: 'P8', pecas: 4, medida: M1 } }));
      const tira = ok(e.tirarCaixa({ caixa: 'CXM-000005', de: 'G-01-01-01', quem: 'ana', agora: agora() }));
      assert.ok(e.desfaziveisDe('ana').lista.some((x) => x.id === tira.lancamento.id), 'o tirar dá pra desfazer');
      ok(gc({ caixa: 'CXM-000005', endereco: 'G-01-01-02', de: '', conteudo: { sku: 'P9', pecas: 4, medida: M1 } }));
      const r2 = e.desfazer({ quem: 'ana', id: tira.lancamento.id, agora: agora() });
      assert.deepStrictEqual([r2.ok, item('G-01-01-01', 'P8'), e.verCaixa('CXM-000005').caixa.endereco], [false, null, 'G-01-01-02'], 'o desfazer do P8 não volta a caixa (agora do P9): ' + JSON.stringify(r2)); }
    /* o Histórico mostra a caixa */
    const h = INV.historicoHtml([{ id: '1', tipo: 'mover', quando: '2026-12-10T14:00:00Z', quem: 'ana', sku: 'P1', nome: 'Banqueta', qtd: 20, cxm: 'CXM-000002', celulas: [{ endereco: 'A-01-01-01', antes: 32, depois: 12 }, { endereco: 'C-01-01-01', antes: 0, depois: 20 }] }], {});
    assert.ok(h.includes('20 un. · 📦 CXM-000002'), 'o Histórico com a caixa: ' + h.slice(0, 300));
  }

  /* ═══ B — lib/galpao-lpn: a caixa é da 1ª empresa que guarda ═══ */
  assert.strictEqual(LPN.gerar({ quantas: 20, quem: 'diego' }).codigos.length, 20);
  assert.deepStrictEqual(LPN.buscar('CXM-000005').caixa, { numero: 5, codigo: 'CXM-000005', dono: null });
  assert.deepStrictEqual([LPN.reivindicar({ txt: 'CXM-000005', empresa: 'girassol' }), LPN.reivindicar({ txt: 'cxm-000005', empresa: 'girassol' }), LPN.reivindicar({ txt: 'CXM-000005', empresa: 'good' })],
    [{ ok: true, dono: 'girassol' }, { ok: true, dono: 'girassol' }, { ok: false, dono: 'girassol', erro: 'CXM-000005 é de outra empresa do galpão' }]);
  assert.deepStrictEqual([LPN.reivindicar({ txt: 'CXM-000099', empresa: 'good' }).erro, LPN.reivindicar({ txt: 'X', empresa: 'good' }).ok, LPN.reivindicar({ txt: 'CXM-000006' }).erro],
    ['CXM-000099 ainda não foi gerada', false, 'falta a empresa']);
  assert.deepStrictEqual([LPN.buscar('CXM-000005').caixa.dono, LPN.buscar('CXM-000006').caixa.dono, LPN.listar().ultimo], ['girassol', null, 20], 'o dono fica no cadastro (e a numeração segue)');

  /* ═══ C — a rota, as duas empresas do galpão ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'Z', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-10T15:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const fora = new Set(), locBling = [], kits = new Set(['KIT1']), perguntasKit = [];
  const empresa = (id, extra) => {
    const dir = path.join(tmp, id);
    const ctx = Object.assign({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id.toUpperCase(), PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async (sku) => { perguntasKit.push(sku); if (sku === 'G9') fora.add('A-01-01-02');   /* (o G9: o admin liga a chapa enquanto o Bling responde) */
        return kits.has(String(sku).toUpperCase()) ? { kit: true, componentes: [{ sku: 'C1' }, { sku: 'C2' }] } : { kit: false, sabido: true }; },
      salvarLocalizacao: async (sku, loc) => { locBling.push([id, sku, loc]); return { ok: true, sku, localizacao: loc }; },
      blingGet: async () => ({ ok: false, status: 404 }), blingEsperaMs: 300, refEsperaMs: 300,
      agora: () => (relogio += 1000), empresaId: id, empresaNome: id.toUpperCase(), vizinha: () => V.de(id),
      ehDefeito: (end) => /^Z-/.test(end), erroDaPlanta: () => null, posicaoNaPlanta: (c) => (fora.has(c) ? { existe: false, erro: c + ' não existe mais na planta', certo: 'A-01-02-02' } : { existe: true }),
      souAdmin: (n) => n === 'chefe',
    }, extra || {});
    const h = R.criar(ctx);
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      const tratou = await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'joao') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return Object.assign(res, { tratou });
    };
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    return { h, pedir, est, dir };
  };
  V._limpar();
  const gira = empresa('girassol', { lerIndiceEan: () => ({ 'sku:G1': { sku: 'G1', img: 'https://img/g1.jpg' } }) }), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const est = (emp) => { const f = path.join(emp.dir, 'galpao-estoque.json'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const ve = async (emp, c, quem) => (await emp.pedir('GET', '/localizacao-caixa?c=' + encodeURIComponent(c), undefined, quem));

  let r = await ve(gira, 'XYZ');
  assert.deepStrictEqual([r.st, r.corpo], [400, { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' }]);
  r = await ve(gira, 'CXM-000500');
  assert.deepStrictEqual([r.st, r.corpo], [404, { ok: false, nao_gerada: true, erro: 'CXM-000500 ainda não foi gerada' }]);
  r = await ve(gira, 'cxm-000010');
  assert.deepStrictEqual([r.st, r.corpo], [200, { ok: true, caixa: { codigo: 'CXM-000010', em_branco: true, endereco: null } }], 'em branco');
  r = await ve(gira, 'CXM-000010', '');
  assert.deepStrictEqual([r.st, r.corpo], [401, { ok: false, erro: 'precisa estar logado' }]);
  /* guardar em branco sem dizer o conteúdo: 400, e a caixa continua livre (de nenhuma empresa) */
  const g1 = (corpo, quem, emp) => (emp || gira).pedir('POST', '/localizacao-caixa-guardar', corpo, quem);
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-01', de: '' });
  assert.deepStrictEqual([r.st, r.corpo.em_branco, LPN.buscar('CXM-000010').caixa.dono], [400, true, null], JSON.stringify(r.corpo));
  for (const [corpo, st, re] of [
    [{ c: 'CXM-000010', codigo: 'A-01-01-01', conteudo: { sku: 'G1', pecas: 10 } }, 400, /^falta a medida da caixa/],
    [{ c: 'CXM-000010', codigo: 'A-01-01-01', conteudo: { sku: 'KIT1', pecas: 10, medida: M1 } }, 400, /^KIT1 é kit — o estoque é dos componentes: conte C1, C2$/],
    [{ c: 'CXM-000010', codigo: 'A-09-09-09', conteudo: { sku: 'G1', pecas: 10, medida: M1 } }, 400, /não está cadastrado/],
    [{ c: 'CXM-000010', codigo: 'A-01-01-01', de: 'B-77-01-01', conteudo: { sku: 'G1', pecas: 10, medida: M1 } }, 400, /inválid|não está cadastrado/],
    [{ c: 'CXM-000010', codigo: 'A-01-01-01', conteudo: { sku: 'G1', pecas: 1, medida: M1 } }, 400, /^peças na caixa inválida/],
    [{ c: 'CXM-000010', codigo: 'A-01-01-01', empresa: 'outra', conteudo: { sku: 'G1', pecas: 10, medida: M1 } }, 400, /^não conheço a empresa "outra"/],
  ]) { r = await g1(corpo); assert.ok(r.st === st && re.test(r.corpo.erro), JSON.stringify(corpo) + ' → ' + r.st + ' ' + JSON.stringify(r.corpo)); }
  assert.strictEqual(LPN.buscar('CXM-000010').caixa.dono, null, 'recusada: continua livre');
  { const nK = perguntasKit.length;
    r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-01', conteudo: { sku: 'X'.repeat(121), pecas: 10, medida: M1 } });
    assert.deepStrictEqual([r.st, /^SKU inválido: mais de 120 caracteres/.test(r.corpo.erro), perguntasKit.length - nK], [400, true, 0], 'o SKU comprido demais: recusado sem perguntar ao Bling'); }
  fora.add('A-01-01-02');
  const nKit = perguntasKit.length;
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-02', conteudo: { sku: 'G1', pecas: 10, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.fora, r.corpo.certo, perguntasKit.length - nKit], [400, true, 'A-01-02-02', 0], 'pra posição que saiu da planta, não — sem nem perguntar ao Bling');
  fora.clear();
  /* a chapa ligada enquanto o Bling respondia se é kit: confere de novo, e nada vai (Codex #1106) */
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-02', conteudo: { sku: 'G9', pecas: 10, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.fora, perguntasKit.slice(-1)[0], est(gira)], [400, true, 'G9', null], 'a chapa no meio: recusado, nada gravado');
  fora.clear();
  /* guardou: a contagem daqui, a caixa fica desta empresa, a localização sobe pro Bling */
  r = await g1({ c: 'cxm-000010', codigo: 'a-01-01-01', de: '', conteudo: { sku: 'G1', pecas: '10', medida: { l: '40', a: '30', p: '20' } }, produto: { nome: 'Lixa 80', ean: '789' } });
  assert.deepStrictEqual([r.st, r.corpo.item.qtd, r.corpo.item.lpn, r.corpo.caixa.endereco, r.corpo.lancamento.cxm, 'referencia' in r.corpo, r.corpo.bling.ok], [200, 10, ['CXM-000010'], 'A-01-01-01', 'CXM-000010', false, true], JSON.stringify(r.corpo));
  assert.deepStrictEqual([LPN.buscar('CXM-000010').caixa.dono, locBling.pop()], ['girassol', ['girassol', 'G1', 'A-01-01-01']]);
  /* a leitura: a foto do índice; do lado da GOOD, vai pra dona (carimbada) */
  r = await ve(gira, 'CXM-000010');
  assert.deepStrictEqual([r.corpo.caixa.pecas, r.corpo.caixa.img, r.corpo.caixa.nome], [10, 'https://img/g1.jpg', 'Lixa 80']);
  r = await ve(good, 'CXM-000010');
  assert.deepStrictEqual([r.st, r.corpo.caixa.sku, r.corpo.caixa.endereco, r.corpo.empresa, r.corpo.empresa_nome], [200, 'G1', 'A-01-01-01', 'girassol', 'Girassol'], 'a da Girassol, lida pela GOOD');
  /* gravar pela GOOD sem dizer a dona: recusado (a tela manda pra ela); dizendo, vai pra Girassol */
  const antesGood = est(good);
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-02-01', de: 'A-01-01-01' }, 'bia', good);
  assert.deepStrictEqual([r.st, r.corpo.mudou, r.corpo.dono], [409, true, 'girassol'], JSON.stringify(r.corpo));
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-02-01', de: 'A-01-01-01', empresa: 'girassol' }, 'bia', good);
  assert.deepStrictEqual([r.st, r.corpo.movida, r.corpo.para, r.corpo.empresa], [200, true, { endereco: 'A-01-02-01', qtd: 10 }, 'girassol'], JSON.stringify(r.corpo));
  assert.strictEqual(est(good), antesGood, 'nada na contagem da GOOD');
  assert.deepStrictEqual([gira.est.desfaziveisDe({ empresa: 'good', nome: 'bia' }).lista.map((x) => x.cxm), gira.est.desfaziveisDe('bia').lista.length], [['CXM-000010'], 0], 'o ↩️ Desfazer é da pessoa da GOOD (empresa + nome), não de uma "bia" da Girassol');
  /* a caixa em branco guardada pela GOOD, com produto da GOOD: fica da GOOD; a Girassol não a toma depois */
  r = await g1({ c: 'CXM-000011', codigo: 'A-01-01-02', de: '', conteudo: { sku: 'D1', pecas: 6, medida: M2 } }, 'bia', good);
  assert.deepStrictEqual([r.st, LPN.buscar('CXM-000011').caixa.dono], [200, 'good']);
  r = await g1({ c: 'CXM-000011', codigo: 'A-01-01-01', de: 'A-01-01-02', conteudo: { sku: 'G1', pecas: 6, medida: M2 } });
  assert.deepStrictEqual([r.st, r.corpo.dono], [409, 'good'], 'a Girassol não cadastra a caixa da GOOD');
  /* a posição com outra pessoa (a posse): recusado, até confirmar que tira */
  r = await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, 'lu');
  assert.strictEqual(r.st, 200);
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-01', de: 'A-01-02-01' });
  assert.deepStrictEqual([r.st, r.corpo.ocupada && r.corpo.ocupada.map((x) => x.codigo + ':' + x.quem)], [409, ['A-01-02-01:lu']], JSON.stringify(r.corpo));
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-01', de: 'A-01-02-01', tirar: [{ codigo: 'A-01-02-01', quem: 'lu', empresa: 'girassol' }] });
  assert.deepStrictEqual([r.st, r.corpo.movida], [200, true], JSON.stringify(r.corpo));
  /* (Codex #1220) a caixa fica da empresa ANTES de gravar: o cadastro que não grava → nada gravado na contagem (e ela continua livre) */
  { const tmpLpn = process.env.GALPAO_LPN_FILE + '.tmp-' + process.pid, antesG = est(gira);
    fs.mkdirSync(tmpLpn);   /* (o arquivo temporário do cadastro vira uma pasta: gravar falha) */
    r = await g1({ c: 'CXM-000012', codigo: 'A-01-02-02', de: '', conteudo: { sku: 'G7', pecas: 4, medida: M1 } });
    fs.rmdirSync(tmpLpn);
    assert.deepStrictEqual([r.st, /não consegui gravar o cadastro/.test(r.corpo.erro), est(gira) === antesG, LPN.buscar('CXM-000012').caixa.dono], [500, true, true, null], JSON.stringify(r.corpo));
    /* recusada pela contagem (o sem código, sem confirmar): reivindicada e solta de novo */
    gira.est.definir({ endereco: 'A-01-02-02', sku: 'G7', qtd: 3, master: false, quem: 'ana', agora: relogio += 1000 });
    r = await g1({ c: 'CXM-000012', codigo: 'A-01-02-02', de: '', conteudo: { sku: 'G7', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, !!r.corpo.sem_codigo, LPN.buscar('CXM-000012').caixa.dono], [400, true, null], 'recusada: volta a ser de ninguém');
    r = await g1({ c: 'CXM-000012', codigo: 'A-01-02-02', de: '', substituir: true, conteudo: { sku: 'G7', pecas: 4, medida: M1 } });
    assert.deepStrictEqual([r.st, LPN.buscar('CXM-000012').caixa.dono], [200, 'girassol']);
    assert.deepStrictEqual([LPN.soltar({ txt: 'CXM-000012', empresa: 'good' }).ok, LPN.buscar('CXM-000012').caixa.dono], [true, 'girassol'], 'só a dona solta');
    /* a posição que saiu da planta: corrigir a caixa lá, não (é uma contagem nova); tirar e mudar de lá, sim */
    fora.add('A-01-02-02');
    const antesF = est(gira);
    r = await g1({ c: 'CXM-000012', codigo: 'A-01-02-02', de: 'A-01-02-02', conteudo: { sku: 'G7', pecas: 8, medida: M1 } });
    assert.deepStrictEqual([r.st, r.corpo.fora, est(gira) === antesF], [400, true, true], 'corrigir na posição que saiu da planta: ' + JSON.stringify(r.corpo));
    r = await g1({ c: 'CXM-000012', codigo: 'A-01-01-02', de: 'A-01-02-02' });
    assert.deepStrictEqual([r.st, r.corpo.movida], [200, true], 'mudar de lá pra outra, sim');
    fora.clear(); }
  /* a área de defeito: a caixa não muda entre ela e o estoque bom; guardar nela (a caixa fora de posição) vale — sem o "acima do Bling" */
  r = await g1({ c: 'CXM-000010', codigo: 'Z-09-01-01', de: 'A-01-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.defeito], [400, true], JSON.stringify(r.corpo));
  r = await gira.pedir('POST', '/localizacao-caixa-tirar', { c: 'CXM-000010', de: 'A-01-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.item, r.corpo.caixa.endereco, r.corpo.lancamento.cxm], [200, null, null, 'CXM-000010'], JSON.stringify(r.corpo));
  r = await g1({ c: 'CXM-000010', codigo: 'Z-09-01-01', de: '', acima: { bling: 1, total: 10 } });
  assert.deepStrictEqual([r.st, r.corpo.item.qtd, 'acima' in r.corpo.item], [200, 10, false], 'na área de defeito, o acima não vale');
  r = await g1({ c: 'CXM-000010', codigo: 'Z-09-01-01', de: 'Z-09-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.ja_estava], [200, true]);
  /* o tirar: de onde (obrigatório), e o "não está aqui" na conta da posição */
  r = await gira.pedir('POST', '/localizacao-caixa-tirar', { c: 'CXM-000010' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'de onde a caixa sai? (a posição em que ela está)']);
  r = await gira.pedir('POST', '/localizacao-caixa-tirar', { c: 'CXM-000010', de: 'A-01-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.mudou], [409, true]);
  r = await gira.pedir('POST', '/localizacao-caixa-tirar', { c: 'CXM-000010', de: 'Z-09-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.item], [200, null]);
  { const d = JSON.parse(est(gira)); assert.deepStrictEqual([d.zerados.G1 && d.zerados.G1.defeito, (d.refZero.G1 || []).slice(-1)[0].defeito], [true, true], 'o "não está aqui" nasce na conta da área de defeito'); }
  /* o acima do Bling vai junto (o GERAL) */
  r = await g1({ c: 'CXM-000010', codigo: 'A-01-01-01', de: '', acima: { bling: 4, total: 10 } });
  assert.deepStrictEqual([r.st, r.corpo.item.acima && [r.corpo.item.acima.bling, r.corpo.item.acima.total]], [200, [4, 10]]);
  /* o admin lançando o produto (a trava): 409 */
  assert.ok(gira.est.travar('G1'));
  r = await gira.pedir('POST', '/localizacao-caixa-tirar', { c: 'CXM-000010', de: 'A-01-01-01' });
  assert.deepStrictEqual([r.st, r.corpo.travado], [409, true]);
  gira.est.soltar('G1');
  /* a página: com os atalhos do WMS (o ✅ Aprovar só pra admin) */
  r = await gira.pedir('GET', '/localizacao-caixa-codigo');
  assert.deepStrictEqual([r.st, r.h['Content-Type'], r.h['Cache-Control'], r.html.includes('<h1>🔖 Caixas com código</h1>'), r.html.includes("const MOD = '/girassol';"), r.html.includes('/galpao-aprovar"')], [200, 'text/html; charset=utf-8', 'no-store', true, true, false]);
  assert.ok((await gira.pedir('GET', '/localizacao-caixa-codigo', undefined, 'chefe')).html.includes('/galpao-aprovar"'), 'o admin vê o ✅ Aprovar');

  /* ═══ D — a tela ═══ */
  const HTML = tela.renderizar(marca);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(HTML), 'sobrou marcador');
  assert.ok(HTML.includes("const MOD = '" + marca.PREFIXO + "';") && /<title>Caixas com código · 🏭 Gestão de Estoque \(WMS\) · /.test(HTML) && HTML.includes('<span class="wms-versao"'), 'a marca, a área e a versão');
  assert.ok(HTML.includes('<nav class="atalhos" data-barra="galpao"') && HTML.includes('data-acao="sair"') && !HTML.includes('/galpao-aprovar"') && tela.renderizar(marca, { admin: true }).includes('/galpao-aprovar"'), 'os atalhos do WMS');
  /* 11/12 (o dono: "Sempre q tiver cxa master etiquetar. De tamanho igual ou não") — a regra de antes ("só a de tamanho diferente") saiu da tela */
  assert.ok(HTML.includes('Toda <b>caixa master</b> leva o código dela (CXM-…).') && !HTML.includes('as iguais seguem como sempre, sem etiqueta.</p>'), 'a regra do dono, em cima: toda caixa master com código');
  { const end = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'enderecos.html'), 'utf8');   /* e no 🏷️ Endereços › 📦 Caixas master */
    assert.ok(end.includes('<div class="msg">Toda caixa master leva um código só dela:') && !end.includes('as iguais seguem como hoje'), 'o 📦 Caixas master ainda diz que só a caixa diferente leva código'); }
  assert.throws(() => tela.renderizar({ LOGO: 'x', PREFIXO: '/p' }), /caixa-codigo: a marca da empresa não tem NOME/);
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((x) => x[0] === 'codigos'), ['codigos', '🔖 Caixas com código', '/localizacao-caixa-codigo'], 'no "opções" do celular (e, 21/12, o ícone na barra larga)');
    const cel = HTML.slice(HTML.indexOf('<details class=\"atalhos-cel\"'), HTML.indexOf('</details>', HTML.indexOf('<details class=\"atalhos-cel\"')));
    assert.ok(cel.includes('<span aria-current="page">🔖 Caixas com código</span>'), 'na própria tela, acesa');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/localizacao-caixa-codigo'], '🔖 Caixas com código', 'a sessão que caiu abre a tela de entrar'); }

  const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((b) => b.trim());
  class El {
    constructor(id) { this.id = id; this.innerHTML = ''; this.textContent = ''; this.className = ''; this.value = ''; this.hidden = false; this.focos = 0; this.dataset = {}; }
    addEventListener() {}
    focus() { this.focos++; }
    insertAdjacentElement() {}
  }
  function montar(rotas, busca) {
    const els = {}, pedidos = [], ouv = {};
    /* o card da caixa (#caixa) é desenhado de novo a cada vez: os campos de dentro dele nascem de novo quando o HTML muda (como no
       navegador) — e só existem se o HTML tem o id deles */
    const DENTRO = ['fProd', 'prodEsc', 'fPecas', 'fMed', 'fPos'];
    let versao = '', dentro = {};
    const caixaEl = () => els.caixa || (els.caixa = new El('caixa'));
    const doCard = (id) => {
      const h = caixaEl().innerHTML;
      if (h !== versao) { versao = h; dentro = {}; }
      if (!h.includes('id="' + id + '"')) return null;
      if (!dentro[id]) {
        dentro[id] = new El(id);
        const tag = new RegExp('<input[^>]*id="' + id + '"[^>]*>').exec(h), val = tag && / value="([^"]*)"/.exec(tag[0]);   /* (o value="…" do HTML, como no navegador) */
        if (val) dentro[id].value = val[1];
        if (id === 'fMed') { const cs = { '.cx-l': new El('cx-l'), '.cx-a': new El('cx-a'), '.cx-p': new El('cx-p') }; dentro[id].querySelector = (q) => cs[q] || null; dentro[id].campos = cs; }
      }
      return dentro[id];
    };
    const el = (id) => (DENTRO.indexOf(id) >= 0 ? doCard(id) : els[id] || (els[id] = new El(id)));
    caixaEl().querySelectorAll = (q) => { const m = doCard('fMed'); return q === '.med-caixa input' && m ? Object.values(m.campos) : []; };
    const fetch = async (u, op) => {
      const url = String(u), caminho = url.slice(marca.PREFIXO.length);
      const p = { caminho, rota: caminho.replace(/\?.*/, ''), corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(p);
      const f = rotas[p.rota];
      const resp = f ? await f(p) : { _st: 404, ok: false, erro: 'sem rota ' + p.rota };
      if (resp === 'sem-rede') throw new Error('Failed to fetch');
      const st = resp && resp._st ? resp._st : 200;
      return { ok: st >= 200 && st < 300, status: st, json: async () => resp };
    };
    const telaErro = [];
    const caixa = {
      document: { getElementById: el, addEventListener: (tp, f) => { ouv[tp] = f; }, activeElement: null, body: { appendChild() {} }, head: { appendChild() {} }, createElement: () => new El('x') },
      fetch, location: { search: busca || '', reload() {} }, localStorage: { removeItem() {} }, console, setTimeout: (f) => { f(); return 1; }, URLSearchParams,
      Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set, Promise, globalThis: null,
    };
    caixa.globalThis = caixa; caixa.window = caixa;
    vm.createContext(caixa);
    for (const b of BLOCOS) vm.runInContext(b, caixa);
    caixa.EanBling.mostrar = (e) => telaErro.push(e);
    const clicar = (dados) => ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } });
    const enviar = (form) => ouv.submit({ target: { id: form }, preventDefault() {} });
    return { el, pedidos, clicar, enviar, caixa, telaErro, card: () => caixaEl().innerHTML, msg: () => el('msg').textContent };
  }
  const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };
  const PROD = { sku: 'G1', nome: 'Lixa 80', img: 'https://img/g1.jpg', ean: '7891234567895', ean_bling: '7891234567895', caixa: [], id: 55 };
  const SEM_BLING = () => ({ ok: true, sku: 'G1', geral: null, defeito: null });
  const base = (extra) => Object.assign({
    '/localizacao-caixa': (p) => (/CXM-000001/.test(p.caminho) ? { ok: true, caixa: { codigo: 'CXM-000001', em_branco: true, endereco: null } }
      : { ok: true, caixa: { codigo: 'CXM-000002', sku: 'G1', chave: 'G1', pecas: 12, medida: M1, nome: 'Lixa 80', img: null, endereco: 'A-01-01-01', junto: ['CXM-000003'], na_posicao: 30 } }),
    '/buscar-produto': () => ({ ok: true, produto: PROD }),
    '/localizacao-saldo': SEM_BLING,
    '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'B-01-01-01' }, codigo: 'B-01-01-01', itens: [] }),
    '/localizacao-produto': () => ({ ok: true, locais: [], total: 0 }),
    '/localizacao-caixa-guardar': (p) => ({ ok: true, item: { qtd: 12 }, caixa: { codigo: p.corpo.c, sku: 'G1', pecas: 12, endereco: p.corpo.codigo, junto: [], na_posicao: 12 } }),
  }, extra);
  const medir = (t, m) => { const c = t.el('fMed').campos; c['.cx-l'].value = m[0]; c['.cx-a'].value = m[1]; c['.cx-p'].value = m[2]; };
  const ultimo = (t, rota) => t.pedidos.filter((p) => p.rota === rota).slice(-1)[0];

  /* a caixa EM BRANCO: o produto (o EAN tem que ser o do Bling), as peças, a medida, a posição */
  { const t = montar(base());
    t.el('fCaixa').value = 'cxm-000001'; t.enviar('formCaixa'); await folga();
    assert.ok(t.card().includes('<span class="cod">CXM-000001</span>') && t.card().includes('nova (em branco)') && t.card().includes('id="fProd"') && !t.card().includes('id="fPos"'), 'em branco: pede o produto, ainda não a posição');
    assert.strictEqual(t.el('fProd').focos, 1, 'o foco no produto');
    /* o código que não é o EAN do Bling: a tela de erro, nada escolhido */
    t.el('fProd').value = '7890000000000';
    t.caixa.escolherProduto(Object.assign({}, PROD), '7890000000000');
    assert.ok(t.telaErro.length === 1 && t.telaErro[0].bling === '7891234567895' && !t.card().includes('id="fPecas"') && /não é o EAN do G1 no Bling/.test(t.msg()), 'o EAN errado não passa');
    t.el('fProd').value = '7891234567895'; t.enviar('formProd'); await folga();
    assert.ok(t.card().includes('Lixa 80') && t.card().includes('id="fPecas"') && t.card().includes('id="fMed"') && t.card().includes('id="fPos"') && t.card().includes('3. Bipe a posição'), 'o produto escolhido: as peças, a medida e a posição');
    /* sem as peças / sem a medida: não manda */
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.ok(/quantas peças tem dentro da caixa/.test(t.msg()) && !ultimo(t, '/localizacao-caixa-guardar'), 'sem as peças');
    t.el('fPecas').value = '12'; medir(t, ['40', '30', '']);
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.ok(/profundidade/.test(t.msg()) && !ultimo(t, '/localizacao-caixa-guardar'), 'sem a medida inteira');
    medir(t, ['40', '30', '20,5']);
    t.el('fPos').value = 'b-01-01-01'; t.enviar('formPos'); await folga();
    const g = ultimo(t, '/localizacao-caixa-guardar');
    assert.deepStrictEqual(g && g.corpo, { c: 'CXM-000001', codigo: 'B-01-01-01', de: '', conteudo: { sku: 'G1', pecas: 12, medida: { l: 40, a: 30, p: 20.5 } }, produto: { nome: 'Lixa 80', ean: '7891234567895', img: 'https://img/g1.jpg', id: 55, ean_bling: '7891234567895' } }, JSON.stringify(g && g.corpo));
    assert.ok(/^✓ CXM-000001 guardada em B-01-01-01 — lá agora: 1 caixa\(s\) com código, 12 peças$/.test(t.msg()) && t.el('caixa').hidden && t.el('ultima').textContent.includes('CXM-000001 → B-01-01-01') && t.el('fCaixa').focos >= 1, 'guardou: pronto pra próxima caixa: ' + t.msg());
    /* a próxima caixa vai pra mesma posição num toque */
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    assert.ok(t.card().includes('📍 A-01-01-01') && t.card().includes('📦 12 peças') && t.card().includes('Na mesma posição: <span class="nw">CXM-000003</span> — 30 peças no total') && t.card().includes('data-acao="mesma">📍 Em <span class="nw">B-01-01-01</span> (a de antes)'), 'a conhecida: o que tem, onde está e a posição de antes');
    const n0 = t.pedidos.length;
    t.clicar({ acao: 'mesma' }); await folga();
    assert.deepStrictEqual(ultimo(t, '/localizacao-caixa-guardar').corpo, { c: 'CXM-000002', codigo: 'B-01-01-01', de: 'A-01-01-01' }, 'mudar de lugar: sem o conteúdo, sem conferir o Bling');
    assert.ok(!t.pedidos.slice(n0).some((p) => p.rota === '/localizacao-saldo') && t.pedidos.slice(0, n0).some((p) => p.rota === '/localizacao-saldo'), 'mudar de lugar não é contagem: não pergunta o Bling (a caixa nova perguntou)'); }

  /* a posição com o produto SEM código: pergunta; o Sim manda de novo com `substituir` — e o que foi digitado continua */
  { let n = 0;
    const t = montar(base({ '/localizacao-caixa-guardar': (p) => (n++ === 0 ? { _st: 400, ok: false, sem_codigo: { qtd: 7, endereco: 'B-01-01-01' }, erro: 'B-01-01-01 tem 7 peça(s) deste produto contadas sem código — confirme que ali ficam só as caixas com código' }
      : { ok: true, item: { qtd: 6 }, caixa: { codigo: 'CXM-000001', sku: 'G1', pecas: 6, endereco: 'B-01-01-01', junto: [], na_posicao: 6 } }) }));
    t.el('fCaixa').value = 'CXM-000001'; t.enviar('formCaixa'); await folga();
    t.el('fProd').value = 'G1'; t.enviar('formProd'); await folga();
    t.el('fPecas').value = '6'; medir(t, ['40', '30', '20']);
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.ok(t.card().includes('<b>B-01-01-01</b> já tem <b>7 peças</b> deste produto contadas <b>sem código</b>. Confirmando, elas saem de lá') && t.card().includes('✅ Sim, só as com código'), 'a pergunta do sem código: ' + t.card());
    assert.deepStrictEqual([t.el('fPecas').value, t.el('fMed').campos['.cx-p'].value], ['6', '20'], 'o que foi digitado continua no card desenhado de novo');
    t.clicar({ acao: 'sim' }); await folga();
    const g = ultimo(t, '/localizacao-caixa-guardar').corpo;
    assert.deepStrictEqual([g.substituir, g.conteudo.pecas, n], [true, 6, 2], JSON.stringify(g));
    assert.ok(/^✓ CXM-000001 guardada em B-01-01-01/.test(t.msg())); }

  /* ⚠️ MAIS DO QUE O BLING GERAL: pergunta; o Sim manda o acima; na área de defeito não pergunta */
  { const rotas = base({ '/localizacao-saldo': () => ({ ok: true, sku: 'G1', geral: { nome: 'GERAL', saldo: 20 } }),
      '/localizacao-produto': () => ({ ok: true, locais: [{ endereco: 'C-01-01-01', qtd: 15, lpn: ['CXM-000007'] }, { endereco: 'Z-09-01-01', qtd: 50, defeito: true, lpn: ['CXM-000008'] }, { endereco: 'B-01-01-01', qtd: 3, lpn: ['CXM-000009'] }] }),   /* (só caixas com código: a pergunta do "já contado sem código" é a de baixo) */
      '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'B-01-01-01' }, codigo: 'B-01-01-01', itens: [{ sku: 'G1', qtd: 3, lpn: ['CXM-000009'] }] }) });
    const t = montar(rotas);
    t.el('fCaixa').value = 'CXM-000001'; t.enviar('formCaixa'); await folga();
    t.el('fProd').value = 'G1'; t.enviar('formProd'); await folga();
    t.el('fPecas').value = '6'; medir(t, ['40', '30', '20']);
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.ok(t.card().includes('<b>20 un.</b>') && t.card().includes('fica com <b>24</b> — <b>4 a mais</b>') && !ultimo(t, '/localizacao-caixa-guardar'), 'as outras 15 (sem a de defeito) + as 3 com código de lá + 6 = 24: ' + t.card());
    t.clicar({ acao: 'sim' }); await folga();
    assert.deepStrictEqual(ultimo(t, '/localizacao-caixa-guardar').corpo.acima, { bling: 20, total: 24 });
    /* o Cancelar: nada vai */
    const t2 = montar(rotas);
    t2.el('fCaixa').value = 'CXM-000001'; t2.enviar('formCaixa'); await folga();
    t2.el('fProd').value = 'G1'; t2.enviar('formProd'); await folga();
    t2.el('fPecas').value = '6'; medir(t2, ['40', '30', '20']);
    t2.el('fPos').value = 'B-01-01-01'; t2.enviar('formPos'); await folga();
    t2.clicar({ acao: 'nao' }); await folga();
    assert.ok(!ultimo(t2, '/localizacao-caixa-guardar') && !t2.card().includes('class="confirma"'), 'cancelou: nada foi');
    /* a área de defeito: sem pergunta */
    const t3 = montar(Object.assign({}, rotas, { '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'Z-09-01-01' }, codigo: 'Z-09-01-01', defeito: true, itens: [] }) }));
    t3.el('fCaixa').value = 'CXM-000001'; t3.enviar('formCaixa'); await folga();
    t3.el('fProd').value = 'G1'; t3.enviar('formProd'); await folga();
    t3.el('fPecas').value = '60'; medir(t3, ['40', '30', '20']);
    t3.el('fPos').value = 'Z-09-01-01'; t3.enviar('formPos'); await folga();
    assert.ok(ultimo(t3, '/localizacao-caixa-guardar') && !('acima' in ultimo(t3, '/localizacao-caixa-guardar').corpo), 'na área de defeito, guarda sem perguntar'); }

  /* "Se a caixa mãe já tiver sido contada vc diz neh?!" — o produto já contado SEM código em outra posição: pergunta (a caixa nova
     não pode ser uma das contadas lá); o destino com o sem código (a caixa etiquetada onde foi contada) é a pergunta do servidor */
  { const locais = [{ endereco: 'C-01-01-01', qtd: 15 }, { endereco: 'D-01-01-01', qtd: 8, lpn: ['CXM-000007'] }, { endereco: 'E-01-01-01', qtd: 2 }, { endereco: 'B-01-01-01', qtd: 9 }];
    const rotas = (verItens) => base({ '/localizacao-produto': () => ({ ok: true, locais }),
      '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'B-01-01-01' }, codigo: 'B-01-01-01', itens: verItens }) });
    const prepara = async (t) => { t.el('fCaixa').value = 'CXM-000001'; t.enviar('formCaixa'); await folga(); t.el('fProd').value = 'G1'; t.enviar('formProd'); await folga();
      t.el('fPecas').value = '6'; medir(t, ['40', '30', '20']); t.el('fPos').value = 'LOC-B010101'; t.enviar('formPos'); await folga(); };
    let t = montar(rotas([]));
    await prepara(t);
    assert.ok(t.card().includes('já está contado <b>sem código</b> em: <b>C-01-01-01</b> (15), <b>E-01-01-01</b> (2)') && !t.card().includes('D-01-01-01') && !t.card().includes('B-01-01-01</b>') && !ultimo(t, '/localizacao-caixa-guardar'),
      'as posições sem código (fora o destino, que a tela lê do cadastro, e as caixas com código): ' + t.card());
    assert.ok(t.card().includes('✅ É uma caixa nova (não estava contada) — guardar'));
    t.clicar({ acao: 'nao' }); await folga();
    assert.ok(!ultimo(t, '/localizacao-caixa-guardar'), 'cancelou: nada');
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    t.clicar({ acao: 'sim' }); await folga();
    assert.ok(ultimo(t, '/localizacao-caixa-guardar') && !('substituir' in ultimo(t, '/localizacao-caixa-guardar').corpo), 'confirmou: guarda');
    /* a caixa etiquetada onde foi contada (o destino com o produto sem código): esta pergunta não vem — vem a do servidor */
    t = montar(rotas([{ sku: 'G1', qtd: 9 }]));
    await prepara(t);
    assert.ok(!t.card().includes('já está contado <b>sem código</b>') && ultimo(t, '/localizacao-caixa-guardar'), 'no destino com o sem código, quem pergunta é o servidor');
    /* mudar uma caixa de lugar: não pergunta (ela já estava contada — numa posição dela) */
    t = montar(rotas([]));
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.ok(!t.card().includes('class="confirma"') && ultimo(t, '/localizacao-caixa-guardar'), 'mudar de lugar não pergunta'); }

  /* ✏️ corrigir na posição, 🗑️ tirar, a posição com outra pessoa, o "mudou" e a caixa da outra empresa */
  { let ocup = true;
    const t = montar(base({ '/localizacao-caixa': () => ({ ok: true, empresa: 'good', empresa_nome: 'GOOD', caixa: { codigo: 'CXM-000002', sku: 'D1', chave: 'D1', pecas: 12, medida: M1, nome: 'Banqueta', endereco: 'A-01-01-01', junto: [], na_posicao: 12 } }),
      '/localizacao-caixa-tirar': (p) => (ocup ? (ocup = false, { _st: 409, ok: false, ocupada: [{ codigo: 'A-01-01-01', quem: 'lu', empresa: 'girassol' }], erro: 'A-01-01-01 está com lu' }) : { ok: true, item: null, caixa: { codigo: 'CXM-000002', endereco: null } }) }));
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    assert.ok(t.card().includes('<span class="selo">GOOD</span>') && t.card().includes('🗑️ Não está mais lá'), 'a da outra empresa, com o selo dela');
    t.clicar({ acao: 'corrigir' });
    assert.deepStrictEqual([t.el('fPecas').value, t.el('fMed').campos['.cx-l'].value], ['12', '40'], 'corrigir: já com o que se sabe');
    t.el('fPecas').value = '10';
    t.clicar({ acao: 'salvar' }); await folga();
    const g = ultimo(t, '/localizacao-caixa-guardar').corpo;
    assert.deepStrictEqual(g, { c: 'CXM-000002', codigo: 'A-01-01-01', de: 'A-01-01-01', empresa: 'good', conteudo: { sku: 'D1', pecas: 10, medida: M1 } }, 'a correção vai pra posição dela, pra dona');
    assert.ok(t.pedidos.some((p) => p.rota === '/localizacao-saldo' && /empresa=good/.test(p.caminho)), 'corrigir é contagem: confere o Bling da dona');
    assert.ok(/^✓ CXM-000002 corrigida em A-01-01-01/.test(t.msg()), t.msg());
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    t.clicar({ acao: 'tirar' });
    assert.ok(t.card().includes('não está mais em <b>A-01-01-01</b>? As 12 peças dela saem de lá.'), 'tirar pergunta antes');
    t.clicar({ acao: 'sim' }); await folga();
    assert.ok(t.card().includes('A-01-01-01 está com lu agora. Tirar e lançar?'), 'a posição com outra pessoa: pergunta');
    t.clicar({ acao: 'sim' }); await folga();
    assert.deepStrictEqual(ultimo(t, '/localizacao-caixa-tirar').corpo, { c: 'CXM-000002', de: 'A-01-01-01', empresa: 'good', tirar: [{ codigo: 'A-01-01-01', quem: 'lu', empresa: 'girassol' }] });
    assert.ok(/^✓ CXM-000002 saiu de A-01-01-01 — lá ficou nada deste produto/.test(t.msg()) && t.card().includes('fora de posição'), t.msg()); }
  { let aberturas = 0;
    const t = montar(base({ '/localizacao-caixa': () => { aberturas++; return { ok: true, caixa: { codigo: 'CXM-000002', sku: 'G1', pecas: 12, medida: M1, endereco: 'A-01-01-01' } }; },
      '/localizacao-caixa-guardar': () => ({ _st: 409, ok: false, mudou: true, erro: 'CXM-000002 está em C-01-01-01 — atualize a tela (alguém mexeu nela)' }) }));
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();
    assert.strictEqual(aberturas, 2, 'mudou: abre a caixa de novo'); }
  /* o que não é caixa; a que não foi gerada; bipar outra caixa no campo da posição abre ela; aberta pelo Mapeamento (?c=) */
  { const t = montar(base({ '/localizacao-caixa': (p) => (/000500/.test(p.caminho) ? { _st: 404, ok: false, nao_gerada: true, erro: 'CXM-000500 ainda não foi gerada' } : base()['/localizacao-caixa'](p)) }));
    t.el('fCaixa').value = 'LOC-A010101'; t.enviar('formCaixa'); await folga();
    assert.ok(/não é uma etiqueta de caixa/.test(t.msg()) && !t.pedidos.length, 'a posição no campo da caixa: nem pergunta');
    t.el('fCaixa').value = 'CXM-000500'; t.enviar('formCaixa'); await folga();
    assert.ok(/CXM-000500: CXM-000500 ainda não foi gerada/.test(t.msg()) && t.el('caixa').hidden, t.msg());
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    t.el('fPos').value = 'CXM-000001'; t.enviar('formPos'); await folga();
    assert.ok(t.card().includes('<span class="cod">CXM-000001</span>') && !ultimo(t, '/localizacao-caixa-guardar'), 'outra caixa no campo da posição: abre ela');
    const t2 = montar(base(), '?c=cxm-000002'); await folga();
    assert.ok(t2.card().includes('<span class="cod">CXM-000002</span>'), 'aberta pelo Mapeamento'); }
  /* (Codex #1220) duas buscas de produto na mesma caixa: a de antes, chegando depois, não escolhe por cima; e bipar produto enquanto a
     caixa é guardada não muda o que vai (o guardar leva o produto de quando começou) */
  { let soltarA, soltarSaldo;
    const PA = Object.assign({}, PROD, { sku: 'GA', nome: 'Produto A', ean: '111', ean_bling: '111' }), PB = Object.assign({}, PROD, { sku: 'GB', nome: 'Produto B', ean: '222', ean_bling: '222', empresa: 'good', empresa_nome: 'GOOD' });
    const t = montar(base({ '/buscar-produto': (p) => (/q=111/.test(p.caminho) ? new Promise((ok) => { soltarA = () => ok({ ok: true, produto: PA }); }) : { ok: true, produto: PB }),
      '/localizacao-saldo': () => new Promise((ok) => { soltarSaldo = () => ok({ ok: true, geral: null }); }) }));
    t.el('fCaixa').value = 'CXM-000001'; t.enviar('formCaixa'); await folga();
    t.el('fProd').value = '111'; t.enviar('formProd'); await folga();
    t.el('fProd').value = '222'; t.enviar('formProd'); await folga();
    soltarA(); await folga();
    assert.ok(t.card().includes('Produto B') && !t.card().includes('Produto A'), 'a busca de antes chegou depois: fica a de agora');
    t.el('fPecas').value = '6'; medir(t, ['40', '30', '20']);
    t.el('fPos').value = 'B-01-01-01'; t.enviar('formPos'); await folga();   /* (o guardar espera o Bling) */
    const nBusca = t.pedidos.filter((p) => p.rota === '/buscar-produto').length;
    t.caixa.buscarProduto('111'); await folga();
    assert.ok(/guardando a caixa/.test(t.msg()) && t.pedidos.filter((p) => p.rota === '/buscar-produto').length === nBusca, 'bipar produto no meio do guardar: espera');
    soltarSaldo(); await folga();
    const g = ultimo(t, '/localizacao-caixa-guardar').corpo;
    assert.deepStrictEqual([g.conteudo.sku, g.produto.nome, g.produto.ean, g.empresa], ['GB', 'Produto B', '222', 'good'], 'o guardar com o produto de quando começou: ' + JSON.stringify(g)); }
  /* (v146) a caixa que saiu na separação: a etiqueta não vale mais — o card diz, sem guardar nem corrigir */
  { const t = montar(base({ '/localizacao-caixa': () => ({ ok: true, caixa: { codigo: 'CXM-000004', sku: 'G1', chave: 'G1', pecas: 2, medida: M1, nome: 'Lixa 80', endereco: null, saiu: { em: 'x', lista: 'L1', aberta: { tirou: 2, sobra: 4, para: 'S-01-01-01' } } } }) }));
    t.el('fCaixa').value = 'CXM-000004'; t.enviar('formCaixa'); await folga();
    assert.ok(t.card().includes('saiu na separação</span>') && t.card().includes('🚫 Saiu na separação (aberta: 2 peças separadas, 4 peças pra S-01-01-01) — esta etiqueta não vale mais') && !t.card().includes('id="formPos"') && !t.card().includes('data-acao="corrigir"'), t.card()); }
  /* (17/12, 8b1c) a caixa ABERTA NA CASA (⬇️ reposição — lib/galpao-estoque › abrirCaixa): a etiqueta não vale mais — o card diz onde
     ela foi aberta, sem guardar nem corrigir (e não diz "separação") */
  { const t = montar(base({ '/localizacao-caixa': () => ({ ok: true, caixa: { codigo: 'CXM-000006', sku: 'G1', chave: 'G1', pecas: 10, medida: M1, nome: 'Lixa 80', endereco: null, saiu: { em: 'x', reposicao: { casa: 'A-01-01-02' } } } }) }));
    t.el('fCaixa').value = 'CXM-000006'; t.enviar('formCaixa'); await folga();
    assert.ok(t.card().includes('<span class="onde nenhum">aberta na casa</span>') && t.card().includes('🚫 Aberta na casa A-01-01-02 (⬇️ reposição) — esta etiqueta não vale mais: cole uma etiqueta nova na caixa.') &&
      !t.card().includes('eparação') && !t.card().includes('id="formPos"') && !t.card().includes('data-acao="corrigir"'), t.card()); }
  /* a resposta velha (a pessoa já bipou outra caixa) não escreve por cima */
  { let soltar;
    const t = montar(base({ '/localizacao-caixa': (p) => (/000001/.test(p.caminho) ? new Promise((ok) => { soltar = () => ok({ ok: true, caixa: { codigo: 'CXM-000001', em_branco: true, endereco: null } }); }) : base()['/localizacao-caixa'](p)) }));
    t.el('fCaixa').value = 'CXM-000001'; t.enviar('formCaixa'); await folga();
    t.el('fCaixa').value = 'CXM-000002'; t.enviar('formCaixa'); await folga();
    soltar(); await folga();
    assert.ok(t.card().includes('<span class="cod">CXM-000002</span>'), 'a de antes chegou depois: a de agora fica'); }

  /* ═══ E — o 📍 Mapeamento: CXM- no campo de cima abre a tela da caixa (o ir() da página, rodando) ═══ */
  { const LOC = require('../lib/checkout/painel/localizacao').renderizar(marca), principal = [...LOC.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes("const MOD = '"));
    const ini = principal.indexOf('async function ir(){'), fim = principal.indexOf('  if (ehPosicao(t))', ini);
    assert.ok(ini > 0 && fim > ini, 'o ir() do Mapeamento');
    const trecho = principal.slice(ini, fim) + '}';
    const pedidos = [], location = {};
    const cx = { MOD: marca.PREFIXO, $: () => ({}), lido: '', guardarLido: () => pedidos.push('guardou'), detalheEm: () => pedidos.push('detalhe'), location, encodeURIComponent };
    cx.lerCampo = () => cx.lido;
    vm.createContext(cx); vm.runInContext(trecho, cx);
    cx.lido = 'A-01-01-01'; await cx.ir();
    assert.deepStrictEqual([location.href, pedidos], [undefined, ['guardou', 'detalhe']], 'a posição segue o caminho de sempre');
    pedidos.length = 0; cx.lido = 'cxm-000123'; await cx.ir();
    assert.deepStrictEqual([location.href, pedidos], [marca.PREFIXO + '/localizacao-caixa-codigo?c=CXM-000123', []], 'abriu a tela da caixa, sem buscar produto');
    /* o selo da posição (e do "onde está"): a posição de caixas com código diz quantas */
    const linha = principal.split('\n').find((x) => x.indexOf('const deCaixa = ') === 0);
    const sx = { esc: (v) => String(v) }; vm.createContext(sx); vm.runInContext(linha.replace('const deCaixa', 'var deCaixa'), sx);
    assert.deepStrictEqual([sx.deCaixa({ master: true, lpn: ['CXM-000001', 'CXM-000002'] }), sx.deCaixa({ master: true, por_caixa: 10 }), sx.deCaixa({ master: true, lpn: [] }), sx.deCaixa(null)], [' · 2 com código', ' de 10', '', '']); }

  _fim = true;
  console.log('ok — 📦 a caixa com código (v144): nasce com o produto, as peças e a medida; a posição se conta pelas caixas e não mistura com o sem código; muda de lugar, é corrigida, sai; o desfazer volta o conteúdo; é da 1ª empresa que guarda; a rota com as duas empresas, a posse, o defeito, a planta e o kit; a tela com as perguntas; o Mapeamento abre ela');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
