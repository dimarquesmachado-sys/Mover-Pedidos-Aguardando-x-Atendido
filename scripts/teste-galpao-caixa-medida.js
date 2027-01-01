'use strict';
/* scripts/teste-galpao-caixa-medida.js — 📏 A MEDIDA DA CAIXA MASTER (09/12/2026 — docs/NORTE-WMS.md, passo 5, v138)

   O dono: "1x por produto, questao da cxa master. Qdo responde sim. Nao deixar pra depois"; e "pode ter caixa master em tamanhos
   diferentes. Será q é bom mostrar as medidas?". Com as peças de produção (lib/galpao-estoque, lib/galpao-separacao, arquivos
   temporários):
     A  a medida que vale (largura × altura × profundidade, em cm; vírgula ou ponto; uma casa) e a que não vale;
     B  a contagem com o Sim: a medida fica no item (a caixa DESTA posição) e vira a última conhecida do produto (a tela traz
        preenchida); outra posição com outra caixa guarda a dela; o Não e o "0" não guardam; a torta é recusada sem gravar;
     C  a separação e a entrada mantêm a da posição (caixas inteiras); a caixa aberta tira; o ➡️ Mover leva (no que tinha a mesma
        caixa — até 2 cm por lado, em qualquer ordem —, fica a dele; 11/12, item 6 do Codex: no que tinha caixa de outro tamanho, e no
        juntar do nível em chapa, recusado sem gravar; a origem com caixa aberta perde); a caixa aberta pela lista que volta a ser master volta com a última conhecida;
     C2 (13/12, Codex — revisão de 13/12, §7 item 6: "Se uma medida estiver ausente, a junção ainda pode herdar a outra dimensão e
        eliminar a tarefa de medir") a caixa MEDIDA que se junta com a SEM MEDIDA, numa direção ou na outra (➡️ Mover e juntar o
        nível): a posição fica SEM medida — a pendência de medir (📏) continua, pra posição inteira; as peças são as mesmas; o ↩️
        Desfazer devolve cada posição como estava; as duas medidas iguais, e o destino sem o produto, seguem como antes;
     D  o ↩️ Desfazer devolve a última conhecida de antes; o 🗃️ Caixa master pendente: a resposta Sim leva a medida, e a lista traz
        a última conhecida.
   A rota (o Sim sem a medida é 400) e a vizinha: teste-galpao-vizinha.js e teste-galpao-caixa-pendente.js; a tela:
   teste-galpao-inventario.js e teste-galpao-caixa-pendente.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-medida-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 9, 14, 0, 0);
const agora = () => (t += 1000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
let n = 0;
const novo = () => GE.criar({ arquivo: path.join(dir, 'e' + (++n) + '.json') });
const M1 = { l: 40, a: 30, p: 20 }, M2 = { l: 60, a: 40, p: 40 };

/* ═══ A — a medida que vale ═══ */
assert.deepStrictEqual(GE.medidaValida({ l: 40, a: '30,5', p: '20.5' }), { l: 40, a: 30.5, p: 20.5 }, 'vírgula ou ponto');
assert.deepStrictEqual(GE.medidaValida({ l: ' 500 ', a: '0,1', p: 1 }), { l: 500, a: 0.1, p: 1 }, 'os limites');
for (const torta of [null, 'x', {}, { l: 40, a: 30 }, { l: 0, a: 30, p: 20 }, { l: -1, a: 30, p: 20 }, { l: 501, a: 30, p: 20 }, { l: '30,25', a: 30, p: 20 },
  { l: 'quarenta', a: 30, p: 20 }, { l: '', a: 30, p: 20 }, { l: null, a: 30, p: 20 }, { l: '1e2', a: 30, p: 20 }, { l: true, a: 30, p: 20 }]) {
  assert.strictEqual(GE.medidaValida(torta), null, JSON.stringify(torta));
}
assert.strictEqual(GE.MAX_MEDIDA_CM, 500);

/* ═══ B — a contagem com o Sim ═══ */
{ const e = novo();
  const def = (end, sku, qtd, x) => e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'lucas', agora: agora() }, x || {}));
  const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);
  let r = ok(def('D-08-02-01', 'KJ', 40, { master: true, por_caixa: 10, medida: { l: '40', a: '30', p: '20' } }));
  assert.deepStrictEqual([r.item.medida, item('D-08-02-01', 'KJ').medida, e.caixaDe('KJ'), e.ondeEsta('KJ').locais[0].medida],
    [M1, M1, { ok: true, sku: 'KJ', por_caixa: 10, medida: M1 }, M1], 'no item, na última conhecida e em onde está o produto');
  /* outra posição, caixa de outro tamanho: a posição guarda a dela; a última conhecida passa a ser ela; a primeira continua */
  ok(def('D-09-02-01', 'KJ', 20, { master: true, por_caixa: 5, medida: M2 }));
  assert.deepStrictEqual([item('D-08-02-01', 'KJ').medida, item('D-09-02-01', 'KJ').medida, e.caixaDe('KJ').medida, e.caixaDe('KJ').por_caixa], [M1, M2, M2, 5], 'cada posição com a caixa dela');
  /* o Sim sem a medida (o que a rota não deixa passar — a peça aceita, como a contagem de antes): a posição fica sem; a última conhecida fica */
  ok(def('D-10-02-01', 'KJ', 10, { master: true, por_caixa: 5 }));
  assert.deepStrictEqual(['medida' in item('D-10-02-01', 'KJ'), e.caixaDe('KJ')], [false, { ok: true, sku: 'KJ', por_caixa: 5, medida: M2 }]);
  /* o Não e o "0" não guardam; contar de novo com o Não tira a da posição */
  ok(def('D-08-02-01', 'KJ', 40, { master: false, medida: M1 }));
  assert.deepStrictEqual([item('D-08-02-01', 'KJ').master, 'medida' in item('D-08-02-01', 'KJ')], [false, false]);
  ok(def('D-11-02-01', 'KJ', 0, { master: true, medida: M1 }));
  assert.strictEqual(item('D-11-02-01', 'KJ'), undefined);
  /* a torta: recusada, nada gravado */
  const antes = fs.readFileSync(path.join(dir, 'e' + n + '.json'), 'utf8');
  r = def('D-08-02-01', 'KJ', 40, { master: true, por_caixa: 10, medida: { l: 40, a: 0, p: 20 } });
  assert.deepStrictEqual([r.ok, r.erro], [false, 'medida da caixa master inválida (largura × altura × profundidade, em cm, de 0,1 a 500)']);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'e' + n + '.json'), 'utf8'), antes, 'nada gravado');
  /* o Sim de um produto sem medida nenhuma: a última conhecida nasce com ele (sem as peças por caixa, também) */
  ok(def('E-01-01-01', 'NOVO', 6, { master: true, medida: M1 }));
  assert.deepStrictEqual(e.caixaDe('NOVO'), { ok: true, sku: 'NOVO', por_caixa: null, medida: M1 });
  assert.deepStrictEqual(e.caixaDe('NUNCA'), { ok: true, sku: 'NUNCA', por_caixa: null }, 'sem nada, como antes'); }

/* ═══ C — a separação, a entrada, o ➡️ Mover e a caixa aberta ═══ */
{ const e = novo();
  const def = (end, sku, qtd, x) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'lucas', agora: agora() }, x || {})));
  const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);
  def('A-01-01-01', 'P', 30, { master: true, por_caixa: 10, medida: M1 });
  ok(e.separar({ endereco: 'A-01-01-01', sku: 'P', qtd: 10, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([item('A-01-01-01', 'P').master, item('A-01-01-01', 'P').medida], [true, M1], 'saiu caixa inteira: a medida fica');
  ok(e.guardar({ endereco: 'A-01-01-01', sku: 'P', qtd: 10, envio: 'ent-med-0001', nota: 'NF1', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([item('A-01-01-01', 'P').qtd, item('A-01-01-01', 'P').medida], [30, M1], 'entrou caixa inteira: a medida fica');
  ok(e.separar({ endereco: 'A-01-01-01', sku: 'P', qtd: 3, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([item('A-01-01-01', 'P').master, 'medida' in item('A-01-01-01', 'P')], [false, false], 'a caixa foi aberta: não é master, sem medida');
  /* o ➡️ Mover: pro destino sem o produto, leva; no que tinha a MESMA caixa (master com a mesma quantidade por caixa; a medida até
     2 cm por lado, em qualquer ordem), fica a dele; (11/12, Codex — revisão de 11/12, item 6) no que tinha caixa de OUTRO tamanho:
     recusado — cada tamanho numa posição (antes, as que chegavam ficavam com a medida das de lá); a origem com caixa aberta perde */
  const M1q = { l: 21, a: 31.5, p: 42 };   /* (a M1 em outra ordem, a até 2 cm por lado) */
  def('B-01-01-01', 'Q', 40, { master: true, por_caixa: 10, medida: M1 });
  def('B-01-01-02', 'Q', 10, { master: true, por_caixa: 10, medida: M2 });
  def('B-01-01-05', 'Q', 10, { master: true, por_caixa: 10, medida: M1q });
  ok(e.mover({ de: 'B-01-01-01', para: 'B-01-01-03', sku: 'Q', qtd: 10, quem: 'lucas', agora: agora() }));
  { const arq = path.join(dir, 'e' + n + '.json'), antes = fs.readFileSync(arq, 'utf8');
    const r = e.mover({ de: 'B-01-01-01', para: 'B-01-01-02', sku: 'Q', qtd: 10, quem: 'lucas', agora: agora() });
    assert.deepStrictEqual([r.ok, r.erro, fs.readFileSync(arq, 'utf8') === antes], [false, 'em B-01-01-02 a 📦 caixa master deste produto é de outro tamanho (60 × 40 × 40 cm; a de B-01-01-01: 40 × 30 × 20 cm) — cada tamanho numa posição: leve pra outra, ou dê código às caixas (🔖)', true],
      'no que tinha caixa de outro tamanho: recusado, nada gravado'); }
  ok(e.mover({ de: 'B-01-01-01', para: 'B-01-01-05', sku: 'Q', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('B-01-01-01', 'Q').medida, item('B-01-01-03', 'Q').medida, item('B-01-01-02', 'Q').medida, item('B-01-01-02', 'Q').qtd, item('B-01-01-05', 'Q').medida, item('B-01-01-05', 'Q').qtd],
    [M1, M1, M2, 10, M1q, 20], 'leva; no que tinha a mesma caixa, a dele; a de outro tamanho ficou como estava');
  /* juntar o nível em chapa (o mesmo caminho): de tamanhos diferentes, recusado — nada muda */
  { const arq = path.join(dir, 'e' + n + '.json'), antes = fs.readFileSync(arq, 'utf8');
    const r = e.juntar({ de: ['B-01-01-02'], para: 'B-01-01-05', quem: 'lucas', agora: agora() });
    assert.deepStrictEqual([r.ok, r.erro, fs.readFileSync(arq, 'utf8') === antes], [false, 'Q: em B-01-01-05 a 📦 caixa master deste produto é de outro tamanho (21 × 31,5 × 42 cm; a de B-01-01-02: 60 × 40 × 40 cm) — cada tamanho numa posição: leve pra outra, ou dê código às caixas (🔖)', true], 'juntar: recusado'); }
  /* as peças soltas (caixa aberta na origem) não são caixa: chegam na posição de caixa de outro tamanho (a recusa é só de caixas inteiras) */
  def('B-01-01-07', 'Q', 20, { master: true, por_caixa: 10, medida: M2 });
  ok(e.mover({ de: 'B-01-01-07', para: 'B-01-01-05', sku: 'Q', qtd: 5, quem: 'lucas', agora: agora() }));
  ok(e.mover({ de: 'B-01-01-01', para: 'B-01-01-04', sku: 'Q', qtd: 5, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('B-01-01-01', 'Q').master, 'medida' in item('B-01-01-01', 'Q'), 'medida' in item('B-01-01-04', 'Q')], [false, false, false], 'caixa aberta: a origem perde, o destino não ganha'); }
/* ═══ C2 — (13/12, Codex — revisão de 13/12, §7 item 6) A MEDIDA NÃO PASSA PRA CAIXA QUE NINGUÉM MEDIU. O parecer: "Se uma medida estiver
   ausente, a junção ainda pode herdar a outra dimensão e eliminar a tarefa de medir. Testado nas duas direções, com vinte peças
   preservadas. Manter a pendência". Antes: a medida de um lado virava a da posição inteira — as caixas sem medida passavam a "ter"
   uma que ninguém mediu, e saíam do 📏 Medir. Agora a posição que juntou medida com sem-medida fica SEM medida (número errado é
   pior que ausente): continua no 📏 Medir, pra ser medida de verdade ═══ */
{ const e = novo();
  const def = (end, sku, qtd, x) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'lucas', agora: agora() }, x || {})));
  const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);
  const semMedida = () => ok(e.caixasSemMedida()).itens.map((x) => x.endereco + ':' + x.sku + ':' + x.qtd + ':' + x.falta.join('+')).sort();
  /* a MEDIDA chega na SEM MEDIDA */
  def('J-01-01-01', 'J1', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-01-01-02', 'J1', 10, { master: true, por_caixa: 10 });
  assert.deepStrictEqual(semMedida(), ['J-01-01-02:J1:10:medida'], 'antes: só a que ninguém mediu está no 📏');
  let r = ok(e.mover({ de: 'J-01-01-01', para: 'J-01-01-02', sku: 'J1', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('J-01-01-01', 'J1'), item('J-01-01-02', 'J1').qtd, item('J-01-01-02', 'J1').master, item('J-01-01-02', 'J1').por_caixa, 'medida' in item('J-01-01-02', 'J1'), semMedida()],
    [undefined, 20, true, 10, false, ['J-01-01-02:J1:20:medida']], 'a medida da que chegou NÃO vira a das que já estavam: as 20 peças continuam no 📏, sem medida');
  assert.deepStrictEqual(e.caixaDe('J1').medida, M1, 'a última conhecida do produto continua (a tela traz preenchida pra quem for medir)');
  /* o ↩️ Desfazer devolve cada posição como estava (a medida de uma, a falta da outra) */
  ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
  assert.deepStrictEqual([item('J-01-01-01', 'J1').medida, 'medida' in item('J-01-01-02', 'J1'), item('J-01-01-01', 'J1').qtd, item('J-01-01-02', 'J1').qtd, semMedida()], [M1, false, 10, 10, ['J-01-01-02:J1:10:medida']], 'desfeito');
  /* a SEM MEDIDA chega na MEDIDA: a posição inteira passa a faltar medir (as que chegaram ninguém mediu) */
  ok(e.mover({ de: 'J-01-01-02', para: 'J-01-01-01', sku: 'J1', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('J-01-01-02', 'J1'), item('J-01-01-01', 'J1').qtd, item('J-01-01-01', 'J1').master, 'medida' in item('J-01-01-01', 'J1'), semMedida()],
    [undefined, 20, true, false, ['J-01-01-01:J1:20:medida']], 'na outra direção: também fica sem medida, com as 20 peças');
  /* uma PARTE das caixas (inteiras) sem medida chega na medida: o mesmo — e a origem continua como estava */
  def('J-02-01-01', 'J2', 30, { master: true, por_caixa: 10 });
  def('J-02-01-02', 'J2', 20, { master: true, por_caixa: 10, medida: M2 });
  ok(e.mover({ de: 'J-02-01-01', para: 'J-02-01-02', sku: 'J2', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('J-02-01-01', 'J2').qtd, 'medida' in item('J-02-01-01', 'J2'), item('J-02-01-02', 'J2').qtd, 'medida' in item('J-02-01-02', 'J2'), semMedida().filter((x) => /J2/.test(x))],
    [20, false, 30, false, ['J-02-01-01:J2:20:medida', 'J-02-01-02:J2:30:medida']]);
  /* juntar o nível em chapa (o mesmo caminho): a medida com a sem medida — fica sem */
  def('J-03-01-01', 'J3', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-03-01-02', 'J3', 10, { master: true, por_caixa: 10 });
  ok(e.juntar({ de: ['J-03-01-01'], para: 'J-03-01-02', quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('J-03-01-02', 'J3').qtd, 'medida' in item('J-03-01-02', 'J3'), semMedida().filter((x) => /J3/.test(x))], [20, false, ['J-03-01-02:J3:20:medida']], 'juntar: idem');
  /* 21/12 (auditoria do Codex A006) O CASO DO CODEX: 6 por caixa SEM medida e 12 por caixa MEDIDA. Antes: juntar dava 18, master
     falso e o 📏 Medir vazio (a tarefa sumia sem ninguém medir). Agora: recusado — pelo ➡️ Mover nas duas direções e pelo juntar da
     chapa —, nada muda e a tarefa continua; ela só sai medindo (ou abrindo a caixa de verdade) */
  { const arq = path.join(dir, 'e' + n + '.json');
    def('K-06-01-01', 'K6', 6, { master: true, por_caixa: 6 });
    def('K-06-01-02', 'K6', 12, { master: true, por_caixa: 12, medida: M1 });
    const tarefa = () => semMedida().filter((x) => /K6/.test(x));
    assert.deepStrictEqual(tarefa(), ['K-06-01-01:K6:6:medida'], 'antes: uma tarefa');
    const antes = fs.readFileSync(arq, 'utf8');
    const rs = [e.juntar({ de: ['K-06-01-01'], para: 'K-06-01-02', quem: 'lucas', agora: agora() }), e.juntar({ de: ['K-06-01-02'], para: 'K-06-01-01', quem: 'lucas', agora: agora() }),
      e.mover({ de: 'K-06-01-01', para: 'K-06-01-02', sku: 'K6', qtd: 6, quem: 'lucas', agora: agora() }), e.mover({ de: 'K-06-01-02', para: 'K-06-01-01', sku: 'K6', qtd: 12, quem: 'lucas', agora: agora() })];
    assert.deepStrictEqual(rs.map((x) => [x.ok, /cada capacidade numa posição/.test(x.erro || '')]), [[false, true], [false, true], [false, true], [false, true]], 'Codex A006: recusado — a chapa e o ➡️ Mover, nas duas direções');
    assert.strictEqual(rs[0].erro, 'K6: em K-06-01-02 a 📦 caixa master deste produto tem 12 peças por caixa (a de K-06-01-01: 6 peças por caixa) — cada capacidade numa posição: leve pra outra, ou dê código às caixas (🔖)');
    assert.deepStrictEqual([fs.readFileSync(arq, 'utf8') === antes, tarefa()], [true, ['K-06-01-01:K6:6:medida']], 'nada gravado; a tarefa continua');
    /* a SEM a quantidade por caixa com a que tem: também recusado (a composição não se sabe) */
    def('K-07-01-01', 'K7', 6, { master: true });
    def('K-07-01-02', 'K7', 12, { master: true, por_caixa: 12, medida: M1 });
    const r7 = e.mover({ de: 'K-07-01-01', para: 'K-07-01-02', sku: 'K7', qtd: 6, quem: 'lucas', agora: agora() });
    assert.deepStrictEqual([r7.ok, r7.erro], [false, 'em K-07-01-02 a 📦 caixa master deste produto tem 12 peças por caixa (a de K-07-01-01: sem a quantidade por caixa informada) — cada capacidade numa posição: leve pra outra, ou dê código às caixas (🔖)']);
    /* a tarefa sai MEDINDO (a mesma posição) — ou abrindo a caixa de verdade (a separação) */
    def('K-06-01-01', 'K6', 6, { master: true, por_caixa: 6, medida: M2 });
    assert.deepStrictEqual(tarefa(), [], 'medida: a tarefa sai');
    ok(e.separar({ endereco: 'K-07-01-01', sku: 'K7', qtd: 1, quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(semMedida().filter((x) => /K7/.test(x)), [], 'a caixa aberta de verdade: sai'); }
  /* e o que NÃO muda: as duas SEM medida continuam sem (uma pendência só); as duas com a MESMA medida ficam com a do destino; o
     destino sem o produto recebe a medida da que chegou; as peças SOLTAS (caixa aberta) que chegam não mexem na medida de lá */
  def('J-04-01-01', 'J4', 10, { master: true, por_caixa: 10 });
  def('J-04-01-02', 'J4', 10, { master: true, por_caixa: 10 });
  ok(e.mover({ de: 'J-04-01-01', para: 'J-04-01-02', sku: 'J4', qtd: 10, quem: 'lucas', agora: agora() }));
  def('J-05-01-01', 'J5', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-05-01-02', 'J5', 10, { master: true, por_caixa: 10, medida: { l: 21, a: 31.5, p: 42 } });
  ok(e.mover({ de: 'J-05-01-01', para: 'J-05-01-02', sku: 'J5', qtd: 10, quem: 'lucas', agora: agora() }));
  def('J-06-01-01', 'J6', 10, { master: true, por_caixa: 10, medida: M1 });
  ok(e.mover({ de: 'J-06-01-01', para: 'J-06-01-02', sku: 'J6', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual(['medida' in item('J-04-01-02', 'J4'), item('J-05-01-02', 'J5').medida, item('J-05-01-02', 'J5').qtd, item('J-06-01-02', 'J6').medida, semMedida().filter((x) => /J[456]/.test(x))],
    [false, { l: 21, a: 31.5, p: 42 }, 20, M1, ['J-04-01-02:J4:20:medida']], 'o que não muda');
  /* a medida TORTA guardada (arquivo de antes, mexido à mão) não é medida: junto com a medida de verdade, fica sem — nas duas direções */
  def('J-08-01-01', 'J8', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-08-01-02', 'J8', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-09-01-01', 'J9', 10, { master: true, por_caixa: 10, medida: M1 });
  def('J-09-01-02', 'J9', 10, { master: true, por_caixa: 10, medida: M1 });
  { const arq = path.join(dir, 'e' + n + '.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8'));
    d.itens['J-08-01-02'].J8.medida = { l: 0, a: 30, p: 20 }; d.itens['J-09-01-01'].J9.medida = { l: 40, a: 30 };
    fs.writeFileSync(arq, JSON.stringify(d)); }
  assert.deepStrictEqual(semMedida().filter((x) => /J[89]/.test(x)), ['J-08-01-02:J8:10:medida', 'J-09-01-01:J9:10:medida']);
  ok(e.mover({ de: 'J-08-01-01', para: 'J-08-01-02', sku: 'J8', qtd: 10, quem: 'lucas', agora: agora() }));
  ok(e.mover({ de: 'J-09-01-01', para: 'J-09-01-02', sku: 'J9', qtd: 10, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual(['medida' in item('J-08-01-02', 'J8'), 'medida' in item('J-09-01-02', 'J9'), semMedida().filter((x) => /J[89]/.test(x))], [false, false, ['J-08-01-02:J8:20:medida', 'J-09-01-02:J9:20:medida']], 'a torta não vale como medida');
  def('J-07-01-01', 'J7', 20, { master: true, por_caixa: 10 });
  def('J-07-01-02', 'J7', 10, { master: true, por_caixa: 10, medida: M2 });
  ok(e.mover({ de: 'J-07-01-01', para: 'J-07-01-02', sku: 'J7', qtd: 5, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual([item('J-07-01-02', 'J7').master, item('J-07-01-02', 'J7').qtd], [true, 15], 'peças soltas chegando na de caixas fechadas: a marca e a medida ficam, e elas entram como soltas (01/01/2027, GW07 — antes a marca caía)');
  assert.deepStrictEqual([item('J-07-01-02', 'J7').soltas, item('J-07-01-02', 'J7').por_caixa, item('J-07-01-02', 'J7').medida], [5, 10, M2]); }

/* ═══ C3 — 01/01/2027 (auditoria do GPT, GW06) A MEDIDA DA CAIXA QUE FICA É A DA CAIXA QUE ESTAVA ALI. O mesmo produto em A (caixas de 10, 60×40×40) e em B (de 5, 20×10×15),
   a B contada por último. Abriram uma caixa em A, levaram as soltas pra C: a caixa que ficou em A passava a medir como a de B (96 litros viravam 3) ═══ */
for (const ordem of ['A antes', 'B antes', 'A sem medida', 'recontou no meio', 'em dois bipes', 'todas mudaram', 'deu duas caixas']) {
  const e = novo(), s = GS.criar({ arquivo: path.join(dir, 's3-' + n + '.json'), estoque: e, ehDefeito: () => false }), MA = { l: 60, a: 40, p: 40 }, MB = { l: 20, a: 10, p: 15 };
  const def = (end, qtd, pc, medida) => ok(e.definir({ endereco: end, sku: 'AB', qtd, master: true, por_caixa: pc, medida, quem: 'lucas', agora: agora() }));
  const item = (end) => (e.doEndereco(end).itens || []).find((x) => x.sku === 'AB'), fica = () => { const x = item('A-01-01-01'); return [x.qtd, x.master, x.por_caixa, x.medida, 'caixa_aberta_de' in x]; };
  if (ordem === 'B antes') def('B-01-01-01', 30, 5, MB);
  def('A-01-01-01', 30, 10, ordem === 'A sem medida' ? undefined : MA);
  if (ordem !== 'B antes') def('B-01-01-01', 30, 5, MB);
  const q = ordem === 'em dois bipes' ? 3 : ordem === 'deu duas caixas' ? 13 : 1, L = ok(s.criarLista({ pedidos: [{ id: 9000 + n, numero: 'N', marketplace: 'ml', itens: [{ sku: 'AB', qtd: q }] }], quem: 'lucas', agora: agora() })).lista;
  const end = L.linhas[0].pegar[0].endereco; assert.strictEqual(L.linhas[0].pegar.length, 1, ordem);
  if (end !== 'A-01-01-01') { /* (a lista escolheu a B — o mesmo tamanho: aqui interessa a A) */ throw new Error('o cenário ' + ordem + ' saiu de ' + end); }
  const bip = (x) => ok(s.bipar({ id: L.id, endereco: end, sku: 'AB', qtd: x, envio: 'gw06-' + n + '-' + x + '-' + t, quem: 'lucas', agora: agora() }));
  if (ordem === 'em dois bipes') { bip(1); bip(2); } else bip(q);
  assert.deepStrictEqual([item(end).master, 'medida' in item(end)], [false, false], ordem + ': com a caixa aberta, a posição não diz medida nenhuma');
  if (ordem === 'recontou no meio') { def('A-01-01-01', 20, 10, M1); assert.deepStrictEqual(fica(), [20, true, 10, M1, false], 'quem contou depois manda'); continue; }
  const f = ok(s.fecharCaixa({ id: L.id, endereco: end, sku: 'AB', tinha: ordem === 'todas mudaram' ? 12 : 10, todas: ordem === 'todas mudaram', para: 'C-01-01-01', envio: 'gw06-fim-' + n, quem: 'lucas', agora: agora() }));
  assert.strictEqual(f.lista.estado, 'concluida', ordem);
  assert.deepStrictEqual(fica(), ordem === 'A sem medida' ? [20, true, 10, undefined, false] : ordem === 'todas mudaram' ? [24, true, 12, MA, false] : ordem === 'deu duas caixas' ? [10, true, 10, MA, false] : [20, true, 10, MA, false], '⚠️ GW06 — ' + ordem + ': a caixa que ficou é a dela');
  const C = item('C-01-01-01'); assert.deepStrictEqual([C.master, C.medida, 'caixa_aberta_de' in C], [false, undefined, false], ordem + ': as soltas vão sem marca');
  assert.deepStrictEqual(item('B-01-01-01').medida, MB, ordem + ': a B não muda');
  if (ordem === 'A sem medida') assert.ok(ok(e.caixasSemMedida()).itens.some((x) => x.endereco === 'A-01-01-01' && x.falta.includes('medida')), 'sem medida: pede pra medir, não chuta a da B');
  if (ordem === 'todas mudaram') assert.deepStrictEqual([e.caixaDe('AB').por_caixa, e.caixaDe('AB').medida], [12, MA], 'a última conhecida do produto: as peças e a medida da MESMA caixa');
}

/* a caixa aberta pela lista, fechada na hora: a posição volta a ser master com a medida dela (antes de 01/01/2027: a da última conhecida) */
{ const ehDefeito = () => false;
  const e = novo(), s = GS.criar({ arquivo: path.join(dir, 's' + n + '.json'), estoque: e, ehDefeito });
  ok(e.definir({ endereco: 'X-01-01-01', sku: 'CXA', qtd: 4, master: false, quem: 'joao', agora: agora() }));
  ok(e.definir({ endereco: 'X-01-01-02', sku: 'CXA', qtd: 30, master: true, por_caixa: 10, medida: M2, quem: 'joao', agora: agora() }));
  const L = ok(s.criarLista({ pedidos: [{ id: '1', numero: '1', itens: [{ sku: 'CXA', qtd: 7 }] }], quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: L.id, endereco: 'X-01-01-01', sku: 'CXA', qtd: 4, envio: 'bip-med-0001', quem: 'ana', agora: agora() }));
  ok(s.bipar({ id: L.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 3, envio: 'bip-med-0002', quem: 'ana', agora: agora() }));
  assert.strictEqual('medida' in e.doEndereco('X-01-01-02').itens[0], false, 'aberta: sem a marca, sem a medida');
  ok(s.fecharCaixa({ id: L.id, endereco: 'X-01-01-02', sku: 'CXA', tinha: 10, para: 'X-01-01-01', quem: 'ana', agora: agora() }));
  const x = e.doEndereco('X-01-01-02').itens[0];
  assert.deepStrictEqual([x.qtd, x.master, x.por_caixa, x.medida], [20, true, 10, M2], 'fechada: a marca e a medida voltam');
  /* TODAS as caixas da posição tinham 12: as peças por caixa mudam, a medida conhecida fica */
  const L2 = ok(s.criarLista({ pedidos: [{ id: '2', numero: '2', itens: [{ sku: 'CXA', qtd: 3 }] }], quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: L2.id, endereco: 'X-01-01-01', sku: 'CXA', qtd: 3, envio: 'bip-med-0003', quem: 'ana', agora: agora() }));
  ok(e.definir({ endereco: 'X-01-01-01', sku: 'CXA', qtd: 0, quem: 'joao', agora: agora() }));
  const L3 = ok(s.criarLista({ pedidos: [{ id: '3', numero: '3', itens: [{ sku: 'CXA', qtd: 3 }] }], quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: L3.id, endereco: 'X-01-01-02', sku: 'CXA', qtd: 3, envio: 'bip-med-0004', quem: 'ana', agora: agora() }));
  ok(s.fecharCaixa({ id: L3.id, endereco: 'X-01-01-02', sku: 'CXA', tinha: 12, todas: true, para: 'X-01-01-05', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([e.caixaDe('CXA').por_caixa, e.caixaDe('CXA').medida, e.doEndereco('X-01-01-02').itens[0].medida], [12, M2, M2], 'todas de 12: a medida conhecida fica'); }

/* ═══ D — o ↩️ Desfazer e o 🗃️ Caixa master pendente ═══ */
{ const e = novo();
  ok(e.definir({ endereco: 'C-01-01-01', sku: 'R', qtd: 20, master: true, por_caixa: 10, medida: M1, quem: 'lucas', agora: agora() }));
  const b = ok(e.definir({ endereco: 'C-01-01-02', sku: 'R', qtd: 20, master: true, por_caixa: 10, medida: M2, quem: 'lucas', agora: agora() }));
  assert.deepStrictEqual(e.caixaDe('R').medida, M2);
  ok(e.desfazer({ quem: 'lucas', id: b.referencia.id }));
  assert.deepStrictEqual([e.caixaDe('R').medida, e.ondeEsta('R').locais.map((l) => l.endereco)], [M1, ['C-01-01-01']], 'desfez: a última conhecida de antes');
  /* o pendente (contado antes da pergunta): a lista traz a última conhecida; o Sim leva a medida (a torta, recusada); o Não, não */
  ok(e.definir({ endereco: 'C-01-02-01', sku: 'R', qtd: 30, quem: 'lucas', agora: agora() }));
  ok(e.definir({ endereco: 'C-01-02-02', sku: 'S', qtd: 4, quem: 'lucas', agora: agora() }));
  const pend = e.pendentesCaixa().itens;
  assert.deepStrictEqual(pend.map((x) => [x.sku, x.por_caixa, x.medida]), [['R', 10, M1], ['S', null, undefined]], 'a última conhecida de cada produto');
  const v = (sku) => { const x = pend.find((y) => y.sku === sku); return { qtd: x.qtd, contado_em: x.contado_em }; };
  let r = e.responderCaixa(Object.assign({ endereco: 'C-01-02-01', sku: 'R', master: true, por_caixa: 10, medida: { l: 'x', a: 1, p: 1 }, quem: 'bia', agora: agora() }, v('R')));
  assert.deepStrictEqual([r.ok, r.erro], [false, 'medida da caixa master inválida (largura × altura × profundidade, em cm, de 0,1 a 500)']);
  r = ok(e.responderCaixa(Object.assign({ endereco: 'C-01-02-01', sku: 'R', master: true, por_caixa: 10, medida: { l: '35,5', a: 25, p: 15 }, quem: 'bia', agora: agora() }, v('R'))));
  assert.deepStrictEqual([r.item.medida, e.caixaDe('R').medida], [{ l: 35.5, a: 25, p: 15 }, { l: 35.5, a: 25, p: 15 }], 'a posição e a última conhecida');
  r = ok(e.responderCaixa(Object.assign({ endereco: 'C-01-02-02', sku: 'S', master: false, medida: M1, quem: 'bia', agora: agora() }, v('S'))));
  assert.deepStrictEqual([r.item.master, 'medida' in r.item, e.caixaDe('S').medida], [false, false, undefined], 'o Não não guarda'); }

/* ═══ E — os campos da tela (lib/checkout/painel/caixa-medida-galpao, a peça que o Mapeamento e o Caixa master pendente injetam) ═══ */
{ const MC = require('../lib/checkout/painel/caixa-medida-galpao');
  const bloco = (vals) => { const cs = {}; ['l', 'a', 'p'].forEach((c, i) => { cs['.cx-' + c] = { value: vals[i], focos: 0, focus() { this.focos++; } }; }); return { cs, querySelector: (q) => cs[q] || null }; };
  assert.strictEqual(MC.html('fMed'), '<div class="med-caixa" id="fMed" title="a medida da caixa master, em cm" hidden>📏 caixa em cm <span class="cx-tres"><input class="cx-l" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="larg." aria-label="largura (cm)"> × ' +
    '<input class="cx-a" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="alt." aria-label="altura (cm)"> × <input class="cx-p" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="prof." aria-label="profundidade (cm)"></span></div>');
  assert.ok(!MC.html().includes(' id='), 'sem o id, achado pela classe');
  /* a mesma regra do servidor (lib/galpao-estoque › medidaValida), em cada campo */
  for (const v of ['40', '30,5', '20.5', '0,1', '500', '0', '500,1', '30,25', '1e2', '', 'x', ' 12 ', '-3', '1000']) {
    const tela = MC.ler(bloco(['10', v, '10'])), serv = GE.medidaValida({ l: 10, a: v, p: 10 });
    assert.deepStrictEqual(tela.medida || null, serv, 'o mesmo veredito pra "' + v + '"');
  }
  let b = bloco(['', '', '7']);
  MC.preencher(b, { l: 40, a: 30.5, p: 20 });
  assert.deepStrictEqual(['l', 'a', 'p'].map((c) => b.cs['.cx-' + c].value), ['40', '30,5', '7'], 'preenche só o vazio, com vírgula (o que a pessoa digitou fica)');
  assert.deepStrictEqual([MC.vazia(b), MC.vazia(bloco(['1', '', '1'])), MC.vazia(null)], [false, true, true]);
  MC.preencher(null, { l: 1, a: 1, p: 1 }); MC.preencher(b, null);   /* (sem bloco ou sem medida: nada) */
  const avisos = [];
  b = bloco(['40', 'trinta', '']);
  assert.deepStrictEqual([MC.pedir(b, (t) => avisos.push(t)), avisos, b.cs['.cx-a'].focos], [null, ['⚠️ a medida da 📦 caixa master: altura em cm (largura × altura × profundidade, de 0,1 a 500)'], 1], 'o primeiro que não vale: o aviso e o foco');
  assert.deepStrictEqual(MC.pedir(bloco(['40', '30,5', '20']), () => avisos.push('x')), { l: 40, a: 30.5, p: 20 });
  assert.deepStrictEqual([avisos.length, MC.pedir(null, (t) => avisos.push(t)), avisos.length], [1, null, 2], 'sem os campos: não vai');
  assert.deepStrictEqual([MC.texto({ l: 40, a: 30.5, p: 20 }), MC.texto(null), MC.texto({})], ['40 × 30,5 × 20 cm', '', ''], 'o texto, com vírgula'); }

/* 11/12 (v151) — é a MESMA caixa? O dono: "mm peças e medidas, em qqer ordem até 2cm cada lado diferença, é a mm caixa master" */
{ const MC = require('../lib/checkout/painel/caixa-medida-galpao');
  const C = (l, a, p) => ({ l, a, p });
  for (const [x, y, esp, nome] of [
    [C(7, 10, 5), C(5, 10, 7), true, 'em outra ordem'], [C(7, 10, 5), C(7, 10, 5), true, 'igual'], [C(46.5, 39, 29.5), C(39, 31.5, 44.5), true, '2 cm em cada lado'],
    [C(7, 10, 5), C(9.1, 10, 5), false, '2,1 cm numa'], [C(7, 10, 5), C(7, 10, 2.9), false, '2,1 cm na menor'], [C(10, 10, 10), C(12, 8, 10), true, 'até 2 pra cima e pra baixo'],
    [C(10, 39, 29.5), C(46.5, 39, 29.5), false, 'outra caixa'], [null, C(1, 1, 1), false, 'sem a medida'], [C(1, 1, 1), undefined, false, 'sem a outra'],
    [C(0, 10, 10), C(0, 10, 10), false, 'medida zero não é caixa'], [C('7', '10', '5'), C(5, 10, 7), true, 'número em texto (o campo)'], [C('x', 10, 5), C('x', 10, 5), false, 'texto que não é número']]) {
    assert.strictEqual(MC.mesma(x, y), esp, nome);
    assert.strictEqual(MC.mesma(y, x), esp, nome + ' (dos dois lados)');
  }
  assert.strictEqual(MC.mesma(C(7, 10, 5), C(8, 10, 5), 0.5), false, 'a folga pode ser outra'); }

_fim = true;
console.log('ok — 📏 a medida da caixa master: a que vale; o Sim guarda a da posição e a última conhecida (outra posição, outra caixa); a separação, a entrada, o Mover e a caixa aberta; a medida que se junta com a sem medida não apaga a pendência de medir (nas duas direções, no Mover e no juntar); o Desfazer e o Caixa master pendente');
